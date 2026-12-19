// Live settings: the host changes a game's look or theme mid-game. Run with: node test/live.js
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');
const waitForRoomState = require('./helpers/wait-for-room-state');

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

const GAMES_DIR = path.join(__dirname, '..', 'games');
function liveDefs() {
  const fs = require('fs');
  const out = {};
  fs.readdirSync(GAMES_DIR).filter((f) => /^[a-z]+\.js$/.test(f)).forEach((f) => {
    const m = require(path.join(GAMES_DIR, f));
    if (!m.meta || !m.settings) return;
    const live = m.settings.filter((d) => d.live);
    if (live.length) out[f.replace('.js', '')] = { mod: m, live };
  });
  return out;
}
const live = (s, key, value) => s.emit('room:live', { key, value });

function unitChecks() {
  const defs = liveDefs();
  const want = ['codenames', 'chameleon', 'quiplash', 'wavelength', 'justone', 'taboo', 'quiznight', 'witsbets', 'secret', 'werewolf', 'cribbage', 'holdem', 'president', 'monopoly', 'colonists'];
  check('every themed game has a live look or theme', want.every((g) => defs[g]), Object.keys(defs).join(','));
  check('live settings are nonempty pick-one lists with valid defaults', Object.values(defs).every((d) =>
    d.live.every((x) => x.type === 'select' && x.options.length > 0 && x.options.some((o) => o.value === x.default))));
  const tableOptions = (g) => defs[g].live.find((x) => x.key === 'table').options.map((o) => o.value).join(',');
  check('Cribbage only offers Maple & Felt', tableOptions('cribbage') === 'maple-felt');
  check('President only offers Apex Relay and Press Box', tableOptions('president') === 'relay,press');
  check('Poker only offers Pavilion', tableOptions('holdem') === 'club-oval');
  // A game whose state holds its theme follows a live change in liveSetting().
  [['secret', 'theme', 'alien'], ['werewolf', 'theme', null], ['president', 'table', 'press']].forEach(([g, key, v]) => {
    const d = defs[g]; const def = d.live.find((x) => x.key === key);
    const val = v || def.options.find((o) => o.value !== def.default).value;
    const st = { theme: def.default, table: def.default };
    const out = d.mod.liveSetting(st, key, val, {});
    check(g + ' liveSetting follows the new ' + key, out && out[key] === val);
  });
  // Monopoly keeps every deed and house where it was; only the names change.
  const mono = defs.monopoly.mod;
  const ms = { theme: 'classic', names: [], owner: { 1: 'a' }, houses: { 1: 2 }, log: [], logSeq: 0 };
  const mo = mono.liveSetting(ms, 'theme', 'hawley', {});
  check('monopoly liveSetting renames the board and keeps deeds', mo.theme === 'hawley' && mo.names[1] === 'The Trailer Park' && mo.owner[1] === 'a' && mo.houses[1] === 2);
  // Catan keeps the board, hands and turn; only names and looks change.
  const cm = defs.colonists.mod;
  const cset = {}; cm.settings.forEach((x) => { cset[x.key] = x.default; }); cset.timer = 0;
  const cps = [0, 1, 2].map((i) => ({ id: 'p' + i, name: 'P' + i, color: '#999', connected: true }));
  const cctx = { mode: 'tv', settings: cset, players: cps, actor: null, fail(m) { throw new Error(m); }, win() {}, setTimer() {}, clearTimer() {} };
  const cs = cm.setup(cctx), board = JSON.stringify([cs.geo, cs.res, cs.num]);
  const cout = cm.liveSetting(cs, 'theme', 'golf', cctx);
  check('colonists liveSetting follows the new theme', cout && cout.theme === 'golf' && cm.view(cout, { id: 'tv' }, cctx).theme.names.brick === 'Bunker sand' && JSON.stringify([cs.geo, cs.res, cs.num]) === board);
}

async function codenames() {
  const { tv, ann, ben } = await room('codenames', 2);
  live(tv, 'look', 'neon'); await wait(200);
  check('lobby: live change is ignored (the lobby has its own settings)', tv.last['room:state'].settings.look !== 'neon');
  tv.emit('room:start'); await wait(500);
  const host = tv.last['room:state'].hostId;
  const annId = ann.last['room:joined'].you.id;
  const [h, g] = host === annId ? [ann, ben] : [ben, ann];
  live(g, 'look', 'neon'); await wait(200);
  check('a guest phone can not change the look', tv.last['room:state'].settings.look !== 'neon');
  let views = 0; g.on('game:view', () => { views++; });
  live(h, 'look', 'neon'); await wait(250);
  check('host phone changes the look mid-game', tv.last['room:state'].settings.look === 'neon' && g.last['room:state'].settings.look === 'neon');
  check('every phone redraws at once', views >= 1, 'views ' + views);
  live(tv, 'look', 'blueprint'); await wait(200);
  check('the TV menu changes it too', tv.last['room:state'].settings.look === 'blueprint');
  live(tv, 'look', 'nope'); await wait(150);
  check('an unknown look is ignored', tv.last['room:state'].settings.look === 'blueprint');
  live(tv, 'timer', 60); await wait(150);
  check('a setting that is not live can not change mid-game', !tv.last['room:state'].settings.timer);
  check('the game goes on (still playing)', tv.last['room:state'].phase === 'playing' && !!g.last.view);
  [tv, ann, ben].forEach((s) => s.close());
}

async function secretTheme() {
  const { tv, ann, ben } = await room('secret', 3, { nightTimer: 0 });
  tv.emit('room:start'); await wait(700);
  const before = ann.last.view && ann.last.view.themeId;
  live(tv, 'theme', 'alien'); await wait(300);
  check('Secret Hitler: theme switches mid-game, names and words follow', before === 'hitler' && ann.last.view.themeId === 'alien' && ben.last.view.themeId === 'alien', before + ' -> ' + (ann.last.view && ann.last.view.themeId));
  check('Secret Hitler: room settings show the new theme', tv.last['room:state'].settings.theme === 'alien');
  [tv, ann, ben].forEach((s) => s.close());
}

async function werewolfTheme() {
  const { tv, ann, ben } = await room('werewolf', 4);
  tv.emit('room:start'); await wait(700);
  const opts = require(path.join(GAMES_DIR, 'werewolf.js')).settings.find((d) => d.key === 'theme').options;
  const to = opts.find((o) => o.value !== ann.last.view.themeId).value;
  live(tv, 'theme', to); await wait(300);
  check('Werewolf: theme switches mid-game', ann.last.view.themeId === to, to);
  [tv, ann, ben].forEach((s) => s.close());
}

async function monopolyBoard() {
  const { tv, ann, ben } = await room('monopoly', 1);
  tv.emit('room:start'); await wait(700);
  const before = ann.last.view && ann.last.view.theme && ann.last.view.theme.id;
  live(tv, 'theme', 'fm'); await wait(300);
  const v = ann.last.view, other = ben.last.view;
  const firstProperty = 'Moorhead Center Mall';
  check('Monopoly: board switches mid-game, names follow', before === 'classic' &&
    v?.theme?.id === 'fm' && v.board[1].name === firstProperty &&
    other?.theme?.id === 'fm' && other.board[1].name === firstProperty,
    before + ' -> ' + v?.theme?.id + ', ' + v?.board?.[1]?.name + ' / ' + other?.board?.[1]?.name);
  [tv, ann, ben].forEach((s) => s.close());
}

// A room:look on the same TV connection is a barrier: on both phones
// its fresh state arrives after any preceding room:live processing.
function cardLook(tv, phones, skin, cleanAppearance) {
  const states = phones.map((phone) => waitForRoomState(phone, (r) =>
    r.skin === skin && (!cleanAppearance || r.cleanAppearance === cleanAppearance), () => {},
    'card room ' + skin + (cleanAppearance ? ' ' + cleanAppearance : '')));
  tv.emit('room:look', { skin, cleanAppearance });
  return Promise.all(states);
}

async function cribbageTable() {
  const { tv, ann, ben } = await room('cribbage', 0, { table: 'lodge' });
  const phones = [ann, ben];
  try {
    const start = phones.map((phone) => waitForRoomState(phone, (r) => r.phase === 'playing', () => {}, 'Cribbage start'));
    tv.emit('room:start');
    const states = await Promise.all(start);
    check('Cribbage: retired lobby table stays Maple & Felt', states.every((r) => r.settings.table === 'maple-felt'));
    live(tv, 'table', 'lodge');
    const dark = await cardLook(tv, phones, 'clean', 'dark');
    const light = await cardLook(tv, phones, 'clean', 'light');
    const themed = await cardLook(tv, phones, 'themed');
    check('Cribbage: retired table ignored and Clean Dark, Light and Themed stay in the same game',
      [...dark, ...light, ...themed].every((r) => r.phase === 'playing' && r.settings.table === 'maple-felt') &&
      phones.every((p) => p.last.view?.table === 'maple-felt'));
  } finally { [tv, ...phones].forEach((s) => s.close()); }
}

async function pokerTable() {
  const { tv, ann, ben } = await room('holdem', 0, { table: 'sage' });
  const phones = [ann, ben];
  try {
    const start = phones.map((phone) => waitForRoomState(phone, (r) => r.phase === 'playing', () => {}, 'Poker start'));
    tv.emit('room:start');
    const states = await Promise.all(start);
    check('Poker: retired lobby table stays Pavilion', states.every((r) => r.settings.table === 'club-oval'));
    live(tv, 'table', 'sage');
    live(tv, 'table', 'neon');
    const dark = await cardLook(tv, phones, 'clean', 'dark');
    const themed = await cardLook(tv, phones, 'themed');
    check('Poker: retired tables ignored; matches TV and joined phones across Looks',
      [...dark, ...themed].every((r) => r.phase === 'playing' && r.settings.table === 'club-oval') &&
      phones.every((p) => p.last.view?.table === 'club-oval'));
  } finally { [tv, ...phones].forEach((s) => s.close()); }
}

async function presidentTable() {
  const { tv, ann, ben } = await room('president', 1, { table: 'midnight' });
  const phones = [ann, ben];
  try {
    const start = phones.map((phone) => waitForRoomState(phone, (r) => r.phase === 'playing', () => {}, 'President start'));
    tv.emit('room:start');
    const states = await Promise.all(start);
    check('President: retired lobby table stays Apex Relay', states.every((r) => r.settings.table === 'relay'));
    const views = phones.map((phone) => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { phone.off('game:view', onView); reject(new Error('No President Press Box view')); }, 3500);
      function onView(d) {
        if (d.view?.table !== 'press') return;
        clearTimeout(timeout);
        phone.off('game:view', onView);
        resolve(d.view);
      }
      phone.on('game:view', onView);
    }));
    live(tv, 'table', 'press');
    await Promise.all(views);
    check('President: Apex Relay switches to Press Box on both phones mid-game',
      phones.every((p) => p.last.view?.table === 'press' && p.last['room:state'].settings.table === 'press'));
    live(tv, 'table', 'midnight');
    live(tv, 'table', 'not-a-table');
    const dark = await cardLook(tv, phones, 'clean', 'dark');
    const themed = await cardLook(tv, phones, 'themed');
    check('President: invalid and retired tables ignored, Press Box survives Clean Dark and back',
      [...dark, ...themed].every((r) => r.phase === 'playing' && r.settings.table === 'press') &&
      phones.every((p) => p.last.view?.table === 'press'));
  } finally { [tv, ...phones].forEach((s) => s.close()); }
}

(async () => {
  unitChecks();
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, AWAY_MS: '60000' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let errs = '';
  srv.stderr.on('data', (d) => { errs += d; });
  await wait(900);
  try {
    await codenames();
    await secretTheme();
    await werewolfTheme();
    await cribbageTable();
    await presidentTable();
    await pokerTable();
    await monopolyBoard();
  } catch (e) { check('test ran without throwing', false, e.stack); }
  check('server logged no errors', !errs.trim(), errs.slice(0, 400));
  srv.kill();
  console.log(failed ? 'FAILED ' + failed + ' of ' + (passed + failed) : 'ALL OK, ' + passed + ' passed');
  process.exit(failed ? 1 : 0);
})();
