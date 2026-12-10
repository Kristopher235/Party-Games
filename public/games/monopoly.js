// Monopoly screens. TV = the board with tokens, houses and the jackpot.
// Phone = roll, buy, build, trade and jail choices. The trade form keeps a
// local draft (module-level) so tapping toggles re-renders without a server
// round-trip; the offer itself is one data-act send.
(function () {
  const esc = PG.esc;
  // Trade draft, kept across re-renders while the phone screen is open.
  let draft = { to: null, giveMoney: 0, wantMoney: 0, giveProps: [], wantProps: [] };
  let last = null;
  function resetDraft() { draft = { to: null, giveMoney: 0, wantMoney: 0, giveProps: [], wantProps: [] }; }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-draft]');
    if (!b || !last) return;
    const d = b.dataset.draft;
    if (d === 'gm+') draft.giveMoney += 50;
    else if (d === 'gm-') draft.giveMoney = Math.max(0, draft.giveMoney - 50);
    else if (d === 'wm+') draft.wantMoney += 50;
    else if (d === 'wm-') draft.wantMoney = Math.max(0, draft.wantMoney - 50);
    else if (d.indexOf('to:') === 0) { draft.to = d.slice(3); draft.wantProps = []; }
    else if (d.indexOf('give:') === 0) {
      const i = Number(d.slice(5));
      draft.giveProps = draft.giveProps.includes(i) ? draft.giveProps.filter((x) => x !== i) : draft.giveProps.concat([i]);
    } else if (d.indexOf('want:') === 0) {
      const i = Number(d.slice(5));
      draft.wantProps = draft.wantProps.includes(i) ? draft.wantProps.filter((x) => x !== i) : draft.wantProps.concat([i]);
    } else if (d === 'clear') resetDraft();
    phone(last.el, last.v, last.api);
  });

  function art() {
    return '<div class="mo-art"><span>🎩</span></div>';
  }
  function money(n) { return '$' + (n || 0).toLocaleString('en-US'); }
  function spaceName(v, i) { return v.board[i] ? v.board[i].name : ''; }

  // Board cell position on the 11x11 grid (1-based). 0 = GO, bottom-right,
  // running counter-clockwise like the real board.
  function cellPos(i) {
    if (i <= 10) return { r: 11, c: 11 - i };
    if (i <= 20) return { r: 21 - i, c: 1 };
    if (i <= 30) return { r: 1, c: i - 19 };
    return { r: i - 29, c: 11 };
  }
  function houseMarks(sp) {
    if (!sp.houses) return '';
    if (sp.houses >= 5) return '<span class="mo-hotel">🏨</span>';
    return '<span class="mo-houses">' + '■'.repeat(sp.houses) + '</span>';
  }
  function cellHtml(sp, current) {
    const p = cellPos(sp.i);
    const owner = sp.owner ? ' style="--oc:' + (ownerColor(sp) || '#888') + '"' : '';
    const cls = 'mo-cell t-' + sp.type + (current && current === sp.i ? ' cur' : '');
    let inner = '';
    if (sp.type === 'property') inner += '<span class="mo-bar" style="background:' + colorHex(sp.color) + '"></span>';
    inner += '<span class="mo-nm">' + esc(sp.name) + '</span>';
    if (sp.price) inner += '<span class="mo-pr">' + money(sp.price) + '</span>';
    if (sp.tax) inner += '<span class="mo-pr">Pay ' + money(sp.tax) + '</span>';
    if (sp.type === 'station') inner += '<span class="mo-pr">🚂 ' + money(sp.price) + '</span>';
    if (sp.type === 'utility') inner += '<span class="mo-pr">🔌 ' + money(sp.price) + '</span>';
    if (sp.type === 'free') inner += '<span class="mo-pr">💰 pot</span>';
    inner += houseMarks(sp);
    if (sp.owner) inner += '<span class="mo-own"' + owner + '></span>';
    if (sp.tokens && sp.tokens.length) {
      inner += '<span class="mo-tok">' + sp.tokens.map((t) => '<span class="mo-tk" style="background:' + t.color + '">' + esc(t.emoji || '●') + '</span>').join('') + '</span>';
    }
    return '<div class="' + cls + '" style="grid-row:' + p.r + ';grid-column:' + p.c + '">' + inner + '</div>';
  }
  function colorHex(c) {
    return { brown: '#8a5a34', lightblue: '#7ec8e3', pink: '#e58bb1', orange: '#f5891f', red: '#e0363c', yellow: '#ffd84d', green: '#3aa35a', darkblue: '#2f4a8a' }[c] || '#888';
  }
  function ownerColor(sp) {
    return sp._oc || null;
  }
  function boardHtml(v) {
    const cur = v.players.find((p) => p.id === v.current);
    // Attach owner colours for the owner strips.
    v.board.forEach((sp) => {
      const o = v.players.find((p) => p.id === sp.owner);
      sp._oc = o ? o.color : null;
    });
    const cells = v.board.map((sp) => cellHtml(sp)).join('');
    const dice = v.dice ? '<div class="mo-dice">🎲 ' + v.dice.a + ' + ' + v.dice.b + ' = <b>' + (v.dice.a + v.dice.b) + '</b></div>' : '<div class="mo-dice dim">🎲 Roll to start</div>';
    const card = v.lastCard ? '<div class="mo-card">🃏 ' + esc(v.lastCard.text) + '</div>' : '';
    const turn = cur && !cur.bankrupt
      ? '<div class="mo-turn">' + PG.avatar(cur) + '<span><b>' + esc(cur.name) + '</b>’s turn · ' + money(cur.money) + (cur.inJail ? ' · 🔒 in Jail' : '') + '</span></div>'
      : '';
    return '<div class="mo-board">' + cells +
      '<div class="mo-center"><div class="mo-logo">MONOPOLY</div>' + turn + dice +
      '<div class="mo-pot">🅿️ Free Parking pot: <b>' + money(v.pot) + '</b></div>' + card +
      (v.lastEvent ? '<div class="mo-ev">' + esc(v.lastEvent) + '</div>' : '') + '</div></div>';
  }
  function standingsHtml(v) {
    return v.players.map((p, i) =>
      '<div class="mo-row' + (p.id === v.current ? ' cur' : '') + (p.bankrupt ? ' out' : '') + '">' +
      '<span class="rk">' + (i + 1) + '</span>' + PG.avatar(p) +
      '<span class="nm">' + esc(p.name) + (p.bankrupt ? ' 💸' : '') + (p.inJail ? ' 🔒' : '') + '</span>' +
      '<span class="mo-props">' + p.props.length + ' 🏠</span><b>' + money(p.money) + '</b></div>').join('');
  }
  function logHtml(v) {
    return '<div class="mo-log">' + (v.log || []).slice(-6).map((e) => '<div class="mo-logline">' + esc(e.text) + '</div>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    if (v.phase === 'over') {
      const win = v.winners && v.winners.length === 1 ? v.players.find((p) => p.id === v.winners[0]) : null;
      api.render(el, '<div class="mo-tv over"><div class="mo-over">' +
        '<div class="mo-k">Game over</div><h1>' + (win ? '🏆 ' + esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
        '<p class="mo-sub">' + esc(v.winReason || '') + '</p>' +
        '<div class="mo-board2">' + standingsHtml(v) + '</div>' +
        (v.stats ? '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' : '') +
        (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '') +
        (api.isController ? '<div class="mo-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
        '</div></div>');
      return;
    }
    const ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Skip this turn ›</button>' : '';
    api.render(el, '<div class="mo-tv"><main class="mo-main">' + boardHtml(v) + '</main>' +
      '<aside class="mo-side"><div class="mo-k">Turn ' + v.turnCount + ' / ' + v.turnLimit + ' · Pot ' + money(v.pot) + '</div>' +
      '<div class="mo-rows">' + standingsHtml(v) + '</div>' + logHtml(v) +
      '<div class="mo-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function propChips(v, me, list, kind) {
    if (!list.length) return '<p class="mo-none">No properties yet.</p>';
    return '<div class="mo-chips">' + list.map((i) => {
      const sp = v.board[i];
      const on = kind === 'give' ? draft.giveProps.includes(i) : draft.wantProps.includes(i);
      return '<button type="button" class="mo-chip' + (on ? ' on' : '') + '" data-draft="' + kind + ':' + i + '">' +
        '<span class="mo-dot" style="background:' + colorHex(sp.color) + '"></span>' + esc(sp.name) +
        (sp.houses ? ' · ' + (sp.houses >= 5 ? '🏨' : sp.houses + '🏠') : '') + '</button>';
    }).join('') + '</div>';
  }
  function tradeHtml(v, api) {
    const me = v.me;
    const tr = v.trade;
    let out = '';
    if (tr && tr.to === (api.me && api.me.id)) {
      const from = v.players.find((p) => p.id === tr.from);
      const fmt = (props, moneyAmt) => {
        const names = props.map((i) => v.board[i].name).join(', ');
        return (names + (moneyAmt ? (names ? ' + ' : '') + money(moneyAmt) : '')) || 'nothing';
      };
      out += '<div class="mo-trade-in"><div class="big">🤝 Trade offer</div>' +
        '<p><b>' + esc(from ? from.name : 'Someone') + '</b> offers you <b>' + esc(fmt(tr.giveProps, tr.giveMoney)) + '</b> for <b>' + esc(fmt(tr.wantProps, tr.wantMoney)) + '</b>.</p>' +
        '<div class="row"><button class="btn btn-primary grow" data-act="respondTrade" data-answer="accept">Accept</button>' +
        '<button class="btn btn-ghost grow" data-act="respondTrade" data-answer="decline">Decline</button></div></div>';
    }
    if (tr && tr.from === (api.me && api.me.id)) {
      const to = v.players.find((p) => p.id === tr.to);
      out += '<div class="mo-wait">⏳ Waiting on <b>' + esc(to ? to.name : 'them') + '</b> to answer your trade… <button class="btn btn-ghost btn-sm" data-act="cancelTrade">Cancel</button></div>';
    }
    if (!me || !me.myTurn || (tr && tr.from === (api.me && api.me.id))) return out;
    const others = v.players.filter((p) => !p.bankrupt && p.id !== me.id);
    if (!others.length) return out;
    if (!draft.to) draft.to = others[0].id;
    const target = v.players.find((p) => p.id === draft.to) || others[0];
    const canSend = draft.giveMoney > 0 || draft.wantMoney > 0 || draft.giveProps.length || draft.wantProps.length;
    out += '<div class="mo-trade"><div class="mo-sec">🤝 Offer a trade</div>' +
      '<div class="mo-chips">' + others.map((p) => '<button type="button" class="mo-chip' + (draft.to === p.id ? ' on' : '') + '" data-draft="to:' + p.id + '">' + PG.avatar(p) + esc(p.name) + '</button>').join('') + '</div>' +
      '<div class="mo-sec-sm">You give ' + esc(target.name) + ':</div>' + propChips(v, me, me.props, 'give') +
      '<div class="mo-moneyrow"><span>Cash you give:</span><button type="button" class="btn btn-ghost btn-sm" data-draft="gm-">−$50</button><b>' + money(draft.giveMoney) + '</b><button type="button" class="btn btn-ghost btn-sm" data-draft="gm+">+$50</button></div>' +
      '<div class="mo-sec-sm">You want from ' + esc(target.name) + ':</div>' + propChips(v, me, target.props, 'want') +
      '<div class="mo-moneyrow"><span>Cash you want:</span><button type="button" class="btn btn-ghost btn-sm" data-draft="wm-">−$50</button><b>' + money(draft.wantMoney) + '</b><button type="button" class="btn btn-ghost btn-sm" data-draft="wm+">+$50</button></div>' +
      '<button class="btn btn-primary btn-block" data-act="offer" data-to="' + draft.to + '" data-give-money="' + draft.giveMoney + '" data-want-money="' + draft.wantMoney + '" data-give-props="' + draft.giveProps.join(',') + '" data-want-props="' + draft.wantProps.join(',') + '"' + (canSend ? '' : ' disabled') + '>Send offer</button>' +
      '<button type="button" class="btn btn-ghost btn-sm btn-block" data-draft="clear">Clear</button></div>';
    return out;
  }
  function buildHtml(v, api) {
    const me = v.me;
    if (!me || !me.sets.length) return '';
    let out = '<div class="mo-sec">🏠 Build houses</div>';
    me.sets.forEach((g) => {
      const idxs = v.board.filter((sp) => sp.color === g).map((sp) => sp.i);
      out += '<div class="mo-set">' + idxs.map((i) => {
        const sp = v.board[i];
        const h = sp.houses || 0;
        return '<div class="mo-buildrow"><span class="mo-dot" style="background:' + colorHex(g) + '"></span><span class="nm">' + esc(sp.name) + '</span>' +
          '<span>' + (h >= 5 ? '🏨' : h ? h + '🏠' : '—') + '</span>' +
          '<button class="btn btn-ghost btn-sm" data-act="build" data-space="' + i + '"' + (h >= 5 ? ' disabled' : '') + '>+$' + sp.houseCost + '</button>' +
          '<button class="btn btn-ghost btn-sm" data-act="sellHouse" data-space="' + i + '"' + (h <= 0 ? ' disabled' : '') + '>Sell</button></div>';
      }).join('') + '</div>';
    });
    return out;
  }

  function phone(el, v, api) {
    last = { el, v, api };
    const myId = api.me && api.me.id;
    // My offer went out: the draft is done, clear it for next time.
    if (v.trade && v.trade.from === myId) resetDraft();
    const me = v.me || {};
    const cur = v.players.find((p) => p.id === v.current);
    let body = '<div class="mo-strip"><span>💰 <b>' + money(me.money || 0) + '</b></span><span>Worth <b>' + money(me.netWorth || 0) + '</b></span><span>Turn <b>' + v.turnCount + '</b>/' + v.turnLimit + '</span><span>🅿️ <b>' + money(v.pot) + '</b></span></div>';
    if (v.phase === 'over') {
      const rank = v.players.findIndex((p) => p.id === myId) + 1;
      const win = v.winners && v.winners[0] === myId;
      body += '<div class="mo-pcard"><div class="big">' + (win ? '🏆 You won!' : 'Game over') + '</div><p>' + esc(v.winReason || '') + '</p><p>You finished #' + rank + ' · worth ' + money(me.netWorth || 0) + '</p></div>' +
        v.players.map((p) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + (v.players.indexOf(p) + 1) + '</span>' + PG.avatar(p) + '<span class="name">' + esc(p.name) + '</span><span>' + p.props.length + ' 🏠</span><b>' + money(p.money) + '</b></div>').join('') +
        (v.stats ? '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' : '') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
      api.render(el, '<div class="mo-ph">' + body + '</div>');
      return;
    }
    if (me.bankrupt) {
      body += '<div class="mo-pcard"><div class="big">💸 Bankrupt!</div><p>You are out — but you can still watch the chaos unfold on the TV.</p></div>';
    } else if (cur) {
      body += '<div class="mo-turnline">' + (me.myTurn ? '🎲 <b>Your turn!</b> You are on <b>' + esc(spaceName(v, me.pos)) + '</b>' : PG.avatar(cur) + ' <b>' + esc(cur.name) + '</b>’s turn · on ' + esc(spaceName(v, cur.pos))) + (me.inJail ? ' · 🔒 in Jail' : '') + (me.rentHoliday ? ' · 🎟️ Rent Holiday ready' : '') + (me.jailFree ? ' · 🃏 ' + me.jailFree + ' Get Out of Jail Free' : '') + '</div>';
    }
    if (v.dice) body += '<div class="mo-dice ph">🎲 ' + v.dice.a + ' + ' + v.dice.b + ' = <b>' + (v.dice.a + v.dice.b) + '</b></div>';
    if (v.lastCard) body += '<div class="mo-card ph">🃏 ' + esc(v.lastCard.text) + '</div>';
    if (v.lastEvent) body += '<div class="mo-ev ph">' + esc(v.lastEvent) + '</div>';

    if (me.myTurn && !me.bankrupt) {
      if (v.step === 'roll') {
        if (me.inJail) {
          body += '<div class="mo-pcard"><div class="big">🔒 You are in Jail</div><p>Roll doubles to escape, pay $50, or use a Get Out of Jail Free card. 3 failed rolls and you pay anyway.</p></div>' +
            '<button class="btn btn-primary btn-big btn-block" data-act="roll">🎲 Roll for doubles</button>' +
            '<div class="row" style="margin-top:8px"><button class="btn btn-ghost grow" data-act="payJail">Pay $50</button>' +
            '<button class="btn btn-ghost grow" data-act="useJailCard"' + (me.jailFree > 0 ? '' : ' disabled') + '>Use Jail Free card (' + me.jailFree + ')</button></div>';
        } else {
          body += '<button class="btn btn-primary btn-big btn-block" data-act="roll">🎲 Roll the dice</button>';
        }
      } else if (v.step === 'buy' && v.pendingBuy !== null && v.pendingBuy !== undefined) {
        const sp = v.board[v.pendingBuy];
        body += '<div class="mo-buy"><div class="mo-buybar" style="background:' + (sp.color ? colorHex(sp.color) : '#888') + '"></div>' +
          '<div class="big">' + esc(sp.name) + '</div><p>' + money(sp.price) + ' · ' + (sp.type === 'station' ? 'Station — rent grows with each station you own' : sp.type === 'utility' ? 'Utility — rent is a multiple of the dice roll' : 'Rent ' + money(sp.rent ? sp.rent[0] : 0) + (sp.rent && sp.rent[0] ? ' (double with the full set)' : '')) + '</p>' +
          '<div class="row"><button class="btn btn-primary grow" data-act="buy"' + (me.money >= sp.price ? '' : ' disabled') + '>Buy for ' + money(sp.price) + '</button>' +
          '<button class="btn btn-ghost grow" data-act="pass">Pass</button></div></div>';
      }
      body += buildHtml(v, api);
      if (v.step === 'end') body += '<button class="btn btn-primary btn-big btn-block" data-act="endTurn" style="margin-top:10px">End turn ›</button>';
    }
    body += tradeHtml(v, api);
    // My properties.
    if (me.props && me.props.length) {
      body += '<div class="mo-sec">My properties (' + me.props.length + ')</div><div class="mo-mine">' +
        me.props.map((i) => {
          const sp = v.board[i];
          return '<div class="mo-minerow"><span class="mo-dot" style="background:' + (sp.color ? colorHex(sp.color) : '#888') + '"></span><span class="nm">' + esc(sp.name) + '</span><span>' + (sp.houses >= 5 ? '🏨' : sp.houses ? sp.houses + '🏠' : '') + '</span><b>' + money(sp.rent ? sp.rent[sp.houses || 0] : 0) + '</b></div>';
        }).join('') + '</div>';
    } else if (!me.bankrupt) {
      body += '<p class="mo-none">No properties yet — land on one and buy it!</p>';
    }
    // Standings.
    body += '<div class="mo-sec">Standings</div>' + v.players.map((p, i) =>
      '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + (i + 1) + '</span>' + PG.avatar(p) + '<span class="name">' + esc(p.name) + (p.id === v.current ? ' 🎲' : '') + (p.inJail ? ' 🔒' : '') + (p.bankrupt ? ' 💸' : '') + '</span><span>' + p.props.length + ' 🏠</span><b>' + money(p.money) + '</b></div>').join('');
    body += logHtml(v);
    api.render(el, '<div class="mo-ph">' + body + '</div>');
  }

  PG.register('monopoly', { art, tv, phone, mood: 'party' });
})();
