// President screens. TV = the pile in the middle (each play stacked on the
// last), every seat with its card count and title, round results and the card
// swap. Phone = your hand grouped by rank (tap a rank to pick cards), Play and
// Pass, and the swap pick for the President and Vice President.
(function () {
  const esc = PG.esc;
  const K = window.CARDS;
  const ORDER = '3456789TJQKA2';
  const card = (c, cls, attrs) => K.html(c, { cls, attrs });
  const pl = (v, id) => v.players.find((p) => p.id === id) || { id, name: 'Someone' };
  const nm = (v, id) => esc(pl(v, id).name);
  const RN = { 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', T: 'Ten', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace', 2: 'Two' };
  const plural = (r) => (r === '6' ? 'Sixes' : RN[r] + 's');
  // "Q♠", "pair of Queens", "three 9s". Card labels keep their capitals
  // (lower: true only lower-cases the words in front, never "q♠").
  function playName(cards, lower) {
    if (!cards || !cards.length) return '';
    const r = cards[0][0];
    if (cards.length === 1) return K.label(cards[0]);
    const lead = cards.length === 2 ? 'Pair of ' : cards.length === 3 ? 'Three ' : 'Four ';
    return (lower ? lead.toLowerCase() : lead) + plural(r);
  }
  const NUM = { 3: '3s', 4: '4s', 5: '5s', 6: '6s', 7: '7s', 8: '8s', 9: '9s', T: '10s', J: 'Jacks', Q: 'Queens', K: 'Kings', A: 'Aces', 2: '2s' };
  function shortPlay(cards) {
    if (!cards || !cards.length) return '';
    if (cards.length === 1) return K.label(cards[0]);
    return (cards.length === 2 ? 'pair of ' : cards.length === 3 ? 'three ' : 'four ') + NUM[cards[0][0]];
  }
  const TITLE_ICON = { President: 'crown' };
  const titleTag = (t) => (t ? '<span class="pr-title t-' + t.replace(/\s+/g, '-').toLowerCase() + '">' + (TITLE_ICON[t] ? PG.icon(TITLE_ICON[t]) + ' ' : '') + esc(t) + '</span>' : '');

  // Transparent Card Ladder mark shared by the hub, TV lobby and phone join.
  function art() {
    return '<svg xmlns="http://www.w3.org/2000/svg" class="pr-logo" viewBox="8 8 84 84" role="img" aria-label="President">' +
      '<rect x="17" y="42" width="40" height="39" rx="6" fill="#978699" stroke="#2c2635" stroke-width="3"/>' +
      '<rect x="29" y="30" width="40" height="39" rx="6" fill="#cfab80" stroke="#2c2635" stroke-width="3"/>' +
      '<rect x="42" y="16" width="40" height="47" rx="6" fill="#f1dfbd" stroke="#2c2635" stroke-width="3"/>' +
      '<path d="M62 27c-3 6-11 9-11 15 0 6 7 8 10 3l-2 8h7l-2-8c3 5 10 3 10-3 0-6-9-9-12-15Z" fill="#4f3647"/></svg>';
  }

  // ---------------------------------------------------------------- TV bits
  // The table is an oval of leather with a wood and brass rail. Players sit
  // around it in turn order (first seat at the bottom, then clockwise).
  const CROWN = '<svg class="pr-crown" viewBox="0 0 60 40" aria-hidden="true"><path d="M4 34 L0 6 L16 20 L30 0 L44 20 L60 6 L56 34 Z" fill="var(--cg-accent)" stroke="rgba(0,0,0,.55)" stroke-width="2.5" stroke-linejoin="round"/><rect x="4" y="32" width="52" height="7" rx="2" fill="color-mix(in srgb, var(--cg-accent) 70%, #000)"/><circle cx="30" cy="22" r="4" fill="var(--cg-back)"/></svg>';
  const SHORT_TITLE = { President: 'President', 'Vice President': 'Vice', Citizen: 'Citizen', 'Vice Scum': 'Vice Scum', Scum: 'Scum' };
  function seatPos(i, n) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
    // The top half sits a little lower so its seats clear the headline.
    const sy = Math.sin(a);
    // The bottom seat sits up on the rail so its name and tags stay on screen.
    return { x: 50 + 41 * Math.cos(a), y: 53.5 + (sy < 0 ? 37 : 39 - 6 * sy * sy) * sy };
  }
  function seat(v, p, i, n) {
    const turn = v.turn === p.id;
    const pos = seatPos(i, n);
    let tag = '';
    if (p.place) tag = '<span class="pr-tag ok">Out #' + p.place + '</span>';
    else if (p.passed) tag = '<span class="pr-tag pass">Passed</span>';
    else if (turn) tag = '<span class="pr-tag go">To play</span>';
    if (p.gone) tag = '<span class="pr-tag warn">Left</span>';
    else if (!p.connected) tag += '<span class="pr-tag warn">Away</span>';
    const t = p.title ? 't-' + p.title.replace(/\s+/g, '-').toLowerCase() : '';
    return '<div class="pr-seat ' + t + (turn ? ' turn' : '') + (p.passed ? ' passed' : '') + (p.place ? ' out' : '') + '" style="--pc:' + (p.color || '#888') + ';left:' + pos.x.toFixed(2) + '%;top:' + pos.y.toFixed(2) + '%">' +
      (p.title === 'President' ? CROWN : '') +
      '<div class="pr-av">' + PG.avatar(p) + (p.cards ? '<b class="pr-count">' + p.cards + '</b>' : '') + '</div>' +
      '<div class="pr-plate"><b>' + esc(p.name) + '</b><i>' + (p.title ? esc(SHORT_TITLE[p.title] || p.title) + ' · ' : '') + p.score + (p.score === 1 ? ' pt' : ' pts') + '</i></div>' +
      '<div class="pr-seat-tags">' + tag + '</div></div>';
  }
  function pileStack(v, feature = false) {
    const h = v.history || [];
    const older = h.slice(0, -1).slice(-4);
    const top = h[h.length - 1];
    // Older plays lie under the new one, a little turned and darker.
    const back = older.map((x, i) => {
      const k = older.length - i;
      const r = ((x.cards[0].charCodeAt(0) * 7 + k * 13) % 17) - 8;
      return '<div class="pr-old" style="--i:' + k + ';--r:' + r + 'deg">' + x.cards.map((c) => card(c, feature ? 'pr-x-card' : 'pr-mid')).join('') + '</div>';
    }).join('');
    const n = v.pile ? v.pile.n : 0;
    const cur = top ? '<div id="pr-play-' + n + '" class="pr-cur s' + (n % 2) + (top.cards.length >= 3 || v.trickWon?.four ? ' big' : '') + (top.cards[0][0] === '2' ? ' two' : '') + '">' + top.cards.map((c, i) => card(c, feature ? 'pr-x-card' : 'pr-big', ' style="--j:' + i + '"')).join('') + '<span class="pr-flash"></span></div>' : feature ? '<span class="pr-x-empty" aria-label="Empty pile">♠</span>' : '<div class="pr-empty">' + (v.turn ? 'Lead anything' : '') + '</div>';
    return '<div class="pr-pile' + (feature ? ' pr-x-pile' : '') + '">' + back + cur + '</div>';
  }
  function pileArea(v) {
    const top = v.history?.at(-1);
    const pill = top ? '<div class="pr-pill">' + PG.avatar(pl(v, top.pid)) + '<span>Last play · ' + esc(shortPlay(top.cards)) + '</span></div>' : '';
    return '<div class="pr-pile-area' + (v.trickWon ? ' won' : '') + '">' + pileStack(v) + pill + '</div>';
  }
  // The big line over the table: what just happened and who is up.
  function headline(v) {
    if (v.phase !== 'play') return '';
    const top = (v.history || [])[(v.history || []).length - 1];
    let big = '', sub = '';
    if (v.trickWon) {
      big = v.trickWon.two ? 'A two clears it!' : v.trickWon.top ? 'Nobody can beat a two' : v.trickWon.four ? 'Four of a kind!' : 'Everyone passed';
      sub = nm(v, v.trickWon.pid) + ' takes the pile';
    } else if (top) {
      big = nm(v, top.pid) + ' plays ' + esc(shortPlay(top.cards));
      sub = v.turn && v.pile ? nm(v, v.turn) + ' · Beat ' + esc(playName(v.pile.cards, true)) + ' or pass' : '';
    } else if (v.turn) {
      big = nm(v, v.turn) + ' leads';
      sub = 'Any card, pair or set';
    }
    return '<div class="pr-head"><div class="pr-head-big">' + big + '</div><div class="pr-head-sub">' + sub + '</div></div>';
  }
  function roundArea(v) {
    const lr = v.lastRound;
    const rows = lr.order.map((pid, i) => {
      const p = pl(v, pid);
      return '<div class="pr-row player-row" style="--pc:' + (p.color || '#888') + '"><span class="pr-place">' + (i + 1) + '</span>' + PG.avatar(p) + '<b>' + esc(p.name) + '</b>' + titleTag(p.title) + '<span class="pr-pts">+' + lr.pts[pid] + '</span><span class="pr-total">' + p.score + '</span></div>';
    }).join('');
    return '<div class="pr-round"><div class="pr-round-title">Round ' + v.round + ' of ' + v.rounds + ' results</div><div class="pr-rows">' + rows + '</div>' +
      (v.round < v.rounds ? '<div class="pr-round-sub">' + (v.players.some((p) => p.title === 'Scum') ? 'Next round the Scum hands over their best cards' : '') + '</div>' : '') + '</div>';
  }
  function swapArea(v) {
    const sw = v.swap;
    const lines = sw.pairs.map((p) => {
      const hi = pl(v, p.hi), lo = pl(v, p.lo);
      return '<div class="pr-swap-line">' +
        '<div class="pr-swap-who">' + PG.avatar(lo) + '<b>' + esc(lo.name) + '</b>' + titleTag(lo.title) + '</div>' +
        '<div class="pr-swap-flow"><div class="pr-swap-up">' + K.backs(p.n, 'pr-mid pr-fly') + '<span>best ' + (p.n > 1 ? p.n + ' cards' : 'card') + ' up</span></div>' +
        '<div class="pr-swap-down' + (p.given ? ' done' : '') + '">' + (p.given ? K.backs(p.n, 'pr-mid pr-fly-back') : '') + '<span>' + (p.given ? 'given back' : esc(hi.name) + ' is picking ' + p.n + ' to give back') + '</span></div></div>' +
        '<div class="pr-swap-who">' + PG.avatar(hi) + '<b>' + esc(hi.name) + '</b>' + titleTag(hi.title) + '</div></div>';
    }).join('');
    return '<div class="pr-swap"><div class="pr-round-title">Card swap</div>' + lines + '</div>';
  }
  function overArea(v, api) {
    const r = v.result;
    const rows = r.order.map((pid, i) => {
      const p = pl(v, pid);
      const st = (v.stats || []).find((x) => x.id === pid) || {};
      return '<div class="pr-row player-row' + (r.winners.includes(pid) ? ' win' : '') + '" style="--pc:' + (p.color || '#888') + '"><span class="pr-place">' + (i + 1) + '</span>' + PG.avatar(p) + '<b>' + esc(p.name) + '</b>' +
        '<span class="pr-stat">' + (st.pres ? 'President ×' + st.pres : '') + (st.pres && st.scum ? ' · ' : '') + (st.scum ? 'Scum ×' + st.scum : '') + '</span><span class="pr-total">' + p.score + '</span></div>';
    }).join('');
    return '<div class="pr-over"><div class="pr-over-title">' + r.winners.map((w) => nm(v, w)).join(' and ') + ' win' + (r.winners.length > 1 ? '' : 's') + '!</div><div class="pr-rows">' + rows + '</div>' +
      (api.isController ? '<div class="cg-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') + '</div>';
  }
  function callout(v) {
    const e = v.events && v.events[v.events.length - 1];
    if (!e) return '';
    return '<div class="pr-callout pr-a' + (e.n % 2) + ' k-' + e.kind + '">' + (e.pid ? PG.avatar(pl(v, e.pid)) + '<b>' + nm(v, e.pid) + '</b> ' : '') + '<span>' + esc(e.text) + '</span></div>';
  }
  function awayText(v, myId) {
    if (!v.away || v.away.pid === myId) return '';
    const s = Math.max(0, Math.round(((v.away.autoAt || 0) - (v.now || Date.now())) / 1000));
    return nm(v, v.away.pid) + ' looks away. Playing for them in ' + s + 's.';
  }

  // ---------------------------------------------------------------- sounds
  function sounds(v, p, api) {
    if (!p || p.phase === undefined) return;
    if (v.round !== p.round) { api.sfx('cg-shuffle'); setTimeout(() => api.sfx('cg-deal'), 650); return; }
    const pn = p.pile ? p.pile.n : 0, vn = v.pile ? v.pile.n : 0;
    if (vn && vn !== pn) { api.sfx('cg-slap'); if (v.pile.cards.length >= 3 || v.pile.rank === '2' || v.trickWon?.four) setTimeout(() => api.sfx('reveal'), 180); }
    const passes = (x) => x.players.filter((q) => q.passed).length;
    if (passes(v) > passes(p)) api.sfx('pop');
    if (v.trickWon && !p.trickWon) api.sfx('cg-shuffle');
    const outs = (x) => x.players.filter((q) => q.place).length;
    if (outs(v) > outs(p)) setTimeout(() => api.sfx(outs(v) === 1 ? 'cg-crown' : 'cg-peg'), 300);
    if (v.phase === 'roundEnd' && p.phase !== 'roundEnd') { api.sfx('reveal'); setTimeout(() => api.sfx('cg-scum'), 1400); }
    if (v.phase === 'play' && v.turn && v.turn !== p.turn && !v.trickWon) setTimeout(() => api.sfx('cg-turn'), 120);
    if (v.phase === 'swap' && p.phase !== 'swap') api.sfx('cg-deal');
    if (v.phase === 'over' && p.phase !== 'over') api.sfx('win');
  }

  const FEATURE_TABLES = new Set(['press', 'relay']);
  function featureTable(v) { return FEATURE_TABLES.has(v.table) && document.body.classList.contains('skin-themed') ? v.table : ''; }
  function featureTv(v) {
    const style = v.table;
    const leader = v.turn && pl(v, v.turn);
    const latest = v.pile && v.pile.cards.length ? v.pile : null;
    const finished = v.players.filter((p) => p.place && !p.gone).sort((a, b) => a.place - b.place);
    const stillIn = v.players.filter((p) => !p.place && !p.gone);
    const departures = v.players.filter((p) => p.gone);
    const demand = v.trickWon ? (v.trickWon.two ? 'Twos clear the pile' : v.trickWon.top ? 'Highest rank holds' : v.trickWon.four ? 'Four of a kind' : 'Everyone passed')
      : latest ? 'Beat ' + (latest.cards.length > 1 ? 'the ' : '') + esc(playName(latest.cards, true)) + ' or pass' : 'Lead any single or set';
    const action = v.trickWon ? nm(v, v.trickWon.pid) + ' clears the pile' : leader ? esc(leader.name) + (latest ? ' is up' : ' leads') : 'New trick';
    const stage = '<section class="pr-x-stage" aria-label="Current pile"><div class="pr-x-actor"><b>' + action + '</b><span>' + demand + '</span></div>' +
      pileStack(v, true) +
      (latest ? '<div class="pr-x-played">' + PG.avatar(pl(v, latest.by)) + '<span>' + nm(v, latest.by) + ' played ' + (latest.cards.length === 2 ? 'a ' : '') + esc(shortPlay(latest.cards)) + '</span></div>' : '<div class="pr-x-played empty"></div>') + '</section>';
    const showSeat = (p) => {
      const active = p.id === v.turn && !v.trickWon;
      const status = p.gone ? 'Left' : !p.connected ? 'Away' : p.place ? (p.place === 1 ? 'First out' : 'Out #' + p.place) : p.passed ? 'Passed' : active ? 'To play' : '';
      return '<div class="pr-x-seat' + (active ? ' active' : '') + (p.passed ? ' passed' : '') + (p.place ? ' out p' + p.place : '') + (p.gone ? ' left' : '') + '" style="--pc:' + (p.color || '#888') + '">' +
        (p.place && !p.gone ? '<span class="pr-x-place">' + p.place + '</span>' : '') +
        PG.avatar(p) + '<span class="pr-x-seat-name"><b>' + esc(p.name) + '</b>' + (status ? '<small>' + status + '</small>' : (p.title ? '<small class="pr-x-lasttitle" title="Title from previous round">' + esc(SHORT_TITLE[p.title] || p.title) + '</small>' : '')) + '</span>' +
        (!p.place && !p.gone ? '<strong class="pr-x-count" aria-label="' + p.cards + ' cards left">' + p.cards + '<small> left</small></strong>' : '') + '</div>';
    };
    const miniRank = (n) => {
      const p = finished.find((f) => f.place === n);
      return p ? showSeat(p) : '<div class="pr-x-vacancy"><span class="pr-x-place">' + n + '</span><i aria-hidden="true"></i></div>';
    };
    const moreFinished = finished.filter((p) => p.place > 2).map(showSeat).join('');
    const rank = '<aside class="pr-x-finish" aria-label="Round finish order"><div class="pr-x-caption">Finish order</div><div class="pr-x-podium">' +
      miniRank(1) + miniRank(2) + moreFinished + '</div></aside>';
    let body;
    if (style === 'press') {
      // One big table feed with a right-hand editorial scoreboard. Display per-trick
      // participation on equal rows; never rank unfinished players by their current hand.
      body = '<div class="pr-x-press">' + stage + '<div class="pr-x-board">' + rank +
        '<div class="pr-x-players"><div class="pr-x-caption">Still in</div>' + stillIn.concat(departures).map(showSeat).join('') + '</div></div></div>';
    } else {
      // Active positions rotate around the public pile. Keep finished seats in a separate
      // finish ribbon so an empty hand does not look like an active seat with no cards.
      const seats = v.players.map((p, i) => {
        if (p.place && !p.gone) return '';
        const a = Math.PI * 2 * i / v.players.length;
        return '<div class="pr-x-orbit-seat" style="--x:' + (50 + 37.5 * Math.cos(a)).toFixed(2) + '%;--y:' + (50 + 43 * Math.sin(a)).toFixed(2) + '%">' + showSeat(p) + '</div>';
      }).join('');
      body = '<div class="pr-x-relay"><div class="pr-x-circle">' + stage + seats + '</div>' + rank + '</div>';
    }
    const away = awayText(v, null);
    const meter = v.nextAt ? '<div class="pr-next pr-x-next" aria-hidden="true"><span class="pr-next-bar pr-a' +
      ((v.round + (v.trickWon ? 1 : 0)) % 2) + '" style="animation-duration:' +
      Math.max(0.2, (v.nextAt - v.now) / 1000) + 's"></span></div>' : '';
    return '<div class="pr-tv pr-x-screen ' + style + ' cg-table" data-card-deck="modern" data-pr-layout="' + style + '"><header class="pr-x-top"><b>President</b><span>Round ' + v.round + ' / ' + v.rounds + '</span></header>' + body +
      meter + (away ? '<div class="pr-away pr-x-away">' + away + '</div>' : '') + '</div>';
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    sounds(v, api.prev, api);
    if (v.phase === 'play' && featureTable(v)) {
      api.render(el, featureTv(v));
      return;
    }
    let center = '';
    if (v.phase === 'play') center = pileArea(v);
    else if (v.phase === 'roundEnd') center = roundArea(v);
    else if (v.phase === 'swap') center = swapArea(v);
    else if (v.phase === 'over') center = overArea(v, api);
    const away = awayText(v, null);
    const n = v.players.length;
    const feature = featureTable(v);
    api.render(el, '<div class="pr-tv cg-lit ' + K.tableClass(v) + ' ph-' + v.phase + (feature ? ' pr-feature-tv ' + feature : '') + '"' + (feature ? ' data-card-deck="modern"' : ' data-card-faces="modern"') + '>' +
      '<div class="pr-top"><div class="pr-titlebar">President<span>Round ' + v.round + ' of ' + v.rounds + (v.twosClear ? ' · twos clear' : '') + '</span></div>' + headline(v) + '</div>' +
      '<div class="pr-room">' +
        '<div class="pr-oval"><div class="pr-felt"></div></div>' +
        '<div class="pr-center">' + center + callout(v) + '</div>' +
        '<div class="pr-seats">' + v.players.map((p, i) => seat(v, p, i, n)).join('') + '</div>' +
        (away || (v.nextAt && v.phase !== 'over') ? '<div class="pr-foot">' + (away ? '<div class="pr-away">' + away + '</div>' : '') +
          (v.nextAt && v.phase !== 'over' ? '<div class="pr-next"><span class="pr-next-bar pr-a' + ((v.round + (v.trickWon ? 1 : 0) + (v.phase === 'swap' ? 1 : 0)) % 2) + '" style="animation-duration:' + Math.max(0.2, (v.nextAt - v.now) / 1000) + 's"></span></div>' : '') + '</div>' : '') +
      '</div>' +
    '</div>');
  }

  // ---------------------------------------------------------------- phone
  let sel = [];
  let selKey = '';
  let last = null;
  function groups(hand) {
    const g = {};
    hand.forEach((c) => { (g[c[0]] = g[c[0]] || []).push(c); });
    return ORDER.split('').filter((r) => g[r]).map((r) => ({ r, cards: g[r] }));
  }
  function phone(el, v, api) {
    last = { el, v, api };
    const me = v.me || {};
    const myId = api.me && api.me.id;
    const key = v.phase + ':' + v.round + ':' + (v.pile ? v.pile.n : 0) + ':' + (me.hand ? me.hand.length : 0) + ':' + (me.myTurn ? 1 : 0);
    if (key !== selKey) { sel = []; selKey = key; }
    if (me.hand) sel = sel.filter((c) => me.hand.includes(c));
    const pm = v.players.find((p) => p.id === myId);
    const top = '<div class="pr-ph-top">' + (pm ? '<span class="pr-ph-score">' + pm.score + (pm.score === 1 ? ' pt' : ' pts') + '</span>' + titleTag(pm.title) : '') + '<span class="pr-ph-round">Round ' + v.round + '/' + v.rounds + '</span></div>';
    let body = '';
    if (!me.seated) body = '<div class="pr-ph-msg"><b>You are watching</b><span>President seats 8. You\'re in next game.</span></div>';
    else if (v.phase === 'over') {
      const won = v.result.winners.includes(myId);
      body = '<div class="pr-ph-msg big"><b>' + (won ? 'You win!' : 'You finished #' + (v.result.order.indexOf(myId) + 1)) + '</b><span>' + v.result.winners.map((w) => nm(v, w)).join(' and ') + ' had the most points.</span></div>' +
        (api.isHost ? '<div class="row cg-ph-over"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'roundEnd') {
      const i = v.lastRound.order.indexOf(myId);
      body = '<div class="pr-ph-msg big"><b>' + esc(pm && pm.title ? pm.title : '') + '</b><span>You finished #' + (i + 1) + ' this round: +' + (v.lastRound.pts[myId] || 0) + ' points</span></div>';
    } else if (v.phase === 'swap') body = swapPhone(v, me);
    else body = playPhone(v, me);
    const away = awayText(v, myId);
    const tbl = api.mode === 'phones' && v.phase === 'play' && v.pile ? '<div class="pr-ph-pile">' + v.pile.cards.map((c) => card(c, 'pr-ph-mini')).join('') + '<span>' + nm(v, v.pile.by) + '</span></div>' : '';
    const feature = featureTable(v);
    const skin = feature ? ' pr-feature-phone ' + feature : '';
    api.render(el, '<div class="pr-ph ' + K.tableClass(v) + skin + '"' + (feature ? ' data-card-deck="modern"' : ' data-card-faces="modern"') + '>' + top + (away ? '<div class="pr-away ph">' + away + '</div>' : '') + tbl + body + '</div>');
  }
  function handGroups(me, opts) {
    const legalRanks = opts.legal ? new Set(opts.legal.map((x) => x[0])) : null;
    const gs = groups(me.hand);
    return '<div class="pr-hand n' + gs.length + '">' + gs.map((g) => {
      const dim = legalRanks && !legalRanks.has(g.r);
      const tag = opts.tap && !dim ? 'button' : 'div';
      const chosen = g.cards.filter((c) => sel.includes(c)).length;
      const rankLabel = RN[g.r] + (g.cards.length > 1 ? ' · ' + g.cards.length + ' available' : '');
      return '<' + tag + ' class="pr-grp' + (dim ? ' dim' : '') + (legalRanks && !dim ? ' ok' : '') + '"' + (tag === 'button' ? ' type="button" data-grp="' + g.r + '" aria-label="' + rankLabel + '" aria-pressed="' + Boolean(chosen) + '"' : '') + ' style="--k:' + g.cards.length + '">' +
        g.cards.map((c, i) => '<span class="pr-gc" style="--j:' + i + '">' + card(c, sel.includes(c) ? 'cd-sel' : (dim ? 'cd-dim' : '')) + '</span>').join('') +
        (g.cards.length > 1 ? '<i class="pr-gn" aria-hidden="true">×' + g.cards.length + '</i>' : '') + '</' + tag + '>';
    }).join('') + '</div>';
  }
  function playPhone(v, me) {
    if (!me.hand.length) return '<div class="pr-ph-msg"><b>You\'re out!</b><span>Watch the others fight for the bottom.</span></div>';
    if (!me.myTurn) {
      const p = v.players.find((x) => x.id === me.id);
      const msg = v.trickWon ? nm(v, v.trickWon.pid) + ' takes the pile' : p && p.passed ? 'You passed. Wait for the pile to clear.' : v.turn ? nm(v, v.turn) + ' to play' : '';
      return '<div class="pr-ph-msg"><b>' + msg + '</b>' + (v.pile ? '<span>On the pile: ' + esc(playName(v.pile.cards, true)) + '</span>' : '') + '</div>' + handGroups(me, {});
    }
    const legal = me.legal || [];
    const ok = sel.length && legal.some((l) => l.split(',').length === sel.length && l[0] === sel[0][0]);
    const head = v.pile ? 'Beat ' + esc(playName(v.pile.cards, true)) : 'You lead: any card or set';
    const finish = !!(ok && v.pile && sel[0][0] === v.pile.rank);
    const multiple = new Set(legal.map((l) => l[0])).size < legal.length;
    const sub = !legal.length ? 'No legal play. Tap Pass to continue.'
      : multiple ? 'Tap a lit rank. Tap it again to change the count.'
      : 'Tap a lit rank to pick your cards.';
    const selection = !legal.length ? 'No legal play' : finish ? 'Completes four of a kind' : sel.length ? sel.length + ' picked' : 'None picked';
    return '<div class="pr-ph-msg turn pr-brief"><b>' + head + '</b><span>' + sub + '</span><span class="pr-selection" role="status">' + selection + '</span>' +
      '<div class="pr-ph-act">' + (me.canPass ? '<button class="btn pr-btn pass" data-act="pass">Pass</button>' : '') +
      '<button class="btn pr-btn play" data-act="play" data-cards="' + sel.join(',') + '"' + (ok ? '' : ' disabled') + '>' + (ok ? (finish ? 'Finish four: ' : 'Play ') + esc(playName(sel, true)) : 'Pick cards') + '</button></div></div>' + handGroups(me, { legal, tap: true });
  }
  function swapPhone(v, me) {
    const give = me.give, gave = me.gave;
    if (give && !give.done) {
      const ok = sel.length === give.n;
      return '<div class="pr-ph-msg turn"><b>Give ' + give.n + ' card' + (give.n > 1 ? 's' : '') + ' to ' + nm(v, give.to) + '</b><span>You got ' + give.got.map(K.chip).join(' ') + '. Pick ' + (give.n > 1 ? give.n + ' cards' : 'a card') + ' you don\'t want.</span></div>' +
        handGroups(me, { tap: true }) +
        '<div class="pr-ph-act"><button class="btn pr-btn play" data-act="give" data-cards="' + sel.join(',') + '"' + (ok ? '' : ' disabled') + '>' + (ok ? 'Give ' + sel.map(K.label).join(' ') : 'Pick ' + (give.n - sel.length) + ' more') + '</button></div>';
    }
    if (gave) {
      return '<div class="pr-ph-msg"><b>You gave ' + nm(v, gave.to) + ' your best</b><span>' + gave.cards.map(K.chip).join(' ') + (gave.back ? ' · you got back ' + gave.back.map(K.chip).join(' ') : ' · waiting for cards back') + '</span></div>' + handGroups(me, {});
    }
    return '<div class="pr-ph-msg"><b>Card swap</b><span>' + (give ? 'Done. Play starts soon.' : 'The top and bottom are trading cards.') + '</span></div>' + handGroups(me, {});
  }
  // Tapping a rank group picks cards locally; Play or Give sends them.
  document.addEventListener('click', (e) => {
    const g = e.target.closest('.pr-ph [data-grp]');
    if (!g || !last) return;
    const { v } = last;
    const me = v.me || {};
    const r = g.getAttribute('data-grp');
    const cards = me.hand.filter((c) => c[0] === r);
    if (v.phase === 'swap' && me.give) {
      const n = me.give.n;
      const next = cards.find((c) => !sel.includes(c));
      if (next) { sel = sel.concat(next); if (sel.length > n) sel = sel.slice(-n); } else sel = sel.filter((c) => c[0] !== r);
    } else {
      const sizes = (me.legal || []).filter((l) => l[0] === r).map((l) => l.split(',').length);
      const i = sel[0]?.[0] === r ? sizes.indexOf(sel.length) : -1;
      const size = sizes[i + 1] || 0;
      sel = cards.slice(0, size);
    }
    const keyboard = e.detail === 0;
    phone(last.el, last.v, last.api);
    if (keyboard) last.el.querySelector('[data-grp="' + r + '"]')?.focus({ preventScroll: true });
  });

  PG.register('president', {
    art, tv, phone,
    quietPhases: true,
    music(v) { return v.phase === 'over' ? 'results' : 'cg-president'; }
  });
})();
