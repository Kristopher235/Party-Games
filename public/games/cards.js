// Shared playing cards for the Card Games section (Cribbage, Texas Hold'em,
// President). Draws real-looking cards as HTML (pip layouts, face cards,
// patterned backs), the phone hand, and the table looks (felt colors) that
// every card game shares. Server side twin: games/_cards.js.
//
// A card is 'AS', 'TH', 'QD', '5C' (rank + suit).
window.CARDS = (function () {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANKS = 'A23456789TJQK';
  const RANK_NAME = { A: 'Ace', T: 'Ten', J: 'Jack', Q: 'Queen', K: 'King' };
  const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
  const fullName = (c) => (RANK_NAME[c[0]] || c[0]) + ' of ' + SUIT_NAME[c[1]];
  const rankLabel = (c) => (c[0] === 'T' ? '10' : c[0]);
  const isRed = (c) => c[1] === 'H' || c[1] === 'D';
  const order = (c) => RANKS.indexOf(c[0]) + 1;
  const label = (c) => rankLabel(c) + SUIT[c[1]];
  // Pip spots for 2..10, as [x%, y%, flipped] in a 3-column layout.
  const L = 28, M = 50, R = 72, T = 18, B = 82;
  const PIPS = {
    2: [[M, T], [M, B, 1]],
    3: [[M, T], [M, 50], [M, B, 1]],
    4: [[L, T], [R, T], [L, B, 1], [R, B, 1]],
    5: [[L, T], [R, T], [M, 50], [L, B, 1], [R, B, 1]],
    6: [[L, T], [R, T], [L, 50], [R, 50], [L, B, 1], [R, B, 1]],
    7: [[L, T], [R, T], [M, 34], [L, 50], [R, 50], [L, B, 1], [R, B, 1]],
    8: [[L, T], [R, T], [M, 34], [L, 50], [R, 50], [M, 66, 1], [L, B, 1], [R, B, 1]],
    9: [[L, T], [R, T], [L, 39], [R, 39], [M, 50], [L, 61, 1], [R, 61, 1], [L, B, 1], [R, B, 1]],
    10: [[L, T], [R, T], [M, 29], [L, 39], [R, 39], [L, 61, 1], [R, 61, 1], [M, 71, 1], [L, B, 1], [R, B, 1]]
  };
  const FACE = { J: 'Jack', Q: 'Queen', K: 'King' };

  function face(c) {
    const r = c[0];
    const s = SUIT[c[1]];
    if (r === 'A') return '<span class="cd-ace">' + s + '</span>';
    if (FACE[r]) {
      // Framed court card: big letter, crown/band, suit in both corners of the frame.
      return '<span class="cd-court cd-' + r + '"><span class="cd-crt-band"></span><span class="cd-crt-l">' + r + '</span>' +
        '<span class="cd-crt-s a">' + s + '</span><span class="cd-crt-s b">' + s + '</span></span>';
    }
    const n = Number(rankLabel(c));
    return (PIPS[n] || []).map((p) => '<span class="cd-pip' + (p[2] ? ' fl' : '') + '" style="left:' + p[0] + '%;top:' + p[1] + '%">' + s + '</span>').join('');
  }

  // One card. opts: { back, cls, attrs, title, small }
  function html(c, opts) {
    opts = opts || {};
    const cls = ['cd'];
    if (opts.cls) cls.push(opts.cls);
    if (opts.back || !c) {
      cls.push('cd-back');
      return '<span class="' + cls.join(' ') + '" role="img" aria-label="Face-down card"' + (opts.attrs || '') + '><span class="cd-back-in" aria-hidden="true"></span></span>';
    }
    cls.push(isRed(c) ? 'cd-red' : 'cd-black');
    if (opts.faceArt) {
      const art = opts.faceArt(c);
      if (art) return '<span class="' + cls.join(' ') + '" data-card="' + c + '" role="img" aria-label="' +
        fullName(c) + '" title="' + (opts.title || label(c)) + '"' + (opts.attrs || '') + '>' + art + '</span>';
    }
    const corner = '<span class="cd-rk">' + rankLabel(c) + '</span><span class="cd-st">' + SUIT[c[1]] + '</span>';
    return '<span class="' + cls.join(' ') + '" data-card="' + c + '" role="img" aria-label="' + fullName(c) + '" title="' + (opts.title || label(c)) + '"' + (opts.attrs || '') + '>' +
      '<span class="cd-cn tl">' + corner + '</span><span class="cd-face" aria-hidden="true">' + face(c) + '</span><span class="cd-cn br">' + corner + '</span></span>';
  }
  // A row of face-down cards (how many cards someone holds).
  function backs(n, cls) {
    let out = '';
    for (let i = 0; i < n; i++) out += html(null, { back: true, cls: cls || '' });
    return '<span class="cd-backs">' + out + '</span>';
  }
  // Inline text label with a colored suit: "Q♦".
  function chip(c) { return '<b class="cd-chip ' + (isRed(c) ? 'cd-red' : 'cd-black') + '">' + label(c) + '</b>'; }

  // Table look (felt + wood + card back), shared by every card game. The
  // value comes from the game's "table" setting; the class goes on the game's
  // TV and phone root.
  const TABLES = [
    { value: 'sage', label: 'Sage felt and maple' },
    { value: 'midnight', label: 'Midnight and brass' },
    { value: 'oxblood', label: 'Oxblood leather' },
    { value: 'lodge', label: 'Lodge (wood and plaid)' }
  ];
  const tableClass = (v) => 'cg-table cg-t-' + (v?.table === 'neon' || TABLES.some((t) => t.value === v?.table) ? v.table : 'sage');

  return { html, backs, chip, label, isRed, order, SUIT, TABLES, tableClass };
})();
