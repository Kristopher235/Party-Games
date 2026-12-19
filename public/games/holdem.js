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

  // Shared transparent game mark for the hub, lobby and QR join.
  function art() { return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 125\" data-logo-fit=\"round\" role=\"img\" aria-label=\"Poker\"><circle cx=\"100\" cy=\"64\" r=\"48\" fill=\"#233c54\"/><circle cx=\"100\" cy=\"61\" r=\"47\" fill=\"#395f79\" stroke=\"#eee0bd\" stroke-width=\"2.3\"/><circle cx=\"100\" cy=\"61\" r=\"40\" fill=\"none\" stroke=\"#eee0bd\" stroke-width=\"10\" stroke-dasharray=\"17 24.89\" transform=\"rotate(-90 100 61)\"/><circle cx=\"100\" cy=\"61\" r=\"30\" fill=\"#eee0bd\"/><path d=\"M0-10C-4-5-9-2-9 2c0 4 5 6 8 2-1 4-2 6-4 7H5c-2-1-3-3-4-7 3 4 8 2 8-2 0-4-5-7-9-12Z\" transform=\"translate(100 60) scale(2.35)\" fill=\"#233c54\"/></svg>"; }

  // Seat spots around the oval, starting bottom middle and going clockwise.
  const TV_TABLES = new Set(['club-oval']);
  function spots(n, layout) {
    if (layout) {
      if (n === 2) return [{x:50,y:85,bx:62,by:79},{x:50,y:12,bx:62,by:19}];
      // Clockwise order is immutable. Large tables use two parallel sides and
      // enough space around the ends that chip commitments don't cover names.
      const counts = [Math.floor((n-2)/2), Math.ceil((n-2)/2)];
      const fix = counts.map(k => Array.from({length:k},(_,i)=> k===1 ? 50 : 22+ i*56/(k-1)));
      const rail = [[9,50], ...fix[0].map(x=>[x,11]), [91,50], ...fix[1].slice().reverse().map(x=>[x,88])];
      const start = 2+counts[0]+Math.floor((counts[1]-1)/2);
      return rail.map((_,i)=>{
        const [x,y]=rail[(i+start)%n];
        const far = y<30, cap = y===50;
        return {x,y,bx:cap?x+(x<50?12:-12):x,by:cap?y:y+(far?15:-16),far,cap};
      });
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
      const x = 50 + 46 * Math.cos(a), y = 50 + 43 * Math.sin(a);
      // Seats at the top and bottom keep their bet beside their cards, so it
      // never sits on the board or the "to act" line.
      if (Math.abs(Math.cos(a)) < 0.35) out.push({ x, y, bx: x + 13.5, by: y + (Math.sin(a) > 0 ? -7 : 7) });
      // Upper side seats keep their bet near them, above the board.
      else if (Math.sin(a) < -0.3) out.push({ x, y, bx: 50 + 40 * Math.cos(a), by: 50 + 25 * Math.sin(a) });
      else out.push({ x, y, bx: 50 + 30 * Math.cos(a), by: 50 + 26 * Math.sin(a) });
    }
    return out;
  }
  // A stack of chips that grows with the amount (in big blinds).
  function chipStack(amount, bb) {
    const n = Math.max(1, Math.min(8, Math.round(Math.log2(1 + amount / Math.max(1, bb || 1)) * 2)));
    return '<span class="he-stack" style="--n:' + n + '">' + Array.from({ length: n }, (_, i) => '<i style="--i:' + i + '"></i>').join('') + '</span>';
  }
  // The pot as a few stacks of chips in the middle of the felt.
  function potChips(v) {
    if (!v.pot) return '<div class="he-potchips"></div>';
    const lg = Math.log2(1 + v.pot / Math.max(1, v.bb));
    const cols = Math.max(1, Math.min(5, Math.ceil(lg)));
    const h = Math.max(2, Math.min(9, Math.round(lg * 2.2)));
    const stacks = [];
    for (let c = 0; c < cols; c++) {
      const n = Math.max(1, h - (c % 2) * 2 - Math.floor(c / 2));
      stacks.push('<span class="he-stack big c' + (c % 3) + '" style="--n:' + n + '">' + Array.from({ length: n }, (_, i) => '<i style="--i:' + i + '"></i>').join('') + '</span>');
    }
    return '<div class="he-potchips">' + stacks.join('') + '</div>';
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
    else if (p.act === 'SB' || p.act === 'BB') {
      const blind = p.act === 'SB' ? 'Small blind' : 'Big blind';
      tags.push('<span class="he-tag he-blind-mark" aria-label="' + blind + '" title="' + blind + '">' + p.act + '</span>');
    }
    else if (p.act && !win) tags.push('<span class="he-tag' + (p.act === 'Fold' || p.act === 'Left' ? ' dim' : p.act === 'All in' ? ' hot' : '') + '">' + esc(p.act) + '</span>');
    if (!p.connected) tags.push('<span class="he-tag warn">Away</span>');
    const handName = sd && !sd.fold && p.hand ? '<span class="he-hand-name' + (win ? ' win' : '') + '">' + esc(p.hand.name) + '</span>' : '';
    const won = win && p.won ? '<span class="he-won">+' + fmt(p.won) + '</span>' : '';
    return '<div class="he-seat' + (turn ? ' turn' : '') + (p.allIn && !p.folded && !sd ? ' allin' : '') + (p.folded ? ' folded' : '') + (p.out && !p.inHand ? ' busted' : '') + (win ? ' win' : '') + '" data-pid="' + esc(p.id) + '"' + (sp.far ? ' data-far' : '') + ' style="left:' + sp.x.toFixed(2) + '%;top:' + sp.y.toFixed(2) + '%;--pc:' + (p.color || '#888') + '">' +
      '<div class="he-cards">' + cards + '</div>' +
      '<div class="he-plate">' + PG.avatar(p) + '<div class="he-who"><span class="he-n">' + esc(p.name) + '</span><b class="he-chips">' + fmt(p.chips) + '</b></div>' + tags.join('') +
        (turn && v.turnEnds ? clockBar(v) : '') + '</div>' +
      handName + won + '</div>' +
      (p.bet ? '<div class="he-bet" data-pid="' + esc(p.id) + '" style="left:' + sp.bx.toFixed(2) + '%;top:' + sp.by.toFixed(2) + '%">' + chipStack(p.bet, v.bb) + '<b>' + fmt(p.bet) + '</b></div>' : '');
  }
  // Board cards flip over as they land: the flop one by one, then the turn and
  // the river each after a short pause. The class stays on the card, so the
  // flip only plays when the card first appears.
  const DEAL_DELAY = [0.15, 0.55, 0.95, 0.45, 0.45];
  function boardRow(v) {
    const slots = [];
    for (let i = 0; i < 5; i++) slots.push(v.board[i] ? card(v.board[i], 'he-board he-dealt' + (i === 4 ? ' he-river' : ''), ' style="--d:' + DEAL_DELAY[i] + 's"') : '<span class="he-slot"></span>');
    return '<div class="he-board-row">' + slots.join('') + '</div>';
  }
  // The turn clock: a bar that runs down under the player to act.
  let clockKey = '', clockFlip = 0;
  function clockBar(v, cls) {
    const key = v.turn + ':' + v.turnEnds;
    if (key !== clockKey) { clockKey = key; clockFlip = 1 - clockFlip; }
    const left = Math.max(0.2, (v.turnEnds - (v.now || Date.now())) / 1000);
    return '<span class="he-clock k' + clockFlip + (cls ? ' ' + cls : '') + '"><i style="animation-duration:' + left.toFixed(2) + 's"></i></span>';
  }
  function potText(v) {
    if (v.showdown) {
      return v.showdown.pots.map((pt, i) => '<span class="he-pot-line">' + (v.showdown.pots.length > 1 ? (i ? 'Side pot ' : 'Main pot ') : 'Pot ') + fmt(pt.amt) + ': ' + pt.winners.map((w) => nm(v, w)).join(' and ') + '</span>').join('');
    }
    const side = v.pots && v.pots.length > 1 ? '<span class="he-pot-side">' + v.pots.map((pt, i) => (i ? 'Side ' : 'Main ') + fmt(pt.amt)).join(' · ') + '</span>' : '';
    return potChips(v) + '<span class="he-pot-main">Pot <b>' + fmt(v.pot) + '</b></span>' + side;
  }
  // All in: a big banner across the felt for a moment.
  function allInBanner(v) {
    const e = (v.events || []).slice().reverse().find((x) => x.kind === 'allin');
    if (!e || v.showdown || v.phase === 'over') return '';
    const p = pl(v, e.pid);
    return '<div class="he-allin a' + (e.n % 2) + '" style="--pc:' + (p.color || '#888') + '">' + PG.avatar(p) + '<div><b>All in!</b><span>' + esc(p.name) + ' puts in ' + fmt(p.total || 0) + '</span></div></div>';
  }
  function callout(v) {
    const e = v.events && v.events[v.events.length - 1];
    if (!e || e.kind === 'allin') return '';
    return '<div class="he-callout he-a' + (e.n % 2) + ' k-' + e.kind + '">' + (e.pid ? PG.avatar(pl(v, e.pid)) + '<b>' + nm(v, e.pid) + '</b> ' : '') + '<span>' + esc(e.text) + '</span></div>';
  }
  function awayText(v, myId) {
    if (!v.away || v.away.pid === myId) return '';
    const s = Math.max(0, Math.round(((v.away.autoAt || 0) - (v.now || Date.now())) / 1000));
    return nm(v, v.away.pid) + ' looks away. Auto check or fold in ' + s + 's.';
  }
  function overArea(v, api) {
    const r = v.result;
    const rows = r.order.slice(0, 10).map((pid, i) => {
      const p = pl(v, pid);
      return '<div class="he-row player-row' + (r.winners.includes(pid) ? ' win' : '') + '"><span class="he-place">' + (i + 1) + '</span>' + PG.avatar(p) + '<b>' + esc(p.name) + '</b><span class="he-row-c">' + (p.chips ? fmt(p.chips) + ' chips' : 'Out') + '</span></div>';
    }).join('');
    return '<div class="he-over"><div class="he-over-title">' + r.winners.map((w) => nm(v, w)).join(' and ') + ' win' + (r.winners.length > 1 ? '' : 's') + '!</div>' +
      '<div class="he-over-sub">' + fmt(v.hand) + ' hands played · play chips only</div><div class="he-over-rows">' + rows + '</div>' +
      (api.isController ? '<div class="cg-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') + '</div>';
  }

  // ---------------------------------------------------------------- sounds
  function sounds(v, p, api) {
    if (!p || p.phase === undefined) return;
    if (v.hand !== p.hand) { api.sfx('cg-shuffle'); setTimeout(() => api.sfx('cg-deal'), 650); return; }
    const pb = (p.board || []).length;
    for (let i = pb; i < v.board.length; i++) setTimeout(() => api.sfx('flip'), DEAL_DELAY[i] * 1000);
    if (betsOf(p) && !betsOf(v)) api.sfx('cg-chipslide');
    const la = v.lastAction, pa = p.lastAction;
    if (la && (!pa || la.n !== pa.n)) {
      if (la.act === 'All in') { api.sfx('cg-chips'); setTimeout(() => api.sfx('cg-allin'), 120); }
      else if (/Call|Bet|Raise/.test(la.act)) api.sfx('cg-chips'); else api.sfx('pop');
    }
    if (v.showdown && !p.showdown) { if (!v.showdown.fold) api.sfx('reveal'); setTimeout(() => api.sfx('cg-chipslide'), 750); }
    if (v.phase === 'over' && p.phase !== 'over') api.sfx('win');
  }

  function tableLayout(v) {
    const skins = document.body.classList;
    return skins.contains('skin-clean') ? 'club-oval' :
      skins.contains('skin-themed') && TV_TABLES.has(v.table) ? v.table : '';
  }
  const modernDeck = (v, layout) => layout || v.table === 'midnight';
  const tableClass = (v, layout) => layout ? 'cg-table cg-t-' + layout : K.tableClass(v);

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    sounds(v, api.prev, api);
    const layout = tableLayout(v);
    const sp = spots(v.players.length, layout);
    const pavilion = layout === 'club-oval';
    const away = awayText(v, null);
    const blinds = 'Blinds ' + fmt(v.sb) + ' / ' + fmt(v.bb) + (v.rise ? ' · level ' + v.level : '');
    // What the player to act has to put in: the table bet less what they already bet.
    const actor = v.turn ? v.players.find((p) => p.id === v.turn) : null;
    const owe = actor ? Math.max(0, Math.min(v.cur - (actor.bet || 0), actor.chips)) : 0;
    const turnName = actor ? nm(v, v.turn) + ' to act · ' + (owe ? fmt(owe) + ' to call' : 'can check') : v.showdown ? potText(v) : '';
    const ai = actor ? v.players.indexOf(actor) : -1;
    const spot = '<div class="he-spot' + (ai < 0 || v.phase === 'over' ? ' off' : '') + '"' + (ai >= 0 ? ' style="left:' + sp[ai].x.toFixed(2) + '%;top:' + sp[ai].y.toFixed(2) + '%"' : '') + '></div>';
    const betRects = {};
    el.querySelectorAll('.he-bet[data-pid]').forEach((b) => { betRects[b.dataset.pid] = b.getBoundingClientRect(); });
    const potWas = el.querySelector('.he-potchips');
    const potRectWas = potWas ? potWas.getBoundingClientRect() : null;
    const center = v.phase === 'over' ? overArea(v, api) :
      pavilion ? '<div class="he-center"><div class="he-pv-top' + (v.street === 'preflop' ? ' he-pv-preflop' : '') + '"><div class="he-street">' + (STREET[v.street] || '') + '</div>' +
        '<div class="he-pot">' + (v.showdown ? '' : potText(v)) + '</div></div>' + boardRow(v) + '</div>' :
      '<div class="he-center"><div class="he-street">' + (STREET[v.street] || '') + '</div>' + boardRow(v) + '<div class="he-pot">' + (v.showdown ? '' : potText(v)) + '</div></div>';
    const log = v.log.slice(-3).map((l) => '<div class="he-log-l ' + l.kind + '">' + esc(l.text) + '</div>').join('');
    const room = '<div class="he-room">' + spot + '<div class="he-felt"><div class="he-rail"></div>' + center + '</div>' + allInBanner(v) +
      (v.phase === 'over' ? '' : v.players.map((p, i) => seat(v, p, sp[i])).join('')) + '</div>';
    api.render(el, '<div class="he-tv cg-lit ' + tableClass(v, layout) + (v.phase === 'over' ? ' over' : '') +
      (layout ? ' he-poker-variant' : '') + (pavilion ? ' he-pavilion' : '') + '"' + (modernDeck(v, layout) ? ' data-card-deck="modern"' : ' data-card-faces="modern"') + '>' +
      '<div class="he-top"><div class="he-title">Poker<span>' + (v.hand ? 'Hand ' + v.hand + ' · ' : '') + blinds + '</span></div>' + callout(v) + '<div class="he-play">Play chips only</div></div>' +
      room +
      '<div class="he-foot">' + ('<div class="he-log">' + log + '</div>' + (away ? '<div class="he-away">' + away + '</div>' : '') + (pavilion && actor ? '<div class="he-pv-move"><i aria-hidden="true"></i><strong>' + nm(v, v.turn) + ' to act</strong><span>' +
          (owe ? fmt(owe) + ' to call' : 'Can check') + '</span></div>' : '<div class="he-turn">' + turnName + '</div>')) +
        (v.nextAt && v.phase !== 'over' ? '<div class="he-next"><span class="he-next-bar he-a' + (v.hand % 2) + (v.board.length % 2 ? 'x' : '') + '" style="animation-duration:' + Math.max(0.2, (v.nextAt - v.now) / 1000) + 's"></span></div>' : '') + '</div>' +
    '</div>');
    chipFlights(el, v, api.prev, betRects, potRectWas);
  }

  // ---------------------------------------------------------------- flying chips
  // When a betting round ends the bets slide into the pot, and at the end of a
  // hand the pot slides to the winner. They are drawn on top of the page,
  // because the TV is redrawn from the game state and can't hold moving pieces.
  const betsOf = (x) => (x && x.players ? x.players.reduce((a, q) => a + (q.bet || 0), 0) : 0);
  function flyChips(root, from, to, n, delay) {
    if (!from || !to || !root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cs = getComputedStyle(root);
    const cols = [cs.getPropertyValue('--he-chip1').trim() || '#c23b3b', cs.getPropertyValue('--he-chip2').trim() || '#e9e2d0', cs.getPropertyValue('--he-chip3').trim() || '#2f5fa8'];
    const u = Math.min(innerWidth / 100, innerHeight * 1.7778 / 100);
    const size = Math.max(14, Math.round(u * 2.2));
    for (let i = 0; i < n; i++) {
      const d = document.createElement('div');
      d.className = 'he-fly';
      d.style.cssText = 'position:fixed;left:0;top:0;width:' + size + 'px;height:' + Math.round(size * 0.45) + 'px;border-radius:50%;z-index:60;pointer-events:none;background:' + cols[i % 3] + ';box-shadow:inset 0 0 0 2px rgba(255,255,255,.75),inset 0 0 0 4px rgba(0,0,0,.15),0 2px 0 rgba(0,0,0,.5),0 5px 10px rgba(0,0,0,.4)';
      document.body.appendChild(d);
      const jx = (i % 3 - 1) * size * 0.3, jy = -i * size * 0.1;
      const x0 = from.left + from.width / 2 - size / 2 + jx, y0 = from.top + from.height / 2 + jy;
      const x1 = to.left + to.width / 2 - size / 2 + jx * 0.4, y1 = to.top + to.height / 2 + jy * 0.5;
      const lift = Math.min(70, Math.hypot(x1 - x0, y1 - y0) * 0.18);
      const t = (x, y, sc) => 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + sc + ')';
      const a = d.animate([
        { transform: t(x0, y0, 1), opacity: 0 },
        { transform: t(x0, y0, 1), opacity: 1, offset: 0.06 },
        { transform: t((x0 + x1) / 2, (y0 + y1) / 2 - lift, 1.15), opacity: 1, offset: 0.55 },
        { transform: t(x1, y1, 1), opacity: 1, offset: 0.9 },
        { transform: t(x1, y1, 0.9), opacity: 0 }
      ], { duration: 680, delay: delay + i * 40, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' });
      a.onfinish = () => d.remove();
      setTimeout(() => d.remove(), delay + i * 40 + 1500);
    }
  }
  function chipFlights(el, v, p, betRects, potRectWas) {
    if (!p || p.phase === undefined) return;
    if (v.hand !== p.hand) { document.querySelectorAll('.he-fly').forEach((d) => d.remove()); return; }
    const root = el.querySelector('.he-tv');
    const potEl = el.querySelector('.he-potchips:not(:empty)') || el.querySelector('.he-pot');
    const potRect = potEl ? potEl.getBoundingClientRect() : potRectWas;
    // Bets swept into the pot (a new street, or the hand ends).
    if (betsOf(p) && !betsOf(v)) {
      Object.keys(betRects).forEach((pid, k) => {
        const amt = (p.players.find((q) => q.id === pid) || {}).bet || 0;
        flyChips(root, betRects[pid], potRect, Math.min(5, 1 + Math.round(Math.log2(1 + amt / Math.max(1, v.bb)))), k * 50);
      });
    }
    // The pot slides to the winner or winners.
    if (v.showdown && !p.showdown) {
      v.showdown.winners.forEach((w, k) => {
        const seatEl = Array.from(el.querySelectorAll('.he-seat[data-pid]')).find((x) => x.dataset.pid === w);
        const plate = seatEl && seatEl.querySelector('.he-plate');
        if (plate) flyChips(root, potRectWas || potRect, plate.getBoundingClientRect(), 8, 650 + k * 150);
      });
    }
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
      body = '<div class="he-ph-msg big"><b>' + (won ? 'You win!' : 'You finished #' + place) + '</b><span>' + (won && v.result.winners.length === 1 ? 'You took every chip at the table.' : v.result.winners.map((w) => nm(v, w)).join(' and ') + ' took the table.') + '</span></div>' +
        (api.isHost ? '<div class="row cg-ph-over"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (me.out && !me.inHand) {
      body = '<div class="he-ph-msg"><b>Out of chips</b><span>Watch the TV. You\'re back in next game.</span></div>';
    } else {
      body = holePhone(v, me) + actPhone(v, me);
    }
    const away = awayText(v, myId);
    const tableBits = api.mode === 'phones' && me.seated && v.phase !== 'over' ? '<div class="he-ph-table">' + (v.board.length ? v.board.map((c) => card(c, 'he-ph-mini')).join('') : '<span>No cards on the table yet</span>') + '<b>Pot ' + fmt(v.pot) + '</b></div>' : '';
    const layout = tableLayout(v);
    const pavilion = layout === 'club-oval';
    const numbers = pavilion ? '<div class="he-ph-top he-pv-numbers">' +
      (me.seated ? '<span><b>' + fmt(me.chips) + '</b><small>Your chips</small></span>' : '') +
      '<span><b>' + fmt(v.sb) + ' / ' + fmt(v.bb) + '</b><small>Blinds</small></span><span><b>' + fmt(v.pot) + '</b><small>Pot</small></span></div>' :
      '<div class="he-ph-top"><span class="he-ph-chips">' + (me.seated ? '<i></i>' + fmt(me.chips) + ' chips' : '') + '</span><span class="he-ph-bl">' + fmt(v.sb) + ' / ' + fmt(v.bb) + '</span><span class="he-ph-pot">Pot ' + fmt(v.pot) + '</span></div>';
    api.render(el, '<div class="he-ph ' + tableClass(v, layout) + (pavilion ? ' he-pavilion' : '') + '"' + (modernDeck(v, layout) ? ' data-card-deck="modern"' : ' data-card-faces="modern"') + '>' +
      numbers +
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
    return '<div class="he-ph-act"><div class="he-ph-turn">Your turn' + (me.owe ? ': ' + fmt(me.owe) + ' to call' : '') + '</div>' + (v.turnEnds ? clockBar(v, 'ph') : '') + raise +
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
    music(v) { return v.phase === 'over' ? 'results' : 'cg-holdem'; }
  });
})();
