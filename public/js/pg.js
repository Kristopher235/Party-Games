// Shared client helpers + the game registry. Game files call PG.register(id, { art, tv, phone }).
window.PG = (function () {
  const games = {};

  function register(id, def) { games[id] = def; }

  // The direct join page gets the same versioned URLs and asset order as the normal page,
  // but loads only the game in the selected room. The home/TV path has no manifest.
  const manifest = document.getElementById('phone-game-assets');
  const assets = manifest ? JSON.parse(manifest.textContent) : null;
  const resources = new Map();
  const extra = { colonists: 'colonists3d', monopoly: 'monopoly3d', cribbage: 'cards', holdem: 'cards', president: 'cards' };
  function resource(url) {
    if (resources.has(url)) return resources.get(url);
    const css = url.split('?')[0].endsWith('.css');
    const node = document.createElement(css ? 'link' : 'script');
    const order = assets.indexOf(url);
    const p = new Promise((resolve, reject) => {
      const done = (ok) => {
        clearTimeout(timer);
        node.onload = node.onerror = null;
        if (ok) resolve();
        else { node.remove(); reject(new Error('Game asset did not load: ' + url)); }
      };
      const timer = setTimeout(() => done(false), 12000);
      node.onload = () => done(true);
      // Chrome can signal error on a stylesheet whose optional @import font failed,
      // even though the local game styles are available. Don't block the game on fonts.
      node.onerror = () => done(css && !!node.sheet);
      if (css) {
        node.rel = 'stylesheet'; node.href = url;
        node.dataset.assetOrder = order;
        const next = [...document.querySelectorAll('link[data-asset-order], link[href^="/css/lobbies.css"]')]
          .find((link) => link.dataset.assetOrder === undefined || Number(link.dataset.assetOrder) > order);
        if (next) next.before(node); else document.head.appendChild(node);
      } else { node.src = url; document.body.appendChild(node); }
    });
    resources.set(url, p);
    p.catch(() => resources.delete(url));
    return p;
  }
  const loaded = new Map();
  function loadGame(id) {
    if (!assets || !id) return Promise.resolve(games[id]);
    if (loaded.has(id)) return loaded.get(id);
    const urls = assets.filter((url) => {
      const name = url.slice('/games/'.length).split('.')[0];
      return name === id || name === extra[id];
    });
    const css = urls.filter((url) => url.split('?')[0].endsWith('.css'));
    const js = urls.filter((url) => url.split('?')[0].endsWith('.js'));
    // CSS in parallel. Preserve script dependency order (cards before Hold'em; Monopoly before its wrapper).
    const scripts = js.reduce((ready, url) => ready.then(() => resource(url)), Promise.resolve());
    const loading = Promise.all([...css.map(resource), scripts]).then(() => {
      if (!games[id]) throw new Error('Game did not register: ' + id);
      return games[id];
    });
    loaded.set(id, loading);
    loading.catch(() => loaded.delete(id));
    return loading;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/);
    const s = parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2);
    return s.toUpperCase();
  }
  // Emoji/color each player picked, so game screens (which only pass id/name/color) still show emoji.
  const looks = { byId: {}, byName: {} };
  function setLooks(players) {
    looks.byId = {}; looks.byName = {};
    (players || []).forEach((p) => { looks.byId[p.id] = p; looks.byName[String(p.name).toLowerCase()] = p; });
  }
  // <span class="avatar"> with the player's color and emoji (or initials).
  function avatar(p, opts = {}) {
    if (!p) return '';
    const look = (p.id && looks.byId[p.id]) || (p.name && looks.byName[String(p.name).toLowerCase()]) || {};
    const emoji = p.emoji || look.emoji;
    const cls = ['avatar'];
    if (p.connected === false) cls.push('away');
    if (opts.cls) cls.push(opts.cls);
    const style = '--c:' + (p.color || '#8b5cff') + (opts.size ? ';width:' + opts.size + ';height:' + opts.size + ';font-size:calc(' + opts.size + ' * 0.4)' : '');
    if (emoji) cls.push('emoji');
    return '<span class="' + cls.join(' ') + '" style="' + style + '" title="' + esc(p.name) + '">' +
      (emoji ? '<span class="em">' + esc(emoji) + '</span>' : esc(initials(p.name))) + (opts.crown ? '<span class="crown">' + PG.icon('crown') + '</span>' : '') + '</span>';
  }

  // Update el to match `html` by patching the DOM (not replacing it): nodes that did not change stay the
  // same node, so CSS animations / one-time effects do not restart, focus and typed text stay, scroll stays.
  // (Used to be innerHTML = html, which re-created everything on every state update.)
  function syncAttrs(a, b) {
    const keepOpen = a.tagName === 'DETAILS';
    const bn = b.getAttributeNames();
    bn.forEach((n) => {
      if (keepOpen && n === 'open') return;
      if (n === 'class') { // keep classes added by fx.js (fx-*) when the game re-renders
        const keep = [...a.classList].filter((c) => c.indexOf('fx-') === 0);
        const want = (b.getAttribute('class') || '').split(/\s+/).filter(Boolean).concat(keep).join(' ');
        if (a.getAttribute('class') !== want) a.setAttribute('class', want);
        return;
      }
      if (a.getAttribute(n) !== b.getAttribute(n)) a.setAttribute(n, b.getAttribute(n));
    });
    a.getAttributeNames().forEach((n) => {
      if (keepOpen && n === 'open') return;
      if (!b.hasAttribute(n)) a.removeAttribute(n);
    });
  }
  function syncField(a, b) {
    if (a.hasAttribute('data-keep')) return; // what the player is typing wins
    if (a.tagName === 'INPUT' && (a.type === 'checkbox' || a.type === 'radio')) { a.checked = b.hasAttribute('checked'); return; }
    if (a.tagName === 'SELECT') { const v = [...b.options].find((o) => o.selected); if (v && a.value !== v.value) a.value = v.value; return; }
    const val = a.tagName === 'TEXTAREA' ? b.textContent : (b.getAttribute('value') || '');
    if (document.activeElement !== a && a.value !== val) a.value = val;
  }
  function morph(from, to) {
    const fk = from.childNodes, tk = to.childNodes;
    let i = 0;
    for (; i < tk.length; i++) {
      const a = fk[i], b = tk[i];
      if (!a) { from.appendChild(b.cloneNode(true)); continue; }
      if (a.nodeType !== b.nodeType || (a.nodeType === 1 && (a.tagName !== b.tagName || (a.id || '') !== (b.id || '')))) {
        from.replaceChild(b.cloneNode(true), a); continue;
      }
      if (a.nodeType === 3 || a.nodeType === 8) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; continue; }
      syncAttrs(a, b);
      if (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') {
        if (a.tagName === 'TEXTAREA') morph(a, b);
        syncField(a, b);
      } else if (a.tagName === 'CANVAS' || a.tagName === 'VIDEO') { /* leave alone */ } else morph(a, b);
    }
    while (fk.length > tk.length) from.removeChild(from.lastChild);
  }
  const tpl = document.createElement('template');
  function render(el, html) {
    if (!el) return;
    if (el.__html === html) return;
    if (!el.__html && el.firstChild) el.innerHTML = ''; // first draw by us: start clean
    el.__html = html;
    tpl.innerHTML = html;
    morph(el, tpl.content);
  }

  // Keyed list: only adds/removes/updates the items that changed (so join animations play once).
  function renderKeyed(container, items, keyOf, htmlOf) {
    const existing = new Map();
    [...container.children].forEach((n) => { if (n.dataset && n.dataset.key) existing.set(n.dataset.key, n); else n.remove(); });
    let prev = null;
    items.forEach((item) => {
      const key = String(keyOf(item));
      const html = htmlOf(item);
      let node = existing.get(key);
      if (node && node.__html !== html) {
        const tmp = document.createElement('div');
        tmp.innerHTML = html.trim();
        const fresh = tmp.firstElementChild;
        fresh.dataset.key = key;
        fresh.__html = html;
        fresh.style.animation = 'none';
        node.replaceWith(fresh);
        node = fresh;
      } else if (!node) {
        const tmp = document.createElement('div');
        tmp.innerHTML = html.trim();
        node = tmp.firstElementChild;
        node.dataset.key = key;
        node.__html = html;
      }
      existing.delete(key);
      const want = prev ? prev.nextSibling : container.firstChild;
      if (want !== node) container.insertBefore(node, want);
      prev = node;
    });
    existing.forEach((n) => n.remove());
  }

  function fmtTime(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  return { games, register, esc, initials, avatar, setLooks, render, renderKeyed, fmtTime, plural, loadGame, deferredGames: !!assets };
})();
