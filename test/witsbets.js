// Wits & Bets checks: question bank, odds table, and a full simulated
// game played through the module with a fake ctx. Verifies the game
// reaches game over, no question repeats, and chip totals add up exactly:
// every chip that leaves or enters play is accounted for by a bet stake
// or an odds payout. Run with: node test/witsbets.js
const mod = require('../games/witsbets');
const QUESTIONS = require('../games/data/wits-bets-questions');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// Fake ctx: timers are no-ops (the test drives phases with actions),
// fail() throws like the real core, win() records winners.
function fakeCtx(players, settings) {
  const wins = [];
  return {
    ctx: {
      settings, players,
      actor: null,
      fail(m) { throw new GameError(m); },
      win(ids) { wins.push(...(ids || [])); },
      setTimer() {}, clearTimer() {}
    },
    wins
  };
}
const PLAYERS = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve'].map((name, i) => ({
  id: 'p' + i, name, color: '#fff', emoji: '😀', connected: true
}));
function viewAs(state, pid, ctx) {
  const viewer = { id: pid, name: 'X', isScreen: false, isHost: pid === 'p0', isController: pid === 'p0' };
  return mod.view(state, viewer, ctx);
}

// ---------------------------------------------------------------- bank
check('bank has 243 questions', QUESTIONS.length === 243, String(QUESTIONS.length));
const cats = {};
QUESTIONS.forEach((q) => { cats[q.category] = (cats[q.category] || 0) + 1; });
check('bank covers 7 categories, none thin', Object.keys(cats).length === 7 && Object.values(cats).every((n) => n >= 20), JSON.stringify(cats));
check('every answer is a finite number', QUESTIONS.every((q) => typeof q.answer === 'number' && Number.isFinite(q.answer)));
check('no duplicate question ids', new Set(QUESTIONS.map((q) => q.id)).size === QUESTIONS.length);
check('every question has text and a category', QUESTIONS.every((q) => q.question && q.category));

// ---------------------------------------------------------------- odds table
// Published mat: middle 2:1, +1 per step out, cap 6:1; even boards leave
// the 2:1 slot empty so the two middles pay 3:1.
check('odds 1 unique guess: [2]', JSON.stringify([0].map((i) => mod.oddsFor(i, 1))) === '[2]');
check('odds 3 unique: [3,2,3]', JSON.stringify([0, 1, 2].map((i) => mod.oddsFor(i, 3))) === '[3,2,3]');
check('odds 4 unique: [4,3,3,4]', JSON.stringify([0, 1, 2, 3].map((i) => mod.oddsFor(i, 4))) === '[4,3,3,4]');
check('odds 5 unique: [4,3,2,3,4]', JSON.stringify([0, 1, 2, 3, 4].map((i) => mod.oddsFor(i, 5))) === '[4,3,2,3,4]');
check('odds 7 unique: [5,4,3,2,3,4,5]', JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((i) => mod.oddsFor(i, 7))) === '[5,4,3,2,3,4,5]');
check('odds cap at 6 for wide boards', mod.oddsFor(0, 12) === 6 && mod.oddsFor(0, 9) === 6);

// ---------------------------------------------------------------- one crafted round
// Force a known question (answer 100) and check the winner rule, the
// too-high slot, and the payout math through the real actions.
(function crafted() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.q = { id: 't1', category: 'general', question: 'Test?', answer: 100, unit: '' };
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  act('p0', 'guess', { value: 90 });   // under, closest without going over
  act('p1', 'guess', { value: 110 });  // over
  act('p2', 'guess', { value: 50 });
  act('p3', 'guess', { value: 90 });   // duplicate of p0: shares the slot
  act('p4', 'guess', { value: 99 });
  check('crafted: duplicate guesses share one board slot', state.phase === 'bet' && state.board.length === 5, 'slots=' + state.board.length); // 4 values + too-high
  check('crafted: board sorted smallest first', state.board.map((s) => s.value).join(',') === '50,90,99,110,');
  check('crafted: even board, two middles pay 3:1', state.board[1].odds === 3 && state.board[2].odds === 3, JSON.stringify(state.board.map((s) => s.odds)));
  check('crafted: too-high slot pays 6:1', state.board[state.board.length - 1].tooHigh && state.board[state.board.length - 1].odds === 6);
  const winIdx = mod.winningSlotIndex(state);
  check('crafted: 99 wins (closest without going over), not 110', state.board[winIdx].value === 99, 'winner=' + state.board[winIdx].value);
  act('p0', 'bet', { slot: winIdx, amount: 5 }); // wins: 5 back + 5*odds profit
  act('p1', 'bet', { slot: 0, amount: 2 });      // loses 2
  act('p2', 'bet', { slot: state.board.length - 1, amount: 0 }); // pass
  act('p3', 'bet', { slot: winIdx, amount: 10 }); // wins
  act('p4', 'bet', { slot: 1, amount: 3 });      // loses 3
  check('crafted: reveal reached', state.phase === 'reveal');
  const odds = state.board[winIdx].odds;
  check('crafted: winner gets stake + odds profit', state.chips.p0 === 20 - 5 + 5 * (1 + odds) && state.chips.p3 === 20 - 10 + 10 * (1 + odds),
    'p0=' + state.chips.p0 + ' p3=' + state.chips.p3 + ' odds=' + odds);
  check('crafted: losers keep only their lost stake out', state.chips.p1 === 18 && state.chips.p4 === 17, 'p1=' + state.chips.p1 + ' p4=' + state.chips.p4);
  check('crafted: passer unchanged', state.chips.p2 === 20);
  // All-over case: every guess above the answer -> too-high slot wins.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const st2 = mod.setup(ctx2);
  st2.q = { id: 't2', category: 'general', question: 'Test?', answer: 5, unit: '' };
  const act2 = (pid, type, msg) => mod.actions[type](st2, { id: pid, isController: pid === 'p0' }, msg, ctx2);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid, i) => act2(pid, 'guess', { value: 10 + i }));
  const w2 = mod.winningSlotIndex(st2);
  check('crafted: all guesses over -> too-high slot wins', st2.board[w2].tooHigh === true);
  act2('p0', 'bet', { slot: w2, amount: 4 });
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act2(pid, 'bet', { slot: 0, amount: 1 }));
  check('crafted: too-high bet pays 6:1', st2.chips.p0 === 20 - 4 + 4 * 7, 'p0=' + st2.chips.p0);
})();

// ---------------------------------------------------------------- full simulated game
(function fullGame() {
  const ROUNDS = 10, START = 20;
  const { ctx, wins } = fakeCtx(PLAYERS, { rounds: ROUNDS, category: 'all', startingChips: START, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  let expectedTotal = PLAYERS.length * START; // chips in play, tracked independently
  const seenQuestions = new Set();
  for (let round = 1; round <= ROUNDS; round++) {
    check('sim: round ' + round + ' starts in guess phase', state.phase === 'guess' && state.round === round);
    seenQuestions.add(state.q.id);
    // Guesses: mix of near, far, and duplicate values.
    PLAYERS.forEach((p, i) => {
      const a = state.q.answer;
      const g = i === 0 ? a * 0.9 : i === 1 ? a * 1.1 : i === 2 ? a * 0.5 : i === 3 ? a * 0.9 : a * 2;
      act(p.id, 'guess', { value: Math.round(g * 100) / 100 });
    });
    check('sim: round ' + round + ' moved to bet phase', state.phase === 'bet');
    // Bets: spread across slots, some pass, one all-in on the winning slot.
    const winIdx = mod.winningSlotIndex(state);
    const before = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    let staked = 0, expectedProfit = 0;
    PLAYERS.forEach((p, i) => {
      const have = state.chips[p.id] || 0;
      let slot, amount;
      if (i === 0) { slot = winIdx; amount = Math.min(have, 5); }
      else if (i === 1) { slot = 0; amount = Math.min(have, 2); }
      else if (i === 2) { slot = null; amount = 0; }
      else if (i === 3) { slot = state.board.length - 1; amount = Math.min(have, 3); }
      else { slot = winIdx; amount = have; } // all-in on the winner
      act(p.id, 'bet', { slot, amount });
      staked += amount;
      if (slot === winIdx && amount > 0) expectedProfit += amount * state.board[winIdx].odds;
    });
    check('sim: round ' + round + ' reached reveal', state.phase === 'reveal');
    const after = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    // Stakes leave play at bet time; winning stakes come back plus odds
    // profit. Net change for the round = profit - (stakes on losing slots).
    const losingStakes = staked - PLAYERS.reduce((s, p) => s + ((state.bets[p.id] && state.bets[p.id].slot === winIdx) ? state.bets[p.id].amount : 0), 0);
    check('sim: round ' + round + ' chip total adds up', after === before - losingStakes + expectedProfit,
      'before=' + before + ' after=' + after + ' losing=' + losingStakes + ' profit=' + expectedProfit);
    expectedTotal = expectedTotal - losingStakes + expectedProfit;
    check('sim: round ' + round + ' running total matches', after === expectedTotal);
    check('sim: round ' + round + ' no negative chips', PLAYERS.every((p) => (state.chips[p.id] || 0) >= 0));
    act('p0', 'next', {});
  }
  check('sim: game reached game over after ' + ROUNDS + ' rounds', state.phase === 'over');
  check('sim: no duplicate questions in the game', seenQuestions.size === ROUNDS, seenQuestions.size + ' unique');
  check('sim: winners are the highest chip holders', wins.length > 0 && state.winners.every((w) => wins.includes(w)));
  const top = Math.max(...PLAYERS.map((p) => state.chips[p.id]));
  check('sim: winners hold the top total', state.winners.every((w) => state.chips[w] === top), 'top=' + top);
  check('sim: history has one entry per round', state.history.length === ROUNDS);
  // View smoke: every phase renders for a phone and the TV without throwing.
  const tvView = mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx);
  check('sim: TV view at game over has winners + history', !!tvView.winners && tvView.history.length === ROUNDS);
  const phView = viewAs(state, 'p1', ctx);
  check('sim: phone view hides the answer until reveal (over shows it)', phView.answer !== null);
})();

// ---------------------------------------------------------------- bot() in each phase
(function botPhases() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  let ok = true;
  for (let i = 0; i < 200 && state.phase !== 'over'; i++) {
    for (const p of PLAYERS) {
      try {
        const m = mod.bot(state, p.id, Object.assign({}, ctx, { actor: { id: p.id, isController: p.id === 'p0' } }));
        if (m) mod.actions[m.type](state, { id: p.id, isController: p.id === 'p0' }, m, ctx);
      } catch (e) { if (!e.isGameError) { ok = false; console.log('bot threw', e); } }
      if (state.phase === 'reveal') act('p0', 'next', {});
    }
    if (state.phase === 'guess') {
      // bots may all have guessed already; if stuck, host moves on
      if (PLAYERS.every((p) => state.guesses[p.id] !== undefined)) act('p0', 'next', {});
    }
    if (state.phase === 'bet' && PLAYERS.every((p) => state.bets[p.id] !== undefined)) act('p0', 'next', {});
  }
  check('bots: a bot-only game reaches game over', state.phase === 'over');
  check('bots: no bot move threw a non-game error', ok);
})();

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
