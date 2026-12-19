// Quiplash checks: the per-round leaderboard. Played through the real
// module with a fake ctx, no timers (the test drives phases with actions).
// Verifies the scoreboard after each round carries rank, points gained
// that round, and rank movement vs the previous round, like real Quiplash.
// Also renders the TV and phone score screens with a stubbed PG and checks
// the movement arrows actually appear. Run with: node test/quiplash.js
const mod = require('../games/quiplash');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

const PLAYERS = ['Ann', 'Ben', 'Cat', 'Dan'].map((name, i) => ({
  id: 'p' + i, name, color: '#c' + i + '0', connected: true
}));
function fakeCtx(settings) {
  const wins = [];
  const timers = {};
  return {
    ctx: {
      settings, players: PLAYERS,
      fail(m) { throw new GameError(m); },
      win(ids) { wins.push(...(ids || [])); },
      // Timers are recorded, not run, so the test can drive them by hand.
      setTimer(key, ms, fn) { timers[key] = fn; },
      clearTimer(key) { delete timers[key]; }
    },
    wins, timers
  };
}
const actor = (pid, extra) => Object.assign({ id: pid, isScreen: false, isController: pid === 'p0' }, extra || {});
function viewAs(state, pid, ctx) {
  return mod.view(state, { id: pid, name: 'X', isScreen: false, isHost: pid === 'p0', isController: pid === 'p0' }, ctx);
}
function viewTv(state, ctx) {
  return mod.view(state, { id: 'tv', isScreen: true }, ctx);
}

// Answer every matchup, then vote every matchup. voteFor picks the
// favoured author when they are in the matchup, else the first author.
function playRound(state, ctx, voteFor) {
  const v = viewTv(state, ctx);
  if (v.phase !== 'answer') throw new Error('expected answer phase, got ' + v.phase);
  PLAYERS.forEach((p) => {
    state.matchups.forEach((m, i) => {
      if (m.authors.includes(p.id) && m.answers[p.id] === undefined) {
        mod.actions.answer(state, actor(p.id), { index: i, text: p.name + ' is hilarious' }, ctx);
      }
    });
  });
  while (viewTv(state, ctx).phase === 'vote' || viewTv(state, ctx).phase === 'reveal') {
    const cur = viewTv(state, ctx);
    if (cur.phase === 'reveal') { mod.actions.next(state, actor('p0', { isController: true }), {}, ctx); continue; }
    const m = state.matchups[state.current];
    const pick = m.authors.includes(voteFor) ? voteFor : m.authors[0];
    PLAYERS.filter((p) => !m.authors.includes(p.id)).forEach((p) => {
      if (!m.votes[p.id]) mod.actions.vote(state, actor(p.id), { pick }, ctx);
    });
  }
  return viewTv(state, ctx);
}

const { ctx, timers } = fakeCtx({ rounds: 2, lastLash: true, answerTime: 0, voteTime: 0, pack: ['classic'] });

// Client module, loaded once with a stubbed PG (used by the render
// checks in the flow below and the score-screen checks at the end).
global.PG = {
  icon: require('../public/js/icons').icon,
  esc: (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  avatar: (p) => '<span class="avatar">' + (p.name || '?')[0] + '</span>',
  register: (id, handlers) => { global.__qp = handlers; }
};
require('../public/games/quiplash');
const qp = global.__qp;
function render(fn, view, apiExtra) {
  let html = '';
  const api = Object.assign({
    prev: null, isController: true, isHost: true, mode: 'tv', me: { id: 'p0' },
    sfx() {}, render(el, h) { html = h; }
  }, apiExtra || {});
  fn({}, view, api);
  return html;
}
let state = mod.setup(ctx);

// ---- round 1: favour p0, so p0 leads and someone trails
let v = playRound(state, ctx, 'p0');
check('round 1 ends on the scores phase', v.phase === 'scores', v.phase);
check('round 1 board is sorted by score', v.scores.every((s, i, a) => i === 0 || s.score <= a[i - 1].score));
check('round 1 board has ranks', v.scores.every((s) => typeof s.rank === 'number' && s.rank >= 1));
check('round 1 has no rank movement yet (no previous round)', v.scores.every((s) => s.move === null && s.prevRank === null));
check('round 1 shows points gained this round', v.scores.some((s) => s.gained > 0) && v.scores.reduce((t, s) => t + s.gained, 0) > 0);
check('round 1 gained adds up to the round total', v.scores.reduce((t, s) => t + s.gained, 0) === v.scores.reduce((t, s) => t + s.score, 0));

// ---- round 2: favour p3, so the standings must move
mod.actions.next(state, actor('p0', { isController: true }), {}, ctx);
v = playRound(state, ctx, 'p3');
const r2scores = v; // keep the round-2 scoreboard for the render checks below
check('round 2 ends on the scores phase', v.phase === 'scores', v.phase);
check('round 2 board has previous ranks', v.scores.every((s) => typeof s.prevRank === 'number'));
check('round 2 move equals prevRank minus rank', v.scores.every((s) => s.move === s.prevRank - s.rank));
check('round 2 someone moved up', v.scores.some((s) => s.move > 0), JSON.stringify(v.scores.map((s) => s.name + ':' + s.prevRank + '->' + s.rank)));
check('round 2 someone moved down', v.scores.some((s) => s.move < 0));
check('round 2 gained is only this round', v.scores.every((s) => s.gained <= 2 * 2500) && v.scores.reduce((t, s) => t + s.gained, 0) > 0);

// ---- Last Lash: everyone votes for p0, then the final board
mod.actions.next(state, actor('p0', { isController: true }), {}, ctx);
v = viewTv(state, ctx);
check('last lash starts', v.phase === 'lastAnswer', v.phase);
PLAYERS.forEach((p) => mod.actions.lastAnswer(state, actor(p.id), { text: p.name + ' last lash' }, ctx));
v = viewTv(state, ctx);
check('last lash voting starts', v.phase === 'lastVote', v.phase);
PLAYERS.filter((p) => p.id !== 'p0').forEach((p) => mod.actions.lastVote(state, actor(p.id), { pick: 'p0' }, ctx));
mod.actions.lastVote(state, actor('p0'), { pick: 'p1' }, ctx);
v = viewTv(state, ctx);
check('last lash reveal', v.phase === 'lastReveal', v.phase);
// Bottom-to-top reveal: lowest Last Lash score first, winner last.
// (p0 got 3 votes, p1 got 1, p2/p3 got none.)
check('last lash reveal starts with only the lowest answer shown', v.last.shown === 1, 'shown=' + v.last.shown);
check('last lash reveal order is lowest first, winner last',
  v.last.answers.every((a, i, arr) => i === 0 || a.pts >= arr[i - 1].pts) && v.last.answers[v.last.answers.length - 1].id === 'p0',
  JSON.stringify(v.last.answers.map((a) => a.id + ':' + a.pts)));
check('a reveal timer is pending after scoring', typeof timers.q === 'function');
// TV render: only the shown card carries author/points, the rest show "?".
const lrHtml = render(qp.tv, v, { prev: { phase: 'lastVote' } });
check('TV last reveal shows one revealed card and "?" for the rest',
  (lrHtml.match(/qp-author/g) || []).length === 1 && (lrHtml.match(/qp-lhidden/g) || []).length === 3,
  'authors=' + (lrHtml.match(/qp-author/g) || []).length + ' hidden=' + (lrHtml.match(/qp-lhidden/g) || []).length);
// Drive the reveal timers by hand: one more answer each step, then the
// hold timer finishes the game with no host skip needed.
let steps = 0, reveals = 0;
while (viewTv(state, ctx).phase === 'lastReveal' && steps < 10) {
  const before = viewTv(state, ctx).last.shown;
  timers.q(state, ctx);
  steps++;
  v = viewTv(state, ctx);
  // A fire only reveals an answer while one is still hidden; the fire
  // after the last one just schedules the final hold.
  if (v.phase === 'lastReveal' && before < v.last.answers.length) {
    reveals++;
    check('reveal step ' + reveals + ' shows one more answer', v.last.shown === before + 1, 'shown=' + v.last.shown);
  }
}
check('reveal finishes on game over without a host skip', v.phase === 'over', v.phase);
check('reveal took one step per answer plus the final hold', reveals === 3 && steps === 5, 'reveals=' + reveals + ' steps=' + steps);
v = viewTv(state, ctx);
check('game reaches game over', v.phase === 'over', v.phase);
const p0 = v.scores.find((s) => s.id === 'p0');
check('final board gained is the Last Lash points (3 votes x 400)', p0.gained === 1200, 'gained=' + p0.gained);
check('final board still shows movement vs pre-Last-Lash', v.scores.every((s) => typeof s.move === 'number'));
check('final board move equals prevRank minus rank', v.scores.every((s) => s.move === s.prevRank - s.rank));

// ---- client render: TV + phone score screens show the movement
check('client module registers', !!qp && typeof qp.tv === 'function' && typeof qp.phone === 'function');
const tvHtml = render(qp.tv, r2scores, { prev: { phase: 'reveal' } });
// Ranks are competition ranks, so a tie at the top means rank 2 may not
// exist at all: assert every rank the view carries is rendered, whatever
// the ranks are, instead of hardcoding 1 and 2.
check('TV scores screen shows rank numbers', r2scores.scores.every((s) => new RegExp('>' + s.rank + '<').test(tvHtml)), JSON.stringify(r2scores.scores.map((s) => s.rank)));
check('TV scores screen shows a movement arrow', /▲|▼|–/.test(tvHtml), tvHtml.slice(0, 200));
check('TV scores screen shows round points gained', /\+1200|\+[0-9]+/.test(tvHtml));
const phHtml = render(qp.phone, r2scores, { mode: 'phones', me: { id: 'p3' } });
check('phone scores screen shows the full board', (phHtml.match(/player-row/g) || []).length === 4);
check('phone scores screen shows movement', /▲|▼|–|no change/.test(phHtml));
check('phone scores screen shows own round gain', /this round/.test(phHtml));

// ---- whole games with the module's bots: 3, 8 and 12 players, rendering the TV
// and every phone each step (catches runtime errors), every timer fired by hand.
function botGame(n, settings, label) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'Bot ' + i, color: '#c33', connected: true }));
  const timers = {};
  const c = { settings: Object.assign({ rounds: 2, lastLash: true, answerTime: 90, voteTime: 20, pack: ['classic'] }, settings || {}), players,
    fail(m) { throw new GameError(m); }, win() {}, setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } };
  const st = mod.setup(c);
  let prev = null, errors = 0, renders = 0, steps = 0;
  const sounds = [];
  const draw = () => {
    const tvv = JSON.parse(JSON.stringify(mod.view(st, { id: 'tv', isScreen: true }, c)));
    try { render(qp.tv, tvv, { prev, sfx: (x) => sounds.push(x) }); renders++; } catch (e) { errors++; console.log(e.stack); }
    prev = tvv;
    players.forEach((p) => {
      const pv = JSON.parse(JSON.stringify(mod.view(st, { id: p.id, isScreen: false, isHost: p.id === 'b0', isController: p.id === 'b0' }, c)));
      try { render(qp.phone, pv, { me: { id: p.id }, isHost: p.id === 'b0', isController: p.id === 'b0', mode: n > 8 ? 'phones' : 'tv' }); renders++; } catch (e) { errors++; console.log(e.stack); }
    });
  };
  draw();
  while (st.phase !== 'over' && steps++ < 3000) {
    let acted = false;
    for (const p of players) {
      const m = mod.bot(st, p.id);
      if (!m) continue;
      try { mod.actions[m.type](st, { id: p.id, isScreen: false, isController: p.id === 'b0' }, m, c); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
    }
    if (!acted) { const k = Object.keys(timers)[0]; if (!k) break; const fn = timers[k]; delete timers[k]; fn(st, c); }
    draw();
  }
  check(label + ': reaches game over with bots', st.phase === 'over', 'phase=' + st.phase + ' steps=' + steps);
  check(label + ': TV and phones render every step with no errors', errors === 0 && renders > 20, 'renders=' + renders + ' errors=' + errors);
  check(label + ': no whoosh (Kris does not like it)', !sounds.includes('whoosh'), sounds.join(','));
  check(label + ': answers swoosh in, votes and reveals make a sound', sounds.includes('transition') && sounds.includes('vote') && sounds.includes('reveal'));
  return { st, c, players };
}
botGame(3, {}, '3 players');
botGame(8, { rounds: 3 }, '8 players, 3 rounds');
const g12 = botGame(12, {}, '12 players (phones only)');
const lastHtml = render(qp.phone, JSON.parse(JSON.stringify(Object.assign(mod.view(g12.st, { id: 'b1', isScreen: false }, g12.c), { phase: 'lastVote' }))), { me: { id: 'b1' }, mode: 'tv' });
check('Last Lash phone vote with 11 answers uses the compact numbered list', /qp-lvs many lots/.test(lastHtml) && (lastHtml.match(/qp-lnum/g) || []).length === 11);

// A player who left with the top score can not win.
(function () {
  const players = PLAYERS.map((p) => Object.assign({}, p));
  const c = { settings: { rounds: 1, lastLash: false, answerTime: 0, voteTime: 0, pack: ['classic'] }, players, fail(m) { throw new GameError(m); }, win() {}, setTimer() {}, clearTimer() {} };
  const st = mod.setup(c);
  st.scores.p3 = 99999; st.scores.p0 = 100000 - 99999;
  mod.playerLeft(st, 'p3', c);
  c.players = players.filter((p) => p.id !== 'p3');
  let guard = 0;
  while (st.phase !== 'over' && guard++ < 50) mod.actions.next(st, { id: 'p0', isController: true }, {}, c);
  const v = mod.view(st, { id: 'tv', isScreen: true }, c);
  check('a player who left can not win', v.phase === 'over' && !(v.winners || []).includes('p3') && (v.winners || []).length > 0, JSON.stringify(v.winners));
})();

// Skipping the writing asks first (on the TV and the host phone).
(function () {
  const c = { settings: { rounds: 1, answerTime: 0, voteTime: 0, pack: ['classic'] }, players: PLAYERS, fail(m) { throw new GameError(m); }, win() {}, setTimer() {}, clearTimer() {} };
  const st = mod.setup(c);
  const tvH = render(qp.tv, mod.view(st, { id: 'tv', isScreen: true }, c), {});
  const phH = render(qp.phone, mod.view(st, { id: 'p0', isScreen: false, isHost: true, isController: true }, c), { me: { id: 'p0' }, isHost: true });
  check('skip during writing asks to confirm (TV and host phone)', /data-act="next" data-confirm=/.test(tvH) && /data-act="next" data-confirm=/.test(phH));
})();

// Looks: the host's Look setting. Every look plays a whole bot game with the TV and every
// phone rendered each step, and the client's themeOf names the look (the shell puts it on
// body[data-gtheme] for quiplash.css). Unknown or missing looks fall back to the default.
(function () {
  const look = mod.settings.find((x) => x.key === 'look');
  const ids = look ? look.options.map((o) => o.value) : [];
  check('Look setting: Comedy Club Brick (default), Comedy Club Velvet, Cartoon Stage, Comic Book, Late Night TV, Sticker Bomb',
    !!look && look.type === 'select' && look.default === 'club2' && ids.join(',') === 'club2,club,cartoon,comic,late,sticker', JSON.stringify(look));
  check('Comedy Club labels name the two versions', look.options[0].label === 'Comedy Club: Brick' && look.options[1].label === 'Comedy Club: Velvet');
  check('hub tile color is the club red', mod.meta.color === '#9e2a2b', mod.meta.color);
  check('logo options: art follows the look, the hub (no settings) shows the Brick logo', typeof qp.art === 'function' && qp.art(null) === qp.art({ look: 'club2' }) && /<svg/.test(qp.art(null)) &&
    ['club', 'cartoon', 'sticker'].every((k) => qp.art({ look: k }) !== qp.art(null) && /<svg/.test(qp.art({ look: k }))) &&
    qp.art({ look: 'dive' }) === qp.art(null) && qp.art({ look: 'comic' }) === qp.art({ look: 'cartoon' }) && qp.art({ look: 'late' }) === qp.art({ look: 'cartoon' }));
  check('LOGOS has both Comedy Club versions', !!qp.logos && typeof qp.logos.club === 'function' && typeof qp.logos.club2 === 'function' && qp.logos.club() !== qp.logos.club2());
  check('themeOf falls back to the default look', typeof qp.themeOf === 'function' && qp.themeOf({}) === 'club2' && qp.themeOf({ look: 'nope' }) === 'club2' && qp.themeOf({ look: 'dive' }) === 'club2' && qp.themeOf(null) === 'club2');
  ids.forEach((id) => {
    check('look ' + id + ': themeOf returns it', qp.themeOf({ look: id }) === id);
    const g = botGame(5, { look: id }, 'look ' + id);
    // The finished game's screens, rendered once more, with nothing broken in the text.
    const tvH = render(qp.tv, JSON.parse(JSON.stringify(mod.view(g.st, { id: 'tv', isScreen: true }, g.c))), {});
    const phH = render(qp.phone, JSON.parse(JSON.stringify(mod.view(g.st, { id: 'b1', isScreen: false }, g.c))), { me: { id: 'b1' }, isHost: false });
    check('look ' + id + ': game over TV and phone render cleanly', tvH.length > 100 && phH.length > 50 && !/undefined|NaN/.test(tvH + phH));
  });
})();

// Comedy Club stage: the reveal tells the TV which side won (the spotlight swings there),
// and the club looks swap the vote blip for a finger snap.
(function () {
  const f = fakeCtx({ rounds: 1, lastLash: false, answerTime: 0, voteTime: 0, pack: ['classic'] });
  const st = mod.setup(f.ctx);
  PLAYERS.forEach((p) => st.matchups.forEach((m, i) => { if (m.authors.includes(p.id) && m.answers[p.id] === undefined) mod.actions.answer(st, actor(p.id), { index: i, text: p.name + ' wins' }, f.ctx); }));
  const m = st.matchups[st.current];
  const voters = PLAYERS.filter((p) => !m.authors.includes(p.id));
  const v0 = JSON.parse(JSON.stringify(viewTv(st, f.ctx)));
  mod.actions.vote(st, actor(voters[0].id), { pick: m.authors[0] }, f.ctx);
  const v1 = JSON.parse(JSON.stringify(viewTv(st, f.ctx)));
  const heard = [];
  global.document = { body: { dataset: { gtheme: 'club2' } } };
  render(qp.tv, v0, { prev: Object.assign({}, v0, { phase: 'answer' }), sfx: (x) => heard.push(x) });
  render(qp.tv, v1, { prev: v0, sfx: (x) => heard.push(x) });
  delete global.document;
  check('club look: a vote snaps instead of the blip', heard.includes('snap') && !heard.includes('vote'), heard.join(','));
  voters.slice(1).forEach((p) => mod.actions.vote(st, actor(p.id), { pick: m.authors[0] }, f.ctx));
  const rv = JSON.parse(JSON.stringify(viewTv(st, f.ctx)));
  const html = render(qp.tv, rv, {});
  check('reveal marks the winning side for the spotlight', rv.phase === 'reveal' && /class="qp-tv phase-reveal" data-win="(a|b)"/.test(html) && /qp-stage/.test(html), rv.phase);
})();

// Jinx: both authors wrote the same answer, so there is nothing to vote on.
// The matchup skips the vote and goes straight to the reveal, tagged jinx.
(function () {
  const f = fakeCtx({ rounds: 1, lastLash: false, answerTime: 0, voteTime: 0, pack: ['classic'] });
  const st = mod.setup(f.ctx);
  const first = st.matchups[0];
  PLAYERS.forEach((p) => st.matchups.forEach((m, i) => {
    if (m.authors.includes(p.id) && m.answers[p.id] === undefined) {
      mod.actions.answer(st, actor(p.id), { index: i, text: m === first ? (p.id === first.authors[0] ? 'A wet sock' : '  a WET sock ') : p.name + ' says ' + i }, f.ctx);
    }
  }));
  const jv = viewTv(st, f.ctx);
  check('jinx skips the vote and goes straight to the reveal', st.current === 0 && jv.phase === 'reveal', jv.phase);
  check('jinx reveal is tagged jinx with no votes', jv.matchup && jv.matchup.result && jv.matchup.result.tag === 'jinx' && !jv.matchup.result.total, JSON.stringify(jv.matchup && jv.matchup.result));
  check('jinx reveal has an auto-advance timer', Object.keys(f.timers).length > 0, Object.keys(f.timers).join(','));
  mod.actions.next(st, actor('p0', { isController: true }), {}, f.ctx);
  check('after the jinx the next matchup is voted as normal', viewTv(st, f.ctx).phase === 'vote', viewTv(st, f.ctx).phase);
  const heard = [];
  const realST = global.setTimeout; global.setTimeout = (fn) => { fn(); return 0; };
  global.document = { body: { dataset: { gtheme: 'club2' } } };
  render(qp.tv, JSON.parse(JSON.stringify(jv)), { prev: Object.assign({}, jv, { phase: 'answer' }), sfx: (x) => heard.push(x) });
  delete global.document; global.setTimeout = realST;
  check('jinx reveal plays the groan', heard.includes('groan'), heard.join(','));
})();

// Crowd reaction scales with the vote split: a clear win gets a laugh, a tie gets an "aww" (groan).
(function () {
  function reactTo(split) {
    const f = fakeCtx({ rounds: 1, lastLash: false, answerTime: 0, voteTime: 0, pack: ['classic'] });
    const st = mod.setup(f.ctx);
    PLAYERS.forEach((p) => st.matchups.forEach((m, i) => { if (m.authors.includes(p.id) && m.answers[p.id] === undefined) mod.actions.answer(st, actor(p.id), { index: i, text: p.name + ' line ' + i }, f.ctx); }));
    const m = st.matchups[st.current];
    const voters = PLAYERS.filter((p) => !m.authors.includes(p.id));
    const prev = JSON.parse(JSON.stringify(viewTv(st, f.ctx)));
    voters.forEach((p, i) => mod.actions.vote(st, actor(p.id), { pick: split === 'tie' && i === 1 ? m.authors[1] : m.authors[0] }, f.ctx));
    const rv = JSON.parse(JSON.stringify(viewTv(st, f.ctx)));
    const heard = [];
    const realST = global.setTimeout; global.setTimeout = (fn) => { fn(); return 0; };
    global.document = { body: { dataset: { gtheme: 'club2' } } };
    render(qp.tv, rv, { prev, sfx: (x) => heard.push(x) });
    delete global.document; global.setTimeout = realST;
    return heard;
  }
  const big = reactTo('all'), tie = reactTo('tie');
  check('a clean sweep gets a big reaction', big.includes('laugh') || big.includes('cheer'), big.join(','));
  check('a tied vote gets the groan, not a laugh', tie.includes('groan') && !tie.includes('laugh'), tie.join(','));
})();

// Last Lash: each card keeps its vote number in the reveal, even though the reveal reorders them.
(function () {
  const f = fakeCtx({ rounds: 1, lastLash: true, answerTime: 0, voteTime: 0, pack: ['classic'] });
  const st = mod.setup(f.ctx);
  let g = 0;
  while (viewTv(st, f.ctx).phase !== 'lastAnswer' && g++ < 60) {
    const cur = viewTv(st, f.ctx);
    if (cur.phase === 'answer') PLAYERS.forEach((p) => st.matchups.forEach((m, i) => { if (m.authors.includes(p.id) && m.answers[p.id] === undefined) mod.actions.answer(st, actor(p.id), { index: i, text: p.name + ' ' + i }, f.ctx); }));
    else if (cur.phase === 'vote') { const m = st.matchups[st.current]; PLAYERS.filter((p) => !m.authors.includes(p.id)).forEach((p) => { if (!m.votes[p.id]) mod.actions.vote(st, actor(p.id), { pick: m.authors[0] }, f.ctx); }); }
    else mod.actions.next(st, actor('p0', { isController: true }), {}, f.ctx);
  }
  PLAYERS.forEach((p) => mod.actions.lastAnswer(st, actor(p.id), { text: p.name + ' closer' }, f.ctx));
  const vv = JSON.parse(JSON.stringify(viewTv(st, f.ctx)));
  const numAt = {}; vv.last.answers.forEach((a) => { numAt[a.id] = a.n; });
  // Votes that make the reveal order (lowest first) differ from the vote order: p0 wins, p1 second.
  ['p1', 'p2', 'p3'].forEach((pid) => mod.actions.lastVote(st, actor(pid), { pick: 'p0' }, f.ctx));
  mod.actions.lastVote(st, actor('p0'), { pick: 'p1' }, f.ctx);
  const rv = viewTv(st, f.ctx);
  check('last lash vote cards are numbered 1 to 4', vv.phase === 'lastVote' && vv.last.answers.map((a) => a.n).join() === '1,2,3,4', JSON.stringify(vv.last.answers.map((a) => a.id + ':' + a.n)));
  check('last lash reveal keeps each card\'s vote number', rv.phase === 'lastReveal' && rv.last.answers.every((a) => a.n === numAt[a.id]), JSON.stringify(rv.last.answers.map((a) => a.id + ':' + a.n + ' was ' + numAt[a.id])));
  check('last lash reveal order differs from the vote order here', rv.last.answers.map((a) => a.n).join() !== '1,2,3,4', JSON.stringify(rv.last.answers.map((a) => a.n)));
  const h = render(qp.tv, JSON.parse(JSON.stringify(rv)), { prev: { phase: 'lastVote' } });
  check('TV last reveal renders cleanly with kept numbers', h.length > 100 && !/undefined|NaN/.test(h));
})();

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
