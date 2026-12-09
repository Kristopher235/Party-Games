// Taboo checks: card bank, got/pass/buzz scoring, view gating (TV and the
// guessing team never see the word), a full simulated game played through
// the module with a fake ctx, and bots alone playing to game over.
// Run with: node test/taboo.js
const mod = require('../games/taboo');
const CARDS = require('../games/data/taboo-cards');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// Fake ctx: timers are no-ops (the test drives phases with actions),
// fail() throws like the real core, win() records winners.
function fakeCtx(players, settings) {
  const wins = [];
  return {
    ctx: {
      settings, players,
      fail(m) { throw new GameError(m); },
      win(ids) { wins.push(...(ids || [])); },
      setTimer() {}, clearTimer() {}
    },
    wins
  };
}
const PLAYERS = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'].map((name, i) => ({
  id: 'p' + i, name, color: '#fff', emoji: '😀', connected: true
}));
function viewAs(state, pid, ctx, isScreen) {
  const viewer = { id: pid, name: 'X', isScreen: !!isScreen, isHost: pid === 'p0', isController: pid === 'p0' };
  return mod.view(state, viewer, ctx);
}
const act = (state, ctx, pid, type, msg) =>
  mod.actions[type](state, { id: pid, name: (PLAYERS.find((p) => p.id === pid) || {}).name, isController: pid === 'p0' }, msg || {}, ctx);

// ---------------------------------------------------------------- bank
check('bank has 281 cards', CARDS.length === 281, String(CARDS.length));
const cats = {};
CARDS.forEach((c) => { cats[c.category] = (cats[c.category] || 0) + 1; });
check('bank covers 7 categories, none thin', Object.keys(cats).length === 7 && Object.values(cats).every((n) => n >= 20), JSON.stringify(cats));
check('no duplicate card ids', new Set(CARDS.map((c) => c.id)).size === CARDS.length);
check('no duplicate words', new Set(CARDS.map((c) => c.word.toLowerCase())).size === CARDS.length);
check('every card has exactly 5 banned words', CARDS.every((c) => c.banned.length === 5));
check('no banned word is the target itself', CARDS.every((c) => !c.banned.some((b) => b.toLowerCase() === c.word.toLowerCase())));
check('no banned word is part of the target word', CARDS.every((c) => {
  const t = c.word.toLowerCase().replace(/\s+/g, '');
  return !c.banned.some((b) => t.includes(b.toLowerCase().replace(/\s+/g, '')));
}));
check('every card has a word and a category', CARDS.every((c) => c.word && c.category));

// ---------------------------------------------------------------- one game, driven by hand
(function fullGame() {
  const { ctx, wins } = fakeCtx(PLAYERS, { turnsPerTeam: 2, turnTime: 60, category: 'all' });
  const state = mod.setup(ctx);
  check('setup splits 6 players into two teams of 3', state.members.A.length === 3 && state.members.B.length === 3, JSON.stringify(state.members));
  check('turn 1 is Team A, 4 turns total', mod.teamIdForTurn(1) === 'A' && state.totalTurns === 4);
  check('game starts in play with a card', state.phase === 'play' && !!state.card);

  // View gating on turn 1 (Team A giving clues).
  const giver = state.giver;
  const teamA = state.members.A, teamB = state.members.B;
  const guesser = teamA.find((pid) => pid !== giver);
  const buzzer = teamB[0];
  check('TV never sees the word', viewAs(state, 'tv', ctx, true).card === null);
  check('clue-giver sees the word and 5 banned words', (() => { const v = viewAs(state, giver, ctx); return v.card && v.card.word === state.card.word && v.card.banned.length === 5; })());
  check('guessing teammate does NOT see the word', viewAs(state, guesser, ctx).card === null);
  check('opposing team sees the word (they police it)', (() => { const v = viewAs(state, buzzer, ctx); return v.card && v.card.word === state.card.word; })());
  check('giver view says isGiver, buzzer view says isBuzzer', viewAs(state, giver, ctx).me.isGiver && viewAs(state, buzzer, ctx).me.isBuzzer && !viewAs(state, guesser, ctx).me.isBuzzer);

  // Wrong-actor refusals.
  let threw = false;
  try { act(state, ctx, guesser, 'got'); } catch (e) { threw = e.isGameError; }
  check('only the clue-giver can tap Got it', threw && state.phase === 'play');
  threw = false;
  try { act(state, ctx, guesser, 'buzz', { word: state.card.banned[0] }); } catch (e) { threw = e.isGameError; }
  check('the giving team can not buzz its own turn', threw);
  threw = false;
  try { act(state, ctx, buzzer, 'buzz', { word: 'notabannedword' }); } catch (e) { threw = e.isGameError; }
  check('buzzing a word that is not banned is refused', threw);

  // Play all 4 turns: giver gets 2, passes 1, buzzer buzzes once with a
  // named banned word, host ends the turn. Net per turn: +2 −1 = +1.
  const seenCards = new Set();
  for (let turn = 1; turn <= 4; turn++) {
    const g = state.giver;
    const opp = state.members[mod.teamIdForTurn(turn) === 'A' ? 'B' : 'A'][0];
    const before = state.scores[mod.teamIdForTurn(turn)];
    seenCards.add(state.card.id);
    act(state, ctx, g, 'got'); seenCards.add(state.card.id);
    act(state, ctx, g, 'got'); seenCards.add(state.card.id);
    act(state, ctx, g, 'pass'); seenCards.add(state.card.id);
    const banned = state.card.banned[2];
    act(state, ctx, opp, 'buzz', { word: banned });
    check('turn ' + turn + ': buzz names the word and costs a point',
      state.lastBuzz.word === banned && state.scores[mod.teamIdForTurn(turn)] === before + 1, 'score=' + state.scores[mod.teamIdForTurn(turn)]);
    act(state, ctx, 'p0', 'next');
    if (turn < 4) {
      // End-of-turn recap: the cards guessed, passed and buzzed this turn,
      // shown before the next team starts.
      check('turn ' + turn + ': recap shows the turn\'s cards',
        state.phase === 'recap' && (() => { const v = viewAs(state, 'tv', ctx, true); return v.recap && v.recap.turn === turn && v.recap.cards.got.length === 2 && v.recap.cards.passed.length === 1 && v.recap.cards.buzzed.length === 1 && v.recap.cards.buzzed[0].banned === banned; })(), state.phase);
      check('turn ' + turn + ': TV never sees the word, even on the recap', viewAs(state, 'tv', ctx, true).card === null);
      act(state, ctx, 'p0', 'next');
      check('turn ' + turn + ': recap moves on to the next turn', state.phase === 'play' && state.turn === turn + 1, 'phase=' + state.phase + ' turn=' + state.turn);
    }
  }
  check('4 turns reach game over', state.phase === 'over', state.phase);
  check('no card repeats in the game', new Set(state.used).size === state.used.length && state.used.length === 20, 'used=' + state.used.length);
  check('points add up: each team +1 per turn, 2 turns each', state.scores.A === 2 && state.scores.B === 2, JSON.stringify(state.scores));
  check('tie: both teams win', state.winners.length === 6 && wins.length === 6, 'winners=' + state.winners.length);
  check('history records all 4 turns with their cards', state.history.length === 4 && state.history.every((h) => h.got === 2 && h.passed === 1 && h.buzzed === 1 && h.cards.got.length === 2 && h.cards.passed.length === 1 && h.cards.buzzed.length === 1 && h.cards.buzzed[0].banned));
  check('clue-giver rotates within a team', state.history[0].giver !== state.history[2].giver, state.history[0].giverName + ' vs ' + state.history[2].giverName);

  // Rematch: same teams, fresh scores, straight back into play.
  const before = { A: state.members.A.slice(), B: state.members.B.slice() };
  const again = mod.setup(fakeCtx(PLAYERS, { turnsPerTeam: 2, turnTime: 60, category: 'all' }).ctx, state);
  check('rematch keeps the teams', JSON.stringify(again.members.A.slice().sort()) === JSON.stringify(before.A.slice().sort()) && JSON.stringify(again.members.B.slice().sort()) === JSON.stringify(before.B.slice().sort()), JSON.stringify(again.members));
  check('rematch resets the scores and starts playing', again.phase === 'play' && again.scores.A === 0 && again.scores.B === 0 && again.turn === 1);
  check('rematch deals a new card', !!again.card && again.used.length === 1);
})();

// ---------------------------------------------------------------- giver leaves mid-turn
(function giverLeaves() {
  const { ctx } = fakeCtx(PLAYERS, { turnsPerTeam: 3, turnTime: 60, category: 'all' });
  const state = mod.setup(ctx);
  const giver = state.giver;
  const ctx2 = fakeCtx(PLAYERS.map((p) => (p.id === giver ? Object.assign({}, p, { connected: false }) : p)), { turnsPerTeam: 3, turnTime: 60, category: 'all' }).ctx;
  mod.playerLeft(state, giver, ctx2);
  check('clue-giver leaving ends the turn into the recap', state.phase === 'recap' && state.turn === 2, 'phase=' + state.phase + ' turn=' + state.turn);
  act(state, ctx2, 'p0', 'next');
  check('recap moves on with a new clue-giver', state.phase === 'play' && state.turn === 2 && state.giver !== giver, 'turn=' + state.turn + ' giver=' + state.giver);
})();

// ---------------------------------------------------------------- bots alone
(function botsAlone() {
  const players = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, name: 'Bot ' + (i + 1), color: '#fff', connected: true }));
  const settings = {};
  mod.settings.forEach((s) => { settings[s.key] = s.default; });
  let finished = 0, moves = 0, buzzes = 0, gots = 0;
  for (let game = 0; game < 4; game++) {
    const timers = {};
    const ctx = (actor) => ({
      mode: 'tv', settings, players, actor, meta: mod.meta,
      fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
      setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; }
    });
    const state = mod.setup(ctx(null));
    for (let step = 0; step < 4000 && state.phase !== 'over'; step++) {
      let acted = false;
      for (const p of players) {
        const actor = { id: p.id, name: p.name, isScreen: false, isHost: p.id === 'a', isController: p.id === 'a', isBot: true };
        const msg = mod.bot(state, p.id, ctx(actor));
        if (!msg) continue;
        try {
          mod.actions[msg.type](state, actor, msg, ctx(actor));
          acted = true; moves++;
          if (msg.type === 'buzz') buzzes++;
          if (msg.type === 'got') gots++;
          break;
        } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) { const k = Object.keys(timers)[0]; if (!k) break; const fn = timers[k]; delete timers[k]; fn(state, ctx(null)); }
    }
    if (state.phase === 'over' && state.winners && state.winners.length) finished++;
  }
  check('bots alone play Taboo to the end', finished === 4, moves + ' moves');
  check('bots score and buzz along the way', gots > 0 && buzzes > 0, 'got=' + gots + ' buzz=' + buzzes);
})();

console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
process.exit(failed ? 1 : 0);
