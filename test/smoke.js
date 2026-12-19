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
  check('typed clue (TV mode) starts guessing with number + 1 guesses', v.phase === 'guess' && v.guessesLeft === 3 && v.clue.word === 'ZEBRA-ISH' && v.clue.spoken === false);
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
  // Game night history: the finished game is noted once, with its winners and who played.
  let tn = tv.last['room:state'].tonight;
  const cnWinners = tv.last['room:state'].players.filter((p) => p.wins === 1).map((p) => p.id).sort().join(',');
  check('tonight: finished game is in the room history', tn && tn.games === 1 && tn.history.length === 1 && tn.history[0].gameId === 'codenames' && tn.history[0].name === 'Codenames', JSON.stringify(tn && tn.history));
  check('tonight: history names the winners (same as the session wins)', tn.history[0].winners.map((w) => w.id).sort().join(',') === cnWinners && tn.history[0].winners.every((w) => w.name) && typeof tn.history[0].at === 'number');
  check('tonight: every player has 1 game played', tv.last['room:state'].players.every((p) => p.played === 1));
  act(spy2, 'chat', {}); await wait(120);
  check('tonight: a finished game is noted only once', tv.last['room:state'].tonight.games === 1);
  // Rematch: same room, same players, same settings, same teams, straight in.
  const codeBefore = tv.last['room:state'].code;
  const idsBefore = tv.last['room:state'].players.map((p) => p.id).join(',');
  ps[2].emit('room:rematch'); await wait(250);
  check('non-host can not rematch', view(tv).phase === 'over');
  let rematchViews = 0;
  const countRematch = (d) => { if (d.gameId === 'codenames' && d.view.phase === 'clue') rematchViews++; };
  tv.on('game:view', countRematch);
  ps[1].emit('room:rematch'); // legacy request: no payload
  ps[1].emit('room:rematch'); // a fast second click must not start over again
  await wait(300);
  tv.off('game:view', countRematch);
  check('a double tap starts exactly one legacy rematch', rematchViews === 1, String(rematchViews));
  const st2 = tv.last['room:state'];
  check('rematch keeps the same room code', st2.code === codeBefore, st2.code);
  check('rematch keeps the same players', st2.players.map((p) => p.id).join(',') === idsBefore);
  check('rematch keeps the lobby settings', st2.settings.size === 25);
  v = view(tv);
  check('rematch skips team-picking, straight into the first clue', v.phase === 'clue', v.phase);
  check('rematch keeps the teams (Ann+Ben red, Cat+Dan blue)', view(ps[0]).me.team === 'red' && view(ps[1]).me.team === 'red' && view(ps[2]).me.team === 'blue' && view(ps[3]).me.team === 'blue');
  check('rematch passes the Spymaster job to a teammate', view(ps[1]).me.role === 'spymaster' && view(ps[3]).me.role === 'spymaster' && view(ps[0]).me.role !== 'spymaster' && view(ps[2]).me.role !== 'spymaster');
  check('rematch deals a fresh board', v.board.length === 25 && v.board.every((c) => !c.revealed));
  tv.emit('room:lobby'); await wait(200);
  check('back to lobby', tv.last['room:state'].phase === 'lobby');
  tn = tv.last['room:state'].tonight;
  check('tonight: a game left before its end is not counted', tn.games === 1 && tn.history.length === 1 && tv.last['room:state'].players.every((p) => p.played === 1));
  // Clues both ways, any mode: typed word above, now "I said it out loud" + number
  check('no clue-entry setting any more', !('clueEntry' in tv.last['room:state'].settings));
  tv.emit('room:start'); await wait(250);
  tv.emit('game:action', { type: 'shuffleTeams' }); await wait(120);
  tv.emit('game:action', { type: 'begin' }); await wait(200);
  const spk = ps.find((p) => view(p).me && view(p).me.canClue);
  check('view no longer carries a clue mode', !('spokenClues' in view(tv)));
  act(spk, 'clue', { spoken: true, word: 'ignored', number: 2 }); await wait(150);
  check('spoken clue: number only starts guessing', view(tv).phase === 'guess' && view(tv).clue.word === null && view(tv).clue.spoken === true && view(tv).guessesLeft === 3);
  check('spoken clue in history has no word', view(tv).history.slice(-1)[0].word === null);
  check('spymaster can take a clue back before any guess', view(spk).me.canUndo === true);
  const histLen = view(tv).history.length;
  act(spk, 'undoClue'); await wait(150);
  check('take back: back to the clue, history entry removed', view(tv).phase === 'clue' && view(tv).clue === null && view(tv).history.length === histLen - 1);
  act(spk, 'clue', { word: 'nothing', number: 0 }); await wait(150);
  check('clue 0 shows 0 and gives unlimited guesses', view(tv).phase === 'guess' && view(tv).clue.number === 0 && view(tv).guessesLeft === null);
  const nextGuesser = ps.find((p) => view(p).me?.canGuess);
  act(nextGuesser, 'reveal', { index: view(spk).board.findIndex((c) => c.color === 'assassin') }); await wait(200);
  check('the second Codenames game finishes normally', view(tv).phase === 'over');
  tv.emit('room:rematch', { fresh: true }); await wait(250);
  check('fresh-team rematch still offers team selection', view(tv).phase === 'teams');
  tv.emit('game:action', { type: 'shuffleTeams' }); await wait(120);
  tv.emit('game:action', { type: 'begin' }); await wait(180);
  check('fresh teams start the next game', view(tv).phase === 'clue');
  tv.emit('room:restart'); await wait(250);
  check('intentional restart still works in a live game', view(tv).phase === 'teams');
  tv.emit('room:lobby'); await wait(200);
}

async function chameleon({ tv, ps }) {
  tv.emit('room:choose', { gameId: 'monopoly' }); await wait(120);
  check('Monopoly opens on the 3D TV board', tv.last['room:state'].board3d === true);
  tv.emit('room:choose', { gameId: 'colonists' }); await wait(120);
  check('Catan opens on the 3D TV board', tv.last['room:state'].board3d === true);
  tv.emit('room:choose', { gameId: 'chameleon' }); await wait(120);
  check('a game without a 3D default goes back to 2D', tv.last['room:state'].board3d === false);
  tv.emit('room:choose', { gameId: 'monopoly' }); await wait(120);
  tv.emit('room:look', { board3d: false }); await wait(120);
  tv.emit('room:choose', { gameId: 'chameleon' }); await wait(80);
  tv.emit('room:choose', { gameId: 'monopoly' }); await wait(120);
  check('host picking 2D sticks for the room', tv.last['room:state'].board3d === false);
  tv.emit('room:choose', { gameId: 'chameleon' }); await wait(120);
  tv.emit('room:settings', { values: { discussTime: 0, clueTime: 0 } }); await wait(120);
  check('Chameleon has no clue mode setting (clues work both ways)', !('clueMode' in tv.last['room:state'].settings));
  tv.emit('room:start'); await wait(300);
  let v = view(tv);
  check('Chameleon starts', v && v.phase === 'reveal' && v.topic.words.length === 16);
  check('TV does not see the secret word or the Chameleon', v.secret === null && v.secretWord === null && v.chameleon === null);
  const chams = ps.filter((p) => view(p).me && view(p).me.chameleon);
  check('exactly one Chameleon', chams.length === 1);
  const ch = chams[0];
  check('Chameleon does not see the word', view(ch).secretWord === null);
  check('others see the word', ps.filter((p) => p !== ch).every((p) => view(p).secretWord));
  ps.slice(0, 3).forEach((p) => act(p, 'ready')); await wait(150);
  check('clues wait until everyone has seen their card', view(tv).phase === 'reveal');
  act(ps[3], 'ready'); await wait(150);
  check('everyone ready: clues start by themselves', view(tv).phase === 'clues');
  let triedSecret = false;
  for (let i = 0; i < 4; i++) {
    const cur = view(tv).current;
    const p = ps.find((x) => x.last['room:joined'].you.id === cur);
    if (i === 0) {
      act(p, 'clue', { text: '  ' }); await wait(120);
      check('an empty typed clue is refused', view(tv).current === cur && p.errors.length > 0);
    }
    if (p !== ch && !triedSecret) {
      triedSecret = true;
      act(p, 'clue', { text: view(p).secretWord }); await wait(120);
      check('a real player can not type the secret word', view(tv).current === cur);
    }
    // two typed clues, two said out loud
    act(p, 'clue', i % 2 ? { spoken: true } : { text: 'hint' + i }); await wait(120);
  }
  v = view(tv);
  check('TV shows typed clue words', v.players.filter((p) => p.clue && !p.clue.spoken && /^hint\d$/.test(p.clue.text)).length === 2);
  check('spoken clues show as said out loud (no word)', v.players.filter((p) => p.clue && p.clue.spoken && !p.clue.text).length === 2);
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
  check('accuse view carries the staged verdict', v.verdict && v.verdict.isCh === true && v.verdict.realCh === null && typeof v.accuseAt === 'number');
  await wait(8300);
  check('caught Chameleon gets to guess', view(tv).phase === 'guess' && view(ch).me.canGuess);
  const realIdx = view(ps.find((p) => p !== ch)).secret;
  act(ch, 'guess', { index: realIdx }); await wait(200);
  v = view(tv);
  check('right guess: Chameleon gets 1 point', v.phase === 'result' && v.outcome === 'guessed' && v.scoreboard.find((s) => s.id === chId).score === 1);
  tv.emit('game:action', { type: 'nextRound' }); await wait(200);
  check('next round starts with a new topic or word', view(tv).phase === 'reveal' && view(tv).round === 2);
  const waitState = (event, label, ready) => new Promise((resolve, reject) => {
    const finish = (state) => {
      if (!ready(state)) return;
      clearTimeout(timeout);
      tv.off(event, finish);
      resolve(state);
    };
    const timeout = setTimeout(() => {
      tv.off(event, finish);
      const state = tv.last[event];
      reject(new Error('Chameleon smoke: waiting for ' + label + ', last phase: ' +
        (state?.view?.phase || state?.phase || 'none') + '; recent errors: ' + tv.errors.join('; ')));
    }, 4500);
    tv.on(event, finish);
    finish(tv.last[event]);
  });
  const change = async (event, label, ready, send) => {
    const received = waitState(event, label, ready);
    send();
    return received;
  };
  await change('room:state', 'lobby', (d) => d?.phase === 'lobby', () => tv.emit('room:lobby'));
  await change('game:view', 'new round 1 reveal', (d) => d?.view?.phase === 'reveal' && d.view.round === 1,
    () => tv.emit('room:start'));
  const { view: clues } = await change('game:view', 'first clue giver', (d) => d?.view?.phase === 'clues' && ps.some((p) => p.last['room:joined'].you.id === d.view.current),
    () => tv.emit('game:action', { type: 'startClues' }));
  const cur = clues.current;
  const sp = ps.find((x) => x.last['room:joined'].you.id === cur);
  const { view: spoken } = await change('game:view', 'first spoken clue', (d) => d?.view?.phase === 'clues' && d.view.current && d.view.current !== cur,
    () => act(sp, 'clue', { spoken: true }));
  check('"I said it out loud" moves to the next player', spoken.players.find((p) => p.id === cur).clue?.spoken === true);
  const cur2 = spoken.current;
  const { view: skipped } = await change('game:view', 'TV advances clue giver', (d) => d?.view?.phase === 'clues' && d.view.current && d.view.current !== cur2,
    () => tv.emit('game:action', { type: 'advance' }));
  check('TV mode: Next player counts as said out loud', skipped.players.find((p) => p.id === cur2).clue?.spoken === true);
  tv.emit('room:lobby'); await wait(150);
  chameleonBots();
}

// Bots alone (no server): play whole games with the Test-page bot and check every phase shows up.
function chameleonBots() {
  const mod = require('../games/chameleon');
  const players = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, name: 'Bot ' + (i + 1), color: '#fff', connected: true }));
  const settings = {};
  mod.settings.forEach((s) => { settings[s.key] = s.default; });
  const seen = new Set();
  let finished = 0, moves = 0;
  for (let game = 0; game < 4; game++) {
    const timers = {};
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor, meta: mod.meta,
      fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
      setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } });
    const state = mod.setup(ctx(null));
    for (let step = 0; step < 4000 && state.phase !== 'over'; step++) {
      seen.add(state.phase);
      let acted = false;
      for (const p of players) {
        const actor = { id: p.id, name: p.name, isScreen: false, isHost: p.id === 'a', isController: p.id === 'a', isBot: true };
        const msg = mod.bot(state, p.id, ctx(actor));
        if (!msg) continue;
        try { mod.actions[msg.type](state, actor, msg, ctx(actor)); acted = true; moves++; break; } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) { const k = Object.keys(timers)[0]; if (!k) break; const fn = timers[k]; delete timers[k]; fn(state, ctx(null)); }
    }
    seen.add(state.phase);
    if (state.phase === 'over' && state.winners && state.winners.length) finished++;
  }
  check('bots alone play Chameleon to the end', finished === 4, moves + ' moves');
  const all = ['reveal', 'clues', 'discuss', 'vote', 'accuse', 'guess', 'result', 'over'];
  check('bots reach every Chameleon phase', all.every((ph) => seen.has(ph)), all.filter((ph) => !seen.has(ph)).join(' '));
}

// Bots alone (no server): play whole Monopoly games and check the bank
// reconciles after every move (cash + pot + destroyed - created is always
// $1,500 per player), the game ends with one winner, and trading, jail
// and cards all happen. Also a rigged bankruptcy: a broke player lands on
// a hotel and goes out.
// The board uses the standard Monopoly names, not invented ones.
function monopolyNames() {
  const fs = require('fs');
  const mod = require('../games/monopoly');
  const names = mod.BOARD.map((sp) => sp.name);
  const props = mod.BOARD.filter((sp) => sp.type === 'property');
  const cheapest = props.slice().sort((a, b) => a.price - b.price)[0];
  const rails = mod.BOARD.filter((sp) => sp.type === 'station').map((sp) => sp.name);
  const utils = mod.BOARD.filter((sp) => sp.type === 'utility').map((sp) => sp.name);
  const decks = mod.BOARD.filter((sp) => sp.type === 'chance' || sp.type === 'chest').map((sp) => sp.name);
  check('Monopoly board has 40 standard spaces (GO to Boardwalk)', mod.BOARD.length === 40 && names[0] === 'GO' && names[39] === 'Boardwalk', names[0] + ' … ' + names[39]);
  check('Boardwalk and Park Place exist', names.includes('Boardwalk') && names.includes('Park Place'));
  check('Mediterranean Avenue is the cheapest street', cheapest.name === 'Mediterranean Avenue' && cheapest.price === 60, cheapest.name + ' $' + cheapest.price);
  check('the four standard railroads exist', ['Reading Railroad', 'Pennsylvania Railroad', 'B&O Railroad', 'Short Line'].every((n) => rails.includes(n)), rails.join(', '));
  check('the two standard utilities exist', utils.includes('Electric Company') && utils.includes('Water Works'), utils.join(', '));
  check('Chance and Community Chest decks exist', decks.filter((n) => n === 'Chance').length === 3 && decks.filter((n) => n === 'Community Chest').length === 3, decks.join(', '));
  const old = ['Taco Truck Alley', 'Pizza Slice Place', 'Bubble Tea Bar', 'Donut Den', 'Cupcake Corner', 'Arcade Alley', 'Karaoke Bar', 'Bowling Lane', 'Mini Golf Course', 'Trampoline Park', 'Escape Room', 'Movie Night Cinema', 'Concert Hall', 'Rooftop Bar', 'Ski Lodge', 'Beach Shack', 'Theme Park', 'Spa Retreat', 'Golf Club', 'Vineyard', 'Penthouse Suite', 'Private Island', 'Pizza Express', 'Taco Train', 'Sushi Express', 'Rocket Station', 'Wi-Fi Company', 'Power Plant', 'Snack Tax', 'Start Line', 'Wild Card', 'Lucky Dip'];
  const src = fs.readFileSync(path.join(__dirname, '..', 'games', 'monopoly.js'), 'utf8')
    + fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'monopoly.js'), 'utf8');
  const leftovers = old.filter((n) => src.includes(n));
  check('no invented Monopoly names remain (Wild Card / Lucky Dip gone)', leftovers.length === 0, leftovers.join(', '));
}

// Catan themes rename the resources and the robber everywhere the players read them, and change no rules.
function catanThemes() {
  const mod = require('../games/colonists');
  const { THEMES } = require('../games/data/colonists-themes');
  const opt = mod.settings.find((x) => x.key === 'theme');
  check('Catan has a theme setting with every built theme', opt && Object.keys(THEMES).every((id) => opt.options.some((o) => o.value === id)), opt && opt.options.map((o) => o.value).join(' '));
  const players = ['a', 'b', 'c'].map((id, i) => ({ id, name: 'P' + (i + 1) }));
  for (const id of Object.keys(THEMES)) {
    const settings = {};
    mod.settings.forEach((x) => { settings[x.key] = x.default; });
    settings.theme = id; settings.timer = 0;
    const ctx = { players, settings, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} };
    const s = mod.setup(ctx);
    const v = mod.view(s, { id: 'tv' }, ctx);
    const names = Object.values(THEMES[id].res).map((r) => r[0]);
    const ok = v.theme && v.theme.id === id && names.every((nm, k) => v.theme.names[['wood', 'brick', 'sheep', 'wheat', 'ore'][k]] === nm) && v.theme.robber === THEMES[id].robber;
    check('Catan ' + id + ' theme reaches the view', ok);
    // finish setup with the bots, then try a road with an empty hand: the error names the themed resources
    for (let k = 0; k < 200 && s.phase === 'setup'; k++) {
      for (const p of players) { const a = mod.bot(s, p.id, ctx); if (a) { try { mod.actions[a.type](s, p, a, ctx); } catch (e) { /* next */ } } }
    }
    const pid = s.turn && s.turn.pid;
    let msg = '';
    if (pid) {
      s.turn.step = 'main';
      Object.keys(s.ps[pid].hand).forEach((r) => { s.ps[pid].hand[r] = 0; });
      for (let e = 0; e < 80 && !/costs/.test(msg); e++) { try { mod.actions.road(s, { id: pid }, { edge: e }, ctx); } catch (er) { msg = er.message; } }
    }
    const want = THEMES[id].res.wood[0] + '.*' + THEMES[id].res.brick[0];
    check('Catan ' + id + ' costs use the theme words', new RegExp(want, 'i').test(msg), msg);
  }
}

function monopolyBots() {
  const mod = require('../games/monopoly');
  const players = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: 'Bot ' + (i + 1), color: '#fff', emoji: '😎', connected: true }));
  const settings = {};
  mod.settings.forEach((s) => { settings[s.key] = s.default; });
  const ctx = (actor) => ({
    mode: 'tv', settings, players, actor, meta: mod.meta,
    fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
    setTimer() {}, clearTimer() {}
  });
  const shuffled = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  let finished = 0, trades = 0, jails = 0, cards = 0, moves = 0, bankrupts = 0;
  for (let game = 0; game < 3; game++) {
    const state = mod.setup(ctx(null));
    const expectTotal = 1500 * players.length;
    for (let step = 0; step < 20000 && state.phase !== 'over'; step++) {
      if (state.lastCard) cards++;
      let acted = false;
      for (const p of shuffled(players)) {
        const actor = { id: p.id, name: p.name, isScreen: false, isHost: p.id === 'a', isController: p.id === 'a', isBot: true };
        let msg = null;
        try { msg = mod.bot(state, p.id, ctx(actor)); } catch (e) { throw e; }
        if (!msg) continue;
        if (msg.type === 'offer') trades++;
        if (msg.type === 'respondTrade' && msg.answer === 'accept') trades++;
        try { mod.actions[msg.type](state, actor, msg, ctx(actor)); acted = true; moves++; break; }
        catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) break;
      if (state.players[state.turn.pid] && state.players[state.turn.pid].inJail) jails++;
      // Bank check after every move.
      const cash = state.order.reduce((a, pid) => a + state.players[pid].money, 0);
      if (cash + state.pot + state.ledger.destroyed - state.ledger.created !== expectTotal) {
        throw new Error('Monopoly money mismatch: cash=' + cash + ' pot=' + state.pot + ' created=' + state.ledger.created + ' destroyed=' + state.ledger.destroyed);
      }
    }
    if (state.phase === 'over' && state.winners && state.winners.length === 1) finished++;
    bankrupts += state.order.filter((pid) => state.players[pid].bankrupt).length;
  }
  check('bots alone play Monopoly to the end (3 games, 1 winner each)', finished === 3, moves + ' moves');
  check('Monopoly bots trade with each other', trades >= 3, trades + ' offers/accepts');
  check('Monopoly bots land in Jail', jails > 0, jails + ' jail turns');
  check('Monopoly bots draw Chance / Community Chest cards', cards > 0, cards + ' card turns');
  // Rigged bankruptcy.
  const st = mod.setup(ctx(null));
  const actor = { id: 'a', name: 'Pa', isScreen: false, isHost: true, isController: true, isBot: true };
  st.owner[39] = 'b'; st.houses[39] = 5; st.owner[37] = 'b';
  let bankrupt = false;
  for (let i = 0; i < 400 && !bankrupt; i++) {
    st.players['a'].money = 5; st.players['a'].pos = 37;
    st.turn = { pid: 'a', step: 'roll', doubles: 0, lastDice: null, pendingBuy: null };
    try { mod.actions.roll(st, actor, {}, ctx(actor)); } catch (e) { if (!e.isGameError) throw e; }
    if (st.players['a'].bankrupt) bankrupt = true;
    else if (st.turn.step === 'buy') { try { mod.actions.pass(st, actor, {}, ctx(actor)); } catch (e) { /* ignore */ } }
  }
  check('a broke player landing on a hotel goes bankrupt (game continues with the rest)', bankrupt && st.players['a'].bankrupt && st.phase === 'play' && st.owner[39] === 'b');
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
  // wait for the server to answer (it can take a couple of seconds on a slow machine), up to 15 s
  for (let i = 0; i < 60; i++) {
    const up = await new Promise((r) => require('http').get(URL + '/', (res) => { res.resume(); r(true); }).on('error', () => r(false)));
    if (up) break;
    await wait(250);
  }
  let ctx;
  try { ctx = await rooms(); await codenames(ctx); await chameleon(ctx); monopolyNames(); catanThemes(); monopolyBots(); await phonesOnly(); }
  catch (e) { failed++; console.log('FAIL crashed: ' + (e.stack || e.message)); }
  if (ctx) [ctx.tv, ...ctx.ps].forEach((c) => c.close());
  server.kill();
  console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
  process.exit(failed ? 1 : 0);
})();
