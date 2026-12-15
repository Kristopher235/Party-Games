// Quiz Night: plain trivia. TV shows the question and four answers, everyone
// answers on their phone at the same time. Correct answers score 100-200
// points: the full 200 for answers within the grace period, then a
// straight-line decay to 100 at the end of the timer. The last round is a
// blind bet: stake any amount of your score before seeing the question.
const { shuffle, selList, maxBy } = require('./_util');
const QUESTIONS = require('./data/quiz-questions');

const meta = {
  id: 'quiznight',
  name: 'Quiz Night',
  emoji: '❓',
  tagline: 'Fast fingers, faster brain.',
  desc: 'Trivia, four answers, one right one. Faster correct answers score more, and the last question is a blind bet.',
  min: 1,
  max: 12,
  color: '#38bdf8',
  howTo: [
    'The question and four answers show on the TV.',
    'Tap your answer on your phone before time runs out.',
    'Right answers score 100-200 points: the full 200 if you answer within 1 second, then fewer the longer you take.',
    'The last question is a blind bet: stake part of your score before you see it.'
  ]
};

// The host sees how many questions each category holds, e.g. "Sports (162)",
// so they know which picks still give a full game.
const CAT_COUNTS = QUESTIONS.reduce((m, q) => { m[q.category] = (m[q.category] || 0) + 1; return m; }, {});
function withCount(o) { return { value: o.value, label: o.label + ' (' + (CAT_COUNTS[o.value] || 0) + ')' }; }

const settings = [
  { key: 'rounds', label: 'Rounds', tv: true, type: 'select', default: 10, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 15, label: '15 rounds' }
  ] },
  { key: 'difficulty', label: 'Difficulty', tv: true, type: 'multi', default: ['easy', 'original'], options: [
    { value: 'easy', label: 'Easy' },
    { value: 'original', label: 'Original' },
    { value: 'hard', label: 'Hard' }
  ], help: 'Original is the medium tier. Tick any combination.' },
  { key: 'category', label: 'Category', tv: true, type: 'multi', default: ['sports', 'entertainment', 'videogames', 'history', 'science', 'geography', 'music', 'general'], options: [
    { value: 'sports', label: 'Sports' },
    { value: 'entertainment', label: 'Entertainment' },
    { value: 'videogames', label: 'Video Games' },
    { value: 'history', label: 'History' },
    { value: 'science', label: 'Science' },
    { value: 'geography', label: 'Geography' },
    { value: 'music', label: 'Music' },
    { value: 'general', label: 'General' }
  ].map(withCount), help: 'The number is how many questions each one has. Tick any combination.' },
  { key: 'questionTime', label: 'Time per question', type: 'select', default: 20, options: [
    { value: 15, label: '15 seconds' }, { value: 20, label: '20 seconds' }, { value: 30, label: '30 seconds' }
  ] },
  { key: 'look', label: 'Look', short: 'Look', tv: true, type: 'select', live: true, default: 'show', options: [
    { value: 'show', label: 'Game Show' },
    { value: 'chalk', label: 'Pub Chalkboard' },
    { value: 'studio', label: 'Studio Lights' },
    { value: 'arcade', label: 'Retro Arcade' }
  ], help: 'Same game, different stage. Only the colors and lettering change.' }
];

// Reveal: about a second of suspense on the TV (1.7 s on the final), then
// the answer and the points, then the next question comes on its own.
const REVEAL_MS = 7000;
const BET_MS = 30000;
// Final bet: any whole number of points from 0 to everything you have (a
// slider on the phone, Kris Dec 11). state.bets holds points, not shares.
// Old phones may still send one of these shares; it is turned into points.
const BET_OPTIONS = [0, 0.25, 0.5, 1];

// Speed scoring: a correct answer is always worth 100-200 points. Answers
// within GRACE_SECS of the question appearing score the full 200; after
// that the bonus decays linearly to 0 at the end of the timer (100 points
// for a correct answer right at the buzzer). The grace period is what the
// old curve lacked: it dropped from 200 immediately, so a 5-second answer
// only scored 175. Now it scores 200, and every answer time scores at
// least as much as the old curve did.
const GRACE_SECS = 1;
function speedPoints(elapsedSecs, questionTime) {
  const t = Math.max(0, elapsedSecs);
  if (t <= GRACE_SECS) return 200;
  const total = Math.max(questionTime || 20, GRACE_SECS + 1);
  if (t >= total) return 100;
  // Floor, so anything past the grace second is under the full 200.
  return Math.floor(200 - 100 * (t - GRACE_SECS) / (total - GRACE_SECS));
}

const DIFFS = ['easy', 'original', 'hard'];
const CATS = ['sports', 'entertainment', 'videogames', 'history', 'science', 'geography', 'music', 'general'];

// A small pick (one category, one difficulty) can run out before the
// game ends, and then questions repeat. When the pool is smaller than the
// rounds plus a few host skips, widen it: first the other difficulties in
// the picked categories, then everything.
const SKIP_MARGIN = 6;
function questionPool(s) {
  const cats = selList(s.category, CATS);
  const diffs = selList(s.difficulty, DIFFS);
  const need = (Number(s.rounds) || 10) + SKIP_MARGIN;
  let list = QUESTIONS.filter((q) => cats.includes(q.category) && diffs.includes(q.difficulty));
  if (list.length < need) {
    // Nearest difficulty first: easy -> original -> hard, hard -> original -> easy.
    const order = diffs.includes('hard') && !diffs.includes('easy') ? ['original', 'easy'] : ['original', 'hard', 'easy'];
    for (const d of order) {
      if (list.length >= need) break;
      if (diffs.includes(d)) continue;
      list = list.concat(QUESTIONS.filter((q) => cats.includes(q.category) && q.difficulty === d));
    }
  }
  if (list.length < need) {
    const ids = new Set(list.map((q) => q.id));
    list = list.concat(shuffle(QUESTIONS.filter((q) => !ids.has(q.id))).slice(0, need - list.length));
  }
  return list.length ? list : QUESTIONS;
}

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('qn');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('qn', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function setup(ctx) {
  const s = ctx.settings;
  const state = {
    phase: 'question', round: 1, rounds: Number(s.rounds) || 10,
    category: selList(s.category, CATS),
    difficulty: selList(s.difficulty, DIFFS),
    questionTime: Number(s.questionTime) || 20,
    pool: questionPool(s), deck: [], used: [], skipped: [],
    names: {}, colors: {}, scores: {},
    q: null, qStartedAt: 0, answers: {}, bets: {}, betBase: {},
    lastPts: {}, history: [], winners: null, prevBoard: null,
    timerEnds: null, step: 1, revealedAt: 0
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; state.scores[p.id] = 0; });
  startRound(state, ctx);
  return state;
}

// The bank lists the right answer first more often than not, so the four
// options are reshuffled every time a question is drawn. Options that are
// all numbers (years, counts) are put in order instead, smallest first.
const NUMERIC = /^[\s$£€]*-?[\d,]*\.?\d+\s*[%a-z°]*\s*$/i;
function arrange(q) {
  let order = q.options.map((o, i) => i);
  if (q.options.every((o) => NUMERIC.test(o))) {
    const num = (o) => parseFloat(String(o).replace(/[^\d.-]/g, ''));
    order.sort((a, b) => num(q.options[a]) - num(q.options[b]));
  } else {
    order = shuffle(order);
  }
  return Object.assign({}, q, { options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) });
}

// used / skipped hold question ids, so a shuffled copy still counts as seen.
function drawQuestion(state) {
  if (!state.deck.length) {
    const remaining = state.pool.filter((q) => !state.used.includes(q.id) && !state.skipped.includes(q.id));
    state.deck = shuffle(remaining.length ? remaining : state.pool.filter((q) => !state.skipped.includes(q.id)));
    if (!state.deck.length) state.deck = shuffle(state.pool.slice()); // every question skipped: start over
  }
  const q = state.deck.pop();
  state.used.push(q.id);
  return arrange(q);
}

function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }
function isFinal(state) { return state.round >= state.rounds; }

// Standings snapshot [{ id, score }] best first, taken at the start of a
// round so the next scoreboard can show rank movement vs the previous
// round. Competition ranking: tied scores share a rank (1 + number of
// players strictly ahead).
function standings(state) {
  return Object.keys(state.scores).map((pid) => ({ id: pid, score: state.scores[pid] || 0 }))
    .sort((a, b) => b.score - a.score);
}
function rankOf(list, pid) {
  const me = list.find((e) => e.id === pid);
  if (!me) return null;
  return 1 + list.filter((e) => e.score > me.score).length;
}

function startRound(state, ctx) {
  ctx.clearTimer('qn');
  state.timerEnds = null;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  // Snapshot the standings before this round starts, so the scoreboard
  // after the round can show rank movement vs the previous round. Round 1
  // has no previous standings, so prevBoard stays null until round 2.
  if (state.round > 1) state.prevBoard = standings(state);
  state.q = drawQuestion(state);
  state.answers = {};
  state.bets = {};
  state.lastPts = {};
  state.phase = isFinal(state) ? 'bet' : 'question';
  state.step += 1;
  if (state.phase === 'bet') {
    // Snapshot scores now: stakes come out of what you had going in.
    state.betBase = {};
    ctx.players.forEach((p) => { state.betBase[p.id] = state.scores[p.id] || 0; });
    // A player on 0 (or less) has nothing to stake: their bet is 0 and
    // nobody waits on them. If that is everyone, go straight to the question.
    ctx.players.forEach((p) => { if (state.betBase[p.id] <= 0) state.bets[p.id] = 0; });
    if (connectedIds(ctx).every((pid) => state.bets[pid] !== undefined)) { startQuestion(state, ctx); return; }
    timer(state, ctx, BET_MS / 1000, (st, c) => startQuestion(st, c));
  } else {
    startQuestion(state, ctx);
  }
}

function startQuestion(state, ctx) {
  if (state.phase === 'bet') {
    // Anyone who never bet stakes nothing.
    connectedIds(ctx).forEach((pid) => { if (state.bets[pid] === undefined) state.bets[pid] = 0; });
  }
  state.phase = 'question';
  state.qStartedAt = Date.now();
  state.step += 1;
  timer(state, ctx, state.questionTime, (st, c) => reveal(st, c));
}

function allAnswered(state, ctx) {
  return connectedIds(ctx).every((pid) => state.answers[pid] !== undefined);
}

function scoreRound(state) {
  const correctIdx = state.q.answer;
  const elapsed = (pid) => Math.max(0, ((state.answers[pid].at - state.qStartedAt) / 1000));
  Object.keys(state.answers).forEach((pid) => {
    const ans = state.answers[pid];
    ans.correct = ans.choice === correctIdx;
    if (!ans.correct) { ans.pts = 0; return; }
    if (isFinal(state)) {
      // Blind bet: win your stake, lose it if wrong (handled below for wrong).
      ans.pts = state.bets[pid] || 0;
    } else {
      ans.pts = speedPoints(elapsed(pid), state.questionTime);
    }
    state.scores[pid] = (state.scores[pid] || 0) + ans.pts;
  });
  // Final round: wrong answers lose their stake.
  if (isFinal(state)) {
    Object.keys(state.answers).forEach((pid) => {
      const ans = state.answers[pid];
      if (!ans.correct) ans.pts = -(state.bets[pid] || 0);
    });
    // Players who never answered: no stake movement.
    Object.keys(state.bets).forEach((pid) => {
      if (state.answers[pid] !== undefined) state.scores[pid] = (state.scores[pid] || 0) + (state.answers[pid].correct ? 0 : state.answers[pid].pts);
    });
    // Correct answers already added their stake above; wrong answers subtract.
    // (scores were only increased for correct answers in the loop above.)
  }
  state.lastPts = {};
  Object.keys(state.answers).forEach((pid) => { state.lastPts[pid] = state.answers[pid].pts; });
}

function reveal(state, ctx) {
  if (state.phase !== 'question') return;
  ctx.clearTimer('qn');
  state.timerEnds = null;
  scoreRound(state);
  state.history.push({
    round: state.round, q: state.q.question, options: state.q.options.slice(), category: state.q.category, correct: state.q.answer,
    answers: Object.keys(state.answers).map((pid) => ({
      pid, choice: state.answers[pid].choice, correct: state.answers[pid].correct, pts: state.answers[pid].pts,
      // Seconds from the question appearing to this player's tap. The game
      // tracks it at answer time; the game-over stats read it back.
      secs: Math.round(((state.answers[pid].at - state.qStartedAt) / 1000) * 10) / 10
    }))
  });
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.step += 1;
  timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextRound(st, c));
}

function nextRound(state, ctx) {
  if (state.phase !== 'reveal' && state.phase !== 'question' && state.phase !== 'bet') return;
  ctx.clearTimer('qn');
  state.timerEnds = null;
  if (state.round >= state.rounds) finish(state, ctx);
  else { state.round += 1; startRound(state, ctx); }
}

function finish(state, ctx) {
  ctx.clearTimer('qn');
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  const board = Object.keys(state.scores)
    .filter((pid) => ctx.players.some((p) => p.id === pid))
    .sort((a, b) => (state.scores[b] || 0) - (state.scores[a] || 0));
  const top = board.length ? state.scores[board[0]] : 0;
  // Nobody scored at all: there is no winner, so nobody gets a win on the night's tally.
  state.winners = top > 0 ? board.filter((pid) => state.scores[pid] === top) : [];
  if (state.winners.length) ctx.win(state.winners);
}

// Game-over stats, computed only from the round history: each round's
// answers (correct, points, seconds to tap) and the final-round bet swing.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const finalRound = state.rounds;
  const stats = [];
  let bestMoment = null;
  const correctCount = {};
  let fastest = null;
  state.history.forEach((h) => {
    (h.answers || []).forEach((a) => {
      if (!a.correct) return;
      correctCount[a.pid] = (correctCount[a.pid] || 0) + 1;
      if (h.round !== finalRound && a.secs !== undefined && (!fastest || a.secs < fastest.secs)) fastest = { pid: a.pid, secs: a.secs, pts: a.pts };
    });
  });
  const topCorrect = maxBy(Object.keys(correctCount), (pid) => correctCount[pid]);
  if (topCorrect) stats.push({ label: 'Most correct', value: name(topCorrect) + ' · ' + correctCount[topCorrect] });
  if (fastest) {
    stats.push({ label: 'Fastest correct answer', value: name(fastest.pid) + ' · ' + fastest.secs + 's' });
    bestMoment = name(fastest.pid) + ' was fastest on the buzzer: right in ' + fastest.secs + ' seconds.';
  }
  const fin = state.history.find((h) => h.round === finalRound);
  if (fin) {
    let swing = null;
    (fin.answers || []).forEach((a) => {
      if (!swing || Math.abs(a.pts) > Math.abs(swing.pts)) swing = a;
    });
    if (swing && swing.pts !== 0) {
      stats.push({ label: swing.pts > 0 ? 'Biggest final bet win' : 'Biggest final bet loss', value: name(swing.pid) + ' · ' + (swing.pts > 0 ? '+' : '') + swing.pts });
    }
  }
  return { stats, bestMoment };
}

const actions = {
  answer(state, actor, { choice }, ctx) {
    if (state.phase !== 'question') return;
    if (state.answers[actor.id] !== undefined) return; // first answer locks in
    const c = Number(choice);
    if (!Number.isInteger(c) || c < 0 || c > 3) { ctx.fail('Pick one of the four answers.'); return; }
    state.answers[actor.id] = { choice: c, at: Date.now(), correct: null, pts: 0 };
    if (allAnswered(state, ctx)) reveal(state, ctx);
  },
  bet(state, actor, { amount, frac }, ctx) {
    if (state.phase !== 'bet') return;
    if (state.bets[actor.id] !== undefined) return;
    const base = Math.max(0, state.betBase[actor.id] || 0);
    let a;
    if (amount !== undefined && amount !== null && amount !== '') {
      a = Number(amount);
      if (!Number.isInteger(a) || a < 0 || a > base) { ctx.fail('Pick a bet from 0 to ' + base + ' points.'); return; }
    } else {
      const f = Number(frac);
      if (!BET_OPTIONS.includes(f)) { ctx.fail('Pick how much of your score to stake.'); return; }
      a = Math.floor(base * f);
    }
    state.bets[actor.id] = a;
    if (connectedIds(ctx).every((pid) => state.bets[pid] !== undefined)) startQuestion(state, ctx);
  },
  // host/TV: throw the current question out and draw a new one (bad question?
  // skip it live). Skipped questions never come back this game.
  skip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase !== 'question') return;
    ctx.clearTimer('qn');
    state.timerEnds = null;
    state.skipped.push(state.q.id);
    state.q = drawQuestion(state);
    state.answers = {};
    state.qStartedAt = Date.now();
    state.step += 1;
    timer(state, ctx, state.questionTime, (st, c) => reveal(st, c));
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'bet') startQuestion(state, ctx);
    else if (state.phase === 'question') reveal(state, ctx);
    else if (state.phase === 'reveal') nextRound(state, ctx);
  }
};

// Test bots: answer usually right, sometimes wrong; bet a random amount on the final.
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function bot(state, pid, ctx) {
  if (state.phase === 'bet' && state.bets[pid] === undefined) {
    const base = Math.max(0, state.betBase[pid] || 0);
    const r = Math.random();
    return { type: 'bet', amount: r < 0.15 ? 0 : r < 0.35 ? base : Math.floor(Math.random() * (base + 1)) };
  }
  if (state.phase === 'question' && state.answers[pid] === undefined) {
    const correct = state.q.answer;
    const choice = Math.random() < 0.65 ? correct : anyOf([0, 1, 2, 3].filter((i) => i !== correct));
    return { type: 'answer', choice };
  }
  if (state.phase === 'reveal' && Date.now() - (state.revealedAt || 0) > 2500) {
    return { type: 'next' };
  }
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.scores[p.id] === undefined) state.scores[p.id] = 0;
  // Joined during the final bet: nothing banked going in, so nothing to stake.
  if (state.phase === 'bet' && state.bets[p.id] === undefined) { state.betBase[p.id] = 0; state.bets[p.id] = 0; }
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  // Their answer and bet never count: discard them, then see if the round
  // is done without them. (The server calls this before removing the leaver
  // from ctx.players, so exclude them here.)
  delete state.answers[pid];
  delete state.bets[pid];
  const rest = connectedIds(ctx).filter((x) => x !== pid);
  if (state.phase === 'bet' && rest.every((x) => state.bets[x] !== undefined)) startQuestion(state, ctx);
  else if (state.phase === 'question' && rest.every((x) => state.answers[x] !== undefined)) reveal(state, ctx);
}

// A phone that has been away for a while (dead battery, locked screen):
// the server asks us to move past them if the round is waiting on them.
// Final bet: they stake nothing. Question: if everyone else has answered,
// reveal now (they score nothing, as if time ran out). Seat and score stay.
function autoSkip(state, pid, ctx) {
  const others = connectedIds(ctx).filter((x) => x !== pid);
  if (!others.length) return false; // nobody here: let the round timers run
  if (state.phase === 'bet') {
    if (state.bets[pid] !== undefined) return false;
    state.bets[pid] = 0;
    if (others.every((x) => state.bets[x] !== undefined)) startQuestion(state, ctx);
    return true;
  }
  if (state.phase === 'question') {
    if (state.answers[pid] !== undefined) return false;
    if (!others.every((x) => state.answers[x] !== undefined)) return false;
    reveal(state, ctx);
    return true;
  }
  return false;
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const board = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), { score: state.scores[pid], gained: state.lastPts[pid] || 0 }))
    .sort((a, b) => b.score - a.score);
  // Per-round leaderboard: rank now, rank at the start of this round
  // (null on round 1 / for newcomers), and movement (positive = moved up).
  const rankList = board.map((e) => ({ id: e.id, score: e.score }));
  board.forEach((e) => {
    e.rank = rankOf(rankList, e.id);
    e.prevRank = state.prevBoard ? rankOf(state.prevBoard, e.id) : null;
    e.move = e.prevRank === null ? null : e.prevRank - e.rank;
  });
  const revealed = state.phase === 'reveal' || state.phase === 'over';
  const answered = Object.keys(state.answers).map((pid) => Object.assign(P(pid), {
    // Who picked what stays secret until the reveal (the TV is a spectator
    // and phones could read the view), except your own pick.
    choice: revealed || pid === viewer.id ? state.answers[pid].choice : null,
    correct: revealed ? state.answers[pid].correct : null,
    pts: revealed ? state.answers[pid].pts : null,
    // Seconds from the question appearing to this player's tap. Only
    // meaningful once revealed; used for the fastest-correct award.
    secs: revealed ? Math.round(((state.answers[pid].at - state.qStartedAt) / 1000) * 10) / 10 : null
  }));
  // Fastest correct answer this round (ties: the higher points win).
  let fastest = null;
  if (revealed) {
    const right = answered.filter((a) => a.correct && a.secs !== null && a.secs !== undefined);
    if (right.length) {
      const best = right.slice().sort((a, b) => (a.secs - b.secs) || ((b.pts || 0) - (a.pts || 0)))[0];
      fastest = { id: best.id, name: best.name, color: best.color, secs: best.secs, pts: best.pts };
    }
  }
  const v = {
    phase: state.phase, step: state.step,
    round: state.round, rounds: state.rounds, isFinal: isFinal(state),
    category: state.category, difficulty: state.difficulty, questionTime: state.questionTime,
    // Blind final bet: the question stays off the wire while people stake;
    // only its category goes out (like a final category on a game show).
    q: state.q && state.phase !== 'bet' ? { text: state.q.question, category: state.q.category, options: state.q.options.slice() } : null,
    finalCategory: state.q && state.phase === 'bet' ? state.q.category : null,
    correct: (state.phase === 'reveal' || state.phase === 'over') && state.q ? state.q.answer : null,
    answered, answeredCount: Object.keys(state.answers).length,
    fastest,
    totalPlayers: connectedIds(ctx).length,
    betDone: Object.keys(state.bets),
    // Final round, once the bets are closed: everyone's stake in points and
    // whether it was all they had, so the TV can show the drama. Hidden while
    // bets are still going in.
    stakes: isFinal(state) && state.phase !== 'bet' ? Object.keys(state.bets).map((pid) => {
      const base = state.betBase[pid] || 0; const pts = state.bets[pid] || 0;
      return { id: pid, pts, frac: base > 0 ? pts / base : 0, allIn: base > 0 && pts >= base };
    }) : null,
    scores: board,
    winners: state.winners || null,
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    const myAns = state.answers[viewer.id];
    v.me = {
      answered: myAns !== undefined,
      choice: myAns ? myAns.choice : null,
      correct: (state.phase === 'reveal' || state.phase === 'over') && myAns ? myAns.correct : null,
      pts: (state.phase === 'reveal' || state.phase === 'over') && myAns ? myAns.pts : null,
      bet: state.bets[viewer.id] !== undefined ? state.bets[viewer.id] : null,
      betBase: state.phase === 'bet' || isFinal(state) ? (state.betBase[viewer.id] || 0) : null,
      score: state.scores[viewer.id] || 0
    };
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot, speedPoints, GRACE_SECS, REVEAL_MS, BET_OPTIONS };
