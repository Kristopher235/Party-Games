// Shared client helpers + the game registry. Game files call PG.register(id, { art, tv, phone }).
window.PG = (function () {
  const games = {};

  function register(id, def) { games[id] = def; }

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
      (emoji ? '<span class="em">' + esc(emoji) + '</span>' : esc(initials(p.name))) + (opts.crown ? '<span class="crown">👑</span>' : '') + '</span>';
  }

  // Replace el's HTML but keep what the player is typing: inputs with data-keep keep their value,
  // and the focused input keeps focus and cursor. Skips the work if nothing changed.
  function render(el, html) {
    if (!el) return;
    if (el.__html === html) return;
    const active = document.activeElement;
    let focusId = null, selStart = null, selEnd = null;
    if (active && el.contains(active) && active.id) {
      focusId = active.id;
      try { selStart = active.selectionStart; selEnd = active.selectionEnd; } catch (e) { /* not a text input */ }
    }
    const kept = {};
    el.querySelectorAll('[data-keep][id]').forEach((n) => { kept[n.id] = n.type === 'checkbox' ? n.checked : n.value; });
    const opened = [...el.querySelectorAll('details[open]')].map((n, i) => n.id || n.className || String(i));
    const scrolls = {};
    el.querySelectorAll('[data-keep-scroll][id]').forEach((n) => { scrolls[n.id] = n.scrollTop; });
    el.innerHTML = html;
    el.__html = html;
    Object.keys(kept).forEach((id) => {
      const n = el.querySelector('#' + CSS.escape(id));
      if (!n) return;
      if (n.type === 'checkbox') n.checked = kept[id]; else n.value = kept[id];
    });
    if (opened.length) el.querySelectorAll('details').forEach((n, i) => { if (opened.includes(n.id || n.className || String(i))) n.open = true; });
    Object.keys(scrolls).forEach((id) => { const n = el.querySelector('#' + CSS.escape(id)); if (n) n.scrollTop = scrolls[id]; });
    if (focusId) {
      const n = el.querySelector('#' + CSS.escape(focusId));
      if (n) {
        n.focus({ preventScroll: true });
        try { if (selStart != null) n.setSelectionRange(selStart, selEnd); } catch (e) { /* ignore */ }
      }
    }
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

  return { games, register, esc, initials, avatar, setLooks, render, renderKeyed, fmtTime, plural };
})();
