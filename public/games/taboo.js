// Taboo screens. TV = whose turn, the giver, the scoreboard, the turn
// clock and a deck of card backs (never the live word). Phone = the clue-giver sees the card with
// Got it / Pass; their team shouts guesses out loud; the other team sees
// the card and taps a banned word to buzz.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="tb-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  // A countdown the shell does not tick (the short recap).
  const quietTimer = (v) => (v.timerEnds ? '<span class="tb-timer" data-ends="' + v.timerEnds + '" data-quiet></span>' : '');

  // Logo (Dec 2026 set): No-sign wordmark. The word TABOO with a no sign in place of the last O.
  // Fills the hub tile like the original six: 200x125 viewBox, no frame, lettering as paths.
  function art() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 125" role="img" aria-label="Taboo"><path d="M2.72 55.99H13.90V86.0H24.87V55.99H36.04V46.71H2.72ZM36.56 86.0H48.56L50.48 79.54H63.61L65.48 86.0H77.82L64.51 46.71H49.74ZM53.01 71.10 53.12 70.75C54.54 66.01 55.86 61.42 57.15 56.65C58.42 61.42 59.71 66.01 61.08 70.75L61.19 71.10ZM79.39 86.0H97.90C106.42 86.0 111.46 81.30 111.46 74.87C111.46 69.33 107.61 65.53 102.54 65.35V65.30C107.11 64.43 110.14 61.08 110.14 56.52C110.14 50.79 105.39 46.71 96.43 46.71H79.39ZM90.05 77.77V70.02H95.85C98.51 70.02 100.22 71.55 100.22 73.89C100.22 76.24 98.51 77.77 95.85 77.77ZM90.05 62.26V54.93H95.19C97.61 54.93 99.17 56.38 99.17 58.60C99.17 60.81 97.61 62.26 95.19 62.26ZM131.98 86.63C142.66 86.63 151.07 79.48 151.07 66.38C151.07 53.25 142.66 46.08 131.98 46.08C121.25 46.08 112.89 53.25 112.89 66.38C112.89 79.40 121.25 86.63 131.98 86.63ZM131.98 77.14C126.84 77.14 123.97 73.15 123.97 66.38C123.97 59.58 126.84 55.57 131.98 55.57C137.15 55.57 140.00 59.58 140.00 66.38C140.00 73.15 137.15 77.14 131.98 77.14Z" fill="#150D40" opacity=".45"/><path d="M2.72 51.99H13.90V82.0H24.87V51.99H36.04V42.71H2.72ZM36.56 82.0H48.56L50.48 75.54H63.61L65.48 82.0H77.82L64.51 42.71H49.74ZM53.01 67.10 53.12 66.75C54.54 62.01 55.86 57.42 57.15 52.65C58.42 57.42 59.71 62.01 61.08 66.75L61.19 67.10ZM79.39 82.0H97.90C106.42 82.0 111.46 77.30 111.46 70.87C111.46 65.33 107.61 61.53 102.54 61.35V61.30C107.11 60.43 110.14 57.08 110.14 52.52C110.14 46.79 105.39 42.71 96.43 42.71H79.39ZM90.05 73.77V66.02H95.85C98.51 66.02 100.22 67.55 100.22 69.89C100.22 72.24 98.51 73.77 95.85 73.77ZM90.05 58.26V50.93H95.19C97.61 50.93 99.17 52.38 99.17 54.60C99.17 56.81 97.61 58.26 95.19 58.26ZM131.98 82.63C142.66 82.63 151.07 75.48 151.07 62.38C151.07 49.25 142.66 42.08 131.98 42.08C121.25 42.08 112.89 49.25 112.89 62.38C112.89 75.40 121.25 82.63 131.98 82.63ZM131.98 73.14C126.84 73.14 123.97 69.15 123.97 62.38C123.97 55.58 126.84 51.57 131.98 51.57C137.15 51.57 140.00 55.58 140.00 62.38C140.00 69.15 137.15 73.14 131.98 73.14Z" fill="#FFFFFF"/><circle cx="176.73" cy="66.56" r="17.60" fill="none" stroke="#150D40" stroke-opacity=".45" stroke-width="8"/><circle cx="176.73" cy="62.56" r="17.60" fill="#FFFFFF" stroke="#F26873" stroke-width="8"/><path d="M164.29 50.12 L189.18 75.00" stroke="#F26873" stroke-width="8"/></svg>';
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
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  function buzzNote(v) {
    // Only a fresh buzz shows (and it fades itself). An old one never re-flashes on later updates.
    if (!v.lastBuzz || !v.lastBuzz.at || (v.now || Date.now()) - v.lastBuzz.at > 3000) return '';
    if (v.lastBuzz.undone) return '<div class="tb-buzz-note undone" id="tb-bz-' + v.lastBuzz.at + '">' + PG.icon('back') + ' ' + esc(v.lastBuzz.byName) + ' took the buzz back · +1</div>';
    const w = v.lastBuzz.word ? ': they said “' + esc(v.lastBuzz.word) + '”' : '';
    return '<div class="tb-buzz-note" id="tb-bz-' + v.lastBuzz.at + '">' + PG.icon('bell') + ' ' + esc(v.lastBuzz.byName) + ' buzzed' + w + ' · −1</div>';
  }
  function tally(v) {
    return '<div class="tb-turnscore"><span class="g">✓ <b>' + v.turnGot + '</b> got</span><span class="p">Pass <b>' + v.turnPassed + '</b></span><span class="z">' + PG.icon('bell') + ' <b>' + v.turnBuzzed + '</b> buzzed</span></div>';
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
      words(PG.icon('bell') + ' Buzzed', cards.buzzed, 'buzzed', (w) => esc(w.word) + (w.banned ? ' <i>said “' + esc(w.banned) + '”</i>' : ''));
  }
  function recapHead(r) {
    return '<div class="tb-k">Turn ' + r.turn + ' recap · ' + esc(r.teamName) + '</div>' +
      '<div class="tb-said">' + PG.avatar(r.giver) + '<span><b>' + esc(r.giverName || (r.giver ? r.giver.name : '')) + '</b> gave the clues</span></div>';
  }
  function net(r) { const n = r.got - r.buzzed; return (n > 0 ? '+' : '') + n; }

  // ---------------------------------------------------------------- TV sound
  // TV sounds. Phase changes are handled here (quietPhases), so nothing doubles up.
  // The shell ticks the last 5 seconds of the turn clock on its own.
  function tvSounds(v, api) {
    const p = api.prev;
    if (!p) return;
    if (p.phase !== v.phase) {
      // The clock ran out (not the host ending the turn early): time up.
      const ranOut = p.phase === 'play' && p.timerEnds && api.now() >= p.timerEnds - 1500;
      if (v.phase === 'play') api.sfx('start');
      else if (v.phase === 'ready') api.sfx(p.phase === 'play' ? 'timeup' : 'ding');
      else if (v.phase === 'recap') api.sfx(ranOut ? 'timeup' : 'transition');
      else if (v.phase === 'over' && ranOut) api.sfx('timeup');
      return;
    }
    if (v.phase !== 'play' || p.turn !== v.turn) return;
    // Each card in a streak rings a little higher.
    if (v.turnGot > p.turnGot) api.sfx('correct', { rate: 1 + Math.min(v.turnGot - 1, 8) * 0.02, force: true });
    if (v.turnBuzzed > p.turnBuzzed) api.sfx('bad', { force: true });
    if (v.turnBuzzed < p.turnBuzzed) api.sfx('ding'); // a buzz was taken back
    if (v.turnPassed > p.turnPassed) api.sfx('skip', { vol: 0.8 });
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
    const m = v.lastCard;
    if (!m || !m.at || (v.now || Date.now()) - m.at > 2600) return '';
    const stamp = m.kind === 'got' ? 'GOT IT' : m.kind === 'buzz' ? 'BUZZED' : 'PASS';
    return '<div class="tb-gone ' + m.kind + '" id="tb-gone-' + m.n + '"><div class="tb-gone-band">' + esc(m.word) + '</div>' +
      '<div class="tb-gone-stamp">' + stamp + '</div>' +
      (m.kind === 'buzz' && m.banned ? '<div class="tb-gone-said">said “' + esc(m.banned) + '”</div>' : '') + '</div>';
  }
  // A buzz on the TV: the whole screen flashes red with a big BUZZ!, once per buzzed card.
  function buzzFlash(v) {
    const m = v.lastCard;
    if (!m || m.kind !== 'buzz' || !m.at || (v.now || Date.now()) - m.at > 1500) return '';
    return '<div class="tb-flash" id="tb-flash-' + m.n + '"><div class="tb-flash-in"><b>BUZZ!</b>' +
      (m.banned ? '<span>They said “' + esc(m.banned) + '”</span>' : '<span>Banned word!</span>') + '</div></div>';
  }
  // The last 10 seconds of a turn: a huge number over the TV and a loud beep each second.
  // The number is drawn here and kept up to date by finalTick between updates, in the same markup,
  // so a redraw never restarts its pulse.
  let clockOff = 0, finalSec = null;
  const finalNum = (ends, now) => { const s = Math.ceil((ends - now) / 1000); return s >= 1 && s <= 10 ? s : 0; };
  function finalHtml(v, api) {
    if (v.phase !== 'play' || !v.timerEnds) return '';
    const s = finalNum(v.timerEnds, api.now());
    return '<div class="tb-final' + (s ? ' on' + (s <= 3 ? ' last' : '') : '') + '" data-end="' + v.timerEnds + '">' + (s ? '<b id="tb-final-' + s + '">' + s + '</b>' : '') + '</div>';
  }
  function finalTick() {
    const el = document.querySelector('.view.active .tb-final') || document.querySelector('.tb-final');
    if (!el) { finalSec = null; return; }
    const s = finalNum(Number(el.dataset.end), Date.now() + clockOff);
    const b = el.firstElementChild;
    if (!s) { if (b) { el.className = 'tb-final'; el.innerHTML = ''; } finalSec = null; return; }
    if (!b || b.id !== 'tb-final-' + s) { el.className = 'tb-final on' + (s <= 3 ? ' last' : ''); el.innerHTML = '<b id="tb-final-' + s + '">' + s + '</b>'; }
    if (s !== finalSec) {
      finalSec = s;
      if (window.SFX && window.SFX.play) window.SFX.play('count', { rate: s <= 3 ? 1.45 : 1 + (10 - s) * 0.035, vol: s <= 3 ? 1 : 0.85, force: true });
    }
  }
  if (typeof setInterval === 'function' && typeof document !== 'undefined' && document.querySelector) setInterval(finalTick, 200);

  // The ready step on the TV: who gives clues next, and that the clock waits for them.
  function readyTv(v, api, side) {
    const team = teamOf(v, v.turnTeam);
    const giver = v.giver || {};
    const ctl = api.isController ? '<button class="btn btn-primary btn-sm btn-block" data-act="start">Start now ›</button>' : '';
    return '<div class="tb-tv ready"><main class="tb-main"><div class="tb-ready" id="tb-ready-' + v.turn + '">' +
      '<div class="tb-k">Turn ' + v.turn + ' of ' + v.totalTurns + ' · ' + esc(team ? team.name : '') + '</div>' +
      PG.avatar(giver) + '<h1>' + esc(giver.name || 'Clue-giver') + ', grab your phone</h1>' +
      '<p>Tap <b>Start my turn</b> on your phone. The clock starts then.</p>' +
      (v.timerEnds ? '<div class="tb-ready-t">Starts on its own in ' + quietTimer(v) + '</div>' : '') +
      '</div></main>' + side(team, ctl) + '</div>';
  }
  // Undo for a mistaken buzz (the clue-giver and the host), while the window is open.
  function undoBtn(v, api, cls) {
    if (!v.undoUntil || api.now() > v.undoUntil) return '';
    return '<button class="btn ' + (cls || 'btn-ghost') + ' tb-undo" data-act="undoBuzz">' + PG.icon('back') + ' Undo buzz <span class="tb-timer" data-ends="' + v.undoUntil + '" data-quiet></span></button>';
  }

  function tv(el, v, api) {
    tvSounds(v, api);
    clockOff = api.now() - Date.now();
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    const side = (team, ctl) => '<aside class="tb-side"><div class="tb-side-h"><span class="tb-k">Turn ' + Math.min(v.turn, v.totalTurns) + ' / ' + v.totalTurns + '</span></div>' +
      (v.timerEnds && v.phase === 'play' ? '<div class="tb-clock">' + timer(v) + '</div>' : '') +
      '<div class="tb-rows">' + scoreRows(v) + '</div>' +
      (team ? '<div class="tb-team-mems">' + memberChips(team) + '</div>' : '') +
      '<div class="tb-ctl">' + ctl + '</div></aside>';
    if (v.phase === 'ready') { api.render(el, readyTv(v, api, side)); return; }
    if (v.phase === 'recap' && v.recap) {
      const r = v.recap, up = v.upNext;
      const ctl = api.isController ? '<button class="btn btn-primary btn-sm btn-block" data-act="next">Next team ›</button>' : '';
      api.render(el, '<div class="tb-tv recap"><main class="tb-main"><div class="tb-head">' + recapHead(r) + '</div>' +
        '<div class="tb-net"><b>' + net(r) + '</b><span>for ' + esc(r.teamName) + '</span></div>' +
        '<div class="tb-dev tb-recap">' + recapLists(r) + '</div>' +
        (up ? '<div class="tb-upnext">' + PG.avatar(up.giver) + '<div><small>Up next · ' + esc(up.teamName) + '</small><b>' + esc(up.giver.name) + ' gives the clues</b></div>' +
          (v.timerEnds ? '<span class="tb-up-t">starts in ' + quietTimer(v) + '</span>' : '') + '</div>'
          : v.timerEnds ? '<div class="tb-next-in">Next team in ' + quietTimer(v) + '</div>' : '') +
        '</main>' + side(null, ctl) + '</div>');
      return;
    }
    const team = teamOf(v, v.turnTeam);
    const other = (v.teams || []).find((t) => t.id !== v.turnTeam);
    const giver = v.giver || {};
    const fresh = v.timerEnds && v.turnTime && v.timerEnds - api.now() > v.turnTime * 1000 - 2400 && v.turnCardNo === 1;
    const head = '<div class="tb-k">Turn ' + v.turn + ' of ' + v.totalTurns + ' · ' + esc(team ? team.name : '') + '</div>' +
      '<div class="tb-said">' + PG.avatar(giver) + '<span><b>' + esc(giver.name || '') + '</b> is giving clues</span></div>';
    const stage = '<div class="tb-stage"><div class="tb-pile">' + backCard(' deco d2') + backCard(' deco d1') +
      backCard(' top', 'tb-back-' + v.turn + '-' + v.cardNo) +
      '<span class="tb-cardno">Card ' + v.turnCardNo + '</span>' + goneCard(v) + '</div></div>';
    const main = stage + timeBar(v, api, 'tv') + tally(v) + buzzNote(v) +
      '<div class="tb-wait">' + esc(team ? team.name : 'Their team') + ' shouts guesses. ' + esc(other ? other.name : 'The other team') + ' listens for banned words.</div>';
    const ctl = api.isController ? undoBtn(v, api, 'btn-primary btn-sm btn-block') + '<button class="btn btn-ghost btn-sm btn-block" data-act="next" data-confirm="End this turn now?">End turn ›</button>' : '';
    const go = fresh ? '<div class="tb-go" id="tb-go-' + v.turn + '"><div class="tb-go-in">' + PG.avatar(giver) + '<b>GO!</b><span>' + esc(giver.name || '') + ' starts</span></div></div>' : '';
    api.render(el, '<div class="tb-tv play"><main class="tb-main"><div class="tb-head">' + head + '</div><div class="tb-dev">' + main + '</div></main>' +
      side(team, ctl) + finalHtml(v, api) + go + buzzFlash(v) + '</div>');
  }

  // ---------------------------------------------------------------- phone
  // The card is keyed by its number, so each new card deals in, and every
  // button carries it, so a double tap never scores or skips an unseen card.
  function cardHtml(v, buzzable) {
    if (!v.card) return '';
    const n = v.cardNo || 0;
    const banned = buzzable
      ? '<div class="tb-banned">' + v.card.banned.map((b) =>
        '<button class="btn btn-ghost tb-ban" data-act="buzz" data-card="' + n + '" data-word="' + esc(b) + '">' + esc(b) + '</button>').join('') + '</div>'
      : '<div class="tb-banned">' + v.card.banned.map((b) => '<span class="tb-ban-static">' + esc(b) + '</span>').join('') + '</div>';
    return '<div class="tb-card' + (buzzable ? ' buzzable' : '') + '" id="tb-card-' + n + '"><div class="tb-band"><small>The word</small><b>' + esc(v.card.word) + '</b></div>' +
      '<small class="tb-ban-label">' + (buzzable ? 'Tap the word they said' : 'Never say these') + '</small>' + banned + '</div>';
  }

  // Phones stay silent, but a buzz is felt: the clue-giver and the buzzers get a short double buzz.
  function phoneHaptics(v, api) {
    const p = api.prev;
    if (!api.fresh && api.fresh !== undefined) return;
    if (!p || typeof navigator === 'undefined' || !navigator.vibrate || v.phase !== 'play' || p.phase !== 'play' || p.turn !== v.turn) return;
    const me = v.me || {};
    try {
      if (v.turnBuzzed > p.turnBuzzed && (me.isGiver || me.isBuzzer)) navigator.vibrate([90, 50, 90]);
    } catch (e) { /* no haptics */ }
  }

  function phone(el, v, api) {
    phoneHaptics(v, api);
    const me = v.me || {};
    // Phones only (no TV): the host can still end a turn whose clue-giver went quiet.
    const hostEnd = api.isController && api.mode === 'phones'
      ? '<button class="btn btn-ghost btn-sm btn-block tb-host-end" data-act="next" data-confirm="End this turn now?">End turn</button>' : '';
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
      body += '<div class="tb-pcard' + (iWon ? ' won' : '') + '"><div class="big">' + (winTeams.length > 1 ? 'Tie game!' : iWon ? 'Your team won!' : winTeams.length ? esc(winTeams[0].name) + ' wins' : 'Game over') + '</div>' +
        '<p>' + (v.teams || []).map((t) => esc(t.name) + ' <b>' + t.score + '</b>').join(' · ') + '</p></div>' +
        // Host buttons right under the result, so they never fall below the fold.
        (api.isHost ? '<div class="row" style="margin:12px 0"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        statsHtml(v);
    } else if (v.phase === 'recap' && v.recap) {
      const r = v.recap, up = v.upNext;
      const meNext = up && up.giver && up.giver.id === myId;
      body = '<div class="tb-strip"><span>Turn <b>' + r.turn + '</b> recap</span>' +
        '<span>' + (v.teams || []).map((t) => esc(t.name) + ' <b>' + t.score + '</b>').join(' · ') + '</span>' + timer(v) + '</div>' +
        (meNext ? '<div class="tb-pcard you-next"><div class="big">You give clues next!</div><p>Get ready. Your card shows here when the clock starts.</p></div>'
          : up ? '<div class="tb-pcard slim">' + PG.avatar(up.giver) + '<p>Up next: <b>' + esc(up.giver.name) + '</b> for ' + esc(up.teamName) + '</p></div>' : '') +
        '<div class="tb-recap-box"><div class="tb-recap-title">' + esc(r.teamName) + ' <b>' + net(r) + '</b> this turn</div>' + recapLists(r) + '</div>' +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block tb-next" data-act="next">Next team ›</button>' : '');
    } else if (v.phase === 'ready') {
      // Ready step: the clue-giver starts the clock when they have their phone in hand.
      const g = v.giver || {};
      const myTurnTeam = me.team && me.team === v.turnTeam;
      body = '<div class="tb-strip"><span>Turn <b>' + Math.min(v.turn, v.totalTurns) + '</b>/' + v.totalTurns + '</span>' +
        '<span class="tb-myteam"><i style="background:' + esc(team ? team.color : '#888') + '"></i>' + esc(team ? team.name : 'Your team') + ' <b>' + (me.myScore == null ? 0 : me.myScore) + '</b></span></div>';
      if (me.isGiver) {
        cls = ' giver ready';
        body += '<div class="tb-pcard you-next"><div class="big">Your turn to give clues!</div><p>Keep your screen to yourself. The clock starts when you tap.</p></div>' +
          '<button class="btn btn-primary btn-big btn-block tb-start" data-act="start">Start my turn</button>' +
          (v.timerEnds ? '<p class="tb-hint">Starts on its own in ' + quietTimer(v) + '</p>' : '');
      } else {
        cls = ' ready';
        body += '<div class="tb-pcard shout">' + PG.avatar(g) + '<div class="big">' + (myTurnTeam ? 'Get ready to guess!' : 'Get ready to listen!') + '</div>' +
          '<p><b>' + esc(g.name || '') + '</b> ' + (myTurnTeam ? 'gives the clues. Shout your guesses out loud.' : 'gives the clues. Buzz if they say a banned word.') + '</p>' +
          (v.timerEnds ? '<p class="tb-hint">Starts in ' + quietTimer(v) + '</p>' : '') + '</div>' +
          (api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="start">Start ' + esc(g.name || 'their') + '\'s turn now</button>' : '');
      }
    } else if (me.isGiver) {
      cls = ' giver';
      const n = v.cardNo || 0;
      // The hint shows until the first card is settled, then the tally takes its place.
      const first = !v.turnGot && !v.turnPassed && !v.turnBuzzed;
      body += timeBar(v, api, 'ph') + cardHtml(v, false) +
        '<div class="tb-actions"><button class="btn btn-primary tb-got" data-act="got" data-card="' + n + '">✓ Got it!</button>' +
        '<button class="btn btn-ghost tb-pass" data-act="pass" data-card="' + n + '">Pass ›</button></div>' +
        undoBtn(v, api) +
        (first ? '<p class="tb-hint">Describe it. Tap <b>Got it!</b> when your team shouts the word.</p>' : tally(v)) + buzzNote(v) +
        (api.isController ? '<button class="link-btn tb-endturn" data-act="next" data-confirm="End this turn now?">End turn</button>' : '');
    } else if (me.isBuzzer) {
      cls = ' buzzer';
      body += timeBar(v, api, 'ph') +
        '<div class="tb-role"><span>' + PG.icon('bell') + ' Buzz if <b>' + esc(v.giver ? v.giver.name : 'they') + '</b> says a banned word</span></div>' +
        cardHtml(v, true) +
        '<button class="btn btn-red tb-buzz" data-act="buzz" data-card="' + (v.cardNo || 0) + '">BUZZ!</button>' +
        buzzNote(v) + (api.isController ? undoBtn(v, api) : '') + hostEnd;
    } else if (v.phase === 'play') {
      // Guessing teammate: never sees the word.
      cls = ' guesser';
      body += '<div class="tb-pcard shout">' + PG.avatar(v.giver || {}) + '<div class="big">Shout your guesses!</div>' +
        '<p><b>' + esc(v.giver ? v.giver.name : '') + '</b> is giving clues. They tap Got it when you shout the word.</p></div>' +
        '<div class="tb-bigcount" id="tb-cnt-' + v.turnGot + '"><b>' + v.turnGot + '</b><span>got this turn</span></div>' +
        tally(v) + buzzNote(v) + (api.isController ? undoBtn(v, api) : '') + hostEnd;
    }
    api.render(el, '<div class="tb-ph' + cls + '">' + body + '</div>');
  }

  // Look (host setting): classic (default), arcade, zine. The shell puts it on body[data-gtheme].
  const LOOKS = ['classic', 'arcade', 'zine'];
  const themeOf = (settings) => (settings && LOOKS.indexOf(settings.look) >= 0 ? settings.look : 'classic');
  // quietTicks: the TV's own last-10-seconds countdown (finalTick) replaces the shell's 5-second tick.
  PG.register('taboo', { art, tv, phone, mood: 'frantic', quietPhases: true, quietTicks: true, themeOf });
})();
