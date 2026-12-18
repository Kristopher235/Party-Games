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
    tv: ['<rect x="2" y="3.5" width="20" height="14" rx="2.6"/><path d="M9.8 17h4.4l.7 2.3h2.9v2H6.2v-2h2.9z"/>', '<rect x="4.5" y="6" width="15" height="9" rx="1"/>'],
    flask: ['<path d="M8 2.6h8v2.3h-1.5v5l5.3 8.5a1.8 1.8 0 0 1-1.5 2.8H5.7a1.8 1.8 0 0 1-1.5-2.8l5.3-8.5v-5H8z"/>', '<path d="M11.5 4.9h1v5.6l2 3.2h-5l2-3.2z"/><circle cx="14.5" cy="17.4" r=".9"/>'],
    looks: ['<path fill-rule="evenodd" d="M12.5 2.5C6.7 2.5 2.3 6.6 2.3 12c0 5.4 3.9 9.5 9 9.5 2.2 0 3.3-1.2 3.3-2.8 0-.8-.6-1.5-.6-2.2 0-.6.6-1.1 1.2-1.1h2c3.1 0 4.5-2.1 4.5-4.7 0-4.5-4.4-8.2-9.2-8.2z M8.4 11.2a1.8 1.8 0 1 0-3.6 0 1.8 1.8 0 1 0 3.6 0z M11.3 7.4a1.8 1.8 0 1 0-3.6 0 1.8 1.8 0 1 0 3.6 0z M15.8 6.8a1.8 1.8 0 1 0-3.6 0 1.8 1.8 0 1 0 3.6 0z M19.2 9.7a1.8 1.8 0 1 0-3.6 0 1.8 1.8 0 1 0 3.6 0z"/>'],
    pencil: ['<path d="M3 15.8 15.8 3a1.5 1.5 0 0 1 2.1 0l3 3a1.5 1.5 0 0 1 0 2.1L8 21l-5.7.7z"/>', '<path d="m14.4 5 4.6 4.6-1.4 1.4L13 6.4z"/>'],
    book: ['<path d="M12 5.5C8.4 3.6 5 3.3 2 4.3v14c3.8-1.1 7-1 10 1.3 3-2.3 6.2-2.4 10-1.3v-14c-3-1-6.4-.7-10 1.2z"/>', '<path d="M11 7h2v10.5h-2zM4 7.5c2-.4 3.7-.1 5.4.7v1.4C7.7 8.8 6 8.6 4 8.9zm16 0c-2-.4-3.7-.1-5.4.7v1.4c1.7-.8 3.4-1 5.4-.7z"/>'],
    qr: ['<path fill-rule="evenodd" d="M2 2h8v8H2zm2 2v4h4V4zm10-2h8v8h-8zm2 2v4h4V4zM2 14h8v8H2zm2 2v4h4v-4zm8-4h5v2h-3v4h-2zm7 0h3v4h-3zm-3 4h2v2h-2zm3 2h3v4h-2v-2h-1zm-7 2h6v2h-6z"/>', ''],
    crown: ['<path d="M2.5 5.6 7.7 10 12 3.6l4.3 6.4 5.2-4.4-2.1 12.5H4.6zm2.2 14h14.6v2H4.7z"/>', ''],
    trophy: ['<path d="M6 3h12v2h3.7v3.3c0 3-2.2 5.2-5 5.3a6 6 0 0 1-3.4 2.5v2.6h3.8V21H6.9v-2.3h3.8v-2.6a6 6 0 0 1-3.4-2.5c-2.8-.1-5-2.3-5-5.3V5H6zm12 4.2v2.4l-.2 1.7a3 3 0 0 0 1.7-3V7.2zm-12 0H4.5v1.1a3 3 0 0 0 1.7 3L6 9.6z"/>', ''],
    search: ['<path fill-rule="evenodd" d="M10 2.5a7.5 7.5 0 1 0 4.45 13.54l4.97 4.97 1.85-1.85-4.97-4.97A7.5 7.5 0 0 0 10 2.5zm0 2.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/>', ''],
    speak: ['<path fill-rule="evenodd" d="M3.4 7H7l5-4v17l-5-4H3.4a1.4 1.4 0 0 1-1.4-1.4V8.4A1.4 1.4 0 0 1 3.4 7zm12-.04a7.2 7.2 0 0 1 0 10.08l-1.6-1.6a4.94 4.94 0 0 0 0-6.88zm3-3a11.4 11.4 0 0 1 0 16.08l-1.6-1.6a9.15 9.15 0 0 0 0-12.88z"/>', ''],
    muted: ['<path d="M3.4 7H7l5-4v17l-5-4H3.4a1.4 1.4 0 0 1-1.4-1.4V8.4A1.4 1.4 0 0 1 3.4 7zM15.9 8l2.6 2.6L21.1 8l1.4 1.4-2.6 2.6 2.6 2.6-1.4 1.4-2.6-2.6-2.6 2.6-1.4-1.4 2.6-2.6-2.6-2.6z"/>', ''],
    music: ['<path d="M9.7 5 21 2.8v13.4c0 2-1.7 3.6-3.8 3.6s-3.8-1.3-3.8-3 1.7-3.1 3.8-3.1c.5 0 1 .1 1.5.2V6.5l-6.7 1.3v10.6c0 2-1.7 3.6-3.8 3.6s-3.8-1.3-3.8-3 1.7-3.1 3.8-3.1c.5 0 1 .1 1.5.2z"/>', ''],
    skip: ['<path d="M5 4.3 17.3 12 5 19.7zm13.4 0H21v15.4h-2.6z"/>', ''],
    lock: ['<path fill-rule="evenodd" d="M7 9V7a5 5 0 0 1 10 0v2h1.2a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2zm2.4 0h5.2V7a2.6 2.6 0 0 0-5.2 0zM12 12.5a1.7 1.7 0 0 0-.8 3.2v2h1.6v-2a1.7 1.7 0 0 0-.8-3.2z"/>', ''],
    target: ['<path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.1a7.9 7.9 0 1 1 0 15.8 7.9 7.9 0 0 1 0-15.8zm0 2.5a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8zm0 2a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8z"/><circle cx="12" cy="12" r="1.3"/>', ''],
    bolt: ['<path d="M13.9 1.7 4.7 13h5.8l-1 9.3 9.8-13.2h-6z"/>', ''],
    bell: ['<path d="M7.1 9a4.9 4.9 0 0 1 9.8 0v4.2c0 1.5 1.3 2.3 2.8 3.4v1.8H4.3v-1.8c1.5-1.1 2.8-1.9 2.8-3.4zm2.6 10.6h4.6a2.3 2.3 0 1 1-4.6 0z"/>', ''],
    chart: ['<path d="M3 13h4v8H3zm7-5h4v13h-4zm7-5h4v18h-4z"/>', ''],
    mic: ['<rect x="8.5" y="2.2" width="7" height="12" rx="3.5"/><path d="M5.3 10.5h2v1.2a4.7 4.7 0 0 0 9.4 0v-1.2h2v1.2a6.7 6.7 0 0 1-5.6 6.6v1.8h3.1v1.8H7.8v-1.8h3.1v-1.8a6.7 6.7 0 0 1-5.6-6.6z"/>', ''],
    vote: ['<path fill-rule="evenodd" d="M8.5 2.5 19 6.1l-2.5 7.2h-2l2.1-6-7-2.4-2.9 8.4h-2zm-4.2 12h15.4l2 3V22H2.3v-4.5zm3.3 1.6v1.8h8.8v-1.8z"/>', ''],
    skull: ['<path fill-rule="evenodd" d="M12 2.5a8.5 8.5 0 0 0-8.5 8.4c0 3.7 2.4 6.5 5 7.3v3.3h7v-3.3c2.6-.8 5-3.6 5-7.3A8.5 8.5 0 0 0 12 2.5zm-4 7.1a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2zm8 0a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2zm-4 3.7 1.5 2.5h-3z"/>', ''],
    back: ['<path d="M10.4 5 8.8 3.4 2.7 9.5l6.1 6.1 1.6-1.6-3.3-3.3h9.1a3.3 3.3 0 0 1 0 6.6h-4.3v2.3h4.3a5.6 5.6 0 0 0 0-11.2H7.1z"/>', ''],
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
  if (typeof window !== 'undefined') {
    window.PG = window.PG || {};
    window.PG.icon = icon;
    window.PG.iconNames = Object.keys(ICONS);
    // The main HTML shell is already parsed when this script loads.
    document.querySelectorAll('[data-pg-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.pgIcon); });
  }
  if (typeof module !== 'undefined') module.exports = { icon, ICONS };
})();
