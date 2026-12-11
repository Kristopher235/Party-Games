// The shell: hub, join, lobbies, menus, rejoin. Game screens are drawn by public/games/<id>.js.
(function () {
  const socket = io({ transports: ['websocket', 'polling'] });
  const $ = (id) => document.getElementById(id);
  const esc = PG.esc;
  const params = new URLSearchParams(location.search);
  const IN_FRAME = params.get('frame') === '1' || window.self !== window.top;

  const S = {
    games: [], byId: {}, comingSoon: [],
    role: null, code: null, you: null, mode: null,
    room: null, view: null, prevView: null, viewGame: null, screens: null,
    tvMode: !(window.matchMedia && matchMedia('(max-width: 700px)').matches), joinHost: location.host,
    lastEvent: Date.now(), clockOffset: 0, wasInRoom: false
  };

  // ---------------------------------------------------------------- storage
  // Test windows share one browser, so they never save sessions.
  const store = {
    get(k) { if (IN_FRAME) return null; try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { if (!IN_FRAME) localStorage.setItem(k, JSON.stringify(v)); },
    del(k) { if (!IN_FRAME) localStorage.removeItem(k); }
  };
  const fresh = (s, hours) => s && Date.now() - s.t < hours * 3600 * 1000;

  // ---------------------------------------------------------------- ui helpers
  function show(id) {
    const v = $(id);
    if (v.classList.contains('active')) return;
    document.querySelectorAll('.view').forEach((x) => x.classList.remove('active'));
    v.classList.add('active');
    window.scrollTo(0, 0);
  }
  function toast(msg, bad) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : '');
    t.textContent = msg;
    $('toast-root').appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; }, 2600);
    setTimeout(() => t.remove(), 3000);
  }
  let sheetHandler = null;
  function openSheet(html, onPick) {
    closeSheet();
    sheetHandler = onPick || null;
    $('sheet-root').innerHTML = '<div class="backdrop" id="backdrop"><div class="sheet" role="dialog">' + html + '</div></div>';
  }
  function closeSheet() { $('sheet-root').innerHTML = ''; sheetHandler = null; }
  $('sheet-root').addEventListener('click', (e) => {
    const fav = e.target.closest('.fav-star');
    if (fav) { toggleFav(fav.dataset.game); return; }
    if (e.target.id === 'backdrop') { closeSheet(); return; }
    const b = e.target.closest('[data-sheet]');
    if (!b) return;
    const v = b.dataset.sheet;
    const h = sheetHandler;
    if (v !== 'keep') closeSheet();
    if (h) h(v, b);
  });
  function confirmSheet(title, text, yesLabel, yesCls, onYes) {
    openSheet('<h3>' + esc(title) + '</h3>' + (text ? '<p class="muted" style="margin-bottom:18px">' + esc(text) + '</p>' : '') +
      '<button class="btn ' + (yesCls || 'btn-primary') + ' btn-block" data-sheet="yes">' + esc(yesLabel) + '</button>' +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>', (v) => { if (v === 'yes') onYes(); });
  }

  // A game can dress its lobby info by a setting (Secret Hitler's theme): lobbyMeta(meta, settings) -> meta.
  const meta = () => {
    const m = S.room && S.room.gameId ? S.byId[S.room.gameId] : null;
    const g = m && PG.games[S.room.gameId];
    return m && g && g.lobbyMeta && S.room.settings ? g.lobbyMeta(m, S.room.settings) : m;
  };
  const meP = () => (S.room && S.you ? S.room.players.find((p) => p.id === S.you.id) : null);
  const isHost = () => !!(S.room && S.you && S.room.hostId === S.you.id);
  const isController = () => S.role === 'screen' || isHost();
  const hostName = () => { const h = S.room && S.room.players.find((p) => p.isHost); return h ? h.name : ''; };
  function artOf(gid) { const g = PG.games[gid]; return g && g.art ? g.art(S.room && S.room.gameId === gid ? S.room.settings : null) : '<span style="font-size:48px">' + esc((S.byId[gid] || {}).emoji || '🎲') + '</span>'; }

  // ---------------------------------------------------------------- hub
  function setTvMode(on) {
    S.tvMode = on;
    $('mode-tv').classList.toggle('on', on);
    $('mode-phones').classList.toggle('on', !on);
    $('hub-name-wrap').classList.toggle('hidden', on);
    $('mode-note').textContent = on
      ? 'This screen is the TV. Cast or plug it into a big screen. Everyone plays on their phone.'
      : 'No TV needed. Everyone plays on their own phone. You are the host.';
  }
  // This page's style (Party by default). Separate from the look inside games start with (Themed by default).
  const HUB_STYLES = ['party', 'clean', 'night'];
  const hubStyle = () => { const h = store.get('pg:hub'); return HUB_STYLES.includes(h) ? h : 'party'; };
  function syncHubSkin() {
    const cur = store.get('pg:look2') || 'themed', hs = hubStyle();
    document.querySelectorAll('[data-hubskin]').forEach((b) => b.classList.toggle('on', b.dataset.hubskin === cur));
    document.querySelectorAll('[data-hubstyle]').forEach((b) => b.classList.toggle('on', b.dataset.hubstyle === hs));
  }
  $('hub-skin').onclick = (e) => {
    const b = e.target.closest('[data-hubskin]');
    if (!b) return;
    store.set('pg:look2', b.dataset.hubskin);
    syncHubSkin();
  };
  $('hub-style').onclick = (e) => {
    const b = e.target.closest('[data-hubstyle]');
    if (!b) return;
    store.set('pg:hub', b.dataset.hubstyle);
    syncHubSkin();
    applySkin();
  };
  $('mode-tv').onclick = () => setTvMode(true);
  $('mode-phones').onclick = () => setTvMode(false);

  // ---------------------------------------------------------------- favorites
  // Per-device only (localStorage): a device preference, not game state.
  // Favorited games sort first in the hub and the game picker, keeping
  // GAME_ORDER among favorites and among the rest.
  const FAV_KEY = 'pg:favs';
  const favIds = () => { const v = store.get(FAV_KEY); return Array.isArray(v) ? v.filter((id) => typeof id === 'string') : []; };
  const isFav = (id) => favIds().includes(id);
  const sortByFav = (list) => { const f = favIds(); return list.slice().sort((a, b) => (f.includes(a.id) ? 0 : 1) - (f.includes(b.id) ? 0 : 1)); };
  // Hub sections: the original six are the polished set up top; everything
  // else is newer and still being polished, so it lives in a collapsed
  // "More games" section below. Order inside each section still follows
  // GAME_ORDER (S.games order). A favorited newer game sorts first *within*
  // its own section - it never rises into the main list, so the split stays
  // stable and players always know where to find a game.
  const POLISHED_IDS = ['quiplash', 'codenames', 'chameleon', 'wavelength', 'secret', 'colonists'];
  const polishedGames = () => sortByFav(S.games.filter((g) => POLISHED_IDS.includes(g.id)));
  const newerGames = () => sortByFav(S.games.filter((g) => !POLISHED_IDS.includes(g.id)));
  // Collapsed by default, in the hub and in the game picker. Kept in plain
  // variables (not localStorage) so a fresh visit always starts collapsed;
  // renderHub() re-renders on every fav toggle, so the state has to live
  // outside the DOM or expanding would be undone by starring a game.
  let moreOpen = false, pickerMoreOpen = false;
  const favStarHtml = (g) => '<span class="fav-star' + (isFav(g.id) ? ' on' : '') + '" data-game="' + g.id + '" role="button" tabindex="0" aria-pressed="' + isFav(g.id) + '" aria-label="' + (isFav(g.id) ? 'Unfavorite ' : 'Favorite ') + esc(g.name) + '" title="' + (isFav(g.id) ? 'Remove from favorites' : 'Add to favorites') + '">' + (isFav(g.id) ? '★' : '☆') + '</span>';
  function toggleFav(id) {
    let favs = favIds();
    favs = favs.includes(id) ? favs.filter((x) => x !== id) : favs.concat(id);
    store.set(FAV_KEY, favs);
    // Update every star on screen (hub tiles + open game picker + lobby cards)
    // without closing any sheet, then re-sort the hub.
    document.querySelectorAll('.fav-star[data-game]').forEach((el) => {
      const on = favs.includes(el.dataset.game);
      el.classList.toggle('on', on);
      el.textContent = on ? '★' : '☆';
      el.setAttribute('aria-pressed', String(on));
    });
    renderHub();
  }
  // Keyboard: Enter/Space on a focused star toggles it (the star is a span, so
  // this is the only way it activates from the keyboard).
  document.addEventListener('keydown', (e) => {
    const fav = e.target.closest && e.target.closest('.fav-star');
    if (!fav || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); e.stopPropagation();
    toggleFav(fav.dataset.game);
  });

  function tileHtml(g) {
    return '<button class="tile" data-game="' + g.id + '" style="--g:' + g.color + '">' +
      '<div class="art">' + artOf(g.id) + favStarHtml(g) + '<span class="play-pill">PLAY</span></div>' +
      '<div class="info"><div class="name">' + esc(g.name) + '</div><div class="tag">' + esc(g.tagline) + '</div>' +
      '<div class="desc">' + esc(g.desc || '') + '</div>' +
      '<div class="meta"><span class="chip">👥 <b>' + g.min + (g.max > g.min ? '-' + g.max : '') + '</b> players</span></div></div>' +
    '</button>';
  }
  function soonHtml(g) {
    return '<div class="tile soon"><div class="art">' + esc(g.emoji) + '</div><div class="info"><div class="name">' + esc(g.name) +
      '</div><div class="tag">' + esc(g.tagline) + '</div><div class="meta"><span class="chip">Coming soon</span></div></div></div>';
  }
  function renderHub() {
    $('hub-tiles').innerHTML = polishedGames().map(tileHtml).join('');
    // Newer games live in the collapsed section below; coming-soon tiles sit
    // with them (not polished yet, by definition) and stay hidden with them.
    const moreTiles = $('hub-more-tiles');
    if (moreTiles) {
      moreTiles.innerHTML = newerGames().map(tileHtml).join('') + S.comingSoon.map(soonHtml).join('');
      moreTiles.hidden = !moreOpen;
    }
    const tog = $('hub-more-toggle');
    if (tog) {
      tog.setAttribute('aria-expanded', String(moreOpen));
      tog.classList.toggle('open', moreOpen);
      const sub = $('hub-more-sub');
      if (sub) sub.textContent = newerGames().length + ' newer games - still being polished';
    }
    renderRejoinCards();
  }
  function onTilesClick(e) {
    const fav = e.target.closest('.fav-star');
    if (fav) { toggleFav(fav.dataset.game); return; }
    const t = e.target.closest('.tile[data-game]');
    if (!t) return;
    startRoom(t.dataset.game);
  }
  $('hub-tiles').addEventListener('click', onTilesClick);
  $('hub-more-tiles').addEventListener('click', onTilesClick);
  $('hub-more-toggle').addEventListener('click', () => { moreOpen = !moreOpen; renderHub(); });
  function startRoom(gameId) {
    $('hub-error').textContent = '';
    const skin = store.get('pg:look2') || 'themed';
    if (S.tvMode) { socket.emit('room:create', { role: 'screen', gameId, skin }); return; }
    const name = $('hub-name').value.trim();
    if (!name) { $('hub-error').textContent = 'Type your name first.'; $('hub-name').focus(); return; }
    store.set('pg:name', name);
    socket.emit('room:create', { role: 'player', gameId, name, look: S.look, skin });
  }

  // ---------------------------------------------------------------- skins (room look)
  // Clean (default, light), Themed (each game's own look), Party (dark neon). Phones follow the room.
  const SKINS = [
    { id: 'clean', name: 'Clean', desc: 'Light and simple. Easy to read.' },
    { id: 'themed', name: 'Themed', desc: 'Dressed up to match the game.' },
    { id: 'party', name: 'Party', desc: 'Dark with neon color.' }
  ];
  function applySkin() {
    // In a room the room's look rules. On the home / join page the chosen home style rules.
    const hub = hubStyle();
    const skin = S.room ? (S.room.skin || 'themed') : (hub === 'clean' ? 'clean' : hub === 'party' ? 'party' : 'themed');
    const gid = (S.room && S.room.gameId) || '';
    const b = document.body;
    [...b.classList].forEach((c) => { if (/^(skin-|g-|hub-)/.test(c)) b.classList.remove(c); });
    b.classList.add('skin-' + skin);
    if (!S.room && hub === 'night') b.classList.add('hub-' + hub);
    if (gid) b.classList.add('g-' + gid);
    // A game with looks picked by a setting names the current one, so its CSS can follow it.
    const gdef = gid && PG.games[gid];
    b.dataset.gtheme = gdef && gdef.themeOf && S.room ? gdef.themeOf(S.room.settings || {}) || '' : '';
    b.classList.toggle('board-3d', !!(S.room && S.room.board3d));
    b.classList.toggle('in-room', !!S.code);
    b.classList.toggle('in-lobby', !!(S.room && S.room.phase === 'lobby'));
    // Lets fx.js fold secondary info (score tables) on non-host phones when a TV already shows it.
    b.classList.toggle('tv-room', !!(S.room && S.room.mode === 'tv'));
    b.classList.toggle('is-host-phone', !!(S.role !== 'screen' && isHost()));
    const tc = getComputedStyle(b).getPropertyValue('--bg').trim();
    // Light background (Clean, or a light Themed palette) -> shared light-surface tweaks in base.css.
    b.classList.toggle('is-light', isLightColor(tc));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && tc) meta.setAttribute('content', tc);
  }
  function isLightColor(c) {
    let r, g, bl;
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c || '');
    if (hex) {
      let h = hex[1];
      if (h.length === 3) h = h.split('').map((x) => x + x).join('');
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); bl = parseInt(h.slice(4, 6), 16);
    } else {
      const m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(c || '');
      if (!m) return false;
      r = +m[1]; g = +m[2]; bl = +m[3];
    }
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl > 150;
  }
  function lookPickerHtml() {
    const cur = (S.room && S.room.skin) || 'themed';
    const g = meta();
    return '<div class="skin-pick">' + SKINS.map((k) =>
      '<button type="button" class="skin-opt skin-prev-' + k.id + (cur === k.id ? ' on' : '') + '" data-skin="' + k.id + '"><span class="sp-swatch"><i></i><i></i><i></i></span><b>' + k.name + '</b><small>' + k.desc + '</small></button>').join('') + '</div>' +
      (g && g.board3d ? '<label class="switch" style="margin-top:8px"><span><b>3D board on the TV</b><div class="help" style="margin:2px 0 0">' + esc(g.board3dHelp || 'Tilted 3D island. Works with any look.') + '</div></span><input type="checkbox" id="set-board3d"' + (S.room.board3d ? ' checked' : '') + '></label>' : '');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-skin]');
    if (!b || !S.room || !isController()) return;
    socket.emit('room:look', { skin: b.dataset.skin });
    store.set('pg:look2', b.dataset.skin);
    b.parentElement.querySelectorAll('.skin-opt').forEach((x) => x.classList.toggle('on', x === b));
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'set-board3d' && S.room && isController()) socket.emit('room:look', { board3d: e.target.checked });
  });
  function renderRejoinCards() {
    const p = store.get('pg:player'), s = store.get('pg:screen');
    let html = '';
    if (fresh(s, 6)) html += '<div class="rejoin-card"><span style="font-size:30px">📺</span><div class="grow"><b>Room ' + esc(s.code) + ' is still open</b><span>Put it back on this screen.</span></div><button class="btn btn-primary btn-sm" id="rj-screen">Return</button></div>';
    if (fresh(p, 6)) html += '<div class="rejoin-card"><span style="font-size:30px">🎮</span><div class="grow"><b>Rejoin room ' + esc(p.code) + '</b><span>as ' + esc(p.name) + '</span></div><button class="btn btn-primary btn-sm" id="rj-player">Rejoin</button></div>';
    $('hub-rejoin').innerHTML = html;
    if ($('rj-screen')) $('rj-screen').onclick = () => socket.emit('room:resume', { code: s.code, token: s.token, role: 'screen' });
    if ($('rj-player')) $('rj-player').onclick = () => socket.emit('room:resume', { code: p.code, token: p.token, role: 'player' });
  }

  // ---------------------------------------------------------------- look (emoji + color)
  S.look = store.get('pg:look');
  function lookHtml(taken) {
    const look = S.look || {};
    return '<div class="lp-label">Your look</div><div class="lp-emojis" style="--c:' + (look.color || '#8b5cff') + '">' +
      (S.emojis || []).map((e) => '<button type="button" data-emoji="' + e + '" class="' + (look.emoji === e ? 'on' : '') + '">' + e + '</button>').join('') + '</div>' +
      '<div class="lp-colors">' + (S.colors || []).map((c) => '<button type="button" data-color="' + c + '" style="background:' + c + '" class="' + (look.color === c ? 'on' : '') + ((taken || []).includes(c) && look.color !== c ? ' taken' : '') + '"></button>').join('') + '</div>';
  }
  function renderLookPickers() { ['join-look', 'hub-look'].forEach((id) => { if ($(id)) $(id).innerHTML = lookHtml(); }); }
  document.addEventListener('click', (e) => {
    const picker = e.target.closest('.look-picker, #sheet-look');
    if (!picker) return;
    const em = e.target.closest('[data-emoji]'), co = e.target.closest('[data-color]');
    if (!em && !co) return;
    S.look = Object.assign({}, S.look, em ? { emoji: em.dataset.emoji } : { color: co.dataset.color });
    store.set('pg:look', S.look);
    renderLookPickers();
    if (picker.id === 'sheet-look') {
      const taken = S.room ? S.room.players.filter((p) => !S.you || p.id !== S.you.id).map((p) => p.color) : [];
      picker.innerHTML = lookHtml(taken);
      if (S.room) socket.emit('room:profile', { look: S.look });
    }
  });
  function openLookSheet() {
    const me = meP();
    if (me) S.look = { emoji: me.emoji, color: me.color };
    const taken = S.room.players.filter((p) => !S.you || p.id !== S.you.id).map((p) => p.color);
    openSheet('<h3>Your look</h3><div id="sheet-look" class="look-picker">' + lookHtml(taken) + '</div><button class="btn btn-primary btn-block" style="margin-top:16px" data-sheet="done">Done</button>', () => {});
  }

  // ---------------------------------------------------------------- join
  $('join-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
  $('join-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('join-name').focus(); });
  $('join-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
  $('btn-join').onclick = doJoin;
  function doJoin() {
    const code = $('join-code').value.trim().toUpperCase();
    const name = $('join-name').value.trim();
    $('join-error').textContent = '';
    if (code.length !== 4) { $('join-error').textContent = 'Enter the 4-letter room code.'; return; }
    if (!name) { $('join-error').textContent = 'Type your name.'; $('join-name').focus(); return; }
    store.set('pg:name', name);
    const saved = store.get('pg:player');
    socket.emit('room:join', { code, name, look: S.look, token: saved && saved.code === code ? saved.token : undefined });
  }

  // Join screen: warn when the room is already playing, before they commit to joining.
  let joinCheckTimer = null;
  function checkJoinRoom() {
    const code = $('join-code').value.trim().toUpperCase();
    const warn = $('join-warn');
    if (code.length !== 4) { warn.classList.add('hidden'); return; }
    fetch('/api/room/' + code).then((r) => r.json()).then((d) => {
      if ($('join-code').value.trim().toUpperCase() !== code) return; // they typed something else meanwhile
      if (!d.found || d.phase !== 'playing') { warn.classList.add('hidden'); return; }
      warn.textContent = '⚠️ ' + (d.game || 'A game') + ' is already in progress' + (d.players ? ' (' + d.players + ' playing)' : '') + ' — you\'ll join now and play from the next round.';
      warn.classList.remove('hidden');
    }).catch(() => {});
  }
  $('join-code').addEventListener('input', () => { clearTimeout(joinCheckTimer); joinCheckTimer = setTimeout(checkJoinRoom, 300); });

  // ---------------------------------------------------------------- socket: room
  socket.on('connect', () => {
    $('offline').classList.add('hidden');
    clearTimeout(S.offlineTimer);
    // Server restarted or we were gone too long for a seamless reconnect: ask for our seat back.
    if (S.code && !socket.recovered) {
      const saved = store.get(S.role === 'screen' ? 'pg:screen' : 'pg:player');
      const token = (S.you && S.you.token) || (saved && saved.token);
      socket.emit('room:resume', { code: S.code, token, role: S.role });
    }
  });
  socket.on('disconnect', () => {
    if (!S.code) return;
    clearTimeout(S.offlineTimer);
    S.offlineTimer = setTimeout(() => $('offline').classList.remove('hidden'), 1500);
  });
  socket.on('room:joined', (d) => {
    S.role = d.role; S.code = d.code; S.you = d.you; S.mode = d.mode; S.wasInRoom = true;
    S.lastEvent = Date.now();
    document.body.classList.toggle('is-tv', d.role === 'screen');
    syncSoundBtn();
    if (d.role === 'screen') store.set('pg:screen', { code: d.code, token: d.you.token, t: Date.now() });
    else store.set('pg:player', { code: d.code, token: d.you.token, name: d.you.name, t: Date.now() });
    $('tvl-qr').src = '/qr/' + d.code + '.svg';
  });
  socket.on('room:state', (r) => {
    const prevPhase = S.room && S.room.phase;
    const prevCount = S.room ? S.room.players.length : 0;
    if (S.role === 'screen') {
      if (r.players.length > prevCount && r.phase === 'lobby') SFX.play('join');
      if (prevPhase === 'lobby' && r.phase === 'playing') SFX.play('start');
      if (r.phase === 'lobby') { SFX.game(null); SFX.mood('lobby'); }
      // Tonight's standings: a finished game (or more, after rematches) just went back to the lobby.
      const done = r.tonight ? r.tonight.games : 0;
      if (r.phase === 'playing' && prevPhase !== 'playing') S.doneAtStart = done;
      if (prevPhase === 'playing' && r.phase === 'lobby' && S.doneAtStart !== undefined && done > S.doneAtStart) S.showStandings = true;
      if (r.phase !== 'lobby') hideStandings();
    }
    S.room = r; S.mode = r.mode; S.lastEvent = Date.now();
    // TV gone: in a TV-mode room, phones get a banner while no screen is connected mid-game.
    $('tv-gone').classList.toggle('hidden', !(S.role === 'player' && r.mode === 'tv' && r.phase === 'playing' && r.screens === 0));
    PG.setLooks(r.players);
    applySkin();
    if (r.phase !== 'playing') { S.view = null; S.prevView = null; S.viewGame = null; }
    if (prevPhase !== r.phase) closeSheetIfStale();
    route();
  });
  socket.on('game:view', ({ gameId, view }) => {
    S.prevView = S.viewGame === gameId ? S.view : null;
    if (S.role === 'screen' && view) {
      if (r.phase === 'lobby') { SFX.mood('lobby'); SFX.game(null); }
      // Turn chime (TV only; phones stay silent): whoever is up changed inside the same phase.
      else if (S.prevView && view.phase === S.prevView.phase) {
        const tk = (x) => [x.turn, x.turnTeam, x.current, x.presidentId, x.giverId].join('|');
        if (tk(view) !== tk(S.prevView) && tk(view) !== '||||') SFX.play('ding');
      }
      // Music follows the game and phase: a game can give music(view) -> mood name, or a fixed mood.
      const def = PG.games[gameId] || {};
      let mood = def.mood || 'chill';
      try { if (def.music) mood = def.music(view) || mood; } catch (e) { /* keep default */ }
      SFX.setGame(gameId);
      SFX.mood(view.phase === 'over' ? 'results' : mood);
    }
    S.view = view; S.viewGame = gameId; S.lastEvent = Date.now();
    // Host nudge: the same person has been "up" for 60 s, so remind the host they can skip or wait.
    if (S.role === 'player' && isHost() && view && view.phase !== 'over' && view.phase !== 'lobby') {
      const who = [view.turn, view.turnTeam, view.current, view.presidentId, view.giverId].filter((x) => x !== undefined && x !== null);
      const key = view.phase + '|' + who.join('|');
      if (key !== S.nudgeKey) {
        S.nudgeKey = key; clearTimeout(S.nudgeTimer);
        if (who.length) S.nudgeTimer = setTimeout(() => { toast('Still waiting on this turn. You can skip it from the ⋯ menu.'); if (navigator.vibrate) navigator.vibrate([30, 60, 30]); }, 60000);
      }
    }
    if (view && view.now) S.clockOffset = view.now - Date.now();
    route();
  });
  socket.on('room:error', ({ message }) => {
    if ($('view-join').classList.contains('active')) $('join-error').textContent = message;
    else if ($('view-hub').classList.contains('active')) $('hub-error').textContent = message;
    else toast(message, true);
  });
  socket.on('game:error', ({ message }) => toast(message, true));
  socket.on('room:kicked', ({ message }) => { leftRoom(message); toast(message, true); });
  socket.on('room:notice', ({ message }) => { if (message) toast(message); });
  socket.on('room:left', () => leftRoom());
  socket.on('room:resumeFailed', ({ role }) => {
    store.del(role === 'screen' ? 'pg:screen' : 'pg:player');
    if (S.code) { toast('That room has closed.', true); leftRoom(); }
    renderRejoinCards();
  });
  // Sound button (TV only): mute/unmute. First tap also unlocks audio in the browser.
  function syncSoundBtn() {
    const b = $('sound-btn');
    b.classList.toggle('hidden', S.role !== 'screen');
    b.textContent = SFX.isMuted() ? '🔇' : '🔊';
  }
  // Sound sheet (TV): on/off, volumes, music on/off for this game, now playing with Skip and
  // Remove, removed songs with Bring back, and the full song list.
  $('sound-btn').onclick = () => {
    SFX.unlock();
    const pct = (v) => Math.round(v * 100);
    const g = S.room && S.room.phase === 'playing' ? meta() : null;
    openSheet('<h3>Sound</h3>' +
      '<label class="switch"><span><b>Sound on</b><div class="help" style="margin:2px 0 0">Music and effects play from this screen only. Phones stay quiet.</div></span><input type="checkbox" id="snd-on"' + (SFX.isMuted() ? '' : ' checked') + '></label>' +
      '<label class="field" style="margin-top:12px"><span>Music</span><input type="range" class="range" id="snd-music" min="0" max="100" value="' + pct(SFX.musicVolume()) + '"></label>' +
      '<label class="field" style="margin-top:16px"><span>Sound effects</span><input type="range" class="range" id="snd-sfx" min="0" max="100" value="' + pct(SFX.sfxVolume()) + '"></label>' +
      (g ? '<label class="switch" style="margin-top:6px"><span><b>Music in ' + esc(g.name) + '</b><div class="help" style="margin:2px 0 0">Saved on this TV. The lobby keeps its music.</div></span><input type="checkbox" id="snd-game"' + (SFX.gameMusicOn(g.id) ? ' checked' : '') + '></label>' : '') +
      '<div id="snd-now"></div><div id="snd-removed"></div>' + songListHtml() +
      '<div class="sheet-foot"><button class="btn btn-primary btn-block" data-sheet="done">Done</button></div>', () => {});
    renderNowPlaying();
    renderRemoved();
    const later = () => { setTimeout(renderNowPlaying, 1600); };
    $('snd-songs').addEventListener('change', (e) => { if (e.target.dataset.song) { SFX.setBanned(e.target.dataset.song, !e.target.checked); syncSongBox(e.target.dataset.song); renderRemoved(); later(); } });
    $('snd-now').addEventListener('click', (e) => {
      const b = e.target.closest('[data-snd]');
      if (!b) return;
      const np = SFX.nowPlaying();
      if (b.dataset.snd === 'skip') SFX.skip();
      if (b.dataset.snd === 'ban' && np) { SFX.setBanned(np.url, true); syncSongBox(np.url); renderRemoved(); toast('Removed: ' + np.title); }
      b.disabled = true;
      later();
    });
    $('snd-removed').addEventListener('click', (e) => {
      const b = e.target.closest('[data-unban]');
      if (!b) return;
      SFX.setBanned(b.dataset.unban, false);
      syncSongBox(b.dataset.unban);
      renderRemoved();
    });
    if ($('snd-game')) $('snd-game').onchange = (e) => { SFX.setGameMusic(g.id, e.target.checked); later(); };
    $('snd-on').onchange = (e) => { SFX.setMuted(!e.target.checked); syncSoundBtn(); if (e.target.checked) SFX.play('ding'); later(); };
    $('snd-music').oninput = (e) => SFX.setMusicVolume(e.target.value / 100);
    $('snd-sfx').oninput = (e) => SFX.setSfxVolume(e.target.value / 100);
    $('snd-sfx').onchange = () => SFX.play('ding');
  };
  const MOOD_NAMES = { lobby: 'Lobby', writing: 'Writing', chill: 'Chill', spy: 'Spy', quirky: 'Quirky', playful: 'Playful', dreamy: 'Dreamy', tense: 'Tense', island: 'Island', results: 'Game over',
    casino: 'Wits & Bets mix', gameshow: 'Quiz Night mix', frantic: 'Taboo mix', jungle: 'Chameleon mix', retro: 'Wavelength mix', cozy: 'Mind Match mix',
    'secret-mob': 'Secret Mob Boss', 'secret-pirates': 'Secret Kraken', 'secret-alien': 'Secret Alien', 'secret-vikings': 'Vikings vs Packers', 'secret-vampire': 'Secret Vampire', 'secret-krampus': 'Secret Krampus', 'secret-zombie': 'Secret Zombie',
    'secret-west': 'Secret Outlaw', 'secret-dragon': 'Secret Dragon', 'secret-heroes': 'Secret Supervillain',
    'secret-pets': 'Secret Fat Cat', 'secret-ninja': 'Secret Ninja', 'secret-robots': 'Secret Robot', 'secret-egypt': 'Secret Mummy', 'secret-rome': 'Secret Tyrant', 'secret-witch': 'Secret Witch' };
  // "Quirky: Chameleon, Fibbage" so the song list says where each song plays.
  function moodLabel(m) {
    const users = Object.keys(PG.games).filter((id) => PG.games[id].mood === m && S.byId[id]).map((id) => S.byId[id].name);
    if (m === 'writing') users.push('Quiplash writing');
    if (m === 'chill' && PG.games.quiplash) users.push('Quiplash votes');
    return (MOOD_NAMES[m] || m) + (users.length ? ': ' + users.join(', ') : '');
  }
  // A song can be listed twice (in "Playing now" and in its folder), so keep every box in step.
  function syncSongBox(url) {
    document.querySelectorAll('[data-song="' + CSS.escape(url) + '"]').forEach((box) => { box.checked = !SFX.isBanned(url); });
  }
  // TV: a small "now playing" note when a new song starts, so a song you don't like is easy to find and remove.
  SFX.onTrack((np) => {
    if (!np || S.role !== 'screen') return;
    let el = $('np-pill');
    if (!el) { el = document.createElement('div'); el.id = 'np-pill'; el.className = 'np-pill'; document.body.appendChild(el); el.onclick = () => $('sound-btn').click(); }
    el.innerHTML = '<span class="np-note">♪</span><b>' + esc(np.title) + '</b><small>🔊 to skip or remove</small>';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 4500);
  });
  function renderNowPlaying() {
    const el = $('snd-now');
    if (!el) return;
    const np = SFX.nowPlaying();
    el.innerHTML = np
      ? '<div class="snd-now"><span class="snd-eq" aria-hidden="true"><i></i><i></i><i></i></span><div class="grow"><small>NOW PLAYING' + (np.mood ? ' · ' + esc((MOOD_NAMES[np.mood] || np.mood).toUpperCase()) : '') + '</small><b>' + esc(np.title) + '</b></div>' +
        '<button class="btn btn-ghost btn-sm" data-snd="skip" title="Play another song">Skip ⏭</button></div>' +
        '<button class="btn btn-ghost btn-sm btn-block snd-ban" data-snd="ban">Remove this song from the rotation</button>'
      : '<p class="help" style="margin-top:14px">' + (SFX.isMuted() ? 'Sound is off.' : 'No song playing right now.') + '</p>';
  }
  function renderRemoved() {
    const el = $('snd-removed');
    if (!el) return;
    const lib = SFX.library();
    const all = Object.values(lib).flat();
    const off = SFX.banned().filter((u) => all.includes(u));
    el.innerHTML = off.length
      ? '<div class="snd-mood" style="margin-top:16px">Removed songs (' + off.length + ')</div>' +
        off.map((u) => '<div class="snd-off"><span class="grow">' + esc(SFX.titleOf(u)) + '</span><button class="btn btn-ghost btn-sm" data-unban="' + esc(u) + '">Bring back</button></div>').join('')
      : '';
  }
  function songListHtml() {
    const lib = SFX.library();
    // The playlist playing now comes first (with its own name), then every folder.
    const cur = SFX.currentMood();
    const songs = (list) => list.map((u) => '<label class="snd-song"><input type="checkbox" data-song="' + esc(u) + '"' + (SFX.isBanned(u) ? '' : ' checked') + '><span>' + esc(SFX.titleOf(u)) + '</span></label>').join('');
    const nowBlock = cur && !lib[cur] ? '<div class="snd-mood">Playing now: ' + esc(MOOD_NAMES[cur] || cur) + '</div>' + songs(SFX.playlist(cur)) : '';
    return '<details class="howto snd-songs" id="snd-songs" style="margin-top:14px"' + (nowBlock ? ' open' : '') + '><summary>All songs</summary>' + nowBlock +
      Object.keys(lib).map((m) => '<div class="snd-mood">' + esc(moodLabel(m)) + '</div>' + lib[m].map((u) =>
        '<label class="snd-song"><input type="checkbox" data-song="' + esc(u) + '"' + (SFX.isBanned(u) ? '' : ' checked') + '><span>' + esc(SFX.titleOf(u)) + '</span></label>').join('')).join('') +
      '<p class="help">Unticked songs never play on this TV.</p></details>';
  }
  function leftRoom(msg) {
    const wasScreen = S.role === 'screen';
    store.del(wasScreen ? 'pg:screen' : 'pg:player');
    S.role = null; S.code = null; S.you = null; S.room = null; S.view = null; S.prevView = null;
    document.body.classList.remove('is-tv');
    applySkin();
    SFX.mood(null);
    syncSoundBtn();
    closeSheet();
    $('tv-gone').classList.add('hidden');
    if (wasScreen) { renderHub(); show('view-hub'); }
    else { $('join-code').value = ''; $('join-error').textContent = msg || ''; show('view-join'); }
  }
  function closeSheetIfStale() { if ($('sheet-root').innerHTML) closeSheet(); }

  // ---------------------------------------------------------------- routing
  function route() {
    if (!S.room || !S.code) return;
    if (S.room.phase === 'lobby') {
      show(S.role === 'screen' ? 'view-tv-lobby' : 'view-lobby');
      if (S.role === 'screen') renderTvLobby(); else renderPhoneLobby();
    } else {
      show(S.role === 'screen' ? 'view-tv-game' : 'view-phone-game');
      renderGame();
    }
  }

  // ---------------------------------------------------------------- lobby helpers
  function lobbyStatus() {
    const g = meta();
    const n = S.room.players.length;
    if (!g) return { ok: false, text: 'Pick a game to play.' };
    if (n === 0) return { ok: false, text: 'Waiting for players to join' };
    if (n < g.min) return { ok: false, text: 'Need ' + PG.plural(g.min - n, 'more player') + ' for ' + g.name };
    if (n > g.max) return { ok: true, text: 'Ready! First ' + g.max + ' play, the rest watch.' };
    return { ok: true, text: 'Everybody in? ' + (hostName() ? hostName() + ' can start.' : '') };
  }
  function settingLabel(s, v) {
    if (s.type === 'toggle') return v ? 'On' : 'Off';
    if (s.type === 'select') { const o = s.options.find((x) => String(x.value) === String(v)); return o ? o.label : String(v); }
    if (s.type === 'multi') {
      const sel = Array.isArray(v) ? v.map(String) : (v == null || v === '' ? [] : [String(v)]);
      if (!sel.length) return 'None';
      if (sel.length >= s.options.length) return 'All';
      return s.options.filter((o) => sel.includes(String(o.value))).map((o) => o.label).join(', ');
    }
    if (s.type === 'words') { const n = String(v || '').split(/[\n,;]+/).filter((w) => w.trim()).length; return n ? n + ' added' : 'none'; }
    return String(v);
  }
  // Only the settings worth a glance: ones a game marks `tv: true`, plus anything changed from its default. Max 4.
  function settingsChips(cls, max) {
    const g = meta();
    if (!g || !S.room.settings) return '';
    const v = S.room.settings;
    const pick = g.settings.filter((s) => {
      if (s.type === 'words') return !!String(v[s.key] || '').trim();
      const cur = v[s.key];
      const changed = Array.isArray(cur)
        ? JSON.stringify(cur.map(String)) !== JSON.stringify((s.default || []).map(String))
        : String(cur) !== String(s.default);
      return s.tv || changed;
    }).slice(0, max || 4);
    return pick.map((s) => '<span class="chip ' + (cls || '') + '">' + esc(s.short || s.label) + ': <b>' + esc(settingLabel(s, v[s.key])) + '</b></span>').join('');
  }

  // ---------------------------------------------------------------- TV lobby
  function renderTvLobby() {
    const g = meta();
    PG.render($('tvl-game'), g
      ? '<div class="mini-art" style="--g:' + g.color + '">' + artOf(g.id) + '</div><div><h1>' + esc(g.name) + '</h1><p>' + esc(g.tagline) + '</p><p>' + esc(g.desc || '') + '</p><div class="tvl-meta"><span class="chip">👥 <b>' + g.min + (g.max > g.min ? '-' + g.max : '') + '</b> players</span></div></div>' + favStarHtml(g)
      : '<div><h1>Pick a game</h1><p>Click Pick a game.</p></div>');
    $('tvl-how').classList.toggle('many', !!(g && g.howTo && g.howTo.length > 4));
    const skinName = (SKINS.find((k) => k.id === S.room.skin) || SKINS[1]).name;
    PG.render($('tvl-how'), g
      ? '<ol>' + (g.howTo || []).map((t) => '<li>' + esc(t) + '</li>').join('') + '</ol><div class="tvl-settings"><span class="chip">Look: <b>' + esc(skinName) + (S.room.board3d && g.board3d ? ' 3D' : '') + '</b></span>' + settingsChips('', 3) + '</div>'
      : '');
    $('tvl-url').textContent = S.joinHost + '/join';
    if ($('tvl-code').dataset.code !== S.room.code) {
      $('tvl-code').dataset.code = S.room.code;
      $('tvl-code').innerHTML = S.room.code.split('').map((c) => '<span>' + c + '</span>').join('');
    }
    const players = S.room.players;
    $('tvl-players').style.setProperty('--pn', Math.max(4, players.length));
    if (!players.length) {
      $('tvl-players').innerHTML = '<div class="tvl-empty">Scan the code to join. First one in is the host.</div>';
    } else {
      if ($('tvl-players').querySelector('.tvl-empty')) $('tvl-players').innerHTML = '';
      PG.renderKeyed($('tvl-players'), players, (p) => p.id, (p) =>
        '<div class="tvl-player" data-player="' + p.id + '">' + PG.avatar(p, { crown: p.isHost }) +
        '<div class="pname">' + esc(p.name) + '</div><div class="pwins">' + (p.wins ? '★ ' + p.wins : (p.connected ? '' : 'away')) + '</div></div>');
    }
    renderTvTonight();
    if (S.showStandings) { S.showStandings = false; showStandings(); }
    const st = lobbyStatus();
    $('tvl-status').textContent = st.text;
    $('tvl-change').textContent = g ? 'Change game' : 'Pick a game';
    $('tvl-start').disabled = !st.ok;
    $('tvl-start').textContent = 'START';
  }
  $('tvl-game').addEventListener('click', (e) => { const fav = e.target.closest('.fav-star'); if (fav) toggleFav(fav.dataset.game); });
  $('tvl-start').onclick = () => socket.emit('room:start');
  $('tvl-change').onclick = () => openGamePicker();
  $('tvl-settings').onclick = () => openSettings();
  $('tvl-players').addEventListener('click', (e) => {
    const el = e.target.closest('[data-player]');
    if (el) openPlayerMenu(el.dataset.player);
  });

  // ---------------------------------------------------------------- game night: Tonight
  // The server keeps the room's finished games (room:state tonight = { games, history }) and each
  // player's session wins and games played. Shown as a panel on the TV lobby, a fold on phones, and
  // a short "Tonight's standings" moment on the TV when a finished game goes back to the lobby.
  function tonightData() {
    const t = S.room && S.room.tonight;
    if (!t || !t.games) return null;
    const rows = S.room.players.map((p, i) => ({ p, wins: p.wins || 0, played: p.played || 0, i }))
      .sort((a, b) => b.wins - a.wins || b.played - a.played || a.i - b.i);
    let rank = 0, last = null;
    rows.forEach((r, k) => { if (r.wins !== last) { rank = k + 1; last = r.wins; } r.rank = rank; });
    const top = rows.filter((r) => r.rank === 1 && r.wins > 0);
    const seen = {}, lastByGame = [];
    for (let i = t.history.length - 1; i >= 0; i--) { const h = t.history[i]; if (!seen[h.gameId]) { seen[h.gameId] = 1; lastByGame.push(h); } }
    return { games: t.games, rows, leader: top.length === 1 ? top[0].p : null, tied: top.length > 1, lastByGame, latest: t.history[t.history.length - 1] };
  }
  function namesText(list, max) {
    const n = list.map((w) => w.name);
    if (n.length > max) return n.slice(0, max - 1).join(', ') + ' and ' + (n.length - max + 1) + ' more';
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : (n[0] || '');
  }
  const wonText = (h, max) => (h.winners.length ? namesText(h.winners, max || 3) + ' won' : 'No winner');
  const leadText = (d) => (d.leader ? d.leader.name + ' leads' : d.tied ? 'Tied at the top' : 'No wins yet');
  const rankCls = (r) => 'tn-rank' + (r.wins > 0 && r.rank <= 3 ? ' m' + r.rank : '');
  function renderTvTonight() {
    const d = tonightData();
    const box = $('tvl-tonight');
    document.querySelector('#view-tv-lobby .tvl').classList.toggle('has-tonight', !!d);
    box.classList.toggle('hidden', !d);
    if (!d) { PG.render(box, ''); return; }
    const many = d.rows.length > 4; // two columns from 5 players
    const cap = many ? 8 : 4;
    const shown = d.rows.length > cap ? d.rows.slice(0, cap - 1) : d.rows;
    const more = d.rows.length - shown.length;
    PG.render(box,
      '<div class="tn-head"><b>🏆 Tonight</b><span>' + PG.plural(d.games, 'game') + ' · ' + esc(leadText(d)) + '</span></div>' +
      '<div class="tn-rows' + (many ? ' two' : '') + '">' + shown.map((r) =>
        '<div class="tn-row' + (r.rank === 1 && r.wins > 0 ? ' lead' : '') + '"><span class="' + rankCls(r) + '">' + r.rank + '</span>' + PG.avatar(r.p) +
        '<span class="tn-name">' + esc(r.p.name) + '</span>' + (many ? '' : '<span class="tn-played">' + PG.plural(r.played, 'game') + '</span>') +
        '<span class="tn-wins">★ ' + r.wins + '</span></div>').join('') +
        (more ? '<div class="tn-row tn-more">+' + more + ' more</div>' : '') + '</div>' +
      '<div class="tn-last">' + d.lastByGame.slice(0, 2).map((h) => '<div><b>' + esc(h.emoji || '') + ' ' + esc(h.name) + '</b> <span>' + esc(wonText(h)) + '</span></div>').join('') + '</div>');
  }
  function phoneTonightHtml() {
    const d = tonightData();
    if (!d) return '';
    return '<details class="howto tn-fold"' + (S.room.mode === 'phones' ? ' open' : '') + '><summary>🏆 Tonight <span>' + PG.plural(d.games, 'game') + ' · ' + esc(leadText(d)) + '</span></summary>' +
      '<div class="tn-prows">' + d.rows.map((r) => '<div class="tn-prow"><span class="' + rankCls(r) + '">' + r.rank + '</span>' + PG.avatar(r.p) +
        '<span class="tn-name">' + esc(r.p.name) + (S.you && r.p.id === S.you.id ? ' <span class="dim">(you)</span>' : '') + '</span><span class="tn-played">' + PG.plural(r.played, 'game') + '</span><span class="tn-wins">★ ' + r.wins + '</span></div>').join('') + '</div>' +
      '<div class="tn-last">' + d.lastByGame.slice(0, 4).map((h) => '<div><b>' + esc(h.emoji || '') + ' ' + esc(h.name) + '</b> <span>' + esc(wonText(h)) + '</span></div>').join('') + '</div></details>';
  }
  // TV: a few seconds of "Tonight's standings" over the lobby, then the lobby. Tap to skip.
  let standingsTimer = null;
  function hideStandings() {
    clearTimeout(standingsTimer);
    const el = $('tn-stage');
    if (el && !el.classList.contains('hidden')) { el.classList.add('hidden'); el.innerHTML = ''; }
    $('view-tv-lobby').classList.remove('tn-on');
  }
  function showStandings() {
    const d = tonightData();
    const el = $('tn-stage');
    if (!d || !el) return;
    const two = d.rows.length > 7; // two columns from 8 players
    const rows = d.rows.slice(0, 16);
    const n = rows.length;
    const h = d.latest;
    const others = d.lastByGame.filter((x) => x !== h).slice(0, 4);
    el.innerHTML = '<div class="tn-stage-in">' +
      '<div class="tn-kicker">After ' + PG.plural(d.games, 'game') + (d.leader || d.tied ? ' · ' + esc(leadText(d)) : '') + '</div>' +
      '<h2>Tonight\'s standings</h2>' +
      '<div class="tn-stage-grid"><div class="tn-big' + (two ? ' two' : '') + '">' + rows.map((r, i) =>
        '<div class="tn-row' + (r.rank === 1 && r.wins > 0 ? ' lead' : '') + '" style="--d:' + ((n - 1 - i) * 0.12 + 0.2).toFixed(2) + 's"><span class="' + rankCls(r) + '">' + r.rank + '</span>' + PG.avatar(r.p, { crown: r.rank === 1 && r.wins > 0 && !d.tied }) +
        '<span class="tn-name">' + esc(r.p.name) + '</span><span class="tn-played">' + PG.plural(r.played, 'game') + '</span><span class="tn-wins">★ ' + r.wins + '</span></div>').join('') + '</div>' +
      '<div class="tn-side">' +
        (h ? '<div class="tn-just"><small>Just played</small><b>' + esc(h.emoji || '') + ' ' + esc(h.name) + '</b><span>' + esc(wonText(h, 4)) + '</span></div>' : '') +
        (others.length ? '<div class="tn-just tn-others"><small>Last winners</small>' + others.map((x) => '<div><b>' + esc(x.emoji || '') + ' ' + esc(x.name) + '</b> <span>' + esc(wonText(x)) + '</span></div>').join('') + '</div>' : '') +
      '</div></div>' +
      '<div class="tn-bar"><i></i></div></div>';
    el.classList.remove('hidden', 'out');
    $('view-tv-lobby').classList.add('tn-on');
    SFX.play('reveal');
    clearTimeout(standingsTimer);
    standingsTimer = setTimeout(() => {
      el.classList.add('out');
      $('view-tv-lobby').classList.remove('tn-on');
      standingsTimer = setTimeout(() => { el.classList.remove('out'); hideStandings(); }, 450);
    }, 7000);
  }
  $('tn-stage').addEventListener('click', hideStandings);

  // ---------------------------------------------------------------- phone lobby
  function renderPhoneLobby() {
    const g = meta();
    const me = meP();
    $('pl-code-top').textContent = S.room.code;
    PG.render($('pl-hero'), me
      ? '<button class="pl-me" id="pl-me" title="Change your look">' + PG.avatar(me, { crown: me.isHost }) + '<span class="pl-edit">✏️</span></button>' + '<h2>' + esc(me.name) + '</h2><div class="muted" style="font-weight:700">' + (isHost() ? 'You are the host' : 'You\'re in!') + '</div>'
      : '');
    PG.render($('pl-game'), g
      ? '<div class="game-card"><div class="mini-art" style="--g:' + g.color + '">' + artOf(g.id) + '</div><div><b>' + esc(g.name) + '</b><span class="gc-sub">' + esc(g.tagline) + '</span><span class="gc-sub">' + esc(g.desc || '') + '</span><span class="gc-sub gc-players">👥 ' + g.min + (g.max > g.min ? '-' + g.max : '') + ' players</span></div>' + favStarHtml(g) + '</div>' +
        '<div class="settings-chips">' + settingsChips() + '</div>' +
        (g.howTo && g.howTo.length ? '<details class="howto"><summary>How to play</summary><ol>' + g.howTo.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ol></details>' : '')
      : '<div class="game-card"><div><b>No game picked</b><span>The host picks one.</span></div></div>');
    const st = lobbyStatus();
    PG.render($('pl-host'), isHost()
      ? '<button class="btn btn-primary btn-big btn-block" id="pl-start"' + (st.ok ? '' : ' disabled') + '>' + (g ? 'START ' + esc(g.name.toUpperCase()) : 'PICK A GAME') + '</button>' +
        '<p class="center muted" style="margin:10px 0 4px;font-weight:700">' + esc(st.text) + '</p>' +
        '<div class="row" style="margin-top:10px"><button class="btn btn-ghost grow" id="pl-settings">Settings</button><button class="btn btn-ghost grow" id="pl-change">' + (g ? 'Change game' : 'Pick a game') + '</button></div>'
      : '');
    PG.render($('pl-qr'), S.room.mode === 'phones'
      ? '<div class="section-title"><span>Invite</span></div><div class="panel qr-panel"><div class="qr-box" style="width:190px;height:190px"><img src="/qr/' + S.room.code + '.svg" alt="QR code"></div><p class="muted" style="margin-top:10px;font-weight:600">Friends scan this, or go to <b>' + esc(S.joinHost) + '/join</b> and enter <b style="color:var(--sun);letter-spacing:.2em">' + S.room.code + '</b></p></div>'
      : '');
    PG.render($('pl-tonight'), phoneTonightHtml());
    $('pl-count').textContent = S.room.players.length + (g ? ' / ' + g.max : '');
    PG.renderKeyed($('pl-players'), S.room.players, (p) => p.id, (p) => {
      const mine = S.you && p.id === S.you.id;
      const tap = isController() && !mine;
      return '<div class="player-row' + (tap ? ' tappable' : '') + '" data-player="' + p.id + '">' + PG.avatar(p, { crown: p.isHost }) +
        '<span class="name">' + esc(p.name) + (mine ? ' <span class="dim">(you)</span>' : '') + '</span>' +
        (p.wins ? '<span class="wins">★ ' + p.wins + '</span>' : '') +
        (!p.connected ? '<span class="badge away">away</span>' : '') +
        (p.isHost ? '<span class="badge">host</span>' : '') +
        (tap ? '<span class="dim" style="font-size:20px">›</span>' : '') + '</div>';
    });
    PG.render($('pl-wait'), !isHost()
      ? '<div class="wait-note">' + (g ? 'Waiting for ' + esc(hostName() || 'the host') + ' to start ' + esc(g.name) : 'Waiting for the host to pick a game') + '<span class="dots"></span></div>'
      : '');
  }
  $('pl-game').addEventListener('click', (e) => { const fav = e.target.closest('.fav-star'); if (fav) toggleFav(fav.dataset.game); });
  $('pl-hero').addEventListener('click', (e) => { if (e.target.closest('#pl-me') && S.room && S.room.phase === 'lobby') openLookSheet(); });
  $('pl-host').addEventListener('click', (e) => {
    if (e.target.id === 'pl-start') socket.emit('room:start');
    if (e.target.id === 'pl-settings') openSettings();
    if (e.target.id === 'pl-change') openGamePicker();
  });
  $('pl-players').addEventListener('click', (e) => {
    const el = e.target.closest('[data-player]');
    if (el && isController() && (!S.you || el.dataset.player !== S.you.id)) openPlayerMenu(el.dataset.player);
  });

  // ---------------------------------------------------------------- sheets: host tools
  function openPlayerMenu(pid) {
    if (!isController()) return;
    const p = S.room.players.find((x) => x.id === pid);
    if (!p || (S.you && p.id === S.you.id)) return;
    openSheet('<div class="row" style="margin-bottom:16px">' + PG.avatar(p) + '<h3 style="margin:0">' + esc(p.name) + '</h3></div>' +
      (p.isHost ? '' : '<button class="btn btn-primary btn-block" data-sheet="host">👑 Make host</button>') +
      '<button class="btn btn-red btn-block" data-sheet="kick">Remove from room</button>' +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>', (v) => {
      if (v === 'host') socket.emit('room:setHost', { playerId: pid });
      if (v === 'kick') confirmSheet('Remove ' + p.name + '?', S.room.phase === 'playing' ? 'They will lose their spot in this game.' : '', 'Remove', 'btn-red', () => socket.emit('room:kick', { playerId: pid }));
    });
  }
  // In-game (and lobby) host tool: pick a player to remove. The sheet lists
  // everyone but you; tapping one asks to confirm, then emits room:kick.
  function openRemovePlayer() {
    if (!isController() || !S.room) return;
    const others = S.room.players.filter((p) => !S.you || p.id !== S.you.id);
    if (!others.length) { toast('Nobody else is in the room.'); return; }
    openSheet('<h3>Remove a player</h3><p class="muted" style="margin-bottom:14px">' + (S.room.phase === 'playing' ? 'They lose their spot in this game. The game carries on without them.' : 'They leave the room.') + '</p>' +
      others.map((p) => '<button class="btn btn-ghost btn-block" data-sheet="rm:' + p.id + '" style="text-align:left">' + PG.avatar(p) + '<span style="margin-left:8px">' + esc(p.name) + '</span>' + (p.connected ? '' : ' <span class="badge away">away</span>') + '</button>').join('') +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>', (v) => {
      if (!v || v.indexOf('rm:') !== 0) return;
      const p = S.room && S.room.players.find((x) => x.id === v.slice(3));
      if (!p) return;
      confirmSheet('Remove ' + p.name + '?', S.room.phase === 'playing' ? 'They will lose their spot in this game.' : '', 'Remove', 'btn-red', () => socket.emit('room:kick', { playerId: p.id }));
    });
  }
  function pickCardHtml(g) {
    return '<div class="game-card' + (S.room.gameId === g.id ? ' on' : '') + '" data-sheet="' + g.id + '"><div class="mini-art" style="--g:' + g.color + '">' + artOf(g.id) +
      '</div><div><b>' + esc(g.name) + '</b><span class="gc-sub">' + g.min + '-' + g.max + ' players</span><span class="gc-sub">' + esc(g.desc || '') + '</span></div>' + favStarHtml(g) + '</div>';
  }
  function openGamePicker() {
    if (!isController()) return;
    // Same split as the hub: polished games first, newer games behind a
    // collapsed "More games" expander. The toggle has no data-sheet, so the
    // sheet click handler ignores it; its own onclick flips the state and
    // rebuilds the sheet. Favorites sort first within each section here too.
    openSheet('<h3>Pick a game</h3><div class="game-pick">' + polishedGames().map(pickCardHtml).join('') + '</div>' +
      '<button type="button" class="more-toggle pick-more-toggle" id="pick-more-toggle" aria-expanded="' + pickerMoreOpen + '" aria-controls="pick-more-list"><span>More games</span><span class="more-sub">' + newerGames().length + ' newer games - still being polished</span><span class="more-chev" aria-hidden="true">▸</span></button>' +
      '<div class="game-pick" id="pick-more-list"' + (pickerMoreOpen ? '' : ' hidden') + '>' + newerGames().map(pickCardHtml).join('') + '</div>' +
      '<button class="btn btn-ghost btn-block" style="margin-top:14px" data-sheet="no">Close</button>', (v) => {
      if (S.byId[v]) socket.emit('room:choose', { gameId: v });
    });
    const tog = $('pick-more-toggle');
    if (tog) tog.onclick = () => { pickerMoreOpen = !pickerMoreOpen; openGamePicker(); };
  }
  function settingField(s, v) {
    const id = 'set-' + s.key;
    if (s.type === 'toggle') return '<label class="switch"><span><b>' + esc(s.label) + '</b>' + (s.help ? '<div class="help" style="margin:2px 0 0">' + esc(s.help) + '</div>' : '') + '</span><input type="checkbox" id="' + id + '" data-set="' + s.key + '"' + (v ? ' checked' : '') + '></label>';
    if (s.type === 'select') return '<label class="field"><span>' + esc(s.label) + '</span><select class="input" id="' + id + '" data-set="' + s.key + '">' +
      s.options.map((o) => '<option value="' + esc(o.value) + '"' + (String(o.value) === String(v) ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') + '</select>' + (s.help ? '<div class="help">' + esc(s.help) + '</div>' : '') + '</label>';
    if (s.type === 'multi') {
      const sel = Array.isArray(v) ? v.map(String) : (v == null || v === '' ? [] : [String(v)]);
      return '<div class="field"><span>' + esc(s.label) + '</span><div class="multi" id="' + id + '">' +
        s.options.map((o) => '<label class="multi-opt"><input type="checkbox" data-set="' + s.key + '" data-value="' + esc(o.value) + '"' + (sel.includes(String(o.value)) ? ' checked' : '') + '><span>' + esc(o.label) + '</span></label>').join('') +
        '</div><div class="row" style="margin-top:6px"><button type="button" class="btn btn-ghost btn-sm grow" data-multi-all="' + s.key + '">All</button><button type="button" class="btn btn-ghost btn-sm grow" data-multi-none="' + s.key + '">None</button></div>' +
        (s.help ? '<div class="help">' + esc(s.help) + '</div>' : '') + '</div>';
    }
    if (s.type === 'number') return '<label class="field"><span>' + esc(s.label) + '</span><input class="input" type="number" id="' + id + '" data-set="' + s.key + '" min="' + s.min + '" max="' + s.max + '" value="' + esc(v) + '"></label>';
    return '<label class="field"><span>' + esc(s.label) + '</span><textarea class="input" id="' + id + '" data-set="' + s.key + '" placeholder="' + esc(s.placeholder || 'One per line, or separated by commas') + '">' + esc(v || '') + '</textarea>' + (s.help ? '<div class="help">' + esc(s.help) + '</div>' : '') + '</label>';
  }
  // Settings the host sees first; everything else hides under Advanced. Keyed by game id +
  // setting key, so games/*.js stay untouched.
  const PRIMARY_SETTINGS = {
    quiplash: ['pack', 'rounds'],
    codenames: ['pack', 'size'],
    chameleon: ['pack', 'target'],
    wavelength: ['pack', 'turns'],
    quiznight: ['rounds', 'difficulty', 'category'],
    secret: ['theme'],
    colonists: ['vp', 'map'],
    justone: ['mode', 'difficulty']
  };
  // The "Your ..." textarea for a game's "Only my ..." pack. It sits with its pack select: in the
  // primary section while that pack is picked, under Advanced otherwise.
  const CUSTOM_FIELD = { quiplash: 'customPrompts', codenames: 'customWords', chameleon: 'customTopics', wavelength: 'customSpectrums' };
  // How many valid custom entries each game's "Only my ..." option needs before it stops mixing
  // built-in content back in (mirrors the server-side parsing in games/*.js).
  const CUSTOM_NEED = {
    quiplash: { need: 12, unit: 'prompts', fill: 'Classic prompts' },
    codenames: { need: null, unit: 'words', fill: 'Classic words' }, // need = board size (16 or 25)
    chameleon: { need: 1, unit: 'topics', fill: 'all built-in topics' },
    wavelength: { need: 2, unit: 'spectrums', fill: 'Classic spectrums' }
  };
  function countCustom(gid, text) {
    const t = String(text || '');
    if (gid === 'quiplash') return t.split('\n').map((x) => x.trim()).filter((x) => x && x.length <= 140).length;
    if (gid === 'codenames') {
      const seen = new Set();
      let n = 0;
      t.split(/[\n,;]+/).forEach((raw) => {
        let w = raw.trim().replace(/\s+/g, ' ');
        if (!w || w.length > 18) return;
        w = w.toUpperCase();
        if (seen.has(w)) return;
        seen.add(w); n++;
      });
      return n;
    }
    if (gid === 'chameleon') {
      let n = 0;
      t.split('\n').forEach((line) => {
        const m = line.match(/^\s*([^:]{1,30}):(.+)$/);
        if (!m) return;
        const words = [...new Set(m[2].split(',').map((w) => w.trim().replace(/\s+/g, ' ')).filter((w) => w && w.length <= 24))].slice(0, 16);
        if (words.length >= 8) n++;
      });
      return n;
    }
    if (gid === 'wavelength') return t.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((p) => p.length === 2 && p[0] && p[1] && p[0].length <= 30 && p[1].length <= 30).length;
    return 0;
  }
  // Warn under the custom textarea when "Only my ..." is picked but the custom content is too
  // short, so the game will silently mix built-in content back in.
  function refreshCustomWarnings() {
    const g = meta();
    if (!g) return;
    const customKey = CUSTOM_FIELD[g.id];
    if (!customKey) return;
    const form = $('settings-form');
    if (!form) return;
    const packBoxes = [...form.querySelectorAll('[data-set="pack"]')];
    const txtEl = form.querySelector('[data-set="' + customKey + '"]');
    const warnEl = $('warn-' + customKey);
    if (!packBoxes.length || !txtEl || !warnEl) return;
    // "Only my ..." is on when the custom box is ticked on its own.
    const packVals = packBoxes[0].type === 'checkbox'
      ? packBoxes.filter((b) => b.checked).map((b) => b.dataset.value || b.value)
      : [packBoxes[0].value];
    const customOnly = packVals.length === 1 && packVals[0] === 'custom';
    if (!customOnly) { warnEl.classList.add('hidden'); return; }
    const n = countCustom(g.id, txtEl.value);
    const need = g.id === 'codenames'
      ? (Number((form.querySelector('[data-set="size"]') || {}).value || S.room.settings.size || 25) === 16 ? 16 : 25)
      : CUSTOM_NEED[g.id].need;
    if (n >= need) { warnEl.classList.add('hidden'); return; }
    const cfg = CUSTOM_NEED[g.id];
    warnEl.textContent = n === 0
      ? 'No ' + cfg.unit + ' yet — ' + cfg.fill + ' will be used instead.'
      : 'Only ' + n + ' of ' + need + ' ' + cfg.unit + ' — ' + cfg.fill + ' will be mixed in.';
    warnEl.classList.remove('hidden');
  }
  function openSettings() {
    const g = meta();
    if (!g || !isController()) return;
    const customKey = CUSTOM_FIELD[g.id];
    const fieldHtml = (s) => settingField(s, S.room.settings[s.key]) +
      (s.key === customKey ? '<div class="custom-warn hidden" id="warn-' + s.key + '" style="color:#ff8090;font-weight:700;font-size:14px;line-height:1.4;margin-top:6px"></div>' : '');
    const packVal = S.room.settings.pack;
    const packIsCustom = customKey && Array.isArray(packVal) && packVal.length === 1 && packVal[0] === 'custom';
    const primaryKeys = PRIMARY_SETTINGS[g.id] || [];
    const isPrimary = (s) => primaryKeys.includes(s.key) || (s.key === customKey && packIsCustom);
    const prim = g.settings.filter(isPrimary);
    const adv = g.settings.filter((s) => !isPrimary(s));
    openSheet('<h3>' + esc(g.name) + ' settings</h3><div class="field"><span>Look</span></div>' + lookPickerHtml() +
      '<div class="settings-form" id="settings-form" style="margin-top:18px">' +
      prim.map(fieldHtml).join('') +
      (adv.length ? '<button type="button" class="btn btn-ghost btn-block" id="set-adv-btn" style="margin-top:14px">Advanced \u25b8</button><div id="settings-advanced" class="hidden">' + adv.map(fieldHtml).join('') + '</div>' : '') +
      '</div><div class="sheet-foot"><button class="btn btn-primary btn-block" data-sheet="done">Done</button></div>', () => {});
    const form = $('settings-form');
    let typing = null;
    const send = (el) => {
      const key = el.dataset.set;
      let val;
      if (el.type === 'checkbox' && el.dataset.value !== undefined) {
        // Multi-select group: send every checked box in the group as an array.
        val = [...form.querySelectorAll('[data-set="' + key + '"]')].filter((b) => b.checked).map((b) => b.dataset.value);
      } else if (el.type === 'checkbox') val = el.checked;
      else val = el.value;
      socket.emit('room:settings', { values: { [key]: val } });
    };
    // All / None quick toggles on a multi-select group.
    form.addEventListener('click', (e) => {
      const allBtn = e.target.closest('[data-multi-all]');
      const noneBtn = e.target.closest('[data-multi-none]');
      if (!allBtn && !noneBtn) return;
      const key = (allBtn || noneBtn).dataset.multiAll || (allBtn || noneBtn).dataset.multiNone;
      const boxes = [...form.querySelectorAll('[data-set="' + key + '"]')].filter((b) => b.type === 'checkbox');
      boxes.forEach((b) => { b.checked = !!allBtn; });
      socket.emit('room:settings', { values: { [key]: boxes.filter((b) => b.checked).map((b) => b.dataset.value) } });
      if (key === 'pack') moveCustom();
      refreshCustomWarnings();
    });
    // The custom textarea follows its pack select between the primary section and Advanced.
    const moveCustom = () => {
      if (!customKey) return;
      const input = form.querySelector('[data-set="' + customKey + '"]');
      const packEl = form.querySelector('[data-set="pack"]');
      const advBox = $('settings-advanced');
      if (!input || !packEl || !advBox) return;
      const label = input.closest('label');
      const warn = $('warn-' + customKey);
      if (!label) return;
      const packVals = packEl.type === 'checkbox'
        ? [...form.querySelectorAll('[data-set="pack"]')].filter((b) => b.checked).map((b) => b.dataset.value)
        : [packEl.value];
      const customOnly = packVals.length === 1 && packVals[0] === 'custom';
      if (customOnly) {
        const packLabel = packEl.closest('.field');
        if (packLabel && label.parentElement !== form) { packLabel.after(label); if (warn) label.after(warn); }
      } else if (label.parentElement !== advBox) {
        advBox.appendChild(label);
        if (warn) advBox.appendChild(warn);
      }
    };
    form.addEventListener('change', (e) => {
      if (!e.target.dataset.set) return;
      send(e.target);
      if (e.target.dataset.set === 'pack') moveCustom();
      refreshCustomWarnings();
    });
    form.addEventListener('input', (e) => {
      if (e.target.tagName !== 'TEXTAREA') return;
      clearTimeout(typing);
      typing = setTimeout(() => send(e.target), 500);
      refreshCustomWarnings();
    });
    const advBtn = $('set-adv-btn');
    if (advBtn) advBtn.onclick = () => {
      const collapsed = $('settings-advanced').classList.toggle('hidden');
      advBtn.textContent = collapsed ? 'Advanced \u25b8' : 'Advanced \u25be';
    };
    refreshCustomWarnings();
  }

  // ---------------------------------------------------------------- menus (⋯)
  document.addEventListener('click', (e) => {
    const m = e.target.closest('[data-menu]');
    if (!m) return;
    const kind = m.dataset.menu;
    const items = [];
    if (kind === 'tv-game' || (kind === 'phone-game' && isHost())) {
      items.push('<button class="btn btn-ghost btn-block" data-sheet="lobby">Back to lobby</button>');
      items.push('<button class="btn btn-ghost btn-block" data-sheet="restart">Restart this game</button>');
      items.push('<button class="btn btn-ghost btn-block" data-sheet="players">\u{1f465} Remove a player\u2026</button>');
    }
    if (kind === 'tv' || kind === 'tv-game' || ((kind === 'phone' || kind === 'phone-game') && isHost())) items.push('<button class="btn btn-ghost btn-block" data-sheet="look">🎨 Change look</button>');
    if (kind === 'tv' || kind === 'tv-game') items.push('<button class="btn btn-ghost btn-block" data-sheet="full">Full screen</button>');
    if (kind === 'phone' || kind === 'phone-game') items.push('<button class="btn btn-red btn-block" data-sheet="leave">Leave room</button>');
    if (kind === 'tv' || kind === 'tv-game') items.push('<button class="btn btn-red btn-block" data-sheet="close">Close room on this screen</button>');
    items.push('<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>');
    openSheet('<h3>Room ' + esc(S.code || '') + '</h3>' + items.join(''), (v) => {
      if (v === 'lobby') socket.emit('room:lobby');
      if (v === 'players') openRemovePlayer();
      if (v === 'look') openSheet('<h3>Look</h3>' + lookPickerHtml() + '<button class="btn btn-primary btn-block" style="margin-top:18px" data-sheet="done">Done</button>', () => {});
      if (v === 'restart') confirmSheet('Restart the game?', 'Everyone starts over with the same settings.', 'Restart', 'btn-primary', () => socket.emit('room:restart'));
      if (v === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
      if (v === 'leave') confirmSheet('Leave the room?', S.room && S.room.phase === 'playing' ? 'You will give up your spot in this game.' : 'You can join again with the code.', 'Leave', 'btn-red', () => socket.emit('room:leave'));
      if (v === 'close') confirmSheet('Close the room on this screen?', 'Phones stay in the room. You can start a new game from the hub.', 'Close', 'btn-red', () => socket.emit('room:leave'));
    });
  });

  // ---------------------------------------------------------------- game screens
  function api() {
    const me = meP();
    const fresh = S.view !== S.drawnView;
    return {
      me: me ? Object.assign({}, me) : null,
      role: S.role, mode: S.room.mode, room: S.room,
      isHost: isHost(), isController: isController(),
      players: S.room.players,
      player: (id) => S.room.players.find((p) => p.id === id),
      prev: S.prevView,
      // fresh: true only on the first draw of a new game view. Room updates (someone joins, reconnects, changes look)
      // redraw with the same view and prev, so sounds and phone buzzes should only fire when fresh.
      fresh,
      action: (type, payload) => socket.emit('game:action', Object.assign({ type }, payload || {})),
      core: (cmd) => socket.emit('room:' + cmd),
      render: PG.render, esc: PG.esc, avatar: PG.avatar, toast,
      // Sound effect on the TV only (phones stay quiet). Names: see public/js/sound.js.
      sfx: (name, opts) => { if (S.role === 'screen' && fresh) SFX.play(name, opts); }, // opts: { rate, vol, force }. Silent on redraws.
      now: () => Date.now() + S.clockOffset
    };
  }
  function renderGame() {
    const gid = S.room.gameId;
    const def = PG.games[gid];
    const g = meta();
    const el = S.role === 'screen' ? $('tv-game') : $('phone-game');
    if (S.role !== 'screen') {
      const me = meP();
      $('pg-avatar').innerHTML = me ? PG.avatar(me, { crown: me.isHost }) : '';
      $('pg-title').textContent = g ? g.name : 'Game';
      $('pg-sub').textContent = 'ROOM ' + S.room.code;
    }
    if (!def || !S.view || S.viewGame !== gid) {
      PG.render(el, '<div class="center muted" style="padding:60px 0;font-weight:700">Loading' + '<span class="dots"></span></div>');
      return;
    }
    try {
      const a = api();
      if (S.role === 'screen') def.tv(el, S.view, a); else def.phone(el, S.view, a);
    } catch (e) {
      console.error(e);
      PG.render(el, '<div class="panel center">Something went wrong drawing this screen. ' + esc(e.message) + '</div>');
    }
    S.drawnView = S.view;
    tickTimers();
  }
  // Generic click handling for game screens: data-act="move" data-index="3" sends {type:'move', index:3}.
  function payloadOf(el) {
    const out = {};
    Object.keys(el.dataset).forEach((k) => {
      if (k === 'act' || k === 'confirm') return;
      const v = el.dataset[k];
      out[k] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
    });
    const form = el.closest('[data-form]');
    if (form) form.querySelectorAll('[name]').forEach((f) => { out[f.name] = f.type === 'checkbox' ? f.checked : f.value; });
    return out;
  }
  ['tv-game', 'phone-game'].forEach((id) => {
    $(id).addEventListener('click', (e) => {
      const c = e.target.closest('[data-core]');
      if (c) { socket.emit('room:' + c.dataset.core, c.dataset.fresh ? { fresh: true } : undefined); return; }
      const a = e.target.closest('[data-act]');
      if (!a || a.disabled) return;
      if (a.tagName === 'FORM') return;
      e.preventDefault();
      const send = () => {
        socket.emit('game:action', Object.assign({ type: a.dataset.act }, payloadOf(a)));
        if (a.closest('[data-form]') && a.dataset.clear !== undefined) a.closest('[data-form]').querySelectorAll('[name]').forEach((f) => { f.value = ''; });
      };
      if (a.dataset.confirm) confirmSheet(a.dataset.confirm, '', 'Yes', 'btn-primary', send); else send();
    });
    $(id).addEventListener('submit', (e) => {
      const f = e.target.closest('form[data-act]');
      if (!f) return;
      e.preventDefault();
      const out = {};
      f.querySelectorAll('[name]').forEach((x) => { out[x.name] = x.value; });
      socket.emit('game:action', Object.assign({ type: f.dataset.act }, out));
      if (f.dataset.clear !== undefined) f.querySelectorAll('[name]').forEach((x) => { if (x.type !== 'hidden') x.value = ''; });
    });
  });
  // Countdown text: <span data-ends="1712345678901"></span> shows m:ss and gets .urgent near zero.
  // On the TV the last 5 seconds tick (tick, tock...) like a game-show clock. A game can turn it off with quietTicks: true,
  // or one timer with data-quiet.
  let lastTickSec = null;
  function tickTimers() {
    const now = Date.now() + S.clockOffset;
    let soonest = null;
    document.querySelectorAll('.view.active [data-ends]').forEach((el) => {
      const ends = Number(el.dataset.ends);
      if (!ends) return;
      const left = ends - now;
      el.textContent = PG.fmtTime(left);
      el.classList.toggle('urgent', left < 10000);
      if (left > 0 && el.dataset.quiet === undefined && (soonest === null || left < soonest)) soonest = left;
    });
    if (S.role !== 'screen' || soonest === null || (PG.games[S.viewGame] || {}).quietTicks) { lastTickSec = null; return; }
    const sec = Math.ceil(soonest / 1000);
    if (sec <= 5 && sec >= 1 && sec !== lastTickSec) SFX.play(sec % 2 ? 'tick' : 'tock', { vol: sec <= 3 ? 1 : 0.7 });
    lastTickSec = sec;
  }
  setInterval(tickTimers, 250);

  // Keep the screen on while in a room (phones that lock drop out of the game; the TV should not sleep).
  let wakeLock = null;
  async function keepAwake() {
    try {
      if (!S.code || !navigator.wakeLock || wakeLock || document.visibilityState !== 'visible') return;
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) { wakeLock = null; }
  }
  document.addEventListener('visibilitychange', keepAwake);
  setInterval(keepAwake, 15000);

  // Keep the free server awake only while people are actually playing (no 24/7 pinging).
  setInterval(() => {
    if (S.code && Date.now() - S.lastEvent < 60 * 60 * 1000) fetch('/health', { cache: 'no-store' }).catch(() => {});
  }, 4 * 60 * 1000);

  // ---------------------------------------------------------------- boot
  fetch('/api/join-info').then((r) => r.json()).then((d) => { S.joinHost = d.host; if (S.room) route(); }).catch(() => {});
  fetch('/api/games').then((r) => r.json()).then((d) => {
    S.games = d.games; S.comingSoon = d.comingSoon; S.emojis = d.emojis || []; S.colors = d.colors || [];
    if (!S.look || !S.look.emoji) S.look = { emoji: S.emojis[Math.floor(Math.random() * S.emojis.length)], color: S.colors[Math.floor(Math.random() * 10)] };
    renderLookPickers();
    S.games.forEach((g) => { S.byId[g.id] = g; });
    renderHub();
    if (S.room) route();
    boot();
  });

  function boot() {
    const room = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const name = (params.get('name') || '').slice(0, 16);
    const onJoin = location.pathname === '/join' || !!room;
    const savedP = store.get('pg:player');
    const savedS = store.get('pg:screen');
    const lastName = store.get('pg:name');
    setTvMode(S.tvMode);
    applySkin();
    syncHubSkin();
    if (lastName) { $('join-name').value = lastName; $('hub-name').value = lastName; }
    if (name) { $('join-name').value = name; $('hub-name').value = name; }
    if (room) $('join-code').value = room;
    else if (onJoin && fresh(savedP, 6)) $('join-code').value = savedP.code;

    // Test page shortcuts
    const testRoom = params.get('testroom') === '1';
    const skinP = params.get('skin') || undefined;
    if (params.get('autoscreen') === '1' && params.get('game')) { show('view-hub'); socket.emit('room:create', { role: 'screen', gameId: params.get('game'), test: testRoom, skin: skinP }); return; }
    if (params.get('autophones') === '1' && params.get('game') && name) { show('view-hub'); socket.emit('room:create', { role: 'player', gameId: params.get('game'), name, look: S.look, test: testRoom, skin: skinP }); return; }
    // Test page: watch a bot's phone (resume that seat with its token).
    if (params.get('seat') && params.get('token')) { show('view-join'); socket.emit('room:resume', { code: params.get('seat').toUpperCase(), token: params.get('token'), role: 'player' }); return; }
    if (params.get('auto') === 'join' && room.length === 4 && name) { show('view-join'); socket.emit('room:join', { code: room, name, look: S.look }); return; }

    // Coming back: phone that scanned the same room again, or the TV page was reloaded.
    if (onJoin && fresh(savedP, 6) && (!room || room === savedP.code)) {
      show('view-join');
      socket.emit('room:resume', { code: savedP.code, token: savedP.token, role: 'player' });
      return;
    }
    const reloaded = (performance.getEntriesByType('navigation')[0] || {}).type === 'reload';
    if (!onJoin && fresh(savedS, 0.5) && reloaded) {
      show('view-hub');
      socket.emit('room:resume', { code: savedS.code, token: savedS.token, role: 'screen' });
      return;
    }
    show(onJoin ? 'view-join' : 'view-hub');
    if (onJoin && $('join-code').value.trim().length === 4) checkJoinRoom();
    if (onJoin && !$('join-code').value) $('join-code').focus();
    else if (onJoin) $('join-name').focus();
  }

  // Test box: only on localhost / home network, or after opening any page with ?test=1.
  if (params.get('test') === '1') localStorage.setItem('pgTest', '1');
  if (params.get('test') === '0') localStorage.removeItem('pgTest');
  const h = location.hostname;
  const local = h === 'localhost' || h === '127.0.0.1' || /^(192\.168|10\.|172\.)/.test(h);
  if (!IN_FRAME && (local || localStorage.getItem('pgTest') === '1')) { $('test-fab').classList.remove('hidden'); $('hub-test-link').classList.remove('hidden'); }

  window.__pg = S; // handy for debugging in the console
  window.__pgSocket = socket; // used by the Test page
})();
