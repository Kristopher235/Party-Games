// Party Games server: rooms, players, lobby, and a small engine that runs game modules.
// Each game lives in games/<id>.js (rules) and public/games/<id>.js (screens).
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { id: makeId, GameError } = require('./games/_util');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
// A player who drops out of a LOBBY keeps their seat this long. In a running game the seat is kept
// until the game ends or the host removes them.
const HOLD_MS = process.env.HOLD_MS !== undefined ? parseInt(process.env.HOLD_MS, 10) : 180000;
// Host who drops for this long hands host to the next connected player.
const HOST_PASS_MS = process.env.HOST_PASS_MS !== undefined ? parseInt(process.env.HOST_PASS_MS, 10) : 60000;
const MAX_PLAYERS = 16;
const io = new Server(server, {
  // Reconnects resume through room:resume with a seat token and receive a fresh
  // authorized snapshot. Do not replay transport subscriptions or private game views.
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

// ---------------------------------------------------------------- game modules
// Every games/*.js file in GAME_ORDER is a game. To add a game, drop a file in games/
// and a matching public/games/<id>.js + .css for its screens, then add its id here.
// Files in games/ that are NOT in GAME_ORDER stay on disk (unwired): they are
// never loaded, never listed, and can never be picked or started.
const GAME_ORDER = ['quiplash', 'codenames', 'chameleon', 'wavelength', 'secret', 'colonists', 'justone', 'quiznight', 'witsbets', 'taboo', 'fibbage', 'monopoly', 'werewolf', 'cribbage', 'holdem', 'president'];
const GAMES = {};
fs.readdirSync(path.join(__dirname, 'games'))
  .filter((f) => f.endsWith('.js') && !f.startsWith('_'))
  .forEach((f) => {
    try {
      const mod = require('./games/' + f);
      if (mod.meta && mod.meta.id && GAME_ORDER.includes(mod.meta.id)) GAMES[mod.meta.id] = mod;
    } catch (e) {
      console.error('Game failed to load:', f, e.message);
    }
  });
const COMING_SOON = [];
// Home page sections, in order. A game says where it goes with meta.section
// (one of these ids); otherwise SECTION_OF below places it, and anything
// unknown lands in 'party'. A section with no games is never shown, so new
// sections (like 'cards') can be listed before their games exist.
const SECTIONS = [
  { id: 'party', name: 'Party games', emoji: '🎉', blurb: 'Big groups. Quick laughs. Easy to learn.' },
  { id: 'words', name: 'Words and clues', emoji: '💡', blurb: 'Give clues, guess words, read minds.' },
  { id: 'hidden', name: 'Hidden roles', emoji: '🕵️', blurb: 'Someone is lying. Find them.' },
  { id: 'cards', name: 'Card games', emoji: '🃏', blurb: 'Classic card games with a shared table.' },
  { id: 'board', name: 'Board games', emoji: '🎲', blurb: 'Longer games with a board on the TV.' }
];
const SECTION_OF = {
  quiplash: 'party', fibbage: 'party', quiznight: 'party', witsbets: 'party',
  codenames: 'words', justone: 'words', taboo: 'words', wavelength: 'words',
  chameleon: 'hidden', secret: 'hidden', werewolf: 'hidden',
  cribbage: 'cards', holdem: 'cards', president: 'cards', euchre: 'cards', hearts: 'cards', spoons: 'cards',
  colonists: 'board', monopoly: 'board'
};
// "New" ribbons are off (Kris, Dec 15). Kept as a switch: list ids here to bring one back.
const NEW_IDS = [];
const sectionOf = (m) => (SECTIONS.some((x) => x.id === m.section) ? m.section : SECTION_OF[m.id] || 'party');
function publicGameList() {
  const ids = Object.keys(GAMES).sort((a, b) => {
    const ia = GAME_ORDER.indexOf(a), ib = GAME_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  }).filter((id) => GAME_ORDER.includes(id));
  return ids.map((gid) => { const m = GAMES[gid].meta; return Object.assign({}, m, { section: sectionOf(m), isNew: NEW_IDS.includes(gid), settings: GAMES[gid].settings || [] }); });
}
function defaultSettings(gid) {
  const out = {};
  (GAMES[gid].settings || []).forEach((s) => { out[s.key] = s.default; });
  return out;
}
// Only accept setting values the schema allows.
function cleanSettings(gid, values, current) {
  const next = Object.assign({}, current);
  (GAMES[gid].settings || []).forEach((s) => {
    if (!values || !(s.key in values)) return;
    const v = values[s.key];
    if (s.type === 'select') { if (s.options.some((o) => String(o.value) === String(v))) next[s.key] = s.options.find((o) => String(o.value) === String(v)).value; }
    else if (s.type === 'multi') {
      // Checkbox group: keep only valid option values. Nothing checked resets
      // to the setting default, so a game never ends up with an empty pool.
      const arr = Array.isArray(v) ? v.map(String) : (v == null || v === '' ? [] : [String(v)]);
      const valid = [...new Set(arr.filter((x) => s.options.some((o) => String(o.value) === x)))];
      next[s.key] = valid.length ? valid.map((x) => s.options.find((o) => String(o.value) === x).value) : s.default.slice();
    }
    else if (s.type === 'toggle') next[s.key] = !!v;
    else if (s.type === 'number') { const n = Number(v); if (Number.isFinite(n)) next[s.key] = Math.min(s.max, Math.max(s.min, Math.round(n))); }
    else if (s.type === 'text' || s.type === 'words') next[s.key] = String(v || '').slice(0, s.maxLength || 4000);
  });
  return next;
}

// ---------------------------------------------------------------- http
// ---------------------------------------------------------------- fast loading
// The home page pulls in every game's script and styles (about 2 MB). Three things keep that quick:
// 1. Text files (js, css, svg, json, html) go out compressed (brotli or gzip, built into Node, no extra package).
//    A compressed copy is kept in memory, so each file is only squeezed once.
// 2. index.html links each file as /games/x.js?v=<size-time>. A link with ?v= can be cached by the browser
//    for a year, because a changed file gets a new ?v=. index.html itself is always checked again.
// 3. Files without ?v= (three.js, test pages) are cached but checked each time (a quick 304 when unchanged).
const zlib = require('zlib');
const PUBLIC_DIR = path.join(__dirname, 'public');
const TEXT_TYPES = { '.js': 'application/javascript; charset=UTF-8', '.mjs': 'application/javascript; charset=UTF-8', '.css': 'text/css; charset=UTF-8', '.html': 'text/html; charset=UTF-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=UTF-8' };
const ZIPPED = new Map(); // file|variant|enc -> { tag, buf }
function pickEncoding(req) {
  const ae = String(req.headers['accept-encoding'] || '');
  return /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : null;
}
function squeeze(file, st, body, enc, variant) {
  const tag = st.size + '-' + st.mtimeMs;
  const key = file + '|' + variant + '|' + enc;
  const hit = ZIPPED.get(key);
  if (hit && hit.tag === tag) return hit.buf;
  const buf = enc === 'br'
    ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } })
    : zlib.gzipSync(body, { level: 9 });
  ZIPPED.set(key, { tag, buf });
  return buf;
}
// Send a text file (or a body built from one), compressed when the browser can take it.
function sendText(req, res, file, st, body, cache, variant = '') {
  const etag = 'W/"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + (body ? '-' + body.length.toString(36) : '') + variant + '"';
  res.set('Vary', 'Accept-Encoding');
  res.set('Cache-Control', cache);
  res.set('ETag', etag);
  res.type(TEXT_TYPES[path.extname(file)] || 'application/octet-stream');
  if (req.headers['if-none-match'] === etag) return res.status(304).end();
  body = body || fs.readFileSync(file);
  const enc = body.length > 1024 ? pickEncoding(req) : null;
  if (enc) { res.set('Content-Encoding', enc); body = squeeze(file, st, body, enc, variant); }
  res.set('Content-Length', body.length);
  return req.method === 'HEAD' ? res.end() : res.end(body);
}
// index.html with ?v= on every local script and style, so browsers can keep them.
function versioned(html) {
  return html.replace(/((?:href|src)=")(\/(?:css|js|games|vendor)\/[^"?#]+\.(?:css|js))"/g, (m, pre, url) => {
    try { const st = fs.statSync(path.join(PUBLIC_DIR, url)); return pre + url + '?v=' + st.size.toString(36) + Math.floor(st.mtimeMs).toString(36) + '"'; }
    catch (e) { return m; }
  });
}
// Direct phone joins do not need the home page's full library of game illustrations.
function phoneJoinPage(html) {
  const assets = [];
  const thin = html.replace(/<link rel="stylesheet" href="(\/games\/[^"]+\.css(?:\?v=[a-z0-9]+)?)">|<script src="(\/games\/[^"]+\.js(?:\?v=[a-z0-9]+)?)"><\/script>/g,
    (_, css, js) => { assets.push(css || js); return ''; });
  // Only paths from our static HTML, never query parameters or room data.
  return thin.replace('<!-- PHONE_GAME_ASSETS -->', '<script type="application/json" id="phone-game-assets">' + JSON.stringify(assets).replace(/</g, '\\u003c') + '</script>');
}
function sendIndex(req, res) {
  const file = path.join(PUBLIC_DIR, 'index.html');
  const st = fs.statSync(file);
  const html = versioned(fs.readFileSync(file, 'utf8'));
  // Match the app's boot order. Actual TV and phone-host shortcuts keep the original eager path.
  const host = (req.query.autoscreen === '1' || req.query.autophones === '1') && req.query.game;
  const phone = !host && (req.path.toLowerCase() === '/join' ||
    (typeof req.query.room === 'string' && /[a-z]/i.test(req.query.room)) ||
    (req.query.seat && req.query.token));
  const body = Buffer.from(phone ? phoneJoinPage(html) : html);
  return sendText(req, res, file, st, body, 'no-cache', phone ? '-join' : '');
}
app.get(['/', '/index.html', '/join'], sendIndex);
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (!TEXT_TYPES[path.extname(req.path)]) return next();
  let rel;
  try { rel = decodeURIComponent(req.path); } catch (e) { return next(); }
  if (rel.split('/').some((s) => s.startsWith('.'))) return next();
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return next();
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return next();
    sendText(req, res, file, st, null, req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
  });
});
// Phones land on /join from the QR code. Same page; the client sees the path and shows the join screen.
// Songs and sound effects: kept for a day, so a game night doesn't ask for every file again.
app.use('/audio', express.static(path.join(PUBLIC_DIR, 'audio'), { maxAge: '1d' }));
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));
app.get('/health', (req, res) => res.json({ ok: true, rooms: rooms.size }));
// Games that live on a friend's own site would go here (hub shows a tile that opens it in a new tab). Empty for now.
const EXTERNAL = [];
app.get('/api/games', (req, res) => res.json({ games: publicGameList(), sections: SECTIONS, comingSoon: COMING_SOON, external: EXTERNAL, emojis: EMOJIS, colors: COLORS }));

// QR code that sends phones to /join with the room code filled in.
// On the live site this is just https://<your-site>/join?room=CODE.
// When the server runs on a laptop the page is "localhost", which means nothing to a phone,
// so only then we swap in the laptop's Wi-Fi address.
function lanIp() {
  const nets = os.networkInterfaces();
  const found = [];
  for (const name of Object.keys(nets)) {
    for (const n of nets[name]) if (n.family === 'IPv4' && !n.internal) found.push(n.address);
  }
  return found.find((a) => a.startsWith('192.168.')) || found.find((a) => a.startsWith('10.')) || found[0] || null;
}
function joinBase(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  let host = req.get('host') || ('localhost:' + PORT);
  if (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) && lanIp()) host = lanIp() + ':' + (host.split(':')[1] || PORT);
  return { proto, host };
}
app.get('/qr/:code.svg', async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const { proto, host } = joinBase(req);
  const svg = await QRCode.toString(proto + '://' + host + '/join?room=' + code, {
    type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14112b', light: '#ffffff' }
  });
  res.type('image/svg+xml').set('Cache-Control', 'no-store').send(svg);
});
// Sound files: public/audio/sfx/<name>.mp3 (+ sfx/<gameId>/<name>.mp3 per-game versions) and public/audio/music/<mood>/*.mp3 (loose files in music/ count as "lobby").
const AUDIO_RE = /\.(mp3|ogg|m4a)$/i;
const MUSIC_PLAYLISTS = require('./public/audio/music-playlists.json');
function listAudio() {
  const base = path.join(__dirname, 'public', 'audio');
  const out = { sfx: {}, moods: {} };
  const list = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return []; } };
  list(path.join(base, 'sfx')).forEach((f) => {
    if (f.isFile() && AUDIO_RE.test(f.name)) out.sfx[f.name.replace(AUDIO_RE, '')] = '/audio/sfx/' + encodeURIComponent(f.name);
    // sfx/<gameId>/<name>.mp3: that game's own version of a sound, listed as "<gameId>/<name>"
    if (f.isDirectory()) list(path.join(base, 'sfx', f.name)).forEach((x) => {
      if (x.isFile() && AUDIO_RE.test(x.name)) out.sfx[f.name + '/' + x.name.replace(AUDIO_RE, '')] = '/audio/sfx/' + encodeURIComponent(f.name) + '/' + encodeURIComponent(x.name);
    });
  });
  list(path.join(base, 'music')).forEach((f) => {
    if (f.isFile() && AUDIO_RE.test(f.name)) (out.moods.lobby = out.moods.lobby || []).push('/audio/music/' + encodeURIComponent(f.name));
    if (f.isDirectory()) {
      const tracks = list(path.join(base, 'music', f.name)).filter((x) => x.isFile() && AUDIO_RE.test(x.name)).map((x) => '/audio/music/' + encodeURIComponent(f.name) + '/' + encodeURIComponent(x.name));
      if (tracks.length) out.moods[f.name] = (out.moods[f.name] || []).concat(tracks);
    }
  });
  // Closed pools let the same licensed file work in other situations without rejoining an opted-out pool.
  const available = new Set(Object.values(out.moods).flat());
  out.playlists = Object.fromEntries(Object.entries(MUSIC_PLAYLISTS).map(([mood, paths]) =>
    [mood, [...new Set(paths.map((p) => '/audio/music/' + p.split('/').map(encodeURIComponent).join('/')).filter((p) => available.has(p)))]]));
  return out;
}
app.get('/api/audio', (req, res) => res.json(listAudio()));
app.get('/api/music', (req, res) => res.json({ tracks: listAudio().playlists.lobby || [] }));
app.get('/api/join-info', (req, res) => res.json({ host: joinBase(req).host }));
// What a join screen needs before joining: is a game already in progress?
app.get('/api/room/:code', (req, res) => {
  const room = rooms.get(String(req.params.code || '').trim().toUpperCase());
  if (!room) return res.json({ found: false });
  const g = room.gameId && GAMES[room.gameId] ? GAMES[room.gameId].meta : null;
  // Who is in, so the join screen can show "Kris, Mom and 2 more are here".
  const who = room.players.slice(0, 8).map((p) => ({ name: p.name, emoji: p.emoji, color: p.color }));
  res.json({ found: true, phase: room.phase, game: g ? g.name : null, gameId: g ? g.id : null, players: room.players.length, who });
});

// ---------------------------------------------------------------- rooms
const rooms = new Map();
const COLORS = ['#ff5a6e', '#3d8bff', '#2fd27a', '#ffb627', '#a66bff', '#ff6bc6', '#168778', '#ff8a3d', '#9ad83a', '#29c5f6', '#e2e2e2', '#c58b5b', '#ff4d4d', '#5056c7', '#4fe3c1', '#ffd84d'];

const EMOJIS = ['😎', '🤠', '👽', '🤖', '🐸', '🦊', '🐼', '🐯', '🦄', '🐙', '🦖', '🍕', '🌮', '🔥', '⭐', '🎸', '🚀', '💀', '🤡', '🐶', '🐱', '🐵', '🐲', '🐧'];
// Emoji + color picked on the join screen. A color someone else has is swapped for a free one.
function applyLook(room, p, look) {
  look = look || {};
  if (EMOJIS.includes(look.emoji)) p.emoji = look.emoji;
  if (!p.emoji) p.emoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
  if (COLORS.includes(look.color) && !room.players.some((x) => x !== p && x.color === look.color)) p.color = look.color;
}
function makeCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
  } while (rooms.has(code));
  return code;
}
function cleanName(name) {
  return String(name || '').replace(/[<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, 16);
}
function nextColor(room) {
  const used = new Set(room.players.map((p) => p.color));
  return COLORS.find((c) => !used.has(c)) || COLORS[room.players.length % COLORS.length];
}
function getPlayer(room, pid) { return room.players.find((p) => p.id === pid); }
function getScreen(room, sid) { return room.screens.find((s) => s.id === sid); }

// Who is this socket in its room?
function whoIs(socket) {
  const room = rooms.get(socket.data.code);
  if (!room) return { room: null };
  if (socket.data.screenId) {
    const scr = getScreen(room, socket.data.screenId);
    if (scr && scr.socketId === socket.id) return { room, screen: scr, actor: { id: scr.id, name: 'TV', isScreen: true, isHost: false, isController: true } };
  }
  if (socket.data.pid) {
    const p = getPlayer(room, socket.data.pid);
    if (p && p.socketId === socket.id) {
      const isHost = room.hostId === p.id;
      return { room, player: p, actor: { id: p.id, name: p.name, color: p.color, isScreen: false, isHost, isController: isHost } };
    }
  }
  return { room: null };
}
function clearBinding(socket) {
  if (socket.data.code) socket.leave(socket.data.code);
  socket.data.code = null;
  socket.data.pid = null;
  socket.data.screenId = null;
}

function roomState(room) {
  return {
    code: room.code,
    mode: room.mode,
    phase: room.phase,
    gameId: room.gameId,
    hostId: room.hostId,
    skin: room.skin, board3d: !!room.board3d,
    cleanAppearance: room.cleanAppearance || 'light',
    // Big join QR on the TV (lobby only): the host phone or the TV turns it on and off.
    bigQr: !!room.bigQr && room.phase === 'lobby',
    test: room.test ? { speed: room.botSpeed } : null,
    settings: room.gameId ? room.settings[room.gameId] : null,
    players: room.players.map((p) => Object.assign({
      id: p.id, name: p.name, color: p.color, emoji: p.emoji, connected: p.connected,
      isHost: p.id === room.hostId, wins: room.wins[p.id] || 0, played: room.played[p.id] || 0
    }, room.test ? { bot: !!p.bot, botMade: !!p.botMade } : {})),
    screens: room.screens.filter((s) => s.connected).length,
    // Someone on a new phone asking for an away player's seat mid-game (see seat claims).
    claims: (room.claims || []).map((c) => ({ id: c.id, pid: c.pid, name: c.name })),
    // What the host's ⋯ menu can offer for a stuck turn: skip one player's turn (autoSkip), or skip the step (forceSkip).
    skip: room.gameId && GAMES[room.gameId] ? { player: !!GAMES[room.gameId].autoSkip, step: !!(GAMES[room.gameId].actions && GAMES[room.gameId].actions.forceSkip) } : null,
    // Game night so far: how many games finished in this room, and the latest ones (newest last).
    tonight: { games: room.gamesDone, history: room.history.slice(-12) }
  };
}
const SKINS = ['clean', 'themed'];
const LEGACY_PARTY_TABLE = new Set(['holdem', 'president']);
const LEGACY_PARTY_LOOK = { chameleon: 'jungle', codenames: 'dossier', quiplash: 'cartoon' };
const isAppearance = (value) => value === 'light' || value === 'dark';
// Cached clients and old test shortcuts can still send Party. Normalize at the
// boundary; no room publishes a third style. Card and selected classic themes
// live in Themed; plain Party becomes Clean Dark without losing Themed choices.
function applyRoomLook(room, { skin, cleanAppearance, partyLook }) {
  const gid = room.gameId;
  const migrateSetting = (key, value) => {
    if (room.settings[gid][key] === value) return false;
    room.settings[gid][key] = value;
    const mod = GAMES[gid];
    if (room.state && typeof mod.liveSetting === 'function') {
      room.state = mod.liveSetting(room.state, key, value, makeCtx(room, null)) || room.state;
    }
    return true;
  };
  if (skin === 'party' || (partyLook === true && LEGACY_PARTY_LOOK[gid])) {
    if (LEGACY_PARTY_TABLE.has(gid)) {
      room.skin = 'themed';
      return migrateSetting('table', gid === 'president' ? GAMES.president.settings.find((setting) => setting.key === 'table').default : 'neon');
    } else if (partyLook === true && LEGACY_PARTY_LOOK[gid]) {
      room.skin = 'themed';
      return migrateSetting('look', LEGACY_PARTY_LOOK[gid]);
    } else {
      room.skin = 'clean';
      room.cleanAppearance = 'dark';
    }
    return;
  }
  if (SKINS.includes(skin)) room.skin = skin;
  if (room.skin === 'clean' && isAppearance(cleanAppearance)) room.cleanAppearance = cleanAppearance;
}
function broadcastRoom(room, { afterMove = false } = {}) {
  room.lastActive = Date.now();
  const state = roomState(room);
  // Game views already redraw every screen. Skip an identical second redraw after a move.
  // Compare the public JSON because settings can change in place. Joins and recovery always
  // need a full snapshot, and a pending seat claim may need another chance to open its prompt.
  const json = room.phase === 'playing' ? JSON.stringify(state) : null;
  if (afterMove && json && json === room.lastRoomJson && !state.claims.length) return;
  room.lastRoomJson = json;
  io.to(room.code).emit('room:state', state);
}

// ---------------------------------------------------------------- game engine
// ctx is what a game module gets on every call.
function makeCtx(room, actor) {
  const mod = GAMES[room.gameId];
  return {
    mode: room.mode,
    test: !!room.test,
    // Test rooms only: ms between bot moves (0 = bots off). A game may hold its bots until its TV
    // animation has played, when they run at a watchable pace.
    botSpeed: room.test ? (room.botSpeed || 0) : 0,
    settings: room.settings[room.gameId] || defaultSettings(room.gameId),
    // bot is exposed so a game can tell a bot-only test room (fast timers
    // are fine there) from a test room with a real human in it (play at
    // real speed, so the game is actually tryable).
    players: room.players.map((p) => ({ id: p.id, name: p.name, color: p.color, emoji: p.emoji, connected: p.connected, bot: !!p.bot })),
    actor: actor || null,
    meta: mod ? mod.meta : null,
    fail(message) { throw new GameError(message); },
    // Record a win for these players (shown on the lobby scoreboard for the whole session).
    win(ids) {
      (ids || []).forEach((pid) => {
        if (!getPlayer(room, pid)) return;
        room.wins[pid] = (room.wins[pid] || 0) + 1;
        if (room.run && !room.run.done && !room.run.winners.includes(pid)) room.run.winners.push(pid);
      });
    },
    // One-shot timer. fn(state, ctx) runs later, then every screen updates.
    setTimer(key, ms, fn) {
      clearTimeout(room.timers[key]);
      room.timers[key] = setTimeout(() => {
        delete room.timers[key];
        if (room.phase !== 'playing' || !room.state) return;
        try { fn(room.state, makeCtx(room, null)); } catch (e) { if (!e.isGameError) console.error(e); }
        syncGame(room);
        broadcastRoom(room, { afterMove: true });
      }, Math.max(0, ms));
    },
    clearTimer(key) { clearTimeout(room.timers[key]); delete room.timers[key]; }
  };
}
function clearTimers(room) {
  Object.values(room.timers).forEach((t) => clearTimeout(t));
  room.timers = {};
}
function viewerFor(room, who, isScreen) {
  if (isScreen) return { id: who.id, name: 'TV', isScreen: true, isHost: false, isController: true };
  const isHost = room.hostId === who.id;
  return { id: who.id, name: who.name, color: who.color, isScreen: false, isHost, isController: isHost };
}
function sendView(room, who) {
  if (room.phase !== 'playing' || !room.state || !who.connected || !who.socketId) return;
  const sock = io.sockets.sockets.get(who.socketId);
  if (!sock || !sock.connected || !sock.rooms.has(room.code)) return;
  const bound = whoIs(sock);
  if (bound.room !== room || (bound.player !== who && bound.screen !== who)) return;
  const mod = GAMES[room.gameId];
  const isScreen = bound.screen === who;
  let view;
  try {
    view = mod.view(room.state, viewerFor(room, who, isScreen), makeCtx(room, null));
  } catch (e) {
    console.error('view failed', room.gameId, e);
    return;
  }
  const event = { gameId: room.gameId, view };
  if (room.gameId === 'witsbets' && !isScreen && room.state.phase === 'guess') {
    event.guessScope = witsGuessScope(room);
  }
  sock.emit('game:view', event);
}
// Game night history: the first time a game reaches phase 'over', note it once (game, winners, time).
const HISTORY_MAX = 30;
function noteFinished(room) {
  const run = room.run;
  if (!run || run.done || !room.state || room.state.phase !== 'over') return;
  run.done = true;
  const mod = GAMES[run.gameId];
  const who = (pid) => { const p = getPlayer(room, pid); return p ? { id: p.id, name: p.name, emoji: p.emoji, color: p.color } : null; };
  room.history.push({
    gameId: run.gameId, name: mod ? mod.meta.name : run.gameId, emoji: mod ? mod.meta.emoji : '',
    winners: run.winners.map(who).filter(Boolean), at: Date.now()
  });
  if (room.history.length > HISTORY_MAX) room.history.splice(0, room.history.length - HISTORY_MAX);
  room.gamesDone += 1;
  run.players.forEach((pid) => { if (getPlayer(room, pid)) room.played[pid] = (room.played[pid] || 0) + 1; });
}
function syncGame(room) {
  if (room.phase !== 'playing' || !room.state) return;
  noteFinished(room);
  room.lastActive = Date.now();
  room.players.forEach((p) => sendView(room, p));
  room.screens.forEach((s) => sendView(room, s));
}
// Run + step identify the exact guess window. Wits can replace a question without changing its round number.
function witsGuessScope(room) {
  return room.run && room.run.witsId ? room.run.witsId + ':' + room.state.step : null;
}
function startGame(room, actor, prev) {
  const mod = GAMES[room.gameId];
  if (!mod) throw new GameError('Pick a game first.');
  const n = room.players.length;
  if (n < mod.meta.min) throw new GameError(mod.meta.name + ' needs at least ' + mod.meta.min + ' players.');
  if (mod.meta.max && n > mod.meta.max) throw new GameError(mod.meta.name + ' is for up to ' + mod.meta.max + ' players. Remove ' + (n - mod.meta.max) + ' to start.');
  clearTimers(room);
  // A new run for the game-night history (a game left before its end is not counted).
  room.run = { gameId: room.gameId, players: room.players.map((p) => p.id), winners: [], done: false };
  if (room.gameId === 'witsbets') room.run.witsId = makeId(16);
  // prev is the finished game (rematch only): team games keep their teams.
  room.state = mod.setup(makeCtx(room, actor), prev);
  room.phase = 'playing';
  room.bigQr = false;
  room.players.forEach((p) => { clearTimeout(p.holdTimer); p.holdTimer = null; });
  broadcastRoom(room);
  syncGame(room);
}
function backToLobby(room) {
  clearTimers(room);
  room.phase = 'lobby';
  room.state = null;
  // Anyone who dropped during the game now gets the normal lobby hold.
  room.players.filter((p) => !p.connected).forEach((p) => scheduleHold(room, p));
  if (rooms.has(room.code)) broadcastRoom(room);
}

// ---------------------------------------------------------------- membership
function scheduleHold(room, p) {
  clearTimeout(p.holdTimer);
  if (HOLD_MS <= 0) { removePlayer(room, p.id, 'timeout'); return; }
  p.holdTimer = setTimeout(() => removePlayer(room, p.id, 'timeout'), HOLD_MS);
}
const testHuman = (p) => p && !p.bot && !p.botMade;
function passHost(room) {
  if (room.test) {
    // Give another real phone a turn at hosting if one is connected. If the
    // only human is briefly away, keep their seat as host until they return.
    const next = room.players.find((p) => p.connected && p.id !== room.hostId && testHuman(p)) ||
      room.players.find((p) => p.id === room.hostId && testHuman(p)) || room.players.find(testHuman);
    room.hostId = next ? next.id : null;
    return;
  }
  const next = room.players.find((p) => p.connected && !p.bot && p.id !== room.hostId) || room.players.find((p) => p.connected && p.id !== room.hostId) || room.players.find((p) => p.id !== room.hostId);
  room.hostId = next ? next.id : null;
}
function removePlayer(room, pid, reason) {
  const p = getPlayer(room, pid);
  if (!p) return;
  if (room.claims && room.claims.length) dropClaimsFor(room, pid, 'That seat is gone. Join with another name.');
  clearTimeout(p.holdTimer);
  clearTimeout(p.hostTimer);
  if (room.phase === 'playing' && room.state) {
    const mod = GAMES[room.gameId];
    try { if (mod.playerLeft) mod.playerLeft(room.state, pid, makeCtx(room, null)); } catch (e) { if (!e.isGameError) console.error(e); }
  }
  room.players = room.players.filter((x) => x.id !== pid);
  delete room.wins[pid];
  delete room.played[pid];
  if (room.hostId === pid) passHost(room);
  if (p.socketId) {
    const sock = io.sockets.sockets.get(p.socketId);
    // The player has already been removed from the roster, so match its former binding.
    if (sock && sock.data.code === room.code && sock.data.pid === pid && !sock.data.screenId) {
      if (reason === 'kick') sock.emit('room:kicked', { message: 'The host removed you from the room.' });
      clearBinding(sock);
    }
  }
  if (!roomAlive(room)) { deleteRoom(room); return; }
  // Too few players left to keep playing: end the game cleanly instead of
  // leaving the room stuck on a turn nobody can take. (A game that already
  // reached its own ending keeps its results screen.)
  if (room.phase === 'playing' && room.state && room.state.phase !== 'over') {
    const mod = GAMES[room.gameId];
    if (mod && room.players.length < mod.meta.min) {
      backToLobby(room);
      io.to(room.code).emit('room:notice', { message: 'Not enough players left for ' + mod.meta.name + ' — back to the lobby.' });
      return;
    }
  }
  broadcastRoom(room);
  syncGame(room);
}
function roomAlive(room) {
  return room.players.length > 0 || room.screens.some((s) => s.connected);
}
function deleteRoom(room) {
  clearTimers(room);
  room.players.forEach((p) => { clearTimeout(p.holdTimer); clearTimeout(p.hostTimer); });
  for (const c of room.claims || []) {
    clearTimeout(c.timer);
    const sock = io.sockets.sockets.get(c.socketId);
    if (sock && ownsClaim(sock, room, c)) {
      sock.data.claim = null;
      sock.emit('room:claimDenied', { message: 'That room closed. Join another room.' });
    }
  }
  room.claims = [];
  for (const id of io.sockets.adapter.rooms.get(room.code) || []) {
    const sock = io.sockets.sockets.get(id);
    if (sock && sock.data.code === room.code) clearBinding(sock);
  }
  io.in(room.code).socketsLeave(room.code);
  rooms.delete(room.code);
}
// ---------------------------------------------------------------- seat claims
// Mid-game, a seat can hold a secret (a role, a hand of cards). Only the phone that owns it (its saved token)
// gets it back by itself. Someone on a new phone who types an away player's name is a claim: they wait,
// and the host (TV or host phone) says whether it really is that person. In the lobby there is nothing
// secret yet, so a same-name join still takes the away seat straight away.
const CLAIM_MS = 120000;
function ownsClaim(socket, room, claim) {
  return claim.socketId === socket.id && socket.data.claim?.code === room.code && socket.data.claim.id === claim.id;
}
function clearPendingClaim(socket) {
  const cl = socket.data.claim;
  if (!cl) return;
  const room = rooms.get(cl.code);
  const claim = room && (room.claims || []).find((c) => c.id === cl.id);
  if (claim && ownsClaim(socket, room, claim)) dropClaim(room, claim.id, null);
  socket.data.claim = null;
}
function dropClaim(room, claimId, message) {
  const c = (room.claims || []).find((x) => x.id === claimId);
  if (!c) return null;
  clearTimeout(c.timer);
  room.claims = room.claims.filter((x) => x !== c);
  const sock = io.sockets.sockets.get(c.socketId);
  if (sock && ownsClaim(sock, room, c)) {
    sock.data.claim = null;
    if (message) sock.emit('room:claimDenied', { message });
  }
  broadcastRoom(room);
  return c;
}
function dropClaimsFor(room, pid, message) {
  (room.claims || []).filter((x) => x.pid === pid).forEach((x) => dropClaim(room, x.id, message));
}
function startClaim(socket, room, seat) {
  releaseForAttachment(socket);
  dropClaimsFor(room, seat.id, 'Someone else asked for that seat. Try again, or join with another name.');
  const c = { id: makeId(8), socketId: socket.id, pid: seat.id, name: seat.name, at: Date.now() };
  c.timer = setTimeout(() => dropClaim(room, c.id, 'The host did not answer. Try again, or join with another name.'), CLAIM_MS);
  (room.claims = room.claims || []).push(c);
  socket.data.claim = { code: room.code, id: c.id };
  socket.emit('room:claimWait', { code: room.code, name: seat.name });
  broadcastRoom(room);
}
// A token-based resume may start on a socket already attached to another
// seat. Release that binding without removing the previous player's game state.
function releaseForAttachment(socket, room, target) {
  clearPendingClaim(socket);
  const previous = whoIs(socket);
  if (previous.room === room && (previous.player === target || previous.screen === target)) return;
  clearBinding(socket);
  markAway(previous);
}
function markAway({ room, player, screen }) {
  if (!room) return;
  if (screen) {
    screen.socketId = null;
    screen.connected = false;
    broadcastRoom(room);
    return;
  }
  if (!player) return;
  player.socketId = null;
  if (player.botMade && player.bot) {
    player.connected = true;
    broadcastRoom(room);
    return;
  }
  player.connected = false;
  player.awaySince = Date.now();
  if (room.phase === 'lobby') scheduleHold(room, player);
  if (rooms.get(room.code) !== room || !getPlayer(room, player.id)) return;
  if (room.hostId === player.id) {
    clearTimeout(player.hostTimer);
    player.hostTimer = setTimeout(() => {
      if (!player.connected && room.hostId === player.id && room.players.some((p) => p.connected)) { passHost(room); broadcastRoom(room); syncGame(room); }
    }, HOST_PASS_MS);
  }
  broadcastRoom(room);
  syncGame(room);
}
function attachPlayer(socket, room, p) {
  releaseForAttachment(socket, room, p);
  if (room.claims && room.claims.length) dropClaimsFor(room, p.id, p.name + ' is back on their own phone. Join with another name.');
  if (p.socketId && p.socketId !== socket.id) {
    const old = io.sockets.sockets.get(p.socketId);
    if (old && whoIs(old).player === p) {
      old.emit('room:kicked', { message: 'You joined from another tab or device.' });
      clearBinding(old);
    }
  }
  clearTimeout(p.holdTimer); p.holdTimer = null;
  clearTimeout(p.hostTimer); p.hostTimer = null;
  p.socketId = socket.id;
  p.connected = true;
  // A real test phone can arrive after bots or fill a room whose host left.
  if (room.test && testHuman(p) && !testHuman(getPlayer(room, room.hostId))) room.hostId = p.id;
  socket.data.code = room.code;
  socket.data.pid = p.id;
  socket.data.screenId = null;
  socket.join(room.code);
  socket.emit('room:joined', { code: room.code, role: 'player', mode: room.mode, you: { id: p.id, name: p.name, color: p.color, token: p.token } });
  broadcastRoom(room);
  sendView(room, p);
}
function attachScreen(socket, room, scr) {
  releaseForAttachment(socket, room, scr);
  if (scr.socketId && scr.socketId !== socket.id) {
    const old = io.sockets.sockets.get(scr.socketId);
    if (old && whoIs(old).screen === scr) {
      old.emit('room:kicked', { message: 'This room was opened on another screen.' });
      clearBinding(old);
    }
  }
  scr.socketId = socket.id;
  scr.connected = true;
  socket.data.code = room.code;
  socket.data.screenId = scr.id;
  socket.data.pid = null;
  socket.join(room.code);
  socket.emit('room:joined', { code: room.code, role: 'screen', mode: room.mode, you: { id: scr.id, token: scr.token } });
  broadcastRoom(room);
  sendView(room, scr);
}
function newPlayer(room, name, look, bot = false) {
  const p = { id: 'p' + makeId(8), token: makeId(20), name, color: nextColor(room), emoji: null, socketId: null, connected: false, holdTimer: null, hostTimer: null };
  if (bot) { p.bot = true; p.botMade = true; p.connected = true; }
  applyLook(room, p, look);
  room.players.push(p);
  // Test rooms elect on real attachment, never while pre-populating bot seats.
  if (!room.test && (!room.hostId || !getPlayer(room, room.hostId))) room.hostId = p.id;
  if (room.phase === 'playing' && room.state) {
    const mod = GAMES[room.gameId];
    try { if (mod.playerJoined) mod.playerJoined(room.state, { id: p.id, name: p.name, color: p.color }, makeCtx(room, null)); } catch (e) { if (!e.isGameError) console.error(e); }
  }
  return p;
}

// ---------------------------------------------------------------- sockets
io.on('connection', (socket) => {
  function guard(fn) {
    return (payload) => {
      try { fn(payload || {}); }
      catch (e) {
        if (e.isGameError) socket.emit('room:error', { message: e.message });
        else { console.error(e); socket.emit('room:error', { message: 'Something went wrong. Try again.' }); }
      }
    };
  }
  function leaveCurrent() {
    const { room, player, screen } = whoIs(socket);
    clearPendingClaim(socket);
    clearBinding(socket);
    if (!room) return;
    if (player) removePlayer(room, player.id, 'left');
    else if (screen) {
      room.screens = room.screens.filter((s) => s !== screen);
      if (!roomAlive(room)) deleteRoom(room); else broadcastRoom(room);
    }
  }

  // role 'screen' = TV/laptop showing the shared view. role 'player' = phones-only room, creator is host.
  socket.on('room:create', guard(({ role, gameId, name, look, skin, cleanAppearance, test }) => {
    const isScreen = role === 'screen';
    const n = cleanName(name);
    if (!isScreen && !n) throw new GameError('Type your name first.');
    leaveCurrent();
    const code = makeCode();
    const room = {
      code, mode: isScreen ? 'tv' : 'phones', phase: 'lobby',
      gameId: GAMES[gameId] ? gameId : null, settings: {}, state: null,
      players: [], screens: [], hostId: null, wins: {}, played: {}, history: [], gamesDone: 0, run: null, timers: {},
      skin: 'themed', cleanAppearance: 'light', board3d: !!(GAMES[gameId] && GAMES[gameId].meta && GAMES[gameId].meta.board3dDefault),
      test: !!test, botSpeed: 700, nextBotAt: 0,
      createdAt: Date.now(), lastActive: Date.now(), emptySince: null
    };
    Object.keys(GAMES).forEach((gid) => { room.settings[gid] = defaultSettings(gid); });
    applyRoomLook(room, { skin, cleanAppearance });
    rooms.set(code, room);
    if (isScreen) {
      const scr = { id: 's' + makeId(6), token: makeId(20), socketId: null, connected: false };
      room.screens.push(scr);
      attachScreen(socket, room, scr);
    } else {
      attachPlayer(socket, room, newPlayer(room, n, look));
    }
  }));

  socket.on('room:join', guard(({ code, name, token, look }) => {
    const room = rooms.get(String(code || '').trim().toUpperCase());
    if (!room) throw new GameError('Room not found. Check the 4-letter code.');
    // Same browser coming back (remembered token): give them their seat.
    if (token) {
      const mine = room.players.find((p) => p.token === token);
      if (mine) { if (socket.data.code !== room.code) leaveCurrent(); attachPlayer(socket, room, mine); return; }
    }
    const n = cleanName(name);
    if (!n) throw new GameError('Type your name.');
    const same = room.players.find((p) => p.name.toLowerCase() === n.toLowerCase());
    if (same && !same.connected) {
      if (socket.data.code !== room.code) leaveCurrent();
      // Mid-game the seat may hold a secret role: a new phone has to be let in by the host.
      if (room.phase !== 'lobby' && !same.bot) { startClaim(socket, room, same); return; }
      attachPlayer(socket, room, same); return;
    }
    if (same) throw new GameError('Someone in this room already has that name. Try another.');
    if (room.players.length >= MAX_PLAYERS) throw new GameError('That room is full.');
    leaveCurrent();
    if (rooms.get(room.code) !== room) throw new GameError('That room has closed. Start a new room.');
    attachPlayer(socket, room, newPlayer(room, n, look));
  }));

  // Change your emoji / color (lobby only, so games keep a stable look).
  socket.on('room:profile', guard(({ look }) => {
    const { room, player } = whoIs(socket);
    if (!room || !player || room.phase !== 'lobby') return;
    applyLook(room, player, look);
    broadcastRoom(room);
  }));

  // Silent rejoin from a remembered token (page reload, phone woke up after a long sleep).
  socket.on('room:resume', guard(({ code, token, role }) => {
    const room = rooms.get(String(code || '').toUpperCase());
    if (room && token) {
      if (role === 'screen') {
        const scr = room.screens.find((s) => s.token === token);
        if (scr) { attachScreen(socket, room, scr); return; }
      } else {
        const p = room.players.find((x) => x.token === token);
        if (p) { attachPlayer(socket, room, p); return; }
      }
    }
    socket.emit('room:resumeFailed', { code, role });
  }));

  socket.on('room:leave', guard(() => { leaveCurrent(); socket.emit('room:left', {}); }));

  socket.on('room:setHost', guard(({ playerId }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController) return;
    const target = getPlayer(room, playerId);
    if (!target || (room.test && !testHuman(target))) return;
    room.hostId = target.id;
    broadcastRoom(room);
    syncGame(room);
  }));

  socket.on('room:kick', guard(({ playerId }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || playerId === actor.id) return;
    removePlayer(room, playerId, 'kick');
  }));

  // Host answers a seat claim: yes, that is really them (they get the seat), or no.
  socket.on('room:claimAnswer', guard(({ id, ok }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController) return;
    const c = (room.claims || []).find((x) => x.id === id);
    if (!c) return;
    const seat = getPlayer(room, c.pid);
    const sock = io.sockets.sockets.get(c.socketId);
    if (!ok || !seat || seat.connected || !sock || !ownsClaim(sock, room, c)) {
      dropClaim(room, c.id, !seat ? 'That seat is gone. Join with another name.' : seat.connected ? seat.name + ' is back on their own phone. Join with another name.' : 'The host said no. You can join with another name.');
      return;
    }
    dropClaim(room, c.id, null);
    attachPlayer(sock, room, seat);
    sock.emit('room:notice', { message: 'The host let you back into your seat.' });
  }));
  socket.on('room:claimCancel', guard(() => { clearPendingClaim(socket); }));

  // Host's ⋯ menu: skip one player's turn when the game is stuck waiting on them (a locked phone).
  // Uses the game's own autoSkip, so it only acts when the game really is waiting on that player.
  socket.on('room:skipTurn', guard(({ playerId }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'playing' || !room.state) return;
    const p = getPlayer(room, playerId);
    const mod = GAMES[room.gameId];
    if (!p || !mod) return;
    if (!mod.autoSkip) { socket.emit('room:notice', { message: 'This game moves on by itself when a phone is away. You can also remove the player.' }); return; }
    let changed = false;
    try { changed = !!mod.autoSkip(room.state, p.id, makeCtx(room, null)); } catch (e) { if (!e.isGameError) console.error('skipTurn failed', room.gameId, e); }
    if (!changed) { socket.emit('room:notice', { message: 'Nothing to skip for ' + p.name + ' right now. If others are still playing, try again once only ' + p.name + ' is left.' }); return; }
    syncGame(room); broadcastRoom(room);
    io.to(room.code).emit('room:notice', { message: p.name + "'s turn was skipped." });
  }));

  socket.on('room:choose', guard(({ gameId }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'lobby' || !GAMES[gameId]) return;
    room.gameId = gameId;
    // Some games open with the 3D TV board (meta.board3dDefault) until the host picks a board themselves.
    if (!room.board3dPicked) room.board3d = !!GAMES[gameId].meta.board3dDefault;
    broadcastRoom(room);
  }));

  // Room look: Clean (Light/Dark) or Themed, plus the 3D board for board games. Any time, even mid-game.
  socket.on('room:look', guard(({ skin, board3d, partyLook, cleanAppearance }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController) return;
    const changedGameLook = applyRoomLook(room, { skin, cleanAppearance, partyLook });
    if (typeof board3d === 'boolean') { room.board3d = board3d; room.board3dPicked = true; }
    broadcastRoom(room);
    if (changedGameLook) syncGame(room);
  }));

  // Big join QR on the TV, full screen with the room code. Lobby only; it closes when a game starts.
  socket.on('room:bigQr', guard(({ on }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'lobby' || room.mode !== 'tv') return;
    room.bigQr = !!on;
    broadcastRoom(room);
  }));

  // ---- Test rooms only: bot players that play by themselves (games export bot(state, botId, ctx)).
  function testRoom() {
    const { room, actor } = whoIs(socket);
    return room && room.test && actor && actor.isController ? room : null;
  }
  socket.on('room:addBots', guard(({ count }) => {
    const room = testRoom();
    if (!room) return;
    const k = Math.max(0, Math.min(Number(count) || 0, MAX_PLAYERS - room.players.length));
    const used = new Set(room.players.map((p) => p.name.toLowerCase()));
    for (let i = 0; i < k; i++) {
      let name, n = room.players.length + 1;
      do { name = 'Bot ' + n++; } while (used.has(name.toLowerCase()));
      used.add(name.toLowerCase());
      newPlayer(room, name, null, true);
    }
    broadcastRoom(room);
    syncGame(room);
  }));
  socket.on('room:testBot', guard(({ playerId, bot }) => {
    const room = testRoom();
    const p = room && getPlayer(room, playerId);
    if (!p || !p.botMade) return;
    p.bot = !!bot;
    if (p.bot) p.connected = true;
    broadcastRoom(room);
  }));
  socket.on('room:testSpeed', guard(({ ms }) => {
    const room = testRoom();
    if (!room) return;
    room.botSpeed = Math.max(0, Math.min(5000, Number(ms) || 0));
    broadcastRoom(room);
  }));
  socket.on('room:testStep', guard(() => { const room = testRoom(); if (room) botTick(room, true); }));
  // The Test page can watch any bot's phone: it gets that seat's token, then opens /?seat=CODE&token=...
  socket.on('room:testSeat', (payload, ack) => {
    try {
      const room = testRoom();
      const p = room && getPlayer(room, payload && payload.playerId);
      if (typeof ack === 'function') ack(p && p.botMade ? { code: room.code, token: p.token } : null);
    } catch (e) { if (typeof ack === 'function') ack(null); }
  });

  socket.on('room:settings', guard(({ values }) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'lobby' || !room.gameId) return;
    room.settings[room.gameId] = cleanSettings(room.gameId, values, room.settings[room.gameId]);
    broadcastRoom(room);
  }));

  // Live settings: a setting marked `live: true` (a game's look or theme) can change in the middle of a
  // game, from the TV menu or the host phone. A game whose state holds the theme (names, table) exports
  // liveSetting(state, key, value, ctx) to follow it. Everyone's screen redraws at once.
  socket.on('room:live', guard((payload) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'playing' || !room.gameId || !payload) return;
    const mod = GAMES[room.gameId];
    const def = (mod.settings || []).find((s) => s.key === payload.key && s.live);
    if (!def || (def.type === 'select' && def.options.some((o) => o.startOnly && String(o.value) === String(payload.value)))) return;
    const cur = room.settings[room.gameId] || defaultSettings(room.gameId);
    const next = cleanSettings(room.gameId, { [payload.key]: payload.value }, cur);
    if (next[payload.key] === cur[payload.key]) return;
    room.settings[room.gameId] = next;
    if (room.state && typeof mod.liveSetting === 'function') {
      const out = mod.liveSetting(room.state, payload.key, next[payload.key], makeCtx(room, actor));
      if (out) room.state = out;
    }
    broadcastRoom(room);
    syncGame(room);
  }));

  socket.on('room:start', guard(() => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'lobby') return;
    startGame(room, actor);
  }));

  socket.on('room:restart', guard(() => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController || room.phase !== 'playing') return;
    startGame(room, actor);
  }));

  // Rematch: same room, same players, same lobby settings, straight into a
  // new game. Team games keep their teams (setup gets the finished game).
  socket.on('room:rematch', guard((opts) => {
    const { room, actor } = whoIs(socket);
    // The first tap consumes the completed game; later taps cannot restart the new run.
    if (!room || !actor || !actor.isController || room.phase !== 'playing' || room.state?.phase !== 'over') return;
    // { fresh: true } = new teams (Codenames shows both choices); otherwise team games keep their teams.
    startGame(room, actor, opts && opts.fresh ? null : room.state);
  }));

  socket.on('room:lobby', guard(() => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || !actor.isController) return;
    backToLobby(room);
  }));

  // Reliable submission pilot for Wits phone guesses only. Other and older clients still use game:action.
  socket.on('wits:guess', (msg, ack) => {
    if (typeof ack !== 'function') return;
    const { room, player, actor } = whoIs(socket);
    const closed = { status: 'expired', message: 'That question is no longer open.' };
    if (!room || !player || !actor || room.gameId !== 'witsbets' || room.phase !== 'playing' || !room.state) {
      ack(closed); return;
    }
    if (!msg || typeof msg.id !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(msg.id) ||
        typeof msg.scope !== 'string' || typeof msg.value !== 'string' || msg.value.length > 100 || !msg.value.trim()) {
      ack({ status: 'rejected', message: 'Type a number and try again.' }); return;
    }
    const scope = witsGuessScope(room);
    let receipts = room.run.witsReceipts;
    // If the last guess opened the betting board, allow the same receipt to be retrieved without replaying it.
    const sameWindow = msg.scope === scope && room.state.phase === 'guess';
    const lastGuessWindow = receipts && msg.scope === receipts.scope &&
      room.state.phase === 'bet' && room.state.step === receipts.step + 1;
    if (!sameWindow && !lastGuessWindow) { ack(closed); return; }
    const previous = receipts && receipts.scope === msg.scope && receipts.byPlayer.get(player.id)?.get(msg.id);
    if (previous) {
      if (previous.value !== msg.value) { ack({ status: 'rejected', message: 'That submission has already been used.' }); return; }
      ack(previous.result);
      if (previous.result.status === 'accepted') sendView(room, player);
      return;
    }
    if (!sameWindow) { ack(closed); return; }
    if (!receipts || receipts.scope !== scope) {
      receipts = room.run.witsReceipts = { scope, step: room.state.step, byPlayer: new Map() };
    }
    if (!receipts.byPlayer.has(player.id)) {
      for (const pid of receipts.byPlayer.keys()) if (!getPlayer(room, pid)) receipts.byPlayer.delete(pid);
      if (receipts.byPlayer.size >= MAX_PLAYERS) { ack(closed); return; }
      receipts.byPlayer.set(player.id, new Map());
    }
    const mine = receipts.byPlayer.get(player.id);
    // Bound memory without evicting IDs that could still be retried in this question.
    if (mine.size >= 32) { ack({ status: 'rejected', message: 'Too many attempts for this question.' }); return; }
    let result;
    try {
      GAMES.witsbets.actions.guess(room.state, actor, { value: msg.value }, makeCtx(room, actor));
      result = { status: 'accepted' };
    } catch (e) {
      if (!e.isGameError) console.error('action failed', 'witsbets', 'guess', e);
      result = { status: 'rejected', message: e.isGameError ? e.message : 'Something went wrong with that guess.' };
    }
    mine.set(msg.id, { value: msg.value, result });
    ack(result);
    if (result.status === 'accepted') { syncGame(room); broadcastRoom(room); }
  });

  // The original move event remains unchanged for legacy clients and all other actions: { type, ...payload }.
  socket.on('game:action', (msg) => {
    const { room, actor } = whoIs(socket);
    if (!room || !actor || room.phase !== 'playing' || !room.state) return;
    const mod = GAMES[room.gameId];
    const type = msg && msg.type;
    const fn = mod.actions && Object.prototype.hasOwnProperty.call(mod.actions, type) ? mod.actions[type] : null;
    if (!fn) return;
    try {
      fn(room.state, actor, msg, makeCtx(room, actor));
    } catch (e) {
      if (e.isGameError) socket.emit('game:error', { message: e.message });
      else { console.error('action failed', room.gameId, type, e); socket.emit('game:error', { message: 'Something went wrong with that move.' }); }
    }
    syncGame(room);
    broadcastRoom(room, { afterMove: true });
  });

  socket.on('disconnect', () => {
    clearPendingClaim(socket);
    const previous = whoIs(socket);
    clearBinding(socket);
    markAway(previous);
  });
});

// ---------------------------------------------------------------- dead phones
// A phone that dropped mid-game (battery, locked screen) shouldn't freeze the room. Once a player has been
// disconnected for AWAY_MS, the game's optional autoSkip(state, playerId, ctx) is asked to move past them
// if the game is waiting on them right now (pass the turn, skip the clue, count them as done). It returns
// true when it changed something. It is asked again every few seconds, so it must only act when the game
// is actually waiting on that player. The player keeps their seat and plays on when they come back.
const AWAY_MS = process.env.AWAY_MS !== undefined ? parseInt(process.env.AWAY_MS, 10) : 40000;
function awayTick() {
  rooms.forEach((room) => {
    if (room.phase !== 'playing' || !room.state) return;
    const mod = GAMES[room.gameId];
    if (!mod || !mod.autoSkip) return;
    let changed = false;
    room.players.forEach((p) => {
      if (p.connected || p.bot) { p.awaySince = null; return; }
      if (!p.awaySince) p.awaySince = Date.now();
      if (Date.now() - p.awaySince < AWAY_MS || !room.state) return;
      try { if (mod.autoSkip(room.state, p.id, makeCtx(room, null))) changed = true; } catch (e) { if (!e.isGameError) console.error('autoSkip failed', room.gameId, e); }
    });
    if (changed) { syncGame(room); broadcastRoom(room); }
  });
}
setInterval(awayTick, Math.max(500, Math.min(5000, AWAY_MS / 4 || 500))).unref();

// ---------------------------------------------------------------- test bots
// One bot move per tick, so the TV shows each step. Bots see the whole state (they are test helpers).
function botTick(room, force) {
  if (room.phase !== 'playing' || !room.state) return;
  const mod = GAMES[room.gameId];
  if (!mod || !mod.bot) return;
  const bots = room.players.filter((p) => p.bot);
  // Unattended runs can still auto-advance steps that need a controller.
  // This is only the internal bot action, not a host seat or phone permission.
  const automatic = room.players.some((p) => p.connected && testHuman(p)) ? null : bots[0];
  for (let i = bots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bots[i], bots[j]] = [bots[j], bots[i]]; }
  for (const p of bots) {
    const isHost = room.hostId === p.id;
    const actor = { id: p.id, name: p.name, color: p.color, isScreen: false, isHost, isController: isHost || p === automatic, isBot: true };
    let msg = null;
    try { msg = mod.bot(room.state, p.id, makeCtx(room, actor)); } catch (e) { if (!e.isGameError) console.error('bot failed', room.gameId, e); }
    if (!msg || !msg.type || !mod.actions[msg.type]) continue;
    try { mod.actions[msg.type](room.state, actor, msg, makeCtx(room, actor)); }
    catch (e) { if (!e.isGameError) console.error('bot move failed', room.gameId, msg.type, e); continue; }
    syncGame(room);
    broadcastRoom(room, { afterMove: true });
    return;
  }
}
setInterval(() => {
  const now = Date.now();
  rooms.forEach((room) => {
    if (!room.test || !room.botSpeed || room.phase !== 'playing' || now < room.nextBotAt) return;
    room.nextBotAt = now + room.botSpeed;
    botTick(room, false);
  });
}, 100).unref();

// Rooms nobody is connected to for 20 minutes are cleared.
setInterval(() => {
  const now = Date.now();
  rooms.forEach((room) => {
    const anyone = room.players.some((p) => p.connected && !p.bot) || room.screens.some((s) => s.connected);
    if (anyone) { room.emptySince = null; return; }
    if (!room.emptySince) room.emptySince = now;
    if (now - room.emptySince > 20 * 60 * 1000) deleteRoom(room);
  });
}, 60 * 1000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log('Party Games running on port ' + PORT + ' with games: ' + Object.keys(GAMES).join(', ')));
}
module.exports = { app, server, io, rooms, GAMES };
