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
  // How long the TV keeps the old chip counts at the reveal, so the
  // leaderboard counts up after the chips have settled on the mat.
  const HOLD_MS = 2400;
  // When the bets close, every screen holds the answer back this long for a
  // drumroll (the hidden chips land on the mat), then the reveal plays out.
  const SUS_MS = 1600;

  // Rank movement vs the standings at the start of this round.
  function moveChip(s) {
    if (!s || s.move === null || s.move === undefined) return '';
    if (s.move > 0) return '<span class="wb-mv up">▲' + s.move + '</span>';
    if (s.move < 0) return '<span class="wb-mv down">▼' + (-s.move) + '</span>';
    // No change: show nothing (a dash beside the chip count read like a minus sign).
    return '';
  }
  function gainedHtml(s) {
    if (!s.gained) return '';
    return '<em class="' + (s.gained > 0 ? 'up' : 'down') + '">' + (s.gained > 0 ? '+' : '') + s.gained + '</em>';
  }

  // Logo (Dec 2026 set): Bet slip. A ticket that says Wits and Bets with a question chip.
  // Fills the hub tile like the original six: 200x125 viewBox, no frame, lettering as paths.
  function art() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 125" role="img" aria-label="Wits &amp; Bets"><path d="M14 26 A8 8 0 0 0 22 18 H178 A8 8 0 0 0 186 26 V50 A12 12 0 0 0 186 74 V98 A8 8 0 0 0 178 106 H22 A8 8 0 0 0 14 98 V74 A12 12 0 0 0 14 50 Z" fill="#000" opacity=".28" transform="translate(0 4)"/><path d="M14 26 A8 8 0 0 0 22 18 H178 A8 8 0 0 0 186 26 V50 A12 12 0 0 0 186 74 V98 A8 8 0 0 0 178 106 H22 A8 8 0 0 0 14 98 V74 A12 12 0 0 0 14 50 Z" fill="#e9fbef"/><path d="M58 24 V100" stroke="#14532d" stroke-width="2.5" stroke-dasharray="5 5" opacity=".5"/><circle cx="36" cy="62" r="17" fill="#ffd54a" stroke="#b8860b" stroke-width="1.20"/><rect x="47.15" y="64.06" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(112.5 49.19 67.46)"/><rect x="39.42" y="71.79" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(157.5 41.46 75.19)"/><rect x="28.50" y="71.79" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(202.5 30.54 75.19)"/><rect x="20.77" y="64.06" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(247.5 22.81 67.46)"/><rect x="20.77" y="53.14" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(292.5 22.81 56.54)"/><rect x="28.50" y="45.41" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(337.5 30.54 48.81)"/><rect x="39.42" y="45.41" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(382.5 41.46 48.81)"/><rect x="47.15" y="53.14" width="4.08" height="6.80" rx="0.85" fill="#e9fbef" transform="rotate(427.5 49.19 56.54)"/><circle cx="36" cy="62" r="11.22" fill="#b8860b"/><circle cx="36" cy="62" r="10.20" fill="#e9fbef"/><path d="M34.11 65.12H37.28V64.78C37.28 63.85 38.16 63.29 39.24 62.59C40.43 61.83 41.00 60.73 41.00 59.29C41.00 57.06 38.95 55.49 36.00 55.49C32.91 55.49 30.85 57.42 30.85 60.05H34.30C34.30 59.05 34.96 58.38 35.95 58.38C36.84 58.38 37.45 58.94 37.45 59.74C37.45 60.38 37.05 60.96 36.20 61.38C34.59 62.17 34.11 62.91 34.11 64.58ZM35.75 69.67C36.82 69.67 37.68 68.81 37.68 67.74C37.68 66.67 36.82 65.81 35.75 65.81C34.69 65.81 33.82 66.67 33.82 67.74C33.82 68.81 34.69 69.67 35.75 69.67Z" fill="#0d3d22"/><path d="M88.49 58.0H94.51L96.74 48.92C96.91 48.24 97.07 47.41 97.28 46.38C97.49 47.41 97.65 48.24 97.82 48.92L100.05 58.0H106.07L111.28 38.35H105.32L103.74 45.97C103.38 47.69 103.07 49.40 102.76 51.11C102.42 49.40 102.08 47.69 101.68 45.97L99.94 38.35H94.62L92.88 45.97C92.48 47.70 92.13 49.43 91.80 51.15C91.48 49.43 91.16 47.70 90.81 45.97L89.24 38.35H83.28ZM118.36 38.35H112.88V58.0H118.36ZM120.48 42.99H126.07V58.0H131.56V42.99H137.15V38.35H120.48ZM147.50 58.31C152.82 58.31 155.87 55.96 155.87 51.85C155.87 48.71 153.96 46.97 149.45 46.14L147.86 45.85C145.82 45.48 144.94 44.98 144.94 44.05C144.94 43.06 146.02 42.36 147.56 42.36C149.20 42.36 150.29 43.20 150.42 44.57H155.46C155.33 40.46 152.36 38.04 147.46 38.04C142.68 38.04 139.43 40.58 139.43 44.31C139.43 47.22 141.48 49.24 145.28 49.97L147.23 50.34C149.45 50.76 150.45 51.31 150.45 52.26C150.45 53.29 149.29 53.99 147.56 53.99C145.57 53.99 144.32 53.05 144.24 51.46H139.06C139.06 55.87 142.05 58.31 147.50 58.31Z" fill="#14532d"/><path d="M78.99 88.31C80.60 88.31 82.43 87.88 83.97 86.91L85.00 88.0H90.30L87.19 84.57C88.55 82.75 89.11 80.32 89.11 77.76H84.92C84.92 79.02 84.59 80.15 84.04 81.11L81.53 78.34L82.47 77.69C84.16 76.49 85.08 74.86 85.08 73.04C85.08 70.32 83.05 68.06 79.75 68.06C76.30 68.06 74.01 70.50 74.01 73.49C74.01 75.19 74.74 76.68 75.60 77.84L75.56 77.87C73.48 79.16 72.19 80.57 72.19 82.77C72.19 85.82 74.76 88.31 78.99 88.31ZM81.06 83.82C80.49 84.05 79.92 84.17 79.36 84.17C78.08 84.17 77.25 83.51 77.25 82.41C77.25 81.63 77.64 81.14 78.16 80.74ZM79.17 75.63C78.62 74.88 78.30 74.22 78.30 73.57C78.30 72.75 78.86 72.23 79.75 72.23C80.72 72.23 81.18 72.79 81.18 73.41C81.18 73.90 80.91 74.55 80.02 75.10ZM97.02 88.0H106.28C110.54 88.0 113.05 85.65 113.05 82.43C113.05 79.66 111.13 77.76 108.60 77.67V77.65C110.88 77.21 112.39 75.54 112.39 73.26C112.39 70.39 110.02 68.35 105.54 68.35H97.02ZM102.35 83.88V80.01H105.25C106.58 80.01 107.44 80.77 107.44 81.94C107.44 83.12 106.58 83.88 105.25 83.88ZM102.35 76.13V72.46H104.92C106.13 72.46 106.91 73.19 106.91 74.30C106.91 75.40 106.13 76.13 104.92 76.13ZM115.11 88.0H130.32V83.35H120.59V80.43H129.57V75.95H120.59V72.99H130.32V68.35H115.11ZM132.18 72.99H137.77V88.0H143.26V72.99H148.85V68.35H132.18ZM159.20 88.31C164.52 88.31 167.57 85.96 167.57 81.85C167.57 78.71 165.66 76.97 161.15 76.14L159.56 75.85C157.52 75.48 156.64 74.98 156.64 74.05C156.64 73.06 157.72 72.36 159.26 72.36C160.90 72.36 161.99 73.20 162.12 74.57H167.16C167.03 70.46 164.06 68.04 159.16 68.04C154.38 68.04 151.13 70.58 151.13 74.31C151.13 77.22 153.18 79.24 156.98 79.97L158.93 80.34C161.15 80.76 162.15 81.31 162.15 82.26C162.15 83.29 160.99 83.99 159.26 83.99C157.27 83.99 156.02 83.05 155.94 81.46H150.76C150.76 85.87 153.75 88.31 159.20 88.31Z" fill="#e5484d"/><g transform="rotate(18 176 108)"><circle cx="176" cy="108" r="12" fill="#e5484d" stroke="#9e1f25" stroke-width="1.20"/><rect x="183.87" y="109.46" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(112.5 185.31 111.86)"/><rect x="178.42" y="114.91" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(157.5 179.86 117.31)"/><rect x="170.70" y="114.91" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(202.5 172.14 117.31)"/><rect x="165.25" y="109.46" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(247.5 166.69 111.86)"/><rect x="165.25" y="101.74" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(292.5 166.69 104.14)"/><rect x="170.70" y="96.29" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(337.5 172.14 98.69)"/><rect x="178.42" y="96.29" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(382.5 179.86 98.69)"/><rect x="183.87" y="101.74" width="2.88" height="4.80" rx="0.60" fill="#e9fbef" transform="rotate(427.5 185.31 104.14)"/><circle cx="176" cy="108" r="7.92" fill="#9e1f25"/><circle cx="176" cy="108" r="7.20" fill="#e9fbef"/></g><path d="M22 106 Q23.08 110.92 28 112 Q23.08 113.08 22 118 Q20.92 113.08 16 112 Q20.92 110.92 22 106Z" fill="#ffd54a"/><path d="M100 5 Q100.9 9.1 105 10 Q100.9 10.9 100 15 Q99.1 10.9 95 10 Q99.1 9.1 100 5Z" fill="#e9fbef"/></svg>';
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
  // A chip total. Betting on credit can put a player below zero: that shows
  // as a plain "-10" in red (class wb-neg), never as a broken stack.
  const chipTotal = (n) => { const c = Math.round(Number(n) || 0); return '<b' + (c < 0 ? ' class="wb-neg"' : '') + '>' + c + '</b>'; };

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
      '<span class="nm">' + esc(s.name) + '</span>' + (showMove ? gainedHtml(s) + moveChip(s) : '') + chipTotal(s.chips) + '</div>').join('');
  }

  // ---------------------------------------------------------------- the mat
  // One spot per guess, smallest to largest, then "All guesses too high".
  // Each spot: the odds disc, the number and who wrote it, and the chip
  // pile (each chip is the bettor's avatar ringed like a casino chip, with
  // the amount on a tag). 5+ spots run in two columns so 13 still fit.
  // A bet is a little stack of chips in the bettor's color, taller for a bigger bet, with
  // their avatar on top. --d is when it lands (the hidden bets drop one after another).
  const stackOf = (amount) => (amount >= 20 ? 5 : amount >= 10 ? 4 : amount >= 5 ? 3 : amount >= 2 ? 2 : 1);
  // The winning spot's Pays badge carries the payout (per-chip +N tags overlapped on a busy spot).
  function chipHtml(c, k, state, d) {
    const n = stackOf(c.amount);
    let stk = '';
    for (let j = 1; j <= n; j++) stk += '<s style="--j:' + j + '"></s>';
    return '<i class="wb-chip' + (state ? ' ' + state : '') + '" style="--k:' + k + ';--n:' + n + ';--c:' + esc(c.color || '#888') + (d !== undefined ? ';--d:' + d.toFixed(2) + 's' : '') + '" title="' + esc(c.name) + ' bet ' + c.amount + '">' +
      '<span class="wb-stk">' + stk + '</span>' + PG.avatar(c) + '<b>' + c.amount + '</b></i>';
  }
  // When each hidden chip lands, in mat order, so the sounds can follow the same beat.
  const LAND_STEP = 0.14;
  function landOrder(v) {
    const list = (v.chips || []).slice().sort((a, b) => a.slot - b.slot);
    const step = list.length > 1 ? Math.min(LAND_STEP, 1.3 / (list.length - 1)) : LAND_STEP;
    return { list, step };
  }
  function matHtml(v, opts) {
    if (!v.board || !v.board.length) return '';
    const o = opts || {};
    const n = v.board.length;
    const cols = o.compact ? 1 : n > 4 ? 2 : 1;
    const revealed = v.winnerSlot !== null && v.winnerSlot !== undefined;
    const land = landOrder(v);
    const landAt = (c) => { const ix = land.list.indexOf(c); return ix < 0 ? undefined : ix * land.step; };
    return '<div class="wb-mat' + (o.compact ? ' compact' : '') + (cols > 1 ? ' two' : '') + (revealed ? ' revealed' : '') + '" style="--rows:' + Math.ceil(n / cols) + '">' + v.board.map((s, i) => {
      const win = revealed && v.winnerSlot === i;
      const names = s.tooHigh ? (o.compact ? 'Wins if every guess is over' : 'Pays if all are over') : s.players.map((p) => esc(p.name)).join(', ');
      const chips = (v.chips || []).filter((c) => c.slot === i);
      // The winning spot pays out like a slot machine: the total it pays rolls up from 0.
      const paid = win ? chips.reduce((t, c) => t + c.amount * (1 + s.odds), 0) : 0;
      const val = s.tooHigh ? 'All guesses too high' : fmtNum(s.value);
      return '<div class="wb-spot' + (s.tooHigh ? ' th' : '') + (win ? ' win' : revealed ? ' lose' : '') + (o.mine === i ? ' mine' : '') + '" style="--i:' + i + '">' +
        '<span class="wb-odds">' + (1 + s.odds) + '<small>x</small></span>' +
        '<span class="wb-spot-t"><span class="wb-val' + (val.length > 9 ? ' long' : '') + '">' + val + '</span><span class="wb-who">' + names + '</span></span>' +
        (o.compact ? '' : '<span class="wb-pile">' + chips.map((c, k) => chipHtml(c, k, revealed ? (win ? 'won' : 'lost') : '', landAt(c))).join('') + '</span>') +
        (paid ? '<span class="wb-jackpot">Pays <b data-slot="' + v.round + ':jp" data-to="' + paid + '">' + paid + '</b></span>' : '') +
        '</div>';
    }).join('') + '</div>';
  }

  // Why that guess won, in one line.
  function winnerWhy(v) {
    if (v.winnerSlot === null || v.winnerSlot === undefined || !v.board || !v.board.length) return '';
    const win = v.board[v.winnerSlot];
    const ans = v.answer;
    if (win.tooHigh) return 'Every guess was over, so <b>All guesses too high</b> wins at 7x.';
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
      const bonus = (v.exactPids || []).includes(r.s.id) ? '<small>' + PG.icon('pencil') + ' +' + (v.exactBonus || 25) + '</small>' : (v.bonusPids || []).includes(r.s.id) ? '<small>' + PG.icon('pencil') + ' +' + (v.authorBonus || 10) + '</small>' : '';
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

  // Slot machine payout: the winning numbers spin up from 0 while the slot sound runs
  // (it starts SLOT_AT after the answer lands and lasts about SLOT_MS).
  const SLOT_AT = 1100, SLOT_MS = 1500;
  const spun = new Set();
  function slotUps(el) {
    if (!el || typeof el.querySelectorAll !== 'function' || typeof requestAnimationFrame !== 'function') return;
    el.querySelectorAll('[data-slot]').forEach((b) => {
      const key = b.getAttribute('data-slot');
      if (!key || spun.has(key)) return;
      spun.add(key);
      if (spun.size > 400) spun.delete(spun.values().next().value);
      const to = Number(b.getAttribute('data-to')) || 0;
      const t0 = performance.now() + SLOT_AT;
      b.textContent = '0';
      b.classList.add('spin');
      (function step(t) {
        if (b.getAttribute('data-slot') !== key) return;
        const k = Math.max(0, Math.min(1, (t - t0) / SLOT_MS));
        // Ticks that slow down near the end, like reels settling.
        const e = 1 - Math.pow(1 - k, 2.2);
        b.textContent = String(k >= 1 ? to : Math.floor(to * e));
        if (k < 1) requestAnimationFrame(step); else b.classList.remove('spin');
      })(performance.now());
    });
  }

  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }

  // ---------------------------------------------------------------- sound (TV only)
  // New question: flip. Each guess in: a lock that climbs in pitch. Board
  // dealt: card (with a time-up buzz if the clock ran out on someone). A bet
  // in: one chip, or a stack for a big bet in the open. Bets close: the
  // hidden chips land and a drumroll runs while the answer is held back.
  // Then the reveal sting, a cheer if anyone backed or wrote the winner
  // (else a groan), and the payout tally as the leaderboard counts up.
  // The last five seconds of a clock tick from the shell.
  const later = [];
  function soon(ms, fn) { later.push(setTimeout(fn, ms)); }
  function hush() { while (later.length) clearTimeout(later.pop()); }
  const chipKey = (c) => c.id + ':' + c.slot + ':' + c.amount;
  function sounds(v, api) {
    const p = api.prev;
    if (!p) return;
    const newQ = v.phase === 'guess' && (p.phase !== 'guess' || (p.q && v.q && p.q.text !== v.q.text));
    if (v.phase !== p.phase || newQ) hush();
    if (newQ) api.sfx('flip');
    else if (v.phase === 'bet' && p.phase !== 'bet') {
      if ((v.guesses || []).length < (v.totalPlayers || 0)) api.sfx('timeup', { vol: 0.6 }); // the clock ran out on someone
      api.sfx('card');
    } else if (v.phase === 'reveal' && p.phase !== 'reveal') {
      if (v.noGuesses) { api.sfx('reveal'); return; } // nobody guessed: just the answer
      if (p.phase !== 'bet') { payoffSounds(v, api); return; }
      // Every hidden bet drops onto its guess, one after another, each with a chip clack.
      if (v.hideBets) {
        const land = landOrder(v);
        land.list.slice(0, 12).forEach((c, ix) => soon(ix * land.step * 1000 + 120, () => api.sfx('bet-land', { force: true, vol: 0.8, rate: 0.95 + (ix % 4) * 0.04 })));
      }
      api.sfx('drumroll');
      soon(SUS_MS, () => payoffSounds(v, api));
    } else if (v.phase === 'guess' && p.phase === 'guess' && v.guessedCount > (p.guessedCount || 0)) {
      api.sfx('lock', { rate: 0.95 + Math.min(v.guessedCount, 8) * 0.02 });
    } else if (v.phase === 'bet' && p.phase === 'bet') {
      // Bets in the open: a big bet lands as a stack, a small one as a single chip.
      const before = new Set((p.chips || []).map(chipKey));
      const fresh = (v.chips || []).filter((c) => !before.has(chipKey(c)));
      if (fresh.length) api.sfx(fresh.some((c) => c.amount >= 10) ? 'chips' : 'chip');
      else if ((v.betDone || []).length > (p.betDone || []).length) api.sfx(v.hideBets ? 'chip' : 'pop', { vol: v.hideBets ? 1 : 0.5 });
    }
  }
  // The payoff, when the drumroll ends: sting, cheer or groan as the winner
  // lights up, then the tally as the leaderboard lets go.
  function payoffSounds(v, api) {
    const paid = (v.payouts || []).some((x) => x.won > 0);
    const good = paid || (v.bonusPids || []).length > 0;
    api.sfx('reveal');
    soon(1000, () => api.sfx(good ? 'cheer' : 'bad'));
    // Someone backed the winner: the payout spins up like a slot machine.
    if (paid) soon(SLOT_AT, () => api.sfx('payout-soft'));
    else if (good) soon(HOLD_MS, () => api.sfx('score'));
  }

  // ---------------------------------------------------------------- TV
  // A shared first place names who shares it (up to three names).
  function tieTitle(v) {
    const names = (v.winners || []).map((id) => ((v.scores || []).find((s) => s.id === id) || {}).name).filter(Boolean);
    if (names.length < 2) return 'Game over';
    return 'A tie! ' + (names.length > 3 ? names.length + ' players' : esc(names.slice(0, -1).join(', ')) + ' and ' + esc(names[names.length - 1])) + ' share first.';
  }
  // Big numbers shrink on the phone instead of breaking in the middle.
  function valSize(t) { const n = String(t).length; return n > 12 ? ' xlong' : n > 9 ? ' long' : ''; }
  function overHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.scores.find((s) => s.id === v.winners[0]) : null;
    const many = (v.scores || []).length > 8;
    return '<div class="wb-tv over' + (many ? ' many' : '') + '"><div class="wb-over">' +
      '<div class="wb-k">Game over</div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : tieTitle(v)) + '</h1>' +
      '<div class="wb-scoreboard' + (many ? ' many' : '') + '">' + scoreRows(v.scores, true) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="wb-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  // Reveal hold: through the drumroll and the first HOLD_MS of the reveal the
  // side panel keeps the chip counts from just before it, then lets go
  // (count-up + rank slide).
  let hold = null, holdTimers = [], lastTv = null;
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
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next" data-confirm="Show the board now? Anyone who has not guessed misses this question.">Show the board ›</button><button class="btn btn-ghost btn-sm btn-block" data-act="skip" data-confirm="Skip this question? Answers so far are thrown out.">Skip question ›</button>' : '';
    } else if (v.phase === 'bet') {
      head = '<div class="wb-k">' + label + '</div><div class="wb-q small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      main = matHtml(v) +
        '<div class="wb-sub small">Bet on the guess closest without going over. 3x pays back 3 times your bet.' +
        (v.hideBets ? ' Bets stay hidden until everyone has bet.' : '') + '</div>' +
        timerBar(v, api) +
        '<div class="wb-prog"><b>' + (v.betDone || []).length + '</b> of ' + v.totalPlayers + ' bets in ' + timer(v) + '</div>' +
        progRow(v, v.betDone);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Reveal the answer ›</button>' : '';
    } else if (v.phase === 'reveal' && suspense(v, api)) {
      // Drumroll: the chips are down, the answer is still hidden. (A <p>, so the
      // real answer line is a new element and its stamp animation plays.)
      head = '<div class="wb-k">' + label + '</div><div class="wb-q small">' + esc(v.q ? v.q.text : '') + '</div>' +
        '<p class="wb-answer wb-suspense">The answer is <b>?</b></p>';
      main = matHtml(Object.assign({}, v, { winnerSlot: null }));
    } else if (v.phase === 'reveal') {
      head = '<div class="wb-k">' + label + '</div><div class="wb-q small">' + esc(v.q ? v.q.text : '') + '</div>' +
        '<div class="wb-answer">Answer: <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</div>' +
        '<div class="wb-why">' + (v.noGuesses ? 'Nobody guessed, so there was nothing to bet on. No chips change hands.' : winnerWhy(v)) + '</div>';
      main = v.noGuesses ? '' : matHtml(v) + payStrip(v);
      ctl = (v.timerEnds ? '<div class="wb-auto">' + (v.finalRound ? 'Final scores' : 'Next question') + ' in <span data-ends="' + v.timerEnds + '" data-quiet></span></div>' : '') +
        (api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (v.finalRound ? 'Final scores ›' : 'Next question ›') + '</button>' : '');
    }
    const held = v.phase === 'reveal' && hold && hold.step === v.step && nowOf(api) < hold.until;
    const side = held ? scoreRows(hold.scores, false) : scoreRows(v.scores || [], v.phase === 'reveal');
    api.render(el, '<div class="wb-tv' + (many ? ' many' : '') + '" data-phase="' + v.phase + '"><main class="wb-main"><div class="wb-head">' + head + '</div><div class="wb-dev">' + main + '</div></main>' +
      '<aside class="wb-side"><div class="wb-side-h"><span class="wb-k">Chips</span><span class="wb-k wb-rd">' + (v.finalRound ? 'Final' : v.round + ' / ' + v.rounds) + '</span></div>' +
      '<div class="wb-rows">' + side + '</div><div class="wb-ctl">' + ctl + '</div></aside></div>');
    if (v.phase === 'reveal') { countUps(el); slotUps(el); }
  }
  // The reveal is staged on this screen from the moment it arrives: the
  // drumroll (SUS_MS), then the answer and the mat's own staging while the
  // side panel keeps the old counts (HOLD_MS), then the count-up.
  const suspense = (v, api) => !!(hold && hold.step === v.step && nowOf(api) < hold.sus);
  function tv(el, v, api) {
    // Room updates redraw the same view (api.fresh false): no new sounds or timers then.
    const fresh = api.fresh !== false;
    if (fresh) sounds(v, api);
    if (fresh && v.phase === 'reveal' && !v.noGuesses && api.prev && api.prev.phase === 'bet' && api.prev.scores) {
      const t0 = nowOf(api);
      hold = { step: v.step, sus: t0 + SUS_MS, until: t0 + SUS_MS + HOLD_MS, scores: api.prev.scores };
      holdTimers.forEach(clearTimeout);
      const redraw = () => { if (lastTv && hold && lastTv.v.step === hold.step) draw(lastTv.el, lastTv.v, lastTv.api); };
      holdTimers = [setTimeout(redraw, SUS_MS + 30), setTimeout(redraw, SUS_MS + HOLD_MS + 30)];
    }
    if (v.phase === 'over') hush();
    lastTv = { el, v, api };
    draw(el, v, api);
  }

  // ---------------------------------------------------------------- phone: betting
  // One bet per round, on ONE spot, for any amount from 1 chip up to your
  // whole stack (Kris, Dec 11: a slider, no cap). Tap a spot, slide to the
  // amount (or tap 1, Half or All in), then Place. The hidden input in the
  // [data-form] box carries the bet as JSON, so Place sends
  // { type:'bet', placements:[{slot,amount}] }. Pass sits outside that box,
  // so it sends no placements: an empty bet.
  // Selection lives in module state keyed by round. selChange re-opens the
  // form from the placed card; selPlaced consumes it once sent.
  let selSlot = null, selAmount = 0, selRound = null, selStack = 0, selOwn = 0, selCap = 0;
  let selChange = false, selPlaced = false, lastBet = null;
  let lastEl = null, lastV = null, lastApi = null;
  function wbPlacements() {
    if (selSlot === null || selSlot === undefined || selAmount <= 0) return [];
    return [{ slot: selSlot, amount: selAmount }];
  }
  // Starting amount on the slider: about a quarter of your stack, at least 1.
  function defaultAmount() { return Math.max(1, Math.min(selCap, Math.round(Math.max(1, selStack) / 4))); }
  const CREDIT = 10; // matches CREDIT_CAP on the server
  const clampAmt = (a) => Math.max(1, Math.min(selCap, Math.round(Number(a) || 0)));
  // How far along the slider an amount sits, as a percent.
  const pctOf = (a) => selCap > 1 ? ((a - 1) / (selCap - 1)) * 100 : 100;
  // Borrowed chips: whatever the bet goes past what you actually have.
  const creditOf = (amount, own) => Math.max(0, amount - Math.max(0, own));
  // "10 on 3,776 at 4x. Win 40, lose 10." plus credit when borrowed.
  function betLine(v, slot, amount, credit) {
    const s = (v.board || [])[slot];
    if (!s) return '';
    return '<b>' + amount + '</b> on <b>' + esc(slotLabel(s)) + '</b> at ' + (1 + s.odds) + 'x. Win <b class="pos">' + amount * (1 + s.odds) + '</b>, lose <b class="neg">' + amount + '</b>.' +
      (credit > 0 ? ' ' + credit + ' on credit.' : '');
  }
  function syncBetUI() {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll('.wb-tile[data-slot]').forEach((row) => row.classList.toggle('sel', selSlot === Number(row.dataset.slot)));
    // selStack = what All in bets (your whole stack, or 10 on credit when
    // broke); selCap = the most you may risk (never under 10, on credit).
    const box = document.getElementById('wb-slide');
    if (box) {
      const range = document.getElementById('wb-amt');
      if (range && Number(range.value) !== selAmount) range.value = selAmount;
      const out = document.getElementById('wb-amtout');
      if (out) out.textContent = selAmount;
      box.classList.toggle('allin', isAllIn());
      box.classList.toggle('credit', creditOf(selAmount, selOwn) > 0);
      box.style.setProperty('--v', pctOf(selAmount).toFixed(1) + '%');
      box.querySelectorAll('.wb-qbtn').forEach((q) => q.classList.toggle('sel', Number(q.dataset.v) === selAmount));
      box.querySelectorAll('.wb-step').forEach((q) => { q.disabled = Number(q.dataset.step) < 0 ? selAmount <= 1 : selAmount >= selCap; });
    }
    const sum = document.getElementById('wb-betsum');
    if (sum) {
      sum.innerHTML = sumLine(lastV);
    }
    const hidden = document.getElementById('wb-placements');
    if (hidden) hidden.value = JSON.stringify(wbPlacements());
    const place = document.getElementById('wb-place');
    if (place) place.disabled = !(selSlot !== null && selAmount > 0);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'wb-amt') { selAmount = clampAmt(e.target.value); syncBetUI(); }
    });
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const q = t.closest('.wb-qbtn');
      if (q) { selAmount = clampAmt(q.dataset.v); syncBetUI(); return; }
      const st = t.closest('.wb-step');
      if (st) { selAmount = clampAmt(selAmount + Number(st.dataset.step)); syncBetUI(); return; }
      if (t.closest('#wb-change')) {
        selChange = true; selPlaced = false; selSlot = null; selAmount = 0;
        if (lastBet && lastBet.length) { selSlot = lastBet[0].slot; selAmount = lastBet[0].amount || 0; }
        if (selAmount <= 0) selAmount = defaultAmount();
        if (lastEl && lastV && lastApi) phone(lastEl, lastV, lastApi);
        return;
      }
      if (t.closest('#wb-place') || t.closest('.wb-pass')) { selPlaced = true; selChange = false; return; }
      const row = t.closest('.wb-tile[data-slot]');
      if (row) { const s = Number(row.dataset.slot); selSlot = selSlot === s ? null : s; syncBetUI(); }
    });
  }
  // The board on the phone: inline when short, behind a tap when long.
  function phoneBoard(v, mine) {
    const m = matHtml(v, { compact: true, mine });
    return v.board && v.board.length > 5 ? '<details class="wb-fold"><summary>See all guesses</summary>' + m + '</details>' : m;
  }

  // The amount picker. Top row: the amount and quick picks (1, Half, All in).
  // Under it: - , the slider, +. The ALL IN stamp lands on the box when you
  // bet your whole stack. Broke (0 or less)? The top pick reads Max 10, on credit.
  const isAllIn = () => selOwn > 0 && selAmount === selStack;
  function slider() {
    const half = Math.floor(selStack / 2);
    const quick = [[1, '1']];
    if (selOwn > 0 && half > 1 && half < selStack) quick.push([half, 'Half']);
    quick.push([selStack, selOwn > 0 ? 'All in' : 'Max ' + selStack]);
    const cls = (isAllIn() ? ' allin' : '') + (creditOf(selAmount, selOwn) > 0 ? ' credit' : '');
    return '<div class="wb-slide' + cls + '" id="wb-slide" style="--v:' + pctOf(selAmount).toFixed(1) + '%">' +
      '<i class="wb-stamp" aria-hidden="true">All in</i>' +
      '<div class="wb-slide-top"><div class="wb-amtbox"><b id="wb-amtout">' + selAmount + '</b><span>chips</span></div>' +
      '<div class="wb-quick">' + quick.map(([a, l]) => '<button type="button" class="wb-qbtn' + (a === selStack && selOwn > 0 ? ' wb-allin' : '') + (a === selAmount ? ' sel' : '') + '" data-v="' + a + '">' + l + '</button>').join('') + '</div></div>' +
      '<div class="wb-slide-row"><button type="button" class="wb-step" data-step="-1" aria-label="One chip less"' + (selAmount <= 1 ? ' disabled' : '') + '>&minus;</button>' +
      '<input type="range" id="wb-amt" min="1" max="' + selCap + '" step="1" value="' + selAmount + '" aria-label="How many chips to bet">' +
      '<button type="button" class="wb-step" data-step="1" aria-label="One chip more"' + (selAmount >= selCap ? ' disabled' : '') + '>+</button></div></div>';
  }
  // The line under the slider: what the bet wins and loses, or what to do first.
  function sumLine(v) {
    if (selSlot !== null) return betLine(v, selSlot, selAmount, creditOf(selAmount, selOwn));
    if (selOwn <= 0) return 'Tap the guess you think wins. You have ' + chipTotal(selOwn) + '. You can still bet up to ' + CREDIT + ' on credit.';
    return 'Tap the guess you think wins.' + (selOwn < CREDIT ? ' You have ' + chipTotal(selOwn) + ', so you can bet up to ' + CREDIT + ' on credit.' : '');
  }

  function betScreen(v, api) {
    const me = v.me || {};
    if (selRound !== v.round) { selRound = v.round; selSlot = null; selAmount = 0; selChange = false; selPlaced = false; }
    // me.maxExtra already counts the stake on a bet being changed; selOwn
    // is the balance before this round's bet went on.
    selStack = me.maxExtra === undefined || me.maxExtra === null ? 0 : me.maxExtra;
    selCap = Math.max(selStack, me.cap || 0);
    selOwn = (me.chips || 0) + (me.bet ? me.bet.amount || 0 : 0);
    if (selAmount <= 0) selAmount = defaultAmount();
    selAmount = clampAmt(selAmount);
    let h = '<div class="wb-qcard small">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
    if (me.bet && !(selChange && !selPlaced)) {
      selChange = false; selPlaced = false;
      lastBet = (me.bet.placements || []).slice();
      const pl = lastBet[0];
      h += pl
        ? '<div class="wb-pcard"><div class="big">Bet placed</div><p>' + betLine(v, pl.slot, pl.amount, creditOf(pl.amount, selOwn)) + '</p><button class="btn btn-ghost btn-sm" id="wb-change" type="button">Change bet</button></div>'
        : '<div class="wb-pcard"><div class="big">You passed</div><p>Your chips sit this one out.</p></div>';
      h += phoneBoard(v, pl ? pl.slot : null);
    } else {
      const n = v.board.length;
      h += '<div class="wb-tiles' + (n > 8 ? ' many' : '') + '">' + v.board.map((s, i) =>
        '<button type="button" class="wb-tile' + (s.tooHigh ? ' th' : '') + (selSlot === i ? ' sel' : '') + '" data-slot="' + i + '"' + (s.tooHigh ? ' aria-label="All too high, ' + (1 + s.odds) + ' times payout; wins if every guess is over"' : '') + '>' +
        '<span class="wb-val' + valSize(slotLabel(s)) + '">' + esc(slotLabel(s)) + '</span><span class="wb-odds">' + (1 + s.odds) + 'x</span>' +
        '<span class="wb-who">' + (s.tooHigh ? (n > 8 ? 'All over' : 'Wins if every guess is over') : s.players.map((p) => esc(p.name)).join(', ')) + '</span></button>').join('') + '</div>' +
        slider() +
        '<div class="wb-betsum" id="wb-betsum">' + sumLine(v) + '</div>' +
        '<div class="wb-actrow"><button class="btn btn-ghost wb-pass" data-act="bet">Pass</button>' +
        '<div class="wb-placebox" data-form><input type="hidden" id="wb-placements" name="placements" value="' + esc(JSON.stringify(wbPlacements())) + '">' +
        '<button class="btn btn-primary btn-block" id="wb-place" data-act="bet"' + (selSlot === null ? ' disabled' : '') + '>Place bet</button></div></div>';
    }
    h += '<div class="wb-foot"><span>' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</span>' +
      (api.isController ? '<button class="btn btn-ghost btn-sm" data-act="next" data-confirm="Reveal now? Anyone still betting runs out of time.">Reveal now</button>' : '') + '</div>';
    return h;
  }

  // ---------------------------------------------------------------- phone
  function phone(el, v, api) {
    const me = v.me || {};
    const meId = api.me && api.me.id;
    lastEl = el; lastV = v; lastApi = api;
    // Same drumroll as the TV: the answer lands on every screen together.
    if (api.fresh !== false && v.phase === 'reveal' && !v.noGuesses && api.prev && api.prev.phase === 'bet' && phHold !== v.step) {
      phHold = v.step; phHoldUntil = nowOf(api) + SUS_MS;
      setTimeout(() => { if (lastV && lastV.step === v.step && lastV.phase === 'reveal') { phone(lastEl, lastV, lastApi); buzzResult(lastV); } }, SUS_MS + 30);
    }
    const sus = v.phase === 'reveal' && phHold === v.step && nowOf(api) < phHoldUntil;
    // During the drumroll the strip shows your stack from before the payout (no spoilers).
    const shownChips = (me.chips || 0) - (sus ? (me.delta || 0) + ((me.bet && me.bet.amount) || 0) : 0);
    let body = '<div class="wb-strip"><span>' + (v.finalRound ? '<b>Final round</b>' : 'Round <b>' + v.round + '</b>/' + v.rounds) + '</span><span>' + chipTotal(shownChips) + ' chips</span>' + timer(v) + '</div>' +
      (v.phase === 'guess' || v.phase === 'bet' ? timerBar(v, api) : '');
    if (v.phase === 'over') {
      // Tied players share a rank, so use the row's rank, not the list position.
      const mine = v.scores.find((s) => s.id === meId);
      const won = !!(v.winners && v.winners.includes(meId));
      const tied = won && v.winners.length > 1;
      // The top 3 and you fit one screen; the full list is on the TV.
      const rows = v.scores.filter((s, i) => i < 3 || s.id === meId);
      body += '<div class="wb-pcard"><div class="big">' + (tied ? 'Tied for 1st!' : won ? 'You won!' : 'Game over') + '</div>' +
        (mine ? '<p>You finished #' + mine.rank + ' with ' + chipTotal(me.chips) + ' chips</p>' : '') + '</div>' +
        (api.isHost ? '<div class="row wb-over-ph"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        rows.map((s) => '<div class="player-row' + (s.id === meId ? ' wb-me' : '') + '"><span class="wb-rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s) + chipTotal(s.chips) + '</div>').join('') +
        statsHtml(v);
    } else if (v.phase === 'guess') {
      body += '<div class="wb-qcard">' + esc(v.q ? v.q.text : '') + fmtUnit(v.q) + '</div>';
      const gKey = [api.room?.code, meId, api.witsGuessScope || v.step, v.q?.text].join(':');
      if (guessKey !== gKey) {
        guessKey = gKey; guessEdit = false; guessDraft = null; guessAttempt = null; guessPending = false; guessMessage = '';
      }
      if (guessAttempt && me.guessed && Number(guessAttempt.value) === me.guess) {
        finishGuess(guessAttempt);
      }
      if (me.guessed && !guessEdit) {
        body += '<div class="wb-pcard"><div class="big">Your guess: ' + fmtNum(me.guess) + fmtUnit(v.q) + '</div><p>Waiting for the others. You can change it until the board goes up.</p>' +
          '<button class="btn btn-ghost btn-sm" id="wb-reguess" type="button">Change guess</button></div>';
      } else {
        const reliable = typeof api.submitWitsGuess === 'function';
        const draft = guessDraft ?? (me.guessed ? me.guess : '');
        body += '<form class="wb-form"' + (reliable ? '' : ' data-act="guess" data-clear') + '>' +
          '<input class="input" type="number" step="any" name="value" inputmode="decimal" aria-describedby="wb-guess-status" placeholder="Your number" autocomplete="off" required value="' + esc(draft) + '">' +
          '<button class="btn btn-primary" type="submit"' + (guessPending ? ' disabled' : '') + '>' +
          (guessPending ? 'Sending…' : guessAttempt ? 'Retry' : me.guessed ? 'Update' : 'Lock in') + '</button></form>' +
          '<div id="wb-guess-status" class="wb-hint" role="status">' + esc(guessMessage) + '</div>' +
          '<div class="wb-preview" id="wb-preview" data-unit="' + esc(v.q && v.q.unit ? v.q.unit : '') + '"></div>' +
          (me.guessed && !guessAttempt && !guessPending ? '<button class="btn btn-ghost btn-sm wb-keep" id="wb-keep" type="button">Keep ' + fmtNum(me.guess) + '</button>' : '') +
          '<p class="wb-hint">Closest without going over wins. Write the winner: +' + (v.authorBonus || 10) + ' chips. Exact: +' + (v.exactBonus || 25) + '.</p>';
      }
      body += '<div class="wb-foot"><span>' + v.guessedCount + ' of ' + v.totalPlayers + ' guessed</span>' +
        (api.isController ? '<button class="btn btn-ghost btn-sm" data-act="skip" data-confirm="Skip this question? Answers so far are thrown out.">Skip</button><button class="btn btn-ghost btn-sm" data-act="next" data-confirm="Show the board now? Anyone who has not guessed misses this question.">Show board</button>' : '') + '</div>';
    } else if (v.phase === 'bet') {
      body += betScreen(v, api);
    } else if (sus) {
      body += '<div class="wb-pcard wb-suspense-card"><div class="big">Here comes the answer…</div>' + (api.mode === 'phones' ? '' : '<p>Look at the TV</p>') + '</div>';
    } else if (v.phase === 'reveal' && v.noGuesses) {
      body += '<div class="wb-pcard"><div class="big">Nobody guessed</div><p>No bets this round. The answer was <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</p></div>' +
        (api.isController ? '<button class="btn btn-primary btn-block wb-next" data-act="next">' + (v.finalRound ? 'Final scores' : 'Next question') + '</button>' : '');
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
      if (exact) lines.push('You guessed it exactly: +' + (v.exactBonus || 25) + '.');
      else if (wrote) lines.push('You wrote the winner: +' + (v.authorBonus || 10) + '.');
      const winSlot = v.board && v.board[v.winnerSlot];
      body += '<div class="wb-pcard wb-res-' + (d > 0 ? 'yes' : d < 0 ? 'no' : 'none') + '"><div class="big">' + title + '</div>' +
        lines.map((l) => '<p>' + l + '</p>').join('') + '</div>' +
        '<div class="wb-ans-ph">Answer <b>' + fmtNum(v.answer) + '</b>' + fmtUnit(v.q) + '</div>' +
        (winSlot ? '<p class="wb-hint">Winner: <b>' + esc(slotLabel(winSlot)) + '</b> at ' + (1 + winSlot.odds) + 'x' + (winSlot.players && winSlot.players.length ? ' (' + winSlot.players.map((p) => esc(p.name)).join(', ') + ')' : '') + '</p>' : '') +
        phoneBoard(v, pl ? pl.slot : null) +
        (api.isController ? '<button class="btn btn-primary btn-block wb-next" data-act="next">' + (v.finalRound ? 'Final scores' : 'Next question') + '</button>' : '');
    }
    api.render(el, '<div class="wb-ph" data-phase="' + v.phase + '">' + body + '</div>');
    if (el && typeof el.querySelector === 'function' && el.querySelector('.wb-placebox')) syncBetUI();
    if (el && typeof el.querySelector === 'function' && el.querySelector('#wb-preview')) syncPreview();
  }

  // Guess editing: a sent guess shows as a card with Change guess. Typing shows the number
  // the way the board will print it (70000000 reads 70,000,000), so a slipped zero is easy to see.
  let guessKey = null, guessEdit = false, guessDraft = null, guessAttempt = null, guessPending = false, guessMessage = '';
  function finishGuess(attempt) {
    guessPending = false; guessAttempt = null; guessMessage = '';
    if (guessDraft === attempt.value) { guessDraft = null; guessEdit = false; }
    else if (guessDraft !== null) guessEdit = true;
  }
  function redrawGuess() {
    if (lastEl && lastV && lastApi && lastV.phase === 'guess') phone(lastEl, lastV, lastApi);
  }
  function syncPreview() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const pv = document.getElementById('wb-preview');
    const inp = document.querySelector && document.querySelector('.wb-form input[name="value"]');
    if (!pv || !inp) return;
    const raw = String(inp.value || '').trim();
    const n = raw === '' ? NaN : Number(raw);
    const unit = pv.getAttribute('data-unit');
    pv.innerHTML = Number.isFinite(n) ? 'Reads as <b>' + esc(fmtNum(n)) + '</b>' + (unit ? ' ' + esc(unit) : '') : '';
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('input', (e) => {
      if (!e.target?.closest?.('.wb-form')) return;
      guessDraft = e.target.value;
      syncPreview();
      if (!guessPending && guessAttempt && guessAttempt.value !== guessDraft) { guessAttempt = null; guessMessage = ''; redrawGuess(); }
    });
    document.addEventListener('submit', (e) => {
      if (!e.target?.classList?.contains('wb-form')) return;
      if (!lastApi?.submitWitsGuess) { guessDraft = null; guessEdit = false; setTimeout(redrawGuess, 0); return; }
      e.preventDefault();
      if (guessPending || lastV?.phase !== 'guess') return;
      const value = e.target.elements.namedItem('value').value;
      if (!value.trim()) return;
      guessDraft = value;
      const scope = lastApi.witsGuessScope;
      if (!guessAttempt || guessAttempt.value !== value || guessAttempt.scope !== scope) {
        const parts = crypto.getRandomValues(new Uint32Array(3));
        guessAttempt = { id: Array.from(parts, (n) => n.toString(36)).join('-'), value, scope };
      }
      const attempt = guessAttempt, key = guessKey;
      guessPending = true; guessMessage = 'Sending your guess…'; redrawGuess();
      lastApi.submitWitsGuess(attempt, (result) => {
        if (guessKey !== key || guessAttempt !== attempt || lastV?.phase !== 'guess') return;
        if (result.status === 'accepted') {
          // The synchronized game view, not the receipt alone, confirms what was shown on the board.
          guessPending = false;
          guessMessage = 'Guess accepted. Waiting for the game to catch up.';
          redrawGuess();
          return;
        }
        guessPending = false;
        if (result.status !== 'unconfirmed' || guessDraft !== attempt.value) guessAttempt = null;
        guessMessage = result.message || 'Couldn’t submit your guess.';
        redrawGuess();
      });
    });
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#wb-reguess')) {
        guessEdit = true;
        if (lastEl && lastV && lastApi) phone(lastEl, lastV, lastApi);
        const inp = document.querySelector('.wb-form input[name="value"]');
        if (inp) { inp.focus(); if (inp.select) inp.select(); }
      } else if (t.closest('#wb-keep')) {
        if (guessPending) return;
        guessEdit = false; guessDraft = null; guessAttempt = null; guessMessage = '';
        redrawGuess();
      }
    });
  }

  // Phones stay silent; a short buzz says how your bet went.
  let phHold = null, phHoldUntil = 0;
  function buzzResult(v) {
    const d = v.me && typeof v.me.delta === 'number' ? v.me.delta : 0;
    if (typeof navigator === 'undefined' || !navigator.vibrate || !d) return;
    try { navigator.vibrate(d > 0 ? [30, 60, 30, 60, 60] : 120); } catch (e) { /* ignore */ }
  }

  // Music: the casino lounge mix, tense for the last round.
  function music(v) { return v && v.finalRound && v.phase !== 'over' ? 'tense' : 'casino'; }

  // quietPhases: no shell whoosh on phase changes; tv() plays its own sounds.
  // Look setting: Casino Felt (default), Monte Carlo or Vegas Neon. The shell puts the id on
  // body[data-gtheme]; witsbets.css does the rest.
  const LOOKS = ['felt', 'monaco', 'vegas'];
  const themeOf = (settings) => (settings && LOOKS.indexOf(settings.look) >= 0 ? settings.look : 'felt');
  PG.register('witsbets', { art, tv, phone, mood: 'casino', music, quietPhases: true, themeOf });
})();
