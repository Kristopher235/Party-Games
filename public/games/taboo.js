// Taboo screens. TV = whose turn, the giver, the scoreboard, and the
// turn tally — never the word. Phone = the clue-giver sees the card with
// Got it / Pass; their team shouts guesses out loud; the other team sees
// the card and taps a banned word to buzz.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="tb-timer" data-ends="' + v.timerEnds + '"></span>' : '');

  // Logo: one Taboo card dead center (back card fanned symmetrically behind), purple band, coral TABOO
  // strip, red banned lines, and a coral "no talking" badge.
  function art() {
    return '<div class="tb-art"><svg viewBox="0 0 120 120" width="100%" role="img" aria-label="Taboo">' +
      '<defs><linearGradient id="tbG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#695AB2"/><stop offset="1" stop-color="#150D40"/></linearGradient>' +
      '<linearGradient id="tbBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d6ec4"/><stop offset="1" stop-color="#4a3c94"/></linearGradient></defs>' +
      '<rect x="6" y="6" width="108" height="108" rx="26" fill="url(#tbG)"/>' +
      '<rect x="34" y="20" width="52" height="78" rx="7" fill="#c9c0ee" transform="rotate(-9 60 59)"/>' +
      '<rect x="34" y="20" width="52" height="78" rx="7" fill="#c9c0ee" transform="rotate(9 60 59)"/>' +
      '<rect x="34" y="20" width="52" height="78" rx="7" fill="#fff" stroke="#150D40" stroke-width="2.5"/>' +
      '<path d="M34 27a7 7 0 0 1 7-7h38a7 7 0 0 1 7 7v13H34z" fill="url(#tbBand)"/>' +
      '<rect x="44" y="28" width="32" height="5" rx="2.5" fill="#fff"/>' +
      '<rect x="34" y="40" width="52" height="9" fill="#F26873"/>' +
      '<text x="60" y="47.3" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="7" fill="#fff" letter-spacing="2">TABOO</text>' +
      '<g stroke="#F26873" stroke-width="3.2" stroke-linecap="round"><path d="M46 58h28"/><path d="M49 67h22"/><path d="M45 76h30"/><path d="M50 85h20"/></g>' +
      '<circle cx="86" cy="88" r="13" fill="#F26873" stroke="#fff" stroke-width="3"/>' +
      '<path d="M80 82 L92 94" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>' +
      '</svg></div>';
  }

  function teamOf(v, id) {
    return (v.teams || []).find((t) => t.id === id) || null;
  }
  function scoreRows(v) {
    return (v.teams || []).map((t) =>
      '<div class="tb-row' + (v.turnTeam === t.id && v.phase === 'play' ? ' live' : '') + '">' +
      '<span class="tb-dot" style="background:' + esc(t.color) + '"></span>' +
      '<span class="nm">' + esc(t.name) + '</span><b>' + t.score + '</b></div>').join('');
  }
  function memberChips(t) {
    return (t.members || []).map((m) => '<span class="tb-mem">' + PG.avatar(m) + esc(m.name) + '</span>').join('');
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  function buzzNote(v) {
    // Only a fresh buzz shows (and it fades itself). An old one never re-flashes on later updates.
    if (!v.lastBuzz || !v.lastBuzz.at || (v.now || Date.now()) - v.lastBuzz.at > 3000) return '';
    const w = v.lastBuzz.word ? ' — they said “' + esc(v.lastBuzz.word) + '”' : '';
    return '<div class="tb-buzz-note" data-at="' + v.lastBuzz.at + '">🚨 ' + esc(v.lastBuzz.byName) + ' buzzed' + w + ' · −1</div>';
  }
  // End-of-turn recap: the cards guessed, passed and buzzed this turn.
  // Buzzed cards also name the banned word, when one was named.
  function recapLists(r) {
    const cards = r.cards || { got: [], passed: [], buzzed: [] };
    const words = (label, items, cls, fmt) => (items && items.length
      ? '<div class="tb-recap-list ' + cls + '"><div class="tb-recap-k">' + label + ' (' + items.length + ')</div>' +
        items.map((w) => '<span class="tb-recap-word">' + fmt(w) + '</span>').join('') + '</div>' : '');
    return words('✓ Got', cards.got, 'got', (w) => esc(w)) +
      words('Pass', cards.passed, 'passed', (w) => esc(w)) +
      words('🚨 Buzzed', cards.buzzed, 'buzzed', (w) => esc(w.word) + (w.banned ? ' <i>— said “' + esc(w.banned) + '”</i>' : ''));
  }
  function recapHead(r) {
    return '<div class="tb-k">Turn ' + r.turn + ' recap · ' + esc(r.teamName) + '</div>' +
      '<div class="tb-said">' + PG.avatar(r.giver) + '<span><b>' + esc(r.giverName || (r.giver ? r.giver.name : '')) + '</b> gave the clues</span></div>';
  }
  function recapTally(r) {
    return '<div class="tb-turnscore"><span>✓ <b>' + r.got + '</b> got</span><span>Pass <b>' + r.passed + '</b></span><span>🚨 <b>' + r.buzzed + '</b> buzzed</span></div>';
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const winTeams = (v.winners || []).length && v.teams
      ? v.teams.filter((t) => (v.winners || []).some((w) => t.members.some((m) => m.id === w)))
      : [];
    const winName = winTeams.length === 1 ? winTeams[0].name : (winTeams.length > 1 ? 'It is a tie!' : '');
    const me = api.me && v.teams ? v.teams.find((t) => t.members.some((m) => m.id === api.me.id)) : null;
    return '<div class="tb-tv over"><div class="tb-over">' +
      '<div class="tb-k">Game over</div>' +
      '<h1>' + (winName ? esc(winName) + ' wins!' : 'It is a tie!') + '</h1>' +
      (me ? '<div class="tb-over-sub">Your team finished with ' + me.score + ' points</div>' : '') +
      '<div class="tb-scoreboard">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="tb-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  function tv(el, v, api) {
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    if (v.phase === 'recap' && v.recap) {
      const r = v.recap;
      const ctl = api.isController ? '<button class="btn btn-primary btn-sm btn-block" data-act="next">Next team ›</button>' : '';
      api.render(el, '<div class="tb-tv"><main class="tb-main"><div class="tb-head">' + recapHead(r) + '</div><div class="tb-dev">' +
        recapLists(r) + recapTally(r) + timer(v) + '</div></main>' +
        '<aside class="tb-side"><div class="tb-side-h"><span class="tb-k">Turn ' + r.turn + ' / ' + v.totalTurns + '</span></div>' +
        '<div class="tb-rows">' + scoreRows(v) + '</div><div class="tb-ctl">' + ctl + '</div></aside></div>');
      return;
    }
    if (api.prev && api.prev.phase !== v.phase && v.phase === 'play') api.sfx('reveal');
    const team = teamOf(v, v.turnTeam);
    const giver = v.giver || {};
    const head = '<div class="tb-k">Turn ' + v.turn + ' of ' + v.totalTurns + ' · ' + esc(team ? team.name : '') + '</div>' +
      '<div class="tb-said">' + PG.avatar(giver) + '<span><b>' + esc(giver.name || '') + '</b> is giving clues</span></div>';
    const main = '<div class="tb-mark">🤐</div>' +
      '<div class="tb-wait">Their team is shouting guesses out loud.<br>The other team is watching for banned words.</div>' +
      '<div class="tb-turnscore"><span>✓ <b>' + v.turnGot + '</b> got</span><span>Pass <b>' + v.turnPassed + '</b></span><span>🚨 <b>' + v.turnBuzzed + '</b> buzzed</span></div>' +
      buzzNote(v) + timer(v);
    const ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">End turn ›</button>' : '';
    api.render(el, '<div class="tb-tv"><main class="tb-main"><div class="tb-head">' + head + '</div><div class="tb-dev">' + main + '</div></main>' +
      '<aside class="tb-side"><div class="tb-side-h"><span class="tb-k">Turn ' + v.turn + ' / ' + v.totalTurns + '</span></div>' +
      '<div class="tb-rows">' + scoreRows(v) + '</div>' +
      (team ? '<div class="tb-team-mems">' + memberChips(team) + '</div>' : '') +
      '<div class="tb-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function cardHtml(v, buzzable) {
    if (!v.card) return '';
    const banned = buzzable
      ? '<div class="tb-banned">' + v.card.banned.map((b) =>
        '<button class="btn btn-ghost tb-ban" data-act="buzz" data-word="' + esc(b) + '">' + esc(b) + '</button>').join('') + '</div>'
      : '<div class="tb-banned">' + v.card.banned.map((b) => '<span class="tb-ban-static">' + esc(b) + '</span>').join('') + '</div>';
    return '<div class="tb-card"><div class="tb-band"><small>The word</small><b>' + esc(v.card.word) + '</b></div>' +
      '<small class="tb-ban-label">Banned words — never say these</small>' + banned + '</div>';
  }

  function phone(el, v, api) {
    const me = v.me || {};
    const team = teamOf(v, me.team);
    let body = '<div class="tb-strip"><span>Turn <b>' + v.turn + '</b> / ' + v.totalTurns + '</span>' +
      '<span>' + esc(team ? team.name : 'Your team') + ' <b>' + (me.myScore == null ? 0 : me.myScore) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const winTeams = (v.winners || []).length && v.teams
        ? v.teams.filter((t) => (v.winners || []).some((w) => t.members.some((m) => m.id === w)))
        : [];
      const iWon = winTeams.length === 1 && me.team === winTeams[0].id;
      const rank = (v.teams || []).slice().sort((a, b) => b.score - a.score).findIndex((t) => t.id === me.team) + 1;
      body += '<div class="tb-pcard"><div class="big">' + (winTeams.length > 1 ? '🤝 Tie game!' : iWon ? '🏆 Your team won!' : 'Game over') + '</div>' +
        '<p>' + (v.teams || []).map((t) => esc(t.name) + ' ' + t.score).join(' — ') + (rank ? ' · you finished #' + rank : '') + '</p></div>' +
        statsHtml(v) +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'recap' && v.recap) {
      const r = v.recap;
      body = '<div class="tb-strip"><span>Turn <b>' + r.turn + '</b> recap</span>' +
        '<span>' + (v.teams || []).map((t) => esc(t.name) + ' <b>' + t.score + '</b>').join(' · ') + '</span>' + timer(v) + '</div>' +
        '<div class="tb-pcard"><div class="big">Turn ' + r.turn + ' recap</div><p>' + esc(r.teamName) + ' · ' + esc(r.giverName || (r.giver ? r.giver.name : '')) + ' gave the clues</p></div>' +
        recapLists(r) + recapTally(r) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block tb-next" data-act="next">Next team ›</button>' : '<p class="tb-hint">Next team starts in a moment…</p>');
    } else if (me.isGiver) {
      body += '<div class="tb-role"><span>🗣️ You are giving clues</span></div>' +
        cardHtml(v, false) +
        '<div class="tb-actions"><button class="btn btn-primary btn-big tb-got" data-act="got">✓ Got it!</button>' +
        '<button class="btn btn-ghost btn-big" data-act="pass">Pass ›</button></div>' +
        '<p class="tb-hint">Describe the word without saying it or any banned word. Tap <b>Got it!</b> the moment your team shouts the right answer.</p>' +
        '<div class="tb-turnscore"><span>✓ <b>' + v.turnGot + '</b> got</span><span>Pass <b>' + v.turnPassed + '</b></span><span>🚨 <b>' + v.turnBuzzed + '</b> buzzed</span></div>' +
        buzzNote(v) +
        (api.isController ? '<button class="btn btn-ghost btn-block tb-next" data-act="next">End turn ›</button>' : '');
    } else if (me.isBuzzer) {
      body += '<div class="tb-role"><span>🚨 You are the buzzer</span></div>' +
        '<p class="tb-hint">' + esc(v.giver ? v.giver.name : '') + ' is giving clues to ' + esc(teamOf(v, v.turnTeam) ? teamOf(v, v.turnTeam).name : 'the other team') + '. Listen for a banned word — tap it to buzz. A buzz costs them a point and skips the card.</p>' +
        cardHtml(v, true) +
        '<button class="btn btn-red btn-big btn-block tb-buzz" data-act="buzz">🚨 Buzz!</button>' +
        buzzNote(v);
    } else {
      // Guessing teammate: never sees the word.
      body += '<div class="tb-pcard">' + PG.avatar(v.giver || {}) + '<div class="big">' + esc(v.giver ? v.giver.name : '') + ' is giving clues</div>' +
        '<p>Shout your guesses out loud! They tap <b>Got it!</b> when you shout the right word.</p></div>' +
        '<div class="tb-turnscore"><span>✓ <b>' + v.turnGot + '</b> got</span><span>Pass <b>' + v.turnPassed + '</b></span><span>🚨 <b>' + v.turnBuzzed + '</b> buzzed</span></div>' +
        buzzNote(v);
    }
    api.render(el, '<div class="tb-ph">' + body + '</div>');
  }

  PG.register('taboo', { art, tv, phone, mood: 'playful' });
})();
