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
    'The clue-giver sees the word and its five banned words on their phone.',
    'Their team shouts guesses out loud. Tap "Got it!" when they shout the right word: +1 point, new card.',
    'Stuck? Tap "Pass" to skip the card. No point, new card.',
    'The other team sees the card too. Tap a banned word you heard them say to buzz: the giving team loses 1 point and the card is skipped.',
    'Most points after every team has had its turns wins.'
  ]
};

const CATS = ['everyday', 'food', 'places', 'people', 'animals', 'objects', 'activities'];
const TEAM_DEFS = [
  { id: 'A', name: 'Team A', color: '#f87171' },
  { id: 'B', name: 'Team B', color: '#60a5fa' }
];

const settings = [
  { key: 'turnsPerTeam', label: 'Turns per team', tv: true, type: 'select', default: 3, options: [
    { value: 2, label: '2 turns each' }, { value: 3, label: '3 turns each' }, { value: 4, label: '4 turns each' }
  ] },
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
  ], help: 'Tick any combination.' }
];

// End-of-turn recap. It also names who gives clues next, so it doubles as
// the "get ready" beat before the next turn's clock starts.
const RECAP_MS = 7000;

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
  const members = keepTeams(prev, ids) || freshTeams(ids);
  const state = {
    phase: 'play', turn: 1,
    turnsPerTeam: Number(s.turnsPerTeam) || 3,
    totalTurns: (Number(s.turnsPerTeam) || 3) * 2,
    turnTime: Number(s.turnTime) || 60,
    category: selList(s.category, CATS),
    pool: cardPool(s), deck: [], used: [],
    names: {}, colors: {}, teamOf: {},
    members, giverIdx: { A: -1, B: -1 },
    scores: { A: 0, B: 0 },
    giver: null, card: null,
    turnGot: 0, turnPassed: 0, turnBuzzed: 0, lastBuzz: null,
    // The card that just left play (got / pass / buzz), for the TV card slide.
    lastMove: null, moveNo: 0,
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
  return card;
}

function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }
function teamIdForTurn(turn) { return turn % 2 === 1 ? 'A' : 'B'; }
function teamDef(id) { return TEAM_DEFS.find((t) => t.id === id); }

// Next clue-giver for a team: round-robin through its connected members.
function nextGiver(state, ctx, teamId) {
  const connected = new Set(connectedIds(ctx));
  const list = state.members[teamId].filter((pid) => connected.has(pid));
  if (!list.length) return null;
  state.giverIdx[teamId] = (state.giverIdx[teamId] + 1) % list.length;
  return list[state.giverIdx[teamId]];
}

// Who would give clues next for a team, without moving the rotation
// (the recap shows "Up next" before the turn really starts).
function peekGiver(state, ctx, teamId) {
  const connected = new Set(connectedIds(ctx));
  const list = state.members[teamId].filter((pid) => connected.has(pid));
  if (!list.length) return null;
  return list[(state.giverIdx[teamId] + 1) % list.length];
}

// The card leaves play: remember it for the TV slide, then deal the next one.
function moveOn(state, kind, extra) {
  state.moveNo = (state.moveNo || 0) + 1;
  state.lastMove = Object.assign({ kind, word: state.card.word, n: state.moveNo, at: Date.now() }, extra || {});
  state.card = drawCard(state);
  state.step += 1;
}
// A double tap (or two buzzers at once) must not hit the next card too:
// moves may name the card they were meant for, and a stale one is ignored.
function staleCard(state, msg) {
  return msg && msg.card !== undefined && msg.card !== null && msg.card !== '' && String(msg.card) !== String(state.card && state.card.id);
}

// A team with nobody connected cannot play. Returns the team id that is
// still alive, or null when the game cannot go on.
function aliveTeam(state, ctx) {
  const connected = new Set(connectedIds(ctx));
  const alive = TEAM_DEFS.filter((t) => state.members[t.id].some((pid) => connected.has(pid)));
  return alive.length === 1 ? alive[0].id : (alive.length === 0 ? null : 'both');
}

function startTurn(state, ctx) {
  ctx.clearTimer('tb');
  state.timerEnds = null;
  state.phase = 'play';
  if (state.turn > state.totalTurns) { finish(state, ctx); return; }
  const alive = aliveTeam(state, ctx);
  if (alive === null) { finish(state, ctx, []); return; }
  if (alive !== 'both') { finish(state, ctx, state.members[alive].slice()); return; }
  const teamId = teamIdForTurn(state.turn);
  const giver = nextGiver(state, ctx, teamId);
  if (!giver) { finish(state, ctx, state.members[teamId === 'A' ? 'B' : 'A'].slice()); return; }
  state.giver = giver;
  state.card = drawCard(state);
  state.turnGot = 0;
  state.turnPassed = 0;
  state.turnBuzzed = 0;
  state.lastBuzz = null;
  state.lastMove = null;
  state.turnCards = { got: [], passed: [], buzzed: [] };
  state.step += 1;
  timer(state, ctx, state.turnTime, (st, c) => endTurn(st, c));
}

function endTurn(state, ctx) {
  if (state.phase !== 'play') return;
  ctx.clearTimer('tb');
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
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
  if (winners !== undefined) {
    state.winners = winners;
  } else {
    const top = Math.max(state.scores.A, state.scores.B);
    const winTeams = TEAM_DEFS.filter((t) => state.scores[t.id] === top).map((t) => t.id);
    state.winners = winTeams.flatMap((tid) => state.members[tid].slice());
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

const actions = {
  // Clue-giver: the team shouted the word. +1, new card.
  got(state, actor, msg, ctx) {
    if (state.phase !== 'play') return;
    if (actor.id !== state.giver) { ctx.fail('Only the clue-giver taps Got it.'); return; }
    if (staleCard(state, msg)) return;
    const teamId = teamIdForTurn(state.turn);
    state.scores[teamId] += 1;
    state.turnGot += 1;
    state.turnCards.got.push(state.card.word);
    moveOn(state, 'got');
  },
  // Clue-giver: skip this card, no point, new card.
  pass(state, actor, msg, ctx) {
    if (state.phase !== 'play') return;
    if (actor.id !== state.giver) { ctx.fail('Only the clue-giver can pass.'); return; }
    if (staleCard(state, msg)) return;
    state.turnPassed += 1;
    state.turnCards.passed.push(state.card.word);
    moveOn(state, 'pass');
  },
  // Opposing team: the clue-giver said a banned word. -1 for the giving
  // team and the card is skipped. Tap a banned word to name it, or buzz
  // without one. Scores can go below zero, so a buzz always stings.
  buzz(state, actor, msg, ctx) {
    if (state.phase !== 'play') return;
    const word = msg ? msg.word : undefined;
    const teamId = teamIdForTurn(state.turn);
    if (state.teamOf[actor.id] === teamId) { ctx.fail('Only the other team can buzz.'); return; }
    if (actor.id === state.giver) { ctx.fail('Only the other team can buzz.'); return; }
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
    moveOn(state, 'buzz', { banned: named, byName: state.lastBuzz.byName });
  },
  // Host/TV: end this turn early, or move on from the end-of-turn recap.
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'play') endTurn(state, ctx);
    else if (state.phase === 'recap') startTurn(state, ctx);
  }
};

// Test bots: the clue-giver scores most cards and passes some; the other
// team buzzes a banned word now and then. Out-loud guessing cannot be
// simulated, so the giver auto-scores after a beat instead.
function bot(state, pid, ctx) {
  if (state.phase !== 'play') return null;
  if (pid === state.giver) {
    const r = Math.random();
    if (r < 0.65) return { type: 'got', card: state.card.id };
    if (r < 0.85) return { type: 'pass', card: state.card.id };
    return null;
  }
  const teamId = teamIdForTurn(state.turn);
  if (state.teamOf[pid] && state.teamOf[pid] !== teamId && state.card) {
    if (Math.random() < 0.06) {
      return { type: 'buzz', card: state.card.id, word: state.card.banned[Math.floor(Math.random() * state.card.banned.length)] };
    }
  }
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (!state.teamOf[p.id]) {
    // Join the smaller team.
    const teamId = state.members.A.length <= state.members.B.length ? 'A' : 'B';
    state.teamOf[p.id] = teamId;
    state.members[teamId].push(p.id);
  }
}
function playerLeft(state, pid, ctx) {
  if (state.phase === 'over') return;
  // Judge the teams without the leaver: the server calls this before
  // removing them from ctx.players, so exclude them here.
  const without = { players: ctx.players.filter((p) => p.id !== pid) };
  const alive = aliveTeam(state, without);
  if (alive === null) { finish(state, ctx, []); return; }
  if (alive !== 'both') { finish(state, ctx, state.members[alive].filter((x) => x !== pid)); return; }
  // The clue-giver left mid-turn: end the turn so play moves on.
  if (pid === state.giver) endTurn(state, ctx);
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const teamId = state.phase === 'play' ? teamIdForTurn(state.turn) : null;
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
    card: canSeeCard ? { id: state.card.id, word: state.card.word, banned: state.card.banned.slice(), category: state.card.category } : null,
    // Cards dealt this turn (the TV deck counter) and the card that just
    // left play. Its word is safe to show: it is out of the game now.
    cardNo: state.phase === 'play' ? state.turnGot + state.turnPassed + state.turnBuzzed + 1 : 0,
    lastMove: state.phase === 'play' && state.lastMove ? Object.assign({}, state.lastMove) : null,
    turnTime: state.turnTime,
    turnGot: state.turnGot, turnPassed: state.turnPassed, turnBuzzed: state.turnBuzzed,
    lastBuzz: state.lastBuzz ? { by: state.lastBuzz.by, byName: state.lastBuzz.byName, word: state.lastBuzz.word, at: state.lastBuzz.at } : null,
    teams: TEAM_DEFS.map((t) => ({
      id: t.id, name: t.name, color: t.color, score: state.scores[t.id],
      members: state.members[t.id].filter((pid) => ctx.players.some((p) => p.id === pid)).map((pid) => P(pid)),
      giver: teamId === t.id && state.giver ? P(state.giver) : null
    })),
    history: state.history.map(mapTurn),
    // The turn that just ended, shown on the end-of-turn recap screen
    // before the next team starts. Null in every other phase.
    recap: state.phase === 'recap' && state.history.length ? mapTurn(state.history[state.history.length - 1]) : null,
    upNext: state.phase === 'recap' ? (() => {
      const t = teamIdForTurn(state.turn);
      const pid = peekGiver(state, ctx, t);
      return pid ? { team: t, teamName: teamDef(t).name, giver: P(pid) } : null;
    })() : null,
    winners: state.winners || null,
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

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, bot, teamIdForTurn };
