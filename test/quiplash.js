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
  return {
    ctx: {
      settings, players: PLAYERS,
      fail(m) { throw new GameError(m); },
      win(ids) { wins.push(...(ids || [])); },
      setTimer() {}, clearTimer() {}
    },
    wins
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

const { ctx } = fakeCtx({ rounds: 2, lastLash: true, answerTime: 0, voteTime: 0, pack: ['classic'] });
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
mod.actions.next(state, actor('p0', { isController: true }), {}, ctx);
v = viewTv(state, ctx);
check('game reaches game over', v.phase === 'over', v.phase);
const p0 = v.scores.find((s) => s.id === 'p0');
check('final board gained is the Last Lash points (3 votes x 400)', p0.gained === 1200, 'gained=' + p0.gained);
check('final board still shows movement vs pre-Last-Lash', v.scores.every((s) => typeof s.move === 'number'));
check('final board move equals prevRank minus rank', v.scores.every((s) => s.move === s.prevRank - s.rank));

// ---- client render: TV + phone score screens show the movement
global.PG = {
  esc: (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  avatar: (p) => '<span class="avatar">' + (p.name || '?')[0] + '</span>',
  register: (id, handlers) => { global.__qp = handlers; }
};
require('../public/games/quiplash');
const qp = global.__qp;
check('client module registers', !!qp && typeof qp.tv === 'function' && typeof qp.phone === 'function');
function render(fn, view, apiExtra) {
  let html = '';
  const api = Object.assign({
    prev: null, isController: true, isHost: true, mode: 'tv', me: { id: 'p0' },
    sfx() {}, render(el, h) { html = h; }
  }, apiExtra || {});
  fn({}, view, api);
  return html;
}
const tvHtml = render(qp.tv, r2scores, { prev: { phase: 'reveal' } });
check('TV scores screen shows rank numbers', />1</.test(tvHtml) && />2</.test(tvHtml));
check('TV scores screen shows a movement arrow', /▲|▼|–/.test(tvHtml), tvHtml.slice(0, 200));
check('TV scores screen shows round points gained', /\+1200|\+[0-9]+/.test(tvHtml));
const phHtml = render(qp.phone, r2scores, { mode: 'phones', me: { id: 'p3' } });
check('phone scores screen shows the full board', (phHtml.match(/player-row/g) || []).length === 4);
check('phone scores screen shows movement', /▲|▼|–|no change/.test(phHtml));
check('phone scores screen shows own round gain', /this round/.test(phHtml));

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
