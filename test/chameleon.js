// Chameleon checks: bots play whole games to the end in both modes, every
// phase shows up, the round result moves on by itself, secrets never leak,
// points add up, and the TV and phone screens draw every view without
// errors (client code run in a sandbox).
// Run with: node test/chameleon.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const mod = require('../games/chameleon');
const TOPICS = require('../games/data/chameleon-topics');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

function loadClient() {
  let def = null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PG = { esc, avatar: (p) => '<span class="avatar">' + esc(p && p.name) + '</span>', plural: (n, a, b) => n + ' ' + (n === 1 ? a : b), register: (id, d) => { def = d; } };
  const document = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'chameleon.js'), 'utf8'),
    { PG, document, window: { addEventListener() {} }, setTimeout: () => 0, clearTimeout() {}, getComputedStyle: () => ({}), console, Date, Math });
  return def;
}
const client = loadClient();
check('client registers tv, phone and art, with quiet phases', client && typeof client.tv === 'function' && typeof client.phone === 'function' && client.quietPhases === true && /<svg/.test(client.art()));

// ---------------------------------------------------------------- topic cards
check('every topic has a name and 16 unique words', TOPICS.every((t) => t.name && t.words.length === 16 && new Set(t.words.map((w) => w.toLowerCase())).size === 16),
  TOPICS.filter((t) => t.words.length !== 16 || new Set(t.words.map((w) => w.toLowerCase())).size !== 16).map((t) => t.name).join(', '));
check('no two topics share a name', new Set(TOPICS.map((t) => t.name)).size === TOPICS.length);

// ---------------------------------------------------------------- bots play whole games
function play(settings, n, mode) {
  const players = 'abcdefghij'.split('').slice(0, n).map((id) => ({ id, name: 'Bot ' + id.toUpperCase(), color: '#fff', connected: true }));
  const timers = {};
  const sfx = [];
  const ctx = (actor) => ({ mode, settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
    setTimer(k, ms, fn) { timers[k] = { fn, ms }; }, clearTimer(k) { delete timers[k]; } });
  const st = mod.setup(ctx(null));
  const out = { leak: false, html: true, sfx, phases: new Set(), resultTimer: 0, resultCount: 0, points: true };
  let prevTv = null; const prevPh = {};
  const api = (me, screen, prev, host) => ({ me, mode, isController: screen || host, isHost: host, prev, now: () => Date.now(), action() {}, toast() {},
    sfx: (s) => sfx.push(s), render: (el, h) => { if (/undefined|NaN|\[object /.test(h)) out.html = false; } });
  for (let i = 0; i < 6000 && st.phase !== 'over'; i++) {
    const before = JSON.stringify(st.scores);
    let acted = false;
    // The host bot moves on from result; let the result timer do it instead, like a real room.
    for (const p of players) {
      const actor = { id: p.id, name: p.name, isController: p.id === 'a' };
      const m = mod.bot(st, p.id, ctx(actor)); if (!m || m.type === 'nextRound') continue;
      try { mod.actions[m.type](st, actor, m, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
    }
    if (!acted) {
      const k = Object.keys(timers)[0]; if (!k) break;
      if (st.phase === 'result') { out.resultCount++; if (k === 'phase' && timers[k].ms >= 4000 && timers[k].ms <= 9000) out.resultTimer++; }
      const t = timers[k]; delete timers[k]; t.fn(st, ctx(null));
    }
    out.phases.add(st.phase);
    // Points only ever go up, and by the documented amounts.
    if (JSON.stringify(st.scores) !== before) {
      const b = JSON.parse(before);
      if (Object.keys(st.scores).some((pid) => st.scores[pid] < (b[pid] || 0) || st.scores[pid] - (b[pid] || 0) > 2)) out.points = false;
    }
    const tv = JSON.parse(JSON.stringify(mod.view(st, { id: 'tv', isScreen: true, isController: true }, ctx(null))));
    const done = st.phase === 'result' || st.phase === 'over';
    if (!done && (tv.secretWord || tv.secret !== null || (tv.chameleon && st.phase !== 'guess'))) out.leak = true;
    client.tv({ querySelectorAll: () => [] }, tv, api(null, true, prevTv, false)); prevTv = tv;
    players.forEach((p) => {
      const v = JSON.parse(JSON.stringify(mod.view(st, { id: p.id }, ctx(null))));
      if (!done && p.id === st.chameleon && v.secretWord) out.leak = true;
      client.phone({ querySelectorAll: () => [] }, v, api({ id: p.id, name: p.name }, false, prevPh[p.id] || null, p.id === 'a')); prevPh[p.id] = v;
    });
  }
  out.state = st;
  return out;
}
const base = {};
mod.settings.forEach((s) => { base[s.key] = s.default; });
const combos = [
  [Object.assign({}, base), 5, 'tv'],
  [Object.assign({}, base, { clueTime: 20, discussTime: 0, ties: 'escape', target: 3 }), 3, 'tv'],
  [Object.assign({}, base, { clueTime: 30, target: 7 }), 10, 'phones'],
  [Object.assign({}, base, { pack: ['custom'], customTopics: 'Pizza: Pepperoni, Mushroom, Olives, Ham, Pineapple, Onion, Peppers, Sausage' }), 4, 'tv']
];
let allOver = true, noLeak = true, cleanHtml = true, pointsOk = true, resultAuto = 0, results = 0;
const phases = new Set(), sounds = new Set();
for (const [settings, n, mode] of combos) {
  for (let g = 0; g < 5; g++) {
    const r = play(settings, n, mode);
    if (r.state.phase !== 'over' || !r.state.winners || !r.state.winners.length) allOver = false;
    if (r.leak) noLeak = false;
    if (!r.html) cleanHtml = false;
    if (!r.points) pointsOk = false;
    resultAuto += r.resultTimer; results += r.resultCount;
    r.phases.forEach((p) => phases.add(p));
    r.sfx.forEach((s) => sounds.add(s));
  }
}
check('bots play 3 to 10 players, both modes, to game over (20 games)', allOver);
const all = ['reveal', 'clues', 'discuss', 'vote', 'accuse', 'guess', 'result', 'over'];
check('every phase shows up', all.every((p) => phases.has(p)), all.filter((p) => !phases.has(p)).join(' '));
check('the round result moves on by itself after a few seconds', results > 0 && resultAuto === results, resultAuto + '/' + results);
check('the secret word and the Chameleon never leak early', noLeak);
check('points only go up, by 1 or 2', pointsOk);
check('TV and phone screens draw every view with no undefined/NaN', cleanHtml);
check('TV sounds: clues, votes, card deals, and never the whoosh', sounds.has('card') && sounds.has('vote') && sounds.has('start') && !sounds.has('whoosh'), [...sounds].join(','));

// ---------------------------------------------------------------- a skipped guess reads right
(function skippedGuess() {
  const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: 'P' + id, color: '#fff', connected: true }));
  const ctx = { mode: 'tv', settings: Object.assign({}, base, { discussTime: 0 }), players, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} };
  const st = mod.setup(ctx);
  const host = { id: 'tv', isScreen: true, isController: true };
  mod.actions.startClues(st, host, {}, ctx);
  while (st.phase === 'clues') mod.actions.advance(st, host, {}, ctx);
  mod.actions.advance(st, host, {}, ctx); // discuss -> vote
  st.participants.forEach((pid) => { if (pid !== st.chameleon) mod.actions.vote(st, { id: pid }, { target: st.chameleon }, ctx); });
  const other = st.participants.find((pid) => pid !== st.chameleon);
  mod.actions.vote(st, { id: st.chameleon }, { target: other }, ctx);
  check('everyone voting the Chameleon accuses them', st.phase === 'accuse' && st.accused === st.chameleon);
  st.phase = 'guess'; // the 8 s reveal timer would do this
  mod.actions.advance(st, host, {}, ctx); // host skips the guess
  const v = mod.view(st, host, ctx);
  check('skipped guess: caught, and the room gets the points', v.phase === 'result' && v.outcome === 'caught' && v.guess === null && st.participants.filter((p) => p !== st.chameleon).every((p) => st.scores[p] === 1));
  const html = [];
  client.tv({ querySelectorAll: () => [] }, JSON.parse(JSON.stringify(v)), { me: null, mode: 'tv', isController: true, prev: null, now: () => Date.now(), sfx() {}, render: (el, h) => html.push(h) });
  check('skipped guess result does not say "guessed undefined"', html.length && !/undefined/.test(html[0]) && /did not guess/.test(html[0]));
})();

// Clue timer: 45 s by default, and the host can still turn it off or pick another time.
(function clueTimeDefault() {
  const s = mod.settings.find((x) => x.key === 'clueTime');
  const vals = s ? s.options.map((o) => o.value) : [];
  check('clue timer defaults to 45 s; Off, 30, 45 and 60 are options', s && s.default === 45 && [0, 30, 45, 60].every((v) => vals.includes(v)), s && JSON.stringify(vals));
})();

// ---------------------------------------------------------------- looks
// Every look plays a whole game drawing the TV and phones, and themeOf picks the look.
(function looks() {
  const lookSetting = mod.settings.find((x) => x.key === 'look');
  const ids = lookSetting ? lookSetting.options.map((o) => o.value) : [];
  check('look setting has 3 looks, default Jungle Sun', ids.length === 3 && lookSetting.default === 'jungle', ids.join(','));
  for (const look of ids) {
    const settings = Object.assign({}, base, { look });
    let ok = true, err = '';
    try { for (const [n, mode] of [[5, 'tv'], [4, 'phones']]) { const r = play(settings, n, mode); if (r.state.phase !== 'over' || !r.html || r.leak) ok = false; } }
    catch (e) { ok = false; err = e.message; }
    check('look "' + look + '": themeOf gives it, TV and phones draw a whole game', client.themeOf(settings) === look && ok, err);
  }
  check('themeOf falls back to Jungle Sun', client.themeOf({}) === 'jungle' && client.themeOf({ look: 'nope' }) === 'jungle' && client.themeOf(null) === 'jungle');
})();

console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
process.exit(failed ? 1 : 0);
