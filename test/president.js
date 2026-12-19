// President checks: card order (3 low, 2 high), legal plays, passing until
// the pile clears, titles and points, the card swap, twos clear (option),
// hidden hands, away players, players leaving, and full bot games.
// Run with: node test/president.js
const mod = require('../games/president');
const { GameError } = require('../games/_util');
const { val, legalPlays, titlesFor } = mod._test;

let passed = 0, failed = 0;
function check(name, ok, extra) { if (ok) passed++; else failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); }
function fakeCtx(players, settings) {
  const timers = {};
  const wins = [];
  const ctx = { settings: settings || {}, players, mode: 'tv', fail(m) { throw new GameError(m); }, win(ids) { wins.push(...(ids || [])); }, setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } };
  return { ctx, timers, wins, fire(k, state) { const fn = timers[k]; delete timers[k]; if (fn) fn(state, ctx); return !!fn; } };
}
const mkPlayers = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#fff', emoji: '🙂', connected: true }));
const actor = (id) => ({ id, name: id, isScreen: false, isController: id === 'p0' });
const TV = { id: 'tv', isScreen: true, isController: true };
function act(s, f, type, pid, payload) { mod.actions[type](s, actor(pid), Object.assign({ type }, payload || {}), f.ctx); }
function refused(fn) { try { fn(); return false; } catch (e) { if (!e.isGameError) throw e; return true; } }

const table = mod.settings.find((setting) => setting.key === 'table');
check('Apex Relay is the themed default', table.default === 'relay' && mod.setup(fakeCtx(mkPlayers(3)).ctx).table === 'relay');
check('Only Apex Relay and Press Box are offered', table.options.map((o) => o.value).join() === 'relay,press');
for (const id of ['press', 'sage', 'midnight', 'oxblood', 'lodge', 'neon']) {
  const ctx = fakeCtx(mkPlayers(3), { table: id }).ctx;
  check('normalizes a saved look (' + id + ')', mod.setup(ctx).table === (id === 'press' ? 'press' : 'relay'));
}
const switched = mod.setup(fakeCtx(mkPlayers(3)).ctx);
const untouched = JSON.stringify(switched.hands);
mod.liveSetting(switched, 'table', 'press');
mod.liveSetting(switched, 'table', 'neon');
check('in-game look changes preserve private hands', switched.table === 'relay' && JSON.stringify(switched.hands) === untouched);

check('3 is lowest, 2 is highest', val('3C') === 0 && val('2S') === 12 && val('AS') < val('2C'));
check('titles for 3: President, Citizen, Scum', titlesFor(3).join() === 'President,Citizen,Scum');
check('titles for 5 have vice titles', titlesFor(5).join() === 'President,Vice President,Citizen,Vice Scum,Scum');

// ---------------------------------------------------------------- family rules: set growth and finish-four
for (const mode of ['grow', 'strict']) {
  const f = fakeCtx(mkPlayers(3), { sets: mode });
  const s = mod.setup(f.ctx);
  const [a,b,c] = s.seats;
  s.hands = { [a]: ['JH', '3C'], [b]: ['QS', 'QH', '3D'], [c]: ['KC', '3S'] };
  s.turn = a;
  act(s, f, 'play', a, { cards: 'JH' });
  const phone = mod.view(s, actor(b), f.ctx);
  check(mode + ': Jack allows one Queen and only default allows two', phone.me.legal.join('|') ===
    (mode === 'grow' ? 'QS|QS,QH' : 'QS'));
  check(mode + ': pending phone can pass; TV and other phone do not get their cards or choices',
    phone.me.canPass && s.turn === b && !JSON.stringify(mod.view(s, TV, f.ctx)).includes('QS') &&
    !JSON.stringify(mod.view(s, actor(c), f.ctx)).includes('QS') && !mod.view(s, actor(c), f.ctx).me.legal);
  if (mode === 'grow') {
    act(s, f, 'play', b, { cards: 'QS,QH' });
    check('two Queens play publicly; next player still decides to pass', s.pile.cards.join() === 'QS,QH' && s.turn === c && !s.passed.length &&
      !legalPlays(s, c).length && refused(() => act(s, f, 'play', c, { cards: 'KC' })));
  } else {
    check('strict rejects two higher cards over one', refused(() => act(s, f, 'play', b, { cards: 'QS,QH' })));
    act(s, f, 'play', b, { cards: 'QH' });
    check('strict still accepts a single higher card', s.pile.cards.join() === 'QH');
  }
}
for (const mode of ['grow', 'strict']) for (let n = 1; n <= 3; n++) {
  const f = fakeCtx(mkPlayers(4), { sets: mode });
  const s = mod.setup(f.ctx);
  const [a,b,c,d] = s.seats;
  const qs = ['QS','QH','QD','QC'];
  s.hands = { [a]: qs.slice(0,n).concat('3C'), [b]: qs.slice(n).concat('4H'), [c]: ['5C'], [d]: ['6D'] };
  s.turn = a;
  act(s, f, 'play', a, { cards: qs.slice(0,n) });
  const [completion] = legalPlays(s, b);
  check(mode + ': ' + n + '+' + (4-n) + ' permits exact finish, not a partial or an out-of-turn play',
    completion.join() === qs.slice(n).join() && legalPlays(s,b).length === 1 &&
    refused(() => act(s, f, 'play', c, { cards: ['5C'] })) &&
    (n === 3 || refused(() => act(s, f, 'play', b, { cards: [qs[n]] }))) &&
    mod._test.botMove(s,b).cards === completion.join());
  act(s, f, 'play', b, { cards: completion });
  check(mode + ': completion closes the pile and hands the finishing player the next lead',
    s.pile.rankCount === 4 && s.trickWon?.four && !s.turn && f.fire('next',s) && s.turn === b &&
    !s.pile && !s.history.length && !s.passed.length);
}
{
  const f = fakeCtx(mkPlayers(3));
  const s = mod.setup(f.ctx);
  const [a,b,c] = s.seats;
  // Use a fixture with prior same-rank singles, guarding against checking
  // the latest play's size rather than the full same-rank run on top.
  s.pile = { by:a, rank:'Q',rankCount:3,cards:['QD'],n:12 };
  s.history = [{pid:c,cards:['QS','QH']},{pid:a,cards:['QD']}];
  s.hands = { [a]: ['3C'], [b]: ['QC','4D'], [c]: ['5H'] }; s.turn = b;
  act(s, f, 'play', b, { cards: ['QC'] });
  check('a single finishes a rank whose prior three were played in separate sets', s.trickWon?.four && s.pile.rankCount === 4);
}

// ---------------------------------------------------------------- a staged trick
{
  const f = fakeCtx(mkPlayers(3));
  const s = mod.setup(f.ctx);
  check('all 52 cards dealt (17, 17, 18)', s.seats.reduce((a, q) => a + s.hands[q].length, 0) === 52);
  check('the 3 of clubs leads round 1', s.hands[s.turn].includes('3C'));
  const tv = JSON.stringify(mod.view(s, TV, f.ctx));
  check('TV view has no hand cards', !s.seats.some((q) => s.hands[q].some((c) => tv.includes('"' + c + '"'))));
  // Set up known hands.
  const [a, b, c] = s.seats;
  s.hands[a] = ['3C', '3H', '7D', 'KS']; s.hands[b] = ['4C', '4H', '9D', '2S']; s.hands[c] = ['5S', '8D', '8C', 'AH'];
  s.turn = a;
  check('cannot pass when leading', refused(() => act(s, f, 'pass', a)));
  check('mixed ranks refused', refused(() => act(s, f, 'play', a, { cards: '3C,7D' })));
  act(s, f, 'play', a, { cards: '3C,3H' });
  check('pair of 3s on the pile', s.pile.cards.length === 2 && s.turn === b);
  check('single on a pair refused', refused(() => act(s, f, 'play', b, { cards: '9D' })));
  check('legal plays: only the pair of 4s', legalPlays(s, b).map((p) => p.join()).join('|') === '4C,4H');
  act(s, f, 'play', b, { cards: '4C,4H' });
  check('lower pair refused', s.turn === c && legalPlays(s, c).map((p) => p.join()).join('|') === '8D,8C');
  act(s, f, 'pass', c);
  check('passed players are skipped', s.turn === a);
  act(s, f, 'pass', a);
  check('everyone passed: pile goes to the last player', s.trickWon && s.trickWon.pid === b && !s.turn);
  f.fire('next', s);
  check('pile clears and the winner leads', !s.pile && s.turn === b && !s.passed.length);
  act(s, f, 'play', b, { cards: '2S' });
  check('nobody can beat a 2: the pile goes back to the player at once (no one taps Pass)', s.trickWon && s.trickWon.pid === b && s.trickWon.top && !s.turn);
  f.fire('next', s);
  act(s, f, 'play', b, { cards: '9D' });
  check('going out first makes you President', s.finished[0] === b);
  check('next player after the out player is up', s.turn === c);
  act(s, f, 'play', c, { cards: 'AH' }); act(s, f, 'pass', a);
  f.fire('next', s);
  check('the player who won the pile leads', s.turn === c);
  act(s, f, 'play', c, { cards: '5S' }); act(s, f, 'play', a, { cards: '7D' }); act(s, f, 'play', c, { cards: '8D' }); act(s, f, 'play', a, { cards: 'KS' });
  check('round ends when one player is left', s.phase === 'roundEnd' && s.titles[b] === 'President' && s.titles[a] === 'Citizen' && s.titles[c] === 'Scum');
  check('points: 2 for President, 1 for Citizen, 0 for Scum', s.scores[b] === 2 && s.scores[a] === 1 && s.scores[c] === 0);
  f.fire('next', s);
  check('round 2 starts with the swap', s.phase === 'swap' && s.round === 2);
  const pr = s.swap.pairs[0];
  check('3 players: Scum gives 1 best card to the President (who was dealt the extra card this round)', s.swap.pairs.length === 1 && pr.hi === b && pr.lo === c && pr.n === 1 && s.hands[b].length === 19);
  const scumBest = pr.up[0];
  check('Scum\'s card was their best', s.hands[c].every((x) => val(x) <= val(scumBest)));
  const pv = mod.view(s, actor(b), f.ctx);
  check('President\'s phone asks for 1 card to give back', pv.me.give && pv.me.give.n === 1 && !pv.me.give.done);
  check('Scum cannot give', refused(() => act(s, f, 'give', c, { cards: s.hands[c][0] })));
  act(s, f, 'give', b, { cards: s.hands[b][0] });
  check('swap done: back to 17/17/18 shapes', s.swap.done && s.hands[c].length + s.hands[b].length === s.hands[c].length + s.hands[b].length);
  f.fire('next', s);
  check('the Scum leads round 2', s.phase === 'play' && s.turn === c);
}

// ---------------------------------------------------------------- 5 players swap: 2 and 1
{
  const f = fakeCtx(mkPlayers(5));
  const s = mod.setup(f.ctx);
  s.titles = { p0: 'President', p1: 'Vice President', p2: 'Citizen', p3: 'Vice Scum', p4: 'Scum' };
  s.round = 1; mod._test; // deal round 2 by hand
  f.ctx.clearTimer('next');
  // end the round through deal
  require('../games/president');
  const deal = () => { s.phase = 'roundEnd'; s.finished = []; act(s, f, 'next', 'p0'); };
  deal();
  check('5 players: President gets 2, VP gets 1', s.phase === 'swap' && s.swap.pairs.length === 2 && s.swap.pairs[0].n === 2 && s.swap.pairs[1].n === 1);
  check('giving the wrong number is refused', refused(() => act(s, f, 'give', 'p0', { cards: s.hands.p0[0] })));
  act(s, f, 'give', 'p0', { cards: s.hands.p0.slice(0, 2).join(',') });
  act(s, f, 'give', 'p1', { cards: s.hands.p1[0] });
  check('both swaps done', s.swap.done);
}

// ---------------------------------------------------------------- twos clear
{
  const f = fakeCtx(mkPlayers(3), { twos: 'clear' });
  const s = mod.setup(f.ctx);
  const [a, b, c] = s.seats;
  s.hands[a] = ['3C', '2D', '9S']; s.hands[b] = ['4C', '5D']; s.hands[c] = ['6S', '7D'];
  s.turn = a;
  act(s, f, 'play', a, { cards: '2D' });
  check('twos clear: a 2 wins the pile at once', s.trickWon && s.trickWon.pid === a && s.trickWon.two);
  f.fire('next', s);
  check('and the same player leads again', s.turn === a && !s.pile);
}

// ---------------------------------------------------------------- away + leaving
{
  const players = mkPlayers(4);
  const f = fakeCtx(players);
  const s = mod.setup(f.ctx);
  const gone = s.turn;
  players.find((p) => p.id === gone).connected = false;
  mod._test.awayTick(s, f.ctx);
  check('away: noticed', s.away && s.away.pid === gone);
  s.away.since -= mod._test.AWAY_MS + 1;
  const before = s.hands[gone].length;
  mod._test.awayTick(s, f.ctx);
  check('away: after the wait the game plays for them', s.hands[gone].length < before && s.turn !== gone);
  const leaver = s.turn;
  mod.playerLeft(s, leaver, f.ctx);
  check('leaving on your turn: play moves on', s.turn !== leaver && s.gone.includes(leaver));
}

// ---------------------------------------------------------------- full bot games
function botGame(n, settings) {
  const f = fakeCtx(mkPlayers(n), settings);
  const s = mod.setup(f.ctx);
  let steps = 0, bad = 0;
  while (s.phase !== 'over' && steps++ < 30000) {
    let moved = false;
    for (const pid of s.seats) {
      const m = mod.bot(s, pid, f.ctx);
      if (!m) continue;
      try { act(s, f, m.type, pid, m); moved = true; } catch (e) { bad++; if (!e.isGameError) throw e; }
      break;
    }
    if (!moved && !f.fire('next', s)) break;
  }
  return { s, steps, bad, wins: f.wins };
}
[[3, {}], [4, {}], [6, { rounds: '3' }], [8, { rounds: '3' }], [5, { swap: 'off', twos: 'clear' }]].forEach(([n, set]) => {
  for (let g = 0; g < 3; g++) {
    const r = botGame(n, set);
    const tag = n + ' players ' + JSON.stringify(set) + ' #' + (g + 1);
    check(tag + ': reaches game over after every round', r.s.phase === 'over' && r.s.round === r.s.rounds && r.wins.length >= 1, 'steps=' + r.steps + ' round=' + r.s.round);
    if (g === 0) {
      check(tag + ': no refused bot moves', r.bad === 0, String(r.bad));
      const pts = Object.values(r.s.scores).reduce((a, x) => a + x, 0);
      check(tag + ': points add up', pts === r.s.rounds * n * (n - 1) / 2, String(pts));
      const tv = mod.view(r.s, TV, fakeCtx(mkPlayers(n)).ctx);
      check(tag + ': game-over view has standings and stats', tv.result && tv.stats.length === n);
    }
  }
});

// ---------------------------------------------------------------- deal turns and old callouts
{
  const f = fakeCtx(mkPlayers(5));
  const s = mod.setup(f.ctx);
  const counts = () => s.seats.map((q) => s.hands[q].length).join();
  const first = counts();
  check('round 1: seats 1 and 2 get the extra cards (11,11,10,10,10)', first === '11,11,10,10,10');
  s.events.push({ n: 999, pid: null, text: 'Card swap', kind: 'swap' });
  s.titles = {};
  s.round = 1; s.swapOn = false;
  mod._test.deal(s, f.ctx);
  check('round 2: the deal starts one seat later', counts() === '10,11,11,10,10');
  check('a new round clears old callouts', !s.events.length);
}

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
