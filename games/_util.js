// Small helpers shared by game modules. Files starting with "_" are not loaded as games.
const crypto = require('crypto');

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
// First entry with the highest fn() value (null when the list is empty).
// Used by game-over stats: "best" is always the first on a tie.
function maxBy(arr, fn) {
  let best = null, bestVal = -Infinity;
  arr.forEach((x) => { const v = fn(x); if (v > bestVal) { bestVal = v; best = x; } });
  return best;
}
function randInt(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
function id(len = 10) { return crypto.randomBytes(16).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, len); }

// Turn a textarea of words ("apple, pear\nplum") into a clean, de-duplicated list.
function parseWords(text, { upper = true, max = 500, maxLen = 24 } = {}) {
  const seen = new Set();
  const out = [];
  String(text || '').split(/[\n,;]+/).forEach((raw) => {
    let w = raw.trim().replace(/\s+/g, ' ');
    if (!w || w.length > maxLen) return;
    if (upper) w = w.toUpperCase();
    if (seen.has(w)) return;
    seen.add(w);
    out.push(w);
  });
  return out.slice(0, max);
}

// Thrown by ctx.fail(): the core catches it and shows the message to the player who acted.
class GameError extends Error {
  constructor(message) { super(message); this.isGameError = true; }
}

// Normalize a multi-select setting value to the list of chosen option values.
// Accepts an array, a single legacy string value, or 'all'. Anything with no
// valid choice (empty array, unknown value) falls back to `fallback` (or all
// options when no fallback is given), so a game never ends up with no pool.
function selList(v, all, fallback) {
  const fb = (fallback || all).slice();
  if (v == null || v === '') return fb;
  const list = Array.isArray(v) ? v.map(String) : [String(v)];
  if (list.includes('all')) return all.slice();
  const out = [...new Set(list.filter((x) => all.includes(x)))];
  return out.length ? out : fb;
}

module.exports = { shuffle, pick, randInt, id, parseWords, GameError, selList, maxBy };
