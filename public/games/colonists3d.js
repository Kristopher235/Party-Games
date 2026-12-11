// Catan 3D board for the TV (three.js, loaded only when the 3D board is on).
// Uses the exact same hex geometry as the 2D board (pointy-top hexes, circumradius 1), so tiles line up.
// Two styles: simple (Clean / Party looks) = flat low-poly tiles; themed = trees, hills, sheep, fields, mountains, deep sea.
// Usage from the Catan TV screen:  CO3D.render(placeholderDiv, view, { themed: true })
window.CO3D = (function () {
  const st = document.createElement('style');
  st.textContent = '.co3d-host{position:relative;width:100%;height:100%;min-height:0;overflow:hidden}.co3d-canvas{display:block;width:100%;height:100%}' +
    '.co3d-msg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font-weight:800;color:var(--muted);font-size:calc(var(--u,10px)*1.6);padding:10%}';
  document.head.appendChild(st);
  const THREE_URL = '/vendor/three.module.js'; // local copy (three.js r160, MIT); the web copy is only a backup
  const THREE_BACKUP = 'https://unpkg.com/three@0.160.0/build/three.module.js';
  let THREE = null, loading = null, failed = false;
  let renderer = null, scene = null, camera = null, root = null, boardKey = '', themedKey = null;
  let host = null, lastView = null, lastOpts = null, ro = null;
  const groups = {};
  const mats = {};
  // Animations: new pieces drop onto the board, the robber hops to its new tile.
  // Pieces are rebuilt on every render, so they are tracked by key (r<edge>, b<vertex><kind>).
  const anim = { known: null, game: null, born: new Map(), live: [], robber: null, robberAt: null, robberPos: null, raf: 0 };
  const now = () => (window.performance ? performance.now() : Date.now());
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  // Put every animated piece where it should be right now; true while something still moves.
  function step() {
    const t = now();
    let busy = false;
    anim.live.forEach((it) => {
      const t0 = anim.born.get(it.key);
      if (t0 === undefined) return;
      const p = Math.min(1, (t - t0) / 520);
      const drop = (1 - easeOut(p)) * 0.9;
      it.obj.position.y = it.y + drop;
      const sq = p > 0.6 && p < 1 ? Math.sin((p - 0.6) / 0.4 * Math.PI) * 0.12 : 0;
      it.obj.scale.set(1 + sq, 1 - sq, 1 + sq);
      if (p >= 1) anim.born.delete(it.key); else busy = true;
    });
    const r = anim.robber;
    if (r && r.obj) {
      const p = Math.min(1, (t - r.t0) / 750);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      r.obj.position.x = r.from.x + (r.to.x - r.from.x) * e;
      r.obj.position.z = r.from.z + (r.to.z - r.from.z) * e;
      r.obj.position.y = r.to.y + Math.sin(Math.PI * p) * 0.55;
      if (p >= 1) anim.robber = null; else busy = true;
    }
    return busy;
  }
  function tick() {
    anim.raf = 0;
    const busy = step();
    draw();
    if (busy) anim.raf = requestAnimationFrame(tick);
  }
  function kick() { if (!anim.raf && (anim.born.size || anim.robber)) anim.raf = requestAnimationFrame(tick); }

  const PAL = {
    simple: { wood: '#4c9a5a', brick: '#d97a4e', sheep: '#a6d672', wheat: '#f2c94c', ore: '#a3aab8', desert: '#e9dbb0', sea: '#bfe0f2', seaDeep: '#a9d3ec', token: '#fbf6e9', bg: null },
    themed: { wood: '#2f6e37', brick: '#b8562f', sheep: '#89bd4c', wheat: '#e2b53c', ore: '#7f8794', desert: '#dcc27e', sea: '#2a6fa8', seaDeep: '#1d5687', token: '#f4e6c3', bg: null }
  };
  const RES_H = { wood: 0.24, brick: 0.24, sheep: 0.22, wheat: 0.22, ore: 0.3, desert: 0.2 };
  const PORT_ICON = { generic: '?', wood: '🌲', brick: '🧱', sheep: '🐑', wheat: '🌾', ore: '⛰️' };

  function load() {
    if (THREE || failed) return Promise.resolve(THREE);
    if (!loading) loading = import(THREE_URL).catch(() => import(THREE_BACKUP)).then((m) => { THREE = m; return m; }).catch(() => { failed = true; return null; });
    return loading;
  }

  function mat(key, color, opts) {
    const k = key + color + JSON.stringify(opts || {});
    if (!mats[k]) mats[k] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0.02, flatShading: true }, opts || {}));
    return mats[k];
  }
  function mesh(geo, material, x, y, z) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function clearGroup(name) {
    if (groups[name]) { root.remove(groups[name]); groups[name].traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
    groups[name] = new THREE.Group();
    root.add(groups[name]);
    return groups[name];
  }
  // seeded random so decorations stay put between renders
  function rng(seed) { let t = seed >>> 0; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

  // ---------------------------------------------------------------- setup
  function init() {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'co3d-canvas';
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
    root = new THREE.Group();
    scene.add(root);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a60, 0.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff3df, 1.6);
    sun.position.set(-6, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0008;
    scene.add(sun);
    scene.userData.sun = sun; scene.userData.hemi = hemi;
    ro = new ResizeObserver(() => { if (host) { fit(); draw(); } });
  }

  function fit() {
    if (!host || !lastView) return;
    const w = Math.max(10, host.clientWidth), h = Math.max(10, host.clientHeight);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    const b = lastView.board.bounds;
    const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
    const tilt = 52 * Math.PI / 180; // camera angle down from horizontal
    const vf = camera.fov * Math.PI / 180;
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    // distance so the whole board fits both ways (depth shrinks with the tilt)
    const dW = (b.w / 2) / Math.tan(hf / 2);
    const dH = ((b.h * Math.sin(tilt)) / 2 + 0.6) / Math.tan(vf / 2);
    const d = Math.max(dW, dH) * 1.02;
    camera.position.set(cx, Math.sin(tilt) * d, cz + Math.cos(tilt) * d);
    camera.lookAt(cx, 0, cz + 0.15);
    camera.updateProjectionMatrix();
    root.position.set(0, 0, 0);
  }
  function draw() { if (renderer && host) renderer.render(scene, camera); }

  // ---------------------------------------------------------------- board (tiles, tokens, sea, harbors)
  function tokenTexture(num) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const red = num === 6 || num === 8;
    g.fillStyle = red ? '#c8261d' : '#2a2016';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 ' + (red ? 128 : 116) + 'px "Bricolage Grotesque", Inter, Arial, sans-serif';
    g.fillText(String(num), 128, 112);
    const pips = 6 - Math.abs(7 - num);
    for (let i = 0; i < pips; i++) { g.beginPath(); g.arc(128 + (i - (pips - 1) / 2) * 26, 200, 9, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  function badgeTexture(type, themed) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2);
    g.fillStyle = themed ? '#f4e6c3' : '#ffffff'; g.fill();
    g.lineWidth = 14; g.strokeStyle = themed ? '#5b3a1e' : '#171a2e'; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = themed ? '#3b2410' : '#171a2e';
    if (type === 'generic') { g.font = '900 96px Inter, Arial, sans-serif'; g.fillText('3:1', 128, 132); }
    else {
      g.font = '80px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.fillText(PORT_ICON[type] || '?', 128, 100);
      g.font = '900 58px Inter, Arial, sans-serif'; g.fillText('2:1', 128, 182);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function tileTop(res) { return RES_H[res] || 0.22; }

  function decorate(gr, h, res, top, themed, seed) {
    const r = rng(seed);
    const spot = (minR, maxR) => { // somewhere on the tile, away from the number token
      for (let k = 0; k < 20; k++) {
        const a = r() * Math.PI * 2, d = minR + r() * (maxR - minR);
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (Math.hypot(x, z - 0.02) > 0.42) return [h.x + x, h.y + z];
      }
      return [h.x + 0.55, h.y];
    };
    if (!themed) {
      // simple look: one clean low-poly marker per tile
      const [x, z] = spot(0.5, 0.62);
      if (res === 'wood') { gr.add(mesh(new THREE.ConeGeometry(0.13, 0.34, 6), mat('d', '#2f7a44'), x, top + 0.17, z)); }
      else if (res === 'ore') { gr.add(mesh(new THREE.ConeGeometry(0.17, 0.3, 5), mat('d', '#7d8594'), x, top + 0.15, z)); }
      else if (res === 'brick') { gr.add(mesh(new THREE.BoxGeometry(0.22, 0.12, 0.13), mat('d', '#b4552f'), x, top + 0.06, z)); }
      else if (res === 'wheat') { gr.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.28, 6), mat('d', '#d9a82a'), x, top + 0.14, z)); }
      else if (res === 'sheep') { gr.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), mat('d', '#ffffff'), x, top + 0.09, z)); }
      return;
    }
    if (res === 'wood') {
      for (let i = 0; i < 6; i++) {
        const [x, z] = spot(0.45, 0.72); const s = 0.75 + r() * 0.5;
        gr.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.08, 5), mat('d', '#6b4426'), x, top + 0.04, z));
        gr.add(mesh(new THREE.ConeGeometry(0.11 * s, 0.32 * s, 7), mat('d', i % 2 ? '#24572b' : '#2d6a33'), x, top + 0.08 + 0.16 * s, z));
      }
    } else if (res === 'ore') {
      for (let i = 0; i < 3; i++) {
        const [x, z] = spot(0.45, 0.66); const s = 0.8 + r() * 0.5;
        gr.add(mesh(new THREE.ConeGeometry(0.2 * s, 0.42 * s, 6), mat('d', '#6d7480'), x, top + 0.21 * s, z));
        gr.add(mesh(new THREE.ConeGeometry(0.075 * s, 0.13 * s, 6), mat('d', '#f2f4f7'), x, top + 0.42 * s - 0.03, z));
      }
    } else if (res === 'brick') {
      for (let i = 0; i < 2; i++) {
        const [x, z] = spot(0.45, 0.62);
        const hill = mesh(new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('d', '#9c4524'), x, top, z);
        hill.scale.set(1, 0.6, 1); gr.add(hill);
      }
      for (let i = 0; i < 3; i++) { const [x, z] = spot(0.5, 0.7); const b = mesh(new THREE.BoxGeometry(0.12, 0.06, 0.07), mat('d', '#c8643a'), x, top + 0.03, z); b.rotation.y = r() * 3; gr.add(b); }
    } else if (res === 'wheat') {
      for (let i = 0; i < 9; i++) { const [x, z] = spot(0.45, 0.72); gr.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.2, 5), mat('d', i % 3 ? '#e8bd3f' : '#c99a22'), x, top + 0.1, z)); }
    } else if (res === 'sheep') {
      for (let i = 0; i < 3; i++) {
        const [x, z] = spot(0.48, 0.66);
        const body = mesh(new THREE.SphereGeometry(0.085, 8, 6), mat('d', '#f8f8f4'), x, top + 0.09, z); body.scale.set(1.25, 0.9, 0.9); gr.add(body);
        gr.add(mesh(new THREE.SphereGeometry(0.045, 6, 5), mat('d', '#2b2b2b'), x + 0.1, top + 0.11, z));
      }
      for (let i = 0; i < 3; i++) { const [x, z] = spot(0.45, 0.72); gr.add(mesh(new THREE.ConeGeometry(0.05, 0.1, 5), mat('d', '#5f9a35'), x, top + 0.05, z)); }
    } else if (res === 'desert') {
      for (let i = 0; i < 2; i++) { const [x, z] = spot(0.45, 0.62); const d = mesh(new THREE.SphereGeometry(0.22, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('d', '#cfb26a'), x, top, z); d.scale.set(1.2, 0.35, 0.8); gr.add(d); }
      const [x, z] = spot(0.5, 0.6);
      gr.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 6), mat('d', '#4f8a3a'), x, top + 0.11, z));
    }
  }

  function buildBoard(v, themed) {
    const P = themed ? PAL.themed : PAL.simple;
    const gr = clearGroup('board');
    const land = v.board.hexes.filter((h) => h.land);
    const cx = land.reduce((s, h) => s + h.x, 0) / land.length, cz = land.reduce((s, h) => s + h.y, 0) / land.length;
    const far = Math.max(...v.board.hexes.map((h) => Math.hypot(h.x - cx, h.y - cz))) + 2.5;
    // sea
    const sea = mesh(new THREE.CylinderGeometry(far, far + 0.4, 0.2, 48), mat('sea', P.sea, { roughness: themed ? 0.35 : 0.9, metalness: themed ? 0.1 : 0 }), cx, -0.1, cz);
    sea.castShadow = false;
    gr.add(sea);
    if (themed) {
      // wooden frame ring like the real board
      const ring = mesh(new THREE.CylinderGeometry(far + 0.75, far + 0.85, 0.32, 48, 1, true), mat('frame', '#6b4423', { side: THREE.DoubleSide }), cx, -0.02, cz);
      gr.add(ring);
      const rim = mesh(new THREE.RingGeometry(far + 0.4, far + 0.8, 48), mat('rim', '#7a5130', { side: THREE.DoubleSide }), cx, 0.14, cz);
      rim.rotation.x = -Math.PI / 2; gr.add(rim);
    }
    // shallow water ring right around the island (lighter)
    v.board.hexes.forEach((h) => {
      if (h.land) return;
      const w = mesh(new THREE.CylinderGeometry(0.99, 0.99, 0.04, 6), mat('shallow', P.seaDeep, { roughness: themed ? 0.4 : 0.9 }), h.x, 0.0, h.y);
      w.castShadow = false; gr.add(w);
    });
    land.forEach((h, i) => {
      const res = h.res || 'desert';
      const top = tileTop(res);
      // tile: a slightly beveled hex prism (sits on a darker base so the edges read)
      const base = mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 6), mat('base', themed ? '#d8c08a' : '#ffffff'), h.x, 0.03, h.y);
      gr.add(base);
      const tile = mesh(new THREE.CylinderGeometry(0.93, 0.97, top - 0.04, 6), mat('t', P[res] || P.desert), h.x, 0.04 + (top - 0.04) / 2, h.y);
      tile.userData = { hexIndex: v.board.hexes.indexOf(h), num: h.num, baseColor: P[res] || P.desert };
      gr.add(tile);
      decorate(gr, h, res, top, themed, (i + 1) * 7919 + Math.round(h.x * 100) * 31 + Math.round(h.y * 100));
      if (h.num) {
        const tok = mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.06, 32), mat('tok', P.token, { flatShading: false, roughness: 0.6 }), h.x, top + 0.03, h.y);
        gr.add(tok);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), new THREE.MeshBasicMaterial({ map: tokenTexture(h.num), transparent: true }));
        face.rotation.x = -Math.PI / 2;
        face.position.set(h.x, top + 0.062, h.y);
        gr.add(face);
      }
    });
    // harbors: a little wooden dock from the coast plus a badge that faces the camera
    v.board.ports.forEach((p) => {
      const e = v.board.edges[p.edge];
      if (!e) return;
      const a = v.board.vertices[e.a], b = v.board.vertices[e.b];
      const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      const dx = p.x - mx, dz = p.y - mz, len = Math.hypot(dx, dz);
      const dock = mesh(new THREE.BoxGeometry(0.16, 0.05, len), mat('dock', '#8a5a32'), (mx + p.x) / 2, 0.08, (mz + p.y) / 2);
      dock.rotation.y = Math.atan2(dx, dz);
      gr.add(dock);
      [a, b].forEach((q) => { const post = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6), mat('dock', '#8a5a32'), q.x + (p.x - q.x) * 0.22, 0.12, q.y + (p.y - q.y) * 0.22); gr.add(post); });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture(p.type, themed), depthTest: true }));
      sp.position.set(p.x, 0.42, p.y);
      sp.scale.set(0.62, 0.62, 0.62);
      gr.add(sp);
    });
    scene.userData.sun.intensity = themed ? 1.8 : 1.25;
    scene.userData.hemi.intensity = themed ? 0.75 : 1.05;
  }

  // ---------------------------------------------------------------- pieces
  // height of the highest tile touching a point (corner or edge middle), so pieces sit on top
  function topAt(v, x, z) {
    let top = 0.2;
    v.board.hexes.forEach((h) => { if (h.land && Math.hypot(h.x - x, h.y - z) < 1.05) top = Math.max(top, tileTop(h.res || 'desert')); });
    return top;
  }
  function vertexTop(v, vx) { return topAt(v, vx.x, vx.y); }
  function colorOf(v, pid) { const p = v.players.find((x) => x.id === pid); return (p && p.color) || '#888888'; }
  function buildPieces(v) {
    const gr = clearGroup('pieces');
    if (anim.game !== boardKey) { anim.game = boardKey; anim.known = null; anim.born.clear(); anim.robber = null; anim.robberAt = null; }
    const t = now();
    const seen = new Set();
    anim.live = [];
    const track = (key, obj) => {
      seen.add(key);
      if (anim.known && !anim.known.has(key) && !anim.born.has(key)) anim.born.set(key, t);
      anim.live.push({ key, obj, y: obj.position.y });
    };
    v.roads.forEach((r) => {
      const e = v.board.edges[r.e]; if (!e) return;
      const a = v.board.vertices[e.a], b = v.board.vertices[e.b];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      const m = mesh(new THREE.BoxGeometry(len * 0.62, 0.09, 0.13), mat('p', colorOf(v, r.pid), { roughness: 0.55 }), mx, topAt(v, mx, mz) + 0.045, mz);
      m.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      gr.add(m);
      track('r' + r.e, m);
    });
    v.buildings.forEach((bd) => {
      const vx = v.board.vertices[bd.v]; if (!vx) return;
      const c = mat('p', colorOf(v, bd.pid), { roughness: 0.55 });
      const y = vertexTop(v, vx);
      const g = new THREE.Group();
      if (bd.kind === 'city') {
        g.add(mesh(new THREE.BoxGeometry(0.36, 0.2, 0.24), c, 0.05, 0.1, 0));
        g.add(mesh(new THREE.BoxGeometry(0.17, 0.34, 0.24), c, -0.1, 0.17, 0));
        const roof = mesh(new THREE.CylinderGeometry(0, 0.17, 0.14, 4), c, -0.1, 0.41, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.4); g.add(roof);
      } else {
        g.add(mesh(new THREE.BoxGeometry(0.22, 0.15, 0.2), c, 0, 0.075, 0));
        const roof = mesh(new THREE.CylinderGeometry(0, 0.17, 0.13, 4), c, 0, 0.215, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.85); g.add(roof);
      }
      g.position.set(vx.x, y, vx.y);
      g.rotation.y = ((bd.v * 37) % 7) * 0.08 - 0.24;
      gr.add(g);
      track('b' + bd.v + bd.kind, g);
    });
    // robber
    const rh = v.board.hexes[v.robber];
    if (rh) {
      const top = tileTop(rh.res || 'desert');
      const rob = new THREE.Group();
      const dark = mat('rob', '#3a3a40', { roughness: 0.5 });
      rob.add(mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.32, 10), dark, 0, 0.16, 0));
      rob.add(mesh(new THREE.SphereGeometry(0.1, 10, 8), dark, 0, 0.39, 0));
      const to = { x: rh.x - 0.5, y: top, z: rh.y + 0.18 };
      rob.position.set(to.x, to.y, to.z);
      gr.add(rob);
      if (anim.robberAt !== null && anim.robberAt !== v.robber && anim.robberPos) anim.robber = { from: anim.robberPos, to, t0: t };
      if (anim.robber) anim.robber.obj = rob;
      anim.robberAt = v.robber; anim.robberPos = to;
    }
    anim.known = seen;
    // the rolled number glows on its tiles
    const total = v.dice && v.dice.total;
    if (groups.board) groups.board.traverse((o) => {
      if (!o.userData || o.userData.hexIndex === undefined) return;
      const on = total && o.userData.num === total && o.userData.hexIndex !== v.robber && v.phase === 'play';
      o.material = mat('t', o.userData.baseColor, on ? { emissive: '#ffd84d', emissiveIntensity: 0.35 } : undefined);
    });
  }

  // ---------------------------------------------------------------- public
  function render(el, view, opts) {
    if (!el || !view || !view.board) return;
    host = el;
    lastView = view; lastOpts = opts || {};
    // No internet (three.js comes from unpkg): fall back to the normal 2D board, no error screen.
    if (failed) { el.innerHTML = lastOpts.fallback ? lastOpts.fallback() : ''; return; }
    if (!THREE) {
      if (!el.querySelector('.co3d-msg')) el.innerHTML = '<div class="co3d-msg">Loading 3D board...</div>';
      load().then(() => { if (lastView) render(host, lastView, lastOpts); });
      return;
    }
    if (!renderer) init();
    const msg = el.querySelector('.co3d-msg'); if (msg) msg.remove();
    if (renderer.domElement.parentNode !== el) { el.appendChild(renderer.domElement); ro.disconnect(); ro.observe(el); }
    const themed = !!lastOpts.themed;
    const key = JSON.stringify([view.map && view.map.id, view.board.hexes.map((h) => [h.res, h.num, h.land]), view.board.ports.map((p) => p.type + p.edge)]);
    if (key !== boardKey || themed !== themedKey) { boardKey = key; themedKey = themed; buildBoard(view, themed); }
    buildPieces(view);
    fit();
    step();
    draw();
    kick();
  }
  function available() { return !failed; }
  return { render, available, preload: load };
})();
