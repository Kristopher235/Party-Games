// Spotlight home (public/js/spotlight.js): the row, the tabs and the player count filter,
// checked against the real game list from the server. Run with: node test/spotlight.js
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const vm = require('vm');

const PORT = 3600 + Math.floor(Math.random() * 400);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// The browser files only need a window, an esc helper and a document to exist when loaded.
function loadClient() {
  const doc = { readyState: 'complete', title: '', body: { dataset: {} }, getElementById: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => ({ content: {} }) };
  const win = { document: doc };
  win.window = win;
  const ctx = vm.createContext(win);
  ['pg.js', 'icons.js', 'hub.js', 'brand.js', 'spotlight.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8'), ctx, { filename: f }));
  return win;
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: 'ignore' });
  let data = null;
  for (let i = 0; i < 40 && !data; i++) {
    await wait(150);
    try { data = await (await fetch('http://localhost:' + PORT + '/api/games')).json(); } catch (e) { /* not up yet */ }
  }
  srv.kill();
  if (!data) { console.log('FAIL server did not start'); process.exit(1); }

  const w = loadClient();
  const { SPOT, BRAND } = w;
  const base = { games: data.games, sections: data.sections, favs: [], only: 'all', n: 0, artOf: (id) => '<i>' + id + '</i>' };

  const all = SPOT.items(base);
  check('All shows every game once', all.list.length === data.games.length && new Set(all.list.map((x) => x.g.id)).size === data.games.length, all.list.length + ' of ' + data.games.length);
  check('nothing hidden with Any count', all.hidden === 0);

  const fav = SPOT.items(Object.assign({}, base, { favs: ['werewolf', 'codenames'] }));
  check('favorites lead the row', fav.list[0].g.id === 'codenames' || fav.list[0].g.id === 'werewolf', fav.list.slice(0, 2).map((x) => x.g.id).join(','));
  check('a favorite is not listed twice', new Set(fav.list.map((x) => x.g.id)).size === fav.list.length);
  check('a favorite keeps its own section name', fav.list[0].sec.id !== 'fav');

  const two = SPOT.items(Object.assign({}, base, { n: 2 }));
  check('player count 2 keeps only games for 2', two.list.length > 0 && two.list.every((x) => x.g.min <= 2 && x.g.max >= 2), two.list.map((x) => x.g.id).join(','));
  check('player count 2 counts the rest as hidden', two.hidden === data.games.length - two.list.length && two.hidden > 0, String(two.hidden));
  const html2 = SPOT.html(Object.assign({}, base, { n: 2 }));
  check('hidden games get a "more games" card', html2.includes('data-sp="anycount"') && html2.includes('+' + two.hidden));
  check('the bar shows the count', html2.includes('2 players'));

  const sec = data.sections[0].id;
  const one = SPOT.items(Object.assign({}, base, { only: sec }));
  check('a section tab shows only that section', one.list.length > 0 && one.list.every((x) => x.g.section === sec));

  const tabs = SPOT.tabs(base).map((t) => t.id);
  check('tabs start with All and skip Favorites when there are none', tabs[0] === 'all' && !tabs.includes('fav'));
  check('Favorites tab shows once there is one', SPOT.tabs(Object.assign({}, base, { favs: ['taboo'] })).some((t) => t.id === 'fav'));

  const html = SPOT.html(base);
  check('List toggle is on the screen', html.includes('data-view="list"'));
  check('a code box is one tap away', html.includes('data-sp="code"'));
  check('logo comes from brand.js', html.includes(w.PG.esc(BRAND.word1)) && html.includes(w.PG.esc(BRAND.word2)));
  check('every game has a tile', data.games.every((g) => html.includes('data-spot="' + g.id + '"')));

  const hero = SPOT.hero(data.games[0], Object.assign({}, base, { n: 4 }));
  check('hero has a Play button and the player range', hero.includes('data-sp="play"') && hero.includes(w.HUB.range(data.games[0])));

  console.log((failed ? 'FAILED ' + failed + ' of ' : 'ALL ') + (passed + failed) + (failed ? '' : ' PASSED'));
  process.exit(failed ? 1 : 0);
})();
