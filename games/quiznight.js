// Quiz Night: plain trivia. TV shows the question and four answers, everyone
// answers on their phone at the same time. Correct answers score 100 points
// plus up to 100 for speed (fastest correct gets 200). The last round is a
// blind bet: stake a share of your score before seeing the question.
const { shuffle, selList } = require('./_util');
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
    'Right answers score 100 points, plus up to 100 more for speed.',
    'The last question is a blind bet: stake part of your score before you see it.'
  ]
};

const settings = [
  { key: 'rounds', label: 'Rounds', tv: true, type: 'select', default: 10, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 15, label: '15 rounds' }
  ] },
  { key: 'difficulty', label: 'Difficulty', tv: true, type: 'multi', default: ['easy', 'original', 'hard'], options: [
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
  ], help: 'Tick any combination.' },
  { key: 'questionTime', label: 'Time per question', type: 'select', default: 20, options: [
    { value: 15, label: '15 seconds' }, { value: 20, label: '20 seconds' }, { value: 30, label: '30 seconds' }
  ] }
];

const REVEAL_MS = 10000;
const BET_MS = 30000;
const BET_OPTIONS = [0, 0.25, 0.5, 1];

const DIFFS = ['easy', 'original', 'hard'];
const CATS = ['sports', 'entertainment', 'videogames', 'history', 'science', 'geography', 'music', 'general'];

function questionPool(s) {
  const cats = selList(s.category, CATS);
  const diffs = selList(s.difficulty, DIFFS);
  const list = QUESTIONS.filter((q) => cats.includes(q.category) && diffs.includes(q.difficulty));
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
    lastPts: {}, history: [], winners: null,
    timerEnds: null, step: 1, revealedAt: 0
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; state.scores[p.id] = 0; });
  startRound(state, ctx);
  return state;
}

function drawQuestion(state) {
  if (!state.deck.length) {
    const remaining = state.pool.filter((q) => !state.used.includes(q) && !state.skipped.includes(q));
    state.deck = shuffle(remaining.length ? remaining : state.pool.filter((q) => !state.skipped.includes(q)));
    if (!state.deck.length) state.deck = shuffle(state.pool); // every question skipped: start over
  }
  const q = state.deck.pop();
  state.used.push(q);
  return q;
}

function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }
function isFinal(state) { return state.round >= state.rounds; }

function startRound(state, ctx) {
  ctx.clearTimer('qn');
  state.timerEnds = null;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  state.q = drawQuestion(state);
  state.answers = {};
  state.bets = {};
  state.lastPts = {};
  state.phase = isFinal(state) ? 'bet' : 'question';
  state.step += 1;
  if (state.phase === 'bet') {
    // Snapshot scores now: stakes are a share of what you had going in.
    state.betBase = {};
    ctx.players.forEach((p) => { state.betBase[p.id] = state.scores[p.id] || 0; });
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
      ans.pts = Math.floor((state.betBase[pid] || 0) * (state.bets[pid] || 0));
    } else {
      const bonus = state.questionTime > 0
        ? Math.round(100 * Math.max(0, 1 - elapsed(pid) / state.questionTime))
        : 100;
      ans.pts = 100 + bonus;
    }
    state.scores[pid] = (state.scores[pid] || 0) + ans.pts;
  });
  // Final round: wrong answers lose their stake.
  if (isFinal(state)) {
    Object.keys(state.answers).forEach((pid) => {
      const ans = state.answers[pid];
      if (!ans.correct) ans.pts = -Math.floor((state.betBase[pid] || 0) * (state.bets[pid] || 0));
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
      pid, choice: state.answers[pid].choice, correct: state.answers[pid].correct, pts: state.answers[pid].pts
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
  state.winners = board.filter((pid) => state.scores[pid] === top);
  if (state.winners.length) ctx.win(state.winners);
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
  bet(state, actor, { frac }, ctx) {
    if (state.phase !== 'bet') return;
    if (state.bets[actor.id] !== undefined) return;
    const f = Number(frac);
    if (!BET_OPTIONS.includes(f)) { ctx.fail('Pick how much of your score to stake.'); return; }
    state.bets[actor.id] = f;
    if (connectedIds(ctx).every((pid) => state.bets[pid] !== undefined)) startQuestion(state, ctx);
  },
  // host/TV: throw the current question out and draw a new one (bad question?
  // skip it live). Skipped questions never come back this game.
  skip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase !== 'question') return;
    ctx.clearTimer('qn');
    state.timerEnds = null;
    state.skipped.push(state.q);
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

// Test bots: answer usually right, sometimes wrong; bet a random share on the final.
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function bot(state, pid, ctx) {
  if (state.phase === 'bet' && state.bets[pid] === undefined) {
    return { type: 'bet', frac: anyOf(BET_OPTIONS) };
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
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  if (state.phase === 'bet' && state.bets[pid] === undefined) {
    state.bets[pid] = 0;
    if (connectedIds(ctx).every((x) => state.bets[x] !== undefined)) startQuestion(state, ctx);
  }
  if (state.phase === 'question' && allAnswered(state, ctx)) reveal(state, ctx);
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const board = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), { score: state.scores[pid] }))
    .sort((a, b) => b.score - a.score);
  const answered = Object.keys(state.answers).map((pid) => Object.assign(P(pid), {
    choice: state.answers[pid].choice,
    correct: (state.phase === 'reveal' || state.phase === 'over') ? state.answers[pid].correct : null,
    pts: (state.phase === 'reveal' || state.phase === 'over') ? state.answers[pid].pts : null
  }));
  const v = {
    phase: state.phase, step: state.step,
    round: state.round, rounds: state.rounds, isFinal: isFinal(state),
    category: state.category, difficulty: state.difficulty, questionTime: state.questionTime,
    q: state.q ? { text: state.q.question, category: state.q.category, options: state.q.options.slice() } : null,
    correct: (state.phase === 'reveal' || state.phase === 'over') && state.q ? state.q.answer : null,
    answered, answeredCount: Object.keys(state.answers).length,
    totalPlayers: connectedIds(ctx).length,
    betDone: Object.keys(state.bets),
    scores: board,
    winners: state.winners || null,
    history: state.history.map((h) => ({ round: h.round, q: h.q, options: h.options ? h.options.slice() : null, correct: h.correct, answers: (h.answers || []).map((a) => ({ pid: a.pid, name: state.names[a.pid], correct: a.correct, pts: a.pts })) })),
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
      score: state.scores[viewer.id] || 0
    };
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, bot };
