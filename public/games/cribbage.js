// Cribbage screens. TV = the table: pegging board, starter, crib, the play to
// 31 and every hand counted out loud ("fifteen two, fifteen four..."). Phone =
// your hand (private), the crib pick, the cut, laying cards, your own count.
(function () {
  const esc = PG.esc;
  const K = window.CARDS;
  // Owner-approved Rank Forward artwork, using the comparison plate geometry verbatim.
  const rankForwardSuits = {
   H:'M50 88C38 76 9 59 9 32C9 12 35 4 50 24C65 4 91 12 91 32C91 59 62 76 50 88Z',
   D:'M50 5 89 50 50 95 11 50Z',
   C:'M50 8C63 8 70 18 67 31C81 26 94 35 94 49C94 65 82 74 68 70C61 68 56 63 54 57C55 74 60 83 69 91H31C40 83 45 74 46 57C44 63 39 68 32 70C18 74 6 65 6 49C6 35 19 26 33 31C30 18 37 8 50 8Z',
   S:'M50 5C39 22 12 38 9 54C6 70 19 76 32 73C39 71 45 66 48 59C46 76 41 85 31 91H69C59 85 54 76 52 59C55 66 61 71 68 73C81 76 94 70 91 54C88 38 61 22 50 5Z'
  };
  function rankForward(c) {
    if (!/^[A2-9TJQK][HDCS]$/.test(c)) return '';
    const ten = c[0] === 'T';
    const color = 'HD'.includes(c[1]) ? '#aa2638' : '#262722';
    return '<svg class="cb-rank-face" viewBox="0 0 100 140" aria-hidden="true" focusable="false">' +
      '<rect x=".7" y=".7" width="98.6" height="138.6" rx="9" fill="#faf9f4" stroke="#dfdcd2" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
      '<g fill="' + color + '"><text x="10" y="42" font-size="35"' + (ten ? ' textLength="42" lengthAdjust="spacingAndGlyphs"' : '') +
      '>' + (ten ? '10' : c[0]) + '</text><path d="' + rankForwardSuits[c[1]] + '" transform="translate(29 70) scale(0.42)"/></g></svg>';
  }
  const card = (c, cls, attrs) => K.html(c, { cls, attrs, faceArt: rankForward });
  const themed = () => document.body.classList.contains('skin-themed');
  const boardColors = ['#D9534F', '#3C7DD9', '#46AA75', '#C18D32'];
  // Stable, high-contrast team colors in Themed. Keep avatar selections and Clean unchanged.
  const themeView = (v) => themed() ? { ...v, sides: v.sides.map((s, i) => ({ ...s, color: boardColors[i] || s.color })) } : v;
  const tableClass = (v) => themed() ? 'cg-table cb-t-maple-felt' : K.tableClass(v);
  const sideColor = (v, i) => (v.sides[i] ? v.sides[i].color : '#999');
  const pl = (v, id) => v.players.find((p) => p.id === id) || { id, name: 'Someone' };
  const nm = (v, id) => esc(pl(v, id).name);
  const lastEvent = (v) => (v.events && v.events.length ? v.events[v.events.length - 1] : null);
  const cribOwner = (v) => (v.sides[v.cribSide] && v.sides[v.cribSide].pids.length > 1 ? nm(v, v.dealer) : (v.sides[v.cribSide] ? esc(v.sides[v.cribSide].name) : ''));
  const pts = (n) => n + (n === 1 ? ' point' : ' points');

  // Shared transparent game mark for the hub, lobby and QR join.
  function art() { return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 125\" data-logo-fit=\"wide\" role=\"img\" aria-label=\"Cribbage\"><g transform=\"translate(77 40) rotate(-15)\"><rect x=\"-19\" y=\"-25\" width=\"38\" height=\"50\" rx=\"4.5\" fill=\"#fff7e8\" stroke=\"#382b26\" stroke-width=\"1.7\"/><text x=\"-12\" y=\"-10\" font-size=\"12\" font-family=\"Georgia,serif\" font-weight=\"700\" fill=\"#a33b39\">5</text><path d=\"M0 9C-4 5-9 1-9-3c0-5 5-6 9-2 4-4 9-3 9 2 0 4-5 8-9 12Z\" transform=\"translate(1 6) scale(1.15)\" fill=\"#a33b39\"/></g><g transform=\"translate(119 39) rotate(12)\"><rect x=\"-19\" y=\"-25\" width=\"38\" height=\"50\" rx=\"4.5\" fill=\"#fff7e8\" stroke=\"#382b26\" stroke-width=\"1.7\"/><text x=\"-12\" y=\"-10\" font-size=\"12\" font-family=\"Georgia,serif\" font-weight=\"700\" fill=\"#252526\">J</text><path d=\"M0-10C-4-5-9-2-9 2c0 4 5 6 8 2-1 4-2 6-4 7H5c-2-1-3-3-4-7 3 4 8 2 8-2 0-4-5-7-9-12Z\" transform=\"translate(1 6) scale(1.15)\" fill=\"#252526\"/></g><g transform=\"rotate(-9 100 85)\"><rect x=\"32\" y=\"73\" width=\"138\" height=\"30\" rx=\"13\" fill=\"#74472c\"/><rect x=\"31\" y=\"69\" width=\"138\" height=\"28\" rx=\"13\" fill=\"#e5b16e\"/><circle cx=\"47\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"47\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"55\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"55\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"63\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"63\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"71\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"71\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"79\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"79\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"89\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"89\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"97\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"97\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"105\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"105\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"113\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"113\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"121\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"121\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"131\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"131\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"139\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"139\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"147\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"147\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"155\" cy=\"78\" r=\"2.2\" fill=\"#6a472e\"/><circle cx=\"155\" cy=\"88\" r=\"2.2\" fill=\"#6a472e\"/><rect x=\"75.2\" y=\"57\" width=\"7.6\" height=\"22\" rx=\"3.8\" fill=\"#b73a3a\"/><rect x=\"109.2\" y=\"67\" width=\"7.6\" height=\"22\" rx=\"3.8\" fill=\"#377089\"/></g></svg>"; }

  // ---------------------------------------------------------------- the board
  // Two legs: holes 1..L left to right on top, L+1..2L right to left below,
  // the finish hole at the far left. One lane per side, two pegs each that
  // leapfrog like real pegs (the back peg jumps past the front one).
  // The board is only as tall as its lanes: top leg, a narrow middle with the
  // start and finish holes, bottom leg. Short boards leave the TV room to breathe.
  function geo(v, lanes) {
    const gap = lanes > 2 ? 13 : 16;
    const top = 30, bot = top + lanes * gap + 14;
    const end = bot + (lanes - 1) * gap;
    return { gap, top, bot, end, mid: (top + (lanes - 1) * gap + bot) / 2, h: end + 30 };
  }
  function holeXY(v, lane, n, lanes) {
    const L = (v.target - 1) / 2;
    const x0 = 96, x1 = 960;
    const groups = Math.ceil(L / 5);
    const gp = 9;
    const step = (x1 - x0 - (groups - 1) * gp) / (L - 1);
    const g = geo(v, lanes);
    if (n <= 0) return { x: 30, y: g.top + lane * g.gap };
    if (n >= v.target) return { x: 62, y: g.mid };
    const top = n <= L;
    const i = top ? n - 1 : 2 * L - n;
    const x = x0 + i * step + Math.floor(i / 5) * gp;
    const y = (top ? g.top : g.bot) + lane * g.gap;
    return { x, y };
  }
  function board(v) {
    const lanes = v.sides.length;
    const L = (v.target - 1) / 2;
    const g = geo(v, lanes);
    let holes = '';
    for (let lane = 0; lane < lanes; lane++) {
      for (let n = 1; n < v.target; n++) {
        const p = holeXY(v, lane, n, lanes);
        holes += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.6" class="cb-hole"/>';
      }
    }
    // Lane color strips + start holes.
    let strips = '';
    v.sides.forEach((sd, lane) => {
      [g.top, g.bot].forEach((y0) => { strips += '<rect x="88" y="' + (y0 + lane * g.gap - 6.5) + '" width="880" height="13" rx="6.5" fill="' + sd.color + '" opacity=".18"/>'; });
      const s0 = holeXY(v, lane, 0, lanes);
      strips += '<circle cx="' + s0.x + '" cy="' + s0.y + '" r="3.6" class="cb-hole"/><circle cx="' + (s0.x + 15) + '" cy="' + s0.y + '" r="3.6" class="cb-hole"/>';
    });
    // Street marks every 30 (or 15 on a 61 board) and the skunk line.
    let marks = '';
    const every = v.target === 121 ? 30 : 15;
    const labTop = g.top - 13, labBot = g.end + 23;
    for (let n = every; n < v.target; n += every) {
      const p = holeXY(v, 0, n, lanes);
      const top = n <= L;
      marks += '<text x="' + p.x.toFixed(1) + '" y="' + (top ? labTop : labBot) + '" class="cb-mark" text-anchor="middle">' + n + '</text>';
    }
    const skunkAt = v.target - 31;
    const sk = holeXY(v, 0, skunkAt, lanes);
    const next = holeXY(v, 0, skunkAt + 1, lanes);
    const skX = (sk.x + next.x) / 2;
    const skTop = skunkAt < L;
    const skY1 = (skTop ? g.top : g.bot) - 8;
    const skY2 = (skTop ? g.top + (lanes - 1) * g.gap : g.end) + 8;
    marks += '<line x1="' + skX.toFixed(1) + '" y1="' + skY1 + '" x2="' + skX.toFixed(1) + '" y2="' + skY2 + '" class="cb-skunk"/>' +
      '<text x="' + skX.toFixed(1) + '" y="' + (skTop ? g.top + (lanes - 1) * g.gap + 17 : g.bot - 12) + '" class="cb-mark cb-sk" text-anchor="middle">SKUNK</text>';
    // Pegs (drawn last, on top).
    let pegs = '';
    v.sides.forEach((sd, lane) => {
      const front = holeXY(v, lane, sd.score, lanes);
      const back = sd.moves > 0 ? holeXY(v, lane, sd.prev, lanes) : (() => { const p = holeXY(v, lane, 0, lanes); return { x: p.x + 15, y: p.y }; })();
      // Peg A is the front one after an odd number of moves.
      const a = sd.moves % 2 === 1 ? front : back;
      const b = sd.moves % 2 === 1 ? back : front;
      // The peg that just moved hops as it lands. Its class flips h0/h1 on
      // each of its own moves, so the hop starts again every time.
      const hop = ' cb-hop h' + (Math.floor((sd.moves - 1) / 2) % 2);
      [a, b].forEach((p, k) => {
        const moved = sd.moves > 0 && p === front;
        pegs += '<g class="cb-peg"' + (p === front ? ' data-front="' + lane + '"' : '') + ' style="transform:translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)"><ellipse class="cb-peg-sh" cx="3" cy="4.4" rx="6.4" ry="3.4"/>' +
          '<g class="cb-peg-top' + (moved ? hop : '') + '"><circle r="6.8" fill="' + sd.color + '" stroke="rgba(0,0,0,.6)" stroke-width="1.2"/><circle r="6.8" fill="url(#cbPegLit)"/><circle cx="-2.2" cy="-2.4" r="1.8" fill="rgba(255,255,255,.75)"/></g></g>';
      });
    });
    const H = g.h + 10, W = H - 10;
    return '<svg class="cb-board-svg" role="img" aria-label="Peg track to ' + v.target + ' points" viewBox="0 0 1000 ' + H + '" preserveAspectRatio="xMidYMid meet">' +
      '<defs><pattern id="cbGrain" width="120" height="11" patternUnits="userSpaceOnUse"><path d="M0 5 Q30 1 60 5 T120 5" stroke="rgba(60,30,10,.16)" stroke-width="1.2" fill="none"/><path d="M0 9 Q40 7 80 9.5 T120 9" stroke="rgba(255,230,190,.08)" stroke-width="1" fill="none"/></pattern>' +
      '<linearGradient id="cbWoodLit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".16" stop-color="#fff" stop-opacity=".05"/><stop offset=".8" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>' +
      '<radialGradient id="cbWoodLamp" cx=".5" cy=".15" r=".8"><stop offset="0" stop-color="#ffe7b8" stop-opacity=".2"/><stop offset="1" stop-color="#ffe7b8" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="cbPegLit" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></radialGradient></defs>' +
      '<rect x="4" y="8" width="992" height="' + W + '" rx="28" class="cb-wood-edge"/>' +
      '<rect x="4" y="2" width="992" height="' + W + '" rx="28" class="cb-wood"/><rect x="4" y="2" width="992" height="' + W + '" rx="28" fill="url(#cbGrain)"/>' +
      '<rect x="4" y="2" width="992" height="' + W + '" rx="28" fill="url(#cbWoodLamp)"/><rect x="4" y="2" width="992" height="' + W + '" rx="28" fill="url(#cbWoodLit)"/>' +
      '<circle cx="62" cy="' + g.mid + '" r="5.5" class="cb-hole cb-fin"/><text x="62" y="' + (g.mid + 21) + '" class="cb-mark" text-anchor="middle">' + v.target + '</text>' +
      strips + holes + marks + pegs + '</svg>';
  }

  // Clean and Maple & Felt share the Long Track geometry. Peg ids stay
  // stable for the count-up flight.
  function cleanBoard(v) {
    const lanes = v.sides.length, nleg = 2;
    const per = (v.target - 1) / nleg;
    const x0 = 116, x1 = 884, start = 62, finish = 62;
    const gap = 18, stride = gap * lanes + 21;
    const top = 26, end = top + stride * (nleg - 1) + (lanes - 1) * gap;
    const y = (i, lane) => top + i * stride + (i % 2 ? lanes - 1 - lane : lane) * gap;
    function point(n, lane) {
      if (n <= 0) return [start + 22, y(0, lane)];
      if (n >= v.target) return [finish, y(nleg - 1, lane)];
      const i = Math.floor((n - 1) / per), j = (n - 1) % per;
      const f = j / (per - 1);
      return [Math.round((i % 2 ? x1 - f * (x1 - x0) : x0 + f * (x1 - x0)) * 10) / 10, y(i, lane)];
    }
    const shape = v.sides.map((sd, lane) => {
      let route = 'M' + start + ',' + y(0, lane) + 'H' + x1;
      for (let i = 1; i < nleg; i++) {
        const where = i % 2 ? x1 : x0, outside = where + (i % 2 ? 31 : -23) * (1 + ((i % 2 ? lanes - 1 - lane : lane) * .1));
        route += 'C' + outside + ',' + y(i - 1, lane) + ' ' + outside + ',' + y(i, lane) + ' ' + where + ',' + y(i, lane);
        route += 'H' + (i === nleg - 1 ? finish : i % 2 ? x0 : x1);
      }
      let html = '<path class="cb-clean-lane" d="' + route + '"/>';
      for (let i = 1; i < v.target; i++) {
        const [x, yy] = point(i,lane);
        html += '<circle class="cb-clean-hole' + (i % 5 === 0 ? ' landmark' : '') + '" data-peg-hole="' + lane + ':' + i + '" cx="' + x + '" cy="' + yy + '" r="' + (i % 5 === 0 ? 3.3 : 2.1) + '"/>';
      }
      html += '<circle class="cb-clean-hole landmark" cx="' + start + '" cy="' + y(0,lane) + '" r="3.5"/>' +
        '<circle class="cb-clean-hole" cx="' + (start + 22) + '" cy="' + y(0,lane) + '" r="3"/>' +
        '<circle class="cb-clean-hole landmark" cx="' + finish + '" cy="' + y(nleg - 1,lane) + '" r="4.1"/>';
      return html;
    }).join('');
    const labels = Array.from({ length: nleg }, (_, i) => '<text class="cb-clean-mark" x="' + (i % 2 ? 40 : 943) + '" y="' + (top + i * stride + gap * (lanes - 1) / 2 + 4) + '" text-anchor="middle">' + ((i + 1) * per) + '</text>').join('');
    const skunkMark = v.target === 121
      ? '<text class="cb-clean-mark tag" x="' + point(90, 0)[0] + '" y="' + (end + 21) + '" text-anchor="middle">SKUNK</text>'
      : '';
    const pegs = v.sides.map((sd, lane) => {
      const front = point(sd.score, lane);
      const prev = sd.moves ? point(sd.prev, lane) : [start, y(0, lane)];
      const ordered = sd.moves % 2 ? [[front, true], [prev, false]] : [[prev, false], [front, true]];
      return ordered.map(([p, on]) => '<g class="cb-peg"' + (on ? ' data-front="' + lane + '" data-score="' + sd.score + '"' : '') +
        ' style="transform:translate(' + p[0] + 'px,' + p[1] + 'px)"><g class="cb-peg-top' + (on && sd.moves ? ' cb-hop h' + (Math.floor((sd.moves - 1) / 2) % 2) : '') + '">' +
        '<circle r="' + (on ? 6.8 : 4.7) + '" fill="' + (on ? sd.color : 'var(--cb-clean-panel)') + '" stroke="' + (on ? 'var(--cb-clean-ink)' : sd.color) + '" stroke-width="' + (on ? 1.45 : 2.15) + '"/>' +
        (on ? '<circle r="2" fill="var(--cb-clean-ink)"/>' : '') + '</g></g>').join('');
    }).join('');
    return '<svg class="cb-board-svg cb-clean-track" role="img" aria-label="Peg track to ' + v.target + ' points" viewBox="0 0 1000 ' + (end + 27) + '">' +
      '<text class="cb-clean-mark tag" x="' + start + '" y="13" text-anchor="middle">START</text>' + shape + labels + skunkMark + pegs +
      '<text class="cb-clean-mark tag" x="' + finish + '" y="' + (end + 21) + '" text-anchor="middle">WIN ' + v.target + '</text></svg>';
  }

  // ---------------------------------------------------------------- pieces
  function pegReceipt(v) {
    const e = v.phase === 'peg' && v.peg && v.peg.scoring;
    const s = e && v.sides[e.side];
    if (!s || s.moves !== e.move || s.score !== e.to) return '';
    const label = e.why === 'the go' ? 'Go' : e.why.replace(/^./, (c) => c.toUpperCase());
    return '<div class="cb-receipt" style="--sc:' + sideColor(v, e.side) + '"><span class="cb-receipt-label">Last peg</span><span class="cb-receipt-side"><i aria-hidden="true"></i>' + esc(s.name) + '</span>' +
      '<span class="cb-receipt-rule">' + esc(label) + (e.count ? ' · count ' + e.count : '') + '</span>' +
      '<strong>+' + e.pts + ' ' + (e.pts === 1 ? 'point' : 'points') + '</strong>' +
      '<span class="cb-receipt-score" aria-label="Score ' + e.from + ' to ' + e.to + '">' + e.from + ' → <b>' + e.to + '</b></span></div>';
  }
  function scoreChips(v) {
    return '<div class="cb-scores">' + v.sides.map((sd, i) =>
      '<div class="cb-sc' + (v.result && v.result.side === i ? ' win' : '') + '" style="--sc:' + sd.color + '"><span class="cb-sc-dot"></span><span class="cb-sc-n">' + esc(sd.name) + '</span><b>' + sd.score + '</b></div>').join('') + '</div>';
  }
  function seat(v, p) {
    const turn = v.phase === 'peg' && v.peg && v.peg.turn === p.id;
    const went = v.phase === 'peg' && v.peg && v.peg.passed.includes(p.id);
    const res = v.show && v.show.results.find((r) => r.kind === 'hand' && r.pid === p.id);
    const tags = [];
    if (p.dealer) tags.push('<span class="cb-tag d">Dealer</span>');
    if (v.phase === 'discard' && p.discarded) tags.push('<span class="cb-tag ok">✓ Sent</span>');
    if (v.phase === 'cut' && p.cutter) tags.push('<span class="cb-tag hot">Cuts</span>');
    if (went) tags.push('<span class="cb-tag">Go</span>');
    if (res) tags.push('<span class="cb-tag ok">' + res.total + '</span>');
    if (!p.connected) tags.push('<span class="cb-tag warn">Away</span>');
    const played = (p.played || []).map((c) => card(c, 'cb-mini')).join('');
    const held = p.cards ? K.backs(p.cards, 'cb-back-mini') : '';
    const tagRow = '<span class="cb-seat-tags">' + tags.join('') + '</span>';
    const maple = themed();
    return '<div class="cb-seat' + (turn ? ' turn' : '') + '" style="--sc:' + sideColor(v, p.side) + '">' +
      '<div class="cb-seat-top">' + PG.avatar(p) + '<span class="cb-seat-n">' + esc(p.name) + '</span>' + (maple ? tagRow : '') + '</div>' +
      '<div class="cb-seat-cards">' + held + (played ? '<span class="cb-played">' + played + '</span>' : '') + (maple ? '' : tagRow) + '</div></div>';
  }
  function deckAndCrib(v) {
    const starter = v.starter ? card(v.starter, 'cb-starter cd-flip') : K.html(null, { back: true, cls: 'cb-starter' });
    return '<div class="cb-side-stack">' +
      '<div class="cb-pile"><div class="cb-stack">' + K.html(null, { back: true, cls: 'cb-deck-under' }) + starter + '</div><span class="cb-cap">' + (v.starter ? 'Starter' : 'Deck') + '</span></div>' +
      '<div class="cb-pile"><div class="cb-stack">' + (v.cribCount ? K.backs(Math.min(4, v.cribCount), 'cb-crib-card') : '<span class="cb-empty"></span>') + '</div><span class="cb-cap">' + cribOwner(v) + '\'s crib</span></div>' +
    '</div>';
  }
  function pegArea(v) {
    const pg = v.peg;
    const seq = pg.seq.map((x, i) => '<div class="cb-sq" style="--i:' + i + '">' + card(x.c, 'cb-big' + (i === pg.seq.length - 1 ? ' cd-land' : '')) + '<span class="cb-by">' + PG.avatar(pl(v, x.by)) + '</span></div>').join('');
    const who = pg.turn ? nm(v, pg.turn) + ' to play' : pg.done ? 'All cards played' : v.starter && !pg.seq.length ? 'Starter is up' : '';
    // The count disc pops each time a card lands (class flips p0/p1), and a
    // "+2" rises off it when that card scored.
    const nPlayed = pg.seq.length + (pg.seqs || []).reduce((a, q) => a + q.cards.length, 0);
    const e = lastEvent(v);
    const burst = e && e.pts && pg.seq.length ? '<span class="cb-burst b' + (e.n % 2) + '" style="--sc:' + (e.side != null ? sideColor(v, e.side) : 'var(--cg-accent)') + '">+' + e.pts + '</span>' : '';
    return '<div class="cb-peg-area">' +
      '<div class="cb-count' + (pg.count >= 25 ? ' hot' : '') + (pg.count === 15 || pg.count === 31 ? ' big' : '') + (nPlayed ? ' p' + (nPlayed % 2) : '') + '"><span>Count</span><b>' + pg.count + '</b><i>of 31</i>' + burst + '</div>' +
      '<div class="cb-seq">' + (seq || '<div class="cb-seq-empty">' + (pg.done ? '' : 'Lay a card') + '</div>') + '</div>' +
      '<div class="cb-who">' + who + '</div></div>';
  }
  // "Fifteen two, fifteen four, and a pair is six."
  function countList(cur) {
    let run = 0;
    const rows = cur.items.map((it, i) => {
      run += it.pts;
      return '<div class="cb-ci" style="--i:' + i + '"><span class="cb-ci-cards">' + it.cards.map(K.chip).join(' ') + '</span><span class="cb-ci-l">' + esc(it.label) + '</span><b>' + run + '</b></div>';
    }).join('');
    return '<div class="cb-ci-list' + (cur.items.length > 6 ? ' many' : '') + '">' + (rows || '<div class="cb-ci nineteen" style="--i:0"><span class="cb-ci-l">Nothing to count. Nineteen!</span><b>0</b></div>') + '</div>';
  }
  function showArea(v) {
    const cur = v.show && v.show.current;
    if (!cur) return '';
    const who = cur.kind === 'crib' ? (cur.pid ? nm(v, cur.pid) + '\'s crib' : 'The crib') : nm(v, cur.pid) + '\'s hand';
    const anim = 'cb-a' + (v.show.idx % 2);
    const tm = countTiming(v);
    return '<div class="cb-show cu ' + anim + (cur.items.length >= 4 ? ' dense' : '') + '" style="--sc:' + sideColor(v, cur.side) + ';--st:' + tm.step.toFixed(2) + 's">' +
      '<div class="cb-show-head">' + (cur.pid ? PG.avatar(pl(v, cur.pid), { cls: 'cb-count-avatar' }) : '') + '<span>' + who + '</span><span class="cb-show-step">' + (v.show.idx + 1) + ' of ' + v.show.steps.length + '</span></div>' +
      '<div class="cb-show-cards">' + cur.cards.map((c, i) => card(c, 'cb-show-card cd-deal', ' style="animation-delay:' + (i * 0.08) + 's"')).join('') +
      '<span class="cb-plus">+</span>' + card(v.starter, 'cb-show-card cb-show-starter') + '</div>' +
      countList(cur) +
      '<div class="cb-show-total" style="--n:' + cur.items.length + '"><span>' + (cur.kind === 'crib' ? 'Crib' : 'Hand') + ' total</span><i class="cb-say"></i><b data-to="' + cur.total + '">' + cur.total + '</b></div>' + nextBar(v) + '</div>';
  }
  // ---- Count-up (Dec 15): each score lights its cards with a rising tick, the total
  // counts up beside them, pops, then flies to the side's peg, which moves when it lands.
  // To drop the fly, set COUNT_FLY to false.
  const COUNT_FLY = true;
  let countMemo = { key: '', step: 0.55 };
  // Seconds per score line, fitted to the time the server gives this hand (fast and bot games run quicker).
  function countTiming(v) {
    const cur = v.show && v.show.current;
    const n = cur ? cur.items.length : 0;
    const key = v.show ? v.show.idx + ':' + v.hand + ':' + v.nextAt : '';
    if (countMemo.key !== key) {
      const dur = v.nextAt ? Math.max(0.5, (v.nextAt - v.now) / 1000) : 4;
      countMemo = { key, step: Math.max(0.08, Math.min(0.55, (dur - 1.9) / Math.max(1, n))) };
    }
    const step = countMemo.step;
    return { step, start: 0.5, end: 0.5 + n * step + 0.15 };
  }
  let countRun = '';
  let countNow = { total: null, say: '', cards: [] };
  const countTimers = [];
  function countUp(el, v) {
    const cur = v.show && v.show.current;
    const key = cur ? v.hand + ':' + v.show.idx : '';
    if (cur && key === countRun) {
      // A redraw mid-count puts the final total back, so show where the count is now.
      const b = el.querySelector('.cb-show-total b'), say = el.querySelector('.cb-show-total .cb-say');
      if (b && countNow.total != null) b.textContent = countNow.total;
      if (say) say.textContent = countNow.say;
      el.querySelectorAll('.cb-show-cards [data-card]').forEach((c) => {
        c.classList.toggle('fx-cb-lit', countNow.cards.includes(c.getAttribute('data-card')));
      });
      return;
    }
    if (!cur) return;
    countRun = key;
    countTimers.splice(0).forEach(clearTimeout);
    const tm = countTiming(v);
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const play = (name, o) => { try { if (window.SFX) SFX.play(name, Object.assign({ force: true }, o)); } catch (e) { /* sound is optional */ } };
    const totalEl = () => el.querySelector('.cb-show-total b');
    const setTotal = (n) => { countNow.total = n; const b = totalEl(); if (b) b.textContent = n; };
    countNow = { total: 0, say: '', cards: [] };
    el.querySelectorAll('.cb-show-total .fx-cb-pop, .cb-show-total .fx-cb-tick, .cb-show-cards .fx-cb-lit').forEach((x) => x.classList.remove('fx-cb-pop', 'fx-cb-tick', 'fx-cb-lit'));
    setTotal(0);
    let run = 0;
    cur.items.forEach((it, i) => {
      countTimers.push(setTimeout(() => {
        run += it.pts;
        countNow.cards = it.cards;
        setTotal(run);
        const say = el.querySelector('.cb-show-total .cb-say');
        countNow.say = (it.kind === 'fifteen' ? '15' : it.label) + ' for ' + run;
        if (say) { say.textContent = (it.kind === 'fifteen' ? '15' : it.label) + ' for ' + run; say.classList.remove('fx-cb-say'); void say.offsetWidth; say.classList.add('fx-cb-say'); }
        el.querySelectorAll('.cb-show-cards [data-card]').forEach((c) => {
          const on = it.cards.includes(c.getAttribute('data-card'));
          c.classList.toggle('fx-cb-lit', on);
        });
        const b = totalEl();
        if (b) { b.classList.remove('fx-cb-tick'); void b.offsetWidth; b.classList.add('fx-cb-tick'); }
        play('ding', { rate: Math.min(2, 0.9 + i * 0.09), vol: 0.55 });
      }, (tm.start + i * tm.step) * 1000));
    });
    // The total pops, the cards go dark, then the number flies to the peg.
    countTimers.push(setTimeout(() => {
      el.querySelectorAll('.cb-show-cards .fx-cb-lit').forEach((c) => c.classList.remove('fx-cb-lit'));
      const say = el.querySelector('.cb-show-total .cb-say');
      countNow.cards = [];
      countNow.say = cur.items.length ? '' : 'Nothing';
      if (say) say.textContent = countNow.say;
      setTotal(cur.total);
      const b = totalEl();
      if (b) b.classList.add('fx-cb-pop');
      if (cur.total) play('cribbage/peg', { vol: 0.9 }); else play('pop', { vol: 0.6 });
      if (!COUNT_FLY || reduced || !cur.total || !b) return;
      const peg = el.querySelector('.cb-peg[data-front="' + cur.side + '"]');
      if (!peg) return;
      const a = b.getBoundingClientRect(), z = peg.getBoundingClientRect();
      const fly = document.createElement('div');
      fly.className = 'cb-fly';
      fly.textContent = '+' + cur.total;
      fly.style.cssText = 'left:' + (a.left + a.width / 2) + 'px;top:' + (a.top + a.height / 2) + 'px;--sc:' + sideColor(v, cur.side);
      document.body.appendChild(fly);
      const dx = z.left + z.width / 2 - (a.left + a.width / 2), dy = z.top + z.height / 2 - (a.top + a.height / 2);
      const anim = fly.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + dx * 0.5 + 'px), calc(-50% + ' + (dy * 0.5 - 60) + 'px)) scale(.8)', opacity: 1, offset: 0.5 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(.35)', opacity: 0.2 }
      ], { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)' });
      anim.onfinish = () => fly.remove();
      setTimeout(() => fly.remove(), 1200);
    }, tm.end * 1000));
  }

  // The countdown bar. Its timing is fixed the first time a deadline is seen, so a
  // later re-render (each new view) does not change the running animation's length,
  // which made the bar jump ahead to the end (Dec 15). A new deadline flips the class
  // so the animation restarts from empty.
  let barMemo = { at: 0, dur: 0, n: 0 };
  function nextBar(v) {
    if (!v.nextAt || v.phase === 'over') return '';
    if (barMemo.at !== v.nextAt) barMemo = { at: v.nextAt, dur: Math.max(0.2, (v.nextAt - v.now) / 1000), n: barMemo.n + 1 };
    const elapsed = Math.min(barMemo.dur, Math.max(0, barMemo.dur - (v.nextAt - v.now) / 1000));
    return '<div class="cb-next"><span class="cb-next-bar cb-a' + (barMemo.n % 2) + '" style="animation-duration:' + barMemo.dur.toFixed(2) + 's;animation-delay:' + (-elapsed).toFixed(2) + 's"></span></div>';
  }
  function cutDealArea(v) {
    const low = Math.min(...v.cutDeal.map((x) => K.order(x.card)));
    return '<div class="cb-cutdeal"><h2>Cut for first deal</h2><p>Low card deals. Aces are low.</p><div class="cb-cd-row">' +
      v.cutDeal.map((x, i) => '<div class="cb-cd' + (x.pid === v.dealer && K.order(x.card) === low ? ' low' : '') + '">' + card(x.card, 'cb-big cd-flip', ' style="animation-delay:' + (0.3 + i * 0.35) + 's"') + '<span class="cb-cd-player">' + PG.avatar(pl(v, x.pid)) + '<span class="cb-cd-name" title="' + nm(v, x.pid) + '">' + nm(v, x.pid) + '</span></span></div>').join('') +
      '</div><p class="cb-cd-res">' + nm(v, v.dealer) + ' deals first</p></div>';
  }
  function discardArea(v) {
    const done = v.players.filter((p) => p.discarded).length;
    return '<div class="cb-msg"><div class="cb-msg-big">Send ' + v.need + ' card' + (v.need > 1 ? 's' : '') + ' to ' + cribOwner(v) + '\'s crib</div>' +
      '<div class="cb-msg-sub">Hand ' + v.hand + ' · ' + done + ' of ' + v.players.length + ' done</div>' +
      '<div class="cb-crib-big">' + (v.cribCount ? K.backs(v.cribCount, 'cb-big cd-deal') : '') + '</div></div>';
  }
  function cutArea(v) {
    return '<div class="cb-msg"><div class="cb-deck-big">' + K.backs(6, 'cb-big') + '</div><div class="cb-msg-big">' + nm(v, v.cutter) + ', cut the deck</div><div class="cb-msg-sub">If the starter is a Jack, ' + nm(v, v.dealer) + ' scores 2 (his heels)</div></div>';
  }
  function overArea(v, api) {
    const r = v.result;
    const w = v.sides[r.side];
    const rows = v.sides.map((sd, i) => ({ sd, i })).sort((a, b) => b.sd.score - a.sd.score).map(({ sd, i }) =>
      '<div class="cb-row player-row" style="--sc:' + sd.color + '"><span class="cb-sc-dot"></span><b>' + esc(sd.name) + '</b><span class="cb-row-s">' + sd.score + '</span>' + (i === r.side ? '<span class="cb-tag ok">Winner</span>' : sd.score < v.target - 30 ? '<span class="cb-tag warn">Skunked</span>' : '') + '</div>').join('');
    const best = (v.stats || []).filter((x) => x.best).sort((a, b) => b.best.total - a.best.total)[0];
    const peg = (v.stats || []).slice().sort((a, b) => b.peg - a.peg)[0];
    return '<div class="cb-over"><div class="cb-over-title">' + esc(w.name) + ' win' + (w.pids.length > 1 ? '' : 's') + '!</div>' +
      (r.doubleSkunk ? '<div class="cb-skunk-badge">Double skunk!</div>' : r.skunk ? '<div class="cb-skunk-badge">Skunk!</div>' : '') +
      '<div class="cb-over-rows">' + rows + '</div>' +
      '<div class="cb-over-stats">' +
      (best ? '<div><span>Best hand</span><b>' + esc(best.name) + ': ' + best.best.total + '</b><span class="cb-mini-hand">' + best.best.cards.map(K.chip).join(' ') + ' + ' + K.chip(best.best.starter) + '</span></div>' : '') +
      (peg ? '<div><span>Top pegger</span><b>' + esc(peg.name) + ': ' + pts(peg.peg) + '</b></div>' : '') +
      '</div>' + (api.isController ? '<div class="cg-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') + '</div>';
  }
  function awayText(v, myId) {
    if (!v.away || v.away.pid === myId) return '';
    const s = Math.max(0, Math.round(((v.away.autoAt || 0) - (v.now || Date.now())) / 1000));
    return nm(v, v.away.pid) + ' looks away. Playing for them in ' + s + 's.';
  }
  function sounds(v, p, api) {
    if (!p || p.phase === undefined) return;
    if (v.phase === 'discard' && (p.phase !== 'discard' || p.hand !== v.hand)) { api.sfx('cribbage/shuffle'); setTimeout(() => api.sfx('cribbage/deal'), 700); return; }
    if (v.cribCount > (p.cribCount || 0)) api.sfx('cribbage/deal');
    if (v.starter && !p.starter) api.sfx('flip');
    const ln = (x) => (x.peg ? x.peg.seq.length + x.peg.seqs.length * 10 : 0);
    if (v.peg && p.peg && ln(v) > ln(p)) api.sfx('cribbage/play');
    if (v.peg && p.peg && ln(v) > ln(p) && (v.peg.count === 15 || v.peg.count === 31)) setTimeout(() => api.sfx('cribbage/count'), 180);
    const e = lastEvent(v), pe = lastEvent(p);
    if (e && (!pe || e.n !== pe.n)) {
      if (e.pts) setTimeout(() => api.sfx('cribbage/peg'), 260);
      else api.sfx('pop');
    }
    if (v.show && (!p.show || v.show.idx !== p.show.idx) && v.show.current) {
      api.sfx('reveal');
      // The count-up (countUp below) plays a rising tick per score and a pop on the total.
      if (v.show.current.total >= 12) setTimeout(() => api.sfx('cheer'), (countTiming(v).end + 0.5) * 1000);
    }
    if (v.phase === 'over' && p.phase !== 'over') api.sfx('win');
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    v = themeView(v);
    sounds(v, api.prev, api);
    const clean = document.body.classList.contains('skin-clean');
    if (v.phase === 'cutdeal') {
      countRun = '';
      countTimers.splice(0).forEach(clearTimeout);
      api.render(el, '<div class="cb-tv cg-lit cg-railed cb-first-stage ph-cutdeal ' + (clean ? 'cb-clean ' : '') +
        tableClass(v) + '" data-card-faces="modern">' + cutDealArea(v) + '</div>');
      return;
    }
    let center = '';
    if (v.phase === 'discard') center = discardArea(v);
    else if (v.phase === 'cut') center = cutArea(v);
    else if (v.phase === 'peg') center = pegArea(v);
    else if (v.phase === 'show') center = showArea(v);
    else if (v.phase === 'over') center = overArea(v, api);
    const away = awayText(v, null);
    const showSide = v.phase === 'peg' || v.phase === 'show' || v.phase === 'cut';
    const log = v.log.slice(-2).map((l) => '<div class="cb-log-l ' + l.kind + '">' + esc(l.text) + '</div>').join('');
    const receipt = pegReceipt(v);
    const pegWait = v.phase === 'show' && v.show && v.show.current ? countTiming(v).end + (COUNT_FLY ? 0.55 : 0) : 0;
    const maple = themed();
    api.render(el, '<div class="cb-tv cg-lit cg-railed ' + (clean ? 'cb-clean ' : '') + tableClass(v) + ' ph-' + v.phase + '" data-card-faces="modern" style="--pegw:' + pegWait.toFixed(2) + 's">' +
      '<div class="cb-top"><div class="cb-title">Cribbage<span>' + (v.hand ? 'Hand ' + v.hand + ' · ' : '') + 'to ' + v.target + '</span></div>' + scoreChips(v) + '</div>' +
      '<div class="cb-board">' + (clean || maple ? cleanBoard(v) : board(v)) + '</div>' +
      '<div class="cb-main">' +
        '<div class="cb-left">' + (showSide ? deckAndCrib(v) : '') + '</div>' +
        '<div class="cb-center">' + center + '</div>' +
        '<div class="cb-right">' + receipt + '<div class="cb-log">' + log + '</div>' + (away ? '<div class="cb-away">' + away + '</div>' : '') +
        (v.phase !== 'show' ? nextBar(v) : '') + '</div>' +
      '</div>' +
      '<div class="cb-seats n' + v.players.length + '">' + v.players.map((p) => seat(v, p)).join('') + '</div>' +
    '</div>');
    if (v.phase === 'show') countUp(el, v); else { countRun = ''; countTimers.splice(0).forEach(clearTimeout); }
  }

  // ---------------------------------------------------------------- phone
  let picked = [];
  let pickKey = '';
  function phone(el, v, api) {
    v = themeView(v);
    const me = v.me || {};
    const myId = api.me && api.me.id;
    const tableBits = phonesOnly(api) ? tableSummary(v) : '';
    const top = '<div class="cb-ph-top">' + v.sides.map((sd, i) => '<span class="cb-ph-sc' + (me.side === i ? ' me' : '') + '" style="--sc:' + sd.color + '"><i></i><span class="cb-ph-scn">' + esc(sd.name) + '</span><b>' + sd.score + '</b></span>').join('') + '<span class="cb-ph-to">to ' + v.target + '</span></div>';
    const away = awayText(v, myId);
    let body = '';
    if (!me.seated) {
      body = '<div class="cb-ph-msg"><b>You are watching</b><span>Cribbage seats 4. You\'re in next game.</span></div>';
    } else if (v.phase === 'cutdeal') {
      const mine = v.cutDeal.find((x) => x.pid === myId);
      body = '<div class="cb-ph-msg"><b>Cut for first deal</b>' + (mine ? '<div class="cb-ph-one">' + card(mine.card, 'cd-flip') + '</div>' : '') + '<span>' + nm(v, v.dealer) + ' deals first</span></div>';
    } else if (v.phase === 'discard') {
      body = discardPhone(v, me, api);
    } else if (v.phase === 'cut') {
      body = v.cutter === myId
        ? '<div class="cb-ph-msg"><b>Your cut</b><span>Tap to cut the deck and turn the starter.</span><button class="btn btn-big cb-btn" data-act="cut">Cut the deck</button></div>' + handRow(me.hand, null, false)
        : '<div class="cb-ph-msg"><b>' + nm(v, v.cutter) + ' is cutting</b><span>Your hand</span></div>' + handRow(me.hand, null, false);
    } else if (v.phase === 'peg') {
      body = pegPhone(v, me);
    } else if (v.phase === 'show') {
      body = showPhone(v, me, myId, phonesOnly(api));
    } else if (v.phase === 'over') {
      const w = v.sides[v.result.side];
      const won = w.pids.includes(myId);
      body = '<div class="cb-ph-msg big"><b>' + (won ? 'You win!' : esc(w.name) + ' win' + (w.pids.length > 1 ? '' : 's')) + '</b>' + (v.result.skunk ? '<span class="cb-skunk-badge sm">' + (v.result.doubleSkunk ? 'Double skunk' : 'Skunk') + '</span>' : '') +
        '<span>' + v.sides.map((sd) => esc(sd.name) + ' ' + sd.score).join(' · ') + '</span></div>' +
        (api.isHost ? '<div class="row cg-ph-over"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    }
    const firstDeal = v.phase === 'cutdeal';
    api.render(el, '<div class="cb-ph ' + (document.body.classList.contains('skin-clean') ? 'cb-clean ' : '') + tableClass(v) +
      (firstDeal ? ' cb-ph-first' : '') + '" data-card-faces="modern">' + (firstDeal ? '' : top) + (away ? '<div class="cb-away ph">' + away + '</div>' : '') + tableBits + body + '</div>');
  }
  const phonesOnly = (api) => api.mode === 'phones';
  function tableSummary(v) {
    if (!v.starter && v.phase !== 'peg') return '';
    return '<div class="cb-ph-table">' + (v.starter ? '<span class="cb-ph-st">' + card(v.starter, 'cb-ph-mini') + '<i>Starter</i></span>' : '') +
      (v.events.length ? '<span class="cb-ph-ev">' + esc(lastEvent(v).text) + '</span>' : '') + '</div>';
  }
  function handRow(hand, opts, tappable) {
    opts = opts || {};
    const size = (hand || []).length;
    return '<div class="cg-hand n' + size + '" style="--cb-hand-size:' + Math.max(1, size) + '">' + (hand || []).map((c) => {
      const sel = opts.sel && opts.sel.includes(c);
      const dim = opts.playable && !opts.playable.includes(c);
      const h = opts.hints && opts.hints[c];
      const attrs = tappable && !dim ? ' data-pick="' + c + '"' + (opts.act ? ' data-act="' + opts.act + '"' : '') : '';
      return '<span class="cg-slot">' + card(c, (sel ? 'cd-sel' : '') + (dim ? ' cd-dim' : '') + (opts.playable && !dim ? ' cd-glow' : ''), attrs) +
        (opts.hints ? '<span class="cg-hint">' + (h ? (h.pts ? esc(h.text) + ' +' + h.pts : h.count) : '') + '</span>' : '') + '</span>';
    }).join('') + '</div>';
  }
  function discardPhone(v, me, api) {
    if (me.discarded) {
      const waiting = v.players.filter((p) => !p.discarded).map((p) => esc(p.name)).join(', ');
      return '<div class="cb-ph-msg"><b>Sent to the crib</b><span>Waiting on ' + waiting + '</span></div>' + handRow(me.hand, null, false);
    }
    const key = v.hand + ':' + me.hand.join('');
    if (key !== pickKey) { picked = []; pickKey = key; }
    picked = picked.filter((c) => me.hand.includes(c));
    const ready = picked.length === v.need;
    return '<div class="cb-ph-msg"><b>Pick ' + v.need + ' for ' + (me.myCrib ? 'your' : cribOwner(v) + '\'s') + ' crib</b></div>' +
      handRow(me.hand, { sel: picked }, true) +
      '<div class="cb-ph-act"><button class="btn btn-big cb-btn" data-act="discard" data-need="' + v.need + '" data-cards="' + picked.join(',') + '"' + (ready ? '' : ' disabled') + '>' +
      (ready ? 'Send to the crib' : 'Tap ' + (v.need - picked.length) + ' more card' + (v.need - picked.length > 1 ? 's' : '')) + '</button></div>';
  }
  function pegPhone(v, me) {
    const pg = v.peg;
    const head = '<div class="cb-ph-count"><span class="cb-ph-count-disc"><small>Count</small><b>' + pg.count + '</b></span><span class="cb-ph-seqs">' + pg.seq.map((x) => card(x.c, 'cb-ph-mini')).join('') + '</span></div>' + pegReceipt(v);
    if (me.myTurn) {
      // Tap a card to lift it, then tap Play. One stray tap never lays a card.
      const key = 'peg:' + v.hand + ':' + me.hand.join('') + ':' + pg.count;
      if (key !== pickKey) { picked = []; pickKey = key; }
      picked = picked.filter((c) => me.playable.includes(c)).slice(-1);
      if (!picked.length && me.playable.length === 1) picked = [me.playable[0]];
      const up = picked[0];
      return head + '<div class="cb-ph-msg turn"><b>Your turn</b><span>Tap a card, then Play. ' + (me.playable.length < me.hand.length ? 'Grey cards go over 31.' : '') + '</span></div>' +
        handRow(me.hand, { playable: me.playable, hints: v.hints ? me.hints : null, sel: picked }, true) +
        '<div class="cb-ph-act"><button class="btn btn-big cb-btn" data-act="play" data-card="' + (up || '') + '"' + (up ? '' : ' disabled') + '>' + (up ? 'Play ' + K.label(up) : 'Pick a card') + '</button></div>';
    }
    const went = pg.passed.includes(me.id);
    const msg = !me.hand.length ? 'All your cards are down' : went ? 'Go: you can\'t play under 31' : pg.turn ? nm(v, pg.turn) + ' to play' : pg.done ? 'Counting next' : 'Starter is up';
    return head + '<div class="cb-ph-msg"><b>' + msg + '</b></div>' + handRow(me.hand, null, false);
  }
  function showPhone(v, me, myId, all) {
    const cur = v.show && v.show.current;
    const mine = v.show && v.show.results.find((r) => r.kind === 'hand' && r.pid === myId);
    let head = '';
    if (cur) {
      const who = cur.kind === 'crib' ? 'Crib' : cur.pid === myId ? 'Your hand' : nm(v, cur.pid);
      head = '<div class="cb-ph-msg"><b>Counting: ' + who + '</b><span>' + cur.total + ' point' + (cur.total === 1 ? '' : 's') + '</span></div>';
    }
    const list = cur && (cur.pid === myId || all) ? '<div class="cb-ph-count-list">' + countList(cur) + '</div>' : '';
    return head + list + '<div class="cb-ph-mine"><span>Your hand' + (mine ? ': <b>' + mine.total + '</b>' : '') + '</span>' + handRow(me.kept || [], null, false) + '</div>';
  }

  // Tapping a card in the crib pick toggles it (local only, no server call).
  document.addEventListener('click', (e) => {
    const c = e.target.closest('.cb-ph [data-pick]');
    if (!c || c.hasAttribute('data-act')) return;
    const id = c.getAttribute('data-pick');
    picked = picked.includes(id) ? picked.filter((x) => x !== id) : picked.concat(id);
    const root = c.closest('.cb-ph');
    const play = root && root.querySelector('[data-act="play"]');
    if (play) {
      picked = [id];
      root.querySelectorAll('.cg-hand .cd[data-pick]').forEach((x) => x.classList.toggle('cd-sel', x.getAttribute('data-pick') === id));
      play.disabled = false;
      play.setAttribute('data-card', id);
      play.textContent = 'Play ' + K.label(id);
      return;
    }
    const btn = root && root.querySelector('[data-act="discard"]');
    const need = btn ? Number(btn.getAttribute('data-need')) || 1 : 1;
    if (picked.length > need) picked = picked.slice(-need);
    root.querySelectorAll('.cg-hand .cd[data-pick]').forEach((x) => x.classList.toggle('cd-sel', picked.includes(x.getAttribute('data-pick'))));
    if (btn) {
      const ready = picked.length === need;
      btn.disabled = !ready;
      btn.setAttribute('data-cards', picked.join(','));
      btn.textContent = ready ? 'Send to the crib' : 'Tap ' + (need - picked.length) + ' more card' + (need - picked.length > 1 ? 's' : '');
    }
  });

  PG.register('cribbage', {
    art, tv, phone,
    quietPhases: true,
    music(v) { return v.phase === 'over' ? 'results' : 'cg-cribbage'; }
  });
})();
