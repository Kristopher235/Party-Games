// Catan (internal id 'colonists', files colonists.*). Settle, trade, build, and race to the target VP.
// Board math: pointy-top hexes in axial coords (q, r). A hex corner sits at axial
// (q + A/3, r + B/3), so the integer pair (3q + A, 3r + B) names a vertex exactly.
const { shuffle, maxBy } = require('./_util');
const MAPS = require('./data/colonists-maps');
const { THEMES, ALIAS: THEME_ALIAS, themeView } = require('./data/colonists-themes');

const TEST = process.env.COLONISTS_TEST === '1';
const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const RES_NAME = { wood: 'wood', brick: 'brick', sheep: 'sheep', wheat: 'wheat', ore: 'ore' };
const COSTS = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  dev: { sheep: 1, wheat: 1, ore: 1 }
};
const PIECES = { road: 15, settlement: 5, city: 4 };
const SEATS = [
  { key: 'red', name: 'Red', hex: '#e0363c' },
  { key: 'blue', name: 'Blue', hex: '#2f6fe4' },
  { key: 'orange', name: 'Orange', hex: '#f5891f' },
  { key: 'white', name: 'White', hex: '#f3efe4' },
  { key: 'green', name: 'Green', hex: '#3aa35a' },
  { key: 'brown', name: 'Brown', hex: '#8a5a34' }
];
const DEV_DECK = { knight: 14, vp: 5, roads: 2, plenty: 2, monopoly: 2 };
const DEV_NAME = { knight: 'Knight', vp: 'Victory Point', roads: 'Road Building', plenty: 'Year of Plenty', monopoly: 'Monopoly' };
const pips = (n) => (n ? 6 - Math.abs(7 - n) : 0);
const rnd = (n) => Math.floor(Math.random() * n);
const pickOne = (arr) => arr[rnd(arr.length)];

const meta = {
  id: 'colonists',
  name: 'Catan',
  emoji: '◇',
  tagline: 'Settle Catan. Trade, build and race to 10 points.',
  desc: 'The classic Catan trading game. Build roads, settlements and cities, trade with friends, and be first to the target score.',
  min: 2,
  max: 6,
  color: '#e9a23b',
  board3d: true, // Settings shows "3D board on the TV" (public/games/colonists3d.js)
  board3dDefault: true, // the TV opens on the 3D island; Settings can switch back to 2D
  board3dHelp: 'Real 3D island. The camera follows the play, the dice roll on the table and cards fly to their owners.',
  howTo: [
    'Everyone places 2 settlements and 2 roads to start.',
    'Roll the dice each turn. Tiles with that number pay anyone next to them.',
    'Trade with the bank or with friends. Anyone can counter an offer. Spend cards to build.',
    'A 7 moves the robber. First to the target score on their turn wins.'
  ]
};

const RANDOM_BOARD = 'surprise';
const mapOptions = [
  { value: 'random', label: 'Standard (randomized)' },
  { value: 'beginner', label: 'Beginner (fixed starter island)', hidden: true },
  { value: 'chaos', label: 'Chaos (any number anywhere)' },
  { value: 'lake', label: 'Crater Lake (ring island)', hidden: true },
  { value: 'small', label: 'Small island (quick, best for 3)' },
  { value: 'large', label: 'Large (5-6 players)' },
  { value: RANDOM_BOARD, label: '🎲 Random Board' }
];

const settings = [
  { key: 'vp', label: 'Points to win', type: 'select', default: 10, options: [
    { value: 8, label: '8 (quick)' }, { value: 10, label: '10 (standard)' }, { value: 12, label: '12' }, { value: 15, label: '15 (long)' }
  ] },
  { key: 'theme', label: 'Theme', tv: true, live: true, type: 'select', default: 'classic',
    options: Object.keys(THEMES).map((id) => ({ value: id, label: THEMES[id].label, hidden: ['lakes', 'frozen'].includes(id) || undefined })),
    help: 'Renames and redraws the resources and the land. Costs, numbers and rules stay the same.' },
  { key: 'map', label: 'Map', type: 'select', default: 'random', options: mapOptions,
    help: 'Random Board picks Standard, Chaos, or Small each new game. With 5 or 6 players, only Large fits.' },
  { key: 'discard', label: 'Discard on a 7 when holding more than', type: 'select', default: 7, options: [
    { value: 7, label: '7 cards (standard)' }, { value: 9, label: '9 cards' }, { value: 11, label: '11 cards' }
  ] },
  { key: 'friendly', label: 'Friendly robber', type: 'toggle', default: false, help: 'The robber can not touch players with 2 points or less.' },
  { key: 'start', label: 'Starting cards', type: 'select', default: 'second', options: [
    { value: 'second', label: 'From the 2nd settlement (standard)' }, { value: 'both', label: 'From both settlements' }
  ] },
  { key: 'dev', label: 'Development cards', type: 'toggle', default: true },
  { key: 'timer', label: 'Turn timer', type: 'select', default: 120, options: [
    { value: 0, label: 'Off' }, { value: 60, label: '1 minute' }, { value: 120, label: '2 minutes' }, { value: 180, label: '3 minutes' }
  ], help: 'When time runs out the turn ends by itself (it rolls first if needed).' },
  { key: 'confirm', label: 'Confirm placements', type: 'toggle', default: true, help: 'Tap a spot, then confirm it.' },
  { key: 'randomSeats', label: 'Random seat order', type: 'toggle', default: true, help: 'Off: join order decides who goes first.' },
  { key: 'allow2', label: 'Allow 2 players', type: 'toggle', default: false }
];

// ---------------------------------------------------------------- board
const SQ3 = Math.sqrt(3);
const CA = [2, 1, -1, -2, -1, 1];
const CB = [-1, 1, 2, 1, -1, -2];
const r3 = (n) => Math.round(n * 1000) / 1000;

function layout(def) {
  const coords = [];
  const r0 = -Math.floor(def.rows.length / 2);
  def.rows.forEach((n, ri) => {
    const r = r0 + ri;
    const q0 = Math.ceil(-(n - 1) / 2 - r / 2);
    for (let i = 0; i < n; i++) coords.push({ q: q0 + i, r });
  });
  const water = new Set((def.water || []).map(([q, r]) => q + ',' + r));
  return coords.map(({ q, r }) => ({ q, r, x: r3(SQ3 * (q + r / 2)), y: r3(1.5 * r), land: !water.has(q + ',' + r), corners: [], adj: [] }));
}

function buildGeo(def) {
  const hexes = layout(def);
  const vmap = new Map(), emap = new Map();
  const vertices = [], edges = [];
  hexes.forEach((h, hi) => {
    if (!h.land) return;
    const ids = [];
    for (let i = 0; i < 6; i++) {
      const kx = 3 * h.q + CA[i], ky = 3 * h.r + CB[i];
      const key = kx + ',' + ky;
      let vid = vmap.get(key);
      if (vid === undefined) {
        vid = vertices.length;
        vmap.set(key, vid);
        const aq = kx / 3, ar = ky / 3;
        vertices.push({ x: r3(SQ3 * (aq + ar / 2)), y: r3(1.5 * ar), hexes: [], edges: [], adj: [], port: null });
      }
      vertices[vid].hexes.push(hi);
      ids.push(vid);
    }
    h.corners = ids;
    for (let i = 0; i < 6; i++) {
      const a = Math.min(ids[i], ids[(i + 1) % 6]), b = Math.max(ids[i], ids[(i + 1) % 6]);
      const key = a + '-' + b;
      let eid = emap.get(key);
      if (eid === undefined) {
        eid = edges.length;
        emap.set(key, eid);
        edges.push({ a, b, hexes: [] });
        vertices[a].edges.push(eid); vertices[b].edges.push(eid);
        vertices[a].adj.push(b); vertices[b].adj.push(a);
      }
      edges[eid].hexes.push(hi);
    }
  });
  edges.forEach((e) => {
    if (e.hexes.length === 2) { hexes[e.hexes[0]].adj.push(e.hexes[1]); hexes[e.hexes[1]].adj.push(e.hexes[0]); }
  });

  // Harbors: spread evenly along the outer coast (lake shores never get one).
  const land = hexes.filter((h) => h.land);
  const cx = land.reduce((s, h) => s + h.x, 0) / land.length;
  const cy = land.reduce((s, h) => s + h.y, 0) / land.length;
  const waterHexes = hexes.filter((h) => !h.land);
  const coast = [];
  edges.forEach((e, eid) => {
    if (e.hexes.length !== 1) return;
    const h = hexes[e.hexes[0]];
    const mx = (vertices[e.a].x + vertices[e.b].x) / 2, my = (vertices[e.a].y + vertices[e.b].y) / 2;
    const ox = 2 * mx - h.x, oy = 2 * my - h.y;
    if (waterHexes.some((w) => Math.abs(w.x - ox) < 0.1 && Math.abs(w.y - oy) < 0.1)) return;
    coast.push({ eid, mx, my, hx: h.x, hy: h.y, ang: Math.atan2(my - cy, mx - cx) });
  });
  coast.sort((a, b) => a.ang - b.ang);
  const types = def.fixedPorts ? def.ports.slice() : shuffle(def.ports);
  const offset = def.portOffset !== undefined ? def.portOffset : rnd(coast.length);
  const ports = types.map((type, k) => {
    const c = coast[(offset + Math.round(k * coast.length / types.length)) % coast.length];
    const dx = c.mx - c.hx, dy = c.my - c.hy, len = Math.hypot(dx, dy) || 1;
    const e = edges[c.eid];
    vertices[e.a].port = type; vertices[e.b].port = type;
    return { edge: c.eid, type, x: r3(c.mx + dx / len * 0.78), y: r3(c.my + dy / len * 0.78) };
  });

  // Bounds for drawing (land corners + harbor badges + a bit of sea).
  const xs = vertices.map((v) => v.x).concat(ports.map((p) => p.x)).concat(waterHexes.map((h) => h.x));
  const ys = vertices.map((v) => v.y).concat(ports.map((p) => p.y)).concat(waterHexes.map((h) => h.y));
  const pad = 0.5;
  const bounds = { x: r3(Math.min(...xs) - pad), y: r3(Math.min(...ys) - pad), w: 0, h: 0 };
  bounds.w = r3(Math.max(...xs) + pad - bounds.x);
  bounds.h = r3(Math.max(...ys) + pad - bounds.y);
  return { hexes, vertices, edges, ports, bounds };
}

function sameResPairs(geo, res) {
  let n = 0;
  geo.hexes.forEach((h, i) => h.adj.forEach((j) => { if (j > i && res[i] === res[j] && res[i] !== 'desert') n++; }));
  return n;
}
function numberProblems(geo, num) {
  let bad = 0;
  geo.hexes.forEach((h, i) => {
    if (!num[i]) return;
    h.adj.forEach((j) => {
      if (j < i || !num[j]) return;
      const red = (n) => n === 6 || n === 8;
      if (red(num[i]) && red(num[j])) bad += 10;
      else if (num[i] === num[j]) bad += 3;
    });
  });
  geo.vertices.forEach((v) => {
    if (v.hexes.length < 3) return;
    if (v.hexes.reduce((s, hi) => s + pips(num[hi]), 0) > 12) bad += 1;
  });
  return bad;
}
// Tiles and number tokens for every hex.
function dealBoard(def, geo) {
  const landIdx = geo.hexes.map((h, i) => (h.land ? i : -1)).filter((i) => i >= 0);
  const res = geo.hexes.map((h) => (h.land ? null : 'water'));
  const num = geo.hexes.map(() => null);
  if (def.fixed) {
    landIdx.forEach((hi, k) => { res[hi] = def.fixed.res[k]; num[hi] = def.fixed.num[k]; });
    return { res, num };
  }
  const pool = [];
  Object.keys(def.resources).forEach((r) => { for (let i = 0; i < def.resources[r]; i++) pool.push(r); });
  let best = null, bestScore = Infinity;
  for (let t = 0; t < (def.chaos ? 1 : 500); t++) {
    const deal = shuffle(pool);
    landIdx.forEach((hi, k) => { res[hi] = deal[k]; });
    const score = sameResPairs(geo, res);
    if (score < bestScore) { bestScore = score; best = deal; }
    if (score <= 2) break;
  }
  landIdx.forEach((hi, k) => { res[hi] = best[k]; });
  const numbered = landIdx.filter((hi) => res[hi] !== 'desert');
  if (def.chaos) {
    const opts = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
    numbered.forEach((hi) => { num[hi] = pickOne(opts); });
    return { res, num };
  }
  let bestN = null, bestBad = Infinity;
  for (let t = 0; t < 6000; t++) {
    const nums = shuffle(def.numbers);
    numbered.forEach((hi, k) => { num[hi] = nums[k]; });
    const bad = numberProblems(geo, num);
    if (bad < bestBad) { bestBad = bad; bestN = nums; }
    if (bad === 0) break;
  }
  numbered.forEach((hi, k) => { num[hi] = bestN[k]; });
  return { res, num };
}

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const st = ctx.settings;
  const n = ctx.players.length;
  if (n === 2 && !st.allow2) ctx.fail('Catan needs 3 players. Turn on "Allow 2 players" in Settings to play with 2.');
  if (n < 2) ctx.fail('Catan needs at least 2 players.');
  let mapId = Object.prototype.hasOwnProperty.call(MAPS, st.map) ? st.map : 'random';
  if (st.map === RANDOM_BOARD) {
    const eligible = mapOptions.filter((o) => !o.hidden && MAPS[o.value] && !!MAPS[o.value].large === (n > 4));
    mapId = pickOne(eligible).value;
  }
  // 5 or 6 players only fit the Large map, including when an explicit smaller map was picked.
  const bumped = n > 4 && !MAPS[mapId].large;
  if (bumped) mapId = 'large';
  const def = MAPS[mapId];
  const large = !!def.large;
  let ids = ctx.players.slice(0, large ? 6 : 4).map((p) => p.id);
  if (st.randomSeats !== false) ids = shuffle(ids);

  const geo = buildGeo(def);
  const { res, num } = dealBoard(def, geo);
  let robber = res.indexOf('desert');
  if (robber < 0) robber = res.indexOf('water');
  if (robber < 0) robber = 0;
  const bankSize = def.bank || 19;
  const deckDef = def.dev || DEV_DECK;
  const deck = [];
  Object.keys(deckDef).forEach((k) => { for (let i = 0; i < deckDef[k]; i++) deck.push(k); });

  const ps = {};
  ids.forEach((pid, i) => {
    const p = ctx.players.find((x) => x.id === pid);
    ps[pid] = {
      name: p.name, seat: i, color: SEATS[i].hex, colorKey: SEATS[i].key, colorName: SEATS[i].name,
      hand: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
      dev: [], knights: 0, vpCards: 0, roadLen: 0, left: false, gains: null
    };
  });
  const order = ids.slice();
  const s = {
    mapId, mapName: def.name, large,
    theme: THEMES[st.theme] ? st.theme : THEME_ALIAS[st.theme] || 'classic',
    target: Number(st.vp) || 10, discardLimit: Number(st.discard) || 7, friendly: !!st.friendly,
    startBoth: st.start === 'both', devOn: st.dev !== false, timerSecs: Number(st.timer) || 0,
    confirmPlace: st.confirm !== false,
    geo, res, num, robber, bankSize,
    bank: { wood: bankSize, brick: bankSize, sheep: bankSize, wheat: bankSize, ore: bankSize },
    deck: shuffle(deck), deckSize: deck.length,
    buildings: {}, roads: {},
    order, ps, longest: null, army: null,
    phase: 'setup',
    setup: { slots: order.map((pid) => ({ pid, round: 1 })).concat(order.slice().reverse().map((pid) => ({ pid, round: 2 }))), i: 0, step: 'settlement', last: null },
    turn: null, turnNo: 0,
    dice: null, seq: 0, forceDice: null,
    pendingDiscard: {}, stealFrom: [],
    trade: null, tradeSeq: 0,
    produced: null,
    log: [], logSeq: 0,
    swap: null, swapSeq: 0, // the last finished trade, public (TV plays a card swap)
    fx: [], fxSeq: 0, fxGame: Math.random().toString(36).slice(2, 8),
    winner: null, winReason: '', timerEnds: null
  };
  log(s, (s.theme === 'classic' ? 'The island is ready. ' : 'Welcome to ' + THEMES[s.theme].island + '. ') + ps[order[0]].name + ' places first.', null, 'info');
  if (bumped) log(s, n + ' players: playing on the Large map so everyone fits.', null, 'info');
  startTimer(s, ctx);
  return s;
}

// ---------------------------------------------------------------- helpers
function log(s, text, priv, kind, pid) {
  const entry = { id: ++s.logSeq, text, kind: kind || 'info' };
  if (pid) entry.pid = pid;
  if (priv) entry.priv = priv;
  s.log.push(entry);
  if (s.log.length > 60) s.log = s.log.slice(-60);
}
// The last finished trade, for the TV's swap animation. a gave `give` to b and got `get`.
// b may be 'bank' or 'all' (Monopoly). A steal sets steal: true and no card types (the TV never learns them).
function noteSwap(s, a, b, give, get, steal) {
  s.swap = { id: ++s.swapSeq, a, b, give: Object.assign({}, give), get: Object.assign({}, get) };
  if (steal) s.swap.steal = true;
}
// Public sound cue for the TV (build, upgrade, dice, robber, steal, card, trade, ding, sting, timeup).
function fx(s, name) {
  s.fx.push({ id: ++s.fxSeq, sfx: name });
  if (s.fx.length > 8) s.fx = s.fx.slice(-8);
}
const active = (s, pid) => !!(s.ps[pid] && !s.ps[pid].left);
const nameOf = (s, pid) => (s.ps[pid] ? s.ps[pid].name : 'Someone');
const handCount = (p) => RES.reduce((a, r) => a + p.hand[r], 0);
function currentPid(s) {
  if (s.phase === 'setup') { const slot = s.setup.slots[s.setup.i]; return slot ? slot.pid : null; }
  if (s.phase === 'play') return s.turn ? s.turn.pid : null;
  return null;
}
function countPieces(s, pid) {
  let settlement = 0, city = 0, road = 0;
  Object.keys(s.buildings).forEach((v) => { const b = s.buildings[v]; if (b.pid === pid) { if (b.kind === 'city') city++; else settlement++; } });
  Object.keys(s.roads).forEach((e) => { if (s.roads[e] === pid) road++; });
  return { settlement, city, road };
}
function publicVP(s, pid) {
  const c = countPieces(s, pid);
  return c.settlement + 2 * c.city + (s.longest === pid ? 2 : 0) + (s.army === pid ? 2 : 0);
}
const totalVP = (s, pid) => publicVP(s, pid) + s.ps[pid].vpCards;
function has(p, cost) { return Object.keys(cost).every((r) => p.hand[r] >= cost[r]); }
function pay(s, p, cost) { Object.keys(cost).forEach((r) => { p.hand[r] -= cost[r]; s.bank[r] += cost[r]; }); }
// Resource and robber words in the picked theme (log lines only; the rules use the plain keys).
function rn(s, r) { const t = THEMES[s && s.theme]; return t && t.res[r] ? t.res[r][0].toLowerCase() : (RES_NAME[r] || r); }
function robWord(s) { const t = THEMES[s && s.theme]; return t ? t.robber : 'robber'; }
function costText(cost, s) { return Object.keys(cost).map((r) => cost[r] + ' ' + rn(s, r)).join(', '); }
const toInt = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));

function rates(s, pid) {
  const out = { wood: 4, brick: 4, sheep: 4, wheat: 4, ore: 4 };
  Object.keys(s.buildings).forEach((v) => {
    if (s.buildings[v].pid !== pid) return;
    const port = s.geo.vertices[v].port;
    if (port === 'generic') RES.forEach((r) => { out[r] = Math.min(out[r], 3); });
    else if (port) out[port] = 2;
  });
  return out;
}

// ---------------------------------------------------------------- placement rules
function canSettle(s, pid, vid, isSetup) {
  const v = s.geo.vertices[vid];
  if (!v) return 'Pick a spot on the board.';
  if (s.buildings[vid]) return 'That spot is taken.';
  if (v.adj.some((n) => s.buildings[n])) return 'Too close: settlements need 2 roads between them.';
  if (!isSetup) {
    if (countPieces(s, pid).settlement >= PIECES.settlement) return 'You have no settlements left. Upgrade one to a city.';
    if (!v.edges.some((e) => s.roads[e] === pid)) return 'A new settlement must touch one of your roads.';
  }
  return null;
}
function canRoad(s, pid, eid, fromVertex) {
  const e = s.geo.edges[eid];
  if (!e) return 'Pick a road spot on the board.';
  if (s.roads[eid] !== undefined) return 'There is already a road there.';
  if (countPieces(s, pid).road >= PIECES.road) return 'You have no roads left.';
  if (fromVertex !== null && fromVertex !== undefined) {
    if (e.a !== fromVertex && e.b !== fromVertex) return 'The road must touch the settlement you just placed.';
    return null;
  }
  const ok = [e.a, e.b].some((x) => {
    const b = s.buildings[x];
    if (b && b.pid === pid) return true;
    if (b && b.pid !== pid) return false; // can not build through someone else's town
    return s.geo.vertices[x].edges.some((o) => o !== eid && s.roads[o] === pid);
  });
  return ok ? null : 'Roads must connect to your own roads or buildings.';
}
function settleSpots(s, pid, isSetup) {
  const out = [];
  s.geo.vertices.forEach((v, vid) => { if (!canSettle(s, pid, vid, isSetup)) out.push(vid); });
  return out;
}
function roadSpots(s, pid, fromVertex) {
  const out = [];
  s.geo.edges.forEach((e, eid) => { if (!canRoad(s, pid, eid, fromVertex)) out.push(eid); });
  return out;
}
function citySpots(s, pid) {
  if (countPieces(s, pid).city >= PIECES.city) return [];
  return Object.keys(s.buildings).filter((v) => s.buildings[v].pid === pid && s.buildings[v].kind === 'settlement').map(Number);
}
function protectedPid(s, pid) { return s.friendly && publicVP(s, pid) <= 2; }
function victimsAt(s, hi, mover) {
  const out = [];
  s.geo.hexes[hi].corners.forEach((v) => {
    const b = s.buildings[v];
    if (!b || b.pid === mover || out.includes(b.pid) || !active(s, b.pid)) return;
    out.push(b.pid);
  });
  return out;
}
function robberHexes(s, mover) {
  const all = [];
  s.geo.hexes.forEach((h, i) => { if (h.land && i !== s.robber) all.push(i); });
  if (!s.friendly) return all;
  const safe = all.filter((hi) => !victimsAt(s, hi, mover).some((pid) => protectedPid(s, pid)));
  return safe.length ? safe : all;
}

// ---------------------------------------------------------------- titles, win
function roadLength(s, pid) {
  const adj = {};
  Object.keys(s.roads).forEach((k) => {
    if (s.roads[k] !== pid) return;
    const e = s.geo.edges[k];
    (adj[e.a] = adj[e.a] || []).push([e.b, Number(k)]);
    (adj[e.b] = adj[e.b] || []).push([e.a, Number(k)]);
  });
  const starts = Object.keys(adj);
  if (!starts.length) return 0;
  const blocked = (v) => { const b = s.buildings[v]; return !!b && b.pid !== pid; };
  let best = 0;
  const used = new Set();
  const dfs = (v, len) => {
    if (len > best) best = len;
    if (len > 0 && blocked(v)) return; // an opponent's town breaks the road here
    for (const [to, eid] of adj[v]) {
      if (used.has(eid)) continue;
      used.add(eid);
      dfs(to, len + 1);
      used.delete(eid);
    }
  };
  starts.forEach((v) => dfs(Number(v), 0));
  return best;
}
function pickTitle(s, holder, val, min) {
  const max = Math.max(0, ...s.order.map(val));
  if (max < min) return null;
  if (holder && val(holder) === max) return holder;
  const leaders = s.order.filter((pid) => val(pid) === max);
  return leaders.length === 1 ? leaders[0] : null;
}
function recalcTitles(s) {
  s.order.forEach((pid) => { s.ps[pid].roadLen = roadLength(s, pid); });
  const oldL = s.longest, oldA = s.army;
  s.longest = pickTitle(s, s.longest, (pid) => s.ps[pid].roadLen, 5);
  s.army = pickTitle(s, s.army, (pid) => s.ps[pid].knights, 3);
  if (s.longest !== oldL) {
    if (s.longest) { log(s, nameOf(s, s.longest) + ' takes Longest Road (' + s.ps[s.longest].roadLen + ').', null, 'title', s.longest); fx(s, 'title'); }
    else log(s, 'Nobody holds Longest Road now.', null, 'title');
  }
  if (s.army !== oldA && s.army) { log(s, nameOf(s, s.army) + ' takes Largest Army (' + s.ps[s.army].knights + ' knights).', null, 'title', s.army); fx(s, 'title'); }
}
// You only win on your own turn.
function checkWin(s, ctx) {
  if (s.phase !== 'play' || !s.turn) return false;
  const pid = s.turn.pid;
  if (!active(s, pid) || totalVP(s, pid) < s.target) return false;
  finish(s, ctx, pid, nameOf(s, pid) + ' reached ' + totalVP(s, pid) + ' points!');
  return true;
}
function finish(s, ctx, pid, reason) {
  s.phase = 'over';
  s.winner = pid || null;
  s.winReason = reason;
  s.trade = null;
  s.timerEnds = null;
  ctx.clearTimer('turn');
  if (pid) ctx.win([pid]);
  log(s, reason, null, 'win', pid);
}

// ---------------------------------------------------------------- turns
function startTimer(s, ctx) {
  ctx.clearTimer('turn');
  s.timerEnds = null;
  if (!s.timerSecs || (s.phase !== 'setup' && s.phase !== 'play')) return;
  s.timerEnds = Date.now() + s.timerSecs * 1000;
  ctx.setTimer('turn', s.timerSecs * 1000, (st, c) => timeUp(st, c));
}
function timeUp(s, ctx) {
  if (s.phase !== 'setup' && s.phase !== 'play') return;
  const pid = currentPid(s);
  if (pid) log(s, nameOf(s, pid) + ' ran out of time.', null, 'warn', pid);
  fx(s, 'timeup');
  forceTurn(s, ctx);
}
function nextActive(s, pid) {
  const i = s.order.indexOf(pid);
  for (let k = 1; k <= s.order.length; k++) {
    const cand = s.order[(i + k) % s.order.length];
    if (active(s, cand)) return cand;
  }
  return null;
}
function startTurn(s, ctx, pid) {
  s.turnNo += 1;
  s.turn = { pid, n: s.turnNo, rolled: false, step: 'roll', after: 'main', freeRoads: 0, devPlayed: false };
  s.trade = null;
  s.pendingDiscard = {};
  s.stealFrom = [];
  if (checkWin(s, ctx)) return;
  startTimer(s, ctx);
}
function endTurn(s, ctx) {
  const pid = s.turn ? s.turn.pid : s.order[0];
  const next = nextActive(s, pid);
  if (!next) return;
  startTurn(s, ctx, next);
}
function advanceSetup(s, ctx) {
  s.setup.i += 1;
  s.setup.step = 'settlement';
  s.setup.last = null;
  while (s.setup.i < s.setup.slots.length && !active(s, s.setup.slots[s.setup.i].pid)) s.setup.i += 1;
  if (s.setup.i >= s.setup.slots.length) {
    s.phase = 'play';
    const first = active(s, s.order[0]) ? s.order[0] : nextActive(s, s.order[0]);
    log(s, 'Setup done. ' + nameOf(s, first) + ' rolls first.', null, 'info');
    startTurn(s, ctx, first);
    return;
  }
  startTimer(s, ctx);
}
function placeSetupSettlement(s, pid, vid) {
  const slot = s.setup.slots[s.setup.i];
  s.buildings[vid] = { pid, kind: 'settlement' };
  const gains = {};
  if (slot.round === 2 || s.startBoth) {
    s.geo.vertices[vid].hexes.forEach((hi) => {
      const r = s.res[hi];
      if (!RES.includes(r) || s.bank[r] < 1) return;
      s.bank[r] -= 1; s.ps[pid].hand[r] += 1;
      gains[r] = (gains[r] || 0) + 1;
    });
  }
  const got = Object.keys(gains).length ? ' and collected ' + Object.keys(gains).map((r) => gains[r] + ' ' + rn(s, r)).join(', ') : '';
  log(s, nameOf(s, pid) + ' placed a settlement' + got + '.', null, 'build', pid);
  fx(s, 'build');
  s.setup.step = 'road';
  s.setup.last = vid;
  recalcTitles(s);
}
function placeSetupRoad(s, ctx, pid, eid) {
  s.roads[eid] = pid;
  fx(s, 'build');
  recalcTitles(s);
  advanceSetup(s, ctx);
}
// Timer ran out or the host skipped during setup: place for them (best open spot).
function autoSetup(s, ctx) {
  const pid = currentPid(s);
  if (!pid) return;
  if (s.setup.step === 'settlement') {
    const spots = settleSpots(s, pid, true);
    if (!spots.length) { advanceSetup(s, ctx); return; }
    const score = (vid) => s.geo.vertices[vid].hexes.reduce((a, hi) => a + pips(s.num[hi]), 0) + Math.random();
    const best = spots.reduce((a, b) => (score(b) > score(a) ? b : a));
    placeSetupSettlement(s, pid, best);
  }
  const roads = roadSpots(s, pid, s.setup.last);
  if (roads.length) placeSetupRoad(s, ctx, pid, pickOne(roads));
  else advanceSetup(s, ctx);
}

function rollDice(s, ctx) {
  const t = s.turn;
  let a, b;
  if (s.forceDice) { a = s.forceDice.a; b = s.forceDice.b; s.forceDice = null; }
  else { a = 1 + rnd(6); b = 1 + rnd(6); }
  const total = a + b;
  s.dice = { a, b, total, seq: ++s.seq, pid: t.pid };
  fx(s, 'dice');
  t.rolled = true;
  s.order.forEach((pid) => { s.ps[pid].gains = null; });
  log(s, nameOf(s, t.pid) + ' rolled ' + total + '.', null, total === 7 ? 'seven' : 'roll', t.pid);
  if (total === 7) {
    fx(s, 'sting');
    s.produced = { seq: s.dice.seq, hexes: [] };
    const owed = {};
    s.order.forEach((pid) => {
      if (!active(s, pid)) return;
      const n = handCount(s.ps[pid]);
      if (n > s.discardLimit) owed[pid] = Math.floor(n / 2);
    });
    s.pendingDiscard = owed;
    if (Object.keys(owed).length) {
      t.step = 'discard';
      log(s, Object.keys(owed).map((pid) => nameOf(s, pid)).join(', ') + ' must discard half.', null, 'warn');
    } else {
      t.step = 'robber'; t.after = 'main';
    }
    return;
  }
  produce(s, total);
  t.step = 'main';
}
function produce(s, total) {
  const demand = {};
  const hit = [];
  s.geo.hexes.forEach((h, hi) => {
    if (!h.land || s.num[hi] !== total) return;
    hit.push(hi);
    if (s.robber === hi) return;
    const r = s.res[hi];
    h.corners.forEach((vid) => {
      const b = s.buildings[vid];
      if (!b || !active(s, b.pid)) return;
      demand[r] = demand[r] || {};
      demand[r][b.pid] = (demand[r][b.pid] || 0) + (b.kind === 'city' ? 2 : 1);
    });
  });
  const grant = (pid, r, n) => {
    if (n <= 0) return;
    s.bank[r] -= n; s.ps[pid].hand[r] += n;
    const g = s.ps[pid].gains = s.ps[pid].gains || {};
    g[r] = (g[r] || 0) + n;
  };
  Object.keys(demand).forEach((r) => {
    const d = demand[r];
    const pids = Object.keys(d);
    const need = pids.reduce((a, pid) => a + d[pid], 0);
    if (need <= s.bank[r]) pids.forEach((pid) => grant(pid, r, d[pid]));
    else if (pids.length === 1) { grant(pids[0], r, s.bank[r]); log(s, 'The bank is short on ' + rn(s, r) + '.', null, 'warn'); }
    else log(s, 'The bank ran out of ' + rn(s, r) + '. Nobody gets any.', null, 'warn');
  });
  s.produced = { seq: s.dice.seq, hexes: hit };
  if (s.robber !== null && hit.includes(s.robber) && s.geo.hexes[s.robber].corners.some((v) => s.buildings[v])) {
    log(s, 'The ' + robWord(s) + ' blocks the ' + total + '.', null, 'robber');
  }
}
function afterDiscards(s) {
  if (s.turn.step === 'discard' && !Object.keys(s.pendingDiscard).length) { s.turn.step = 'robber'; s.turn.after = 'main'; }
}
function autoDiscard(s, pid) {
  const p = s.ps[pid];
  const owed = s.pendingDiscard[pid] || 0;
  let n = owed;
  while (n > 0 && handCount(p) > 0) {
    const pool = RES.filter((r) => p.hand[r] > 0);
    const r = pickOne(pool);
    p.hand[r] -= 1; s.bank[r] += 1; n -= 1;
  }
  delete s.pendingDiscard[pid];
  log(s, nameOf(s, pid) + ' discarded ' + owed + ' random cards.', null, 'warn', pid);
}
function stealCard(s, mover, victim) {
  const v = s.ps[victim];
  const pool = [];
  RES.forEach((r) => { for (let i = 0; i < v.hand[r]; i++) pool.push(r); });
  if (!pool.length) { log(s, nameOf(s, mover) + ' found nothing to steal from ' + nameOf(s, victim) + '.', null, 'robber', mover); return; }
  const r = pickOne(pool);
  v.hand[r] -= 1;
  s.ps[mover].hand[r] += 1;
  noteSwap(s, mover, victim, {}, {}, true);
  fx(s, 'steal');
  log(s, nameOf(s, mover) + ' stole a card from ' + nameOf(s, victim) + '.', {
    [mover]: 'You stole 1 ' + rn(s, r) + ' from ' + nameOf(s, victim) + '.',
    [victim]: nameOf(s, mover) + ' stole 1 ' + rn(s, r) + ' from you.'
  }, 'robber', mover);
}
function moveRobber(s, mover, hi) {
  const t = s.turn;
  s.robber = hi;
  fx(s, 'robber');
  const victims = victimsAt(s, hi, mover).filter((pid) => handCount(s.ps[pid]) > 0 && !protectedPid(s, pid));
  log(s, nameOf(s, mover) + ' moved the ' + robWord(s) + '.', null, 'robber', mover);
  if (!victims.length) { t.step = t.after; return; }
  if (victims.length === 1) { stealCard(s, mover, victims[0]); t.step = t.after; return; }
  s.stealFrom = victims;
  t.step = 'steal';
}
// End the current turn no matter where it is (timer or host skip).
// waitOthers (away player's turn): after a 7, discard only for the player on turn and let the others
// discard themselves; the robber step then comes back to autoSkip.
function forceTurn(s, ctx, waitOthers) {
  if (s.phase === 'setup') { autoSetup(s, ctx); return; }
  for (let guard = 0; guard < 30 && s.phase === 'play'; guard++) {
    const t = s.turn;
    if (t.step === 'roll') rollDice(s, ctx);
    else if (t.step === 'discard' && waitOthers) {
      if (s.pendingDiscard[t.pid]) autoDiscard(s, t.pid);
      afterDiscards(s);
      if (t.step === 'discard') return;
    }
    else if (t.step === 'discard') { Object.keys(s.pendingDiscard).forEach((pid) => autoDiscard(s, pid)); afterDiscards(s); }
    else if (t.step === 'robber') moveRobber(s, t.pid, pickOne(robberHexes(s, t.pid)));
    else if (t.step === 'steal') { stealCard(s, t.pid, pickOne(s.stealFrom)); s.stealFrom = []; t.step = t.after; }
    else if (t.step === 'roads') { t.freeRoads = 0; t.step = t.after; }
    else { endTurn(s, ctx); return; }
  }
}

// ---------------------------------------------------------------- actions
// The current player, in the main part of the turn (after rolling).
function mainTurn(s, actor, ctx, steps) {
  if (s.phase !== 'play' || !s.turn || s.turn.pid !== actor.id) ctx.fail('It is not your turn.');
  const ok = steps || ['main'];
  if (!ok.includes(s.turn.step)) {
    if (s.turn.step === 'roll') ctx.fail('Roll the dice first.');
    if (s.turn.step === 'discard') ctx.fail('Waiting for discards.');
    if (s.turn.step === 'robber') ctx.fail('Move the ' + robWord(s) + ' first.');
    if (s.turn.step === 'steal') ctx.fail('Pick who to steal from first.');
    if (s.turn.step === 'roads') ctx.fail('Place your free roads first.');
    ctx.fail('You can not do that right now.');
  }
  return s.ps[actor.id];
}
function cleanCounts(obj) {
  const out = {};
  RES.forEach((r) => { const n = Math.floor(Number(obj && obj[r]) || 0); if (n > 0) out[r] = Math.min(n, 30); });
  return out;
}
const sumCounts = (c) => Object.keys(c).reduce((a, r) => a + c[r], 0);
const countsText = (c, s) => Object.keys(c).map((r) => c[r] + ' ' + rn(s, r)).join(' + ');
const sameCounts = (a, b) => RES.every((r) => (a[r] || 0) === (b[r] || 0));
// p gives `give` to o, o gives `want` to p.
function swapCards(p, o, give, want) {
  Object.keys(give).forEach((r) => { p.hand[r] -= give[r]; o.hand[r] += give[r]; });
  Object.keys(want).forEach((r) => { o.hand[r] -= want[r]; p.hand[r] += want[r]; });
}

const actions = {
  settle(s, actor, { vertex }, ctx) {
    const vid = toInt(vertex);
    if (s.phase === 'setup') {
      if (currentPid(s) !== actor.id) ctx.fail('Wait for your turn to place.');
      if (s.setup.step !== 'settlement') ctx.fail('Place your road next.');
      const err = canSettle(s, actor.id, vid, true);
      if (err) ctx.fail(err);
      placeSetupSettlement(s, actor.id, vid);
      return;
    }
    const p = mainTurn(s, actor, ctx);
    const err = canSettle(s, actor.id, vid, false);
    if (err) ctx.fail(err);
    if (!has(p, COSTS.settlement)) ctx.fail('A settlement costs ' + costText(COSTS.settlement, s) + '.');
    pay(s, p, COSTS.settlement);
    s.buildings[vid] = { pid: actor.id, kind: 'settlement' };
    log(s, p.name + ' built a settlement.', null, 'build', actor.id);
    fx(s, 'build');
    recalcTitles(s);
    checkWin(s, ctx);
  },
  // Setup in one step (Confirm placements on): the settlement and its road, checked before anything is placed.
  settleRoad(s, actor, { vertex, edge }, ctx) {
    const vid = toInt(vertex), eid = toInt(edge);
    if (s.phase !== 'setup') ctx.fail('That only works during setup.');
    if (currentPid(s) !== actor.id) ctx.fail('Wait for your turn to place.');
    if (s.setup.step !== 'settlement') ctx.fail('Place your road next.');
    const err = canSettle(s, actor.id, vid, true);
    if (err) ctx.fail(err);
    const e = s.geo.edges[eid];
    if (!e || (e.a !== vid && e.b !== vid)) ctx.fail('The road has to touch your new settlement.');
    placeSetupSettlement(s, actor.id, vid);
    const rerr = canRoad(s, actor.id, eid, s.setup.last);
    if (rerr) return; // settlement stays; the player picks the road on its own next
    placeSetupRoad(s, ctx, actor.id, eid);
  },
  road(s, actor, { edge }, ctx) {
    const eid = toInt(edge);
    if (s.phase === 'setup') {
      if (currentPid(s) !== actor.id) ctx.fail('Wait for your turn to place.');
      if (s.setup.step !== 'road') ctx.fail('Place your settlement first.');
      const err = canRoad(s, actor.id, eid, s.setup.last);
      if (err) ctx.fail(err);
      placeSetupRoad(s, ctx, actor.id, eid);
      return;
    }
    const p = mainTurn(s, actor, ctx, ['main', 'roads']);
    const err = canRoad(s, actor.id, eid, null);
    if (err) ctx.fail(err);
    const t = s.turn;
    if (t.step === 'roads') {
      s.roads[eid] = actor.id;
      t.freeRoads -= 1;
      log(s, p.name + ' placed a free road.', null, 'build', actor.id);
      if (t.freeRoads <= 0 || !roadSpots(s, actor.id, null).length) { t.freeRoads = 0; t.step = t.after; }
    } else {
      if (!has(p, COSTS.road)) ctx.fail('A road costs ' + costText(COSTS.road, s) + '.');
      pay(s, p, COSTS.road);
      s.roads[eid] = actor.id;
      log(s, p.name + ' built a road.', null, 'build', actor.id);
    }
    fx(s, 'build');
    recalcTitles(s);
    checkWin(s, ctx);
  },
  city(s, actor, { vertex }, ctx) {
    const p = mainTurn(s, actor, ctx);
    const vid = toInt(vertex);
    const b = s.buildings[vid];
    if (!b || b.pid !== actor.id || b.kind !== 'settlement') ctx.fail('Pick one of your settlements to upgrade.');
    if (countPieces(s, actor.id).city >= PIECES.city) ctx.fail('You have no cities left.');
    if (!has(p, COSTS.city)) ctx.fail('A city costs ' + costText(COSTS.city, s) + '.');
    pay(s, p, COSTS.city);
    b.kind = 'city';
    log(s, p.name + ' built a city.', null, 'build', actor.id);
    fx(s, 'upgrade');
    recalcTitles(s);
    checkWin(s, ctx);
  },
  roll(s, actor, msg, ctx) {
    if (s.phase !== 'play' || !s.turn || s.turn.pid !== actor.id) ctx.fail('It is not your turn.');
    if (s.turn.step !== 'roll') return;
    rollDice(s, ctx);
  },
  endTurn(s, actor, msg, ctx) {
    mainTurn(s, actor, ctx);
    endTurn(s, ctx);
  },
  discard(s, actor, payload, ctx) {
    if (s.phase !== 'play' || s.turn.step !== 'discard') return;
    const owe = s.pendingDiscard[actor.id];
    if (!owe) ctx.fail('You do not need to discard.');
    const p = s.ps[actor.id];
    const pick = cleanCounts(payload.cards || payload);
    if (sumCounts(pick) !== owe) ctx.fail('Pick exactly ' + owe + ' cards to discard.');
    if (Object.keys(pick).some((r) => pick[r] > p.hand[r])) ctx.fail('You do not have those cards.');
    Object.keys(pick).forEach((r) => { p.hand[r] -= pick[r]; s.bank[r] += pick[r]; });
    delete s.pendingDiscard[actor.id];
    log(s, p.name + ' discarded ' + owe + ' cards.', null, 'warn', actor.id);
    afterDiscards(s);
  },
  robber(s, actor, { hex }, ctx) {
    mainTurn(s, actor, ctx, ['robber']);
    const hi = toInt(hex);
    if (!s.geo.hexes[hi] || !s.geo.hexes[hi].land) ctx.fail('Pick a land tile.');
    if (hi === s.robber) ctx.fail('The ' + robWord(s) + ' has to move to a new tile.');
    if (!robberHexes(s, actor.id).includes(hi)) ctx.fail('Friendly robber: that tile touches a player with 2 points or less.');
    moveRobber(s, actor.id, hi);
  },
  steal(s, actor, { target }, ctx) {
    mainTurn(s, actor, ctx, ['steal']);
    if (!s.stealFrom.includes(target)) ctx.fail('Pick a player next to the ' + robWord(s) + '.');
    stealCard(s, actor.id, target);
    s.stealFrom = [];
    s.turn.step = s.turn.after;
  },
  buyDev(s, actor, msg, ctx) {
    const p = mainTurn(s, actor, ctx);
    if (!s.devOn) ctx.fail('Development cards are off in this game.');
    if (!s.deck.length) ctx.fail('No development cards left.');
    if (!has(p, COSTS.dev)) ctx.fail('A development card costs ' + costText(COSTS.dev, s) + '.');
    pay(s, p, COSTS.dev);
    const card = s.deck.pop();
    p.dev.push({ type: card, bought: s.turn.n });
    if (card === 'vp') p.vpCards += 1;
    log(s, p.name + ' bought a development card.', { [actor.id]: 'You bought a ' + DEV_NAME[card] + ' card.' }, 'dev', actor.id);
    fx(s, 'card');
    checkWin(s, ctx);
  },
  playDev(s, actor, payload, ctx) {
    const p = mainTurn(s, actor, ctx, ['roll', 'main']);
    const t = s.turn;
    const card = payload.card;
    if (!['knight', 'roads', 'plenty', 'monopoly'].includes(card)) ctx.fail('Pick a card to play.');
    if (t.devPlayed) ctx.fail('You already played a development card this turn.');
    const idx = p.dev.findIndex((c) => c.type === card && c.bought < t.n);
    if (idx < 0) {
      if (p.dev.some((c) => c.type === card)) ctx.fail('You can not play a card the turn you buy it.');
      ctx.fail('You do not have that card.');
    }
    if (card === 'roads') {
      const left = PIECES.road - countPieces(s, actor.id).road;
      if (left <= 0 || !roadSpots(s, actor.id, null).length) ctx.fail('There is no room for new roads.');
      t.freeRoads = Math.min(2, left);
      t.after = t.step;
      t.step = 'roads';
      log(s, p.name + ' played Road Building.', null, 'dev', actor.id);
    } else if (card === 'plenty') {
      const a = payload.a, b = payload.b;
      if (!RES.includes(a) || !RES.includes(b)) ctx.fail('Pick 2 resources.');
      const want = {}; want[a] = (want[a] || 0) + 1; want[b] = (want[b] || 0) + 1;
      if (Object.keys(want).some((r) => s.bank[r] < want[r])) ctx.fail('The bank does not have that many.');
      Object.keys(want).forEach((r) => { s.bank[r] -= want[r]; p.hand[r] += want[r]; });
      noteSwap(s, actor.id, 'bank', {}, want);
      log(s, p.name + ' played Year of Plenty and took ' + countsText(want, s) + '.', null, 'dev', actor.id);
    } else if (card === 'monopoly') {
      const r = payload.res;
      if (!RES.includes(r)) ctx.fail('Pick a resource.');
      let got = 0;
      s.order.forEach((pid) => {
        if (pid === actor.id || !active(s, pid)) return;
        got += s.ps[pid].hand[r];
        s.ps[pid].hand[r] = 0;
      });
      p.hand[r] += got;
      if (got) noteSwap(s, actor.id, 'all', {}, { [r]: got });
      log(s, p.name + ' played Monopoly and took all ' + rn(s, r) + ' (' + got + ').', null, 'dev', actor.id);
    } else {
      p.knights += 1;
      t.after = t.step;
      t.step = 'robber';
      log(s, p.name + ' played a Knight.', null, 'dev', actor.id);
    }
    p.dev.splice(idx, 1);
    t.devPlayed = true;
    fx(s, 'card');
    recalcTitles(s);
    checkWin(s, ctx);
  },
  skipRoads(s, actor, msg, ctx) {
    mainTurn(s, actor, ctx, ['roads']);
    s.turn.freeRoads = 0;
    s.turn.step = s.turn.after;
  },
  bank(s, actor, { give, get }, ctx) {
    const p = mainTurn(s, actor, ctx);
    if (!RES.includes(give) || !RES.includes(get) || give === get) ctx.fail('Pick what to give and what to get.');
    const rate = rates(s, actor.id)[give];
    if (p.hand[give] < rate) ctx.fail('You need ' + rate + ' ' + rn(s, give) + ' for that trade.');
    if (s.bank[get] < 1) ctx.fail('The bank is out of ' + rn(s, get) + '.');
    p.hand[give] -= rate; s.bank[give] += rate;
    p.hand[get] += 1; s.bank[get] -= 1;
    log(s, p.name + ' traded ' + rate + ' ' + rn(s, give) + ' for 1 ' + rn(s, get) + ' with the bank.', null, 'trade', actor.id);
    noteSwap(s, actor.id, 'bank', { [give]: rate }, { [get]: 1 });
    fx(s, 'trade');
  },
  offer(s, actor, payload, ctx) {
    const p = mainTurn(s, actor, ctx);
    const give = cleanCounts(payload.give), want = cleanCounts(payload.want);
    if (!sumCounts(give) || !sumCounts(want)) ctx.fail('Pick what you give and what you want.');
    if (Object.keys(give).some((r) => want[r])) ctx.fail('You can not give and want the same thing.');
    if (Object.keys(give).some((r) => p.hand[r] < give[r])) ctx.fail('You do not have those cards.');
    // A new offer replaces the old one, so every answer and counter starts over.
    s.trade = { id: ++s.tradeSeq, from: actor.id, give, want, responses: {}, counters: {} };
    log(s, p.name + ' offers ' + countsText(give, s) + ' for ' + countsText(want, s) + '.', null, 'trade', actor.id);
    fx(s, 'pop');
  },
  respond(s, actor, { answer, id }, ctx) {
    const tr = s.trade;
    if (!tr || (id !== undefined && Number(id) !== tr.id)) ctx.fail('That offer is gone.');
    if (tr.from === actor.id || !active(s, actor.id)) return;
    if (answer === 'accept') {
      const p = s.ps[actor.id];
      if (!has(p, tr.want)) ctx.fail('You do not have the cards for this trade.');
      tr.responses[actor.id] = 'accept';
    } else {
      tr.responses[actor.id] = 'decline';
    }
    delete tr.counters[actor.id];
  },
  // Answer the open offer with other amounts. The payload is from the counterer's side
  // (give = what I give, want = what I want), like an offer. It is stored from the offerer's
  // side, like the offer itself: counters[pid] = { give: offerer gives, want: offerer gets }.
  counter(s, actor, payload, ctx) {
    const tr = s.trade;
    if (!tr || (payload.id !== undefined && Number(payload.id) !== tr.id)) ctx.fail('That offer is gone.');
    if (tr.from === actor.id) ctx.fail('This is your own offer. Change it in the Trade tab.');
    if (!active(s, actor.id)) return;
    const give = cleanCounts(payload.give), want = cleanCounts(payload.want);
    if (!sumCounts(give) || !sumCounts(want)) ctx.fail('Pick what you give and what you want.');
    if (Object.keys(give).some((r) => want[r])) ctx.fail('You can not give and want the same thing.');
    const p = s.ps[actor.id];
    if (!has(p, give)) ctx.fail('You do not have those cards.');
    // The same as the offer seen from my side: that is a plain accept.
    if (sameCounts(give, tr.want) && sameCounts(want, tr.give)) {
      tr.responses[actor.id] = 'accept';
      delete tr.counters[actor.id];
      return;
    }
    tr.responses[actor.id] = 'counter';
    tr.counters[actor.id] = { give: want, want: give };
    log(s, p.name + ' counters with ' + countsText(give, s) + ' for ' + countsText(want, s) + '.', null, 'trade', actor.id);
    fx(s, 'pop');
  },
  confirmTrade(s, actor, payload, ctx) {
    const p = mainTurn(s, actor, ctx);
    const tr = s.trade;
    const other = payload.with;
    if (!tr || tr.from !== actor.id) ctx.fail('No open offer.');
    if (tr.responses[other] !== 'accept' || !active(s, other)) ctx.fail('That player has not accepted.');
    const o = s.ps[other];
    if (!has(p, tr.give)) ctx.fail('You no longer have the cards you offered.');
    if (!has(o, tr.want)) { delete tr.responses[other]; ctx.fail(o.name + ' no longer has those cards.'); }
    swapCards(p, o, tr.give, tr.want);
    log(s, p.name + ' traded ' + countsText(tr.give, s) + ' to ' + o.name + ' for ' + countsText(tr.want, s) + '.', null, 'trade', actor.id);
    noteSwap(s, actor.id, other, tr.give, tr.want);
    fx(s, 'trade');
    s.trade = null;
  },
  // The offerer takes one player's counter: it runs between the two of them right away.
  acceptCounter(s, actor, payload, ctx) {
    const p = mainTurn(s, actor, ctx);
    const tr = s.trade;
    const other = payload.with;
    if (!tr || tr.from !== actor.id) ctx.fail('No open offer.');
    if (payload.id !== undefined && Number(payload.id) !== tr.id) ctx.fail('That offer is gone.');
    const c = tr.counters[other];
    if (tr.responses[other] !== 'counter' || !c || !active(s, other)) ctx.fail('That counter offer is gone.');
    const o = s.ps[other];
    if (!has(p, c.give)) ctx.fail('You do not have the cards for that counter.');
    if (!has(o, c.want)) { delete tr.counters[other]; delete tr.responses[other]; ctx.fail(o.name + ' no longer has those cards.'); }
    swapCards(p, o, c.give, c.want);
    log(s, p.name + ' took ' + o.name + "'s counter: " + countsText(c.give, s) + ' for ' + countsText(c.want, s) + '.', null, 'trade', actor.id);
    noteSwap(s, actor.id, other, c.give, c.want);
    fx(s, 'trade');
    s.trade = null;
  },
  cancelOffer(s, actor, msg, ctx) {
    if (s.trade && s.trade.from === actor.id) s.trade = null;
  },
  // Host or TV: skip a stuck turn (setup: places for them).
  skipTurn(s, actor, msg, ctx) {
    if (!actor.isController || (s.phase !== 'setup' && s.phase !== 'play')) return;
    // After a 7: only the stuck discards are done for them (at random). The roller keeps their turn and the robber.
    if (s.phase === 'play' && s.turn && s.turn.step === 'discard' && Object.keys(s.pendingDiscard).length) {
      Object.keys(s.pendingDiscard).forEach((pid) => autoDiscard(s, pid));
      afterDiscards(s);
      return;
    }
    const pid = currentPid(s);
    log(s, nameOf(s, pid) + "'s turn was skipped.", null, 'warn', pid);
    forceTurn(s, ctx);
  },
  // Test-only hooks: give cards, force dice, hand out dev cards, expire the timer.
  // Needs both the COLONISTS_TEST=1 server (test/colonists.js) and a test room.
  __test(s, actor, payload, ctx) {
    if (!TEST || !ctx.test) return;
    const pid = payload.pid || actor.id;
    const p = s.ps[pid];
    if (payload.op === 'give' && p) {
      const want = cleanCounts(payload.res);
      Object.keys(want).forEach((r) => { const n = Math.min(want[r], s.bank[r]); s.bank[r] -= n; p.hand[r] += n; });
    } else if (payload.op === 'dice') {
      s.forceDice = { a: Number(payload.a) || 1, b: Number(payload.b) || 1 };
    } else if (payload.op === 'dev' && p) {
      const i = s.deck.lastIndexOf(payload.card);
      if (i >= 0) {
        s.deck.splice(i, 1);
        p.dev.push({ type: payload.card, bought: payload.fresh ? (s.turn ? s.turn.n : 0) : -1 });
        if (payload.card === 'vp') p.vpCards += 1;
      }
    } else if (payload.op === 'expire') {
      timeUp(s, ctx);
    }
  }
};

// ---------------------------------------------------------------- join / leave
function playerJoined(state, p, ctx) { /* late joiners watch */ }

function playerLeft(s, pid, ctx) {
  const p = s.ps[pid];
  if (!p || p.left || s.phase === 'over') return;
  p.left = true;
  // Their cards go back to the bank (nobody can trade, rob or Monopoly them now); their pieces stay.
  RES.forEach((r) => { s.bank[r] += p.hand[r]; p.hand[r] = 0; });
  log(s, p.name + ' left the game. Their pieces stay on the island, their cards go back to the bank.', null, 'warn', pid);
  if (s.trade) {
    if (s.trade.from === pid) s.trade = null;
    else { delete s.trade.responses[pid]; delete s.trade.counters[pid]; }
  }
  delete s.pendingDiscard[pid];
  s.stealFrom = s.stealFrom.filter((x) => x !== pid);
  const left = s.order.filter((x) => active(s, x));
  if (left.length < 2) {
    finish(s, ctx, left[0] || null, left[0] ? 'Everyone else left. ' + nameOf(s, left[0]) + ' wins!' : 'Everyone left.');
    return;
  }
  if (s.phase === 'setup') {
    const cur = s.setup.slots[s.setup.i];
    if (cur && cur.pid === pid) { s.setup.i -= 1; advanceSetup(s, ctx); }
    return;
  }
  const t = s.turn;
  if (t.pid === pid) { endTurn(s, ctx); return; }
  afterDiscards(s);
  if (t.step === 'steal' && !s.stealFrom.length) t.step = t.after;
}

// A phone that has been gone a while (server.js calls this every few seconds): move past them only
// when the game is waiting on them right now. Setup: place for them (like Skip). Their turn: end it
// (rolls first if needed, like the turn timer). A discard they owe: discard at random. Seat is kept.
function autoSkip(s, pid, ctx) {
  if (!active(s, pid)) return false;
  if (s.phase === 'setup') {
    if (currentPid(s) !== pid) return false;
    log(s, nameOf(s, pid) + ' is away, so their pieces were placed for them.', null, 'warn', pid);
    autoSetup(s, ctx);
    return true;
  }
  if (s.phase !== 'play' || !s.turn) return false;
  const t = s.turn;
  if (t.step === 'discard') {
    if (!s.pendingDiscard[pid]) return false;
    autoDiscard(s, pid);
    afterDiscards(s);
    return true;
  }
  if (t.pid !== pid) return false;
  if (s.trade && s.trade.from === pid) s.trade = null;
  if (!t.awayLogged) { t.awayLogged = true; log(s, nameOf(s, pid) + ' is away. Their turn was skipped.', null, 'warn', pid); }
  forceTurn(s, ctx, true);
  return true;
}

// ---------------------------------------------------------------- views
// Game-over stats, computed only from the end state the game already
// tracks: each player's pieces (settlements, cities, roads), knights,
// longest road and largest army. Colonists keeps no round history, so
// there are no per-round stats — only the final board.
function gameOverStats(s) {
  const name = (pid) => (s.ps[pid] ? s.ps[pid].name : 'Someone');
  const players = s.order.filter((pid) => s.ps[pid] && !s.ps[pid].left);
  const byRoad = maxBy(players, (pid) => s.ps[pid].roadLen);
  const byArmy = maxBy(players, (pid) => s.ps[pid].knights);
  const byCity = maxBy(players, (pid) => countPieces(s, pid).city);
  const bySettle = maxBy(players, (pid) => countPieces(s, pid).settlement);
  const stats = [];
  let bestMoment = null;
  if (byRoad && s.ps[byRoad].roadLen >= 2) stats.push({ label: 'Longest road', value: name(byRoad) + ' · ' + s.ps[byRoad].roadLen });
  if (byArmy && s.ps[byArmy].knights >= 1) stats.push({ label: 'Largest army', value: name(byArmy) + ' · ' + s.ps[byArmy].knights + ' knight' + (s.ps[byArmy].knights === 1 ? '' : 's') });
  if (byCity && countPieces(s, byCity).city >= 1) stats.push({ label: 'Most cities', value: name(byCity) + ' · ' + countPieces(s, byCity).city });
  if (bySettle) stats.push({ label: 'Most settlements', value: name(bySettle) + ' · ' + countPieces(s, bySettle).settlement });
  if (byRoad && s.ps[byRoad].roadLen >= 4) bestMoment = name(byRoad) + ' built the longest road (' + s.ps[byRoad].roadLen + ').';
  else if (byArmy && s.ps[byArmy].knights >= 3) bestMoment = name(byArmy) + ' raised the largest army (' + s.ps[byArmy].knights + ' knights).';
  else if (byCity && countPieces(s, byCity).city >= 1) bestMoment = name(byCity) + ' built the most cities (' + countPieces(s, byCity).city + ').';
  return { stats, bestMoment };
}

function publicPlayer(s, pid, ctx, over) {
  const p = s.ps[pid];
  const cp = ctx.players.find((x) => x.id === pid);
  const pieces = countPieces(s, pid);
  const out = {
    id: pid, name: p.name, color: p.color, colorKey: p.colorKey, colorName: p.colorName, seat: p.seat,
    vp: publicVP(s, pid), cards: handCount(p), dev: p.dev.length, knights: p.knights, roadLen: p.roadLen,
    longest: s.longest === pid, army: s.army === pid,
    connected: cp ? cp.connected : false, left: p.left,
    gains: p.gains, owes: s.pendingDiscard[pid] || 0,
    pieces: { road: PIECES.road - pieces.road, settlement: PIECES.settlement - pieces.settlement, city: PIECES.city - pieces.city }
  };
  if (over) { out.vpCards = p.vpCards; out.total = totalVP(s, pid); out.settlements = pieces.settlement; out.cities = pieces.city; }
  return out;
}

function view(s, viewer, ctx) {
  const over = s.phase === 'over';
  const cur = currentPid(s);
  const t = s.turn;
  const players = s.order.map((pid) => publicPlayer(s, pid, ctx, over));
  const buildings = Object.keys(s.buildings).map((v) => ({ v: Number(v), pid: s.buildings[v].pid, kind: s.buildings[v].kind }));
  const roads = Object.keys(s.roads).map((e) => ({ e: Number(e), pid: s.roads[e] }));
  const out = {
    phase: s.phase,
    map: { id: s.mapId, name: s.mapName, large: s.large },
    theme: themeView(s.theme),
    target: s.target, discardLimit: s.discardLimit, friendly: s.friendly, devOn: s.devOn,
    confirm: s.confirmPlace !== false, // phones preview a tap and ask to confirm before placing

    board: {
      hexes: s.geo.hexes.map((h, i) => ({ x: h.x, y: h.y, land: h.land, res: s.res[i], num: s.num[i] })),
      vertices: s.geo.vertices.map((v) => ({ x: v.x, y: v.y })),
      edges: s.geo.edges.map((e) => ({ a: e.a, b: e.b })),
      ports: s.geo.ports,
      bounds: s.geo.bounds
    },
    robber: s.robber,
    buildings, roads,
    players,
    order: s.order,
    current: cur,
    setup: s.phase === 'setup' ? { pid: cur, step: s.setup.step, round: (s.setup.slots[s.setup.i] || {}).round || 1, last: s.setup.last } : null,
    turn: t && s.phase === 'play' ? { pid: t.pid, step: t.step, rolled: t.rolled, freeRoads: t.freeRoads, n: t.n, devPlayed: t.devPlayed } : null,
    startBoth: s.startBoth,
    dice: s.dice,
    produced: s.produced,
    discard: s.phase === 'play' && t && t.step === 'discard' ? s.pendingDiscard : null,
    stealFrom: t && t.step === 'steal' ? s.stealFrom : [],
    trade: s.trade, // public: the offer, every answer and every counter
    swap: s.swap, // the last finished trade (public, like the log line)
    fx: { g: s.fxGame, list: s.fx },
    bank: s.bank,
    deckLeft: s.deck.length,
    longest: s.longest, army: s.army,
    log: s.log.slice(-14).map((e) => ({ id: e.id, kind: e.kind, pid: e.pid || null, text: (e.priv && e.priv[viewer.id]) || e.text })),
    winner: s.winner, winReason: s.winReason,
    timerEnds: s.timerEnds,
    now: Date.now(),
    costs: COSTS,
    me: null
  };
  const p = s.ps[viewer.id];
  if (over) {
    const go = gameOverStats(s);
    out.stats = go.stats; out.bestMoment = go.bestMoment;
  }
  if (!p || viewer.isScreen) return out;

  const mine = viewer.id;
  const myTurn = cur === mine && !p.left;
  // Road Building needs a free road piece and a legal spot (the server refuses it otherwise).
  const roadRoom = myTurn && s.phase === 'play' && countPieces(s, mine).road < PIECES.road && roadSpots(s, mine, null).length > 0;
  const me = {
    id: mine, color: p.color, colorName: p.colorName, left: p.left,
    hand: Object.assign({}, p.hand), cards: handCount(p),
    // Your own VP is the total including hidden VP cards (the TV shows
    // public VP only); hidden VP cards are yours to see on your phone.
    vpCards: p.vpCards, vp: totalVP(s, mine),
    rates: rates(s, mine),
    dev: p.dev.map((c) => ({
      type: c.type,
      fresh: !!(t && c.bought >= t.n && t.pid === mine),
      canPlay: c.type !== 'vp' && s.phase === 'play' && myTurn && !t.devPlayed && c.bought < t.n && (t.step === 'roll' || t.step === 'main') && (c.type !== 'roads' || roadRoom)
    })),
    roadRoom,
    myTurn, owes: s.pendingDiscard[mine] || 0,
    must: null, spots: {}, can: {}
  };
  if (s.phase === 'setup' && myTurn) {
    if (s.setup.step === 'settlement') { me.must = 'settlement'; me.spots.settle = settleSpots(s, mine, true); }
    else { me.must = 'road'; me.spots.road = roadSpots(s, mine, s.setup.last); }
  } else if (s.phase === 'play' && t) {
    if (me.owes && t.step === 'discard') me.must = 'discard';
    if (myTurn) {
      if (t.step === 'roll') me.must = 'roll';
      else if (t.step === 'robber') { me.must = 'robber'; me.spots.hex = robberHexes(s, mine); }
      else if (t.step === 'steal') me.must = 'steal';
      else if (t.step === 'roads') { me.must = 'roads'; me.spots.road = roadSpots(s, mine, null); }
      else if (t.step === 'main') {
        me.spots.road = roadSpots(s, mine, null);
        me.spots.settle = settleSpots(s, mine, false);
        me.spots.city = citySpots(s, mine);
        const left = countPieces(s, mine);
        me.can = {
          road: has(p, COSTS.road) && me.spots.road.length > 0 && left.road < PIECES.road,
          settlement: has(p, COSTS.settlement) && me.spots.settle.length > 0,
          city: has(p, COSTS.city) && me.spots.city.length > 0,
          dev: s.devOn && s.deck.length > 0 && has(p, COSTS.dev)
        };
      }
    }
  }
  out.me = me;
  return out;
}

// ---------------------------------------------------------------- test bots
// Test page only: one sensible move for bot `pid`, or null. Bots read the whole state.
// Per-turn memory (how many moves, offers, how long an offer has waited) lives here, not in the game state.
const botMem = new Map();
function botTurnMem(s, pid) {
  const key = s.fxGame + ':' + pid;
  const tn = s.turn ? s.turn.n : 0;
  let m = botMem.get(key);
  if (!m || m.turn !== tn) { m = { turn: tn, moves: 0, offered: false, banks: 0, wait: 0 }; botMem.set(key, m); }
  if (botMem.size > 400) botMem.clear();
  return m;
}
function bot(s, pid, ctx) {
  if (s.phase === 'over') return null;
  const p = s.ps[pid];
  if (!p || p.left) return null;
  const best = (list, f) => list.reduce((a, b) => (f(b) > f(a) ? b : a));
  const spotScore = (vid) => s.geo.vertices[vid].hexes.reduce((a, hi) => a + pips(s.num[hi]), 0) + (s.geo.vertices[vid].port ? 1 : 0) + Math.random();
  if (s.phase === 'setup') {
    if (currentPid(s) !== pid) return null;
    if (s.setup.step === 'settlement') { const sp = settleSpots(s, pid, true); return sp.length ? { type: 'settle', vertex: best(sp, spotScore) } : null; }
    const rd = roadSpots(s, pid, s.setup.last);
    return rd.length ? { type: 'road', edge: pickOne(rd) } : null;
  }
  const t = s.turn;
  if (!t) return null;
  // Anyone: discard half on a 7 (the biggest piles first).
  if (t.step === 'discard' && s.pendingDiscard[pid]) {
    const h = Object.assign({}, p.hand), cards = {};
    for (let i = 0; i < s.pendingDiscard[pid]; i++) {
      const r = RES.filter((x) => h[x] > 0).sort((a, b) => h[b] - h[a])[0];
      if (!r) break;
      h[r]--; cards[r] = (cards[r] || 0) + 1;
    }
    return { type: 'discard', cards };
  }
  // Anyone else: answer an open offer (accept, decline, or now and then a counter).
  const tr = s.trade;
  if (tr && tr.from !== pid && !tr.responses[pid]) {
    const roll = Math.random();
    if (has(p, tr.want) && roll < 0.45) return { type: 'respond', answer: 'accept', id: tr.id };
    const spare = RES.filter((r) => p.hand[r] > 0 && !tr.give[r]);
    if (spare.length && roll < 0.7) return { type: 'counter', id: tr.id, give: { [pickOne(spare)]: 1 }, want: tr.give };
    return { type: 'respond', answer: 'decline', id: tr.id };
  }
  if (t.pid !== pid) return null;
  const m = botTurnMem(s, pid);
  m.moves++;
  const canPlay = (type) => !t.devPlayed && p.dev.some((c) => c.type === type && c.bought < t.n);
  switch (t.step) {
    case 'roll': {
      const blocked = s.geo.hexes[s.robber] && s.geo.hexes[s.robber].corners.some((v) => s.buildings[v] && s.buildings[v].pid === pid);
      if (canPlay('knight') && (blocked || Math.random() < 0.25)) return { type: 'playDev', card: 'knight' };
      return { type: 'roll' };
    }
    case 'robber': {
      const hx = robberHexes(s, pid);
      const hurt = (hi) => {
        const corners = s.geo.hexes[hi].corners;
        if (corners.some((v) => s.buildings[v] && s.buildings[v].pid === pid)) return -5 + Math.random();
        return victimsAt(s, hi, pid).reduce((a, v) => a + (handCount(s.ps[v]) ? 2 : 0) + publicVP(s, v), 0) + pips(s.num[hi]) / 2 + Math.random();
      };
      return { type: 'robber', hex: best(hx, hurt) };
    }
    case 'steal': return { type: 'steal', target: best(s.stealFrom, (v) => handCount(s.ps[v]) + Math.random()) };
    case 'roads': {
      const rd = roadSpots(s, pid, null);
      return rd.length ? { type: 'road', edge: pickOne(rd) } : { type: 'skipRoads' };
    }
    case 'main': break;
    default: return null; // waiting for others (discards)
  }
  if (m.moves > 40) return { type: 'endTurn' };
  // My open offer: take a counter I can pay, trade with someone who accepted, or give up after a while.
  if (tr && tr.from === pid) {
    const ctr = Object.keys(tr.counters || {}).filter((o) => has(p, tr.counters[o].give) && has(s.ps[o], tr.counters[o].want));
    if (ctr.length && Math.random() < 0.6) return { type: 'acceptCounter', with: ctr[0], id: tr.id };
    const acc = Object.keys(tr.responses).filter((o) => tr.responses[o] === 'accept' && active(s, o) && has(s.ps[o], tr.want));
    if (acc.length && has(p, tr.give)) return { type: 'confirmTrade', with: acc[0] };
    const waiting = s.order.some((o) => o !== pid && active(s, o) && !tr.responses[o]);
    if (waiting && ++m.wait < 12) return null;
    return { type: 'cancelOffer' };
  }
  const left = countPieces(s, pid);
  const cities = citySpots(s, pid);
  if (has(p, COSTS.city) && cities.length) return { type: 'city', vertex: best(cities, spotScore) };
  const settles = settleSpots(s, pid, false);
  if (has(p, COSTS.settlement) && settles.length) return { type: 'settle', vertex: best(settles, spotScore) };
  // Development cards: play one now and then, buy when there is nothing better to do.
  if (Math.random() < 0.4) {
    if (canPlay('knight')) return { type: 'playDev', card: 'knight' };
    if (canPlay('roads') && roadSpots(s, pid, null).length && left.road < PIECES.road) return { type: 'playDev', card: 'roads' };
    if (canPlay('monopoly')) {
      const r = best(RES, (x) => s.order.reduce((a, o) => a + (o === pid ? 0 : s.ps[o].hand[x]), 0) + Math.random());
      return { type: 'playDev', card: 'monopoly', res: r };
    }
    if (canPlay('plenty')) {
      const want = RES.filter((r) => s.bank[r] > 1).sort((a, b) => p.hand[a] - p.hand[b]);
      if (want.length) return { type: 'playDev', card: 'plenty', a: want[0], b: want[1] || want[0] };
    }
  }
  if (s.devOn && s.deck.length && has(p, COSTS.dev) && Math.random() < 0.5) return { type: 'buyDev' };
  // Roads: when there is nowhere left to settle, or now and then.
  const roads = roadSpots(s, pid, null);
  if (has(p, COSTS.road) && roads.length && left.road < PIECES.road && (!settles.length || Math.random() < 0.35)) {
    return { type: 'road', edge: pickOne(roads) };
  }
  // Bank: swap a big pile for what a settlement or city still needs.
  const rt = rates(s, pid);
  // What to save for: a settlement if there is a spot, else a city, else roads to reach new spots (or a card).
  let goal = COSTS.road;
  if (left.settlement < PIECES.settlement && settles.length) goal = COSTS.settlement;
  else if (left.city < PIECES.city && cities.length) goal = COSTS.city;
  else if ((left.road >= PIECES.road || !roads.length) && s.devOn && s.deck.length) goal = COSTS.dev;
  const need = RES.filter((r) => (goal[r] || 0) > p.hand[r] && s.bank[r] > 0);
  const give = RES.filter((r) => p.hand[r] >= rt[r] + (goal[r] || 0) && !need.includes(r)).sort((a, b) => p.hand[b] - p.hand[a])[0];
  if (give && need.length && m.banks < 3) { m.banks++; return { type: 'bank', give, get: need[0] }; }
  // A player offer, once a turn, sometimes.
  if (!m.offered && Math.random() < 0.35) {
    m.offered = true;
    const extra = RES.filter((r) => p.hand[r] > (goal[r] || 0));
    const want = need.length ? need : RES.filter((r) => !p.hand[r]);
    if (extra.length && want.length) {
      const g = pickOne(extra), w = pickOne(want.filter((r) => r !== g).length ? want.filter((r) => r !== g) : RES.filter((r) => r !== g));
      return { type: 'offer', give: { [g]: 1 }, want: { [w]: 1 } };
    }
  }
  return { type: 'endTurn' };
}

// Switch the theme in the middle of a game. Only names, icons and looks change: the board, hands and rules stay.
function setTheme(s, id) {
  const next = THEMES[id] ? id : THEME_ALIAS[id];
  if (!next || next === s.theme) return false;
  s.theme = next;
  log(s, next === 'classic' ? 'Back to the classic island.' : 'The island is now ' + THEMES[next].island + '.', null, 'info');
  return true;
}

// The host changed a live setting mid-game (server.js room:live). Only the theme is live here.
function liveSetting(s, key, value) {
  if (key === 'theme') setTheme(s, value);
  return s;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot, setTheme, liveSetting };
// Rule internals, for test/colonists.js only.
module.exports._rules = { recalcTitles, roadLength, produce, rates, canSettle, canRoad, checkWin, startTurn, timeUp, PIECES, DEV_DECK };
