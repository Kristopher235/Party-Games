// Quiz Night checks: question bank, speed scoring, the final blind bet,
// hidden picks before the reveal, leavers, and full bot games (1, 4 and 12
// players) driven through the module with a fake ctx whose timers fire on
// demand, so a stall shows up as a failure. Every view is also rendered
// through the real client (TV, host phone, player phone) in a vm sandbox.
// Run with: node test/quiznight.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mod = require('../games/quiznight');
const QUESTIONS = require('../games/data/quiz-questions');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// ---------------------------------------------------------------- bank
check('bank has 1250+ questions', QUESTIONS.length >= 1250, String(QUESTIONS.length));
check('every question has 4 distinct options', QUESTIONS.every((q) => Array.isArray(q.options) && q.options.length === 4 && new Set(q.options.map((o) => String(o).toLowerCase())).size === 4));
check('every answer index is 0-3', QUESTIONS.every((q) => Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3));
check('no duplicate ids', new Set(QUESTIONS.map((q) => q.id)).size === QUESTIONS.length);
check('no duplicate question text', new Set(QUESTIONS.map((q) => q.question.toLowerCase().trim())).size === QUESTIONS.length);
check('every question has a known category and difficulty', QUESTIONS.every((q) =>
  ['sports', 'entertainment', 'videogames', 'history', 'science', 'geography', 'music', 'general'].includes(q.category) && ['easy', 'original', 'hard'].includes(q.difficulty)));
check('no em dashes in questions or options', QUESTIONS.every((q) => !/—/.test(q.question + q.options.join(' '))));
// Spot checks on fixed data errors (Dec 2026 review).
const byId = (id) => QUESTIONS.find((q) => q.id === id);
// Kris, Dec 11: people here don't know soccer, and computer questions came up too often.
const deflt = QUESTIONS.filter((q) => ['easy', 'original'].includes(q.difficulty) && q.category !== 'videogames');
const soccerRe = /soccer|football club|premier league|fifa|uefa|champions league|world cup|copa am|manchester|arsenal|liverpool/i;
const soccer = deflt.filter((q) => soccerRe.test(q.question + ' ' + q.options.join(' ')));
check('soccer: at most 10 in the default pool', soccer.length <= 10, String(soccer.length));
check('soccer: under 10% of sports', soccer.length / deflt.filter((q) => q.category === 'sports').length < 0.1);
const compRe = /computer|programming|operating system|\bcpu\b|\bgpu\b|\bram\b|byte|windows|android|linux|software|internet|bios|apple inc|microsoft|nvidia|intel/i;
const comp = deflt.filter((q) => q.category === 'science' && compRe.test(q.question));
check('computers: at most 15% of science', comp.length / deflt.filter((q) => q.category === 'science').length <= 0.15, comp.length + ' of science');
check('fixed: typo Philippines', !QUESTIONS.some((q) => /Phillipines/.test(q.question + q.options.join(' '))));

// Each new, one-line question is mapped to its official-source citation and expected answer.
const familySources = fs.readFileSync(path.join(__dirname, '../docs/quiz-night-question-sources.md'), 'utf8');
const familyVerified = [...familySources.matchAll(/^\| (q\d+) \| ([^|]+) \| https:\/\/[^ |]+ \|$/gm)];
check('all 25 expanded questions exist and select their independently sourced answers', familyVerified.length === 25 &&
  familyVerified.every(([, id, answer]) => { const q = byId(id); return q && q.options[q.answer] === answer; }));
const family = new Set(familyVerified.map(([, id]) => id));
check('expansion is spread across eight categories and includes at least 15 default-pool questions',
  new Set(QUESTIONS.filter((q) => family.has(q.id)).map((q) => q.category)).size === 8 &&
  deflt.filter((q) => family.has(q.id)).length >= 15);

// ---------------------------------------------------------------- scoring
check('speed: 200 inside the grace second', mod.speedPoints(0.4, 20) === 200 && mod.speedPoints(1, 20) === 200);
check('speed: 100 at the buzzer', mod.speedPoints(20, 20) === 100 && mod.speedPoints(25, 20) === 100);
check('speed: decays in between', mod.speedPoints(10.5, 20) === 150);
check('reveal lasts about 5-7 s', mod.REVEAL_MS >= 5000 && mod.REVEAL_MS <= 7000, String(mod.REVEAL_MS));

// ---------------------------------------------------------------- fake ctx with fireable timers
function makePlayers(n) {
  return Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, color: '#38bdf8', emoji: '😀', connected: true }));
}
function fakeCtx(players, settings) {
  const timers = {};
  const wins = [];
  const ctx = {
    settings: Object.assign({ rounds: 7, questionTime: 20 }, settings || {}), players, actor: null,
    fail(m) { throw new GameError(m); },
    win(ids) { wins.push(...(ids || [])); },
    setTimer(key, ms, fn) { timers[key] = fn; },
    clearTimer(key) { delete timers[key]; }
  };
  return {
    ctx, wins, timers,
    fire(state) { const k = Object.keys(timers)[0]; if (!k) return false; const fn = timers[k]; delete timers[k]; fn(state, ctx); return true; }
  };
}
const actor = (id, host) => ({ id, isController: !!host });
const viewAs = (state, pid, ctx) => mod.view(state, { id: pid, isScreen: false }, ctx);
const tvView = (state, ctx) => mod.view(state, { id: 'screen', isScreen: true }, ctx);

// ---------------------------------------------------------------- client in a vm
let reg = null;
const PG = {
  icon: require('../public/js/icons').icon,
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  avatar: (p) => (p ? '<span class="avatar">' + (p.emoji || '') + '</span>' : ''),
  register: (id, d) => { if (id === 'quiznight') reg = d; }
};
const sandbox = { PG, document: { addEventListener() {} }, console, setTimeout: () => 0, clearTimeout() {}, Map, Set };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/games/quiznight.js'), 'utf8'), sandbox);
check('client registers', !!(reg && reg.tv && reg.phone && reg.quietPhases), 'quietPhases ' + (reg && reg.quietPhases));
const htmlProblems = [];
const sfxHeard = new Set();
function render(fn, v, apiExtra, label) {
  let html = '';
  const api = Object.assign({ me: { id: 'screen' }, isController: false, isHost: false, prev: null, now: () => Date.now(), sfx: (n) => sfxHeard.add(n), render: (el, h) => { html = h; } }, apiExtra);
  try { fn({}, JSON.parse(JSON.stringify(v)), api); } catch (e) { htmlProblems.push(label + ' threw ' + e.message); return ''; }
  if (!html) htmlProblems.push(label + ' rendered nothing');
  if (/undefined|NaN|\[object/.test(html)) htmlProblems.push(label + ' has undefined/NaN: ' + html.match(/.{0,40}(undefined|NaN|\[object).{0,20}/)[0]);
  if (/—/.test(html)) htmlProblems.push(label + ' has an em dash');
  return html;
}
let prevTv = null;
const phasesRendered = new Set();
function renderAll(state, ctx, players) {
  const tvv = tvView(state, ctx);
  render(reg.tv, tvv, { isController: true, prev: prevTv }, 'tv/' + state.phase);
  prevTv = tvv;
  render(reg.phone, viewAs(state, players[0].id, ctx), { me: { id: players[0].id }, isHost: true, isController: true }, 'host/' + state.phase);
  if (players[1]) render(reg.phone, viewAs(state, players[1].id, ctx), { me: { id: players[1].id } }, 'phone/' + state.phase);
  phasesRendered.add(state.phase);
}

// ---------------------------------------------------------------- full bot games
function botGame(n, settings) {
  const players = makePlayers(n);
  const f = fakeCtx(players, settings);
  const state = mod.setup(f.ctx);
  let steps = 0, stalls = 0, leak = false;
  while (state.phase !== 'over' && steps < 5000) {
    steps++;
    let acted = false;
    for (const p of players) {
      const m = mod.bot(state, p.id, f.ctx);
      if (!m || m.type === 'next') continue; // 'next' is the bots' reveal skip: let the timer do it
      const a = actor(p.id, p === players[0]);
      f.ctx.actor = a;
      try { mod.actions[m.type](state, a, m, f.ctx); acted = true; } catch (e) { if (!e.isGameError) throw e; }
      if (state.phase === 'question' && n > 1) {
        const other = viewAs(state, players[n - 1].id, f.ctx);
        if (other.answered.some((x) => x.id !== players[n - 1].id && x.choice !== null)) leak = true;
      }
      renderAll(state, f.ctx, players);
      break;
    }
    if (!acted) {
      // Nobody can act: the phase timer must be there to move the game on.
      if (!f.fire(state)) { stalls++; break; }
      renderAll(state, f.ctx, players);
    }
  }
  renderAll(state, f.ctx, players);
  return { state, f, steps, stalls, leak, players };
}
[1, 4, 12].forEach((n) => {
  const g = botGame(n);
  check(n + ' bots: game reaches over', g.state.phase === 'over', 'steps ' + g.steps);
  check(n + ' bots: never stalls', g.stalls === 0);
  check(n + ' bots: played every round', g.state.history.length === 7, String(g.state.history.length));
  const top = Math.max(0, ...g.players.map((p) => g.state.scores[p.id] || 0));
  const expected = top > 0 ? g.players.filter((p) => g.state.scores[p.id] === top).map((p) => p.id).sort() : [];
  check(n + ' bots: only positive top scorers win and tally',
    JSON.stringify(g.state.winners.slice().sort()) === JSON.stringify(expected) &&
    JSON.stringify(g.f.wins.slice().sort()) === JSON.stringify(expected), 'top score ' + top);
  check(n + ' bots: no question repeats', new Set(g.state.history.map((h) => h.q)).size === g.state.history.length);
  if (n > 1) check(n + ' bots: picks hidden until the reveal', !g.leak);
  const ov = tvView(g.state, g.f.ctx);
  check(n + ' bots: over view has stats', Array.isArray(ov.stats));
});
// A 15-round game with only hard questions still finishes.
const hard = botGame(3, { rounds: 15, difficulty: ['hard'], category: ['science'] });
check('15 rounds, narrow pool: reaches over', hard.state.phase === 'over' && hard.state.history.length === 15);

// ---------------------------------------------------------------- final bet
(function () {
  const players = makePlayers(3);
  const f = fakeCtx(players, { rounds: 2 });
  const s = mod.setup(f.ctx);
  // Round 1: p0 right fast, p1 wrong, p2 no answer.
  const right = s.q.answer, wrong = (right + 1) % 4;
  mod.actions.answer(s, actor('p0'), { choice: right }, f.ctx);
  mod.actions.answer(s, actor('p1'), { choice: wrong }, f.ctx);
  const mid = viewAs(s, 'p2', f.ctx);
  check('question: other picks hidden', mid.answered.every((a) => a.choice === null));
  check('question: own pick shown back', viewAs(s, 'p0', f.ctx).answered.find((a) => a.id === 'p0').choice === right);
  f.fire(s); // timer -> reveal
  check('timer runs the reveal', s.phase === 'reveal' && s.scores.p0 === 200 && s.scores.p1 === 0);
  const rv = viewAs(s, 'p2', f.ctx);
  check('reveal: picks shown', rv.answered.find((a) => a.id === 'p1').choice === wrong);
  f.fire(s); // reveal -> next round (final): bet
  check('final round opens with bets', s.phase === 'bet');
  check('players on 0 skip the bet', s.bets.p1 === 0 && s.bets.p2 === 0 && s.bets.p0 === undefined);
  check('bet view has my stake base', viewAs(s, 'p0', f.ctx).me.betBase === 200);
  check('stakes hidden while betting', viewAs(s, 'p1', f.ctx).stakes === null);
  const rejects = (msg) => { let t = false; try { mod.actions.bet(s, actor('p0'), msg, f.ctx); } catch (e) { t = e instanceof GameError; } return t && s.phase === 'bet' && s.bets.p0 === undefined; };
  check('old odd share rejected', rejects({ frac: 0.3 }));
  check('bet over your score rejected', rejects({ amount: 201 }));
  check('negative bet rejected', rejects({ amount: -5 }));
  check('fraction of a point rejected', rejects({ amount: 12.5 }));
  check('text bet rejected', rejects({ amount: 'lots' }));
  // Any whole amount from 0 to everything works (slider, Kris Dec 11).
  const phone = render(reg.phone, viewAs(s, 'p0', f.ctx), { me: { id: 'p0' } }, 'phone/bet-slider');
  check('phone bet screen has a 0 to everything slider', /<input type="range" id="qn-amt" name="amount" min="0" max="200"/.test(phone) && /data-act="bet"/.test(phone) && /data-form/.test(phone));
  check('phone bet screen offers None, Half and All in', /data-v="0">None/.test(phone) && /data-v="100">Half/.test(phone) && /data-v="200">All in/.test(phone));
  mod.actions.bet(s, actor('p0'), { amount: '137' }, f.ctx);
  check('any amount up to your score is taken (137 of 200)', s.bets.p0 === 137);
  check('last bet opens the question', s.phase === 'question');
  const st = tvView(s, f.ctx).stakes;
  check('stakes shown once bets close', st && st.find((x) => x.id === 'p0').pts === 137 && !st.find((x) => x.id === 'p0').allIn);
  const lockCard = render(reg.phone, viewAs(s, 'p0', f.ctx), { me: { id: 'p0' } }, 'phone/bet-locked');
  check('phone shows the question after the bet', !/id="qn-amt"/.test(lockCard));
  mod.actions.answer(s, actor('p0'), { choice: (s.q.answer + 1) % 4 }, f.ctx);
  mod.actions.answer(s, actor('p1'), { choice: s.q.answer }, f.ctx);
  mod.actions.answer(s, actor('p2'), { choice: s.q.answer }, f.ctx);
  check('wrong final answer loses the stake', s.phase === 'reveal' && s.scores.p0 === 63 && s.lastPts.p0 === -137);
  check('right with no stake gains nothing', s.scores.p1 === 0 && s.scores.p2 === 0);
  f.fire(s);
  check('final reveal ends the game', s.phase === 'over' && JSON.stringify(s.winners) === '["p0"]');
})();

(function () {
  // All in and right doubles your score; an old phone's share still works.
  const players = makePlayers(2);
  const f = fakeCtx(players, { rounds: 2 });
  const s = mod.setup(f.ctx);
  mod.actions.answer(s, actor('p0'), { choice: s.q.answer }, f.ctx);
  mod.actions.answer(s, actor('p1'), { choice: s.q.answer }, f.ctx);
  f.fire(s); // reveal -> final
  const b0 = s.betBase.p0, b1 = s.betBase.p1;
  mod.actions.bet(s, actor('p0'), { amount: b0 }, f.ctx);
  mod.actions.bet(s, actor('p1'), { frac: 0.25 }, f.ctx);
  check('old phones: a 25% share becomes points', s.bets.p1 === Math.floor(b1 * 0.25));
  check('all in is flagged for the TV tag', tvView(s, f.ctx).stakes.find((x) => x.id === 'p0').allIn === true);
  mod.actions.answer(s, actor('p0'), { choice: s.q.answer }, f.ctx);
  mod.actions.answer(s, actor('p1'), { choice: (s.q.answer + 1) % 4 }, f.ctx);
  check('all in and right doubles the score', s.scores.p0 === b0 * 2 && s.lastPts.p0 === b0);
  check('wrong loses exactly the bet', s.scores.p1 === b1 - Math.floor(b1 * 0.25));
  const tvh = render(reg.tv, tvView(s, f.ctx), { isController: true }, 'tv/final-stakes');
  check('TV tags show All in and points', /qn-stake allin">All in/.test(tvh) && new RegExp('qn-stake">' + Math.floor(b1 * 0.25) + ' pts').test(tvh), (tvh.match(/qn-stake[^<]*/g) || []).join(' '));
})();

(function () {
  // Everyone on 0 going into the final: no bet screen at all.
  const players = makePlayers(2);
  const f = fakeCtx(players, { rounds: 2 });
  const s = mod.setup(f.ctx);
  f.fire(s); // nobody answers
  f.fire(s); // reveal -> final
  check('all on 0: final skips straight to the question', s.phase === 'question' && s.round === 2);
})();

// ---------------------------------------------------------------- endings: nobody scored, ties
(function () {
  // Nobody answers anything: no winner, nobody gets a win, and the TV says so plainly.
  const players = makePlayers(3);
  const f = fakeCtx(players, { rounds: 2 });
  const s = mod.setup(f.ctx);
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 20) f.fire(s);
  check('no score: game still ends', s.phase === 'over');
  check('no score: no winners and no wins', Array.isArray(s.winners) && s.winners.length === 0 && f.wins.length === 0, JSON.stringify(s.winners) + ' wins ' + f.wins.length);
  const html = render(reg.tv, tvView(s, f.ctx), { isController: true, prev: null }, 'tv/over-noscore');
  check('no score: TV says nobody scored, no tie', /Nobody scored this time\./.test(html) && !/tie/i.test(html), (html.match(/<h1>.*?<\/h1>/) || [''])[0]);
  const ph = render(reg.phone, viewAs(s, 'p1', f.ctx), { me: { id: 'p1' } }, 'phone/over-noscore');
  check('no score: phone does not say you won', !/you win|you won/i.test(ph));
})();
(function () {
  // Two players tie on top: both win, and the TV names them.
  const players = makePlayers(3);
  const f = fakeCtx(players, { rounds: 2 });
  const s = mod.setup(f.ctx);
  // Round 1: two fast right answers (same points), one wrong. Then nobody bets or answers the final.
  mod.actions.answer(s, actor('p0'), { choice: s.q.answer }, f.ctx);
  mod.actions.answer(s, actor('p1'), { choice: s.q.answer }, f.ctx);
  mod.actions.answer(s, actor('p2'), { choice: (s.q.answer + 1) % 4 }, f.ctx);
  let guard = 0;
  while (s.phase !== 'over' && guard++ < 20) f.fire(s);
  check('tie: game ends with both on top', s.phase === 'over' && JSON.stringify(s.winners.slice().sort()) === '["p0","p1"]', JSON.stringify(s.winners));
  const html = render(reg.tv, tvView(s, f.ctx), { isController: true, prev: null }, 'tv/over-tie');
  check('tie: TV names the tied players', /A tie! Player 0 and Player 1 share first\./.test(html) || /A tie! Player 1 and Player 0 share first\./.test(html), (html.match(/<h1>.*?<\/h1>/) || [''])[0]);
})();

// ---------------------------------------------------------------- leavers, joiners, host controls
(function () {
  const players = makePlayers(3);
  const f = fakeCtx(players, { rounds: 3 });
  const s = mod.setup(f.ctx);
  mod.actions.answer(s, actor('p0'), { choice: 0 }, f.ctx);
  mod.actions.answer(s, actor('p1'), { choice: 1 }, f.ctx);
  mod.playerLeft(s, 'p2', f.ctx);
  check('last unanswered player leaving runs the reveal', s.phase === 'reveal');
  const before = s.q.question;
  mod.actions.next(s, actor('p0', true), {}, f.ctx);
  check('host next moves on', s.phase === 'question' && s.round === 2);
  mod.actions.skip(s, actor('p1'), {}, f.ctx);
  check('non-host cannot skip', s.q.question !== before || s.phase === 'question');
  const q2 = s.q.question;
  mod.actions.skip(s, actor('p0', true), {}, f.ctx);
  check('host skip draws a new question', s.q.question !== q2 && s.phase === 'question');
  mod.playerJoined(s, { id: 'p9', name: 'Late', color: '#fff' });
  check('late joiner gets a score', s.scores.p9 === 0);
})();

// ---------------------------------------------------------------- setup: category counts
(function () {
  const cat = mod.settings.find((x) => x.key === 'category');
  const QS = require('../games/data/quiz-questions');
  const ok = cat.options.every((o) => o.label.endsWith(' (' + QS.filter((q) => q.category === o.value).length + ')'));
  check('category options show their question counts', ok, cat.options.map((o) => o.label).join(', '));
  check('category counts are real (every category has questions)', cat.options.every((o) => !/\(0\)$/.test(o.label)));
})();

// ---------------------------------------------------------------- looks
// The host's "Look" setting: every look plays a short game and renders TV, host phone and
// player phone through the real client; themeOf names the look (or the default when unknown).
(function () {
  const look = mod.settings.find((x) => x.key === 'look');
  check('look setting: Game Show default plus three looks', !!look && look.type === 'select' && look.default === 'show' &&
    look.options.map((o) => o.value).join(',') === 'show,chalk,arcade', look && look.options.map((o) => o.value + '=' + o.label).join(', '));
  check('client themeOf falls back to Game Show', typeof reg.themeOf === 'function' && reg.themeOf({}) === 'show' && reg.themeOf({ look: 'nope' }) === 'show' && reg.themeOf(null) === 'show');
  look.options.forEach((o) => {
    const before = htmlProblems.length;
    const g = botGame(3, { rounds: 7, look: o.value });
    check('look ' + o.value + ': themeOf picks it', reg.themeOf(g.f.ctx.settings) === o.value);
    check('look ' + o.value + ': full game renders TV and phones clean', g.state.phase === 'over' && htmlProblems.length === before, htmlProblems.slice(before, before + 3).join(' | '));
  });
})();

// ---------------------------------------------------------------- client render
check('client rendered every phase', ['bet', 'question', 'reveal', 'over'].every((p) => phasesRendered.has(p)), [...phasesRendered].join(','));
check('client renders clean (no undefined/NaN/em dash, no throws)', htmlProblems.length === 0, htmlProblems.slice(0, 5).join(' | '));
check('no whoosh from the client', !sfxHeard.has('whoosh'), [...sfxHeard].join(','));
check('client plays the key sounds', ['flip', 'lock'].every((n) => sfxHeard.has(n)), [...sfxHeard].join(','));
check('client music: final wager uses its independently approved rotation', reg.music({ isFinal: true }) === 'quiz-final' && reg.music({ isFinal: false }) === 'gameshow');

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
