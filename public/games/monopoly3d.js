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
  function paintBoard(board, size, theme) {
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
    DECKS.forEach((dk) => {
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
    board.forEach((sp) => paintCell(ctx, u, P, sp));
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
  function paintLogo(ctx, u, P) {
    const w = 6.9 * u, h = 1.72 * u, r = 0.14 * u;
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
      const ed = fitText(ctx, TH.sub, w * 0.95, 1, 0.42 * u, 0.24 * u, 800);
      drawLines(ctx, ed, 0, h / 2 + 0.36 * u, 800, LINE);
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

  function paintCell(ctx, u, P, sp) {
    const c = cell(sp.i);
    ctx.save();
    ctx.translate(P(c.x), P(c.z));
    ctx.rotate(c.rot);
    const w = c.w * u, d = c.d * u, X = (v) => v * u;
    ctx.lineWidth = X(0.022);
    ctx.strokeStyle = LINE;
    if (!c.corner) ctx.strokeRect(-w / 2, -d / 2, w, d);
    const nameMax = X(0.86);
    const priceY = X(0.66);
    const priceText = sp.price ? money(sp.price) : '';
    const drawPrice = (txt, y) => { ctx.font = font(700, X(0.17)); ctx.fillStyle = LINE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, y == null ? priceY : y); };
    if (sp.type === 'property') {
      ctx.fillStyle = bandColor(sp.color);
      ctx.fillRect(-w / 2, -d / 2, w, X(0.38));
      ctx.beginPath(); ctx.moveTo(-w / 2, -d / 2 + X(0.38)); ctx.lineTo(w / 2, -d / 2 + X(0.38)); ctx.stroke();
      const fit = fitText(ctx, sp.name, nameMax, 3, X(0.2), X(0.12), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.38) + X(0.07) + fit.size / 2, 800, LINE);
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
      ctx.save(); ctx.translate(0, X(0.36)); ICON.chest(ctx, u, 1.1); ctx.restore();
    } else if (sp.type === 'tax') {
      const lux = sp.i === 38 || (sp.i !== 4 && /lux/i.test(sp.name));
      const fit = fitText(ctx, sp.name, nameMax, 2, X(0.19), X(0.12), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.save(); ctx.translate(0, X(0.12)); (lux ? ICON.ring : ICON.diamond)(ctx, u, 1.25); ctx.restore();
      drawPrice('PAY ' + money(sp.tax));
    } else if (sp.type === 'station') {
      const fit = fitText(ctx, sp.name, nameMax, 2, X(0.17), X(0.11), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.save(); ctx.translate(0, X(0.13)); ICON.train(ctx, u, 1.0); ctx.restore();
      drawPrice(priceText);
    } else if (sp.type === 'utility') {
      // by square, not by name, so renamed themes keep the right picture
      const water = sp.i === 28 || (sp.i !== 12 && /water/i.test(sp.name));
      const fit = fitText(ctx, sp.name, nameMax, 2, X(0.17), X(0.11), 800);
      drawLines(ctx, fit, 0, -d / 2 + X(0.2), 800, LINE);
      ctx.save(); ctx.translate(0, X(water ? 0.14 : 0.1)); (water ? ICON.tap : ICON.bulb)(ctx, u, water ? 1.0 : 0.92); ctx.restore();
      drawPrice(priceText);
    } else if (c.corner) {
      paintCorner(ctx, u, c, sp);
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
  function paintCorner(ctx, u, c, sp) {
    const X = (v) => v * u;
    // In the 45-degree frame the square is a diamond: at distance y from the centre there is 2 * (1.2 - |y|) of room.
    const txt = (t, y, px, color, weight) => {
      ctx.font = font(weight || 800, X(px)); ctx.fillStyle = color || LINE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const room = X(2 * (C * 0.707 - Math.abs(y) - px * 0.45) * 0.9), wd = ctx.measureText(t).width;
      ctx.save(); ctx.translate(0, X(y)); if (wd > room) ctx.scale(room / wd, room / wd); ctx.fillText(t, 0, 0); ctx.restore();
    };
    if (sp.type === 'go') {
      // red arrow along the outer edge, pointing the way the tokens travel
      ctx.save();
      ctx.fillStyle = '#e0302a'; ctx.strokeStyle = LINE; ctx.lineWidth = X(0.025); ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(X(0.66), X(0.5)); ctx.lineTo(X(-0.28), X(0.5)); ctx.lineTo(X(-0.28), X(0.36)); ctx.lineTo(X(-0.7), X(0.6));
      ctx.lineTo(X(-0.28), X(0.84)); ctx.lineTo(X(-0.28), X(0.7)); ctx.lineTo(X(0.66), X(0.7)); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.rotate(c.diag - c.rot);
      ctx.translate(0, X(-0.16));
      txt('COLLECT $200', -0.5, 0.17);
      txt('SALARY AS YOU PASS', -0.32, 0.12, LINE, 700);
      ctx.font = font(800, X(0.7)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = X(0.05); ctx.strokeStyle = LINE; ctx.lineJoin = 'round';
      ctx.strokeText('GO', 0, X(0.08)); ctx.fillStyle = '#e0302a'; ctx.fillText('GO', 0, X(0.08));
      ctx.restore();
    } else if (sp.type === 'jail') {
      // the corner is drawn in world-aligned coordinates: orange cell at the inner corner, the L strip outside
      ctx.save();
      ctx.rotate(-c.rot);
      const b = JAIL_BOX, ox = c.x, oz = c.z;
      const bx = X(b.x0 - ox), bz = X(b.z0 - oz), bw = X(b.x1 - b.x0), bh = X(b.z1 - b.z0);
      ctx.fillStyle = '#f7941d';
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
      ctx.rotate(c.diag - c.rot);
      const fw = cornerWords(sp.name, 'Free', 'Parking');
      txt(fw[0], -0.44, 0.28);
      const ic = ICON[(TH && TH.freeIcon) || 'car'] || ICON.car;
      ctx.save(); ctx.translate(0, X(0.0)); ic(ctx, u, 1.1); ctx.restore();
      txt(fw[1], 0.42, 0.28);
      ctx.restore();
    } else if (sp.type === 'gotojail') {
      ctx.save();
      ctx.rotate(c.diag - c.rot);
      const gw = /^go to /i.test(sp.name || '') ? ['Go to', sp.name.slice(6)] : ['Go to', (TH && TH.jailWord) || 'Jail'];
      txt(gw[0].toUpperCase(), -0.44, 0.28);
      ctx.save(); ctx.translate(0, X(0.0)); ICON.badge(ctx, u, 1.0); ctx.restore();
      txt(gw[1].toUpperCase(), 0.44, 0.28);
      ctx.restore();
    }
  }

  // Centre pieces: the two decks (straight, not tilted) and where the dice land.
  const DECK_W = 2.0, DECK_D = 1.28;
  const DECKS = [
    // turned 45 degrees to lie square to the logo, like the printed board
    { deck: 'chest', x: -2.75, z: -2.75, yaw: Math.PI / 4, label: 'COMMUNITY CHEST', color: '#ffd23f', ink: '#3b2a00' },
    { deck: 'chance', x: 2.75, z: 2.75, yaw: Math.PI / 4, label: 'CHANCE', color: '#f7941d', ink: '#2b1500' }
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
  let loopOn = false, lastFrame = 0, slowFrames = 0, quality = 2, envTex = null;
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

  // Board top texture + slab, logo, decks, table. Rebuilt only when the board names or skin change.
  function buildBoard(v, skin) {
    ['board', 'logo', 'decks', 'table'].forEach((n) => { const o = root.getObjectByName(n); if (o) root.remove(o); });
    const big = renderer.capabilities.maxTextureSize >= 4096 && quality >= 1 && !tvBox ? 4096 : 2048; // the board's small print needs the big one
    shadowUntil = Infinity; // set back by the next frame
    const tex = texture(paintBoard(v.board, big, v.theme));
    const slabH = 0.24;
    const edge = std(shade(BOARD_BG, -0.17), { roughness: 0.75 });
    const bottom = std('#2b2622', { roughness: 0.9 });
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.66, metalness: 0 });
    boardMesh = new THREE.Mesh(new THREE.BoxGeometry(S, slabH, S), [edge, edge, top, bottom, edge, edge]);
    boardMesh.position.y = -slabH / 2;
    boardMesh.receiveShadow = true; boardMesh.castShadow = true;
    boardMesh.name = 'board';
    // a thin dark lip under the board so it sits on the table instead of floating
    const lip = new THREE.Mesh(new THREE.BoxGeometry(S + 0.14, 0.05, S + 0.14), std('#1d2420', { roughness: 0.7 }));
    lip.position.y = -slabH / 2 + 0.022; // its bottom sits level with the board's
    lip.receiveShadow = true;
    boardMesh.add(lip);
    root.add(boardMesh);
    logo = null; // printed into the board texture (paintLogo)
    // decks
    const decks = new THREE.Group(); decks.name = 'decks';
    DECKS.forEach((dk) => {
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
        dx.save(); dx.translate(408, 175); ICON.chest(dx, 260, 0.78); dx.restore();
        const f2 = fitText(dx, named, 250, 2, 74, 40, 800);
        drawLines(dx, f2, 172, 170 - (f2.lines.length - 1) * f2.size * 0.5, 800, dk.ink);
      }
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
    const tcol = skin === 'clean' ? ['rgba(214,219,229,1)', 'rgba(214,219,229,0)'] : skin === 'party' ? ['rgba(58,26,92,1)', 'rgba(20,8,36,0)'] : ['rgba(92,52,32,1)', 'rgba(40,20,12,0)'];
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
      : pick.kind === 'bankrupt' ? pick.text.replace(/^\S+\s/, '').replace(/ \(.*\)!$/, '!')
      : pick.kind === 'jackpot' ? 'Jackpot!' : pick.kind === 'buy' ? pick.text.replace(/^\S+\s/, '').replace(/ for \$[\d,]+\.$/, '!') : 'Sold at auction!';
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
    const dk = DECKS.find((x) => x.deck === deck);
    if (!dk) return;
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
    if (!loopOn) return;
    if (!host || !host.isConnected) { loopOn = false; return; }
    if (!T.raf) return;
    requestAnimationFrame(loop);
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
    if (hud.dice) extras.push('<span class="mo3d-chip dice">🎲 ' + hud.dice.a + ' + ' + hud.dice.b + ' = <b>' + (hud.dice.a + hud.dice.b) + '</b>' + (hud.dice.a === hud.dice.b ? ' <em>Doubles!</em>' : '') + '</span>');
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
    return b.classList.contains('skin-clean') ? 'clean' : b.classList.contains('skin-party') ? 'party' : 'themed';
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
    if (!THREE) { lastV = v; load().then(() => { if (failed) { if (lastOpts.onFail) lastOpts.onFail(); return; } if (lastOpts.redraw) lastOpts.redraw(); }); return; }
    try {
      if (!renderer) init(lastOpts.glCanvas);
    } catch (e) { failed = true; renderer = null; if (lastOpts.onFail) lastOpts.onFail(); return; }
    const skin = lastOpts.skin || skinOf();
    const key = JSON.stringify(v.theme || null) + v.board.map((sp) => sp.name + '/' + (sp.color || '')).join('|');
    if (key !== built || skin !== skinKey) {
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
    if (el.querySelector && !el.querySelector('.mo3d-hud')) refreshHud();
    resize();
    if (!loopOn && T.raf) { loopOn = true; lastFrame = 0; requestAnimationFrame(loop); }
  }
  function detach() { loopOn = false; }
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

  return { render, hostHtml, available, detach, preload: load, busyFor, _test };
})();

// ---------------------------------------------------------------- hook into the Monopoly TV screen
// Wraps PG.games.monopoly.tv: when the 3D board is on, the 2D board inside <main class="mo-main"> is
// swapped for the 3D host before the screen is drawn. Everything else on the TV stays the same.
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
      let swapped = false;
      const api2 = Object.assign({}, api, {
        render(target, html) {
          if (target === el && typeof html === 'string') {
            const open = html.indexOf('<main class="mo-main"');
            const close = html.lastIndexOf('</main>');
            if (open >= 0 && close > open) {
              swapped = true;
              html = html.slice(0, open) + '<main class="mo-main mo3d-main">' + window.MO3D.hostHtml(v) + html.slice(close);
            }
          }
          return api.render(target, html);
        }
      });
      const out = orig.call(this, el, v, api2);
      const box = swapped && el.querySelector('#mo3d');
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
