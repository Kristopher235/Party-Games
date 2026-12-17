// Wits & Bets checks: question bank, odds table, the chip economy, and a
// full simulated game played through the module with a fake ctx. Verifies
// the game reaches game over, no question repeats, and chip totals add up
// exactly every round — including negative balances: every chip that
// leaves or enters play is accounted for by an earned-chip profit or
// loss, or the author bonus the bank injects for the winning guess
// (+10 closest, +25 exact). Run with: node test/witsbets.js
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
// One currency: your chips. Start with 10. One bet per round, on one
// guess, for a fixed amount: 1, 2, 5, 10, or all-in (your whole stack).
// The stake leaves your stack when you place it; win and it comes back
// plus the odds as profit, lose and it is gone. An amount over the stack
// is rejected, and so is an amount that is not a fixed button.
// Betting on credit: you can always bet up to 10 — if you do not have
// them, you borrow them, and a loss puts you below zero. Nobody is ever
// locked out. The credit stake is capped at 10 per round.
// Bonuses: whoever wrote the winning guess gets +10 from the bank; an
// exact guess gets +25 INSTEAD of +10 (one guess, one bonus, never
// both). The most any player can gain in one round is a full stack at
// 6:1 + 25 bonus = 6 x stack + 25 chips, and a perfect all-in run
// multiplies the stack ~7x per round. That compounding is accepted:
// the questions are hard/absurd enough that nobody bets huge
// confidently, and a full-stack loss wipes you to 0 — then credit puts
// you back in the game next round.
// (Dec 9, 2026: the old two-currency economy — 2 free tokens per round
// plus your own chips under a token — was removed, and so was the
// comeback grant that briefly replaced it. There are no tokens and no
// grants anywhere in the engine, UI, howTo, tests, or bot.)
check('economy constants', mod.AUTHOR_BONUS === 10 && mod.EXACT_BONUS === 25 && mod.CREDIT_CAP === 10 &&
  mod.FREE_TOKENS === undefined && mod.TOKEN_VALUE === undefined &&
  mod.GRANT_BELOW === undefined && mod.GRANT_TOPUP_TO === undefined,
  'closest=' + mod.AUTHOR_BONUS + ' exact=' + mod.EXACT_BONUS + ' credit=' + mod.CREDIT_CAP +
  ' tokens=' + mod.FREE_TOKENS + ' grantBelow=' + mod.GRANT_BELOW);
check('settings: starting chips default to 10', mod.settings.find((s) => s.key === 'startingChips').default === 10);
check('maxExtra: 20 chips -> 20 (full stack, no cap)', mod.maxExtra({ chips: { p0: 20 } }, 'p0') === 20);
check('maxExtra: 5 chips -> 10 (credit floor: you can always bet 10)', mod.maxExtra({ chips: { p0: 5 } }, 'p0') === 10);
check('maxExtra: 0 chips -> 10 (credit)', mod.maxExtra({ chips: { p0: 0 } }, 'p0') === 10);
check('maxExtra: -10 chips -> 10 (credit again next round)', mod.maxExtra({ chips: { p0: -10 } }, 'p0') === 10);

// A bet-phase game with a known board, for validation checks.
function betGame(chips) {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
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
  [1, 2, 5, 10].forEach((amt) => {
    check('bet: fixed amount ' + amt + ' is accepted', (() => {
      const g0 = betGame(10);
      return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: amt }] }) === 'ok';
    })());
  });
  check('bet: all-in (the whole stack) is accepted', (() => {
    const g0 = betGame(10);
    const r = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 10 }] });
    return r === 'ok' && g0.state.chips.p0 === 0;
  })());
  // Dec 11 bug pass: All-in is your real whole stack (7 chips -> bet 7);
  // a fixed 10 on a 7-chip stack is still allowed on credit.
  check('bet: the fixed 10 on a 7-chip stack still works on credit (at -3)', (() => {
    const g0 = betGame(7);
    const r = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 10 }] });
    return r === 'ok' && g0.state.chips.p0 === -3;
  })());
  check('bet: all-in on a 7-chip stack bets the whole 7 (at 0)', (() => {
    const g0 = betGame(7);
    const r = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 7 }] });
    return r === 'ok' && g0.state.chips.p0 === 0;
  })());
  // Dec 11 slider: any whole amount from 1 up to the cap is a bet.
  check('bet: 6 on a 7-chip stack is accepted (slider amount)', (() => {
    const g0 = betGame(7);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 6 }] }) === 'ok' && g0.state.chips.p0 === 1;
  })());
  check('bet: 37 on a 50-chip stack is accepted (no half-stack cap)', (() => {
    const g0 = betGame(50);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 37 }] }) === 'ok' && g0.state.chips.p0 === 13;
  })());
  check('bet: a fraction of a chip is rejected', (() => {
    const g0 = betGame(20);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 2.5 }] }) === 'rejected';
  })());
  check('bet: an amount over the stack is rejected', (() => {
    const g0 = betGame(20);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 21 }] }) === 'rejected';
  })());
  check('bet: any amount up to the stack is accepted', (() => {
    const g0 = betGame(20);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 3 }] }) === 'ok';
  })());
  check('bet: betting on two guesses is rejected (one bet, one guess)', (() => {
    const g0 = betGame(10);
    const w = winIdxOf(g0.state);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: w, amount: 5 }, { slot: 0, amount: 5 }] }) === 'rejected';
  })());
  check('bet: a bet on a slot that does not exist is rejected', (() => {
    const g0 = betGame(10);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: 99, amount: 5 }] }) === 'rejected';
  })());
  check('bet: the single-object form { slot, amount } is accepted', (() => {
    const g0 = betGame(10);
    return tryBet(g0.state, g0.ctx, 'p0', { slot: winIdxOf(g0.state), amount: 5 }) === 'ok';
  })());
  check('bet: the stake leaves the stack at bet time', (() => {
    const g0 = betGame(10);
    tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 5 }] });
    return g0.state.chips.p0 === 5;
  })());
  check('bet: JSON-string placements (phone format) are accepted', (() => {
    const g3 = betGame(10);
    return tryBet(g3.state, g3.ctx, 'p1', { placements: JSON.stringify([{ slot: winIdxOf(g3.state), amount: 10 }]) }) === 'ok';
  })());
  check('bet: Pass sends no placements at all (what the Pass button submits)', (() => {
    // The Pass button sits outside the phone's [data-form] panel, so the
    // core's payloadOf collects nothing for it: the action arrives as
    // { type:'bet' } with no placements field — an empty bet, even with
    // a guess selected on screen. Engine-level: no placements = a pass.
    const g2 = betGame(10);
    const r = tryBet(g2.state, g2.ctx, 'p0', {});
    return r === 'ok' && Array.isArray(g2.state.bets.p0) && g2.state.bets.p0.length === 0 && g2.state.chips.p0 === 10;
  })());
  check('bet: passing counts, so the round can reveal', (() => {
    const g6 = betGame(10);
    PLAYERS.forEach((p) => mod.actions.bet(g6.state, { id: p.id, isController: p.id === 'p0' }, { placements: [] }, g6.ctx));
    return g6.state.phase === 'reveal';
  })());
  check('bet: losing a bet costs the stake', (() => {
    const g7 = betGame(10);
    mod.actions.bet(g7.state, { id: 'p0', isController: true }, { placements: [{ slot: 0, amount: 5 }] }, g7.ctx);
    PLAYERS.slice(1).forEach((p) => mod.actions.bet(g7.state, { id: p.id, isController: false }, { placements: [] }, g7.ctx));
    return g7.state.chips.p0 === 5 && g7.state.lastDelta.p0 === -5;
  })());
  check('view: phone gets maxExtra (10 at the 10-chip start) and no token/grant fields', (() => {
    const g8 = betGame(10);
    const v = viewAs(g8.state, 'p0', g8.ctx);
    return v.me.maxExtra === 10 && v.freeTokens === undefined && v.tokenValue === undefined &&
      v.grants === undefined && v.me.grant === undefined;
  })());
})();

// ---------------------------------------------------------------- re-betting
// While the bet phase is open a player may re-submit: the old bet's
// stake is refunded first, then the new bet is applied. Once everyone
// has bet the phase is already reveal, so a late re-bet cannot happen.
(function reBet() {
  // Board: guesses 50, 60, 70, 80, 90, answer 100 -> 90 wins at 4:1.
  let g = betGame(10);
  const w = winIdxOf(g.state);
  const bet = (pid, msg) => tryBet(g.state, g.ctx, pid, msg);
  check('re-bet: first bet deducts its stake', (() => {
    const r = bet('p0', { placements: [{ slot: w, amount: 5 }] });
    return r === 'ok' && g.state.chips.p0 === 5;
  })());
  check('re-bet: new bet refunds the old stake, then applies the new one', (() => {
    const r = bet('p0', { placements: [{ slot: 0, amount: 2 }] });
    return r === 'ok' && g.state.chips.p0 === 8 &&
      g.state.bets.p0.length === 1 && g.state.bets.p0[0].slot === 0 &&
      g.state.bets.p0[0].amount === 2;
  })());
  check('re-bet: changing to a pass refunds everything', (() => {
    const r = bet('p0', { placements: [] });
    return r === 'ok' && g.state.chips.p0 === 10 && g.state.bets.p0.length === 0;
  })());
  check('re-bet: an invalid re-bet is rejected and the old bet stands', (() => {
    bet('p0', { placements: [{ slot: w, amount: 5 }] }); // chips 5 again
    const r = bet('p0', { placements: [{ slot: w, amount: 20 }] }); // over the stack
    return r === 'rejected' && g.state.chips.p0 === 5 &&
      g.state.bets.p0.length === 1 && g.state.bets.p0[0].amount === 5;
  })());
  check('re-bet: a fraction re-bet is rejected and the old bet stands', (() => {
    const r = bet('p0', { placements: [{ slot: w, amount: 3.5 }] });
    return r === 'rejected' && g.state.chips.p0 === 5 &&
      g.state.bets.p0.length === 1 && g.state.bets.p0[0].amount === 5;
  })());
  check('re-bet: a re-bet can risk the full original stack, not just what is left', (() => {
    const r = bet('p0', { placements: [{ slot: w, amount: 10 }] });
    return r === 'ok' && g.state.chips.p0 === 0;
  })());
  check('re-bet: once everyone has bet the phase is reveal, so no re-bet can land', (() => {
    PLAYERS.slice(1).forEach((p) => mod.actions.bet(g.state, { id: p.id, isController: false }, { placements: [] }, g.ctx));
    const before = g.state.chips.p0;
    const r = bet('p0', { placements: [{ slot: w, amount: 1 }] });
    return g.state.phase === 'reveal' && g.state.chips.p0 === before;
  })());
})();

// ---------------------------------------------------------------- lastPayouts: every bet, winners and losers
// Each entry is { pid, slot, amount, odds, won, lost, net } where won is
// the total received (stake + profit) on a win and lost is the stake on
// a loss. Per player Σ placement nets + bonus === lastDelta.
(function payouts() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.q = { id: 't-pay', category: 'general', question: 'Test?', answer: 100, unit: '' };
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  act('p0', 'guess', { value: 90 });
  act('p1', 'guess', { value: 110 });
  act('p2', 'guess', { value: 50 });
  act('p3', 'guess', { value: 90 });
  act('p4', 'guess', { value: 99 }); // 99 wins at 3:1
  const winIdx = mod.winningSlotIndex(state);
  act('p0', 'bet', { placements: [{ slot: winIdx, amount: 10 }] }); // winner: won 40, net +30
  act('p1', 'bet', { placements: [{ slot: 0, amount: 2 }] }); // loser: lost 2, net -2
  act('p2', 'bet', { placements: [] });
  act('p3', 'bet', { placements: [{ slot: winIdx, amount: 5 }] }); // winner: won 20, net +15
  act('p4', 'bet', { placements: [{ slot: 1, amount: 5 }] }); // loser + closest bonus
  const byPid = (pid) => state.lastPayouts.filter((p) => p.pid === pid);
  check('payouts: winning placement records won/lost/net', (() => {
    const p = byPid('p0')[0];
    return p && p.slot === winIdx && p.amount === 10 &&
      p.odds === 3 && p.won === 40 && p.lost === 0 && p.net === 30;
  })());
  check('payouts: losing placements are recorded too, with won 0', (() => {
    const p = byPid('p1')[0];
    return p && p.slot === 0 && p.amount === 2 &&
      p.odds === 4 && p.won === 0 && p.lost === 2 && p.net === -2;
  })());
  check('payouts: per-player Σ nets + bonus === lastDelta', (() => {
    return PLAYERS.every((pl) => {
      const nets = byPid(pl.id).reduce((s, p) => s + p.net, 0);
      const bonus = state.lastBonusPids.includes(pl.id)
        ? (state.lastExactPids.includes(pl.id) ? 25 : 10) : 0;
      return nets + bonus === state.lastDelta[pl.id];
    });
  })(), 'deltas=' + JSON.stringify(state.lastDelta));
  check('payouts: the reveal view carries slot/amount/lost/net', (() => {
    const v = mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx);
    const p = (v.payouts || []).find((x) => x.id === 'p1');
    return !!p && p.slot === 0 && p.amount === 2 && p.lost === 2 && p.net === -2;
  })());
  check('payouts: a pass records no payout entry', byPid('p2').length === 0);
})();

// ---------------------------------------------------------------- betting on credit
// You can always bet up to 10 — if you do not have them, you borrow
// them, and a loss puts you below zero. Nobody is ever locked out: a
// broke player is one good bet from being back. The comeback math:
// 0 -> bet 10 on credit on a 3:1 winner you authored -> 0 - 10 + 40
// + 10 = 40 in one round; a second all-in win the next round takes
// 40 -> 40 - 40 + 160 + 10 = 170.
(function credit() {
  const act = (state, ctx, pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  const forceRound = (state, ctx, answer, guesses) => {
    state.q = { id: 't-cr', category: 'general', question: 'Test?', answer, unit: '' };
    PLAYERS.forEach((pl, i) => act(state, ctx, pl.id, 'guess', { value: guesses[i] }));
  };
  // A player at 0 can bet 10 on credit, but not more than 10.
  check('credit: a player at 0 can bet up to 10', (() => {
    const g0 = betGame(0);
    const r = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 10 }] });
    return r === 'ok' && g0.state.chips.p0 === -10;
  })());
  check('credit: a player at 0 cannot bet more than 10', (() => {
    const g0 = betGame(0);
    return tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: winIdxOf(g0.state), amount: 20 }] }) === 'rejected';
  })());
  check('credit: a player with 4 chips can bet 10 (4 own + 6 credit)', (() => {
    const g0 = betGame(4);
    const r = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: 0, amount: 10 }] });
    return r === 'ok' && g0.state.chips.p0 === -6;
  })());
  check('credit: a re-bet cannot borrow more than 10 per round', (() => {
    const g0 = betGame(0);
    tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: 0, amount: 10 }] }); // chips -10
    const r1 = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: 1, amount: 10 }] }); // re-bet 10: ok
    const r2 = tryBet(g0.state, g0.ctx, 'p0', { placements: [{ slot: 1, amount: 20 }] }); // re-bet 20: no
    return r1 === 'ok' && r2 === 'rejected' && g0.state.chips.p0 === -10 &&
      g0.state.bets.p0.length === 1 && g0.state.bets.p0[0].amount === 10;
  })());
  // Round 1: p0 loses the full stack to 0, p1 down to 5, p2 down to 8,
  // p3/p4 pass at 10. Answer 100, board 50..90 -> 90 wins.
  let g = betGame(10);
  const w1 = winIdxOf(g.state);
  act(g.state, g.ctx, 'p0', 'bet', { placements: [{ slot: 0, amount: 10 }] });
  act(g.state, g.ctx, 'p1', 'bet', { placements: [{ slot: 0, amount: 5 }] });
  act(g.state, g.ctx, 'p2', 'bet', { placements: [{ slot: 0, amount: 2 }] });
  act(g.state, g.ctx, 'p3', 'bet', { placements: [] });
  act(g.state, g.ctx, 'p4', 'bet', { placements: [] });
  check('credit: round 1 leaves p0 at 0, p1 at 5, p2 at 8',
    g.state.chips.p0 === 0 && g.state.chips.p1 === 5 && g.state.chips.p2 === 8,
    'p0=' + g.state.chips.p0 + ' p1=' + g.state.chips.p1 + ' p2=' + g.state.chips.p2);
  // Round 2: p0 authors the 3:1 winner (99) and bets 10 on credit.
  // 0 - 10 + 10 x 4 = 30, + 10 closest bonus = 40.
  act(g.state, g.ctx, 'p0', 'next', {});
  forceRound(g.state, g.ctx, 100, [99, 110, 50, 90, 90]);
  const w2 = winIdxOf(g.state);
  check('credit: round 2 board has 99 winning at 3:1', g.state.board[w2].value === 99 && g.state.board[w2].odds === 3);
  act(g.state, g.ctx, 'p0', 'bet', { placements: [{ slot: w2, amount: 10 }] });
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act(g.state, g.ctx, pid, 'bet', { placements: [] }));
  check('credit: one good 3:1 win takes a broke player 0 -> 40 (10 on credit, +10 author)',
    g.state.chips.p0 === 40, 'p0=' + g.state.chips.p0);
  // Round 3: p0 all-ins the whole 40 on the 3:1 winner again.
  // 40 - 40 + 40 x 4 = 160, + 10 author bonus = 170.
  act(g.state, g.ctx, 'p0', 'next', {});
  forceRound(g.state, g.ctx, 100, [99, 110, 50, 90, 90]);
  const w3 = winIdxOf(g.state);
  act(g.state, g.ctx, 'p0', 'bet', { placements: [{ slot: w3, amount: 40 }] });
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act(g.state, g.ctx, pid, 'bet', { placements: [] }));
  check('credit: a second all-in win takes 40 -> 170',
    g.state.chips.p0 === 170, 'p0=' + g.state.chips.p0);
  // Reconciliation over the whole game, with no grants in the picture:
  // final = start + Σ round deltas.
  check('credit: chip totals reconcile with deltas (no grants)', (() => {
    const finalTotal = PLAYERS.reduce((s, p) => s + (g.state.chips[p.id] || 0), 0);
    const deltaSum = g.state.history.reduce((s, h) => s + (h.bets || []).reduce((a, b) => a + (b.delta || 0), 0), 0);
    return finalTotal === PLAYERS.length * 10 + deltaSum;
  })(), 'final=' + PLAYERS.reduce((s, p) => s + (g.state.chips[p.id] || 0), 0));
  // Losing on credit goes negative, exactly, and the player can bet
  // again next round — still up to 10 on credit.
  const g2 = betGame(10);
  act(g2.state, g2.ctx, 'p0', 'bet', { placements: [{ slot: 0, amount: 10 }] });
  PLAYERS.slice(1).forEach((p) => act(g2.state, g2.ctx, p.id, 'bet', { placements: [] }));
  check('credit: losing a full-stack bet leaves 0, not negative', g2.state.chips.p0 === 0);
  act(g2.state, g2.ctx, 'p0', 'next', {});
  forceRound(g2.state, g2.ctx, 100, [50, 60, 70, 80, 90]);
  const wL = winIdxOf(g2.state);
  act(g2.state, g2.ctx, 'p0', 'bet', { placements: [{ slot: 0, amount: 10 }] });
  PLAYERS.slice(1).forEach((p) => act(g2.state, g2.ctx, p.id, 'bet', { placements: [] }));
  check('credit: losing a credit bet goes negative exactly (-10)', g2.state.chips.p0 === -10 && g2.state.lastDelta.p0 === -10, 'p0=' + g2.state.chips.p0);
  act(g2.state, g2.ctx, 'p0', 'next', {});
  forceRound(g2.state, g2.ctx, 100, [99, 110, 50, 90, 90]);
  const wW = winIdxOf(g2.state);
  check('credit: a player at -10 can bet 10 on credit again', (() => {
    const v = viewAs(g2.state, 'p0', g2.ctx);
    return v.me.chips === -10 && v.me.maxExtra === 10;
  })());
  act(g2.state, g2.ctx, 'p0', 'bet', { placements: [{ slot: wW, amount: 10 }] });
  PLAYERS.slice(1).forEach((p) => act(g2.state, g2.ctx, p.id, 'bet', { placements: [] }));
  check('credit: winning on credit from -10 lands at 30 (-10 - 10 + 40 + 10 author)',
    g2.state.chips.p0 === 30, 'p0=' + g2.state.chips.p0);
})();

// ---------------------------------------------------------------- game over with negative balances + rematch
// The winner is the highest balance at the end, even if some balances
// are negative — a negative final balance is just last place. A rematch
// (a fresh setup) resets everyone to 10.
(function negativeGameOver() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 2, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  // Round 1: p0 all-ins 10 on a loser -> 0; p1 all-ins 10 on the 4:1 winner -> 50.
  state.q = { id: 't-neg1', category: 'general', question: 'Test?', answer: 100, unit: '' };
  PLAYERS.forEach((p, i) => act(p.id, 'guess', { value: 50 + i * 10 }));
  const w1 = mod.winningSlotIndex(state);
  act('p0', 'bet', { placements: [{ slot: 0, amount: 10 }] });
  act('p1', 'bet', { placements: [{ slot: w1, amount: 10 }] });
  ['p2', 'p3', 'p4'].forEach((pid) => act(pid, 'bet', { placements: [] }));
  check('negative: round 1 leaves p0 at 0, p1 at 50', state.chips.p0 === 0 && state.chips.p1 === 50,
    'p0=' + state.chips.p0 + ' p1=' + state.chips.p1);
  // Round 2: p0 bets 10 on credit and loses -> -10. Everyone else passes.
  act('p0', 'next', {});
  state.q = { id: 't-neg2', category: 'general', question: 'Test?', answer: 100, unit: '' };
  PLAYERS.forEach((p, i) => act(p.id, 'guess', { value: 50 + i * 10 }));
  act('p0', 'bet', { placements: [{ slot: 0, amount: 10 }] });
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act(pid, 'bet', { placements: [] }));
  check('negative: p0 ends at -10', state.chips.p0 === -10, 'p0=' + state.chips.p0);
  act('p0', 'next', {}); // -> game over (2 rounds)
  check('negative: game reaches game over', state.phase === 'over');
  check('negative: the winner is the highest balance, negatives are last', state.winners.length === 1 && state.winners[0] === 'p1',
    'winners=' + JSON.stringify(state.winners));
  check('negative: the scoreboard sorts a negative balance last', (() => {
    const v = mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx);
    return v.scores[v.scores.length - 1].id === 'p0' && v.scores[0].id === 'p1';
  })());
  check('negative: chip totals reconcile with negatives in play', (() => {
    const finalTotal = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    const deltaSum = state.history.reduce((s, h) => s + (h.bets || []).reduce((a, b) => a + (b.delta || 0), 0), 0);
    return finalTotal === PLAYERS.length * 10 + deltaSum;
  })(), 'final=' + PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0));
  // Rematch: a fresh setup resets everyone to 10.
  const fresh = mod.setup(ctx);
  check('rematch: a fresh game resets everyone to 10',
    PLAYERS.every((p) => fresh.chips[p.id] === 10) && fresh.round === 1 && fresh.phase === 'guess');
})();

// ---------------------------------------------------------------- full-stack bets
// Betting your own chips is part of the game: one bet per round, for 1,
// 2, 5, 10, or your whole stack. A full-stack win pays the odds on the
// whole stack; a full-stack loss wipes you to exactly 0, never below;
// and a player at 0 bets on credit next round and can rebuild from there.
(function fullStack() {
  // Board: guesses 50, 60, 70, 80, 90, answer 100 -> 90 wins at 4:1.
  let g = betGame(10);
  const w = winIdxOf(g.state);
  check('full-stack: 90 wins at 4:1 on this board', g.state.board[w].value === 90 && g.state.board[w].odds === 4);
  // p0: full 10 on the winner -> 10-10 + 10*(1+4) = 50
  mod.actions.bet(g.state, { id: 'p0', isController: true }, { placements: [{ slot: w, amount: 10 }] }, g.ctx);
  // p1: full 10 on a loser -> 10-10 = 0
  mod.actions.bet(g.state, { id: 'p1', isController: false }, { placements: [{ slot: 0, amount: 10 }] }, g.ctx);
  PLAYERS.slice(2).forEach((p) => mod.actions.bet(g.state, { id: p.id, isController: false }, { placements: [] }, g.ctx));
  check('full-stack: winning an all-in bet pays correctly', g.state.chips.p0 === 50, 'p0=' + g.state.chips.p0);
  check('full-stack: losing an all-in bet wipes the stack to 0', g.state.chips.p1 === 0, 'p1=' + g.state.chips.p1);
  check('full-stack: loser never goes below 0 on their own chips', g.state.chips.p1 >= 0 && g.state.lastDelta.p1 === -10, 'delta=' + g.state.lastDelta.p1);
  // Full-stack win on the 6:1 too-high slot: 10-10 + 10*7 = 70.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const st2 = mod.setup(ctx2);
  st2.q = { id: 't-fs2', category: 'general', question: 'Test?', answer: 5, unit: '' };
  const act2 = (pid, type, msg) => mod.actions[type](st2, { id: pid, isController: pid === 'p0' }, msg, ctx2);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid, i) => act2(pid, 'guess', { value: 10 + i }));
  const w2 = mod.winningSlotIndex(st2);
  act2('p0', 'bet', { placements: [{ slot: w2, amount: 10 }] });
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act2(pid, 'bet', { placements: [] }));
  check('full-stack: full stack on the 6:1 too-high slot pays 70', st2.chips.p0 === 70, 'p0=' + st2.chips.p0);
  // A wiped player rebuilds on credit next round: p1 was wiped to 0,
  // bets 10 on credit on the 4:1 winner -> 0-10 + 10*5 = 40.
  const g4 = betGame(10);
  const w4 = winIdxOf(g4.state);
  mod.actions.bet(g4.state, { id: 'p1', isController: false }, { placements: [{ slot: 0, amount: 10 }] }, g4.ctx);
  PLAYERS.filter((p) => p.id !== 'p1').forEach((p) => mod.actions.bet(g4.state, { id: p.id, isController: p.id === 'p0' }, { placements: [] }, g4.ctx));
  check('full-stack: wiped player is at 0 after the round', g4.state.chips.p1 === 0);
  mod.actions.next(g4.state, { id: 'p0', isController: true }, {}, g4.ctx);
  g4.state.q = { id: 't-fs3', category: 'general', question: 'Test?', answer: 100, unit: '' };
  PLAYERS.forEach((p, i) => mod.actions.guess(g4.state, { id: p.id, isController: p.id === 'p0' }, { value: 50 + i * 10 }, g4.ctx));
  const w4b = winIdxOf(g4.state);
  mod.actions.bet(g4.state, { id: 'p1', isController: false }, { placements: [{ slot: w4b, amount: 10 }] }, g4.ctx);
  PLAYERS.filter((p) => p.id !== 'p1').forEach((p) => mod.actions.bet(g4.state, { id: p.id, isController: p.id === 'p0' }, { placements: [] }, g4.ctx));
  check('full-stack: wiped player rebuilds to 40 on a 4:1 credit win', g4.state.chips.p1 === 40, 'p1=' + g4.state.chips.p1);
})();

// ---------------------------------------------------------------- one crafted round
// Force a known question (answer 100) and check the winner rule, the
// too-high slot, and the payout math through the real actions.
// Board: 50, 90, 99, 110 + too-high; 99 wins at 3:1.
(function crafted() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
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
  // p0: 10 on the winner -> 10-10 + 10*(1+3) = 40
  act('p0', 'bet', { placements: [{ slot: winIdx, amount: 10 }] });
  // p1: 2 on a loser -> 10-2 = 8
  act('p1', 'bet', { placements: [{ slot: 0, amount: 2 }] });
  act('p2', 'bet', { placements: [] }); // pass
  // p3: 5 on the winner -> 10-5 + 5*(1+3) = 25
  act('p3', 'bet', { placements: [{ slot: winIdx, amount: 5 }] });
  // p4: wrote the winner, bet 5 on a loser -> 10-5+10 = 15
  act('p4', 'bet', { placements: [{ slot: 1, amount: 5 }] });
  check('crafted: reveal reached', state.phase === 'reveal');
  check('crafted: a bet on the winner pays stake back + odds', state.chips.p0 === 40 && state.chips.p3 === 25,
    'p0=' + state.chips.p0 + ' p3=' + state.chips.p3 + ' odds=' + odds);
  check('crafted: losing a bet costs the stake', state.chips.p1 === 8, 'p1=' + state.chips.p1);
  check('crafted: passer unchanged', state.chips.p2 === 10);
  check('crafted: winning-guess author gets +10 from the bank', state.chips.p4 === 15, 'p4=' + state.chips.p4);
  check('crafted: total reconciles with bank injections (30 + 15 profit + 10 bonus - 7 lost)',
    PLAYERS.reduce((s, p) => s + state.chips[p.id], 0) === 98,
    'total=' + PLAYERS.reduce((s, p) => s + state.chips[p.id], 0));
  check('crafted: bonus authors are in the reveal view', (() => {
    const v = mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx);
    return v.bonusPids && v.bonusPids.length === 1 && v.bonusPids[0] === 'p4' && v.authorBonus === 10 &&
      v.exactPids && v.exactPids.length === 0 && v.exactBonus === 25;
  })());
  check('crafted: phone view shows the single bet and its amount', (() => {
    const v = viewAs(state, 'p0', ctx);
    return v.me.bet && v.me.bet.amount === 10 && v.me.bet.placements.length === 1 && v.me.bet.placements[0].amount === 10;
  })());
  // All-over case: every guess above the answer -> too-high slot wins at 6:1.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const st2 = mod.setup(ctx2);
  st2.q = { id: 't2', category: 'general', question: 'Test?', answer: 5, unit: '' };
  const act2 = (pid, type, msg) => mod.actions[type](st2, { id: pid, isController: pid === 'p0' }, msg, ctx2);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid, i) => act2(pid, 'guess', { value: 10 + i }));
  const w2 = mod.winningSlotIndex(st2);
  check('crafted: all guesses over -> too-high slot wins', st2.board[w2].tooHigh === true);
  act2('p0', 'bet', { placements: [{ slot: w2, amount: 5 }] }); // 10-5 + 5*7 = 40
  ['p1', 'p2', 'p3', 'p4'].forEach((pid) => act2(pid, 'bet', { placements: [{ slot: 0, amount: 1 }] })); // 10-1 = 9 each
  check('crafted: too-high bet pays 6:1', st2.chips.p0 === 40, 'p0=' + st2.chips.p0);
  check('crafted: too-high win pays no author bonus', st2.chips.p1 === 9 && st2.chips.p2 === 9 && st2.chips.p3 === 9 && st2.chips.p4 === 9,
    'p1..p4=' + ['p1', 'p2', 'p3', 'p4'].map((p) => st2.chips[p]).join(','));
})();

// ---------------------------------------------------------------- author bonus: closest vs exact
(function bonusDuplicates() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.q = { id: 't3', category: 'general', question: 'Test?', answer: 100, unit: '' };
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  act('p0', 'guess', { value: 90 });
  act('p1', 'guess', { value: 110 });
  act('p2', 'guess', { value: 50 });
  act('p3', 'guess', { value: 90 });
  act('p4', 'guess', { value: 99 }); // 99 wins; p4 is the sole author (closest, not exact)
  const winIdx = mod.winningSlotIndex(state);
  check('bonus: closest guess wins even when duplicated below it', state.board[winIdx].value === 99);
  act('p0', 'bet', { placements: [{ slot: winIdx, amount: 10 }] }); // wins 10 at 3:1 -> 10-10+40 = 40
  act('p1', 'bet', { placements: [] });
  act('p2', 'bet', { placements: [] });
  act('p3', 'bet', { placements: [] });
  act('p4', 'bet', { placements: [] });
  check('bonus: sole author of the winning guess gets +10', state.chips.p4 === 20, 'p4=' + state.chips.p4);
  check('bonus: a bet on the winner pays the odds, separate from the bonus', state.chips.p0 === 40, 'p0=' + state.chips.p0);
  // Duplicate winners: 90 wins (answer 95) with two authors.
  const { ctx: ctx2 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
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
  check('bonus: each duplicate author gets +10', st2.chips.p0 === 20 && st2.chips.p3 === 20, 'p0=' + st2.chips.p0 + ' p3=' + st2.chips.p3);
  check('bonus: non-authors get nothing', st2.chips.p1 === 10 && st2.chips.p2 === 10 && st2.chips.p4 === 10);
  // Exact guess: 99 IS the answer, so p4 gets +25 INSTEAD of +10 —
  // one guess earns one bonus, never both.
  const { ctx: ctx3 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const st3 = mod.setup(ctx3);
  st3.q = { id: 't5', category: 'general', question: 'Test?', answer: 99, unit: '' };
  const act3 = (pid, type, msg) => mod.actions[type](st3, { id: pid, isController: pid === 'p0' }, msg, ctx3);
  act3('p0', 'guess', { value: 90 });
  act3('p1', 'guess', { value: 110 });
  act3('p2', 'guess', { value: 50 });
  act3('p3', 'guess', { value: 90 });
  act3('p4', 'guess', { value: 99 }); // exact
  const w3 = mod.winningSlotIndex(st3);
  check('exact: an exact guess is the winning slot', st3.board[w3].value === 99);
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid) => act3(pid, 'bet', { placements: [] }));
  check('exact: an exact guess pays +25 instead of +10 (no stacking)', st3.chips.p4 === 35, 'p4=' + st3.chips.p4);
  check('exact: exact authors are flagged separately in the view', (() => {
    const v = mod.view(st3, { id: 'tv', isScreen: true, isController: true }, ctx3);
    return v.exactPids && v.exactPids.length === 1 && v.exactPids[0] === 'p4' && v.exactBonus === 25 &&
      v.bonusPids && v.bonusPids.length === 1 && v.bonusPids[0] === 'p4';
  })());
  // Duplicate exact authors each get +25.
  const { ctx: ctx4 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const st4 = mod.setup(ctx4);
  st4.q = { id: 't6', category: 'general', question: 'Test?', answer: 99, unit: '' };
  const act4 = (pid, type, msg) => mod.actions[type](st4, { id: pid, isController: pid === 'p0' }, msg, ctx4);
  act4('p0', 'guess', { value: 99 });
  act4('p1', 'guess', { value: 110 });
  act4('p2', 'guess', { value: 50 });
  act4('p3', 'guess', { value: 99 });
  act4('p4', 'guess', { value: 90 });
  ['p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid) => act4(pid, 'bet', { placements: [] }));
  check('exact: each duplicate exact author gets +25', st4.chips.p0 === 35 && st4.chips.p3 === 35, 'p0=' + st4.chips.p0 + ' p3=' + st4.chips.p3);
  check('exact: non-authors get nothing', st4.chips.p1 === 10 && st4.chips.p2 === 10 && st4.chips.p4 === 10);
  // An exact author who also bets wins the bet plus the exact bonus.
  const { ctx: ctx5 } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const st5 = mod.setup(ctx5);
  st5.q = { id: 't7', category: 'general', question: 'Test?', answer: 99, unit: '' };
  const act5 = (pid, type, msg) => mod.actions[type](st5, { id: pid, isController: pid === 'p0' }, msg, ctx5);
  act5('p0', 'guess', { value: 90 });
  act5('p1', 'guess', { value: 110 });
  act5('p2', 'guess', { value: 50 });
  act5('p3', 'guess', { value: 90 });
  act5('p4', 'guess', { value: 99 }); // exact
  const w5 = mod.winningSlotIndex(st5);
  act5('p4', 'bet', { placements: [{ slot: w5, amount: 10 }] }); // 10-10 + 10*4 = 40, + 25 exact = 65
  ['p0', 'p1', 'p2', 'p3'].forEach((pid) => act5(pid, 'bet', { placements: [] }));
  check('exact: exact author who bets gets bet winnings + 25 (not +10)', st5.chips.p4 === 65, 'p4=' + st5.chips.p4);
})();

// ---------------------------------------------------------------- full simulated game
(function fullGame() {
  const ROUNDS = 10, START = 10;
  const { ctx, wins } = fakeCtx(PLAYERS, { rounds: ROUNDS, category: 'all', startingChips: START, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  const act = (pid, type, msg) => mod.actions[type](state, { id: pid, isController: pid === 'p0' }, msg, ctx);
  let expectedTotal = PLAYERS.length * START; // chips in play, tracked independently
  const seenQuestions = new Set();
  // No hard bound: a full-stack bet at 6:1 gains 6x the stack in one
  // round, so totals can compound. The invariants that still hold are
  // exact reconciliation every round, finite totals, and a floor on how
  // far below zero a balance can go: at most 10 of credit lost per round.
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
    // Bets in the new economy: one bet per round, on one guess, for a
    // fixed amount — p4 goes all-in on the winner every round.
    const winIdx = mod.winningSlotIndex(state);
    const before = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    const placed = {};
    PLAYERS.forEach((p, i) => {
      const have = state.chips[p.id] || 0;
      let placements;
      if (i === 0) placements = [{ slot: winIdx, amount: 10 }];
      else if (i === 1) placements = [{ slot: 0, amount: 2 }];
      else if (i === 2) placements = [];
      else if (i === 3) placements = [{ slot: state.board.length - 1, amount: 5 }];
      else placements = [{ slot: winIdx, amount: Math.max(10, have) }]; // all-in (10 on credit when broke)
      placed[p.id] = placements;
      act(p.id, 'bet', { placements });
    });
    check('sim: round ' + round + ' reached reveal', state.phase === 'reveal');
    const after = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    // Reconcile from the placements: earned-chip profit on a win
    // (amount x odds), the lost stake on a loss, + 10 per winning
    // author — or +25 each if the winning guess was exact.
    const odds = state.board[winIdx].odds;
    let expectedDelta = 0;
    PLAYERS.forEach((p) => {
      (placed[p.id] || []).forEach((pl) => {
        if (pl.slot === winIdx) expectedDelta += pl.amount * odds;
        else expectedDelta -= pl.amount;
      });
    });
    if (!state.board[winIdx].tooHigh) {
      const bonus = state.board[winIdx].value === state.q.answer ? mod.EXACT_BONUS : mod.AUTHOR_BONUS;
      expectedDelta += bonus * state.board[winIdx].pids.length;
    }
    check('sim: round ' + round + ' chip total adds up', after === before + expectedDelta,
      'before=' + before + ' after=' + after + ' delta=' + expectedDelta);
    expectedTotal += expectedDelta;
    check('sim: round ' + round + ' running total matches', after === expectedTotal);
    check('sim: round ' + round + ' nobody is below -10 per round played (credit cap)',
      PLAYERS.every((p) => (state.chips[p.id] || 0) >= -10 * round));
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
  const { ctx } = fakeCtx(PLAYERS, { rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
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
    // (deltas are bet profit minus lost stakes, plus the author bonus
    // — all bank injections except the lost stakes — and negatives
    // reconcile the same way as positives).
    const START = 10;
    const finalTotal = PLAYERS.reduce((s, p) => s + (state.chips[p.id] || 0), 0);
    const deltaSum = state.history.reduce((s, h) => s + (h.bets || []).reduce((a, b) => a + (b.delta || 0), 0), 0);
    check('bots: chip totals reconcile with history deltas', finalTotal === PLAYERS.length * START + deltaSum,
      'final=' + finalTotal + ' start=' + (PLAYERS.length * START) + ' deltas=' + deltaSum);
    check('bots: totals stay finite (all-ins can compound, so no size bound)', PLAYERS.every((p) => Number.isFinite(state.chips[p.id] || 0)));
    const top = Math.max(...PLAYERS.map((p) => state.chips[p.id]));
    check('bots: winners hold the top total (negatives just rank last)', state.winners.every((w) => state.chips[w] === top), 'top=' + top);
  }
})();

// ---------------------------------------------------------------- hidden guesses, timers, the client
// Guesses stay secret until the board goes up (the view goes to every
// phone), except your own. Then whole bot games run with timers that
// fire on demand (a stall shows up as a failure), and every view is
// rendered through the real client in a vm sandbox.
(function hiddenGuesses() {
  const { ctx } = fakeCtx(PLAYERS, { rounds: 3, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  mod.actions.guess(state, { id: 'p0' }, { value: 42 }, ctx);
  mod.actions.guess(state, { id: 'p1' }, { value: 77 }, ctx);
  const other = viewAs(state, 'p2', ctx);
  check('guess: other players’ numbers are hidden before the board', other.guesses.length === 2 && other.guesses.every((g) => g.value == null));
  check('guess: your own number comes back to you', viewAs(state, 'p0', ctx).guesses.find((g) => g.id === 'p0').value === 42);
  check('guess: TV sees who guessed, not what', mod.view(state, { id: 'tv', isScreen: true }, ctx).guesses.every((g) => g.value == null));
  ['p2', 'p3', 'p4'].forEach((pid, i) => mod.actions.guess(state, { id: pid }, { value: 10 + i }, ctx));
  check('guess: numbers show once the board is up', state.phase === 'bet' && viewAs(state, 'p2', ctx).guesses.every((g) => g.value !== null));
  check('view: phase lengths go to the client', viewAs(state, 'p2', ctx).guessTime === 45 && viewAs(state, 'p2', ctx).betTime === 45);
})();

check('howTo has no em dashes', mod.meta.howTo.every((l) => !/—/.test(l)));
check('reveal auto-advances in 5-8 s', (() => {
  let ms = null;
  const { ctx } = fakeCtx(PLAYERS, { rounds: 2, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  ctx.setTimer = (k, t) => { ms = t; };
  const st = mod.setup(ctx);
  PLAYERS.forEach((p, i) => mod.actions.guess(st, { id: p.id }, { value: i + 1 }, ctx));
  PLAYERS.forEach((p) => mod.actions.bet(st, { id: p.id }, { placements: [] }, ctx));
  return st.phase === 'reveal' && ms >= 5000 && ms <= 8000;
})());

const fs = require('fs'), path = require('path'), vm = require('vm');
let reg = null;
const PGstub = {
  icon: require('../public/js/icons').icon,
  esc: (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  avatar: (p) => (p ? '<span class="avatar">' + (p.emoji || '') + '</span>' : ''),
  register: (id, d) => { if (id === 'witsbets') reg = d; }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/games/witsbets.js'), 'utf8'),
  { PG: PGstub, document: { addEventListener() {} }, console, setTimeout: () => 0, clearTimeout() {}, Map, Set, JSON });
check('client registers with quietPhases and music', !!(reg && reg.tv && reg.phone && reg.quietPhases && reg.music));
const problems = [], sfx = new Set(), phases = new Set();
function render(fn, v, extra, label) {
  let html = '';
  const api = Object.assign({ me: { id: 'screen' }, isController: false, isHost: false, prev: null, now: () => Date.now(), sfx: (n) => sfx.add(n), render: (el, h) => { html = h; } }, extra);
  try { fn({}, JSON.parse(JSON.stringify(v)), api); } catch (e) { problems.push(label + ' threw ' + e.message); return ''; }
  if (!html) problems.push(label + ' rendered nothing');
  const bad = html.match(/.{0,40}(undefined|NaN|\[object).{0,20}/);
  if (bad) problems.push(label + ': ' + bad[0]);
  if (/—/.test(html)) problems.push(label + ' has an em dash');
  return html;
}
function timedBotGame(n, extra) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'Bot ' + i, color: '#4ade80', emoji: '🙂', connected: true }));
  const timers = {};
  const wins = [];
  const ctx = { settings: Object.assign({ rounds: 7, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 }, extra || {}), players, actor: null,
    fail(m) { throw new GameError(m); }, win(ids) { wins.push(...(ids || [])); },
    setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } };
  const state = mod.setup(ctx);
  let prev = null, stalled = false, steps = 0, sawChips = false;
  const draw = () => {
    const tvv = mod.view(state, { id: 'tv', isScreen: true }, ctx);
    render(reg.tv, tvv, { isController: true, prev }, 'tv/' + state.phase);
    prev = tvv;
    render(reg.phone, mod.view(state, { id: 'b0' }, ctx), { me: { id: 'b0' }, isHost: true, isController: true }, 'host/' + state.phase);
    render(reg.phone, mod.view(state, { id: 'b1' }, ctx), { me: { id: 'b1' } }, 'phone/' + state.phase);
    if (tvv.chips && tvv.chips.length) sawChips = true;
    phases.add(state.phase);
  };
  while (state.phase !== 'over' && steps++ < 3000) {
    let acted = false;
    for (const p of players) {
      const m = mod.bot(state, p.id, ctx);
      if (!m || m.type === 'next') continue;
      try { mod.actions[m.type](state, { id: p.id, isController: p === players[0] }, m, ctx); acted = true; } catch (e) { if (!e.isGameError) throw e; }
      draw();
      break;
    }
    if (!acted) {
      const k = Object.keys(timers)[0];
      if (!k) { stalled = true; break; }
      const fn = timers[k]; delete timers[k]; fn(state, ctx);
      draw();
    }
  }
  draw();
  return { state, stalled, wins, sawChips, ctx };
}
[3, 5, 12].forEach((n) => {
  const g = timedBotGame(n);
  check(n + ' bots (timers): game reaches over', g.state.phase === 'over');
  check(n + ' bots (timers): never stalls', !g.stalled);
  check(n + ' bots (timers): seven rounds played', g.state.history.length === 7);
  check(n + ' bots (timers): winners declared', g.wins.length > 0);
  check(n + ' bots (timers): chips showed on the mat', g.sawChips);
});
(function guessChanges() {
  // A guess can be fixed until the board goes up: the new number replaces the old one,
  // the count does not double, and the board uses the latest number.
  const { ctx } = fakeCtx(PLAYERS, { rounds: 3, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  mod.actions.guess(state, { id: 'p0' }, { value: 7000000 }, ctx);
  mod.actions.guess(state, { id: 'p0' }, { value: 70000000 }, ctx);
  const mine = viewAs(state, 'p0', ctx);
  check('guess change: new number replaces the old one', state.guesses.p0 === 70000000 && mine.me.guess === 70000000);
  check('guess change: still one guess counted', mine.guessedCount === 1 && state.phase === 'guess');
  let threw = false;
  try { mod.actions.guess(state, { id: 'p0' }, { value: 'abc' }, ctx); } catch (e) { threw = e instanceof GameError; }
  check('guess change: a bad number is refused and the old guess stays', threw && state.guesses.p0 === 70000000);
  const card = render(reg.phone, viewAs(state, 'p0', ctx), { me: { id: 'p0' } }, 'phone/guess-sent');
  check('guess change: phone shows the guess with commas and a Change guess button', /Your guess: 70,000,000/.test(card) && /id="wb-reguess"/.test(card), (card.match(/wb-pcard.{0,160}/) || [''])[0]);
  const open = render(reg.phone, viewAs(state, 'p1', ctx), { me: { id: 'p1' } }, 'phone/guess-open');
  check('guess form: has a live preview line', /id="wb-preview"/.test(open) && /Lock in/.test(open));
  ['p1', 'p2', 'p3'].forEach((pid, i) => mod.actions.guess(state, { id: pid }, { value: 10 + i }, ctx));
  mod.actions.guess(state, { id: 'p1' }, { value: 99 }, ctx);
  check('guess change: allowed while others are still guessing', state.guesses.p1 === 99 && state.phase === 'guess');
  mod.actions.guess(state, { id: 'p4' }, { value: 5 }, ctx);
  check('guess change: board uses the latest numbers', state.phase === 'bet' && state.board.some((b) => b.value === 70000000) && !state.board.some((b) => b.value === 7000000) && state.board.some((b) => b.value === 99));
  const before = JSON.stringify(state.board);
  mod.actions.guess(state, { id: 'p0' }, { value: 1 }, ctx);
  check('guess change: locked once the board is up', state.guesses.p0 === 70000000 && JSON.stringify(state.board) === before);
})();
(function tieOver() {
  // Two players share first: the TV names them instead of a bare "It is a tie!".
  const { ctx } = fakeCtx(PLAYERS, { rounds: 1, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.chips.p0 = 30; state.chips.p1 = 30;
  mod.actions.next(state, { id: 'p0', isController: true }, {}, ctx); // guess -> board (nobody guessed: straight to the answer)
  mod.actions.next(state, { id: 'p0', isController: true }, {}, ctx); // -> over
  const h = render(reg.tv, mod.view(state, { id: 'tv', isScreen: true }, ctx), { isController: true }, 'tv/over-tie');
  check('tie: TV names who shares first', state.phase === 'over' && /A tie! Ann and Ben share first\./.test(h), (h.match(/<h1>.*?<\/h1>/) || [''])[0]);
})();
(function slotPayout() {
  // The winning spot shows what it pays, ready to spin up, and each bet is a chip stack.
  const g = betGame(10);
  const w = mod.winningSlotIndex(g.state);
  PLAYERS.forEach((p) => mod.actions.bet(g.state, { id: p.id }, { placements: [{ slot: w, amount: p.id === 'p0' ? 10 : 1 }] }, g.ctx));
  const h = render(reg.tv, mod.view(g.state, { id: 'tv', isScreen: true }, g.ctx), { isController: true }, 'tv/reveal-slot');
  const odds = g.state.board[w].odds;
  check('reveal: winning spot shows its payout for the slot count-up', new RegExp('wb-jackpot">Pays <b data-slot="[^"]+" data-to="' + (10 + 4) * (1 + odds) + '"').test(h), (h.match(/wb-jackpot.{0,80}/) || ['none'])[0]);
  check('reveal: bets render as chip stacks sized by the bet', /--n:4/.test(h) && /--n:1/.test(h) && /<span class="wb-stk"><s style="--j:1"><\/s>/.test(h));
})();

(function rebetRender() {
  // Phone mid-bet with a placed bet, and a passed player, render clean.
  const g = betGame(10);
  mod.actions.bet(g.state, { id: 'p0' }, { placements: [{ slot: 1, amount: 5 }] }, g.ctx);
  mod.actions.bet(g.state, { id: 'p1' }, { placements: [] }, g.ctx);
  render(reg.phone, viewAs(g.state, 'p0', g.ctx), { me: { id: 'p0' } }, 'phone/bet-placed');
  render(reg.phone, viewAs(g.state, 'p1', g.ctx), { me: { id: 'p1' } }, 'phone/bet-passed');
  const h = render(reg.phone, viewAs(g.state, 'p2', g.ctx), { me: { id: 'p2' } }, 'phone/bet-open');
  check('phone bet screen: spots, amount slider, Place in a data-form, Pass outside it', /class="wb-tile/.test(h) && /<input type="range" id="wb-amt"/.test(h) && /class="wb-qbtn[^"]*" data-v="/.test(h) &&
    /<div class="wb-placebox" data-form><input type="hidden" id="wb-placements" name="placements"/.test(h) && /wb-pass" data-act="bet">Pass<\/button><div class="wb-placebox/.test(h));
})();
(function negativeRender() {
  // Below zero after a lost credit bet: TV and phone show a plain red "-10",
  // not a broken stack, all the way to game over (ranked last).
  const { ctx } = fakeCtx(PLAYERS, { rounds: 1, category: 'all', startingChips: 10, guessTime: 45, betTime: 45 });
  const state = mod.setup(ctx);
  state.chips.p0 = -10;
  const neg = /<b class="wb-neg">-10<\/b>/;
  const ph = render(reg.phone, viewAs(state, 'p0', ctx), { me: { id: 'p0' } }, 'phone/negative');
  check('negative: phone strip shows -10 in red', neg.test(ph) && !/−10|- 10/.test(ph), (ph.match(/wb-strip.{0,200}/) || [''])[0]);
  const tvh = render(reg.tv, mod.view(state, { id: 'tv', isScreen: true }, ctx), { isController: true }, 'tv/negative');
  check('negative: TV leaderboard shows -10 in red', neg.test(tvh));
  check('negative: positive totals stay plain', /<b>10<\/b>/.test(tvh) && !/class="wb-neg">10</.test(tvh));
  state.q = { id: 't-negr', category: 'general', question: 'Test?', answer: 100, unit: '' };
  PLAYERS.forEach((p, i) => mod.actions.guess(state, { id: p.id }, { value: 50 + i * 10 }, ctx));
  const bh = render(reg.phone, viewAs(state, 'p0', ctx), { me: { id: 'p0' } }, 'phone/negative-bet');
  check('negative: bet screen says "You have -10" and still offers credit', /You have <b class="wb-neg">-10<\/b>\. You can still bet up to 10 on credit/.test(bh));
  PLAYERS.forEach((p) => mod.actions.bet(state, { id: p.id }, { placements: [] }, ctx));
  mod.actions.next(state, { id: 'p0', isController: true }, {}, ctx);
  check('negative: one-round game ends', state.phase === 'over');
  const oh = render(reg.phone, viewAs(state, 'p0', ctx), { me: { id: 'p0' } }, 'phone/negative-over');
  check('negative: game over phone says "#5 with -10 chips"', /You finished #5 with <b class="wb-neg">-10<\/b> chips/.test(oh));
  const ot = render(reg.tv, mod.view(state, { id: 'tv', isScreen: true }, ctx), { isController: true }, 'tv/negative-over');
  check('negative: game over TV lists -10 last in red', neg.test(ot) && ot.lastIndexOf('wb-neg') > ot.lastIndexOf('<b>10</b>'));
})();
// The host's "Look" setting: every look plays a short game and renders TV, host phone and
// player phone through the real client; themeOf names the look (or the default when unknown).
(function () {
  const look = mod.settings.find((x) => x.key === 'look');
  check('look setting: Casino Felt default plus two looks', !!look && look.type === 'select' && look.default === 'felt' &&
    look.options.map((o) => o.value).join(',') === 'felt,monaco,vegas', look && look.options.map((o) => o.value + '=' + o.label).join(', '));
  check('client themeOf falls back to Casino Felt', typeof reg.themeOf === 'function' && reg.themeOf({}) === 'felt' && reg.themeOf({ look: 'nope' }) === 'felt' && reg.themeOf(null) === 'felt');
  look.options.forEach((o) => {
    const before = problems.length;
    const g = timedBotGame(4, { look: o.value });
    check('look ' + o.value + ': themeOf picks it', reg.themeOf(g.ctx.settings) === o.value);
    check('look ' + o.value + ': full game renders TV and phones clean', !g.stalled && g.state.phase === 'over' && problems.length === before, problems.slice(before, before + 3).join(' | '));
  });
})();
check('client rendered every phase', ['guess', 'bet', 'reveal', 'over'].every((p) => phases.has(p)), [...phases].join(','));
check('client renders clean (no undefined/NaN/em dash, no throws)', problems.length === 0, problems.slice(0, 5).join(' | '));
// The reveal sting plays after the drumroll on a timer (stubbed here), so the
// drumroll stands for the reveal moment.
check('client sounds: no whoosh, key moments covered', !sfx.has('whoosh') && ['flip', 'card', 'drumroll'].every((x) => sfx.has(x)), [...sfx].join(','));

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
