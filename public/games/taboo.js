// Taboo screens. TV = whose turn, the giver, the scoreboard, the turn
// clock and a deck of card backs (never the live word). Phone = the clue-giver sees the card with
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
    const w = v.lastBuzz.word ? ': they said “' + esc(v.lastBuzz.word) + '”' : '';
    return '<div class="tb-buzz-note" id="tb-bz-' + v.lastBuzz.at + '">🚨 ' + esc(v.lastBuzz.byName) + ' buzzed' + w + ' · −1</div>';
  }
  function tally(v) {
    return '<div class="tb-turnscore"><span class="g">✓ <b>' + v.turnGot + '</b> got</span><span class="p">Pass <b>' + v.turnPassed + '</b></span><span class="z">🚨 <b>' + v.turnBuzzed + '</b> buzzed</span></div>';
  }
  // The turn clock as a bar that drains. One CSS animation per turn, its
  // start fixed the first time this turn is drawn, so later redraws never
  // restart or jump it.
  const barCache = {};
  function timeBar(v, api, where) {
    if (v.phase !== 'play' || !v.timerEnds || !v.turnTime) return '';
    const key = v.turn + '|' + v.timerEnds;
    if (!barCache[where] || barCache[where].key !== key) {
      const left = Math.max(0, v.timerEnds - api.now());
      barCache[where] = { key, delay: -((v.turnTime * 1000 - left) / 1000).toFixed(2) };
    }
    return '<div class="tb-bar" id="tb-bar-' + where + '-' + v.turn + '"><i style="--dur:' + v.turnTime + 's;--del:' + barCache[where].delay + 's"></i></div>';
  }
  // End-of-turn recap: the cards guessed, passed and buzzed this turn.
  // Buzzed cards also name the banned word, when one was named.
  function recapLists(r) {
    const cards = r.cards || { got: [], passed: [], buzzed: [] };
    const words = (label, items, cls, fmt) => (items && items.length
      ? '<div class="tb-recap-list ' + cls + '"><div class="tb-recap-k">' + label + ' (' + items.length + ')</div>' +
        items.map((w, i) => '<span class="tb-recap-word" style="--i:' + i + '">' + fmt(w) + '</span>').join('') + '</div>' : '');
    const any = cards.got.length + cards.passed.length + cards.buzzed.length;
    return (any ? '' : '<div class="tb-recap-none">No cards this turn.</div>') +
      words('✓ Got', cards.got, 'got', (w) => esc(w)) +
      words('Passed', cards.passed, 'passed', (w) => esc(w)) +
      words('🚨 Buzzed', cards.buzzed, 'buzzed', (w) => esc(w.word) + (w.banned ? ' <i>said “' + esc(w.banned) + '”</i>' : ''));
  }
  function recapHead(r) {
    return '<div class="tb-k">Turn ' + r.turn + ' recap · ' + esc(r.teamName) + '</div>' +
      '<div class="tb-said">' + PG.avatar(r.giver) + '<span><b>' + esc(r.giverName || (r.giver ? r.giver.name : '')) + '</b> gave the clues</span></div>';
  }
  function recapTally(r) {
    return '<div class="tb-turnscore"><span class="g">✓ <b>' + r.got + '</b> got</span><span class="p">Pass <b>' + r.passed + '</b></span><span class="z">🚨 <b>' + r.buzzed + '</b> buzzed</span></div>';
  }
  function net(r) { const n = r.got - r.buzzed; return (n > 0 ? '+' : '') + n; }

  // ---------------------------------------------------------------- TV sound
  // Compare the last view with this one: got = score, pass = card, buzz =
  // buzzer, the clock running out = time up. Plus a tick for each of the
  // last 5 seconds of a turn.
  let sfxSeen = null, tickKey = null;
  function sounds(v, api) {
    if (v === sfxSeen) return;
    sfxSeen = v;
    const p = api.prev;
    if (v.phase === 'play' && v.timerEnds && tickKey !== v.timerEnds) {
      tickKey = v.timerEnds;
      const key = v.timerEnds;
      for (let s = 5; s >= 1; s--) {
        const ms = v.timerEnds - s * 1000 - api.now();
        if (ms > 0) setTimeout(() => { if (tickKey === key && sfxSeen && sfxSeen.phase === 'play') api.sfx('tick'); }, ms);
      }
    }
    if (!p) return;
    if (p.phase === 'play' && v.phase !== 'play') {
      // The clock ran out (not the host ending the turn early): time up. Game over has its own sound.
      if (v.phase === 'recap') api.sfx(p.timerEnds && p.timerEnds - api.now() < 1500 ? 'timeup' : 'card');
      return;
    }
    if (p.phase !== 'play' && v.phase === 'play') { api.sfx('start'); return; }
    if (v.phase === 'play' && p.phase === 'play' && v.lastMove && (!p.lastMove || p.lastMove.n !== v.lastMove.n)) {
      api.sfx(v.lastMove.kind === 'got' ? 'score' : v.lastMove.kind === 'buzz' ? 'bad' : 'card');
    }
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const winTeams = (v.winners || []).length && v.teams
      ? v.teams.filter((t) => (v.winners || []).some((w) => t.members.some((m) => m.id === w)))
      : [];
    const winName = winTeams.length === 1 ? winTeams[0].name : '';
    const top = winTeams.length === 1 ? winTeams[0] : null;
    return '<div class="tb-tv over"><div class="tb-over">' +
      '<div class="tb-k">Game over</div>' +
      '<h1' + (top ? ' style="--tc:' + esc(top.color) + '"' : '') + '>' + (winName ? esc(winName) + ' wins!' : 'It is a tie!') + '</h1>' +
      '<div class="tb-scoreboard">' + scoreRows(v) + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="tb-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  // The card back (TV never sees the word), with the TABOO strip.
  function backCard(extra, id) {
    return '<div class="tb-back' + (extra || '') + '"' + (id ? ' id="' + id + '"' : '') + '><div class="tb-back-in"><span class="tb-back-band"></span><span class="tb-back-logo">TABOO</span><span class="tb-back-lines"><i></i><i></i><i></i></span></div></div>';
  }
  // The card that just left play: face up with its word and a stamp, then it flies off.
  function goneCard(v) {
    const m = v.lastMove;
    if (!m || !m.at || (v.now || Date.now()) - m.at > 2600) return '';
    const stamp = m.kind === 'got' ? 'GOT IT' : m.kind === 'buzz' ? 'BUZZED' : 'PASS';
    return '<div class="tb-gone ' + m.kind + '" id="tb-gone-' + m.n + '"><div class="tb-gone-band">' + esc(m.word) + '</div>' +
      '<div class="tb-gone-stamp">' + stamp + '</div>' +
      (m.kind === 'buzz' && m.banned ? '<div class="tb-gone-said">said “' + esc(m.banned) + '”</div>' : '') + '</div>';
  }
  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    const side = (team, ctl) => '<aside class="tb-side"><div class="tb-side-h"><span class="tb-k">Turn ' + Math.min(v.turn, v.totalTurns) + ' / ' + v.totalTurns + '</span></div>' +
      (v.timerEnds && v.phase === 'play' ? '<div class="tb-clock">' + timer(v) + '</div>' : '') +
      '<div class="tb-rows">' + scoreRows(v) + '</div>' +
      (team ? '<div class="tb-team-mems">' + memberChips(team) + '</div>' : '') +
      '<div class="tb-ctl">' + ctl + '</div></aside>';
    if (v.phase === 'recap' && v.recap) {
      const r = v.recap, up = v.upNext;
      const ctl = api.isController ? '<button class="btn btn-primary btn-sm btn-block" data-act="next">Next team ›</button>' : '';
      api.render(el, '<div class="tb-tv recap"><main class="tb-main"><div class="tb-head">' + recapHead(r) + '</div>' +
        '<div class="tb-net"><b>' + net(r) + '</b><span>for ' + esc(r.teamName) + '</span></div>' +
        '<div class="tb-dev tb-recap">' + recapLists(r) + '</div>' +
        (up ? '<div class="tb-upnext">' + PG.avatar(up.giver) + '<div><small>Up next · ' + esc(up.teamName) + '</small><b>' + esc(up.giver.name) + ' gives the clues</b></div>' +
          (v.timerEnds ? '<span class="tb-up-t">starts in ' + timer(v) + '</span>' : '') + '</div>' : '') +
        '</main>' + side(null, ctl) + '</div>');
      return;
    }
    const team = teamOf(v, v.turnTeam);
    const other = (v.teams || []).find((t) => t.id !== v.turnTeam);
    const giver = v.giver || {};
    const fresh = v.timerEnds && v.turnTime && v.timerEnds - api.now() > v.turnTime * 1000 - 2400 && v.cardNo === 1;
    const head = '<div class="tb-k">Turn ' + v.turn + ' of ' + v.totalTurns + ' · ' + esc(team ? team.name : '') + '</div>' +
      '<div class="tb-said">' + PG.avatar(giver) + '<span><b>' + esc(giver.name || '') + '</b> is giving clues</span></div>';
    const stage = '<div class="tb-stage"><div class="tb-pile">' + backCard(' deco d2') + backCard(' deco d1') +
      backCard(' top', 'tb-back-' + v.turn + '-' + v.cardNo) +
      '<span class="tb-cardno">Card ' + v.cardNo + '</span>' + goneCard(v) + '</div></div>';
    const main = stage + timeBar(v, api, 'tv') + tally(v) + buzzNote(v) +
      '<div class="tb-wait">' + esc(team ? team.name : 'Their team') + ' shouts guesses. ' + esc(other ? other.name : 'The other team') + ' listens for banned words.</div>';
    const ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">End turn ›</button>' : '';
    const go = fresh ? '<div class="tb-go" id="tb-go-' + v.turn + '"><div class="tb-go-in">' + PG.avatar(giver) + '<b>GO!</b><span>' + esc(giver.name || '') + ' starts</span></div></div>' : '';
    api.render(el, '<div class="tb-tv play"><main class="tb-main"><div class="tb-head">' + head + '</div><div class="tb-dev">' + main + '</div></main>' +
      side(team, ctl) + go + '</div>');
  }

  // ---------------------------------------------------------------- phone
  function cardHtml(v, buzzable) {
    if (!v.card) return '';
    const banned = buzzable
      ? '<div class="tb-banned">' + v.card.banned.map((b) =>
        '<button class="btn btn-ghost tb-ban" data-act="buzz" data-card="' + esc(v.card.id) + '" data-word="' + esc(b) + '">' + esc(b) + '</button>').join('') + '</div>'
      : '<div class="tb-banned">' + v.card.banned.map((b) => '<span class="tb-ban-static">' + esc(b) + '</span>').join('') + '</div>';
    // A new id per card: the phone deals each new card in fresh (slide in).
    return '<div class="tb-card' + (buzzable ? ' buzzable' : '') + '" id="tb-card-' + esc(v.card.id) + '"><div class="tb-band"><small>The word</small><b>' + esc(v.card.word) + '</b></div>' +
      '<small class="tb-ban-label">' + (buzzable ? 'Tap the word they said' : 'Never say these') + '</small>' + banned + '</div>';
  }

  function phone(el, v, api) {
    const me = v.me || {};
    const team = teamOf(v, me.team);
    const myId = api.me ? api.me.id : null;
    let body = '<div class="tb-strip"><span>Turn <b>' + Math.min(v.turn, v.totalTurns) + '</b>/' + v.totalTurns + '</span>' +
      '<span class="tb-myteam"><i style="background:' + esc(team ? team.color : '#888') + '"></i>' + esc(team ? team.name : 'Your team') + ' <b>' + (me.myScore == null ? 0 : me.myScore) + '</b></span>' + timer(v) + '</div>';
    let cls = '';
    if (v.phase === 'over') {
      const winTeams = (v.winners || []).length && v.teams
        ? v.teams.filter((t) => (v.winners || []).some((w) => t.members.some((m) => m.id === w)))
        : [];
      const iWon = winTeams.length === 1 && me.team === winTeams[0].id;
      body += '<div class="tb-pcard' + (iWon ? ' won' : '') + '"><div class="big">' + (winTeams.length > 1 ? '🤝 Tie game!' : iWon ? '🏆 Your team won!' : winTeams.length ? esc(winTeams[0].name) + ' wins' : 'Game over') + '</div>' +
        '<p>' + (v.teams || []).map((t) => esc(t.name) + ' <b>' + t.score + '</b>').join(' · ') + '</p></div>' +
        statsHtml(v) +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'recap' && v.recap) {
      const r = v.recap, up = v.upNext;
      const meNext = up && up.giver && up.giver.id === myId;
      body = '<div class="tb-strip"><span>Turn <b>' + r.turn + '</b> recap</span>' +
        '<span>' + (v.teams || []).map((t) => esc(t.name) + ' <b>' + t.score + '</b>').join(' · ') + '</span>' + timer(v) + '</div>' +
        (meNext ? '<div class="tb-pcard you-next"><div class="big">You give clues next!</div><p>Get ready. Your card shows here when the clock starts.</p></div>'
          : up ? '<div class="tb-pcard slim">' + PG.avatar(up.giver) + '<p>Up next: <b>' + esc(up.giver.name) + '</b> for ' + esc(up.teamName) + '</p></div>' : '') +
        '<div class="tb-recap-box"><div class="tb-recap-title">' + esc(r.teamName) + ' <b>' + net(r) + '</b> this turn</div>' + recapLists(r) + '</div>' +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block tb-next" data-act="next">Next team ›</button>' : '');
    } else if (me.isGiver) {
      cls = ' giver';
      body += timeBar(v, api, 'ph') + cardHtml(v, false) +
        '<div class="tb-actions"><button class="btn btn-primary btn-big tb-got" data-act="got" data-card="' + esc(v.card ? v.card.id : '') + '">✓ Got it!</button>' +
        '<button class="btn btn-ghost btn-big tb-pass" data-act="pass" data-card="' + esc(v.card ? v.card.id : '') + '">Pass ›</button></div>' +
        tally(v) + buzzNote(v) +
        '<p class="tb-hint">Describe it. Tap <b>Got it!</b> when your team shouts the word.</p>' +
        (api.isController ? '<button class="link-btn tb-endturn" data-act="next" data-confirm="End this turn now?">End turn</button>' : '');
    } else if (me.isBuzzer) {
      cls = ' buzzer';
      body += timeBar(v, api, 'ph') +
        '<div class="tb-role"><span>🚨 Buzz if <b>' + esc(v.giver ? v.giver.name : 'they') + '</b> says a banned word</span></div>' +
        cardHtml(v, true) +
        '<button class="btn btn-red btn-big btn-block tb-buzz" data-act="buzz" data-card="' + esc(v.card ? v.card.id : '') + '">BUZZ!</button>' +
        buzzNote(v);
    } else if (v.phase === 'play') {
      // Guessing teammate: never sees the word.
      cls = ' guesser';
      body += '<div class="tb-pcard shout">' + PG.avatar(v.giver || {}) + '<div class="big">Shout your guesses!</div>' +
        '<p><b>' + esc(v.giver ? v.giver.name : '') + '</b> is giving clues. They tap Got it when you shout the word.</p></div>' +
        '<div class="tb-bigcount" id="tb-cnt-' + v.turnGot + '"><b>' + v.turnGot + '</b><span>got this turn</span></div>' +
        tally(v) + buzzNote(v);
    }
    api.render(el, '<div class="tb-ph' + cls + '">' + body + '</div>');
  }

  PG.register('taboo', { art, tv, phone, mood: 'playful', quietPhases: true });
})();
