// Secret Dictator: a hidden-role game of elections, policies and betrayal (Secret Hitler style).
// Liberals try to pass 5 Liberal policies or execute the Dictator. Fascists try to pass 6 Fascist
// policies or get the Dictator elected Chancellor once 3 Fascist policies are down.
const { shuffle, maxBy } = require('./_util');

// Every player-facing name lives here. Rename the game by editing this object only.
// The client never hardcodes these: they are sent in every view as `theme`.
// Every player-facing name lives here. The "Name and words" setting picks one; the client reads view.theme.
// Add a theme by copying one of these blocks.
const THEMES = {
  hitler: {
  name: 'Secret Hitler', emoji: '🦅', tagline: 'Pass laws. Trust no one. Find Hitler.',
  liberal: { team: 'Liberals', member: 'Liberal', party: 'Liberal party', policy: 'Liberal policy', policies: 'Liberal policies', color: '#2f63b8' },
  fascist: { team: 'Fascists', member: 'Fascist', party: 'Fascist party', policy: 'Fascist policy', policies: 'Fascist policies', color: '#c8372d' },
  leader: 'Hitler', Leader: 'Hitler', leaderName: 'Hitler',
  president: 'President', chancellor: 'Chancellor', ja: 'Ja!', nein: 'Nein!', government: 'government',
  powers: {
    investigate: { name: 'Investigate loyalty', short: 'Investigate', desc: "The President sees one player's party card." },
    peek: { name: 'Policy peek', short: 'Peek', desc: 'The President secretly looks at the top 3 policies.' },
    special: { name: 'Special election', short: 'Special election', desc: 'The President picks the next President.' },
    execute: { name: 'Execution', short: 'Execute', desc: 'The President removes a player from the game.' }
  }
},
  mob: {
  name: 'Secret Mob Boss', emoji: '🎩', tagline: 'Clean up the city. Or own it. Find the Godfather.',
  liberal: { team: 'Cops', member: 'Cop', party: 'the Police', policy: 'Crackdown', policies: 'Crackdowns', color: '#2f63b8' },
  fascist: { team: 'Mobsters', member: 'Mobster', party: 'the Mob', policy: 'Racket', policies: 'Rackets', color: '#c8372d' },
  leader: 'the Godfather', Leader: 'The Godfather', leaderName: 'Godfather',
  president: 'Mayor', chancellor: 'Police Chief', ja: 'Yeah!', nein: 'Nah!', government: 'government',
  powers: {
    investigate: { name: 'Investigate loyalty', short: 'Investigate', desc: "The Mayor sees one player's party card." },
    peek: { name: 'Policy peek', short: 'Peek', desc: 'The Mayor secretly looks at the top 3 policies.' },
    special: { name: 'Special election', short: 'Special election', desc: 'The Mayor picks the next Mayor.' },
    execute: { name: 'Execution', short: 'Execute', desc: 'The Mayor removes a player from the game.' }
  }
},
  lizard: {
  name: 'Secret Lizard King', emoji: '🦎', tagline: 'Some of you are not human. One of you is their king.',
  liberal: { team: 'Humans', member: 'Human', party: 'Team Human', policy: 'Human law', policies: 'Human laws', color: '#2f63b8' },
  fascist: { team: 'Lizards', member: 'Lizard', party: 'the Lizard People', policy: 'Lizard law', policies: 'Lizard laws', color: '#c8372d' },
  leader: 'the Lizard King', Leader: 'The Lizard King', leaderName: 'Lizard King',
  president: 'Captain', chancellor: 'First Mate', ja: 'Aye!', nein: 'Nay!', government: 'government',
  powers: {
    investigate: { name: 'Investigate loyalty', short: 'Investigate', desc: "The Captain sees one player's party card." },
    peek: { name: 'Policy peek', short: 'Peek', desc: 'The Captain secretly looks at the top 3 policies.' },
    special: { name: 'Special election', short: 'Special election', desc: 'The Captain picks the next Captain.' },
    execute: { name: 'Execution', short: 'Execute', desc: 'The Captain removes a player from the game.' }
  }
},
  alien: {
  name: 'Secret Alien', emoji: '👽', tagline: 'Some of you are not human. One of you is their lord.',
  liberal: { team: 'Humans', member: 'Human', party: 'Team Earth', policy: 'Earth law', policies: 'Earth laws', color: '#2f63b8' },
  fascist: { team: 'Aliens', member: 'Alien', party: 'the Aliens', policy: 'Alien law', policies: 'Alien laws', color: '#c8372d' },
  leader: 'the Alien Lord', Leader: 'The Alien Lord', leaderName: 'Alien Lord',
  president: 'Commander', chancellor: 'First Officer', ja: 'Affirmative!', nein: 'Negative!', government: 'government',
  powers: {
    investigate: { name: 'Investigate loyalty', short: 'Investigate', desc: "The Commander sees one player's party card." },
    peek: { name: 'Policy peek', short: 'Peek', desc: 'The Commander secretly looks at the top 3 policies.' },
    special: { name: 'Special election', short: 'Special election', desc: 'The Commander picks the next Commander.' },
    execute: { name: 'Execution', short: 'Execute', desc: 'The Commander removes a player from the game.' }
  }
},
  vikings: {
  name: 'Vikings vs Packers', emoji: '🏈', tagline: 'Skol! Find the Packers Captain before Green Bay takes over.',
  liberal: { team: 'Vikings', member: 'Viking', party: 'the Vikings', policy: 'Vikings play', policies: 'Vikings plays', color: '#2f63b8' },
  fascist: { team: 'Packers', member: 'Packer', party: 'the Packers', policy: 'Packers play', policies: 'Packers plays', color: '#c8372d' },
  leader: 'the Packers Captain', Leader: 'The Packers Captain', leaderName: 'Packers Captain',
  president: 'Head Coach', chancellor: 'Quarterback', ja: 'Skol!', nein: 'Nope!', government: 'government',
  powers: {
    investigate: { name: 'Investigate loyalty', short: 'Investigate', desc: "The Head Coach sees one player's party card." },
    peek: { name: 'Policy peek', short: 'Peek', desc: 'The Head Coach secretly looks at the top 3 policies.' },
    special: { name: 'Special election', short: 'Special election', desc: 'The Head Coach picks the next Head Coach.' },
    execute: { name: 'Execution', short: 'Execute', desc: 'The Head Coach removes a player from the game.' }
  }
}
};
const THEME = THEMES.hitler; // names used in the lobby (how-to text, setting labels)
const TT = (state) => THEMES[state && state.theme] || THEME;

const meta = {
  id: 'secret',
  name: THEME.name,
  emoji: THEME.emoji,
  tagline: THEME.tagline,
  desc: 'A hidden-role game for 5 to 10 players. Liberals and Fascists elect governments and pass policies. One Fascist is secretly the Dictator.',
  min: 5,
  max: 10,
  color: '#c8372d',
  howTo: [
    'Everyone gets a secret role. Most are ' + THEME.liberal.team + '. A few are ' + THEME.fascist.team + ', and one of them is ' + THEME.leader + '.',
    'Each round the ' + THEME.president + ' picks a ' + THEME.chancellor + '. Everyone votes ' + THEME.ja + ' or ' + THEME.nein + ' on their phone.',
    'The ' + THEME.president + ' draws 3 policies and passes 2. The ' + THEME.chancellor + ' enacts 1.',
    THEME.liberal.team + ' win with 5 ' + THEME.liberal.member + ' policies or by executing ' + THEME.leader + '.',
    THEME.fascist.team + ' win with 6 ' + THEME.fascist.member + ' policies, or by electing ' + THEME.leader + ' ' + THEME.chancellor + ' after 3.'
  ]
};

// `tv: true` = always shown as a chip on the TV lobby. `short` = the chip label (the sheet keeps the long one).
const settings = [
  { key: 'theme', label: 'Name and words', short: 'Name', tv: true, type: 'select', default: 'hitler', options: [
    { value: 'hitler', label: 'Secret Hitler (Liberals vs Fascists)' },
    { value: 'mob', label: 'Secret Mob Boss (Cops vs Mobsters)' }, { value: 'lizard', label: 'Secret Lizard King (Humans vs Lizards)' },
    { value: 'alien', label: 'Secret Alien (Humans vs Aliens)' }, { value: 'vikings', label: 'Vikings vs Packers' }
  ], help: 'Same rules, different names on every screen.' },
  { key: 'showVotes', label: 'Show who voted how', short: 'Show votes', type: 'toggle', default: true,
    help: 'Standard. Off: the TV only shows the totals.' },
  { key: 'dictatorKnows', label: THEME.Leader + ' knows the ' + THEME.fascist.team, short: THEME.leaderName + ' knows team', type: 'select', default: 'auto', options: [
    { value: 'auto', label: 'Auto (5-6 players only, standard)' }, { value: 'always', label: 'Always' }, { value: 'never', label: 'Never' }
  ] },
  { key: 'powers', label: 'Executive powers', short: 'Powers', type: 'select', default: 'standard', options: [
    { value: 'standard', label: 'Standard (by player count)' }, { value: 'fewer', label: 'Fewer powers' },
    { value: 'more', label: 'More powers' }, { value: 'none', label: 'No powers (pure politics)' }
  ], help: 'Powers unlock on the ' + THEME.fascist.member + ' track.' },
  { key: 'fascistCards', label: THEME.fascist.member + ' policies in the deck', short: THEME.fascist.member + ' cards', type: 'select', default: 11, options: [
    { value: 11, label: '11 (standard)' }, { value: 9, label: '9 (easier for ' + THEME.liberal.team + ')' },
    { value: 10, label: '10' }, { value: 12, label: '12 (harder for ' + THEME.liberal.team + ')' }
  ] },
  { key: 'liberalCards', label: THEME.liberal.member + ' policies in the deck', short: THEME.liberal.member + ' cards', type: 'select', default: 6, options: [
    { value: 6, label: '6 (standard)' }, { value: 5, label: '5' }, { value: 7, label: '7' }, { value: 8, label: '8' }
  ] },
  { key: 'dictatorZone', label: THEME.Leader + ' wins as ' + THEME.chancellor + ' after', short: THEME.leaderName + ' zone', type: 'select', default: 3, options: [
    { value: 3, label: '3 ' + THEME.fascist.member + ' policies (standard)' }, { value: 2, label: '2 policies' },
    { value: 4, label: '4 policies' }
  ] },
  { key: 'veto', label: 'Veto power after 5 ' + THEME.fascist.member + ' policies', short: 'Veto', type: 'toggle', default: true },
  { key: 'night', label: 'Night phase', short: 'Night', type: 'select', default: 'auto', options: [
    { value: 'auto', label: 'Auto (on in TV mode, off with phones only)' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }
  ], help: 'Like the board game: after the roles, everyone closes their eyes and the ' + THEME.fascist.team + ' open theirs to see their team on their phone. Off: the ' + THEME.fascist.team + ' see their team right away.' },
  { key: 'nightTimer', label: 'Night phase length', short: 'Night timer', type: 'select', default: 30, options: [
    { value: 15, label: '15 seconds' }, { value: 10, label: '10 seconds' }, { value: 30, label: '30 seconds (standard)' }, { value: 0, label: 'No timer (the host wakes everyone)' }
  ], help: 'The host or TV can always wake everyone early.' },
  { key: 'discussTimer', label: 'Discussion before each vote', short: 'Discussion', type: 'select', default: 0, options: [
    { value: 0, label: 'Off (vote right away)' }, { value: 60, label: '1 minute' }, { value: 120, label: '2 minutes' }
  ] },
  { key: 'revealDead', label: 'Reveal party when executed', short: 'Reveal executed', type: 'toggle', default: false,
    help: 'Off is standard: the table only learns they were not ' + THEME.leader + '.' }
];

// Roles by player count: [liberals, fascists] (+ 1 Dictator).
const ROLE_COUNTS = { 5: [3, 1], 6: [4, 1], 7: [4, 2], 8: [5, 2], 9: [5, 3], 10: [6, 3] };
// The 5 slots on the Fascist track that can hold a power. Slot 6 wins the game.
const POWER_TRACKS = {
  standard: {
    small: [null, null, 'peek', 'execute', 'execute'],
    medium: [null, 'investigate', 'special', 'execute', 'execute'],
    large: ['investigate', 'investigate', 'special', 'execute', 'execute']
  },
  fewer: {
    small: [null, null, 'peek', 'execute', null],
    medium: [null, null, 'peek', 'execute', null],
    large: [null, 'investigate', 'special', 'execute', null]
  },
  more: {
    small: ['investigate', 'peek', 'special', 'execute', 'execute'],
    medium: ['investigate', 'investigate', 'special', 'execute', 'execute'],
    large: ['investigate', 'investigate', 'special', 'execute', 'execute']
  },
  none: { small: [null, null, null, null, null], medium: [null, null, null, null, null], large: [null, null, null, null, null] }
};
const LIB_GOAL = 5;
const FAS_GOAL = 6;
const PAUSE_MS = { vote: 3200, enact: 4200, execute: 4200, veto: 3500 };

function sizeOf(n) { return n <= 6 ? 'small' : n <= 8 ? 'medium' : 'large'; }
function powerTrack(n, preset) { return (POWER_TRACKS[preset] || POWER_TRACKS.standard)[sizeOf(n)].slice(); }
const partyOf = (role) => (role === 'liberal' ? 'liberal' : 'fascist');
const nameOf = (state, pid) => state.names[pid] || 'Someone';

// ---------------------------------------------------------------- setup
function setup(ctx) {
  const s = ctx.settings;
  const players = ctx.players.slice(0, meta.max);
  const n = players.length;
  if (n < meta.min) ctx.fail(meta.name + ' needs at least ' + meta.min + ' players.');
  const [libs, fas] = ROLE_COUNTS[n];
  const pile = shuffle([].concat(Array(libs).fill('liberal'), Array(fas).fill('fascist'), ['dictator']));
  const state = {
    theme: THEMES[s.theme] ? s.theme : 'hitler',
    phase: 'roles',            // roles -> nominate -> (discuss) -> vote -> pause -> legPres -> legChan -> (veto) -> pause -> (power) -> nominate ... -> over
    step: 1,                   // bumps on every phase change (the client uses it to replay animations once)
    n,
    seats: players.map((p) => p.id),
    names: {}, colors: {},
    roles: {}, alive: {}, ready: {},
    deck: [], discard: [],
    totalCards: 0,
    lib: 0, fas: 0, tracker: 0,
    track: powerTrack(n, s.powers),
    knows: s.dictatorKnows === 'always' ? true : s.dictatorKnows === 'never' ? false : n <= 6,
    zone: Number(s.dictatorZone) || 3,
    vetoOn: s.veto !== false,
    showVotes: s.showVotes !== false,
    revealDead: !!s.revealDead,
    discussSecs: Number(s.discussTimer) || 0,
    // Night phase: Fascists only see their team once everyone has "closed their eyes".
    nightOn: s.night === 'on' || s.night === true || ((s.night === 'auto' || s.night === undefined) && ctx.mode !== 'phones'),
    nightSecs: s.nightTimer === undefined ? 30 : Math.max(0, Number(s.nightTimer) || 0),
    nightDone: false, nightAt: 0,
    presIdx: Math.floor(Math.random() * n), // seat index of the regular rotation
    president: null, chancellor: null,       // chancellor = nominee until elected
    lastPres: null, lastChan: null,          // term limits (last elected government)
    votes: {}, lastVote: null,
    presHand: null, chanHand: null,
    vetoRefused: false,
    power: null,               // { type, target, result }
    peek: null,
    investigated: {},          // pid -> true (each player once)
    intel: {},                 // president pid -> [{ target, party }] (private notes)
    pause: null,               // { kind, id, ... } timed TV moment
    history: [],               // public record of each government
    log: [],
    winner: null, winReason: '', winHow: '',
    timerEnds: null
  };
  players.forEach((p, i) => {
    state.names[p.id] = p.name;
    state.colors[p.id] = p.color;
    state.roles[p.id] = pile[i];
    state.alive[p.id] = true;
  });
  const libCards = Number(s.liberalCards) || 6;
  const fasCards = Number(s.fascistCards) || 11;
  state.deck = shuffle([].concat(Array(libCards).fill('liberal'), Array(fasCards).fill('fascist')));
  state.totalCards = libCards + fasCards;
  state.log.push('Roles are dealt. Check your phone.');
  return state;
}

// ---------------------------------------------------------------- helpers
function setPhase(state, phase) { state.phase = phase; state.step += 1; }
function aliveIds(state) { return state.seats.filter((pid) => state.alive[pid]); }
function isSeated(state, pid) { return state.seats.includes(pid); }
function eligibleChancellors(state) {
  const alive = aliveIds(state);
  const out = alive.filter((pid) => {
    if (pid === state.president) return false;
    if (pid === state.lastChan) return false;
    if (pid === state.lastPres && alive.length > 5) return false;
    return true;
  });
  // Safety net: never leave a President with nobody to pick.
  return out.length ? out : alive.filter((pid) => pid !== state.president);
}
function termLimited(state, pid) {
  if (!state.alive[pid]) return false;
  if (pid === state.lastChan) return true;
  return pid === state.lastPres && aliveIds(state).length > 5;
}
function nextAliveIdx(state, idx) {
  for (let k = 1; k <= state.seats.length; k++) {
    const j = (idx + k) % state.seats.length;
    if (state.alive[state.seats[j]]) return j;
  }
  return idx;
}
function reshuffleIfNeeded(state) {
  if (state.deck.length >= 3) return false;
  state.deck = shuffle(state.deck.concat(state.discard));
  state.discard = [];
  state.log.push('The discard pile was shuffled back into the draw pile.');
  return true;
}
function clearRound(state) {
  state.chancellor = null;
  state.votes = {};
  state.presHand = null;
  state.chanHand = null;
  state.vetoRefused = false;
  state.power = null;
  state.peek = null;
  state.timerEnds = null;
}

function startPause(state, ctx, kind, data, then) {
  const id = state.step + 1;
  setPhase(state, 'pause');
  state.pause = Object.assign({ kind, id, then }, data || {});
  const ms = PAUSE_MS[kind] + (kind === 'vote' ? state.n * 180 : 0);
  state.timerEnds = null;
  ctx.setTimer('pause', ms, (st, c) => { if (st.phase === 'pause' && st.pause && st.pause.id === id) endPause(st, c); });
}
function endPause(state, ctx) {
  const p = state.pause;
  if (!p) return;
  ctx.clearTimer('pause');
  state.pause = null;
  state.lastPause = { kind: p.kind, policy: p.policy || null };
  if (p.then === 'win') { finish(state, ctx, p.winner, p.reason, p.how); return; }
  if (state.phase === 'over') return;
  if (p.then === 'afterVote') {
    // Someone in the new government left during the reveal: the round is void.
    if (state.lastVote.passed && (!state.alive[state.lastVote.president] || !state.alive[state.lastVote.chancellor])) { nextRound(state, ctx); return; }
    afterVote(state, ctx);
  } else if (p.then === 'afterEnact') afterEnact(state, ctx, p.policy, p.chaos);
  else if (p.then === 'afterVeto') failElection(state, ctx);
  else nextRound(state, ctx);
}

// Everyone has seen their role: the night (eyes closed, Fascists see each other), or straight to round 1.
function afterRoles(state, ctx) {
  if (state.nightOn && !state.nightDone) startNight(state, ctx);
  else startRounds(state, ctx);
}
function startNight(state, ctx) {
  setPhase(state, 'night');
  state.nightAt = Date.now();
  state.timerEnds = state.nightSecs > 0 ? state.nightAt + state.nightSecs * 1000 : null;
  state.log.push('Night falls. Everyone closes their eyes.');
  if (state.nightSecs > 0) {
    const step = state.step;
    ctx.setTimer('night', state.nightSecs * 1000, (st, c) => { if (st.phase === 'night' && st.step === step) endNight(st, c); });
  }
}
function endNight(state, ctx) {
  if (state.phase !== 'night') return;
  ctx.clearTimer('night');
  state.nightDone = true;
  state.timerEnds = null;
  state.log.push('Morning. Everyone opens their eyes.');
  startRounds(state, ctx);
}

function startRounds(state, ctx) {
  state.nightDone = true;
  state.president = state.seats[state.presIdx];
  if (!state.alive[state.president]) { state.presIdx = nextAliveIdx(state, state.presIdx); state.president = state.seats[state.presIdx]; }
  clearRound(state);
  setPhase(state, 'nominate');
  state.log.push(nameOf(state, state.president) + ' is the first ' + TT(state).president + '.');
}
function nextRound(state, ctx, specialPid) {
  clearRound(state);
  if (specialPid) {
    state.president = specialPid; // the rotation anchor (presIdx) stays on the caller
  } else {
    state.presIdx = nextAliveIdx(state, state.presIdx);
    state.president = state.seats[state.presIdx];
  }
  setPhase(state, 'nominate');
}

function openVote(state, ctx) {
  state.votes = {};
  state.timerEnds = null;
  ctx.clearTimer('discuss');
  setPhase(state, 'vote');
}
function allVoted(state) { return aliveIds(state).every((pid) => state.votes[pid] !== undefined); }
function resolveVote(state, ctx) {
  const alive = aliveIds(state);
  const ja = alive.filter((pid) => state.votes[pid] === true).length;
  const nein = alive.length - ja;
  const passed = ja > alive.length / 2;
  state.lastVote = {
    president: state.president, chancellor: state.chancellor, ja, nein, passed,
    votes: alive.map((pid) => ({ id: pid, ja: state.votes[pid] === true }))
  };
  state.history.push({ president: state.president, chancellor: state.chancellor, ja, nein, passed, policy: null, veto: false });
  state.log.push((passed ? 'Elected: ' : 'Rejected: ') + nameOf(state, state.president) + ' and ' + nameOf(state, state.chancellor) + ' (' + ja + '-' + nein + ').');
  startPause(state, ctx, 'vote', { passed, ja, nein }, 'afterVote');
}
function afterVote(state, ctx) {
  const v = state.lastVote;
  if (v.passed) {
    state.tracker = 0;
    state.lastPres = v.president;
    state.lastChan = v.chancellor;
    if (state.fas >= state.zone && state.roles[v.chancellor] === 'dictator') {
      finish(state, ctx, 'fascist', TT(state).Leader + ' (' + nameOf(state, v.chancellor) + ') was elected ' + TT(state).chancellor + '.', 'elected');
      return;
    }
    reshuffleIfNeeded(state);
    state.presHand = state.deck.splice(0, 3);
    setPhase(state, 'legPres');
    return;
  }
  failElection(state, ctx);
}
// The election tracker moves. On the third failure the top policy is enacted with no power.
function failElection(state, ctx) {
  state.tracker += 1;
  if (state.tracker >= 3) {
    reshuffleIfNeeded(state);
    const card = state.deck.shift();
    state.tracker = 0;
    state.lastPres = null;
    state.lastChan = null;
    state.log.push('Three failed governments. The country is in chaos: the top policy is enacted.');
    state.history.push({ chaos: true, policy: card });
    enactPolicy(state, ctx, card, true);
    return;
  }
  nextRound(state, ctx);
}
function enactPolicy(state, ctx, card, chaos) {
  if (card === 'liberal') state.lib += 1; else state.fas += 1;
  reshuffleIfNeeded(state);
  state.presHand = null;
  state.chanHand = null;
  state.log.push((card === 'liberal' ? TT(state).liberal.policy : TT(state).fascist.policy) + ' enacted' + (chaos ? ' by chaos.' : '.'));
  startPause(state, ctx, 'enact', { policy: card, chaos: !!chaos }, 'afterEnact');
}
function afterEnact(state, ctx, card, chaos) {
  if (state.lib >= LIB_GOAL) { finish(state, ctx, 'liberal', 'Five ' + TT(state).liberal.policies + ' were enacted.', 'policies'); return; }
  if (state.fas >= FAS_GOAL) { finish(state, ctx, 'fascist', 'Six ' + TT(state).fascist.policies + ' were enacted.', 'policies'); return; }
  const power = !chaos && card === 'fascist' && state.alive[state.president] ? state.track[state.fas - 1] : null;
  if (power) { startPower(state, ctx, power); return; }
  nextRound(state, ctx);
}
function startPower(state, ctx, type) {
  state.power = { type, target: null, result: null };
  if (type === 'peek') { reshuffleIfNeeded(state); state.peek = state.deck.slice(0, 3); }
  setPhase(state, 'power');
  state.log.push(TT(state).president + ' ' + nameOf(state, state.president) + ' gets a power: ' + TT(state).powers[type].name + '.');
}
function powerTargets(state) {
  if (state.phase !== 'power' || !state.power || state.power.target) return [];
  const others = aliveIds(state).filter((pid) => pid !== state.president);
  if (state.power.type === 'investigate') {
    const fresh = others.filter((pid) => !state.investigated[pid]);
    return fresh.length ? fresh : others;
  }
  if (state.power.type === 'peek') return [];
  return others;
}
function finish(state, ctx, winner, reason, how) {
  ctx.clearTimer('pause');
  ctx.clearTimer('discuss');
  state.pause = null;
  state.winner = winner;
  state.winReason = reason;
  state.winHow = how || '';
  state.timerEnds = null;
  state.presHand = null;
  state.chanHand = null;
  setPhase(state, 'over');
  state.log.push((winner === 'liberal' ? TT(state).liberal.team : TT(state).fascist.team) + ' win! ' + reason);
  ctx.win(state.seats.filter((pid) => partyOf(state.roles[pid]) === winner));
}
// Kill a player (execution or leaving). Returns true if the game ended.
function killPlayer(state, ctx, pid) {
  state.alive[pid] = false;
  delete state.votes[pid];
  if (state.roles[pid] === 'dictator') return true;
  return false;
}

// Return any cards in hand to the top of the draw pile (when a round is aborted).
function returnHands(state) {
  const back = [].concat(state.chanHand || [], state.presHand || []);
  if (back.length) state.deck = back.concat(state.deck);
  state.presHand = null;
  state.chanHand = null;
}

// ---------------------------------------------------------------- actions
const actions = {
  ready(state, actor, msg, ctx) {
    if (state.phase !== 'roles' || !isSeated(state, actor.id)) return;
    state.ready[actor.id] = true;
    if (aliveIds(state).every((pid) => state.ready[pid])) afterRoles(state, ctx);
  },
  // TV or host: end the night ("everyone open your eyes").
  wake(state, actor, msg, ctx) {
    if (state.phase !== 'night' || !actor.isController) return;
    endNight(state, ctx);
  },
  nominate(state, actor, { target }, ctx) {
    if (state.phase !== 'nominate' || actor.id !== state.president) return;
    if (!eligibleChancellors(state).includes(target)) ctx.fail('That player can not be ' + TT(state).chancellor + ' this round.');
    state.chancellor = target;
    state.log.push(nameOf(state, state.president) + ' nominated ' + nameOf(state, target) + ' for ' + TT(state).chancellor + '.');
    if (state.discussSecs > 0) {
      setPhase(state, 'discuss');
      state.timerEnds = Date.now() + state.discussSecs * 1000;
      const step = state.step;
      ctx.setTimer('discuss', state.discussSecs * 1000, (st, c) => { if (st.phase === 'discuss' && st.step === step) openVote(st, c); });
    } else {
      openVote(state, ctx);
    }
  },
  startVote(state, actor, msg, ctx) {
    if (state.phase !== 'discuss' || (actor.id !== state.president && !actor.isController)) return;
    openVote(state, ctx);
  },
  vote(state, actor, { ja }, ctx) {
    if (state.phase !== 'vote' || !isSeated(state, actor.id)) return;
    if (!state.alive[actor.id]) ctx.fail('You are out of the game and can not vote.');
    state.votes[actor.id] = ja === true || ja === 1 || ja === 'true' || ja === 'ja';
    if (allVoted(state)) resolveVote(state, ctx);
  },
  discard(state, actor, { index }, ctx) {
    if (state.phase !== 'legPres' || actor.id !== state.president || !state.presHand) return;
    const i = Number(index);
    if (!(i >= 0 && i < state.presHand.length)) ctx.fail('Pick a policy to discard.');
    state.discard.push(state.presHand.splice(i, 1)[0]);
    state.chanHand = state.presHand;
    state.presHand = null;
    state.vetoRefused = false;
    setPhase(state, 'legChan');
  },
  enact(state, actor, { index }, ctx) {
    if (state.phase !== 'legChan' || actor.id !== state.chancellor || !state.chanHand) return;
    const i = Number(index);
    if (!(i >= 0 && i < state.chanHand.length)) ctx.fail('Pick a policy to enact.');
    const card = state.chanHand.splice(i, 1)[0];
    state.discard.push(...state.chanHand);
    state.chanHand = null;
    const h = state.history[state.history.length - 1];
    if (h) h.policy = card;
    enactPolicy(state, ctx, card, false);
  },
  proposeVeto(state, actor, msg, ctx) {
    if (state.phase !== 'legChan' || actor.id !== state.chancellor) return;
    if (!state.vetoOn || state.fas < 5) ctx.fail('Veto is not unlocked yet.');
    if (state.vetoRefused) ctx.fail('The ' + TT(state).president + ' already refused the veto.');
    state.log.push(TT(state).chancellor + ' ' + nameOf(state, state.chancellor) + ' proposed a veto.');
    setPhase(state, 'veto');
  },
  vetoReply(state, actor, { accept }, ctx) {
    if (state.phase !== 'veto' || actor.id !== state.president) return;
    const yes = accept === true || accept === 1 || accept === 'true' || accept === 'yes';
    if (!yes) {
      state.vetoRefused = true;
      state.log.push(TT(state).president + ' ' + nameOf(state, state.president) + ' refused the veto.');
      setPhase(state, 'legChan');
      return;
    }
    state.discard.push(...state.chanHand);
    state.chanHand = null;
    const h = state.history[state.history.length - 1];
    if (h) h.veto = true;
    state.log.push('Veto! Both policies were discarded.');
    reshuffleIfNeeded(state);
    startPause(state, ctx, 'veto', {}, 'afterVeto');
  },
  investigate(state, actor, { target }, ctx) { usePower(state, actor, target, 'investigate', ctx); },
  special(state, actor, { target }, ctx) { usePower(state, actor, target, 'special', ctx); },
  execute(state, actor, { target }, ctx) { usePower(state, actor, target, 'execute', ctx); },
  powerDone(state, actor, msg, ctx) {
    if (state.phase !== 'power' || actor.id !== state.president || !state.power) return;
    const p = state.power;
    if (p.type === 'investigate' && !p.target) ctx.fail('Pick someone to investigate first.');
    if (p.type !== 'investigate' && p.type !== 'peek') return;
    nextRound(state, ctx);
  },
  // TV / host: skip a timed moment.
  advance(state, actor, msg, ctx) {
    if (!actor.isController || state.phase !== 'pause') return;
    endPause(state, ctx);
  },
  // TV / host: unstick a step when someone wandered off.
  forceSkip(state, actor, msg, ctx) {
    if (!actor.isController) return;
    const pres = nameOf(state, state.president);
    switch (state.phase) {
      case 'roles': afterRoles(state, ctx); break;
      case 'night': endNight(state, ctx); break;
      case 'nominate':
        state.log.push(pres + ' was skipped as ' + TT(state).president + '.');
        nextRound(state, ctx);
        break;
      case 'discuss': openVote(state, ctx); break;
      case 'vote':
        aliveIds(state).forEach((pid) => { if (state.votes[pid] === undefined) state.votes[pid] = false; });
        state.log.push('Missing votes were counted as ' + TT(state).nein);
        resolveVote(state, ctx);
        break;
      case 'legPres': actions.discard(state, { id: state.president }, { index: Math.floor(Math.random() * 3) }, ctx); break;
      case 'legChan': actions.enact(state, { id: state.chancellor }, { index: Math.floor(Math.random() * 2) }, ctx); break;
      case 'veto': actions.vetoReply(state, { id: state.president }, { accept: false }, ctx); break;
      case 'power': {
        const p = state.power;
        if (p.type === 'peek' || p.target) { nextRound(state, ctx); break; }
        const t = powerTargets(state);
        if (!t.length) { nextRound(state, ctx); break; }
        usePower(state, { id: state.president }, t[Math.floor(Math.random() * t.length)], p.type, ctx);
        break;
      }
      case 'pause': endPause(state, ctx); break;
      default: break;
    }
  }
};

function usePower(state, actor, target, type, ctx) {
  if (state.phase !== 'power' || !state.power || state.power.type !== type || actor.id !== state.president) return;
  if (state.power.target) return;
  if (!powerTargets(state).includes(target)) ctx.fail('Pick another player.');
  const pres = nameOf(state, state.president);
  state.power.target = target;
  if (type === 'investigate') {
    state.investigated[target] = true;
    const party = partyOf(state.roles[target]);
    state.power.result = party;
    (state.intel[state.president] = state.intel[state.president] || []).push({ target, party });
    state.log.push(pres + ' investigated ' + nameOf(state, target) + '.');
    state.step += 1;
    return;
  }
  if (type === 'special') {
    state.log.push(pres + ' chose ' + nameOf(state, target) + ' as the next ' + TT(state).president + '.');
    nextRound(state, ctx, target);
    return;
  }
  if (type === 'execute') {
    const wasLeader = killPlayer(state, ctx, target);
    state.log.push(pres + ' executed ' + nameOf(state, target) + '.');
    if (wasLeader) {
      startPause(state, ctx, 'execute', { target, leader: true, winner: 'liberal', reason: TT(state).Leader + ' (' + nameOf(state, target) + ') was executed.', how: 'executed' }, 'win');
    } else {
      startPause(state, ctx, 'execute', { target, leader: false, party: state.revealDead ? partyOf(state.roles[target]) : null }, 'next');
    }
  }
}

// ---------------------------------------------------------------- test bots
// One move per call, or null. Bots only act on what their seat could know (role, teammates,
// their own investigations, the public record), plus a dash of chance so games differ.
const chance = (p) => Math.random() < p;
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
// Who this bot knows is on the bad team: Fascists know all; the Dictator only when the rule says so.
function botSeesTeams(state, me) {
  const r = state.roles[me];
  return r === 'fascist' || (r === 'dictator' && state.knows);
}
function botIsBad(state, me, pid) { return botSeesTeams(state, me) && state.roles[pid] !== 'liberal'; }
// Suspicion from the public record and private intel: higher = more likely bad.
function botSuspicion(state, me) {
  const s = {};
  state.seats.forEach((pid) => { s[pid] = 0; });
  state.history.forEach((h) => {
    if (h.chaos || !h.passed || !h.policy || h.veto) return;
    const d = h.policy === 'fascist' ? 1 : -0.6;
    s[h.president] += d;
    s[h.chancellor] += d * 1.3;
  });
  (state.intel[me] || []).forEach((x) => { s[x.target] += x.party === 'fascist' ? 20 : -20; });
  s[me] = -100;
  return s;
}
// Lowest (trust) or highest (suspect) suspicion among ids, ties broken at random.
function botRank(state, me, ids, most, sure) {
  if (!ids.length) return null;
  const s = botSuspicion(state, me);
  const shuffled = shuffle(ids.slice());
  shuffled.sort((a, b) => (most ? s[b] - s[a] : s[a] - s[b]));
  return sure || chance(0.8) ? shuffled[0] : anyOf(shuffled);
}
// A bad bot's pick: a teammate (the Leader first when that wins), else anyone.
function botPickBad(state, me, ids, preferLeader) {
  const mates = ids.filter((pid) => botIsBad(state, me, pid));
  const leader = mates.find((pid) => state.roles[pid] === 'dictator');
  if (preferLeader && leader) return leader;
  if (mates.length && chance(0.6)) return anyOf(mates);
  return anyOf(ids);
}
function bot(state, me, ctx) {
  if (!isSeated(state, me) || !state.alive[me] || state.phase === 'over' || state.phase === 'pause') return null;
  const role = state.roles[me];
  const party = partyOf(role);
  const bad = party === 'fascist';
  const sees = botSeesTeams(state, me);
  switch (state.phase) {
    case 'roles':
      return state.ready[me] ? null : { type: 'ready' };
    case 'night':
      // The host bot wakes everyone after a short look (the night timer also ends it).
      return ctx && ctx.actor && ctx.actor.isController && (!state.nightSecs || Date.now() - state.nightAt > 4000) ? { type: 'wake' } : null;
    case 'nominate': {
      if (me !== state.president) return null;
      const ids = eligibleChancellors(state);
      let target;
      if (bad && sees) target = botPickBad(state, me, ids, state.fas >= state.zone);
      else if (bad) target = anyOf(ids); // a Dictator who knows nobody acts like a Liberal
      else target = botRank(state, me, ids, false, state.fas >= state.zone);
      return { type: 'nominate', target };
    }
    case 'discuss':
      return me === state.president ? { type: 'startVote' } : null;
    case 'vote': {
      if (state.votes[me] !== undefined) return null;
      const P = state.president, C = state.chancellor;
      if (me === P || me === C) return { type: 'vote', ja: true };
      if (sees) {
        // Leader as Chancellor in the danger zone wins the game: always Ja.
        if (state.fas >= state.zone && state.roles[C] === 'dictator') return { type: 'vote', ja: true };
        const friendly = botIsBad(state, me, P) || botIsBad(state, me, C);
        return { type: 'vote', ja: friendly ? chance(0.9) : chance(state.tracker >= 2 ? 0.6 : 0.4) };
      }
      const s = botSuspicion(state, me);
      if (s[P] >= 10 || s[C] >= 10) return { type: 'vote', ja: false };
      let p = 0.75 - 0.15 * Math.max(0, s[P]) - 0.2 * Math.max(0, s[C]);
      // Careful once the Leader can win by election: only trust a proven Chancellor.
      const zone = !bad && state.fas >= state.zone;
      if (zone) p = s[C] < 0 ? Math.min(p, 0.6) : 0.07;
      if (state.tracker >= 2 && !(zone && s[C] >= 0)) p += 0.2;
      if (role === 'dictator') p = Math.max(p, 0.6);
      return { type: 'vote', ja: chance(Math.max(0.1, Math.min(0.95, p))) };
    }
    case 'legPres': {
      if (me !== state.president || !state.presHand) return null;
      const hand = state.presHand;
      // Liberals bin a Fascist card; Fascists bin a Liberal one (a hidden Dictator sometimes plays nice).
      const bin = bad && !(role === 'dictator' && state.fas < state.zone && chance(0.4)) ? 'liberal' : 'fascist';
      let i = hand.indexOf(bin);
      if (i < 0) i = Math.floor(Math.random() * hand.length);
      return { type: 'discard', index: i };
    }
    case 'legChan': {
      if (me !== state.chancellor || !state.chanHand) return null;
      const hand = state.chanHand;
      const canVeto = state.vetoOn && state.fas >= 5 && !state.vetoRefused;
      if (canVeto && hand.every((c) => c !== party) && chance(bad ? 0.5 : 0.85)) return { type: 'proposeVeto' };
      let i = hand.indexOf(party);
      if (bad && role === 'dictator' && state.fas < state.zone && chance(0.3)) i = hand.indexOf('liberal');
      if (i < 0) i = 0;
      return { type: 'enact', index: i };
    }
    case 'veto': {
      if (me !== state.president || !state.chanHand) return null;
      return { type: 'vetoReply', accept: state.chanHand.every((c) => c !== party) };
    }
    case 'power': {
      if (me !== state.president || !state.power) return null;
      const pw = state.power;
      if (pw.type === 'peek') return { type: 'powerDone' };
      if (pw.type === 'investigate' && pw.target) return { type: 'powerDone' };
      const ids = powerTargets(state);
      if (!ids.length) return null;
      if (pw.type === 'investigate') return { type: 'investigate', target: sees ? anyOf(ids) : botRank(state, me, ids, true) };
      if (pw.type === 'special') return { type: 'special', target: sees ? botPickBad(state, me, ids, false) : botRank(state, me, ids, false) };
      if (pw.type === 'execute') {
        if (sees) {
          const good = ids.filter((pid) => !botIsBad(state, me, pid));
          return { type: 'execute', target: anyOf(good.length ? good : ids) };
        }
        return { type: 'execute', target: botRank(state, me, ids, true) };
      }
      return null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- joins and leaves
function playerJoined(state, p) {
  // Joined mid-game: they watch. Keep the name for display.
  state.names[p.id] = p.name;
  state.colors[p.id] = p.color;
}

// Leaving mid-game counts as being executed.
function playerLeft(state, pid, ctx) {
  if (!isSeated(state, pid) || state.phase === 'over' || !state.alive[pid]) return;
  const leader = killPlayer(state, ctx, pid);
  state.log.push(nameOf(state, pid) + ' left the game and is out.');
  if (leader) {
    finish(state, ctx, 'liberal', TT(state).Leader + ' (' + nameOf(state, pid) + ') left the game.', 'left');
    return;
  }
  const ph = state.phase;
  if (ph === 'roles') { if (aliveIds(state).every((x) => state.ready[x])) afterRoles(state, ctx); return; }
  if (ph === 'night') return;
  if (ph === 'pause') {
    // A paused moment can name the leaver; the round logic below will catch up after the pause.
    return;
  }
  const isPres = pid === state.president;
  const isChan = pid === state.chancellor;
  if (isPres) {
    returnHands(state);
    ctx.clearTimer('discuss');
    nextRound(state, ctx);
    return;
  }
  if (isChan) {
    if (ph === 'discuss' || ph === 'vote') {
      ctx.clearTimer('discuss');
      clearRound(state);
      setPhase(state, 'nominate');
      return;
    }
    if (ph === 'legPres' || ph === 'legChan' || ph === 'veto') {
      // The Chancellor is gone before (or during) their turn with the laws:
      // the round is void instead of waiting on a dead player.
      returnHands(state);
      nextRound(state, ctx);
      return;
    }
  }
  if (ph === 'vote' && allVoted(state)) resolveVote(state, ctx);
  if (ph === 'power' && state.power && !state.power.target && state.power.type !== 'peek' && !powerTargets(state).length) nextRound(state, ctx);
}

// ---------------------------------------------------------------- views
// Game-over stats, computed only from what the game already keeps: the
// policy tracks, the government history (president, chancellor, passed,
// veto, chaos) and how the game was won.
function gameOverStats(state) {
  const name = (pid) => state.names[pid] || 'Someone';
  const t = TT(state);
  const govs = state.history.filter((h) => !h.chaos);
  const elected = govs.filter((h) => h.passed).length;
  const failed = govs.filter((h) => !h.passed).length;
  const chaos = state.history.filter((h) => h.chaos).length;
  const vetoes = govs.filter((h) => h.veto).length;
  const presCount = {};
  govs.forEach((h) => { if (h.president) presCount[h.president] = (presCount[h.president] || 0) + 1; });
  const mostPres = maxBy(Object.keys(presCount), (pid) => presCount[pid]);
  const stats = [];
  stats.push({ label: 'Policies passed', value: state.lib + ' ' + t.liberal.policies + ' · ' + state.fas + ' ' + t.fascist.policies });
  if (elected) stats.push({ label: 'Governments elected', value: String(elected) });
  if (failed) stats.push({ label: 'Failed elections', value: String(failed) });
  if (chaos) stats.push({ label: 'Chaos policies', value: String(chaos) });
  if (vetoes) stats.push({ label: 'Vetoes', value: String(vetoes) });
  if (mostPres && presCount[mostPres] > 1) stats.push({ label: 'Most presidencies', value: name(mostPres) + ' · ' + presCount[mostPres] });
  const dictator = state.seats.find((pid) => state.roles[pid] === 'dictator');
  let bestMoment = null;
  if (state.winHow === 'elected') bestMoment = name(dictator) + ' was elected Chancellor — and was the ' + t.Leader + ' all along.';
  else if (state.winHow === 'executed') bestMoment = 'The room executed the ' + t.Leader + ' (' + name(dictator) + ').';
  else if (mostPres && presCount[mostPres] > 1) bestMoment = name(mostPres) + ' ran the table as President ' + presCount[mostPres] + ' times.';
  else if (elected) bestMoment = elected + ' government' + (elected === 1 ? '' : 's') + ' formed, ' + failed + ' rejected.';
  return { stats, bestMoment };
}

function view(state, viewer, ctx) {
  const over = state.phase === 'over';
  const seated = isSeated(state, viewer.id);
  const myRole = seated ? state.roles[viewer.id] : null;
  const conn = {};
  ctx.players.forEach((p) => { conn[p.id] = p.connected; });
  const inRoom = new Set(ctx.players.map((p) => p.id));
  const eligible = state.phase === 'nominate' ? eligibleChancellors(state) : [];
  const voteShown = state.phase === 'pause' && state.pause && state.pause.kind === 'vote';
  const revealVotes = voteShown && state.showVotes;
  // An investigation is the investigating President's secret: only they see the marker.
  const myInvestigated = new Set((state.intel[viewer.id] || []).map((x) => x.target));

  const seats = state.seats.map((pid, i) => {
    const s = {
      id: pid, seat: i + 1, name: state.names[pid], color: state.colors[pid],
      connected: inRoom.has(pid) ? !!conn[pid] : false, left: !inRoom.has(pid),
      alive: !!state.alive[pid],
      president: pid === state.president && !over,
      chancellor: pid === state.chancellor && !over,
      termLimited: !over && termLimited(state, pid),
      investigated: myInvestigated.has(pid),
      ready: state.phase === 'roles' ? !!state.ready[pid] : undefined,
      voted: state.phase === 'vote' ? state.votes[pid] !== undefined : undefined,
      vote: revealVotes ? (state.votes[pid] === undefined ? null : state.votes[pid]) : undefined,
      role: over ? state.roles[pid] : undefined,
      party: over ? partyOf(state.roles[pid]) : (!state.alive[pid] && state.revealDead ? partyOf(state.roles[pid]) : undefined)
    };
    return s;
  });

  const pause = state.pause ? Object.assign({}, state.pause) : null;
  if (pause) { delete pause.then; delete pause.reason; }
  const lastVote = state.lastVote ? {
    president: state.lastVote.president, chancellor: state.lastVote.chancellor,
    ja: state.lastVote.ja, nein: state.lastVote.nein, passed: state.lastVote.passed,
    votes: state.showVotes ? state.lastVote.votes : null
  } : null;

  const v = {
    theme: TT(state),
    phase: state.phase,
    step: state.step,
    n: state.n,
    seats,
    lib: state.lib, fas: state.fas, libGoal: LIB_GOAL, fasGoal: FAS_GOAL,
    track: state.track,
    zone: state.zone,
    vetoOn: state.vetoOn,
    vetoUnlocked: state.vetoOn && state.fas >= 5,
    vetoRefused: state.vetoRefused,
    tracker: state.tracker,
    drawCount: state.deck.length,
    discardCount: state.discard.length,
    totalCards: state.totalCards,
    inHand: (state.presHand ? state.presHand.length : 0) + (state.chanHand ? state.chanHand.length : 0),
    president: state.president,
    chancellor: state.chancellor,
    lastPres: state.lastPres, lastChan: state.lastChan,
    eligible,
    votedCount: state.phase === 'vote' ? Object.keys(state.votes).length : 0,
    voterCount: aliveIds(state).length,
    readyCount: Object.keys(state.ready).filter((pid) => state.alive[pid]).length,
    lastVote,
    pause,
    lastPause: state.lastPause || null,
    power: state.power ? { type: state.power.type, target: state.power.target } : null,
    powerTargets: powerTargets(state),
    showVotes: state.showVotes,
    knowsRule: state.knows,
    nightOn: state.nightOn, nightSecs: state.nightSecs,
    // At game over the whole government history is replayed on the
    // game-over screen; during play only the last few are shown.
    history: state.phase === 'over' ? state.history : state.history.slice(-8),
    log: state.log.slice(-6),
    winner: state.winner, winReason: state.winReason, winHow: state.winHow,
    timerEnds: state.timerEnds,
    now: Date.now(),
    me: null
  };

  if (seated) {
    const me = {
      id: viewer.id,
      role: myRole,
      party: partyOf(myRole),
      alive: !!state.alive[viewer.id],
      ready: !!state.ready[viewer.id],
      isPres: viewer.id === state.president,
      isChan: viewer.id === state.chancellor,
      vote: state.phase === 'vote' && state.votes[viewer.id] !== undefined ? state.votes[viewer.id] : null,
      knows: [],
      hand: null,
      canVeto: false,
      peek: null,
      result: null,
      intel: (state.intel[viewer.id] || []).map((x) => ({ target: x.target, party: x.party }))
    };
    // Who this player knows: Fascists see their team and the Dictator; the Dictator sees the
    // Fascists only when the rule allows it; Liberals see nobody.
    // With the night phase on, nobody learns their team until the night starts.
    me.opensEyes = myRole === 'fascist' || (myRole === 'dictator' && state.knows);
    if (me.opensEyes && !(state.nightOn && state.phase === 'roles')) {
      me.knows = state.seats.filter((pid) => pid !== viewer.id && state.roles[pid] !== 'liberal')
        .map((pid) => ({ id: pid, role: state.roles[pid] }));
    }
    if (state.phase === 'legPres' && me.isPres && state.presHand) me.hand = state.presHand.slice();
    if (state.phase === 'legChan' && me.isChan && state.chanHand) {
      me.hand = state.chanHand.slice();
      me.canVeto = state.vetoOn && state.fas >= 5 && !state.vetoRefused;
    }
    if (state.phase === 'veto' && (me.isPres || me.isChan) && state.chanHand) me.hand = state.chanHand.slice();
    if (state.phase === 'power' && me.isPres && state.power) {
      if (state.power.type === 'peek') me.peek = state.peek ? state.peek.slice() : null;
      if (state.power.type === 'investigate' && state.power.target) me.result = { target: state.power.target, party: state.power.result };
    }
    v.me = me;
  }
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, bot, playerJoined, playerLeft, THEME };
