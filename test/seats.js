// Seat claims, host skip and Secret Hitler away rules. Run with: node test/seats.js
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 4100 + Math.floor(Math.random() * 400);
const URL = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}
function client(name) {
  const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
  s.name = name; s.last = {}; s.notices = [];
  ['room:joined', 'room:state', 'room:claimWait', 'room:claimDenied', 'room:error', 'room:kicked'].forEach((ev) => s.on(ev, (d) => { s.last[ev] = d; }));
  s.on('room:notice', (d) => { s.notices.push(d); });
  s.on('game:view', (d) => { s.last.view = d.view; });
  return s;
}
const connected = (...cs) => Promise.all(cs.map((c) => new Promise((r) => (c.connected ? r() : c.once('connect', r)))));

async function room(gameId, bots, settings) {
  const tv = client('tv'); const ann = client('Ann'); const ben = client('Ben');
  await connected(tv, ann, ben);
  tv.emit('room:create', { role: 'screen', gameId, test: true });
  await wait(250);
  const code = tv.last['room:joined'].code;
  ann.emit('room:join', { code, name: 'Ann' }); await wait(120);
  ben.emit('room:join', { code, name: 'Ben' }); await wait(120);
  tv.emit('room:addBots', { count: bots }); await wait(200);
  if (settings) { tv.emit('room:settings', { values: settings }); await wait(150); }
  return { tv, ann, ben, code };
}

async function claims() {
  const { tv, ann, ben, code } = await room('quiplash', 2);
  tv.emit('room:start'); await wait(600);
  const benId = ben.last['room:joined'].you.id; const benToken = ben.last['room:joined'].you.token;
  ben.disconnect(); await wait(200);
  const thief = client('Ben2'); await connected(thief);
  thief.emit('room:join', { code, name: 'Ben' }); await wait(250);
  check('new phone with an in-game name waits for the host', !!thief.last['room:claimWait'] && !thief.last['room:joined'], JSON.stringify(thief.last['room:claimWait']));
  const st = tv.last['room:state'];
  check('room shows the claim to the host', st.claims && st.claims.length === 1 && st.claims[0].pid === benId);
  check('seat stays away while the claim waits', st.players.find((p) => p.id === benId).connected === false);
  ann.emit('room:claimAnswer', { id: st.claims[0].id, ok: false }); await wait(200);
  check('host says no: the new phone is turned away', !!thief.last['room:claimDenied'] && !thief.last['room:joined']);
  check('no claims left after a no', (tv.last['room:state'].claims || []).length === 0);

  const t2 = client('Ben3'); await connected(t2);
  t2.emit('room:join', { code, name: 'ben' }); await wait(250);
  const cl = tv.last['room:state'].claims[0];
  check('name match ignores case', !!t2.last['room:claimWait'] && cl && cl.pid === benId);
  const other = client('Zed'); await connected(other);
  other.emit('room:claimAnswer', { id: cl.id, ok: true }); await wait(150);
  check('a non-host can not approve a claim', !t2.last['room:joined']);
  ann.emit('room:claimAnswer', { id: cl.id, ok: true }); await wait(250);
  check('host says yes: the new phone gets the seat', t2.last['room:joined'] && t2.last['room:joined'].you.id === benId);
  check('seat is connected again', tv.last['room:state'].players.find((p) => p.id === benId).connected === true);

  // the real phone comes back with its own token: it takes the seat back, no host needed
  t2.disconnect(); await wait(200);
  const back = client('BenBack'); await connected(back);
  back.emit('room:join', { code, name: 'Ben', token: benToken }); await wait(250);
  check('own token rejoins straight away mid-game', back.last['room:joined'] && back.last['room:joined'].you.id === benId);

  // a claim is dropped when the real phone comes back
  back.disconnect(); await wait(200);
  const t4 = client('Ben4'); await connected(t4);
  t4.emit('room:join', { code, name: 'Ben' }); await wait(200);
  const real = client('BenReal'); await connected(real);
  real.emit('room:resume', { code, token: benToken, role: 'player' }); await wait(250);
  check('claim is dropped when the real phone comes back', !!t4.last['room:claimDenied'] && (tv.last['room:state'].claims || []).length === 0, t4.last['room:claimDenied'] && t4.last['room:claimDenied'].message);

  // in the lobby a same-name rejoin still works without the host
  const lob = await room('quiplash', 1);
  lob.ben.disconnect(); await wait(200);
  const nb = client('BenLobby'); await connected(nb);
  nb.emit('room:join', { code: lob.code, name: 'Ben' }); await wait(250);
  check('lobby: same name on a new phone takes the away seat', !!nb.last['room:joined'] && !nb.last['room:claimWait']);
  [tv, ann, thief, t2, other, back, t4, real, lob.tv, lob.ann, nb].forEach((s) => s.close());
}

async function skipTurn() {
  const { tv, ann, ben } = await room('quiplash', 1, { rounds: 1, lastLash: false });
  tv.emit('room:start'); await wait(800);
  const benId = ben.last['room:joined'].you.id;
  check('room state says Quiplash can skip a player', tv.last['room:state'].skip && tv.last['room:state'].skip.player === true);
  ben.disconnect(); await wait(200);
  ann.emit('room:skipTurn', { playerId: benId }); await wait(300);
  const n = ann.notices.map((x) => x.message || x.text || JSON.stringify(x)).join(' | ');
  check('host skip waits while others still play', /Nothing to skip for Ben/.test(n), n.slice(0, 160));
  tv.emit('room:testSpeed', { ms: 40 });
  ann.disconnect(); await wait(1200);
  tv.notices = [];
  const phase = () => tv.last.view && (tv.last.view.phase || '');
  const ph0 = phase();
  tv.emit('room:skipTurn', { playerId: benId }); await wait(400);
  const n2 = tv.notices.map((x) => x.message || x.text || JSON.stringify(x)).join(' | ');
  check('TV screen skips an away player once only they are left', /Ben's turn was skipped/.test(n2) && phase() !== ph0, ph0 + ' -> ' + phase() + ' ' + n2.slice(0, 160));
  const bob = client('Bob'); await connected(bob);
  const before = ann.notices.length;
  bob.emit('room:skipTurn', { playerId: benId }); await wait(200);
  check('a non-host can not skip', ann.notices.length === before);
  [tv, ann, bob].forEach((s) => s.close());
}

async function secretAway() {
  const { tv, ann, ben } = await room('secret', 3, { nightTimer: 0 });
  tv.emit('room:start'); await wait(800);
  check('room state says Secret Hitler can skip a step', tv.last['room:state'].skip && tv.last['room:state'].skip.step === true);
  [tv, ann, ben].forEach((s) => s.close());
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, AWAY_MS: '60000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let errs = '';
  srv.stderr.on('data', (d) => { errs += d; });
  await wait(900);
  try {
    await claims();
    await skipTurn();
    await secretAway();
  } catch (e) { check('test ran without throwing', false, e.stack); }
  check('server logged no errors', !errs.trim(), errs.slice(0, 400));
  srv.kill();
  console.log(failed ? 'FAILED ' + failed + ' of ' + (passed + failed) : 'ALL OK, ' + passed + ' passed');
  process.exit(failed ? 1 : 0);
})();
