// Wits & Bets checks: question bank, odds table, the chip economy, and a
// full simulated game played through the module with a fake ctx. Verifies
// the game reaches game over, no question repeats, and chip totals add up
// exactly every round: every chip that leaves or enters play is accounted
// for by a free-token payout, an earned-chip profit or loss, or the +50
// author bonus the bank injects for the winning guess. Run with:
// node test/witsbets.js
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
check('bank has 287+ questions', QUESTIONS.length >= 287, String(QUESTIONS.length));
const cats = {};
QUESTIONS.forEach((q) => { cats[q.category] = (cats[q.category] || 0) + 1; });
check('bank covers 7 categories, none thin', Object.keys(cats).length === 7 && Object.values(cats).every((n) => n >= 20), JSON.stringify(cats));
check('every answer is a finite number', QUESTIONS.every((q) => typeof q.answer === 'number' && Number.isFinite(q.answer)));
check('no duplicate question ids', new Set(QUESTIONS.map((q) => q.id)).size === QUESTIONS.length);
check('no duplicate question text', new Set(QUESTIONS.map((q) => q.question.toLowerCase())).size === QUESTIONS.length);
check('no question contains its own answer', QUESTIONS.every((q) => !q.question.includes(String(q.answer))));
// Dec 9, 2026 difficulty audits: the first cut 141 know-for-sure
// questions, the second cut 223 more (famous dates/counts, movie runtimes,
// season counts, sports rule numbers, every nutrition-label calorie count,
// the whole "first X was in year Y" run). If one comes back, an audit regressed.
const REMOVED_TRIVIAL = ('w3 w8 w21 w22 w28 w29 w41 w47 w50 w51 w53 w55 w56 w57 w58 w59 w60 w61 w62 w64 w65 w67 w68 w69 w70 w71 w72 w73 w75 w76 w77 w78 w79 w80 w81 w82 w83 w84 w85 w86 w87 w94 w95 w98 w99 w101 w103 w104 w105 w106 w107 w108 w109 w114 w115 w116 w117 w118 w119 w120 w121 w122 w124 w125 w126 w127 w128 w129 w130 w134 w142 w144 w145 w146 w147 w148 w149 w150 w151 w152 w153 w154 w155 w157 w159 w160 w161 w162 w163 w165 w166 w167 w168 w169 w170 w171 w172 w173 w174 w175 w176 w177 w180 w181 w182 w183 w184 w185 w186 w187 w188 w189 w190 w192 w194 w196 w204 w206 w208 w209 w210 w214 w217 w218 w222 w223 w224 w225 w226 w227 w228 w229 w230 w231 w232 w233 w237 w238 w240 w242 w243 ' +
  'w4 w5 w46 w245 w246 w247 w248 w249 w250 w251 w252 w258 w259 w260 w264 w9 w10 w12 w88 w89 w90 w91 w92 w93 w96 w97 w158 w191 w197 w212 w213 w216 w265 w266 w267 w270 w271 w275 w13 w14 w15 w16 w17 w19 w156 w164 w205 w207 w283 w284 w286 w287 w288 w289 w290 w291 w292 w293 w294 w295 w296 w297 w298 w299 w300 w301 w302 w303 w304 w305 w306 w307 w308 w309 w310 w311 w312 w313 w314 w315 w20 w23 w24 w25 w26 w27 w110 w111 w112 w113 w219 w220 w221 w316 w317 w318 w319 w320 w321 w322 w323 w324 w325 w326 w327 w328 w329 w330 w331 w332 w333 w334 w335 w336 w337 w338 w339 w340 w30 w31 w32 w33 w34 w35 w36 w37 w38 w39 w123 w193 w195 w382 w383 w384 w385 w386 w387 w388 w389 w390 w391 w392 w393 w394 w395 w396 w397 w398 w400 w401 w402 w403 w43 w48 w52 w54 w63 w66 w74 w347 w349 w350 w351 w352 w353 w354 w355 w359 w360 w361 w363 w364 w365 w366 w367 w368 w369 w371 w372 w375 w379 w380 w131 w132 w133 w135 w136 w137 w138 w139 w140 w141 w143 w178 w179 w234 w235 w236 w239 w404 w406 w407 w408 w409 w410 w411 w412 w413 w414 w415 w416 w417 w418 w419 w420 w421 w422 w423 w424 w425 w426 w427 w428').split(' ');
check('removed trivial questions are gone (' + REMOVED_TRIVIAL.length + ')', REMOVED_TRIVIAL.every((id) => !QUESTIONS.some((q) => q.id === id)));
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

// ---------------------------------------------------------------- the chip economy
// Original Wits & Wagers (North Star Games, 2nd ed / Deluxe): 2 reusable
// betting chips per round that are never lost, plus earned poker chips
// you may risk on at most two answers — up to your WHOLE earned stack.
// The Dec 9 rebuild first capped that risk at a fixed 10 per round, but
// betting your own chips is part of the game, so the cap is gone: the
// most any player can gain in one round is 2 tokens x 10 x 7 + full
// stack x 6 + 50 bonus = 6 x stack + 190 chips, and a perfect all-in run
// multiplies the stack ~7x per round. That compounding is accepted: the
// questions are hard/absurd enough that nobody bets huge confidently,
// and a full-stack loss wipes you to 0 (free tokens still let you play).
check('economy constants', mod.FREE_TOKENS === 2 && mod.TOKEN_VALUE === 10 && mod.AUTHOR_BONUS === 50 && mod.EXTRA_CAP === undefined,
  'tokens=' + mod.FREE_TOKENS + ' value=' + mod.TOKEN_VALUE + ' extraCap=' + mod.EXTRA_CAP + ' bonus=' + mod.AUTHOR_BONUS);
check('maxExtra: 20 chips -> 20 (full stack, no cap)', mod.maxExtra({ chips: { p0: 20 } }, 'p0') === 20);
check('maxExtra: 5 chips -> 5 (never more than the stack)', mod.maxExtra({ chips: { p0: 5 } }, 'p0') === 5);
check('maxExtra: 0 chips -> 0 (free tokens still cover you)', mod.maxExtra({ chips: { p0: 0 } }, 'p0') === 0);

// A bet-phase game with a known board, for validation checks.
function betGame(chips) {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.q = { id: 't-cap', category: 'general', question: 'Test?', answer: 100, unit: '' };
  PLAYERS.forEach((p, i) => mod.actions.guess(state, { id: p.id, isController: p.id === 'p0' }, { value: 50 + i * 10 }, ctx));
  PLAYERS.forEach((p) => { state.chips[p.id] = chips; });
  return { ctx, state };
}
const tryBet = (state, ctx, pid, msg) => {
  try { mod.actions.bet(state, { id: pid, isController: pid === 'p0' }, msg, ctx); return 'ok'; }
  catch (e) { return e.isGameError ? 'rejected' : 'threw: ' + e.message; }
};
const winIdxOf = (state) => mod.winningSlotIndex(state);
(function economyValidation() {
  let g = betGame(20);
  const w = winIdxOf(g.state);
  check('bet: 3 free tokens is rejected', tryBet(g.state, g.ctx, 'p0', { placements: [{ slot: w, tokens: 3, extra: 0 }] }) === 'rejected');
  check('bet: 3 slots is rejected', tryBet(g.state, g.ctx, 'p0', { placements: [{ slot: 0, tokens: 1, extra: 0 }, { slot: 1, tokens: 1, extra: 0 }, { slot: 2, tokens: 0, extra: 0 }] }) === 'rejected');
  check('bet: 11 earned chips is accepted (no cap — 11 is within a 20 stack)', (() => {
    const g0 = betGame(20);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), tokens: 0, extra: 11 }] }) === 'ok';
  })());
  check('bet: betting the full stack is accepted', (() => {
    const g2 = betGame(20);
    return tryBet(g2.state, g2.ctx, 'p0', { placements: [{ slot: winIdxOf(g2.state), tokens: 0, extra: 20 }] }) === 'ok';
  })());
  check('bet: more earned chips than the stack is rejected', (() => {
    const g2 = betGame(5);
    return tryBet(g2.state, g2.ctx, 'p0', { placements: [{ slot: winIdxOf(g2.state), tokens: 0, extra: 6 }] }) === 'rejected';
  })());
  check('bet: split tokens across two slots is accepted', tryBet(g.state, g.ctx, 'p0', { placements: [{ slot: w, tokens: 1, extra: 5 }, { slot: 0, tokens: 1, extra: 0 }] }) === 'ok');
  check('bet: earned chips leave the stack at bet time, tokens do not', g.state.chips.p0 === 15, 'p0=' + g.state.chips.p0);
  check('bet: JSON-string placements (phone format) are accepted', (() => {
    const g3 = betGame(20);
    return tryBet(g3.state, g3.ctx, 'p1', { placements: JSON.stringify([{ slot: winIdxOf(g3.state), tokens: 2, extra: 0 }]) }) === 'ok';
  })());
  check('bet: a player at 0 chips still bets 2 free tokens', (() => {
    const g4 = betGame(0);
    const r = tryBet(g4.state, g4.ctx, 'p0', { placements: [{ slot: winIdxOf(g4.state), tokens: 2, extra: 0 }] });
    return r === 'ok' && g4.state.chips.p0 === 0;
  })());
  check('bet: a player at 0 chips cannot risk earned chips', (() => {
    const g5 = betGame(0);
    return tryBet(g5.state, g5.ctx, 'p0', { placements: [{ slot: 0, tokens: 0, extra: 1 }] }) === 'rejected';
  })());
  check('bet: passing counts, so the round can reveal', (() => {
    const g6 = betGame(20);
    PLAYERS.forEach((p) => mod.actions.bet(g6.state, { id: p.id, isController: p.id === 'p0' }, { placements: [] }, g6.ctx));
    return g6.state.phase === 'reveal';
  })());
  check('bet: losing free tokens costs nothing', (() => {
    const g7 = betGame(20);
    mod.actions.bet(g7.state, { id: 'p0', isController: true }, { placements: [{ slot: 0, tokens: 2, extra: 0 }] }, g7.ctx);
    PLAYERS.slice(1).forEach((p) => mod.actions.bet(g7.state, { id: p.id, isController: false }, { placements: [] }, g7.ctx));
    return g7.state.chips.p0 === 20 && g7.state.lastDelta.p0 === 0;
  })());
  check('view: phone gets maxExtra (full stack) + token economy', (() => {
    const g8 = betGame(20);
    const v = viewAs(g8.state, 'p0', g8.ctx);
    return v.me.maxExtra === 20 && v.freeTokens === 2 && v.tokenValue === 10 && v.extraCap === undefined;
  })());
})();

// ---------------------------------------------------------------- full-stack bets
// Betting your own chips is part of the game: any amount up to the full
// stack rides on the first token's slot. A full-stack win pays the odds
// on the whole stack; a full-stack loss wipes you to exactly 0, never
// below; and a player at 0 still plays every round on the free tokens
// and can rebuild from nothing.
(function fullStack() {
  // Board: guesses 50, 60, 70, 80, 90, answer 100 -> 90 wins at 4:1.
  let g = betGame(20);
  const w = winIdxOf(g.state);
  check('full-stack: 90 wins at 4:1 on this board', g.state.board[w].value === 90 && g.state.board[w].odds === 4);
  // p0: 2 tokens + full 20 on the winner -> 20-20 + (20+20)*(1+4) = 200
  mod.actions.bet(g.state, { id: 'p0', isController: true }, { placements: [{ slot: w, tokens: 2, extra: 20 }] }, g.ctx);
  // p1: full 20 on a loser, no tokens -> 20-20 = 0
  mod.actions.bet(g.state, { id: 'p1', isController: false }, { placements: [{ slot: 0, tokens: 0, extra: 20 }] }, g.ctx);
  PLAYERS.slice(2).forEach((p) => mod.actions.bet(g.state, { id: p.id, isController: false }, { placements: [] }, g.ctx));
  check('full-stack: winning a full-stack bet pays correctly', g.state.chips.p0 === 200, 'p0=' + g.state.chips.p0);
  check('full-stack: losing a full-stack bet wipes the stack to 0', g.state.chips.p1 === 0, 'p1=' + g.state.chips.p1);
  check('full-stack: loser never goes below 0', g.state.chips.p1 >= 0 && g.state.lastDelta.p1 === -20, 'delta=' + g.state.lastDelta.p1);
  // Full-stack win on the 6:1 too-high slot: 20-20 + (20+20)*7 = 280.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const st2 = mod.setup(ctx2);
  st2.q = { id: 't-fs2', category: 'general', question: 'Test?', answer: 5, unit: '' };
  const act2 = (pid, type, msg) => mod.actions[type](st2, { id: pid, isController: pid === 'p0' }, msg, ctx2);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid, i) => act2(pid, 'guess', { value: 10 + i }));
  const w2 = mod.winningSlotIndex(st2);
  act2('p0', 'bet', { placements: [{ slot: w2, tokens: 2, extra: 20 }] });
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act2(pid, 'bet', { placements: [] }));
  check('full-stack: full stack on the 6:1 too-high slot pays 280', st2.chips.p0 === 280, 'p0=' + st2.chips.p0);
  // A player at 0 chips rebuilds on free tokens alone: 2 tokens on the
  // 4:1 winner from 0 -> 0 + 20*(1+4) = 100.
  const g3 = betGame(0);
  const w3 = winIdxOf(g3.state);
  mod.actions.bet(g3.state, { id: 'p0', isController: true }, { placements: [{ slot: w3, tokens: 2, extra: 0 }] }, g3.ctx);
  PLAYERS.slice(1).forEach((p) => mod.actions.bet(g3.state, { id: p.id, isController: false }, { placements: [] }, g3.ctx));
  check('full-stack: a player at 0 chips rebuilds on free tokens alone', g3.state.chips.p0 === 100, 'p0=' + g3.state.chips.p0);
  // ...and the wiped player keeps playing the next round: free tokens
  // again, no earned chips to risk, never below 0.
  const g4 = betGame(0);
  const w4 = winIdxOf(g4.state);
  mod.actions.bet(g4.state, { id: 'p0', isController: true }, { placements: [{ slot: w4, tokens: 1, extra: 0 }] }, g4.ctx);
  PLAYERS.slice(1).forEach((p) => mod.actions.bet(g4.state, { id: p.id, isController: false }, { placements: [] }, g4.ctx));
  check('full-stack: wiped player still bets free tokens next round', g4.state.chips.p0 >= 0 && g4.state.phase === 'reveal');
})();

// ---------------------------------------------------------------- one crafted round
// Force a known question (answer 100) and check the winner rule, the
// too-high slot, and the payout math through the real actions.
// Board: 50, 90, 99, 110 + too-high; 99 wins at 3:1.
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
  const odds = state.board[winIdx].odds;
  // p0: 2 tokens + 10 earned on the winner -> 20-10 + (20+10)*(1+3) = 130
  act('p0', 'bet', { placements: [{ slot: winIdx, tokens: 2, extra: 10 }] });
  // p1: 1 token + 2 earned on a loser -> 20-2 = 18 (token was free)
  act('p1', 'bet', { placements: [{ slot: 0, tokens: 1, extra: 2 }] });
  act('p2', 'bet', { placements: [] }); // pass
  // p3: split tokens, one on the winner -> 20 + 10*(1+3) = 60
  act('p3', 'bet', { placements: [{ slot: winIdx, tokens: 1, extra: 0 }, { slot: 0, tokens: 1, extra: 0 }] });
  // p4: wrote the winner, bet 2 tokens + 5 earned on a loser -> 20-5+50 = 65
  act('p4', 'bet', { placements: [{ slot: 1, tokens: 2, extra: 5 }] });
  check('crafted: reveal reached', state.phase === 'reveal');
  check('crafted: tokens + earned on the winner pay out', state.chips.p0 === 130 && state.chips.p3 === 60,
    'p0=' + state.chips.p0 + ' p3=' + state.chips.p3 + ' odds=' + odds);
  check('crafted: losing earned chips are gone, losing tokens cost nothing', state.chips.p1 === 18, 'p1=' + state.chips.p1);
  check('crafted: passer unchanged', state.chips.p2 === 20);
  check('crafted: winning-guess author gets +50 from the bank', state.chips.p4 === 65, 'p4=' + state.chips.p4);
  check('crafted: total reconciles with bank injections (160 token payouts + 30 extra profit + 50 bonus - 7 lost)',
    PLAYERS.reduce((s, p) => s + state.chips[p.id], 0) === 293,
    'total=' + PLAYERS.reduce((s, p) => s + state.chips[p.id], 0));
  check('crafted: bonus authors are in the reveal view', (() => {
    const v = mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx);
    return v.bonusPids && v.bonusPids.length === 1 && v.bonusPids[0] === 'p4' && v.authorBonus === 50;
  })());
  check('crafted: phone view shows placements, not a single amount', (() => {
    const v = viewAs(state, 'p0', ctx);
    return v.me.bet && v.me.bet.tokens === 2 && v.me.bet.extra === 10 && v.me.bet.placements.length === 1;
  })());
  // All-over case: every guess above the answer -> too-high slot wins at 6:1.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const st2 = mod.setup(ctx2);
  st2.q = { id: 't2', category: 'general', question: 'Test?', answer: 5, unit: '' };
  const act2 = (pid, type, msg) => mod.actions[type](st2, { id: pid, isController: pid === 'p0' }, msg, ctx2);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid, i) => act2(pid, 'guess', { value: 10 + i }));
  const w2 = mod.winningSlotIndex(st2);
  check('crafted: all guesses over -> too-high slot wins', st2.board[w2].tooHigh === true);
  act2('p0', 'bet', { placements: [{ slot: w2, tokens: 2, extra: 4 }] }); // 20-4 + (20+4)*7 = 184
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act2(pid, 'bet', { placements: [{ slot: 0, tokens: 1, extra: 1 }] })); // 20-1 = 19 each
  check('crafted: too-high bet pays 6:1', st2.chips.p0 === 184, 'p0=' + st2.chips.p0);
  check('crafted: too-high win pays no author bonus', st2.chips.p1 === 19 && st2.chips.p2 === 19 && st2.chips.p3 === 19 && st2.chips.p4 === 19,
    'p1..p4=' + ['p1', 'p2', 'p3', 'p4'].map((p) => st2.chips[p]).join(','));
})();

// ---------------------------------------------------------------- author bonus: duplicate authors
(function bonusDuplicates() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.q = { id: 't3', category: 'general', question: 'Test?', answer: 100, unit: '' };
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  act('p0', 'guess', { value: 90 });
  act('p1', 'guess', { value: 110 });
  act('p2', 'guess', { value: 50 });
  act('p3', 'guess', { value: 90 });
  act('p4', 'guess', { value: 99 }); // 99 wins; p4 is the sole author
  const winIdx = mod.winningSlotIndex(state);
  check('bonus: closest guess wins even when duplicated below it', state.board[winIdx].value === 99);
  act('p0', 'bet', { placements: [{ slot: winIdx, tokens: 2, extra: 0 }] }); // wins 2 tokens at 3:1 -> 20+80 = 100
  act('p1', 'bet', { placements: [] });
  act('p2', 'bet', { placements: [] });
  act('p3', 'bet', { placements: [] });
  act('p4', 'bet', { placements: [] });
  check('bonus: sole author of the winning guess gets +50', state.chips.p4 === 70, 'p4=' + state.chips.p4);
  check('bonus: token payout is separate from the bonus', state.chips.p0 === 100, 'p0=' + state.chips.p0);
  // Duplicate winners: 90 wins (answer 95) with two authors.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 20, guessTime: 45, betTime: 45 });
  const st2 = mod.setup(ctx2);
  st2.q = { id: 't4', category: 'general', question: 'Test?', answer: 95, unit: '' };
  const act2 = (pid, type, msg) => mod.actions[type](st2, { id: pid, isController: pid === 'p0' }, msg, ctx2);
  act2('p0', 'guess', { value: 90 });
  act2('p1', 'guess', { value: 110 });
  act2('p2', 'guess', { value: 50 });
  act2('p3', 'guess', { value: 90 });
  act2('p4', 'guess', { value: 99 });
  const w2 = mod.winningSlotIndex(st2);
  check('bonus: duplicate winners share one slot', st2.board[w2].value === 90 && st2.board[w2].pids.length === 2);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid) => act2(pid, 'bet', { placements: [] }));
  check('bonus: each duplicate author gets +50', st2.chips.p0 === 70 && st2.chips.p3 === 70, 'p0=' + st2.chips.p0 + ' p3=' + st2.chips.p3);
  check('bonus: non-authors get nothing', st2.chips.p1 === 20 && st2.chips.p2 === 20 && st2.chips.p4 === 20);
})();

// ---------------------------------------------------------------- full simulated game
(function fullGame() {
  const ROUNDS = 10, START = 20;
  const { ctx, wins } = fakeCtx(PLAYERS, { rounds: ROUNDS, category: 'all', startingChips: START, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  let expectedTotal = PLAYERS.length * START; // chips in play, tracked independently
  const seenQuestions = new Set();
  // No hard bound any more: a full-stack bet at 6:1 gains 6x the stack
  // in one round, so totals can compound. The invariants that still
  // hold are exact reconciliation every round and never below 0.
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
    // Bets in the uncapped economy: free tokens (split or stacked) plus
    // any amount of earned chips up to the full stack on the first
    // token's slot — p4 goes all-in on the winner every round.
    const winIdx = mod.winningSlotIndex(state);
    const before = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    const placed = {};
    PLAYERS.forEach((p, i) => {
      const have = state.chips[p.id] || 0;
      let placements;
      if (i === 0) placements = [{ slot: winIdx, tokens: 1, extra: Math.min(have, Math.floor(have / 4)) }];
      else if (i === 1) placements = [{ slot: 0, tokens: 1, extra: 0 }, { slot: state.board.length - 1, tokens: 1, extra: 0 }];
      else if (i === 2) placements = [];
      else if (i === 3) placements = [{ slot: state.board.length - 1, tokens: 2, extra: 0 }];
      else placements = [{ slot: winIdx, tokens: 2, extra: have }]; // all-in
      placed[p.id] = placements;
      act(p.id, 'bet', { placements });
    });
    check('sim: round ' + round + ' reached reveal', state.phase === 'reveal');
    const after = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    // Reconcile from the placements: token payouts + earned-chip profit
    // - earned-chip losses + 50 per winning author.
    const odds = state.board[winIdx].odds;
    let expectedDelta = 0;
    PLAYERS.forEach((p) => {
      (placed[p.id] || []).forEach((pl) => {
        if (pl.slot === winIdx) expectedDelta += pl.tokens * mod.TOKEN_VALUE * (1 + odds) + pl.extra * odds;
        else expectedDelta -= pl.extra;
      });
    });
    if (!state.board[winIdx].tooHigh) expectedDelta += mod.AUTHOR_BONUS * state.board[winIdx].pids.length;
    check('sim: round ' + round + ' chip total adds up', after === before + expectedDelta,
      'before=' + before + ' after=' + after + ' delta=' + expectedDelta);
    expectedTotal += expectedDelta;
    check('sim: round ' + round + ' running total matches', after === expectedTotal);
    check('sim: round ' + round + ' no negative chips (extra is capped by the stack, tokens are free)',
      PLAYERS.every((p) => (state.chips[p.id] || 0) >= 0));
    check('sim: round ' + round + ' totals stay finite', PLAYERS.every((p) => Number.isFinite(state.chips[p.id] || 0)));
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
  if (state.phase === 'over') {
    // Chip totals reconcile in the bot game too: every chip gained or
    // lost is accounted for by the per-round bet deltas in the history
    // (deltas include token payouts and the +50 author bonus, both bank
    // injections, minus lost earned chips).
    const START = 20;
    const finalTotal = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    const deltaSum = state.history.reduce((s, h) => s + (h.bets || []).reduce((a, b) => a + (b.delta || 0), 0), 0);
    check('bots: chip totals reconcile with history deltas', finalTotal === PLAYERS.length * START + deltaSum,
      'final=' + finalTotal + ' start=' + (PLAYERS.length * START) + ' deltas=' + deltaSum);
    check('bots: no bot ends with negative chips', PLAYERS.every((p) => (state.chips[p.id] || 0) >= 0));
    const top = Math.max(...PLAYERS.map((p) => state.chips[p.id]));
    check('bots: totals stay finite (all-ins can compound, so no size bound)', PLAYERS.every((p) => Number.isFinite(state.chips[p.id] || 0)), 'top=' + top);
  }
})();

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
