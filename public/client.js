const socket = io();

let myId = null;
let myName = '';
let roomCode = '';
let isHost = false;
let myTeam = null;
let amSpymaster = false;
let players = [];
let cnState = null;
let chState = null;
let coState = null;
let coMode = null;
let currentGame = null;

const $ = (id) => document.getElementById(id);

function showView(id) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  $(id).classList.add('active');
  window.scrollTo(0, 0);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Home ----------
$('btn-create').addEventListener('click', () => {
  myName = $('home-name').value.trim() || 'Player';
  socket.emit('createRoom', { name: myName });
});
$('btn-join').addEventListener('click', () => {
  myName = $('home-name').value.trim() || 'Player';
  const code = $('join-code').value.trim().toUpperCase();
  if (code.length !== 4) { $('home-error').textContent = 'Enter the 4-letter room code.'; return; }
  socket.emit('joinRoom', { code, name: myName });
});
$('join-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

socket.on('connect', () => { myId = socket.id; });
socket.on('roomCreated', ({ code, player }) => {
  roomCode = code; isHost = true; myId = player.id;
  enterLobby();
});
socket.on('roomJoined', ({ code, player }) => {
  roomCode = code; isHost = false; myId = player.id;
  enterLobby();
});
socket.on('joinError', ({ message }) => { $('home-error').textContent = message; });

function enterLobby() {
  $('room-code').textContent = roomCode;
  $('cn-room-code').textContent = roomCode;
  $('ch-room-code').textContent = roomCode;
  $('co-room-code').textContent = roomCode;
  $('host-controls').classList.toggle('hidden', !isHost);
  $('lobby-wait-note').classList.toggle('hidden', isHost);
  $('lobby-host-note').classList.toggle('hidden', !isHost);
  $('btn-end-game').classList.toggle('hidden', !isHost);
  $('btn-new-board').classList.toggle('hidden', !isHost);
  showView('view-lobby');
}

// ---------- Lobby ----------
socket.on('playerList', ({ code, players: list, game }) => {
  players = list;
  roomCode = code;
  $('room-code').textContent = code;
  $('player-count').textContent = '(' + list.length + ')';
  $('player-list').innerHTML = list.map((p) =>
    '<li>' + esc(p.name) + (p.isHost ? ' <span class="host-badge">HOST</span>' : '') + '</li>'
  ).join('');
  const me = list.find((p) => p.id === myId);
  if (me) { isHost = me.isHost; myTeam = me.team; amSpymaster = me.spymaster; }
  $('host-controls').classList.toggle('hidden', !isHost);
  $('lobby-wait-note').classList.toggle('hidden', isHost);
  currentGame = game;
  if (game === 'codenames') showView('view-codenames');
  if (game === 'chameleon') showView('view-chameleon');
  if (game === 'colonists') showView('view-colonists');
  renderTeams();
});

document.querySelectorAll('.game-card.playable').forEach((card) => {
  card.addEventListener('click', () => {
    if (!isHost) return;
    socket.emit('selectGame', { game: card.dataset.game });
  });
});

socket.on('gameStarted', ({ game }) => {
  currentGame = game;
  if (game === 'codenames') showView('view-codenames');
  if (game === 'chameleon') showView('view-chameleon');
  if (game === 'colonists') { coMode = null; showView('view-colonists'); }
});
socket.on('gameError', ({ message }) => {
  if (currentGame === 'colonists') { $('co-error').textContent = message; return; }
  $('lobby-error').textContent = message;
});
socket.on('backToLobby', () => {
  currentGame = null;
  myTeam = null; amSpymaster = false; cnState = null; chState = null; coState = null; coMode = null;
  $('spymaster-check').checked = false;
  $('lobby-error').textContent = '';
  showView('view-lobby');
});

// ---------- Codenames ----------
document.querySelectorAll('[data-team]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const team = btn.dataset.team;
    myTeam = myTeam === team ? null : team;
    socket.emit('setTeam', { team: myTeam });
  });
});
$('spymaster-check').addEventListener('change', (e) => {
  if (!myTeam) { e.target.checked = false; alert('Join a team first, then check Spymaster.'); return; }
  amSpymaster = e.target.checked;
  socket.emit('setSpymaster', { spymaster: amSpymaster });
});
$('btn-clue').addEventListener('click', () => {
  const clue = $('clue-word').value.trim();
  const number = parseInt($('clue-number').value, 10);
  if (!clue || clue.includes(' ') || isNaN(number)) { alert('Enter one word and a number from 0 to 9.'); return; }
  socket.emit('submitClue', { clue, number });
  $('clue-word').value = '';
});
$('btn-new-board').addEventListener('click', () => socket.emit('newBoard'));
$('btn-end-game').addEventListener('click', () => socket.emit('endGame'));

function renderTeams() {
  const red = players.filter((p) => p.team === 'red');
  const blue = players.filter((p) => p.team === 'blue');
  const fmt = (list) => list.length
    ? list.map((p) => esc(p.name) + (p.spymaster ? ' (Spymaster)' : '')).join('<br>')
    : '<span class="muted">No players yet</span>';
  $('team-red-list').innerHTML = fmt(red);
  $('team-blue-list').innerHTML = fmt(blue);
  document.querySelectorAll('[data-team]').forEach((btn) => {
    btn.textContent = myTeam === btn.dataset.team ? 'Leave ' + (btn.dataset.team === 'red' ? 'Red' : 'Blue') : 'Join ' + (btn.dataset.team === 'red' ? 'Red' : 'Blue');
  });
  $('spymaster-check').checked = amSpymaster;
}

socket.on('codenamesState', (state) => {
  cnState = state;
  $('count-red').textContent = state.counts.red;
  $('count-blue').textContent = state.counts.blue;

  if (state.winner) {
    $('turn-label').textContent = (state.winner === 'red' ? 'RED' : 'BLUE') + ' WINS';
    $('clue-label').textContent = '';
  } else {
    $('turn-label').textContent = (state.turn === 'red' ? 'Red' : 'Blue') + ' team turn';
    if (state.currentClue) {
      $('clue-label').textContent = 'Clue: ' + state.currentClue.text + ' ' + state.currentClue.number +
        '  |  Guesses left: ' + state.guessesLeft;
    } else {
      $('clue-label').textContent = 'Waiting for a clue';
    }
  }

  // Clue form: only the current team's spymaster, no clue yet, no winner
  const myTurnToClue = !state.winner && amSpymaster && myTeam === state.turn && !state.currentClue;
  $('clue-form').classList.toggle('hidden', !myTurnToClue);

  const waiting = $('waiting-clue');
  const guessInfo = $('guess-info');
  if (!state.winner && !myTurnToClue) {
    if (!state.currentClue) {
      const spies = players.filter((p) => p.team === state.turn && p.spymaster).map((p) => p.name);
      waiting.textContent = 'Waiting for the ' + state.turn + ' spymaster' +
        (spies.length ? ' (' + spies.join(', ') + ')' : '') + ' to give a clue.';
      waiting.classList.remove('hidden');
      guessInfo.classList.add('hidden');
    } else if (amSpymaster) {
      waiting.textContent = 'Clue given: ' + state.currentClue.text + ' ' + state.currentClue.number +
        '. Your operatives are guessing.';
      waiting.classList.remove('hidden');
      guessInfo.classList.add('hidden');
    } else if (myTeam === state.turn) {
      guessInfo.textContent = 'Your turn to guess. Tap a card. Guesses left: ' + state.guessesLeft +
        '. A wrong card ends your turn. The assassin ends the game.';
      guessInfo.classList.remove('hidden');
      waiting.classList.add('hidden');
    } else {
      waiting.textContent = 'The ' + state.turn + ' team is guessing: ' +
        state.currentClue.text + ' ' + state.currentClue.number + '.';
      waiting.classList.remove('hidden');
      guessInfo.classList.add('hidden');
    }
  } else {
    waiting.classList.add('hidden');
    guessInfo.classList.add('hidden');
  }

  // Board
  const board = $('board');
  board.innerHTML = '';
  const canGuess = !state.winner && !amSpymaster && myTeam === state.turn && state.currentClue && state.guessesLeft > 0;
  state.board.forEach((card, i) => {
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.textContent = card.word;
    if (card.revealed) {
      btn.classList.add('revealed-' + card.color);
      btn.disabled = true;
    } else if (amSpymaster && card.color) {
      btn.classList.add('spymaster-' + card.color);
      btn.disabled = true;
    } else {
      btn.disabled = !canGuess;
    }
    btn.addEventListener('click', () => socket.emit('guessCard', { index: i }));
    board.appendChild(btn);
  });

  // Clue history
  $('clue-history').innerHTML = state.clueHistory.length
    ? state.clueHistory.map((c) =>
        '<li class="' + c.team + '">' + esc(c.text) + ' ' + c.number + '  (' + esc(c.team) + ', by ' + esc(c.by) + ')</li>'
      ).join('')
    : '<li>No clues yet. Red starts.</li>';

  // Win screen
  const win = $('win-screen');
  if (state.winner) {
    $('win-title').textContent = (state.winner === 'red' ? 'RED' : 'BLUE') + ' WINS';
    $('win-title').style.color = state.winner === 'red' ? '#ff8a8a' : '#8ab8ff';
    $('win-reason').textContent = state.winReason || '';
    win.classList.remove('hidden');
  } else {
    win.classList.add('hidden');
  }
});

// ---------- Chameleon ----------
$('btn-ch-clue').addEventListener('click', () => {
  const clue = $('ch-clue-input').value.trim();
  if (!clue || !/^[A-Za-z]+$/.test(clue)) { alert('Enter one word, letters only.'); return; }
  socket.emit('submitChameleonClue', { clue });
  $('ch-clue-input').value = '';
});
$('btn-ch-guess').addEventListener('click', () => {
  const guess = $('ch-guess-input').value.trim();
  if (!guess || !/^[A-Za-z]+$/.test(guess)) { alert('Enter one word, letters only.'); return; }
  socket.emit('submitChameleonGuess', { guess });
  $('ch-guess-input').value = '';
});
$('btn-new-ch-round').addEventListener('click', () => socket.emit('newChameleonRound'));
$('btn-end-game-ch').addEventListener('click', () => socket.emit('endGame'));

socket.on('chameleonState', (state) => {
  chState = state;
  $('ch-room-code').textContent = roomCode;
  $('ch-round').textContent = 'Round ' + state.round;
  $('ch-category').textContent = state.category;
  $('btn-end-game-ch').classList.toggle('hidden', !isHost);
  $('btn-new-ch-round').classList.toggle('hidden', !isHost);
  $('ch-cap-note').classList.toggle('hidden', players.length <= state.participants.length);

  // Secret area: word for everyone except the Chameleon and spectators
  const secret = $('ch-secret');
  if (state.amChameleon) {
    secret.innerHTML = 'You are the <span class="secret-word">CHAMELEON</span><br>Blend in. You only know the category.';
  } else if (state.word) {
    secret.innerHTML = 'Secret word: <span class="secret-word">' + esc(state.word) + '</span>';
  } else {
    secret.innerHTML = 'You joined after this round started. You are watching.';
  }

  // Scoreboard
  $('ch-scoreboard').innerHTML = state.participants.map((p) =>
    '<li><span>' + esc(p.name) + (p.id === state.chameleonId ? ' (Chameleon)' : '') + '</span>' +
    '<span class="wins">' + p.wins + (p.wins === 1 ? ' win' : ' wins') + '</span></li>'
  ).join('');

  // Clues so far
  $('ch-clues').innerHTML = state.clues.length
    ? state.clues.map((c) => '<li>' + esc(c.name) + ': ' + esc(c.clue) + '</li>').join('')
    : '<li>No clues yet.</li>';

  // Clue phase
  $('ch-clue-form').classList.toggle('hidden', !state.canClue);
  const waiting = $('ch-waiting');
  if (state.phase === 'clue' && !state.canClue && state.isParticipant) {
    const cluer = state.participants.find((p) => p.id === state.currentCluer);
    waiting.textContent = 'Waiting for ' + (cluer ? cluer.name : 'the next player') + ' to give a clue.';
    waiting.classList.remove('hidden');
  } else if (state.phase === 'clue' && !state.isParticipant) {
    waiting.textContent = 'The players are giving clues.';
    waiting.classList.remove('hidden');
  } else {
    waiting.classList.add('hidden');
  }

  // Vote phase
  const voteArea = $('ch-vote-area');
  const voteStatus = $('ch-vote-status');
  if (state.phase === 'vote') {
    voteArea.classList.remove('hidden');
    const buttons = $('ch-vote-buttons');
    buttons.innerHTML = '';
    state.participants.forEach((p) => {
      if (p.id === myId) return;
      const btn = document.createElement('button');
      btn.className = 'btn' + (state.votedFor === p.id ? ' voted' : '');
      btn.textContent = p.name;
      btn.disabled = !!state.votedFor;
      btn.addEventListener('click', () => socket.emit('submitChameleonVote', { targetId: p.id }));
      buttons.appendChild(btn);
    });
    if (state.votedFor) {
      voteStatus.textContent = 'Vote cast. Waiting for everyone else. ' +
        state.votesCast + ' of ' + state.participants.length + ' votes in.';
      voteStatus.classList.remove('hidden');
    } else {
      voteStatus.classList.add('hidden');
    }
  } else {
    voteArea.classList.add('hidden');
    voteStatus.classList.add('hidden');
  }

  // Vote results (shown once voting is done)
  const resultsWrap = $('ch-vote-results-wrap');
  if (state.voteCounts && state.votedOut) {
    resultsWrap.classList.remove('hidden');
    $('ch-vote-results').innerHTML = state.participants.map((p) => {
      const n = state.voteCounts[p.id] || 0;
      return '<li>' + esc(p.name) + ': ' + n + (n === 1 ? ' vote' : ' votes') + '</li>';
    }).join('');
  } else {
    resultsWrap.classList.add('hidden');
  }

  // Guess phase: only the caught Chameleon guesses
  $('ch-guess-form').classList.toggle('hidden', !(state.phase === 'guess' && state.amChameleon));
  const guessWaiting = $('ch-guess-waiting');
  if (state.phase === 'guess' && !state.amChameleon) {
    guessWaiting.textContent = (state.votedOut ? state.votedOut.name : 'The Chameleon') +
      ' was caught and is guessing the secret word.';
    guessWaiting.classList.remove('hidden');
  } else {
    guessWaiting.classList.add('hidden');
  }

  // Win screen
  const win = $('ch-win');
  if (state.phase === 'over') {
    $('ch-win-title').textContent = state.winner === 'chameleon' ? 'CHAMELEON WINS' : 'PLAYERS WIN';
    $('ch-win-title').style.color = state.winner === 'chameleon' ? '#7dff9e' : '#ffcf3f';
    $('ch-win-reason').textContent = state.winReason || '';
    const ch = state.participants.find((p) => p.id === state.chameleonId);
    $('ch-reveal').textContent = 'The secret word was ' + state.word + '.' +
      (ch ? ' The Chameleon was ' + ch.name + '.' : '');
    win.classList.remove('hidden');
  } else {
    win.classList.add('hidden');
  }
});

// ---------- Colonists ----------
const CO_RES_ICON = { wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛏️' };
const CO_RES_LABEL = { wood: 'Wood', brick: 'Brick', sheep: 'Sheep', wheat: 'Wheat', ore: 'Ore' };
const CO_DEV_LABEL = { knight: 'Knight', victory: 'Victory Point', roadbuilding: 'Road Building', plenty: 'Year of Plenty', monopoly: 'Monopoly' };
const CO_HEX_COLOR = { wood: '#2d7a3e', brick: '#b34a2e', sheep: '#7bc96f', wheat: '#e0b93c', ore: '#8a8f98', desert: '#d9c49a' };
let coDiscardSel = {};

$('btn-end-game-co').addEventListener('click', () => socket.emit('endGame'));
$('btn-new-co-game').addEventListener('click', () => socket.emit('newColonistsGame'));

function coBoardSVG(state) {
  const b = state.board;
  const S = 30;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  b.vertices.forEach((v) => { minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); });
  const pad = 36;
  const W = (maxX - minX) * S + pad * 2;
  const H = (maxY - minY) * S + pad * 2;
  const X = (x) => ((x - minX) * S + pad).toFixed(1);
  const Y = (y) => ((y - minY) * S + pad).toFixed(1);
  const playerColor = (id) => {
    const p = state.players.find((pp) => pp.id === id);
    return p ? p.color : '#888';
  };
  let s = '<svg viewBox="0 0 ' + W.toFixed(0) + ' ' + H.toFixed(0) + '" class="co-svg">';
  b.hexes.forEach((h, i) => {
    let pts = '';
    for (let k = 0; k < 6; k++) {
      const a = (60 * k - 30) * Math.PI / 180;
      pts += X(h.x + Math.cos(a)) + ',' + Y(h.y + Math.sin(a)) + ' ';
    }
    s += '<polygon points="' + pts + '" fill="' + CO_HEX_COLOR[h.resource] + '" stroke="#12101f" stroke-width="2" data-h="' + i + '" class="co-hex' + (coMode === 'robber' ? ' co-click' : '') + '"/>';
    if (h.number) {
      const hot = h.number === 6 || h.number === 8;
      const pips = 6 - Math.abs(7 - h.number);
      s += '<g pointer-events="none"><circle cx="' + X(h.x) + '" cy="' + Y(h.y) + '" r="13" fill="#fff" opacity="0.92"/>';
      s += '<text x="' + X(h.x) + '" y="' + (parseFloat(Y(h.y)) + 5).toFixed(1) + '" text-anchor="middle" font-size="15" font-weight="900" fill="' + (hot ? '#d63030' : '#222') + '">' + h.number + '</text>';
      s += '<text x="' + X(h.x) + '" y="' + (parseFloat(Y(h.y)) + 12).toFixed(1) + '" text-anchor="middle" font-size="7" fill="#555">' + '•'.repeat(pips) + '</text></g>';
    }
    if (h.robber) {
      s += '<g pointer-events="none"><circle cx="' + X(h.x) + '" cy="' + (parseFloat(Y(h.y)) + 23).toFixed(1) + '" r="8" fill="#111" stroke="#ffcf3f" stroke-width="2"/>';
      s += '<text x="' + X(h.x) + '" y="' + (parseFloat(Y(h.y)) + 27).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="900" fill="#ffcf3f">R</text></g>';
    }
  });
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  b.edges.forEach((e) => {
    if (!e.port) return;
    const a = b.vertices[e.a], c = b.vertices[e.b];
    const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
    const dx = mx - cx, dy = my - cy;
    const len = Math.hypot(dx, dy) || 1;
    const px = mx + dx / len * 0.6, py = my + dy / len * 0.6;
    const label = e.port === 'generic' ? '3:1' : '2:1 ' + CO_RES_ICON[e.port];
    s += '<g pointer-events="none"><circle cx="' + X(px) + '" cy="' + Y(py) + '" r="14" fill="#fff" stroke="#7c5cff" stroke-width="2"/>';
    s += '<text x="' + X(px) + '" y="' + (parseFloat(Y(py)) + 4).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="800" fill="#222">' + label + '</text></g>';
  });
  b.edges.forEach((e) => {
    const a = b.vertices[e.a], c = b.vertices[e.b];
    s += '<line x1="' + X(a.x) + '" y1="' + Y(a.y) + '" x2="' + X(c.x) + '" y2="' + Y(c.y) + '" stroke="#12101f" stroke-width="2" opacity="0.4" pointer-events="none"/>';
  });
  state.roads.forEach((r) => {
    const e = b.edges[r.edge];
    const a = b.vertices[e.a], c = b.vertices[e.b];
    s += '<line x1="' + X(a.x) + '" y1="' + Y(a.y) + '" x2="' + X(c.x) + '" y2="' + Y(c.y) + '" stroke="' + playerColor(r.player) + '" stroke-width="7" stroke-linecap="round" pointer-events="none"/>';
  });
  state.settlements.forEach((st) => {
    const v = b.vertices[st.vertex];
    const col = playerColor(st.player);
    if (st.kind === 'city') {
      s += '<g pointer-events="none"><rect x="' + (parseFloat(X(v.x)) - 9).toFixed(1) + '" y="' + (parseFloat(Y(v.y)) - 9).toFixed(1) + '" width="18" height="18" rx="4" fill="' + col + '" stroke="#111" stroke-width="2"/>';
      s += '<rect x="' + (parseFloat(X(v.x)) - 4).toFixed(1) + '" y="' + (parseFloat(Y(v.y)) - 4).toFixed(1) + '" width="8" height="8" fill="#fff" opacity="0.85"/></g>';
    } else {
      s += '<circle cx="' + X(v.x) + '" cy="' + Y(v.y) + '" r="9" fill="' + col + '" stroke="#111" stroke-width="2" pointer-events="none"/>';
    }
  });
  if (coMode === 'settlement' || coMode === 'city') {
    b.vertices.forEach((v) => {
      s += '<circle cx="' + X(v.x) + '" cy="' + Y(v.y) + '" r="12" fill="rgba(255,207,63,0.25)" stroke="#ffcf3f" stroke-width="2" stroke-dasharray="4 3" data-v="' + v.id + '" class="co-click"/>';
    });
  }
  if (coMode === 'road') {
    b.edges.forEach((e) => {
      const a = b.vertices[e.a], c = b.vertices[e.b];
      s += '<line x1="' + X(a.x) + '" y1="' + Y(a.y) + '" x2="' + X(c.x) + '" y2="' + Y(c.y) + '" stroke="rgba(255,207,63,0.5)" stroke-width="14" stroke-linecap="round" data-e="' + e.id + '" class="co-click"/>';
    });
  }
  s += '</svg>';
  return s;
}

$('co-board-wrap').addEventListener('click', (e) => {
  if (!coState) return;
  const vEl = e.target.closest('[data-v]');
  const eEl = e.target.closest('[data-e]');
  const hEl = e.target.closest('[data-h]');
  if (coMode === 'settlement' && vEl) {
    socket.emit('colonistsPlaceSettlement', { vertex: parseInt(vEl.dataset.v, 10) });
    coMode = null;
  } else if (coMode === 'city' && vEl) {
    socket.emit('colonistsBuildCity', { vertex: parseInt(vEl.dataset.v, 10) });
    coMode = null;
  } else if (coMode === 'road' && eEl) {
    socket.emit('colonistsPlaceRoad', { edge: parseInt(eEl.dataset.e, 10) });
    coMode = null;
  } else if (coMode === 'robber' && hEl) {
    socket.emit('colonistsMoveRobber', { hex: parseInt(hEl.dataset.h, 10) });
    coMode = null;
  }
});

function coRenderActions() {
  const state = coState;
  const el = $('co-actions');
  if (!state || !state.me || state.phase !== 'play') { el.innerHTML = ''; return; }
  if (state.turnId !== state.me.id) { el.innerHTML = '<p class="notice">Waiting for ' + esc(state.turnName) + '.</p>'; return; }
  let h = '<div class="co-btn-row">';
  if (state.me.canRoll) h += '<button class="btn btn-primary" data-co="roll">ROLL DICE</button>';
  h += '<button class="btn' + (coMode === 'road' ? ' btn-primary' : '') + '" data-co="road">Build Road (1 🌲 1 🧱)</button>';
  h += '<button class="btn' + (coMode === 'settlement' ? ' btn-primary' : '') + '" data-co="settlement">Build Settlement (1 🌲 1 🧱 1 🐑 1 🌾)</button>';
  h += '<button class="btn' + (coMode === 'city' ? ' btn-primary' : '') + '" data-co="city">Build City (2 🌾 3 ⛏️)</button>';
  h += '<button class="btn" data-co="buydev">Buy Dev Card (1 🐑 1 🌾 1 ⛏️)</button>';
  if (state.me.canEnd) h += '<button class="btn btn-secondary" data-co="endturn">END TURN</button>';
  h += '</div>';
  if (state.me.freeRoads > 0) h += '<p class="notice">Road Building: place ' + state.me.freeRoads + ' free road' + (state.me.freeRoads === 1 ? '' : 's') + '. Tap Build Road, then a glowing line.</p>';
  else if (coMode === 'road') h += '<p class="notice">Tap a glowing line to place your road. Tap Build Road again to cancel.</p>';
  else if (coMode === 'settlement') h += '<p class="notice">Tap a glowing dot to place your settlement. Tap Build Settlement again to cancel.</p>';
  else if (coMode === 'city') h += '<p class="notice">Tap one of your settlements to upgrade it to a city. Tap Build City again to cancel.</p>';
  el.innerHTML = h;
}
$('co-actions').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-co]');
  if (!btn || !coState) return;
  const action = btn.dataset.co;
  if (action === 'roll') socket.emit('colonistsRollDice');
  else if (action === 'buydev') socket.emit('colonistsBuyDev');
  else if (action === 'endturn') { coMode = null; socket.emit('colonistsEndTurn'); }
  else if (action === 'road') coMode = coMode === 'road' ? null : 'road';
  else if (action === 'settlement') coMode = coMode === 'settlement' ? null : 'settlement';
  else if (action === 'city') coMode = coMode === 'city' ? null : 'city';
  renderColonists();
});

function coRenderRobber() {
  const state = coState;
  const el = $('co-robber');
  if (!state || !state.me) { el.innerHTML = ''; return; }
  const r = state.robber;
  if (r.phase === 'move' && r.moverId === state.me.id) {
    let h = '<h3>Move the robber</h3><p class="notice">Tap a tile on the board to move the robber there.</p>';
    if (r.victimChoices && r.victimChoices.length) {
      h += '<p>Steal from:</p><div class="co-btn-row">' +
        r.victimChoices.map((v) => '<button class="btn" data-victim="' + v.id + '">' + esc(v.name) + '</button>').join('') + '</div>';
    }
    el.innerHTML = h;
  } else if (r.phase === 'move') {
    el.innerHTML = '<p class="notice">' + esc(r.moverName || 'A player') + ' is moving the robber.</p>';
  } else if (r.phase === 'discard') {
    el.innerHTML = '<p class="notice">A 7 was rolled. Players with more than 7 cards must discard half.</p>';
  } else {
    el.innerHTML = '';
  }
}
$('co-robber').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-victim]');
  if (!btn) return;
  socket.emit('colonistsSteal', { victim: btn.dataset.victim });
});

function coRenderDiscard() {
  const state = coState;
  const el = $('co-discard');
  if (!state || !state.me) { el.innerHTML = ''; return; }
  const owed = state.robber.discardsOwed || 0;
  if (state.robber.phase !== 'discard' || owed <= 0) { el.innerHTML = ''; coDiscardSel = {}; return; }
  const res = state.me.resources;
  let h = '<h3>Discard ' + owed + ' cards</h3><p class="muted small">Pick exactly ' + owed + ' cards to discard.</p>';
  Object.keys(CO_RES_LABEL).forEach((r) => {
    const sel = coDiscardSel[r] || 0;
    h += '<div class="co-dev-row"><span>' + CO_RES_ICON[r] + ' ' + CO_RES_LABEL[r] + ' (you have ' + res[r] + ')</span>' +
      '<span><button class="btn btn-small" data-disc="-1" data-res="' + r + '">-</button> ' + sel +
      ' <button class="btn btn-small" data-disc="1" data-res="' + r + '">+</button></span></div>';
  });
  const total = Object.values(coDiscardSel).reduce((a, b) => a + b, 0);
  h += '<p>Selected: ' + total + ' of ' + owed + '</p>';
  h += '<button class="btn btn-primary" data-disc-submit="1"' + (total === owed ? '' : ' disabled') + '>Discard</button>';
  el.innerHTML = h;
}
$('co-discard').addEventListener('click', (e) => {
  const step = e.target.closest('[data-disc]');
  if (step && coState && coState.me) {
    const r = step.dataset.res;
    const cur = coDiscardSel[r] || 0;
    const next = cur + parseInt(step.dataset.disc, 10);
    if (next < 0 || next > coState.me.resources[r]) return;
    coDiscardSel[r] = next;
    coRenderDiscard();
    return;
  }
  if (e.target.closest('[data-disc-submit]')) {
    socket.emit('colonistsDiscard', { resources: coDiscardSel });
    coDiscardSel = {};
  }
});

function coRenderPlenty() {
  const state = coState;
  const el = $('co-plenty');
  if (!state || !state.pendingPlenty) { el.innerHTML = ''; return; }
  const opts = Object.keys(CO_RES_LABEL).map((r) => '<option value="' + r + '">' + CO_RES_LABEL[r] + '</option>').join('');
  el.innerHTML = '<h3>Year of Plenty</h3><p class="muted small">Pick any 2 resources from the bank.</p>' +
    '<div class="co-btn-row"><select id="co-plenty-1" class="co-select">' + opts + '</select>' +
    '<select id="co-plenty-2" class="co-select">' + opts + '</select>' +
    '<button class="btn btn-primary" id="co-plenty-go">Take resources</button></div>';
}
$('co-plenty').addEventListener('click', (e) => {
  if (e.target.id !== 'co-plenty-go') return;
  socket.emit('colonistsPlenty', { res1: $('co-plenty-1').value, res2: $('co-plenty-2').value });
});

function coRenderTrade() {
  const state = coState;
  const el = $('co-trade');
  if (!state || !state.me || state.phase !== 'play') { el.innerHTML = ''; return; }
  const myTurn = state.turnId === state.me.id;
  const opts = Object.keys(CO_RES_LABEL).map((r) => '<option value="' + r + '">' + CO_RES_ICON[r] + ' ' + CO_RES_LABEL[r] + '</option>').join('');
  let h = '<h3>Trade</h3>';
  if (myTurn) {
    h += '<p class="muted small">Bank trade (your port rates apply):</p>' +
      '<div class="co-btn-row"><select id="co-bank-give" class="co-select">' + opts + '</select><span class="co-arrow">for</span>' +
      '<select id="co-bank-get" class="co-select">' + opts + '</select>' +
      '<button class="btn btn-small" id="co-bank-go">Trade</button></div>';
    h += '<p class="muted small">Offer a trade to other players:</p>' +
      '<div class="co-btn-row"><input id="co-offer-give-n" type="number" min="1" max="9" value="1" class="co-num">' +
      '<select id="co-offer-give" class="co-select">' + opts + '</select><span class="co-arrow">for</span>' +
      '<input id="co-offer-want-n" type="number" min="1" max="9" value="1" class="co-num">' +
      '<select id="co-offer-want" class="co-select">' + opts + '</select>' +
      '<button class="btn btn-small" id="co-offer-go">Post offer</button></div>';
  }
  const o = state.tradeOffer;
  if (o) {
    const fmt = (obj) => Object.entries(obj).map(([r, n]) => n + ' ' + CO_RES_LABEL[r].toLowerCase()).join(', ');
    h += '<div class="notice">' + esc(o.fromName) + ' offers ' + fmt(o.give) + ' for ' + fmt(o.want) + '.</div>';
    if (o.from === state.me.id) h += '<button class="btn btn-small" id="co-offer-cancel">Cancel offer</button>';
    else h += '<button class="btn btn-small btn-primary" id="co-offer-accept">Accept trade</button>';
  }
  el.innerHTML = h;
}
$('co-trade').addEventListener('click', (e) => {
  if (e.target.id === 'co-bank-go') {
    socket.emit('colonistsBankTrade', { give: $('co-bank-give').value, get: $('co-bank-get').value });
  } else if (e.target.id === 'co-offer-go') {
    const give = {}, want = {};
    give[$('co-offer-give').value] = parseInt($('co-offer-give-n').value, 10);
    want[$('co-offer-want').value] = parseInt($('co-offer-want-n').value, 10);
    socket.emit('colonistsOfferTrade', { give, want });
  } else if (e.target.id === 'co-offer-accept') {
    socket.emit('colonistsAcceptTrade');
  } else if (e.target.id === 'co-offer-cancel') {
    socket.emit('colonistsCancelTrade');
  }
});

$('co-devcards').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dev]');
  if (!btn || btn.disabled) return;
  const type = btn.dataset.dev;
  const payload = { type };
  if (type === 'monopoly') {
    const sel = $('co-mono-' + btn.dataset.idx);
    payload.resource = sel ? sel.value : 'wood';
  }
  socket.emit('colonistsPlayDev', payload);
});

function renderColonists() {
  const state = coState;
  if (!state) return;
  $('co-room-code').textContent = roomCode;
  $('co-phase').textContent = state.phase === 'setup' ? 'Setup' : state.phase === 'play' ? 'Playing' : 'Game over';
  $('btn-end-game-co').classList.toggle('hidden', !isHost);
  $('btn-new-co-game').classList.toggle('hidden', !isHost);
  $('co-error').textContent = '';

  if (state.phase === 'setup' && state.me && state.me.isSetupTurn) {
    coMode = state.setupStage === 'settlement' ? 'settlement' : 'road';
  } else if (state.phase === 'setup') {
    coMode = null;
  }
  if (state.phase === 'play' && state.robber.phase === 'move' && state.me && state.robber.moverId === state.me.id) {
    coMode = 'robber';
  } else if (coMode === 'robber' && state.robber.phase !== 'move') {
    coMode = null;
  }
  if (state.phase === 'play' && state.me && state.turnId !== state.me.id) coMode = null;
  if (!state.me) coMode = null;

  const banner = $('co-turn-banner');
  if (state.phase === 'setup') {
    banner.textContent = state.me && state.me.isSetupTurn
      ? (state.setupStage === 'settlement' ? 'Your turn to place a settlement.' : 'Your turn to place a road next to your settlement.')
      : 'Setup: waiting for ' + state.setupPlayerName + ' to place.';
  } else if (state.phase === 'over') {
    banner.textContent = state.winReason || 'Game over.';
  } else {
    banner.textContent = state.me && state.turnId === state.me.id ? 'Your turn.' : state.turnName + ' is playing.';
  }

  $('co-dice').textContent = state.dice
    ? 'Dice: ' + state.dice.d1 + ' + ' + state.dice.d2 + ' = ' + state.dice.total
    : (state.phase === 'play' ? 'No roll yet this turn.' : '');

  $('co-board-wrap').innerHTML = coBoardSVG(state);

  const hand = $('co-hand');
  if (state.me) {
    const res = state.me.resources;
    hand.innerHTML = '<h3>Your resources</h3><div class="co-res-row">' +
      Object.keys(CO_RES_LABEL).map((r) => '<span class="co-res-chip">' + CO_RES_ICON[r] + ' ' + CO_RES_LABEL[r] + ': <strong>' + res[r] + '</strong></span>').join('') +
      '</div><p class="muted small">Bank rates: ' +
      Object.keys(CO_RES_LABEL).map((r) => CO_RES_ICON[r] + ' ' + state.me.bankRates[r] + ':1').join(', ') + '</p>';
  } else {
    hand.innerHTML = '<p class="muted">You are watching this game.</p>';
  }

  const dev = $('co-devcards');
  if (state.me && state.me.devCards.length) {
    dev.innerHTML = '<h3>Development cards</h3>' + state.me.devCards.map((c, i) => {
      let extra = '';
      if (c.type === 'monopoly') {
        extra = '<select id="co-mono-' + i + '" class="co-select">' + Object.keys(CO_RES_LABEL).map((r) => '<option value="' + r + '">' + CO_RES_LABEL[r] + '</option>').join('') + '</select>';
      }
      return '<div class="co-dev-row"><span>' + CO_DEV_LABEL[c.type] + (c.canPlay ? '' : ' (not yet)') + '</span>' + extra +
        '<button class="btn btn-small" data-dev="' + c.type + '" data-idx="' + i + '"' + (c.canPlay ? '' : ' disabled') + '>Play</button></div>';
    }).join('');
  } else {
    dev.innerHTML = '';
  }

  coRenderActions();
  coRenderRobber();
  coRenderDiscard();
  coRenderPlenty();
  coRenderTrade();

  $('co-scoreboard').innerHTML = state.players.map((p) =>
    '<li><span><span class="co-dot" style="background:' + p.color + '"></span>' + esc(p.name) +
    (p.isCurrent ? ' (turn)' : '') + (p.left ? ' (left)' : '') + '</span>' +
    '<span class="wins">' + p.points + ' pts</span></li>' +
    '<li class="co-detail"><span>Settlements ' + p.settlements + ' &middot; Cities ' + p.cities + ' &middot; Roads ' + p.roads + ' &middot; Knights ' + p.knights + ' &middot; Cards ' + p.cards + '</span>' +
    '<span>' + (p.hasLongestRoad ? 'Longest Road ' : '') + (p.largestArmy ? 'Largest Army ' : '') + (p.vp ? p.vp + ' VP cards' : '') + '</span></li>'
  ).join('');

  $('co-log').innerHTML = state.log.length
    ? state.log.slice().reverse().map((l) => '<li>' + esc(l) + '</li>').join('')
    : '<li>No events yet.</li>';

  const win = $('co-win');
  if (state.phase === 'over') {
    $('co-win-title').textContent = state.winnerName ? state.winnerName.toUpperCase() + ' WINS' : 'GAME OVER';
    $('co-win-reason').textContent = state.winReason || '';
    $('co-win-points').textContent = state.players.map((p) => p.name + ': ' + p.points).join('  |  ');
    win.classList.remove('hidden');
  } else {
    win.classList.add('hidden');
  }
}

socket.on('colonistsState', (state) => {
  coState = state;
  renderColonists();
});
