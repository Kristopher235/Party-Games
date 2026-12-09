// Wits & Bets screens. TV = the question, the sorted guess board with
// odds, and the payouts. Phone = type a number, then bet chips on a guess.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="wb-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const CAT = { general: 'General', sports: 'Sports', entertainment: 'Entertainment', videogames: 'Video Games', music: 'Music', geography: 'Geography', science: 'Science', history: 'History', food: 'Food', all: 'All' };
  // Rank movement vs the standings at the start of this round: green up,
  // red down, grey dash for no change. Null move (round 1) shows nothing.
  function moveChip(s, big) {
    if (!s || s.move === null || s.move === undefined) return '';
    const fs = big ? 'calc(var(--u) * 1.7)' : '15px';
    if (s.move > 0) return '<span style="color:#2fd27a;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span style="color:#ff5b6e;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25bc' + (-s.move) + '</span>';
    return '<span style="color:#b9b3d9;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u2013</span>';
  }
  // Chips gained or lost this round, signed.
  function gainedHtml(s) {
    if (!s.gained) return '';
    return '<em style="color:' + (s.gained > 0 ? '#2fd27a' : '#ff5b6e') + ';font-weight:800">' + (s.gained > 0 ? '+' : '') + s.gained + ' 🪙</em>';
  }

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
    const showMove = v.phase === 'reveal' || v.phase === 'over';
    return v.scores.map((s) => '<div class="wb-row"><span class="rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' + (showMove ? gainedHtml(s) + moveChip(s, true) : '') + '<b>' + s.chips + ' 🪙</b></div>').join('');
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
  // ---------------------------------------------------------------- betting (phone)
  // Tap a guess to select it, then size the bet with the slider (0 to
  // all-in) or a preset. The slider is the [data-form] input
  // name="amount", so Place bet sends { type:'bet', slot, amount }.
  // Selection lives in module state keyed by round; the slider value
  // survives re-renders through PG.render's data-keep, and is reset to 0
  // when a new round starts.
  let selSlot = null, selRound = null;
  function wbChips() {
    const r = document.getElementById('wb-range');
    return r ? Number(r.max) || 0 : 0;
  }
  function wbSyncAmount(val) {
    const chips = wbChips();
    val = Math.max(0, Math.min(chips, Math.round(Number(val) || 0)));
    const r = document.getElementById('wb-range');
    if (r) r.value = val;
    const out = document.getElementById('wb-amt-out');
    if (out) out.textContent = val + ' 🪙';
    const place = document.getElementById('wb-place');
    if (place) place.textContent = val === 0 ? 'Pass — bet nothing' : 'Place bet: ' + val + ' 🪙';
  }
  function wbSelect(slot) {
    selSlot = slot;
    document.querySelectorAll('.wb-betrow[data-slot]').forEach((row) => {
      row.classList.toggle('sel', Number(row.dataset.slot) === slot);
    });
    const row = document.querySelector('.wb-betrow[data-slot="' + slot + '"]');
    const label = document.getElementById('wb-betlabel');
    if (label && row) {
      label.innerHTML = 'Betting on <b>' + esc(row.dataset.value) + '</b> @ ' + row.dataset.odds + ':1';
    }
    const place = document.getElementById('wb-place');
    if (place) { place.dataset.slot = slot; place.disabled = false; }
  }
  document.addEventListener('input', (e) => { if (e.target.id === 'wb-range') wbSyncAmount(e.target.value); });
  document.addEventListener('click', (e) => {
    const preset = e.target.closest && e.target.closest('.wb-preset');
    if (preset) { wbSyncAmount(Math.round(wbChips() * Number(preset.dataset.frac))); return; }
    const row = e.target.closest && e.target.closest('.wb-betrow[data-slot]');
    if (row) wbSelect(Number(row.dataset.slot));
  });

  function phone(el, v, api) {
    const me = v.me || {};
    let wbRoundChanged = false;
    let body = '<div class="wb-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + '</span><span>Chips <b>' + (me.chips || 0) + ' 🪙</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const rank = v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1;
      const win = v.winners && v.winners.length === 1 && v.winners[0] === (api.me && api.me.id);
      body += '<div class="wb-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>You finished #' + rank + ' with ' + (me.chips || 0) + ' chips</p></div>' + statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s, false) + '<b>' + s.chips + ' 🪙</b></div>').join('') +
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
        const chips = me.chips || 0;
        if (selRound !== v.round) { selRound = v.round; selSlot = null; wbRoundChanged = true; }
        if (chips <= 0) {
          body += '<p class="wb-hint">You are out of chips, so you can only watch this round.</p>';
        } else {
          const sel = selSlot !== null && selSlot !== undefined ? v.board[selSlot] : null;
          body += '<p class="wb-hint">Tap a guess to bet on it, then drag the slider to size your bet. Closest without going over takes it.</p>' +
            '<div class="wb-betlist">' + v.board.map((s, i) => {
              const names = s.tooHigh ? '' : s.players.map((p) => esc(p.name)).join(', ');
              const val = s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
              return '<div class="wb-betrow' + (i === selSlot ? ' sel' : '') + '" data-slot="' + i + '" data-value="' + esc(val) + '" data-odds="' + s.odds + '"><div class="wb-bethead"><span class="wb-val">' + val + '</span>' +
                '<span class="wb-odds">' + s.odds + ':1</span></div>' +
                (names ? '<div class="wb-who">' + names + '</div>' : '') + '</div>';
            }).join('') + '</div>' +
            '<div class="wb-betpanel" data-form>' +
            '<div class="wb-betlabel" id="wb-betlabel">' + (sel ? 'Betting on <b>' + esc(sel.tooHigh ? 'All guesses too high' : fmtNum(sel.value)) + '</b> @ ' + sel.odds + ':1' : 'Tap a guess above to bet on it') + '</div>' +
            '<input type="range" min="0" max="' + chips + '" step="1" value="0" id="wb-range" name="amount" data-keep class="wb-range" aria-label="Bet amount">' +
            '<div class="wb-amt-out" id="wb-amt-out">0 🪙</div>' +
            '<div class="wb-presets">' +
            '<button type="button" class="btn btn-ghost wb-preset" data-frac="0">0</button>' +
            '<button type="button" class="btn btn-ghost wb-preset" data-frac="0.25">¼</button>' +
            '<button type="button" class="btn btn-ghost wb-preset" data-frac="0.5">½</button>' +
            '<button type="button" class="btn btn-ghost wb-preset" data-frac="1">All in</button>' +
            '</div>' +
            '<button class="btn btn-primary btn-big btn-block" id="wb-place" data-act="bet" data-slot="' + (selSlot === null || selSlot === undefined ? 0 : selSlot) + '"' + (selSlot === null || selSlot === undefined ? ' disabled' : '') + '>Place bet: 0 🪙</button>' +
            '</div>' +
            '<button class="btn btn-ghost btn-big btn-block wb-pass" data-act="bet" data-amount="0">Pass — bet nothing</button>';
        }
        // The slider survives re-renders (data-keep); a new round resets
        // it to 0, and the readout follows whatever value it holds (see
        // the post-render sync at the end of phone()).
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
    // keep the amount readout and Place button in step with a slider that
    // survived a re-render; a new round resets the slider to 0
    const r = el.querySelector('#wb-range');
    if (r) {
      if (wbRoundChanged) r.value = 0;
      wbSyncAmount(r.value);
    }
  }

  PG.register('witsbets', { art, tv, phone, mood: 'quirky' });
})();
