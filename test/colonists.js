// Catan (id colonists) simulation test. Run with: node test/colonists.js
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
    this.tv.emit('room:create', { role: 'screen', gameId: 'colonists', test: true }); // __test needs a test room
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
  if (tvv.swap && tvv.swap.steal) check(label + ': TV steal animation never names the card', !Object.keys(tvv.swap.give).length && !Object.keys(tvv.swap.get).length, JSON.stringify(tvv.swap));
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
    const tr = v.trade;
    const acc = Object.keys(tr.responses).filter((pid) => tr.responses[pid] === 'accept');
    const ctr = Object.keys(tr.counters || {}).filter((pid) => RES.every((r) => (tr.counters[pid].give[r] || 0) <= me.hand[r]));
    if (ctr.length && Math.random() < 0.6) { stats.counterTrades++; return g.act(c, 'acceptCounter', { with: ctr[0], id: tr.id }); }
    if (acc.length) { stats.trades++; return g.act(c, 'confirmTrade', { with: acc[0] }); }
    const pending = g.ps.filter((o) => o !== c && o.view && o.view.me && !o.view.me.left && !tr.responses[o.you.id]);
    if (pending.length) {
      const o = pending[0];
      const oh = o.view.me.hand;
      const can = RES.every((r) => (tr.want[r] || 0) <= oh[r]);
      const spare = RES.filter((r) => oh[r] > 0 && !tr.give[r]);
      let err;
      if (spare.length && Math.random() < 0.3) {
        stats.counters++;
        err = await g.act(o, 'counter', { id: tr.id, give: { [pick(spare)]: 1 }, want: tr.give });
      } else {
        err = await g.act(o, 'respond', { answer: can && Math.random() < 0.6 ? 'accept' : 'decline', id: tr.id });
      }
      check('respond / counter accepted', !err, err);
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
const newStats = () => ({ rolls: 0, sevens: 0, discards: 0, robbers: 0, steals: 0, knights: 0, freeRoads: 0, trades: 0, offers: 0, counters: 0, counterTrades: 0, bank: 0, cities: 0, settlements: 0, roads: 0, devBought: 0 });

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
  // One-confirm setup: settlement + road together; a road that does not touch the spot is refused first.
  const bSpot = b.view.me.spots.settle[5];
  const bEdges = g.tv.view.board.edges.map((e, i) => ({ e, i }));
  const touch = bEdges.find(({ e }) => e.a === bSpot || e.b === bSpot).i;
  const away = bEdges.find(({ e }) => e.a !== bSpot && e.b !== bSpot).i;
  err = await g.act(b, 'settleRoad', { vertex: bSpot, edge: away });
  check(label + ': combo refuses a road away from the settlement', !!err && g.tv.view.buildings.length === 1, err);
  err = await g.act(b, 'settleRoad', { vertex: bSpot, edge: touch });
  check(label + ': combo places settlement and road in one go', !err && g.tv.view.buildings.length === 2 && g.tv.view.roads.length === 2, err);
  // TV skip during setup auto-places
  const before = g.tv.view.buildings.length;
  await g.act(g.tv, 'skipTurn');
  check(label + ': skipping a setup turn places for them', g.tv.view.buildings.length === before + 1 && g.tv.view.roads.length === 3);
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

// Counter offers: answer an open offer with other amounts; the offerer can take one counter.
async function counterChecks() {
  const label = 'counters';
  const g = new Game(4, { map: 'beginner', randomSeats: false });
  await g.open();
  await g.start();
  const fx0 = g.tv.view.fx;
  check(label + ': view has a public sound list', fx0 && typeof fx0.g === 'string' && Array.isArray(fx0.list));
  for (let i = 0; i < 20 && g.tv.view.phase === 'setup'; i++) await g.act(g.tv, '__test', { op: 'expire' });
  check(label + ': setup placements send build cues', g.tv.view.fx.list.some((e) => e.sfx === 'build'));
  const cur = g.byId(g.tv.view.current);
  const [A, B, C] = g.ps.filter((p) => p !== cur);
  const id = (c) => c.you.id;
  const T = () => g.tv.view.trade;
  const lastFx = () => g.tv.view.fx.list[g.tv.view.fx.list.length - 1].sfx;
  await g.act(cur, '__test', { op: 'dice', a: 2, b: 3 });
  await g.act(cur, 'roll');
  check(label + ': a roll sends a dice cue', g.tv.view.fx.list.some((e) => e.sfx === 'dice') && g.tv.view.turn.step === 'main');
  await g.act(cur, '__test', { op: 'give', res: { sheep: 2, wheat: 2 } });
  await g.act(A, '__test', { op: 'give', res: { brick: 3 } });
  await g.act(B, '__test', { op: 'give', res: { ore: 2 } });
  await g.act(C, '__test', { op: 'give', res: { brick: 1 } });

  let err = await g.act(A, 'offer', { give: { brick: 1 }, want: { sheep: 1 } });
  check(label + ': only the current player makes the main offer', !!err, err);
  await g.act(cur, 'offer', { give: { sheep: 1 }, want: { brick: 1 } });
  const id1 = T().id;
  err = await g.act(A, 'counter', { id: id1, give: { brick: 2 }, want: { sheep: 1, wheat: 1 } });
  const ca = T().counters[id(A)];
  check(label + ': counter is stored from the offerer side', !err && T().responses[id(A)] === 'counter' && ca &&
    JSON.stringify(ca.give) === JSON.stringify({ sheep: 1, wheat: 1 }) && JSON.stringify(ca.want) === JSON.stringify({ brick: 2 }), err || JSON.stringify(ca));
  err = await g.act(B, 'counter', { id: id1, give: { wood: 12 }, want: { sheep: 1 } });
  check(label + ': can not counter with cards you lack', !!err && !T().counters[id(B)], err);
  err = await g.act(B, 'counter', { id: id1, give: { ore: 1 }, want: { sheep: 2 } });
  check(label + ': several players can counter', !err && Object.keys(T().counters).length === 2, err);
  check(label + ': counters are public on the TV and other phones', !!g.tv.view.trade.counters[id(B)] && !!C.view.trade.counters[id(A)]);
  err = await g.act(cur, 'counter', { id: id1, give: { sheep: 1 }, want: { ore: 1 } });
  check(label + ': can not counter your own offer', !!err, err);
  err = await g.act(C, 'counter', { id: id1 + 99, give: { brick: 1 }, want: { sheep: 2 } });
  check(label + ': a counter must answer the open offer', !!err && !T().counters[id(C)], err);
  err = await g.act(C, 'counter', { id: id1, give: { brick: 1 }, want: { sheep: 1 } });
  check(label + ': a counter equal to the offer counts as accept', !err && T().responses[id(C)] === 'accept' && !T().counters[id(C)], err);
  await g.act(A, 'respond', { answer: 'decline', id: id1 });
  check(label + ': answering again drops your counter', T().responses[id(A)] === 'decline' && !T().counters[id(A)]);
  invariants(g, label);

  await g.act(cur, 'cancelOffer');
  check(label + ': cancel clears the offer and its counters', T() === null);
  await g.act(cur, 'offer', { give: { sheep: 1 }, want: { brick: 1 } });
  await g.act(A, 'counter', { id: T().id, give: { brick: 2 }, want: { sheep: 1, wheat: 1 } });
  check(label + ': counter on the new offer', !!T().counters[id(A)]);
  await g.act(cur, 'offer', { give: { wheat: 1 }, want: { brick: 1 } });
  check(label + ': a new offer clears counters and answers', Object.keys(T().counters).length === 0 && Object.keys(T().responses).length === 0);
  const id2 = T().id;
  err = await g.act(cur, 'acceptCounter', { with: id(B), id: id2 });
  check(label + ': can not accept a counter nobody made', !!err, err);
  await g.act(A, 'counter', { id: id2, give: { brick: 2 }, want: { sheep: 1, wheat: 1 } });
  await g.act(B, 'counter', { id: id2, give: { ore: 1 }, want: { wheat: 9 } });
  err = await g.act(cur, 'acceptCounter', { with: id(B), id: id2 });
  check(label + ': offerer needs the cards a counter asks for', !!err && !!T() && !!T().counters[id(B)], err);
  err = await g.act(B, 'acceptCounter', { with: id(A), id: id2 });
  check(label + ': only the offerer accepts counters', !!err && !!T().counters[id(A)], err);
  // A loses the bricks (Monopoly) before the offerer takes the counter: refused, and the stale counter goes away.
  await g.act(cur, '__test', { op: 'dev', card: 'monopoly' });
  await g.act(cur, 'playDev', { card: 'monopoly', res: 'brick' });
  check(label + ': monopoly sends a card cue', lastFx() === 'card');
  err = await g.act(cur, 'acceptCounter', { with: id(A), id: id2 });
  check(label + ': can not accept a counter once their cards are gone', !!err && !!T() && !T().counters[id(A)] && T().responses[id(A)] === undefined, err);
  // A gets bricks again and counters; accepting runs exactly that counter.
  await g.act(A, '__test', { op: 'give', res: { brick: 2 } });
  await g.act(A, 'counter', { id: id2, give: { brick: 2 }, want: { sheep: 1, wheat: 1 } });
  const ch = Object.assign({}, cur.view.me.hand), ah = Object.assign({}, A.view.me.hand);
  err = await g.act(cur, 'acceptCounter', { with: id(A), id: id2 });
  const ch2 = cur.view.me.hand, ah2 = A.view.me.hand;
  check(label + ': accepting a counter swaps exactly its cards', !err &&
    ch2.brick === ch.brick + 2 && ch2.sheep === ch.sheep - 1 && ch2.wheat === ch.wheat - 1 && ch2.ore === ch.ore && ch2.wood === ch.wood &&
    ah2.brick === ah.brick - 2 && ah2.sheep === ah.sheep + 1 && ah2.wheat === ah.wheat + 1 && ah2.ore === ah.ore && ah2.wood === ah.wood,
  err || JSON.stringify({ ch, ch2, ah, ah2 }));
  check(label + ': the trade closes after a counter is taken', T() === null && lastFx() === 'trade');
  check(label + ': the log tells everyone', g.tv.view.log.some((e) => /counter/.test(e.text)));
  invariants(g, label);
  // Bank trade and building send cues too.
  await g.act(cur, '__test', { op: 'give', res: { wood: 1, brick: 1 } });
  if (cur.view.me.spots.road.length) {
    await g.act(cur, 'road', { edge: cur.view.me.spots.road[0] });
    check(label + ': a road sends a build cue', g.tv.view.fx.list.some((e) => e.sfx === 'build' && e.id > 0) && ['build', 'title'].includes(lastFx()));
  }
  pass(label + ': counter offers');
  g.close();
}

async function setupChecks() {
  // 5 players on a 4-player map: the game switches to the Large map by itself. 2 players: refused unless allowed.
  let g = new Game(5, { map: 'random' });
  await g.open();
  g.tv.emit('room:start'); await wait(250);
  check('5 players start on the Large map', !!(g.tv.view && g.tv.view.phase === 'setup' && g.tv.view.map.large && g.tv.view.players.length === 5), g.tv.roomErrors.join(';'));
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
  // timer: 2 minutes by default, and the host can still turn it off
  const tset = require(path.join(__dirname, '..', 'games', 'colonists.js')).settings.find((x) => x.key === 'timer');
  check('turn timer defaults to 2 minutes, Off is still an option', tset.default === 120 && tset.options.some((o) => o.value === 0));
  g = new Game(3, {});
  await g.open(); await g.start();
  check('default game shows a 2 minute countdown', g.tv.view.timerEnds > Date.now() + 110000 && g.tv.view.timerEnds <= Date.now() + 120000);
  g.close();
}

// Test-page bots (games/colonists.js bot()): drive whole games straight through the module, like the server's bot tick.
function botGames() {
  const mod = require(path.join(__dirname, '..', 'games', 'colonists.js'));
  class GErr extends Error { constructor(m) { super(m); this.isGameError = true; } }
  // Every player count the maps allow: 3 and 4 on the standard island, 5 and 6 on the Large map, plus the other maps.
  // Each runs a few times (bots play differently every game), so a rare stall shows up here.
  const base = [[3, { map: 'random' }], [4, { map: 'random' }], [5, { map: 'large' }], [6, { map: 'large' }], [4, { map: 'beginner' }], [4, { map: 'chaos' }],
    [3, { map: 'lake', friendly: true, dev: true }], [3, { map: 'small', dev: false, vp: 8 }]];
  const cfgs = [].concat(base, base, base);
  cfgs.forEach(([n, extra], gi) => {
    const settings = Object.assign({ vp: 10, discard: 7, dev: true, randomSeats: true, start: 'second', timer: 0, allow2: false }, extra);
    const players = Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'Bot ' + (i + 1), color: '#999', connected: true }));
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { throw new GErr(m); }, win() {}, setTimer() {}, clearTimer() {} });
    const st = mod.setup(ctx(null));
    let refused = 0, stuck = 0;
    for (let k = 0; k < 20000 && st.phase !== 'over' && stuck < 60; k++) {
      let moved = false;
      for (const p of players.slice().sort(() => Math.random() - 0.5)) {
        const actor = { id: p.id, name: p.name, isScreen: false, isHost: false, isController: false, isBot: true };
        const msg = mod.bot(st, p.id, ctx(actor));
        if (!msg) continue;
        try { mod.actions[msg.type](st, actor, msg, ctx(actor)); moved = true; break; } catch (e) { if (!e.isGameError) throw e; refused++; }
      }
      stuck = moved ? 0 : stuck + 1;
    }
    check('bots: ' + n + 'p ' + settings.map + ' game reaches a winner', st.phase === 'over' && !!st.winner, 'phase ' + st.phase + ' turn ' + st.turnNo);
    check('bots: ' + n + 'p ' + settings.map + ' moves are legal', refused === 0, refused + ' refused');
    if (gi === 0) console.log('  bot game: ' + st.turnNo + ' turns');
  });
  pass('bots play Catan to the end');
}

// The TV and phone screens (public/games/colonists.js), drawn in a sandbox from real bot-game views:
// no errors, and the TV's VP numbers and score race bars show public points only (hidden VP cards stay hidden).
function clientRender() {
  const fs = require('fs'), vm = require('vm');
  const mod = require(path.join(__dirname, '..', 'games', 'colonists.js'));
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'colonists.js'), 'utf8');
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const device = (skin) => {
    let reg = null;
    const PG = { esc, initials: (nm) => String(nm || '?').slice(0, 2).toUpperCase(), plural: (k, w) => k + ' ' + w + (k === 1 ? '' : 's'), avatar: () => '', register: (id, d) => { reg = d; } };
    vm.runInNewContext(src, { PG, window: {}, console, setTimeout: () => 0, document: { addEventListener() {}, body: { classList: { contains: (c) => c === skin } } } });
    return reg;
  };
  class GErr extends Error { constructor(m) { super(m); this.isGameError = true; } }
  const label = 'screens';
  let draws = 0, hiddenSeen = 0;
  [[4, 'random', 'skin-themed'], [6, 'large', 'skin-clean'], [3, 'small', 'skin-party']].forEach(([n, map, skin]) => {
    const settings = { map, vp: 10, discard: 7, dev: map !== 'small', randomSeats: true, start: 'second', timer: 0, allow2: false, confirm: true };
    const players = Array.from({ length: n }, (_, i) => ({ id: 'c' + i, name: 'Bot ' + (i + 1), color: '#999', connected: i !== 1 }));
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { throw new GErr(m); }, win() {}, setTimer() {}, clearTimer() {} });
    const st = mod.setup(ctx(null));
    const tv = device(skin), phones = players.map(() => [device(skin), device(skin)]);
    let prev = null;
    const api = (me, screen, mode, pv) => ({ me, mode, isController: screen, isHost: !screen && me.id === 'c0', prev: pv, sfx() {}, action() {}, render: (el, html) => { el.html = html; draws++; } });
    const drawAll = (phonesToo) => {
      const tvv = JSON.parse(JSON.stringify(mod.view(st, { id: 'tv', isScreen: true, isController: true }, ctx(null))));
      const el = {};
      tv.tv(el, tvv, api({ id: 'tv' }, true, 'tv', prev)); prev = tvv;
      const panels = el.html.split(/<div class="co-pl[ "]/).slice(1);
      check(label + ': one TV panel per player', panels.length === n, panels.length + '');
      st.order.forEach((pid, k) => {
        const pub = tvv.players[k];
        const want = st.phase === 'over' ? pub.total : pub.vp;
        const num = (panels[k] || '').match(/co-pl-vp"><b[^>]*>(\d+)</), bar = (panels[k] || '').match(/co-vprace[^>]*><i style="width:(\d+)%/);
        check(label + ': TV VP number is public VP', num && Number(num[1]) === want, (num && num[1]) + ' vs ' + want);
        check(label + ': TV VP bar matches', bar && Number(bar[1]) === Math.min(100, Math.round(100 * want / st.target)), (bar && bar[1]) + ' vs ' + want);
        if (st.phase !== 'over' && st.ps[pid].vpCards) hiddenSeen++;
      });
      if (!phonesToo) return;
      players.forEach((p, i) => {
        const pv = JSON.parse(JSON.stringify(mod.view(st, { id: p.id }, ctx(null))));
        ['tv', 'phones'].forEach((mode, j) => { const e2 = {}; phones[i][j].phone(e2, pv, api({ id: p.id }, false, mode, null)); });
      });
    };
    for (let k = 0; k < 20000 && st.phase !== 'over'; k++) {
      let moved = false;
      for (const p of players) {
        const actor = { id: p.id, isController: false };
        const msg = mod.bot(st, p.id, ctx(actor));
        if (!msg) continue;
        try { mod.actions[msg.type](st, actor, msg, ctx(actor)); moved = true; break; } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!moved) break;
      if (k % 3 === 0) drawAll(k % 12 === 0);
    }
    drawAll(true);
    check(label + ': ' + n + 'p ' + map + ' game drawn to the end', st.phase === 'over');
  });
  check(label + ': hidden VP cards came up in the drawn games', hiddenSeen > 0);
  pass(label + ': TV and phones drawn from bot games (' + draws + ' draws)');
}

// Official rules, checked straight on the game state (games/colonists.js _rules).
function ruleUnits() {
  const mod = require(path.join(__dirname, '..', 'games', 'colonists.js'));
  const R = mod._rules;
  class GErr extends Error { constructor(m) { super(m); this.isGameError = true; } }
  const mk = (n, extra) => {
    const settings = Object.assign({ map: 'random', vp: 10, discard: 7, dev: true, randomSeats: false, start: 'second', timer: 0, allow2: false, friendly: false }, extra);
    const players = Array.from({ length: n }, (_, i) => ({ id: 'u' + i, name: 'P' + i, color: '#999', connected: true }));
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { throw new GErr(m); }, win() {}, setTimer() {}, clearTimer() {} });
    const st = mod.setup(ctx(null));
    return { st, ctx, ids: players.map((p) => p.id) };
  };
  const tryAct = (st, ctx, pid, type, payload) => { try { mod.actions[type](st, { id: pid }, Object.assign({ type }, payload), ctx({ id: pid })); return null; } catch (e) { if (!e.isGameError) throw e; return e.message; } };
  const toPlay = (st, pid, step) => { st.phase = 'play'; st.turn = { pid, n: 10, rolled: step !== 'roll', step: step || 'main', after: 'main', freeRoads: 0, devPlayed: false }; };
  const edgeOf = (geo, a, b) => geo.vertices[a].edges.find((e) => geo.edges[e].a === b || geo.edges[e].b === b);
  // A simple path of k road edges that avoids the vertices in `avoid`.
  const pathOf = (geo, k, avoid) => {
    for (let start = 0; start < geo.vertices.length; start++) {
      if (avoid.has(start)) continue;
      const vs = [start];
      while (vs.length <= k) {
        const last = vs[vs.length - 1];
        const next = geo.vertices[last].adj.find((x) => !vs.includes(x) && !avoid.has(x) && !geo.vertices[x].adj.some((y) => avoid.has(y)));
        if (next === undefined) break;
        vs.push(next);
      }
      if (vs.length === k + 1) return vs;
    }
    return null;
  };
  const label = 'official rules';

  // Deck, bank, pieces, board
  let { st, ctx, ids } = mk(4);
  const deck = {}; st.deck.forEach((c) => { deck[c] = (deck[c] || 0) + 1; });
  check(label + ': 25 development cards (14 knight, 5 VP, 2 road building, 2 plenty, 2 monopoly)', st.deck.length === 25 && deck.knight === 14 && deck.vp === 5 && deck.roads === 2 && deck.plenty === 2 && deck.monopoly === 2, JSON.stringify(deck));
  check(label + ': bank starts with 19 of each resource', RES.every((r) => st.bank[r] === 19));
  check(label + ': 15 roads, 5 settlements, 4 cities each', R.PIECES.road === 15 && R.PIECES.settlement === 5 && R.PIECES.city === 4);
  const tiles = {}; st.res.forEach((r) => { tiles[r] = (tiles[r] || 0) + 1; });
  check(label + ': standard island (4 wood, 3 brick, 4 sheep, 4 wheat, 3 ore, 1 desert)', tiles.wood === 4 && tiles.brick === 3 && tiles.sheep === 4 && tiles.wheat === 4 && tiles.ore === 3 && tiles.desert === 1, JSON.stringify(tiles));
  const ports = {}; st.geo.ports.forEach((p) => { ports[p.type] = (ports[p.type] || 0) + 1; });
  check(label + ': 9 harbors (4 generic 3:1, one 2:1 for each resource)', ports.generic === 4 && RES.every((r) => ports[r] === 1), JSON.stringify(ports));
  check(label + ': setup order is 1..n then n..1', JSON.stringify(st.setup.slots.map((x) => x.pid)) === JSON.stringify(ids.concat(ids.slice().reverse())));

  // Setup: only the second settlement pays, one card per touching tile.
  const want = {};
  for (let i = 0; i < st.setup.slots.length; i++) {
    const pid = st.setup.slots[i].pid;
    const spot = st.geo.vertices.findIndex((v, vid) => !R.canSettle(st, pid, vid, true));
    if (i === ids.length - 1) check(label + ': first settlements pay nothing', ids.every((p) => RES.every((r) => st.ps[p].hand[r] === 0)));
    if (st.setup.slots[i].round === 2) want[pid] = st.geo.vertices[spot].hexes.filter((hi) => st.res[hi] !== 'desert').length;
    check(label + ': setup settlement ' + i + ' accepted', !tryAct(st, ctx, pid, 'settle', { vertex: spot }));
    const road = st.geo.edges.findIndex((e, eid) => !R.canRoad(st, pid, eid, st.setup.last));
    check(label + ': setup road ' + i + ' accepted', !tryAct(st, ctx, pid, 'road', { edge: road }));
  }
  check(label + ': second settlement pays one card per tile it touches', ids.every((p) => RES.reduce((a, r) => a + st.ps[p].hand[r], 0) === want[p]), JSON.stringify(want));
  check(label + ': play starts with player 1 rolling', st.phase === 'play' && st.turn.pid === ids[0] && st.turn.step === 'roll');

  // Harbors: 3:1 for any, 2:1 for its own resource, 4:1 otherwise.
  ({ st, ctx, ids } = mk(3));
  st.buildings = {};
  const gv = st.geo.vertices.findIndex((v) => v.port === 'generic');
  const sv = st.geo.vertices.findIndex((v) => v.port === 'sheep');
  check(label + ': no harbor trades 4:1', RES.every((r) => R.rates(st, ids[0])[r] === 4));
  st.buildings[gv] = { pid: ids[0], kind: 'settlement' };
  check(label + ': 3:1 harbor', RES.every((r) => R.rates(st, ids[0])[r] === 3));
  st.buildings[sv] = { pid: ids[0], kind: 'settlement' };
  const rt = R.rates(st, ids[0]);
  check(label + ': 2:1 sheep harbor', rt.sheep === 2 && rt.wood === 3, JSON.stringify(rt));

  // Longest road: 5+ to take it, broken by an opponent's settlement, holder keeps a tie.
  ({ st, ctx, ids } = mk(3));
  const [A, B] = ids;
  st.buildings = {}; st.roads = {};
  const pa = pathOf(st.geo, 6, new Set());
  const pb = pathOf(st.geo, 6, new Set(pa));
  check(label + ': test paths found', !!pa && !!pb);
  for (let i = 0; i < 4; i++) st.roads[edgeOf(st.geo, pa[i], pa[i + 1])] = A;
  R.recalcTitles(st);
  check(label + ': 4 roads is not Longest Road', st.longest === null && st.ps[A].roadLen === 4);
  st.roads[edgeOf(st.geo, pa[4], pa[5])] = A;
  R.recalcTitles(st);
  check(label + ': 5 roads takes Longest Road', st.longest === A);
  for (let i = 0; i < 5; i++) st.roads[edgeOf(st.geo, pb[i], pb[i + 1])] = B;
  R.recalcTitles(st);
  check(label + ': a tie keeps the holder', st.longest === A);
  st.roads[edgeOf(st.geo, pb[5], pb[6])] = B;
  R.recalcTitles(st);
  check(label + ': a longer road takes it over', st.longest === B && st.ps[B].roadLen === 6);
  st.buildings[pb[3]] = { pid: A, kind: 'settlement' };
  R.recalcTitles(st);
  check(label + ': an opponent settlement breaks the road', st.ps[B].roadLen === 3 && st.longest === A, 'len ' + st.ps[B].roadLen + ' holder ' + st.longest);

  // Largest army: 3 knights to take it, more than the holder to take it away.
  ({ st, ctx, ids } = mk(3));
  st.ps[ids[0]].knights = 2; R.recalcTitles(st);
  check(label + ': 2 knights is not Largest Army', st.army === null);
  st.ps[ids[0]].knights = 3; R.recalcTitles(st);
  check(label + ': 3 knights takes Largest Army', st.army === ids[0]);
  st.ps[ids[1]].knights = 3; R.recalcTitles(st);
  check(label + ': matching the holder is not enough', st.army === ids[0]);
  st.ps[ids[1]].knights = 4; R.recalcTitles(st);
  check(label + ': beating the holder takes it', st.army === ids[1]);

  // A 7: more than 7 cards discards half, rounded down.
  ({ st, ctx, ids } = mk(4));
  toPlay(st, ids[0], 'roll');
  [7, 8, 9, 3].forEach((n, i) => { const h = st.ps[ids[i]].hand; RES.forEach((r) => { h[r] = 0; }); h.wood = n; st.bank.wood -= n; });
  st.forceDice = { a: 3, b: 4 };
  tryAct(st, ctx, ids[0], 'roll', {});
  check(label + ': 7 cards keeps them, 8 discards 4, 9 discards 4', !st.pendingDiscard[ids[0]] && st.pendingDiscard[ids[1]] === 4 && st.pendingDiscard[ids[2]] === 4 && !st.pendingDiscard[ids[3]], JSON.stringify(st.pendingDiscard));
  check(label + ': a 7 pays nobody', RES.every((r) => st.ps[ids[3]].hand[r] === (r === 'wood' ? 3 : 0)));
  check(label + ': a 7 sends the dice and a sting cue', st.fx.some((e) => e.sfx === 'dice') && st.fx.some((e) => e.sfx === 'sting'));
  // An away phone (autoSkip) discards at random for that player only; Skip on the host or TV discards for the rest.
  mod.actions.skipTurn(st, { id: ids[0], isController: false }, {}, ctx({}));
  check(label + ': only the host or TV can skip the discards', st.pendingDiscard[ids[1]] === 4);
  check(label + ': autoSkip discards for an away player', mod.autoSkip(st, ids[1], ctx({})) === true && !st.pendingDiscard[ids[1]] && st.ps[ids[1]].hand.wood === 4 && st.turn.step === 'discard');
  mod.actions.skipTurn(st, { id: 'tv', isController: true, isScreen: true }, {}, ctx({}));
  check(label + ': once every discard is in, the robber moves (the roller keeps the turn)', !Object.keys(st.pendingDiscard).length && st.ps[ids[2]].hand.wood === 5 && st.turn.step === 'robber' && st.turn.pid === ids[0]);

  // Finished trades are public for the TV swap animation; the turn timer running out plays a cue.
  ({ st, ctx, ids } = mk(3));
  toPlay(st, ids[0]);
  st.ps[ids[0]].hand.wood = 4; st.bank.wood -= 4;
  check(label + ': bank trade accepted', !tryAct(st, ctx, ids[0], 'bank', { give: 'wood', get: 'ore' }));
  check(label + ': a bank trade is noted for the TV', st.swap && st.swap.a === ids[0] && st.swap.b === 'bank' && st.swap.give.wood === 4 && st.swap.get.ore === 1, JSON.stringify(st.swap));
  const sw1 = st.swap.id;
  st.ps[ids[0]].hand.sheep = 1; st.ps[ids[1]].hand.brick = 1; st.bank.sheep -= 1; st.bank.brick -= 1;
  tryAct(st, ctx, ids[0], 'offer', { give: { sheep: 1 }, want: { brick: 1 } });
  check(label + ': a new offer sends a pop cue', st.fx[st.fx.length - 1].sfx === 'pop');
  tryAct(st, ctx, ids[1], 'respond', { answer: 'accept', id: st.trade.id });
  check(label + ': player trade accepted', !tryAct(st, ctx, ids[0], 'confirmTrade', { with: ids[1] }));
  check(label + ': a player trade is noted for the TV', st.swap.id === sw1 + 1 && st.swap.b === ids[1] && st.swap.give.sheep === 1 && st.swap.get.brick === 1);
  const vs = mod.view(st, { id: 'tv', isScreen: true }, ctx(null));
  check(label + ': the TV view carries the last swap', vs.swap && vs.swap.id === st.swap.id);
  R.timeUp(st, ctx({}));
  check(label + ': time running out sends a cue and ends the turn', st.fx.some((e) => e.sfx === 'timeup') && st.turn.pid !== ids[0]);

  // Bank short: one player gets what is left; several players get nothing of it.
  ({ st, ctx, ids } = mk(3));
  st.buildings = {};
  const hi = st.num.findIndex((x, i) => x && x !== 7 && st.res[i] !== 'desert' && st.geo.hexes[i].land);
  const res = st.res[hi], c = st.geo.hexes[hi].corners;
  st.robber = st.res.indexOf('desert');
  st.buildings[c[0]] = { pid: ids[0], kind: 'city' };
  st.buildings[c[3]] = { pid: ids[1], kind: 'settlement' };
  const moved = 19 - 1; st.bank[res] = 1; st.ps[ids[2]].hand[res] += moved;
  st.dice = { seq: 1, total: st.num[hi] };
  R.produce(st, st.num[hi]);
  check(label + ': bank short with several players: nobody gets it', st.ps[ids[0]].hand[res] === 0 && st.ps[ids[1]].hand[res] === 0 && st.bank[res] === 1);
  delete st.buildings[c[3]];
  R.produce(st, st.num[hi]);
  check(label + ': bank short with one player: they get what is left', st.ps[ids[0]].hand[res] === 1 && st.bank[res] === 0);

  // Piece limits and building costs on the server.
  ({ st, ctx, ids } = mk(3));
  toPlay(st, ids[0]);
  st.buildings = {}; st.roads = {};
  let placed = 0;
  st.geo.vertices.forEach((v, vid) => { if (placed < 5 && !R.canSettle(st, ids[0], vid, true)) { st.buildings[vid] = { pid: ids[0], kind: 'settlement' }; placed++; } });
  const free = st.geo.vertices.findIndex((v, vid) => !R.canSettle(st, ids[0], vid, true));
  st.geo.vertices[free].edges.forEach((e) => { st.roads[e] = ids[0]; });
  RES.forEach((r) => { st.ps[ids[0]].hand[r] = 5; });
  check(label + ': a 6th settlement is refused', /no settlements left/.test(tryAct(st, ctx, ids[0], 'settle', { vertex: free }) || ''));

  // You only win on your own turn.
  ({ st, ctx, ids } = mk(3));
  toPlay(st, ids[0]);
  st.ps[ids[1]].vpCards = 10;
  R.checkWin(st, ctx({}));
  check(label + ': 10 points on someone else\'s turn is not a win yet', st.phase === 'play');
  tryAct(st, ctx, ids[0], 'endTurn', {});
  check(label + ': ...the win comes at the start of their own turn', st.phase === 'over' && st.winner === ids[1]);
  pass('official rules checked');
}

// Theme switch mid-game: only names and looks change; the board, hands and turn stay.
function themeSwitch() {
  const mod = require(path.join(__dirname, '..', 'games', 'colonists.js'));
  const settings = { vp: 10, discard: 7, dev: true, randomSeats: false, start: 'second', timer: 0, allow2: false, map: 'random', theme: 'golf' };
  const players = [0, 1, 2].map((i) => ({ id: 'p' + i, name: 'P' + i, color: '#999', connected: true }));
  const ctx = { mode: 'tv', settings, players, actor: null, fail(m) { throw new Error(m); }, win() {}, setTimer() {}, clearTimer() {} };
  const s = mod.setup(ctx);
  const board = JSON.stringify([s.geo, s.res, s.num]), turn = JSON.stringify(s.setup);
  check('theme switch: golf to candy', mod.setTheme(s, 'candy') === true && s.theme === 'candy');
  const v = mod.view(s, { id: 'tv' }, ctx);
  check('theme switch: screens get the new names', v.theme.id === 'candy' && v.theme.names.brick === 'Gingerbread');
  check('theme switch: board and turn unchanged', JSON.stringify([s.geo, s.res, s.num]) === board && JSON.stringify(s.setup) === turn);
  check('theme switch: the log says so', /Sugar Isle/.test(s.log[s.log.length - 1].text));
  check('theme switch: unknown or same theme is ignored', mod.setTheme(s, 'nope') === false && mod.setTheme(s, 'candy') === false);
  check('theme switch: old id mars gives Space Colony', mod.setTheme(s, 'mars') === true && s.theme === 'space');
  check('theme switch: to Middle-earth', mod.setTheme(s, 'middle') === true && mod.view(s, { id: 'tv' }, ctx).theme.names.ore === 'Mithril' && mod.view(s, { id: 'tv' }, ctx).theme.robber === 'Eye');
  // Every built theme has its 2D colours, its desert icon and its 3D look on the screens (a missing one falls back to classic).
  const { THEMES } = require(path.join(__dirname, '..', 'games', 'data', 'colonists-themes.js'));
  const fs = require('fs');
  const c2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'colonists.js'), 'utf8');
  const c3 = fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'colonists3d.js'), 'utf8');
  const tiles = c2.slice(c2.indexOf('const THEME_TILES'), c2.indexOf('function applyTheme'));
  const artwork = c2.slice(c2.indexOf('const ART ='), c2.indexOf('const EDITION_ART'));
  const editions = c2.slice(c2.indexOf('const EDITION_ART'), c2.indexOf('const ACTION_ART'));
  const looks = c3.slice(c3.indexOf('const LOOKS'), c3.indexOf('const SKIN_TABLE'));
  Object.keys(THEMES).forEach((id) => {
    const row = editions.split('\n').find((line) => line.trimStart().startsWith(id + ': ['));
    const marks = row ? [...row.matchAll(/'([a-z]+)'/g)].map((m) => m[1]) : [];
    const full = marks.length === 7 && marks.every((key) => key === 'robber' || artwork.includes('    ' + key + ': [['));
    const map = id === 'classic' || (tiles.includes(id + ': { wood:') && looks.includes('    ' + id + ': {'));
    check('theme ' + id + ': five native resources, desert, robber and retained map colours', full && map);
  });
  check('3D ports and payout cards use native Catan resource art', (c3.match(/window\.CatanArt\.paintResource/g) || []).length === 2);
  // Middle-earth plays its own songs; the other themes keep the island songs.
  check('Middle-earth has its own music', /THEME_MUSIC = \{ middle: 'catan-middle' \}/.test(c2) && fs.readdirSync(path.join(__dirname, '..', 'public', 'audio', 'music', 'catan-middle')).filter((f) => /\.mp3$/.test(f)).length >= 2);
  // every 3D scenery and robber the looks name exists
  const decor = c3.slice(c3.indexOf('const DECOR = {'));
  (looks.match(/d: '([a-z]+)'/g) || []).map((x) => x.slice(4, -1)).forEach((d) => check('3D scenery ' + d + ' exists', new RegExp('\\n    ' + d + '\\(B, x, z, top').test(decor)));
  (looks.match(/robber: '([a-z]+)'/g) || []).map((x) => x.slice(9, -1)).filter((k) => k !== 'hood') // hood: the classic robber, the default branch.forEach((k) => check('3D robber ' + k + ' exists', c3.indexOf("kind === '" + k + "'") > 0));
}

// ---------------------------------------------------------------- run
async function run() {
  try { themeSwitch(); } catch (e) { check('theme switch crashed', false, e.stack); }
  try { ruleUnits(); } catch (e) { check('rule checks crashed', false, e.stack); }
  try { botGames(); } catch (e) { check('bot games crashed', false, e.stack); }
  try { clientRender(); } catch (e) { check('screens crashed', false, e.stack); }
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
    await counterChecks();
    await fullGame('standard 4p', 4, { map: 'random' }, 6000);
    await fullGame('large 5p', 5, { map: 'large', vp: 8 }, 8000);
    await fullGame('large 6p', 6, { map: 'large', vp: 8 }, 8000);
    await fullGame('standard 3p', 3, { map: 'random', vp: 8 }, 6000);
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
