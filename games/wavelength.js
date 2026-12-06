// Wavelength: one psychic sees a hidden spot on a spectrum and gives a clue. Everyone guesses where it is.
const { shuffle } = require('./_util');

const meta = {
  id: 'wavelength',
  name: 'Wavelength',
  emoji: '📡',
  tagline: 'Read your friends\' minds. One clue, one spectrum.',
  desc: 'The psychic sees a hidden target on a spectrum like Hot to Cold and gives a clue. Everyone else guesses where the target is.',
  min: 2,
  max: 12,
  color: '#2ec4b6',
  howTo: [
    'Each round one player is the psychic and sees a hidden target on a spectrum.',
    'The psychic gives a clue that sits at that spot. "Hot to Cold": coffee = pretty hot.',
    'Everyone else slides their guess on their phone.',
    'Closer is more points. The psychic scores when the room reads their mind.'
  ]
};

const SPECTRUMS = `Cold | Hot
Useless | Useful
Overrated | Underrated
Bad movie | Good movie
Smells bad | Smells good
Easy to spell | Hard to spell
Normal pet | Weird pet
Not a sandwich | A sandwich
Boring | Exciting
Cheap | Expensive
Mild | Spicy
Unhealthy | Healthy
Villain | Hero
Quiet | Loud
Soft | Hard
Rare | Common
Old fashioned | Modern
Forgettable | Memorable
Fragile | Durable
Short lived | Long lived
Casual | Formal
Sad song | Happy song
Bad habit | Good habit
Unpopular opinion | Popular opinion
Scary | Not scary
Low effort | High effort
Indoor | Outdoor
Underpaid | Overpaid
Bad pizza topping | Good pizza topping
Worst season | Best season
Ugly | Beautiful
Snack | Meal
Dog person thing | Cat person thing
Tiny | Huge
Nerdy | Cool
Sci-fi | Fantasy
Introvert | Extrovert
Overpriced | Bargain
Weak superpower | Strong superpower
Bad gift | Great gift
Kid food | Adult food
Ugly word | Beautiful word
Needs no talent | Needs a lot of talent
Bad first date | Great first date
Easy to make | Hard to make
Worst smell | Best smell
Feels illegal | Feels legal
Underrated actor | Overrated actor
Least romantic | Most romantic
Bad advice | Good advice
Fad | Classic
Sour | Sweet
Dry | Wet
Slow | Fast
Unknown | Famous
Plain | Fancy
Gross | Delicious
Lame excuse | Great excuse
Hard to pronounce | Easy to pronounce
Small talk | Deep talk`;

const SPICY = `Mild crush | Full obsession
Acceptable to do drunk | Never acceptable
Bad hookup spot | Great hookup spot
Red flag | Green flag
Innocent | Dirty
Worst pickup line | Best pickup line
Fine at a funeral | Not fine at a funeral
Wholesome | Unhinged
Normal search history | Delete it now
Fine to say to your boss | Get fired`;

const settings = [
  { key: 'pack', label: 'Spectrums', type: 'select', default: 'classic', options: [
    { value: 'classic', label: 'Classic' }, { value: 'mix', label: 'Classic + Spicy (adults)' }, { value: 'custom', label: 'Only my spectrums' }
  ] },
  { key: 'customSpectrums', label: 'Your spectrums', type: 'words', default: '', maxLength: 4000, placeholder: 'Worst | Best\nLuke\'s idea | Kris\'s idea',
    help: 'One per line, left and right ends split with a | bar.' },
  { key: 'turns', label: 'Turns as psychic', type: 'select', default: 1, options: [
    { value: 1, label: 'Once each' }, { value: 2, label: 'Twice each' }, { value: 3, label: 'Three times each' }
  ] },
  { key: 'clueMode', label: 'Clues', type: 'select', default: 'auto', options: [
    { value: 'auto', label: 'Auto: said out loud on TV, typed when phones only' },
    { value: 'spoken', label: 'Always said out loud' }, { value: 'typed', label: 'Always typed' }
  ] },
  { key: 'guessTime', label: 'Time to guess', type: 'select', default: 0, options: [
    { value: 0, label: 'No limit' }, { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '1 minute' }
  ] }
];

// Distance bands (0-100 scale): bullseye 4, then 3, then 2.
const BANDS = [{ within: 3, pts: 4 }, { within: 9, pts: 3 }, { within: 15, pts: 2 }];
const pointsFor = (d) => { const b = BANDS.find((x) => d <= x.within); return b ? b.pts : 0; };

function parse(text) {
  return String(text || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && p[1] && p[0].length <= 30 && p[1].length <= 30);
}
function pool(s) {
  const custom = parse(s.customSpectrums);
  if (s.pack === 'custom' && custom.length >= 2) return custom;
  let p = parse(SPECTRUMS);
  if (s.pack === 'mix') p = p.concat(parse(SPICY));
  return p.concat(custom);
}
function clueMode(ctx) {
  const m = ctx.settings.clueMode || 'auto';
  return m === 'auto' ? (ctx.mode === 'tv' ? 'spoken' : 'typed') : m;
}

function setup(ctx) {
  const ids = ctx.players.map((p) => p.id);
  const turns = Number(ctx.settings.turns) || 1;
  let order = [];
  for (let t = 0; t < turns; t++) order = order.concat(ids);
  const state = {
    deck: shuffle(pool(ctx.settings)), order, turn: -1, names: {}, colors: {}, scores: {},
    phase: 'clue', spectrum: null, target: 50, clue: null, guesses: {}, rerolls: 0, result: null, timerEnds: null, history: []
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; state.scores[p.id] = 0; });
  nextTurn(state, ctx);
  return state;
}
function drawSpectrum(state) {
  if (!state.deck.length) state.deck = shuffle(state.history.map((h) => h.spectrum));
  return state.deck.pop();
}
function nextTurn(state, ctx) {
  ctx.clearTimer('w');
  state.timerEnds = null;
  do { state.turn += 1; } while (state.turn < state.order.length && !ctx.players.some((p) => p.id === state.order[state.turn]));
  if (state.turn >= state.order.length) { finish(state, ctx); return; }
  state.psychic = state.order[state.turn];
  state.spectrum = drawSpectrum(state);
  state.target = 4 + Math.floor(Math.random() * 93); // keep the bullseye on the dial
  state.clue = null;
  state.guesses = {};
  state.rerolls = 0;
  state.result = null;
  state.phase = 'clue';
}
function guessers(state, ctx) { return ctx.players.map((p) => p.id).filter((pid) => pid !== state.psychic); }
function startGuess(state, ctx) {
  state.phase = 'guess';
  const secs = Number(ctx.settings.guessTime) || 0;
  ctx.clearTimer('w');
  if (secs) { state.timerEnds = Date.now() + secs * 1000; ctx.setTimer('w', secs * 1000, (st, c) => { st.timerEnds = null; reveal(st, c); }); }
}
function reveal(state, ctx) {
  ctx.clearTimer('w');
  state.timerEnds = null;
  const pts = {};
  const list = Object.keys(state.guesses).map((pid) => {
    const d = Math.abs(state.guesses[pid] - state.target);
    pts[pid] = pointsFor(d);
    return pts[pid];
  });
  const avg = list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  pts[state.psychic] = Math.round(avg);
  Object.keys(pts).forEach((pid) => { state.scores[pid] = (state.scores[pid] || 0) + pts[pid]; });
  state.result = { pts, avg };
  state.history.push({ spectrum: state.spectrum, target: state.target, clue: state.clue, psychic: state.psychic });
  state.phase = 'reveal';
}
function finish(state, ctx) {
  state.phase = 'over';
  const best = Math.max(...Object.values(state.scores));
  state.winners = Object.keys(state.scores).filter((pid) => state.scores[pid] === best);
  ctx.win(state.winners);
}

const actions = {
  reroll(state, actor) {
    if (state.phase !== 'clue' || actor.id !== state.psychic || state.rerolls >= 2) return;
    state.spectrum = drawSpectrum(state);
    state.target = 4 + Math.floor(Math.random() * 93);
    state.rerolls += 1;
  },
  clue(state, actor, { text }, ctx) {
    if (state.phase !== 'clue' || (actor.id !== state.psychic && !actor.isController)) return;
    if (clueMode(ctx) === 'typed' && actor.id === state.psychic) {
      const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!t) ctx.fail('Type your clue.');
      state.clue = t;
    }
    startGuess(state, ctx);
  },
  guess(state, actor, { value }, ctx) {
    if (state.phase !== 'guess' || actor.isScreen || actor.id === state.psychic) return;
    const v = Math.max(0, Math.min(100, Math.round(Number(value))));
    if (!Number.isFinite(v)) return;
    state.guesses[actor.id] = v;
    const need = guessers(state, ctx).filter((pid) => { const p = ctx.players.find((x) => x.id === pid); return p && p.connected; });
    if (need.every((pid) => state.guesses[pid] !== undefined)) reveal(state, ctx);
  },
  unlock(state, actor) {
    if (state.phase === 'guess') delete state.guesses[actor.id];
  },
  next(state, actor, msg, ctx) {
    if (!actor.isController && actor.id !== state.psychic) return;
    if (state.phase === 'clue' && actor.isController) startGuess(state, ctx);
    else if (state.phase === 'guess' && actor.isController) reveal(state, ctx);
    else if (state.phase === 'reveal') nextTurn(state, ctx);
  }
};

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.scores[p.id] === undefined) state.scores[p.id] = 0;
}
function playerLeft(state, pid, ctx) {
  delete state.guesses[pid];
  if (pid === state.psychic && state.phase !== 'over') nextTurn(state, ctx);
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const isPsychic = viewer.id === state.psychic;
  const showTarget = state.phase === 'reveal' || state.phase === 'over' || isPsychic;
  const board = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), { score: state.scores[pid], gained: state.result ? state.result.pts[pid] || 0 : 0 }))
    .sort((a, b) => b.score - a.score);
  const gs = guessers(state, ctx);
  return {
    phase: state.phase,
    turn: state.turn + 1, turns: state.order.length,
    psychic: state.psychic ? P(state.psychic) : null,
    spectrum: state.spectrum,
    target: showTarget ? state.target : null,
    bands: BANDS,
    clue: state.clue,
    clueMode: clueMode(ctx),
    guessers: gs.map((pid) => Object.assign(P(pid), { locked: state.guesses[pid] !== undefined })),
    guesses: state.phase === 'reveal' ? Object.keys(state.guesses).map((pid) => Object.assign(P(pid), { value: state.guesses[pid], pts: state.result.pts[pid] })) : null,
    psychicPts: state.result ? state.result.pts[state.psychic] : null,
    scores: board,
    winners: state.winners || null,
    timerEnds: state.timerEnds, now: Date.now(),
    me: viewer.isScreen ? null : {
      psychic: isPsychic,
      guess: state.guesses[viewer.id] !== undefined ? state.guesses[viewer.id] : null,
      canReroll: isPsychic && state.phase === 'clue' && state.rerolls < 2,
      score: state.scores[viewer.id] || 0
    }
  };
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft };
