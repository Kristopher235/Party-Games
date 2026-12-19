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
    tvMode: true, joinHost: location.host,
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
    // Hiding the TV game does not unmount its DOM; explicitly stop its 3D work.
    if ($('view-tv-game').classList.contains('active')) {
      if (window.MO3D) window.MO3D.detach();
      if (window.CO3D) window.CO3D.detach();
    }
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
  let sheetHandler = null, soundSheetOpen = false;
  function openSheet(html, onPick) {
    closeSheet(false);
    sheetHandler = onPick || null;
    $('sheet-root').innerHTML = '<div class="backdrop" id="backdrop"><div class="sheet" role="dialog">' + html + '</div></div>';
  }
  function closeSheet(restoreFocus = true) {
    $('sheet-root').innerHTML = '';
    sheetHandler = null;
    if (soundSheetOpen) {
      soundSheetOpen = false;
      const b = $('sound-btn');
      b.setAttribute('aria-expanded', 'false');
      if (restoreFocus && S.role === 'screen') b.focus({ preventScroll: true });
    }
  }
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
  // A purely cosmetic Look belongs to Themed. Board/edition, character themes and card-table
  // settings use other keys; they remain independent choices, with their names and rules intact.
  const isThemedLook = (d) => d.key === 'look' && d.live && d.type === 'select';
  const isCribbageTableLook = (d) => S.room?.gameId === 'cribbage' && d.key === 'table';
  const isThemedSkin = (skin) => !skin || skin === 'themed';
  function hasThemedLook(gid) {
    return ((S.byId[gid] || {}).settings || []).some(isThemedLook);
  }
  // Only these three approved crossovers are available, as an independent Party choice.
  const PARTY_LOOKS = {
    chameleon: ['jungle', 'Jungle Sun'],
    codenames: ['dossier', 'Spy Dossier'],
    quiplash: ['cartoon', 'Cartoon Stage']
  };
  function fixedLook(gid, skin) {
    const choice = PARTY_LOOKS[gid];
    if (gid === 'codenames' && skin === 'clean' && S.room?.cleanAppearance === 'dark') return 'dossier';
    return skin === 'party' && S.room.partyLook && choice ? choice[0] : '';
  }
  function artOf(gid) {
    const g = PG.games[gid];
    let settings = S.room && S.room.gameId === gid ? S.room.settings : null;
    if (settings && hasThemedLook(gid) && !isThemedSkin(S.room.skin)) {
      settings = Object.assign({}, settings, { look: fixedLook(gid, S.room.skin) || undefined });
    }
    return g && g.art ? g.art(settings) : '<span style="font-size:48px">' + PG.icon((S.byId[gid] || {}).section || 'dice') + '</span>';
  }

  // ---------------------------------------------------------------- hub
  function setTvMode(on) {
    S.tvMode = on;
    $('mode-tv').classList.toggle('on', on);
    $('mode-phones').classList.toggle('on', !on);
    $('mode-tv').setAttribute('aria-pressed', String(on));
    $('mode-phones').setAttribute('aria-pressed', String(!on));
    $('hub-name-wrap').classList.toggle('hidden', on);
  }
  // This page's style (Party by default). Separate from the look inside games start with (Themed by default).
  const HUB_STYLES = ['party', 'clean', 'night'];
  const hubStyle = () => { const h = store.get('pg:hub'); return HUB_STYLES.includes(h) ? h : 'party'; };
  // How the game list is laid out: Sections (default), Shelves (rows that scroll sideways) or List (compact).
  const HUB_LAYOUTS = ['sections', 'shelves', 'list'];
  const hubLayout = () => { const l = store.get('pg:hublay'); return HUB_LAYOUTS.includes(l) ? l : 'sections'; };
  // The home view on a wide screen (TV, laptop, tablet held sideways): Spotlight (spotlight.js, the default)
  // or List (the sections page below). Phones always get List; spotlight.css only shows Spotlight when it fits.
  // Picking Phones only from Spotlight's menu shows List for this visit without changing the saved pick.
  const hubView = () => (S.hubListOnce || store.get('pg:hubview') === 'list' ? 'list' : 'spotlight');
  function syncHubSkin() {
    const cur = store.get('pg:look2') || 'themed', hs = hubStyle(), lay = hubLayout();
    document.querySelectorAll('[data-hubskin]').forEach((b) => b.classList.toggle('on', b.dataset.hubskin === cur));
    document.querySelectorAll('[data-hubstyle]').forEach((b) => b.classList.toggle('on', b.dataset.hubstyle === hs));
    document.querySelectorAll('[data-hublayout]').forEach((b) => b.classList.toggle('on', b.dataset.hublayout === lay));
    $('hub').dataset.layout = lay;
    $('hub').dataset.view = hubView();
  }
  // The Looks sheet on the home page: this page's style, its layout, and the look new rooms start with.
  function openHubLooks() {
    const seg = (attr, list) => '<div class="seg seg-sm">' + list.map(([v, l]) => '<button type="button" data-' + attr + '="' + v + '">' + l + '</button>').join('') + '</div>';
    openSheet('<h3>Looks</h3><div class="looks-sheet">' +
      '<div class="ls-row"><b>This page</b><small>Colors of the home and join pages.</small>' + seg('hubstyle', [['party', 'Party'], ['clean', 'Clean'], ['night', 'Game night']]) + '</div>' +
      '<div class="ls-row"><b>Game list</b><small>How the games are laid out here.</small>' + seg('hublayout', [['sections', 'Sections'], ['shelves', 'Shelves'], ['list', 'List']]) + '</div>' +
      '<div class="ls-row"><b>Inside games</b><small>The look a new room starts with. The host can change it in the lobby.</small>' + seg('hubskin', [['themed', 'Themed'], ['clean', 'Clean'], ['party', 'Party']]) + '</div>' +
      '</div><button class="btn btn-ghost btn-block" style="margin-top:16px" data-sheet="no">Done</button>', () => {});
    syncHubSkin();
  }
  document.addEventListener('click', (e) => {
    const sk = e.target.closest('[data-hubskin]'), st = e.target.closest('[data-hubstyle]'), ly = e.target.closest('[data-hublayout]');
    if (sk) { store.set('pg:look2', sk.dataset.hubskin); syncHubSkin(); }
    if (st) { store.set('pg:hub', st.dataset.hubstyle); syncHubSkin(); applySkin(); }
    if (ly) { store.set('pg:hublay', ly.dataset.hublayout); syncHubSkin(); }
  });
  $('mode-tv').onclick = () => setTvMode(true);
  $('mode-phones').onclick = () => { setTvMode(false); setTimeout(() => $('hub-name').focus(), 0); };
  // "Have a code?" on the home page goes straight to the join screen with the code filled in.
  // Sanitize formatted room codes before maxlength truncates a paste.
  for (const id of ['hub-code', 'join-code']) $(id).addEventListener('paste', (e) => {
    const pasted = e.clipboardData && e.clipboardData.getData('text');
    const clean = pasted && pasted.toUpperCase().replace(/[\s-]/g, '');
    if (!clean || !/^[A-Z]{4}$/.test(clean)) return;
    e.preventDefault();
    e.target.value = clean;
    e.target.dispatchEvent(new Event('input', { bubbles: true }));
  });
  $('hub-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
  $('hub-join').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('hub-code').value.trim();
    if (code.length !== 4) { $('hub-code').focus(); return; }
    $('join-code').value = code;
    clearJoinPreview();
    $('join-error').textContent = '';
    history.replaceState(null, '', '/join?room=' + code);
    show('view-join');
    checkJoinRoom();
    if ($('join-name').value) $('btn-join').focus(); else $('join-name').focus();
  });

  // ---------------------------------------------------------------- favorites
  // Per-device only (localStorage): a device preference, not game state.
  // Favorited games sort first in the hub and the game picker, keeping
  // GAME_ORDER among favorites and among the rest.
  const FAV_KEY = 'pg:favs';
  // Favorites are off (Kris, Dec 15: not enough games to need them). Saved stars are ignored, so nothing is starred anywhere.
  const favIds = () => [];
  const isFav = (id) => favIds().includes(id);
  const sortByFav = (list) => { const f = favIds(); return list.slice().sort((a, b) => (f.includes(a.id) ? 0 : 1) - (f.includes(b.id) ? 0 : 1)); };
  const favStarHtml = (g) => HUB.favStar(g, isFav(g.id));
  function toggleFav(id) {
    let favs = favIds();
    favs = favs.includes(id) ? favs.filter((x) => x !== id) : favs.concat(id);
    store.set(FAV_KEY, favs);
    // Update every star on screen (hub tiles + open game picker + lobby cards)
    // without closing any sheet, then re-sort the hub.
    document.querySelectorAll('.fav-star[data-game]').forEach((el) => {
      const on = favs.includes(el.dataset.game);
      el.classList.toggle('on', on);
      el.innerHTML = PG.icon(on ? 'star' : 'staro');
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

  // Home page list: sections (Party, Words and clues, Hidden roles, Card games, Board games) built by hub.js
  // from the server's section list, a filter bar on top, favorites first. "Only" and the player count are
  // remembered on this device, so a regular group of 6 always sees what fits 6.
  S.hubOnly = 'all';
  S.hubN = (() => { const n = store.get('pg:hubn'); return Number.isInteger(n) && n >= 0 && n <= 16 ? n : 0; })();
  function renderHub() {
    if (!S.games.length) return;
    const favs = favIds();
    if (S.hubOnly === 'fav' && !favs.length) S.hubOnly = 'all';
    const o = { games: S.games, sections: S.sections, favs, only: S.hubOnly, n: S.hubN, artOf };
    PG.render($('hub-bar'), HUB.hubBar(o));
    PG.render($('hub-sections'), HUB.hubSections(o));
    if (window.SPOT) SPOT.render(o);
    renderRejoinCards();
  }
  function onTilesClick(e) {
    const fav = e.target.closest('.fav-star');
    if (fav) { toggleFav(fav.dataset.game); return; }
    const t = e.target.closest('.tile[data-game]');
    if (!t) return;
    startRoom(t.dataset.game);
  }
  $('hub-sections').addEventListener('click', onTilesClick);
  // Player count: Any -> 2 -> 3 ... 16 and back. One player is not a party, so it is skipped.
  // The List bar and Spotlight share it (and the section pick), so switching views keeps the filter.
  function stepCount(up) {
    const n = S.hubN;
    S.hubN = up ? Math.min(16, n ? n + 1 : 2) : (n <= 2 ? 0 : n - 1);
    store.set('pg:hubn', S.hubN);
    renderHub();
  }
  $('hub-bar').addEventListener('click', (e) => {
    const only = e.target.closest('[data-only]'), pc = e.target.closest('[data-pc]'), view = e.target.closest('button[data-view]');
    if (only) { S.hubOnly = only.dataset.only; renderHub(); }
    if (pc) stepCount(Number(pc.dataset.pc) > 0);
    if (view) setHubView(view.dataset.view);
    if (e.target.closest('#hub-looks')) openHubLooks();
  });

  // ---------------------------------------------------------------- spotlight (TV home)
  function setHubView(v) {
    S.hubListOnce = false;
    store.set('pg:hubview', v === 'list' ? 'list' : 'spotlight');
    syncHubSkin();
    renderHub();
    window.scrollTo(0, 0);
    if (v !== 'list') { if (!S.tvMode) setTvMode(true); const t = document.querySelector('#hub-spot .sp-t.on'); if (t) t.focus({ preventScroll: true }); }
  }
  function spotCodeSheet() {
    openSheet('<h3>Have a code?</h3><form id="sp-code-form" autocomplete="off"><input id="sp-code" class="input code" type="text" maxlength="4" placeholder="ABCD" aria-label="Room code" autocapitalize="characters" spellcheck="false">' +
      '<button class="btn btn-primary btn-block" type="submit" style="margin-top:14px">Join</button></form>' +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>', () => {});
    const inp = $('sp-code');
    inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
    $('sp-code-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (inp.value.length !== 4) { inp.focus(); return; }
      $('hub-code').value = inp.value;
      closeSheet();
      $('hub-join').requestSubmit();
    });
    inp.focus();
  }
  function spotMoreSheet() {
    const test = !$('hub-test-link').classList.contains('hidden');
    openSheet('<h3>More</h3>' +
      '<button class="btn btn-block" data-sheet="phones">' + PG.icon('phone') + ' Phones only: no TV, host from a phone</button>' +
      '<button class="btn btn-block" data-sheet="looks">' + PG.icon('looks') + ' Looks</button>' +
      (test ? '<button class="btn btn-block" data-sheet="test">' + PG.icon('flask') + ' Test mode: try any game solo with bots</button>' : '') +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Close</button>', (v) => {
      if (v === 'looks') openHubLooks();
      else if (v === 'test') location.href = $('hub-test-link').getAttribute('href');
      else if (v === 'phones') {
        S.hubListOnce = true;
        syncHubSkin();
        setTvMode(false);
        setTimeout(() => $('hub-name').focus(), 0);
      }
    });
  }
  if (window.SPOT) SPOT.init($('hub-spot'), {
    play: (id) => { if (!S.tvMode) setTvMode(true); startRoom(id); },
    fav: (id) => toggleFav(id),
    only: (id) => { S.hubOnly = id; renderHub(); },
    count: (d) => stepCount(d > 0),
    anyCount: () => { S.hubN = 0; store.set('pg:hubn', 0); renderHub(); },
    view: (v) => setHubView(v),
    code: spotCodeSheet,
    more: spotMoreSheet,
    busy: () => !!$('sheet-root').children.length || !$('view-hub').classList.contains('active')
  });
  // Turning a tablet or resizing a window across the line between Spotlight and List.
  let spotFits = window.SPOT ? SPOT.fits() : false;
  window.addEventListener('resize', () => { if (!window.SPOT || SPOT.fits() === spotFits) return; spotFits = SPOT.fits(); renderHub(); });
  function startRoom(gameId) {
    $('hub-error').textContent = '';
    // Themed is the usual start. A game whose own Themed look is weaker can ask to start in Party
    // (preferSkin). A Clean or Party pick on the home page still wins, and the host can switch in the lobby.
    const pref = store.get('pg:look2') || 'themed';
    const g = PG.games[gameId] || {};
    const skin = pref === 'themed' && g.preferSkin ? g.preferSkin : pref;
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
  const CLEAN_APPEARANCE_GAMES = new Set(['codenames', 'cribbage', 'wavelength', 'taboo']);
  function applySkin() {
    // In a room the room's look rules. On the home / join page the chosen home style rules.
    const hub = hubStyle();
    const skin = S.room ? (S.room.skin || 'themed') : (hub === 'clean' ? 'clean' : hub === 'party' ? 'party' : 'themed');
    const gid = (S.room && S.room.gameId) || '';
    const b = document.body;
    [...b.classList].forEach((c) => { if (/^(skin-|g-|hub-)/.test(c)) b.classList.remove(c); });
    const cleanAppearance = skin === 'clean' && CLEAN_APPEARANCE_GAMES.has(gid) ? (S.room.cleanAppearance === 'dark' ? 'dark' : 'light') : '';
    if (cleanAppearance) b.dataset.cleanAppearance = cleanAppearance;
    else delete b.dataset.cleanAppearance;
    // Codenames Dark keeps its existing Dossier rendering; native Dark stays on Clean.
    b.classList.add('skin-' + (cleanAppearance === 'dark' && gid === 'codenames' ? 'party' : skin));
    if (!S.room && hub === 'night') b.classList.add('hub-' + hub);
    if (gid) b.classList.add('g-' + gid);
    // A game with looks picked by a setting names the current one, so its CSS can follow it.
    const gdef = gid && PG.games[gid];
    b.dataset.gtheme = hasThemedLook(gid) && !isThemedSkin(skin) ? fixedLook(gid, skin)
      : gdef && gdef.themeOf && S.room ? gdef.themeOf(S.room.settings || {}) || '' : '';
    syncThemedLookPickers(skin);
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
      partyLookPickerHtml(g, cur) +
      cleanAppearancePickerHtml(g, cur) +
      (g && g.board3d ? '<label class="switch" style="margin-top:8px"><span><b>3D board on the TV</b><div class="help" style="margin:2px 0 0">' + esc(g.board3dHelp || 'Tilted 3D island. Works with any look.') + '</div></span><input type="checkbox" id="set-board3d"' + (S.room.board3d ? ' checked' : '') + '></label>' : '') +
      liveMotionHtml(g);
  }
  function cleanAppearancePickerHtml(g, skin) {
    if (!CLEAN_APPEARANCE_GAMES.has(g?.id)) return '';
    const current = S.room?.cleanAppearance || 'light';
    return '<div data-clean-picker' + (skin === 'clean' ? '' : ' hidden') + '><div class="field" style="margin-top:12px"><span>Clean appearance</span></div><div class="seg seg-sm">' +
      [['light','Light'], ['dark','Dark']].map(([id,label]) => '<button type="button" data-clean-appearance="' + id + '" aria-pressed="' + (current === id) + '"' + (current === id ? ' class="on"' : '') + '>' + label + '</button>').join('') + '</div></div>';
  }
  function partyLookPickerHtml(g, skin) {
    const choice = g && PARTY_LOOKS[g.id];
    if (!choice) return '';
    const picked = !!S.room.partyLook;
    return '<div data-party-look-picker' + (skin === 'party' ? '' : ' hidden') + '>' +
      '<div class="field" style="margin-top:12px"><span>Party look</span></div><div class="seg seg-sm">' +
      '<button type="button" data-party-look="base" aria-pressed="' + !picked + '"' + (!picked ? ' class="on"' : '') + '>Night Club</button>' +
      '<button type="button" data-party-look="approved" aria-pressed="' + picked + '"' + (picked ? ' class="on"' : '') + '>' + esc(choice[1]) + '</button></div></div>';
  }
  // Games with meta.liveMotion let the host change Motion on the TV mid-game (game action setMotion).
  function liveMotionHtml(g) {
    const cur = S.view && S.view.motion;
    if (!g || !g.liveMotion || !S.room || S.room.phase !== 'playing' || !cur) return '';
    const opts = [['full', 'Full'], ['quick', 'Quick'], ['off', 'Off']];
    return '<div class="field" style="margin-top:12px"><span>Motion on the TV</span></div><div class="seg seg-sm">' +
      opts.map((o) => '<button type="button" data-live-motion="' + o[0] + '"' + (cur === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>').join('') + '</div>' +
      '<div class="help" style="margin:6px 0 0">Full walks the pieces and rolls the dice. Quick is faster. Off jumps straight there.</div>';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-live-motion]');
    if (!b || !S.room || !isController()) return;
    socket.emit('game:action', { type: 'setMotion', motion: b.dataset.liveMotion });
    b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-skin]');
    if (!b || !S.room || !isController()) return;
    socket.emit('room:look', { skin: b.dataset.skin });
    store.set('pg:look2', b.dataset.skin);
    b.parentElement.querySelectorAll('.skin-opt').forEach((x) => x.classList.toggle('on', x === b));
    syncThemedLookPickers(b.dataset.skin);
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-party-look]');
    if (!b || !S.room || S.room.skin !== 'party' || !isController()) return;
    socket.emit('room:look', { partyLook: b.dataset.partyLook === 'approved' });
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-clean-appearance]');
    if (!b || !CLEAN_APPEARANCE_GAMES.has(S.room?.gameId) || S.room?.skin !== 'clean' || !isController()) return;
    socket.emit('room:look', { cleanAppearance: b.dataset.cleanAppearance });
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'set-board3d' && S.room && isController()) socket.emit('room:look', { board3d: e.target.checked });
  });
  function renderRejoinCards() {
    const p = store.get('pg:player'), s = store.get('pg:screen');
    let html = '';
    if (fresh(s, 6)) html += '<div class="rejoin-card"><span class="rejoin-ic">' + PG.icon('tv') + '</span><div class="grow"><b>Room ' + esc(s.code) + ' is still open</b><span>Put it back on this screen.</span></div><button class="btn btn-primary btn-sm" id="rj-screen">Return</button></div>';
    if (fresh(p, 6)) html += '<div class="rejoin-card"><span class="rejoin-ic">' + PG.icon('phone') + '</span><div class="grow"><b>Rejoin room ' + esc(p.code) + '</b><span>as ' + esc(p.name) + '</span></div><button class="btn btn-primary btn-sm" id="rj-player">Rejoin</button></div>';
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
  function renderLookPickers() {
    ['join-look', 'hub-look'].forEach((id) => { if ($(id)) $(id).innerHTML = lookHtml(); });
    if ($('join-look-now') && S.look) $('join-look-now').innerHTML = PG.avatar({ name: $('join-name').value || '?', emoji: S.look.emoji, color: S.look.color });
  }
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
  $('join-name').addEventListener('input', () => renderLookPickers());
  $('btn-join').onclick = doJoin;
  function doJoin() {
    const code = $('join-code').value.trim().toUpperCase();
    const name = $('join-name').value.trim();
    $('join-error').textContent = '';
    if (code.length !== 4) { $('join-error').textContent = 'Enter the 4-letter room code.'; $('join-code').focus(); return; }
    if (!name) { $('join-error').textContent = 'Type your name.'; $('join-name').focus(); return; }
    store.set('pg:name', name);
    const saved = store.get('pg:player');
    socket.emit('room:join', { code, name, look: S.look, token: saved && saved.code === code ? saved.token : undefined });
  }

  // Join screen: warn when the room is already playing, before they commit to joining.
  let joinCheckTimer = null, joinCheckSeq = 0;
  function clearJoinPreview() {
    clearTimeout(joinCheckTimer);
    joinCheckSeq++;
    $('join-warn').classList.add('hidden');
    $('join-room').innerHTML = '';
  }
  function checkJoinRoom(returning = false) {
    const code = $('join-code').value.trim().toUpperCase();
    const warn = $('join-warn');
    const seq = ++joinCheckSeq;
    const current = () => seq === joinCheckSeq && $('view-join').classList.contains('active') && $('join-code').value.trim().toUpperCase() === code;
    if (code.length !== 4) { clearJoinPreview(); return; }
    fetch('/api/room/' + code).then((r) => r.json()).then((d) => {
      if (!current()) return;
      if (returning && !d.found) {
        $('join-error').textContent = 'That room is no longer open. Ask the host for the current 4-letter code.';
        $('join-code').focus();
        $('join-code').select();
        return;
      }
      const jg = d.gameId && S.byId[d.gameId];
      const draw = () => { $('join-room').innerHTML = HUB.joinRoomCard(d, jg ? artOf(jg.id) : '', jg); };
      draw();
      if (jg && PG.deferredGames) {
        prepareGameAssets(jg.id).then((ok) => {
          if (ok && current()) draw();
        });
      }
      if (!d.found || d.phase !== 'playing') { warn.classList.add('hidden'); return; }
      warn.textContent = (d.game || 'A game') + ' is already in progress' + (d.players ? ' (' + d.players + ' playing)' : '') + '. You\'ll join now and play from the next round.';
      warn.classList.remove('hidden');
    }).catch(() => {});
  }
  $('join-code').addEventListener('input', () => {
    clearJoinPreview();
    $('join-error').textContent = '';
    joinCheckTimer = setTimeout(checkJoinRoom, 300);
  });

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
    S.witsGuessReady = false;
    if (!S.code) return;
    clearTimeout(S.offlineTimer);
    S.offlineTimer = setTimeout(() => $('offline').classList.remove('hidden'), 1500);
  });
  socket.on('room:joined', (d) => {
    if (S.claimWait) { S.claimWait = false; closeSheet(); $('join-error').textContent = ''; }
    S.role = d.role; S.code = d.code; S.you = d.you; S.mode = d.mode; S.wasInRoom = true;
    S.lastEvent = Date.now();
    document.body.classList.toggle('is-tv', d.role === 'screen');
    SFX.setRole(d.role);
    syncSoundBtn();
    if (d.role === 'screen') store.set('pg:screen', { code: d.code, token: d.you.token, t: Date.now() });
    else {
      store.set('pg:player', { code: d.code, token: d.you.token, name: d.you.name, t: Date.now() });
      // A corrected code must also survive a refresh. Don't change host or test URLs.
      if (!IN_FRAME && (location.pathname === '/join' || params.has('room'))) history.replaceState(null, '', '/join?room=' + d.code);
    }
    $('tvl-qr').src = '/qr/' + d.code + '.svg';
  });
  socket.on('room:state', (r) => {
    const prevPhase = S.room && S.room.phase;
    const prevCount = S.room ? S.room.players.length : 0;
    if (S.role === 'screen') {
      if (r.players.length > prevCount && r.phase === 'lobby') SFX.play('join');
      if (prevPhase === 'lobby' && r.phase === 'playing') SFX.play('start');
      if (r.phase === 'lobby') { SFX.game(null); SFX.mood('lobby'); }
      SFX.preload(r.gameId); // fetch the picked game's own sounds while people join
      // Tonight's standings: a finished game (or more, after rematches) just went back to the lobby.
      const done = r.tonight ? r.tonight.games : 0;
      if (r.phase === 'playing' && prevPhase !== 'playing') S.doneAtStart = done;
      if (prevPhase === 'playing' && r.phase === 'lobby' && S.doneAtStart !== undefined && done > S.doneAtStart) S.showStandings = true;
      if (r.phase !== 'lobby') hideStandings();
    } else if (S.role === 'player') SFX.preload(r.gameId);
    S.room = r; S.mode = r.mode; S.lastEvent = Date.now();
    // TV gone: in a TV-mode room, phones get a banner while no screen is connected mid-game.
    $('tv-gone').classList.toggle('hidden', !(S.role === 'player' && r.mode === 'tv' && r.phase === 'playing' && r.screens === 0));
    PG.setLooks(r.players);
    applySkin();
    if (r.phase !== 'playing') {
      S.view = null; S.prevView = null; S.viewGame = null;
      S.witsGuessScope = null; S.witsGuessReady = false;
    }
    if (prevPhase !== r.phase) closeSheetIfStale();
    route();
    askClaims(r);
  });

  // ---------------------------------------------------------------- seat claims
  // Mid-game, a new phone that types an away player's name waits here until the host says it really is them
  // (their seat may hold a secret role). The phone that owns the seat gets back in by itself.
  socket.on('room:claimWait', ({ name }) => {
    S.claimWait = true;
    $('join-error').textContent = 'Waiting for the host to let you in as ' + name + '...';
    openSheet('<h3>' + esc(name) + '\'s seat is taken</h3><p class="muted" style="margin-bottom:18px">' + esc(name) + ' is in a game right now. If that is you on a new phone, the host can let you back in. Waiting for the host...</p>' +
      '<button class="btn btn-ghost btn-block" data-sheet="cancel">Cancel</button>', (v) => {
      if (v === 'cancel') { S.claimWait = false; $('join-error').textContent = ''; socket.emit('room:claimCancel'); }
    });
  });
  socket.on('room:claimDenied', ({ message }) => {
    if (!S.claimWait) return;
    S.claimWait = false; closeSheet();
    $('join-error').textContent = message || '';
  });
  S.claimAsked = {};
  function claimSheet(cl) {
    const seat = S.room && S.room.players.find((p) => p.id === cl.pid);
    S.claimOpen = cl.id;
    openSheet('<h3 data-claim-sheet>Is this really ' + esc(cl.name) + '?</h3><p class="muted" style="margin-bottom:18px">Someone on a new phone typed ' + esc(cl.name) + '\'s name. ' +
      'Their seat is in the game, so only say yes if it is ' + esc(cl.name) + ' (for example their phone died).</p>' +
      (seat ? '<div class="claim-who">' + PG.avatar(seat) + '<b>' + esc(cl.name) + '</b><span class="badge away">away</span></div>' : '') +
      '<button class="btn btn-primary btn-block" data-sheet="yes">Yes, let them back in</button>' +
      '<button class="btn btn-ghost btn-block" data-sheet="no-claim">No</button>', (v) => {
      if (v === 'yes' || v === 'no-claim') socket.emit('room:claimAnswer', { id: cl.id, ok: v === 'yes' });
    });
  }
  function askClaims(r) {
    const list = (r && r.claims) || [];
    // someone else (the TV or the host phone) already answered: take this question away
    if (S.claimOpen && !list.some((cl) => cl.id === S.claimOpen)) {
      if ($('sheet-root').querySelector('[data-claim-sheet]')) closeSheet();
      S.claimOpen = null;
    }
    if (!isController() || !list.length) return;
    const fresh = list.find((cl) => !S.claimAsked[cl.id]);
    if (!fresh || $('sheet-root').innerHTML) return; // never cover a sheet the host is using
    S.claimAsked[fresh.id] = true;
    claimSheet(fresh);
  }
  socket.on('game:view', ({ gameId, view, guessScope }) => {
    S.witsGuessScope = gameId === 'witsbets' ? guessScope || null : null;
    S.witsGuessReady = !!S.witsGuessScope;
    S.prevView = S.viewGame === gameId ? S.view : null;
    if (S.role === 'screen' && view) {
      SFX.game(gameId); // this game's own sound voice (sfx/<gameId>/...)
      // Game over: fx.js stages the standings (drumroll, a pop per row, then the fanfare). If it can't, play the fanfare now.
      if (S.prevView && view.phase === 'over' && S.prevView.phase !== 'over') setTimeout(() => { if (!document.body.classList.contains('fx-staging')) SFX.play('win'); }, 400);
      // Soft chime on a phase change (the game's own, else the shell's), unless the game plays its own sounds.
      else if (S.prevView && view.phase !== S.prevView.phase && !(PG.games[gameId] || {}).quietPhases) SFX.play('transition');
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
      // A mid-game theme change or an opt-in phase soundtrack (Werewolf dawn/dusk)
      // switches now. Otherwise keep the current song until it ends.
      const liveSig = gameId + ':' + liveDefs().map((d) => d.key + '=' + liveCurrent(d)).join(',');
      const themeChanged = S.liveSig && S.liveSig !== liveSig && S.liveSig.split(':')[0] === gameId;
      S.liveSig = liveSig;
      SFX.mood(view.phase === 'over' ? 'results' : mood, themeChanged || def.musicOnMoodChange === true);
      // A quiet looping room sound under the music, if the game names one (Werewolf nights).
      let bed = null;
      try { if (def.bed && view.phase !== 'over') bed = def.bed(view) || null; } catch (e) { /* none */ }
      SFX.bed(bed);
    }
    S.view = view; S.viewGame = gameId; S.lastEvent = Date.now();
    // Host nudge: the same person has been "up" for 60 s, so remind the host they can skip or wait.
    if (S.role === 'player' && isHost() && view && view.phase !== 'over' && view.phase !== 'lobby') {
      const who = [view.turn, view.turnTeam, view.current, view.presidentId, view.giverId].filter((x) => x !== undefined && x !== null);
      const key = view.phase + '|' + who.join('|');
      if (key !== S.nudgeKey) {
        S.nudgeKey = key; clearTimeout(S.nudgeTimer);
        if (who.length) S.nudgeTimer = setTimeout(() => { toast('Still waiting on this turn. You can skip or remove a stuck player from the ⋯ menu.'); if (navigator.vibrate) navigator.vibrate([30, 60, 30]); }, 60000);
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
  socket.on('room:resumeFailed', ({ code, role }) => {
    if (S.code && code && S.code !== code) return;
    const key = role === 'screen' ? 'pg:screen' : 'pg:player';
    const saved = store.get(key);
    if (!saved || saved.code === code) store.del(key);
    if (S.code) { toast('That room has closed.', true); leftRoom(); }
    else if (role === 'player' && $('view-join').classList.contains('active') && $('join-code').value === code) {
      clearJoinPreview();
      $('join-error').textContent = 'Could not restore your seat. Check the code and tap Play to join again.';
      checkJoinRoom(true);
    }
    renderRejoinCards();
  });
  // TV-only Music button stays reachable even before audio unlock or while muted.
  let soundTrackTimer;
  function showSoundTrack(np) {
    const title = $('sound-track');
    title.textContent = np ? np.title : '';
    title.classList.toggle('hidden', !np);
    $('sound-btn').classList.toggle('has-track', !!np);
    clearTimeout(soundTrackTimer);
    if (np) soundTrackTimer = setTimeout(() => showSoundTrack(null), 4500);
  }
  function syncSoundBtn() {
    const b = $('sound-btn'), muted = SFX.isMuted();
    b.classList.toggle('hidden', S.role !== 'screen');
    $('sound-icon').innerHTML = PG.icon(muted ? 'muted' : 'music');
    if (muted || S.role !== 'screen' || !SFX.nowPlaying()) showSoundTrack(null);
  }
  // Sound sheet (TV): on/off, volumes, music on/off for this game, now playing with Skip and
  // Remove, removed songs with Bring back, and the full song list.
  $('sound-btn').onclick = () => {
    if (S.role !== 'screen') return;
    if (soundSheetOpen) { closeSheet(); return; }
    SFX.unlock();
    const pct = (v) => Math.round(v * 100);
    const g = S.room && S.room.phase === 'playing' ? meta() : null;
    openSheet('<h3 id="snd-title">Sound</h3>' +
      '<label class="switch"><span><b>Sound on</b><div class="help" style="margin:2px 0 0">These settings apply to this TV, where the music plays.</div></span><input type="checkbox" id="snd-on"' + (SFX.isMuted() ? '' : ' checked') + '></label>' +
      '<label class="field" style="margin-top:12px"><span>Music</span><input type="range" class="range" id="snd-music" min="0" max="100" value="' + pct(SFX.musicVolume()) + '"></label>' +
      '<label class="field" style="margin-top:16px"><span>Sound effects</span><input type="range" class="range" id="snd-sfx" min="0" max="100" value="' + pct(SFX.sfxVolume()) + '"></label>' +
      (g ? '<label class="switch" style="margin-top:6px"><span><b>Music in ' + esc(g.name) + '</b><div class="help" style="margin:2px 0 0">Saved on this TV. The lobby keeps its music.</div></span><input type="checkbox" id="snd-game"' + (SFX.gameMusicOn(g.id) ? ' checked' : '') + '></label>' : '') +
      '<div id="snd-now"></div><div id="snd-removed"></div>' + songListHtml() +
      '<div class="sheet-foot"><button class="btn btn-primary btn-block" data-sheet="done">Done</button></div>', () => {});
    soundSheetOpen = true;
    $('sound-btn').setAttribute('aria-expanded', 'true');
    const dialog = $('snd-title').closest('[role="dialog"]');
    dialog.setAttribute('aria-labelledby', 'snd-title');
    dialog.setAttribute('aria-modal', 'true');
    dialog.tabIndex = -1;
    dialog.focus({ preventScroll: true });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(); return; }
      if (e.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button, input, summary')].filter((el) => !el.disabled && el.getClientRects().length);
      const target = e.shiftKey ? controls[controls.length - 1] : controls[0];
      const edge = e.shiftKey ? controls[0] : controls[controls.length - 1];
      if (target && (document.activeElement === dialog || document.activeElement === edge)) {
        e.preventDefault();
        target.focus();
      }
    });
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
    if ($('snd-game')) $('snd-game').onchange = (e) => { SFX.setGameMusic(g.id, e.target.checked); syncSoundBtn(); later(); };
    $('snd-on').onchange = (e) => { SFX.setMuted(!e.target.checked); syncSoundBtn(); if (e.target.checked) SFX.play('ding'); later(); };
    $('snd-music').oninput = (e) => SFX.setMusicVolume(e.target.value / 100);
    $('snd-sfx').oninput = (e) => SFX.setSfxVolume(e.target.value / 100);
    $('snd-sfx').onchange = () => SFX.play('ding');
  };
  const MOOD_NAMES = { lobby: 'Lobby', writing: 'Writing', chill: 'Chill', spy: 'Spy', quirky: 'Quirky', playful: 'Playful', dreamy: 'Dreamy', tense: 'Tense', island: 'Island', results: 'Game over',
    casino: 'Wits & Bets mix', gameshow: 'Quiz Night mix', frantic: 'Taboo mix', jungle: 'Chameleon mix', retro: 'Wavelength mix', cozy: 'Mind Match mix', casefile: 'Fibbage mix', tycoon: 'Monopoly mix',
    'mo-hawley': 'Hawley', 'mo-fargo': 'Fargo-Moorhead', 'mo-northpole': 'North Pole', 'mo-world': 'World Tour',
    'mo-companies': 'Big Companies', 'mo-space': 'Space Race', 'mo-lotr': 'Middle-earth', 'mo-starwars': 'Star Wars',
    'mo-parks': 'National Parks', 'mo-potter': 'Wizarding Edition', 'mo-golf': 'Golf Courses',
    'secret-mob': 'Secret Mob Boss', 'secret-pirates': 'Secret Kraken', 'secret-alien': 'Secret Alien', 'secret-vikings': 'Secret Packer', 'secret-vampire': 'Secret Vampire', 'secret-krampus': 'Secret Krampus', 'secret-zombie': 'Secret Zombie',
    'secret-west': 'Secret Outlaw', 'secret-dragon': 'Secret Dragon', 'secret-heroes': 'Secret Supervillain',
    'secret-pets': 'Secret Fat Cat', 'secret-ninja': 'Secret Ninja', 'secret-robots': 'Secret Robot', 'secret-egypt': 'Secret Mummy', 'secret-rome': 'Secret Tyrant', 'secret-witch': 'Secret Witch', 'catan-middle': 'Catan Middle-earth',
    'ww-classic-night': 'Werewolf night', 'ww-classic-day': 'Werewolf day', 'ww-lodge-night': 'Yeti Lodge night', 'ww-lodge-day': 'Yeti Lodge day',
    'ww-camp-night': 'Camp Slasher night', 'ww-camp-day': 'Camp Slasher day', 'ww-masque-night': 'Masquerade night', 'ww-masque-day': 'Masquerade day',
    'ww-farm-night': 'Wolf in Wool night', 'ww-farm-day': 'Wolf in Wool day' };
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
  // Briefly add the new track to the existing Music button. The button stays in place afterward.
  SFX.onTrack((np) => {
    if (S.role === 'screen' && !SFX.isMuted()) showSoundTrack(np);
  });
  function renderNowPlaying() {
    const el = $('snd-now');
    if (!el) return;
    const np = SFX.nowPlaying();
    el.innerHTML = np
      ? '<div class="snd-now"><span class="snd-eq" aria-hidden="true"><i></i><i></i><i></i></span><div class="grow"><small>NOW PLAYING' + (np.mood ? ' · ' + esc((MOOD_NAMES[np.mood] || np.mood).toUpperCase()) : '') + '</small><b>' + esc(np.title) + '</b></div>' +
        '<button class="btn btn-ghost btn-sm" data-snd="skip" title="Play another song">Skip ' + PG.icon('skip') + '</button></div>' +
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
    S.witsGuessScope = null; S.witsGuessReady = false;
    document.body.classList.remove('is-tv');
    applySkin();
    SFX.mood(null);
    SFX.setRole(null);
    syncSoundBtn();
    closeSheet();
    $('tv-gone').classList.add('hidden');
    if (wasScreen) { renderHub(); show('view-hub'); }
    else { clearJoinPreview(); $('join-code').value = ''; $('join-error').textContent = msg || ''; show('view-join'); }
  }
  function closeSheetIfStale() { if ($('sheet-root').innerHTML) closeSheet(); }

  // ---------------------------------------------------------------- routing
  const gameAssets = new Map();
  function prepareGameAssets(gameId, retry = false) {
    if (!PG.deferredGames || !gameId) return Promise.resolve(true);
    const entry = gameAssets.get(gameId);
    if (entry && (!retry || entry.phase !== 'error')) return entry.promise;
    const current = { phase: 'loading' };
    gameAssets.set(gameId, current);
    current.promise = PG.loadGame(gameId).then(
      () => { current.phase = 'ready'; return true; },
      () => { current.phase = 'error'; return false; }
    ).then((ok) => {
      if (S.room?.gameId === gameId) { applySkin(); route(); }
      return ok;
    });
    return current.promise;
  }
  function route() {
    if (!S.room || !S.code) return;
    prepareGameAssets(S.room.gameId);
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
      if (isThemedLook(s) && !isThemedSkin(S.room.skin)) return false;
      if (isCribbageTableLook(s) && S.room.skin === 'clean') return false;
      if (s.type === 'words') return !!String(v[s.key] || '').trim();
      const cur = v[s.key];
      const changed = Array.isArray(cur)
        ? JSON.stringify(cur.map(String)) !== JSON.stringify((s.default || []).map(String))
        : String(cur) !== String(s.default);
      return s.tv || changed;
    }).slice(0, max || 4);
    return pick.map((s) => '<span class="chip ' + (cls || '') + '">' + esc(s.short || s.label) + ': <b>' + esc(shortLabel(settingLabel(s, v[s.key]))) + '</b></span>').join('');
  }
  // A chip shows only the head of a long option name: "Auto (1 for 5-6, ...)" -> "Auto", "Full · pieces walk" -> "Full".
  function shortLabel(t) {
    t = String(t);
    const cut = t.search(/ \(| · | - |: /);
    return cut > 1 ? t.slice(0, cut) : t;
  }
  // A row of chips never shows half a chip: drop chips from the end until the row fits.
  function fitChips(row) {
    if (!row || !row.clientWidth) return;
    const chips = [...row.children];
    chips.forEach((c) => { c.hidden = false; });
    for (let i = chips.length - 1; i > 0 && row.scrollWidth > row.clientWidth + 1; i--) chips[i].hidden = true;
  }

  // ---------------------------------------------------------------- TV lobby
  function renderTvLobby() {
    const g = meta();
    const skinName = (SKINS.find((k) => k.id === S.room.skin) || SKINS[1]).name;
    PG.render($('tvl-game'), g
      ? '<div class="mini-art" style="--g:' + g.color + '">' + artOf(g.id) + '</div><div class="tvl-title"><h1>' + esc(g.name) + '</h1><p>' + esc(g.tagline) + '</p></div>' + favStarHtml(g)
      : '<div><h1>Pick a game</h1><p>Click Pick a game below, or pick one on the host phone.</p></div>');
    PG.render($('tvl-how'), g && (g.howTo || []).length
      ? '<div class="tvl-how-h"><b>' + esc(HOW_TITLE[g.id] || 'How to play') + '</b><span class="tvl-dots"></span></div><ol>' + g.howTo.map((t, i) => '<li data-n="' + (i + 1) + '">' + esc(t) + '</li>').join('') + '</ol>'
      : '');
    $('tvl-how').classList.toggle('hidden', !(g && (g.howTo || []).length));
    PG.render($('tvl-chips'), g ? '<span class="chip">Look: <b>' + esc(skinName) + (S.room.board3d && g.board3d ? ' 3D' : '') + '</b></span>' + settingsChips('', 3) : '');
    $('tvl-url').textContent = S.joinHost + '/join';
    if ($('tvl-code').dataset.code !== S.room.code) {
      $('tvl-code').dataset.code = S.room.code;
      $('tvl-code').innerHTML = S.room.code.split('').map((c) => '<span>' + c + '</span>').join('');
    }
    const players = S.room.players;
    const seats = HUB.emptySeats(players.length, g, 16);
    const seatN = (seats.match(/seat-empty/g) || []).length;
    $('view-tv-lobby').style.setProperty('--pn', Math.max(6, players.length + seatN));
    $('tvl-count').innerHTML = '<b>Players</b> <span>' + esc(HUB.countText(players.length, g)) + '</span>' + (players.length ? '' : '<em>First one in is the host</em>');
    PG.render($('tvl-seats'), seats);
    if (!players.length) {
      $('tvl-players').innerHTML = '';
    } else {
      PG.renderKeyed($('tvl-players'), players, (p) => p.id, (p) =>
        '<div class="tvl-player" data-player="' + p.id + '">' + PG.avatar(p, { crown: p.isHost }) +
        '<div class="pname">' + esc(p.name) + '</div><div class="pwins">' + (p.wins ? PG.icon('star') + ' ' + p.wins : (p.connected ? '' : 'away')) + '</div></div>');
    }
    renderTvTonight();
    renderBigQr();
    if (S.showStandings) { S.showStandings = false; showStandings(); }
    const st = lobbyStatus();
    $('tvl-status').textContent = st.text;
    $('tvl-status').classList.toggle('ok', st.ok);
    $('tvl-change').textContent = g ? 'Change game' : 'Pick a game';
    $('tvl-start').disabled = !st.ok;
    $('tvl-start').textContent = 'START';
    requestAnimationFrame(() => { fitChips($('tvl-chips')); fitHow(); });
  }
  // Each game's own name for its rules card on the TV lobby.
  const HOW_TITLE = {
    quiplash: 'How the show works', fibbage: 'Case briefing', codenames: 'Mission briefing', chameleon: 'How to catch the Chameleon',
    wavelength: 'How to tune in', justone: 'How to match minds', taboo: 'House rules', quiznight: 'Tonight\'s format',
    witsbets: 'House rules', secret: 'Top secret briefing', werewolf: 'How the night works', cribbage: 'Table rules',
    holdem: 'Table rules', president: 'Table rules', colonists: 'How to settle the island', monopoly: 'How to play'
  };
  // How to play on the TV: every step, never one cut in half. All steps at the biggest size that fits
  // (2.7u down to 2.1u). When they do not all fit, the steps go in pages that turn by themselves,
  // with dots that show which page is up.
  const HOW = { key: '', page: 0, pages: [], sizes: [] };
  function fitHow() {
    const box = $('tvl-how'); const ol = box && box.querySelector('ol');
    if (!ol || !box.clientHeight) return;
    const steps = [...ol.children];
    const dots = box.querySelector('.tvl-dots');
    const key = (S.room && S.room.gameId) + ':' + steps.length + ':' + box.clientWidth + 'x' + box.clientHeight;
    const show = (idx) => steps.forEach((li, i) => { li.hidden = !idx.includes(i); });
    const fits = () => box.scrollHeight <= box.clientHeight + 1;
    const size = (k) => box.style.setProperty('--how-fs', 'calc(var(--u) * ' + k + ')');
    box.classList.remove('paged'); dots.innerHTML = '';
    show(steps.map((_, i) => i));
    for (let k = 2.7; k >= 2.1; k = Math.round((k - 0.1) * 10) / 10) {
      size(k);
      if (fits()) { HOW.pages = []; HOW.key = key; return; }
    }
    box.classList.add('paged');
    dots.innerHTML = '<i></i>';
    // Fewest pages wins; on a tie the bigger text wins (2.6u down to 2u). A step too long to fit
    // alone at that size gets a page of its own, in the biggest size that fits it.
    const group = () => {
      const out = []; let cur = [];
      const close = () => { if (cur.length) out.push(cur); cur = []; };
      for (let i = 0; i < steps.length; i++) {
        show(cur.concat(i));
        if (fits()) { cur.push(i); continue; }
        close(); show([i]);
        if (fits()) cur = [i]; else out.push([i]);
      }
      close();
      return out;
    };
    let pages = null, best = 2;
    for (let k = 2.6; k >= 2; k = Math.round((k - 0.1) * 10) / 10) {
      size(k);
      const g = group();
      if (!pages || g.length < pages.length) { pages = g; best = k; }
    }
    const sizes = pages.map((pg) => {
      show(pg);
      for (let k = best; k >= 1.4; k = Math.round((k - 0.1) * 10) / 10) { size(k); if (fits()) return k; }
      return 1.4;
    });
    if (HOW.key.split(':')[0] !== key.split(':')[0]) HOW.page = 0;
    HOW.key = key; HOW.pages = pages; HOW.sizes = sizes;
    showHowPage(false);
  }
  function showHowPage(turn) {
    const box = $('tvl-how'); const ol = box && box.querySelector('ol');
    if (!ol || !HOW.pages.length) return;
    const steps = [...ol.children];
    const p = HOW.page % HOW.pages.length;
    box.style.setProperty('--how-fs', 'calc(var(--u) * ' + HOW.sizes[p] + ')');
    steps.forEach((li, i) => { li.hidden = !HOW.pages[p].includes(i); });
    const dots = box.querySelector('.tvl-dots');
    dots.innerHTML = HOW.pages.map((_, i) => '<i class="' + (i === p ? 'on' : '') + '"></i>').join('');
    if (turn) { ol.classList.remove('turn'); void ol.offsetWidth; ol.classList.add('turn'); }
  }
  setInterval(() => {
    if (!S.room || S.room.phase !== 'lobby' || S.role !== 'screen' || HOW.pages.length < 2) return;
    HOW.page++; showHowPage(true);
  }, 8000);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.room) fitHow(); });
  window.addEventListener('resize', () => { if (S.room && $('view-tv-lobby') && $('view-tv-lobby').offsetParent !== null) fitHow(); });
  $('tvl-game').addEventListener('click', (e) => { const fav = e.target.closest('.fav-star'); if (fav) toggleFav(fav.dataset.game); });
  // Big join QR, full screen on the TV. The TV or the host phone opens it (room.bigQr); a click anywhere closes it.
  function renderBigQr() {
    const on = !!(S.room && S.room.bigQr && S.room.phase === 'lobby');
    const el = $('qr-stage');
    if (on && el.dataset.code !== S.room.code) { el.dataset.code = S.room.code; el.innerHTML = HUB.bigQr(S.room.code, S.joinHost); }
    el.classList.toggle('hidden', !on);
    $('view-tv-lobby').classList.toggle('qrs-on', on);
  }
  const setBigQr = (on) => socket.emit('room:bigQr', { on });
  $('tvl-bigqr').onclick = () => setBigQr(true);
  document.querySelector('#tvl-joincard .qr-box').addEventListener('click', () => setBigQr(true));
  $('qr-stage').addEventListener('click', () => setBigQr(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.role === 'screen' && S.room && S.room.bigQr) setBigQr(false); });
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
      '<div class="tn-head"><b>' + PG.icon('trophy') + ' Tonight</b><span>' + PG.plural(d.games, 'game') + ' · ' + esc(leadText(d)) + '</span></div>' +
      '<div class="tn-rows' + (many ? ' two' : '') + '">' + shown.map((r) =>
        '<div class="tn-row' + (r.rank === 1 && r.wins > 0 ? ' lead' : '') + '"><span class="' + rankCls(r) + '">' + r.rank + '</span>' + PG.avatar(r.p) +
        '<span class="tn-name">' + esc(r.p.name) + '</span>' + (many ? '' : '<span class="tn-played">' + PG.plural(r.played, 'game') + '</span>') +
        '<span class="tn-wins">' + PG.icon('star') + ' ' + r.wins + '</span></div>').join('') +
        (more ? '<div class="tn-row tn-more">+' + more + ' more</div>' : '') + '</div>' +
      '<div class="tn-last">' + d.lastByGame.slice(0, 2).map((h) => '<div><b>' + esc(h.name) + '</b> <span>' + esc(wonText(h)) + '</span></div>').join('') + '</div>');
  }
  function phoneTonightHtml() {
    const d = tonightData();
    if (!d) return '';
    return '<details class="howto tn-fold"' + (S.room.mode === 'phones' ? ' open' : '') + '><summary>' + PG.icon('trophy') + ' Tonight <span>' + PG.plural(d.games, 'game') + ' · ' + esc(leadText(d)) + '</span></summary>' +
      '<div class="tn-prows">' + d.rows.map((r) => '<div class="tn-prow"><span class="' + rankCls(r) + '">' + r.rank + '</span>' + PG.avatar(r.p) +
        '<span class="tn-name">' + esc(r.p.name) + (S.you && r.p.id === S.you.id ? ' <span class="dim">(you)</span>' : '') + '</span><span class="tn-played">' + PG.plural(r.played, 'game') + '</span><span class="tn-wins">' + PG.icon('star') + ' ' + r.wins + '</span></div>').join('') + '</div>' +
      '<div class="tn-last">' + d.lastByGame.slice(0, 4).map((h) => '<div><b>' + esc(h.name) + '</b> <span>' + esc(wonText(h)) + '</span></div>').join('') + '</div></details>';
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
        '<span class="tn-name">' + esc(r.p.name) + '</span><span class="tn-played">' + PG.plural(r.played, 'game') + '</span><span class="tn-wins">' + PG.icon('star') + ' ' + r.wins + '</span></div>').join('') + '</div>' +
      '<div class="tn-side">' +
        (h ? '<div class="tn-just"><small>Just played</small><b>' + esc(h.name) + '</b><span>' + esc(wonText(h, 4)) + '</span></div>' : '') +
        (others.length ? '<div class="tn-just tn-others"><small>Last winners</small>' + others.map((x) => '<div><b>' + esc(x.name) + '</b> <span>' + esc(wonText(x)) + '</span></div>').join('') + '</div>' : '') +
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
    const parts = HUB.phoneLobby({
      me, isHost: isHost(), game: g, art: g ? artOf(g.id) : '', fav: g && isFav(g.id), chips: settingsChips('', 2), status: lobbyStatus(),
      mode: S.room.mode, code: S.room.code, joinHost: S.joinHost, players: S.room.players, youId: S.you && S.you.id,
      canTap: isController(), hostName: hostName(), bigQr: !!S.room.bigQr
    });
    PG.render($('pl-hero'), parts.hero);
    PG.render($('pl-game'), parts.game);
    PG.render($('pl-host'), parts.host);
    PG.render($('pl-qr'), parts.qr);
    PG.render($('pl-tonight'), phoneTonightHtml());
    $('pl-count').textContent = parts.count;
    PG.renderKeyed($('pl-players'), S.room.players, (p) => p.id, parts.player);
    PG.render($('pl-seats'), parts.seats);
  }
  $('pl-room').addEventListener('click', () => { if (S.room) openSheet(HUB.inviteSheet(S.room.code, S.joinHost), () => {}); });
  $('pl-game').addEventListener('click', (e) => { const fav = e.target.closest('.fav-star'); if (fav) toggleFav(fav.dataset.game); });
  $('pl-game').addEventListener('click', (e) => {
    const g = meta();
    if (e.target.closest('#pl-how') && g) openSheet('<h3>How to play ' + esc(g.name) + '</h3><ol class="howto-list">' + (g.howTo || []).map((t) => '<li>' + esc(t) + '</li>').join('') + '</ol><button class="btn btn-ghost btn-block" style="margin-top:16px" data-sheet="no">Got it</button>', () => {});
  });
  $('pl-hero').addEventListener('click', (e) => { if (e.target.closest('#pl-me') && S.room && S.room.phase === 'lobby') openLookSheet(); });
  $('pl-host').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'pl-start') socket.emit('room:start');
    if (b.id === 'pl-settings') openSettings();
    if (b.id === 'pl-change') openGamePicker();
    if (b.id === 'pl-bigqr') socket.emit('room:bigQr', { on: !S.room.bigQr });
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
      (p.isHost || (S.room.test && p.botMade) ? '' : '<button class="btn btn-primary btn-block" data-sheet="host">' + PG.icon('crown') + ' Make host</button>') +
      '<button class="btn btn-red btn-block" data-sheet="kick">Remove from room</button>' +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>', (v) => {
      if (v === 'host') socket.emit('room:setHost', { playerId: pid });
      if (v === 'kick') confirmSheet('Remove ' + p.name + '?', S.room.phase === 'playing' ? 'They will lose their spot in this game.' : '', 'Remove', 'btn-red', () => socket.emit('room:kick', { playerId: pid }));
    });
  }
  // In-game (and lobby) host tool: pick a player to remove. The sheet lists
  // everyone but you; tapping one asks to confirm, then emits room:kick.
  // Host: skip the turn of a player the game is stuck on (locked phone). Away players are listed first.
  function openSkipPlayer() {
    if (!isController() || !S.room) return;
    const list = S.room.players.slice().sort((a, b) => (a.connected ? 1 : 0) - (b.connected ? 1 : 0));
    openSheet('<h3>Skip a stuck player</h3><p class="muted" style="margin-bottom:14px">Skips their turn or counts them as done, if the game is waiting on them. They keep their seat.</p>' +
      list.map((p) => '<button class="btn btn-ghost btn-block" data-sheet="sk:' + p.id + '" style="text-align:left">' + PG.avatar(p) + '<span style="margin-left:8px">' + esc(p.name) + '</span>' + (p.connected ? '' : ' <span class="badge away">away</span>') + '</button>').join('') +
      '<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>', (v) => {
      if (v && v.indexOf('sk:') === 0) socket.emit('room:skipTurn', { playerId: v.slice(3) });
    });
  }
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
  function openGamePicker() {
    if (!isController()) return;
    // Same sections as the home page. Each game says if it fits the players in the room right now.
    const n = S.room.players.length;
    openSheet('<h3>Pick a game</h3><p class="muted pick-sub">' + PG.plural(n, 'player') + ' in the room.</p>' +
      HUB.picker({ games: S.games, sections: S.sections, favs: favIds(), n, current: S.room.gameId, artOf }) +
      '<button class="btn btn-ghost btn-block" style="margin-top:14px" data-sheet="no">Close</button>', (v) => {
      if (S.byId[v]) socket.emit('room:choose', { gameId: v });
    });
  }
  function settingField(s, v) {
    const id = 'set-' + s.key;
    if (s.type === 'toggle') return '<label class="switch"><span><b>' + esc(s.label) + '</b>' + (s.help ? '<div class="help" style="margin:2px 0 0">' + esc(s.help) + '</div>' : '') + '</span><input type="checkbox" id="' + id + '" data-set="' + s.key + '"' + (v ? ' checked' : '') + '></label>';
    if (s.type === 'select') return '<label class="field"><span>' + esc(s.label) + '</span><select class="input" id="' + id + '" data-set="' + s.key + '">' +
      shownOpts(s, v).map((o) => '<option value="' + esc(o.value) + '"' + (String(o.value) === String(v) ? ' selected' : '') + '>' + esc(o.label) + '</option>').join('') + '</select>' + (s.help ? '<div class="help">' + esc(s.help) + '</div>' : '') + '</label>';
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
    justone: ['mode', 'difficulty'],
    monopoly: ['theme', 'motion', 'length']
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
      ? 'No ' + cfg.unit + ' yet, so ' + cfg.fill + ' will be used instead.'
      : 'Only ' + n + ' of ' + need + ' ' + cfg.unit + ', so ' + cfg.fill + ' will be mixed in.';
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
    // The game's theme (any setting that can change mid-game) comes first, as tiles, then the screen style.
    const themed = g.settings.filter((s) => s.live && s.type === 'select');
    const rest = g.settings.filter((s) => !themed.includes(s));
    const prim = rest.filter(isPrimary);
    const adv = rest.filter((s) => !isPrimary(s));
    const cur = (d) => (S.room.settings[d.key] === undefined ? d.default : S.room.settings[d.key]);
    openSheet('<h3>' + esc(g.name) + ' settings</h3>' +
      '<div class="field"><span>Style</span></div>' + lookPickerHtml() +
      themed.map((d) => lookSettingHtml(d, cur(d), 'tile')).join('') +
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
    // In a game, the theme (and the screen style) comes first, so the host finds it.
    const inGameHost = kind === 'tv-game' || (kind === 'phone-game' && isHost());
    if (inGameHost && liveDefs().length) items.push('<button class="btn btn-primary btn-block" data-sheet="gameset">' + PG.icon('looks') + ' ' + esc(gameSetTitle()) + '</button>');
    if ((kind === 'tv-game' || (kind === 'phone-game' && isHost())) && S.room) {
      (S.room.claims || []).forEach((cl) => items.push('<button class="btn btn-primary btn-block" data-sheet="claim:' + cl.id + '">Let ' + esc(cl.name) + ' back in?</button>'));
      const sk = S.room.skip || {};
      if (sk.player) items.push('<button class="btn btn-ghost btn-block" data-sheet="skip">' + PG.icon('skip') + ' Skip a stuck player\u2026</button>');
      else if (sk.step) items.push('<button class="btn btn-ghost btn-block" data-sheet="skipstep">' + PG.icon('skip') + ' Skip this step</button>');
    }
    if (kind === 'tv-game' || (kind === 'phone-game' && isHost())) {
      items.push('<button class="btn btn-ghost btn-block" data-sheet="lobby">Back to lobby</button>');
      items.push('<button class="btn btn-ghost btn-block" data-sheet="restart">Restart this game</button>');
      items.push('<button class="btn btn-ghost btn-block" data-sheet="players">' + PG.icon('players') + ' Remove a player\u2026</button>');
    }
    // The screen style alone (in a game with a theme, it is in the settings sheet above).
    if (kind === 'tv' || (kind === 'phone' && isHost()) || (inGameHost && !liveDefs().length)) items.push('<button class="btn btn-ghost btn-block" data-sheet="look">' + PG.icon('looks') + ' Change look</button>');
    if (kind === 'tv' || kind === 'tv-game') items.push('<button class="btn btn-ghost btn-block" data-sheet="full">Full screen</button>');
    if (kind === 'phone' || kind === 'phone-game') items.push('<button class="btn btn-red btn-block" data-sheet="leave">Leave room</button>');
    if (kind === 'tv' || kind === 'tv-game') items.push('<button class="btn btn-red btn-block" data-sheet="close">Close room on this screen</button>');
    items.push('<button class="btn btn-ghost btn-block" data-sheet="no">Cancel</button>');
    openSheet('<h3>Room ' + esc(S.code || '') + '</h3>' + items.join(''), (v) => {
      if (v === 'lobby') confirmSheet('Back to the lobby?', S.view && S.view.phase === 'over' ? '' : 'This game ends for everyone. Scores from this game are lost.', 'Back to lobby', 'btn-primary', () => socket.emit('room:lobby'));
      if (v === 'players') openRemovePlayer();
      if (v === 'skip') openSkipPlayer();
      if (v === 'skipstep') confirmSheet('Skip this step?', 'Use this when someone is stuck or their phone is away.', 'Skip', 'btn-primary', () => socket.emit('game:action', { type: 'forceSkip' }));
      if (v && v.indexOf('claim:') === 0) { const cl = (S.room.claims || []).find((x) => x.id === v.slice(6)); if (cl) claimSheet(cl); }
      if (v && v.indexOf('live:') === 0) openLiveSheet(v.slice(5));
      if (v === 'gameset') openGameSettings();
      if (v === 'look') openSheet('<h3>Look</h3>' + lookPickerHtml() + '<button class="btn btn-primary btn-block" style="margin-top:18px" data-sheet="done">Done</button>', () => {});
      if (v === 'restart') confirmSheet('Restart the game?', 'Everyone starts over with the same settings.', 'Restart', 'btn-primary', () => socket.emit('room:restart'));
      if (v === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
      if (v === 'leave') confirmSheet('Leave the room?', S.room && S.room.phase === 'playing' ? 'You will give up your spot in this game.' : 'You can join again with the code.', 'Leave', 'btn-red', () => socket.emit('room:leave'));
      if (v === 'close') confirmSheet('Close the room on this screen?', 'Phones stay in the room. You can start a new game from the hub.', 'Close', 'btn-red', () => socket.emit('room:leave'));
    });
  });

  // ---------------------------------------------------------------- live settings (theme mid-game)
  // A game setting marked `live: true` (its look, theme or table) can change during a game. The TV menu
  // and the host phone menu list each one; a tap switches it for everyone at once (server room:live),
  // so the TV behind the sheet is the preview. The sheet stays open until Done.
  function liveDefs() {
    const g = meta();
    return S.room && S.room.phase === 'playing' && g ? (g.settings || []).filter((d) => d.live && d.type === 'select') : [];
  }
  // A game's own "Look" setting is shown as its Theme, so it is not mixed up with the screen style (Themed, Clean, Party).
  const setLabel = (d) => (d.label === 'Look' ? 'Theme' : d.label);
  function liveTitle(d) { const g = meta(); return (g ? g.name + ' ' : '') + setLabel(d).toLowerCase(); }
  function gameSetTitle() {
    const d = liveDefs();
    if (d.length && d.every((setting) => (isThemedLook(setting) && !isThemedSkin(S.room.skin)) ||
      (isCribbageTableLook(setting) && S.room.skin === 'clean'))) return 'Style';
    return d.length === 1 ? setLabel(d[0]) + ' and style' : 'Theme and style';
  }
  function syncThemedLookPickers(skin) {
    const shown = isThemedSkin(skin);
    $('sheet-root').querySelectorAll('[data-cribbage-table-look]').forEach((el) => { el.hidden = skin === 'clean'; });
    $('sheet-root').querySelectorAll('[data-themed-look]').forEach((el) => { el.hidden = !shown; });
    $('sheet-root').querySelectorAll('[data-themed-look-help]').forEach((el) => { el.hidden = shown; });
    $('sheet-root').querySelectorAll('[data-clean-picker]').forEach((el) => { el.hidden = skin !== 'clean' || !CLEAN_APPEARANCE_GAMES.has(S.room?.gameId); });
    $('sheet-root').querySelectorAll('button[data-clean-appearance]').forEach((el) => {
      const selected = el.dataset.cleanAppearance === (S.room?.cleanAppearance || 'light');
      el.classList.toggle('on', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    $('sheet-root').querySelectorAll('[data-party-look-picker]').forEach((el) => { el.hidden = skin !== 'party'; });
    $('sheet-root').querySelectorAll('[data-party-look]').forEach((el) => {
      const selected = (el.dataset.partyLook === 'approved') === !!(S.room && S.room.partyLook);
      el.classList.toggle('on', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
  }
  function lookSettingHtml(d, cur, attr) {
    const field = '<div class="field" style="margin-top:16px"><span>' + esc(setLabel(d)) + '</span></div>' + tilesHtml(d, cur, attr) +
      (attr === 'tile' && d.help && d.options.some((o) => o.startOnly) ? '<p class="help" style="margin-top:8px">' + esc(d.help) + '</p>' : '');
    if (isCribbageTableLook(d)) return '<div data-cribbage-table-look' + (S.room.skin === 'clean' ? ' hidden' : '') + '>' + field + '</div>';
    if (!isThemedLook(d)) return field;
    const shown = isThemedSkin(S.room.skin);
    return '<div data-themed-look' + (shown ? '' : ' hidden') + '>' + field + '</div>' +
      '<p class="help" data-themed-look-help style="margin-top:12px"' + (shown ? ' hidden' : '') + '>Choose Themed to use a game theme. Your choice is saved.</p>';
  }
  // Options marked hidden (themes kept on file but taken out of the pickers, Dec 15) only show while picked.
  function shownOpts(d, cur) { return d.options.filter((o) => !o.hidden || String(o.value) === String(cur)); }
  // A setting's options as tiles. attr: 'live' (mid-game, room:live) or 'tile' (lobby, room:settings).
  function tilesHtml(d, cur, attr) {
    return '<div class="live-pick">' + shownOpts(d, cur).filter((o) => attr !== 'live' || !o.startOnly).map((o) => '<button type="button" class="live-opt' + (String(o.value) === String(cur) ? ' on' : '') + '" data-' + attr + '="' + esc(d.key) + '" data-val="' + esc(String(o.value)) + '">' + esc(o.label) + '</button>').join('') + '</div>';
  }
  // In a game: the host's settings sheet (from the Theme and style button or the ⋯ menu). Every setting that can change
  // mid-game, then the screen style. Each tap changes every screen right away.
  function openGameSettings() {
    const defs = liveDefs(), g = meta();
    if (!defs.length || !isController()) return;
    openSheet('<h3>' + esc(g ? g.name + ' settings' : 'Settings') + '</h3><p class="help" style="margin:-6px 0 12px">Tap one. Every screen changes right away, so you can try a few.</p>' +
      '<div class="field"><span>Style</span></div>' + lookPickerHtml() +
      defs.map((d) => lookSettingHtml(d, liveCurrent(d), 'live')).join('') +
      '<div class="sheet-foot"><button class="btn btn-primary btn-block" data-sheet="done">Done</button></div>', () => {});
  }
  function liveCurrent(d) {
    const v = (S.room && S.room.settings || {})[d.key];
    // Start-only modes stay in the lobby preference. Highlight the board actually in play.
    if (d.options.some((o) => o.startOnly && o.value === v) && S.viewGame === S.room?.gameId) return S.view?.[d.key]?.id ?? d.default;
    return v === undefined ? d.default : v;
  }
  function openLiveSheet(key) {
    const d = liveDefs().find((x) => x.key === key);
    if (!d) return;
    if ((isThemedLook(d) && !isThemedSkin(S.room.skin)) || (isCribbageTableLook(d) && S.room.skin === 'clean')) {
      openGameSettings(); return;
    }
    const cur = liveCurrent(d);
    openSheet('<h3>' + esc(liveTitle(d)) + '</h3><p class="help" style="margin:-6px 0 12px">Tap one. Every screen changes right away, so you can try a few.</p>' +
      tilesHtml(d, cur, 'live') +
      '<button class="btn btn-primary btn-block" style="margin-top:16px" data-sheet="done">Done</button>', () => {});
  }
  document.addEventListener('click', (e) => { if (e.target.closest('#pg-theme')) openGameSettings(); });
  // Lobby settings: a theme tile saves the setting like any other field.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tile]');
    if (!b || !S.room || !isController()) return;
    socket.emit('room:settings', { values: { [b.dataset.tile]: b.dataset.val } });
    b.parentElement.querySelectorAll('.live-opt').forEach((x) => x.classList.toggle('on', x === b));
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-live]');
    if (!b || !S.room || !isController()) return;
    socket.emit('room:live', { key: b.dataset.live, value: b.dataset.val });
    b.parentElement.querySelectorAll('.live-opt').forEach((x) => x.classList.toggle('on', x === b));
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
      witsGuessScope: S.witsGuessScope,
      submitWitsGuess: (attempt, done) => {
        if (!socket.connected || !S.witsGuessReady) {
          done({ status: 'offline', message: 'Reconnecting. Your number is still here; try again once connected.' });
          return;
        }
        if (S.role !== 'player' || S.room?.gameId !== 'witsbets' || !attempt.scope || attempt.scope !== S.witsGuessScope) {
          done({ status: 'expired', message: 'That question is no longer open.' });
          return;
        }
        socket.timeout(4500).emit('wits:guess', attempt, (err, result) => {
          if (err || !result) done({ status: 'unconfirmed', message: 'Couldn’t confirm your guess. Tap Retry to check it.' });
          else done(result);
        });
      },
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
      // The host's theme button sits next to the menu, so the theme is one tap away during the game.
      $('pg-theme').classList.toggle('hidden', !(isHost() && liveDefs().length));
    }
    const assets = gameAssets.get(gid)?.phase;
    if (assets === 'error') {
      PG.render(el, '<div class="panel center"><p role="alert">Could not load the game. You are still in the room.</p>' +
        '<button type="button" class="btn btn-primary" data-game-load-retry>Try again</button></div>');
      return;
    }
    if (assets === 'loading' || !def || !S.view || S.viewGame !== gid) {
      PG.render(el, '<div class="center muted" role="status" style="padding:60px 0;font-weight:700">Loading' + '<span class="dots"></span></div>');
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
      if (e.target.closest('[data-game-load-retry]') && S.room?.gameId) {
        prepareGameAssets(S.room.gameId, true);
        route();
        return;
      }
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
    S.games = d.games; S.sections = d.sections || [{ id: 'party', name: 'Games', blurb: '' }]; S.comingSoon = d.comingSoon; S.emojis = d.emojis || []; S.colors = d.colors || [];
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
