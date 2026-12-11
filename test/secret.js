// Secret Dictator simulation test. Run with: node test/secret.js
// Starts the server on a spare port, then plays full games with fake phones making random legal moves.
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3600 + Math.floor(Math.random() * 300);
const URL = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let passed = 0, failed = 0;
const failures = new Set();
function check(name, ok, extra) {
  if (ok) { passed++; return true; }
  failed++;
  if (!failures.has(name)) console.log('FAIL ' + name + (extra ? '  ' + extra : ''));
  failures.add(name);
  return false;
}
const ROLE_COUNTS = { 5: [3, 1], 6: [4, 1], 7: [4, 2], 8: [5, 2], 9: [5, 3], 10: [6, 3] };

function client(name) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.name = name; s.view = null; s.room = null; s.you = null; s.errors = [];
  s.on('room:joined', (d) => { s.you = d.you; s.code = d.code; });
  s.on('room:state', (r) => { s.room = r; });
  s.on('game:view', ({ gameId, view }) => { if (gameId === 'secret') { s.view = view; if (s.onView) s.onView(view); } });
  s.on('game:error', ({ message }) => s.errors.push(message));
  s.on('room:error', ({ message }) => s.errors.push(message));
  return s;
}
const connected = (...cs) => Promise.all(cs.map((c) => new Promise((r) => (c.connected ? r() : c.once('connect', r)))));
const act = (s, type, payload) => s.emit('game:action', Object.assign({ type }, payload || {}));

// Every TV view: no secrets before the game ends, and the 17 cards are all accounted for.
const features = new Set();
function checkTv(v, total) {
  features.add('phase:' + v.phase);
  if (v.power) features.add('power:' + v.power.type);
  if (v.pause && v.pause.chaos) features.add('chaos');
  if (v.pause && v.pause.kind === 'veto') features.add('veto accepted');
  if (v.drawCount === total - v.lib - v.fas - v.inHand && v.discardCount === 0 && v.lib + v.fas > 2) features.add('reshuffle');
  if (v.phase === 'over') {
    check('TV sees every role at game end', v.seats.every((s) => !!s.role));
    return;
  }
  check('TV view has no "me"', v.me === null);
  check('TV never sees roles before the end', v.seats.every((s) => s.role === undefined));
  check('TV never sees parties before the end (revealDead off)', v.seats.every((s) => s.party === undefined), JSON.stringify(v.seats.map((s) => s.party)));
  const json = JSON.stringify(Object.assign({}, v, { theme: null }));
  check('TV view has no hands or peeks', !/"(hand|peek|presHand|chanHand|result|intel|roles|deck)":/.test(json));
  const sum = v.drawCount + v.discardCount + v.inHand + v.lib + v.fas;
  check('deck conservation (' + total + ' cards)', sum === total, 'sum=' + sum + ' phase=' + v.phase);
  check('total cards reported', v.totalCards === total);
  check('draw pile never below 3 at a nomination', v.phase !== 'nominate' || v.drawCount >= 3, 'draw=' + v.drawCount);
}

// A player's view only shows what that player may know.
function checkPlayer(p, v, truth, knowsRule) {
  if (!v.me) return;
  if (v.phase !== 'over') {
    check('player never sees roles in seats before the end', v.seats.every((s) => s.role === undefined));
    const role = v.me.role;
    const expected = Object.keys(truth).filter((pid) => pid !== v.me.id && truth[pid] !== 'liberal');
    const got = v.me.knows.map((k) => k.id).sort();
    // Night phase on: nobody learns their team before the night starts.
    if (v.nightOn && v.phase === 'roles') { check('nobody knows their team before the night', got.length === 0); return; }
    if (v.phase === 'night') check('only Fascists (and a knowing Leader) open their eyes', v.me.opensEyes === (role === 'fascist' || (role === 'dictator' && knowsRule)));
    if (role === 'liberal') check('liberals know nobody', got.length === 0);
    if (role === 'fascist') check('fascists know all fascists and the Dictator', JSON.stringify(got) === JSON.stringify(expected.sort()));
    if (role === 'dictator') {
      if (knowsRule) check('Dictator knows the fascists when the rule says so', JSON.stringify(got) === JSON.stringify(expected.sort()));
      else check('Dictator knows nobody when the rule says so', got.length === 0);
    }
    v.me.knows.forEach((k) => check('known roles are correct', truth[k.id] === k.role));
    if (v.me.hand) {
      if (v.phase === 'legPres') check('President holds 3 cards', v.me.hand.length === 3 && v.me.isPres);
      if (v.phase === 'legChan') check('Chancellor holds 2 cards', v.me.hand.length === 2 && v.me.isChan);
      if (v.phase === 'veto') check('veto hand only for the government', v.me.isPres || v.me.isChan);
    }
    if (v.me.peek) check('only the President peeks', v.me.isPres && v.phase === 'power' && v.me.peek.length === 3);
    if (v.me.result) check('only the President sees the investigation', v.me.isPres);
  }
}

// Plays one game. opts: { n, settings, kick: 'president'|'dictator', forceSkip }
async function playGame(opts) {
  const n = opts.n;
  const tv = client('tv');
  const phones = Array.from({ length: n }, (_, i) => client('P' + (i + 1)));
  await connected(tv, ...phones);
  tv.emit('room:create', { role: 'screen', gameId: 'secret' });
  await wait(150);
  const code = tv.code;
  for (const p of phones) { p.emit('room:join', { code, name: p.name }); await wait(15); }
  await wait(150);
  if (opts.settings) { tv.emit('room:settings', { values: opts.settings }); await wait(80); }
  const libCards = (opts.settings && opts.settings.liberalCards) || 6;
  const fasCards = (opts.settings && opts.settings.fascistCards) || 11;
  const total = libCards + fasCards;

  tv.emit('room:start');
  await wait(250);
  check('game starts and every phone gets a role (n=' + n + ')', phones.every((p) => p.view && p.view.me && p.view.me.role));
  const truth = {};
  phones.forEach((p) => { truth[p.you.id] = p.view.me.role; });
  const counts = { liberal: 0, fascist: 0, dictator: 0 };
  Object.values(truth).forEach((r) => { counts[r]++; });
  check('role counts for ' + n + ' players', counts.liberal === ROLE_COUNTS[n][0] && counts.fascist === ROLE_COUNTS[n][1] && counts.dictator === 1, JSON.stringify(counts));
  const ds = opts.settings && opts.settings.dictatorKnows;
  const knowsRule = ds === 'always' ? true : ds === 'never' ? false : n <= 6;
  check('roles phase first', tv.view.phase === 'roles');

  tv.onView = (v) => checkTv(v, total);
  phones.forEach((p) => { p.onView = (v) => checkPlayer(p, v, truth, knowsRule); });

  let kickedId = null;
  let guard = 0, kicked = false, skipped = false, rounds = 0;
  const live = () => phones.filter((p) => p.connected && p.view);
  let lastStep = -1, stuck = 0;
  while (guard++ < 4000) {
    await wait(12);
    const v = tv.view;
    if (!v) continue;
    if (v.phase === 'over') break;
    if (v.step === lastStep) { if (++stuck > 200) { check('game never gets stuck', false, 'phase=' + v.phase); break; } } else { stuck = 0; lastStep = v.step; }
    if (v.phase === 'nominate') rounds++;

    // Optional: TV force-skips one step to prove it works.
    if (opts.forceSkip && !skipped && v.phase === 'vote' && rounds > 2) {
      skipped = true;
      act(tv, 'forceSkip');
      await wait(60);
      check('force skip resolves a stuck vote', tv.view.phase !== 'vote');
      continue;
    }
    // Optional: skip a President who is stuck on the policy pick. No card may be played for them.
    if (opts.skipPolicy && !skipped && v.phase === 'legPres' && v.tracker < 2) {
      skipped = true;
      const before = { lib: v.lib, fas: v.fas, tracker: v.tracker, pres: v.president };
      act(tv, 'forceSkip');
      await wait(80);
      const a = tv.view;
      check('skipping a stuck President plays no card', a.lib === before.lib && a.fas === before.fas, JSON.stringify(before) + ' -> lib ' + a.lib + ' fas ' + a.fas);
      check('skipping a stuck President counts as a failed government', a.tracker === before.tracker + 1 && a.phase === 'nominate' && a.president !== before.pres, 'phase ' + a.phase + ' tracker ' + a.tracker);
      continue;
    }
    // Optional: remove a player mid-game (counts as executed).
    if (opts.kick && !kicked && v.phase === 'nominate' && v.fas + v.lib >= 1) {
      let target = null;
      if (opts.kick === 'dictator') target = phones.find((p) => truth[p.you.id] === 'dictator' && p.view.me.alive);
      if (opts.kick === 'president') target = phones.find((p) => p.you.id === v.president && truth[p.you.id] !== 'dictator');
      if (target) {
        kicked = true;
        kickedId = target.you.id;
        const before = v.president;
        tv.emit('room:kick', { playerId: target.you.id });
        await wait(120);
        const after = tv.view;
        if (opts.kick === 'dictator') {
          check('Dictator leaving = Liberals win', after.phase === 'over' && after.winner === 'liberal' && after.winHow === 'left');
          break;
        }
        check('a leaving President passes the presidency on', after.president !== before && after.phase === 'nominate');
        check('the leaver is shown as out', after.seats.find((s) => s.id === target.you.id).alive === false);
        continue;
      }
    }

    if (v.phase === 'pause') { act(tv, 'advance'); await wait(15); continue; }
    if (v.phase === 'night') { features.add('phase:night'); act(tv, 'wake'); await wait(15); continue; }
    for (const p of live()) {
      const pv = p.view;
      const me = pv.me;
      if (!me || pv.step !== v.step) continue;
      if (pv.phase === 'roles' && !me.ready) act(p, 'ready');
      else if (pv.phase === 'nominate' && me.isPres) {
        check('eligible list excludes the President and term-limited', !pv.eligible.includes(me.id) && !pv.eligible.includes(pv.lastChan));
        act(p, 'nominate', { target: pick(pv.eligible) });
      } else if (pv.phase === 'discuss' && me.isPres) act(p, 'startVote');
      else if (pv.phase === 'vote' && me.alive && me.vote === null) act(p, 'vote', { ja: Math.random() < (opts.jaRate || 0.72) });
      else if (pv.phase === 'legPres' && me.isPres && me.hand) {
        // Mostly play for your party: discard the other side's card.
        const want = me.party;
        let i = me.hand.findIndex((c) => c !== want);
        if (i < 0 || Math.random() < 0.25) i = Math.floor(Math.random() * 3);
        act(p, 'discard', { index: i });
      } else if (pv.phase === 'legChan' && me.isChan && me.hand) {
        if (me.canVeto && Math.random() < 0.5) act(p, 'proposeVeto');
        else {
          let i = me.hand.findIndex((c) => c === me.party);
          if (i < 0 || Math.random() < 0.2) i = Math.floor(Math.random() * 2);
          act(p, 'enact', { index: i });
        }
      } else if (pv.phase === 'veto' && me.isPres) act(p, 'vetoReply', { accept: Math.random() < 0.65 });
      else if (pv.phase === 'power' && me.isPres && pv.power) {
        const t = pv.power.type;
        if (t === 'peek') { check('peek shows 3 cards', me.peek && me.peek.length === 3); act(p, 'powerDone'); }
        else if (t === 'investigate') {
          if (me.result) {
            check('investigation result matches the real party', me.result.party === (truth[me.result.target] === 'liberal' ? 'liberal' : 'fascist'));
            act(p, 'powerDone');
          } else act(p, 'investigate', { target: pick(pv.powerTargets) });
        } else if (t === 'special') {
          act(p, 'special', { target: pick(pv.powerTargets) });
        } else if (t === 'execute') {
          // Liberals hunt: sometimes aim at a known or random target.
          const known = me.knows.filter((k) => k.role !== 'dictator').map((k) => k.id);
          const targets = pv.powerTargets.filter((x) => !(me.party === 'fascist' && (known.includes(x) || truth[x] === 'dictator')));
          act(p, 'execute', { target: pick(targets.length ? targets : pv.powerTargets) });
        }
      }
    }
  }
  const end = tv.view;
  check('game reaches the end (n=' + n + ')', end && end.phase === 'over', end && end.phase);
  if (end && end.phase === 'over') {
    check('winner is set', end.winner === 'liberal' || end.winner === 'fascist');
    phones.filter((p) => p.you.id !== kickedId).forEach((p) => check('phones see all roles at the end', p.view.seats.every((s) => !!s.role)));
    if (end.winHow === 'policies') check('policy win matches the tracks', (end.winner === 'liberal' && end.lib >= 5) || (end.winner === 'fascist' && end.fas >= 6));
  }
  const errs = phones.flatMap((p) => p.errors).filter((e) => !/Veto|already refused/.test(e));
  check('no illegal-move errors from legal play', errs.length === 0, errs.slice(0, 3).join(' | '));
  [tv, ...phones].forEach((c) => c.close());
  return end ? { winner: end.winner, how: end.winHow } : null;
}

// ---------------------------------------------------------------- bot-only games (in process, fast)
// Plays whole games where every seat is the module's own bot(). Timers (pauses, discussion) fire
// whenever no bot has a move, like the real server would after a few seconds.
const mod = require('../games/secret.js');
const defaults = () => Object.fromEntries(mod.settings.map((s) => [s.key, s.default]));
function botOnlyGame(n, settings) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'Bot ' + (i + 1), color: '#888', connected: true }));
  const timers = {};
  const ctx = {
    mode: 'tv', settings: Object.assign(defaults(), settings || {}), players, meta: mod.meta,
    fail(m) { const e = new Error(m); e.isGameError = true; throw e; },
    win() {}, setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; }
  };
  const state = mod.setup(ctx);
  const total = state.totalCards;
  const seen = new Set();
  const errors = [];
  const tvViewer = { id: 'tv', isScreen: true, isController: true };
  let moves = 0;
  for (let guard = 0; guard < 6000 && state.phase !== 'over'; guard++) {
    seen.add('phase:' + state.phase);
    if (state.power) seen.add('power:' + state.power.type);
    if (state.pause && state.pause.chaos) seen.add('chaos');
    if (state.pause && state.pause.kind === 'veto') seen.add('veto accepted');
    const tv = mod.view(state, tvViewer, ctx);
    const sum = tv.drawCount + tv.discardCount + tv.inHand + tv.lib + tv.fas;
    if (sum !== total) errors.push('deck conservation broke: ' + sum + '/' + total + ' in ' + state.phase);
    if (tv.seats.some((s) => s.role !== undefined)) errors.push('TV saw a role mid-game');
    let moved = false;
    for (const p of players.slice().sort(() => Math.random() - 0.5)) {
      const msg = mod.bot(state, p.id, Object.assign({}, ctx, { actor: Object.assign({ isController: p.id === 'b0' }, p) }));
      if (!msg) continue;
      if (!msg.type || !mod.actions[msg.type]) { errors.push('bot sent an unknown move: ' + JSON.stringify(msg)); break; }
      const before = JSON.stringify(state), phase = state.phase;
      try { mod.actions[msg.type](state, { id: p.id, name: p.name, isScreen: false, isController: p.id === 'b0' }, msg, ctx); }
      catch (e) { if (!e.isGameError) throw e; errors.push(msg.type + ' refused: ' + e.message); }
      // A move that changes nothing would make the bot repeat it forever on the real server.
      if (JSON.stringify(state) === before) errors.push('bot move did nothing: ' + msg.type + ' in ' + phase);
      moves++;
      moved = true;
      break;
    }
    if (errors.length) break;
    if (!moved) {
      const k = Object.keys(timers)[0];
      if (!k) { errors.push('stuck in ' + state.phase + ' with no bot move and no timer'); break; }
      const fn = timers[k];
      delete timers[k];
      fn(state, ctx);
    }
  }
  if (state.phase !== 'over') errors.push('never ended (phase ' + state.phase + ')');
  return { state, seen, errors, moves };
}
function runBotGames() {
  const plan = [];
  for (let n = 5; n <= 10; n++) for (let k = 0; k < 14; k++) plan.push({ n });
  plan.push({ n: 6, settings: { discussTimer: 60 } }, { n: 7, settings: { powers: 'more', dictatorKnows: 'always' } },
    { n: 9, settings: { powers: 'none' } }, { n: 10, settings: { powers: 'fewer', fascistCards: 12 } },
    { n: 5, settings: { dictatorKnows: 'never', liberalCards: 8, fascistCards: 9 } }, { n: 8, settings: { dictatorZone: 2, veto: false } },
    { n: 6, settings: { theme: 'mob', revealDead: true } }, { n: 7, settings: { nightTimer: 0 } }, { n: 5, settings: { night: 'off' } }, { n: 7, settings: { theme: 'pirates', showVotes: false } }, { n: 6, settings: { theme: 'krampus' } }, { n: 10, settings: { theme: 'zombie' } }, { n: 8, settings: { theme: 'vampire' } }, { n: 5, settings: { theme: 'alien' } }, { n: 9, settings: { theme: 'vikings' } }, { n: 7, settings: { theme: 'west' } }, { n: 6, settings: { theme: 'dragon' } }, { n: 8, settings: { theme: 'heroes' } }, { n: 5, settings: { theme: 'pets' } }, { n: 9, settings: { theme: 'ninja' } }, { n: 7, settings: { theme: 'egypt' } }, { n: 10, settings: { theme: 'rome' } }, { n: 6, settings: { theme: 'witch' } }, { n: 6, settings: { theme: 'robots' } });
  const seen = new Set();
  const wins = {};
  let ended = 0, worst = 0;
  plan.forEach((o) => {
    const r = botOnlyGame(o.n, o.settings);
    r.seen.forEach((f) => seen.add(f));
    if (check('bot-only game plays legal moves to the end (n=' + o.n + ')', !r.errors.length, r.errors.slice(0, 2).join(' | '))) ended++;
    if (r.state.phase === 'over') { const key = r.state.winner + '/' + r.state.winHow; wins[key] = (wins[key] || 0) + 1; }
    worst = Math.max(worst, r.moves);
  });
  console.log('Bot-only games: ' + ended + '/' + plan.length + ' ended cleanly, longest ' + worst + ' moves. Wins: ' + JSON.stringify(wins));
  ['phase:night', 'phase:nominate', 'phase:discuss', 'phase:vote', 'phase:legPres', 'phase:legChan', 'phase:veto', 'veto accepted', 'chaos',
    'power:investigate', 'power:peek', 'power:special', 'power:execute']
    .forEach((f) => check('bot-only games reach ' + f, seen.has(f)));
  check('bot-only: Liberals win sometimes', Object.keys(wins).some((k) => k.startsWith('liberal/')));
  check('bot-only: Fascists win sometimes', Object.keys(wins).some((k) => k.startsWith('fascist/')));
  check('bot-only: a policy win happens', Object.keys(wins).some((k) => k.endsWith('/policies')));
}

// One real test room on the server: 7 bots, the server's own bot loop, the TV only skips pauses.
async function liveBotGame() {
  const tv = client('tv');
  await connected(tv);
  tv.emit('room:create', { role: 'screen', gameId: 'secret', test: true });
  await wait(150);
  tv.emit('room:addBots', { count: 7 });
  await wait(100);
  check('test room gets 7 bots', tv.room && tv.room.players.length === 7 && tv.room.players.every((p) => p.bot));
  tv.emit('room:start');
  tv.emit('room:testSpeed', { ms: 1 });
  const phases = new Set();
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    await wait(60);
    const v = tv.view;
    if (!v) continue;
    phases.add(v.phase);
    if (v.phase === 'over') break;
    if (v.phase === 'pause') act(tv, 'advance');
  }
  const v = tv.view;
  check('live test room: bots play a 7-player game to the end', v && v.phase === 'over', v && v.phase);
  check('live test room: bots vote and legislate', ['roles', 'nominate', 'vote', 'legPres', 'legChan'].every((p) => phases.has(p)), [...phases].join(','));
  console.log('Live bot game: ' + (v && v.phase === 'over' ? v.winner + '/' + v.winHow : 'unfinished') + ' in ' + Math.round((Date.now() - t0) / 1000) + 's');
  tv.close();
}

// The official tables, per player count: roles, who knows whom, and the Fascist track powers.
function rulesTable() {
  const POWERS = {
    5: [null, null, 'peek', 'execute', 'execute'], 6: [null, null, 'peek', 'execute', 'execute'],
    7: [null, 'investigate', 'special', 'execute', 'execute'], 8: [null, 'investigate', 'special', 'execute', 'execute'],
    9: ['investigate', 'investigate', 'special', 'execute', 'execute'], 10: ['investigate', 'investigate', 'special', 'execute', 'execute']
  };
  for (let n = 5; n <= 10; n++) {
    const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, color: '#888', connected: true }));
    const ctx = { mode: 'tv', settings: Object.assign(defaults(), { night: 'off' }), players, meta: mod.meta, fail(m) { throw new Error(m); }, win() {}, setTimer() {}, clearTimer() {} };
    const st = mod.setup(ctx);
    const roles = Object.values(st.roles);
    const count = (r) => roles.filter((x) => x === r).length;
    check('rules ' + n + 'p: ' + ROLE_COUNTS[n][0] + ' Liberals, ' + ROLE_COUNTS[n][1] + ' Fascists, 1 Hitler',
      count('liberal') === ROLE_COUNTS[n][0] && count('fascist') === ROLE_COUNTS[n][1] && count('dictator') === 1);
    check('rules ' + n + 'p: power track', JSON.stringify(st.track) === JSON.stringify(POWERS[n]), JSON.stringify(st.track));
    check('rules ' + n + 'p: deck is 6 Liberal + 11 Fascist', st.deck.length === 17 && st.deck.filter((c) => c === 'liberal').length === 6);
    const tv = mod.view(st, { id: 'tv', isScreen: true, isController: true }, ctx);
    check('rules ' + n + 'p: TV board shows the right powers', JSON.stringify(tv.track) === JSON.stringify(POWERS[n]) && tv.me === null);
    const fasIds = players.filter((p) => st.roles[p.id] !== 'liberal').map((p) => p.id);
    players.forEach((p) => {
      const me = mod.view(st, { id: p.id, isScreen: false }, ctx).me;
      const known = me.knows.map((k) => k.id).sort();
      const others = fasIds.filter((x) => x !== p.id).sort();
      if (me.role === 'liberal') check('rules ' + n + 'p: Liberals know nobody', !known.length);
      if (me.role === 'fascist') check('rules ' + n + 'p: Fascists know each other and Hitler', JSON.stringify(known) === JSON.stringify(others));
      if (me.role === 'dictator') check('rules ' + n + 'p: Hitler ' + (n <= 6 ? 'knows' : 'does not know') + ' the Fascists',
        n <= 6 ? JSON.stringify(known) === JSON.stringify(others) : !known.length);
    });
    // Night on: no one knows anyone until the night starts.
    const ctx2 = Object.assign({}, ctx, { settings: Object.assign(defaults(), { night: 'on' }) });
    const st2 = mod.setup(ctx2);
    check('rules ' + n + 'p: with the night on, teams stay hidden while roles are dealt',
      players.every((p) => !mod.view(st2, { id: p.id }, ctx2).me.knows.length));
    players.forEach((p) => mod.actions.ready(st2, { id: p.id }, {}, ctx2));
    check('rules ' + n + 'p: everyone ready -> night', st2.phase === 'night');
    players.forEach((p) => {
      const me = mod.view(st2, { id: p.id }, ctx2).me;
      const shouldSee = me.role === 'fascist' || (me.role === 'dictator' && n <= 6);
      check('rules ' + n + 'p: at night only the right players see their team', me.opensEyes === shouldSee && (me.knows.length > 0) === shouldSee);
    });
    mod.actions.wake(st2, { id: 'p0', isController: false }, {}, ctx2);
    check('rules ' + n + 'p: a non-host can not end the night', st2.phase === 'night');
    mod.actions.wake(st2, { id: 'tv', isController: true }, {}, ctx2);
    check('rules ' + n + 'p: the TV wakes everyone and round 1 starts', st2.phase === 'nominate');
  }
  // Phones-only rooms default to no night.
  const ctx3 = { mode: 'phones', settings: defaults(), players: Array.from({ length: 5 }, (_, i) => ({ id: 'q' + i, name: 'Q' + i })), fail(m) { throw new Error(m); }, win() {}, setTimer() {}, clearTimer() {} };
  check('night is off by default with phones only', mod.setup(ctx3).nightOn === false);
  check('night is on by default in TV mode', mod.setup(Object.assign({}, ctx3, { mode: 'tv' })).nightOn === true);
}

async function runAll() {
  rulesTable();
  runBotGames();
  await liveBotGame();
  const results = [];
  const seen = new Set();
  const plan = [
    { n: 5 }, { n: 5 }, { n: 5, settings: { dictatorKnows: 'never' } },
    { n: 7 }, { n: 7, forceSkip: true }, { n: 6, skipPolicy: true }, { n: 7, settings: { dictatorKnows: 'always', powers: 'more', fascistCards: 9, liberalCards: 7 } },
    { n: 10 }, { n: 10 }, { n: 10, settings: { powers: 'fewer', fascistCards: 12 } },
    { n: 6, settings: { discussTimer: 60 } }, { n: 8 }, { n: 9 },
    { n: 7, kick: 'president' }, { n: 7, kick: 'dictator' }, { n: 5, jaRate: 0.4 }, { n: 8, jaRate: 0.45 }
  ];
  for (const opts of plan) {
    const r = await playGame(opts);
    if (r) { results.push(opts.n + ':' + r.winner + '/' + r.how); seen.add(r.winner + '/' + r.how); }
  }
  // Keep playing until both teams have won a normal game (random play).
  let extra = 0;
  const needFeatures = () => !features.has('veto accepted') || !features.has('chaos');
  while ((needFeatures() || !['liberal', 'fascist'].every((w) => [...seen].some((x) => x.startsWith(w + '/') && !x.endsWith('/left')))) && extra < 30) {
    const r = await playGame({ n: pick([5, 7, 10]), jaRate: pick([0.45, 0.72]) });
    if (r) { results.push('x:' + r.winner + '/' + r.how); seen.add(r.winner + '/' + r.how); }
    extra++;
  }
  console.log('Results: ' + results.join(', '));
  ['phase:discuss', 'phase:veto', 'veto accepted', 'chaos', 'reshuffle', 'power:investigate', 'power:peek', 'power:special', 'power:execute']
    .forEach((f) => check('feature reached: ' + f, features.has(f)));
  check('Liberals can win', [...seen].some((x) => x.startsWith('liberal/') && !x.endsWith('/left')));
  check('Fascists can win', [...seen].some((x) => x.startsWith('fascist/')));
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), HOLD_MS: '0' }), stdio: ['ignore', 'ignore', 'pipe']
  });
  let serverErr = '';
  srv.stderr.on('data', (d) => { serverErr += d; });
  await wait(1200);
  try { await runAll(); } catch (e) { failed++; console.log('FAIL crashed: ' + e.stack); }
  srv.kill();
  check('server logged no errors', !serverErr.trim(), serverErr.slice(0, 600));
  console.log(failed ? failed + ' FAILED checks (' + failures.size + ' kinds), ' + passed + ' passed' : 'ALL ' + passed + ' CHECKS PASSED');
  process.exit(failed ? 1 : 0);
})();
