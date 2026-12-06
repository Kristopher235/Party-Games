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
  if (game === 'codenames') showView('view-codenames');
  if (game === 'chameleon') showView('view-chameleon');
  renderTeams();
});

document.querySelectorAll('.game-card.playable').forEach((card) => {
  card.addEventListener('click', () => {
    if (!isHost) return;
    socket.emit('selectGame', { game: card.dataset.game });
  });
});

socket.on('gameStarted', ({ game }) => {
  if (game === 'codenames') showView('view-codenames');
  if (game === 'chameleon') showView('view-chameleon');
});
socket.on('gameError', ({ message }) => { $('lobby-error').textContent = message; });
socket.on('backToLobby', () => {
  myTeam = null; amSpymaster = false; cnState = null; chState = null;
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
