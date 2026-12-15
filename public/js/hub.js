// Home page, game picker and lobby building blocks. Pure functions: data in, HTML out.
// app.js wires them to the live room; the preview page draws them with made-up rooms.
// Needs pg.js (PG.esc, PG.avatar) loaded first.
window.HUB = (function () {
  const esc = (s) => PG.esc(s);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  // ---------------------------------------------------------------- fit: does this game work for n players?
  // n = 0 means "any" (no count picked yet).
  function fit(g, n) {
    if (!n) return 'any';
    if (n < g.min) return 'low';
    if (n > g.max) return 'high';
    return 'ok';
  }
  const range = (g) => g.min + (g.max > g.min ? '-' + g.max : '');
  function fitText(g, n) {
    const f = fit(g, n);
    if (f === 'low') return 'Needs ' + plural(g.min - n, 'more player');
    if (f === 'high') return 'Up to ' + g.max + ' play';
    if (f === 'ok') return 'Good for ' + n;
    return '';
  }

  // ---------------------------------------------------------------- tiles
  function favStar(g, on) {
    return '<span class="fav-star' + (on ? ' on' : '') + '" data-game="' + g.id + '" role="button" tabindex="0" aria-pressed="' + !!on + '" aria-label="' + (on ? 'Unfavorite ' : 'Favorite ') + esc(g.name) + '" title="' + (on ? 'Remove from favorites' : 'Add to favorites') + '">' + PG.icon(on ? 'star' : 'staro') + '</span>';
  }
  // o: { art, fav, n }
  function tile(g, o) {
    const f = fit(g, o.n);
    const off = f === 'low' || f === 'high';
    return '<button class="tile' + (off ? ' nofit' : '') + '" data-game="' + g.id + '" style="--g:' + g.color + '">' +
      '<div class="art">' + o.art + favStar(g, o.fav) + (g.isNew ? '<span class="new-rib">NEW</span>' : '') + '<span class="play-pill">PLAY</span></div>' +
      '<div class="info"><div class="name">' + esc(g.name) + '</div><div class="tag">' + esc(g.tagline) + '</div>' +
      '<div class="desc">' + esc(g.desc || '') + '</div>' +
      '<div class="meta"><span class="chip pc-chip fit-' + f + '">' + PG.icon('players') + ' <b>' + range(g) + '</b> players</span>' +
      (off ? '<span class="chip fit-note">' + esc(fitText(g, o.n)) + '</span>' : '') + '</div></div>' +
    '</button>';
  }

  // Groups for the home page and the picker: favorites first (when any), then each section that has games.
  // o: { games, sections, favs, only }
  function groups(o) {
    const favs = o.favs || [];
    const sortFav = (list) => list.slice().sort((a, b) => (favs.includes(a.id) ? 0 : 1) - (favs.includes(b.id) ? 0 : 1));
    const out = [];
    const only = o.only || 'all';
    if (only === 'all' || only === 'fav') {
      const fg = o.games.filter((g) => favs.includes(g.id));
      if (fg.length) out.push({ id: 'fav', name: 'Your favorites', emoji: '⭐', icon: 'star', blurb: 'Starred on this device.', games: fg });
    }
    o.sections.forEach((s) => {
      if (only !== 'all' && only !== s.id) return;
      const gs = o.games.filter((g) => g.section === s.id);
      if (gs.length) out.push(Object.assign({}, s, { games: sortFav(gs) }));
    });
    return out;
  }
  // When a player count is picked, games that fit move ahead of the ones that don't (order is kept otherwise).
  const fitFirst = (list, n) => !n ? list : list.slice().sort((a, b) => (fit(a, n) === 'ok' ? 0 : 1) - (fit(b, n) === 'ok' ? 0 : 1));
  // Section head count: "4 games", or "3 of 4 fit" once a count is picked.
  function secCount(gs, n) {
    if (!n) return plural(gs.length, 'game');
    const k = gs.filter((g) => fit(g, n) === 'ok').length;
    return k === gs.length ? (k === 1 ? 'Fits ' + n : 'All ' + k + ' fit') : k + ' of ' + gs.length + ' fit';
  }
  // Sections that have at least one game (for the filter chips).
  const liveSections = (games, sections) => sections.filter((s) => games.some((g) => g.section === s.id));

  // The whole game list on the home page. o: { games, sections, favs, only, n, artOf }
  function hubSections(o) {
    const gs = groups(o);
    if (!gs.length) return '<p class="hub-empty">No games here yet.</p>';
    return gs.map((s) =>
      '<section class="hub-sec" data-sec="' + s.id + '">' +
        '<div class="sec-head"><span class="sec-emo" aria-hidden="true">' + (PG.icon(s.icon || s.id) || s.emoji) + '</span><div class="sec-txt"><h2>' + esc(s.name) + '</h2><p>' + esc(s.blurb) + '</p></div>' +
        '<span class="sec-count' + (o.n && !s.games.some((g) => fit(g, o.n) === 'ok') ? ' none' : '') + '">' + secCount(s.games, o.n) + '</span></div>' +
        '<div class="tiles">' + fitFirst(s.games, o.n).map((g) => tile(g, { art: o.artOf(g.id), fav: (o.favs || []).includes(g.id), n: o.n })).join('') + '</div>' +
      '</section>').join('');
  }

  // Filter bar: section chips, a player count stepper and the Looks button. o: { games, sections, only, n, favs }
  function hubBar(o) {
    const secs = liveSections(o.games, o.sections);
    const hasFav = (o.favs || []).some((id) => o.games.some((g) => g.id === id));
    const chip = (id, label) => '<button type="button" class="fchip' + ((o.only || 'all') === id ? ' on' : '') + '" data-only="' + id + '">' + label + '</button>';
    return '<div class="hb-chips" role="toolbar" aria-label="Show games">' + chip('all', 'All games') + (hasFav ? chip('fav', PG.icon('star') + ' Favorites') : '') +
        secs.map((s) => chip(s.id, (PG.icon(s.icon || s.id) || s.emoji) + ' ' + esc(s.name))).join('') + '</div>' +
      '<div class="hb-right">' +
        '<div class="pc-step" title="How many people are playing?"><span>' + PG.icon('players') + '</span>' +
          '<button type="button" data-pc="-1" aria-label="Fewer players"' + (o.n ? '' : ' disabled') + '>−</button>' +
          '<b>' + (o.n ? plural(o.n, 'player') : 'Any count') + '</b>' +
          '<button type="button" data-pc="1" aria-label="More players"' + (o.n >= 16 ? ' disabled' : '') + '>+</button></div>' +
        '<button type="button" class="fchip view-btn" data-view="spotlight" title="Back to the big TV home">' + PG.icon('play') + ' Spotlight</button>' +
        '<button type="button" class="fchip looks-btn" id="hub-looks">🎨 Looks</button>' +
      '</div>';
  }

  // ---------------------------------------------------------------- game picker (sheet)
  // o: { games, sections, favs, n, current, artOf }
  function picker(o) {
    return groups({ games: o.games, sections: o.sections, favs: [], only: 'all' }).map((s) => {
      const gs = fitFirst(s.games.slice().sort((a, b) => ((o.favs || []).includes(a.id) ? 0 : 1) - ((o.favs || []).includes(b.id) ? 0 : 1)), o.n);
      return '<div class="pick-sec"><div class="pick-head"><span aria-hidden="true">' + (PG.icon(s.icon || s.id) || s.emoji) + '</span>' + esc(s.name) + '</div><div class="game-pick">' +
        gs.map((g) => {
          const f = fit(g, o.n);
          return '<div class="game-card' + (o.current === g.id ? ' on' : '') + (f === 'low' || f === 'high' ? ' nofit' : '') + '" data-sheet="' + g.id + '">' +
            '<div class="mini-art" style="--g:' + g.color + '">' + o.artOf(g.id) + '</div>' +
            '<div><b>' + esc(g.name) + (g.isNew ? ' <span class="badge new-badge">new</span>' : '') + '</b>' +
            '<span class="gc-sub gc-players">' + PG.icon('players') + ' ' + range(g) + ' players' + (o.n ? ' <span class="gc-fit fit-' + f + '">' + (f === 'ok' ? PG.icon('check') + ' ' : '') + esc(fitText(g, o.n)) + '</span>' : '') + '</span>' +
            '<span class="gc-sub gc-desc">' + esc(g.tagline || g.desc || '') + '</span></div>' +
            favStar(g, (o.favs || []).includes(g.id)) + '</div>';
        }).join('') + '</div></div>';
    }).join('');
  }

  // ---------------------------------------------------------------- lobbies
  // Empty seats after the players: up to the game's minimum, else one "join" seat while there is room.
  function emptySeats(n, g, max) {
    let k = !g ? (n ? 0 : 1) : n < g.min ? g.min - n : n < g.max ? 1 : 0;
    k = Math.max(0, Math.min(k, (max || 12) - n));
    let h = '';
    for (let i = 0; i < k; i++) h += '<div class="seat-empty' + (i === 0 ? ' next' : '') + '"><span class="se-ring">' + (i === 0 ? '+' : '?') + '</span><span class="se-label">' + (i === 0 ? 'Join!' : '') + '</span></div>';
    return h;
  }
  // "5 / 10" style count with a word on how close the room is to ready.
  function countText(n, g) {
    if (!g) return plural(n, 'player');
    return n + ' / ' + g.max + ' players';
  }

  // Phone lobby pieces. c: { me, isHost, game, art, chips, howTo, status:{ok,text}, mode, code, joinHost,
  //   players, youId, canTap, hostName, tonight }
  function phoneLobby(c) {
    const g = c.game;
    const out = {};
    out.hero = c.me
      ? '<div class="pl-me-row"><button class="pl-me" id="pl-me" title="Change your look">' + PG.avatar(c.me, { crown: c.me.isHost }) + '<span class="pl-edit">✏️</span></button>' +
        '<div class="pl-me-txt"><b>' + esc(c.me.name) + '</b><span>' + (c.isHost ? 'You are the host' : 'You are in!') + '</span></div></div>'
      : '';
    out.game = g
      ? '<div class="game-card pl-gc"><div class="mini-art" style="--g:' + g.color + '">' + c.art + '</div><div><b>' + esc(g.name) + '</b><span class="gc-sub">' + esc(g.tagline) + '</span>' +
          '<span class="gc-sub gc-players">' + PG.icon('players') + ' ' + range(g) + ' players</span></div>' + favStar(g, c.fav) + '</div>' +
        ((c.chips || (g.howTo && g.howTo.length)) ? '<div class="pl-under">' + (g.howTo && g.howTo.length ? '<button type="button" class="fchip" id="pl-how">📖 How to play</button>' : '') + (c.chips || '') + '</div>' : '')
      : '<div class="game-card pl-gc"><div><b>No game picked</b><span class="gc-sub">The host picks one.</span></div></div>';
    out.host = c.isHost
      ? '<div class="pl-bar"><p class="pl-status' + (c.status.ok ? ' ok' : '') + '">' + esc(c.status.text) + '</p>' +
        '<button class="btn btn-primary btn-big btn-block" id="pl-start"' + (c.status.ok ? '' : ' disabled') + '>' + (g ? 'START ' + esc(g.name.toUpperCase()) : 'PICK A GAME') + '</button>' +
        '<div class="row"><button class="btn btn-ghost btn-sm grow" id="pl-settings">' + PG.icon('gear') + ' Settings</button><button class="btn btn-ghost btn-sm grow" id="pl-change">' + (g ? PG.icon('swap') + ' Change game' : 'Pick a game') + '</button></div>' +
        (c.mode === 'tv' ? '<button class="btn btn-ghost btn-sm btn-block pl-bigqr' + (c.bigQr ? ' on' : '') + '" id="pl-bigqr">' + (c.bigQr ? '✕ Hide the big QR on the TV' : '🔳 Show a big QR on the TV') + '</button>' : '') + '</div>'
      : '<div class="pl-bar"><div class="wait-note">' + (g ? 'Waiting for ' + esc(c.hostName || 'the host') + ' to start ' + esc(g.name) : 'Waiting for the host to pick a game') + '<span class="dots"></span></div></div>';
    out.qr = c.mode === 'phones'
      ? '<div class="pl-invite"><div class="qr-box"><img src="/qr/' + c.code + '.svg" alt="QR code to join"></div><div class="pl-inv-txt"><b>Invite friends</b><span>Scan this, or go to <b>' + esc(c.joinHost) + '/join</b></span><span class="pl-inv-code">' + c.code + '</span></div></div>'
      : '';
    out.count = countText(c.players.length, g);
    out.player = (p) => {
      const mine = c.youId && p.id === c.youId;
      const tap = c.canTap && !mine;
      return '<div class="pl-seat' + (tap ? ' tappable' : '') + (mine ? ' mine' : '') + '" data-player="' + p.id + '">' + PG.avatar(p, { crown: p.isHost }) +
        '<span class="name">' + esc(p.name) + '</span>' +
        '<span class="sub">' + (mine ? 'you' : !p.connected ? 'away' : p.wins ? PG.icon('star') + ' ' + p.wins : p.isHost ? 'host' : '') + '</span></div>';
    };
    out.seats = emptySeats(c.players.length, g, 16);
    return out;
  }
  // TV: the join QR full screen with the room code (room.bigQr). code: room code, joinHost: site address.
  function bigQr(code, joinHost) {
    return '<div class="qrs-card"><div class="qrs-qr"><img src="/qr/' + code + '.svg" alt="QR code to join"></div>' +
      '<div class="qrs-txt"><b class="qrs-h">Scan to join</b><span class="qrs-sub">Point your phone camera at the code.</span>' +
      '<span class="qrs-or">Or go to <b>' + esc(joinHost) + '/join</b> and type</span>' +
      '<div class="code-tiles">' + code.split('').map((ch) => '<span>' + ch + '</span>').join('') + '</div>' +
      '<span class="qrs-close">Click anywhere to close</span></div></div>';
  }
  // Sheet: big QR and the code, for a friend who cannot see the TV.
  function inviteSheet(code, joinHost) {
    return '<h3>Invite friends</h3><div class="invite-sheet"><div class="qr-box"><img src="/qr/' + code + '.svg" alt="QR code to join"></div>' +
      '<p>Scan with a camera, or go to <b>' + esc(joinHost) + '/join</b> and type</p><div class="code-tiles sm">' + code.split('').map((ch) => '<span>' + ch + '</span>').join('') + '</div></div>' +
      '<button class="btn btn-ghost btn-block" style="margin-top:16px" data-sheet="no">Done</button>';
  }

  // Join screen: what is in the room you typed. d = /api/room answer, art = game art html.
  function joinRoomCard(d, art, game) {
    if (!d) return '';
    if (!d.found) return '<div class="jr-card jr-none">No room with that code. Check the TV.</div>';
    const who = d.who || [];
    const names = who.map((w) => w.name);
    const shown = names.slice(0, 2);
    const more = d.players - shown.length;
    const line = !d.players ? 'Nobody is in yet. You will be first!'
      : shown.join(names.length > 1 && more <= 0 ? ' and ' : ', ') + (more > 0 ? ' and ' + more + ' more' : '') + (d.players === 1 ? ' is here' : ' are here');
    return '<div class="jr-card' + (d.phase === 'playing' ? ' playing' : '') + '">' +
      (game ? '<div class="mini-art" style="--g:' + game.color + '">' + art + '</div>' : '<div class="mini-art">' + PG.icon('dice', 'big') + '</div>') +
      '<div class="jr-txt"><b>' + esc(d.game || 'Picking a game') + '</b><span>' + esc(line) + '</span>' +
      (who.length ? '<div class="jr-who">' + who.slice(0, 6).map((w) => PG.avatar(w)).join('') + '</div>' : '') + '</div></div>';
  }

  return { fit, fitText, range, favStar, tile, groups, liveSections, hubSections, hubBar, picker, emptySeats, countText, phoneLobby, inviteSheet, bigQr, joinRoomCard };
})();
