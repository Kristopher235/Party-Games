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
    const fs = big ? 'calc(var(--u) * 1.4)' : '15px';
    if (s.move > 0) return '<span style="color:#2fd27a;font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span style="color:#ff5b6e;font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u25bc' + (-s.move) + '</span>';
    return '<span style="color:#b9b3d9;font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u2013</span>';
  }
  // Chips gained or lost this round, signed. (No 🪙 here: the chips column
  // in the same row already carries it, and the extra glyph squeezes the
  // name to nothing on the side leaderboard.)
  function gainedHtml(s) {
    if (!s.gained) return '';
    return '<em style="color:' + (s.gained > 0 ? '#2fd27a' : '#ff5b6e') + ';font-weight:800">' + (s.gained > 0 ? '+' : '') + s.gained + '</em>';
  }

  function art() {
    return '<div class="wb-art"><svg viewBox="0 0 120 120" width="100%" role="img" aria-label="Wits and Bets"><g transform="rotate(-14 38 64)"><rect x="8" y="34" width="56" height="56" rx="11" fill="#fff" stroke="#14532d" stroke-width="4"/><circle cx="24" cy="50" r="5" fill="#14532d"/><circle cx="48" cy="50" r="5" fill="#14532d"/><circle cx="36" cy="62" r="5" fill="#14532d"/><circle cx="24" cy="76" r="5" fill="#14532d"/><circle cx="48" cy="76" r="5" fill="#14532d"/></g><g transform="rotate(12 82 52)"><rect x="56" y="22" width="52" height="52" rx="10" fill="#ffd54a" stroke="#7a5b00" stroke-width="4"/><circle cx="72" cy="38" r="5" fill="#7a5b00"/><circle cx="92" cy="58" r="5" fill="#7a5b00"/><circle cx="82" cy="48" r="5" fill="#7a5b00"/></g></svg></div>';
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
      '<div class="wb-prog-p' + (done.has(s.id) ? ' done' : '') + '">' + PG.avatar(s) + '<span class="wb-prog-nm">' + esc(s.name) + '</span></div>').join('') + '</div>';
  }

  function scoreRows(v) {
    const showMove = v.phase === 'reveal' || v.phase === 'over';
    return v.scores.map((s) => '<div class="wb-row' + (showMove ? ' mv' : '') + '"><span class="rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' + (showMove ? gainedHtml(s) + moveChip(s, true) : '') + '<b>' + s.chips + ' 🪙</b></div>').join('');
  }

  // The sorted guess board. winnerIdx highlights the winning slot at reveal.
  // compact: smaller rows for the phone. many: even smaller rows when the
  // board is wide (up to 13 slots with 12 players), so it fits the TV.
  // Casino chips stacked on a spot, one per bet, in the bettor's color with the amount on it.
  function chipStack(v, i) {
    const cs = (v.chips || []).filter((c) => c.slot === i);
    if (!cs.length) return '';
    return '<span class="wb-chips">' + cs.map((c) => '<i class="wb-chip" style="--cc:' + (c.color || '#d33') + '" title="' + esc(c.name) + ' bet ' + c.amount + '">' +
      '<b>' + c.amount + '</b><small>' + esc(c.name) + '</small></i>').join('') + '</span>';
  }
  function boardHtml(v, winnerIdx, compact) {
    if (!v.board || !v.board.length) return '';
    const many = v.board.length > 8;
    return '<div class="wb-board' + (compact ? ' compact' : '') + (many ? ' many' : '') + '">' + v.board.map((s, i) => {
      const win = winnerIdx !== null && winnerIdx !== undefined && winnerIdx === i;
      const names = s.tooHigh ? '' : s.players.map((p) => esc(p.name)).join(', ');
      const val = s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
      return '<div class="wb-slot' + (win ? ' win' : '') + '">' +
        '<span class="wb-val">' + val + '</span>' +
        (names ? '<span class="wb-who">' + names + '</span>' : '') +
        '<span class="wb-odds">' + s.odds + ':1</span>' + chipStack(v, i) + '</div>';
    }).join('') + '</div>';
  }

  // One line per placement (winners AND losers), naming the stake and
  // what it paid or cost so the delta can be derived from the note:
  // "99 @ 3:1 · bet 10 → won 40 (+30)" or "99 @ 3:1 · bet 10 → lost 10".
  // In many/duo mode the note shortens to "<value> @ <odds>:1 · +<net>".
  function payoutRows(v) {
    const many = (v.scores || []).length > 8;
    // 5-8 players: two columns (without the compact sizing) so the payouts
    // fit under the board at 1080p instead of scrolling off the TV.
    const duo = !many && (v.scores || []).length > 4;
    const slotVal = (slot) => slot === null || slot === undefined ? '?' :
      (v.board[slot] && v.board[slot].tooHigh) ? 'Too high' : fmtNum(v.board[slot] ? v.board[slot].value : null);
    const rows = (v.scores || []).map((s) => {
      const d = (v.deltas || {})[s.id] || 0;
      const pls = (v.payouts || []).filter((x) => x.id === s.id);
      const txt = d > 0 ? '+' + d + ' 🪙' : d < 0 ? d + ' 🪙' : '—';
      let note;
      if (many || duo) {
        note = pls.map((p) => slotVal(p.slot) + ' @ ' + p.odds + ':1 · ' + (p.net >= 0 ? '+' : '') + p.net).join(' · ');
      } else {
        note = pls.map((p) => {
          if (p.won > 0) return slotVal(p.slot) + ' @ ' + p.odds + ':1 · bet ' + p.amount + ' → won ' + p.won + ' (+' + (p.won - p.amount) + ')';
          return slotVal(p.slot) + ' @ ' + p.odds + ':1 · bet ' + p.amount + ' → lost ' + p.amount;
        }).join(' · ');
      }
      if ((v.exactPids || []).includes(s.id)) note += (note ? ' · ' : '') + ((many || duo) ? '✍️ +' + (v.exactBonus || 25) : '✍️ guessed it exactly +' + (v.exactBonus || 25));
      else if ((v.bonusPids || []).includes(s.id)) note += (note ? ' · ' : '') + ((many || duo) ? '✍️ +' + (v.authorBonus || 10) : '✍️ wrote the winner +' + (v.authorBonus || 10));
      return '<div class="wb-rrow ' + (d > 0 ? 'yes' : d < 0 ? 'no' : '') + '">' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' +
        '<span class="wb-note">' + note + '</span><b>' + txt + '</b></div>';
    }).join('');
    return '<div class="wb-res' + (many ? ' many' : duo ? ' duo' : '') + '">' + rows + '</div>';
  }

  // Why that guess won: closest without going over; an over guess can
  // never win even if nearer; exact guesses and the too-high slot get
  // their own line. Derived from v.board + v.answer; no engine change.
  function winnerWhy(v) {
    if (v.winnerSlot === null || v.winnerSlot === undefined || !v.board || !v.board.length) return '';
    const win = v.board[v.winnerSlot];
    const ans = v.answer;
    if (win.tooHigh) return 'Every guess was over ' + fmtNum(ans) + ', so “All guesses too high” wins.';
    if (win.value === ans) {
      const who = (win.players || []).map((p) => esc(p.name)).join(' & ') || 'Someone';
      return '<b>' + who + '</b> guessed it exactly!';
    }
    let over = null;
    v.board.forEach((s) => { if (!s.tooHigh && s.value > ans && (over === null || s.value < over)) over = s.value; });
    let txt = '<b>' + fmtNum(win.value) + '</b> wins — closest without going over.';
    if (over !== null) txt += ' <b>' + fmtNum(over) + '</b> was nearer but over, so it could not win.';
    return txt;
  }

  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.scores.find((s) => s.id === v.winners[0]) : null;
    const me = api.me && v.scores.find((s) => s.id === api.me.id);
    const many = (v.scores || []).length > 8;
    return '<div class="wb-tv over' + (many ? ' many' : '') + '"><div class="wb-over">' +
      '<div class="wb-k">Game over</div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
      (me ? '<div class="wb-over-sub">You finished with ' + me.chips + ' chips</div>' : '') +
      '<div class="wb-scoreboard' + (many ? ' many' : '') + '">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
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
      main = '<div class="wb-sub">Type your number on your phone. Closest without going over wins — a guess over the answer can never win. If your guess wins, you get +10 🪙 — +25 if it\u2019s exact.</div>' +
        '<div class="wb-prog"><b>' + v.guessedCount + '</b> of ' + v.totalPlayers + ' guessed</div>' + progRow(v, (v.guesses || []).map((g) => g.id)) + timer(v);
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show the board ›</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="skip">Skip question ›</button>' : '';
    } else if (v.phase === 'bet') {
      head = '<div class="wb-k">Round ' + v.round + ' of ' + v.rounds + '</div>' +
        '<div class="wb-q small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      main = '<div class="wb-sub">Bet on any guess — yours or someone else’s. Closest without going over wins. Middle pays 2-to-1, edges pay up to 6-to-1.</div>' +
        boardHtml(v, null, false) +
        '<div class="wb-footnote">“All guesses too high” wins if every guess is over the answer · pays 6:1 · no author bonus. “Pays 3:1” means your stake back + 3× your stake.</div>' +
        '<div class="wb-prog"><b>' + (v.betDone || []).length + '</b> of ' + v.totalPlayers + ' bets in</div>' + progRow(v, v.betDone) + timer(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Reveal the answer ›</button>' : '';

    } else if (v.phase === 'reveal') {
      head = '<div class="wb-k">Round ' + v.round + ' of ' + v.rounds + '</div>' +
        '<div class="wb-q small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>' +
        '<div class="wb-answer">The answer is <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</div>' +
        '<div class="wb-why">' + winnerWhy(v) + '</div>';
      main = boardHtml(v, v.winnerSlot, false) + payoutRows(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (v.round >= v.rounds ? 'See the final scores ›' : 'Next question ›') + '</button>' : '';
    }
    api.render(el, '<div class="wb-tv' + (((v.board && v.board.length > 8) || (v.scores && v.scores.length > 8)) ? ' many' : '') + '"><main class="wb-main"><div class="wb-head">' + head + '</div><div class="wb-dev">' + main + '</div></main>' +
      '<aside class="wb-side"><div class="wb-side-h"><span class="wb-k">Round ' + v.round + ' / ' + v.rounds + '</span></div>' +
      '<div class="wb-rows">' + scoreRows(v) + '</div><div class="wb-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  // ---------------------------------------------------------------- betting (phone)
  // One bet per round, on ONE guess slot, for a fixed amount: 1, 2, 5,
  // 10, or all-in (your whole stack). Tap a guess to pick it, tap an
  // amount button to set the stake. The hidden [data-form] input
  // name="placements" carries the bet as JSON, so Place bet sends
  // { type:'bet', placements:[{slot,amount}] }.
  // Selection lives in module state keyed by round and is reset when a
  // new round starts. selChange re-opens the form from the locked-in
  // card; selPlaced consumes it once the new bet is sent.
  let selSlot = null, selAmount = 0, selRound = null, selStack = 0, selOwn = 0;
  let selChange = false, selPlaced = false, lastBet = null;
  let lastEl = null, lastV = null, lastApi = null;
  // The bet for the server: one placement, or none (a pass).
  function wbPlacements() {
    if (selSlot === null || selSlot === undefined || selAmount <= 0) return [];
    return [{ slot: selSlot, amount: selAmount }];
  }
  function wbSlotLabel(v, slot) {
    const s = (v.board || [])[slot];
    if (!s) return String(slot);
    return s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
  }
  // The bet line, shown above Place and on the locked-in card:
  // "Bet 10 on 3,776 · pays 3:1 · win 40 (10 back + 30 profit) ·
  // Lose → −10". Win is the total received (stake + profit); the profit
  // is spelled out so the math is checkable. When any of the stake is
  // borrowed, the line says so: "· 6 on credit".
  function wbBetLine(v, slot, amount, credit) {
    const s = (v.board || [])[slot];
    if (!s) return '';
    const total = amount * (1 + s.odds);
    const profit = amount * s.odds;
    return 'Bet ' + amount + ' on ' + wbSlotLabel(v, slot) + ' · pays ' + s.odds + ':1 · win ' + total +
      ' (' + amount + ' back + ' + profit + ' profit) · Lose → −' + amount +
      (credit > 0 ? ' · ' + credit + ' on credit' : '');
  }
  function wbSyncBetUI() {
    document.querySelectorAll('.wb-betrow[data-slot]').forEach((row) => {
      row.classList.toggle('sel', selSlot === Number(row.dataset.slot));
    });
    // Amount buttons: the fixed amounts up to the stack, plus All-in.
    // A button over the stack is disabled, so it can never be tapped.
    // The stack is never below 10 — a broke player can always bet 10
    // on credit — so the 1 / 2 / 5 / 10 buttons are always live.
    document.querySelectorAll('.wb-amtbtn').forEach((btn) => {
      const a = btn.dataset.allin ? selStack : Number(btn.dataset.amount);
      btn.disabled = selStack <= 0 || a <= 0 || a > selStack;
      btn.classList.toggle('sel', selAmount === a && a > 0);
      if (btn.dataset.allin) btn.textContent = 'All-in (' + selStack + ' 🪙)' + (selOwn < 10 ? ' on credit' : '');
    });
    const sum = document.getElementById('wb-betsum');
    if (sum) {
      if (selSlot === null || selAmount <= 0) {
        // No bet picked yet. At or below 0, say what you CAN still do:
        // you can always bet up to 10 on credit.
        sum.innerHTML = selOwn < 10
          ? '<div>You\u2019re at ' + selOwn + ' chips — you can bet up to 10 on credit. Lose and you go below zero.</div>'
          : '';
      } else {
        const credit = Math.max(0, selAmount - selOwn);
        sum.innerHTML = '<div>' + esc(wbBetLine(lastV, selSlot, selAmount, credit)) + '</div>' +
          '<div>' + selAmount + ' 🪙 at risk' + (credit > 0 ? ' · ' + credit + ' 🪙 on credit' : '') + ' · ' + Math.max(0, selOwn - selAmount) + ' 🪙 kept safe</div>';
      }
    }
    const hidden = document.getElementById('wb-placements');
    if (hidden) hidden.value = JSON.stringify(wbPlacements());
    const place = document.getElementById('wb-place');
    if (place) {
      const ready = selSlot !== null && selAmount > 0;
      place.disabled = !ready;
      place.textContent = ready ? 'Place bet: ' + selAmount + ' 🪙 on ' + wbSlotLabel(lastV, selSlot)
        : selSlot === null ? 'Tap a guess to bet on it' : 'Pick an amount';
    }
  }
  function wbSelectSlot(slot) {
    selSlot = (selSlot === slot) ? null : slot;
    if (selSlot === null) selAmount = 0;
    wbSyncBetUI();
  }
  document.addEventListener('click', (e) => {
    const amt = e.target.closest && e.target.closest('.wb-amtbtn');
    if (amt) {
      selAmount = amt.dataset.allin ? selStack : Number(amt.dataset.amount) || 0;
      wbSyncBetUI();
      return;
    }
    // Change bet re-opens the form with the current bet restored; the
    // engine refund/replace in the bet action handles the rest.
    if (e.target.closest && e.target.closest('#wb-change')) {
      selChange = true;
      selPlaced = false;
      selSlot = null;
      selAmount = 0;
      if (lastBet && lastBet.length) {
        selSlot = lastBet[0].slot;
        selAmount = lastBet[0].amount || 0;
      }
      if (lastEl && lastV && lastApi) phone(lastEl, lastV, lastApi);
      return;
    }
    // Place / Pass send the bet; once the new view arrives the
    // locked-in card shows again (selPlaced consumes selChange).
    if (e.target.closest && (e.target.closest('#wb-place') || e.target.closest('.wb-pass'))) {
      selPlaced = true;
      selChange = false;
      return;
    }
    const row = e.target.closest && e.target.closest('.wb-betrow[data-slot]');
    if (row) wbSelectSlot(Number(row.dataset.slot));
  });

  function phone(el, v, api) {
    const me = v.me || {};
    lastEl = el; lastV = v; lastApi = api;
    let body = '<div class="wb-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + '</span><span>Chips <b>' + (me.chips || 0) + ' 🪙</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const rank = v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1;
      const win = v.winners && v.winners.length === 1 && v.winners[0] === (api.me && api.me.id);
      body += '<div class="wb-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>You finished #' + rank + ' with ' + (me.chips || 0) + ' chips</p></div>' + statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s, false) + '<b>' + s.chips + ' 🪙</b></div>').join('') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'guess') {
      body += '<div class="wb-role"><span>' + esc(CAT[v.q ? v.q.category : 'all'] || 'Trivia') + '</span></div>' +
        '<div class="wb-qcard">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      if (me.guessed) {
        body += '<div class="wb-pcard"><div class="big">Locked in: ' + fmtNum(me.guess) + '</div><p>If it is the closest without going over, you get +10 🪙 — +25 if it\u2019s exact. Waiting for everyone else…</p></div>';
      } else {
        body += '<form class="wb-form" data-act="guess" data-clear>' +
          '<input class="input" type="number" step="any" name="value" inputmode="decimal" placeholder="Your number" autocomplete="off" required>' +
          '<button class="btn btn-primary" type="submit">Lock in</button></form>' +
          '<p class="wb-hint">First guess locks in. Any number goes, decimals too. Closest without going over wins — and if your guess wins, you get +10 🪙 even if nobody bets on it. Guess it exactly and it\u2019s +25.</p>';
      }
      body += '<div class="wb-prog">' + v.guessedCount + ' of ' + v.totalPlayers + ' guessed</div>' + progRow(v, (v.guesses || []).map((g) => g.id)) +
        (api.isController ? '<div class="wb-host"><button class="btn btn-ghost btn-block" data-act="skip">Skip question</button><button class="btn btn-ghost btn-block" data-act="next">Show the board</button></div>' : '');
    } else if (v.phase === 'bet') {
      if (selRound !== v.round) { selRound = v.round; selSlot = null; selAmount = 0; selChange = false; selPlaced = false; }
      // me.maxExtra already counts the stake on the bet being changed,
      // so a re-bet can risk the full stack again. selOwn is the balance
      // before this round's bet went on — the stake comes back first on
      // a re-bet, so it counts as yours, not credit.
      selStack = (me.maxExtra === undefined || me.maxExtra === null) ? 0 : me.maxExtra;
      selOwn = (me.chips || 0) + (me.bet ? (me.bet.amount || 0) : 0);
      body += '<div class="wb-role"><span>Place your bet</span></div>' +
        '<div class="wb-qcard small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      if (me.bet && !(selChange && !selPlaced)) {
        selChange = false; selPlaced = false;
        lastBet = (me.bet.placements || []).slice();
        const pls = me.bet.placements || [];
        let what;
        if (!pls.length) what = 'You passed this round.';
        else {
          const pl = pls[0];
          const credit = Math.max(0, pl.amount - selOwn);
          what = esc(wbBetLine(v, pl.slot, pl.amount, credit)) + '<br>' + pl.amount + ' 🪙 of your chips are on the table until the reveal.';
        }
        body += '<div class="wb-pcard"><div class="big">Bet locked in</div><p>' + what + '</p>' +
          (pls.length ? '<button class="btn btn-ghost" id="wb-change" type="button">Change bet</button>' : '') + '</div>';
      } else {
        // One bet, on one guess, for a fixed amount: 1, 2, 5, 10, or
        // all-in. Tap a guess to pick it, tap an amount, and the line
        // above Place spells out what you stand to win and lose. At or
        // below 0 you bet on credit: up to 10, and a loss puts you
        // further below zero. "Pays 3:1" means your stake back + 3×
        // your stake as profit.
        body +=
          '<p class="wb-hint wb-hint-sm">You have <b>' + selOwn + ' chips</b>. Tap a guess, pick a chip, place it.' + (selOwn < 10 ? ' You can bet up to 10 on credit.' : '') + '</p>' +
          '<div class="wb-betlist">' + v.board.map((s, i) => {
            const names = s.tooHigh ? '' : s.players.map((p) => esc(p.name)).join(', ');
            const val = s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
            return '<div class="wb-betrow' + (selSlot === i ? ' sel' : '') + '" data-slot="' + i + '" data-value="' + esc(val) + '" data-odds="' + s.odds + '"><div class="wb-bethead"><span class="wb-val">' + val + '</span>' +
              '<span class="wb-odds">' + s.odds + ':1</span></div>' +
              (names ? '<div class="wb-who">' + names + '</div>' : '') + '</div>';
          }).join('') + '</div>' +
          '<div class="wb-betpanel" data-form>' +
          '<input type="hidden" id="wb-placements" name="placements" value="' + esc(JSON.stringify(wbPlacements())) + '">' +
          '' +
          '<div class="wb-amounts">' +
          '<button type="button" class="btn btn-ghost wb-amtbtn" data-amount="1">1</button>' +
          '<button type="button" class="btn btn-ghost wb-amtbtn" data-amount="2">2</button>' +
          '<button type="button" class="btn btn-ghost wb-amtbtn" data-amount="5">5</button>' +
          '<button type="button" class="btn btn-ghost wb-amtbtn" data-amount="10">10</button>' +
          '<button type="button" class="btn btn-ghost wb-amtbtn" data-allin="1">All-in</button>' +
          '</div>' +
          '<div class="wb-betsum" id="wb-betsum"></div>' +
          '<button class="btn btn-primary btn-big btn-block" id="wb-place" data-act="bet" disabled>Tap a guess to bet on it</button>' +
          '</div>' +
          // Pass sits OUTSIDE the [data-form] panel on purpose: the
          // core's payloadOf only collects inputs from the closest
          // [data-form] ancestor, so Pass sends { type:'bet' } with no
          // placements — an empty bet — even with a guess selected.
          '<button class="btn btn-ghost btn-big btn-block wb-pass" data-act="bet">Pass — bet nothing</button>';
      }
      body += '<div class="wb-prog">' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</div>' + progRow(v, v.betDone) +
        (api.isController ? '<div class="wb-host"><button class="btn btn-ghost btn-block" data-act="next">Reveal the answer</button></div>' : '');

    } else if (v.phase === 'reveal') {
      const d = me.delta === null || me.delta === undefined ? 0 : me.delta;
      const pls = ((me.bet && me.bet.placements) || []).filter((pl) => (pl.amount || 0) > 0);
      const placedBet = pls.length > 0;
      // Title from the delta, but never "No bet, no change" for a bet
      // placed and never "You did not bet" when the delta is nonzero:
      // the breakdown lines below say what actually happened.
      let title;
      if (d > 0) title = '✓ You won ' + d + ' chips!';
      else if (d < 0) title = '✗ You lost ' + (-d) + ' chips';
      else if (placedBet) title = 'Even round — no change overall';
      else title = 'No bet, no change';
      // One breakdown line per bet, built from the payout: a win shows
      // the total received and the profit, a loss shows the stake gone.
      const lines = pls.map((pl) => {
        const slot = (v.board || [])[pl.slot];
        const val = slot ? (slot.tooHigh ? 'All guesses too high' : fmtNum(slot.value)) : '?';
        const o = slot ? slot.odds : 0;
        if (pl.slot === v.winnerSlot) {
          const total = pl.amount * (1 + o);
          const profit = pl.amount * o;
          return val + ' @ ' + o + ':1 · bet ' + pl.amount + ' → won ' + total + ' (+' + profit + ')';
        }
        return val + ' @ ' + o + ':1 · bet ' + pl.amount + ' → lost ' + pl.amount;
      });
      const bonus = (v.exactPids || []).includes(api.me && api.me.id)
        ? '<div>✍️ You guessed it exactly: +' + (v.exactBonus || 25) + '</div>'
        : (v.bonusPids || []).includes(api.me && api.me.id)
          ? '<div>✍️ You wrote the winning guess: +' + (v.authorBonus || 10) + '</div>' : '';
      body += '<div class="wb-pcard"><div class="big">' + title + '</div>' +
        (lines.length ? '<div class="wb-breakdown">' + lines.map((l) => '<div>' + esc(l) + '</div>').join('') + bonus + '</div>' : bonus) +
        '<p>The answer was <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</p></div>' +
        boardHtml(v, v.winnerSlot, true) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block wb-next" data-act="next">' + (v.round >= v.rounds ? 'See the final scores' : 'Next question') + '</button>' : '');
    }
    api.render(el, '<div class="wb-ph">' + body + '</div>');
    // Keep the selected row, amount buttons, summary box and Place
    // button in step with module state after a re-render.
    if (el.querySelector('.wb-betpanel')) wbSyncBetUI();
  }

  PG.register('witsbets', { art, tv, phone, mood: 'quirky' });
})();
