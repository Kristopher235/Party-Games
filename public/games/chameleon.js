// Chameleon screens. TV = topic card + clue board. Phone = your secret card, your clue, your vote.
// Clues work both ways: on your turn the phone takes a typed word OR "I said it out loud".
(function () {
  const esc = PG.esc;
  const COLS = ['A', 'B', 'C', 'D'];
  const HEADS = ['#ff5a6e', '#3d8bff', '#ffb627', '#a66bff', '#17c3b2', '#ff8a3d', '#ff6bc6', '#2fd27a'];
  const headColor = (name) => HEADS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % HEADS.length];

  // A compact chameleon stamp: bulb eye, elbow and curled tail instead of an emoji glyph.
  const CHAMELEON = '<path d="M9.2 15.2c-4.2 0-6.8-2.4-6.8-5.1a3.4 3.4 0 0 1 3.4-3.4 2.4 2.4 0 0 1 2.4 2.4 1.45 1.45 0 0 1-1.45 1.45 1.15 1.15 0 0 1-1.15-1.15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
    '<path fill="currentColor" fill-rule="evenodd" d="M8.4 15.4c.5-3.9 2.7-6.9 5.9-6.9 1 0 1.8.1 2.7.5.3-1.6 1.4-2.6 3-2.6 1.8 0 3.2 1.4 3.2 3.2v2.5c0 1.6-1.4 2.8-3 2.8h-2.4l-1.2 1.4 1.7 2.4H15.9l-1.5-2H11l-.5 2H8.1l.9-3.1zm12-6.8a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9z"/>';
  const lizard = () => '<svg class="ic ch-stamp" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + CHAMELEON + '</svg>';

  function art() {
    let cells = '';
    for (let i = 0; i < 16; i++) {
      const x = 46 + (i % 4) * 28, y = 18 + Math.floor(i / 4) * 23;
      cells += '<rect x="' + x + '" y="' + y + '" width="25" height="20" rx="4" fill="' + (i === 6 ? '#ffcf3f' : '#fff') + '" opacity="' + (i === 6 ? 1 : 0.9) + '"/>';
    }
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg"><rect x="38" y="8" width="128" height="106" rx="12" fill="#0e6b45" opacity=".55"/>' + cells +
      '<g transform="translate(127 65) scale(2.2)" style="color:#f5d265"><circle cx="12" cy="12" r="11" fill="#114a34"/><g transform="translate(1.25 1.25) scale(.9)">' + CHAMELEON + '</g></g></svg>';
  }

  // "tap to peek" card state lives on this phone only
  // An open card closes by itself after 7 s, so it is not left face up on the table. Tap to peek again.
  let peek = false, peekRound = 0, peekTopic = null, peekT = 0;
  const PEEK_MS = 7000;
  function setPeek(on) {
    peek = on;
    clearTimeout(peekT);
    if (on) peekT = setTimeout(() => setPeek(false), PEEK_MS);
    document.querySelectorAll('.ch-peek').forEach((n) => n.classList.toggle('open', peek));
  }
  document.addEventListener('click', (e) => {
    const c = e.target.closest('.ch-peek');
    if (!c) return;
    setPeek(!peek);
  });

  // After a render: shrink any word that does not fit its square (no mid-word breaks). Sizes are em, so they hold on any TV size.
  function fitCells(el) {
    el.querySelectorAll('.ch-cell > span').forEach((s) => {
      const c = s.parentElement;
      if (!c.clientWidth || c.matches('.ch-tv .is-long-phrase, .ch-card.ph .is-phrase')) return;
      // Clean Dark TV single words use bounded CSS sizing/wrapping instead
      // of the iterative fit, which can shrink near-fit words to 39%.
      if (c.matches('body.skin-clean[data-clean-appearance="dark"] .ch-tv .ch-cell:not(.is-phrase)')) return;
      let r = 1;
      s.style.fontSize = '';
      const cs = getComputedStyle(c);
      const w = c.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 1;
      const h = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + 1;
      const tooBig = () => s.scrollWidth > w || s.offsetHeight > h;
      for (let n = 0; n < 9 && tooBig(); n++) { r *= 0.9; s.style.fontSize = r.toFixed(3) + 'em'; }
    });
    // A long clue word shrinks to fit its bubble on the TV, so it is read whole, not cut to "Fan...".
    el.querySelectorAll('.ch-tv .ch-bubble:not(.spoken):not(.skip):not(.typing)').forEach((b) => {
      b.style.fontSize = '';
      if (!b.clientWidth || b.scrollWidth <= b.clientWidth + 1) return;
      const fs = parseFloat(getComputedStyle(b).fontSize);
      b.style.fontSize = Math.max(fs * 0.62, fs * (b.clientWidth / b.scrollWidth) * 0.97).toFixed(1) + 'px';
    });
  }
  // Native details fires after the cells become measurable (also for keyboard toggles).
  document.addEventListener('toggle', (e) => {
    if (e.target.open && e.target.classList?.contains('ch-field-index')) fitCells(e.target);
  }, true);
  document.fonts?.addEventListener('loadingdone', () => fitCells(document));
  let fitT = 0;
  window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => fitCells(document), 120); });
  function grid(v, opts = {}) {
    const words = v.topic.words;
    let html = '<div class="ch-card' + (opts.cls ? ' ' + opts.cls : '') + '" style="--head:' + headColor(v.topic.name) + '">' +
      '<div class="ch-card-head"><span class="ch-topic-k">TOPIC</span><span class="ch-topic">' + esc(v.topic.name) + '</span></div>';
    html += '<div class="ch-grid"><span class="ch-corner"></span>' + COLS.map((c) => '<span class="ch-col">' + c + '</span>').join('');
    const rows = Math.ceil(words.length / 4);
    for (let r = 0; r < rows; r++) {
      html += '<span class="ch-row">' + (r + 1) + '</span>';
      for (let c = 0; c < 4; c++) {
        const i = r * 4 + c;
        if (i >= words.length) { html += '<span></span>'; continue; }
        const cls = ['ch-cell'];
        if (/\s/.test(words[i])) {
          cls.push('is-phrase');
          if (words[i].length >= 15) cls.push('is-long-phrase');
        } else if (words[i].length >= 16) cls.push('is-extra-long-word');
        else if (words[i].length >= 10) cls.push('is-long-word');
        if (opts.secret !== null && opts.secret !== undefined && i === opts.secret) cls.push('secret');
        if (opts.guess !== null && opts.guess !== undefined && i === opts.guess) cls.push(opts.guess === opts.secret ? 'guess-right' : 'guess-wrong');
        if (opts.tap) cls.push('tap');
        const attrs = opts.tap ? ' data-act="guess" data-index="' + i + '" data-confirm="Guess ' + esc(words[i]) + '?"' : '';
        html += '<span class="' + cls.join(' ') + '"' + attrs + '><span>' + esc(words[i]) + '</span></span>';
      }
    }
    return html + '</div><div class="ch-card-foot"><span>' + lizard() + '</span> The Chameleon</div></div>';
  }
  // The accuse reveal has its own sound, and the result countdown should not tick.
  const timer = (v) => (v.timerEnds ? '<span class="ch-timer" data-ends="' + v.timerEnds + '"' + (v.phase === 'accuse' || v.phase === 'result' ? ' data-quiet' : '') + '></span>' : '');
  const pname = (v, id) => { const p = v.players.find((x) => x.id === id); return p ? p.name : 'Someone'; };
  // Rank movement vs the standings at the start of this round: green up,
  // red down, grey dash for no change. Null move (round 1) shows nothing.
  function moveChip(s, big) {
    if (!s || s.move === null || s.move === undefined) return '';
    const fs = big ? 'calc(var(--u) * 1.7)' : '15px';
    if (s.move > 0) return '<span style="color:#2fd27a;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span style="color:#ff5b6e;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25bc' + (-s.move) + '</span>';
    return '<span style="color:#b9b3d9;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u2013</span>';
  }
  const caughtOutcome = (v) => v.outcome === 'caught' || v.outcome === 'left';
  function outcomeText(v) {
    const ch = pname(v, v.chameleon);
    switch (v.outcome) {
      case 'escaped': return { big: 'The Chameleon escaped!', small: 'You voted out ' + esc(pname(v, v.accused)) + '. ' + esc(ch) + ' was the Chameleon.' };
      case 'tie': return { big: 'Tie vote. The Chameleon slips away!', small: esc(ch) + ' was the Chameleon.' };
      case 'guessed': return { big: 'Caught, but they guessed it!', small: esc(ch) + ' knew the word was ' + esc(v.secretWord) + '.' };
      case 'caught': return { big: 'Chameleon caught!', small: (v.guess === null || v.guess === undefined ? esc(ch) + ' did not guess.' : esc(ch) + ' guessed ' + esc(v.topic.words[v.guess]) + '.') + ' The word was ' + esc(v.secretWord) + '.' };
      case 'left': return { big: 'The Chameleon ran off!', small: esc(ch) + ' left the game. No points this round.' };
      case 'short': return { big: 'Round over', small: 'Not enough players left.' };
      default: return { big: '', small: '' };
    }
  }
  // TV header: [big line, small line]
  function stepText(v) {
    switch (v.phase) {
      case 'reveal': return ['Check your phone for your secret card', 'The Chameleon only sees the topic. Keep your screen hidden!'];
      case 'clues': { const nx = nextUp(v); return ['<b>' + esc(pname(v, v.current)) + '</b>, give your clue!', 'One word. Say it out loud or type it.' + (nx ? ' Next up: <b>' + esc(pname(v, nx)) + '</b>' : ' Last clue!')]; }
      case 'discuss': return ['Discuss! Who is the Chameleon?', 'Who gave a weird clue? ' + (v.timerEnds ? 'Voting starts when the time runs out.' : 'Vote when you are ready.')];
      case 'vote': return v.revote ? ['Tie! Vote again', 'Only the tied players can be picked.'] : ['Vote on your phone', 'Who is the Chameleon? You can change your vote until everyone is in.'];
      case 'accuse': return v.accused ? ['The group accuses...', 'Were they right?'] : ['It\'s a tie...', v.revoteNext ? 'Vote again. Only the tied players can be picked.' : 'Nobody is voted out. The Chameleon slips away.'];
      case 'guess': return ['<b>' + esc(pname(v, v.chameleon)) + '</b> was the Chameleon!', 'One guess at the secret word to escape...'];
      case 'result':
      case 'over': { const o = outcomeText(v); return [o.big, o.small]; }
      default: return ['', ''];
    }
  }
  const clueCount = (v) => v.players.filter((p) => p.clue).length;
  // Who goes after the current player (null if the current player is last).
  function nextUp(v) {
    const i = v.order.indexOf(v.current);
    for (let k = i + 1; k < v.order.length; k++) { const p = v.players.find((x) => x.id === v.order[k]); if (p && !p.clue) return p.id; }
    return null;
  }
  // The clue that just came in: shown big in the middle of the TV for a few seconds.
  function spotlight(v, prev) {
    if (!prev || prev.round !== v.round || !(v.phase === 'clues' || v.phase === 'discuss')) return '';
    const fresh = v.players.find((p) => p.clue && !((prev.players.find((x) => x.id === p.id) || {}).clue));
    if (!fresh || fresh.clue.skipped) return '';
    const word = fresh.clue.spoken ? 'Said it out loud' : esc(fresh.clue.text);
    return '<div class="ch-spot" id="ch-spot-' + v.round + '-' + esc(fresh.id) + '"><div class="ch-spot-card">' + PG.avatar(fresh) + '<div class="who">' + esc(fresh.name) + ' says</div><div class="w' + (fresh.clue.spoken ? ' spoken' : '') + '" style="--len:' + Math.max(8, fresh.clue.spoken ? 8 : fresh.clue.text.length) + '">' + word + '</div></div></div>';
  }

  // ---------------------------------------------------------------- TV sound
  // Compare the last view with this one. Never on the first render, at most two sounds per update.
  // The accuse reveal has its own timed score (heartbeat, drumroll, verdict) in drumroll() below.
  let sfxSeen = null;
  function sounds(v, api) {
    const p = api.prev;
    if (v === sfxSeen) return;
    sfxSeen = v;
    if (!p) return;
    const out = [];
    const phaseChanged = p.phase !== v.phase;
    const fromReveal = p.phase === 'accuse' && !!p.verdict;
    if (p.round !== v.round) out.push(['start']); // new round: new secret cards
    else if (p.topic && v.topic && p.topic.name !== v.topic.name) out.push(['flip']); // topic rerolled
    else if (v.phase === 'reveal') {
      // each player who has seen their card: a soft click, a little higher each time
      const r = (x) => x.players.filter((q) => q.ready).length;
      if (r(v) > r(p)) out.push(['lock', { rate: 0.95 + 0.02 * Math.min(r(v), 8), vol: 0.6 }]);
    } else if (p.phase === 'reveal' && v.phase === 'clues') out.push(['ding']); // first clue giver is up
    else if (v.phase === 'clues' || (p.phase === 'clues' && v.phase === 'discuss')) {
      const fresh = v.players.find((q) => q.clue && !((p.players.find((x) => x.id === q.id) || {}).clue));
      if (fresh) {
        if (fresh.clue.skipped) out.push(['timeup']);
        else out.push(['card', fresh.clue.spoken ? { rate: 0.9 } : undefined]); // the clue lands in the spotlight (the shell chimes the next player)
        if (v.phase === 'clues') out.push(['rustle', { vol: 0.55, rate: 0.92 + Math.random() * 0.16 }]); // the leaves stir
      }
      if (v.phase === 'discuss') out.push(['transition']);
    } else if (p.phase === 'discuss' && v.phase === 'vote') out.push(['riser', { vol: 0.7 }]);
    else if (v.phase === 'vote' && p.phase === 'vote' && v.votesIn > p.votesIn) {
      out.push(['vote', { rate: 0.95 + 0.15 * (v.votesIn / Math.max(1, v.votersCount)) }]); // climbs as the votes come in
    } else if (p.phase === 'accuse' && !p.verdict && v.phase === 'vote') out.push(['riser', { vol: 0.7 }]); // second vote
    else if (p.phase === 'vote' && v.phase === 'accuse') {
      out.push(v.verdict ? ['reveal'] : ['buzz', { vol: 0.6 }]); // someone accused, or a tie
    } else if (phaseChanged && (v.phase === 'result' || v.phase === 'guess') && !fromReveal) {
      // the Chameleon's guess, a tie that let them slip away, or someone leaving
      if (v.outcome === 'guessed') out.push(['correct'], ['applause', { vol: 0.6 }]);
      else if (v.outcome === 'caught') out.push(['wrong'], ['cheer', { vol: 0.7 }]);
      else if (v.outcome === 'escaped' || v.outcome === 'tie') out.push(['bad']);
      else if (v.phase === 'guess') out.push(['sting']);
    } else if (phaseChanged && v.phase === 'over' && !fromReveal && p.phase === 'guess') {
      // last round: the guess decides it (the shell plays the game-over reveal after)
      out.push(v.outcome === 'guessed' ? ['correct'] : ['wrong']);
    }
    out.slice(0, 2).forEach((s) => api.sfx(s[0], s[1]));
  }

  // ---------------------------------------------------------------- TV
  function tvPlayer(v, p, prev) {
    const cls = ['ch-pl'];
    if (v.current === p.id) cls.push('current');
    const isCh = p.isChameleon || (v.phase === 'guess' && v.chameleon === p.id);
    if (isCh) cls.push('was-ch');
    if (v.accused === p.id) cls.push('accused');
    const pp = prev && prev.round === v.round ? prev.players.find((x) => x.id === p.id) : null;
    let right = '';
    if (v.phase === 'reveal') right = p.ready ? '<span class="ch-tag ok">Ready</span>' : '<span class="ch-tag">Looking...</span>';
    else if (v.phase === 'clues' && v.current === p.id) right = '<span class="ch-tag turn">Up now</span>';
    else if (v.phase === 'clues' && nextUp(v) === p.id) right = '<span class="ch-tag next">Next</span>';
    else if (v.phase === 'vote') right = p.voted ? '<span class="ch-tag ok">Voted</span>' : '<span class="ch-tag">...</span>';
    else if (v.tally) {
      const n = v.tally.counts[p.id] || 0;
      right = '<span class="ch-votes">' + (n ? '<b>' + n + '</b><i> vote' + (n === 1 ? '' : 's') + '</i>' : '') + '</span>';
    }
    let clue = '';
    const fresh = pp && !pp.clue ? ' fresh' : '';
    if (p.clue) clue = p.clue.spoken ? '<span class="ch-bubble spoken' + fresh + '">' + PG.icon('speak') + ' <i>said </i>out loud</span>'
      : p.clue.skipped ? '<span class="ch-bubble skip' + fresh + '">no clue</span>'
      : '<span class="ch-bubble' + fresh + '">' + esc(p.clue.text) + '</span>';
    else if (v.current === p.id) clue = '<span class="ch-bubble typing"><i></i><i></i><i></i></span>';
    const arrow = p.votedFor ? '<span class="ch-arrow">voted ' + esc(pname(v, p.votedFor)) + '</span>' : '';
    const pts = v.roundPoints && v.roundPoints[p.id] ? '<span class="ch-plus' + (prev && prev.phase !== v.phase ? ' fresh' : '') + '">+' + v.roundPoints[p.id] + '</span>' : '';
    const done = v.phase === 'result' || v.phase === 'over';
    const boardRow = done ? (v.scoreboard || []).find((x) => x.id === p.id) : null;
    const move = done ? moveChip(boardRow, true) : '';
    return '<div class="' + cls.join(' ') + '">' + PG.avatar(p) + '<div class="ch-pl-mid"><div class="ch-pl-name"><span class="nm">' + esc(p.name) + '</span>' +
      (isCh ? '<span class="ch-lizard" role="img" aria-label="Chameleon">' + lizard() + '</span>' : '') + pts + '</div>' +
      (clue || arrow ? '<div class="ch-pl-sub">' + clue + arrow + '</div>' : '') + '</div><span class="ch-score" title="Points">' + p.score + '<i> pts</i></span>' + move + right + '</div>';
  }
  function sideHead(v) {
    const n = v.players.length;
    if (v.phase === 'reveal') return ['Checking cards', v.players.filter((p) => p.ready).length + '/' + n + ' ready'];
    if (v.phase === 'clues') return ['Clues in turn order', clueCount(v) + '/' + n];
    if (v.phase === 'discuss') return ['Clues', ''];
    if (v.phase === 'vote') return [v.revote ? 'Revote' : 'Votes', v.votesIn + '/' + v.votersCount + ' in'];
    if (v.phase === 'over') return ['Final scores', ''];
    return ['Votes', ''];
  }
  function tvControls(v, api) {
    const rerollBtn = v.canReroll ? '<button class="btn btn-ghost" data-act="reroll" data-confirm="Draw a new topic for this round? Everyone gets a new card.">Reroll topic (' + v.rerollsLeft + ' left)</button>' : '';
    if (v.phase === 'reveal') return '<button class="btn btn-primary" data-act="startClues">Everyone ready</button>' + rerollBtn;
    if (v.phase === 'clues') return '<button class="btn btn-ghost" data-act="advance">' + (api.mode === 'tv' ? 'Next player' : 'Skip this clue') + '</button>';
    if (v.phase === 'discuss') return '<button class="btn btn-primary" data-act="advance">Vote now</button>' + rerollBtn;
    if (v.phase === 'vote') return '<button class="btn btn-ghost" data-act="advance" data-confirm="Count the votes now?">Count votes now</button>';
    if (v.phase === 'guess') return '<button class="btn btn-ghost" data-act="advance" data-confirm="Skip the guess? The Chameleon is caught either way.">Skip guess</button>';
    if (v.phase === 'result') return (v.timerEnds ? '<span class="ch-nextin tv">Next round in ' + timer(v).replace('ch-timer', 'ch-timer inline') + '</span>' : '') + '<button class="btn btn-primary btn-big" data-act="nextRound">Next round now</button>';
    if (v.phase === 'over') return '<button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button>';
    return '';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  // ---------------------------------------------------------------- the accuse reveal
  // One 8 s beat, timed off the server's accuseAt so a re-render mid-way never restarts it:
  // 0 s accused drops in, 1.6 s "Is X the Chameleon...?" drumroll, 4.2 s verdict stamp,
  // 5.4 s (wrong pick) the real Chameleon steps out.
  const RV = { q: 1600, verdict: 4200, real: 5400 };
  // How far into the reveal we are, worked out once per accusation. Later
  // redraws keep the same value, so the CSS timeline never jumps ahead.
  let rvKey = null, rvEl = 0;
  function revealEl(v, api) {
    const key = v.round + '|' + v.accuseAt;
    if (rvKey !== key) { rvKey = key; rvEl = Math.max(0, Math.min(8000, api.now() - (v.accuseAt || api.now()))); }
    return rvEl;
  }
  function revealHtml(v, api) {
    const acc = v.players.find((p) => p.id === v.accused) || {};
    const el = revealEl(v, api);
    const votes = v.tally && v.tally.counts ? v.tally.counts[v.accused] || 0 : 0;
    const vd = v.verdict || {};
    const real = vd.realCh ? v.players.find((p) => p.id === vd.realCh) : null;
    return '<div class="ch-rv ' + (vd.isCh ? 'caught' : 'innocent') + '" id="ch-rv-' + v.round + '-' + v.accuseAt + '" style="--el:-' + Math.round(el) + 'ms">' +
      '<div class="ch-rv-k">THE GROUP ACCUSES</div>' +
      '<div class="ch-rv-stage"><div class="ch-rv-spot"></div><div class="ch-rv-av">' + PG.avatar(acc, { cls: 'ch-big-av' }) +
        '<span class="ch-rv-badge">' + (vd.isCh ? lizard() : '✕') + '</span></div></div>' +
      '<div class="ch-rv-name">' + esc(acc.name || 'Someone') + '</div>' +
      '<div class="ch-rv-votes">' + votes + ' vote' + (votes === 1 ? '' : 's') + '</div>' +
      '<div class="ch-rv-q">Are they the Chameleon<span>.</span><span>.</span><span>.</span></div>' +
      '<div class="ch-rv-verdict">' + (vd.isCh ? 'CHAMELEON!' : 'NOT THE CHAMELEON') + '</div>' +
      (vd.isCh ? '<div class="ch-rv-sub">Caught! One last chance: they guess the secret word.</div>'
        : '<div class="ch-rv-real">The real Chameleon was ' + (real ? PG.avatar(real) + '<b>' + esc(real.name) + ' ' + lizard() + '</b>' : '<b>someone else</b>') + '</div>') +
      '</div>';
  }
  // TV sound for the accuse reveal, once per accusation, on the same clock as the CSS:
  // 1.6 s a heartbeat under the question, 2.6 s a drumroll that lands on the 4.2 s verdict.
  // Caught: a dramatic hit and applause. Wrong pick: a double buzz, then a sting as the real Chameleon steps out.
  let rollKey = null;
  function drumroll(v, api) {
    if (v.phase !== 'accuse' || !v.accused || !v.accuseAt) return;
    const key = v.round + '|' + v.accuseAt;
    if (rollKey === key) return;
    rollKey = key;
    const el = Math.max(0, api.now() - v.accuseAt);
    const at = (ms, name, opts) => { if (ms >= el) setTimeout(() => { if (rollKey === key) api.sfx(name, opts); }, ms - el); };
    at(RV.q, 'heartbeat');
    at(RV.verdict - 1600, 'drumroll');
    const isCh = v.verdict && v.verdict.isCh;
    // the un-blend shimmer as the leaves part (4.0 s for the accused, 5.4 s for the real one on a wrong pick)
    if (isCh) { at(RV.verdict - 200, 'unblend', { vol: 0.7 }); at(RV.verdict, 'sting'); at(RV.verdict + 400, 'applause', { vol: 0.6 }); }
    else { at(RV.verdict, 'wrong'); at(RV.real, 'sting', { vol: 0.8 }); at(RV.real, 'unblend', { vol: 0.6 }); }
  }

  let tvApi = null;
  function tvOverlay(v) {
    if (v.phase === 'accuse') {
      if (v.accused && v.verdict) return '<div class="ch-overlay rv">' + revealHtml(v, tvApi) + '</div>';
      return '<div class="ch-overlay"><div class="ch-drum">' + (v.accused
        ? '<div class="k">THE GROUP ACCUSES</div>' + PG.avatar(v.players.find((p) => p.id === v.accused) || {}, { cls: 'ch-big-av' }) + '<div class="t">' + esc(pname(v, v.accused)) + '</div>'
        : '<div class="k">IT\'S A TIE</div><div class="t">' + (v.revoteNext ? 'Vote again!' : 'Nobody is out') + '</div>') + '</div></div>';
    }
    if (v.phase === 'over') {
      const winScore = v.winners.length ? ((v.scoreboard.find((s) => s.id === v.winners[0]) || {}).score || 0) : 0;
      return '<div class="ch-overlay"><div class="ch-drum"><div class="k">GAME OVER</div><div class="t">' + PG.icon('trophy') + ' ' + v.winners.map((id) => esc((v.scoreboard.find((s) => s.id === id) || {}).name)).join(' & ') + '</div><div class="ch-winner">win' + (v.winners.length > 1 ? '' : 's') + ' with ' + winScore + ' points</div></div></div>';
    }
    return '';
  }
  function tv(el, v, api) {
    tvApi = api;
    sounds(v, api);
    drumroll(v, api);
    const prev = api.prev;
    const done = v.phase === 'result' || v.phase === 'over';
    const step = stepText(v);
    const stepFresh = !prev || stepText(prev).join() !== step.join() ? ' fresh' : '';
    const byOrder = v.order.map((id) => v.players.find((p) => p.id === id)).filter(Boolean);
    v.players.forEach((p) => { if (!byOrder.includes(p)) byOrder.push(p); });
    // Game over: the list becomes the final scores, highest first.
    if (v.phase === 'over') byOrder.sort((a, b) => b.score - a.score);
    const side = sideHead(v);
    const html = '<div class="ch-tv phase-' + v.phase + (v.players.length > 6 ? ' many' : '') + '">' +
      '<header class="ch-top"><div class="ch-round">Round ' + v.round + ' <span>first to ' + v.target + '</span></div>' +
      '<div class="ch-step' + stepFresh + (done ? ' out ' + (caughtOutcome(v) ? 'caught' : 'esc') : '') + '"><div class="ch-step-t">' + step[0] + '</div>' +
      '<small>' + step[1] + '</small></div>' + (v.phase === 'result' ? '' : timer(v)) + '</header>' +
      '<div class="ch-main"><div class="ch-left">' + grid(v, { secret: done ? v.secret : null, guess: done ? v.guess : null }) +
      (v.phase === 'accuse' || v.phase === 'over' ? tvOverlay(v) : '') + spotlight(v, prev) + '</div>' +
      '<div class="ch-right"><div class="ch-side"><span>' + side[0] + '</span><b>' + side[1] + '</b></div>' +
      '<div class="ch-players" style="--rows:' + Math.ceil(byOrder.length / 2) + '">' + byOrder.map((p) => tvPlayer(v, p, prev)).join('') + '</div>' +
      (v.phase === 'over' ? statsHtml(v) : '') +
      '<div class="ch-ctl">' + (api.isController ? tvControls(v, api) : (v.phase === 'result' && v.timerEnds ? '<span class="ch-nextin tv">Next round in ' + timer(v).replace('ch-timer', 'ch-timer inline') + '</span>' : '')) + '</div></div></div></div>';
    api.render(el, html);
    fitCells(el);
  }

  // ---------------------------------------------------------------- phone
  function myCard(v, compact) {
    if (!v.me) return '<div class="ch-mycard watch">You are watching this round. You will join next round.</div>';
    // Every card has the same colors, size and layout, so a neighbor can't spot the Chameleon's card from its look.
    const inner = v.me.chameleon
      ? '<div class="ch-mycard-in"><div class="k">YOU ARE THE</div><div class="w">CHAMELEON</div><div class="s">' + esc(v.topic.name) + ' · blend in</div></div>'
      : '<div class="ch-mycard-in"><div class="k">THE SECRET WORD IS</div><div class="w">' + esc(v.secretWord) + '</div><div class="s">' + esc(v.topic.name) + ' · ' + esc(v.secretCoord) + '</div></div>';
    return '<button class="ch-peek' + (peek ? ' open' : '') + (compact ? ' compact' : '') + '"><div class="ch-cover"><span>' + (compact ? 'Tap to peek at your card' : 'Tap to see your secret card') + '</span><small>Keep it hidden from others</small></div>' + inner + '</button>';
  }
  function clueText(c) { return c.spoken ? 'Said out loud' : c.skipped ? 'no clue' : esc(c.text); }
  function clueList(v) {
    return '<div class="ch-clues">' + v.order.map((id) => {
      const p = v.players.find((x) => x.id === id);
      if (!p) return '';
      const c = p.clue;
      const txt = c ? clueText(c) : (v.current === id ? '...' : '');
      return '<div class="ch-clue' + (v.current === id ? ' now' : '') + (c && (c.spoken || c.skipped) ? ' quiet' : '') + '">' + PG.avatar(p) + '<b>' + esc(p.name) + '</b><span>' + txt + '</span></div>';
    }).join('') + '</div>';
  }
  function scoreStrip(v, api) {
    const mine = api.me ? v.players.find((p) => p.id === api.me.id) : null;
    return '<div class="ch-strip"><span>Round <b>' + v.round + '</b></span><span>First to <b>' + v.target + '</b></span>' +
      (mine ? '<span>You <b>' + mine.score + '</b></span>' : '') + (v.phase === 'result' ? '' : timer(v)) + '</div>';
  }
  // Your clue turn: type the word, or tap "I said it out loud". Same room leans on speaking, phones only on typing.
  function clueTurn(v, api) {
    const room = api.mode === 'tv';
    // Same hint for everyone, so the screen gives nothing away.
    const hint = 'One word. Not too obvious, not too vague.';
    return '<div class="ch-turn mine"><div class="t">Your turn!</div><p>' + hint + '</p>' +
      '<form class="ch-type" data-act="clue"><input class="input" id="ch-clue" name="text" data-keep maxlength="24" placeholder="Type your clue" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="send">' +
      '<button class="btn btn-primary" type="submit">Send</button></form>' +
      '<div class="ch-or"><span>or</span></div>' +
      '<button class="btn btn-ghost btn-block ch-said" data-act="clue" data-spoken="1">' + PG.icon('speak') + ' I said it out loud instead</button></div>';
  }
  // Phone buzz: your clue turn, you are next, the vote opens, or you got caught and must guess.
  let hapSeen = null;
  function haptics(v, api) {
    const p = api.prev;
    if (v === hapSeen) return;
    hapSeen = v;
    if (!p || !v.me || !p.me || typeof navigator === 'undefined' || !navigator.vibrate) return;
    const myId = api.me ? api.me.id : null;
    const until = (x) => (x.current ? x.order.indexOf(myId) - x.order.indexOf(x.current) : -1);
    if ((v.me.myTurn && !p.me.myTurn) || (v.me.canGuess && !p.me.canGuess)) navigator.vibrate([40, 60, 40]);
    else if (v.phase === 'vote' && p.phase !== 'vote') navigator.vibrate(60);
    else if (v.phase === 'clues' && until(v) === 1 && until(p) !== 1) navigator.vibrate(30);
  }
  let peekPhase = null;
  function phone(el, v, api) {
    haptics(v, api);
    if (v.round !== peekRound || !v.topic || v.topic.name !== peekTopic) { setPeek(false); peekRound = v.round; peekTopic = v.topic ? v.topic.name : null; }
    // The card closes again when the phase moves on, so it is not left face up on the table.
    if (v.phase !== peekPhase) { setPeek(false); peekPhase = v.phase; }
    const me = v.me;
    let body = scoreStrip(v, api);
    // TV mode: the TV shows the topic card and clues, so the phone stays short. Phones only: show it all.
    const remote = api.mode === 'phones';
    const showGrid = remote;
    // The TV already shows the topic grid, but a joined phone can look it up
    // without leaving the clue screen. Nothing private is passed to this copy.
    const phoneIndex = !remote && !!me && !!v.topic && (v.phase === 'clues' || v.phase === 'discuss');
    const prevIndex = phoneIndex && el.querySelector?.('.ch-field-index[open]');
    const keepIndex = prevIndex && prevIndex.dataset.round === String(v.round) && prevIndex.dataset.topic === v.topic.name;
    const myId = api.me ? api.me.id : null;
    const turnsUntil = me && v.current ? v.order.indexOf(myId) - v.order.indexOf(v.current) : -1;
    switch (v.phase) {
      case 'reveal':
        body += myCard(v, false);
        if (me) body += me.ready ? '<div class="wait-note">Waiting for everyone to look<span class="dots"></span> (' + v.players.filter((p) => p.ready).length + '/' + v.players.length + ')</div>'
          : '<button class="btn btn-primary btn-big btn-block ch-gap" data-act="ready">I\'VE SEEN MY CARD</button>';
        if (api.isHost) body += '<button class="btn btn-ghost btn-block ch-gap-s" data-act="startClues">Start clues now</button>';
        if (v.canReroll) body += '<button class="btn btn-ghost btn-block ch-gap-s" data-act="reroll" data-confirm="Draw a new topic for this round? Everyone gets a new card.">Reroll topic (' + v.rerollsLeft + ' left)</button>';
        if (showGrid) body += grid(v, { cls: 'ph' });
        break;
      case 'clues':
        body += myCard(v, true);
        if (me && me.myTurn) body += clueTurn(v, api);
        else {
          body += '<div class="ch-now">' + PG.avatar(v.players.find((p) => p.id === v.current) || {}) + '<span><b>' + esc(pname(v, v.current)) + '</b> is giving a clue</span></div>';
          if (turnsUntil > 0) body += '<div class="ch-upnext' + (turnsUntil === 1 ? ' soon' : '') + '">' + (turnsUntil === 1 ? 'You are next. Think of your word!' : 'Your turn in <b>' + turnsUntil + '</b> players') + '</div>';
          else if (me && me.clue) body += '<div class="ch-upnext done">Your clue: <b>' + clueText(me.clue) + '</b></div>';
        }
        if (api.isHost && !(me && me.myTurn)) body += '<p class="center"><button class="link-btn" data-act="advance" data-confirm="' + esc(pname(v, v.current)) + ' forgot to tap? Move on to the next player.">' + (remote ? 'Skip this player' : 'Next player') + '</button></p>';
        if (remote) body += clueList(v);
        if (showGrid) body += grid(v, { cls: 'ph' });
        break;
      case 'discuss':
        body += '<div class="ch-turn"><div class="t">Discuss!</div><p>Who gave a weird clue? Talk it out.</p></div>' + myCard(v, true);
        if (api.isHost) body += '<button class="btn btn-primary btn-block ch-gap" data-act="advance">Vote now</button>';
        if (v.canReroll) body += '<button class="btn btn-ghost btn-block ch-gap-s" data-act="reroll" data-confirm="Draw a new topic for this round? Everyone gets a new card.">Reroll topic (' + v.rerollsLeft + ' left)</button>';
        if (remote) body += clueList(v);
        if (showGrid) body += grid(v, { cls: 'ph' });
        break;
      case 'vote': {
        const cands = v.players.filter((p) => !v.candidates || v.candidates.includes(p.id));
        body += '<div class="ch-turn"><div class="t">' + (v.revote ? 'Revote!' : 'Who is the Chameleon?') + '</div><p>' + v.votesIn + ' of ' + v.votersCount + ' votes in</p></div>';
        if (me) {
          body += '<div class="ch-vote">' + cands.map((p) => {
            const self = p.id === myId;
            const c = p.clue && !p.clue.spoken ? (p.clue.skipped ? 'no clue' : esc(p.clue.text)) : '';
            return '<button class="ch-vote-btn' + (me.vote === p.id ? ' on' : '') + '"' + (self ? ' disabled' : me.vote === p.id ? '' : ' data-act="vote" data-target="' + p.id + '" data-confirm="Vote for ' + esc(p.name) + '?"') + '>' + PG.avatar(p) +
              '<span class="nc"><span class="n">' + esc(p.name) + (self ? ' (you)' : '') + '</span>' + (c ? '<span class="c">' + c + '</span>' : '') + '</span></button>';
          }).join('') + '</div>';
          if (me.vote) body += '<p class="help center">You can change your vote until everyone has voted.</p>';
        }
        if (api.isHost) body += '<p class="center"><button class="link-btn" data-act="advance" data-confirm="Count the votes now?">Count votes now</button></p>';
        break;
      }
      case 'accuse':
        if (v.accused && v.verdict) { body += '<div class="ch-turn big ch-rv-ph">' + revealHtml(v, api) + '</div>'; break; }
        body += '<div class="ch-turn big"><div class="k">' + (v.accused ? 'THE GROUP ACCUSES' : 'IT\'S A TIE') + '</div>' +
          (v.accused ? PG.avatar(v.players.find((p) => p.id === v.accused) || {}, { cls: 'ch-acc-av' }) : '') +
          '<div class="t">' + (v.accused ? esc(pname(v, v.accused)) : (v.revoteNext ? 'Vote again next' : 'Nobody is out')) + '</div></div>';
        break;
      case 'guess':
        if (me && me.canGuess) body += '<div class="ch-turn"><div class="t">You got caught!</div><p>Guess the secret word to escape.</p></div>' + grid(v, { cls: 'ph', tap: true });
        else body += '<div class="ch-turn big"><div class="k">' + esc(pname(v, v.chameleon)).toUpperCase() + ' WAS THE CHAMELEON</div><div class="t">Guessing the word...</div></div>' + (showGrid ? grid(v, { cls: 'ph' }) : '');
        if (api.isHost) body += '<p class="center"><button class="btn btn-ghost" data-act="advance" data-confirm="Skip the guess? The Chameleon is caught either way.">Skip guess</button></p>';
        break;
      case 'result':
      case 'over': {
        const o = outcomeText(v);
        const mine = myId && v.roundPoints ? v.roundPoints[myId] : 0;
        // Say why the points landed, not just "+N for you!": the reason
        // follows from the outcome (escaped/guessed pay the Chameleon,
        // caught/left pay everyone else).
        const ptsWhy = !mine ? '' : v.outcome === 'guessed' ? 'You guessed the word!'
          : v.outcome === 'caught' ? 'You caught the Chameleon!'
          : v.outcome === 'left' ? 'The Chameleon ran off!'
          : 'You slipped away!';
        body += '<div class="ch-res ' + (caughtOutcome(v) ? 'caught' : 'esc') + '"><div class="big">' + o.big + '</div><p>' + o.small + '</p>' + (mine ? '<div class="pts">+' + mine + (ptsWhy ? ' · ' + ptsWhy : '') + '</div>' : '') + '</div>';
        if (v.phase === 'over') body += '<div class="ch-res win"><div class="big">' + PG.icon('trophy') + ' ' + v.winners.map((id) => esc((v.scoreboard.find((s) => s.id === id) || {}).name)).join(' & ') + '</div><p>wins the game!</p></div>' + statsHtml(v);
        const myRow = v.scoreboard.find((s) => s.id === myId);
        if (myRow) body += '<div class="ch-myrank"><b>#' + myRow.rank + '</b><span>of ' + v.scoreboard.length + '</span><span class="sep"></span><b>' + myRow.score + '</b><span>pts · first to ' + v.target + '</span>' + moveChip(myRow, false) + '</div>';
        if (v.phase === 'result') {
          if (v.timerEnds) body += '<div class="ch-nextin">Next round in ' + timer(v).replace('ch-timer', 'ch-timer inline') + '</div>';
          if (api.isHost) body += '<button class="btn btn-ghost btn-block" data-act="nextRound">Next round now</button>';
        } else if (api.isHost) body += '<div class="row"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>';
        else body += '<div class="wait-note">Play again or pick a new game from ' + (remote ? 'the host\'s phone' : 'the TV or the host\'s phone') + '.</div>';
        // Standings live on the TV. The phone keeps them in a fold (open when there is no TV).
        body += '<details class="ch-fold"' + (remote ? ' open' : '') + '><summary>All scores</summary><div class="ch-scores">' + v.scoreboard.map((s) =>
          '<div class="player-row' + (s.id === myId ? ' me' : '') + '"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' +
          (v.roundPoints && v.roundPoints[s.id] ? '<span class="ch-plus">+' + v.roundPoints[s.id] + '</span>' : '') + moveChip(s, false) + '<span class="wins">' + s.score + '</span></div>').join('') + '</div></details>';
        if (remote) body += grid(v, { cls: 'ph', secret: v.secret, guess: v.guess });
        break;
      }
    }
    if (phoneIndex) body += '<details class="ch-field-index ch-gap-s" data-round="' + v.round + '" data-topic="' + esc(v.topic.name) + '"' +
      (keepIndex ? ' open' : '') + '><summary class="link-btn">Topic grid</summary>' + grid(v, { cls: 'ph' }) + '</details>';
    api.render(el, '<div class="ch-ph phase-' + v.phase + '">' + body + '</div>');
    fitCells(el);
  }

  // Music: jungle the whole game (switching moods each vote restarted songs every round).
  // Look setting: the shell puts the id on body[data-gtheme]; chameleon.css styles each one.
  const LOOKS = ['jungle', 'night', 'paper'];
  const themeOf = (settings) => (settings && LOOKS.includes(settings.look) ? settings.look : 'jungle');
  PG.register('chameleon', { art, tv, phone, mood: 'jungle', quietPhases: true, themeOf });
})();
