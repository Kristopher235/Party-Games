// Cribbage: 2 to 4 players (4 = partners by default). Hands stay private on
// phones; the TV shows the pegging board, the play to 31 and the count.
//
// Flow per hand: deal -> discard to the crib -> cut (his heels) -> pegging
// (the play to 31, go, last card) -> the show (each hand counted in turn,
// dealer last, then the crib) -> next dealer. The game ends the moment a side
// pegs out (121 or 61), even in the middle of pegging or counting.
//
// Seats (s.seats) are players in play order; sides (s.sides) score. With 2-3
// players and with "every player for themselves" each player is a side; with
// partners, seats 0+2 and 1+3 share a side and sit opposite each other.
const { shuffle } = require('./_util');
const C = require('./_cards');

const AWAY_MS = 30000;      // a dropped phone gets this long before the game plays for them
const AWAY_TICK = 5000;
const CUTDEAL_MS = 4500;    // "cut for first deal" screen
const CUT_SHOW_MS = 1600;   // pause on a fresh starter card before pegging starts
const PEG_END_MS = 2600;    // pause on the last card before the show
const HAND_END_MS = 2500;   // pause on the crib before the next deal
const SPEEDS = { slow: 1.5, normal: 1, fast: 0.6 };

const meta = {
  id: 'cribbage',
  name: 'Cribbage',
  emoji: '🃏',
  category: 'cards',
  tagline: 'Fifteen two, fifteen four, and the rest of the count is automatic.',
  desc: 'The classic pegging card game. Hands on phones, the board and every count on the TV.',
  min: 2,
  max: 4,
  color: '#b5763f',
  howTo: [
    'Everyone gets 6 cards (5 with 3 or 4 players). Send 1 or 2 to the dealer\'s crib.',
    'The cut flips the starter. A Jack there gives the dealer 2 (his heels).',
    'Take turns laying cards without going over 31. Score for 15, 31, pairs and runs. Can\'t play? That\'s a Go.',
    'Then every hand is counted with the starter: fifteens, pairs, runs, flush and nobs. The dealer also counts the crib.',
    'First to 121 wins. Win by 31 or more and it\'s a skunk.'
  ]
};

const CRIB_TABLES = [
  { value: 'maple-felt', label: 'Maple & Felt' },
  { value: 'maple-club', label: 'Maple Club' },
  { value: 'midnight-rail', label: 'Midnight Rail' },
  ...C.TABLE_SETTING.options
];
const cribTableOf = (value) => CRIB_TABLES.some((o) => o.value === value) ? value : 'maple-felt';

const settings = [
  { key: 'target', label: 'Game to', type: 'select', options: [{ value: '121', label: '121 (full game)' }, { value: '61', label: '61 (short game)' }], default: '121' },
  { key: 'partners', label: 'With 4 players', type: 'select', options: [
    { value: 'random', label: 'Partners, picked at random' },
    { value: 'order', label: 'Partners: 1st + 3rd vs 2nd + 4th to join' },
    { value: 'solo', label: 'Everyone for themselves' }
  ], default: 'random', help: 'Partners sit opposite each other and share a score.' },
  { key: 'speed', label: 'Counting speed', type: 'select', options: [{ value: 'slow', label: 'Slow (learning)' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }], default: 'normal', help: 'How long the TV shows each counted hand before moving on.' },
  { key: 'hints', label: 'Pegging hints on phones', type: 'toggle', default: true, help: 'Show what each card would score before you lay it.' },
  { ...C.TABLE_SETTING, options: CRIB_TABLES, default: cribTableOf(), help: 'Table, wood track and cards for Themed play.' }
];

// ---------------------------------------------------------------- scoring
// Count one hand (4 cards) with the starter. Returns { total, items } where
// each item is { kind, label, cards, pts } in the order a player says them.
function scoreHand(hand, starter, isCrib) {
  const all = starter ? hand.concat([starter]) : hand.slice();
  const items = [];
  // Fifteens: every combination of 2..5 cards adding to 15.
  for (let k = 2; k <= all.length; k++) {
    C.combos(all, k).forEach((set) => {
      if (set.reduce((a, c) => a + C.pips(c), 0) === 15) items.push({ kind: 'fifteen', label: 'Fifteen', cards: C.sortHand(set), pts: 2 });
    });
  }
  // Pairs, grouped by rank: a pair 2, three of a kind 6, four of a kind 12.
  const byRank = {};
  all.forEach((c) => { (byRank[c[0]] = byRank[c[0]] || []).push(c); });
  Object.keys(byRank).sort((a, b) => C.RANKS.indexOf(a) - C.RANKS.indexOf(b)).forEach((r) => {
    const n = byRank[r].length;
    if (n >= 2) items.push({ kind: 'pair', label: n === 2 ? 'Pair' : n === 3 ? 'Three of a kind' : 'Four of a kind', cards: byRank[r], pts: n * (n - 1) });
  });
  // Runs: the longest runs only, each combination counted (double runs etc).
  const orders = [...new Set(all.map(C.order))].sort((a, b) => a - b);
  let best = [];
  let cur = [];
  orders.forEach((o) => {
    if (cur.length && o === cur[cur.length - 1] + 1) cur.push(o);
    else cur = [o];
    if (cur.length >= 3 && cur.length >= best.length) best = cur.slice();
  });
  if (best.length >= 3) {
    // Every way to pick one card of each rank in the run.
    let sets = [[]];
    best.forEach((o) => {
      const cards = all.filter((c) => C.order(c) === o);
      const next = [];
      sets.forEach((s) => cards.forEach((c) => next.push(s.concat([c]))));
      sets = next;
    });
    sets.forEach((set) => items.push({ kind: 'run', label: 'Run of ' + best.length, cards: set, pts: best.length }));
  }
  // Flush: 4 in the hand (5 with the starter). The crib needs all 5.
  const suit = hand[0] && hand[0][1];
  if (hand.length === 4 && hand.every((c) => c[1] === suit)) {
    const withStarter = starter && starter[1] === suit;
    if (withStarter) items.push({ kind: 'flush', label: 'Five-card flush', cards: all.slice(), pts: 5 });
    else if (!isCrib) items.push({ kind: 'flush', label: 'Flush', cards: hand.slice(), pts: 4 });
  }
  // Nobs: the Jack of the starter's suit in the hand.
  if (starter) {
    const nob = hand.find((c) => c[0] === 'J' && c[1] === starter[1]);
    if (nob) items.push({ kind: 'nobs', label: 'Nobs (right Jack)', cards: [nob], pts: 1 });
  }
  return { total: items.reduce((a, it) => a + it.pts, 0), items };
}

// Points for laying `card` on the current pegging sequence (cards since the
// last reset). Returns { count, pts, items: [{label, pts}] }.
function pegScore(seq, card) {
  const cards = seq.concat([card]);
  const count = cards.reduce((a, c) => a + C.pips(c), 0);
  const items = [];
  if (count === 15) items.push({ label: 'Fifteen', pts: 2 });
  if (count === 31) items.push({ label: 'Thirty-one', pts: 2 });
  let same = 1;
  for (let i = cards.length - 2; i >= 0 && cards[i][0] === card[0]; i--) same++;
  if (same >= 2) items.push({ label: same === 2 ? 'Pair' : same === 3 ? 'Three of a kind' : 'Four of a kind', pts: same * (same - 1) });
  for (let L = cards.length; L >= 3; L--) {
    const tail = cards.slice(-L).map(C.order);
    const uniq = new Set(tail);
    if (uniq.size === L && Math.max(...tail) - Math.min(...tail) === L - 1) { items.push({ label: 'Run of ' + L, pts: L }); break; }
  }
  return { count, pts: items.reduce((a, it) => a + it.pts, 0), items };
}

// ---------------------------------------------------------------- helpers
const seatCount = (s) => s.seats.length;
const nameOf = (s, pid) => (s.names[pid] ? s.names[pid].name : 'Someone');
const sideOf = (s, pid) => s.sides[s.sideOf[pid]];
const slow = (s, ctx) => (ctx.players.length && ctx.players.every((p) => p.bot) ? 0.12 : (SPEEDS[s.speed] || 1));
const nextSeat = (s, pid, k = 1) => s.seats[(s.seats.indexOf(pid) + k + s.seats.length) % s.seats.length];
function log(s, text, kind) {
  s.log.push({ n: ++s.seqId, text, kind: kind || 'info' });
  if (s.log.length > 40) s.log.shift();
}
// A big callout on the TV (Fifteen for 2, Go, His heels...).
function callout(s, pid, text, pts) {
  s.events.push({ n: ++s.seqId, pid, side: pid != null && s.sideOf[pid] != null ? s.sideOf[pid] : null, text, pts: pts || 0 });
  if (s.events.length > 8) s.events.shift();
}

// Move the side's pegs. Returns true when this ended the game.
function peg(s, ctx, pid, pts, why, statKey, sideIdx) {
  if (s.phase === 'over' || pts <= 0) return s.phase === 'over';
  const si = sideIdx != null ? sideIdx : s.sideOf[pid];
  const side = s.sides[si];
  side.prev = side.score;
  side.score = Math.min(s.target, side.score + pts);
  side.moves = (side.moves || 0) + 1;
  if (s.phase === 'peg' && statKey === 'peg') {
    // A public score receipt belongs to the exact side/peg movement that earned it.
    // Snapshot the running count before a 31 or Go resets the sequence.
    s.peg.scoring = { side: si, move: side.moves, count: s.peg.count, pts, why, from: side.prev, to: side.score };
  }
  if (pid && s.stats[pid] && statKey) s.stats[pid][statKey] += pts;
  if (side.score >= s.target) { finish(s, ctx, si, why); return true; }
  return false;
}

function finish(s, ctx, si, why) {
  s.phase = 'over';
  ['away', 'next'].forEach((k) => ctx.clearTimer && ctx.clearTimer(k));
  const winner = s.sides[si];
  const others = s.sides.filter((x, i) => i !== si);
  const runnerUp = Math.max(...others.map((x) => x.score));
  s.result = {
    side: si,
    how: why || '',
    skunk: runnerUp < s.target - 30,
    doubleSkunk: runnerUp < s.target - 60
  };
  log(s, winner.name + ' pegged out' + (why ? ' (' + why + ')' : '') + '!', 'win');
  ctx.win(winner.pids.filter((pid) => ctx.players.some((p) => p.id === pid)));
}

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const set = ctx.settings || {};
  // Up to 4 seats; anyone beyond that (a 5th person in the room) watches.
  let pids = ctx.players.filter((p) => p.connected !== false).map((p) => p.id).slice(0, 4);
  if (pids.length < 2) pids = ctx.players.map((p) => p.id).slice(0, 4);
  const names = {};
  ctx.players.forEach((p) => { names[p.id] = { name: p.name, color: p.color, emoji: p.emoji }; });
  const partners = pids.length === 4 && set.partners !== 'solo';
  if (partners && set.partners !== 'order') pids = shuffle(pids);
  const s = {
    phase: 'cutdeal',
    target: Number(set.target) === 61 ? 61 : 121,
    speed: SPEEDS[set.speed] ? set.speed : 'normal',
    hints: set.hints !== false,
    table: cribTableOf(set.table),
    partners,
    seats: pids,
    names,
    sides: [],
    sideOf: {},
    hand: 0,
    dealer: null,
    dealerPos: 0,
    cribSide: 0,
    hands: {}, kept: {}, played: {}, discarded: {},
    crib: [], deck: [], starter: null, cutter: null,
    peg: null, show: null,
    events: [], log: [], seqId: 0,
    stats: {}, history: [],
    away: null, nextAt: null, result: null, cutDeal: []
  };
  if (partners) {
    [[0, 2], [1, 3]].forEach((pair, i) => {
      const ids = pair.map((k) => pids[k]);
      s.sides.push({ name: ids.map((id) => names[id].name).join(' & '), color: i === 0 ? '#D9534F' : '#3C7DD9', pids: ids, score: 0, prev: 0 });
      ids.forEach((id) => { s.sideOf[id] = i; });
    });
  } else {
    pids.forEach((id, i) => {
      s.sides.push({ name: names[id].name, color: names[id].color || '#ccc', pids: [id], score: 0, prev: 0 });
      s.sideOf[id] = i;
    });
  }
  pids.forEach((id) => { s.stats[id] = { peg: 0, hand: 0, crib: 0, best: null }; });
  cutForDeal(s);
  ctx.setTimer('next', CUTDEAL_MS * slow(s, ctx), (st, c) => { if (st.phase === 'cutdeal') newHand(st, c); });
  s.nextAt = Date.now() + CUTDEAL_MS * slow(s, ctx);
  armAway(ctx);
  return s;
}

// Everyone cuts a card; lowest deals first (Ace low). Ties cut again.
function cutForDeal(s) {
  let tries = 0;
  for (;;) {
    const d = C.shuffledDeck();
    const cuts = s.seats.map((pid, i) => ({ pid, card: d[i] }));
    const low = Math.min(...cuts.map((x) => C.order(x.card)));
    const lows = cuts.filter((x) => C.order(x.card) === low);
    if (lows.length === 1 || ++tries > 20) {
      s.cutDeal = cuts;
      s.dealer = lows[0].pid;
      s.dealerPos = s.seats.indexOf(s.dealer);
      log(s, nameOf(s, s.dealer) + ' cut the low card (' + C.label(lows[0].card) + ') and deals first.');
      return;
    }
  }
}

function newHand(s, ctx) {
  if (s.phase === 'over') return;
  ctx.clearTimer('next');
  if (s.hand > 0) {
    // Deal passes to the left.
    const pos = s.seats.indexOf(s.dealer);
    s.dealerPos = pos >= 0 ? (pos + 1) % s.seats.length : s.dealerPos % s.seats.length;
    s.dealer = s.seats[s.dealerPos];
  }
  s.hand++;
  s.cribSide = s.sideOf[s.dealer];
  const n = seatCount(s);
  const each = n === 2 ? 6 : 5;
  s.need = n === 2 ? 2 : 1;
  const order = s.seats.map((_, i) => s.seats[(s.dealerPos + 1 + i) % n]);
  const dealt = C.deal(C.shuffledDeck(), order, each);
  s.hands = {};
  s.seats.forEach((pid) => { s.hands[pid] = C.sortHand(dealt.hands[pid]); });
  s.deck = dealt.rest;
  s.crib = [];
  if (n === 3) s.crib.push(s.deck.shift()); // 3 players: one card off the deck starts the crib
  s.kept = {}; s.played = {}; s.discarded = {};
  s.seats.forEach((pid) => { s.played[pid] = []; });
  s.starter = null;
  s.cutter = s.seats[(s.dealerPos - 1 + n) % n]; // the player to the dealer's right cuts
  s.peg = null; s.show = null; s.nextAt = null;
  s.phase = 'discard';
  log(s, 'Hand ' + s.hand + ': ' + nameOf(s, s.dealer) + ' deals. Send ' + needDiscard(s) + ' to ' + (s.sides[s.cribSide].pids.length > 1 ? nameOf(s, s.dealer) + "'s" : 'the') + ' crib.');
}

// Fixed at the deal, so someone leaving mid-deal doesn't change what the rest send.
const needDiscard = (s) => s.need || (seatCount(s) === 2 ? 2 : 1);

function discard(s, ctx, pid, cards) {
  const hand = s.hands[pid];
  s.hands[pid] = hand.filter((c) => !cards.includes(c));
  s.crib.push(...cards);
  s.discarded[pid] = true;
  if (s.seats.every((p) => s.discarded[p])) {
    // Someone left mid-deal: top the crib up from the deck so it is always 4 cards.
    while (s.crib.length < 4 && s.deck.length) s.crib.push(s.deck.shift());
    s.seats.forEach((p) => { s.kept[p] = s.hands[p].slice(); });
    s.phase = 'cut';
    if (!s.seats.includes(s.cutter)) s.cutter = s.seats[(s.dealerPos - 1 + seatCount(s)) % seatCount(s)];
  }
}

function cutStarter(s, ctx) {
  // The cut is a real cut: a card from somewhere in the middle of what is left.
  const k = 4 + Math.floor(Math.random() * Math.max(1, s.deck.length - 8));
  s.starter = s.deck.splice(k, 1)[0];
  log(s, nameOf(s, s.cutter) + ' cut the ' + C.longName(s.starter) + '.');
  s.peg = { count: 0, seq: [], seqs: [], turn: null, last: null, passed: [], go: null };
  s.phase = 'peg';
  if (s.starter[0] === 'J') {
    callout(s, s.dealer, 'His heels', 2);
    log(s, 'A Jack! ' + nameOf(s, s.dealer) + ' pegs 2 for his heels.', 'score');
    if (peg(s, ctx, s.dealer, 2, 'his heels', 'peg')) return;
  }
  // Brief pause on the starter, then the player left of the dealer leads.
  s.peg.turn = null;
  const lead = () => { s.peg.turn = firstWithCards(s, s.dealer); };
  const ms = CUT_SHOW_MS * slow(s, ctx);
  if (ms < 400) { lead(); return; }
  s.nextAt = Date.now() + ms;
  ctx.setTimer('next', ms, (st) => { if (st.phase === 'peg' && !st.peg.turn) { st.peg.turn = firstWithCards(st, st.dealer); st.nextAt = null; } });
}
// First player after `pid` (round the table) who still holds cards.
function firstWithCards(s, pid) {
  for (let k = 1; k <= seatCount(s); k++) {
    const p = nextSeat(s, pid, k);
    if (s.hands[p] && s.hands[p].length) return p;
  }
  return null;
}

// ---------------------------------------------------------------- pegging
const canPlay = (s, pid) => (s.hands[pid] || []).some((c) => s.peg.count + C.pips(c) <= 31);

function playCard(s, ctx, pid, card) {
  const pg = s.peg;
  const res = pegScore(pg.seq, card);
  s.hands[pid] = s.hands[pid].filter((c) => c !== card);
  s.played[pid].push(card);
  pg.seq.push(card);
  pg.seqBy = (pg.seqBy || []).concat([pid]);
  pg.count = res.count;
  pg.last = pid;
  pg.go = null;
  if (res.pts) {
    const text = res.items.map((it) => it.label).join(' + ');
    callout(s, pid, text, res.pts);
    log(s, nameOf(s, pid) + ' played ' + C.label(card) + ' for ' + res.count + ': ' + text.toLowerCase() + ' for ' + res.pts + '.', 'score');
    if (peg(s, ctx, pid, res.pts, text.toLowerCase(), 'peg')) return;
  } else {
    log(s, nameOf(s, pid) + ' played ' + C.label(card) + ' for ' + res.count + '.');
  }
  if (pg.count === 31) endSequence(s, ctx);
  else advance(s, ctx, pid);
}

// Hand the turn on. Players who can't stay under 31 say Go and sit out until
// the count resets; when nobody can play, the sequence ends.
function advance(s, ctx, fromPid) {
  const pg = s.peg;
  const n = seatCount(s);
  const start = s.seats.indexOf(fromPid);
  for (let k = 1; k <= n; k++) {
    const pid = s.seats[(start + k + n) % n];
    if (!s.hands[pid] || !s.hands[pid].length) continue;
    if (pg.passed.includes(pid)) continue;
    if (canPlay(s, pid)) { pg.turn = pid; return; }
    pg.passed.push(pid);
    pg.go = pid;
    callout(s, pid, 'Go', 0);
    log(s, nameOf(s, pid) + ' says Go.');
  }
  endSequence(s, ctx);
}

function endSequence(s, ctx) {
  const pg = s.peg;
  const left = s.seats.some((pid) => s.hands[pid] && s.hands[pid].length);
  if (pg.count !== 31 && pg.last) {
    const text = left ? 'Go' : 'Last card';
    callout(s, pg.last, text + ' for 1', 1);
    log(s, nameOf(s, pg.last) + ' pegs 1 for ' + (left ? 'the go' : 'last card') + '.', 'score');
    if (peg(s, ctx, pg.last, 1, left ? 'the go' : 'last card', 'peg')) return;
  }
  pg.seqs.push({ cards: pg.seq.slice(), by: (pg.seqBy || []).slice(), count: pg.count });
  pg.seq = []; pg.seqBy = []; pg.count = 0; pg.passed = [];
  if (!left) {
    pg.turn = null;
    pg.done = true;
    const ms = PEG_END_MS * slow(s, ctx);
    s.nextAt = Date.now() + ms;
    ctx.setTimer('next', ms, (st, c) => { if (st.phase === 'peg') startShow(st, c); });
    return;
  }
  pg.turn = firstWithCards(s, pg.last);
}

// ---------------------------------------------------------------- the show
function startShow(s, ctx) {
  ctx.clearTimer('next');
  const n = seatCount(s);
  const steps = [];
  for (let k = 1; k <= n; k++) {
    const pid = s.seats[(s.dealerPos + k) % n];
    if (s.kept[pid]) steps.push({ kind: 'hand', pid });
  }
  steps.push({ kind: 'crib', pid: s.seats.includes(s.dealer) ? s.dealer : null });
  s.phase = 'show';
  s.peg.turn = null;
  s.show = { steps, idx: -1, results: [] };
  showStep(s, ctx);
}

function showStep(s, ctx) {
  if (s.phase !== 'show') return;
  ctx.clearTimer('next');
  const sh = s.show;
  sh.idx++;
  if (sh.idx >= sh.steps.length) {
    s.history.push({ hand: s.hand, dealer: s.dealer, starter: s.starter, results: sh.results.map((r) => ({ kind: r.kind, pid: r.pid, total: r.total })) });
    newHand(s, ctx);
    return;
  }
  const st = sh.steps[sh.idx];
  const cards = st.kind === 'crib' ? C.sortHand(s.crib) : C.sortHand(s.kept[st.pid] || []);
  const sc = scoreHand(cards, s.starter, st.kind === 'crib');
  const sideIdx = st.kind === 'crib' ? s.cribSide : s.sideOf[st.pid];
  sh.results.push({ kind: st.kind, pid: st.pid, side: sideIdx, cards, total: sc.total, items: sc.items });
  const who = st.kind === 'crib' ? (st.pid ? nameOf(s, st.pid) + "'s crib" : 'The crib') : nameOf(s, st.pid);
  log(s, who + ' counts ' + sc.total + '.', sc.total ? 'score' : 'info');
  if (st.pid && s.stats[st.pid]) {
    const b = s.stats[st.pid].best;
    if (st.kind === 'hand' && (!b || sc.total > b.total)) s.stats[st.pid].best = { total: sc.total, cards, starter: s.starter };
  }
  if (peg(s, ctx, st.pid, sc.total, st.kind === 'crib' ? 'the crib' : 'counting the hand', st.kind === 'crib' ? 'crib' : 'hand', sideIdx)) return;
  const last = sh.idx === sh.steps.length - 1;
  const ms = ((last ? HAND_END_MS : 0) + 3200 + 650 * sc.items.length) * slow(s, ctx);
  s.nextAt = Date.now() + ms;
  ctx.setTimer('next', ms, (state, c) => showStep(state, c));
}

// ---------------------------------------------------------------- away players
// A phone that dies or locks must not freeze the table. After AWAY_MS the
// game makes the move for them (the same move a bot would make) and logs it.
function armAway(ctx) { if (ctx && ctx.setTimer) ctx.setTimer('away', AWAY_TICK, awayTick); }
function offline(ctx, pid) {
  const cp = ctx.players.find((x) => x.id === pid);
  return !!cp && !cp.connected && !cp.bot;
}
function waitingOn(s) {
  if (s.phase === 'discard') return s.seats.filter((p) => !s.discarded[p]);
  if (s.phase === 'cut') return [s.cutter];
  if (s.phase === 'peg' && s.peg.turn) return [s.peg.turn];
  return [];
}
function awayTick(s, ctx) {
  if (s.phase === 'over') return;
  armAway(ctx);
  const waitOn = waitingOn(s).find((pid) => offline(ctx, pid));
  if (!waitOn) { s.away = null; return; }
  if (!s.away || s.away.pid !== waitOn) { s.away = { pid: waitOn, since: Date.now() }; return; }
  if (Date.now() - s.away.since < AWAY_MS) return;
  const move = botMove(s, waitOn);
  s.away = null;
  if (!move) return;
  log(s, nameOf(s, waitOn) + ' is away, so the game played for them.', 'warn');
  applyMove(s, ctx, waitOn, move);
}

// ---------------------------------------------------------------- actions
function applyMove(s, ctx, pid, m) {
  if (m.type === 'discard') discard(s, ctx, pid, m.cards);
  else if (m.type === 'cut') cutStarter(s, ctx);
  else if (m.type === 'play') playCard(s, ctx, pid, m.card);
}
function seated(s, actor, ctx) {
  if (!s.seats.includes(actor.id)) ctx.fail('You are watching this game.');
}
const asList = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim().toUpperCase()).filter(Boolean);

const actions = {
  discard(s, actor, msg, ctx) {
    seated(s, actor, ctx);
    if (s.phase !== 'discard') ctx.fail('Not the time to discard.');
    if (s.discarded[actor.id]) ctx.fail('You already sent your cards to the crib.');
    const cards = [...new Set(asList(msg.cards))];
    const need = needDiscard(s);
    if (cards.length !== need) ctx.fail('Pick ' + need + ' card' + (need > 1 ? 's' : '') + ' for the crib.');
    if (!cards.every((c) => s.hands[actor.id].includes(c))) ctx.fail('That card is not in your hand.');
    discard(s, ctx, actor.id, cards);
  },
  cut(s, actor, msg, ctx) {
    seated(s, actor, ctx);
    if (s.phase !== 'cut') ctx.fail('Not the time to cut.');
    if (actor.id !== s.cutter) ctx.fail(nameOf(s, s.cutter) + ' cuts this hand.');
    cutStarter(s, ctx);
  },
  play(s, actor, msg, ctx) {
    seated(s, actor, ctx);
    if (s.phase !== 'peg' || !s.peg.turn) ctx.fail('Wait for your turn.');
    if (s.peg.turn !== actor.id) ctx.fail('It is ' + nameOf(s, s.peg.turn) + "'s turn.");
    const card = String(msg.card || '').toUpperCase();
    if (!s.hands[actor.id].includes(card)) ctx.fail('That card is not in your hand.');
    if (s.peg.count + C.pips(card) > 31) ctx.fail('That would go over 31.');
    playCard(s, ctx, actor.id, card);
  },
  // TV or host: skip the wait (first-deal screen, a counted hand, end of pegging).
  next(s, actor, msg, ctx) {
    if (!actor.isController) ctx.fail('Only the host can skip ahead.');
    if (s.phase === 'cutdeal') newHand(s, ctx);
    else if (s.phase === 'show') showStep(s, ctx);
    else if (s.phase === 'peg' && s.peg.done) startShow(s, ctx);
    else if (s.phase === 'peg' && !s.peg.turn && !s.peg.done && s.starter) { ctx.clearTimer('next'); s.peg.turn = firstWithCards(s, s.dealer); s.nextAt = null; }
  }
};

// ---------------------------------------------------------------- bots
// Discard: keep the 4 cards with the best average count over every possible
// starter, plus a nudge for what goes into the crib (good for our crib, bad
// for theirs). Pegging: take points now, avoid leaving 5 or 21 for a 10.
function crabValue(cards) {
  let v = 0;
  if (cards.length === 2) {
    const sum = C.pips(cards[0]) + C.pips(cards[1]);
    if (sum === 15) v += 2;
    if (cards[0][0] === cards[1][0]) v += 2;
    if (Math.abs(C.order(cards[0]) - C.order(cards[1])) === 1) v += 1;
  }
  cards.forEach((c) => { if (c[0] === '5') v += 1.5; });
  return v;
}
function bestKeep(s, pid) {
  const hand = s.hands[pid];
  const need = needDiscard(s);
  const keepN = hand.length - need;
  const mine = s.sideOf[pid] === s.cribSide;
  const unseen = C.deck().filter((c) => !hand.includes(c));
  let best = null;
  C.combos(hand, keepN).forEach((keep) => {
    const toss = hand.filter((c) => !keep.includes(c));
    let sum = 0;
    for (let i = 0; i < unseen.length; i += 2) sum += scoreHand(keep, unseen[i], false).total; // every other card: plenty to rank hands
    const val = sum / Math.ceil(unseen.length / 2) + (mine ? 1 : -1) * crabValue(toss);
    if (!best || val > best.val) best = { val, toss };
  });
  return best.toss;
}
function bestPlay(s, pid) {
  const pg = s.peg;
  const options = s.hands[pid].filter((c) => pg.count + C.pips(c) <= 31);
  let best = null;
  options.forEach((c) => {
    const r = pegScore(pg.seq, c);
    let v = r.pts * 10;
    if (r.count === 5 || r.count === 21) v -= 6;
    if (pg.count === 0 && c[0] === '5') v -= 5;
    if (pg.count === 0 && C.pips(c) <= 4) v += 2;
    v += C.pips(c) * 0.1; // shed bigger cards when nothing else matters
    if (!best || v > best.v) best = { v, c };
  });
  return best ? best.c : null;
}
function botMove(s, pid) {
  if (s.phase === 'discard' && !s.discarded[pid] && s.hands[pid]) return { type: 'discard', cards: bestKeep(s, pid) };
  if (s.phase === 'cut' && s.cutter === pid) return { type: 'cut' };
  if (s.phase === 'peg' && s.peg.turn === pid) { const c = bestPlay(s, pid); return c ? { type: 'play', card: c } : null; }
  return null;
}
function bot(s, botId) {
  const m = botMove(s, botId);
  if (!m) return null;
  if (m.type === 'discard') return { type: 'discard', cards: m.cards.join(',') };
  return m;
}

// ---------------------------------------------------------------- players coming and going
function playerJoined(s, player) {
  // Late joiners watch until the next game.
  if (!s.names[player.id]) s.names[player.id] = { name: player.name, color: player.color, emoji: player.emoji };
}
function playerLeft(s, pid, ctx) {
  const idx = s.seats.indexOf(pid);
  if (idx < 0 || s.phase === 'over') return;
  const wasTurn = s.peg && s.peg.turn === pid;
  const before = s.seats[(idx - 1 + s.seats.length) % s.seats.length];
  s.seats.splice(idx, 1);
  if (s.away && s.away.pid === pid) s.away = null;
  log(s, nameOf(s, pid) + ' left the table. Their cards are out of this hand.', 'warn');
  delete s.hands[pid];
  delete s.kept[pid];
  if (s.seats.length < 2) return; // the core takes the room back to the lobby
  if (s.dealer === pid) s.dealerPos = (idx - 1 + s.seats.length) % s.seats.length;
  if (s.phase === 'discard') {
    delete s.discarded[pid];
    if (s.seats.every((p) => s.discarded[p])) discard(s, ctx, s.seats[0], []);
  } else if (s.phase === 'cut' && s.cutter === pid) {
    s.cutter = before;
  } else if (s.phase === 'peg') {
    s.peg.passed = s.peg.passed.filter((p) => p !== pid);
    if (wasTurn) advance(s, ctx, before);
  } else if (s.phase === 'show') {
    const sh = s.show;
    for (let i = sh.steps.length - 1; i > sh.idx; i--) if (sh.steps[i].kind === 'hand' && sh.steps[i].pid === pid) sh.steps.splice(i, 1);
  }
}

// ---------------------------------------------------------------- views
function view(s, viewer, ctx) {
  const now = Date.now();
  const isMe = (pid) => viewer && viewer.id === pid;
  const players = s.seats.map((pid) => {
    const cp = ctx.players.find((p) => p.id === pid) || {};
    return {
      id: pid, name: nameOf(s, pid), color: (cp.color || (s.names[pid] && s.names[pid].color)), emoji: cp.emoji || (s.names[pid] && s.names[pid].emoji),
      connected: cp.connected !== false, side: s.sideOf[pid],
      cards: s.hands[pid] ? s.hands[pid].length : 0,
      played: s.played[pid] || [],
      discarded: !!s.discarded[pid],
      dealer: s.dealer === pid, cutter: s.cutter === pid && s.phase === 'cut'
    };
  });
  const pg = s.peg;
  const sh = s.show;
  const out = {
    phase: s.phase, target: s.target, hand: s.hand, table: s.table, partners: s.partners, hints: s.hints,
    sides: s.sides.map((x) => ({ name: x.name, color: x.color, pids: x.pids, score: x.score, prev: x.prev, moves: x.moves || 0 })),
    players, dealer: s.dealer, cutter: s.cutter, cribSide: s.cribSide,
    cribCount: s.crib.length, need: needDiscard(s), starter: s.starter,
    peg: pg ? { count: pg.count, seq: pg.seq.map((c, i) => ({ c, by: pg.seqBy[i] })), seqs: pg.seqs.slice(-3).map((q) => ({ count: q.count, cards: q.cards.map((c, i) => ({ c, by: q.by[i] })) })), turn: pg.turn, last: pg.last, passed: pg.passed, done: !!pg.done, scoring: pg.scoring || null } : null,
    show: sh && sh.idx >= 0 ? {
      idx: sh.idx, steps: sh.steps.map((x) => ({ kind: x.kind, pid: x.pid })),
      current: sh.results[sh.idx] || null,
      results: sh.results.map((r) => ({ kind: r.kind, pid: r.pid, side: r.side, total: r.total }))
    } : null,
    cutDeal: s.phase === 'cutdeal' ? s.cutDeal : null,
    events: s.events.slice(-4),
    log: s.log.slice(-8),
    away: s.away && s.phase !== 'over' ? { pid: s.away.pid, autoAt: s.away.since + AWAY_MS } : null,
    nextAt: s.nextAt, now,
    result: s.result,
    stats: s.phase === 'over' ? s.seats.concat(Object.keys(s.stats).filter((id) => !s.seats.includes(id))).map((id) => Object.assign({ id, name: nameOf(s, id), side: s.sideOf[id] }, s.stats[id])) : null
  };
  if (viewer && !viewer.isScreen && s.seats.includes(viewer.id)) {
    const hand = s.hands[viewer.id] || [];
    const me = { seated: true, id: viewer.id, side: s.sideOf[viewer.id], hand: C.sortHand(hand), discarded: !!s.discarded[viewer.id], kept: s.kept[viewer.id] ? C.sortHand(s.kept[viewer.id]) : null };
    if (s.phase === 'peg' && pg && pg.turn === viewer.id) {
      me.myTurn = true;
      me.playable = hand.filter((c) => pg.count + C.pips(c) <= 31);
      if (s.hints) {
        me.hints = {};
        me.playable.forEach((c) => {
          const r = pegScore(pg.seq, c);
          me.hints[c] = { count: r.count, pts: r.pts, text: r.items.map((it) => it.label).join(' + ') };
        });
      }
    }
    if (s.phase === 'discard' && !s.discarded[viewer.id] && s.sideOf[viewer.id] === s.cribSide) me.myCrib = true;
    // My crib cards (I put them there) are mine to see while the hand goes on.
    out.me = me;
  } else {
    out.me = { seated: false };
  }
  return out;
}

// The host can switch the table look mid-game (live setting).
function liveSetting(state, key, value) { if (key === 'table') state.table = cribTableOf(value); return state; }

module.exports = { meta, settings, setup, actions, view, bot, playerJoined, playerLeft, liveSetting, _test: { scoreHand, pegScore, botMove, awayTick, AWAY_MS } };
