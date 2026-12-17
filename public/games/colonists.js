// Catan screens (internal id 'colonists'). TV = the island, player panels, dice, trades and the story so far.
// Phone = your hand, your moves, trades and counter offers, and the board whenever you need to tap a spot.
(function () {
  const esc = PG.esc;
  const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const ICON = { wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛰️' };
  const LABEL = { wood: 'Wood', brick: 'Brick', sheep: 'Sheep', wheat: 'Wheat', ore: 'Ore' };
  // Themes (Lake Country, Pirate Islands, ...) rename the resources and the robber and recolor the land.
  // The server sends view.theme; applyTheme() swaps the names and icons used everywhere on this screen.
  const BASE_ICON = Object.assign({}, ICON), BASE_LABEL = Object.assign({}, LABEL);
  let THEME = 'classic', ROB = 'robber', ROB_ICON = '🦹', DESERT = 'Desert';
  const THEME_TILES = { // [light, dark] for the 2D tiles; every tile in a theme has its own clearly different colour
    lakes: { wood: ['#2f6a3c', '#173a20'], brick: ['#dca29c', '#a8706a'], sheep: ['#8ccc5a', '#58962e'], wheat: ['#ecd05a', '#b89a30'], ore: ['#b8664a', '#7a3c2c'], desert: ['#5a9fd8', '#2a6aa8'] },
    pirate: { wood: ['#57b04a', '#2f7a2a'], brick: ['#c0703e', '#86441e'], sheep: ['#ec8cb4', '#c0507e'], wheat: ['#f6e050', '#ccae22'], ore: ['#a09890', '#68605a'], desert: ['#f4e4b0', '#d8bc7a'] },
    frozen: { wood: ['#3f7050', '#1e4230'], brick: ['#8ad8f4', '#44aed8'], sheep: ['#cfb488', '#987a4a'], wheat: ['#5a84c8', '#2a4a88'], ore: ['#6a707a', '#3a3e46'], desert: ['#ffffff', '#d4e6f0'] },
    space: { wood: ['#d4f0fc', '#94cae4'], brick: ['#cc5c3a', '#8a3420'], sheep: ['#52b872', '#2a7a44'], wheat: ['#f2c04a', '#c08a1a'], ore: ['#7a72a0', '#4a4468'], desert: ['#bcb8b2', '#88847e'] },
    candy: { wood: ['#94e6bc', '#4ab884'], brick: ['#c8844a', '#8a4e22'], sheep: ['#fab8d8', '#e07aaa'], wheat: ['#fff08a', '#f2c83a'], ore: ['#84caf6', '#3a92d6'], desert: ['#7a4426', '#4a2410'] },
    dino: { wood: ['#33783a', '#173e1a'], brick: ['#dc7a40', '#a24a1e'], sheep: ['#bce47a', '#86b440'], wheat: ['#f0c85a', '#c0922a'], ore: ['#857682', '#544850'], desert: ['#3e3430', '#1a1412'] },
    golf: { wood: ['#36703a', '#18401c'], brick: ['#f8eab4', '#dcc47a'], sheep: ['#a8b0b6', '#747c84'], wheat: ['#98e26a', '#5aae32'], ore: ['#c06a5a', '#863c30'], desert: ['#5ab4e6', '#2a7ab4'] },
    middle: { wood: ['#3c6e3a', '#1c3e1c'], brick: ['#a89884', '#6e6252'], sheep: ['#dcc47a', '#a88e44'], wheat: ['#76c64e', '#3e8a26'], ore: ['#c8d8e6', '#7c94aa'], desert: ['#5a2c22', '#24100c'] }
  };
  const DESERT_ICON = { classic: '🌵', lakes: '🛶', pirate: '⚓', frozen: '🏔️', space: '🛰️', candy: '🍫', dino: '🦴', golf: '💧', middle: '🌋' };
  function applyTheme(v) {
    const th = v && v.theme;
    THEME = th && th.id ? th.id : 'classic';
    Object.keys(BASE_ICON).forEach((r) => {
      ICON[r] = th && th.icons && th.icons[r] ? th.icons[r] : BASE_ICON[r];
      LABEL[r] = th && th.names && th.names[r] ? th.names[r] : BASE_LABEL[r];
    });
    ROB = (th && th.robber) || 'robber';
    ROB_ICON = (th && th.robberIcon) || '🦹';
    DESERT = (th && th.desert) || 'Desert';
    if (typeof LOG_ICON !== 'undefined') { LOG_ICON.robber = ROB_ICON; LOG_ICON.seven = ROB_ICON; }
    DEV.knight.text = 'Move the ' + ROB + ' and steal 1 card.';
    SPOT.robber.label = 'Move the ' + ROB;
  }
  // Classic HUD and controller use the same solid resource vocabulary at every size.
  // Keep themed map decorations and their native theme-specific symbols intact.
  const RESOURCE_PATH = {
    wood: 'M12 2l6 7h-3l5 6h-4l5 5h-7v3h-4v-3H3l5-5H4l5-6H6z',
    brick: 'M2 5h9v5H2zM13 5h9v5h-9zM2 12h4v6H2zM8 12h8v6H8zM18 12h4v6h-4z',
    sheep: 'M7 8c0-3 3-4 5-3 2-2 7 0 7 3l3 2v5h-4v5h-3v-4H9v4H6v-5c-4-1-4-6 1-7z',
    wheat: 'M11 23v-8C5 15 3 12 3 8c4 0 6 2 8 5V9C7 6 9 3 12 1c3 3 5 5 1 8v4c2-3 4-5 8-5 0 4-2 7-8 7v8z',
    ore: 'M2 19l4-9 5-1 4-5 5 4 3 11-6 3H7z'
  };
  function resourceGlyph(r) {
    if (THEME !== 'classic' || !RESOURCE_PATH[r]) return esc(ICON[r] || '');
    return '<svg class="co-resource-glyph" viewBox="0 0 24 24" role="img" aria-label="' + esc(LABEL[r]) + '"><path d="' + RESOURCE_PATH[r] + '"/></svg>';
  }
  const Rob = () => ROB.charAt(0).toUpperCase() + ROB.slice(1);
  const DEV = {
    knight: { name: 'Knight', icon: '⚔️', text: 'Move the robber and steal 1 card.' },
    vp: { name: 'Victory Point', icon: '🏛️', text: 'Worth 1 point. Hidden from the others.' },
    roads: { name: 'Road Building', icon: '🛣️', text: 'Place 2 roads for free.' },
    plenty: { name: 'Year of Plenty', icon: '🎁', text: 'Take any 2 cards from the bank.' },
    monopoly: { name: 'Monopoly', icon: '💰', text: 'Name a resource. Everyone gives you all of theirs.' }
  };
  const BUILD = [
    { kind: 'road', name: 'Road', icon: '🛣️', point: '', piece: 'road' },
    { kind: 'settlement', name: 'Settlement', icon: '🏠', point: '1 point', piece: 'settlement' },
    { kind: 'city', name: 'City', icon: '🏰', point: '2 points', piece: 'city' },
    { kind: 'dev', name: 'Development card', icon: '📜', point: 'surprise', piece: null }
  ];
  const K = 100;
  const n = (v) => Math.round(v * K * 10) / 10;

  // ---------------------------------------------------------------- hub art
  function art() {
    // A small island of 7 hexes with number tokens, two houses and two roads (each road touches its own house).
    const hex = (cx, cy, fill, tok, red, deco) => {
      const r = 21, p = [];
      for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 90); p.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1)); }
      return '<polygon points="' + p.join(' ') + '" fill="' + fill + '" stroke="#f3e1ad" stroke-width="2.4" stroke-linejoin="round"/>' + (deco ? deco(cx, cy) : '') +
        (tok ? '<circle cx="' + cx + '" cy="' + (cy + 5) + '" r="7.2" fill="#f7edd2" stroke="#b89c66" stroke-width="1.2"/><text x="' + cx + '" y="' + (cy + 8.4) + '" font-family="Georgia,serif" font-weight="900" font-size="9.5" text-anchor="middle" fill="' + (red ? '#c62828' : '#2b2113') + '">' + tok + '</text>' : '');
    };
    const tree = (x, y) => '<polygon points="' + (x - 5) + ',' + (y + 5) + ' ' + x + ',' + (y - 6) + ' ' + (x + 5) + ',' + (y + 5) + '" fill="#14501a"/>';
    const mount = (x, y) => '<polygon points="' + (x - 8) + ',' + (y + 5) + ' ' + x + ',' + (y - 7) + ' ' + (x + 8) + ',' + (y + 5) + '" fill="#4f5866"/><polygon points="' + x + ',' + (y - 7) + ' ' + (x + 3) + ',' + (y - 2) + ' ' + (x - 3) + ',' + (y - 2) + '" fill="#fff"/>';
    const brick = (x, y) => '<rect x="' + (x - 7) + '" y="' + (y - 3) + '" width="14" height="6" rx="1.2" fill="#8c3a1a"/>';
    const wheat = (x, y) => [-5, 0, 5].map((d) => '<line x1="' + (x + d) + '" y1="' + (y + 5) + '" x2="' + (x + d) + '" y2="' + (y - 5) + '" stroke="#a97a0b" stroke-width="2" stroke-linecap="round"/>').join('');
    const sheep = (x, y) => '<ellipse cx="' + x + '" cy="' + y + '" rx="6.5" ry="4.5" fill="#fff"/><circle cx="' + (x + 6) + '" cy="' + (y - 1) + '" r="2.4" fill="#2b2b2b"/>';
    const house = (x, y, c) => '<path d="M' + (x - 5.5) + ',' + (y + 4) + ' L' + (x + 5.5) + ',' + (y + 4) + ' L' + (x + 5.5) + ',' + (y - 3) + ' L' + x + ',' + (y - 9) + ' L' + (x - 5.5) + ',' + (y - 3) + ' Z" fill="' + c + '" stroke="#1d1a14" stroke-width="1.6" stroke-linejoin="round"/>';
    const road = (x1, y1, x2, y2, c) => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#1d1a14" stroke-width="6.5" stroke-linecap="round"/><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + c + '" stroke-width="3.6" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="100" cy="62.5" rx="94" ry="58" fill="#1f6fa8"/><ellipse cx="100" cy="62.5" rx="82" ry="49" fill="#3f93c9" opacity=".55"/>' +
      hex(81.8, 30.5, '#2e7d32', 9, false, (x, y) => tree(x - 5, y - 8) + tree(x + 5, y - 8)) +
      hex(118.2, 30.5, '#c0532b', 5, false, (x, y) => brick(x, y - 8)) +
      hex(63.6, 62, '#e9b82c', 10, false, (x, y) => wheat(x, y - 7)) +
      hex(100, 62, '#8bc34a', 6, true, (x, y) => sheep(x - 1, y - 8)) +
      hex(136.4, 62, '#7d8796', 8, true, (x, y) => mount(x, y - 8)) +
      hex(81.8, 93.5, '#2e7d32', 4, false, (x, y) => tree(x - 5, y - 8) + tree(x + 5, y - 8)) +
      hex(118.2, 93.5, '#e9b82c', 3, false, (x, y) => wheat(x, y - 7)) +
      road(81.8, 72.5, 100, 83, '#e0363c') + house(81.8, 72.5, '#e0363c') +
      road(118.2, 51.5, 136.4, 41, '#2f6fe4') + house(118.2, 51.5, '#2f6fe4') +
      '</svg>';
  }

  // ---------------------------------------------------------------- freshness (animate new things once)
  const seenAt = new Map();
  // How long a new thing counts as new (ms), by key kind: h = tiles that paid, p = TV roll pop, x = trade swap.
  const FRESH_MS = { h: 3200, p: 2900, x: 2900, l: 6000 };
  // Log lines only this phone sees (what you stole, what was stolen from you, the card you bought).
  const newsOf = (v) => (v.me ? v.log.filter((e) => /^You |from you\.$/.test(e.text)) : []);
  let seenGame = null, seeded = false;
  function freshSet(v) {
    const gameKey = v.board.hexes.map((h) => (h.res || '?')[0] + (h.num || '')).join('');
    if (gameKey !== seenGame) { seenAt.clear(); seenGame = gameKey; seeded = false; }
    const keys = v.buildings.map((b) => 'b' + b.v + b.kind).concat(v.roads.map((r) => 'r' + r.e));
    if (v.dice) keys.push('d' + v.dice.seq, 'h' + v.dice.seq, 'p' + v.dice.seq);
    if (v.swap) keys.push('x' + v.swap.id);
    newsOf(v).forEach((e) => keys.push('l' + e.id));
    keys.push('rob' + v.robber);
    const now = Date.now();
    const out = new Set();
    keys.forEach((k) => {
      if (!seenAt.has(k)) seenAt.set(k, seeded ? now : 0);
      if (now - seenAt.get(k) < (FRESH_MS[k[0]] || 1100)) out.add(k);
    });
    seeded = true;
    return out;
  }

  // ---------------------------------------------------------------- board
  const HC = [[0, -1], [0.866, -0.5], [0.866, 0.5], [0, 1], [-0.866, 0.5], [-0.866, -0.5]];
  const hexPts = (x, y, s) => HC.map(([a, c]) => n(x + a * s) + ',' + n(y + c * s)).join(' ');
  const PIPS = (num) => (num ? 6 - Math.abs(7 - num) : 0);
  const SYM = { wood: 'tree', brick: 'brick', sheep: 'sheep', wheat: 'wheat', ore: 'mount', desert: 'cactus' };

  function defs() {
    const tt = THEME_TILES[THEME];
    const grad0 = (id, a, b) => '<radialGradient id="co-g-' + id + '" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></radialGradient>';
    // a themed island colors every tile its own way (both looks)
    const grad = (id, a, b) => { const r = id.replace(/^t-/, ''); return tt && tt[r] ? grad0(id, tt[r][0], tt[r][1]) : grad0(id, a, b); };
    return '<defs>' +
      grad('wood', '#4caf50', '#2a6e2e') + grad('brick', '#e07a4c', '#b24a25') + grad('sheep', '#b5e06b', '#7fb33f') +
      grad('wheat', '#ffd95a', '#e0a722') + grad('ore', '#a9b2c0', '#717b8b') + grad('desert', '#f4ddae', '#dcbb7c') +
      grad('water', '#4fa6dc', '#2a78b8') +
      // Themed look: warm, earthy tiles like the printed board
      grad('t-wood', '#55803a', '#2e5020') + grad('t-brick', '#c4703f', '#8c4221') + grad('t-sheep', '#afc468', '#7d9842') +
      grad('t-wheat', '#ebc760', '#c4932c') + grad('t-ore', '#9d9c96', '#696b6c') + grad('t-desert', '#e4cf98', '#c6a76b') +
      grad('t-water', '#2c709f', '#164a72') +
      '<radialGradient id="co-g-robber" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#6b6b78"/><stop offset="1" stop-color="#1c1c22"/></radialGradient>' +
      '<filter id="co-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".45"/></filter>' +
      // Dark outline around harbor icons so light ones (sheep wool, ore snow) read on the badge.
      '<filter id="co-outline" x="-25%" y="-25%" width="150%" height="150%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.7" result="d"/><feFlood flood-color="#2b2216" flood-opacity=".85"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<symbol id="co-s-tree" viewBox="0 0 100 100"><rect x="44" y="72" width="12" height="20" rx="2" fill="#5b3a1e"/><polygon points="50,6 82,50 18,50" fill="#1b5e20"/><polygon points="50,26 90,78 10,78" fill="#21682a"/><polygon points="50,6 64,28 50,24" fill="#5aa65e" opacity=".55"/></symbol>' +
      '<symbol id="co-s-mount" viewBox="0 0 100 100"><polygon points="2,92 38,20 58,54 70,36 98,92" fill="#596271"/><polygon points="38,20 50,44 42,40 34,48 28,42" fill="#f4f6f9"/><polygon points="70,36 79,54 71,50 64,56" fill="#e6eaef"/><polygon points="38,20 2,92 22,92" fill="#000" opacity=".12"/></symbol>' +
      '<symbol id="co-s-sheep" viewBox="0 0 100 100"><rect x="34" y="66" width="7" height="18" rx="3" fill="#333"/><rect x="58" y="66" width="7" height="18" rx="3" fill="#333"/>' +
        '<circle cx="34" cy="54" r="15" fill="#fbfbf6"/><circle cx="50" cy="46" r="17" fill="#fbfbf6"/><circle cx="64" cy="55" r="15" fill="#fbfbf6"/><circle cx="48" cy="62" r="15" fill="#f1f1ea"/>' +
        '<ellipse cx="79" cy="50" rx="10" ry="12" fill="#2d2d2d"/><circle cx="82" cy="47" r="2" fill="#fff"/></symbol>' +
      '<symbol id="co-s-wheat" viewBox="0 0 100 100"><g stroke="#9c6b12" stroke-width="4" stroke-linecap="round" fill="none"><path d="M50,96 L50,16"/><path d="M50,96 Q40,60 26,26"/><path d="M50,96 Q60,60 74,26"/></g>' +
        '<g fill="#c88b16"><ellipse cx="50" cy="16" rx="6" ry="10"/><ellipse cx="50" cy="34" rx="6" ry="9"/><ellipse cx="27" cy="27" rx="5" ry="9" transform="rotate(-25 27 27)"/><ellipse cx="33" cy="44" rx="5" ry="8" transform="rotate(-25 33 44)"/><ellipse cx="73" cy="27" rx="5" ry="9" transform="rotate(25 73 27)"/><ellipse cx="67" cy="44" rx="5" ry="8" transform="rotate(25 67 44)"/></g></symbol>' +
      '<symbol id="co-s-brick" viewBox="0 0 100 100"><path d="M4,92 Q50,6 96,92 Z" fill="#9c3d1c"/><g fill="#e2875a" stroke="#7a2e14" stroke-width="2"><rect x="30" y="62" width="20" height="11" rx="2"/><rect x="52" y="62" width="20" height="11" rx="2"/><rect x="41" y="49" width="20" height="11" rx="2"/><rect x="19" y="75" width="20" height="11" rx="2"/><rect x="41" y="75" width="20" height="11" rx="2"/><rect x="63" y="75" width="20" height="11" rx="2"/></g></symbol>' +
      '<symbol id="co-s-cactus" viewBox="0 0 100 100"><path d="M0,90 Q30,70 60,86 T100,82 L100,100 L0,100 Z" fill="#cfa865"/><rect x="42" y="22" width="16" height="66" rx="8" fill="#4f8a3a"/><path d="M42,58 L30,58 Q24,58 24,50 L24,38" stroke="#4f8a3a" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M58,48 L70,48 Q76,48 76,40 L76,30" stroke="#4f8a3a" stroke-width="11" fill="none" stroke-linecap="round"/></symbol>' +
      '</defs>';
  }
  // Decorations around the number token, a little different on every tile.
  const DECOR = [
    [[-0.44, -0.42, 0.46], [0.44, -0.42, 0.42], [0, 0.56, 0.44]],
    [[-0.5, -0.3, 0.44], [0.38, -0.5, 0.42], [0.42, 0.42, 0.4]],
    [[-0.38, -0.5, 0.42], [0.5, -0.3, 0.44], [-0.42, 0.42, 0.4]]
  ];
  function tileDecor(h, i) {
    const sym = SYM[h.res];
    if (!sym) return '';
    if (THEME !== 'classic') { // themed islands draw their own icons on the land
      if (h.res === 'desert') return '<text class="co-emo" x="' + n(h.x) + '" y="' + n(h.y + 0.14) + '" text-anchor="middle" font-size="62">' + DESERT_ICON[THEME] + '</text>';
      return DECOR[i % 3].map(([dx, dy, sz]) => '<text class="co-emo" x="' + n(h.x + dx) + '" y="' + n(h.y + dy + sz * 0.3) + '" text-anchor="middle" font-size="' + Math.round(sz * 72) + '">' + ICON[h.res] + '</text>').join('');
    }
    if (h.res === 'desert') return '<use href="#co-s-cactus" x="' + n(h.x - 0.55) + '" y="' + n(h.y - 0.5) + '" width="' + n(1.1) + '" height="' + n(1.1) + '"/>';
    return DECOR[i % 3].map(([dx, dy, sz]) => '<use href="#co-s-' + sym + '" x="' + n(h.x + dx - sz / 2) + '" y="' + n(h.y + dy - sz / 2) + '" width="' + n(sz) + '" height="' + n(sz) + '"/>').join('');
  }
  function token(h, hit) {
    if (!h.num) return '';
    const red = h.num === 6 || h.num === 8;
    const p = PIPS(h.num);
    let pipsSvg = '';
    for (let k = 0; k < p; k++) pipsSvg += '<circle cx="' + n(h.x + (k - (p - 1) / 2) * 0.075) + '" cy="' + n(h.y + 0.2) + '" r="' + n(0.027) + '" fill="' + (red ? '#c62828' : '#3a2e1c') + '"/>';
    return '<g class="co-token' + (hit ? ' hit' : '') + '"><circle cx="' + n(h.x) + '" cy="' + n(h.y + 0.04) + '" r="' + n(0.34) + '" fill="#000" opacity=".3"/>' +
      '<circle cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.34) + '" fill="#f7edd2" stroke="#b89c66" stroke-width="3"/>' +
      '<text x="' + n(h.x) + '" y="' + n(h.y + 0.1) + '" text-anchor="middle" class="co-num' + (red ? ' red' : '') + '" font-size="' + (red ? 34 : p >= 4 ? 31 : 28) + '">' + h.num + '</text>' + pipsSvg + '</g>';
  }
  function portSvg(v, port) {
    const e = v.board.edges[port.edge];
    const a = v.board.vertices[e.a], b = v.board.vertices[e.b];
    const dock = (q) => {
      const x2 = q.x + (port.x - q.x) * 0.62, y2 = q.y + (port.y - q.y) * 0.62;
      return '<line x1="' + n(q.x) + '" y1="' + n(q.y) + '" x2="' + n(x2) + '" y2="' + n(y2) + '" stroke="#5c3f22" stroke-width="13" stroke-linecap="round"/>' +
        '<line x1="' + n(q.x) + '" y1="' + n(q.y) + '" x2="' + n(x2) + '" y2="' + n(y2) + '" stroke="#a87b4f" stroke-width="7" stroke-linecap="round"/>';
    };
    const generic = port.type === 'generic';
    let inner;
    if (generic) inner = '<text x="' + n(port.x) + '" y="' + n(port.y + 0.03) + '" text-anchor="middle" class="co-port-t big">3:1</text><text x="' + n(port.x) + '" y="' + n(port.y + 0.17) + '" text-anchor="middle" class="co-port-t small">ANY</text>';
    else inner = (THEME !== 'classic' ? '<text class="co-emo" x="' + n(port.x) + '" y="' + n(port.y - 0.03) + '" text-anchor="middle" font-size="22">' + ICON[port.type] + '</text>'
      : '<use href="#co-s-' + SYM[port.type] + '" x="' + n(port.x - 0.14) + '" y="' + n(port.y - 0.25) + '" width="' + n(0.28) + '" height="' + n(0.28) + '" filter="url(#co-outline)"/>') +
      '<text x="' + n(port.x) + '" y="' + n(port.y + 0.17) + '" text-anchor="middle" class="co-port-t">2:1</text>';
    return '<g class="co-port">' + dock(a) + dock(b) +
      '<circle class="co-port-badge ' + (generic ? 'generic' : 'r-' + port.type) + '" cx="' + n(port.x) + '" cy="' + n(port.y) + '" r="' + n(0.3) + '" filter="url(#co-shadow)"/>' +
      (generic ? '<circle cx="' + n(port.x) + '" cy="' + n(port.y) + '" r="' + n(0.3) + '" fill="none" stroke="#1d5f8f" stroke-width="3"/>' : '') + inner + '</g>';
  }
  function colorOf(v, pid) { const p = v.players.find((x) => x.id === pid); return p ? p.color : '#999'; }
  function roadSvg(v, r, fresh) {
    const e = v.board.edges[r.e];
    const a = v.board.vertices[e.a], b = v.board.vertices[e.b];
    const x1 = a.x + (b.x - a.x) * 0.16, y1 = a.y + (b.y - a.y) * 0.16, x2 = a.x + (b.x - a.x) * 0.84, y2 = a.y + (b.y - a.y) * 0.84;
    const L = 'x1="' + n(x1) + '" y1="' + n(y1) + '" x2="' + n(x2) + '" y2="' + n(y2) + '"';
    return '<g class="co-road' + (fresh ? ' co-pop' : '') + '"><line ' + L + ' stroke="#1d1a14" stroke-width="21" stroke-linecap="round"/><line ' + L + ' stroke="' + colorOf(v, r.pid) + '" stroke-width="13" stroke-linecap="round"/></g>';
  }
  function buildingSvg(v, b, fresh) {
    const p = v.board.vertices[b.v];
    const c = colorOf(v, b.pid);
    const path = b.kind === 'city'
      ? 'M-33,21 L33,21 L33,-6 L6,-6 L6,-17 L-13,-37 L-33,-17 Z'
      : 'M-22,19 L22,19 L22,-5 L0,-26 L-22,-5 Z';
    const win = b.kind === 'city' ? '<rect x="-20" y="-11" width="9" height="11" fill="#1d1a14" opacity=".5"/><rect x="15" y="4" width="9" height="9" fill="#1d1a14" opacity=".5"/>' : '';
    // A new piece drops onto its spot with a ring of dust in the player's color.
    const burst = fresh ? '<circle class="co-burst" r="34" stroke="' + c + '"/>' : '';
    return '<g transform="translate(' + n(p.x) + ',' + n(p.y) + ')">' + burst + '<g class="co-bld' + (fresh ? ' co-place' : '') + '"><path d="' + path + '" fill="' + c + '" stroke="#1d1a14" stroke-width="5" stroke-linejoin="round" filter="url(#co-shadow)"/>' + win + '</g></g>';
  }
  function robberSvg(v, fresh) {
    const h = v.board.hexes[v.robber];
    if (!h) return '';
    const x = h.land ? h.x - 0.5 : h.x, y = h.y + 0.02;
    // CSS transform (not the SVG attribute) so a move slides across the board; the hop plays on top of the slide
    // and a dust ring marks where it lands.
    return '<g class="co-robber-pos" style="transform:translate(' + n(x) + 'px,' + n(y) + 'px)">' + (fresh ? '<ellipse class="co-robring" cy="25" rx="44" ry="15"/>' : '') + '<g class="co-robber' + (fresh ? ' co-hop' : '') + '"><ellipse cy="25" rx="21" ry="7" fill="#000" opacity=".4"/>' +
      (THEME !== 'classic' ? '<circle cy="-4" r="24" fill="#1c1c22" opacity=".55"/><text class="co-emo" y="10" text-anchor="middle" font-size="36">' + ROB_ICON + '</text></g></g>' :
      '<path d="M-16,23 C-16,6 -11,-1 -8,-5 A14,14 0 1 1 8,-5 C11,-1 16,6 16,23 Z" fill="url(#co-g-robber)" stroke="#0e0e12" stroke-width="3"/>' +
      '<ellipse cx="-4" cy="-16" rx="4" ry="5" fill="#fff" opacity=".18"/></g></g>');
  }
  // Fit the view box around the tap targets (so small road choices are easy to hit).
  function zoomBox(v, pts) {
    const b = v.board.bounds;
    if (!pts.length) return [b.x, b.y, b.w, b.h];
    let x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
    let y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
    const pad = 1.5;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    let w = Math.max(x1 - x0, 6.5), h = Math.max(y1 - y0, 6.5 * b.h / b.w);
    const ar = b.w / b.h;
    if (w / h > ar) h = w / ar; else w = h * ar;
    if (w >= b.w || h >= b.h) return [b.x, b.y, b.w, b.h];
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cx = Math.min(Math.max(cx, b.x + w / 2), b.x + b.w - w / 2);
    cy = Math.min(Math.max(cy, b.y + h / 2), b.y + b.h - h / 2);
    return [cx - w / 2, cy - h / 2, w, h];
  }

  // o: { fresh, targets: { settle:[vid], road:[eid], city:[vid], hex:[hi] }, zoom, cls }
  function boardSvg(v, o) {
    o = o || {};
    const b = v.board;
    const tg = o.targets || {};
    const fresh = o.fresh || new Set();
    const pts = [];
    (tg.settle || []).concat(tg.city || []).forEach((vid) => pts.push(b.vertices[vid]));
    (tg.road || []).forEach((eid) => { const e = b.edges[eid]; pts.push(b.vertices[e.a], b.vertices[e.b]); });
    const vb = o.zoom ? zoomBox(v, pts) : [b.bounds.x, b.bounds.y, b.bounds.w, b.bounds.h];
    const land = b.hexes.map((h, i) => ({ h, i })).filter((x) => x.h.land);
    const lake = b.hexes.map((h, i) => ({ h, i })).filter((x) => !x.h.land);
    const freshRoll = v.dice && fresh.has('h' + v.dice.seq) && v.produced && v.produced.seq === v.dice.seq;
    let s = '<svg class="co-board co-skin-themed ' + (o.cls || '') + '" viewBox="' + vb.map(n).join(' ') + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' + defs();
    // coast: shallows + beach
    s += '<g class="co-shallow">' + land.map(({ h }) => '<polygon points="' + hexPts(h.x, h.y, 1) + '"/>').join('') + '</g>';
    s += '<g class="co-beach">' + land.map(({ h }) => '<polygon points="' + hexPts(h.x, h.y, 1) + '"/>').join('') + '</g>';
    s += b.ports.map((p) => portSvg(v, p)).join('');
    // tiles
    s += land.map(({ h, i }) => '<polygon class="co-tile co-hex-' + h.res + '" points="' + hexPts(h.x, h.y, 0.965) + '"/><g class="co-decor">' + tileDecor(h, i) + '</g>').join('');
    s += lake.map(({ h }) => '<polygon class="co-lake co-hex-water" points="' + hexPts(h.x, h.y, 1.02) + '"/>' +
      '<path d="M' + n(h.x - 0.45) + ',' + n(h.y - 0.1) + ' q' + n(0.11) + ',' + n(-0.08) + ' ' + n(0.22) + ',0 t' + n(0.22) + ',0" class="co-wave"/>' +
      '<path d="M' + n(h.x - 0.05) + ',' + n(h.y + 0.25) + ' q' + n(0.11) + ',' + n(-0.08) + ' ' + n(0.22) + ',0 t' + n(0.22) + ',0" class="co-wave"/>').join('');
    if (freshRoll) s += v.produced.hexes.map((hi) => '<polygon class="co-hit' + (hi === v.robber ? ' blocked' : '') + '" points="' + hexPts(b.hexes[hi].x, b.hexes[hi].y, 0.93) + '"/>').join('');
    if (b.hexes[v.robber] && b.hexes[v.robber].land) s += '<polygon class="co-robbed" points="' + hexPts(b.hexes[v.robber].x, b.hexes[v.robber].y, 0.965) + '"/>';
    s += land.map(({ h, i }) => token(h, freshRoll && i !== v.robber && v.produced.hexes.includes(i))).join('');
    s += v.roads.map((r) => roadSvg(v, r, fresh.has('r' + r.e))).join('');
    s += v.buildings.map((bd) => buildingSvg(v, bd, fresh.has('b' + bd.v + bd.kind))).join('');
    s += robberSvg(v, fresh.has('rob' + v.robber));
    // tap targets. With "Confirm placements" a tap only picks the spot (o.confirm); the Confirm button sends it.
    const pv = o.preview;
    const tap = (act, key, id) => (o.confirm ? 'data-co="spot" data-pa="' + act + '" data-pk="' + key + '" data-pv="' + id + '"' : 'data-act="' + act + '" data-' + key + '="' + id + '"');
    (tg.hex || []).forEach((hi) => {
      const h = b.hexes[hi];
      s += '<g class="co-tgt co-tgt-h" ' + tap('robber', 'hex', hi) + '><circle class="co-hitarea" cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.8) + '"/><circle class="co-under" cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.46) + '"/><circle class="co-ring" cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.46) + '"/></g>';
    });
    (tg.road || []).forEach((eid) => {
      const e = b.edges[eid];
      const a = b.vertices[e.a], c = b.vertices[e.b];
      const L = 'x1="' + n(a.x + (c.x - a.x) * 0.2) + '" y1="' + n(a.y + (c.y - a.y) * 0.2) + '" x2="' + n(a.x + (c.x - a.x) * 0.8) + '" y2="' + n(a.y + (c.y - a.y) * 0.8) + '"';
      s += '<g class="co-tgt co-tgt-e" ' + tap('road', 'edge', eid) + '><line class="co-hitarea" ' + L + '/><line class="co-under" ' + L + '/><line class="co-ring" ' + L + '/></g>';
    });
    (tg.settle || []).forEach((vid) => {
      const p = b.vertices[vid];
      s += '<g class="co-tgt co-tgt-v" ' + tap('settle', 'vertex', vid) + '><circle class="co-hitarea" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.45) + '"/><circle class="co-under" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.19) + '"/><circle class="co-ring" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.19) + '"/><circle class="co-dot" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.07) + '"/></g>';
    });
    (tg.city || []).forEach((vid) => {
      const p = b.vertices[vid];
      s += '<g class="co-tgt co-tgt-c" ' + tap('city', 'vertex', vid) + '><circle class="co-hitarea" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.48) + '"/><circle class="co-under" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.4) + '"/><circle class="co-ring" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.4) + '"/></g>';
    });
    // Setup combo: roads around the picked settlement, picked in the same go (one Confirm for both).
    (o.road2 || []).forEach((eid) => {
      const e = b.edges[eid];
      const a = b.vertices[e.a], c = b.vertices[e.b];
      const L = 'x1="' + n(a.x + (c.x - a.x) * 0.2) + '" y1="' + n(a.y + (c.y - a.y) * 0.2) + '" x2="' + n(a.x + (c.x - a.x) * 0.8) + '" y2="' + n(a.y + (c.y - a.y) * 0.8) + '"';
      s += '<g class="co-tgt co-tgt-e co-tgt-r2" data-co="road2" data-pv="' + eid + '"><line class="co-hitarea" ' + L + '/><line class="co-under" ' + L + '/><line class="co-ring" ' + L + '/></g>';
    });
    if (o.road2Pick !== null && o.road2Pick !== undefined && b.edges[o.road2Pick] && o.me) {
      const e = b.edges[o.road2Pick], a = b.vertices[e.a], c = b.vertices[e.b];
      s += '<g class="co-ghost"><line class="co-ghost-halo" x1="' + n(a.x + (c.x - a.x) * 0.16) + '" y1="' + n(a.y + (c.y - a.y) * 0.16) + '" x2="' + n(a.x + (c.x - a.x) * 0.84) + '" y2="' + n(a.y + (c.y - a.y) * 0.84) + '"/>' + roadSvg(v, { e: o.road2Pick, pid: o.me }, false) + '</g>';
    }
    // The picked spot, waiting for Confirm: a see-through piece in my color with a pulsing gold halo.
    if (pv && o.me) {
      let g = '';
      if (pv.act === 'road' && b.edges[pv.id]) {
        const e = b.edges[pv.id], a = b.vertices[e.a], c = b.vertices[e.b];
        g = '<line class="co-ghost-halo" x1="' + n(a.x + (c.x - a.x) * 0.16) + '" y1="' + n(a.y + (c.y - a.y) * 0.16) + '" x2="' + n(a.x + (c.x - a.x) * 0.84) + '" y2="' + n(a.y + (c.y - a.y) * 0.84) + '"/>' + roadSvg(v, { e: pv.id, pid: o.me }, false);
      } else if ((pv.act === 'settle' || pv.act === 'city') && b.vertices[pv.id]) {
        const p = b.vertices[pv.id];
        g = '<circle class="co-ghost-halo" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(pv.act === 'city' ? 0.42 : 0.34) + '"/>' + buildingSvg(v, { v: pv.id, pid: o.me, kind: pv.act === 'city' ? 'city' : 'settlement' }, false);
      } else if (pv.act === 'robber' && b.hexes[pv.id]) {
        const h = b.hexes[pv.id];
        g = '<polygon class="co-ghost-hex" points="' + hexPts(h.x, h.y, 0.93) + '"/>' + robberSvg(Object.assign({}, v, { robber: pv.id }), false);
      }
      if (g) s += '<g class="co-ghost">' + g + '</g>';
    }
    return s + '</svg>';
  }
  // Tap target type -> the targets list it lives in, and the words on its Confirm button.
  const SPOT = {
    settle: { list: 'settle', label: 'Place settlement' }, road: { list: 'road', label: 'Place road' },
    city: { list: 'city', label: 'Build city' }, robber: { list: 'hex', label: 'Move robber' }
  };

  // ---------------------------------------------------------------- shared bits
  const P = (v, pid) => v.players.find((p) => p.id === pid) || { name: 'Someone', color: '#999', colorName: '' };
  function initials(name) { return PG.initials ? PG.initials(name) : String(name || '?').slice(0, 2).toUpperCase(); }
  function chip(p, cls) { return '<span class="co-av ' + (cls || '') + '" style="--pc:' + p.color + '">' + esc(initials(p.name)) + '</span>'; }
  function nameTag(p) { return '<b class="co-name" style="--pc:' + p.color + '">' + esc(p.name) + '</b>'; }
  function cardsText(c) {
    return Object.keys(c || {}).filter((r) => c[r] > 0).map((r) => '<span class="co-rc r-' + r + '">' + c[r] + ' ' + resourceGlyph(r) + '</span>').join('');
  }
  function dieFace(d) {
    const on = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[d] || [];
    let cells = '';
    for (let i = 0; i < 9; i++) cells += '<i' + (on.includes(i) ? ' class="on"' : '') + '></i>';
    return '<div class="co-die">' + cells + '</div>';
  }
  function diceBox(v, fresh, cls) {
    if (!v.dice) return '<div class="co-dice none ' + (cls || '') + '"><div class="co-die blank" aria-hidden="true"><svg class="co-resource-glyph" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm2 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm5 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm5 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg></div><div class="co-dice-note">No roll yet</div></div>';
    const rolling = fresh.has('d' + v.dice.seq);
    const who = P(v, v.dice.pid);
    const old = v.turn && v.turn.step === 'roll';
    return '<div class="co-dice ' + (rolling ? 'rolling ' : '') + (old ? 'old ' : '') + (v.dice.total === 7 ? 'seven ' : '') + (cls || '') + '">' +
      '<div class="co-dice-pair">' + dieFace(v.dice.a) + dieFace(v.dice.b) + '</div>' +
      '<div class="co-dice-total"><b>' + v.dice.total + '</b><small>' + (old ? 'last roll' : esc(who.name)) + '</small></div></div>';
  }
  function timerHtml(v) { return v.timerEnds && (v.phase === 'setup' || v.phase === 'play') ? '<span class="co-timer" data-ends="' + v.timerEnds + '"></span>' : ''; }

  // What is happening right now, in words (TV + phones mode).
  function statusText(v) {
    const cur = P(v, v.current);
    if (v.phase === 'setup') {
      const nth = v.setup.round === 1 ? 'first' : 'second';
      return v.setup.step === 'settlement'
        ? { who: cur, big: 'Place your ' + nth + ' settlement', small: esc(cur.name) + ' is choosing a spot' }
        : { who: cur, big: 'Place a road next to it', small: esc(cur.name) + ' is placing a road' };
    }
    if (v.phase === 'over') return { who: P(v, v.winner), big: 'Game over', small: esc(v.winReason) };
    const t = v.turn;
    if (!t) return { who: cur, big: '', small: '' };
    switch (t.step) {
      case 'roll': return { who: cur, big: 'Roll the dice', small: esc(cur.name) + "'s turn" };
      case 'discard': {
        const names = Object.keys(v.discard || {}).map((pid) => esc(P(v, pid).name) + ' (' + v.discard[pid] + ')');
        return { who: cur, big: 'A 7! Discarding', small: 'Waiting on ' + names.join(', ') };
      }
      case 'robber': return { who: cur, big: 'Moving the ' + ROB, small: esc(cur.name) + ' picks a tile to block' };
      case 'steal': return { who: cur, big: 'Robbery!', small: esc(cur.name) + ' picks who to steal from' };
      case 'roads': return { who: cur, big: 'Road Building', small: esc(cur.name) + ' places ' + t.freeRoads + ' free road' + (t.freeRoads === 1 ? '' : 's') };
      default: return { who: cur, big: 'Building and trading', small: esc(cur.name) + "'s turn" };
    }
  }
  const LOG_ICON = { roll: '🎲', seven: '🦹', build: '🔨', trade: '🤝', dev: '📜', robber: '🦹', title: '🏆', win: '👑', warn: '⚠️', info: '🏝️' };
  function logHtml(v, count) {
    return v.log.slice(-count).map((e) => {
      const p = e.pid ? P(v, e.pid) : null;
      return '<div class="co-log-row k-' + e.kind + '"' + (p ? ' style="--pc:' + p.color + '"' : '') + '><span class="co-log-ic">' + (LOG_ICON[e.kind] || '•') + '</span><span>' + esc(e.text) + '</span></div>';
    }).join('');
  }
  const enough = (hand, cost) => !!hand && Object.keys(cost || {}).every((r) => (hand[r] || 0) >= cost[r]);
  // The open offer and every answer as compact rows. Columns are always from the offerer's side
  // (what they give, what they get), so a counter lines up under the offer it changes.
  //   o.tv: chips only, names go in the status text.  o.act: the offerer's phone (Trade / Accept buttons).
  function tradeTable(v, o) {
    o = o || {};
    const tr = v.trade;
    const me = v.me;
    const mine = !!(me && me.id === tr.from);
    const from = P(v, tr.from);
    const others = v.players.filter((p) => p.id !== tr.from && !p.left);
    const who = (p, label) => '<span class="co-tt-who">' + chip(p, 'sm') + (o.tv ? '' : '<span>' + esc(label || p.name) + '</span>') + '</span>';
    const cols = (give, want) => '<span class="co-tt-c">' + cardsText(give) + '</span><span class="co-tt-x">⇄</span><span class="co-tt-c">' + cardsText(want) + '</span>';
    const pad = o.act ? '<span></span>' : '';
    let h = '<div class="co-tt' + (o.act ? ' act' : '') + (o.tv ? ' tv' : '') + '">' +
      '<div class="co-tt-row head"><span></span><small>' + (mine ? 'You give' : 'Gives') + '</small><span></span><small>' + (mine ? 'You get' : 'Gets') + '</small>' + pad + '</div>' +
      '<div class="co-tt-row offer">' + who(from, mine ? 'You' : from.name) + cols(tr.give, tr.want) + pad + '</div>';
    others.forEach((p) => {
      const r = tr.responses[p.id];
      const c = r === 'counter' && tr.counters ? tr.counters[p.id] : null;
      if (c) {
        h += '<div class="co-tt-row counter" title="Counter offer">' + who(p) + cols(c.give, c.want) +
          (o.act ? '<button class="btn btn-primary btn-sm" data-act="acceptCounter" data-with="' + p.id + '" data-id="' + tr.id + '"' + (enough(me.hand, c.give) ? '' : ' disabled') + '>Accept</button>' : '') + '</div>';
        return;
      }
      // The name sits in the answer line, where there is room for it on a phone too.
      const nm = '<b>' + esc(p.name) + '</b> ';
      const txt = r === 'accept' ? '✓ ' + nm + 'accepts' : r === 'decline' ? '✗ ' + nm + 'says no' : '… ' + nm + 'is thinking';
      h += '<div class="co-tt-row ' + (r || 'wait') + '">' + who(p) + '<span class="co-tt-st">' + txt + '</span>' +
        (o.act ? (r === 'accept' ? '<button class="btn btn-green btn-sm" data-act="confirmTrade" data-with="' + p.id + '"' + (enough(me.hand, tr.give) ? '' : ' disabled') + '>Trade</button>' : '<span></span>') : '') + '</div>';
    });
    return h + '</div>';
  }
  // TV panel (and the watcher's phone): the open offer, every answer and every counter.
  function tradeHtml(v, opts) {
    const tr = v.trade;
    if (!tr) return '';
    opts = opts || {};
    const from = P(v, tr.from);
    const nc = Object.keys(tr.counters || {}).length;
    return '<div class="co-trade ' + (opts.cls || '') + '" style="--pc:' + from.color + '"><div class="co-trade-head"><span><b>' + esc(from.name) + '</b> wants to trade</span>' +
      (nc ? '<span class="co-trade-tag">' + nc + ' counter' + (nc === 1 ? '' : 's') + '</span>' : '') + '</div>' +
      tradeTable(v, { tv: opts.cls === 'tv' }) + '</div>';
  }
  // Score race bar toward the target. vpKey cycles 3 class names so the number pops again whenever it changes.
  function raceBar(vp, target) {
    return '<div class="co-vprace" title="' + vp + ' of ' + target + ' points"><i style="width:' + Math.max(0, Math.min(100, Math.round(100 * vp / target))) + '%"></i></div>';
  }
  function vpKey(vp) { return 'co-vk' + (Math.max(0, vp) % 3); }
  function badgeRow(p) {
    return (p.longest ? '<span class="co-badge road">🛣️ Longest Road</span>' : '') + (p.army ? '<span class="co-badge army">⚔️ Largest Army</span>' : '');
  }

  // ---------------------------------------------------------------- TV
  function tvPlayer(v, p, flying) {
    const turn = v.current === p.id && v.phase !== 'over';
    const cls = ['co-pl'];
    if (turn) cls.push('turn');
    if (p.left) cls.push('gone');
    else if (!p.connected) cls.push('away');
    // Keyed by the roll, so the chips pop again on every roll (the DOM patcher would otherwise reuse them).
    const gains = p.gains && Object.keys(p.gains).length ? '<div class="co-pl-gains' + (flying ? ' fly' : '') + '" id="co-gn-' + esc(p.id) + '-' + (v.dice ? v.dice.seq : 0) + '">' + Object.keys(p.gains).map((r) => '<span class="co-gain r-' + r + '">+' + p.gains[r] + ' ' + resourceGlyph(r) + '</span>').join('') + '</div>' : '';
    const near = v.phase === 'play' && !p.left && p.vp >= v.target - 1;
    if (near) cls.push('near'); // one point from winning
    const status = p.left ? 'left the game' : !p.connected ? 'away' : turn ? 'their turn' : near ? '1 point to win' : p.colorName;
    // Public points only (hidden VP cards stay hidden); the real total shows once the game is over.
    const vp = v.phase === 'over' && typeof p.total === 'number' ? p.total : p.vp;
    return '<div class="' + cls.join(' ') + '" style="--pc:' + p.color + '">' +
      '<div class="co-pl-head">' + chip(p, 'lg') + '<div class="co-pl-name"><b>' + esc(p.name) + '</b><small>' + esc(status) + '</small></div>' +
      '<div class="co-pl-vp"><b class="' + vpKey(vp) + '">' + vp + '</b><small>VP</small></div></div>' +
      raceBar(vp, v.target) +
      '<div class="co-pl-stats">' +
        '<span class="co-st" title="Cards"><i class="co-mini res"></i><b>' + p.cards + '</b></span>' +
        (v.devOn ? '<span class="co-st" title="Development cards"><i class="co-mini dev"></i><b>' + p.dev + '</b></span>' : '') +
        (v.devOn ? '<span class="co-st' + (p.army ? ' hot' : '') + '" title="Knights">⚔️<b>' + p.knights + '</b></span>' : '') +
        '<span class="co-st' + (p.longest ? ' hot' : '') + '" title="Longest road">🛣️<b>' + p.roadLen + '</b></span>' +
      '</div>' +
      (p.longest || p.army ? '<div class="co-pl-badges">' + badgeRow(p) + '</div>' : '') +
      (p.owes ? '<div class="co-pl-owes">Must discard ' + p.owes + '</div>' : gains) +
      '</div>';
  }
  // After a 7 the game waits on the discarders, not the roller: Skip then only discards for them.
  function discardWait(v) {
    if (v.phase !== 'play' || !v.turn || v.turn.step !== 'discard' || !v.discard) return null;
    const ps = Object.keys(v.discard).map((pid) => P(v, pid)).filter((p) => p && p.id);
    return ps.length ? { ps, names: ps.map((p) => esc(p.name)).join(', '), away: ps.some((p) => !p.connected && !p.left) } : null;
  }
  function tvStatus(v, api) {
    const st = statusText(v);
    const dw = discardWait(v);
    const away = dw ? dw.away : st.who && st.who.id && !st.who.connected && !st.who.left;
    return '<div class="co-status" style="--pc:' + (st.who ? st.who.color : '#fff') + '">' +
      '<div class="co-status-who">' + (st.who && st.who.id ? chip(st.who) + '<span>' + esc(st.who.name) + '</span>' : '') + timerHtml(v) + '</div>' +
      '<div class="co-status-big">' + st.big + '</div><div class="co-status-small">' + st.small + '</div>' +
      (away && !dw ? '<div class="co-status-away">' + esc(st.who.name) + ' is away.</div>' : '') +
      (api.isController && dw ? '<button class="co-skip' + (away ? ' show' : '') + '" data-act="skipTurn" data-confirm="Discard at random for ' + dw.names + '?">Skip discards</button>'
        : api.isController && (v.phase === 'setup' || v.phase === 'play') ? '<button class="co-skip' + (away ? ' show' : '') + '" data-act="skipTurn" data-confirm="Skip ' + esc(st.who.name) + '\'s turn?">Skip turn</button>' : '') +
      '</div>';
  }
  // The tile colour of each resource, so the key matches the island (2D and 3D use the same colours).
  const CLASSIC_TILE = { wood: '#4caf50', brick: '#e07a4c', sheep: '#b5e06b', wheat: '#ffd95a', ore: '#a9b2c0' };
  const tileColor = (r) => (THEME_TILES[THEME] && THEME_TILES[THEME][r] ? THEME_TILES[THEME][r][0] : CLASSIC_TILE[r]);
  const themed = () => THEME !== 'classic';
  // Bank card. On a themed island it doubles as the key: each tile colour, its icon, the theme's name and the classic name.
  function tvBank(v) {
    const key = themed();
    return '<div class="co-bank' + (key ? ' key' : '') + '"><div class="co-bank-title">' + (key ? 'Tiles and bank' : 'Bank') + '</div><div class="co-bank-row">' +
      RES.map((r) => '<span class="co-bank-c r-' + r + (v.bank[r] < 4 ? ' low' : '') + '">' +
        (key ? '<i class="co-swatch" style="--tc:' + tileColor(r) + '">' + resourceGlyph(r) + '</i><span class="co-key-name"><em>' + esc(LABEL[r]) + '</em><small>' + BASE_LABEL[r] + '</small></span>' : resourceGlyph(r)) +
        '<b>' + v.bank[r] + '</b></span>').join('') +
      (v.devOn ? '<span class="co-bank-c dev">' + (key ? '<i class="co-swatch">📜</i><span class="co-key-name"><em>Dev cards</em></span>' : '📜') + '<b>' + v.deckLeft + '</b></span>' : '') + '</div></div>';
  }
  // Build costs in the theme's icons and names. Shown on the TV while people learn: setup and the first round.
  function tvCosts(v) {
    if (v.phase === 'over') return '';
    if (v.phase === 'play' && !(v.turn && v.turn.n <= v.players.length)) return '';
    const rows = BUILD.filter((b) => b.kind !== 'dev' || v.devOn).map((b) => {
      const cost = v.costs[b.kind === 'dev' ? 'dev' : b.kind];
      // Icons only, one line each: the Tiles and bank key under it names every icon.
      return '<div class="co-cost-row"><span class="co-cost-what">' + b.icon + ' ' + (b.kind === 'dev' ? 'Dev card' : b.name) + '</span><span class="co-cost-need">' + costIcons(cost) + '</span></div>';
    }).join('');
    return '<div class="co-costs"><div class="co-bank-title">What things cost</div>' + rows + '</div>';
  }
  function overHtml(v, api, phone) {
    if (v.phase !== 'over') return '';
    const rows = v.players.slice().sort((a, b) => (b.total || 0) - (a.total || 0));
    const w = v.winner ? P(v, v.winner) : null;
    let confetti = '';
    if (!phone) for (let i = 0; i < 36; i++) confetti += '<i style="--x:' + ((i * 37) % 100) + ';--d:' + ((i * 13) % 20) / 10 + 's;--c:' + ['#ffcf3f', '#ff4f8b', '#2ee6d6', '#8b5cff', '#2fd27a', '#ff8a3d'][i % 6] + '"></i>';
    const table = rows.map((p, i) => '<div class="co-final-row' + (p.id === v.winner ? ' win' : '') + '" style="--pc:' + p.color + '"><span class="co-final-rank">' + (i + 1) + '</span>' + chip(p) +
      '<span class="co-final-name">' + esc(p.name) + '</span>' +
      '<span class="co-final-break">' + (p.settlements ? '<em>🏠×' + p.settlements + '</em>' : '') + (p.cities ? '<em>🏰×' + p.cities + '</em>' : '') +
      (p.longest ? '<em>🛣️+2</em>' : '') + (p.army ? '<em>⚔️+2</em>' : '') + (p.vpCards ? '<em>🏛️+' + p.vpCards + '</em>' : '') + '</span>' +
      '<b class="co-final-vp">' + (p.total || 0) + '</b></div>').join('');
    const buttons = api.isController
      ? '<div class="co-over-btns"><button class="btn btn-primary ' + (phone ? 'grow' : 'btn-big') + '" data-core="rematch">Play again</button><button class="btn btn-ghost ' + (phone ? 'grow' : 'btn-big') + '" data-core="lobby">Back to lobby</button></div>'
      : '<p class="co-over-wait">The host can start a new game.</p>';
    // TV: the win gets its moment on the board first (a banner, and in 3D the camera visits the winner's towns), then the card.
    const flash = !phone && w ? '<div class="co-winflash" style="--pc:' + w.color + '">' + chip(w, 'lg') + '<span>' + esc(w.name) + ' wins!</span></div>' : '';
    // A short phone or a big table gets the tighter phone card, so the final screen fits without scrolling.
    const tight = phone && (rows.length >= 5 || window.innerHeight <= 720);
    return flash + '<div class="co-over' + (phone ? ' ph' : '') + (tight ? ' tight' : '') + '"><div class="co-confetti">' + confetti + '</div><div class="co-over-card"' + (w ? ' style="--pc:' + w.color + '"' : '') + '>' +
      '<div class="co-over-kicker">' + (w ? '🏆 WINNER' : 'GAME OVER') + '</div>' +
      (w ? '<div class="co-over-title">' + chip(w, 'xl') + '<span>' + esc(w.name) + ' wins!</span></div>' : '') +
      '<p class="co-over-reason">' + esc(v.winReason) + '</p><div class="co-final">' + table + '</div>' + statsHtml(v) + buttons + '</div></div>';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  // ---------------------------------------------------------------- TV sounds
  // The server keeps a short public list of sound cues (view.fx = { g: game key, list: [{ id, sfx }] }).
  // New cues since the previous view become a short, spaced sequence (a few sounds), most important first.
  // Small cues (pop, vote, ding, reveal, bad) use Catan's own wood-block voice (sfx/colonists/).
  // sting (a 7) and pop (a new offer or counter) come from the server too.
  const SFX_RANK = ['timeup', 'title', 'ding', 'upgrade', 'steal', 'trade', 'robber', 'card', 'build', 'dice', 'sting', 'pop'];
  let sfxView = null;
  function tvSounds(v, api) {
    if (v === sfxView) return; // the same view drawn again (a room update): already handled
    sfxView = v;
    const prev = api.prev;
    if (!api.sfx || !prev || !prev.fx || !v.fx || prev.fx.g !== v.fx.g) return; // first render or a new game
    if (v.phase === 'over') return; // the shell plays the win
    const seen = prev.fx.list.reduce((m, e) => Math.max(m, e.id), 0);
    const names = [];
    v.fx.list.forEach((e) => { if (e.id > seen && SFX_RANK.includes(e.sfx) && !names.includes(e.sfx)) names.push(e.sfx); });
    const q = []; // [name, opts, delay ms]
    const top = names.slice().sort((a, b) => SFX_RANK.indexOf(a) - SFX_RANK.indexOf(b)).slice(0, 2);
    let at = 0, diceAt = null;
    names.filter((nm) => top.includes(nm) || (nm === 'sting' && names.includes('dice'))).forEach((nm) => {
      if (nm === 'dice') {
        diceAt = at;
        q.push(['dice', null, at]);
        // The payout lands with the dice total (about 0.75 s): every player who collects gets a rising knock.
        const d = v.dice;
        if (d && d.total !== 7 && v.produced && v.produced.seq === d.seq) {
          const got = v.players.filter((p) => p.gains && Object.keys(p.gains).length).length;
          // ...when the flying icons land on the player panels (payFly), or with the total when nothing flies.
          const land = !canFly() ? 760 : document.body.classList.contains('board-3d') ? FLY_AT.d3 + 700 : FLY_AT.d2 + 700;
          for (let i = 0; i < Math.min(got, 3); i++) q.push(['pop', { rate: 1 + i * 0.12, force: true }, at + land + i * 110]);
        }
        at += 380;
      } else if (nm === 'sting') {
        // A 7: the dice land first, then the sting with the total (about 0.75 s).
        if (diceAt !== null) q.push(['sting', null, diceAt + 760]);
        else { q.push(['sting', null, at]); at += 380; }
      } else if (nm === 'title' || nm === 'ding') { q.push(['reveal', null, at]); at += 380; }
      else { q.push([nm, null, at]); at += 380; }
    });
    // One point from winning: a heartbeat, once per player as they get there.
    const near = (p) => p && !p.left && p.vp >= v.target - 1;
    if (v.phase === 'play' && v.players.some((p) => near(p) && !near((prev.players || []).find((x) => x.id === p.id)))) q.push(['heartbeat', { vol: 0.8 }, at + 500]);
    q.slice(0, 6).forEach(([nm, o, ms]) => { if (ms) setTimeout(() => api.sfx(nm, o || undefined), ms); else api.sfx(nm, o || undefined); });
  }

  // A fresh roll: the number pops big over the island for a moment (a 7 calls the robber).
  function rollPop(v, fresh) {
    if (!v.dice || v.phase !== 'play' || !fresh.has('p' + v.dice.seq)) return '';
    const seven = v.dice.total === 7;
    const red = v.dice.total === 6 || v.dice.total === 8;
    let sub = '';
    if (seven) sub = Rob() + '!';
    else if (v.produced && v.produced.seq === v.dice.seq) {
      const paid = RES.filter((r) => v.players.some((p) => p.gains && p.gains[r] > 0)).map((r) => resourceGlyph(r));
      const blocked = v.produced.hexes.includes(v.robber);
      sub = paid.length ? paid.join(' ') : blocked ? 'Blocked by the ' + ROB : 'Nobody collects';
    }
    return '<div class="co-rollpop' + (seven ? ' seven' : red ? ' red' : '') + '"><b>' + v.dice.total + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  // A finished trade: each side's cards slide across to the other.
  function swapHtml(v, fresh) {
    const sw = v.swap;
    if (!sw || v.phase !== 'play' || !fresh.has('x' + sw.id)) return '';
    const side = (who) => (who === 'bank' ? '<span class="co-swap-bank">🏦</span><b>Bank</b>'
      : who === 'all' ? '<span class="co-swap-bank">👥</span><b>Everyone</b>' : chip(P(v, who), 'sm') + '<b>' + esc(P(v, who).name) + '</b>');
    // A steal: one face-down card goes from the victim to the robber (the TV never knows which).
    const get = sw.steal ? '<span class="co-rc back">?</span>' : cardsText(sw.get);
    return '<div class="co-swap' + (sw.steal ? ' steal' : '') + '"><div class="co-swap-who l">' + side(sw.a) + '</div>' +
      '<div class="co-swap-lane"><span class="co-swap-cards ltr">' + cardsText(sw.give) + '</span><span class="co-swap-cards rtl">' + get + '</span></div>' +
      '<div class="co-swap-who r">' + side(sw.b) + '</div></div>';
  }

  function tv(el, v, api) {
    applyTheme(v);
    tvSounds(v, api);
    const fresh = freshSet(v);
    const many = v.players.length > 4;
    // 3D board (TV only, Settings toggle): one persistent WebGL canvas from colonists3d.js, re-attached after each render.
    const is3d = document.body.classList.contains('board-3d') && !!window.CO3D && window.CO3D.available();
    const flying = payFlyReady(v, fresh);
    tvSeq = v.dice ? v.dice.seq : null;
    const html = '<div class="co-tv co-skin-themed' + (many ? ' many' : '') + (is3d ? ' b3d' : '') + '">' +
      '<aside class="co-tv-left n' + v.players.length + '">' + v.players.map((p) => tvPlayer(v, p, flying)).join('') + '</aside>' +
      '<main class="co-tv-board">' + (is3d ? '<div class="co3d-host" id="co3d"></div>' : boardSvg(v, { fresh })) + rollPop(v, fresh) + swapHtml(v, fresh) +
        '<div class="co-maptag"><b>' + esc(v.map.name) + '</b><span>First to ' + v.target + ' points</span>' + (v.friendly ? '<span>Friendly ' + esc(ROB) + '</span>' : '') + '</div></main>' +
      '<aside class="co-tv-right">' + tvStatus(v, api) + diceBox(v, fresh, 'tv') + tradeHtml(v, { cls: 'tv' }) +
        tvCosts(v) + '<div class="co-log">' + logHtml(v, 7) + '</div>' + tvBank(v) + '</aside>' +
      overHtml(v, api, false) + '</div>';
    api.render(el, html);
    if (is3d) {
      const bc = document.body.classList;
      window.CO3D.render(el.querySelector('#co3d'), v, { skin: bc.contains('skin-clean') ? 'clean' : bc.contains('skin-party') ? 'party' : 'themed', fallback: () => boardSvg(v, { fresh }) });
    } else if (window.CO3D) window.CO3D.detach();
    if (flying) payFly(el, v, is3d);
  }

  // A paying roll: once the big number shows over the island, the resource icons fly from it to each player who collects.
  // Their +N chips then pop as the icons land (the .fly class delays them, colonists.css).
  let flySeq = null, tvSeq = null;
  const canFly = () => typeof Element !== 'undefined' && !!Element.prototype.animate &&
    !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function payFlyReady(v, fresh) {
    if (!v.dice || v.phase !== 'play' || v.dice.total === 7 || !v.produced || v.produced.seq !== v.dice.seq) return false;
    if (!fresh.has('p' + v.dice.seq) || !v.players.some((p) => p.gains && Object.keys(p.gains).length)) return false;
    return canFly();
  }
  const FLY_AT = { d2: 1100, d3: 1900 }; // when the number is up (the .co-rollpop delays in colonists.css, plus a beat)
  function payFly(el, v, is3d) {
    if (flySeq === v.dice.seq) return;
    flySeq = v.dice.seq;
    const seq = v.dice.seq;
    setTimeout(() => {
      if (tvSeq !== seq) return; // the next roll already came
      const pop = el.querySelector('.co-rollpop b');
      const rows = el.querySelectorAll('.co-tv-left .co-pl');
      if (!pop || !rows.length) return;
      const a = pop.getBoundingClientRect();
      const sx = a.left + a.width / 2, sy = a.top + a.height / 2;
      let k = 0;
      v.players.forEach((p, i) => {
        const row = rows[i];
        if (!row || !p.gains) return;
        const g = row.querySelector('.co-pl-gains') || row;
        const b = g.getBoundingClientRect();
        const tx = b.left + Math.min(b.width, 60) / 2, ty = b.top + b.height / 2;
        let n = 0;
        RES.forEach((r) => { for (let c = 0; c < Math.min(p.gains[r] || 0, 3) && n < 5; c++, n++, k++) flyIcon(r, sx, sy, tx, ty, i * 110 + n * 70); });
      });
    }, document.body.classList.contains('board-3d') && is3d ? FLY_AT.d3 : FLY_AT.d2);
  }
  function flyIcon(r, sx, sy, tx, ty, delay) {
    const s = document.createElement('div');
    s.className = 'co-fly r-' + r;
    s.innerHTML = resourceGlyph(r);
    s.style.left = sx + 'px'; s.style.top = sy + 'px';
    document.body.appendChild(s);
    const dx = tx - sx, dy = ty - sy, lift = -Math.max(40, Math.abs(dx) * 0.18);
    const at = (f, y, sc, o) => ({ transform: 'translate(-50%, -50%) translate(' + (dx * f).toFixed(1) + 'px, ' + (dy * f + y).toFixed(1) + 'px) scale(' + sc + ')', opacity: o });
    const an = s.animate([at(0, 0, 0.3, 0), at(0.3, lift, 1.25, 1), at(1, 0, 0.65, 0.95)], { duration: 760, delay, easing: 'cubic-bezier(.45, 0, .25, 1)', fill: 'both' });
    const done = () => { if (s.parentNode) s.remove(); };
    an.onfinish = done;
    setTimeout(done, delay + 1600);
  }

  // ---------------------------------------------------------------- phone: local UI state
  const ui = {
    tab: null, tsub: 'players', mode: null, board: false, bank: { give: null, get: null }, offer: { give: {}, want: {} }, discard: {}, pick: null, picked: [],
    counter: { open: false, id: null, give: {}, want: {} }, // my counter draft, from my side (give = what I give)
    spot: null // "Confirm placements": the picked spot { act, key, id } waiting for Confirm
  };
  let last = null;
  function rerender() { if (last) phone(last.el, last.v, last.api); }
  function resetOffer() { ui.offer = { give: {}, want: {} }; }
  // Open the counter builder, prefilled from my last counter, or else from the offer (seen from my side).
  function openCounter(v) {
    const tr = v.trade, me = v.me;
    if (!tr || !me || tr.from === me.id) return;
    const prev = tr.responses[me.id] === 'counter' && tr.counters ? tr.counters[me.id] : null;
    const give = {}, want = {};
    RES.forEach((r) => {
      const g = prev ? prev.want[r] : tr.want[r];
      const w = prev ? prev.give[r] : tr.give[r];
      if (g) give[r] = Math.min(g, me.hand[r]);
      if (w) want[r] = w;
    });
    ui.counter = { open: true, id: tr.id, give, want };
  }

  document.addEventListener('click', (e) => {
    const tgt = e.target.closest('.co-tgt');
    if (tgt && !tgt.dataset.co) { ui.mode = null; ui.spot = null; return; } // placed right away (confirm is off)
    // Confirm button: the shell sends the action (data-act); here we only forget the preview. The next view redraws.
    if (e.target.closest('.co-spotgo')) { ui.spot = null; ui.mode = null; ui.road2 = null; return; }
    const b = e.target.closest('[data-co]');
    if (!b || b.disabled || !last) return;
    const v = last.v, api = last.api, me = v.me;
    const d = b.dataset;
    switch (d.co) {
      case 'spot': ui.spot = { act: d.pa, key: d.pk, id: Number(d.pv) }; ui.road2 = null; break; // tap = preview only
      case 'road2': ui.road2 = Number(d.pv); break; // setup: the road that goes with the picked settlement
      case 'spotx': ui.spot = null; ui.road2 = null; break;
      case 'tab': ui.tab = ui.tab === d.tab ? null : d.tab; ui.pick = null; break;
      case 'mode': ui.mode = ui.mode === d.kind ? null : d.kind; ui.spot = null; break;
      case 'cancel': ui.mode = null; ui.spot = null; break;
      case 'board': ui.board = !ui.board; break;
      case 'bgive': ui.bank.give = ui.bank.give === d.res ? null : d.res; if (ui.bank.get === ui.bank.give) ui.bank.get = null; break;
      case 'bget': ui.bank.get = ui.bank.get === d.res ? null : d.res; break;
      case 'bgo': if (ui.bank.give && ui.bank.get) { api.action('bank', { give: ui.bank.give, get: ui.bank.get }); ui.bank = { give: null, get: null }; ui.tab = null; } break;
      case 'tsub': ui.tsub = d.sub; break;
      case 'step': {
        const draft = d.bag === 'counter' ? ui.counter : ui.offer;
        const bag = d.side === 'discard' ? ui.discard : draft[d.side];
        const cur = bag[d.res] || 0;
        let next = cur + Number(d.d);
        if (d.side !== 'want') next = Math.min(next, me ? me.hand[d.res] : 0);
        if (d.side === 'discard') { const tot = RES.reduce((a, r) => a + (ui.discard[r] || 0), 0); if (Number(d.d) > 0 && tot >= me.owes) next = cur; }
        next = Math.max(0, Math.min(next, 19));
        bag[d.res] = next;
        if (d.side === 'give' && next > 0) draft.want[d.res] = 0;
        if (d.side === 'want' && next > 0) draft.give[d.res] = 0;
        break;
      }
      case 'offer': api.action('offer', { give: ui.offer.give, want: ui.offer.want }); break;
      case 'ctrOpen': openCounter(v); break;
      case 'ctrClose': ui.counter.open = false; break;
      case 'ctrSend':
        api.action('counter', { id: ui.counter.id, give: ui.counter.give, want: ui.counter.want });
        ui.counter.open = false;
        break;
      case 'clearOffer': resetOffer(); break;
      case 'discard': api.action('discard', { cards: ui.discard }); break;
      case 'discAuto': {
        // Give back from the biggest piles first, one card at a time, so the hand stays as varied as it can.
        const me = v.me, left = {}, pick = {};
        RES.forEach((r) => { left[r] = me.hand[r] || 0; });
        for (let i = 0; i < me.owes; i++) {
          const r = RES.reduce((a, b) => (left[b] > left[a] ? b : a), RES[0]);
          if (!left[r]) break;
          left[r]--; pick[r] = (pick[r] || 0) + 1;
        }
        ui.discard = pick;
        break;
      }
      case 'pick': ui.pick = d.card; ui.picked = []; break;
      case 'pickres':
        if (ui.pick === 'monopoly') ui.picked = [d.res];
        else { ui.picked.push(d.res); if (ui.picked.length > 2) ui.picked = ui.picked.slice(-2); }
        break;
      case 'unpick': ui.picked.splice(Number(d.i), 1); break;
      case 'pickgo':
        if (ui.pick === 'plenty' && ui.picked.length === 2) api.action('playDev', { card: 'plenty', a: ui.picked[0], b: ui.picked[1] });
        if (ui.pick === 'monopoly' && ui.picked.length === 1) api.action('playDev', { card: 'monopoly', res: ui.picked[0] });
        ui.pick = null; ui.picked = []; ui.tab = null;
        break;
      case 'pickcancel': ui.pick = null; ui.picked = []; break;
      default: return;
    }
    rerender();
  });

  // Keep the local UI honest with the latest view.
  function tidyUi(v) {
    const me = v.me;
    const t = v.turn;
    // Trade ids restart every game: forget the last game's offer and counter ids on a rematch.
    const g = v.fx && v.fx.g;
    if (g && ui.game !== g) { ui.game = g; ui.sentTrade = null; ui.counter = { open: false, id: null, give: {}, want: {} }; resetOffer(); ui.tab = null; }
    const main = !!(me && me.myTurn && t && t.step === 'main');
    // The Trade sheet is for my own turn: fold it when my turn ends so it doesn't sit there saying "not your turn".
    const mine = !!(me && me.myTurn);
    if (ui.wasMine && !mine && ui.tab === 'trade') ui.tab = null;
    ui.wasMine = mine;
    if (!main) { ui.mode = null; ui.bank = { give: null, get: null }; }
    if (ui.mode && !(me.can[ui.mode])) ui.mode = null;
    if (!me || me.must !== 'discard') ui.discard = {};
    if (ui.pick && !(me && me.dev.some((c) => c.type === ui.pick && c.canPlay))) { ui.pick = null; ui.picked = []; }
    if (me) RES.forEach((r) => { if ((ui.offer.give[r] || 0) > me.hand[r]) ui.offer.give[r] = me.hand[r]; });
    if (ui.bank.give && me && me.hand[ui.bank.give] < me.rates[ui.bank.give]) ui.bank.give = null;
    // A fresh offer of mine: clear the draft and fold the Trade tab (the offer card shows up top).
    if (v.trade && me && v.trade.from === me.id && ui.sentTrade !== v.trade.id) { ui.sentTrade = v.trade.id; resetOffer(); ui.tab = null; }
    // The counter builder only answers the offer it was opened for.
    const tr = v.trade;
    if (ui.counter.open && (!tr || !me || me.left || tr.id !== ui.counter.id || tr.from === me.id)) ui.counter.open = false;
    if (ui.counter.open) RES.forEach((r) => { if ((ui.counter.give[r] || 0) > me.hand[r]) ui.counter.give[r] = me.hand[r]; });
  }

  // ---------------------------------------------------------------- phone: pieces
  function bannerInfo(v) {
    const me = v.me;
    const t = v.turn;
    const cur = P(v, v.current);
    let big = '', small = '', mine = false;
    if (v.phase === 'setup') {
      const nth = v.setup.round === 1 ? 'first' : 'second';
      if (me && me.must === 'settlement') { mine = true; big = 'Place your ' + nth + ' settlement'; small = v.setup.round === 2 || v.startBoth ? 'You collect the tiles next to it.' : 'Tap a glowing spot. Good numbers have more dots.'; }
      else if (me && me.must === 'road') { mine = true; big = 'Now place a road'; small = 'It must touch the settlement you just placed.'; }
      else { big = esc(cur.name) + ' is placing'; small = v.setup.step === 'settlement' ? 'their ' + nth + ' settlement' : 'a road'; }
    } else if (v.phase === 'play' && t) {
      if (me && me.must === 'discard') { mine = true; big = 'Discard ' + me.owes + ' cards'; small = 'A 7 was rolled and you hold ' + me.cards + '.'; }
      else if (me && me.myTurn) {
        mine = true;
        if (t.step === 'roll') { big = 'Your turn!'; small = 'Roll the dice to collect resources.'; }
        else if (t.step === 'discard') { big = 'Waiting for discards'; small = Object.keys(v.discard || {}).map((pid) => esc(P(v, pid).name)).join(', ') + ' must discard.'; }
        else if (t.step === 'robber') { big = 'Move the ' + ROB; small = 'Tap a tile to block it and rob a neighbor.'; }
        else if (t.step === 'steal') { big = 'Pick who to rob'; small = 'You take 1 random card.'; }
        else if (t.step === 'roads') { big = 'Place ' + t.freeRoads + ' free road' + (t.freeRoads === 1 ? '' : 's'); small = 'Tap a glowing spot.'; }
        else if (ui.mode) { big = 'Build a ' + ui.mode; small = 'Tap a glowing spot on the board.'; }
        else {
          big = 'Build, trade or end turn';
          const rolled = v.dice && v.dice.pid === me.id && t.rolled ? 'You rolled ' + v.dice.total + '. ' : '';
          small = rolled + 'You have ' + me.cards + ' card' + (me.cards === 1 ? '' : 's') + '.';
        }
      } else {
        const st = statusText(v);
        big = esc(cur.name) + "'s turn"; small = st.big;
        if (me && t.step === 'discard' && !me.owes) small = 'Waiting for discards';
      }
    }
    return { big, small, mine, color: mine && me ? me.color : cur.color };
  }
  // withScore: phones-only has no "You are Red / VP" line, so the banner carries your color and score.
  function phBanner(v, withScore) {
    const b = bannerInfo(v);
    const me = v.me;
    const score = withScore && me ? '<span class="co-ph-score" style="--pc:' + me.color + '" title="Your points"><i></i><b class="' + vpKey(me.vp) + '">' + me.vp + '</b>/' + v.target + '</span>' : '';
    return '<div class="co-ph-banner' + (b.mine ? ' mine' : '') + '" style="--pc:' + b.color + '">' +
      '<div class="co-ph-banner-txt"><b>' + b.big + '</b><small>' + b.small + '</small></div>' + timerHtml(v) + score + '</div>';
  }
  // Cards you just got or lost float a +n / -n chip over the card. The tag swaps between i and em on each
  // change so the chip is a new node (and its animation plays again) even when two changes come close together.
  const handMem = { key: null, hand: null, d: {} };
  function trackHand(v) {
    const me = v.me;
    if (!me) return;
    const key = (v.fx && v.fx.g) + ':' + me.id;
    if (handMem.key !== key) { handMem.key = key; handMem.hand = Object.assign({}, me.hand); handMem.d = {}; return; }
    RES.forEach((r) => {
      const diff = me.hand[r] - (handMem.hand[r] || 0);
      if (diff) { const old = handMem.d[r]; handMem.d[r] = { n: diff, at: Date.now(), k: old ? old.k + 1 : 0 }; }
    });
    handMem.hand = Object.assign({}, me.hand);
  }
  function handDelta(r) {
    const d = handMem.d[r];
    if (!d || Date.now() - d.at > 1700) return '';
    const tag = d.k % 2 ? 'em' : 'i';
    return '<' + tag + ' class="co-dl ' + (d.n > 0 ? 'up' : 'down') + '">' + (d.n > 0 ? '+' : '−') + Math.abs(d.n) + '</' + tag + '>';
  }
  function phHand(v, small) {
    const me = v.me;
    return '<div class="co-hand' + (small ? ' sm' : '') + '">' + RES.map((r) => '<div class="co-card r-' + r + (me.hand[r] ? '' : ' zero') + '"><span class="co-card-ic">' + resourceGlyph(r) + '</span><b>' + me.hand[r] + '</b><small' + (LABEL[r].split(' ').some((w) => w.length > 9) ? ' class="long"' : '') + '>' + esc(LABEL[r]) + '</small>' + (themed() && !small ? '<small class="co-card-base">' + BASE_LABEL[r] + '</small>' : '') + handDelta(r) + '</div>').join('') + '</div>';
  }
  // TV mode: the phone has no log, so a private line shows under the banner for a few seconds.
  function phNews(v, fresh) {
    const e = newsOf(v).filter((x) => fresh.has('l' + x.id)).pop();
    return e ? '<div class="co-news k-' + e.kind + '">' + (LOG_ICON[e.kind] || '•') + ' ' + esc(e.text) + '</div>' : '';
  }
  function phTop(v) {
    const me = v.me;
    const p = P(v, me.id);
    return '<div class="co-me" style="--pc:' + me.color + '"><span class="co-me-piece"></span><span class="co-me-name">You are <b>' + esc(me.colorName) + '</b></span>' +
      badgeRow(p) + '<span class="co-me-vp"><b class="' + vpKey(me.vp) + '">' + me.vp + '</b>/' + v.target + ' VP</span></div>';
  }
  function needsBoard(v) {
    const me = v.me;
    if (!me) return null;
    if (me.must === 'settlement') return { settle: me.spots.settle };
    if (me.must === 'road') return { road: me.spots.road };
    if (me.must === 'robber') return { hex: me.spots.hex };
    if (me.must === 'roads') return { road: me.spots.road, zoom: true };
    if (ui.mode === 'road') return { road: me.spots.road, zoom: true };
    if (ui.mode === 'settlement') return { settle: me.spots.settle, zoom: true };
    if (ui.mode === 'city') return { city: me.spots.city, zoom: true };
    return null;
  }
  function splitTargets(targets) {
    const tg = Object.assign({}, targets || {});
    const zoom = !!tg.zoom;
    delete tg.zoom;
    return { tg, zoom };
  }
  // Phones-only: the board always sits on top (colonist.io style).
  function phBoardInline(v, fresh, targets) {
    const { tg, zoom } = splitTargets(targets);
    return '<div class="co-ph-board' + (targets ? ' placing' : '') + '">' + boardSvg(v, Object.assign({ fresh, targets: tg, zoom }, pickOpts(v))) +
      (v.dice ? '<div class="co-ph-dice">' + diceBox(v, fresh, 'mini') + '</div>' : '') + '</div>';
  }
  // Board options for "Confirm placements": taps preview, the picked spot shows as a see-through piece.
  function pickOpts(v) { return v.confirm && v.me ? { confirm: true, preview: ui.spot, me: v.me.id, road2: comboRoads(v), road2Pick: ui.road2 } : {}; }
  // Setup with Confirm on: once a settlement spot is picked, its roads light up too, so settlement + road
  // take one Confirm (3 taps a round instead of 4).
  function comboRoads(v) {
    if (v.phase !== 'setup' || !ui.spot || ui.spot.act !== 'settle') return [];
    return v.board.edges.map((e, i) => ({ e, i })).filter(({ e }) => e.a === ui.spot.id || e.b === ui.spot.id)
      .filter(({ i }) => !v.roads.some((r) => r.e === i)).map(({ i }) => i);
  }
  // Under the board while placing: a hint, or the big Confirm button once a spot is picked.
  function spotBar(v, targets) {
    if (!targets || !v.confirm) return '';
    const sp = ui.spot;
    if (!sp || !SPOT[sp.act]) return '<div class="co-spothint">👆 Tap a glowing spot, then confirm it.</div>';
    if (sp.act === 'settle' && v.phase === 'setup') {
      const both = ui.road2 !== null && ui.road2 !== undefined && comboRoads(v).includes(ui.road2);
      return (both ? '' : '<div class="co-spothint">Now tap a road next to it.</div>') +
        '<div class="co-spotbar"><button class="btn btn-ghost" data-co="spotx">Choose another</button>' +
        (both ? '<button class="btn btn-green btn-big grow co-spotgo" data-act="settleRoad" data-vertex="' + sp.id + '" data-edge="' + ui.road2 + '">✓ Place settlement + road</button>'
          : '<button class="btn btn-ghost grow co-spotgo" data-act="settle" data-vertex="' + sp.id + '">Settlement only</button>') + '</div>';
    }
    return '<div class="co-spotbar"><button class="btn btn-ghost" data-co="spotx">Choose another</button>' +
      '<button class="btn btn-green btn-big grow co-spotgo" data-act="' + sp.act + '" data-' + sp.key + '="' + sp.id + '">✓ ' + SPOT[sp.act].label + '</button></div>';
  }
  // TV mode: the board pops up full screen only when you place something or tap Board.
  function phBoardOverlay(v, fresh, targets) {
    const { tg, zoom } = splitTargets(targets);
    const b = bannerInfo(v);
    const me = v.me;
    let btn = '';
    if (ui.mode) btn = '<button class="btn btn-ghost btn-sm" data-co="cancel">Cancel</button>';
    else if (me && me.must === 'roads') btn = '<button class="btn btn-ghost btn-sm" data-act="skipRoads">Done</button>';
    else if (!targets) btn = '<button class="btn btn-primary btn-sm" data-co="board">Close</button>';
    const title = targets ? b.big : 'The island';
    const sub = !targets ? 'The TV shows the same board.' : v.confirm && ui.spot ? 'Happy with it? Tap the green button.' : v.confirm ? b.small.replace(/\.$/, '') + ', then confirm.' : b.small;
    return '<div class="co-overlay"><div class="co-ov-head" style="--pc:' + (me ? me.color : '#fff') + '"><div class="co-ov-txt"><b>' + title + '</b><small>' + sub + '</small></div>' + timerHtml(v) + btn + '</div>' +
      '<div class="co-ov-board' + (targets ? ' placing' : '') + '">' + boardSvg(v, Object.assign({ fresh, targets: tg, zoom }, targets ? pickOpts(v) : {})) + '</div>' +
      '<div class="co-ov-foot">' + spotBar(v, targets) + phHand(v, true) + '</div></div>';
  }
  function phMain(v, api) {
    const me = v.me;
    const t = v.turn;
    if (v.phase !== 'play' || !t) return '';
    if (me.must === 'discard') return phDiscard(v);
    if (!me.myTurn) return '';
    if (t.step === 'roll') {
      const knight = me.dev.find((c) => c.type === 'knight' && c.canPlay);
      return '<div class="co-act"><button class="btn btn-primary btn-big btn-block co-roll" data-act="roll">🎲 ROLL DICE</button>' +
        (knight ? '<button class="btn btn-ghost btn-block" data-act="playDev" data-card="knight">⚔️ Play a Knight first</button>' : '') + '</div>';
    }
    if (t.step === 'steal') {
      return '<div class="co-act co-steal">' + v.stealFrom.map((pid) => { const p = P(v, pid); return '<button class="co-steal-btn" data-act="steal" data-target="' + pid + '" style="--pc:' + p.color + '">' + chip(p, 'lg') + '<span><b>' + esc(p.name) + '</b><small>' + PG.plural(p.cards, 'card') + '</small></span></button>'; }).join('') + '</div>';
    }
    if (t.step === 'roads') return '<div class="co-act"><button class="btn btn-ghost btn-block" data-act="skipRoads">Done placing roads</button></div>';
    if (t.step === 'main') {
      if (ui.mode) return '<div class="co-act"><button class="btn btn-ghost btn-block" data-co="cancel">Cancel</button></div>';
      return '<div class="co-act"><button class="btn btn-green btn-big btn-block" data-act="endTurn">END TURN ➜</button></div>';
    }
    return '';
  }
  function phDiscard(v) {
    const me = v.me;
    const picked = RES.reduce((a, r) => a + (ui.discard[r] || 0), 0);
    return '<div class="co-panel co-discard"><div class="co-panel-title">Pick ' + me.owes + ' to give back <span class="co-count' + (picked === me.owes ? ' ok' : '') + '">' + picked + ' / ' + me.owes + '</span></div>' +
      '<div class="co-steppers">' + RES.map((r) => stepper('discard', r, ui.discard[r] || 0, me.hand[r] === 0, me.hand[r])).join('') + '</div>' +
      '<button class="btn btn-red btn-block" data-co="discard"' + (picked === me.owes ? '' : ' disabled') + '>Discard ' + me.owes + ' cards</button>' +
      (picked ? '' : '<p class="center"><button class="link-btn" data-co="discAuto">Pick for me (from my biggest piles)</button></p>') + '</div>';
  }
  function stepper(side, r, val, off, max) {
    return '<div class="co-stepper r-' + r + (off ? ' off' : '') + '"><span class="co-stepper-ic">' + resourceGlyph(r) + (max !== undefined ? '<small>' + max + '</small>' : '') + '</span>' +
      '<button data-co="step" data-side="' + side + '" data-res="' + r + '" data-d="-1"' + (val ? '' : ' disabled') + '>−</button>' +
      '<b>' + val + '</b><button data-co="step" data-side="' + side + '" data-res="' + r + '" data-d="1"' + (off ? ' disabled' : '') + '>+</button></div>';
  }
  // Cost icons; with a hand, the ones you are missing are faded so you can see what you still need.
  function costIcons(cost, hand) {
    return Object.keys(cost).map((r) => Array.from({ length: cost[r] }, (_, i) => hand && (hand[r] || 0) <= i ? '<i class="miss">' + resourceGlyph(r) + '</i>' : resourceGlyph(r)).join('')).join('');
  }
  function phBuild(v) {
    const me = v.me;
    const t = v.turn;
    const main = me.myTurn && t && t.step === 'main';
    const p = P(v, me.id);
    return '<div class="co-bgrid">' + BUILD.filter((b) => b.kind !== 'dev' || v.devOn).map((b) => {
      const cost = v.costs[b.kind === 'dev' ? 'dev' : b.kind];
      const can = main && me.can[b.kind];
      const left = b.piece ? p.pieces[b.piece] + ' left' : v.deckLeft + ' left';
      const act = b.kind === 'dev' ? 'data-act="buyDev"' : 'data-co="mode" data-kind="' + b.kind + '"';
      return '<button class="co-btile' + (ui.mode === b.kind ? ' on' : '') + '" ' + act + (can ? '' : ' disabled') + '>' +
        '<span class="co-btile-ic">' + b.icon + '</span><b>' + (b.kind === 'dev' ? 'Dev card' : b.name) + '</b>' +
        '<span class="co-btile-cost">' + costIcons(cost, me.hand) + '</span><small>' + left + '</small></button>';
    }).join('') + '</div>';
  }
  // Trade sheet: Bank or Players, one at a time, so each fits the screen with big taps.
  function phTrade(v) {
    const me = v.me;
    const t = v.turn;
    const main = me.myTurn && t && t.step === 'main';
    if (!main) return '<p class="co-note">Trading opens on your turn, after you roll. You can answer or counter offers any time.</p>' + phRates(v);
    const sub = ui.tsub === 'bank' ? 'bank' : 'players';
    let h = '<div class="seg co-tsub"><button class="' + (sub === 'players' ? 'on' : '') + '" data-co="tsub" data-sub="players">🤝 Players</button><button class="' + (sub === 'bank' ? 'on' : '') + '" data-co="tsub" data-sub="bank">🏦 Bank</button></div>';
    if (sub === 'bank') {
      const g = ui.bank.give, gt = ui.bank.get;
      h += '<div class="co-panel"><div class="co-sub">You give</div><div class="co-chips">' +
        RES.map((r) => '<button class="co-chip r-' + r + (g === r ? ' on' : '') + '" data-co="bgive" data-res="' + r + '"' + (me.hand[r] >= me.rates[r] ? '' : ' disabled') + '>' + resourceGlyph(r) + '<small>' + me.rates[r] + ':1</small></button>').join('') + '</div>' +
        '<div class="co-sub">You get</div><div class="co-chips">' +
        RES.map((r) => '<button class="co-chip r-' + r + (gt === r ? ' on' : '') + '" data-co="bget" data-res="' + r + '"' + (r !== g && v.bank[r] > 0 ? '' : ' disabled') + '>' + resourceGlyph(r) + '<small>' + v.bank[r] + '</small></button>').join('') + '</div>' +
        '<button class="btn btn-primary btn-big btn-block" data-co="bgo"' + (g && gt ? '' : ' disabled') + '>' + (g && gt ? 'Trade ' + me.rates[g] + ' ' + resourceGlyph(g) + ' for 1 ' + resourceGlyph(gt) : 'Pick both sides') + '</button></div>';
      return h;
    }
    const give = ui.offer.give, want = ui.offer.want;
    const sum = (o) => RES.reduce((a, r) => a + (o[r] || 0), 0);
    h += '<div class="co-panel">' + tradeBuilder(me, ui.offer, 'offer') +
      '<div class="row"><button class="btn btn-ghost" data-co="clearOffer">Clear</button><button class="btn btn-primary btn-big grow" data-co="offer"' + (sum(give) && sum(want) ? '' : ' disabled') + '>' + (v.trade && v.trade.from === me.id ? 'Replace offer' : 'Send offer') + '</button></div></div>';
    return h;
  }
  // Trade and Cards open as a full-screen sheet on top (one task per screen), with the hand along the bottom.
  function phSheet(v) {
    if (!ui.tab) return '';
    const me = v.me;
    const isTrade = ui.tab === 'trade';
    const title = isTrade ? 'Trade' : 'Development cards';
    const sub = isTrade ? (me.myTurn && v.turn && v.turn.step === 'main' ? 'Offer cards to everyone, or swap with the bank.' : me.myTurn && v.turn && v.turn.step === 'roll' ? 'Roll the dice first, then you can trade.' : 'Not your turn yet.') : 'Play one card per turn.';
    return '<div class="co-overlay co-cover co-sheet"><div class="co-ov-head" style="--pc:' + me.color + '"><div class="co-ov-txt"><b>' + title + '</b><small>' + sub + '</small></div>' +
      '<button class="btn btn-ghost btn-sm" data-co="tab" data-tab="' + ui.tab + '">Close</button></div>' +
      '<div class="co-cbody">' + (isTrade ? phTrade(v) : phCards(v)) + '</div>' +
      '<div class="co-ov-foot">' + phHand(v, true) + '</div></div>';
  }
  // The trade builder (offers and counters): one compact row per resource, what you give and what you get.
  // The small number on the icon is how many you hold.
  function tradeBuilder(me, draft, bagName) {
    const step = (side, r, val, maxed) => '<span class="co-tb-step' + (val ? ' on' : '') + '">' +
      '<button data-co="step" data-bag="' + bagName + '" data-side="' + side + '" data-res="' + r + '" data-d="-1"' + (val ? '' : ' disabled') + '>−</button><b>' + val + '</b>' +
      '<button data-co="step" data-bag="' + bagName + '" data-side="' + side + '" data-res="' + r + '" data-d="1"' + (maxed ? ' disabled' : '') + '>+</button></span>';
    return '<div class="co-tb"><div class="co-tb-row head"><span></span><small>You give</small><small>You get</small></div>' +
      RES.map((r) => {
        const g = draft.give[r] || 0, w = draft.want[r] || 0;
        return '<div class="co-tb-row r-' + r + '"><span class="co-tb-ic">' + resourceGlyph(r) + '<small>' + me.hand[r] + '</small></span>' +
          step('give', r, g, g >= me.hand[r]) + step('want', r, w, w >= 19) + '</div>';
      }).join('') + '</div>';
  }
  function phRates(v) {
    const me = v.me;
    const special = RES.filter((r) => me.rates[r] < 4);
    if (!special.length) return '';
    return '<p class="co-note">Your harbors: ' + special.map((r) => resourceGlyph(r) + ' ' + me.rates[r] + ':1').join(' · ') + '</p>';
  }
  function phCards(v) {
    const me = v.me;
    if (!v.devOn) return '<p class="co-note">Development cards are off in this game.</p>';
    if (ui.pick) {
      const isMono = ui.pick === 'monopoly';
      const need = isMono ? 1 : 2;
      return '<div class="co-panel"><div class="co-panel-title">' + DEV[ui.pick].icon + ' ' + DEV[ui.pick].name + '</div><p class="co-note">' + (isMono ? 'Pick the resource to take from everyone.' : 'Pick 2 cards from the bank (can be the same).') + '</p>' +
        '<div class="co-chips">' + RES.map((r) => '<button class="co-chip r-' + r + (ui.picked.includes(r) ? ' on' : '') + '" data-co="pickres" data-res="' + r + '"' + (!isMono && v.bank[r] < 1 ? ' disabled' : '') + '>' + resourceGlyph(r) + '<small' + (LABEL[r].split(' ').some((w) => w.length > 9) ? ' class="long"' : '') + '>' + esc(LABEL[r]) + '</small></button>').join('') + '</div>' +
        (isMono ? '' : '<div class="co-picked">' + [0, 1].map((i) => ui.picked[i] ? '<button class="co-pick-slot r-' + ui.picked[i] + '" data-co="unpick" data-i="' + i + '">' + resourceGlyph(ui.picked[i]) + '</button>' : '<span class="co-pick-slot empty">?</span>').join('') + '</div>') +
        '<div class="row"><button class="btn btn-ghost grow" data-co="pickcancel">Back</button><button class="btn btn-primary grow" data-co="pickgo"' + (ui.picked.length === need ? '' : ' disabled') + '>Play</button></div></div>';
    }
    if (!me.dev.length) return '<p class="co-note">No development cards yet. Buy one from Build for ' + costIcons(v.costs.dev) + '.</p>';
    const groups = {};
    me.dev.forEach((c) => { const g = groups[c.type] = groups[c.type] || { n: 0, play: false, fresh: 0 }; g.n++; if (c.canPlay) g.play = true; if (c.fresh) g.fresh++; });
    const played = me.myTurn && v.turn && v.turn.devPlayed && me.dev.some((c) => c.type !== 'vp');
    return '<div class="co-devs">' + Object.keys(DEV).filter((k) => groups[k]).map((k) => {
      const g = groups[k];
      let btn = '';
      if (k === 'vp') btn = '<span class="co-dev-tag">+' + g.n + ' VP</span>';
      else if (g.play) btn = k === 'plenty' || k === 'monopoly' ? '<button class="btn btn-primary btn-sm" data-co="pick" data-card="' + k + '">Play</button>' : '<button class="btn btn-primary btn-sm" data-act="playDev" data-card="' + k + '">Play</button>';
      else if (g.fresh === g.n) btn = '<span class="co-dev-tag">New: next turn</span>';
      else if (k === 'roads' && me.myTurn && !me.roadRoom && v.turn && !v.turn.devPlayed) btn = '<span class="co-dev-tag">No room</span>';
      return '<div class="co-dev d-' + k + '"><span class="co-dev-ic">' + DEV[k].icon + '</span><span class="co-dev-txt"><b>' + DEV[k].name + (g.n > 1 ? ' ×' + g.n : '') + '</b><small>' + DEV[k].text + '</small></span>' + btn + '</div>';
    }).join('') + '</div>' + (played ? '<p class="co-note">One development card per turn.</p>' : '');
  }
  // Someone else's offer: Accept, No thanks or Counter. In phones-only mode it also lists the other answers.
  function phIncoming(v, phonesMode) {
    const me = v.me;
    const tr = v.trade;
    if (!tr || !me || tr.from === me.id || me.left) return '';
    const from = P(v, tr.from);
    const can = enough(me.hand, tr.want);
    const mine = tr.responses[me.id];
    const myC = mine === 'counter' && tr.counters ? tr.counters[me.id] : null; // offerer's side: give = I get, want = I give
    const ans = (answer, label, cls, off) => '<button class="btn ' + cls + ' grow" data-act="respond" data-answer="' + answer + '" data-id="' + tr.id + '"' + (off ? ' disabled' : '') + '>' + label + '</button>';
    const ctr = (label) => '<button class="btn btn-primary grow" data-co="ctrOpen">↩ ' + label + '</button>';
    let state = '', row;
    if (mine === 'accept') {
      state = '<div class="co-incoming-state ok">✓ You accepted. Waiting for ' + esc(from.name) + '.</div>';
      row = ans('decline', 'Take back', 'btn-ghost') + ctr('Counter');
    } else if (myC) {
      state = '<div class="co-incoming-state ctr">↩ Your counter: you give ' + cardsText(myC.want) + ' for ' + cardsText(myC.give) + '</div>';
      row = ans('decline', 'No thanks', 'btn-ghost') + ctr('Change') + ans('accept', 'Accept', 'btn-green', !can);
    } else {
      if (mine === 'decline') state = '<div class="co-incoming-state">You said no thanks.</div>';
      row = (mine === 'decline' ? '' : ans('decline', 'No thanks', 'btn-ghost')) + ctr('Counter') + ans('accept', 'Accept', 'btn-green', !can);
    }
    // Phones only: nobody sees a TV, so show how everyone else answered (counters are public).
    let others = '';
    if (phonesMode) {
      others = v.players.filter((p) => p.id !== tr.from && p.id !== me.id && !p.left).map((p) => {
        const r = tr.responses[p.id];
        const c = r === 'counter' && tr.counters ? tr.counters[p.id] : null;
        const txt = c ? '↩ gives ' + cardsText(c.want) + ' for ' + cardsText(c.give) : r === 'accept' ? '✓ Accepts' : r === 'decline' ? '✗ No thanks' : '… Thinking';
        return '<div class="co-oth ' + (c ? 'counter' : r || 'wait') + '">' + chip(p, 'sm') + '<b>' + esc(p.name) + '</b><span>' + txt + '</span></div>';
      }).join('');
      if (others) others = '<div class="co-oths">' + others + '</div>';
    }
    return '<div class="co-incoming" style="--pc:' + from.color + '"><div class="co-trade-head">' + chip(from, 'sm') + '<span><b>' + esc(from.name) + '</b> offers a trade</span></div>' +
      '<div class="co-trade-body"><div class="co-trade-side"><small>You get</small><div>' + cardsText(tr.give) + '</div></div><div class="co-trade-arrow">⇄</div><div class="co-trade-side"><small>You give</small><div>' + cardsText(tr.want) + '</div></div></div>' +
      state + '<div class="row co-ans">' + row + '</div>' +
      (can || mine === 'counter' ? '' : '<p class="co-note">You do not have the cards they want. You can still counter.</p>') + others + '</div>';
  }
  // My open offer: every answer, Trade with anyone who accepted, Accept a counter, or Cancel.
  function phOutgoing(v) {
    const me = v.me;
    const tr = v.trade;
    if (!tr || !me || tr.from !== me.id) return '';
    return '<div class="co-panel co-out" style="--pc:' + me.color + '"><div class="co-panel-title"><span>Your offer</span><button class="btn btn-ghost btn-sm" data-act="cancelOffer">Cancel offer</button></div>' +
      tradeTable(v, { act: true }) + '</div>';
  }
  // Counter builder: full screen on top, prefilled from the offer (from my side).
  function phCounter(v) {
    const me = v.me;
    const tr = v.trade;
    if (!ui.counter.open || !tr || !me) return '';
    const from = P(v, tr.from);
    const c = ui.counter;
    const sum = (o) => RES.reduce((a, r) => a + (o[r] || 0), 0);
    const same = RES.every((r) => (c.give[r] || 0) === (tr.want[r] || 0) && (c.want[r] || 0) === (tr.give[r] || 0));
    const ok = sum(c.give) > 0 && sum(c.want) > 0;
    return '<div class="co-overlay co-cover"><div class="co-ov-head" style="--pc:' + from.color + '"><div class="co-ov-txt"><b>Counter ' + esc(from.name) + '</b>' +
      '<small>Their offer: you get ' + cardsText(tr.give) + ' for ' + cardsText(tr.want) + '</small></div><button class="btn btn-ghost btn-sm" data-co="ctrClose">Back</button></div>' +
      '<div class="co-cbody">' + tradeBuilder(me, c, 'counter') +
      '<p class="co-note">' + (same ? 'Same as their offer. Sending it counts as Accept.' : 'Change the amounts, then send. ' + esc(from.name) + ' can take it or leave it.') + '</p></div>' +
      '<div class="co-ov-foot"><button class="btn btn-primary btn-big btn-block" data-co="ctrSend"' + (ok ? '' : ' disabled') + '>' + (same ? 'Accept their offer' : 'Send counter') + '</button></div></div>';
  }
  // Phones only: everyone at a glance, with a thin score race bar. Others show public points;
  // your own row shows your real total (your hidden VP cards are yours to see).
  function phPlayers(v) {
    return '<div class="co-mini-players">' + v.players.map((p) => {
      const turn = v.current === p.id && v.phase !== 'over';
      const mine = v.me && v.me.id === p.id;
      const vp = mine ? v.me.vp : p.vp;
      return '<div class="co-mp' + (turn ? ' turn' : '') + (mine ? ' me' : '') + (p.left ? ' gone' : !p.connected ? ' away' : '') + '" style="--pc:' + p.color + '">' + chip(p) +
        '<span class="co-mp-name"><b>' + esc(p.name) + (mine ? ' (you)' : '') + '</b><small>' + (p.longest ? '🛣️ ' : '') + (p.army ? '⚔️ ' : '') + (p.left ? 'left' : !p.connected ? 'away' : turn ? 'playing' : '') + '</small></span>' +
        '<span class="co-mp-st"><i class="co-mini res"></i>' + p.cards + '</span>' + (v.devOn ? '<span class="co-mp-st"><i class="co-mini dev"></i>' + p.dev + '</span>' : '') +
        '<span class="co-mp-vp ' + vpKey(vp) + '">' + vp + '</span>' +
        '<span class="co-mp-race"><i style="width:' + Math.max(0, Math.min(100, Math.round(100 * vp / v.target))) + '%"></i></span></div>';
    }).join('') + '</div>';
  }
  // Phones stay silent; a short buzz marks the moments that need you (your turn, a discard, a new offer to you).
  let buzzView = null;
  function phoneBuzz(v, api) {
    if (v === buzzView) return;
    buzzView = v;
    const pv = api.prev, me = v.me;
    if (!pv || !pv.me || !me || !navigator.vibrate || v.phase === 'over') return;
    let pat = null;
    const mine = (x) => !!(x.me && x.me.id === x.current && (x.phase === 'setup' || x.phase === 'play'));
    if (me.must === 'discard' && pv.me.must !== 'discard') pat = [80];
    else if (mine(v) && !mine(pv)) pat = [40, 60, 40];
    else if (v.trade && v.trade.from !== me.id && (!pv.trade || pv.trade.id !== v.trade.id)) pat = [25];
    if (pat) { try { navigator.vibrate(pat); } catch (e) { /* not allowed before a tap */ } }
  }
  function phone(el, v, api) {
    applyTheme(v);
    last = { el, v, api };
    phoneBuzz(v, api);
    const fresh = freshSet(v);
    trackHand(v);
    const me = v.me;
    const phonesMode = api.mode === 'phones';
    if (!me) {
      api.render(el, '<div class="co-ph">' + phBanner(v) + '<div class="co-ph-board">' + boardSvg(v, { fresh }) + '</div>' +
        '<div class="co-watch">You are watching this game.</div>' + phPlayers(v) + tradeHtml(v, {}) + '<div class="co-log ph">' + logHtml(v, 6) + '</div>' + overHtml(v, api, true) + '</div>');
      return;
    }
    tidyUi(v);
    if (v.phase === 'over') {
      // The final island is on the TV; the phone keeps to one screen (winner, scores, buttons).
      api.render(el, '<div class="co-ph">' + overHtml(v, api, true) + '</div>');
      return;
    }
    const targets = needsBoard(v);
    // A picked spot stays only while it is still a legal choice right now.
    if (ui.spot && !(v.confirm && targets && SPOT[ui.spot.act] && (targets[SPOT[ui.spot.act].list] || []).includes(ui.spot.id))) ui.spot = null;
    if (!ui.spot) ui.road2 = null;
    const tradeCard = phOutgoing(v) + phIncoming(v, phonesMode);
    const tabs = [['trade', '🤝 Trade'], ['cards', '📜 Cards' + (me.dev.length ? ' ' + me.dev.length : '')]];
    if (!v.devOn) tabs.pop();
    const tabBar = '<div class="seg co-tabs">' + tabs.map(([k, label]) => '<button class="' + (ui.tab === k ? 'on' : '') + '" data-co="tab" data-tab="' + k + '">' + label + '</button>').join('') +
      (phonesMode ? '' : '<button data-co="board">🗺️ Board</button>') + '</div>';
    // The board pops up for placing, a discard or a steal takes the main screen: close the Trade / Cards sheet then.
    if (targets || me.must === 'discard' || me.must === 'steal' || (ui.tab === 'cards' && !v.devOn)) ui.tab = null;
    const tabPanel = phSheet(v);
    const curName = esc(P(v, v.current).name);
    const dw = discardWait(v);
    const dwOthers = dw && dw.ps.filter((p) => p.id !== me.id);
    const hostSkip = !api.isHost || (v.phase !== 'setup' && v.phase !== 'play') ? ''
      : dwOthers && dwOthers.length ? (me.must === 'discard' ? '' : '<p class="center"><button class="link-btn" data-act="skipTurn" data-confirm="Discard at random for ' + dw.names + '?">Discard for ' + dwOthers.map((p) => esc(p.name)).join(', ') + '</button></p>')
      : v.current !== me.id ? '<p class="center"><button class="link-btn" data-act="skipTurn" data-confirm="Skip ' + curName + '&#39;s turn?">Skip ' + curName + '&#39;s turn</button></p>' : '';
    const discarding = me.must === 'discard';
    const bigPanel = discarding || me.must === 'steal';
    let html;
    if (phonesMode) {
      // Board on top, the story in the middle, hand + actions docked at the bottom.
      // An open trade shrinks the board a little so the offer and its answers fit above the dock.
      html = '<div class="co-ph pm' + (tradeCard ? ' trading' : '') + '" style="--me:' + me.color + '">' + phBanner(v, true) + phBoardInline(v, fresh, targets) +
        tradeCard + (bigPanel && !discarding ? phMain(v, api) : '') + tabPanel + phPlayers(v) +
        (v.log.length ? '<div class="co-log ph">' + logHtml(v, 5) + '</div>' : '') + hostSkip +
        // Discarding: the dock is just the discard panel (its steppers show how many of each you hold).
        '<div class="co-dock">' + (discarding ? phDiscard(v) : phHand(v, true) + (bigPanel ? '' : phMain(v, api)) + phBuild(v) + tabBar) + '</div>' +
        (targets ? phBoardOverlay(v, fresh, targets) : '') + phCounter(v) + '</div>';
    } else {
      // Everything you need fits one screen; extras (trade, cards) open below. An open trade uses the small hand.
      html = '<div class="co-ph tvm' + (tradeCard ? ' trading' : '') + '" style="--me:' + me.color + '">' + phTop(v) + phBanner(v) + phNews(v, fresh) + tradeCard +
        (discarding ? '' : phHand(v, !!tradeCard)) + phMain(v, api) + (bigPanel ? '' : phBuild(v)) + (discarding ? '' : tabBar) + tabPanel + hostSkip +
        (targets || ui.board ? phBoardOverlay(v, fresh, targets) : '') + phCounter(v) + '</div>';
    }
    // Every render rebuilds the DOM: fade a full-screen overlay in only when it first opens (no flicker on each tap).
    const hasOv = html.indexOf('class="co-overlay') >= 0;
    if (hasOv && !ui.ovOpen) html = html.replace('class="co-overlay', 'class="co-overlay enter');
    ui.ovOpen = hasOv;
    api.render(el, html);
  }

  // mood: the shell's music for this game. quietPhases: skip the shell's phase whoosh (Catan changes phase all the time).
  // music: a theme with its own songs (music/catan-<theme>/) plays those; the rest keep the island songs.
  const THEME_MUSIC = { middle: 'catan-middle' };
  PG.register('colonists', { art, tv, phone, mood: 'island', music: (v) => (v && v.theme && THEME_MUSIC[v.theme.id]) || 'island', quietPhases: true });
})();
