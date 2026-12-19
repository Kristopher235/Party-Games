// Monopoly screens (full visual rework, Dec 2026).
// TV = the "Classic table" look: the mint board filling the screen height on a
// wood table, colour bars with houses on them, owner strips, tokens laid out
// inside each cell (never over the name), a real Jail corner, and the decks,
// logo and dice in the middle. A cream sheet on the right shows the round,
// whose turn it is, what matters now (deed to buy, drawn card, trade offer)
// and one row per player: cash and coloured deed chips.
// Phone = tabs so it fits one screen: Play (your turn), Deeds (build, sell,
// mortgage), Trade (offer builder) and Players.
// The trade draft and the open tab are kept module-level so taps re-render
// without a server round-trip; the offer itself is one data-act send.
(function () {
  const esc = PG.esc;
  const COLORS = { brown: '#955436', lightblue: '#aae0fa', pink: '#d93a96', orange: '#f7941d', red: '#ed1b24', yellow: '#fef200', green: '#1fb25a', darkblue: '#0072bb' };
  const GROUP_LABEL = { brown: 'Brown', lightblue: 'Light Blue', pink: 'Pink', orange: 'Orange', red: 'Red', yellow: 'Yellow', green: 'Green', darkblue: 'Dark Blue', station: 'Railroads', utility: 'Utilities' };
  const GROUP_ORDER = ['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue', 'station', 'utility'];
  // Board theme (names come in v.board; colours and labels in v.theme). Set
  // at the top of every render, so helpers below can use it.
  let THEME = null;
  const setTheme = (v) => { THEME = (v && v.theme) || null; };
  const colorHex = (c) => (THEME && THEME.palette && THEME.palette[c]) || COLORS[c] || '#8a8f98';
  const deckName = (k) => (THEME && THEME.decks && THEME.decks[k]) || (k === 'chance' ? 'Chance' : 'Community Chest');
  const jw = () => (THEME && THEME.jailWord) || 'Jail';
  const jin = () => ((THEME && THEME.jailIn) || 'In') + ' ' + jw().toLowerCase();
  const stationWord = () => (THEME && THEME.stationWord) || 'railroads';
  const groupLabel = (k) => (k === 'station' ? stationWord().charAt(0).toUpperCase() + stationWord().slice(1) : GROUP_LABEL[k] || '');
  // Themed money (Dec 15): a board can set money { post: ' credits' }; dollars everywhere else.
  const cash = (n) => { const m = THEME && THEME.money; const k = Math.abs(n || 0).toLocaleString('en-US'); return m ? k + m.post : '$' + k; };
  const money = (n) => (n < 0 ? '−' : '') + cash(n);
  // Server text (log lines, cards) is written in dollars; show it in the board's money.
  const cur = (t) => (THEME && THEME.money ? String(t == null ? '' : t).replace(/\$(\d[\d,]*)/g, (m0, k) => k + THEME.money.post) : t);
  const tx = (t) => esc(cur(t));
  const groupKey = (sp) => sp.color || sp.type;
  const lastLogId = (v) => (v.log && v.log.length ? v.log[v.log.length - 1].id : 0);

  // ---------------------------------------------------------------- phone UI state
  let draft = { to: null, giveMoney: 0, wantMoney: 0, giveProps: [], wantProps: [] };
  const ui = { tab: 'play', lastTurnKey: '', cell: null };
  let last = null;
  function resetDraft() { draft = { to: null, giveMoney: 0, wantMoney: 0, giveProps: [], wantProps: [] }; }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-mo-tab]');
    if (t && last) { ui.tab = t.dataset.moTab; phone(last.el, last.v, last.api); return; }
    const c = e.target.closest('[data-mo-cell]');
    if (c && last) { ui.cell = Number(c.dataset.moCell); phone(last.el, last.v, last.api); return; }
    const b = e.target.closest('[data-draft]');
    if (!b || !last) return;
    const d = b.dataset.draft;
    const step = (k, n) => { draft[k] = Math.max(0, draft[k] + n); };
    if (d === 'gm+') step('giveMoney', 50);
    else if (d === 'gm++') step('giveMoney', 250);
    else if (d === 'gm-') step('giveMoney', -50);
    else if (d === 'wm+') step('wantMoney', 50);
    else if (d === 'wm++') step('wantMoney', 250);
    else if (d === 'wm-') step('wantMoney', -50);
    else if (d.indexOf('to:') === 0) { draft.to = d.slice(3); draft.wantProps = []; draft.wantMoney = 0; }
    else if (d.indexOf('give:') === 0) {
      const i = Number(d.slice(5));
      draft.giveProps = draft.giveProps.includes(i) ? draft.giveProps.filter((x) => x !== i) : draft.giveProps.concat([i]);
    } else if (d.indexOf('want:') === 0) {
      const i = Number(d.slice(5));
      draft.wantProps = draft.wantProps.includes(i) ? draft.wantProps.filter((x) => x !== i) : draft.wantProps.concat([i]);
    } else if (d === 'clear') resetDraft();
    phone(last.el, last.v, last.api);
  });

  // Classic community chest: one original spot-ink drawing shared by the
  // inline card/SVG and the painted tile, deck texture and WebGL camera.
  const classicChestLayers = [
    // One dark outline, one warm lid, one face, and a brass clasp. No shine or loose detail.
    ['#272721', 'M5 17C5 9 11 5 19 5H29C37 5 43 9 43 17V29C43 31.8 41 34 38 34H10C7 34 5 31.8 5 29Z'],
    ['#bc8454', 'M8 16C8.8 10.9 13.2 8 19.5 8H28.5C34.8 8 39.2 10.9 40 16Z'],
    ['#936245', 'M8 19H40V29C40 30.1 39.1 31 38 31H10C8.9 31 8 30.1 8 29Z'],
    ['#272721', 'M19 16H29V25Q29 27 27 27H21Q19 27 19 25Z'],
    ['#edc66a', 'M21.5 18.5H26.5V24.5H21.5Z'],
  ];
  function chestIcon() {
    return '<svg viewBox="0 0 48 36" class="mo-svg mo-classic-chest" aria-hidden="true">' +
      classicChestLayers.map(([ink,d]) => '<path fill="' + ink + '" d="' + d + '"/>').join('') + '</svg>';
  }

  // ---------------------------------------------------------------- icons (simple inline SVG)
  const ICON = {
    flag: '<svg viewBox="0 0 40 32" class="mo-svg"><ellipse cx="20" cy="28" rx="15" ry="3.2" fill="#3c9a3f" stroke="currentColor" stroke-width="1.5"/><path d="M14 28V3" stroke="currentColor" stroke-width="2.2"/><path d="M15 3l15 5-15 5z" fill="#ed1b24" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="23" cy="26" r="2.3" fill="#fff" stroke="currentColor" stroke-width="1.2"/></svg>',
    train: '<svg viewBox="0 0 40 28" class="mo-svg"><path d="M4 22h28l4-6h-6V8h4V4H12v4h3v8H8l-4 6z" fill="currentColor"/><circle cx="10" cy="24" r="3.4" fill="currentColor"/><circle cx="20" cy="24" r="3.4" fill="currentColor"/><circle cx="30" cy="24" r="3.4" fill="currentColor"/><rect x="18" y="10" width="7" height="5" rx="1" fill="#fff" opacity=".85"/></svg>',
    bulb: '<svg viewBox="0 0 32 32" class="mo-svg"><path d="M16 3a9 9 0 0 0-5 16.5V23h10v-3.5A9 9 0 0 0 16 3z" fill="#fef200" stroke="currentColor" stroke-width="2"/><rect x="11.5" y="24.5" width="9" height="2.6" rx="1" fill="currentColor"/><rect x="12.5" y="28" width="7" height="2.2" rx="1" fill="currentColor"/></svg>',
    tap: '<svg viewBox="0 0 32 32" class="mo-svg"><path d="M4 10h14a6 6 0 0 1 6 6v3h-6v-3H4z" fill="currentColor"/><rect x="9" y="5" width="4" height="5" fill="currentColor"/><rect x="5" y="3" width="12" height="3" rx="1.5" fill="currentColor"/><path d="M21 22c0 2-1.5 3.5-1.5 5a1.5 1.5 0 0 0 3 0c0-1.5-1.5-3-1.5-5z" fill="#0072bb"/></svg>',
    ring: '<svg viewBox="0 0 32 32" class="mo-svg"><circle cx="16" cy="20" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M11 9l5-5 5 5-5 4z" fill="#aae0fa" stroke="currentColor" stroke-width="1.5"/></svg>',
    car: '<svg viewBox="0 0 44 26" class="mo-svg"><path d="M4 18v-5l5-1 5-6h14l6 6 6 1v5z" fill="#ed1b24" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="19" r="4" fill="currentColor"/><circle cx="33" cy="19" r="4" fill="currentColor"/><path d="M16 8h5v4h-8zM24 8h4l3 4h-7z" fill="#aae0fa"/></svg>',
    cop: '<svg viewBox="0 0 32 32" class="mo-svg"><path d="M6 11l10-6 10 6-2 3H8z" fill="#0b2f6b" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="19" r="7" fill="#f3c9a1" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="8.5" r="1.6" fill="#f2c14e"/><path d="M12 29h8l2 3H10z" fill="#0b2f6b"/></svg>',
    tent: '<svg viewBox="0 0 40 30" class="mo-svg"><path d="M3 27 L20 4 L37 27 Z" fill="#e0782f" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M20 4 L14 27 H26 Z" fill="#5a3416" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M1 27.5h38" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    mug: '<svg viewBox="0 0 36 32" class="mo-svg"><path d="M6 8h18v18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#c98a2b" stroke="currentColor" stroke-width="1.6"/><path d="M24 12h4a4 4 0 0 1 0 8h-4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M5 9c0-4 4-6 7-4 2-3 7-3 9 0 3-1 5 1 4 4z" fill="#fff8e6" stroke="currentColor" stroke-width="1.4"/><path d="M11 13v11M16 13v11" stroke="#fff3" stroke-width="1.6"/></svg>',
    ship: '<svg viewBox="0 0 44 28" class="mo-svg"><path d="M3 16 L18 9 L36 9 L41 14 L36 19 L18 19 Z" fill="#c9ced8" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M18 9 L22 3 H30 L28 9 M18 19 L22 25 H30 L28 19" fill="#9aa3b4" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="33" cy="14" r="2.2" fill="#56b6f0" stroke="currentColor" stroke-width="1"/><path d="M1 13h4M1 16h3M1 19h4" stroke="#ff9a3c" stroke-width="1.8" stroke-linecap="round"/></svg>',
    arrow: '<svg viewBox="0 0 60 24" class="mo-svg"><path d="M2 12L20 2v6h38v8H20v6z" fill="#ed1b24" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  };

  // Logo (Dec 2026 set): GO corner. The GO space with color bars and the big red arrow.
  // Fills the hub tile like the original six: 200x125 viewBox, no frame, lettering as paths.
  let menuArtId = 0;
  function art() {
    const clipId = 'mo-menu-clip-' + (++menuArtId);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 125" role="img" aria-label="Monopoly"><defs><clipPath id="' + clipId + '"><rect x="8" y="8" width="184" height="110" rx="12"/></clipPath></defs><rect x="8" y="8" width="184" height="110" rx="12" fill="#cde6d0"/><g clip-path="url(#' + clipId + ')"><rect x="8.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="8.00" y="30" width="23.00" height="8" fill="#ed1b24" stroke="#1b1b1b" stroke-width="1.6"/><rect x="31.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="31.00" y="30" width="23.00" height="8" fill="#fef200" stroke="#1b1b1b" stroke-width="1.6"/><rect x="54.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="54.00" y="30" width="23.00" height="8" fill="#1fb25a" stroke="#1b1b1b" stroke-width="1.6"/><rect x="77.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="77.00" y="30" width="23.00" height="8" fill="#0072bb" stroke="#1b1b1b" stroke-width="1.6"/><rect x="100.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="100.00" y="30" width="23.00" height="8" fill="#955436" stroke="#1b1b1b" stroke-width="1.6"/><rect x="123.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="123.00" y="30" width="23.00" height="8" fill="#aae0fa" stroke="#1b1b1b" stroke-width="1.6"/><rect x="146.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="146.00" y="30" width="23.00" height="8" fill="#d93a96" stroke="#1b1b1b" stroke-width="1.6"/><rect x="169.00" y="8" width="23.00" height="30" fill="#e3f1e4" stroke="#1b1b1b" stroke-width="1.6"/><rect x="169.00" y="30" width="23.00" height="8" fill="#f7941d" stroke="#1b1b1b" stroke-width="1.6"/></g><rect x="8" y="8" width="184" height="110" rx="12" fill="none" stroke="#1b1b1b" stroke-width="3"/><path d="M36 30 l4 -5 l4 5 v5 h-8 z" fill="#1fb25a" stroke="#1b1b1b" stroke-width="1"/><path d="M45.5 30 l4 -5 l4 5 v5 h-8 z" fill="#1fb25a" stroke="#1b1b1b" stroke-width="1"/><path d="M151 30 l6 -6 l6 6 v5 h-12 z" fill="#ed1b24" stroke="#1b1b1b" stroke-width="1"/><path d="M82.76 92.63C93.65 92.63 100.90 85.96 100.90 75.73V70.06H83.08V77.89H90.20C90.09 81.05 87.61 83.14 83.16 83.14C77.49 83.14 74.53 79.37 74.53 72.38C74.53 65.39 77.43 61.57 83.00 61.57C86.77 61.57 88.88 63.33 89.43 66.26H100.61C99.90 57.72 92.12 52.08 82.55 52.08C71.82 52.08 63.46 59.25 63.46 72.38C63.46 84.80 71.05 92.63 82.76 92.63ZM121.44 92.63C132.12 92.63 140.53 85.48 140.53 72.38C140.53 59.25 132.12 52.08 121.44 52.08C110.71 52.08 102.35 59.25 102.35 72.38C102.35 85.40 110.71 92.63 121.44 92.63ZM121.44 83.14C116.30 83.14 113.43 79.15 113.43 72.38C113.43 65.58 116.30 61.57 121.44 61.57C126.61 61.57 129.46 65.58 129.46 72.38C129.46 79.15 126.61 83.14 121.44 83.14Z" fill="#1b1b1b" opacity=".3" transform="translate(0 3)"/><path d="M82.76 92.63C93.65 92.63 100.90 85.96 100.90 75.73V70.06H83.08V77.89H90.20C90.09 81.05 87.61 83.14 83.16 83.14C77.49 83.14 74.53 79.37 74.53 72.38C74.53 65.39 77.43 61.57 83.00 61.57C86.77 61.57 88.88 63.33 89.43 66.26H100.61C99.90 57.72 92.12 52.08 82.55 52.08C71.82 52.08 63.46 59.25 63.46 72.38C63.46 84.80 71.05 92.63 82.76 92.63ZM121.44 92.63C132.12 92.63 140.53 85.48 140.53 72.38C140.53 59.25 132.12 52.08 121.44 52.08C110.71 52.08 102.35 59.25 102.35 72.38C102.35 85.40 110.71 92.63 121.44 92.63ZM121.44 83.14C116.30 83.14 113.43 79.15 113.43 72.38C113.43 65.58 116.30 61.57 121.44 61.57C126.61 61.57 129.46 65.58 129.46 72.38C129.46 79.15 126.61 83.14 121.44 83.14Z" fill="#ed1b24"/><path d="M34 104 L52 94 V100 H166 V108 H52 V114 Z" fill="#ed1b24" stroke="#1b1b1b" stroke-width="2.4" stroke-linejoin="round"/><path d="M172 57 Q173.26 62.74 179 64 Q173.26 65.26 172 71 Q170.74 65.26 165 64 Q170.74 62.74 172 57Z" fill="#f2c14e"/><path d="M28 57 Q28.9 61.1 33 62 Q28.9 62.9 28 67 Q27.1 62.9 23 62 Q27.1 61.1 28 57Z" fill="#f2c14e"/></svg>';
  }

  // ---------------------------------------------------------------- board geometry
  // Board cell position on the 11x11 grid (1-based). 0 = GO, bottom-right,
  // then left along the bottom and up the left side, like the real board.
  function cellPos(i) {
    if (i <= 10) return { r: 11, c: 11 - i };
    if (i <= 20) return { r: 21 - i, c: 1 };
    if (i <= 30) return { r: 1, c: i - 19 };
    return { r: i - 29, c: 11 };
  }
  const sideOf = (i) => (i % 10 === 0 ? 'corner' : i < 10 ? 'b' : i < 20 ? 'l' : i < 30 ? 't' : 'r');
  // Cell sizes in --u (board = 56.25u square: 9 cells + two 1.45x corners).
  const CELL_W = 56.25 / 11.9;
  const CELL_D = CELL_W * 1.45;
  const BAR = CELL_W * 0.26;
  // Local flat editions print their sideways text onto the shared board image;
  // live tokens and rent overlays use the same upright positions as Classic.
  const themedSides = () => !!(THEME && THEME.id !== 'classic' && !localFlatBoard());

  // Board name layout. Every cell of one kind (across or side, with or
  // without an icon) uses the same letter size, like the printed board, so
  // the names look even. Only a name that can not fit at that size gets a
  // smaller one. Lines are set here (not by the browser) so a long word can
  // break with a hyphen near its middle (MEDITER-RANEAN) instead of
  // shrinking the whole board. Widths are Barlow Condensed bold caps, in em.
  function capW(ch) {
    if (ch === ' ') return 0.2;
    if ('MW'.indexOf(ch) >= 0) return 0.72;
    if ('I1'.indexOf(ch) >= 0) return 0.27;
    if ('J.,\'’:'.indexOf(ch) >= 0) return 0.26;
    if (ch === '-') return 0.32;
    if (ch === '&') return 0.6;
    if ('OQCDGHNU'.indexOf(ch) >= 0) return 0.55;
    return 0.5;
  }
  const textW = (str) => { let w = 0; for (const ch of String(str).toUpperCase()) w += capW(ch) + 0.02; return w; };
  // Break one word that is too long into two pieces, as near its middle as
  // fits, never leaving fewer than 3 letters on a side.
  function splitWord(word, maxEm) {
    const n = word.length;
    if (n < 7) return null;
    const ks = [];
    for (let k = 3; k <= n - 3; k++) ks.push(k);
    ks.sort((a, b) => Math.abs(a - n / 2) - Math.abs(b - n / 2) || b - a);
    for (const k of ks) {
      const a = word.slice(0, k) + '-', b = word.slice(k);
      if (textW(a) <= maxEm && textW(b) <= maxEm) return [a, b];
    }
    return null;
  }
  // Lines for name at size fs (in --u) in availU width, or null if it needs
  // more than maxLines lines (or a word does not fit and hyph is off).
  function wrapLines(name, availU, maxLines, fs, hyph) {
    const maxEm = availU / fs;
    const pieces = [];
    for (const w of String(name).split(' ')) {
      if (textW(w) <= maxEm) { pieces.push({ t: w, glue: true }); continue; }
      const sp = hyph ? splitWord(w, maxEm) : null;
      if (!sp) return null;
      pieces.push({ t: sp[0], glue: true }, { t: sp[1], glue: false });
    }
    const lines = [];
    pieces.forEach((pc, i) => {
      const prev = lines.length ? lines[lines.length - 1] : null;
      const joined = prev !== null && pieces[i - 1] && pieces[i - 1].t.slice(-1) !== '-' ? prev + ' ' + pc.t : null;
      if (joined !== null && textW(joined) <= maxEm) lines[lines.length - 1] = joined;
      else lines.push(pc.t);
    });
    return lines.length <= maxLines ? lines : null;
  }
  // Biggest size (base down to min) that fits, without hyphens if it can.
  function bestFit(name, availU, maxLines, base, min) {
    let plain = null;
    for (let fs = base; fs >= min - 1e-9; fs -= 0.02) {
      const l = wrapLines(name, availU, maxLines, fs, false);
      if (l) { plain = { fs, lines: l }; break; }
    }
    // A hyphen is worth it only when it keeps the letters clearly bigger.
    if (plain && plain.fs >= base * 0.86) return plain;
    for (let fs = base; fs >= min - 1e-9; fs -= 0.02) {
      const l = wrapLines(name, availU, maxLines, fs, true);
      if (l) return plain && plain.fs >= fs - 0.06 ? plain : { fs, lines: l };
    }
    return plain || { fs: min, lines: [String(name)] };
  }
  // Name rules per kind of cell: [lines, biggest size, smallest size].
  const NAME_RULE = {
    a: [3, 0.74, 0.5], ai: [2, 0.66, 0.46], s: [3, 0.66, 0.46], si: [3, 0.6, 0.42],
    r: [3, 0.74, 0.48], ri: [3, 0.66, 0.44]
  };
  const nameAvail = (kind) => (kind === 'a' || kind === 'ai' || kind === 'r' || kind === 'ri' ? CELL_W - 0.55 : kind === 's' ? CELL_D - BAR - 0.95 : CELL_D - 0.95 - 2.35);
  let layoutKey = '', layout = {};
  function nameLayout(v) {
    const key = (themedSides() ? 'turned:' : 'flat:') + v.board.map((sp) => sp.name).join('|');
    if (key === layoutKey) return layout;
    const fits = {}, byKind = {};
    v.board.forEach((sp) => {
      const side = sideOf(sp.i);
      if (side === 'corner') return;
      const turned = themedSides() && (side === 'l' || side === 'r');
      const kind = turned ? (cellIcon(sp) ? 'ri' : 'r') : (side === 'b' || side === 't' ? 'a' : 's') + (cellIcon(sp) ? 'i' : '');
      const r = NAME_RULE[kind];
      fits[sp.i] = { kind, fit: bestFit(boardName(sp), nameAvail(kind), r[0], r[1], r[2]) };
      (byKind[kind] = byKind[kind] || []).push(fits[sp.i].fit.fs);
    });
    // One size per kind: the smallest fit, but never below 88% of the
    // middle one, so a single long name can not shrink all the rest.
    const size = {};
    Object.keys(byKind).forEach((k) => {
      const list = byKind[k].slice().sort((a, b) => a - b);
      const mid = list[Math.floor(list.length / 2)];
      size[k] = Math.max(list[0], mid * 0.88);
    });
    layout = {};
    Object.keys(fits).forEach((i) => {
      const f = fits[i];
      const r = NAME_RULE[f.kind];
      const fs = Math.min(size[f.kind], f.fit.fs);
      const lines = wrapLines(boardName(v.board[i]), nameAvail(f.kind), r[0], fs, true) || f.fit.lines;
      layout[i] = { fs, lines };
    });
    layoutKey = key;
    return layout;
  }

  // ---------------------------------------------------------------- shared bits
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function dieHtml(n, k) {
    const on = PIPS[n] || [];
    let cells = '';
    for (let i = 0; i < 9; i++) cells += '<i class="' + (on.indexOf(i) >= 0 ? 'on' : '') + '"></i>';
    return '<span class="mo-die' + (n ? '' : ' empty') + '"' + (k ? ' id="' + k + '"' : '') + '>' + cells + '</span>';
  }
  // A new roll gets new element ids, so the tumble plays once per roll. rollFaces()
  // then flicks through a few random faces before it settles on the real one.
  function diceHtml(v, extra) {
    if (!v.dice) return '<div class="mo-dice dim' + (extra ? ' ' + extra : '') + '">' + dieHtml(0) + dieHtml(0) + '</div>';
    const k = 'mo-d' + (extra || '') + '-' + v.diceSeq;
    const dbl = v.dice.a === v.dice.b;
    return '<div class="mo-dice' + (dbl ? ' dbl' : '') + (extra ? ' ' + extra : '') + '">' + dieHtml(v.dice.a, k + 'a') + dieHtml(v.dice.b, k + 'b') +
      '<span class="mo-total" id="' + k + 't">' + (v.dice.a + v.dice.b) + (dbl ? '<em>Doubles!</em>' : '') + '</span></div>';
  }
  function rollFaces(el) {
    if (!el || !el.querySelectorAll || still()) return;
    el.querySelectorAll('.mo-die[id]').forEach((d) => {
      if (d.__rolled) return;
      d.__rolled = true;
      const pips = Array.prototype.slice.call(d.querySelectorAll('i'));
      const final = pips.map((x) => x.classList.contains('on'));
      let n = 0;
      const show = (f) => pips.forEach((x, i) => x.classList.toggle('on', f(i)));
      const iv = setInterval(() => {
        if (++n > 6 || !d.isConnected) { clearInterval(iv); show((i) => final[i]); return; }
        const face = PIPS[1 + Math.floor(Math.random() * 6)];
        show((i) => face.indexOf(i) >= 0);
      }, 70);
    });
  }
  function cardHtml(c, extra) {
    if (!c) return '';
    const chance = c.deck === 'chance';
    return '<div class="mo-card ' + (chance ? 'chance' : 'chest') + (extra ? ' ' + extra : '') + '">' +
      '<div class="mo-cardtop">' + (chance ? '<span class="mo-q">?</span> ' + esc(deckName('chance')) : editionIcon('chest', chestIcon()) + ' ' + esc(deckName('chest'))) + '</div>' +
      '<div class="mo-cardtxt">' + tx(c.text) + '</div></div>';
  }
  // Title deed card (TV centre, phone buy prompt).
  function deedHtml(sp, extra) {
    let rows = '';
    const mort = '<div class="mo-dfoot"><span>Mortgage value</span><b>' + money(Math.floor(sp.price / 2)) + '</b></div>';
    if (sp.type === 'property' && sp.rent) {
      rows = '<div class="mo-dr top"><span>Rent</span><b>' + money(sp.rent[0]) + '</b></div>' +
        '<div class="mo-dr"><span>With colour set</span><b>' + money(sp.rent[0] * 2) + '</b></div>' +
        [1, 2, 3, 4].map((h) => '<div class="mo-dr"><span>With ' + h + ' house' + (h > 1 ? 's' : '') + '</span><b>' + money(sp.rent[h]) + '</b></div>').join('') +
        '<div class="mo-dr"><span>With hotel</span><b>' + money(sp.rent[5]) + '</b></div>' +
        '<div class="mo-dfoot"><span>Houses cost</span><b>' + money(sp.houseCost) + ' each</b></div>' + mort;
    } else if (sp.type === 'station') {
      rows = [[1, 25], [2, 50], [3, 100], [4, 200]].map(([n, r]) => '<div class="mo-dr' + (n === 1 ? ' top' : '') + '"><span>' + (n === 1 ? 'Rent' : 'If ' + n + ' ' + stationWord() + ' are owned') + '</span><b>' + money(r) + '</b></div>').join('') + mort;
    } else if (sp.type === 'utility') {
      rows = '<p class="mo-dutil">If one utility is owned, rent is <b>4×</b> the dice roll.</p><p class="mo-dutil">If both are owned, rent is <b>10×</b> the dice roll.</p>' + mort;
    }
    const head = sp.type === 'property'
      ? '<div class="mo-dhead" style="--gc:' + colorHex(sp.color) + '"><span class="mo-dk">Title deed</span><span class="mo-dn">' + esc(sp.name) + '</span></div>'
      : '<div class="mo-dhead plain"><span class="mo-dic">' + (sp.type === 'station' ? ICON.train : sp.i === 12 ? ICON.bulb : ICON.tap) + '</span><span class="mo-dn">' + esc(sp.name) + '</span></div>';
    const light = sp.color === 'lightblue' || sp.color === 'yellow' || sp.color === 'orange';
    return '<div class="mo-deed' + (sp.type === 'property' && !light ? ' dark' : '') + (sp.mortgaged ? ' mortgaged' : '') + (extra ? ' ' + extra : '') + '">' + head +
      '<div class="mo-dbody">' + rows + '</div>' + (sp.mortgaged ? '<div class="mo-mstamp">Mortgaged</div>' : '') + '</div>';
  }
  function houseIcons(n) {
    if (!n) return '';
    if (n >= 5) return '<span class="mo-hs"><i class="hotel"></i></span>';
    return '<span class="mo-hs">' + '<i></i>'.repeat(n) + '</span>';
  }
  // The token that just moved gets a fresh id so its landing hop plays once.
  function tokenHtml(t, v) {
    const arrived = v.lastMove && v.lastMove.pid === t.id && v.lastMove.legs && v.lastMove.legs.length;
    const hidden = walk.active && walk.active.pid === t.id;
    return '<span class="mo-tk' + (t.id === v.current ? ' cur' : '') + (hidden ? ' hide' : '') + '" style="--c:' + t.color + '"' + (arrived ? ' id="mo-tk-' + t.id + '-' + v.lastMove.seq + '"' : '') + '>' + esc(t.piece || t.emoji || '●') + '</span>';
  }

  // ---------------------------------------------------------------- token walk (TV)
  // The server keeps every move of the turn as legs (walk forward, back, jump to jail).
  // A walker token steps along them cell by cell, then the real token shows at the end.
  // Motion is the host's Monopoly setting (full, quick, off), not the device's reduce-motion
  // switch: a TV or laptop with animations turned off still shows pieces walking unless the host
  // picks Off. body[data-motion] lets the CSS follow it.
  let MOTION = 'full';
  function setMotion(v) {
    MOTION = v && (v.motion === 'quick' || v.motion === 'off') ? v.motion : v && v.walk === 'fast' ? 'quick' : 'full';
    if (typeof document !== 'undefined' && document.body && document.body.dataset) document.body.dataset.motion = MOTION;
  }
  const still = () => MOTION === 'off';
  const walk = { seen: null, active: null };
  function cellCentre(i) {
    const p = cellPos(i);
    const c = (n) => ((n === 1 ? 0.725 : n === 11 ? 11.175 : 1.45 + (n - 2) + 0.5) / 11.9) * 100;
    return { x: c(p.c), y: c(p.r) };
  }
  function walkPlan(lm, fast) {
    const stops = [];
    lm.legs.forEach((leg) => {
      if (leg.kind === 'jump') { stops.push({ i: leg.to, jump: true }); return; }
      const dir = leg.kind === 'back' ? -1 : 1;
      let i = leg.from, guard = 0;
      while (i !== leg.to && guard++ < 40) { i = (i + dir + 40) % 40; stops.push({ i, back: dir < 0 }); }
    });
    const steps = stops.filter((x) => !x.jump).length;
    const per = !steps ? 0 : fast ? Math.max(55, Math.min(100, 1100 / steps)) : Math.max(95, Math.min(190, 2300 / steps));
    let t = 0;
    const times = stops.map((x) => { t += x.jump ? (fast ? 420 : 700) : per; return t; });
    const goAt = stops.findIndex((x, k) => x.i === 0 && !x.back && !x.jump && k < stops.length);
    return { start: lm.legs[0].from, stops, times, total: t, goTime: goAt >= 0 ? times[goAt] : null };
  }
  function walkFrames(plan) {
    const tf = (lift, sc) => 'translate(-50%, -50%) translateY(' + lift + '%) scale(' + sc + ')';
    const at = (i) => cellCentre(i);
    const s0 = at(plan.start);
    const frames = [{ offset: 0, left: s0.x + '%', top: s0.y + '%', transform: tf(0, 1), easing: 'ease-out' }];
    let prev = s0, t0 = 0;
    plan.stops.forEach((st, k) => {
      const q = at(st.i), t1 = plan.times[k];
      frames.push({ offset: ((t0 + t1) / 2) / plan.total, left: ((prev.x + q.x) / 2) + '%', top: ((prev.y + q.y) / 2) + '%',
        transform: st.jump ? tf(-260, 1.6) : tf(-55, 1.15), easing: 'ease-in' });
      frames.push({ offset: t1 / plan.total, left: q.x + '%', top: q.y + '%', transform: tf(0, 1), easing: 'ease-out' });
      prev = q; t0 = t1;
    });
    frames[frames.length - 1].offset = 1;
    return frames;
  }
  function walkerHtml(v) {
    if (!walk.active) return '';
    const p = v.players.find((x) => x.id === walk.active.pid);
    if (!p) return '';
    const s0 = cellCentre(walk.active.plan.start);
    return '<span class="mo-walker" id="mo-walk-' + walk.active.seq + '" style="--c:' + p.color + ';left:' + s0.x + '%;top:' + s0.y + '%">' + esc(p.piece || p.emoji || '●') + '</span>';
  }
  function updateWalk(v, api) {
    const lm = v.lastMove;
    if (lm && lm.seq !== walk.seen) {
      const fresh = walk.seen !== null && !!api.prev;
      walk.seen = lm.seq;
      walk.active = fresh && !still() && lm.legs && lm.legs.length && (v.phase === 'play' || v.phase === 'over')
        ? { seq: lm.seq, pid: lm.pid, plan: walkPlan(lm, MOTION === 'quick'), t0: Date.now() } : null;
    }
    if (walk.active && Date.now() - walk.active.t0 > walk.active.plan.total + 600) walk.active = null;
  }
  function startWalk(el) {
    if (!walk.active || !el || !el.querySelector) return;
    const w = el.querySelector('#mo-walk-' + walk.active.seq);
    if (!w || w.__anim || !w.animate) return;
    const seq = walk.active.seq;
    w.__anim = w.animate(walkFrames(walk.active.plan), { duration: walk.active.plan.total, fill: 'forwards' });
    w.__anim.onfinish = () => {
      if (walk.active && walk.active.seq === seq) walk.active = null;
      w.style.display = 'none';
      el.querySelectorAll('.mo-tk.hide').forEach((n) => n.classList.remove('hide'));
    };
  }
  function miniDeed(sp) {
    const c = sp.type === 'property' ? colorHex(sp.color) : sp.type === 'station' ? '#1b1b1b' : '#7a8088';
    return '<span class="mo-mini' + (sp.mortgaged ? ' mort' : '') + '" style="--gc:' + c + '" title="' + esc(sp.name) + '">' +
      (sp.houses ? '<i>' + (sp.houses >= 5 ? 'H' : sp.houses) + '</i>' : '') + '</span>';
  }

  // ---------------------------------------------------------------- TV board
  // The local flat editions keep the full two-line deck name, even in the CSS fallback.
  const localFlatBoard = () => THEME?.id === 'hawley' || THEME?.id === 'fm';
  const boardName = (sp) => (sp.type === 'station' ? sp.name.replace(/ Railroad$/, ' RR') : sp.type === 'chest' && sp.name === 'Community Chest' && !localFlatBoard() ? 'Chest' : sp.name);
  // Optional edition spot artwork; mechanics and names are unchanged.
  const editionSymbols = {"starwars":["#6375a3",["M2 13l25-5 8 7-8 7-25-5 7-2z","M8 25h20M13 24V7l5-4 5 4v17m-8-8h6","M10 9l8-5 8 5v12l-8 5-8-5zm0 0 8 5 8-5m-8 5v12","M9 3h18v24H9zM18 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4m-3 12 3-6 3 6"]],"northpole":["#9e4e53",["M5 9h19v11H9l-4-8zm18 11h6l5-4M7 21q-4 6 2 6h18","M9 8h16v15H9zM25 12h4v7h-4M13 6l1-3m6 3 1-3","M7 10h22v16H7zM5 6h26v5H5zM18 6v20m-1-20-7-4m9 4 7-4","M18 3v24M7 8l22 14M7 22 29 8"]],"parks":["#557753",["M16 4v23m-9-18h20l5 4-5 4H7zm3 10h11l-4 4h-7","M4 24h28M13 22l3-5 3 5m-9-7q3-8 8 0 5-9 8 0M17 10l1-6","M6 16l12-10 12 10v11H6zm10 11v-8h5v8","M4 25V15l14-11 14 11v10H4m9 0v-9l5-4 5 4v9"]],"lotr":["#6a7956",["M3 24Q8 8 17 13t16-7M9 25l-3 2m12-12 3 4m4-11 2 4","M3 26l10-17 7 11 5-9 8 15z","M6 13h24v13H6zm0 0q12-14 24 0M15 14h6v4h-6z","M5 26V9h6v5h5V7h5v7h5V9h5v17z"]],"potter":["#8d72ac",["M3 19l29-12 1 2-27 14m2-4-6-6m9 5-3-7","M20 3 8 17h9l-2 10 13-15h-9z","M6 12h24l-4 13H10zm7 0 5-6 5 6","M6 25V9h24v16zM13 9v16m10-16v16M6 15h24"]],"world":["#648990",["M4 23h27M6 18h24l-2 5M10 8l5 9h10L19 8","M11 25l7-22 7 22M14 17h8m-6-6h4","M6 10h24l-12-6zm0 15h24M9 11v13m6-13v13m6-13v13m6-13v13","M8 25V6h20v19zm6-10h8m-8 4h8"]],"golf":["#639062",["M4 19h24l4 5H4zm4-1 3-10h12l4 11M9 25v2m18-2v2","M13 25V4l15 5-15 6m-3 12h17","M7 25h22L25 8H11zm6-17 5-4 5 4","M7 23q2-9 11-7t11 7-11 4-11-4z"]]};
  function editionIcon(key, original, square) {
    const shared=window.MO3D?.flatEmblem?.(THEME?.id, square ?? key);
    if(shared) return shared;
    const edition = editionSymbols[THEME && THEME.id];
    const p = edition && edition[1][['station','utility','chest','jail'].indexOf(key)];
    return p ? '<svg aria-hidden="true" class="mo-svg" viewBox="0 0 36 30"><path d="' + p + '" fill="none" stroke="' + edition[0] + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : original;
  }

  function cellIcon(sp) {
    if (sp.type === 'chance') return '<span class="mo-ic chance">?</span>';
    if (sp.type === 'chest') return '<span class="mo-ic">' + editionIcon('chest', chestIcon()) + '</span>';
    if (sp.type === 'station') return '<span class="mo-ic">' + editionIcon('station', ICON.train, sp.i) + '</span>';
    if (sp.type === 'utility') return '<span class="mo-ic">' + editionIcon('utility', sp.i === 12 ? ICON.bulb : ICON.tap, sp.i) + '</span>';
    if (sp.type === 'tax') return '<span class="mo-ic">' + (sp.i === 38 ? ICON.ring : '<span class="mo-tax">$</span>') + '</span>';
    return '';
  }
  // Edition side tiles face inward, matching their 3D print. The other rows
  // and the Classic print keep their existing layouts.
  function cellHtml(sp, v, ownerOf) {
    const pos = cellPos(sp.i);
    const side = sideOf(sp.i);
    const toks = sp.tokens || [];
    const style = 'grid-row:' + pos.r + ';grid-column:' + pos.c;
    if (side === 'corner') return cornerHtml(sp, v, style);
    const owner = sp.owner ? ownerOf(sp.owner) : null;
    const across = side === 'b' || side === 't';
    const turned = themedSides() && !across;
    const icon = cellIcon(sp);
    const isProp = sp.type === 'property';
    // Rotate an edition side tile's label, art and price together as one strip.
    // Keep the layout of the unrotated rows and Classic fallback intact.
    const lay = nameLayout(v)[sp.i] || { fs: 0.6, lines: [boardName(sp)] };
    const fs = lay.fs;
    const cls = 'mo-cell t-' + sp.type + ' s-' + side + (icon ? ' has-ic' : '') + (toks.length ? ' has-tok' : '') + (toks.length > 2 ? ' many' : '') + (toks.length > 6 ? ' lots' : '') + (lay.lines.length > 2 ? ' ln3' : '') +
      (sp.mortgaged ? ' mort' : '') + (owner ? ' owned' : '') + (v.lastMove && v.lastMove.to === sp.i ? ' landed' : '');
    // One price line only: unowned shows the price, owned shows what it charges now.
    let price = '';
    if (sp.tax) price = 'Pay ' + money(sp.tax);
    else if (owner && sp.mortgaged) price = 'Mortgaged';
    else if (owner && sp.type === 'utility') price = 'Rent 4×/10×';
    else if (owner && sp.rentNow !== null && sp.rentNow !== undefined) price = 'Rent ' + money(sp.rentNow);
    else if (sp.price) price = money(sp.price);
    const bar = isProp ? '<span class="mo-bar" style="--gc:' + colorHex(sp.color) + '">' + houseIcons(sp.houses) + '</span>' : '';
    const toksHtml = toks.length ? '<span class="mo-toks">' + toks.map((t) => tokenHtml(t, v)).join('') + '</span>' : '';
    const own = owner ? '<span class="mo-own" style="--oc:' + owner.color + '"></span>' : '';
    const nm = '<span class="mo-nm" style="font-size:calc(var(--u) * ' + fs.toFixed(2) + ')">' + lay.lines.map(esc).join('<br>') + '</span>';
    const mark = isProp && window.MO3D?.flatEmblem?.(THEME?.id, sp.i, true);
    const propertyArt = mark ? '<span class="mo-parity-property">' + mark + '</span>' : '';
    const content = (across || turned ? nm + icon : icon + nm) + propertyArt +
      '<span class="mo-mid">' + toksHtml + '</span>' + (price ? '<span class="mo-pr">' + price + '</span>' : '');
    return '<div class="' + cls + '" style="' + style + '" title="' + esc(sp.name) + '">' + bar + '<span class="mo-cb">' +
      (turned ? '<span class="mo-side-print">' + content + '</span>' : content) + '</span>' + own + soldHtml(sp.i) + '</div>';
  }
  // A corner name as two lines: first word over the rest.
  function cornerWords(name, a, b) {
    const parts = String(name || '').split(' ');
    return parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : (name ? ['', name] : [a, b]);
  }
  // Corners: the picture sits low in the square and tokens get the top strip,
  // so nothing is ever cut off at the edge.
  function cornerHtml(sp, v, style) {
    const toks = sp.tokens || [];
    const tk = (list) => (list.length ? '<span class="mo-toks">' + list.map((t) => tokenHtml(t, v)).join('') + '</span>' : '');
    let inner = '';
    if (sp.type === 'go') {
      inner = tk(toks) + '<span class="mo-go-big">GO</span><span class="mo-go-txt">Collect ' + esc(cash(200)) + '</span><span class="mo-go-arrow">' + ICON.arrow + '</span>';
    } else if (sp.type === 'jail') {
      const inJail = toks.filter((t) => t.inJail);
      const visiting = toks.filter((t) => !t.inJail);
      const jIn = (THEME && THEME.jailIn) || 'In', jWord = (THEME && THEME.jailWord) || 'Jail';
      inner = '<span class="mo-jail"><span class="mo-jail-k">' + esc(jIn) + '</span><span class="mo-bars">' + tk(inJail) + '</span><span class="mo-jail-k">' + esc(jWord) + '</span></span>' +
        '<span class="mo-visit">Just visiting</span>' + (visiting.length ? '<span class="mo-visitors">' + tk(visiting) + '</span>' : '');
    } else if (sp.type === 'free') {
      const w = cornerWords(sp.name, 'Free', 'Parking');
      inner = tk(toks) + '<span class="mo-cn">' + esc(w[0]) + '</span><span class="mo-cic">' + editionIcon('park', (THEME && ICON[THEME.freeIcon]) || ICON.car) + '</span><span class="mo-cn">' + esc(w[1]) + '</span>';
    } else {
      const w = sp.name && /^go to /i.test(sp.name) ? ['Go to', sp.name.slice(6)] : ['Go to', 'Jail'];
      inner = tk(toks) + '<span class="mo-cn">' + esc(w[0]) + '</span><span class="mo-cic">' + editionIcon('jail', ICON.cop) + '</span><span class="mo-cn">' + esc(w[1]) + '</span>';
    }
    return '<div class="mo-cell mo-corner t-' + sp.type + (v.lastMove && v.lastMove.to === sp.i ? ' landed' : '') + '" style="' + style + '" title="' + esc(sp.name) + '">' + inner + '</div>';
  }

  // What buying this deed would mean for the set, for the buyer (you = phone wording).
  // How long until the walking token lands (ms). Anything that happens where it lands waits this long.
  const walkLeft = () => (walk.active ? Math.max(0, walk.active.plan.total - (Date.now() - walk.active.t0)) : 0);

  // ---------------------------------------------------------------- big moments (TV)
  // A banner across the board for the moments people should not miss: Go to Jail, bankrupt,
  // the jackpot, a doubles streak. It waits for the token to land, then plays once.
  const flash = { seen: 0, list: [] };
  const FLASH = {
    jail: (e) => /goes to /.test(e.text) || /three times/.test(e.text),
    bankrupt: (e) => /is bankrupt/.test(e.text),
    jackpot: () => true,
    sold: () => true,
    deal: () => true
  };
  function updateFlash(v, api) {
    const now = Date.now();
    flash.list = flash.list.filter((f) => f.until > now);
    const newest = lastLogId(v);
    if (!api.prev || !flash.seen) { flash.seen = newest; return; }
    if (newest === flash.seen) return;
    const fresh = (v.log || []).filter((e) => e.id > flash.seen);
    flash.seen = newest;
    if (still()) return;
    const hit = fresh.filter((e) => FLASH[e.kind] && FLASH[e.kind](e)).slice(-1)[0];
    if (!hit) return;
    const wait = walkLeft() + 150;
    const text = hit.kind === 'jail' ? (/three times/.test(hit.text) ? 'Three doubles! Off to ' + jw() + '!' : nameOf(v, v.lastMove && v.lastMove.pid) + ' goes to ' + jw() + '!')
      : hit.kind === 'bankrupt' ? hit.text.replace(/( is bankrupt) \(.*\)!$/, '$1!')
      : hit.kind === 'jackpot' ? 'JACKPOT!' : hit.kind === 'sold' ? 'SOLD!' : 'DEAL!';
    flash.list.push({ id: hit.id, kind: hit.kind, text, wait, until: now + wait + 2600 });
  }
  function nameOf(v, pid) { const p = v.players.find((x) => x.id === pid); return p ? p.name : 'Someone'; }
  function flashHtml() {
    if (still()) return '';
    return flash.list.map((f) => '<div class="mo-flash k-' + f.kind + '" id="mo-fl-' + f.id + '" style="--wd:' + Math.round(f.wait) + 'ms"><span>' + tx(f.text) + '</span></div>').join('');
  }
  // SOLD stamps: a deed that just got an owner gets a stamp in the owner's colour, once.
  const sold = {};
  let soldK = 0;
  function updateSold(v, api) {
    const now = Date.now();
    Object.keys(sold).forEach((k) => { if (sold[k].until < now) delete sold[k]; });
    const pb = api.prev && api.prev.board;
    if (!pb || still()) return;
    v.board.forEach((sp) => {
      const was = pb[sp.i];
      if (!was || !sp.owner || sp.owner === was.owner) return;
      const o = v.players.find((p) => p.id === sp.owner);
      const wait = walkLeft();
      sold[sp.i] = { k: ++soldK, color: o ? o.color : '#c3121b', wait, until: now + wait + 2200 };
    });
  }
  function soldHtml(i) {
    const s = sold[i];
    return s ? '<span class="mo-sold" id="mo-sold-' + s.k + '" style="--oc:' + s.color + ';--wd:' + Math.round(s.wait) + 'ms">Sold</span>' : '';
  }
  // Cash on the move: bills fly between the player rows (rent, payouts) or to and from the bank
  // (the middle of the board) once the token lands. Plain transforms, a handful at a time.
  function flyCash(el, v, prev) {
    if (still() || !prev || !el || !el.querySelector || !document.body.animate || prev.phase !== 'play') return;
    const before = {};
    prev.players.forEach((p) => { before[p.id] = p.money; });
    const d = v.players.map((p) => ({ id: p.id, d: before[p.id] === undefined ? 0 : p.money - before[p.id] })).filter((x) => x.d);
    if (!d.length || d.length > 8) return;
    const pays = d.filter((x) => x.d < 0), gets = d.filter((x) => x.d > 0);
    const routes = [];
    pays.forEach((a) => {
      const k = gets.findIndex((b) => b.d === -a.d);
      if (k >= 0) { routes.push([a.id, gets[k].id, -a.d]); gets.splice(k, 1); }
      else if (pays.length === 1 && gets.length > 1 && gets.every((b) => b.d === gets[0].d)) { gets.splice(0).forEach((b) => routes.push([a.id, b.id, b.d])); }
      else routes.push([a.id, 'bank', -a.d]);
    });
    gets.forEach((b) => {
      const fromPays = pays.length > 1 && pays.every((a) => -a.d === pays[0].d) && b.d === -pays.reduce((t, a) => t + a.d, 0);
      if (fromPays) { routes.splice(0, routes.length); pays.forEach((a) => routes.push([a.id, b.id, -a.d])); } else routes.push(['bank', b.id, b.d]);
    });
    const box = (id) => (id === 'bank' ? el.querySelector('.mo-center, .mo3d-host') : el.querySelector('.mo-pc[data-pid="' + id + '"] .mo-cash'));
    const wait = walkLeft() + (MOTION === 'quick' ? 150 : 350);
    routes.slice(0, 6).forEach((r, ri) => {
      const a = box(r[0]), b = box(r[1]);
      if (!a || !b) return;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const x0 = ra.left + ra.width / 2, y0 = ra.top + ra.height / 2, x1 = rb.left + rb.width / 2, y1 = rb.top + rb.height / 2;
      const n = r[2] >= 500 ? 4 : r[2] >= 150 ? 3 : 2;
      const dur = MOTION === 'quick' ? 650 : 950;
      for (let k = 0; k < n; k++) {
        const bill = document.createElement('span');
        bill.className = 'mo-flybill';
        if (k === n - 1) bill.textContent = money(r[2]);
        bill.style.left = x0 + 'px'; bill.style.top = y0 + 'px';
        document.body.appendChild(bill);
        const lift = -Math.max(40, Math.abs(x1 - x0) * 0.25) - k * 6;
        const an = bill.animate([
          { transform: 'translate(-50%,-50%) scale(.6) rotate(-8deg)', opacity: 0 },
          { transform: 'translate(calc(-50% + ' + ((x1 - x0) / 2) + 'px), calc(-50% + ' + ((y1 - y0) / 2 + lift) + 'px)) scale(1.1) rotate(6deg)', opacity: 1, offset: 0.5 },
          { transform: 'translate(calc(-50% + ' + (x1 - x0) + 'px), calc(-50% + ' + (y1 - y0) + 'px)) scale(.8) rotate(0)', opacity: 0.2 }
        ], { duration: dur, delay: wait + ri * 260 + k * 110, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'both' });
        an.onfinish = () => bill.remove();
        an.oncancel = () => bill.remove();
      }
    });
  }

  function setNote(v, sp, pid, you) {
    const grp = v.board.filter((x) => groupKey(x) === groupKey(sp));
    const label = groupLabel(groupKey(sp));
    const mine = grp.filter((x) => x.owner === pid).length;
    const others = {};
    grp.forEach((x) => { if (x.owner && x.owner !== pid) others[x.owner] = (others[x.owner] || 0) + 1; });
    const oid = Object.keys(others)[0];
    const owner = oid ? v.players.find((p) => p.id === oid) : null;
    if (mine + 1 === grp.length) return { cls: 'set', text: (you ? 'Completes your ' : 'Completes the ') + label + ' set!' };
    if (owner) return { cls: 'block', text: 'Blocks ' + owner.name + ' (' + others[oid] + ' of ' + grp.length + ' ' + label + ')' };
    if (mine) return { cls: '', text: (you ? 'You’d own ' : 'Makes ') + (mine + 1) + ' of ' + grp.length + ' ' + label };
    return { cls: '', text: 'First of ' + grp.length + ' ' + label };
  }

  // The focus card on the side sheet: one thing at a time, in priority order.
  // While the token is still walking, it waits until the token lands.
  // Auction clock: a bar that drains over the time left. Each bid makes a new
  // bar (new id), and its start is fixed the first time it is seen, so later
  // views of the same bid never make it jump.
  const AUCTION_MS = 15000;
  const auBars = {};
  function auctionBar(v) {
    const a = v.auction;
    const key = a.seq + '-' + a.bids;
    if (!auBars[key]) {
      const rem = Math.max(0, (a.endsAt || 0) - (v.now || Date.now()));
      auBars[key] = { rem, from: Math.min(100, Math.round(rem / AUCTION_MS * 100)) };
    }
    const b = auBars[key];
    return '<div class="mo-aubar"><i id="mo-aut-' + key + '" style="--rem:' + b.rem + 'ms;--from:' + b.from + '%"></i></div>';
  }
  function leaderOf(v) { return v.auction && v.auction.leader ? v.players.find((p) => p.id === v.auction.leader) : null; }
  function auctionStage(v) {
    const a = v.auction;
    const sp = v.board[a.idx];
    const lead = leaderOf(v);
    return '<div class="mo-stagecard mo-buystage mo-austage" id="mo-au-' + a.seq + '">' + deedHtml(sp, 'tv') +
      '<div class="mo-buyq"><div class="mo-sk">Auction</div>' +
      (lead ? '<div class="mo-aupill" id="mo-aup-' + a.seq + '-' + a.bids + '">' + money(a.high) + '</div><div class="mo-aulead">' + PG.avatar(lead) + '<b>' + esc(lead.name) + '</b> leads</div>'
        : '<div class="mo-aupill none">No bids yet</div><div class="mo-aulead">List price ' + money(sp.price) + '</div>') +
      auctionBar(v) +
      '<div class="mo-buywho">Bid on your phone</div></div></div>';
  }
  // Phone: the same auction, with bid buttons for anyone still in.
  function auctionPanel(v, api) {
    const a = v.auction;
    const me = v.me || {};
    const myId = api.me && api.me.id;
    const sp = v.board[a.idx];
    const lead = leaderOf(v);
    const c = sp.type === 'property' ? colorHex(sp.color) : sp.type === 'station' ? '#1b1b1b' : '#7a8088';
    let out = '<div class="mo-aucard" style="--gc:' + c + '"><div class="mo-auhead"><span class="mo-sk">Auction</span><b>' + esc(sp.name) + '</b><small>List price ' + money(sp.price) + '</small></div>' +
      '<div class="mo-autop">' + (lead ? '<span>Top bid</span><b>' + money(a.high) + '</b><span>' + (lead.id === myId ? 'You lead' : esc(lead.name) + ' leads') + '</span>' : '<span>No bids yet</span>') + '</div>' + auctionBar(v);
    if (me.bankrupt || a.out.indexOf(myId) >= 0) out += '<p class="mo-hint">You are out of this one. Watch the TV.</p>';
    else if (a.leader === myId) out += '<p class="mo-auyou">You have the top bid. It is yours if nobody beats it.</p>';
    else {
      const step = (n) => { const amt = a.high + n; return '<button class="btn btn-primary grow" data-act="bid" data-amount="' + amt + '"' + (amt > (me.money || 0) ? ' disabled' : '') + '>' + money(amt) + '</button>'; };
      out += '<div class="row mo-aubtns">' + step(10) + step(50) + step(100) + '</div>' +
        '<button class="btn btn-ghost btn-block" data-act="auctionPass">Drop out</button>';
    }
    out += '<p class="mo-aumoney">You have ' + money(me.money || 0) + '</p></div>';
    return out;
  }
  function focusHtml(v) {
    if (v.auction) return auctionStage(v);
    if (v.debt) {
      const who = v.players.find((p) => p.id === v.debt.pid);
      const have = who ? who.money : 0;
      const pct = Math.max(4, Math.min(100, Math.round(have / v.debt.amt * 100)));
      return '<div class="mo-stagecard mo-debtcard' + (walkLeft() ? ' after-walk' : '') + '" id="mo-debt-' + v.debt.seq + '" style="--wd:' + Math.round(walkLeft()) + 'ms">' +
        '<div class="mo-sk">Short on cash</div><div class="mo-debtline">' + (who ? PG.avatar(who) : '') + '<span><b>' + esc(who ? who.name : '') + '</b> owes <b>' + esc(v.debt.toName) + '</b> ' + money(v.debt.amt) + '</span></div>' +
        '<div class="mo-debtbar"><i style="width:' + pct + '%"></i><span>' + money(have) + ' of ' + money(v.debt.amt) + '</span></div>' +
        '<div class="mo-twait">Selling or mortgaging on their phone</div></div>';
    }
    const cur = v.players.find((p) => p.id === v.current);
    const tr = v.trade;
    const left = walk.active ? Math.max(0, walk.active.plan.total - (Date.now() - walk.active.t0)) : 0;
    const wait = left ? ' after-walk' : '';
    const waitStyle = left ? ' style="--wd:' + Math.round(left) + 'ms"' : '';
    if (tr) {
      const from = v.players.find((p) => p.id === tr.from);
      const to = v.players.find((p) => p.id === tr.to);
      const side = (props, cash) => '<div class="mo-tside">' + props.map((i) => '<span class="mo-tline">' + miniDeed(v.board[i]) + '<span>' + esc(v.board[i].name) + '</span></span>').join('') +
        (cash ? '<span class="mo-tline"><span class="mo-bill">' + money(cash) + '</span></span>' : '') + (!props.length && !cash ? '<span class="mo-tnone">Nothing</span>' : '') + '</div>';
      return '<div class="mo-stagecard mo-tradecard" id="mo-tr-' + tr.id + '"><div class="mo-sk">Trade offer</div>' +
        '<div class="mo-tgrid"><div class="mo-tcol"><div class="mo-twho">' + PG.avatar(from) + '<b>' + esc(from ? from.name : '') + '</b></div>' + side(tr.giveProps, tr.giveMoney) + '</div>' +
        '<div class="mo-tswap">⇄</div>' +
        '<div class="mo-tcol"><div class="mo-twho">' + PG.avatar(to) + '<b>' + esc(to ? to.name : '') + '</b></div>' + side(tr.wantProps, tr.wantMoney) + '</div></div>' +
        '<div class="mo-twait">Waiting for ' + esc(to ? to.name : 'them') + ' to accept or decline</div></div>';
    }
    if (v.pendingBuy !== null && v.pendingBuy !== undefined) {
      const sp = v.board[v.pendingBuy];
      const note = setNote(v, sp, v.current, false);
      return '<div class="mo-stagecard mo-buystage' + wait + '" id="mo-b-' + v.pendingBuy + '-' + lastLogId(v) + '"' + waitStyle + '>' + deedHtml(sp, 'tv') +
        '<div class="mo-buyq">' + (v.dice ? '<div class="mo-sk">Rolled ' + (v.dice.a + v.dice.b) + '</div>' : '') +
        '<div class="mo-buypill">Buy for ' + money(sp.price) + '</div><div class="mo-passpill">or pass</div>' +
        '<div class="mo-setnote ' + note.cls + '">' + tx(note.text) + '</div>' +
        '<div class="mo-buywho">' + esc(cur ? cur.name : '') + ' picks on their phone</div></div></div>';
    }
    if (v.lastCard) return '<div class="mo-stagecard' + wait + '" id="mo-c-' + v.cardSeq + '"' + waitStyle + '>' + cardHtml(v.lastCard, 'tv flip') + '</div>';
    const ev = (v.log || []).slice(-1)[0];
    return ev ? '<div class="mo-stagecard mo-evcard k-' + ev.kind + wait + '" id="mo-e-' + ev.id + '"' + waitStyle + '>' + tx(ev.text) + '</div>' : '';
  }

  // The board: cells round the edge; in the middle the logo on a diagonal like
  // the printed board, the two decks beside it (parallel to it), the dice at
  // its top end and the Free Parking pot at its bottom end when it is on.
  function boardHtml(v) {
    const byId = {};
    v.players.forEach((p) => { byId[p.id] = p; });
    const cells = v.board.map((sp) => cellHtml(sp, v, (id) => byId[id] || null)).join('');
    const hot = v.lastCard ? v.lastCard.deck : '';
    const deck = (k, inner) => '<div class="mo-deck ' + k + (hot === k ? ' hot' : '') + '"' + (hot === k ? ' id="mo-dk-' + v.cardSeq + '"' : '') + '>' + inner + '</div>';
    const pot = v.jackpot ? '<div class="mo-cpot"><small>Free Parking</small><b>' + money(v.pot) + '</b></div>' : '';
    const boardInk = window.MO3D?.flatBoardPrint?.(v.board, THEME);
    const print = !boardInk && window.MO3D?.flatPrint?.(THEME);
    const center = boardInk ? '<div class="mo-center mo-ink-center">' : print ? '<div class="mo-center mo-parity-print" style="background-image:url(' + print + ')">' : '<div class="mo-center">';
    const paper = (THEME && THEME.cell ? '--mo-cell:' + THEME.cell + ';' : '') + (THEME && THEME.center ? '--mo-mid:' + THEME.center + ';' : '');
    return '<div class="mo-board' + (boardInk ? ' mo-shared-print'+(window.MO3D.classicFlatChoice()==='far'?' mo-shared-upright':'') : THEME && THEME.id !== 'classic' ? ' mo-edition-upright' : '') + (THEME ? ' th-' + THEME.id : '') + '"' + (paper || boardInk ? ' style="' + paper + (boardInk?'background-image:url('+boardInk+');':'') + '"' : '') + '>' + cells +
      center + deck('chance', '<span class="mo-q">?</span><span>' + esc(deckName('chance')) + '</span>') +
      (v.dice ? '<div class="mo-cdice">' + diceHtml(v) + '</div>' : '') +
      '<div class="mo-logowrap"><div class="mo-logo"><span>MONOPOLY</span></div>' + (THEME && THEME.sub ? '<div class="mo-edition">' + esc(THEME.sub) + '</div>' : '') + '</div>' + pot +
      deck('chest', editionIcon('chest', chestIcon()) + '<span>' + esc(deckName('chest')) + '</span>') + '</div>' + walkerHtml(v) + flashHtml() + '</div>';
  }

  // Side sheet: one row per player. Money changes float a +/- tag once.
  const lastMoney = {};
  const moneyFx = {};
  let fxSeq = 0;
  function trackMoney(v) {
    v.players.forEach((p) => {
      if (lastMoney[p.id] !== undefined && lastMoney[p.id] !== p.money) moneyFx[p.id] = { d: p.money - lastMoney[p.id], k: ++fxSeq, wait: Math.round(walkLeft() + (still() ? 0 : 900)) };
      lastMoney[p.id] = p.money;
    });
  }
  function portfolio(v, p) {
    if (!p.props.length) return '<span class="mo-port empty">No deeds yet</span>';
    const by = {};
    p.props.forEach((i) => { const k = groupKey(v.board[i]); (by[k] = by[k] || []).push(i); });
    const total = (k) => v.board.filter((sp) => groupKey(sp) === k).length;
    return '<span class="mo-port">' + GROUP_ORDER.filter((k) => by[k]).map((k) =>
      '<span class="mo-pgroup' + (by[k].length === total(k) ? ' full' : '') + '">' + by[k].sort((a, b) => a - b).map((i) => miniDeed(v.board[i])).join('') + '</span>').join('') + '</span>';
  }
  function playerCard(v, p) {
    const fx = moneyFx[p.id];
    const isCur = p.id === v.current;
    const offline = v.away && v.away.pid === p.id;
    return '<div class="mo-pc' + (isCur ? ' cur' : '') + (p.bankrupt ? ' out' : '') + '" data-pid="' + esc(p.id) + '" style="--pc:' + p.color + '">' + PG.avatar(p) +
      '<span class="mo-pcname-row"><span class="mo-pcname">' + esc(p.name) + '</span>' + (p.piece ? '<span class="mo-piece" title="Token">' + esc(p.piece) + '</span>' : '') +
      (p.inJail ? '<span class="mo-badge jail">' + esc(jw()) + '</span>' : '') +
      (p.jailFree ? '<span class="mo-badge card" title="Get Out of Jail Free">Free card' + (p.jailFree > 1 ? ' ×' + p.jailFree : '') + '</span>' : '') +
      (p.rentHoliday ? '<span class="mo-badge hol">Rent holiday</span>' : '') + (offline ? '<span class="mo-badge off">Offline</span>' : '') +
      (p.bankrupt ? '<span class="mo-badge out">Bankrupt</span>' : '') + '</span>' +
      portfolio(v, p) +
      '<span class="mo-cash"><span class="mo-bill">' + money(p.money) + '</span>' +
      (fx ? '<span class="mo-delta ' + (fx.d > 0 ? 'up' : 'down') + '" id="mo-fx-' + fx.k + '" style="animation-delay:' + fx.wait + 'ms">' + (fx.d > 0 ? '+' : '') + money(fx.d) + '</span>' : '') + '</span></div>';
  }
  function roundText(v) { return 'Round ' + (v.round || 1) + (v.turnLimit ? ' of ' + v.turnLimit : ''); }
  // "Kris’s phone is offline. Safe moves start in about 25s." (the server checks every few seconds).
  function awayText(v, myId) {
    if (!v.away || v.away.pid === myId) return '';
    const p = v.players.find((x) => x.id === v.away.pid);
    if (!p) return '';
    const s = Math.max(0, Math.round(((v.away.autoAt || 0) - (v.now || Date.now())) / 1000));
    return esc(p.name) + '’s phone is offline. ' + (s > 5 ? 'Safe moves start in about ' + s + 's.' : 'Playing safe moves for them.');
  }

  // ---------------------------------------------------------------- TV
  // ---------------------------------------------------------------- the winning moment (TV)
  // When the game ends the board stays up until the last move has played out (the walk, the
  // bankruptcy banner). Then the winner's token gets a crown and the standings rise in from last
  // place to first, with money raining down. Pure CSS timing, so a slow TV only draws it once.
  const fin = { key: null, t0: 0, hold: 0, timer: null };
  function finKey(v) { return (v.winners || []).join(',') + '|' + v.turnCount + '|' + lastLogId(v); }
  function threeBusy() { return document.body.classList.contains('board-3d') && window.MO3D && window.MO3D.busyFor ? window.MO3D.busyFor() : 0; }
  function holding(el, v, api) {
    const key = finKey(v);
    if (fin.key !== key) {
      const fresh = !!(api.prev && api.prev.phase === 'play');
      fin.key = key; fin.t0 = Date.now();
      fin.hold = fresh ? (still() ? 900 : walkLeft() + 2600) : 0;
      fin.ready = !fresh;
      if (fin.timer) clearTimeout(fin.timer);
      if (fresh) {
        const go = () => {
          // The 3D board may still be playing the last move: wait for it, then a beat more.
          const busy = threeBusy();
          if (busy > 0.2 && Date.now() - fin.t0 < 12000) { fin.timer = setTimeout(go, busy * 1000 + 900); return; }
          fin.ready = true; fin.timer = null; fin.shown = Date.now();
          if (api.sfx && !still()) { api.sfx('drumroll'); setTimeout(() => api.sfx('cheer'), 1500); }
          // through the registered screen, so the 3D board is put back in after the redraw
          const def = window.PG && PG.games && PG.games.monopoly;
          (def && def.tv ? def.tv : tv)(el, v, api);
        };
        fin.timer = setTimeout(go, fin.hold);
      }
    }
    return !fin.ready;
  }
  function confetti() {
    if (still()) return '';
    const cols = ['#ffd84d', '#1fb25a', '#ed1b24', '#0072bb', '#f7941d', '#d93a96', '#ffffff'];
    let h = '<div class="mo-rain" aria-hidden="true">';
    for (let i = 0; i < 28; i++) {
      const x = (i * 37) % 100, d = ((i * 53) % 30) / 10, sp = 3.2 + ((i * 29) % 20) / 10;
      h += (i % 4 === 0 ? '<i class="bill" style="left:' + x + '%;animation-delay:' + d + 's;animation-duration:' + sp + 's">$</i>'
        : '<i style="left:' + x + '%;background:' + cols[i % cols.length] + ';animation-delay:' + d + 's;animation-duration:' + (sp - 0.6) + 's"></i>');
    }
    return h + '</div>';
  }
  function endHtml(v, api) {
    const win = v.winners && v.winners.length === 1 ? v.players.find((p) => p.id === v.winners[0]) : null;
    const n = v.players.length;
    const rows = v.players.map((p, i) =>
      '<div class="mo-row' + (i === 0 ? ' first' : '') + (p.bankrupt ? ' out' : '') + '" style="--d:' + (1.5 + (n - 1 - i) * 0.32).toFixed(2) + 's"><span class="rk">' + (i + 1) + '</span>' + PG.avatar(p) +
      '<span class="nm">' + esc(p.name) + '</span>' + portfolio(v, p) + '<b>' + money(p.netWorth) + '</b></div>').join('');
    const after = (1.5 + n * 0.32 + 0.3).toFixed(2) + 's';
    const token = win ? '<div class="mo-champ" style="--c:' + win.color + '"><span class="mo-crown">' + PG.icon('crown') + '</span><span class="mo-champtk">' + esc(win.piece || win.emoji || '●') + '</span></div>' : '';
    return '<div class="mo-endcard">' + confetti() +
      '<div class="mo-endtop">' + token + '<div class="mo-endhead"><div class="mo-logo small"><span>MONOPOLY</span></div>' +
      '<h1>' + (win ? esc(win.name) + ' wins!' : 'Game over') + '</h1>' +
      '<p class="mo-sub">' + esc(v.winReason || '') + '</p></div></div>' +
      '<div class="mo-endk" style="--d:1.2s">Final standings</div>' +
      '<div class="mo-final' + (n > 4 ? ' wide' : '') + '">' + rows + '</div>' +
      '<div class="mo-endtail" style="--d:' + after + '">' +
      (v.bestMoment && v.bestMoment.indexOf(v.winReason || '\u0000') < 0 ? '<p class="mo-moment">' + esc(v.bestMoment) + '</p>' : '') +
      (v.stats ? '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' : '') +
      (api.isController ? '<div class="mo-end-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api, renderBoard) {
    setTheme(v);
    setMotion(v);
    updateWalk(v, api);
    trackMoney(v);
    updateFlash(v, api);
    updateSold(v, api);
    sounds(v, api);
    // The WebGL driver supplies its own board, so do not paint a hidden 2D
    // board (including its canvas-to-data-URL artwork) on the 3D path.
    const main = () => renderBoard ? renderBoard(v) : '<main class="mo-main">' + boardHtml(v) + '</main>';
    if (v.phase === 'over' && !holding(el, v, api)) {
      // The board stays behind the result (the 3D board slowly circles it).
      api.render(el, '<div class="mo-tv mo-end' + (still() ? ' still' : '') + '">' + main() + endHtml(v, api) + '</div>');
      return;
    }
    const n = v.players.length;
    const cur = v.players.find((p) => p.id === v.current);
    const skip = !api.isController || !cur || v.phase !== 'play' ? '' : v.auction
      ? '<button class="btn btn-ghost btn-sm mo-skip" data-act="next" data-confirm="Close the auction now? The top bid wins.">Close auction</button>'
      : '<button class="btn btn-ghost btn-sm mo-skip" data-act="next" data-confirm="Skip ' + esc(cur.name) + '’s turn?">Skip turn</button>';
    const st = v.stock;
    const stock = v.houseLimit && st && (st.houses < 12 || st.hotels < 4)
      ? '<span class="mo-stock' + (!st.houses || !st.hotels ? ' out' : '') + '" title="Left in the bank">Bank: ' + st.houses + ' house' + (st.houses === 1 ? '' : 's') + ' · ' + st.hotels + ' hotel' + (st.hotels === 1 ? '' : 's') + '</span>' : '';
    const turn = cur && !cur.bankrupt
      ? '<div class="mo-turn">' + PG.avatar(cur) + '<span class="mo-turnname">' + esc(cur.name) + '’s turn</span>' + (cur.inJail ? '<span class="mo-badge jail">' + esc(jin()) + '</span>' : '') + '</div>'
      : '';
    const away = awayText(v, null);
    api.render(el, '<div class="mo-tv">' + main() +
      '<aside class="mo-side"><div class="mo-sheet">' +
      '<div class="mo-shead"><span class="mo-round">' + roundText(v) + '</span>' + stock + skip + '</div>' + turn +
      (away ? '<div class="mo-away">' + away + '</div>' : '') +
      '<div class="mo-focus">' + focusHtml(v) + '</div>' +
      '<div class="mo-pcs n' + n + (n > 4 ? ' two' : '') + '">' + v.players.map((p) => playerCard(v, p)).join('') + '</div>' +
      '<div class="mo-log">' + (v.log || []).slice(-4).reverse().map((e) => '<div class="mo-logline k-' + e.kind + '">' + tx(e.text) + '</div>').join('') + '</div>' +
      '</div></aside></div>');
    startWalk(el);
    rollFaces(el);
    flyCash(el, v, api.prev);
  }
  // Sound cues from what changed since the last view (TV only).
  // A roll plays the dice at once; what happens where the token lands waits until
  // the walk gets there (passing GO dings on the way past).
  function sounds(v, api) {
    const p = api.prev;
    if (!p || !api.sfx || p.phase !== 'play') return;
    const built = v.board.some((b, i) => (b.houses || 0) > ((p.board && p.board[i] && p.board[i].houses) || 0));
    if (lastLogId(v) === lastLogId(p)) { if (built) api.sfx('build'); return; }
    const fresh = (v.log || []).filter((e) => e.id > lastLogId(p)).map((e) => e.kind);
    const has = (k) => fresh.indexOf(k) >= 0;
    const walking = !!walk.active && !!v.lastMove && walk.active.seq === v.lastMove.seq && Date.now() - walk.active.t0 < 250;
    const later = (name, ms) => { if (ms > 0 && typeof setTimeout === 'function') setTimeout(() => api.sfx(name), ms); else api.sfx(name); };
    const land = walking ? walk.active.plan.total : 0;
    if (v.diceSeq !== p.diceSeq) api.sfx('dice');
    if (walking && has('go') && walk.active.plan.goTime) later('ding', walk.active.plan.goTime);
    let hit = null;
    if (has('bankrupt')) hit = 'bad';
    else if (has('jackpot')) hit = 'cheer';
    else if (has('jail')) hit = 'sting';
    else if (has('deal')) hit = 'cheer';
    else if (has('trade')) hit = 'trade';
    else if (has('sold') || has('auction')) hit = 'gavel';
    else if (has('bid')) hit = 'vote';
    else if (has('build')) hit = 'upgrade';
    else if (built) hit = 'build';
    else if (has('buy')) hit = 'score';
    else if (has('rent')) hit = 'steal';
    else if (has('card')) hit = 'card';
    else if (!walking && has('go')) hit = 'ding';
    if (hit) later(hit, land);
  }

  // ---------------------------------------------------------------- phone
  function propChips(v, list, kind) {
    if (!list.length) return '<p class="mo-none">No deeds.</p>';
    return '<div class="mo-chips">' + list.slice().sort((a, b) => a - b).map((i) => {
      const sp = v.board[i];
      const on = kind === 'give' ? draft.giveProps.includes(i) : draft.wantProps.includes(i);
      return '<button type="button" class="mo-chip' + (on ? ' on' : '') + '" data-draft="' + kind + ':' + i + '">' + miniDeed(sp) + esc(sp.name) + '</button>';
    }).join('') + '</div>';
  }
  function fmtSide(v, props, cash) {
    const parts = props.map((i) => '<span class="mo-tline">' + miniDeed(v.board[i]) + esc(v.board[i].name) + (v.board[i].mortgaged ? ' (mortgaged)' : '') + '</span>');
    if (cash) parts.push('<span class="mo-tline"><span class="mo-bill sm">' + money(cash) + '</span></span>');
    return parts.join('') || '<span class="mo-tnone">Nothing</span>';
  }
  // Real rule: a set's houses go back to the bank before any street in it changes hands. Say so before anyone agrees.
  function houseNote(v, props) {
    const cols = [...new Set(props.map((i) => v.board[i]).filter((sp) => sp && sp.type === 'property').map((sp) => sp.color))];
    const hit = cols.some((c) => v.board.some((sp) => sp.type === 'property' && sp.color === c && sp.houses > 0));
    return hit ? '<p class="mo-tradewarn">The houses on that set go back to the bank first, at half price.</p>' : '';
  }
  function incomingHtml(v, myId) {
    const tr = v.trade;
    if (!tr || tr.to !== myId) return '';
    const from = v.players.find((p) => p.id === tr.from);
    return '<div class="mo-offer"><div class="mo-offerhead">' + PG.avatar(from) + '<span><b>' + esc(from ? from.name : 'Someone') + '</b> wants to trade</span></div>' +
      '<div class="mo-offercols"><div><div class="k">You get</div>' + fmtSide(v, tr.giveProps, tr.giveMoney) + '</div>' +
      '<div><div class="k">You give</div>' + fmtSide(v, tr.wantProps, tr.wantMoney) + '</div></div>' + houseNote(v, tr.giveProps.concat(tr.wantProps)) +
      '<div class="row"><button class="btn btn-primary grow" data-act="respondTrade" data-answer="accept">Accept</button>' +
      '<button class="btn btn-ghost grow" data-act="respondTrade" data-answer="decline">Decline</button></div></div>';
  }
  function offerBar(v, myId) {
    const tr = v.trade;
    if (!tr || tr.to !== myId) return '';
    const from = v.players.find((p) => p.id === tr.from);
    return '<button type="button" class="mo-offerbar" data-mo-tab="trade">' + PG.avatar(from) + '<span><b>' + esc(from ? from.name : 'Someone') + '</b> sent you a trade</span><em>See it</em></button>';
  }
  function sumText(props, cash) {
    const parts = [];
    if (props.length) parts.push(props.length + ' deed' + (props.length > 1 ? 's' : ''));
    if (cash) parts.push(money(cash));
    return parts.join(' + ') || 'Nothing';
  }
  function tradeTab(v, api) {
    const me = v.me;
    const myId = api.me && api.me.id;
    const tr = v.trade;
    if (tr && tr.from === myId) {
      const to = v.players.find((p) => p.id === tr.to);
      return '<div class="mo-pcard"><div class="big">Offer sent</div><p>Waiting for <b>' + esc(to ? to.name : 'them') + '</b> to answer. It runs out when your next turn starts.</p>' +
        '<div class="mo-offercols"><div><div class="k">You give</div>' + fmtSide(v, tr.giveProps, tr.giveMoney) + '</div><div><div class="k">You get</div>' + fmtSide(v, tr.wantProps, tr.wantMoney) + '</div></div>' + houseNote(v, tr.giveProps.concat(tr.wantProps)) +
        '<button class="btn btn-ghost btn-block" data-act="cancelTrade">Take it back</button></div>';
    }
    if (tr && tr.to === myId) return incomingHtml(v, myId);
    if (!me || !me.myTurn) return '<div class="mo-pcard"><div class="big">Trade on your turn</div><p>You can send an offer to anyone during your turn. Offers sent to you show up here and on Play.</p></div>';
    const others = v.players.filter((p) => !p.bankrupt && p.id !== me.id);
    if (!others.length) return '';
    if (!draft.to || !others.some((p) => p.id === draft.to)) draft.to = others[0].id;
    const target = others.find((p) => p.id === draft.to);
    const canSend = draft.giveMoney > 0 || draft.wantMoney > 0 || draft.giveProps.length || draft.wantProps.length;
    const cashRow = (key, k) => '<div class="mo-moneyrow"><span>Cash</span><button type="button" class="btn btn-ghost btn-sm" data-draft="' + k + '-">−50</button><b>' + money(draft[key]) + '</b><button type="button" class="btn btn-ghost btn-sm" data-draft="' + k + '+">+50</button><button type="button" class="btn btn-ghost btn-sm" data-draft="' + k + '++">+250</button></div>';
    return '<div class="mo-tradebuild"><div class="mo-chips who">' + others.map((p) => '<button type="button" class="mo-chip' + (draft.to === p.id ? ' on' : '') + '" data-draft="to:' + p.id + '">' + PG.avatar(p) + esc(p.name) + '</button>').join('') + '</div>' +
      '<div class="mo-scroll"><div class="mo-sec-sm give">You give</div>' + propChips(v, me.props, 'give') + cashRow('giveMoney', 'gm') +
      '<div class="mo-sec-sm get">You get from ' + esc(target.name) + '</div>' + propChips(v, target.props, 'want') + cashRow('wantMoney', 'wm') + '</div>' +
      '<div class="mo-tsum"><span class="give"><small>Give</small>' + sumText(draft.giveProps, draft.giveMoney) + '</span><span class="get"><small>Get</small>' + sumText(draft.wantProps, draft.wantMoney) + '</span></div>' + houseNote(v, draft.giveProps.concat(draft.wantProps)) +
      '<div class="row"><button type="button" class="btn btn-ghost" data-draft="clear">Clear</button><button class="btn btn-primary grow" data-act="offer" data-to="' + draft.to + '" data-give-money="' + draft.giveMoney + '" data-want-money="' + draft.wantMoney + '" data-give-props="' + draft.giveProps.join(',') + '" data-want-props="' + draft.wantProps.join(',') + '"' + (canSend ? '' : ' disabled') + '>Send to ' + esc(target.name) + '</button></div></div>';
  }
  function deedsTab(v) {
    const me = v.me || {};
    if (!me.props || !me.props.length) return '<div class="mo-pcard"><div class="big">No deeds yet</div><p>Land on a street, railroad or utility nobody owns and buy it.</p></div>';
    const can = me.myTurn && !me.bankrupt && !v.auction;
    const owing = v.step === 'debt' && me.myTurn;
    const by = {};
    me.props.forEach((i) => { const k = groupKey(v.board[i]); (by[k] = by[k] || []).push(i); });
    let out = can ? '' : '<p class="mo-hint">' + (v.auction ? 'Building waits until the auction is over.' : 'You can build, sell and mortgage on your turn.') + '</p>';
    const st = v.stock;
    if (v.houseLimit && st && me.sets && me.sets.length && (st.houses < 8 || st.hotels < 3)) {
      out += '<p class="mo-hint stock">The bank has ' + st.houses + ' house' + (st.houses === 1 ? '' : 's') + ' and ' + st.hotels + ' hotel' + (st.hotels === 1 ? '' : 's') + ' left.</p>';
    }
    out += '<div class="mo-scroll">';
    GROUP_ORDER.filter((k) => by[k]).forEach((k) => {
      const all = v.board.filter((sp) => groupKey(sp) === k);
      const full = by[k].length === all.length;
      const setOk = full && k !== 'station' && k !== 'utility' && !all.some((sp) => sp.mortgaged);
      const groupHouses = all.some((x) => x.houses);
      // Build and sell evenly (the real rule): only the least-built street can take the next house,
      // only the most-built can sell one.
      const minH = Math.min(...all.map((x) => x.houses || 0)), maxH = Math.max(...all.map((x) => x.houses || 0));
      out += '<div class="mo-dgroup"><div class="mo-grouphead"><span class="mo-gsw" style="--gc:' + (COLORS[k] ? colorHex(k) : (k === 'station' ? '#1b1b1b' : '#7a8088')) + '"></span>' + groupLabel(k) +
        '<span class="cnt">' + by[k].length + '/' + all.length + (full ? ' <span class="full">Full set</span>' : '') + '</span></div>' +
        by[k].sort((a, b) => a - b).map((i) => {
          const sp = v.board[i];
          const h = sp.houses || 0;
          const mv = Math.floor(sp.price / 2);
          const lift = Math.ceil(mv * 1.1);
          let btns = '';
          const noStock = v.houseLimit && v.stock && (h < 4 ? v.stock.houses <= 0 : v.stock.hotels <= 0);
          if (setOk) btns += '<button class="btn btn-ghost btn-sm" data-act="build" data-space="' + i + '"' + (!can || owing || h >= 5 || h > minH || noStock || me.money < sp.houseCost ? ' disabled' : '') + '>+' + (h === 4 ? 'Hotel' : 'House') + '</button>';
          if (h) btns += '<button class="btn btn-ghost btn-sm" data-act="sellHouse" data-space="' + i + '"' + (can && h >= maxH ? '' : ' disabled') + '>Sell</button>';
          else if (sp.mortgaged) btns += '<button class="btn btn-ghost btn-sm" data-act="unmortgage" data-space="' + i + '"' + (can && !owing && me.money >= lift ? '' : ' disabled') + '>Lift ' + money(lift) + '</button>';
          else btns += '<button class="btn btn-ghost btn-sm" data-act="mortgage" data-space="' + i + '" data-confirm="Mortgage ' + esc(sp.name) + ' for ' + money(mv) + '? It charges no rent until you lift it for ' + money(lift) + '."' + (can && !groupHouses ? '' : ' disabled') + '>Mortgage</button>';
          const info = sp.mortgaged ? 'Mortgaged, no rent' : (sp.type === 'utility' ? 'Rent 4× / 10× dice' : 'Rent ' + money(sp.rentNow || 0)) +
            (h ? ' · ' + (h >= 5 ? 'hotel' : h + ' house' + (h > 1 ? 's' : '')) : '') + (setOk && h < 5 ? ' · build ' + money(sp.houseCost) : '');
          return '<div class="mo-drow' + (sp.mortgaged ? ' mort' : '') + '">' + miniDeed(sp) + '<span class="nm">' + esc(sp.name) + '<small>' + info + '</small></span>' +
            '<span class="mo-dbtns">' + btns + '</span></div>';
        }).join('') + '</div>';
    });
    return out + '</div>';
  }
  // Compact board for phones-only rooms: every space, owners, houses, tokens.
  // Tap a space to see it below. The centre shows whose turn it is and the dice.
  const SHORT = { go: 'GO', jail: 'Jail', free: 'Free', gotojail: 'To jail', chance: '?', chest: 'Chest', tax: 'Tax' };
  function boardTab(v, api) {
    const myId = api.me && api.me.id;
    const byId = {};
    v.players.forEach((p) => { byId[p.id] = p; });
    const me = v.me || {};
    if (ui.cell === null || ui.cell === undefined || !v.board[ui.cell]) ui.cell = me.pos !== undefined ? me.pos : 0;
    const cells = v.board.map((sp) => {
      const pos = cellPos(sp.i);
      const side = sideOf(sp.i);
      const owner = sp.owner ? byId[sp.owner] : null;
      const toks = (sp.tokens || []).map((t) => '<i class="mb-tk' + (t.id === myId ? ' me' : '') + (t.id === v.current ? ' cur' : '') + '" style="--c:' + t.color + '"></i>').join('');
      const bar = sp.type === 'property' ? '<b class="mb-bar" style="--gc:' + colorHex(sp.color) + '">' + (sp.houses ? (sp.houses >= 5 ? 'H' : sp.houses) : '') + '</b>' : '';
      const lab = SHORT[sp.type] || (sp.type === 'station' ? 'RR' : sp.type === 'utility' ? (sp.i === 12 ? 'Elec' : 'Water') : '');
      return '<button type="button" class="mb-cell s-' + side + ' t-' + sp.type + (sp.i === ui.cell ? ' sel' : '') + (sp.mortgaged ? ' mort' : '') + (v.lastMove && v.lastMove.to === sp.i ? ' landed' : '') + '"' +
        ' style="grid-row:' + pos.r + ';grid-column:' + pos.c + (owner ? ';--oc:' + owner.color : '') + '" data-mo-cell="' + sp.i + '" aria-label="' + esc(sp.name) + '">' +
        bar + (lab ? '<span class="mb-lab">' + lab + '</span>' : '') + (toks ? '<span class="mb-toks">' + toks + '</span>' : '') + (owner ? '<span class="mb-own"></span>' : '') + '</button>';
    }).join('');
    const cur = byId[v.current];
    let stage = '';
    if (v.trade) {
      const a = byId[v.trade.from], b = byId[v.trade.to];
      stage = esc(a ? a.name : '') + ' offered ' + esc(b ? b.name : '') + ' a trade';
    } else if (v.pendingBuy !== null && v.pendingBuy !== undefined) stage = esc(cur ? cur.name : '') + ' can buy ' + esc(v.board[v.pendingBuy].name) + ' for ' + money(v.board[v.pendingBuy].price);
    else if (v.lastCard) stage = (v.lastCard.deck === 'chance' ? 'Chance: ' : 'Chest: ') + tx(v.lastCard.text);
    else { const ev = (v.log || []).slice(-1)[0]; stage = ev ? tx(ev.text) : ''; }
    const centre = '<div class="mb-centre">' + (cur ? '<div class="mb-turn">' + PG.avatar(cur) + '<b>' + esc(cur.name) + '</b></div>' : '') +
      diceHtml(v, 'mb') + '<div class="mb-stage">' + stage + '</div></div>';
    const sp = v.board[ui.cell];
    const owner = sp.owner ? byId[sp.owner] : null;
    const here = (sp.tokens || []).map((t) => byId[t.id]).filter(Boolean);
    let info = '';
    if (sp.price) info = owner ? (sp.mortgaged ? 'Mortgaged' : sp.type === 'utility' ? 'Rent 4× / 10× dice' : 'Rent ' + money(sp.rentNow || 0)) + ' · owned by ' + esc(owner.name) : 'For sale, ' + money(sp.price);
    else if (sp.tax) info = 'Pay ' + money(sp.tax);
    if (sp.houses) info += ' · ' + (sp.houses >= 5 ? 'hotel' : sp.houses + ' house' + (sp.houses > 1 ? 's' : ''));
    const detail = '<div class="mb-info">' + (sp.type === 'property' ? '<span class="mo-gsw" style="--gc:' + colorHex(sp.color) + '"></span>' : '') +
      '<span class="nm"><b>' + esc(sp.name) + '</b><small>' + (info || '&nbsp;') + '</small></span>' +
      (here.length ? '<span class="mb-here">' + here.map((p) => PG.avatar(p)).join('') + '</span>' : '') + '</div>';
    return '<div class="mb-board">' + cells + centre + '</div>' + detail;
  }

  function playersTab(v, api) {
    const myId = api.me && api.me.id;
    return '<div class="mo-scroll">' + v.players.map((p, i) => '<div class="mo-prow' + (p.id === myId ? ' me' : '') + (p.bankrupt ? ' out' : '') + '"><span class="rk">' + (i + 1) + '</span>' + PG.avatar(p) +
      '<span class="nm"><span class="mo-pn">' + esc(p.name) + (p.id === v.current ? ' <span class="mo-badge turn">Turn</span>' : '') + (p.piece ? ' <span class="mo-piece">' + esc(p.piece) + '</span>' : '') + (p.inJail ? ' <span class="mo-badge jail">' + esc(jw()) + '</span>' : '') + (p.bankrupt ? ' <span class="mo-badge out">Out</span>' : '') + '</span>' +
      '<span class="mo-port sm">' + p.props.slice().sort((a, b) => a - b).map((x) => miniDeed(v.board[x])).join('') + '</span></span>' +
      '<span class="mo-pm"><b>' + money(p.money) + '</b><small>worth ' + money(p.netWorth) + '</small></span></div>').join('') +
      '<div class="mo-sec-sm">Latest</div><div class="mo-log ph">' + (v.log || []).slice(-6).reverse().map((e) => '<div class="mo-logline">' + tx(e.text) + '</div>').join('') + '</div></div>';
  }
  // Short on cash: the player picks what to sell or mortgage (nothing is done for them), then pays.
  function debtPanel(v) {
    const me = v.me || {};
    const d = v.debt;
    const need = Math.max(0, d.amt - (me.money || 0));
    const pct = Math.max(4, Math.min(100, Math.round((me.money || 0) / d.amt * 100)));
    const opts = [];
    const props = (me.props || []).slice().sort((a, b) => a - b);
    const withHouses = (k) => v.board.some((x) => groupKey(x) === k && x.houses > 0 && x.owner === me.id);
    props.forEach((i) => {
      const sp = v.board[i];
      const h = sp.houses || 0;
      if (h) {
        const back = Math.floor((sp.houseCost || 0) / 2);
        const most = Math.max(...v.board.filter((x) => groupKey(x) === groupKey(sp)).map((x) => x.houses || 0));
        const even = h >= most; // sell evenly: the most-built street in the set goes first
        opts.push('<div class="mo-drow">' + miniDeed(sp) + '<span class="nm">' + esc(sp.name) + '<small>' + (h >= 5 ? 'Hotel' : h + ' house' + (h > 1 ? 's' : '')) + (even ? ' · sells back for ' + money(back) + ' each' : ' · sell evenly, other streets first') + '</small></span>' +
          '<span class="mo-dbtns"><button class="btn btn-ghost btn-sm" data-act="sellHouse" data-space="' + i + '"' + (even ? '' : ' disabled') + '>Sell +' + money(back) + '</button></span></div>');
      } else if (!sp.mortgaged) {
        const mv = Math.floor((sp.price || 0) / 2);
        const blocked = withHouses(groupKey(sp));
        opts.push('<div class="mo-drow">' + miniDeed(sp) + '<span class="nm">' + esc(sp.name) + '<small>' + (blocked ? 'Sell the houses in this set first' : 'No rent while mortgaged') + '</small></span>' +
          '<span class="mo-dbtns"><button class="btn btn-ghost btn-sm" data-act="mortgage" data-space="' + i + '"' + (blocked ? ' disabled' : '') + '>Mortgage +' + money(mv) + '</button></span></div>');
      }
    });
    return '<div class="mo-debt"><div class="mo-debthead"><span>You owe ' + esc(d.toName) + '</span><b>' + money(d.amt) + '</b></div>' +
      '<p class="mo-debtwhy">' + esc(d.why.charAt(0).toUpperCase() + d.why.slice(1)) + '. ' + (need ? (opts.length ? 'Sell or mortgage below to raise it.' : 'You have nothing left to sell.') : 'You have enough now.') + '</p>' +
      '<div class="mo-debtbar ph"><i style="width:' + pct + '%"></i><span>' + money(me.money || 0) + ' of ' + money(d.amt) + (need ? ' · need ' + money(need) + ' more' : '') + '</span></div>' +
      '<button class="btn btn-primary btn-big btn-block" data-act="payDebt"' + (need ? ' disabled' : '') + '>Pay ' + money(d.amt) + '</button></div>' +
      (opts.length ? '<div class="mo-scroll mo-debtlist">' + opts.join('') + '</div>' : '') +
      '<button type="button" class="mo-giveup" data-act="goBankrupt" data-confirm="Declare bankruptcy? You are out, and everything you own goes to ' + esc(d.toName) + '.">Declare bankruptcy</button>';
  }
  function playTab(v, api) {
    const me = v.me || {};
    const myId = api.me && api.me.id;
    const cur = v.players.find((p) => p.id === v.current);
    // While I owe money or an auction runs, a trade offer to me shrinks to one line (full card on the Trade tab),
    // so the debt or auction panel still fits on one screen.
    const busy = (me.myTurn && v.step === 'debt' && v.debt) || v.auction;
    let out = busy ? offerBar(v, myId) : incomingHtml(v, myId);
    if (me.bankrupt) return out + '<div class="mo-pcard"><div class="big">Bankrupt</div><p>You’re out, but you can still watch the board on the TV.</p></div>';
    if (v.auction) return out + auctionPanel(v, api);
    if (!me.myTurn) {
      const sp = me.pos !== undefined ? v.board[me.pos] : null;
      out += '<div class="mo-waitcard">' + (cur ? PG.avatar(cur) : '') + '<div><b>' + esc(cur ? cur.name : '') + '</b>’s turn<small>' + roundText(v) + ' · you’re on ' + esc(sp ? sp.name : '') + (me.inJail ? ' (' + esc(jin().toLowerCase()) + ')' : '') + '</small></div></div>';
      // Phones-only rooms have no TV Skip button, so the host gets one here.
      if (api.isHost && api.mode === 'phones' && cur) out += '<button type="button" class="mo-hostskip" data-act="next" data-confirm="Skip ' + esc(cur.name) + '’s turn?">Host: skip ' + esc(cur.name) + '’s turn</button>';

      if (v.lastCard) out += cardHtml(v.lastCard, 'ph');
      else if (v.dice) out += diceHtml(v, 'ph');
      return out;
    }
    if (v.step === 'debt' && v.debt) return out + debtPanel(v);
    out += '<div class="mo-yturn">Your turn<small>' + roundText(v) + ' · on ' + esc(v.board[me.pos].name) + '</small></div>';
    if (v.step === 'roll') {
      if (me.inJail) {
        const tryN = (me.jailTurns || 0) + 1;
        const opt = (act, title, sub, ok, primary) => '<button class="mo-jopt' + (primary ? ' main' : '') + '" data-act="' + act + '"' + (ok ? '' : ' disabled') + '><b>' + title + '</b><small>' + sub + '</small></button>';
        out += '<div class="mo-jailcard"><div class="mo-jailtitle">' + esc(jin()) + '</div><p>Pick a way out. Try ' + tryN + ' of 3.</p></div>' +
          '<div class="mo-jopts">' +
          opt('roll', 'Roll for doubles', tryN >= 3 ? 'Last try. Miss and you pay $50, then move.' : 'Doubles and you walk out and move. Free.', true, true) +
          opt('payJail', 'Pay $50', me.money >= 50 ? 'Leave now, then roll as normal.' : 'Not enough cash.', me.money >= 50) +
          opt('useJailCard', 'Use your free card', me.jailFree > 0 ? 'You have ' + me.jailFree + '. Leave now, then roll.' : 'You have none.', me.jailFree > 0) +
          '</div>';
      } else {
        if (v.dice && v.dice.pid === myId) out += diceHtml(v, 'ph');
        out += '<button class="btn btn-primary btn-big btn-block mo-rollbtn" data-act="roll">Roll the dice</button>';
      }
    } else if (v.step === 'buy' && v.pendingBuy !== null && v.pendingBuy !== undefined) {
      const sp = v.board[v.pendingBuy];
      const note = setNote(v, sp, myId, true);
      // Buttons first so they never fall below the fold on a small phone.
      out += '<div class="row"><button class="btn btn-primary grow" data-act="buy"' + (me.money >= sp.price ? '' : ' disabled') + '>Buy for ' + money(sp.price) + '</button>' +
        '<button class="btn btn-ghost grow" data-act="pass">Pass</button></div>' +
        (me.money < sp.price ? '<p class="mo-hint">Not enough cash. Mortgage or sell on the Deeds tab, or pass.</p>' : '') +
        '<div class="mo-buyinfo"><span class="mo-setnote ' + note.cls + '">' + tx(note.text) + '</span>' +
        (me.money >= sp.price ? '<span class="mo-after">' + money(me.money - sp.price) + ' left after</span>' : '') + '</div>' +
        deedHtml(sp, 'ph');
    } else {
      out += '<button class="btn btn-primary btn-big btn-block" data-act="endTurn">End turn</button>';
      if (me.sets && me.sets.length) out += '<p class="mo-hint">You own a full set. Build on the Deeds tab.</p>';
      if (v.lastCard) out += cardHtml(v.lastCard, 'ph');
      else if (v.dice) out += diceHtml(v, 'ph');
      const ev = (v.log || []).slice(-1)[0];
      if (ev && !v.lastCard) out += '<p class="mo-evline">' + tx(ev.text) + '</p>';
    }
    return out;
  }

  function phone(el, v, api) {
    setTheme(v);
    setMotion(v);
    last = { el, v, api };
    const myId = api.me && api.me.id;
    if (v.trade && v.trade.from === myId) resetDraft();
    const me = v.me || {};
    // Jump back to Play whenever my turn starts.
    const turnKey = v.current + ':' + v.turnCount;
    if (turnKey !== ui.lastTurnKey) { if (v.current === myId) ui.tab = 'play'; ui.lastTurnKey = turnKey; }
    // An auction pulls everyone to Play, once.
    const dKey = v.debt && v.debt.pid === myId ? v.debt.seq : null;
    if (dKey && dKey !== ui.lastDebt) { ui.tab = 'play'; ui.lastDebt = dKey; }
    const auKey = v.auction ? v.auction.seq : null;
    if (auKey && auKey !== ui.lastAu) { ui.tab = 'play'; ui.lastAu = auKey; }
    if (v.phase === 'over') {
      const rank = v.players.findIndex((p) => p.id === myId) + 1;
      const win = v.winners && v.winners[0] === myId;
      const winner = v.winners && v.winners.length === 1 ? v.players.find((p) => p.id === v.winners[0]) : null;
      api.render(el, '<div class="mo-ph"><div class="mo-phover"><div class="mo-logo small"><span>MONOPOLY</span></div><div class="big">' + (win ? 'You won!' : winner ? esc(winner.name) + ' wins!' : 'Game over') + '</div><p>' + esc(v.winReason || '') + '</p><p class="rank">You finished #' + rank + ' · worth ' + money(me.netWorth || 0) + '</p></div>' +
        '<div class="mo-phrank">' + v.players.slice(0, 6).map((p, i) => '<div class="mo-prow' + (p.id === myId ? ' me' : '') + (p.bankrupt ? ' out' : '') + '"><span class="rk">' + (i + 1) + '</span>' + PG.avatar(p) +
          '<span class="nm"><span class="mo-pn">' + esc(p.name) + '</span></span><span class="mo-pm"><b>' + money(p.netWorth) + '</b></span></div>').join('') + '</div>' +
        (api.isHost ? '<div class="row"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') + '</div>');
      return;
    }
    const incoming = v.trade && v.trade.to === myId;
    const phonesOnly = api.mode === 'phones';
    const tabs = [['play', 'Play']].concat(phonesOnly ? [['board', 'Board']] : [],
      [['deeds', 'Deeds' + (me.props && me.props.length ? ' ' + me.props.length : '')], ['trade', 'Trade'], ['players', 'Players']]);
    if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = 'play';
    const wallet = '<div class="mo-wallet"><span class="mo-bill big">' + money(me.money || 0) + '</span>' +
      '<span class="mo-wmeta">Worth ' + money(me.netWorth || 0) + (me.jailFree ? ' <span class="mo-badge card">Jail free ×' + me.jailFree + '</span>' : '') + (me.rentHoliday ? ' <span class="mo-badge hol">Rent holiday</span>' : '') + '</span>' +
      (v.jackpot ? '<span class="mo-wpot">Pot ' + money(v.pot) + '</span>' : '') + '</div>';
    const body = ui.tab === 'deeds' ? deedsTab(v) : ui.tab === 'trade' ? tradeTab(v, api) : ui.tab === 'players' ? playersTab(v, api) : ui.tab === 'board' ? boardTab(v, api) : playTab(v, api);
    const away = awayText(v, myId);
    api.render(el, '<div class="mo-ph">' + wallet + (away ? '<div class="mo-away ph">' + away + '</div>' : '') +
      '<div class="mo-tabs n' + tabs.length + '">' + tabs.map(([k, label]) => '<button type="button" class="' + (ui.tab === k ? 'on' : '') + (k === 'trade' && incoming ? ' ping' : '') + '" data-mo-tab="' + k + '">' + label + '</button>').join('') + '</div>' +
      '<div class="mo-tabbody t-' + ui.tab + '">' + body + '</div></div>');
    rollFaces(el);
  }

  // Board music is selected from the same edition the TV is rendering; Classic retains the tycoon mix.
  const BOARD_MUSIC = {
    hawley: 'mo-hawley', fm: 'mo-fargo', northpole: 'mo-northpole', world: 'mo-world',
    companies: 'mo-companies', space: 'mo-space', lotr: 'mo-lotr', starwars: 'mo-starwars',
    parks: 'mo-parks', potter: 'mo-potter', golf: 'mo-golf',
  };
  PG.register('monopoly', { art, tv, phone, classicChestLayers, mood: 'tycoon', music: (v) => Object.hasOwn(BOARD_MUSIC, v?.theme?.id) ? BOARD_MUSIC[v.theme.id] : 'tycoon', quietPhases: true });
})();
