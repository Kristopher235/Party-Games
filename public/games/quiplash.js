// Quiplash screens. TV = prompt + head to head answers + reveal. Phone = write answers, vote.
(function () {
  const esc = PG.esc;

  // Logos. The hub tile shows the default look's logo. In a room, the lobby shows the logo of the room's look.
  function art(settings) {
    const look = settings && settings.look;
    if (look && LOGOS[look]) return LOGOS[look]();
    if (look === 'comic' || look === 'late') return artCartoon(); // the two Cartoon Stage cousins share its logo
    return artClub2(); // Brick is the default look
  }
  function artCartoon() {
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M22 22h80a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12H52l-18 16v-16H22a12 12 0 0 1-12-12V34a12 12 0 0 1 12-12z" fill="#fff"/>' +
      '<path d="M98 44h80a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12h-12v16l-18-16H98a12 12 0 0 1-12-12V56a12 12 0 0 1 12-12z" fill="#ffcf3f"/>' +
      '<text x="62" y="56" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#ff4f8b">LOL</text>' +
      '<text x="138" y="78" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="22" text-anchor="middle" fill="#1b1433">HA!</text></svg>';
  }
  // Comedy Club: Velvet. A gold-trimmed stage arch, red velvet curtains, a warm spotlight on a brass mic, and a cue card that says HA!
  function artClub() {
    let scallops = '';
    for (let x = 22; x < 178; x += 13) scallops += 'M' + x + ' 20a6.5 6.5 0 0 0 13 0';
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg"><defs>' +
      '<linearGradient id="qpvG" x1="0" x2="1"><stop offset="0" stop-color="#4a0a0d"/><stop offset=".38" stop-color="#9e2a2b"/><stop offset=".58" stop-color="#c9534f"/><stop offset=".8" stop-color="#7d1d1f"/><stop offset="1" stop-color="#4a0a0d"/></linearGradient>' +
      '<pattern id="qpvF" width="11" height="125" patternUnits="userSpaceOnUse"><rect width="11" height="125" fill="url(#qpvG)"/></pattern>' +
      '<linearGradient id="qpvS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2d6" stop-opacity=".6"/><stop offset="1" stop-color="#fff2d6" stop-opacity=".04"/></linearGradient>' +
      '<linearGradient id="qpvM" x1="0" x2="1"><stop offset="0" stop-color="#a8691e"/><stop offset=".45" stop-color="#f4c070"/><stop offset="1" stop-color="#b8772a"/></linearGradient>' +
      '<clipPath id="qpvA"><path d="M24 117V44Q24 10 100 10Q176 10 176 44V117Z"/></clipPath></defs>' +
      '<path d="M24 117V44Q24 10 100 10Q176 10 176 44V117Z" fill="#1a1210"/>' +
      '<g clip-path="url(#qpvA)">' +
      '<path d="M91 10h18l34 98H57z" fill="url(#qpvS)"/>' +
      '<rect x="24" y="100" width="152" height="17" fill="#3b2016"/><path d="M24 100h152" stroke="#e09f3e" stroke-width="1.5" opacity=".7"/>' +
      '<ellipse cx="100" cy="104" rx="36" ry="5.5" fill="#fff2d6" opacity=".35"/>' +
      '<path d="M24 10H64Q56 48 50 66Q60 92 52 117H24Z" fill="url(#qpvF)"/>' +
      '<path d="M176 10H136Q144 48 150 66Q140 92 148 117H176Z" fill="url(#qpvF)"/>' +
      '<path d="M50 66q5 3 0 7M150 66q-5 3 0 7" stroke="#e09f3e" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<rect x="24" y="8" width="152" height="12" fill="url(#qpvF)"/><path d="' + scallops + 'V8H22Z" fill="url(#qpvF)"/>' +
      '<path d="M100 62v40M88 104h24" stroke="#0e0807" stroke-width="4" stroke-linecap="round"/>' +
      '<rect x="92" y="34" width="16" height="28" rx="8" fill="url(#qpvM)"/>' +
      '<path d="M94 42h12M94 48h12M94 54h12" stroke="#6b4214" stroke-width="1.6"/><rect x="90" y="58" width="20" height="4" rx="2" fill="#e09f3e"/></g>' +
      '<path d="M24 117V44Q24 10 100 10Q176 10 176 44V117" fill="none" stroke="#e09f3e" stroke-width="4"/>' +
      '<g transform="rotate(7 150 44)"><rect x="118" y="24" width="66" height="40" rx="6" fill="#f2e8cf"/><path d="M126 62l-10 12 20-12z" fill="#f2e8cf"/>' +
      '<text x="151" y="55" font-family="DM Serif Display, Georgia, serif" font-style="italic" font-size="30" text-anchor="middle" fill="#9e2a2b">HA!</text></g></svg>';
  }
  // Comedy Club: Brick. A brick wall lit cool blue from the side, a neon "comedy" sign, a LIVE light, a mic stand and a stool.
  function artClub2() {
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg"><defs>' +
      '<pattern id="qpbB" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="#5a1d19"/><rect x="0" y="0" width="11" height="5" fill="#64211c"/><rect x="12" y="6" width="11" height="5" fill="#4e1815"/>' +
      '<path d="M0 5.5h24M0 11.5h24M12 0v5.5M0 6v6M24 6v6" stroke="#1f0c0a" stroke-width="1.2"/></pattern>' +
      '<radialGradient id="qpbV" cx=".45" cy=".4" r=".75"><stop offset=".4" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0c0605" stop-opacity=".85"/></radialGradient>' +
      '<linearGradient id="qpbR" x1="1" x2="0"><stop offset="0" stop-color="#5a96a4" stop-opacity=".6"/><stop offset=".45" stop-color="#335c67" stop-opacity="0"/></linearGradient>' +
      '<filter id="qpbN" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur stdDeviation="2.6" result="b"/><feFlood flood-color="#e09f3e"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<filter id="qpbL" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="1.8" result="b"/><feFlood flood-color="#ff4d40"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<clipPath id="qpbC"><rect x="6" y="8" width="188" height="110" rx="12"/></clipPath></defs>' +
      '<g clip-path="url(#qpbC)"><rect x="6" y="8" width="188" height="110" fill="url(#qpbB)"/>' +
      '<ellipse cx="100" cy="46" rx="70" ry="34" fill="#e09f3e" opacity=".16"/>' +
      '<rect x="6" y="8" width="188" height="110" fill="url(#qpbV)"/><rect x="6" y="8" width="188" height="110" fill="url(#qpbR)"/>' +
      '<rect x="6" y="104" width="188" height="14" fill="#140a08"/><path d="M6 104h188" stroke="#335c67" stroke-width="1.5"/>' +
      '<g fill="#0c0706"><rect x="39" y="50" width="3" height="54"/><path d="M40.5 52l15-18" stroke="#0c0706" stroke-width="3"/><rect x="51" y="22" width="9" height="15" rx="4.5" transform="rotate(40 55.5 29.5)"/><path d="M30 106l10.5-9 10.5 9" stroke="#0c0706" stroke-width="3" fill="none"/>' +
      '<ellipse cx="160" cy="80" rx="13" ry="3.5"/><rect x="149" y="81" width="2.5" height="23"/><rect x="168.5" y="81" width="2.5" height="23"/><rect x="150" y="94" width="20" height="2"/></g>' +
      '<path d="M43 50v54M59 24l-15 22M174 80v24" stroke="#6fa3b0" stroke-width="1.2" opacity=".75"/></g>' +
      '<rect x="6" y="8" width="188" height="110" rx="12" fill="none" stroke="#1a1210" stroke-width="3"/>' +
      '<g filter="url(#qpbL)"><rect x="84" y="16" width="32" height="13" rx="3" fill="none" stroke="#ff6a5e" stroke-width="1.8"/><text x="100" y="26" font-family="Inter, sans-serif" font-weight="800" font-size="9" letter-spacing="2" text-anchor="middle" fill="#ffd9d4">LIVE</text></g>' +
      '<text x="100" y="78" font-family="Yellowtail, cursive" font-size="50" text-anchor="middle" fill="#fff1d6" filter="url(#qpbN)">comedy</text></svg>';
  }
  // Sticker Bomb: two die-cut speech bubble stickers, coral and aqua, with white borders.
  function artSticker() {
    const bub = (x, y, w, h, fill, tail, rot, word, ink) => '<g transform="rotate(' + rot + ' ' + (x + w / 2) + ' ' + (y + h / 2) + ')">' +
      '<g filter="url(#qpsh)"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="20" fill="#fff"/>' + tail.replace('F', '#fff') + '</g>' +
      '<rect x="' + (x + 6) + '" y="' + (y + 6) + '" width="' + (w - 12) + '" height="' + (h - 12) + '" rx="15" fill="' + fill + '"/>' +
      '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 11) + '" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="30" text-anchor="middle" fill="' + ink + '">' + word + '</text></g>';
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg"><defs><filter id="qpsh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="3" flood-color="#16161d" flood-opacity=".35"/></filter></defs>' +
      bub(12, 16, 100, 58, '#ff5e5b', '<path d="M34 70l-6 22 26-20z" fill="F"/>', -6, 'LOL', '#16161d') +
      bub(88, 50, 100, 58, '#00cecb', '<path d="M164 104l8 18-26-14z" fill="F"/>', 5, 'OOF', '#16161d') +
      '<path d="M170 14l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#ffed66" stroke="#16161d" stroke-width="2.5" stroke-linejoin="round"/></svg>';
  }
  // Dive Bar: a neon tube speech bubble and a lightning bolt, glowing tangerine and ice blue.
  function artDive() {
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg"><defs><filter id="qpglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>' +
      '<g filter="url(#qpglow)" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M30 20h106a14 14 0 0 1 14 14v38a14 14 0 0 1-14 14H70l-22 20v-20H30a14 14 0 0 1-14-14V34a14 14 0 0 1 14-14z" stroke="#ef7b45" stroke-width="5"/>' +
      '<path d="M176 30l-18 32h16l-20 36" stroke="#5eb1bf" stroke-width="5"/></g>' +
      '<text x="83" y="64" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="32" letter-spacing="2" text-anchor="middle" fill="#fff4ec" filter="url(#qpglow)">QUIP!</text></svg>';
  }
  const LOGOS = { club: artClub, club2: artClub2, cartoon: artCartoon, sticker: artSticker, dive: artDive };

  // Countdowns tick on the TV in the last 5 s while people answer or vote; reveals and score screens stay quiet.
  const quietPhase = (v) => v.phase === 'reveal' || v.phase === 'scores' || v.phase === 'lastReveal';
  const timer = (v) => (v.timerEnds ? '<span class="qp-timer" data-ends="' + v.timerEnds + '"' + (quietPhase(v) ? ' data-quiet' : '') + '></span>' : '');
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
      (!revealed ? '<div class="qp-foot" data-qp-votefoot>' + voteFootText(v) + '</div>'
        : WHY[tag] ? '<div class="qp-foot qp-why">' + WHY[tag] + '</div>' : '') + '</div>';
  }
  // One plain line under the stamp, so everyone knows what just happened.
  const WHY = {
    quiplash: 'Every single vote. Bonus points!',
    jinx: 'Same answer. Nobody scores.',
    forfeit: 'Only one answer came in. Free points.',
    blank: 'Nobody answered this one.'
  };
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
    const boardCls = compact ? (n > 4 ? ' cols2' : ' tight') : (n > 8 ? ' cols2' : n > 6 ? ' tight' : '');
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
    return '<span class="num">' + (a.n || i + 1) + '</span><div class="qp-text">' + esc(a.text) + '</div>' +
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
      : 'That\'s the Last Lash. Final scores next.';
  }
  function tvOver(v, api) {
    const w = v.scores.filter((s) => (v.winners || []).includes(s.id));
    return '<div class="qp-center qp-overbox"><div class="qp-winhead"><div class="qp-crown">' + PG.icon('crown') + '</div><div><div class="qp-kicker">GAME OVER</div><h1 class="qp-big">' + (w.length ? w.map((x) => esc(x.name)).join(' & ') : 'No points scored') + '</h1><p class="qp-sub">' + (w[0] ? w[0].score + ' points' : '') + '</p></div></div>' +
      tvScores(v, 'FINAL SCORES', ' small', true) + topAnswersHtml(v) + statsHtml(v) +
      (api.isController ? '<div class="row qp-overbtns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') + '</div>';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  // Top-voted answers of the night (top 3, with author and votes).
  // Phones show a slice (from, to) under their own heading, so the final screen fits.
  function topAnswersHtml(v, from, to, kicker) {
    const top = (v.topAnswers || []).slice(from || 0, to);
    if (!top.length) return '';
    return '<div class="qp-top"><div class="qp-kicker">' + (kicker || 'TOP ANSWERS OF THE NIGHT') + '</div>' + top.map((a, i) =>
      '<div class="qp-top-row"><span class="qp-top-rank">' + (i + 1 + (from || 0)) + '</span>' +
      '<span class="qp-top-text">\u201c' + esc(a.text) + '\u201d</span>' +
      '<span class="qp-top-who">' + (a.author ? PG.avatar(a.author) + '<span>' + esc(a.author.name) + '</span>' : '') + '</span>' +
      '<b>' + a.votes + ' vote' + (a.votes === 1 ? '' : 's') + '</b></div>').join('') + '</div>';
  }

  // TV sounds: compare with the last view. Reveal: the bars fill with a blip, then about a second
  // later the payoff lands with the stamp (QUIPLASH = sting + crowd, jinx = comic double buzz,
  // forfeit = flat buzz, a clear winner = score chime). Last Lash cards pop a little higher each time.
  // The voice is a soft, low boop (tools/sfx-quiplash-soft.py) and the climbs are small, so nothing gets shrill.
  let later = [], heard = null;
  function sounds(v, p, api) {
    if (!p || v === heard) return; // same view drawn again (room update): no repeats
    heard = v;
    if (v.phase !== p.phase || (v.matchup && p.matchup && v.matchup.index !== p.matchup.index)) { later.forEach(clearTimeout); later = []; }
    const at = (ms, fn) => later.push(setTimeout(fn, ms));
    // A forfeit can go straight from one reveal to the next: that is a new reveal too.
    const newMatch = v.matchup && p.matchup && v.matchup.index !== p.matchup.index;
    // Comedy Club looks add club sounds: a light clunk when the spotlight moves, a finger snap per vote, a rimshot for a clear win.
    const club = typeof document !== 'undefined' && /^club/.test((document.body && document.body.dataset.gtheme) || '');
    if (v.phase !== p.phase || (v.phase === 'reveal' && newMatch)) {
      // Time ran out on the writing: buzzer first.
      if ((p.phase === 'answer' || p.phase === 'lastAnswer') && p.timerEnds && v.now >= p.timerEnds - 600) api.sfx('timeup');
      if (v.phase === 'vote' || v.phase === 'lastVote') { api.sfx('transition'); if (club && v.phase === 'vote') api.sfx('spot', { vol: 0.5 }); }
      else if (v.phase === 'reveal') {
        const r = v.matchup && v.matchup.result;
        const tag = r && r.tag;
        api.sfx('reveal');
        if (club) at(1000, () => api.sfx('spot', { vol: 0.8 }));
        at(1100, () => {
          if (tag === 'quiplash') { api.sfx('sting', { force: true }); api.sfx('cheer', { force: true }); }
          else if (tag === 'jinx') { api.sfx('wrong'); api.sfx('groan', { vol: 0.8, force: true }); }
          else if (tag === 'forfeit' || tag === 'blank') api.sfx('bad');
          else if (r && r.total && v.matchup.a) {
            // The crowd reacts to the vote split: a big laugh for a blowout, a smaller one for a clear win,
            // an "ooh" for a squeaker and an "aww" for a dead tie.
            const x = r.counts[v.matchup.a.id] || 0, y = r.counts[v.matchup.b.id] || 0;
            const share = Math.max(x, y) / r.total;
            if (x === y) api.sfx('groan', { vol: 0.75, force: true });
            else {
              if (club) api.sfx('rimshot', { force: true }); else api.sfx('score');
              if (share >= 0.75) at(150, () => api.sfx('laugh', { vol: 0.85, force: true }));
              else if (share > 0.6) at(150, () => api.sfx('laugh', { vol: 0.6, rate: 1.06, force: true }));
              else at(150, () => api.sfx('ooh', { vol: 0.75, force: true }));
            }
          }
        });
      } else if (v.phase === 'lastReveal') api.sfx('drumroll', { vol: 0.7 });
      else if (v.phase === 'scores') api.sfx('score');
      else if (v.phase === 'answer' || v.phase === 'lastAnswer') api.sfx('start');
      return;
    }
    if (v.phase === 'vote' && newMatch) { api.sfx('transition'); return; }
    if (v.phase === 'vote' && p.matchup && v.matchup && v.matchup.votes > p.matchup.votes) api.sfx(club ? 'snap' : 'vote', { rate: 0.96 + Math.min(v.matchup.votes, 8) * 0.015, vol: 0.8 });
    if (v.phase === 'lastVote' && v.last && p.last && v.last.voted > p.last.voted) api.sfx(club ? 'snap' : 'vote', { rate: 0.96 + Math.min(v.last.voted, 8) * 0.015, vol: 0.8 });
    if (v.phase === 'lastReveal' && v.last && p.last && v.last.shown > p.last.shown) {
      const n = v.last.answers ? v.last.answers.length : 0;
      if (v.last.shown >= n && n > 1) { api.sfx('sting', { force: true }); api.sfx('cheer', { force: true }); }
      else api.sfx('pop', { rate: 0.94 + Math.min(v.last.shown, 8) * 0.02, force: true });
    }
    if ((v.phase === 'answer' || v.phase === 'lastAnswer') && v.progress.done > p.progress.done) api.sfx('pop', { rate: 0.96 + Math.min(v.progress.done, 8) * 0.015, vol: 0.8 });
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
    const t = voteFootText(v);
    if (foot.textContent !== t) { foot.textContent = t; if (foot.classList) { foot.classList.remove('bump'); void foot.offsetWidth; foot.classList.add('bump'); } }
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
  // Comedy Club stage parts (spotlight, haze, curtains, floor, sign). Hidden in every other look.
  const STAGE = '<div class="qp-stage" aria-hidden="true"><i class="qp-cl"></i><i class="qp-cr"></i><i class="qp-val"></i><i class="qp-sign"></i><i class="qp-mic"></i><i class="qp-floor"></i><i class="qp-spot"></i><i class="qp-pool"></i><i class="qp-haze"></i><i class="qp-flash"></i></div>';
  // On a reveal the TV says who won, so the spotlight can swing to that side.
  function winAttrs(v) {
    const m = v.matchup, r = m && m.result;
    if (v.phase !== 'reveal' || !r || !m.a || !m.b) return '';
    const ca = r.counts[m.a.id] || 0, cb = r.counts[m.b.id] || 0;
    return ' data-win="' + (ca > cb ? 'a' : cb > ca ? 'b' : 'tie') + '"' + (r.tag ? ' data-tag="' + esc(r.tag) + '"' : '');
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
    return '<div class="qp-tv phase-' + v.phase + '"' + winAttrs(v) + '>' + STAGE + body + ctl + '</div>';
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
  let buzzed = null;
  // Enter on the phone keyboard sends the answer (answers are one line anyway).
  if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !e.target.closest) return;
    const f = e.target.closest('form.qp-answer');
    if (!f || e.target.tagName !== 'TEXTAREA') return;
    e.preventDefault();
    if (f.requestSubmit) f.requestSubmit(); else f.querySelector('[type="submit"]').click();
  });
  function phone(el, v, api) {
    const me = v.me || {};
    const p = api.prev;
    // Your answer's result as a buzz, timed with the TV stamp.
    if (p && v !== buzzed && p.phase === 'vote' && v.phase === 'reveal' && me.isAuthor && navigator.vibrate && api.me && v.matchup && v.matchup.result) {
      buzzed = v;
      const r = v.matchup.result, mineN = r.counts[api.me.id] || 0, other = r.total - mineN;
      const pat = r.tag === 'quiplash' && mineN ? [40, 50, 40, 50, 120] : r.tag === 'jinx' ? [120, 60, 120] : mineN > other ? [40, 50, 40] : [100];
      setTimeout(() => { try { navigator.vibrate(pat); } catch (_) {} }, api.mode === 'phones' ? 0 : 1100);
    }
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
          '<textarea class="input" id="qp-a-' + next.index + '" name="text" data-keep maxlength="80" rows="2" placeholder="Your answer" enterkeyhint="send" autocomplete="off"></textarea>' +
          '<button class="btn btn-primary btn-big btn-block" type="submit">SEND</button>' +
          '<button type="button" class="link-btn" data-act="safety" data-index="' + next.index + '">Stuck? Use a safety quip</button></form>';
      } else if (todo.length) body += '<div class="qp-wait"><div class="e">' + PG.icon('check') + '</div><b>All done!</b><p>Watch the TV while the others finish.</p></div>';
      else body += '<div class="qp-wait"><b>Sit this round out</b><p>You will vote on the answers.</p></div>';
    } else if (v.phase === 'vote' || v.phase === 'reveal') {
      const m = v.matchup;
      // The prompt shows on the phone too, so voters can read it even when the TV is far away.
      body += '<div class="qp-pcard small">' + esc(m.prompt) + '</div>';
      if (v.phase === 'vote') {
        if (me.isAuthor) body += '<div class="qp-wait"><div class="e">' + PG.icon('vote') + '</div><b>Your answer is up!</b><p>Everyone else is voting.</p></div>';
        else body += '<div class="qp-pick-t">Which is funnier?</div>' + ['a', 'b'].map((k) =>
          '<button class="qp-pick ' + k + (me.vote === m[k].id ? ' on' : '') + '" data-act="vote" data-pick="' + m[k].id + '">' + (m[k].text ? esc(m[k].text) : '<i>(no answer)</i>') + '</button>').join('');
      } else {
        const r = m.result;
        const late = remote ? '' : ' late';
        body += ['a', 'b'].map((k) => '<div class="qp-mini ' + k + late + '"><span>' + esc(m[k].text || '(no answer)') + '</span><b>' + (m[k].author ? esc(m[k].author.name) : '') + ' +' + (r.pts[m[k].id] || 0) + '</b></div>').join('');
        if (r.tag === 'quiplash') body += '<div class="qp-ph-stamp' + late + '">QUIPLASH!</div>';
        if (r.tag === 'jinx') body += '<div class="qp-ph-stamp' + late + '">JINX!</div>';
      }
    } else if (v.phase === 'scores' || v.phase === 'over') {
      const mine = v.scores.find((s) => api.me && s.id === api.me.id) || {};
      const rank = mine.rank || (v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1);
      const over = v.phase === 'over';
      const won = over && (me.won || (api.me && (v.winners || []).includes(api.me.id)));
      const noWin = over && !(v.winners || []).length;
      const moveTxt = mine.move === null || mine.move === undefined ? '' : (mine.move > 0 ? ' \u00b7 \u25b2' + mine.move : mine.move < 0 ? ' \u00b7 \u25bc' + (-mine.move) : ' \u00b7 no change');
      const gainTxt = mine.gained ? ' \u00b7 +' + mine.gained + ' this round' : '';
      const headTxt = over ? (won ? 'You win!' : noWin ? 'Nobody scored' : 'You finished #' + rank) : 'You are #' + rank;
      body += '<div class="qp-wait qp-rank"><div class="e">' + (won || (!over && rank === 1) ? PG.icon('trophy') : PG.icon('chart')) + '</div><b>' + headTxt + '</b><p>' + (me.score || 0) + ' points' + gainTxt + moveTxt + '</p></div>';
      // Host buttons right under your result, so they never fall below the fold.
      if (over && api.isHost) body += '<div class="row qp-overbtns-ph"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>';
      // Big groups: top 3 plus your own row; the full list folds away (the TV has it all).
      const row = (s) => '<div class="player-row' + (api.me && s.id === api.me.id ? ' me' : '') + '"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + (s.gained ? '<span style="color:#2fd27a;font-weight:800">+' + s.gained + '</span>' : '') + moveChip(s, false) + '<span class="wins">' + s.score + '</span></div>';
      const short = v.scores.filter((s, i) => i < 3 || (api.me && s.id === api.me.id));
      if (over) {
        // Final screen: your rows and the best answer stay in view; the rest folds, so it fits one
        // phone screen even at 360x640 (the TV shows it all).
        const fold = v.scores.length > 4;
        body += (fold ? short : v.scores).map(row).join('') + topAnswersHtml(v, 0, 1, 'TOP ANSWER OF THE NIGHT');
        const more = (fold ? '<div class="qp-kicker">ALL SCORES</div>' + v.scores.map(row).join('') : '') + topAnswersHtml(v, 1, 3, 'MORE TOP ANSWERS') + statsHtml(v);
        if (more) body += '<details class="qp-more"><summary>' + (fold ? 'All scores and more' : 'More from tonight') + '</summary>' + more + '</details>';
      } else if (v.scores.length > 6) {
        body += short.map(row).join('') + '<details class="qp-more"><summary>All scores</summary>' + v.scores.map(row).join('') + '</details>';
      } else body += v.scores.map(row).join('');
    } else if (v.phase === 'lastAnswer') {
      body += me.lastAnswered ? '<div class="qp-wait"><div class="e">' + PG.icon('check') + '</div><b>Locked in!</b><p>Waiting for the others.</p></div>'
        : '<form class="qp-answer" data-act="lastAnswer"><div class="qp-count">LAST LASH · everyone answers</div><div class="qp-pcard">' + esc(v.last.prompt) + '</div>' +
          '<textarea class="input" id="qp-last" name="text" data-keep maxlength="80" rows="2" placeholder="Your answer" enterkeyhint="send" autocomplete="off"></textarea>' +
          '<button class="btn btn-primary btn-big btn-block" type="submit">SEND</button><button type="button" class="link-btn" data-act="safety">Stuck? Use a safety quip</button></form>';
    } else if (v.phase === 'lastVote') {
      // Numbered like the TV cards, so "number 4" means the same thing on both.
      const all = v.last.answers || [];
      const mine = all.map((a, i) => Object.assign({ n: i + 1 }, a, { n: a.n || i + 1 })).filter((a) => !(api.me && a.id === api.me.id));
      body += '<div class="qp-pcard small">' + esc(v.last.prompt) + '</div><div class="qp-pick-t">Vote for your favorite</div>' +
        '<div class="qp-lvs' + (mine.length > 4 ? ' many' : '') + (mine.length > 8 ? ' lots' : '') + '">' + mine.map((a) =>
        '<button class="qp-pick lv' + (me.lastVote === a.id ? ' on' : '') + '" data-act="lastVote" data-pick="' + a.id + '"><span class="qp-lnum">' + a.n + '</span>' + esc(a.text) + '</button>').join('') + '</div>';
    } else if (v.phase === 'lastReveal') {
      body += remote ? (v.last.answers || []).map((a) => '<div class="player-row' + (a.shown ? ' rev' : '') + '" data-aid="' + a.id + '">' + lrPhoneRowInner(a) + '</div>').join('')
        : '<div class="qp-wait"><div class="e">' + PG.icon('mic') + '</div><b>Results on the TV</b></div>';
    }
    if (api.isHost && v.phase !== 'over') body += '<p class="center qp-hostskip"><button class="btn btn-ghost btn-block" data-act="next"' + skipConfirm(v) + '>Skip ahead ›</button></p>';
    api.render(el, '<div class="qp-ph' + (v.phase === 'over' ? ' qp-over' : '') + '">' + body + '</div>');
  }

  // Music: groovier while people write, playful game-show feel while they read and vote.
  function music(v) { return v.phase === 'answer' || v.phase === 'lastAnswer' ? 'writing' : v.phase === 'scores' ? 'chill' : 'playful'; }

  // Looks (the host's Look setting): Comedy Club Brick (default) and Velvet, Cartoon Stage, Comic Book, Late Night TV, Sticker Bomb, Dive Bar.
  // The shell puts the id on body[data-gtheme]; quiplash.css paints each one.
  const LOOKS = ['club2', 'club', 'cartoon', 'comic', 'late', 'sticker', 'dive'];
  const themeOf = (settings) => (settings && LOOKS.includes(settings.look) ? settings.look : 'club2');

  PG.register('quiplash', { musicOnMoodChange: (current, next) => current !== next && (current === 'writing' || next === 'writing'),  art, logos: LOGOS, tv, phone, music, quietPhases: true, themeOf });
})();
