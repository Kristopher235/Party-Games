const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST'] } });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// ---------------------------------------------------------------- words (200)
const WORDS = [
  'APPLE','BANANA','ORANGE','GRAPE','LEMON','MANGO','PEACH','CHERRY','BERRY','MELON',
  'OCEAN','RIVER','MOUNTAIN','FOREST','DESERT','ISLAND','BEACH','VALLEY','CANYON','GLACIER',
  'CASTLE','BRIDGE','TOWER','TEMPLE','PALACE','COTTAGE','MARKET','MUSEUM','THEATER','LIBRARY',
  'GUITAR','PIANO','DRUM','VIOLIN','TRUMPET','FLUTE','BANJO','HARP','CELLO','SINGER',
  'ROCKET','PLANET','COMET','GALAXY','ASTRONAUT','SATELLITE','TELESCOPE','ECLIPSE','METEOR','NEBULA',
  'TIGER','EAGLE','SHARK','WOLF','PANDA','KOALA','DOLPHIN','FALCON','COBRA','JAGUAR',
  'PIRATE','KNIGHT','WIZARD','DRAGON','UNICORN','GHOST','VAMPIRE','ZOMBIE','WITCH','GIANT',
  'SOCCER','TENNIS','HOCKEY','BOXING','SURFING','SKIING','CYCLING','RUNNING','SWIMMING','GOLF',
  'PIZZA','BURGER','SUSHI','PASTA','TACO','RAMEN','SALAD','STEAK','COOKIE','BROWNIE',
  'COFFEE','TEA','JUICE','SODA','SMOOTHIE','LEMONADE','MILKSHAKE','ESPRESSO','LATTE','WATER',
  'COMPUTER','KEYBOARD','MONITOR','PRINTER','CAMERA','PHONE','TABLET','LAPTOP','ROBOT','DRONE',
  'GARDEN','FLOWER','TULIP','ROSE','DAISY','ORCHID','CACTUS','BAMBOO','IVY','MAPLE',
  'DIAMOND','RUBY','EMERALD','GOLD','SILVER','PEARL','CRYSTAL','MARBLE','BRONZE','COPPER',
  'WINTER','SUMMER','SPRING','AUTUMN','THUNDER','LIGHTNING','RAINBOW','SNOWFLAKE','BREEZE','STORM',
  'DOCTOR','TEACHER','CHEF','PILOT','FARMER','ARTIST','LAWYER','WRITER','DANCER','NURSE',
  'BICYCLE','TRAIN','BOAT','PLANE','SUBWAY','HELICOPTER','MOTORCYCLE','TRUCK','SCOOTER','YACHT',
  'BOOK','NOVEL','POEM','LETTER','NEWSPAPER','MAGAZINE','DIARY','STORY','CHAPTER','AUTHOR',
  'CANDLE','LANTERN','MIRROR','CLOCK','CHAIR','TABLE','LAMP','SOFA','CURTAIN','CARPET',
  'VOLCANO','EARTHQUAKE','AVALANCHE','TORNADO','HURRICANE','WILDFIRE','TSUNAMI','BLIZZARD','FLOOD','DROUGHT',
  'CHESS','PUZZLE','RIDDLE','MAZE','CARDS','DICE','DOMINO','BINGO','ARCADE','JIGSAW',
  'BALLOON','KITE','PARACHUTE','FIREWORK','CARNIVAL','CIRCUS','PARADE','FESTIVAL','CONCERT','PICNIC',
  'JUNGLE','SAHARA','ARCTIC','TUNDRA','MEADOW','PRAIRIE','SWAMP','LAGOON','REEF','CLIFF',
  'HERO','LEGEND','MYTH','QUEST','TREASURE','MAP','COMPASS','ANCHOR','SWORD','SHIELD',
  'BREAD','CHEESE','HONEY','SUGAR','PEPPER','GARLIC','GINGER','CINNAMON','VANILLA','ALMOND'
];

// ---------------------------------------------------------------- Chameleon words (10 categories x 10 words)
const CHAMELEON_WORDS = {
  FOOD: ['PIZZA','SUSHI','BURGER','PASTA','TACO','RAMEN','PANCAKE','POPCORN','CHOCOLATE','SANDWICH'],
  ANIMALS: ['TIGER','PENGUIN','ELEPHANT','DOLPHIN','GIRAFFE','KANGAROO','OCTOPUS','PANDA','OWL','FOX'],
  MOVIES: ['TITANIC','AVATAR','JAWS','FROZEN','ROCKY','ALIEN','SHREK','BATMAN','INCEPTION','MOANA'],
  SPORTS: ['SOCCER','TENNIS','BOXING','SURFING','SKIING','GOLF','HOCKEY','BASEBALL','CYCLING','SWIMMING'],
  PLACES: ['BEACH','CASTLE','MUSEUM','AIRPORT','LIBRARY','MARKET','DESERT','ISLAND','FOREST','VOLCANO'],
  OBJECTS: ['GUITAR','CAMERA','MIRROR','LANTERN','UMBRELLA','KEYBOARD','TELESCOPE','BALLOON','CANDLE','COMPASS'],
  JOBS: ['DOCTOR','PILOT','CHEF','TEACHER','FARMER','ARTIST','LAWYER','NURSE','DANCER','WRITER'],
  NATURE: ['OCEAN','MOUNTAIN','RAINBOW','THUNDER','GLACIER','SUNSET','RIVER','STORM','BLOSSOM','MEADOW'],
  MUSIC: ['PIANO','DRUM','VIOLIN','TRUMPET','BANJO','HARP','CELLO','FLUTE','SINGER','CONCERT'],
  SPACE: ['ROCKET','PLANET','COMET','GALAXY','METEOR','ECLIPSE','NEBULA','ASTRONAUT','SATELLITE','MOON']
};

// ---------------------------------------------------------------- helpers
const rooms = new Map();

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function makeCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
  } while (rooms.has(code));
  return code;
}
function publicPlayers(room) {
  return Object.values(room.players).map((p) => ({
    id: p.id, name: p.name, isHost: p.isHost, team: p.team, spymaster: p.spymaster,
    wins: (room.scores && room.scores[p.id]) || 0
  }));
}
function broadcastRoom(room) {
  io.to(room.code).emit('playerList', { code: room.code, players: publicPlayers(room), game: room.game });
}
function getRoomForSocket(socket) {
  return socket.data.roomCode ? rooms.get(socket.data.roomCode) : null;
}

// ---------------------------------------------------------------- Codenames
function newCodenamesBoard() {
  const words = shuffle(WORDS).slice(0, 25);
  const colors = shuffle([
    ...Array(9).fill('red'), ...Array(8).fill('blue'),
    ...Array(7).fill('neutral'), 'assassin'
  ]);
  const board = words.map((word, i) => ({ word, color: colors[i], revealed: false }));
  return {
    board, turn: 'red', currentClue: null, guessesLeft: 0,
    clueHistory: [], winner: null, winReason: ''
  };
}
function codenamesCounts(state) {
  return {
    red: state.board.filter((c) => c.color === 'red' && !c.revealed).length,
    blue: state.board.filter((c) => c.color === 'blue' && !c.revealed).length
  };
}
function emitCodenames(room) {
  const state = room.codenames;
  if (!state) return;
  const counts = codenamesCounts(state);
  Object.values(room.players).forEach((p) => {
    const sock = io.sockets.sockets.get(p.id);
    if (!sock) return;
    const boardView = state.board.map((c) => ({
      word: c.word,
      revealed: c.revealed,
      color: c.revealed || p.spymaster ? c.color : null
    }));
    sock.emit('codenamesState', {
      board: boardView, turn: state.turn, currentClue: state.currentClue,
      guessesLeft: state.guessesLeft, clueHistory: state.clueHistory,
      counts, winner: state.winner, winReason: state.winReason
    });
  });
}
function endCodenamesTurn(room) {
  const state = room.codenames;
  if (!state) return;
  state.turn = state.turn === 'red' ? 'blue' : 'red';
  state.currentClue = null;
  state.guessesLeft = 0;
}

// ---------------------------------------------------------------- Chameleon
function newChameleonRound(room) {
  const participants = Object.values(room.players).slice(0, 8);
  const categories = Object.keys(CHAMELEON_WORDS);
  const category = categories[Math.floor(Math.random() * categories.length)];
  const words = CHAMELEON_WORDS[category];
  const word = words[Math.floor(Math.random() * words.length)];
  const order = shuffle(participants.map((p) => p.id));
  const chameleonId = order[Math.floor(Math.random() * order.length)];
  room.chameleon = {
    category, word, chameleonId,
    participants: participants.map((p) => p.id),
    order, clueIndex: 0, clues: [], votes: {}, phase: 'clue',
    votedOut: null, winner: null, winReason: '',
    round: room.chameleon ? room.chameleon.round + 1 : 1
  };
  emitChameleon(room);
}
function awardChameleonWin(room, winner) {
  const s = room.chameleon;
  if (!s) return;
  if (winner === 'chameleon') {
    room.scores[s.chameleonId] = (room.scores[s.chameleonId] || 0) + 1;
  } else {
    s.participants.forEach((id) => {
      if (id !== s.chameleonId) room.scores[id] = (room.scores[id] || 0) + 1;
    });
  }
}
function tallyChameleonVotes(room) {
  const s = room.chameleon;
  const counts = {};
  Object.values(s.votes).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  let max = 0;
  let leaders = [];
  Object.entries(counts).forEach(([id, n]) => {
    if (n > max) { max = n; leaders = [id]; }
    else if (n === max) leaders.push(id);
  });
  if (leaders.length > 1) {
    // Tie vote: the Chameleon escapes and wins the round.
    s.winner = 'chameleon';
    s.winReason = 'Tie vote. The Chameleon escapes and wins the round.';
    s.phase = 'over';
    awardChameleonWin(room, 'chameleon');
    return;
  }
  const outId = leaders[0];
  const outPlayer = room.players[outId];
  s.votedOut = { id: outId, name: outPlayer ? outPlayer.name : 'A player' };
  if (outId === s.chameleonId) {
    // Caught: the Chameleon gets one chance to guess the secret word.
    s.phase = 'guess';
  } else {
    s.winner = 'chameleon';
    s.winReason = s.votedOut.name + ' was not the Chameleon. The Chameleon wins the round.';
    s.phase = 'over';
    awardChameleonWin(room, 'chameleon');
  }
}
function emitChameleon(room) {
  const s = room.chameleon;
  if (!s) return;
  const participants = s.participants.map((id) => {
    const p = room.players[id];
    return p ? { id: p.id, name: p.name, wins: room.scores[p.id] || 0 } : null;
  }).filter(Boolean);
  const voteCounts = {};
  Object.values(s.votes).forEach((v) => { voteCounts[v] = (voteCounts[v] || 0) + 1; });
  Object.values(room.players).forEach((p) => {
    const sock = io.sockets.sockets.get(p.id);
    if (!sock) return;
    const isParticipant = s.participants.includes(p.id);
    const amChameleon = p.id === s.chameleonId;
    // The secret word is hidden from the Chameleon and from spectators,
    // and revealed to everyone once the round is over.
    const showSecret = s.phase === 'over' || (isParticipant && !amChameleon);
    sock.emit('chameleonState', {
      phase: s.phase, category: s.category,
      word: showSecret ? s.word : null,
      amChameleon: isParticipant && amChameleon,
      isParticipant,
      participants, order: s.order, clueIndex: s.clueIndex, clues: s.clues,
      canClue: s.phase === 'clue' && isParticipant && s.order[s.clueIndex] === p.id,
      currentCluer: s.phase === 'clue' ? s.order[s.clueIndex] : null,
      votesCast: Object.keys(s.votes).length,
      votedFor: s.votes[p.id] || null,
      voteCounts: (s.phase === 'guess' || s.phase === 'over') ? voteCounts : null,
      votedOut: s.votedOut,
      chameleonId: s.phase === 'over' ? s.chameleonId : null,
      winner: s.winner, winReason: s.winReason, round: s.round
    });
  });
}

// ---------------------------------------------------------------- Socket.IO
io.on('connection', (socket) => {
  socket.on('createRoom', ({ name }) => {
    const cleanName = String(name || 'Player').trim().slice(0, 20) || 'Player';
    const code = makeCode();
    const room = { code, hostId: socket.id, players: {}, game: null, codenames: null, chameleon: null, scores: {} };
    room.players[socket.id] = { id: socket.id, name: cleanName, isHost: true, team: null, spymaster: false };
    rooms.set(code, room);
    socket.data.roomCode = code;
    socket.join(code);
    socket.emit('roomCreated', { code, player: room.players[socket.id] });
    broadcastRoom(room);
  });

  socket.on('joinRoom', ({ code, name }) => {
    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanName = String(name || 'Player').trim().slice(0, 20) || 'Player';
    const room = rooms.get(cleanCode);
    if (!room) return socket.emit('joinError', { message: 'Room not found. Check the 4-letter code and try again.' });
    if (Object.keys(room.players).length >= 20) return socket.emit('joinError', { message: 'That room is full.' });
    room.players[socket.id] = { id: socket.id, name: cleanName, isHost: false, team: null, spymaster: false };
    socket.data.roomCode = cleanCode;
    socket.join(cleanCode);
    socket.emit('roomJoined', { code: cleanCode, player: room.players[socket.id] });
    broadcastRoom(room);
    if (room.game === 'codenames' && room.codenames) emitCodenames(room);
    if (room.game === 'chameleon' && room.chameleon) emitChameleon(room);
  });

  socket.on('setTeam', ({ team }) => {
    const room = getRoomForSocket(socket);
    if (!room || !room.players[socket.id]) return;
    if (team !== 'red' && team !== 'blue' && team !== null) return;
    room.players[socket.id].team = team;
    if (team === null) room.players[socket.id].spymaster = false;
    broadcastRoom(room);
    if (room.game === 'codenames') emitCodenames(room);
  });

  socket.on('setSpymaster', ({ spymaster }) => {
    const room = getRoomForSocket(socket);
    if (!room || !room.players[socket.id]) return;
    room.players[socket.id].spymaster = !!spymaster;
    broadcastRoom(room);
    if (room.game === 'codenames') emitCodenames(room);
  });

  socket.on('selectGame', ({ game }) => {
    const room = getRoomForSocket(socket);
    if (!room || socket.id !== room.hostId) return;
    // Only Codenames and Chameleon are playable. Other cards are locked on the client.
    if (game !== 'codenames' && game !== 'chameleon') return;
    if (game === 'chameleon') {
      if (Object.keys(room.players).length < 3) {
        socket.emit('gameError', { message: 'Chameleon needs at least 3 players in the room.' });
        return;
      }
      room.game = game;
      room.codenames = null;
      newChameleonRound(room);
      io.to(room.code).emit('gameStarted', { game });
      broadcastRoom(room);
      return;
    }
    room.game = game;
    room.chameleon = null;
    room.codenames = newCodenamesBoard();
    io.to(room.code).emit('gameStarted', { game });
    broadcastRoom(room);
    emitCodenames(room);
  });

  socket.on('newBoard', () => {
    const room = getRoomForSocket(socket);
    if (!room || socket.id !== room.hostId || room.game !== 'codenames') return;
    room.codenames = newCodenamesBoard();
    emitCodenames(room);
  });

  socket.on('endGame', () => {
    const room = getRoomForSocket(socket);
    if (!room || socket.id !== room.hostId) return;
    room.game = null; room.codenames = null; room.chameleon = null;
    Object.values(room.players).forEach((p) => { p.team = null; p.spymaster = false; });
    io.to(room.code).emit('backToLobby', {});
    broadcastRoom(room);
  });

  socket.on('submitClue', ({ clue, number }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'codenames' || !room.codenames) return;
    const player = room.players[socket.id];
    const state = room.codenames;
    if (!player || state.winner) return;
    if (!player.spymaster || player.team !== state.turn) return;
    const cleanClue = String(clue || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const num = parseInt(number, 10);
    if (!cleanClue || cleanClue.includes(' ') || isNaN(num) || num < 0 || num > 9) return;
    if (state.board.some((c) => c.word === cleanClue)) return;
    state.currentClue = { text: cleanClue, number: num, by: player.name, team: state.turn };
    state.guessesLeft = num + 1;
    state.clueHistory.push({ text: cleanClue, number: num, team: state.turn, by: player.name });
    emitCodenames(room);
  });

  socket.on('guessCard', ({ index }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'codenames' || !room.codenames) return;
    const player = room.players[socket.id];
    const state = room.codenames;
    if (!player || state.winner) return;
    if (player.spymaster || player.team !== state.turn) return;
    if (!state.currentClue || state.guessesLeft <= 0) return;
    const card = state.board[index];
    if (!card || card.revealed) return;
    card.revealed = true;
    const counts = codenamesCounts(state);
    if (card.color === 'assassin') {
      state.winner = state.turn === 'red' ? 'blue' : 'red';
      state.winReason = player.name + ' hit the assassin. ' + (state.winner === 'red' ? 'Red' : 'Blue') + ' wins.';
      state.currentClue = null; state.guessesLeft = 0;
    } else if (card.color === state.turn) {
      state.guessesLeft -= 1;
      if (counts[state.turn] === 0) {
        state.winner = state.turn;
        state.winReason = (state.turn === 'red' ? 'Red' : 'Blue') + ' found all of their words.';
        state.currentClue = null; state.guessesLeft = 0;
      } else if (state.guessesLeft <= 0) {
        endCodenamesTurn(room);
      }
    } else if (card.color === 'neutral') {
      endCodenamesTurn(room);
    } else {
      if (counts[card.color] === 0) {
        state.winner = card.color;
        state.winReason = (card.color === 'red' ? 'Red' : 'Blue') + ' found all of their words.';
        state.currentClue = null; state.guessesLeft = 0;
      } else {
        endCodenamesTurn(room);
      }
    }
    emitCodenames(room);
  });

  socket.on('submitChameleonClue', ({ clue }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'chameleon' || !room.chameleon) return;
    const s = room.chameleon;
    if (s.phase !== 'clue') return;
    if (!s.participants.includes(socket.id)) return;
    if (s.order[s.clueIndex] !== socket.id) return;
    const clean = String(clue || '').trim().toUpperCase();
    // One word, letters only, and never the secret word itself.
    if (!clean || !/^[A-Z]+$/.test(clean)) return;
    if (clean === s.word) return;
    s.clues.push({ id: socket.id, name: room.players[socket.id].name, clue: clean });
    s.clueIndex += 1;
    if (s.clueIndex >= s.order.length) s.phase = 'vote';
    emitChameleon(room);
  });

  socket.on('submitChameleonVote', ({ targetId }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'chameleon' || !room.chameleon) return;
    const s = room.chameleon;
    if (s.phase !== 'vote') return;
    if (!s.participants.includes(socket.id)) return;
    if (targetId === socket.id) return;
    if (!s.participants.includes(targetId)) return;
    if (s.votes[socket.id]) return;
    s.votes[socket.id] = targetId;
    if (Object.keys(s.votes).length >= s.participants.length) tallyChameleonVotes(room);
    emitChameleon(room);
  });

  socket.on('submitChameleonGuess', ({ guess }) => {
    const room = getRoomForSocket(socket);
    if (!room || room.game !== 'chameleon' || !room.chameleon) return;
    const s = room.chameleon;
    if (s.phase !== 'guess') return;
    if (socket.id !== s.chameleonId) return;
    const clean = String(guess || '').trim().toUpperCase();
    if (!clean) return;
    if (clean === s.word) {
      s.winner = 'chameleon';
      s.winReason = 'The Chameleon guessed the secret word: ' + s.word + '. The Chameleon wins the round.';
      awardChameleonWin(room, 'chameleon');
    } else {
      s.winner = 'players';
      s.winReason = 'The Chameleon guessed "' + clean + '" but the word was ' + s.word + '. The other players win the round.';
      awardChameleonWin(room, 'players');
    }
    s.phase = 'over';
    emitChameleon(room);
  });

  socket.on('newChameleonRound', () => {
    const room = getRoomForSocket(socket);
    if (!room || socket.id !== room.hostId || room.game !== 'chameleon') return;
    if (Object.keys(room.players).length < 3) return;
    newChameleonRound(room);
  });

  socket.on('disconnect', () => {
    const room = getRoomForSocket(socket);
    if (!room) return;
    const wasChameleon = room.game === 'chameleon' && room.chameleon;
    const s = wasChameleon ? room.chameleon : null;
    const chameleonLeft = !!(s && s.chameleonId === socket.id);
    const wasParticipant = !!(s && s.participants.includes(socket.id));
    const idxInOrder = s ? s.order.indexOf(socket.id) : -1;
    delete room.players[socket.id];
    if (Object.keys(room.players).length === 0) {
      rooms.delete(room.code);
      return;
    }
    if (socket.id === room.hostId) {
      const next = Object.values(room.players)[0];
      next.isHost = true;
      room.hostId = next.id;
    }
    if (wasChameleon && s.phase !== 'over') {
      s.participants = s.participants.filter((id) => id !== socket.id);
      s.order = s.order.filter((id) => id !== socket.id);
      delete s.votes[socket.id];
      Object.keys(s.votes).forEach((voter) => { if (s.votes[voter] === socket.id) delete s.votes[voter]; });
      if (idxInOrder !== -1 && idxInOrder < s.clueIndex) s.clueIndex -= 1;
      if (chameleonLeft) {
        s.winner = 'players';
        s.winReason = 'The Chameleon left the game. The other players win the round.';
        s.phase = 'over';
        awardChameleonWin(room, 'players');
      } else if (s.participants.length < 3) {
        s.winReason = 'Not enough players left. Round over.';
        s.phase = 'over';
      } else if (s.phase === 'clue') {
        if (s.clueIndex >= s.order.length) s.phase = 'vote';
      } else if (s.phase === 'vote') {
        if (Object.keys(s.votes).length >= s.participants.length) tallyChameleonVotes(room);
      }
      emitChameleon(room);
    }
    broadcastRoom(room);
    if (room.game === 'codenames') emitCodenames(room);
  });
});

server.listen(PORT, () => console.log('Party Games running on port ' + PORT));
