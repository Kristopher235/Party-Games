// Mind Match (formerly Just One): cooperative word guessing. One player guesses, everyone else writes
// a one-word clue. Identical clues (and clues that ARE the word) are cancelled
// before the guesser sees them. One guess, one point if right, out of 13 rounds.
const { shuffle, maxBy } = require('./_util');

const meta = {
  id: 'justone',
  name: 'Mind Match',
  emoji: '🧠',
  tagline: 'One-word clues. Same clue? Gone. Can the guesser find the word?',
  desc: 'One player guesses a secret word. Everyone else writes one one-word clue, but identical clues are cancelled before the guesser sees them.',
  min: 3,
  max: 12,
  color: '#b0413e',
  howTo: [
    'One player is the guesser and does not see the secret word.',
    'Everyone else writes one one-word clue on their phone.',
    'If two people write the same clue, both clues vanish.',
    'The guesser gets one guess. Right is a point for the whole team.'
  ]
};

const settings = [
  { key: 'mode', label: 'Mode', type: 'select', default: 'coop', options: [
    { value: 'coop', label: 'Cooperative (one team)' },
    { value: 'teams-same', label: 'Teams — same word' },
    { value: 'teams-diff', label: 'Teams — different words' }
  ], help: 'Teams: two teams take turns, each with its own guesser and clues. Same word means both teams guess the same word in a round.' },
  { key: 'difficulty', label: 'Word difficulty', type: 'select', default: 'standard', options: [
    { value: 'standard', label: 'Standard' }, { value: 'hard', label: 'Hard' }, { value: 'mixed', label: 'Mixed' }
  ], help: 'Hard words are more specific, including specific people and places. In Teams mode, Standard uses Mixed words.' },
  { key: 'rounds', label: 'Rounds', type: 'select', default: 13, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 13, label: '13 rounds (standard)' }
  ] },
  { key: 'clueTime', label: 'Time to write clues', type: 'select', default: 0, options: [
    { value: 0, label: 'No limit' }, { value: 60, label: '60 seconds' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }
  ] },
  { key: 'customWords', label: 'Your secret words', type: 'words', default: '', maxLength: 4000,
    placeholder: 'Pizza\nGuitar\nKris', help: 'One word per line. Mixed into the pack.' }
];

// Word bank lives in games/data/justone-words.js now — shared with Password.
const { words: WORDS, hardWords: HARD_WORDS_LIST } = require('./data/justone-words');

// The reveal moves on by itself after a short look (the host can skip sooner).
const REVEAL_MS = 8000;
// While clues are being written, check now and then for a clue-giver whose
// phone dropped (the server only tells games about players who leave).
const POLL_MS = 3000;

function wordPool(s) {
  const custom = String(s.customWords || '').split(/[\n,;]+/).map((x) => x.trim()).filter((x) => x && x.length <= 24 && !/\s/.test(x));
  const base = WORDS.slice();
  const hard = HARD_WORDS_LIST.filter((w) => !base.some((b) => norm(b) === norm(w)));
  const diff = String(s.difficulty || 'standard');
  const teamsMode = String(s.mode || 'coop').indexOf('teams') === 0;
  // Teams mode is meant to be harder: Standard falls back to Mixed there.
  let pool;
  if (diff === 'hard') pool = hard;
  else if (diff === 'mixed' || (teamsMode && diff === 'standard')) pool = base.concat(hard);
  else pool = base;
  return [...new Set(pool.concat(custom))];
}
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cleanWord = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 24);

// Levenshtein distance, for close-guess routing. Small helper, no dependencies.
function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}
function isClose(guess, word) {
  const g = norm(guess), w = norm(word);
  if (!g || !w || g === w) return false;
  if (lev(g, w) <= 2) return true;
  // Singular / plural: cooking vs cook is the prefix rule below, but cat/cats too.
  if (g === w + 's' || w === g + 's' || g === w + 'es' || w === g + 'es') return true;
  const shorter = g.length < w.length ? g : w, longer = g.length < w.length ? w : g;
  return shorter.length >= 4 && longer.indexOf(shorter) === 0;
}

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('j');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('j', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function setup(ctx, prev) {
  const s = ctx.settings;
  const rounds = Number(s.rounds) || 13;
  const mode = String(s.mode || 'coop');
  const teamsMode = mode.indexOf('teams') === 0;
  const ids = shuffle(ctx.players.map((p) => p.id));
  const order = [];
  for (let i = 0; order.length < rounds; i++) order.push(ids[i % ids.length]);
  // Teams: split by shuffled join order, alternating, so teams are balanced.
  // Rematch keeps the finished game's teams instead.
  let teams = null;
  if (teamsMode) {
    teams = keepTeams(prev, ctx.players.map((p) => p.id)) || freshTeams(ids);
  }
  const state = {
    phase: 'clue', round: 1, rounds, order, mode, teamsMode, teams, teamTurn: 0, roundWord: null,
    pool: wordPool(s), deck: [], used: [],
    names: {}, colors: {}, scores: {},
    guesser: null, clueGivers: [], word: null,
    clues: {}, shown: [], cancelled: [],
    guess: null, guessSpoken: false, correct: null,
    history: [], winners: null, score: 0,
    timerEnds: null, step: 1, revealedAt: 0
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; state.scores[p.id] = 0; });
  startRound(state, ctx);
  return state;
}
// Teams split: shuffled ids, alternating, so teams are balanced.
function freshTeams(ids) {
  const a = [], b = [];
  ids.forEach((id, i) => { (i % 2 === 0 ? a : b).push(id); });
  return [
    { name: 'Team A', ids: a, order: shuffle(a.slice()), nextIdx: 0, score: 0 },
    { name: 'Team B', ids: b, order: shuffle(b.slice()), nextIdx: 0, score: 0 }
  ];
}

// Rematch teams: the previous game's split, for players still in the room.
// Newcomers join the smaller team. Null when a team would end up empty.
function keepTeams(prev, ids) {
  if (!prev || !Array.isArray(prev.teams) || prev.teams.length !== 2) return null;
  const teams = prev.teams.map((t) => ({ name: t.name, ids: (t.ids || []).filter((id) => ids.includes(id)), order: [], nextIdx: 0, score: 0 }));
  ids.forEach((id) => {
    if (!teams.some((t) => t.ids.includes(id))) (teams[0].ids.length <= teams[1].ids.length ? teams[0] : teams[1]).ids.push(id);
  });
  if (!teams[0].ids.length || !teams[1].ids.length) return null;
  teams.forEach((t) => { t.order = shuffle(t.ids.slice()); });
  return teams;
}
function currentTeam(state) {
  return state.teamsMode && state.teams ? state.teams[state.teamTurn] : null;
}

function drawWord(state) {
  if (!state.deck.length) state.deck = shuffle(state.pool.filter((w) => !state.used.includes(w)).length ? state.pool.filter((w) => !state.used.includes(w)) : state.pool);
  const w = state.deck.pop();
  state.used.push(w);
  return w;
}
function clueGivers(state, ctx) { return state.clueGivers.filter((pid) => ctx.players.some((p) => p.id === pid)); }
function connectedGivers(state, ctx) { return clueGivers(state, ctx).filter((pid) => { const p = ctx.players.find((x) => x.id === pid); return p && p.connected; }); }

function startRound(state, ctx) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  if (state.teamsMode) {
    const team = currentTeam(state);
    if (!team || !team.ids.length) { nextRound(state, ctx); return; }
    // Skip guessers who have left, rotating within this team.
    state.guesser = null;
    let guard = 0;
    while (guard++ < team.order.length + 1) {
      const cand = team.order[team.nextIdx % team.order.length];
      team.nextIdx += 1;
      if (ctx.players.some((p) => p.id === cand)) { state.guesser = cand; break; }
    }
    if (!state.guesser) { nextRound(state, ctx); return; }
    state.clueGivers = team.ids.filter((pid) => pid !== state.guesser && ctx.players.some((p) => p.id === pid));
    // Same word: both teams guess the round word. Different words: draw a fresh one per turn.
    if (state.mode === 'teams-same') {
      if (state.teamTurn === 0) state.roundWord = drawWord(state);
      state.word = state.roundWord;
    } else {
      state.word = drawWord(state);
    }
  } else {
    // Skip guessers who have left.
    while (state.round <= state.rounds && !ctx.players.some((p) => p.id === state.order[state.round - 1])) state.round += 1;
    if (state.round > state.rounds) { finish(state, ctx); return; }
    state.guesser = state.order[state.round - 1];
    state.clueGivers = ctx.players.map((p) => p.id).filter((pid) => pid !== state.guesser);
    state.word = drawWord(state);
  }
  state.clues = {};
  state.shown = [];
  state.cancelled = [];
  state.guess = null;
  state.guessSpoken = false;
  state.correct = null;
  state.phase = 'clue';
  state.step += 1;
  // A team of one has no clue-givers: skip straight to guessing with no clues.
  if (state.teamsMode && state.clueGivers.length === 0) { finishClues(state, ctx); return; }
  timer(state, ctx, Number(ctx.settings.clueTime) || 0, (st, c) => finishClues(st, c));
}

// Someone is waiting on the last clues: if every clue-giver still here has sent
// one, show the clues instead of waiting on a phone that dropped.
function poll(state, ctx) {
  ctx.setTimer('jpoll', POLL_MS, (st, c) => {
    if (st.phase !== 'clue') return;
    if (connectedGivers(st, c).every((pid) => st.clues[pid] !== undefined)) { finishClues(st, c); return; }
    poll(st, c);
  });
}
function finishClues(state, ctx) {
  if (state.phase !== 'clue') return;
  ctx.clearTimer('j');
  ctx.clearTimer('jpoll');
  state.timerEnds = null;
  // Blank for anyone who ran out of time.
  clueGivers(state, ctx).forEach((pid) => { if (state.clues[pid] === undefined) state.clues[pid] = ''; });
  const entries = Object.keys(state.clues)
    .filter((pid) => state.clues[pid])
    .map((pid) => ({ pid, text: state.clues[pid] }));
  const counts = {};
  entries.forEach((e) => { const n = norm(e.text); counts[n] = (counts[n] || 0) + 1; });
  state.shown = [];
  state.cancelled = [];
  entries.forEach((e) => {
    if (norm(e.text) === norm(state.word)) state.cancelled.push(Object.assign(e, { reason: 'word' }));
    else if (counts[norm(e.text)] > 1) state.cancelled.push(Object.assign(e, { reason: 'duplicate' }));
    else state.shown.push(e);
  });
  state.phase = 'guess';
  state.step += 1;
}

function finishGuess(state, ctx, correct, guessText) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  state.guess = guessText;
  state.correct = !!correct;
  if (state.correct) {
    state.score += 1;
    if (state.teamsMode && currentTeam(state)) currentTeam(state).score += 1;
  }
  state.history.push({
    round: state.round, guesser: state.guesser, word: state.word,
    shown: state.shown.slice(), cancelled: state.cancelled.slice(),
    guess: state.guess, correct: state.correct,
    team: state.teamsMode && currentTeam(state) ? currentTeam(state).name : null
  });
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.nextAt = state.revealedAt + REVEAL_MS;
  state.step += 1;
  // No countdown chip for this one (the Next button fills up instead).
  ctx.clearTimer('j');
  ctx.setTimer('j', REVEAL_MS, (st, c) => { if (st.phase === 'reveal') nextRound(st, c); });
}

function nextRound(state, ctx) {
  if (state.phase !== 'reveal' && state.phase !== 'clue' && state.phase !== 'guess' && state.phase !== 'confirm') return;
  ctx.clearTimer('j');
  ctx.clearTimer('jpoll');
  state.timerEnds = null;
  state.nextAt = null;
  if (state.teamsMode) {
    // Each round is one turn per team: Team A, then Team B, then the next round.
    if (state.teamTurn === 0) { state.teamTurn = 1; startRound(state, ctx); return; }
    state.teamTurn = 0;
  }
  if (state.round >= state.rounds) finish(state, ctx);
  else { state.round += 1; startRound(state, ctx); }
}

function rating(score, rounds) {
  const pct = rounds ? score / rounds : 0;
  if (pct >= 1) return 'Perfect game! The room reads minds.';
  if (pct >= 0.8) return 'Amazing! Almost perfect.';
  if (pct >= 0.6) return 'Great teamwork!';
  if (pct >= 0.4) return 'Not bad. The clues need work.';
  if (pct >= 0.2) return 'Rough night. Try weirder clues.';
  return 'Total disaster. But funny, probably.';
}

// Game-over stats, computed only from the round history the game already
// keeps: each round's guesser, word, shown and cancelled clues, guess and
// whether it was right.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const stats = [];
  let bestMoment = null;
  const correct = state.history.filter((h) => h.correct).length;
  if (state.history.length) stats.push({ label: 'Words guessed', value: correct + ' of ' + state.history.length });
  const guesserWins = {};
  state.history.forEach((h) => { if (h.correct) guesserWins[h.guesser] = (guesserWins[h.guesser] || 0) + 1; });
  const topGuesser = maxBy(Object.keys(guesserWins), (pid) => guesserWins[pid]);
  if (topGuesser && guesserWins[topGuesser] > 1) stats.push({ label: 'Best guesser', value: name(topGuesser) + ' · ' + guesserWins[topGuesser] + ' right' });
  // Best clue: a shown clue from a correct round — the round with the
  // fewest shown clues is the sharpest hint of the night.
  let bestClue = null;
  state.history.forEach((h) => {
    if (!h.correct || !h.shown.length) return;
    if (!bestClue || h.shown.length < bestClue.h.shown.length) bestClue = { h, clue: h.shown[0] };
  });
  if (bestClue) {
    stats.push({ label: 'Best clue', value: '“' + bestClue.clue.text + '” → ' + bestClue.h.word });
    bestMoment = '“' + bestClue.clue.text + '” led ' + name(bestClue.h.guesser) + ' straight to ' + bestClue.h.word + '.';
  }
  const cancelled = {};
  state.history.forEach((h) => { (h.cancelled || []).forEach((c) => { cancelled[c.pid] = (cancelled[c.pid] || 0) + 1; }); });
  const cxTop = maxBy(Object.keys(cancelled), (pid) => cancelled[pid]);
  if (cxTop && cancelled[cxTop] >= 2) stats.push({ label: 'Most clues cancelled', value: name(cxTop) + ' · ' + cancelled[cxTop] });
  return { stats, bestMoment };
}

function finish(state, ctx) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  if (state.teamsMode && state.teams) {
    const [a, b] = state.teams;
    state.rating = a.score === b.score ? 'It is a tie! ' + a.score + ' — ' + b.score
      : (a.score > b.score ? a.name : b.name) + ' wins! ' + a.score + ' — ' + b.score;
    const winTeam = a.score === b.score ? null : (a.score > b.score ? a : b);
    state.winners = winTeam ? winTeam.ids.slice() : [];
    if (winTeam) ctx.win(state.winners);
    return;
  }
  state.rating = rating(state.score, state.rounds);
  // Cooperative: a good team game counts as a session win for everyone.
  if (state.score >= Math.ceil(state.rounds / 2)) {
    state.winners = ctx.players.map((p) => p.id);
    ctx.win(state.winners);
  } else state.winners = [];
}

const actions = {
  clue(state, actor, { text }, ctx) {
    if (state.phase !== 'clue') return;
    if (!state.clueGivers.includes(actor.id)) return;
    const t = cleanWord(text);
    if (!t) ctx.fail('Write a one-word clue.');
    if (/\s/.test(t)) ctx.fail('One word only. No spaces.');
    if (!/^[A-Za-z][A-Za-z'-]*$/.test(t)) ctx.fail('One word, letters only.');
    const first = !Object.keys(state.clues).length;
    state.clues[actor.id] = t;
    if (connectedGivers(state, ctx).every((pid) => state.clues[pid] !== undefined)) finishClues(state, ctx);
    else if (first) poll(state, ctx);
  },
  guess(state, actor, { text, spoken }, ctx) {
    if (state.phase !== 'guess' || actor.id !== state.guesser) return;
    if (spoken) {
      // Guesser said it out loud. The room (host/TV) judges it with Correct / Wrong.
      state.guessSpoken = true;
      state.phase = 'confirm';
      state.step += 1;
      return;
    }
    const t = cleanWord(text);
    if (!t) ctx.fail('Type your guess, or tap "I said it out loud".');
    if (norm(t) === norm(state.word)) { finishGuess(state, ctx, true, t); return; }
    // Close guess: do not auto-accept or auto-reject. Send it to the host to judge,
    // same as a spoken guess. "cook" vs "cooking" lands here, not as a wrong answer.
    if (isClose(t, state.word)) {
      state.guess = t;
      state.guessSpoken = false;
      state.phase = 'confirm';
      state.step += 1;
      return;
    }
    finishGuess(state, ctx, false, t);
  },
  confirm(state, actor, { correct }, ctx) {
    if (state.phase !== 'confirm' || !actor.isController) return;
    finishGuess(state, ctx, !!correct, state.guess || '(said out loud)');
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'clue') finishClues(state, ctx);
    else if (state.phase === 'guess') finishGuess(state, ctx, false, '(gave up)');
    else if (state.phase === 'confirm') finishGuess(state, ctx, false, state.guess || '(said out loud)');
    else if (state.phase === 'reveal') nextRound(state, ctx);
  }
};

// Test bots: clue-givers write a stock one-word clue, the guesser usually knows the word.
const BOT_CLUES = ['Big', 'Fun', 'Thing', 'Round', 'Sweet', 'Loud', 'Soft', 'Fast', 'Old', 'Happy', 'Green', 'Yummy', 'Scary', 'Tiny', 'Bright', 'Silly', 'Warm', 'Cold', 'Shiny', 'Sneaky'];
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function bot(state, pid, ctx) {
  if (state.phase === 'clue' && state.clueGivers.includes(pid) && state.clues[pid] === undefined) {
    return { type: 'clue', text: anyOf(BOT_CLUES) };
  }
  if (state.phase === 'guess' && pid === state.guesser) {
    return Math.random() < 0.6 ? { type: 'guess', text: state.word } : { type: 'guess', text: 'Zebra' };
  }
  // Confirm phase: bots never judge. If this bot is the host, skip past it with
  // Next (counts as wrong) so a bot-only game cannot stall in confirm.
  if (state.phase === 'confirm' && ctx && ctx.actor && ctx.actor.isController && ctx.actor.id === pid) {
    return { type: 'next' };
  }
  if (state.phase === 'reveal' && pid === state.guesser && Date.now() - (state.revealedAt || 0) > 2500) {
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
  // Co-op: hand the leaver's future turns as guesser to the players still
  // here, so the game keeps all its rounds (and a fair rating).
  if (!state.teamsMode && Array.isArray(state.order)) {
    const here = ctx.players.map((p) => p.id).filter((x) => x !== pid);
    const count = {};
    here.forEach((x) => { count[x] = state.order.filter((o) => o === x).length; });
    for (let i = state.round; i < state.order.length && here.length; i++) {
      if (state.order[i] !== pid) continue;
      // Whoever has had the fewest turns, but not the same person twice in a row.
      const ok = here.filter((x) => here.length < 3 || (x !== state.order[i - 1] && x !== state.order[i + 1]));
      const cand = (ok.length ? ok : here).slice().sort((a, b) => count[a] - count[b])[0];
      count[cand] += 1;
      state.order[i] = cand;
    }
  }
  if (pid === state.guesser) {
    // Co-op, mid-round: the same round starts over with someone else guessing (a new word),
    // so no round is lost. After the reveal, or in teams, just move on.
    if (!state.teamsMode && state.phase !== 'reveal') {
      const here = ctx.players.map((p) => p.id).filter((x) => x !== pid);
      if (here.length) {
        // Whoever has the fewest turns left to guess, not the next guesser.
        const next = state.order[state.round];
        const turns = (x) => state.order.filter((o) => o === x).length;
        const ok = here.filter((x) => here.length < 2 || x !== next);
        state.order[state.round - 1] = ok.sort((a, b) => turns(a) - turns(b))[0] || here[0];
        startRound(state, ctx); return;
      }
    }
    nextRound(state, ctx); return;
  }
  if (state.phase === 'clue' && state.clueGivers.includes(pid)) {
    delete state.clues[pid];
    // The server calls this before removing the leaver from ctx.players,
    // so exclude them here — do not wait on someone who is already gone.
    const rest = connectedGivers(state, ctx).filter((x) => x !== pid);
    if (rest.every((x) => state.clues[x] !== undefined)) finishClues(state, ctx);
  }
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const isGuesser = viewer.id === state.guesser;
  const isGiver = state.clueGivers.includes(viewer.id);
  const givers = clueGivers(state, ctx).map((pid) => Object.assign(P(pid), {
    done: state.clues[pid] !== undefined,
    clue: (state.phase === 'reveal' || state.phase === 'over') ? (state.clues[pid] || '') : null
  }));
  const board = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), { score: state.scores[pid] }))
    .sort((a, b) => b.score - a.score);
  const team = currentTeam(state);
  const v = {
    phase: state.phase, step: state.step,
    round: state.round, rounds: state.rounds,
    mode: state.mode || 'coop', teamsMode: !!state.teamsMode,
    teams: state.teams ? state.teams.map((t) => ({ name: t.name, score: t.score, ids: t.ids.slice() })) : null,
    currentTeam: team ? team.name : null,
    guesser: state.guesser ? P(state.guesser) : null,
    givers,
    // The secret word is only ever sent to clue-givers, never to the TV or the guesser.
    word: isGiver && (state.phase === 'clue') ? state.word : null,
    shown: (state.phase === 'guess' || state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over')
      ? state.shown.map((e) => Object.assign({}, e, P(e.pid))) : null,
    cancelled: (state.phase === 'reveal' || state.phase === 'over')
      ? state.cancelled.map((e) => Object.assign({}, e, P(e.pid))) : null,
    // Count only (no text) so the guesser learns how many clues vanished, not what they were.
    cancelledCount: (state.phase === 'guess' || state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over')
      ? state.cancelled.length : 0,
    guess: (state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over') ? state.guess : null,
    guessSpoken: !!state.guessSpoken,
    correct: (state.phase === 'reveal' || state.phase === 'over') ? state.correct : null,
    revealWord: (state.phase === 'reveal' || state.phase === 'over') ? state.word : null,
    score: state.score,
    history: state.history.map((h) => ({ round: h.round, guesser: P(h.guesser), word: h.word, guess: h.guess, correct: h.correct })),
    winners: state.winners || null,
    rating: state.rating || null,
    // Reveal timing: when it opened, and when the next round starts by itself.
    revealAt: state.phase === 'reveal' ? state.revealedAt : null,
    nextAt: state.phase === 'reveal' ? (state.nextAt || null) : null,
    scores: board,
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    const myTeam = state.teams ? state.teams.find((t) => t.ids.includes(viewer.id)) : null;
    v.me = {
      guesser: isGuesser,
      giver: isGiver,
      clue: state.clues[viewer.id] || null,
      word: v.word,
      score: state.score,
      team: myTeam ? myTeam.name : null,
      myTeamScore: myTeam ? myTeam.score : null
    };
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, bot };
