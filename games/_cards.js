// Shared playing-card helpers for the Card Games section (Cribbage now; Euchre,
// Hold'em, President, Hearts, Spoons later). Files starting with "_" are not
// loaded as games.
//
// A card is a 2-character string: rank + suit, e.g. 'AS', 'TH', 'QD', '5C'.
// Ranks: A 2 3 4 5 6 7 8 9 T J Q K. Suits: S H D C. Plain strings keep game
// state plain data, easy to compare and to send in views.
const { shuffle } = require('./_util');

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
const SUITS = ['S', 'H', 'D', 'C'];
const RANK_NAMES = { A: 'Ace', T: '10', J: 'Jack', Q: 'Queen', K: 'King' };
const SUIT_NAMES = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
const SUIT_SYMBOLS = { S: '♠', H: '♥', D: '♦', C: '♣' };

// Fresh 52-card deck in a fixed order (shuffle it with shuffledDeck()).
function deck() {
  const out = [];
  SUITS.forEach((s) => RANKS.forEach((r) => out.push(r + s)));
  return out;
}
function shuffledDeck() { return shuffle(deck()); }

const rankOf = (c) => c[0];
const suitOf = (c) => c[1];
// 1 (Ace) .. 13 (King): order for runs and sorting.
const order = (c) => RANKS.indexOf(c[0]) + 1;
// Pip value for counting to 15/31: face cards are 10, Ace is 1.
const pips = (c) => Math.min(10, order(c));
const isRed = (c) => c[1] === 'H' || c[1] === 'D';
const isCard = (c) => typeof c === 'string' && c.length === 2 && RANKS.includes(c[0]) && SUITS.includes(c[1]);

// "5♥", "10♠", "Q♦": short label for logs and toasts.
function label(c) { return (c[0] === 'T' ? '10' : c[0]) + SUIT_SYMBOLS[c[1]]; }
// "Queen of Diamonds".
function longName(c) { return (RANK_NAMES[c[0]] || c[0]) + ' of ' + SUIT_NAMES[c[1]]; }

// Sort a hand low to high, suits grouped within a rank (S H D C).
function sortHand(cards) {
  return cards.slice().sort((a, b) => order(a) - order(b) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]));
}

// Deal `count` cards to each seat, one at a time round the table like a
// real dealer, starting with seats[0]. Returns { hands: {seat: [cards]}, rest }.
function deal(deckCards, seats, count) {
  const d = deckCards.slice();
  const hands = {};
  seats.forEach((s) => { hands[s] = []; });
  for (let i = 0; i < count; i++) seats.forEach((s) => hands[s].push(d.shift()));
  return { hands, rest: d };
}

// Every k-card combination of a list (small lists only: hands of 4-6).
function combos(list, k) {
  const out = [];
  const pick = (start, acc) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let i = start; i < list.length; i++) { acc.push(list[i]); pick(i + 1, acc); acc.pop(); }
  };
  pick(0, []);
  return out;
}

// Table look setting shared by every card game (felt, wood and card backs).
// The client draws it (public/games/cards.js TABLES); keep the values in step.
const TABLE_SETTING = { key: 'table', label: 'Table look', type: 'select', live: true, options: [
  { value: 'sage', label: 'Sage felt and maple' },
  { value: 'midnight', label: 'Midnight and brass' },
  { value: 'oxblood', label: 'Oxblood leather' },
  { value: 'lodge', label: 'Lodge (wood and plaid)' }
], default: 'sage', help: 'Felt and card backs for the Themed look.' };
// Each game starts on its own look (Cribbage sage, Hold'em midnight, President
// oxblood) so no two games share a default palette.
const NEON_TABLE = { value: 'neon', label: 'Arcade Nights' };
const tableSetting = (def, neon = false) => Object.assign({}, TABLE_SETTING, {
  default: def || TABLE_SETTING.default,
  options: neon ? [...TABLE_SETTING.options, NEON_TABLE] : TABLE_SETTING.options
});
const tableOf = (settings, def, neon = false) => (tableSetting(def, neon).options.some((o) => o.value === settings?.table) ? settings.table : def || TABLE_SETTING.default);

module.exports = { TABLE_SETTING, tableSetting, tableOf, RANKS, SUITS, SUIT_SYMBOLS, SUIT_NAMES, deck, shuffledDeck, rankOf, suitOf, order, pips, isRed, isCard, label, longName, sortHand, deal, combos };
