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
  const GROUP_LABEL = { brown: 'Brown', lightblue: 'Light Blue', pink: 'Pink', orange: 'Orange', red: 'Red', yellow: 'Yellow', green: 'Green', darkblue: 'Dark Blue' };
  // Dice pips on a 3x3 grid (0-8, row-major). 1 is centre, 6 is two columns.
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function dieHtml(n) {
    const on = PIPS[n] || [];
    let cells = '';
    for (let i = 0; i < 9; i++) cells += '<i class="' + (on.indexOf(i) >= 0 ? 'on' : '') + '"></i>';
    return '<span class="mo-die' + (n ? '' : ' empty') + '">' + cells + '</span>';
  }
  // Dice with a one-shot shake animation whenever the roll changes.
  let lastDiceKey = '';
  function diceHtml(v, extra) {
    const key = v.dice ? v.dice.a + ',' + v.dice.b : '';
    const rolled = !!key && key !== lastDiceKey;
    lastDiceKey = key;
    if (!v.dice) return '<div class="mo-dice dim' + (extra ? ' ' + extra : '') + '">' + dieHtml(0) + dieHtml(0) + '<span>Roll to start</span></div>';
    return '<div class="mo-dice' + (rolled ? ' roll' : '') + (extra ? ' ' + extra : '') + '">' + dieHtml(v.dice.a) + dieHtml(v.dice.b) + '<span class="mo-total">= <b>' + (v.dice.a + v.dice.b) + '</b></span></div>';
  }
  function cardHtml(v, extra) {
    if (!v.lastCard) return '';
    const chance = v.lastCard.deck === 'chance';
    return '<div class="mo-card ' + (chance ? 'chance' : 'chest') + (extra ? ' ' + extra : '') + '"><div class="mo-cardtop">' + (chance ? 'Chance' : 'Community Chest') + '</div><div class="mo-cardtxt">' + esc(v.lastCard.text) + '</div></div>';
  }
  function houseMarks(sp) {
    if (!sp.houses) return '';
    if (sp.houses >= 5) return '<span class="mo-hotel">H</span>';
    let s = '<span class="mo-houses">';
    for (let i = 0; i < sp.houses; i++) s += '<i></i>';
    return s + '</span>';
  }
  function cellHtml(sp, current, curPid) {
    const p = cellPos(sp.i);
    const owner = sp.owner ? ' style="--oc:' + (ownerColor(sp) || '#888') + '"' : '';
    const tokCount = sp.tokens ? sp.tokens.length : 0;
    // Colour bars face the centre: bottom row on top, top row on the
    // bottom, left column on the right, right column on the left.
    const side = sp.i <= 10 ? 'side-b' : sp.i <= 20 ? 'side-l' : sp.i <= 30 ? 'side-t' : 'side-r';
    const cls = 'mo-cell t-' + sp.type + ' ' + side + (current === sp.i ? ' cur' : '') + (tokCount ? ' has-tok' : '') + (tokCount > 2 ? ' many' : '');
    let inner = '';
    if (sp.type === 'property') inner += '<span class="mo-bar" style="background:' + colorHex(sp.color) + '"></span>';
    inner += '<span class="mo-cb">';
    if (sp.type === 'chance') inner += '<span class="mo-ic chance">?</span>';
    else if (sp.type === 'chest') inner += '<span class="mo-ic chest">📦</span>';
    else if (sp.type === 'go') inner += '<span class="mo-ic go">➤</span>';
    else if (sp.type === 'jail') inner += '<span class="mo-ic">🔒</span>';
    else if (sp.type === 'gotojail') inner += '<span class="mo-ic">👮</span>';
    else if (sp.type === 'free') inner += '<span class="mo-ic">🅿️</span>';
    // Full name on title: hover/tap fallback if a name ever has to wrap hard.
    inner += '<span class="mo-nm">' + esc(sp.name) + '</span>';
    if (sp.price) inner += '<span class="mo-pr">' + money(sp.price) + '</span>';
    if (sp.tax) inner += '<span class="mo-pr">Pay ' + money(sp.tax) + '</span>';
    if (sp.type === 'station') inner += '<span class="mo-pr">🚂 ' + money(sp.price) + '</span>';
    if (sp.type === 'utility') inner += '<span class="mo-pr">🔌 ' + money(sp.price) + '</span>';
    if (sp.type === 'go') inner += '<span class="mo-pr">Collect $200</span>';
    if (sp.type === 'free') inner += '<span class="mo-pr">💰 pot</span>';
    inner += houseMarks(sp);
    inner += '</span>';
    if (sp.owner) inner += '<span class="mo-own"' + owner + '></span>';
    if (tokCount) {
      inner += '<span class="mo-tok' + (tokCount > 2 ? ' many' : '') + '">' + sp.tokens.map((t) => '<span class="mo-tk' + (t.id === curPid ? ' cur' : '') + '" style="background:' + t.color + '">' + esc(t.emoji || '●') + '</span>').join('') + '</span>';
    }
    return '<div class="' + cls + '" style="grid-row:' + p.r + ';grid-column:' + p.c + '" title="' + esc(sp.name) + '">' + inner + '</div>';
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
    const cells = v.board.map((sp) => cellHtml(sp, cur && !cur.bankrupt ? cur.pos : null, v.current)).join('');
    const turn = cur && !cur.bankrupt
      ? '<div class="mo-turn">' + PG.avatar(cur) + '<span><b>' + esc(cur.name) + '</b>’s turn · ' + money(cur.money) + '</span>' + (cur.inJail ? '<span class="mo-jailbadge">IN JAIL</span>' : '') + '</div>'
      : '';
    return '<div class="mo-board">' + cells +
      '<div class="mo-center"><div class="mo-logo">MONOPOLY</div><div class="mo-logo-sub">Property Trading Game</div>' + turn + diceHtml(v) +
      '<div class="mo-pot">🅿️ Free Parking pot: <b>' + money(v.pot) + '</b></div>' + cardHtml(v) +
      (v.lastEvent ? '<div class="mo-ev">' + esc(v.lastEvent) + '</div>' : '') + '</div></div>';
  }
  // One dot per owned property, coloured by group; a gold ring means the
  // player owns the whole colour set. Railroads / utilities are dark dots.
  function propDots(v, p) {
    if (!p.props.length) return '<span class="mo-noprops">No properties yet</span>';
    const counts = {};
    v.board.forEach((sp) => { if (sp.color) counts[sp.color] = (counts[sp.color] || 0) + 1; });
    const owned = {};
    p.props.forEach((i) => { const c = v.board[i].color; if (c) owned[c] = (owned[c] || 0) + 1; });
    return p.props.slice().sort((a, b) => a - b).map((i) => {
      const sp = v.board[i];
      const c = sp.color;
      const full = c && owned[c] === counts[c];
      return '<span class="mo-dot2' + (full ? ' set' : '') + '" style="background:' + (c ? colorHex(c) : '#3a3a3a') + '" title="' + esc(sp.name) + '"></span>';
    }).join('') + '<span class="mo-pcount">' + p.props.length + ' 🏠</span>';
  }
  function standingsHtml(v, over) {
    return v.players.map((p, i) =>
      '<div class="mo-row' + (p.id === v.current && !over ? ' cur' : '') + (p.bankrupt ? ' out' : '') + '">' +
      '<span class="rk">' + (over && i === 0 ? '🥇' : over && i === 1 ? '🥈' : over && i === 2 ? '🥉' : (i + 1)) + '</span>' + PG.avatar(p) +
      '<span class="mo-who"><span class="nm">' + esc(p.name) +
      (p.id === v.current && !over ? ' <span class="mo-turnbadge">TURN</span>' : '') +
      (p.inJail ? ' <span class="mo-tag">🔒 JAIL</span>' : '') + (p.bankrupt ? ' <span class="mo-tag">💸 OUT</span>' : '') + '</span>' +
      '<span class="mo-dots">' + propDots(v, p) + '</span></span>' +
      '<span class="mo-money"><b>' + money(over ? p.netWorth : p.money) + '</b><span class="mo-worth">' + (over ? 'cash ' + money(p.money) : 'worth ' + money(p.netWorth)) + '</span></span></div>').join('');
  }
  function logHtml(v) {
    return '<div class="mo-log">' + (v.log || []).slice(-10).map((e) => '<div class="mo-logline">' + esc(e.text) + '</div>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    if (v.phase === 'over') {
      const win = v.winners && v.winners.length === 1 ? v.players.find((p) => p.id === v.winners[0]) : null;
      api.render(el, '<div class="mo-tv over"><div class="mo-over">' +
        '<div class="mo-trophy">🏆</div>' + (win ? PG.avatar(win) : '') +
        '<div class="mo-k">Game over</div><h1>' + (win ? esc(win.name) + ' wins!' : 'It is a tie!') + '</h1>' +
        '<p class="mo-sub">' + esc(v.winReason || '') + '</p>' +
        '<div class="mo-board2' + (v.players.length > 4 ? ' wide' : '') + '">' + standingsHtml(v, true) + '</div>' +
        (v.stats ? '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' : '') +
        (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '') +
        (api.isController ? '<div class="mo-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
        '</div></div>');
      return;
    }
    const ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Skip this turn ›</button>' : '';
    api.render(el, '<div class="mo-tv"><main class="mo-main">' + boardHtml(v) + '</main>' +
      '<aside class="mo-side"><div class="mo-sidehead"><span class="mo-k">Standings</span><span class="mo-turnct">Turn ' + v.turnCount + ' / ' + v.turnLimit + '</span></div>' +
      '<div class="mo-rows">' + standingsHtml(v) + '</div><div class="mo-loghead">Latest</div>' + logHtml(v) +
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
        '<p>From <b>' + esc(from ? from.name : 'Someone') + '</b>:</p>' +
        '<div class="mo-trade-cols"><div class="mo-trade-col"><div class="k">You get</div><div class="v">' + esc(fmt(tr.giveProps, tr.giveMoney)) + '</div></div>' +
        '<div class="mo-trade-col"><div class="k">You give</div><div class="v">' + esc(fmt(tr.wantProps, tr.wantMoney)) + '</div></div></div>' +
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
      out += '<div class="mo-set"><div class="mo-sethead"><span class="mo-dot" style="background:' + colorHex(g) + '"></span>' + (GROUP_LABEL[g] || g) + ' set<span class="hc">House ' + money(v.board[idxs[0]].houseCost) + '</span></div>' + idxs.map((i) => {
        const sp = v.board[i];
        const h = sp.houses || 0;
        return '<div class="mo-buildrow"><span class="nm">' + esc(sp.name) + '</span>' +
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
    let body = '<div class="mo-strip">' +
      '<div class="mo-stat"><div class="k">Cash</div><div class="v">' + money(me.money || 0) + '</div></div>' +
      '<div class="mo-stat"><div class="k">Worth</div><div class="v">' + money(me.netWorth || 0) + '</div></div>' +
      '<div class="mo-stat"><div class="k">Turn</div><div class="v">' + v.turnCount + '/' + v.turnLimit + '</div></div>' +
      '<div class="mo-stat"><div class="k">🅿️ Pot</div><div class="v">' + money(v.pot) + '</div></div></div>';
    if (v.phase === 'over') {
      const rank = v.players.findIndex((p) => p.id === myId) + 1;
      const win = v.winners && v.winners[0] === myId;
      const winner = v.winners && v.winners.length === 1 ? v.players.find((p) => p.id === v.winners[0]) : null;
      body += '<div class="mo-phover"><div class="trophy">🏆</div><div class="big">' + (win ? 'You won!' : winner ? esc(winner.name) + ' wins!' : 'Game over') + '</div><p>' + esc(v.winReason || '') + '</p><p class="rank">You finished #' + rank + ' · worth ' + money(me.netWorth || 0) + '</p></div>' +
        v.players.map((p) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + (v.players.indexOf(p) === 0 ? '🥇' : v.players.indexOf(p) === 1 ? '🥈' : v.players.indexOf(p) === 2 ? '🥉' : (v.players.indexOf(p) + 1)) + '</span>' + PG.avatar(p) + '<span class="name">' + esc(p.name) + '</span><span>' + p.props.length + ' 🏠</span><b>' + money(p.money) + '</b></div>').join('') +
        (v.stats ? '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' : '') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
      api.render(el, '<div class="mo-ph">' + body + '</div>');
      return;
    }
    if (me.bankrupt) {
      body += '<div class="mo-pcard"><div class="big">💸 Bankrupt!</div><p>You are out — but you can still watch the chaos unfold on the TV.</p></div>';
    } else if (cur) {
      body += '<div class="mo-turnline' + (me.myTurn ? ' yturn' : '') + '">' + (me.myTurn ? '<span class="mo-yturn">YOUR TURN</span> You are on <b>' + esc(spaceName(v, me.pos)) + '</b>' : PG.avatar(cur) + ' <b>' + esc(cur.name) + '</b>’s turn · on ' + esc(spaceName(v, cur.pos))) + (me.inJail ? ' · 🔒 in Jail' : '') + (me.rentHoliday ? ' · 🎟️ Rent Holiday ready' : '') + (me.jailFree ? ' · 🃏 ' + me.jailFree + ' Get Out of Jail Free' : '') + '</div>';
    }
    if (v.dice) body += diceHtml(v, 'ph');
    body += cardHtml(v, 'ph');
    if (v.lastEvent) body += '<div class="mo-ev ph">' + esc(v.lastEvent) + '</div>';

    if (me.myTurn && !me.bankrupt) {
      if (v.step === 'roll') {
        if (me.inJail) {
          body += '<div class="mo-pcard"><div class="big">🔒 You are in Jail</div><p>Roll doubles to escape, pay $50, or use a Get Out of Jail Free card.</p><p class="mo-jailatt">Failed escape rolls: <b>' + (me.jailTurns || 0) + ' of 3</b>' + ((me.jailTurns || 0) >= 2 ? ' — one more fail and you pay $50' : '') + '</p></div>' +
            '<button class="btn btn-primary btn-big btn-block" data-act="roll">🎲 Roll for doubles</button>' +
            '<div class="row" style="margin-top:8px"><button class="btn btn-ghost grow" data-act="payJail">Pay $50</button>' +
            '<button class="btn btn-ghost grow" data-act="useJailCard"' + (me.jailFree > 0 ? '' : ' disabled') + '>Use Jail Free card (' + me.jailFree + ')</button></div>';
        } else {
          body += '<button class="btn btn-primary btn-big btn-block" data-act="roll">🎲 Roll the dice</button>';
        }
      } else if (v.step === 'buy' && v.pendingBuy !== null && v.pendingBuy !== undefined) {
        const sp = v.board[v.pendingBuy];
        let deed = '';
        if (sp.type === 'property' && sp.rent) {
          const rows = [['Rent', sp.rent[0]], ['1 house', sp.rent[1]], ['2 houses', sp.rent[2]], ['3 houses', sp.rent[3]], ['4 houses', sp.rent[4]], ['Hotel', sp.rent[5]]];
          deed = '<div class="mo-rents">' + rows.map((r) => '<div><span>' + r[0] + '</span><b>' + money(r[1]) + '</b></div>').join('') + '<div><span>House cost</span><b>' + money(sp.houseCost) + '</b></div></div>';
        }
        body += '<div class="mo-buy"><div class="mo-buybar" style="background:' + (sp.color ? colorHex(sp.color) : '#888') + '"></div>' +
          '<div class="big">' + esc(sp.name) + '</div><p>' + money(sp.price) + ' · ' + (sp.type === 'station' ? 'Station — rent grows with each station you own' : sp.type === 'utility' ? 'Utility — rent is a multiple of the dice roll' : 'Rent ' + money(sp.rent ? sp.rent[0] : 0) + (sp.rent && sp.rent[0] ? ' (double with the full set)' : '')) + '</p>' + deed +
          '<div class="row"><button class="btn btn-primary grow" data-act="buy"' + (me.money >= sp.price ? '' : ' disabled') + '>Buy for ' + money(sp.price) + '</button>' +
          '<button class="btn btn-ghost grow" data-act="pass">Pass</button></div></div>';
      }
      body += buildHtml(v, api);
      if (v.step === 'end') body += '<button class="btn btn-primary btn-big btn-block" data-act="endTurn" style="margin-top:10px">End turn ›</button>';
    }
    body += tradeHtml(v, api);
    // My properties, grouped by colour set (railroads / utilities last).
    if (me.props && me.props.length) {
      const groups = {};
      const order = [];
      me.props.slice().sort((a, b) => a - b).forEach((i) => {
        const sp = v.board[i];
        const key = sp.color || (sp.type === 'station' ? 'station' : sp.type === 'utility' ? 'utility' : 'other');
        if (!groups[key]) { groups[key] = []; order.push(key); }
        groups[key].push(i);
      });
      body += '<div class="mo-sec">My properties (' + me.props.length + ')</div>';
      order.forEach((key) => {
        const idxs = groups[key];
        const total = key === 'station' ? 4 : key === 'utility' ? 2 : v.board.filter((sp) => sp.color === key).length;
        const full = idxs.length === total;
        const label = GROUP_LABEL[key] || (key === 'station' ? 'Railroads' : key === 'utility' ? 'Utilities' : 'Other');
        body += '<div class="mo-group"><div class="mo-grouphead"><span class="mo-dot" style="background:' + (GROUP_LABEL[key] ? colorHex(key) : '#555') + '"></span>' + label + '<span class="cnt">' + idxs.length + '/' + total + (full ? ' · <span class="full">SET ✓</span>' : '') + '</span></div>' +
          idxs.map((i) => {
            const sp = v.board[i];
            return '<div class="mo-minerow"><span class="nm">' + esc(sp.name) + '</span><span>' + (sp.houses >= 5 ? '🏨' : sp.houses ? sp.houses + '🏠' : '') + '</span><b>' + (sp.rent ? money(sp.rent[sp.houses || 0]) : '—') + '</b></div>';
          }).join('') + '</div>';
      });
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
