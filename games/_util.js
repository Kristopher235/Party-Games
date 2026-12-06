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

module.exports = { shuffle, pick, randInt, id, parseWords, GameError };
