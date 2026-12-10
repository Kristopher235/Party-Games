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
    let s = '<svg class="wl-dial' + (o.cls ? ' ' + o.cls : '') + '"' + (o.pick ? ' id="wl-pick"' : '') + ' viewBox="0 0 ' + VW + ' ' + VH + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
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
      s += '<g class="wl-red' + (o.wobble ? ' wobble' : '') + '"' + (o.pick ? ' id="wl-mine"' : '') + ' style="--r:' + rot(o.needle) + 'deg">' +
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
  function dialBox(o, needles, opts) { return '<div class="wl-dialbox">' + dial(o) + toks(needles, opts) + '</div>'; }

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
    const fs = big ? 'calc(var(--u) * 1.7)' : '15px';
    if (s.move > 0) return '<span style="color:#2fd27a;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span style="color:#ff5b6e;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u25bc' + (-s.move) + '</span>';
    return '<span style="color:#b9b3d9;font-weight:900;font-size:' + fs + ';min-width:2.8em;text-align:right">\u2013</span>';
  }

  // ---------------------------------------------------------------- sound (TV only)
  // Compare the previous view: clue given -> pop, a guess locked -> vote, reveal -> needle, then cheer (room avg 3+) or ding (2).
  let heard = null;
  function sounds(v, api) {
    if (v === heard) return; // same view re-drawn (room update): no repeat
    heard = v;
    const p = api.prev;
    if (!p || !api.sfx || p.turns !== v.turns) return; // first render or a new game
    if (p.phase === 'clue' && v.phase === 'guess') api.sfx('pop');
    else if (p.phase === 'guess' && v.phase === 'guess' && locked(v) > locked(p)) api.sfx('vote');
    else if (p.phase !== 'reveal' && v.phase === 'reveal') {
      api.sfx('needle');
      const pts = v.psychicPts || 0;
      const next = pts >= 3 ? 'cheer' : pts === 2 ? 'ding' : null;
      if (next) setTimeout(() => api.sfx(next), 1900);
    }
  }

  // ---------------------------------------------------------------- TV
  // A fixed frame; each part re-draws only when its own HTML changes (so the reveal plays once).
  const FRAME = '<div class="wl-tv"><main class="wl-main"><div class="wl-head" id="wl-head"></div><div class="wl-dev" id="wl-dev"></div><div class="wl-status" id="wl-status"></div></main>' +
    '<aside class="wl-side"><div class="wl-side-h" id="wl-side-h"></div><div class="wl-rows" id="wl-rows"></div><div class="wl-ctl" id="wl-ctl"></div></aside></div>';

  function headHtml(v) {
    const p = v.psychic || {};
    const teamTag = v.teamsMode && v.psychicTeam ? ' · Team ' + v.psychicTeam : '';
    if (v.phase === 'clue') return '<div class="wl-k">Psychic' + teamTag + '</div><div class="wl-said">' + PG.avatar(p) + '<span><b>' + esc(p.name) + '</b> is thinking of a clue<i class="wl-dots"></i></span></div>';
    if (v.clue) {
      const n = v.clue.length;
      return '<div class="wl-k">' + esc(p.name) + '’s clue</div><div class="wl-clue ' + (n <= 14 ? 'sz-l' : n <= 24 ? 'sz-m' : 'sz-s') + '">“' + esc(v.clue) + '”</div>';
    }
    return '<div class="wl-k">The clue</div><div class="wl-said spoken">' + PG.avatar(p) + '<span><b>' + esc(p.name) + '</b> said it out loud</span></div>';
  }
  function statusHtml(v) {
    if (v.teamsMode) {
      if (v.phase === 'clue') return '<span class="wl-st dim">🔒 Only Team ' + v.psychicTeam + ' can see the target</span>';
      if (v.phase === 'guess') return '<span class="wl-st">Team ' + v.guessingTeam + ' is guessing · Captain <b>' + esc((v.captain && v.captain.name) || '…') + '</b> holds the dial</span>' + timer(v);
      const gp = (v.guesses && v.guesses[0]) ? v.guesses[0].pts : null;
      return '<span class="wl-st rev">' + (gp === null ? 'Team ' + v.guessingTeam + ' made no guess' : 'Team ' + v.guessingTeam + ' <b>+' + gp + '</b>') +
        ' · Team ' + v.psychicTeam + ' (psychic) <b>+' + (v.psychicPts || 0) + '</b></span>';
    }
    if (v.phase === 'clue') return '<span class="wl-st dim">🔒 Only the psychic can see the target</span>';
    if (v.phase === 'guess') return '<span class="wl-st">Turn the dial on your phone · <b>' + locked(v) + '</b> of ' + v.guessers.length + ' locked in</span>' + timer(v);
    // Reveal: plain facts only. Bullseyes already show on the dial (+4 badges)
    // and in the scoreboard (+gained), so no verdict line here.
    return '<span class="wl-st rev">Room average <b>' + (v.avg || 0) + '</b> · ' + pname(v) + ' (psychic) <b>+' + (v.psychicPts || 0) + '</b></span>';
  }
  // Team mode: a dot in the team's color before each name. The score
  // shown is the team's total (the server sends it per player).
  function teamDot(s) {
    return s.team && s.teamColor ? '<i class="wl-tm" style="background:' + s.teamColor + '" title="' + esc(s.teamName || ('Team ' + s.team)) + '"></i>' : '';
  }
  function rowsHtml(v) {
    const rev = v.phase === 'reveal';
    return v.scores.map((s) => {
      const g = v.guessers.find((x) => x.id === s.id);
      const psy = v.psychic && s.id === v.psychic.id;
      let mark = '';
      if (psy) mark = '<i class="psy">🔮</i>';
      else if (v.phase === 'guess' && g) mark = g.locked ? '<i class="ok">✓</i>' : '<i class="wait">…</i>';
      return '<div class="wl-row' + (psy ? ' psy' : '') + '">' + teamDot(s) + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' + mark +
        (rev && s.gained ? '<em>+' + s.gained + '</em>' : '') + (rev ? moveChip(s, true) : '') + '<b>' + s.score + '</b>' +
        '<span class="wl-race"><i style="width:' + Math.round(100 * s.score / Math.max(1, ...v.scores.map((x) => x.score))) + '%"></i></span></div>';
    }).join('');
  }
  // Past turns: spectrum, target vs the room's average guess, and who
  // was psychic. Newest last. limit caps how many rows show. noHead
  // skips the heading (the phone <details> labels itself).
  function historyHtml(v, limit, noHead) {
    const items = (v.history || []).slice(-(limit || 99));
    if (!items.length) return '';
    return (noHead ? '' : '<div class="wl-hist-k">Past turns</div>') + items.map((h) => {
      const sp = h.spectrum || [];
      const off = h.avgGuess === null || h.avgGuess === undefined ? '' : ' · room avg ' + h.avgGuess;
      return '<div class="wl-hist-row"><span class="rk">T' + h.turn + '</span><span class="sp">' + esc(sp[0] || '') + ' | ' + esc(sp[1] || '') + '</span>' +
        '<span class="tg">target ' + h.target + off + '</span>' +
        (h.psychic ? '<span class="psy">' + esc(h.psychic.name) + '</span>' : '') + '</div>';
    }).join('');
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  function overHtml(v, api) {
    const w = v.scores.filter((s) => (v.winners || []).includes(s.id));
    const two = v.scores.length > 6;
    const rows = v.scores.map((s) => {
      return '<div class="wl-row' + ((v.winners || []).includes(s.id) ? ' win' : '') + '"><span class="rk">' + s.rank + '</span>' + teamDot(s) + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' + (s.gained ? '<em>+' + s.gained + '</em>' : '') + moveChip(s, true) + '<b>' + s.score + '</b></div>';
    }).join('');
    // Team mode: the title names the winning team, not every member.
    let title;
    if (v.teamsMode && v.teams) {
      const top = Math.max.apply(null, v.teams.map((t) => t.score));
      const wt = v.teams.filter((t) => t.score === top);
      title = wt.map((t) => esc(t.name)).join(' & ') + (wt.length > 1 ? ' tie!' : ' win!');
    } else {
      title = w.map((x) => esc(x.name)).join(' & ') + (w.length > 1 ? ' tie!' : ' wins!');
    }
    return '<div class="wl-tv over"><div class="wl-over">' +
      '<div class="wl-k">Game over</div>' +
      '<div class="wl-champ">' + w.map((x) => '<span class="wl-champ-av">' + PG.avatar(x) + '<i>👑</i></span>').join('') + '</div>' +
      '<h1>' + title + '</h1>' +
      '<div class="wl-over-sub">' + (w[0] ? w[0].score : 0) + ' points · best mind reader in the room</div>' +
      '<div class="wl-board' + (two ? ' two' : '') + (v.scores.length > 8 ? ' three' : '') + '"' + (two ? ' style="grid-template-rows:repeat(' + Math.ceil(v.scores.length / (v.scores.length > 8 ? 3 : 2)) + ',auto)"' : '') + '>' + rows + '</div>' +
      statsHtml(v) +
      (api.isController ? '<div class="wl-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    api.render(el, FRAME);
    const q = (id) => el.querySelector('#' + id);
    const rev = v.phase === 'reveal';
    // Team mode, guess phase: one live needle in the guessing team's
    // color, at the captain's current dial position — the TV shows what
    // the captain's phone shows. No swing: it moves as they drag.
    const teamColor = (id) => { const t = (v.teams || []).find((x) => x.id === id); return t ? t.color : '#888'; };
    const live = v.teamsMode && v.phase === 'guess' && v.guessingTeam
      ? [{ value: v.teamDial === null || v.teamDial === undefined ? 50 : v.teamDial, color: teamColor(v.guessingTeam), name: v.guessingTeam }] : null;
    const o = rev ? { id: 'tv', target: v.target, bands: v.bands, shutter: 'open', needles: v.guesses, swing: true }
      : live ? { id: 'tv', shutter: 'closed', needles: live }
      : { id: 'tv', shutter: 'closed', needle: 50, wobble: v.phase === 'guess' };
    api.render(q('wl-head'), '<div class="wl-head-in ' + v.phase + '">' + headHtml(v) + '</div>');
    api.render(q('wl-dev'), dialBox(o, rev ? v.guesses : live, live ? {} : { swing: true, pts: true }) + spec(v));
    api.render(q('wl-status'), statusHtml(v));
    api.render(q('wl-side-h'), '<span class="wl-k">Turn ' + v.turn + ' of ' + v.turns + '</span><span class="wl-k sc">Score</span>');
    api.render(q('wl-rows'), rowsHtml(v));
    q('wl-rows').classList.toggle('many', v.scores.length > 8);
    api.render(q('wl-ctl'), api.isController
      ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">' + (rev ? 'Next turn ›' : v.phase === 'guess' ? 'Reveal now ›' : 'Clue given ›') + '</button>' : '');
  }

  // ---------------------------------------------------------------- phone
  // Drag the red needle on the dial (or use the slider). Local only; sent on Lock in.
  let dragging = false;
  let lastPick = null;
  // Team mode: the captain's live dial. phone() sets liveDial while the
  // captain is aiming; setMine sends throttled updates so the TV needle
  // follows the captain's phone. Null everywhere else.
  let liveDial = null, lastLiveVal = null, lastLiveAt = 0;
  function setMine(val) {
    val = Math.round(clamp(val));
    const g = document.getElementById('wl-mine');
    if (g) g.style.setProperty('--r', rot(val) + 'deg');
    const r = document.getElementById('wl-range');
    if (r && Number(r.value) !== val) r.value = val;
    const h = document.getElementById('wl-val');
    if (h) h.value = val;
    if (liveDial && val !== lastLiveVal && Date.now() - lastLiveAt > 120) { lastLiveVal = val; lastLiveAt = Date.now(); liveDial(val); }
  }
  function valueAt(svg, e) {
    const b = svg.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width * VW - CX;
    const y = CY - (e.clientY - b.top) / b.height * VH;
    const a = y > 0 ? Math.atan2(y, x) : (x < 0 ? Math.PI : 0);
    return 100 - (a / Math.PI) * 100;
  }
  document.addEventListener('pointerdown', (e) => {
    const svg = e.target.closest && e.target.closest('#wl-pick');
    if (!svg) return;
    dragging = true;
    e.preventDefault();
    setMine(valueAt(svg, e));
  });
  document.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const svg = document.getElementById('wl-pick');
    if (svg) setMine(valueAt(svg, e)); else dragging = false;
  });
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { dragging = false; }));
  document.addEventListener('input', (e) => { if (e.target.id === 'wl-range') setMine(Number(e.target.value)); });

  function clueBox(v) {
    return v.clue ? '<div class="wl-cluebox"><small>' + pname(v) + '’s clue</small>“' + esc(v.clue) + '”</div>'
      : '<div class="wl-cluebox said">🗣 ' + pname(v) + ' said it out loud</div>';
  }
  function phone(el, v, api) {
    const me = v.me || {};
    const remote = api.mode === 'phones';
    // Team mode: while the captain is aiming, their drags go live to the TV.
    liveDial = (v.teamsMode && v.phase === 'guess' && me.isCaptain) ? (val) => api.action('dial', { value: val }) : null;
    if (!liveDial) lastLiveVal = null;
    let body = '<div class="wl-strip"><span>Turn <b>' + v.turn + '</b> / ' + v.turns + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const rank = v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1;
      const won = api.me && (v.winners || []).includes(api.me.id);
      body += '<div class="wl-pcard"><div class="big">' + (won ? '🏆 You win!' : 'You finished #' + rank) + '</div><p>' + (me.score || 0) + ' points</p></div>' + statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + teamDot(s) + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span>' + (s.gained ? '<span style="color:#2fd27a;font-weight:800">+' + s.gained + '</span>' : '') + moveChip(s, false) + '<span class="wl-pts">' + s.score + '</span></div>').join('') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (me.psychic) {
      body += '<div class="wl-role"><span>🔮 You are the psychic</span></div>';
      if (v.phase === 'clue') {
        body += dialBox({ target: v.target, bands: v.bands }) + spec(v);
        // Both ways, any mode: type it (shows big on the TV) or say it and tap.
        body += '<form data-act="clue" class="wl-form"><input class="input" id="wl-clue" name="text" data-keep maxlength="40" placeholder="Your clue (no numbers)" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Send</button></form>' +
          '<div class="wl-or"><span>or</span></div>' +
          '<button class="btn btn-ghost btn-block" data-act="clue" data-spoken="1">🗣 I said it out loud instead</button>';
        if (me.canReroll) body += '<p class="center wl-reroll"><button class="btn btn-ghost wl-link" data-act="reroll">New spectrum (' + me.rerollsLeft + ' left)</button></p>';
      } else if (v.phase === 'guess') {
        body += clueBox(v) + dialBox({ target: v.target, bands: v.bands }) + spec(v) +
          (v.teamsMode
            ? '<div class="wl-wait">Team ' + v.guessingTeam + ' is guessing<i class="wl-dots"></i></div>'
            : '<div class="wl-wait">Everyone is guessing<i class="wl-dots"></i> <b>' + locked(v) + '/' + v.guessers.length + '</b></div>') +
          (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Reveal now ›</button>' : '');
      } else {
        body += '<div class="wl-pcard"><div class="big">+' + (v.psychicPts || 0) + ' for ' + (v.teamsMode ? 'Team ' + v.psychicTeam : 'you') + '</div><p>Room average ' + (v.avg || 0) + '</p></div>' +
          dialBox({ target: v.target, bands: v.bands, needles: v.guesses }, v.guesses, { pts: true }) + spec(v) +
          '<button class="btn btn-primary btn-big btn-block wl-next" data-act="next">Next turn</button>';
      }
    } else if (v.phase === 'clue') {
      if (v.teamsMode && me.isPsychicTeam) {
        // Your team is psychic: you know the target, X gives the clue.
        body += '<div class="wl-role"><span>🔮 Your team is psychic</span></div>' + dialBox({ target: v.target, bands: v.bands }) + spec(v) +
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
        body += clueBox(v) + dialBox({ needle: dialVal, cls: 'set' }) + spec(v) +
          '<div class="wl-wait">Your captain <b>' + esc((v.captain && v.captain.name) || '…') + '</b> holds the dial for Team ' + v.guessingTeam + '<i class="wl-dots"></i></div>';
      } else {
      const has = me.guess !== null && me.guess !== undefined;
      if (has) lastPick = { turn: v.turn, value: me.guess }; // "Change my guess" starts from where you were
      const val = has ? me.guess : lastPick && lastPick.turn === v.turn ? lastPick.value : 50;
      body += clueBox(v) + dialBox({ needle: val, pick: !has, cls: has ? 'set' : 'pick' }) + spec(v) +
        (has
          ? '<div class="wl-locked">Locked in ✓</div><button class="btn btn-ghost btn-block" data-act="unlock">Change my guess</button>'
          : (v.teamsMode ? '<div class="wl-hint">Drag the needle — the TV follows your dial.</div>' : '<div class="wl-hint">Drag the needle to where you think the target is.</div>') + '<div data-form><input type="range" min="0" max="100" value="' + val + '" id="wl-range" data-keep class="wl-range" aria-label="Your guess"><input type="hidden" name="value" id="wl-val" value="' + val + '">' +
            '<button class="btn btn-primary btn-big btn-block" data-act="guess">' + (v.teamsMode ? 'LOCK IN for Team ' + v.guessingTeam : 'LOCK IN') + '</button></div>') +
        (api.isHost ? '<button class="btn btn-ghost btn-block wl-next" data-act="next">Reveal now ›</button>' : '');
      }
    } else if (v.phase === 'reveal') {
      if (v.teamsMode) {
        const teamEntry = (v.guesses || [])[0] || null;
        const teamOff = teamEntry ? Math.abs(teamEntry.value - v.target) : null;
        if (me.isPsychicTeam) {
          body += '<div class="wl-pcard"><div class="big">+' + (v.psychicPts || 0) + ' for Team ' + v.psychicTeam + '</div><p>Room average ' + (v.avg || 0) + '</p></div>' +
            dialBox({ target: v.target, bands: v.bands, needles: v.guesses }, v.guesses, { pts: true }) + spec(v) +
            (api.isHost ? '<button class="btn btn-primary btn-big btn-block wl-next" data-act="next">Next turn ›</button>' : '');
        } else {
          body += '<div class="wl-pcard"><div class="big">' + (teamEntry ? (teamEntry.pts ? '+' + teamEntry.pts + ' points' : '0 points') : 'No guess') + '</div><p>' +
            (teamEntry ? 'Team ' + v.guessingTeam + ' was ' + teamOff + ' off' : 'Your team did not guess this time') + '</p></div>' +
            dialBox({ target: v.target, bands: v.bands, needles: remote ? v.guesses : null, needle: !remote && teamEntry ? teamEntry.value : null }, remote ? v.guesses : null, { pts: true }) + spec(v) +
            (api.isHost ? '<button class="btn btn-primary btn-big btn-block wl-next" data-act="next">Next turn ›</button>' : '');
        }
      } else {
      const mine = (v.guesses || []).find((g) => api.me && g.id === api.me.id);
      const off = mine ? Math.abs(mine.value - v.target) : null;
      // Reveal verdict, kept plain: just the points. How close you were
      // is in the line below; the dial already shows the bands/badges.
      body += '<div class="wl-pcard"><div class="big">' + (mine ? (mine.pts ? '+' + mine.pts + ' points' : '0 points') : 'Round over') + '</div><p>' +
        (mine ? 'You were ' + off + ' off' : 'You did not guess this time') + '</p></div>' +
        dialBox({ target: v.target, bands: v.bands, needles: remote ? v.guesses : null, needle: !remote && mine ? mine.value : null }, remote ? v.guesses : null, { pts: true }) + spec(v) +
        (api.isHost ? '<button class="btn btn-primary btn-big btn-block wl-next" data-act="next">Next turn ›</button>' : '');
      }
    }
    // Past turns belong on the phone, not the TV: collapsed, so it never
    // crowds the dial. Same data the TV used to show; game over keeps
    // its own full history on both screens.
    if ((v.history || []).length && v.phase !== 'over') body += '<details class="wl-hist-ph"><summary>Past turns</summary><div class="wl-hist">' + historyHtml(v, 99, true) + '</div></details>';
    api.render(el, '<div class="wl-ph">' + body + '</div>');
    // keep the needle and hidden value in step with a slider that survived a re-render
    const r = el.querySelector('#wl-range');
    if (r) setMine(Number(r.value));
  }

  // mood: shell music for this game. quietPhases: no shell whoosh; tv() plays its own few sounds.
  PG.register('wavelength', { art, tv, phone, mood: 'dreamy', quietPhases: true });
})();
