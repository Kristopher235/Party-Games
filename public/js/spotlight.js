// Spotlight: the TV home screen. One game at a time, big, in that game's colors, with a row of every game
// along the bottom. Arrow keys (or a TV remote), a mouse or a touch screen move along the row.
// List view (the sections page in hub.js) is one tap away and shares the same section and player count filters.
// Needs pg.js, hub.js and brand.js first. app.js calls SPOT.init() once, then SPOT.render() whenever the home list changes.
window.SPOT = (function () {
  // Look switches for trying options on the real TV (Dec 15): ?hero=glow|split|spotlight and
  // ?home=d|classic. The last pick is kept on this screen until changed.
  (function looks() {
    const root = document.documentElement;
    const keep = (key, ok) => {
      let v = null;
      try { v = new URLSearchParams(location.search).get(key); } catch (e) { /* old browser */ }
      try {
        if (v && ok.includes(v)) localStorage.setItem('pg-look-' + key, v);
        else v = localStorage.getItem('pg-look-' + key);
      } catch (e) { /* storage off */ }
      if (v && ok.includes(v)) root.setAttribute('data-' + key, v);
    };
    keep('hero', ['glow', 'split', 'spotlight']);
    keep('home', ['d', 'classic']);
  })();
  const esc = (s) => PG.esc(s);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  // The row: favorites first (when the Favorites tab or All is picked), then each section, each game once.
  // With a player count, only the games that fit; `hidden` counts the rest. o: { games, sections, favs, only, n }
  function items(o) {
    const groups = HUB.groups({ games: o.games, sections: o.sections, favs: o.favs || [], only: o.only || 'all' });
    const seen = new Set();
    const all = [];
    groups.forEach((s) => s.games.forEach((g) => {
      if (seen.has(g.id)) return;
      seen.add(g.id);
      all.push({ g, sec: s.id === 'fav' ? (o.sections.find((x) => x.id === g.section) || s) : s, fav: s.id === 'fav' });
    }));
    const list = o.n ? all.filter((x) => HUB.fit(x.g, o.n) === 'ok') : all;
    return { list, hidden: all.length - list.length };
  }

  // Section tabs: All, Favorites (when any), then each section that has games.
  function tabs(o) {
    const secs = HUB.liveSections(o.games, o.sections);
    const hasFav = (o.favs || []).some((id) => o.games.some((g) => g.id === id));
    const t = [{ id: 'all', name: 'All games' }];
    if (hasFav) t.push({ id: 'fav', name: 'Favorites' });
    return t.concat(secs.map((s) => ({ id: s.id, name: s.name })));
  }

  function tile(x, i, prevSec) {
    const g = x.g;
    const gap = i > 0 && x.sec.id !== prevSec ? ' sp-gap' : '';
    return '<button type="button" class="sp-t' + gap + '" data-spot="' + g.id + '" data-sec="' + x.sec.id + '" style="--c:' + g.color + '" tabindex="-1" aria-label="' + esc(g.name) + '">' +
      '<span class="sp-ta">' + x.art + (g.isNew ? '<span class="sp-new">NEW</span>' : '') + (x.isFav ? '<span class="sp-star">'+PG.icon('star')+'</span>' : '') + '</span>' +
      '<span class="sp-tn">' + esc(g.name) + '</span></button>';
  }

  // The whole screen. o: { games, sections, favs, only, n, artOf, canTest }
  function html(o) {
    const it = items(o);
    const tb = tabs(o);
    let prev = '';
    const row = it.list.map((x, i) => { const h = tile(Object.assign({ art: o.artOf(x.g.id), isFav: (o.favs || []).includes(x.g.id) }, x), i, prev); prev = x.sec.id; return h; }).join('') +
      (it.hidden ? '<button type="button" class="sp-t sp-more" data-sp="anycount" tabindex="-1"><span class="sp-ta"><b>+' + it.hidden + '</b></span><span class="sp-tn">' + plural(it.hidden, 'more game') + '</span></button>' : '');
    return '<div class="sp-bg" aria-hidden="true"></div>' +
      '<div class="sp-top">' +
        '<div class="logo sp-logo">' + BRAND.logoHtml() + '</div>' +
        '<div class="sp-tools">' +
          '<div class="sp-pc" title="How many people are playing?"><span aria-hidden="true">' + PG.icon('players') + '</span>' +
            '<button type="button" data-pc="-1" aria-label="Fewer players"' + (o.n ? '' : ' disabled') + '>−</button>' +
            '<b>' + (o.n ? plural(o.n, 'player') : 'Any count') + '</b>' +
            '<button type="button" data-pc="1" aria-label="More players"' + (o.n >= 16 ? ' disabled' : '') + '>+</button></div>' +
          '<div class="sp-view" role="group" aria-label="View"><button type="button" class="on" aria-pressed="true">' + PG.icon('play') + 'Spotlight</button><button type="button" data-view="list" aria-pressed="false">' + PG.icon('list') + 'List</button></div>' +
          '<button type="button" class="sp-btn" data-sp="code">' + PG.icon('key') + 'Have a code?</button>' +
          '<button type="button" class="sp-btn sp-dots" data-sp="more" aria-label="More options">' + PG.icon('dots') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="sp-hero" id="sp-hero" aria-live="polite"></div>' +
      '<div class="sp-art" id="sp-art" data-sp="play" aria-hidden="true"></div>' +
      '<div class="sp-tabs" role="toolbar" aria-label="Show games">' + tb.map((t) => '<button type="button" class="sp-tab' + ((o.only || 'all') === t.id ? ' on' : '') + '" data-only="' + t.id + '">' + esc(t.name) + '</button>').join('') +
        '<span class="sp-keys" aria-hidden="true">◀ ▶ pick · ▲ ▼ section · Enter plays</span></div>' +
      '<div class="sp-rowwrap"><div class="sp-row" id="sp-row">' + (row || '<p class="sp-empty">No games here yet.</p>') + '</div></div>';
  }

  // The big text and art for one game. o as above.
  function hero(g, o) {
    if (!g) return '<h1 class="sp-name">No games here</h1><p class="sp-tag">Pick another section, or set the player count to Any.</p>';
    const s = o.sections.find((x) => x.id === g.section);
    const fav = (o.favs || []).includes(g.id);
    const long = g.name.length > 9;
    return '<div class="sp-sec">' + esc(s ? s.name : '') + '</div>' +
      '<h1 class="sp-name' + (long ? ' long' : '') + '">' + esc(g.name) + '</h1>' +
      '<p class="sp-tag">' + esc(g.tagline || '') + '</p>' +
      '<div class="sp-chips"><span>' + PG.icon('players') + ' ' + HUB.range(g) + ' players</span>' +
        (o.n ? '<span class="sp-fit">✓ Good for ' + o.n + '</span>' : '') +
        (g.isNew ? '<span class="sp-newc">NEW</span>' : '') +
        '<button type="button" class="sp-fav' + (fav ? ' on' : '') + '" data-fav="' + g.id + '" aria-pressed="' + fav + '">' + (fav ? PG.icon('star') + 'Favorite' : PG.icon('staro') + 'Favorite') + '</button></div>' +
      '<button type="button" class="sp-play" data-sp="play">' + PG.icon('play') + 'Play ' + esc(g.name) + '</button>' +
      '<p class="sp-hint">Phones join with the code on the next screen.</p>';
  }

  // ---------------------------------------------------------------- live screen
  let el = null, cb = null, last = null, cur = null, wheel = 0, wheelT = 0;
  const visible = () => !!(el && el.offsetParent !== null && el.getClientRects().length);
  const tilesOf = () => [...el.querySelectorAll('.sp-t[data-spot]')];

  function focus(id, opts) {
    if (!el || !last) return;
    const ts = tilesOf();
    let t = ts.find((x) => x.dataset.spot === id) || ts[0];
    cur = t ? t.dataset.spot : null;
    const g = cur ? last.games.find((x) => x.id === cur) : null;
    el.style.setProperty('--g', g ? g.color : '#8b5cff');
    const heroEl = el.querySelector('#sp-hero'), artEl = el.querySelector('#sp-art');
    heroEl.innerHTML = hero(g, last);
    artEl.innerHTML = g ? last.artOf(g.id) : '';
    artEl.classList.remove('in'); void artEl.offsetWidth; artEl.classList.add('in');
    ts.forEach((x) => { const on = x === t; x.classList.toggle('on', on); x.tabIndex = on ? 0 : -1; x.setAttribute('aria-current', on ? 'true' : 'false'); });
    // In All, light up the tab of the section the focused game is in.
    el.querySelectorAll('.sp-tab').forEach((b) => b.classList.toggle('here', !!t && b.dataset.only === t.dataset.sec));
    if (t) {
      const wrap = el.querySelector('.sp-rowwrap'), row = el.querySelector('#sp-row');
      const max = Math.max(0, row.scrollWidth - wrap.clientWidth);
      const x = Math.min(max, Math.max(0, t.offsetLeft - wrap.clientWidth * 0.3));
      row.style.transform = 'translateX(' + -x + 'px)';
      if (opts && opts.takeFocus && el.contains(document.activeElement)) t.focus({ preventScroll: true });
    }
  }
  function step(d) {
    const ts = tilesOf();
    if (!ts.length) return;
    const i = Math.max(0, ts.findIndex((x) => x.dataset.spot === cur));
    focus(ts[(i + d + ts.length) % ts.length].dataset.spot, { takeFocus: true });
  }
  function tabStep(d) {
    const bs = [...el.querySelectorAll('.sp-tab')];
    const i = bs.findIndex((b) => b.classList.contains('on'));
    const b = bs[(i + d + bs.length) % bs.length];
    if (b) cb.only(b.dataset.only);
  }

  function render(o) {
    if (!el) return;
    last = o;
    el.innerHTML = html(o);
    focus(cur);
  }

  function init(root, callbacks) {
    el = root; cb = callbacks;
    el.addEventListener('click', (e) => {
      const t = e.target.closest('.sp-t[data-spot]');
      if (t) { if (t.dataset.spot === cur) cb.play(cur); else focus(t.dataset.spot); return; }
      const fav = e.target.closest('[data-fav]'), only = e.target.closest('[data-only]'), pc = e.target.closest('[data-pc]');
      const view = e.target.closest('button[data-view]'), sp = e.target.closest('[data-sp]');
      if (fav) cb.fav(fav.dataset.fav);
      else if (only) cb.only(only.dataset.only);
      else if (pc) cb.count(Number(pc.dataset.pc));
      else if (view) cb.view(view.dataset.view);
      else if (sp && sp.dataset.sp === 'play' && cur) cb.play(cur);
      else if (sp && sp.dataset.sp === 'anycount') cb.anyCount();
      else if (sp && sp.dataset.sp === 'code') cb.code();
      else if (sp && sp.dataset.sp === 'more') cb.more();
    });
    // Sideways scroll or swipe on the row moves the focus one game at a time.
    el.addEventListener('wheel', (e) => {
      if (!e.target.closest('.sp-rowwrap')) return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelT > 400) wheel = 0;
      wheelT = now;
      wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(wheel) > 70) { step(wheel > 0 ? 1 : -1); wheel = 0; }
    }, { passive: false });
    let x0 = null;
    el.addEventListener('touchstart', (e) => { x0 = e.target.closest('.sp-rowwrap') ? e.touches[0].clientX : null; }, { passive: true });
    el.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) step(dx < 0 ? Math.max(1, Math.round(-dx / 160)) : -Math.max(1, Math.round(dx / 160))); });
    // Keys: only while Spotlight is on screen, no sheet is open and nobody is typing.
    document.addEventListener('keydown', (e) => {
      if (!visible() || cb.busy() || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const onOtherButton = tag === 'button' && !e.target.classList.contains('sp-t') && el.contains(e.target);
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowDown') tabStep(1);
      else if (e.key === 'ArrowUp') tabStep(-1);
      else if ((e.key === 'Enter' || e.key === ' ') && !onOtherButton && cur) cb.play(cur);
      else return;
      e.preventDefault();
    });
    window.addEventListener('resize', () => { if (visible()) focus(cur); });
  }

  // Is there room for Spotlight on this screen? (A TV, laptop or tablet held sideways; not a phone.)
  const fits = () => window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches;

  return { items, tabs, html, hero, render, init, focus: (id) => focus(id), current: () => cur, fits };
})();
