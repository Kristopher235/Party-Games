// Wavelength: one psychic sees a hidden spot on a spectrum and gives a clue. Everyone guesses where it is.
const { shuffle, selList, maxBy } = require('./_util');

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
    'The psychic says a clue out loud (or types it) that sits at that spot. "Cold to Hot": coffee = pretty hot.',
    'Everyone else turns the dial on their phone and locks in a guess.',
    'Closer is more points. The psychic scores 1 point per player in a scoring zone (5+ players) or 2 per player (4 or fewer).',
    'Teams mode: two teams take turns as psychic. One captain per team holds the dial.',
    'Teams scoring: the guessing team gets the zone points (4, 3 or 2). The psychic\'s team gets 1 less.'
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
Small talk | Deep talk
Early bird | Night owl
Text back instantly | Leave on read
Great at karaoke | Tone deaf
Calm under pressure | Total panic
Would win a fight | Would run away
Best road trip snack | Worst road trip snack
Clean freak | Total slob
Amazing dancer | Two left feet
Book smart | Street smart
Optimist | Pessimist
Loves dessert | Skips dessert
Great cook | Burns water
Always on time | Always late
Loves the gym | Hates the gym
Great liar | Terrible liar
Brave | Cowardly
Generous | Selfish
Funny | Not funny
Honest | Sneaky
Patient | Impatient
Lucky | Unlucky
Creative | Unimaginative
Shy | Outgoing
Serious | Silly
Organized | Chaotic mess
Adventurous | Homebody
Loves winter | Hates winter
Beach vacation | Mountain vacation
Coffee lover | Tea lover
Great road trip | Terrible road trip
Fun to watch | Boring to watch
Best Halloween costume | Worst Halloween costume
Good luck | Bad luck
Would adopt a raccoon | Would run from a raccoon
Great at trivia | Knows nothing
Best board game | Worst board game
Loves roller coasters | Hates roller coasters
Best ice cream flavor | Worst ice cream flavor
Fun at parties | Hides in the corner
Great at sports | Picks last in gym
Best job in the world | Worst job in the world
Dream vacation | Nightmare vacation
Great driver | Terrible driver
Loves the rain | Hates the rain
Best pet | Worst pet
Great hair day | Bad hair day
Great at math | Bad at math
Loves to read | Never reads
Best time of day | Worst time of day
Great at keeping secrets | Tells everyone
Loves surprises | Hates surprises
Great at directions | Always lost
Best movie snack | Worst movie snack
Fun to argue with | Impossible to argue with
Great at remembering | Forgets everything
Loves the beach | Hates sand
Best candy | Worst candy
Great at hiding | Found in seconds
Loves camping | Hates camping
Great at video games | Button masher
Best way to wake up | Worst way to wake up
Loves to travel | Never leaves home
Best seat on a plane | Worst seat on a plane
Great at swimming | Sinks like a rock
Best thing about Mondays | Worst thing about Mondays
Great at art | Stick figures only
Best thing on a rainy day | Worst thing on a rainy day
Great at public speaking | Stage fright
Best part of a birthday | Worst part of a birthday
Great at fixing things | Breaks everything
Loves the dark | Afraid of the dark
Best thing about school | Worst thing about school
Loves a thunderstorm | Hates a thunderstorm
Best thing in a fridge | Worst thing in a fridge
Great at telling stories | Bores everyone
Best way to spend $100 | Worst way to spend $100
Loves a good nap | Never naps
Great at keeping plants alive | Plant killer
Best thing about summer | Worst thing about summer
Bad neighbor | Great neighbor
Overcooked | Undercooked
Not enough salt | Too much salt
Loves the cold | Hates the cold
Best first impression | Worst first impression
Great at texting | Terrible at texting
Loves mornings | Hates mornings
Best way to relax | Worst way to relax
Great at remembering names | Forgets names instantly
Best pocket find | Worst pocket find
Loves the spotlight | Hates attention
Best thing about adulthood | Worst thing about adulthood
Great at making friends | Struggles to make friends
Loves the ocean | Afraid of the ocean
Great at saving money | Spends it all
Loves to cook | Hates to cook
Best way to spend a Sunday | Worst way to spend a Sunday
Great at parallel parking | Can't parallel park
Great at telling jokes | Kills every joke
Best winter activity | Worst winter activity
Great at small talk | Awkward at small talk
Best thing to do on a plane | Worst thing to do on a plane
Great at wrapping presents | Wraps like a toddler
Loves a good debate | Avoids conflict
Great at following a recipe | Improvises everything
Loves to dance | Refuses to dance
Great at keeping in touch | Never replies
Loves a theme park | Hates theme parks
Great at packing light | Overpacks everything
Best gym exercise | Worst gym exercise
Loves horror movies | Hates horror movies
Best thing about hometown | Worst thing about hometown
Great at solving puzzles | Gives up immediately
Best thing about fall | Worst thing about fall
Great at remembering birthdays | Forgets every birthday
Great at baking | Burns toast
Boring job | Dream job
Best shower song | Worst shower song
Best thing to eat at a fair | Worst thing to eat at a fair
Best way to end a bad day | Worst way to end a bad day
Best way to celebrate | Worst way to celebrate
Great at giving gifts | Terrible at giving gifts
Best way to spend a snow day | Worst way to spend a snow day
Great at languages | Terrible at languages
Best garage sale find | Worst garage sale find
Great at giving advice | Terrible at giving advice
Best thing about a snowstorm | Worst thing about a snowstorm
Fun to travel with | Nightmare to travel with
Great at remembering faces | Terrible at remembering faces
Best beach activity | Worst beach activity
Great at making decisions | Terrible at making decisions
Best hot day food | Worst hot day food
Great at handling stress | Falls apart under stress
Best way to start a weekend | Worst way to start a weekend
Great at doing dishes | Never does dishes
Best thing about childhood | Worst thing about childhood
Great at learning new things | Hates learning new things
Best way to cheer someone up | Worst way to cheer someone up
Great at handling criticism | Can't take criticism
Best diner order | Worst diner order
Great small town | Terrible small town
Best friend activity | Worst friend activity
Great at staying in shape | Never exercises
Best way to fall asleep | Worst way to fall asleep
Great at multitasking | Can't do two things at once
Best thing about a big city | Worst thing about a big city
Best potluck dish | Worst potluck dish
Great at reading a room | Totally clueless
Best part of getting older | Worst part of getting older
Best long drive activity | Worst long drive activity
Great at keeping a promise | Breaks every promise
Great to say to a stranger | Terrible to say to a stranger
Best long weekend plan | Worst long weekend plan
Great at giving compliments | Never compliments anyone
Best way to learn | Worst way to learn
Great at staying awake | Falls asleep anywhere
Best farmers market find | Worst farmers market find
Great at handling a crowd | Hates crowds
Best thing about a new job | Worst thing about a new job
Best flight movie | Worst flight movie
Great at keeping a routine | No routine at all
Best thing about a holiday | Worst thing about a holiday
Great at dealing with kids | Afraid of kids
Best way to stay warm | Worst way to stay warm
Best thing to do before bed | Worst thing to do before bed
Great at finding a bargain | Terrible at finding a bargain`;

const SPICY = `Mild crush | Full obsession
Acceptable to do drunk | Never acceptable
Bad hookup spot | Great hookup spot
Red flag | Green flag
Innocent | Dirty
Worst pickup line | Best pickup line
Fine at a funeral | Not fine at a funeral
Wholesome | Unhinged
Normal search history | Delete it now
Fine to say to your boss | Get fired
First date material | One night only
Would marry | Would ghost
Great in bed | Terrible in bed
Flirty text | HR violation
Romantic dinner | Walk of shame
Secret crush | Restraining order
Good kisser | Bad kisser
Would date | Would never date
Spicy text | Accidental group chat text
Great first kiss | Worst first kiss
Would survive a horror movie | First to die
Dark humor | Too soon
Great excuse for a hickey | Terrible excuse for a hickey
Fun at a wedding | Banned from weddings
Would streak at a game | Would never streak
Great drunk story | Blackout regret
Would try anything once | Prude
Best hangover cure | Worst hangover cure
Would hook up in a car | Needs a five star hotel
Great at flirting | Flirts like a dad joke
Would join a cult | Would start a cult
Fun to be around drunk | Dangerous drunk
Best place to get caught | Worst place to get caught
Great at lying to a cop | Confesses immediately
Dark secret | Open book
Would survive prison | Would cry in prison
Great at sexting | Sends a typo disaster
Best revenge | Worst revenge
Would rob a bank | Would report a robbery
Great at keeping a secret | Tells the group chat
Would try a haunted house | Would run screaming
Best thing to do at 3 a.m. | Worst thing to do at 3 a.m.
Would survive the apocalypse | Zombie food
Darkest thought | Brightest thought
Would date your ex | Would never date your ex
Fun at a bachelor party | Arrested by midnight
Would skinny dip | Would never skinny dip
Great at hiding a body | Leaves fingerprints everywhere
Would marry for money | Would marry for love
Best lie to tell your parents | Worst lie to tell your parents
Would drink the mystery punch | Would sniff it first
Great at a strip club | Awkward at a strip club
Would survive a zombie bite | Turns in five minutes
Fun to wake up next to | Regret to wake up next to
Best thing to whisper | Worst thing to whisper
Would join a fight club | Would call security
Ghosts scare them | They scare ghosts
Easy to bribe | Can't be bought
Would confess everything | Would deny everything
Best first-kiss spot | Worst first-kiss spot
Texts back after a hookup | Ghosts immediately
Best bad-date exit excuse | Worst bad-date exit excuse
Tells best friend everything | Keeps it all secret
Best post-breakup move | Worst post-breakup move
Great at handling a breakup | Texts their ex at 2 a.m.
Best first-date line | Worst first-date line
Would marry best friend | Would never date best friend
Smooth talker | Too scared to say hi
Would go on a blind date | Would never go on a blind date
Best speeding-ticket excuse | Worst speeding-ticket excuse
Would date a celebrity | Would never date a celebrity
Would tell the truth | Would lie to save a friend
Best way to propose | Worst way to propose
Fine to fake | Never fake it`;

// The psychic can always type a clue OR tap "I said it out loud" (no clue setting).
// tv: true = shown as a chip on the TV lobby. short = chip label.
const settings = [
  { key: 'mode', label: 'Mode', short: 'Mode', tv: true, type: 'select', default: 'solo', options: [
    { value: 'solo', label: 'Individual' }, { value: 'teams', label: 'Teams' }
  ], help: 'Teams: two teams take turns as psychic. One captain per team holds the dial for that team.' },
  { key: 'pack', label: 'Spectrums', short: 'Spectrums', tv: true, type: 'multi', default: ['classic'], options: [
    { value: 'classic', label: 'Classic' }, { value: 'spicy', label: 'Spicy (adults)' }, { value: 'custom', label: 'Only my spectrums' }
  ], help: 'Tick any combination. Your spectrums are always mixed in, unless you tick Only my spectrums on its own.' },
  { key: 'customSpectrums', label: 'Your spectrums', short: 'Custom', type: 'words', default: '', maxLength: 4000, placeholder: 'Worst | Best\nLuke\'s idea | Kris\'s idea',
    help: 'One per line, left and right ends split with a | bar.' },
  { key: 'turns', label: 'Turns as psychic', short: 'Turns', type: 'select', default: 1, options: [
    { value: 1, label: 'Once each' }, { value: 2, label: 'Twice each' }, { value: 3, label: 'Three times each' }
  ], help: 'How many times each player is psychic. In Teams each team also gets at least 4 turns per round of clues.' },
  { key: 'clueTime', label: 'Time to give the clue', short: 'Clue time', type: 'select', default: 90, options: [
    { value: 0, label: 'No limit' }, { value: 60, label: '1 minute' }, { value: 90, label: '90 seconds' }, { value: 120, label: '2 minutes' }
  ], help: 'If the psychic runs out of time, their turn is skipped. The host can still tap Clue given.' },
  { key: 'guessTime', label: 'Time to guess', short: 'Guess time', type: 'select', default: 60, options: [
    { value: 0, label: 'No limit' }, { value: 30, label: '30 seconds' }, { value: 45, label: '45 seconds' }, { value: 60, label: '1 minute' }
  ] },
  { key: 'look', label: 'Look', short: 'Look', type: 'select', live: true, default: 'retro', options: [
    { value: 'retro', label: '70s Retro' }, { value: 'synth', label: 'Synthwave' }, { value: 'scope', label: 'Oscilloscope' }
  ], help: 'Colors and style of the dial, the TV and the phones. Same game.' }
];

// Distance bands (0-100 scale): bullseye 4, then 3, then 2.
const BANDS = [{ within: 3, pts: 4 }, { within: 9, pts: 3 }, { within: 15, pts: 2 }];
const pointsFor = (d) => { const b = BANDS.find((x) => d <= x.within); return b ? b.pts : 0; };
// The reveal moves on by itself: about 2.5 s of dial animation, then about
// 5 s to look at it. The host or TV can still skip ahead.
const REVEAL_MS = 8000;

// Psychic scoring: 1 point per player whose guess lands in a scoring zone
// when there are 5+ players in the room, 2 per scoring player when there
// are 4 or fewer — so the psychic can always reach ~4 points, and clue
// quality (how many people land in a zone) drives their score.
function psychicRate(totalPlayers) { return totalPlayers >= 5 ? 1 : 2; }
// Team mode: the guessing team gets the plain zone points (4/3/2), never
// scaled by team size. The psychic's team gets 1 less (3/2/1), so it never
// out-scores the guessers for the same guess, and a clue still pays.
function teamPsychicPts(bandPts) { return Math.max(0, bandPts - 1); }

const TEAM_DEFS = [
  { id: 'A', name: 'Team A', color: '#f87171' },
  { id: 'B', name: 'Team B', color: '#60a5fa' }
];
function teamDef(id) { return TEAM_DEFS.find((t) => t.id === id); }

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
function connectedIds(ctx) { return ctx.players.filter((p) => p.connected).map((p) => p.id); }

// Round-robin psychic / captain within a team. The index points into the
// full members list (which never shrinks), so a teammate leaving never makes
// the rotation skip someone. Connected members first; if nobody on the team
// is connected right now, any member still in the room (autoSkip moves past
// them if they stay away). excludePid keeps a player who just left from being
// picked again (the server calls playerLeft before removing them).
function rotate(state, ctx, teamId, idxKey, excludePid) {
  const list = state.members[teamId];
  if (!list.length) return null;
  const present = new Set(ctx.players.filter((p) => p.id !== excludePid).map((p) => p.id));
  const connected = new Set(connectedIds(ctx).filter((id) => id !== excludePid));
  const start = state[idxKey][teamId];
  for (const pool of [connected, present]) {
    for (let i = 1; i <= list.length; i++) {
      const at = ((start + i) % list.length + list.length) % list.length;
      if (pool.has(list[at])) { state[idxKey][teamId] = at; return list[at]; }
    }
  }
  return null;
}
function nextPsychic(state, ctx, teamId, excludePid) { return rotate(state, ctx, teamId, 'psychicIdx', excludePid); }
function nextCaptain(state, ctx, teamId, excludePid) { return rotate(state, ctx, teamId, 'captainIdx', excludePid); }
// A connected teammate other than pid, next in rotation (for autoSkip), or null.
function connectedSwap(state, ctx, teamId, idxKey, pid) {
  const list = state.members[teamId];
  const connected = new Set(connectedIds(ctx).filter((id) => id !== pid));
  const start = state[idxKey][teamId];
  for (let i = 1; i <= list.length; i++) {
    const at = ((start + i) % list.length + list.length) % list.length;
    if (connected.has(list[at])) { state[idxKey][teamId] = at; return list[at]; }
  }
  return null;
}
// A team with nobody left in the room cannot play. Returns the team id that is
// still alive, 'both' when both are, or null when neither is. A team that is
// only briefly offline still counts (autoSkip handles a dead phone).
function aliveTeams(state, ctx, excludePid) {
  const present = new Set(ctx.players.map((p) => p.id));
  if (excludePid) present.delete(excludePid);
  const alive = TEAM_DEFS.filter((t) => state.members[t.id].some((pid) => present.has(pid)));
  return alive.length === 1 ? alive[0].id : (alive.length === 0 ? null : 'both');
}
function present(ctx, pid) { return ctx.players.some((p) => p.id === pid); }

function parse(text) {
  return String(text || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && p[1] && p[0].length <= 30 && p[1].length <= 30);
}
const PACKS = ['classic', 'spicy', 'custom'];
function pool(s) {
  const custom = parse(s.customSpectrums);
  // Tick any combination. Your spectrums are always mixed in, unless Only my
  // spectrums is ticked on its own — then the pool is custom only.
  const sel = selList(s.pack, PACKS, ['classic']);
  if (sel.length === 1 && sel[0] === 'custom') return custom.length >= 2 ? custom : parse(SPECTRUMS).concat(custom);
  let p = [];
  if (sel.includes('classic')) p = p.concat(parse(SPECTRUMS));
  if (sel.includes('spicy')) p = p.concat(parse(SPICY));
  return p.concat(custom);
}

// Teams: "Once each" means every player gets a turn as psychic, with at
// least 4 turns per team, so a small room still gets a real game (4 players
// used to end after 2 turns). Twice and three times multiply that.
const MIN_TEAM_TURNS = 4;
function teamTurns(turns, members) {
  return turns * Math.max(MIN_TEAM_TURNS, members.A.length, members.B.length);
}
function setup(ctx, prev) {
  const ids = ctx.players.map((p) => p.id);
  const turns = Number(ctx.settings.turns) || 1;
  const teamsMode = String(ctx.settings.mode || 'solo') === 'teams';
  let order = [];
  const cycleEnds = [];
  if (!teamsMode) for (let t = 0; t < turns; t++) { order = order.concat(ids); cycleEnds.push(order.length); }
  // Team mode: shuffled split, rematch keeps the finished game's teams.
  // Turns per team, alternating psychic team each round.
  const members = teamsMode ? (keepTeams(prev, ids) || freshTeams(ids)) : null;
  const teamOf = {};
  if (teamsMode) ['A', 'B'].forEach((t) => members[t].forEach((pid) => { teamOf[pid] = t; }));
  const state = {
    deck: shuffle(pool(ctx.settings)), order, cycleEnds, turn: -1, names: {}, colors: {}, scores: {}, prevBoard: null,
    phase: 'clue', spectrum: null, target: 50, clue: null, spoken: false, guesses: {}, rerolls: 0, result: null, timerEnds: null, revealedAt: 0, history: [],
    teamsMode, members, teamOf,
    teamScores: teamsMode ? { A: 0, B: 0 } : null,
    psychicIdx: { A: -1, B: -1 }, captainIdx: { A: -1, B: -1 },
    psychicTeam: null, guessingTeam: null, captain: null, teamGuess: null, teamDial: 50,
    totalTurns: teamsMode ? teamTurns(turns, members) * 2 : order.length
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; state.scores[p.id] = 0; });
  nextTurn(state, ctx);
  return state;
}
const specKey = (sp) => (sp || []).join('|');
// Refill from the whole pool (minus the card on the table) when the deck runs
// out, so rerolls on turn 1 with a tiny custom pack never draw a blank.
function drawSpectrum(state, ctx) {
  if (!state.deck.length) {
    const all = pool(ctx.settings);
    const rest = all.filter((sp) => specKey(sp) !== specKey(state.spectrum));
    state.deck = shuffle(rest.length ? rest : all);
  }
  return state.deck.pop() || state.spectrum;
}
// excludePid: a player who is leaving right now (still in ctx.players while
// playerLeft runs), so they are never picked as psychic or captain.
function nextTurn(state, ctx, excludePid) {
  ctx.clearTimer('w');
  state.timerEnds = null;
  state.nextAt = null;
  // "Time ran out for X" shows only on the turn right after the skip.
  state.skippedNote = state.skipped || null;
  state.skipped = null;
  if (state.teamsMode) {
    state.turn += 1;
    if (state.turn >= state.totalTurns) { finish(state, ctx, undefined, excludePid); return; }
    // A team with nobody connected cannot play: the other team takes the game.
    const alive = aliveTeams(state, ctx, excludePid);
    if (alive === null) { finish(state, ctx, []); return; }
    if (alive !== 'both') { finish(state, ctx, state.members[alive].filter((pid) => pid !== excludePid && present(ctx, pid))); return; }
    if (state.turn > 0) state.prevBoard = standings(state);
    // Teams alternate as psychic; the clue-giver and the guessing team's
    // captain each rotate within their own team.
    const psyTeam = state.turn % 2 === 0 ? 'A' : 'B';
    state.psychicTeam = psyTeam;
    state.guessingTeam = psyTeam === 'A' ? 'B' : 'A';
    state.psychic = nextPsychic(state, ctx, psyTeam, excludePid);
    state.captain = nextCaptain(state, ctx, state.guessingTeam, excludePid);
    if (!state.psychic || !state.captain) { finish(state, ctx, undefined, excludePid); return; }
    state.spectrum = drawSpectrum(state, ctx);
    state.target = 4 + Math.floor(Math.random() * 93); // keep the bullseye on the dial
    state.clue = null;
    state.spoken = false;
    state.guesses = {};
    state.teamGuess = null;
    state.teamDial = 50;
    state.rerolls = 0;
    state.result = null;
    state.phase = 'clue';
    startClue(state, ctx);
    return;
  }
  do { state.turn += 1; } while (state.turn < state.order.length && (state.order[state.turn] === excludePid || !ctx.players.some((p) => p.id === state.order[state.turn])));
  if (state.turn >= state.order.length) { finish(state, ctx, undefined, excludePid); return; }
  // Snapshot the standings before this turn starts, so the scoreboard
  // after the turn can show rank movement vs the previous turn. Turn 1
  // has no previous standings, so prevBoard stays null until turn 2.
  if (state.turn > 0) state.prevBoard = standings(state);
  state.psychic = state.order[state.turn];
  state.spectrum = drawSpectrum(state, ctx);
  state.target = 4 + Math.floor(Math.random() * 93); // keep the bullseye on the dial
  state.clue = null;
  state.spoken = false;
  state.guesses = {};
  state.rerolls = 0;
  state.result = null;
  state.phase = 'clue';
  startClue(state, ctx);
}
// Clue timer (Time to give the clue). A psychic who never gives a clue
// (phone on but nobody there) loses that turn, so the room never waits
// forever. The host's "Clue given" still moves on at any time.
function startClue(state, ctx) {
  const secs = Number(ctx.settings.clueTime) || 0;
  ctx.clearTimer('w');
  state.timerEnds = null;
  if (!secs) return;
  state.timerEnds = Date.now() + secs * 1000;
  const turn = state.turn;
  ctx.setTimer('w', secs * 1000, (st, c) => {
    if (st.phase !== 'clue' || st.turn !== turn) return;
    st.timerEnds = null;
    st.skipped = st.names[st.psychic] || 'The psychic';
    nextTurn(st, c);
  });
}
function guessers(state, ctx) {
  // Team mode: only the guessing team's captain holds the dial.
  if (state.teamsMode) return state.captain ? [state.captain] : [];
  return ctx.players.map((p) => p.id).filter((pid) => pid !== state.psychic);
}

// Standings snapshot [{ id, score }] best first, taken at the start of a
// turn so the next scoreboard can show rank movement vs the previous
// turn. Competition ranking: tied scores share a rank (1 + number of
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
function startGuess(state, ctx) {
  state.phase = 'guess';
  const secs = Number(ctx.settings.guessTime) || 0;
  ctx.clearTimer('w');
  if (secs) { state.timerEnds = Date.now() + secs * 1000; ctx.setTimer('w', secs * 1000, (st, c) => { st.timerEnds = null; reveal(st, c); }); }
}
const isHere = (ctx, pid) => ctx.players.some((p) => p.id === pid && p.connected);
// Every guesser whose phone is here has locked in: reveal. Solo only (team
// mode reveals the moment the captain locks). A phone that stays away is
// handled by autoSkip below.
function allLocked(state, ctx, gonePid) {
  const need = guessers(state, ctx).filter((x) => x !== gonePid && isHere(ctx, x));
  return need.every((x) => state.guesses[x] !== undefined);
}
function reveal(state, ctx) {
  ctx.clearTimer('w');
  state.timerEnds = null;
  const pts = {};
  if (state.teamsMode) {
    // One guess for the whole guessing team, from its captain. The band
    // points go to the guessing team; the psychic team gets 1 less.
    // Neither depends on team size.
    const guessTeam = state.guessingTeam, psyTeam = state.psychicTeam;
    const bandPts = state.teamGuess === null || state.teamGuess === undefined ? 0 : pointsFor(Math.abs(state.teamGuess - state.target));
    // Only members still in the room score.
    const guessMembers = (state.members[guessTeam] || []).filter((pid) => present(ctx, pid));
    const psyMembers = (state.members[psyTeam] || []).filter((pid) => present(ctx, pid));
    const psyPts = teamPsychicPts(bandPts);
    guessMembers.forEach((pid) => { pts[pid] = bandPts; state.scores[pid] = (state.scores[pid] || 0) + bandPts; });
    psyMembers.forEach((pid) => { pts[pid] = psyPts; state.scores[pid] = (state.scores[pid] || 0) + psyPts; });
    state.teamScores[guessTeam] += bandPts;
    state.teamScores[psyTeam] += psyPts;
    state.result = { pts, avg: bandPts, bandPts, psyPts };
    state.history.push({
      spectrum: state.spectrum, target: state.target, clue: state.clue, psychic: state.psychic,
      guesses: state.teamGuess === null || state.teamGuess === undefined ? [] : [{ pid: state.captain, value: state.teamGuess }],
      avgGuess: state.teamGuess === null || state.teamGuess === undefined ? null : state.teamGuess
    });
    endReveal(state, ctx);
    return;
  }
  const list = Object.keys(state.guesses).map((pid) => {
    const d = Math.abs(state.guesses[pid] - state.target);
    pts[pid] = pointsFor(d);
    return pts[pid];
  });
  const avg = list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
  // Psychic scoring: per player whose guess landed in a scoring zone.
  const scorers = Object.keys(pts).filter((pid) => pts[pid] > 0).length;
  pts[state.psychic] = psychicRate(ctx.players.length) * scorers;
  Object.keys(pts).forEach((pid) => { state.scores[pid] = (state.scores[pid] || 0) + pts[pid]; });
  state.result = { pts, avg };
  // Keep the whole turn for the TV guess history: where the target was,
  // where each guess landed, and the room's average guess.
  const guessVals = Object.keys(state.guesses).map((pid) => state.guesses[pid]);
  const avgGuess = guessVals.length ? Math.round((guessVals.reduce((a, b) => a + b, 0) / guessVals.length) * 10) / 10 : null;
  state.history.push({
    spectrum: state.spectrum, target: state.target, clue: state.clue, psychic: state.psychic,
    guesses: Object.keys(state.guesses).map((pid) => ({ pid, value: state.guesses[pid] })),
    avgGuess
  });
  endReveal(state, ctx);
}
// Reveal and score screens move on by themselves (Next turn still skips ahead).
function endReveal(state, ctx) {
  state.phase = 'reveal';
  state.revealedAt = Date.now();
  state.nextAt = state.revealedAt + REVEAL_MS;
  ctx.setTimer('w', REVEAL_MS, (st, c) => { if (st.phase === 'reveal') nextTurn(st, c); });
}
// Only players still in the room can be crowned (excludePid: one leaving right now).
function finish(state, ctx, winners, excludePid) {
  ctx.clearTimer('w');
  state.timerEnds = null;
  state.phase = 'over';
  const here = (pid) => pid !== excludePid && present(ctx, pid);
  if (winners !== undefined) {
    state.winners = winners;
  } else if (state.teamsMode) {
    const top = Math.max(state.teamScores.A, state.teamScores.B);
    state.winners = TEAM_DEFS.filter((t) => state.teamScores[t.id] === top).flatMap((t) => state.members[t.id].filter(here));
  } else {
    const ids = Object.keys(state.scores).filter(here);
    const best = Math.max(0, ...ids.map((pid) => state.scores[pid]));
    state.winners = ids.filter((pid) => state.scores[pid] === best);
  }
  ctx.win(state.winners);
}

// Game-over stats, computed only from the round history: each round's
// spectrum, target, clue, psychic and the guesses made that round.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  let closest = null, closestD = Infinity;
  const bulls = {};
  state.history.forEach((h) => {
    (h.guesses || []).forEach((g) => {
      const d = Math.abs(g.value - h.target);
      if (d <= 3) bulls[g.pid] = (bulls[g.pid] || 0) + 1;
      if (d < closestD) { closestD = d; closest = { pid: g.pid, d, clue: h.clue, spectrum: h.spectrum }; }
    });
  });
  const stats = [];
  let bestMoment = null;
  if (closest) {
    const spec = closest.spectrum ? closest.spectrum.join(' to ') : '';
    const clue = closest.clue ? '“' + closest.clue + '”' : 'a spoken clue';
    stats.push({ label: 'Closest guess', value: name(closest.pid) + ' · ' + closest.d + ' off' });
    bestMoment = name(closest.pid) + ' landed ' + closest.d + ' off the target on ' + spec + ' with ' + clue + '.';
  }
  const bullTop = maxBy(Object.keys(bulls), (pid) => bulls[pid]);
  if (bullTop) stats.push({ label: 'Bullseyes', value: name(bullTop) + ' · ' + bulls[bullTop] });
  return { stats, bestMoment };
}

const actions = {
  reroll(state, actor, msg, ctx) {
    if (state.phase !== 'clue' || actor.id !== state.psychic || state.rerolls >= 2) return;
    if (!pool(ctx.settings).some((sp) => specKey(sp) !== specKey(state.spectrum))) ctx.fail('No other spectrum to pick.');
    state.spectrum = drawSpectrum(state, ctx);
    state.target = 4 + Math.floor(Math.random() * 93);
    state.rerolls += 1;
  },
  // The psychic either types the clue ({ text }) or says it out loud ({ spoken: true }).
  // The TV / host can also push on (counts as said out loud).
  clue(state, actor, { text, spoken }, ctx) {
    if (state.phase !== 'clue' || (actor.id !== state.psychic && !actor.isController)) return;
    const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (actor.id === state.psychic && !spoken && !t) ctx.fail('Type your clue, or tap "I said it out loud".');
    if (actor.id === state.psychic && !spoken) {
      // Real-game rules: no numbers, and not the words on the spectrum card.
      if (/\d/.test(t) || /\b(zero|two|three|four|five|six|seven|eight|nine|ten|percent)\b/i.test(t)) ctx.fail('No numbers in the clue.');
      const said = t.toLowerCase().split(/[^a-z']+/).filter(Boolean);
      const card = (state.spectrum || []).join(' ').toLowerCase().split(/[^a-z']+/).filter((w) => w.length >= 3 && !['not', 'the', 'and', 'for', 'you', 'your', 'very', 'bad', 'good', 'thing'].includes(w));
      const hit = card.find((w) => said.includes(w));
      if (hit) ctx.fail('Don\'t use a word from the card ("' + hit + '").');
    }
    state.clue = spoken || actor.id !== state.psychic ? null : t;
    state.spoken = !state.clue;
    startGuess(state, ctx);
  },
  // Team mode: the captain's live dial position, so the TV needle follows
  // the captain's phone while they aim. No scoring effect until lock-in.
  dial(state, actor, { value }, ctx) {
    if (!state.teamsMode || state.phase !== 'guess' || actor.id !== state.captain) return;
    const v = Math.max(0, Math.min(100, Math.round(Number(value))));
    if (!Number.isFinite(v)) return;
    state.teamDial = v;
  },
  guess(state, actor, { value }, ctx) {
    if (state.phase !== 'guess' || actor.isScreen || actor.id === state.psychic) return;
    const v = Math.max(0, Math.min(100, Math.round(Number(value))));
    if (!Number.isFinite(v)) return;
    if (state.teamsMode) {
      // The captain's lock is the team's lock: one guess, reveal now.
      if (actor.id !== state.captain) return;
      state.teamGuess = v;
      state.teamDial = v;
      state.guesses[actor.id] = v;
      reveal(state, ctx);
      return;
    }
    state.guesses[actor.id] = v;
    if (allLocked(state, ctx)) reveal(state, ctx);
  },
  unlock(state, actor) {
    // Team mode has nothing to unlock: the captain's lock reveals at once.
    if (state.teamsMode) return;
    if (state.phase === 'guess') delete state.guesses[actor.id];
  },
  next(state, actor, msg, ctx) {
    if (!actor.isController && actor.id !== state.psychic) return;
    if (state.phase === 'clue' && actor.isController) { state.clue = null; state.spoken = true; startGuess(state, ctx); }
    else if (state.phase === 'guess' && actor.isController) reveal(state, ctx);
    else if (state.phase === 'reveal') nextTurn(state, ctx);
  }
};

// Test bots: the psychic types a clue or says it out loud, guessers land somewhere near the target,
// and the psychic moves on once the reveal has had time to play.
const BOT_CLUES = ['Coffee', 'A wet sock', 'Tuesday', 'Pineapple on pizza', 'My uncle at a wedding', 'Jazz', 'Grandma\'s couch', 'Lava', 'A parking ticket'];
function bot(state, pid, ctx) {
  if (state.phase === 'clue' && pid === state.psychic) {
    // Never a clue that shares a word with the card (the clue rule would refuse it and the bot would stall).
    const card = (state.spectrum || []).join(' ').toLowerCase();
    const ok = BOT_CLUES.filter((c) => !c.toLowerCase().split(/[^a-z']+/).some((w) => w.length >= 3 && card.includes(w)));
    return Math.random() < 0.1 || !ok.length ? { type: 'clue', spoken: true } : { type: 'clue', text: ok[Math.floor(Math.random() * ok.length)] };
  }
  if (state.phase === 'guess' && pid !== state.psychic) {
    if (state.teamsMode) {
      // Only the guessing team's captain holds the dial. Nudge it live
      // first sometimes, so the TV needle moves, then lock in.
      if (pid !== state.captain || state.teamGuess !== null && state.teamGuess !== undefined) return null;
      const v = Math.max(0, Math.min(100, state.target + Math.round((Math.random() - 0.5) * 40)));
      if (Math.random() < 0.4) return { type: 'dial', value: v };
      return { type: 'guess', value: v };
    }
    if (state.guesses[pid] === undefined) {
      return { type: 'guess', value: Math.max(0, Math.min(100, state.target + Math.round((Math.random() - 0.5) * 40))) };
    }
  }
  if (state.phase === 'reveal' && pid === state.psychic && Date.now() - (state.revealedAt || 0) > 3500) return { type: 'next' };
  return null;
}

function playerJoined(state, p) {
  state.names[p.id] = p.name; state.colors[p.id] = p.color;
  if (state.scores[p.id] === undefined) state.scores[p.id] = 0;
  if (state.teamsMode && !state.teamOf[p.id]) {
    // Join the smaller team.
    const teamId = state.members.A.length <= state.members.B.length ? 'A' : 'B';
    state.teamOf[p.id] = teamId;
    state.members[teamId].push(p.id);
  }
  // Individual: a late joiner gets a psychic turn at the end of every round
  // of turns that has not finished yet.
  if (!state.teamsMode && state.phase !== 'over' && Array.isArray(state.cycleEnds) && !state.order.includes(p.id)) {
    for (let k = state.cycleEnds.length - 1; k >= 0; k--) {
      if (state.cycleEnds[k] <= state.turn) continue;
      state.order.splice(state.cycleEnds[k], 0, p.id);
      for (let j = k; j < state.cycleEnds.length; j++) state.cycleEnds[j] += 1;
    }
    state.totalTurns = state.order.length;
  }
}
function playerLeft(state, pid, ctx) {
  // The server calls this before it removes the leaver from ctx.players,
  // so every check here leaves pid out by hand.
  delete state.guesses[pid];
  if (state.phase === 'over') return;
  if (state.teamsMode) {
    if (pid === state.psychic && state.phase === 'clue') {
      // A teammate takes over the clue; the team keeps its turn.
      const alive = aliveTeams(state, ctx, pid);
      const sub = alive === 'both' ? nextPsychic(state, ctx, state.psychicTeam, pid) : null;
      if (sub) { state.psychic = sub; state.clue = null; state.spoken = false; state.rerolls = 0; startClue(state, ctx); return; }
      nextTurn(state, ctx, pid); return;
    }
    // The captain can leave during the clue too: the next member takes the
    // dial. Nobody left on that team: move on (nextTurn ends the game when a
    // team is empty).
    if ((state.phase === 'clue' || state.phase === 'guess') && pid === state.captain) {
      state.captain = nextCaptain(state, ctx, state.guessingTeam, pid);
      if (!state.captain && state.phase === 'clue') { nextTurn(state, ctx, pid); return; }
      if (!state.captain && state.phase === 'guess') { reveal(state, ctx); return; }
    }
    if (state.phase === 'guess') {
      // The whole guessing team is gone: reveal now instead of waiting.
      const rest = state.members[state.guessingTeam].filter((x) => x !== pid && present(ctx, x));
      if (!rest.length) reveal(state, ctx);
    }
    return;
  }
  // The psychic leaving before their clue skips their turn. After the clue,
  // the others finish guessing.
  if (pid === state.psychic && state.phase === 'clue') { nextTurn(state, ctx, pid); return; }
  // Their guess never counts: if everyone left has locked in, reveal now
  // instead of waiting on someone who is gone.
  if (state.phase === 'guess' && allLocked(state, ctx, pid)) reveal(state, ctx);
}

// A phone that has been off for a while (server.js calls this every few
// seconds). Only acts when the round is waiting on that player right now:
// a psychic who has not given the clue loses that clue turn (a connected
// teammate takes it in Teams), a guesser who has not locked in is counted as
// done (no points), and a captain hands the dial to a connected teammate
// (no one left: reveal with no guess, like the host's Reveal now).
function autoSkip(state, pid, ctx) {
  if (state.phase === 'clue' && pid === state.psychic) {
    if (state.teamsMode) {
      const sub = connectedSwap(state, ctx, state.psychicTeam, 'psychicIdx', pid);
      if (sub) { state.psychic = sub; state.clue = null; state.spoken = false; state.rerolls = 0; startClue(state, ctx); return true; }
    }
    nextTurn(state, ctx);
    return true;
  }
  if (state.teamsMode) {
    if ((state.phase === 'clue' || state.phase === 'guess') && pid === state.captain && (state.teamGuess === null || state.teamGuess === undefined)) {
      const sub = connectedSwap(state, ctx, state.guessingTeam, 'captainIdx', pid);
      if (sub) { state.captain = sub; return true; }
      if (state.phase === 'guess') { reveal(state, ctx); return true; }
    }
    return false;
  }
  if (state.phase === 'guess' && pid !== state.psychic && state.guesses[pid] === undefined) {
    if (allLocked(state, ctx, pid)) { reveal(state, ctx); return true; }
  }
  return false;
}

function view(state, viewer, ctx) {
  const P = (pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] });
  const isPsychic = viewer.id === state.psychic;
  const myTeam = state.teamsMode ? (state.teamOf[viewer.id] || null) : null;
  // Team mode: the whole psychic team knows the target (they give the clue
  // together); everyone else only sees it on reveal.
  const showTarget = state.phase === 'reveal' || state.phase === 'over' || isPsychic ||
    (state.teamsMode && myTeam !== null && myTeam === state.psychicTeam);
  // Team mode: every member shows their team's total, not a personal score.
  const board = Object.keys(state.scores).filter((pid) => ctx.players.some((p) => p.id === pid))
    .map((pid) => Object.assign(P(pid), {
      score: state.teamsMode ? (state.teamScores[state.teamOf[pid]] || 0) : state.scores[pid],
      gained: state.result ? state.result.pts[pid] || 0 : 0,
      team: state.teamsMode ? (state.teamOf[pid] || null) : null,
      teamColor: state.teamsMode && state.teamOf[pid] ? teamDef(state.teamOf[pid]).color : null,
      teamName: state.teamsMode && state.teamOf[pid] ? teamDef(state.teamOf[pid]).name : null
    }))
    .sort((a, b) => b.score - a.score);
  // Per-turn leaderboard: rank now, rank at the start of this turn
  // (null on turn 1 / for newcomers), and movement (positive = moved up).
  const rankList = board.map((e) => ({ id: e.id, score: e.score }));
  board.forEach((e) => {
    e.rank = rankOf(rankList, e.id);
    e.prevRank = state.prevBoard ? rankOf(state.prevBoard, e.id) : null;
    e.move = e.prevRank === null ? null : e.prevRank - e.rank;
  });
  const gs = guessers(state, ctx);
  // Reveal needles: one per player in solo, one per team (the captain's
  // locked guess, in the team color) in team mode.
  const revealGuesses = state.phase !== 'reveal' ? null : state.teamsMode
    ? (state.teamGuess === null || state.teamGuess === undefined ? []
      : [{ id: 'team-' + state.guessingTeam, name: state.guessingTeam, color: teamDef(state.guessingTeam).color, value: state.teamGuess, pts: state.result.bandPts }])
    : Object.keys(state.guesses).map((pid) => Object.assign(P(pid), { value: state.guesses[pid], pts: state.result.pts[pid] }));
  const v = {
    phase: state.phase,
    // Capped, so game over reads "Turn 5 / 5", not "Turn 6 / 5".
    turn: Math.min(state.turn + 1, state.totalTurns), turns: state.totalTurns,
    psychic: state.psychic ? P(state.psychic) : null,
    spectrum: state.spectrum,
    target: showTarget ? state.target : null,
    bands: BANDS,
    clue: state.clue,
    spoken: !!state.spoken,
    avg: state.result ? Math.round(state.result.avg * 10) / 10 : null,
    guessers: gs.map((pid) => Object.assign(P(pid), { locked: state.guesses[pid] !== undefined })),
    guesses: revealGuesses,
    psychicPts: state.result ? state.result.pts[state.psychic] : null,
    teamsMode: state.teamsMode,
    teams: state.teamsMode ? TEAM_DEFS.map((t) => ({
      id: t.id, name: t.name, color: t.color, score: state.teamScores[t.id],
      members: state.members[t.id].filter((pid) => ctx.players.some((p) => p.id === pid)).map((pid) => P(pid)),
      captain: state.guessingTeam === t.id && state.captain ? P(state.captain) : null,
      psychic: state.psychicTeam === t.id && state.psychic ? P(state.psychic) : null
    })) : null,
    psychicTeam: state.psychicTeam,
    guessingTeam: state.guessingTeam,
    captain: state.captain ? P(state.captain) : null,
    teamDial: state.teamsMode ? state.teamDial : null,
    teamGuess: state.teamsMode ? state.teamGuess : null,
    // Past turns, for the TV guess history: spectrum, target, average
    // guess and each player's dial position. Latest turn last.
    history: state.history.map((h, i) => ({
      turn: i + 1,
      spectrum: h.spectrum, target: h.target, clue: h.clue, psychic: P(h.psychic),
      avgGuess: h.avgGuess !== undefined ? h.avgGuess : null,
      guesses: (h.guesses || []).map((g) => Object.assign(P(g.pid), { value: g.value }))
    })),
    scores: board,
    winners: state.winners || null,
    timerEnds: state.timerEnds, now: Date.now(),
    // The last psychic ran out of clue time (shown during this turn's clue only).
    skipped: state.phase === 'clue' ? (state.skippedNote || null) : null,
    // Reveal timing: when the dial opened, and when the next turn starts by itself.
    revealAt: state.phase === 'reveal' ? state.revealedAt : null,
    nextAt: state.phase === 'reveal' ? (state.nextAt || null) : null,
    me: viewer.isScreen ? null : {
      psychic: isPsychic,
      guess: state.teamsMode ? state.teamGuess : (state.guesses[viewer.id] !== undefined ? state.guesses[viewer.id] : null),
      canReroll: isPsychic && state.phase === 'clue' && state.rerolls < 2,
      rerollsLeft: 2 - state.rerolls,
      score: state.teamsMode ? (state.teamScores[myTeam] || 0) : (state.scores[viewer.id] || 0),
      team: myTeam,
      isCaptain: state.teamsMode && viewer.id === state.captain,
      isPsychicTeam: state.teamsMode && myTeam !== null && myTeam === state.psychicTeam
    }
  };
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot };
