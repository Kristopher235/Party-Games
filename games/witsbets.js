// Wits & Bets: Wits & Wagers style. TV asks a numeric trivia question,
// everyone types a number guess on their phone. Guesses go up on the TV
// smallest to largest, then everyone bets chips on whichever guess they
// think is closest to the true answer WITHOUT going over. Highest chips
// after the set rounds wins.
//
// Odds (from the published Wits & Wagers betting mat): the middle guess
// pays 2-to-1, each step out from the middle adds 1, capped at 6-to-1.
// With an even number of unique guesses the 2-to-1 slot stays empty and
// the two middle guesses pay 3-to-1. Duplicate guesses share one slot.
// The "All guesses too high" slot pays 6-to-1 and wins when every guess
// is over the true answer.
//
// CHIP ECONOMY — one currency: your chips. (Redesigned Dec 9, 2026:
// the old two-currency system — 2 free tokens per round, each worth 10
// chips of house money, plus your own chips riding under a token — was
// invisible in the UI and confused everyone: a player who lost round 1
// just saw 0 and never saw the tokens at all. Tokens are gone: no free
// tokens in the engine, the UI, the howTo, the tests, or the bot. A
// later Dec 9 revision also dropped the comeback grant (a top-up to 50
// for broke players) in favour of credit, below.)
//  * STARTING CHIPS: 10.
//  * BETTING: one bet per round, on ONE guess slot (or the "All guesses
//    too high" slot). Fixed amounts: 1, 2, 5, 10, or all-in — your whole
//    stack. The stake leaves your stack when you place it: win and it
//    comes back plus the odds as profit (a 10-chip bet on a 3-to-1 guess
//    pays 40 back: 10 stake + 30 profit); lose and it is gone. An
//    amount over your stack is rejected. Pass (bet nothing) is always
//    allowed.
//  * BETTING ON CREDIT: you can always bet up to 10 chips — if you do
//    not have them, you borrow them, and a loss puts you below zero.
//    So a player at 0 (or at -10) may still bet 10, and nobody is ever
//    locked out: one good bet puts a broke player back in the game.
//    The credit stake is capped at 10 per round, so re-betting cannot
//    borrow more than 10. All-in means your whole stack (3 chips = bet
//    3); only at 0 or below does it mean "bet 10 on credit".
//  * BETS CAN CHANGE: while the bet phase is open you may re-submit
//    your bet; the old bet's stake is refunded first, then the new bet
//    is applied. (The original: "it is OK for players to move
//    their bets.")
//  * CLOSEST-ANSWER BONUS: whoever wrote the winning guess gets +10
//    chips from the bank. +10 fits a 10-chip start: it is one starting
//    stack, a real prize for writing the winner without dwarfing the
//    betting itself (the old +50 was five starting stacks). Duplicate
//    authors each get +10. The too-high slot has no author, so it pays
//    no bonus.
//  * EXACT-ANSWER BONUS: whoever guesses the answer exactly gets +25
//    chips from the bank INSTEAD of the +10 closest bonus — one guess
//    earns one bonus, never both (the exact guess IS the closest guess,
//    so paying both would pay twice for the same achievement). +25 is
//    2.5 starting stacks: rare enough to deserve a bigger prize than
//    the closest bonus, small enough not to decide the night on its own.
//    Duplicate exact authors each get +25.
//  * MAX GAIN PER ROUND: unbounded by design. In one round a player
//    with S chips can gain S x 6 (full stack at 6-to-1) + 25 bonus =
//    6S + 25 chips — and a perfect all-in run multiplies the stack ~7x
//    per round. In practice the questions are hard enough that nobody
//    bets like that with confidence. Chip totals still reconcile exactly
//    every round, including negative balances: net change = earned-chip
//    profit - earned-chip losses + bonus (closest +10 or exact +25).
//    A negative final balance is just last place: the winner is the
//    highest balance at the end.
//
// The old rules this replaces: the +3 author bonus (too small once
// totals grew), the 50%-of-stack max-bet cap (the cap is now your full
// stack, per the original game), the bankruptcy credit (replaced by
// betting on credit), the Dec 9 free-token economy (removed Dec 9 —
// see the note above), the Dec 9 comeback grant (removed Dec 9 —
// credit replaces it), and the Dec 9 +50 author bonus (now +10, with
// a new +25 exact bonus).
const { shuffle, selList, maxBy } = require('./_util');
const QUESTIONS = require('./data/wits-bets-questions');

const meta = {
  id: 'witsbets',
  name: 'Wits & Bets',
  emoji: '🎲',
  tagline: 'Guess a number. Bet on the best guess.',
  desc: 'Every question has a number for an answer. Guess it, then bet your chips on whichever guess on the board is closest without going over.',
  min: 3,
  max: 12,
  color: '#4ade80',
  howTo: [
    'The TV asks a question with a number for an answer.',
    'Type your guess on your phone. You can change it until the board goes up. Closest without going over wins. A guess over the true answer can never win, even if it is nearer.',
    'Guesses go up on the TV smallest to largest. Two players with the same number share one spot, and both get the bonus if it wins.',
    'Each guess pays odds by where it sits: the middle guess pays 2-to-1, the ones beside it pay more, up to 6-to-1 at the edges. The middle pays least because it is the most likely to win. With an even number of different guesses there is no 2-to-1: the two middle guesses pay 3-to-1.',
    'Bet on any guess, yours or someone else\u2019s, or on "All guesses too high" if you think every guess is over the answer. That spot pays 6-to-1 and has no writer bonus.',
    'You bet your own chips: 1, 2, 5, 10, or your whole stack, on one guess. Win and you get your stake back plus the odds as profit, so a 10-chip bet on a 3-to-1 guess pays 40 back. Lose and your stake is gone.',
    'You can change your bet any time before the reveal. Your old stake comes back first, then the new bet goes on.',
    'Whoever wrote the winning guess gets +10 chips from the bank, each writer if the guess was shared. Guess the answer exactly and you get +25 instead.',
    'Broke? You can always bet up to 10 chips on credit. A loss puts you below zero, a win puts you back in the game.',
    'Most chips after the last round wins.'
  ]
};

const CATS = ['history', 'geography', 'sports', 'science', 'entertainment', 'food', 'general'];

const settings = [
  { key: 'rounds', label: 'Rounds', tv: true, type: 'select', default: 10, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 15, label: '15 rounds' }
  ] },
  { key: 'category', label: 'Category', tv: true, type: 'multi', default: CATS.slice(), options: [
    { value: 'history', label: 'History' },
    { value: 'geography', label: 'Geography' },
    { value: 'sports', label: 'Sports' },
    { value: 'science', label: 'Science' },
    { value: 'entertainment', label: 'Entertainment' },
    { value: 'food', label: 'Food' },
    { value: 'general', label: 'General' }
  ], help: 'Tick any combination.' },
  { key: 'startingChips', label: 'Starting chips', type: 'select', default: 10, options: [
    { value: 10, label: '10 chips' }, { value: 20, label: '20 chips' }, { value: 30, label: '30 chips' }
  ] },
  { key: 'guessTime', label: 'Time to guess', type: 'select', default: 45, options: [
    { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '60 seconds' }
  ] },
  { key: 'betTime', label: 'Time to bet', type: 'select', default: 45, options: [
    { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '60 seconds' }
  ] },
  { key: 'hideBets', label: 'Hide bets until everyone bets', type: 'toggle', default: true,
    help: 'On: the TV only shows who has bet, and all the chips land at the reveal. Off: chips show on the table as people bet.' },
  { key: 'look', label: 'Look', short: 'Look', tv: true, type: 'select', live: true, default: 'felt', options: [
    { value: 'felt', label: 'Casino Felt' },
    { value: 'monaco', label: 'Monte Carlo' },
    { value: 'vegas', label: 'Vegas Neon' }
  ], help: 'Same game, different table. Only the colors and lettering change.' }
];

// Reveal: about 1.6 s of drumroll suspense on the TV (hidden bets land on the
// mat), then the answer, the payouts and the chips settling (2.4 s), then a
// few seconds to read it before the next round starts.
const REVEAL_MS = 8000;
const TOO_HIGH_ODDS = 6;
const MAX_GUESS = 1e12;
const AUTHOR_BONUS = 10;  // +10 chips from the bank to each winning-guess author
const EXACT_BONUS = 25;   // +25 instead of +10 for guessing the answer exactly
// Fixed bet amounts: 1, 2, 5, 10, or all-in (your whole stack, or 10 on credit).
const FIXED_BETS = [1, 2, 5, 10];
// Betting on credit: you can always bet up to this many chips, even at
// 0 or below — the shortfall is borrowed, and a loss puts you below zero.
const CREDIT_CAP = 10;

// Largest amount you may risk on a fresh bet this round: your whole
// stack — and never less than the credit cap, so a broke player can
// always bet up to 10 on credit. A full-stack bet that loses wipes you
// to 0; a credit bet that loses puts you below zero. (On a re-bet the
// cap is max(10, balance + stake already on the table) — see the bet
// action — so the credit stays capped at 10 per round.)
function maxExtra(state, pid) {
  return Math.max(CREDIT_CAP, state.chips[pid] || 0);
}
// All-in: your whole stack when you have chips (even under 10), or 10 on
// credit when you are at 0 or below. `avail` = balance + any stake from
// this round's bet that a re-bet refunds first.
function allInAmount(avail) {
  return avail > 0 ? avail : CREDIT_CAP;
}

function questionPool(s) {
  const cats = selList(s.category, CATS);
  const list = QUESTIONS.filter((q) => cats.includes(q.category));
  return list.length ? list : QUESTIONS;
}

// Odds for one board slot, by its distance from the middle of the board.
// Odd board: middle is 2-to-1. Even board: the two middles are 3-to-1.
// Each step out adds 1, capped at 6-to-1 (the published mat tops out at 6).
function oddsFor(index, count) {
  const d = Math.abs(index - (count - 1) / 2);
  return Math.min(6, 2 + Math.ceil(d));
}

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('wb');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('wb', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function setup(ctx) {
  const s = ctx.settings;
  const state = {
    phase: 'guess', round: 1, rounds: Number(s.rounds) || 10,
    category: selList(s.category, CATS),
    startingChips: Number(s.startingChips) || 10,
    guessTime: Number(s.guessTime) || 45,
    betTime: Number(s.betTime) || 45,
    hideBets: s.hideBets !== false, // Kris: bets stay hidden until everyone has bet (default on)
    pool: questionPool(s), deck: [], used: [],
    names: {}, colors: {}, chips: {},
    q: null, guesses: {}, board: [],
    bets: {}, lastDelta: {}, lastPayouts: [], lastBonusPids: [], lastExactPids: [],
    winnerSlot: null, winningValue: null,
    history: [], winners: null, prevBoard: null,
    timerEnds: null, step: 1, revealedAt: 0
  };
  ctx.players.forEach((p) => {
    state.names[p.id] = p.name; state.colors[p.id] = p.color;
    state.chips[p.id] = state.startingChips;
  });
  startRound(state, ctx);
  return state;
}

function drawQuestion(state) {
  if (!state.deck.length) {
    const remaining = state.pool.filter((q) => !state.used.includes(q.id));
    state.deck = shuffle(remaining.length ? remaining : state.pool);
    if (!state.deck.length) state.deck = shuffle(state.pool); // pool exhausted: start over
  }
  const q = state.deck.pop();
  state.used.push(q.id);
  return q;
}

function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }

// Standings snapshot [{ id, score }] best first, taken at the start of a
// round so the next scoreboard can show rank movement vs the previous
// round. Competition ranking: tied chip counts share a rank (1 + number
// of players strictly ahead).
function standings(state) {
  return Object.keys(state.chips).map((pid) => ({ id: pid, score: state.chips[pid] || 0 }))
    .sort((a, b) => b.score - a.score);
}
function rankOf(list, pid) {
  const me = list.find((e) => e.id === pid);
  if (!me) return null;
  return 1 + list.filter((e) => e.score > me.score).length;
}

function startRound(state, ctx) {
  ctx.clearTimer('wb');
  state.timerEnds = null;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  // Snapshot the chip standings before this round starts, so the
  // scoreboard after the round can show rank movement vs the previous
  // round. Round 1 has no previous standings, so prevBoard stays null
  // until round 2.
  if (state.round > 1) state.prevBoard = standings(state);
  state.q = drawQuestion(state);
  state.guesses = {};
  state.board = [];
  state.bets = {};
  state.lastDelta = {};
  state.lastPayouts = [];
  state.lastBonusPids = [];
  state.lastExactPids = [];
  state.winnerSlot = null;
  state.winningValue = null;
  state.noGuesses = false;
  state.phase = 'guess';
  state.step += 1;
  timer(state, ctx, state.guessTime, (st, c) => finishGuesses(st, c));
}

function allGuessed(state, ctx) {
  return connectedIds(ctx).every((pid) => state.guesses[pid] !== undefined);
}
function allBet(state, ctx) {
  return connectedIds(ctx).every((pid) => state.bets[pid] !== undefined);
}

// Sort the guesses smallest to largest, duplicate values sharing one slot,
// and price each slot by its distance from the middle. The "all guesses
// too high" slot is always the last slot and pays 6-to-1.
function finishGuesses(state, ctx) {
  if (state.phase !== 'guess') return;
  ctx.clearTimer('wb');
  state.timerEnds = null;
  if (!Object.keys(state.guesses).length) { revealNoGuesses(state, ctx); return; }
  const byValue = new Map();
  Object.keys(state.guesses).forEach((pid) => {
    const v = state.guesses[pid];
    if (!byValue.has(v)) byValue.set(v, []);
    byValue.get(v).push(pid);
  });
  const values = [...byValue.keys()].sort((a, b) => a - b);
  state.board = values.map((v, i) => ({
    value: v, pids: byValue.get(v), odds: oddsFor(i, values.length), tooHigh: false
  }));
  state.board.push({ value: null, pids: [], odds: TOO_HIGH_ODDS, tooHigh: true });
  state.phase = 'bet';
  state.step += 1;
  timer(state, ctx, state.betTime, (st, c) => reveal(st, c));
}

// Nobody guessed (timer ran out or the host pressed Show the board with no
// guesses in): there is nothing to bet on, so skip the betting and just
// show the answer. Nobody wins or loses chips.
function revealNoGuesses(state, ctx) {
  state.board = [];
  state.bets = {};
  state.lastDelta = {};
  state.lastPayouts = [];
  state.lastBonusPids = [];
  state.lastExactPids = [];
  state.winnerSlot = null;
  state.winningValue = null;
  state.noGuesses = true;
  state.history.push({
    round: state.round, q: state.q.question, category: state.q.category, unit: state.q.unit,
    answer: state.q.answer, winnerSlot: null, winningValue: null,
    bonusPids: [], authorBonus: AUTHOR_BONUS, exactPids: [], exactBonus: EXACT_BONUS,
    board: [], bets: []
  });
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.step += 1;
  timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextRound(st, c));
}

function winningSlotIndex(state) {
  const answer = state.q.answer;
  let best = -1;
  state.board.forEach((slot, i) => {
    if (!slot.tooHigh && slot.value <= answer) best = i; // board is sorted, so the last one under wins
  });
  return best === -1 ? state.board.length - 1 : best; // every guess over: the too-high slot wins
}

function reveal(state, ctx) {
  if (state.phase !== 'bet') return;
  ctx.clearTimer('wb');
  state.timerEnds = null;
  const answer = state.q.answer;
  const winIdx = winningSlotIndex(state);
  state.winnerSlot = winIdx;
  state.winningValue = state.board[winIdx].tooHigh ? null : state.board[winIdx].value;
  state.lastDelta = {};
  state.lastPayouts = [];
  // Anyone who never bet stakes nothing.
  connectedIds(ctx).forEach((pid) => { if (state.bets[pid] === undefined) state.bets[pid] = []; });
  Object.keys(state.bets).forEach((pid) => {
    const placements = state.bets[pid] || [];
    let delta = 0;
    placements.forEach((pl) => {
      const stake = pl.amount;
      if (pl.slot === winIdx) {
        // Stake back plus the odds as profit, from the bank. Net gain
        // from this placement = the odds on the stake.
        const back = stake * (1 + state.board[winIdx].odds);
        state.chips[pid] = (state.chips[pid] || 0) + back;
        delta += back - stake;
        state.lastPayouts.push({ pid, slot: pl.slot, amount: stake,
          odds: state.board[winIdx].odds, won: back, lost: 0, net: back - stake });
      } else {
        // The stake was already taken when the bet was placed, so the
        // loss is just the stake. Losing placements are recorded too,
        // so the reveal can show what a player bet and lost instead of
        // an empty note.
        delta -= stake;
        state.lastPayouts.push({ pid, slot: pl.slot, amount: stake,
          odds: state.board[pl.slot].odds, won: 0, lost: stake, net: -stake });
      }
    });
    state.lastDelta[pid] = delta;
  });
  // Author bonus: whoever wrote the winning guess gets chips from the
  // BANK. This is an explicit injection, not a transfer: no other
  // player loses chips for it, and the bonus is folded into the
  // author's round delta, so the round still reconciles exactly (net
  // change = earned-chip profit - earned-chip losses + bonus). The
  // too-high slot has no author, so it pays no bonus. Duplicate
  // winners each wrote the guess, so each gets the bonus. An exact
  // guess pays the exact bonus (+25) INSTEAD of the closest bonus
  // (+10) — one guess earns one bonus, never both.
  state.lastBonusPids = [];
  state.lastExactPids = [];
  if (!state.board[winIdx].tooHigh) {
    const exact = state.board[winIdx].value === answer;
    const bonus = exact ? EXACT_BONUS : AUTHOR_BONUS;
    state.lastBonusPids = state.board[winIdx].pids.slice();
    if (exact) state.lastExactPids = state.board[winIdx].pids.slice();
    state.lastBonusPids.forEach((pid) => {
      state.chips[pid] = (state.chips[pid] || 0) + bonus;
      state.lastDelta[pid] = (state.lastDelta[pid] || 0) + bonus;
    });
  }
  state.history.push({
    round: state.round, q: state.q.question, category: state.q.category, unit: state.q.unit,
    answer, winnerSlot: winIdx, winningValue: state.winningValue,
    bonusPids: state.lastBonusPids.slice(), authorBonus: AUTHOR_BONUS,
    exactPids: state.lastExactPids.slice(), exactBonus: EXACT_BONUS,
    board: state.board.map((s) => ({ value: s.value, odds: s.odds, tooHigh: s.tooHigh, pids: s.pids.slice() })),
    bets: Object.keys(state.bets).map((pid) => {
      const pls = state.bets[pid] || [];
      return { pid, placements: pls.map((pl) => ({ slot: pl.slot, amount: pl.amount })),
        amount: pls.reduce((s, pl) => s + (pl.amount || 0), 0),
        delta: state.lastDelta[pid] || 0 };
    })
  });
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.step += 1;
  timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextRound(st, c));
}

function nextRound(state, ctx) {
  if (state.phase !== 'reveal' && state.phase !== 'guess' && state.phase !== 'bet') return;
  ctx.clearTimer('wb');
  state.timerEnds = null;
  if (state.round >= state.rounds) finish(state, ctx);
  else { state.round += 1; startRound(state, ctx); }
}

function finish(state, ctx) {
  ctx.clearTimer('wb');
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  const board = Object.keys(state.chips)
    .filter((pid) => ctx.players.some((p) => p.id === pid))
    .sort((a, b) => (state.chips[b] || 0) - (state.chips[a] || 0));
  const top = board.length ? state.chips[board[0]] : 0;
  state.winners = board.filter((pid) => state.chips[pid] === top);
  if (state.winners.length) ctx.win(state.winners);
}

// Game-over stats, computed only from the round history: each round's
// board (guesses and their authors), the true answer, the winning slot
// and every bet's payout.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const stats = [];
  let bestMoment = null;
  let biggest = null;
  const exactCount = {};
  let closestWin = null;
  let longshot = null;
  state.history.forEach((h) => {
    (h.bets || []).forEach((b) => {
      if (b.delta > 0 && (!biggest || b.delta > biggest.delta)) biggest = { pid: b.pid, delta: b.delta, round: h.round };
    });
    // Biggest longshot: the winning slot with the worst odds that
    // somebody actually bet on and won. A 2:1
    // middle slot is not a longshot, so only 3:1 or better counts.
    if (h.winnerSlot !== null && h.winnerSlot !== undefined) {
      const winSlot = (h.board || [])[h.winnerSlot];
      const odds = winSlot ? winSlot.odds : 0;
      if (odds >= 3) {
        const winners = (h.bets || []).filter((b) => (b.placements || []).some((pl) =>
          pl.slot === h.winnerSlot && (pl.amount || 0) > 0)).map((b) => b.pid);
        if (winners.length && (!longshot || odds > longshot.odds)) longshot = { odds, pids: winners, round: h.round };
      }
    }
    (h.board || []).forEach((slot) => {
      if (!slot.tooHigh && slot.value === h.answer) {
        (slot.pids || []).forEach((pid) => { exactCount[pid] = (exactCount[pid] || 0) + 1; });
      }
    });
    if (h.winningValue !== null && h.winningValue !== undefined) {
      const gap = h.answer - h.winningValue;
      if (gap >= 0 && (!closestWin || gap < closestWin.gap)) {
        closestWin = { gap, value: h.winningValue, answer: h.answer, pids: ((h.board || [])[h.winnerSlot] || {}).pids || [], round: h.round };
      }
    }
  });
  if (biggest) stats.push({ label: 'Biggest payout', value: name(biggest.pid) + ' · +' + biggest.delta + ' chips' });
  if (longshot) stats.push({ label: 'Biggest longshot', value: longshot.pids.map((pid) => name(pid)).join(' & ') + ' · won on a ' + longshot.odds + ':1 shot' });
  const exactTop = maxBy(Object.keys(exactCount), (pid) => exactCount[pid]);
  if (exactTop) {
    stats.push({ label: 'Exact guesses', value: name(exactTop) + ' · ' + exactCount[exactTop] });
    bestMoment = name(exactTop) + ' guessed the answer exactly' + (exactCount[exactTop] > 1 ? ', ' + exactCount[exactTop] + ' times' : '') + '.';
  } else if (closestWin) {
    const who = closestWin.pids.map((pid) => name(pid)).join(' & ');
    stats.push({ label: 'Closest winning guess', value: who + ' · ' + closestWin.value + ' (answer ' + closestWin.answer + ')' });
    bestMoment = who + ' had the closest winning guess of the night: ' + closestWin.value + ' against a true answer of ' + closestWin.answer + '.';
  }
  if (!bestMoment && biggest) bestMoment = name(biggest.pid) + ' took the biggest payout of the night (+' + biggest.delta + ' chips).';
  return { stats, bestMoment };
}

const actions = {
  guess(state, actor, { value }, ctx) {
    if (state.phase !== 'guess') return;
    // A guess can be changed (a typo fixed) until the board goes up. Sending a new number
    // replaces the old one; the board shows once everyone has a guess in.
    const v = Number(value);
    if (!Number.isFinite(v)) { ctx.fail('Type a number.'); return; }
    if (Math.abs(v) > MAX_GUESS) { ctx.fail('That number is too big.'); return; }
    state.guesses[actor.id] = v;
    if (allGuessed(state, ctx)) finishGuesses(state, ctx);
  },
  // Place your bet for the round: ONE bet, on ONE guess slot (or the
  // "All guesses too high" slot), for a fixed amount: 1, 2, 5, 10, or
  // your whole stack (all-in). The stake leaves your stack when you
  // place it; win and it comes back plus the odds as profit, lose and
  // it is gone. Accepts either { slot, amount } or
  // { placements: [{ slot, amount }] } (the phone sends placements as a
  // JSON string in a hidden form input). An empty bet is a pass.
  // Bets can be changed while the bet phase is open: re-submitting
  // refunds the previous bet's stake first, then applies the new bet
  // (the original game lets you move your bets during the timer).
  bet(state, actor, msg, ctx) {
    if (state.phase !== 'bet') return;
    let placements = [];
    // The phone sends placements as a JSON string in a hidden form
    // input; bots and tests send the array directly.
    let raw = msg.placements;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { ctx.fail('That bet did not come through. Try again.'); return; }
    }
    if (Array.isArray(raw)) placements = raw;
    else if (msg.slot !== undefined && msg.slot !== null) placements = [{ slot: msg.slot, amount: msg.amount || 0 }];
    if (!Array.isArray(placements) || placements.length > 1) { ctx.fail('Bet on one guess.'); return; }
    let slot = -1, amount = 0;
    for (const pl of placements) {
      const s = Number(pl.slot);
      if (!Number.isInteger(s) || s < 0 || s >= state.board.length) { ctx.fail('Pick a guess to bet on.'); return; }
      const a = Number(pl.amount);
      if (!Number.isInteger(a) || a < 0) { ctx.fail('Pick how many chips to bet.'); return; }
      slot = s; amount = a;
    }
    // The cap is what you could have staked before this round's bet
    // went on: your balance plus the stake already on the table — and
    // never less than 10, so a broke player can always bet up to 10 on
    // credit. The credit stays capped at 10 per round: a re-bet cannot
    // borrow more than the first bet could.
    // All-in is your actual whole stack (3 chips = bet 3), or 10 on credit
    // when you are at 0 or below.
    const prevAmount = (state.bets[actor.id] || []).reduce((s, pl) => s + (pl.amount || 0), 0);
    const avail = (state.chips[actor.id] || 0) + prevAmount;
    const cap = Math.max(CREDIT_CAP, avail);
    const allIn = allInAmount(avail);
    if (amount > cap) { ctx.fail('You can risk at most ' + cap + ' of your chips this round.'); return; }
    if (amount > 0 && amount !== allIn && amount !== cap && !FIXED_BETS.includes(amount)) { ctx.fail('Bet 1, 2, 5, 10, or your whole stack.'); return; }
    if (prevAmount > 0) state.chips[actor.id] = (state.chips[actor.id] || 0) + prevAmount; // refund the old bet's stake
    if (amount > 0) state.chips[actor.id] = (state.chips[actor.id] || 0) - amount; // stake leaves now
    state.bets[actor.id] = amount > 0 ? [{ slot, amount }] : [];
    if (allBet(state, ctx)) reveal(state, ctx);
  },
  // host/TV: throw the current question out and draw a new one. Skipped
  // questions never come back this game.
  skip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase !== 'guess') return;
    ctx.clearTimer('wb');
    state.timerEnds = null;
    state.q = drawQuestion(state);
    state.guesses = {};
    state.step += 1;
    timer(state, ctx, state.guessTime, (st, c) => finishGuesses(st, c));
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'guess') finishGuesses(state, ctx);
    else if (state.phase === 'bet') reveal(state, ctx);
    else if (state.phase === 'reveal') nextRound(state, ctx);
  }
};

// Test bots: guess near the answer half the time and wildly off the rest,
// then bet on the winning slot more often than not (they can see the
// answer; they are test helpers). Bets use the real economy: one bet per
// round, on one slot, for a fixed amount — 1, 2, 5, 10, or all-in — so
// bot games exercise the same bets a player can place, including
// all-ins that win big or wipe the stack to 0.
function botGuess(answer) {
  if (!Number.isFinite(answer)) return 0;
  const r = Math.random();
  let g;
  if (r < 0.1) g = answer; // sometimes bang on
  else if (r < 0.5) g = answer * (0.75 + Math.random() * 0.55); // near: 0.75x-1.3x
  else if (r < 0.8) g = answer * (0.3 + Math.random() * 1.7); // mid: 0.3x-2x
  else g = answer * (0.05 + Math.random() * 4); // far: 0.05x-4x
  if (answer === 0) g = Math.floor(Math.random() * 20) - 5;
  if (!Number.isFinite(g)) g = answer;
  const a = Math.abs(g);
  if (a >= 100) g = Math.round(g);
  else if (a >= 10) g = Math.round(g * 10) / 10;
  else g = Math.round(g * 100) / 100;
  return g;
}
function bot(state, pid, ctx) {
  if (state.phase === 'guess' && state.guesses[pid] === undefined) {
    return { type: 'guess', value: botGuess(state.q.answer) };
  }
  if (state.phase === 'bet' && state.bets[pid] === undefined) {
    const cap = maxExtra(state, pid);
    const allIn = allInAmount(state.chips[pid] || 0);
    if (Math.random() < 0.1) return { type: 'bet', placements: [] }; // pass
    const winIdx = winningSlotIndex(state);
    const slot = Math.random() < 0.6 ? winIdx : Math.floor(Math.random() * state.board.length);
    // Fixed amounts only: 1, 2, 5, 10, or all-in (the whole stack, or
    // 10 on credit when broke — maxExtra is never below 10).
    const options = [1, 2, 5, 10].filter((a) => a <= cap);
    if (!options.includes(allIn)) options.push(allIn);
    const amount = Math.random() < 0.25 ? allIn : options[Math.floor(Math.random() * options.length)];
    return { type: 'bet', placements: [{ slot, amount }] };
  }
  if (state.phase === 'reveal' && Date.now() - (state.revealedAt || 0) > 2500) {
    return { type: 'next' };
  }
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.chips[p.id] === undefined) state.chips[p.id] = state.startingChips;
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  // Their guess and bet never count: discard them, then see if the round
  // is done without them. (The server calls this before removing the leaver
  // from ctx.players, so exclude them here.)
  delete state.guesses[pid];
  delete state.bets[pid];
  const rest = connectedIds(ctx).filter((x) => x !== pid);
  if (state.phase === 'guess' && rest.every((x) => state.guesses[x] !== undefined)) finishGuesses(state, ctx);
  else if (state.phase === 'bet' && rest.every((x) => state.bets[x] !== undefined)) reveal(state, ctx);
}

// A phone that has been away for a while (dead battery, locked screen):
// the server asks us to move past them if the round is waiting on them.
// Guess: if everyone else has guessed, show the board without them (no
// guess for them). Bet: they pass (bet nothing), so the reveal can come.
// Their seat and chips stay; they play on when they come back.
function autoSkip(state, pid, ctx) {
  const others = connectedIds(ctx).filter((x) => x !== pid);
  if (!others.length) return false; // nobody here: let the round timers run
  if (state.phase === 'guess') {
    if (state.guesses[pid] !== undefined) return false;
    if (!others.every((x) => state.guesses[x] !== undefined)) return false;
    finishGuesses(state, ctx);
    return true;
  }
  if (state.phase === 'bet') {
    if (state.bets[pid] !== undefined) return false;
    state.bets[pid] = []; // a pass: nothing staked, nothing lost
    if (others.every((x) => state.bets[x] !== undefined)) reveal(state, ctx);
    return true;
  }
  return false;
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  // While bets are open the standings show each stack as it was before the
  // bet (stake still counted), so the leaderboard never gives away who bet
  // how much before the reveal.
  const staked = (pid) => state.phase === 'bet' ? (state.bets[pid] || []).reduce((s, pl) => s + (pl.amount || 0), 0) : 0;
  const board = Object.keys(state.chips).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => { const c = (state.chips[pid] || 0) + staked(pid); return Object.assign(P(pid), { score: c, chips: c, gained: state.lastDelta[pid] || 0 }); })
    .sort((a, b) => b.chips - a.chips);
  // Per-round leaderboard: rank now, rank at the start of this round
  // (null on round 1 / for newcomers), and movement (positive = moved up).
  const rankList = board.map((e) => ({ id: e.id, score: e.score }));
  board.forEach((e) => {
    e.rank = rankOf(rankList, e.id);
    e.prevRank = state.prevBoard ? rankOf(state.prevBoard, e.id) : null;
    e.move = e.prevRank === null ? null : e.prevRank - e.rank;
  });
  const showBoard = state.phase === 'bet' || state.phase === 'reveal' || state.phase === 'over';
  const showAnswer = state.phase === 'reveal' || state.phase === 'over';
  const v = {
    phase: state.phase, step: state.step,
    round: state.round, rounds: state.rounds,
    finalRound: state.round >= state.rounds,
    category: state.category, startingChips: state.startingChips,
    guessTime: state.guessTime, betTime: state.betTime,
    q: state.q ? { text: state.q.question, category: state.q.category, unit: state.q.unit || '' } : null,
    answer: showAnswer && state.q ? state.q.answer : null,
    // Who has guessed is public; the numbers stay secret until the board
    // goes up (phones could read the view), except your own.
    guesses: Object.keys(state.guesses).map((pid) => Object.assign(P(pid), showBoard || pid === viewer.id ? { value: state.guesses[pid] } : {})),
    guessedCount: Object.keys(state.guesses).length,
    totalPlayers: connectedIds(ctx).length,
    board: showBoard ? state.board.map((s) => ({
      value: s.value, odds: s.odds, tooHigh: s.tooHigh,
      players: s.pids.map((pid) => P(pid))
    })) : null,
    noGuesses: showAnswer && !!state.noGuesses,
    winnerSlot: showAnswer ? state.winnerSlot : null,
    winningValue: showAnswer ? state.winningValue : null,
    betDone: Object.keys(state.bets),
    // Chips on the table: who put how much on which guess. With hideBets on (the default) they
    // stay hidden until the reveal; with it off they land on the TV as people bet.
    hideBets: !!state.hideBets,
    chips: (showAnswer || (showBoard && !state.hideBets)) ? [].concat(...Object.keys(state.bets).map((pid) => (state.bets[pid] || [])
      .filter((pl) => (pl.amount || 0) > 0).map((pl) => Object.assign(P(pid), { slot: pl.slot, amount: pl.amount })))) : [],
    payouts: showAnswer ? state.lastPayouts.map((p) => Object.assign(P(p.pid), { slot: p.slot, amount: p.amount, odds: p.odds, won: p.won, lost: p.lost, net: p.net })) : [],
    bonusPids: showAnswer ? state.lastBonusPids.slice() : [],
    exactPids: showAnswer ? state.lastExactPids.slice() : [],
    authorBonus: AUTHOR_BONUS,
    exactBonus: EXACT_BONUS,
    deltas: showAnswer ? state.lastDelta : {},
    scores: board,
    winners: state.winners || null,
    history: state.history.map((h) => ({
      round: h.round, q: h.q, category: h.category, unit: h.unit, answer: h.answer,
      winnerSlot: h.winnerSlot, winningValue: h.winningValue,
      board: h.board.map((s) => ({ value: s.value, odds: s.odds, tooHigh: s.tooHigh, players: s.pids.map((pid) => P(pid)) })),
      bets: h.bets.map((b) => Object.assign(P(b.pid), { placements: b.placements || [], amount: b.amount, delta: b.delta }))
    })),
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    const placed = state.bets[viewer.id];
    const myBet = placed || [];
    // maxExtra counts the stake already on the table from this round's
    // bet: on a re-bet it comes back first, so it is riskable again —
    // and never less than 10, so a broke player can always bet on credit.
    const stakedAmount = myBet.reduce((s, pl) => s + (pl.amount || 0), 0);
    v.me = {
      guessed: state.guesses[viewer.id] !== undefined,
      guess: state.guesses[viewer.id] !== undefined ? state.guesses[viewer.id] : null,
      chips: state.chips[viewer.id] || 0,
      // maxExtra = what All-in bets (your whole stack, or 10 on credit when
      // broke); cap = the most you may risk (never under 10, credit).
      maxExtra: allInAmount((state.chips[viewer.id] || 0) + stakedAmount),
      cap: Math.max(CREDIT_CAP, (state.chips[viewer.id] || 0) + stakedAmount),
      bet: placed !== undefined ? { placements: myBet.map((pl) => ({ slot: pl.slot, amount: pl.amount })),
        amount: myBet.reduce((s, pl) => s + (pl.amount || 0), 0) } : null,
      delta: showAnswer ? (state.lastDelta[viewer.id] || 0) : null,
      score: state.chips[viewer.id] || 0
    };
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot, oddsFor, winningSlotIndex, maxExtra, AUTHOR_BONUS, EXACT_BONUS, CREDIT_CAP };
