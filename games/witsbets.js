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
// is over the true answer. A winning bet returns the stake plus the odds
// as profit (bet 5 on a 3-to-1 slot, get 20 back); losing stakes go to
// the bank. Unlike the box game there is no 3-chip bonus for writing the
// winning guess, so every chip in play comes from the odds (or leaves
// play as a lost stake) and chip totals can be audited exactly.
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
    'Bet chips on any guess, even someone else\u2019s. Tap a guess, then drag the slider to size your bet, 0 to all-in. Closest without going over wins the round.',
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
    bets: {}, lastDelta: {}, lastPayouts: [],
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
  connectedIds(ctx).forEach((pid) => { if (state.bets[pid] === undefined) state.bets[pid] = { slot: null, amount: 0 }; });
  Object.keys(state.bets).forEach((pid) => {
    const bet = state.bets[pid];
    if (!bet || !bet.amount) { state.lastDelta[pid] = 0; return; }
    if (bet.slot === winIdx) {
      // Stake back plus the odds as profit.
      const back = bet.amount * (1 + state.board[winIdx].odds);
      state.chips[pid] = (state.chips[pid] || 0) + back;
      state.lastDelta[pid] = bet.amount * state.board[winIdx].odds;
      state.lastPayouts.push({ pid, amount: bet.amount, odds: state.board[winIdx].odds, won: back });
    } else {
      // Stake was already taken when the bet was placed.
      state.lastDelta[pid] = -bet.amount;
    }
  });
  state.history.push({
    round: state.round, q: state.q.question, category: state.q.category, unit: state.q.unit,
    answer, winnerSlot: winIdx, winningValue: state.winningValue,
    board: state.board.map((s) => ({ value: s.value, odds: s.odds, tooHigh: s.tooHigh, pids: s.pids.slice() })),
    bets: Object.keys(state.bets).map((pid) => ({ pid, slot: state.bets[pid].slot, amount: state.bets[pid].amount, delta: state.lastDelta[pid] || 0 }))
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
  state.history.forEach((h) => {
    (h.bets || []).forEach((b) => {
      if (b.delta > 0 && (!biggest || b.delta > biggest.delta)) biggest = { pid: b.pid, delta: b.delta, round: h.round };
    });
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
  bet(state, actor, { slot, amount }, ctx) {
    if (state.phase !== 'bet') return;
    if (state.bets[actor.id] !== undefined) return; // first bet locks in
    const amt = Number(amount);
    if (!Number.isInteger(amt) || amt < 0) { ctx.fail('Pick how many chips to bet.'); return; }
    const have = state.chips[actor.id] || 0;
    if (amt > have) { ctx.fail('You only have ' + have + ' chips.'); return; }
    if (amt === 0) { // pass: bet nothing
      state.bets[actor.id] = { slot: null, amount: 0 };
    } else {
      const s = Number(slot);
      if (!Number.isInteger(s) || s < 0 || s >= state.board.length) { ctx.fail('Pick a guess to bet on.'); return; }
      state.bets[actor.id] = { slot: s, amount: amt };
      state.chips[actor.id] = have - amt; // stake leaves your stack now, back (plus winnings) at reveal
    }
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
// answer; they are test helpers). Bets use slider-style amounts: a preset
// fraction of the stack (0, 1/4, 1/2, 3/4, all-in) or any free value in
// between, so bot games exercise the same amounts a player can pick.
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
    const have = state.chips[pid] || 0;
    if (have <= 0 || Math.random() < 0.1) return { type: 'bet', slot: null, amount: 0 };
    const winIdx = winningSlotIndex(state);
    const slot = Math.random() < 0.6 ? winIdx : Math.floor(Math.random() * state.board.length);
    // Slider-style amount: a preset fraction of the stack, or any free
    // value from 0 to all-in.
    let amount;
    if (Math.random() < 0.4) amount = Math.floor(Math.random() * (have + 1));
    else amount = Math.round(have * anyOf([0, 0.25, 0.5, 0.5, 0.75, 1, 1]));
    return { type: 'bet', slot, amount };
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
    deltas: showAnswer ? state.lastDelta : {},
    scores: board,
    winners: state.winners || null,
    history: state.history.map((h) => ({
      round: h.round, q: h.q, category: h.category, unit: h.unit, answer: h.answer,
      winnerSlot: h.winnerSlot, winningValue: h.winningValue,
      board: h.board.map((s) => ({ value: s.value, odds: s.odds, tooHigh: s.tooHigh, players: s.pids.map((pid) => P(pid)) })),
      bets: h.bets.map((b) => Object.assign(P(b.pid), { slot: b.slot, amount: b.amount, delta: b.delta }))
    })),
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    const myBet = state.bets[viewer.id];
    v.me = {
      guessed: state.guesses[viewer.id] !== undefined,
      guess: state.guesses[viewer.id] !== undefined ? state.guesses[viewer.id] : null,
      chips: state.chips[viewer.id] || 0,
      bet: myBet ? { slot: myBet.slot, amount: myBet.amount } : null,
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

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, bot, oddsFor, winningSlotIndex };
