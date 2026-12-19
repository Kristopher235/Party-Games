// Direct checks for Fibbage: bot-only games to game over, scoring adds up
// vs history, lies stay anonymous before the reveal, the truth is always in
// the pile, and no question repeats in a game. Run with: node test/fibbage.js
const mod = require('../games/fibbage');
const QUESTIONS = require('../games/data/fibbage-questions');
const PROMPTS = require('../games/data/about-you-prompts');
const WORDS = require('../games/data/bluff-it-words');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// --- question bank ---------------------------------------------------------
const CATS = ['general', 'science', 'history', 'geography', 'entertainment', 'sports', 'food'];
check('question bank has 113 questions', QUESTIONS.length === 113, QUESTIONS.length + ' questions');
check('question ids are unique', new Set(QUESTIONS.map((q) => q.id)).size === QUESTIONS.length);
check('every question has id, category, question, answer and hint', QUESTIONS.every((q) =>
  typeof q.id === 'string' && q.id && CATS.includes(q.category) &&
  typeof q.question === 'string' && q.question.trim().length > 3 &&
  typeof q.answer === 'string' && q.answer.trim().length > 0 &&
  typeof q.hint === 'string' && q.hint.trim().length > 0));
check('Fibbage does not draw the Thriller performer giveaway',
  QUESTIONS.every((q) => !/thriller/i.test(q.question) && !/^Michael Jackson$/i.test(q.answer)));
check('no duplicate questions', new Set(QUESTIONS.map((q) => q.question.trim().toLowerCase())).size === QUESTIONS.length);
check('all 113 category slots survive content edits', CATS.every((c) => QUESTIONS.filter((q) => q.category === c).length === (c === 'food' ? 17 : 16)),
  CATS.map((c) => c + ':' + QUESTIONS.filter((q) => q.category === c).length).join(' '));

// --- About You + Definitions banks -----------------------------------------
check('about-you bank has 90 prompts', PROMPTS.length === 90, PROMPTS.length + ' prompts');
check('prompt ids are unique', new Set(PROMPTS.map((p) => p.id)).size === PROMPTS.length);
check('every prompt has id and text with a {name} slot', PROMPTS.every((p) =>
  typeof p.id === 'string' && p.id && typeof p.text === 'string' && p.text.trim().length > 3 && p.text.includes('{name}')));
check('no duplicate prompts', new Set(PROMPTS.map((p) => p.text.trim().toLowerCase())).size === PROMPTS.length);
check('bluff-it bank has 248 words', WORDS.length === 248, WORDS.length + ' words');
check('word ids are unique', new Set(WORDS.map((w) => w.id)).size === WORDS.length);
check('every word has id, word, definition and category', WORDS.every((w) =>
  typeof w.id === 'string' && w.id && typeof w.word === 'string' && w.word.trim().length > 0 &&
  typeof w.definition === 'string' && w.definition.trim().length > 3 && typeof w.category === 'string' && w.category));
check('no duplicate words', new Set(WORDS.map((w) => w.word.trim().toLowerCase())).size === WORDS.length);
check('no true definition contains its own word', WORDS.every((w) =>
  !w.definition.toLowerCase().replace(/[^a-z0-9]/g, '').includes(w.word.toLowerCase().replace(/[^a-z0-9]/g, ''))));

// Harness like test/wouldyourather.js: timers captured, fired by hand.
function runBotGame(playerCount, settingsOverride, maxSteps) {
  const players = Array.from({ length: playerCount }, (_, i) => ({
    id: 'p' + (i + 1), name: 'Bot ' + (i + 1), color: '#fff', connected: true
  }));
  const settings = {};
  mod.settings.forEach((s) => { settings[s.key] = s.default; });
  Object.assign(settings, settingsOverride || {});
  const timers = {};
  const ctx = (actor) => ({
    mode: 'tv', test: true, settings, players, actor: actor || null, meta: mod.meta,
    fail(m) { const e = new Error(m); e.isGameError = true; throw e; },
    win() {},
    setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; }
  });
  const state = mod.setup(ctx(null));
  const seen = new Set();
  let gameErrors = 0, moves = 0;
  const viewOf = (pid, isScreen) => mod.view(state,
    isScreen ? { id: 'tv', isScreen: true, isController: true } : { id: pid, isScreen: false, isHost: pid === 'p1', isController: pid === 'p1' },
    ctx(null));
  for (let step = 0; step < (maxSteps || 6000) && state.phase !== 'over'; step++) {
    seen.add(state.phase);
    // Secrecy: during write and vote, no view may show who wrote which lie
    // or which answer is the truth, and the TV never gets a me block.
    if (state.phase === 'write' || state.phase === 'vote') {
      const tv = viewOf('tv', true);
      if ('me' in tv) throw new Error('TV view carries me');
      if (tv.truthKey !== null) throw new Error('truthKey leaked in ' + state.phase + ' phase');
      (tv.choices || []).forEach((c) => {
        if (c.author !== null) throw new Error('lie author leaked before reveal');
        if (c.truth !== null) throw new Error('truth flag leaked before reveal');
      });
      for (const p of players) {
        const v = viewOf(p.id, false);
        if (v.truthKey !== null) throw new Error('truthKey leaked to ' + p.id + ' in ' + state.phase + ' phase');
        (v.choices || []).forEach((c) => {
          if (c.author !== null) throw new Error('lie author leaked to ' + p.id + ' before reveal');
          if (c.truth !== null) throw new Error('truth flag leaked to ' + p.id + ' before reveal');
        });
        // lieKey must point at the player's own lie, never at the truth.
        if (state.phase === 'vote' && v.me.lieKey) {
          const mine = (v.choices || []).find((c) => c.key === v.me.lieKey);
          if (!mine) throw new Error('lieKey points at nothing for ' + p.id);
        }
      }
    }
    let acted = false;
    for (const p of players) {
      const actor = { id: p.id, name: p.name, isScreen: false, isHost: p.id === 'p1', isController: p.id === 'p1', isBot: true };
      const msg = mod.bot(state, p.id, ctx(actor));
      if (!msg) continue;
      try { mod.actions[msg.type](state, actor, msg, ctx(actor)); acted = true; moves++; break; }
      catch (e) { if (e.isGameError) { gameErrors++; } else throw e; }
    }
    if (!acted) {
      const k = Object.keys(timers)[0];
      if (!k) break;
      const fn = timers[k]; delete timers[k]; fn(state, ctx(null));
    }
  }
  seen.add(state.phase);
  return { state, seen, moves, gameErrors, players, settings, ctx };
}

// --- bot-only games -------------------------------------------------------
let finished = 0;
const allSeen = new Set();
let totalRounds = 0;
for (let g = 0; g < 5; g++) {
  const { state, seen, gameErrors } = runBotGame(5);
  seen.forEach((s) => allSeen.add(s));
  totalRounds += state.history.length;
  if (state.phase === 'over' && state.winners && state.winners.length) finished++;
  check('bot game ' + (g + 1) + ' reaches game over with no action errors', state.phase === 'over' && gameErrors === 0,
    state.phase + ' rounds=' + state.history.length + ' errors=' + gameErrors);
}
check('bots play 5 games to the end', finished === 5, finished + '/5');
check('bots reach every phase', ['write', 'vote', 'reveal', 'over'].every((ph) => allSeen.has(ph)),
  [...allSeen].join(','));
check('10 rounds per game with default settings', totalRounds === 50, totalRounds + ' rounds over 5 games');

// --- modes cycle in order ----------------------------------------------------
const cycled = runBotGame(5, { rounds: 7 });
check('default modes cycle Trivia, About You, Definitions, in order',
  cycled.state.phase === 'over' &&
  cycled.state.history.map((h) => h.mode).join(',') === 'trivia,aboutyou,definitions,trivia,aboutyou,definitions,trivia',
  cycled.state.history.map((h) => h.mode).join(','));
const triviaOnly = runBotGame(4, { rounds: 7, modes: ['trivia'] });
check('Trivia-only game is all Trivia rounds',
  triviaOnly.state.phase === 'over' && triviaOnly.state.history.every((h) => h.mode === 'trivia'),
  triviaOnly.state.history.map((h) => h.mode).join(','));
const defsOnly = runBotGame(4, { rounds: 7, modes: ['definitions'] });
check('Definitions-only game plays to the end, all Definitions rounds',
  defsOnly.state.phase === 'over' && defsOnly.state.history.length === 7 && defsOnly.state.history.every((h) => h.mode === 'definitions'),
  defsOnly.state.history.map((h) => h.mode).join(','));
const aboutOnly = runBotGame(5, { rounds: 7, modes: ['aboutyou'] });
check('About You-only game plays to the end, all About You rounds',
  aboutOnly.state.phase === 'over' && aboutOnly.state.history.length === 7 && aboutOnly.state.history.every((h) => h.mode === 'aboutyou'),
  aboutOnly.state.history.map((h) => h.mode).join(','));
check('About You star rotates so every player is featured',
  new Set(aboutOnly.state.history.map((h) => h.star)).size === 5,
  aboutOnly.state.history.map((h) => h.star).join(','));
const twoModes = runBotGame(4, { rounds: 6, modes: ['definitions', 'aboutyou'] });
check('two checked modes cycle in canonical order regardless of tick order',
  twoModes.state.phase === 'over' &&
  twoModes.state.history.map((h) => h.mode).join(',') === 'aboutyou,definitions,aboutyou,definitions,aboutyou,definitions',
  twoModes.state.history.map((h) => h.mode).join(','));
check('About You rounds always have a star pick (bots pick a favorite)',
  [...cycled.state.history, ...aboutOnly.state.history].filter((h) => h.mode === 'aboutyou')
    .every((h) => h.starPick && h.choices.some((c) => c.key === h.starPick && c.starPick)));

// Fixed round counts.
const short = runBotGame(3, { rounds: 7 });
check('fixed 7 rounds with 3 players plays 7 rounds', short.state.phase === 'over' && short.state.history.length === 7,
  short.state.history.length + ' rounds');
const long = runBotGame(4, { rounds: 15 });
check('fixed 15 rounds with 4 players plays 15 rounds', long.state.phase === 'over' && long.state.history.length === 15,
  long.state.history.length + ' rounds');

// --- no duplicate items in a game -----------------------------------------
const perModeIds = (state, mode) => state.history.filter((h) => h.mode === mode).map((h) => h.q.id);
check('no question repeats within a 15-round game',
  new Set(perModeIds(long.state, 'trivia')).size === perModeIds(long.state, 'trivia').length,
  perModeIds(long.state, 'trivia').join(','));
check('no word repeats within a 15-round game',
  new Set(perModeIds(long.state, 'definitions')).size === perModeIds(long.state, 'definitions').length,
  perModeIds(long.state, 'definitions').join(','));
check('no prompt repeats within a 15-round game',
  new Set(perModeIds(long.state, 'aboutyou')).size === perModeIds(long.state, 'aboutyou').length,
  perModeIds(long.state, 'aboutyou').join(','));

// --- truth always present, exactly once (Trivia + Definitions) --------------
let truthOk = true, truthDetail = '';
[short, long].forEach(({ state }) => {
  state.history.filter((h) => h.mode !== 'aboutyou').forEach((h) => {
    const truths = h.choices.filter((c) => c.truth);
    if (truths.length !== 1) { truthOk = false; truthDetail += 'R' + h.round + ': ' + truths.length + ' truths '; }
    if (truths.length === 1 && h.truthKey !== truths[0].key) { truthOk = false; truthDetail += 'R' + h.round + ': truthKey mismatch '; }
    if (truths.length === 1 && truths[0].text !== h.q.answer) { truthOk = false; truthDetail += 'R' + h.round + ': truth text is not the answer '; }
  });
  state.history.filter((h) => h.mode === 'aboutyou').forEach((h) => {
    if (h.choices.some((c) => c.truth)) { truthOk = false; truthDetail += 'R' + h.round + ': About You round has a truth '; }
    if (!h.star || !h.starPick) { truthOk = false; truthDetail += 'R' + h.round + ': About You round missing star/starPick '; }
  });
});
check('exactly one truth in every round, matching the answer', truthOk, truthDetail || 'checked ' + (short.state.history.length + long.state.history.length) + ' rounds');

// --- scoring adds up vs history --------------------------------------------
// Identical lies are merged into one entry that every author shares, so
// each author of an entry gets its points.
const authors = (c) => (c.pids && c.pids.length ? c.pids : (c.pid ? [c.pid] : []));
const { state } = runBotGame(4);
let pointsOk = true, detail = '';
state.history.forEach((h) => {
  if (h.mode === 'aboutyou') {
    // Every non-star player votes once; each vote is +100 to the author,
    // and the star's favorite gets +200 on top.
    const voteCount = Object.keys(h.votes).length;
    if (voteCount !== 3) { pointsOk = false; detail += 'R' + h.round + ': ' + voteCount + ' votes!=3 '; }
    h.choices.forEach((c) => {
      const expect = mod.VOTE_PTS * c.votes + (c.starPick ? mod.STAR_BONUS : 0);
      if (c.pts !== expect) { pointsOk = false; detail += 'R' + h.round + ': choice ' + c.key + ' pts ' + c.pts + '!=' + expect + ' '; }
    });
    Object.keys(h.votes).forEach((pid) => {
      const pick = h.choices.find((c) => c.key === h.votes[pid]);
      if (!pick) { pointsOk = false; detail += 'R' + h.round + ': vote for missing choice '; }
    });
    Object.keys(h.gained).forEach((pid) => {
      const expect = h.choices.filter((c) => authors(c).includes(pid)).reduce((a, c) => a + c.pts, 0);
      if (h.gained[pid] !== expect) { pointsOk = false; detail += 'R' + h.round + ': gained[' + pid + '] ' + h.gained[pid] + '!=' + expect + ' '; }
    });
    const roundTotal = Object.values(h.gained).reduce((a, b) => a + b, 0);
    const expectTotal = h.choices.reduce((a, c) => a + c.pts * authors(c).length, 0);
    if (roundTotal !== expectTotal) { pointsOk = false; detail += 'R' + h.round + ': gained total ' + roundTotal + '!=' + expectTotal + ' '; }
    return;
  }
  // Trivia and Definitions: every vote is recorded, one per player, and
  // points per choice are +100 for the truth, +50 per vote on a lie/fake.
  const voteCount = Object.keys(h.votes).length;
  if (voteCount !== 4) { pointsOk = false; detail += 'R' + h.round + ': ' + voteCount + ' votes!=4 '; }
  h.choices.forEach((c) => {
    // pts is what the answer earned its author: +50 per vote on a lie,
    // 0 for the truth (it has no author; truth pickers score separately).
    const expect = c.truth ? 0 : mod.FOOL_PTS * c.votes;
    if (c.pts !== expect) { pointsOk = false; detail += 'R' + h.round + ': choice ' + c.key + ' pts ' + c.pts + '!=' + expect + ' '; }
  });
  // gained[pid] = +100 if they picked the truth, +50 per player fooled by their lie.
  Object.keys(h.votes).forEach((pid) => {
    const pick = h.choices.find((c) => c.key === h.votes[pid]);
    let expect = 0;
    if (pick && pick.truth) expect += mod.TRUTH_PTS;
    h.choices.filter((c) => !c.truth && authors(c).includes(pid)).forEach((c) => { expect += mod.FOOL_PTS * c.votes; });
    if ((h.gained[pid] || 0) !== expect) { pointsOk = false; detail += 'R' + h.round + ': gained[' + pid + '] ' + h.gained[pid] + '!=' + expect + ' '; }
  });
  const roundTotal = Object.values(h.gained).reduce((a, b) => a + b, 0);
  // Total points handed out this round: +100 per truth voter, +50 per vote on a lie.
  const expectTotal = Object.values(h.votes).reduce((a, key) => {
    const pick = h.choices.find((c) => c.key === key);
    return a + (pick && pick.truth ? mod.TRUTH_PTS : mod.FOOL_PTS * authors(pick || {}).length);
  }, 0);
  if (roundTotal !== expectTotal) { pointsOk = false; detail += 'R' + h.round + ': gained total ' + roundTotal + '!=' + expectTotal + ' '; }
});
const scoreTotal = Object.values(state.scores).reduce((a, b) => a + b, 0);
const expectedTotal = state.history.reduce((a, h) => a + Object.values(h.gained).reduce((x, y) => x + y, 0), 0);
if (scoreTotal !== expectedTotal) { pointsOk = false; detail += 'score total ' + scoreTotal + '!=' + expectedTotal; }
check('truth/fool/vote points add up across a whole game', pointsOk, detail || ('total ' + scoreTotal + ' over ' + state.history.length + ' rounds'));
check('winners are the top scorers', state.winners.length > 0 &&
  state.winners.every((w) => state.scores[w] === Math.max(...Object.values(state.scores))));

// --- category filter ---------------------------------------------------------
const foodGame = runBotGame(3, { rounds: 7, modes: ['trivia'], category: ['food'] });
check('single-category game only draws that category',
  foodGame.state.phase === 'over' && foodGame.state.history.every((h) => h.q.category === 'food'),
  foodGame.state.history.map((h) => h.q.category).join(','));

// --- lie and vote rules ------------------------------------------------------
(function lieChecks() {
  const players = ['a', 'b', 'c'].map((id, i) => ({ id, name: 'P' + (i + 1), color: '#fff', connected: true }));
  const settings = {};
  mod.settings.forEach((s) => { settings[s.key] = s.default; });
  settings.rounds = 1; settings.writeTime = 0; settings.voteTime = 0;
  const timers = {};
  const ctx = (actor) => ({
    mode: 'tv', test: true, settings, players, actor: actor || null, meta: mod.meta,
    fail(m) { const e = new Error(m); e.isGameError = true; throw e; },
    win() {}, setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; }
  });
  const st = mod.setup(ctx(null));
  const actor = (id) => ({ id, name: id, isScreen: false, isHost: id === 'a', isController: id === 'a' });
  // A different spelling of the truth must not earn fool points. A rejected
  // edit leaves the original lie in place, and near misses are still legal.
  for (const [id, alias, lie] of [
    ['f9', 'Eight minutes', '8 hours'], ['f26', 'thirty two', '302'],
    ['f29', '32°F', '32°C'], ['f29', '32.0 ℉', '3.2°F'],
    ['f29', '32!', '−32'], ['f26', '32.0', '3 2'], ['f50', 'The Nile River!', 'Blue Nile'],
    ['f51', 'the ATLANTIC ocean', 'Pacific Ocean'], ['f55', 'Mt Everest', 'Mount Everest Base Camp'],
    ['f90', 'three hundred', '3100'], ['f65', 'Jim Cameron', 'A costume illustrator'],
    ['f67', 'Silver shoes', 'Ruby red'], ['f73', 'Projector motor', 'Film camera'],
    ['f77', 'Johnny Be Good', 'Roll Over Beethoven'], ['f78', 'Waxwork museum', 'Stunt show'],
    ['f2', 'Wrigley’s Juicy Fruit', 'A can of tomato soup'], ['f8', 'Achenes', 'Drupelets'],
    ['f23', 'Ga', 'Mercury'], ['f57', 'Superior', 'Lake Huron'], ['f71', 'North Sydney', 'Melbourne'],
    ['f84', 'a spear', 'A discus'], ['f99', 'Cacao butter', 'Cocoa powder'], ['f104', 'Napoli', 'Palermo']
  ]) {
    const s = mod.setup(ctx(null));
    s.q = QUESTIONS.find((q) => q.id === id);
    mod.actions.lie(s, actor('a'), { text: lie }, ctx(actor('a')));
    let rejected = false;
    try { mod.actions.lie(s, actor('a'), { text: alias }, ctx(actor('a'))); } catch (e) { rejected = e.isGameError; }
    check(id + ': alternate truth refused without losing previous lie', rejected && s.lies.a === lie);
    s.lies.b = alias; // The vote pile has a second guard, even for a stale answer.
    mod.actions.next(s, actor('a'), {}, ctx(actor('a')));
    const v = mod.view(s, actor('c'), ctx(actor('c')));
    check(id + ': only the real answer and the distinct lie reach the anonymous vote',
      v.phase === 'vote' && v.choices.length === 2 && v.choices.some((a) => a.text === lie) &&
      v.choices.some((a) => a.text === s.q.answer) && !('aliases' in v.q) && v.choices.every((a) => a.truth === null));
  }
  const numerical = mod.setup(ctx(null));
  numerical.q = QUESTIONS.find((q) => q.id === 'f9');
  ['32', '3.2', '-32'].forEach((text, i) => mod.actions.lie(numerical, actor(players[i].id), { text }, ctx(actor(players[i].id))));
  check('numeric-looking lies preserve signs and decimal points in the vote pile', numerical.shown.length === 4);
  const about = mod.setup({ ...ctx(null), settings: { ...settings, modes: ['aboutyou'] } });
  const writers = players.filter((p) => p.id !== about.star);
  writers.forEach((p, i) => mod.actions.lie(about, actor(p.id), { text: ['🎂', '🦒'][i] }, ctx(actor(p.id))));
  check('About You keeps distinct emoji answers separate', about.shown.length === 2);
  const favorite = about.shown.find((a) => a.pid === writers[0].id);
  mod.actions.starPick(about, actor(about.star), { pick: favorite.key }, ctx(actor(about.star)));
  mod.actions.next(about, actor('a'), {}, ctx(actor('a')));
  check('only the chosen writer earns the star bonus', about.scores[writers[0].id] === 200 && about.scores[writers[1].id] === 0);
  const truth = st.q.answer;
  // a tries the actual truth as a "lie": refused, so a can write a real lie.
  let refused = false;
  try { mod.actions.lie(st, actor('a'), { text: truth }, ctx(actor('a'))); } catch (e) { refused = e.isGameError; }
  check('typing the truth as a lie is refused (the phone is told)', refused && st.lies.a === undefined);
  mod.actions.lie(st, actor('a'), { text: 'Free pizza' }, ctx(actor('a')));
  // b and c write the same lie: merged into one entry that both share.
  mod.actions.lie(st, actor('b'), { text: 'A haunted toaster' }, ctx(actor('b')));
  mod.actions.lie(st, actor('c'), { text: 'a haunted TOASTER!' }, ctx(actor('c')));
  const dup = st.shown.find((x) => /toaster/i.test(x.text));
  check('a duplicate lie is merged into one entry with both authors',
    st.phase === 'vote' && st.shown.length === 3 &&
    st.shown.filter((x) => x.truth).length === 1 &&
    dup && dup.pid === 'b' && (dup.pids || []).join() === 'b,c',
    'shown=' + st.shown.map((x) => x.text + (x.truth ? '(T)' : '')).join(', '));
  // b (and c, who typed the same thing) cannot vote for that lie.
  let failed = false;
  try { mod.actions.vote(st, actor('b'), { pick: dup.key }, ctx(actor('b'))); } catch (e) { failed = e.isGameError; }
  let failedC = false;
  try { mod.actions.vote(st, actor('c'), { pick: dup.key }, ctx(actor('c'))); } catch (e) { failedC = e.isGameError; }
  check('voting for your own lie is rejected', failed && failedC);
  const truthKey = st.shown.find((x) => x.truth).key;
  mod.actions.vote(st, actor('a'), { pick: truthKey }, ctx(actor('a')));
  mod.actions.vote(st, actor('b'), { pick: truthKey }, ctx(actor('b')));
  mod.actions.vote(st, actor('c'), { pick: truthKey }, ctx(actor('c')));
  check('three truth votes score +100 each, no fool points',
    st.phase === 'reveal' && st.scores.a === 100 && st.scores.b === 100 && st.scores.c === 100,
    'scores=' + JSON.stringify(st.scores));
  // Fool points: fresh round, a's lie fools b and c.
  const st2 = mod.setup(ctx(null));
  const truth2 = st2.q.answer;
  mod.actions.lie(st2, actor('a'), { text: 'Definitely the moon' }, ctx(actor('a')));
  mod.actions.lie(st2, actor('b'), { text: 'Free pizza' }, ctx(actor('b')));
  mod.actions.lie(st2, actor('c'), { text: 'The void, probably' }, ctx(actor('c')));
  const lieA = st2.shown.find((x) => x.pid === 'a').key;
  mod.actions.vote(st2, actor('b'), { pick: lieA }, ctx(actor('b')));
  mod.actions.vote(st2, actor('c'), { pick: lieA }, ctx(actor('c')));
  const truthKey2 = st2.shown.find((x) => x.truth).key;
  mod.actions.vote(st2, actor('a'), { pick: truthKey2 }, ctx(actor('a')));
  check('a lie that fools two players scores +100 to its author',
    st2.phase === 'reveal' && st2.scores.a === 200 && st2.scores.b === 0 && st2.scores.c === 0,
    'scores=' + JSON.stringify(st2.scores) + ' truth=' + truth2);
})();

// --- host skip ----------------------------------------------------------------
(function skipChecks() {
  const players = ['a', 'b', 'c'].map((id, i) => ({ id, name: 'P' + (i + 1), color: '#fff', connected: true }));
  const settings = {};
  mod.settings.forEach((s) => { settings[s.key] = s.default; });
  settings.rounds = 2; settings.writeTime = 0; settings.voteTime = 0;
  const timers = {};
  const ctx = (actor) => ({
    mode: 'tv', test: true, settings, players, actor: actor || null, meta: mod.meta,
    fail(m) { const e = new Error(m); e.isGameError = true; throw e; },
    win() {}, setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; }
  });
  const st = mod.setup(ctx(null));
  const actor = (id) => ({ id, name: id, isScreen: false, isHost: id === 'a', isController: id === 'a' });
  const first = st.q.id;
  mod.actions.skip(st, actor('b'), { type: 'skip' }, ctx(actor('b')));
  check('non-controller skip does nothing', st.q.id === first && st.phase === 'write');
  mod.actions.skip(st, actor('a'), { type: 'skip' }, ctx(actor('a')));
  check('host skip draws a new question', st.q.id !== first && st.phase === 'write', 'was ' + first + ' now ' + st.q.id);
  check('skipped question is recorded', st.skipped.some((q) => q.id === first));
  // The skipped question must not come back: play the game out and check history.
  for (let step = 0; step < 200 && st.phase !== 'over'; step++) {
    let acted = false;
    for (const p of players) {
      const msg = mod.bot(st, p.id, ctx(actor(p.id)));
      if (!msg) continue;
      try { mod.actions[msg.type](st, actor(p.id), msg, ctx(actor(p.id))); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
    }
    if (!acted) {
      const k = Object.keys(timers)[0];
      if (!k) break;
      const fn = timers[k]; delete timers[k]; fn(st, ctx(null));
    }
  }
  check('skipped question never appears in the game', st.history.every((h) => h.q.id !== first),
    'history=' + st.history.map((h) => h.q.id).join(','));
  check('game still finishes after a skip', st.phase === 'over', st.phase);
})();

// --- away phones (autoSkip): the round stops waiting on a locked phone ----
(function () {
  const mk = (modes) => {
    const players = ['p1', 'p2', 'p3'].map((id, i) => ({ id, name: 'P' + (i + 1), color: '#fff', connected: true }));
    const settings = {}; mod.settings.forEach((x) => { settings[x.key] = x.default; });
    if (modes) Object.assign(settings, modes);
    const ctx = (actor) => ({ mode: 'tv', test: true, settings, players, actor: actor || null, meta: mod.meta,
      fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
    const st = mod.setup(ctx(null));
    const act = (pid, type, msg) => mod.actions[type](st, { id: pid, name: pid, isController: pid === 'p1' }, Object.assign({ type }, msg || {}), ctx());
    return { players, ctx, st, act };
  };
  const g = mk();
  check('away: setup starts in write', g.st.phase === 'write', g.st.mode);
  g.act('p1', 'lie', { text: 'A haunted toaster' });
  g.act('p2', 'lie', { text: 'Exactly three bees' });
  check('away: a phone still here is waited on', mod.autoSkip(g.st, 'p3', g.ctx()) === false && g.st.phase === 'write');
  g.players[2].connected = false;
  check('away: once it is off, the write moves on to the vote', mod.autoSkip(g.st, 'p3', g.ctx()) === true && g.st.phase === 'vote', g.st.phase);
  const pickFor = (pid) => g.st.shown.find((a) => !(a.pids || []).includes(pid)).key;
  g.act('p1', 'vote', { pick: pickFor('p1') });
  check('away: a vote still missing from someone here keeps waiting', mod.autoSkip(g.st, 'p3', g.ctx()) === false && g.st.phase === 'vote');
  g.act('p2', 'vote', { pick: pickFor('p2') });
  check('away: all here voted -> reveal', g.st.phase === 'reveal' || (mod.autoSkip(g.st, 'p3', g.ctx()) && g.st.phase === 'reveal'), g.st.phase);
  check('away: the away player keeps their seat and score', 'p3' in g.st.scores);
  // Reveal faces: the TV shows each fooled player's avatar on the answer they picked, popping in one by one.
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  global.PG = { icon: require('../public/js/icons').icon, games: {}, esc, register: (id, h) => { global.PG.games[id] = h; },
    avatar: (pl) => '<span class="avatar" style="--c:' + (pl.color || '#888') + '">' + esc(pl.name) + '</span>' };
  require('../public/games/fibbage.js');
  const ui = global.PG.games.fibbage, el = {};
  const tvv = JSON.parse(JSON.stringify(mod.view(g.st, { id: 'tv', isScreen: true, isController: true }, g.ctx())));
  ui.tv(el, tvv, { prev: null, isController: true, render(e, h) { e.html = h; }, esc, avatar: global.PG.avatar, sfx() {}, now: Date.now });
  const faces = (el.html.match(/class="fb-vchip" style="--i:\d+"><span class="avatar"/g) || []).length;
  check('reveal: every vote shows as a face on its answer', g.st.phase === 'reveal' && faces === 2, faces + ' faces');
  // Game over on the phone: with 6 players the scores sit in the compact two-column board, so they fit one screen.
  const six = runBotGame(6);
  const pv = JSON.parse(JSON.stringify(mod.view(six.state, { id: 'p1', isScreen: false, isHost: true, isController: true }, six.ctx(null))));
  const pel = { querySelector: () => null, querySelectorAll: () => [] };
  ui.phone(pel, pv, { prev: null, isHost: true, isController: true, render(e, h) { e.html = h; }, esc, avatar: global.PG.avatar, sfx() {}, now: Date.now, act() {} });
  const rows = ((pel.html || '').match(/<div class="fb-ph-board">([\s\S]*)<\/div>/) || ['', ''])[1].split('class="player-row"').length - 1;
  check('game over phone: compact score board holds all 6 players', six.state.phase === 'over' && /class="fb-ph over"/.test(pel.html) && rows === 6, rows + ' rows');
})();

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
