// Mind Match (formerly Just One): cooperative word guessing. One player guesses, everyone else writes
// a one-word clue. Identical clues (and clues that ARE the word) are cancelled
// before the guesser sees them. One guess, one point if right, out of 13 rounds.
// Official penalty (Cooperative): a wrong guess also throws out the next card.
// A pass loses only the current card.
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
    'If two people write the same clue (plurals count as the same), both clues vanish.',
    'The guesser gets one guess. Right is a point for the whole team.',
    'A wrong guess loses this card and the next one. Not sure? Pass to lose only this card.'
  ]
};

const settings = [
  { key: 'mode', label: 'Mode', type: 'select', default: 'coop', options: [
    { value: 'coop', label: 'Cooperative (one team)' },
    { value: 'teams-same', label: 'Teams: same word' },
    { value: 'teams-diff', label: 'Teams: different words' }
  ], help: 'Teams: two teams take turns, each with its own guesser and clues. Same word: alternate guesses until one team gets it, or both teams miss twice.' },
  { key: 'difficulty', label: 'Word difficulty', type: 'select', default: 'standard', options: [
    { value: 'standard', label: 'Standard' }, { value: 'hard', label: 'Hard' }, { value: 'mixed', label: 'Mixed' }
  ], help: 'Hard words are more specific, including specific people and places. In Teams mode, Standard uses Mixed words.' },
  { key: 'rounds', label: 'Rounds', type: 'select', default: 13, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 13, label: '13 rounds (standard)' }
  ] },
  { key: 'clueTime', label: 'Time to write clues', type: 'select', default: 90, options: [
    { value: 0, label: 'No limit' }, { value: 60, label: '60 seconds' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }
  ], help: 'With a time limit the guesser also gets up to 60 seconds to guess. Out of time counts as a pass.' },
  { key: 'customWords', label: 'Your secret words', type: 'words', default: '', maxLength: 4000,
    placeholder: 'Pizza\nGuitar\nKris', help: 'One word per line. Mixed into the pack.' },
  { key: 'look', label: 'Look', short: 'Look', type: 'select', live: true, default: 'warm', options: [
    { value: 'warm', label: 'Warm (cream and red)' },
    { value: 'night', label: 'Night Sky (stars and gold)' },
    { value: 'garden', label: 'Garden (sage and rose)' }
  ], help: 'Colors and fonts on the TV and phones. Same game.' }
];

// Word bank lives in games/data/justone-words.js now — shared with Password.
const { words: WORDS, hardWords: HARD_WORDS_LIST } = require('./data/justone-words');

// Reveal screen: about 2 s of staged reveal, then a few seconds to read it
// (the host can skip sooner).
const REVEAL_MS = 8000;
// Guess phase: with a clue time limit on, the guesser gets this long too.
// Running out counts as a pass (only this card is lost), so one quiet phone
// never stalls the room. "No limit" keeps the guess open (the host can skip).
const GUESS_SECS = 60;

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
// Word-family key: plurals and simple endings fold together, so "Kitten" and
// "Kittens" (or "Cat" and "Cats") count as the same clue.
function stem(t) {
  let w = String(t || '').toLowerCase().replace(/[^a-z]/g, '');
  if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
  else if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  return w;
}
// A clue that is a form of the secret word: same family ("Cats" for "Cat"),
// or a compound built on it ("Firetruck", "Bonfire" for "Fire"). "Start" for
// "Star" is fine: only a whole extra word (3+ letters) makes a compound.
function isWordForm(clue, word) {
  const c = norm(clue), w = norm(word);
  if (!c || !w) return false;
  if (c === w || stem(c) === stem(w)) return true;
  if (w.length < 3 || c.length < w.length + 3) return false;
  return c.startsWith(w) || c.endsWith(w);
}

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
  let mode = String(s.mode || 'coop');
  // Teams need 2 per team, or one team guesses blind every turn. Below 4
  // players, play Cooperative and say so on the screens.
  let modeNote = null;
  if (mode.indexOf('teams') === 0 && ctx.players.length < 4) { mode = 'coop'; modeNote = 'Teams need 4 players, so this game is Cooperative.'; }
  const teamsMode = mode.indexOf('teams') === 0;
  const ids = shuffle(ctx.players.map((p) => p.id));
  // Teams: split by shuffled join order, alternating, so teams are balanced.
  // Rematch keeps the finished game's teams instead.
  let teams = null;
  if (teamsMode) {
    teams = keepTeams(prev, ctx.players.map((p) => p.id)) || freshTeams(ids);
  }
  const state = {
    phase: 'clue', round: 1, rounds, mode, teamsMode, teams, teamTurn: 0, roundWord: null, modeNote,
    // Cooperative guesser rotation: the next person after the last guesser,
    // so a leaver's turns pass to whoever is still here. gone = left the game.
    rotation: ids.slice(), lastGuesser: null, gone: [],
    pool: wordPool(s), deck: [], used: [],
    names: {}, colors: {}, scores: {},
    guesser: null, clueGivers: [], word: null,
    clues: {}, shown: [], cancelled: [],
    guess: null, guessSpoken: false, correct: null, passed: false, lostNext: false,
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
// Still in the game: in the room and not marked as left (playerLeft runs
// before the server removes them from ctx.players).
function present(state, ctx, pid) { return !(state.gone || []).includes(pid) && ctx.players.some((p) => p.id === pid); }
function clueGivers(state, ctx) { return state.clueGivers.filter((pid) => present(state, ctx, pid)); }
function connectedGivers(state, ctx) { return clueGivers(state, ctx).filter((pid) => { const p = ctx.players.find((x) => x.id === pid); return p && p.connected; }); }

// Each side gets at most two attempts. Keep its guesser fixed for this
// word: promoting one of their clue-givers would give away the answer.
const SAME_ATTEMPTS = 4;
function startRound(state, ctx) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  if (state.teamsMode) {
    const team = currentTeam(state);
    if (state.mode === 'teams-same' && !state.roundWord) {
      if (state.teams.some((t) => !t.ids.some((pid) => present(state, ctx, pid)))) { finish(state, ctx); return; }
      state.roundWord = drawWord(state);
      state.sameGuessers = [null, null];
      state.sameAttempts = 0;
    }
    if (!team || !team.ids.length) { nextRound(state, ctx); return; }
    const fixed = state.mode === 'teams-same' ? state.sameGuessers[state.teamTurn] : null;
    if (fixed && !present(state, ctx, fixed)) { abandonSameWord(state, ctx); return; }
    state.guesser = fixed;
    let guard = 0;
    while (!state.guesser && guard++ < team.order.length + 1) {
      const cand = team.order[team.nextIdx % team.order.length];
      team.nextIdx += 1;
      if (present(state, ctx, cand)) { state.guesser = cand; break; }
    }
    if (!state.guesser) {
      if (state.mode === 'teams-same') abandonSameWord(state, ctx);
      else nextRound(state, ctx);
      return;
    }
    state.clueGivers = team.ids.filter((pid) => pid !== state.guesser && present(state, ctx, pid));
    // Same word: both teams guess the round word. Different words: draw a fresh one per turn.
    if (state.mode === 'teams-same') {
      state.sameGuessers[state.teamTurn] = state.guesser;
      state.word = state.roundWord;
    } else {
      state.word = drawWord(state);
    }
  } else {
    // Next guesser in the rotation who is still here. Every round is played.
    const rot = state.rotation;
    const start = rot.indexOf(state.lastGuesser);
    state.guesser = null;
    for (let i = 1; i <= rot.length; i++) {
      const cand = rot[(start + i + rot.length) % rot.length];
      if (present(state, ctx, cand)) { state.guesser = cand; break; }
    }
    if (!state.guesser) { finish(state, ctx); return; }
    state.lastGuesser = state.guesser;
    state.clueGivers = ctx.players.map((p) => p.id).filter((pid) => pid !== state.guesser && present(state, ctx, pid));
    state.word = drawWord(state);
  }
  state.clues = {};
  state.shown = [];
  state.cancelled = [];
  state.guess = null;
  state.guessSpoken = false;
  state.correct = null;
  state.passed = false;
  state.phase = 'clue';
  state.step += 1;
  // A team of one has no clue-givers: skip straight to guessing with no clues.
  if (state.teamsMode && state.clueGivers.length === 0) { finishClues(state, ctx); return; }
  timer(state, ctx, Number(ctx.settings.clueTime) || 0, (st, c) => finishClues(st, c));
}

function finishClues(state, ctx) {
  if (state.phase !== 'clue') return;
  ctx.clearTimer('j');
  state.timerEnds = null;
  // Blank for anyone who ran out of time.
  clueGivers(state, ctx).forEach((pid) => { if (state.clues[pid] === undefined) state.clues[pid] = ''; });
  const entries = Object.keys(state.clues)
    .filter((pid) => state.clues[pid])
    .map((pid) => ({ pid, text: state.clues[pid] }));
  // Same clue = same word family ("Kitten" and "Kittens" cancel each other).
  const counts = {};
  entries.forEach((e) => { const n = stem(e.text); counts[n] = (counts[n] || 0) + 1; });
  state.shown = [];
  state.cancelled = [];
  entries.forEach((e) => {
    if (isWordForm(e.text, state.word)) state.cancelled.push(Object.assign(e, { reason: 'word' }));
    else if (counts[stem(e.text)] > 1) state.cancelled.push(Object.assign(e, { reason: 'duplicate' }));
    else state.shown.push(e);
  });
  state.phase = 'guess';
  state.step += 1;
  const clueSecs = Number(ctx.settings.clueTime) || 0;
  timer(state, ctx, clueSecs ? Math.min(GUESS_SECS, clueSecs) : 0, (st, c) => {
    if (st.phase === 'guess') finishGuess(st, c, false, '(out of time)', true);
  });
}

// passed: the guesser passed (or never guessed). That loses only this card.
// A wrong guess in Cooperative also throws out the next card (official rule),
// unless this was the last card. Teams keep their turns even.
function finishGuess(state, ctx, correct, guessText, passed) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  state.guess = guessText;
  state.correct = !!correct;
  state.passed = !correct && !!passed;
  state.lostNext = !correct && !passed && !state.teamsMode && state.round < state.rounds;
  if (state.correct) {
    state.score += 1;
    if (state.teamsMode && currentTeam(state)) currentTeam(state).score += 1;
  }
  const same = state.mode === 'teams-same';
  if (same) state.sameAttempts += 1;
  // Unsolved attempts must never disclose the secret later, including history.
  state.history.push({
    round: state.round, guesser: state.guesser, word: same && !correct ? null : state.word,
    shown: state.shown.slice(), cancelled: state.cancelled.slice(),
    guess: state.guess, correct: state.correct, passed: state.passed, lostNext: state.lostNext,
    team: state.teamsMode && currentTeam(state) ? currentTeam(state).name : null
  });
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  const revealMs = same && !correct ? Math.min(REVEAL_MS, 3500) : REVEAL_MS;
  state.nextAt = state.revealedAt + revealMs;
  state.step += 1;
  // No countdown chip for this one (the Next button fills up instead).
  ctx.setTimer('j', revealMs, (st, c) => { if (st.phase === 'reveal') nextRound(st, c); });
}

function abandonSameWord(state, ctx) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  state.nextAt = null;
  state.roundWord = null;
  state.word = null;
  state.shown = [];
  state.cancelled = [];
  state.clues = {};
  state.guess = null;
  state.correct = null;
  state.guesser = null;
  state.clueGivers = [];
  state.round += 1;
  state.teamTurn = (state.round - 1) % 2;
  startRound(state, ctx);
}

function nextRound(state, ctx) {
  if (state.phase !== 'reveal' && state.phase !== 'clue' && state.phase !== 'guess' && state.phase !== 'confirm') return;
  ctx.clearTimer('j');
  state.timerEnds = null;
  state.nextAt = null;
  if (state.mode === 'teams-same') {
    if (!state.correct && state.sameAttempts < SAME_ATTEMPTS) {
      state.teamTurn = 1 - state.teamTurn;
      startRound(state, ctx);
    } else if (state.round >= state.rounds) {
      finish(state, ctx);
    } else {
      abandonSameWord(state, ctx);
    }
    return;
  }
  if (state.teamsMode) {
    // Each round is one turn per team: Team A, then Team B, then the next round.
    if (state.teamTurn === 0) { state.teamTurn = 1; startRound(state, ctx); return; }
    state.teamTurn = 0;
  }
  // A wrong guess threw out the next card: skip its round.
  const lost = state.lostNext ? 1 : 0;
  state.lostNext = false;
  if (state.round + lost >= state.rounds) finish(state, ctx);
  else { state.round += 1 + lost; startRound(state, ctx); }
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
  const wordsPlayed = state.mode === 'teams-same' ? new Set(state.history.map((h) => h.round)).size : state.history.length;
  if (wordsPlayed) stats.push({ label: 'Words guessed', value: correct + ' of ' + wordsPlayed });
  const lostCards = state.history.filter((h) => h.lostNext).length;
  if (lostCards) stats.push({ label: 'Cards lost to wrong guesses', value: String(lostCards) });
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
    state.rating = a.score === b.score ? 'It is a tie! ' + a.score + ' to ' + b.score
      : (a.score > b.score ? a.name : b.name) + ' wins! ' + a.score + ' to ' + b.score;
    const winTeam = a.score === b.score ? null : (a.score > b.score ? a : b);
    state.winners = winTeam ? winTeam.ids.filter((pid) => present(state, ctx, pid)) : [];
    if (winTeam) ctx.win(state.winners);
    return;
  }
  state.rating = rating(state.score, state.rounds);
  // Cooperative: a good team game counts as a session win for everyone.
  if (state.score >= Math.ceil(state.rounds / 2)) {
    state.winners = ctx.players.map((p) => p.id).filter((pid) => present(state, ctx, pid));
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
    state.clues[actor.id] = t;
    if (connectedGivers(state, ctx).every((pid) => state.clues[pid] !== undefined)) finishClues(state, ctx);
  },
  guess(state, actor, { text, spoken }, ctx) {
    if (state.phase !== 'guess' || actor.id !== state.guesser) return;
    if (spoken) {
      // Guesser said it out loud. The room (host/TV) judges it with Correct / Wrong.
      state.guessSpoken = true;
      ctx.clearTimer('j'); state.timerEnds = null;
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
      ctx.clearTimer('j'); state.timerEnds = null;
      state.phase = 'confirm';
      state.step += 1;
      return;
    }
    finishGuess(state, ctx, false, t);
  },
  confirm(state, actor, { correct }, ctx) {
    if (state.phase !== 'confirm') return;
    // The host/TV judges, and so can any clue-giver on their phone (they see the
    // word there), in every mode. A host who is the guesser never leaves the round stuck,
    // and in TV mode nobody has to walk over to the TV. The guesser never judges.
    const judge = (actor.isController && actor.id !== state.guesser) || actor.isScreen ||
      (actor.id !== state.guesser && clueGivers(state, ctx).includes(actor.id));
    if (!judge) return;
    finishGuess(state, ctx, !!correct, state.guess || '(said out loud)');
  },
  // The guesser passes: only this card is lost.
  pass(state, actor, msg, ctx) {
    if (state.phase !== 'guess' || actor.id !== state.guesser) return;
    finishGuess(state, ctx, false, '(passed)', true);
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'clue') finishClues(state, ctx);
    else if (state.phase === 'guess') finishGuess(state, ctx, false, '(passed)', true);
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
  if (state.gone) state.gone = state.gone.filter((x) => x !== p.id);
  // Late joiners play: Teams puts them on the smaller team (clue next turn,
  // guess when their turn comes); Cooperative adds them to the guesser rotation.
  if (state.teamsMode && state.teams) {
    if (!state.teams.some((t) => t.ids.includes(p.id))) {
      const t = state.teams[0].ids.length <= state.teams[1].ids.length ? state.teams[0] : state.teams[1];
      t.ids.push(p.id);
      // Next in line on their team, so they guess soon.
      const at = t.order.length ? t.nextIdx % t.order.length : 0;
      t.order.splice(at, 0, p.id);
      t.nextIdx = at;
    }
  } else if (state.rotation && !state.rotation.includes(p.id)) {
    // Just after the current guesser, so they get a turn even in a short game.
    const at = state.rotation.indexOf(state.lastGuesser) + 1;
    state.rotation.splice(at, 0, p.id);
  }
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  if (!state.gone) state.gone = [];
  if (!state.gone.includes(pid)) state.gone.push(pid);
  if (pid === state.guesser) {
    if (state.phase === 'reveal') return; // the round is done; the reveal timer moves on
    // Replay the round with the next guesser (new word), so no round is lost.
    // Teams, same word, second team: its clue-givers saw the word, so that turn is skipped.
    if (state.mode === 'teams-same') { abandonSameWord(state, ctx); return; }
    startRound(state, ctx);
    return;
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
  const same = state.mode === 'teams-same';
  const sameUnsolved = same && state.correct !== true;
  const myTeam = state.teams ? state.teams.find((t) => t.ids.includes(viewer.id)) : null;
  // TV and opposing phones cannot peek at clues or guesses while the shared
  // word is unresolved. Even the active guesser cannot see cancelled clues.
  const hideLive = sameUnsolved && (viewer.isScreen || myTeam !== currentTeam(state));
  const sameMiss = sameUnsolved && state.phase === 'reveal';
  const givers = clueGivers(state, ctx).map((pid) => Object.assign(P(pid), {
    done: state.clues[pid] !== undefined,
    clue: (state.phase === 'reveal' || state.phase === 'over') && !hideLive && !sameUnsolved ? (state.clues[pid] || '') : null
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
    // Clue-givers get it again while a close guess waits, so they can judge it.
    word: isGiver && !isGuesser && (state.phase === 'clue' || state.phase === 'confirm') ? state.word : null,
    shown: (state.phase === 'guess' || state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over') && !hideLive
      ? state.shown.map((e) => Object.assign({}, e, P(e.pid))) : null,
    cancelled: (state.phase === 'reveal' || state.phase === 'over') && !hideLive && !sameUnsolved
      ? state.cancelled.map((e) => Object.assign({}, e, P(e.pid))) : null,
    // Set while Team A's clues/word are kept from this screen (Teams, same word).
    sameHidden: hideLive && state.phase !== 'clue',
    sameMiss,
    sameWordOutOfTries: sameMiss && state.sameAttempts >= SAME_ATTEMPTS,
    shownCount: (state.phase === 'guess' || state.phase === 'confirm' || state.phase === 'reveal') ? state.shown.length : 0,
    // Count only (no text) so the guesser learns how many clues vanished, not what they were.
    cancelledCount: (state.phase === 'guess' || state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over')
      ? state.cancelled.length : 0,
    guess: (state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over') && !hideLive ? state.guess : null,
    guessSpoken: !!state.guessSpoken,
    correct: (state.phase === 'reveal' || state.phase === 'over') ? state.correct : null,
    // Reveal: a pass loses only this card; a wrong guess also loses the next one.
    passed: state.phase === 'reveal' ? !!state.passed : false,
    lostNext: state.phase === 'reveal' ? !!state.lostNext : false,
    revealWord: (state.phase === 'reveal' || state.phase === 'over') && !hideLive && !sameUnsolved ? state.word : null,
    modeNote: state.round === 1 ? (state.modeNote || null) : null,
    score: state.score,
    history: state.history.map((h) => {
      const masked = same && (h.word === null || (sameUnsolved && h.round === state.round));
      return { round: h.round, guesser: P(h.guesser), word: masked ? null : h.word, guess: masked ? null : h.guess, correct: h.correct };
    }),
    winners: state.winners || null,
    rating: state.rating || null,
    // Reveal timing: when it opened, and when the next round starts by itself.
    revealAt: state.phase === 'reveal' ? state.revealedAt : null,
    nextAt: state.phase === 'reveal' ? (state.nextAt || null) : null,
    scores: board,
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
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

// A phone that has been away a while. Clue phase: if everyone still connected
// has written and this player is among the missing, show the clues (they get
// no clue, as at time-up). Guess phase: if they are the guesser, the round ends
// as a pass, like the host's "Guesser passes". Nothing else waits on one phone.
function autoSkip(state, pid, ctx) {
  if (state.phase === 'clue') {
    if (!state.clueGivers.includes(pid) || state.clues[pid] !== undefined) return false;
    if (!connectedGivers(state, ctx).every((x) => state.clues[x] !== undefined)) return false;
    finishClues(state, ctx);
    return true;
  }
  if (state.phase === 'guess' && pid === state.guesser) {
    finishGuess(state, ctx, false, '(no guess)', true);
    return true;
  }
  return false;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot };
