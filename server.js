const express = require('express');
const http = require('http');
const path = require('path');
const os = require('os');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const app = express();
const server = http.createServer(app);
// A player who drops (phone locks, Wi-Fi blips) keeps their seat for GRACE_MS.
// Socket.IO connection state recovery gives them the same socket id back if they return in time.
const GRACE_MS = process.env.GRACE_MS !== undefined ? parseInt(process.env.GRACE_MS, 10) : 180000;
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  connectionStateRecovery: GRACE_MS > 0 ? { maxDisconnectionDuration: GRACE_MS, skipMiddlewares: true } : undefined
});
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
// Phones land here from the QR code. Same page, the client sees the path and shows the join screen.
app.get('/join', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// Game registry. To add a game: add it here, add its rules below, add its screens in public/.
// min/max are player counts (extra players watch). tv:true means it has a TV screen view.
const GAMES = {
  codenames: { id: 'codenames', name: 'Codenames', emoji: '\u{1F575}\u{FE0F}', min: 2, max: 20, tv: true, desc: 'Give one-word clues. Find your team\'s words. Avoid the assassin.' },
  chameleon: { id: 'chameleon', name: 'Chameleon', emoji: '\u{1F98E}', min: 3, max: 8, tv: true, desc: 'One of you is secretly the Chameleon. Give clues, spot the faker.' },
  colonists: { id: 'colonists', name: 'Colonists', emoji: '\u{1F3DD}\u{FE0F}', min: 3, max: 4, tv: true, desc: 'Settle the island, trade, build roads and cities. First to 10 points wins.' }
};
const COMING_SOON = [
  { name: 'Trivia Blitz', emoji: '\u{1F9E0}', desc: 'Fast multiple-choice questions. Speed earns points.' },
  { name: 'Draw & Guess', emoji: '\u{1F3A8}', desc: 'Draw the secret word. Everyone else guesses.' }
];
app.get('/api/games', (req, res) => res.json({ games: Object.values(GAMES), comingSoon: COMING_SOON }));

// QR code that sends phones to /join with the room code filled in.
function lanIp() {
  // Prefer a home Wi-Fi style address (192.168.x or 10.x). Skip virtual adapters (WSL, Hyper-V, Docker) when possible.
  const nets = os.networkInterfaces();
  const found = [];
  for (const name of Object.keys(nets)) {
    for (const n of nets[name]) if (n.family === 'IPv4' && !n.internal) found.push(n.address);
  }
  return found.find((a) => a.startsWith('192.168.')) || found.find((a) => a.startsWith('10.')) || found[0] || null;
}
function joinUrl(req, code) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  let host = req.get('host') || ('localhost:' + PORT);
  // On a laptop, "localhost" means nothing to a phone. Use the Wi-Fi address instead.
  if (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) && lanIp()) host = lanIp() + ':' + (host.split(':')[1] || PORT);
  return { url: proto + '://' + host + '/join?room=' + code, host };
}
app.get('/qr/:code.svg', async (req, res) => {
  const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const svg = await QRCode.toString(joinUrl(req, code).url, { type: 'svg', margin: 1, color: { dark: '#12101f', light: '#ffffff' } });
  res.type('image/svg+xml').send(svg);
});
app.get('/api/join-info', (req, res) => {
  const j = joinUrl(req, 'ABCD');
  res.json({ host: j.host + '/join' });
});

// ---------------------------------------------------------------- words (200)
const WORDS = [
  'APPLE','BANANA','ORANGE','GRAPE','LEMON','MANGO','PEACH','CHERRY','BERRY','MELON',
  'OCEAN','RIVER','MOUNTAIN','FOREST','DESERT','ISLAND','BEACH','VALLEY','CANYON','GLACIER',
  'CASTLE','BRIDGE','TOWER','TEMPLE','PALACE','COTTAGE','MARKET','MUSEUM','THEATER','LIBRARY',
  'GUITAR','PIANO','DRUM','VIOLIN','TRUMPET','FLUTE','BANJO','HARP','CELLO','SINGER',
  'ROCKET','PLANET','COMET','GALAXY','ASTRONAUT','SATELLITE','TELESCOPE','ECLIPSE','METEOR','NEBULA',
  'TIGER','EAGLE','SHARK','WOLF','PANDA','KOALA','DOLPHIN','FALCON','COBRA','JAGUAR',
  'PIRATE','KNIGHT','WIZARD','DRAGON','UNICORN','GHOST','VAMPIRE','ZOMBIE','WITCH','GIANT',
  'SOCCER','TENNIS','HOCKEY','BOXING','SURFING','SKIING','CYCLING','RUNNING','SWIMMING','GOLF',
  'PIZZA','BURGER','SUSHI','PASTA','TACO','RAMEN','SALAD','STEAK','COOKIE','BROWNIE',
  'COFFEE','TEA','JUICE','SODA','SMOOTHIE','LEMONADE','MILKSHAKE','ESPRESSO','LATTE','WATER',
  'COMPUTER','KEYBOARD','MONITOR','PRINTER','CAMERA','PHONE','TABLET','LAPTOP','ROBOT','DRONE',
  'GARDEN','FLOWER','TULIP','ROSE','DAISY','ORCHID','CACTUS','BAMBOO','IVY','MAPLE',
  'DIAMOND','RUBY','EMERALD','GOLD','SILVER','PEARL','CRYSTAL','MARBLE','BRONZE','COPPER',
  'WINTER','SUMMER','SPRING','AUTUMN','THUNDER','LIGHTNING','RAINBOW','SNOWFLAKE','BREEZE','STORM',
  'DOCTOR','TEACHER','CHEF','PILOT','FARMER','ARTIST','LAWYER','WRITER','DANCER','NURSE',
  'BICYCLE','TRAIN','BOAT','PLANE','SUBWAY','HELICOPTER','MOTORCYCLE','TRUCK','SCOOTER','YACHT',
  'BOOK','NOVEL','POEM','LETTER','NEWSPAPER','MAGAZINE','DIARY','STORY','CHAPTER','AUTHOR',
  'CANDLE','LANTERN','MIRROR','CLOCK','CHAIR','TABLE','LAMP','SOFA','CURTAIN','CARPET',
  'VOLCANO','EARTHQUAKE','AVALANCHE','TORNADO','HURRICANE','WILDFIRE','TSUNAMI','BLIZZARD','FLOOD','DROUGHT',
  'CHESS','PUZZLE','RIDDLE','MAZE','CARDS','DICE','DOMINO','BINGO','ARCADE','JIGSAW',
  'BALLOON','KITE','PARACHUTE','FIREWORK','CARNIVAL','CIRCUS','PARADE','FESTIVAL','CONCERT','PICNIC',
  'JUNGLE','SAHARA','ARCTIC','TUNDRA','MEADOW','PRAIRIE','SWAMP','LAGOON','REEF','CLIFF',
  'HERO','LEGEND','MYTH','QUEST','TREASURE','MAP','COMPASS','ANCHOR','SWORD','SHIELD',
  'BREAD','CHEESE','HONEY','SUGAR','PEPPER','GARLIC','GINGER','CINNAMON','VANILLA','ALMOND'
];

// ---------------------------------------------------------------- Chameleon words (10 categories x 10 words)
const CHAMELEON_WORDS = {
  FOOD: ['PIZZA','SUSHI','BURGER','PASTA','TACO','RAMEN','PANCAKE','POPCORN','CHOCOLATE','SANDWICH'],
  ANIMALS: ['TIGER','PENGUIN','ELEPHANT','DOLPHIN','GIRAFFE','KANGAROO','OCTOPUS','PANDA','OWL','FOX'],
  MOVIES: ['TITANIC','AVATAR','JAWS','FROZEN','ROCKY','ALIEN','SHREK','BATMAN','INCEPTION','MOANA'],
  SPORTS: ['SOCCER','TENNIS','BOXING','SURFING','SKIING','GOLF','HOCKEY','BASEBALL','CYCLING','SWIMMING'],
  PLACES: ['BEACH','CASTLE','MUSEUM','AIRPORT','LIBRARY','MARKET','DESERT','ISLAND','FOREST','VOLCANO'],
  OBJECTS: ['GUITAR','CAMERA','MIRROR','LANTERN','UMBRELLA','KEYBOARD','TELESCOPE','BALLOON','CANDLE','COMPASS'],
  JOBS: ['DOCTOR','PILOT','CHEF','TEACHER','FARMER','ARTIST','LAWYER','NURSE','DANCER','WRITER'],
  NATURE: ['OCEAN','MOUNTAIN','RAINBOW','THUNDER','GLACIER','SUNSET','RIVER','STORM','BLOSSOM','MEADOW'],
  MUSIC: ['PIANO','DRUM','VIOLIN','TRUMPET','BANJO','HARP','CELLO','FLUTE','SINGER','CONCERT'],
  SPACE: ['ROCKET','PLANET','COMET','GALAXY','METEOR','ECLIPSE','NEBULA','ASTRONAUT','SATELLITE','MOON']
};

// ---------------------------------------------------------------- helpers
const rooms = new Map();

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function makeCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
  } while (rooms.has(code));
  return code;
}
function publicPlayers(room) {
  return Object.values(room.players).map((p) => ({
    id: p.id, name: p.name, isHost: p.isHost, team: p.team, spymaster: p.spymaster,
    wins: (room.scores && room.scores[p.id]) || 0
  }));
}
function broadcastRoom(room) {
  io.to(room.code).emit('playerList', {
    code: room.code, players: publicPlayers(room), game: room.game,
    pendingGame: room.pendingGame, mode: room.mode, hostId: room.hostId,
    hasScreen: Object.keys(room.screens).length > 0
  });
}
// Everyone who should receive game state: players plus any TV screens.
// A screen is a spectator: it gets the public view and never plays.
function viewers(room) {
  return [...Object.values(room.players), ...Object.values(room.screens)];
}
// Who can press Start, Back to Lobby, New Board and so on: the host phone or the TV screen.
function isController(room, socket) {
  return socket.id === room.hostId || !!room.screens[socket.id];
}
function getRoomForSocket(socket) {
  return socket.data.roomCode ? rooms.get(socket.data.roomCode) : null;
}

// ---------------------------------------------------------------- Codenames
function newCodenamesBoard() {
  const words = shuffle(WORDS).slice(0, 25);
  const colors = shuffle([
    ...Array(9).fill('red'), ...Array(8).fill('blue'),
    ...Array(7).fill('neutral'), 'assassin'
  ]);
  const board = words.map((word, i) => ({ word, color: colors[i], revealed: false }));
  return {
    board, turn: 'red', currentClue: null, guessesLeft: 0,
    clueHistory: [], winner: null, winReason: ''
  };
}
function codenamesCounts(state) {
  return {
    red: state.board.filter((c) => c.color === 'red' && !c.revealed).length,
    blue: state.board.filter((c) => c.color === 'blue' && !c.revealed).length
  };
}
function emitCodenames(room) {
  const state = room.codenames;
  if (!state) return;
  const counts = codenamesCounts(state);
  viewers(room).forEach((p) => {
    const sock = io.sockets.sockets.get(p.id);
    if (!sock) return;
    const boardView = state.board.map((c) => ({
      word: c.word,
      revealed: c.revealed,
      color: c.revealed || p.spymaster ? c.color : null
    }));
    sock.emit('codenamesState', {
      board: boardView, turn: state.turn, currentClue: state.currentClue,
      guessesLeft: state.guessesLeft, clueHistory: state.clueHistory,
      counts, winner: state.winner, winReason: state.winReason
    });
  });
}
function endCodenamesTurn(room) {
  const state = room.codenames;
  if (!state) return;
  state.turn = state.turn === 'red' ? 'blue' : 'red';
  state.currentClue = null;
  state.guessesLeft = 0;
}

// ---------------------------------------------------------------- Chameleon
function newChameleonRound(room) {
  const participants = Object.values(room.players).slice(0, 8);
  const categories = Object.keys(CHAMELEON_WORDS);
  const category = categories[Math.floor(Math.random() * categories.length)];
  const words = CHAMELEON_WORDS[category];
  const word = words[Math.floor(Math.random() * words.length)];
  const order = shuffle(participants.map((p) => p.id));
  const chameleonId = order[Math.floor(Math.random() * order.length)];
  room.chameleon = {
    category, word, chameleonId,
    participants: participants.map((p) => p.id),
    order, clueIndex: 0, clues: [], votes: {}, phase: 'clue',
    votedOut: null, winner: null, winReason: '',
    round: room.chameleon ? room.chameleon.round + 1 : 1
  };
  emitChameleon(room);
}
function awardChameleonWin(room, winner) {
  const s = room.chameleon;
  if (!s) return;
  if (winner === 'chameleon') {
    room.scores[s.chameleonId] = (room.scores[s.chameleonId] || 0) + 1;
  } else {
    s.participants.forEach((id) => {
      if (id !== s.chameleonId) room.scores[id] = (room.scores[id] || 0) + 1;
    });
  }
}
function tallyChameleonVotes(room) {
  const s = room.chameleon;
  const counts = {};
  Object.values(s.votes).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  let max = 0;
  let leaders = [];
  Object.entries(counts).forEach(([id, n]) => {
    if (n > max) { max = n; leaders = [id]; }
    else if (n === max) leaders.push(id);
  });
  if (leaders.length > 1) {
    // Tie vote: the Chameleon escapes and wins the round.
    s.winner = 'chameleon';
    s.winReason = 'Tie vote. The Chameleon escapes and wins the round.';
    s.phase = 'over';
    awardChameleonWin(room, 'chameleon');
    return;
  }
  const outId = leaders[0];
  const outPlayer = room.players[outId];
  s.votedOut = { id: outId, name: outPlayer ? outPlayer.name : 'A player' };
  if (outId === s.chameleonId) {
    // Caught: the Chameleon gets one chance to guess the secret word.
    s.phase = 'guess';
  } else {
    s.winner = 'chameleon';
    s.winReason = s.votedOut.name + ' was not the Chameleon. The Chameleon wins the round.';
    s.phase = 'over';
    awardChameleonWin(room, 'chameleon');
  }
}
function emitChameleon(room) {
  const s = room.chameleon;
  if (!s) return;
  const participants = s.participants.map((id) => {
    const p = room.players[id];
    return p ? { id: p.id, name: p.name, wins: room.scores[p.id] || 0 } : null;
  }).filter(Boolean);
  const voteCounts = {};
  Object.values(s.votes).forEach((v) => { voteCounts[v] = (voteCounts[v] || 0) + 1; });
  viewers(room).forEach((p) => {
    const sock = io.sockets.sockets.get(p.id);
    if (!sock) return;
    const isParticipant = s.participants.includes(p.id);
    const amChameleon = p.id === s.chameleonId;
    // The secret word is hidden from the Chameleon and from spectators,
    // and revealed to everyone once the round is over.
    const showSecret = s.phase === 'over' || (isParticipant && !amChameleon);
    sock.emit('chameleonState', {
      phase: s.phase, category: s.category,
      word: showSecret ? s.word : null,
      amChameleon: isParticipant && amChameleon,
      isParticipant,
      participants, order: s.order, clueIndex: s.clueIndex, clues: s.clues,
      canClue: s.phase === 'clue' && isParticipant && s.order[s.clueIndex] === p.id,
      currentCluer: s.phase === 'clue' ? s.order[s.clueIndex] : null,
      votesCast: Object.keys(s.votes).length,
      votedFor: s.votes[p.id] || null,
      voteCounts: (s.phase === 'guess' || s.phase === 'over') ? voteCounts : null,
      votedOut: s.votedOut,
      chameleonId: s.phase === 'over' ? s.chameleonId : null,
      winner: s.winner, winReason: s.winReason, round: s.round
    });
  });
}

// ---------------------------------------------------------------- Colonists (Catan-style)
// Board geometry: 19 hexes, pointy-top axial layout, rows of 3-4-5-4-3.
const CO_HEX_POS = (() => {
  const rows = [[0, 1, 2], [-1, 0, 1, 2], [-2, -1, 0, 1, 2], [-2, -1, 0, 1], [-2, -1, 0]];
  const list = [];
  rows.forEach((qs, r) => qs.forEach((q) => list.push({ q, r })));
  return list;
})();
// Standard 19-hex mix: 4 wood, 4 sheep, 4 wheat, 3 brick, 3 ore, 1 desert.
const CO_RESOURCES = ['wood', 'wood', 'wood', 'wood', 'brick', 'brick', 'brick', 'sheep', 'sheep', 'sheep', 'sheep', 'wheat', 'wheat', 'wheat', 'wheat', 'ore', 'ore', 'ore', 'desert'];
const CO_NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
const CO_PORT_TYPES = ['generic', 'generic', 'generic', 'generic', 'wood', 'brick', 'sheep', 'wheat', 'ore'];
const CO_COLORS = ['#d63030', '#2470d6', '#e67e22', '#f0ead8'];
const CO_COSTS = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  dev: { sheep: 1, wheat: 1, ore: 1 }
};
const CO_DEV_DECK = [
  ...Array(14).fill('knight'), ...Array(5).fill('victory'),
  'roadbuilding', 'roadbuilding', 'plenty', 'plenty', 'monopoly', 'monopoly'
];
const CO_RES_LABEL = { wood: 'Wood', brick: 'Brick', sheep: 'Sheep', wheat: 'Wheat', ore: 'Ore' };
const CO_DEV_LABEL = { knight: 'Knight', victory: 'Victory Point', roadbuilding: 'Road Building', plenty: 'Year of Plenty', monopoly: 'Monopoly' };

function coHexCenter(q, r) {
  return { x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r };
}
function buildColonistsBoard() {
  const vertices = new Map();
  const edges = new Map();
  // Vertex keys in exact integer math: a pointy-top hex corner sits at axial
  // (q + A/3, r + B/3), so (3q + A, 3r + B) identifies a vertex exactly.
  // Float-based keys (toFixed) split vertices at rounding boundaries
  // (56 vertices / 76 edges instead of 54 / 72).
  // Corner angles are (60i - 30) degrees for i = 0..5.
  const CORNER_A = [2, 1, -1, -2, -1, 1];
  const CORNER_B = [-1, 1, 2, 1, -1, -2];
  const hexes = CO_HEX_POS.map(({ q, r }, hi) => {
    const { x, y } = coHexCenter(q, r);
    const cornerIds = [];
    for (let i = 0; i < 6; i++) {
      const key = (3 * q + CORNER_A[i]) + ',' + (3 * r + CORNER_B[i]);
      if (!vertices.has(key)) {
        const aq = (3 * q + CORNER_A[i]) / 3, ar = (3 * r + CORNER_B[i]) / 3;
        const vx = Math.sqrt(3) * (aq + ar / 2), vy = 1.5 * ar;
        vertices.set(key, { id: vertices.size, x: +vx.toFixed(3), y: +vy.toFixed(3), hexes: [], edges: [] });
      }
      const v = vertices.get(key);
      if (!v.hexes.includes(hi)) v.hexes.push(hi);
      cornerIds.push(v.id);
    }
    for (let i = 0; i < 6; i++) {
      const a = cornerIds[i], b = cornerIds[(i + 1) % 6];
      const key = Math.min(a, b) + '-' + Math.max(a, b);
      if (!edges.has(key)) edges.set(key, { id: edges.size, a: Math.min(a, b), b: Math.max(a, b), hexes: [], port: null });
      const e = edges.get(key);
      if (!e.hexes.includes(hi)) e.hexes.push(hi);
    }
    return { q, r, x: +x.toFixed(3), y: +y.toFixed(3), resource: null, number: null, robber: false };
  });
  const vlist = [...vertices.values()];
  const elist = [...edges.values()];
  elist.forEach((e) => { vlist[e.a].edges.push(e.id); vlist[e.b].edges.push(e.id); });
  // Ports on 9 of the 18 border edges, spaced around the board.
  const centerX = hexes.reduce((s, h) => s + h.x, 0) / hexes.length;
  const centerY = hexes.reduce((s, h) => s + h.y, 0) / hexes.length;
  const border = elist.filter((e) => e.hexes.length === 1);
  border.forEach((e) => {
    const mx = (vlist[e.a].x + vlist[e.b].x) / 2 - centerX;
    const my = (vlist[e.a].y + vlist[e.b].y) / 2 - centerY;
    e.angle = Math.atan2(my, mx);
  });
  border.sort((a, b) => a.angle - b.angle);
  const portEdges = border.filter((_, i) => i % 2 === 0);
  shuffle(CO_PORT_TYPES).forEach((type, i) => { portEdges[i].port = type; });
  // Resources and number tokens. 6 and 8 never sit next to each other.
  const resources = shuffle(CO_RESOURCES);
  hexes.forEach((h, i) => { h.resource = resources[i]; });
  let numbers = shuffle(CO_NUMBERS);
  for (let attempt = 0; attempt < 60; attempt++) {
    const cand = shuffle(CO_NUMBERS);
    const numByHex = {};
    let ni = 0;
    hexes.forEach((h, i) => { if (h.resource !== 'desert') numByHex[i] = cand[ni++]; });
    let ok = true;
    for (const e of elist) {
      if (e.hexes.length === 2) {
        const n1 = numByHex[e.hexes[0]], n2 = numByHex[e.hexes[1]];
        if ((n1 === 6 || n1 === 8) && (n2 === 6 || n2 === 8)) { ok = false; break; }
      }
    }
    numbers = cand;
    if (ok) break;
  }
  let ni = 0;
  hexes.forEach((h) => {
    if (h.resource === 'desert') { h.robber = true; h.number = null; }
    else h.number = numbers[ni++];
  });
  return { hexes, vertices: vlist, edges: elist };
}
function newColonistsGame(room) {
  const participants = Object.values(room.players).slice(0, 4).map((p) => p.id);
  const board = buildColonistsBoard();
  const ps = {};
  participants.forEach((id, i) => {
    ps[id] = {
      name: room.players[id].name,
      color: CO_COLORS[i],
      resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
      settlements: [], cities: [], roads: [],
      devCards: [], knights: 0, vp: 0,
      longestRoad: 0, hasLongestRoad: false, hasLargestArmy: false,
      points: 0, left: false
    };
  });
  const setupOrder = [...participants, ...participants.slice().reverse()];
  room.colonists = {
    participants, board, ps,
    phase: 'setup', setupOrder, setupIndex: 0, setupStage: 'settlement', setupSettlement: null,
    turnIndex: 0, turnCount: 0, dice: null, hasRolled: false,
    devDeck: shuffle(CO_DEV_DECK), devBoughtThisTurn: false, devPlayedThisTurn: false,
    freeRoads: 0, pendingPlenty: false,
    robber: { phase: null, discards: {}, mover: null, victimChoices: null, fromKnight: false },
    tradeOffer: null, log: ['Game started. Place your first settlement.'],
    winner: null, winReason: '', testDice: null
  };
  emitColonists(room);
}
function coLog(room, msg) {
  const s = room.colonists;
  s.log.push(msg);
  if (s.log.length > 30) s.log = s.log.slice(-30);
}
function coActivePlayers(room) {
  const s = room.colonists;
  return s.participants.filter((id) => !s.ps[id].left);
}
function coPoints(s, id) {
  const p = s.ps[id];
  return p.settlements.length + p.cities.length * 2 + p.vp +
    (p.hasLongestRoad ? 2 : 0) + (p.hasLargestArmy ? 2 : 0);
}
function coLongestRoadFor(s, id) {
  const p = s.ps[id];
  if (p.roads.length === 0) return 0;
  const adj = new Map();
  p.roads.forEach((eid) => {
    const e = s.board.edges[eid];
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a).push({ to: e.b, edge: eid });
    adj.get(e.b).push({ to: e.a, edge: eid });
  });
  let best = 0;
  const dfs = (v, used, len) => {
    if (len > best) best = len;
    (adj.get(v) || []).forEach(({ to, edge }) => {
      if (used.has(edge)) return;
      used.add(edge);
      dfs(to, used, len + 1);
      used.delete(edge);
    });
  };
  adj.forEach((_, v) => dfs(v, new Set(), 0));
  return best;
}
function coRecomputeTitles(room) {
  const s = room.colonists;
  const lens = {};
  s.participants.forEach((id) => { lens[id] = coLongestRoadFor(s, id); s.ps[id].longestRoad = lens[id]; });
  const maxLen = Math.max(...Object.values(lens));
  if (maxLen >= 5) {
    const holders = s.participants.filter((id) => lens[id] === maxLen);
    const cur = s.participants.find((id) => s.ps[id].hasLongestRoad);
    if (cur && lens[cur] === maxLen) {
      // Current holder keeps it on a tie.
    } else if (holders.length === 1) {
      s.participants.forEach((id) => { s.ps[id].hasLongestRoad = false; });
      s.ps[holders[0]].hasLongestRoad = true;
    }
  } else {
    s.participants.forEach((id) => { s.ps[id].hasLongestRoad = false; });
  }
  const maxKn = Math.max(...s.participants.map((id) => s.ps[id].knights));
  if (maxKn >= 3) {
    const holders = s.participants.filter((id) => s.ps[id].knights === maxKn);
    const cur = s.participants.find((id) => s.ps[id].hasLargestArmy);
    if (cur && s.ps[cur].knights === maxKn) {
      // Current holder keeps it on a tie.
    } else if (holders.length === 1) {
      s.participants.forEach((id) => { s.ps[id].hasLargestArmy = false; });
      s.ps[holders[0]].hasLargestArmy = true;
    }
  } else {
    s.participants.forEach((id) => { s.ps[id].hasLargestArmy = false; });
  }
  s.participants.forEach((id) => { s.ps[id].points = coPoints(s, id); });
}
function coCheckWin(room) {
  const s = room.colonists;
  if (s.phase === 'over') return false;
  const winner = s.participants.find((id) => s.ps[id].points >= 10);
  if (!winner) return false;
  s.phase = 'over';
  s.winner = winner;
  s.winReason = s.ps[winner].name + ' reached 10 victory points and wins the game.';
  coLog(room, s.winReason);
  return true;
}
function coVertexOccupied(s, vid) {
  return s.participants.some((id) => s.ps[id].settlements.includes(vid) || s.ps[id].cities.includes(vid));
}
function coVertexNeighbors(s, vid) {
  const v = s.board.vertices[vid];
  const out = new Set();
  v.edges.forEach((eid) => {
    const e = s.board.edges[eid];
    out.add(e.a === vid ? e.b : e.a);
  });
  return [...out];
}
function coCanPlaceSettlement(s, id, vid, isSetup) {
  if (coVertexOccupied(s, vid)) return 'That spot is already taken.';
  if (coVertexNeighbors(s, vid).some((n) => coVertexOccupied(s, n))) return 'Settlements must be at least 2 spaces apart.';
  if (!isSetup) {
    const p = s.ps[id];
    const connected = p.roads.some((eid) => {
      const e = s.board.edges[eid];
      return e.a === vid || e.b === vid;
    });
    if (!connected) return 'A settlement must connect to one of your roads.';
    if (p.settlements.length >= 5) return 'You have no settlements left.';
  }
  return null;
}
function coCanPlaceRoad(s, id, eid, setupVertex) {
  const e = s.board.edges[eid];
  if (!e) return 'No such road spot.';
  if (s.participants.some((pid) => s.ps[pid].roads.includes(eid))) return 'That road is already built.';
  const p = s.ps[id];
  if (p.roads.length >= 15) return 'You have no roads left.';
  if (setupVertex !== null && setupVertex !== undefined) {
    if (e.a !== setupVertex && e.b !== setupVertex) return 'The road must touch your new settlement.';
    return null;
  }
  const touchesOwn = p.settlements.concat(p.cities).some((v) => v === e.a || v === e.b) ||
    p.roads.some((rid) => {
      const r = s.board.edges[rid];
      return r.a === e.a || r.b === e.a || r.a === e.b || r.b === e.b;
    });
  if (!touchesOwn) return 'The road must connect to your roads or buildings.';
  return null;
}
function coHas(s, id, cost) {
  return Object.entries(cost).every(([r, n]) => s.ps[id].resources[r] >= n);
}
function coPay(s, id, cost) {
  Object.entries(cost).forEach(([r, n]) => { s.ps[id].resources[r] -= n; });
}
function coGive(s, id, res, n) { s.ps[id].resources[res] += n; }
function coTotalCards(p) { return Object.values(p.resources).reduce((a, b) => a + b, 0); }
function coPlayerPorts(s, id) {
  const p = s.ps[id];
  const spots = new Set();
  p.settlements.concat(p.cities).forEach((vid) => {
    const v = s.board.vertices[vid];
    v.edges.forEach((eid) => {
      const e = s.board.edges[eid];
      if (e.port) spots.add(e.port);
    });
  });
  return spots;
}
function coBankRate(s, id, giveRes) {
  const ports = coPlayerPorts(s, id);
  if (ports.has(giveRes)) return 2;
  if (ports.has('generic')) return 3;
  return 4;
}
function coProduce(room, total) {
  const s = room.colonists;
  s.board.hexes.forEach((h, hi) => {
    if (h.number !== total || h.robber || h.resource === 'desert') return;
    s.board.vertices.filter((v) => v.hexes.includes(hi)).forEach((v) => {
      s.participants.forEach((id) => {
        const p = s.ps[id];
        if (p.settlements.includes(v.id)) coGive(s, id, h.resource, 1);
        if (p.cities.includes(v.id)) coGive(s, id, h.resource, 2);
      });
    });
  });
}
function coRollDice(room) {
  const s = room.colonists;
  let d1, d2;
  if (s.testDice) { ({ d1, d2 } = s.testDice); s.testDice = null; }
  else { d1 = 1 + Math.floor(Math.random() * 6); d2 = 1 + Math.floor(Math.random() * 6); }
  s.dice = { d1, d2, total: d1 + d2 };
  s.hasRolled = true;
  const name = s.ps[s.participants[s.turnIndex]].name;
  coLog(room, name + ' rolled ' + d1 + ' + ' + d2 + ' = ' + (d1 + d2) + '.');
  if (d1 + d2 === 7) coStartDiscard(room);
  else coProduce(room, d1 + d2);
}
function coStartDiscard(room) {
  const s = room.colonists;
  const discards = {};
  s.participants.forEach((id) => {
    const n = coTotalCards(s.ps[id]);
    if (n > 7) discards[id] = Math.floor(n / 2);
  });
  if (Object.keys(discards).length === 0) {
    coStartRobberMove(room, s.participants[s.turnIndex], false);
    return;
  }
  s.robber.phase = 'discard';
  s.robber.discards = discards;
  coLog(room, 'A 7 was rolled. Players with more than 7 cards must discard half.');
}
function coStartRobberMove(room, moverId, fromKnight) {
  const s = room.colonists;
  s.robber.phase = 'move';
  s.robber.mover = moverId;
  s.robber.fromKnight = fromKnight;
  s.robber.victimChoices = null;
}
function coMoveRobber(room, moverId, hexIndex) {
  const s = room.colonists;
  const cur = s.board.hexes.findIndex((h) => h.robber);
  if (hexIndex === cur) return 'Pick a different tile for the robber.';
  s.board.hexes[cur].robber = false;
  s.board.hexes[hexIndex].robber = true;
  const victims = [];
  s.board.vertices.filter((v) => v.hexes.includes(hexIndex)).forEach((v) => {
    s.participants.forEach((id) => {
      if (id === moverId) return;
      const p = s.ps[id];
      if ((p.settlements.includes(v.id) || p.cities.includes(v.id)) && !victims.includes(id)) victims.push(id);
    });
  });
  if (victims.length === 0) {
    coLog(room, s.ps[moverId].name + ' moved the robber. No one to steal from.');
    s.robber.phase = null; s.robber.mover = null;
    return null;
  }
  if (victims.length === 1) {
    coStealFrom(room, moverId, victims[0]);
    s.robber.phase = null; s.robber.mover = null;
    return null;
  }
  s.robber.victimChoices = victims;
  return null;
}
function coStealFrom(room, moverId, victimId) {
  const s = room.colonists;
  const v = s.ps[victimId];
  const held = Object.entries(v.resources).filter(([, n]) => n > 0);
  if (held.length === 0) {
    coLog(room, s.ps[moverId].name + ' moved the robber but ' + v.name + ' had no cards to steal.');
    return;
  }
  const [res] = held[Math.floor(Math.random() * held.length)];
  v.resources[res] -= 1;
  s.ps[moverId].resources[res] += 1;
  coLog(room, s.ps[moverId].name + ' stole a ' + CO_RES_LABEL[res].toLowerCase() + ' from ' + v.name + '.');
}
function coEndTurn(room) {
  const s = room.colonists;
  s.tradeOffer = null;
  s.devBoughtThisTurn = false;
  s.devPlayedThisTurn = false;
  s.freeRoads = 0;
  s.pendingPlenty = false;
  s.dice = null;
  s.hasRolled = false;
  let next = (s.turnIndex + 1) % s.participants.length;
  let guard = 0;
  while (s.ps[s.participants[next]].left && guard < s.participants.length) {
    next = (next + 1) % s.participants.length;
    guard += 1;
  }
  s.turnIndex = next;
  s.turnCount += 1;
  coLog(room, s.ps[s.participants[next]].name + "'s turn.");
}
function coAdvanceSetup(room) {
  const s = room.colonists;
  s.setupIndex += 1;
  s.setupStage = 'settlement';
  s.setupSettlement = null;
  if (s.setupIndex >= s.setupOrder.length) {
    s.phase = 'play';
    s.turnIndex = 0;
    coLog(room, 'Setup done. ' + s.ps[s.participants[0]].name + ' starts.');
  }
}
function emitColonists(room) {
  const s = room.colonists;
  if (!s) return;
  const settlements = [];
  s.participants.forEach((id) => {
    s.ps[id].settlements.forEach((v) => settlements.push({ vertex: v, player: id, kind: 'settlement' }));
    s.ps[id].cities.forEach((v) => settlements.push({ vertex: v, player: id, kind: 'city' }));
  });
  const roads = [];
  s.participants.forEach((id) => s.ps[id].roads.forEach((e) => roads.push({ edge: e, player: id })));
  const cur = s.participants[s.turnIndex];
  const setupPlayerId = s.phase === 'setup' ? s.setupOrder[s.setupIndex] : null;
  viewers(room).forEach((p) => {
    const sock = io.sockets.sockets.get(p.id);
    if (!sock) return;
    const isParticipant = s.participants.includes(p.id);
    const me = isParticipant ? s.ps[p.id] : null;
    const bankRates = {};
    if (me) Object.keys(CO_RES_LABEL).forEach((r) => { bankRates[r] = coBankRate(s, p.id, r); });
    sock.emit('colonistsState', {
      phase: s.phase,
      setupStage: s.phase === 'setup' ? s.setupStage : null,
      setupPlayerId, setupPlayerName: setupPlayerId ? s.ps[setupPlayerId].name : null,
      turnId: cur, turnName: s.ps[cur].name,
      dice: s.dice, hasRolled: s.hasRolled,
      board: s.board,
      players: s.participants.map((id) => {
        const pp = s.ps[id];
        return {
          id, name: pp.name, color: pp.color, points: pp.points,
          settlements: pp.settlements.length, cities: pp.cities.length,
          roads: pp.roads.length, knights: pp.knights, vp: pp.vp,
          longestRoad: pp.longestRoad, hasLongestRoad: pp.hasLongestRoad,
          largestArmy: pp.hasLargestArmy, cards: coTotalCards(pp),
          devCount: pp.devCards.length, left: pp.left,
          isCurrent: id === cur
        };
      }),
      me: me ? {
        id: p.id, resources: me.resources, bankRates,
        devCards: me.devCards.map((c) => ({
          type: c.type,
          canPlay: c.type !== 'victory' && c.boughtTurn < s.turnCount && !s.devPlayedThisTurn &&
            s.phase === 'play' && cur === p.id && s.robber.phase === null && !s.pendingPlenty
        })),
        freeRoads: s.freeRoads,
        canRoll: s.phase === 'play' && cur === p.id && !s.hasRolled && s.robber.phase === null,
        canEnd: s.phase === 'play' && cur === p.id && s.hasRolled && s.robber.phase === null && !s.pendingPlenty,
        isSetupTurn: s.phase === 'setup' && setupPlayerId === p.id
      } : null,
      settlements, roads,
      robber: {
        phase: s.robber.phase,
        discardsOwed: s.robber.discards[p.id] || 0,
        moverId: s.robber.mover, moverName: s.robber.mover ? s.ps[s.robber.mover].name : null,
        victimChoices: s.robber.mover === p.id ? (s.robber.victimChoices || []).map((id) => ({ id, name: s.ps[id].name })) : null
      },
      pendingPlenty: s.pendingPlenty && cur === p.id,
      tradeOffer: s.tradeOffer,
      log: s.log.slice(-8),
      winner: s.winner, winnerName: s.winner ? s.ps[s.winner].name : null, winReason: s.winReason,
      devDeckCount: s.devDeck.length
    });
  });
}

function launchGame(room, game, socket) {
  const def = GAMES[game];
  if (!def) return;
  if (Object.keys(room.players).length < def.min) {
    socket.emit('gameError', { message: def.name + ' needs at least ' + def.min + ' players in the room.' });
    return;
  }
  room.game = game;
  room.pendingGame = game;
  room.codenames = null; room.chameleon = null; room.colonists = null;
  if (game === 'chameleon') newChameleonRound(room);
  else if (game === 'colonists') newColonistsGame(room);
  else room.codenames = newCodenamesBoard();
  io.to(room.code).emit('gameStarted', { game });
  broadcastRoom(room);
  if (game === 'codenames') emitCodenames(room);
}

// ---------------------------------------------------------------- Socket.IO
// Remove a player or screen for real (after the grace window, or at once if GRACE_MS is 0).
function dropMember(leaverId, code) {
  const room = rooms.get(code);
  if (!room) return;
  if (room.screens[leaverId]) {
    delete room.screens[leaverId];
    if (Object.keys(room.players).length === 0 && Object.keys(room.screens).length === 0) rooms.delete(code);
    else broadcastRoom(room);
    return;
  }
  if (!room.players[leaverId]) return;
  const wasChameleon = room.game === 'chameleon' && room.chameleon;
  const s = wasChameleon ? room.chameleon : null;
  const chameleonLeft = !!(s && s.chameleonId === leaverId);
  const wasParticipant = !!(s && s.participants.includes(leaverId));
  const idxInOrder = s ? s.order.indexOf(leaverId) : -1;
  delete room.players[leaverId];
  if (Object.keys(room.players).length === 0) {
    if (Object.keys(room.screens).length === 0) rooms.delete(room.code);
    else { room.hostId = null; broadcastRoom(room); }
    return;
  }
  if (leaverId === room.hostId) {
    const next = Object.values(room.players)[0];
    next.isHost = true;
    room.hostId = next.id;
  }
  if (wasChameleon && s.phase !== 'over') {
    s.participants = s.participants.filter((id) => id !== leaverId);
    s.order = s.order.filter((id) => id !== leaverId);
    delete s.votes[leaverId];
    Object.keys(s.votes).forEach((voter) => { if (s.votes[voter] === leaverId) delete s.votes[voter]; });
    if (idxInOrder !== -1 && idxInOrder < s.clueIndex) s.clueIndex -= 1;
    if (chameleonLeft) {
      s.winner = 'players';
      s.winReason = 'The Chameleon left the game. The other players win the round.';
      s.phase = 'over';
      awardChameleonWin(room, 'players');
    } else if (s.participants.length < 3) {
      s.winReason = 'Not enough players left. Round over.';
      s.phase = 'over';
    } else if (s.phase === 'clue') {
      if (s.clueIndex >= s.order.length) s.phase = 'vote';
    } else if (s.phase === 'vote') {
      if (Object.keys(s.votes).length >= s.participants.length) tallyChameleonVotes(room);
    }
    emitChameleon(room);
  }
  if (room.game === 'colonists' && room.colonists) {
    const cs = room.colonists;
    const wasCoParticipant = cs.participants.includes(leaverId);
    if (wasCoParticipant && cs.phase !== 'over') {
      const curSetup = cs.phase === 'setup' ? cs.setupOrder[cs.setupIndex] : null;
      cs.ps[leaverId].left = true;
      if (cs.phase === 'setup') {
        cs.setupOrder = cs.setupOrder.filter((id) => id !== leaverId);
        if (cs.setupOrder[cs.setupIndex] !== curSetup) {
          cs.setupStage = 'settlement';
          cs.setupSettlement = null;
        }
        if (cs.setupIndex >= cs.setupOrder.length) {
          cs.phase = 'play';
          cs.turnIndex = 0;
          coLog(room, 'Setup done. ' + cs.ps[cs.participants[0]].name + ' starts.');
        }
      }
      if (cs.robber.phase === 'discard' && cs.robber.discards[leaverId] !== undefined) {
        delete cs.robber.discards[leaverId];
        if (Object.keys(cs.robber.discards).length === 0) {
          cs.robber.phase = null;
          coStartRobberMove(room, cs.participants[cs.turnIndex], false);
        }
      }
      if (cs.robber.phase === 'move' && cs.robber.mover === leaverId) {
        cs.robber.phase = null; cs.robber.mover = null; cs.robber.victimChoices = null;
      }
      if (cs.tradeOffer && cs.tradeOffer.from === leaverId) cs.tradeOffer = null;
      if (cs.phase === 'play' && cs.participants[cs.turnIndex] === leaverId) coEndTurn(room);
      if (coActivePlayers(room).length < 3) {
        cs.phase = 'over';
        const remaining = cs.participants.filter((id) => !cs.ps[id].left)
          .sort((a, b) => cs.ps[b].points - cs.ps[a].points);
        if (remaining.length > 0) {
          cs.winner = remaining[0];
          cs.winReason = 'Not enough players left. ' + cs.ps[remaining[0]].name + ' had the most points and wins.';
        } else {
          cs.winReason = 'Not enough players left. Game over.';
        }
        coLog(room, cs.winReason);
      }
      emitColonists(room);
    }
  }
  broadcastRoom(room);
  if (room.game === 'codenames') emitCodenames(room);
}

const pendingDrops = new Map();

// A dropped player (seat still held) comes back by typing the same name. Their old socket id is
// replaced with the new one everywhere in the room state. Socket ids are long random strings,
// so a plain find-and-replace over the state objects is safe.
function rekey(node, oldId, newId, seen) {
  seen = seen || new Set();
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    node.forEach((v, i) => { if (v === oldId) node[i] = newId; else rekey(v, oldId, newId, seen); });
    return;
  }
  Object.keys(node).forEach((k) => {
    let v = node[k];
    if (v === oldId) { node[k] = newId; v = newId; }
    if (k === oldId) { node[newId] = v; delete node[k]; }
    rekey(v, oldId, newId, seen);
  });
}
function reclaimSeat(room, oldId, socket) {
  clearTimeout(pendingDrops.get(oldId));
  pendingDrops.delete(oldId);
  const newId = socket.id;
  // keep the player's place in the list
  room.players = Object.fromEntries(Object.entries(room.players).map(([k, v]) => [k === oldId ? newId : k, v]));
  room.players[newId].id = newId;
  if (room.hostId === oldId) room.hostId = newId;
  [room.scores, room.chameleon, room.colonists, room.codenames].forEach((st) => rekey(st, oldId, newId));
}
io.on('connection', (socket) => {
  // Same player back within the grace window: cancel their pending removal.
  if (socket.recovered && pendingDrops.has(socket.id)) {
    clearTimeout(pendingDrops.get(socket.id));
    pendingDrops.delete(socket.id);
  }
  // role 'screen' = a TV/laptop that shows the shared view and does not play.
  // role 'player' (default) = phones-only room, the creator is the host player.
  socket.on('createRoom', ({ name, role, game }) => {
    const code = makeCode();
    const isScreen = role === 'screen';
    const room = {
      code, hostId: null, players: {}, screens: {}, mode: isScreen ? 'tv' : 'phones',
      pendingGame: GAMES[game] ? game : null, game: null,
      codenames: null, chameleon: null, colonists: null, scores: {}
    };
    rooms.set(code, room);
    socket.data.roomCode = code;
    socket.join(code);
    if (isScreen) {
      room.screens[socket.id] = { id: socket.id, name: 'TV', isScreen: true, team: null, spymaster: false };
      socket.data.role = 'screen';
      socket.emit('roomCreated', { code, role: 'screen', mode: room.mode, pendingGame: room.pendingGame });
    } else {
      const cleanName = String(name || 'Player').trim().slice(0, 20) || 'Player';
      room.hostId = socket.id;
      room.players[socket.id] = { id: socket.id, name: cleanName, isHost: true, team: null, spymaster: false };
      socket.emit('roomCreated', { code, role: 'player', player: room.players[socket.id], mode: room.mode, pendingGame: room.pendingGame });
    }
    broadcastRoom(room);
  });

  socket.on('joinRoom', ({ code, name }) => {
    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanName = String(name || 'Player').trim().slice(0, 20) || 'Player';
    const room = rooms.get(cleanCode);
    if (!room) return socket.emit('joinError', { message: 'Room not found. Check the 4-letter code and try again.' });
    if (Object.keys(room.players).length >= 20) return socket.emit('joinError', { message: 'That room is full.' });
    // Same name as a player who dropped (seat still held): give them their seat back.
    const same = Object.values(room.players).find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
    if (same && pendingDrops.has(same.id)) {
      reclaimSeat(room, same.id, socket);
      socket.data.roomCode = cleanCode;
      socket.join(cleanCode);
      socket.emit('roomJoined', { code: cleanCode, player: room.players[socket.id], mode: room.mode, pendingGame: room.pendingGame, rejoined: true });
      broadcastRoom(room);
      if (room.game === 'codenames' && room.codenames) emitCodenames(room);
      if (room.game === 'chameleon' && room.chameleon) emitChameleon(room);
      if (room.game === 'colonists' && room.colonists) emitColonists(room);
      return;
    }
    if (same) return socket.emit('joinError', { message: 'That name is already in this room. Pick a different name.' });
    // In a TV room the first phone to join is the host (VIP): they press Start.
    const becomesHost = !room.hostId;
    if (becomesHost) room.hostId = socket.id;
    room.players[socket.id] = { id: socket.id, name: cleanName, isHost: becomesHost, team: null, spymaster: false };
    socket.data.roomCode = cleanCode;
    socket.join(cleanCode);
    socket.emit('roomJoined', { code: cleanCode, player: room.players[socket.id], mode: room.mode, pendingGame: room.pendingGame });
    broadcastRoom(room);
    if (room.game === 'codenames' && room.codenames) emitCodenames(room);
    if (room.game === 'chameleon' && room.chameleon) emitChameleon(room);
    if (room.game === 'colonists' && room.colonists) emitColonists(room);
  });

  socket.on('setTeam', ({ team }) => {
    const room = getRoomForSocket(socket);
    if (!room || !room.players[socket.id]) return;
    if (team !== 'red' && team !== 'blue' && team !== null) return;
    room.players[socket.id].team = team;
    if (team === null) room.players[socket.id].spymaster = false;
    broadcastRoom(room);
    if (room.game === 'codenames') emitCodenames(room);
  });

  socket.on('setSpymaster', ({ spymaster }) => {
    const room = getRoomForSocket(socket);
    if (!room || !room.players[socket.id]) return;
    room.players[socket.id].spymaster = !!spymaster;
    broadcastRoom(room);
    if (room.game === 'codenames') emitCodenames(room);
  });

  // Controller (host phone or TV) picks which game the room will play.
  socket.on('chooseGame', ({ game }) => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket) || room.game || !GAMES[game]) return;
    room.pendingGame = game;
    broadcastRoom(room);
  });
  socket.on('startGame', () => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket) || room.game) return;
    if (!room.pendingGame) return socket.emit('gameError', { message: 'Pick a game first.' });
    launchGame(room, room.pendingGame, socket);
  });
  // Old one-step event: pick and start at once.
  socket.on('selectGame', ({ game }) => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket) || !GAMES[game]) return;
    room.pendingGame = game;
    launchGame(room, game, socket);
  });

  socket.on('newBoard', () => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket) || room.game !== 'codenames') return;
    room.codenames = newCodenamesBoard();
    emitCodenames(room);
  });

  socket.on('endGame', () => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket)) return;
    room.game = null; room.codenames = null; room.chameleon = null; room.colonists = null;
    Object.values(room.players).forEach((p) => { p.team = null; p.spymaster = false; });
    io.to(room.code).emit('backToLobby', {});
    broadcastRoom(room);
  });

  socket.on('submitClue', ({ clue, number }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'codenames' || !room.codenames) return;
    const player = room.players[socket.id];
    const state = room.codenames;
    if (!player || state.winner) return;
    if (!player.spymaster || player.team !== state.turn) return;
    const cleanClue = String(clue || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const num = parseInt(number, 10);
    if (!cleanClue || cleanClue.includes(' ') || isNaN(num) || num < 0 || num > 9) return;
    if (state.board.some((c) => c.word === cleanClue)) return;
    state.currentClue = { text: cleanClue, number: num, by: player.name, team: state.turn };
    state.guessesLeft = num + 1;
    state.clueHistory.push({ text: cleanClue, number: num, team: state.turn, by: player.name });
    emitCodenames(room);
  });

  socket.on('guessCard', ({ index }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'codenames' || !room.codenames) return;
    const player = room.players[socket.id];
    const state = room.codenames;
    if (!player || state.winner) return;
    if (player.spymaster || player.team !== state.turn) return;
    if (!state.currentClue || state.guessesLeft <= 0) return;
    const card = state.board[index];
    if (!card || card.revealed) return;
    card.revealed = true;
    const counts = codenamesCounts(state);
    if (card.color === 'assassin') {
      state.winner = state.turn === 'red' ? 'blue' : 'red';
      state.winReason = player.name + ' hit the assassin. ' + (state.winner === 'red' ? 'Red' : 'Blue') + ' wins.';
      state.currentClue = null; state.guessesLeft = 0;
    } else if (card.color === state.turn) {
      state.guessesLeft -= 1;
      if (counts[state.turn] === 0) {
        state.winner = state.turn;
        state.winReason = (state.turn === 'red' ? 'Red' : 'Blue') + ' found all of their words.';
        state.currentClue = null; state.guessesLeft = 0;
      } else if (state.guessesLeft <= 0) {
        endCodenamesTurn(room);
      }
    } else if (card.color === 'neutral') {
      endCodenamesTurn(room);
    } else {
      if (counts[card.color] === 0) {
        state.winner = card.color;
        state.winReason = (card.color === 'red' ? 'Red' : 'Blue') + ' found all of their words.';
        state.currentClue = null; state.guessesLeft = 0;
      } else {
        endCodenamesTurn(room);
      }
    }
    emitCodenames(room);
  });

  socket.on('submitChameleonClue', ({ clue }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'chameleon' || !room.chameleon) return;
    const s = room.chameleon;
    if (s.phase !== 'clue') return;
    if (!s.participants.includes(socket.id)) return;
    if (s.order[s.clueIndex] !== socket.id) return;
    const clean = String(clue || '').trim().toUpperCase();
    // One word, letters only, and never the secret word itself.
    if (!clean || !/^[A-Z]+$/.test(clean)) return;
    if (clean === s.word) return;
    s.clues.push({ id: socket.id, name: room.players[socket.id].name, clue: clean });
    s.clueIndex += 1;
    if (s.clueIndex >= s.order.length) s.phase = 'vote';
    emitChameleon(room);
  });

  socket.on('submitChameleonVote', ({ targetId }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'chameleon' || !room.chameleon) return;
    const s = room.chameleon;
    if (s.phase !== 'vote') return;
    if (!s.participants.includes(socket.id)) return;
    if (targetId === socket.id) return;
    if (!s.participants.includes(targetId)) return;
    if (s.votes[socket.id]) return;
    s.votes[socket.id] = targetId;
    if (Object.keys(s.votes).length >= s.participants.length) tallyChameleonVotes(room);
    emitChameleon(room);
  });

  socket.on('submitChameleonGuess', ({ guess }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'chameleon' || !room.chameleon) return;
    const s = room.chameleon;
    if (s.phase !== 'guess') return;
    if (socket.id !== s.chameleonId) return;
    const clean = String(guess || '').trim().toUpperCase();
    if (!clean) return;
    if (clean === s.word) {
      s.winner = 'chameleon';
      s.winReason = 'The Chameleon guessed the secret word: ' + s.word + '. The Chameleon wins the round.';
      awardChameleonWin(room, 'chameleon');
    } else {
      s.winner = 'players';
      s.winReason = 'The Chameleon guessed "' + clean + '" but the word was ' + s.word + '. The other players win the round.';
      awardChameleonWin(room, 'players');
    }
    s.phase = 'over';
    emitChameleon(room);
  });

  socket.on('newChameleonRound', () => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket) || room.game !== 'chameleon') return;
    if (Object.keys(room.players).length < 3) return;
    newChameleonRound(room);
  });

  // ---------- Colonists ----------
  socket.on('colonistsPlaceSettlement', ({ vertex }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase === 'over') return;
    const vid = parseInt(vertex, 10);
    if (isNaN(vid) || !s.board.vertices[vid]) return;
    if (s.phase === 'setup') {
      if (s.setupOrder[s.setupIndex] !== socket.id || s.setupStage !== 'settlement') return;
      const err = coCanPlaceSettlement(s, socket.id, vid, true);
      if (err) return socket.emit('gameError', { message: err });
      p.settlements.push(vid);
      if (s.setupIndex >= s.participants.length) {
        s.board.vertices[vid].hexes.forEach((hi) => {
          const h = s.board.hexes[hi];
          if (h.resource !== 'desert') coGive(s, socket.id, h.resource, 1);
        });
        coLog(room, p.name + ' placed a second settlement and collected starting resources.');
      } else {
        coLog(room, p.name + ' placed a settlement.');
      }
      s.setupStage = 'road';
      s.setupSettlement = vid;
      coRecomputeTitles(room);
      emitColonists(room);
      return;
    }
    if (s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase) return;
    const err = coCanPlaceSettlement(s, socket.id, vid, false);
    if (err) return socket.emit('gameError', { message: err });
    if (!coHas(s, socket.id, CO_COSTS.settlement)) return socket.emit('gameError', { message: 'Not enough resources for a settlement.' });
    coPay(s, socket.id, CO_COSTS.settlement);
    p.settlements.push(vid);
    coLog(room, p.name + ' built a settlement.');
    coRecomputeTitles(room);
    coCheckWin(room);
    emitColonists(room);
  });

  socket.on('colonistsPlaceRoad', ({ edge }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase === 'over') return;
    const eid = parseInt(edge, 10);
    if (isNaN(eid) || !s.board.edges[eid]) return;
    if (s.phase === 'setup') {
      if (s.setupOrder[s.setupIndex] !== socket.id || s.setupStage !== 'road') return;
      const err = coCanPlaceRoad(s, socket.id, eid, s.setupSettlement);
      if (err) return socket.emit('gameError', { message: err });
      p.roads.push(eid);
      coLog(room, p.name + ' placed a road.');
      coRecomputeTitles(room);
      coAdvanceSetup(room);
      emitColonists(room);
      return;
    }
    if (s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase) return;
    const err = coCanPlaceRoad(s, socket.id, eid, null);
    if (err) return socket.emit('gameError', { message: err });
    if (s.freeRoads > 0) {
      s.freeRoads -= 1;
      coLog(room, p.name + ' placed a free road (Road Building).');
    } else {
      if (!coHas(s, socket.id, CO_COSTS.road)) return socket.emit('gameError', { message: 'Not enough resources for a road.' });
      coPay(s, socket.id, CO_COSTS.road);
      coLog(room, p.name + ' built a road.');
    }
    p.roads.push(eid);
    coRecomputeTitles(room);
    coCheckWin(room);
    emitColonists(room);
  });

  socket.on('colonistsBuildCity', ({ vertex }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase) return;
    const vid = parseInt(vertex, 10);
    if (isNaN(vid) || !p.settlements.includes(vid)) return socket.emit('gameError', { message: 'You need one of your settlements there first.' });
    if (p.cities.length >= 4) return socket.emit('gameError', { message: 'You have no cities left.' });
    if (!coHas(s, socket.id, CO_COSTS.city)) return socket.emit('gameError', { message: 'Not enough resources for a city.' });
    coPay(s, socket.id, CO_COSTS.city);
    p.settlements = p.settlements.filter((v) => v !== vid);
    p.cities.push(vid);
    coLog(room, p.name + ' built a city.');
    coRecomputeTitles(room);
    coCheckWin(room);
    emitColonists(room);
  });

  socket.on('colonistsRollDice', () => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    if (s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.hasRolled || s.robber.phase) return;
    coRollDice(room);
    emitColonists(room);
  });

  socket.on('colonistsEndTurn', () => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    if (s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (!s.hasRolled || s.robber.phase || s.pendingPlenty) return;
    coEndTurn(room);
    emitColonists(room);
  });

  socket.on('colonistsBuyDev', () => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase || s.devBoughtThisTurn) return;
    if (s.devDeck.length === 0) return socket.emit('gameError', { message: 'The development card deck is empty.' });
    if (!coHas(s, socket.id, CO_COSTS.dev)) return socket.emit('gameError', { message: 'Not enough resources for a development card.' });
    coPay(s, socket.id, CO_COSTS.dev);
    const card = s.devDeck.pop();
    p.devCards.push({ type: card, boughtTurn: s.turnCount });
    if (card === 'victory') {
      p.vp += 1;
      coLog(room, p.name + ' bought a Victory Point card.');
    } else {
      coLog(room, p.name + ' bought a development card.');
    }
    s.devBoughtThisTurn = true;
    coRecomputeTitles(room);
    coCheckWin(room);
    emitColonists(room);
  });

  socket.on('colonistsPlayDev', ({ type, resource }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase || s.pendingPlenty || s.devPlayedThisTurn) return;
    if (type === 'victory') return socket.emit('gameError', { message: 'Victory Point cards count automatically. There is nothing to play.' });
    if (type !== 'knight' && type !== 'roadbuilding' && type !== 'plenty' && type !== 'monopoly') return socket.emit('gameError', { message: 'Unknown development card.' });
    const idx = p.devCards.findIndex((c) => c.type === type && c.boughtTurn < s.turnCount);
    if (idx === -1) return socket.emit('gameError', { message: 'You cannot play that card now.' });
    if (type === 'monopoly' && !CO_RES_LABEL[resource]) return socket.emit('gameError', { message: 'Pick a resource for Monopoly.' });
    p.devCards.splice(idx, 1);
    s.devPlayedThisTurn = true;
    if (type === 'knight') {
      p.knights += 1;
      coLog(room, p.name + ' played a Knight and moves the robber.');
      coRecomputeTitles(room);
      const won = coCheckWin(room);
      if (!won) coStartRobberMove(room, socket.id, true);
    } else if (type === 'roadbuilding') {
      s.freeRoads = 2;
      coLog(room, p.name + ' played Road Building. Place 2 free roads.');
    } else if (type === 'plenty') {
      s.pendingPlenty = true;
      coLog(room, p.name + ' played Year of Plenty. Pick any 2 resources.');
    } else if (type === 'monopoly') {
      let taken = 0;
      s.participants.forEach((id) => {
        if (id === socket.id) return;
        const n = s.ps[id].resources[resource];
        if (n > 0) { s.ps[id].resources[resource] = 0; taken += n; }
      });
      p.resources[resource] += taken;
      coLog(room, p.name + ' played Monopoly on ' + CO_RES_LABEL[resource].toLowerCase() + ' and took ' + taken + ' cards.');
    } else {
      return;
    }
    emitColonists(room);
  });

  socket.on('colonistsPlenty', ({ res1, res2 }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase !== 'play') return;
    if (!s.pendingPlenty || s.participants[s.turnIndex] !== socket.id) return;
    if (!CO_RES_LABEL[res1] || !CO_RES_LABEL[res2]) return;
    coGive(s, socket.id, res1, 1);
    coGive(s, socket.id, res2, 1);
    s.pendingPlenty = false;
    coLog(room, p.name + ' took ' + CO_RES_LABEL[res1].toLowerCase() + ' and ' + CO_RES_LABEL[res2].toLowerCase() + ' from the bank.');
    emitColonists(room);
  });

  socket.on('colonistsBankTrade', ({ give, get }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase) return;
    if (!CO_RES_LABEL[give] || !CO_RES_LABEL[get] || give === get) return;
    const rate = coBankRate(s, socket.id, give);
    if (p.resources[give] < rate) return socket.emit('gameError', { message: 'You need ' + rate + ' ' + CO_RES_LABEL[give].toLowerCase() + ' for that trade.' });
    p.resources[give] -= rate;
    p.resources[get] += 1;
    coLog(room, p.name + ' traded ' + rate + ' ' + CO_RES_LABEL[give].toLowerCase() + ' for 1 ' + CO_RES_LABEL[get].toLowerCase() + ' with the bank.');
    emitColonists(room);
  });

  socket.on('colonistsOfferTrade', ({ give, want }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left || s.phase !== 'play') return;
    if (s.participants[s.turnIndex] !== socket.id) return;
    if (s.robber.phase || s.tradeOffer) return;
    const clean = (obj) => {
      const out = {};
      if (!obj || typeof obj !== 'object') return null;
      for (const [r, n] of Object.entries(obj)) {
        const num = parseInt(n, 10);
        if (!CO_RES_LABEL[r] || isNaN(num) || num < 1 || num > 9) return null;
        out[r] = num;
      }
      return Object.keys(out).length ? out : null;
    };
    const g = clean(give), w = clean(want);
    if (!g || !w) return socket.emit('gameError', { message: 'Offer at least one resource on each side.' });
    if (!coHas(s, socket.id, g)) return socket.emit('gameError', { message: 'You do not have the resources you offered.' });
    s.tradeOffer = { from: socket.id, fromName: p.name, give: g, want: w };
    const fmt = (o) => Object.entries(o).map(([r, n]) => n + ' ' + CO_RES_LABEL[r].toLowerCase()).join(', ');
    coLog(room, p.name + ' offers ' + fmt(g) + ' for ' + fmt(w) + '.');
    emitColonists(room);
  });

  socket.on('colonistsAcceptTrade', () => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const offer = s.tradeOffer;
    if (!offer || offer.from === socket.id) return;
    const acceptor = s.ps[socket.id];
    const offerer = s.ps[offer.from];
    if (!acceptor || acceptor.left || !offerer || offerer.left) return;
    if (!coHas(s, socket.id, offer.want)) return socket.emit('gameError', { message: 'You do not have the resources to accept that trade.' });
    if (!coHas(s, offer.from, offer.give)) return socket.emit('gameError', { message: 'The offerer no longer has those resources.' });
    coPay(s, socket.id, offer.want);
    coPay(s, offer.from, offer.give);
    Object.entries(offer.want).forEach(([r, n]) => { offerer.resources[r] += n; });
    Object.entries(offer.give).forEach(([r, n]) => { acceptor.resources[r] += n; });
    coLog(room, acceptor.name + ' accepted ' + offer.fromName + "'s trade.");
    s.tradeOffer = null;
    emitColonists(room);
  });

  socket.on('colonistsCancelTrade', () => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    if (!s.tradeOffer || s.tradeOffer.from !== socket.id) return;
    s.tradeOffer = null;
    emitColonists(room);
  });

  socket.on('colonistsDiscard', ({ resources }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p || p.left) return;
    if (s.robber.phase !== 'discard') return;
    const owed = s.robber.discards[socket.id];
    if (!owed) return;
    let total = 0;
    const clean = {};
    for (const [r, n] of Object.entries(resources || {})) {
      const num = parseInt(n, 10);
      if (!CO_RES_LABEL[r] || isNaN(num) || num < 0) return;
      if (num > p.resources[r]) return socket.emit('gameError', { message: 'You do not have that many to discard.' });
      clean[r] = num;
      total += num;
    }
    if (total !== owed) return socket.emit('gameError', { message: 'Discard exactly ' + owed + ' cards.' });
    Object.entries(clean).forEach(([r, n]) => { p.resources[r] -= n; });
    delete s.robber.discards[socket.id];
    coLog(room, p.name + ' discarded ' + owed + ' cards.');
    if (Object.keys(s.robber.discards).length === 0) {
      s.robber.phase = null;
      coStartRobberMove(room, s.participants[s.turnIndex], false);
    }
    emitColonists(room);
  });

  socket.on('colonistsMoveRobber', ({ hex }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    if (s.robber.phase !== 'move' || s.robber.mover !== socket.id) return;
    const hi = parseInt(hex, 10);
    if (isNaN(hi) || !s.board.hexes[hi]) return;
    const err = coMoveRobber(room, socket.id, hi);
    if (err) return socket.emit('gameError', { message: err });
    emitColonists(room);
  });

  socket.on('colonistsSteal', ({ victim }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    if (s.robber.phase !== 'move' || s.robber.mover !== socket.id) return;
    if (!s.robber.victimChoices || !s.robber.victimChoices.includes(victim)) return;
    coStealFrom(room, socket.id, victim);
    s.robber.phase = null; s.robber.mover = null; s.robber.victimChoices = null;
    emitColonists(room);
  });

  socket.on('newColonistsGame', () => {
    const room = getRoomForSocket(socket);
    if (!room || !isController(room, socket) || room.game !== 'colonists') return;
    newColonistsGame(room);
  });

  // Test hook. Only active when COLONISTS_TEST=1. Used by the automated
  // test script to give resources, force dice and hand out dev cards so the
  // win path can be verified without playing dozens of turns.
  socket.on('colonistsTest', ({ action, resources, dev, d1, d2 }) => {
    if (process.env.COLONISTS_TEST !== '1') return;
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'colonists' || !room.colonists) return;
    const s = room.colonists;
    const p = s.ps[socket.id];
    if (!p) return;
    if (action === 'give' && resources) {
      Object.entries(resources).forEach(([r, n]) => {
        if (CO_RES_LABEL[r]) p.resources[r] += Math.max(0, parseInt(n, 10) || 0);
      });
    }
    if (action === 'dev' && dev && CO_DEV_DECK.includes(dev)) {
      p.devCards.push({ type: dev, boughtTurn: -1 });
      if (dev === 'victory') p.vp += 1;
    }
    if (action === 'dice') {
      s.testDice = { d1: Math.min(6, Math.max(1, parseInt(d1, 10) || 1)), d2: Math.min(6, Math.max(1, parseInt(d2, 10) || 1)) };
    }
    coRecomputeTitles(room);
    coCheckWin(room);
    emitColonists(room);
  });

  socket.on('disconnect', () => {
    const id = socket.id;
    const code = socket.data.roomCode;
    if (!code) return;
    if (GRACE_MS <= 0) return dropMember(id, code);
    pendingDrops.set(id, setTimeout(() => { pendingDrops.delete(id); dropMember(id, code); }, GRACE_MS));
  });
});

server.listen(PORT, () => console.log('Party Games running on port ' + PORT));
