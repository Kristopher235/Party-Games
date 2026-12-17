// Host remove-player: lobby kick, mid-game kick in every game, and the
// too-few-players end. Run with: node test/kick.js
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3600 + Math.floor(Math.random() * 400);
const URL = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}
function client(name) {
  const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
  s.name = name; s.last = {};
  ['room:joined', 'room:state', 'game:view', 'room:kicked', 'room:notice'].forEach((ev) => s.on(ev, (d) => { s.last[ev] = d; }));
  s.on('game:view', (d) => { s.last.view = d.view; });
  return s;
}
const connected = (...cs) => Promise.all(cs.map((c) => new Promise((r) => (c.connected ? r() : c.once('connect', r)))));

const PLAYERS = { quiplash: 5, codenames: 6, chameleon: 5, wavelength: 4, secret: 7, colonists: 4, justone: 4, quiznight: 4, witsbets: 5, taboo: 6, fibbage: 5, monopoly: 4, werewolf: 7, cribbage: 3, holdem: 4, president: 4 };
// Short games so every game can reach game over inside the test.
const SHORT = {
  quiplash: { rounds: 1, lastLash: false },
  codenames: { size: 16 },
  chameleon: { target: 3, discussTime: 0 },
  wavelength: { turns: 1 },
  secret: { nightTimer: 0 },
  colonists: { vp: 8 },
  justone: { rounds: 7 },
  quiznight: { rounds: 7 },
  witsbets: { rounds: 7 },
  taboo: { turnsPerTeam: 2 },
  fibbage: { rounds: 7 },
  monopoly: { length: 15 },
  cribbage: { target: '61', speed: 'fast' },
  holdem: { stack: '500', blinds: '25', rise: '6' },
  president: { rounds: '3' }
};

async function lobbyKick() {
  const tv = client('tv'); const ann = client('Ann'), ben = client('Ben'), cat = client('Cat');
  await connected(tv, ann, ben, cat);
  tv.emit('room:create', { role: 'screen', gameId: 'quiplash' });
  await wait(250);
  const code = tv.last['room:joined'].code;
  for (const p of [ann, ben, cat]) { p.emit('room:join', { code, name: p.name }); await wait(80); }
  await wait(200);
  const catId = cat.last['room:joined'].you.id;
  ben.emit('room:kick', { playerId: catId }); await wait(150);
  check('lobby: non-host can not remove a player', tv.last['room:state'].players.length === 3);
  ann.emit('room:kick', { playerId: catId }); await wait(200);
  const st = tv.last['room:state'];
  check('lobby: host removes a player', st.players.length === 2 && !st.players.some((p) => p.id === catId));
  check('lobby: removed player is told the host removed them',
    !!cat.last['room:kicked'] && /removed you from the room/.test(cat.last['room:kicked'].message || ''),
    cat.last['room:kicked'] && cat.last['room:kicked'].message);
  [tv, ann, ben, cat].forEach((c) => c.close());
}

// Big join QR on the TV: host phone or TV turns it on, others can't, it closes when a game starts.
async function bigQr() {
  const tv = client('tv'); const ann = client('Ann'), ben = client('Ben'), cat = client('Cat');
  await connected(tv, ann, ben, cat);
  tv.emit('room:create', { role: 'screen', gameId: 'quiplash' });
  await wait(250);
  const code = tv.last['room:joined'].code;
  for (const p of [ann, ben, cat]) { p.emit('room:join', { code, name: p.name }); await wait(80); }
  await wait(200);
  check('big QR: off at first', tv.last['room:state'].bigQr === false);
  ben.emit('room:bigQr', { on: true }); await wait(150);
  check('big QR: a non-host phone can not turn it on', tv.last['room:state'].bigQr === false);
  ann.emit('room:bigQr', { on: true }); await wait(150);
  check('big QR: host phone turns it on for everyone', tv.last['room:state'].bigQr === true && ben.last['room:state'].bigQr === true);
  tv.emit('room:bigQr', { on: false }); await wait(150);
  check('big QR: the TV turns it off', tv.last['room:state'].bigQr === false);
  tv.emit('room:bigQr', { on: true }); await wait(150);
  ann.emit('room:start'); await wait(400);
  check('big QR: closes when the game starts', tv.last['room:state'].phase === 'playing' && tv.last['room:state'].bigQr === false);
  ann.emit('room:bigQr', { on: true }); await wait(150);
  check('big QR: can not be turned on mid-game', tv.last['room:state'].bigQr === false);
  [tv, ann, ben, cat].forEach((c) => c.close());
  // Phones-only rooms have no TV, so no big QR.
  const h = client('Hal'); await connected(h);
  h.emit('room:create', { name: 'Hal', gameId: 'quiplash' }); await wait(200);
  h.emit('room:bigQr', { on: true }); await wait(150);
  check('big QR: not in a phones-only room', h.last['room:state'].bigQr === false);
  h.close();
}

async function tooFew() {
  const tv = client('tv'); const vic = client('Vic');
  await connected(tv, vic);
  tv.emit('room:create', { role: 'screen', gameId: 'quiplash', test: true });
  await wait(200);
  const code = tv.last['room:joined'].code;
  tv.emit('room:addBots', { count: 2 }); await wait(200);
  vic.emit('room:join', { code, name: 'Vic' }); await wait(200);
  check('too few: 3 players in a 3-min game', tv.last['room:state'].players.length === 3);
  tv.emit('room:testSpeed', { ms: 40 });
  tv.emit('room:start'); await wait(1200);
  check('too few: game is playing', tv.last['room:state'].phase === 'playing');
  tv.emit('room:kick', { playerId: vic.last['room:joined'].you.id }); await wait(300);
  check('too few: kicked player is told they were removed', !!vic.last['room:kicked']);
  check('too few: game ends back in the lobby, not stuck', tv.last['room:state'].phase === 'lobby');
  check('too few: everyone is told why',
    !!tv.last['room:notice'] && /Not enough players/.test(tv.last['room:notice'].message || ''),
    tv.last['room:notice'] && tv.last['room:notice'].message);
  [tv, vic].forEach((c) => c.close());
}

async function midGameKick(gameId) {
  const tv = client('tv-' + gameId);
  await connected(tv);
  tv.emit('room:create', { role: 'screen', gameId, test: true, skin: 'themed' });
  await wait(200);
  // Quiplash also tests removing the real host. All other seats play as bots;
  // the TV remains the controller once the only human leaves.
  const host = gameId === 'quiplash' ? client('Room host') : null;
  if (host) {
    await connected(host);
    host.emit('room:join', { code: tv.last['room:joined'].code, name: host.name });
    await wait(150);
  }
  tv.emit('room:addBots', { count: PLAYERS[gameId] - (host ? 1 : 0) });
  await wait(200);
  const before = tv.last['room:state'].players.length;
  if (SHORT[gameId]) { tv.emit('room:settings', { values: SHORT[gameId] }); await wait(150); }
  tv.emit('room:testSpeed', { ms: 40 });
  tv.emit('room:start');
  await wait(1500);
  const st = tv.last['room:state'];
  check(gameId + ': game is playing before the removal', st.phase === 'playing' && before === PLAYERS[gameId]);
  const victim = host ? st.players.find((p) => p.id === st.hostId && !p.botMade)
    : st.players.find((p) => p.botMade);
  tv.emit('room:kick', { playerId: victim.id });
  await wait(300);
  const after = tv.last['room:state'];
  check(gameId + ': host removes a player mid-game',
    after.players.length === before - 1 && !after.players.some((p) => p.id === victim.id));
  if (host) {
    check(gameId + ': removing the last human does not promote a bot', after.hostId === null && after.players.every((p) => !p.isHost));
    host.close();
  }
  // Play on to game over, pressing the host skip now and then like bots.js does.
  const t0 = Date.now();
  let over = false;
  while (Date.now() - t0 < 90000) {
    await wait(400);
    const v = tv.last.view;
    if (v && v.phase === 'over') { over = true; break; }
    tv.emit('game:action', { type: 'next' });
    tv.emit('game:action', { type: 'advance' });
  }
  check(gameId + ': game continues to game over after the removal', over,
    'last phase=' + (tv.last.view && tv.last.view.phase));
  const v = tv.last.view;
  if (v && Array.isArray(v.scores)) {
    check(gameId + ': removed player is off the scoreboard', !v.scores.some((s) => s.id === victim.id));
  }
  tv.close();
}

(async () => {
  const errors = [];
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', (d) => errors.push(String(d)));
  await wait(900);
  try {
    await lobbyKick();
    await tooFew();
    await bigQr();
    const games = (await (await fetch(URL + '/api/games')).json()).games.map((g) => g.id);
    for (const g of games) {
      const mod = require(path.join(__dirname, '..', 'games', g + '.js'));
      if (!mod.bot) { console.log('SKIP ' + g + ': no bot() yet'); continue; }
      await midGameKick(g);
    }
  } catch (e) { check('crashed: ' + e.stack, false); }
  check('server logged no errors', errors.length === 0, errors.join('\n').slice(0, 800));
  srv.kill();
  console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
  process.exit(failed ? 1 : 0);
})();
