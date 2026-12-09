// Wits & Bets screens. TV = the question, the sorted guess board with
// odds, and the payouts. Phone = type a number, then bet chips on a guess.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="wb-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const CAT = { general: 'General', sports: 'Sports', entertainment: 'Entertainment', videogames: 'Video Games', music: 'Music', geography: 'Geography', science: 'Science', history: 'History', food: 'Food', all: 'All' };

  function art() {
    return '<div class="wb-art"><span>🎲</span></div>';
  }

  // 2,147,483,647 reads better with commas; 3.14159 keeps its decimals.
  function fmtNum(n) {
    if (n === null || n === undefined) return '';
    if (typeof n !== 'number' || !isFinite(n)) return String(n);
    return n.toLocaleString('en-US', { maximumFractionDigits: 6 });
  }
  function fmtUnit(q) {
    return q && q.unit ? ' <span class="wb-unit">(' + esc(q.unit) + ')</span>' : '';
  }

  // Per-player progress row: done ones pop up with a green check.
  function progRow(v, doneIds) {
    if (!v.scores || !v.scores.length) return '';
    const done = new Set(doneIds || []);
    return '<div class="wb-prog-row">' + v.scores.map((s) =>
      '<div class="wb-prog-p' + (done.has(s.id) ? ' done' : '') + '">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span></div>').join('') + '</div>';
  }

  function scoreRows(v) {
    return v.scores.map((s, i) => '<div class="wb-row"><span class="rk">' + (i + 1) + '</span>' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span><b>' + s.chips + ' 🪙</b></div>').join('');
  }

  // The sorted guess board. winnerIdx highlights the winning slot at reveal.
  // compact: smaller rows for the phone.
  function boardHtml(v, winnerIdx, compact) {
    if (!v.board || !v.board.length) return '';
    return '<div class="wb-board' + (compact ? ' compact' : '') + '">' + v.board.map((s, i) => {
      const win = winnerIdx !== null && winnerIdx !== undefined && winnerIdx === i;
      const names = s.tooHigh ? '' : s.players.map((p) => esc(p.name)).join(', ');
      const val = s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
      return '<div class="wb-slot' + (win ? ' win' : '') + '">' +
        '<span class="wb-val">' + val + '</span>' +
        (names ? '<span class="wb-who">' + names + '</span>' : '') +
        '<span class="wb-odds">' + s.odds + ':1</span></div>';
    }).join('') + '</div>';
  }

  function payoutRows(v) {
    const rows = (v.scores || []).map((s) => {
      const d = (v.deltas || {})[s.id] || 0;
      const p = (v.payouts || []).find((x) => x.id === s.id);
      const txt = d > 0 ? '+' + d + ' 🪙' : d < 0 ? d + ' 🪙' : '—';
      const note = p ? 'bet ' + p.amount + ' @ ' + p.odds + ':1' : '';
      return '<div class="wb-rrow ' + (d > 0 ? 'yes' : d < 0 ? 'no' : '') + '">' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' +
        '<span class="wb-note">' + note + '</span><b>' + txt + '</b></div>';
    }).join('');
    return '<div class="wb-res">' + rows + '</div>';
  }

  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  function recapHtml(v) {
    if (!v.history || !v.history.length) return '';
    return '<div class="wb-recap"><div class="wb-k">Round by round</div>' + v.history.map((h) => {
      const win = h.board && h.winnerSlot != null ? h.board[h.winnerSlot] : null;
      const winTxt = win ? (win.tooHigh ? 'too high' : fmtNum(win.value)) : '';
      return '<div class="wb-recap-row"><span class="rk">R' + h.round + '</span><span class="qq">' + esc(h.q || '') + '</span>' +
        '<span class="aa">' + fmtNum(h.answer) + '</span><span class="ct">winning guess ' + winTxt + '</span></div>';
    }).join('') + '</div>';
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.scores.find((s) => s.id === v.winners[0]) : null;
    const me = api.me && v.scores.find((s) => s.id === api.me.id);
    return '<div class="wb-tv over"><div class="wb-over">' +
      '<div class="wb-k">Game over</div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
      (me ? '<div class="wb-over-sub">You finished with ' + me.chips + ' chips</div>' : '') +
      '<div class="wb-scoreboard">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
      recapHtml(v) +
      (api.isController ? '<div class="wb-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  function tv(el, v, api) {
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    if (api.prev && api.prev.phase !== v.phase) {
      if (v.phase === 'bet') api.sfx('dice');
      else if (v.phase === 'reveal') api.sfx('reveal');
    }
    let head = '', main = '', ctl = '';
    if (v.phase === 'guess') {
      head = '<div class="wb-k">Round ' + v.round + ' of ' + v.rounds + ' · ' + esc(CAT[v.q ? v.q.category : 'all'] || 'Trivia') + '</div>' +
        '<div class="wb-q">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      main = '<div class="wb-sub">Type your number on your phone. Any number goes, decimals too.</div>' +
        '<div class="wb-prog"><b>' + v.guessedCount + '</b> of ' + v.totalPlayers + ' guessed</div>' + progRow(v, (v.guesses || []).map((g) => g.id)) + timer(v);
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show the board ›</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="skip">Skip question ›</button>' : '';
    } else if (v.phase === 'bet') {
      head = '<div class="wb-k">Round ' + v.round + ' of ' + v.rounds + '</div>' +
        '<div class="wb-q small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      main = '<div class="wb-sub">Bet on the guess closest to the true answer — without going over.</div>' +
        boardHtml(v, null, false) +
        '<div class="wb-prog"><b>' + (v.betDone || []).length + '</b> of ' + v.totalPlayers + ' bets in</div>' + progRow(v, v.betDone) + timer(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Reveal the answer ›</button>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="wb-k">Round ' + v.round + ' of ' + v.rounds + '</div>' +
        '<div class="wb-q small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>' +
        '<div class="wb-answer">The answer is <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</div>';
      main = boardHtml(v, v.winnerSlot, false) + payoutRows(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (v.round >= v.rounds ? 'See the final scores ›' : 'Next question ›') + '</button>' : '';
    }
    api.render(el, '<div class="wb-tv"><main class="wb-main"><div class="wb-head">' + head + '</div><div class="wb-dev">' + main + '</div></main>' +
      '<aside class="wb-side"><div class="wb-side-h"><span class="wb-k">Round ' + v.round + ' / ' + v.rounds + '</span></div>' +
      '<div class="wb-rows">' + scoreRows(v) + '</div><div class="wb-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function betButtons(v, slot) {
    const me = v.me || {};
    const chips = me.chips || 0;
    if (chips <= 0) return '<p class="wb-hint">You are out of chips, so you can only watch this round.</p>';
    const amounts = [1, 2, 5, 10].filter((a) => a <= chips);
    let html = '<div class="wb-amounts">' + amounts.map((a) =>
      '<button class="btn btn-primary wb-amt" data-act="bet" data-slot="' + slot + '" data-amount="' + a + '">' + a + ' 🪙</button>').join('') + '</div>';
    if (amounts.indexOf(chips) === -1) {
      html += '<button class="btn btn-ghost btn-big btn-block wb-allin" data-act="bet" data-slot="' + slot + '" data-amount="' + chips + '">All in (' + chips + ' 🪙)</button>';
    }
    return html;
  }

  function phone(el, v, api) {
    const me = v.me || {};
    let body = '<div class="wb-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + '</span><span>Chips <b>' + (me.chips || 0) + ' 🪙</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const rank = v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1;
      const win = v.winners && v.winners.length === 1 && v.winners[0] === (api.me && api.me.id);
      body += '<div class="wb-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>You finished #' + rank + ' with ' + (me.chips || 0) + ' chips</p></div>' + statsHtml(v) +
        v.scores.map((s) => '<div class="player-row">' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span><b>' + s.chips + ' 🪙</b></div>').join('') +
        (v.history && v.history.length ? '<details class="wb-recap-det"><summary>Round by round</summary>' + recapHtml(v) + '</details>' : '') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'guess') {
      body += '<div class="wb-role"><span>' + esc(CAT[v.q ? v.q.category : 'all'] || 'Trivia') + '</span></div>' +
        '<div class="wb-qcard">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      if (me.guessed) {
        body += '<div class="wb-pcard"><div class="big">Locked in: ' + fmtNum(me.guess) + '</div><p>Waiting for everyone else…</p></div>';
      } else {
        body += '<form class="wb-form" data-act="guess" data-clear>' +
          '<input class="input" type="number" step="any" name="value" inputmode="decimal" placeholder="Your number" autocomplete="off" required>' +
          '<button class="btn btn-primary" type="submit">Lock in</button></form>' +
          '<p class="wb-hint">First guess locks in. Any number goes, decimals too.</p>';
      }
      body += '<div class="wb-prog">' + v.guessedCount + ' of ' + v.totalPlayers + ' guessed</div>' + progRow(v, (v.guesses || []).map((g) => g.id)) +
        (api.isController ? '<div class="wb-host"><button class="btn btn-ghost btn-block" data-act="skip">Skip question</button><button class="btn btn-ghost btn-block" data-act="next">Show the board</button></div>' : '');
    } else if (v.phase === 'bet') {
      body += '<div class="wb-role"><span>Place your bet</span></div>' +
        '<div class="wb-qcard small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      if (me.bet) {
        const slot = me.bet.slot === null || me.bet.slot === undefined ? null : v.board[me.bet.slot];
        const what = me.bet.amount === 0 ? 'You passed this round.'
          : 'You bet <b>' + me.bet.amount + ' 🪙</b> on <b>' + (slot ? (slot.tooHigh ? 'all guesses too high' : fmtNum(slot.value)) + ' @ ' + slot.odds + ':1' : '') + '</b>.';
        body += '<div class="wb-pcard"><div class="big">Bet locked in</div><p>' + what + '</p></div>';
      } else {
        body += '<p class="wb-hint">Tap a chip amount under the guess you think wins. Closest without going over takes it.</p>' +
          '<div class="wb-betlist">' + v.board.map((s, i) => {
            const names = s.tooHigh ? '' : s.players.map((p) => esc(p.name)).join(', ');
            return '<div class="wb-betrow"><div class="wb-bethead"><span class="wb-val">' + (s.tooHigh ? 'All guesses too high' : fmtNum(s.value)) + '</span>' +
              '<span class="wb-odds">' + s.odds + ':1</span></div>' +
              (names ? '<div class="wb-who">' + names + '</div>' : '') +
              betButtons(v, i) + '</div>';
          }).join('') + '</div>' +
          '<button class="btn btn-ghost btn-big btn-block wb-pass" data-act="bet" data-amount="0">Pass — bet nothing</button>';
      }
      body += '<div class="wb-prog">' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</div>' + progRow(v, v.betDone) +
        (api.isController ? '<div class="wb-host"><button class="btn btn-ghost btn-block" data-act="next">Reveal the answer</button></div>' : '');
    } else if (v.phase === 'reveal') {
      const d = me.delta === null || me.delta === undefined ? 0 : me.delta;
      const verdict = me.bet && me.bet.amount > 0
        ? (d > 0 ? '✓ You won ' + d + ' chips!' : d < 0 ? '✗ You lost ' + (-d) + ' chips' : 'No bet, no change')
        : 'You did not bet this round';
      body += '<div class="wb-pcard"><div class="big">' + verdict + '</div>' +
        '<p>The answer was <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</p></div>' +
        boardHtml(v, v.winnerSlot, true) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block wb-next" data-act="next">' + (v.round >= v.rounds ? 'See the final scores' : 'Next question') + '</button>' : '');
    }
    api.render(el, '<div class="wb-ph">' + body + '</div>');
  }

  PG.register('witsbets', { art, tv, phone, mood: 'quirky' });
})();
