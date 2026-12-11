// Chameleon: everyone knows the secret word except the Chameleon. Give a clue, find the faker.
const { shuffle, pick, selList, maxBy } = require('./_util');
const TOPICS = require('./data/chameleon-topics');

const meta = {
  id: 'chameleon',
  name: 'Chameleon',
  emoji: '🦎',
  tagline: 'Everyone knows the secret word. Except the Chameleon.',
  desc: 'One player is secretly the Chameleon. Give a one-word clue that proves you know the secret word, then vote out the faker.',
  min: 3,
  max: 10,
  color: '#22b573',
  howTo: [
    'Everyone sees the topic card with 16 words.',
    'Your phone shows the secret word. The Chameleon only sees the topic.',
    'Take turns giving one clue. Not too obvious, not too vague.',
    'Vote for the Chameleon. If caught, they get one guess at the word.'
  ]
};

// Clues work both ways in every mode: on your turn you type the word, or tap "I said it out loud".
const settings = [
  { key: 'pack', label: 'Topics', type: 'multi', default: ['classic', 'pop'], tv: true, options: [
    { value: 'classic', label: 'Classic' },
    { value: 'pop', label: 'Pop culture' }, { value: 'custom', label: 'Only my topics' }
  ], help: 'Tick any combination. Your topics are always mixed in, unless you tick Only my topics on its own.' },
  { key: 'customTopics', label: 'Your topics', type: 'words', default: '', maxLength: 4000,
    placeholder: 'Pizza Toppings: Pepperoni, Mushroom, Olives, Ham, Pineapple, Onion, Peppers, Sausage',
    help: 'One topic per line: Topic name, a colon, then 8 to 16 words separated by commas.' },
  { key: 'clueTime', label: 'Time per clue', short: 'Clue time', type: 'select', default: 45, options: [
    { value: 0, label: 'No limit' }, { value: 20, label: '20 seconds' }, { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' },
    { value: 60, label: '1 minute' }
  ] },
  { key: 'discussTime', label: 'Discussion before voting', short: 'Discussion', type: 'select', default: 60, options: [
    { value: 0, label: 'Host starts the vote' }, { value: 30, label: '30 seconds' }, { value: 60, label: '1 minute' },
    { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }
  ] },
  { key: 'target', label: 'Points to win', short: 'First to', type: 'select', default: 5, tv: true, options: [
    { value: 3, label: '3 (short)' }, { value: 5, label: '5' }, { value: 7, label: '7' }, { value: 10, label: '10 (long)' }
  ] },
  { key: 'ties', label: 'Tied vote', short: 'Ties', type: 'select', default: 'revote', options: [
    { value: 'revote', label: 'Revote between the tied players' }, { value: 'escape', label: 'The Chameleon escapes' }
  ] },
  { key: 'look', label: 'Look', short: 'Look', type: 'select', live: true, default: 'jungle', tv: true, options: [
    { value: 'jungle', label: 'Jungle Sun' }, { value: 'night', label: 'Night Jungle' }, { value: 'paper', label: 'Paper Craft' }
  ], help: 'Same game, a different look on the TV and phones.' }
];

// Points (kept simple so Kris can tune them here)
const POINTS = { escaped: 2, caughtGuessed: 1, caughtFailedEach: 1 };
// Host reroll: how many times the topic can be redrawn in one round.
const REROLL_LIMIT = 2;
const COLS = ['A', 'B', 'C', 'D'];
const coord = (i) => COLS[i % 4] + (Math.floor(i / 4) + 1);

function parseCustom(text) {
  const out = [];
  String(text || '').split('\n').forEach((line) => {
    const m = line.match(/^\s*([^:]{1,30}):(.+)$/);
    if (!m) return;
    const words = [...new Set(m[2].split(',').map((w) => w.trim().replace(/\s+/g, ' ')).filter((w) => w && w.length <= 24))].slice(0, 16);
    if (words.length >= 8) out.push({ name: m[1].trim(), pack: 'custom', words });
  });
  return out;
}
const PACKS = ['classic', 'pop', 'custom'];
function topicPool(s) {
  const custom = parseCustom(s.customTopics);
  // Tick any combination. Your topics are always mixed in, unless Only my
  // topics is ticked on its own — then the pool is custom only.
  const sel = selList(s.pack, PACKS, ['classic', 'pop']);
  if (sel.length === 1 && sel[0] === 'custom' && custom.length) return custom;
  // "Only my topics" with nothing typed yet: fall back to the built-in
  // packs instead of an empty pool (pick() of [] would crash the round).
  const use = (sel.length === 1 && sel[0] === 'custom') ? ['classic', 'pop'] : sel;
  const base = TOPICS.filter((t) => use.includes(t.pack));
  return base.concat(custom);
}

function setup(ctx) {
  const state = {
    round: 0, phase: 'reveal', scores: {}, names: {}, colors: {},
    usedTopics: [], target: Number(ctx.settings.target) || 5,
    winners: null, history: [], prevBoard: null
  };
  ctx.players.forEach((p) => { state.scores[p.id] = 0; state.names[p.id] = p.name; state.colors[p.id] = p.color; });
  newRound(state, ctx);
  return state;
}

// Draw a topic the room has not seen yet. excludeName (the topic being
// rerolled away) is never drawn again, even when the pool is exhausted and
// usedTopics has to be forgotten. Returns null only if the pool holds a
// single topic and it is the one being excluded.
function drawTopic(state, ctx, excludeName) {
  const pool = topicPool(ctx.settings);
  let options = pool.filter((t) => !state.usedTopics.includes(t.name) && t.name !== excludeName);
  if (!options.length) {
    state.usedTopics = excludeName ? [excludeName] : [];
    options = pool.filter((t) => t.name !== excludeName);
  }
  if (!options.length) return null;
  const topic = pick(options);
  state.usedTopics.push(topic.name);
  return topic;
}

function newRound(state, ctx) {
  const topic = drawTopic(state, ctx);
  // More than 10 here (late joiners): whoever sat out last round plays first, the rest are drawn at random.
  const pickMax = (ids) => {
    if (ids.length <= meta.max) return ids;
    const sat = state.satOut || [];
    const chosen = sat.filter((pid) => ids.includes(pid)).concat(shuffle(ids.filter((pid) => !sat.includes(pid)))).slice(0, meta.max);
    return ids.filter((pid) => chosen.includes(pid));
  };
  const all = ctx.players.map((p) => p.id);
  const participants = pickMax(ctx.players.filter((p) => p.connected !== false).map((p) => p.id));
  // fall back to everyone if too many are away
  const people = participants.length >= meta.min ? participants : pickMax(all);
  state.satOut = all.filter((pid) => !people.includes(pid));
  people.forEach((pid) => { if (state.scores[pid] === undefined) state.scores[pid] = 0; });
  state.round += 1;
  // Snapshot the standings before this round starts, so the scoreboard
  // after the round can show rank movement vs the previous round. Round 1
  // has no previous standings, so prevBoard stays null until round 2.
  if (state.round > 1) state.prevBoard = standings(state);
  state.topic = { name: topic.name, words: topic.words.slice() };
  state.secret = Math.floor(Math.random() * topic.words.length);
  state.rerolls = 0;
  state.participants = people;
  state.chameleon = pick(people);
  // turn order goes round the table from a random first player (so going first says nothing about you)
  const start = Math.floor(Math.random() * people.length);
  state.order = people.slice(start).concat(people.slice(0, start));
  state.turn = 0;
  state.clues = {};
  state.ready = {};
  state.votes = {};
  state.abstain = {};
  state.candidates = null;
  state.revote = false;
  state.revoteNext = false;
  state.tally = null;
  state.accused = null;
  state.guess = null;
  state.outcome = null;
  state.roundPoints = {};
  state.phase = 'reveal';
  state.timerEnds = null;
  ctx.clearTimer('phase');
}

const ACCUSE_SECS = 8;
// Nobody waits forever on one slow phone: once more than half the round has seen their card (or voted),
// the rest get this long, then the clues start (or the votes are counted without them).
const LAST_SECS = 20;
// The caught Chameleon gets this long to guess the word, then it counts as a miss.
const GUESS_SECS = 30;
// The round result (who it was, points) shows this long, then the next round deals itself.
const RESULT_SECS = 7;
function setPhaseTimer(state, ctx, secs, fn) {
  ctx.clearTimer('phase');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('phase', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function startClues(state, ctx) {
  state.phase = 'clues';
  state.turn = 0;
  skipGone(state, ctx);
  clueTimer(state, ctx);
}
function clueTimer(state, ctx) {
  const secs = Number(ctx.settings.clueTime) || 0;
  setPhaseTimer(state, ctx, secs, (st, c) => {
    if (st.phase !== 'clues') return;
    const pid = st.order[st.turn];
    if (pid && !st.clues[pid]) st.clues[pid] = { text: '', skipped: true };
    nextClue(st, c);
  });
}
function skipGone(state) {
  while (state.turn < state.order.length && !state.participants.includes(state.order[state.turn])) state.turn += 1;
}
function nextClue(state, ctx) {
  state.turn += 1;
  skipGone(state);
  if (state.turn >= state.order.length) startDiscuss(state, ctx);
  else clueTimer(state, ctx);
}
function startDiscuss(state, ctx) {
  state.phase = 'discuss';
  const secs = Number(ctx.settings.discussTime) || 0;
  setPhaseTimer(state, ctx, secs, (st, c) => { if (st.phase === 'discuss') startVote(st, c); });
}
function startVote(state, ctx, candidates) {
  state.phase = 'vote';
  state.votes = {};
  state.abstain = {};
  state.candidates = candidates || null;
  state.revote = !!candidates;
  state.revoteNext = false;
  ctx.clearTimer('phase');
  state.timerEnds = null;
}
function voters(state) { return state.participants; }
// Starts the "the rest get LAST_SECS" clock in reveal and vote, once more than half are done. Never restarts it.
function holdout(state, ctx) {
  if (state.timerEnds) return;
  const ids = state.participants;
  if (state.phase === 'reveal') {
    if (ids.filter((pid) => state.ready[pid]).length * 2 > ids.length) {
      setPhaseTimer(state, ctx, LAST_SECS, (st, c) => { if (st.phase === 'reveal') startClues(st, c); });
    }
  } else if (state.phase === 'vote') {
    if (ids.filter((pid) => state.votes[pid] || (state.abstain || {})[pid]).length * 2 > ids.length) {
      setPhaseTimer(state, ctx, LAST_SECS, (st, c) => { if (st.phase === 'vote') tally(st, c); });
    }
  }
}
// Everyone who can vote has voted (or was counted as done after their phone stayed away).
function allVoted(state) { return voters(state).every((pid) => state.votes[pid] || (state.abstain || {})[pid]); }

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

function tally(state, ctx) {
  const counts = {};
  Object.values(state.votes).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
  // Nobody voted at all: no accusation, the Chameleon slips away.
  if (!Object.keys(state.votes).length) {
    state.tally = { counts, votes: {}, top: [] };
    state.phase = 'accuse';
    state.accused = null;
    setPhaseTimer(state, ctx, 5, (st, c) => finishRound(st, c, 'tie'));
    return;
  }
  const max = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter((k) => counts[k] === max);
  state.tally = { counts, votes: Object.assign({}, state.votes), top };
  state.phase = 'accuse';
  if (top.length > 1) {
    if (ctx.settings.ties === 'revote' && !state.revote) {
      state.accused = null;
      state.revoteNext = true; // screens say "vote again", not "nobody is out"
      setPhaseTimer(state, ctx, 5, (st, c) => startVote(st, c, top));
    } else {
      state.accused = null;
      setPhaseTimer(state, ctx, 5, (st, c) => finishRound(st, c, 'tie'));
    }
    return;
  }
  accuse(state, ctx, top[0]);
}
function accuse(state, ctx, pid) {
  state.phase = 'accuse';
  state.accused = pid;
  // 8 s staged reveal on the TV and phones: accused, drumroll, verdict, (real Chameleon if wrong).
  state.accuseAt = Date.now();
  setPhaseTimer(state, ctx, ACCUSE_SECS, (st, c) => {
    if (st.accused === st.chameleon) {
      st.phase = 'guess';
      setPhaseTimer(st, c, GUESS_SECS, (s2, c2) => { if (s2.phase === 'guess') finishRound(s2, c2, 'failed'); });
    } else finishRound(st, c, 'wrong');
  });
}

function finishRound(state, ctx, why) {
  ctx.clearTimer('phase');
  state.timerEnds = null;
  const ch = state.chameleon;
  const pts = {};
  if (why === 'wrong' || why === 'tie' || why === 'left') {
    state.outcome = why === 'tie' ? 'tie' : why === 'left' ? 'left' : 'escaped';
    // The Chameleon left: the round is void, nobody scores (free points could end the game unplayed).
    if (why !== 'left') pts[ch] = POINTS.escaped;
  } else if (why === 'guessed') {
    state.outcome = 'guessed';
    pts[ch] = POINTS.caughtGuessed;
  } else {
    state.outcome = 'caught';
    state.participants.forEach((pid) => { if (pid !== ch) pts[pid] = POINTS.caughtFailedEach; });
  }
  Object.keys(pts).forEach((pid) => { state.scores[pid] = (state.scores[pid] || 0) + pts[pid]; });
  state.roundPoints = pts;
  state.history.push({ round: state.round, topic: state.topic.name, word: state.topic.words[state.secret], chameleon: ch, outcome: state.outcome });
  // Only players still in the room can win.
  const here = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid));
  const best = here.length ? Math.max(...here.map((pid) => state.scores[pid])) : 0;
  if (best >= state.target) {
    state.winners = here.filter((pid) => state.scores[pid] === best);
    state.phase = 'over';
    ctx.win(state.winners);
  } else {
    state.phase = 'result';
    setPhaseTimer(state, ctx, RESULT_SECS, (st, c) => { if (st.phase === 'result') newRound(st, c); });
  }
}

const actions = {
  ready(state, actor, msg, ctx) {
    if (state.phase !== 'reveal' || !state.participants.includes(actor.id)) return;
    state.ready[actor.id] = true;
    // everyone has seen their card: clues start by themselves
    if (state.participants.every((pid) => state.ready[pid])) startClues(state, ctx);
    else holdout(state, ctx);
  },
  // host/TV: everyone has seen their card
  startClues(state, actor, msg, ctx) {
    if (state.phase !== 'reveal' || !actor.isController) return;
    startClues(state, ctx);
  },
  // Your turn: { text } = typed clue, { spoken: true } = "I said it out loud". Either one moves the turn on.
  clue(state, actor, { text, spoken }, ctx) {
    if (state.phase !== 'clues' || state.order[state.turn] !== actor.id) return;
    if (spoken) {
      state.clues[actor.id] = { text: '', spoken: true };
      nextClue(state, ctx);
      return;
    }
    const t = String(text || '').trim().replace(/\s+/g, ' ');
    if (!t) ctx.fail('Type a clue, or tap "I said it out loud".');
    if (t.length > 24) ctx.fail('Keep it short: one word.');
    if (t.includes(' ')) ctx.fail('Just one word.');
    const secret = state.topic.words[state.secret].toLowerCase();
    // Only real players are blocked from saying the word. Blocking the Chameleon would leak it.
    if (actor.id !== state.chameleon && t.toLowerCase() === secret) ctx.fail('Your clue can not be the secret word itself.');
    state.clues[actor.id] = { text: t, spoken: false };
    nextClue(state, ctx);
  },
  // host/TV moves things along (someone forgot to tap, end discussion early)
  advance(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'reveal') startClues(state, ctx);
    else if (state.phase === 'clues') {
      // Same room: they most likely said it out loud. Phones only: it was skipped.
      const pid = state.order[state.turn];
      const room = ctx.mode === 'tv';
      if (pid && !state.clues[pid]) state.clues[pid] = { text: '', spoken: room, skipped: !room };
      nextClue(state, ctx);
    } else if (state.phase === 'discuss') startVote(state, ctx);
    // Vote can be counted with zero votes in: nobody accused, the Chameleon slips away.
    else if (state.phase === 'vote') tally(state, ctx);
    // The Chameleon is stalling on their guess: caught, and they failed to guess the word.
    else if (state.phase === 'guess') finishRound(state, ctx, 'failed');
  },
  vote(state, actor, { target }, ctx) {
    if (state.phase !== 'vote' || !voters(state).includes(actor.id)) return;
    if (target === actor.id) ctx.fail('You can not vote for yourself.');
    if (!state.participants.includes(target)) ctx.fail('That player is not in this round.');
    if (state.candidates && !state.candidates.includes(target)) ctx.fail('Pick one of the tied players.');
    state.votes[actor.id] = target;
    if (state.abstain) delete state.abstain[actor.id];
    if (allVoted(state)) tally(state, ctx);
    else holdout(state, ctx);
  },
  guess(state, actor, { index }, ctx) {
    if (state.phase !== 'guess' || actor.id !== state.chameleon) return;
    const i = Number(index);
    if (!(i >= 0 && i < state.topic.words.length)) return;
    state.guess = i;
    finishRound(state, ctx, i === state.secret ? 'guessed' : 'failed');
  },
  // Host/TV only, during reveal or discussion (before voting starts):
  // draw a fresh topic for this round. Same players, same Chameleon, same
  // scores, same round number — just a new card, so everyone re-checks
  // their phone from reveal. Capped at REROLL_LIMIT per round so it can
  // not be spammed, and the topic just rerolled away is never redrawn.
  reroll(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase !== 'reveal' && state.phase !== 'discuss') return;
    if ((state.rerolls || 0) >= REROLL_LIMIT) return;
    const topic = drawTopic(state, ctx, state.topic.name);
    if (!topic) { ctx.fail('No other topics left to reroll to.'); return; }
    state.topic = { name: topic.name, words: topic.words.slice() };
    state.secret = Math.floor(Math.random() * topic.words.length);
    state.rerolls = (state.rerolls || 0) + 1;
    state.clues = {};
    state.ready = {};
    state.votes = {};
    state.turn = 0;
    state.phase = 'reveal';
    state.timerEnds = null;
    ctx.clearTimer('phase');
  },
  nextRound(state, actor, msg, ctx) {
    if (state.phase !== 'result' || !actor.isController) return;
    newRound(state, ctx);
  }
};

function playerJoined(state, p) {
  state.names[p.id] = p.name;
  state.colors[p.id] = p.color;
  if (state.scores[p.id] === undefined) state.scores[p.id] = 0;
  // they join from the next round
}

function playerLeft(state, pid, ctx) {
  if (!state.participants || !state.participants.includes(pid)) return;
  if (state.phase === 'result' || state.phase === 'over') { state.participants = state.participants.filter((x) => x !== pid); return; }
  const wasTurn = state.phase === 'clues' && state.order[state.turn] === pid;
  state.participants = state.participants.filter((x) => x !== pid);
  delete state.votes[pid];
  delete state.ready[pid];
  if (state.abstain) delete state.abstain[pid];
  Object.keys(state.votes).forEach((v) => { if (state.votes[v] === pid) delete state.votes[v]; });
  if (pid === state.chameleon) { finishRound(state, ctx, 'left'); return; }
  if (state.candidates && state.candidates.includes(pid)) {
    state.candidates = state.candidates.filter((x) => x !== pid);
    // Revote and one of the tied players left: the other one was tied for most votes, so they stand accused.
    if (state.phase === 'vote' && state.candidates.length === 1 && state.participants.length >= 3) {
      const only = state.candidates[0];
      const counts = {};
      Object.values(state.votes).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
      state.tally = { counts, votes: Object.assign({}, state.votes), top: [only] };
      accuse(state, ctx, only);
      return;
    }
    if (!state.candidates.length) state.candidates = null;
  }
  if (state.participants.length < 3) {
    state.outcome = 'short';
    state.phase = 'result';
    state.roundPoints = {};
    setPhaseTimer(state, ctx, RESULT_SECS, (st, c) => { if (st.phase === 'result') newRound(st, c); });
    return;
  }
  // Everyone left has seen their card: clues start by themselves instead of
  // waiting on someone who is gone.
  if (state.phase === 'reveal' && state.participants.every((x) => state.ready[x])) { startClues(state, ctx); return; }
  if (wasTurn) { state.turn -= 1; nextClue(state, ctx); }
  if (state.phase === 'vote' && allVoted(state)) tally(state, ctx);
  else if (state.phase === 'reveal' || state.phase === 'vote') holdout(state, ctx);
}

// Dead phone (server calls this once a player has been away ~40 s). Acts only when the round is
// waiting on them: their card is counted as seen, their clue is skipped, their vote is left out,
// or (as the caught Chameleon) their guess is skipped, same as the host's buttons. They keep their seat.
function autoSkip(state, pid, ctx) {
  if (!state.participants || !state.participants.includes(pid)) return false;
  if (state.phase === 'reveal' && !state.ready[pid]) {
    state.ready[pid] = true;
    if (state.participants.every((x) => state.ready[x])) startClues(state, ctx);
    else holdout(state, ctx);
    return true;
  }
  if (state.phase === 'clues' && state.order[state.turn] === pid && !state.clues[pid]) {
    state.clues[pid] = { text: '', skipped: true };
    nextClue(state, ctx);
    return true;
  }
  if (state.phase === 'vote' && !state.votes[pid] && !(state.abstain || {})[pid]) {
    state.abstain = state.abstain || {};
    state.abstain[pid] = true;
    if (allVoted(state)) tally(state, ctx);
    else holdout(state, ctx);
    return true;
  }
  if (state.phase === 'guess' && pid === state.chameleon) {
    finishRound(state, ctx, 'failed');
    return true;
  }
  return false;
}

// Game-over stats, computed only from the round history the game already
// keeps: who was the Chameleon each round and how the round ended.
// (Who voted for whom is not kept in history, so there is no per-player
// "accusations correct" stat — only room-level caught/escaped counts.)
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const rounds = state.history.filter((h) => h.outcome !== 'left').length;
  const caught = state.history.filter((h) => h.outcome === 'caught' || h.outcome === 'guessed').length;
  const escaped = state.history.filter((h) => h.outcome === 'escaped' || h.outcome === 'tie').length;
  const stats = [];
  let bestMoment = null;
  if (rounds) stats.push({ label: 'Chameleon caught', value: caught + ' of ' + rounds + ' rounds' });
  const chamCount = {}, escCount = {};
  state.history.forEach((h) => {
    chamCount[h.chameleon] = (chamCount[h.chameleon] || 0) + 1;
    if (h.outcome === 'escaped' || h.outcome === 'tie') escCount[h.chameleon] = (escCount[h.chameleon] || 0) + 1;
  });
  const mostCham = maxBy(Object.keys(chamCount), (pid) => chamCount[pid]);
  if (mostCham && chamCount[mostCham] > 1) stats.push({ label: 'Most often Chameleon', value: name(mostCham) + ' · ' + chamCount[mostCham] + ' times' });
  const escTop = maxBy(Object.keys(escCount), (pid) => escCount[pid]);
  if (escTop) {
    stats.push({ label: 'Best escape artist', value: name(escTop) + ' · ' + escCount[escTop] + ' escape' + (escCount[escTop] === 1 ? '' : 's') });
    if (escCount[escTop] >= 2) bestMoment = name(escTop) + ' slipped away as the Chameleon ' + escCount[escTop] + ' times.';
  }
  if (!bestMoment && rounds) {
    bestMoment = caught >= escaped
      ? 'The room caught the Chameleon in ' + caught + ' of ' + rounds + ' rounds.'
      : 'The Chameleon escaped ' + escaped + ' of ' + rounds + ' rounds.';
  }
  return { stats, bestMoment };
}

function view(state, viewer, ctx) {
  const isPart = state.participants.includes(viewer.id);
  const amCh = isPart && viewer.id === state.chameleon;
  const done = state.phase === 'result' || state.phase === 'over';
  const showSecret = done || (isPart && !amCh);
  const revealVotes = state.phase === 'accuse' || state.phase === 'guess' || done;
  const players = state.participants.map((pid) => {
    const p = ctx.players.find((x) => x.id === pid);
    return {
      id: pid, name: state.names[pid], color: state.colors[pid], connected: p ? p.connected : false,
      score: state.scores[pid] || 0,
      clue: state.clues[pid] || null,
      ready: !!state.ready[pid],
      voted: !!state.votes[pid],
      votedFor: revealVotes && state.tally ? state.tally.votes[pid] || null : null,
      isChameleon: done ? pid === state.chameleon : undefined
    };
  });
  const scoreboard = Object.keys(state.scores).map((pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid], score: state.scores[pid], gained: (state.roundPoints || {})[pid] || 0 }))
    .filter((r) => ctx.players.some((p) => p.id === r.id))
    .sort((a, b) => b.score - a.score);
  // Per-round leaderboard: rank now, rank at the start of this round
  // (null on round 1 / for newcomers), and movement (positive = moved up).
  const rankList = scoreboard.map((e) => ({ id: e.id, score: e.score }));
  scoreboard.forEach((e) => {
    e.rank = rankOf(rankList, e.id);
    e.prevRank = state.prevBoard ? rankOf(state.prevBoard, e.id) : null;
    e.move = e.prevRank === null ? null : e.prevRank - e.rank;
  });
  const v = {
    phase: state.phase,
    round: state.round,
    target: state.target,
    topic: state.topic,
    secret: showSecret ? state.secret : null,
    secretWord: showSecret ? state.topic.words[state.secret] : null,
    secretCoord: showSecret ? coord(state.secret) : null,
    players,
    order: state.order.filter((pid) => state.participants.includes(pid)),
    current: state.phase === 'clues' ? state.order[state.turn] : null,
    candidates: state.candidates,
    revote: state.revote, revoteNext: !!state.revoteNext,
    votesIn: Object.keys(state.votes).length,
    votersCount: voters(state).filter((pid) => state.votes[pid] || !(state.abstain || {})[pid]).length,
    tally: revealVotes && state.tally ? { counts: state.tally.counts, top: state.tally.top } : null,
    accused: revealVotes ? state.accused : null,
    // The reveal plays out client-side from accuseAt; the round is decided either way, so everyone may know.
    accuseAt: state.phase === 'accuse' && state.accused ? state.accuseAt : null,
    verdict: state.phase === 'accuse' && state.accused
      ? { isCh: state.accused === state.chameleon, realCh: state.accused === state.chameleon ? null : state.chameleon } : null,
    chameleon: done || (state.phase === 'guess') ? state.chameleon : null,
    guess: done ? state.guess : null,
    outcome: done ? state.outcome : null,
    roundPoints: done ? state.roundPoints : null,
    scoreboard,
    winners: state.winners,
    timerEnds: state.timerEnds,
    canReroll: !!viewer.isController && (state.phase === 'reveal' || state.phase === 'discuss') && (state.rerolls || 0) < REROLL_LIMIT,
    rerollsLeft: REROLL_LIMIT - (state.rerolls || 0),
    now: Date.now(),
    me: isPart ? {
      chameleon: amCh,
      ready: !!state.ready[viewer.id],
      myTurn: state.phase === 'clues' && state.order[state.turn] === viewer.id,
      clue: state.clues[viewer.id] || null,
      vote: state.votes[viewer.id] || null,
      canGuess: state.phase === 'guess' && amCh
    } : null
  };
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

// Test bots (Test page only). One move per call. Bots may read the whole state.
const BOT_CLUES = ['Classic', 'Crunchy', 'Famous', 'Tiny', 'Loud', 'Sweet', 'Old', 'Fast', 'Shiny', 'Cozy', 'Wild', 'Spicy',
  'Round', 'Fancy', 'Messy', 'Cold', 'Sticky', 'Soft', 'Sharp', 'Bright', 'Summer', 'Weekend', 'Grandma', 'Ouch'];
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function bot(state, pid, ctx) {
  const inRound = state.participants && state.participants.includes(pid);
  const host = ctx && ctx.actor && ctx.actor.isController;
  switch (state.phase) {
    case 'reveal':
      return inRound && !state.ready[pid] ? { type: 'ready' } : null;
    case 'clues': {
      if (state.order[state.turn] !== pid) return null;
      // half say it out loud, half type a word
      if (Math.random() < 0.1) return { type: 'clue', spoken: true };
      const secret = state.topic.words[state.secret].toLowerCase();
      return { type: 'clue', text: anyOf(BOT_CLUES.filter((w) => w.toLowerCase() !== secret)) };
    }
    case 'discuss':
      return host ? { type: 'advance' } : null;
    case 'vote': {
      if (!inRound || state.votes[pid]) return null;
      const opts = (state.candidates || state.participants).filter((x) => x !== pid);
      if (!opts.length) return null;
      // players lean toward the real Chameleon so both outcomes happen
      const lean = pid !== state.chameleon && opts.includes(state.chameleon) && Math.random() < 0.55;
      return { type: 'vote', target: lean ? state.chameleon : anyOf(opts) };
    }
    case 'guess':
      return pid === state.chameleon ? { type: 'guess', index: Math.floor(Math.random() * state.topic.words.length) } : null;
    case 'result':
      return host ? { type: 'nextRound' } : null;
    default:
      return null;
  }
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot };
