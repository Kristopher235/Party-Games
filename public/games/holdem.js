// Texas Hold'em screens. TV = the poker table: seats around an oval, the
// board, the pot, every bet in front of the player who made it, and the
// showdown with hand names. Phone = your two cards (private), your best hand,
// and big buttons: fold, check or call, raise with a slider, all in.
// Play chips only. Nothing here is real money.
(function () {
  const esc = PG.esc;
  const K = window.CARDS;
  const card = (c, cls, attrs) => K.html(c, { cls, attrs });
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const pl = (v, id) => v.players.find((p) => p.id === id) || { id, name: 'Someone' };
  const nm = (v, id) => esc(pl(v, id).name);
  const STREET = { preflop: 'Before the flop', flop: 'The flop', turn: 'The turn', river: 'The river', showdown: 'Showdown' };

  // Logo: two hole cards (A♠ K♥) on blue felt with a short stack of chips.
  function art() {
    const chip = (x, y, c) => '<g transform="translate(' + x + ' ' + y + ')"><ellipse rx="17" ry="6" cy="3" fill="#0b1a2b"/><ellipse rx="17" ry="6" fill="' + c + '"/><ellipse rx="11" ry="3.8" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="4 3"/></g>';
    return '<svg viewBox="0 0 200 125" role="img" aria-label="Texas Hold\'em">' +
      '<defs><radialGradient id="heArtF" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#2e6a9e"/><stop offset="1" stop-color="#173a5c"/></radialGradient></defs>' +
      '<rect width="200" height="125" fill="url(#heArtF)"/>' +
      '<ellipse cx="100" cy="128" rx="120" ry="40" fill="none" stroke="#c9a45c" stroke-width="3" opacity=".7"/>' +
      [0, 1, 2, 3].map((i) => chip(150, 96 - i * 7, i % 2 ? '#F4EFE6' : '#c0392b')).join('') +
      [0, 1, 2].map((i) => chip(176, 102 - i * 7, '#1F4E79')).join('') +
      '<g transform="translate(46 22) rotate(-10)"><rect width="48" height="68" rx="5" fill="#fffdf8" stroke="#1d1b22" stroke-width="2"/>' +
      '<text x="7" y="19" font-family="Georgia,serif" font-weight="900" font-size="17" fill="#1d1b22">A</text><text x="24" y="50" font-size="26" text-anchor="middle" fill="#1d1b22">♠</text></g>' +
      '<g transform="translate(80 16) rotate(8)"><rect width="48" height="68" rx="5" fill="#fffdf8" stroke="#1d1b22" stroke-width="2"/>' +
      '<rect x="6" y="6" width="36" height="56" rx="3" fill="#f6e2b8" stroke="#1d1b22" stroke-width="1.4"/>' +
      '<text x="24" y="44" font-family="Georgia,serif" font-weight="900" font-size="28" text-anchor="middle" fill="#c0262d">K</text>' +
      '<text x="12" y="19" font-size="10" text-anchor="middle" fill="#c0262d">♥</text></g>' +
      '</svg>';
  }

  // Seat spots around the oval, starting bottom middle and going clockwise.
  function spots(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
      const x = 50 + 46 * Math.cos(a), y = 50 + 43 * Math.sin(a);
      // Seats at the top and bottom keep their bet beside their cards, so it
      // never sits on the board or the "to act" line.
      if (Math.abs(Math.cos(a)) < 0.35) out.push({ x, y, bx: x + 10, by: y + (Math.sin(a) > 0 ? -7 : 7) });
      else out.push({ x, y, bx: 50 + 30 * Math.cos(a), by: 50 + 26 * Math.sin(a) });
    }
    return out;
  }
  function chipStack(amount) {
    const n = Math.max(1, Math.min(5, Math.ceil(Math.log10(Math.max(1, amount)))));
    return '<span class="he-stack">' + Array.from({ length: n }, (_, i) => '<i style="--i:' + i + '"></i>').join('') + '</span>';
  }
  function seat(v, p, sp) {
    const turn = v.turn === p.id;
    const sd = v.showdown;
    const win = sd && sd.winners.includes(p.id);
    let cards = '';
    if (p.shown) cards = p.shown.map((c) => card(c, 'he-hole cd-flip' + (win && p.hand && p.hand.cards.includes(c) ? ' cd-glow' : ''))).join('');
    else if (p.cards) cards = K.backs(p.cards, 'he-hole');
    const tags = [];
    if (p.button) tags.push('<span class="he-dealer">D</span>');
    if (p.out && !p.inHand) tags.push('<span class="he-tag warn">Out</span>');
    else if (p.act && !win) tags.push('<span class="he-tag' + (p.act === 'Fold' || p.act === 'Left' ? ' dim' : p.act === 'All in' ? ' hot' : '') + '">' + esc(p.act) + '</span>');
    if (!p.connected) tags.push('<span class="he-tag warn">Away</span>');
    const handName = sd && !sd.fold && p.hand ? '<span class="he-hand-name' + (win ? ' win' : '') + '">' + esc(p.hand.name) + '</span>' : '';
    const won = win && p.won ? '<span class="he-won">+' + fmt(p.won) + '</span>' : '';
    return '<div class="he-seat' + (turn ? ' turn' : '') + (p.folded ? ' folded' : '') + (p.out && !p.inHand ? ' busted' : '') + (win ? ' win' : '') + '" style="left:' + sp.x.toFixed(2) + '%;top:' + sp.y.toFixed(2) + '%;--pc:' + (p.color || '#888') + '">' +
      '<div class="he-cards">' + cards + '</div>' +
      '<div class="he-plate">' + PG.avatar(p) + '<div class="he-who"><span class="he-n">' + esc(p.name) + '</span><b class="he-chips">' + fmt(p.chips) + '</b></div>' + tags.join('') + '</div>' +
      handName + won + '</div>' +
      (p.bet ? '<div class="he-bet" style="left:' + sp.bx.toFixed(2) + '%;top:' + sp.by.toFixed(2) + '%">' + chipStack(p.bet) + '<b>' + fmt(p.bet) + '</b></div>' : '');
  }
  function boardRow(v) {
    const slots = [];
    for (let i = 0; i < 5; i++) slots.push(v.board[i] ? card(v.board[i], 'he-board cd-flip', ' style="animation-delay:' + ((i < 3 && v.board.length === 3 ? i : 0) * 0.15) + 's"') : '<span class="he-slot"></span>');
    return '<div class="he-board-row">' + slots.join('') + '</div>';
  }
  function potText(v) {
    if (v.showdown) {
      return v.showdown.pots.map((pt, i) => '<span class="he-pot-line">' + (v.showdown.pots.length > 1 ? (i ? 'Side pot ' : 'Main pot ') : 'Pot ') + fmt(pt.amt) + ': ' + pt.winners.map((w) => nm(v, w)).join(' and ') + '</span>').join('');
    }
    const side = v.pots && v.pots.length > 1 ? '<span class="he-pot-side">' + v.pots.map((pt, i) => (i ? 'Side ' : 'Main ') + fmt(pt.amt)).join(' · ') + '</span>' : '';
    return '<span class="he-pot-main">Pot <b>' + fmt(v.pot) + '</b></span>' + side;
  }
  function callout(v) {
    const e = v.events && v.events[v.events.length - 1];
    if (!e) return '';
    return '<div class="he-callout he-a' + (e.n % 2) + ' k-' + e.kind + '">' + (e.pid ? PG.avatar(pl(v, e.pid)) + '<b>' + nm(v, e.pid) + '</b> ' : '') + '<span>' + esc(e.text) + '</span></div>';
  }
  function awayText(v, myId) {
    if (!v.away || v.away.pid === myId) return '';
    const s = Math.max(0, Math.round(((v.away.autoAt || 0) - (v.now || Date.now())) / 1000));
    return nm(v, v.away.pid) + ' looks away. Auto check or fold in ' + s + 's.';
  }
  function overArea(v) {
    const r = v.result;
    const rows = r.order.slice(0, 10).map((pid, i) => {
      const p = pl(v, pid);
      return '<div class="he-row player-row' + (r.winners.includes(pid) ? ' win' : '') + '"><span class="he-place">' + (i + 1) + '</span>' + PG.avatar(p) + '<b>' + esc(p.name) + '</b><span class="he-row-c">' + (p.chips ? fmt(p.chips) + ' chips' : 'Out') + '</span></div>';
    }).join('');
    return '<div class="he-over"><div class="he-over-title">' + r.winners.map((w) => nm(v, w)).join(' and ') + ' win' + (r.winners.length > 1 ? '' : 's') + '!</div>' +
      '<div class="he-over-sub">' + fmt(v.hand) + ' hands played · play chips only</div><div class="he-over-rows">' + rows + '</div></div>';
  }

  // ---------------------------------------------------------------- sounds
  function sounds(v, p, api) {
    if (!p || p.phase === undefined) return;
    if (v.hand !== p.hand) { api.sfx('cg-shuffle'); setTimeout(() => api.sfx('cg-deal'), 650); return; }
    if (v.board.length > (p.board || []).length) api.sfx('flip');
    const la = v.lastAction, pa = p.lastAction;
    if (la && (!pa || la.n !== pa.n)) {
      if (/Call|Bet|Raise|All in/.test(la.act)) api.sfx('cg-chips'); else api.sfx('pop');
      if (la.act === 'All in') setTimeout(() => api.sfx('reveal'), 250);
    }
    if (v.showdown && !p.showdown) { if (!v.showdown.fold) api.sfx('reveal'); setTimeout(() => api.sfx('cg-chips'), 700); }
    if (v.phase === 'over' && p.phase !== 'over') api.sfx('win');
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    sounds(v, api.prev, api);
    const sp = spots(v.players.length);
    const away = awayText(v, null);
    const blinds = 'Blinds ' + fmt(v.sb) + ' / ' + fmt(v.bb) + (v.rise ? ' · level ' + v.level : '');
    const turnName = v.turn ? nm(v, v.turn) + ' to act' + (v.cur ? ' · ' + fmt(v.cur) + ' to call' : '') : '';
    const center = v.phase === 'over' ? overArea(v) :
      '<div class="he-center"><div class="he-street">' + (STREET[v.street] || '') + '</div>' + boardRow(v) + '<div class="he-pot">' + potText(v) + '</div><div class="he-turn">' + turnName + '</div></div>';
    const log = v.log.slice(-4).map((l) => '<div class="he-log-l ' + l.kind + '">' + esc(l.text) + '</div>').join('');
    api.render(el, '<div class="he-tv ' + K.tableClass(v) + (v.phase === 'over' ? ' over' : '') + '">' +
      '<div class="he-top"><div class="he-title">Texas Hold\'em<span>' + (v.hand ? 'Hand ' + v.hand + ' · ' : '') + blinds + '</span></div>' + callout(v) + '<div class="he-play">Play chips only</div></div>' +
      '<div class="he-room"><div class="he-felt"><div class="he-rail"></div>' + center + '</div>' +
        (v.phase === 'over' ? '' : v.players.map((p, i) => seat(v, p, sp[i])).join('')) +
      '</div>' +
      '<div class="he-foot"><div class="he-log">' + log + '</div>' + (away ? '<div class="he-away">' + away + '</div>' : '') +
        (v.nextAt && v.phase !== 'over' ? '<div class="he-next"><span class="he-next-bar he-a' + (v.hand % 2) + (v.board.length % 2 ? 'x' : '') + '" style="animation-duration:' + Math.max(0.2, (v.nextAt - v.now) / 1000) + 's"></span></div>' : '') + '</div>' +
    '</div>');
  }

  // ---------------------------------------------------------------- phone
  let raiseTo = 0;
  let raiseKey = '';
  function phone(el, v, api) {
    const me = v.me || {};
    const myId = api.me && api.me.id;
    let body = '';
    if (!me.seated) {
      body = '<div class="he-ph-msg"><b>You are watching</b><span>Hold\'em seats 10. You\'re in next game.</span></div>';
    } else if (v.phase === 'over') {
      const won = v.result.winners.includes(myId);
      const place = v.result.order.indexOf(myId) + 1;
      body = '<div class="he-ph-msg big"><b>' + (won ? 'You win!' : 'You finished #' + place) + '</b><span>' + v.result.winners.map((w) => nm(v, w)).join(' and ') + ' took the table.</span></div>';
    } else if (me.out && !me.inHand) {
      body = '<div class="he-ph-msg"><b>Out of chips</b><span>Watch the TV. You\'re back in next game.</span></div>';
    } else {
      body = holePhone(v, me) + actPhone(v, me);
    }
    const away = awayText(v, myId);
    const tableBits = api.mode === 'phones' && me.seated && v.phase !== 'over' ? '<div class="he-ph-table">' + (v.board.length ? v.board.map((c) => card(c, 'he-ph-mini')).join('') : '<span>No cards on the table yet</span>') + '<b>Pot ' + fmt(v.pot) + '</b></div>' : '';
    api.render(el, '<div class="he-ph ' + K.tableClass(v) + '">' +
      '<div class="he-ph-top"><span class="he-ph-chips">' + (me.seated ? '<i></i>' + fmt(me.chips) + ' chips' : '') + '</span><span class="he-ph-bl">' + fmt(v.sb) + ' / ' + fmt(v.bb) + '</span><span class="he-ph-pot">Pot ' + fmt(v.pot) + '</span></div>' +
      (away ? '<div class="he-away ph">' + away + '</div>' : '') + tableBits + body + '</div>');
  }
  function holePhone(v, me) {
    const sd = v.showdown;
    const won = sd && sd.winners.includes(me.id);
    const cls = me.folded ? 'cd-dim' : '';
    const label = me.folded ? 'You folded' : sd ? (won ? 'You win ' + fmt(v.players.find((p) => p.id === me.id).won) + '!' : sd.fold ? 'Hand over' : 'Not this time') : me.best || ' ';
    return '<div class="he-ph-hole' + (won ? ' win' : '') + '">' + me.hole.map((c) => card(c, cls + ' cd-deal')).join('') + '</div>' +
      '<div class="he-ph-best">' + esc(label) + '</div>';
  }
  function actPhone(v, me) {
    const sd = v.showdown;
    if (sd) {
      const canShow = sd.fold && sd.winners.includes(me.id) && !v.players.find((p) => p.id === me.id).shown;
      return '<div class="he-ph-wait">' + (canShow ? '<button class="btn he-btn ghost" data-act="show">Show my cards</button>' : '<span>Next hand soon</span>') + '</div>';
    }
    if (!me.myTurn) {
      const msg = me.folded ? 'Wait for the next hand' : me.allIn ? 'You\'re all in. Good luck!' : v.turn ? nm(v, v.turn) + ' to act' : 'Dealing';
      return '<div class="he-ph-wait"><span>' + msg + '</span></div>';
    }
    const key = v.hand + ':' + v.street + ':' + v.cur;
    if (key !== raiseKey) { raiseKey = key; raiseTo = me.minTo; }
    raiseTo = Math.max(me.minTo, Math.min(me.maxTo, raiseTo));
    const callLbl = me.canCheck ? 'Check' : me.owe >= me.chips ? 'Call all in ' + fmt(me.owe) : 'Call ' + fmt(me.owe);
    const raiseLbl = (v.cur ? 'Raise to ' : 'Bet ') + fmt(raiseTo);
    const half = Math.min(me.maxTo, Math.max(me.minTo, v.cur + Math.round((v.pot + me.owe) / 2)));
    const raise = me.canRaise && me.maxTo > me.minTo
      ? '<div class="he-ph-raise" data-min="' + me.minTo + '" data-max="' + me.maxTo + '" data-step="' + v.sb + '" data-verb="' + (v.cur ? 'Raise to ' : 'Bet ') + '">' +
        '<div class="he-presets"><button class="he-pre" data-to="' + me.minTo + '">Min</button><button class="he-pre" data-to="' + half + '">½ pot</button><button class="he-pre" data-to="' + me.potTo + '">Pot</button></div>' +
        '<input type="range" class="he-range" min="' + me.minTo + '" max="' + me.maxTo + '" step="' + v.sb + '" value="' + raiseTo + '">' +
        '<button class="btn he-btn raise" data-act="raise" data-to="' + raiseTo + '">' + raiseLbl + '</button></div>'
      : '';
    return '<div class="he-ph-act"><div class="he-ph-turn">Your turn' + (me.owe ? ': ' + fmt(me.owe) + ' to call' : '') + '</div>' + raise +
      '<div class="he-ph-row"><button class="btn he-btn fold" data-act="fold">Fold</button><button class="btn he-btn call" data-act="' + (me.canCheck ? 'check' : 'call') + '">' + callLbl + '</button></div>' +
      (me.canRaise || me.owe < me.chips ? '<button class="btn he-btn allin" data-act="allin">All in (' + fmt(me.maxTo) + ')</button>' : '') + '</div>';
  }
  // Slider and presets change the raise amount locally; the Raise button sends it.
  function setRaise(box, to) {
    const min = Number(box.dataset.min), max = Number(box.dataset.max), step = Number(box.dataset.step) || 1;
    to = Math.max(min, Math.min(max, to === max ? max : Math.round(to / step) * step));
    raiseTo = to;
    const r = box.querySelector('.he-range'); if (r && Number(r.value) !== to) r.value = to;
    const b = box.querySelector('[data-act="raise"]');
    if (b) { b.setAttribute('data-to', to); b.textContent = (to === max ? 'All in ' : box.dataset.verb) + fmt(to); }
  }
  document.addEventListener('input', (e) => {
    if (!e.target.classList || !e.target.classList.contains('he-range')) return;
    setRaise(e.target.closest('.he-ph-raise'), Number(e.target.value));
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.he-ph .he-pre');
    if (!b) return;
    setRaise(b.closest('.he-ph-raise'), Number(b.dataset.to));
  });

  PG.register('holdem', {
    art, tv, phone,
    quietPhases: true,
    music(v) { return v.phase === 'over' ? 'results' : 'chill'; }
  });
})();
