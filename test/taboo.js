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
check('each ban is distinct and nonempty', CARDS.every((c) => {
  const words = c.banned.map((b) => b.trim().toLowerCase());
  return words.every(Boolean) && new Set(words).size === 5;
}));
check('an -ing target does not ban its own verb', CARDS.every((c) => {
  const target = c.word.toLowerCase();
  return !target.endsWith('ing') || !c.banned.some((b) => b.toLowerCase().replace(/e$/, '') + 'ing' === target);
}));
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
  check('game starts at the ready step: giver named, no card, no clock yet', state.phase === 'ready' && !!state.giver && !state.card && !viewAs(state, state.giver, ctx).card);
  let refused = false;
  try { act(state, ctx, state.members.B.find((pid) => pid !== 'p0'), 'start'); } catch (e) { refused = e.isGameError; }
  check('ready: only the clue-giver (or host) starts the turn', refused && state.phase === 'ready');
  act(state, ctx, state.giver, 'start');
  check('Start my turn deals the card and starts the clock', state.phase === 'play' && !!state.card && !!state.timerEnds);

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
      check('turn ' + turn + ': recap moves on to the next turn\'s ready step', state.phase === 'ready' && state.turn === turn + 1, 'phase=' + state.phase + ' turn=' + state.turn);
      act(state, ctx, state.giver, 'start');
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
  check('rematch resets the scores and goes to the ready step', again.phase === 'ready' && again.scores.A === 0 && again.scores.B === 0 && again.turn === 1);
  act(again, ctx, again.giver, 'start');
  check('rematch deals a new card', !!again.card && again.used.length === 1);
})();

// ---------------------------------------------------------------- double taps, card slide data, up next
(function doubleTaps() {
  const { ctx } = fakeCtx(PLAYERS, { turnsPerTeam: 2, turnTime: 60, category: 'all' });
  const state = mod.setup(ctx);
  act(state, ctx, state.giver, 'start');
  const t = mod.teamIdForTurn(1);
  const g = state.giver;
  const opp = state.members[t === 'A' ? 'B' : 'A'];
  let n = state.cardNo;
  act(state, ctx, g, 'got', { card: n });
  act(state, ctx, g, 'got', { card: n }); // the same tap arriving twice
  check('a double tap on Got it scores one card, not two', state.scores[t] === 1 && state.turnGot === 1, 'score=' + state.scores[t]);
  const tv = viewAs(state, 'tv', ctx, true);
  check('TV gets the card that just left (word + got) for the slide', tv.lastCard && tv.lastCard.kind === 'got' && tv.lastCard.word && tv.turnCardNo === 2, JSON.stringify(tv.lastCard));
  check('TV still never sees the live word', tv.card === null && tv.lastCard.word !== state.card.word);
  n = state.cardNo;
  act(state, ctx, opp[0], 'buzz', { card: n, word: state.card.banned[0] });
  act(state, ctx, opp[1], 'buzz', { card: n }); // second buzzer, same card
  check('two buzzes on the same card cost one point', state.scores[t] === 0 && state.turnBuzzed === 1, 'score=' + state.scores[t]);
  check('TV gets the buzzed card to slide, never the live one', (() => { const v = viewAs(state, 'tv', ctx, true); return v.card === null && v.lastCard && v.lastCard.kind === 'buzz' && v.lastCard.word !== state.card.word; })());
  check('buzz without a card number still works', (() => { const b = state.turnBuzzed; act(state, ctx, opp[0], 'buzz', {}); return state.turnBuzzed === b + 1; })());
  check('phone gets the card number for the double-tap guard', viewAs(state, g, ctx).cardNo === state.cardNo);
  act(state, ctx, 'p0', 'next');
  const rv = viewAs(state, 'tv', ctx, true);
  check('recap names who gives clues next', state.phase === 'recap' && rv.upNext && rv.upNext.team === 'B' && state.members.B.includes(rv.upNext.giver.id));
  act(state, ctx, 'p0', 'next');
  check('the named player really gives clues next', state.giver === rv.upNext.giver.id, state.giver + ' vs ' + rv.upNext.giver.id);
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
  check('recap moves on with a new clue-giver', state.phase === 'ready' && state.turn === 2 && state.giver !== giver, 'turn=' + state.turn + ' giver=' + state.giver);
})();

// ---------------------------------------------------------------- ready step, Everyone once, rotation on rematch
(function readyStep() {
  const timers = {};
  const ctx = { settings: { turnTime: 60, category: 'all' }, players: PLAYERS.slice(0, 5),
    fail(m) { throw new GameError(m); }, win() {}, setTimer(k, ms, fn) { timers[k] = { ms, fn }; }, clearTimer(k) { delete timers[k]; } };
  mod.settings.forEach((s) => { if (ctx.settings[s.key] === undefined) ctx.settings[s.key] = s.default; });
  check('default turns is Everyone once', mod.settings.find((s) => s.key === 'turnsPerTeam').default === 'all');
  const state = mod.setup(ctx);
  check('Everyone once: 5 players (3 v 2) play 3 turns per team', state.turnsPerTeam === 3 && state.totalTurns === 6, state.totalTurns);
  check('ready: a 20 second timer auto-starts the turn', timers.tb && timers.tb.ms === 20000);
  const tvv = viewAs(state, 'tv', ctx, true);
  check('ready: TV knows the giver and their team, never a card', tvv.phase === 'ready' && tvv.giver && tvv.giver.id === state.giver && tvv.turnTeam === 'A' && tvv.card === null);
  timers.tb.fn(state, ctx);
  check('ready: auto-start deals a card and starts the turn clock', state.phase === 'play' && !!state.card && timers.tb.ms === 60000);
  // Host can start a turn too.
  act(state, ctx, 'p0', 'next'); act(state, ctx, 'p0', 'next');
  check('host Next on the recap goes to ready, host can start it', state.phase === 'ready');
  act(state, ctx, 'p0', 'start');
  check('host start works', state.phase === 'play');
  // Play out the game, then rematch: rotation carries on.
  while (state.phase !== 'over') { if (state.phase === 'ready') act(state, ctx, 'p0', 'start'); else act(state, ctx, 'p0', 'next'); }
  const givers = state.history.map((h) => h.giver);
  check('Everyone once: every player gave clues', new Set(givers).size === 5, givers.join(','));
  const lastA = state.lastGiver.A;
  const again = mod.setup(ctx, state);
  const lineA = state.members.A, want = lineA[(lineA.indexOf(lastA) + 1) % lineA.length];
  // Team B has 2 players and 3 turns, so one of them went twice. Next game, the other one goes first.
  const bTwice = state.members.B.find((pid) => givers.filter((x) => x === pid).length === 2);
  act(again, ctx, 'p0', 'start'); act(again, ctx, 'p0', 'next'); act(again, ctx, 'p0', 'next');
  check('rematch: the clue-giver rotation carries on, so nobody is skipped', again.history[0].giver === want && again.phase === 'ready' && again.giver !== bTwice && state.members.B.includes(again.giver), again.history[0].giver + ' vs ' + want + ', B: ' + again.giver + ' (twice: ' + bTwice + ')');
  // Giver away at the ready step: the turn is skipped, nothing scored.
  const s2 = mod.setup(ctx);
  const g = s2.giver;
  check('ready: an away clue-giver is skipped', mod.autoSkip(s2, g, ctx) && s2.phase === 'recap' && s2.history[0].got === 0);
})();

// ---------------------------------------------------------------- undo a mistaken buzz
(function undoBuzz() {
  const timers = {};
  const ctx = { settings: { turnsPerTeam: 2, turnTime: 60, category: 'all' }, players: PLAYERS,
    fail(m) { throw new GameError(m); }, win() {}, setTimer(k, ms, fn) { timers[k] = { ms, fn }; }, clearTimer(k) { delete timers[k]; } };
  const state = mod.setup(ctx);
  act(state, ctx, state.giver, 'start');
  const t = mod.teamIdForTurn(1), g = state.giver;
  const opp = state.members[t === 'A' ? 'B' : 'A'];
  const guesser = state.members[t].find((p) => p !== g && p !== 'p0');
  act(state, ctx, g, 'got');
  const card = state.card, score = state.scores[t];
  act(state, ctx, opp[0], 'buzz', { word: card.banned[1] });
  const next = state.card;
  check('buzz: a 5 second undo window opens', timers.tbu && timers.tbu.ms === 5000 && viewAs(state, g, ctx).undoUntil > Date.now());
  let refused = false;
  try { act(state, ctx, guesser, 'undoBuzz'); } catch (e) { refused = e.isGameError; }
  check('undo: a teammate who is not the giver or host is refused', refused && state.scores[t] === score - 1);
  act(state, ctx, g, 'undoBuzz');
  check('undo: the card and the point come back', state.card.id === card.id && state.scores[t] === score && state.turnBuzzed === 0 && state.turnCards.buzzed.length === 0, JSON.stringify(state.scores));
  check('undo: TV says the buzz was taken back, the window closes', (() => { const v = viewAs(state, 'tv', ctx, true); return v.lastBuzz.undone && v.undoUntil === null && !timers.tbu; })());
  act(state, ctx, g, 'got');
  check('undo: the card dealt after the buzz comes up next', state.card.id === next.id);
  // Host can undo; a second undo is refused; a got after the buzz closes the window.
  act(state, ctx, opp[0], 'buzz', {});
  act(state, ctx, 'p0', 'undoBuzz');
  check('undo: the host can undo too', state.turnBuzzed === 0);
  refused = false;
  try { act(state, ctx, g, 'undoBuzz'); } catch (e) { refused = e.isGameError; }
  check('undo: only once per buzz', refused);
  act(state, ctx, opp[0], 'buzz', {});
  act(state, ctx, g, 'got');
  refused = false;
  try { act(state, ctx, g, 'undoBuzz'); } catch (e) { refused = e.isGameError; }
  check('undo: closed once the next card is settled', refused && state.turnBuzzed === 1);
  act(state, ctx, opp[0], 'buzz', {});
  timers.tbu.fn(state, ctx);
  refused = false;
  try { act(state, ctx, g, 'undoBuzz'); } catch (e) { refused = e.isGameError; }
  check('undo: closed after 5 seconds', refused && state.turnBuzzed === 2 && viewAs(state, g, ctx).undoUntil === null);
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

// ---------------------------------------------------------------- screens draw every view
// The TV and phone client run in a sandbox (stub PG and document) over whole
// bot games: no errors, no undefined/NaN, the right sounds, never the whoosh.
(function screens() {
  const fs = require('fs'), vm = require('vm'), path = require('path');
  let def = null;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PG = { icon: require('../public/js/icons').icon, esc, avatar: (p) => '<span class="avatar">' + esc(p && p.name) + '</span>', register: (id, d) => { def = d; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'taboo.js'), 'utf8'),
    { PG, document: { addEventListener() {} }, window: {}, setTimeout: () => 0, clearTimeout() {}, console, Date, Math });
  check('client registers tv, phone, art; quiet phases (no shell whoosh)', def && def.tv && def.phone && def.quietPhases === true && /<svg/.test(def.art()));
  const players = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, name: 'Bot ' + (i + 1), color: '#fff', connected: true }));
  const settings = {};
  mod.settings.forEach((x) => { settings[x.key] = x.default; });
  let clean = true, overs = 0, tvSlide = false, upNext = false;
  const sfx = new Set();
  for (let game = 0; game < 3; game++) {
    const timers = {};
    const ctx = (actor) => ({ mode: game === 2 ? 'phones' : 'tv', settings, players, actor,
      fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
      setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } });
    const state = mod.setup(ctx(null));
    let prevTv = null; const prevPh = {};
    const api = (me, screen, prev, host) => ({ me, mode: 'tv', isController: screen || host, isHost: host, prev, now: () => Date.now(), action() {}, toast() {},
      sfx: (x) => sfx.add(x), render: (el, h) => { if (/undefined|NaN|\[object /.test(h)) clean = false; if (/tb-gone/.test(h)) tvSlide = true; if (/tb-upnext/.test(h)) upNext = true; } });
    for (let step = 0; step < 3000 && state.phase !== 'over'; step++) {
      let acted = false;
      for (const p of players) {
        const actor = { id: p.id, name: p.name, isController: p.id === 'a' };
        const msg = mod.bot(state, p.id, ctx(actor));
        if (!msg) continue;
        try { mod.actions[msg.type](state, actor, msg, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) { const k = Object.keys(timers)[0]; if (!k) break; const fn = timers[k]; delete timers[k]; fn(state, ctx(null)); }
      const tv = JSON.parse(JSON.stringify(mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx(null))));
      def.tv({}, tv, api(null, true, prevTv, false)); prevTv = tv;
      players.forEach((p) => {
        const v = JSON.parse(JSON.stringify(mod.view(state, { id: p.id }, ctx(null))));
        def.phone({}, v, api({ id: p.id, name: p.name }, false, prevPh[p.id] || null, p.id === 'a')); prevPh[p.id] = v;
      });
    }
    if (state.phase === 'over') overs++;
  }
  check('screens: 3 bot games drawn to the end, no undefined/NaN', overs === 3 && clean);
  check('TV shows the card slide and the Up next card', tvSlide && upNext);
  // Got = correct (rising with a streak), pass = skip, buzz = bad. The shell ticks the clock, so the game never does.
  check('TV sounds: correct, skip, bad, start; never whoosh or tick', sfx.has('correct') && sfx.has('skip') && sfx.has('bad') && sfx.has('start') && !sfx.has('whoosh') && !sfx.has('tick'), [...sfx].join(','));
})();

// ---------------------------------------------------------------- looks
// The host's "Look" setting: every look draws the TV and every phone through a
// whole bot game, themeOf names it (unknown or missing falls back to Classic),
// and the CSS for each look is scoped to Taboo.
(function looks() {
  const fs = require('fs'), vm = require('vm'), path = require('path');
  let def = null;
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PG = { icon: require('../public/js/icons').icon, esc, avatar: (p) => '<span class="avatar">' + esc(p && p.name) + '</span>', register: (id, d) => { def = d; } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'taboo.js'), 'utf8'),
    { PG, document: { addEventListener() {} }, window: {}, setTimeout: () => 0, clearTimeout() {}, console, Date, Math });
  const look = mod.settings.find((x) => x.key === 'look');
  const ids = look ? look.options.map((o) => o.value) : [];
  check('looks: setting has classic (default), arcade, zine', look && look.default === 'classic' && ids.join() === 'classic,arcade,zine' && look.label === 'Look');
  check('looks: themeOf falls back to classic', def.themeOf({}) === 'classic' && def.themeOf({ look: 'nope' }) === 'classic' && def.themeOf(undefined) === 'classic');
  const players = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: 'Bot ' + (i + 1), color: '#fff', connected: true }));
  ids.forEach((id) => {
    const settings = {};
    mod.settings.forEach((x) => { settings[x.key] = x.default; });
    settings.look = id;
    const timers = {};
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor,
      fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
      setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } });
    const state = mod.setup(ctx(null));
    let draws = 0, errs = 0, bad = 0;
    const phases = new Set();
    const api = (me, screen, host) => ({ me, mode: 'tv', isController: screen || host, isHost: host, prev: null, now: () => Date.now(), action() {}, toast() {}, sfx() {},
      render: (el, h) => { draws++; if (/undefined|NaN|\[object /.test(h)) bad++; } });
    const drawAll = () => {
      phases.add(state.phase);
      try {
        def.tv({}, JSON.parse(JSON.stringify(mod.view(state, { id: 'tv', isScreen: true, isController: true }, ctx(null)))), api(null, true, false));
        players.forEach((p) => def.phone({}, JSON.parse(JSON.stringify(mod.view(state, { id: p.id }, ctx(null)))), api({ id: p.id, name: p.name }, false, p.id === 'a')));
      } catch (e) { errs++; console.log(e.stack); }
    };
    drawAll();
    for (let step = 0; step < 3000 && state.phase !== 'over'; step++) {
      let acted = false;
      for (const p of players) {
        const actor = { id: p.id, name: p.name, isController: p.id === 'a' };
        const msg = mod.bot(state, p.id, ctx(actor));
        if (!msg) continue;
        try { mod.actions[msg.type](state, actor, msg, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) { const k = Object.keys(timers)[0]; if (!k) break; const fn = timers[k]; delete timers[k]; fn(state, ctx(null)); }
      if (step % 7 === 0 || state.phase !== 'play') drawAll();
    }
    drawAll();
    check('looks: ' + id + ' draws TV and phones through a whole game', errs === 0 && bad === 0 && draws > 40 && phases.has('ready') && phases.has('play') && phases.has('recap') && phases.has('over'),
      'draws=' + draws + ' errs=' + errs + ' bad=' + bad + ' phases=' + [...phases].join(','));
    check('looks: themeOf names ' + id, def.themeOf({ look: id }) === id);
  });
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'taboo.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const scoped = /g-taboo\[data-gtheme="(arcade|zine)"\]|\.skin-themed\.g-taboo\[data-gtheme="classic"\]/;
  const leaks = css.split(/\}/).filter((rule) => /data-gtheme/.test(rule) && rule.split(',').some((sel) => /data-gtheme/.test(sel) && !scoped.test(sel)));
  check('looks: Taboo CSS is scoped and Classic only targets Themed', /g-taboo\[data-gtheme="arcade"\]/.test(css) && /g-taboo\[data-gtheme="zine"\]/.test(css) && /\.skin-themed\.g-taboo\[data-gtheme="classic"\]/.test(css) && !leaks.length, leaks.slice(0, 2).join(' | '));
})();

console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
process.exit(failed ? 1 : 0);
