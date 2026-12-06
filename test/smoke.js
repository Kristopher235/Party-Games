// Backend smoke test. Run with: npm test
// Starts the server on a spare port, then plays the room flow with fake clients.
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3100 + Math.floor(Math.random() * 400);
let URL = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

function client(name) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.name = name; s.state = {};
  ['playerList', 'codenamesState', 'chameleonState', 'colonistsState', 'gameStarted', 'gameError',
    'joinError', 'backToLobby', 'roomCreated', 'roomJoined']
    .forEach((ev) => s.on(ev, (d) => { s.state[ev] = d; }));
  return s;
}
async function connected(...cs) { await Promise.all(cs.map((c) => new Promise((r) => (c.connected ? r() : c.once('connect', r))))); }

async function run() {
  // ---- TV mode: a screen creates the room, phones join ----
  const tv = client('tv');
  const phones = ['P1', 'P2', 'P3', 'P4'].map(client);
  await connected(tv, ...phones);
  tv.emit('createRoom', { role: 'screen', game: 'chameleon' });
  await wait(300);
  const code = tv.state.roomCreated && tv.state.roomCreated.code;
  check('screen creates a room with a 4-letter code', /^[A-Z]{4}$/.test(code), code);
  check('room is in tv mode with game pre-picked', tv.state.roomCreated.mode === 'tv' && tv.state.roomCreated.pendingGame === 'chameleon');
  for (const p of phones) { p.emit('joinRoom', { code, name: p.name }); await wait(80); }
  await wait(300);
  const list = tv.state.playerList;
  check('4 players listed, the screen is not a player', list && list.players.length === 4);
  check('first phone to join is the host', list.players[0].isHost && !list.players[1].isHost);
  check('lobby shows hasScreen', list.hasScreen === true);

  const bad = client('bad'); await connected(bad);
  bad.emit('joinRoom', { code: 'ZZZZ', name: 'x' }); await wait(200);
  check('bad room code gives joinError', !!bad.state.joinError); bad.close();

  phones[1].emit('startGame'); await wait(200);
  check('a non-host phone cannot start the game', !tv.state.gameStarted);
  phones[0].emit('startGame'); await wait(400);
  check('host phone starts the game', tv.state.gameStarted && tv.state.gameStarted.game === 'chameleon');
  const ts = tv.state.chameleonState;
  check('screen gets a public chameleon view', ts && ts.isParticipant === false && ts.word === null);
  check('exactly one chameleon among phones', phones.filter((p) => p.state.chameleonState && p.state.chameleonState.amChameleon).length === 1);
  tv.emit('endGame'); await wait(300);
  check('screen can send everyone back to the lobby', !!phones[2].state.backToLobby);

  // change game from the screen, then start Codenames
  tv.emit('chooseGame', { game: 'codenames' }); await wait(200);
  check('screen can change the game', tv.state.playerList.pendingGame === 'codenames');
  tv.emit('startGame'); await wait(400);
  const cn = tv.state.codenamesState;
  check('codenames board has 25 cards', cn && cn.board.length === 25);
  check('screen cannot see card colors', cn && cn.board.every((c) => c.color === null));
  phones[2].emit('setTeam', { team: 'red' }); phones[2].emit('setSpymaster', { spymaster: true }); await wait(300);
  check('spymaster sees colors', phones[2].state.codenamesState.board.every((c) => c.color));
  tv.emit('endGame'); await wait(200);

  // ---- Colonists ----
  tv.emit('chooseGame', { game: 'colonists' }); await wait(150);
  tv.emit('startGame'); await wait(500);
  const co = tv.state.colonistsState;
  check('colonists starts, screen sees the board', co && co.board && co.me === null);
  check('colonists phones are participants', phones[0].state.colonistsState && phones[0].state.colonistsState.me !== null);
  tv.emit('endGame'); await wait(200);

  // ---- Phones-only room ----
  const solo = client('solo'); const others = ['A', 'B'].map(client);
  await connected(solo, ...others);
  solo.emit('createRoom', { name: 'Solo', game: 'colonists' }); await wait(300);
  const code2 = solo.state.roomCreated.code;
  check('phones-only room: creator is host player', solo.state.roomCreated.role === 'player' && solo.state.roomCreated.player.isHost);
  others.forEach((o) => o.emit('joinRoom', { code: code2, name: o.name }));
  await wait(300);
  solo.emit('startGame'); await wait(400);
  check('phones-only game starts with 3 players', solo.state.gameStarted && solo.state.gameStarted.game === 'colonists');
  others[1].close(); await wait(400); // GRACE_MS=0 so the seat is dropped at once
  solo.emit('endGame'); await wait(200);
  solo.emit('startGame'); await wait(300);
  check('colonists blocked with only 2 players', !!solo.state.gameError, solo.state.gameError && solo.state.gameError.message);

  [tv, ...phones, solo, ...others].forEach((c) => c.close());
}

async function runRejoin() {
  // ---- Seat held after a drop: same name gets the same seat back ----
  const tv = client('tv');
  const ps = ['P1', 'P2', 'P3'].map(client);
  await connected(tv, ...ps);
  tv.emit('createRoom', { role: 'screen', game: 'chameleon' }); await wait(300);
  const code = tv.state.roomCreated.code;
  for (const p of ps) { p.emit('joinRoom', { code, name: p.name }); await wait(80); }
  await wait(300);
  ps[0].emit('startGame'); await wait(400);
  const before = ps[1].state.chameleonState;
  ps[1].disconnect(); await wait(400);
  check('dropped player still listed during the hold', tv.state.playerList.players.length === 3);
  const dup = client('dup'); await connected(dup);
  dup.emit('joinRoom', { code, name: 'P1' }); await wait(300);
  check('a name that is in use by a connected player is refused', !!dup.state.joinError, dup.state.joinError && dup.state.joinError.message);
  dup.close();
  const back = client('P2b'); await connected(back);
  back.emit('joinRoom', { code, name: 'p2' }); await wait(500);
  check('same name (any case) gets the seat back', back.state.roomJoined && back.state.roomJoined.rejoined === true);
  check('still 3 players, not 4', tv.state.playerList.players.length === 3);
  const after = back.state.chameleonState;
  check('back in the same game with the same role', after && after.isParticipant && after.amChameleon === before.amChameleon && after.canClue !== undefined);
  check('seat id was swapped in the game state', after && after.participants.some((x) => x.id === back.id) && !after.participants.some((x) => x.id === before.participants.find((q) => q.name === 'P2').id));
  [tv, ...ps, back].forEach((c) => c.close());
}

function startServer(port, grace) {
  return spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(port), GRACE_MS: String(grace) }), stdio: 'ignore'
  });
}
(async () => {
  const s1 = startServer(PORT, 0);
  await wait(1200);
  try { await run(); } catch (e) { failed++; console.log('FAIL crashed: ' + e.message); }
  s1.kill();
  const port2 = PORT + 500;
  URL = 'http://localhost:' + port2;
  const s2 = startServer(port2, 20000);
  await wait(1200);
  try { await runRejoin(); } catch (e) { failed++; console.log('FAIL rejoin crashed: ' + e.message); }
  s2.kill();
  console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
  process.exit(failed ? 1 : 0);
})();
