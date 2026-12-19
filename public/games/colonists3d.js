// Catan 3D board for the TV (three.js r160, loaded only when the 3D board is on).
//
// How it plugs in: the Catan TV screen (colonists.js) draws an empty <div id="co3d"> where the island goes
// and calls CO3D.render(div, view, opts) after every update. One WebGL canvas lives across updates and is
// put back into the div each time. If WebGL or three.js can't load, the TV quietly falls back to the 2D board.
//
// What the 3D board does:
// - A real island on a table: beveled hex tiles with little scenes (forests, hills, fields, pastures,
//   mountains), number tokens, a sea with moving light, a wooden frame, harbors with docks and boats.
// - Themes (view.theme.id): Classic, Lake Country, Pirate Islands, Frozen North and Mars Colony each
//   restyle every tile, the sea, the frame, the table and the robber (a giant mosquito, a kraken, ...).
// - Pieces drop in with a bounce and a dust ring in the player's colour; a city grows out of its settlement.
// - Two dice tumble onto the frame and settle on the real roll. The rolled number tokens jump and the
//   tiles light up, then resource cards fly from each tile to the settlements and cities that earn them.
// - The robber hops to its new tile; after a 7 it wakes up and hovers until it is moved.
// - A camera director: rests on the whole island leaning toward the player whose turn it is, drops in on
//   the dice, pulls back to watch the payout, zooms on every new road, settlement and city, follows the
//   robber, and slowly circles the island when the game is over.
// - The current player's settlements and cities glow softly so the TV shows whose turn it is.
// - Runs on weak TVs: cheap devices start lighter, and it steps down by itself (sharpness, shadows, frame
//   rate) when frames run slow. All the static scenery is merged into a few meshes.
//
// Reads only the normal Catan view.
window.CO3D = (function () {
  'use strict';
  const THREE_URL = (typeof window !== 'undefined' && window.CO3D_THREE_URL) || '/vendor/three.module.js'; // local copy (three.js r160, MIT)
  const THREE_BACKUP = 'https://unpkg.com/three@0.160.0/build/three.module.js';
  let THREE = null, loading = null, failed = false;
  const T = { now: null, raf: true, textureFromCanvas: null, canvas: null, quality: null }; // test hooks (node harness)

  // ---------------------------------------------------------------- small helpers
  const now = () => (T.now ? T.now() : (typeof performance !== 'undefined' ? performance.now() : Date.now())) / 1000;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function angDiff(a, b) { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; }
  // seeded random so scenery stays put between renders
  function rng(seed) { let t = seed >>> 0; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function newCanvas(w, h) {
    const cv = T.canvas ? T.canvas(w, h) : document.createElement('canvas');
    cv.width = w; cv.height = h;
    return cv;
  }
  let maxAniso = 1;
  function texture(cv, opts) {
    const tx = T.textureFromCanvas ? T.textureFromCanvas(cv) : new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = maxAniso;
    if (opts && opts.repeat) { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(opts.repeat, opts.repeat); }
    if (opts && opts.noMips) { tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; }
    tx.needsUpdate = true;
    return tx;
  }
  const NUM_FONT = '"Bricolage Grotesque", Georgia, "Times New Roman", serif';
  function shade(hex, f) { // lighten (f > 0) or darken (f < 0) a #rrggbb colour
    const c = new THREE.Color(hex);
    const hsl = {}; c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s, clamp(hsl.l + f, 0, 1));
    return c;
  }

  // ---------------------------------------------------------------- looks (one per theme)
  // tiles[res]: colour of the tile, its height, and the little scene on it (decor kind + colours).
  const LOOKS = {
    classic: {
      sea: '#2a6fa8', shallow: '#4c97c9', beach: '#e3cd96', frame: '#6b4423', frameTop: '#7d5232', table: '#3a2416', grain: 'wood',
      token: { face: '#f6e8c6', ink: '#2a2016', red: '#c8261d', rim: '#c9ac74' }, badge: { fill: '#f6e8c6', ink: '#3b2410', ring: '#5b3a1e' },
      robber: 'hood', boat: { hull: '#7a4b28', sail: '#f4ecd8' },
      tiles: {
        wood: { c: '#2f6e37', h: 0.24, d: 'pines', k: { trunk: '#6b4426', leaf: '#24572b', leaf2: '#2f7337' } },
        brick: { c: '#b8562f', h: 0.24, d: 'hills', k: { hill: '#9c4524', brick: '#d9764a' } },
        sheep: { c: '#89bd4c', h: 0.22, d: 'sheep', k: { body: '#f8f8f2', head: '#2b2b2b', grass: '#5f9a35' } },
        wheat: { c: '#e2b53c', h: 0.22, d: 'wheat', k: { stalk: '#e8bd3f', stalk2: '#c99a22', barn: '#a63a2a' } },
        ore: { c: '#7f8794', h: 0.3, d: 'mountains', k: { rock: '#6d7480', rock2: '#5c636e', snow: '#f2f4f7' } },
        desert: { c: '#dcc27e', h: 0.2, d: 'dunes', k: { dune: '#cfb26a', cactus: '#4f8a3a' } }
      },
      card: { wood: '#2f7a3a', brick: '#c0582f', sheep: '#8cc152', wheat: '#e6b93c', ore: '#8a929e' }
    },
    lakes: {
      sea: '#245f8c', shallow: '#3f88b8', beach: '#d8c595', frame: '#5a3a22', frameTop: '#6e4a2c', table: '#22301e', grain: 'wood',
      token: { face: '#f4ecd6', ink: '#1f2a22', red: '#b8231c', rim: '#a98f5c' }, badge: { fill: '#f4ecd6', ink: '#1f2a22', ring: '#2c4a3a' },
      robber: 'mosquito', boat: { hull: '#c23b22', sail: null },
      tiles: {
        wood: { c: '#1f4a2a', h: 0.26, d: 'pines', k: { trunk: '#5b3a22', leaf: '#1d4a2a', leaf2: '#2a6236', birch: true } },
        brick: { c: '#c98a84', h: 0.25, d: 'boulders', k: { rock: '#d8a49c', rock2: '#a8706a', block: '#e6bcb4' } },
        sheep: { c: '#76b84a', h: 0.21, d: 'pond', k: { water: '#3a83bf', dock: '#8a6a44', boat: '#c23b22', reed: '#3d6b2a' } },
        wheat: { c: '#dcbc48', h: 0.2, d: 'wildrice', k: { water: '#4a8fc0', stalk: '#f0d468', stalk2: '#b89a30', canoe: '#c8501e' } },
        ore: { c: '#8a4a36', h: 0.28, d: 'pit', k: { tier: '#9c5440', tier2: '#7a3c2c', truck: '#e0b030' } },
        desert: { c: '#3a7fbf', h: 0.12, d: 'lake', k: { loon: '#1a1a1a', white: '#f4f4f0', pad: '#4f8f3a' } }
      },
      card: { wood: '#2a5a34', brick: '#c98a84', sheep: '#3a83bf', wheat: '#dcbc48', ore: '#8a4a36' }
    },
    pirate: {
      sea: '#1592a8', shallow: '#46c7d0', beach: '#f1dea4', frame: '#5a3a1e', frameTop: '#704a26', table: '#2a1a10', grain: 'wood',
      token: { face: '#f8ecc8', ink: '#2b1b0c', red: '#b8231c', rim: '#a8844a' }, badge: { fill: '#f8ecc8', ink: '#2b1b0c', ring: '#1b1b1b' },
      robber: 'kraken', boat: { hull: '#3a2414', sail: '#1b1b1b' },
      tiles: {
        wood: { c: '#3f8f3a', h: 0.24, d: 'palms', k: { trunk: '#8a6038', leaf: '#2f8a2a', leaf2: '#45a83a', nut: '#5a3a1e' } },
        brick: { c: '#a85c34', h: 0.23, d: 'cane', k: { cane: '#7ab83a', cane2: '#a8d25a', barrel: '#6a3a1e', band: '#2a1a10' } },
        sheep: { c: '#d8709c', h: 0.22, d: 'parrots', k: { pole: '#6a4a2a', bush: '#2f8a2a', birds: ['#e6302a', '#2a7ae6', '#f2c230', '#2fbf4a'] } },
        wheat: { c: '#ecd040', h: 0.22, d: 'bananas', k: { stem: '#7a8a3a', leaf: '#4aa83a', fruit: '#f6d83a' } },
        ore: { c: '#7c7470', h: 0.3, d: 'goldmine', k: { rock: '#7a6a5a', rock2: '#5c5048', gold: '#f2c230', door: '#2a1e14' } },
        desert: { c: '#ecd9a0', h: 0.18, d: 'wreck', k: { hull: '#5a3a1e', hull2: '#3a2414', mast: '#4a2e18', sail: '#e8dcc0' } }
      },
      card: { wood: '#3f8f3a', brick: '#a8642e', sheep: '#e6302a', wheat: '#e6c83a', ore: '#d4a62a' }
    },
    frozen: {
      sea: '#122a3e', shallow: '#2a5674', beach: '#e4edf2', frame: '#4a3a2e', frameTop: '#5c4a3a', table: '#18222c', grain: 'speckle',
      token: { face: '#f4f8fb', ink: '#1a2a38', red: '#c0262a', rim: '#9fb4c4' }, badge: { fill: '#f4f8fb', ink: '#1a2a38', ring: '#3a5a72' },
      robber: 'bear', boat: { hull: '#6a4a32', sail: '#e8eef2' }, icebergs: true,
      tiles: {
        wood: { c: '#2f5a3e', h: 0.25, d: 'pines', k: { trunk: '#5b3a22', leaf: '#1a3e2a', leaf2: '#24503a', snow: '#ffffff' } },
        brick: { c: '#6cc8ec', h: 0.24, d: 'ice', k: { block: '#b8ecff', block2: '#8ad8f6', igloo: '#f6fbff' } },
        sheep: { c: '#b8996a', h: 0.22, d: 'reindeer', k: { body: '#6a4228', belly: '#efe4d2', antler: '#f0e2c4', tree: '#2a5a40' } },
        wheat: { c: '#3a64a8', h: 0.21, d: 'fishholes', k: { hole: '#0e2238', rack: '#6a4a32', fish: '#d8dee4', hut: '#d23a2a' } },
        ore: { c: '#4e535c', h: 0.31, d: 'mountains', k: { rock: '#5c636c', rock2: '#40454e', snow: '#ffffff', snowy: true } },
        desert: { c: '#f4f8fb', h: 0.22, d: 'glacier', k: { ice: '#e0f0fa', ice2: '#b8dcf0' } }
      },
      card: { wood: '#2f5a3e', brick: '#4ab8e4', sheep: '#9a7a4a', wheat: '#3a64a8', ore: '#5c636c' }
    },
    space: {
      sea: '#0c1030', shallow: '#232a5a', beach: '#6a7080', frame: '#5f646c', frameTop: '#7a8088', table: '#05060c', grain: 'stars', space: true,
      token: { face: '#eef0f6', ink: '#1a1c2c', red: '#d0262a', rim: '#8a8f98' }, badge: { fill: '#eef0f6', ink: '#1a1c2c', ring: '#5f646c' },
      robber: 'ufo', boat: null,
      tiles: {
        wood: { c: '#bfe6f6', h: 0.24, d: 'crystals', k: { ice: '#f2fbff', ice2: '#8ccdea' } },
        brick: { c: '#b4482a', h: 0.24, d: 'hills', k: { hill: '#8a3420', brick: '#d86a40' } },
        sheep: { c: '#3a9a5a', h: 0.22, d: 'domes', k: { dome: '#b8ffd0', base: '#c8ccd2', tube: '#9aa0a8' } },
        wheat: { c: '#e6aa2a', h: 0.22, d: 'solar', k: { panel: '#1e3a7a', frame: '#e8ecf2' } },
        ore: { c: '#5a5478', h: 0.3, d: 'metal', k: { rock: '#3e3a58', rock2: '#2e2a44', vein: '#d8dce4', rig: '#f0b030' } },
        desert: { c: '#a6a29c', h: 0.2, d: 'crater', k: { rim: '#8a8680', rock: '#6a6660', rover: '#e8e8ec' } }
      },
      card: { wood: '#8ab8dc', brick: '#c0582f', sheep: '#3fbf6a', wheat: '#e6a83a', ore: '#7a74a0' }
    },
    candy: {
      sea: '#7a4cc8', shallow: '#a37ae6', beach: '#fff2dc', frame: '#d0904e', frameTop: '#e8b070', table: '#e0609c', grain: 'sprinkles',
      token: { face: '#fff8f0', ink: '#4a1a3a', red: '#e0204a', rim: '#f0a0c0' }, badge: { fill: '#fff8f0', ink: '#4a1a3a', ring: '#c0508a' },
      robber: 'gummy', boat: { hull: '#f05a8a', sail: '#ffffff' },
      tiles: {
        wood: { c: '#7ad6a4', h: 0.24, d: 'lollipops', k: { stick: '#fbf6ee', pops: ['#f0386a', '#ffb02a', '#3a9af0', '#b04ae0'], swirl: '#ffffff' } },
        brick: { c: '#b06a34', h: 0.24, d: 'gingerhouses', k: { wall: '#9a5a2a', roof: '#ffffff', door: '#f03a6a', drop: ['#ff4a6a', '#3ac06a', '#ffd23a'] } },
        sheep: { c: '#f6a0c8', h: 0.22, d: 'gumdrops', k: { drops: ['#ff3a5a', '#ff9a2a', '#ffe03a', '#3ad07a', '#3a8aff', '#b05aff'] } },
        wheat: { c: '#ffe06a', h: 0.22, d: 'cupcakes', k: { cup: ['#4ab0f0', '#f05a8a', '#8a5ae0'], icing: ['#fff4f8', '#ffc0dc', '#c8f0ff'], cherry: '#e0203a' } },
        ore: { c: '#5ab0ee', h: 0.3, d: 'rockcandy', k: { stick: '#f6efe4', gems: ['#e8f8ff', '#b8e4ff', '#ffd0f0', '#d8c0ff'] } },
        desert: { c: '#5a3018', h: 0.16, d: 'choco', k: { choc: '#3e1e0c', wafer: '#e6b46a', drip: '#7a4224' } }
      },
      card: { wood: '#f0386a', brick: '#b06a34', sheep: '#f05a9a', wheat: '#f2c23a', ore: '#5ab0ee' }
    },
    dino: {
      sea: '#1f6e6a', shallow: '#3e9e8e', beach: '#dcc890', frame: '#5a4632', frameTop: '#6e5840', table: '#2a2014', grain: 'wood',
      token: { face: '#f6ecd0', ink: '#2a2014', red: '#c0261a', rim: '#a89060' }, badge: { fill: '#f6ecd0', ink: '#2a2014', ring: '#4a3a24' },
      robber: 'trex', boat: null,
      tiles: {
        wood: { c: '#245a26', h: 0.25, d: 'ferns', k: { trunk: '#5a3e22', frond: '#3a8a2a', frond2: '#5aaa3a' } },
        brick: { c: '#c4602c', h: 0.24, d: 'hills', k: { hill: '#a24a22', brick: '#e0844a' } },
        sheep: { c: '#a6d25a', h: 0.22, d: 'nests', k: { nest: '#8a6236', egg: '#f6f0e0', spot: '#7aa0c8' } },
        wheat: { c: '#e2b444', h: 0.22, d: 'wheat', k: { stalk: '#f0c84a', stalk2: '#c8982a', barn: null } },
        ore: { c: '#6e5e6a', h: 0.3, d: 'volcano', k: { rock: '#3a3236', rock2: '#5a5056', lava: '#ff5a1a', amber: '#ffa21a' } },
        desert: { c: '#2a2220', h: 0.16, d: 'tarpit', k: { tar: '#140e0c', bone: '#efe6d0', bubble: '#3a302c' } }
      },
      card: { wood: '#3a8a2a', brick: '#c4602c', sheep: '#e8e0c8', wheat: '#e2b444', ore: '#ffa21a' }
    },
    golf: {
      sea: '#1d5e8a', shallow: '#3e8ab8', beach: '#f0e2b0', frame: '#4a5a3a', frameTop: '#5c6e48', table: '#1e3a22', grain: 'mown',
      token: { face: '#ffffff', ink: '#1a2a1a', red: '#c8261d', rim: '#b8c8a8' }, badge: { fill: '#ffffff', ink: '#1a2a1a', ring: '#3a5a30' },
      robber: 'goose', boat: null,
      tiles: {
        wood: { c: '#28562c', h: 0.25, d: 'oaks', k: { trunk: '#5a3e22', leaf: '#2e7a32', leaf2: '#3e8e3a', tee: '#f4f4f0' } },
        brick: { c: '#f0dc9a', h: 0.21, d: 'bunkers', k: { sand: '#f8ecc0', lip: '#6aaa3a', rake: '#c8a060' } },
        sheep: { c: '#8e979e', h: 0.21, d: 'carts', k: { body: '#ffffff', roof: '#2a6a3a', seat: '#3a3a3a', line: '#f4f4f0' } },
        wheat: { c: '#7ed04e', h: 0.22, d: 'green', k: { green: '#9ae86a', flag: '#e8202a', pole: '#f4f4f4', stripe: '#6ec040' } },
        ore: { c: '#a8564a', h: 0.26, d: 'clubhouse', k: { wall: '#f4ecdc', roof: '#3a4a5a', bag: ['#1a3a8a', '#c82a2a', '#1a1a1a'], club: '#d8dce0' } },
        desert: { c: '#2f9ad0', h: 0.12, d: 'hazard', k: { water: '#4ab8e8', pad: '#3a8a3a', fountain: '#e8f6ff', ball: '#ffffff' } }
      },
      card: { wood: '#2e7a32', brick: '#e0c878', sheep: '#8e979e', wheat: '#6ec040', ore: '#a8564a' }
    },
    middle: { // Middle-earth: original art, no film designs. Golden elf woods, dwarf halls, horse plains, round green doors, mithril peaks.
      sea: '#2a4e5e', shallow: '#4a7a84', beach: '#cdbf96', frame: '#3e3226', frameTop: '#54442f', table: '#1e1812', grain: 'wood',
      token: { face: '#f2e6c4', ink: '#2a2014', red: '#a8201a', rim: '#a8905a' }, badge: { fill: '#f2e6c4', ink: '#2a2014', ring: '#6a5428' },
      robber: 'eye', boat: { hull: '#e8e4d8', sail: '#f6f2e6' },
      tiles: {
        wood: { c: '#2e5a2c', h: 0.25, d: 'elvenwood', k: { trunk: '#c8c4b4', gold: '#e0b43a', gold2: '#f0d060', green: '#3e7a34', lamp: '#fff2b0' } },
        brick: { c: '#8a7c6c', h: 0.27, d: 'dwarfhold', k: { rock: '#6e6458', rock2: '#8e8476', door: '#3a3430', trim: '#d8c89a', stone: '#b4a894' } },
        sheep: { c: '#c8b468', h: 0.22, d: 'horses', k: { coats: ['#6a4426', '#f0ece0', '#3a2a20', '#a87a4a'], mane: '#2a1e16', grass: '#a89848', banner: '#2e6a3a', pole: '#8a6a3a' } },
        wheat: { c: '#62b03e', h: 0.23, d: 'smials', k: { hill: '#8ccc5a', door: ['#2e7a3a', '#e0b030', '#b03a2a'], knob: '#e8c860', window: '#f8e8a8', crop: '#3e8a2a', crop2: '#78b84a', fence: '#8a6a44' } },
        ore: { c: '#7a8a9a', h: 0.32, d: 'mithril', k: { rock: '#5a626e', rock2: '#7a8492', snow: '#f4f8fc', snowy: true, gems: ['#e8f4ff', '#c4dcf4', '#f4f8ff'] } },
        desert: { c: '#5e4038', h: 0.18, d: 'doom', k: { rock: '#2a1a16', rock2: '#4a2e26', lava: '#ff5a14', amber: '#ff9a2a', ash: '#8a7a74' } }
      },
      card: { wood: '#e0b43a', brick: '#8a7c6c', sheep: '#a87a4a', wheat: '#5aa63a', ore: '#a8c4dc' }
    }
  };
  // Themed cartography finishes: one surface palette joins the land, sea and table.
  const CARTOGRAPHY = {
    pirate: {
      sea: '#1f7777', shallow: '#4d9690', beach: '#ddc58b', frame: '#503d30', frameTop: '#aa8155', table: '#294b4d', grain: 'chart',
      mapLine: '#d2b886', rimLine: '#e8c68a', sunTint: '#ffe8bf', skyTint: '#e6fff9', groundTint: '#5c665b',
      tiles: { wood: '#4e804a', brick: '#a76544', sheep: '#b97482', wheat: '#c3a044', ore: '#777a72', desert: '#d2bd82' }
    },
    middle: {
      sea: '#527465', shallow: '#738f72', beach: '#c4ad7b', frame: '#343a29', frameTop: '#746c48', table: '#3a4935', grain: 'atlas',
      mapLine: '#c8b582', rimLine: '#dfc486', sunTint: '#ffe5af', skyTint: '#eef5d5', groundTint: '#524a37',
      tiles: { wood: '#526543', brick: '#8b7865', sheep: '#a49452', wheat: '#83a269', ore: '#748183', desert: '#775a4c' }
    }
  };
  // The Clean and Party looks keep the classic island but brighter, on their own table.
  const SKIN_TABLE = { clean: '#d9dde6', party: '#2a1248' };
  const BRIGHT = { wood: '#4c9a5a', brick: '#d97a4e', sheep: '#a6d672', wheat: '#f2c94c', ore: '#a3aab8', desert: '#e9dbb0' };
  function lookFor(v, skin) {
    const id = v.theme && LOOKS[v.theme.id] ? v.theme.id : 'classic';
    const base = LOOKS[id];
    const scene = skin === 'themed' && CARTOGRAPHY[id];
    if (scene) {
      const tiles = {};
      Object.keys(base.tiles).forEach(r => { tiles[r] = Object.assign({}, base.tiles[r], { c: scene.tiles[r] }); });
      return Object.assign({ id, skin }, base, scene, { tiles });
    }
    if (id !== 'classic' || skin === 'themed') return Object.assign({ id, skin }, base);
    const tiles = {};
    Object.keys(base.tiles).forEach((r) => { tiles[r] = Object.assign({}, base.tiles[r], { c: BRIGHT[r] || base.tiles[r].c }); });
    return Object.assign({ id, skin }, base, { tiles, table: SKIN_TABLE[skin] || base.table, sea: skin === 'clean' ? '#5aa9dc' : base.sea, shallow: skin === 'clean' ? '#8cc8ec' : base.shallow, grain: skin === 'party' ? 'speckle' : skin === 'clean' ? 'plain' : base.grain });
  }

  // ---------------------------------------------------------------- renderer state
  let renderer = null, scene = null, camera = null, root = null, sun = null, hemi = null, envTex = null;
  let host = null, lastV = null, prevV = null, lastOpts = {};
  let boardKey = '', lookKey = '', look = null;
  let tableSurface = null;
  let quality = 2, loopOn = false, rafId = null, lastFrame = 0, slowFrames = 0, dirty = true, aspect = 16 / 9;
  let tvBox = false; // a smart TV or TV stick runs the page itself: no extra render scale, smaller board picture
  let prDrop = 0, shadowUntil = 0, shadowAt = -1, shadowWasBusy = false; // render-scale steps taken back on a slow machine; shadow redraws
  // Render scale: the screen's own pixel ratio, and a bit above it on 1x screens (most TVs) so edges and numbers
  // stay crisp. A pixel budget keeps a modest laptop on a big TV smooth, and if frames still run slow while
  // things move, adaptQuality steps the scale down before it drops shadows.
  function pixelRatio() {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const floor = Math.min(1, dpr);
    if (quality <= 0) return floor;
    const want = dpr < 1.5 && !tvBox ? dpr * (quality >= 2 ? 1.5 : 1.25) : dpr;
    const w = host ? Math.max(10, host.clientWidth || 0) : 1920, h = host ? Math.max(10, host.clientHeight || 0) : 1080;
    const fit = Math.sqrt((quality >= 2 ? 5.5e6 : 3.4e6) / (w * h));
    return Math.max(floor, Math.floor((Math.min(2, want, fit) - prDrop) * 4) / 4);
  }
  const geo = {}, mats = {};
  let isl = null; // island facts: centre, radius, frame radius, hex corners
  const tokens = []; // { hi, group, y, jump }
  const glows = {}; // hi -> mesh
  const pieces = new Map(); // key -> piece record
  const halos = []; // pulsing rings under the current player's buildings
  const flyers = []; // resource cards in the air
  const dust = []; // dust rings when a piece lands
  const confetti = []; // the winner's confetti burst { me, v, spin, t0 }
  const beats = []; // camera beats { kind, t0, t1, data }
  const leaving = []; // settlements shrinking away under a new city
  let robber = null; // { group, at, pos, hop, wake, parts }
  let dice = null, diceSeq = null, seaTex = null, homePts = null;
  const cam = { theta: 0, pitch: 1, dist: 20, look: null, ready: false };
  let fitCache = {};

  // Cheap devices (TV sticks, smart TVs, small laptops) start one step lighter.
  function startQuality() {
    if (T.quality != null) return T.quality;
    if (typeof window !== 'undefined' && window.CO3D_QUALITY != null) return Number(window.CO3D_QUALITY);
    if (typeof navigator === 'undefined') return 2;
    const ua = navigator.userAgent || '';
    if (/SMART-TV|SmartTV|Tizen|Web0S|WebOS|NetCast|BRAVIA|HbbTV|CrKey|AFT[A-Z]|Android TV|GoogleTV|Roku|Viera|AQUOS/i.test(ua)) { tvBox = true; return 1; }
    if ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) return 1;
    return 2;
  }

  // ---------------------------------------------------------------- merged static meshes
  // Everything that never moves (tiles, beaches, scenery, docks) goes into one geometry with vertex colours,
  // so a whole island is a handful of draw calls even on a TV stick.
  function Batch() { this.p = []; this.n = []; this.c = []; }
  const tmp = {};
  Batch.prototype.add = function (g, color, x, y, z, o) {
    o = o || {};
    const pos = g.attributes.position, nor = g.attributes.normal;
    tmp.m.compose(tmp.v.set(x, y, z), tmp.q.setFromEuler(tmp.e.set(o.rx || 0, o.ry || 0, o.rz || 0)), tmp.s.set(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1));
    tmp.nm.getNormalMatrix(tmp.m);
    const c = color && color.isColor ? color : tmp.c.set(color);
    for (let i = 0; i < pos.count; i++) {
      tmp.a.fromBufferAttribute(pos, i).applyMatrix4(tmp.m);
      this.p.push(tmp.a.x, tmp.a.y, tmp.a.z);
      tmp.a.fromBufferAttribute(nor, i).applyMatrix3(tmp.nm).normalize();
      this.n.push(tmp.a.x, tmp.a.y, tmp.a.z);
      this.c.push(c.r, c.g, c.b);
    }
  };
  Batch.prototype.mesh = function (material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    const me = new THREE.Mesh(g, material);
    me.castShadow = true; me.receiveShadow = true;
    return me;
  };
  // A merged geometry with no colours (for pieces that share one material per player).
  function merge(parts) {
    const b = new Batch();
    parts.forEach(([g, x, y, z, o]) => b.add(g, '#ffffff', x, y, z, o));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.computeBoundingSphere();
    return g;
  }
  const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };

  function m(key, make) { if (!mats[key] && make) mats[key] = make(); return mats[key]; }
  // Glossy plastic for pieces and dice: Phong + a painted room to reflect. Cheap, and works on WebGL1.
  function shiny(color, o) {
    const mt = new THREE.MeshPhongMaterial(Object.assign({ color, specular: 0x333333, shininess: 60 }, o || {}));
    if (envTex) { mt.envMap = envTex; mt.combine = THREE.AddOperation; mt.reflectivity = 0.22; }
    return mt;
  }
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

  // ---------------------------------------------------------------- setup
  function init(glCanvas) {
    quality = startQuality();
    const opts = { antialias: quality > 0, alpha: true, powerPreference: 'high-performance' };
    if (glCanvas) { opts.canvas = glCanvas.canvas; opts.context = glCanvas.context; }
    renderer = new THREE.WebGLRenderer(opts);
    renderer.setPixelRatio(pixelRatio());
    renderer.shadowMap.enabled = quality > 0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // redrawn only while something moves (frame)
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    if (renderer.domElement && renderer.domElement.classList) renderer.domElement.className = 'co3d-canvas';
    if (renderer.domElement && renderer.domElement.addEventListener) {
      renderer.domElement.addEventListener('webglcontextlost', (e) => { if (e.preventDefault) e.preventDefault(); giveUp(); });
    }
    maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 200);
    root = new THREE.Group();
    scene.add(root);
    hemi = new THREE.HemisphereLight(0xfff8ef, 0x6b5a48, 1.0);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff1dc, 1.9);
    sun.position.set(-7, 15, 9);
    sun.castShadow = quality > 0;
    sun.shadow.mapSize.set(quality >= 2 ? 2048 : 1024, quality >= 2 ? 2048 : 1024);
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    scene.add(sun.target);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.45);
    fill.position.set(9, 6, -7);
    scene.add(fill);
    cam.look = new THREE.Vector3();
    tmp.m = new THREE.Matrix4(); tmp.nm = new THREE.Matrix3(); tmp.q = new THREE.Quaternion(); tmp.e = new THREE.Euler();
    tmp.v = new THREE.Vector3(); tmp.s = new THREE.Vector3(); tmp.a = new THREE.Vector3(); tmp.c = new THREE.Color();
    try { envTex = makeEnv(); } catch (e) { envTex = null; }
    buildGeometry();
  }

  // Unit shapes the scenery is built from (flat shaded, non-indexed so they merge).
  function buildGeometry() {
    geo.cone6 = flat(new THREE.ConeGeometry(1, 1, 6));
    geo.cone5 = flat(new THREE.ConeGeometry(1, 1, 5));
    geo.cone8 = flat(new THREE.ConeGeometry(1, 1, 8));
    geo.cyl6 = flat(new THREE.CylinderGeometry(1, 1, 1, 6));
    geo.cyl8 = flat(new THREE.CylinderGeometry(1, 1, 1, 8));
    geo.cyl12 = flat(new THREE.CylinderGeometry(1, 1, 1, 12));
    geo.box = flat(new THREE.BoxGeometry(1, 1, 1));
    geo.ball = flat(new THREE.SphereGeometry(1, 8, 6));
    geo.rock = flat(new THREE.IcosahedronGeometry(1, 0));
    geo.dome = flat(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2));
    geo.hexTile = flat(new THREE.CylinderGeometry(0.94, 0.975, 1, 6));
    geo.hexFlat = flat(new THREE.CylinderGeometry(1, 1, 1, 6));
    geo.torus = flat(new THREE.TorusGeometry(1, 0.22, 5, 14));
    geo.octa = flat(new THREE.OctahedronGeometry(1, 0));
    // pieces
    const house = new THREE.Shape([new THREE.Vector2(-0.12, 0), new THREE.Vector2(0.12, 0), new THREE.Vector2(0.12, 0.16), new THREE.Vector2(0, 0.28), new THREE.Vector2(-0.12, 0.16)]);
    const houseG = new THREE.ExtrudeGeometry(house, { depth: 0.2, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
    houseG.translate(0, 0, -0.1);
    geo.settlement = merge([[flat(houseG), 0, 0, 0], [geo.box, 0.06, 0.25, 0.05, { sx: 0.04, sy: 0.08, sz: 0.04 }]]);
    const hall = new THREE.Shape([new THREE.Vector2(-0.2, 0), new THREE.Vector2(0.2, 0), new THREE.Vector2(0.2, 0.17), new THREE.Vector2(-0.2, 0.17)]);
    const hallG = new THREE.ExtrudeGeometry(hall, { depth: 0.22, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
    hallG.translate(0.04, 0, -0.11);
    const tower = new THREE.Shape([new THREE.Vector2(-0.1, 0), new THREE.Vector2(0.1, 0), new THREE.Vector2(0.1, 0.32), new THREE.Vector2(0, 0.45), new THREE.Vector2(-0.1, 0.32)]);
    const towerG = new THREE.ExtrudeGeometry(tower, { depth: 0.22, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
    towerG.translate(-0.13, 0, -0.11);
    geo.city = merge([[flat(hallG), 0, 0, 0], [flat(towerG), 0, 0, 0], [geo.box, 0.12, 0.19, 0, { sx: 0.18, sy: 0.04, sz: 0.24 }]]);
    geo.road = flat(roundedBox(1, 0.1, 0.15, 0.035, 2));
    geo.ring = new THREE.RingGeometry(0.62, 1, 32); geo.ring.rotateX(-Math.PI / 2);
    geo.disc = new THREE.CircleGeometry(1, 32); geo.disc.rotateX(-Math.PI / 2);
    geo.glow = new THREE.CylinderGeometry(0.9, 0.9, 0.02, 6);
    geo.card = new THREE.BoxGeometry(0.26, 0.012, 0.36);
    geo.die = roundedBox(0.34, 0.34, 0.34, 0.055, 4);
    geo.token = new THREE.CylinderGeometry(0.3, 0.31, 0.06, 28);
    geo.tokenFace = new THREE.PlaneGeometry(0.56, 0.56); geo.tokenFace.rotateX(-Math.PI / 2);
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

  // ---------------------------------------------------------------- textures
  const texCache = {};
  function tokenTexture(num, tk) {
    const key = 'tok' + num + tk.ink + tk.red;
    if (texCache[key]) return texCache[key];
    const c = newCanvas(256, 256), g = c.getContext('2d');
    const red = num === 6 || num === 8;
    g.fillStyle = red ? tk.red : tk.ink;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 ' + (red ? 132 : 118) + 'px ' + NUM_FONT;
    g.fillText(String(num), 128, 112);
    const pips = 6 - Math.abs(7 - num);
    for (let i = 0; i < pips; i++) { g.beginPath(); g.arc(128 + (i - (pips - 1) / 2) * 26, 202, 9.5, 0, Math.PI * 2); g.fill(); }
    return (texCache[key] = texture(c));
  }
  function badgeTexture(type, L) {
    const key = 'badge' + type + L.id + L.skin;
    if (texCache[key]) return texCache[key];
    const c = newCanvas(256, 256), g = c.getContext('2d');
    g.beginPath(); g.arc(128, 128, 110, 0, Math.PI * 2);
    g.fillStyle = L.badge.fill; g.fill();
    g.lineWidth = 14; g.strokeStyle = L.badge.ring; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = L.badge.ink;
    if (type === 'generic') {
      g.font = '900 92px Inter, Arial, sans-serif'; g.fillText('3:1', 128, 120);
      g.font = '800 40px Inter, Arial, sans-serif'; g.fillText('ANY', 128, 178);
    } else {
      window.CatanArt.paintResource(g, type, L.id, L.skin, 128, 94, 98, L.badge.ink);
      g.fillStyle = L.badge.ink; g.font = '900 58px Inter, Arial, sans-serif'; g.fillText('2:1', 128, 184);
    }
    return (texCache[key] = texture(c));
  }
  function cardTexture(res, L) {
    const key = 'card' + res + L.id + L.skin;
    if (texCache[key]) return texCache[key];
    const c = newCanvas(128, 176), g = c.getContext('2d');
    g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 128, 176);
    g.fillStyle = (L.card && L.card[res]) || '#888888'; g.fillRect(8, 8, 112, 160);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(64, 82, 40, 0, Math.PI * 2); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    window.CatanArt.paintResource(g, res, L.id, L.skin, 64, 82, 60, L.badge.ink);
    return (texCache[key] = texture(c));
  }
  function tableTexture(L) {
    const cv = newCanvas(512, 512), x = cv.getContext('2d');
    x.fillStyle = L.table; x.fillRect(0, 0, 512, 512);
    const r = rng(7);
    if (L.mapLine) {
      const glow = x.createRadialGradient(180, 150, 25, 180, 150, 430);
      glow.addColorStop(0, L.table); glow.addColorStop(1, '#161f1b');
      x.fillStyle = glow; x.fillRect(0, 0, 512, 512);
      x.globalAlpha = .24; x.strokeStyle = L.mapLine;
      if (L.grain === 'chart') {
        for (let i = 0; i <= 512; i += 64) {
          x.lineWidth = i % 256 === 0 ? 1.8 : .7;
          x.beginPath(); x.moveTo(i,0); x.lineTo(i,512); x.moveTo(0,i); x.lineTo(512,i); x.stroke();
        }
        x.lineWidth = .8;
        for (let i=0; i<8; i++) {
          const a=i*Math.PI/4;
          x.beginPath(); x.moveTo(256,256); x.lineTo(256+460*Math.cos(a),256+460*Math.sin(a)); x.stroke();
        }
      } else {
        for(let i=0;i<8;i++) {
          x.lineWidth = i % 3 === 0 ? 1.5 : .8; x.beginPath();
          for(let j=0;j<=64;j++){
            const a=j*Math.PI/32, radius=51+19*i+14*Math.cos(3*a)+8*Math.sin(5*a);
            const px=118+radius*Math.cos(a)*1.28, py=138+radius*Math.sin(a);
            if(j) x.lineTo(px,py); else x.moveTo(px,py);
          }
          x.stroke();
        }
      }
      x.globalAlpha = .11;
      for(let i=0;i<700;i++){x.fillStyle=i%2?L.mapLine:'#161d15';x.fillRect(r()*512,r()*512,1.3+r()*1.8,1);}
      x.globalAlpha=1;
    } else if (L.grain === 'wood') {
      for (let i = 0; i < 90; i++) {
        const y = r() * 512;
        x.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,220,180,.06)';
        x.lineWidth = 1 + r() * 3;
        x.beginPath(); x.moveTo(0, y);
        for (let k = 1; k <= 8; k++) x.lineTo(k * 64, y + Math.sin(k + i) * 4 * r());
        x.stroke();
      }
    } else if (L.grain === 'sprinkles') { // a frosted table covered in sprinkles
      const cols = ['#ffffff', '#ffe03a', '#3ad07a', '#3a8aff', '#ff3a5a', '#b05aff'];
      for (let i = 0; i < 700; i++) {
        x.save(); x.translate(r() * 512, r() * 512); x.rotate(r() * Math.PI);
        x.fillStyle = cols[i % cols.length]; x.fillRect(-5, -1.5, 10, 3); x.restore();
      }
    } else if (L.grain === 'mown') { // mown grass stripes
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; x.fillRect(0, i * 64, 512, 64); }
      for (let i = 0; i < 1400; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.05)'; x.fillRect(r() * 512, r() * 512, 1, 3 + r() * 3); }
    } else if (L.grain === 'speckle' || L.grain === 'stars') {
      for (let i = 0; i < (L.grain === 'stars' ? 260 : 1600); i++) {
        const a = L.grain === 'stars' ? 0.3 + r() * 0.7 : 0.05 + r() * 0.08;
        x.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
        const s = L.grain === 'stars' ? (r() < 0.1 ? 2.2 : 1.1) : 1 + r() * 2;
        x.fillRect(r() * 512, r() * 512, s, s);
      }
    }
    return texture(cv, { repeat: L.mapLine ? 3 : L.grain === 'stars' ? 3 : 6 });
  }
  // Light ripples on the sea; the texture drifts slowly (cheap: no shader work, just an offset).
  function seaTexture(L) {
    const cv = newCanvas(256, 256), x = cv.getContext('2d');
    const r = rng(11);
    if (L && L.space) { // open space around the colony: a dark sky full of stars and a faint nebula
      x.fillStyle = L.sea; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 6; i++) {
        const g = x.createRadialGradient(r() * 256, r() * 256, 2, 128, 128, 140);
        x.globalAlpha = 0.12; g.addColorStop(0, i % 2 ? '#7a4ad8' : '#2a8ad8'); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(0, 0, 256, 256); x.globalAlpha = 1;
      }
      for (let i = 0; i < 140; i++) {
        x.fillStyle = 'rgba(255,255,255,' + (0.35 + r() * 0.65).toFixed(2) + ')';
        const sz = r() < 0.08 ? 2 : 1;
        x.fillRect(r() * 256, r() * 256, sz, sz);
      }
      return texture(cv, { repeat: 3 });
    }
    if (L && L.mapLine) {
      x.fillStyle='#d1ddd6'; x.fillRect(0,0,256,256); x.strokeStyle='#f1f4e8';
      x.globalAlpha=.55; x.lineWidth=1.2;
      for(let i=0;i<16;i++) {
        const y=i*16+4;
        x.beginPath();
        for(let j=0;j<=32;j++){
          const k=j*8, yy=y+3*Math.sin(k/256*Math.PI*6+i*.6)+1.5*Math.sin(k/256*Math.PI*12);
          if(j) x.lineTo(k,yy); else x.moveTo(k,yy);
        }
        x.stroke();
      }
      x.globalAlpha=1;
      return texture(cv,{repeat:5});
    }
    x.fillStyle = '#d4dde8'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 80; i++) {
      const cx = r() * 256, cy = r() * 256, w = 10 + r() * 26;
      x.fillStyle = 'rgba(255,255,255,' + (0.35 + r() * 0.4).toFixed(2) + ')';
      x.beginPath(); x.ellipse(cx, cy, w, w * 0.22, 0, 0, Math.PI * 2); x.fill();
    }
    return texture(cv, { repeat: 7 });
  }

  // ---------------------------------------------------------------- scenery (one little scene per tile)
  // B: the batch, (x, z): tile centre, top: tile height, r: seeded random, k: colours, n: detail (1 full, 0.5 light)
  function spotsFor(r, x, z, count, minR, maxR) {
    const out = [];
    for (let i = 0; i < count; i++) {
      let best = null;
      for (let k = 0; k < 14; k++) {
        const a = r() * Math.PI * 2, d = minR + r() * (maxR - minR);
        const p = [x + Math.sin(a) * d, z + Math.cos(a) * d];
        const far = out.reduce((mn, q) => Math.min(mn, Math.hypot(q[0] - p[0], q[1] - p[1])), 9);
        if (!best || far > best.far) best = { p, far };
        if (far > 0.2) break;
      }
      out.push(best.p);
    }
    return out;
  }
  const DECOR = {
    pines(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(7 * n), 0.4, 0.72).forEach(([px, pz], i) => {
        const s = 0.75 + r() * 0.5;
        if (k.birch && i % 3 === 2) {
          B.add(geo.cyl6, '#efece4', px, top + 0.14 * s, pz, { sx: 0.022, sy: 0.28 * s, sz: 0.022 });
          B.add(geo.ball, i % 2 ? '#8ab840' : '#a8c848', px, top + 0.3 * s, pz, { sx: 0.1 * s, sy: 0.12 * s, sz: 0.1 * s });
          return;
        }
        B.add(geo.cyl6, k.trunk, px, top + 0.04, pz, { sx: 0.026, sy: 0.08, sz: 0.026 });
        B.add(geo.cone6, i % 2 ? k.leaf : k.leaf2, px, top + 0.07 + 0.13 * s, pz, { sx: 0.12 * s, sy: 0.26 * s, sz: 0.12 * s, ry: r() * 3 });
        B.add(geo.cone6, i % 2 ? k.leaf2 : k.leaf, px, top + 0.07 + 0.24 * s, pz, { sx: 0.085 * s, sy: 0.2 * s, sz: 0.085 * s, ry: r() * 3 });
        if (k.snow) B.add(geo.cone6, k.snow, px, top + 0.07 + 0.31 * s, pz, { sx: 0.05 * s, sy: 0.08 * s, sz: 0.05 * s });
      });
    },
    palms(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(5 * n), 0.42, 0.7).forEach(([px, pz]) => {
        const s = 0.8 + r() * 0.4, lean = (r() - 0.5) * 0.5, dir = r() * Math.PI * 2;
        let cx = px, cz = pz, cy = top;
        for (let j = 0; j < 4; j++) { // a slightly bent trunk
          B.add(geo.cyl6, k.trunk, cx, cy + 0.05 * s, cz, { sx: 0.025, sy: 0.1 * s, sz: 0.025, rz: lean * Math.cos(dir), rx: lean * Math.sin(dir) });
          cx += Math.cos(dir) * lean * 0.05; cz += Math.sin(dir) * lean * 0.05; cy += 0.09 * s;
        }
        for (let j = 0; j < 6; j++) {
          const a = j / 6 * Math.PI * 2 + r();
          B.add(geo.cone5, j % 2 ? k.leaf : k.leaf2, cx + Math.sin(a) * 0.09 * s, cy + 0.02, cz + Math.cos(a) * 0.09 * s, { sx: 0.035 * s, sy: 0.2 * s, sz: 0.012, rx: Math.cos(a) * 1.25, rz: -Math.sin(a) * 1.25 });
        }
        B.add(geo.ball, k.nut, cx, cy - 0.01, cz, { s: 0.025 });
      });
    },
    hills(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, 2, 0.45, 0.62).forEach(([px, pz]) => B.add(geo.dome, k.hill, px, top, pz, { sx: 0.2, sy: 0.12, sz: 0.2 }));
      spotsFor(r, x, z, Math.round(5 * n), 0.42, 0.72).forEach(([px, pz]) => {
        const ry = r() * 3;
        B.add(geo.box, k.brick, px, top + 0.03, pz, { sx: 0.12, sy: 0.055, sz: 0.065, ry });
        if (r() < 0.6) B.add(geo.box, k.brick, px, top + 0.085, pz, { sx: 0.12, sy: 0.055, sz: 0.065, ry: ry + 0.3 });
      });
    },
    boulders(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(5 * n), 0.4, 0.72).forEach(([px, pz], i) => {
        const s = 0.07 + r() * 0.07;
        B.add(geo.rock, i % 2 ? k.rock : k.rock2, px, top + s * 0.6, pz, { sx: s * 1.3, sy: s, sz: s * 1.1, ry: r() * 3 });
      });
      spotsFor(r, x, z, 3, 0.45, 0.65).forEach(([px, pz]) => B.add(geo.box, k.block, px, top + 0.05, pz, { sx: 0.13, sy: 0.1, sz: 0.1, ry: r() * 3 }));
    },
    cane(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(12 * n), 0.4, 0.74).forEach(([px, pz], i) => B.add(geo.cyl6, i % 3 ? k.cane : k.cane2, px, top + 0.13, pz, { sx: 0.018, sy: 0.26 + r() * 0.06, sz: 0.018, rz: (r() - 0.5) * 0.25 }));
      spotsFor(r, x, z, 2, 0.45, 0.6).forEach(([px, pz]) => {
        B.add(geo.cyl12, k.barrel, px, top + 0.08, pz, { sx: 0.075, sy: 0.16, sz: 0.075 });
        B.add(geo.cyl12, k.band, px, top + 0.04, pz, { sx: 0.078, sy: 0.015, sz: 0.078 });
        B.add(geo.cyl12, k.band, px, top + 0.12, pz, { sx: 0.078, sy: 0.015, sz: 0.078 });
      });
    },
    ice(B, x, z, top, r, k, n) {
      const [ix, iz] = spotsFor(r, x, z, 1, 0.5, 0.6)[0];
      B.add(geo.dome, k.igloo, ix, top, iz, { sx: 0.2, sy: 0.17, sz: 0.2 });
      B.add(geo.box, k.igloo, ix + 0.17, top + 0.05, iz, { sx: 0.1, sy: 0.1, sz: 0.1, ry: Math.atan2(ix - x, iz - z) });
      spotsFor(r, x, z, Math.round(5 * n), 0.42, 0.74).forEach(([px, pz], i) => {
        if (Math.hypot(px - ix, pz - iz) < 0.26) return;
        const ry = r() * 3;
        B.add(geo.box, i % 2 ? k.block : k.block2, px, top + 0.045, pz, { sx: 0.12, sy: 0.09, sz: 0.09, ry });
        if (r() < 0.5) B.add(geo.box, k.block, px, top + 0.13, pz, { sx: 0.1, sy: 0.08, sz: 0.08, ry: ry + 0.4 });
      });
    },
    sheep(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(4 * n), 0.42, 0.68).forEach(([px, pz]) => {
        const ry = r() * Math.PI * 2;
        B.add(geo.ball, k.body, px, top + 0.09, pz, { sx: 0.1, sy: 0.075, sz: 0.075, ry });
        B.add(geo.ball, k.head, px + Math.cos(ry) * 0.1, top + 0.1, pz - Math.sin(ry) * 0.1, { s: 0.04 });
        [[0.05, 0.035], [0.05, -0.035], [-0.05, 0.035], [-0.05, -0.035]].forEach(([a, b]) => B.add(geo.cyl6, k.head, px + Math.cos(ry) * a + Math.sin(ry) * b, top + 0.025, pz - Math.sin(ry) * a + Math.cos(ry) * b, { sx: 0.012, sy: 0.05, sz: 0.012 }));
      });
      spotsFor(r, x, z, Math.round(5 * n), 0.4, 0.74).forEach(([px, pz]) => B.add(geo.cone5, k.grass, px, top + 0.04, pz, { sx: 0.05, sy: 0.08, sz: 0.05 }));
    },
    reindeer(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(3 * n), 0.42, 0.66).forEach(([px, pz]) => {
        const ry = r() * Math.PI * 2, c = Math.cos(ry), s = Math.sin(ry);
        B.add(geo.box, k.body, px, top + 0.1, pz, { sx: 0.16, sy: 0.07, sz: 0.07, ry });
        B.add(geo.box, k.belly, px, top + 0.07, pz, { sx: 0.14, sy: 0.02, sz: 0.072, ry });
        B.add(geo.box, k.body, px + c * 0.09, top + 0.16, pz - s * 0.09, { sx: 0.05, sy: 0.1, sz: 0.04, ry, rz: -0.4 });
        B.add(geo.box, k.body, px + c * 0.12, top + 0.2, pz - s * 0.12, { sx: 0.06, sy: 0.04, sz: 0.04, ry });
        [-1, 1].forEach((side) => B.add(geo.cyl6, k.antler, px + c * 0.1 - s * side * 0.025, top + 0.27, pz - s * 0.1 - c * side * 0.025, { sx: 0.008, sy: 0.1, sz: 0.008, rx: side * 0.5 * c, rz: side * 0.5 * s }));
        [[0.06, 0.025], [0.06, -0.025], [-0.06, 0.025], [-0.06, -0.025]].forEach(([a, b]) => B.add(geo.cyl6, k.body, px + c * a + s * b, top + 0.035, pz - s * a + c * b, { sx: 0.01, sy: 0.07, sz: 0.01 }));
      });
      spotsFor(r, x, z, 2, 0.5, 0.72).forEach(([px, pz]) => B.add(geo.cone6, k.tree, px, top + 0.14, pz, { sx: 0.08, sy: 0.26, sz: 0.08 }));
    },
    parrots(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(4 * n), 0.42, 0.7).forEach(([px, pz], i) => {
        B.add(geo.cyl6, k.pole, px, top + 0.12, pz, { sx: 0.012, sy: 0.24, sz: 0.012 });
        B.add(geo.cyl6, k.pole, px, top + 0.235, pz, { sx: 0.01, sy: 0.12, sz: 0.01, rz: Math.PI / 2, ry: r() * 3 });
        const c = k.birds[i % k.birds.length];
        B.add(geo.ball, c, px, top + 0.28, pz, { sx: 0.035, sy: 0.05, sz: 0.035 });
        B.add(geo.cone5, c, px, top + 0.22, pz + 0.01, { sx: 0.02, sy: 0.08, sz: 0.012, rx: Math.PI });
        B.add(geo.cone5, '#f2c230', px + 0.03, top + 0.29, pz, { sx: 0.012, sy: 0.03, sz: 0.012, rz: -Math.PI / 2 });
      });
      spotsFor(r, x, z, Math.round(4 * n), 0.45, 0.74).forEach(([px, pz]) => B.add(geo.ball, k.bush, px, top + 0.05, pz, { sx: 0.09, sy: 0.07, sz: 0.09 }));
    },
    pond(B, x, z, top, r, k, n) {
      const a = r() * Math.PI * 2, px = x + Math.sin(a) * 0.5, pz = z + Math.cos(a) * 0.5;
      B.add(geo.cyl12, k.water, px, top + 0.003, pz, { sx: 0.3, sy: 0.012, sz: 0.24, ry: a });
      B.add(geo.box, k.dock, px + Math.sin(a) * 0.2, top + 0.025, pz + Math.cos(a) * 0.2, { sx: 0.05, sy: 0.02, sz: 0.2, ry: a });
      B.add(geo.ball, k.boat, px - Math.cos(a) * 0.08, top + 0.02, pz + Math.sin(a) * 0.08, { sx: 0.1, sy: 0.025, sz: 0.04, ry: a + 1.2 });
      spotsFor(r, x, z, Math.round(6 * n), 0.42, 0.74).forEach(([qx, qz]) => {
        if (Math.hypot(qx - px, qz - pz) < 0.3) return;
        B.add(geo.cyl6, k.reed, qx, top + 0.06, qz, { sx: 0.01, sy: 0.12, sz: 0.01 });
        B.add(geo.cyl6, '#6a4a2a', qx, top + 0.12, qz, { sx: 0.016, sy: 0.04, sz: 0.016 });
      });
    },
    wheat(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(10 * n), 0.4, 0.74).forEach(([px, pz], i) => {
        B.add(geo.cyl6, i % 3 ? k.stalk : k.stalk2, px, top + 0.09, pz, { sx: 0.04, sy: 0.18, sz: 0.04, rz: (r() - 0.5) * 0.2 });
        B.add(geo.cone6, k.stalk2, px, top + 0.2, pz, { sx: 0.045, sy: 0.06, sz: 0.045 });
      });
      if (n >= 1 && k.barn) {
        const [bx, bz] = spotsFor(r, x, z, 1, 0.55, 0.62)[0];
        B.add(geo.box, k.barn, bx, top + 0.06, bz, { sx: 0.14, sy: 0.12, sz: 0.11, ry: 0.5 });
        B.add(geo.cyl6, '#5a2a1e', bx, top + 0.14, bz, { sx: 0.085, sy: 0.07, sz: 0.085, ry: 0.5 + Math.PI / 6 });
      }
    },
    wildrice(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, 3, 0.45, 0.62).forEach(([px, pz]) => B.add(geo.cyl12, k.water, px, top + 0.003, pz, { sx: 0.2, sy: 0.012, sz: 0.14, ry: r() * 3 }));
      spotsFor(r, x, z, Math.round(14 * n), 0.4, 0.75).forEach(([px, pz], i) => B.add(geo.cyl6, i % 2 ? k.stalk : k.stalk2, px, top + 0.1, pz, { sx: 0.01, sy: 0.2 + r() * 0.06, sz: 0.01, rz: (r() - 0.5) * 0.35 }));
      const [cx, cz] = spotsFor(r, x, z, 1, 0.5, 0.56)[0];
      B.add(geo.ball, k.canoe, cx, top + 0.025, cz, { sx: 0.16, sy: 0.03, sz: 0.035, ry: r() * 3 });
    },
    bananas(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(4 * n), 0.42, 0.7).forEach(([px, pz]) => {
        B.add(geo.cyl6, k.stem, px, top + 0.12, pz, { sx: 0.03, sy: 0.24, sz: 0.03 });
        for (let j = 0; j < 5; j++) {
          const a = j / 5 * Math.PI * 2 + r();
          B.add(geo.cone5, k.leaf, px + Math.sin(a) * 0.07, top + 0.24, pz + Math.cos(a) * 0.07, { sx: 0.05, sy: 0.2, sz: 0.012, rx: Math.cos(a) * 1.0, rz: -Math.sin(a) * 1.0 });
        }
        B.add(geo.cyl6, k.fruit, px + 0.04, top + 0.17, pz, { sx: 0.03, sy: 0.07, sz: 0.03, rz: 0.4 });
        B.add(geo.cyl6, k.fruit, px - 0.02, top + 0.16, pz + 0.035, { sx: 0.03, sy: 0.07, sz: 0.03, rx: 0.4 });
      });
    },
    solar(B, x, z, top, r, k, n) {
      const rows = n >= 1 ? [-0.5, -0.25, 0.25, 0.5] : [-0.4, 0.4];
      rows.forEach((dz) => [-0.45, -0.18, 0.18, 0.45].forEach((dx) => {
        if (Math.hypot(dx, dz) < 0.4 || Math.hypot(dx, dz) > 0.76) return;
        B.add(geo.cyl6, k.frame, x + dx, top + 0.04, z + dz, { sx: 0.012, sy: 0.08, sz: 0.012 });
        B.add(geo.box, k.frame, x + dx, top + 0.085, z + dz, { sx: 0.2, sy: 0.012, sz: 0.13, rx: -0.5 });
        B.add(geo.box, k.panel, x + dx, top + 0.092, z + dz - 0.002, { sx: 0.185, sy: 0.008, sz: 0.115, rx: -0.5 });
      }));
    },
    fishholes(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(4 * n), 0.42, 0.7).forEach(([px, pz]) => B.add(geo.cyl12, k.hole, px, top + 0.004, pz, { sx: 0.06, sy: 0.01, sz: 0.06 }));
      const [hx, hz] = spotsFor(r, x, z, 1, 0.52, 0.6)[0];
      B.add(geo.box, k.hut, hx, top + 0.06, hz, { sx: 0.13, sy: 0.12, sz: 0.11, ry: 0.4 });
      B.add(geo.cyl6, '#e8eef2', hx, top + 0.13, hz, { sx: 0.08, sy: 0.05, sz: 0.08, ry: 0.4 + Math.PI / 6 });
      const [rx, rz] = spotsFor(r, x, z, 1, 0.5, 0.6)[0];
      [-0.08, 0.08].forEach((d) => B.add(geo.cyl6, k.rack, rx + d, top + 0.08, rz, { sx: 0.01, sy: 0.16, sz: 0.01 }));
      B.add(geo.cyl6, k.rack, rx, top + 0.15, rz, { sx: 0.008, sy: 0.18, sz: 0.008, rz: Math.PI / 2 });
      [-0.05, 0, 0.05].forEach((d) => B.add(geo.ball, k.fish, rx + d, top + 0.11, rz, { sx: 0.012, sy: 0.04, sz: 0.008 }));
    },
    domes(B, x, z, top, r, k, n) {
      const pts = spotsFor(r, x, z, Math.round(3 * n) || 1, 0.45, 0.66);
      pts.forEach(([px, pz], i) => {
        const s = 0.13 + r() * 0.05;
        B.add(geo.cyl12, k.base, px, top + 0.01, pz, { sx: s * 1.08, sy: 0.02, sz: s * 1.08 });
        B.add(geo.dome, k.dome, px, top + 0.02, pz, { s });
        if (i > 0) {
          const [qx, qz] = pts[i - 1], mx = (px + qx) / 2, mz = (pz + qz) / 2, len = Math.hypot(px - qx, pz - qz);
          B.add(geo.cyl6, k.tube, mx, top + 0.03, mz, { sx: 0.02, sy: len, sz: 0.02, rx: Math.PI / 2, ry: Math.atan2(px - qx, pz - qz) });
        }
      });
      const [ax, az] = spotsFor(r, x, z, 1, 0.6, 0.7)[0];
      B.add(geo.cyl6, k.tube, ax, top + 0.12, az, { sx: 0.008, sy: 0.24, sz: 0.008 });
      B.add(geo.dome, k.base, ax, top + 0.22, az, { sx: 0.05, sy: 0.02, sz: 0.05, rx: 0.6 });
    },
    mountains(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, 3, 0.42, 0.64).forEach(([px, pz], i) => {
        const s = 0.8 + r() * 0.5;
        B.add(geo.cone6, i % 2 ? k.rock : k.rock2, px, top + 0.22 * s, pz, { sx: 0.21 * s, sy: 0.44 * s, sz: 0.21 * s, ry: r() * 3 });
        const cap = k.snowy ? 0.55 : 0.32;
        B.add(geo.cone6, k.snow, px, top + 0.44 * s - 0.44 * s * cap / 2 + 0.005, pz, { sx: 0.21 * s * cap + 0.01, sy: 0.44 * s * cap, sz: 0.21 * s * cap + 0.01, ry: r() * 3 });
      });
      spotsFor(r, x, z, Math.round(3 * n), 0.5, 0.74).forEach(([px, pz]) => B.add(geo.rock, k.rock2, px, top + 0.03, pz, { s: 0.05, ry: r() * 3 }));
    },
    pit(B, x, z, top, r, k, n) { // an open pit mine on the Iron Range: stepped red terraces and a haul truck
      const [px, pz] = spotsFor(r, x, z, 1, 0.48, 0.52)[0];
      [0.32, 0.24, 0.16].forEach((rad, i) => B.add(geo.cyl8, i % 2 ? k.tier2 : k.tier, px, top + 0.03 + i * 0.06, pz, { sx: rad, sy: 0.06, sz: rad * 0.85, ry: 0.3 }));
      B.add(geo.cyl8, '#5a2a1e', px, top + 0.2, pz, { sx: 0.1, sy: 0.02, sz: 0.085, ry: 0.3 });
      const [tx, tz] = spotsFor(r, x, z, 1, 0.62, 0.7)[0];
      B.add(geo.box, k.truck, tx, top + 0.045, tz, { sx: 0.12, sy: 0.06, sz: 0.07, ry: 1 });
      B.add(geo.box, '#3a3a3a', tx + 0.04, top + 0.095, tz - 0.03, { sx: 0.05, sy: 0.05, sz: 0.06, ry: 1 });
      spotsFor(r, x, z, Math.round(3 * n), 0.62, 0.74).forEach(([qx, qz]) => B.add(geo.rock, k.tier2, qx, top + 0.03, qz, { s: 0.045 }));
    },
    goldmine(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, 2, 0.45, 0.62).forEach(([px, pz], i) => {
        const s = 0.9 + r() * 0.4;
        B.add(geo.rock, i ? k.rock : k.rock2, px, top + 0.12 * s, pz, { sx: 0.24 * s, sy: 0.2 * s, sz: 0.2 * s, ry: r() * 3 });
        if (!i) B.add(geo.box, k.door, px + 0.12, top + 0.06, pz + 0.12, { sx: 0.08, sy: 0.1, sz: 0.02, ry: Math.PI / 4 });
      });
      spotsFor(r, x, z, Math.round(3 * n), 0.42, 0.72).forEach(([px, pz]) => B.add(geo.cone8, k.gold, px, top + 0.04, pz, { sx: 0.07, sy: 0.08, sz: 0.07 }));
    },
    metal(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(4 * n) || 2, 0.42, 0.68).forEach(([px, pz], i) => {
        const s = 0.08 + r() * 0.08;
        B.add(geo.rock, i % 2 ? k.rock : k.rock2, px, top + s * 0.7, pz, { sx: s * 1.4, sy: s * 1.1, sz: s * 1.2, ry: r() * 3 });
        B.add(geo.octa, k.vein, px + s * 0.5, top + s * 1.2, pz, { s: s * 0.35, ry: r() * 3 });
      });
      const [dx, dz] = spotsFor(r, x, z, 1, 0.55, 0.62)[0];
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => B.add(geo.box, k.rig, dx + a * 0.035, top + 0.17, dz + b * 0.035, { sx: 0.012, sy: 0.34, sz: 0.012, rx: -b * 0.08, rz: a * 0.08 }));
      B.add(geo.box, k.rig, dx, top + 0.34, dz, { sx: 0.06, sy: 0.04, sz: 0.06 });
    },
    crystals(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.42, 0.7).forEach(([px, pz], i) => {
        for (let j = 0; j < 3; j++) {
          const h = 0.12 + r() * 0.16;
          B.add(geo.octa, (i + j) % 2 ? k.ice : k.ice2, px + (r() - 0.5) * 0.08, top + h * 0.5, pz + (r() - 0.5) * 0.08, { sx: 0.035, sy: h, sz: 0.035, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 });
        }
      });
    },
    dunes(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, 3, 0.42, 0.64).forEach(([px, pz]) => B.add(geo.dome, k.dune, px, top, pz, { sx: 0.26, sy: 0.08, sz: 0.16, ry: r() * 3 }));
      spotsFor(r, x, z, n >= 1 ? 2 : 1, 0.5, 0.66).forEach(([px, pz]) => {
        B.add(geo.cyl6, k.cactus, px, top + 0.11, pz, { sx: 0.035, sy: 0.22, sz: 0.035 });
        B.add(geo.cyl6, k.cactus, px + 0.05, top + 0.13, pz, { sx: 0.022, sy: 0.08, sz: 0.022 });
        B.add(geo.cyl6, k.cactus, px - 0.045, top + 0.1, pz, { sx: 0.022, sy: 0.07, sz: 0.022 });
      });
    },
    lake(B, x, z, top, r, k, n) { // the empty tile is a lake: lily pads and a loon
      spotsFor(r, x, z, Math.round(5 * n), 0.42, 0.72).forEach(([px, pz]) => B.add(geo.cyl8, k.pad, px, top + 0.004, pz, { sx: 0.05, sy: 0.008, sz: 0.05 }));
      const [lx, lz] = spotsFor(r, x, z, 1, 0.5, 0.58)[0];
      B.add(geo.ball, k.loon, lx, top + 0.03, lz, { sx: 0.08, sy: 0.04, sz: 0.04, ry: 0.6 });
      B.add(geo.ball, k.white, lx, top + 0.045, lz, { sx: 0.05, sy: 0.02, sz: 0.035, ry: 0.6 });
      B.add(geo.ball, k.loon, lx + 0.06, top + 0.08, lz - 0.04, { s: 0.025 });
      B.add(geo.cone5, '#333333', lx + 0.09, top + 0.08, lz - 0.06, { sx: 0.008, sy: 0.03, sz: 0.008, rz: -1.2, ry: 0.6 });
    },
    wreck(B, x, z, top, r, k, n) {
      const a = r() * Math.PI * 2, px = x + Math.sin(a) * 0.5, pz = z + Math.cos(a) * 0.5;
      B.add(geo.ball, k.hull, px, top + 0.06, pz, { sx: 0.28, sy: 0.1, sz: 0.09, ry: a, rx: 0.35 });
      B.add(geo.box, k.hull2, px, top + 0.12, pz, { sx: 0.4, sy: 0.02, sz: 0.12, ry: a, rx: 0.35 });
      B.add(geo.cyl6, k.mast, px, top + 0.24, pz, { sx: 0.014, sy: 0.36, sz: 0.014, rx: 0.35 * Math.cos(a) + 0.3, rz: -0.35 * Math.sin(a) });
      B.add(geo.box, k.sail, px + 0.03, top + 0.28, pz, { sx: 0.14, sy: 0.12, sz: 0.005, ry: a + 0.3, rx: 0.3 });
      spotsFor(r, x, z, Math.round(4 * n), 0.42, 0.72).forEach(([qx, qz]) => B.add(geo.box, k.hull2, qx, top + 0.01, qz, { sx: 0.1, sy: 0.015, sz: 0.025, ry: r() * 3 }));
    },
    glacier(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(6 * n) || 3, 0.42, 0.7).forEach(([px, pz], i) => {
        const h = 0.08 + r() * 0.16;
        B.add(geo.box, i % 2 ? k.ice : k.ice2, px, top + h / 2, pz, { sx: 0.1 + r() * 0.06, sy: h, sz: 0.08 + r() * 0.05, ry: r() * 3, rz: (r() - 0.5) * 0.3 });
      });
    },
    // ---- Sugar Isle
    lollipops(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(6 * n) || 3, 0.4, 0.72).forEach(([px, pz], i) => {
        const s = 0.8 + r() * 0.45, ry = r() * Math.PI;
        B.add(geo.cyl6, k.stick, px, top + 0.13 * s, pz, { sx: 0.014, sy: 0.26 * s, sz: 0.014 });
        B.add(geo.cyl12, k.pops[i % k.pops.length], px, top + 0.3 * s, pz, { sx: 0.1 * s, sy: 0.035, sz: 0.1 * s, rx: Math.PI / 2, ry });
        B.add(geo.torus, k.swirl, px, top + 0.3 * s, pz, { sx: 0.055 * s, sy: 0.055 * s, sz: 0.05, ry });
      });
    },
    gingerhouses(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.45, 0.68).forEach(([px, pz], i) => {
        const s = 0.85 + r() * 0.3, ry = r() * Math.PI;
        B.add(geo.box, k.wall, px, top + 0.07 * s, pz, { sx: 0.16 * s, sy: 0.14 * s, sz: 0.13 * s, ry });
        B.add(geo.cone5, k.roof, px, top + 0.19 * s, pz, { sx: 0.13 * s, sy: 0.12 * s, sz: 0.13 * s, ry: ry + 0.6 });
        B.add(geo.box, k.door, px + Math.sin(ry) * 0.066 * s, top + 0.04 * s, pz + Math.cos(ry) * 0.066 * s, { sx: 0.04 * s, sy: 0.07 * s, sz: 0.01, ry });
        B.add(geo.ball, k.drop[i % k.drop.length], px, top + 0.255 * s, pz, { s: 0.025 });
      });
      spotsFor(r, x, z, Math.round(5 * n), 0.5, 0.75).forEach(([px, pz], i) => B.add(geo.dome, k.drop[i % k.drop.length], px, top, pz, { s: 0.035 }));
    },
    gumdrops(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(9 * n) || 5, 0.38, 0.74).forEach(([px, pz], i) => {
        const s = 0.06 + r() * 0.05;
        B.add(geo.dome, k.drops[i % k.drops.length], px, top, pz, { sx: s, sy: s * 1.3, sz: s });
      });
    },
    cupcakes(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.42, 0.7).forEach(([px, pz], i) => {
        const s = 0.85 + r() * 0.35;
        B.add(geo.cyl8, k.cup[i % k.cup.length], px, top + 0.04 * s, pz, { sx: 0.07 * s, sy: 0.08 * s, sz: 0.07 * s });
        B.add(geo.dome, k.icing[i % k.icing.length], px, top + 0.08 * s, pz, { sx: 0.085 * s, sy: 0.08 * s, sz: 0.085 * s });
        B.add(geo.ball, k.cherry, px, top + 0.17 * s, pz, { s: 0.025 * s });
      });
    },
    rockcandy(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(4 * n) || 3, 0.42, 0.7).forEach(([px, pz], i) => {
        const h = 0.3 + r() * 0.12;
        B.add(geo.cyl6, k.stick, px, top + h / 2, pz, { sx: 0.012, sy: h, sz: 0.012 });
        for (let j = 0; j < 4; j++) B.add(geo.octa, k.gems[(i + j) % k.gems.length], px + (r() - 0.5) * 0.05, top + h * (0.35 + j * 0.15), pz + (r() - 0.5) * 0.05, { sx: 0.05, sy: 0.07, sz: 0.05, ry: r() * 3 });
      });
      spotsFor(r, x, z, Math.round(4 * n), 0.5, 0.75).forEach(([px, pz], i) => B.add(geo.octa, k.gems[i % k.gems.length], px, top + 0.03, pz, { s: 0.035, ry: r() * 3 }));
    },
    choco(B, x, z, top, r, k, n) { // the empty tile is a chocolate lake with wafer sticks and drips
      B.add(geo.cyl12, k.choc, x, top + 0.004, z, { sx: 0.6, sy: 0.01, sz: 0.6 });
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.42, 0.68).forEach(([px, pz], i) => {
        if (i % 2) B.add(geo.box, k.wafer, px, top + 0.04, pz, { sx: 0.04, sy: 0.04, sz: 0.2, ry: r() * 3, rx: 0.3 });
        else B.add(geo.dome, k.drip, px, top, pz, { sx: 0.07, sy: 0.03, sz: 0.07 });
      });
    },
    // ---- Dino Valley
    ferns(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(6 * n) || 3, 0.4, 0.72).forEach(([px, pz], i) => {
        const s = 0.8 + r() * 0.5, tall = i % 2 === 0;
        const h = tall ? 0.26 * s : 0.02;
        if (tall) B.add(geo.cyl6, k.trunk, px, top + h / 2, pz, { sx: 0.03, sy: h, sz: 0.03 });
        for (let j = 0; j < 6; j++) {
          const a = j / 6 * Math.PI * 2 + r();
          B.add(geo.cone5, j % 2 ? k.frond : k.frond2, px + Math.sin(a) * 0.07 * s, top + h + 0.03, pz + Math.cos(a) * 0.07 * s, { sx: 0.03 * s, sy: 0.18 * s, sz: 0.012, ry: -a, rx: Math.cos(a) * 1.1, rz: -Math.sin(a) * 1.1 });
        }
      });
    },
    nests(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.45, 0.68).forEach(([px, pz]) => {
        B.add(geo.torus, k.nest, px, top + 0.02, pz, { sx: 0.11, sy: 0.11, sz: 0.1, rx: Math.PI / 2 });
        for (let j = 0; j < 3; j++) {
          const a = j * 2.1 + r();
          B.add(geo.ball, j === 2 ? k.spot : k.egg, px + Math.sin(a) * 0.04, top + 0.06, pz + Math.cos(a) * 0.04, { sx: 0.035, sy: 0.05, sz: 0.035 });
        }
      });
      spotsFor(r, x, z, Math.round(4 * n), 0.5, 0.76).forEach(([px, pz]) => B.add(geo.cone5, '#5a9a3a', px, top + 0.04, pz, { sx: 0.03, sy: 0.08, sz: 0.03 }));
    },
    volcano(B, x, z, top, r, k, n) {
      const [px, pz] = spotsFor(r, x, z, 1, 0.48, 0.52)[0];
      B.add(geo.cone8, k.rock, px, top + 0.2, pz, { sx: 0.3, sy: 0.4, sz: 0.3 });
      B.add(geo.cyl8, k.lava, px, top + 0.37, pz, { sx: 0.07, sy: 0.04, sz: 0.07 });
      B.add(geo.cone8, k.lava, px + 0.05, top + 0.28, pz + 0.12, { sx: 0.035, sy: 0.18, sz: 0.02, rx: 0.55 });
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.55, 0.76).forEach(([qx, qz], i) => {
        if (i % 2) B.add(geo.rock, k.rock2, qx, top + 0.03, qz, { s: 0.05, ry: r() * 3 });
        else B.add(geo.octa, k.amber, qx, top + 0.05, qz, { sx: 0.045, sy: 0.08, sz: 0.045, ry: r() * 3 });
      });
    },
    tarpit(B, x, z, top, r, k, n) {
      B.add(geo.cyl12, k.tar, x, top + 0.004, z, { sx: 0.58, sy: 0.01, sz: 0.58 });
      spotsFor(r, x, z, Math.round(4 * n) || 2, 0.42, 0.66).forEach(([px, pz]) => B.add(geo.dome, k.bubble, px, top, pz, { s: 0.04 + r() * 0.03 }));
      const [bx, bz] = spotsFor(r, x, z, 1, 0.5, 0.6)[0];
      for (let j = 0; j < 4; j++) B.add(geo.torus, k.bone, bx + j * 0.05, top + 0.03, bz, { sx: 0.05, sy: 0.05, sz: 0.03, ry: Math.PI / 2 });
      B.add(geo.ball, k.bone, bx - 0.06, top + 0.04, bz, { sx: 0.06, sy: 0.04, sz: 0.04 });
    },
    // ---- Middle-earth (original shapes, nothing taken from the films)
    elvenwood(B, x, z, top, r, k, n) { // tall pale trees with golden crowns, a few green ones, one small lantern
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.42, 0.72).forEach(([px, pz], i) => {
        const s = 0.85 + r() * 0.45, gold = i % 3 !== 2;
        B.add(geo.cyl6, k.trunk, px, top + 0.17 * s, pz, { sx: 0.022, sy: 0.34 * s, sz: 0.022 });
        B.add(geo.ball, gold ? k.gold : k.green, px, top + 0.33 * s, pz, { sx: 0.1 * s, sy: 0.08 * s, sz: 0.1 * s });
        B.add(geo.ball, gold ? k.gold2 : k.gold, px + 0.02, top + 0.42 * s, pz - 0.01, { sx: 0.07 * s, sy: 0.07 * s, sz: 0.07 * s });
      });
      if (n >= 1) {
        const [lx, lz] = spotsFor(r, x, z, 1, 0.6, 0.66)[0];
        B.add(geo.cyl6, k.trunk, lx, top + 0.06, lz, { sx: 0.008, sy: 0.12, sz: 0.008 });
        B.add(geo.ball, k.lamp, lx, top + 0.13, lz, { s: 0.022 });
      }
    },
    dwarfhold(B, x, z, top, r, k, n) { // a rocky hill with a carved stone gate, and cut stone blocks stacked outside
      const [hx, hz] = spotsFor(r, x, z, 1, 0.5, 0.52)[0];
      const ry = Math.atan2(x - hx, z - hz);
      const fx = Math.sin(ry), fz = Math.cos(ry);
      B.add(geo.rock, k.rock, hx, top + 0.09, hz, { sx: 0.27, sy: 0.25, sz: 0.17, ry });
      B.add(geo.rock, k.rock2, hx - fz * 0.16, top + 0.05, hz + fx * 0.16, { sx: 0.16, sy: 0.14, sz: 0.16, ry: r() * 3 });
      B.add(geo.box, k.trim, hx + fx * 0.17, top + 0.09, hz + fz * 0.17, { sx: 0.17, sy: 0.18, sz: 0.04, ry });
      B.add(geo.box, k.door, hx + fx * 0.185, top + 0.075, hz + fz * 0.185, { sx: 0.11, sy: 0.14, sz: 0.03, ry });
      [-1, 1].forEach((sd) => B.add(geo.box, k.trim, hx + fx * 0.19 + fz * sd * 0.075, top + 0.09, hz + fz * 0.19 - fx * sd * 0.075, { sx: 0.025, sy: 0.19, sz: 0.04, ry }));
      spotsFor(r, x, z, Math.round(4 * n) || 2, 0.45, 0.74).forEach(([px, pz], i) => {
        const rr = r() * 3;
        B.add(geo.box, k.stone, px, top + 0.025, pz, { sx: 0.09, sy: 0.05, sz: 0.06, ry: rr });
        if (i % 2 === 0) B.add(geo.box, k.stone, px, top + 0.07, pz, { sx: 0.07, sy: 0.04, sz: 0.05, ry: rr + 0.4 });
      });
    },
    horses(B, x, z, top, r, k, n) { // horses grazing on golden grass, and a green banner on a pole
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.42, 0.68).forEach(([px, pz], i) => {
        const ry = r() * Math.PI * 2, c = Math.cos(ry), s = Math.sin(ry), coat = k.coats[i % k.coats.length];
        B.add(geo.box, coat, px, top + 0.1, pz, { sx: 0.17, sy: 0.07, sz: 0.065, ry });
        B.add(geo.box, coat, px + c * 0.09, top + 0.15, pz - s * 0.09, { sx: 0.045, sy: 0.1, sz: 0.04, ry, rz: -0.6 });
        B.add(geo.box, coat, px + c * 0.135, top + 0.18, pz - s * 0.135, { sx: 0.07, sy: 0.035, sz: 0.035, ry, rz: 0.5 });
        B.add(geo.box, k.mane, px + c * 0.085, top + 0.18, pz - s * 0.085, { sx: 0.06, sy: 0.025, sz: 0.015, ry, rz: -0.6 });
        B.add(geo.box, k.mane, px - c * 0.1, top + 0.08, pz + s * 0.1, { sx: 0.02, sy: 0.08, sz: 0.015, ry, rz: 0.4 });
        [[0.065, 0.022], [0.065, -0.022], [-0.065, 0.022], [-0.065, -0.022]].forEach(([a, b]) => B.add(geo.cyl6, coat, px + c * a + s * b, top + 0.035, pz - s * a + c * b, { sx: 0.011, sy: 0.07, sz: 0.011 }));
      });
      spotsFor(r, x, z, Math.round(5 * n), 0.4, 0.74).forEach(([px, pz]) => B.add(geo.cone5, k.grass, px, top + 0.035, pz, { sx: 0.045, sy: 0.07, sz: 0.045 }));
      if (n >= 1) {
        const [bx, bz] = spotsFor(r, x, z, 1, 0.62, 0.68)[0];
        B.add(geo.cyl6, k.pole, bx, top + 0.15, bz, { sx: 0.01, sy: 0.3, sz: 0.01 });
        B.add(geo.box, k.banner, bx + 0.045, top + 0.25, bz, { sx: 0.08, sy: 0.1, sz: 0.006 });
      }
    },
    smials(B, x, z, top, r, k, n) { // grassy mounds with round coloured doors and a window, rows of leafy crops, a little fence
      spotsFor(r, x, z, n >= 1 ? 2 : 1, 0.5, 0.62).forEach(([hx, hz], i) => {
        const ry = (r() - 0.5) * 1.2, fx = Math.sin(ry), fz = Math.cos(ry), s = 0.9 + r() * 0.2; // doors face the TV camera
        B.add(geo.dome, k.hill, hx, top, hz, { sx: 0.24 * s, sy: 0.15 * s, sz: 0.24 * s });
        // the door and a window lean back with the slope so they show from the TV camera above
        const dx = fx * 0.21 * s, dy = 0.08 * s, lean = Math.PI / 2 - 0.65;
        B.add(geo.cyl12, k.door[i % k.door.length], hx + dx, top + dy, hz + fz * 0.21 * s, { sx: 0.095, sy: 0.02, sz: 0.085, rz: lean, ry: ry + Math.PI / 2 });
        B.add(geo.ball, k.knob, hx + fx * 0.225 * s, top + dy + 0.01, hz + fz * 0.225 * s, { s: 0.012 });
        B.add(geo.cyl6, k.fence, hx - fx * 0.08, top + 0.15 * s, hz - fz * 0.08, { sx: 0.016, sy: 0.07, sz: 0.016 });
        const wr = ry - 0.75, wx = Math.sin(wr), wz = Math.cos(wr);
        B.add(geo.cyl12, k.window, hx + wx * 0.19 * s, top + 0.095 * s, hz + wz * 0.19 * s, { sx: 0.04, sy: 0.02, sz: 0.04, rz: lean, ry: wr + Math.PI / 2 });
      });
      spotsFor(r, x, z, Math.round(6 * n) || 3, 0.42, 0.74).forEach(([px, pz], i) => B.add(geo.ball, i % 2 ? k.crop : k.crop2, px, top + 0.03, pz, { sx: 0.045, sy: 0.04, sz: 0.045 }));
      if (n >= 1) {
        const [fx0, fz0] = spotsFor(r, x, z, 1, 0.66, 0.7)[0], a = Math.atan2(fx0 - x, fz0 - z) + Math.PI / 2;
        for (let j = -1; j <= 1; j++) B.add(geo.box, k.fence, fx0 + Math.sin(a) * j * 0.07, top + 0.03, fz0 + Math.cos(a) * j * 0.07, { sx: 0.012, sy: 0.06, sz: 0.012 });
        B.add(geo.box, k.fence, fx0, top + 0.045, fz0, { sx: 0.006, sy: 0.01, sz: 0.16, ry: a });
      }
    },
    mithril(B, x, z, top, r, k, n) { // snowy peaks with silver-blue crystals glinting at their feet
      DECOR.mountains(B, x, z, top, r, k, n);
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.5, 0.74).forEach(([px, pz], i) => B.add(geo.octa, k.gems[i % k.gems.length], px, top + 0.045, pz, { sx: 0.045, sy: 0.1, sz: 0.045, ry: r() * 3 }));
    },
    doom(B, x, z, top, r, k, n) { // a dark fire mountain with a lava path down its side, ash rocks around
      const [px, pz] = spotsFor(r, x, z, 1, 0.46, 0.5)[0];
      B.add(geo.cone8, k.rock, px, top + 0.24, pz, { sx: 0.32, sy: 0.48, sz: 0.32 });
      B.add(geo.cyl8, k.lava, px, top + 0.45, pz, { sx: 0.065, sy: 0.03, sz: 0.065 });
      B.add(geo.cone8, k.lava, px + 0.06, top + 0.3, pz + 0.13, { sx: 0.03, sy: 0.24, sz: 0.018, rx: 0.6 });
      B.add(geo.cone8, k.amber, px - 0.1, top + 0.24, pz + 0.08, { sx: 0.022, sy: 0.2, sz: 0.014, rx: 0.5, rz: 0.5 });
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.55, 0.76).forEach(([qx, qz], i) => B.add(geo.rock, i % 2 ? k.ash : k.rock2, qx, top + 0.03, qz, { s: 0.04 + r() * 0.02, ry: r() * 3 }));
    },
    // ---- Golf Course
    oaks(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(5 * n) || 3, 0.42, 0.72).forEach(([px, pz], i) => {
        const s = 0.8 + r() * 0.45;
        B.add(geo.cyl6, k.trunk, px, top + 0.08 * s, pz, { sx: 0.025, sy: 0.16 * s, sz: 0.025 });
        B.add(geo.ball, i % 2 ? k.leaf : k.leaf2, px, top + 0.22 * s, pz, { sx: 0.12 * s, sy: 0.11 * s, sz: 0.12 * s });
      });
      if (n >= 1) { // a tee box with markers
        const [tx, tz] = spotsFor(r, x, z, 1, 0.6, 0.66)[0];
        B.add(geo.box, '#6ac040', tx, top + 0.008, tz, { sx: 0.22, sy: 0.016, sz: 0.12, ry: 0.4 });
        [-1, 1].forEach((sd) => B.add(geo.ball, k.tee, tx + sd * 0.07, top + 0.03, tz, { s: 0.018 }));
      }
    },
    bunkers(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.42, 0.62).forEach(([px, pz]) => {
        const s = 0.8 + r() * 0.4, ry = r() * 3;
        B.add(geo.cyl12, k.lip, px, top + 0.004, pz, { sx: 0.2 * s, sy: 0.008, sz: 0.16 * s, ry });
        B.add(geo.cyl12, k.sand, px, top + 0.007, pz, { sx: 0.16 * s, sy: 0.01, sz: 0.12 * s, ry });
      });
      if (n >= 1) {
        const [rx, rz] = spotsFor(r, x, z, 1, 0.62, 0.7)[0];
        B.add(geo.cyl6, k.rake, rx, top + 0.02, rz, { sx: 0.008, sy: 0.24, sz: 0.008, rx: Math.PI / 2, ry: 0.8 });
        B.add(geo.box, k.rake, rx + 0.08, top + 0.02, rz + 0.08, { sx: 0.08, sy: 0.015, sz: 0.015, ry: 0.8 + Math.PI / 2 });
      }
    },
    carts(B, x, z, top, r, k, n) {
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.42, 0.66).forEach(([px, pz], i) => {
        const ry = 0.4 + i * 0.05;
        B.add(geo.box, k.line, px, top + 0.003, pz, { sx: 0.24, sy: 0.004, sz: 0.012, ry });
        B.add(geo.box, k.body, px, top + 0.05, pz, { sx: 0.16, sy: 0.05, sz: 0.09, ry });
        B.add(geo.box, k.seat, px - 0.01, top + 0.085, pz, { sx: 0.06, sy: 0.03, sz: 0.08, ry });
        [-1, 1].forEach((a) => [-1, 1].forEach((b) => B.add(geo.cyl6, '#2a2a2a', px + Math.cos(ry) * a * 0.06 + Math.sin(ry) * b * 0.04, top + 0.12, pz - Math.sin(ry) * a * 0.06 + Math.cos(ry) * b * 0.04, { sx: 0.006, sy: 0.1, sz: 0.006 })));
        B.add(geo.box, k.roof, px, top + 0.175, pz, { sx: 0.17, sy: 0.015, sz: 0.1, ry });
        [-1, 1].forEach((a) => [-1, 1].forEach((b) => B.add(geo.cyl8, '#222222', px + Math.cos(ry) * a * 0.055 + Math.sin(ry) * b * 0.048, top + 0.02, pz - Math.sin(ry) * a * 0.055 + Math.cos(ry) * b * 0.048, { sx: 0.022, sy: 0.015, sz: 0.022, rz: Math.PI / 2, ry })));
      });
    },
    green(B, x, z, top, r, k, n) {
      const [px, pz] = spotsFor(r, x, z, 1, 0.5, 0.56)[0];
      B.add(geo.cyl12, k.green, px, top + 0.004, pz, { sx: 0.24, sy: 0.01, sz: 0.19, ry: r() * 3 });
      B.add(geo.cyl12, '#1a1a1a', px, top + 0.008, pz, { sx: 0.025, sy: 0.01, sz: 0.025 });
      B.add(geo.cyl6, k.pole, px, top + 0.16, pz, { sx: 0.006, sy: 0.32, sz: 0.006 });
      B.add(geo.box, k.flag, px + 0.045, top + 0.29, pz, { sx: 0.09, sy: 0.055, sz: 0.004 });
      for (let i = -2; i <= 2; i++) B.add(geo.box, k.stripe, x + i * 0.18, top + 0.002, z, { sx: 0.08, sy: 0.003, sz: 1.2 * Math.sqrt(Math.max(0.1, 1 - (i * 0.18) ** 2 / 0.6)) });
    },
    clubhouse(B, x, z, top, r, k, n) {
      const [px, pz] = spotsFor(r, x, z, 1, 0.48, 0.52)[0];
      B.add(geo.box, k.wall, px, top + 0.08, pz, { sx: 0.34, sy: 0.16, sz: 0.2, ry: 0.3 });
      B.add(geo.cone5, k.roof, px, top + 0.23, pz, { sx: 0.26, sy: 0.14, sz: 0.16, ry: 0.3 + Math.PI / 5 });
      B.add(geo.box, '#6a4a2a', px + 0.03, top + 0.05, pz + 0.1, { sx: 0.05, sy: 0.09, sz: 0.01, ry: 0.3 });
      spotsFor(r, x, z, Math.round(3 * n) || 2, 0.6, 0.74).forEach(([qx, qz], i) => {
        B.add(geo.cyl8, k.bag[i % k.bag.length], qx, top + 0.07, qz, { sx: 0.035, sy: 0.14, sz: 0.035, rz: 0.15 });
        for (let j = 0; j < 3; j++) B.add(geo.cyl6, k.club, qx + (j - 1) * 0.015 + 0.02, top + 0.17, qz, { sx: 0.005, sy: 0.08, sz: 0.005, rz: 0.15 });
      });
    },
    hazard(B, x, z, top, r, k, n) { // the empty tile is a water hazard: lily pads, a fountain and lost balls
      spotsFor(r, x, z, Math.round(4 * n) || 2, 0.42, 0.72).forEach(([px, pz]) => B.add(geo.cyl8, k.pad, px, top + 0.004, pz, { sx: 0.05, sy: 0.008, sz: 0.05 }));
      const [fx, fz] = spotsFor(r, x, z, 1, 0.48, 0.52)[0];
      B.add(geo.cone8, k.fountain, fx, top + 0.1, fz, { sx: 0.04, sy: 0.2, sz: 0.04 });
      B.add(geo.dome, k.fountain, fx, top, fz, { sx: 0.12, sy: 0.04, sz: 0.12 });
      spotsFor(r, x, z, Math.round(3 * n), 0.6, 0.76).forEach(([px, pz]) => B.add(geo.ball, k.ball, px, top + 0.01, pz, { s: 0.02 }));
    },
    crater(B, x, z, top, r, k, n) {
      const [px, pz] = spotsFor(r, x, z, 1, 0.48, 0.52)[0];
      B.add(geo.torus, k.rim, px, top + 0.01, pz, { sx: 0.22, sy: 0.22, sz: 0.18, rx: Math.PI / 2 });
      spotsFor(r, x, z, Math.round(4 * n), 0.42, 0.74).forEach(([qx, qz]) => B.add(geo.rock, k.rock, qx, top + 0.03, qz, { s: 0.04 + r() * 0.03 }));
      if (n >= 1) {
        const [rx, rz] = spotsFor(r, x, z, 1, 0.62, 0.7)[0];
        B.add(geo.box, k.rover, rx, top + 0.05, rz, { sx: 0.11, sy: 0.04, sz: 0.07, ry: 0.7 });
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => B.add(geo.cyl8, '#333333', rx + a * 0.045, top + 0.022, rz + b * 0.04, { sx: 0.022, sy: 0.02, sz: 0.022, rx: Math.PI / 2, ry: 0.7 }));
        B.add(geo.box, '#3a6aa8', rx, top + 0.085, rz, { sx: 0.08, sy: 0.005, sz: 0.05, ry: 0.7 });
      }
    }
  };

  // ---------------------------------------------------------------- board (tiles, tokens, sea, harbors)
  function islandFacts(v) {
    const land = v.board.hexes.map((h, i) => ({ h, i })).filter((x) => x.h.land);
    const cx = land.reduce((s, x) => s + x.h.x, 0) / land.length, cz = land.reduce((s, x) => s + x.h.y, 0) / land.length;
    const reach = Math.max(...land.map(({ h }) => Math.hypot(h.x - cx, h.y - cz))) + 1;
    const portReach = v.board.ports.reduce((mx, p) => Math.max(mx, Math.hypot(p.x - cx, p.y - cz) + 0.35), 0);
    const R = Math.max(reach + 0.95, portReach + 0.45); // inner edge of the frame
    const corners = v.board.hexes.map((h) => (h.land ? v.board.vertices.map((q, vi) => (Math.hypot(q.x - h.x, q.y - h.y) < 1.05 ? vi : -1)).filter((x) => x >= 0) : []));
    // the outline the camera keeps in view: every land corner plus the harbors
    const hull = [];
    land.forEach(({ h }) => { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; hull.push(new THREE.Vector3(h.x + Math.sin(a), 0.2, h.y + Math.cos(a))); } });
    v.board.ports.forEach((p) => hull.push(new THREE.Vector3(p.x, 0.4, p.y)));
    return { cx, cz, reach, R, corners, hull, land };
  }
  function tileTop(L, h) { return h && h.land ? ((L.tiles[h.res || 'desert'] || L.tiles.desert).h) : 0.02; }
  // Height of the highest tile touching a point (a corner or an edge middle), so pieces sit on top.
  function topAt(v, x, z) {
    let top = 0.12;
    v.board.hexes.forEach((h) => { if (h.land && Math.hypot(h.x - x, h.y - z) < 1.05) top = Math.max(top, tileTop(look, h)); });
    return top;
  }

  function clearNamed(name) {
    const o = root.getObjectByName(name);
    if (!o) return;
    root.remove(o);
    const shared = new Set(Object.values(geo));
    // Free this board's own GPU copies (a new game or theme builds a fresh board). Cached textures stay.
    const cached = new Set(Object.values(texCache));
    o.traverse((c) => {
      if (c.geometry && !shared.has(c.geometry)) c.geometry.dispose();
      [].concat(c.material || []).forEach((m) => { if (m.map && !cached.has(m.map)) m.map.dispose(); m.dispose(); });
    });
  }
  function buildBoard(v) {
    shadowAt = -1; // new scenery: redraw the shadows on the next frame
    ['board', 'tokens', 'ports', 'table'].forEach(clearNamed);
    Object.keys(glows).forEach((k) => { root.remove(glows[k]); delete glows[k]; });
    tokens.length = 0;
    const L = look;
    isl = islandFacts(v);
    const { cx, cz, R } = isl;
    const detail = quality > 0 ? 1 : 0.5;
    const gr = new THREE.Group(); gr.name = 'board'; root.add(gr);

    // table + frame
    const tb = new THREE.Group(); tb.name = 'table'; root.add(tb);
    const table = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: '#ffffff', map: tableTexture(L), roughness: 0.92, metalness: 0 }));
    table.rotation.x = -Math.PI / 2; table.position.set(cx, -0.26, cz); table.receiveShadow = true;
    tb.add(table); tableSurface = table;
    const metal = !!L.space;
    const frameMat = new THREE.MeshStandardMaterial({ color: L.frame, roughness: 0.7, metalness: metal ? 0.45 : 0.05, flatShading: true });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.85, R + 0.95, 0.42, 64, 1, true), frameMat);
    wall.position.set(cx, -0.05, cz); wall.castShadow = true; wall.receiveShadow = true; tb.add(wall);
    const rim = new THREE.Mesh(new THREE.RingGeometry(R, R + 0.85, 64, 1), new THREE.MeshStandardMaterial({ color: L.frameTop, roughness: 0.65, metalness: metal ? 0.5 : 0.05 }));
    rim.rotation.x = -Math.PI / 2; rim.position.set(cx, 0.16, cz); rim.receiveShadow = true; tb.add(rim);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.3, 64, 1, true), new THREE.MeshStandardMaterial({ color: shade(L.frame, -0.08), roughness: 0.8, side: THREE.BackSide }));
    inner.position.set(cx, 0.01, cz); tb.add(inner);

    if (L.rimLine) {
      const gold = new THREE.MeshBasicMaterial({color:L.rimLine, transparent:true, opacity:.56});
      for (const radius of [R + .12, R + .68]) {
        const edge = new THREE.Mesh(new THREE.RingGeometry(radius, radius + .036, 96), gold);
        edge.rotation.x = -Math.PI / 2; edge.position.set(cx,.163,cz); tb.add(edge);
      }
      const notch = new Batch();
      for(let j=0;j<48;j++) {
        const a=j*Math.PI/24, d=R+.4, card=j%12===0;
        notch.add(geo.box, L.rimLine, cx+Math.sin(a)*d,.166,cz+Math.cos(a)*d,
          { sx:card?.046:.021, sy:.006, sz:card?.37:.13, ry:a });
      }
      tb.add(notch.mesh(new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.66})));
    }
    // sea
    seaTex = seaTexture(L);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(R + 0.02, 64), new THREE.MeshStandardMaterial({ color: L.space ? '#ffffff' : L.sea, map: seaTex, roughness: 0.35, metalness: 0.08 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(cx, -0.02, cz); sea.receiveShadow = true;
    gr.add(sea);

    const B = new Batch();
    const shallow = new THREE.Color(L.shallow), beach = new THREE.Color(L.beach);
    isl.land.forEach(({ h }) => B.add(geo.hexFlat, shallow, h.x, -0.012, h.y, { sx: 1.17, sy: 0.012, sz: 1.17 }));
    isl.land.forEach(({ h }) => B.add(geo.hexFlat, beach, h.x, 0.03, h.y, { sx: 1.01, sy: 0.06, sz: 1.01 }));
    isl.land.forEach(({ h, i }) => {
      const res = h.res || 'desert';
      const tl = L.tiles[res] || L.tiles.desert;
      const r = rng((i + 1) * 7919 + Math.round(h.x * 100) * 31 + Math.round(h.y * 100));
      const c = shade(tl.c, (r() - 0.5) * 0.05);
      B.add(geo.hexTile, c, h.x, 0.06 + (tl.h - 0.06) / 2, h.y, { sy: tl.h - 0.06 });
      const fn = DECOR[tl.d];
      if (fn) fn(B, h.x, h.y, tl.h, r, tl.k, detail);
    });
    // harbors: a little dock from the coast (and a boat at anchor)
    v.board.ports.forEach((p, k) => {
      const e = v.board.edges[p.edge];
      if (!e) return;
      const a = v.board.vertices[e.a], b = v.board.vertices[e.b];
      const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
      const dx = p.x - mx, dz = p.y - mz, len = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
      B.add(geo.box, '#8a5a32', (mx + p.x) / 2, 0.075, (mz + p.y) / 2, { sx: 0.17, sy: 0.04, sz: len, ry });
      [a, b].forEach((q) => B.add(geo.cyl6, '#6a4424', q.x + (p.x - q.x) * 0.25, 0.1, q.y + (p.y - q.y) * 0.25, { sx: 0.03, sy: 0.24, sz: 0.03 }));
      if (L.boat && quality > 0 && k % 2 === 0) {
        const side = { x: Math.cos(ry), z: -Math.sin(ry) };
        const bx = p.x + side.x * 0.42, bz = p.y + side.z * 0.42;
        B.add(geo.ball, L.boat.hull, bx, 0.02, bz, { sx: 0.16, sy: 0.05, sz: 0.06, ry: ry + Math.PI / 2 });
        if (L.boat.sail) {
          B.add(geo.cyl6, '#4a2e18', bx, 0.15, bz, { sx: 0.01, sy: 0.24, sz: 0.01 });
          B.add(geo.cone5, L.boat.sail, bx + side.x * 0.01, 0.17, bz + side.z * 0.01, { sx: 0.08, sy: 0.18, sz: 0.008, ry });
        }
      }
    });
    // icebergs drifting in a cold sea
    if (L.icebergs) {
      const r = rng(99);
      for (let k = 0; k < 9; k++) {
        const a = r() * Math.PI * 2, d = isl.reach + 0.25 + r() * Math.max(0.1, R - isl.reach - 0.4);
        const px = cx + Math.sin(a) * d, pz = cz + Math.cos(a) * d;
        if (v.board.ports.some((p) => Math.hypot(p.x - px, p.y - pz) < 0.6)) continue;
        B.add(geo.rock, k % 2 ? '#f4fbff' : '#d4ecf8', px, 0.02, pz, { sx: 0.12 + r() * 0.1, sy: 0.08 + r() * 0.08, sz: 0.1 + r() * 0.08, ry: r() * 3 });
      }
    }
    const tileMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, flatShading: true });
    gr.add(B.mesh(tileMat));

    // number tokens (separate, they jump when rolled)
    const tg = new THREE.Group(); tg.name = 'tokens'; root.add(tg);
    const tokMat = new THREE.MeshStandardMaterial({ color: L.token.face, roughness: 0.55 });
    const rimMat = new THREE.MeshStandardMaterial({ color: L.token.rim, roughness: 0.6 });
    isl.land.forEach(({ h, i }) => {
      if (!h.num) return;
      const top = tileTop(L, h);
      const g = new THREE.Group();
      const disc = new THREE.Mesh(geo.token, [rimMat, tokMat, tokMat]);
      disc.castShadow = true; disc.receiveShadow = true;
      g.add(disc);
      const face = new THREE.Mesh(geo.tokenFace, new THREE.MeshBasicMaterial({ map: tokenTexture(h.num, L.token), transparent: true, depthWrite: false }));
      face.position.y = 0.032;
      g.add(face);
      g.position.set(h.x, top + 0.03, h.y);
      tg.add(g);
      tokens.push({ hi: i, num: h.num, group: g, y: top + 0.03, jump: -99 });
    });

    // harbor badges (always face the camera)
    const pg = new THREE.Group(); pg.name = 'ports'; root.add(pg);
    v.board.ports.forEach((p) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture(p.type, L), depthTest: true }));
      sp.position.set(p.x, 0.45, p.y);
      sp.scale.set(0.6, 0.6, 0.6);
      pg.add(sp);
    });

    // light
    const sc = sun.shadow.camera;
    const ext = R + 1.2;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 50;
    sc.updateProjectionMatrix();
    sun.position.set(cx - 7, 15, cz + 9);
    sun.target.position.set(cx, 0, cz);
    sun.intensity = L.space ? 1.8 : L.id === 'frozen' ? 1.5 : 1.9;
    hemi.color.set(L.space ? '#e4e8ff' : L.id === 'frozen' ? '#e8f2ff' : L.id === 'candy' ? '#fff0f6' : L.id === 'middle' ? '#fff0dc' : '#fff8ef');
    hemi.groundColor.set(L.space ? '#24264a' : '#6b5a48');
    hemi.intensity = L.id === 'frozen' ? 1.2 : L.space ? 1.0 : 1.0;

    buildRobber(v);
    if (!dice) buildDice();
    fitCache = {}; homePts = null;
  }

  // ---------------------------------------------------------------- robber (one figure per theme)
  function buildRobber(v) {
    if (robber && robber.group) root.remove(robber.group);
    const g = new THREE.Group();
    const kind = look.robber;
    const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.5, metalness: 0.05 }, o || {}));
    const add = (gm, mt, x, y, z, o, parent) => {
      const me = new THREE.Mesh(gm, mt); me.position.set(x, y, z);
      if (o) { if (o.s) me.scale.set(o.s[0], o.s[1], o.s[2]); if (o.r) me.rotation.set(o.r[0], o.r[1], o.r[2]); }
      me.castShadow = true; (parent || g).add(me); return me;
    };
    const shadowDisc = () => { const me = add(geo.disc, std('#000000', { transparent: true, opacity: 0.25, depthWrite: false }), 0, 0.01, 0, { s: [0.16, 1, 0.16] }); me.castShadow = false; };
    const parts = { spin: null, flap: [], body: null, look: null };
    if (kind === 'mosquito') {
      const dark = std('#2a2622'), wing = std('#dfe8f0', { transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.2 });
      const body = new THREE.Group(); body.position.y = 0.42; g.add(body);
      add(geo.ball, dark, 0, 0, 0, { s: [0.1, 0.07, 0.07] }, body);
      add(geo.ball, std('#4a3a2e'), -0.16, -0.02, 0, { s: [0.14, 0.05, 0.05], r: [0, 0, 0.25] }, body);
      add(geo.ball, dark, 0.12, 0.02, 0, { s: [0.05, 0.05, 0.05] }, body);
      add(geo.cone5, dark, 0.22, 0.0, 0, { s: [0.008, 0.14, 0.008], r: [0, 0, -Math.PI / 2 - 0.3] }, body);
      [0.03, -0.03].forEach((zz) => add(geo.ball, std('#c8261d', { emissive: '#601010' }), 0.15, 0.04, zz, { s: [0.018, 0.018, 0.018] }, body));
      [-1, 1].forEach((side) => {
        const wg = new THREE.Mesh(new THREE.CircleGeometry(1, 12), wing);
        wg.scale.set(0.16, 0.06, 1); wg.position.set(-0.03, 0.06, side * 0.1); wg.rotation.set(Math.PI / 2 + side * 0.4, 0, 0.2);
        body.add(wg); parts.flap.push({ m: wg, side });
      });
      for (let k = 0; k < 3; k++) [-1, 1].forEach((side) => add(geo.cyl6, dark, -0.04 + k * 0.05, -0.16, side * 0.08, { s: [0.006, 0.26, 0.006], r: [side * 0.5, 0, 0.2 - k * 0.2] }, body));
      shadowDisc();
      parts.body = body;
    } else if (kind === 'kraken') {
      const pur = std('#7a3a9a', { roughness: 0.35 }), pale = std('#c88ad8');
      add(geo.ball, pur, 0, 0.3, 0, { s: [0.15, 0.2, 0.15] });
      [-1, 1].forEach((s) => { add(geo.ball, std('#fff8d0'), s * 0.07, 0.34, 0.12, { s: [0.04, 0.05, 0.03] }); add(geo.ball, std('#111111'), s * 0.07, 0.34, 0.15, { s: [0.02, 0.025, 0.012] }); });
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2;
        const t = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 5, 10, Math.PI * 1.1), k % 2 ? pur : pale);
        t.position.set(Math.sin(a) * 0.13, 0.08, Math.cos(a) * 0.13); t.rotation.set(0, a + Math.PI / 2, 0); t.castShadow = true; g.add(t);
      }
    } else if (kind === 'bear') {
      const fur = std('#f4f2ec', { roughness: 0.85 }), dk = std('#1a1a1a');
      add(geo.ball, fur, 0, 0.17, 0, { s: [0.13, 0.12, 0.2] });
      add(geo.ball, fur, 0, 0.26, 0.17, { s: [0.08, 0.08, 0.09] });
      add(geo.ball, fur, 0, 0.24, 0.25, { s: [0.04, 0.035, 0.05] });
      add(geo.ball, dk, 0, 0.25, 0.29, { s: [0.015, 0.012, 0.012] });
      [-1, 1].forEach((s) => { add(geo.ball, fur, s * 0.05, 0.33, 0.15, { s: [0.025, 0.025, 0.02] }); add(geo.ball, dk, s * 0.03, 0.28, 0.24, { s: [0.01, 0.01, 0.01] }); });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => add(geo.cyl8, fur, a * 0.07, 0.06, b * 0.11, { s: [0.04, 0.12, 0.04] }));
    } else if (kind === 'storm') {
      const sp = new THREE.Group(); g.add(sp); parts.spin = sp;
      for (let k = 0; k < 5; k++) {
        const me = new THREE.Mesh(geo.cone8, std(k % 2 ? '#c27a4a' : '#a8603a', { transparent: true, opacity: 0.6 - k * 0.05, depthWrite: false }));
        me.scale.set(0.06 + k * 0.045, 0.14, 0.06 + k * 0.045); me.position.set(Math.sin(k) * 0.02, 0.07 + k * 0.1, Math.cos(k) * 0.02); me.rotation.x = Math.PI;
        sp.add(me);
      }
      shadowDisc();
    } else if (kind === 'ufo') { // a flying saucer that hovers and spins over the tile
      const body = new THREE.Group(); body.position.y = 0.42; g.add(body);
      const sp = new THREE.Group(); body.add(sp); parts.spin = sp;
      add(geo.ball, std('#c8ccd6', { metalness: 0.6, roughness: 0.3 }), 0, 0, 0, { s: [0.22, 0.05, 0.22] }, sp);
      add(geo.dome, std('#7ae0ff', { transparent: true, opacity: 0.75, roughness: 0.1 }), 0, 0.02, 0, { s: [0.1, 0.09, 0.1] }, sp);
      add(geo.ball, std('#5ad05a'), 0, 0.05, 0, { s: [0.035, 0.04, 0.035] }, sp);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(geo.ball, std(k % 2 ? '#ffd23a' : '#ff4a6a', { emissive: k % 2 ? '#806010' : '#801020' }), Math.sin(a) * 0.18, -0.01, Math.cos(a) * 0.18, { s: [0.022, 0.022, 0.022] }, sp); }
      const beam = new THREE.Mesh(geo.cone8, std('#c8f4ff', { transparent: true, opacity: 0.22, depthWrite: false, emissive: '#4a8aa0' }));
      beam.scale.set(0.16, 0.4, 0.16); beam.position.y = -0.22; body.add(beam);
      shadowDisc();
      parts.body = body;
    } else if (kind === 'gummy') { // a big red gummy bear
      const gum = std('#e8283a', { transparent: true, opacity: 0.88, roughness: 0.15, emissive: '#3a0008' });
      add(geo.ball, gum, 0, 0.17, 0, { s: [0.12, 0.15, 0.1] });
      add(geo.ball, gum, 0, 0.36, 0, { s: [0.1, 0.09, 0.09] });
      add(geo.ball, gum, 0, 0.33, 0.08, { s: [0.045, 0.035, 0.035] });
      [-1, 1].forEach((sd) => {
        add(geo.ball, gum, sd * 0.07, 0.44, 0, { s: [0.035, 0.035, 0.03] });
        add(geo.ball, gum, sd * 0.12, 0.22, 0.03, { s: [0.04, 0.07, 0.04], r: [0, 0, sd * 0.5] });
        add(geo.ball, gum, sd * 0.07, 0.04, 0.03, { s: [0.05, 0.05, 0.06] });
        add(geo.ball, std('#2a0a0a'), sd * 0.035, 0.38, 0.08, { s: [0.012, 0.012, 0.01] });
      });
    } else if (kind === 'trex') {
      const skin = std('#4f8a3a', { roughness: 0.6 }), belly = std('#b8c87a'), dk = std('#1a1a1a');
      add(geo.ball, skin, 0, 0.26, 0, { s: [0.09, 0.11, 0.15], r: [-0.35, 0, 0] });
      add(geo.ball, belly, 0, 0.24, 0.05, { s: [0.07, 0.08, 0.09], r: [-0.35, 0, 0] });
      add(geo.cone6, skin, 0, 0.2, -0.22, { s: [0.06, 0.26, 0.06], r: [-Math.PI / 2 - 0.3, 0, 0] });
      add(geo.box, skin, 0, 0.42, 0.14, { s: [0.11, 0.09, 0.17] });
      add(geo.box, skin, 0, 0.36, 0.17, { s: [0.09, 0.03, 0.14], r: [0.25, 0, 0] });
      add(geo.box, std('#f6f2e4'), 0, 0.385, 0.2, { s: [0.095, 0.015, 0.1] });
      [-1, 1].forEach((sd) => {
        add(geo.ball, std('#f6e43a'), sd * 0.05, 0.45, 0.15, { s: [0.018, 0.018, 0.018] });
        add(geo.ball, dk, sd * 0.056, 0.452, 0.156, { s: [0.009, 0.012, 0.009] });
        add(geo.cyl6, skin, sd * 0.06, 0.1, -0.02, { s: [0.035, 0.2, 0.035] });
        add(geo.box, skin, sd * 0.06, 0.012, 0.03, { s: [0.05, 0.024, 0.08] });
        add(geo.cyl6, skin, sd * 0.06, 0.28, 0.12, { s: [0.012, 0.06, 0.012], r: [1.0, 0, 0] });
      });
    } else if (kind === 'goose') { // a big white goose with an orange beak, wings out
      const wh = std('#fbfaf6', { roughness: 0.6 }), gr = std('#d8d6cf'), or = std('#f07a12'), dk = std('#1a1a1a');
      add(geo.ball, wh, 0, 0.17, -0.02, { s: [0.1, 0.09, 0.16] });
      [-1, 1].forEach((sd) => add(geo.ball, gr, sd * 0.11, 0.2, -0.03, { s: [0.03, 0.06, 0.13], r: [0, 0, sd * -0.9] }));
      add(geo.cone5, wh, 0, 0.2, -0.18, { s: [0.06, 0.08, 0.04], r: [-Math.PI / 2 - 0.5, 0, 0] });
      add(geo.cyl6, wh, 0, 0.32, 0.1, { s: [0.03, 0.2, 0.03], r: [0.35, 0, 0] });
      add(geo.ball, wh, 0, 0.43, 0.15, { s: [0.045, 0.045, 0.06] });
      add(geo.cone5, or, 0, 0.43, 0.23, { s: [0.022, 0.07, 0.02], r: [Math.PI / 2, 0, 0] });
      add(geo.ball, or, 0, 0.455, 0.19, { s: [0.016, 0.016, 0.016] });
      [-1, 1].forEach((sd) => {
        add(geo.ball, dk, sd * 0.035, 0.445, 0.17, { s: [0.01, 0.012, 0.01] });
        add(geo.cyl6, or, sd * 0.035, 0.05, 0.0, { s: [0.01, 0.1, 0.01] });
        add(geo.box, or, sd * 0.035, 0.005, 0.025, { s: [0.05, 0.01, 0.06] });
      });
    } else if (kind === 'eye') { // a dark stone spire with a fiery eye that turns to look around (original design)
      const stone = std('#24201e', { roughness: 0.8 }), stone2 = std('#3a3430', { roughness: 0.75 });
      add(geo.cyl6, stone2, 0, 0.04, 0, { s: [0.14, 0.08, 0.14] });
      add(geo.cyl6, stone, 0, 0.2, 0, { s: [0.085, 0.28, 0.085] });
      add(geo.cone6, stone, 0, 0.06, 0, { s: [0.13, 0.14, 0.13] });
      const head = new THREE.Group(); head.position.y = 0.36; g.add(head); parts.look = head;
      [-1, 1].forEach((sd) => add(geo.cone5, stone, sd * 0.08, 0.1, 0, { s: [0.03, 0.24, 0.035], r: [0, 0, -sd * 0.4] }, head));
      add(geo.ball, std('#ff7a1a', { emissive: '#ff4a00', emissiveIntensity: 1.2, roughness: 0.3 }), 0, 0.1, 0.0, { s: [0.08, 0.05, 0.045] }, head);
      add(geo.ball, std('#120806', { roughness: 0.4 }), 0, 0.1, 0.04, { s: [0.012, 0.044, 0.012] }, head);
      add(geo.ball, std('#ffd24a', { emissive: '#ffb020', transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.1, 0, { s: [0.11, 0.075, 0.065] }, head);
      shadowDisc();
    } else { // classic hooded robber
      const dark = shiny('#34343c', { shininess: 30 });
      const prof = [[0, 0], [0.15, 0], [0.155, 0.03], [0.12, 0.08], [0.1, 0.2], [0.08, 0.3], [0.11, 0.36], [0.115, 0.42], [0.08, 0.48], [0, 0.5]];
      const body = new THREE.Mesh(new THREE.LatheGeometry(prof.map((q) => new THREE.Vector2(q[0], q[1])), 20), dark);
      body.castShadow = true; g.add(body);
      add(geo.ball, dark, 0, 0.47, 0, { s: [0.1, 0.1, 0.1] });
    }
    g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    g.scale.setScalar(1.35);
    root.add(g);
    const pos = robberSpot(v, v.robber);
    g.position.set(pos.x, pos.y, pos.z);
    robber = { group: g, at: v.robber, pos, hop: null, parts, wake: -99 };
  }
  function robberSpot(v, hi) {
    const h = v.board.hexes[hi];
    if (!h) return { x: isl.cx, y: 0.2, z: isl.cz };
    return { x: h.x - 0.48, y: tileTop(look, h), z: h.y + 0.16 };
  }

  // ---------------------------------------------------------------- pieces
  function playerColor(v, pid) { const p = v.players.find((x) => x.id === pid); return (p && p.color) || '#888888'; }
  function pieceMat(color) { return m('p' + color, () => shiny(color, { shininess: 70 })); }
  function edgePose(v, eid) {
    const e = v.board.edges[eid]; if (!e) return null;
    const a = v.board.vertices[e.a], b = v.board.vertices[e.b];
    const mx = (a.x + b.x) / 2, mz = (a.y + b.y) / 2;
    return { x: mx, z: mz, y: topAt(v, mx, mz) + 0.05, len: Math.hypot(b.x - a.x, b.y - a.y), ry: -Math.atan2(b.y - a.y, b.x - a.x) };
  }
  function vertexPose(v, vid) {
    const q = v.board.vertices[vid]; if (!q) return null;
    return { x: q.x, z: q.y, y: topAt(v, q.x, q.y) };
  }
  // Bring the 3D pieces in line with the view. New ones drop in (when animate), upgrades grow.
  function syncPieces(v, animate, t) {
    const seen = new Set();
    let newest = null;
    (v.roads || []).forEach((r) => {
      const key = 'r' + r.e;
      seen.add(key);
      if (pieces.has(key)) return;
      const ps = edgePose(v, r.e); if (!ps) return;
      const me = new THREE.Mesh(geo.road, pieceMat(playerColor(v, r.pid)));
      me.scale.set(ps.len * 0.64, 1, 1);
      me.position.set(ps.x, ps.y, ps.z);
      me.rotation.y = ps.ry;
      me.castShadow = true; me.receiveShadow = true;
      if (animate) me.visible = false;
      root.add(me);
      const rec = { key, obj: me, pid: r.pid, kind: 'road', pos: ps, born: animate ? t : -99, bump: -99, base: me.scale.clone() };
      pieces.set(key, rec);
      if (animate) { newest = rec; puff(ps, playerColor(v, r.pid), t + 0.3, 0.3); }
    });
    (v.buildings || []).forEach((bd) => {
      const key = 'b' + bd.v;
      seen.add(key);
      const had = pieces.get(key);
      if (had && had.kind === bd.kind) return;
      const ps = vertexPose(v, bd.v); if (!ps) return;
      if (had) { had.leaving = t; leaving.push(had); }
      const me = new THREE.Mesh(bd.kind === 'city' ? geo.city : geo.settlement, pieceMat(playerColor(v, bd.pid)));
      me.position.set(ps.x, ps.y, ps.z);
      me.rotation.y = ((bd.v * 37) % 7) * 0.09 - 0.27;
      me.castShadow = true; me.receiveShadow = true;
      root.add(me);
      const delay = had && animate ? 0.2 : 0;
      const rec = { key, obj: me, pid: bd.pid, kind: bd.kind, pos: ps, born: animate ? t + delay : -99, bump: -99, base: me.scale.clone() };
      if (animate) me.visible = false;
      pieces.set(key, rec);
      if (animate) { newest = rec; puff(ps, playerColor(v, bd.pid), t + delay + 0.32, bd.kind === 'city' ? 0.5 : 0.42); }
    });
    pieces.forEach((rec, key) => { if (!seen.has(key)) { root.remove(rec.obj); pieces.delete(key); } });
    return newest;
  }
  function puff(ps, color, t0, size) {
    if (quality <= 0) return;
    const me = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    me.position.set(ps.x, (ps.y || 0) + 0.02, ps.z);
    me.visible = false;
    root.add(me);
    dust.push({ me, t0, size });
  }

  // ---------------------------------------------------------------- dice
  function dieFace(n) {
    const cv = newCanvas(128, 128), x = cv.getContext('2d');
    const g = x.createRadialGradient(64, 54, 10, 64, 64, 90); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ece6d8');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const P = { 1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[30, 30], [64, 64], [98, 98]], 4: [[34, 34], [94, 34], [34, 94], [94, 94]], 5: [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]], 6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]] }[n];
    P.forEach(([px, py]) => {
      x.fillStyle = n === 1 ? '#c8102e' : '#191c1b';
      x.beginPath(); x.arc(px, py, n === 1 ? 17 : 12.5, 0, Math.PI * 2); x.fill();
    });
    return shiny('#ffffff', { map: texture(cv), shininess: 60, specular: 0x2a2a2a });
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
    const nv = FACE_NORMAL[n] || FACE_NORMAL[1];
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(nv[0], nv[1], nv[2]), new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(q);
  }
  // The dice land on the front of the frame, a little right of centre (in view of the resting camera).
  function diceZone() {
    const a = 1.12, d = isl.R + 0.42;
    return { x: isl.cx + Math.sin(a) * d, y: 0.16 + 0.17, z: isl.cz + Math.cos(a) * d, a };
  }
  function restDice(v) {
    const z = diceZone();
    [v.dice.a, v.dice.b].forEach((n, k) => {
      const die = dice[k];
      die.anim = null;
      die.mesh.visible = !!n;
      die.mesh.position.set(z.x + Math.cos(z.a) * (k ? 0.24 : -0.24), z.y, z.z - Math.sin(z.a) * (k ? 0.24 : -0.24));
      die.mesh.quaternion.copy(dieTargetQuat(n || 1, -z.a + (k ? 0.2 : -0.15)));
    });
  }
  function throwDice(d, t) {
    const z = diceZone();
    const tang = { x: Math.cos(z.a), z: -Math.sin(z.a) };
    [d.a, d.b].forEach((n, k) => {
      const die = dice[k];
      const off = (k ? 0.24 : -0.24) + (Math.random() - 0.5) * 0.08;
      const land = { x: z.x + tang.x * off, z: z.z + tang.z * off };
      const start = { x: land.x + Math.sin(z.a) * 2.2 + tang.x * (k ? 0.5 : -0.5), z: land.z + Math.cos(z.a) * 2.2 + tang.z * (k ? 0.5 : -0.5) };
      const yaw = -z.a + (Math.random() - 0.5) * 0.6;
      const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      die.anim = { t0: t + k * 0.06, dur: 0.95, start, land, y: z.y, target: dieTargetQuat(n || 1, yaw), axis, spins: 2.2 + Math.random() * 1.3 };
      die.mesh.visible = true;
    });
  }
  let spinQ = null;
  function updateDice(time) {
    if (!dice) return false;
    if (!spinQ) spinQ = new THREE.Quaternion();
    let busy = false;
    dice.forEach((die) => {
      const a = die.anim;
      if (!a) return;
      const f = clamp((time - a.t0) / a.dur, 0, 1);
      if (f < 1) busy = true;
      const p1 = 0.62;
      let y, e;
      if (f < p1) { const g = f / p1; y = 1.8 * (1 - g) * (1 - g) + 0.7 * Math.sin(Math.PI * g) * (1 - g); e = easeOut(g) * 0.82; }
      else { const g = (f - p1) / (1 - p1); y = Math.sin(Math.PI * g) * 0.2 * (1 - g); e = 0.82 + 0.18 * easeOut(g); }
      die.mesh.position.set(a.start.x + (a.land.x - a.start.x) * e, a.y + Math.max(0, y), a.start.z + (a.land.z - a.start.z) * e);
      spinQ.setFromAxisAngle(a.axis, (1 - easeOut(f)) * a.spins * Math.PI * 2);
      die.mesh.quaternion.copy(a.target).premultiply(spinQ);
      if (f >= 1) { die.mesh.quaternion.copy(a.target); die.mesh.position.y = a.y; die.anim = null; }
    });
    return busy;
  }

  // ---------------------------------------------------------------- a roll: tokens jump, tiles glow, cards fly
  function glowFor(hi) {
    if (glows[hi]) return glows[hi];
    const h = lastV.board.hexes[hi];
    const me = new THREE.Mesh(geo.glow, new THREE.MeshBasicMaterial({ color: '#fff1a8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    me.position.set(h.x, tileTop(look, h) + 0.012, h.y);
    me.visible = false;
    root.add(me);
    return (glows[hi] = me);
  }
  function cardMats(res, v) {
    const edge = m('cardEdge', () => new THREE.MeshBasicMaterial({ color: '#fbf6ea' }));
    const face = m('card' + res + look.id + look.skin, () => new THREE.MeshBasicMaterial({ map: cardTexture(res, look) }));
    const back = m('cardBack', () => new THREE.MeshBasicMaterial({ color: '#7a4a2a' }));
    return [edge, edge, face, back, edge, edge];
  }
  // Which tiles paid out on this roll: the server's list if it sent one, else every tile with that number.
  function hitHexes(v) {
    if (v.produced && Array.isArray(v.produced.hexes) && (v.produced.seq == null || v.produced.seq === v.dice.seq)) return v.produced.hexes;
    const total = v.dice && v.dice.total;
    return v.board.hexes.map((h, i) => (h.land && h.num === total ? i : -1)).filter((i) => i >= 0);
  }
  function payout(v, at) {
    const hit = hitHexes(v);
    hit.forEach((hi) => {
      const g = glowFor(hi);
      g.userData = { t0: at, blocked: hi === v.robber };
      const tk = tokens.find((x) => x.hi === hi); if (tk) tk.jump = at;
    });
    let n = 0;
    hit.forEach((hi) => {
      if (hi === v.robber) return;
      const h = v.board.hexes[hi];
      const res = h.res;
      if (!res) return;
      (isl.corners[hi] || []).forEach((vid) => {
        const bd = (v.buildings || []).find((b) => b.v === vid);
        if (!bd) return;
        const p = v.players.find((x) => x.id === bd.pid);
        if (p && p.gains && !(p.gains[res] > 0)) return; // the bank ran short: nobody got this one
        const count = bd.kind === 'city' ? 2 : 1;
        for (let c = 0; c < count && flyers.length < 30; c++) {
          const me = new THREE.Mesh(geo.card, cardMats(res, v));
          me.visible = false;
          root.add(me);
          const to = vertexPose(v, vid);
          flyers.push({ me, t0: at + 0.15 + n * 0.09 + c * 0.12, from: { x: h.x, y: tileTop(look, h) + 0.15, z: h.y }, to: { x: to.x, y: to.y + 0.3, z: to.z }, key: 'b' + vid, spin: (Math.random() - 0.5) * 2 });
          n++;
        }
      });
    });
    return n;
  }

  // ---------------------------------------------------------------- what changed since the last view
  function diff(v, t) {
    shadowUntil = Math.max(shadowUntil, t + 0.6); // and frame() reports anything still moving after that
    const first = !prevV;
    const newest = syncPieces(v, !first, t);
    syncHalos(v);
    if (!first && v.phase === 'over' && prevV.phase !== 'over' && v.winner) celebrate(v, t);
    // a new roll
    const seq = v.dice ? (v.dice.seq != null ? v.dice.seq : [v.dice.a, v.dice.b, v.dice.total].join('/')) : null;
    if (seq !== diceSeq) {
      const fresh = diceSeq !== null && !first && v.dice && v.dice.total;
      diceSeq = seq;
      if (fresh) {
        throwDice(v.dice, t);
        addBeat('dice', t, 1.25);
        const land = t + 1.0;
        if (v.dice.total === 7) { robber.wake = land; addBeat('robber', land + 0.15, 1.6); }
        else { payout(v, land); addBeat('pay', land + 0.1, 2.3); }
      } else if (v.dice && v.dice.total) restDice(v);
    }
    // the robber moved
    if (robber && v.robber !== robber.at) {
      const to = robberSpot(v, v.robber);
      if (!first) { robber.hop = { from: { x: robber.group.position.x, y: robber.group.position.y, z: robber.group.position.z }, to, t0: t, dur: 0.9 }; addBeat('robber', t, 2.0); }
      else robber.group.position.set(to.x, to.y, to.z);
      robber.at = v.robber; robber.pos = to;
    }
    // zoom on the newest piece (not during the first look)
    if (newest) addBeat('build', t, v.phase === 'setup' ? 1.5 : 1.7, { pos: newest.pos, kind: newest.kind });
  }
  // The game is won: the camera flies to the winner's towns, they hop one by one and confetti bursts out of them.
  // The results card on the TV waits a few seconds (colonists.css) so this moment plays first.
  function celebrate(v, t) {
    const mine = [];
    pieces.forEach((rec) => { if (rec.pid === v.winner && rec.kind !== 'road') mine.push(rec); });
    if (!mine.length) return;
    const c = mine.reduce((a, r) => ({ x: a.x + r.pos.x / mine.length, y: a.y + r.pos.y / mine.length, z: a.z + r.pos.z / mine.length }), { x: 0, y: 0, z: 0 });
    addBeat('win', t, 3.6, { pos: V3(c.x, c.y, c.z) });
    const cols = [playerColor(v, v.winner), '#ffcf3f', '#ff4f8b', '#2ee6d6', '#8b5cff', '#ffffff'];
    mine.forEach((rec, i) => {
      rec.bump = t + 0.5 + i * 0.18;
      if (quality <= 0) return;
      for (let k = 0; k < (quality > 1 ? 22 : 12); k++) {
        const me = new THREE.Mesh(geo.card, new THREE.MeshBasicMaterial({ color: cols[k % cols.length], side: THREE.DoubleSide }));
        me.scale.set(0.28, 1, 0.22);
        me.position.set(rec.pos.x, rec.pos.y + 0.3, rec.pos.z);
        me.visible = false;
        root.add(me);
        const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 1.4;
        confetti.push({ me, t0: t + 0.5 + i * 0.18, v: V3(Math.sin(a) * sp, 2.6 + Math.random() * 1.8, Math.cos(a) * sp), spin: V3(Math.random() * 9, Math.random() * 9, Math.random() * 9), base: me.position.clone() });
      }
    });
  }
  function syncHalos(v) {
    const cur = v.phase === 'over' ? v.winner : v.current;
    const spots = cur ? (v.buildings || []).filter((b) => b.pid === cur).map((b) => vertexPose(v, b.v)).filter(Boolean) : [];
    while (halos.length < spots.length) {
      const me = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
      me.scale.setScalar(0.3);
      root.add(me);
      halos.push(me);
    }
    halos.forEach((me, i) => {
      const s = spots[i];
      me.visible = !!s;
      if (!s) return;
      me.position.set(s.x, s.y + 0.015, s.z);
      me.material.color.set(playerColor(v, cur));
    });
  }

  // ---------------------------------------------------------------- camera director
  // Close-ups (dice, a new piece, the robber) ease back toward the whole-island view when they come thick and fast,
  // e.g. test bots moving every half second, so the camera doesn't sit zoomed in all game.
  const CLOSE = { dice: 1, build: 1, robber: 1 };
  function addBeat(kind, t0, dur, data) {
    const b = { kind, t0, t1: t0 + dur, data: data || {}, calm: 0 };
    if (CLOSE[kind]) {
      const recent = beats.filter((x) => CLOSE[x.kind] && x.t0 > t0 - 6 && x.t0 <= t0).length;
      b.calm = clamp((recent - 1) / 4, 0, 0.9);
    }
    beats.push(b);
  }
  function placeCam(c, theta, pitch, dist, lk) {
    const cp = Math.cos(pitch);
    c.position.set(lk.x + Math.sin(theta) * cp * dist, lk.y + Math.sin(pitch) * dist, lk.z + Math.cos(theta) * cp * dist);
    c.lookAt(lk.x, lk.y, lk.z);
    c.updateMatrixWorld();
  }
  // Closest distance at which every point stays inside the picture (with a margin), by bisection.
  let fitCam = null, fitQ = null;
  function fitDist(theta, pitch, lk, margin, pts) {
    const key = [theta.toFixed(2), pitch.toFixed(2), lk.x.toFixed(1), lk.z.toFixed(1), aspect.toFixed(2), margin, pts.length].join(',');
    if (fitCache[key]) return fitCache[key];
    if (!fitCam) { fitCam = camera.clone(); fitQ = new THREE.Vector3(); }
    fitCam.fov = camera.fov; fitCam.aspect = aspect; fitCam.updateProjectionMatrix();
    let lo = 3, hi = 80;
    for (let it = 0; it < 18; it++) {
      const mid = (lo + hi) / 2;
      placeCam(fitCam, theta, pitch, mid, lk);
      const ok = pts.every((p) => { fitQ.copy(p).project(fitCam); return Math.abs(fitQ.x) < 1 - margin && Math.abs(fitQ.y) < 1 - margin && fitQ.z < 1; });
      if (ok) hi = mid; else lo = mid;
    }
    return (fitCache[key] = hi);
  }
  function homeTheta(v) {
    // lean toward the side of the island where the current player has built
    const cur = v.current;
    const mine = (v.buildings || []).filter((b) => b.pid === cur).map((b) => v.board.vertices[b.v]).filter(Boolean);
    if (!mine.length) return { theta: 0, bias: { x: 0, z: 0 } };
    const mx = mine.reduce((s, q) => s + q.x, 0) / mine.length - isl.cx, mz = mine.reduce((s, q) => s + q.y, 0) / mine.length - isl.cz;
    const len = Math.hypot(mx, mz);
    const theta = len > 0.6 ? clamp(Math.atan2(mx, mz), -0.32, 0.32) * clamp(len / 3, 0, 1) : 0;
    return { theta, bias: { x: mx * 0.12, z: mz * 0.12 } };
  }
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function currentShot(time) {
    const v = lastV;
    while (beats.length && beats[0].t1 < time - 5) beats.shift();
    let b = null;
    beats.forEach((x) => { if (time >= x.t0 && time < x.t1 && (!b || x.t0 >= b.t0)) b = x; });
    // the win shot beats every other shot (the winning build or roll adds its own beat at the same moment)
    const won = beats.find((x) => x.kind === 'win' && time >= x.t0 && time < x.t1);
    if (won) b = won;
    if (!homePts) {
      homePts = isl.hull.slice();
      const z = diceZone();
      [[-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4], [0.5, 0.4]].forEach(([a, b]) => homePts.push(V3(z.x + a, z.y + 0.2, z.z + b)));
    }
    const center = V3(isl.cx, 0, isl.cz);
    if (b && b.kind === 'win') {
      const p = b.data.pos, f = time - b.t0;
      return { theta: homeTheta(v).theta * 0.5 + f * 0.1, pitch: 0.82, dist: 6.4, look: V3(p.x * 0.85 + isl.cx * 0.15, 0.2, p.z * 0.85 + isl.cz * 0.15), speed: 2.4 };
    }
    if (v.phase === 'over') {
      return { theta: time * 0.08, pitch: 0.95, dist: fitDist(0, 0.95, center, 0.03, isl.hull) * 1.02, look: center, speed: 1.0 };
    }
    const home = homeTheta(v);
    const close = closeShot(b, home, center);
    // home: the whole island (and the dice), leaning toward the current player's side, a gentle sway
    const L = V3(isl.cx + home.bias.x, 0, isl.cz + home.bias.z);
    const th = home.theta, pitch = 1.0;
    const sway = quality > 0 ? 1 : 0;
    const homeShot = { theta: th + Math.sin(time * 0.19) * 0.035 * sway, pitch: pitch + Math.sin(time * 0.13) * 0.012 * sway, dist: fitDist(th, pitch, L, 0.025, homePts), look: L, speed: 1.4 };
    if (!close) return homeShot;
    const m = b.calm || 0;
    if (!m) return close;
    return {
      theta: close.theta + angDiff(homeShot.theta, close.theta) * m,
      pitch: close.pitch + (homeShot.pitch - close.pitch) * m,
      dist: close.dist + (homeShot.dist - close.dist) * m,
      look: close.look.clone().lerp(homeShot.look, m),
      speed: close.speed + (homeShot.speed - close.speed) * m,
    };
  }
  function closeShot(b, home, center) {
    if (!b) return null;
    if (b && b.kind === 'dice') {
      const z = diceZone();
      return { theta: home.theta * 0.5, pitch: 1.0, dist: 4.4, look: V3(z.x * 0.92 + isl.cx * 0.08, 0.25, z.z * 0.92 + isl.cz * 0.08), speed: 3.0 };
    }
    if (b && b.kind === 'pay') {
      return { theta: home.theta * 0.6, pitch: 1.08, dist: fitDist(0, 1.08, center, 0.02, isl.hull), look: center, speed: 2.2 };
    }
    if (b && b.kind === 'build') {
      const p = b.data.pos;
      const L = V3(p.x * 0.75 + isl.cx * 0.25, p.y, p.z * 0.75 + isl.cz * 0.25);
      return { theta: home.theta * 0.7 + clamp((p.x - isl.cx) * 0.04, -0.15, 0.15), pitch: 0.9, dist: b.data.kind === 'road' ? 7 : 6.4, look: L, speed: 2.3 };
    }
    if (b && b.kind === 'robber' && robber) {
      const p = robber.group.position;
      return { theta: home.theta * 0.6, pitch: 0.92, dist: 6.2, look: V3(p.x * 0.8 + isl.cx * 0.2, 0.25, p.z * 0.8 + isl.cz * 0.2), speed: 2.4 };
    }
    return null;
  }
  function updateCamera(time, dt) {
    const s = currentShot(time);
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
    if (!v || !isl) return false;
    let busy = false;
    // pieces drop in with a squash
    pieces.forEach((rec) => {
      if (rec.born < -1) return;
      if (time < rec.born) { rec.obj.visible = false; busy = true; return; }
      const f = clamp((time - rec.born) / 0.55, 0, 1);
      rec.obj.visible = true;
      rec.obj.position.y = rec.pos.y + (1 - easeOut(Math.min(1, f / 0.6))) * 1.1;
      const sq = f > 0.55 && f < 1 ? Math.sin((f - 0.55) / 0.45 * Math.PI) * 0.18 : 0;
      const bs = rec.base;
      rec.obj.scale.set(bs.x * (1 + sq * 0.6), bs.y * (1 - sq), bs.z * (1 + sq * 0.6));
      if (f >= 1) { rec.born = -99; rec.obj.position.y = rec.pos.y; rec.obj.scale.copy(bs); } else busy = true;
    });
    for (let i = leaving.length - 1; i >= 0; i--) {
      const rec = leaving[i];
      const f = clamp((time - rec.leaving) / 0.25, 0, 1);
      rec.obj.scale.setScalar(Math.max(0.001, 1 - f));
      if (f >= 1) { root.remove(rec.obj); leaving.splice(i, 1); } else busy = true;
    }
    // buildings bump when a card lands on them
    pieces.forEach((rec) => {
      if (rec.kind === 'road' || rec.bump < 0 || rec.born > -1) return;
      const f = clamp((time - rec.bump) / 0.3, 0, 1);
      rec.obj.scale.setScalar(1 + Math.sin(f * Math.PI) * 0.16);
      if (f >= 1) { rec.bump = -99; rec.obj.scale.copy(rec.base); } else busy = true;
    });
    // the winner's confetti
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i], f = time - c.t0;
      if (f < 0) { busy = true; continue; }
      if (f > 3.2) { root.remove(c.me); c.me.material.dispose(); confetti.splice(i, 1); continue; }
      c.me.visible = true;
      const drag = Math.min(f, 1.4);
      c.me.position.set(c.base.x + c.v.x * drag * 0.7, Math.max(0.05, c.base.y + c.v.y * f - 2.2 * f * f + (f > 1 ? Math.sin(f * 6 + i) * 0.03 : 0)), c.base.z + c.v.z * drag * 0.7);
      c.me.rotation.set(c.spin.x * f, c.spin.y * f, c.spin.z * f);
      busy = true;
    }
    // dust rings
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      const f = (time - d.t0) / 0.6;
      if (f < 0) { busy = true; continue; }
      if (f >= 1) { root.remove(d.me); d.me.material.dispose(); dust.splice(i, 1); continue; }
      d.me.visible = true;
      d.me.scale.setScalar(d.size * (0.5 + easeOut(f) * 0.9));
      d.me.material.opacity = 0.7 * (1 - f);
      busy = true;
    }
    // number tokens jump, tiles glow
    tokens.forEach((tk) => {
      const f = (time - tk.jump) / 0.7;
      if (f < 0 || f > 1) {
        if (tk.group.position.y !== tk.y) { tk.group.position.y = tk.y; tk.group.rotation.y = 0; }
        if (f < 0 && f > -3) busy = true;
        return;
      }
      tk.group.position.y = tk.y + Math.sin(f * Math.PI) * 0.35;
      tk.group.rotation.y = easeOut(f) * Math.PI * 2;
      busy = true;
    });
    Object.keys(glows).forEach((hi) => {
      const g = glows[hi], d = g.userData;
      if (!d || d.t0 == null) return;
      const f = (time - d.t0) / 2.4;
      if (f < 0) { busy = true; return; }
      if (f > 1) { g.visible = false; return; }
      g.visible = true;
      g.material.color.set(d.blocked ? '#ff4a4a' : '#fff1a8');
      g.material.opacity = (d.blocked ? 0.38 : 0.3) * Math.sin(Math.min(1, f * 4) * Math.PI / 2) * (1 - Math.max(0, (f - 0.6) / 0.4)) * (0.8 + 0.2 * Math.sin(time * 10));
      busy = true;
    });
    // resource cards fly from the tile to the building that earns them
    for (let i = flyers.length - 1; i >= 0; i--) {
      const c = flyers[i];
      const f = (time - c.t0) / 0.9;
      if (f < 0) { busy = true; continue; }
      if (f >= 1) {
        root.remove(c.me); flyers.splice(i, 1);
        const rec = pieces.get(c.key); if (rec) rec.bump = time;
        continue;
      }
      c.me.visible = true;
      const e = ease(f);
      const x = c.from.x + (c.to.x - c.from.x) * e, z = c.from.z + (c.to.z - c.from.z) * e;
      const y = c.from.y + (c.to.y - c.from.y) * e + Math.sin(f * Math.PI) * 0.9;
      c.me.position.set(x, y, z);
      c.me.rotation.set(-0.5 + Math.sin(f * Math.PI) * 0.3, f * c.spin * 3, Math.sin(f * 6) * 0.15);
      const s = f < 0.15 ? easeBack(f / 0.15) : f > 0.85 ? 1 - (f - 0.85) / 0.15 * 0.7 : 1;
      c.me.scale.setScalar(Math.max(0.01, s * 1.25));
      busy = true;
    }
    // robber: hop to a new tile, wake up after a 7, hover while it waits to be moved, idle wiggle
    if (robber) {
      const g = robber.group, rp = robber.parts;
      if (robber.hop) {
        const hp = robber.hop;
        const f = clamp((time - hp.t0) / hp.dur, 0, 1);
        const e = ease(f);
        g.position.set(hp.from.x + (hp.to.x - hp.from.x) * e, hp.to.y + (hp.from.y - hp.to.y) * (1 - e) + Math.sin(Math.PI * f) * 0.9, hp.from.z + (hp.to.z - hp.from.z) * e);
        g.rotation.y = f * Math.PI * 2;
        if (f >= 1) { robber.hop = null; g.rotation.y = 0; puff(hp.to, '#333333', time, 0.5); }
        busy = true;
      } else {
        const waiting = v.phase === 'play' && v.turn && v.turn.step === 'robber';
        const wf = (time - robber.wake) / 0.6;
        let lift = 0;
        if (wf >= 0 && wf < 1) { lift = Math.sin(wf * Math.PI) * 0.35; g.rotation.z = Math.sin(wf * 30) * 0.12 * (1 - wf); busy = true; } else g.rotation.z = 0;
        if (waiting) { lift = Math.max(lift, 0.18 + Math.sin(time * 3) * 0.05); busy = true; }
        g.position.set(robber.pos.x, robber.pos.y + lift, robber.pos.z);
      }
      if (rp.spin) rp.spin.rotation.y = time * 4;
      if (rp.look) rp.look.rotation.y = Math.sin(time * 0.7) * 1.1;
      rp.flap.forEach((w) => { w.m.rotation.x = Math.PI / 2 + w.side * (0.4 + Math.sin(time * 40) * 0.35); });
      if (rp.body) rp.body.position.y = 0.42 + Math.sin(time * 2.2) * 0.04;
    }
    // current player's buildings glow softly
    halos.forEach((me, i) => { if (me.visible) { const w = Math.sin(time * 3 + i * 0.4); me.material.opacity = 0.35 + 0.3 * w; me.scale.setScalar(0.3 + 0.03 * w); } });
    // sea light drifts
    if (seaTex && quality > 0) { seaTex.offset.x = time * 0.006; seaTex.offset.y = Math.sin(time * 0.1) * 0.02; }
    if (updateDice(time)) busy = true;
    updateCamera(time, dt);
    // Camera sway and sea drift do not move a shadow caster. Preserve the idle
    // shadow refresh only for themed robbers with animated pieces, and render
    // the final position when a piece settles.
    const parts = robber && robber.parts;
    const idleCaster = parts && (parts.spin || parts.look || parts.flap.length || parts.body);
    if (renderer.shadowMap.enabled && (busy || shadowWasBusy || time < shadowUntil ||
        shadowAt < 0 || time < shadowAt || (idleCaster && time - shadowAt >= 0.1))) {
      renderer.shadowMap.needsUpdate = true;
      shadowAt = time;
    }
    shadowWasBusy = busy;
    renderer.render(scene, camera);
    return busy;
  }

  let lastBusy = true;
  function loop() {
    rafId = null;
    if (!loopOn) return;
    if (!host || host.isConnected === false) { detach(); return; }
    if (!T.raf) return;
    rafId = requestAnimationFrame(loop);
    const t = now();
    const dt = clamp(t - (lastFrame || t), 0, 0.1);
    const camMoving = beats.some((b) => t < b.t1 + 1.2) || (lastV && lastV.phase === 'over');
    const calm = !lastBusy && !camMoving && !dirty;
    // idle: the slow sway only needs about 30 fps (20 on mid devices); the lightest level redraws once a second
    if (calm) {
      if (quality <= 0 && t - lastFrame < 1) return;
      if (t - lastFrame < (quality >= 2 ? 1 / 31 : 1 / 21)) return;
    }
    lastFrame = t;
    dirty = false;
    adaptQuality(dt, calm);
    lastBusy = frame(t, dt);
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
      shadowUntil = Math.max(shadowUntil, now() + 0.5);
      if (quality === 1) {
        if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      }
      if (quality === 0) {
        sun.castShadow = false; renderer.shadowMap.enabled = false;
        scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((mm) => { mm.needsUpdate = true; }); });
      }
      resize.w = 0; resize();
    }
  }
  function resize() {
    if (!host || !renderer) return;
    const w = Math.max(10, host.clientWidth || 0), h = Math.max(10, host.clientHeight || 0), pr = pixelRatio();
    if (w === resize.w && h === resize.h && pr === resize.pr) return;
    resize.w = w; resize.h = h; resize.pr = pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    shadowUntil = Math.max(shadowUntil, now() + 0.2);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    fitCache = {};
    dirty = true;
  }

  const CSS = '.co3d-host{position:relative;width:100%;height:100%;min-height:0;overflow:hidden}' +
    '.co3d-canvas{position:absolute;inset:0;display:block;width:100%;height:100%}' +
    '.co3d-msg{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font-weight:800;color:var(--muted);font-size:calc(var(--u,10px)*1.6);padding:10%}';
  if (typeof document !== 'undefined' && document.head && document.createElement) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- public
  function load() {
    if (THREE || failed) return Promise.resolve(THREE);
    if (!loading) loading = import(THREE_URL).catch(() => import(THREE_BACKUP)).then((mod) => { THREE = mod; return mod; }).catch(() => { failed = true; return null; });
    return loading;
  }
  function giveUp() {
    failed = true;
    if (host && lastOpts.fallback) host.innerHTML = lastOpts.fallback();
    const onFail = lastOpts.onFail;
    detach();
    if (onFail) onFail();
  }
  function skinOf() {
    const b = typeof document !== 'undefined' && document.body;
    if (!b || !b.classList) return 'themed';
    return b.classList.contains('skin-clean') ? 'clean' : b.classList.contains('skin-party') ? 'party' : 'themed';
  }
  // A new game (or a new board): forget every piece and start the scene over.
  function resetGame() {
    if (root) {
      pieces.forEach((rec) => root.remove(rec.obj));
      leaving.forEach((rec) => root.remove(rec.obj));
      flyers.forEach((c) => root.remove(c.me));
      dust.forEach((d) => root.remove(d.me));
      confetti.forEach((c) => root.remove(c.me));
      halos.forEach((me) => root.remove(me));
    }
    pieces.clear(); leaving.length = 0; flyers.length = 0; dust.length = 0; halos.length = 0; confetti.length = 0;
    beats.length = 0; prevV = null; diceSeq = null; homePts = null; cam.ready = false;
    if (dice) dice.forEach((d) => { d.anim = null; d.mesh.visible = false; });
  }
  // Called after every TV render with the empty <div id="co3d">.
  function render(el, v, opts) {
    if (!el || !v || !v.board) return;
    host = el; lastOpts = opts || {};
    // No WebGL / no three.js: the normal 2D board, no error screen.
    if (failed) { el.innerHTML = lastOpts.fallback ? lastOpts.fallback() : ''; return; }
    if (!THREE) {
      lastV = v;
      if (!el.querySelector || !el.querySelector('.co3d-msg')) el.innerHTML = '<div class="co3d-msg">Setting up the 3D island…</div>';
      const pendingOpts = lastOpts;
      load().then(() => {
        if (host !== el || lastOpts !== pendingOpts) return;
        if (failed) { giveUp(); return; }
        if (pendingOpts.redraw) pendingOpts.redraw(); else if (lastV) render(el, lastV, pendingOpts);
      });
      return;
    }
    try {
      if (!renderer) init(lastOpts.glCanvas);
    } catch (e) { renderer = null; giveUp(); return; }
    const skin = lastOpts.skin || (lastOpts.themed === false ? 'clean' : skinOf());
    const L = lookFor(v, skin);
    const key = JSON.stringify([v.board.hexes.map((h) => [h.res, h.num, h.land, h.x, h.y]), v.board.ports.map((p) => p.type + p.edge)]);
    const lk = L.id + '/' + skin + (L.mapLine ? '/cartography' : '');
    const t = now();
    try {
      if (key !== boardKey || lk !== lookKey) {
        if (key !== boardKey) resetGame();
        else { pieces.forEach((rec) => root.remove(rec.obj)); pieces.clear(); halos.forEach((me) => root.remove(me)); halos.length = 0; prevV = null; }
        boardKey = key; lookKey = lk; look = L;
        hemi.color.set(L.skyTint || '#fff8ef'); hemi.groundColor.set(L.groundTint || '#6b5a48');
        sun.color.set(L.sunTint || '#fff1dc');
        lastV = v;
        buildBoard(v);
      }
      // Dark Clean only tints the table mesh. Keep the same texture, water,
      // wood rim, lights, resources, and cached board when switching Light/Dark.
      if (tableSurface) tableSurface.material.color.set(skin === 'clean' && L.id === 'classic' && lastOpts.cleanDark ? '#354052' : '#ffffff');
      lastV = v;
      diff(v, t);
      prevV = v;
    } catch (e) {
      if (typeof console !== 'undefined') console.error('CO3D', e);
      giveUp(); return;
    }
    dirty = true;
    if (renderer.domElement && renderer.domElement.parentNode !== el && el.appendChild) {
      const msg = el.querySelector && el.querySelector('.co3d-msg'); if (msg) msg.remove();
      el.appendChild(renderer.domElement);
      if (typeof ResizeObserver !== 'undefined') { if (!render.ro) render.ro = new ResizeObserver(() => { resize(); }); render.ro.disconnect(); render.ro.observe(el); }
    }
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
    step(time, dt) { return frame(time, dt); },
    camera: () => camera, renderer: () => renderer, scene: () => scene, beats: () => beats, pieces: () => pieces,
    flyers: () => flyers, robber: () => robber, quality: () => quality, island: () => isl, looks: LOOKS, dice: () => dice,
    setSize(w, h) { renderer.setSize(w, h, false); aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix(); fitCache = {}; },
    reset() { boardKey = ''; lookKey = ''; resetGame(); }
  };

  return { render, available, detach, preload: load, _test };
})();
