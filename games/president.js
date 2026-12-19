// President: the climbing card game. 3 to 8 players. Get rid of your cards
// first. Play singles, pairs, triples or four of a kind, each play higher than
// the last (3 is low, 2 is high). Pass and you sit out until the pile clears.
// First out is President, last out is Scum. Next round the Scum hands their
// best cards to the President, who hands back their worst. Most points after
// the last round wins.
const C = require('./_cards');

const AWAY_MS = 30000;
const AWAY_TICK = 5000;
const CLEAR_MS = 1500;   // pause on a won pile before it clears
const ROUND_MS = 6500;   // round results on the TV before the next deal
const SWAP_SHOW_MS = 3200; // swap results before play starts

const meta = {
  id: 'president',
  name: 'President',
  emoji: '👑',
  category: 'cards',
  tagline: 'Dump your cards first. Win the title. Make the Scum pay.',
  desc: 'A climbing card game. First out is President, last out is Scum, and the Scum hands over their best cards next round.',
  min: 3,
  max: 8,
  color: '#9a2f3b', // wine red, the same as its logo's background (Dec 15)
  howTo: [
    'Get rid of all your cards first. 3 is the lowest card and 2 is the highest.',
    'Lead 1 to 4 cards of one rank. Beat the pile with a higher rank and at least as many cards (or match the exact size in Strict).',
    'On your turn, add the remaining cards of the pile’s rank to complete four of a kind and clear the pile.',
    'Can\'t or won\'t? Pass. You sit out until the pile clears.',
    'When everyone passes, the last player to play clears the pile and leads.',
    'First out is President, last out is Scum. Next round the Scum gives the President their best cards and gets the President\'s worst back.'
  ]
};

const featureTables = [
  { value: 'relay', label: 'Apex Relay' },
  { value: 'press', label: 'Press Box' }
];
const standardTable = C.tableSetting('relay', true);
const tableSelect = { ...standardTable, options: featureTables };
const getTable = (value) => tableSelect.options.some((option) => option.value === value) ? value : tableSelect.default;

const settings = [
  { key: 'rounds', label: 'Rounds', type: 'select', options: [{ value: '3', label: '3 rounds' }, { value: '5', label: '5 rounds' }, { value: '7', label: '7 rounds' }], default: '5' },
  { key: 'swap', label: 'Card swap', type: 'select', options: [{ value: 'on', label: 'On: Scum gives their best cards' }, { value: 'off', label: 'Off' }], default: 'on' },
  { key: 'sets', label: 'Set size', type: 'select', default: 'grow', options: [
    { value: 'grow', label: 'Match or add' }, { value: 'strict', label: 'Match exactly' }
  ], help: 'How many cards a higher set needs. Finishing four of a kind is allowed in both modes.' },
  { key: 'twos', label: 'Twos', type: 'select', options: [{ value: 'high', label: 'Just the highest card' }, { value: 'clear', label: 'Clear the pile (you lead again)' }], default: 'high' },
  tableSelect
];

// ---------------------------------------------------------------- cards
const ORDER = '3456789TJQKA2';
const val = (c) => ORDER.indexOf(c[0]);
const sortP = (h) => h.slice().sort((a, b) => val(a) - val(b) || 'SHDC'.indexOf(a[1]) - 'SHDC'.indexOf(b[1]));
const RANKNAME = { 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', T: 'Ten', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace', 2: 'Two' };
const plural = (r) => (r === '6' ? 'Sixes' : RANKNAME[r] + 's');
function playName(cards) {
  const r = cards[0][0];
  if (cards.length === 1) return C.label(cards[0]);
  if (cards.length === 2) return 'pair of ' + plural(r);
  if (cards.length === 3) return 'three ' + plural(r);
  return 'four ' + plural(r);
}
// Title for each finishing place, by player count.
function titlesFor(n) {
  const t = Array(n).fill('Citizen');
  t[0] = 'President';
  t[n - 1] = 'Scum';
  if (n >= 4) { t[1] = 'Vice President'; t[n - 2] = 'Vice Scum'; }
  return t;
}

// ---------------------------------------------------------------- helpers
const nameOf = (s, pid) => (s.names[pid] || 'Someone');
const fast = (ctx) => ctx.players.length > 0 && ctx.players.every((p) => p.bot);
const T = (ctx, ms) => (fast(ctx) ? Math.round(ms * 0.08) : ms);
function log(s, text, kind) { s.log.push({ n: ++s.seqId, text, kind: kind || 'info' }); if (s.log.length > 40) s.log.shift(); }
function event(s, pid, text, kind) { s.events.push({ n: ++s.seqId, pid, text, kind: kind || '' }); if (s.events.length > 8) s.events.shift(); }
const active = (s) => s.seats.filter((pid) => s.hands[pid].length > 0 && !s.gone.includes(pid));
function nextFrom(s, pid, pred) {
  const n = s.seats.length;
  const i = s.seats.indexOf(pid);
  for (let k = 1; k <= n; k++) { const q = s.seats[(i + k) % n]; if (pred(q)) return q; }
  return null;
}

// ---------------------------------------------------------------- setup + rounds
function setup(ctx) {
  const set = ctx.settings || {};
  const seats = ctx.players.filter((p) => p.connected !== false).map((p) => p.id).slice(0, 8);
  const s = {
    phase: 'play', round: 0, rounds: Number(set.rounds) || 5, swapOn: set.swap !== 'off', twosClear: set.twos === 'clear',
    table: getTable(set.table), strictSets: set.sets === 'strict',
    seats: seats.length >= 3 ? seats : ctx.players.map((p) => p.id).slice(0, 8),
    names: {}, hands: {}, scores: {}, titles: {}, gone: [],
    pile: null, history: [], passed: [], turn: null, finished: [], trickWon: null,
    swap: null, lastRound: null,
    events: [], log: [], seqId: 0, away: null, nextAt: null, result: null, stats: {}
  };
  s.seats.forEach((pid) => {
    const cp = ctx.players.find((p) => p.id === pid) || {};
    s.names[pid] = cp.name || 'Player';
    s.scores[pid] = 0;
    s.stats[pid] = { pres: 0, scum: 0 };
  });
  deal(s, ctx);
  armAway(ctx);
  return s;
}

function deal(s, ctx) {
  ctx.clearTimer('next');
  s.round++;
  s.finished = []; s.pile = null; s.history = []; s.passed = []; s.trickWon = null; s.nextAt = null;
  const live = s.seats.filter((pid) => !s.gone.includes(pid));
  const deck = C.shuffledDeck();
  s.seats.forEach((pid) => { s.hands[pid] = []; });
  // Deal every card, one at a time. The first card goes one seat further round
  // each round, so the extra cards (when they don't split evenly) move around.
  let i = live.length ? (s.round - 1) % live.length : 0;
  while (deck.length) { s.hands[live[i % live.length]].push(deck.shift()); i++; }
  live.forEach((pid) => { s.hands[pid] = sortP(s.hands[pid]); });
  log(s, 'Round ' + s.round + ' of ' + s.rounds + '. Cards are dealt.');
  const prevTitles = s.round > 1 ? s.titles : null;
  if (prevTitles && s.swapOn && live.length >= 3 && startSwap(s, ctx, live)) return;
  startPlay(s, ctx);
}

// The Scum (and Vice Scum) hand over their best cards right away; the
// President (and Vice President) pick which cards to give back.
function startSwap(s, ctx, live) {
  const byTitle = (t) => live.find((pid) => s.titles[pid] === t);
  const pairs = [];
  const pres = byTitle('President'), scum = byTitle('Scum');
  if (pres && scum) pairs.push({ hi: pres, lo: scum, n: live.length >= 4 ? 2 : 1 });
  const vp = byTitle('Vice President'), vs = byTitle('Vice Scum');
  if (vp && vs) pairs.push({ hi: vp, lo: vs, n: 1 });
  if (!pairs.length) return false;
  s.phase = 'swap';
  s.swap = { pairs: pairs.map((p) => {
    const best = s.hands[p.lo].slice(-p.n);
    s.hands[p.lo] = s.hands[p.lo].filter((c) => !best.includes(c));
    s.hands[p.hi] = sortP(s.hands[p.hi].concat(best));
    log(s, nameOf(s, p.lo) + ' hands ' + nameOf(s, p.hi) + ' their best: ' + best.map(C.label).join(' ') + '.');
    return { hi: p.hi, lo: p.lo, n: p.n, up: best, down: null };
  }), done: false };
  event(s, null, 'Card swap', 'swap');
  return true;
}
function giveBack(s, ctx, pid, cards) {
  const pr = s.swap.pairs.find((p) => p.hi === pid && !p.down);
  pr.down = cards;
  s.hands[pid] = s.hands[pid].filter((c) => !cards.includes(c));
  s.hands[pr.lo] = sortP(s.hands[pr.lo].concat(cards));
  log(s, nameOf(s, pid) + ' gives ' + nameOf(s, pr.lo) + ' ' + (cards.length > 1 ? 'two cards' : 'a card') + ' back.');
  if (s.swap.pairs.every((p) => p.down)) {
    s.swap.done = true;
    s.nextAt = Date.now() + T(ctx, SWAP_SHOW_MS);
    ctx.setTimer('next', T(ctx, SWAP_SHOW_MS), (st, c) => { if (st.phase === 'swap') startPlay(st, c); });
  }
}

function startPlay(s, ctx) {
  ctx.clearTimer('next');
  s.phase = 'play';
  s.nextAt = null;
  const live = active(s);
  // Round 1: whoever holds the 3 of clubs leads. Later: the Scum leads.
  let lead = s.round === 1 || !s.swapOn ? live.find((pid) => s.hands[pid].includes('3C')) : live.find((pid) => s.titles[pid] === 'Scum');
  if (!lead) lead = live.find((pid) => s.titles[pid] === 'Scum') || live[0];
  s.turn = lead;
  s.passed = [];
  // Last round's callouts (Out first, Card swap) don't carry into the new round.
  s.events = [];
  s.titles = s.round === 1 ? {} : s.titles;
  log(s, nameOf(s, lead) + ' leads.');
}

// ---------------------------------------------------------------- play
function afterPlay(s, ctx, pid, completedFour) {
  // Out of cards: take the next title.
  if (!s.hands[pid].length && !s.finished.includes(pid)) {
    s.finished.push(pid);
    const place = s.finished.length;
    event(s, pid, place === 1 ? 'Out first: President!' : 'Out #' + place, place === 1 ? 'pres' : 'out');
    log(s, nameOf(s, pid) + ' is out' + (place === 1 ? ' first!' : ' (#' + place + ').'), place === 1 ? 'win' : 'info');
  }
  const live = active(s);
  if (live.length <= 1) { endRound(s, ctx); return; }
  if (completedFour) { winTrick(s, ctx, 'four'); return; }
  // Nothing beats a 2, so the pile is won at once (no one has to tap Pass).
  if (s.pile && s.pile.rank === '2') { winTrick(s, ctx, s.twosClear ? 'two' : 'top'); return; }
  const next = nextFrom(s, pid, (q) => s.hands[q].length > 0 && !s.gone.includes(q) && !s.passed.includes(q));
  if (!next || next === s.pile.by) { winTrick(s, ctx); return; }
  s.turn = next;
}
function afterPass(s, ctx, pid) {
  const next = nextFrom(s, pid, (q) => s.hands[q].length > 0 && !s.gone.includes(q) && !s.passed.includes(q));
  if (!next || next === s.pile.by) { winTrick(s, ctx); return; }
  s.turn = next;
}
// Everyone passed (or a 2 cleared it): the last player to play leads next.
// If they are out of cards, the next player still in leads.
function winTrick(s, ctx, two) {
  const by = s.pile.by;
  s.turn = null;
  s.trickWon = { pid: by, two: two === 'two' || two === true, top: two === 'top', four: two === 'four' };
  log(s, (s.trickWon.two ? 'A two clears the pile. ' : s.trickWon.top ? 'Nobody can beat a two. ' : s.trickWon.four ? 'Four of a kind clears the pile. ' : 'Everyone passed. ') + nameOf(s, by) + ' won the pile.');
  s.nextAt = Date.now() + T(ctx, CLEAR_MS);
  ctx.setTimer('next', T(ctx, CLEAR_MS), (st, c) => {
    if (st.phase !== 'play' || !st.trickWon) return;
    const w = st.trickWon.pid;
    st.trickWon = null; st.nextAt = null;
    st.history = []; st.pile = null; st.passed = [];
    const lead = st.hands[w] && st.hands[w].length && !st.gone.includes(w) ? w : nextFrom(st, w, (q) => st.hands[q].length > 0 && !st.gone.includes(q));
    st.turn = lead;
  });
}

function endRound(s, ctx) {
  ctx.clearTimer('next');
  const live = active(s);
  live.forEach((pid) => s.finished.push(pid)); // the last one left
  // Players who left mid-round finish at the bottom.
  s.gone.forEach((pid) => { if (!s.finished.includes(pid) && s.seats.includes(pid)) s.finished.push(pid); });
  const ranked = s.finished.filter((pid) => !s.gone.includes(pid));
  const names = titlesFor(ranked.length);
  s.titles = {};
  ranked.forEach((pid, i) => {
    s.titles[pid] = names[i];
    s.scores[pid] += ranked.length - 1 - i; // one point per player you beat
    if (i === 0) s.stats[pid].pres++;
    if (i === ranked.length - 1) s.stats[pid].scum++;
  });
  s.lastRound = { order: ranked.slice(), pts: Object.fromEntries(ranked.map((pid, i) => [pid, ranked.length - 1 - i])) };
  s.turn = null; s.pile = null; s.trickWon = null;
  log(s, nameOf(s, ranked[0]) + ' is President. ' + nameOf(s, ranked[ranked.length - 1]) + ' is Scum.', 'score');
  const last = s.round >= s.rounds;
  s.phase = 'roundEnd';
  s.nextAt = Date.now() + T(ctx, ROUND_MS);
  ctx.setTimer('next', T(ctx, ROUND_MS), (st, c) => { if (last || st.seats.filter((q) => !st.gone.includes(q)).length < 3) finish(st, c); else deal(st, c); });
}

function finish(s, ctx) {
  ctx.clearTimer('next');
  s.phase = 'over';
  s.turn = null;
  const order = s.seats.slice().sort((a, b) => (s.gone.includes(a) - s.gone.includes(b)) || s.scores[b] - s.scores[a] || ((s.lastRound ? s.lastRound.order.indexOf(a) : 0) - (s.lastRound ? s.lastRound.order.indexOf(b) : 0)));
  // Ties go to whoever finished higher in the last round.
  const winners = [order[0]];
  s.result = { order, winners };
  log(s, winners.map((w) => nameOf(s, w)).join(' and ') + ' win' + (winners.length > 1 ? '' : 's') + ' the game!', 'win');
  ctx.win(winners.filter((pid) => ctx.players.some((p) => p.id === pid)));
}

function parseCards(m) {
  const raw = Array.isArray(m.cards) ? m.cards : String(m.cards || '').split(',');
  return raw.map((x) => String(x).trim()).filter(Boolean);
}
function completesFour(pile, rank, count) {
  return !!pile && rank === pile.rank && (pile.rankCount || pile.cards.length) + count === 4;
}
function validPlay(s, pid, cards) {
  const hand = s.hands[pid];
  if (!cards.length || cards.length > 4) return 'Pick 1 to 4 cards.';
  if (new Set(cards).size !== cards.length || !cards.every((c) => hand.includes(c))) return 'Those cards are not in your hand.';
  if (!cards.every((c) => c[0] === cards[0][0])) return 'All the cards must be the same rank.';
  if (s.pile && !completesFour(s.pile, cards[0][0], cards.length)) {
    const n = s.pile.cards.length;
    if (val(cards[0]) <= val(s.pile.cards[0])) return 'Play higher than ' + playName(s.pile.cards) + ', or finish four of that rank.';
    if (s.strictSets ? cards.length !== n : cards.length < n) {
      return 'Play ' + (s.strictSets ? 'exactly ' : 'at least ') + n + ' card' + (n > 1 ? 's' : '') + '.';
    }
  }
  return null;
}
// Enumerate every legal rank and size from the hand using the action validator.
// Cards of a rank are interchangeable; do not publish choices to other seats.
function legalPlays(s, pid) {
  const groups = {};
  s.hands[pid].forEach((c) => { (groups[c[0]] = groups[c[0]] || []).push(c); });
  const out = [];
  for (const rank of ORDER) {
    const group = groups[rank] || [];
    for (let n = 1; n <= group.length; n++) {
      const cards = group.slice(0, n);
      if (!validPlay(s, pid, cards)) out.push(cards);
    }
  }
  return out;
}
function doPlay(s, ctx, pid, cards) {
  const err = validPlay(s, pid, cards);
  if (err) ctx.fail(err);
  s.hands[pid] = s.hands[pid].filter((c) => !cards.includes(c));
  const rank = cards[0][0];
  const completedFour = completesFour(s.pile, rank, cards.length);
  const rankCount = s.pile?.rank === rank ? (s.pile.rankCount || s.pile.cards.length) + cards.length : cards.length;
  s.pile = { cards: sortP(cards), rank, rankCount, by: pid, n: ++s.seqId };
  s.history.push({ pid, cards: s.pile.cards });
  if (s.history.length > 12) s.history.shift();
  log(s, nameOf(s, pid) + ' plays ' + playName(cards) + '.');
  if (completedFour) event(s, pid, 'Four ' + plural(rank) + '!', 'big');
  else if (cards.length >= 3) event(s, pid, playName(cards).replace(/^./, (x) => x.toUpperCase()) + '!', 'big');
  afterPlay(s, ctx, pid, completedFour);
}
function doPass(s, ctx, pid) {
  if (!s.pile) ctx.fail('You lead: play any card or set.');
  s.passed.push(pid);
  log(s, nameOf(s, pid) + ' passes.');
  afterPass(s, ctx, pid);
}

// ---------------------------------------------------------------- away
function armAway(ctx) { if (ctx && ctx.setTimer) ctx.setTimer('away', AWAY_TICK, awayTick); }
function offline(ctx, pid) { const cp = ctx.players.find((x) => x.id === pid); return !cp || (!cp.connected && !cp.bot); }
function waitingOn(s) {
  if (s.phase === 'play' && s.turn) return s.turn;
  if (s.phase === 'swap' && !s.swap.done) { const p = s.swap.pairs.find((x) => !x.down); return p ? p.hi : null; }
  return null;
}
function awayTick(s, ctx) {
  if (s.phase === 'over') return;
  armAway(ctx);
  const pid = waitingOn(s);
  if (!pid || !offline(ctx, pid)) { s.away = null; return; }
  if (!s.away || s.away.pid !== pid) { s.away = { pid, since: Date.now() }; return; }
  if (Date.now() - s.away.since < AWAY_MS) return;
  s.away = null;
  const m = botMove(s, pid);
  if (!m) return;
  log(s, nameOf(s, pid) + ' is away, so the game moves for them.', 'warn');
  if (m.type === 'give') giveBack(s, ctx, pid, m.cards.split(','));
  else if (m.type === 'pass') doPass(s, ctx, pid);
  else doPlay(s, ctx, pid, m.cards.split(','));
}

// ---------------------------------------------------------------- actions
const actions = {
  play(s, actor, m, ctx) {
    if (s.phase !== 'play') ctx.fail('Not now.');
    if (s.turn !== actor.id) ctx.fail(s.turn ? 'It is ' + nameOf(s, s.turn) + '\'s turn.' : 'Wait a moment.');
    doPlay(s, ctx, actor.id, parseCards(m));
  },
  pass(s, actor, m, ctx) {
    if (s.phase !== 'play') ctx.fail('Not now.');
    if (s.turn !== actor.id) ctx.fail('It is not your turn.');
    doPass(s, ctx, actor.id);
  },
  give(s, actor, m, ctx) {
    if (s.phase !== 'swap' || s.swap.done) ctx.fail('Not now.');
    const pr = s.swap.pairs.find((p) => p.hi === actor.id && !p.down);
    if (!pr) ctx.fail('You have nothing to give back.');
    const cards = parseCards(m);
    if (cards.length !== pr.n || new Set(cards).size !== cards.length || !cards.every((c) => s.hands[actor.id].includes(c))) ctx.fail('Pick ' + pr.n + ' card' + (pr.n > 1 ? 's' : '') + ' from your hand.');
    giveBack(s, ctx, actor.id, cards);
  },
  next(s, actor, m, ctx) {
    if (!actor.isController) ctx.fail('Only the host can skip ahead.');
    if (s.phase === 'roundEnd' || (s.phase === 'swap' && s.swap.done) || (s.phase === 'play' && s.trickWon)) { ctx.clearTimer('next'); }
    if (s.phase === 'roundEnd') { if (s.round >= s.rounds || s.seats.filter((q) => !s.gone.includes(q)).length < 3) finish(s, ctx); else deal(s, ctx); }
    else if (s.phase === 'swap' && s.swap.done) startPlay(s, ctx);
    else if (s.phase === 'play' && s.trickWon) {
      const w = s.trickWon.pid;
      s.trickWon = null; s.nextAt = null; s.history = []; s.pile = null; s.passed = [];
      s.turn = s.hands[w].length && !s.gone.includes(w) ? w : nextFrom(s, w, (q) => s.hands[q].length > 0 && !s.gone.includes(q));
    }
  }
};

// ---------------------------------------------------------------- bots
function botMove(s, pid) {
  if (s.phase === 'swap' && !s.swap.done) {
    const pr = s.swap.pairs.find((p) => p.hi === pid && !p.down);
    if (!pr) return null;
    // Give back the lowest cards, but don't break up a pair if a single will do.
    const h = s.hands[pid];
    const count = {};
    h.forEach((c) => { count[c[0]] = (count[c[0]] || 0) + 1; });
    const singles = h.filter((c) => count[c[0]] === 1);
    const pick = singles.slice(0, pr.n);
    h.forEach((c) => { if (pick.length < pr.n && !pick.includes(c)) pick.push(c); });
    return { type: 'give', cards: pick.slice(0, pr.n).join(',') };
  }
  if (s.phase !== 'play' || s.turn !== pid) return null;
  const plays = legalPlays(s, pid);
  const finishFour = plays.find((cards) => completesFour(s.pile, cards[0][0], cards.length));
  if (finishFour) return { type: 'play', cards: finishFour.join(',') };
  const h = s.hands[pid];
  const count = {};
  h.forEach((c) => { count[c[0]] = (count[c[0]] || 0) + 1; });
  if (!s.pile) {
    // Lead the lowest rank, all of it (a whole pair or triple).
    const low = h[0][0];
    return { type: 'play', cards: h.filter((c) => c[0] === low).join(',') };
  }
  // Prefer plays that don't break a bigger group, lowest first.
  const clean = plays.filter((p) => count[p[0][0]] === p.length);
  const choice = clean[0] || plays[0];
  if (!choice) return { type: 'pass' };
  // Save 2s and Aces unless the hand is short.
  if (val(choice[0]) >= ORDER.indexOf('A') && h.length > 4 && Math.random() < 0.6) return { type: 'pass' };
  if (!clean.length && h.length > 5 && Math.random() < 0.5) return { type: 'pass' };
  return { type: 'play', cards: choice.join(',') };
}
function bot(s, pid) { return botMove(s, pid); }

// ---------------------------------------------------------------- players coming and going
function playerJoined() {}
function playerLeft(s, pid, ctx) {
  if (!s.hands[pid] || s.gone.includes(pid) || s.phase === 'over') return;
  s.gone.push(pid);
  log(s, nameOf(s, pid) + ' left the game.', 'warn');
  const left = s.seats.filter((q) => !s.gone.includes(q));
  if (left.length < 2) { finish(s, ctx); return; }
  if (s.phase === 'swap' && !s.swap.done) {
    // Cancel swaps that involve them: hand the cards back.
    s.swap.pairs.forEach((p) => {
      if (p.down || (p.hi !== pid && p.lo !== pid)) return;
      s.hands[p.hi] = s.hands[p.hi].filter((c) => !p.up.includes(c));
      s.hands[p.lo] = sortP(s.hands[p.lo].concat(p.up));
      p.down = [];
    });
    if (s.swap.pairs.every((p) => p.down)) { s.swap.done = true; startPlay(s, ctx); }
    return;
  }
  if (s.phase === 'play') {
    // Their cards leave with them.
    s.hands[pid] = [];
    if (active(s).length <= 1) { endRound(s, ctx); return; }
    if (s.turn === pid) {
      if (!s.pile) s.turn = nextFrom(s, pid, (q) => s.hands[q].length > 0 && !s.gone.includes(q));
      else afterPass(s, ctx, pid);
    }
  }
}

// ---------------------------------------------------------------- views
function view(s, viewer, ctx) {
  const players = s.seats.map((pid) => {
    const cp = ctx.players.find((x) => x.id === pid) || {};
    return {
      id: pid, name: s.names[pid], color: cp.color, emoji: cp.emoji, connected: cp.connected !== false && !s.gone.includes(pid), gone: s.gone.includes(pid),
      cards: s.hands[pid].length, score: s.scores[pid], title: s.titles[pid] || null,
      passed: s.passed.includes(pid), place: s.finished.includes(pid) ? s.finished.indexOf(pid) + 1 : 0
    };
  });
  const out = {
    phase: s.phase, round: s.round, rounds: s.rounds, table: s.table, twosClear: s.twosClear, strictSets: s.strictSets,
    players, turn: s.turn, pile: s.pile, history: s.history.slice(-6), trickWon: s.trickWon,
    swap: s.swap && s.phase === 'swap' ? { done: s.swap.done, pairs: s.swap.pairs.map((p) => ({ hi: p.hi, lo: p.lo, n: p.n, given: !!p.down, upCount: p.up.length })) } : null,
    lastRound: s.lastRound, events: s.events.slice(-4), log: s.log.slice(-8),
    away: s.away ? { pid: s.away.pid, autoAt: s.away.since + AWAY_MS } : null,
    nextAt: s.nextAt, now: Date.now(), result: s.result,
    stats: s.phase === 'over' ? s.seats.map((pid) => ({ id: pid, name: s.names[pid], pres: s.stats[pid].pres, scum: s.stats[pid].scum })) : null
  };
  const me = viewer && !viewer.isScreen && s.hands[viewer.id] ? viewer.id : null;
  if (me) {
    const o = { seated: true, id: me, hand: s.hands[me], title: s.titles[me] || null };
    if (s.phase === 'play' && s.turn === me) {
      o.myTurn = true;
      o.legal = legalPlays(s, me).map((p) => p.join(','));
      o.canPass = !!s.pile;
    }
    if (s.phase === 'swap') {
      const give = s.swap.pairs.find((p) => p.hi === me);
      const got = s.swap.pairs.find((p) => p.lo === me);
      if (give) o.give = { n: give.n, to: give.lo, done: !!give.down, got: give.up };
      if (got) o.gave = { to: got.hi, cards: got.up, back: got.down || null };
    }
    out.me = o;
  } else out.me = { seated: false };
  return out;
}

// The host can switch the table look mid-game (live setting).
function liveSetting(state, key, value) { if (key === 'table') state.table = getTable(value); return state; }

module.exports = { meta, settings, setup, actions, view, bot, playerJoined, playerLeft, liveSetting, _test: { val, legalPlays, validPlay, titlesFor, awayTick, AWAY_MS, botMove, deal } };
