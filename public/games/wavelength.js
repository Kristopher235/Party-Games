// Wavelength screens. TV = the big dial (shutter closed while the room guesses, opens on reveal).
// Phone = psychic sees the target and types or says a clue; guessers turn the red needle.
// Colors live in CSS variables per look (Party base, body.skin-clean, body.skin-themed), so the SVG only uses classes.
(function () {
  const esc = PG.esc;
  const CX = 200, CY = 200, R = 180, VW = 400, VH = 222;
  const clamp = (x) => Math.max(0, Math.min(100, x));
  const pt = (x, r) => { const a = Math.PI - (clamp(x) / 100) * Math.PI; return [CX + r * Math.cos(a), CY - r * Math.sin(a)]; };
  const f = (n) => n.toFixed(1);
  const rot = (x) => ((clamp(x) - 50) * 1.8).toFixed(1); // degrees from straight up
  const half = (r) => 'M' + (CX - r) + ' ' + CY + ' A' + r + ' ' + r + ' 0 0 1 ' + (CX + r) + ' ' + CY + ' Z';
  const arc = (r) => 'M' + (CX - r) + ' ' + CY + ' A' + r + ' ' + r + ' 0 0 1 ' + (CX + r) + ' ' + CY;
  function wedge(a, b, r, cls) {
    const p1 = pt(a, r), p2 = pt(b, r);
    return '<path class="' + cls + '" d="M' + CX + ' ' + CY + ' L' + f(p1[0]) + ' ' + f(p1[1]) + ' A' + r + ' ' + r + ' 0 0 1 ' + f(p2[0]) + ' ' + f(p2[1]) + ' Z"/>';
  }
  const locked = (v) => (v.guessers || []).filter((g) => g.locked).length;

  // The dial. o = { id, target, bands, shutter: 'closed'|'open', needles: [{value,color}], swing, needle: value (red), wobble, pick, cls }
  function dial(o) {
    const id = o.id || 'x';
    // "opening": the reveal. The scoring zones light up one after another as the shutter clears.
    let s = '<svg class="wl-dial' + (o.cls ? ' ' + o.cls : '') + (o.shutter === 'open' ? ' opening' : '') + '"' + (o.pick ? ' id="wl-pick"' : '') + ' viewBox="0 0 ' + VW + ' ' + VH + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
    if (o.shutter) s += '<defs><clipPath id="wl-clip-' + id + '"><path d="' + half(R - 3) + '"/></clipPath></defs>';
    s += '<rect class="wl-base" x="2" y="194" width="396" height="28" rx="8"/><path class="wl-body" d="' + half(197) + '"/><path class="wl-face" d="' + half(R) + '"/>';
    s += '<g' + (o.shutter ? ' clip-path="url(#wl-clip-' + id + ')"' : '') + '>';
    if (o.target !== null && o.target !== undefined) {
      const t = o.target, b = o.bands;
      s += wedge(t - b[2].within, t + b[2].within, R - 3, 'wl-b2') + wedge(t - b[1].within, t + b[1].within, R - 3, 'wl-b3') + wedge(t - b[0].within, t + b[0].within, R - 3, 'wl-b4');
      s += ['2', '3', '4', '3', '2'].map((n, i) => {
        const x = t + [-12, -6, 0, 6, 12][i];
        if (x < 1 || x > 99) return '';
        const p = pt(x, R - 24);
        return '<text class="wl-bn" x="' + f(p[0]) + '" y="' + f(p[1] + 6) + '" text-anchor="middle">' + n + '</text>';
      }).join('');
    }
    for (let i = 0; i <= 10; i++) { const a = pt(i * 10, R - 3), b = pt(i * 10, R - (i % 5 ? 11 : 16)); s += '<line class="wl-tick" x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '"/>'; }
    if (o.shutter) {
      s += '<g class="wl-shutter' + (o.shutter === 'open' ? ' open' : '') + '"><path class="wl-sh" d="' + half(R - 2) + '"/>' +
        [158, 136, 114, 92].map((r, i) => '<path class="wl-sh-a a' + (i + 1) + '" d="' + arc(r) + '"/>').join('') +
        '<path class="wl-sh-in" d="' + half(70) + '"/></g>';
    }
    s += '</g>';
    // player needles (tokens are HTML on top, see toks())
    (o.needles || []).slice().sort((a, b) => a.value - b.value).forEach((n, i) => {
      const len = R - 30 - (i % 3) * 22;
      s += '<g class="wl-gn' + (o.swing ? ' swing' : '') + '" style="--r:' + rot(n.value) + 'deg;animation-delay:' + (1 + i * 0.12).toFixed(2) + 's">' +
        '<line x1="' + CX + '" y1="' + CY + '" x2="' + CX + '" y2="' + (CY - len) + '" stroke="' + esc(n.color || '#888') + '"/></g>';
    });
    if (o.needle !== null && o.needle !== undefined) {
      s += '<g class="wl-red' + (o.wobble ? ' wobble' : '') + (o.pick || o.spr ? ' spr' : '') + '"' + (o.pick ? ' id="wl-mine"' : '') + ' style="--r:' + rot(o.needle) + 'deg">' +
        '<path class="wl-nd" d="M' + (CX - 8) + ' ' + CY + ' L' + (CX - 2.5) + ' ' + (CY - R + 14) + ' Q' + CX + ' ' + (CY - R + 8) + ' ' + (CX + 2.5) + ' ' + (CY - R + 14) + ' L' + (CX + 8) + ' ' + CY + ' Z"/></g>';
    }
    s += '<circle class="wl-hub" cx="' + CX + '" cy="' + CY + '" r="17"/><circle class="wl-hub2" cx="' + CX + '" cy="' + CY + '" r="6"/></svg>';
    return s;
  }
  // Avatar tokens at the tip of each needle (HTML, so they show the player's emoji and stay upright).
  function toks(needles, opts = {}) {
    if (!needles || !needles.length) return '';
    return '<div class="wl-toks">' + needles.slice().sort((a, b) => a.value - b.value).map((n, i) => {
      const p = pt(n.value, R - 30 - (i % 3) * 22);
      return '<span class="wl-tok' + (opts.swing ? ' swing' : '') + '" style="left:' + f(p[0] / VW * 100) + '%;top:' + f(p[1] / VH * 100) + '%;animation-delay:' + (1.7 + i * 0.12).toFixed(2) + 's">' +
        PG.avatar(n) + (opts.pts && n.pts ? '<em class="p' + n.pts + '">+' + n.pts + '</em>' : '') + '</span>';
    }).join('') + '</div>';
  }
  // o.late: the phone holds its reveal back while the TV dial opens. o.pay: the TV's payoff stamp.
  function dialBox(o, needles, opts) {
    return '<div class="wl-dialbox' + (o.late ? ' late' : '') + (o.shutter === 'open' ? ' rv' : '') + '">' + dial(o) + toks(needles, opts) + (o.pay ? payStamp(o.pay) : '') + '</div>';
  }
  // The reveal payoff, sized to the best guess: 4 bullseye, 3 close, 2 in the zone, 0 a miss.
  function payoff(v) {
    const gs = v.guesses || [];
    const best = gs.reduce((m, g) => Math.max(m, g.pts || 0), 0);
    return { best, bulls: gs.filter((g) => g.pts === 4).length, none: !gs.length };
  }
  function payStamp(pay) {
    const txt = pay.none ? 'No guesses' : pay.best === 4 ? (pay.bulls > 1 ? pay.bulls + ' bullseyes!' : 'Bullseye!') : pay.best === 3 ? 'So close!' : pay.best === 2 ? 'In the zone' : 'Missed!';
    return '<div class="wl-pay p' + (pay.none ? 0 : pay.best) + '"><span>' + txt + '</span></div>';
  }

  // The spectrum card, like the real game's: two colored halves. Themed uses a per-card retro color pair.
  const PALS = [
    ['#3a9e96', '#fff8e8', '#e8863a', '#fff8e8'], ['#2f5fa8', '#fff8e8', '#f2c14e', '#1d2847'], ['#7a4b9c', '#fff8e8', '#9cc95a', '#1d2847'],
    ['#d7392b', '#fff8e8', '#5fb8c9', '#1d2847'], ['#e8863a', '#1d2847', '#3d6f9e', '#fff8e8'], ['#c9497a', '#fff8e8', '#f2c14e', '#1d2847']
  ];
  function spec(v) {
    if (!v.spectrum) return '';
    const l = v.spectrum[0], r = v.spectrum[1];
    const n = Math.max(l.length, r.length);
    let h = 0; for (const c of l + r) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const p = PALS[h % PALS.length];
    return '<div class="wl-spec ' + (n <= 11 ? 'sz-l' : n <= 18 ? 'sz-m' : 'sz-s') + '" style="--c1:' + p[0] + ';--k1:' + p[1] + ';--c2:' + p[2] + ';--k2:' + p[3] + '">' +
      '<span class="l"><i>←</i><b>' + esc(l) + '</b></span><span class="r"><b>' + esc(r) + '</b><i>→</i></span></div>';
  }
  function art() {
    return '<div class="wl-art">' + dial({ target: 62, bands: [{ within: 3 }, { within: 9 }, { within: 15 }], needle: 57, cls: 'art' }) + '</div>';
  }
  const timer = (v) => (v.timerEnds ? '<span class="wl-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const pname = (v) => esc((v.psychic && v.psychic.name) || 'The psychic');
  // Rank movement vs the standings at the start of this turn: green up,
  // red down, grey dash for no change. Null move (turn 1) shows nothing.
  function moveChip(s, big) {
    if (!s || s.move === null || s.move === undefined) return '';
    const cls = 'wl-mv' + (big ? ' big' : '');
    if (s.move > 0) return '<span class="' + cls + ' up">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span class="' + cls + ' down">\u25bc' + (-s.move) + '</span>';
    return '<span class="' + cls + ' same">\u2013</span>';
  }

  // ---------------------------------------------------------------- sound (TV only)
  // Compare the previous view: new card -> card (a reroll flips it), clue given -> pop, a guess
  // locked -> vote. Teams: a detent tick as the captain turns the live dial. Reveal: the buzzer first
  // if time ran out, a slow sweep while the shutter turns, the needle ratchet as the guesses swing in,
  // a rising chime as each scoring zone lights (2, then 3, then 4), then a payoff sized to the best
  // guess (bullseye = chime + crowd, 3 = chime, 2 = soft ding, miss = comic buzz) when the stamp lands.
  // All inside the same 1.9 s as before, so the reveal is no longer.
  let heard = null, later = [];
  // When each scoring zone lights on the reveal (ms): matches the wlZone delays in wavelength.css.
  const ZONE_AT = [1250, 1400, 1550];
  // Dial detents: one click every 5 points (20 across the dial), a touch higher in pitch to the right.
  const dialStep = (x) => (x === null || x === undefined ? null : Math.floor(clamp(x) / 5));
  const tickOpts = (x) => ({ vol: 0.55, rate: 0.9 + clamp(x || 0) / 400 });
  function sounds(v, api) {
    if (v === heard) return; // same view re-drawn (room update): no repeat
    heard = v;
    const p = api.prev;
    if (v.phase !== 'reveal') { later.forEach(clearTimeout); later = []; }
    if (!p || !api.sfx || p.turns !== v.turns) return; // first render or a new game
    if (v.phase === 'clue' && (p.phase !== 'clue' || p.turn !== v.turn)) api.sfx('card'); // new turn, new card
    else if (v.phase === 'clue' && String(p.spectrum) !== String(v.spectrum)) api.sfx('flip'); // the psychic drew a new card
    else if (p.phase === 'clue' && v.phase === 'guess') api.sfx('pop');
    else if (v.teamsMode && p.phase === 'guess' && v.phase === 'guess' && dialStep(v.teamDial) !== dialStep(p.teamDial)) api.sfx('tick', tickOpts(v.teamDial));
    else if (p.phase === 'guess' && v.phase === 'guess' && locked(v) > locked(p)) api.sfx('vote', { rate: 0.95 + Math.min(locked(v), 8) * 0.02 });
    else if (p.phase !== 'reveal' && v.phase === 'reveal') {
      const pay = payoff(v);
      const at = (ms, fn) => later.push(setTimeout(fn, ms));
      if (p.timerEnds && v.now >= p.timerEnds - 600) api.sfx('timeup'); // ran out of time
      api.sfx('sweep', { vol: 0.85 });
      at(1000, () => api.sfx('needle', { vol: 0.7 }));
      if (!pay.none) ZONE_AT.forEach((ms, i) => at(ms, () => api.sfx('zone', { vol: 0.45 + i * 0.1, rate: [1, 1.122, 1.335][i], force: true })));
      at(1900, () => {
        if (pay.none) return;
        if (pay.best === 4) { api.sfx('correct', { force: true }); api.sfx('cheer', { force: true }); }
        else if (pay.best === 3) api.sfx('correct');
        else if (pay.best === 2) api.sfx('ding', { rate: 0.9 });
        else api.sfx('bad');
      });
    }
  }

  // ---------------------------------------------------------------- needle spring
  // A little physics for the needles: a damped spring toward the target angle, so a
  // tap or a drag swings the needle there with a small overshoot (like the real dial).
  // Runs only in a browser; elsewhere the needle just sits at its angle.
  const springs = new Map(); // key -> { el, x, v, to }
  let rafOn = false;
  const canAnim = typeof requestAnimationFrame === 'function' && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function spring(key, el, to) {
    if (!el) return;
    if (!canAnim) { el.style.setProperty('--r', to.toFixed(1) + 'deg'); return; }
    let s = springs.get(key);
    // A new needle (new turn, new screen) starts where it was drawn, not where the old one was.
    if (!s || (s.el !== el && !(s.el && s.el.isConnected))) {
      const drawn = parseFloat(el.style.getPropertyValue('--r'));
      s = { x: Number.isFinite(drawn) ? drawn : to, v: 0 }; springs.set(key, s);
    }
    s.el = el; s.to = to;
    el.style.setProperty('--r', s.x.toFixed(1) + 'deg'); // a re-render reset it: put it back where it was
    if (!rafOn) { rafOn = true; let t0 = 0; requestAnimationFrame(function step(t) {
      const dt = Math.min(0.032, t0 ? (t - t0) / 1000 : 0.016); t0 = t;
      let moving = false;
      springs.forEach((sp, k) => {
        if (!sp.el.isConnected) { springs.delete(k); return; }
        const a = -260 * (sp.x - sp.to) - 20 * sp.v; // stiffness, damping (a little bounce)
        sp.v += a * dt; sp.x += sp.v * dt;
        if (Math.abs(sp.x - sp.to) < 0.05 && Math.abs(sp.v) < 0.5) { sp.x = sp.to; sp.v = 0; } else moving = true;
        sp.el.style.setProperty('--r', sp.x.toFixed(2) + 'deg');
      });
      if (moving) requestAnimationFrame(step); else rafOn = false;
    }); }
  }
  const deg = (x) => (clamp(x) - 50) * 1.8;

  // ---------------------------------------------------------------- TV
  // A fixed frame; each part re-draws only when its own HTML changes (so the reveal plays once).
  const FRAME = '<div class="wl-tv"><main class="wl-main"><div class="wl-head" id="wl-head"></div><div class="wl-dev" id="wl-dev"></div><div class="wl-status" id="wl-status"></div></main>' +
    '<aside class="wl-side"><div class="wl-side-h" id="wl-side-h"></div><div class="wl-rows" id="wl-rows"></div><div class="wl-ctl" id="wl-ctl"></div></aside></div>';

  function headHtml(v) {
    const p = v.psychic || {};
    const teamTag = v.teamsMode && v.psychicTeam ? ' · Team ' + v.psychicTeam : '';
    if (v.phase === 'clue') return '<div class="wl-k">' + (v.skipped ? 'Time ran out for ' + esc(v.skipped) + ' · next psychic' : 'Psychic' + teamTag) + '</div><div class="wl-said">' + PG.avatar(p) + '<span><b>' + esc(p.name) + '</b> is thinking of a clue<i class="wl-dots"></i></span></div>';
    if (v.clue) {
      const n = v.clue.length;
      return '<div class="wl-k">' + esc(p.name) + '’s clue</div><div class="wl-clue ' + (n <= 14 ? 'sz-l' : n <= 24 ? 'sz-m' : 'sz-s') + '">“' + esc(v.clue) + '”</div>';
    }
    return '<div class="wl-k">The clue</div><div class="wl-said spoken">' + PG.avatar(p) + '<span><b>' + esc(p.name) + '</b> said it out loud</span></div>';
  }
  function statusHtml(v) {
    if (v.teamsMode) {
      if (v.phase === 'clue') return '<span class="wl-st dim">' + PG.icon('lock') + ' Only Team ' + v.psychicTeam + ' can see the target</span>' + timer(v);
      if (v.phase === 'guess') return '<span class="wl-st">Team ' + v.guessingTeam + ' is guessing · Captain <b>' + esc((v.captain && v.captain.name) || '…') + '</b> holds the dial</span>' + timer(v);
      const gp = (v.guesses && v.guesses[0]) ? v.guesses[0].pts : null;
      return '<span class="wl-st rev">' + (gp === null ? 'Team ' + v.guessingTeam + ' made no guess' : 'Team ' + v.guessingTeam + ' <b>+' + gp + '</b>') +
        ' · Team ' + v.psychicTeam + ' (psychic) <b>+' + (v.psychicPts || 0) + '</b></span>';
    }
    if (v.phase === 'clue') return '<span class="wl-st dim">' + PG.icon('lock') + ' Only the psychic can see the target</span>' + timer(v);
    if (v.phase === 'guess') return '<span class="wl-st">Turn the dial on your phone · <b>' + locked(v) + '</b> of ' + v.guessers.length + ' locked in</span>' + timer(v);
    // Reveal: plain facts only. Bullseyes already show on the dial (+4 badges)
    // and in the scoreboard (+gained), so no verdict line here.
    // "Average score" is points per guess (0 to 4); the history's "avg dial" is a dial position (0 to 100).
    return '<span class="wl-st rev">Average score <b>' + (v.avg || 0) + ' pts</b> · ' + pname(v) + ' (psychic) <b>+' + (v.psychicPts || 0) + '</b></span>';
  }
  // Team mode: a dot in the team's color before each name. The score
  // shown is the team's total (the server sends it per player).
  function teamDot(s) {
    return s.team && s.teamColor ? '<i class="wl-tm" style="background:' + s.teamColor + '" title="' + esc(s.teamName || ('Team ' + s.team)) + '"></i>' : '';
  }
  // The scoreboard, as a race. Rows stay in a fixed DOM order (by player id) and CSS
  // `order` sorts them by rank, so each player keeps the same row and bar: the bar
  // grows from that player's old score to the new one, and the row slides to its new
  // place (FLIP below). For the first moments of a reveal the board still shows the
  // scores from before the turn (pre), so the dial gets the drama first.
  function rowsHtml(v, pre) {
    const rev = v.phase === 'reveal' && !pre;
    const list = v.scores.map((s) => Object.assign({}, s, pre ? { score: s.score - (s.gained || 0), move: null } : {}));
    const ranked = list.slice().sort((a, b) => b.score - a.score);
    const max = Math.max(1, ...list.map((x) => x.score));
    const byId = list.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return byId.map((s) => {
      const g = v.guessers.find((x) => x.id === s.id);
      const psy = v.psychic && s.id === v.psychic.id;
      let mark = '';
      if (psy) mark = '<i class="psy" role="img" aria-label="Psychic">' + PG.icon('target') + '</i>';
      else if (v.phase === 'guess' && g) mark = g.locked ? '<i class="ok">✓</i>' : '<i class="wait">…</i>';
      const fill = s.teamColor || s.color || '#ffb347';
      return '<div class="wl-row' + (psy ? ' psy' : '') + '" data-id="' + esc(s.id) + '" style="order:' + ranked.findIndex((x) => x.id === s.id) + '">' + teamDot(s) + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' + mark +
        (rev && s.gained ? '<em>+' + s.gained + '</em>' : '') + (rev ? moveChip(s, true) : '') + '<b>' + s.score + '</b>' +
        '<span class="wl-race"><i style="width:' + Math.round(100 * s.score / max) + '%;background:' + esc(fill) + '"></i></span></div>';
    }).join('');
  }
  // FLIP: rows that changed place slide there instead of jumping.
  function slideRows(box, draw) {
    const kids = box && box.children ? [...box.children] : null;
    if (!kids || !kids.length || !kids[0].getBoundingClientRect || !canAnim) { draw(); return; }
    const before = new Map(kids.map((r) => [r.dataset.id, r.getBoundingClientRect().top]));
    draw();
    [...box.children].forEach((r) => {
      const was = before.get(r.dataset.id);
      if (was === undefined || !r.animate) return;
      const dy = was - r.getBoundingClientRect().top;
      if (Math.abs(dy) < 3) return;
      r.dataset.fxMoved = '1'; // the shared rank slide (fx.js) leaves this row alone
      r.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }
  // Past turns: spectrum, target vs the room's average guess, and who
  // was psychic. Newest last. limit caps how many rows show. noHead
  // skips the heading (the phone <details> labels itself).
  function historyHtml(v, limit, noHead) {
    const items = (v.history || []).slice(-(limit || 99));
    if (!items.length) return '';
    return (noHead ? '' : '<div class="wl-hist-k">Past turns</div>') + items.map((h) => {
      const sp = h.spectrum || [];
      const off = h.avgGuess === null || h.avgGuess === undefined ? '' : ' · ' + (v.teamsMode ? 'dial ' : 'avg dial ') + Math.round(h.avgGuess);
      return '<div class="wl-hist-row"><span class="rk">T' + h.turn + '</span><span class="sp">' + esc(sp[0] || '') + ' | ' + esc(sp[1] || '') + '</span>' +
        '<span class="tg">target ' + h.target + off + '</span>' +
        (h.psychic ? '<span class="psy">' + esc(h.psychic.name) + '</span>' : '') + '</div>';
    }).join('');
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  // Final scores on the phone: top 3 plus your own row, the rest folded (the TV shows them all), so 5+ players fit one screen.
  function scoreRows(v, api) {
    const row = (s) => '<div class="player-row' + (api.me && s.id === api.me.id ? ' me' : '') + '"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + teamDot(s) + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span><span class="wl-pts">' + s.score + '</span></div>';
    if (v.scores.length <= 4) return v.scores.map(row).join('');
    const short = v.scores.filter((s, i) => i < 3 || (api.me && s.id === api.me.id));
    return short.map(row).join('') + '<details class="wl-more"><summary>All scores</summary>' + v.scores.map(row).join('') + '</details>';
  }
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  function overHtml(v, api) {
    const w = v.scores.filter((s) => (v.winners || []).includes(s.id));
    const two = v.scores.length > 4; // two or three columns, so the final board always fits the TV
    const rows = v.scores.map((s) => {
      return '<div class="wl-row' + ((v.winners || []).includes(s.id) ? ' win' : '') + '"><span class="rk">' + s.rank + '</span>' + teamDot(s) + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span><b>' + s.score + '</b></div>';
    }).join('');
    // Team mode: the title names the winning team, not every member.
    let title;
    if (v.teamsMode && v.teams) {
      const top = Math.max.apply(null, v.teams.map((t) => t.score));
      const wt = v.teams.filter((t) => t.score === top);
      title = wt.map((t) => esc(t.name)).join(' & ') + (wt.length > 1 ? ' tie!' : ' wins!');
    } else {
      title = w.length ? w.map((x) => esc(x.name)).join(' & ') + (w.length > 1 ? ' tie!' : ' wins!') : 'Thanks for playing!';
    }
    return '<div class="wl-tv over"><div class="wl-over">' +
      '<div class="wl-k">Game over</div>' +
      '<div class="wl-champ">' + w.map((x) => '<span class="wl-champ-av">' + PG.avatar(x) + '<i>' + PG.icon('crown') + '</i></span>').join('') + '</div>' +
      '<h1>' + title + '</h1>' +
      (w[0] ? '<div class="wl-over-sub">' + w[0].score + ' points · ' + (v.teamsMode ? 'best minds in the room' : 'best mind reader in the room') + '</div>' : '') +
      '<div class="wl-board' + (two ? ' two' : '') + (v.scores.length > 8 ? ' three' : '') + '"' + (two ? ' style="grid-template-rows:repeat(' + Math.ceil(v.scores.length / (v.scores.length > 8 ? 3 : 2)) + ',auto)"' : '') + '>' + rows + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="wl-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'over') { clearTimeout(rowsTimer); api.render(el, overHtml(v, api)); return; }
    api.render(el, FRAME);
    const q = (id) => el.querySelector('#' + id);
    const rev = v.phase === 'reveal';
    // Team mode, guess phase: one live needle in the guessing team's
    // color, at the captain's current dial position — the TV shows what
    // the captain's phone shows. No swing: it moves as they drag.
    const teamColor = (id) => { const t = (v.teams || []).find((x) => x.id === id); return t ? t.color : '#888'; };
    const live = v.teamsMode && v.phase === 'guess' && v.guessingTeam
      ? [{ value: v.teamDial === null || v.teamDial === undefined ? 50 : v.teamDial, color: teamColor(v.guessingTeam), name: v.guessingTeam }] : null;
    const o = rev ? { id: 'tv', target: v.target, bands: v.bands, shutter: 'open', needles: v.guesses, swing: true, pay: payoff(v), cls: 'pay' + payoff(v).best }
      : live ? { id: 'tv', shutter: 'closed', needles: live }
      : { id: 'tv', shutter: 'closed', needle: 50, wobble: v.phase === 'guess' };
    api.render(q('wl-head'), '<div class="wl-head-in ' + v.phase + '">' + headHtml(v) + '</div>');
    api.render(q('wl-dev'), dialBox(o, rev ? v.guesses : live, live ? {} : { swing: true, pts: true }) + spec(v));
    api.render(q('wl-status'), statusHtml(v));
    api.render(q('wl-side-h'), '<span class="wl-k">Turn ' + v.turn + ' of ' + v.turns + '</span><span class="wl-k sc">Score</span>');
    drawRows(q('wl-rows'), v, api);
    q('wl-rows').classList.toggle('many', v.scores.length > 8);
    api.render(q('wl-ctl'), api.isController
      ? '<button class="btn btn-ghost btn-sm btn-block' + (rev && v.nextAt ? ' wl-auto' : '') + '" data-act="next"' + autoStyle(v, api) + '>' + (rev ? 'Next turn ›' : v.phase === 'guess' ? 'Reveal now ›' : 'Clue given ›') + '</button>' : '');
    // Team mode: the captain's live needle swings on a spring as they drag.
    if (live && el.querySelector) { const gn = el.querySelector('.wl-dev .wl-gn'); if (gn) spring('tv-live', gn, deg(live[0].value)); }
  }
  // Reveal: a bar fills inside the Next button until the next turn starts by itself.
  // Worked out once per reveal (a re-draw must not restart or jump the fill).
  const autoMemo = {};
  function autoStyle(v, api, where) {
    if (v.phase !== 'reveal' || !v.nextAt) return '';
    const m = autoMemo[where || 'tv'];
    if (m && m.at === v.nextAt) return m.css;
    const now = api.now ? api.now() : Date.now();
    const total = Math.max(1, v.nextAt - (v.revealAt || v.nextAt - 8000));
    const left = Math.max(0, Math.min(total, v.nextAt - now));
    const css = ' style="--wl-left:' + (left / 1000).toFixed(2) + 's;--wl-done:' + (1 - left / total).toFixed(3) + '"';
    autoMemo[where || 'tv'] = { at: v.nextAt, css };
    return css;
  }
  // Rows: during the first ~2.4 s of a reveal show the old scores, then the new ones.
  const DRAMA_MS = 2400;
  let rowsTimer = null;
  function drawRows(box, v, api) {
    if (!box) return;
    clearTimeout(rowsTimer);
    const age = v.phase === 'reveal' && v.revealAt ? (api.now ? api.now() : Date.now()) - v.revealAt : Infinity;
    const pre = age < DRAMA_MS;
    const put = (html) => { if (box.__html !== html) slideRows(box, () => api.render(box, html)); };
    put(rowsHtml(v, pre));
    if (pre) rowsTimer = setTimeout(() => put(rowsHtml(v, false)), DRAMA_MS - age);
  }

  // ---------------------------------------------------------------- phone
  // Drag the red needle on the dial (or use the slider). Local only; sent on Lock in.
  let dragging = false, dragMode = 'angle', lastTen = null, lastStep = null;
  let lastPick = null;
  // Team mode: the captain's live dial. phone() sets liveDial while the
  // captain is aiming; setMine sends throttled updates so the TV needle
  // follows the captain's phone. Null everywhere else.
  let liveDial = null, lastLiveVal = null, lastLiveAt = 0;
  function setMine(val, feel) {
    val = Math.round(clamp(val));
    const g = document.getElementById('wl-mine');
    if (g) spring('ph-mine', g, deg(val));
    const r = document.getElementById('wl-range');
    if (r) {
      if (Number(r.value) !== val) r.value = val;
      r.setAttribute('aria-valuetext', val + ' percent across the spectrum');
    }
    const h = document.getElementById('wl-val');
    if (h) h.value = val;
    // A light buzz under the thumb every 10 steps while aiming, and a detent click every 5.
    const ten = Math.floor(val / 10);
    if (feel && lastTen !== null && ten !== lastTen && navigator.vibrate) { try { navigator.vibrate(4); } catch (_) {} }
    lastTen = ten;
    const step = dialStep(val);
    if (feel && lastStep !== null && step !== lastStep && typeof SFX !== 'undefined') SFX.play('wavelength/tick', tickOpts(val));
    lastStep = step;
    // Painting or resuming is not a move. Only input can update the team's dial.
    if (feel && liveDial && val !== lastLiveVal && Date.now() - lastLiveAt > 120) { lastLiveVal = val; lastLiveAt = Date.now(); liveDial(val); }
  }
  function valueAt(svg, e) {
    const b = svg.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width * VW - CX;
    const y = CY - (e.clientY - b.top) / b.height * VH;
    const a = y > 0 ? Math.atan2(y, x) : (x < 0 ? Math.PI : 0);
    return 100 - (a / Math.PI) * 100;
  }
  // Two ways to aim, picked when the finger goes down and kept for the whole drag (no jumps):
  // on the dial's face the needle follows the finger around the arc; near the hub or on the
  // spectrum card below it, left-right position sets the needle (easy with one thumb).
  function lineAt(svg, e) {
    const b = svg.getBoundingClientRect();
    return ((e.clientX - b.left) / b.width * VW - (CX - R)) / (2 * R) * 100;
  }
  const aimAt = (svg, e) => (dragMode === 'angle' ? valueAt(svg, e) : lineAt(svg, e));
  document.addEventListener('pointerdown', (e) => {
    const zone = e.target.closest && e.target.closest('#wl-zone');
    const svg = zone && document.getElementById('wl-pick');
    if (!svg) return;
    const b = svg.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width * VW - CX, y = CY - (e.clientY - b.top) / b.height * VH;
    dragMode = e.target.closest('#wl-pick') && y > 0 && Math.hypot(x, y) > R * 0.32 ? 'angle' : 'line';
    dragging = true;
    lastTen = null;
    lastStep = dialStep(Number((document.getElementById('wl-val') || {}).value));
    e.preventDefault();
    setMine(aimAt(svg, e), true);
  });
  document.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const svg = document.getElementById('wl-pick');
    if (svg) setMine(aimAt(svg, e), true); else dragging = false;
  });
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { dragging = false; }));
  document.addEventListener('input', (e) => { if (e.target.id === 'wl-range') setMine(Number(e.target.value), true); });
  // Fine-tune buttons beside the slider: one step per tap.
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-wl-nudge]');
    if (!b) return;
    const h = document.getElementById('wl-val');
    if (!h) return;
    setMine(Number(h.value) + Number(b.dataset.wlNudge));
    if (typeof SFX !== 'undefined') SFX.play('wavelength/tick', tickOpts(Number(h.value)));
    if (navigator.vibrate) { try { navigator.vibrate(6); } catch (_) {} }
  });

  let buzzed = null;
  function clueBox(v) {
    return v.clue ? '<div class="wl-cluebox"><small>' + pname(v) + '’s clue</small>“' + esc(v.clue) + '”</div>'
      : '<div class="wl-cluebox said">' + PG.icon('speak') + ' ' + pname(v) + ' said it out loud</div>';
  }
  function phone(el, v, api) {
    const me = v.me || {};
    // A buzz sized to your result, timed with the TV's payoff.
    if (api.prev && v !== buzzed && api.prev.phase !== 'reveal' && v.phase === 'reveal' && navigator.vibrate && api.me) {
      buzzed = v;
      const g = (v.guesses || []).find((x) => x.id === api.me.id || (v.teamsMode && me.team === v.guessingTeam));
      const pts = me.psychic || me.isPsychicTeam ? (v.psychicPts ? 3 : 0) : g ? g.pts : null;
      const pat = pts === 4 ? [40, 50, 40, 50, 90] : pts === 3 ? [40, 50, 40] : pts === 2 ? [40] : pts === 0 ? [120] : null;
      if (pat) setTimeout(() => { try { navigator.vibrate(pat); } catch (_) {} }, api.mode === 'phones' ? 0 : 1900);
    }
    const remote = api.mode === 'phones';
    // Team mode: while the captain is aiming, their drags go live to the TV.
    liveDial = (v.teamsMode && v.phase === 'guess' && me.isCaptain) ? (val) => api.action('dial', { value: val }) : null;
    if (!liveDial) { lastLiveVal = null; lastLiveAt = 0; }
    if (v.phase !== 'guess') lastPick = null;
    let body = '<div class="wl-strip"><span>Turn <b>' + v.turn + '</b> / ' + v.turns + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const mine = v.scores.find((s) => api.me && s.id === api.me.id);
      const rank = mine ? mine.rank : v.scores.length;
      const won = api.me && (v.winners || []).includes(api.me.id);
      // Host buttons sit right under the result card, so they never fall below the fold with a big group.
      body += '<div class="wl-pcard"><div class="big">' + (won ? 'You win!' : 'You finished #' + rank) + '</div><p>' + (me.score || 0) + ' points</p></div>' +
        (api.isHost ? '<div class="row" style="margin:10px 0 14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        statsHtml(v) +
        scoreRows(v, api);
    } else if (me.psychic) {
      body += '<div class="wl-role"><span>You are the psychic</span></div>';
      if (v.phase === 'clue') {
        body += dialBox({ target: v.target, bands: v.bands }) + spec(v);
        // Both ways, any mode: type it (shows big on the TV) or say it and tap.
        body += '<form data-act="clue" class="wl-form"><input class="input" id="wl-clue" name="text" data-keep maxlength="40" placeholder="Your clue (no numbers)" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Send</button></form>' +
          '<div class="wl-or"><span>or</span></div>' +
          '<button class="btn btn-ghost btn-block" data-act="clue" data-spoken="1">' + PG.icon('speak') + ' I said it out loud instead</button>';
        if (me.canReroll) body += '<p class="center wl-reroll"><button class="btn btn-ghost wl-link" data-act="reroll">New spectrum (' + me.rerollsLeft + ' left)</button></p>';
      } else if (v.phase === 'guess') {
        body += clueBox(v) + dialBox({ target: v.target, bands: v.bands }) + spec(v) +
          (v.teamsMode
            ? '<div class="wl-wait">Team ' + v.guessingTeam + ' is guessing<i class="wl-dots"></i></div>'
            : '<div class="wl-wait">Everyone is guessing<i class="wl-dots"></i> <b>' + locked(v) + '/' + v.guessers.length + '</b></div>') +
          (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Reveal now ›</button>' : '');
      } else {
        body += '<div class="wl-pcard' + (remote ? '' : ' late') + '"><div class="big">+' + (v.psychicPts || 0) + ' for ' + (v.teamsMode ? 'Team ' + v.psychicTeam : 'you') + '</div><p>' + (v.teamsMode ? 'Team ' + v.guessingTeam + ' scored ' + (v.avg || 0) + ' pts' : 'Average score ' + (v.avg || 0) + ' pts') + '</p></div>' +
          dialBox({ late: !remote, target: v.target, bands: v.bands, needles: v.guesses, cls: 'zones' }, v.guesses, { pts: true }) + spec(v) +
          '<button class="btn btn-primary btn-big btn-block wl-next wl-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>Next turn ›</button>';
      }
    } else if (v.phase === 'clue') {
      if (v.teamsMode && me.isPsychicTeam) {
        // Your team is psychic: you know the target, X gives the clue.
        body += '<div class="wl-role"><span>Your team is psychic</span></div>' + dialBox({ target: v.target, bands: v.bands }) + spec(v) +
          '<div class="wl-wait">' + pname(v) + ' is giving the clue for Team ' + v.psychicTeam + '<i class="wl-dots"></i></div>' +
          (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Clue given ›</button>' : '');
      } else {
        body += '<div class="wl-pcard">' + PG.avatar(v.psychic) + '<div class="big">' + pname(v) + ' is the psychic</div><p>Wait for the clue, then turn the dial.</p></div>' +
          (remote ? dialBox({ id: 'ph', shutter: 'closed', needle: 50 }) : '') + spec(v) +
          (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Clue given ›</button>' : '');
      }
    } else if (v.phase === 'guess') {
      if (v.teamsMode && me.isPsychicTeam) {
        // Your team gave the clue: you know the target, just watch.
        body += clueBox(v) + dialBox({ target: v.target, bands: v.bands }) + spec(v) +
          '<div class="wl-wait">Team ' + v.guessingTeam + ' is guessing<i class="wl-dots"></i></div>' +
          (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Reveal now ›</button>' : '');
      } else if (v.teamsMode && !me.isCaptain) {
        // Your captain holds the dial: watch it move live on your phone.
        const dialVal = v.teamDial === null || v.teamDial === undefined ? 50 : v.teamDial;
        body += clueBox(v) + dialBox({ needle: dialVal, cls: 'set', spr: true }) + spec(v) +
          '<div class="wl-wait">Your captain <b>' + esc((v.captain && v.captain.name) || '…') + '</b> holds the dial for Team ' + v.guessingTeam + '<i class="wl-dots"></i></div>';
      } else {
      const has = me.guess !== null && me.guess !== undefined;
      if (has) lastPick = { turn: v.turn, value: me.guess }; // "Change my guess" starts from where you were
      // A captain who reloads or takes over starts from the team's last accepted position.
      const initial = v.teamsMode && Number.isFinite(v.teamDial) ? v.teamDial : 50;
      const val = has ? me.guess : !v.teamsMode && lastPick && lastPick.turn === v.turn ? lastPick.value : initial;
      const dv = dialBox({ needle: val, pick: !has, cls: has ? 'set' : 'pick' }) + spec(v);
      body += clueBox(v) + (has ? dv : '<div id="wl-zone" class="wl-zone">' + dv + '</div>') +
        (has
          ? '<div class="wl-locked">Locked in ✓</div>' +
            (v.teamsMode ? '' : '<div class="wl-hint">' + (remote ? 'Waiting on the others' : 'Look at the TV') + ' · <b>' + locked(v) + '/' + v.guessers.length + '</b> locked in</div>') +
            '<button class="btn btn-ghost btn-block wl-change" data-act="unlock">Change my guess</button>'
          : '<div class="wl-hint">' + (v.teamsMode ? 'Drag the needle or slide on the card. The TV follows you.' : 'Drag the needle, or slide your thumb along the card.') + '</div>' +
            '<div data-form><div class="wl-fine"><button type="button" class="btn btn-ghost wl-nudge" data-wl-nudge="-1" aria-label="Nudge left">‹</button>' +
            '<input type="range" min="0" max="100" value="' + val + '" id="wl-range" data-keep class="wl-range" aria-label="Your guess" aria-description="' + esc('Left end: ' + (v.spectrum || [])[0] + '. Right end: ' + (v.spectrum || [])[1] + '.') + '">' +
            '<button type="button" class="btn btn-ghost wl-nudge" data-wl-nudge="1" aria-label="Nudge right">›</button></div><input type="hidden" name="value" id="wl-val" value="' + val + '">' +
            '<button class="btn btn-primary btn-big btn-block" data-act="guess">' + (v.teamsMode ? 'LOCK IN for Team ' + v.guessingTeam : 'LOCK IN') + '</button></div>') +
        (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Reveal now ›</button>' : '');
      }
    } else if (v.phase === 'reveal') {
      // TV mode: the verdict waits until the TV dial has opened, so phones do not spoil it.
      const late = remote ? '' : ' late';
      if (v.teamsMode) {
        const teamEntry = (v.guesses || [])[0] || null;
        const teamOff = teamEntry ? Math.abs(teamEntry.value - v.target) : null;
        if (me.isPsychicTeam) {
          body += '<div class="wl-pcard' + (remote ? '' : ' late') + '"><div class="big">+' + (v.psychicPts || 0) + ' for Team ' + v.psychicTeam + '</div><p>Team ' + v.guessingTeam + ' scored ' + (v.avg || 0) + ' pts</p></div>' +
            dialBox({ late: !remote, target: v.target, bands: v.bands, needles: v.guesses, cls: 'zones' }, v.guesses, { pts: true }) + spec(v) +
            (api.isHost ? '<button class="btn btn-primary btn-big btn-block wl-next wl-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>Next turn ›</button>' : '');
        } else {
          body += '<div class="wl-pcard' + late + '"><div class="big">' + (teamEntry ? (teamEntry.pts ? '+' + teamEntry.pts + ' points' : '0 points') : 'No guess') + '</div><p>' +
            (teamEntry ? 'Team ' + v.guessingTeam + ' was ' + teamOff + ' off' : 'Your team did not guess this time') + '</p></div>' +
            dialBox({ late: !!late, target: v.target, bands: v.bands, needles: remote ? v.guesses : null, needle: !remote && teamEntry ? teamEntry.value : null }, remote ? v.guesses : null, { pts: true }) + spec(v) +
            (api.isHost ? '<button class="btn btn-primary btn-big btn-block wl-next wl-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>Next turn ›</button>' : '');
        }
      } else {
      const mine = (v.guesses || []).find((g) => api.me && g.id === api.me.id);
      const off = mine ? Math.abs(mine.value - v.target) : null;
      // Reveal verdict, kept plain: just the points. How close you were
      // is in the line below; the dial already shows the bands/badges.
      body += '<div class="wl-pcard' + late + '"><div class="big">' + (mine ? (mine.pts ? '+' + mine.pts + ' points' : '0 points') : 'Round over') + '</div><p>' +
        (mine ? 'You were ' + off + ' off' : 'You did not guess this time') + '</p></div>' +
        dialBox({ late: !!late, target: v.target, bands: v.bands, needles: remote ? v.guesses : null, needle: !remote && mine ? mine.value : null }, remote ? v.guesses : null, { pts: true }) + spec(v) +
        (api.isHost ? '<button class="btn btn-primary btn-big btn-block wl-next wl-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>Next turn ›</button>' : '');
      }
    }
    // Past turns belong on the phone, not the TV: collapsed, so it never
    // crowds the dial. Same data the TV used to show; game over keeps
    // its own full history on both screens.
    if ((v.history || []).length && v.phase !== 'over') body += '<details class="wl-hist-ph"><summary>Past turns</summary><div class="wl-hist">' + historyHtml(v, 99, true) + '</div></details>';
    api.render(el, '<div class="wl-ph' + (v.phase === 'over' ? ' wl-ph-over' : '') + '">' + body + '</div>');
    // keep the needle and hidden value in step with a slider that survived a re-render
    const r = el.querySelector('#wl-range');
    if (r) setMine(Number(r.value));
    // Team mode: teammates watch the captain's needle swing on a spring.
    const watch = v.phase === 'guess' && v.teamsMode && !me.isCaptain && !me.isPsychicTeam && el.querySelector('.wl-red.spr');
    if (watch) spring('ph-watch', watch, deg(v.teamDial === null || v.teamDial === undefined ? 50 : v.teamDial));
  }

  // Looks (the host's Look setting): 70s Retro (default), Synthwave, Oscilloscope.
  // The shell puts the id on body[data-gtheme]; wavelength.css paints each one.
  const LOOKS = ['retro', 'synth', 'scope'];
  const themeOf = (settings) => (settings && LOOKS.includes(settings.look) ? settings.look : 'retro');

  // mood: the retro 70s playlist. quietPhases: no shell phase chime; tv() plays its own few sounds.
  PG.register('wavelength', { art, tv, phone, mood: 'retro', quietPhases: true, themeOf });
})();
