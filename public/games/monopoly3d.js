// Monopoly 3D board for the TV (three.js r160, loaded only when the 3D board is on).
//
// How it plugs in: this file wraps the Monopoly TV screen from monopoly.js. When the room's
// "3D board on the TV" setting is on, the square 2D board (<main class="mo-main">) is swapped for a
// live 3D table; the side panel (standings, log) stays exactly as monopoly.js draws it. Phones are not
// touched. If WebGL or three.js can't load, the TV quietly falls back to the 2D board.
//
// What the 3D board does:
// - A printed classic board (one big canvas texture): every side reads upright from its own side of
//   the table, colour bars face the centre, big Chance / Community Chest icons, diagonal corners.
// - Glossy pawns in each player's colour with their emoji on a badge. They hop square to square when
//   someone moves, walk back for "Go back 3", and fly to Jail.
// - Two dice tumble onto the board and settle on the real roll.
// - A camera director: rests on the current player's side of the board (so that side's names read
//   upright), drops in on the dice, follows the token around corners, zooms on the landing square,
//   looks at the deck when a card is drawn, and slowly orbits on the game over screen.
// - Houses and hotels pop onto the colour bars, owner strips in the owner's colour, mortgaged deeds
//   are stamped, cash changes float up over the tokens (+$200 green, -$50 red).
// - A light HTML layer on top: whose turn, the dice total, the drawn card (big and readable) and the
//   latest event, timed to the animation so nothing is spoiled before the token lands.
//
// Reads only the normal Monopoly view. Uses diceSeq / cardSeq / lastMove / mortgaged when the server
// sends them, and falls back to comparing views when it does not.
window.MO3D = (function () {
  'use strict';
  const THREE_URL = (typeof window !== 'undefined' && window.MO3D_THREE_URL) || '/vendor/three.module.js'; // local copy (three.js r160, MIT)
  const THREE_BACKUP = 'https://unpkg.com/three@0.160.0/build/three.module.js';
  const FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", "DejaVu Sans Condensed", "Helvetica Neue", Arial, sans-serif';

  let THREE = null, loading = null, failed = false;
  const T = { now: null, raf: true, textureFromCanvas: null, canvas: null, quality: null }; // test hooks (node harness)

  // ---------------------------------------------------------------- board geometry (world units)
  // Classic proportions: corner squares are 1.7 regular widths. Board is centred on the origin,
  // X to the right (east), Z toward the viewer (south), Y up. GO is the bottom right corner.
  const W = 1, C = 1.7, S = 9 * W + 2 * C, H = S / 2, CORE = H - C;
  const SIDE_THETA = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // camera azimuth for bottom, left, top, right
  const GROUP = { brown: '#955436', lightblue: '#aae0fa', pink: '#d93a96', orange: '#f7941d', red: '#ed1b24', yellow: '#fef200', green: '#1fb25a', darkblue: '#0072bb' };
  // A board theme can rename squares and recolour groups: take a group key or a plain colour.
  function bandColor(c) { return (TH && TH.palette && TH.palette[c]) || GROUP[c] || (/^#[0-9a-f]{3,8}$|^(rgb|hsl)a?\(/i.test(String(c || '')) ? c : '#888'); }
  const CHANCE_INK = ['#e5267b', '#1c6fd1', '#f48a1f'];
  const BOARD_DEFAULT = '#cfe7d2', LINE = '#1d2320';
  let BOARD_BG = BOARD_DEFAULT;
  // The chosen board (v.theme from the server: names, palette, paper colours, deck and jail words).
  let TH = null;
  function shade(hex, f) { // f > 0 lightens toward white, f < 0 darkens
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return hex;
    const n = parseInt(m[1], 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f)));
    return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
  }
  const deckName = (deck) => (TH && TH.decks && TH.decks[deck]) || (deck === 'chance' ? 'Chance' : 'Community Chest');

  function sideOf(i) { return Math.floor(((i % 40) + 40) % 40 / 10); }
  function isCorner(i) { return i % 10 === 0; }
  // Centre, size and print rotation of square i. rot is the canvas rotation that turns the square's
  // own "up" toward the board centre; the same angle (negated) is the mesh yaw for things on it.
  function cell(i) {
    i = ((i % 40) + 40) % 40;
    const s = sideOf(i), k = i % 10, m = H - C / 2;
    if (k === 0) {
      const cx = [m, -m, -m, m][s], cz = [m, m, -m, -m][s];
      return { i, x: cx, z: cz, w: C, d: C, rot: [0, Math.PI / 2, Math.PI, -Math.PI / 2][s], diag: [-Math.PI / 4, Math.PI / 4, 3 * Math.PI / 4, -3 * Math.PI / 4][s], corner: true, side: s };
    }
    const a = CORE - (k - 0.5) * W;
    if (s === 0) return { i, x: a, z: m, w: W, d: C, rot: 0, side: s };
    if (s === 1) return { i, x: -m, z: a, w: W, d: C, rot: Math.PI / 2, side: s };
    if (s === 2) return { i, x: -a, z: -m, w: W, d: C, rot: Math.PI, side: s };
    return { i, x: m, z: -a, w: W, d: C, rot: -Math.PI / 2, side: s };
  }
  // Local point (lx across the square, ly from inner edge -d/2 to outer edge +d/2) to world x/z.
  function local(c, lx, ly) {
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    return { x: c.x + lx * cs - ly * sn, z: c.z + lx * sn + ly * cs };
  }
  // Token parking spots on a square, for n tokens. Returns [{x, z, s(cale)}].
  const JAIL_BOX = { x0: -H + 0.45, x1: -CORE, z0: CORE, z1: H - 0.45 }; // inner part of the Jail corner
  function slots(i, n, jail) {
    const c = cell(i), out = [];
    if (i === 10 && jail) { // inside the bars
      const cx = (JAIL_BOX.x0 + JAIL_BOX.x1) / 2, cz = (JAIL_BOX.z0 + JAIL_BOX.z1) / 2;
      const g = n <= 1 ? [[0, 0]] : n <= 4 ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
      const sp = n <= 4 ? 0.3 : 0.36, sc = n <= 1 ? 0.8 : n <= 4 ? 0.62 : 0.5;
      for (let k = 0; k < n; k++) out.push({ x: cx + g[k][0] * sp, z: cz + g[k][1] * sp, s: sc });
      return out;
    }
    if (i === 10) { // Just Visiting: the L strip along the outer edges
      const e = H - 0.225, path = [[-e, e]];
      for (let k = 1; k <= 4; k++) { path.push([-e + k * 0.36, e]); path.push([-e, e - k * 0.36]); }
      for (let k = 0; k < n; k++) out.push({ x: path[k][0], z: path[k][1], s: 0.56 });
      return out;
    }
    if (i === 0 && classicPrintChoice()) {
      const width = Math.min(.98, Math.max(0,n-1)*.23), scale = n > 4 ? .33 : .48;
      for (let k=0; k<n; k++) {
        const x = n===1 ? .49 : -.49 + k*width/(n-1), p = local(c,x,-.685);
        out.push({x:p.x,z:p.z,s:scale});
      }
      return out;
    }
    if (c.corner) {
      const g = n <= 1 ? [[0, 0]] : n <= 2 ? [[-0.5, 0.2], [0.5, -0.2]] : n <= 4 ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
      const sp = n <= 4 ? 0.36 : 0.46, sc = n <= 1 ? 1 : n <= 4 ? 0.8 : 0.62;
      for (let k = 0; k < n; k++) { const p = local(c, g[k][0] * sp, g[k][1] * sp + 0.1); out.push({ x: p.x, z: p.z, s: sc }); }
      return out;
    }
    let g, sc;
    if (n <= 1) { g = [[0, 0.3]]; sc = 1; }
    else if (n === 2) { g = [[0, 0.02], [0, 0.56]]; sc = 0.85; }
    else if (n <= 4) { g = [[-0.22, 0.05], [0.22, 0.05], [-0.22, 0.52], [0.22, 0.52]]; sc = 0.7; }
    else if (n <= 6) { g = [[-0.22, -0.12], [0.22, -0.12], [-0.22, 0.26], [0.22, 0.26], [-0.22, 0.63], [0.22, 0.63]]; sc = 0.58; }
    else { g = [[-0.22, -0.25], [0.22, -0.25], [-0.22, 0.08], [0.22, 0.08], [-0.22, 0.4], [0.22, 0.4], [-0.22, 0.7], [0.22, 0.7]]; sc = 0.5; }
    for (let k = 0; k < n; k++) { const p = local(c, g[k][0], g[k][1]); out.push({ x: p.x, z: p.z, s: sc }); }
    return out;
  }

  // ---------------------------------------------------------------- small helpers
  const now = () => (T.now ? T.now() : performance.now()) / 1000;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  function angDiff(a, b) { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function money(n) { const m = TH && TH.money; const k = (n || 0).toLocaleString('en-US'); return m ? k + (m.short || m.post) : '$' + k; }
  function newCanvas(w, h) {
    const cv = T.canvas ? T.canvas(w, h) : document.createElement('canvas');
    cv.width = w; cv.height = h;
    return cv;
  }
  function texture(cv, opts) {
    const tx = T.textureFromCanvas ? T.textureFromCanvas(cv) : new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = maxAniso;
    if (opts && opts.noMips) { tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; }
    tx.needsUpdate = true;
    return tx;
  }
  function font(weight, px) { return weight + ' ' + Math.max(1, Math.round(px)) + 'px ' + FONT; }
  function wrapWords(ctx, words, maxW) {
    const lines = [];
    let cur = '';
    words.forEach((w) => {
      const t = cur ? cur + ' ' + w : w;
      if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  // Largest font (px) at which the text fits maxW in at most maxLines lines. Squeezes sideways at the
  // smallest size instead of overflowing.
  function fitText(ctx, text, maxW, maxLines, size, minSize, weight) {
    const words = String(text).toUpperCase().split(/\s+/).filter(Boolean);
    // Shrink the font, but first allow a little sideways squeeze (condensed type reads better than tiny type).
    for (let s = size; s >= minSize; s *= 0.94) {
      ctx.font = font(weight, s);
      const lines = wrapWords(ctx, words, maxW);
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (lines.length <= maxLines && widest <= maxW / 0.82) return { lines, size: s, sq: Math.min(1, maxW / widest) };
    }
    ctx.font = font(weight, minSize);
    let lines = wrapWords(ctx, words, maxW);
    if (lines.length > maxLines) lines = lines.slice(0, maxLines - 1).concat([lines.slice(maxLines - 1).join(' ')]);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    return { lines, size: minSize, sq: Math.min(1, maxW / widest) };
  }
  // Print-only short labels. The canonical names remain on deeds, phones,
  // ownership, accessibility text, turn history and server game data.
  const shortPropertyPrint = {
    'St. Charles Place':'St. Charles Pl.',
    'North Carolina Avenue':'N. Carolina Ave.',
    'The Trailer Park':'Trailer Park',
    'Clay County Landfill':'Clay Co. Landfill',
    'Three Fingers Pub':'3 Fingers Pub',
    'Hawley Post Office':'Post Office',
    'Hawley Public Library':'Public Library',
    'Hawley Community Center':'Community Ctr.',
    'Hawley Rodeo Grounds':'Rodeo Grounds',
    'Hawley High School':'High School',
    'Buffalo River State Park':'Buffalo Riv. Park',
    'Moorhead Center Mall':'Moorhead Mall',
    'Northport Shopping Center':'Northport Center',
    'Fargo Civic Center':'Civic Center',
    'Edgewood Golf Course':'Edgewood Golf',
    'West Acres Mall':'West Acres',

    'Sugar Plum Street':'Sugar Plum St.',
    'Great Smoky Mountains':'Smoky Mountains'
  };
  function fitPropertyPrint(ctx, name, u) {
    const width=.86*u, normal=fitText(ctx,name,width,3,.20*u,.12*u,800);
    if(normal.lines.length<3) return normal;
    const shorter=shortPropertyPrint[name] || name;
    const compact=fitText(ctx,shorter,width,2,.20*u,.16*u,800);
    // Prefer the canonical three lines over a cramped or unrecognizable label.
    return compact.sq>=.82 ? compact : normal;
  }

  function drawLines(ctx, fit, x, y, weight, color, lineH) {
    ctx.font = font(weight, fit.size);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fit.lines.forEach((l, n) => {
      const wd = ctx.measureText(l).width;
      ctx.fillText(l, x, y + n * fit.size * (lineH || 1.02), Math.max(1, wd * fit.sq));
    });
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ---------------------------------------------------------------- the printed board (canvas)
  // Draw a picture given in SVG units (vw x vh), centred, inside 0.8 x 0.52 world units at s = 1
  // (the room between a corner's two lines of words).
  function svgIcon(ctx, u, s, vw, vh, draw) {
    const k = Math.min(0.8 / vw, 0.52 / vh) * u * s;
    ctx.save(); ctx.scale(k, k); ctx.translate(-vw / 2, -vh / 2);
    ctx.strokeStyle = LINE; ctx.lineJoin = 'round';
    draw(ctx);
    ctx.restore();
  }
  // Icons are drawn in a unit box (u = px per world unit), centred on 0,0.
  const ICON = {
    chest(ctx, u, s) { // treasure chest
      const w = 0.78 * s * u, h = 0.5 * s * u;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.035 * u;
      ctx.strokeStyle = '#2a1a0c';
      // body
      ctx.fillStyle = '#8b5a2b';
      roundRect(ctx, -w / 2, -h * 0.05, w, h * 0.62, 0.04 * u); ctx.fill(); ctx.stroke();
      // lid
      ctx.fillStyle = '#a86f35';
      ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.05); ctx.lineTo(-w / 2, -h * 0.25);
      ctx.quadraticCurveTo(0, -h * 0.75, w / 2, -h * 0.25); ctx.lineTo(w / 2, -h * 0.05); ctx.closePath(); ctx.fill(); ctx.stroke();
      // gold bands + lock
      ctx.fillStyle = '#f2c230';
      [-0.32, 0.32].forEach((f) => { ctx.fillRect(f * w - 0.035 * u, -h * 0.5, 0.07 * u, h * 1.07); });
      ctx.fillRect(-w / 2, -h * 0.09, w, 0.06 * u);
      roundRect(ctx, -0.08 * u * s, -h * 0.12, 0.16 * u * s, 0.2 * u * s, 0.03 * u); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a1a0c';
      ctx.beginPath(); ctx.arc(0, -h * 0.02, 0.025 * u, 0, Math.PI * 2); ctx.fill();
      // coins peeking out
      ctx.fillStyle = '#ffd84d';
      [[-0.18, -0.36], [0.02, -0.42], [0.2, -0.35]].forEach(([fx, fy]) => { ctx.beginPath(); ctx.ellipse(fx * w, fy * h, 0.07 * u, 0.04 * u, 0, 0, Math.PI * 2); ctx.fill(); });
    },
    train(ctx, u, s) {
      const k = u * s;
      ctx.fillStyle = '#1d2320';
      ctx.fillRect(-0.36 * k, -0.06 * k, 0.5 * k, 0.2 * k); // boiler
      ctx.fillRect(0.1 * k, -0.24 * k, 0.24 * k, 0.38 * k); // cab
      ctx.fillRect(0.06 * k, -0.28 * k, 0.32 * k, 0.05 * k); // cab roof
      ctx.fillRect(-0.3 * k, -0.22 * k, 0.08 * k, 0.17 * k); // chimney
      ctx.fillRect(-0.34 * k, -0.25 * k, 0.12 * k, 0.04 * k);
      ctx.beginPath(); ctx.moveTo(-0.36 * k, 0.14 * k); ctx.lineTo(-0.46 * k, 0.22 * k); ctx.lineTo(-0.36 * k, 0.22 * k); ctx.fill(); // cow catcher
      ctx.fillStyle = BOARD_BG;
      ctx.fillRect(0.15 * k, -0.19 * k, 0.14 * k, 0.1 * k); // window
      ctx.fillStyle = '#1d2320';
      [[-0.26, 0.2, 0.07], [-0.08, 0.2, 0.07], [0.2, 0.17, 0.1]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x * k, y * k, r * k, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = BOARD_BG;
      [[-0.26, 0.2, 0.025], [-0.08, 0.2, 0.025], [0.2, 0.17, 0.035]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x * k, y * k, r * k, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = 'rgba(29,35,32,.35)'; // smoke
      [[-0.2, -0.32, 0.045], [-0.1, -0.36, 0.05]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x * k, y * k, r * k, 0, Math.PI * 2); ctx.fill(); });
    },
    bulb(ctx, u, s) {
      const k = u * s;
      ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#1d2320'; ctx.lineWidth = 0.03 * u;
      ctx.beginPath(); ctx.arc(0, -0.08 * k, 0.24 * k, Math.PI * 0.78, Math.PI * 2.22); ctx.lineTo(0.1 * k, 0.2 * k); ctx.lineTo(-0.1 * k, 0.2 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9aa3a0';
      ctx.fillRect(-0.11 * k, 0.21 * k, 0.22 * k, 0.12 * k); ctx.strokeRect(-0.11 * k, 0.21 * k, 0.22 * k, 0.12 * k);
      ctx.beginPath(); ctx.moveTo(-0.11 * k, 0.27 * k); ctx.lineTo(0.11 * k, 0.27 * k); ctx.stroke();
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 0.025 * u;
      ctx.beginPath(); ctx.moveTo(-0.06 * k, 0.18 * k); ctx.lineTo(-0.06 * k, -0.04 * k); ctx.lineTo(0, -0.12 * k); ctx.lineTo(0.06 * k, -0.04 * k); ctx.lineTo(0.06 * k, 0.18 * k); ctx.stroke();
      ctx.strokeStyle = '#f2b705'; ctx.lineWidth = 0.03 * u; // rays
      for (let a = 0; a < 7; a++) { const t = Math.PI * (1.05 + a * 0.15); ctx.beginPath(); ctx.moveTo(Math.cos(t) * 0.32 * k, -0.08 * k + Math.sin(t) * 0.32 * k); ctx.lineTo(Math.cos(t) * 0.42 * k, -0.08 * k + Math.sin(t) * 0.42 * k); ctx.stroke(); }
    },
    tap(ctx, u, s) {
      const k = u * s;
      ctx.fillStyle = '#7c8a94'; ctx.strokeStyle = '#1d2320'; ctx.lineWidth = 0.03 * u;
      ctx.beginPath(); ctx.moveTo(-0.38 * k, -0.12 * k); ctx.lineTo(0.12 * k, -0.12 * k); ctx.quadraticCurveTo(0.26 * k, -0.12 * k, 0.26 * k, 0.02 * k); ctx.lineTo(0.26 * k, 0.06 * k); ctx.lineTo(0.12 * k, 0.06 * k); ctx.lineTo(0.12 * k, 0.04 * k); ctx.lineTo(-0.38 * k, 0.04 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(-0.06 * k, -0.24 * k, 0.1 * k, 0.12 * k); ctx.strokeRect(-0.06 * k, -0.24 * k, 0.1 * k, 0.12 * k);
      ctx.fillRect(-0.18 * k, -0.3 * k, 0.34 * k, 0.06 * k); ctx.strokeRect(-0.18 * k, -0.3 * k, 0.34 * k, 0.06 * k);
      ctx.fillStyle = '#2f8fe0'; // drops
      [[0.19, 0.2, 0.9]].forEach(([x, y, f]) => {
        ctx.beginPath(); ctx.moveTo(x * k, (y - 0.09 * f) * k); ctx.quadraticCurveTo((x + 0.07 * f) * k, y * k, x * k, (y + 0.05 * f) * k); ctx.quadraticCurveTo((x - 0.07 * f) * k, y * k, x * k, (y - 0.09 * f) * k); ctx.fill();
      });
    },
    ring(ctx, u, s) {
      const k = u * s;
      ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 0.06 * k;
      ctx.beginPath(); ctx.ellipse(0, 0.08 * k, 0.24 * k, 0.2 * k, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#7fd6f5'; ctx.strokeStyle = '#1d2320'; ctx.lineWidth = 0.025 * u;
      ctx.beginPath(); ctx.moveTo(-0.14 * k, -0.18 * k); ctx.lineTo(-0.08 * k, -0.27 * k); ctx.lineTo(0.08 * k, -0.27 * k); ctx.lineTo(0.14 * k, -0.18 * k); ctx.lineTo(0, -0.04 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
    },
    diamond(ctx, u, s) {
      const k = u * s;
      ctx.fillStyle = '#1d2320';
      ctx.beginPath(); ctx.moveTo(0, -0.24 * k); ctx.lineTo(0.22 * k, 0); ctx.lineTo(0, 0.24 * k); ctx.lineTo(-0.22 * k, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = BOARD_BG;
      ctx.beginPath(); ctx.moveTo(0, -0.12 * k); ctx.lineTo(0.11 * k, 0); ctx.lineTo(0, 0.12 * k); ctx.lineTo(-0.11 * k, 0); ctx.closePath(); ctx.fill();
    },
    car(ctx, u, s) {
      const k = u * s;
      ctx.fillStyle = '#e0302a'; ctx.strokeStyle = '#1d2320'; ctx.lineWidth = 0.03 * u; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-0.44 * k, 0.08 * k); ctx.lineTo(-0.42 * k, -0.04 * k); ctx.lineTo(-0.24 * k, -0.08 * k); ctx.lineTo(-0.14 * k, -0.22 * k); ctx.lineTo(0.14 * k, -0.22 * k);
      ctx.lineTo(0.26 * k, -0.08 * k); ctx.lineTo(0.42 * k, -0.05 * k); ctx.lineTo(0.44 * k, 0.08 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#bfe3f2';
      ctx.beginPath(); ctx.moveTo(-0.2 * k, -0.09 * k); ctx.lineTo(-0.12 * k, -0.19 * k); ctx.lineTo(-0.01 * k, -0.19 * k); ctx.lineTo(-0.01 * k, -0.09 * k); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.03 * k, -0.09 * k); ctx.lineTo(0.03 * k, -0.19 * k); ctx.lineTo(0.12 * k, -0.19 * k); ctx.lineTo(0.21 * k, -0.09 * k); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1d2320';
      [-0.25, 0.25].forEach((x) => { ctx.beginPath(); ctx.arc(x * k, 0.09 * k, 0.09 * k, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#c9cfcc';
      [-0.25, 0.25].forEach((x) => { ctx.beginPath(); ctx.arc(x * k, 0.09 * k, 0.035 * k, 0, Math.PI * 2); ctx.fill(); });
    },
    // The themed Free Parking pictures: the same drawings as the 2D board, in its SVG units.
    flag(ctx, u, s) { svgIcon(ctx, u, s, 40, 32, (x) => {
      x.fillStyle = '#3c9a3f'; x.lineWidth = 1.5; x.beginPath(); x.ellipse(20, 28, 15, 3.2, 0, 0, Math.PI * 2); x.fill(); x.stroke();
      x.lineWidth = 2.2; x.beginPath(); x.moveTo(14, 28); x.lineTo(14, 3); x.stroke();
      x.fillStyle = '#ed1b24'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(15, 3); x.lineTo(30, 8); x.lineTo(15, 13); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#fff'; x.lineWidth = 1.2; x.beginPath(); x.arc(23, 26, 2.3, 0, Math.PI * 2); x.fill(); x.stroke();
    }); },
    tent(ctx, u, s) { svgIcon(ctx, u, s, 40, 30, (x) => {
      x.fillStyle = '#e0782f'; x.lineWidth = 1.8; x.beginPath(); x.moveTo(3, 27); x.lineTo(20, 4); x.lineTo(37, 27); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#5a3416'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(20, 4); x.lineTo(14, 27); x.lineTo(26, 27); x.closePath(); x.fill(); x.stroke();
      x.lineWidth = 2; x.lineCap = 'round'; x.beginPath(); x.moveTo(1, 27.5); x.lineTo(39, 27.5); x.stroke();
    }); },
    mug(ctx, u, s) { svgIcon(ctx, u, s, 36, 32, (x) => {
      x.fillStyle = '#c98a2b'; x.lineWidth = 1.6; roundRect(x, 6, 4, 18, 25, 3); x.fill(); x.stroke();
      x.lineWidth = 2.2; x.beginPath(); x.moveTo(24, 12); x.lineTo(28, 12); x.arc(28, 16, 4, -Math.PI / 2, Math.PI / 2); x.lineTo(24, 20); x.stroke();
      x.fillStyle = '#fff8e6'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(5, 9);
      x.bezierCurveTo(5, 5, 9, 3, 12, 5); x.bezierCurveTo(14, 2, 19, 2, 21, 5); x.bezierCurveTo(24, 4, 26, 6, 25, 9); x.closePath(); x.fill(); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(11, 13); x.lineTo(11, 24); x.moveTo(16, 13); x.lineTo(16, 24); x.stroke();
    }); },
    ship(ctx, u, s) { svgIcon(ctx, u, s, 44, 28, (x) => {
      x.fillStyle = '#9aa3b4'; x.lineWidth = 1.4;
      [[9, 3], [19, 25]].forEach(([y0, y1]) => { x.beginPath(); x.moveTo(18, y0); x.lineTo(22, y1); x.lineTo(30, y1); x.lineTo(28, y0); x.fill(); x.stroke(); });
      x.fillStyle = '#c9ced8'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(3, 16); x.lineTo(18, 9); x.lineTo(36, 9); x.lineTo(41, 14); x.lineTo(36, 19); x.lineTo(18, 19); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#56b6f0'; x.lineWidth = 1; x.beginPath(); x.arc(33, 14, 2.2, 0, Math.PI * 2); x.fill(); x.stroke();
      x.strokeStyle = '#ff9a3c'; x.lineWidth = 1.8; x.lineCap = 'round'; x.beginPath(); x.moveTo(1, 13); x.lineTo(5, 13); x.moveTo(1, 16); x.lineTo(4, 16); x.moveTo(1, 19); x.lineTo(5, 19); x.stroke();
    }); },
    badge(ctx, u, s) { // police badge for Go To Jail
      const k = u * s;
      ctx.fillStyle = '#1f4aa8'; ctx.strokeStyle = '#1d2320'; ctx.lineWidth = 0.03 * u;
      ctx.beginPath(); ctx.moveTo(0, -0.3 * k); ctx.quadraticCurveTo(0.14 * k, -0.2 * k, 0.26 * k, -0.22 * k); ctx.quadraticCurveTo(0.3 * k, 0.12 * k, 0, 0.32 * k);
      ctx.quadraticCurveTo(-0.3 * k, 0.12 * k, -0.26 * k, -0.22 * k); ctx.quadraticCurveTo(-0.14 * k, -0.2 * k, 0, -0.3 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd84d';
      ctx.beginPath();
      for (let n = 0; n < 10; n++) { const r = (n % 2 ? 0.06 : 0.14) * k, a = -Math.PI / 2 + n * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, 0.01 * k + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
    }
  };

  // Paint the whole board top. Returns the canvas.

  // Optional 3D artwork: paint synchronously underneath logo, decks and tokens.

  const sharedMaps = {"starwars":["#10182b","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><path d=\"M323 318h.1M917 264h.1M55 490h.1M89 612h.1M787 270h.1M221 408h.1M775 314h.1M409 388h.1M243 694h.1M637 760h.1M239 890h.1M9 356h.1M899 462h.1M261 248h.1M991 250h.1M193 772h.1M355 590h.1M21 288h.1M535 522h.1M873 340h.1M907 718h.1M69 192h.1M23 866h.1M505 420h.1M715 814h.1M725 80h.1M255 818h.1M945 884h.1M947 550h.1M781 776h.1M799 898h.1M73 68h.1M339 46h.1M725 760h.1M679 402h.1M377 524h.1M251 214h.1M997 328h.1M111 90h.1M193 12h.1M363 470h.1M605 624h.1M511 130h.1M89 516h.1M603 934h.1M293 840h.1M735 234h.1M241 500h.1\" stroke=\"#849dd3\" stroke-width=\"5\" stroke-linecap=\"round\" opacity=\".64\"/><g fill=\"none\" stroke=\"#849dd3\" color=\"#849dd3\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><circle cx=\"760\" cy=\"315\" r=\"203\"/><ellipse cx=\"760\" cy=\"315\" rx=\"303\" ry=\"52\" transform=\"rotate(-22 760 315)\"/><path d=\"M72 792l244-128 117 39-114 21-58 51-112 30z\"/></g></svg>"],"lotr":["#d7c6a1","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#576b4d\" color=\"#576b4d\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M0 224Q122 134 250 265T529 394q148 56 216 229t255 85M25 242q167-62 214 56t278 101q150 59 216 232t267 95M592 264l65-104 47 72 43-39 75 109m-610 475 70-121 54 66m107 20 75-104 48 46 57-53 53 98\"/></g></svg>"],"potter":["#282439","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><path d=\"M323 318h.1M917 264h.1M55 490h.1M89 612h.1M787 270h.1M221 408h.1M775 314h.1M409 388h.1M243 694h.1M637 760h.1M239 890h.1M9 356h.1M899 462h.1M261 248h.1M991 250h.1M193 772h.1M355 590h.1M21 288h.1M535 522h.1M873 340h.1M907 718h.1M69 192h.1M23 866h.1M505 420h.1M715 814h.1M725 80h.1M255 818h.1M945 884h.1M947 550h.1M781 776h.1M799 898h.1M73 68h.1M339 46h.1M725 760h.1M679 402h.1M377 524h.1M251 214h.1M997 328h.1M111 90h.1M193 12h.1M363 470h.1M605 624h.1M511 130h.1M89 516h.1M603 934h.1M293 840h.1M735 234h.1M241 500h.1\" stroke=\"#c9a96e\" stroke-width=\"5\" stroke-linecap=\"round\" opacity=\".64\"/><g fill=\"none\" stroke=\"#c9a96e\" color=\"#c9a96e\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M60 870h90V699h52V559l42-98 41 98v128h95v-89l43-118 43 118v92h118v180zM720 87c82 114 74 216-8 311 134-48 169-228 8-311zM655 821h241v-88l-48-53-28 42v-156l-48-70-49 70v150l-28-36-40 48z\"/></g></svg>"],"northpole":["#dcebe1","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><path d=\"M323 318h.1M917 264h.1M55 490h.1M89 612h.1M787 270h.1M221 408h.1M775 314h.1M409 388h.1M243 694h.1M637 760h.1M239 890h.1M9 356h.1M899 462h.1M261 248h.1M991 250h.1M193 772h.1M355 590h.1M21 288h.1M535 522h.1M873 340h.1M907 718h.1M69 192h.1M23 866h.1M505 420h.1M715 814h.1M725 80h.1M255 818h.1M945 884h.1M947 550h.1M781 776h.1M799 898h.1M73 68h.1M339 46h.1M725 760h.1M679 402h.1M377 524h.1M251 214h.1M997 328h.1M111 90h.1M193 12h.1M363 470h.1M605 624h.1M511 130h.1M89 516h.1M603 934h.1M293 840h.1M735 234h.1M241 500h.1\" stroke=\"white\" stroke-width=\"5\" stroke-linecap=\"round\" opacity=\".64\"/><g fill=\"none\" stroke=\"#536f64\" color=\"#536f64\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M0 827l215-101 130 41 293-114 362 131M86 754l143-111 146 111m-275 0v126h257V754m-202 7h51v40h-51z m97 0h51v40h-51zM777 700l67-124 65 124h-30l47 60H762l48-60z\"/></g></svg>"],"world":["#e8ddc7","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#385e68\" color=\"#385e68\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><ellipse cx=\"495\" cy=\"488\" rx=\"453\" ry=\"387\"/><ellipse cx=\"495\" cy=\"488\" rx=\"302\" ry=\"387\"/><ellipse cx=\"495\" cy=\"488\" rx=\"131\" ry=\"387\"/><path d=\"M43 488H951M106 290h778M105 681h779M135 792l46-146 46 146m-74-60h56m549-534h138l-67-39zM760 205v64m36-64v64m37-64v64m37-64v64m-122 7h153\"/></g></svg>"],"parks":["#cbdcbf","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#355b45\" color=\"#355b45\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M0 823l208-174 66 50 124-164 113 121 146-110 101 97 242-128M540 100q180 110 230 194t201 103M683 842l71-132 70 132h-37l47 73H661l47-73z\"/></g></svg>"],"golf":["#d8e7c9","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#406845\" color=\"#406845\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M-40 915 Q234 976 403 763 T622 425 Q795 206 962 252L951 181Q744 76 571 275T371 610Q203 831-15 767z\" fill=\"currentColor\" opacity=\".19\"/><path d=\"M861 287v-169l107 31-107 30m-25 107q24-19 57 0-32 20-57 0z\"/></g></svg>"],"companies":["#e2e7ea","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#3f5667\" color=\"#3f5667\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M-40 780H1040M-40 720H1040M-40 660H1040M60 620V388h90v232m20 0V284h118v336m20 0V454h122v166m24 0V372h99v248m20 0V323h71v297m26 0V419h142v201m30 0V230h87v390\"/></g></svg>"],"space":["#162a39","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><path d=\"M323 318h.1M917 264h.1M55 490h.1M89 612h.1M787 270h.1M221 408h.1M775 314h.1M409 388h.1M243 694h.1M637 760h.1M239 890h.1M9 356h.1M899 462h.1M261 248h.1M991 250h.1M193 772h.1M355 590h.1M21 288h.1M535 522h.1M873 340h.1M907 718h.1M69 192h.1M23 866h.1M505 420h.1M715 814h.1M725 80h.1M255 818h.1M945 884h.1M947 550h.1M781 776h.1M799 898h.1M73 68h.1M339 46h.1M725 760h.1M679 402h.1M377 524h.1M251 214h.1M997 328h.1M111 90h.1M193 12h.1M363 470h.1M605 624h.1M511 130h.1M89 516h.1M603 934h.1M293 840h.1M735 234h.1M241 500h.1\" stroke=\"#9ec4c1\" stroke-width=\"5\" stroke-linecap=\"round\" opacity=\".64\"/><g fill=\"none\" stroke=\"#9ec4c1\" color=\"#9ec4c1\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><circle cx=\"230\" cy=\"290\" r=\"142\"/><circle cx=\"230\" cy=\"290\" r=\"109\"/><ellipse cx=\"462\" cy=\"546\" rx=\"563\" ry=\"175\" transform=\"rotate(-24 462 546)\"/><path d=\"M765 777l-36-186 54 38 21-119 31 30-3 151z\"/></g></svg>"],"hawley":["#eadbbc","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#5f6d54\" color=\"#5f6d54\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M0 714Q231 567 478 713T1000 681M0 760Q231 613 478 759T1000 727M0 806Q231 659 478 805T1000 773M720 408h116v112H720z m-30 0 86-69 91 69m-66-49v-53h44v87\"/></g></svg>"],"fm":["#dce6e4","<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1000 1000\"><g fill=\"none\" stroke=\"#426b76\" color=\"#426b76\" opacity=\".54\" stroke-width=\"5\"><rect x=\"26\" y=\"26\" width=\"948\" height=\"948\" rx=\"19\" opacity=\".6\"/><path d=\"M668 0q-17 150-185 268t-42 242-75 215-30 275M708 0q-17 158-189 292t-42 239-78 217-21 252M156 801v-89h45v89m11 0V666h59v135m13 0V748h61v53M650 272v-122h47v122m16 0v-161h77v161m16 0V194h61v78M98 820h297m208-533h305\"/></g></svg>"]};
  const parsedMaps = new Map();
  function printMap(ctx,id){
    const art=sharedMaps[id]; if(!art) return false;
    ctx.fillStyle=art[0];ctx.fillRect(0,0,1000,1000);
    let root=parsedMaps.get(id);
    if(!root){root=(new DOMParser()).parseFromString(art[1],'image/svg+xml').documentElement;parsedMaps.set(id,root);}
    function node(el, inherited={}){
      const a=(k)=>el.getAttribute(k), n=(k)=>+a(k)||0;
      const next={...inherited};
      for(const k of ['stroke','fill','stroke-width','stroke-linecap','color']) if(a(k)!=null) next[k]=a(k);
      ctx.save();if(a('opacity')!=null)ctx.globalAlpha*=Number(a('opacity'));
      if(a('transform')?.startsWith('rotate')){const t=a('transform').slice(7,-1).split(/[ ,]+/).map(Number);ctx.translate(t[1]||0,t[2]||0);ctx.rotate(t[0]*Math.PI/180);ctx.translate(-(t[1]||0),-(t[2]||0));}
      let p=new Path2D();
      switch(el.localName){
        case 'path':p=new Path2D(a('d'));break;
        case 'rect':p.roundRect(n('x'),n('y'),n('width'),n('height'),n('rx'));break;
        case 'ellipse':p.ellipse(n('cx'),n('cy'),n('rx'),n('ry'),0,0,2*Math.PI);break;
        case 'circle':p.arc(n('cx'),n('cy'),n('r'),0,2*Math.PI);break;
      }
      const c=(x)=>x==='currentColor'?next.color||'#222':x;
      if(next.fill&&next.fill!=='none'){ctx.fillStyle=c(next.fill);ctx.fill(p)}
      if(next.stroke&&next.stroke!=='none'){ctx.strokeStyle=c(next.stroke);ctx.lineWidth=+(next['stroke-width']||1);ctx.lineCap=next['stroke-linecap']||'butt';ctx.stroke(p)}
      for(const child of el.children)node(child,next);
      ctx.restore();
    }
    node(root);
    return true;
  }
  const flatPrintCache = new Map();
  function flatPrint(theme){
    const id=theme?.id;
    if(!id) return null;
    if(flatPrintCache.has(id))return flatPrintCache.get(id);
    const c=newCanvas(1200,1200), ctx=c.getContext('2d'), u=1200/(2*CORE);
    if(!ctx)return null;
    const before=TH;
    try{
      TH=theme;
      ctx.fillStyle=theme.center||'#cbe4ce';ctx.fillRect(0,0,1200,1200);
      editionPrint(ctx,u,v=>(v+CORE)*u);
      paintLogo(ctx,u,v=>(v+CORE)*u);
      const src=c.toDataURL();flatPrintCache.set(id,src);return src;
    }finally{TH=before;}
  }

  const subjectDesigns = {"northpole":{"palette":{"1":["#95b7c9","#f1f8f8","#b4d0de"],"3":["#719caf","#e2f1f8","#96b6c8"],"6":["#a33d48","#f0eee1","#702c3c"],"8":["#9a5a39","#f3ddab","#6c4140"],"9":["#ae495b","#fff0df","#676d5b"],"11":["#456849","#7f9c67","#a94f59"],"13":["#814a42","#e8a250","#533a36"],"14":["#749dae","#eff9fa","#adc7d9"],"16":["#87614c","#d7a985","#6f493b"],"18":["#a6bfcc","#f3f6ea","#8b4148"],"19":["#8b5550","#dbc3a3","#5c6c56"],"21":["#80aabc","#f2f6f2","#98505a"],"23":["#855e79","#ca8d9c","#664959"],"24":["#53716a","#f4f7ed","#a6c2b8"],"26":["#ab5157","#edc77d","#743b49"],"27":["#62836c","#c1d8c0","#d5bc8b"],"29":["#9b7648","#e5c975","#6d5849"],"31":["#8d524a","#f0d6aa","#6e5143"],"32":["#9d5b58","#e1b17c","#687b60"],"34":["#a26943","#e4ba83","#653c34"],"37":["#6b6859","#dfca9e","#995950"],"39":["#944d54","#fbf3da","#e0ad63"]},"motifs":{"9":["M24 2a13 13 0 1 1 0 26 13 13 0 1 1 0-26","M24 3q8 0 11 8l-9 2-2-10zm-2 10-9-5q-5 6-2 12l11-7zm4 3 8 7q-6 7-14 3l6-10z","M22 12a3 3 0 1 1 0 6 3 3 0 1 1 0-6"],"27":["M1 17q6 8 12 0t12 0 11 0 11 1v7q-7-8-12 0t-12 0-12 0-10-1z","M3 16q7 5 11-2t12 1 11 0 8 1v3q-5-4-9 0t-11-1-11 0-11 0z","M10 7h3v4h-3zm14 1h3v4h-3zm13-1h3v4h-3z"]}},"starwars":{"palette":{"1":["#a58160","#d5b892","#6f665b"],"3":["#b88b5e","#edd6a5","#8e6243"],"6":["#7899b0","#ecf4f2","#aec6d5"],"8":["#586f52","#91a27a","#405648"],"9":["#426b55","#81a077","#705e43"],"11":["#b18b89","#e7c5b8","#73889d"],"13":["#416b57","#819d71","#314f47"],"14":["#668175","#cdccb0","#a08a71"],"16":["#b49373","#e1c29c","#87654b"],"18":["#9e775e","#c7a07d","#6d6059"],"19":["#7d8c9f","#c7c8d8","#d3a197"],"21":["#42444c","#d37742","#a94d3e"],"23":["#a67552","#dba878","#7f5141"],"24":["#536f85","#d6e2e6","#8daaba"],"26":["#5c7865","#94c2c1","#d4c895"],"27":["#9a845d","#c9b079","#66816b"],"29":["#70838d","#dce3e4","#8ba396"],"31":["#596a79","#dfe8ea","#778d9e"],"32":["#4b577e","#8e88aa","#d1c8e9"],"34":["#606f80","#b9c6d1","#39485b"],"37":["#9a9b8e","#dcd1ad","#777d82"],"39":["#657380","#9da8b3","#e2b76e"]}},"parks":{"palette":{"1":["#513522","#856944","#c4a66b"],"3":["#8d4e3b","#bc8062","#f5c89a"],"6":["#284d56","#397d87","#a8d9df"],"8":["#493334","#77584e","#d2aa83"],"9":["#946939","#c69450","#f6d783"],"11":["#2c4e5a","#8b795d","#f1dfbd"],"13":["#32463b","#6b8056","#beaa6e"],"14":["#354e46","#637e62","#becdc2"],"16":["#345242","#748247","#8db7a5"],"18":["#485339","#818651","#dcc685"],"19":["#a05b3e","#cb8960","#ebc78f"],"21":["#934931","#c27a56","#efbb88"],"23":["#a24e31","#d47748","#f6be79"],"24":["#325969","#7da5ae","#d7edf1"],"26":["#3c5365","#86a0b4","#eaf4f6"],"27":["#29473f","#577963","#a8ac70"],"29":["#485860","#778d96","#d6e1dd"],"31":["#3c5560","#7a9c9e","#e1e8e0"],"32":["#3a4d39","#895638","#ca935a"],"34":["#884f3f","#c38861","#ead1a2"],"37":["#495751","#8f9e92","#e6e8d6"],"39":["#46625c","#b3a67a","#f7eee0"]},"center":{"bg":"#e7d1a1","ink":"#26443f","highlight":"#c68245","paths":["M0 790L173 587 244 573 368 346 421 403 498 267 592 393 648 466 717 442 811 573 867 587 1000 720V1000H0Z M0 997L80 835 105 806 132 848 166 770 206 876 238 849 260 906V1000Z M1000 1000H813L839 907 861 886 891 797 937 892 954 868 1000 958Z","M0 735L146 620 242 586 370 347 421 403 499 267 587 385 651 468 708 446 806 573 870 590 1000 719L916 699 845 681 775 636 704 651 647 579 578 551 526 458 467 474 415 453 371 414 331 479 273 563 213 622 143 646Z M184 1000C365 876 523 953 617 839 693 750 795 809 875 758 830 828 714 795 659 872 612 934 527 957 461 1000Z","M498 267L560 346 575 372 525 353 497 319 471 371 432 386Z M369 347L411 392 393 385 371 375 342 411Z M790 362A71 71 0 1 1 932 362 71 71 0 1 1 790 362Z M625 865C678 806 736 798 790 799 740 813 720 829 684 848Z"]},"mark":{"bg":"#315449","ink":"#f1ddae","edge":"#b87943","style":"sans"}},"lotr":{"palette":{"1":["#36583c","#6d8248","#dbc177"],"3":["#3c5132","#799451","#bb9b54"],"6":["#495843","#84916c","#d6c899"],"8":["#4d3d32","#82684b","#dfb978"],"9":["#514c45","#837a69","#b2a891"],"11":["#3a5261","#809b96","#dce2be"],"13":["#302e35","#605966","#b3a079"],"14":["#4a6042","#849269","#e9c878"],"16":["#263d31","#4f6b4b","#87965b"],"18":["#5c4c35","#8f7958","#d5af62"],"19":["#43474b","#737b7c","#b9b597"],"21":["#313d38","#626a56","#9b9c77"],"23":["#3a473d","#6c7554","#c1ad75"],"24":["#51564e","#92927b","#d4c3a0"],"26":["#394f58","#6a8e99","#c49c66"],"27":["#5a4841","#907866","#c9ac7d"],"29":["#343d37","#617260","#b3a56a"],"31":["#455e64","#829c9f","#e8dbc3"],"32":["#373938","#615a4c","#ad9367"],"34":["#302b2c","#5d4941","#d67048"],"37":["#5a655a","#9b9f90","#e9e3ca"],"39":["#3e3030","#794c3a","#e99157"]},"center":{"bg":"#e6d5ad","ink":"#4f4a35","highlight":"#a37c47","paths":["M44 630C76 588 115 590 149 547L225 524 258 466 311 459 349 420 366 365 444 313 504 290 539 238 597 207L627 234 615 289 665 338 715 341 756 380 807 373 872 419 902 476 944 524 925 599 864 632 850 694 783 736 746 802 675 826 583 809 513 874 446 849 383 870 310 823 269 770 216 752 151 709 96 715 73 685Z","M163 572C222 544 244 546 280 491L366 456 416 361 494 334 564 270 586 249 569 311 603 355 648 394 721 384 769 436 841 422 882 498 905 546 867 583 824 595 822 650 760 696 717 766 675 787 597 771 521 824 465 812 389 833 323 791 285 734 226 708 177 671 111 685 107 651Z M179 372L219 275 223 365 321 389 226 410 222 507 200 411 103 389 199 377Z","M398 569L439 515 459 542 488 496 518 568H501L489 536 472 559 458 550 443 569Z M503 489L552 407 573 438 598 405 643 490H624L597 438 575 458 551 439 519 489Z M648 696L679 639 704 656 735 596 763 651 804 684 772 679 737 638 716 689 679 667 660 696Z M541 509C560 552 531 573 549 606 565 633 600 630 622 649 638 665 628 684 645 702 654 712 672 716 699 719 663 726 642 721 630 706 615 689 626 673 608 658 591 645 551 646 535 614 510 573 552 551 541 509Z M204 383L217 385 220 330 225 385 263 389 226 393 222 453 218 393 180 389Z"]},"mark":{"bg":"#55432f","ink":"#efdaa9","edge":"#9f7849","style":"serif"}},"world":{"palette":{"1":["#433B29","#91836A","#C9AD75"],"3":["#743F30","#B76950","#E5A67D"],"6":["#344B32","#637D47","#C3B07D"],"8":["#33423E","#66736D","#EEE8D5"],"9":["#18465B","#3F8192","#C0E1DE"],"11":["#594637","#A18764","#D7C393"],"13":["#504139","#9B6950","#C38B61"],"14":["#3D4847","#879892","#D1B38B"],"16":["#424752","#768096","#E8DFCF"],"18":["#6C5138","#C0A07A","#F2E3BA"],"19":["#694E41","#B98958","#E8BF88"],"21":["#414D4D","#889B9A","#D8DDCD"],"23":["#60554F","#B8ACA0","#FCF2DD"],"24":["#334551","#899BA0","#FFF3DB"],"26":["#725840","#C9AA7A","#E9D5AD"],"27":["#846035","#B8944F","#EAD096"],"29":["#304E5A","#64909F","#D7E5DE"],"31":["#51483B","#90806A","#D0B889"],"32":["#2D4557","#7793A1","#F6E8D2"],"34":["#534A42","#9E8064","#DCC486"],"37":["#224B49","#488272","#93B6A6"],"39":["#493F3B","#806954","#C7A479"]},"center":{"bg":"#ded0ac","ink":"#224849","highlight":"#9b5f43","paths":["M500 114a386 386 0 1 0 .1 0z M500 141a359 359 0 1 1 -.1 0z M500 197a303 303 0 1 0 .1 0z","M270 293l58-37 57 11 21 27 40 7 22 35-47 21-21 36-48 3-11 37-43-27-22-47zM374 425l58 5 42 43-9 59-36 27-10 52-21 34-20-42 2-68-25-44zM484 267l53-25 53 11 38-5 45 17 43 20 49 45 4 27-38 5-17-28-34 44-25 2-19-22-33 13-16 61-30 53-34-13-14-50-24-31-47 8-26-26 14-29 60-17-8-32-44-12zM678 536l41-19 40 11 14 26-19 42-66-1-25-24z","M488 96l12-45 12 45-12 24zM488 904l12 45 12-45-12-24zM96 488l-45 12 45 12 24-12zM904 488l45 12-45 12-24-12zM233 701c159-148 370-267 548-325l5 11c-174 60-383 172-543 326zM718 374l61-26-21 38-37 29 12-23-29 3z"]},"mark":{"bg":"#254946","ink":"#f8e8bc","edge":"#ad7246","style":"serif"}},"potter":{"palette":{"1":["#3B4036","#7D7963","#C5B49A"],"3":["#332E37","#67566D","#BA9C7C"],"6":["#5B392F","#A16749","#C69A6A"],"8":["#404D46","#768075","#C6B595"],"9":["#53615A","#879496","#D8CFB7"],"11":["#302B37","#584155","#A67966"],"13":["#382E2D","#6E5245","#CFAA79"],"14":["#373441","#786388","#B89169"],"16":["#354344","#5F777A","#D4DDD3"],"18":["#50334B","#9B5672","#E0A79F"],"19":["#352C30","#735349","#C59A6C"],"21":["#253F3F","#4E6F58","#99A66D"],"23":["#4B3F34","#8B6B51","#C2AD82"],"24":["#493C35","#8C634B","#D5A96A"],"26":["#363847","#615E72","#AD9881"],"27":["#2B473D","#588271","#C8C09B"],"29":["#424752","#7D8C95","#DFD9C7"],"31":["#423352","#755A83","#D9B982"],"32":["#45363B","#90675F","#E9BD79"],"34":["#492D36","#8A4F56","#E2B96D"],"37":["#3F324C","#785B90","#DFBE7F"],"39":["#343544","#656885","#E1B884"]},"center":{"bg":"#292941","ink":"#15182b","highlight":"#d7ad63","paths":["M0 665l133-73 97-14 87 33 90-40 90 14 96-120 110 51 73 111 100-59 124-2v434H0zM500 169a159 159 0 1 0 .1 0zM500 190a137 137 0 1 1 -.1 0z","M149 627l28-29 36-17v-87h-10l35-64 34 64h-11v55h53v-76h-13l35-72 34 72h-14v44h40V361h-15l37-104 39 104h-15v125h62v-65h-13l42-80 40 80h-12v81h53V357h-16l39-117 38 117h-13v130h30v-50h-12l39-67 40 67h-13v115l60 41 29 48zM120 674l165-30-59 20 112 10-150 18zM638 714l232-27-36 14 110 14-205 17z","M229 515h11v31h-11zM337 498h11v34h-11zM412 383h13v35h-13zM413 441h13v35h-13zM526 447h12v35h-12zM641 377h11v36h-11zM641 435h11v36h-11zM712 455h10v28h-10zM590 552h12v22h-12zM569 552h12v22h-12zM547 552h12v22h-12zM526 552h12v22h-12zM772 224l9-24 8 24 24 9-24 9-8 24-9-24-24-9zM218 313l6-18 7 18 17 7-17 6-7 18-6-18-18-6zM803 374l5-15 5 15 15 5-15 5-5 15-5-15-15-5z"]},"mark":{"bg":"#29263b","ink":"#f6e2af","edge":"#c59a55","style":"serif"}},"hawley":{"palette":{"1":["#4b504c","#b8b6a2","#5d7943"],"3":["#514737","#a99475","#73834e"],"6":["#166334","#ffc928","#f9f2cb"],"8":["#a32420","#f39e31","#282924"],"9":["#c41f34","#f5f4ef","#005aa4"],"11":["#211f24","#b24a33","#f8d58c"],"13":["#29232b","#b68b5b","#efcf97"],"14":["#4b392b","#c58255","#8b9c71"],"16":["#264d78","#f4f4ea","#bf303c"],"18":["#554638","#bd9570","#eadbbd"],"19":["#674c35","#c2946b","#537c73"],"21":["#594332","#e5cd9c","#994f43"],"23":["#42352d","#f1dbbe","#897459"],"24":["#513224","#b78b62","#9b3535"],"26":["#5b483d","#c7a585","#eedec5"],"27":["#24282d","#f1bb2e","#f2e8d0"],"29":["#173a59","#e4dabf","#b28b52"],"31":["#2b5d55","#73a087","#c2ae72"],"32":["#265b6c","#72b1b7","#e3d2a1"],"34":["#36583d","#899955","#c2ac72"],"37":["#4a6440","#c0a575","#728b50"],"39":["#234837","#739554","#e2d8a0"]},"center":{"bg":"#e9d5a9","ink":"#414b32","highlight":"#a67a43","paths":["M0 705Q155 640 300 660Q435 665 540 630Q712 591 1000 683V1000H0Z M185 672V596H216V518H244V596H271V664Z M624 659V609H668V548H691V601H728V651Z M760 643V500Q760 474 800 474Q839 474 839 500V536H827V644H815V532H785V644H772V533H760Z","M0 750Q188 693 365 720Q489 731 562 702Q644 666 760 705Q896 748 1000 720V811Q840 854 700 805Q605 774 536 811Q447 862 292 830Q136 800 0 870Z M195 608H262V622H195Z M774 493Q795 480 826 493V507H774Z M649 609L678 592L711 611Z","M0 792Q132 731 273 767Q400 800 489 768Q606 718 717 772Q847 831 1000 786V817Q844 858 707 811Q610 775 507 817Q394 865 266 812Q140 765 0 826Z M355 670L393 636L431 671Z M568 656L590 627L617 657Z"]},"mark":{"bg":"#e8d7b0","ink":"#2c3b27","edge":"#836443","style":"serif"},"motifs":{"13":["M3 25V14H8V8H40V14H45V25Z","M10 10H38V18H10ZM4 21H44V23H4Z","M17 17Q14 15 15 12L16 10L18 11L20 13V9H22V13H23V8H25V13H26V9H28V14L27 17Z"],"21":["M3 22L35 9L40 12L39 18L9 28Z","M6 22L34 11Q40 10 40 14L9 26Q5 26 6 22Z","M10 21L31 13L33 14L12 23ZM31 16L43 11L45 13L33 18Z"],"23":["M7 12H35V16H39Q44 16 44 21Q42 27 35 26H31Q28 29 20 29Q10 29 8 23Z","M9 14H33V21Q33 26 22 27Q13 27 11 22ZM35 18H39Q42 18 41 21Q40 24 34 24Z","M17 10Q11 6 17 3Q15 6 20 9ZM24 9Q20 5 26 2Q24 5 27 8Z"],"24":["M2 26V20H6V17H9V20H16V17H19V20H28V17H31V20H39V17H42V20H46V27Z","M5 22H43V24H5ZM11 17L14 12L20 13L25 10L30 11L35 8L38 11L34 14L28 14L25 18H21L23 15L17 15L15 18Z","M18 11L21 5L25 5L27 7L24 8L23 11ZM25 4H29V6H25Z"],"27":["M3 27V12H13V8H19V5H29V8H35V12H45V27Z","M6 14H42V16H6ZM12 10H36V12H12ZM21 7H27V10H21Z","M20 16H23V20H26V16H29V24H26V22H23V24H20ZM9 19H14V23H9ZM35 19H40V23H35Z"],"34":["M2 26L5 19L3 19L9 9L12 15L17 5L22 14L24 12L29 18L35 7L42 18L39 18L46 26V28H2Z","M3 26Q14 19 24 23Q34 27 45 23V25Q35 30 24 26Q14 23 3 28Z","M8 22L15 19L19 20L15 22ZM31 22L35 19L38 21Z"],"39":["M2 27Q13 18 24 22Q36 16 46 25V28H2Z M27 22V4H29V22Z","M4 26Q12 21 23 24Q37 19 44 25Q35 23 23 27Q12 24 4 28Z","M29 5H41L35 10H29ZM10 24Q15 20 21 23L18 25Z"]}},"fm":{"palette":{"1":["#554d44","#bda98d","#71817d"],"3":["#4c4f4f","#c3b7a3","#7a4636"],"6":["#5a3b2d","#b66c4b","#f4e1b4"],"8":["#2e5342","#6c8b53","#c6a661"],"9":["#4b4748","#9d6060","#d9d0bc"],"11":["#2c2429","#c72032","#f4eae5"],"13":["#702333","#c09245","#f1e0b6"],"14":["#384030","#a76142","#f0d5a9"],"16":["#233d59","#b0bfc6","#e5b046"],"18":["#24473c","#70934f","#e0cc89"],"19":["#5e3f34","#cfac83","#496c69"],"21":["#4b352a","#b58a5f","#eee6cf"],"23":["#603d32","#a96a50","#dbc49f"],"24":["#005643","#ffc72a","#f4efde"],"26":["#333b48","#9bafbe","#e8d8b8"],"27":["#552d28","#dcc486","#e83240"],"29":["#5a382e","#ad6549","#e4ba76"],"31":["#34404a","#a7b1b1","#d2ae69"],"32":["#3c454d","#757a76","#c6a35d"],"34":["#303c49","#7c93a4","#b8cbd0"],"37":["#2c3c45","#718794","#c6d1cc"],"39":["#244837","#5c8864","#d1c797"]},"center":{"bg":"#d9ded0","ink":"#284242","highlight":"#b9804e","paths":["M0 744L65 739V681H137V637H157V587H182V638H213V691H241V673H288V695H331V630H362V594H406V630H437V707H474V653H504V624H543V658H579V699H641V440H690V418H749V459H779V718H812V707H871V665H942V724H1000V1000H0Z M30 728L121 668L223 728Z M812 712L882 625L948 712Z","M652 466H671V703H652Z M684 451H707V712H684Z M722 451H744V711H722Z M755 486H770V716H755Z M332 644H437V657H332Z M334 666H435V679H334Z M149 641H197V654H149Z M803 718L879 642L950 718H936L879 660L825 718Z","M157 598H176V669H157Z M144 665H189L198 674H135Z M0 825Q160 780 281 813Q388 852 495 814Q624 779 741 818Q859 858 1000 809V838Q877 886 740 843Q627 804 501 846Q400 882 276 842Q154 813 0 853Z"]},"mark":{"bg":"#dfe6d6","ink":"#203938","edge":"#7d905d","style":"sans"},"motifs":{"21":["M2 26L8 21L17 19L25 3L35 20L42 22L46 26Z","M9 24L16 21L25 6L34 22L40 24H35L25 12L19 23Z","M11 28L19 24L29 25L38 23L34 27L24 29Z"],"23":["M3 27V8H13V6H38V8H45V27Z","M5 10H43V12H5ZM5 17H43V18H5ZM5 23H43V24H5Z","M8 13H13V16H8ZM17 13H22V16H17ZM26 13H31V16H26ZM35 13H40V16H35ZM8 19H13V22H8ZM17 19H22V22H17ZM26 19H31V22H26ZM35 19H40V22H35Z"],"27":["M4 27V12H12V8H15V3H23V11H44V27Z","M5 16H42L44 19L40 22H6L3 20ZM25 12H42V14H25Z","M16 4H22V16H16ZM7 18H41V20H7ZM11 23H17V26H11ZM28 23H35V26H28Z"],"29":["M4 27V9L9 7H39L44 10V27H4Z","M6 11H41V13H6ZM6 20H41V22H6ZM9 7V5H38V7Z","M9 14H14V18H9ZM18 14H23V18H18ZM27 14H32V18H27ZM35 14H40V18H35ZM22 23H28V27H22Z"],"32":["M2 26L12 15H39L46 26V28H2Z M28 15V7H42V15Z","M8 25L16 18H36L42 25Z M30 9H40V13H30Z","M15 24Q18 19 25 19Q33 19 36 24L32 25Q30 21 25 21Q21 21 20 24Z"],"37":["M3 28V23H11V18H16V4H34V7H37V21H44V28Z","M17 7H19V22H17ZM23 5H25V22H23ZM29 5H31V22H29ZM35 9H36V22H35ZM7 24H42V26H7Z","M21 12H22V20H21ZM27 12H28V20H27ZM33 12H34V20H33ZM17 24H31V25H17Z"],"39":["M2 27Q12 20 20 22Q25 20 28 15H39L46 24V28H2Z M9 23V5H11V23Z","M4 25Q13 20 22 24Q32 20 45 23V26Q33 24 22 27Q12 24 4 27Z M29 16L35 11L42 17Z","M11 6H21L15 10H11ZM34 17H37V21H34Z"]}},"companies":{"palette":{"1":["#163328","#91c83f","#20352c"],"3":["#152f54","#0785bc","#ce243d"],"6":["#481c1a","#9b281e","#f5d9bc"],"8":["#13251b","#1ed760","#10271c"],"9":["#55272e","#ff5a5f","#fce7e8"],"11":["#111111","#505050","#ffffff"],"13":["#003629","#00754a","#ffffff"],"14":["#171717","#585858","#ffffff"],"16":["#1d2a57","#244caa","#ffffff"],"18":["#2f0b11","#e50914","#f7e5e8"],"19":["#163450","#005daa","#e31837"],"21":["#481017","#f40009","#ffffff"],"23":["#142f5e","#1a1f71","#ffc55a"],"24":["#12345c","#0071ce","#ffc220"],"26":["#3e1719","#cc0000","#ffffff"],"27":["#352a25","#d97757","#f0eee5"],"29":["#12375c","#0866ff","#b5dbff"],"31":["#202a33","#45505a","#ff9900"],"32":["#183a7b","#4285f4","#fbbc05"],"34":["#283a43","#00a4ef","#ffb900"],"37":["#263814","#76b900","#ffffff"],"39":["#25282c","#a7a9ac","#ffffff"]},"center":{"bg":"#dce7ee","ink":"#627f94","highlight":"#b78347","paths":["M65 780H935V895H65Z M165 780V458H324V780Z M350 780V280H515V780Z M545 780V406H700V780Z M727 780V540H850V780Z M106 790H890V815H106Z","M185 780V480H304V780Z M372 780V307H492V780Z M565 780V433H678V780Z M746 780V565H832V780Z M90 835H906V848H90Z","M120 408 265 343 418 225 600 239 788 117 760 112 839 77 838 163 814 139 605 268 422 252 276 368 127 429Z M382 332H409V352H382Z M430 332H457V352H430Z M382 372H409V392H382Z M430 372H457V392H430Z M576 454H602V474H576Z M625 454H651V474H625Z"],"colors":["#c7d8e2","#627f94","#b78347"]},"mark":{"bg":"#172d3c","ink":"#f5f2e9","edge":"#c29762","style":"sans"},"motifs":{"1":["","M6 18Q10 16 12 8Q18 3 24 10L29 14Q34 15 40 15Q47 16 44 22L40 25H13Q4 25 6 18Z","M15 13a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M21 16a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M28 18a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0"],"3":["","M9 15 25 1 38 13 22 28Z","M9 15 25 1 32 7 16 22Z M22 9a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0"],"8":["","M24 2a13 13 0 1 0 .01 0Z","M14 11q11-4 20 3l-1 2q-9-5-18-3Z M16 16q9-3 16 2l-1 2q-7-4-15-2Z M17 20q7-2 13 2l-1 1.5q-6-3-12-1.5Z"],"14":["M4 16Q4 28 17 22L45 9 18 16Q11 19 10 13L12 8Q7 11 4 16Z","",""],"18":["","M15 3H20V26H15Z M28 3H33V26H28Z M15 3H20L33 26H28Z",""],"24":["","","M23 1H26V9H23Z M23 21H26V29H23Z M9 7 11 4 18 9 16 12Z M31 17 33 14 40 19 38 22Z M9 22 7 19 15 15 17 18Z M32 12 30 9 38 4 40 7Z"],"34":["M11 3H22V14H11Z","M24 3H35V14H24Z M11 16H22V27H11Z","M24 16H35V27H24Z"],"37":["","M11 23V11Q26 4 38 18Q29 26 19 21Q14 17 19 13Q26 9 32 17Q28 20 23 18L22 15Q25 14 27 17L30 17Q24 11 19 17Q23 23 34 18Q24 8 14 14V22Z",""],"39":["M23 8Q23 3 30 1Q31 7 24 9Z M23 11Q13 6 10 15Q8 23 16 28Q19 29 24 26Q30 29 33 25L36 21Q30 18 35 13Q31 8 23 11Z","",""]},"sources":{"37":"https://www.nvidia.com/en-au/about-nvidia/legal-info/logo-brand-usage/"}},"golf":{"palette":{"1":["#193e46","#88aa9d","#e8d7ac"],"3":["#30402b","#7c8a53","#c5ad6b"],"6":["#2a3e4b","#b74438","#f7e4ca"],"8":["#1e3e3d","#68a3a2","#e4c487"],"9":["#143a46","#7fa2a6","#e9c8a0"],"11":["#274a41","#779772","#efd39e"],"13":["#242321","#73766d","#bfa86d"],"14":["#2d3e45","#84958e","#dac4a2"],"16":["#2e4d37","#67945e","#e0c475"],"18":["#234c38","#69906d","#e4c395"],"19":["#435632","#869860","#d0aa7a"],"21":["#14394d","#427d79","#e9c881"],"23":["#2e4634","#769263","#c5a46a"],"24":["#244635","#7e9b67","#b63f3e"],"26":["#214735","#619370","#f3daa3"],"27":["#514429","#9e8c57","#d7c496"],"29":["#1d3b47","#608792","#d5a658"],"31":["#29452d","#56885d","#e9cb6a"],"32":["#234845","#62938b","#d8bd8e"],"34":["#244657","#678e9d","#d3aa69"],"37":["#204840","#6ba59d","#ebce9a"],"39":["#114739","#2a7e4d","#f4ca4f"]},"center":{"bg":"#c9debc","ink":"#628f66","highlight":"#efe3ad","paths":["M68 767Q202 747 318 674Q433 601 456 490Q490 326 613 248Q720 181 931 204L922 356Q778 305 691 368Q632 409 608 511Q552 760 355 822Q224 860 74 886Z M640 631Q750 565 928 585L948 881Q797 862 702 773Q651 725 640 631Z","M117 790Q244 756 354 680Q446 615 481 492Q524 332 640 277Q752 223 885 249L870 320Q744 296 661 364Q606 407 577 515Q527 701 385 764Q282 818 120 842Z M681 647Q797 595 925 623L927 858Q784 827 723 755Q683 706 681 647Z","M597 271Q614 212 699 200Q730 214 709 238Q664 267 618 282Z M726 385Q791 360 836 377Q851 408 797 422Q756 432 720 411Z M408 733Q450 707 492 707Q529 728 498 747Q458 773 410 756Z M750 278V145H763L828 178 763 203V278Z"],"colors":["#97b987","#628f66","#efe3ad"]},"mark":{"bg":"#1d4435","ink":"#fff4ce","edge":"#d3ae60","style":"serif"},"motifs":{"6":["M9 25H40V27H9Z M19 5H28V9H19Z","M19 9H28L29 12H18Z M18 15H29L30 18H17Z M17 21H30L31 24H16Z","M19 12H28V15H19Z M18 18H29V21H18Z M17 24H30V25H17Z"],"11":["M23 14H26V27H21Z","M10 14Q11 8 19 8Q18 3 25 4Q31 5 31 9Q38 8 42 14Q36 18 29 15Q24 19 17 15Z",""],"21":["M5 20Q13 10 27 12Q42 12 46 20Q40 29 24 27Q10 28 5 20Z","M15 20Q21 15 32 16Q40 17 37 21Q30 25 20 23Z","M27 18V4L36 8 28 12V18Z"],"31":["M10 25H39V27H10Z M23 10Q20 14 22 20L17 25H21L26 21L28 25H32L29 18L28 13L34 19 35 18 29 10Z M24 4Q20 5 21 8Q25 11 29 8Q31 5 27 4Z","","M35 18L39 24H44V26H38L33 19Z"],"34":["M8 22Q10 14 18 14Q26 14 30 21H42V25H8Z","M11 20Q20 10 28 20L25 22H22Q20 17 17 22H11Z",""],"37":["M23 15L22 24L10 28H37L27 24L26 15Z","M8 14Q10 9 18 10Q17 5 27 5Q32 5 34 9Q41 8 44 13Q43 17 32 16Q27 19 20 15Q11 19 8 14Z",""],"39":["","M4 5 11 6 15 8 22 7 26 8 31 7 33 9 39 7 43 5 45 7 41 10 40 14 36 15 34 20 35 24 32 25 29 20 26 20 24 23 19 22 17 25 13 22 10 19 6 19 5 15 2 10Z","M33 16V2L42 5 34 8V16Z"]},"sources":{"6":"https://www.seapines.com/golf/harbour-town-golf-links","21":"https://tpc.com/sawgrass/","31":"https://www.pinehurst.com/shop/?ID=47","34":"https://standrews.com/golf/courses/old-course","37":"https://www.pebblebeach.com/about-us/our-brands/","39":"https://www.masters.com/pdf/ANGC_CourseMap2025.pdf#page=1"}}}; /* SUBJECT_DESIGNS_V8 */
  // Keep the established scene and ink palette with each North Pole property
  // after moving it to a new rent group. These are art keys, not game indices.
  const northPoleArtKeys = { 1:8, 3:34, 6:3, 8:1, 9:21, 21:9, 24:6, 34:24 };
  function propertyArtKey(id, index) {
    return id === 'northpole' ? (northPoleArtKeys[index] ?? index) : index;
  }
  function subjectColors(id,sp){
    return subjectDesigns[id]?.palette?.[propertyArtKey(id,sp.i)];
  }
  // Original, flat spot-ink illustrations; the standard diagonal plaque and
  // deck positions are drawn by the unchanged shared board renderer.
  function vintageTrailPrint(ctx,id){
    if(id!=='parks'&&id!=='northpole') return false;
    const path=(fill,d)=>{ctx.fillStyle=fill;ctx.fill(new Path2D(d));};
    const disk=(fill,x,y,r)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();};
    const box=(fill,x,y,w,h)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);};
    const pine=(x,y,h,ink)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(h/100,h/100);
      path(ink,'M-4 0V-15H-22L-12-36H-17L-7-55H-12L0-98 12-55H7L17-36H12L22-15H4V0Z');
      ctx.restore();
    };
    if(id==='parks'){
      box('#e6c894',0,0,1000,1000);
      disk('#c78050',777,104,61);
      path('#72918b','M0 422L96 382 168 393 259 304 303 335 393 211 440 237 516 108 601 219 630 201 704 324 752 295 836 367 1000 395V589H0Z');
      path('#47686a','M0 456L116 414 224 429 307 348 378 362 433 275 479 292 516 108 552 227 590 221 665 368 721 347 815 416 900 394 1000 441V604H0Z');
      path('#f3dfb1','M356 263L393 211 440 237 516 108 601 219 629 201 668 267 621 242 597 263 550 212 538 225 516 169 486 221 477 214 445 269 414 246 396 239Z');
      path('#6d9283','M0 515Q174 467 326 528T637 531Q829 479 1000 558V1000H0Z');
      path('#567b6d','M0 660Q126 587 315 636T620 641Q846 551 1000 629V1000H0Z');
      path('#a5b7a0','M1000 638Q772 648 677 710T465 776Q342 790 356 836T546 900Q616 930 488 1000H140Q275 943 261 907T213 835Q189 775 354 746T620 675Q796 617 1000 609Z');
      path('#ead5a2','M975 630Q783 645 693 698L701 684Q795 631 1000 618ZM234 832Q235 809 290 788L309 789Q252 810 254 833ZM368 916Q476 946 479 974L453 988Q475 950 368 927Z');
      path('#324f49','M0 830L75 763 125 791 181 745 222 795 271 812 313 872 361 893 397 951 451 1000H0Z M1000 741L953 767 904 731 854 786 814 800 788 865 737 883 707 944 662 1000H1000Z');
      [[49,934,209],[111,919,142],[154,942,186],[206,948,109],[51,768,87],[144,734,62],[966,911,190],[910,929,149],[848,968,114],[722,974,81],[935,791,79]].forEach(([x,y,h])=>pine(x,y,h,'#294941'));
      path('#b08459','M4 947L48 938 61 952 111 951 144 970 173 961 215 985 260 1000H0Z M925 939L949 924 970 934 1000 918V946L961 948 923 961 903 953Z');
    }else{
      box('#c6d8d2',0,0,1000,1000);
      disk('#fae6ae',547,175,81);
      path('#dbe8de','M0 362Q157 286 353 345T663 351Q821 298 1000 364V1000H0Z');
      path('#ecedda','M0 505Q163 443 330 514T655 490Q829 421 1000 511V1000H0Z');
      path('#9dbbb7','M0 686Q251 590 445 666T779 644Q874 594 1000 647V1000H0Z');
      path('#dfe9dd','M0 805Q157 735 310 779T576 793Q706 756 1000 826V1000H0Z');
      path('#f5ead1','M0 910Q167 829 348 913T677 894Q819 858 1000 906V1000H0Z');
      const sleigh='#874747';
      path(sleigh,'M414 222Q443 233 474 221L493 200 503 208 493 221Q464 251 409 239L397 225Z M411 237L406 248H493Q510 246 508 233L515 233Q520 253 493 256H401L391 247 397 243 402 249Z M460 219L448 197 458 188 480 211Z M451 181L447 165 462 173 463 187Z M508 214L541 199 560 193 570 196 564 204 549 202 513 219Z');
      path('#4c6869','M563 192L581 175 601 180 615 161 621 158 626 166 614 174 604 196 590 192 579 197Z M597 186L604 211 600 212 591 195 M577 185L570 204 565 205 569 191 M616 159L612 147 616 142 617 150 623 153 626 146 630 147 626 159');
      const house=(x,y,k,wall)=>{
        ctx.save();ctx.translate(x,y);ctx.scale(k,k);
        path('#85887c','M-18 137Q65 113 117 123L165 146H-26Z');
        box(wall,0,49,126,84);box('#8b594a',98,9,15,42);
        path('#634b47','M-11 54L62-1 137 53 127 63 62 18-2 62Z');
        path('#f7e9cc','M-12 51L62-5 140 51 132 56 63 6-4 56Z');
        box('#edc779',53,84,20,49);disk('#edd79b',62,40,9);
        for(let i=0;i<4;i++){const wx=10+i*29;box('#664b42',wx,61,18,19);box('#edc883',wx+2,63,14,15);box('#9a6a54',wx+8,62,2,16);}
        path('#dabfb1','M0 106Q34 94 52 106T103 106L126 102V109Q112 116 91 110T52 111Q26 102 0 112Z');
        path('#f8ead2','M-4 125L22 127 40 121 58 129 87 124 117 128 133 122 140 139H-9Z');
        ctx.restore();
      };
      [[34,570,138],[117,590,84],[221,542,117],[940,707,131],[871,640,94],[683,910,150],[585,953,107],[450,972,92],[45,909,125],[130,966,81]].forEach(([x,y,h])=>pine(x,y,h,'#547570'));
      // Place the workshop below the east end of the wordmark and above Chance.
      house(703,470,1.52,'#a05a54');house(865,575,.62,'#8f7d65');house(350,898,.65,'#8f7d65');
      for(const [x,y,r] of [[144,74,3],[222,124,3],[314,153,5],[680,103,5],[741,159,3],[875,136,4],[940,271,5],[42,394,3],[208,398,4],[278,421,3],[680,418,4],[942,430,5],[625,767,4],[544,857,5]]) disk('#f9efd6',x,y,r);
    }
    ctx.save();ctx.strokeStyle=id==='parks'?'#af8658':'#839e95';ctx.globalAlpha=.54;ctx.lineWidth=2;
    ctx.strokeRect(24,24,952,952);ctx.restore();
    return true;
  }

  // Hand-drawn spot-ink illustrations, laid out in editionPrint's 1000-unit
  // inner square. Leave the diagonal banner and northwest/southeast deck
  // footprints clear; the same art is used by the 2D flat print.
  function illustratedEdition(ctx, id) {
    if (id !== 'golf' && id !== 'potter') return false;
    const fill = (paint, d) => {
      ctx.fillStyle = paint;
      ctx.fill(new Path2D(d));
    };
    const line = (paint, width, d) => {
      ctx.strokeStyle = paint;
      ctx.lineWidth = width;
      ctx.stroke(new Path2D(d));
    };
    const disk = (paint, x, y, r) => {
      ctx.fillStyle = paint;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
    };
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    if (id === 'golf') {
      ctx.fillStyle = '#bbcb8c'; ctx.fillRect(0, 0, 1000, 1000);
      // Contour bands, lake and the islands of playable turf; the clubhouse
      // and mulligan stacks occupy two clearings linked by the same cart trail.
      fill('#a4bb7c', 'M0 387C102 367 168 393 212 500S141 713 235 802 426 873 519 1000H0Z M1000 0V482C922 481 819 439 820 357S916 232 858 160 751 94 735 0Z');
      fill('#d8d49b', 'M0 263C111 246 194 294 247 360S430 400 515 363 659 282 685 289C567 401 391 465 268 422S130 326 0 352Z M1000 682C877 670 806 648 699 695S559 823 423 782C546 768 590 679 706 638S885 634 1000 622Z');
      const trail = 'M0 214C118 271 206 230 284 157S468 72 582 58 803 83 926 24 M37 971C146 850 186 866 281 900S502 936 638 854 766 734 884 773L1000 822';
      line('#758454', 18, trail); line('#e0d1a2', 12, trail);
      line('#829464', 2.2, 'M1 390C95 405 136 427 158 504S122 636 161 740 M2 412C69 428 111 454 128 513S100 631 126 702 M998 377C907 370 861 320 908 262S956 119 923 67 M997 406C890 392 842 337 884 258S933 122 900 73 M522 997C497 943 548 910 616 891 M550 997C525 963 568 925 640 906');
      fill('#4d786f', 'M847 0C814 60 887 105 863 159S804 218 827 258 933 278 1000 321V0Z');
      fill('#6f9b86', 'M869 0C845 64 916 99 887 166S831 219 850 245 936 251 1000 294V0Z');
      line('#b8c9a0', 3.4, 'M912 67q29-11 65-5 M916 91q31-9 53-4 M875 221q30-8 76 6');
      // Hole 7 doglegs above the wordmark; hole 14 sweeps below it.
      fill('#5b854e', 'M105 496C113 408 200 380 291 393S428 400 471 327 576 235 659 219 726 155 689 119 598 102 555 135 499 213 441 226 361 244 327 293 229 324 184 341 83 391 76 463Q78 486 105 496Z M353 924C430 922 486 864 466 806S460 726 525 728 637 757 700 713 749 635 768 596 821 530 883 552 930 483 895 451 787 470 754 529 713 623 659 639 528 604 462 640 393 726 395 789 390 844 348 870Q316 902 353 924Z');
      fill('#82a85c', 'M104 466C110 416 189 387 274 408S433 413 482 335 579 247 655 232 742 159 678 130 599 127 563 155 503 220 444 241 377 264 337 310 225 343 184 360 102 416 104 466Z M349 899C394 899 445 853 446 808S430 721 508 712 628 744 692 703 733 634 754 590 810 522 869 537 917 489 885 466 800 480 769 539 722 632 665 651 539 624 469 656 407 741 413 790 401 855 349 881Z');
      fill('#b7ca77', 'M593 128C619 110 668 111 688 131S682 177 650 187 584 175 578 156Q577 139 593 128Z M838 467C860 456 898 464 912 486S904 526 879 532 825 509 824 488Q826 474 838 467Z');
      line('#62844e', 3.7, 'M145 430q121-7 201-33 M471 304q72-34 129-46 M462 747q44-43 93-27 M699 664q31-30 42-62');
      // Scalloped sand traps with a single darker print shadow.
      for (const d of [
        'M663 209c16-25 54-20 61-43 9-29 37-14 27 10-6 25-38 33-67 43-18 9-32 4-21-10Z',
        'M557 126c9 4 7 18-4 28s-25 18-33 7 16-32 25-36Z',
        'M909 449c24-17 43 5 34 18s-18 19-30 10c-10-6-15-20-4-28Z',
        'M805 548c12-13 35-10 42 3 10 20-5 25-21 21s-30-13-21-24Z',
        'M431 853c33-4 58-28 72-14s-7 26-19 30-40 17-54 10c-10-4-8-20 1-26Z',
        'M219 382c-5-13 22-23 46-17 16 4 27 17 12 22s-53 8-58-5Z'
      ]) { line('#9d935f', 7, d); fill('#ead6a1', d); }
      const tee = (x, y, angle) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
        fill('#657f46','M-40-20H40Q48-20 48-11V11Q48 20 40 20H-40Q-48 20-48 11V-11Q-48-20-40-20Z');
        fill('#bae091','M-39-13H39V13H-39Z'); disk('#f5e8c9', -24, 0, 4); disk('#f5e8c9', 24, 0, 4);
        ctx.restore();
      };
      tee(101, 461, -.67); tee(359, 886, -.37);
      const flag = (x, y, n) => {
        disk('#305b43', x, y+3, 8);
        line('#fbefca', 5, 'M'+x+' '+y+'v-55');
        fill('#a74634', 'M'+(x+3)+' '+(y-54)+'l35 11-35 13Z');
        ctx.font='bold 20px Georgia,serif';ctx.textAlign='right';ctx.textBaseline='middle';
        ctx.fillStyle='#2b533d';ctx.fillText(n,x-12,y-8);
      };
      flag(640, 158, '7'); flag(875, 499, '14');
      // Trees are clustered around the margins, not on the short grass.
      for (const [x,y,r] of [[32,334,15],[62,338,11],[23,378,13],[115,568,16],[137,589,11],[104,612,13],[45,729,18],[81,732,22],[61,756,13],[220,811,17],[241,817,13],[263,836,15],[527,926,16],[555,935,20],[577,914,13],[626,981,15],[659,975,19],[701,957,14],[968,655,21],[932,664,15],[964,694,13],[963,366,17],[936,353,13],[965,397,11],[398,125,13],[422,114,18],[445,127,14]]) {
        disk('#547043', x+5, y+7, r); disk('#3d6542', x, y, r); disk('#70904e', x-r*.22, y-r*.23, r*.52);
      }
      line('#718756', 3, 'M22 22H978V978H22Z');
    } else {
      // Original illustrated interpretation of Hogwarts across the Great Lake.
      ctx.fillStyle = '#263751'; ctx.fillRect(0, 0, 1000, 1000);
      fill('#3e5066', 'M0 388L81 330 186 355 257 255 368 285 455 180 560 265 618 216 723 297 815 226 903 289 1000 214V531H0Z');
      fill('#576776', 'M0 446L137 395 225 418 329 363 445 400 566 338 622 379 732 312 836 356 1000 315V531H0Z');
      fill('#354c59', 'M0 546C166 468 216 515 307 474S391 442 459 462 704 441 785 389 924 365 1000 399V1000H0Z');
      disk('#e5c586', 615, 115, 76); disk('#f3d9a3', 610, 111, 67);
      fill('#c7a974', 'M573 78q40-14 63 9-30-7-63-1z M583 143q27-13 58-7-31 4-50 16z');
      for (const [x,y,r] of [[35,51,4],[61,325,3],[217,81,3],[258,122,4],[310,72,3],[559,38,3],[701,61,4],[746,133,3],[801,69,5],[890,102,3],[958,68,4],[908,188,3],[955,228,4],[719,251,3],[59,516,4],[120,482,3],[942,486,4],[773,535,3],[680,403,3]]) disk('#f0d5a3',x,y,r);
      fill('#f2d393', 'M751 79l5 16 16 5-16 5-5 16-5-16-16-5 16-5Z M262 290l4 12 12 4-12 4-4 12-4-12-12-4 12-4Z');
      // Asymmetric roofs, Great Hall windows, bridge toward the smaller towers.
      fill('#a18b72','M287 302L346 273 412 282 469 258 550 273 596 261 659 290 677 327 639 358 555 391 446 409 357 431 250 432 279 388Z');
      fill('#6c685f','M286 329L342 316 367 337 423 302 452 339 499 297 532 322 601 300 660 313 633 355 563 381 464 394 404 420 245 444 271 391Z');
      fill('#414b58','M273 354L338 337 365 354 419 331 451 355 492 331 542 346 599 321 649 313 631 357 570 385 461 401 381 428 245 444Z');
      fill('#d5ac72','M285 325H315V284H343V261H425V306H500V269H529V239H565V279H609V302H634V325H563L519 339 461 329 410 344H285Z');
      fill('#c08163','M352 315V233H445V314Z M493 315V209H535V315Z M567 299V246H619V305Z M309 325V274H343V325Z');
      fill('#614b58','M309 274l17-33 17 33Z M342 234l55-49 57 49Z M488 212l26-84 26 84Z M561 249l33-51 33 51Z M403 226v-33h14v33Z M490 255h53v10h-53Z');
      fill('#2a354a','M308 274l18-33-12 33Z M343 234l55-48-20 48Z M488 212l26-84-9 84Z M561 249l33-51-15 51Z M378 311h17v-62h-17z M411 311h17v-62h-17z M509 256h13v-31h-13z M579 285h11v-24h-11z M602 285h10v-24h-10z');
      fill('#f8dd94','M381 309v-46q6-13 11 0v46z M414 309v-46q6-13 11 0v46z M512 251v-21q4-6 7 0v21z M581 282v-15q4-5 7 0v15z M604 282v-15q3-5 6 0v15z M321 305v-14q5-8 10 0v14z');
      line('#784f4e', 3, 'M385 263v46 M418 263v46 M379 285h16 M413 285h14 M516 232v16 M301 322h36 M465 319h25 M593 247v-42');
      fill('#2d3748','M439 330v-17q12-26 24 0v17h12v-16q11-23 20 0v10Z');
      // Great Lake and lantern-lit boats occupy the open lower-right field.
      fill('#496877','M0 571Q161 547 273 599T521 652Q658 621 764 547T1000 468V1000H0Z');
      fill('#5d8086','M0 621Q161 587 271 634T519 684Q666 656 777 583T1000 519V1000H0Z');
      fill('#445e66','M0 742Q149 680 241 760T400 875Q464 883 497 944L590 1000H0Z M1000 688Q951 682 927 738T852 853Q928 891 912 950L1000 1000Z');
      fill('#334655','M0 855Q131 806 244 858L290 920 371 1000H0Z M1000 778Q954 803 934 843T946 975L1000 1000Z');
      line('#aac1a2', 3, 'M496 755q50-15 109-14 M514 775q43-9 104-9 M561 806q41-12 102-10 M680 638q43-13 88-17 M716 663q50-17 90-20 M723 682q55-16 113-22 M424 866q31 4 59 12 M408 888q36 5 58 16');
      const boat = (x,y,s) => {
        ctx.save();ctx.translate(x,y);ctx.scale(s,s);
        fill('#2b3c4e','M-47 8Q-20 3 1 4L48-1 33 17Q-5 27-34 20Z');
        fill('#9c705d','M-37 8Q-5 6 38 3L29 11H-25Z');
        line('#d8a76a',3,'M-13 13L-30 29 M30 10l13 14 M8 5v-22');
        disk('#e1be79',8,-17,7);disk('#f7d593',8,-17,4);
        line('#a1b396',2.4,'M-40 32q35-3 65 0 M-25 40q41-4 62-1');
        ctx.restore();
      };
      boat(698,700,1.14);boat(535,826,.88);boat(824,589,.72);
      for (const [x,y,h] of [[26,879,126],[63,888,87],[106,905,143],[161,942,103],[204,956,66],[967,628,103],[946,682,84],[973,738,121],[23,537,73],[71,521,55]]) {
        ctx.save();ctx.translate(x,y);ctx.scale(h/100,h/100);
        fill('#2f4454','M-3 8v-15h-29l19-23h-13l19-25h-11L0-100l18 45H8l18 25H14L34-7H3V8Z');
        fill('#536965','M0-100l18 45H8l18 25H14L34-7H0Z');ctx.restore();
      }
      line('#b39a75', 2.4, 'M24 24H976V976H24Z');
    }
    ctx.restore();
    return true;
  }

  function subjectCenter(ctx,id){
    if(illustratedEdition(ctx,id)) return true;
    if(vintageTrailPrint(ctx,id)) return true;
    const c=subjectDesigns[id]?.center;
    if(!c?.paths?.length)return false;
    const grad=ctx.createLinearGradient(0,0,1000,1000);
    grad.addColorStop(0,c.bg); grad.addColorStop(1,shade(c.bg,-.12));
    ctx.fillStyle=grad;ctx.fillRect(0,0,1000,1000);
    let rand=81724;
    const rnd=()=>((rand=(Math.imul(rand,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<1300;i++){
      ctx.fillStyle=i%2?'rgba(255,245,220,.08)':'rgba(18,24,28,.07)';
      ctx.fillRect(rnd()*1000,rnd()*1000,.8+rnd()*1.7,.8+rnd()*1.7);
    }
    const colors=c.colors || [c.ink,c.highlight,c.accent||shade(c.ink,.15)];
    for(let i=0;i<c.paths.length;i++){
      if(!c.paths[i]) continue;
      ctx.fillStyle=colors[i%colors.length];ctx.fill(new Path2D(c.paths[i]));
    }
    ctx.save();ctx.strokeStyle=c.accent||c.highlight;ctx.lineWidth=2.8;ctx.globalAlpha=.49;
    ctx.strokeRect(24,24,952,952);ctx.restore();
    return true;
  }
  function subjectWordmark(ctx,u,P,id){
    const m=subjectDesigns[id]?.mark;
    if(!m?.bg)return false;
    const w=7.55*u,h=1.57*u,l=-w/2,t=-h/2;
    ctx.save();ctx.translate(P(0),P(0));ctx.rotate(-Math.PI/4);
    ctx.fillStyle='rgba(16,18,21,.21)';roundRect(ctx,l+.035*u,t+.055*u,w,h,.12*u);ctx.fill();
    const g=ctx.createLinearGradient(0,t,0,-t);
    g.addColorStop(0,shade(m.bg,.17));g.addColorStop(.52,m.bg);g.addColorStop(1,shade(m.bg,-.19));
    ctx.fillStyle=g;roundRect(ctx,l,t,w,h,.12*u);ctx.fill();
    ctx.strokeStyle=m.edge;ctx.lineWidth=.044*u;
    roundRect(ctx,l+.09*u,t+.09*u,w-.18*u,h-.18*u,.085*u);ctx.stroke();
    if(m.style==='serif'){
      ctx.lineWidth=.015*u;ctx.globalAlpha=.68;
      roundRect(ctx,l+.165*u,t+.165*u,w-.33*u,h-.33*u,.055*u);ctx.stroke();ctx.globalAlpha=1;
    }
    const sz=(m.style==='serif'?1.08:1.12)*u, word='MONOPOLY';
    ctx.font=(m.style==='serif'?'bold '+sz+'px Georgia,serif':'800 '+sz+'px Arial,sans-serif');
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    const mt=ctx.measureText(word), y=((mt.actualBoundingBoxAscent||sz*.72)-(mt.actualBoundingBoxDescent||0))/2;
    const squeeze=Math.min(1,(w-1.1*u)/mt.width);
    ctx.save();ctx.scale(squeeze,1);ctx.fillStyle='rgba(24,28,30,.37)';ctx.fillText(word,.02*u,y+.032*u);ctx.fillStyle=m.ink;ctx.fillText(word,0,y);ctx.restore();
    const ed=fitText(ctx,String(TH?.sub||'').toUpperCase(),w*.92,1,.41*u,.24*u,800);
    const bit=m.subtitle || (/^#(?:0[0-9a-f]|1[0-9a-f]|2[0-9a-f])/i.test(subjectDesigns[id]?.center?.bg||'')?'#e8ebdd':'#242a2a');
    ctx.globalAlpha=.90;
    const labelW=Math.min(w*.92,ed.lines[0]?.length*.235*u+.44*u || w*.5);
    ctx.fillStyle=bit==='#e8ebdd'?'#242b31':'#eee9db';roundRect(ctx,-labelW/2,h/2+.13*u,labelW,.53*u,.11*u);ctx.fill();ctx.globalAlpha=1;
    drawLines(ctx,ed,0,h/2+.39*u,800,bit);
    ctx.restore();return true;
  }
  function editionPrint(ctx, u, P) {
    const id = TH?.id;
    if (!['starwars','northpole','parks'].includes(id) && !sharedMaps[id] && !subjectDesigns[id]?.center) return;
    ctx.save();
    ctx.translate(P(-CORE), P(-CORE));
    ctx.scale(2 * CORE * u / 1000, 2 * CORE * u / 1000);
    ctx.beginPath(); ctx.rect(0,0,1000,1000); ctx.clip();
    if(subjectCenter(ctx,id)){ctx.restore();return;}
    if(!['starwars','northpole','parks'].includes(id)){printMap(ctx,id);ctx.restore();return;}
    const shape = (d, fill, stroke, w=3) => { const p=new Path2D(d); if(fill){ctx.fillStyle=fill;ctx.fill(p)} if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke(p)} };
    const rect = (x,y,w,h,c) => {ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
    const disk = (x,y,r,c) => {ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()};
    let rand=49853;
    const r=()=>((rand=(Math.imul(rand,1664525)+1013904223)>>>0)/4294967296);
    if(id==='starwars'){
      rect(0,0,1000,1000,'#101a2e');
      for(let i=0;i<196;i++) disk(18+r()*964,18+r()*964,.75+r()*2.5,i%7?'#526f9a':'#aac5e0');
      const planet=ctx.createRadialGradient(720,165,40,781,227,152);
      planet.addColorStop(0,'#4b658e');planet.addColorStop(.68,'#273b60');planet.addColorStop(1,'#152139');
      disk(781,227,152,planet);
      ctx.save(); ctx.translate(781,227);ctx.rotate(-.38);
      [0,1,2].forEach(i=>{ctx.strokeStyle=['#7488a6','#556d98','#324971'][i];ctx.lineWidth=i?2:4;ctx.beginPath();ctx.ellipse(0,0,236+i*12,51+i*6,0,0,Math.PI*2);ctx.stroke();});ctx.restore();
      shape('M78 793 248 711l78 25-74 29-44 30-70 14z','#354969','#8197b3',4);
      shape('M139 783l75-27 52-9m-119 44 69 0 37-24',null,'#a2bad5',4);
      shape('M80 857h173m-173 17h124m528-779h179m-179 16h132',null,'#526b91',2);
      // Small flat star-chart vignettes sit outside the banner and deck zones.
      ctx.save();ctx.translate(493,178);
      disk(0,0,105,'#324264');disk(-14,-11,91,'#4e6383');
      shape('M-98 7Q0 31 104-6L100 13Q0 53-97 24Z','#253550');
      shape('M-91 6Q0 29 96-5 M-78 56Q0 72 73 41 M-65-59Q0-74 72-48',null,'#7087a4',3);
      disk(27,-38,37,'#293c5f');disk(27,-38,27,'#647b98');disk(27,-38,17,'#405775');
      shape('M6-49q18-12 38 3',null,'#8a9db2',3.5);
      ctx.restore();
      ctx.save();ctx.translate(518,771);ctx.rotate(-.57);
      // The two pairs of s-foils and four engine pods make the silhouette
      // readable even through the oblique TV camera.
      shape('M-14-8L-98-46-105-34-37 18-35 37-17 32-10 17H10L17 32 35 37 37 18 105-34 98-46 14-8 9-55 0-72-9-55Z','#8094ae');
      shape('M-12 13L-105 40-105 54-30 32-15 37H15L30 32 105 54 105 40 12 13Z','#566e92');
      shape('M-13-30H13L17 45 0 51-17 45Z','#adbed0');
      shape('M-7-25 0-41 7-25 8-4-8-4Z','#384d72');
      shape('M-96-62h5v32h-5zM91-62h5v32h-5zM-104 36h6v28h-6zM98 36h6v28h-6z','#c1ccd5');
      shape('M-29 11h12v21h-12zM17 11h12v21H17zM-29 35h12v20h-12zM17 35h12v20H17z','#354b73');
      shape('M-76-37l29 15-2 8-29-17zM76-37L47-22l2 8 29-17z','#a96b68');
      shape('M-24 53v23m48-23v23',null,'#90a8c0',3);
      ctx.restore();
      ctx.save();ctx.setLineDash([8,12]);
      shape('M130 468Q218 340 284 345T360 221 M315 900Q402 927 475 864',null,'#557393',3);
      ctx.restore();
    } else if(id==='northpole'){
      rect(0,0,1000,1000,'#dcebe2');
      shape('M0 680q125-134 285-49t319-21q201-101 396 19v371H0z','#c2d9d2');
      shape('M0 796q99-102 284-71t376 13q141-32 340 0v262H0z','#f0f3e8');
      for(let i=0;i<160;i++)disk(r()*1000,r()*1000,1+r()*3,'#f4f8ed');
      const tree=(x,y,s)=>{ctx.save();ctx.translate(x,y);ctx.scale(s,s);rect(-7,-7,14,34,'#745c49');shape('M0-130 34-66H22L53-25H35L64 9H-64l29-34h-18l31-41h-12z','#4a7567');shape('M0-130 34-66l-23-6-14-17-12 17-19 6z','#f1f4ea');ctx.restore()};
      tree(115,754,.65);tree(167,780,.84);tree(814,739,.97);tree(885,810,1.15);tree(937,760,.73);
      rect(235,791,234,105,'#964d53');rect(418,717,22,70,'#735950');
      shape('M218 800l133-111 136 111h-26l-110-87-110 87z','#f8f4e5','#bdccc0');
      shape('M241 799l110-86 111 86z','#724249');
      [263,395].forEach(x=>{rect(x,821,43,36,'#f8d890');shape('M'+(x+21)+' 821v36m-21-18h43',null,'#a97f5c',3)});
      rect(326,824,49,72,'#593a3f');rect(366,859,5,5,'#f8d890');
      shape('M429 718q-17-24-1-39t-13-43',null,'#f0f3eb',11);
    } else {
      rect(0,0,1000,1000,'#d5dfc4');
      shape('M0 605l164-99 91 56 165-239 168 183 89-90 323 189v395H0z','#b4c9ae');
      shape('M0 788l179-86 91 56 175-181 90 119 181-85 284 70v319H0z','#9fba9e');
      shape('M344 431l76-108 83 92-69-39-27 18-10-11z','#e6ebd7');
      for(let i=0;i<9;i++) {ctx.save();ctx.translate(-8*i,14*i);shape('M590 113q300 28 231 172t-191 125q-87 0-59 94t412 15',null,'#779b80',1.7);ctx.restore()}
      shape('M0 899q142 38 238-81t267-103q139 16 217-167t278-136',null,'#527a62',13);
      shape('M0 899q142 38 238-81t267-103q139 16 217-167t278-136',null,'#b4cab0',6);
      ctx.setLineDash([10,8]);shape('M58 707q95-25 179-10t139-82q27-37 94-31',null,'#476c57',4);ctx.setLineDash([]);
      for(const [x,y] of [[88,828],[127,805],[152,857],[804,822],[852,789],[887,844],[930,792]]){
        shape('M'+x+' '+(y-47)+'l21 35h-13l15 19h-46l15-19h-13z','#54785e');
      }
    }
    shape('M27 27H973V973H27z',null,id==='starwars'?'#435781':'#9caf9e',4);
    ctx.restore();
  }


  const v4Emblems = {"northpole":{"5":[["#64343a","M2 18h35v5H2z"],["#ad3d47","M4 9h16v10H4zM19 4h12v16H19zM4 5h4v5H4z"],["#efd083","M20 7h7v7h-7zM5 17h28v2H5zM9 4h8v3H9z"],["#31574e","M7 22a4 4 0 1 0 8 0M23 22a4 4 0 1 0 8 0"],["#d7e3d9","M4 3q-3-2 2-3l4 3z"]],"12":[["#32594f","M17 2h5v25h-5z"],["#ede1a9","M19 0l2 5 6 1-5 4 1 5-4-3-5 3 1-5-4-4 6-1z"],["#5c8c6c","M19 9l9 10h-5l7 7H8l7-7h-5z"],["#b54448","M17 17h4v4h-4zm7 5h3v3h-3zm-11 0h3v3h-3z"]],"15":[["#87333e","M6 9h7l4 8h12l6-6v6l-6 6H11z"],["#d4aa59","M5 24h27q4 0 6-5l2 1q-1 7-9 7H5z"],["#4c725e","M16 11h11v8H16zM21 5h7v7h-7z"],["#f7e7ac","M14 11h14v2H14z"]],"25":[["#946041","M6 12l17 1 3-7 5 1 4 5-5 3-3 10h-3l1-9-7 4v6h-3l-2-8-4 2-2 6H4l1-9z"],["#d4aa59","M26 7V3h3v4h3V1h3v5l-4 3z"],["#9c3940","M22 11l4 1-2 7-3-2z"],["#fbdd9b","M32 10h2v2h-2z"]],"28":[["#883944","M8 9h20v14q0 4-4 4H12q-4 0-4-4z"],["#b46650","M27 12h6q4 0 4 5t-4 5h-5v-3h4q2 0 2-2t-2-2h-5z"],["#d8a678","M8 9q10-5 20 0-10 5-20 0z"],["#fff2cd","M12 8l3-3 4 3-2 4zm7 0 4-3 4 3-2 3z"]],"35":[["#355e5c","M3 9h30l5 5v7H2V12z"],["#8cb1ab","M3 10h29l5 4H3z"],["#f7eac6","M5 13h6v4H5zm9 0h6v4h-6zm10 0h6v4h-6z"],["#8c474e","M2 20h36v3H2z"],["#3a454b","M8 22a4 4 0 1 0 8 0m9 0a4 4 0 1 0 8 0"]],"park":[["#a64c53","M4 11h9l3 7h13l7-6v6l-5 5H9z"],["#d7b36f","M4 25h27q6 0 7-7l2 1q-1 9-9 9H4z"],["#5c8070","M15 10h12v10H15z"],["#f9e4a7","M14 11h15v2H14z"]],"jail":[["#78aaaf","M18 1h4v26h-4zM6 7l28 13-2 4L4 11zM4 20l28-13 2 4L6 24z"],["#edf7f1","M19 1h2v26h-2zM6 8l27 13-1 1L5 10zM5 21l27-13 1 2L6 23z"],["#467176","M18 11h4v6h-4z"]]},"starwars":{"5":[["#313e58","M2 13l10-8h17l8 6 2 8-8 6H10L2 18z"],["#b7c7da","M4 13l9-7h15l9 7-4 9H10l-5-4z"],["#7686a2","M20 6h8l8 6-8 9h-8l4-8z"],["#528bc2","M6 14h6v4H6zM26 10h6v4h-6z"],["#e2a86d","M14 11h4v3h-4zM28 20h4v3h-4z"]],"12":[["#527a94","M20 2l8 6-3 16-6 5-7-7-2-14z"],["#a2d5d8","M20 4l1 20-3 2-5-6-1-11z"],["#e8f4e8","M20 4l6 5-2 11-3 4z"],["#4d5f87","M20 4l-8 5 9 15 5-15z"]],"15":[["#243651","M2 16l13-6h9l8-8h5l-4 11 6 4-9 5-12-1-11 5z"],["#a9bacb","M7 17l10-5h8l8-8h2l-3 10 5 3-8 4-12-3z"],["#3f7c93","M22 13h7v4h-7z"],["#d88463","M8 19h7v2H8z"]],"25":[["#456b89","M3 17l10-5-2-8h6l6 7 10-3 6 5-1 7-14 3-7 4h-8l4-8z"],["#d1dbe1","M7 17l9-4-3-8h3l7 8 12-3 3 4-2 6-14 1-7 5h-4l5-8z"],["#406685","M26 13h8v4h-8z"],["#dd9b63","M5 18h8v3H5z"]],"28":[["#53647d","M9 23h23v4H9zM13 7h7v17h-7zm10 1h5v17h-5z"],["#abb9c5","M14 5h5v13h-5zm10-2h3v15h-3z"],["#669aaa","M15 9h3v4h-3zm9 0h3v3h-3z"],["#c9996e","M8 25h25v2H8z"]],"35":[["#42566f","M5 7h17l11 5h5v8h-5l-10 5H5z"],["#96a8ba","M7 9h14l8 4v7l-8 3H7z"],["#687a92","M1 11h6v4H1zm0 7h6v4H1zM29 13h9v6h-9z"],["#e0c186","M10 12h9v2h-9zm0 5h9v2h-9z"],["#7bb1c4","M32 14h5v4h-5z"]],"chest":[["#446892","M20 2l14 8v11l-14 8-14-8V10z"],["#8ac1d7","M20 5l11 6-11 7-11-7z"],["#517ea9","M9 12l10 7v7L9 20z"],["#769fcb","M31 12l-10 7v7l10-6z"],["#d2eaff","M20 9l5 3-5 3-5-3z"]],"jail":[["#596984","M8 2h24v26H8z"],["#a3abbc","M11 4h18v22H11z"],["#687486","M18 7h4v4h-4zm-2 7 4-3 4 3 2 5-3 1-1-3v7h-4v-7l-1 3-3-1z"],["#e4ad69","M27 7h2v10h-2z"]]}};
  // Wizarding services used in both printed and 3D utility emblems.
  const wizardUtilityLayers = {
    12: [
      ['#614957', 'M3 13C6 7 8 7 12 10l2-5 4 2 5-2 2 5C32 6 35 8 39 13c-4 9-11 12-17 8l-2 4-2-4C11 25 6 22 3 13Z'],
      ['#f3dbab', 'M11 15c0-5 10-8 9-1 0-7 11-4 10 1-1 7-8 9-10 3-3 6-10 4-9-3Z M12 21h17v8H12Z'],
      ['#a8755d', 'M12 21l8 5 9-5v2l-9 5-8-5Z M20 16l2 1-2 3-2-3Z'],
      ['#343445', 'M16 13a2 2 0 1 1 0 4 2 2 0 1 1 0-4M24 13a2 2 0 1 1 0 4 2 2 0 1 1 0-4']
    ],
    28: [
      ['#504450', 'M6 16a6 6 0 0 1 6-6h18a6 6 0 0 1 6 6v11H6Z M15 10l-3-8 2-1 5 9Z M23 10l4-7 2 1-3 6Z'],
      ['#a87459', 'M8 16a4 4 0 0 1 4-4h18a4 4 0 0 1 4 4v9H8Z'],
      ['#f0cc90', 'M12 15h9v2h-9zM12 19h9v2h-9zM12 23h9v1h-9zM27 16a4 4 0 1 1 0 8 4 4 0 1 1 0-8Z M31 3q5 1 6 6l-2 1q-1-4-5-5Z M34 0q6 1 7 8l-2 1q-1-6-6-7Z'],
      ['#654655', 'M26 18h2v4h-2z']
    ]
  };
  function editionEmblemLayers(id,key) {
    return (id === 'potter' && wizardUtilityLayers[key]) || v4Emblems[id]?.[key];
  }
  function v4Icon(ctx,u,scale,key) {
    if(TH?.id==='companies' && paintCompanyMark(ctx,key,-u*scale*.43,-u*scale*.31,u*scale*.86,u*scale*.62))return true;
    const layers=editionEmblemLayers(TH?.id,key); if(!layers) return false;
    ctx.save(); ctx.scale(u*scale/41,u*scale/41);ctx.translate(-20,-14);
    for(const [fill,d] of layers){const p=new Path2D(d);ctx.fillStyle=fill;ctx.fill(p);ctx.strokeStyle='rgba(25,32,41,.37)';ctx.lineWidth=.65;ctx.lineJoin='round';ctx.stroke(p);}
    ctx.restore();return true;
  }
  const printSymbols = {"starwars":["#6375a3",["M2 13l25-5 8 7-8 7-25-5 7-2z","M8 25h20M13 24V7l5-4 5 4v17m-8-8h6","M10 9l8-5 8 5v12l-8 5-8-5zm0 0 8 5 8-5m-8 5v12","M9 3h18v24H9zM18 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4m-3 12 3-6 3 6"]],"northpole":["#9e4e53",["M5 9h19v11H9l-4-8zm18 11h6l5-4M7 21q-4 6 2 6h18","M9 8h16v15H9zM25 12h4v7h-4M13 6l1-3m6 3 1-3","M7 10h22v16H7zM5 6h26v5H5zM18 6v20m-1-20-7-4m9 4 7-4","M18 3v24M7 8l22 14M7 22 29 8"]],"parks":["#557753",["M16 4v23m-9-18h20l5 4-5 4H7zm3 10h11l-4 4h-7","M4 24h28M13 22l3-5 3 5m-9-7q3-8 8 0 5-9 8 0M17 10l1-6","M6 16l12-10 12 10v11H6zm10 11v-8h5v8","M4 25V15l14-11 14 11v10H4m9 0v-9l5-4 5 4v9"]],"lotr":["#6a7956",["M3 24Q8 8 17 13t16-7M9 25l-3 2m12-12 3 4m4-11 2 4","M3 26l10-17 7 11 5-9 8 15z","M6 13h24v13H6zm0 0q12-14 24 0M15 14h6v4h-6z","M5 26V9h6v5h5V7h5v7h5V9h5v17z"]],"potter":["#8d72ac",["M3 19l29-12 1 2-27 14m2-4-6-6m9 5-3-7","M20 3 8 17h9l-2 10 13-15h-9z","M6 12h24l-4 13H10zm7 0 5-6 5 6","M6 25V9h24v16zM13 9v16m10-16v16M6 15h24"]],"world":["#648990",["M4 23h27M6 18h24l-2 5M10 8l5 9h10L19 8","M11 25l7-22 7 22M14 17h8m-6-6h4","M6 10h24l-12-6zm0 15h24M9 11v13m6-13v13m6-13v13m6-13v13","M8 25V6h20v19zm6-10h8m-8 4h8"]],"golf":["#639062",["M4 19h24l4 5H4zm4-1 3-10h12l4 11M9 25v2m18-2v2","M13 25V4l15 5-15 6m-3 12h17","M7 25h22L25 8H11zm6-17 5-4 5 4","M7 23q2-9 11-7t11 7-11 4-11-4z"]]};
  function printIcon(ctx,u,scale,index,fallback,ink) {
    const e=printSymbols[TH?.id]; if(!e) return fallback(ctx,u,scale);
    const p=new Path2D(e[1][index]);
    ctx.save();ctx.scale(u*scale/36,u*scale/36);ctx.translate(-18,-15);
    ctx.strokeStyle=ink || e[0];ctx.lineWidth=2.9;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke(p);ctx.restore();
  }

  function v4TileStock(ctx,w,d,u,sp) {
    const sw=TH?.id==='starwars', np=TH?.id==='northpole';
    if(!sw&&!np)return;
    const corner=[0,10,20,30].includes(sp.i);

    const g=ctx.createLinearGradient(-w/2,-d/2,w/2,d/2);
    const c=sw?(corner?['#8094b1','#d6e1eb','#a4b4ca']:['#b9cadb','#eef3f6','#c1d0df']):
      (corner?['#c2d7c8','#f2eee0','#c8d8cf']:['#dce9e0','#faf6e8','#e3e1d4']);
    g.addColorStop(0,c[0]);g.addColorStop(.50,c[1]);g.addColorStop(1,c[2]);
    ctx.fillStyle=g;ctx.fillRect(-w/2,-d/2,w,d);
  }
  function propertyLayers(id,sp) {
    const paths = id==='northpole'?{
      8:[['#915d42','M2 16 11 7l10 9v9H2z'],['#f4e2be','M1 17 11 6l12 11h-4l-8-7-7 7zM7 18h3v4H7zm6 0h3v4h-3z']],
      18:[['#6b9a93','M0 25 11 10l11 15z'],['#f7f4e4','M5 17l6-7 6 7-5-2-3 3z'],['#ca7367','M8 23h6v2H8z']],
      37:[['#447563','M2 14h19v12H2z'],['#9c5456','M0 14 11 5l12 9z'],['#ecce8e','M5 17h4v5H5zm9 0h4v5h-4z']],
    } : id==='starwars'?{
      9:[['#6d8e86','M3 25v-5H0l6-8 6 8H9v5zm8 0v-5H8l7-13 7 13h-3v5z'],['#375765','M0 25h23v2H0z']],
      34:[['#7085a0','M11 5a10 10 0 1 1 0 20 10 10 0 1 1 0-20'],['#3d5373','M2 15h18v2H2zM13 8h5v4h-5z'],['#c8d6df','M12 8h4v3h-4z']],
      37:[['#6a7b96','M3 25v-9h4V8h3v10h3V6h3v12h3V9h3v16z'],['#b9cfdf','M2 24h21v3H2z']],
      39:[['#506b8d','M0 25V13h4v-5h4v9h3V5h4v9h4v-4h3v15z'],['#d6b581','M2 17h1v3H2zm4-5h1v3H6zm7-2h1v3h-1zm7 5h1v3h-1z']]
    } : {};
    const extra = {"northpole":{"3":[["#85aeb2","M1 6h21v4l-4 4-2-4-4 14-3-12-3 6-3-8z"],["#eaf6ed","M2 7h19v2H2z"]],"13":[["#81504a","M3 5h17v21H3z"],["#392f32","M7 11h9v12H7z"],["#e5a16e","M11 12q6 6 1 11-6-3-1-11z"],["#f5daa0","M12 17q4 4 0 6-4-3 0-6z"]],"21":[["#74a2ac","M1 21q0-8 10-8t12 8q-1 7-12 7T1 21z"],["#d4e9e2","M4 21q8-6 15 0-8 5-15 0z"],["#a85053","M8 7h7v10h-5L7 20H3v-3l5-2z"],["#537373","M5 21h12v2H5z"]],"29":[["#be9356","M5 20l2-3V11q0-6 5-7 5 1 5 7v6l2 3z"],["#e1bd75","M11 6q3-2 4 4v8h-4z"],["#86444d","M9 4l-5-2 1 5 5 1 6-1 1-5-6 2z"],["#755544","M10 21a2 2 0 1 0 4 0z"]],"34":[["#a16e56","M12 4a10 10 0 1 1 0 20 10 10 0 1 1 0-20"],["#e3bb83","M12 5a9 9 0 1 1 0 18 9 9 0 1 1 0-18"],["#6d443d","M6 11h2v3H6zm10 4h2v3h-2zm-5 5h2v2h-2zm2-11h2v2h-2z"]]},"starwars":{"3":[["#dca66e","M1 21q5-9 11-4 7-5 12 4v5H1z"],["#edc283","M2 10a4 4 0 1 1 8 0 4 4 0 1 1-8 0"],["#ad6d52","M15 13a4 4 0 1 1 8 0 4 4 0 1 1-8 0"],["#927158","M4 25v-5h6v5zm9 0v-8h7v8z"]],"11":[["#bda4bc","M0 21q4-5 9-2 2-5 7-2 5-4 8 3v6H0z"],["#637b99","M3 17h17l-4 4H7z"],["#a5bacd","M7 16l1-4h3v5m2-5h5v5h-5z"]],"19":[["#8c9bb0","M1 14h22l-4 6-7 4-8-5z"],["#cfd6e3","M2 15h20l-4 4H6zM8 14V9h3v5m2 0V7h2v7m2 0v-3h3v3"],["#b58e93","M0 24q4-4 9-1 5-3 10-1l5 3H0z"]],"21":[["#394659","M1 24l8-13 3 3 3-6 8 16z"],["#79534e","M6 17l3-6 3 3 3-6 4 9z"],["#d17b55","M12 17l3-3 2 2-3 2 2 3-2 3h-4l3-3z"]],"27":[["#b68e55","M0 24h24v3H0zm3-5h18v5H3zm3-5h12v5H6zM9 9h6v5H9z"],["#dec58b","M0 23h24v1H0zm3-5h18v1H3zm3-5h12v1H6z"],["#5a8269","M0 23l3-7 3 7zm18 0 3-8 3 8z"]]}};
    const key = propertyArtKey(id,sp.i);
    return extra[id]?.[key] || paths[key];
  }
  function v4Property(ctx,u,sp) {
    const layers=propertyLayers(TH?.id,sp);
    if(!layers)return;
    ctx.save();ctx.translate(-u*.184,u*.10);ctx.scale(u*.016,u*.016);
    for(const [fill,d] of layers){ctx.fillStyle=fill;ctx.fill(new Path2D(d));}
    ctx.restore();
  }


  // Local identity artwork, shared by the printed texture and the flat board.
  const localPropertyArt = {
    hawley: {
      6: [["#834925","M3 17Q4 8 16 6L37 5Q47 6 46 16L43 24Q41 27 35 27L10 27Q1 26 3 17Z"],["#e5a849","M3 18Q7 17 13 18L44 17L43 23Q40 26 34 26H11Q3 26 3 22Z"],["#419350","M3 16Q8 14 15 16L42 14L45 16L42 20L35 19L28 21L20 19L13 21L9 19L5 20Z"],["#bc4b38","M5 15L39 12L44 14L42 16L31 16L24 18L17 17L8 18Z"],["#eec577","M4 14Q5 9 16 7L35 6Q44 5 44 12Q42 15 34 15L12 17Q5 17 4 14Z"],["#fff1c2","M12 11L16 9L17 11L13 13ZM20 10L24 8L25 10L21 12ZM29 9L32 7L33 9L30 10Z"]],
      8: [["#7f351e","M10 4Q25-1 39 7L24 28Q22 31 21 27Z"],["#e3a045","M12 5Q25 1 37 8L23 27Z"],["#f9d274","M15 8Q25 5 34 9L23 25Z"],["#ab3a2c","M21 9a2.6 2.6 0 1 0 .01 0zM29 13a2.4 2.4 0 1 0 .01 0zM22 18a2.3 2.3 0 1 0 .01 0z"]],
      9: [["#24539d","M29 20L34 1Q37-1 37 2L32 21Z"],["#f5e6c7","M12 11Q9 8 13 6Q13 3 17 4Q18 0 23 2Q27 0 30 4Q34 3 36 8L35 12Z"],["#9c6744","M17 5h2v2h-2zm7 1h2v2h-2zm5-1h2v2h-2z"],["#26539e","M11 10h26l-5 18H16z"],["#f7ebd2","M13 12h22l-1 3H14z"],["#bd2433","M15 18Q23 14 34 17L33 22Q24 25 16 23Z"],["#fff6de","M20 19h8l2 1-2 1h-8l-2-1z"]],
      13: [["#d8aa68","M5 26H44L46 29H2Z"],["#826557","M20.5 4Q19.5 0 24 0Q28.5 0 28.5 4L27.5 11Q29.3 15 29.3 19Q29.3 26.2 24 26.2Q18.7 26.2 18.7 19Q18.7 15 20.5 11Z M31.5 4Q30.5 0 35 0Q39.4 0 39.4 4L38.5 11Q41.3 15 41.3 19Q41.3 26.2 35 26.2Q29.7 26.2 29.7 19Q29.7 15 31.5 11Z"],["#efe7d8","M22 4Q21 1 24 1Q27 1 27 4L26 11Q28 15 28 19Q28 25 24 25Q20 25 20 19Q20 15 22 11Z M33 4Q32 1 35 1Q38 1 38 4L37 11Q40 15 40 19Q40 25 35 25Q31 25 31 19Q31 15 33 11Z"],["#b44a37","M22 7H26V10H22ZM33 7H37V10H33Z"],["#2d3b46","M12 12a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z"],["#c4a875","M10 15a1.15 1.15 0 1 0 0 2.3a1.15 1.15 0 1 0 0-2.3ZM14 16a1.15 1.15 0 1 0 0 2.3a1.15 1.15 0 1 0 0-2.3ZM13 20a1.15 1.15 0 1 0 0 2.3a1.15 1.15 0 1 0 0-2.3Z"]],
    },
    fm: {
      11: [["#c8102e","M19.8 3L20.3 3 20.6 3.5 20.8 3.5 20.8 3.7 21.1 3.7 21.1 4 21.3 4 21.3 4.2 21.6 4.2 21.6 4.5 21.8 4.5 21.8 4.7 22 4.7 22 5 22.3 5 22.3 5.4 22.8 5.7 22.8 6.2 23 6.2 23 6.7 23.5 6.9 23.5 7.7 23.8 7.7 23.8 8.1 24 8.1 24 8.9 24.2 8.9 24.2 9.9 24.5 9.9 24.5 11.3 24.7 11.3 24.7 13.5 24.5 13.5 24.5 15.2 24.2 15.2 24.2 16.2 24 16.2 24 17 23.8 17 23.8 17.7 23.5 17.7 23.5 18.4 23.3 18.4 23.3 18.9 23 18.9 23 19.7 22.8 19.7 22.8 20.1 22.5 20.1 22.5 20.9 22.3 20.9 22.3 20.6 22 20.6 22 19.4 21.8 19.4 21.8 17.2 22 17.2 22 15.7 22.3 15.7 22.3 14.8 22.5 14.8 22.5 14 22.8 14 22.8 13.5 23 13.5 23 13 23.5 12.8 23.5 12.3 23 12.6 23 13 22.5 13.3 22.5 13.5 22.3 13.5 22.3 14 21.8 14.3 21.8 14.8 21.3 15 21.1 16 20.8 16 20.6 17.4 20.3 17.4 20.3 18.2 20.1 18.2 20.1 22.3 20.3 22.3 20.3 23.3 20.6 23.3 20.6 24.3 20.8 24.3 20.8 25.3 20.6 25.3 20.6 25.8 20.3 25.8 20.3 25.5 20.1 25.5 20.1 24.8 19.8 24.8 19.8 24.1 19.6 24.1 19.6 23.3 19.3 23.3 19.3 22.6 19.1 22.6 19.1 22.1 18.9 22.1 18.9 21.4 18.6 21.4 18.6 20.6 18.4 20.6 18.4 19.9 18.1 19.9 18.1 19.2 17.9 19.2 17.9 18.7 17.6 18.7 17.4 17.2 17.1 17.2 17.1 16.5 16.9 16.5 16.9 15.7 16.7 15.7 16.7 15.2 16.4 15.2 16.2 13.3 15.9 13.3 15.9 12.8 15.7 12.8 15.7 27.2 12 27.2 12 6.4 16.9 6.4 16.9 6.7 17.1 6.7 17.4 8.1 17.6 8.1 17.6 8.6 17.9 8.6 18.1 10.1 18.4 10.1 18.4 10.6 18.6 10.6 18.9 12.1 19.1 12.1 19.1 12.6 19.3 12.6 19.6 14 19.8 14 19.8 14.8 20.1 14.8 20.1 15.2 20.3 15.2 20.3 15 20.6 15 20.6 14.3 20.8 14.3 20.8 13.8 21.1 13.8 21.1 13 21.3 13 21.3 12.1 21.6 12.1 21.6 10.8 21.8 10.8 21.8 7.2 21.6 7.2 21.6 6.2 21.3 6.2 21.3 5.4 21.1 5.4 21.1 4.7 20.8 4.7 20.8 4.2 20.3 4 20.3 3.5 19.8 3.2ZM28.9 6.4L33.8 6.4 33.8 27.2 29.9 27.2 29.9 12.8 29.6 12.8 29.6 13.8 29.4 13.8 29.4 14.5 29.1 14.5 29.1 15.2 28.9 15.2 28.9 15.7 28.7 15.7 28.4 17.2 28.2 17.2 28.2 17.7 27.9 17.7 27.9 18.4 27.7 18.4 27.7 18.9 27.4 18.9 27.2 20.4 26.9 20.4 26.9 20.9 26.7 20.9 26.7 21.6 26.4 21.6 26.4 22.1 26.2 22.1 26.2 22.8 26 22.8 26 23.3 25.7 23.3 25.5 24.8 25.2 24.8 25.2 25.3 25 25.3 25 26 24.7 26 24.7 26.5 24.5 26.5 24.5 27.2 20.8 27.2 20.8 27 21.1 27 21.1 26.3 21.3 26.3 21.3 25.8 21.6 25.8 21.6 25 21.8 25 21.8 24.6 22 24.6 22 23.8 22.3 23.8 22.3 23.3 22.5 23.3 22.5 22.6 22.8 22.6 22.8 22.1 23 22.1 23 21.4 23.3 21.4 23.3 20.9 23.5 20.9 23.8 19.4 24 19.4 24 18.9 24.2 18.9 24.2 18.2 24.5 18.2 24.5 17.7 24.7 17.7 25 16.2 25.2 16.2 25.2 15.7 25.5 15.7 25.5 15 25.7 15 25.7 14.5 26 14.5 26.2 13 26.4 13 26.4 12.6 26.7 12.6 26.7 11.8 26.9 11.8 26.9 11.3 27.2 11.3 27.2 10.6 27.4 10.6 27.4 10.1 27.7 10.1 27.9 8.6 28.2 8.6 28.2 8.1 28.4 8.1 28.4 7.4 28.7 7.4 28.7 6.9 28.9 6.9ZM34.8 25.8L35.3 26 35.3 26.3 35.5 26.3 35.5 26.8 35.8 26.8 35.8 27 35.5 27 35.5 26.8 35 26.8 35 26 34.8 26Z"]],
      13: [["#6f2637","M 31.7534,1.723 L 16.6278,1.723 L 13.4855,4.8652999999999995 L 13.4855,14.47 A 12.0953,12.0953 0.0 0,0 19.7484,25.0526 L 24.143,27.867300000000004 L 24.156999999999996,27.858200000000004 L 28.5922,25.040000000000003 A 12.096,12.096 0.0 0,0 34.8964,14.4343 L 34.8964,4.8652999999999995 L 31.753399999999996,1.7229999999999999 M 33.519499999999994,14.4357 A 10.7366,10.7366 0.0 0,1 27.9153,23.843 L 27.884499999999996,23.860500000000002 L 27.8544,23.8794 L 24.156999999999996,26.2265 L 24.146499999999996,26.2335 L 20.4904,23.892000000000003 L 20.4603,23.872400000000003 L 20.429499999999997,23.854900000000004 A 10.7415,10.7415 0.0 0,1 14.8617,14.47 L 14.8617,5.4358 L 17.1983,3.0991999999999997 L 31.1836,3.0991999999999997 L 33.5202,5.4358 L 33.519499999999994,14.435699999999997 L 33.519499999999994,14.435699999999999"],["#e5ac3b","M 24.0142,4.8324 L 18.249000000000002,4.8324 C 18.249000000000002,4.8324 17.1402,5.9664 16.5648,6.552299999999999 L 16.5648,14.462299999999997 A 8.6436,8.6436 0.0 0,0 20.450499999999998,21.722 L 24.1437,24.148200000000003 L 24.157,24.1398 L 27.866999999999997,21.7437 A 8.6366,8.6366 0.0 0,0 31.804499999999997,14.448299999999998 L 31.804499999999997,6.5509 C 31.327799999999996,6.0609 30.641099999999998,5.360899999999999 30.134999999999998,4.8309999999999995 L 24.0142,4.8324 L 24.014200000000002,4.8324 M 29.0542,11.3424 L 26.46,11.3424 L 26.46,10.2133 L 25.62,9.3733 L 22.7549,9.3733 L 22.6569,9.471300000000001 L 21.91,10.213300000000002 L 21.91,16.325000000000003 L 22.33,16.745000000000005 L 22.75,17.165000000000006 L 25.62,17.165000000000006 L 26.46,16.325000000000003 L 26.46,15.243500000000003 L 29.0542,15.243500000000003 L 29.0542,17.398800000000005 L 26.6924,19.760600000000004 L 21.6804,19.760600000000004 L 19.32,17.3995 L 19.32,9.139499999999998 L 21.6804,6.776999999999999 L 26.6917,6.776999999999999 L 29.0535,9.1388 L 29.0542,11.3424 L 29.0542,11.342400000000001"],["#6f2637","M 23.9638,6.776999999999999 L 21.6804,6.776999999999999 L 19.32,9.1388 L 19.32,17.3988 L 21.681800000000003,19.7606 L 26.6931,19.7606 L 29.054899999999996,17.3988 L 29.054899999999996,15.243499999999997 L 26.46,15.243499999999997 L 26.46,16.325 L 25.62,17.165 L 22.7549,17.165 L 22.3349,16.744999999999997 L 21.914900000000003,16.324999999999996 L 21.914900000000003,10.213299999999997 L 22.6597,9.468499999999997 L 22.7577,9.370499999999996 L 25.62,9.370499999999996 L 26.46,10.210499999999996 L 26.46,11.340999999999996 L 29.0542,11.340999999999996 L 29.0542,9.138799999999996 L 26.6917,6.776999999999999 L 23.9638,6.776999999999999"]],
      19: [["#8c7159","M3 11 8 6H40L45 11V26H3Z"],["#f6efdb","M4 11H44V21H4Z"],["#71564d","M14 21H33V26H14Z"],["#87959b","M7 22H12V25H7ZM36 22H41V25H36Z"],["#231f20","M14.5 13.9L14.6 13.9 14.6 14.4 14.5 14.4 14.5 14.8 14.1 14.8 14.3 14.4 14.1 14.4 14.1 14.2 12.8 14.2 12.8 15.3 13.6 15.3 13.7 14.9 13.9 14.9 13.9 15.5 13.7 15.5 13.7 16 13.4 16 13.6 15.7 13.4 15.7 13.4 15.5 12.8 15.5 12.8 16.9 13 16.9 13 17.1 14.3 17.1 14.5 16.7 14.6 16.7 14.6 16.6 14.8 16.6 14.8 17.1 14.6 17.1 14.6 17.4 14.5 17.4 14.5 17.6 14.3 17.6 14.3 17.4 11.2 17.4 11.4 17.1 11.8 17.1 11.8 14.4 11.6 14.4 11.6 14.2 11.1 14.2 11.1 14.4 10.9 14.4 10.7 15.1 10.5 15.1 10.5 15.5 10.4 15.5 10.4 15.8 10.2 15.8 10.2 16.4 10 16.4 10 16.7 9.8 16.7 9.8 17.1 9.6 17.1 9.6 17.4 9.1 17.4 9.1 17.3 8.9 17.3 8.7 16.6 8.6 16.6 8.6 16 8.4 16 8.4 15.7 8.2 15.7 8 16.4 7.9 16.4 7.9 16.7 7.7 16.7 7.7 17.3 7.5 17.3 7.5 17.4 7 17.4 7 17.3 6.8 17.3 6.8 16.9 6.6 16.9 6.6 16.4 6.4 16.4 6.4 16 6.2 16 6.2 15.7 6.1 15.7 6.1 15.3 5.9 15.3 5.9 14.8 5.7 14.8 5.7 14.4 5.5 14.4 5.5 14.2 5 14.2 5 14.1 7.1 14.1 7.1 14.2 6.8 14.2 6.8 14.8 7 14.8 7 15.1 7.1 15.1 7.1 15.5 7.3 15.5 7.3 16 7.7 16.2 7.7 16 7.9 16 7.9 15.7 8 15.7 8 14.9 7.9 14.9 7.9 14.4 7.7 14.4 7.7 14.2 7.3 14.2 7.3 14.1 9.3 14.1 9.3 14.2 8.9 14.2 8.9 14.8 9.1 14.8 9.1 15.1 9.3 15.1 9.3 15.7 9.5 15.7 9.5 16 9.8 16.2 9.8 16 10 16 10 15.7 10.2 15.7 10.2 15.1 10.4 15.1 10.4 14.8 10.5 14.8 10.5 14.4 10.4 14.4 10.4 14.2 10 14.2 10 14.1 14.5 14.1ZM17.8 13.9L18 13.9 18 14.2 18.2 14.2 18.2 14.9 17.8 14.8 17.8 14.6 17.7 14.6 17.7 14.4 17.5 14.4 17.5 14.2 16.8 14.2 16.6 14.6 16.4 14.6 16.4 14.8 16.8 14.9 16.8 15.1 17.1 15.1 17.1 15.3 17.5 15.3 17.5 15.5 17.8 15.5 18 15.8 18.2 15.8 18.2 16 18.4 16 18.4 16.7 18 16.9 18 17.1 17.8 17.1 17.8 17.3 17.5 17.3 17.5 17.4 15.9 17.4 15.9 17.3 15.7 17.3 15.5 17.6 15.3 17.6 15.3 17.1 15.2 17.1 15.2 16.4 15.5 16.6 15.5 16.9 15.7 16.9 15.7 17.1 16.1 17.1 16.1 17.3 16.8 17.3 16.8 17.1 17.1 17.1 17.1 16.4 17 16.4 17 16.2 16.2 16 16.2 15.8 15.9 15.8 15.7 15.5 15.5 15.5 15.5 14.6 15.9 14.4 15.9 14.2 16.1 14.2 16.1 14.1 17.8 14.1ZM18.7 13.9L19.1 13.9 19.1 14.1 22.5 14.1 22.5 14.2 22.3 14.2 22.3 15.1 22.1 15.1 22.1 14.8 21.9 14.8 21.9 14.4 21.2 14.4 21.2 14.6 21.1 14.6 21.1 17.1 21.6 17.1 21.8 17.4 19.5 17.4 19.5 17.1 20 17.1 20 14.4 19.1 14.4 19.1 14.6 18.9 14.6 18.9 14.9 18.6 14.9 18.6 14.6 18.7 14.6ZM30.7 13.9L30.9 13.9 30.9 14.2 30.7 14.2 30.7 14.6 30.5 14.6 30.5 14.9 30.3 14.9 30.3 14.4 30.2 14.4 30.2 14.2 29.1 14.2 29.1 14.4 28.7 14.4 28.7 14.6 28.5 14.6 28.5 14.9 28.4 14.9 28.4 15.5 28.2 15.5 28.2 15.8 28.4 15.8 28.4 16.6 28.7 16.7 28.7 16.9 28.9 16.9 28.9 17.1 30.3 17.1 30.5 16.7 30.9 16.7 30.9 16.9 30.5 17.1 30.5 17.3 30.2 17.3 30.2 17.4 28.4 17.4 28.4 17.3 28 17.3 27.8 16.9 27.7 16.9 27.7 16.7 27.5 16.7 27.5 16.6 27.3 16.6 27.3 16 27.1 16 27.3 14.9 27.7 14.8 27.7 14.6 27.8 14.6 27.8 14.4 28 14.4 28 14.2 28.4 14.2 28.4 14.1 30.7 14.1ZM38.9 13.9L39.3 13.9 39.3 14.2 39.1 14.2 39.1 14.8 38.9 14.8 38.9 14.9 38.7 14.9 38.7 14.4 38.5 14.4 38.5 14.2 37.5 14.2 37.5 14.4 37.3 14.4 37.3 15.3 38.2 15.3 38.2 14.9 38.5 14.9 38.5 15.3 38.4 15.3 38.4 16 38 16 38 15.5 37.5 15.5 37.5 15.7 37.3 15.7 37.3 16.9 37.5 16.9 37.5 17.1 38.9 17.1 39.1 16.7 39.3 16.7 39.3 16.6 39.4 16.6 39.3 17.3 39.1 17.3 39.1 17.6 38.9 17.6 38.9 17.4 35.9 17.4 36 17.1 36.2 17.1 36.2 14.2 35.9 14.2 35.9 14.1 38.9 14.1ZM24.3 14.1L25.9 14.1 25.9 14.4 26.1 14.4 26.1 14.9 26.2 14.9 26.2 15.3 26.4 15.3 26.4 15.8 26.6 15.8 26.6 16.2 26.8 16.2 26.8 16.7 26.9 16.7 26.9 17.1 27.3 17.1 27.3 17.3 27.5 17.3 27.5 17.4 25.5 17.4 25.7 17.1 25.9 17.1 25.9 16.6 25.5 16.4 25.5 16.2 24.8 16.2 24.6 16.6 24.4 16.6 24.4 17.1 24.8 17.3 24.8 17.4 23.6 17.4 23.7 17.1 24.1 17.1 24.3 16.4 24.4 16.4 24.4 15.8 24.6 15.8 24.6 15.5 24.8 15.5 24.8 15.1 25 15.1 25 14.4 24.8 14.4 24.8 14.2 24.3 14.2ZM31.4 14.1L34.1 14.1 34.1 14.2 34.6 14.2 34.8 14.6 35 14.6 35 14.8 35.2 14.8 35.2 15.7 34.8 15.8 34.8 16 34.3 16 34.3 16.4 34.6 16.6 34.6 16.7 34.8 16.7 34.8 16.9 35 16.9 35 17.1 35.3 17.1 35.5 17.4 34.4 17.4 34.4 17.3 34.1 17.3 34.1 17.1 33.7 17.1 33.5 16.7 33.4 16.7 33.4 16.6 33.2 16.6 33.2 16.4 32.8 16.4 32.8 17.1 33.2 17.3 33.2 17.4 31.4 17.4 31.6 17.1 31.8 17.1 31.8 14.2 31.4 14.2ZM33 14.2L32.8 14.2 32.8 16 33.7 16 33.9 15.7 34.1 15.7 34.1 14.8 33.7 14.6 33.7 14.4 33.5 14.4 33.5 14.2ZM40.5 14.1L42.5 14.1 42.5 14.6 42.6 14.6 42.6 14.9 42.3 14.9 42.3 14.6 42.1 14.6 42.1 14.4 41.8 14.4 41.8 14.2 41.2 14.2 41 14.6 40.9 14.6 41 14.9 41.2 14.9 41.2 15.1 41.9 15.3 41.9 15.5 42.3 15.5 42.5 15.8 42.6 15.8 42.6 16.9 42.3 17.1 42.3 17.3 41.8 17.3 41.8 17.4 40.3 17.4 40.3 17.3 40.1 17.3 40 17.6 39.8 17.6 39.8 16.9 39.6 16.9 39.6 16.4 40 16.6 40 16.7 40.1 16.7 40.1 16.9 40.3 16.9 40.3 17.1 40.7 17.1 40.7 17.3 41.2 17.3 41.4 16.9 41.6 16.9 41.6 16.4 41.4 16.4 41.4 16.2 40.7 16 40.7 15.8 40.3 15.8 40.1 15.5 40 15.5 40 14.6 40.3 14.4 40.3 14.2 40.5 14.2ZM25.2 15.3L25 15.3 25 15.7 24.8 15.7 24.8 16 25.5 16 25.3 15.3Z"]],
      24: [["#fdb725","M23 4.2L26.2 4.2 26.2 4.5 27.4 4.5 27.4 4.8 28.2 4.8 28.2 5.1 28.8 5.1 28.8 5.4 29.4 5.4 29.4 5.7 30 5.7 30.3 6.3 30.6 6.3 30.6 6.5 31.1 6.5 31.1 6.8 31.4 6.8 31.4 6.5 32 6.5 32 6.3 32.9 6.3 32.9 6 34.6 6 34.6 5.7 34.3 5.7 34.3 5.1 36.4 5.1 36.4 5.4 37.3 5.4 37.3 5.7 37.8 5.7 37.8 6 38.4 6 38.7 6.5 39 6.5 39 6.8 39.3 6.8 39.3 7.1 39.6 7.1 39.6 7.4 39.9 7.4 40.2 8.6 40.5 8.6 40.5 9.5 40.8 9.5 40.8 10 41.3 10.3 41.3 10.6 41.9 10.6 41.9 10.9 42.5 10.9 42.5 11.2 42.8 11.2 42.5 11.8 41.9 11.8 41.9 12.1 41.6 12.1 41.6 12.4 42.2 12.7 42.2 13 42.5 13 42.5 13.3 42.8 13.3 42.8 13.5 41.6 13.8 41.6 14.1 41.9 14.1 41.9 14.7 41.3 14.7 41.3 15 40.5 15 40.5 16.7 40.8 16.7 40.8 17 41.3 17 41.9 15.9 43.7 15.9 43.7 16.2 44.5 16.2 44.8 16.7 45.4 16.7 45.4 17.3 45.7 17.3 45.7 18.8 46 18.8 46 20 45.7 20 45.7 20.8 45.1 21.1 45.1 21.4 44.5 21.4 44.3 22 44 22 44 22.3 43.4 22.3 43.4 22.6 41.6 22.6 41.3 22 41 22 41 21.4 40.5 21.4 40.5 21.1 40.2 21.1 40.2 20.2 39.9 20.2 39.9 20 40.2 20 40.2 19.4 39.6 19.4 39.6 19.1 39.3 19.1 39.3 19.4 38.4 19.4 38.1 20 37.8 20 37.8 20.2 37.3 20.2 37 20.8 36.7 20.8 36.7 21.1 36.4 21.1 36.4 21.4 35.8 21.4 35.8 21.7 34.9 21.7 34.9 22 34.1 22 34.1 21.7 33.2 21.7 33.2 21.4 33.5 21.4 33.5 21.1 33.2 21.1 33.2 20.5 33.5 20.5 33.5 19.7 33.2 19.7 32.9 20.8 32.6 20.8 32.6 21.4 32.3 21.4 32.3 22 31.7 22.3 31.7 22.6 31.4 22.6 31.4 22.9 31.1 22.9 31.1 23.2 30.6 23.2 30.3 23.7 29.7 23.7 29.7 24 27.9 24.3 28.2 23.2 27.9 23.2 27.6 23.7 27.1 23.7 27.1 24 26.8 24 26.8 24.3 26.2 24.3 26.2 24.6 25.3 24.6 25.3 24.9 24.7 24.9 24.7 25.2 22.4 25.5 22.4 25.8 20.9 25.8 20.9 25.2 21.5 24.9 21.5 22.6 21.2 22.6 21.2 22 20.6 21.7 20.6 21.4 20.1 21.4 19.8 20.8 18.6 20.5 18.6 20.2 18 20.2 18 20 16.9 20 16.9 19.7 15.1 19.7 15.1 20 13.7 20 13.7 20.2 7 20.2 6.7 18.5 6.4 18.5 6.4 18.8 6.1 18.8 6.1 19.7 5.8 19.7 5.8 20.2 2.3 20.2 2.3 18.8 2.6 18.8 2.6 17.6 2.9 17.6 2.9 17.3 3.5 17.3 3.5 16.7 3.7 16.7 3.7 15.6 4 15.6 4 14.4 4.3 14.4 4.3 14.1 3.7 14.1 3.7 13.5 4 13.5 4 12.4 4.3 12.4 4.3 11.5 4.6 11.5 4.6 11.2 7.5 11.2 7.5 11.5 7.8 11.5 7.8 12.7 8.4 13 8.4 11.8 8.7 11.8 8.7 11.2 8.4 11.2 8.4 10.6 8.1 10.6 8.1 10 8.7 10 8.7 9.8 11 9.8 11 9.5 12.2 9.5 12.2 9.2 12.8 9.2 12.8 8.9 13.7 8.9 13.7 8.6 12.8 8.6 12.8 8.3 13.4 8 13.4 7.7 13.7 7.7 13.7 7.4 13.9 7.4 13.9 7.1 14.5 7.1 14.8 6.5 16 6.3 16 6 16.6 6 16.6 5.7 17.2 5.7 17.2 5.4 18 5.4 18 5.1 19.2 5.1 19.2 4.8 23.3 4.8ZM24.4 4.8L24.1 4.8 24.1 5.1 24.7 5.4 24.7 5.7 23.9 5.7 23.9 5.4 19.5 5.4 19.5 5.7 18.3 5.7 18.3 6 17.4 6 17.4 6.3 16.6 6.3 16.3 6.8 15.4 6.8 15.1 7.4 14.5 7.4 14.5 7.7 14.2 7.7 14.2 8 15.4 8 15.4 7.7 15.7 7.7 15.7 8.3 15.1 8.3 14.8 8.9 13.7 9.2 13.7 9.5 13.1 9.5 13.1 9.8 12.2 9.8 12.2 10 10.7 10 10.7 10.3 9 10.3 9 10.9 9.3 10.9 9.3 11.2 9.9 11.2 9.9 11.5 10.2 11.5 10.2 11.2 11.9 11.2 11.9 11.5 12.5 11.5 12.5 11.2 13.4 11.2 13.4 11.5 16.9 11.5 17.2 12.1 17.4 12.1 17.4 12.4 17.7 12.4 17.7 12.7 18 12.7 18 13.3 18.6 13 18.6 12.4 18.9 12.4 18.9 12.1 19.5 12.1 19.8 11.5 20.6 11.5 20.6 11.2 23 11.2 23 11.5 23.9 11.5 23.9 11.8 24.4 11.8 24.4 11.5 32.3 11.5 32.3 12.1 32 12.1 32 13.3 31.7 13.3 31.7 13.8 31.1 14.1 31.1 14.4 30.8 14.4 30.8 15.3 30.6 15.3 30.3 17.6 30 17.6 29.7 18.8 29.1 19.1 29.1 19.4 28.8 19.4 28.8 19.7 28.2 19.7 28.2 20 27.4 20 27.4 20.2 25.3 20.2 25.3 20 24.4 20 24.1 19.4 23.9 19.4 23.9 19.1 23.6 19.1 23.6 18.5 23 18.5 22.7 19.1 22.4 19.1 22.4 19.4 22.1 19.4 22.1 19.7 21.5 19.7 21.5 20 20.6 20 20.6 20.2 20.1 20.2 20.1 20.5 20.6 20.5 20.9 21.1 21.2 21.1 21.2 21.4 21.5 21.4 21.5 21.7 21.8 21.7 21.8 22 22.1 22 22.1 22.9 22.4 22.9 22.4 24.3 22.1 24.3 22.1 25.2 22.4 25.2 22.4 24.9 23.6 24.9 23.6 24.6 24.4 24.6 24.4 24.3 25.3 24.3 25.3 24 25.9 24 25.9 23.7 26.5 23.7 26.8 23.2 27.4 23.2 27.6 22.6 27.9 22.6 27.9 22.3 28.2 22.3 28.2 22 28.5 22 28.5 21.7 28.8 21.7 28.8 21.4 29.1 21.4 29.1 23.2 28.8 23.2 28.8 23.5 30 23.2 30.3 22.6 30.8 22.6 31.1 22 31.4 22 31.4 21.7 31.7 21.7 31.7 21.1 32 21.1 32 20.8 32.3 20.8 32.6 19.1 33.5 19.1 33.8 19.7 34.1 19.7 34.1 20.8 34.6 20.8 34.6 21.1 35.8 21.1 36.1 20.5 36.4 20.5 36.4 20.2 36.7 20.2 36.7 20 37.3 20 37.5 19.4 37.8 19.4 37.8 19.1 38.7 19.1 38.7 18.8 39.3 18.8 39.6 18.2 39.9 18.2 39.9 17.3 40.2 17.3 40.2 16.7 39.9 16.7 39.9 15.3 40.2 15.3 40.2 14.4 41 14.4 40.8 13.3 41.6 13.3 41.3 12.7 41 12.7 41 12.1 40.8 12.1 40.8 11.8 41.3 11.8 41.6 11.2 41 10.9 41 10.6 40.8 10.6 40.8 10.3 40.5 10.3 40.5 9.8 40.2 9.8 40.2 9.5 39.9 9.5 39.9 8.6 39.6 8.6 39.6 8 39.3 8 39.3 7.4 38.7 7.1 38.7 6.8 38.4 6.8 38.4 6.5 37.3 6.3 37.3 6 36.1 6 36.4 6.5 35.5 6.5 35.5 6.3 34.1 6.3 34.1 6.5 32.9 6.5 32.6 7.1 33.5 7.1 33.5 7.4 32.6 7.4 32.3 8 31.7 8 31.7 8.3 31.4 8.3 31.4 7.7 30.8 7.4 30.8 7.1 30.3 7.1 30 6.5 29.7 6.5 29.7 6.3 28.5 6 28.5 5.7 27.9 5.7 27.9 5.4 27.4 5.4 27.4 5.1 26.2 5.1 26.2 4.8ZM37 8.9L37.8 8.9 37.8 9.2 38.4 9.2 38.4 10.3 39 10.6 39 10.9 39.3 10.9 39.3 11.2 39.6 11.2 39.6 11.8 39.9 11.8 39.9 12.1 39.3 12.1 39.3 12.7 39.6 12.7 39.6 13.3 40.2 13.5 40.2 13.8 39.3 13.8 39.3 15.6 39 15.6 39 16.5 38.4 16.2 38.4 15.9 38.1 15.9 38.1 15.6 37.5 15.9 37.5 17 37.8 17 37.8 17.3 38.7 17.3 38.7 17.9 38.4 17.9 38.4 18.2 37.3 18.2 37 17 35.8 16.7 35.8 17 35.5 17 35.5 17.6 36.4 17.6 36.7 18.2 37 18.2 37 19.1 36.1 19.1 36.1 18.8 35.8 18.8 35.8 19.4 35.2 19.7 35.2 19.4 34.9 19.4 34.9 18.8 34.3 18.5 34.3 17 34.6 17 34.6 16.5 35.2 16.5 35.2 15.9 34.9 15.9 34.9 16.2 34.1 16.2 34.1 16.5 33.8 16.5 33.8 15.9 34.1 15.9 34.1 15.6 34.6 15.6 34.9 15 33.5 15 33.5 15.3 32.9 15.3 33.2 14.7 33.5 14.7 33.5 13.5 33.2 13.5 33.2 13 32.9 13 32.9 12.7 33.5 12.7 33.5 12.1 34.1 12.1 34.1 12.4 36.1 12.4 36.4 11.8 36.7 11.8 36.7 11.2 37 11.2 37 10.6 36.4 10.3 36.4 9.5 37 9.2ZM37.5 11.5L37.3 11.5 37.3 12.1 37 12.1 37 12.4 36.7 12.4 36.7 13.5 37.3 13.8 37.3 14.1 38.4 14.1 38.4 14.4 38.7 14.4 38.7 13.5 38.4 13.5 38.4 13 38.7 13 38.7 12.7 38.1 12.4 38.1 11.8 37.8 11.8 37.8 11.5ZM5.2 11.8L4.9 11.8 4.9 12.4 4.6 12.4 4.6 13.5 4.9 13.5 4.9 14.4 4.6 14.4 4.6 15.6 4.3 15.6 4.3 16.5 4 16.5 4 17.6 3.7 17.6 3.7 17.9 3.2 17.9 2.9 19.7 5.5 19.7 5.5 18.8 5.8 18.8 5.8 17.6 6.1 17.6 6.1 16.7 6.4 16.7 6.4 16.2 6.7 16.2 6.7 17.3 7 17.3 7 18.5 7.2 18.5 7.2 19.4 7.5 19.4 7.5 19.7 9 19.7 9 19.4 9.3 19.4 9.3 18.2 9.6 18.2 9.6 17 9.9 17 9.9 16.2 10.2 16.2 10.2 15 10.5 15 10.5 14.1 10.7 14.1 10.7 13.5 11.3 13.5 11.3 13 11.6 13 11.6 11.8 9 11.8 9 12.7 8.7 12.7 8.7 13.8 8.4 13.8 8.4 15 8.1 15 8.1 14.7 7.8 14.7 7.8 13.5 7.5 13.5 7.5 12.4 7.2 12.4 7.2 11.8ZM12.5 11.8L12.2 11.8 12.2 12.7 11.9 12.7 11.9 13.5 12.2 13.5 12.2 14.7 11.9 14.7 11.9 15.9 11.6 15.9 11.6 16.7 11.3 16.7 11.3 17.9 10.5 17.9 10.2 19.7 14.2 19.7 14.2 19.4 15.1 19.4 15.1 19.1 15.7 19.1 15.7 18.8 16.3 18.8 16.3 18.2 16.9 17.9 17.2 16.7 17.4 16.7 17.4 15.9 17.7 15.9 17.7 13 17.2 12.7 17.2 12.4 16.9 12.4 16.9 12.1 16 12.1 16 11.8ZM20.6 11.8L20.4 11.8 20.4 12.1 19.8 12.1 19.5 12.7 19.2 12.7 19.2 13 18.9 13 18.9 13.3 18.6 13.3 18.6 15.3 19.2 15.6 19.2 15.9 19.5 15.9 19.5 16.2 19.8 16.2 19.8 16.5 20.4 16.5 20.6 17 20.9 17 20.9 17.3 20.6 17.3 20.6 17.9 19.2 17.9 19.2 17 19.5 17 19.5 16.7 17.7 16.7 17.7 17.3 17.4 17.3 17.4 18.5 17.2 18.5 17.2 19.1 17.4 19.1 17.4 19.4 18.3 19.4 18.3 19.7 20.9 19.7 20.9 19.4 21.8 19.4 22.1 18.8 22.4 18.8 22.4 18.5 22.7 18.5 22.7 17.9 23 17.9 23 16.2 22.7 16.2 22.7 15.6 22.4 15.6 22.4 15.3 21.8 15.3 21.5 14.7 20.9 14.7 20.9 14.4 20.6 14.4 20.6 13.8 20.9 13.8 20.9 13.5 22.1 13.5 21.8 14.1 23.6 14.1 23.6 13.8 23.9 13.8 23.9 12.7 24.1 12.7 24.1 12.4 23.9 12.4 23.9 12.1 23.3 12.1 23.3 11.8ZM25 11.8L24.7 11.8 24.7 12.4 24.4 12.4 24.4 13.5 24.7 13.5 24.7 14.4 24.4 14.4 24.4 15.6 24.1 15.6 24.1 16.5 23.9 16.5 23.9 18.8 24.4 19.1 24.4 19.4 25 19.4 25 19.7 27.6 19.7 27.6 19.4 28.8 19.1 29.1 18.5 29.4 18.5 29.4 17.9 29.7 17.9 29.7 16.7 30 16.7 30 15.6 30.3 15.6 30.3 14.7 30.6 14.7 30.6 13.8 30.8 13.8 30.8 13.5 31.4 13.5 31.4 12.4 31.7 12.4 31.7 11.8 29.1 11.8 29.1 12.1 28.8 12.1 28.8 13.3 28.5 13.3 28.5 14.1 28.2 14.1 28.2 15.3 27.9 15.3 27.9 16.2 27.6 16.2 27.6 17.3 27.1 17.6 27.1 17.9 26.2 17.9 25.9 17.3 26.2 17.3 26.2 16.2 26.5 16.2 26.5 15.3 26.8 15.3 27.1 13 27.4 13 27.4 11.8ZM14.5 13.5L15.1 13.5 15.4 14.1 15.7 14.1 15.7 15 15.4 15 15.4 16.2 15.1 16.2 15.1 16.7 14.8 16.7 14.8 17.3 14.5 17.3 14.5 17.6 13.4 17.9 13.4 17.3 13.7 17.3 13.7 16.5 13.9 16.5 13.9 15.3 14.2 15.3 14.2 14.1 14.5 14.1ZM37.3 15L36.7 15.3 36.7 15.9 37.3 15.9 37.5 15.3 38.1 15.3 38.1 15ZM42.8 16.2L42.5 16.2 42.5 16.5 41.9 16.5 41.9 17 41.6 17 41.6 17.3 40.5 17.3 40.5 18.5 40.2 18.5 40.2 19.1 40.8 19.4 40.8 19.7 40.5 19.7 40.5 20.5 41 20.8 41 21.1 41.3 21.1 41.3 21.7 41.6 21.7 41.6 22 43.4 22 43.7 21.4 44 21.4 44 21.1 45.1 20.8 45.1 20.2 45.4 20.2 45.4 18.5 45.1 18.5 45.1 17.3 44.5 17 44.5 16.7 43.7 16.7 43.7 16.5 43.1 16.5 43.1 16.2ZM41.6 17.9L42.5 17.9 42.5 18.2 41.6 18.2ZM42.8 18.2L43.7 18.2 43.7 18.5 42.8 18.5ZM42.8 19.4L43.1 19.4 43.1 19.7 43.7 19.7 43.7 20 43.1 20ZM41 20L41.6 20.2 41.6 20.5 41.9 20.5 41.9 20.8 42.2 20.8 42.2 21.1 43.1 21.1 43.1 21.4 42.2 21.4 41.9 20.8 41.6 20.8 41.6 20.5 41.3 20.5 41.3 20.2 41 20.2ZM32.3 22.9L34.3 22.9 34.3 23.7 34.1 23.7 34.1 23.5 33.5 23.5 33.5 23.7 33.2 23.7 33.2 23.2 32.6 23.2 32.6 23.7 32.3 23.7Z"],["#00573d","M24.1 4.8L26.2 4.8 26.2 5.1 27.4 5.1 27.4 5.4 27.9 5.4 27.9 5.7 28.5 5.7 28.5 6 29.1 6 29.1 6.3 29.7 6.3 30 6.8 30.3 6.8 30.3 7.1 30.8 7.1 31.1 7.7 31.4 7.7 31.4 8.3 31.7 8.3 31.7 8 32.3 8 32.6 7.4 33.5 7.4 33.5 7.1 32.6 7.1 32.6 6.8 32.9 6.8 32.9 6.5 34.1 6.5 34.1 6.3 35.5 6.3 35.5 6.5 36.4 6.5 36.1 6 37.3 6 37.3 6.3 37.8 6.3 37.8 6.5 38.4 6.5 38.7 7.1 39 7.1 39 7.4 39.3 7.4 39.6 8.6 39.9 8.6 39.9 9.5 40.5 9.8 40.5 10.3 41 10.6 41 10.9 41.3 10.9 41.3 11.2 41.6 11.2 41.3 11.8 40.8 11.8 40.8 12.1 41 12.1 41 12.7 41.6 13 41.6 13.3 40.8 13.3 41 14.4 40.2 14.4 40.2 15.3 39.9 15.3 39.9 16.7 40.2 16.7 40.2 17.3 39.9 17.3 39.9 18.2 39.3 18.5 39.3 18.8 38.7 18.8 38.7 19.1 37.8 19.1 37.5 19.7 37.3 19.7 37.3 20 36.7 20 36.4 20.5 36.1 20.5 36.1 20.8 35.8 20.8 35.8 21.1 34.6 21.1 34.6 20.8 34.1 20.8 34.1 19.7 33.5 19.4 33.5 19.1 32.6 19.1 32.3 20.8 31.7 21.1 31.7 21.7 31.1 22 31.1 22.3 30.8 22.3 30.8 22.6 30.3 22.6 30.3 22.9 30 22.9 30 23.2 28.8 23.5 28.8 23.2 29.1 23.2 29.1 21.4 28.8 21.4 28.5 22 28.2 22 28.2 22.3 27.9 22.3 27.9 22.6 27.6 22.6 27.6 22.9 27.4 22.9 27.4 23.2 26.8 23.2 26.8 23.5 26.5 23.5 26.5 23.7 25.3 24 25.3 24.3 24.4 24.3 24.4 24.6 23.6 24.6 23.6 24.9 22.4 24.9 22.4 25.2 22.1 25.2 22.1 24.3 22.4 24.3 22.4 22.9 22.1 22.9 22.1 22 21.5 21.7 21.5 21.4 21.2 21.4 21.2 21.1 20.9 21.1 20.9 20.8 20.6 20.8 20.6 20.5 20.1 20.5 20.1 20.2 20.6 20.2 20.6 20 21.5 20 21.5 19.7 22.1 19.7 22.4 19.1 22.7 19.1 22.7 18.8 23 18.8 23 18.5 23.6 18.5 23.6 19.1 24.1 19.4 24.1 19.7 24.4 19.7 24.4 20 25.3 20 25.3 20.2 27.4 20.2 27.4 20 28.2 20 28.2 19.7 28.8 19.7 29.1 19.1 29.4 19.1 29.4 18.8 29.7 18.8 30 17.6 30.3 17.6 30.3 16.5 30.6 16.5 30.6 15.3 30.8 15.3 30.8 14.4 31.4 14.1 31.4 13.8 31.7 13.8 31.7 13.3 32 13.3 32 12.1 32.3 12.1 32.3 11.5 24.4 11.5 24.4 11.8 23.9 11.8 23.9 11.5 23 11.5 23 11.2 20.6 11.2 20.6 11.5 19.8 11.5 19.5 12.1 18.9 12.1 18.9 12.4 18.6 12.4 18.6 13 18 13.3 18 12.7 17.4 12.4 17.4 12.1 17.2 12.1 17.2 11.8 16.9 11.8 16.9 11.5 13.4 11.5 13.4 11.2 12.5 11.2 12.5 11.5 11.9 11.5 11.9 11.2 10.2 11.2 10.2 11.5 9.9 11.5 9.9 11.2 9.3 11.2 9.3 10.9 9 10.9 9 10.3 10.7 10.3 10.7 10 12.2 10 12.2 9.8 13.1 9.8 13.1 9.5 13.7 9.5 13.7 9.2 14.2 9.2 14.2 8.9 14.8 8.9 15.1 8.3 15.7 8.3 15.7 7.7 15.4 7.7 15.4 8 14.2 8 14.2 7.7 14.5 7.7 14.5 7.4 15.1 7.4 15.4 6.8 16.3 6.8 16.6 6.3 18.3 6 18.3 5.7 19.5 5.7 19.5 5.4 23.9 5.4 23.9 5.7 24.7 5.7 24.4 5.1 24.1 5.1ZM20.9 7.1L20.6 7.1 20.6 7.4 19.5 7.4 19.5 7.7 18.6 7.7 18.6 8 18 8 18 8.3 17.4 8.3 17.4 8.6 16.9 8.6 16.9 8.9 16.3 8.9 16 9.5 16.9 9.5 16.9 9.2 17.4 9.2 17.4 8.9 18.6 8.9 18.6 8.6 20.1 8.6 20.1 8.3 23.3 8.3 23.3 8.6 24.1 8.6 24.1 8.3 24.7 8.3 25 7.7 25.3 7.7 25.3 7.4 24.7 7.4 24.7 7.1ZM35.2 7.7L34.6 8 34.6 8.3 34.1 8.3 33.8 9.5 33.5 9.5 33.5 10.3 33.8 10.3 33.8 10.9 34.1 10.9 34.1 10.3 34.6 10 34.6 11.2 34.9 11.2 34.9 11.5 36.1 11.5 36.1 10.6 35.8 10.6 35.8 10 35.5 10 35.5 9.5 35.8 9.5 35.8 8.9 36.1 8.9 36.1 8.6 36.7 8.6 36.7 8.3 37.5 8.3 37.5 7.7ZM37.3 8.9L36.7 9.2 36.7 9.5 36.4 9.5 36.4 10.3 37 10.6 37 11.2 36.7 11.2 36.7 11.8 36.1 12.1 36.1 12.4 34.1 12.4 34.1 12.1 33.5 12.1 33.5 12.7 32.9 12.7 32.9 13 33.2 13 33.2 13.5 33.5 13.5 33.5 14.7 32.9 15 32.9 15.3 33.5 15.3 33.5 15 34.9 15 34.6 15.6 34.1 15.6 34.1 15.9 33.8 15.9 33.8 16.5 34.1 16.5 34.1 16.2 34.9 16.2 34.9 15.9 35.2 15.9 35.2 16.5 34.6 16.5 34.6 17 34.3 17 34.3 18.5 34.9 18.8 34.9 19.4 35.2 19.4 35.2 19.7 35.8 19.4 35.8 18.8 36.1 18.8 36.1 19.1 37 19.1 37 18.2 36.4 17.9 36.4 17.6 35.5 17.6 35.5 17 35.8 17 35.8 16.7 37 17 37.3 18.2 38.4 18.2 38.4 17.9 38.7 17.9 38.7 17.3 37.8 17.3 37.8 17 37.5 17 37.5 15.9 38.1 15.6 38.4 16.2 38.7 16.2 38.7 16.5 39 16.5 39 15.6 39.3 15.6 39.3 13.8 40.2 13.8 39.9 13.3 39.6 13.3 39.6 12.7 39.3 12.7 39.3 12.1 39.9 12.1 39.9 11.8 39.6 11.8 39.6 11.2 39 10.9 39 10.6 38.7 10.6 38.7 10.3 38.4 10.3 38.4 9.2ZM15.7 9.5L15.1 9.8 15.1 10 15.7 10 15.7 9.8 16 9.8 16 9.5ZM37.3 11.5L37.8 11.5 37.8 11.8 38.1 11.8 38.1 12.4 38.7 12.7 38.7 13 38.4 13 38.4 13.5 38.7 13.5 38.7 14.4 38.4 14.4 38.4 14.1 37.8 14.1 37.5 13.5 37 13.8 37 13.5 36.7 13.5 36.7 12.4 37.3 12.1ZM4.9 11.8L7.2 11.8 7.2 12.4 7.5 12.4 7.5 13.5 7.8 13.5 7.8 14.7 8.4 15 8.4 13.8 8.7 13.8 8.7 12.7 9 12.7 9 11.8 11.6 11.8 11.6 13 11.3 13 11.3 13.5 10.7 13.5 10.7 14.1 10.5 14.1 10.5 15 10.2 15 10.2 16.2 9.9 16.2 9.9 17 9.6 17 9.6 18.2 9.3 18.2 9.3 19.4 9 19.4 9 19.7 7.5 19.7 7.5 19.4 7.2 19.4 7.2 18.5 7 18.5 7 17.3 6.7 17.3 6.7 16.2 6.4 16.2 6.4 16.7 6.1 16.7 6.1 17.6 5.8 17.6 5.8 18.8 5.5 18.8 5.5 19.7 2.9 19.7 3.2 17.9 3.7 17.9 3.7 17.6 4 17.6 4 16.5 4.3 16.5 4.3 15.6 4.6 15.6 4.6 14.4 4.9 14.4 4.9 13.5 4.6 13.5 4.6 12.4 4.9 12.4ZM12.2 11.8L16 11.8 16 12.1 16.9 12.1 17.2 12.7 17.4 12.7 17.4 13 17.7 13 17.7 15.9 17.4 15.9 17.4 16.7 17.2 16.7 17.2 17.3 16.9 17.3 16.9 17.9 16.3 18.2 16.3 18.8 15.1 19.1 15.1 19.4 14.2 19.4 14.2 19.7 10.2 19.7 10.5 17.9 11.3 17.9 11.3 16.7 11.6 16.7 11.6 15.9 11.9 15.9 12.2 13.5 11.9 13.5 11.9 12.7 12.2 12.7ZM20.4 11.8L23.3 11.8 23.3 12.1 23.9 12.1 23.9 12.4 24.1 12.4 24.1 12.7 23.9 12.7 23.9 13.8 23.6 13.8 23.6 14.1 21.8 14.1 22.1 13.5 20.9 13.5 20.9 13.8 20.6 13.8 20.6 14.4 20.9 14.4 20.9 14.7 21.5 14.7 21.8 15.3 22.4 15.3 22.4 15.6 22.7 15.6 22.7 16.2 23 16.2 23 17.9 22.7 17.9 22.7 18.5 22.1 18.8 22.1 19.1 21.8 19.1 21.8 19.4 20.9 19.4 20.9 19.7 18.3 19.7 18.3 19.4 17.4 19.4 17.4 19.1 17.2 19.1 17.7 16.7 19.5 16.7 19.5 17 19.2 17 19.2 17.9 20.6 17.9 20.6 17.3 20.9 17.3 20.6 16.7 20.4 16.7 20.4 16.5 19.8 16.5 19.5 15.9 19.2 15.9 19.2 15.6 18.9 15.6 18.9 15.3 18.6 15.3 18.6 13.3 19.2 13 19.2 12.7 19.5 12.7 19.5 12.4 19.8 12.4 19.8 12.1 20.4 12.1ZM24.7 11.8L27.4 11.8 27.1 14.1 26.8 14.1 26.8 15.3 26.5 15.3 26.5 16.2 26.2 16.2 26.2 17.3 25.9 17.3 26.2 17.9 27.1 17.9 27.4 17.3 27.6 17.3 27.6 16.2 27.9 16.2 27.9 15.3 28.2 15.3 28.2 14.1 28.5 14.1 28.5 13.3 28.8 13.3 28.8 12.1 29.1 12.1 29.1 11.8 31.7 11.8 31.7 12.4 31.4 12.4 31.4 13.5 30.8 13.5 30.8 13.8 30.6 13.8 30.6 14.7 30.3 14.7 30.3 15.6 30 15.6 30 16.7 29.7 16.7 29.7 17.9 29.4 17.9 29.4 18.5 28.8 18.8 28.8 19.1 28.2 19.1 28.2 19.4 27.6 19.4 27.6 19.7 25 19.7 25 19.4 24.4 19.4 24.1 18.8 23.9 18.8 23.9 16.5 24.1 16.5 24.1 15.6 24.4 15.6 24.4 14.4 24.7 14.4 24.7 13.5 24.4 13.5 24.4 12.4 24.7 12.4ZM14.8 13.5L14.5 13.5 14.5 14.1 14.2 14.1 14.2 15.3 13.9 15.3 13.9 16.5 13.7 16.5 13.7 17.3 13.4 17.3 13.4 17.9 14.5 17.6 14.5 17.3 14.8 17.3 14.8 16.7 15.1 16.7 15.1 16.2 15.4 16.2 15.4 15 15.7 15 15.7 14.1 15.1 13.8 15.1 13.5ZM37 15L38.1 15 38.1 15.3 37.5 15.3 37.3 15.9 36.7 15.9 36.7 15.3 37 15.3ZM42.5 16.2L43.7 16.5 43.7 16.7 44.5 16.7 44.8 17.3 45.1 17.3 45.1 18.5 45.4 18.5 45.4 20.2 45.1 20.2 45.1 20.8 44 21.1 43.7 21.7 43.4 21.7 43.4 22 41.6 22 41.6 21.7 41.3 21.7 41.3 21.1 40.8 20.8 40.8 20.5 40.5 20.5 40.5 19.7 40.8 19.7 40.8 19.4 40.2 19.1 40.2 18.8 40.8 18.8 40.8 19.1 41.3 19.1 41.3 19.4 41.9 19.4 41.9 19.7 42.5 19.7 42.5 20 42.8 20 42.8 20.5 42.2 20.5 42.2 20.2 41.6 20.2 41.3 19.7 41 19.7 41 20.2 41.6 20.5 41.6 20.8 41.9 20.8 41.9 21.1 42.2 21.1 42.2 21.4 43.1 21.4 43.4 20.8 44 20.8 44.3 20.2 44.5 20.2 44.5 20 44.8 20 44.8 18.8 44.5 18.8 44.5 17.6 44.3 17.6 44.3 17.3 43.1 17.3 43.1 17 42.2 17 42.2 17.6 43.7 17.6 43.7 18.2 42.5 18.2 42.5 17.9 41 17.9 41 17.6 40.5 17.6 40.5 17.3 41.6 17.3 41.6 17 41.9 17 41.9 16.5 42.5 16.5ZM40.5 17.9L40.8 17.9 40.8 18.2 41.6 18.2 41.6 18.5 42.5 18.5 42.5 18.8 43.1 18.8 43.1 19.1 44 19.1 44 19.4 44.3 19.4 44.3 20 43.1 19.7 43.1 19.4 42.5 19.4 42.5 19.1 41.9 19.1 41.9 18.8 41 18.8 41 18.5 40.5 18.5Z"],["#ffffff","M20.6 7.1L24.7 7.1 24.7 7.4 25.3 7.4 25.3 7.7 24.7 8 24.7 8.3 23.6 8.6 23.6 8.3 19.8 8.3 19.8 8.6 18.6 8.6 18.6 8.9 17.4 8.9 17.4 9.2 16.9 9.2 16.9 9.5 16 9.5 16 9.8 15.4 9.8 15.4 10 15.1 10 15.4 9.5 16 9.5 16 9.2 16.3 9.2 16.3 8.9 17.4 8.6 17.4 8.3 18 8.3 18 8 18.6 8 18.6 7.7 19.5 7.7 19.5 7.4 20.6 7.4ZM34.9 7.7L37.5 7.7 37.5 8.3 36.7 8.3 36.7 8.6 36.1 8.6 36.1 8.9 35.8 8.9 35.8 9.5 35.5 9.5 35.8 10.6 36.1 10.6 36.1 11.5 34.9 11.5 34.9 11.2 34.6 11.2 34.6 10 34.1 10.3 34.1 10.9 33.8 10.9 33.8 10.3 33.5 10.3 33.5 9.5 33.8 9.5 33.8 8.9 34.1 8.9 34.1 8.3 34.6 8.3ZM37.3 13.5L37.8 13.8 37.8 14.1 37.3 14.1ZM42.2 17L43.1 17 43.1 17.3 44.3 17.3 44.3 17.6 44.5 17.6 44.8 20 44.3 20.2 44.3 20.5 44 20.5 44 20.8 43.4 20.8 43.4 21.1 42.2 21.1 41.9 20.5 41.6 20.5 41.6 20.2 42.8 20.5 42.8 20 42.5 20 42.5 19.7 41.9 19.7 41.9 19.4 41.3 19.4 41.3 19.1 40.8 19.1 40.8 18.8 40.2 18.8 40.2 18.5 41 18.5 41 18.8 41.6 18.8 41.6 19.1 42.2 19.1 42.2 19.4 42.8 19.4 43.1 20 44.3 20 44.3 19.4 44 19.4 44 19.1 43.1 19.1 43.1 18.8 42.5 18.8 42.5 18.5 41.6 18.5 41.6 18.2 42.8 18.2 42.8 18.5 43.7 18.5 43.7 17.6 42.2 17.6ZM40.5 17.6L40.8 17.6 40.8 17.9 41.6 17.9 41.6 18.2 40.8 18.2Z"]],
    },
  };
  // Big Companies spot marks. Inert vector paths only; see COMPANY-BRAND-SOURCES.md.
  const companyMarks = {
    3: ["Domino's",[-11.668,-11.668,356.557,356.567],[["#fff","M208.51,5.92l-98.11,98.11-6.36,6.36L5.92,208.51c-7.9,7.9-7.9,20.74,0,28.64l90.16,90.16c7.9,7.9,20.74,7.9,28.64,0l98.11-98.11,6.36-6.36,98.11-98.11c7.9-7.9,7.9-20.74,0-28.64L237.15,5.92c-7.9-7.9-20.74-7.9-28.64,0Z"],["#e31837","M214.87,12.29l-98.11,98.11,106.07,106.07,98.11-98.11c4.39-4.39,4.39-11.52,0-15.91L230.78,12.29c-4.39-4.39-11.52-4.39-15.91,0ZM249.06,110.39c0,7.24-2.94,13.8-7.7,18.53-4.75,4.75-11.29,7.7-18.53,7.7-7.24,0-13.8-2.98-18.53-7.7s-7.7-11.29-7.7-18.53c0-7.24,2.94-13.77,7.67-18.53,4.75-4.75,11.29-7.7,18.56-7.7s13.77,2.94,18.53,7.7,7.7,11.29,7.7,18.53Z"],["#0090e2","M12.29,214.87c-4.39,4.39-4.39,11.52,0,15.91l90.16,90.16c4.39,4.39,11.52,4.39,15.91,0l98.11-98.11-106.07-106.07L12.29,214.87ZM99.48,222.82c0,7.24-2.94,13.8-7.7,18.53-4.75,4.75-11.29,7.7-18.53,7.7-7.24,0-13.8-2.98-18.53-7.7-4.75-4.75-7.7-11.29-7.7-18.53,0-7.24,2.94-13.77,7.67-18.53,4.75-4.75,11.29-7.7,18.56-7.7,7.24,0,13.77,2.94,18.53,7.7,4.72,4.72,7.7,11.29,7.7,18.53ZM173.76,222.77c0,7.24-2.94,13.8-7.7,18.53-4.75,4.75-11.29,7.7-18.53,7.7-7.24,0-13.8-2.98-18.53-7.7s-7.7-11.29-7.7-18.53c0-7.24,2.94-13.77,7.67-18.53,4.75-4.75,11.29-7.7,18.56-7.7,7.24,0,13.77,2.94,18.53,7.7,4.72,4.72,7.7,11.29,7.7,18.53Z"]]],
    5: ["FedEx",[-3.33,-2.874,77.039,27.097],[["#ff5900","M 59.14,7.418 L 62.118,10.7 L 64.985,7.418 L 71.107,7.418 L 65.124,14.146 L 71.189,20.929 L 64.82,20.929 L 61.87,17.621 L 58.947,20.929 L 52.797,20.929 L 58.809,14.174 L 52.797,7.418 L 59.14,7.418"],["#ff5900","M 52.797,7.418 L 52.797,11.983 L 45.988,11.983 L 45.988,16.172 L 52.797,16.172 L 52.797,20.929 L 40.984,20.929 L 40.984,-0.354 L 52.797,-0.354 L 52.797,4.39 L 45.988,4.39 L 45.988,7.418 L 52.797,7.418"],["#2a007c","M 36.001,-0.354 L 36.001,8.356 L 35.946,8.356 C 34.842,7.088 33.464,6.647 31.865,6.647 C 28.589,6.647 26.121,8.875 25.255,11.819 C 24.266,8.575 21.718,6.586 17.94,6.586 C 14.872,6.586 12.449,7.963 11.185,10.207 L 11.185,7.418 L 4.843,7.418 L 4.843,4.39 L 11.764,4.39 L 11.764,-0.354 L -0.81,-0.354 L -0.81,20.929 L 4.843,20.929 L 4.843,11.983 L 10.478,11.983 C 10.31,12.64 10.22,13.344 10.22,14.087 C 10.22,18.526 13.612,21.642 17.94,21.642 C 21.58,21.642 23.979,19.933 25.247,16.818 L 20.402,16.818 C 19.747,17.755 19.25,18.032 17.94,18.032 C 16.421,18.032 15.111,16.707 15.111,15.136 L 24.976,15.136 C 25.404,18.662 28.151,21.703 31.92,21.703 C 33.546,21.703 35.035,20.903 35.945,19.553 L 36,19.553 L 36,20.931 L 40.983,20.931 L 40.983,-0.354 L 36.001,-0.354 M 15.269,12.046 C 15.583,10.694 16.632,9.811 17.941,9.811 C 19.382,9.811 20.377,10.667 20.639,12.046 C 20.749,12.046 15.269,12.046 15.269,12.046 M 32.976,17.689 C 31.139,17.689 29.997,15.977 29.997,14.19 C 29.997,12.28 30.99,10.443 32.976,10.443 C 35.035,10.443 35.855,12.28 35.855,14.19 C 35.855,16.001 34.986,17.689 32.976,17.689"]]],
    6: ["Chipotle",[-0.54,-0.54,47.08,47.08],[["#A81612","M23 1a22 22 0 1 1 0 44 22 22 0 1 1 0-44"],["#572C1E","M23 5a18 18 0 1 1 0 36 18 18 0 1 1 0-36"],["#F7E6CA","M23 6.4a16.6 16.6 0 1 1 0 33.2 16.6 16.6 0 1 1 0-33.2m0 1.5a15.1 15.1 0 1 0 0 30.2 15.1 15.1 0 1 0 0-30.2","evenodd"],["#fff8e8","M29.3 11.5c-.4 1.9-.7 3.2-2.4 5.1 3.1.6 4.7 2.9 4.2 5.5-.4 2.4-2.3 5-4.8 6.5-3 1.9-6.2 2.1-8.9 3.6-1.7 1-3.2 2.1-4.4 2.1 2.2-2.8 3.2-5 4.6-8 1.2-2.7 2.3-6.8 5.2-8.5.8-.5 1.6-.7 2.2-.8 1.9-1.8 2.4-3.5 2.6-5.4z M22.3 22.3c-1.2 1.6-2 4.3-3.1 5.8 3.7-1.3 7.1-2.8 7.6-5.7.2-1-.3-1.6-.9-1.8-1.1-.3-2.6.6-3.6 1.7z","evenodd"]]],
    11: ["Uber",[-32.442,-32.442,991.788,386.66],[["#000000","M53.328 229.809c3.917 10.395 9.34 19.283 16.27 26.664 6.93 7.382 15.14 13.031 24.63 16.948 9.491 3.917 19.81 5.875 30.958 5.875 10.847 0 21.015-2.034 30.506-6.102s17.776-9.792 24.856-17.173c7.08-7.382 12.579-16.194 16.496-26.438s5.875-21.692 5.875-34.347V0h47.453v316.354h-47.001v-29.376c-10.545 11.147-22.974 19.734-37.285 25.761-14.312 6.025-29.752 9.038-46.323 9.038-16.873 0-32.615-2.938-47.228-8.813-14.612-5.875-27.267-14.235-37.962-25.082S15.441 264.006 9.265 248.79C3.088 233.575 0 216.628 0 197.947V0h47.453v195.236c0 12.655 1.958 24.178 5.875 34.573zM332.168 0v115.243c10.545-10.545 22.748-18.905 36.607-25.082s28.924-9.265 45.193-9.265c16.873 0 32.689 3.163 47.453 9.49 14.763 6.327 27.567 14.914 38.414 25.761s19.434 23.651 25.761 38.414c6.327 14.764 9.49 30.431 9.49 47.002 0 16.57-3.163 32.162-9.49 46.774-6.327 14.613-14.914 27.343-25.761 38.188-10.847 10.847-23.651 19.434-38.414 25.761-14.764 6.327-30.581 9.49-47.453 9.49-16.27 0-31.409-3.088-45.419-9.265-14.01-6.176-26.288-14.537-36.833-25.082v28.924h-45.193V0zm5.197 232.746c4.067 9.642 9.717 18.078 16.948 25.309s15.667 12.956 25.308 17.174c9.642 4.218 20.036 6.327 31.184 6.327 10.847 0 21.09-2.109 30.731-6.327s18.001-9.942 25.083-17.174c7.08-7.23 12.729-15.667 16.947-25.309 4.218-9.641 6.327-20.035 6.327-31.183s-2.109-21.618-6.327-31.41-9.867-18.303-16.947-25.534c-7.081-7.23-15.441-12.88-25.083-16.947s-19.885-6.102-30.731-6.102-21.09 2.034-30.731 6.102-18.077 9.717-25.309 16.947c-7.23 7.231-12.955 15.742-17.173 25.534s-6.327 20.262-6.327 31.41c-.001 11.148 2.033 21.542 6.1 31.183zm223.477-77.732c6.025-14.462 14.312-27.191 24.856-38.188s23.049-19.659 37.511-25.986 30.129-9.49 47.001-9.49c16.571 0 31.937 3.013 46.098 9.038 14.16 6.026 26.362 14.387 36.606 25.083 10.244 10.695 18.229 23.35 23.952 37.962 5.725 14.613 8.587 30.506 8.587 47.68v14.914H597.901c1.507 9.34 4.52 18.002 9.039 25.985 4.52 7.984 10.168 14.914 16.947 20.789 6.779 5.876 14.462 10.471 23.049 13.784 8.587 3.314 17.7 4.972 27.342 4.972 27.418 0 49.563-11.299 66.435-33.896l32.991 24.404c-11.449 15.366-25.609 27.418-42.481 36.155-16.873 8.737-35.854 13.106-56.944 13.106-17.174 0-33.217-3.014-48.131-9.039s-27.869-14.462-38.866-25.309-19.659-23.576-25.986-38.188-9.491-30.506-9.491-47.679c-.002-16.269 3.012-31.635 9.037-46.097zm63.497-17.852c-12.805 10.696-21.316 24.932-25.534 42.708h140.552c-3.917-17.776-12.278-32.012-25.083-42.708-12.805-10.695-27.794-16.043-44.967-16.043-17.174 0-32.163 5.348-44.968 16.043zm246.527 5.197c-9.641 10.545-14.462 24.856-14.462 42.934v131.062h-45.646V85.868h45.193v28.472c5.725-9.34 13.182-16.722 22.371-22.145 9.189-5.424 20.111-8.136 32.766-8.136h15.817v42.482h-18.981c-15.064.001-27.417 5.273-37.058 15.818z"]]],
    12: ["Verizon",[1.16,-0.84,21.68,25.68],[["#E50022","M2 12h3.72l3.46 7.34L18.3 0H22L10.674 24H7.662Z"],["#FFCE4C","M2 12h1.8l4.8 10.6-1 1.4z"]]],
    13: ["Starbucks",[-0.84,-0.75,25.68,25.5],[["#006241","M13.2072 5.2801c-.1052-.0188-.6126-.104-1.2072-.104s-1.102.0848-1.2072.104c-.0605.0108-.0837-.0484-.0377-.0828.0417-.0308 1.2445-.9463 1.2445-.9463l1.244.9463c.0469.0344.024.0936-.0364.0828zm-2.0783 5.9446s-.0636.0228-.0804.0788c.252.1937.4257.6343.9515.6343s.6995-.4406.9511-.6343c-.0164-.0564-.08-.0788-.08-.0788s-.3293.0776-.8711.0776c-.5418 0-.8711-.0776-.8711-.0776zM12 10.4832c-.146 0-.178-.0552-.2777-.0548-.0948.0004-.2789.076-.319.1453a.1542.1542 0 00.0413.0948c.2129.032.309.1505.5558.1505.2469 0 .3425-.1185.5558-.1505a.1579.1579 0 00.0412-.0948c-.0396-.0692-.224-.1445-.3193-.1453-.1-.0008-.1324.0548-.2781.0548zm11.9868 2.27a11.964 11.964 0 01-.076.8528c-1.359.2249-1.8447-.986-3.2368-.9252.0832.2954.1508.5963.2029.9036 1.148-.0008 1.6105 1.0724 2.8878.9143-.0672.3281-.148.6519-.2413.9708-1.01.0992-1.3657-.9044-2.5345-.8767.0096.1664.0148.3345.0148.5041l-.0048.2805 2.2696.866a12.04 12.04 0 01-.3965.9479c-.6823-.0376-.9175-.9127-1.9555-.8431a9.0882 9.0882 0 01-.118.665c.9015-.0632 1.0955.7667 1.7414.834a12.2317 12.2317 0 01-.5302.8767c-.3826-.205-.7143-.8231-1.4398-.8612a8.6035 8.6035 0 00.195-.6994c-.6435 0-1.3794-.2509-1.9964-.8127.2-1.1388-1.5674-2.2984-1.5674-3.1324 0-.9059.4582-1.4073.4582-2.6285 0-.9063-.4402-1.8895-1.104-2.5614a2.2175 2.2175 0 00-.4114-.3309c.6098.7547 1.078 1.6494 1.078 2.6858 0 1.15-.535 1.757-.535 2.8186 0 1.0612 1.5526 1.9796 1.5526 3.074 0 .4305-.1377.851-.5914 1.677.697.6962 1.605 1.076 2.1908 1.076.19 0 .292-.058.3601-.2073a9.0925 9.0925 0 00.1665-.391c.631.0245.9199.5979 1.2692.8268-.1916.2573-.393.5057-.6038.7462-.234-.2593-.5486-.6954-1.0092-.8167a9.2087 9.2087 0 01-.2613.473c.3966.108.6679.5082.878.7715a12.1305 12.1305 0 01-.7075.6754c-.1532-.2384-.3917-.541-.659-.7042a8.3639 8.3639 0 01-.3077.391c.2272.154.4277.4313.5586.6574-.2833.2272-.5763.443-.8796.6446-.1496-1.2192-1.8138-2.0548-1.3653-3.4693-.1472.2493-.3229.561-.3229.9364 0 1.024 1.0908 1.8366 1.1776 2.8542-.226.1353-.4573.2625-.693.383-.0392-1.1185-1.194-2.3425-1.194-3.2604 0-1.0248 1.342-2.054 1.342-3.2636 0-1.2105-1.5485-2.0484-1.5485-3.1112 0-1.062.6586-1.673.6586-3.0343 0-.9972-.4738-2.0063-1.2056-2.651-.1297-.1144-.2573-.2052-.4106-.2849.6903.828 1.0904 1.579 1.0904 2.7186 0 1.2801-.7546 1.9908-.7546 3.244 0 1.2537 1.5197 1.9507 1.5197 3.1192 0 1.1684-1.4145 2.1532-1.4145 3.3536 0 1.092 1.2468 2.182 1.2653 3.4777a11.7704 11.7704 0 01-.8327.3257c.1584-1.3089-1.245-2.659-1.245-3.727 0-1.1676 1.4674-2.1712 1.4674-3.43 0-1.2597-1.4917-1.8451-1.4917-3.138 0-1.292.9151-2.0075.9151-3.4352 0-1.1129-.5494-2.1136-1.352-2.7338l-.0509-.0385c-.0756-.056-.138.0116-.0844.078.5682.7095.8719 1.427.8719 2.4894 0 1.306-1.0512 2.3673-1.0512 3.6325 0 1.4934 1.4117 1.9203 1.4117 3.1456 0 1.2248-1.5137 2.2048-1.5137 3.5053 0 1.206 1.4325 2.5445 1.1868 3.9366a11.6645 11.6645 0 01-.8743.192c.2689-1.7334-1.1364-2.9782-1.1364-4.1122 0-1.2277 1.5677-2.322 1.5677-3.5217 0-1.1316-1.1252-1.5014-1.2732-2.659-.0204-.158-.1473-.2753-.3221-.2461-.2285.0416-.5214.192-.9816.192-.4602 0-.753-.1508-.982-.192-.1744-.0288-.3013.0884-.3217.246-.1476 1.1577-1.2736 1.527-1.2736 2.659 0 1.1997 1.5681 2.2937 1.5681 3.5218 0 1.134-1.4053 2.3788-1.1368 4.1123a12.1233 12.1233 0 01-.8743-.1921c-.2457-1.3921 1.1872-2.7306 1.1872-3.9366 0-1.3005-1.5141-2.2805-1.5141-3.5053 0-1.2253 1.412-1.6522 1.412-3.1456 0-1.2652-1.0515-2.326-1.0515-3.6325 0-1.062.3037-1.7795.8723-2.4893.0532-.0665-.0088-.134-.0848-.078l-.0504.0384c-.802.6186-1.351 1.6193-1.351 2.7322 0 1.4277.9152 2.1431.9152 3.4352 0 1.2925-1.4917 1.878-1.4917 3.138 0 1.2588 1.4673 2.2624 1.4673 3.43 0 1.0684-1.4033 2.4181-1.2445 3.727a11.8995 11.8995 0 01-.833-.3257c.0188-1.2957 1.2648-2.3861 1.2648-3.4777 0-1.2004-1.4137-2.1852-1.4137-3.3536 0-1.1685 1.519-1.8655 1.519-3.1192 0-1.2532-.7543-1.9639-.7543-3.244 0-1.1396.3997-1.8907 1.09-2.7186-.1537.0797-.281.1705-.4102.285-.7318.6446-1.2052 1.6537-1.2052 2.651 0 1.3612.6586 1.9722.6586 3.0342 0 1.0628-1.5485 1.9007-1.5485 3.1112 0 1.2096 1.342 2.2392 1.342 3.2636 0 .9183-1.1556 2.1423-1.1944 3.2604a11.8754 11.8754 0 01-.693-.383c.0872-1.0176 1.1776-1.8303 1.1776-2.8542 0-.3754-.1753-.687-.323-.9364.4486 1.4145-1.2156 2.25-1.3652 3.4693a12.1204 12.1204 0 01-.8796-.6446c.1305-.2257.331-.5034.5586-.6575a7.9134 7.9134 0 01-.3077-.391c-.2677.1633-.5066.4659-.6594.7043a12.2459 12.2459 0 01-.707-.6754c.21-.2633.4813-.6635.8779-.7715a9.0433 9.0433 0 01-.2613-.473c-.4606.1213-.7755.5574-1.0092.8167a12.141 12.141 0 01-.6038-.7462c.3493-.229.6382-.8027 1.2688-.8267.0529.1312.1085.2617.1669.3909.068.1493.1705.2073.3601.2073.5858 0 1.4934-.3798 2.1908-1.076-.4537-.826-.5914-1.2465-.5914-1.677 0-1.094 1.5526-2.0124 1.5526-3.074 0-1.0615-.535-1.6686-.535-2.8186 0-1.0364.4682-1.9311 1.078-2.6858a2.2175 2.2175 0 00-.4114.331c-.6638.6722-1.104 1.655-1.104 2.5613 0 1.2212.4586 1.7226.4586 2.6285 0 .834-1.7679 1.9936-1.5678 3.1324-.617.5618-1.3529.8127-1.9967.8127a9.305 9.305 0 00.1949.6994c-.7251.0385-1.0568.6567-1.4398.8612a12.0872 12.0872 0 01-.5302-.8768c.6455-.0672.84-.897 1.7419-.8339a9.1275 9.1275 0 01-.1185-.665c-1.038-.0696-1.2732.8059-1.9555.8431a12.04 12.04 0 01-.3965-.948l2.27-.8659-.0048-.2805c0-.1696.0052-.3377.0144-.5041-1.1688-.0273-1.5246.976-2.5345.8767a12.106 12.106 0 01-.241-.9708c1.2766.158 1.7395-.9151 2.888-.9143a8.7482 8.7482 0 01.2024-.9036c-1.392-.0604-1.8779 1.1505-3.2364.9252a11.7352 11.7352 0 01-.076-.8527c1.5794.1764 2.1716-1.122 3.6097-.9632a8.4303 8.4303 0 01.471-.9963c-1.803-.317-2.4153 1.1908-4.0935.9591C.1813 5.2805 5.4844.0898 12 .0898S23.8187 5.2805 24 11.753c-1.6786.2317-2.2908-1.2757-4.0935-.9591.1773.32.335.6526.471.9963 1.4373-.1592 2.0295 1.1396 3.6093.9632zm-17.147-5.035c-.884-.3613-1.954-.278-2.868.309-.1416-.8504-.603-1.6058-1.26-2.0616-.0908-.0628-.1853-.0032-.1769.102.1389 1.7967-.9115 3.3569-2.2032 4.7282 1.3313.4001 2.4645-1.3141 4.1912-.7159a9.0364 9.0364 0 012.3168-2.3617zM12 6.6314c-1.1144 0-2.048.6303-2.2924 1.4446-.0188.0624.0068.1028.0788.0704.2005-.09.4285-.1333.6762-.1333.4546 0 .8551.1669 1.092.4574.1049.3457.1137.8463-.0048 1.132-.1872-.042-.2545-.1868-.4373-.1868-.1829 0-.3245.1284-.6347.1284-.3097 0-.346-.1465-.5498-.1465-.2396 0-.2837.247-.2837.5254 0 1.2417 1.1413 2.9503 2.3553 2.9503 1.2136 0 2.3549-1.7086 2.3549-2.9503 0-.2785-.0573-.517-.3077-.5494-.1249.09-.2397.1705-.5254.1705-.3102 0-.3958-.1284-.5783-.1284-.2204 0-.1984.465-.4601.491-.1745-.4194-.1829-.9572-.038-1.4362.2373-.2905.6374-.4574 1.092-.4574.2477 0 .4773.0437.6758.1333.0724.0324.0976-.0084.0788-.0704-.244-.8143-1.1772-1.4446-2.2916-1.4446zm1.7743 1.7815c-.2673 0-.5807.082-.7775.3013-.0204.0596-.0204.1484.0084.2077.4845-.166.9119-.1725 1.1184.0584.11-.1.1452-.19.1452-.2945 0-.1613-.164-.273-.4945-.273zm-3.8979.5674c.2337-.234.7263-.224 1.238-.0352.0225-.2545-.4333-.5326-.8887-.5326-.3309 0-.4945.1116-.4945.2733 0 .1044.0352.1949.1452.2945zm7.6804-4.2031c-.8799.0628-1.6442.3649-2.2624.8683.2625-.7443.5958-1.3953 1.0184-2.0264-1.1204.1189-2.0572.5286-2.7406 1.2289l-.535-1.4025 1.1876-1.0488-1.5902-.1125L12 .8053l-.635 1.479-1.5902.1124 1.1876 1.0488-.5346 1.4025c-.6838-.7003-1.6206-1.11-2.7402-1.2289.4218.6315.7551 1.2825 1.0176 2.0264-.6178-.5038-1.3821-.806-2.262-.8683.5278.6786.9955 1.402 1.342 2.18.0393.0876.1233.1164.2141.0712 1.2053-.599 2.5634-.936 4.0003-.936 1.437 0 2.7946.3374 4.0007.936.0908.0452.1748.0164.2136-.0712.347-.778.8147-1.5014 1.343-2.18zm1.9211 5.3035c1.7259-.5982 2.8595 1.1156 4.1908.7159-1.2917-1.3713-2.3417-2.9315-2.2028-4.7282.0084-.1052-.0865-.1652-.1769-.102-.6574.4558-1.1188 1.2112-1.26 2.0615-.9144-.587-1.984-.6706-2.868-.3089a9.0431 9.0431 0 012.317 2.3617z"]]],
    15: ["UPS",[-1.684,-1.588,55.511,65.248],[["#301506","M 1.781,18.734 L 2.003,43.902 L 7.657,50.887 L 24.621,59.867 L 45.465,49.667 L 49.789,39.356 L 49.345,5.984 L 33.602,5.54 L 17.193,8.201 L 2.225,16.849 L 1.781,18.734","evenodd"],["#fab80a","M 26.069,0.547 C 16.188,0.547 7.569,2.46 0.45,6.232 L 0.45,36.392 C 0.45,42.738 2.834,48.045 7.344,51.742 C 11.532,55.177 24.482,60.838 26.069,61.525 C 27.574,60.87 40.678,55.122 44.8,51.742 C 49.307,48.047 51.692,42.739 51.692,36.392 L 51.692,6.232 C 44.572,2.459 35.953,0.546 26.068,0.546 L 26.069,0.547 M 40.7,6.387 C 43.647,6.425 46.54,6.607 49.337,6.867 L 49.337,36.392 C 49.337,42.066 47.278,46.649 43.305,49.921 C 39.757,52.844 29.055,57.638 26.069,58.954 C 23.043,57.62 12.315,52.765 8.83,49.922 C 4.882,46.706 2.803,42.014 2.803,36.393 L 2.803,19.141 C 14.151,8.734 27.931,6.22 40.699,6.387 L 40.7,6.387 M 26.737,20.135 C 24.306,20.135 22.344,20.678 20.729,21.72 L 20.729,50.769 L 25.188,50.769 L 25.188,41.385 C 25.633,41.516 26.279,41.639 27.194,41.639 C 32.14,41.639 34.983,37.18 34.983,30.67 C 34.983,24.172 32.056,20.135 26.737,20.135 L 26.737,20.135 M 41.973,20.135 C 39.04,20.22 35.974,22.344 35.992,25.945 C 36,28.316 36.657,30.09 40.332,32.246 C 42.293,33.397 43.084,34.156 43.117,35.554 C 43.155,37.109 42.081,38.047 40.446,38.041 C 39.023,38.029 37.323,37.24 36.184,36.226 L 36.184,40.33 C 37.58,41.162 39.322,41.713 41.082,41.713 C 45.487,41.713 47.454,38.601 47.539,35.75 C 47.623,33.151 46.905,31.184 43.18,28.996 C 41.517,28.021 40.205,27.38 40.248,25.757 C 40.292,24.174 41.607,23.617 42.869,23.629 C 44.427,23.642 45.934,24.505 46.864,25.459 L 46.864,21.584 C 46.08,20.98 44.42,20.059 41.973,20.134 L 41.973,20.135 M 5.08,20.586 L 5.08,34.598 C 5.08,39.322 7.314,41.713 11.724,41.713 C 14.453,41.713 16.739,41.081 18.441,39.924 L 18.441,20.586 L 13.992,20.586 L 13.992,37.387 C 13.507,37.719 12.788,37.932 11.883,37.932 C 9.84,37.932 9.535,36.059 9.535,34.795 L 9.535,20.586 L 5.08,20.586 L 5.08,20.586 M 26.767,23.724 C 29.353,23.724 30.425,25.789 30.425,30.783 C 30.425,35.656 29.199,38.01 26.634,38.01 C 26.03,38.01 25.506,37.86 25.187,37.74 L 25.187,24.047 C 25.548,23.867 26.162,23.725 26.767,23.725 L 26.767,23.724"]]],
    16: ["Disney",[-5.953,-5.901,304.526,249.806],[["#142657","M 226.0,217.5 C 190.6,228.3 157.2,223.3 139.0,218.5 C 138.5,225.9 137.7,229.0 136.5,230.2 C 135.1,231.79999999999998 123.5,238.39999999999998 117.1,229.0 C 114.3,224.5 112.89999999999999,216.4 112.1,209.0 C 71.1,190.4 52.099999999999994,163.0 51.49999999999999,162.0 C 50.49999999999999,161.0 41.19999999999999,151.3 50.49999999999999,139.3 C 59.19999999999999,128.5 88.0,117.60000000000001 113.79999999999998,113.30000000000001 C 114.79999999999998,91.30000000000001 117.19999999999999,74.30000000000001 120.29999999999998,66.80000000000001 C 123.99999999999999,57.80000000000001 128.7,65.80000000000001 132.89999999999998,71.80000000000001 C 136.29999999999998,76.30000000000001 138.39999999999998,95.60000000000001 138.59999999999997,111.00000000000001 C 155.39999999999998,110.20000000000002 165.59999999999997,111.40000000000002 184.29999999999995,115.00000000000001 C 208.89999999999995,119.20000000000002 225.29999999999995,131.8 223.99999999999994,146.0 C 222.79999999999995,160.0 209.99999999999994,165.8 204.99999999999994,166.2 C 199.99999999999994,166.6 191.99999999999994,162.89999999999998 191.99999999999994,162.89999999999998 C 186.39999999999995,160.29999999999998 191.49999999999994,157.89999999999998 197.99999999999994,155.09999999999997 C 205.19999999999993,151.59999999999997 203.59999999999994,148.09999999999997 203.59999999999994,148.09999999999997 C 200.99999999999994,140.09999999999997 169.09999999999994,134.79999999999995 137.39999999999992,134.79999999999995 C 137.39999999999992,152.29999999999995 138.0999999999999,181.29999999999995 138.5999999999999,198.19999999999996 C 160.7999999999999,202.39999999999995 177.39999999999992,201.49999999999997 177.39999999999992,201.49999999999997 C 177.39999999999992,201.49999999999997 258.3999999999999,199.19999999999996 260.69999999999993,147.49999999999997 C 263.19999999999993,95.69999999999997 179.69999999999993,46.099999999999966 118.19999999999993,30.49999999999997 C 56.8,14.4 22.0,25.8 19.0,27.3 C 15.7,28.900000000000002 18.7,29.5 18.7,29.5 C 18.7,29.5 22.0,30.0 28.0,32.0 C 34.0,34.0 29.2,37.0 29.2,37.0 C 18.7,40.6 7.0,38.5 4.7,33.7 C 2.4000000000000004,29.000000000000004 6.2,24.700000000000003 10.7,18.400000000000002 C 14.899999999999999,11.900000000000002 19.7,12.100000000000001 19.7,12.100000000000001 C 95.7,-14.399999999999999 188.5,33.1 188.5,33.1 C 275.3,76.9 290.1,128.4 288.5,148.4 C 287.1,168.1 279.5,201.4 226.0,217.60000000000002 M 59.0,146.0 C 50.4,150.0 56.4,156.4 56.4,156.4 C 72.6,173.70000000000002 92.4,184.6 111.4,191.4 C 113.60000000000001,161.4 113.4,150.7 113.4,135.60000000000002 C 84.0,137.6 67.0,142.4 59.0,146.0","evenodd"]]],
    19: ["Costco",[210.728,292.244,200.1,68.104],[["#FFF","M401.434 311.283c-3.194-3.873-8.83-6.094-15.459-6.094-7.014 0-13.328 2.385-17.701 6.256l.713-4.469-1.896-.564c-2.684-.8-5.664-1.223-8.619-1.223-5.078 0-9.934 1.57-13.857 4.157l1.129-3.72H315.38l-.36 1.188c-2.698-1.085-5.666-1.625-9.01-1.625-6.251 0-13.017 2.426-16.53 7.097-.23-.342-.471-.679-.739-1.003-3.195-3.873-8.83-6.094-15.46-6.094-6.806 0-12.961 2.244-17.315 5.916l1.695-10.305-1.926-.557c-3.289-.951-6.944-1.454-10.571-1.454-13.306 0-25.417 8.458-27.571 19.254-.917 4.593.154 9.042 3.013 12.529 2.437 2.971 6.036 5.089 10.312 6.171h-13.183v16.862h67.151l.104-.206.013.206h8.083l1.096-1.787-.339 1.787h18.275l.268-1.409c1.606 1.04 3.691 1.605 6.092 1.605 2.146 0 4.137-.445 5.853-1.236l-.197 1.04h25.623l.044-.229c1.188.268 2.436.426 3.628.426.724 0 1.47-.065 2.212-.196h9.769l.725-1.539h.651l.199 1.539h30.13l1.498-7.89h-.55l.206-1.084h.394l1.5-7.889h-.834c.68-.615 1.175-1.405 1.346-2.304.202-1.068-.075-2.155-.76-2.981-.178-.214-.382-.402-.602-.571 2.39-2.455 4.047-5.426 4.691-8.766.787-4.097-.1-7.845-2.57-10.838zm-17.432 33.843h-.925l1.396-7.336c.318-.041.635-.087.949-.137l-1.42 7.473zm-21.564-23.864c-.096.49-.162.974-.211 1.451-2.033 1.36-3.938 2.003-5.976 2.003-1.379 0-2.573-.45-3.194-1.204-.354-.428-.473-.907-.363-1.464.363-1.879 2.912-3.527 5.453-3.527 1.59 0 3.084.562 4.549 1.712-.091.341-.192.68-.258 1.029zm2.058 15.48l-.992 1.635-.825-.462c-.543-.305-1.126-.54-1.727-.744.44-.105.851-.223 1.209-.353l1.157-.42 1.137-4.985c.154.214.3.433.47.639 1.716 2.079 4.188 3.669 7.173 4.689l-7.602.001zm10.063.69l-.395 2.075-.549-2.305c.311.081.623.16.944.23zm9.668-18.693c1.238 0 2.191.329 2.685.926.453.55.437 1.251.34 1.744-.394 2.033-2.481 3.453-5.082 3.453-1.265 0-2.265-.334-2.745-.916-.332-.403-.431-.968-.293-1.681.337-1.752 2.196-3.526 5.095-3.526zm-57.183 19.518c-.356-.241-.743-.454-1.147-.646h1.271l-.124.646zm-6.991 6.867c-.164.146-.431.244-.74.262.158-.136.406-.248.74-.262zm-1.987-26.195l-1.508 4.964c-.097-1.326-.51-2.531-1.234-3.603-.299-.439-.655-.839-1.047-1.219l3.789-.142zm-43.509 2.479c-.393 2.034-2.483 3.454-5.082 3.454-1.264 0-2.265-.334-2.745-.916-.333-.403-.431-.968-.293-1.681.339-1.753 2.198-3.526 5.096-3.526 1.238 0 2.192.329 2.685.926.452.55.434 1.252.339 1.743zm17.427 16.141l-.049.104-.01-.113c.02.002.039.006.059.009zm22.437-6.609l-1.761 5.802h-6.763c3.457-1.141 6.557-3.054 8.524-5.802zm.734 6.671h.377c-.14.059-.276.119-.411.182l.034-.182zm-72.76-15.219c-1.93 0-3.602-.634-4.473-1.695-.504-.614-.673-1.294-.517-2.078.504-2.525 3.871-4.658 7.352-4.658 2.35 0 4.527.882 6.653 2.683-.562 1.05-1.009 2.15-1.334 3.297-2.597 1.662-5.05 2.451-7.681 2.451zm39.78 11.955l2.197.989c1.214.546 2.563 1.013 3.975 1.407h-4.087l-.438.877-.056-.877H276.7c1.976-.607 3.811-1.414 5.475-2.396zm53.546 10.779l1.594-8.384h-7.736L335 318.877l1.653.063c-.305.816-.562 1.647-.729 2.504-.771 3.987.166 7.835 2.642 10.834 1.631 1.977 3.871 3.479 6.492 4.463h-6.817l-1.595 8.384-.925.001zm-86.167-9.011l1.165-.41 1.018-4.326c.163.227.315.457.495.674 1.715 2.079 4.187 3.669 7.171 4.689h-12.338c.933-.175 1.791-.382 2.489-.627zm139.841.627c1.002-.309 1.967-.667 2.894-1.074.136.326.301.641.53.918.049.058.113.102.164.156h-3.588z"],["#005DAA","M281.647 339l.466 7.369h.118c.241-.753.509-1.539.885-2.276l2.54-5.093h4.127l.624 7.369h.118c.215-.721.457-1.475.787-2.178l2.48-5.191h5.601l-7.574 12.347h-4.697l-.414-6.714h-.177c-.18.64-.338 1.261-.63 1.867l-2.415 4.847h-4.58L276.065 339h5.582z"],["#005DAA","M299 339h5.188l-.79 4.159h3.301l.791-4.159h5.188l-2.346 12.347h-5.188l.815-4.29h-3.302l-.815 4.29h-5.188L299 339z"],["#005DAA","M327.873 345.206c-.753 3.963-4.88 6.337-9.398 6.337-4.521 0-7.746-2.375-6.992-6.337.737-3.881 4.912-6.403 9.412-6.403s7.714 2.522 6.978 6.403zm-10.978.065c-.269 1.408.688 2.375 2.319 2.375 1.632 0 2.955-.967 3.224-2.375.248-1.311-.604-2.407-2.314-2.407-1.712.001-2.981 1.097-3.229 2.407zM329.053 339h5.385l-1.594 8.384h4.521l-.754 3.962h-9.905L329.053 339zm21.051 7.925l.24.181c.844.622 1.907 1.13 3.146 1.13.531 0 1.41-.181 1.516-.737s-.592-.605-1.066-.688l-1.051-.163c-2.045-.312-3.615-1.344-3.25-3.275.559-2.931 4.072-4.569 7.295-4.569 1.69 0 3.179.345 4.492 1.081l-2.055 3.161c-.824-.524-1.788-.934-2.948-.934-.471 0-1.188.146-1.282.654-.088.458.567.524.965.606l1.176.229c2.197.427 3.656 1.441 3.259 3.537-.562 2.948-4.062 4.405-7.265 4.405-1.866 0-3.948-.426-5.484-1.13l2.312-3.488z"],["#005DAA","M368.604 346.876l-.215-2.178c-.058-.524-.054-1.064-.051-1.589h-.197l-1.697 3.767h2.16zm-4.688 4.471h-5.699L365.713 339h5.954l2.94 12.347h-5.699l-.198-1.539h-4.067l-.727 1.539z"],["#005DAA","M376.504 339h5.385l-1.594 8.384h4.521l-.754 3.962h-9.904L376.504 339zm10.905 0h9.965l-.642 3.374h-4.541l-.224 1.179h4.146l-.609 3.21h-4.147l-.229 1.211h4.698l-.643 3.373h-10.121L387.409 339z"],["#E31837","M314.348 316.81l6.799-.255-5.705 18.799h12.199l5.703-18.799 6.646.255 2.708-8.926h-25.644l-2.706 8.926zm-25.259 4.881c-1.706 8.815-11.052 14.099-21.292 14.099-10.239 0-17.542-5.283-15.836-14.099 1.67-8.635 11.125-14.244 21.32-14.244 10.194 0 17.478 5.61 15.808 14.244zm-24.87.146c-.605 3.133 1.562 5.283 5.255 5.283 3.695 0 6.693-2.149 7.299-5.283.564-2.914-1.368-5.354-5.241-5.354-3.873-.002-6.749 2.44-7.313 5.354z"],["#E31837","M285.298 333.276c3.481 1.565 8.195 2.514 12.424 2.514 7.257 0 15.185-3.242 16.453-9.8.902-4.663-2.399-6.922-7.381-7.869l-2.662-.51c-.9-.183-2.385-.328-2.188-1.349.218-1.129 1.84-1.458 2.909-1.458 2.625 0 4.81.911 6.676 2.077l4.654-7.031c-2.978-1.639-6.346-2.403-10.175-2.403-7.301 0-15.263 3.643-16.524 10.164-.832 4.299 2.731 6.594 7.36 7.287l2.378.363c1.078.184 2.66.292 2.42 1.53s-2.231 1.639-3.434 1.639c-2.805 0-5.213-1.129-7.126-2.513l-.545-.401-5.239 7.76zm81.145-24.7c-2.44-.729-5.213-1.129-7.974-1.129-9.838 0-18.78 6.412-20.331 14.427-1.516 7.833 4.787 13.917 14.359 13.917 2.18 0 6.784-.328 8.893-1.093l2.344-10.273c-2.264 1.566-4.678 2.55-7.483 2.55-3.649 0-6.36-2.332-5.774-5.354.578-2.988 4.02-5.355 7.67-5.355 2.76 0 4.961 1.275 6.633 2.77l1.663-10.46zm19.532-1.129c-10.194 0-19.649 5.609-21.32 14.244-1.705 8.815 5.598 14.099 15.838 14.099 10.238 0 19.586-5.283 21.291-14.099 1.668-8.634-5.616-14.244-15.809-14.244zm-1.748 9.034c3.873 0 5.806 2.44 5.24 5.354-.605 3.133-3.604 5.283-7.299 5.283s-5.861-2.149-5.255-5.283c.564-2.912 3.441-5.354 7.314-5.354zm-129.121-14.07c-3.045-.881-6.501-1.365-9.944-1.365-12.271 0-23.424 7.75-25.357 17.438-1.889 9.468 5.971 16.821 17.908 16.821 2.721 0 8.464-.396 11.091-1.32l2.923-12.419c-2.821 1.894-5.834 3.083-9.333 3.083-4.553 0-7.932-2.819-7.203-6.475.721-3.61 5.013-6.474 9.565-6.474 3.442 0 6.188 1.542 8.271 3.347l2.079-12.636z"],["#E31837","M394.277 334.018c.183-.959 1.252-1.732 2.416-1.732 1.155 0 1.938.773 1.756 1.732-.185.965-1.259 1.738-2.416 1.738-1.163 0-1.938-.774-1.756-1.738zm3.628 0c.146-.772-.408-1.279-1.3-1.279-.906 0-1.638.507-1.783 1.279-.147.773.391 1.285 1.298 1.285.891 0 1.638-.511 1.785-1.285zm-.743.907h-.539l-.339-.769h-.353l-.146.769h-.458l.345-1.816h1.057c.466 0 .718.129.638.556-.061.311-.304.471-.585.493l.38.767zm-.668-1.116c.229 0 .426 0 .464-.194.03-.16-.168-.16-.397-.16h-.496l-.065.354h.494z"],["#005DAA","M220.658 351.367h57.093l-.004-.02h-.047l-.722-3.14h-56.32zm0-4.488h56.014l-.728-3.159h-55.286zm0-4.507h54.958l-.247-1.151-.505-2.197h-54.206zM339.959 339h9.964l-.641 3.374h-4.54l-.225 1.179h4.146l-.609 3.21h-4.146l-.23 1.211h4.697l-.641 3.373h-10.123L339.959 339z"]]],
    21: ["Coca-Cola",[-0.84,7.396,25.68,9.208],[["#F40009","M16.813 8.814s-.45.18-.973.756c-.524.577-.828 1.225-.603 1.397.087.066.287.079.65-.25a2.864 2.864 0 00.766-1.063c.234-.57.16-.833.16-.84m2.863 1.038c-.581-.299-1.006-.664-1.448-.89-.422-.216-.695-.307-1.036-.261a1.057 1.057 0 00-.14.035s.176.6-.523 1.607c-.708 1.022-1.35 1.015-1.533.734-.191-.296.056-.9.468-1.437.432-.562 1.19-1.028 1.19-1.028s-.241-.148-.835.19c-.58.326-1.577 1.107-2.502 2.423-.926 1.316-1.11 2.04-1.242 2.61-.132.57-.012 1.18.62 1.18s1.368-.964 1.576-1.299c.386-.624.637-1.581.112-1.45-.259.065-.468.351-.6.627a2.683 2.683 0 00-.19.554 2.185 2.185 0 00-.513.298 3.788 3.788 0 00-.486.43s.002-.456.365-1.194c.364-.737 1.03-1.074 1.408-1.106.34-.027.783.262.408 1.327-.375 1.065-1.483 2.36-2.646 2.376-1.073.015-1.776-1.355-.282-3.745C13.501 9.19 15.441 8.38 16.07 8.29c.63-.09.835.187.835.187a2.709 2.709 0 011.197-.197c.77.052 1.364.596 2.15.979-.205.195-.4.4-.575.592m3.454-.89c-.533.342-1.27.652-1.979.586-.179.185-.371.4-.563.634 1.228.243 2.305-.519 2.877-1.167A3.82 3.82 0 0024 8.248a4.792 4.792 0 01-.869.714m-1.636 3.462a.268.268 0 00.023-.051.124.124 0 00-.113-.108c-.117-.005-.277.017-.695.48a6.303 6.303 0 00-.89 1.263c-.24.438-.337.764-.2.848a.199.199 0 00.146.015c.093-.022.199-.11.36-.295.075-.088.158-.212.258-.349.277-.376.973-1.563 1.111-1.803m-4.349.504c.07-.182.159-.541-.026-.682-.199-.15-.705.201-.708.561-.003.369.357.535.443.559.05.013.066.01.09-.029a3.284 3.284 0 00.201-.409m-.383.67a1.531 1.531 0 01-.348-.222 1.116 1.116 0 01-.26-.317c-.008-.012-.015-.003-.023.008-.007.01-.039.039-.309.434-.27.396-.684 1.216-.31 1.355.241.09.641-.331.86-.61a5.21 5.21 0 00.402-.614c.012-.023 0-.029-.012-.034m4.258.947c-.102.163-.218.476.117.281.41-.236.994-1.123.994-1.123h.265a8.88 8.88 0 01-.803 1.054c-.415.46-.922.879-1.28.837-.416-.048-.286-.596-.286-.596s-.596.635-1.01.59c-.557-.062-.387-.751-.387-.751s-.63.774-1.06.75c-.673-.04-.504-.859-.316-1.436.1-.308.193-.55.193-.55s-.067.017-.21.038c-.076.011-.212.019-.212.019s-.28.495-.505.792c-.224.297-1.178 1.322-1.74 1.117-.518-.19-.346-.984-.044-1.615.44-.92 1.68-2.243 2.396-2.068.741.18.017 1.532.017 1.532s0 .005.007.009c.015.005.054.01.143-.008a1.605 1.605 0 00.271-.08s.746-1.561 1.569-2.583c.823-1.02 2.465-2.78 3.11-2.354.156.105.086.465-.126.902a2.891 2.891 0 01-.291.078c.142-.258.236-.475.264-.627.097-.528-1.135.585-2.015 1.78a16.594 16.594 0 00-1.409 2.28 3.86 3.86 0 00.454-.324 13.002 13.002 0 001.118-1.043 12.169 12.169 0 00.951-1.098 2.58 2.58 0 00.28-.029 12.054 12.054 0 01-1.05 1.24c-.35.355-.73.737-1.061 1.015a8.84 8.84 0 01-.931.691s-.77 1.553-.351 1.652c.246.06.732-.69.732-.69s.635-.967 1.017-1.404c.522-.593.97-.936 1.42-.942.261-.005.415.273.415.273l.123-.19h.757s-1.414 2.398-1.527 2.579m2.111-5.58c-.533.341-1.27.651-1.979.585-.18.185-.371.4-.564.634 1.229.243 2.305-.518 2.878-1.167A3.82 3.82 0 0024 8.248a4.792 4.792 0 01-.869.714m-10.63 1.177h-.72l-.407.658h.72zm-3.41 2.277c.307-.42 1.152-1.891 1.152-1.891a.124.124 0 00-.112-.108c-.117-.006-.312.034-.7.519-.387.485-.688.87-.907 1.272-.24.438-.346.747-.207.831a.205.205 0 00.144.015c.09-.022.208-.113.369-.298a5.57 5.57 0 00.262-.34m-3.863-1.99c-.199-.15-.705.201-.708.56-.003.369.456.482.515.484a.09.09 0 00.05-.01.06.06 0 00.024-.027 3.483 3.483 0 00.146-.325c.07-.183.158-.541-.027-.682m-.3 1.27a1.678 1.678 0 01-.39-.18.812.812 0 01-.279-.309c-.007-.012-.015-.003-.022.008-.007.01-.047.061-.318.458-.27.398-.672 1.21-.296 1.35.24.09.644-.334.864-.612a7.24 7.24 0 00.455-.681c.009-.024 0-.03-.014-.034m5.88.244h.263s-1.321 1.912-2.068 1.823c-.416-.049-.293-.563-.293-.563s-.585.685-1.123.546c-.487-.125-.172-.936-.172-.936-.056.022-1.111 1.211-1.853.926-.776-.3-.373-1.296-.225-1.595.125-.253.263-.499.263-.499s-.119.034-.195.051l-.186.04s-.367.596-.591.894c-.225.297-1.178 1.32-1.74 1.117-.562-.204-.423-.99-.107-1.615.512-1.012 1.726-2.256 2.458-2.068.739.189.127 1.388.127 1.388s.147.019.5-.222c.507-.346 1.176-1.277 1.901-1.167.342.051.66.4.225 1.064-.139.213-.372.403-.55.215-.111-.118-.014-.33.103-.477a.457.457 0 01.39-.179s.12-.273-.185-.269c-.247.005-.871.58-1.223 1.16-.323.533-.813 1.441-.322 1.639.451.182 1.309-.836 1.706-1.37.397-.533 1.302-1.742 2.062-1.79.261-.017.417.221.417.221l.088-.139h.759s-1.43 2.387-1.542 2.567c-.088.141-.204.46.117.281.322-.178.996-1.043.996-1.043m-.414 3.824a3.144 3.144 0 00-1.908-.557 1.17 1.17 0 00-.93.504c-.29-.505-.862-.815-1.747-.808-1.43.016-2.849.676-3.972.675-1.077 0-1.863-.677-1.837-1.88.047-2.109 1.83-4.009 3.16-4.864.767-.49 1.409-.637 1.828-.59.306.034.674.388.442.909-.341.761-.812.699-.795.335.01-.237.168-.386.286-.469a.582.582 0 01.278-.068c.068-.057.117-.474-.429-.337-.546.137-1.21.676-1.84 1.371-.63.696-1.61 2.011-1.852 3.392-.113.64-.039 1.808 1.48 1.795 1.287-.01 3.185-.859 4.929-.841a3.34 3.34 0 011.725.472c.451.278.992.684 1.184.961"]]],
    23: ["Visa",[-0.84,7.284,25.68,9.431],[["#1A1F71","M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z"]]],
    25: ["DHL",[-1.91,7.59,27.82,8.82],[["#FFCC00","M-1 8.5H25V15.5H-1z"],["#D40511","M4.22 10.303l-.767 1.043h4.18c.21 0 .208.078.105.218-.105.142-.28.39-.386.534-.054.073-.154.207.171.207h1.71l.505-.69c.314-.426.028-1.312-1.095-1.312H4.22zm7.204 0l-1.475 2.002h5.39l1.473-2.002H14.61l-.843 1.146h-.985l.846-1.146h-2.203zm6.105 0l-1.474 2.002h2.334l1.472-2.002H17.53zm-12.845 1.3l-1.54 2.094h3.754c1.24 0 1.932-.844 2.145-1.136h-2.56c-.326 0-.226-.133-.172-.207.107-.143.283-.388.388-.53.104-.14.107-.22-.105-.22h-1.91zM0 12.562v.242h3.398l.176-.242H0zm9.762 0l-.836 1.136h2.203l.836-1.136H9.762zm3.185 0l-.836 1.136h2.203l.836-1.136h-2.203zm2.918 0s-.159.22-.238.326c-.276.374-.033.81.87.81h3.538l.834-1.136h-5.004zm5.408 0l-.177.242H24v-.242h-2.727zM0 13.01v.24h3.068l.178-.24H0zm20.943 0l-.175.24H24v-.24h-3.057zM0 13.457v.24h2.74l.176-.24H0zm20.615 0l-.177.24H24v-.24h-3.385z"]]],
    26: ["Tesla",[-0.84,-0.84,25.68,25.68],[["#CC0000","M12 5.362l2.475-3.026s4.245.09 8.471 2.054c-1.082 1.636-3.231 2.438-3.231 2.438-.146-1.439-1.154-1.79-4.354-1.79L12 24 8.619 5.034c-3.18 0-4.188.354-4.335 1.792 0 0-2.146-.795-3.229-2.43C5.28 2.431 9.525 2.34 9.525 2.34L12 5.362l-.004.002H12v-.002zm0-3.899c3.415-.03 7.326.528 11.328 2.28.535-.968.672-1.395.672-1.395C19.625.612 15.528.015 12 0 8.472.015 4.375.61 0 2.349c0 0 .195.525.672 1.396C4.674 1.989 8.585 1.435 12 1.46v.003z"]]],
    27: ["Anthropic",[-0.84,2.68,25.68,18.16],[["#181818","M13.827 3.52h3.603L24 20h-3.603l-6.57-16.48zm-7.258 0h3.767L16.906 20h-3.674l-1.343-3.461H5.017l-1.344 3.46H0L6.57 3.522zm4.132 9.959L8.453 7.687 6.205 13.48H10.7z","evenodd"]]],
    28: ["AT&T",[-0.84,-0.773,25.68,25.546],[["#009FDB","M4.584 21.438a12.077 12.077 0 0 0 7.349 2.495 12 12 0 0 0 7.887-2.967c-.944.607-3.64 2.023-7.887 2.023-3.708 0-6.068-.81-7.349-1.55m8.158.606c2.966 0 6.202-.809 8.09-2.427.539-.405 1.01-1.011 1.483-1.753.27-.472.539-1.011.741-1.483-1.82 2.63-7.011 4.315-12.404 4.315-3.776 0-7.888-1.214-9.506-3.573 1.483 3.236 6 4.92 11.596 4.92m-3.236-5.257C3.37 16.787.472 13.955 0 12c0 .674.067 1.483.202 2.09.068.27.27.674.607 1.079 1.483 1.55 5.191 3.707 11.595 3.707 8.697 0 10.72-2.898 11.124-3.842.27-.674.472-1.888.472-2.967v-.674c-.607 2.292-8.022 5.394-14.494 5.394m-8.427-9.91C.742 7.55.337 8.763.202 9.37c-.067.27 0 .404.068.607.741 1.55 4.45 4.044 13.078 4.044 5.259 0 9.371-1.28 10.045-3.64.135-.404.135-.876 0-1.483-.202-.674-.472-1.483-.809-2.09.068 3.101-8.562 5.124-12.944 5.124-4.719 0-8.696-1.888-8.696-4.248.067-.337.135-.606.135-.809M19.82 3.034c.068.067.068.135.068.27 0 1.348-4.045 3.64-10.517 3.64-4.787 0-5.663-1.753-5.663-2.9 0-.404.135-.808.472-1.213-.607.607-1.146 1.147-1.686 1.82-.202.27-.337.54-.337.675 0 2.36 5.865 3.977 11.259 3.977 5.797 0 8.427-1.887 8.427-3.573 0-.606-.203-.943-.81-1.618a17.301 17.301 0 0 0-1.213-1.078m-1.753-1.281A11.794 11.794 0 0 0 11.933.067C9.64.067 7.55.674 5.73 1.82c-.539.27-.876.54-.876.877 0 1.01 2.36 2.09 6.54 2.09 4.112 0 7.348-1.214 7.348-2.36.067-.202-.203-.405-.675-.674"]]],
    29: ["Meta",[-8.96,-8.96,273.92,187.958],[["#0081FB","M27.651 112.136c0 9.775 2.146 17.28 4.95 21.82 3.677 5.947 9.16 8.466 14.751 8.466 7.211 0 13.808-1.79 26.52-19.372 10.185-14.092 22.186-33.874 30.26-46.275l13.675-21.01c9.499-14.591 20.493-30.811 33.1-41.806C161.196 4.985 172.298 0 183.47 0c18.758 0 36.625 10.87 50.3 31.257C248.735 53.584 256 81.707 256 110.729c0 17.253-3.4 29.93-9.187 39.946-5.591 9.686-16.488 19.363-34.818 19.363v-27.616c15.695 0 19.612-14.422 19.612-30.927 0-23.52-5.484-49.623-17.564-68.273-8.574-13.23-19.684-21.313-31.907-21.313-13.22 0-23.859 9.97-35.815 27.75-6.356 9.445-12.882 20.956-20.208 33.944l-8.066 14.289c-16.203 28.728-20.307 35.271-28.408 46.07-14.2 18.91-26.324 26.076-42.287 26.076-18.935 0-30.91-8.2-38.325-20.556C2.973 139.413 0 126.202 0 111.148l27.651.988Z"],["#0866FF","M21.802 33.206C34.48 13.666 52.774 0 73.757 0 85.91 0 97.99 3.597 110.605 13.897c13.798 11.261 28.505 29.805 46.853 60.368l6.58 10.967c15.881 26.459 24.917 40.07 30.205 46.49 6.802 8.243 11.565 10.7 17.752 10.7 15.695 0 19.612-14.422 19.612-30.927l24.393-.766c0 17.253-3.4 29.93-9.187 39.946-5.591 9.686-16.488 19.363-34.818 19.363-11.395 0-21.49-2.475-32.654-13.007-8.582-8.083-18.615-22.443-26.334-35.352l-22.96-38.352C118.528 64.08 107.96 49.73 101.845 43.23c-6.578-6.988-15.036-15.428-28.532-15.428-10.923 0-20.2 7.666-27.963 19.39L21.802 33.206Z"],["#0866FF","M73.312 27.802c-10.923 0-20.2 7.666-27.963 19.39-10.976 16.568-17.698 41.245-17.698 64.944 0 9.775 2.146 17.28 4.95 21.82L9.027 149.482C2.973 139.413 0 126.202 0 111.148 0 83.772 7.514 55.24 21.802 33.206 34.48 13.666 52.774 0 73.757 0l-.445 27.802Z"]]],
    31: ["Amazon",[237.976,261.477,547.947,501.047],[["#FF9900","M 256.9,640.5 C 258.4,638.0 260.9,637.9 264.29999999999995,640.0 C 341.9,685.0 426.4,707.6 517.5999999999999,707.6 C 578.4999999999999,707.6 638.5999999999999,696.2 697.8999999999999,673.6 L 704.5999999999999,670.6 C 707.4999999999999,669.3000000000001 709.5999999999999,668.5 710.8999999999999,667.8000000000001 C 715.6999999999998,665.9000000000001 719.1999999999998,666.8000000000001 722.0999999999999,670.6 C 724.6999999999999,674.3000000000001 723.9999999999999,677.8000000000001 719.4999999999999,680.8000000000001 C 713.9999999999999,684.9000000000001 706.6999999999999,689.6 697.9999999999999,694.8000000000001 C 671.4999999999999,710.7 641.6999999999999,722.9000000000001 608.6999999999999,731.6 C 575.9999999999999,740.3000000000001 543.6999999999999,744.6 512.3,744.6 C 463.99999999999994,744.6 418.19999999999993,736.1 374.99999999999994,719.3000000000001 C 331.8999999999999,702.4000000000001 293.49999999999994,678.5000000000001 259.0999999999999,647.8000000000001 C 256.9999999999999,646.2 255.89999999999992,644.6 255.89999999999992,643.1 C 255.89999999999992,642.1 256.2999999999999,641.2 256.99999999999994,640.3000000000001 L 256.8999999999999,640.5000000000001 L 256.9,640.5 M 672.6999999999999,648.4000000000001 C 673.3,647.1000000000001 674.3,646.1000000000001 675.4999999999999,644.8000000000001 C 683.1999999999999,639.6 690.6999999999999,636.0000000000001 697.8999999999999,634.1 C 709.5999999999999,631.3000000000001 721.1999999999998,629.4 732.2999999999998,629.0 C 735.2999999999998,628.7 738.2999999999998,629.0 741.0999999999998,629.6 C 754.9999999999998,630.9 763.4999999999998,633.2 766.0999999999998,636.6 C 767.3999999999997,638.5 767.9999999999998,641.5 767.9999999999998,644.9 L 767.9999999999998,648.1 C 767.9999999999998,659.0 764.9999999999998,671.8000000000001 759.0999999999998,686.5 C 753.1999999999998,701.1999999999999 744.8999999999997,713.1 734.3999999999997,722.4 C 732.7999999999997,723.6999999999999 731.3999999999997,724.3 730.1999999999997,724.3 C 729.5999999999997,724.3 728.8999999999997,724.3 728.2999999999997,724.0 C 726.3999999999997,723.1 725.9999999999998,721.4 726.8999999999997,718.9 C 738.3999999999997,692.0 744.0999999999998,673.1999999999999 744.0999999999998,662.6 C 744.0999999999998,659.4 743.4999999999998,656.8000000000001 742.1999999999998,655.3000000000001 C 739.0999999999998,651.8000000000001 730.4999999999998,649.8000000000001 716.0999999999998,649.8000000000001 C 710.8999999999997,649.8000000000001 704.6999999999998,650.1 697.4999999999998,650.8000000000001 C 689.7999999999997,651.8000000000001 682.5999999999998,652.7 676.1999999999998,653.7 C 674.2999999999998,653.7 672.9999999999998,653.4000000000001 672.3999999999999,652.8000000000001 C 671.7999999999998,652.2 671.5999999999999,651.8000000000001 671.9999999999999,651.2 C 671.9999999999999,650.8000000000001 672.0999999999999,650.6 672.3999999999999,649.9000000000001 L 672.3999999999999,648.6000000000001 L 672.6999999999998,648.4000000000001 L 672.6999999999999,648.4000000000001"],["#221F1F","M 397.09999999999997,507.8 C 397.09999999999997,486.40000000000003 402.4,468.0 412.99999999999994,452.8 C 423.59999999999997,437.6 437.99999999999994,426.1 456.49999999999994,418.3 C 473.49999999999994,411.2 493.99999999999994,406.0 518.5999999999999,402.90000000000003 C 526.8999999999999,401.90000000000003 540.5999999999999,400.70000000000005 559.5999999999999,399.20000000000005 L 559.5999999999999,391.30000000000007 C 559.5999999999999,371.50000000000006 557.3999999999999,358.00000000000006 553.1999999999999,351.30000000000007 C 546.8,342.1000000000001 536.5999999999999,337.4000000000001 522.4999999999999,337.4000000000001 L 518.5999999999999,337.4000000000001 C 508.3999999999999,338.4000000000001 499.4999999999999,341.6000000000001 491.9999999999999,347.2000000000001 C 484.4999999999999,353.0000000000001 479.6999999999999,360.6000000000001 477.5999999999999,370.6000000000001 C 476.2999999999999,377.00000000000006 473.19999999999993,380.50000000000006 468.2999999999999,381.50000000000006 L 414.4999999999999,374.80000000000007 C 409.1999999999999,373.50000000000006 406.5999999999999,371.00000000000006 406.5999999999999,366.50000000000006 C 406.5999999999999,365.50000000000006 406.69999999999993,364.6000000000001 407.0999999999999,363.30000000000007 C 412.3999999999999,335.80000000000007 425.2999999999999,315.30000000000007 445.8999999999999,301.80000000000007 C 466.69999999999993,288.70000000000005 490.69999999999993,281.00000000000006 518.3,279.4000000000001 L 529.8,279.4000000000001 C 565.0,279.4000000000001 592.9,288.7000000000001 612.8,306.9000000000001 C 615.6999999999999,310.1000000000001 618.5999999999999,313.30000000000007 621.4,317.1000000000001 C 624.0,320.6000000000001 626.1999999999999,323.80000000000007 627.4,326.7000000000001 C 629.0,329.6000000000001 630.6,333.7000000000001 631.6,338.9000000000001 C 632.9,344.30000000000007 633.8000000000001,347.9000000000001 634.5,349.80000000000007 C 635.1,352.00000000000006 635.8,356.20000000000005 636.1,362.9000000000001 C 636.3000000000001,369.6000000000001 636.5,373.4000000000001 636.5,374.7000000000001 L 636.5,487.4000000000001 C 636.5,495.4000000000001 637.8,502.80000000000007 640.0,509.5000000000001 C 642.2,516.2000000000002 644.5,521.0000000000001 646.7,523.9000000000001 L 657.6,538.3000000000001 C 659.5,541.2 660.5,543.8000000000001 660.5,546.0000000000001 C 660.5,548.6000000000001 659.2,550.8000000000001 656.7,552.7000000000002 C 631.1,575.1000000000001 617.0,587.3000000000002 614.8000000000001,589.2000000000002 C 611.3000000000001,592.1000000000001 606.8000000000001,592.4000000000002 601.4000000000001,590.2000000000002 C 597.2,586.7000000000002 593.4000000000001,583.1000000000001 590.2,579.6000000000001 L 583.6,572.2000000000002 C 582.3000000000001,570.6000000000001 580.1,567.7000000000002 576.8000000000001,563.2000000000002 L 570.4000000000001,553.9000000000002 C 553.1000000000001,572.8000000000002 536.2,584.6000000000003 519.2,589.4000000000002 C 508.70000000000005,592.6000000000003 495.90000000000003,594.2000000000002 480.1,594.2000000000002 C 456.40000000000003,594.2000000000002 436.6,586.9000000000002 421.20000000000005,572.1000000000001 C 405.80000000000007,557.4000000000001 398.20000000000005,536.6000000000001 398.20000000000005,509.40000000000015 L 397.1,507.8000000000001 L 397.09999999999997,507.8 M 477.09999999999997,498.40000000000003 C 477.09999999999997,510.50000000000006 480.09999999999997,520.2 486.2,527.5 C 492.3,534.8 500.59999999999997,538.4 510.9,538.4 C 511.9,538.4 513.1999999999999,538.3 515.1,538.0 C 517.0,537.7 518.0,537.5 518.6,537.5 C 531.7,534.1 541.6,525.7 549.0,512.4 C 552.5,506.4 555.1,500.0 556.7,493.0 C 558.6,486.2 559.3000000000001,480.4 559.6,475.9 C 559.9,471.7 559.9,464.4 559.9,454.5 L 559.9,443.0 C 542.0,443.0 528.1999999999999,444.3 518.9,446.8 C 491.7,454.5 477.9,471.8 477.9,498.7 L 477.2,498.3 L 477.2,498.40000000000003 L 477.09999999999997,498.40000000000003","evenodd"]]],
    32: ["Google",[-9.139,-9.139,274.155,279.377],[["#4285f4","M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622l38.755 30.023l2.685.268c24.659-22.774 38.875-56.282 38.875-96.027"],["#34a853","M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055c-34.523 0-63.824-22.773-74.269-54.25l-1.531.13l-40.298 31.187l-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1"],["#fbbc05","M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82c0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602z"],["#eb4335","M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0C79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251"]]],
    34: ["Microsoft",[-8.96,-8.96,273.92,273.922],[["#F1511B","M121.666 121.666H0V0h121.666z"],["#80CC28","M256 121.666H134.335V0H256z"],["#00ADEF","M121.663 256.002H0V134.336h121.663z"],["#FBBC09","M256 256.002H134.335V134.336H256z"]]],
    35: ["USPS",[-2.671,-2.671,81.641,52.541],[["#FFFFFF","M66.3,47.2 76.3,0 10,0 0,47.2 Z"],["#333366","M49.3,9.9c7.7,1.8,7.9,3.7,7.9,3.7c5,0,6.3,0,7.2,0.9c2.9,2.7-2,9.3-2,9.3C61.8,24.2,6.6,45.8,6.6,45.8h58.1  L74,1.9H11.6C11.6,1.9,48.4,9.7,49.3,9.9"],["#333366","M55,16.3c-0.8,0.4-3.2,0.8-4,0.9c-0.8,0.1-1.2,0.1-1.2,0.3c0,0.3,1.1,0.2,1.5,0.2c1.8,0,8.9-0.5,10.6-0.2  c1.3,0.2-0.2,2.8-0.6,4.4c-0.1,0.6,0.3,0.3,0.5,0c0.5-0.8,1.9-3.4,2-4.4c0.2-2-1.2-2.3-3.6-2.3h-3.7c-0.3,0-0.4,0.1-0.5,0.3  C55.7,15.8,55.2,16.1,55,16.3"],["#333366","M32,31.1L2.3,45.8l7.2-33.7h0h30c0.5,0,16.1,0,16.4,3.1h-27l4.2,12.8c4.8-2.3,16.6-7.1,23.7-7.4  c3-0.1,4.2,0.4,3.6,0.8c-0.4,0.2-3.3,0.6-5.6,1.2c-4,1-4.2,1-8.4,2.4C41.7,26.6,37.8,28.4,32,31.1"]]],
  };
  function paintCompanyMark(ctx,key,x,y,w,h){
    const mark = companyMarks[key];
    if(!mark) return false;
    const [, [vx,vy,vw,vh], layers] = mark;
    const scale = Math.min(w/vw,h/vh);
    ctx.save();
    ctx.translate(x+(w-vw*scale)/2,y+(h-vh*scale)/2);
    ctx.scale(scale,scale);ctx.translate(-vx,-vy);
    for(const [fill,d,rule] of layers){
      ctx.fillStyle=fill;
      ctx.fill(new Path2D(d),rule||'nonzero');
    }
    ctx.restore();
    return true;
  }
  function companyMarkHtml(key,property){
    const mark=companyMarks[key];
    const legacy=property && [8,14,18,24,37,39].includes(key) && subjectDesigns.companies.motifs[key];
    if(!mark&&!legacy)return '';
    const [,box,layers]=mark||['',[0,0,48,30],legacy.map((d,i)=>[subjectDesigns.companies.palette[key][i],d]).filter(layer=>layer[1])];
    return '<svg aria-hidden="true" class="mo-svg mo-company-mark" viewBox="'+box.join(' ')+'">'+layers.map(([fill,d,rule])=>'<path fill="'+fill+'" d="'+d+'"'+(rule?' fill-rule="'+rule+'"':'')+'/>').join('')+'</svg>';
  }

  function flatEmblem(id,key,property=false){
    if(id==='companies') { const mark=companyMarkHtml(key,property); if(mark)return mark; }
    const local=property&&localPropertyArt[id]?.[key];
    if(local)return '<svg aria-hidden="true" class="mo-svg" viewBox="0 0 48 30">'+
      local.map(([fill,d])=>'<path fill="'+fill+'" fill-rule="evenodd" d="'+d+'"/>').join('')+'</svg>';
    const layers=property?(id==='northpole' && key===39 ? [['#8b303c','M3 12h17v12H3z'],['#fff9ee','M1 13 12 3l11 10z'],['#f8d992','M5 15h4v5H5zm9 0h4v5h-4z']] : propertyLayers(id,{i:key})) : editionEmblemLayers(id,key);
    if(!layers)return '';
    return '<svg aria-hidden="true" class="mo-svg" viewBox="0 0 '+(property?'24 28':'41 30')+'">'+layers.map(([fill,d])=>'<path fill="'+fill+'" d="'+d+'"/>').join('')+'</svg>';
  }
  function paintBoard(board, size, theme, orientation) {
    TH = theme || null;
    BOARD_BG = (TH && TH.cell) || BOARD_DEFAULT;
    const mid = (TH && TH.center) || null;
    const cv = newCanvas(size, size);
    const ctx = cv.getContext('2d');
    const u = size / S;
    const P = (x) => (x + H) * u;
    ctx.fillStyle = BOARD_BG;
    ctx.fillRect(0, 0, size, size);
    // centre: a soft paper wash and the two card spots
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, CORE * u);
    g.addColorStop(0, mid ? shade(mid, 0.25) : '#dcefdd'); g.addColorStop(1, mid || '#cbe4ce');
    ctx.fillStyle = g;
    ctx.fillRect(P(-CORE), P(-CORE), 2 * CORE * u, 2 * CORE * u);
    editionPrint(ctx, u, P);
    DECKS.forEach((dk) => {
      if (TH?.id && TH.id !== 'classic' && dk.deck === 'chest') dk = {...dk, color:'#75482d', ink:'#ffe7ae'};
      ctx.save();
      ctx.translate(P(dk.x), P(dk.z));
      ctx.rotate(-(dk.yaw || 0));
      ctx.setLineDash([0.12 * u, 0.08 * u]);
      ctx.lineWidth = 0.035 * u;
      ctx.strokeStyle = 'rgba(29,35,32,.55)';
      roundRect(ctx, -(DECK_W / 2 + 0.14) * u, -(DECK_D / 2 + 0.14) * u, (DECK_W + 0.28) * u, (DECK_D + 0.28) * u, 0.12 * u); ctx.stroke();
      ctx.restore();
    });
    paintLogo(ctx, u, P);
    if(orientation) DECKS.forEach(dk=>{
      ctx.save();ctx.translate(P(dk.x),P(dk.z));ctx.rotate(-dk.yaw);
      ctx.fillStyle='rgba(27,27,27,.28)';
      roundRect(ctx,-DECK_W*u/2+.035*u,-DECK_D*u/2+.064*u,DECK_W*u,DECK_D*u,.058*u);ctx.fill();
      // Keep the edition’s brown Community Chest stock; Classic stays gold.
      const stock = { starwars: ['#18243b', '#e3edff'], potter: ['#382e54', '#faebca'],
        northpole: ['#75422b', '#fff7df'] }[TH?.id] || ['#75482d', '#ffe7ae'];
      const face = TH?.id !== 'classic' && dk.deck === 'chest'
        ? { ...dk, color: stock[0], ink: stock[1] } : dk;
      ctx.drawImage(deckFace(face),-DECK_W*u/2,-DECK_D*u/2,DECK_W*u,DECK_D*u);
      ctx.restore();
    });
    board.forEach((sp) => paintCell(ctx, u, P, sp, orientation));
    paintGrain(ctx, size);
    // grid: outer frame and the inner square
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 0.045 * u;
    ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, size - ctx.lineWidth, size - ctx.lineWidth);
    ctx.lineWidth = 0.035 * u;
    ctx.strokeRect(P(-CORE), P(-CORE), 2 * CORE * u, 2 * CORE * u);
    return cv;
  }

  // The MONOPOLY banner, printed flat in the middle of the board, reading from the GO side.
  // The classic board prints the logo on the diagonal, reading bottom-left to top-right,
  // between the two card decks (which sit on the other diagonal).

  // Preview-only selection: no option changes the existing default wordmark.
  function alternateBoardLogo(ctx,u,P) {
    const override = new URLSearchParams(window.location.search).get('monopoly-logo-preview');
    const mode = override || ({starwars:'edition',northpole:'heritage'}[TH?.id]);
    if (!['flat','heritage','edition'].includes(mode) || !['starwars','northpole'].includes(TH?.id)) return false;
    const flat=mode==='flat', heritage=mode==='heritage', winter=TH.id==='northpole';
    const w=7.55*u, h=(flat?1.56:1.68)*u, left=-w/2,top=-h/2;
    const line=flat?'#fff7ed':heritage?'#dbb77f':winter?'#e9c696':'#b7cce1';
    const ink=flat?'#fffdfa':heritage?'#fff3d5':winter?'#fff0cb':'#eef4fb';
    const bg=flat?'#c4252b':heritage?'#742830':winter?'#234b41':'#28394e';
    ctx.save();ctx.translate(P(0),P(0));ctx.rotate(-Math.PI/4);
    let field=bg;
    if(mode==='edition'){
      field=ctx.createLinearGradient(0,top,0,-top);
      field.addColorStop(0,winter?'#426b5a':'#506884');field.addColorStop(.42,bg);field.addColorStop(1,winter?'#16352f':'#19283a');
    }
    ctx.fillStyle=field;roundRect(ctx,left,top,w,h,flat?0:(heritage?.19:.11)*u);ctx.fill();
    ctx.strokeStyle=line;ctx.lineWidth=(flat?.055:.039)*u;
    roundRect(ctx,left+.09*u,top+.09*u,w-.18*u,h-.18*u,(heritage?.13:.03)*u);ctx.stroke();
    if(heritage || mode==='edition'){
      ctx.lineWidth=.025*u;ctx.strokeStyle=line;ctx.globalAlpha=.58;
      for(const y of [-1,1]){
        ctx.beginPath();ctx.moveTo(left+.38*u,y*(h/2-.19*u));ctx.lineTo(-left-.38*u,y*(h/2-.19*u));ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    const word='MONOPOLY';
    const fontSize=(heritage?.98:1.04)*u;
    ctx.font=heritage?'bold '+fontSize+'px Georgia, serif':(flat?'900 ':'800 ')+fontSize+'px Arial, sans-serif';
    const mt=ctx.measureText(word), y=((mt.actualBoundingBoxAscent||fontSize*.74)-(mt.actualBoundingBoxDescent||0))/2;
    const squeeze=Math.min(1,(w-1.05*u)/mt.width);
    ctx.save();ctx.scale(squeeze,1);
    if(mode==='edition'){
      ctx.fillStyle=winter?'#122822':'#121d2c';
      ctx.fillText(word,0,y+.052*u);
    }
    ctx.fillStyle=ink;ctx.fillText(word,0,y);ctx.restore();
    if(heritage){
      ctx.fillStyle=line;
      for(const x of [left+.27*u,-left-.27*u]){ctx.beginPath();ctx.moveTo(x,-.08*u);ctx.lineTo(x+.065*u,0);ctx.lineTo(x,.08*u);ctx.lineTo(x-.065*u,0);ctx.closePath();ctx.fill();}
    }
    const name=winter?'North Pole Edition':'Star Wars Edition';
    const ed=fitText(ctx,name.toUpperCase(),w*.9,1,.39*u,.23*u,800);
    drawLines(ctx,ed,0,h/2+.39*u,800,winter?LINE:'#d2e2f8');
    ctx.restore();return true;
  }


  // Classic print uses the same master board in both renderers. The flat TV view turns its far edge to face the viewer.
  function classicPrintChoice(){ return TH?.id === 'classic' ? 'box' : null; }
  function classicFlatChoice(){ return 'far'; }
  const classicFlatCache = new Map();
  function flatBoardPrint(board,theme){
    const orientation=classicFlatChoice();
    if (!orientation || !theme?.id || board?.length !== 40) return null;
    const before=TH, paperBefore=BOARD_BG;
    try{
      const key=theme.id+':'+orientation+':box:'+board.map(x=>[x.name,x.color,x.price,x.tax,!!x.owner].join('/')).join('|')+':'+(document.fonts?.status||'loaded');
      if(classicFlatCache.has(key))return classicFlatCache.get(key);
      const src=paintBoard(board,1400,theme,orientation).toDataURL();
      if(!src.startsWith('data:image/png'))return null;
      if(classicFlatCache.size>=4) classicFlatCache.clear();
      classicFlatCache.set(key,src);
      return src;
    }catch{return null;}
    finally{TH=before;BOARD_BG=paperBefore;}
  }
  // Keep the Classic-only API for existing comparison and tests.
  const classicBoardPrint = (board, theme) => theme?.id === 'classic' ? flatBoardPrint(board, theme) : null;
  // Compact classic banker with the hat brim seated in front of the forehead.
  function classicBanker(ctx,x,y,u){
    const p=(str,fill='#1c2221',edge=false)=>{
      const path=new Path2D(str);ctx.fillStyle=fill;ctx.fill(path);
      if(edge){ctx.lineWidth=2.4;ctx.strokeStyle='#1c2221';ctx.stroke(path);}
    };
    ctx.save();ctx.translate(x,y);ctx.scale(u/32,u/32);
    const paper='#fffaf0', ink='#1c2221';
    ctx.lineJoin='round';ctx.lineCap='round';
    ctx.strokeStyle=ink;ctx.lineWidth=3;
    ctx.stroke(new Path2D('M72 78L89 27Q96 21 98 28 Q99 31 96 34'));
    p('M5 73Q9 63 27 58L44 57Q53 62 57 66L72 48L80 53L66 76L64 81H6Z');
    p('M70 49Q72 44 77 42L80 35Q81 33 84 34L84 43Q88 40 89 42Q93 45 86 50L80 54Z',paper,true);
    p('M24 39Q21 40 22 46Q23 50 28 50Q31 56 38 60Q45 64 53 59Q60 55 61 49Q67 47 66 43L62 38L60 34Q46 39 24 39Z',paper,true);
    p('M21 30L18 9Q17 5 24 4L52 2Q57 2 57 7L55 28L65 27Q69 27 69 30Q69 35 60 38Q45 44 25 40Q18 39 15 36Q12 32 21 30Z');
    p('M20 23Q37 26 56 21L55 26Q38 31 20 27Z','#6a7470');
    p('M37 45a1.6 1.6 0 1 1 3.2 0a1.6 1.6 0 1 1 -3.2 0M52 43a1.6 1.6 0 1 1 3.2 0a1.6 1.6 0 1 1 -3.2 0');
    ctx.lineWidth=1.45;
    ctx.stroke(new Path2D('M59 43a5.4 5.4 0 1 1-10.8 0a5.4 5.4 0 1 1 10.8 0M58 46q3 1 3 4'));
    p('M49 50Q45 46 42 49Q38 53 32 50Q37 57 43 55L49 52Q55 57 60 51Q56 53 53 49Z');
    p('M31 57L40 63L51 58L47 77H34Z',paper);
    p('M33 61L40 64L47 60L47 68L40 66L33 70Z','#b8242f');
    ctx.restore();
  }

  function paintClassicPrint(ctx,u,P,choice){
    const box=choice==='box';
    const w=(box?8.32:8.61)*u,h=(box?1.75:1.52)*u;
    const x=-w/2,y=-h/2;
    ctx.save();ctx.translate(P(0),P(0));ctx.rotate(-Math.PI/4);
    if(box)classicBanker(ctx,-1.16*u,y-2.59*u,u);
    // Bold shop-red printed panel, with contrast at its perimeter instead of on each glyph.
    ctx.fillStyle=box?'#2b2724':'#762a32';
    roundRect(ctx,x-.035*u,y+.035*u,w+.07*u,h+.09*u,box?.12*u:.045*u);ctx.fill();
    ctx.fillStyle=box?'#d01727':'#b82030';
    roundRect(ctx,x,y,w,h,box?.08*u:0);ctx.fill();
    ctx.strokeStyle=box?'#fff8ed':'#ffebc4';
    ctx.lineWidth=(box?.06:.038)*u;
    roundRect(ctx,x+.105*u,y+.102*u,w-.21*u,h-.204*u,box?.028*u:0);ctx.stroke();
    if(!box){
      for(const i of [-1,1]){
        ctx.fillStyle='#ffebc4';
        const px=i*(w/2-.46*u);
        ctx.beginPath();ctx.moveTo(px-.10*u,0);ctx.lineTo(px,-.10*u);ctx.lineTo(px+.10*u,0);ctx.lineTo(px,.10*u);ctx.fill();
      }
    }
    ctx.font=font(900,(box?1.49:1.25)*u);
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    const label='MONOPOLY',m=ctx.measureText(label),pad=(box?.66:1.34)*u;
    ctx.save();ctx.scale(Math.min(1,(w-pad)/m.width),1);
    ctx.fillStyle=box?'#fffdf5':'#fff5da';
    ctx.fillText(label,0,((m.actualBoundingBoxAscent||1.04*u)-(m.actualBoundingBoxDescent||0))/2);
    ctx.restore();
    if(!box){
      ctx.font=font(760,.29*u);
      ctx.fillStyle='#513f34';
      ctx.letterSpacing=(.035*u)+'px';
      ctx.fillText('PROPERTY TRADING GAME',0,(h/2+.43*u));
    }
    ctx.restore();
  }

  function paintLogo(ctx, u, P) {
    const classicPrint=classicPrintChoice();
    if(classicPrint){paintClassicPrint(ctx,u,P,classicPrint);return;}
    if (subjectWordmark(ctx,u,P,TH?.id)) return;
    if(alternateBoardLogo(ctx,u,P)) return;
    const w = 7.55 * u, h = 1.79 * u, r = 0.14 * u;
    ctx.save();
    ctx.translate(P(0), P(0));
    ctx.rotate(-Math.PI / 4);
    // soft printed shadow under the banner
    ctx.fillStyle = 'rgba(20,40,24,.16)';
    roundRect(ctx, -w / 2 + 0.06 * u, -h / 2 + 0.09 * u, w, h, r); ctx.fill();
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#ee3a2e'); g.addColorStop(0.55, '#d61f22'); g.addColorStop(1, '#b8141a');
    ctx.fillStyle = g;
    roundRect(ctx, -w / 2, -h / 2, w, h, r); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.06 * u;
    roundRect(ctx, -w / 2 + 0.11 * u, -h / 2 + 0.11 * u, w - 0.22 * u, h - 0.22 * u, r * 0.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.02 * u;
    roundRect(ctx, -w / 2, -h / 2, w, h, r); ctx.stroke();
    ctx.font = font(800, 1.22 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const word = 'MONOPOLY', mt = ctx.measureText(word), ww = mt.width;
    const sq = Math.min(1, (w - 0.8 * u) / ww);
    // Centre the ink itself (cap tops to baseline), not the font's line box.
    const asc = mt.actualBoundingBoxAscent || 0.72 * 1.22 * u, desc = mt.actualBoundingBoxDescent || 0;
    const y = (asc - desc) / 2;
    ctx.scale(sq, 1);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.16 * u; ctx.strokeStyle = '#1b0b0b'; ctx.strokeText(word, 0.04 * u, y + 0.045 * u);
    ctx.lineWidth = 0.1 * u; ctx.strokeText(word, 0, y);
    ctx.fillStyle = '#ffffff'; ctx.fillText(word, 0, y);
    ctx.scale(1 / sq, 1);
    if (TH && TH.sub) { // the edition line under the banner, like "Hawley, Minnesota Edition"
      const ed = fitText(ctx, TH.id === 'starwars' ? 'Star Wars Edition' : TH.sub, w * 0.95, 1, 0.42 * u, 0.24 * u, 800);
      drawLines(ctx, ed, 0, h / 2 + 0.36 * u, 800, ({starwars:'#d2e2f8',space:'#d9ece9',potter:'#f2e3be'}[TH?.id] || LINE));
    }
    ctx.restore();
  }
  // Faint printed-card grain over the whole board (a small tile, repeated: cheap to make).
  function paintGrain(ctx, size) {
    const tile = newCanvas(128, 128), tx = tile.getContext('2d');
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; k < 900; k++) {
      tx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,30,10,.05)';
      tx.fillRect(Math.floor(rnd() * 128), Math.floor(rnd() * 128), 1 + Math.floor(rnd() * 2), 1);
    }
    const pat = ctx.createPattern && ctx.createPattern(tile, 'repeat');
    if (!pat) return;
    ctx.save(); ctx.fillStyle = pat; ctx.fillRect(0, 0, size, size); ctx.restore();
  }


  const illustratedSquares=[1,3,6,8,9,11,13,14,16,18,19,21,23,24,26,27,29,31,32,34,37,39];
  const tileAssignments={"classic":"port city pagoda pine manor gate wall bridge castle tower city horse manor arena ocean wharf hut pine state temple park wharf","hawley":"vehicle cliff food food cup cup cup river book book arena food cup arena tower book city river falls woods peak flag","fm":"city city hut pine arena tower book woods spacecraft course city ship book tower arena clock manor dome sign tower city course","northpole":"ball peak candy woodhut candy pine fire flake hut snowman manor wave candy snowman ornament gift bell vehicle gift cookie manor woodhut","world":"pagoda gate peak peak falls pyramid dome cliff castle temple spire statue dome opera arena pyramid tower wall peak clock liberty tower","companies":"shoe food food wave hut vehicle cup shoe castle arena city cup sign city vehicle star nebula port circle city spacecraft fruit","space":"cliff station planet planet planet comet planet planet lava planet planet planet ringed peak ringed ringed planet planet nebula nebula star nebula","lotr":"hut door hut manor tower bridge gate woods pine manor wall tower river wall wharf manor peak ship gate tower castle lava","starwars":"cliff dome peak river pine port woods palace cup dome city lava arena station ocean temple manor station nebula planet temple city","parks":"herd cliff river cave dune cliff woods peak swamp cactus arch canyon spires peak peak woods peak peak pine canyon cliff geyser","potter":"manor bridge hut temple hut gate cup city manor candy hut pine hut arena manor temple dome door dome tower book castle","golf":"dune peak wharf dune ocean pine gate cliff course village cliff river woods manor flag dune wall pine cliff bridge ocean woods"};
  const tileAliases={"horse":"woods","state":"pine","park":"woods","circle":"planet","palace":"dome","herd":"woods","cave":"arch","dune":"cliff","swamp":"river","cactus":"woods","canyon":"cliff","spires":"spire","geyser":"falls","village":"manor"};
  const tileMotifs={};
  Object.assign(tileMotifs,{"peak":["M1 27 15 6l8 10L31 3l16 24Z","M10 14l5-8 5 7-6-2zm14 0 7-11 10 15-10-7z"],"cliff":["M1 27h6V13l10-4 8 2 5-7h13v23Z","M6 18h32v2H6zm8-6 10 2 8-4h10v2H32l-8 4-10-2z"],"arch":["M3 27l3-15 8-5h22l7 6 2 14H34l-2-11-7-3-8 3-3 11z","M9 13l7-5h19l5 5h-8l-8-2-8 2z"],"falls":["M1 27V8h12l8 5h21v14z","M16 12l6 1h14v11l5 3H11l7-5z"],"river":["M0 25Q9 17 20 19T48 8v9Q35 27 28 24T0 29z","M0 27Q10 23 21 22t27-9v2Q35 26 22 24T0 29z"],"pine":["M6 20l9-15 9 15h-5l7 7H3l7-7zm17 0L32 2l10 18h-4l7 7H21l7-7z","M11 17l4-12 6 11-6-4zm16-1 5-14 6 14-6-5z"],"woods":["M2 25V12h10v13h4V8h12v17h3V11h13v14z","M1 11q3-8 7-4 4-4 9 5H1zm12-3q4-9 9-5 4-2 9 6zm16 3q4-9 10-5 4 0 7 6z"],"hut":["M8 15h32v13H8zM3 16 24 3l21 13z","M15 19h5v6h-5zm13 0h6v6h-6zM24 7l14 9H10z"],"woodhut":["M11 13h26v15H11zm-5 1L24 2l18 12z","M12 13 24 6l12 7zm6 5h6v6h-6zm8 0h6v6h-6zm-13 8h23"],"manor":["M4 13l10-8 10 6 10-6 10 8v15H4z","M8 15h7v5H8zm13 0h7v5h-7zm13 0h7v5h-7zM22 22h5v6h-5z"],"tower":["M18 2h12l-1 6v20H19V8zm-6 22h24v4H12z","M21 11h6v4h-6zm0 7h6v4h-6z"],"dome":["M2 18h9c0-12 26-12 26 0h9v10H2z","M12 18q12-13 24 0zm-6 4h7v4H6zm12 0h7v4h-7zm14 0h10v4H32z"],"city":["M2 27V15h6V9h9v8h5V3h8v13h6V8h9v19z","M10 12h4v3h-4zm15-6h3v4h-3zm14 5h4v4h-4zM10 20h4v3h-4zm15-4h3v5h-3z"],"castle":["M3 7h5v4h5V7h5v8h12V7h5v4h5V7h5v21H3z","M17 19q7-5 14 0v9H17zm-7-3h3v5h-3zm24 0h3v5h-3z"]});
Object.assign(tileMotifs,{"bridge":["M1 22h46v5H1zM4 22V10h6v12zm34 0V10h6v12z","M10 12q14 14 28 0v3q-14 14-28 0z"],"pyramid":["M1 27 16 8l11 19zm18 0L33 4l14 23z","M33 4v23H19zM16 8v19H1z"],"pagoda":["M4 11 24 4l20 7H4zm5 8 15-6 15 6H9zm-6 9 21-7 21 7z","M20 8h8v20h-8zm-8 4h24v2H12zm2 8h20v2H14z"],"cup":["M7 8h26v16q-13 9-26 0zM32 10h7q10 7 0 13h-7z","M9 9q12-7 23 0-12 5-23 0zM35 13h4q5 4 0 7h-4z"],"bell":["M9 21q6-4 6-12 0-7 9-7t9 7q0 8 6 12v3H9z","M22 24a3 3 0 1 0 6 0zM18 11q0-5 5-6v3q-2 0-2 4z"],"candle":["M18 13h12v15H18zM24 2q10 8 0 12-7-4 0-12z","M23 14h4v14h-4zM24 7q4 4 0 6-3-2 0-6z"],"candy":["M12 28V9q0-7 10-7 11 0 11 8h-7q0-3-4-3-3 0-3 4v17z","M12 15l7-4v5l-7 4zm0 9 7-4v5l-6 3zM20 2q6-1 12 5l-4 4-3-4-5 1z"],"cookie":["M24 2a13 13 0 1 1 0 26 13 13 0 1 1 0-26","M16 11h3v3h-3zm13-3h3v3h-3zm1 11h3v3h-3zm-11 1h3v3h-3z"],"ball":["M23 3a12 12 0 1 1 0 24 12 12 0 1 1 0-24","M17 9q6-4 10 0-7 0-10 7z"],"snowman":["M24 13a8 8 0 1 1 0 16 8 8 0 1 1 0-16M24 4a6 6 0 1 1 0 12 6 6 0 1 1 0-12","M17 4h14v3H17zm2-4h10v4H19zm-2 13h14v4H17zm6 5h3v2h-3z"],"flake":["M22 1h4v28h-4zM9 5l32 17-2 4L7 9zM7 22 32 7l7-2 2 4L9 26z","M23 3h2v24h-2zm-11 5 24 13-1 2L11 10zm0 14L35 8l1 2-23 14z"],"gift":["M5 10h38v17H5zM3 6h42v7H3z","M21 6h6v21h-6zm0 0-7-5-5 3 4 5 8-3zm6 0 7-5 5 3-4 5-8-3z"],"ornament":["M24 7a11 11 0 1 1 0 22 11 11 0 1 1 0-22M19 3h10v6H19z","M15 14q9-4 18 0v3q-10-5-18 0zm0 7q10-4 18 0v3q-9-4-18 0z"],"planet":["M24 3a12 12 0 1 1 0 24 12 12 0 1 1 0-24","M15 9q10-3 17 0l2 3q-10-4-20 1zm-1 8q10-3 20 0v3q-10-4-20 0z"]});
Object.assign(tileMotifs,{"ringed":["M24 3a12 12 0 1 1 0 24 12 12 0 1 1 0-24","M3 20Q23 3 45 8l1 3Q25 6 5 23z"],"station":["M8 20h32v7H8zm10-13h12v13H18zM4 6h11v9H4zm29 0h11v9H33z","M19 8h10v5H19zm-10 5h24v2H9zm2 10h5v2h-5zm17 0h7v2h-7z"],"port":["M2 16h44l-9 9H11zM17 7h14v10H17z","M5 17h38l-5 4H10zm15-7h8v5h-8z"],"comet":["M1 24 26 9q5-7 11-3 9 7-1 14L5 28z","M27 11q5-6 10-3 6 5-2 9zm-21 14 17-9 2 3-16 8z"],"nebula":["M3 24Q17 9 26 11T44 2q-1 13-11 17T3 27z","M9 23q15-9 23-9t10-8q-4 11-13 12T9 23z"],"star":["M24 2l4 10 11 1-8 7 3 9-10-6-10 6 3-9-8-7 11-1z","M24 5v16l-8 4 3-7-6-4 8-1z"],"spacecraft":["M1 16l13-6 10 2L36 5l10 10-10 10-12-6-10 2z","M25 13l11-5 6 7-6 6-11-5zM7 16l9-3v6z"],"wharf":["M1 20h46v6H1zM5 9h11v11H5zm17 4h9v7h-9zm13-8h8v15h-8z","M0 27h48v2H0zm7-16h6v5H7zm30-4h4v5h-4z"],"flag":["M6 27h35v2H6zm12-25h3v24h-3zm4 1 19 4-19 8z","M22 6l14 2-14 5z"],"course":["M1 22Q11 12 21 18T47 14v12H1zM24 3h3v19h-3zm4 1 14 3-14 6z","M8 22q8-4 12 0-6 4-12 0zm23 0q7-4 12 0-6 3-12 0z"],"ocean":["M0 15Q7 9 13 15t12 0 12 0 11 0v13H0z","M0 22q7-6 13 0t12 0 12 0 11 0v2q-5-4-11 0t-12 0-12 0-13 0z"],"lights":["M4 23Q12 6 21 15T43 4q-4 14-14 17T4 27z","M4 23q8-13 16-7t20-7q-5 9-16 10T4 23z"],"lava":["M1 27 17 8l7 5 6-7 17 21z","M22 11l2 2 6-7 9 11-8-6-6 6-6-3zm1 9 3-5 4 8 9 4H23z"],"torch":["M19 17h10l-3 12h-4zm5-16q12 11 1 17-11-3-7-11 2 2 3 0z","M24 6q6 7 0 11-5-3 0-11z"]});
Object.assign(tileMotifs,{"gate":["M5 10h10v18H5zM33 10h10v18H33zM13 3h22v10H13z","M18 13h3v15h-3zm6 0h3v15h-3zm6 0h3v15h-3z"],"wall":["M1 17h46v11H1zM3 10h8v8H3zm15 0h9v8h-9zm16 0h10v8H34z","M3 21h44v2H3zm4 3h2v3H7zm13 0h2v3h-2zm14 0h2v3h-2z"],"door":["M11 28V12q0-10 13-10t13 10v16z","M16 28V12q0-6 8-6t8 6v16zm10-11h3v3h-3z"],"spire":["M9 26h31v3H9zm9-5 6-19 6 19h4v6H14v-6z","M22 14h4v5h-4zm-2 8h8v3h-8z"],"temple":["M2 10 24 2l22 8zm3 15h38v3H5zM9 11h30v4H9zm2 4h4v10h-4zm10 0h5v10h-5zm12 0h5v10h-5z","M11 8l13-5 13 5z"],"liberty":["M14 26h22v3H14zm7 0 1-9-5-6 2-2 5 4 3-5 2 2-2 7 3 9zm5-21h2v5h-2zm-1-4h3v4h-3z","M24 19h3l2 6h-5z"],"opera":["M1 25h46v3H1zm4-2Q8 7 18 3l4 20zm13 0Q20 3 31 5l3 18zm15 0Q37 9 43 9l3 14z","M14 10l4-7 4 20h-4zM27 9l4-4 3 18h-4z"],"arena":["M2 17q24-15 44 0v9H2z","M6 19h5v5H6zm9 0h5v5h-5zm9 0h5v5h-5zm10 0h7v5h-7z"],"clock":["M19 2h10v5h5v21H14V7h5z","M24 9a5 5 0 1 1 0 10 5 5 0 1 1 0-10zm-4 13h8v4h-8z"],"statue":["M8 10h32v5H8zM21 1h6v22h-6zM16 23h16v5H16z","M23 4h2v17h-2zm-13 7h10v2H10zm17 0h11v2H27z"],"wind":["M15 27 23 8l8 19zM1 24l17-8v3L1 27zM28 15l17-10v3L28 19z","M23 8l3 19h-5z"],"sign":["M21 5h5v23h-5zM6 7h36v13H6z","M10 10h27v2H10zm0 5h19v2H10z"],"ship":["M2 20h44l-7 8H9zM23 2h2v18h-2zm-17 15L21 4v13zm21-10 11 10H27z","M5 21h36l-4 4H10z"],"vehicle":["M3 17l5-8h29l8 8v6H3z","M11 10h11v6H8zm14 0h10l5 6H25zm-13 12a4 4 0 1 0 8 0m12 0a4 4 0 1 0 8 0"]});
Object.assign(tileMotifs,{"food":["M4 15Q8 5 24 9t20 6v9H4z","M5 17h38v2H5zm1 4h36v2H6zM15 12h3v2h-3zm13 0h3v2h-3z"],"shoe":["M4 19h10l5-11h10l5 8 10 4v6H4z","M6 23h36v2H6zm15-12h9v2h-9zm-2 4h12v2H19z"],"book":["M4 6h17l4 3 4-3h15v19H29l-4 3-4-3H4z","M8 10h10v2H8zm0 5h10v2H8zm23-5h9v2h-9zm0 5h9v2h-9z"],"fruit":["M23 8q16-6 17 7-3 13-16 13T8 15Q9 4 23 8zM22 5q3-7 12-4-5 7-12 4z","M13 14q0-4 4-4v4z"],"wave":["M1 18q12-12 23 0 11 12 23-1v10H1z","M1 19q11-8 21 1t24 0v3q-12 9-25-1T1 22z"],"fire":["M17 14 22 2l3 11 6-4 5 10-6 8H16l-4-6z","M21 19l5-8 1 9 4-3-2 9h-8z"]});

  const authoredLandmarks={"starwars":{"1":["M1 27 13 16l10 2 3-6 17 12 4 3z","M12 17l14 2 5-7 5 2-4 9-19-2z","M28 8l9-3 8 6-6 4-12-3z"],"3":["M2 27V20h13v-4h8v4h5v7zm28 0v-6h11v6z","M3 13a5 5 0 1 1 10 0 5 5 0 1 1-10 0M18 10a4 4 0 1 1 8 0 4 4 0 1 1-8 0","M5 23h5v4H5zm12 0h6v4h-6zm19 0h4v4h-4z"],"6":["M1 27 12 12l7 4L29 3l18 24Z","M9 16l3-4 7 4 10-13 10 13-10-4-4 4-6 3-6-3z","M1 27h47v2H1z"],"8":["M0 24q10-7 18-4 10-2 18 1l12-2v10H0z","M9 23V8l-5-4 1-3 8 5 4-4 2 2-7 6v13zm23-1V4h4v9l5-4 2 2-7 7v4z","M2 26h16v1H2zm23-1h19v1H25z"],"9":["M4 27h40l-7-8-4-13-8 8-5-8-8 9z","M17 23V11h14v12h-5v-6h-4v6z","M7 27h35v2H7z"],"11":["M3 24q5-9 13-6 8-9 19-2 8 0 12 8z","M8 14h32l-10 6H18zM21 8h6v6h-6z","M6 14h36v2H6z"],"16":["M4 27V17h8V8h25v9h7v10z","M12 11q13-9 25 0zm7 10v-6h11v6H19z","M14 22h5v5h-5zm15 0h6v5h-6z"],"18":["M4 27V15l5-5h7V7h5V3h6v4h5v3h7l5 5v12z","M17 21q7-8 14 0v6H17zM7 16h4v5H7zm30 0h4v5h-4z","M14 10h20v2H14z"],"19":["M7 18h33l-7 6-9 4-9-4zM14 18v-5h7V9h4v9m6 0V6h4v12","M11 19h25l-5 3H17z","M3 27q5-4 11 0h20l9-2 4 4H3z"],"24":["M1 27h46v2H1zM8 23v-8h8v8zm28 0v-8h4v8z","M5 16q7-12 17 0zm11-2q9-15 19 0zm13 2q8-11 16 0z","M4 25h41v2H4z"],"26":["M0 27q13-9 22-4t26-6v12H0z","M15 26V12l-9-4 2-2 8 3 3-8 2 1-1 9 9-4 1 2-10 6v10z","M27 26h17v1H27z"],"32":["M18 27h12l-3-9-3-3-3 3z","M32 1 19 9h6l-8 11 18-13h-7z","M4 26h10v2H4zm31 0h8v2h-8z"],"34":["M24 2a13 13 0 1 1 0 26 13 13 0 1 1 0-26","M28 5a5 5 0 1 1 0 10 5 5 0 1 1 0-10M12 14h24v2H12z","M29 8a2 2 0 1 1 0 4 2 2 0 1 1 0-4"],"37":["M3 26h42v3H3zm7-3V12h4v11zm6 0V9h4v14zm6 0V4h4v19zm6 0V9h4v14zm6 0V12h4v11z","M9 23h30v2H9zm13-10h4v10h-4z","M23 6h2v4h-2z"],"39":["M1 28V13h6V8h5v11h4V6h4v13h3V2h4v18h5V7h5v11h4V10h5v18z","M1 27h46v2H1zm6-14h3v3H7zm17-7h2v4h-2zm11 4h2v4h-2z","M3 23h36v2H3z"]},"northpole":{"1":["M1 27h46v2H1zM10 14a6 6 0 1 1 0 12 6 6 0 1 1 0-12M24 12a7 7 0 1 1 0 14 7 7 0 1 1 0-14M38 15a5 5 0 1 1 0 10 5 5 0 1 1 0-10","M7 17q3-3 7 0-4-1-7 3zm14-2q3-3 7 0-5-1-7 4z"],"3":["M4 7h40v5l-6 13-3-12-6 9-3-9-7 15-3-15-5 9-3-10H4z","M5 7h38v2H5zm13 6 1 8 3-8z"],"8":["M5 15 24 3l19 12H5zm2 0h34v13H7z","M8 15 24 5l16 10-8-4-8 2-8-2zm4 4h6v5h-6zm18 0h6v5h-6z","M21 19h6v9h-6z"],"11":["M3 16q6-10 19-7-5 10-19 10zm42 0q-6-10-19-7 5 10 19 10zM21 7h5v18h-5z","M24 15a4 4 0 1 1 0 8 4 4 0 1 1 0-8m-7 0a3 3 0 1 1 0 6 3 3 0 1 1 0-6m14 0a3 3 0 1 1 0 6 3 3 0 1 1 0-6"],"16":["M4 15 23 3l20 12zm3 0h34v13H7z","M16 18h16v10H16zm-6-4 13-8 14 8z","M24 19v8h2v-8z"],"19":["M1 27V17l7-6 7 6v10zm15 0V11l8-8 8 8v16zm17 0V17l7-5 7 5v10z","M3 19h5v3H3zm16-5h4v5h-4zm7 0h3v5h-3zm11 5h5v3h-5z","M22 23h4v4h-4z"],"24":["M4 27l8-13h-4l8-12 9 13h-4l8 12zm24 0 6-10h-3l7-10 6 10h-3l6 10z","M12 12l4-10 7 10-7-3zm23 4 3-9 5 9-5-2z"],"31":["M5 15 24 3l19 12zm1 0h36v12H6z","M13 16h22v11H13zm-3-2 14-8 15 8z","M16 23h14l4-5 1 1-4 6H15z"],"37":["M4 13l11-9 9 7 10-7 10 9v15H4z","M7 15h7v6H7zm14 0h6v6h-6zm13 0h7v6h-7z","M21 22h6v6h-6z"],"39":["M4 14 24 2l20 12zm4 0h32v14H8zM34 4h5v8h-5z","M7 14 24 4l17 10-8-3-9 2-9-2zM12 18h7v6h-7zm17 0h7v6h-7z","M21 19h6v9h-6zM34 4h5v2h-5z"]},"parks":{"1":["M4 24C6 18 12 17 16 19L21 14 30 15 36 11 40 12 43 17 39 20 37 26H34L33 21H22L20 26H17L17 22 12 22 10 26H7Z","M18 19L23 16 30 17 34 15 33 19 28 21H21Z","M37 13L41 11 42 13 40 14Z"],"3":["M0 27L6 20 11 20 16 11 22 20 27 17 33 8 38 17 41 17 48 27Z","M3 26L8 22H12L16 18 20 22 27 21 33 17 40 23 48 26Z","M8 25L18 23 23 24 34 21 39 24 47 25Z"],"6":["M0 22L10 19 16 22 24 18 38 21 48 18V27H0Z","M4 22L10 8 16 22H13V24H7V22ZM29 21L33 11 38 21H35V23H31V21Z","M11 24C19 27 32 27 43 22L39 27 23 29 16 28Z"],"8":["M1 27L5 14 11 8 19 7 24 4 34 8 41 11 47 27Z","M10 27L12 18 18 14 24 13 30 14 36 20 38 27Z","M15 15L20 19 26 17 32 19 27 21 23 20 19 22Z"],"9":["M0 27C12 25 17 12 28 10 36 8 41 15 48 18V27Z","M0 25C17 23 27 17 48 21V27H0Z","M27 8A4 4 0 1 0 27 0 4 4 0 1 0 27 8Z"],"11":["M0 27L9 23 16 17 25 20 36 22 48 22V27Z","M21 20L23 9H30L32 21ZM22 8L27 3 32 8Z","M25 11H28V15H25ZM32 9L45 7V12Z"],"13":["M0 25L9 15 15 17 22 9 28 15 36 12 48 22V28H0Z","M0 24L11 20 20 22 28 17 39 19 48 16V27H0Z","M9 28C18 23 25 26 24 22 34 23 31 27 26 29Z"],"14":["M0 24L9 17 15 17 25 7 34 14 40 13 48 21V28H0Z","M0 20C16 15 19 23 31 17 39 13 44 16 48 15V19C35 18 35 24 22 23 11 22 5 25 0 24Z","M4 27L9 18 14 27ZM34 27L40 17 46 27Z"],"16":["M2 26L9 21 22 19 29 20 37 17 47 18 42 23 32 25 18 26 12 29Z","M16 21L22 21 20 24H16ZM23 20L29 21 27 23 22 23Z","M0 21L2 9 4 20 6 13 8 21ZM41 14L43 6 45 13 48 8 47 15Z"],"18":["M23 27L22 19 13 15 11 9 14 8 16 13 23 16 24 6H28L28 13 35 10 37 5 40 6 38 13 28 17 29 27Z","M9 11L7 8 9 6 11 8 12 4 15 4 15 7 18 7 16 11ZM22 8L21 4 24 5 25 1 28 3 28 5 31 4 30 8Z","M35 8L33 4 37 5 39 1 42 2 41 5 44 4 43 7Z"],"19":["M5 27L9 15 15 7 22 5 32 7 39 15 43 27H33L29 17 25 14 20 15 16 20 14 27Z","M9 21L14 12 20 8 30 9 35 13 31 12 23 10 17 13 14 18Z","M0 28L13 26 21 28 34 26 48 28Z"],"21":["M0 27V14L7 11 11 4 21 6 23 22 27 23 30 10 38 7 47 12 48 27Z","M0 20L8 17 13 8 17 10 16 24 22 28H0ZM29 26L34 11 40 10 48 14V20L39 17 36 26Z","M16 28C24 24 31 24 41 25L35 28 24 29Z"],"23":["M0 27L4 18 8 17 9 9 14 8 16 14 21 13 24 25 28 19 29 11 35 9 39 18 44 20 48 27Z","M5 21L10 17 10 13 14 12 15 19 20 17 22 24 11 23ZM29 23L31 15 35 13 36 19 43 23Z","M0 27L12 25 22 27 36 24 48 26V29H0Z"],"24":["M0 22L10 15 17 17 27 6 33 12 39 11 48 22V27H0Z","M19 18L27 6 33 12 39 11 44 17 38 15 35 17 31 13 29 16 26 12Z","M3 24L14 25 26 23 35 24 45 22 42 26 30 28 15 27Z"],"26":["M0 27L7 20 12 21 20 9 24 4 29 8 32 15 38 17 48 27Z","M15 19L24 4 29 8 32 16 25 12 23 17 20 13Z","M2 27L13 24 24 20 27 21 34 24 48 27Z"],"27":["M0 26L6 13 10 22 15 10 20 23 25 16 31 24 37 12 43 24 48 21V29H0Z","M5 9L13 5 19 7 25 3 35 7 43 6 38 10 26 9 20 11Z","M2 27C14 19 27 28 40 24L37 27 25 28 13 26 5 29Z"],"29":["M0 27L8 16 13 17 21 9 24 12 32 4 40 18 44 17 48 27Z","M14 17L21 9 24 12 32 4 37 13 32 10 28 14 25 14 22 12 19 15Z","M3 27L8 20 13 27ZM32 27L39 18 45 27Z"],"31":["M0 27L8 21 13 13 17 17 23 4 28 12 31 10 36 21 43 18 48 27Z","M15 18L23 4 28 12 31 10 34 17 30 14 27 16 24 10 21 16Z","M0 27L17 25 24 26 35 24 48 27V29H0Z"],"32":["M15 28L18 19 12 18 19 14 16 13 22 8 20 7 25 1 30 8 28 9 35 15 31 15 38 21 31 22 34 28Z","M22 28L23 18 25 17 25 8 27 13 27 21 29 28Z","M9 27L6 26 10 18 14 26H12V29H9ZM36 27L42 16 47 27H44V29H40V27Z"],"34":["M0 8L17 8 23 12 31 12 38 7 48 7V26H0Z","M0 13H13L21 16 31 16 39 12H48V16H41L34 20H19L12 17H0Z","M0 22H13L24 24 33 20 41 20 34 24 26 28 16 25H0Z"],"37":["M0 28V14L6 7 15 5 22 9 26 18 31 21 35 14 41 13 48 19V28Z","M4 17L7 9 15 7 21 10 22 15 17 12 10 12 7 17Z","M19 13L22 15 21 21 25 28H22L19 22Z"],"39":["M0 26C10 21 16 21 24 23 34 19 40 20 48 24V28H0Z","M22 26L21 18 17 14 20 13 24 16 26 13 24 10 27 9 30 15 26 20 28 25Z","M23 11C16 10 17 6 22 6 23 2 27 1 30 4 35 4 37 8 32 10L28 10 26 7Z"]},"world":{"1":["M3 26h42v2H3zM7 25v-7l4-5 4 5v7h3V14l6-10 6 10v11h3v-7l4-5 4 5v7z","M20 15h8v2h-8zM21 20h6v5h-6zM9 20h4v5H9zM35 20h4v5h-4z","M5 28h38v1H5z"],"3":["M2 27V3l8 3 4-2 6 5h8l7-5 5 3 6-4v24z","M12 26V15l12-6 12 6v11h-5v-9h-3v9h-8v-9h-3v9z","M20 14h8l-4-4zM22 24v-5h4v5z"],"6":["M0 26L14 10l6 3L30 3l18 23z","M2 26h41v2H2zM11 23h18v2H11zM16 20h15v2H16zM21 17h14v2H21z","M22 17v-4l4-3 4 3v4zM33 20v-3l3-2 3 2v3z"],"8":["M2 27 15 13l4-6 11-1 5 5 11 16z","M15 13l4-6 11-1 5 5-6 2-3-3-4 5-3-4z","M3 27h42v1H3z"],"9":["M1 8h16l7 4 7-2h16v5H30l-7 4-6-6H1zM1 26h46v2H1z","M16 13l6 6 6-2-2 8H8l8-7zM35 14h4l-5 11h-4zM43 14h4l-6 11h-4z","M4 23h8v1H4zM20 22h5v1h-5zM30 27h11v1H30z"],"11":["M4 27v-3h5v-4h5v-4h5v-4h10v4h5v4h5v4h5v3zM20 11V7h8v4z","M21 13h6l5 14H16z","M9 24h30v1H9zM14 20h20v1H14zM19 16h10v1H19z"],"13":["M5 26V8l2-4 2 4v18h3v-9h4v-4c3-6 13-6 16 0v4h4v9h3V8l2-4 2 4v18z","M15 20h18v6H15zM18 14c3-6 9-6 12 0z","M21 23h6v3h-6zM4 27h40v1H4z"],"14":["M0 27 5 22l3-7 6-5h23l5 7 6 10z","M10 16l4-6h23l3 4H14zM3 25l11-5 13 2 13-5 5 8z","M6 27h35v1H6z"],"16":["M4 27l7-10h5V8l3-5 3 5v7h6V6l3-5 3 5v10h4l6 11z","M10 27v-6l6-4 5 4v6h4v-8l6-3 6 3v8z","M17 11h3v4h-3zM30 8h2v4h-2zM28 22h3v5h-3z"],"18":["M4 25h40v3H4zM6 13l18-8 18 8zM8 14h32v3H8zM10 17h4v8h-4zM18 17h4v8h-4zM26 17h4v8h-4zM34 17h4v8h-4z","M11 12l13-5 13 5zM6 25h36v1H6z","M7 28h34v1H7z"],"19":["M6 27V16l2-9 2 9v4h3V12l3-9 3 9v8h3V13l2-8 2 8v7h3v-8l3-9 3 9v8h3v-4l2-9 2 9v11z","M12 25v-4l4-3 4 3v4h8v-4l4-3 4 3v4z","M22 22h4v5h-4zM15 11h2v3h-2zM31 11h2v3h-2z"],"21":["M17 27h14v2H17zM20 25l1-13-10 1-6-4 2-2 8 2 6-2 1-4h4l1 4 6 2 8-2 2 2-6 4-10-1 1 13z","M22 23V11l2-2 2 2v12z","M18 25h12v2H18z"],"23":["M4 27V8l2-2 2 2v19h4v-9h5v-4l7-8 7 8v4h5v9h4V8l2-2 2 2v19z","M17 16c0-4 5-6 7-9 2 3 7 5 7 9zM14 20h20v6H14z","M21 26v-5l3-2 3 2v5zM3 28h42v1H3z"],"24":["M3 26h42v2H3zM9 25c8-2 14-11 14-18 5 6 8 12 8 18zM24 25c7-3 10-10 10-16 6 4 9 10 9 16z","M4 25c7-3 10-8 13-13 2 5 2 10-1 13zM21 25c4-5 6-9 6-13l4 13zM33 25c4-4 5-7 5-10l4 10z","M8 29h11v1H8zM27 29h13v1H27z"],"26":["M3 26V14l7-4 4-4h14l9 4 7 4v12z","M6 14l9-5h12l11 5zM4 17h39v2H4zM4 23h39v1H4z","M8 22v-2l2-1 2 1v2zM16 22v-2l2-1 2 1v2zM24 22v-2l2-1 2 1v2zM32 22v-2l2-1 2 1v2z"],"27":["M2 27 18 8l11 19zM19 27 34 11l12 16z","M2 27 18 8v19zM19 27l15-16v16z","M5 28h38v1H5z"],"29":["M12 28v-3h6v-5h3v-7h2V8h2V3h1V1h1v13h2v8h3v3h4v3z","M24 10h1v15h-1zM22 16h1v8h-1zM20 22h1v3h-1z","M10 28h28v1H10z"],"31":["M1 28v-4l10-2 5-8 8-1 7 4 8-4v-6h7v10l-12 5-8-4-7 1-5 7z","M2 24l10-3 4-8 8-1 7 4 8-4v-4h2v5l-10 6-7-4-7 1-5 8-10 2z","M40 6V4h2v2h2V4h2v3h-7V4h1zM18 11V9h2v2h2V9h2v3z"],"32":["M1 27 15 17l9-13 9 13 14 10z","M17 14l7-10 7 10-5-2-2 4-3-4z","M4 27h40v1H4z"],"34":["M16 28h16v-2h-3V12h2V9h-2l-5-8-5 8h-2v3h2v14h-3z","M21 13h6v13h-6zM21 9l3-5 3 5z","M24 13a2 2 0 1 0 .01 0zM23 20h2v5h-2z"],"37":["M15 28h19v-3h-6l-2-6 3-5-2-3-1-4 1-2-3 1-3-2 1 4-1 4-4-2-4-7-2 1 3 9 6 3v8h-5z","M21 24v-8l3-4 1 4-2 8zM17 26h15v1H17z","M10 4l-1-2 2-2 2 2-1 2zM21 7l-2-2 3 1 2-3 1 3 4-1-3 3z"],"39":["M7 28h34v-1h-6L26 6l-1-5h-2l-1 5-9 21H7z","M15 27h5l2-7h4l2 7h5l-4-9H19zM21 14h6l-3-8z","M17 17h14v2H17zM13 23h22v2H13z"]},"lotr":{"1":["M2 27Q9 13 20 18Q31 5 46 24V28H2Z","M4 24Q13 15 21 21Q32 11 44 24H36Q26 19 21 24Q11 20 4 25Z","M10 25V22A3 3 0 0 1 16 22V25ZM27 25V20A4 4 0 0 1 35 20V25Z"],"3":["M3 26Q8 13 19 13Q22 7 30 12Q39 14 45 26V28H3Z","M8 24Q14 15 23 15Q36 12 42 24H35A10 10 0 0 0 15 24Z","M17 24A8 8 0 0 1 33 24V26H17ZM24 7L29 2L31 9Z"],"6":["M2 25L9 22L11 13L16 6L22 11L24 4L31 12L33 7L40 12L43 25L46 28H2Z","M3 24Q15 20 24 23Q34 26 45 21V25Q34 30 23 26Q10 23 3 27Z","M13 15H18V20H13ZM28 13H33V18H28Z"],"8":["M4 27V14L14 6L22 12L30 3L44 13V27Z","M8 14L14 8L22 15L30 5L41 14H32L29 10L24 16H17L14 12L10 16Z","M12 18H17V23H12ZM27 18H34V27H27ZM39 17H42V22H39Z"],"9":["M2 27L12 21L17 16L21 19L29 13L38 20L46 27Z","M16 19V13H19V9H23V14H27V9H30V15H35V21L29 17L24 22Z","M7 26L17 22L23 24L28 21L36 24L42 27Z"],"11":["M2 28L2 19L9 15L12 4L15 14L21 12L24 3L27 12L33 14L36 5L40 16L46 20V28H35V24Q24 12 13 24V28Z","M4 22L11 17L20 16L24 8L28 16L38 18L44 22L35 21Q24 13 13 21Z","M4 28Q13 25 24 27Q34 29 44 26V28Q33 30 24 29Q12 28 4 29Z"],"13":["M3 27L9 9L16 4L23 8L30 2L38 8L46 27H32V18Q24 7 16 18V27Z","M11 26V17Q24 2 37 17V26H33V18Q24 8 15 18V26Z","M19 27V20Q24 14 29 20V27H27V21Q24 18 21 21V27Z"],"14":["M4 27L8 21L7 12L4 8L12 11L16 4L18 11L23 13L26 5L30 10L36 3L37 12L42 8L41 20L46 27H35L34 16L29 19L29 27H21L22 18L15 16L15 27Z","M9 13L14 7L16 14L22 15L27 9L30 14L35 8L37 16L31 17L27 15L22 18L16 16Z","M10 19H19V21H10ZM29 21H38V23H29ZM18 11H28V12H18Z"],"16":["M2 27L5 21L3 16L9 12L11 5L15 12L20 10L22 2L25 9L29 11L31 5L36 13L43 13L41 20L46 27H35L32 22L29 27H20L18 21L15 27Z","M7 17L12 10L15 17L20 14L23 6L25 15L30 17L33 10L40 18L35 18L32 21L25 18L23 24L20 18L16 20L12 16Z","M19 16L22 15L21 18ZM26 15L29 16L27 18Z"],"18":["M2 28L11 22L17 20V12L25 5L33 12V18L39 21L46 28Z","M14 16L25 6L36 16L31 14L25 11L19 14Z","M23 17H27V21H23ZM24 5V2H28L30 4H26V5Z"],"19":["M2 28L5 17L13 12L20 14L24 18L31 18L34 11L38 5L44 12L46 28Z","M7 25V18H11V20H15V17H19V22H35V18H39V15H42V26H29V23H24V26Z","M16 27V23H20V27ZM36 23V20H39V23Z"],"21":["M2 27L8 23L15 24L18 20L20 12L19 6L22 8L24 2L26 8L29 6L28 12L30 20L33 24L39 23L46 27Z","M17 25L22 13L24 7L26 13L30 25H27L25 15L24 12L23 15L21 25Z","M23 18H25V21H23ZM6 25L13 24L17 26H6Z"],"23":["M2 26Q9 20 15 23Q22 26 30 22Q38 18 46 23V28H2Z","M4 24Q10 22 16 24Q22 28 32 24Q39 21 44 23L43 25Q37 23 32 26Q24 29 16 26Q10 24 4 26Z","M11 22L9 18L12 13L15 18L13 22ZM24 20L22 16L25 11L28 16L26 20ZM36 21L35 17L38 14L40 17L39 21Z"],"24":["M3 27V12H7V8H11V13H16V21H19V15L24 10L29 15V21H34V13H38V8H42V12H46V27H36V24Q30 18 24 24Q18 18 12 24V27Z","M7 16H14V19H7ZM21 16L24 13L27 16V19H21ZM36 16H43V19H36Z","M3 27Q11 25 18 27Q27 30 35 27Q42 25 46 26V28Q41 27 35 29Q26 30 18 29Q12 27 3 29Z"],"26":["M3 25L7 22V13L15 8L23 13V22H26V10L35 4L44 12V22L46 25Z","M5 14L15 8L24 14H20L15 11L9 14ZM24 12L35 4L45 12H40L35 8L30 12Z","M9 25H12V29H9ZM18 24H21V29H18ZM30 24H33V29H30ZM39 24H42V29H39Z"],"27":["M2 27V19L9 14L16 19V14L21 10L25 14V10L31 4L37 10V18L42 14L46 19V27Z","M6 22H11V25H6ZM18 17H23V21H18ZM28 12H35V15H28ZM39 21H43V24H39Z","M28 27V20A3 3 0 0 1 34 20V27ZM30 9L31 5L33 9Z"],"29":["M2 28L12 15L18 17L28 3L38 14L46 28Z","M12 24L22 16L28 4L32 16L40 25H34L30 19L28 13L25 19L20 24Z","M20 28V23L24 19L28 23V28H26V24L24 22L22 24V28Z"],"31":["M3 23L8 25H22V10L26 2V25H35L44 23L40 28H9Z","M19 6L21 21H8Q17 14 19 6ZM29 8Q32 17 39 21H29Z","M4 28Q14 26 24 28Q36 30 44 27V28Q34 30 24 29Q12 27 4 29Z"],"32":["M2 27L8 21V12L13 8L16 11L19 8L20 17H28L29 8L32 11L35 8L40 12V21L46 27Z","M17 25V19H31V25H28V22H26V25H22V22H20V25ZM9 19V14H12V19ZM36 19V14H39V19Z","M3 27L14 23L17 27ZM31 27L34 23L45 27Z"],"34":["M3 28L10 25L16 24L19 16L22 12L20 8L22 9L24 6L26 9L28 8L26 12L29 16L32 24L39 25L46 28Z","M17 26L21 16L24 13L27 16L31 26H27L25 20H23L21 26Z","M16 6Q24 0 32 6Q24 11 16 6ZM23 5V8H25V5Z"],"37":["M2 28L5 24H11V20H16V16H22V12H27V8H31V5H34V12H38V17H41V22H45V28Z","M5 25H43V26H5ZM11 21H40V22H11ZM16 17H37V18H16ZM22 13H33V14H22Z","M31 8V2H36L38 3L36 5H33V8Z"],"39":["M2 28L9 22L16 14L19 9H30L34 15L40 20L46 28Z","M12 25L20 13L23 12L25 17L21 21L22 26L19 28H16L18 24L18 20Z M28 15L37 22L40 27H35L33 23L29 22Z","M17 7Q12 4 18 2Q24 0 27 3Q33 1 36 5Q34 8 28 7Q24 9 17 7Z"]}};
  function tileMotif(id,index) {
    index = propertyArtKey(id,index);
    const override=subjectDesigns[id]?.motifs?.[index] || authoredLandmarks[id]?.[index];
    if(override)return override;
    const code=(tileAssignments[id]||tileAssignments.classic).split(' ')[illustratedSquares.indexOf(index)];
    return tileMotifs[tileAliases[code]||code]||tileMotifs.hut;
  }
  const groupPalette=['#8d6855','#6b95a3','#947187','#a67955','#a76360','#a28f56','#547e70','#527595'];
  const tiers=[0,0,1,1,1,2,2,2,3,3,3,4,4,4,5,5,5,6,6,6,7,7];
  const customAccents={northpole:['#8f6559','#699b9b','#877789','#9c725d','#9b5860','#a68b50','#4f8069','#577287'],starwars:['#646982','#688ba9','#697fa5','#618ca4','#657d99','#7997b4','#547f91','#4b6c98'],parks:['#87685b','#6894a2','#8a7680','#aa8c62','#a26759','#a28b67','#5a7d72','#4d7185'],lotr:['#847359','#74988c','#85776d','#aa8b63','#9b6858','#ac955d','#5a7668','#566e79'],world:['#93694e','#688d9a','#8e7582','#ac825c','#946960','#ad9870','#688d71','#526e87']};
  const tileMode = new URLSearchParams(window.location.search).get('monopoly-property-art')==='wash' ? 'wash' : 'badge';
  function paintTileMotif(ctx,id,sp,x,y,w,h) {
    const index=illustratedSquares.indexOf(sp.i);
    const local=localPropertyArt[id]?.[sp.i];
    if(local&&index>=0&&w>=1&&h>=1){
      ctx.save();ctx.translate(x,y);ctx.scale(w/48,h/30);
      for(const [fill,d] of local){ctx.fillStyle=fill;ctx.fill(new Path2D(d),'evenodd');}
      ctx.restore();
      return;
    }
    if(index<0 || w<1 || h<1)return;
    if(id==='companies' && paintCompanyMark(ctx,sp.i,x,y,w,h))return;
    const pal=subjectColors(id,sp);
    const base=pal?.[0] || groupPalette[4];
    const motif=tileMotif(id,sp.i);
    ctx.save();ctx.translate(x,y);ctx.scale(w/48,h/30);
    for(let i=0;i<motif.length;i++){
      if(!motif[i])continue;
      ctx.fillStyle=pal?.[i] || (i===0?shade(base,-.1):i===1?shade(base,.32):shade(base,-.30));
      ctx.fill(new Path2D(motif[i]));
    }
    ctx.restore();
  }
  // Reserve text using the actual font fit and line positions; prices and names
  // cannot be covered even by a large image in a narrow three-line property.
  function paintTileArt(ctx,sp,w,d,u,y,fit,priceY,stage){
    const id=TH?.id || 'classic';
    if(id==='classic')return;
    const artW=Math.min(w*.82,u*1.02);
    if(tileMode==='wash'){
      if(stage!=='under')return;
      const top=-d/2+u*.409, bottom=d/2-u*.055, edge=w*.044;
      ctx.save();ctx.beginPath();ctx.rect(-w/2+edge,top,w-2*edge,bottom-top);ctx.clip();
      const base=subjectColors(id,sp)?.[0] || '#778693';
      ctx.globalAlpha=.12;ctx.fillStyle=base;ctx.fillRect(-w/2+edge,top,w-2*edge,bottom-top);
      ctx.globalAlpha=.20;
      const inkHeight=(bottom-top)*.93;
      paintTileMotif(ctx,id,sp,-w*.59,top+(bottom-top-inkHeight)/2,w*1.18,inkHeight);
      ctx.globalAlpha=.43;
      ctx.fillStyle=BOARD_BG;
      ctx.fillRect(-w/2+edge,top,w-2*edge,Math.max(.08*u,y+(fit.lines.length-.45)*fit.size-top));
      ctx.fillRect(-w/2+edge,priceY-u*.145,w-2*edge,u*.29);
      ctx.restore();return;
    }
    if(stage!=='over')return;
    const lo=y+(fit.lines.length-1)*fit.size*1.02+fit.size*.58+u*.045;
    const hi=priceY-u*.135;
    const room=hi-lo;
    if(room < u*.09)return;
    const h=Math.min(u*.45,room);
    const aw=Math.min(artW,h*1.78);
    ctx.save();ctx.beginPath();ctx.rect(-w/2+u*.04,lo,w-u*.08,room);ctx.clip();
    paintTileMotif(ctx,id,sp,-aw/2,lo+(room-h)/2,aw,h);
    ctx.restore();
  }
  function paintCell(ctx, u, P, sp, orientation) {
    const c = cell(sp.i);
    ctx.save();
    ctx.translate(P(c.x), P(c.z));
    const far=orientation==='far'&&c.side===2&&!c.corner;
    ctx.rotate(far?0:c.rot);
    const w = c.w * u, d = c.d * u, X = (v) => v * u;
    const northPole = TH?.id === 'northpole';
    const cornerStock = {
      hawley: ['#e4edef','#d9e4eb'], fm: ['#e4edef','#d9e4eb'],
      world: ['#ede6d4','#e0ebed'], companies: ['#e9eef2','#e0e5e9'],
      space: ['#d6e2ed','#dce3f1'], lotr: ['#efe1bb','#dcc99c'],
      starwars: ['#cfd7e3','#b8c5d7'], parks: ['#e6e9d7','#d2e2c1'],
      potter: ['#eedfc5','#ded1de'], golf: ['#e1ebdc','#d4e5d5'],
    }[TH?.id];
    if (cornerStock && c.corner) {
      ctx.fillStyle = cornerStock[sp.type === 'free' ? 1 : 0];
      ctx.fillRect(-w / 2, -d / 2, w, d);
    }
    if (northPole && c.corner) {
      const cornerPaper = { go: '#f7e1dc', jail: '#efe5dd', free: '#d9ede1', gotojail: '#efd4d0' };
      ctx.fillStyle = cornerPaper[sp.type] || BOARD_BG;
      ctx.fillRect(-w / 2, -d / 2, w, d);
    }
    v4TileStock(ctx,w,d,u,sp);
    ctx.lineWidth = X(0.022);
    ctx.strokeStyle = LINE;
    if (!c.corner) ctx.strokeRect(-w / 2, -d / 2, w, d);
    const nameMax = X(0.86);
    const priceY = X(0.66);
    const priceText = sp.price && (!orientation||!sp.owner) ? money(sp.price) : '';
    const drawPrice = (txt, y) => { ctx.font = font(700, X(0.17)); ctx.fillStyle = LINE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, y == null ? priceY : y); };
    if (sp.type === 'property') {
      ctx.fillStyle = bandColor(sp.color);
      // The printed separator is the proper border of the color band. The
      // parallel line outside the band came from the transparent DOM overlay.
      // Keep the approved far-row edge plain in screen-upright preview mode.
      ctx.fillRect(-w / 2, -d / 2, w, X(0.38));
      if (!far) {
        const ruleY = -d / 2 + X(0.38);
        ctx.beginPath(); ctx.moveTo(-w / 2, ruleY); ctx.lineTo(w / 2, ruleY); ctx.stroke();
      }
      const fit = fitPropertyPrint(ctx, sp.name, u);
      const labelY=-d/2+X(.45)+fit.size/2;
      paintTileArt(ctx,sp,w,d,u,labelY,fit,priceY,'under');
      drawLines(ctx,fit,0,labelY,800,LINE);
      paintTileArt(ctx,sp,w,d,u,labelY,fit,priceY,'over');
      drawPrice(priceText);
    } else if (sp.type === 'chance') {
      const ink = CHANCE_INK[[7, 22, 36].indexOf(sp.i) >= 0 ? [7, 22, 36].indexOf(sp.i) : 0];
      const fc = fitText(ctx, deckName('chance'), nameMax, 2, X(0.2), X(0.12), 800);
      drawLines(ctx, fc, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.font = font(800, X(1.22));
      ctx.lineWidth = X(0.05); ctx.strokeStyle = LINE; ctx.lineJoin = 'round';
      ctx.strokeText('?', 0, X(0.16));
      ctx.fillStyle = ink; ctx.fillText('?', 0, X(0.16));
    } else if (sp.type === 'chest') {
      const fh = fitText(ctx, deckName('chest'), nameMax, 2, X(0.17), X(0.11), 800);
      drawLines(ctx, fh, 0, -d / 2 + X(0.18), 800, LINE);
      ctx.save(); ctx.translate(0, X(0.36)); paintChest(ctx, u, 1.08, 1.00, 1.10); ctx.restore();
    } else if (sp.type === 'tax') {
      const lux = sp.i === 38 || (sp.i !== 4 && /lux/i.test(sp.name));
      const fit = fitText(ctx, sp.name, nameMax, 2, X(0.19), X(0.12), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.save(); ctx.translate(0, X(0.12)); (lux ? ICON.ring : ICON.diamond)(ctx, u, 1.25); ctx.restore();
      drawPrice('PAY ' + money(sp.tax));
    } else if (sp.type === 'station') {
      const fit = fitText(ctx, sp.name, nameMax, 2, X(0.17), X(0.11), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.save(); ctx.translate(0, X(0.13)); if(!v4Icon(ctx,u,1.0,sp.i)) printIcon(ctx, u, 1.0, 0, ICON.train); ctx.restore();
      drawPrice(priceText);
    } else if (sp.type === 'utility') {
      // by square, not by name, so renamed themes keep the right picture
      const water = sp.i === 28 || (sp.i !== 12 && /water/i.test(sp.name));
      const fit = fitText(ctx, sp.name, nameMax, 2, X(0.17), X(0.11), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.save(); ctx.translate(0, X(water ? 0.14 : 0.1)); if(!v4Icon(ctx,u,0.98,sp.i)) printIcon(ctx, u, water ? 1.0 : 0.92, 1, water ? ICON.tap : ICON.bulb); ctx.restore();
      drawPrice(priceText);
    } else if (c.corner) {
      paintCorner(ctx, u, c, sp, orientation === 'far');
    }
    ctx.restore();
  }

  // Two lines for a corner name: "Free Parking" -> FREE / PARKING; one word stays on the second line.
  function cornerWords(name, a, b) {
    const w = String(name || (a + ' ' + b)).trim().split(/\s+/);
    if (w.length < 2) return ['', w[0].toUpperCase()];
    let best = 1, bestLen = Infinity; // split where the longer line is shortest
    for (let c = 1; c < w.length; c++) { const L = Math.max(w.slice(0, c).join(' ').length, w.slice(c).join(' ').length); if (L < bestLen) { bestLen = L; best = c; } }
    return [w.slice(0, best).join(' ').toUpperCase(), w.slice(best).join(' ').toUpperCase()];
  }
  // Use actual glyph height, rather than font line-height: the paper gaps
  // survive fallback fonts, small 2D boards and perspective on the 3D print.
  function cornerInk(ctx, u, text, y, fontSize, maxW, color, weight = 850) {
    ctx.font = font(weight, fontSize * u);
    ctx.fillStyle = color;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(text);
    const ascent = m.actualBoundingBoxAscent ?? fontSize * u * .72;
    const descent = m.actualBoundingBoxDescent ?? 0;
    ctx.fillText(text, 0, y*u + (ascent-descent)/2, maxW*u);
  }
  function paintClassicGo(ctx, u, red) {
    // The top .20 units are intentionally unprinted for waiting pawns.
    cornerInk(ctx, u, 'COLLECT ' + money(200).toUpperCase(), -.415, .192, 1.34, LINE, 900);
    cornerInk(ctx, u, 'SALARY AS YOU PASS', -.232, .112, 1.36, LINE, 800);
    cornerInk(ctx, u, 'GO', .085, .60, 1.13, red, 930);
    // Red directional arrow has an explicit .14-unit frame inset at every resolution.
    ctx.save(); ctx.scale(u,u);
    const arrow = new Path2D('M.67 .495H-.27V.425L-.685 .573L-.27 .702V.635H.67Z');
    ctx.fillStyle = red; ctx.fill(arrow); ctx.strokeStyle = LINE;
    ctx.lineWidth = .024; ctx.lineJoin = 'round'; ctx.stroke(arrow);
    ctx.restore();
  }
  function paintClassicSign(ctx, u, words, parking, editionArt) {
    const y = parking ? .475 : .505;
    cornerInk(ctx, u, words[0], -y, .251, 1.10, LINE);
    if (!editionArt || !v4Icon(ctx, u, parking ? .90 : .79, parking ? 'park' : 'jail')) {
      if (parking) (editionArt ? ICON[TH?.freeIcon] || ICON.car : ICON.car)(ctx, u, .90);
      else printIcon(ctx, u, .79, 3, ICON.badge);
    }
    cornerInk(ctx, u, words[1], y, .251, 1.10, LINE);
  }
  function paintCorner(ctx, u, c, sp, upright) {
    const X = (v) => v * u;
    // In the 45-degree frame the square is a diamond: at distance y from the centre there is 2 * (1.2 - |y|) of room.
    const txt = (t, y, px, color, weight) => {
      ctx.font = font(weight || 800, X(px)); ctx.fillStyle = color || LINE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const room = X(upright ? C * .86 : 2 * (C * 0.707 - Math.abs(y) - px * 0.45) * 0.9), wd = ctx.measureText(t).width;
      ctx.save(); ctx.translate(0, X(y)); if (wd > room) ctx.scale(room / wd, room / wd); ctx.fillText(t, 0, 0); ctx.restore();
    };
    if (sp.type === 'go') {
      const classicPrint=classicPrintChoice();
      const red=classicPrint==='box'?'#d01727':classicPrint==='press'?'#b82030':'#e0302a';
      if (classicPrint || upright) { paintClassicGo(ctx, u, red); return; }
      // red arrow along the outer edge, pointing the way the tokens travel
      ctx.save();
      ctx.fillStyle = red; ctx.strokeStyle = LINE; ctx.lineWidth = X(0.025); ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(X(0.66), X(0.5)); ctx.lineTo(X(-0.28), X(0.5)); ctx.lineTo(X(-0.28), X(0.36)); ctx.lineTo(X(-0.7), X(0.6));
      ctx.lineTo(X(-0.28), X(0.84)); ctx.lineTo(X(-0.28), X(0.7)); ctx.lineTo(X(0.66), X(0.7)); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.rotate(c.diag - c.rot);
      ctx.translate(0, X(-.16));
      txt('COLLECT ' + money(200).toUpperCase(), -0.5, 0.17);
      txt('SALARY AS YOU PASS', -0.32, 0.12, LINE, 700);
      ctx.font = font(800, X(0.7)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = X(0.05); ctx.strokeStyle = LINE; ctx.lineJoin = 'round';
      ctx.strokeText('GO', 0, X(0.08)); ctx.fillStyle = red; ctx.fillText('GO', 0, X(0.08));
      ctx.restore();
    } else if (sp.type === 'jail') {
      // the corner is drawn in world-aligned coordinates: orange cell at the inner corner, the L strip outside
      ctx.save();
      ctx.rotate(-c.rot);
      const b = JAIL_BOX, ox = c.x, oz = c.z;
      const bx = X(b.x0 - ox), bz = X(b.z0 - oz), bw = X(b.x1 - b.x0), bh = X(b.z1 - b.z0);
      ctx.fillStyle = TH?.id === 'northpole' ? '#e5b2ad' : TH?.id === 'starwars' ? '#a3b1c5' : '#f7941d';
      ctx.fillRect(bx, bz, bw, bh);
      ctx.lineWidth = X(0.03); ctx.strokeStyle = LINE; ctx.strokeRect(bx, bz, bw, bh);
      // window with bars
      ctx.fillStyle = '#fff4e0';
      const wx = bx + bw * 0.2, wz = bz + bh * 0.3, ww = bw * 0.6, wh = bh * 0.42;
      ctx.fillRect(wx, wz, ww, wh);
      ctx.fillStyle = LINE;
      for (let n = 0; n <= 4; n++) ctx.fillRect(wx + n * ww / 4 - X(0.02), wz, X(0.04), wh);
      ctx.fillRect(wx, wz, ww, X(0.035)); ctx.fillRect(wx, wz + wh - X(0.035), ww, X(0.035));
      ctx.font = font(800, X(0.17)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = LINE;
      const jin = fitText(ctx, (TH && TH.jailIn) || 'In', bw * 0.9, 1, X(0.17), X(0.1), 800);
      drawLines(ctx, jin, bx + bw / 2, bz + bh * 0.16, 800, LINE);
      const jw = fitText(ctx, (TH && TH.jailWord) || 'Jail', bw * 0.92, 1, X(0.17), X(0.1), 800);
      drawLines(ctx, jw, bx + bw / 2, bz + bh * 0.86, 800, LINE);
      // JUST along the west strip (reads from the west), VISITING along the south strip (reads from the south)
      ctx.font = font(800, X(0.2));
      ctx.save(); ctx.translate(X(-H + 0.225 - ox), X(CORE + (H - 0.45 - CORE) / 2 - oz)); ctx.rotate(Math.PI / 2); ctx.fillText('JUST', 0, 0); ctx.restore();
      ctx.save(); ctx.translate(X(-CORE - (H - 0.45 - CORE) / 2 - ox + 0.05), X(H - 0.225 - oz)); ctx.fillText('VISITING', 0, 0); ctx.restore();
      ctx.restore();
    } else if (sp.type === 'free') {
      ctx.save();
      ctx.rotate(upright ? -c.rot : c.diag - c.rot);
      const fw = cornerWords(sp.name, 'Free', 'Parking');
      if (classicPrintChoice() || upright) { paintClassicSign(ctx,u,fw,true,upright && !classicPrintChoice()); ctx.restore(); return; }
      txt(fw[0], -0.44, 0.28);
      const ic = ICON[(TH && TH.freeIcon) || 'car'] || ICON.car;
      ctx.save(); ctx.translate(0, X(0.0)); if(!v4Icon(ctx,u,1.12,"park")) ic(ctx, u, 1.1); ctx.restore();
      txt(fw[1], 0.42, 0.28);
      ctx.restore();
    } else if (sp.type === 'gotojail') {
      ctx.save();
      ctx.rotate(upright ? -c.rot : c.diag - c.rot);
      const gw = /^go to /i.test(sp.name || '') ? ['Go to', sp.name.slice(6)] : ['Go to', (TH && TH.jailWord) || 'Jail'];
      if (classicPrintChoice() || upright) { paintClassicSign(ctx,u,gw.map(w=>w.toUpperCase()),false,upright && !classicPrintChoice()); ctx.restore(); return; }
      txt(gw[0].toUpperCase(), -0.44, 0.28);
      ctx.save(); ctx.translate(0, X(0.0)); if(!v4Icon(ctx,u,1.03,"jail")) printIcon(ctx, u, 1.0, 3, ICON.badge); ctx.restore();
      txt(gw[1].toUpperCase(), 0.44, 0.28);
      ctx.restore();
    }
  }

  // Centre pieces: the two decks (straight, not tilted) and where the dice land.
  const DECK_W = 2.0, DECK_D = 1.28;
  const DECKS = [
    // turned 45 degrees to lie square to the logo, like the printed board
    { deck: 'chest', x: -3.03, z: -3.03, yaw: Math.PI / 4, label: 'COMMUNITY CHEST', color: '#ffd23f', ink: '#3b2a00' },
    { deck: 'chance', x: 3.03, z: 3.03, yaw: Math.PI / 4, label: 'CHANCE', color: '#f7941d', ink: '#2b1500' }
  ];

  // ---------------------------------------------------------------- three.js scene
  let renderer = null, scene = null, camera = null, root = null, sun = null, hemi = null, maxAniso = 1;
  let host = null, built = '', skinKey = '';
  let boardMesh = null, logo = null, tableMesh = null, hl = null, arrow = null;
  const geo = {}, mats = {};
  const toks = {}; // pid -> token record
  const owners = {}; // cell -> { mesh, pid }
  const houses = {}; // cell -> { group, n }
  const morts = {}; // cell -> mesh
  const pops = []; // floating +$ / -$ sprites
  const coins = []; // gold coins flying from payer to payee (rent, payouts)
  let diffed = null; // the last view object diff() saw
  let MOT = 'full'; // host's Motion setting: full, quick or off
  let overAt = 0; // when the game-over orbit may start (after the last move plays out)
  const beats = []; // camera beats
  let dice = null, card3d = null;
  let prevV = null, lastV = null, lastOpts = {};
  let loopOn = false, rafId = null, lastFrame = 0, slowFrames = 0, quality = 2, envTex = null;
  let tvBox = false; // a smart TV or TV stick runs the page itself: no extra render scale, smaller board picture
  let prDrop = 0, shadowUntil = 0; // render-scale steps taken back on a slow machine; redraw shadows until then
  // Render scale: the screen's own pixel ratio, and a bit above it on 1x screens (most TVs) so the board's small
  // print stays crisp. A pixel budget keeps a modest laptop on a big TV smooth, and if frames still run slow
  // while things move, adaptQuality steps the scale down before it drops shadows.
  function pixelRatio() {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const floor = Math.min(1, dpr);
    if (quality <= 0) return floor;
    const want = dpr < 1.5 && !tvBox ? dpr * (quality >= 2 ? 1.5 : 1.25) : dpr;
    const w = host ? Math.max(10, host.clientWidth) : 1920, h = host ? Math.max(10, host.clientHeight) : 1080;
    const fit = Math.sqrt((quality >= 2 ? 5.5e6 : 3.4e6) / (w * h));
    return Math.max(floor, Math.floor((Math.min(2, want, fit) - prDrop) * 4) / 4);
  }
  // Cheap devices (TV sticks, smart TVs, small laptops) start one step lighter.
  function startQuality() {
    if (T.quality != null) return T.quality;
    if (typeof window !== 'undefined' && window.MO3D_QUALITY != null) return Number(window.MO3D_QUALITY);
    if (typeof navigator === 'undefined') return 2;
    const ua = navigator.userAgent || '';
    if (/SMART-TV|SmartTV|Tizen|Web0S|WebOS|NetCast|BRAVIA|HbbTV|CrKey|AFT[A-Z]|Android TV|GoogleTV|Roku|Viera|AQUOS/i.test(ua)) { tvBox = true; return 1; }
    if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) return 1;
    return 2;
  }
  const hud = { caption: '', captionKey: '', dice: null, diceKey: '', card: null, cardVisible: false, timers: [] };
  const cam = { theta: 0, pitch: 0.9, dist: 26, look: null, ready: false };
  let fitCache = {};
  let aspect = 16 / 9;

  function m(key, make) { if (!mats[key]) mats[key] = make(); return mats[key]; }
  function std(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.05 }, o || {})); }
  // A tiny painted 'room' the glossy pieces reflect: warm ceiling, two soft lamps, dark table.
  function makeEnv() {
    const cv = newCanvas(256, 128), x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#3a3330'); g.addColorStop(0.46, '#2a2421'); g.addColorStop(0.52, '#4a3a2e'); g.addColorStop(1, '#0e0806');
    x.fillStyle = g; x.fillRect(0, 0, 256, 128);
    [[64, 24, 22], [186, 30, 16], [120, 58, 40]].forEach(([cx, cy, r], k) => {
      const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, k < 2 ? 'rgba(255,250,240,1)' : 'rgba(255,240,220,.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = rg; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    });
    const tx = texture(cv, { noMips: true });
    tx.mapping = THREE.EquirectangularReflectionMapping;
    return tx;
  }
  // Glossy plastic for pawns, dice and houses: Phong + the painted room. Cheap, and works on WebGL1.
  function shiny(color, o) {
    const mt = new THREE.MeshPhongMaterial(Object.assign({ color, specular: 0x3a3a3a, shininess: 70 }, o || {}));
    if (envTex) { mt.envMap = envTex; mt.combine = THREE.AddOperation; mt.reflectivity = (o && o.reflectivity) || 0.3; }
    return mt;
  }
  function addMesh(parent, g, mt, x, y, z) {
    const me = new THREE.Mesh(g, mt);
    me.position.set(x || 0, y || 0, z || 0);
    me.castShadow = true; me.receiveShadow = true;
    parent.add(me);
    return me;
  }
  // Box with rounded edges (pushes the box vertices out onto a rounded shell).
  function roundedBox(w, h, d, r, seg) {
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal;
    const hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      c.set(clamp(v.x, -hw, hw), clamp(v.y, -hh, hh), clamp(v.z, -hd, hd));
      v.sub(c);
      if (v.lengthSq() < 1e-12) continue;
      v.normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      v.multiplyScalar(r).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }

  function init(canvasEl) {
    quality = startQuality();
    const opts = { antialias: quality > 0, alpha: true, powerPreference: 'high-performance' };
    if (canvasEl) { opts.canvas = canvasEl.canvas; opts.context = canvasEl.context; }
    renderer = new THREE.WebGLRenderer(opts);
    renderer.setPixelRatio(pixelRatio());
    renderer.shadowMap.enabled = quality > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // redrawn only while something moves (frame)
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    if (renderer.domElement && renderer.domElement.classList) renderer.domElement.className = 'mo3d-cv';
    maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 200);
    root = new THREE.Group();
    scene.add(root);
    hemi = new THREE.HemisphereLight(0xfff8ef, 0x6b5a48, 1.15);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff1dc, 2.1);
    sun.position.set(-7, 16, 9);
    sun.castShadow = quality > 0;
    sun.shadow.mapSize.set(quality >= 2 ? 2048 : 1024, quality >= 2 ? 2048 : 1024);
    const sc = sun.shadow.camera; sc.left = -10; sc.right = 10; sc.top = 10; sc.bottom = -10; sc.near = 2; sc.far = 45;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.5);
    fill.position.set(9, 6, -7);
    scene.add(fill);
    cam.look = new THREE.Vector3(0, 0, 0.6);
    try { envTex = makeEnv(); } catch (e) { envTex = null; }
    buildStatic();
  }

  function buildStatic() {
    // the board slab
    geo.house = new THREE.BoxGeometry(0.17, 0.13, 0.19);
    geo.roof = new THREE.CylinderGeometry(0.001, 0.145, 0.1, 4, 1);
    geo.roof.rotateY(Math.PI / 4);
    geo.roof.scale(1, 1, 0.88);
    geo.hotel = new THREE.BoxGeometry(0.46, 0.18, 0.22);
    geo.hotelRoof = new THREE.CylinderGeometry(0.001, 0.34, 0.11, 4, 1);
    geo.hotelRoof.rotateY(Math.PI / 4);
    geo.hotelRoof.scale(1, 1, 0.48);
    geo.strip = new THREE.BoxGeometry(0.86, 0.035, 0.1);
    geo.cornerStrip = new THREE.BoxGeometry(1.4, 0.035, 0.1);
    geo.mort = new THREE.PlaneGeometry(0.94, 1.62);
    geo.mort.rotateX(-Math.PI / 2);
    // pawn: a lathe profile, read bottom to top
    const prof = [[0, 0], [0.27, 0], [0.275, 0.03], [0.27, 0.07], [0.2, 0.1], [0.14, 0.15], [0.1, 0.26], [0.085, 0.37], [0.13, 0.41], [0.15, 0.44], [0.12, 0.47], [0.07, 0.49], [0, 0.49]];
    geo.pawn = new THREE.LatheGeometry(prof.map((q) => new THREE.Vector2(q[0], q[1])), 28);
    geo.head = new THREE.SphereGeometry(0.135, 24, 16);
    geo.shadowDisc = new THREE.CircleGeometry(0.3, 24); geo.shadowDisc.rotateX(-Math.PI / 2);
    geo.die = roundedBox(0.44, 0.44, 0.44, 0.07, 5);
    geo.card = new THREE.BoxGeometry(DECK_W * 0.98, 0.018, DECK_D * 0.98);
  }

  function classicChestMark(ctx, u, scale) {
    const layers = window.PG?.games?.monopoly?.classicChestLayers;
    if (!layers) return false;
    const k = u * scale / 48;
    ctx.save(); ctx.scale(k, k); ctx.translate(-24, -18);
    for (const [ink, d] of layers) {
      ctx.fillStyle = ink;
      ctx.fill(new Path2D(d));
    }
    ctx.restore();
    return true;
  }

  function paintChest(ctx, u, customScale, standardScale, symbolScale, ink) {
    // The same preference order as the 2D board: custom theme art first,
    // then the approved Classic chest wherever the old generic art appeared.
    if (v4Icon(ctx, u, customScale, 'chest')) return;
    if (printSymbols[TH?.id]) return printIcon(ctx, u, symbolScale, 2, ICON.chest, ink);
    if (!classicChestMark(ctx, u, standardScale)) ICON.chest(ctx, u, standardScale);
  }

  function deckFace(dk){
      const dc = newCanvas(512, 330), dx = dc.getContext('2d');
      dx.fillStyle = dk.color; dx.fillRect(0, 0, 512, 330);
      dx.strokeStyle = 'rgba(0,0,0,.55)'; dx.lineWidth = 10; roundRect(dx, 14, 14, 484, 302, 24); dx.stroke();
      dx.fillStyle = dk.ink; dx.textAlign = 'center'; dx.textBaseline = 'middle';
      const named = deckName(dk.deck);
      if (dk.deck === 'chance') {
        dx.font = font(800, 210); dx.fillText('?', 512 - 120, 170);
        const f1 = fitText(dx, named, 300, 2, 92, 46, 800);
        drawLines(dx, f1, 200, 170 - (f1.lines.length - 1) * f1.size * 0.5, 800, dk.ink);
      } else {
        dx.save(); dx.translate(408, 175); paintChest(dx, 260, 0.78, 0.72, 0.78, dk.ink); dx.restore();
        const f2 = fitText(dx, named, 250, 2, 74, 40, 800);
        drawLines(dx, f2, 172, 170 - (f2.lines.length - 1) * f2.size * 0.5, 800, dk.ink);
      }
    return dc;
  }

  // Board top texture + slab, logo, decks, table. Rebuilt only when the board names or skin change.
  function buildBoard(v, skin) {
    // These groups own their geometry, materials and texture uploads. Old
    // editions must not accumulate VRAM across in-room Board changes.
    const retired = { geometries: new Set(), materials: new Set(), textures: new Set() };
    ['board', 'decks', 'table'].forEach((name) => {
      const group = root.getObjectByName(name);
      if (!group) return;
      root.remove(group);
      group.traverse((obj) => {
        if (obj.geometry) retired.geometries.add(obj.geometry);
        for (const mat of [].concat(obj.material || [])) {
          retired.materials.add(mat);
          if (mat.map) retired.textures.add(mat.map);
        }
      });
    });
    Object.values(retired).forEach((resources) => resources.forEach((res) => res.dispose()));
    const big = renderer.capabilities.maxTextureSize >= 4096 && quality >= 1 && !tvBox ? 4096 : 2048; // the board's small print needs the big one
    shadowUntil = Infinity; // set back by the next frame
    const tex = texture(paintBoard(v.board, big, v.theme));
    const slabH = 0.24;
    const edge = std(TH?.id === 'starwars' ? '#526783' : TH?.id === 'northpole' ? '#62867a' : shade(BOARD_BG, -0.17), { roughness: 0.63 });
    const bottom = std('#2b2622', { roughness: 0.9 });
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.66, metalness: 0 });
    boardMesh = new THREE.Mesh(new THREE.BoxGeometry(S, slabH, S), [edge, edge, top, bottom, edge, edge]);
    boardMesh.position.y = -slabH / 2;
    boardMesh.receiveShadow = true; boardMesh.castShadow = true;
    boardMesh.name = 'board';
    // a thin dark lip under the board so it sits on the table instead of floating
    const lip = new THREE.Mesh(new THREE.BoxGeometry(S + 0.14, 0.05, S + 0.14), std(TH?.id === 'starwars' ? '#263651' : TH?.id === 'northpole' ? '#34574c' : '#1d2420', { roughness: 0.7 }));
    lip.position.y = -slabH / 2 + 0.022; // its bottom sits level with the board's
    lip.receiveShadow = true;
    boardMesh.add(lip);
    root.add(boardMesh);
    logo = null; // printed into the board texture (paintLogo)
    // decks
    const decks = new THREE.Group(); decks.name = 'decks';
    DECKS.forEach((dk) => {
      if (TH?.id && TH.id !== 'classic' && dk.deck === 'chest') dk = {...dk, color:'#75482d', ink:'#ffe7ae'};
      if (TH?.id === 'starwars' && dk.deck === 'chest') dk = {...dk, color:'#18243b', ink:'#daeaff'};
      const dc = deckFace(dk);
      const side = std(dk.color, { roughness: 0.7 });
      const paper = std('#f7f2e4', { roughness: 0.9 });
      const g = new THREE.Group();
      const stack = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, 0.2, DECK_D), [paper, paper, new THREE.MeshStandardMaterial({ map: texture(dc), roughness: 0.6 }), paper, paper, paper]);
      stack.position.y = 0.1; stack.castShadow = true; stack.receiveShadow = true;
      g.add(stack);
      const band = addMesh(g, new THREE.BoxGeometry(DECK_W + 0.004, 0.05, DECK_D + 0.004), side, 0, 0.17, 0);
      band.castShadow = false;
      g.position.set(dk.x, 0, dk.z);
      g.rotation.y = dk.yaw || 0;
      g.userData = dk;
      decks.add(g);
      dk.mesh = g; dk.faceTex = dc;
    });
    root.add(decks);
    // table under the board: a big soft disc that fades into the page background
    const tc = newCanvas(512, 512), tx = tc.getContext('2d');
    const tcol = skin === 'clean-dark' ? ['rgba(26,31,44,1)', 'rgba(26,31,44,0)'] : skin === 'clean' ? ['rgba(214,219,229,1)', 'rgba(214,219,229,0)'] : skin === 'party' ? ['rgba(58,26,92,1)', 'rgba(20,8,36,0)'] : ['rgba(92,52,32,1)', 'rgba(40,20,12,0)'];
    const rg = tx.createRadialGradient(256, 256, 30, 256, 256, 256);
    rg.addColorStop(0, tcol[0]); rg.addColorStop(0.55, tcol[0]); rg.addColorStop(1, tcol[1]);
    tx.fillStyle = rg; tx.fillRect(0, 0, 512, 512);
    if (skin === 'themed') { // wood grain
      tx.globalCompositeOperation = 'source-atop';
      for (let k = 0; k < 90; k++) { tx.strokeStyle = 'rgba(0,0,0,' + (0.04 + (k % 5) * 0.012) + ')'; tx.lineWidth = 1 + (k % 3); tx.beginPath(); tx.moveTo(0, k * 5.7); tx.bezierCurveTo(170, k * 5.7 + 6, 340, k * 5.7 - 6, 512, k * 5.7 + 2); tx.stroke(); }
      tx.globalCompositeOperation = 'source-over';
    }
    tableMesh = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshStandardMaterial({ map: texture(tc), transparent: true, roughness: 0.85, depthWrite: false }));
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.position.y = -0.245;
    tableMesh.receiveShadow = true;
    tableMesh.name = 'table';
    root.add(tableMesh);
    // current-square glow frame (one, moved around)
    if (!hl) {
      const sh = new THREE.Shape(); sh.moveTo(-0.5, -0.5); sh.lineTo(0.5, -0.5); sh.lineTo(0.5, 0.5); sh.lineTo(-0.5, 0.5); sh.closePath();
      const hole = new THREE.Path(); hole.moveTo(-0.43, -0.46); hole.lineTo(-0.43, 0.46); hole.lineTo(0.43, 0.46); hole.lineTo(0.43, -0.46); hole.closePath();
      sh.holes.push(hole);
      const hg = new THREE.ShapeGeometry(sh); hg.rotateX(-Math.PI / 2);
      hl = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      hl.position.y = 0.012;
      hl.renderOrder = 2;
      scene.add(hl);
      arrow = new THREE.Group();
      const cone = addMesh(arrow, new THREE.ConeGeometry(0.13, 0.26, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.4 }), 0, 0, 0);
      cone.rotation.x = Math.PI; cone.castShadow = false;
      scene.add(arrow);
    }
    // dice
    if (!dice) buildDice();
  }

  function dieFace(n) {
    const cv = newCanvas(128, 128), x = cv.getContext('2d');
    const g = x.createRadialGradient(64, 54, 10, 64, 64, 90); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ece6d8');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const P = { 1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[30, 30], [64, 64], [98, 98]], 4: [[34, 34], [94, 34], [34, 94], [94, 94]], 5: [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]], 6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]] }[n];
    P.forEach(([px, py]) => {
      x.fillStyle = n === 1 ? '#c8102e' : '#191c1b';
      x.beginPath(); x.arc(px, py, n === 1 ? 17 : 12.5, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(px - 3, py - 3, 4, 0, Math.PI * 2); x.fill();
    });
    return shiny('#ffffff', { map: texture(cv), shininess: 60, specular: 0x2a2a2a, reflectivity: 0.18 });
  }
  // BoxGeometry material order: +x, -x, +y, -y, +z, -z. Opposite faces add to 7.
  const DIE_FACES = [3, 4, 1, 6, 2, 5];
  const FACE_NORMAL = { 3: [1, 0, 0], 4: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1] };
  function buildDice() {
    const faces = DIE_FACES.map((n) => dieFace(n));
    dice = [0, 1].map(() => {
      const me = new THREE.Mesh(geo.die, faces);
      me.castShadow = true; me.receiveShadow = true;
      me.visible = false;
      scene.add(me);
      return { mesh: me, anim: null };
    });
  }
  function dieTargetQuat(n, yaw) {
    const nv = FACE_NORMAL[n];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(nv[0], nv[1], nv[2]), new THREE.Vector3(0, 1, 0));
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return qy.multiply(q);
  }

  // ---------------------------------------------------------------- tokens
  // Some TV browsers have no colour emoji font. If the emoji draws as nothing (or a grey box),
  // show the player's first letter instead so the badge never reads as a blank disc.
  function emojiDrew(x) {
    try {
      const d = x.getImageData(30, 30, 68, 68).data;
      let coloured = 0;
      for (let k = 0; k < d.length; k += 16) {
        const r = d[k], g = d[k + 1], b = d[k + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 40) coloured++;
      }
      return coloured > 12;
    } catch (e) { return true; }
  }
  function badgeTexture(emoji, color, name) {
    const cv = newCanvas(128, 128), x = cv.getContext('2d');
    const ring = () => {
      x.clearRect(0, 0, 128, 128);
      x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fillStyle = color || '#8b5cff'; x.fill();
      x.beginPath(); x.arc(64, 64, 48, 0, Math.PI * 2); x.fillStyle = '#fffdf6'; x.fill();
      x.textAlign = 'center'; x.textBaseline = 'middle';
    };
    ring();
    let ok = false;
    if (emoji) { x.font = '62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.fillText(emoji, 64, 70); ok = emojiDrew(x); }
    if (!ok) {
      ring();
      const letter = String(name || '').trim().charAt(0).toUpperCase();
      if (letter) { x.fillStyle = color || '#333'; x.font = font(800, 70); x.fillText(letter, 64, 70); }
      else { x.fillStyle = color || '#333'; x.beginPath(); x.arc(64, 64, 22, 0, Math.PI * 2); x.fill(); }
    }
    return texture(cv, { noMips: true });
  }
  function blobCanvas() {
    const cv = newCanvas(64, 64), x = cv.getContext('2d');
    const rg = x.createRadialGradient(32, 32, 4, 32, 32, 32);
    rg.addColorStop(0, 'rgba(0,0,0,.42)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.fillRect(0, 0, 64, 64);
    return cv;
  }
  function makeToken(p) {
    const g = new THREE.Group();
    const body = new THREE.Group();
    const mt = shiny(p.color || '#8b5cff', { shininess: 90, reflectivity: 0.4 });
    addMesh(body, geo.pawn, mt);
    addMesh(body, geo.head, mt, 0, 0.6, 0);
    g.add(body);
    const sm = new THREE.SpriteMaterial({ map: badgeTexture(p.piece || p.emoji, p.color, p.name), depthTest: true, transparent: true });
    const badge = new THREE.Sprite(sm);
    badge.scale.set(0.46, 0.46, 1);
    badge.position.y = 1.02;
    badge.renderOrder = 3;
    g.add(badge);
    const blob = new THREE.Mesh(geo.shadowDisc, new THREE.MeshBasicMaterial({ map: m('blobTex', () => texture(blobCanvas(), { noMips: true })), transparent: true, depthWrite: false }));
    blob.renderOrder = 1;
    blob.visible = !renderer.shadowMap.enabled;
    g.add(blob);
    root.add(g);
    return { id: p.id, group: g, body, badge, blob, mat: mt, color: p.color, emoji: p.piece || p.emoji, cell: p.pos, jail: !!p.inJail, segs: [], busyUntil: 0, end: null, scale: 1, endScale: 1, gone: false };
  }
  function syncTokenLook(t, p) {
    if (t.color !== p.color) { t.mat.color.set(p.color || '#8b5cff'); t.color = p.color; t.badge.material.map = badgeTexture(p.piece || p.emoji, p.color, p.name); }
    else if (t.emoji !== (p.piece || p.emoji)) { t.badge.material.map = badgeTexture(p.piece || p.emoji, p.color, p.name); }
    t.emoji = p.piece || p.emoji;
  }
  function layout(v) {
    // where every live token should rest: per square, in turn order, jail separate
    const out = {};
    const groups = {};
    (v.order || v.players.map((p) => p.id)).forEach((pid) => {
      const p = v.players.find((x) => x.id === pid);
      if (!p || p.bankrupt) return;
      const key = p.pos + (p.pos === 10 && p.inJail ? 'j' : '');
      (groups[key] = groups[key] || []).push(p.id);
    });
    Object.keys(groups).forEach((key) => {
      const pos = parseInt(key, 10), jail = key.slice(-1) === 'j';
      const sl = slots(pos, groups[key].length, jail);
      groups[key].forEach((pid, k) => { out[pid] = sl[k]; });
    });
    return out;
  }
  function centerOf(i) { const c = cell(i); if (c.corner) { const p = local(c, 0, 0.1); return { x: p.x, z: p.z }; } const p = local(c, 0, 0.3); return { x: p.x, z: p.z }; }

  // queue a segment for a token; returns its end time
  function pushSeg(t, seg, at) {
    const t0 = Math.max(at || 0, t.busyUntil, now());
    seg.t0 = t0; seg.t1 = t0 + seg.dur;
    seg.from = t.end ? { x: t.end.x, z: t.end.z, s: t.endScale } : { x: 0, z: 0, s: 1 };
    t.segs.push(seg);
    t.busyUntil = seg.t1;
    if (seg.to) { t.end = { x: seg.to.x, z: seg.to.z }; t.endScale = seg.to.s || 1; }
    return seg.t1;
  }
  function walkSeg(t, fromCell, steps, dir, finalSlot, at, fast) {
    if (MOT === 'off') { const ci = ((fromCell + dir * steps) % 40 + 40) % 40; return glideSeg(t, finalSlot || Object.assign(centerOf(ci), { s: 1 }), at); }
    if (MOT === 'quick') fast = true;
    const pts = [];
    for (let k = 1; k <= steps; k++) {
      const ci = ((fromCell + dir * k) % 40 + 40) % 40;
      pts.push(k === steps && finalSlot ? { x: finalSlot.x, z: finalSlot.z, s: finalSlot.s, cell: ci } : Object.assign(centerOf(ci), { s: 1, cell: ci }));
    }
    const hop = (steps > 12 ? Math.max(0.085, 2.6 / steps) : (fast ? 0.16 : 0.24)) * (MOT === 'quick' ? 0.7 : 1);
    return pushSeg(t, { type: 'walk', pts, hop, dur: steps * hop, to: pts[pts.length - 1] }, at);
  }
  function flySeg(t, slot, at) { return MOT === 'off' ? glideSeg(t, slot, at) : pushSeg(t, { type: 'fly', dur: MOT === 'quick' ? 0.85 : 1.25, to: slot }, at); }
  function glideSeg(t, slot, at) { return pushSeg(t, { type: 'glide', dur: 0.35, to: slot }, at); }
  function pauseSeg(t, dur, at) { return pushSeg(t, { type: 'pause', dur, to: t.end ? { x: t.end.x, z: t.end.z, s: t.endScale } : null }, at); }

  function tokenPose(t, time) {
    // returns { x, y, z, s, cell(approx), moving }
    let seg = null;
    while (t.segs.length && t.segs[0].t1 <= time) t.segs.shift();
    seg = t.segs[0];
    if (!seg || time < seg.t0) {
      const e = t.end || { x: 0, z: 0 };
      return { x: e.x, y: 0, z: e.z, s: t.endScale, moving: false, spin: 0 };
    }
    const f = clamp((time - seg.t0) / seg.dur, 0, 1);
    if (seg.type === 'walk') {
      const k = Math.min(seg.pts.length - 1, Math.floor((time - seg.t0) / seg.hop));
      const hf = clamp((time - seg.t0 - k * seg.hop) / seg.hop, 0, 1);
      const a = k === 0 ? seg.from : seg.pts[k - 1], b = seg.pts[k];
      const e = ease(hf);
      const sa = a.s || 1, sb = b.s || 1;
      return { x: a.x + (b.x - a.x) * e, y: Math.sin(Math.PI * hf) * 0.42, z: a.z + (b.z - a.z) * e, s: sa + (sb - sa) * e, moving: true, cell: b.cell, squash: hf > 0.85 ? (1 - hf) / 0.15 : 0 };
    }
    if (seg.type === 'fly') {
      const a = seg.from, b = seg.to, e = ease(f);
      return { x: a.x + (b.x - a.x) * e, y: Math.sin(Math.PI * f) * 3.2, z: a.z + (b.z - a.z) * e, s: (a.s || 1) + ((b.s || 1) - (a.s || 1)) * e, moving: true, spin: f * Math.PI * 4, cell: 10 };
    }
    if (seg.type === 'glide') {
      const a = seg.from, b = seg.to, e = ease(f);
      return { x: a.x + (b.x - a.x) * e, y: Math.sin(Math.PI * f) * 0.12, z: a.z + (b.z - a.z) * e, s: (a.s || 1) + ((b.s || 1) - (a.s || 1)) * e, moving: false };
    }
    const a = seg.from;
    return { x: a.x, y: 0, z: a.z, s: a.s || 1, moving: false };
  }

  // ---------------------------------------------------------------- view diffing -> animations
  function rollKey(v) {
    if (!v || !v.dice) return '';
    if (v.diceSeq != null) return 's' + v.diceSeq;
    const p = v.players.find((x) => x.id === v.dice.pid) || {};
    return [v.dice.a, v.dice.b, v.dice.pid, v.turnCount, p.pos, p.jailTurns, p.inJail].join(',');
  }
  function cardKey(v) {
    if (!v || !v.lastCard) return '';
    if (v.cardSeq != null) return 's' + v.cardSeq;
    return v.lastCard.deck + '|' + v.lastCard.text + '|' + v.turnCount + '|' + v.current;
  }
  function addBeat(kind, t0, dur, data) { beats.push({ kind, t0, t1: t0 + dur, data: data || {} }); }
  function later(fn, at) { const ms = Math.max(0, (at - now()) * 1000); const id = setTimeout(fn, ms); hud.timers.push(id); }

  function flushAll() {
    const t = now();
    Object.values(toks).forEach((tk) => { tk.segs = []; tk.busyUntil = t; });
    beats.length = 0;
    hud.timers.forEach((id) => clearTimeout(id)); hud.timers = [];
    hud.flash = null; // its hide timer was just cleared, so it would stick
    if (dice) dice.forEach((d) => { if (d.anim) d.anim.t0 = t - 10; });
  }

  function diff(v) {
    shadowUntil = Math.max(shadowUntil, now() + 1); // new houses and deed strips pop in (pawns, dice and cards count as moving)
    const t = now();
    const first = !prevV;
    const lay = layout(v);
    // Bots on fast: when the next move arrives while we are still animating, jump to the end first.
    // Only a new move does that: a re-draw or a view that moves nobody (a buy, a timer, someone's
    // phone reconnecting) must let the walk and the dice finish.
    const busy = Object.values(toks).some((tk) => tk.busyUntil > t + 0.6);
    const moves = !first && (rollKey(v) !== rollKey(prevV) || v.players.some((p) => { const tk = toks[p.id]; return tk && !p.bankrupt && (p.pos !== tk.cell || !!p.inJail !== tk.jail); }));
    if (busy && moves) {
      flushAll();
      Object.values(toks).forEach((tk) => { if (lay[tk.id]) { tk.end = { x: lay[tk.id].x, z: lay[tk.id].z }; tk.endScale = lay[tk.id].s; } });
    }
    const rk = rollKey(v), rolled = !first && rk && rk !== rollKey(prevV);
    const ck = cardKey(v), carded = !first && ck && ck !== cardKey(prevV);
    let settleAt = t;
    MOT = v.motion === 'off' || v.motion === 'quick' ? v.motion : v.walk === 'fast' ? 'quick' : 'full';
    const DICE_T = MOT === 'off' ? 0.05 : MOT === 'quick' ? 0.62 : 0.95;
    if (rolled) {
      throwDice(v.dice, t);
      addBeat('dice', t, DICE_T + 0.1, {});
      later(() => { hud.dice = { a: v.dice.a, b: v.dice.b }; hud.diceKey = rk; refreshHud(); }, t + DICE_T);
    }
    let cardAt = carded ? t + 0.2 : 0;
    const lm = v.lastMove, lmNew = lm && (!prevV || !prevV.lastMove || prevV.lastMove.seq !== lm.seq);
    v.players.forEach((p) => {
      let tk = toks[p.id];
      if (p.bankrupt) {
        if (tk && !tk.gone) { tk.gone = true; tk.goneAt = Math.max(t, tk.busyUntil) + 0.3; }
        return;
      }
      if (!tk) {
        tk = toks[p.id] = makeToken(p);
        const sl = lay[p.id] || slots(p.pos, 1)[0];
        tk.end = { x: sl.x, z: sl.z }; tk.endScale = sl.s; tk.cell = p.pos; tk.jail = !!p.inJail;
        return;
      }
      if (tk.gone) { tk.gone = false; tk.group.visible = true; }
      syncTokenLook(tk, p);
      const slot = lay[p.id];
      const moved = p.pos !== tk.cell || !!p.inJail !== tk.jail;
      if (!moved) {
        if (slot && tk.end && (Math.abs(tk.end.x - slot.x) > 0.01 || Math.abs(tk.end.z - slot.z) > 0.01 || Math.abs(tk.endScale - slot.s) > 0.01)) glideSeg(tk, slot, first ? 0 : Math.max(t, settleAt - 0.2));
        return;
      }
      let from = tk.cell;
      const isRoller = rolled && v.dice && v.dice.pid === p.id;
      let at = isRoller ? t + DICE_T : t;
      // 1) the dice move itself
      let land = null;
      if (lmNew && lm.pid === p.id) land = lm.to;
      else if (isRoller && !(tk.jail && p.inJail)) land = (from + v.dice.total) % 40;
      const toJail = p.inJail && !tk.jail;
      if (land != null && land !== from && !(toJail && v.dice && v.dice.a === v.dice.b && land !== 30 && !lmNew)) {
        const steps = lmNew && lm.pid === p.id ? ((lm.to - lm.from + 40) % 40) : (land - from + 40) % 40;
        const startCell = lmNew && lm.pid === p.id ? lm.from : from;
        const finalHere = land === p.pos && !toJail;
        const end = walkSeg(tk, startCell, steps, 1, finalHere ? slot : null, at);
        addBeat('follow', Math.max(at, end - steps * 0.24), end - Math.max(at, end - steps * 0.24), { pid: p.id });
        from = land;
        at = end;
        if (carded) cardAt = end + 0.15;
        if (carded && finalHere) addBeat('card', end + 0.15, 2.2, { deck: v.lastCard.deck }); // a card that pays or charges: still show the draw
        if (!finalHere) { // something moved them on: a card, or Go To Jail
          addBeat('land', end, carded ? 0.6 : 0.9, { cell: land });
          at = pauseSeg(tk, carded ? 2.1 : 0.9, end);
          if (carded) addBeat('card', end + 0.15, 1.9, { deck: v.lastCard.deck });
        }
      } else if (carded && v.current === p.id) {
        at = pauseSeg(tk, 1.9, at);
        addBeat('card', t + 0.1, 1.8, { deck: v.lastCard.deck });
        cardAt = t + 0.15;
      }
      // 2) anything after that
      if (toJail) {
        const end = flySeg(tk, slot, at);
        addBeat('follow', at, end - at, { pid: p.id });
        addBeat('land', end, 1.6, { cell: 10, jail: true });
        at = end;
      } else if (from !== p.pos) {
        const fwd = (p.pos - from + 40) % 40;
        const back = fwd >= 37;
        const steps = back ? 40 - fwd : fwd;
        const end = walkSeg(tk, from, steps, back ? -1 : 1, slot, at, true);
        addBeat('follow', at, end - at, { pid: p.id });
        addBeat('land', end, 1.6, { cell: p.pos });
        at = end;
      } else if (slot) {
        at = glideSeg(tk, slot, at); // left Jail by paying, or a slot shuffle
        if (land != null) addBeat('land', at - 0.35, 1.8, { cell: p.pos });
      }
      tk.cell = p.pos; tk.jail = !!p.inJail;
      settleAt = Math.max(settleAt, at);
    });
    if (first) { hud.caption = v.lastEvent || ''; return; }
    // ownership, houses, mortgages, cash: all shown once the movers have arrived
    const dueAt = settleAt;
    const prevMoney = {};
    if (prevV) prevV.players.forEach((p) => { prevMoney[p.id] = p.money; });
    later(() => { syncProps(v, true); }, dueAt);
    later(() => { moneyPops(v, prevMoney); flyCoins(v, prevMoney); }, dueAt);
    if (v.phase === 'over' && prevV.phase !== 'over') overAt = dueAt + 2.2;
    bigMoment(v, prevV, dueAt);
    // camera: look at a square that was just bought or built on
    v.board.forEach((sp) => {
      const old = prevV.board[sp.i];
      if (!old) return;
      if ((sp.owner && sp.owner !== old.owner) || (sp.houses || 0) > (old.houses || 0)) addBeat('land', dueAt, 1.4, { cell: sp.i });
    });
    if (carded) {
      const c = v.lastCard;
      later(() => { hud.card = { deck: c.deck, text: c.text }; hud.cardVisible = true; refreshHud(); liftCard(c.deck, c.text); }, cardAt);
      later(() => { hud.cardVisible = false; refreshHud(); }, cardAt + 5.2);
    }
    if ((v.lastEvent || '') !== hud.caption) later(() => { hud.caption = v.lastEvent || ''; refreshHud(); }, carded ? cardAt : dueAt);
  }

  function syncProps(v, animate) {
    const t = now();
    v.board.forEach((sp) => {
      const c = cell(sp.i);
      // owner strip along the outer edge
      const own = owners[sp.i];
      const p = sp.owner && v.players.find((x) => x.id === sp.owner);
      if (own && (!p || own.pid !== p.id)) { root.remove(own.mesh); delete owners[sp.i]; }
      if (p && (!owners[sp.i])) {
        const mt = std(p.color || '#888', { roughness: 0.35, emissive: p.color || '#888', emissiveIntensity: 0.25 });
        const me = new THREE.Mesh(c.corner ? geo.cornerStrip : geo.strip, mt);
        const q = local(c, 0, c.d / 2 - 0.09);
        me.position.set(q.x, 0.018, q.z);
        me.rotation.y = -c.rot;
        me.castShadow = false; me.receiveShadow = true;
        me.userData.born = animate ? t : -1;
        root.add(me);
        owners[sp.i] = { mesh: me, pid: p.id };
      }
      // houses / hotel on the colour bar
      const n = sp.houses || 0;
      const hs = houses[sp.i];
      if (hs && hs.n !== n) { root.remove(hs.group); delete houses[sp.i]; }
      if (n && !houses[sp.i]) {
        const g = new THREE.Group();
        const green = m('house', () => shiny('#23a04a'));
        const greenRoof = m('houseRoof', () => shiny('#1b7d39'));
        const redM = m('hotel', () => shiny('#d6232a'));
        const redRoof = m('hotelRoof', () => shiny('#a8161c'));
        if (n >= 5) {
          addMesh(g, geo.hotel, redM, 0, 0.09, 0);
          addMesh(g, geo.hotelRoof, redRoof, 0, 0.235, 0);
        } else {
          for (let k = 0; k < n; k++) {
            const lx = (k - (n - 1) / 2) * 0.215;
            const hg = new THREE.Group();
            addMesh(hg, geo.house, green, 0, 0.065, 0);
            addMesh(hg, geo.roof, greenRoof, 0, 0.18, 0);
            hg.position.x = lx;
            hg.userData.delay = k === n - 1 ? 0 : -1;
            g.add(hg);
          }
        }
        const q = local(c, 0, -c.d / 2 + 0.19);
        g.position.set(q.x, 0, q.z);
        g.rotation.y = -c.rot;
        g.userData.born = animate && (!hs || hs.n < n) ? t : -1;
        root.add(g);
        houses[sp.i] = { group: g, n };
      }
      // mortgaged deeds: a stamped grey sheet over the square
      const mort = !!sp.mortgaged;
      if (mort && !morts[sp.i] && !c.corner) {
        const me = new THREE.Mesh(geo.mort, m('mort', () => new THREE.MeshBasicMaterial({ map: texture(stamp()), transparent: true, depthWrite: false })));
        const q = local(c, 0, 0);
        me.position.set(q.x, 0.02, q.z);
        me.rotation.y = -c.rot;
        me.renderOrder = 1;
        root.add(me);
        morts[sp.i] = me;
      } else if (!mort && morts[sp.i]) { root.remove(morts[sp.i]); delete morts[sp.i]; }
    });
  }
  function stamp() {
    const cv = newCanvas(128, 220), x = cv.getContext('2d');
    x.fillStyle = 'rgba(40,44,52,.62)'; x.fillRect(0, 0, 128, 220);
    x.save(); x.translate(64, 110); x.rotate(-Math.PI / 2.6);
    x.strokeStyle = '#ff5a5f'; x.lineWidth = 6; roundRect(x, -98, -22, 196, 44, 8); x.stroke();
    x.font = font(800, 34); x.fillStyle = '#ff5a5f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MORTGAGED', 0, 2);
    x.restore();
    return cv;
  }

  function popTexture(text, good) {
    const cv = newCanvas(256, 96), x = cv.getContext('2d');
    x.font = font(800, 72); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 12; x.strokeStyle = 'rgba(0,0,0,.65)'; x.lineJoin = 'round'; x.strokeText(text, 128, 50);
    x.fillStyle = good ? '#5cf08a' : '#ff6b6b'; x.fillText(text, 128, 50);
    return texture(cv, { noMips: true });
  }
  function moneyPops(v, prevMoney) {
    v.players.forEach((p, k) => {
      const tk = toks[p.id];
      if (!tk || prevMoney[p.id] == null) return;
      const d = p.money - prevMoney[p.id];
      if (!d) return;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: popTexture((d > 0 ? '+' : '−') + money(Math.abs(d)), d > 0), transparent: true, depthTest: false }));
      sp.scale.set(1.35, 0.5, 1);
      sp.renderOrder = 10;
      scene.add(sp);
      pops.push({ sprite: sp, tk, t0: now() + k * 0.08 });
    });
  }

  // Rent and payouts: a little stream of gold coins from the payer's token to the payee's.
  function flyCoins(v, prevMoney) {
    if (MOT === 'off') return;
    const d = v.players.map((p) => ({ id: p.id, d: prevMoney[p.id] == null ? 0 : p.money - prevMoney[p.id] })).filter((x) => x.d);
    const pays = d.filter((x) => x.d < 0), gets = d.filter((x) => x.d > 0);
    const routes = [];
    pays.forEach((a) => {
      gets.filter((b) => b.d === -a.d || (pays.length === 1 && gets.length > 1)).forEach((b) => routes.push([a.id, b.id, b.d]));
    });
    if (pays.length > 1 && gets.length === 1) pays.forEach((a) => routes.push([a.id, gets[0].id, -a.d]));
    const coinGeo = geo.coin || (geo.coin = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20));
    const gold = m('coin', () => shiny('#f5c542'));
    const t0 = now();
    routes.slice(0, 6).forEach((r, ri) => {
      const a = toks[r[0]], b = toks[r[1]];
      if (!a || !b || a.gone || b.gone) return;
      const n = r[2] >= 500 ? 7 : r[2] >= 150 ? 5 : 3;
      for (let k = 0; k < n; k++) {
        const c = new THREE.Mesh(coinGeo, gold);
        c.visible = false;
        root.add(c);
        coins.push({ mesh: c, a, b, t0: t0 + ri * 0.3 + k * 0.09, dur: MOT === 'quick' ? 0.6 : 0.85, spin: 6 + Math.random() * 6 });
      }
    });
  }
  function updateCoins(time) {
    for (let k = coins.length - 1; k >= 0; k--) {
      const c = coins[k];
      const f = (time - c.t0) / c.dur;
      if (f > 1) { root.remove(c.mesh); coins.splice(k, 1); continue; }
      c.mesh.visible = f >= 0;
      if (f < 0) continue;
      const pa = c.a.group.position, pb = c.b.group.position, e = ease(f);
      c.mesh.position.set(pa.x + (pb.x - pa.x) * e, 0.9 + Math.sin(Math.PI * f) * 1.8, pa.z + (pb.z - pa.z) * e);
      c.mesh.rotation.set(Math.PI / 2, 0, f * c.spin);
    }
  }
  // Big moments get a banner over the board once the token lands: Go to Jail, bankrupt, jackpot, sold.
  function bigMoment(v, pv, at) {
    if (MOT === 'off' || !pv) return;
    const lastId = (x) => (x.log && x.log.length ? x.log[x.log.length - 1].id : 0);
    const fresh = (v.log || []).filter((e) => e.id > lastId(pv));
    const pick = fresh.filter((e) => (e.kind === 'jail' && /goes to |three times/.test(e.text)) || (e.kind === 'bankrupt' && /is bankrupt/.test(e.text)) || e.kind === 'jackpot' || e.kind === 'sold' || e.kind === 'buy').slice(-1)[0];
    if (!pick) return;
    const who = v.players.find((p) => p.id === (v.lastMove && v.lastMove.pid)) || v.players.find((p) => p.id === pv.current);
    const jw = (TH && TH.jailWord) || 'Jail';
    const text = pick.kind === 'jail' ? (/three times/.test(pick.text) ? 'Three doubles! Off to ' + jw + '!' : (who ? who.name + ' goes to ' + jw + '!' : 'Go to ' + jw + '!'))
      : pick.kind === 'bankrupt' ? pick.text.replace(/( is bankrupt) \(.*\)!$/, '$1!')
      : pick.kind === 'jackpot' ? 'Jackpot!' : pick.kind === 'buy' ? pick.text.replace(/ for \$[\d,]+\.$/, '!') : 'Sold at auction!';
    later(() => { hud.flash = { text, kind: pick.kind, k: pick.id }; refreshHud(); }, at + (pick.kind === 'jail' ? 0.2 : 0));
    later(() => { if (hud.flash && hud.flash.k === pick.id) { hud.flash = null; refreshHud(); } }, at + (pick.kind === 'buy' || pick.kind === 'sold' ? 1.6 : 2.6));
  }
  // Seconds until every token has finished moving (the TV holds the game-over card until then).
  function busyFor() {
    const t = now();
    let b = 0;
    Object.values(toks).forEach((tk) => { b = Math.max(b, tk.busyUntil - t); });
    return Math.max(0, b, overAt - 1.4 - t);
  }

  // ---------------------------------------------------------------- dice + cards
  function diceZone() {
    // in front of the logo, on whichever side the camera is
    const th = snapTheta(cam.theta);
    return { x: Math.sin(th) * 3.25, z: Math.cos(th) * 3.25, th };
  }
  function throwDice(d, t) {
    const z = diceZone();
    const right = { x: Math.cos(z.th), z: -Math.sin(z.th) };
    [d.a, d.b].forEach((n, k) => {
      const die = dice[k];
      const off = (k ? 0.42 : -0.42) + (Math.random() - 0.5) * 0.2;
      const land = { x: z.x + right.x * off + Math.sin(z.th) * (Math.random() - 0.5) * 0.3, z: z.z + right.z * off + Math.cos(z.th) * (Math.random() - 0.5) * 0.3 };
      const start = { x: land.x + Math.sin(z.th) * 3.4 + right.x * (k ? 0.6 : -0.6), z: land.z + Math.cos(z.th) * 3.4 + right.z * (k ? 0.6 : -0.6) };
      const target = dieTargetQuat(n || 1, Math.random() * Math.PI * 2);
      const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      die.anim = MOT === 'off' ? { t0: t - 1, dur: 0.01, start: land, land, target, axis, spins: 0 }
        : { t0: t + k * 0.06, dur: MOT === 'quick' ? 0.62 : 0.95, start, land, target, axis, spins: 2.5 + Math.random() * 1.5 };
      die.mesh.visible = true;
    });
  }
  function updateDice(time) {
    if (!dice) return;
    dice.forEach((die) => {
      const a = die.anim;
      if (!a) return;
      const f = clamp((time - a.t0) / a.dur, 0, 1);
      // two bounces: a long arc, then a short hop
      const p1 = 0.62;
      let y, e;
      if (f < p1) { const g = f / p1; y = 2.2 * (1 - g) * (1 - g) + 0.9 * Math.sin(Math.PI * g) * (1 - g) ; e = easeOut(f / p1) * 0.82; }
      else { const g = (f - p1) / (1 - p1); y = Math.sin(Math.PI * g) * 0.28 * (1 - g); e = 0.82 + 0.18 * easeOut(g); }
      die.mesh.position.set(a.start.x + (a.land.x - a.start.x) * e, 0.22 + Math.max(0, y), a.start.z + (a.land.z - a.start.z) * e);
      const spin = new THREE.Quaternion().setFromAxisAngle(a.axis, (1 - easeOut(f)) * a.spins * Math.PI * 2);
      die.mesh.quaternion.copy(a.target).premultiply(spin);
      if (f >= 1) { die.mesh.quaternion.copy(a.target); die.mesh.position.y = 0.22; }
    });
  }
  // The face the card flips over to: the card's own words, so the TV reads like a real draw.
  let cardBackTex = null;
  function cardTextTexture(dk, text) {
    const cv = newCanvas(512, 330), x = cv.getContext('2d');
    x.fillStyle = '#fbf7ec'; x.fillRect(0, 0, 512, 330);
    x.fillStyle = dk.color; x.fillRect(0, 0, 512, 62);
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 8; roundRect(x, 10, 10, 492, 310, 20); x.stroke();
    const named = deckName(dk.deck);
    const head = fitText(x, named, 440, 1, 40, 26, 800);
    drawLines(x, head, 256, 37, 800, dk.ink);
    const body = fitText(x, String(text || ''), 440, 5, 46, 24, 700);
    const lh = body.size * 1.08, top = 62 + (268 - lh * body.lines.length) / 2 + lh / 2;
    drawLines(x, body, 256, top, 700, LINE, 1.08);
    return cv;
  }
  function liftCard(deck, text) {
    // The built stack carries the face texture plus the original deck placement.
    const dk = root?.getObjectByName('decks')?.children.find(g => g.userData?.deck === deck)?.userData;
    if (!dk?.faceTex) return;
    if (!card3d) {
      const paper = std('#f7f2e4', { roughness: 0.9 });
      card3d = new THREE.Mesh(geo.card, [paper, paper, paper, paper, paper, paper]);
      card3d.castShadow = true;
      scene.add(card3d);
    }
    const face = std('#ffffff', { map: texture(dk.faceTex), roughness: 0.6 });
    const oldTex = cardBackTex; cardBackTex = null;
    let back = card3d.material[0];
    if (text) { cardBackTex = texture(cardTextTexture(dk, text)); back = std('#ffffff', { map: cardBackTex, roughness: 0.7 }); }
    const old = card3d.material;
    card3d.material = [old[0], old[0], face, back, old[0], old[0]];
    [old[2], old[3]].forEach((mt) => { if (mt && mt !== old[0]) mt.dispose(); });
    if (oldTex) oldTex.dispose();
    card3d.visible = true;
    card3d.userData = { t0: now(), dk };
  }
  function updateCard(time) {
    if (!card3d || !card3d.visible) return;
    const { t0, dk } = card3d.userData;
    const f = (time - t0) / 1.5;
    if (f > 3.3) { card3d.visible = false; return; }
    const up = f < 1 ? easeOut(f) : f < 2.6 ? 1 : 1 - ease(clamp((f - 2.6) / 0.7, 0, 1));
    card3d.position.set(dk.x, 0.22 + up * 1.4, dk.z);
    // leave the deck square to it, then turn to face the camera
    const face = snapTheta(cam.theta), yaw0 = dk.yaw || 0;
    card3d.rotation.set(0, yaw0 + angDiff(face, yaw0) * easeOut(clamp(f * 1.4, 0, 1)), 0);
    card3d.rotateX(Math.min(1, f) * Math.PI * (f < 2.6 ? 1 : 1));
  }

  // ---------------------------------------------------------------- camera director
  function snapTheta(th) { return Math.round(th / (Math.PI / 2)) * (Math.PI / 2); }
  function sideTheta(i) { return SIDE_THETA[sideOf(i)]; }
  const tmpV = { a: null };
  function fitDist(theta, pitch, look, margin) {
    const key = [theta.toFixed(2), pitch.toFixed(2), look.x.toFixed(1), look.z.toFixed(1), aspect.toFixed(2), margin].join(',');
    if (fitCache[key]) return fitCache[key];
    const c2 = camera.clone();
    c2.aspect = aspect; c2.updateProjectionMatrix();
    const pts = [[-H, -H], [H, -H], [H, H], [-H, H]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    let lo = 6, hi = 70;
    for (let it = 0; it < 16; it++) {
      const mid = (lo + hi) / 2;
      placeCam(c2, theta, pitch, mid, look);
      const ok = pts.every((p) => { const q = p.clone().project(c2); return Math.abs(q.x) < 1 - margin && Math.abs(q.y) < 1 - margin && q.z < 1; });
      if (ok) hi = mid; else lo = mid;
    }
    fitCache[key] = hi;
    return hi;
  }
  function placeCam(c, theta, pitch, dist, look) {
    const cp = Math.cos(pitch);
    c.position.set(look.x + Math.sin(theta) * cp * dist, look.y + Math.sin(pitch) * dist, look.z + Math.cos(theta) * cp * dist);
    c.lookAt(look.x, look.y, look.z);
    c.updateMatrixWorld();
  }
  function currentShot(time) {
    const v = lastV;
    while (beats.length && beats[0].t1 < time - 5) beats.shift();
    let b = null;
    beats.forEach((x) => { if (time >= x.t0 && time < x.t1 && (!b || x.t0 >= b.t0)) b = x; });
    const curT = v && toks[v.current];
    const curPose = curT ? curT.pose : null;
    const homeCell = curPose && curPose.cell != null ? curPose.cell : (curT ? curT.cell : 0);
    if (v && v.phase === 'over' && time >= overAt) {
      const L = new THREE.Vector3(0, 0, 0);
      return { theta: time * 0.09, pitch: 0.82, dist: fitDist(0, 0.82, L, 0.02) * 0.95, look: L, speed: 1.2, free: true };
    }
    if (b && b.kind === 'dice') {
      const z = diceZone();
      const L = new THREE.Vector3(z.x * 0.6, 0.2, z.z * 0.6);
      return { theta: cam.target != null ? cam.target : sideTheta(homeCell), pitch: 0.98, dist: 10, look: L, speed: 3.2 };
    }
    if (b && b.kind === 'follow') {
      const tk = toks[b.data.pid];
      const ps = tk && tk.pose;
      if (ps) {
        const L = new THREE.Vector3(ps.x * 0.72, 0.3, ps.z * 0.72);
        return { theta: sideTheta(ps.cell != null ? ps.cell : tk.cell), pitch: 0.8, dist: 11.5, look: L, speed: 2.6 };
      }
    }
    if (b && b.kind === 'land') {
      const c = cell(b.data.cell);
      const L = new THREE.Vector3(c.x * 0.8, 0.2, c.z * 0.8);
      return { theta: sideTheta(b.data.cell === 10 ? 10 : b.data.cell), pitch: 0.86, dist: 9, look: L, speed: 2.4 };
    }
    if (b && b.kind === 'card') {
      const dk = DECKS.find((x) => x.deck === b.data.deck) || DECKS[0];
      const L = new THREE.Vector3(dk.x * 0.7, 0.8, dk.z * 0.7);
      // stand on one of the two sides next to the deck (whichever is nearer the camera now), so the card is in view
      const base = Math.atan2(dk.x, dk.z), cur = cam.target != null ? cam.target : cam.theta;
      const sides = [snapTheta(base - Math.PI / 4 + 0.01), snapTheta(base + Math.PI / 4 - 0.01)];
      const theta = Math.abs(angDiff(sides[0], cur)) <= Math.abs(angDiff(sides[1], cur)) ? sides[0] : sides[1];
      return { theta, pitch: 0.95, dist: 9.5, look: L, speed: 2.4 };
    }
    // home: the current player's side of the table, whole board in view, a gentle sway
    const th = sideTheta(homeCell);
    const L = new THREE.Vector3(Math.sin(th) * 0.9, 0, Math.cos(th) * 0.9);
    const pitch = 0.9;
    return { theta: th + Math.sin(time * 0.21) * 0.05, pitch: pitch + Math.sin(time * 0.13) * 0.015, dist: fitDist(th, pitch, L, 0.015), look: L, speed: 1.5, home: true };
  }
  function updateCamera(time, dt) {
    const s = currentShot(time);
    if (!s.free) cam.target = snapTheta(s.theta);
    if (!cam.ready) { cam.theta = s.theta; cam.pitch = s.pitch; cam.dist = s.dist; cam.look.copy(s.look); cam.ready = true; }
    const k = 1 - Math.exp(-dt * s.speed);
    cam.theta += angDiff(s.theta, cam.theta) * k;
    cam.pitch += (s.pitch - cam.pitch) * k;
    cam.dist += (s.dist - cam.dist) * k;
    cam.look.lerp(s.look, k);
    placeCam(camera, cam.theta, cam.pitch, cam.dist, cam.look);
  }

  // ---------------------------------------------------------------- per frame
  function frame(time, dt) {
    const v = lastV;
    if (!v) return;
    // tokens
    Object.values(toks).forEach((tk) => {
      const ps = tokenPose(tk, time);
      tk.pose = ps;
      const sc = ps.s || 1;
      tk.group.position.set(ps.x, ps.y, ps.z);
      const sq = ps.squash ? 1 - ps.squash * 0.12 : 1;
      tk.body.scale.set(sc * (2 - sq), sc * sq, sc * (2 - sq));
      tk.body.rotation.y = ps.spin || 0;
      tk.badge.position.y = 1.02 * sc + 0.08;
      const bs = 0.46 * Math.max(0.75, sc);
      tk.badge.scale.set(bs, bs, 1);
      if (tk.blob && tk.blob.visible) { // stays on the board while the pawn hops; fades as it rises
        tk.blob.position.y = 0.014 - ps.y;
        const lift = clamp(ps.y / 1.5, 0, 1);
        tk.blob.scale.setScalar(sc * (1 - lift * 0.4));
        tk.blob.material.opacity = 1 - lift * 0.6;
      }
      if (tk.gone) {
        const f = clamp((time - tk.goneAt) / 0.8, 0, 1);
        tk.group.position.y = -f * 1.2;
        tk.group.visible = f < 1;
      }
    });
    // current player: glowing frame on the square + a bobbing arrow
    const cur = toks[v.current];
    if (hl && cur && cur.pose && v.phase !== 'over' && !cur.gone) {
      const ci = cur.pose.cell != null ? cur.pose.cell : cur.cell;
      const c = cell(ci);
      const q = local(c, 0, 0);
      hl.position.x = q.x; hl.position.z = q.z;
      hl.rotation.y = -c.rot;
      hl.scale.set(c.w, 1, c.d);
      hl.material.color.set(cur.color || '#ffffff');
      hl.material.opacity = 0.55 + 0.35 * Math.sin(time * 4);
      hl.visible = !cur.pose.moving;
      arrow.visible = true;
      arrow.position.set(cur.group.position.x, cur.group.position.y + 1.55 * (cur.pose.s || 1) + 0.1 + Math.sin(time * 3.2) * 0.08, cur.group.position.z);
      arrow.rotation.y = time * 1.6;
      arrow.children[0].material.color.set(cur.color || '#ffffff');
      arrow.children[0].material.emissive.set(cur.color || '#ffffff');
    } else if (hl) { hl.visible = false; arrow.visible = false; }
    // houses / strips pop in
    Object.values(houses).forEach((h) => {
      const b = h.group.userData.born;
      if (b < 0) return;
      const f = clamp((time - b) / 0.55, 0, 1);
      const e = f < 1 ? 1 + Math.sin(f * Math.PI) * 0.35 * (1 - f) : 1;
      h.group.scale.setScalar(Math.max(0.001, easeOut(f) * e));
      h.group.position.y = (1 - easeOut(f)) * 0.8;
      if (f >= 1) h.group.userData.born = -1;
    });
    Object.values(owners).forEach((o) => {
      const b = o.mesh.userData.born;
      if (b < 0) return;
      const f = clamp((time - b) / 0.5, 0, 1);
      o.mesh.scale.set(Math.max(0.001, easeOut(f)), 1, 1);
      if (f >= 1) o.mesh.userData.born = -1;
    });
    // money pops
    for (let k = pops.length - 1; k >= 0; k--) {
      const p = pops[k];
      const f = (time - p.t0) / 1.8;
      if (f > 1) { scene.remove(p.sprite); p.sprite.material.map.dispose(); p.sprite.material.dispose(); pops.splice(k, 1); continue; }
      const g = p.tk.group.position;
      p.sprite.visible = f >= 0;
      p.sprite.position.set(g.x, g.y + 1.55 + Math.max(0, f) * 0.9, g.z);
      p.sprite.material.opacity = f < 0.75 ? 1 : 1 - (f - 0.75) / 0.25;
    }
    updateDice(time);
    updateCoins(time);
    updateCard(time);
    updateCamera(time, dt);
    // the shadow map only changes when a piece, die or card moves (the camera doesn't change it)
    if (renderer.shadowMap.enabled && (time < shadowUntil || !calmAt(time))) {
      renderer.shadowMap.needsUpdate = true;
      if (shadowUntil === Infinity) shadowUntil = time + 1;
    }
    renderer.render(scene, camera);
  }
  function calmAt(t) {
    return Object.values(toks).every((tk) => tk.busyUntil < t) && !beats.some((b) => t < b.t1) && !pops.length && !coins.length && !(card3d && card3d.visible) && !(dice && dice.some((d) => d.anim && t - d.anim.t0 < d.anim.dur));
  }

  function loop() {
    rafId = null;
    if (!loopOn) return;
    if (!host || host.isConnected === false) { detach(); return; }
    if (!T.raf) return;
    rafId = requestAnimationFrame(loop);
    const t = now();
    const dt = clamp(t - (lastFrame || t), 0, 0.1);
    // idle, nothing moving: about 30 fps is plenty for the slow sway
    const calm = calmAt(t);
    if (calm && t - lastFrame < 1 / 31) return;
    lastFrame = t;
    adaptQuality(dt, calm);
    frame(t, dt);
  }
  function adaptQuality(dt, calm) {
    if (calm || quality <= 0) return;
    if (dt > 0.04) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 40) {
      slowFrames = 0;
      // first a slightly softer picture, then lighter shadows
      const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      if (pixelRatio() > Math.min(1, dpr)) { prDrop += 0.25; resize(); return; }
      quality--;
      if (quality === 1) {
        if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      }
      if (quality === 0) {
        sun.castShadow = false; renderer.shadowMap.enabled = false;
        scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((mm) => { mm.needsUpdate = true; }); });
        Object.values(toks).forEach((tk) => { if (tk.blob) tk.blob.visible = true; });
      }
      shadowUntil = Math.max(shadowUntil, now() + 0.5);
      resize();
    }
  }
  // Called on every TV redraw, so it only touches the canvas when the size or scale really changed
  // (resizing a canvas clears it and costs a stall).
  function resize() {
    if (!host || !renderer) return;
    const w = Math.max(10, host.clientWidth), h = Math.max(10, host.clientHeight), pr = pixelRatio();
    if (w === resize.w && h === resize.h && pr === resize.pr) return;
    resize.w = w; resize.h = h; resize.pr = pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    shadowUntil = Math.max(shadowUntil, now() + 0.2);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    fitCache = {};
  }

  // ---------------------------------------------------------------- HUD (HTML over the canvas)
  function hudHtml(v) {
    const cur = v.players.find((p) => p.id === v.current);
    const av = (p) => (window.PG && PG.avatar ? PG.avatar(p) : '');
    let h = '<div class="mo3d-hud">';
    if (cur && v.phase !== 'over') {
      h += '<div class="mo3d-turn" style="--pc:' + esc(cur.color || '#8b5cff') + '">' + av(cur) + '<span><b>' + esc(cur.name) + '</b>’s turn<small>' + money(cur.money) + (cur.inJail ? ' · in ' + esc(((TH && TH.jailWord) || 'Jail')) : '') + '</small></span></div>';
    }
    const extras = [];
    if (hud.dice) extras.push('<span class="mo3d-chip dice">' + PG.icon('dice') + ' ' + hud.dice.a + ' + ' + hud.dice.b + ' = <b>' + (hud.dice.a + hud.dice.b) + '</b>' + (hud.dice.a === hud.dice.b ? ' <em>Doubles!</em>' : '') + '</span>');
    if ((v.jackpot || (v.jackpot === undefined && v.pot > 0)) && v.pot > 0) extras.push('<span class="mo3d-chip pot">Free Parking pot <b>' + money(v.pot) + '</b></span>');
    if (extras.length && v.phase !== 'over') h += '<div class="mo3d-chips">' + extras.join('') + '</div>';
    if (hud.card) {
      const ch = hud.card.deck === 'chance';
      h += '<div class="mo3d-card ' + (ch ? 'chance' : 'chest') + (hud.cardVisible ? ' show' : '') + '"><div class="mo3d-cardtop">' + esc(deckName(ch ? 'chance' : 'chest')) + '</div><div class="mo3d-cardtxt">' + esc(hud.card.text) + '</div></div>';
    }
    if (hud.caption && v.phase !== 'over') h += '<div class="mo3d-ev"><span>' + esc(hud.caption) + '</span></div>';
    if (hud.flash && v.phase === 'play' || hud.flash && hud.flash.kind === 'bankrupt') h += '<div class="mo3d-flash k-' + esc(hud.flash.kind) + '" id="mo3d-fl-' + hud.flash.k + '"><span>' + esc(hud.flash.text) + '</span></div>';
    return h + '</div>';
  }
  function refreshHud() {
    if (!host || !host.isConnected || !lastV) return;
    const old = host.querySelector('.mo3d-hud');
    const tmp = document.createElement('div');
    tmp.innerHTML = hudHtml(lastV);
    const fresh = tmp.firstChild;
    if (old && window.PG && PG.render) { // patch in place so the card's CSS transition runs
      old.__html = null;
      PG.render(old, fresh.innerHTML);
    } else if (old) old.replaceWith(fresh); else host.insertBefore(fresh, host.firstChild);
  }

  const CSS = '.mo-tv .mo-main.mo3d-main{flex:0 0 70%;width:70%;max-width:none;aspect-ratio:auto;height:100%;position:relative;display:block}' +
    '.mo3d-host{position:absolute;inset:0;overflow:hidden;background:radial-gradient(ellipse at 50% 42%,#4a2a1c 0%,#24130c 58%,#120906 100%)}' +
    'body.skin-clean .mo3d-host{background:radial-gradient(ellipse at 50% 40%,#f4f6fa 0%,#dfe3eb 60%,#cdd3de 100%)}' +
    'body.skin-party .mo3d-host{background:radial-gradient(ellipse at 50% 40%,#3a1760 0%,#170830 60%,#08030f 100%)}' +
    '.mo3d-cv{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0}' +
    '.mo3d-hud{position:absolute;inset:0;z-index:1;pointer-events:none;font-family:var(--font,Inter,sans-serif)}' +
    '.mo3d-turn{position:absolute;left:calc(var(--u)*1.3);top:calc(var(--u)*1.2);display:flex;align-items:center;gap:calc(var(--u)*.8);padding:calc(var(--u)*.55) calc(var(--u)*1.3) calc(var(--u)*.55) calc(var(--u)*.6);border-radius:999px;background:rgba(12,10,14,.72);color:#fff;box-shadow:0 0 0 calc(var(--u)*.22) var(--pc),0 calc(var(--u)*.4) calc(var(--u)*1.6) rgba(0,0,0,.35);font-size:calc(var(--u)*1.45);line-height:1.05;backdrop-filter:blur(6px)}' +
    '.mo3d-turn .avatar{width:calc(var(--u)*3.4);height:calc(var(--u)*3.4);font-size:calc(var(--u)*1.5)}' +
    '.mo3d-turn small{display:block;font-size:calc(var(--u)*1.05);opacity:.8;font-weight:700;margin-top:calc(var(--u)*.2)}' +
    '.mo3d-chips{position:absolute;right:calc(var(--u)*1.3);top:calc(var(--u)*1.3);display:flex;flex-direction:column;align-items:flex-end;gap:calc(var(--u)*.6)}' +
    '.mo3d-chip{padding:calc(var(--u)*.5) calc(var(--u)*1.1);border-radius:999px;background:rgba(12,10,14,.72);color:#fff;font-size:calc(var(--u)*1.3);font-weight:700;box-shadow:0 calc(var(--u)*.3) calc(var(--u)*1.2) rgba(0,0,0,.3);animation:mo3dIn .35s ease-out both}' +
    '.mo3d-chip b{font-size:1.15em}.mo3d-chip em{font-style:normal;color:#ffd84d;font-weight:800}' +
    '.mo3d-ev{position:absolute;left:0;right:0;bottom:calc(var(--u)*1.6);display:flex;justify-content:center;padding:0 calc(var(--u)*4)}' +
    '.mo3d-ev span{max-width:100%;padding:calc(var(--u)*.7) calc(var(--u)*1.8);border-radius:calc(var(--u)*1.2);background:rgba(12,10,14,.78);color:#fff;font-size:calc(var(--u)*1.5);font-weight:700;text-align:center;box-shadow:0 calc(var(--u)*.4) calc(var(--u)*1.6) rgba(0,0,0,.35);animation:mo3dUp .4s ease-out both}' +
    '.mo3d-card{position:absolute;left:50%;top:50%;width:calc(var(--u)*34);transform:translate(-50%,-46%) rotateY(90deg) scale(.85);opacity:0;transition:transform .45s cubic-bezier(.2,.9,.3,1.2),opacity .3s;border-radius:calc(var(--u)*1.2);overflow:hidden;box-shadow:0 calc(var(--u)*1) calc(var(--u)*3) rgba(0,0,0,.45);background:#fff8ea;color:#2a1a08}' +
    '.mo3d-card.show{opacity:1;transform:translate(-50%,-56%) rotateY(0) scale(1)}' +
    '.mo3d-cardtop{padding:calc(var(--u)*.8) calc(var(--u)*1.4);font-weight:900;font-size:calc(var(--u)*1.7);letter-spacing:.04em;text-transform:uppercase;color:#2a1500}' +
    '.mo3d-card.chance .mo3d-cardtop{background:#f7941d}.mo3d-card.chest .mo3d-cardtop{background:#ffd23f}' +
    '.mo3d-cardtxt{padding:calc(var(--u)*1.6) calc(var(--u)*1.8) calc(var(--u)*1.9);font-size:calc(var(--u)*2);font-weight:700;line-height:1.22}' +
    '.mo3d-msg{position:absolute;inset:0;display:grid;place-items:center;color:rgba(255,255,255,.75);font-weight:800;font-size:calc(var(--u)*1.8)}' +
    'body.skin-clean .mo3d-msg{color:#5a5f7a}' +
    '@keyframes mo3dIn{from{opacity:0;transform:translateY(calc(var(--u)*-.8))}to{opacity:1;transform:none}}' +
    '@keyframes mo3dUp{from{opacity:0;transform:translateY(calc(var(--u)*.8))}to{opacity:1;transform:none}}' +
    '.mo3d-flash{position:absolute;left:0;right:0;top:40%;display:flex;justify-content:center;pointer-events:none}' +
    '.mo3d-flash span{font-family:var(--font-display,inherit);font-weight:800;text-transform:uppercase;color:#fff;font-size:calc(var(--u)*3.4);line-height:1;padding:calc(var(--u)*1) calc(var(--u)*3);background:#c3121b;transform:rotate(-4deg);box-shadow:0 calc(var(--u)*.5) calc(var(--u)*2) rgba(0,0,0,.5),inset 0 0 0 calc(var(--u)*.25) rgba(255,255,255,.85);white-space:nowrap;animation:mo3dSlam .5s cubic-bezier(.2,.9,.3,1.2) both}' +
    '.mo3d-flash.k-jail span{background:repeating-linear-gradient(90deg,#f7941d 0 calc(var(--u)*1.6),#1b1b1b calc(var(--u)*1.6) calc(var(--u)*2));text-shadow:0 0 calc(var(--u)*.6) #000,0 calc(var(--u)*.2) 0 #000}' +
    '.mo3d-flash.k-bankrupt span{background:#1b1b1b;color:#ff5a5f}.mo3d-flash.k-jackpot span{background:#1fb25a}.mo3d-flash.k-buy span,.mo3d-flash.k-sold span{background:#0072bb;font-size:calc(var(--u)*2.4)}' +
    '@keyframes mo3dSlam{0%{opacity:0;transform:rotate(-4deg) scale(2.2)}70%{opacity:1;transform:rotate(-4deg) scale(.95)}100%{opacity:1;transform:rotate(-4deg) scale(1)}}' +
    'body[data-motion="off"] .mo3d-card{transition:none}body[data-motion="off"] .mo3d-chip,body[data-motion="off"] .mo3d-ev span{animation:none}';
  if (typeof document !== 'undefined' && document.head && document.createElement) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- public
  function load() {
    if (THREE || failed) return Promise.resolve(THREE);
    if (!loading) {
      const fontReady = (typeof document !== 'undefined' && document.fonts && document.fonts.load)
        ? Promise.race([document.fonts.load('800 40px "Barlow Condensed"').catch(() => null), new Promise((r) => setTimeout(r, 2000))]) : Promise.resolve();
      loading = Promise.all([import(THREE_URL).catch(() => import(THREE_BACKUP)), fontReady])
        .then(([mod]) => { THREE = mod; return mod; })
        .catch(() => { failed = true; return null; });
    }
    return loading;
  }
  function skinOf() {
    const b = typeof document !== 'undefined' && document.body;
    if (!b || !b.classList) return 'themed';
    return b.classList.contains('skin-clean') ? (b.dataset?.cleanAppearance === 'dark' ? 'clean-dark' : 'clean') : b.classList.contains('skin-party') ? 'party' : 'themed';
  }
  // HTML for the 3D area (goes inside <main class="mo-main mo3d-main">).
  function hostHtml(v) {
    return '<div class="mo3d-host" id="mo3d">' + (THREE && renderer ? hudHtml(v) : '<div class="mo3d-msg">Setting up the 3D board…</div>') + '</div>';
  }
  // Called after every TV render with the placeholder from hostHtml().
  function render(el, v, opts) {
    if (!el || !v || !v.board) return;
    host = el; lastOpts = opts || {};
    if (failed) { if (lastOpts.onFail) lastOpts.onFail(); return; }
    if (!THREE) {
      lastV = v;
      const pendingOpts = lastOpts;
      load().then(() => {
        if (host !== el || lastOpts !== pendingOpts) return;
        if (failed) { if (pendingOpts.onFail) pendingOpts.onFail(); return; }
        if (pendingOpts.redraw) pendingOpts.redraw();
      });
      return;
    }
    try {
      if (!renderer) init(lastOpts.glCanvas);
    } catch (e) { failed = true; renderer = null; if (lastOpts.onFail) lastOpts.onFail(); return; }
    const skin = lastOpts.skin || skinOf();
    const key = JSON.stringify(v.theme || null) + v.board.map((sp) => sp.name + '/' + (sp.color || '')).join('|');
    const boardChanged = key !== built || skin !== skinKey;
    if (boardChanged) {
      built = key; skinKey = skin;
      buildBoard(v, skin);
      syncProps(v, false);
    }
    if (v !== diffed) { // the same view drawn again (a banner timer, a resize) is not a new move
      diffed = v;
      prevV = lastV && lastV.board && lastV !== v ? lastV : prevV;
      lastV = v;
      diff(v);
      prevV = v;
    }
    if (renderer.domElement && renderer.domElement.parentNode !== el && el.appendChild) {
      const msg = el.querySelector && el.querySelector('.mo3d-msg'); if (msg) msg.remove();
      el.appendChild(renderer.domElement);
      if (typeof ResizeObserver !== 'undefined') { if (!render.ro) render.ro = new ResizeObserver(() => { resize(); }); render.ro.disconnect(); render.ro.observe(el); }
    }
    if (boardChanged || (el.querySelector && !el.querySelector('.mo3d-hud'))) refreshHud();
    resize();
    if (!loopOn && T.raf) { loopOn = true; lastFrame = 0; rafId = requestAnimationFrame(loop); }
  }
  function detach() {
    loopOn = false;
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    if (render.ro) render.ro.disconnect();
    if (host && renderer && renderer.domElement.parentNode === host) renderer.domElement.remove();
    host = null;
    lastOpts = {};
  }
  function available() { return !failed; }

  // ---------------------------------------------------------------- test hooks (node harness only)
  const _test = {
    hooks: T,
    setThree(mod) { THREE = mod; },
    paintBoard: (board, size, theme) => paintBoard(board, size, theme),
    step(time, dt) { frame(time, dt); },
    camera: () => camera, renderer: () => renderer, scene: () => scene, hud: () => hud, tokens: () => toks, beats: () => beats,
    cell, slots, setAspect(a) { aspect = a; camera.aspect = a; camera.updateProjectionMatrix(); fitCache = {}; }
  };

  return { render, hostHtml, available, detach, preload: load, busyFor, flatPrint, flatBoardPrint, classicBoardPrint, classicFlatChoice, flatEmblem, _test };
})();

// ---------------------------------------------------------------- hook into the Monopoly TV screen
// Wraps PG.games.monopoly.tv with a dedicated 3D board renderer. The TV shell
// is shared, and a failed WebGL context falls back to the regular 2D board.
(function () {
  function hook() {
    const PG = window.PG;
    const def = PG && PG.games && PG.games.monopoly;
    if (!def || def.__mo3d) return !!def;
    const orig = def.tv;
    def.__mo3d = true;
    let last = null;
    def.tv = function (el, v, api) {
      last = { el, v, api };
      const want = document.body.classList.contains('board-3d') && v && v.board && window.MO3D.available();
      if (!want) { window.MO3D.detach(); return orig.call(this, el, v, api); }
      const out = orig.call(this, el, v, api, (view) =>
        '<main class="mo-main mo3d-main">' + window.MO3D.hostHtml(view) + '</main>');
      const box = el.querySelector('#mo3d');
      if (!box) { window.MO3D.detach(); return out; }
      window.MO3D.render(box, v, {
        redraw: () => { if (last) def.tv(last.el, last.v, last.api); },
        onFail: () => { if (last) { last.el.__html = null; orig.call(def, last.el, last.v, last.api); } }
      });
      return out;
    };
    // start loading three.js early when the room already has the 3D board on
    if (document.body && document.body.classList.contains('board-3d')) window.MO3D.preload();
    return true;
  }
  if (typeof window !== 'undefined' && window.PG && !hook()) document.addEventListener('DOMContentLoaded', hook);
})();
