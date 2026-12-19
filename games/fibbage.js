// Fibbage: trivia lie game, with three modes that rounds cycle through.
//   Trivia — the TV shows a trivia question and a hint. Everyone secretly
//     writes a plausible LIE on their phone. The true answer is shuffled in
//     with the lies, and everyone votes for the answer they think is the
//     truth (never their own lie).
//   About You — one player is the star of the round. Everyone else secretly
//     writes a funny answer about the star. The room votes for the funniest,
//     and the star picks their favorite too.
//   Definitions — the TV shows a real obscure word. Everyone secretly writes
//     a fake definition. The true definition is shuffled in with the fakes,
//     and everyone votes for the one they think is real (never their own fake).
//
// Modes are one multi-select setting (all on by default). Rounds cycle
// through the checked modes in order — Trivia, About You, Definitions,
// then back around — so a game naturally goes through all of them. With
// only one mode checked, every round uses that mode.
//
// Scoring is the same 100/50 scale in every mode: +100 for picking the
// truth (Trivia/Definitions) or +100 per vote your answer gets (About You),
// +50 for every player your lie/fake fooled, and the star's favorite in
// About You earns a +200 bonus. Lies/answers stay anonymous until the
// reveal, when each entry's author is shown. Items never repeat within a
// game, and the host can skip a bad item live (skipped items never come
// back this game).
const { shuffle, selList, maxBy } = require('./_util');
const QUESTIONS = require('./data/fibbage-questions');
const PROMPTS = require('./data/about-you-prompts');
const WORDS = require('./data/bluff-it-words');

const meta = {
  id: 'fibbage',
  name: 'Fibbage',
  emoji: '🔍',
  tagline: 'Lie well. Spot the truth.',
  desc: 'Trivia with a twist: write a lie that sounds true, then pick the real answer out of the pile. Rounds cycle through Trivia, About You and Definitions. Fool your friends, find the truth, or make the room laugh.',
  min: 3,
  max: 12,
  color: '#006D77',
  howTo: [
    'Rounds cycle through the modes you tick: Trivia, About You, then Definitions, then back around.',
    'Trivia: write a lie that sounds like the true answer, then vote for the answer you think is the truth. +100 for the truth, +50 for every player your lie fools.',
    'About You: one player is the star. Everyone else writes a funny answer about them, and the room votes for the funniest (+100 a vote) and the star picks their favorite (+200).',
    'Definitions: write a fake definition for a real obscure word, then vote for the one you think is real. +100 for the truth, +50 for every player your fake fools.'
  ]
};

const MODE_VALUES = ['trivia', 'aboutyou', 'definitions'];
const MODES = [
  { value: 'trivia', label: 'Trivia' },
  { value: 'aboutyou', label: 'About You' },
  { value: 'definitions', label: 'Definitions' }
];
const MODE_LABEL = { trivia: 'Trivia', aboutyou: 'About You', definitions: 'Definitions' };

const settings = [
  { key: 'rounds', label: 'Rounds', tv: true, type: 'select', default: 10, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 15, label: '15 rounds' }
  ] },
  { key: 'modes', label: 'Modes', tv: true, type: 'multi', default: MODE_VALUES.slice(), options: MODES,
    help: 'Rounds cycle through the modes you tick, in order.' },
  { key: 'category', label: 'Category', tv: true, type: 'multi', default: ['general', 'science', 'history', 'geography', 'entertainment', 'sports', 'food'], options: [
    { value: 'general', label: 'General' },
    { value: 'science', label: 'Science' },
    { value: 'history', label: 'History' },
    { value: 'geography', label: 'Geography' },
    { value: 'entertainment', label: 'Entertainment' },
    { value: 'sports', label: 'Sports' },
    { value: 'food', label: 'Food' }
  ], help: 'Trivia rounds only. Tick any combination.' },
  { key: 'customPrompts', label: 'Your About You prompts', type: 'words', default: '', maxLength: 6000,
    placeholder: 'The weirdest thing {name} has in their car', help: 'One prompt per line. Use {name} where the featured player\'s name goes. Mixed into About You rounds.' },
  { key: 'writeTime', label: 'Time to write', type: 'select', default: 90, options: [
    { value: 60, label: '60 seconds' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }, { value: 0, label: 'No limit' }
  ] },
  { key: 'voteTime', label: 'Time to vote', type: 'select', default: 30, options: [
    { value: 20, label: '20 seconds' }, { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 0, label: 'No limit' }
  ] },
  { key: 'look', label: 'Look', short: 'Look', tv: true, type: 'select', live: true, default: 'case', options: [
    { value: 'case', label: 'Case File' },
    { value: 'desk', label: 'Detective Desk' },
    { value: 'feed', label: 'Live Feed' }
  ], help: 'Available only in Themed style.' }
];

const REVEAL_MS = 10000;
const TEST_REVEAL_MS = 700;
const TEST_PHASE_MS = 5000;
const TRUTH_PTS = 100;
const FOOL_PTS = 50;
const VOTE_PTS = 100;
const STAR_BONUS = 200;

const CATS = ['general', 'science', 'history', 'geography', 'entertainment', 'sports', 'food'];

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
// Loose match so "the sun" and "The Sun" (or "8" and "8!") count as the same answer.
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Looser match used to refuse a lie that IS the truth in other words:
// "Sun" for "The Sun", "three" for "3", "cats" for "cat".
const NUMS = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19',
  twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100' };
const loose = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  .map((w) => NUMS[w] || w).filter((w, i) => !(i === 0 && (w === 'the' || w === 'a' || w === 'an')))
  .map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).join('');
// Number aliases must preserve the sign, decimal point and unit. The old
// loose match read "3.2" as "32" and "thirty two" as "302".
const numericAlias = (text) => {
  const match = /^([+−-]?(?:\d+(?:\.\d+)?|\.\d+))(.*)$/u.exec(text.normalize('NFKC').trim().toLowerCase());
  return match && Number(match[1].replace('−', '-')) + ':' + match[2].replace(/[\s\p{P}]+/gu, '');
};
const truthAlias = (text) => numericAlias(text) ?? norm(text.replace(/^the\s+/i, ''));
function isTruth(state, text) {
  if (state.mode === 'aboutyou') return false;
  const trivia = state.mode === 'trivia';
  const answer = trivia ? state.q.answer : state.word.definition;
  if (trivia && /^\d+$/.test(answer)) {
    if (numericAlias(text) === numericAlias(answer) || NUMS[norm(text)] === answer) return true;
  } else if (norm(text) === norm(answer) || loose(text) === loose(answer)) return true;
  if (!trivia || !state.q.aliases) return false;
  const key = truthAlias(text);
  return state.q.aliases.some((alias) => truthAlias(alias) === key);
}
// Keep emoji and non-Latin scripts when comparing players' answers. Keep
// numeric signs and decimal points too, so 3.2 and 32 aren't the same lie.
const lieKey = (text) => {
  const value = numericAlias(text);
  return value === null ? 'text:' + (text.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu, '') || text) : 'number:' + value;
};
// A pile entry can have several authors when players typed the same lie.
const authorsOf = (a) => (a && a.pids ? a.pids : (a && a.pid ? [a.pid] : []));
const isAuthor = (a, pid) => authorsOf(a).includes(pid);
const fill = (text, name) => String(text || '').split('{name}').join(name || '???');

function questionPool(s) {
  const cats = selList(s.category, CATS);
  const list = QUESTIONS.filter((q) => cats.includes(q.category));
  return list.length ? list : QUESTIONS;
}

function promptPool(s) {
  const custom = String(s.customPrompts || '').split('\n').map((x) => x.trim()).filter((x) => x && x.length <= 140)
    .map((text, i) => ({ id: 'custom' + (i + 1), text }));
  const base = PROMPTS.map((p) => ({ id: p.id, text: p.text }));
  const seen = new Set();
  return base.concat(custom).filter((p) => !seen.has(p.text) && (seen.add(p.text), true));
}

function selectedModes(s) {
  // Canonical order (Trivia, About You, Definitions), not the order the
  // boxes happened to be ticked in, so rounds always cycle the same way.
  return selList(s.modes, MODE_VALUES).sort((a, b) => MODE_VALUES.indexOf(a) - MODE_VALUES.indexOf(b));
}

// Test rooms run phases fast so bot-only games finish quickly — but only
// when no real human is playing. A human trying the game solo with bots
// (the /test.html flow) needs the real configured times: with the 5s cap
// the write phase ended while they were still typing, even though the
// settings said 90s. Direct-test harnesses pass players without a bot
// flag, so they count as human and get full times (their timers are
// fired by hand anyway, so nothing slows down).
function hasHuman(ctx) {
  return (ctx.players || []).some((p) => p.connected && !p.bot);
}

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('fb');
  if (!secs) { state.timerEnds = null; return; }
  const ms = ctx.test && !hasHuman(ctx) ? Math.min(secs * 1000, TEST_PHASE_MS) : secs * 1000;
  state.timerEnds = Date.now() + ms;
  ctx.setTimer('fb', ms, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function setup(ctx) {
  const s = ctx.settings;
  const modes = selectedModes(s);
  const state = {
    phase: 'write', round: 1, rounds: Number(s.rounds) || 10,
    modes, mode: modes[0],
    category: selList(s.category, CATS),
    writeTime: Number(s.writeTime) || 0,
    voteTime: Number(s.voteTime) || 0,
    pool: questionPool(s), deck: [], used: [], skipped: [],
    promptPool: promptPool(s), promptDeck: [], usedPrompts: [], skippedPrompts: [],
    wordPool: WORDS.slice(), wordDeck: [], usedWords: [], skippedWords: [],
    order: shuffle(ctx.players.map((p) => p.id)), starIdx: 0,
    names: {}, colors: {}, scores: {},
    q: null, prompt: null, promptObj: null, star: null, word: null, starPick: null,
    lies: {}, shown: [], votes: {},
    result: null, lastPts: {}, history: [], winners: null, bestLie: null, prevBoard: null,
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

function drawPrompt(state) {
  if (!state.promptDeck.length) {
    const remaining = state.promptPool.filter((p) => !state.usedPrompts.includes(p.id) && !state.skippedPrompts.includes(p.id));
    state.promptDeck = shuffle(remaining.length ? remaining : state.promptPool.filter((p) => !state.skippedPrompts.includes(p.id)));
    if (!state.promptDeck.length) state.promptDeck = shuffle(state.promptPool); // every prompt skipped: start over
  }
  const p = state.promptDeck.pop();
  state.usedPrompts.push(p.id);
  return p;
}

function drawWord(state) {
  if (!state.wordDeck.length) {
    const remaining = state.wordPool.filter((w) => !state.usedWords.includes(w.id) && !state.skippedWords.includes(w.id));
    state.wordDeck = shuffle(remaining.length ? remaining : state.wordPool.filter((w) => !state.skippedWords.includes(w.id)));
    if (!state.wordDeck.length) state.wordDeck = shuffle(state.wordPool); // every word skipped: start over
  }
  const w = state.wordDeck.pop();
  state.usedWords.push(w.id);
  return w;
}

function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }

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

// Who is expected to write this round: everyone in Trivia/Definitions,
// everyone except the star in About You.
function writersOf(state, ctx) {
  if (state.mode === 'aboutyou') return connectedIds(ctx).filter((pid) => pid !== state.star);
  return connectedIds(ctx);
}
// Who votes this round: everyone in Trivia/Definitions, everyone except
// the star in About You (the star picks a favorite instead).
function votersOf(state, ctx) {
  if (state.mode === 'aboutyou') return connectedIds(ctx).filter((pid) => pid !== state.star);
  return connectedIds(ctx);
}

function startRound(state, ctx) {
  ctx.clearTimer('fb');
  state.timerEnds = null;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  // Snapshot the standings before this round starts, so the scoreboard
  // after the round can show rank movement vs the previous round. Round 1
  // has no previous standings, so prevBoard stays null until round 2.
  if (state.round > 1) state.prevBoard = standings(state);
  // Rounds cycle through the checked modes in order.
  state.mode = state.modes[(state.round - 1) % state.modes.length];
  state.q = null; state.prompt = null; state.promptObj = null; state.star = null; state.word = null;
  state.starPick = null;
  if (state.mode === 'trivia') {
    state.q = drawQuestion(state);
  } else if (state.mode === 'aboutyou') {
    // The star rotates through the room on About You rounds only (so with
    // mixed modes everyone still gets a turn); skip anyone who has left.
    const start = state.starIdx || 0;
    for (let i = 0; i < state.order.length; i++) {
      const idx = (start + i) % state.order.length;
      const cand = state.order[idx];
      if (ctx.players.some((p) => p.id === cand)) { state.star = cand; state.starIdx = idx + 1; break; }
    }
    if (!state.star) { finish(state, ctx); return; }
    state.promptObj = drawPrompt(state);
    state.prompt = fill(state.promptObj.text, state.names[state.star]);
  } else {
    state.word = drawWord(state);
  }
  state.lies = {};
  state.shown = [];
  state.votes = {};
  state.result = null;
  state.lastPts = {};
  state.phase = 'write';
  state.step += 1;
  timer(state, ctx, state.writeTime, (st, c) => finishWrite(st, c));
}

function finishWrite(state, ctx) {
  if (state.phase !== 'write') return;
  ctx.clearTimer('fb');
  state.timerEnds = null;
  if (state.mode === 'aboutyou') {
    // No truth here: just the room's answers about the star, shuffled.
    const entries = mergeLies(state, ctx);
    state.shown = shuffle(entries).map((e, i) => ({ key: 'k' + i, pid: e.pids[0], pids: e.pids, text: e.text, truth: false }));
    state.votes = {};
    state.starPick = null;
    if (!state.shown.length) { reveal(state, ctx, { counts: {}, pts: {} }); return; }
    state.phase = 'vote';
    state.step += 1;
    timer(state, ctx, state.voteTime, (st, c) => scoreRound(st, c));
    return;
  }
  // Trivia and Definitions: the truth plus one lie/fake per different
  // answer. The lie action already refuses the truth itself; anything that
  // still matches it is dropped here as a safety net. Identical lies are
  // merged into one entry that all of their authors share.
  const truthText = state.mode === 'trivia' ? state.q.answer : state.word.definition;
  const entries = mergeLies(state, ctx);
  const pile = shuffle(entries.map((e) => ({ pid: e.pids[0], pids: e.pids, text: e.text, truth: false }))
    .concat([{ pid: null, pids: [], text: truthText, truth: true }]));
  state.shown = pile.map((e, i) => ({ key: 'k' + i, pid: e.pid, pids: e.pids, text: e.text, truth: e.truth }));
  state.votes = {};
  if (!entries.length) {
    // Nobody wrote anything: nothing to vote on, straight to the reveal.
    reveal(state, ctx, { counts: {}, pts: {}, truthKey: state.shown[0].key });
    return;
  }
  state.phase = 'vote';
  state.step += 1;
  timer(state, ctx, state.voteTime, (st, c) => scoreRound(st, c));
}

// Every answer written by someone still in the room (a phone that locked
// after sending keeps its lie), in join order. Answers that match each
// other are merged into one entry with several authors.
function mergeLies(state, ctx) {
  const out = [];
  ctx.players.forEach((p) => {
    if (state.mode === 'aboutyou' && p.id === state.star) return;
    const text = (state.lies[p.id] || '').trim();
    if (!text) return;
    if (isTruth(state, text)) return;
    const key = lieKey(text);
    const same = out.find((e) => lieKey(e.text) === key);
    if (same) same.pids.push(p.id);
    else out.push({ pids: [p.id], text });
  });
  return out;
}

// A voter with nothing to vote for (every entry is their own) is not waited on.
function canVote(state, pid) {
  return (state.shown || []).some((a) => !isAuthor(a, pid));
}
function allVoted(state, ctx) {
  return votersOf(state, ctx).every((pid) => state.votes[pid] !== undefined || !canVote(state, pid));
}

function scoreRound(state, ctx) {
  if (state.phase !== 'vote') return;
  ctx.clearTimer('fb');
  state.timerEnds = null;
  const counts = {};
  state.shown.forEach((a) => { counts[a.key] = 0; });
  Object.values(state.votes).forEach((key) => { if (counts[key] !== undefined) counts[key] += 1; });
  const pts = {};
  if (state.mode === 'aboutyou') {
    // +100 per vote for the answer's author; the star's favorite gets
    // a +200 bonus on top.
    state.shown.forEach((a) => {
      let p = (counts[a.key] || 0) * VOTE_PTS;
      if (state.starPick === a.key) p += STAR_BONUS;
      pts[a.key] = p;
      authorsOf(a).forEach((pid) => { state.scores[pid] = (state.scores[pid] || 0) + p; });
    });
    state.lastPts = {};
    Object.keys(state.scores).forEach((pid) => { state.lastPts[pid] = 0; });
    state.shown.forEach((a) => { authorsOf(a).forEach((pid) => { state.lastPts[pid] = (state.lastPts[pid] || 0) + pts[a.key]; }); });
    reveal(state, ctx, { counts, pts, truthKey: null, starPick: state.starPick });
    return;
  }
  // Trivia and Definitions: +100 for picking the truth (to the voter);
  // +50 per player fooled goes to the lie/fake's author. pts[key] is what
  // that answer earned its author, so the truth — which has no author —
  // stays at 0.
  const truthKey = (state.shown.find((a) => a.truth) || {}).key;
  state.shown.forEach((a) => { pts[a.key] = 0; });
  Object.entries(state.votes).forEach(([pid, key]) => {
    if (key === truthKey) {
      state.scores[pid] = (state.scores[pid] || 0) + TRUTH_PTS;
    } else {
      const lie = state.shown.find((a) => a.key === key);
      if (lie && lie.pid) {
        pts[key] += FOOL_PTS;
        authorsOf(lie).forEach((aid) => { state.scores[aid] = (state.scores[aid] || 0) + FOOL_PTS; });
      }
    }
  });
  // lastPts: what each player gained this round (truth pick + fools).
  state.lastPts = {};
  Object.keys(state.scores).forEach((pid) => { state.lastPts[pid] = 0; });
  Object.entries(state.votes).forEach(([pid, key]) => {
    if (key === truthKey) state.lastPts[pid] = (state.lastPts[pid] || 0) + TRUTH_PTS;
    else {
      const lie = state.shown.find((a) => a.key === key);
      if (lie && lie.pid) authorsOf(lie).forEach((aid) => { state.lastPts[aid] = (state.lastPts[aid] || 0) + FOOL_PTS; });
    }
  });
  reveal(state, ctx, { counts, pts, truthKey });
}

function historyQ(state) {
  if (state.mode === 'trivia') {
    return { id: state.q.id, category: state.q.category, question: state.q.question, answer: state.q.answer, hint: state.q.hint };
  }
  if (state.mode === 'aboutyou') {
    return { id: state.promptObj ? state.promptObj.id : null, category: 'aboutyou', question: state.prompt, answer: null, hint: null };
  }
  return { id: state.word.id, category: state.word.category, question: state.word.word, answer: state.word.definition, hint: null };
}

function reveal(state, ctx, result) {
  ctx.clearTimer('fb');
  state.timerEnds = null;
  const counts = result.counts || {};
  const pts = result.pts || {};
  state.history.push({
    round: state.round,
    mode: state.mode,
    star: state.mode === 'aboutyou' ? state.star : null,
    starPick: state.mode === 'aboutyou' ? (result.starPick || null) : null,
    q: historyQ(state),
    choices: state.shown.map((a) => ({
      key: a.key, pid: a.pid, pids: authorsOf(a), text: a.text, truth: a.truth,
      votes: counts[a.key] || 0, pts: pts[a.key] || 0,
      starPick: state.mode === 'aboutyou' ? result.starPick === a.key : false
    })),
    truthKey: result.truthKey || null,
    votes: Object.assign({}, state.votes),
    gained: Object.assign({}, state.lastPts)
  });
  state.result = { counts, pts, truthKey: result.truthKey || null, starPick: result.starPick || null };
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.step += 1;
  const ms = ctx.test && !hasHuman(ctx) ? TEST_REVEAL_MS : REVEAL_MS;
  state.timerEnds = Date.now() + ms;
  ctx.setTimer('fb', ms, (st, c) => nextRound(st, c));
}

function nextRound(state, ctx) {
  if (state.phase !== 'reveal') return;
  ctx.clearTimer('fb');
  state.timerEnds = null;
  if (state.round >= state.rounds) finish(state, ctx);
  else { state.round += 1; startRound(state, ctx); }
}

function finish(state, ctx) {
  ctx.clearTimer('fb');
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  // Only players still in the room can win.
  const here = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid));
  const best = Math.max(0, ...here.map((pid) => state.scores[pid] || 0));
  state.winners = here.filter((pid) => state.scores[pid] === best && best > 0);
  if (state.winners.length) ctx.win(state.winners);
  // Best lie of the night: the single highest-voted lie/answer across all
  // rounds, picked from each round's best (most votes, then most points).
  // Trivia/Definitions rounds use the best non-truth lie; About You rounds
  // use the funniest answer (there is no truth there).
  let night = null;
  state.history.forEach((h) => {
    const pool = h.mode === 'aboutyou' ? (h.choices || []) : (h.choices || []).filter((c) => !c.truth);
    const bestOfRound = pool.slice().sort((a, b) => (b.votes || 0) - (a.votes || 0) || (b.pts || 0) - (a.pts || 0))[0];
    if (!bestOfRound || !(bestOfRound.votes || 0)) return;
    if (!night || (bestOfRound.votes || 0) > night.votes || ((bestOfRound.votes || 0) === night.votes && (bestOfRound.pts || 0) > night.pts)) {
      night = {
        text: bestOfRound.text, author: bestOfRound.pid, round: h.round, mode: h.mode,
        votes: bestOfRound.votes || 0, pts: bestOfRound.pts || 0,
        q: h.q ? h.q.question : null
      };
    }
  });
  state.bestLie = night;
}

// Game-over stats, computed only from the round history the game already
// keeps: each round's choices (votes, truth) and the star's favorite.
// (The best lie / funniest answer is already shown as the "Best lie of
// the night" award, so it is not repeated here as a stat.)
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const stats = [];
  const truthsFound = {};
  const starFavs = {};
  state.history.forEach((h) => {
    if (h.truthKey) {
      Object.entries(h.votes || {}).forEach(([pid, key]) => {
        if (key === h.truthKey) truthsFound[pid] = (truthsFound[pid] || 0) + 1;
      });
    }
    if (h.mode === 'aboutyou' && h.starPick) {
      const pick = (h.choices || []).find((c) => c.key === h.starPick);
      if (pick && pick.pid) starFavs[pick.pid] = (starFavs[pick.pid] || 0) + 1;
    }
  });
  const truthTop = maxBy(Object.keys(truthsFound), (pid) => truthsFound[pid]);
  if (truthTop) stats.push({ label: 'Most truths found', value: name(truthTop) + ' · ' + truthsFound[truthTop] });
  const favTop = maxBy(Object.keys(starFavs), (pid) => starFavs[pid]);
  if (favTop) stats.push({ label: 'Star favorites', value: name(favTop) + ' · ' + starFavs[favTop] });
  return { stats, bestMoment: null };
}

const actions = {
  // One write action for every mode: a lie (Trivia), a funny answer about
  // the star (About You), or a fake definition (Definitions). The star
  // never writes in About You. In Definitions a fake that IS the real
  // definition, or that contains the word itself, is refused outright.
  lie(state, actor, { text }, ctx) {
    if (state.phase !== 'write') return;
    if (!writersOf(state, ctx).includes(actor.id)) return;
    const t = clean(text);
    if (!t) { ctx.fail('Type something, or tap Random.'); return; }
    if (state.mode === 'definitions') {
      if (isTruth(state, t)) { ctx.fail('That is the real definition. Nice try!'); return; }
      if (norm(t).includes(norm(state.word.word))) { ctx.fail('Your fake should not contain the word itself.'); return; }
    }
    if (state.mode === 'trivia' && isTruth(state, t)) {
      ctx.fail('You typed the real answer! Write a lie instead.'); return;
    }
    state.lies[actor.id] = t;
    if (writersOf(state, ctx).every((pid) => state.lies[pid] !== undefined)) finishWrite(state, ctx);
  },
  vote(state, actor, { pick }, ctx) {
    if (state.phase !== 'vote' || actor.isScreen) return;
    if (!votersOf(state, ctx).includes(actor.id)) return;
    const a = state.shown.find((x) => x.key === pick);
    if (!a) return;
    if (isAuthor(a, actor.id)) { ctx.fail('You can not vote for your own answer.'); return; }
    state.votes[actor.id] = pick;
    // In About You the round is scored once everyone voted AND the star
    // picked a favorite. If the star never picks, the vote timer (or the
    // host's Next) still ends the vote.
    if (state.mode === 'aboutyou') {
      if (state.starPick !== null && allVoted(state, ctx)) scoreRound(state, ctx);
    } else if (allVoted(state, ctx)) scoreRound(state, ctx);
  },
  // About You only: the star picks their favorite answer (+200 bonus).
  // Changeable until the votes are counted.
  starPick(state, actor, { pick }, ctx) {
    if (state.mode !== 'aboutyou' || state.phase !== 'vote' || actor.isScreen) return;
    if (actor.id !== state.star) return;
    if (!state.shown.some((x) => x.key === pick)) return;
    state.starPick = pick;
    if (allVoted(state, ctx)) scoreRound(state, ctx);
  },
  // host/TV: throw the current item out and draw a new one (bad question?
  // skip it live). Skipped items never come back this game.
  skip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase !== 'write') return;
    ctx.clearTimer('fb');
    state.timerEnds = null;
    if (state.mode === 'trivia') {
      state.skipped.push(state.q);
      state.q = drawQuestion(state);
    } else if (state.mode === 'aboutyou') {
      if (state.promptObj) state.skippedPrompts.push(state.promptObj.id);
      state.promptObj = drawPrompt(state);
      state.prompt = fill(state.promptObj.text, state.names[state.star]);
    } else {
      state.skippedWords.push(state.word.id);
      state.word = drawWord(state);
    }
    state.lies = {};
    state.step += 1;
    timer(state, ctx, state.writeTime, (st, c) => finishWrite(st, c));
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'write') finishWrite(state, ctx);
    else if (state.phase === 'vote') scoreRound(state, ctx);
    else if (state.phase === 'reveal') nextRound(state, ctx);
  }
};

// Test bots: write a stock line, vote for the truth sometimes and a random
// other entry the rest of the time, never their own. In About You the star
// picks a random favorite instead of voting.
const BOT_LIES = [
  'Definitely the moon', 'A haunted toaster', 'Three raccoons in a trench coat', 'The void, probably',
  'Grandma\'s secret recipe', 'Free pizza', 'A goose with a knife', 'Exactly three bees',
  'Not again, Kevin', 'A suspicious amount of glitter', 'Probably taxes', 'The last slice of pizza',
  'A cursed sock puppet', 'My therapist knows why', 'The Wi-Fi password', 'A raccoon with a knife',
  'A haunted Roomba', 'The floor is lava', 'Vibes', 'A cursed USB cable',
  'The ghost in the walls', 'A haunted vending machine', 'The raccoon mafia', 'A very cursed burrito',
  'A clown in the vents', 'A sad clown', "Mom's meatloaf", 'Crocs with socks',
  'A strongly worded letter', 'The divorce lawyer\'s business card', 'Whatever the raccoons want',
  'Their secret third fridge', 'A collection of 47 traffic cones', 'Definitely not my fault'
];
const BOT_LINES = [
  'Their secret third fridge', 'A collection of 47 traffic cones', 'Definitely the couch cushions',
  'Three raccoons in a trench coat', 'A haunted air fryer', 'Whatever the raccoons want',
  'Their browser history, but worse', 'A cursed sock puppet', 'The void, probably',
  'Grandma\'s secret recipe', 'Free pizza', 'A goose with a knife', 'Exactly three bees',
  'Not again, Kevin', 'A suspicious amount of glitter', 'Their ex\'s new boyfriend',
  'A very disappointed grandma', 'The last slice of pizza', 'A forbidden snack',
  'My therapist knows why', 'A divorce lawyer\'s business card', 'The Wi-Fi password',
  'A raccoon with a knife', 'A haunted Roomba', 'The floor is lava', 'Vibes',
  'A cursed USB cable', 'The ghost in the walls', 'A suspiciously specific dream',
  'A haunted vending machine', 'The raccoon mafia', 'A very cursed burrito',
  'My own reflection, judging me', 'A clown in the vents', 'The last person you\'d expect',
  'A sad clown', 'Probably taxes', 'Mom\'s meatloaf', 'A strongly worded letter',
  'Crocs with socks', 'A haunted toaster', 'Definitely not my fault'
];
const BOT_FAKES = [
  'The sound a kettle makes just before it boils.',
  'A folk dance from the north of England.',
  'A small coin once used to pay ferrymen.',
  'The first course of a medieval banquet.',
  'A knot used by sailors to tie two ropes together.',
  'A unit of measurement for the weight of spices.',
  'A game played with stones on a beach at low tide.',
  'The smell of rain on hot pavement in summer.',
  'A tool for mending fishing nets.',
  'A dance performed at weddings in the north.',
  'A breed of dog from the Scottish Highlands.',
  'A traditional dish served with butter at harvest festivals.',
  'A unit equal to roughly three handspans.',
  'A charm worn by sailors for good luck.',
  'A measure for the depth of wells.',
  'A young animal, before it grows its adult coat.'
];
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function bot(state, pid, ctx) {
  if (state.phase === 'write' && writersOf(state, ctx).includes(pid) && state.lies[pid] === undefined) {
    if (state.mode === 'aboutyou') return { type: 'lie', text: anyOf(BOT_LINES) };
    if (state.mode === 'definitions') {
      // Fakes must not contain the word itself or match the true definition.
      const ok = BOT_FAKES.filter((f) => !norm(f).includes(norm(state.word.word)) && norm(f) !== norm(state.word.definition));
      return { type: 'lie', text: ok.length ? anyOf(ok) : 'Definitely not that.' };
    }
    // Trivia: never hand the bot a lie that matches the truth (it would be dropped).
    let text = anyOf(BOT_LIES);
    for (let i = 0; i < 10 && isTruth(state, text); i++) text = anyOf(BOT_LIES);
    return { type: 'lie', text };
  }
  if (state.phase === 'vote') {
    if (state.mode === 'aboutyou') {
      if (pid === state.star && state.starPick === null && state.shown.length) {
        return { type: 'starPick', pick: anyOf(state.shown).key };
      }
      if (pid !== state.star && state.votes[pid] === undefined) {
        const opts = state.shown.filter((a) => !isAuthor(a, pid));
        if (opts.length) return { type: 'vote', pick: anyOf(opts).key };
      }
    } else if (state.votes[pid] === undefined) {
      const truth = state.shown.find((a) => a.truth);
      const others = state.shown.filter((a) => !isAuthor(a, pid));
      if (truth && Math.random() < 0.4) return { type: 'vote', pick: truth.key };
      if (others.length) return { type: 'vote', pick: anyOf(others).key };
    }
  }
  if (state.phase === 'reveal' && ctx && ctx.actor && ctx.actor.isController && ctx.actor.id === pid &&
      Date.now() - (state.revealedAt || 0) > 1200) {
    return { type: 'next' };
  }
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.scores[p.id] === undefined) state.scores[p.id] = 0;
  // Late joiners get a turn as the About You star too.
  if (state.order && !state.order.includes(p.id)) state.order.push(p.id);
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  // The server calls this before removing the leaver from ctx.players, so
  // work on a copy of ctx without them (timers set from here still get a
  // fresh ctx when they fire).
  ctx = Object.assign({}, ctx, { players: ctx.players.filter((p) => p.id !== pid) });
  // Their vote never counts: discard it.
  delete state.votes[pid];
  if (state.phase === 'write') {
    // The star left mid-round: skip to the next round (new star, new mode).
    if (state.mode === 'aboutyou' && pid === state.star) { state.round += 1; startRound(state, ctx); return; }
    delete state.lies[pid];
    if (writersOf(state, ctx).every((x) => state.lies[x] !== undefined)) finishWrite(state, ctx);
    return;
  }
  if (state.phase === 'vote') {
    // The star left mid-vote: score without the favorite bonus.
    if (state.mode === 'aboutyou' && pid === state.star) { state.starPick = null; scoreRound(state, ctx); return; }
    // In About You the star's pick is still waited for.
    if (state.mode === 'aboutyou' && state.starPick === null) return;
    if (allVoted(state, ctx)) scoreRound(state, ctx);
  }
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const revealed = state.phase === 'reveal' || state.phase === 'over';
  const showChoices = state.phase === 'vote' || revealed;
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
  const v = {
    phase: state.phase, step: state.step,
    round: state.round, rounds: state.rounds,
    mode: state.mode, modes: state.modes.slice(),
    category: state.category, writeTime: state.writeTime, voteTime: state.voteTime,
    q: state.q ? { text: state.q.question, category: state.q.category, hint: state.q.hint } : null,
    star: state.star ? P(state.star) : null,
    prompt: state.prompt || null,
    word: state.word ? { word: state.word.word, category: state.word.category } : null,
    starPicked: state.starPick !== null,
    // Lies/answers/fakes stay anonymous until the reveal: no author id
    // before then, and the truth is not marked until the reveal either.
    choices: showChoices ? state.shown.map((a) => ({
      key: a.key, text: a.text,
      author: revealed && a.pid ? P(a.pid) : null,
      authors: revealed ? authorsOf(a).map(P) : null,
      truth: revealed ? a.truth : null,
      votes: revealed && state.result ? (state.result.counts[a.key] || 0) : null,
      pts: revealed && state.result ? (state.result.pts[a.key] || 0) : null,
      starPick: revealed ? state.starPick === a.key : false,
      votedBy: revealed ? Object.keys(state.votes).filter((pid) => state.votes[pid] === a.key).map((pid) => P(pid)) : null
    })) : null,
    truthKey: revealed && state.result ? state.result.truthKey : null,
    writers: writersOf(state, ctx).map((pid) => Object.assign(P(pid), { done: state.lies[pid] !== undefined })),
    voted: Object.keys(state.votes).length,
    voters: votersOf(state, ctx).length,
    lastPts: revealed ? state.lastPts : {},
    history: state.history.map((h) => ({
      round: h.round, mode: h.mode, star: h.star ? P(h.star) : null, starPick: h.starPick, q: h.q,
      choices: h.choices.map((a) => ({ key: a.key, author: a.pid ? P(a.pid) : null, text: a.text, truth: a.truth, votes: a.votes, pts: a.pts, starPick: a.starPick })),
      truthKey: h.truthKey
    })),
    winners: state.winners ? state.winners.map(P) : null,
    // One award for the whole night, picked in finish() from the per-round
    // best lies. Null until the game is over.
    bestLie: state.bestLie ? Object.assign({}, state.bestLie, { author: state.bestLie.author ? P(state.bestLie.author) : null }) : null,
    scores: board,
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    const isStar = viewer.id === state.star;
    const myLie = (state.shown || []).find((a) => isAuthor(a, viewer.id));
    v.me = {
      star: isStar,
      writer: writersOf(state, ctx).includes(viewer.id),
      voter: votersOf(state, ctx).includes(viewer.id) && (state.phase !== 'vote' || canVote(state, viewer.id)),
      lie: state.lies[viewer.id] || null,
      // Which pile entry is mine (null if my entry was dropped as a dupe of
      // the truth or another entry). Sent as a key so the phone can disable
      // it without ever learning which entry is the truth.
      lieKey: myLie ? myLie.key : null,
      vote: state.votes[viewer.id] || null,
      // Only the star sees their own pick before the reveal.
      starPick: isStar || revealed ? state.starPick : null,
      score: state.scores[viewer.id] || 0,
      lastPts: revealed ? (state.lastPts[viewer.id] || 0) : 0
    };
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

// A phone that has been off for a while (server.js asks every few seconds). The round stops waiting
// on it: once everyone still here has written (or voted), it moves on, like the host's Next. Their
// seat, their points and anything they already sent are kept.
function autoSkip(state, pid, ctx) {
  const here = (x) => ctx.players.some((p) => p.id === x && p.connected);
  if (state.phase === 'write') {
    if (state.lies[pid] !== undefined || (state.mode === 'aboutyou' && pid === state.star)) return false;
    const ws = writersOf(state, ctx);
    if (!ws.length || !ws.every((x) => state.lies[x] !== undefined)) return false;
    finishWrite(state, ctx);
    return true;
  }
  if (state.phase === 'vote') {
    if (!allVoted(state, ctx)) return false;
    if (state.mode === 'aboutyou') {
      const starAway = pid === state.star && state.starPick === null;
      const voterAway = pid !== state.star && state.votes[pid] === undefined && canVote(state, pid);
      if (!starAway && !voterAway) return false;
      if (!starAway && state.starPick === null && here(state.star)) return false; // the star is still picking
    } else if (state.votes[pid] !== undefined || !canVote(state, pid)) return false;
    scoreRound(state, ctx);
    return true;
  }
  return false;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot, BOT_LIES, BOT_LINES, BOT_FAKES, TRUTH_PTS, FOOL_PTS, VOTE_PTS, STAR_BONUS, MODES };
