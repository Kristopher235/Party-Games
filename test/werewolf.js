// Werewolf: rules, secrets and every screen in every theme, in-process (no server).
// Plays bot games for each theme and player count, checks nobody sees what they should not, and renders every
// TV and phone view with the real client code. Fails on a crash, on "undefined" / "NaN" on screen, on a leak,
// or on a classic-theme word showing in another theme. Run with: node test/werewolf.js
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const mod = require(path.join(ROOT, 'games/werewolf.js'));
const { THEMES } = mod._test;

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else { failed++; console.log('FAIL ' + name + (extra ? '  ' + extra : '')); }
}

// ---------------------------------------------------------------- client stub
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
global.PG = {
  esc, games: {},
  avatar: (p, o) => '<span class="avatar" style="background:' + ((p && p.color) || '#888') + '">' + esc(((p && p.name) || '?')[0]) + '</span>',
  register: (id, h) => { global.PG.games[id] = h; }
};
global.window = global;
global.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {} } };
global.localStorage = { getItem: () => null, setItem() {} };
const clientSrc = path.join(ROOT, 'public/games/werewolf.js');
let ui = null;
if (fs.existsSync(clientSrc)) { require(clientSrc); ui = global.PG.games.werewolf; }

function vis(html) { return html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' '); }
// Words from the classic theme that must never show in another theme.
const CLASSIC = /\b(Werewol(f|ves)|Villagers?|Seer|Healer|Hunter|Witch)\b/;
let renders = 0;
function renderCheck(theme, where, html) {
  renders++;
  const t = vis(html);
  check(theme + ' ' + where + ': no undefined/NaN', !/undefined|NaN|\[object Object\]/.test(t), (t.match(/.{0,50}(undefined|NaN|\[object Object\]).{0,50}/) || [])[0]);
  if (/\bYou was\b/.test(t)) check(theme + ' ' + where + ': says "You were"', false, (t.match(/.{0,30}You was.{0,30}/) || [])[0]);
  if (theme !== 'classic') { const m = t.match(CLASSIC); check(theme + ' ' + where + ': only its own words', !m, m && JSON.stringify(t.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, ' '))); }
}

// ---------------------------------------------------------------- game runner
const NAMES = ['Kris', 'Mom', 'Ava', 'Ben', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kai', 'Lu', 'Max', 'Nia'];
const COLORS = ['#e4572e', '#3a86ff', '#38d06e', '#ff4fa3', '#ffc62f', '#8e9aaf', '#9b0a1d', '#4f2683', '#c9a24a', '#2e4a7d', '#17804b', '#ff7f11', '#00c2a8', '#b967ff', '#d14b36', '#6f8f2a'];
function makeGame(n, settings, mode) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: NAMES[i], color: COLORS[i], connected: true, bot: true }));
  const s = {}; mod.settings.forEach((x) => { s[x.key] = x.default; }); Object.assign(s, settings || {});
  const timers = {};
  const wins = [];
  const ctx = (actor) => ({ mode: mode || 'tv', test: true, settings: s, players, actor: actor || null, meta: mod.meta,
    fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win(ids) { wins.push(...ids); },
    setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } });
  const state = mod.setup(ctx());
  return { state, players, ctx, timers, wins, s };
}
function act(g, pid, type, payload) {
  const actor = { id: pid, isController: pid === 'p0', isHost: pid === 'p0' };
  mod.actions[type](g.state, actor, payload || {}, g.ctx(actor));
}
function fireTimer(g, prefer) {
  const k = (prefer && g.timers[prefer]) ? prefer : Object.keys(g.timers).find((x) => x !== 'away');
  if (!k) return false;
  const fn = g.timers[k]; delete g.timers[k]; fn(g.state, g.ctx());
  return true;
}
const tvViewer = { id: 'tv', name: 'TV', isScreen: true, isController: true };
const phoneViewer = (p) => ({ id: p.id, name: p.name, color: p.color, isScreen: false, isHost: p.id === 'p0', isController: p.id === 'p0' });

// No leaks: the TV never sees a living player's role; a phone never sees another living player's role,
// except wolves seeing their pack; only the right role gets a night task.
function leakCheck(g, where) {
  const st = g.state;
  const over = st.phase === 'over';
  const tvv = mod.view(st, tvViewer, g.ctx());
  const tvBad = tvv.seats.filter((s) => s.alive && !over && (s.role || s.team || s.wolf));
  check(where + ': TV sees no living role', !tvBad.length, JSON.stringify(tvBad));
  check(where + ': TV gets no private block', !tvv.me);
  const js = JSON.stringify(tvv);
  check(where + ': TV view has no night picks', !/"picks"|"task"|"checks"/.test(js));
  for (const p of g.players) {
    const v = mod.view(st, phoneViewer(p), g.ctx());
    const mine = st.roles[p.id];
    const bad = v.seats.filter((s) => s.id !== p.id && s.alive && !over && (s.role || s.team || (s.wolf && mine !== 'wolf')));
    check(where + ': ' + p.id + ' sees no living role', !bad.length, JSON.stringify(bad));
    if (v.me && v.me.task) {
      const k = v.me.task.kind;
      const ok = { bite: 'wolf', meet: 'wolf', see: 'seer', protect: 'healer', brew: 'witch', sleep: null }[k];
      check(where + ': ' + p.id + ' task fits role', ok === null ? !['wolf', 'seer', 'healer'].includes(mine) : ok === mine, mine + ' got ' + k);
    }
    if (mine !== 'wolf' && v.me) check(where + ': non-wolf sees no pack', !v.me.wolves);
  }
}

function playBots(g, opts) {
  const o = opts || {};
  const prevTv = { v: null }, prevPh = {};
  const st = g.state;
  for (let step = 0; step < 3000; step++) {
    if (o.render && ui) {
      const tvv = JSON.parse(JSON.stringify(mod.view(st, tvViewer, g.ctx())));
      const api = (prev, me) => ({ prev, isController: !me, isHost: me === 'p0', mode: g.s.mode || 'tv', role: me ? 'player' : 'screen', me: me ? { id: me } : null,
        sfx() {}, render(el, h) { el.html = h; }, action() {}, now: () => Date.now(), esc, avatar: PG.avatar, toast() {} });
      try { const el = {}; ui.tv(el, tvv, api(prevTv.v)); renderCheck(g.state.theme, 'tv ' + tvv.phase, el.html); if (o.samples) keep(o.samples, 'tv', tvv, el.html); }
      catch (e) { check('tv render ' + tvv.phase, false, e.stack.split('\n').slice(0, 3).join(' | ')); }
      prevTv.v = tvv;
      for (const p of g.players) {
        const v = JSON.parse(JSON.stringify(mod.view(st, phoneViewer(p), g.ctx())));
        try { const el = {}; ui.phone(el, v, api(prevPh[p.id], p.id)); renderCheck(g.state.theme, 'phone ' + v.phase, el.html); if (o.samples) keep(o.samples, 'phone', v, el.html); }
        catch (e) { check('phone render ' + v.phase, false, e.stack.split('\n').slice(0, 3).join(' | ')); }
        prevPh[p.id] = v;
      }
    }
    if (o.leaks) leakCheck(g, 'step ' + step + ' ' + st.phase);
    if (st.phase === 'over') return st;
    let acted = false;
    for (const p of g.players) {
      const a = mod.bot(st, p.id, g.ctx({ id: p.id }));
      if (!a) continue;
      try { act(g, p.id, a.type, a); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
    }
    if (!acted && !fireTimer(g)) act(g, 'p0', 'forceSkip');
  }
  return st;
}
function keep(samples, kind, v, html) {
  const key = kind + ':' + v.phase + (v.pause ? ':' + v.pause.kind : '') + (v.me && v.me.task ? ':' + v.me.task.kind : '') + (v.me && !v.me.alive ? ':dead' : '') + (v.me && v.me.role ? ':' + v.me.role : '');
  if (!samples[key]) samples[key] = { view: v, html };
}

// ---------------------------------------------------------------- rules
(function rules() {
  const roleList = mod._test.roleList;
  check('5 players: 1 wolf + seer', roleList(5, { seer: 'on', healer: 'auto', hunter: 'auto', witch: 'auto', fool: 'off', wolves: 'auto' }).join() === 'wolf,seer,villager,villager,villager');
  check('7 players: 2 wolves', roleList(7, { wolves: 'auto' }).filter((r) => r === 'wolf').length === 2);
  check('16 players: 4 wolves', roleList(16, { wolves: 'auto' }).filter((r) => r === 'wolf').length === 4);
  check('wolves never more than half minus one', roleList(5, { wolves: 4 }).filter((r) => r === 'wolf').length === 2);
  check('every list is the right size', [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].every((n) => roleList(n, { fool: 'on', witch: 'on', hunter: 'on', healer: 'on', elder: 'on', cursed: 'on' }).length === n));
  check('16 players with every role on keeps two plain villagers', roleList(16, { fool: 'on', witch: 'on', hunter: 'on', healer: 'on', elder: 'on', cursed: 'on' }).filter((r) => r === 'villager').length >= 2);
  check('tiny game keeps a plain villager', roleList(5, { fool: 'on', witch: 'on', hunter: 'on', healer: 'on' }).includes('villager'));

  // A scripted night: wolves agree, healer saves the target, nobody dies.
  let g = makeGame(8, { healer: 'on', hunter: 'off', witch: 'off' });
  act(g, 'p0', 'forceSkip'); // skip roles
  check('night starts after roles', g.state.phase === 'night' && g.state.night === 1);
  const R = (r) => g.players.map((p) => p.id).filter((pid) => g.state.roles[pid] === r);
  const wolves = R('wolf'), healer = R('healer')[0], seer = R('seer')[0];
  const victim = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'villager');
  wolves.forEach((w) => act(g, w, 'bite', { target: victim }));
  act(g, healer, 'protect', { target: victim });
  act(g, seer, 'see', { target: wolves[0] });
  check('seer learns a wolf', g.state.checked[seer][0].wolf === true);
  const sv = mod.view(g.state, phoneViewer({ id: seer }), g.ctx());
  check('seer phone shows the result', sv.me.task.result && sv.me.task.result.wolf === true);
  // the night min timer is armed; fire it
  fireTimer(g, 'nightmin');
  check('dawn after the night', g.state.phase === 'pause' && g.state.pause.kind === 'dawn');
  check('healer saved the victim', g.state.alive[victim] && g.state.pause.saved && g.state.pause.died.length === 0);
  fireTimer(g, 'pause');
  check('day after dawn', g.state.phase === 'day');
  // healer cannot repeat
  // Vote out a wolf: everyone votes wolves[0]
  act(g, 'p0', 'startVote');
  check('vote opens', g.state.phase === 'vote');
  g.players.forEach((p) => { if (p.id !== wolves[0]) act(g, p.id, 'vote', { target: wolves[0] }); });
  act(g, wolves[0], 'vote', { target: victim });
  check('most votes is out', !g.state.alive[wolves[0]] && g.state.pause.kind === 'verdict' && g.state.pause.banished === wolves[0]);
  const tvv = mod.view(g.state, tvViewer, g.ctx());
  check('reveal shows the banished role', tvv.seats.find((s) => s.id === wolves[0]).role === 'wolf');
  fireTimer(g, 'pause');
  check('night 2 after the vote', g.state.phase === 'night' && g.state.night === 2);
  let err = null;
  try { act(g, healer, 'protect', { target: victim }); } catch (e) { err = e.message; }
  check('healer cannot protect the same player twice in a row', /two nights/.test(err || ''));

  // Tie -> revote between the tied, then nobody.
  g = makeGame(6, { healer: 'off' });
  act(g, 'p0', 'forceSkip');
  act(g, 'p0', 'forceSkip'); // end night (nobody picked)
  fireTimer(g, 'pause');
  act(g, 'p0', 'startVote');
  const ids = g.players.map((p) => p.id);
  // p0,p1,p2 vote p3; p3,p4,p5 vote p0 -> tie 3-3
  ['p0', 'p1', 'p2'].forEach((p) => act(g, p, 'vote', { target: 'p3' }));
  ['p3', 'p4', 'p5'].forEach((p) => act(g, p, 'vote', { target: 'p0' }));
  check('a tie gives a revote', g.state.pause && g.state.pause.revote && g.state.pause.revote.sort().join() === 'p0,p3');
  fireTimer(g, 'pause');
  check('revote limits the choices', g.state.phase === 'vote' && g.state.revote && mod.view(g.state, phoneViewer({ id: 'p1' }), g.ctx()).me.voteTargets.sort().join() === 'p0,p3');
  ['p0', 'p1', 'p2'].forEach((p) => act(g, p, 'vote', { target: 'p3' }));
  ['p3', 'p4', 'p5'].forEach((p) => act(g, p, 'vote', { target: 'p0' }));
  check('second tie: nobody is out', g.state.pause && !g.state.pause.revote && !g.state.pause.banished && ids.every((p) => g.state.alive[p]));

  // Hunter shoots when killed at night.
  g = makeGame(8, { hunter: 'on', healer: 'off', witch: 'off' });
  act(g, 'p0', 'forceSkip');
  const hw = g.players.map((p) => p.id).filter((pid) => g.state.roles[pid] === 'wolf');
  const hunter = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'hunter');
  hw.forEach((w) => act(g, w, 'bite', { target: hunter }));
  act(g, 'p0', 'forceSkip'); // end the night now
  check('hunter is dead at dawn', !g.state.alive[hunter]);
  fireTimer(g, 'pause');
  check('hunter gets a shot', g.state.phase === 'hunter' && g.state.hunter.pid === hunter);
  const hv = mod.view(g.state, phoneViewer({ id: hunter }), g.ctx());
  check('hunter phone knows it is their shot', hv.me.shooter === true);
  act(g, hunter, 'shoot', { target: hw[0] });
  check('hunter took a wolf down', !g.state.alive[hw[0]] && g.state.pause.kind === 'shot');

  // Witch saves the wolves' target with the potion, then has no save left.
  g = makeGame(10, { witch: 'on', healer: 'off' });
  act(g, 'p0', 'forceSkip');
  const ww = g.players.map((p) => p.id).filter((pid) => g.state.roles[pid] === 'wolf');
  const witch = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'witch');
  const t2 = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'villager');
  let werr = null;
  try { act(g, witch, 'brew', { save: true }); } catch (e) { werr = e.message; }
  check('witch waits for the wolves', !!werr);
  ww.forEach((w) => act(g, w, 'bite', { target: t2 }));
  const wv = mod.view(g.state, phoneViewer({ id: witch }), g.ctx());
  check('witch sees who was attacked', wv.me.task.attacked === t2);
  act(g, witch, 'brew', { save: true, poison: ww[0] });
  act(g, 'p0', 'forceSkip');
  check('witch saved the target and poisoned a wolf', g.state.alive[t2] && !g.state.alive[ww[0]] && !g.state.potions.save && !g.state.potions.poison);

  // Fool wins alone when voted out.
  g = makeGame(9, { fool: 'on' });
  const fool = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'fool');
  act(g, 'p0', 'forceSkip'); act(g, 'p0', 'forceSkip'); fireTimer(g, 'pause');
  act(g, 'p0', 'startVote');
  g.players.forEach((p) => { if (g.state.alive[p.id]) act(g, p.id, 'vote', { target: p.id === fool ? g.players.find((x) => x.id !== fool && g.state.alive[x.id]).id : fool }); });
  fireTimer(g, 'pause');
  check('fool wins when voted out', g.state.phase === 'over' && g.state.winner === 'fool' && g.wins.join() === fool);

  // Peaceful first night: nobody dies.
  g = makeGame(7, { peaceful: true });
  act(g, 'p0', 'forceSkip');
  const pw = g.players.map((p) => p.id).filter((pid) => g.state.roles[pid] === 'wolf');
  const pv = mod.view(g.state, phoneViewer({ id: pw[0] }), g.ctx());
  check('peaceful night: wolves just meet', pv.me.task.kind === 'meet' && pv.me.wolves.length === pw.length - 1);
  act(g, 'p0', 'forceSkip');
  check('peaceful night: nobody died', g.state.pause.died.length === 0);

  // Elder lives through the first bite, not the second.
  g = makeGame(11, { elder: 'on', healer: 'off', witch: 'off' });
  act(g, 'p0', 'forceSkip');
  const ew = g.players.map((p) => p.id).filter((pid) => g.state.roles[pid] === 'wolf');
  const elder = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'elder');
  check('elder is dealt when on', !!elder);
  ew.forEach((w) => act(g, w, 'bite', { target: elder }));
  act(g, 'p0', 'forceSkip');
  check('elder survives the first bite, and dawn shows nobody died', g.state.alive[elder] && g.state.pause.died.length === 0);
  check('elder looks like any quiet night on the TV', mod.view(g.state, { id: 'tv', isScreen: true }, g.ctx()).pause.saved === false);
for (let i = 0; i < 8 && g.state.phase !== 'night'; i++) act(g, 'p0', 'forceSkip');
  ew.filter((w) => g.state.alive[w]).forEach((w) => act(g, w, 'bite', { target: elder }));
  act(g, 'p0', 'forceSkip');
  check('elder dies to the second bite', !g.state.alive[elder]);

  // Cursed joins the wolves when bitten, and learns the pack.
  g = makeGame(12, { cursed: 'on', healer: 'off', witch: 'off', seer: 'on' });
  act(g, 'p0', 'forceSkip');
  const cw = g.players.map((p) => p.id).filter((pid) => g.state.roles[pid] === 'wolf');
  const cursed = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'cursed');
  const cseer = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'seer');
  if (cseer !== cursed) act(g, cseer, 'see', { target: cursed });
  check('seer sees the Cursed as not a wolf before the bite', !(g.state.checked[cseer] || [{ wolf: false }])[0].wolf);
  cw.forEach((w) => act(g, w, 'bite', { target: cursed }));
  act(g, 'p0', 'forceSkip');
  check('cursed did not die', g.state.alive[cursed] && g.state.pause.died.length === 0);
  check('cursed is now a wolf', g.state.roles[cursed] === 'wolf');
  const cv = mod.view(g.state, phoneViewer({ id: cursed }), g.ctx());
  check('cursed phone shows the turn and the pack', cv.me.turned === 1 && cv.me.wolves.length === cw.length && cv.me.team === 'wolves');
  if (ui) { const el = {}; ui.phone(el, JSON.parse(JSON.stringify(cv)), { prev: null, isController: false, isHost: false, mode: 'tv', role: 'player', me: { id: cursed }, render(e, h) { e.html = h; }, sfx() {} }); check('cursed phone says they were bitten', /You were bitten/.test(vis(el.html || ''))); }
  const ov = mod.view(g.state, phoneViewer({ id: cw[0] }), g.ctx());
  check('old wolves see the new packmate', ov.me.wolves.includes(cursed));

  // Leaving: a wolf leaving can end the game.
  g = makeGame(5, {});
  act(g, 'p0', 'forceSkip');
  const lone = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'wolf');
  mod.playerLeft(g.state, lone, g.ctx());
  check('last wolf leaving: village wins', g.state.phase === 'over' && g.state.winner === 'village');

  // Wolves win at parity.
  g = makeGame(5, { healer: 'off' });
  act(g, 'p0', 'forceSkip');
  const w5 = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'wolf');
  const v5 = g.players.map((p) => p.id).filter((pid) => pid !== w5);
  mod.playerLeft(g.state, v5[0], g.ctx());
  mod.playerLeft(g.state, v5[1], g.ctx());
  check('1 wolf vs 2: still going', g.state.phase !== 'over');
  mod.playerLeft(g.state, v5[2], g.ctx());
  check('wolves win when they match the rest', g.state.phase === 'over' && g.state.winner === 'wolves');

  // Dropped phone: a gone seer is skipped after 45 s, the night still ends.
  g = makeGame(6, { healer: 'off' });
  g.players.forEach((p) => { p.bot = false; });
  act(g, 'p0', 'forceSkip');
  const ds = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'seer');
  const dw = g.players.map((p) => p.id).find((pid) => g.state.roles[pid] === 'wolf');
  act(g, dw, 'bite', { target: ds });
  g.players.find((p) => p.id === ds).connected = false;
  g.state.away = { [ds]: Date.now() - 60000 };
  g.state.nightAt = Date.now() - 60000;
  g.timers.away(g.state, g.ctx());
  check('a dropped phone does not freeze the night', g.state.phase === 'pause' && g.state.pause.kind === 'dawn');
})();

// ---------------------------------------------------------------- night phones look alike (playtest)
// A glance at any phone at night must not show the role: same tags and classes for everyone, only words differ.
(function nightLook() {
  if (!ui) return;
  const shape = (html) => html
    .replace(/<div class="ww-nnote">[\s\S]*?<\/div>(?=<div class="ww-targets)/, '<div class="ww-nnote"></div>')
    .replace(/<small>[^<]*<\/small>/g, '').replace(/<span class="ww-picks">[\s\S]*?<\/span><\/span>/g, '')
    .replace(/<span class="avatar[^>]*>[\s\S]*?<\/span>/g, '<i></i>')
    .replace(/>[^<]+</g, '><')
    .replace(/<([a-z0-9]+)([^>]*)>/g, (m, tag, at) => { const c = at.match(/class="[^"]*"/); return '<' + tag + (c ? ' ' + c[0] : '') + '>'; })
    .replace(/class="([^"]*)"/g, (m, c) => 'class="' + c.split(' ').filter((x) => !['on', 'blocked', 'done'].includes(x)).join(' ') + '"');
  const draw = (g, pid) => {
    const v = JSON.parse(JSON.stringify(mod.view(g.state, phoneViewer(g.players.find((p) => p.id === pid)), g.ctx())));
    const el = {}; ui.phone(el, v, { prev: null, isHost: false, isController: false, mode: 'tv', role: 'player', me: { id: pid }, sfx() {}, render(e, h) { e.html = h; }, action() {}, now: () => Date.now(), esc, avatar: PG.avatar, toast() {} });
    return el.html;
  };
  const same = (g, where) => {
    const alive = g.players.filter((p) => g.state.alive[p.id]).map((p) => p.id);
    const shapes = {};
    alive.forEach((pid) => { const k = shape(draw(g, pid)); (shapes[k] = shapes[k] || []).push(g.state.roles[pid]); });
    check('night look: ' + where + ': every phone has the same shape', Object.keys(shapes).length === 1, Object.values(shapes).map((r) => r.join('/')).join(' | '));
  };
  for (const th of Object.keys(THEMES)) {
    const g = makeGame(10, { theme: th, witch: 'on', healer: 'on' });
    act(g, 'p0', 'forceSkip');
    if (g.state.phase !== 'night') { check('night look: ' + th + ' reached the night', false, g.state.phase); continue; }
    same(g, th + ' start');
    const ids = g.players.map((p) => p.id);
    const wolves = ids.filter((pid) => g.state.roles[pid] === 'wolf');
    const vill = ids.find((pid) => g.state.roles[pid] === 'villager');
    const seer = ids.find((pid) => g.state.roles[pid] === 'seer');
    const prey = ids.find((pid) => g.state.roles[pid] !== 'wolf' && pid !== vill);
    if (vill) act(g, vill, 'suspect', { target: prey });
    if (vill) act(g, vill, 'rest');
    if (seer) act(g, seer, 'see', { target: wolves[0] });
    wolves.forEach((w) => act(g, w, 'bite', { target: prey }));
    same(g, th + ' after picks');
    if (vill) {
      const tvv = JSON.stringify(mod.view(g.state, tvViewer, g.ctx()));
      check('night look: ' + th + ': the TV never sees a suspect', !/suspect/.test(tvv));
      const other = mod.view(g.state, phoneViewer(g.players.find((p) => p.id === wolves[0])), g.ctx());
      check('night look: ' + th + ': a suspect stays on its own phone', other.me.task.suspect === null);
      check('night look: ' + th + ': the suspect pick is kept', mod.view(g.state, phoneViewer(g.players.find((p) => p.id === vill)), g.ctx()).me.task.suspect === prey);
    }
    if (seer) check('night look: ' + th + ': no red or green result card', !/ww-result/.test(draw(g, seer)));
  }
  // A suspect does nothing: the night ends the same without it.
  const g = makeGame(8, { witch: 'off', healer: 'off' });
  act(g, 'p0', 'forceSkip');
  const ids = g.players.map((p) => p.id);
  const vill = ids.find((pid) => g.state.roles[pid] === 'villager');
  const other = ids.find((pid) => g.state.roles[pid] !== 'wolf' && pid !== vill);
  act(g, vill, 'suspect', { target: other });
  act(g, vill, 'rest');
  act(g, 'p0', 'forceSkip');
  check('night look: a suspect pick hurts nobody', g.state.alive[other] || g.state.pause.died.length === 1);
  // The minimum night is 20 s outside tests, longer than the narrator's opening line.
  const live = mod.setup(Object.assign({}, g.ctx(), { test: false }));
  check('night look: minimum night is 20 s', live.pauseMs.minNight === 20000);
})();

// ---------------------------------------------------------------- day: recap card and dusk sky
(function dayLook() {
  if (!ui) return;
  const g = makeGame(8, { healer: 'off', witch: 'off' });
  for (let i = 0; i < 8 && g.state.phase !== 'day'; i++) act(g, 'p0', 'forceSkip');
  const tvv = JSON.parse(JSON.stringify(mod.view(g.state, tvViewer, g.ctx())));
  const el = {};
  ui.tv(el, tvv, { prev: null, isController: true, render(e, h) { e.html = h; }, esc, avatar: PG.avatar, sfx() {}, now: Date.now });
  check('day look: recap card shows last night', /ww-recap/.test(el.html) && /ww-recap-row/.test(el.html));
  check('day look: the sky turns to dusk with the timer', /dusking/.test(el.html) && /;--dusk-dur:\d+s;--dusk-at:-[\d.]+s;/.test(el.html));
})();

// ---------------------------------------------------------------- bot games in every theme
const samples = {};
let overs = 0, games = 0;
const THEME_IDS = Object.keys(THEMES);
for (const th of THEME_IDS) {
  samples[th] = {};
  for (const n of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]) {
    for (let seed = 1; seed <= 3; seed++) {
      let rs = seed * 7919 + n * 31 + th.length;
      Math.random = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
      const g = makeGame(n, { theme: th, fool: seed === 2 ? 'on' : 'off', witch: seed === 3 ? 'on' : 'auto', elder: seed === 3 ? 'on' : 'off', cursed: seed === 2 ? 'on' : 'auto', reveal: ['role', 'team', 'none'][seed - 1], peaceful: seed === 2 });
      const st = playBots(g, { render: true, leaks: seed === 1, samples: samples[th] });
      games++;
      if (st.phase === 'over') overs++;
    }
  }
  // Phones only
  const g = makeGame(6, { theme: th }, 'phones');
  playBots(g, { render: true, samples: samples[th] });
}
check('bot games reach game over', overs === games, overs + '/' + games);
if (process.env.WW_SAMPLES) fs.writeFileSync(process.env.WW_SAMPLES, JSON.stringify(samples));
console.log('renders', renders, '· games', games, '· over', overs);
console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
process.exit(failed ? 1 : 0);
