// Secret Hitler themes: plays games in-process for every theme and renders every TV and phone view with the real
// client code. Fails on a crash, on "undefined" / "NaN" on screen, or on a Hitler-theme word in another theme.
// Run with: node test/secret-themes.js
const path = require('path');
const ROOT = path.join(__dirname, '..');
const mod = require(path.join(ROOT, 'games/secret.js'));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
global.PG = {
  icon: require('../public/js/icons').icon,
  esc, avatar: (p, cls) => '<span class="avatar ' + (cls || '') + '" style="background:' + ((p && p.color) || '#888') + '">' + esc(((p && p.name) || '?')[0]) + '</span>',
  register: (id, h) => { global.__sd = h; }
};
// copy any other PG helpers the client might use
const src = require('fs').readFileSync(path.join(ROOT, 'public/games/secret.js'), 'utf8');
const used = [...new Set([...src.matchAll(/PG\.([a-zA-Z]+)/g)].map((m) => m[1]))];
used.forEach((k) => { if (!global.PG[k]) global.PG[k] = (...a) => ''; });
global.window = global; global.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false } } }; global.localStorage = { getItem: () => null, setItem() {} }; global.setTimeout = (f) => 0;
require(path.join(ROOT, 'public/games/secret.js'));
const sd = global.__sd;
const THEMES = ['hitler', 'mob', 'pirates', 'alien', 'vikings', 'vampire', 'krampus', 'zombie', 'west', 'dragon', 'heroes', 'pets', 'ninja', 'robots', 'egypt', 'rome', 'witch'];
const BANNED = /\b(Hitler|Fascists?|Liberals?|President|Chancellor|Ja|Nein|Dictator)\b/;
// Base-game words that should become theme words (rule, mutiny meter, ...) in the other themes.
const PLAIN = /\b(polic(y|ies)|legislative|session|election|governments?|chaos|tracker|investigat\w*)\b/i;
let errs = 0, renders = 0;
const samples = {};
function vis(html) { return html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' '); }
function play(theme, n, seed) {
  let rs = seed; Math.random = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: ['Kris', 'Mom', 'Ava', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal'][i], color: ['#e4572e', '#3a86ff', '#38d06e', '#ff4fa3', '#ffc62f', '#8e9aaf', '#9b0a1d', '#4f2683', '#c9a24a', '#2e4a7d'][i], connected: true, bot: true }));
  const settings = {}; mod.settings.forEach((s) => { settings[s.key] = s.default; }); settings.theme = theme;
  let timers = {};
  const ctx = (actor) => ({ mode: 'tv', test: true, settings, players, actor: actor || null, meta: mod.meta, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } });
  const state = mod.setup(ctx());
  let prevTv = null; const prevPh = {};
  for (let step = 0; step < 4000; step++) {
    // render
    const tvv = JSON.parse(JSON.stringify(mod.view(state, { id: 'tv', name: 'TV', isScreen: true, isController: true }, ctx())));
    const api = (prev, me) => ({ prev, isController: true, isHost: me === 'p0', mode: 'tv', me: me ? { id: me } : null, sfx() {}, render(el, h) { el.html = h; }, send() {}, act() {}, on() {} });
    try {
      const el = {}; sd.tv(el, tvv, api(prevTv)); renders++;
      checkHtml(theme, 'tv ' + tvv.phase, el.html);
      keep(theme, 'tv', tvv, el.html);
    } catch (e) { errs++; if (errs < 15) console.log('TV THROW', theme, tvv.phase, e.stack.split('\n').slice(0, 3).join(' | ')); }
    prevTv = tvv;
    for (const p of players) {
      const v = JSON.parse(JSON.stringify(mod.view(state, { id: p.id, name: p.name, color: p.color, isScreen: false, isHost: p.id === 'p0', isController: p.id === 'p0' }, ctx())));
      try { const el = {}; sd.phone(el, v, api(prevPh[p.id], p.id)); renders++; checkHtml(theme, 'phone ' + v.phase, el.html); keep(theme, 'phone', v, el.html); }
      catch (e) { errs++; if (errs < 15) console.log('PHONE THROW', theme, v.phase, e.stack.split('\n').slice(0, 3).join(' | ')); }
      prevPh[p.id] = v;
    }
    if (state.phase === 'over') return state;
    // act
    let acted = false;
    for (const p of players) {
      const a = mod.bot(state, p.id, ctx());
      if (!a) continue;
      const actor = { id: p.id, isController: p.id === 'p0', isHost: p.id === 'p0' };
      try { mod.actions[a.type](state, actor, a, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
    }
    if (!acted) {
      const k = Object.keys(timers)[0];
      if (k) { const fn = timers[k]; delete timers[k]; fn(state, ctx()); }
      else { try { mod.actions.advance(state, { id: 'p0', isController: true, isHost: true }, {}, ctx()); } catch (e) { if (!e.isGameError) throw e; } }
    }
  }
  return state;
}
function checkHtml(theme, where, html) {
  const t = vis(html);
  if (/undefined|NaN|\[object Object\]/.test(t)) { errs++; if (errs < 30) console.log('BAD TEXT', theme, where, (t.match(/.{0,40}(undefined|NaN|\[object Object\]).{0,40}/) || [])[0]); }
  if (theme !== 'hitler') { const m = t.match(BANNED); if (m) { errs++; if (errs < 40) console.log('HITLER WORD', theme, where, JSON.stringify(t.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' '))); } }
  if (theme !== 'hitler') { const m = t.match(PLAIN); if (m) { errs++; if (errs < 50) console.log('PLAIN WORD', theme, where, JSON.stringify(t.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' '))); } }
}
function keep(theme, kind, v, html) {
  const key = kind + ':' + v.phase + (v.power ? ':' + v.power.type : '') + (v.pause ? ':' + v.pause.kind : '') + (v.me && v.me.role ? ':' + v.me.role : '');
  samples[theme] = samples[theme] || {};
  if (!samples[theme][key]) samples[theme][key] = html;
}
let overs = 0;
for (const th of THEMES) for (const n of [5, 7, 10]) for (let s = 1; s <= 6; s++) { const st = play(th, n, s * 7919 + n); if (st.phase === 'over') overs++; }
console.log('renders', renders, 'errors', errs, 'games over', overs + '/' + THEMES.length * 18);
if (process.env.SD_SAMPLES) require('fs').writeFileSync(process.env.SD_SAMPLES, JSON.stringify(samples));
console.log(errs ? 'FAILED' : 'ALL THEMES RENDER CLEAN');
process.exit(errs ? 1 : 0);
