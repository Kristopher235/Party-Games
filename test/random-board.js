// Random Board is a start preference; the engine stores the concrete edition/map once.
const assert = require('node:assert/strict');
const mono = require('../games/monopoly');
const catan = require('../games/colonists');
const { THEMES } = require('../games/data/monopoly-themes');
const maps = require('../games/data/colonists-maps');

function ctx(game, n, settings = {}) {
  return {
    settings: { ...Object.fromEntries(game.settings.map((s) => [s.key, s.default])), ...settings },
    players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, connected: true })),
    fail: (msg) => { throw new Error(msg); }, clearTimer() {}, setTimer() {}
  };
}
function withFirst(value, callback) {
  const original = Math.random;
  let first = true, seed = 13459677;
  Math.random = () => {
    if (first) { first = false; return value; }
    return ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  };
  try { return callback(); }
  finally { Math.random = original; }
}

const editions = THEMES.filter((t) => t.id !== 'space');
const monoCtx = ctx(mono, 2, { theme: 'random' });
assert.equal(mono.setup(ctx(mono, 2)).theme, 'classic');
for (const [i, edition] of editions.entries()) {
  const s = withFirst((i + .5) / editions.length, () => mono.setup(monoCtx));
  assert.equal(s.theme, edition.id);
  assert.deepEqual(s.names, edition.names);
  assert.equal(mono.view(s, { isScreen: true }, monoCtx).theme.id, edition.id);
  assert.equal(mono.view(s, { id: 'p0' }, monoCtx).theme.id, edition.id);
  assert.equal(monoCtx.settings.theme, 'random');
}
for (const edition of THEMES) assert.equal(mono.setup(ctx(mono, 2, { theme: edition.id })).theme, edition.id);
const named = mono.setup(ctx(mono, 2, { theme: 'golf' }));
mono.liveSetting(named, 'theme', 'random');
assert.equal(named.theme, 'golf');
mono.liveSetting(named, 'theme', 'starwars');
assert.equal(named.theme, 'starwars');

assert.equal(catan.setup(ctx(catan, 3)).mapId, 'random');
const smallPool = ['random', 'chaos', 'small'];
for (const n of [2, 3, 4, 5, 6]) {
  const catanCtx = ctx(catan, n, { map: 'surprise', allow2: true });
  const pool = n > 4 ? ['large'] : smallPool;
  for (const [i, id] of pool.entries()) {
    const s = withFirst((i + .5) / pool.length, () => catan.setup(catanCtx));
    assert.equal(s.mapId, id);
    assert.equal(s.geo.hexes.length, maps[id].rows.reduce((a, b) => a + b, 0));
    assert.equal(s.order.length, n);
    assert.equal(catan.view(s, { isScreen: true }, catanCtx).map.id, id);
    assert.equal(catan.view(s, { id: 'p0' }, catanCtx).map.id, id);
    assert.equal(catanCtx.settings.map, 'surprise');
  }
}
for (const id of Object.keys(maps)) {
  assert.equal(catan.setup(ctx(catan, 3, { map: id })).mapId, id);
  assert.equal(catan.setup(ctx(catan, 5, { map: id })).mapId, 'large');
}
assert.throws(() => catan.setup(ctx(catan, 2, { map: 'surprise' })), /Allow 2 players/);
console.log('Random Board: all 11 visible Monopoly editions, eligible Catan maps across 2–6 players, legacy named choices, normal defaults, and shared resolved views passed.');
