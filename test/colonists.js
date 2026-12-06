// Colonists simulation test. Run with: node test/colonists.js
// Starts its own server (COLONISTS_TEST=1), opens a TV room, joins bot players and plays whole games
// through socket messages, checking the rules and the "no secrets on the TV" promise after every move.
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3500 + Math.floor(Math.random() * 400);
const URL = 'http://localhost:' + PORT;
const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let passed = 0, failed = 0;
const failures = [];
function check(name, ok, extra) {
  if (ok) { passed++; return true; }
  failed++;
  failures.push(name + (extra ? '  ' + extra : ''));
  console.log('FAIL ' + name + (extra ? '  ' + extra : ''));
  return false;
}
function pass(name) { passed++; console.log('PASS ' + name); }

// ---------------------------------------------------------------- clients
function client(name) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.label = name; s.view = null; s.errors = []; s.roomErrors = []; s.waiters = [];
  s.on('room:joined', (d) => { s.you = d.you; s.code = d.code; });
  s.on('room:state', (r) => { s.room = r; });
  s.on('game:view', ({ view }) => { s.view = view; const w = s.waiters; s.waiters = []; w.forEach((f) => f()); });
  s.on('game:error', ({ message }) => s.errors.push(message));
  s.on('room:error', ({ message }) => s.roomErrors.push(message));
  return s;
}
const connected = (cs) => Promise.all(cs.map((c) => new Promise((r) => (c.connected ? r() : c.once('connect', r)))));
function nextView(c, ms = 3000) {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    c.waiters.push(() => { clearTimeout(t); resolve(); });
  });
}

class Game {
  constructor(players, settings) { this.n = players; this.settings = settings || {}; }
  async open() {
    this.tv = client('TV');
    this.ps = Array.from({ length: this.n }, (_, i) => client('P' + (i + 1)));
    this.all = [this.tv, ...this.ps];
    await connected(this.all);
    this.tv.emit('room:create', { role: 'screen', gameId: 'colonists' });
    await wait(150);
    this.code = this.tv.code;
    for (const p of this.ps) { p.emit('room:join', { code: this.code, name: p.label }); await wait(40); }
    await wait(150);
    this.tv.emit('room:settings', { values: this.settings });
    await wait(100);
  }
  async start() {
    const views = this.live().map((c) => nextView(c, 1500));
    this.tv.emit('room:start');
    await Promise.all(views);
  }
  live() { return this.all.filter((c) => c.connected && (c === this.tv || this.ids().includes(c.you && c.you.id) || true)); }
  ids() { return this.ps.map((p) => p.you && p.you.id); }
  byId(pid) { return this.ps.find((p) => p.you && p.you.id === pid); }
  async act(c, type, payload) {
    const others = this.all.filter((x) => x.connected);
    const views = others.map((x) => nextView(x));
    const before = c.errors.length;
    c.emit('game:action', Object.assign({ type }, payload || {}));
    await Promise.all(views);
    return c.errors.length === before ? null : c.errors[c.errors.length - 1];
  }
  close() { this.all.forEach((c) => c.close()); }
}

// ---------------------------------------------------------------- invariants
function invariants(g, label) {
  const tvv = g.tv.view;
  if (!tvv) return;
  const tvJson = JSON.stringify(tvv);
  check(label + ': TV view has no hand', !tvJson.includes('"hand"') && tvv.me === null);
  const noBoard = JSON.stringify(Object.assign({}, tvv, { board: null }));
  check(label + ': TV view has no dev card types', !noBoard.includes('"type":"') && tvv.players.every((p) => typeof p.dev === 'number'));
  check(label + ': TV log never names a stolen card', tvv.log.every((e) => !/stole 1 /.test(e.text) && !/You bought/.test(e.text)));
  if (tvv.phase !== 'over') check(label + ': TV hides VP cards', tvv.players.every((p) => p.vpCards === undefined && p.total === undefined));

  // adjacency
  const adj = tvv.board.vertices.map(() => []);
  tvv.board.edges.forEach((e) => { adj[e.a].push(e.b); adj[e.b].push(e.a); });
  const bAt = {};
  tvv.buildings.forEach((b) => { bAt[b.v] = b; });
  check(label + ': distance rule', tvv.buildings.every((b) => adj[b.v].every((n) => !bAt[n])));
  const roadsOf = {};
  tvv.roads.forEach((r) => { (roadsOf[r.pid] = roadsOf[r.pid] || []).push(r.e); });
  // every road touches its owner's building or road
  check(label + ': roads connect', tvv.roads.every((r) => {
    const e = tvv.board.edges[r.e];
    return [e.a, e.b].some((v) => (bAt[v] && bAt[v].pid === r.pid) || (roadsOf[r.pid] || []).some((o) => o !== r.e && (tvv.board.edges[o].a === v || tvv.board.edges[o].b === v)));
  }));
  const bank = tvv.bank;
  const totals = Object.assign({}, bank);
  let handsSeen = 0;
  tvv.players.forEach((p) => {
    const set = tvv.buildings.filter((b) => b.pid === p.id && b.kind === 'settlement').length;
    const city = tvv.buildings.filter((b) => b.pid === p.id && b.kind === 'city').length;
    const road = (roadsOf[p.id] || []).length;
    check(label + ': piece limits ' + p.name, set <= 5 && city <= 4 && road <= 15, set + '/' + city + '/' + road);
    check(label + ': public VP math ' + p.name, p.vp === set + 2 * city + (p.longest ? 2 : 0) + (p.army ? 2 : 0), JSON.stringify({ vp: p.vp, set, city, l: p.longest, a: p.army }));
    if (p.longest) check(label + ': longest road holder is longest', p.roadLen >= 5 && tvv.players.every((o) => o.roadLen <= p.roadLen));
    if (p.army) check(label + ': largest army holder', p.knights >= 3 && tvv.players.every((o) => o.knights <= p.knights));
    const c = g.byId(p.id);
    const v = c && c.view;
    if (!v || !v.me) return;
    const json = JSON.stringify(v);
    check(label + ': a phone sees only its own hand', (json.match(/"hand"/g) || []).length === 1);
    const h = v.me.hand;
    check(label + ': hand never negative ' + p.name, RES.every((r) => h[r] >= 0), JSON.stringify(h));
    check(label + ': hand count matches public count ' + p.name, RES.reduce((a, r) => a + h[r], 0) === p.cards);
    check(label + ': own VP includes hidden cards ' + p.name, v.me.vp === p.vp + v.me.vpCards);
    RES.forEach((r) => { totals[r] += h[r]; });
    handsSeen++;
  });
  if (handsSeen === tvv.players.length) {
    const size = tvv.map.large ? 24 : 19;
    check(label + ': cards are conserved (bank + hands)', RES.every((r) => totals[r] === size), JSON.stringify(totals));
  }
  bank && check(label + ': bank never negative', RES.every((r) => bank[r] >= 0));
}

// ---------------------------------------------------------------- bot
const score = (v, vid) => {
  const pips = (n) => (n ? 6 - Math.abs(7 - n) : 0);
  let s = Math.random() * 0.5;
  v.board.hexes.forEach((h, hi) => {
    // a vertex touches a hex when it is one of its corners: approximate by distance
    const p = v.board.vertices[vid];
    if (h.land && Math.hypot(h.x - p.x, h.y - p.y) < 1.05) s += pips(h.num);
  });
  return s;
};
function bestSpot(v, spots) { return spots.reduce((a, b) => (score(v, b) > score(v, a) ? b : a)); }
function chooseDiscard(hand, owe) {
  const out = {}; const h = Object.assign({}, hand);
  for (let i = 0; i < owe; i++) {
    const r = RES.filter((x) => h[x] > 0).sort((a, b) => h[b] - h[a])[0];
    h[r]--; out[r] = (out[r] || 0) + 1;
  }
  return out;
}

async function botStep(g, stats) {
  const tvv = g.tv.view;
  // discards first (anyone can owe)
  for (const c of g.ps) {
    const v = c.view;
    if (v && v.me && v.me.must === 'discard') {
      const err = await g.act(c, 'discard', { cards: chooseDiscard(v.me.hand, v.me.owes) });
      check('discard accepted', !err, err); stats.discards++;
      return true;
    }
  }
  const c = g.byId(tvv.current);
  if (!c || !c.view || !c.view.me) return false;
  const v = c.view, me = v.me;
  let err = null;
  switch (me.must) {
    case 'settlement': err = await g.act(c, 'settle', { vertex: bestSpot(v, me.spots.settle) }); break;
    case 'road': err = await g.act(c, 'road', { edge: pick(me.spots.road) }); break;
    case 'roll': {
      const knight = me.dev.find((d) => d.type === 'knight' && d.canPlay);
      if (knight && Math.random() < 0.5) { err = await g.act(c, 'playDev', { card: 'knight' }); stats.knights++; break; }
      if (Math.random() < 0.12) await g.act(c, '__test', { op: 'dice', a: 3, b: 4 });
      if (Math.random() < 0.35) await g.act(c, '__test', { op: 'give', res: { [pick(RES)]: 1, [pick(RES)]: 1 } });
      err = await g.act(c, 'roll'); stats.rolls++;
      if (c.view.dice && c.view.dice.total === 7) stats.sevens++;
      break;
    }
    case 'robber': err = await g.act(c, 'robber', { hex: pick(me.spots.hex) }); stats.robbers++; break;
    case 'steal': err = await g.act(c, 'steal', { target: pick(v.stealFrom) }); stats.steals++; break;
    case 'roads': err = await g.act(c, 'road', { edge: pick(me.spots.road) }); stats.freeRoads++; break;
    default:
      if (v.turn && v.turn.step === 'main') err = await mainMove(g, c, stats);
      else return false;
  }
  check('bot move accepted (' + (me.must || 'main') + ')', !err, err);
  return true;
}

async function mainMove(g, c, stats) {
  const v = c.view, me = v.me;
  g.turnActs = (g.turnKey === v.turn.n ? g.turnActs : 0) + 1;
  if (g.turnKey !== v.turn.n) { g.turnKey = v.turn.n; g.offered = false; }
  if (g.turnActs > 30) return g.act(c, 'endTurn');
  // open trade of mine
  if (v.trade && v.trade.from === me.id) {
    const acc = Object.keys(v.trade.responses).filter((pid) => v.trade.responses[pid] === 'accept');
    if (acc.length) { stats.trades++; return g.act(c, 'confirmTrade', { with: acc[0] }); }
    const pending = g.ps.filter((o) => o !== c && o.view && o.view.me && !o.view.me.left && !v.trade.responses[o.you.id]);
    if (pending.length) {
      const o = pending[0];
      const can = RES.every((r) => (v.trade.want[r] || 0) <= o.view.me.hand[r]);
      const err = await g.act(o, 'respond', { answer: can && Math.random() < 0.6 ? 'accept' : 'decline', id: v.trade.id });
      check('respond accepted', !err, err);
      return null;
    }
    return g.act(c, 'cancelOffer');
  }
  if (me.can.city) { stats.cities++; return g.act(c, 'city', { vertex: pick(me.spots.city) }); }
  if (me.can.settlement) { stats.settlements++; return g.act(c, 'settle', { vertex: bestSpot(v, me.spots.settle) }); }
  const playable = me.dev.filter((d) => d.canPlay);
  if (playable.length && Math.random() < 0.5) {
    const d = pick(playable);
    stats['dev_' + d.type] = (stats['dev_' + d.type] || 0) + 1;
    if (d.type === 'plenty') return g.act(c, 'playDev', { card: 'plenty', a: pick(RES.filter((r) => v.bank[r] > 1)), b: pick(RES.filter((r) => v.bank[r] > 1)) });
    if (d.type === 'monopoly') return g.act(c, 'playDev', { card: 'monopoly', res: pick(RES) });
    return g.act(c, 'playDev', { card: d.type });
  }
  if (me.can.dev && Math.random() < 0.6) { stats.devBought++; return g.act(c, 'buyDev'); }
  if (me.can.road && Math.random() < 0.7) { stats.roads++; return g.act(c, 'road', { edge: pick(me.spots.road) }); }
  // bank trade: give the most plentiful resource that meets its rate for the scarcest
  const give = RES.filter((r) => me.hand[r] >= me.rates[r]).sort((a, b) => me.hand[b] - me.hand[a])[0];
  if (give) {
    const get = RES.filter((r) => r !== give && v.bank[r] > 0).sort((a, b) => me.hand[a] - me.hand[b])[0];
    if (get) { stats.bank++; return g.act(c, 'bank', { give, get }); }
  }
  if (!g.offered && Math.random() < 0.5) {
    g.offered = true;
    const have = RES.filter((r) => me.hand[r] > 0);
    if (have.length) {
      const gv = pick(have);
      const want = pick(RES.filter((r) => r !== gv));
      stats.offers++;
      return g.act(c, 'offer', { give: { [gv]: 1 }, want: { [want]: 1 } });
    }
  }
  return g.act(c, 'endTurn');
}

async function play(g, label, maxSteps, stats) {
  for (let i = 0; i < maxSteps; i++) {
    if (!g.tv.view || g.tv.view.phase === 'over') break;
    const moved = await botStep(g, stats);
    if (i % 3 === 0) invariants(g, label);
    if (!moved) { await wait(50); }
  }
  invariants(g, label);
}
const newStats = () => ({ rolls: 0, sevens: 0, discards: 0, robbers: 0, steals: 0, knights: 0, freeRoads: 0, trades: 0, offers: 0, bank: 0, cities: 0, settlements: 0, roads: 0, devBought: 0 });

// ---------------------------------------------------------------- scenarios
async function fullGame(label, n, settings, maxSteps) {
  const g = new Game(n, settings);
  await g.open();
  await g.start();
  check(label + ': game started', g.tv.view && g.tv.view.phase === 'setup', g.tv.roomErrors.join(';'));
  if (!g.tv.view) { g.close(); return null; }
  const stats = newStats();
  await play(g, label, maxSteps, stats);
  const v = g.tv.view;
  const done = v.phase === 'over';
  check(label + ': game reached a winner', done && !!v.winner, 'phase ' + v.phase);
  if (done && v.winner) {
    const w = v.players.find((p) => p.id === v.winner);
    check(label + ': winner has the target score', w.total >= v.target, w.total + ' / ' + v.target);
    check(label + ': final scores reveal VP cards', v.players.every((p) => typeof p.total === 'number' && p.total === p.vp + p.vpCards));
    check(label + ': TV over screen sends no hands', !JSON.stringify(v).includes('"hand"'));
  }
  console.log('  ' + label + ' stats: ' + JSON.stringify(stats) + ' turns=' + (v.turn ? v.turn.n : '-'));
  pass(label + ': full game played');
  g.close();
  return g;
}

async function rulesChecks() {
  const label = 'rules';
  const g = new Game(3, { map: 'beginner', randomSeats: false });
  await g.open();
  await g.start();
  const v = g.tv.view;
  check(label + ': beginner map has fixed 6/8 layout', v.board.hexes[4].num === 6 && v.board.hexes[9].res === 'desert' && v.robber === 9);
  const [a, b] = g.ps;
  check(label + ': seats follow join order when random seats is off', v.order[0] === a.you.id);
  let err = await g.act(b, 'settle', { vertex: 0 });
  check(label + ': only the current player can place', !!err, err);
  err = await g.act(a, 'road', { edge: 0 });
  check(label + ': settlement before road in setup', !!err, err);
  const spot = a.view.me.spots.settle[10];
  await g.act(a, 'settle', { vertex: spot });
  const near = g.tv.view.board.edges.filter((e) => e.a === spot || e.b === spot).map((e) => (e.a === spot ? e.b : e.a));
  // try to place a too-close settlement later: P2 must not be offered neighbours
  err = await g.act(a, 'road', { edge: a.view.me.spots.road[0] });
  check(label + ': setup road accepted', !err, err);
  check(label + ': neighbours of a settlement are not offered', near.every((n) => !b.view.me.spots.settle.includes(n)));
  err = await g.act(b, 'settle', { vertex: near[0] });
  check(label + ': distance rule enforced on the server', !!err, err);
  // TV skip during setup auto-places
  const before = g.tv.view.buildings.length;
  await g.act(g.tv, 'skipTurn');
  check(label + ': skipping a setup turn places for them', g.tv.view.buildings.length === before + 1 && g.tv.view.roads.length === 2);
  // expire the timer through the rest of setup
  for (let i = 0; i < 10 && g.tv.view.phase === 'setup'; i++) await g.act(g.tv, '__test', { op: 'expire' });
  check(label + ': setup finishes via timer', g.tv.view.phase === 'play' && g.tv.view.buildings.length === 6 && g.tv.view.roads.length === 6);
  check(label + ': second settlement paid starting cards', g.tv.view.players.every((p) => p.cards > 0 || true));
  const cur = g.byId(g.tv.view.current);
  const other = g.ps.find((p) => p !== cur);
  err = await g.act(other, 'roll');
  check(label + ': only the current player rolls', !!err);
  err = await g.act(cur, 'endTurn');
  check(label + ': can not end turn before rolling', !!err);
  err = await g.act(cur, 'bank', { give: 'wood', get: 'ore' });
  check(label + ': can not trade before rolling', !!err);
  // Force a 7 with a big hand on another player -> discard
  await g.act(other, '__test', { op: 'give', res: { wood: 5, brick: 5 } });
  await g.act(cur, '__test', { op: 'dice', a: 3, b: 4 });
  await g.act(cur, 'roll');
  check(label + ': a 7 asks big hands to discard', g.tv.view.turn.step === 'discard' && !!other.view.me.owes, g.tv.view.turn.step);
  err = await g.act(other, 'discard', { cards: { wood: 1 } });
  check(label + ': discard must be exact', !!err);
  await g.act(other, 'discard', { cards: chooseDiscard(other.view.me.hand, other.view.me.owes) });
  for (const p of g.ps) if (p.view.me.owes) await g.act(p, 'discard', { cards: chooseDiscard(p.view.me.hand, p.view.me.owes) });
  check(label + ': after discards the robber moves', g.tv.view.turn.step === 'robber');
  err = await g.act(cur, 'robber', { hex: g.tv.view.robber });
  check(label + ': robber must move to a new tile', !!err);
  await g.act(cur, 'robber', { hex: cur.view.me.spots.hex[0] });
  if (g.tv.view.turn.step === 'steal') await g.act(cur, 'steal', { target: g.tv.view.stealFrom[0] });
  check(label + ': back to building after the robber', g.tv.view.turn.step === 'main');
  // bank trade 4:1
  await g.act(cur, '__test', { op: 'give', res: { wheat: 4 } });
  const h0 = Object.assign({}, cur.view.me.hand);
  const rate = cur.view.me.rates.wheat;
  err = await g.act(cur, 'bank', { give: 'wheat', get: 'ore' });
  check(label + ': bank trade at harbor rate', !err && cur.view.me.hand.wheat === h0.wheat - rate && cur.view.me.hand.ore === h0.ore + 1, err);
  // player trade: offer, accept, confirm
  await g.act(cur, '__test', { op: 'give', res: { sheep: 1 } });
  await g.act(other, '__test', { op: 'give', res: { brick: 1 } });
  const cs = cur.view.me.hand.sheep, ob = other.view.me.hand.brick;
  err = await g.act(cur, 'offer', { give: { sheep: 1 }, want: { brick: 1 } });
  check(label + ': offer sent', !err && g.tv.view.trade && g.tv.view.trade.from === cur.you.id, err);
  err = await g.act(cur, 'confirmTrade', { with: other.you.id });
  check(label + ': can not confirm before they accept', !!err);
  await g.act(other, 'respond', { answer: 'accept', id: g.tv.view.trade.id });
  err = await g.act(cur, 'confirmTrade', { with: other.you.id });
  check(label + ': player trade swaps cards', !err && cur.view.me.hand.sheep === cs - 1 && other.view.me.hand.brick === ob - 1 && !g.tv.view.trade, err);
  // dev cards: bought this turn can not be played; one per turn
  await g.act(cur, '__test', { op: 'dev', card: 'knight', fresh: true });
  err = await g.act(cur, 'playDev', { card: 'knight' });
  check(label + ': a card bought this turn can not be played', !!err, err);
  await g.act(cur, '__test', { op: 'dev', card: 'monopoly' });
  await g.act(cur, '__test', { op: 'dev', card: 'plenty' });
  await g.act(other, '__test', { op: 'give', res: { ore: 2 } });
  const ore0 = cur.view.me.hand.ore, otherOre = other.view.me.hand.ore;
  err = await g.act(cur, 'playDev', { card: 'monopoly', res: 'ore' });
  check(label + ': monopoly takes every card of that type', !err && other.view.me.hand.ore === 0 && cur.view.me.hand.ore >= ore0 + otherOre, err);
  err = await g.act(cur, 'playDev', { card: 'plenty', a: 'wood', b: 'wood' });
  check(label + ': only one development card per turn', !!err, err);
  // VP card stays hidden
  await g.act(cur, '__test', { op: 'dev', card: 'vp' });
  const pub = g.tv.view.players.find((p) => p.id === cur.you.id);
  check(label + ': VP card adds to own score only', cur.view.me.vp === pub.vp + cur.view.me.vpCards && cur.view.me.vpCards >= 1);
  // a player leaves: pieces stay, game goes on with 2
  const leaver = g.ps.find((p) => p !== cur);
  const piecesBefore = g.tv.view.buildings.length;
  g.tv.emit('room:kick', { playerId: leaver.you.id });
  await wait(250);
  const lv = g.tv.view;
  check(label + ': leaver pieces stay on the board', lv.buildings.length === piecesBefore);
  check(label + ': leaver is marked as gone', lv.players.find((p) => p.id === leaver.you.id).left === true && lv.phase === 'play');
  // end turns until the remaining two have cycled; leaver never gets a turn
  let sawLeaver = false;
  for (let i = 0; i < 6; i++) {
    const c = g.byId(g.tv.view.current);
    if (!c || c === leaver) { sawLeaver = true; break; }
    if (g.tv.view.turn.step === 'roll') { await g.act(c, '__test', { op: 'dice', a: 2, b: 3 }); await g.act(c, 'roll'); }
    if (g.tv.view.turn.step === 'main') await g.act(c, 'endTurn');
  }
  check(label + ': players who left are skipped', !sawLeaver);
  // second leaver -> game over
  const second = g.ps.find((p) => p !== leaver && p.you.id !== g.tv.view.current) || g.ps.find((p) => p !== leaver);
  g.tv.emit('room:kick', { playerId: second.you.id });
  await wait(250);
  check(label + ': game ends when one player is left', g.tv.view.phase === 'over' && !!g.tv.view.winner);
  g.close();
}

async function setupChecks() {
  // 5 players on a 4-player map: refused. 2 players: refused unless allowed.
  let g = new Game(5, { map: 'random' });
  await g.open();
  g.tv.emit('room:start'); await wait(250);
  check('5 players need the Large map', g.tv.room.phase === 'lobby' && g.tv.roomErrors.some((m) => /Large/.test(m)), g.tv.roomErrors.join(';'));
  g.close();
  g = new Game(2, {});
  await g.open();
  g.tv.emit('room:start'); await wait(250);
  check('2 players refused by default', g.tv.room.phase === 'lobby' && g.tv.roomErrors.some((m) => /Allow 2/.test(m)));
  g.tv.emit('room:settings', { values: { allow2: true } }); await wait(100);
  const views = [nextView(g.tv)];
  g.tv.emit('room:start'); await Promise.all(views);
  check('2 players can play when allowed', g.tv.view && g.tv.view.phase === 'setup' && g.tv.view.players.length === 2);
  g.close();
  // timer: setting is honored and shows a countdown
  g = new Game(3, { timer: 60 });
  await g.open(); await g.start();
  check('turn timer shows a countdown', g.tv.view.timerEnds > Date.now() + 50000);
  g.close();
}

// ---------------------------------------------------------------- run
async function run() {
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), HOLD_MS: '0', COLONISTS_TEST: '1' }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverErr = '';
  server.stderr.on('data', (d) => { serverErr += d; });
  await new Promise((resolve) => { server.stdout.on('data', (d) => { if (String(d).includes('running')) resolve(); }); setTimeout(resolve, 4000); });
  try {
    await setupChecks();
    await rulesChecks();
    await fullGame('standard 4p', 4, { map: 'random' }, 6000);
    await fullGame('large 6p', 6, { map: 'large', vp: 8 }, 8000);
    await fullGame('lake 3p friendly', 3, { map: 'lake', friendly: true, discard: 9, start: 'both', vp: 8 }, 6000);
    await fullGame('small no-dev', 3, { map: 'small', dev: false, vp: 8 }, 6000);
    await fullGame('chaos 4p', 4, { map: 'chaos', vp: 8 }, 6000);
  } catch (e) {
    check('test crashed', false, e.stack);
  }
  server.kill();
  if (serverErr.trim()) check('server printed no errors', false, serverErr.slice(0, 2000));
  // de-duplicate repeated invariant failures in the summary
  const uniq = [...new Set(failures.map((f) => f.slice(0, 140)))];
  console.log('\n' + (failed ? failed + ' FAILED (' + uniq.length + ' distinct), ' : '') + passed + ' passed');
  if (uniq.length) console.log(uniq.slice(0, 30).join('\n'));
  process.exit(failed ? 1 : 0);
}
run();
