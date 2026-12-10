// Quiz Night screens. TV = the question and four answers. Phone = tap your
// answer (or your bet on the final question). The correct answer is only
// shown on TV/phones at reveal time, never while answering.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="qn-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const LETTERS = ['A', 'B', 'C', 'D'];
  const CAT = { general: 'General', sports: 'Sports', entertainment: 'Entertainment', videogames: 'Video Games', music: 'Music', geography: 'Geography', science: 'Science', history: 'History', all: 'All' };
  // Rank movement vs the standings at the start of this round: green up,
  // red down, grey dash for no change. Null move (round 1) shows nothing.
  function moveChip(s, big) {
    if (!s || s.move === null || s.move === undefined) return '';
    const fs = big ? 'calc(var(--u) * 1.4)' : '15px';
    if (s.move > 0) return '<span style="color:#2fd27a;font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span style="color:#ff5b6e;font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u25bc' + (-s.move) + '</span>';
    return '<span style="color:#b9b3d9;font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u2013</span>';
  }
  // Points gained this round, signed (the final-round bet can lose points).
  function gainedHtml(s) {
    if (!s.gained) return '';
    return '<em style="color:' + (s.gained > 0 ? '#2fd27a' : '#ff5b6e') + ';font-weight:800">' + (s.gained > 0 ? '+' : '') + s.gained + '</em>';
  }

  function art() {
    return '<div class="qn-art"><svg viewBox="0 0 120 120" width="100%" role="img" aria-label="Quiz Night"><path d="M60 4 L98 112 H22 Z" fill="#ffd54a" opacity=".22"/><rect x="14" y="26" width="92" height="56" rx="8" fill="#1b2a6b" stroke="#ffd54a" stroke-width="5"/><text x="60" y="68" text-anchor="middle" font-size="40" font-weight="900" fill="#fff" font-family="sans-serif">?</text><circle cx="26" cy="38" r="3" fill="#ffd54a"/><circle cx="94" cy="38" r="3" fill="#ffd54a"/><rect x="40" y="90" width="40" height="10" rx="5" fill="#e5484d"/><rect x="52" y="82" width="16" height="10" fill="#8a1c24"/></svg></div>';
  }

  // Per-player progress row (Quiplash-style): avatar + name, done ones pop up
  // with a green check. doneIds is an array of player ids. Never shows choices.
  function progRow(v, doneIds) {
    if (!v.scores || !v.scores.length) return '';
    const done = new Set(doneIds || []);
    return '<div class="qn-prog-row">' + v.scores.map((s) =>
      '<div class="qn-prog-p' + (done.has(s.id) ? ' done' : '') + '">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span></div>').join('') + '</div>';
  }
  function scoreRows(v) {
    const showMove = v.phase === 'reveal' || v.phase === 'over';
    return v.scores.map((s) => '<div class="qn-row' + (showMove ? ' mv' : '') + '"><span class="rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' + (showMove ? gainedHtml(s) + moveChip(s, true) : '') + '<b>' + s.score + '</b></div>').join('');
  }

  function optionGrid(v, revealed) {
    if (!v.q) return '';
    return '<div class="qn-opts">' + v.q.options.map((o, i) => {
      const cls = 'qn-opt' + (revealed && v.correct === i ? ' right' : '') + (revealed && v.correct !== i ? ' dim' : '');
      return '<div class="' + cls + '"><span class="qn-letter">' + LETTERS[i] + '</span><span class="qn-text">' + esc(o) + '</span></div>';
    }).join('') + '</div>';
  }

  // Fastest correct answer this round, on the reveal screen.
  function fastestHtml(v) {
    const f = v.fastest;
    if (!f) return '';
    return '<div class="qn-fast">⚡ Fastest correct: <b>' + esc(f.name) + '</b> · ' + f.secs + 's' +
      (f.pts ? ' · +' + f.pts : '') + '</div>';
  }

  function resultRows(v) {
    if (!v.answered || !v.answered.length) return '<p class="qn-none">Nobody answered.</p>';
    // 5+ answers: two columns, like Wits & Bets payouts — otherwise the
    // result list alone is taller than the TV at 1080p.
    const many = v.answered.length > 4;
    return '<div class="qn-res' + (many ? ' many' : '') + '">' + v.answered.map((a) => {
      const pts = a.pts === null || a.pts === undefined ? '' : (a.pts > 0 ? ' +' + a.pts : a.pts < 0 ? ' ' + a.pts : ' +0');
      return '<div class="qn-rrow ' + (a.correct ? 'yes' : 'no') + '">' + PG.avatar(a) + '<span class="nm">' + esc(a.name) + '</span>' +
        '<span class="qn-pick">' + LETTERS[a.choice] + '</span><b>' + pts + '</b></div>';
    }).join('') + '</div>';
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
    return '<div class="qn-tv over' + (many ? ' many' : '') + '"><div class="qn-over">' +
      '<div class="qn-k">Game over</div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
      (me ? '<div class="qn-over-sub">You scored ' + me.score + ' points</div>' : '') +
      '<div class="qn-board">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="qn-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  function tv(el, v, api) {
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    let head = '', main = '', ctl = '';
    if (v.phase === 'bet') {
      head = '<div class="qn-k">Final question · Round ' + v.round + ' of ' + v.rounds + '</div>' +
        '<div class="qn-mark">?</div>' +
        '<div class="qn-big">Place your bets</div>' +
        '<div class="qn-sub">Stake a share of your score before you see the question. Right doubles your stake, wrong loses it.</div>';
      const done = (v.betDone || []).length;
      main = '<div class="qn-wait">' + done + ' of ' + v.totalPlayers + ' bets in</div>' + progRow(v, v.betDone) + timer(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show the question ›</button>' : '';
    } else if (v.phase === 'question') {
      head = '<div class="qn-k">' + (v.isFinal ? 'Final question · ' : '') + 'Round ' + v.round + ' of ' + v.rounds + ' · ' + esc(CAT[v.q ? v.q.category : 'all'] || 'Trivia') + '</div>' +
        '<div class="qn-q">' + esc(v.q ? v.q.text : '') + '</div>';
      main = optionGrid(v, false) +
        '<div class="qn-prog"><b>' + v.answeredCount + '</b> of ' + v.totalPlayers + ' answered</div>' + progRow(v, (v.answered || []).map((a) => a.id)) + timer(v);
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Reveal now ›</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="skip">Skip question ›</button>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="qn-k">' + (v.isFinal ? 'Final question · ' : '') + 'Round ' + v.round + ' of ' + v.rounds + '</div>' +
        '<div class="qn-q small">' + esc(v.q ? v.q.text : '') + '</div>';
      main = optionGrid(v, true) + fastestHtml(v) + resultRows(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Next question ›</button>' : '';
    }
    api.render(el, '<div class="qn-tv' + (((v.scores || []).length > 8) ? ' many' : '') + '"><main class="qn-main"><div class="qn-head">' + head + '</div><div class="qn-dev">' + main + '</div></main>' +
      '<aside class="qn-side"><div class="qn-side-h"><span class="qn-k">Round ' + v.round + ' / ' + v.rounds + '</span></div>' +
      '<div class="qn-rows">' + scoreRows(v) + '</div><div class="qn-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function betButtons(v) {
    const me = v.me || {};
    if (me.bet !== null && me.bet !== undefined) {
      const label = me.bet === 0 ? 'nothing' : (me.bet * 100) + '% of your score';
      return '<div class="qn-pcard"><div class="big">Bet locked in</div><p>You staked ' + label + '.</p></div>';
    }
    return '<div class="qn-bets">' + [[0, 'Bet nothing'], [0.25, 'Bet 25%'], [0.5, 'Bet 50%'], [1, 'Bet it all']].map(([f, label]) =>
      '<button class="btn btn-primary btn-big qn-bet" data-act="bet" data-frac="' + f + '">' + label + '</button>').join('') + '</div>' +
      '<p class="qn-hint">Your score: <b>' + (me.score || 0) + '</b>. Right doubles your stake, wrong loses it.</p>';
  }

  function answerButtons(v) {
    const me = v.me || {};
    if (me.answered) {
      return '<div class="qn-pcard"><div class="big">Locked in: ' + LETTERS[me.choice] + '</div><p>' + esc(v.q.options[me.choice]) + '</p><p>Waiting for everyone else…</p></div>';
    }
    return '<div class="qn-ans">' + v.q.options.map((o, i) =>
      '<button class="btn btn-primary btn-big qn-answer" data-act="answer" data-choice="' + i + '"><span class="qn-letter">' + LETTERS[i] + '</span> ' + esc(o) + '</button>').join('') + '</div>' +
      '<p class="qn-hint">First tap locks in. Answer within 5 seconds for the full 200 points.</p>';
  }

  function phone(el, v, api) {
    const me = v.me || {};
    let body = '<div class="qn-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const rank = v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1;
      const win = v.winners && v.winners.length === 1 && v.winners[0] === (api.me && api.me.id);
      body += '<div class="qn-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>You finished #' + rank + ' with ' + (me.score || 0) + ' points</p></div>' + statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + gainedHtml(s) + moveChip(s, false) + '<b>' + s.score + '</b></div>').join('') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'bet') {
      body += '<div class="qn-role"><span>🎰 Final question — place your bet</span></div>' + betButtons(v) +
        '<div class="qn-prog">' + (v.betDone || []).length + ' of ' + v.totalPlayers + ' bets in</div>' + progRow(v, v.betDone);
    } else if (v.phase === 'question') {
      body += '<div class="qn-role"><span>' + esc(CAT[v.q ? v.q.category : 'all'] || 'Trivia') + '</span></div>' +
        '<div class="qn-qcard">' + esc(v.q ? v.q.text : '') + '</div>' + answerButtons(v) +
        '<div class="qn-prog">' + v.answeredCount + ' of ' + v.totalPlayers + ' answered</div>' + progRow(v, (v.answered || []).map((a) => a.id)) +
        (api.isController ? '<div class="qn-host"><button class="btn btn-ghost btn-block" data-act="skip">Skip question</button><button class="btn btn-ghost btn-block" data-act="next">Reveal now</button></div>' : '');
    } else if (v.phase === 'reveal') {
      const correct = me.correct === true;
      const isFastest = v.fastest && api.me && v.fastest.id === api.me.id;
      body += '<div class="qn-pcard"><div class="big">' + (me.correct === null || me.correct === undefined ? 'You did not answer' : correct ? '✓ Right!' : '✗ Wrong') + '</div>' +
        '<p>The answer was <b>' + esc(v.q ? v.q.options[v.correct] : '') + '</b>' +
        (me.pts !== null && me.pts !== undefined ? ' · ' + (me.pts > 0 ? '+' + me.pts : me.pts < 0 ? me.pts : '+0') + ' points' : '') + '</p>' +
        (isFastest ? '<p>⚡ You were the fastest correct answer (' + v.fastest.secs + 's)!</p>' : '') + '</div>' +
        optionGrid(v, true) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block qn-next" data-act="next">Next question</button>' : '');
    }
    api.render(el, '<div class="qn-ph">' + body + '</div>');
  }

  PG.register('quiznight', { art, tv, phone, mood: 'chill' });
})();
