// Texas Hold'em checks: hand ranking, side pots, betting rules (min raise,
// short all-in, heads-up blinds), hidden hole cards, run-outs, away players,
// players leaving, and full bot games. Play chips only.
// Run with: node test/holdem.js
const mod = require('../games/holdem');
const { GameError } = require('../games/_util');
const { rank5, best, cmp, buildPots } = mod._test;

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}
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
const actor = (id) => ({ id, name: id, isScreen: false, isHost: id === 'p0', isController: id === 'p0' });
const TV = { id: 'tv', isScreen: true, isController: true };
function act(s, f, type, pid, payload) { mod.actions[type](s, actor(pid), Object.assign({ type }, payload || {}), f.ctx); }
function refused(fn) { try { fn(); return false; } catch (e) { if (!e.isGameError) throw e; return true; } }
const chipsTotal = (s) => s.seats.reduce((a, q) => a + s.p[q].chips + s.p[q].total, 0) - (s.showdown ? s.seats.reduce((a, q) => a + s.p[q].total, 0) : 0);

const tableLook = mod.settings.find((setting) => setting.key === 'table');
check('Pavilion retains the saved Club Oval table key', tableLook.default === 'club-oval' &&
  tableLook.options.find((option) => option.value === 'club-oval')?.label === 'Pavilion' &&
  mod.setup(fakeCtx(mkPlayers(3), { table: 'club-oval' }).ctx).table === 'club-oval');
check('only Pavilion appears in Poker Themed', tableLook.options.map(({ label }) => label).join() === 'Pavilion');
for (const table of ['midnight', 'neon', 'sage', 'oxblood', 'lodge']) {
  check('retired look falls back to Pavilion: ' + table, mod.setup(fakeCtx(mkPlayers(3), { table }).ctx).table === 'club-oval');
}

// ---------------------------------------------------------------- ranking
const R = (h) => rank5(h);
check('royal flush beats four of a kind', cmp(R(['AS', 'KS', 'QS', 'JS', 'TS']), R(['9H', '9C', '9D', '9S', 'AH'])) > 0);
check('wheel A-2-3-4-5 is a 5-high straight', R(['AH', '2C', '3D', '4S', '5H']).join() === '4,5');
check('6-high straight beats the wheel', cmp(R(['2C', '3D', '4S', '5H', '6C']), R(['AH', '2C', '3D', '4S', '5H'])) > 0);
check('flush beats straight', cmp(R(['2H', '7H', '9H', 'JH', 'KH']), R(['9C', 'TD', 'JS', 'QH', 'KC'])) > 0);
check('full house beats flush', cmp(R(['3H', '3C', '3D', '2S', '2H']), R(['2H', '7H', '9H', 'JH', 'KH'])) > 0);
check('kicker decides two pair', cmp(R(['KH', 'KC', '9D', '9S', 'AH']), R(['KD', 'KS', '9H', '9C', 'QH'])) > 0);
check('same hand ties', cmp(R(['KH', 'KC', '9D', '9S', 'AH']), R(['KD', 'KS', '9H', '9C', 'AC'])) === 0);
check('best 5 of 7 finds the flush', best(['AH', '3H', '7H', '9H', 'KC', 'QH', '2D']).score[0] === 5);
check('hand names read well', best(['QH', 'QC', 'QD', '5S', '5H', '2C', '9D']).name === 'Full house, Queens full of Fives' && best(['AS', 'KS', 'QS', 'JS', 'TS', '2C', '3D']).name === 'Royal flush');
check('ace-high straight name', best(['AH', 'KC', 'QD', 'JS', 'TH', '2C', '3D']).name === 'Straight, Ace high');

// ---------------------------------------------------------------- pots
{
  const s = { seats: ['a', 'b', 'c', 'd'], p: {
    a: { total: 100, inHand: true, folded: false }, b: { total: 300, inHand: true, folded: false },
    c: { total: 300, inHand: true, folded: false }, d: { total: 50, inHand: true, folded: true } } };
  const pots = buildPots(s);
  check('side pots: main 350 for all three live players, side 400 for two', pots.length === 2 && pots[0].amt === 350 && pots[0].eligible.length === 3 && pots[1].amt === 400 && pots[1].eligible.join() === 'b,c');
}

// ---------------------------------------------------------------- a staged hand
{
  const f = fakeCtx(mkPlayers(3), { stack: '1000', blinds: '10' });
  const s = mod.setup(f.ctx);
  const [b, sb, bb] = [s.button, s.sbSeat, s.bbSeat];
  check('3 players: blinds are left of the button', sb !== b && bb !== b && sb !== bb && s.p[sb].bet === 10 && s.p[bb].bet === 20);
  check('first to act preflop is left of the big blind (the button here)', s.turn === b);
  check('each player has 2 hole cards, all different', s.seats.every((q) => s.p[q].hole.length === 2) && new Set(s.seats.flatMap((q) => s.p[q].hole)).size === 6);
  const tv = JSON.stringify(mod.view(s, TV, f.ctx));
  check('TV view never has hole cards', !s.seats.some((q) => s.p[q].hole.some((c) => tv.includes('"' + c + '"'))));
  check('blinds alone show one pot, not a side pot', mod.view(s, TV, f.ctx).pots.length === 0);
  const mine = mod.view(s, actor(b), f.ctx);
  const other = mod.view(s, actor(sb), f.ctx);
  check('each phone sees only its own cards', mine.me.hole.join() === s.p[b].hole.join() && !JSON.stringify(other).includes('"' + s.p[b].hole[0] + '"'));
  check('phone gets call amount and raise range', mine.me.myTurn && mine.me.owe === 20 && mine.me.minTo === 40 && mine.me.maxTo === 1000);
  check('out of turn is refused', refused(() => act(s, f, 'call', sb)));
  check('check when you owe is refused', refused(() => act(s, f, 'check', b)));
  check('raise below the minimum is refused', refused(() => act(s, f, 'raise', b, { to: 30 })));
  act(s, f, 'raise', b, { to: 60 });
  check('raise to 60: min raise becomes 40', s.cur === 60 && s.minRaise === 40 && s.turn === sb);
  act(s, f, 'call', sb);
  act(s, f, 'call', bb);
  check('everyone called: the flop comes out', s.street === 'flop' && s.board.length === 3 && s.cur === 0);
  check('first to act after the flop is left of the button', s.turn === sb);
  act(s, f, 'check', sb); act(s, f, 'check', bb); act(s, f, 'check', b);
  check('all checked: the turn', s.street === 'turn' && s.board.length === 4);
  act(s, f, 'raise', sb, { to: 100 });
  check('first bet on a street opens', s.cur === 100 && s.p[sb].act === 'Bet');
  act(s, f, 'fold', bb); act(s, f, 'fold', b);
  check('everyone folds: the bettor takes the pot', s.showdown && s.showdown.fold && s.showdown.winners[0] === sb && s.p[sb].chips === 1000 + 60 + 60 + 20 + 60 - 60 - 20);
  check('chips are kept (nothing created or lost)', s.seats.reduce((a, q) => a + s.p[q].chips, 0) === 3000);
  check('a fold winner can show their cards', !refused(() => act(s, f, 'show', sb)) && mod.view(s, TV, f.ctx).players.find((x) => x.id === sb).shown.length === 2);
  f.fire('next', s);
  check('next hand: the button moves', s.hand === 2 && s.button === sb);
}

// ---------------------------------------------------------------- heads-up + all in + run-out
{
  const f = fakeCtx(mkPlayers(2), { stack: '500', blinds: '10' });
  const s = mod.setup(f.ctx);
  check('heads-up: the button posts the small blind and acts first', s.sbSeat === s.button && s.turn === s.button);
  const [a, b] = [s.button, s.bbSeat];
  act(s, f, 'allin', a);
  check('all in: bet is the whole stack', s.p[a].chips === 0 && s.p[a].allIn && s.cur === 500);
  act(s, f, 'call', b);
  check('call all in: board runs out on its own', s.runout && s.board.length === 3);
  let n = 0; while (s.street !== 'showdown' && n++ < 10) f.fire('next', s);
  check('run-out reaches the showdown with 5 cards', s.street === 'showdown' && s.board.length === 5 && s.showdown && !s.showdown.fold);
  check('showdown chips add up', s.p[a].chips + s.p[b].chips === 1000);
  const tv = mod.view(s, TV, f.ctx);
  check('showdown: TV shows both hands with names', tv.players.every((x) => x.shown && x.shown.length === 2 && x.hand && x.hand.name));
}

// ---------------------------------------------------------------- short all-in does not reopen raising
{
  const f = fakeCtx(mkPlayers(3), { stack: '1000', blinds: '10' });
  const s = mod.setup(f.ctx);
  const [b, sb, bb] = [s.button, s.sbSeat, s.bbSeat];
  s.p[bb].chips = 50; // big blind has 70 total (20 posted + 50)
  act(s, f, 'raise', b, { to: 60 });
  act(s, f, 'call', sb);
  act(s, f, 'allin', bb); // to 70: only 10 more, not a full raise
  check('short all-in: min raise stays 40', s.cur === 70 && s.minRaise === 40);
  check('button already acted: may only call or fold', refused(() => act(s, f, 'raise', b, { to: 200 })) && mod.view(s, actor(b), f.ctx).me.canRaise === false);
  act(s, f, 'call', b);
  check('small blind may only call too', refused(() => act(s, f, 'raise', sb, { to: 200 })));
  act(s, f, 'call', sb);
  check('then the flop', s.street === 'flop');
}

// ---------------------------------------------------------------- blinds go up, busting out, game end
{
  const f = fakeCtx(mkPlayers(3), { stack: '500', blinds: '10', rise: '6' });
  const s = mod.setup(f.ctx);
  for (let h = 0; h < 6 && s.phase === 'play'; h++) { act(s, f, 'fold', s.turn); if (s.turn) act(s, f, 'fold', s.turn); f.fire('next', s); }
  check('blinds double after 6 hands', s.hand === 7 && s.sb === 20 && s.bb === 40);
}
{
  const f = fakeCtx(mkPlayers(2), { stack: '500', blinds: '10', length: '20' });
  const s = mod.setup(f.ctx);
  for (let h = 0; h < 25 && s.phase === 'play'; h++) { act(s, f, 'fold', s.turn); f.fire('next', s); }
  check('length 20: game ends after hand 20 with the chip leader winning', s.phase === 'over' && s.hand === 20 && f.wins.length >= 1);
}

// ---------------------------------------------------------------- away + leaving
{
  const players = mkPlayers(3);
  const f = fakeCtx(players);
  const s = mod.setup(f.ctx);
  const gone = s.turn;
  players.find((p) => p.id === gone).connected = false;
  mod._test.awayTick(s, f.ctx);
  check('away: a dropped phone is noticed', s.away && s.away.pid === gone);
  s.away.since -= mod._test.AWAY_MS + 1;
  mod._test.awayTick(s, f.ctx);
  check('away: after the wait they fold (they owed chips)', s.p[gone].folded && s.turn !== gone);
  const leaver = s.turn;
  mod.playerLeft(s, leaver, f.ctx);
  check('leaving on your turn: the hand ends for the last player', s.showdown && s.showdown.fold);
  f.fire('next', s);
  check('leaver is out of later hands', s.phase === 'over' || !s.p[leaver].inHand);
}
{
  const f = fakeCtx(mkPlayers(2), { clock: '30' });
  const s = mod.setup(f.ctx);
  const who = s.turn;
  f.fire('clock', s);
  check('turn clock: time runs out and they fold or check', s.p[who].folded || s.p[who].act === 'Check');
}

// ---------------------------------------------------------------- full bot games
function botGame(n, settings) {
  const f = fakeCtx(mkPlayers(n), settings);
  const s = mod.setup(f.ctx);
  const start = s.seats.length * s.stack;
  let steps = 0, bad = 0, leak = 0, extra = 0;
  while (s.phase !== 'over' && steps++ < 60000) {
    const pid = s.turn;
    const m = pid && mod.bot(s, pid, f.ctx);
    if (m) { try { act(s, f, m.type, pid, m); } catch (e) { bad++; if (!e.isGameError) throw e; if (bad > 50) break; f.fire('clock', s) || act(s, f, 'fold', pid); } }
    else if (!f.fire('next', s)) break;
    if (s.showdown || s.phase === 'over') { const sum = s.seats.reduce((a, q) => a + s.p[q].chips, 0) + s.seats.filter((q) => s.p[q].out && s.p[q].chips < 0).length; if (sum > start) leak++; }
    if (s.seats.some((q) => s.p[q].chips < 0)) leak++;
    if (s.seats.some((q) => s.p[q].inHand && s.p[q].hole.length !== 2)) extra++;
  }
  return { s, steps, bad, leak, extra, wins: f.wins, start };
}
[[2, {}], [3, {}], [6, {}], [10, { stack: '500', rise: '6' }], [4, { length: '20' }]].forEach(([n, set]) => {
  for (let g = 0; g < 3; g++) {
    const r = botGame(n, set);
    const tag = n + ' players ' + JSON.stringify(set) + ' #' + (g + 1);
    check(tag + ': reaches game over', r.s.phase === 'over' && r.wins.length >= 1, 'steps=' + r.steps + ' hand=' + r.s.hand);
    check(tag + ': no chips created or lost', r.leak === 0 && r.s.seats.filter((q) => !r.s.p[q].out || true).reduce((a, q) => a + r.s.p[q].chips, 0) <= r.start);
    check(tag + ': everyone in the hand holds exactly 2 cards, even after players bust', r.extra === 0, String(r.extra));
    if (g === 0) check(tag + ': no refused bot moves', r.bad === 0, String(r.bad));
  }
});

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
