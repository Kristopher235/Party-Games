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
// CHIP ECONOMY — rebuilt Dec 9, 2026 from the original Wits & Wagers
// rules (North Star Games, 2nd edition / Deluxe), then corrected Dec 9
// evening: betting your own chips IS the game, so the earned-chip risk
// is uncapped — any amount up to your full stack, exactly like the
// original. The original gives every player TWO REUSABLE BETTING CHIPS
// per round: they are never lost, even on a losing bet, so nobody can
// ever go broke or be locked out. Players may ALSO risk poker chips they
// have already earned, on at most two different answers, up to their
// whole earned stack — and that is exactly how totals run away (our bots
// reached ~40,000 chips: bet half your stack, win 3-to-1, repeat — pure
// compounding). That compounding is accepted here: the questions are
// hard and absurd enough that nobody bets huge confidently, and a
// full-stack loss wipes you to 0 (free tokens still let you play).
//  * FREE TOKENS: 2 per round, each worth 10 chips of house money.
//    Place 0-2 tokens on one or two slots. They are never deducted from
//    your stack and never lost: a winning token pays its 10 chips back
//    PLUS the odds as profit, from the bank; a losing token costs nothing.
//  * EARNED CHIPS: you may add ANY amount of your own chips per round,
//    up to your full stack, riding on your first token's slot. They are
//    deducted when placed: win and they come back plus the odds as
//    profit, lose and they are gone to the bank.
//  * AUTHOR BONUS: whoever wrote the winning guess gets +50 chips from
//    the bank (the original's +3, scaled to this economy: 2.5x a round's
//    free betting power, so writing the winning answer is the single
//    biggest prize in a round). Duplicate authors each get +50. The
//    too-high slot has no author, so it pays no bonus.
//  * STARTING CHIPS: 20 by default (setting), just a head start.
//  * MAX GAIN PER ROUND: unbounded by design. In one round a player
//    with S chips can gain 2 tokens x 10 x 7 (win both at 6-to-1) +
//    S x 6 (full stack at 6-to-1) + 50 bonus = 6S + 190 chips — and a
//    perfect all-in run multiplies the stack ~7x per round, so after 10
//    perfect rounds a 20-chip start could in theory reach ~5.6 billion.
//    In practice the questions are hard enough that nobody bets like
//    that with confidence. Chip totals still reconcile exactly every
//    round: net change = free-token payouts + earned-chip profit -
//    earned-chip losses + author bonuses, all from the bank except lost
//    earned chips.
//
// The old rules this replaces: the +3 author bonus (too small once
// totals grew), the 50%-of-stack max-bet cap (replaced by the fixed
// allowance — there is no all-in any more, the allowance IS the cap),
// and the bankruptcy credit (replaced — free tokens every round mean
// a player at 0 chips still bets 20 chips of house money each round).
// The Dec 9 fixed 10-chip earned cap is also gone: the cap is your
// full stack, per the original game and the user's Dec 9 correction.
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
    'Type your guess on your phone. Any number goes, decimals too.',
    'Guesses go up on the TV smallest to largest, with odds: middle pays 2-to-1, edges pay more.',
    'Bet on the guess closest to the true answer — without going over. You get 2 free tokens (worth 10 🪙 each) every round: put both on one guess, or split them across two. They are never lost, even if you are wrong.',
    'You can also risk any amount of your own chips — up to your full stack — on your first token\u2019s guess. Win and they come back plus the odds; lose and they are gone.',
    'Whoever wrote the winning guess gets +50 🪙 from the bank.',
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
  { key: 'startingChips', label: 'Starting chips', type: 'select', default: 20, options: [
    { value: 10, label: '10 chips' }, { value: 20, label: '20 chips' }, { value: 30, label: '30 chips' }
  ] },
  { key: 'guessTime', label: 'Time to guess', type: 'select', default: 45, options: [
    { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '60 seconds' }
  ] },
  { key: 'betTime', label: 'Time to bet', type: 'select', default: 45, options: [
    { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '60 seconds' }
  ] }
];

const REVEAL_MS = 10000;
const TOO_HIGH_ODDS = 6;
const MAX_GUESS = 1e12;
const FREE_TOKENS = 2;    // reusable betting chips per round, from the original game
const TOKEN_VALUE = 10;   // each free token is worth 10 chips of house money
const AUTHOR_BONUS = 50;  // +50 chips from the bank to each winning-guess author

// Largest amount of your OWN chips you may risk this round: your full
// stack, per the original game. No cap — a full-stack bet that loses
// wipes you to 0, and a full-stack bet that wins pays the odds on the
// whole stack. Free tokens are separate and unlimited by the stack —
// a player at 0 chips still gets 2 free tokens every round.
function maxExtra(state, pid) {
  return Math.max(0, state.chips[pid] || 0);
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
    startingChips: Number(s.startingChips) || 20,
    guessTime: Number(s.guessTime) || 45,
    betTime: Number(s.betTime) || 45,
    pool: questionPool(s), deck: [], used: [],
    names: {}, colors: {}, chips: {},
    q: null, guesses: {}, board: [],
    bets: {}, lastDelta: {}, lastPayouts: [], lastBonusPids: [],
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
  state.winnerSlot = null;
  state.winningValue = null;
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
      const stakeValue = pl.tokens * TOKEN_VALUE + pl.extra;
      if (pl.slot === winIdx) {
        // Stake back plus the odds as profit. Tokens are house money, so
        // their whole payout is new chips from the bank; extra chips were
        // deducted at bet time, so they come back too. Net gain from this
        // placement = token payout + the odds on the extra.
        const back = stakeValue * (1 + state.board[winIdx].odds);
        state.chips[pid] = (state.chips[pid] || 0) + back;
        delta += back - pl.extra;
        state.lastPayouts.push({ pid, amount: stakeValue, odds: state.board[winIdx].odds, won: back });
      } else {
        // Losing tokens cost nothing (they were never yours); lost extra
        // chips were already taken when the bet was placed.
        delta -= pl.extra;
      }
    });
    state.lastDelta[pid] = delta;
  });
  // Author bonus (real Wits & Wagers, scaled to this economy): whoever
  // wrote the winning guess gets +50 chips from the BANK. This is an
  // explicit injection, not a transfer: no other player loses chips for
  // it, and the bonus is folded into the author's round delta, so the
  // round still reconciles exactly (net change = free-token payouts +
  // earned-chip profit - earned-chip losses + 50 per author).
  // The too-high slot has no author, so it pays no bonus. Duplicate
  // winners each wrote the guess, so each gets +50.
  state.lastBonusPids = [];
  if (!state.board[winIdx].tooHigh) {
    state.lastBonusPids = state.board[winIdx].pids.slice();
    state.lastBonusPids.forEach((pid) => {
      state.chips[pid] = (state.chips[pid] || 0) + AUTHOR_BONUS;
      state.lastDelta[pid] = (state.lastDelta[pid] || 0) + AUTHOR_BONUS;
    });
  }
  state.history.push({
    round: state.round, q: state.q.question, category: state.q.category, unit: state.q.unit,
    answer, winnerSlot: winIdx, winningValue: state.winningValue,
    bonusPids: state.lastBonusPids.slice(), authorBonus: AUTHOR_BONUS,
    board: state.board.map((s) => ({ value: s.value, odds: s.odds, tooHigh: s.tooHigh, pids: s.pids.slice() })),
    bets: Object.keys(state.bets).map((pid) => {
      const pls = state.bets[pid] || [];
      return { pid, placements: pls.map((pl) => ({ slot: pl.slot, tokens: pl.tokens, extra: pl.extra })),
        amount: pls.reduce((s, pl) => s + pl.tokens * TOKEN_VALUE + pl.extra, 0),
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
    // somebody actually bet on (tokens or own chips) and won. A 2:1
    // middle slot is not a longshot, so only 3:1 or better counts.
    if (h.winnerSlot !== null && h.winnerSlot !== undefined) {
      const winSlot = (h.board || [])[h.winnerSlot];
      const odds = winSlot ? winSlot.odds : 0;
      if (odds >= 3) {
        const winners = (h.bets || []).filter((b) => (b.placements || []).some((pl) =>
          pl.slot === h.winnerSlot && (pl.tokens * TOKEN_VALUE + pl.extra) > 0)).map((b) => b.pid);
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
    bestMoment = name(exactTop) + ' guessed the answer exactly' + (exactCount[exactTop] > 1 ? ' — ' + exactCount[exactTop] + ' times' : '') + '.';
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
    if (state.guesses[actor.id] !== undefined) return; // first guess locks in
    const v = Number(value);
    if (!Number.isFinite(v)) { ctx.fail('Type a number.'); return; }
    if (Math.abs(v) > MAX_GUESS) { ctx.fail('That number is too big.'); return; }
    state.guesses[actor.id] = v;
    if (allGuessed(state, ctx)) finishGuesses(state, ctx);
  },
  // Place your bet for the round: up to 2 free tokens (worth 10 chips
  // each, never lost) on one or two slots, plus any amount of your own
  // chips up to your full stack riding on your first token's slot.
  // Accepts either
  // { placements: [{ slot, tokens, extra }, ...] } or a single
  // { slot, tokens, extra }. An empty bet (or no tokens and no extra)
  // is a pass. Earned chips leave your stack now; free tokens never do.
  bet(state, actor, msg, ctx) {
    if (state.phase !== 'bet') return;
    if (state.bets[actor.id] !== undefined) return; // first bet locks in
    let placements = [];
    // The phone sends placements as a JSON string in a hidden form
    // input; bots and tests send the array directly.
    let raw = msg.placements;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { ctx.fail('That bet did not come through. Try again.'); return; }
    }
    if (Array.isArray(raw)) placements = raw;
    else if (msg.slot !== undefined && msg.slot !== null) placements = [{ slot: msg.slot, tokens: msg.tokens || 0, extra: msg.extra || 0 }];
    if (!Array.isArray(placements) || placements.length > 2) { ctx.fail('Bet on at most two guesses.'); return; }
    const seen = new Set();
    let tokens = 0, extra = 0;
    for (const pl of placements) {
      const s = Number(pl.slot);
      if (!Number.isInteger(s) || s < 0 || s >= state.board.length) { ctx.fail('Pick a guess to bet on.'); return; }
      if (seen.has(s)) { ctx.fail('One bet per guess.'); return; }
      seen.add(s);
      const t = Number(pl.tokens) || 0, e = Number(pl.extra) || 0;
      if (!Number.isInteger(t) || t < 0 || t > FREE_TOKENS) { ctx.fail('You only have ' + FREE_TOKENS + ' free tokens.'); return; }
      if (!Number.isInteger(e) || e < 0) { ctx.fail('Pick how many of your own chips to risk.'); return; }
      tokens += t; extra += e;
    }
    if (tokens > FREE_TOKENS) { ctx.fail('You only have ' + FREE_TOKENS + ' free tokens.'); return; }
    const cap = maxExtra(state, actor.id);
    if (extra > cap) { ctx.fail('You can risk at most ' + cap + ' of your own chips this round.'); return; }
    const clean = placements.map((pl) => ({ slot: Number(pl.slot), tokens: Number(pl.tokens) || 0, extra: Number(pl.extra) || 0 }));
    if (extra > 0) state.chips[actor.id] = (state.chips[actor.id] || 0) - extra; // earned stake leaves now; tokens are free
    state.bets[actor.id] = clean;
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
// answer; they are test helpers). Bets use the real economy: 2 free
// tokens (both on one slot, or split across two) plus any amount of earned
// chips up to the full stack riding on the first token's slot, so bot
// games exercise the same bets a player can place — including all-ins
// that win big or wipe the stack to 0.
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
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
    if (Math.random() < 0.1) return { type: 'bet', placements: [] }; // pass
    const winIdx = winningSlotIndex(state);
    const slot = Math.random() < 0.6 ? winIdx : Math.floor(Math.random() * state.board.length);
    // 2 free tokens: both on one slot, or split across two slots.
    const placements = [];
    if (Math.random() < 0.6 || state.board.length < 2) {
      placements.push({ slot, tokens: 2, extra: 0 });
    } else {
      let other = Math.floor(Math.random() * state.board.length);
      if (other === slot) other = (other + 1) % state.board.length;
      placements.push({ slot, tokens: 1, extra: 0 }, { slot: other, tokens: 1, extra: 0 });
    }
    // Earned chips ride on the first token's slot: 0 up to the full stack.
    if (cap > 0 && Math.random() < 0.7) {
      placements[0].extra = Math.random() < 0.4 ? Math.floor(Math.random() * (cap + 1)) : Math.round(cap * anyOf([0, 0.5, 1, 1]));
    }
    return { type: 'bet', placements };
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

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const board = Object.keys(state.chips).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), { score: state.chips[pid], chips: state.chips[pid], gained: state.lastDelta[pid] || 0 }))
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
    freeTokens: FREE_TOKENS, tokenValue: TOKEN_VALUE,
    category: state.category, startingChips: state.startingChips,
    q: state.q ? { text: state.q.question, category: state.q.category, unit: state.q.unit || '' } : null,
    answer: showAnswer && state.q ? state.q.answer : null,
    guesses: Object.keys(state.guesses).map((pid) => Object.assign(P(pid), { value: state.guesses[pid] })),
    guessedCount: Object.keys(state.guesses).length,
    totalPlayers: connectedIds(ctx).length,
    board: showBoard ? state.board.map((s) => ({
      value: s.value, odds: s.odds, tooHigh: s.tooHigh,
      players: s.pids.map((pid) => P(pid))
    })) : null,
    winnerSlot: showAnswer ? state.winnerSlot : null,
    winningValue: showAnswer ? state.winningValue : null,
    betDone: Object.keys(state.bets),
    payouts: showAnswer ? state.lastPayouts.map((p) => Object.assign(P(p.pid), { amount: p.amount, odds: p.odds, won: p.won })) : [],
    bonusPids: showAnswer ? state.lastBonusPids.slice() : [],
    authorBonus: AUTHOR_BONUS,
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
    v.me = {
      guessed: state.guesses[viewer.id] !== undefined,
      guess: state.guesses[viewer.id] !== undefined ? state.guesses[viewer.id] : null,
      chips: state.chips[viewer.id] || 0,
      maxExtra: maxExtra(state, viewer.id),
      bet: placed !== undefined ? { placements: myBet.map((pl) => ({ slot: pl.slot, tokens: pl.tokens, extra: pl.extra })),
        tokens: myBet.reduce((s, pl) => s + pl.tokens, 0),
        extra: myBet.reduce((s, pl) => s + pl.extra, 0) } : null,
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

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, bot, oddsFor, winningSlotIndex, maxExtra, FREE_TOKENS, TOKEN_VALUE, AUTHOR_BONUS };
