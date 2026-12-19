// Bot games: for every game that exports bot(), a TV makes a test room, adds bots and lets them play fast.
// Checks the server never crashes, the game keeps moving, and (where it can in time) reaches game over.
// Also checks the room look and test-room controls. Run with: node test/bots.js
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');
const waitForRoomState = require('./helpers/wait-for-room-state');

const PORT = 3500 + Math.floor(Math.random() * 400);
const URL = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}
function client() {
  const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
  s.last = {}; s.views = 0; s.phases = new Set();
  ['room:joined', 'room:state'].forEach((ev) => s.on(ev, (d) => { s.last[ev] = d; }));
  s.on('game:view', (d) => { s.last.view = d.view; s.views++; if (d.view && d.view.phase) s.phases.add(d.view.phase); });
  return s;
}
const connected = (c) => new Promise((r) => (c.connected ? r() : c.once('connect', r)));

const PLAYERS = { quiplash: 5, codenames: 6, chameleon: 5, wavelength: 4, secret: 7, colonists: 4, quiznight: 4, witsbets: 5, taboo: 6, fibbage: 5, monopoly: 4, werewolf: 7 };
const SECONDS = { monopoly: 90 };
// Monopoly only has the phases play and over, so give it a turn limit that ends inside the time.
const SETTINGS = { monopoly: { length: 15 } };

async function playGame(gameId, seconds, settings, label) {
  const tag = label ? gameId + ' (' + label + ')' : gameId;
  const tv = client();
  await connected(tv);
  const st0 = await waitForRoomState(tv, (state) => state.gameId === gameId,
    () => tv.emit('room:create', { role: 'screen', gameId, test: true, skin: 'themed' }), tag + ' lobby creation');
  check(tag + ': test room made with the Themed look', st0.test && st0.skin === 'themed');
  const count = PLAYERS[gameId] || 4;
  const joined = await waitForRoomState(tv,
    (state) => state.code === st0.code && state.players.filter((p) => p.bot).length === count,
    () => tv.emit('room:addBots', { count }), tag + ' lobby with ' + count + ' bots');
  check(tag + ': bots joined', joined.players.filter((p) => p.bot).length === count);
  if (settings) { tv.emit('room:settings', { values: settings }); await wait(200); }
  tv.emit('room:testSpeed', { ms: 40 });
  tv.emit('room:start');
  const t0 = Date.now();
  // The TV presses "next / skip" now and then, like a host who is in a hurry.
  while (Date.now() - t0 < seconds * 1000) {
    await wait(400);
    const v = tv.last.view;
    if (v && v.phase === 'over') break;
    tv.emit('game:action', { type: 'next' });
  }
  const v = tv.last.view;
  check(tag + ': game ran with bots (' + tv.phases.size + ' phases seen)', tv.views > 5 && tv.phases.size >= 2, [...tv.phases].join(','));
  console.log('     ' + tag + (v && v.phase === 'over' ? ' reached game over' : ' still going after ' + seconds + 's (ok)'));
  // Rematch: when a game did finish, one tap from the TV starts a new game
  // in the same room, with the same players.
  if (v && v.phase === 'over') {
    await wait(150);
    const tn = tv.last['room:state'].tonight;
    const wins = tv.last['room:state'].players.filter((p) => p.wins).map((p) => p.id).sort().join(',');
    check(tag + ': game night history has this game once, winners match session wins', tn && tn.games === 1 && tn.history[0].gameId === gameId && tn.history[0].winners.map((w) => w.id).sort().join(',') === wins, JSON.stringify(tn));
    const codeBefore = tv.last['room:joined'] && tv.last['room:joined'].code;
    const idsBefore = tv.last['room:state'].players.map((p) => p.id).join(',');
    tv.emit('room:rematch');
    await wait(600);
    const st = tv.last['room:state'];
    const v2 = tv.last.view;
    check(tag + ': rematch starts a new game in the same room', st && st.code === codeBefore && st.players.map((p) => p.id).join(',') === idsBefore && v2 && v2.phase !== 'over', 'phase=' + (v2 && v2.phase));
    if (gameId === 'codenames') check(tag + ': rematch skips team-picking', v2 && v2.phase !== 'teams' && v2.phase !== 'over', 'phase=' + (v2 && v2.phase));
  }
  // Fibbage: when a game finished, its history must show the rounds used
  // exactly the modes that were checked.
  if (gameId === 'fibbage' && v && v.phase === 'over' && v.history && v.history.length) {
    const modes = [...new Set(v.history.map((h) => h.mode))].sort().join(',');
    const expect = settings && settings.modes ? settings.modes.slice().sort().join(',') : 'aboutyou,definitions,trivia';
    check(tag + ': rounds used modes ' + modes, modes === expect, 'history=' + v.history.map((h) => h.mode).join(','));
  }
  tv.emit('room:look', { skin: 'party' });
  await wait(150);
  check(tag + ': look can change mid-game', tv.last['room:state'].skin === (['holdem','president'].includes(gameId) ? 'themed' : 'clean'));
  tv.close();
}

(async () => {
  const errors = [];
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stderr.on('data', (d) => errors.push(String(d)));
  await wait(900);
  try {
    // non-test rooms refuse bots
    const tv = client(); await connected(tv);
    tv.emit('room:create', { role: 'screen', gameId: 'quiplash' });
    await wait(200);
    tv.emit('room:addBots', { count: 3 });
    await wait(200);
    check('normal rooms do not accept bots', tv.last['room:state'].players.length === 0);
    check('default look is Themed', tv.last['room:state'].skin === 'themed');
    tv.close();
    const games = (await (await fetch(URL + '/api/games')).json()).games.map((g) => g.id);
    for (const g of games) {
      const mod = require(path.join(__dirname, '..', 'games', g + '.js'));
      if (!mod.bot) { console.log('SKIP ' + g + ': no bot() yet'); continue; }
      await playGame(g, SECONDS[g] || Number(process.env.BOT_SECONDS) || 20, SETTINGS[g]);
    }
    // Fibbage modes over the wire: all modes on (default, covered above),
    // one mode on, and About You only.
    await playGame('fibbage', Number(process.env.BOT_SECONDS) || 20, { rounds: 7, modes: ['trivia'] }, 'Trivia only');
    await playGame('fibbage', Number(process.env.BOT_SECONDS) || 20, { rounds: 7, modes: ['aboutyou'] }, 'About You only');
    await playGame('fibbage', Number(process.env.BOT_SECONDS) || 20, { rounds: 7, modes: ['definitions'] }, 'Definitions only');
  } catch (e) { check('crashed: ' + e.stack, false); }
  check('server logged no errors', errors.length === 0, errors.join('\n').slice(0, 800));
  srv.kill();
  console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
  process.exit(failed ? 1 : 0);
})();
