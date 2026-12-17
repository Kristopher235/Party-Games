// Quiz Night screens. TV = a game-show stage: the question under one
// spotlight, four colored answers, a timer bar, and the navy leaderboard on
// the side. Phone = tap your answer (or your stake on the final question).
// Nobody's pick is shown until the reveal; then each answer shows who
// picked it and the right one lights up.
(function () {
  const esc = PG.esc;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const SHAPES = ['▲', '◆', '●', '■'];
  const CAT = { general: 'General', sports: 'Sports', entertainment: 'Entertainment', videogames: 'Video Games', music: 'Music', geography: 'Geography', science: 'Science', history: 'History', all: 'All' };
  // Final bet tag on the TV: "All in", the points, or "No bet".
  const stakeLabel = (st) => (st.allIn ? 'All in' : st.pts > 0 ? st.pts + ' pts' : 'No bet');
  const timer = (v) => (v.timerEnds ? '<span class="qn-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const nowOf = (api) => (api && typeof api.now === 'function' ? api.now() : Date.now());

  // Timer bar that drains to the deadline. The style string is worked out
  // once per deadline and reused on every re-render, so the render patcher
  // never touches it and the CSS animation runs smoothly to the end.
  const barCache = new Map();
  function timerBar(v, api, total) {
    if (!v.timerEnds || !total) return '';
    let st = barCache.get(v.timerEnds);
    if (!st) {
      const left = Math.max(0, Math.min(total, (v.timerEnds - nowOf(api)) / 1000));
      st = 'animation-duration:' + total.toFixed(2) + 's;animation-delay:-' + (total - left).toFixed(2) + 's';
      barCache.set(v.timerEnds, st);
      if (barCache.size > 20) barCache.delete(barCache.keys().next().value);
    }
    return '<div class="qn-tbar"><i style="' + st + '"></i></div>';
  }
  const phaseTotal = (v) => (v.phase === 'bet' ? 30 : v.phase === 'question' ? (v.questionTime || 20) : 0);

  // Rank movement vs the standings at the start of this round: green up,
  // red down, grey dash for no change. Null move (round 1) shows nothing.
  function moveChip(s) {
    if (!s || s.move === null || s.move === undefined) return '';
    if (s.move > 0) return '<span class="qn-mv up">▲' + s.move + '</span>';
    if (s.move < 0) return '<span class="qn-mv down">▼' + (-s.move) + '</span>';
    return '<span class="qn-mv same">–</span>';
  }
  // Points gained this round, signed (the final-round bet can lose points).
  function gainedHtml(s) {
    if (!s.gained) return '';
    return '<em class="' + (s.gained > 0 ? 'up' : 'down') + '">' + (s.gained > 0 ? '+' : '') + s.gained + '</em>';
  }

  // Logo (Dec 2026 set): Spotlight. A big question mark lit up on a stage.
  // Fills the hub tile like the original six: 200x125 viewBox, no frame, lettering as paths.
  function art() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 125" role="img" aria-label="Quiz Night"><defs><linearGradient id="qnw-bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12294a"/><stop offset="1" stop-color="#071120"/></linearGradient><linearGradient id="qnw-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8" stop-opacity=".6"/><stop offset="1" stop-color="#38bdf8" stop-opacity=".1"/></linearGradient><clipPath id="qnw-cl"><rect x="8" y="6" width="184" height="113" rx="14"/></clipPath></defs><rect x="8" y="6" width="184" height="113" rx="14" fill="url(#qnw-bd)"/><g clip-path="url(#qnw-cl)"><path d="M20 6 H34 L76 104 H50 Z" fill="#38bdf8" opacity=".14"/><path d="M166 6 H180 L150 104 H124 Z" fill="#38bdf8" opacity=".14"/><path d="M88 6 H112 L156 104 H44 Z" fill="url(#qnw-beam)"/></g><ellipse cx="100" cy="106" rx="62" ry="9" fill="#0c4a6e"/><ellipse cx="100" cy="102" rx="62" ry="9" fill="#38bdf8"/><path d="M91.67 83.64H105.70V82.16C105.70 78.02 109.55 75.56 114.35 72.48C119.60 69.12 122.10 64.24 122.10 57.88C122.10 48.03 113.04 41.06 100.04 41.06C86.34 41.06 77.23 49.59 77.23 61.24H92.49C92.49 56.81 95.40 53.86 99.79 53.86C103.73 53.86 106.43 56.32 106.43 59.85C106.43 62.72 104.67 65.26 100.90 67.11C93.80 70.59 91.67 73.87 91.67 81.26ZM98.93 103.77C103.65 103.77 107.46 99.96 107.46 95.24C107.46 90.53 103.65 86.71 98.93 86.71C94.21 86.71 90.40 90.53 90.40 95.24C90.40 99.96 94.21 103.77 98.93 103.77Z" fill="#071120" opacity=".45" transform="translate(0 3)"/><path d="M91.67 79.64H105.70V78.16C105.70 74.02 109.55 71.56 114.35 68.48C119.60 65.12 122.10 60.24 122.10 53.88C122.10 44.03 113.04 37.06 100.04 37.06C86.34 37.06 77.23 45.59 77.23 57.24H92.49C92.49 52.81 95.40 49.86 99.79 49.86C103.73 49.86 106.43 52.32 106.43 55.85C106.43 58.72 104.67 61.26 100.90 63.11C93.80 66.59 91.67 69.87 91.67 77.26ZM98.93 99.77C103.65 99.77 107.46 95.96 107.46 91.24C107.46 86.53 103.65 82.71 98.93 82.71C94.21 82.71 90.40 86.53 90.40 91.24C90.40 95.96 94.21 99.77 98.93 99.77Z" fill="#eaf6ff"/><path d="M34 26 Q35.44 32.56 42 34 Q35.44 35.44 34 42 Q32.56 35.44 26 34 Q32.56 32.56 34 26Z" fill="#ffd54a"/><path d="M164 37 Q165.26 42.74 171 44 Q165.26 45.26 164 51 Q162.74 45.26 157 44 Q162.74 42.74 164 37Z" fill="#ffd54a"/><path d="M150 17.5 Q150.81 21.19 154.5 22 Q150.81 22.81 150 26.5 Q149.19 22.81 145.5 22 Q149.19 21.19 150 17.5Z" fill="#ffd54a"/><path d="M50 65.5 Q50.81 69.19 54.5 70 Q50.81 70.81 50 74.5 Q49.19 70.81 45.5 70 Q49.19 69.19 50 65.5Z" fill="#ffd54a"/></svg>';
  }

  // Per-player progress row: done ones pop up with a green check. On the
  // final question each avatar carries its stake tag ("All in", "50%").
  function progRow(v, doneIds) {
    if (!v.scores || !v.scores.length) return '';
    const done = new Set(doneIds || []);
    const stake = {};
    (v.stakes || []).forEach((s) => { stake[s.id] = s; });
    return '<div class="qn-prog-row">' + v.scores.map((s) => {
      const st = stake[s.id];
      const tag = st ? '<small class="qn-stake' + (st.allIn ? ' allin' : '') + '">' + stakeLabel(st) + '</small>' : '';
      return '<div class="qn-prog-p' + (done.has(s.id) ? ' done' : '') + '">' + PG.avatar(s) + '<span class="qn-prog-nm">' + esc(s.name) + '</span>' + tag + '</div>';
    }).join('') + '</div>';
  }

  // Side leaderboard. The leader wears the crown; a new leader this round
  // gets the crown dropped on with a bounce (rows slide via fx.js).
  function scoreRows(v) {
    const showMove = v.phase === 'reveal' || v.phase === 'over';
    const top = v.scores.length ? v.scores[0].score : 0;
    return v.scores.map((s) => {
      const lead = top > 0 && s.score === top;
      const fresh = lead && showMove && s.prevRank !== null && s.prevRank !== undefined && s.prevRank !== 1;
      return '<div class="qn-row' + (showMove ? ' mv' : '') + (lead ? ' lead' : '') + '"><span class="rk">' + s.rank + '</span>' +
        '<span class="qn-av">' + PG.avatar(s) + (lead ? '<span class="qn-crown' + (fresh ? ' new' : '') + '" role="img" aria-label="Current leader">' + PG.icon('crown') + '</span>' : '') + '</span>' +
        '<span class="nm">' + esc(s.name) + '</span>' + (showMove ? gainedHtml(s) + moveChip(s) : '') + '<b>' + s.score + '</b></div>';
    }).join('');
  }

  // Round pips in the side header: done, current, and a star for the final.
  function pips(v) {
    let h = '';
    for (let i = 1; i <= v.rounds; i++) {
      const cls = i < v.round ? 'done' : i === v.round ? 'cur' : '';
      h += '<i class="' + cls + (i === v.rounds ? ' fin' : '') + '"></i>';
    }
    return '<div class="qn-pips" aria-label="Round ' + v.round + ' of ' + v.rounds + '">' + h + '</div>';
  }

  // The four answers. At the reveal the right one lights up (its letter
  // turns into a check), the rest dim one by one, and each answer shows the
  // avatars of who picked it. The fastest right answer gets a bolt.
  function optionGrid(v, revealed, meId) {
    if (!v.q) return '';
    const fastId = v.fastest ? v.fastest.id : null;
    return '<div class="qn-opts' + (revealed ? ' revealed' : '') + '">' + v.q.options.map((o, i) => {
      const right = revealed && v.correct === i;
      const cls = 'qn-opt' + (right ? ' right' : '') + (revealed && !right ? ' dim' : '');
      const pickers = revealed ? (v.answered || []).filter((a) => a.choice === i) : [];
      const pk = pickers.length ? '<span class="qn-pk">' + pickers.map((a, k) =>
        '<span class="qn-pk-a' + (a.id === fastId ? ' fast' : '') + (a.id === meId ? ' me' : '') + '" style="--k:' + k + '">' + PG.avatar(a) + (a.id === fastId ? PG.icon('bolt', 'qn-fast-mark') : '') + '</span>').join('') + '</span>' : '';
      return '<div class="' + cls + '"><span class="qn-letter">' + (right ? '✓' : LETTERS[i]) + '</span><span class="qn-text">' + esc(o) + '</span>' + pk + '</div>';
    }).join('') + '</div>';
  }

  // One line under the answers at the reveal.
  function revealLine(v) {
    const n = (v.answered || []).length;
    if (!n) return '<div class="qn-rline">Nobody answered in time.</div>';
    const right = v.answered.filter((a) => a.correct).length;
    let txt = right === 0 ? 'Nobody got it.' : right === n && n > 1 ? 'Everyone got it!' : right + ' of ' + n + ' got it.';
    if (v.fastest) txt += ' <span class="qn-fast">' + PG.icon('bolt') + ' Fastest: <b>' + esc(v.fastest.name) + '</b> ' + v.fastest.secs + 's</span>';
    return '<div class="qn-rline">' + txt + '</div>';
  }

  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }

  // ---------------------------------------------------------------- sound (TV only)
  // Final bets: sting. New question: flip (a riser on the final). Each
  // answer locking in: a lock-in bell that climbs in pitch. A final bet in: a chip.
  // Answers locked: a buzzer if time ran out, then a drumroll (a riser if
  // nobody answered) while the right answer is held back. Then the reveal sting,
  // a cheer or a groan, and the score tally. The last five seconds of a
  // clock tick from the shell.
  const later = [];
  function soon(ms, fn) { later.push(setTimeout(fn, ms)); }
  function hush() { while (later.length) clearTimeout(later.pop()); }
  function sounds(v, api) {
    const p = api.prev;
    if (!p) return;
    const newQ = v.phase === 'question' && (p.phase !== 'question' || (p.q && v.q && p.q.text !== v.q.text));
    if (v.phase !== p.phase || newQ) hush();
    if (v.phase === 'bet' && p.phase !== 'bet') api.sfx('sting');
    else if (newQ) api.sfx(v.isFinal && p.phase === 'bet' ? 'riser' : 'flip');
    else if (v.phase === 'reveal' && p.phase !== 'reveal') {
      const missing = (v.answered || []).length < (v.totalPlayers || 0); // time ran out (or the host cut it short)
      if (missing) api.sfx('timeup', { vol: 0.7 });
      if (p.phase !== 'question') { payoffSounds(v, api); return; }
      // A drumroll while the right answer is held back (a riser if nobody answered). The roll is
      // timed so its last hit lands on the reveal sting; after a time-up buzz it plays a bit faster.
      const sus = susMs(v), at = Math.max(missing ? 300 : 0, sus - DRUM_MS);
      if ((v.answered || []).length) soon(at, () => api.sfx('drumroll', { rate: Math.min(1.35, Math.max(1, DRUM_MS / (sus - at))) }));
      else soon(at, () => api.sfx('riser'));
      soon(susMs(v), () => payoffSounds(v, api));
    } else if (v.phase === p.phase && v.phase === 'question' && v.answeredCount > (p.answeredCount || 0)) {
      api.sfx('lock', { rate: 0.95 + Math.min(v.answeredCount, 8) * 0.02 });
    } else if (v.phase === p.phase && v.phase === 'bet' && (v.betDone || []).length > (p.betDone || []).length) api.sfx('chip');
  }
  // The payoff, when the suspense ends: the sting, a cheer if most got it
  // (else a groan), then the tally as the leaderboard lets go.
  function payoffSounds(v, api) {
    const n = (v.answered || []).length;
    const right = (v.answered || []).filter((a) => a.correct).length;
    api.sfx('reveal');
    soon(800, () => api.sfx(right && right * 2 >= n ? 'cheer' : 'bad'));
    if (right) soon(HOLD_MS, () => api.sfx('score'));
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.scores.find((s) => s.id === v.winners[0]) : null;
    // A tie names everyone who shares first. If nobody scored, say so plainly.
    const tiedNames = v.winners && v.winners.length > 1 ? v.winners.map((id) => (v.scores.find((s) => s.id === id) || {}).name).filter(Boolean) : [];
    const title = win ? esc(win.name) + ' wins!'
      : tiedNames.length ? 'A tie! ' + esc(tiedNames.length > 3 ? tiedNames.length + ' players' : tiedNames.slice(0, -1).join(', ') + ' and ' + tiedNames[tiedNames.length - 1]) + ' share first.'
      : 'Nobody scored this time.';
    const many = (v.scores || []).length > 8;
    return '<div class="qn-tv over' + (many ? ' many' : '') + '"><div class="qn-over">' +
      '<div class="qn-k">Game over</div>' +
      '<h1>' + title + '</h1>' +
      '<div class="qn-board">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="qn-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  // The reveal is staged on this screen from the moment it arrives: the
  // suspense (the right answer held back, SUS_MS, longer on the final), then
  // the answer lights up while the side panel keeps the scores from before
  // (HOLD_MS), then it lets go (count-up, rank slide, crown).
  const HOLD_MS = 1700;
  const DRUM_MS = 1250; // the drumroll voice: roll length up to its last hit
  const susMs = (v) => (v.isFinal ? 1700 : 1200);
  let hold = null, holdTimers = [], lastTv = null;
  const suspense = (v, api) => !!(hold && hold.step === v.step && nowOf(api) < hold.sus);
  function tv(el, v, api) {
    // Room updates redraw the same view (api.fresh false): no new sounds or timers then.
    const fresh = api.fresh !== false;
    if (fresh) sounds(v, api);
    if (fresh && v.phase === 'reveal' && api.prev && api.prev.phase === 'question' && api.prev.scores) {
      const t0 = nowOf(api), sus = susMs(v);
      hold = { step: v.step, sus: t0 + sus, until: t0 + sus + HOLD_MS, v: { phase: 'question', scores: api.prev.scores } };
      holdTimers.forEach(clearTimeout);
      const redraw = () => { if (lastTv && hold && lastTv.v.step === hold.step) draw(lastTv.el, lastTv.v, lastTv.api); };
      holdTimers = [setTimeout(redraw, sus + 30), setTimeout(redraw, sus + HOLD_MS + 30)];
    }
    lastTv = { el, v, api };
    draw(el, v, api);
  }
  function draw(el, v, api) {
    if (v.phase === 'over') { hush(); api.render(el, overHtml(v, api)); return; }
    const many = (v.scores || []).length > 8;
    const label = (v.isFinal ? 'Final question' : 'Question ' + v.round) + (v.q && v.phase !== 'bet' ? ' · ' + esc(CAT[v.q.category] || 'Trivia') : '');
    let head = '', main = '', ctl = '';
    if (v.phase === 'bet') {
      head = '<div class="qn-k">Final question</div>' +
        '<div class="qn-mark">?</div>' +
        '<div class="qn-big">Place your bets</div>' +
        (v.finalCategory ? '<div class="qn-sub">Category: <b>' + esc(CAT[v.finalCategory] || v.finalCategory) + '</b></div>' : '') +
        '<div class="qn-sub">Stake part of your score before you see the question. Right wins your stake. Wrong loses it.</div>';
      main = timerBar(v, api, phaseTotal(v)) + '<div class="qn-prog"><b>' + (v.betDone || []).length + '</b> of ' + v.totalPlayers + ' bets in ' + timer(v) + '</div>' + progRow(v, v.betDone);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show the question ›</button>' : '';
    } else if (v.phase === 'question') {
      head = '<div class="qn-k">' + label + '</div>' +
        '<div class="qn-q">' + esc(v.q ? v.q.text : '') + '</div>';
      main = optionGrid(v, false) + timerBar(v, api, phaseTotal(v)) +
        '<div class="qn-prog"><b>' + v.answeredCount + '</b> of ' + v.totalPlayers + ' answered ' + timer(v) + '</div>' +
        progRow(v, (v.answered || []).map((a) => a.id));
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next" data-confirm="Reveal now? Anyone who has not answered misses this question.">Reveal now ›</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="skip" data-confirm="Skip this question? Answers so far are thrown out.">Skip question ›</button>' : '';
    } else if (v.phase === 'reveal' && suspense(v, api)) {
      // Answers are locked: the right one is held back for a moment.
      head = '<div class="qn-k">' + label + '</div>' +
        '<div class="qn-q small">' + esc(v.q ? v.q.text : '') + '</div>';
      main = optionGrid(v, false) + '<div class="qn-suspense">' + ((v.answered || []).length ? 'Answers locked. The right answer is…' : 'Time is up. The right answer is…') + '</div>' +
        (v.stakes ? progRow(v, []) : '');
    } else if (v.phase === 'reveal') {
      head = '<div class="qn-k">' + label + '</div>' +
        '<div class="qn-q small">' + esc(v.q ? v.q.text : '') + '</div>';
      main = optionGrid(v, true) + revealLine(v) + (v.stakes ? progRow(v, []) : '');
      ctl = (v.timerEnds ? '<div class="qn-auto">' + (v.isFinal ? 'Final scores' : 'Next question') + ' in <span data-ends="' + v.timerEnds + '" data-quiet></span></div>' : '') +
        (api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (v.isFinal ? 'Final scores ›' : 'Next question ›') + '</button>' : '');
    }
    const held = v.phase === 'reveal' && hold && hold.step === v.step && nowOf(api) < hold.until;
    // Two stage lights sweep behind the question while people answer (CSS hides them in other phases).
    api.render(el, '<div class="qn-tv' + (many ? ' many' : '') + '" data-phase="' + v.phase + '"><div class="qn-lights" aria-hidden="true"><i></i><i></i></div><main class="qn-main"><div class="qn-head">' + head + '</div><div class="qn-dev">' + main + '</div></main>' +
      '<aside class="qn-side"><div class="qn-side-h"><span class="qn-k">' + (v.isFinal ? 'Final round' : 'Round ' + v.round + ' of ' + v.rounds) + '</span>' + pips(v) + '</div>' +
      '<div class="qn-rows">' + scoreRows(held ? hold.v : v) + '</div><div class="qn-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  // Final bet: a slider for any amount from 0 to everything (Kris, Dec 11),
  // like Wits & Bets. The amount lives here so a re-render keeps it.
  let wAmt = 0, wBase = 0, wKey = null;
  const wStep = (base) => (base >= 200 ? 10 : base >= 50 ? 5 : 1);
  const wClamp = (a) => Math.max(0, Math.min(wBase, Math.round(Number(a) || 0)));
  function wLine(a) { return a > 0 ? 'Right: <b class="up">+' + a + '</b>. Wrong: <b class="down">−' + a + '</b>.' : 'No bet. Your ' + wBase + ' points are safe.'; }
  function wLock(a) { return a <= 0 ? 'Bet nothing' : a >= wBase ? 'Go all in: ' + a : 'Bet ' + a + ' points'; }
  function syncWager() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const box = document.getElementById('qn-wager');
    if (!box) return;
    const r = document.getElementById('qn-amt');
    if (r && Number(r.value) !== wAmt) r.value = wAmt;
    const pct = wBase ? (wAmt / wBase) * 100 : 0;
    box.style.setProperty('--p', pct.toFixed(1) + '%');
    box.classList.toggle('allin', wBase > 0 && wAmt >= wBase);
    const out = document.getElementById('qn-amtout'); if (out) out.textContent = wAmt;
    const line = document.getElementById('qn-wline'); if (line) line.innerHTML = wLine(wAmt);
    const lock = document.getElementById('qn-lock'); if (lock) lock.textContent = wLock(wAmt);
    box.querySelectorAll('.qn-wq').forEach((q) => q.classList.toggle('sel', Number(q.dataset.v) === wAmt));
    box.querySelectorAll('.qn-wstep').forEach((s) => { s.disabled = Number(s.dataset.step) < 0 ? wAmt <= 0 : wAmt >= wBase; });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('input', (e) => { if (e.target && e.target.id === 'qn-amt') { wAmt = wClamp(e.target.value); syncWager(); } });
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t || !t.closest('#qn-wager')) return;
      const q = t.closest('.qn-wq');
      const s = t.closest('.qn-wstep');
      if (q) { wAmt = wClamp(q.dataset.v); syncWager(); }
      else if (s && !s.disabled) {
        // Steps snap to the step size, then move by one step.
        const st = wStep(wBase); const dir = Number(s.dataset.step);
        wAmt = wClamp(dir > 0 ? Math.floor(wAmt / st) * st + st : Math.ceil(wAmt / st) * st - st);
        syncWager();
      }
    });
  }
  function betButtons(v) {
    const me = v.me || {};
    const base = me.betBase !== null && me.betBase !== undefined ? me.betBase : (me.score || 0);
    if (me.bet !== null && me.bet !== undefined) {
      if (base <= 0) return '<div class="qn-pcard"><div class="big">Nothing to stake</div><p>You have 0 points, so this one is just for fun. Get ready.</p></div>';
      const pts = me.bet;
      return '<div class="qn-pcard"><div class="big">' + (pts === 0 ? 'No bet' : pts >= base ? 'All in: ' + pts : 'Bet locked: ' + pts) + '</div><p>' +
        (pts === 0 ? 'Your ' + base + ' points are safe.' : 'Right: +' + pts + '. Wrong: −' + pts + '.') + '</p></div>';
    }
    const key = v.step + ':' + base;
    if (wKey !== key) { wKey = key; wBase = base; wAmt = Math.floor(base / 2 / wStep(base)) * wStep(base); }
    wBase = base; wAmt = wClamp(wAmt);
    const half = Math.floor(base / 2);
    const quick = [[0, 'None']].concat(half > 0 && half < base ? [[half, 'Half']] : []).concat([[base, 'All in']]);
    const pct = base ? (wAmt / base) * 100 : 0;
    return '<p class="qn-hint">You have <b>' + base + '</b> points. Right wins your bet. Wrong loses it.</p>' +
      '<div class="qn-wager' + (wAmt >= base ? ' allin' : '') + '" id="qn-wager" data-form style="--p:' + pct.toFixed(1) + '%">' +
      '<i class="qn-wstamp">All in</i>' +
      '<div class="qn-wtop"><div class="qn-wamt"><b id="qn-amtout">' + wAmt + '</b><small>pts</small></div>' +
      '<div class="qn-wquick">' + quick.map(([a, l]) => '<button type="button" class="qn-wq' + (a === base ? ' all' : '') + (a === wAmt ? ' sel' : '') + '" data-v="' + a + '">' + l + '</button>').join('') + '</div></div>' +
      '<div class="qn-wrow"><button type="button" class="qn-wstep" data-step="-1" aria-label="Less"' + (wAmt <= 0 ? ' disabled' : '') + '>−</button>' +
      '<input type="range" id="qn-amt" name="amount" min="0" max="' + base + '" step="1" value="' + wAmt + '" aria-label="How many points to bet">' +
      '<button type="button" class="qn-wstep" data-step="1" aria-label="More"' + (wAmt >= base ? ' disabled' : '') + '>+</button></div>' +
      '<p class="qn-wline" id="qn-wline">' + wLine(wAmt) + '</p>' +
      '<button class="btn btn-primary btn-big btn-block qn-lock" id="qn-lock" data-act="bet">' + wLock(wAmt) + '</button></div>';
  }

  function answerButtons(v) {
    const me = v.me || {};
    if (me.answered) {
      return '<div class="qn-pcard"><div class="big">Locked in: ' + LETTERS[me.choice] + '</div><p>' + esc(v.q.options[me.choice]) + '</p><p>Waiting for the others…</p></div>';
    }
    return '<div class="qn-ans">' + v.q.options.map((o, i) =>
      '<button class="btn btn-primary qn-answer" data-act="answer" data-choice="' + i + '"><span class="qn-letter">' + LETTERS[i] + '</span><span class="qn-atext">' + esc(o) + '</span><span class="qn-shape" aria-hidden="true">' + SHAPES[i] + '</span></button>').join('') + '</div>' +
      '<p class="qn-hint">' + (v.isFinal ? 'No speed bonus now. Just get it right.' : 'First tap locks in. Faster scores more.') + '</p>';
  }

  let phHold = null, phHoldUntil = 0, lastPh = null;
  function phone(el, v, api) {
    const me = v.me || {};
    const meId = api.me && api.me.id;
    lastPh = { el, v, api };
    // Same suspense as the TV: the right answer lands on every screen together.
    if (api.fresh !== false && v.phase === 'reveal' && api.prev && api.prev.phase === 'question' && phHold !== v.step) {
      phHold = v.step; phHoldUntil = nowOf(api) + susMs(v);
      setTimeout(() => { const t = lastPh; if (t && t.v.step === v.step && t.v.phase === 'reveal') { phone(t.el, t.v, t.api); buzzResult(t.v); } }, susMs(v) + 30);
    }
    const sus = v.phase === 'reveal' && phHold === v.step && nowOf(api) < phHoldUntil;
    // During the suspense the strip shows the score from before this question (no spoilers).
    const shown = (me.score || 0) - (sus ? (me.pts || 0) : 0);
    const cat = v.q && v.phase !== 'bet' ? esc(CAT[v.q.category] || 'Trivia') : '';
    let body = '<div class="qn-strip"><span>' + (v.isFinal ? '<b>Final</b>' : 'Q <b>' + v.round + '</b>/' + v.rounds) + (cat ? ' · ' + cat : '') + '</span><span>Score <b>' + shown + '</b></span>' + timer(v) + '</div>' +
      (v.phase === 'question' || v.phase === 'bet' ? timerBar(v, api, phaseTotal(v)) : '');
    if (v.phase === 'over') {
      // Tied players share a rank, so use the row's rank, not the list position.
      const mine = v.scores.find((s) => s.id === meId);
      const won = !!(v.winners && v.winners.includes(meId));
      const tied = won && v.winners.length > 1;
      // The top 3 and you fit one screen; the full list is on the TV.
      const rows = v.scores.filter((s, i) => i < 3 || s.id === meId);
      body += '<div class="qn-pcard"><div class="big">' + (tied ? 'Tied for 1st!' : won ? 'You won!' : 'Game over') + '</div>' +
        (mine ? '<p>You finished #' + mine.rank + ' with ' + (me.score || 0) + ' points</p>' : '') + '</div>' +
        (api.isHost ? '<div class="row qn-over-ph"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        rows.map((s) => '<div class="player-row' + (s.id === meId ? ' qn-me' : '') + '"><span class="qn-rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s) + '<b>' + s.score + '</b></div>').join('') +
        statsHtml(v);
    } else if (v.phase === 'bet') {
      body += '<div class="qn-role"><span>Final question</span></div>' +
        (v.finalCategory ? '<p class="qn-hint qn-fcat">Category: <b>' + esc(CAT[v.finalCategory] || v.finalCategory) + '</b></p>' : '') + betButtons(v) +
        '<div class="qn-prog">' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</div>' +
        (api.isController ? '<div class="qn-host"><button class="btn btn-ghost btn-sm" data-act="next">Show the question</button></div>' : '');
    } else if (v.phase === 'question') {
      const qtext = v.q ? v.q.text : '';
      body += '<div class="qn-qcard' + (qtext.length > 90 ? ' long' : '') + '">' + esc(qtext) + '</div>' + answerButtons(v) +
        '<div class="qn-prog">' + v.answeredCount + ' of ' + v.totalPlayers + ' answered</div>' +
        (api.isController ? '<div class="qn-host"><button class="btn btn-ghost btn-sm" data-act="skip" data-confirm="Skip this question? Answers so far are thrown out.">Skip question</button><button class="btn btn-ghost btn-sm" data-act="next" data-confirm="Reveal now? Anyone who has not answered misses this question.">Reveal now</button></div>' : '');
    } else if (sus) {
      body += '<div class="qn-pcard qn-wait-card"><div class="big">' + (me.answered ? 'Answer locked' : 'Time is up') + '</div><p>' + (api.mode === 'phones' ? 'The right answer is…' : 'Eyes on the TV…') + '</p></div>';
    } else if (v.phase === 'reveal') {
      const answered = me.correct !== null && me.correct !== undefined;
      const isFastest = v.fastest && v.fastest.id === meId;
      const pts = me.pts !== null && me.pts !== undefined ? me.pts : 0;
      const tone = !answered ? 'none' : me.correct ? 'yes' : 'no';
      body += '<div class="qn-pcard qn-res-' + tone + '"><div class="big">' + (!answered ? 'Too slow!' : me.correct ? '✓ Right!' : '✗ Wrong') +
        (answered ? ' <span class="qn-pts">' + (pts > 0 ? '+' + pts : pts < 0 ? '−' + (-pts) : '+0') + '</span>' : '') + '</div>' +
        (isFastest ? '<p>' + PG.icon('bolt') + ' Fastest right answer: ' + v.fastest.secs + 's</p>' : '') + '</div>' +
        optionGrid(v, true, meId) +
        (api.isController ? '<button class="btn btn-primary btn-block qn-next" data-act="next">' + (v.isFinal ? 'Final scores' : 'Next question') + '</button>' : '');
    }
    api.render(el, '<div class="qn-ph" data-phase="' + v.phase + '">' + body + '</div>');
    if (v.phase === 'bet') syncWager();
  }

  // Phones stay silent; a short buzz says right or wrong.
  function buzzResult(v) {
    const me = v.me || {};
    if (typeof navigator === 'undefined' || !navigator.vibrate || me.correct === null || me.correct === undefined) return;
    try { navigator.vibrate(me.correct ? [30, 60, 30] : 140); } catch (e) { /* ignore */ }
  }

  // Music: the game-show mix for the quiz, tense for the final bet.
  function music(v) {
    return v && v.isFinal ? 'tense' : 'gameshow';
  }

  // quietPhases: no shell whoosh on phase changes; tv() plays its own sounds.
  // Look setting: Game Show (default), Pub Chalkboard or Studio Lights. The shell puts the id on
  // body[data-gtheme]; quiznight.css does the rest.
  const LOOKS = ['show', 'chalk', 'studio', 'arcade'];
  const themeOf = (settings) => (settings && LOOKS.indexOf(settings.look) >= 0 ? settings.look : 'show');
  PG.register('quiznight', { art, tv, phone, mood: 'gameshow', music, quietPhases: true, themeOf });
})();
