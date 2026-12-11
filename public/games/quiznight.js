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
  const BET_LABEL = { 0: 'Nothing', 0.25: '25%', 0.5: '50%', 1: 'All in' };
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

  function art() {
    return '<div class="qn-art"><svg viewBox="0 0 120 120" width="100%" role="img" aria-label="Quiz Night"><path d="M60 4 L98 112 H22 Z" fill="#ffd54a" opacity=".22"/><rect x="14" y="26" width="92" height="56" rx="8" fill="#1b2a6b" stroke="#ffd54a" stroke-width="5"/><text x="60" y="68" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="sans-serif">?</text><circle cx="26" cy="38" r="3" fill="#ffd54a"/><circle cx="94" cy="38" r="3" fill="#ffd54a"/><rect x="40" y="90" width="40" height="10" rx="5" fill="#e5484d"/><rect x="52" y="82" width="16" height="10" fill="#8a1c24"/></svg></div>';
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
      const tag = st ? '<small class="qn-stake' + (st.frac === 1 ? ' allin' : '') + '">' + BET_LABEL[st.frac] + '</small>' : '';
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
        '<span class="qn-av">' + PG.avatar(s) + (lead ? '<span class="qn-crown' + (fresh ? ' new' : '') + '">👑</span>' : '') + '</span>' +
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
        '<span class="qn-pk-a' + (a.id === fastId ? ' fast' : '') + (a.id === meId ? ' me' : '') + '" style="--k:' + k + '">' + PG.avatar(a) + '</span>').join('') + '</span>' : '';
      return '<div class="' + cls + '"><span class="qn-letter">' + (right ? '✓' : LETTERS[i]) + '</span><span class="qn-text">' + esc(o) + '</span>' + pk + '</div>';
    }).join('') + '</div>';
  }

  // One line under the answers at the reveal.
  function revealLine(v) {
    const n = (v.answered || []).length;
    if (!n) return '<div class="qn-rline">Nobody answered in time.</div>';
    const right = v.answered.filter((a) => a.correct).length;
    let txt = right === 0 ? 'Nobody got it.' : right === n && n > 1 ? 'Everyone got it!' : right + ' of ' + n + ' got it.';
    if (v.fastest) txt += ' <span class="qn-fast">⚡ Fastest: <b>' + esc(v.fastest.name) + '</b> ' + v.fastest.secs + 's</span>';
    return '<div class="qn-rline">' + txt + '</div>';
  }

  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }

  // ---------------------------------------------------------------- sound (TV only)
  // New question: flip. Final bets: sting. Each answer locking in: pop.
  // Reveal: buzzer if time ran out, then the reveal sting, then a cheer or
  // a groan, then the score tally. The last three seconds tick.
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
  function sounds(v, api) {
    const p = api.prev;
    if (!p) return;
    const newQ = v.phase === 'question' && (p.phase !== 'question' || (p.q && v.q && p.q.text !== v.q.text));
    if (v.phase !== p.phase || newQ) { hush(); tickFor = null; }
    if (v.phase === 'bet' && p.phase !== 'bet') api.sfx('sting');
    else if (newQ) api.sfx('flip');
    else if (v.phase === 'reveal' && p.phase !== 'reveal') {
      const n = (v.answered || []).length;
      const missing = n < (v.totalPlayers || 0); // time ran out (or the host cut it short)
      const right = (v.answered || []).filter((a) => a.correct).length;
      if (missing) api.sfx('timeup');
      soon(missing ? 450 : 0, () => api.sfx('reveal'));
      soon(missing ? 1250 : 800, () => api.sfx(right && right * 2 >= n ? 'cheer' : 'bad'));
      if (right) soon(1900, () => api.sfx('score'));
    } else if (v.phase === p.phase && v.phase === 'question' && v.answeredCount > (p.answeredCount || 0)) api.sfx('pop');
    else if (v.phase === p.phase && v.phase === 'bet' && (v.betDone || []).length > (p.betDone || []).length) api.sfx('pop');
    if (v.phase === 'question' || v.phase === 'bet') ticks(v, api);
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.scores.find((s) => s.id === v.winners[0]) : null;
    const many = (v.scores || []).length > 8;
    return '<div class="qn-tv over' + (many ? ' many' : '') + '"><div class="qn-over">' +
      '<div class="qn-k">Game over</div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
      '<div class="qn-board">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="qn-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  // Reveal hold: for the first HOLD_MS of a reveal the side panel keeps the
  // scores from just before it, then lets go (count-up, rank slide, crown).
  const HOLD_MS = 1700;
  let hold = null, holdTimer = null, lastTv = null;
  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'reveal' && api.prev && api.prev.phase === 'question' && api.prev.scores) {
      hold = { step: v.step, until: nowOf(api) + HOLD_MS, v: { phase: 'question', scores: api.prev.scores } };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { if (lastTv && hold && lastTv.v.step === hold.step) draw(lastTv.el, lastTv.v, lastTv.api); }, HOLD_MS + 30);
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
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Reveal now ›</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="skip">Skip question ›</button>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="qn-k">' + label + '</div>' +
        '<div class="qn-q small">' + esc(v.q ? v.q.text : '') + '</div>';
      main = optionGrid(v, true) + revealLine(v) + (v.stakes ? progRow(v, []) : '');
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (v.isFinal ? 'Final scores ›' : 'Next question ›') + '</button>' : '';
    }
    const held = v.phase === 'reveal' && hold && hold.step === v.step && nowOf(api) < hold.until;
    api.render(el, '<div class="qn-tv' + (many ? ' many' : '') + '" data-phase="' + v.phase + '"><main class="qn-main"><div class="qn-head">' + head + '</div><div class="qn-dev">' + main + '</div></main>' +
      '<aside class="qn-side"><div class="qn-side-h"><span class="qn-k">' + (v.isFinal ? 'Final round' : 'Round ' + v.round + ' of ' + v.rounds) + '</span>' + pips(v) + '</div>' +
      '<div class="qn-rows">' + scoreRows(held ? hold.v : v) + '</div><div class="qn-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function betButtons(v) {
    const me = v.me || {};
    const base = me.betBase !== null && me.betBase !== undefined ? me.betBase : (me.score || 0);
    if (me.bet !== null && me.bet !== undefined) {
      if (base <= 0) return '<div class="qn-pcard"><div class="big">Nothing to stake</div><p>You have 0 points, so this one is just for fun. Get ready.</p></div>';
      const pts = Math.floor(base * me.bet);
      return '<div class="qn-pcard"><div class="big">' + (me.bet === 0 ? 'No bet' : 'Bet locked: ' + pts) + '</div><p>' +
        (me.bet === 0 ? 'Your ' + base + ' points are safe.' : 'Right: +' + pts + '. Wrong: −' + pts + '.') + '</p></div>';
    }
    return '<p class="qn-hint">You have <b>' + base + '</b> points. Right wins your stake. Wrong loses it.</p>' +
      '<div class="qn-bets">' + [0, 0.25, 0.5, 1].map((f) =>
        '<button class="btn btn-primary btn-big qn-bet' + (f === 1 ? ' allin' : '') + '" data-act="bet" data-frac="' + f + '"><span>' + BET_LABEL[f] + '</span><small>' + (f ? Math.floor(base * f) + ' pts' : 'play safe') + '</small></button>').join('') + '</div>';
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

  function phone(el, v, api) {
    const me = v.me || {};
    const meId = api.me && api.me.id;
    const cat = v.q && v.phase !== 'bet' ? esc(CAT[v.q.category] || 'Trivia') : '';
    let body = '<div class="qn-strip"><span>' + (v.isFinal ? '<b>Final</b>' : 'Q <b>' + v.round + '</b>/' + v.rounds) + (cat ? ' · ' + cat : '') + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>' +
      (v.phase === 'question' || v.phase === 'bet' ? timerBar(v, api, phaseTotal(v)) : '');
    if (v.phase === 'over') {
      const mine = v.scores.find((s) => s.id === meId);
      const win = v.winners && v.winners.length === 1 && v.winners[0] === meId;
      body += '<div class="qn-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>You finished #' + (mine ? mine.rank : '?') + ' with ' + (me.score || 0) + ' points</p></div>' +
        (api.isHost ? '<div class="row qn-over-ph"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span class="qn-rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s) + '<b>' + s.score + '</b></div>').join('');
    } else if (v.phase === 'bet') {
      body += '<div class="qn-role"><span>🎰 Final question</span></div>' + betButtons(v) +
        '<div class="qn-prog">' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</div>' +
        (api.isController ? '<div class="qn-host"><button class="btn btn-ghost btn-sm" data-act="next">Show the question</button></div>' : '');
    } else if (v.phase === 'question') {
      body += '<div class="qn-qcard">' + esc(v.q ? v.q.text : '') + '</div>' + answerButtons(v) +
        '<div class="qn-prog">' + v.answeredCount + ' of ' + v.totalPlayers + ' answered</div>' +
        (api.isController ? '<div class="qn-host"><button class="btn btn-ghost btn-sm" data-act="skip">Skip question</button><button class="btn btn-ghost btn-sm" data-act="next">Reveal now</button></div>' : '');
    } else if (v.phase === 'reveal') {
      const answered = me.correct !== null && me.correct !== undefined;
      const isFastest = v.fastest && v.fastest.id === meId;
      const pts = me.pts !== null && me.pts !== undefined ? me.pts : 0;
      const tone = !answered ? 'none' : me.correct ? 'yes' : 'no';
      body += '<div class="qn-pcard qn-res-' + tone + '"><div class="big">' + (!answered ? 'Too slow!' : me.correct ? '✓ Right!' : '✗ Wrong') +
        (answered ? ' <span class="qn-pts">' + (pts > 0 ? '+' + pts : pts < 0 ? '−' + (-pts) : '+0') + '</span>' : '') + '</div>' +
        (isFastest ? '<p>⚡ Fastest right answer: ' + v.fastest.secs + 's</p>' : '') + '</div>' +
        optionGrid(v, true, meId) +
        (api.isController ? '<button class="btn btn-primary btn-block qn-next" data-act="next">' + (v.isFinal ? 'Final scores' : 'Next question') + '</button>' : '');
    }
    api.render(el, '<div class="qn-ph" data-phase="' + v.phase + '">' + body + '</div>');
  }

  // Music: upbeat game-show funk for the quiz, tense for the final bet.
  function music(v) {
    return v && v.isFinal ? 'tense' : 'writing';
  }

  // quietPhases: no shell whoosh on phase changes; tv() plays its own sounds.
  PG.register('quiznight', { art, tv, phone, mood: 'writing', music, quietPhases: true });
})();
