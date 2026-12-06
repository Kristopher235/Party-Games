// Colonists screens. TV = the island, player panels, dice and the story so far.
// Phone = your hand, your moves, and the board whenever you need to tap a spot.
(function () {
  const esc = PG.esc;
  const RES = ['wood', 'brick', 'sheep', 'wheat', 'ore'];
  const ICON = { wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛰️' };
  const LABEL = { wood: 'Wood', brick: 'Brick', sheep: 'Sheep', wheat: 'Wheat', ore: 'Ore' };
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
    const hex = (cx, cy, r, fill) => {
      const p = [];
      for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 90); p.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1)); }
      return '<polygon points="' + p.join(' ') + '" fill="' + fill + '" stroke="#f3e1ad" stroke-width="3"/>';
    };
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<ellipse cx="100" cy="66" rx="92" ry="56" fill="#1f6fa8"/><ellipse cx="100" cy="66" rx="80" ry="48" fill="#3f93c9" opacity=".6"/>' +
      hex(78, 46, 25, '#2e7d32') + hex(122, 46, 25, '#c0532b') + hex(56, 84, 25, '#8bc34a') + hex(100, 84, 25, '#e9b82c') + hex(144, 84, 25, '#7d8796') +
      '<polygon points="70,40 78,28 86,40" fill="#1b5e20"/><polygon points="66,50 78,34 90,50" fill="#256d2a"/>' +
      '<polygon points="132,56 144,40 156,56" fill="#5f6876"/><polygon points="144,40 148,47 140,47" fill="#fff"/>' +
      '<circle cx="100" cy="86" r="13" fill="#f7edd2" stroke="#b89c66" stroke-width="2"/><text x="100" y="91" font-family="Georgia,serif" font-weight="900" font-size="15" text-anchor="middle" fill="#c62828">8</text>' +
      '<path d="M92,59 L104,59 L104,52 L98,46 L92,52 Z" fill="#e0363c" stroke="#1d1a14" stroke-width="1.6"/>' +
      '<line x1="104" y1="62" x2="119" y2="70" stroke="#1d1a14" stroke-width="6" stroke-linecap="round"/><line x1="104" y1="62" x2="119" y2="70" stroke="#2f6fe4" stroke-width="3.6" stroke-linecap="round"/>' +
      '</svg>';
  }

  // ---------------------------------------------------------------- freshness (animate new things once)
  const seenAt = new Map();
  let seenGame = null, seeded = false;
  function freshSet(v) {
    const gameKey = v.board.hexes.map((h) => (h.res || '?')[0] + (h.num || '')).join('');
    if (gameKey !== seenGame) { seenAt.clear(); seenGame = gameKey; seeded = false; }
    const keys = v.buildings.map((b) => 'b' + b.v + b.kind).concat(v.roads.map((r) => 'r' + r.e));
    if (v.dice) keys.push('d' + v.dice.seq, 'h' + v.dice.seq);
    keys.push('rob' + v.robber);
    const now = Date.now();
    const out = new Set();
    keys.forEach((k) => {
      if (!seenAt.has(k)) seenAt.set(k, seeded ? now : 0);
      if (now - seenAt.get(k) < (k[0] === 'h' ? 3200 : 1100)) out.add(k);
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
    const grad = (id, a, b) => '<radialGradient id="co-g-' + id + '" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></radialGradient>';
    return '<defs>' +
      grad('wood', '#4caf50', '#2a6e2e') + grad('brick', '#e07a4c', '#b24a25') + grad('sheep', '#b5e06b', '#7fb33f') +
      grad('wheat', '#ffd95a', '#e0a722') + grad('ore', '#a9b2c0', '#717b8b') + grad('desert', '#f4ddae', '#dcbb7c') +
      grad('water', '#4fa6dc', '#2a78b8') +
      '<radialGradient id="co-g-robber" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#6b6b78"/><stop offset="1" stop-color="#1c1c22"/></radialGradient>' +
      '<filter id="co-shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".45"/></filter>' +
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
    if (h.res === 'desert') return '<use href="#co-s-cactus" x="' + n(h.x - 0.55) + '" y="' + n(h.y - 0.5) + '" width="' + n(1.1) + '" height="' + n(1.1) + '"/>';
    return DECOR[i % 3].map(([dx, dy, sz]) => '<use href="#co-s-' + sym + '" x="' + n(h.x + dx - sz / 2) + '" y="' + n(h.y + dy - sz / 2) + '" width="' + n(sz) + '" height="' + n(sz) + '"/>').join('');
  }
  function token(h) {
    if (!h.num) return '';
    const red = h.num === 6 || h.num === 8;
    const p = PIPS(h.num);
    let pipsSvg = '';
    for (let k = 0; k < p; k++) pipsSvg += '<circle cx="' + n(h.x + (k - (p - 1) / 2) * 0.075) + '" cy="' + n(h.y + 0.2) + '" r="' + n(0.027) + '" fill="' + (red ? '#c62828' : '#3a2e1c') + '"/>';
    return '<g class="co-token"><circle cx="' + n(h.x) + '" cy="' + n(h.y + 0.04) + '" r="' + n(0.34) + '" fill="#000" opacity=".3"/>' +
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
    else inner = '<use href="#co-s-' + SYM[port.type] + '" x="' + n(port.x - 0.13) + '" y="' + n(port.y - 0.23) + '" width="' + n(0.26) + '" height="' + n(0.26) + '"/>' +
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
    return '<g transform="translate(' + n(p.x) + ',' + n(p.y) + ')"><g class="co-bld' + (fresh ? ' co-pop' : '') + '"><path d="' + path + '" fill="' + c + '" stroke="#1d1a14" stroke-width="5" stroke-linejoin="round" filter="url(#co-shadow)"/>' + win + '</g></g>';
  }
  function robberSvg(v, fresh) {
    const h = v.board.hexes[v.robber];
    if (!h) return '';
    const x = h.land ? h.x - 0.5 : h.x, y = h.y + 0.02;
    return '<g transform="translate(' + n(x) + ',' + n(y) + ')"><g class="co-robber' + (fresh ? ' co-drop' : '') + '"><ellipse cy="25" rx="21" ry="7" fill="#000" opacity=".4"/>' +
      '<path d="M-16,23 C-16,6 -11,-1 -8,-5 A14,14 0 1 1 8,-5 C11,-1 16,6 16,23 Z" fill="url(#co-g-robber)" stroke="#0e0e12" stroke-width="3"/>' +
      '<ellipse cx="-4" cy="-16" rx="4" ry="5" fill="#fff" opacity=".18"/></g></g>';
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
    let s = '<svg class="co-board ' + (o.cls || '') + '" viewBox="' + vb.map(n).join(' ') + '" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">' + defs();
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
    s += land.map(({ h }) => token(h)).join('');
    s += v.roads.map((r) => roadSvg(v, r, fresh.has('r' + r.e))).join('');
    s += v.buildings.map((bd) => buildingSvg(v, bd, fresh.has('b' + bd.v + bd.kind))).join('');
    s += robberSvg(v, fresh.has('rob' + v.robber));
    // tap targets
    (tg.hex || []).forEach((hi) => {
      const h = b.hexes[hi];
      s += '<g class="co-tgt co-tgt-h" data-act="robber" data-hex="' + hi + '"><circle class="co-hitarea" cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.8) + '"/><circle class="co-under" cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.46) + '"/><circle class="co-ring" cx="' + n(h.x) + '" cy="' + n(h.y) + '" r="' + n(0.46) + '"/></g>';
    });
    (tg.road || []).forEach((eid) => {
      const e = b.edges[eid];
      const a = b.vertices[e.a], c = b.vertices[e.b];
      const L = 'x1="' + n(a.x + (c.x - a.x) * 0.2) + '" y1="' + n(a.y + (c.y - a.y) * 0.2) + '" x2="' + n(a.x + (c.x - a.x) * 0.8) + '" y2="' + n(a.y + (c.y - a.y) * 0.8) + '"';
      s += '<g class="co-tgt co-tgt-e" data-act="road" data-edge="' + eid + '"><line class="co-hitarea" ' + L + '/><line class="co-under" ' + L + '/><line class="co-ring" ' + L + '/></g>';
    });
    (tg.settle || []).forEach((vid) => {
      const p = b.vertices[vid];
      s += '<g class="co-tgt co-tgt-v" data-act="settle" data-vertex="' + vid + '"><circle class="co-hitarea" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.45) + '"/><circle class="co-under" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.19) + '"/><circle class="co-ring" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.19) + '"/><circle class="co-dot" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.07) + '"/></g>';
    });
    (tg.city || []).forEach((vid) => {
      const p = b.vertices[vid];
      s += '<g class="co-tgt co-tgt-c" data-act="city" data-vertex="' + vid + '"><circle class="co-hitarea" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.48) + '"/><circle class="co-under" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.4) + '"/><circle class="co-ring" cx="' + n(p.x) + '" cy="' + n(p.y) + '" r="' + n(0.4) + '"/></g>';
    });
    return s + '</svg>';
  }

  // ---------------------------------------------------------------- shared bits
  const P = (v, pid) => v.players.find((p) => p.id === pid) || { name: 'Someone', color: '#999', colorName: '' };
  function initials(name) { return PG.initials ? PG.initials(name) : String(name || '?').slice(0, 2).toUpperCase(); }
  function chip(p, cls) { return '<span class="co-av ' + (cls || '') + '" style="--pc:' + p.color + '">' + esc(initials(p.name)) + '</span>'; }
  function nameTag(p) { return '<b class="co-name" style="--pc:' + p.color + '">' + esc(p.name) + '</b>'; }
  function cardsText(c) {
    return Object.keys(c || {}).filter((r) => c[r] > 0).map((r) => '<span class="co-rc r-' + r + '">' + c[r] + ' ' + ICON[r] + '</span>').join('');
  }
  function dieFace(d) {
    const on = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[d] || [];
    let cells = '';
    for (let i = 0; i < 9; i++) cells += '<i' + (on.includes(i) ? ' class="on"' : '') + '></i>';
    return '<div class="co-die">' + cells + '</div>';
  }
  function diceBox(v, fresh, cls) {
    if (!v.dice) return '<div class="co-dice none ' + (cls || '') + '"><div class="co-die blank">🎲</div><div class="co-dice-note">No roll yet</div></div>';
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
      case 'robber': return { who: cur, big: 'Moving the robber', small: esc(cur.name) + ' picks a tile to block' };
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
  function tradeHtml(v, opts) {
    const tr = v.trade;
    if (!tr) return '';
    const from = P(v, tr.from);
    const others = v.players.filter((p) => p.id !== tr.from && !p.left);
    return '<div class="co-trade ' + (opts && opts.cls || '') + '" style="--pc:' + from.color + '"><div class="co-trade-head">' + chip(from) + '<span><b>' + esc(from.name) + '</b> wants to trade</span></div>' +
      '<div class="co-trade-body"><div class="co-trade-side"><small>Gives</small><div>' + cardsText(tr.give) + '</div></div><div class="co-trade-arrow">⇄</div>' +
      '<div class="co-trade-side"><small>Wants</small><div>' + cardsText(tr.want) + '</div></div></div>' +
      '<div class="co-trade-resp">' + others.map((p) => {
        const r = tr.responses[p.id];
        return '<span class="co-resp ' + (r || 'wait') + '">' + chip(p, 'sm') + (r === 'accept' ? '✓' : r === 'decline' ? '✗' : '…') + '</span>';
      }).join('') + '</div></div>';
  }
  function badgeRow(p) {
    return (p.longest ? '<span class="co-badge road">🛣️ Longest Road</span>' : '') + (p.army ? '<span class="co-badge army">⚔️ Largest Army</span>' : '');
  }

  // ---------------------------------------------------------------- TV
  function tvPlayer(v, p) {
    const turn = v.current === p.id && v.phase !== 'over';
    const cls = ['co-pl'];
    if (turn) cls.push('turn');
    if (p.left) cls.push('gone');
    else if (!p.connected) cls.push('away');
    const gains = p.gains && Object.keys(p.gains).length ? '<div class="co-pl-gains">' + Object.keys(p.gains).map((r) => '<span class="co-gain r-' + r + '">+' + p.gains[r] + ' ' + ICON[r] + '</span>').join('') + '</div>' : '';
    const status = p.left ? 'left the game' : !p.connected ? 'away' : turn ? 'their turn' : p.colorName;
    return '<div class="' + cls.join(' ') + '" style="--pc:' + p.color + '">' +
      '<div class="co-pl-head">' + chip(p, 'lg') + '<div class="co-pl-name"><b>' + esc(p.name) + '</b><small>' + esc(status) + '</small></div>' +
      '<div class="co-pl-vp"><b>' + p.vp + '</b><small>VP</small></div></div>' +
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
  function tvStatus(v, api) {
    const st = statusText(v);
    const away = st.who && st.who.id && !st.who.connected && !st.who.left;
    return '<div class="co-status" style="--pc:' + (st.who ? st.who.color : '#fff') + '">' +
      '<div class="co-status-who">' + (st.who && st.who.id ? chip(st.who) + '<span>' + esc(st.who.name) + '</span>' : '') + timerHtml(v) + '</div>' +
      '<div class="co-status-big">' + st.big + '</div><div class="co-status-small">' + st.small + '</div>' +
      (away ? '<div class="co-status-away">' + esc(st.who.name) + ' is away.</div>' : '') +
      (api.isController && (v.phase === 'setup' || v.phase === 'play') ? '<button class="co-skip' + (away ? ' show' : '') + '" data-act="skipTurn" data-confirm="Skip ' + esc(st.who.name) + '\'s turn?">Skip turn</button>' : '') +
      '</div>';
  }
  function tvBank(v) {
    return '<div class="co-bank"><div class="co-bank-title">Bank</div><div class="co-bank-row">' +
      RES.map((r) => '<span class="co-bank-c r-' + r + (v.bank[r] < 4 ? ' low' : '') + '">' + ICON[r] + '<b>' + v.bank[r] + '</b></span>').join('') +
      (v.devOn ? '<span class="co-bank-c dev">📜<b>' + v.deckLeft + '</b></span>' : '') + '</div></div>';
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
      ? '<div class="co-over-btns"><button class="btn btn-primary ' + (phone ? 'grow' : 'btn-big') + '" data-core="restart">Play again</button><button class="btn btn-ghost ' + (phone ? 'grow' : 'btn-big') + '" data-core="lobby">Back to lobby</button></div>'
      : '<p class="co-over-wait">The host can start a new game.</p>';
    return '<div class="co-over' + (phone ? ' ph' : '') + '"><div class="co-confetti">' + confetti + '</div><div class="co-over-card"' + (w ? ' style="--pc:' + w.color + '"' : '') + '>' +
      '<div class="co-over-kicker">' + (w ? '🏆 WINNER' : 'GAME OVER') + '</div>' +
      (w ? '<div class="co-over-title">' + chip(w, 'xl') + '<span>' + esc(w.name) + ' wins!</span></div>' : '') +
      '<p class="co-over-reason">' + esc(v.winReason) + '</p><div class="co-final">' + table + '</div>' + buttons + '</div></div>';
  }
  function tv(el, v, api) {
    const fresh = freshSet(v);
    const many = v.players.length > 4;
    const html = '<div class="co-tv co-skin-themed' + (many ? ' many' : '') + '">' +
      '<aside class="co-tv-left n' + v.players.length + '">' + v.players.map((p) => tvPlayer(v, p)).join('') + '</aside>' +
      '<main class="co-tv-board">' + boardSvg(v, { fresh }) +
        '<div class="co-maptag"><b>' + esc(v.map.name) + '</b><span>First to ' + v.target + ' points</span>' + (v.friendly ? '<span>Friendly robber</span>' : '') + '</div></main>' +
      '<aside class="co-tv-right">' + tvStatus(v, api) + diceBox(v, fresh, 'tv') + tradeHtml(v, { cls: 'tv' }) +
        '<div class="co-log">' + logHtml(v, 7) + '</div>' + tvBank(v) + '</aside>' +
      overHtml(v, api, false) + '</div>';
    api.render(el, html);
  }

  // ---------------------------------------------------------------- phone: local UI state
  const ui = { tab: null, mode: null, board: false, bank: { give: null, get: null }, offer: { give: {}, want: {} }, discard: {}, pick: null, picked: [] };
  let last = null;
  function rerender() { if (last) phone(last.el, last.v, last.api); }
  function resetOffer() { ui.offer = { give: {}, want: {} }; }

  document.addEventListener('click', (e) => {
    if (e.target.closest('.co-tgt')) { ui.mode = null; return; }
    const b = e.target.closest('[data-co]');
    if (!b || b.disabled || !last) return;
    const v = last.v, api = last.api, me = v.me;
    const d = b.dataset;
    switch (d.co) {
      case 'tab': ui.tab = ui.tab === d.tab ? null : d.tab; ui.pick = null; break;
      case 'mode': ui.mode = ui.mode === d.kind ? null : d.kind; break;
      case 'cancel': ui.mode = null; break;
      case 'board': ui.board = !ui.board; break;
      case 'bgive': ui.bank.give = ui.bank.give === d.res ? null : d.res; if (ui.bank.get === ui.bank.give) ui.bank.get = null; break;
      case 'bget': ui.bank.get = ui.bank.get === d.res ? null : d.res; break;
      case 'bgo': if (ui.bank.give && ui.bank.get) api.action('bank', { give: ui.bank.give, get: ui.bank.get }); break;
      case 'step': {
        const bag = d.side === 'discard' ? ui.discard : ui.offer[d.side];
        const cur = bag[d.res] || 0;
        let next = cur + Number(d.d);
        if (d.side !== 'want') next = Math.min(next, me ? me.hand[d.res] : 0);
        if (d.side === 'discard') { const tot = RES.reduce((a, r) => a + (ui.discard[r] || 0), 0); if (Number(d.d) > 0 && tot >= me.owes) next = cur; }
        next = Math.max(0, Math.min(next, 19));
        bag[d.res] = next;
        if (d.side === 'give' && next > 0) ui.offer.want[d.res] = 0;
        if (d.side === 'want' && next > 0) ui.offer.give[d.res] = 0;
        break;
      }
      case 'offer': api.action('offer', { give: ui.offer.give, want: ui.offer.want }); break;
      case 'clearOffer': resetOffer(); break;
      case 'discard': api.action('discard', { cards: ui.discard }); break;
      case 'pick': ui.pick = d.card; ui.picked = []; break;
      case 'pickres':
        if (ui.pick === 'monopoly') ui.picked = [d.res];
        else { ui.picked.push(d.res); if (ui.picked.length > 2) ui.picked = ui.picked.slice(-2); }
        break;
      case 'unpick': ui.picked.splice(Number(d.i), 1); break;
      case 'pickgo':
        if (ui.pick === 'plenty' && ui.picked.length === 2) api.action('playDev', { card: 'plenty', a: ui.picked[0], b: ui.picked[1] });
        if (ui.pick === 'monopoly' && ui.picked.length === 1) api.action('playDev', { card: 'monopoly', res: ui.picked[0] });
        ui.pick = null; ui.picked = [];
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
    const main = !!(me && me.myTurn && t && t.step === 'main');
    if (!main) { ui.mode = null; ui.bank = { give: null, get: null }; }
    if (ui.mode && !(me.can[ui.mode])) ui.mode = null;
    if (!me || me.must !== 'discard') ui.discard = {};
    if (ui.pick && !(me && me.dev.some((c) => c.type === ui.pick && c.canPlay))) { ui.pick = null; ui.picked = []; }
    if (me) RES.forEach((r) => { if ((ui.offer.give[r] || 0) > me.hand[r]) ui.offer.give[r] = me.hand[r]; });
    if (ui.bank.give && me && me.hand[ui.bank.give] < me.rates[ui.bank.give]) ui.bank.give = null;
    // A fresh offer of mine: clear the draft.
    if (v.trade && me && v.trade.from === me.id && ui.sentTrade !== v.trade.id) { ui.sentTrade = v.trade.id; resetOffer(); }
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
        else if (t.step === 'robber') { big = 'Move the robber'; small = 'Tap a tile to block it and rob a neighbor.'; }
        else if (t.step === 'steal') { big = 'Pick who to rob'; small = 'You take 1 random card.'; }
        else if (t.step === 'roads') { big = 'Place ' + t.freeRoads + ' free road' + (t.freeRoads === 1 ? '' : 's'); small = 'Tap a glowing spot.'; }
        else if (ui.mode) { big = 'Build a ' + ui.mode; small = 'Tap a glowing spot on the board.'; }
        else { big = 'Build, trade or end turn'; small = 'You have ' + me.cards + ' card' + (me.cards === 1 ? '' : 's') + '.'; }
      } else {
        const st = statusText(v);
        big = esc(cur.name) + "'s turn"; small = st.big;
        if (me && t.step === 'discard' && !me.owes) small = 'Waiting for discards';
      }
    }
    return { big, small, mine, color: mine && me ? me.color : cur.color };
  }
  function phBanner(v) {
    const b = bannerInfo(v);
    return '<div class="co-ph-banner' + (b.mine ? ' mine' : '') + '" style="--pc:' + b.color + '">' +
      '<div class="co-ph-banner-txt"><b>' + b.big + '</b><small>' + b.small + '</small></div>' + timerHtml(v) + '</div>';
  }
  function phHand(v, small) {
    const me = v.me;
    return '<div class="co-hand' + (small ? ' sm' : '') + '">' + RES.map((r) => '<div class="co-card r-' + r + (me.hand[r] ? '' : ' zero') + '"><span class="co-card-ic">' + ICON[r] + '</span><b>' + me.hand[r] + '</b><small>' + LABEL[r] + '</small></div>').join('') + '</div>';
  }
  function phTop(v) {
    const me = v.me;
    const p = P(v, me.id);
    return '<div class="co-me" style="--pc:' + me.color + '"><span class="co-me-piece"></span><span class="co-me-name">You are <b>' + esc(me.colorName) + '</b></span>' +
      badgeRow(p) + '<span class="co-me-vp"><b>' + me.vp + '</b>/' + v.target + ' VP</span></div>';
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
    return '<div class="co-ph-board' + (targets ? ' placing' : '') + '">' + boardSvg(v, { fresh, targets: tg, zoom }) +
      (v.dice ? '<div class="co-ph-dice">' + diceBox(v, fresh, 'mini') + '</div>' : '') + '</div>';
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
    const sub = targets ? b.small : 'The TV shows the same board.';
    return '<div class="co-overlay"><div class="co-ov-head" style="--pc:' + (me ? me.color : '#fff') + '"><div class="co-ov-txt"><b>' + title + '</b><small>' + sub + '</small></div>' + timerHtml(v) + btn + '</div>' +
      '<div class="co-ov-board' + (targets ? ' placing' : '') + '">' + boardSvg(v, { fresh, targets: tg, zoom }) + '</div>' +
      '<div class="co-ov-foot">' + phHand(v, true) + '</div></div>';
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
      '<button class="btn btn-red btn-block" data-co="discard"' + (picked === me.owes ? '' : ' disabled') + '>Discard ' + me.owes + ' cards</button></div>';
  }
  function stepper(side, r, val, off, max) {
    return '<div class="co-stepper r-' + r + (off ? ' off' : '') + '"><span class="co-stepper-ic">' + ICON[r] + (max !== undefined ? '<small>' + max + '</small>' : '') + '</span>' +
      '<button data-co="step" data-side="' + side + '" data-res="' + r + '" data-d="-1"' + (val ? '' : ' disabled') + '>−</button>' +
      '<b>' + val + '</b><button data-co="step" data-side="' + side + '" data-res="' + r + '" data-d="1"' + (off ? ' disabled' : '') + '>+</button></div>';
  }
  function costIcons(cost) { return Object.keys(cost).map((r) => Array(cost[r]).fill(ICON[r]).join('')).join(''); }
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
        '<span class="co-btile-cost">' + costIcons(cost) + '</span><small>' + left + '</small></button>';
    }).join('') + '</div>';
  }
  function phTrade(v) {
    const me = v.me;
    const t = v.turn;
    const main = me.myTurn && t && t.step === 'main';
    let h = '';
    // my open offer
    if (v.trade && v.trade.from === me.id) {
      const tr = v.trade;
      const others = v.players.filter((p) => p.id !== me.id && !p.left);
      h += '<div class="co-panel"><div class="co-panel-title">Your offer</div><div class="co-trade-body"><div class="co-trade-side"><small>You give</small><div>' + cardsText(tr.give) + '</div></div><div class="co-trade-arrow">⇄</div><div class="co-trade-side"><small>You get</small><div>' + cardsText(tr.want) + '</div></div></div>' +
        '<div class="co-offer-list">' + others.map((p) => {
          const r = tr.responses[p.id];
          return '<div class="co-offer-row" style="--pc:' + p.color + '">' + chip(p) + '<span class="grow">' + esc(p.name) + '</span>' +
            (r === 'accept' ? '<button class="btn btn-green btn-sm" data-act="confirmTrade" data-with="' + p.id + '">Trade</button>' : '<span class="co-resp-txt ' + (r || '') + '">' + (r === 'decline' ? 'No thanks' : 'Thinking…') + '</span>') + '</div>';
        }).join('') + '</div><button class="btn btn-ghost btn-block btn-sm" data-act="cancelOffer">Cancel offer</button></div>';
    }
    if (!main) return h + '<p class="co-note">Trading opens on your turn, after you roll.</p>' + phRates(v);
    // bank
    const g = ui.bank.give, gt = ui.bank.get;
    h += '<div class="co-panel"><div class="co-panel-title">Trade with the bank</div><div class="co-sub">You give</div><div class="co-chips">' +
      RES.map((r) => '<button class="co-chip r-' + r + (g === r ? ' on' : '') + '" data-co="bgive" data-res="' + r + '"' + (me.hand[r] >= me.rates[r] ? '' : ' disabled') + '>' + ICON[r] + '<small>' + me.rates[r] + ':1</small></button>').join('') + '</div>' +
      '<div class="co-sub">You get</div><div class="co-chips">' +
      RES.map((r) => '<button class="co-chip r-' + r + (gt === r ? ' on' : '') + '" data-co="bget" data-res="' + r + '"' + (r !== g && v.bank[r] > 0 ? '' : ' disabled') + '>' + ICON[r] + '<small>' + v.bank[r] + '</small></button>').join('') + '</div>' +
      '<button class="btn btn-primary btn-block" data-co="bgo"' + (g && gt ? '' : ' disabled') + '>' + (g && gt ? 'Trade ' + me.rates[g] + ' ' + ICON[g] + ' for 1 ' + ICON[gt] : 'Pick both sides') + '</button></div>';
    // players
    const give = ui.offer.give, want = ui.offer.want;
    const sum = (o) => RES.reduce((a, r) => a + (o[r] || 0), 0);
    h += '<div class="co-panel"><div class="co-panel-title">Offer to players</div>' +
      '<div class="co-offer-grid"><div><div class="co-sub">You give</div>' + RES.map((r) => stepper('give', r, give[r] || 0, (give[r] || 0) >= me.hand[r], me.hand[r])).join('') + '</div>' +
      '<div><div class="co-sub">You want</div>' + RES.map((r) => stepper('want', r, want[r] || 0, false)).join('') + '</div></div>' +
      '<div class="row"><button class="btn btn-ghost btn-sm" data-co="clearOffer">Clear</button><button class="btn btn-primary grow" data-co="offer"' + (sum(give) && sum(want) ? '' : ' disabled') + '>' + (v.trade && v.trade.from === me.id ? 'Replace offer' : 'Send offer') + '</button></div></div>';
    return h;
  }
  function phRates(v) {
    const me = v.me;
    const special = RES.filter((r) => me.rates[r] < 4);
    if (!special.length) return '';
    return '<p class="co-note">Your harbors: ' + special.map((r) => ICON[r] + ' ' + me.rates[r] + ':1').join(' · ') + '</p>';
  }
  function phCards(v) {
    const me = v.me;
    if (!v.devOn) return '<p class="co-note">Development cards are off in this game.</p>';
    if (ui.pick) {
      const isMono = ui.pick === 'monopoly';
      const need = isMono ? 1 : 2;
      return '<div class="co-panel"><div class="co-panel-title">' + DEV[ui.pick].icon + ' ' + DEV[ui.pick].name + '</div><p class="co-note">' + (isMono ? 'Pick the resource to take from everyone.' : 'Pick 2 cards from the bank (can be the same).') + '</p>' +
        '<div class="co-chips">' + RES.map((r) => '<button class="co-chip r-' + r + (ui.picked.includes(r) ? ' on' : '') + '" data-co="pickres" data-res="' + r + '"' + (!isMono && v.bank[r] < 1 ? ' disabled' : '') + '>' + ICON[r] + '<small>' + LABEL[r] + '</small></button>').join('') + '</div>' +
        (isMono ? '' : '<div class="co-picked">' + [0, 1].map((i) => ui.picked[i] ? '<button class="co-pick-slot r-' + ui.picked[i] + '" data-co="unpick" data-i="' + i + '">' + ICON[ui.picked[i]] + '</button>' : '<span class="co-pick-slot empty">?</span>').join('') + '</div>') +
        '<div class="row"><button class="btn btn-ghost grow" data-co="pickcancel">Back</button><button class="btn btn-primary grow" data-co="pickgo"' + (ui.picked.length === need ? '' : ' disabled') + '>Play</button></div></div>';
    }
    if (!me.dev.length) return '<p class="co-note">No development cards yet. Buy one from Build for 🐑🌾⛰️.</p>';
    const groups = {};
    me.dev.forEach((c) => { const g = groups[c.type] = groups[c.type] || { n: 0, play: false, fresh: 0 }; g.n++; if (c.canPlay) g.play = true; if (c.fresh) g.fresh++; });
    const played = me.myTurn && v.turn && v.turn.devPlayed && me.dev.some((c) => c.type !== 'vp');
    return '<div class="co-devs">' + Object.keys(DEV).filter((k) => groups[k]).map((k) => {
      const g = groups[k];
      let btn = '';
      if (k === 'vp') btn = '<span class="co-dev-tag">+' + g.n + ' VP</span>';
      else if (g.play) btn = k === 'plenty' || k === 'monopoly' ? '<button class="btn btn-primary btn-sm" data-co="pick" data-card="' + k + '">Play</button>' : '<button class="btn btn-primary btn-sm" data-act="playDev" data-card="' + k + '">Play</button>';
      else if (g.fresh === g.n) btn = '<span class="co-dev-tag">New: next turn</span>';
      return '<div class="co-dev d-' + k + '"><span class="co-dev-ic">' + DEV[k].icon + '</span><span class="co-dev-txt"><b>' + DEV[k].name + (g.n > 1 ? ' ×' + g.n : '') + '</b><small>' + DEV[k].text + '</small></span>' + btn + '</div>';
    }).join('') + '</div>' + (played ? '<p class="co-note">One development card per turn.</p>' : '');
  }
  function phIncoming(v) {
    const me = v.me;
    const tr = v.trade;
    if (!tr || !me || tr.from === me.id || me.left) return '';
    const from = P(v, tr.from);
    const can = RES.every((r) => (tr.want[r] || 0) <= me.hand[r]);
    const mine = tr.responses[me.id];
    return '<div class="co-incoming" style="--pc:' + from.color + '"><div class="co-trade-head">' + chip(from) + '<span><b>' + esc(from.name) + '</b> offers a trade</span></div>' +
      '<div class="co-trade-body"><div class="co-trade-side"><small>You get</small><div>' + cardsText(tr.give) + '</div></div><div class="co-trade-arrow">⇄</div><div class="co-trade-side"><small>You give</small><div>' + cardsText(tr.want) + '</div></div></div>' +
      (mine === 'accept' ? '<div class="co-incoming-state ok">✓ You accepted. Waiting for ' + esc(from.name) + '.</div><button class="btn btn-ghost btn-block btn-sm" data-act="respond" data-answer="decline" data-id="' + tr.id + '">Take it back</button>'
        : mine === 'decline' ? '<div class="co-incoming-state">You said no thanks.</div><button class="btn btn-ghost btn-block btn-sm" data-act="respond" data-answer="accept" data-id="' + tr.id + '"' + (can ? '' : ' disabled') + '>Accept after all</button>'
          : '<div class="row"><button class="btn btn-ghost grow" data-act="respond" data-answer="decline" data-id="' + tr.id + '">No thanks</button><button class="btn btn-green grow" data-act="respond" data-answer="accept" data-id="' + tr.id + '"' + (can ? '' : ' disabled') + '>Accept</button></div>' +
            (can ? '' : '<p class="co-note">You do not have the cards they want.</p>')) + '</div>';
  }
  function phPlayers(v) {
    return '<div class="co-mini-players">' + v.players.map((p) => {
      const turn = v.current === p.id && v.phase !== 'over';
      return '<div class="co-mp' + (turn ? ' turn' : '') + (p.left ? ' gone' : !p.connected ? ' away' : '') + '" style="--pc:' + p.color + '">' + chip(p) +
        '<span class="co-mp-name"><b>' + esc(p.name) + '</b><small>' + (p.longest ? '🛣️ ' : '') + (p.army ? '⚔️ ' : '') + (p.left ? 'left' : !p.connected ? 'away' : turn ? 'playing' : '') + '</small></span>' +
        '<span class="co-mp-st"><i class="co-mini res"></i>' + p.cards + '</span>' + (v.devOn ? '<span class="co-mp-st"><i class="co-mini dev"></i>' + p.dev + '</span>' : '') +
        '<span class="co-mp-vp">' + p.vp + '</span></div>';
    }).join('') + '</div>';
  }
  function phone(el, v, api) {
    last = { el, v, api };
    const fresh = freshSet(v);
    const me = v.me;
    const phonesMode = api.mode === 'phones';
    if (!me) {
      api.render(el, '<div class="co-ph">' + phBanner(v) + '<div class="co-ph-board">' + boardSvg(v, { fresh }) + '</div>' +
        '<div class="co-watch">You are watching this game.</div>' + phPlayers(v) + tradeHtml(v, {}) + '<div class="co-log ph">' + logHtml(v, 6) + '</div>' + overHtml(v, api, true) + '</div>');
      return;
    }
    tidyUi(v);
    if (v.phase === 'over') {
      api.render(el, '<div class="co-ph">' + overHtml(v, api, true) + '<div class="co-ph-board">' + boardSvg(v, { fresh }) + '</div></div>');
      return;
    }
    const targets = needsBoard(v);
    if (v.trade && v.trade.from === me.id) ui.tab = 'trade';
    const tabs = [['trade', '🤝 Trade'], ['cards', '📜 Cards' + (me.dev.length ? ' ' + me.dev.length : '')]];
    if (!v.devOn) tabs.pop();
    const tabBar = '<div class="seg co-tabs">' + tabs.map(([k, label]) => '<button class="' + (ui.tab === k ? 'on' : '') + '" data-co="tab" data-tab="' + k + '">' + label + '</button>').join('') +
      (phonesMode ? '' : '<button data-co="board">🗺️ Board</button>') + '</div>';
    const tabPanel = ui.tab === 'trade' ? '<div class="co-tabpanel">' + phTrade(v) + '</div>' : ui.tab === 'cards' ? '<div class="co-tabpanel">' + phCards(v) + '</div>' : '';
    const curName = esc(P(v, v.current).name);
    const hostSkip = api.isHost && (v.phase === 'setup' || v.phase === 'play') && v.current !== me.id
      ? '<p class="center"><button class="link-btn" data-act="skipTurn" data-confirm="Skip ' + curName + '&#39;s turn?">Skip ' + curName + '&#39;s turn</button></p>' : '';
    const bigPanel = me.must === 'discard' || me.must === 'steal';
    let html;
    if (phonesMode) {
      // Board on top, the story in the middle, hand + actions docked at the bottom.
      html = '<div class="co-ph pm" style="--me:' + me.color + '">' + phBanner(v) + phBoardInline(v, fresh, targets) +
        phIncoming(v) + (bigPanel ? phMain(v, api) : '') + tabPanel + phPlayers(v) +
        (v.log.length ? '<div class="co-log ph">' + logHtml(v, 5) + '</div>' : '') + hostSkip +
        '<div class="co-dock">' + phHand(v, true) + (bigPanel ? '' : phMain(v, api)) + phBuild(v) + tabBar + '</div>' +
        (targets ? phBoardOverlay(v, fresh, targets) : '') + '</div>';
    } else {
      // Everything you need fits one screen; extras (trade, cards) open below.
      html = '<div class="co-ph tvm" style="--me:' + me.color + '">' + phTop(v) + phBanner(v) + phIncoming(v) +
        phHand(v) + phMain(v, api) + (bigPanel ? '' : phBuild(v)) + tabBar + tabPanel + hostSkip +
        (targets || ui.board ? phBoardOverlay(v, fresh, targets) : '') + '</div>';
    }
    api.render(el, html);
  }

  PG.register('colonists', { art, tv, phone });
})();
