// Just One: cooperative word guessing. One player guesses, everyone else writes
// a one-word clue. Identical clues (and clues that ARE the word) are cancelled
// before the guesser sees them. One guess, one point if right, out of 13 rounds.
const { shuffle } = require('./_util');

const meta = {
  id: 'justone',
  name: 'Just One',
  emoji: '1️⃣',
  tagline: 'One word each. Same clue? Gone.',
  desc: 'One player guesses a secret word. Everyone else writes one one-word clue, but identical clues are cancelled before the guesser sees them.',
  min: 3,
  max: 12,
  color: '#ffb703',
  howTo: [
    'One player is the guesser and does not see the secret word.',
    'Everyone else writes one one-word clue on their phone.',
    'If two people write the same clue, both clues vanish.',
    'The guesser gets one guess. Right is a point for the whole team.'
  ]
};

const settings = [
  { key: 'rounds', label: 'Rounds', type: 'select', default: 13, options: [
    { value: 7, label: '7 rounds' }, { value: 10, label: '10 rounds' }, { value: 13, label: '13 rounds (standard)' }
  ] },
  { key: 'clueTime', label: 'Time to write clues', type: 'select', default: 0, options: [
    { value: 0, label: 'No limit' }, { value: 60, label: '60 seconds' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }
  ] },
  { key: 'customWords', label: 'Your secret words', type: 'words', default: '', maxLength: 4000,
    placeholder: 'Pizza\nGuitar\nKris', help: 'One word per line. Mixed into the pack.' }
];

// Concrete, easy-to-clue single words. Animals, food, places, objects, famous things.
const WORDS = `Pizza Guitar Piano Dog Cat Lion Tiger Elephant Penguin Shark Dolphin Monkey Banana Apple Orange Strawberry Chocolate Cake Cookie Icecream Sandwich Burger Taco Sushi Pasta Bread Cheese Coffee Tea Beer Wine Guitar Drum Trumpet Violin Bicycle Car Train Plane Boat Rocket Castle Beach Mountain Ocean River Forest Desert Island Volcano Rainbow Snowman Santa Pirate Ghost Vampire Zombie Witch Wizard Dragon Unicorn Mermaid Robot Alien Astronaut Doctor Teacher Chef Pilot Farmer Lawyer Artist Singer Dancer Actor Queen King Prince Princess Baby Grandma Teacher School Hospital Library Museum Cinema Theatre Circus Zoo Farm Garden Kitchen Bedroom Bathroom Sofa Table Chair Lamp Mirror Clock Phone Computer Television Camera Book Newspaper Magazine Key Lock Door Window Bridge Tower Statue Pyramid Eiffel Paris London Tokyo Rome Hawaii Egypt Australia Mexico Canada Brazil India China Japan France Spain Italy Greece Guitar Hero Football Soccer Basketball Tennis Golf Hockey Boxing Swimming Skiing Surfing Cycling Running Dancing Singing Cooking Fishing Hiking Camping Gardening Painting Reading Writing Drawing Chess Cards Dice Puzzle Balloon Candle Fireworks Thunder Lightning Tornado Hurricane Earthquake Volcano Glacier Waterfall Fountain Statue Fountain Bridge Tunnel Castle Palace Temple Church Mosque Pyramid Sphinx Colosseum Lighthouse Windmill Barn Tractor Cow Horse Pig Sheep Chicken Duck Goose Owl Eagle Hawk Snake Frog Turtle Rabbit Deer Bear Wolf Fox Squirrel Raccoon Skunk Beaver Otter Penguin Flamingo Peacock Parrot Toucan Dolphin Whale Octopus Crab Lobster Shrimp Jellyfish Starfish Seahorse Butterfly Bee Ant Spider Scorpion Lizard Crocodile Hippo Rhino Giraffe Zebra Kangaroo Koala Panda Sloth Hedgehog Porcupine Walrus Seal Narwhal Unicorn Phoenix Griffin Yeti Bigfoot Loch Ness Atlantis El Dorado Shangri-La Camelot Narnia Hogwarts Gotham Metropolis Springfield Bikini Bottom`;

const REVEAL_MS = 12000;

function wordPool(s) {
  const custom = String(s.customWords || '').split(/[\n,;]+/).map((x) => x.trim()).filter((x) => x && x.length <= 24 && !/\s/.test(x));
  const base = WORDS.split(/\s+/).map((w) => w.trim()).filter(Boolean);
  return [...new Set(base.concat(custom))];
}
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cleanWord = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 24);

function timer(state, ctx, secs, fn) {
  ctx.clearTimer('j');
  if (!secs) { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('j', secs * 1000, (st, c) => { st.timerEnds = null; fn(st, c); });
}

function setup(ctx) {
  const s = ctx.settings;
  const rounds = Number(s.rounds) || 13;
  const ids = shuffle(ctx.players.map((p) => p.id));
  const order = [];
  for (let i = 0; order.length < rounds; i++) order.push(ids[i % ids.length]);
  const state = {
    phase: 'clue', round: 1, rounds, order,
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
  // Skip guessers who have left.
  while (state.round <= state.rounds && !ctx.players.some((p) => p.id === state.order[state.round - 1])) state.round += 1;
  if (state.round > state.rounds) { finish(state, ctx); return; }
  state.guesser = state.order[state.round - 1];
  state.clueGivers = ctx.players.map((p) => p.id).filter((pid) => pid !== state.guesser);
  state.word = drawWord(state);
  state.clues = {};
  state.shown = [];
  state.cancelled = [];
  state.guess = null;
  state.guessSpoken = false;
  state.correct = null;
  state.phase = 'clue';
  state.step += 1;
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
  if (state.correct) state.score += 1;
  state.history.push({
    round: state.round, guesser: state.guesser, word: state.word,
    shown: state.shown.slice(), cancelled: state.cancelled.slice(),
    guess: state.guess, correct: state.correct
  });
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.step += 1;
  timer(state, ctx, REVEAL_MS / 1000, (st, c) => nextRound(st, c));
}

function nextRound(state, ctx) {
  if (state.phase !== 'reveal' && state.phase !== 'clue' && state.phase !== 'guess' && state.phase !== 'confirm') return;
  ctx.clearTimer('j');
  state.timerEnds = null;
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

function finish(state, ctx) {
  ctx.clearTimer('j');
  state.timerEnds = null;
  state.phase = 'over';
  state.step += 1;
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
    state.clues[actor.id] = t;
    if (connectedGivers(state, ctx).every((pid) => state.clues[pid] !== undefined)) finishClues(state, ctx);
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
    finishGuess(state, ctx, norm(t) === norm(state.word), t);
  },
  confirm(state, actor, { correct }, ctx) {
    if (state.phase !== 'confirm' || !actor.isController) return;
    finishGuess(state, ctx, !!correct, '(said out loud)');
  },
  // host/TV: move on now (skip waiting)
  next(state, actor, msg, ctx) {
    if (!actor.isController) return;
    if (state.phase === 'clue') finishClues(state, ctx);
    else if (state.phase === 'guess') finishGuess(state, ctx, false, '(gave up)');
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
  if (pid === state.guesser) { nextRound(state, ctx); return; }
  if (state.phase === 'clue' && state.clueGivers.includes(pid)) {
    delete state.clues[pid];
    if (connectedGivers(state, ctx).every((x) => state.clues[x] !== undefined)) finishClues(state, ctx);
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
  const v = {
    phase: state.phase, step: state.step,
    round: state.round, rounds: state.rounds,
    guesser: state.guesser ? P(state.guesser) : null,
    givers,
    // The secret word is only ever sent to clue-givers, never to the TV or the guesser.
    word: isGiver && (state.phase === 'clue') ? state.word : null,
    shown: (state.phase === 'guess' || state.phase === 'confirm' || state.phase === 'reveal' || state.phase === 'over')
      ? state.shown.map((e) => Object.assign({}, e, P(e.pid))) : null,
    cancelled: (state.phase === 'reveal' || state.phase === 'over')
      ? state.cancelled.map((e) => Object.assign({}, e, P(e.pid))) : null,
    guess: (state.phase === 'reveal' || state.phase === 'over') ? state.guess : null,
    guessSpoken: !!state.guessSpoken,
    correct: (state.phase === 'reveal' || state.phase === 'over') ? state.correct : null,
    revealWord: (state.phase === 'reveal' || state.phase === 'over') ? state.word : null,
    score: state.score,
    history: state.history.map((h) => ({ round: h.round, guesser: P(h.guesser), word: h.word, guess: h.guess, correct: h.correct })),
    winners: state.winners || null,
    rating: state.rating || null,
    scores: board,
    timerEnds: state.timerEnds, now: Date.now()
  };
  if (!viewer.isScreen) {
    v.me = {
      guesser: isGuesser,
      giver: isGiver,
      clue: state.clues[viewer.id] || null,
      word: v.word,
      score: state.score
    };
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, bot };
