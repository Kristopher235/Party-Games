// Shared game-feel (Dec 2026). Pure visuals + haptics, no game logic, no sound.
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
    const over = tv && tv.querySelector('[class*="-over"], .over');
    if (over && !shown) { shown = true; burst(); }
    else if (!over) shown = false;
  };
  let pending = false;
  new MutationObserver(() => { if (pending) return; pending = true; setTimeout(() => { pending = false; check(); }, 120); })
    .observe(document.body, { childList: true, subtree: true });
})();
