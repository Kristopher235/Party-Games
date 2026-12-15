/* Solid icons (Dec 15). These replace the emoji used as icons on the home screen,
   lobby and scoreboards. All drawn for Party Games on a 24 x 24 grid, so there is
   no outside license to follow. PG.icon(name) returns an inline SVG that takes the
   text color and is 1.1em tall; unknown names fall back to ''.
   Each icon is [solid shapes, cut-out shapes]; cut-outs show the background through. */
(function () {
  const ICONS = {
    players: ['<circle cx="9" cy="7.8" r="3.6"/><path d="M2.8 19.8c0-3.8 2.7-6.3 6.2-6.3s6.2 2.5 6.2 6.3z"/><circle cx="17" cy="8.6" r="2.8"/><path d="M15.9 13.6c3.1 0 5.3 2.3 5.3 6.2h-4.6c0-2.4-.3-4.4-.7-6.2z"/>', ''],
    star: ['<path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2-4.6-4.4 6.3-.9z"/>', ''],
    staro: ['<path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2-4.6-4.4 6.3-.9z"/>', '<path transform="translate(12 12.6) scale(.52) translate(-12 -12.6)" d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2-4.6-4.4 6.3-.9z"/>'],
    gear: ['<path d="M10.3 2.5h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9-2.6-.5v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z"/>', '<circle cx="12" cy="12" r="3.3"/>'],
    timer: ['<circle cx="12" cy="13.5" r="8"/><rect x="9.3" y="1.8" width="5.4" height="2.6" rx="1.1"/>', '<path d="M11 8.6h2v5.6l3 1.9-1 1.7-4-2.5z"/>'],
    phone: ['<rect x="6" y="2" width="12" height="20" rx="3"/>', '<circle cx="12" cy="18.2" r="1.3"/><rect x="9.8" y="4.3" width="4.4" height="1.3" rx=".65"/>'],
    dice: ['<rect x="3" y="3" width="18" height="18" rx="4.2"/>', '<circle cx="8" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="16" cy="16" r="1.7"/>'],
    key: ['<circle cx="7.8" cy="12" r="4.8"/><path d="M11.5 10.6H21v2.8h-1.6v3.3h-2.6v-3.3h-1.4v2.4h-2.6v-2.4h-1.3z"/>', '<circle cx="7.8" cy="12" r="1.8"/>'],
    play: ['<path d="M7 3.8c0-.9 1-1.5 1.8-1l11 7.2c.7.5.7 1.5 0 2L8.8 19.2c-.8.5-1.8-.1-1.8-1z"/>', ''],
    list: ['<rect x="3.5" y="4.6" width="17" height="3" rx="1.5"/><rect x="3.5" y="10.5" width="17" height="3" rx="1.5"/><rect x="3.5" y="16.4" width="17" height="3" rx="1.5"/>', ''],
    swap: ['<path d="M3.5 6.2h11.4l-2.3-2.3 1.7-1.7 5.2 5.2-5.2 5.2-1.7-1.7 2.3-2.3H3.5z"/><path d="M20.5 17.8H9.1l2.3 2.3-1.7 1.7-5.2-5.2 5.2-5.2 1.7 1.7-2.3 2.3h11.4z"/>', ''],
    dots: ['<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>', ''],
    check: ['<path d="M3.6 12.6l2-2 4.2 4.2 8.6-8.6 2 2L9.8 18.8z"/>', ''],
    // home sections
    party: ['<path d="M3 21l4.6-12.8 8.2 8.2z"/><circle cx="15.5" cy="4.5" r="1.6"/><circle cx="20" cy="9.5" r="1.4"/><path d="M11.2 6.6c1.4-1.6 1.3-3.2.3-4.4l1.4-1c1.6 1.8 1.6 4.2-.2 6.4z"/><path d="M17.4 12.8c1.6-1.4 3.2-1.3 4.4-.3l1 -1.4c-1.8-1.6-4.2-1.6-6.4.2z"/>', ''],
    words: ['<path d="M12 2a7 7 0 0 0-4.2 12.6c.7.6 1.2 1.4 1.2 2.4v.5h6V17c0-1 .5-1.8 1.2-2.4A7 7 0 0 0 12 2z"/><rect x="9" y="18.8" width="6" height="2.8" rx="1.2"/>', '<path d="M11.2 16v-3.4l-1.6-1.8 1.2-1 1.2 1.3 1.2-1.3 1.2 1-1.6 1.8V16z"/>'],
    hidden: ['<path d="M2 9.5C2 7.6 3.6 6 5.5 6h13C20.4 6 22 7.6 22 9.5c0 4.4-2.6 8.5-6 8.5-1.8 0-2.7-1.6-4-1.6S9.8 18 8 18c-3.4 0-6-4.1-6-8.5z"/>', '<ellipse cx="7.8" cy="11.2" rx="2.4" ry="1.7"/><ellipse cx="16.2" cy="11.2" rx="2.4" ry="1.7"/>'],
    cards: ['<rect x="2.6" y="5.2" width="11" height="15.4" rx="2" transform="rotate(-12 8.1 12.9)"/><rect x="10" y="3.4" width="11" height="15.4" rx="2" transform="rotate(10 15.5 11.1)"/>', '<path transform="rotate(10 15.5 11.1)" d="M15.5 7.6l2.6 3.5-2.6 3.5-2.6-3.5z"/>'],
    board: ['<rect x="3" y="3" width="18" height="18" rx="4.2"/>', '<circle cx="8" cy="8" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="8" cy="16" r="1.7"/><circle cx="16" cy="16" r="1.7"/>']
  };
  function icon(name, cls) {
    const ic = ICONS[name];
    if (!ic) return '';
    const body = ic[1]
      ? '<defs><mask id="pgi-' + name + '"><rect width="24" height="24" fill="#fff"/><g fill="#000">' + ic[1] + '</g></mask></defs><g mask="url(#pgi-' + name + ')">' + ic[0] + '</g>'
      : ic[0];
    return '<svg class="ic ic-' + name + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  if (typeof window !== 'undefined') { window.PG = window.PG || {}; window.PG.icon = icon; window.PG.iconNames = Object.keys(ICONS); }
  if (typeof module !== 'undefined') module.exports = { icon, ICONS };
})();
