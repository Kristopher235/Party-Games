// Cribbage checks: hand counting (29 hand, double runs, flushes, nobs),
// pegging points, the play to 31 with Go and last card, hidden hands in
// views, away players, players leaving, and full bot games for 2, 3 and 4
// players (partners and solo). Run with: node test/cribbage.js
const mod = require('../games/cribbage');
const C = require('../games/_cards');
const { GameError } = require('../games/_util');
const { scoreHand, pegScore } = mod._test;

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// Fake ctx with timers we can fire by hand.
function fakeCtx(players, settings) {
  const timers = {};
  const wins = [];
  const ctx = {
    settings: settings || {}, players, mode: 'tv', actor: null,
    fail(m) { throw new GameError(m); },
    win(ids) { wins.push(...(ids || [])); },
    setTimer(k, ms, fn) { timers[k] = fn; },
    clearTimer(k) { delete timers[k]; }
  };
  return { ctx, timers, wins, fire(k, state) { const fn = timers[k]; delete timers[k]; if (fn) fn(state, ctx); return !!fn; } };
}
const mkPlayers = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#fff', emoji: '🙂', connected: true }));
const actor = (id, extra) => Object.assign({ id, name: id, isScreen: false, isHost: id === 'p0', isController: id === 'p0' }, extra || {});
const TV = { id: 'tv', isScreen: true, isController: true };
function act(s, f, type, pid, payload) {
  f.ctx.actor = actor(pid);
  mod.actions[type](s, f.ctx.actor, Object.assign({ type }, payload || {}), f.ctx);
}
const total = (h, st, crib) => scoreHand(h, st, crib).total;

// ---------------------------------------------------------------- counting
check('29 hand counts 29', total(['5H', '5C', '5S', 'JD'], '5D') === 29);
check('double run 3-3-4-5 with a King counts 12', total(['3H', '3C', '4S', '5D'], 'KD') === 12);
check('double double run 3-3-4-4-5 counts 20', total(['3H', '3C', '4S', '4D'], '5D') === 20);
check('triple run 7-7-7-8-9 counts 21', total(['7H', '7C', '7S', '8D'], '9C') === 21);
check('19 hand (nothing) counts 0', total(['2H', '4C', '6S', '8D'], 'KD') === 0);
check('4-card flush in a hand counts 4', total(['2H', '4H', '6H', 'QH'], 'KD') === 4);
check('4-card flush does not count in the crib', total(['2H', '4H', '6H', 'QH'], 'KD', true) === 0);
check('5-card flush counts in the crib', total(['2H', '4H', '6H', 'QH'], 'KH', true) === 5);
check('nobs: Jack of the starter suit counts 1', scoreHand(['JS', '2H', '4C', '9D'], 'AS').items.some((i) => i.kind === 'nobs' && i.pts === 1));
check('Jack as starter is not nobs', !scoreHand(['2H', '4C', '9D', '7S'], 'JS').items.some((i) => i.kind === 'nobs'));
check('fifteens with face cards: K+5, Q+5, J+5', total(['KH', 'QC', 'JD', '5S'], '2C') >= 6);
check('run of 5 counts 5 (plus a fifteen)', total(['AH', '2C', '3D', '4S'], '5C') === 7);
check('items add up to the total', (() => { const r = scoreHand(['5H', '5C', 'TS', 'JD'], '5D'); return r.items.reduce((a, i) => a + i.pts, 0) === r.total; })());

// ---------------------------------------------------------------- pegging points
check('peg: 15 for 2', pegScore(['7H'], '8C').pts === 2);
check('peg: 31 for 2', pegScore(['KH', 'QC', '5D'], '6S').pts === 2 && pegScore(['KH', 'QC', '5D'], '6S').count === 31);
check('peg: pair 2, three of a kind 6, four 12', pegScore(['3H'], '3C').pts === 2 && pegScore(['3H', '3C'], '3D').pts === 6 && pegScore(['3H', '3C', '3D'], '3S').pts === 12);
check('peg: run out of order 4-6-5 counts 3 (and 15)', pegScore(['4H', '6C'], '5S').pts === 5);
check('peg: broken run does not count', pegScore(['4H', '6C', '9D'], '5S').pts === 0);
check('peg: run of 4 after a run of 3', pegScore(['2H', '3C', '4D'], 'AS').pts === 4);

// ---------------------------------------------------------------- a staged hand
{
  const f = fakeCtx(mkPlayers(2), { speed: 'normal' });
  const s = mod.setup(f.ctx);
  const table = mod.settings.find((x) => x.key === 'table');
  check('only Maple & Felt is offered', table.default === 'maple-felt' && table.options.map((x) => x.value).join() === 'maple-felt');
  for (const old of ['maple-club','midnight-rail','sage','midnight','oxblood','lodge','unknown']) {
    mod.liveSetting(s, 'table', old);
    check('stale Cribbage look maps to Maple & Felt (' + old + ')', s.table === 'maple-felt');
  }
  check('setup: cut for deal, then a dealer', s.phase === 'cutdeal' && s.seats.includes(s.dealer));
  f.fire('next', s);
  check('2 players: 6 cards each, discard 2', s.phase === 'discard' && s.seats.every((p) => s.hands[p].length === 6) && view(s, s.seats[0]).need === 2);
  // The TV never sees a hand; a phone only sees its own.
  const tvv = mod.view(s, TV, f.ctx);
  const tvJson = JSON.stringify(tvv);
  check('TV view holds no hands', s.seats.every((p) => s.hands[p].every((c) => !tvJson.includes('"' + c + '"'))) && !tvv.me.hand);
  const v0 = mod.view(s, actor(s.seats[0]), f.ctx);
  const other = s.hands[s.seats[1]];
  check('a phone sees its own hand only', v0.me.hand.length === 6 && !v0.me.hand.some((c) => other.includes(c)));
  check('a phone view never contains another hand', !other.some((c) => JSON.stringify(Object.assign({}, v0, { me: null })).includes('"' + c + '"')));
  // Bad discards are refused.
  let refused = false;
  try { act(s, f, 'discard', s.seats[0], { cards: s.hands[s.seats[0]][0] }); } catch (e) { refused = e.isGameError; }
  check('discarding 1 card with 2 players is refused', refused);
  refused = false;
  try { act(s, f, 'discard', s.seats[0], { cards: s.hands[s.seats[1]].slice(0, 2).join(',') }); } catch (e) { refused = e.isGameError; }
  check('discarding cards you do not hold is refused', refused);
  // Stage known hands: dealer = seats[0]; pone (seats[1]) leads.
  const [d, p] = [s.dealer, s.seats.find((x) => x !== s.dealer)];
  s.hands[d] = ['5H', '5C', 'TS', 'KD', '2C', '3C'];
  s.hands[p] = ['5S', '6D', '7H', '9C', 'AH', 'AD'];
  act(s, f, 'discard', d, { cards: '2C,3C' });
  act(s, f, 'discard', p, { cards: 'AH,AD' });
  check('after both discard: crib has 4, phase cut, cutter is the non-dealer', s.phase === 'cut' && s.crib.length === 4 && s.cutter === p);
  refused = false;
  try { act(s, f, 'cut', d); } catch (e) { refused = e.isGameError; }
  check('the dealer can not cut', refused);
  // Force the starter: put a Jack on top of the cut window.
  s.deck = ['2D', '2S', '2H', '3D', 'JH', '4D', '4S', '4H', '8D', '8S', '8H', '9D'];
  const scoreBefore = s.sides[s.sideOf[d]].score;
  const realRandom = Math.random;
  Math.random = () => 0; // cut index 4 -> 'JH'
  act(s, f, 'cut', p);
  Math.random = realRandom;
  check('his heels: a Jack starter gives the dealer 2', s.starter === 'JH' && s.sides[s.sideOf[d]].score === scoreBefore + 2);
  f.fire('next', s);
  check('pone leads after the cut', s.phase === 'peg' && s.peg.turn === p);
  refused = false;
  try { act(s, f, 'play', d, { card: '5H' }); } catch (e) { refused = e.isGameError; }
  check('playing out of turn is refused', refused);
  const sp = s.sides[s.sideOf[p]].score;
  act(s, f, 'play', p, { card: '5S' });
  act(s, f, 'play', d, { card: 'TS' }); // 15 for 2
  check('dealer pegs 2 for fifteen', s.sides[s.sideOf[d]].score === scoreBefore + 4 && s.peg.count === 15);
  const fifteen = mod.view(s, TV, f.ctx).peg.scoring;
  check('public fifteen receipt records real count, points and peg move', fifteen.count === 15 && fifteen.pts === 2 &&
    fifteen.side === s.sideOf[d] && fifteen.move === s.sides[fifteen.side].moves &&
    fifteen.from === scoreBefore + 2 && fifteen.to === scoreBefore + 4);
  check('phone sees the same public receipt', JSON.stringify(view(s, p).peg.scoring) === JSON.stringify(fifteen));
  act(s, f, 'play', p, { card: '9C' }); // 24
  act(s, f, 'play', d, { card: '5H' }); // 29
  // pone: 6D,7H can't play (35, 36) -> Go; dealer 5C (34) no, KD (39) no -> sequence ends, dealer 1 for go
  check('nobody can play: dealer gets 1 for the go, count resets', s.peg.count === 0 && s.sides[s.sideOf[d]].score === scoreBefore + 5);
  const goReceipt = mod.view(s, TV, f.ctx).peg.scoring;
  check('Go receipt keeps the previous sequence count after reset', goReceipt.count === 29 && goReceipt.pts === 1 &&
    goReceipt.why === 'the go' && goReceipt.from + 1 === goReceipt.to);
  check('after the go the next player (pone) leads', s.peg.turn === p);
  act(s, f, 'play', p, { card: '6D' });
  act(s, f, 'play', d, { card: '5C' });
  act(s, f, 'play', p, { card: '7H' }); // 6+5+7 = 18, run 5-6-7 for 3
  check('pone pegs a run of 3 out of order', s.sides[s.sideOf[p]].score === sp + 3);
  act(s, f, 'play', d, { card: 'KD' }); // 28, last card for 1
  check('last card scores 1 and pegging ends', s.peg.done && s.sides[s.sideOf[d]].score === scoreBefore + 6);
  f.fire('next', s);
  check('the show starts with the pone', s.phase === 'show' && s.show.steps[0].pid === p && s.show.steps[s.show.steps.length - 1].kind === 'crib');
  const tvShow = mod.view(s, TV, f.ctx);
  check('TV sees the hand being counted', tvShow.show.current && tvShow.show.current.cards.length === 4 && tvShow.show.current.total === total(['5S', '6D', '7H', '9C'], 'JH'));
  f.fire('next', s); f.fire('next', s);
  check('crib counted for the dealer', s.show.results[2].kind === 'crib' && s.show.results[2].side === s.sideOf[d]);
  f.fire('next', s);
  check('next hand: deal passes to the other player', s.phase === 'discard' && s.dealer === p && s.hand === 2);
}
function view(s, pid) { return mod.view(s, actor(pid), fakeCtx(mkPlayers(4)).ctx); }

// ---------------------------------------------------------------- 3 players
{
  const f = fakeCtx(mkPlayers(3));
  const s = mod.setup(f.ctx);
  f.fire('next', s);
  check('3 players: 5 cards each, 1 card already in the crib', s.seats.every((p) => s.hands[p].length === 5) && s.crib.length === 1);
}
// 4 players: partners opposite
{
  const f = fakeCtx(mkPlayers(4), { partners: 'order' });
  const s = mod.setup(f.ctx);
  check('4 players: two partner sides, partners opposite', s.sides.length === 2 && s.sideOf.p0 === s.sideOf.p2 && s.sideOf.p1 === s.sideOf.p3 && s.sideOf.p0 !== s.sideOf.p1);
  const f2 = fakeCtx(mkPlayers(4), { partners: 'solo' });
  check('4 players solo: four sides', mod.setup(f2.ctx).sides.length === 4);
  const f5 = fakeCtx(mkPlayers(5));
  const s5 = mod.setup(f5.ctx);
  check('5 people in the room: 4 seats, the 5th watches', s5.seats.length === 4);
}

// ---------------------------------------------------------------- away + leaving
{
  const players = mkPlayers(3);
  const f = fakeCtx(players);
  const s = mod.setup(f.ctx);
  f.fire('next', s);
  const gone = s.seats[1];
  players.find((p) => p.id === gone).connected = false;
  mod._test.awayTick(s, f.ctx);
  check('away: a dropped phone is noticed', s.away && s.away.pid === gone);
  s.away.since -= mod._test.AWAY_MS + 1;
  mod._test.awayTick(s, f.ctx);
  check('away: after the wait the game discards for them', s.discarded[gone] && s.crib.length === 2);
  // A player leaves mid-discard.
  const leaver = s.seats.find((p) => !s.discarded[p]);
  mod.playerLeft(s, leaver, f.ctx);
  const last = s.seats.find((p) => !s.discarded[p]);
  if (last) act(s, f, 'discard', last, { cards: s.hands[last][0] });
  check('leaving mid-discard: game goes on, crib topped up to 4', s.phase === 'cut' && s.crib.length === 4 && s.seats.length === 2);
}

// ---------------------------------------------------------------- full bot games
function botGame(n, settings) {
  const f = fakeCtx(mkPlayers(n), settings);
  const s = mod.setup(f.ctx);
  let steps = 0, bad = 0;
  while (s.phase !== 'over' && steps++ < 20000) {
    let moved = false;
    for (const pid of s.seats) {
      const m = mod.bot(s, pid, f.ctx);
      if (!m) continue;
      try { act(s, f, m.type, pid, m); moved = true; } catch (e) { bad++; if (!e.isGameError) throw e; }
      break;
    }
    if (!moved && !f.fire('next', s)) { break; }
    // Scores never go down; pegging count never passes 31.
    if (s.peg && s.peg.count > 31) bad++;
  }
  return { s, steps, bad, wins: f.wins };
}
[[2, {}], [3, {}], [4, { partners: 'random' }], [4, { partners: 'solo' }], [2, { target: '61' }]].forEach(([n, set]) => {
  for (let g = 0; g < 3; g++) {
    const r = botGame(n, set);
    const tag = n + ' players ' + JSON.stringify(set) + ' #' + (g + 1);
    const win = r.s.result && r.s.sides[r.s.result.side];
    check(tag + ': reaches game over', r.s.phase === 'over' && win && win.score === r.s.target, 'steps=' + r.steps + ' hand=' + r.s.hand);
    if (g === 0) {
      check(tag + ': no refused bot moves', r.bad === 0, String(r.bad));
      check(tag + ': winners recorded', r.wins.length === win.pids.length);
      const tvv = mod.view(r.s, TV, fakeCtx(mkPlayers(n)).ctx);
      check(tag + ': game-over view has stats', tvv.stats && tvv.stats.length === n && tvv.result);
    }
  }
});

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
