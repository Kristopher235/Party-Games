// Shared game-feel (Dec 2026). Visuals + haptics, no game logic. The only sound is the TV's game-over reveal.
// Phones: tap pop + haptic on any action button. TV: confetti when a game-over screen appears.
(function () {
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act], .btn[data-act]');
    if (!b || b.disabled) return;
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (_) {} }
    if (reduce) return;
    b.classList.remove('fx-tap'); void b.offsetWidth; b.classList.add('fx-tap');
    setTimeout(() => b.classList.remove('fx-tap'), 320);
  }, true);

  function burst() {
    if (reduce) return;
    const c = document.createElement('canvas');
    c.className = 'fx-confetti';
    c.width = innerWidth; c.height = innerHeight;
    document.body.appendChild(c);
    const g = c.getContext('2d');
    const cols = ['#ffb703', '#2fd27a', '#ff4d6d', '#38bdf8', '#a78bfa', '#ffffff'];
    const ps = Array.from({ length: 160 }, () => ({
      x: c.width * (0.25 + Math.random() * 0.5), y: c.height * 0.35, vx: (Math.random() - 0.5) * 16, vy: -6 - Math.random() * 12,
      s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0],
    }));
    let t = 0;
    (function frame() {
      t++; g.clearRect(0, 0, c.width, c.height);
      ps.forEach((p) => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - t / 170); g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); g.restore(); });
      if (t < 170) requestAnimationFrame(frame); else c.remove();
    })();
  }

  // Fire once each time a TV game-over screen appears (not on phones).
  let shown = false;
  const check = () => {
    const tv = document.querySelector('.tv-root.view.active, .tv-root.active');
    // A class token that IS "over" or ends in "-over" (phase-over, cn-over). Not "ch-overlay" or "tb-over-btns".
    const over = tv && [...tv.querySelectorAll('[class]')].some((e) => [...e.classList].some((c) => c === 'over' || /-over$/.test(c)));
    document.body.classList.toggle('fx-over', !!over);
    if (over && !shown) { shown = true; if (!stage(tv)) burst(); }
    else if (!over) shown = false;
  };

  // Game over, slow reveal: standings appear from last place up to first, then the winner headline
  // pops in big (with the confetti). Phones and reduced-motion users get everything at once.
  function stage(tv) {
    if (reduce) return false;
    const rows = [...tv.querySelectorAll(ROWS_SEL)].filter((r) => r.querySelector('b'));
    if (rows.length < 2) return false;
    const head = tv.querySelector('h1, [class*="over-title"], .ch-drum .t');
    rows.forEach((r) => r.classList.add('fx-wait'));
    if (head) head.classList.add('fx-wait');
    const gap = rows.length > 8 ? 380 : 800;
    const live = () => document.body.classList.contains('fx-over');
    const snd = (n, o) => { if (window.SFX && document.body.classList.contains('is-tv')) SFX.play(n, Object.assign({ force: true }, o)); };
    // Sound: each place pops a little higher than the last, a drumroll before first place, then the fanfare.
    document.body.classList.add('fx-staging');
    const done = () => document.body.classList.remove('fx-staging');
    let i = rows.length - 1;
    (function next() {
      if (!live()) { rows.forEach((r) => r.classList.remove('fx-wait')); if (head) head.classList.remove('fx-wait'); done(); return; }
      if (i > 0) {
        const r = rows[i--];
        r.classList.remove('fx-wait'); r.classList.add('fx-rise');
        snd('pop', { rate: 0.85 + (rows.length - 1 - i) * 0.07, vol: 0.8 });
        setTimeout(next, gap);
      } else if (i === 0) {
        const r = rows[i--];
        snd('drumroll');
        setTimeout(() => {
          if (!live()) { next(); return; }
          r.classList.remove('fx-wait'); r.classList.add('fx-rise');
          setTimeout(next, 300);
        }, 1500);
      } else {
        if (head) { head.classList.remove('fx-wait'); head.classList.add('fx-bigwin'); }
        snd('win');
        burst();
        setTimeout(done, 600);
      }
    })();
    return true;
  }
  let pending = false;
  new MutationObserver(() => { if (pending) return; pending = true; setTimeout(() => { pending = false; check(); }, 120); })
    .observe(document.body, { childList: true, subtree: true });

  // ---- TV scoreboards: score count-up and rank slide (FLIP), keyed by player name.
  const ROWS_SEL = '.jo-row, .qn-row, .wb-row, .tb-row, .fb-row, .wl-row, .player-row, .ch-row, .qp-row, .mo-row';
  const ROWS = '.tv-root .jo-row, .tv-root .qn-row, .tv-root .wb-row, .tv-root .tb-row, .tv-root .fb-row, .tv-root .wl-row, .tv-root .player-row, .tv-root .ch-row, .tv-root .qp-row, .tv-root .mo-row';
  const lastVal = new Map(), lastTop = new Map();
  let busy = false;
  function scan() {
    if (busy || reduce) return;
    busy = true;
    const rows = [...document.querySelectorAll('.tv-root.active ' + ROWS.replace(/\.tv-root /g, ''))];
    const seenTop = new Map();
    rows.forEach((row) => {
      const nm = row.querySelector('.nm, .name, .ch-pl-name .nm');
      const bs = row.querySelectorAll('b');
      const sc = bs.length ? bs[bs.length - 1] : null;
      if (!nm || !sc) return;
      const key = row.className.split(' ')[0] + '|' + nm.textContent.trim();
      const rect = row.getBoundingClientRect();
      seenTop.set(key, rect.top);
      // rank slide
      if (lastTop.has(key) && !row.dataset.fxMoved) {
        const dy = lastTop.get(key) - rect.top;
        if (Math.abs(dy) > 4 && Math.abs(dy) < innerHeight) {
          row.dataset.fxMoved = '1';
          row.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
      }
      // count-up
      const to = parseFloat(sc.textContent.replace(/[^\d.-]/g, ''));
      if (!isNaN(to) && /^[\s+-]?[\d,.]+$/.test(sc.textContent.trim()) && !sc.dataset.fxCu) {
        const from = lastVal.get(key);
        if (from !== undefined && from !== to) {
          sc.dataset.fxCu = '1';
          const t0 = performance.now(), dur = 700;
          (function step(t) {
            const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
            sc.textContent = Math.round(from + (to - from) * e);
            if (k < 1) requestAnimationFrame(step); else { sc.textContent = to; setTimeout(() => { delete sc.dataset.fxCu; }, 50); }
          })(t0);
        }
        lastVal.set(key, to);
      }
    });
    lastTop.clear(); seenTop.forEach((v, k) => lastTop.set(k, v));
    setTimeout(() => { busy = false; }, 80);
  }
  let sp = false;
  new MutationObserver(() => { if (sp) return; sp = true; requestAnimationFrame(() => { sp = false; scan(); }); })
    .observe(document.body, { childList: true, subtree: true });

  // ---- Phone clutter: in a TV room, non-host phones fold score tables behind a tap (the TV shows them).
  // Final results screens stay open. Runs of .player-row / score rows become a collapsed <details>.
  let foldOpen = false; // remembered across re-renders
  function foldScores() {
    const b = document.body;
    if (!b.classList.contains('tv-room') || b.classList.contains('is-host-phone')) return;
    document.querySelectorAll('.view.active:not(.tv-root) .player-row').forEach((row) => {
      if (row.closest('details, .fx-fold, [class*="-over"], [class*="over-"], .go-stats')) return;
      const parent = row.parentElement;
      if (!parent || parent.querySelector(':scope > details.fx-fold')) return;
      const rows = [...parent.children].filter((c) => c.classList.contains('player-row'));
      if (rows.length < 3) return;
      const d = document.createElement('details');
      d.className = 'fx-fold';
      d.innerHTML = '<summary>Scores</summary>';
      if (foldOpen) d.open = true;
      d.addEventListener('toggle', () => { foldOpen = d.open; });
      parent.insertBefore(d, rows[0]);
      rows.forEach((r) => d.appendChild(r));
    });
  }
  let fp = false;
  new MutationObserver(() => { if (fp) return; fp = true; setTimeout(() => { fp = false; foldScores(); }, 60); })
    .observe(document.body, { childList: true, subtree: true });
})();
