// Codenames: two teams, a grid of words, spymasters give one-word clues.
const { shuffle, parseWords, selList, maxBy } = require('./_util');
const WORDS = require('./data/codenames-words');

const meta = {
  id: 'codenames',
  name: 'Codenames',
  emoji: '🕵️',
  tagline: 'One-word clues. Secret agents. Do not touch the assassin.',
  desc: 'Two teams race to find their agents on a grid of words. Spymasters give one-word clues, teammates guess.',
  min: 4,
  max: 16,
  color: '#e8443a',
  howTo: [
    'Split into Red and Blue. Each team has one Spymaster.',
    'Spymasters see which words belong to which team.',
    'Say or type a one-word clue, then tap a number. Your team taps the words.',
    'Find all your agents first. Hit the assassin and you lose.'
  ]
};

// Clues: the spymaster can always type the word OR say it out loud and tap "I said it out loud". No setting.
const settings = [
  { key: 'pack', label: 'Word pack', short: 'Words', tv: true, type: 'multi', default: ['classic'], options: [
    { value: 'classic', label: 'Classic' }, { value: 'easy', label: 'Easy (family)' },
    { value: 'pop', label: 'Pop culture' }, { value: 'custom', label: 'Only my words' }
  ], help: 'Tick any combination. Your words are weighted so they actually show up.' },
  { key: 'customWords', label: 'Your words', short: 'My words', type: 'words', default: '', maxLength: 4000,
    help: 'Comma or new line between words. Mixed into the pack, or used alone with "Only my words".' },
  { key: 'size', label: 'Board', type: 'select', default: 25, options: [
    { value: 25, label: '5 x 5 (standard)' }, { value: 16, label: '4 x 4 (quick)' }
  ] },
  { key: 'assassins', label: 'Assassins', type: 'select', default: 1, options: [
    { value: 1, label: '1 (standard)' }, { value: 2, label: '2' }, { value: 3, label: '3' }
  ] },
  { key: 'guessLimit', label: 'Guesses per clue', short: 'Guesses', type: 'select', default: 'plus1', options: [
    { value: 'plus1', label: 'Number + 1 (standard)' }, { value: 'exact', label: 'Exactly the number' }, { value: 'unlimited', label: 'Unlimited' }
  ] },
  // On by default so one phone that stops answering can't hold the game forever (the host can still pick Off).
  { key: 'timer', label: 'Turn timer', short: 'Timer', type: 'select', default: 0, options: [
    { value: 0, label: 'Off' }, { value: 60, label: '1 minute' }, { value: 90, label: '90 seconds' },
    { value: 120, label: '2 minutes' }, { value: 180, label: '3 minutes' }
  ], help: 'Time for each clue and for each round of guessing. When it runs out, the turn passes.' },
  { key: 'look', label: 'Look', short: 'Look', type: 'select', live: true, default: 'dossier', tv: true, options: [
    { value: 'dossier', label: 'Spy Dossier' }, { value: 'neon', label: 'Neon Safehouse' }, { value: 'blueprint', label: 'Blueprint' }
  ], help: 'Same game, a different look on the TV and phones. Red and blue always stay easy to tell apart.' }
];

const TEAMS = ['red', 'blue'];
const other = (t) => (t === 'red' ? 'blue' : 'red');
const TEAM_NAME = { red: 'Red', blue: 'Blue' };

const PACKS = ['classic', 'easy', 'pop', 'custom'];
function buildBoard(s) {
  const custom = parseWords(s.customWords, { maxLen: 18 });
  // Tick any combination. Your words are weighted 3x so they actually show
  // up instead of being drowned out by a big pack.
  const sel = selList(s.pack, PACKS, ['classic']);
  const customOnly = sel.length === 1 && sel[0] === 'custom';
  const size = Number(s.size) === 16 ? 16 : 25;
  let weighted = [];
  if (!customOnly) {
    if (sel.includes('classic')) weighted = weighted.concat(WORDS.classic);
    if (sel.includes('easy')) weighted = weighted.concat(WORDS.easy);
    if (sel.includes('pop')) weighted = weighted.concat(WORDS.pop);
  }
  if (custom.length) weighted = weighted.concat(custom, custom, custom);
  // Sample unique words in weighted order, so custom words come up often.
  const seen = new Set();
  let pool = [];
  for (const w of shuffle(weighted)) {
    if (seen.has(w)) continue;
    seen.add(w); pool.push(w);
    if (pool.length >= size) break;
  }
  if (pool.length < size) {
    // Not enough words: top up from Classic so the game can still start.
    pool = [...new Set(pool.concat(shuffle(WORDS.classic)))].slice(0, size);
  }
  const startTeam = Math.random() < 0.5 ? 'red' : 'blue';
  const first = size === 25 ? 9 : 6;
  const second = first - 1;
  const assassins = Math.min(3, Math.max(0, Number(s.assassins) || 0));
  const neutral = size - first - second - assassins;
  const colors = shuffle([
    ...Array(first).fill(startTeam), ...Array(second).fill(other(startTeam)),
    ...Array(neutral).fill('neutral'), ...Array(assassins).fill('assassin')
  ]);
  const words = shuffle(pool).slice(0, size);
  return { startTeam, board: words.map((word, i) => ({ word, color: colors[i], revealed: false, by: null })) };
}

function setup(ctx, prev) {
  const { startTeam, board } = buildBoard(ctx.settings);
  const state = {
    phase: 'teams',           // teams -> clue -> guess -> ... -> over
    board, startTeam, turn: startTeam,
    size: board.length,
    seats: {},                // pid -> { team, role: 'spymaster' | 'operative' }
    names: {}, colors: {},
    clue: null, guessesLeft: null, guessesMade: 0,
    marks: {},                // pid -> card index they are pointing at
    history: [],              // { team, word, number, guesses: [{ word, color }] }
    winner: null, winReason: '',
    timerEnds: null, log: [],
    sawKey: {},               // pid -> true: a guesser who was a Spymaster on this board (saw the key)
    notice: null,             // TV callout, e.g. a new Spymaster took over (cleared at the next clue or turn)
    teamsSince: Date.now()    // test bots wait a moment before the host bot starts
  };
  ctx.players.forEach((p) => { state.names[p.id] = p.name; state.colors[p.id] = p.color; });
  // Rematch: keep the finished game's teams and skip team-picking, straight
  // into the first clue. Falls back to fresh teams when the old ones no
  // longer work (a team lost too many players).
  if (keepSeats(state, prev, ctx.players.map((p) => p.id))) {
    state.phase = 'clue';
    state.turn = state.startTeam;
    state.log.push(TEAM_NAME[state.startTeam] + ' goes first.');
    startTimer(state, ctx);
  } else {
    randomizeTeams(state, ctx.players.map((p) => p.id));
  }
  return state;
}

// Copy the previous game's seats for players still in the room. Returns
// false when either team would be unplayable (under 2, or no spymaster
// after promoting the first member). Newcomers join the smaller team.
function keepSeats(state, prev, ids) {
  if (!prev || !prev.seats) return false;
  const seats = {};
  ids.forEach((pid) => {
    const s = prev.seats[pid];
    if (!s || !TEAMS.includes(s.team)) return;
    seats[pid] = { team: s.team, role: 'operative' };
  });
  ids.forEach((pid) => {
    if (seats[pid]) return;
    const red = members({ seats }, 'red').length, blue = members({ seats }, 'blue').length;
    seats[pid] = { team: red <= blue ? 'red' : 'blue', role: 'operative' };
  });
  // Same teams, new Spymasters: the job passes to the next teammate in seat order,
  // so everyone gets a turn giving clues over a few games.
  for (const t of TEAMS) {
    const mem = ids.filter((pid) => seats[pid] && seats[pid].team === t);
    if (mem.length < 2) return false;
    // Walk the old seat order (it still has the old Spymaster if they left), then newcomers.
    const line = Object.keys(prev.seats).filter((pid) => prev.seats[pid].team === t);
    mem.forEach((pid) => { if (!line.includes(pid)) line.push(pid); });
    const old = line.findIndex((pid) => prev.seats[pid] && prev.seats[pid].team === t && prev.seats[pid].role === 'spymaster');
    let next = null;
    for (let i = 1; i <= line.length && !next; i++) { const pid = line[(old + i + line.length) % line.length]; if (mem.includes(pid)) next = pid; }
    seats[next || mem[0]].role = 'spymaster';
  }
  state.seats = seats;
  return true;
}

function randomizeTeams(state, ids) {
  const order = shuffle(ids);
  state.seats = {};
  order.forEach((pid, i) => { state.seats[pid] = { team: TEAMS[i % 2], role: 'operative' }; });
  TEAMS.forEach((t) => {
    const first = order.find((pid) => state.seats[pid].team === t);
    if (first) state.seats[first].role = 'spymaster';
  });
}

function members(state, team, role) {
  return Object.keys(state.seats).filter((pid) => state.seats[pid].team === team && (!role || state.seats[pid].role === role));
}
function remaining(state, team) {
  return state.board.filter((c) => c.color === team && !c.revealed).length;
}
function teamReady(state, team) {
  return members(state, team, 'spymaster').length === 1 && members(state, team, 'operative').length >= 1;
}

function startTimer(state, ctx) {
  const secs = Number(ctx.settings.timer) || 0;
  ctx.clearTimer('turn');
  if (!secs || state.phase === 'over' || state.phase === 'teams') { state.timerEnds = null; return; }
  state.timerEnds = Date.now() + secs * 1000;
  ctx.setTimer('turn', secs * 1000, (st) => {
    if (st.phase === 'clue' || st.phase === 'guess') {
      st.log.push(TEAM_NAME[st.turn] + ' ran out of time.');
      endTurn(st, ctx);
    }
  });
}

function endTurn(state, ctx) {
  state.turn = other(state.turn);
  state.phase = 'clue';
  state.clue = null;
  state.guessesLeft = null;
  state.guessesMade = 0;
  state.marks = {};
  state.notice = null;
  startTimer(state, ctx);
}

function finish(state, ctx, winner, reason) {
  state.phase = 'over';
  state.winner = winner;
  state.winReason = reason;
  state.marks = {};
  state.timerEnds = null;
  ctx.clearTimer('turn');
  ctx.win(members(state, winner));
}

const actions = {
  // ---- team setup (before the board is shown) ----
  setTeam(state, actor, { team }, ctx) {
    if (state.phase !== 'teams' || !TEAMS.includes(team) || actor.isScreen) return;
    const seat = state.seats[actor.id] || { role: 'operative' };
    seat.team = team;
    // Moving to a team that already has a spymaster makes you an operative.
    if (seat.role === 'spymaster' && members(state, team, 'spymaster').some((pid) => pid !== actor.id)) seat.role = 'operative';
    state.seats[actor.id] = seat;
  },
  setRole(state, actor, { role }, ctx) {
    if (state.phase !== 'teams' || actor.isScreen || !state.seats[actor.id]) return;
    if (role !== 'spymaster' && role !== 'operative') return;
    const seat = state.seats[actor.id];
    if (role === 'spymaster') {
      // Swap: the current spymaster becomes an operative.
      members(state, seat.team, 'spymaster').forEach((pid) => { state.seats[pid].role = 'operative'; });
    }
    seat.role = role;
  },
  shuffleTeams(state, actor, msg, ctx) {
    if (state.phase !== 'teams' || !actor.isController) return;
    randomizeTeams(state, Object.keys(state.seats));
  },
  begin(state, actor, msg, ctx) {
    if (state.phase !== 'teams' || !actor.isController) return;
    const problems = TEAMS.filter((t) => !teamReady(state, t));
    if (problems.length) ctx.fail('Each team needs one Spymaster and at least one guesser.');
    state.phase = 'clue';
    state.turn = state.startTeam;
    state.log.push(TEAM_NAME[state.startTeam] + ' goes first.');
    startTimer(state, ctx);
  },

  // ---- spymaster ----
  // Two ways, any mode: { word, number } typed on the phone, or { spoken: true, number } after saying it out loud.
  // No word at all also counts as spoken.
  clue(state, actor, { word, number, spoken }, ctx) {
    const seat = state.seats[actor.id];
    if (state.phase !== 'clue' || !seat || seat.team !== state.turn || seat.role !== 'spymaster') return;
    const said = spoken === true || spoken === 1 || spoken === '1' || spoken === 'true';
    const w = said ? '' : String(word || '').trim().toUpperCase().replace(/\s+/g, ' ');
    if (w) {
      if (!/^[A-Z][A-Z'-]*$/.test(w)) ctx.fail('One word only. Letters, hyphens and apostrophes.');
      if (w.length > 20) ctx.fail('That clue is too long.');
      if (state.board.some((c) => !c.revealed && (c.word === w || c.word.split(' ').includes(w)))) ctx.fail('Your clue can not be a word on the board.');
    }
    // Official rules: 0 ("none of ours relate") and unlimited both give unlimited guesses (at least one).
    const inf = number === 'inf' || number === '∞';
    const zero = number === 0 || number === '0';
    const unlimited = inf || zero;
    const n = unlimited ? 0 : Math.max(1, Math.min(9, parseInt(number, 10) || 1));
    const limit = ctx.settings.guessLimit;
    state.clue = { word: w || null, spoken: !w, number: inf ? '∞' : n, team: state.turn, by: actor.id };
    state.guessesLeft = unlimited || limit === 'unlimited' ? null : (limit === 'exact' ? n : n + 1);
    state.guessesMade = 0;
    state.phase = 'guess';
    state.notice = null;
    state.history.push({ team: state.turn, word: w || null, number: state.clue.number, guesses: [] });
    startTimer(state, ctx);
  },

  // Mis-tapped the number? The spymaster can take the clue back until the first card is revealed.
  undoClue(state, actor, msg, ctx) {
    const seat = state.seats[actor.id];
    if (state.phase !== 'guess' || !seat || seat.role !== 'spymaster' || seat.team !== state.turn) return;
    if (state.guessesMade > 0) ctx.fail('A card is already revealed. The clue stands.');
    state.history.pop();
    state.clue = null;
    state.guessesLeft = null;
    state.marks = {};
    state.phase = 'clue';
  },

  // ---- operatives ----
  mark(state, actor, { index }, ctx) {
    const seat = state.seats[actor.id];
    if (state.phase !== 'guess' || !seat || seat.team !== state.turn || !canGuess(state, actor.id)) return;
    const card = state.board[index];
    if (!card || card.revealed) return;
    if (state.marks[actor.id] === index) delete state.marks[actor.id];
    else state.marks[actor.id] = index;
  },
  reveal(state, actor, { index }, ctx) {
    if (state.phase !== 'guess' || !canGuess(state, actor.id)) return;
    const card = state.board[index];
    if (!card || card.revealed) return;
    const team = state.turn;
    card.revealed = true;
    card.by = actor.id;
    Object.keys(state.marks).forEach((pid) => { if (state.marks[pid] === index) delete state.marks[pid]; });
    state.guessesMade += 1;
    const entry = state.history[state.history.length - 1];
    if (entry) entry.guesses.push({ word: card.word, color: card.color });

    if (card.color === 'assassin') {
      finish(state, ctx, other(team), TEAM_NAME[team] + ' found the assassin. ' + TEAM_NAME[other(team)] + ' wins!');
      return;
    }
    if (remaining(state, 'red') === 0) { finish(state, ctx, 'red', 'Red found all their agents!'); return; }
    if (remaining(state, 'blue') === 0) { finish(state, ctx, 'blue', 'Blue found all their agents!'); return; }
    if (card.color !== team) { endTurn(state, ctx); return; }
    if (state.guessesLeft !== null) {
      state.guessesLeft -= 1;
      if (state.guessesLeft <= 0) endTurn(state, ctx);
    }
  },
  pass(state, actor, msg, ctx) {
    if (state.phase !== 'guess' || !canGuess(state, actor.id)) return;
    if (state.guessesMade < 1) ctx.fail('Make at least one guess before ending your turn.');
    endTurn(state, ctx);
  },
  // Host or TV can skip a stuck turn (someone went to get snacks).
  skipTurn(state, actor, msg, ctx) {
    if (!actor.isController || (state.phase !== 'clue' && state.phase !== 'guess')) return;
    state.log.push(TEAM_NAME[state.turn] + ' turn was skipped.');
    endTurn(state, ctx);
  },
  // Host: a team's Spymaster phone is away, so hand the role to a teammate who is here.
  makeSpy(state, actor, { pid }, ctx) {
    if (!actor.isController || (state.phase !== 'clue' && state.phase !== 'guess')) return;
    const seat = state.seats[pid];
    if (!seat || seat.role !== 'operative' || !isOnline(ctx, pid)) return;
    if (members(state, seat.team, 'spymaster').some((id) => isOnline(ctx, id))) ctx.fail('That team\'s Spymaster is still here.');
    promote(state, seat.team, pid, ctx);
  }
};

const isOnline = (ctx, id) => { const p = ctx.players.find((x) => x.id === id); return !!p && p.connected !== false; };

// Swap roles on a team: pid becomes the Spymaster, the old one (away) becomes a guesser who saw
// the key. Says so on the TV. A clue turn starts over with a fresh clock for the new Spymaster.
function promote(state, team, pid, ctx) {
  const old = members(state, team, 'spymaster');
  old.forEach((id) => { state.seats[id].role = 'operative'; state.sawKey[id] = true; delete state.marks[id]; });
  state.seats[pid].role = 'spymaster';
  delete state.marks[pid];
  const was = old.length ? (state.names[old[0]] || 'The Spymaster') + '\'s phone is away. ' : '';
  const msg = was + (state.names[pid] || 'Someone') + ' is the new ' + TEAM_NAME[team] + ' Spymaster.';
  state.log.push(msg);
  state.notice = { team, text: msg };
  if (state.phase === 'clue' && state.turn === team) startTimer(state, ctx);
  evenUp(state, team, ctx);
}

// Guessers who never saw the key on this board.
function cleanOps(state, team) {
  return members(state, team, 'operative').filter((pid) => !state.sawKey[pid]);
}

// Operatives of the team whose turn it is. Never the Spymaster: they see the key (a team that
// loses its last guesser gets one moved over, see evenUp). A former Spymaster only guesses when
// the team has no other guesser left.
function canGuess(state, pid) {
  const seat = state.seats[pid];
  if (!seat || seat.team !== state.turn || seat.role !== 'operative') return false;
  return !(state.sawKey && state.sawKey[pid]) || !cleanOps(state, seat.team).length;
}

function playerJoined(state, p, ctx) {
  state.names[p.id] = p.name;
  state.colors[p.id] = p.color;
  const red = members(state, 'red').length, blue = members(state, 'blue').length;
  state.seats[p.id] = { team: red <= blue ? 'red' : 'blue', role: 'operative' };
}

function playerLeft(state, pid, ctx) {
  const seat = state.seats[pid];
  delete state.seats[pid];
  delete state.marks[pid];
  if (!seat || state.phase === 'teams' || state.phase === 'over') return;
  const team = seat.team;
  if (members(state, team).length === 0) {
    finish(state, ctx, other(team), 'Everyone on ' + TEAM_NAME[team] + ' left. ' + TEAM_NAME[other(team)] + ' wins!');
    return;
  }
  if (seat.role === 'spymaster') {
    // A former Spymaster (already saw the key) first, then someone whose phone is here.
    const ops = members(state, team, 'operative');
    const next = ops.find((id) => state.sawKey[id]) || ops.find((id) => isOnline(ctx, id)) || ops[0];
    state.seats[next].role = 'spymaster';
    state.log.push((state.names[next] || 'Someone') + ' is the new ' + TEAM_NAME[team] + ' Spymaster.');
  }
  evenUp(state, team, ctx);
}

// A team down to just its Spymaster can't play fairly (the Spymaster sees the key). Move one guesser
// over from the other team, which always has two or more when 4+ players are left. Guessers never saw
// the key, so nothing secret moves with them. Prefer someone whose phone is connected.
function evenUp(state, team, ctx) {
  if (cleanOps(state, team).length) return;
  const from = other(team);
  const ops = cleanOps(state, from);
  if (ops.length < 2) return;
  const online = ops.filter((pid) => { const p = ctx.players.find((x) => x.id === pid); return p && p.connected !== false; });
  const pid = (online.length ? online : ops)[(online.length ? online : ops).length - 1];
  state.seats[pid] = { team, role: 'operative' };
  delete state.marks[pid];
  state.log.push((state.names[pid] || 'Someone') + ' moved to ' + TEAM_NAME[team] + ' to even the teams.');
}

// Dead phone (server calls this once a player has been away ~40 s).
// Spymaster away: a teammate who is here takes over as Spymaster and the game goes on (any turn).
// Only when the team still has a fair guesser after the swap (or one can move over), else it falls
// back to the skip below. Otherwise only acts when the game is waiting on them right now. Same as
// the host's Skip: the team's turn passes. Never when the other team can't play either (both
// Spymasters away), so the turn doesn't bounce back and forth.
function autoSkip(state, pid, ctx) {
  if (state.phase !== 'clue' && state.phase !== 'guess') return false;
  const seat = state.seats[pid];
  if (!seat) return false;
  const online = (id) => isOnline(ctx, id);
  if (seat.role === 'spymaster') {
    const ops = members(state, seat.team, 'operative').filter(online);
    // A former Spymaster who is back costs no fair guesser; a fresh one needs a guesser left after.
    const next = ops.find((id) => state.sawKey[id]) ||
      (cleanOps(state, seat.team).length >= 2 || cleanOps(state, other(seat.team)).length >= 2 ? ops.find((id) => !state.sawKey[id]) : null);
    if (next) { promote(state, seat.team, next, ctx); return true; }
  }
  if (seat.team !== state.turn) return false;
  const nextSpyOnline = members(state, other(state.turn), 'spymaster').some(online);
  if (state.phase === 'clue') {
    if (seat.role !== 'spymaster' || !nextSpyOnline) return false;
    state.log.push(TEAM_NAME[state.turn] + ' Spymaster is away. Turn skipped.');
    endTurn(state, ctx);
    return true;
  }
  // Guess phase: only when every guesser on the team is away.
  const guessers = members(state, state.turn, 'operative');
  if (seat.role !== 'operative' || guessers.some(online) || !nextSpyOnline) return false;
  state.log.push(TEAM_NAME[state.turn] + ' guessers are away. Turn skipped.');
  endTurn(state, ctx);
  return true;
}

// ---------------------------------------------------------------- test bots
// One move per call (Test page). Bots read the whole state: they fill teams, give clues (typed or spoken),
// point then reveal (a bit better than random, rarely the assassin) and end turns.
const BOT_CLUES = ['ANIMAL', 'METAL', 'OCEAN', 'MUSIC', 'TRAVEL', 'NATURE', 'SPORT', 'HISTORY', 'FOOD', 'MAGIC',
  'CITY', 'WEATHER', 'MOVIE', 'SCIENCE', 'POWER', 'KITCHEN', 'ROYAL', 'TOOLS', 'FAMILY', 'GARDEN', 'MONEY', 'PARTY'];
const anyOf = (a) => a[Math.floor(Math.random() * a.length)];

function bot(state, pid, ctx) {
  const seat = state.seats[pid];
  if (state.phase === 'teams') {
    if (!seat) return { type: 'setTeam', team: members(state, 'red').length <= members(state, 'blue').length ? 'red' : 'blue' };
    if (!members(state, seat.team, 'spymaster').length) return { type: 'setRole', role: 'spymaster' };
    if (seat.role === 'operative' && members(state, seat.team).length > members(state, other(seat.team)).length + 1) {
      return { type: 'setTeam', team: other(seat.team) };
    }
    const ready = teamReady(state, 'red') && teamReady(state, 'blue');
    // The host bot starts after a short pause, so people on the Test page can still pick a team.
    if (ready && ctx.actor && ctx.actor.isController && Date.now() - (state.teamsSince || 0) > 2500) return { type: 'begin' };
    return null;
  }
  if (!seat || seat.team !== state.turn) return null;

  if (state.phase === 'clue') {
    if (seat.role !== 'spymaster') return null;
    const number = Math.max(1, Math.min(remaining(state, state.turn), 1 + Math.floor(Math.random() * 3)));
    if (Math.random() < 0.1) return { type: 'clue', spoken: true, number };
    const ok = BOT_CLUES.filter((w) => !state.board.some((c) => !c.revealed && (c.word === w || c.word.split(' ').includes(w))));
    return ok.length ? { type: 'clue', word: anyOf(ok), number } : { type: 'clue', spoken: true, number };
  }

  if (state.phase === 'guess' && canGuess(state, pid)) {
    const mine = state.marks[pid];
    if (mine !== undefined && state.board[mine] && !state.board[mine].revealed) return { type: 'reveal', index: mine };
    if (state.guessesMade >= 1) {
      const target = typeof state.clue.number === 'number' && state.clue.number > 0 ? state.clue.number : 3;
      if ((state.guessesMade >= target && Math.random() < 0.75) || Math.random() < 0.08) return { type: 'pass' };
    }
    // Sometimes back up a teammate's pointer (shows two avatars on one card on the TV).
    const team = Object.keys(state.marks).filter((id) => id !== pid && state.seats[id] && state.seats[id].team === state.turn);
    if (team.length && Math.random() < 0.5) return { type: 'mark', index: state.marks[team[0]] };
    const open = state.board.map((c, i) => ({ c, i })).filter((x) => !x.c.revealed);
    const own = open.filter((x) => x.c.color === state.turn);
    const safe = open.filter((x) => x.c.color !== 'assassin');
    let pick;
    if (own.length && Math.random() < 0.4) pick = anyOf(own);
    else pick = anyOf(safe.length && Math.random() < 0.85 ? safe : open);
    return pick ? { type: 'mark', index: pick.i } : null;
  }
  return null;
}

// Game-over stats, computed only from the clue history the game already
// keeps: each clue's team, word, number and the guesses it produced.
// (History does not record which spymaster gave a clue, so the best clue
// is named by its word, not its author.)
function gameOverStats(state) {
  const stats = [];
  let bestMoment = null;
  const byTeam = { red: 0, blue: 0 };
  state.history.forEach((h) => { byTeam[h.team] = (byTeam[h.team] || 0) + 1; });
  if (state.winner) {
    const n = byTeam[state.winner] || 0;
    stats.push({ label: 'Clues to win', value: TEAM_NAME[state.winner] + ' · ' + n + ' clue' + (n === 1 ? '' : 's') });
  }
  let best = null, bestFound = 0;
  state.history.forEach((h) => {
    const found = (h.guesses || []).filter((g) => g.color === h.team).length;
    if (found > bestFound) { bestFound = found; best = h; }
  });
  if (best && bestFound > 0) {
    const word = best.word ? best.word : 'said out loud';
    stats.push({ label: 'Best clue', value: '“' + word + ' ' + best.number + '”, found ' + bestFound });
    bestMoment = '“' + word + ' ' + best.number + '” found ' + bestFound + ' agent' + (bestFound === 1 ? '' : 's') + ' in a single turn.';
  }
  const assassin = state.history.find((h) => (h.guesses || []).some((g) => g.color === 'assassin'));
  if (assassin) {
    stats.push({ label: 'Assassin', value: TEAM_NAME[assassin.team] + ' found the assassin' });
    if (!bestMoment) bestMoment = TEAM_NAME[assassin.team] + ' hit the assassin and handed the game away.';
  }
  return { stats, bestMoment };
}

function view(state, viewer, ctx) {
  const seat = state.seats[viewer.id] || null;
  const isSpy = !!seat && seat.role === 'spymaster' && state.phase !== 'teams';
  const showKey = isSpy || state.phase === 'over';
  const roster = {};
  TEAMS.forEach((t) => {
    roster[t] = members(state, t).map((pid) => {
      const p = ctx.players.find((x) => x.id === pid);
      return { id: pid, name: state.names[pid], color: state.colors[pid], role: state.seats[pid].role, connected: p ? p.connected : false };
    }).sort((a, b) => (a.role === 'spymaster' ? -1 : 0) - (b.role === 'spymaster' ? -1 : 0));
  });
  const v = {
    phase: state.phase,
    size: state.size,
    board: state.board.map((c, i) => ({
      word: c.word,
      revealed: c.revealed,
      color: c.revealed || showKey ? c.color : null,
      marks: Object.keys(state.marks).filter((pid) => state.marks[pid] === i).map((pid) => ({ id: pid, name: state.names[pid], color: state.colors[pid] }))
    })),
    startTeam: state.startTeam,
    turn: state.turn,
    clue: state.clue,
    guessesLeft: state.guessesLeft,
    guessesMade: state.guessesMade,
    left: { red: remaining(state, 'red'), blue: remaining(state, 'blue') },
    roster,
    ready: { red: teamReady(state, 'red'), blue: teamReady(state, 'blue') },
    history: state.history,
    winner: state.winner,
    winReason: state.winReason,
    timerEnds: state.timerEnds,
    now: Date.now(),
    log: state.log.slice(-4),
    notice: state.notice,
    me: seat ? {
      team: seat.team, role: seat.role,
      canClue: state.phase === 'clue' && seat.team === state.turn && seat.role === 'spymaster',
      canUndo: state.phase === 'guess' && state.guessesMade === 0 && seat.team === state.turn && seat.role === 'spymaster' && !!state.clue && state.clue.by === viewer.id,
      canGuess: state.phase === 'guess' && canGuess(state, viewer.id),
      mark: state.marks[viewer.id] !== undefined ? state.marks[viewer.id] : null
    } : null
  };
  if (state.phase === 'over') {
    const go = gameOverStats(state);
    v.stats = go.stats; v.bestMoment = go.bestMoment;
  }
  return v;
}

module.exports = { meta, settings, setup, actions, view, playerJoined, playerLeft, autoSkip, bot };
