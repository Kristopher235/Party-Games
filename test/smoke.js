// Backend checks for the room engine, Codenames and Chameleon. Run with: npm test
// Starts its own server on a spare port and plays with fake socket clients.
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3100 + Math.floor(Math.random() * 400);
const URL = 'http://localhost:' + PORT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}
function client(name) {
  const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false });
  s.name = name; s.last = {}; s.errors = [];
  ['room:joined', 'room:state', 'game:view', 'room:kicked', 'room:left', 'room:resumeFailed'].forEach((ev) => s.on(ev, (d) => { s.last[ev] = d; }));
  ['room:error', 'game:error'].forEach((ev) => s.on(ev, (d) => { s.errors.push(d.message); }));
  return s;
}
const connected = (...cs) => Promise.all(cs.map((c) => new Promise((r) => (c.connected ? r() : c.once('connect', r)))));
const view = (c) => c.last['game:view'] && c.last['game:view'].view;
const act = (c, type, p) => c.emit('game:action', Object.assign({ type }, p || {}));

async function rooms() {
  const tv = client('tv');
  const ps = ['Ann', 'Ben', 'Cat', 'Dan'].map(client);
  await connected(tv, ...ps);
  tv.emit('room:create', { role: 'screen', gameId: 'codenames' });
  await wait(250);
  const code = tv.last['room:joined'] && tv.last['room:joined'].code;
  check('TV creates a room with a 4-letter code', /^[A-Z]{4}$/.test(code), code);
  for (const p of ps) { p.emit('room:join', { code, name: p.name }); await wait(60); }
  await wait(250);
  let st = tv.last['room:state'];
  check('4 players, TV is not a player', st.players.length === 4 && st.mode === 'tv');
  check('first to join is host', st.hostId === ps[0].last['room:joined'].you.id);
  const dup = client('dup'); await connected(dup);
  dup.emit('room:join', { code, name: 'ann' }); await wait(200);
  check('a name in use is refused', dup.errors.length === 1, dup.errors[0]);
  dup.emit('room:join', { code: 'ZZZZ', name: 'x' }); await wait(200);
  check('bad room code is refused', dup.errors.length === 2);
  dup.close();

  // host tools
  const benId = ps[1].last['room:joined'].you.id;
  ps[2].emit('room:setHost', { playerId: benId }); await wait(150);
  check('non-host can not hand off host', tv.last['room:state'].hostId !== benId);
  ps[0].emit('room:setHost', { playerId: benId }); await wait(150);
  check('host can hand host to someone else', tv.last['room:state'].hostId === benId);
  ps[1].emit('room:settings', { values: { size: 16, assassins: 2, timer: 'bogus' } }); await wait(150);
  st = tv.last['room:state'];
  check('host changes settings, bad values ignored', st.settings.size === 16 && st.settings.assassins === 2 && st.settings.timer === 0);
  tv.emit('room:settings', { values: { size: 25, assassins: 1 } }); await wait(150);
  check('TV can change settings too', tv.last['room:state'].settings.size === 25);

  // leave + kick
  const extra = client('Eve'); await connected(extra);
  extra.emit('room:join', { code, name: 'Eve' }); await wait(150);
  extra.emit('room:leave'); await wait(150);
  check('leave room removes the player', tv.last['room:state'].players.length === 4 && !!extra.last['room:left']);
  extra.emit('room:join', { code, name: 'Eve' }); await wait(150);
  const eveId = extra.last['room:joined'].you.id;
  ps[3].emit('room:kick', { playerId: eveId }); await wait(150);
  check('non-host can not kick', tv.last['room:state'].players.length === 5);
  ps[1].emit('room:kick', { playerId: eveId }); await wait(150);
  check('host kicks a player', tv.last['room:state'].players.length === 4 && !!extra.last['room:kicked']);
  extra.close();

  // rejoin by token (page reload)
  const annTok = ps[0].last['room:joined'].you.token;
  const annId = ps[0].last['room:joined'].you.id;
  ps[0].close(); await wait(200);
  check('dropped player is marked away, seat kept', tv.last['room:state'].players.find((p) => p.id === annId).connected === false);
  const ann2 = client('Ann2'); await connected(ann2);
  ann2.emit('room:resume', { code, token: annTok }); await wait(200);
  check('token resume gives the same seat', ann2.last['room:joined'] && ann2.last['room:joined'].you.id === annId);
  ps[0] = ann2;
  // rejoin by typing the same name
  ps[3].close(); await wait(200);
  const dan2 = client('Dan2'); await connected(dan2);
  const danId = tv.last['room:state'].players.find((p) => p.name === 'Dan').id;
  dan2.emit('room:join', { code, name: 'DAN' }); await wait(200);
  check('same name (any case) takes back a dropped seat', dan2.last['room:joined'] && dan2.last['room:joined'].you.id === danId);
  ps[3] = dan2;
  return { tv, ps, code };
}

async function codenames({ tv, ps }) {
  tv.emit('room:settings', { values: { clueEntry: 'typed' } }); await wait(120);
  ps[2].emit('room:start'); await wait(150);
  check('non-host can not start', tv.last['room:state'].phase === 'lobby');
  ps[1].emit('room:start'); await wait(300);
  check('host starts Codenames', tv.last['room:state'].phase === 'playing' && view(tv) && view(tv).phase === 'teams');
  // set teams: Ann + Ben red, Cat + Dan blue, Ann and Cat spymasters
  act(ps[0], 'setTeam', { team: 'red' }); act(ps[1], 'setTeam', { team: 'red' });
  act(ps[2], 'setTeam', { team: 'blue' }); act(ps[3], 'setTeam', { team: 'blue' });
  await wait(150);
  act(ps[0], 'setRole', { role: 'spymaster' }); act(ps[2], 'setRole', { role: 'spymaster' });
  await wait(150);
  check('spymaster does not see the key during team pick', view(ps[0]).board.every((c) => c.color === null));
  tv.emit('game:action', { type: 'begin' }); await wait(250);
  let v = view(tv);
  check('game begins, 25 cards', v.phase === 'clue' && v.board.length === 25);
  check('TV never sees the key', v.board.every((c) => c.color === null));
  check('spymaster sees the key', view(ps[0]).board.every((c) => c.color));
  check('guesser does not see the key', view(ps[1]).board.every((c) => c.color === null));
  const turn = v.turn;
  const spy = turn === 'red' ? ps[0] : ps[2];
  const guesser = turn === 'red' ? ps[1] : ps[3];
  const wrongSpy = turn === 'red' ? ps[2] : ps[0];
  act(wrongSpy, 'clue', { word: 'nope', number: 1 }); await wait(150);
  check('other team spymaster can not give a clue', view(tv).phase === 'clue');
  act(spy, 'clue', { word: view(spy).board[0].word, number: 1 }); await wait(150);
  check('clue can not be a board word', view(tv).phase === 'clue' && spy.errors.length > 0);
  act(spy, 'clue', { word: 'two words', number: 1 }); await wait(150);
  check('clue must be one word', view(tv).phase === 'clue');
  act(spy, 'clue', { word: 'zebra-ish', number: 2 }); await wait(150);
  v = view(tv);
  check('valid clue starts guessing with number + 1 guesses', v.phase === 'guess' && v.guessesLeft === 3);
  act(guesser, 'pass'); await wait(150);
  check('must guess once before passing', view(tv).phase === 'guess');
  const key = view(spy).board;
  const own = key.findIndex((c) => c.color === turn && !c.revealed);
  act(guesser, 'mark', { index: own }); await wait(120);
  check('pointing shows on the TV', view(tv).board[own].marks.length === 1);
  act(guesser, 'reveal', { index: own }); await wait(150);
  v = view(tv);
  check('own agent: card revealed, still guessing', v.board[own].revealed && v.phase === 'guess' && v.guessesLeft === 2);
  const neutral = key.findIndex((c) => c.color === 'neutral');
  act(guesser, 'reveal', { index: neutral }); await wait(150);
  v = view(tv);
  check('bystander ends the turn', v.turn !== turn && v.phase === 'clue');
  // assassin ends the game
  const spy2 = v.turn === 'red' ? ps[0] : ps[2];
  const g2 = v.turn === 'red' ? ps[1] : ps[3];
  act(spy2, 'clue', { word: 'oops', number: 1 }); await wait(150);
  const assassin = view(spy2).board.findIndex((c) => c.color === 'assassin');
  act(g2, 'reveal', { index: assassin }); await wait(200);
  v = view(tv);
  check('assassin loses the game for that team', v.phase === 'over' && v.winner !== view(spy2).me.team);
  check('key shown to everyone at game over', v.board.every((c) => c.color));
  await wait(100);
  check('session win recorded', tv.last['room:state'].players.some((p) => p.wins === 1));
  tv.emit('room:lobby'); await wait(200);
  check('back to lobby', tv.last['room:state'].phase === 'lobby');
  // TV mode default: clue said out loud, spymaster only taps the number
  tv.emit('room:settings', { values: { clueEntry: 'auto' } }); await wait(120);
  tv.emit('room:start'); await wait(250);
  tv.emit('game:action', { type: 'shuffleTeams' }); await wait(120);
  tv.emit('game:action', { type: 'begin' }); await wait(200);
  const sv = view(tv);
  const spk = ps.find((p) => view(p).me && view(p).me.canClue);
  check('TV mode: views say clues are spoken', sv.spokenClues === true);
  act(spk, 'clue', { number: 2 }); await wait(150);
  check('spoken clue: number only starts guessing', view(tv).phase === 'guess' && view(tv).clue.word === null && view(tv).guessesLeft === 3);
  tv.emit('room:lobby'); await wait(200);
}

async function chameleon({ tv, ps }) {
  tv.emit('room:choose', { gameId: 'chameleon' }); await wait(120);
  tv.emit('room:settings', { values: { discussTime: 0, clueTime: 0, clueMode: 'typed' } }); await wait(120);
  tv.emit('room:start'); await wait(300);
  let v = view(tv);
  check('Chameleon starts', v && v.phase === 'reveal' && v.topic.words.length === 16);
  check('TV does not see the secret word or the Chameleon', v.secret === null && v.secretWord === null && v.chameleon === null);
  const chams = ps.filter((p) => view(p).me && view(p).me.chameleon);
  check('exactly one Chameleon', chams.length === 1);
  const ch = chams[0];
  check('Chameleon does not see the word', view(ch).secretWord === null);
  check('others see the word', ps.filter((p) => p !== ch).every((p) => view(p).secretWord));
  tv.emit('game:action', { type: 'startClues' }); await wait(150);
  for (let i = 0; i < 4; i++) {
    const cur = view(tv).current;
    const p = ps.find((x) => x.last['room:joined'].you.id === cur);
    if (p !== ch && i === 0) {
      act(p, 'clue', { text: view(p).secretWord }); await wait(120);
      check('a real player can not say the secret word', view(tv).current === cur);
    }
    act(p, 'clue', { text: 'hint' + i }); await wait(120);
  }
  v = view(tv);
  check('after all clues: discussion', v.phase === 'discuss');
  tv.emit('game:action', { type: 'advance' }); await wait(150);
  check('host starts the vote', view(tv).phase === 'vote');
  const chId = ch.last['room:joined'].you.id;
  act(ch, 'vote', { target: chId }); await wait(100);
  check('can not vote for yourself', ch.errors.some((e) => /yourself/i.test(e)));
  const someone = ps.find((p) => p !== ch).last['room:joined'].you.id;
  ps.forEach((p) => act(p, 'vote', { target: p === ch ? someone : chId }));
  await wait(200);
  v = view(tv);
  check('votes revealed, Chameleon accused', v.phase === 'accuse' && v.accused === chId);
  await wait(5300);
  check('caught Chameleon gets to guess', view(tv).phase === 'guess' && view(ch).me.canGuess);
  const realIdx = view(ps.find((p) => p !== ch)).secret;
  act(ch, 'guess', { index: realIdx }); await wait(200);
  v = view(tv);
  check('right guess: Chameleon gets 1 point', v.phase === 'result' && v.outcome === 'guessed' && v.scoreboard.find((s) => s.id === chId).score === 1);
  tv.emit('game:action', { type: 'nextRound' }); await wait(200);
  check('next round starts with a new topic or word', view(tv).phase === 'reveal' && view(tv).round === 2);
  tv.emit('room:lobby'); await wait(150);
  tv.emit('room:settings', { values: { clueMode: 'auto' } }); await wait(120);
  tv.emit('room:start'); await wait(250);
  check('TV mode: Chameleon clues are spoken by default', view(tv).clueMode === 'spoken');
  tv.emit('game:action', { type: 'startClues' }); await wait(120);
  const cur = view(tv).current;
  const sp = ps.find((x) => x.last['room:joined'].you.id === cur);
  act(sp, 'clue', {}); await wait(150);
  check('spoken clue: tapping Done moves to the next player', view(tv).current !== cur);
}

async function phonesOnly() {
  const host = client('Host'); const a = client('A'); const b = client('B');
  await connected(host, a, b);
  host.emit('room:create', { role: 'player', gameId: 'chameleon', name: 'Host' }); await wait(200);
  const code = host.last['room:joined'].code;
  check('phones-only: creator is host', host.last['room:state'].hostId === host.last['room:joined'].you.id && host.last['room:state'].mode === 'phones');
  a.emit('room:join', { code, name: 'A' }); b.emit('room:join', { code, name: 'B' }); await wait(200);
  host.emit('room:start'); await wait(250);
  check('phones-only game starts with 3', view(host) && view(host).phase === 'reveal');
  b.emit('room:leave'); await wait(200);
  check('leaving mid-game is handled', host.last['room:state'].players.length === 2);
  [host, a, b].forEach((c) => c.close());
}

const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: Object.assign({}, process.env, { PORT: String(PORT), HOLD_MS: '60000' }), stdio: ['ignore', 'ignore', 'inherit']
});
(async () => {
  await wait(1200);
  let ctx;
  try { ctx = await rooms(); await codenames(ctx); await chameleon(ctx); await phonesOnly(); }
  catch (e) { failed++; console.log('FAIL crashed: ' + (e.stack || e.message)); }
  if (ctx) [ctx.tv, ...ctx.ps].forEach((c) => c.close());
  server.kill();
  console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
  process.exit(failed ? 1 : 0);
})();
