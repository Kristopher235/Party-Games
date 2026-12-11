// Rematch checks (module level, no server): setup(ctx, prev) keeps the
// finished game's teams for the team games, and a fresh setup still works
// for a game with no teams. Run with: node test/rematch.js
const codenames = require('../games/codenames');
const justone = require('../games/justone');
const taboo = require('../games/taboo');
const quiplash = require('../games/quiplash');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}
function ctxFor(mod, players, settings) {
  const s = {};
  mod.settings.forEach((x) => { s[x.key] = x.default; });
  Object.assign(s, settings || {});
  return {
    mode: 'tv', settings: s, players,
    fail(m) { throw new GameError(m); }, win() {},
    setTimer() {}, clearTimer() {}
  };
}
const PLAYERS = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'].map((name, i) => ({
  id: 'p' + i, name, color: '#fff', emoji: '😀', connected: true
}));
const asSet = (arr) => JSON.stringify(arr.slice().sort());

// ---------------------------------------------------------------- Codenames
(function () {
  const ctx = ctxFor(codenames, PLAYERS, {});
  const first = codenames.setup(ctx);
  check('codenames fresh setup starts at team-picking', first.phase === 'teams', first.phase);
  // Pick teams by hand: Ann+Ben+Cat red (Ann spymaster), Dan+Eve+Fay blue (Dan spymaster).
  const host = { id: 'p0', name: 'Ann', isController: true };
  const act = (pid, type, msg) => codenames.actions[type](first, { id: pid, name: PLAYERS.find((p) => p.id === pid).name, isController: pid === 'p0' }, msg || {}, ctx);
  act('p0', 'setTeam', { team: 'red' }); act('p1', 'setTeam', { team: 'red' }); act('p2', 'setTeam', { team: 'red' });
  act('p3', 'setTeam', { team: 'blue' }); act('p4', 'setTeam', { team: 'blue' }); act('p5', 'setTeam', { team: 'blue' });
  act('p0', 'setRole', { role: 'spymaster' }); act('p3', 'setRole', { role: 'spymaster' });
  act('p0', 'begin');
  check('codenames begins in the clue phase', first.phase === 'clue', first.phase);
  first.phase = 'over'; first.winner = 'red'; // pretend the game finished
  const again = codenames.setup(ctx, first);
  const teamOf = (pid) => again.seats[pid].team;
  check('codenames rematch keeps the teams', teamOf('p0') === 'red' && teamOf('p1') === 'red' && teamOf('p2') === 'red' && teamOf('p3') === 'blue' && teamOf('p4') === 'blue' && teamOf('p5') === 'blue');
  const spies = (t) => Object.keys(again.seats).filter((pid) => again.seats[pid].team === t && again.seats[pid].role === 'spymaster');
  check('codenames rematch passes the Spymaster job to a teammate', spies('red').length === 1 && spies('blue').length === 1 && spies('red')[0] !== 'p0' && spies('blue')[0] !== 'p3', JSON.stringify(again.seats));
  check('codenames rematch skips team-picking', again.phase === 'clue', again.phase);
  check('codenames rematch deals a fresh board', again.board.length === first.board.length && again.board.every((c) => !c.revealed));
  // A team that ends up short with nobody left to fill it falls back to team-picking.
  const few = PLAYERS.slice(0, 3);
  const short = { seats: { p0: { team: 'red', role: 'spymaster' }, p1: { team: 'blue', role: 'spymaster' } } };
  const fallback = codenames.setup(ctxFor(codenames, few, {}), short);
  check('codenames rematch with a broken team falls back to team-picking', fallback.phase === 'teams', fallback.phase);
  // A newcomer joins the smaller team instead of breaking the rematch.
  const more = PLAYERS.concat([{ id: 'p6', name: 'Gus', color: '#fff', emoji: '😀', connected: true }]);
  const withNew = codenames.setup(ctxFor(codenames, more, {}), first);
  check('codenames rematch seats a newcomer', !!withNew.seats.p6 && withNew.phase === 'clue', JSON.stringify(withNew.seats.p6));
})();

// ---------------------------------------------------------------- Just One (teams mode)
(function () {
  const ctx = ctxFor(justone, PLAYERS, { mode: 'teams-same', rounds: 7 });
  const first = justone.setup(ctx);
  check('justone teams setup splits into two teams of 3', first.teams && first.teams.length === 2 && first.teams[0].ids.length === 3 && first.teams[1].ids.length === 3, JSON.stringify(first.teams && first.teams.map((t) => t.ids)));
  first.phase = 'over'; // pretend the game finished
  const again = justone.setup(ctx, first);
  check('justone rematch keeps the teams', asSet(again.teams[0].ids) === asSet(first.teams[0].ids) && asSet(again.teams[1].ids) === asSet(first.teams[1].ids), JSON.stringify(again.teams.map((t) => t.ids)));
  check('justone rematch resets the scores and starts round 1', again.phase === 'clue' && again.round === 1 && again.teams.every((t) => t.score === 0));
  // Coop mode has no teams: rematch is just a fresh game.
  const coop = justone.setup(ctxFor(justone, PLAYERS, { mode: 'coop', rounds: 7 }), Object.assign({}, first, { phase: 'over' }));
  check('justone coop rematch starts a fresh game', coop.phase === 'clue' && coop.teams === null);
})();

// ---------------------------------------------------------------- Taboo (via setup only)
(function () {
  const ctx = ctxFor(taboo, PLAYERS, { turnsPerTeam: 2, turnTime: 60, category: 'all' });
  const first = taboo.setup(ctx);
  first.phase = 'over';
  const again = taboo.setup(ctx, first);
  check('taboo rematch keeps the teams', asSet(again.members.A) === asSet(first.members.A) && asSet(again.members.B) === asSet(first.members.B));
  check('taboo rematch resets the scores and waits for the first describer', again.phase === 'ready' && again.scores.A === 0 && again.scores.B === 0);
})();

// ---------------------------------------------------------------- No-team game: prev is ignored, no crash
(function () {
  const ctx = ctxFor(quiplash, PLAYERS.slice(0, 4), {});
  const first = quiplash.setup(ctx);
  first.phase = 'over';
  const again = quiplash.setup(ctx, first);
  check('quiplash rematch starts a fresh game', again.phase === 'answer' && again.round === 1);
})();

console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
process.exit(failed ? 1 : 0);
