// Texas Hold'em with play chips only (no real money, nothing to buy). 2 to 10
// players. Hole cards are private on phones; the TV shows the table, the
// board, the pot and every bet. Full no-limit rules: blinds, raises with the
// minimum raise, all-ins with side pots, split pots, run-it-out when everyone
// is all in, showdown with hand names. Blinds can rise as the game goes.
const C = require('./_cards');

const AWAY_MS = 30000;
const AWAY_TICK = 5000;
const STREET_MS = 1300;   // pause between streets when everyone is all in
const SHOWDOWN_MS = 7000; // showdown on the TV before the next hand
const FOLDWIN_MS = 3200;  // everyone folded: shorter pause

const TV_TABLES = [
  // Keep the saved room value from Club Oval; Pavilion replaces its visuals.
  { value: 'club-oval', label: 'Pavilion' },
];
const meta = {
  id: 'holdem',
  name: "Poker",
  emoji: '🂡',
  category: 'cards',
  tagline: 'No-limit Texas Hold’em with play chips. Last stack standing wins.',
  desc: 'Two cards on your phone, five on the TV. Bluff, raise, go all in. Play chips only.',
  min: 2,
  max: 10,
  color: '#2e6a9e', // table blue, the same as its logo's background (Dec 15)
  howTo: [
    'Everyone starts with the same stack of play chips. Nothing here is real money.',
    'You get 2 private cards. 5 shared cards come out on the TV: the flop (3), the turn and the river.',
    'On your turn: fold, check, call, or raise. Make your best 5-card hand from your 2 and the 5 on the table.',
    'Best hand at the showdown takes the pot. Or bet so big everyone else folds.',
    'Lose all your chips and you\'re out. Last player with chips wins.'
  ]
};

const settings = [
  { key: 'stack', label: 'Starting chips', type: 'select', options: [{ value: '500', label: '500' }, { value: '1000', label: '1,000' }, { value: '2000', label: '2,000' }, { value: '5000', label: '5,000' }], default: '1000' },
  { key: 'blinds', label: 'Starting blinds', type: 'select', options: [{ value: '5', label: '5 / 10' }, { value: '10', label: '10 / 20' }, { value: '25', label: '25 / 50' }], default: '10' },
  { key: 'rise', label: 'Blinds go up', type: 'select', options: [{ value: '0', label: 'Never' }, { value: '6', label: 'Every 6 hands (quick game)' }, { value: '10', label: 'Every 10 hands' }, { value: '15', label: 'Every 15 hands' }], default: '10', help: 'Blinds double each time, so the game always ends.' },
  { key: 'length', label: 'Game ends', type: 'select', options: [{ value: '0', label: 'When one player has all the chips' }, { value: '20', label: 'After 20 hands (most chips wins)' }, { value: '40', label: 'After 40 hands (most chips wins)' }], default: '0' },
  { key: 'clock', label: 'Turn clock', type: 'select', options: [{ value: '0', label: 'Off' }, { value: '30', label: '30 seconds' }, { value: '60', label: '60 seconds' }], default: '0', help: 'When time runs out you check if you can, or fold.' },
  Object.assign(C.tableSetting('midnight', true), { default: 'club-oval', options: [...TV_TABLES, ...C.tableSetting('midnight', true).options] })
];

// ---------------------------------------------------------------- hand ranking
const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const hi = (c) => (c[0] === 'A' ? 14 : C.order(c));
const RNAME = { 14: 'Ace', 13: 'King', 12: 'Queen', 11: 'Jack', 10: 'Ten', 9: 'Nine', 8: 'Eight', 7: 'Seven', 6: 'Six', 5: 'Five', 4: 'Four', 3: 'Three', 2: 'Two' };
const plural = (v) => (v === 6 ? 'Sixes' : RNAME[v] + 's');
// Score 5 cards: [category, ...tiebreak values], compared left to right.
function rank5(cards) {
  const vals = cards.map(hi).sort((a, b) => b - a);
  const flush = cards.every((c) => c[1] === cards[0][1]);
  const uniq = [...new Set(vals)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0];
    else if (vals.join() === '14,5,4,3,2') straightHigh = 5; // the wheel
  }
  const counts = {};
  vals.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  const groups = Object.keys(counts).map(Number).sort((a, b) => counts[b] - counts[a] || b - a);
  const shape = groups.map((g) => counts[g]).join('');
  if (straightHigh && flush) return [8, straightHigh];
  if (shape === '41') return [7, ...groups];
  if (shape === '32') return [6, ...groups];
  if (flush) return [5, ...vals];
  if (straightHigh) return [4, straightHigh];
  if (shape === '311') return [3, ...groups];
  if (shape === '221') return [2, ...groups];
  if (shape === '2111') return [1, ...groups];
  return [0, ...vals];
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
// Best 5 of up to 7 cards: { score, cards, name }.
function best(cards) {
  let top = null;
  const k = Math.min(5, cards.length);
  C.combos(cards, k).forEach((five) => {
    const sc = rank5(five);
    if (!top || cmp(sc, top.score) > 0) top = { score: sc, cards: five };
  });
  top.name = handName(top.score);
  return top;
}
function handName(sc) {
  const [cat, a, b] = sc;
  if (cat === 8) return a === 14 ? 'Royal flush' : 'Straight flush, ' + RNAME[a] + ' high';
  if (cat === 7) return 'Four ' + plural(a);
  if (cat === 6) return 'Full house, ' + plural(a) + ' full of ' + plural(b);
  if (cat === 5) return 'Flush, ' + RNAME[a] + ' high';
  if (cat === 4) return 'Straight, ' + RNAME[a] + ' high';
  if (cat === 3) return 'Three ' + plural(a);
  if (cat === 2) return 'Two pair, ' + plural(a) + ' and ' + plural(b);
  if (cat === 1) return 'Pair of ' + plural(a);
  return RNAME[a] + ' high';
}

// ---------------------------------------------------------------- helpers
const nameOf = (s, pid) => (s.p[pid] ? s.p[pid].name : 'Someone');
const fmt = (n) => Number(n).toLocaleString('en-US');
const fast = (ctx) => ctx.players.length > 0 && ctx.players.every((p) => p.bot);
const T = (ctx, ms) => (fast(ctx) ? Math.round(ms * 0.08) : ms);
function log(s, text, kind) {
  s.log.push({ n: ++s.seqId, text, kind: kind || 'info' });
  if (s.log.length > 40) s.log.shift();
}
function event(s, pid, text, kind) { s.events.push({ n: ++s.seqId, pid, text, kind: kind || '' }); if (s.events.length > 8) s.events.shift(); }
// Seats still in the game (chips left, or in the current hand).
const alive = (s) => s.seats.filter((pid) => !s.p[pid].out);
const inHand = (s) => s.seats.filter((pid) => s.p[pid].inHand && !s.p[pid].folded);
const canAct = (s, pid) => { const p = s.p[pid]; return p.inHand && !p.folded && !p.allIn; };
function nextFrom(s, pid, pred) {
  const n = s.seats.length;
  const i = s.seats.indexOf(pid);
  for (let k = 1; k <= n; k++) { const q = s.seats[(i + k) % n]; if (pred(q)) return q; }
  return null;
}
const pot = (s) => s.seats.reduce((a, pid) => a + s.p[pid].total, 0);

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const set = ctx.settings || {};
  const stack = Number(set.stack) || 1000;
  const sb = Number(set.blinds) || 10;
  const seats = ctx.players.filter((p) => p.connected !== false).map((p) => p.id).slice(0, 10);
  const s = {
    phase: 'play', street: 'preflop',
    seats: seats.length >= 2 ? seats : ctx.players.map((p) => p.id).slice(0, 10),
    p: {},
    stack, sb, bb: sb * 2, rise: Number(set.rise) || 0, length: Number(set.length) || 0, clock: Number(set.clock) || 0,
    table: TV_TABLES.some((t) => t.value === set?.table) ? set.table : C.tableOf(set, 'club-oval', true),
    hand: 0, level: 1, button: null,
    deck: [], board: [], cur: 0, minRaise: sb * 2, turn: null, turnEnds: null,
    pots: [], showdown: null, lastAction: null,
    events: [], log: [], seqId: 0, away: null, nextAt: null, result: null, bustOrder: []
  };
  s.seats.forEach((pid) => {
    const cp = ctx.players.find((p) => p.id === pid) || {};
    s.p[pid] = { id: pid, name: cp.name || 'Player', chips: stack, hole: [], bet: 0, total: 0, inHand: false, folded: false, allIn: false, acted: false, canRaise: true, out: false, act: null, won: 0, best: 0 };
  });
  s.button = s.seats[Math.floor(Math.random() * s.seats.length)];
  newHand(s, ctx, true);
  armAway(ctx);
  return s;
}

function newHand(s, ctx, first) {
  if (s.phase === 'over') return;
  ctx.clearTimer('next');
  const live = alive(s);
  if (live.length < 2 || (s.length && s.hand >= s.length)) { finish(s, ctx); return; }
  s.hand++;
  // Last hand's callout (who won, all in) doesn't hang over the new hand.
  s.events = [];
  if (s.rise && s.hand > 1 && (s.hand - 1) % s.rise === 0) {
    s.sb *= 2; s.bb *= 2; s.level++;
    log(s, 'Blinds go up to ' + fmt(s.sb) + ' / ' + fmt(s.bb) + '.', 'warn');
    event(s, null, 'Blinds up: ' + fmt(s.sb) + ' / ' + fmt(s.bb), 'blinds');
  }
  if (!first) s.button = nextFrom(s, s.button, (q) => !s.p[q].out);
  else if (s.p[s.button].out) s.button = nextFrom(s, s.button, (q) => !s.p[q].out);
  s.seats.forEach((pid) => {
    const p = s.p[pid];
    Object.assign(p, { hole: [], bet: 0, total: 0, inHand: !p.out, folded: false, allIn: false, acted: false, canRaise: true, act: null, won: 0, best: null });
  });
  s.deck = C.shuffledDeck();
  s.board = []; s.pots = []; s.showdown = null; s.street = 'preflop'; s.nextAt = null; s.lastAction = null;
  // Blinds. Heads-up: the button is the small blind and acts first before the flop.
  const heads = live.length === 2;
  const sbSeat = heads ? s.button : nextFrom(s, s.button, (q) => !s.p[q].out);
  const bbSeat = nextFrom(s, sbSeat, (q) => !s.p[q].out);
  s.sbSeat = sbSeat; s.bbSeat = bbSeat;
  postBlind(s, sbSeat, s.sb, 'small blind');
  postBlind(s, bbSeat, s.bb, 'big blind');
  // Two cards each, one at a time from the left of the button.
  for (let r = 0; r < 2; r++) {
    let q = s.button;
    // One card per player still in, so busted seats don't hand extra cards around.
    const dealt = s.seats.filter((x) => s.p[x].inHand).length;
    for (let k = 0; k < dealt; k++) { q = nextFrom(s, q, (x) => s.p[x].inHand); if (q) s.p[q].hole.push(s.deck.shift()); }
  }
  s.seats.forEach((pid) => { s.p[pid].hole = C.sortHand(s.p[pid].hole); });
  s.cur = Math.max(s.p[sbSeat].bet, s.p[bbSeat].bet);
  s.minRaise = s.bb;
  log(s, 'Hand ' + s.hand + '. ' + nameOf(s, s.button) + ' has the button. Blinds ' + fmt(s.sb) + ' / ' + fmt(s.bb) + '.');
  s.turn = null;
  setTurn(s, ctx, nextFrom(s, bbSeat, (q) => canAct(s, q)), true);
}
function postBlind(s, pid, amt, what) {
  const p = s.p[pid];
  const pay = Math.min(amt, p.chips);
  p.chips -= pay; p.bet += pay; p.total += pay;
  if (p.chips === 0) p.allIn = true;
  p.act = what === 'small blind' ? 'SB' : 'BB';
}

function setTurn(s, ctx, pid, freshRound) {
  // Nobody left who can act (or only one and they have already matched): run it out.
  const actors = s.seats.filter((q) => canAct(s, q));
  if (inHand(s).length <= 1) { awardFold(s, ctx); return; }
  const needs = actors.filter((q) => !s.p[q].acted || s.p[q].bet < s.cur);
  if (!needs.length || !pid) { endStreet(s, ctx); return; }
  if (!needs.includes(pid)) pid = nextFrom(s, pid, (q) => needs.includes(q)) || needs[0];
  s.turn = pid;
  s.turnEnds = s.clock ? Date.now() + s.clock * 1000 : null;
  if (s.clock) ctx.setTimer('clock', s.clock * 1000, (st, c) => { if (st.turn === pid && st.phase === 'play') { log(st, nameOf(st, pid) + ' ran out of time.', 'warn'); autoAct(st, c, pid); } });
  else ctx.clearTimer('clock');
}

function endStreet(s, ctx) {
  ctx.clearTimer('clock');
  s.turn = null; s.turnEnds = null;
  s.seats.forEach((pid) => { const p = s.p[pid]; p.bet = 0; p.acted = false; p.canRaise = true; if (p.inHand && !p.folded && !p.allIn) p.act = null; });
  s.cur = 0; s.minRaise = s.bb;
  if (s.street === 'river') { showdown(s, ctx); return; }
  const next = { preflop: 'flop', flop: 'turn', turn: 'river' }[s.street];
  s.street = next;
  s.deck.shift(); // burn
  const n = next === 'flop' ? 3 : 1;
  for (let i = 0; i < n; i++) s.board.push(s.deck.shift());
  log(s, (next === 'flop' ? 'Flop: ' : next === 'turn' ? 'Turn: ' : 'River: ') + s.board.slice(-n).map(C.label).join(' '));
  const actors = s.seats.filter((q) => canAct(s, q));
  if (actors.length <= 1) {
    // Everyone (or all but one) is all in: deal the rest with a pause per street.
    s.runout = true;
    s.nextAt = Date.now() + T(ctx, STREET_MS);
    ctx.setTimer('next', T(ctx, STREET_MS), (st, c) => { if (st.phase === 'play' && st.runout) endStreet(st, c); });
    return;
  }
  setTurn(s, ctx, nextFrom(s, s.button, (q) => canAct(s, q)), true);
}

// Build main pot + side pots from what everyone put in this hand.
function buildPots(s) {
  const contrib = s.seats.map((pid) => ({ pid, amt: s.p[pid].total, live: s.p[pid].inHand && !s.p[pid].folded })).filter((x) => x.amt > 0);
  const levels = [...new Set(contrib.filter((x) => x.live).map((x) => x.amt))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  levels.forEach((lv) => {
    let amt = 0;
    contrib.forEach((x) => { amt += Math.max(0, Math.min(x.amt, lv) - prev); });
    const eligible = contrib.filter((x) => x.live && x.amt >= lv).map((x) => x.pid);
    if (amt > 0) pots.push({ amt, eligible });
    prev = lv;
  });
  // Chips put in above the top live level (folded overbets) go to the last pot.
  const extra = contrib.reduce((a, x) => a + Math.max(0, x.amt - prev), 0);
  if (extra && pots.length) pots[pots.length - 1].amt += extra;
  return pots;
}

function awardFold(s, ctx) {
  ctx.clearTimer('clock');
  const winner = inHand(s)[0];
  const total = pot(s);
  s.p[winner].chips += total;
  s.p[winner].won = total;
  s.turn = null;
  s.showdown = { fold: true, winners: [winner], pots: [{ amt: total, winners: [winner] }], hands: {} };
  log(s, nameOf(s, winner) + ' wins ' + fmt(total) + ' (everyone else folded).', 'score');
  event(s, winner, 'Takes the pot: ' + fmt(total), 'win');
  afterHand(s, ctx, FOLDWIN_MS);
}

function showdown(s, ctx) {
  s.street = 'showdown';
  s.runout = false;
  const live = inHand(s);
  const hands = {};
  live.forEach((pid) => { hands[pid] = best(s.p[pid].hole.concat(s.board)); });
  const pots = buildPots(s);
  const results = [];
  pots.forEach((pt, i) => {
    let top = null;
    pt.eligible.forEach((pid) => { if (!top || cmp(hands[pid].score, hands[top[0]].score) > 0) top = [pid]; else if (cmp(hands[pid].score, hands[top[0]].score) === 0) top.push(pid); });
    // Split: odd chips go to the first winner left of the button.
    const ordered = s.seats.slice(s.seats.indexOf(s.button) + 1).concat(s.seats.slice(0, s.seats.indexOf(s.button) + 1)).filter((q) => top.includes(q));
    const share = Math.floor(pt.amt / ordered.length);
    let odd = pt.amt - share * ordered.length;
    ordered.forEach((pid) => { const w = share + (odd-- > 0 ? 1 : 0); s.p[pid].chips += w; s.p[pid].won += w; });
    results.push({ amt: pt.amt, winners: ordered, side: i > 0, back: pt.eligible.length === 1 });
    if (pt.eligible.length === 1 && i > 0) { log(s, nameOf(s, ordered[0]) + ' gets back ' + fmt(pt.amt) + ' nobody called.'); return; }
    log(s, ordered.map((q) => nameOf(s, q)).join(' and ') + (ordered.length > 1 ? ' split ' : ' wins ') + (i ? 'a side pot of ' : '') + fmt(pt.amt) + ' with ' + hands[ordered[0]].name.toLowerCase() + '.', 'score');
  });
  const winners = [...new Set(results.filter((r) => !r.back || results.length === 1).flatMap((r) => r.winners))];
  s.showdown = { fold: false, winners, pots: results.filter((r) => !r.back || results.length === 1), hands: Object.fromEntries(Object.entries(hands).map(([pid, h]) => [pid, { name: h.name, cards: h.cards, cat: h.score[0] }])) };
  winners.forEach((w) => event(s, w, hands[w].name, 'win'));
  afterHand(s, ctx, SHOWDOWN_MS);
}

function afterHand(s, ctx, ms) {
  s.turn = null; s.turnEnds = null;
  // Busted players are out; remember the order for the final standings.
  s.seats.forEach((pid) => {
    const p = s.p[pid];
    if (!p.out && p.chips <= 0) { p.out = true; s.bustOrder.push(pid); log(s, nameOf(s, pid) + ' is out of chips.', 'warn'); event(s, pid, 'Out of chips', 'bust'); }
  });
  const done = alive(s).length < 2 || (s.length && s.hand >= s.length);
  s.nextAt = Date.now() + T(ctx, ms);
  ctx.setTimer('next', T(ctx, ms), (st, c) => { if (done) finish(st, c); else newHand(st, c); });
}

function finish(s, ctx) {
  ctx.clearTimer('next'); ctx.clearTimer('clock');
  s.phase = 'over';
  s.turn = null;
  const standing = s.seats.filter((pid) => !s.p[pid].out).sort((a, b) => s.p[b].chips - s.p[a].chips);
  const order = standing.concat(s.bustOrder.slice().reverse()).concat(s.seats.filter((pid) => s.p[pid].out && !s.bustOrder.includes(pid)));
  const topChips = s.p[order[0]].chips;
  const winners = standing.filter((pid) => s.p[pid].chips === topChips);
  s.result = { order, winners };
  log(s, winners.map((w) => nameOf(s, w)).join(' and ') + ' win' + (winners.length > 1 ? '' : 's') + ' the game!', 'win');
  ctx.win(winners.filter((pid) => ctx.players.some((p) => p.id === pid)));
}

// ---------------------------------------------------------------- betting
function doAct(s, ctx, pid, kind, to) {
  const p = s.p[pid];
  const owe = s.cur - p.bet;
  if (kind === 'fold') {
    p.folded = true; p.act = 'Fold';
    log(s, nameOf(s, pid) + ' folds.');
  } else if (kind === 'check') {
    if (owe > 0) ctx.fail('You need to call ' + fmt(owe) + ' or fold.');
    p.act = 'Check';
    log(s, nameOf(s, pid) + ' checks.');
  } else if (kind === 'call') {
    if (owe <= 0) { p.act = 'Check'; log(s, nameOf(s, pid) + ' checks.'); }
    else {
      const pay = Math.min(owe, p.chips);
      p.chips -= pay; p.bet += pay; p.total += pay;
      if (!p.chips) p.allIn = true;
      p.act = p.allIn ? 'All in' : 'Call';
      log(s, nameOf(s, pid) + (p.allIn ? ' calls all in for ' : ' calls ') + fmt(pay) + '.');
    }
  } else if (kind === 'raise' || kind === 'allin') {
    const max = p.bet + p.chips;
    let target = kind === 'allin' ? max : Math.floor(Number(to));
    if (!Number.isFinite(target)) ctx.fail('Pick an amount.');
    target = Math.min(target, max);
    if (target <= s.cur) {
      if (kind === 'allin' || target === max) return doAct(s, ctx, pid, 'call');
      ctx.fail('Raise to more than ' + fmt(s.cur) + '.');
    }
    if (!p.canRaise) ctx.fail('You can only call or fold here.');
    const full = target - s.cur >= s.minRaise;
    if (!full && target < max) ctx.fail('Minimum is ' + fmt(s.cur + s.minRaise) + '.');
    const pay = target - p.bet;
    p.chips -= pay; p.bet = target; p.total += pay;
    if (!p.chips) p.allIn = true;
    const was = s.cur;
    s.cur = target;
    const opened = was === 0;
    if (full) s.minRaise = target - was;
    p.act = p.allIn ? 'All in' : opened ? 'Bet' : 'Raise';
    log(s, nameOf(s, pid) + (p.allIn ? ' goes all in for ' + fmt(target) : opened ? ' bets ' + fmt(target) : ' raises to ' + fmt(target)) + '.', 'bet');
    if (p.allIn) event(s, pid, 'All in!', 'allin');
    // Everyone else must answer. A short all-in does not reopen raising for
    // players who already acted.
    s.seats.forEach((q) => {
      if (q === pid || !canAct(s, q)) return;
      const o = s.p[q];
      if (full) o.canRaise = true; else if (o.acted) o.canRaise = false;
      o.acted = false;
    });
  }
  p.acted = true;
  s.lastAction = { pid, act: p.act, n: ++s.seqId };
  if (kind === 'fold' && inHand(s).length <= 1) { awardFold(s, ctx); return; }
  setTurn(s, ctx, nextFrom(s, pid, (q) => canAct(s, q)));
}

function autoAct(s, ctx, pid) {
  const p = s.p[pid];
  doAct(s, ctx, pid, s.cur - p.bet > 0 ? 'fold' : 'check');
}

// ---------------------------------------------------------------- away
function armAway(ctx) { if (ctx && ctx.setTimer) ctx.setTimer('away', AWAY_TICK, awayTick); }
function offline(ctx, pid) { const cp = ctx.players.find((x) => x.id === pid); return !cp || (!cp.connected && !cp.bot); }
function awayTick(s, ctx) {
  if (s.phase === 'over') return;
  armAway(ctx);
  const pid = s.turn;
  if (!pid || !offline(ctx, pid)) { s.away = null; return; }
  if (!s.away || s.away.pid !== pid) { s.away = { pid, since: Date.now() }; return; }
  if (Date.now() - s.away.since < AWAY_MS) return;
  s.away = null;
  log(s, nameOf(s, pid) + ' is away: ' + (s.cur - s.p[pid].bet > 0 ? 'fold.' : 'check.'), 'warn');
  autoAct(s, ctx, pid);
}

// ---------------------------------------------------------------- actions
function myTurn(s, actor, ctx) {
  if (s.phase !== 'play') ctx.fail('The game is over.');
  if (!s.p[actor.id]) ctx.fail('You are watching this game.');
  if (s.turn !== actor.id) ctx.fail(s.turn ? 'It is ' + nameOf(s, s.turn) + "'s turn." : 'Wait for the next hand.');
}
const actions = {
  fold(s, actor, m, ctx) { myTurn(s, actor, ctx); doAct(s, ctx, actor.id, 'fold'); },
  check(s, actor, m, ctx) { myTurn(s, actor, ctx); doAct(s, ctx, actor.id, 'check'); },
  call(s, actor, m, ctx) { myTurn(s, actor, ctx); doAct(s, ctx, actor.id, 'call'); },
  raise(s, actor, m, ctx) { myTurn(s, actor, ctx); doAct(s, ctx, actor.id, 'raise', m.to); },
  allin(s, actor, m, ctx) { myTurn(s, actor, ctx); doAct(s, ctx, actor.id, 'allin'); },
  // Show your cards after everyone folded to you (just for fun).
  show(s, actor, m, ctx) {
    if (!s.showdown || !s.showdown.fold || !s.showdown.winners.includes(actor.id)) ctx.fail('Nothing to show.');
    s.showdown.shown = s.p[actor.id].hole.slice();
  },
  next(s, actor, m, ctx) {
    if (!actor.isController) ctx.fail('Only the host can skip ahead.');
    if (s.phase === 'play' && s.showdown && s.nextAt) {
      ctx.clearTimer('next');
      if (alive(s).length < 2 || (s.length && s.hand >= s.length)) finish(s, ctx); else newHand(s, ctx);
    } else if (s.phase === 'play' && s.runout) { ctx.clearTimer('next'); endStreet(s, ctx); }
  }
};

// ---------------------------------------------------------------- bots
function preflopStrength(hole) {
  const [a, b] = hole.map(hi).sort((x, y) => y - x);
  let v = a + b;
  if (a === b) v += 14 + a;
  if (hole[0][1] === hole[1][1]) v += 3;
  if (a - b === 1) v += 2;
  return v; // ~5 (72o) .. 56 (AA)
}
function bot(s, pid) {
  if (s.phase !== 'play' || s.turn !== pid) return null;
  const p = s.p[pid];
  const owe = s.cur - p.bet;
  const potNow = pot(s);
  let str;
  if (!s.board.length) str = Math.min(1, preflopStrength(p.hole) / 40);
  else {
    const h = best(p.hole.concat(s.board));
    const boardOnly = s.board.length >= 5 ? best(s.board).score[0] : 0;
    str = Math.min(1, (h.score[0] - (h.score[0] === boardOnly ? 0.8 : 0)) / 4 + 0.15 + (h.score[0] === 1 && h.score[1] >= 11 ? 0.15 : 0));
  }
  const r = Math.random();
  const price = owe / Math.max(1, potNow + owe);
  if (owe > 0 && str < price + 0.12 && r > 0.15) return { type: 'fold' };
  if (str > 0.7 && r < 0.6 && p.canRaise && p.chips > owe) {
    const to = Math.min(p.bet + p.chips, Math.max(s.cur + s.minRaise, s.cur + Math.round(potNow * (0.5 + r) / s.sb) * s.sb));
    return { type: 'raise', to };
  }
  if (owe > 0) return { type: 'call' };
  if (str > 0.5 && r < 0.3 && p.canRaise && p.chips > s.bb) return { type: 'raise', to: Math.min(p.bet + p.chips, Math.max(s.cur + s.minRaise, s.cur + Math.round(potNow * 0.6 / s.sb) * s.sb)) };
  return { type: 'check' };
}

// ---------------------------------------------------------------- players coming and going
function playerJoined() {}
function playerLeft(s, pid, ctx) {
  const p = s.p[pid];
  if (!p || s.phase === 'over') return;
  const wasTurn = s.turn === pid;
  if (p.inHand && !p.folded) { p.folded = true; p.act = 'Left'; }
  p.out = true;
  if (!s.bustOrder.includes(pid)) s.bustOrder.push(pid);
  log(s, nameOf(s, pid) + ' left the table.', 'warn');
  if (s.showdown) return;
  if (inHand(s).length <= 1) { awardFold(s, ctx); return; }
  if (wasTurn) setTurn(s, ctx, nextFrom(s, pid, (q) => canAct(s, q)));
}

// ---------------------------------------------------------------- views
function view(s, viewer, ctx) {
  const sd = s.showdown;
  const players = s.seats.map((pid) => {
    const p = s.p[pid];
    const cp = ctx.players.find((x) => x.id === pid) || {};
    const showCards = sd && !sd.fold && sd.hands[pid] ? p.hole : sd && sd.fold && sd.shown && sd.winners.includes(pid) ? sd.shown : null;
    return {
      id: pid, name: p.name, color: cp.color, emoji: cp.emoji, connected: cp.connected !== false,
      chips: p.chips, bet: p.bet, total: p.total, inHand: p.inHand, folded: p.folded, allIn: p.allIn, out: p.out, act: p.act,
      cards: p.inHand && !p.folded ? p.hole.length : 0,
      shown: showCards, won: p.won,
      hand: sd && sd.hands[pid] ? sd.hands[pid] : null,
      button: s.button === pid, sb: s.sbSeat === pid, bb: s.bbSeat === pid
    };
  });
  const out = {
    // 'showdown' between hands (the server keeps phase 'play' until the game ends).
    phase: s.phase === 'play' && sd ? 'showdown' : s.phase, street: s.street, hand: s.hand, table: s.table,
    board: s.board, pot: pot(s), cur: s.cur, sb: s.sb, bb: s.bb, level: s.level, rise: s.rise, length: s.length,
    players, turn: s.turn, turnEnds: s.turnEnds, button: s.button,
    showdown: sd ? { fold: sd.fold, winners: sd.winners, pots: sd.pots } : null,
    // Side pots only show once someone is all in. A pot only one player can
    // win is an unanswered bet, not a side pot, so it is left out.
    pots: s.phase === 'play' && !sd && s.seats.some((pid) => s.p[pid].allIn && !s.p[pid].folded) ? buildPots(s).filter((x) => x.eligible.length > 1).map((x) => ({ amt: x.amt, n: x.eligible.length })) : [],
    lastAction: s.lastAction,
    events: s.events.slice(-4), log: s.log.slice(-8),
    away: s.away ? { pid: s.away.pid, autoAt: s.away.since + AWAY_MS } : null,
    nextAt: s.nextAt, now: Date.now(), result: s.result
  };
  const p = viewer && !viewer.isScreen ? s.p[viewer.id] : null;
  if (p) {
    const me = { seated: true, id: viewer.id, hole: p.hole, chips: p.chips, bet: p.bet, folded: p.folded, out: p.out, inHand: p.inHand, allIn: p.allIn };
    if (p.inHand && !p.folded && p.hole.length) {
      if (s.board.length) me.best = best(p.hole.concat(s.board)).name;
      else if (p.hole[0][0] === p.hole[1][0]) me.best = 'Pocket ' + plural(hi(p.hole[0])).toLowerCase();
      else me.best = p.hole[0][1] === p.hole[1][1] ? 'Suited' : '';
    }
    if (s.turn === viewer.id) {
      const owe = Math.min(s.cur - p.bet, p.chips);
      const max = p.bet + p.chips;
      me.myTurn = true;
      me.owe = owe;
      me.canCheck = s.cur - p.bet <= 0;
      me.canRaise = p.canRaise && max > s.cur;
      me.minTo = Math.min(max, s.cur + s.minRaise);
      me.maxTo = max;
      me.potTo = Math.min(max, s.cur + Math.max(s.minRaise, pot(s) + owe));
    }
    out.me = me;
  } else out.me = { seated: false };
  return out;
}

// The host can switch the table look mid-game (live setting).
function liveSetting(state, key, value) { if (key === 'table') state.table = value; return state; }

module.exports = { meta, settings, setup, actions, view, bot, playerJoined, playerLeft, liveSetting, _test: { rank5, best, cmp, buildPots, awayTick, AWAY_MS, handName } };
