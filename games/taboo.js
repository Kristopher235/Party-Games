// Taboo: two teams, one clue-giver per turn. The clue-giver sees a word
// card on their phone (the target word plus five banned words) and
// describes it while their team shouts guesses OUT LOUD. The clue-giver
// taps "Got it!" when the team shouts the right word (+1, new card) or
// "Pass" to skip a card (no point, new card). The other team also sees
// the card on their phones and can buzz a slip: tapping a banned word
// they heard costs the giving team 1 point and skips the card. Most
// points after each team has had its set number of turns wins.
//
// Guessing is out loud, not typed: the whole team guesses at once, which
// is how the box game works and fits a room full of people better than
// making one person type. The clue-giver is the judge of "got it", the
// other team is the judge of banned words. Both are honest-player
// mechanics, like the real game.
const { shuffle, selList, maxBy } = require('./_util');
const CARDS = require('./data/taboo-cards');

const meta = {
  id: 'taboo',
  name: 'Taboo',
  emoji: '🤐',
  tagline: 'Describe it. Just never say the obvious.',
  desc: 'One player describes the word on their card while their team shouts guesses out loud. Say a banned word and the other team buzzes you for a point.',
  min: 4,
  max: 12,
  color: '#695AB2',
  howTo: [
    'Players split into two teams. One player per team gives clues, rotating each turn.',
    'The clue-giver sees the word and its five banned words on their phone. The clock starts when they tap Start my turn.',
    'Their team shouts guesses out loud. Tap "Got it!" when they shout the right word: +1 point, new card.',
    'Stuck? Tap "Pass" to skip the card. No point, new card.',
    'The other team sees the card too. Tap a banned word you heard them say to buzz: the giving team loses 1 point and the card is skipped.',
    'A buzz by mistake? The clue-giver or the host has 5 seconds to undo it.',
    'Most points after every team has had its turns wins.'
  ]
};

const CATS = ['everyday', 'food', 'places', 'people', 'animals', 'objects', 'activities'];
const TEAM_DEFS = [
  { id: 'A', name: 'Team A', color: '#f87171' },
  { id: 'B', name: 'Team B', color: '#60a5fa' }
];

const settings = [
  { key: 'turnsPerTeam', label: 'Turns per team', tv: true, type: 'select', default: 'all', options: [
    { value: 'all', label: 'Everyone once' },
    { value: 2, label: '2 turns each' }, { value: 3, label: '3 turns each' }, { value: 4, label: '4 turns each' }
  ], help: 'Everyone once: each player gives clues at least once (the bigger team sets the count).' },
  { key: 'turnTime', label: 'Time per turn', type: 'select', default: 60, options: [
    { value: 45, label: '45 seconds' }, { value: 60, label: '60 seconds' }, { value: 90, label: '90 seconds' }
  ] },
  { key: 'category', label: 'Categories', tv: true, type: 'multi', default: CATS.slice(), options: [
    { value: 'everyday', label: 'Everyday' },
    { value: 'food', label: 'Food' },
    { value: 'places', label: 'Places' },
    { value: 'people', label: 'People' },
    { value: 'animals', label: 'Animals' },
    { value: 'objects', label: 'Objects' },
    { value: 'activities', label: 'Activities' }
  ], help: 'Tick any combination.' },
  { key: 'look', label: 'Look', short: 'Look', type: 'select', live: true, default: 'classic', options: [
    { value: 'classic', label: 'Classic (purple and coral)' },
    { value: 'arcade', label: 'Arcade (pixels and neon)' },
    { value: 'zine', label: 'Zine (paper, tape and marker)' }
  ], help: 'Colors and fonts on the TV and phones. Same game.' }
];

// End-of-turn recap. It also names who gives clues next, so it doubles as
// the "get ready" beat before the next turn's clock starts.
const RECAP_MS = 6000;
// Ready step: the clue-giver grabs their phone and taps Start my turn. The
// clock starts then, or on its own after this long.
const READY_MS = 20000;
// How long a buzz can be taken back by the clue-giver or the host.
const UNDO_MS = 5000;

// Turns per team. "Everyone once" gives each team as many turns as the bigger
// team has players, so both teams get the same number and nobody is left out.
function turnsFor(s, members) {
  const n = Number(s.turnsPerTeam);
  if (n > 0) return n;
  return Math.max(1, members.A.length, members.B.length);
}

function cardPool(s) {
  const cats = selList(s.category, CATS);
  const list = CARDS.filter((c) => cats.includes(c.category));
  return list.length ? list : CARDS;
}

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('tb');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('tb', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function setup(ctx, prev) {
  const s = ctx.settings;
  // Rematch keeps the finished game's teams; otherwise shuffle fresh.
  const ids = ctx.players.map((p) => p.id);
  const kept = keepTeams(prev, ids);
  const members = kept || freshTeams(ids);
  const perTeam = turnsFor(s, members);
  const state = {
    phase: 'ready', turn: 1,
    turnsPerTeam: perTeam,
    totalTurns: perTeam * 2,
    turnTime: Number(s.turnTime) || 60,
    category: selList(s.category, CATS),
    pool: cardPool(s), deck: [], used: [],
    names: {}, colors: {}, teamOf: {},
    members,
    // Last clue-giver per team, so the rotation goes to the next person in
    // line even after someone leaves. gone = players who left the game.
    // A rematch with the same teams carries the rotation on, so the next game
    // starts with whoever is next in line, not the same first person again.
    lastGiver: kept && prev.lastGiver ? { A: prev.lastGiver.A || null, B: prev.lastGiver.B || null } : { A: null, B: null }, gone: [],
    scores: { A: 0, B: 0 },
    giver: null, card: null, cardNo: 0, lastCard: null,
    turnGot: 0, turnPassed: 0, turnBuzzed: 0, lastBuzz: null, undo: null,
    // The cards this turn, for the end-of-turn recap: words guessed,
    // words passed, and words buzzed (with the banned word named, if any).
    turnCards: { got: [], passed: [], buzzed: [] },
    history: [], winners: null,
    timerEnds: null, step: 1
  };
  ctx.players.forEach((p) => {
    state.names[p.id] = p.name; state.colors[p.id] = p.color;
    state.teamOf[p.id] = members.A.includes(p.id) ? 'A' : 'B';
  });
  startTurn(state, ctx);
  return state;
}

// Split into two teams: shuffled, then alternate, so teams are as even as they can be.
function freshTeams(ids) {
  const order = shuffle(ids.slice());
  const members = { A: [], B: [] };
  order.forEach((pid, i) => members[i % 2 === 0 ? 'A' : 'B'].push(pid));
  return members;
}

// Rematch teams: the previous game's split, for players still in the room.
// Newcomers join the smaller team. Null when a team would end up empty.
function keepTeams(prev, ids) {
  if (!prev || !prev.members) return null;
  const members = { A: [], B: [] };
  ['A', 'B'].forEach((t) => (prev.members[t] || []).forEach((pid) => { if (ids.includes(pid)) members[t].push(pid); }));
  ids.forEach((pid) => {
    if (!members.A.includes(pid) && !members.B.includes(pid)) (members.A.length <= members.B.length ? members.A : members.B).push(pid);
  });
  if (!members.A.length || !members.B.length) return null;
  return members;
}

function drawCard(state) {
  if (!state.deck.length) {
    const remaining = state.pool.filter((c) => !state.used.includes(c.id));
    state.deck = shuffle(remaining.length ? remaining : state.pool);
    if (!state.deck.length) state.deck = shuffle(state.pool); // pool exhausted: start over
  }
  const card = state.deck.pop();
  state.used.push(card.id);
  state.cardNo = (state.cardNo || 0) + 1;
  return card;
}

function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }
function teamIdForTurn(turn) { return turn % 2 === 1 ? 'A' : 'B'; }
function teamDef(id) { return TEAM_DEFS.find((t) => t.id === id); }

// Players still in the game (seat held counts, even while their phone is away).
function presentIds(state, ctx) {
  const gone = new Set(state.gone || []);
  return ctx.players.filter((p) => !gone.has(p.id)).map((p) => p.id);
}

// Next clue-giver for a team: the next person in line after the team's last
// giver, so nobody is skipped when a teammate leaves. Prefers someone whose
// phone is connected; if the whole team is away, the next one in line still
// gets the turn (they may be back in a moment; autoSkip ends it if not).
// pickGiver only looks (the recap shows "Up next"); nextGiver moves the rotation.
function pickGiver(state, ctx, teamId) {
  const present = new Set(presentIds(state, ctx));
  const connected = new Set(connectedIds(ctx));
  const list = state.members[teamId];
  if (!list.length) return null;
  const last = state.lastGiver ? state.lastGiver[teamId] : null;
  const start = list.indexOf(last);
  let fallback = null;
  for (let i = 1; i <= list.length; i++) {
    const pid = list[(start + i + list.length) % list.length];
    if (!present.has(pid)) continue;
    if (connected.has(pid)) return pid;
    if (!fallback) fallback = pid;
  }
  return fallback;
}
function nextGiver(state, ctx, teamId) {
  const pid = pickGiver(state, ctx, teamId);
  if (!state.lastGiver) state.lastGiver = { A: null, B: null };
  if (pid) state.lastGiver[teamId] = pid;
  return pid;
}

// A team with nobody left in the room cannot play. A team whose phones are
// only away for a moment still counts. Returns the team id that is still
// alive, 'both', or null when the game cannot go on.
function aliveTeam(state, ctx) {
  const present = new Set(presentIds(state, ctx));
  const alive = TEAM_DEFS.filter((t) => state.members[t.id].some((pid) => present.has(pid)));
  return alive.length === 1 ? alive[0].id : (alive.length === 0 ? null : 'both');
}

// A new turn starts at the ready step: the clue-giver is named and grabs
// their phone. Nobody sees a card and the clock waits until they tap
// Start my turn (or READY_MS passes).
function startTurn(state, ctx) {
  ctx.clearTimer('tb');
  clearUndo(state, ctx);
  state.timerEnds = null;
  state.phase = 'ready';
  if (state.turn > state.totalTurns) { finish(state, ctx); return; }
  const alive = aliveTeam(state, ctx);
  if (alive === null) { finish(state, ctx, []); return; }
  if (alive !== 'both') { finish(state, ctx, state.members[alive].slice()); return; }
  const teamId = teamIdForTurn(state.turn);
  const giver = nextGiver(state, ctx, teamId);
  if (!giver) { finish(state, ctx, state.members[teamId === 'A' ? 'B' : 'A'].slice()); return; }
  state.giver = giver;
  state.card = null;
  state.turnGot = 0;
  state.turnPassed = 0;
  state.turnBuzzed = 0;
  state.lastBuzz = null;
  state.lastCard = null;
  state.turnCards = { got: [], passed: [], buzzed: [] };
  state.step += 1;
  timer(state, ctx, READY_MS / 1000, (st, c) => beginTurn(st, c));
}

// The clue-giver tapped Start my turn (or the ready step ran out): deal the
// first card and start the clock.
function beginTurn(state, ctx) {
  if (state.phase !== 'ready') return;
  state.phase = 'play';
  state.card = drawCard(state);
  state.step += 1;
  timer(state, ctx, state.turnTime, (st, c) => endTurn(st, c));
}

function clearUndo(state, ctx) {
  if (state.undo) ctx.clearTimer('tbu');
  state.undo = null;
}

function endTurn(state, ctx) {
  // A turn skipped at the ready step (the clue-giver left or went away) counts as played, with nothing scored.
  if (state.phase === 'ready') beginTurn(state, ctx);
  if (state.phase !== 'play') return;
  ctx.clearTimer('tb');
  clearUndo(state, ctx);
  state.timerEnds = null;
  const teamId = teamIdForTurn(state.turn);
  state.history.push({
    turn: state.turn, team: teamId, teamName: teamDef(teamId).name,
    giver: state.giver, giverName: state.names[state.giver] || '',
    got: state.turnGot, passed: state.turnPassed, buzzed: state.turnBuzzed,
    cards: state.turnCards
  });
  state.turn += 1;
  if (state.turn > state.totalTurns) { finish(state, ctx); return; }
  // End-of-turn recap: show the cards guessed, passed and buzzed this
  // turn before the next team starts. The host (or the timer) moves on.
  state.phase = 'recap';
  state.step += 1;
  timer(state, ctx, RECAP_MS / 1000, (st, c) => startTurn(st, c));
}

function finish(state, ctx, winners) {
  ctx.clearTimer('tb');
  clearUndo(state, ctx);
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  if (winners !== undefined) {
    state.winners = winners;
  } else {
    const top = Math.max(state.scores.A, state.scores.B);
    const winTeams = TEAM_DEFS.filter((t) => state.scores[t.id] === top).map((t) => t.id);
    // Only players still in the game are crowned.
    const present = new Set(presentIds(state, ctx));
    state.winners = winTeams.flatMap((tid) => state.members[tid].filter((pid) => present.has(pid)));
  }
  if (state.winners && state.winners.length) ctx.win(state.winners);
}

// Game-over stats, computed only from the turn history the game already
// keeps: each turn's clue-giver, words got, passes and buzzes.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const stats = [];
  let bestMoment = null;
  let bestTurn = null;
  const gotBy = {};
  let buzzedTotal = 0;
  state.history.forEach((h) => {
    gotBy[h.giver] = (gotBy[h.giver] || 0) + h.got;
    buzzedTotal += h.buzzed;
    if (!bestTurn || h.got > bestTurn.got) bestTurn = h;
  });
  const topGiver = maxBy(Object.keys(gotBy), (pid) => gotBy[pid]);
  if (bestTurn && bestTurn.got > 0) {
    stats.push({ label: 'Most words in a turn', value: name(bestTurn.giver) + ' · ' + bestTurn.got });
    bestMoment = name(bestTurn.giver) + ' got ' + bestTurn.got + ' words in a single turn.';
  }
  if (topGiver) stats.push({ label: 'Best clue-giver', value: name(topGiver) + ' · ' + gotBy[topGiver] + ' words' });
  if (buzzedTotal) stats.push({ label: 'Banned words buzzed', value: String(buzzedTotal) });
  return { stats, bestMoment };
}

// A tap carries the card number it was made on. A second tap on the same
// card (a double tap, or two buzzers at once) is ignored, so it never
// scores or skips the next card that nobody has seen yet.
function staleCard(state, msg) {
  return msg && msg.card !== undefined && msg.card !== null && msg.card !== '' && Number(msg.card) !== state.cardNo;
}
// The card that was just settled, for the TV's quick flash and sounds.
function settle(state, kind, banned) {
  state.lastCard = { word: state.card.word, kind, banned: banned || null, at: Date.now(), n: state.cardNo };
}

const actions = {
  // Clue-giver: the team shouted the word. +1, new card.
  got(state, actor, msg, ctx) {
    if (state.phase !== 'play') return;
    if (actor.id !== state.giver) { ctx.fail('Only the clue-giver taps Got it.'); return; }
    if (staleCard(state, msg)) return;
    const teamId = teamIdForTurn(state.turn);
    clearUndo(state, ctx);
    state.scores[teamId] += 1;
    state.turnGot += 1;
    state.turnCards.got.push(state.card.word);
    settle(state, 'got');
    state.card = drawCard(state);
    state.step += 1;
  },
  // Clue-giver: skip this card, no point, new card.
  pass(state, actor, msg, ctx) {
    if (state.phase !== 'play') return;
    if (actor.id !== state.giver) { ctx.fail('Only the clue-giver can pass.'); return; }
    if (staleCard(state, msg)) return;
    clearUndo(state, ctx);
    state.turnPassed += 1;
    state.turnCards.passed.push(state.card.word);
    settle(state, 'pass');
    state.card = drawCard(state);
    state.step += 1;
  },
  // Opposing team: the clue-giver said a banned word. -1 for the giving
  // team and the card is skipped. Tap a banned word to name it, or buzz
  // without one. Scores can go below zero, so a buzz always stings.
  buzz(state, actor, msg, ctx) {
    const word = msg && msg.word;
    if (state.phase !== 'play') return;
    const teamId = teamIdForTurn(state.turn);
    // Only a player on the other team buzzes (never the TV or a teamless phone).
    const myTeam = state.teamOf[actor.id];
    if (!myTeam || myTeam === teamId || actor.isScreen || actor.id === state.giver) { ctx.fail('Only the other team can buzz.'); return; }
    if (staleCard(state, msg)) return;
    let named = null;
    if (word !== undefined && word !== null && String(word) !== '') {
      const hit = state.card.banned.find((b) => b.toLowerCase() === String(word).toLowerCase());
      if (!hit) { ctx.fail('Tap one of the banned words.'); return; }
      named = hit;
    }
    state.scores[teamId] -= 1;
    state.turnBuzzed += 1;
    state.lastBuzz = { by: actor.id, byName: actor.name || state.names[actor.id] || '', word: named, at: Date.now() };
    state.turnCards.buzzed.push({ word: state.card.word, banned: named });
    settle(state, 'buzz', named);
    const buzzed = state.card;
    state.card = drawCard(state);
    // A mistaken buzz can be taken back for a few seconds, while the next card is still live.
    clearUndo(state, ctx);
    state.undo = { card: buzzed, cardNo: state.cardNo, team: teamId, until: Date.now() + UNDO_MS };
    ctx.setTimer('tbu', UNDO_MS, (st) => { if (st.undo) { st.undo = null; st.step += 1; } });
    state.step += 1;
  },
  // Clue-giver or host: that buzz was a mistake. The buzzed card comes back
  // with the point, and the card dealt after it goes back on the deck.
  undoBuzz(state, actor, msg, ctx) {
    if (state.phase !== 'play') return;
    if (actor.id !== state.giver && !actor.isController) { ctx.fail('Only the clue-giver or the host can undo a buzz.'); return; }
    const u = state.undo;
    if (!u || u.cardNo !== state.cardNo || Date.now() > u.until) { ctx.fail('Too late to undo that buzz.'); return; }
    clearUndo(state, ctx);
    state.scores[u.team] += 1;
    state.turnBuzzed = Math.max(0, state.turnBuzzed - 1);
    state.turnCards.buzzed.pop();
    state.deck.push(state.card);
    state.used = state.used.filter((id) => id !== state.card.id);
    state.card = u.card;
    state.cardNo += 1; // taps aimed at the card that went back are ignored
    state.lastCard = null;
    state.lastBuzz = { undone: true, by: actor.id, byName: actor.name || state.names[actor.id] || 'The host', word: null, at: Date.now() };
    state.step += 1;
  },
  // Clue-giver (or the host): the clock starts now.
  start(state, actor, msg, ctx) {
    if (state.phase !== 'ready') return;
    if (actor.id !== state.giver && !actor.isController) { ctx.fail('Only the clue-giver starts the turn.'); return; }
    beginTurn(state, ctx);
  },
  // Host/TV: end this turn early, or move on from the end-of-turn recap.
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'ready') beginTurn(state, ctx);
    else if (state.phase === 'play') endTurn(state, ctx);
    else if (state.phase === 'recap') startTurn(state, ctx);
  }
};

// Test bots: the clue-giver scores most cards and passes some; the other
// team buzzes a banned word now and then. Out-loud guessing cannot be
// simulated, so the giver auto-scores after a beat instead.
function bot(state, pid, ctx) {
  if (state.phase === 'ready') return pid === state.giver ? { type: 'start' } : null;
  if (state.phase !== 'play') return null;
  const card = state.cardNo;
  if (pid === state.giver) {
    const r = Math.random();
    if (r < 0.65) return { type: 'got', card };
    if (r < 0.85) return { type: 'pass', card };
    return null;
  }
  const teamId = teamIdForTurn(state.turn);
  if (state.teamOf[pid] && state.teamOf[pid] !== teamId && state.card) {
    if (Math.random() < 0.06) {
      return { type: 'buzz', card, word: state.card.banned[Math.floor(Math.random() * state.card.banned.length)] };
    }
  }
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.gone) state.gone = state.gone.filter((x) => x !== p.id);
  if (!state.teamOf[p.id]) {
    // Join the smaller team.
    const teamId = state.members.A.length <= state.members.B.length ? 'A' : 'B';
    state.teamOf[p.id] = teamId;
    state.members[teamId].push(p.id);
  }
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  // The server calls this before removing them from ctx.players, so mark
  // them gone: they are never picked, counted or crowned from here on.
  if (!state.gone) state.gone = [];
  if (!state.gone.includes(pid)) state.gone.push(pid);
  const alive = aliveTeam(state, ctx);
  const present = new Set(presentIds(state, ctx));
  if (alive === null) { finish(state, ctx, []); return; }
  if (alive !== 'both') { finish(state, ctx, state.members[alive].filter((x) => present.has(x))); return; }
  // The clue-giver left mid-turn: end the turn so play moves on.
  if (pid === state.giver) endTurn(state, ctx);
}

// A phone that has been away a while: if it is the clue-giver mid-turn, end
// the turn the way the host's End turn does (the team keeps what it got).
// Buzzers and guessers are never waited on. Their seat stays.
function autoSkip(state, pid, ctx) {
  if ((state.phase !== 'play' && state.phase !== 'ready') || pid !== state.giver) return false;
  endTurn(state, ctx);
  return true;
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const live = state.phase === 'play' || state.phase === 'ready';
  const teamId = live ? teamIdForTurn(state.turn) : null;
  const canSeeCard = state.phase === 'play' && state.card && !viewer.isScreen &&
    (viewer.id === state.giver || state.teamOf[viewer.id] !== teamId);
  const mapTurn = (h) => ({
    turn: h.turn, team: h.team, teamName: h.teamName,
    giver: h.giver ? P(h.giver) : null, giverName: h.giverName,
    got: h.got, passed: h.passed, buzzed: h.buzzed,
    cards: h.cards || null
  });
  const v = {
    phase: state.phase, step: state.step,
    turn: state.turn, totalTurns: state.totalTurns, turnsPerTeam: state.turnsPerTeam,
    turnTeam: teamId,
    giver: state.giver ? P(state.giver) : null,
    // The TV never sees the word; the guessing team does not either.
    card: canSeeCard ? { word: state.card.word, banned: state.card.banned.slice(), category: state.card.category } : null,
    turnGot: state.turnGot, turnPassed: state.turnPassed, turnBuzzed: state.turnBuzzed,
    lastBuzz: state.lastBuzz ? { by: state.lastBuzz.by, byName: state.lastBuzz.byName, word: state.lastBuzz.word, at: state.lastBuzz.at, undone: !!state.lastBuzz.undone } : null,
    // A buzz that can still be taken back: until when (the clue-giver and the host get the Undo button).
    undoUntil: state.phase === 'play' && state.undo && state.undo.cardNo === state.cardNo ? state.undo.until : null,
    teams: TEAM_DEFS.map((t) => ({
      id: t.id, name: t.name, color: t.color, score: state.scores[t.id],
      members: state.members[t.id].filter((pid) => ctx.players.some((p) => p.id === pid)).map((pid) => P(pid)),
      giver: teamId === t.id && state.giver ? P(state.giver) : null
    })),
    history: state.history.map(mapTurn),
    // The turn that just ended, shown on the end-of-turn recap screen
    // before the next team starts. Null in every other phase.
    recap: state.phase === 'recap' && state.history.length ? mapTurn(state.history[state.history.length - 1]) : null,
    // Who gives clues next, shown on the recap (the "get ready" beat).
    upNext: state.phase === 'recap' ? (() => {
      const t = teamIdForTurn(state.turn);
      const pid = pickGiver(state, ctx, t);
      return pid ? { team: t, teamName: teamDef(t).name, giver: P(pid) } : null;
    })() : null,
    winners: state.winners || null,
    // cardNo is the live card's number (phones send it back with every tap,
    // so a double tap never hits the next card). turnCardNo counts this
    // turn's cards for the TV deck. lastCard is the card that just left play,
    // for the TV slide: its word is out of the game, so it gives nothing away.
    cardNo: state.cardNo || 0,
    turnCardNo: state.phase === 'play' ? state.turnGot + state.turnPassed + state.turnBuzzed + 1 : 0,
    turnTime: state.turnTime,
    lastCard: state.phase === 'play' && state.lastCard ? Object.assign({}, state.lastCard) : null,
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    const myTeam = state.teamOf[viewer.id] || null;
    v.me = {
      team: myTeam,
      isGiver: viewer.id === state.giver,
      isBuzzer: state.phase === 'play' && myTeam !== null && myTeam !== teamId,
      myScore: myTeam ? state.scores[myTeam] : 0,
      score: myTeam ? state.scores[myTeam] : 0
    };
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot, teamIdForTurn };
