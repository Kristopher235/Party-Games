// Wavelength screens. TV = the big dial. Phone = psychic sees the target, guessers slide a needle.
(function () {
  const esc = PG.esc;
  const CX = 200, CY = 200, R = 180;
  const pt = (x, r) => { const a = Math.PI - (Math.max(0, Math.min(100, x)) / 100) * Math.PI; return [CX + r * Math.cos(a), CY - r * Math.sin(a)]; };
  const f = (n) => n.toFixed(1);
  function wedge(a, b, r, fill) {
    const p1 = pt(a, r), p2 = pt(b, r);
    return '<path d="M' + CX + ' ' + CY + ' L' + f(p1[0]) + ' ' + f(p1[1]) + ' A' + r + ' ' + r + ' 0 0 1 ' + f(p2[0]) + ' ' + f(p2[1]) + ' Z" fill="' + fill + '"/>';
  }
  function initials(n) { return PG.initials(n); }
  // the dial: target zones (if known), guess needles, optional my needle
  function dial(v, opts = {}) {
    let s = '<svg class="wl-dial" viewBox="0 0 400 218" xmlns="http://www.w3.org/2000/svg">';
    s += '<path d="M20 200 A180 180 0 0 1 380 200 Z" fill="#f3ead6" stroke="#1b1433" stroke-width="6"/>';
    if (v.target !== null && v.target !== undefined && !opts.hideTarget) {
      const t = v.target, b = v.bands;
      s += '<g class="wl-zones' + (opts.animate ? ' anim' : '') + '">' +
        wedge(t - b[2].within, t + b[2].within, R - 3, '#ff9f1c') + wedge(t - b[1].within, t + b[1].within, R - 3, '#ffd23f') + wedge(t - b[0].within, t + b[0].within, R - 3, '#2ec4b6') +
        ['2', '3', '4', '3', '2'].map((n, i) => { const off = [-12, -6, 0, 6, 12][i]; const p = pt(t + off, R - 22); return '<text x="' + f(p[0]) + '" y="' + f(p[1] + 6) + '" text-anchor="middle" font-weight="900" font-size="16" fill="#1b1433" font-family="Inter">' + n + '</text>'; }).join('') + '</g>';
    }
    for (let i = 0; i <= 10; i++) { const a = pt(i * 10, R - 2), b = pt(i * 10, R - 12); s += '<line x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '" stroke="#1b1433" stroke-width="2" opacity=".35"/>'; }
    (opts.needles || []).forEach((n, i) => {
      const p = pt(n.value, R - 30 - (i % 3) * 22);
      s += '<g class="wl-needle-g" style="animation-delay:' + (i * 0.12) + 's"><line x1="' + CX + '" y1="' + CY + '" x2="' + f(p[0]) + '" y2="' + f(p[1]) + '" stroke="' + n.color + '" stroke-width="4" stroke-linecap="round"/>' +
        '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="14" fill="' + n.color + '" stroke="#1b1433" stroke-width="3"/>' +
        '<text x="' + f(p[0]) + '" y="' + f(p[1] + 5) + '" text-anchor="middle" font-weight="900" font-size="12" fill="#140f2b" font-family="Inter">' + esc(initials(n.name)) + '</text></g>';
    });
    if (opts.mine !== undefined && opts.mine !== null) {
      s += '<g id="wl-mine" transform="rotate(' + f(opts.mine * 1.8) + ' ' + CX + ' ' + CY + ')"><line x1="' + CX + '" y1="' + CY + '" x2="' + (CX - R + 14) + '" y2="' + CY + '" stroke="#ff3b5c" stroke-width="7" stroke-linecap="round"/></g>';
    }
    s += '<circle cx="' + CX + '" cy="' + CY + '" r="16" fill="#1b1433"/><rect x="0" y="200" width="400" height="18" fill="none"/></svg>';
    return s;
  }
  function ends(v, cls) {
    return '<div class="wl-ends ' + (cls || '') + '"><span class="l">← ' + esc(v.spectrum[0]) + '</span><span class="r">' + esc(v.spectrum[1]) + ' →</span></div>';
  }
  function art() {
    const fake = { target: 62, bands: [{ within: 3 }, { within: 9 }, { within: 15 }] };
    return dial(fake, { needles: [{ value: 30, color: '#ff4f8b', name: 'A B' }] }).replace('class="wl-dial"', 'class="wl-dial art"');
  }
  const timer = (v) => (v.timerEnds ? '<span class="wl-timer" data-ends="' + v.timerEnds + '"></span>' : '');

  // ---------------------------------------------------------------- TV
  function clueLine(v) {
    if (v.phase === 'clue') return '<div class="wl-clue"><span class="k">PSYCHIC</span>' + PG.avatar(v.psychic) + '<b>' + esc(v.psychic.name) + '</b> is thinking of a clue</div>';
    return '<div class="wl-clue big"><span class="k">CLUE</span><b>' + (v.clue ? '“' + esc(v.clue) + '”' : esc(v.psychic.name) + ' said it out loud') + '</b></div>';
  }
  function tv(el, v, api) {
    if (v.phase === 'over') {
      const w = v.scores.filter((s) => (v.winners || []).includes(s.id));
      api.render(el, '<div class="wl-tv"><div class="wl-over"><div class="k">GAME OVER</div><div class="crown">👑</div><h1>' + w.map((x) => esc(x.name)).join(' & ') + '</h1>' +
        '<div class="wl-board">' + v.scores.map((s) => '<div class="wl-row">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span><b>' + s.score + '</b></div>').join('') + '</div>' +
        (api.isController ? '<div class="row" style="justify-content:center;margin-top:2vh"><button class="btn btn-primary btn-big" data-core="restart">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') + '</div></div>');
      return;
    }
    const rev = v.phase === 'reveal';
    const needles = rev ? v.guesses : [];
    const side = '<aside class="wl-side"><div class="k">TURN ' + v.turn + ' / ' + v.turns + '</div>' + v.scores.map((s) =>
      '<div class="wl-row' + (v.psychic && s.id === v.psychic.id ? ' psy' : '') + '">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span>' +
      (v.phase === 'guess' && v.guessers.find((g) => g.id === s.id) ? (v.guessers.find((g) => g.id === s.id).locked ? '<i class="ok">✓</i>' : '<i>…</i>') : '') +
      (rev && s.gained ? '<em>+' + s.gained + '</em>' : '') + '<b>' + s.score + '</b></div>').join('') + '</aside>';
    const ctl = api.isController ? '<button class="btn btn-ghost btn-sm wl-skip" data-act="next">' + (rev ? 'Next turn ›' : 'Skip ahead ›') + '</button>' : '';
    api.render(el, '<div class="wl-tv">' + side + '<main class="wl-main">' + clueLine(v) + timer(v) +
      '<div class="wl-dialwrap">' + dial(v, { needles, hideTarget: !rev, animate: rev }) + ends(v, 'tv') + '</div>' +
      (rev ? '<div class="wl-res">Psychic ' + esc(v.psychic.name) + ' scores <b>+' + v.psychicPts + '</b></div>'
        : v.phase === 'guess' ? '<div class="wl-res">Slide your guess on your phone</div>' : '<div class="wl-res dim">Only the psychic can see the target</div>') +
      '</main>' + ctl + '</div>');
  }

  // ---------------------------------------------------------------- phone
  // live needle while dragging (local only, sent on Lock in)
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'wl-range') return;
    const g = document.getElementById('wl-mine');
    if (g) g.setAttribute('transform', 'rotate(' + (Number(e.target.value) * 1.8).toFixed(1) + ' 200 200)');
    const h = document.getElementById('wl-val');
    if (h) h.value = e.target.value;
  });
  function phone(el, v, api) {
    const me = v.me || {};
    const remote = api.mode === 'phones';
    let body = '<div class="wl-strip"><span>Turn ' + v.turn + '/' + v.turns + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const rank = v.scores.findIndex((s) => api.me && s.id === api.me.id) + 1;
      body += '<div class="wl-card"><div class="big">' + (rank === 1 ? '🏆 You win!' : 'You finished #' + rank) + '</div></div>' +
        v.scores.map((s) => '<div class="player-row">' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span><span class="wins">' + s.score + '</span></div>').join('') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="restart">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (me.psychic) {
      body += '<div class="wl-role">🔮 You are the psychic</div>' + dial(v, {}) + ends(v);
      if (v.phase === 'clue') {
        body += v.clueMode === 'spoken'
          ? '<p class="wl-tip">Say a clue out loud that sits at the target spot.</p><button class="btn btn-primary btn-big btn-block" data-act="clue">I SAID MY CLUE</button>'
          : '<form data-act="clue" class="wl-form"><input class="input" id="wl-clue" name="text" data-keep maxlength="40" placeholder="Your clue" autocomplete="off"><button class="btn btn-primary btn-big btn-block" type="submit">SEND CLUE</button></form>';
        if (me.canReroll) body += '<p class="center"><button class="link-btn" data-act="reroll">New spectrum</button></p>';
      } else if (v.phase === 'guess') body += '<div class="wait-note">Everyone is guessing<span class="dots"></span> (' + v.guessers.filter((g) => g.locked).length + '/' + v.guessers.length + ')</div>';
      else body += '<div class="wl-card"><div class="big">+' + v.psychicPts + ' for you</div></div><button class="btn btn-primary btn-block" data-act="next">Next turn</button>';
    } else if (v.phase === 'clue') {
      body += '<div class="wl-card">' + PG.avatar(v.psychic) + '<div class="big">' + esc(v.psychic.name) + ' is the psychic</div><p>Get ready to guess.</p></div>' + (remote ? dial(v, {}) + ends(v) : '');
    } else if (v.phase === 'guess') {
      const val = me.guess !== null && me.guess !== undefined ? me.guess : 50;
      body += (v.clue || remote ? '<div class="wl-cluebox">' + (v.clue ? '“' + esc(v.clue) + '”' : 'Clue said out loud') + '</div>' : '') +
        dial(v, { mine: val }) + ends(v) +
        (me.guess !== null && me.guess !== undefined
          ? '<div class="wl-locked">Locked in ✓</div><button class="btn btn-ghost btn-block" data-act="unlock">Change my guess</button>'
          : '<div data-form><input type="range" min="0" max="100" value="' + val + '" id="wl-range" data-keep class="wl-range"><input type="hidden" name="value" id="wl-val" value="' + val + '">' +
            '<button class="btn btn-primary btn-big btn-block" data-act="guess">LOCK IN</button></div>');
    } else if (v.phase === 'reveal') {
      const mine = (v.guesses || []).find((g) => api.me && g.id === api.me.id);
      body += '<div class="wl-card"><div class="big">' + (mine ? (mine.pts ? '+' + mine.pts + ' points!' : 'Missed it') : 'Round over') + '</div><p>' + (mine ? 'You were ' + Math.abs(mine.value - v.target) + ' off' : '') + '</p></div>' +
        (remote ? dial(v, { needles: v.guesses }) + ends(v) : '');
    }
    api.render(el, '<div class="wl-ph">' + body + '</div>');
    // keep the needle and hidden value in step with a slider that survived a re-render
    const r = el.querySelector('#wl-range');
    if (r) {
      const g = el.querySelector('#wl-mine');
      if (g) g.setAttribute('transform', 'rotate(' + (Number(r.value) * 1.8).toFixed(1) + ' 200 200)');
      el.querySelector('#wl-val').value = r.value;
    }
  }

  PG.register('wavelength', { art, tv, phone });
})();
