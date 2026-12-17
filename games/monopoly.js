// Monopoly: the classic property-trading board game, with the
// bank run by the server so nobody has to be the banker. 40 spaces, the
// standard board with the standard names. Money rules: players start with
// $1,500. GO pays $200. Standard rules: houses on full sets, build and sell
// evenly, mortgage for half the price (lift it for 110%), no rent on a
// mortgaged deed, Jail with three tries at doubles. Bankruptcy eliminates
// you; last player standing wins. Optional: a turn limit (richest wins),
// the Free Parking jackpot (taxes and fines feed a pot the next player on
// Free Parking scoops) and a GO bonus ($400 for landing exactly on GO).
// Comeback mechanics (losing should still be fun): Comeback Cash cards that
// pay the poorest player, Rent Holiday cards, birthday / lottery windfall
// cards. Houses sell back for half price and deeds can be mortgaged, so a
// broke player can always raise cash before going under (the server does it
// for them, cheapest loss first, when a debt is due).
const { shuffle } = require('./_util');
const { THEMES, getTheme } = require('./data/monopoly-themes');

const meta = {
  id: 'monopoly',
  name: 'Monopoly',
  emoji: '🎩',
  tagline: 'Buy it all. Bankrupt your friends.',
  desc: 'The classic property game, bank included. Roll, buy streets, build houses, charge rent, trade your way to a monopoly, and watch out for Jail.',
  min: 2,
  max: 8,
  color: '#e0363c',
  board3d: true, // Settings shows "3D board on the TV" (public/games/monopoly3d.js)
  board3dDefault: true, // the TV opens on the 3D board; Settings can switch back to 2D
  board3dHelp: 'Real 3D board. The camera follows each token and the dice roll on the table.',
  liveMotion: true, // the Look sheet can change Motion during a game (setMotion below)
  howTo: [
    'Everyone starts with $1,500. Roll on your phone, your token moves on the TV.',
    'Land on an unowned street to buy it. Pass, and everyone bids on it in a quick auction. Land on someone else’s to pay rent. Rent doubles if they own the whole colour set.',
    'Own a full colour set to build houses, then hotels. Build evenly. The bank has only 32 houses and 12 hotels. Railroads and utilities pay by how many you own.',
    'Chance and Community Chest cards can save you. Comeback Cash pays the poorest player, and Rent Holiday makes your next rent free.',
    'Short on cash? Sell houses back or mortgage a deed for half its price. No rent is paid on a mortgaged deed.',
    'Free Parking jackpot (optional): taxes and fines feed a pot. Land on Free Parking to take it all.',
    'Go broke and you are out. Last player standing wins (or the richest, if you set a round limit).'
  ]
};

const RANDOM_BOARD = 'random';
const boardOptions = THEMES.map((t) => ({ value: t.id, label: t.emoji + ' ' + t.label, hidden: t.id === 'space' || undefined }));
const randomBoards = boardOptions.filter((o) => !o.hidden).map((o) => o.value);

const settings = [
  { key: 'theme', label: 'Board', tv: true, live: true, type: 'select', default: 'classic',
    options: [...boardOptions, { value: RANDOM_BOARD, label: '🎲 Random Board', startOnly: true }],
    help: 'Random Board picks a visible edition each time a new game starts.' },
  { key: 'length', label: 'Round limit', tv: true, type: 'select', default: 0, options: [
    { value: 0, label: 'No limit · play to the last player' },
    { value: 15, label: 'Quick · 15 rounds' },
    { value: 25, label: 'Standard · 25 rounds' },
    { value: 40, label: 'Long · 40 rounds' }
  ], help: 'A round is one turn for every player. With a limit, the richest player (cash + deeds + houses) wins when it runs out.' },
  { key: 'jackpot', label: 'Free Parking jackpot', type: 'toggle', default: false, help: 'House rule: taxes and fines go into a pot on Free Parking instead of the bank. Land there to take it all.' },
  { key: 'goBonus', label: 'GO bonus', type: 'toggle', default: false, help: 'House rule: land exactly on GO to collect $400 instead of $200.' },
  { key: 'auction', label: 'Auctions', type: 'toggle', default: true, help: 'Real rule: when a player passes on a deed, everyone bids on it from their phone. Turn off to leave passed deeds with the bank.' },
  { key: 'houseLimit', label: 'Limited houses', type: 'toggle', default: true, help: 'Real rule: the bank has 32 houses and 12 hotels. When they run out, nobody can build until some are sold back.' },
  { key: 'motion', label: 'Motion', tv: true, type: 'select', default: 'full', options: [
    { value: 'full', label: 'Full · pieces walk, dice roll' },
    { value: 'quick', label: 'Quick · faster moves' },
    { value: 'off', label: 'Off · pieces jump straight there' }
  ], help: 'How much moves on the TV: pieces walking square by square, rolling dice, cards and cash flying. Off is easiest on an old TV.' }
];

// Motion on the TV: full, quick or off. Old rooms sent walk: 'fast'.
function motionOf(set) {
  const m = set && set.motion;
  if (m === 'full' || m === 'quick' || m === 'off') return m;
  return set && set.walk === 'fast' ? 'quick' : 'full';
}

const START_MONEY = 1500;
const GO_MONEY = 200;
const JAIL_FINE = 50;
const JAIL_POS = 10;

// ---------------------------------------------------------------- board
// rent: [base, 1 house, 2, 3, 4, hotel]. houseCost: price of one house/hotel.
function prop(name, color, price, rent, houseCost) {
  return { type: 'property', name, color, price, rent, houseCost };
}
const BOARD = [
  { type: 'go', name: 'GO' },
  prop('Mediterranean Avenue', 'brown', 60, [2, 10, 30, 90, 160, 250], 50),
  { type: 'chest', name: 'Community Chest' },
  prop('Baltic Avenue', 'brown', 60, [4, 20, 60, 180, 320, 450], 50),
  { type: 'tax', name: 'Income Tax', tax: 200 },
  { type: 'station', name: 'Reading Railroad', price: 200 },
  prop('Oriental Avenue', 'lightblue', 100, [6, 30, 90, 270, 400, 550], 50),
  { type: 'chance', name: 'Chance' },
  prop('Vermont Avenue', 'lightblue', 100, [6, 30, 90, 270, 400, 550], 50),
  prop('Connecticut Avenue', 'lightblue', 120, [8, 40, 100, 300, 450, 600], 50),
  { type: 'jail', name: 'Just Visiting' },
  prop('St. Charles Place', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  { type: 'utility', name: 'Electric Company', price: 150 },
  prop('States Avenue', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  prop('Virginia Avenue', 'pink', 160, [12, 60, 180, 500, 700, 900], 100),
  { type: 'station', name: 'Pennsylvania Railroad', price: 200 },
  prop('St. James Place', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  { type: 'chest', name: 'Community Chest' },
  prop('Tennessee Avenue', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  prop('New York Avenue', 'orange', 200, [16, 80, 220, 600, 800, 1000], 100),
  { type: 'free', name: 'Free Parking' },
  prop('Kentucky Avenue', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  { type: 'chance', name: 'Chance' },
  prop('Indiana Avenue', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  prop('Illinois Avenue', 'red', 240, [20, 100, 300, 750, 925, 1100], 150),
  { type: 'station', name: 'B&O Railroad', price: 200 },
  prop('Atlantic Avenue', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  prop('Ventnor Avenue', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  { type: 'utility', name: 'Water Works', price: 150 },
  prop('Marvin Gardens', 'yellow', 280, [24, 120, 360, 850, 1025, 1200], 150),
  { type: 'gotojail', name: 'Go To Jail' },
  prop('Pacific Avenue', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  prop('North Carolina Avenue', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  { type: 'chest', name: 'Community Chest' },
  prop('Pennsylvania Avenue', 'green', 320, [28, 150, 450, 1000, 1200, 1400], 200),
  { type: 'station', name: 'Short Line', price: 200 },
  { type: 'chance', name: 'Chance' },
  prop('Park Place', 'darkblue', 350, [35, 175, 500, 1100, 1300, 1500], 200),
  { type: 'tax', name: 'Luxury Tax', tax: 100 },
  prop('Boardwalk', 'darkblue', 400, [50, 200, 600, 1400, 1700, 2000], 200)
];
const GROUPS = {
  brown: [1, 3], lightblue: [6, 8, 9], pink: [11, 13, 14], orange: [16, 18, 19],
  red: [21, 23, 24], yellow: [26, 27, 29], green: [31, 32, 34], darkblue: [37, 39]
};
const STATIONS = [5, 15, 25, 35];
const UTILITIES = [12, 28];
const GROUP_OF = {};
Object.keys(GROUPS).forEach((g) => GROUPS[g].forEach((i) => { GROUP_OF[i] = g; }));
const COLOR_HEX = {
  brown: '#8a5a34', lightblue: '#7ec8e3', pink: '#e58bb1', orange: '#f5891f',
  red: '#e0363c', yellow: '#ffd84d', green: '#3aa35a', darkblue: '#2f4a8a'
};

// ---------------------------------------------------------------- cards
// effect: go | jail | pay (to the bank, or the pot with the jackpot on) | collect (from bank) | payall | collectall
// | station | utility | back | jailfree | holiday | poorest (bank pays poorest)
const CHANCE = [
  { id: 'c1', t: 'go', text: 'Advance to GO. Collect $200.' },
  { id: 'c2', t: 'jail', text: 'Busted sneaking snacks into the cinema. Go straight to Jail.' },
  { id: 'c3', t: 'pay', amt: 50, text: 'You threw a party and forgot the snacks. Pay $50.' },
  { id: 'c4', t: 'collect', amt: 100, text: 'Your meme went viral. The bank pays you $100.' },
  { id: 'c5', t: 'collect', amt: 50, text: 'Bank pays you a $50 dividend. Treat yourself.' },
  { id: 'c6', t: 'station', text: 'Advance to the nearest Station. If owned, pay double rent.' },
  { id: 'c7', t: 'utility', text: 'Advance to the nearest Utility. If owned, pay 10× the dice roll.' },
  { id: 'c8', t: 'payall', amt: 25, text: 'Pizza for everyone! Pay each player $25.' },
  { id: 'c9', t: 'collectall', amt: 25, text: 'It is your birthday! Collect $25 from each player.' },
  { id: 'c10', t: 'jailfree', text: 'Get Out of Jail Free! Keep this card for a rainy day.' },
  { id: 'c11', t: 'back', n: 3, text: 'You took a wrong turn. Go back 3 spaces.' },
  { id: 'c12', t: 'lottery', amt: 150, text: 'You won the snack lottery! Collect $150.' },
  { id: 'c13', t: 'poorest', amt: 100, text: 'Underdog bonus! The poorest player collects $100 from the bank.' },
  { id: 'c14', t: 'holiday', text: 'Rent Holiday! The next rent you owe is free.' },
  { id: 'c15', t: 'collect', amt: 75, text: 'You sold your old board games. Collect $75.' },
  { id: 'c16', t: 'pay', amt: 75, text: 'Your phone fell in the pool. Pay $75 for repairs.' }
];
const CHEST = [
  { id: 'k1', t: 'collect', amt: 100, text: 'Holiday fund matures. Collect $100.' },
  { id: 'k2', t: 'pay', amt: 50, text: 'Doctor fee. Pay $50.' },
  { id: 'k3', t: 'jailfree', text: 'Get Out of Jail Free! Keep this card for a rainy day.' },
  { id: 'k4', t: 'poorest', amt: 150, text: 'Comeback Cash! The poorest player collects $150 from the bank.' },
  { id: 'k5', t: 'collectall', amt: 20, text: 'It is your birthday! Collect $20 from each player.' },
  { id: 'k6', t: 'collect', amt: 75, text: 'Tax refund! Collect $75.' },
  { id: 'k7', t: 'holiday', text: 'Rent Holiday! The next rent you owe is free.' },
  { id: 'k8', t: 'payall', amt: 10, text: 'You owe everyone a coffee. Pay each player $10.' },
  { id: 'k9', t: 'collect', amt: 25, text: 'You found $25 in an old jacket.' },
  { id: 'k10', t: 'pay', amt: 100, text: 'Speeding ticket (in a board game?!). Pay $100.' },
  { id: 'k11', t: 'go', text: 'Advance to GO. Collect $200.' },
  { id: 'k12', t: 'collect', amt: 200, text: 'You won the dance-off. Collect $200!' },
  { id: 'k13', t: 'poorest', amt: 100, text: 'Underdog bonus! The poorest player collects $100 from the bank.' },
  { id: 'k14', t: 'collect', amt: 50, text: 'Garage sale profits. Collect $50.' },
  { id: 'k15', t: 'pay', amt: 25, text: 'Lost a bet on a coin flip. Pay $25.' },
  { id: 'k16', t: 'jail', text: 'Caught double-dipping at the buffet. Go to Jail.' }
];

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const n = ctx.players.length;
  if (n < 2) ctx.fail('Monopoly needs at least 2 players.');
  if (n > meta.max) ctx.fail('Monopoly is for up to ' + meta.max + ' players.');
  const boardChoice = ctx.settings.theme;
  const boardTheme = getTheme(boardChoice === RANDOM_BOARD ? randomBoards[Math.floor(Math.random() * randomBoards.length)] : boardChoice);
  const order = shuffle(ctx.players.map((p) => p.id));
  const players = {};
  order.forEach((pid) => {
    const p = ctx.players.find((x) => x.id === pid);
    players[pid] = { name: p.name, color: p.color, emoji: p.emoji, money: START_MONEY, pos: 0, inJail: false, jailTurns: 0, jailFree: 0, rentHoliday: false, bankrupt: false };
  });
  const state = {
    phase: 'play',
    order, players,
    turnLimit: Number(ctx.settings.length) || 0,
    jackpot: !!ctx.settings.jackpot, goBonus: !!ctx.settings.goBonus,
    useAuction: ctx.settings.auction !== false, houseLimit: ctx.settings.houseLimit !== false,
    motion: motionOf(ctx.settings),
    theme: boardTheme.id,
    names: boardTheme.names.slice(),
    auction: null, auctionSeq: 0,
    turnCount: 0, round: 1, pot: 0, away: null,
    owner: {}, houses: {}, mortgaged: {},
    chanceDeck: shuffle(CHANCE.slice()), chestDeck: shuffle(CHEST.slice()),
    turn: { pid: order[0], step: 'roll', doubles: 0, lastDice: null, pendingBuy: null },
    dice: null, lastCard: null, lastEvent: null,
    trade: null, tradeSeq: 0,
    log: [], logSeq: 0,
    ledger: { created: 0, destroyed: 0 },
    winners: null, winReason: '', stats: null, bestMoment: null
  };
  log(state, 'Game on! ' + players[order[0]].name + ' rolls first. Everyone starts with $' + START_MONEY + '.');
  armAway(ctx);
  return state;
}

// ---------------------------------------------------------------- helpers
function log(state, text, kind) {
  state.log.push({ id: ++state.logSeq, text, kind: kind || 'info' });
  if (state.log.length > 40) state.log = state.log.slice(-40);
}
const alive = (s) => s.order.filter((pid) => !s.players[pid].bankrupt);
const nameOf = (s, pid) => (s.players[pid] ? s.players[pid].name : 'Someone');
// A board space with the theme's name (prices and rules are always BOARD's).
const sq = (s, i) => (s.names && s.names[i] && s.names[i] !== BOARD[i].name ? Object.assign({}, BOARD[i], { name: s.names[i] }) : BOARD[i]);
const jailName = (s) => getTheme(s.theme).jailName;
const isTurn = (s, pid) => s.phase === 'play' && s.turn.pid === pid && !s.players[pid].bankrupt;
// Money ledger: every dollar the bank creates or destroys is recorded, so
// total cash + pot + destroyed - created always equals START_MONEY * players.
function bankPay(s, pid, amt, why) {
  s.players[pid].money += amt;
  s.ledger.created += amt;
  if (why) log(s, nameOf(s, pid) + ' ' + why + ' (+$' + amt + ').', /\bGO\b/.test(why) ? 'go' : 'money');
}
function bankTake(s, pid, amt, why) {
  s.players[pid].money -= amt;
  s.ledger.destroyed += amt;
  if (why) log(s, nameOf(s, pid) + ' ' + why + ' (−$' + amt + ').', 'money');
}
function transfer(s, from, to, amt) {
  s.players[from].money -= amt;
  s.players[to].money += amt;
}
function toPot(s, pid, amt, why) {
  if (!s.jackpot) { bankTake(s, pid, amt, why ? 'paid ' + why : ''); return; }
  s.players[pid].money -= amt;
  s.pot += amt;
  if (why) log(s, nameOf(s, pid) + ' paid ' + why + ' ($' + amt + ' into the Free Parking pot).', 'money');
}
function ownedProps(s, pid) {
  return Object.keys(s.owner).map(Number).filter((i) => s.owner[i] === pid);
}
function groupOwned(s, pid, group) {
  return GROUPS[group].every((i) => s.owner[i] === pid);
}
function fullGroups(s, pid) {
  return Object.keys(GROUPS).filter((g) => groupOwned(s, pid, g));
}
const mortgageValue = (i) => Math.floor((BOARD[i].price || 0) / 2);
const liftCost = (i) => Math.ceil(mortgageValue(i) * 1.1);
function propValue(s, pid) {
  let v = 0;
  ownedProps(s, pid).forEach((i) => {
    v += s.mortgaged[i] ? mortgageValue(i) : (BOARD[i].price || 0);
    v += (s.houses[i] || 0) * (BOARD[i].houseCost || 0) / 2;
  });
  return v;
}
function netWorth(s, pid) {
  return s.players[pid].money + propValue(s, pid);
}
function poorestAlive(s) {
  const list = alive(s);
  if (!list.length) return null;
  return list.reduce((a, b) => (netWorth(s, b) < netWorth(s, a) ? b : a));
}
// The real box has 32 houses and 12 hotels. A hotel hands its 4 houses back.
const HOUSES = 32;
const HOTELS = 12;
function bankStock(s) {
  let h = 0, H = 0;
  Object.keys(s.houses).forEach((i) => { const n = s.houses[i] || 0; if (n >= 5) H += 1; else h += n; });
  return { houses: HOUSES - h, hotels: HOTELS - H };
}
// Sell one building level on a street back to the bank for half price.
// Breaking a hotel needs 4 houses from the bank; when it has fewer, the
// street drops to as many houses as the bank can give (the real rule).
function sellLevel(s, idx) {
  const h = s.houses[idx] || 0;
  let to = h - 1;
  if (h === 5 && s.houseLimit) to = Math.min(4, Math.max(0, bankStock(s).houses));
  const back = (h - to) * Math.floor((BOARD[idx].houseCost || 0) / 2);
  if (to > 0) s.houses[idx] = to; else delete s.houses[idx];
  return { wasHotel: h === 5, to, back };
}
function rentFor(s, idx, diceTotal) {
  const sp = BOARD[idx];
  const owner = s.owner[idx];
  if (sp.type === 'station') {
    const n = STATIONS.filter((i) => s.owner[i] === owner && !s.mortgaged[i]).length || 1;
    return 25 * Math.pow(2, n - 1);
  }
  if (sp.type === 'utility') {
    const n = UTILITIES.filter((i) => s.owner[i] === owner && !s.mortgaged[i]).length || 1;
    return diceTotal * (n >= 2 ? 10 : 4);
  }
  const h = s.houses[idx] || 0;
  if (h > 0) return sp.rent[h];
  return groupOwned(s, owner, GROUP_OF[idx]) ? sp.rent[0] * 2 : sp.rent[0];
}
// Sell houses (half price back from the bank) until the player can pay amt,
// or there is nothing left to sell. Returns true when they can now pay.
function raiseCash(s, pid, amt) {
  const p = s.players[pid];
  while (p.money < amt) {
    const withHouses = ownedProps(s, pid).filter((i) => (s.houses[i] || 0) > 0);
    if (!withHouses.length) {
      // No buildings left: mortgage deeds, loners before set pieces,
      // cheapest first, so the player keeps their best earners longest.
      const free = ownedProps(s, pid).filter((i) => !s.mortgaged[i]);
      if (!free.length) return false;
      const inSet = (i) => (GROUP_OF[i] && groupOwned(s, pid, GROUP_OF[i]) ? 1 : 0);
      free.sort((a, b) => inSet(a) - inSet(b) || (BOARD[a].price || 0) - (BOARD[b].price || 0));
      const idx = free[0];
      s.mortgaged[idx] = true;
      bankPay(s, pid, mortgageValue(idx), 'mortgaged ' + sq(s, idx).name);
      continue;
    }
    // Sell from the most-built property first (keeps buildings even).
    withHouses.sort((a, b) => (s.houses[b] || 0) - (s.houses[a] || 0));
    const idx = withHouses[0];
    const r = sellLevel(s, idx);
    bankPay(s, pid, r.back, 'sold a ' + (r.wasHotel ? 'hotel' : 'house') + ' on ' + sq(s, idx).name + (r.wasHotel && r.to < 4 ? ' (the bank had only ' + r.to + ' house' + (r.to === 1 ? '' : 's') + ' to give back)' : ''));
  }
  return true;
}
// Collect a debt. creditor: a player id, 'bank' (money destroyed) or 'pot'.
// Houses are sold first; if still short, the debtor goes bankrupt: whatever
// cash is left goes to the creditor and their properties go to the creditor
// (or back to the bank when the creditor is the bank/pot). Returns true if
// the debtor survived, false if bankrupt.
// A trade stays open across turns so the target can answer on their own
// time. It expires when the offerer's next turn starts, or when either
// side goes bankrupt.
function pruneTrade(s) {
  const tr = s.trade;
  if (!tr) return;
  if (!s.players[tr.from] || !s.players[tr.to] || s.players[tr.from].bankrupt || s.players[tr.to].bankrupt) s.trade = null;
}
// The most cash a player could raise: sell every building, mortgage every deed.
function maxRaise(s, pid) {
  let t = s.players[pid].money;
  ownedProps(s, pid).forEach((i) => {
    t += (s.houses[i] || 0) * Math.floor((BOARD[i].houseCost || 0) / 2);
    if (!s.mortgaged[i]) t += mortgageValue(i);
  });
  return t;
}
// A person at the table (not a bot, phone connected) picks what to sell.
function picksOwnSales(ctx, pid) {
  const cp = ctx && ctx.players && ctx.players.find((x) => x.id === pid);
  return !!cp && !cp.bot && cp.connected !== false;
}
// Short on cash: a person gets a 'debt' step to sell houses or mortgage deeds
// themselves (no auto-mortgage), then pays. Bots and offline phones still sell
// automatically. then = what happens once the debt is paid. Returns true when
// paid, false when bankrupt, 'wait' when the player is now choosing.
function collectDebt(s, pid, creditor, amt, why, ctx, then) {
  const p = s.players[pid];
  if (p.money >= amt) {
    payOut(s, pid, creditor, amt, why);
    return true;
  }
  if (then && picksOwnSales(ctx, pid) && maxRaise(s, pid) >= amt) {
    s.debtSeq = (s.debtSeq || 0) + 1;
    s.debt = { pid, creditor, amt, why, then, seq: s.debtSeq };
    s.turn.step = 'debt';
    const to = creditor === 'bank' || creditor === 'pot' ? 'the bank' : nameOf(s, creditor);
    s.lastEvent = p.name + ' owes ' + to + ' $' + amt + ' and is short. Time to sell or mortgage.';
    log(s, '' + p.name + ' owes $' + amt + ' (' + why + ') but has $' + p.money + '. They pick what to sell or mortgage.', 'warn');
    return 'wait';
  }
  if (!raiseCash(s, pid, amt)) {
    goBroke(s, pid, creditor, why);
    return false;
  }
  payOut(s, pid, creditor, amt, why);
  return true;
}
// Bankrupt: hand over everything left, then the properties.
function goBroke(s, pid, creditor, why) {
  const p = s.players[pid];
  {
    const left = p.money;
    if (left > 0) payOut(s, pid, creditor, left, 'paid what was left');
    p.money = 0;
    p.bankrupt = true;
    if (p.jailFree && creditor !== 'bank' && creditor !== 'pot' && s.players[creditor] && !s.players[creditor].bankrupt) s.players[creditor].jailFree += p.jailFree;
    p.jailFree = 0;
    const props = ownedProps(s, pid);
    props.forEach((i) => {
      if (creditor !== 'bank' && creditor !== 'pot' && s.players[creditor] && !s.players[creditor].bankrupt) s.owner[i] = creditor;
      else { delete s.owner[i]; delete s.mortgaged[i]; }
    });
    log(s, '' + p.name + ' is bankrupt' + (why ? ' (' + why + ')' : '') + '!', 'bankrupt');
    pruneTrade(s);
    if (creditor !== 'bank' && creditor !== 'pot' && s.players[creditor]) {
      log(s, props.length ? p.name + "'s properties go to " + nameOf(s, creditor) + '.' : p.name + ' had no properties to hand over.', 'bankrupt');
    }
  }
}
// The debt is settled (paid by the player, or sold off automatically when
// auto). Then the turn carries on from where the debt stopped it.
function settleDebt(s, ctx, auto) {
  const d = s.debt;
  if (!d) return;
  s.debt = null;
  let cred = d.creditor;
  if (cred !== 'bank' && cred !== 'pot' && (!s.players[cred] || s.players[cred].bankrupt)) cred = 'bank';
  s.turn.step = 'end';
  const ok = s.players[d.pid].money >= d.amt || auto ? collectDebt(s, d.pid, cred, d.amt, d.why) : false;
  if (!ok) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
  runThen(s, ctx, d.then);
}
function runThen(s, ctx, then) {
  const pid = s.turn.pid;
  const p = s.players[pid];
  if (then.k === 'jail') {
    p.inJail = false;
    p.jailTurns = 0;
    log(s, p.name + ' paid the $50 fine and left ' + jailName(s) + '.', 'jail');
    // A new move, so the TV walks the token out of Jail instead of jumping it.
    startMove(s, pid);
    movePlayer(s, ctx, then.total, false);
  } else if (then.k === 'payall') payAllFrom(s, ctx, then.rest, then.amt);
  else afterLanding(s, ctx);
}
// "Pay each player $X": one debt per player, in order, so a short player can stop and sell between them.
function payAllFrom(s, ctx, list, amt) {
  const pid = s.turn.pid;
  for (let k = 0; k < list.length; k++) {
    const o = list[k];
    if (!s.players[o] || s.players[o].bankrupt) continue;
    const r = collectDebt(s, pid, o, amt, 'birthday/pizza payout', ctx, { k: 'payall', rest: list.slice(k + 1), amt });
    if (r === 'wait') return;
    if (!r) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
  }
  afterLanding(s, ctx);
}
function payOut(s, pid, creditor, amt, why) {
  if (creditor === 'bank') bankTake(s, pid, amt, why);
  else if (creditor === 'pot') toPot(s, pid, amt, why);
  else { transfer(s, pid, creditor, amt); if (why) log(s, nameOf(s, pid) + ' paid $' + amt + ' to ' + nameOf(s, creditor) + ' (' + why + ').', /^rent/.test(why) ? 'rent' : 'money'); }
}
// Every token move this turn is kept as legs, so the TV can walk the token
// along the same path: walk = forward step by step, back = backwards, jump = straight there (jail).
function startMove(s, pid) {
  s.lastMove = { pid, from: s.players[pid].pos, to: s.players[pid].pos, seq: (s.lastMove ? s.lastMove.seq : 0) + 1, legs: [], at: Date.now() };
}
function moveTo(s, pid, to, kind) {
  const p = s.players[pid];
  const lm = s.lastMove;
  if (lm && lm.pid === pid && lm.legs && p.pos !== to) { lm.legs.push({ from: p.pos, to, kind }); lm.to = to; }
  p.pos = to;
}
function sendToJail(s, pid) {
  const p = s.players[pid];
  moveTo(s, pid, JAIL_POS, 'jump');
  p.inJail = true;
  p.jailTurns = 0;
  s.turn.doubles = 0;
  log(s, '' + p.name + ' goes to ' + jailName(s) + '.', 'jail');
}
function checkEnd(s, ctx) {
  const list = alive(s);
  if (list.length === 1) {
    finish(s, ctx, list[0], nameOf(s, list[0]) + ' is the last player standing!');
    return true;
  }
  if (!list.length) { finish(s, ctx, null, 'Everyone went bankrupt!'); return true; }
  return false;
}
function finish(s, ctx, winner, reason) {
  s.phase = 'over';
  s.winners = winner ? [winner] : [];
  s.winReason = reason;
  s.trade = null;
  s.debt = null;
  s.turn.pendingBuy = null;
  if (winner) ctx.win([winner]);
  const board = alive(s).concat(s.order.filter((pid) => s.players[pid].bankrupt))
    .map((pid) => ({ pid, worth: netWorth(s, pid), money: s.players[pid].money, props: ownedProps(s, pid).length }));
  board.sort((a, b) => b.worth - a.worth);
  const richest = board[0];
  s.stats = [
    { label: 'Richest player', value: nameOf(s, richest.pid) + ' · $' + richest.worth },
    { label: 'Most properties', value: nameOf(s, board.slice().sort((a, b) => b.props - a.props)[0].pid) + ' · ' + Math.max(...board.map((b) => b.props)) },
    s.jackpot ? { label: 'Free Parking pot', value: '$' + s.pot + ' left unclaimed' } : { label: 'Rounds played', value: String(s.round || 1) }
  ];
  s.bestMoment = winner ? nameOf(s, winner) + ' takes the whole board. ' + reason : reason;
  log(s, '' + reason, 'win');
}

// ---------------------------------------------------------------- landing
function nearestStation(pos) {
  for (let k = 1; k <= 40; k++) {
    const i = (pos + k) % 40;
    if (BOARD[i].type === 'station') return i;
  }
  return 5;
}
function nearestUtility(pos) {
  for (let k = 1; k <= 40; k++) {
    const i = (pos + k) % 40;
    if (BOARD[i].type === 'utility') return i;
  }
  return 12;
}
// After the token stops, resolve the space. depth guards card chains
// (e.g. "go back 3" onto another card space draws at most one more card).
function resolveLanding(s, ctx, depth) {
  const pid = s.turn.pid;
  const p = s.players[pid];
  if (p.bankrupt) { endTurn(s, ctx); return; }
  const idx = p.pos;
  const sp = sq(s, idx);
  s.turn.pendingBuy = null;
  if (sp.type === 'go' || sp.type === 'jail' || sp.type === 'free') {
    if (sp.type === 'free' && s.pot > 0) {
      const won = s.pot;
      s.pot = 0;
      p.money += won;
      log(s, '' + p.name + ' hit Free Parking and scooped the whole $' + won + ' jackpot!', 'jackpot');
    }
    afterLanding(s, ctx);
    return;
  }
  if (sp.type === 'tax') {
    const r = collectDebt(s, pid, 'pot', sp.tax, sp.name, ctx, { k: 'after' });
    if (r === 'wait') return;
    if (!r) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
    afterLanding(s, ctx);
    return;
  }
  if (sp.type === 'gotojail') {
    sendToJail(s, pid);
    afterLanding(s, ctx);
    return;
  }
  if (sp.type === 'chance' || sp.type === 'chest') {
    drawCard(s, ctx, sp.type, depth || 0);
    return;
  }
  // Ownable space.
  const owner = s.owner[idx];
  if (!owner) {
    s.turn.step = 'buy';
    s.turn.pendingBuy = idx;
    s.lastEvent = p.name + ' landed on ' + sp.name + ' ($' + sp.price + '). Buy it?';
    return;
  }
  if (owner === pid) { afterLanding(s, ctx); return; }
  if (s.mortgaged[idx]) {
    log(s, sp.name + ' is mortgaged, so ' + p.name + ' pays no rent.', 'info');
    afterLanding(s, ctx);
    return;
  }
  // Rent.
  if (p.rentHoliday) {
    p.rentHoliday = false;
    log(s, '' + p.name + ' used a Rent Holiday. No rent on ' + sp.name + '!', 'card');
    afterLanding(s, ctx);
    return;
  }
  const diceTotal = s.turn.lastDice ? s.turn.lastDice.a + s.turn.lastDice.b : 7;
  let rent = rentFor(s, idx, diceTotal);
  if (sp.type === 'station' && s.turn.cardDoubleRent) { rent *= 2; s.turn.cardDoubleRent = false; }
  if (sp.type === 'utility' && s.turn.cardUtilityMult) {
    // The card says: roll the dice and pay ten times the amount shown.
    const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
    rent = (a + b) * 10;
    s.turn.cardUtilityMult = false;
    log(s, '' + p.name + ' rolled ' + a + '+' + b + ' for the utility: 10 × ' + (a + b) + ' = $' + rent + '.', 'roll');
  }
  const r = collectDebt(s, pid, owner, rent, 'rent on ' + sp.name, ctx, { k: 'after' });
  if (r === 'wait') return;
  if (!r) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
  afterLanding(s, ctx);
}
// Step after a landing is fully resolved: doubles roll again, else the
// player may build/trade, then end the turn.
function afterLanding(s, ctx) {
  const t = s.turn;
  s.turn.cardDoubleRent = false;
  s.turn.cardUtilityMult = false;
  if (s.players[t.pid].bankrupt) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
  if (t.doubles > 0 && t.doubles < 3 && !s.players[t.pid].inJail) {
    t.step = 'roll';
    s.lastEvent = nameOf(s, t.pid) + ' rolled doubles. Roll again!';
  } else {
    t.doubles = 0;
    t.step = 'end';
  }
}
// The card's words on this board: the theme's own version if it has one,
// with Jail and the railroads called what this board calls them.
function cardText(s, card) {
  const t = getTheme(s.theme);
  let text = (t.cards && t.cards[card.id]) || card.text;
  text = text.replace(/\bto Jail\b/g, 'to ' + t.jailName).replace(/Get Out of Jail Free/g, 'Get Out of ' + t.jailName + ' Free')
    .replace(/nearest Station/g, 'nearest ' + t.stationOne);
  return text;
}
function drawCard(s, ctx, deckType, depth) {
  const pid = s.turn.pid;
  const p = s.players[pid];
  const deck = deckType === 'chance' ? s.chanceDeck : s.chestDeck;
  if (!deck.length) {
    const fresh = shuffle((deckType === 'chance' ? CHANCE : CHEST).slice());
    deck.push(...fresh);
  }
  const card = deck.pop();
  s.cardSeq = (s.cardSeq || 0) + 1;
  const text = cardText(s, card);
  s.lastCard = { deck: deckType, text };
  log(s, '' + p.name + ' drew a ' + getTheme(s.theme).decks[deckType === 'chance' ? 'chance' : 'chest'] + ': ' + text, 'card');
  applyCard(s, ctx, card, depth);
}
function applyCard(s, ctx, card, depth) {
  const pid = s.turn.pid;
  const p = s.players[pid];
  const done = () => { if (!p.bankrupt) afterLanding(s, ctx); else if (!checkEnd(s, ctx)) endTurn(s, ctx); };
  switch (card.t) {
    case 'go':
      moveTo(s, pid, 0, 'walk');
      bankPay(s, pid, s.goBonus ? GO_MONEY * 2 : GO_MONEY, s.goBonus ? 'landed right on GO (bonus)' : 'passed GO');
      done();
      return;
    case 'jail':
      sendToJail(s, pid);
      done();
      return;
    case 'pay':
      const r = collectDebt(s, pid, 'pot', card.amt, 'card fine', ctx, { k: 'after' });
      if (r === 'wait') return;
      if (!r) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
      done();
      return;
    case 'collect':
    case 'lottery':
      bankPay(s, pid, card.amt, 'collected from the bank');
      done();
      return;
    case 'jailfree':
      p.jailFree += 1;
      done();
      return;
    case 'holiday':
      p.rentHoliday = true;
      done();
      return;
    case 'poorest': {
      const poor = poorestAlive(s);
      if (poor) bankPay(s, poor, card.amt, 'got Comeback Cash as the poorest player');
      done();
      return;
    }
    case 'payall': {
      payAllFrom(s, ctx, alive(s).filter((x) => x !== pid), card.amt);
      return;
    }
    case 'collectall': {
      const others = alive(s).filter((x) => x !== pid);
      let got = 0;
      others.forEach((o) => {
        if (s.players[o].money >= card.amt) { transfer(s, o, pid, card.amt); got += card.amt; }
        else {
          // A broke player pays what they can; the rest is forgiven, not a bankruptcy.
          const left = Math.max(0, s.players[o].money);
          if (left > 0) { transfer(s, o, pid, left); got += left; }
        }
      });
      log(s, p.name + ' collected $' + got + (got === card.amt * others.length ? ' ($' + card.amt + ' from each player).' : ' (some players could not pay it all).'), 'money');
      done();
      return;
    }
    case 'station': {
      const dest = nearestStation(p.pos);
      if (dest <= p.pos) bankPay(s, pid, GO_MONEY, 'passed GO');
      moveTo(s, pid, dest, 'walk');
      s.turn.cardDoubleRent = true;
      resolveLanding(s, ctx, (depth || 0) + 1);
      return;
    }
    case 'utility': {
      const dest = nearestUtility(p.pos);
      if (dest <= p.pos) bankPay(s, pid, GO_MONEY, 'passed GO');
      moveTo(s, pid, dest, 'walk');
      s.turn.cardUtilityMult = true;
      resolveLanding(s, ctx, (depth || 0) + 1);
      return;
    }
    case 'back': {
      moveTo(s, pid, (p.pos - card.n + 40) % 40, 'back');
      // A card space reached this way does not draw again (depth cap).
      if ((depth || 0) >= 1) { afterLanding(s, ctx); return; }
      resolveLanding(s, ctx, (depth || 0) + 1);
      return;
    }
    default:
      done();
  }
}

// ---------------------------------------------------------------- turns
function endTurn(s, ctx) {
  if (s.phase !== 'play') return;
  if (s.auction) { s.auction = null; if (ctx && ctx.clearTimer) ctx.clearTimer('auction'); }
  s.debt = null;
  s.turn.pendingBuy = null;
  s.turn.cardDoubleRent = false;
  s.turn.cardUtilityMult = false;
  s.turn.doubles = 0;
  s.turnCount += 1;
  s.away = null;
  const order = s.order;
  let i = order.indexOf(s.turn.pid);
  for (let k = 1; k <= order.length; k++) {
    const ci = (i + k) % order.length;
    const cand = order[ci];
    if (!s.players[cand].bankrupt) {
      // Passing the start of the order closes a round: everyone has had the same number of turns.
      if (ci <= i) {
        if (s.turnLimit && (s.round || 1) >= s.turnLimit) {
          const ranked = alive(s).map((pid) => ({ pid, worth: netWorth(s, pid) })).sort((a, b) => b.worth - a.worth);
          const top = ranked[0];
          finish(s, ctx, top.pid, 'Time! ' + nameOf(s, top.pid) + ' is the richest at $' + top.worth + ' after ' + s.turnLimit + ' rounds.');
          return;
        }
        s.round = (s.round || 1) + 1;
      }
      s.turn = { pid: cand, step: 'roll', doubles: 0, lastDice: null, pendingBuy: null };
      s.lastCard = null;
      s.lastEvent = null;
      // An offer from the player whose turn just started has expired.
      if (s.trade && s.trade.from === cand) s.trade = null;
      pruneTrade(s);
      return;
    }
  }
}
function rollDice(s, ctx) {
  const t = s.turn;
  const pid = t.pid;
  const p = s.players[pid];
  const a = 1 + Math.floor(Math.random() * 6);
  const b = 1 + Math.floor(Math.random() * 6);
  const total = a + b;
  t.lastDice = { a, b, total };
  // A new roll starts a new story on the TV caption.
  s.lastEvent = null;
  s.diceSeq = (s.diceSeq || 0) + 1;
  s.dice = { a, b, total, pid };
  startMove(s, pid);
  const doubles = a === b;
  if (p.inJail) {
    if (doubles) {
      p.inJail = false;
      p.jailTurns = 0;
      log(s, '' + p.name + ' rolled doubles (' + a + '+' + b + ') and escaped ' + jailName(s) + '!', 'jail');
      movePlayer(s, ctx, total, false);
    } else {
      p.jailTurns += 1;
      log(s, '' + p.name + ' rolled ' + a + '+' + b + ' in ' + jailName(s) + '. No doubles (' + p.jailTurns + '/3).', 'jail');
      if (p.jailTurns >= 3) {
        const r = collectDebt(s, pid, 'bank', JAIL_FINE, 'Jail fine after 3 failed rolls', ctx, { k: 'jail', total });
        if (r === 'wait') return;
        if (!r) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
        p.inJail = false;
        p.jailTurns = 0;
        log(s, p.name + ' paid the $50 fine and left ' + jailName(s) + '.', 'jail');
        movePlayer(s, ctx, total, false);
      } else {
        t.step = 'end';
      }
    }
    return;
  }
  if (doubles) {
    t.doubles += 1;
    if (t.doubles >= 3) {
      log(s, '' + p.name + ' rolled doubles three times in a row!', 'jail');
      sendToJail(s, pid);
      afterLanding(s, ctx);
      return;
    }
  } else {
    t.doubles = 0;
  }
  movePlayer(s, ctx, total, true);
}
function movePlayer(s, ctx, total, collectGo) {
  const p = s.players[s.turn.pid];
  const old = p.pos;
  const next = (old + total) % 40;
  if (collectGo && old + total >= 40) {
    if (next === 0 && s.goBonus) bankPay(s, s.turn.pid, GO_MONEY * 2, 'landed right on GO (bonus)');
    else bankPay(s, s.turn.pid, GO_MONEY, 'passed GO');
  }
  moveTo(s, s.turn.pid, next, 'walk');
  log(s, '' + p.name + ' rolled ' + s.turn.lastDice.a + '+' + s.turn.lastDice.b + ' and landed on ' + sq(s, next).name + '.', 'roll');
  resolveLanding(s, ctx, 0);
}

// ---------------------------------------------------------------- auctions
// Real rule: a deed the lander passes on goes up for auction to everyone,
// the lander included. Bids start at $1. The clock is 15 s, and each bid
// keeps at least 8 s on it so nobody gets sniped.
const AUCTION_MS = 15000;
const AUCTION_BUMP_MS = 8000;
function declineBuy(s, ctx, pid) {
  const idx = s.turn.pendingBuy;
  s.turn.pendingBuy = null;
  if (idx === null || idx === undefined) { afterLanding(s, ctx); return; }
  log(s, nameOf(s, pid) + ' passed on ' + sq(s, idx).name + '.', 'info');
  const bidders = alive(s);
  if (!s.useAuction || bidders.length < 2) { afterLanding(s, ctx); return; }
  // Offline phones sit this one out, so the table never waits on them.
  const out = bidders.filter((x) => offline(ctx, x));
  if (bidders.length - out.length < 1) { afterLanding(s, ctx); return; }
  s.auction = { seq: ++s.auctionSeq, idx, high: 0, leader: null, out, bids: 0, endsAt: Date.now() + AUCTION_MS };
  s.turn.step = 'auction';
  s.lastEvent = sq(s, idx).name + ' is up for auction!';
  log(s, '' + sq(s, idx).name + ' goes up for auction. Everyone can bid from their phone.', 'auction');
  armAuction(s, ctx);
}
function armAuction(s, ctx) {
  if (s.auction && ctx && ctx.setTimer) ctx.setTimer('auction', Math.max(200, s.auction.endsAt - Date.now()), auctionTick);
}
function auctionTick(s, ctx) {
  if (!s.auction || s.phase !== 'play') return;
  if (Date.now() < s.auction.endsAt - 100) { armAuction(s, ctx); return; }
  finishAuction(s, ctx);
}
// Ends the auction early once nobody is left to outbid the leader.
function auctionSettled(s, ctx) {
  const a = s.auction;
  if (!a) return true;
  const still = alive(s).filter((x) => !a.out.includes(x) && x !== a.leader);
  if (still.length === 0) { finishAuction(s, ctx); return true; }
  return false;
}
function finishAuction(s, ctx) {
  const a = s.auction;
  if (!a) return;
  s.auction = null;
  if (ctx && ctx.clearTimer) ctx.clearTimer('auction');
  const sp = sq(s, a.idx);
  const w = a.leader ? s.players[a.leader] : null;
  if (w && !w.bankrupt && w.money >= a.high && !s.owner[a.idx]) {
    bankTake(s, a.leader, a.high, '');
    s.owner[a.idx] = a.leader;
    s.lastEvent = w.name + ' won ' + sp.name + ' for $' + a.high + '.';
    log(s, 'SOLD! ' + w.name + ' won ' + sp.name + ' at auction for $' + a.high + (a.high < sp.price ? ' (list price $' + sp.price + ')' : '') + '.', 'sold');
  } else {
    s.lastEvent = 'Nobody bid on ' + sp.name + '.';
    log(s, 'Nobody bid on ' + sp.name + '. It stays with the bank.', 'info');
  }
  if (s.phase === 'play' && s.turn.step === 'auction') afterLanding(s, ctx);
}

// ---------------------------------------------------------------- away players
// A phone that dies or locks must not freeze the table. When the player the
// game waits on has been offline for AWAY_MS, the game plays the safe moves
// for them: roll, pass on buying, decline offers, end the turn. Nothing is
// bought, built, sold or traded in their name.
const AWAY_MS = 40000;
const AWAY_TICK = 6000;
function armAway(ctx) { if (ctx && ctx.setTimer) ctx.setTimer('away', AWAY_TICK, awayTick); }
function offline(ctx, pid) {
  const cp = ctx.players.find((x) => x.id === pid);
  return !!cp && !cp.connected && !cp.bot;
}
function awayTick(s, ctx) {
  if (s.phase !== 'play') return;
  armAway(ctx);
  // An auction runs on its own clock.
  if (s.auction) return;
  // Who is the game waiting on? A trade answer first, then the current player.
  const waitOn = s.trade && offline(ctx, s.trade.to) ? s.trade.to : s.turn.pid;
  if (!offline(ctx, waitOn)) { s.away = null; return; }
  if (!s.away || s.away.pid !== waitOn) { s.away = { pid: waitOn, since: Date.now() }; return; }
  if (Date.now() - s.away.since < AWAY_MS) return;
  autoPlay(s, ctx, waitOn);
}
function autoPlay(s, ctx, pid) {
  if (s.trade && s.trade.to === pid) {
    log(s, nameOf(s, pid) + ' is away, so the trade offer was turned down.', 'warn');
    s.trade = null;
    s.away = null;
    return;
  }
  for (let k = 0; k < 8 && s.phase === 'play' && s.turn.pid === pid; k++) {
    const t = s.turn;
    if (k === 0) log(s, nameOf(s, pid) + ' is away. Playing safe moves for them (roll, no buying).', 'warn');
    if (t.step === 'roll') rollDice(s, ctx);
    else if (t.step === 'buy') declineBuy(s, ctx, pid);
    else if (t.step === 'auction') break;
    else if (t.step === 'debt') settleDebt(s, ctx, true);
    else endTurn(s, ctx);
  }
  // Mid-auction: pick the turn up again as soon as the auction closes.
  s.away = s.phase === 'play' && s.auction && s.turn.pid === pid ? { pid, since: 0 } : null;
}

// ---------------------------------------------------------------- actions
function myTurn(s, actor, ctx, steps) {
  if (!isTurn(s, actor.id)) ctx.fail('It is not your turn.');
  if (steps && !steps.includes(s.turn.step)) {
    if (s.turn.step === 'roll') ctx.fail('Roll the dice first.');
    if (s.turn.step === 'buy') ctx.fail('Buy this property or pass first.');
    if (s.turn.step === 'debt') ctx.fail('Pay what you owe first: sell houses or mortgage deeds to raise the cash.');
    ctx.fail('You can not do that right now.');
  }
  return s.players[actor.id];
}
const toInt = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));

const actions = {
  roll(s, actor, msg, ctx) {
    myTurn(s, actor, ctx, ['roll']);
    rollDice(s, ctx);
  },
  buy(s, actor, msg, ctx) {
    const p = myTurn(s, actor, ctx, ['buy']);
    const idx = s.turn.pendingBuy;
    if (idx === null || idx === undefined) ctx.fail('Nothing to buy right now.');
    const sp = sq(s, idx);
    if (s.owner[idx]) ctx.fail('Someone already owns ' + sp.name + '.');
    if (p.money < sp.price) ctx.fail('You need $' + sp.price + ' to buy ' + sp.name + '.');
    bankTake(s, actor.id, sp.price, 'bought ' + sp.name);
    s.owner[idx] = actor.id;
    log(s, '' + p.name + ' bought ' + sp.name + ' for $' + sp.price + '.', 'buy');
    s.turn.pendingBuy = null;
    // The "Buy it?" caption is answered now.
    s.lastEvent = null;
    afterLanding(s, ctx);
  },
  pass(s, actor, msg, ctx) {
    myTurn(s, actor, ctx, ['buy']);
    declineBuy(s, ctx, actor.id);
  },
  // Auction: anyone still in raises the top bid; the top bidder wins when
  // everyone else is out or the clock runs down.
  bid(s, actor, { amount }, ctx) {
    const a = s.auction;
    if (!a || s.phase !== 'play') ctx.fail('There is no auction right now.');
    const p = s.players[actor.id];
    if (!p || p.bankrupt) ctx.fail('You are out of the game.');
    if (a.out.includes(actor.id)) ctx.fail('You already dropped out of this auction.');
    const amt = Math.floor(toInt(amount));
    if (!Number.isInteger(amt) || amt <= a.high) ctx.fail('Bid more than $' + a.high + '.');
    if (amt > p.money) ctx.fail('You only have $' + p.money + '.');
    a.high = amt;
    a.leader = actor.id;
    a.bids += 1;
    a.endsAt = Math.max(a.endsAt, Date.now() + AUCTION_BUMP_MS);
    log(s, '' + p.name + ' bid $' + amt + ' for ' + sq(s, a.idx).name + '.', 'bid');
    if (!auctionSettled(s, ctx)) armAuction(s, ctx);
  },
  auctionPass(s, actor, msg, ctx) {
    const a = s.auction;
    if (!a) ctx.fail('There is no auction right now.');
    if (a.leader === actor.id) ctx.fail('You have the top bid. Wait for the others.');
    if (!s.players[actor.id] || a.out.includes(actor.id)) return;
    a.out.push(actor.id);
    auctionSettled(s, ctx);
  },
  build(s, actor, { space }, ctx) {
    const p = myTurn(s, actor, ctx, ['roll', 'buy', 'end']);
    const idx = toInt(space);
    const sp = sq(s, idx);
    if (!sp || sp.type !== 'property') ctx.fail('Pick one of your streets to build on.');
    if (s.owner[idx] !== actor.id) ctx.fail('You do not own ' + sp.name + '.');
    const group = GROUP_OF[idx];
    if (!groupOwned(s, actor.id, group)) ctx.fail('You need the whole ' + group + ' set to build on ' + sp.name + '.');
    if (GROUPS[group].some((i) => s.mortgaged[i])) ctx.fail('Lift the mortgages in this set before you build.');
    const h = s.houses[idx] || 0;
    if (h >= 5) ctx.fail(sp.name + ' already has a hotel.');
    const minH = Math.min(...GROUPS[group].map((i) => s.houses[i] || 0));
    if (h > minH) ctx.fail('Build evenly: build on your least-built street in this set first.');
    if (s.houseLimit) {
      const st = bankStock(s);
      if (h < 4 && st.houses <= 0) ctx.fail('The bank is out of houses. Someone has to sell some back first.');
      if (h === 4 && st.hotels <= 0) ctx.fail('The bank is out of hotels. Someone has to sell one back first.');
    }
    if (p.money < sp.houseCost) ctx.fail('A house on ' + sp.name + ' costs $' + sp.houseCost + '.');
    // One log line per build (a hotel gets the big one, not a second money line too).
    bankTake(s, actor.id, sp.houseCost, h === 4 ? '' : 'built a house on ' + sp.name);
    s.houses[idx] = h + 1;
    if (h + 1 === 5) log(s, '' + p.name + ' built a HOTEL on ' + sp.name + ' (−$' + sp.houseCost + ')!', 'build');
  },
  sellHouse(s, actor, { space }, ctx) {
    const p = myTurn(s, actor, ctx, ['roll', 'buy', 'end', 'debt']);
    const idx = toInt(space);
    const sp = sq(s, idx);
    if (!sp || sp.type !== 'property') ctx.fail('Pick one of your streets.');
    if (s.owner[idx] !== actor.id) ctx.fail('You do not own ' + sp.name + '.');
    const h = s.houses[idx] || 0;
    if (h <= 0) ctx.fail(sp.name + ' has no houses to sell.');
    const group = GROUP_OF[idx];
    const maxH = Math.max(...GROUPS[group].map((i) => s.houses[i] || 0));
    if (h < maxH) ctx.fail('Sell evenly: sell from your most-built street in this set first.');
    const r = sellLevel(s, idx);
    bankPay(s, actor.id, r.back, 'sold a ' + (r.wasHotel ? 'hotel' : 'house') + ' on ' + sp.name + (r.wasHotel && r.to < 4 ? ' (the bank had only ' + r.to + ' house' + (r.to === 1 ? '' : 's') + ' to give back)' : ''));
  },
  mortgage(s, actor, { space }, ctx) {
    myTurn(s, actor, ctx, ['roll', 'buy', 'end', 'debt']);
    const idx = toInt(space);
    const sp = sq(s, idx);
    if (!sp || !sp.price) ctx.fail('Pick one of your deeds.');
    if (s.owner[idx] !== actor.id) ctx.fail('You do not own ' + sp.name + '.');
    if (s.mortgaged[idx]) ctx.fail(sp.name + ' is already mortgaged.');
    if (GROUP_OF[idx] && GROUPS[GROUP_OF[idx]].some((i) => (s.houses[i] || 0) > 0)) ctx.fail('Sell the houses in this set before you mortgage.');
    s.mortgaged[idx] = true;
    bankPay(s, actor.id, mortgageValue(idx), 'mortgaged ' + sp.name);
  },
  unmortgage(s, actor, { space }, ctx) {
    const p = myTurn(s, actor, ctx, ['roll', 'buy', 'end']);
    const idx = toInt(space);
    const sp = sq(s, idx);
    if (!sp || s.owner[idx] !== actor.id) ctx.fail('Pick one of your deeds.');
    if (!s.mortgaged[idx]) ctx.fail(sp.name + ' is not mortgaged.');
    const cost = liftCost(idx);
    if (p.money < cost) ctx.fail('Lifting the mortgage on ' + sp.name + ' costs $' + cost + '.');
    delete s.mortgaged[idx];
    bankTake(s, actor.id, cost, 'lifted the mortgage on ' + sp.name);
  },
  payJail(s, actor, msg, ctx) {
    const p = myTurn(s, actor, ctx, ['roll']);
    if (!p.inJail) ctx.fail('You are not in Jail.');
    if (p.money < JAIL_FINE) ctx.fail('You need $' + JAIL_FINE + ' cash to pay. Roll for doubles instead, or raise cash first.');
    bankTake(s, actor.id, JAIL_FINE, 'Jail fine');
    p.inJail = false;
    p.jailTurns = 0;
    log(s, p.name + ' paid $50 and walked out of ' + jailName(s) + '.', 'jail');
  },
  useJailCard(s, actor, msg, ctx) {
    const p = myTurn(s, actor, ctx, ['roll']);
    if (!p.inJail) ctx.fail('You are not in Jail.');
    if (p.jailFree <= 0) ctx.fail('You do not have a Get Out of Jail Free card.');
    p.jailFree -= 1;
    p.inJail = false;
    p.jailTurns = 0;
    log(s, p.name + ' used a Get Out of Jail Free card.', 'jail');
  },
  // Trade: offer money and/or properties to another player. Houses on a
  // traded property are sold back automatically at half price first.
  offer(s, actor, payload, ctx) {
    const p = myTurn(s, actor, ctx, ['roll', 'buy', 'end', 'debt']);
    const to = payload.to;
    if (!to || to === actor.id || !s.players[to] || s.players[to].bankrupt) ctx.fail('Pick another player to trade with.');
    const giveMoney = Math.max(0, Math.floor(Number(payload.giveMoney) || 0));
    const wantMoney = Math.max(0, Math.floor(Number(payload.wantMoney) || 0));
    // Props arrive as an array from bots/tests, or a comma string from the phone draft buttons.
    const normProps = (x) => {
      if (Array.isArray(x)) return x.map(toInt).filter((i) => Number.isInteger(i));
      if (typeof x === 'string' && x.trim()) return x.split(',').map(toInt).filter((i) => Number.isInteger(i));
      if (Number.isInteger(toInt(x))) return [toInt(x)];
      return [];
    };
    const giveProps = normProps(payload.giveProps);
    const wantProps = normProps(payload.wantProps);
    if (!giveMoney && !wantMoney && !giveProps.length && !wantProps.length) ctx.fail('Offer something: money or a property.');
    if (giveMoney > p.money) ctx.fail('You do not have $' + giveMoney + ' to offer.');
    if (wantMoney > s.players[to].money) ctx.fail(nameOf(s, to) + ' does not have $' + wantMoney + '.');
    if (giveProps.some((i) => s.owner[i] !== actor.id)) ctx.fail('You do not own everything you offered.');
    if (wantProps.some((i) => s.owner[i] !== to)) ctx.fail(nameOf(s, to) + ' does not own everything you asked for.');
    if (giveProps.some((i) => wantProps.includes(i))) ctx.fail('You can not offer and ask for the same property.');
    s.trade = { id: ++s.tradeSeq, from: actor.id, to, giveMoney, wantMoney, giveProps, wantProps };
    const fmt = (props, money) => (props.map((i) => sq(s, i).name).join(', ') + (money ? (props.length ? ' + ' : '') + '$' + money : '')) || 'nothing';
    log(s, '' + p.name + ' offered ' + nameOf(s, to) + ': ' + fmt(giveProps, giveMoney) + ' for ' + fmt(wantProps, wantMoney) + '.', 'trade');
  },
  respondTrade(s, actor, { answer }, ctx) {
    const tr = s.trade;
    if (!tr || tr.to !== actor.id) ctx.fail('No trade offer waiting for you.');
    if (answer === 'decline') {
      log(s, nameOf(s, actor.id) + ' turned down ' + nameOf(s, tr.from) + "'s trade.", 'trade');
      s.trade = null;
      return;
    }
    if (s.auction) ctx.fail('Wait for the auction to finish, then answer.');
    // accept: re-check both sides can still pay, sell houses on traded
    // properties first, then swap money and deeds.
    const from = s.players[tr.from];
    const me = s.players[actor.id];
    if (!from || from.bankrupt || me.bankrupt) { s.trade = null; return; }
    // A stale offer falls through instead of erroring, so it can never block the table.
    if (tr.giveMoney > from.money || tr.wantMoney > me.money) { s.trade = null; log(s, 'The trade fell through: someone can no longer afford it.', 'warn'); return; }
    if (tr.giveProps.some((i) => s.owner[i] !== tr.from) || tr.wantProps.some((i) => s.owner[i] !== actor.id)) { s.trade = null; log(s, 'The trade fell through: a deed in it changed hands.', 'warn'); return; }
    // Real rule: a colour set must be cleared of buildings before any of its streets changes hands.
    const groupsHit = [...new Set([...tr.giveProps, ...tr.wantProps].map((i) => GROUP_OF[i]).filter(Boolean))];
    groupsHit.forEach((g) => GROUPS[g].forEach((i) => {
      const h = s.houses[i] || 0;
      if (h > 0) {
        const ownerId = s.owner[i];
        const back = h * Math.floor((BOARD[i].houseCost || 0) / 2);
        delete s.houses[i];
        bankPay(s, ownerId, back, 'sold ' + (h >= 5 ? 'the hotel' : h + ' house' + (h === 1 ? '' : 's')) + ' on ' + sq(s, i).name + ' before the trade');
      }
    }));
    if (tr.giveMoney) transfer(s, tr.from, actor.id, tr.giveMoney);
    if (tr.wantMoney) transfer(s, actor.id, tr.from, tr.wantMoney);
    tr.giveProps.forEach((i) => { s.owner[i] = actor.id; });
    tr.wantProps.forEach((i) => { s.owner[i] = tr.from; });
    log(s, 'Trade done! ' + nameOf(s, tr.from) + ' and ' + nameOf(s, actor.id) + ' swapped deeds.', 'deal');
    s.trade = null;
  },
  cancelTrade(s, actor, msg, ctx) {
    if (s.trade && s.trade.from === actor.id) s.trade = null;
  },
  endTurn(s, actor, msg, ctx) {
    myTurn(s, actor, ctx, ['end']);
    endTurn(s, ctx);
  },
  // Short on cash: pay once you have raised enough. auto (bots): sell and mortgage for me.
  payDebt(s, actor, msg, ctx) {
    const p = myTurn(s, actor, ctx, ['debt']);
    const d = s.debt;
    if (!d) ctx.fail('You do not owe anything right now.');
    if (!(msg && msg.auto) && p.money < d.amt) ctx.fail('You need $' + (d.amt - p.money) + ' more. Sell houses or mortgage deeds first.');
    settleDebt(s, ctx, !!(msg && msg.auto));
  },
  // Give up: everything goes to whoever you owe.
  goBankrupt(s, actor, msg, ctx) {
    myTurn(s, actor, ctx, ['debt']);
    const d = s.debt;
    if (!d) ctx.fail('You do not owe anything right now.');
    s.debt = null;
    let cred = d.creditor;
    if (cred !== 'bank' && cred !== 'pot' && (!s.players[cred] || s.players[cred].bankrupt)) cred = 'bank';
    goBroke(s, actor.id, cred, d.why);
    if (!checkEnd(s, ctx)) endTurn(s, ctx);
  },
  // Host/TV: change how much moves on the TV (Full, Quick, Off) during a game.
  setMotion(s, actor, msg, ctx) {
    if (!actor.isController) return;
    const m = msg && msg.motion;
    if (m !== 'full' && m !== 'quick' && m !== 'off') ctx.fail('Pick Full, Quick or Off.');
    s.motion = m;
    if (ctx.settings) ctx.settings.motion = m; // Play again keeps it
  },
  // Host/TV: push the game along when a turn stalls.
  next(s, actor, msg, ctx) {
    if (!actor.isController || s.phase !== 'play') return;
    if (s.auction) { log(s, 'The host closed the auction.', 'warn'); finishAuction(s, ctx); return; }
    const pid = s.turn.pid;
    log(s, nameOf(s, pid) + "'s turn was skipped.", 'warn');
    if (s.turn.pendingBuy) { s.turn.pendingBuy = null; }
    // A debt is still owed: settle it the automatic way before moving on.
    if (s.debt) { settleDebt(s, ctx, true); if (s.phase !== 'play' || s.turn.pid !== pid) return; }
    endTurn(s, ctx);
  }
};

// ---------------------------------------------------------------- join / leave
function playerJoined(state, p, ctx) { /* late joiners watch only */ }
function playerLeft(s, pid, ctx) {
  const p = s.players[pid];
  if (!p || p.bankrupt || s.phase === 'over') return;
  p.bankrupt = true;
  p.money = 0;
  const had = ownedProps(s, pid);
  had.forEach((i) => { delete s.houses[i]; delete s.owner[i]; delete s.mortgaged[i]; });
  if (s.trade) {
    if (s.trade.from === pid || s.trade.to === pid) s.trade = null;
  }
  log(s, p.name + ' left the game. Their properties go back to the bank.', 'warn');
  if (s.auction) {
    if (s.auction.leader === pid) { s.auction.leader = null; s.auction.high = 0; }
    if (!s.auction.out.includes(pid)) s.auction.out.push(pid);
    if (s.turn.pid !== pid) auctionSettled(s, ctx);
  }
  if (s.turn.pid === pid) { if (!checkEnd(s, ctx)) endTurn(s, ctx); return; }
  checkEnd(s, ctx);
}

// ---------------------------------------------------------------- bot
// Roughly how long the TV takes to roll the dice and walk the last move (matches the TV's timings).
function moveShowMs(s) {
  const lm = s.lastMove;
  if (!lm || !lm.at || s.motion === 'off') return 0;
  const q = s.motion === 'quick';
  let ms = (q ? 620 : 950) + 600;
  (lm.legs || []).forEach((l) => {
    if (l.kind === 'jump') { ms += q ? 850 : 1250; return; }
    const st = l.kind === 'back' ? (l.from - l.to + 40) % 40 : (l.to - l.from + 40) % 40;
    ms += st * (st > 12 ? Math.max(85, 2600 / st) : 240) * (q ? 0.7 : 1) + 700;
  });
  return ms;
}
function bot(state, pid, ctx) {
  const p = state.players[pid];
  if (!p || p.bankrupt || state.phase !== 'play') return null;
  // Bots at a watchable pace (the Test page) wait for the TV to finish the last move, so the
  // dice and the walk are never cut short by the next bot's move.
  if (ctx && ctx.botSpeed >= 400 && state.lastMove && Date.now() - state.lastMove.at < moveShowMs(state)) return null;
  // Auction: bid up to what the deed is worth to me, then drop out.
  const au = state.auction;
  if (au) {
    if (au.out.includes(pid) || au.leader === pid) return null;
    const sp = BOARD[au.idx];
    const completes = GROUP_OF[au.idx] && GROUPS[GROUP_OF[au.idx]].filter((x) => x !== au.idx).every((x) => state.owner[x] === pid);
    const blocks = GROUP_OF[au.idx] && GROUPS[GROUP_OF[au.idx]].filter((x) => x !== au.idx).some((x) => state.owner[x] && state.owner[x] !== pid);
    const worth = Math.floor(sp.price * (completes ? 1.6 : blocks ? 0.7 : 0.9));
    const cap = Math.min(worth, p.money - 120);
    const next = au.high + (au.high < 100 ? 10 : 20);
    if (next <= cap) return { type: 'bid', amount: next };
    return { type: 'auctionPass' };
  }
  // Answer a trade offer waiting for me.
  const tr = state.trade;
  if (tr && tr.to === pid) {
    const recv = tr.giveProps.reduce((a, i) => a + (BOARD[i].price || 0), 0) + tr.giveMoney;
    const give = tr.wantProps.reduce((a, i) => a + (BOARD[i].price || 0), 0) + tr.wantMoney;
    const completes = tr.giveProps.some((i) => {
      const g = GROUP_OF[i];
      return g && GROUPS[g].filter((x) => x !== i).every((x) => state.owner[x] === pid);
    });
    const ok = (completes || recv >= give) && tr.wantMoney <= p.money;
    return { type: 'respondTrade', answer: ok ? 'accept' : 'decline' };
  }
  if (!isTurn(state, pid)) return null;
  const t = state.turn;
  if (t.step === 'debt') return { type: 'payDebt', auto: true };
  if (t.step === 'roll') {
    if (p.inJail) {
      if (p.jailFree > 0) return { type: 'useJailCard' };
      if (p.money > 400) return { type: 'payJail' };
      return { type: 'roll' };
    }
    return { type: 'roll' };
  }
  if (t.step === 'buy') {
    const idx = t.pendingBuy;
    const sp = BOARD[idx];
    const completes = GROUP_OF[idx] && GROUPS[GROUP_OF[idx]].filter((x) => x !== idx).every((x) => state.owner[x] === pid);
    if (sp && p.money - sp.price > 100) return { type: 'buy' };
    if (sp && completes && p.money >= sp.price) return { type: 'buy' };
    return { type: 'pass' };
  }
  // Lift a mortgage when there is plenty of cash.
  if (t.step === 'end') {
    const mort = ownedProps(state, pid).filter((i) => state.mortgaged[i]);
    if (mort.length && p.money - liftCost(mort[0]) > 400) return { type: 'unmortgage', space: mort[0] };
  }
  // Build a house when I own a full set and can afford it.
  const buildable = [];
  const stock = bankStock(state);
  const inStock = (h) => !state.houseLimit || (h < 4 ? stock.houses > 0 : stock.hotels > 0);
  fullGroups(state, pid).forEach((g) => {
    if (GROUPS[g].some((i) => state.mortgaged[i])) return;
    GROUPS[g].forEach((i) => {
      const h = state.houses[i] || 0;
      const minH = Math.min(...GROUPS[g].map((x) => state.houses[x] || 0));
      if (h < 5 && h === minH && inStock(h) && p.money - (BOARD[i].houseCost || 0) > 150) buildable.push(i);
    });
  });
  // Bank out of houses: move a house from a less-built set to my best set, the way a person would,
  // so that set can reach hotels and hand houses back. Without this, two rich bots can sit with
  // every set stuck short of hotels and the game never ends.
  if (!buildable.length && state.houseLimit && stock.houses <= 0 && (t.step === 'end' || t.step === 'roll')) {
    const sets = fullGroups(state, pid).filter((g) => !GROUPS[g].some((i) => state.mortgaged[i]));
    const lvlOf = (g) => Math.min(...GROUPS[g].map((x) => state.houses[x] || 0));
    const target = sets.filter((g) => lvlOf(g) < 4 && p.money - (BOARD[GROUPS[g][0]].houseCost || 0) > 150)
      .sort((a, b) => lvlOf(b) - lvlOf(a) || GROUPS[b][0] - GROUPS[a][0])[0];
    if (target) {
      const src = sets.filter((g) => g !== target && GROUPS[g].some((i) => (state.houses[i] || 0) > 0) && GROUPS[g].every((i) => (state.houses[i] || 0) < 5))
        .sort((a, b) => GROUPS[a][0] - GROUPS[b][0])[0];
      if (src) {
        const maxH = Math.max(...GROUPS[src].map((i) => state.houses[i] || 0));
        return { type: 'sellHouse', space: GROUPS[src].find((i) => (state.houses[i] || 0) === maxH) };
      }
    }
  }
  if (buildable.length && (t.step === 'end' || t.step === 'buy' || t.step === 'roll')) {
    // Finish one set up to hotels before spreading houses thin. Hotels hand their 4 houses back to
    // the bank, so the bank never runs dry with every set stuck at 3 (two rich bots could then go round forever).
    const lvl = (i) => Math.min(...GROUPS[GROUP_OF[i]].map((x) => state.houses[x] || 0));
    buildable.sort((a, b) => lvl(b) - lvl(a) || b - a);
    return { type: 'build', space: buildable[0] };
  }
  // Chase a set: when one deed is missing from a colour set, offer its owner
  // double its price in cash (at most once a turn, the way people haggle).
  if (t.step === 'end' && !state.trade && p._chase !== state.turnCount) {
    for (const g of Object.keys(GROUPS)) {
      const missing = GROUPS[g].filter((i) => state.owner[i] !== pid);
      if (missing.length !== 1 || GROUPS[g].length - 1 < 1) continue;
      const idx = missing[0];
      const holder = state.owner[idx];
      if (!holder || holder === pid || state.players[holder].bankrupt) continue;
      const cash = Math.min(BOARD[idx].price * 2, p.money - 50);
      if (cash < BOARD[idx].price * 1.5) continue;
      p._chase = state.turnCount;
      return { type: 'offer', to: holder, giveMoney: cash, wantMoney: 0, giveProps: [], wantProps: [idx] };
    }
  }
  // Offer one fair trade per game: a property I own to the richest other
  // player, for its face price, so trades actually happen in bot games.
  if (t.step === 'end' && !state.trade && !p._offered) {
    const mine = ownedProps(state, pid);
    if (mine.length) {
      const others = alive(state).filter((x) => x !== pid);
      if (others.length) {
        const to = others.reduce((a, b) => (state.players[b].money > state.players[a].money ? b : a));
        const idx = mine[0];
        p._offered = true;
        return { type: 'offer', to, giveMoney: 0, wantMoney: BOARD[idx].price, giveProps: [idx], wantProps: [] };
      }
    }
  }
  if (t.step === 'end') return { type: 'endTurn' };
  return null;
}

// The host switched the board mid-game (server room:live). Every deed, house and token keeps its
// square; only the names, colours, deck and jail words change. Cards already drawn keep their text.
function liveSetting(s, key, value) {
  if (key !== 'theme' || !s || value === RANDOM_BOARD) return s;
  const t = getTheme(value);
  s.theme = t.id;
  s.names = t.names.slice();
  if (s.log) log(s, 'The board is now ' + t.label + '.', 'info');
  return s;
}

// ---------------------------------------------------------------- view
function themeView(s) {
  const t = getTheme(s.theme);
  return {
    id: t.id, label: t.label, sub: t.sub, emoji: t.emoji, stationWord: t.stationWord, palette: t.palette,
    decks: t.decks, jailWord: t.jailWord, jailIn: t.jailIn, freeIcon: t.freeIcon, cell: t.cell || null, center: t.center || null, money: t.money || null
  };
}
function view(s, viewer, ctx) {
  const over = s.phase === 'over';
  const cur = s.turn ? s.turn.pid : null;
  const players = s.order.map((pid) => {
    const p = s.players[pid];
    const cp = ctx.players.find((x) => x.id === pid);
    return {
      id: pid, name: p.name, color: p.color, emoji: p.emoji,
      money: p.money, pos: p.pos, inJail: p.inJail, jailTurns: p.jailTurns,
      jailFree: p.jailFree, rentHoliday: p.rentHoliday, bankrupt: p.bankrupt,
      connected: cp ? cp.connected : false,
      props: ownedProps(s, pid),
      netWorth: netWorth(s, pid)
    };
  }).sort((a, b) => b.netWorth - a.netWorth);
  const board = BOARD.map((sp, i) => ({
    i, type: sp.type, name: s.names && s.names[i] ? s.names[i] : sp.name, color: sp.color || null, price: sp.price || null,
    tax: sp.tax || null, rent: sp.rent || null, houseCost: sp.houseCost || null,
    owner: s.owner[i] || null, houses: s.houses[i] || 0, mortgaged: !!s.mortgaged[i],
    rentNow: s.owner[i] && !s.mortgaged[i] ? rentFor(s, i, 7) : null,
    tokens: s.order.filter((pid) => !s.players[pid].bankrupt && s.players[pid].pos === i)
      .map((pid) => ({ id: pid, emoji: s.players[pid].emoji, color: s.players[pid].color, inJail: s.players[pid].inJail }))
  }));
  const v = {
    phase: s.phase, step: s.phase === 'play' ? s.turn.step : null,
    current: cur, turnCount: s.turnCount, turnLimit: s.turnLimit, round: s.round || 1, pot: s.pot,
    away: s.away && s.phase === 'play' ? { pid: s.away.pid, autoAt: s.away.since + AWAY_MS } : null, now: Date.now(),
    jackpot: !!s.jackpot, goBonus: !!s.goBonus, lastMove: s.lastMove || null,
    board, players, order: s.order,
    dice: s.dice, diceSeq: s.diceSeq || 0, lastCard: s.lastCard, cardSeq: s.cardSeq || 0, lastEvent: s.lastEvent,
    trade: s.trade, log: s.log.slice(-10),
    pendingBuy: s.phase === 'play' && s.turn.step === 'buy' ? s.turn.pendingBuy : null,
    auction: s.auction && s.phase === 'play' ? { seq: s.auction.seq, idx: s.auction.idx, high: s.auction.high, leader: s.auction.leader, out: s.auction.out.slice(), bids: s.auction.bids, endsAt: s.auction.endsAt } : null,
    theme: themeView(s),
    useAuction: s.useAuction !== false, houseLimit: s.houseLimit !== false, stock: bankStock(s),
    motion: s.motion || (s.walk === 'fast' ? 'quick' : 'full'), walk: (s.motion || (s.walk === 'fast' ? 'quick' : 'full')) === 'quick' ? 'fast' : 'normal',
    debt: s.debt && s.phase === 'play' ? { pid: s.debt.pid, amt: s.debt.amt, why: s.debt.why, to: s.debt.creditor, toName: s.debt.creditor === 'bank' || s.debt.creditor === 'pot' ? 'the bank' : nameOf(s, s.debt.creditor), seq: s.debt.seq } : null,
    winners: s.winners, winReason: s.winReason,
    stats: s.stats || null, bestMoment: s.bestMoment || null,
    me: null
  };
  const me = s.players[viewer.id];
  if (me && !viewer.isScreen) {
    v.me = {
      id: viewer.id, money: me.money, pos: me.pos, inJail: me.inJail, jailTurns: me.jailTurns,
      jailFree: me.jailFree, rentHoliday: me.rentHoliday, bankrupt: me.bankrupt,
      myTurn: isTurn(s, viewer.id), props: ownedProps(s, viewer.id),
      sets: fullGroups(s, viewer.id),
      netWorth: netWorth(s, viewer.id)
    };
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, liveSetting, playerJoined, playerLeft, bot, BOARD, GROUPS, START_MONEY, CHANCE, CHEST, cardText };
