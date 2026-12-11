// Wits & Bets screens. TV = a casino felt table: the question up top, then
// the betting mat (one spot per guess, smallest to largest, with its odds)
// where chips drop in as people bet. At the reveal the winning spot lights
// up, losing chips are swept off and the winners count up their payout.
// Phone = type a number, then pick a spot and a chip, all on one screen.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="wb-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const nowOf = (api) => (api && typeof api.now === 'function' ? api.now() : Date.now());
  const CAT = { general: 'General', sports: 'Sports', entertainment: 'Entertainment', videogames: 'Video Games', music: 'Music', geography: 'Geography', science: 'Science', history: 'History', food: 'Food', all: 'All' };
  const AMOUNTS = [1, 2, 5, 10];
  // How long the TV keeps the old chip counts at the reveal, so the
  // leaderboard counts up after the chips have settled on the mat.
  const HOLD_MS = 2400;

  // Rank movement vs the standings at the start of this round.
  function moveChip(s) {
    if (!s || s.move === null || s.move === undefined) return '';
    if (s.move > 0) return '<span class="wb-mv up">▲' + s.move + '</span>';
    if (s.move < 0) return '<span class="wb-mv down">▼' + (-s.move) + '</span>';
    return '<span class="wb-mv same">–</span>';
  }
  function gainedHtml(s) {
    if (!s.gained) return '';
    return '<em class="' + (s.gained > 0 ? 'up' : 'down') + '">' + (s.gained > 0 ? '+' : '') + s.gained + '</em>';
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
  const fmtUnit = (q) => (q && q.unit ? ' <span class="wb-unit">(' + esc(q.unit) + ')</span>' : '');
  const slotLabel = (s) => (!s ? '?' : s.tooHigh ? 'All too high' : fmtNum(s.value));
  const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + (-n) : '0');

  // Timer bar that drains to the deadline. The style is worked out once per
  // deadline, so re-renders never restart the animation.
  const barCache = new Map();
  function timerBar(v, api) {
    const total = v.phase === 'guess' ? v.guessTime : v.phase === 'bet' ? v.betTime : 0;
    if (!v.timerEnds || !total) return '';
    let st = barCache.get(v.timerEnds);
    if (!st) {
      const left = Math.max(0, Math.min(total, (v.timerEnds - nowOf(api)) / 1000));
      st = 'animation-duration:' + total.toFixed(2) + 's;animation-delay:-' + (total - left).toFixed(2) + 's';
      barCache.set(v.timerEnds, st);
      if (barCache.size > 20) barCache.delete(barCache.keys().next().value);
    }
    return '<div class="wb-tbar"><i style="' + st + '"></i></div>';
  }

  // Per-player progress row: done ones pop up with a check.
  function progRow(v, doneIds) {
    if (!v.scores || !v.scores.length) return '';
    const done = new Set(doneIds || []);
    return '<div class="wb-prog-row">' + v.scores.map((s) =>
      '<div class="wb-prog-p' + (done.has(s.id) ? ' done' : '') + '">' + PG.avatar(s) + '<span class="wb-prog-nm">' + esc(s.name) + '</span></div>').join('') + '</div>';
  }

  // Side leaderboard. The chip mark sits outside the number (CSS), so the
  // shell's count-up runs on it.
  function scoreRows(scores, showMove) {
    const top = scores.length ? scores[0].chips : 0;
    return scores.map((s) => '<div class="wb-row' + (showMove ? ' mv' : '') + (s.chips === top && top > 0 ? ' lead' : '') + '"><span class="rk">' + s.rank + '</span>' + PG.avatar(s) +
      '<span class="nm">' + esc(s.name) + '</span>' + (showMove ? gainedHtml(s) + moveChip(s) : '') + '<b>' + s.chips + '</b></div>').join('');
  }

  // ---------------------------------------------------------------- the mat
  // One spot per guess, smallest to largest, then "All guesses too high".
  // Each spot: the odds disc, the number and who wrote it, and the chip
  // pile (each chip is the bettor's avatar ringed like a casino chip, with
  // the amount on a tag). 5+ spots run in two columns so 13 still fit.
  function chipHtml(c, k, state) {
    const gain = state === 'won' ? '<em class="wb-gain">+' + (c.amount * c.odds) + '</em>' : '';
    return '<i class="wb-chip' + (state ? ' ' + state : '') + '" style="--k:' + k + '" title="' + esc(c.name) + ' bet ' + c.amount + '">' + PG.avatar(c) + '<b>' + c.amount + '</b>' + gain + '</i>';
  }
  function matHtml(v, opts) {
    if (!v.board || !v.board.length) return '';
    const o = opts || {};
    const n = v.board.length;
    const cols = o.compact ? 1 : n > 4 ? 2 : 1;
    const revealed = v.winnerSlot !== null && v.winnerSlot !== undefined;
    return '<div class="wb-mat' + (o.compact ? ' compact' : '') + (cols > 1 ? ' two' : '') + (revealed ? ' revealed' : '') + '" style="--rows:' + Math.ceil(n / cols) + '">' + v.board.map((s, i) => {
      const win = revealed && v.winnerSlot === i;
      const names = s.tooHigh ? 'Wins if every guess is over' : s.players.map((p) => esc(p.name)).join(', ');
      const chips = (v.chips || []).filter((c) => c.slot === i).map((c) => Object.assign({}, c, { odds: s.odds }));
      const val = s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
      return '<div class="wb-spot' + (s.tooHigh ? ' th' : '') + (win ? ' win' : revealed ? ' lose' : '') + (o.mine === i ? ' mine' : '') + '" style="--i:' + i + '">' +
        '<span class="wb-odds">' + s.odds + '<small>:1</small></span>' +
        '<span class="wb-spot-t"><span class="wb-val' + (val.length > 9 ? ' long' : '') + '">' + val + '</span><span class="wb-who">' + names + '</span></span>' +
        (o.compact ? '' : '<span class="wb-pile">' + chips.map((c, k) => chipHtml(c, k, revealed ? (win ? 'won' : 'lost') : '')).join('') + '</span>') +
        '</div>';
    }).join('') + '</div>';
  }

  // Why that guess won, in one line.
  function winnerWhy(v) {
    if (v.winnerSlot === null || v.winnerSlot === undefined || !v.board || !v.board.length) return '';
    const win = v.board[v.winnerSlot];
    const ans = v.answer;
    if (win.tooHigh) return 'Every guess was over, so <b>All guesses too high</b> wins at 6:1.';
    const who = (win.players || []).map((p) => esc(p.name)).join(' & ') || 'Someone';
    if (win.value === ans) return '<b>' + who + '</b> nailed it exactly! +' + (v.exactBonus || 25) + ' chips.';
    let over = null;
    v.board.forEach((s) => { if (!s.tooHigh && s.value > ans && (over === null || s.value < over)) over = s.value; });
    return '<b>' + fmtNum(win.value) + '</b> is closest without going over. ' + who + ' gets +' + (v.authorBonus || 10) + '.' +
      (over !== null ? ' <span class="wb-nearer">' + fmtNum(over) + ' was nearer but over.</span>' : '');
  }

  // Everyone's result this round, best first: avatar and net chips (counted up).
  function payStrip(v) {
    const rows = (v.scores || []).map((s) => ({ s, d: (v.deltas || {})[s.id] || 0, bet: (v.payouts || []).some((p) => p.id === s.id) }))
      .sort((a, b) => b.d - a.d);
    if (!rows.length) return '';
    return '<div class="wb-pay">' + rows.map((r, k) => {
      const bonus = (v.exactPids || []).includes(r.s.id) ? '<small>✍️ +' + (v.exactBonus || 25) + '</small>' : (v.bonusPids || []).includes(r.s.id) ? '<small>✍️ +' + (v.authorBonus || 10) + '</small>' : '';
      return '<div class="wb-pay-p ' + (r.d > 0 ? 'up' : r.d < 0 ? 'down' : 'zero') + '" style="--k:' + k + '">' + PG.avatar(r.s) + '<span class="nm">' + esc(r.s.name) + '</span>' +
        (r.d ? '<b data-cu="' + v.round + ':' + r.s.id + '" data-to="' + r.d + '">' + signed(r.d) + '</b>' : '<b>' + (r.bet ? 'Even' : 'Passed') + '</b>') + bonus + '</div>';
    }).join('') + '</div>';
  }

  // Count the payout numbers up from 0, once per round and player.
  const counted = new Set();
  function countUps(el) {
    if (!el || typeof el.querySelectorAll !== 'function' || typeof requestAnimationFrame !== 'function') return;
    el.querySelectorAll('[data-cu]').forEach((b, idx) => {
      const key = b.getAttribute('data-cu');
      if (counted.has(key)) return;
      counted.add(key);
      if (counted.size > 400) counted.delete(counted.values().next().value);
      const to = Number(b.getAttribute('data-to')) || 0;
      const t0 = performance.now() + HOLD_MS - 300 + idx * 90, dur = 900;
      b.textContent = signed(0);
      (function step(t) {
        if (b.getAttribute('data-cu') !== key) return;
        const k = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
        b.textContent = signed(Math.round(to * e));
        if (k < 1) requestAnimationFrame(step);
      })(performance.now());
    });
  }

  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }

  // ---------------------------------------------------------------- sound (TV only)
  // New question: flip. Each guess in: vote. Board dealt: card. A chip
  // landing or moving: dice (a chip clack). Reveal: the reveal sting, a
  // cheer if anyone backed or wrote the winner (else a groan), then the
  // payout tally as the leaderboard counts up. Last three seconds tick.
  const later = [];
  function soon(ms, fn) { later.push(setTimeout(fn, ms)); }
  function hush() { while (later.length) clearTimeout(later.pop()); }
  let tickFor = null;
  function ticks(v, api) {
    if (!v.timerEnds || tickFor === v.timerEnds) return;
    tickFor = v.timerEnds;
    const left = v.timerEnds - nowOf(api);
    [3000, 2000, 1000].forEach((t) => { if (left > t + 150) soon(left - t, () => api.sfx('tick')); });
  }
  const chipKey = (v) => JSON.stringify((v.chips || []).map((c) => [c.id, c.slot, c.amount]));
  function sounds(v, api) {
    const p = api.prev;
    if (!p) return;
    const newQ = v.phase === 'guess' && (p.phase !== 'guess' || (p.q && v.q && p.q.text !== v.q.text));
    if (v.phase !== p.phase || newQ) { hush(); tickFor = null; }
    if (newQ) api.sfx('flip');
    else if (v.phase === 'bet' && p.phase !== 'bet') api.sfx('card');
    else if (v.phase === 'reveal' && p.phase !== 'reveal') {
      const good = (v.payouts || []).some((x) => x.won > 0) || (v.bonusPids || []).length > 0;
      api.sfx('reveal');
      soon(1000, () => api.sfx(good ? 'cheer' : 'bad'));
      if (good) soon(HOLD_MS, () => api.sfx('score'));
    } else if (v.phase === 'guess' && p.phase === 'guess' && v.guessedCount > (p.guessedCount || 0)) api.sfx('vote');
    else if (v.phase === 'bet' && p.phase === 'bet') {
      if (chipKey(v) !== chipKey(p)) api.sfx('dice');
      else if ((v.betDone || []).length > (p.betDone || []).length) api.sfx('vote');
    }
    if (v.phase === 'guess' || v.phase === 'bet') ticks(v, api);
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.scores.find((s) => s.id === v.winners[0]) : null;
    const many = (v.scores || []).length > 8;
    return '<div class="wb-tv over' + (many ? ' many' : '') + '"><div class="wb-over">' +
      '<div class="wb-k">Game over</div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
      '<div class="wb-scoreboard' + (many ? ' many' : '') + '">' + scoreRows(v.scores, true) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="wb-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  // Reveal hold: for the first HOLD_MS of a reveal the side panel keeps the
  // chip counts from just before it, then lets go (count-up + rank slide).
  let hold = null, holdTimer = null, lastTv = null;
  function draw(el, v, api) {
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    const many = (v.scores || []).length > 8 || (v.board && v.board.length > 8);
    const label = (v.finalRound ? 'Final round' : 'Round ' + v.round + ' of ' + v.rounds) + (v.q ? ' · ' + esc(CAT[v.q.category] || 'Trivia') : '');
    let head = '', main = '', ctl = '';
    if (v.phase === 'guess') {
      head = '<div class="wb-k">' + label + '</div><div class="wb-q">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      main = '<div class="wb-sub">Type a number on your phone. Closest without going over wins.</div>' +
        timerBar(v, api) +
        '<div class="wb-prog"><b>' + v.guessedCount + '</b> of ' + v.totalPlayers + ' guessed ' + timer(v) + '</div>' +
        progRow(v, (v.guesses || []).map((g) => g.id));
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show the board ›</button><button class="btn btn-ghost btn-sm btn-block" data-act="skip">Skip question ›</button>' : '';
    } else if (v.phase === 'bet') {
      head = '<div class="wb-k">' + label + '</div><div class="wb-q small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      main = matHtml(v) +
        '<div class="wb-sub small">Bet on the guess closest without going over. 3:1 pays your chips back plus 3 times them.</div>' +
        timerBar(v, api) +
        '<div class="wb-prog"><b>' + (v.betDone || []).length + '</b> of ' + v.totalPlayers + ' bets in ' + timer(v) + '</div>' +
        progRow(v, v.betDone);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Reveal the answer ›</button>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="wb-k">' + label + '</div><div class="wb-q small">' + esc(v.q ? v.q.text : '') + '</div>' +
        '<div class="wb-answer">Answer: <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</div>' +
        '<div class="wb-why">' + winnerWhy(v) + '</div>';
      main = matHtml(v) + payStrip(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (v.finalRound ? 'Final scores ›' : 'Next question ›') + '</button>' : '';
    }
    const held = v.phase === 'reveal' && hold && hold.step === v.step && nowOf(api) < hold.until;
    const side = held ? scoreRows(hold.scores, false) : scoreRows(v.scores || [], v.phase === 'reveal');
    api.render(el, '<div class="wb-tv' + (many ? ' many' : '') + '" data-phase="' + v.phase + '"><main class="wb-main"><div class="wb-head">' + head + '</div><div class="wb-dev">' + main + '</div></main>' +
      '<aside class="wb-side"><div class="wb-side-h"><span class="wb-k">Chips</span><span class="wb-k wb-rd">' + (v.finalRound ? 'Final' : v.round + ' / ' + v.rounds) + '</span></div>' +
      '<div class="wb-rows">' + side + '</div><div class="wb-ctl">' + ctl + '</div></aside></div>');
    if (v.phase === 'reveal') countUps(el);
  }
  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'reveal' && api.prev && api.prev.phase === 'bet' && api.prev.scores) {
      hold = { step: v.step, until: nowOf(api) + HOLD_MS, scores: api.prev.scores };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { if (lastTv && hold && lastTv.v.step === hold.step) draw(lastTv.el, lastTv.v, lastTv.api); }, HOLD_MS + 30);
    }
    if (v.phase === 'over') hush();
    lastTv = { el, v, api };
    draw(el, v, api);
  }

  // ---------------------------------------------------------------- phone: betting
  // One bet per round, on ONE spot, for a fixed amount: 1, 2, 5, 10, or
  // all-in. Tap a spot, tap a chip, then Place. The hidden input in the
  // [data-form] box carries the bet as JSON, so Place sends
  // { type:'bet', placements:[{slot,amount}] }. Pass sits outside that box,
  // so it sends no placements: an empty bet.
  // Selection lives in module state keyed by round. selChange re-opens the
  // form from the placed card; selPlaced consumes it once sent.
  let selSlot = null, selAmount = 0, selRound = null, selStack = 0, selOwn = 0;
  let selChange = false, selPlaced = false, lastBet = null;
  let lastEl = null, lastV = null, lastApi = null;
  function wbPlacements() {
    if (selSlot === null || selSlot === undefined || selAmount <= 0) return [];
    return [{ slot: selSlot, amount: selAmount }];
  }
  // "10 on 3,776 at 3:1. Win 40, lose 10." plus credit when borrowed.
  function betLine(v, slot, amount, credit) {
    const s = (v.board || [])[slot];
    if (!s) return '';
    return '<b>' + amount + '</b> on <b>' + esc(slotLabel(s)) + '</b> at ' + s.odds + ':1. Win <b class="pos">' + amount * (1 + s.odds) + '</b>, lose <b class="neg">' + amount + '</b>.' +
      (credit > 0 ? ' ' + credit + ' on credit.' : '');
  }
  function syncBetUI() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll('.wb-tile[data-slot]').forEach((row) => row.classList.toggle('sel', selSlot === Number(row.dataset.slot)));
    document.querySelectorAll('.wb-amtbtn').forEach((btn) => {
      const a = btn.dataset.allin ? selStack : Number(btn.dataset.amount);
      btn.disabled = selStack <= 0 || a <= 0 || a > selStack;
      btn.classList.toggle('sel', selAmount === a && a > 0);
    });
    const sum = document.getElementById('wb-betsum');
    if (sum) {
      if (selSlot === null) sum.innerHTML = 'Tap the guess you think wins.';
      else if (selAmount <= 0) sum.innerHTML = 'Now pick your chips.';
      else sum.innerHTML = betLine(lastV, selSlot, selAmount, Math.max(0, selAmount - selOwn));
    }
    const hidden = document.getElementById('wb-placements');
    if (hidden) hidden.value = JSON.stringify(wbPlacements());
    const place = document.getElementById('wb-place');
    if (place) place.disabled = !(selSlot !== null && selAmount > 0);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const amt = t.closest('.wb-amtbtn');
      if (amt) { selAmount = amt.dataset.allin ? selStack : Number(amt.dataset.amount) || 0; syncBetUI(); return; }
      if (t.closest('#wb-change')) {
        selChange = true; selPlaced = false; selSlot = null; selAmount = 0;
        if (lastBet && lastBet.length) { selSlot = lastBet[0].slot; selAmount = lastBet[0].amount || 0; }
        if (lastEl && lastV && lastApi) phone(lastEl, lastV, lastApi);
        return;
      }
      if (t.closest('#wb-place') || t.closest('.wb-pass')) { selPlaced = true; selChange = false; return; }
      const row = t.closest('.wb-tile[data-slot]');
      if (row) { const s = Number(row.dataset.slot); selSlot = selSlot === s ? null : s; if (selSlot === null) selAmount = 0; syncBetUI(); }
    });
  }
  // The board on the phone: inline when short, behind a tap when long.
  function phoneBoard(v, mine) {
    const m = matHtml(v, { compact: true, mine });
    return v.board && v.board.length > 5 ? '<details class="wb-fold"><summary>See all guesses</summary>' + m + '</details>' : m;
  }

  function betScreen(v, api) {
    const me = v.me || {};
    if (selRound !== v.round) { selRound = v.round; selSlot = null; selAmount = 0; selChange = false; selPlaced = false; }
    // me.maxExtra already counts the stake on a bet being changed; selOwn
    // is the balance before this round's bet went on.
    selStack = me.maxExtra === undefined || me.maxExtra === null ? 0 : me.maxExtra;
    selOwn = (me.chips || 0) + (me.bet ? me.bet.amount || 0 : 0);
    let h = '<div class="wb-qcard small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
    if (me.bet && !(selChange && !selPlaced)) {
      selChange = false; selPlaced = false;
      lastBet = (me.bet.placements || []).slice();
      const pl = lastBet[0];
      h += pl
        ? '<div class="wb-pcard"><div class="big">Bet placed</div><p>' + betLine(v, pl.slot, pl.amount, Math.max(0, pl.amount - selOwn)) + '</p><button class="btn btn-ghost btn-sm" id="wb-change" type="button">Change bet</button></div>'
        : '<div class="wb-pcard"><div class="big">You passed</div><p>Your chips sit this one out.</p></div>';
      h += phoneBoard(v, pl ? pl.slot : null);
    } else {
      const n = v.board.length;
      h += '<div class="wb-tiles' + (n > 8 ? ' many' : '') + '">' + v.board.map((s, i) =>
        '<button type="button" class="wb-tile' + (s.tooHigh ? ' th' : '') + (selSlot === i ? ' sel' : '') + '" data-slot="' + i + '">' +
        '<span class="wb-val">' + esc(slotLabel(s)) + '</span><span class="wb-odds">' + s.odds + ':1</span>' +
        '<span class="wb-who">' + (s.tooHigh ? 'Wins if every guess is over' : s.players.map((p) => esc(p.name)).join(', ')) + '</span></button>').join('') + '</div>' +
        '<div class="wb-amounts">' + AMOUNTS.map((a) => '<button type="button" class="wb-amtbtn" data-amount="' + a + '">' + a + '</button>').join('') +
        '<button type="button" class="wb-amtbtn allin" data-allin="1">All in<small>' + selStack + '</small></button></div>' +
        '<div class="wb-betsum" id="wb-betsum">Tap the guess you think wins.</div>' +
        '<div class="wb-actrow"><button class="btn btn-ghost wb-pass" data-act="bet">Pass</button>' +
        '<div class="wb-placebox" data-form><input type="hidden" id="wb-placements" name="placements" value="' + esc(JSON.stringify(wbPlacements())) + '">' +
        '<button class="btn btn-primary btn-block" id="wb-place" data-act="bet" disabled>Place bet</button></div></div>' +
        (selOwn < 10 ? '<p class="wb-hint">You have ' + selOwn + '. You can still bet up to 10 on credit.</p>' : '');
    }
    h += '<div class="wb-foot"><span>' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</span>' +
      (api.isController ? '<button class="btn btn-ghost btn-sm" data-act="next">Reveal now</button>' : '') + '</div>';
    return h;
  }

  // ---------------------------------------------------------------- phone
  function phone(el, v, api) {
    const me = v.me || {};
    const meId = api.me && api.me.id;
    lastEl = el; lastV = v; lastApi = api;
    let body = '<div class="wb-strip"><span>' + (v.finalRound ? '<b>Final round</b>' : 'Round <b>' + v.round + '</b>/' + v.rounds) + '</span><span><b>' + (me.chips || 0) + '</b> chips</span>' + timer(v) + '</div>' +
      (v.phase === 'guess' || v.phase === 'bet' ? timerBar(v, api) : '');
    if (v.phase === 'over') {
      const mine = v.scores.find((s) => s.id === meId);
      const win = v.winners && v.winners.length === 1 && v.winners[0] === meId;
      body += '<div class="wb-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>You finished #' + (mine ? mine.rank : '?') + ' with ' + (me.chips || 0) + ' chips</p></div>' +
        (api.isHost ? '<div class="row wb-over-ph"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span class="wb-rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s) + '<b>' + s.chips + '</b></div>').join('');
    } else if (v.phase === 'guess') {
      body += '<div class="wb-qcard">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      if (me.guessed) {
        body += '<div class="wb-pcard"><div class="big">Locked in: ' + fmtNum(me.guess) + '</div><p>Waiting for the others…</p></div>';
      } else {
        body += '<form class="wb-form" data-act="guess" data-clear>' +
          '<input class="input" type="number" step="any" name="value" inputmode="decimal" placeholder="Your number" autocomplete="off" required>' +
          '<button class="btn btn-primary" type="submit">Lock in</button></form>' +
          '<p class="wb-hint">Closest without going over wins. Write the winner: +' + (v.authorBonus || 10) + ' chips. Exact: +' + (v.exactBonus || 25) + '.</p>';
      }
      body += '<div class="wb-foot"><span>' + v.guessedCount + ' of ' + v.totalPlayers + ' guessed</span>' +
        (api.isController ? '<button class="btn btn-ghost btn-sm" data-act="skip">Skip</button><button class="btn btn-ghost btn-sm" data-act="next">Show board</button>' : '') + '</div>';
    } else if (v.phase === 'bet') {
      body += betScreen(v, api);
    } else if (v.phase === 'reveal') {
      const d = me.delta === null || me.delta === undefined ? 0 : me.delta;
      const pl = ((me.bet && me.bet.placements) || []).filter((x) => (x.amount || 0) > 0)[0];
      const won = pl && pl.slot === v.winnerSlot;
      const exact = (v.exactPids || []).includes(meId), wrote = (v.bonusPids || []).includes(meId);
      const title = d > 0 ? '✓ +' + d + ' chips' : d < 0 ? '✗ −' + (-d) + ' chips' : pl ? 'Even round' : 'No bet';
      const lines = [];
      if (pl) {
        const s = v.board[pl.slot] || {};
        lines.push(won ? 'Your ' + pl.amount + ' on ' + esc(slotLabel(s)) + ' paid ' + pl.amount * (1 + s.odds) + '.' : 'Your ' + pl.amount + ' on ' + esc(slotLabel(s)) + ' is gone.');
      }
      if (exact) lines.push('✍️ You guessed it exactly: +' + (v.exactBonus || 25) + '.');
      else if (wrote) lines.push('✍️ You wrote the winner: +' + (v.authorBonus || 10) + '.');
      const winSlot = v.board && v.board[v.winnerSlot];
      body += '<div class="wb-pcard wb-res-' + (d > 0 ? 'yes' : d < 0 ? 'no' : 'none') + '"><div class="big">' + title + '</div>' +
        lines.map((l) => '<p>' + l + '</p>').join('') + '</div>' +
        '<div class="wb-ans-ph">Answer <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</div>' +
        (winSlot ? '<p class="wb-hint">Winner: <b>' + esc(slotLabel(winSlot)) + '</b> at ' + winSlot.odds + ':1' + (winSlot.players && winSlot.players.length ? ' (' + winSlot.players.map((p) => esc(p.name)).join(', ') + ')' : '') + '</p>' : '') +
        phoneBoard(v, pl ? pl.slot : null) +
        (api.isController ? '<button class="btn btn-primary btn-block wb-next" data-act="next">' + (v.finalRound ? 'Final scores' : 'Next question') + '</button>' : '');
    }
    api.render(el, '<div class="wb-ph" data-phase="' + v.phase + '">' + body + '</div>');
    if (el && typeof el.querySelector === 'function' && el.querySelector('.wb-placebox')) syncBetUI();
  }

  // Music: quirky casino swing, tense for the last round.
  function music(v) { return v && v.finalRound && v.phase !== 'over' ? 'tense' : 'quirky'; }

  // quietPhases: no shell whoosh on phase changes; tv() plays its own sounds.
  PG.register('witsbets', { art, tv, phone, mood: 'quirky', music, quietPhases: true });
})();
