// Quiplash screens. TV = prompt + head to head answers + reveal. Phone = write answers, vote.
(function () {
  const esc = PG.esc;

  function art() {
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M22 22h80a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12H52l-18 16v-16H22a12 12 0 0 1-12-12V34a12 12 0 0 1 12-12z" fill="#fff"/>' +
      '<path d="M98 44h80a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12h-12v16l-18-16H98a12 12 0 0 1-12-12V56a12 12 0 0 1 12-12z" fill="#ffcf3f"/>' +
      '<text x="62" y="56" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#ff4f8b">LOL</text>' +
      '<text x="138" y="78" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#1b1433">HA!</text></svg>';
  }
  const timer = (v) => (v.timerEnds ? '<span class="qp-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);
  const roundName = (v) => (v.phase.startsWith('last') ? 'LAST LASH' : 'ROUND ' + v.round);

  // ---------------------------------------------------------------- TV
  function tvProgress(v, title, sub) {
    return '<div class="qp-center"><div class="qp-kicker">' + roundName(v) + '</div><h1 class="qp-big">' + title + '</h1>' +
      (sub ? '<p class="qp-sub">' + sub + '</p>' : '') + timer(v) +
      '<div class="qp-who">' + v.progress.who.map((p) => '<div class="qp-who-p' + (p.done ? ' done' : '') + '">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span></div>').join('') + '</div></div>';
  }
  function bubble(side, a, m, revealed) {
    const r = m.result;
    const n = r ? (r.counts[a.id] || 0) : 0;
    const win = revealed && r && r.total && n > (r.counts[side === 'a' ? m.b.id : m.a.id] || 0);
    const voters = revealed && m.voterList ? m.voterList.filter((x) => x.pick === a.id) : [];
    return '<div class="qp-bubble ' + side + (win ? ' win' : '') + (revealed ? ' rev' : '') + '">' +
      '<div class="qp-text">' + (a.text ? esc(a.text) : '<i>(no answer)</i>') + '</div>' +
      (revealed ? '<div class="qp-res"><div class="qp-bar"><span style="width:' + pct(n, r.total) + '%"></span></div><b>' + pct(n, r.total) + '%</b>' +
        '<div class="qp-voters">' + voters.map((x) => PG.avatar(x)).join('') + '</div>' +
        '<div class="qp-author">' + (a.author ? PG.avatar(a.author) + '<span>' + esc(a.author.name) + '</span>' : '') + '<em>+' + (r.pts[a.id] || 0) + '</em></div></div>' : '') +
      '</div>';
  }
  function tvMatchup(v, revealed) {
    const m = v.matchup;
    const tag = revealed && m.result && m.result.tag;
    return '<div class="qp-match"><div class="qp-head"><span class="qp-kicker">' + roundName(v) + ' · ' + (m.index + 1) + ' of ' + m.count + '</span>' + timer(v) + '</div>' +
      '<div class="qp-prompt">' + esc(m.prompt) + '</div>' +
      '<div class="qp-vs">' + bubble('a', m.a, m, revealed) + '<div class="qp-vs-mid">VS</div>' + bubble('b', m.b, m, revealed) + '</div>' +
      (tag === 'quiplash' ? '<div class="qp-stamp">QUIPLASH!</div>' : tag === 'jinx' ? '<div class="qp-stamp jinx">JINX!</div>' : tag === 'forfeit' ? '<div class="qp-stamp jinx">FORFEIT</div>' : '') +
      (!revealed ? '<div class="qp-foot" data-qp-votefoot>' + voteFootText(v) + '</div>' : '') + '</div>';
  }
  // Rank movement vs the standings at the start of this round: green up,
  // red down, grey dash for no change. Null move (round 1) shows nothing.
  function moveChip(s, big) {
    if (s.move === null || s.move === undefined) return '';
    const fs = big ? 'calc(var(--u) * 1.7)' : '15px';
    if (s.move > 0) return '<span style="color:#2fd27a;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span style="color:#ff5b6e;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25bc' + (-s.move) + '</span>';
    return '<span style="color:#b9b3d9;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u2013</span>';
  }
  function tvScores(v, title, extra, compact) {
    const max = Math.max(1, ...v.scores.map((s) => s.score));
    const n = v.scores.length;
    const boardCls = compact ? (n > 6 ? ' cols2' : ' tight') : (n > 8 ? ' cols2' : n > 6 ? ' tight' : '');
    return '<div class="qp-center' + (extra || '') + '"><div class="qp-kicker">' + title + '</div><div class="qp-board' + boardCls + '">' + v.scores.map((s, i) =>
      '<div class="qp-row" style="animation-delay:' + (i * 0.08) + 's"><span style="font-family:var(--font-display);font-weight:800;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="n">' + esc(s.name) + '</span>' +
      '<div class="qp-sbar"><span style="width:' + Math.max(3, pct(s.score, max)) + '%;background:' + s.color + '"></span></div><b>' + s.score + '</b>' +
      (s.gained ? '<em>+' + s.gained + '</em>' : '') + moveChip(s, true) + '</div>').join('') + '</div>' +
      (v.timerEnds ? '<div class="qp-foot">Continuing in ' + timer(v) + '</div>' : '') + '</div>';
  }
  function tvLast(v) {
    const L = v.last;
    if (v.phase === 'lastAnswer') return tvProgress(v, 'LAST LASH', esc(L.prompt) + '<br><small>Everyone answers this one. Write it on your phone.</small>');
    const rev = v.phase === 'lastReveal' || v.phase === 'over';
    return '<div class="qp-match"><div class="qp-head"><span class="qp-kicker">LAST LASH</span>' + timer(v) + '</div><div class="qp-prompt">' + esc(L.prompt) + '</div>' +
      '<div class="qp-lgrid ' + (L.answers.length > 6 ? 'd4' : L.answers.length > 4 ? 'd3' : '') + '">' + L.answers.map((a, i) => '<div class="qp-lcard' + (a.shown ? ' rev' : rev ? ' pending' : '') + (L.answers.length > 6 ? (a.text.length > 55 ? ' xs' : a.text.length > 30 ? ' sm' : '') : '') + '" data-aid="' + a.id + '">' + lcardInner(a, i, rev) + '</div>').join('') + '</div>' +
      (rev ? '<div class="qp-foot" data-qp-lastrevfoot>' + lastRevFootText(v) + '</div>' : '<div class="qp-foot" data-qp-lastfoot>' + lastVoteFootText(v) + '</div>') + '</div>';
  }
  // One Last Lash card's inner HTML: number + text always, author and
  // points only once that answer has been revealed ("?" until then, and
  // nothing extra while voting).
  function lcardInner(a, i, rev) {
    return '<span class="num">' + (i + 1) + '</span><div class="qp-text">' + esc(a.text) + '</div>' +
      (a.shown
        ? '<div class="qp-author">' + (a.author ? PG.avatar(a.author) + '<span>' + esc(a.author.name) + '</span>' : '') + '<em>' + a.votes + ' vote' + (a.votes === 1 ? '' : 's') + ' · +' + a.pts + '</em></div>'
        : (rev ? '<div class="qp-lhidden">?</div>' : ''));
  }
  // Footer texts, shared by the full render and the surgical patches so
  // the patched DOM always matches what a full render would produce.
  function voteFootText(v) { return 'Vote on your phone · ' + v.matchup.votes + ' of ' + v.matchup.voters + ' voted'; }
  function lastVoteFootText(v) { return 'Vote for your favorite on your phone · ' + v.last.voted + ' voted'; }
  function lastRevFootText(v) {
    return v.last.shown < v.last.answers.length
      ? 'Revealing lowest to highest · ' + v.last.shown + ' of ' + v.last.answers.length + ' shown'
      : 'That\'s the Last Lash — final scores next';
  }
  function tvOver(v, api) {
    const w = v.scores.filter((s) => (v.winners || []).includes(s.id));
    return '<div class="qp-center qp-overbox"><div class="qp-winhead"><div class="qp-crown">👑</div><div><div class="qp-kicker">GAME OVER</div><h1 class="qp-big">' + w.map((x) => esc(x.name)).join(' & ') + '</h1><p class="qp-sub">' + (w[0] ? w[0].score + ' points' : '') + '</p></div></div>' +
      tvScores(v, 'FINAL SCORES', ' small', true) + topAnswersHtml(v) + statsHtml(v) +
      (api.isController ? '<div class="row qp-overbtns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') + '</div>';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  // Top-voted answers of the night (top 3, with author and votes).
  function topAnswersHtml(v) {
    const top = v.topAnswers || [];
    if (!top.length) return '';
    return '<div class="qp-top"><div class="qp-kicker">TOP ANSWERS OF THE NIGHT</div>' + top.map((a, i) =>
      '<div class="qp-top-row"><span class="qp-top-rank">' + (i + 1) + '</span>' +
      '<span class="qp-top-text">\u201c' + esc(a.text) + '\u201d</span>' +
      '<span class="qp-top-who">' + (a.author ? PG.avatar(a.author) + '<span>' + esc(a.author.name) + '</span>' : '') + '</span>' +
      '<b>' + a.votes + ' vote' + (a.votes === 1 ? '' : 's') + '</b></div>').join('') + '</div>';
  }

  // TV sounds: compare with the last view.
  function sounds(v, p, api) {
    if (!p) return;
    if (v.phase !== p.phase) {
      // Time ran out on the writing: buzzer first.
      if ((p.phase === 'answer' || p.phase === 'lastAnswer') && p.timerEnds && v.now >= p.timerEnds - 600) api.sfx('timeup');
      if (v.phase === 'vote' || v.phase === 'lastVote') api.sfx('flip'); // the answers slam onto the screen
      else if (v.phase === 'reveal' || v.phase === 'lastReveal') {
        const tag = v.matchup && v.matchup.result && v.matchup.result.tag;
        api.sfx(tag === 'quiplash' ? 'cheer' : tag === 'jinx' || tag === 'forfeit' ? 'bad' : 'reveal');
      } else if (v.phase === 'scores') api.sfx('score');
      else if (v.phase === 'answer' || v.phase === 'lastAnswer') api.sfx('start');
      return;
    }
    if (v.phase === 'vote' && p.matchup && v.matchup && v.matchup.index !== p.matchup.index) { api.sfx('flip'); return; }
    if (v.phase === 'vote' && p.matchup && v.matchup && v.matchup.votes > p.matchup.votes) api.sfx('vote');
    if (v.phase === 'lastVote' && v.last && p.last && v.last.voted > p.last.voted) api.sfx('vote');
    // Last Lash reveal: a pop per answer, a cheer when the winner lands.
    if (v.phase === 'lastReveal' && v.last && p.last && v.last.shown > p.last.shown) api.sfx(v.last.shown >= (v.last.answers || []).length ? 'cheer' : 'pop');
    if ((v.phase === 'answer' || v.phase === 'lastAnswer') && v.progress.done > p.progress.done) api.sfx('pop');
  }
  // A vote only changes the vote count, and a reveal step only reveals
  // one more card. Rebuilding the whole screen on those views replays the
  // answer pop-in animations, so patch the changed bits in place instead.
  // Every patch falls back to a full render when the DOM is not as
  // expected, and refreshes PG.render's HTML cache with the exact string
  // a full render would produce, so the cache stays truthful.
  function sameMatchup(a, b) {
    return !!a && !!b && a.index === b.index && a.prompt === b.prompt && a.a.text === b.a.text && a.b.text === b.b.text;
  }
  function sameLastList(a, b) {
    if (!a || !b || a.prompt !== b.prompt) return false;
    const aa = a.answers || [], bb = b.answers || [];
    return aa.length === bb.length && aa.every((x, i) => x.id === bb[i].id && x.text === bb[i].text);
  }
  function patchVoteFoot(el, v) {
    const foot = el.querySelector && el.querySelector('[data-qp-votefoot]');
    if (!foot) return false;
    foot.textContent = voteFootText(v);
    return true;
  }
  function patchLastVoteFoot(el, v) {
    const foot = el.querySelector && el.querySelector('[data-qp-lastfoot]');
    if (!foot) return false;
    foot.textContent = lastVoteFootText(v);
    return true;
  }
  function patchPickOn(el, meVote) {
    if (!el.querySelectorAll) return false;
    const btns = el.querySelectorAll('.qp-pick[data-pick]');
    if (!btns.length) return false;
    btns.forEach((b) => b.classList.toggle('on', b.dataset.pick === meVote));
    return true;
  }
  function patchLastReveal(el, v, isTv) {
    if (!el.querySelectorAll || !v.last || !v.last.answers) return false;
    const nodes = el.querySelectorAll(isTv ? '.qp-lcard[data-aid]' : '.player-row[data-aid]');
    if (nodes.length !== v.last.answers.length) return false;
    const byId = {};
    nodes.forEach((n) => { byId[n.dataset.aid] = n; });
    let ok = true;
    v.last.answers.forEach((a, i) => {
      const node = byId[a.id];
      if (!node) { ok = false; return; }
      if (a.shown && !node.classList.contains('rev')) {
        if (isTv) { node.innerHTML = lcardInner(a, i, true); node.classList.remove('pending'); }
        else node.innerHTML = lrPhoneRowInner(a);
        node.classList.add('rev');
      }
    });
    if (!ok) return false;
    const foot = el.querySelector && el.querySelector('[data-qp-lastrevfoot]');
    if (foot) foot.textContent = lastRevFootText(v);
    return true;
  }
  // Skipping the writing ends it for everyone, so ask first.
  function skipConfirm(v) {
    return v.phase === 'answer' || v.phase === 'lastAnswer' ? ' data-confirm="Stop writing now? Anyone not done gets a blank."' : '';
  }
  function tvHtml(v, api) {
    let body = '';
    if (v.phase === 'answer') body = tvProgress(v, 'Answer on your phone!', 'Two prompts each. Be funny.');
    else if (v.phase === 'vote') body = tvMatchup(v, false);
    else if (v.phase === 'reveal') body = tvMatchup(v, true);
    else if (v.phase === 'scores') body = tvScores(v, 'SCORES AFTER ROUND ' + v.round);
    else if (v.phase.startsWith('last')) body = tvLast(v);
    else if (v.phase === 'over') body = tvOver(v, api);
    const ctl = api.isController && v.phase !== 'over' ? '<button class="btn btn-ghost btn-sm qp-skip" data-act="next"' + skipConfirm(v) + '>Skip ahead ›</button>' : '';
    return '<div class="qp-tv phase-' + v.phase + '">' + body + ctl + '</div>';
  }
  function tv(el, v, api) {
    sounds(v, api.prev, api);
    const p = api.prev;
    if (p && v.phase === 'vote' && p.phase === 'vote' && sameMatchup(p.matchup, v.matchup) && patchVoteFoot(el, v)) { el.__html = tvHtml(v, api); return; }
    if (p && v.phase === 'lastVote' && p.phase === 'lastVote' && sameLastList(p.last, v.last) && patchLastVoteFoot(el, v)) { el.__html = tvHtml(v, api); return; }
    if (p && v.phase === 'lastReveal' && p.phase === 'lastReveal' && sameLastList(p.last, v.last) && patchLastReveal(el, v, true)) { el.__html = tvHtml(v, api); return; }
    api.render(el, tvHtml(v, api));
  }

  // ---------------------------------------------------------------- phone
  // One Last Lash row's inner HTML on a phone: avatar + text always,
  // points only once that answer has been revealed.
  function lrPhoneRowInner(a) {
    return (a.shown && a.author ? PG.avatar(a.author) : PG.avatar({ name: '?', color: '#6b6580' })) +
      '<span class="name">' + esc(a.text) + '</span><span class="wins">' + (a.shown ? '+' + a.pts : '…') + '</span>';
  }
  function phone(el, v, api) {
    const me = v.me || {};
    const p = api.prev;
    // Same deal as the TV: a vote only changes this phone's own pick, and
    // a reveal step only reveals one more row, so patch in place instead
    // of rebuilding the buttons. (Votes by other players do not change
    // this screen at all, so PG.render already skips those.)
    if (p && v.phase === 'vote' && p.phase === 'vote' && sameMatchup(p.matchup, v.matchup) && patchPickOn(el, me.vote)) return;
    if (p && v.phase === 'lastVote' && p.phase === 'lastVote' && sameLastList(p.last, v.last) && patchPickOn(el, me.lastVote)) return;
    if (p && v.phase === 'lastReveal' && p.phase === 'lastReveal' && sameLastList(p.last, v.last) && patchLastReveal(el, v, false)) return;
    const remote = api.mode === 'phones';
    let body = '<div class="qp-strip"><span>' + roundName(v) + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'answer') {
      const todo = (me.todo || []);
      const next = todo.find((t) => !t.answered);
      if (next) {
        const n = todo.indexOf(next) + 1;
        body += '<form class="qp-answer" data-act="answer"><div class="qp-count">Prompt ' + n + ' of ' + todo.length + '</div>' +
          '<div class="qp-pcard">' + esc(next.prompt) + '</div><input type="hidden" name="index" value="' + next.index + '">' +
          '<textarea class="input" id="qp-a-' + next.index + '" name="text" data-keep maxlength="80" rows="2" placeholder="Your answer"></textarea>' +
          '<button class="btn btn-primary btn-big btn-block" type="submit">SEND</button>' +
          '<button type="button" class="link-btn" data-act="safety" data-index="' + next.index + '">Stuck? Use a safety quip</button></form>';
      } else if (todo.length) body += '<div class="qp-wait"><div class="e">✅</div><b>All done!</b><p>Watch the TV while the others finish.</p></div>';
      else body += '<div class="qp-wait"><b>Sit this round out</b><p>You will vote on the answers.</p></div>';
    } else if (v.phase === 'vote' || v.phase === 'reveal') {
      const m = v.matchup;
      if (remote || v.phase === 'reveal') body += '<div class="qp-pcard small">' + esc(m.prompt) + '</div>';
      if (v.phase === 'vote') {
        if (me.isAuthor) body += '<div class="qp-wait"><div class="e">🤞</div><b>Your answer is up!</b><p>Everyone else is voting.</p></div>';
        else body += '<div class="qp-pick-t">Which is funnier?</div>' + ['a', 'b'].map((k) =>
          '<button class="qp-pick ' + k + (me.vote === m[k].id ? ' on' : '') + '" data-act="vote" data-pick="' + m[k].id + '">' + (m[k].text ? esc(m[k].text) : '<i>(no answer)</i>') + '</button>').join('');
      } else {
        const r = m.result;
        body += ['a', 'b'].map((k) => '<div class="qp-mini ' + k + '"><span>' + esc(m[k].text || '(no answer)') + '</span><b>' + (m[k].author ? esc(m[k].author.name) : '') + ' +' + (r.pts[m[k].id] || 0) + '</b></div>').join('');
        if (r.tag === 'quiplash') body += '<div class="qp-ph-stamp">QUIPLASH!</div>';
        if (r.tag === 'jinx') body += '<div class="qp-ph-stamp">JINX!</div>';
      }
    } else if (v.phase === 'scores' || v.phase === 'over') {
      const mine = v.scores.find((s) => api.me && s.id === api.me.id) || {};
      const rank = mine.rank || (v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1);
      const moveTxt = mine.move === null || mine.move === undefined ? '' : (mine.move > 0 ? ' \u00b7 \u25b2' + mine.move : mine.move < 0 ? ' \u00b7 \u25bc' + (-mine.move) : ' \u00b7 no change');
      const gainTxt = mine.gained ? ' \u00b7 +' + mine.gained + ' this round' : '';
      body += '<div class="qp-wait"><div class="e">' + (rank === 1 ? '🏆' : '📊') + '</div><b>' + (v.phase === 'over' ? (rank === 1 ? 'You win!' : 'You finished #' + rank) : 'You are #' + rank) + '</b><p>' + (me.score || 0) + ' points' + gainTxt + moveTxt + '</p></div>';
      body += v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + (s.gained ? '<span style="color:#2fd27a;font-weight:800">+' + s.gained + '</span>' : '') + moveChip(s, false) + '<span class="wins">' + s.score + '</span></div>').join('');
      if (v.phase === 'over') body += topAnswersHtml(v) + statsHtml(v);
      if (v.phase === 'over' && api.isHost) body += '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>';
    } else if (v.phase === 'lastAnswer') {
      body += me.lastAnswered ? '<div class="qp-wait"><div class="e">✅</div><b>Locked in!</b><p>Waiting for the others.</p></div>'
        : '<form class="qp-answer" data-act="lastAnswer"><div class="qp-count">LAST LASH · everyone answers</div><div class="qp-pcard">' + esc(v.last.prompt) + '</div>' +
          '<textarea class="input" id="qp-last" name="text" data-keep maxlength="80" rows="2" placeholder="Your answer"></textarea>' +
          '<button class="btn btn-primary btn-big btn-block" type="submit">SEND</button><button type="button" class="link-btn" data-act="safety">Stuck? Use a safety quip</button></form>';
    } else if (v.phase === 'lastVote') {
      // Numbered like the cards on the TV, so the room can say "number 4!".
      const all = v.last.answers || [];
      const mine = all.map((a, i) => Object.assign({ n: i + 1 }, a)).filter((a) => !(api.me && a.id === api.me.id));
      body += (remote ? '<div class="qp-pcard small">' + esc(v.last.prompt) + '</div>' : '') + '<div class="qp-pick-t">Vote for your favorite</div>' +
        '<div class="qp-lvlist' + (mine.length > 5 ? ' many' : '') + '">' + mine.map((a) =>
        '<button class="qp-pick lv' + (me.lastVote === a.id ? ' on' : '') + '" data-act="lastVote" data-pick="' + a.id + '"><span class="qp-lvn">' + a.n + '</span>' + esc(a.text) + '</button>').join('') + '</div>';
    } else if (v.phase === 'lastReveal') {
      body += remote ? (v.last.answers || []).map((a) => '<div class="player-row' + (a.shown ? ' rev' : '') + '" data-aid="' + a.id + '">' + lrPhoneRowInner(a) + '</div>').join('')
        : '<div class="qp-wait"><div class="e">🎤</div><b>Results on the TV</b></div>';
    }
    if (api.isHost && v.phase !== 'over') body += '<p class="center qp-hostskip"><button class="btn btn-ghost btn-block" data-act="next"' + skipConfirm(v) + '>Skip ahead ›</button></p>';
    api.render(el, '<div class="qp-ph">' + body + '</div>');
  }

  // Music: groovy while people write, upbeat game show while they read and vote.
  function music(v) { return v.phase === 'answer' || v.phase === 'lastAnswer' ? 'writing' : 'playful'; }

  PG.register('quiplash', { art, tv, phone, music, quietPhases: true });
})();
