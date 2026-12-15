// Quiplash: answer funny prompts on your phone, then the room votes head to head on the TV.
const { shuffle, selList, maxBy } = require('./_util');
const PROMPTS = require('./data/quiplash-prompts');

const meta = {
  id: 'quiplash',
  name: 'Quiplash',
  emoji: '💬',
  tagline: 'Funny prompts. Head to head answers. The room votes.',
  desc: 'Everyone answers two prompts on their phone. Answers face off on the TV and everyone votes for the funnier one.',
  min: 3,
  max: 12,
  color: '#9e2a2b',
  howTo: [
    'Answer two prompts on your phone. Be funny, be fast.',
    'Each prompt goes to two players. Their answers face off on the TV.',
    'Everyone else votes for the funnier one. Votes are points.',
    'Win every vote for a QUIPLASH bonus. Same answer? Jinx, nobody scores.'
  ]
};

const settings = [
  { key: 'pack', label: 'Prompts', type: 'multi', default: ['classic'], tv: true, options: [
    { value: 'classic', label: 'Classic' }, { value: 'spicy', label: 'Spicy (adults)' },
    { value: 'unhinged', label: 'Unhinged (very adult)' }, { value: 'custom', label: 'Only my prompts' }
  ], help: 'Tick any combination. Spicy is adult humor. Unhinged is the no-limits, Cards Against Humanity level stuff. Your own prompts are always mixed in, unless you tick Only my prompts on its own.' },
  { key: 'customPrompts', label: 'Your prompts', type: 'words', default: '', maxLength: 6000,
    placeholder: 'The worst thing to say at Kris\'s birthday', help: 'One prompt per line. Mixed into the pack, or used alone with "Only my prompts".' },
  { key: 'rounds', label: 'Rounds', type: 'select', default: 2, options: [
    { value: 1, label: '1 round + Last Lash' }, { value: 2, label: '2 rounds + Last Lash (standard)' }, { value: 3, label: '3 rounds + Last Lash' }
  ] },
  { key: 'lastLash', label: 'Last Lash final round', type: 'toggle', default: true, help: 'Everyone answers the same prompt, everyone votes.' },
  { key: 'answerTime', label: 'Time to answer', type: 'select', default: 90, options: [
    { value: 60, label: '60 seconds' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }, { value: 0, label: 'No limit' }
  ] },
  { key: 'voteTime', label: 'Time to vote', type: 'select', default: 20, options: [
    { value: 15, label: '15 seconds' }, { value: 20, label: '20 seconds' }, { value: 30, label: '30 seconds' }, { value: 0, label: 'No limit' }
  ] },
  { key: 'look', label: 'Look', type: 'select', live: true, default: 'club2', options: [
    { value: 'club2', label: 'Comedy Club: Brick' }, { value: 'club', label: 'Comedy Club: Velvet', hidden: true },
    { value: 'cartoon', label: 'Cartoon Stage' }, { value: 'comic', label: 'Comic Book', hidden: true }, { value: 'late', label: 'Late Night TV', hidden: true },
    { value: 'sticker', label: 'Sticker Bomb', hidden: true }, { value: 'dive', label: 'Dive Bar' }
  ], help: 'Colors and style of the TV and the phones. Same game.' }
];

const SAFETY = ['Nothing. Absolutely nothing.',
  'Probably taxes',
  'My browser history',
  'A sad clown',
  'Whatever Steve did',
  'Three raccoons in a trench coat',
  'Mom\'s meatloaf',
  'A strongly worded letter',
  'Vibes',
  'Crocs with socks',
  'A haunted toaster',
  'Definitely not my fault',
  'The void, probably',
  'A goose with a grudge',
  'My therapist knows why',
  'A cursed sock puppet',
  'Whatever the raccoons want',
  'A suspiciously quiet toddler',
  'The Wi-Fi password',
  'A divorce lawyer\'s business card',
  'My search history, again',
  'A clown in the vents',
  'The last slice of pizza',
  'A haunted Roomba',
  'Three bees in a trench coat',
  'A very disappointed grandma',
  'The floor is lava',
  'A raccoon with a knife',
  'My ex\'s new boyfriend',
  'A cursed USB cable',
  'The void stares back',
  'A suspicious amount of glitter',
  'My landlord\'s secret',
  'A haunted air fryer',
  'The raccoon union rep',
  'A forbidden snack',
  'My own reflection, judging me',
  'A cursed birthday clown',
  'The last person you\'d expect',
  'A very cursed burrito',
  'The ghost in the walls',
  'A suspiciously specific dream',
  'My browser history, but worse',
  'A haunted vending machine',
  'The raccoon mafia'];
const REVEAL_MS = 6000;
const SCORES_MS = 7000; // the scoreboard between rounds moves on by itself

const PACKS = ['classic', 'spicy', 'unhinged', 'custom'];
function promptPool(s) {
  const custom = String(s.customPrompts || '').split('\n').map((x) => x.trim()).filter((x) => x && x.length <= 140);
  // Tick any combination. Custom prompts are always mixed in, unless Only my
  // prompts is ticked on its own — then the pool is custom only.
  const sel = selList(s.pack, PACKS, ['classic']);
  // "Only my prompts" with nothing typed yet: fall through to the top-up
  // below (Classic) instead of an empty pool (undefined prompts).
  if (sel.length === 1 && sel[0] === 'custom' && custom.length) return [...new Set(custom)];
  let pool = [];
  if (sel.includes('classic')) pool = pool.concat(PROMPTS.classic);
  if (sel.includes('spicy')) pool = pool.concat(PROMPTS.spicy);
  if (sel.includes('unhinged')) pool = pool.concat(PROMPTS.unhinged);
  pool = pool.concat(custom);
  if (pool.length < 12) pool = pool.concat(sel.includes('spicy') || sel.includes('unhinged') ? PROMPTS.spicy : PROMPTS.classic);
  return [...new Set(pool)];
}
function draw(state, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (!state.deck.length) state.deck = shuffle(state.pool.filter((p) => !state.used.includes(p)).length ? state.pool.filter((p) => !state.used.includes(p)) : state.pool);
    const p = state.deck.pop();
    state.used.push(p);
    out.push(p);
  }
  return out;
}

function setup(ctx) {
  const s = ctx.settings;
  const state = {
    phase: 'answer', round: 1, rounds: Number(s.rounds) || 2, lastLash: s.lastLash !== false,
    pool: promptPool(s), deck: [], used: [],
    names: {}, colors: {}, scores: {}, roundPts: {}, prevBoard: null,
    players: [], matchups: [], pastMatchups: [], current: 0, last: null,
    timerEnds: null, step: 1
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; state.scores[p.id] = 0; });
  startRound(state, ctx);
  return state;
}

function activeIds(ctx) { return ctx.players.map((p) => p.id); }

function startRound(state, ctx) {
  const ids = shuffle(activeIds(ctx)).slice(0, meta.max);
  state.players = ids;
  state.roundPts = {};
  // Snapshot the standings before this round starts, so the scoreboard
  // after the round can show rank movement vs the previous round. Round 1
  // has no previous standings, so prevBoard stays null until round 2.
  if (state.round > 1) state.prevBoard = standings(state);
  // Keep finished rounds for the game-over stats and top answers.
  if (!state.pastMatchups) state.pastMatchups = [];
  state.matchups.forEach((m) => { if (m.result) state.pastMatchups.push(m); });
  const prompts = draw(state, ids.length);
  // each prompt goes to two players; everyone gets two prompts
  state.matchups = ids.map((pid, i) => ({ prompt: prompts[i], authors: [pid, ids[(i + 1) % ids.length]], answers: {}, votes: {}, result: null }));
  state.current = 0;
  state.phase = 'answer';
  state.step += 1;
  timer(state, ctx, Number(ctx.settings.answerTime) || 0, (st, c) => finishAnswers(st, c));
}
function startLastLash(state, ctx) {
  state.players = activeIds(ctx).slice(0, meta.max);
  state.prevBoard = standings(state); // movement on the final board is vs here
  state.last = { prompt: draw(state, 1)[0], answers: {}, votes: {}, result: null };
  state.phase = 'lastAnswer';
  state.step += 1;
  timer(state, ctx, Number(ctx.settings.answerTime) || 0, (st, c) => finishLastAnswers(st, c));
}

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('q');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('q', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}
function myMatchups(state, pid) {
  return state.matchups.map((m, i) => ({ m, i })).filter((x) => x.m.authors.includes(pid));
}
function allAnswered(state) {
  return state.matchups.every((m) => m.authors.every((a) => m.answers[a] !== undefined || !state.players.includes(a)));
}
function finishAnswers(state, ctx) {
  // blanks for anyone who ran out of time
  state.matchups.forEach((m) => m.authors.forEach((a) => { if (m.answers[a] === undefined) m.answers[a] = ''; }));
  state.current = 0;
  startVote(state, ctx);
}
function voters(state, ctx, authors) {
  return ctx.players.map((p) => p.id).filter((pid) => !authors.includes(pid));
}
function startVote(state, ctx) {
  const m = state.matchups[state.current];
  if (!m) { endRound(state, ctx); return; }
  const [a, b] = m.authors;
  // Forfeit (one side blank) or Jinx (same answer): there is nothing to vote on, so go straight to the reveal.
  if (!m.answers[a] || !m.answers[b] || sameAnswer(m.answers[a].trim(), m.answers[b].trim())) { score(state, ctx, m); state.phase = 'reveal'; state.step += 1; timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextMatchup(st, c)); return; }
  state.phase = 'vote';
  state.step += 1;
  timer(state, ctx, Number(ctx.settings.voteTime) || 0, (st, c) => { score(st, c, st.matchups[st.current]); st.phase = 'reveal'; st.step += 1; timer(st, c, REVEAL_MS / 1000, (s2, c2) => nextMatchup(s2, c2)); });
}
function mult(state) { return state.round; }
// Standings snapshot [{ id, score }] best first, taken at the start of a
// round (or Last Lash) so the next scoreboard can show rank movement vs
// the previous round. Competition ranking: tied scores share a rank
// (1 + number of players strictly ahead).
function standings(state) {
  return Object.keys(state.scores).map((pid) => ({ id: pid, score: state.scores[pid] || 0 }))
    .sort((a, b) => b.score - a.score);
}
function rankOf(list, pid) {
  const me = list.find((e) => e.id === pid);
  if (!me) return null;
  return 1 + list.filter((e) => e.score > me.score).length;
}
function score(state, ctx, m) {
  const [a, b] = m.authors;
  const ansA = (m.answers[a] || '').trim(), ansB = (m.answers[b] || '').trim();
  const counts = { [a]: 0, [b]: 0 };
  Object.values(m.votes).forEach((t) => { if (counts[t] !== undefined) counts[t] += 1; });
  const total = counts[a] + counts[b];
  const pts = { [a]: 0, [b]: 0 };
  let tag = null;
  if (ansA && ansB && sameAnswer(ansA, ansB)) tag = 'jinx';
  else if (!ansA && !ansB) tag = 'blank';
  else if (!ansA || !ansB) { const w = ansA ? a : b; pts[w] = 500 * mult(state); tag = 'forfeit'; m.winner = w; }
  else if (total > 0) {
    [a, b].forEach((pid) => { pts[pid] = Math.round((1000 * mult(state) * counts[pid]) / total / 10) * 10; });
    const winner = counts[a] === counts[b] ? null : (counts[a] > counts[b] ? a : b);
    m.winner = winner;
    if (winner && counts[winner] === total && voters(state, ctx, m.authors).length > 1) { pts[winner] += 250 * mult(state); tag = 'quiplash'; }
  }
  Object.keys(pts).forEach((pid) => {
    state.scores[pid] = (state.scores[pid] || 0) + pts[pid];
    state.roundPts[pid] = (state.roundPts[pid] || 0) + pts[pid];
  });
  m.result = { counts, pts, tag, total };
}
// Jinx: the same answer, ignoring case, spaces and punctuation ("Taxes." = "taxes").
function sameAnswer(x, y) {
  const n = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const a = n(x), b = n(y);
  return a || b ? a === b : x.toLowerCase() === y.toLowerCase();
}
function nextMatchup(state, ctx) {
  state.current += 1;
  if (state.current >= state.matchups.length) endRound(state, ctx);
  else startVote(state, ctx);
}
function endRound(state, ctx) {
  state.phase = 'scores';
  state.step += 1;
  timer(state, ctx, SCORES_MS / 1000, (st, c) => advanceFromScores(st, c));
}
function advanceFromScores(state, ctx) {
  if (state.phase !== 'scores') return;
  if (state.round < state.rounds) { state.round += 1; startRound(state, ctx); }
  else if (state.lastLash && !state.last) { state.round += 1; startLastLash(state, ctx); }
  else finishGame(state, ctx);
}
function finishLastAnswers(state, ctx) {
  state.phase = 'lastVote';
  state.step += 1;
  timer(state, ctx, (Number(ctx.settings.voteTime) || 0) ? Number(ctx.settings.voteTime) + 10 : 0, (st, c) => scoreLast(st, c));
}
function scoreLast(state, ctx) {
  const L = state.last;
  const counts = {};
  Object.values(L.votes).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
  const pts = {};
  Object.keys(L.answers).forEach((pid) => {
    pts[pid] = (counts[pid] || 0) * 400;
    state.scores[pid] = (state.scores[pid] || 0) + pts[pid];
  });
  // The final board's "+gained" is the Last Lash points, not the last
  // regular round's, and its movement is vs the pre-Last-Lash snapshot.
  state.roundPts = {};
  Object.keys(pts).forEach((pid) => { state.roundPts[pid] = pts[pid]; });
  L.result = { counts, pts };
  state.phase = 'lastReveal';
  state.step += 1;
  // Bottom-to-top reveal, like real Quiplash: the lowest Last Lash score
  // is revealed first, the winner last. Ties break by total score (lower
  // first), then by the order the answers came in.
  L.order = Object.keys(L.answers).sort((x, y) => (pts[x] - pts[y]) || (state.scores[x] - state.scores[y]) || 0);
  L.shown = 0;
  if (!L.order.length) { finishGame(state, ctx); return; }
  revealNext(state, ctx);
}
// One more answer joins the reveal each step (faster with more players,
// so the whole reveal stays around 10 seconds), then a short hold on the
// full board before the final scores. Uses the raw setTimer, not the
// timer() helper, so no countdown chip flickers during the reveal.
function revealNext(state, ctx) {
  if (state.phase !== 'lastReveal' || !state.last) return;
  const L = state.last;
  if (L.shown >= L.order.length) {
    ctx.setTimer('q', 3000, (st, c) => { if (st.phase === 'lastReveal') finishGame(st, c); });
    return;
  }
  L.shown += 1;
  state.step += 1;
  const n = L.order.length;
  const stepMs = Math.max(900, Math.min(1500, Math.round(8000 / n)));
  ctx.setTimer('q', stepMs, (st, c) => revealNext(st, c));
}
function finishGame(state, ctx) {
  ctx.clearTimer('q');
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  // Only players still in the room can win (a leaver's score stays in the state but not on the board).
  const here = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid));
  const best = Math.max(0, ...here.map((pid) => state.scores[pid]));
  state.winners = here.filter((pid) => state.scores[pid] === best && best > 0);
  ctx.win(state.winners);
}

// Game-over stats, computed only from what the game already kept: every
// matchup's result tag. (Top-voted answers are already shown separately
// via topAnswers, so they are not repeated here.)
function allMatchups(state) { return (state.pastMatchups || []).concat(state.matchups.filter((m) => m.result)); }
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const stats = [];
  let bestMoment = null;
  const qCount = {};
  const allM = allMatchups(state);
  allM.forEach((m) => { if (m.result && m.result.tag === 'quiplash' && m.winner) qCount[m.winner] = (qCount[m.winner] || 0) + 1; });
  const qTop = maxBy(Object.keys(qCount), (pid) => qCount[pid]);
  if (qTop) {
    stats.push({ label: 'Quiplashes', value: name(qTop) + ' · ' + qCount[qTop] });
    bestMoment = name(qTop) + ' swept every vote ' + qCount[qTop] + (qCount[qTop] === 1 ? ' time. Quiplash!' : ' times. Quiplashes!');
  }
  const jinxes = allM.filter((m) => m.result && m.result.tag === 'jinx').length;
  if (jinxes) {
    stats.push({ label: 'Jinxes', value: String(jinxes) });
    if (!bestMoment) bestMoment = 'The room jinxed ' + jinxes + (jinxes === 1 ? ' time' : ' times') + '. Same answer, nobody scores.';
  }
  return { stats, bestMoment };
}

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);

const actions = {
  answer(state, actor, { index, text }, ctx) {
    if (state.phase !== 'answer') return;
    const m = state.matchups[Number(index)];
    if (!m || !m.authors.includes(actor.id)) return;
    const t = clean(text);
    if (!t) ctx.fail('Type an answer, or tap Safety quip.');
    m.answers[actor.id] = t;
    if (allAnswered(state)) finishAnswers(state, ctx);
  },
  safety(state, actor, { index }, ctx) {
    if (actor.isScreen || !ctx.players.some((p) => p.id === actor.id)) return;
    if (state.phase === 'lastAnswer') { state.last.answers[actor.id] = pickSafety(Object.values(state.last.answers)); if (lastAllIn(state, ctx)) finishLastAnswers(state, ctx); return; }
    if (state.phase !== 'answer') return;
    const m = state.matchups[Number(index)];
    if (!m || !m.authors.includes(actor.id) || m.answers[actor.id] !== undefined) return;
    // A safety quip fills only the prompt it was tapped on. A second tap that lands on the next
    // prompt's button right after the screen changes is a double tap, not a choice, so skip it.
    state.safetyAt = state.safetyAt || {};
    const last = state.safetyAt[actor.id];
    if (last && last.index !== Number(index) && Date.now() - last.at < 1500) return;
    state.safetyAt[actor.id] = { index: Number(index), at: Date.now() };
    m.answers[actor.id] = pickSafety(Object.values(m.answers));
    if (allAnswered(state)) finishAnswers(state, ctx);
  },
  vote(state, actor, { pick }, ctx) {
    if (state.phase !== 'vote' || actor.isScreen) return;
    const m = state.matchups[state.current];
    if (m.authors.includes(actor.id)) ctx.fail('This is your matchup. Sit tight!');
    if (!m.authors.includes(pick)) return;
    m.votes[actor.id] = pick;
    if (voters(state, ctx, m.authors).every((pid) => m.votes[pid] || !ctx.players.find((p) => p.id === pid && p.connected))) {
      score(state, ctx, m);
      state.phase = 'reveal';
      state.step += 1;
      timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextMatchup(st, c));
    }
  },
  lastAnswer(state, actor, { text }, ctx) {
    if (state.phase !== 'lastAnswer' || actor.isScreen) return;
    const t = clean(text);
    if (!t) ctx.fail('Type an answer, or tap Safety quip.');
    state.last.answers[actor.id] = t;
    if (lastAllIn(state, ctx)) finishLastAnswers(state, ctx);
  },
  lastVote(state, actor, { pick }, ctx) {
    if (state.phase !== 'lastVote' || actor.isScreen) return;
    if (pick === actor.id) ctx.fail('You can not vote for yourself.');
    if (!state.last.answers[pick]) return;
    state.last.votes[actor.id] = pick;
    const need = ctx.players.filter((p) => p.connected).map((p) => p.id);
    if (need.every((pid) => state.last.votes[pid] || Object.keys(state.last.answers).filter((x) => x !== pid).length === 0)) scoreLast(state, ctx);
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'answer') finishAnswers(state, ctx);
    else if (state.phase === 'vote') { score(state, ctx, state.matchups[state.current]); state.phase = 'reveal'; state.step += 1; timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextMatchup(st, c)); }
    else if (state.phase === 'reveal') nextMatchup(state, ctx);
    else if (state.phase === 'scores') advanceFromScores(state, ctx);
    else if (state.phase === 'lastAnswer') finishLastAnswers(state, ctx);
    else if (state.phase === 'lastVote') scoreLast(state, ctx);
    else if (state.phase === 'lastReveal') finishGame(state, ctx);
  }
};
function lastAllIn(state, ctx) {
  return ctx.players.filter((p) => p.connected).every((p) => state.last.answers[p.id] !== undefined);
}

// Test bots (Test page only): answer with stock lines and vote at random.
// A safety quip that nobody else in this matchup already has, so two players can't Jinx by luck.
function pickSafety(used) {
  const free = SAFETY.filter((q) => !used.includes(q));
  const pool = free.length ? free : SAFETY;
  return pool[Math.floor(Math.random() * pool.length)];
}
const BOT_LINES = SAFETY.concat(['A bot wrote this', 'Beep boop, I am very funny', 'Error 404: joke not found', 'Grandma\'s secret recipe', 'Free pizza', 'A goose with a knife', 'Exactly three bees', 'Not again, Kevin']);
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
function bot(state, pid) {
  if (state.phase === 'answer') {
    const t = myMatchups(state, pid).find((x) => x.m.answers[pid] === undefined);
    return t ? { type: 'answer', index: t.i, text: anyOf(BOT_LINES) } : null;
  }
  if (state.phase === 'vote') {
    const m = state.matchups[state.current];
    return m && !m.authors.includes(pid) && !m.votes[pid] ? { type: 'vote', pick: anyOf(m.authors) } : null;
  }
  if (state.phase === 'lastAnswer') return state.last.answers[pid] === undefined ? { type: 'lastAnswer', text: anyOf(BOT_LINES) } : null;
  if (state.phase === 'lastVote' && !state.last.votes[pid]) {
    const opts = Object.keys(state.last.answers).filter((x) => x !== pid);
    return opts.length ? { type: 'lastVote', pick: anyOf(opts) } : null;
  }
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.scores[p.id] === undefined) state.scores[p.id] = 0;
}
function playerLeft(state, pid, ctx) {
  // Their votes never count: discard them, then see if the round is done without them.
  // (The server calls this before removing the leaver from ctx.players,
  // so every check below excludes pid by hand.)
  state.matchups.forEach((m) => { delete m.votes[pid]; });
  if (state.last) delete state.last.votes[pid];
  if (state.phase === 'answer') {
    state.matchups.forEach((m) => { if (m.authors.includes(pid) && m.answers[pid] === undefined) m.answers[pid] = ''; });
    if (allAnswered(state)) finishAnswers(state, ctx);
  } else if (state.phase === 'vote') {
    const m = state.matchups[state.current];
    if (m) {
      const rest = voters(state, ctx, m.authors).filter((x) => x !== pid);
      if (rest.every((x) => m.votes[x] !== undefined || !ctx.players.find((p) => p.id === x && p.connected))) {
        score(state, ctx, m);
        state.phase = 'reveal';
        state.step += 1;
        timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextMatchup(st, c));
      }
    }
  } else if (state.phase === 'lastAnswer') {
    delete state.last.answers[pid];
    if (ctx.players.filter((p) => p.connected && p.id !== pid).every((p) => state.last.answers[p.id] !== undefined)) finishLastAnswers(state, ctx);
  } else if (state.phase === 'lastVote') {
    const need = ctx.players.filter((p) => p.connected && p.id !== pid).map((p) => p.id);
    if (need.every((x) => state.last.votes[x] || Object.keys(state.last.answers).filter((y) => y !== x && y !== pid).length === 0)) scoreLast(state, ctx);
  }
}

// A phone that has been off for a while (server.js calls this every few
// seconds). Only acts when that player is the last one the step is waiting
// on: missing answers go in blank (like the answer timer running out), and a
// missing vote is skipped. No points for them, and their seat is kept.
function autoSkip(state, pid, ctx) {
  const on = (x) => ctx.players.some((p) => p.id === x && p.connected);
  if (state.phase === 'answer') {
    const missing = myMatchups(state, pid).some((x) => x.m.answers[pid] === undefined) && state.players.includes(pid);
    if (!missing) return false;
    const othersBusy = state.matchups.some((m) => m.authors.some((a) => a !== pid && on(a) && state.players.includes(a) && m.answers[a] === undefined));
    if (othersBusy) return false;
    finishAnswers(state, ctx);
    return true;
  }
  if (state.phase === 'vote') {
    const m = state.matchups[state.current];
    if (!m || m.authors.includes(pid) || m.votes[pid]) return false;
    if (!voters(state, ctx, m.authors).every((x) => m.votes[x] || !on(x))) return false;
    score(state, ctx, m);
    state.phase = 'reveal';
    state.step += 1;
    timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextMatchup(st, c));
    return true;
  }
  if (state.phase === 'lastAnswer') {
    if (state.last.answers[pid] !== undefined || !lastAllIn(state, ctx)) return false;
    finishLastAnswers(state, ctx);
    return true;
  }
  if (state.phase === 'lastVote') {
    if (state.last.votes[pid]) return false;
    const need = ctx.players.filter((p) => p.connected).map((p) => p.id);
    if (!need.every((x) => state.last.votes[x] || Object.keys(state.last.answers).filter((y) => y !== x).length === 0)) return false;
    scoreLast(state, ctx);
    return true;
  }
  return false;
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const m = state.matchups[state.current];
  const showVote = state.phase === 'vote' || state.phase === 'reveal';
  const revealed = state.phase === 'reveal';
  const board = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), { score: state.scores[pid], gained: state.roundPts[pid] || 0 }))
    .sort((a, b) => b.score - a.score);
  // Per-round leaderboard: rank now, rank at the start of this round
  // (null on round 1 / for newcomers), and movement (positive = moved up).
  const rankList = board.map((e) => ({ id: e.id, score: e.score }));
  board.forEach((e) => {
    e.rank = rankOf(rankList, e.id);
    e.prevRank = state.prevBoard ? rankOf(state.prevBoard, e.id) : null;
    e.move = e.prevRank === null ? null : e.prevRank - e.rank;
  });
  // Top answers of the night: every scored answer (head-to-head matchups
  // plus Last Lash), ranked by votes then points. Computed from data the
  // game already keeps; only shown once the game is over.
  let topAnswers = null;
  if (state.phase === 'over') {
    const all = [];
    allMatchups(state).forEach((m) => {
      if (!m.result) return;
      m.authors.forEach((pid) => {
        const text = (m.answers[pid] || '').trim();
        if (!text) return;
        all.push({ text, author: P(pid), votes: m.result.counts[pid] || 0, pts: m.result.pts[pid] || 0, prompt: m.prompt, tag: m.result.tag || null });
      });
    });
    if (state.last && state.last.result) {
      Object.keys(state.last.answers).forEach((pid) => {
        const text = (state.last.answers[pid] || '').trim();
        if (!text) return;
        all.push({ text, author: P(pid), votes: state.last.result.counts[pid] || 0, pts: state.last.result.pts[pid] || 0, prompt: state.last.prompt, tag: 'lastlash' });
      });
    }
    topAnswers = all.filter((a) => a.votes > 0).sort((a, b) => (b.votes - a.votes) || (b.pts - a.pts)).slice(0, 3);
  }
  const v = {
    phase: state.phase, step: state.step, round: state.round, rounds: state.rounds, lastLash: state.lastLash,
    timerEnds: state.timerEnds, now: Date.now(), scores: board, winners: state.winners || null, topAnswers,
    progress: { done: 0, total: 0, who: [] }
  };
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  if (state.phase === 'answer') {
    const who = state.players.map((pid) => Object.assign(P(pid), { done: myMatchups(state, pid).every((x) => x.m.answers[pid] !== undefined) }));
    v.progress = { done: who.filter((w) => w.done).length, total: who.length, who };
  }
  if (showVote && m) {
    const [a, b] = m.authors;
    v.matchup = {
      index: state.current, count: state.matchups.length, prompt: m.prompt,
      a: { id: a, text: m.answers[a] || '', author: revealed ? P(a) : null },
      b: { id: b, text: m.answers[b] || '', author: revealed ? P(b) : null },
      votes: Object.keys(m.votes).length, voters: voters(state, ctx, m.authors).length,
      result: revealed ? m.result : null,
      voterList: revealed ? Object.keys(m.votes).map((pid) => Object.assign(P(pid), { pick: m.votes[pid] })) : null
    };
  }
  if (state.last && (state.phase === 'lastAnswer' || state.phase === 'lastVote' || state.phase === 'lastReveal' || state.phase === 'over')) {
    const L = state.last;
    const rev = state.phase === 'lastReveal' || state.phase === 'over';
    // During the reveal the answers come out in reveal order (lowest
    // first); while voting they stay in the order they were written.
    const ids = rev && L.order ? L.order : Object.keys(L.answers);
    const shown = state.phase === 'over' ? ids.length : (L.shown || 0);
    // Each card keeps the number it had during the vote, so "number 4" means the same card in the reveal.
    const voteNo = {}; Object.keys(L.answers).forEach((pid, i) => { voteNo[pid] = i + 1; });
    v.last = {
      prompt: L.prompt,
      answers: state.phase === 'lastAnswer' ? null : ids.map((pid, i) => ({ id: pid, n: voteNo[pid], text: L.answers[pid], author: rev ? P(pid) : null, votes: rev && L.result ? (L.result.counts[pid] || 0) : null, pts: rev && L.result ? L.result.pts[pid] : null, shown: rev && i < shown })),
      done: ids.length, total: ctx.players.filter((p) => p.connected).length,
      voted: Object.keys(L.votes).length, shown
    };
    if (state.phase === 'lastAnswer') v.progress = { done: ids.length, total: v.last.total, who: ctx.players.map((p) => Object.assign(P(p.id), { done: L.answers[p.id] !== undefined })) };
  }
  if (!viewer.isScreen) {
    const me = { score: state.scores[viewer.id] || 0 };
    if (state.phase === 'answer') me.todo = myMatchups(state, viewer.id).map((x) => ({ index: x.i, prompt: x.m.prompt, answered: x.m.answers[viewer.id] !== undefined }));
    if (showVote && m) { me.isAuthor = m.authors.includes(viewer.id); me.vote = m.votes[viewer.id] || null; }
    if (state.phase === 'over') me.won = (state.winners || []).includes(viewer.id);
    if (state.last) { me.lastAnswered = state.last.answers[viewer.id] !== undefined; me.lastVote = state.last.votes[viewer.id] || null; }
    v.me = me;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot };
