// Secret Dictator screens. TV = the public table (tracks, seats, votes). Phone = your secret role and your moves.
// Every player-facing name comes from view.theme (set in games/secret.js), never hardcoded here.
(function () {
  const esc = PG.esc;
  // Host skip: say what it does. The two policy picks are never made for someone; the government is skipped.
  const skipAsk = (v) => v && (v.phase === 'legPres' || v.phase === 'legChan')
    ? 'Skip this government? No card is played, and it counts as a failed government.'
    : v && v.phase === 'vote' ? 'Skip the vote? Missing votes count as no.' : 'Skip this step? Use this if someone is stuck or their phone is away.';

  // ---------------------------------------------------------------- art (all original, poster style)
  // 100x100 emblems. Fill uses currentColor so CSS picks the color.
  const OLIVE_LEAVES = [[33, 72, -70], [42, 74, 20], [40, 60, -65], [50, 61, 25], [47, 48, -60], [58, 49, 30], [55, 36, -55], [66, 38, 35], [63, 25, -45], [73, 27, 45]];
  function gOlive() {
    return '<path d="M30 86 Q48 58 74 16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
      OLIVE_LEAVES.map(([x, y, a]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="5.6" ry="11.5" transform="rotate(' + a + ' ' + x + ' ' + y + ')" fill="currentColor"/>').join('') +
      '<circle cx="76" cy="14" r="4" fill="currentColor"/>';
  }
  function gCobra() {
    return '<ellipse cx="50" cy="46" rx="40" ry="34" fill="currentColor" opacity=".38"/>' +
      '<path fill-rule="evenodd" fill="currentColor" d="M50 8 L84 34 L74 72 L50 88 L26 72 L16 34 Z M29 39 L44 46 L40 53 L27 46 Z M71 39 L56 46 L60 53 L73 46 Z M36 62 L64 62 L59 74 L41 74 Z"/>' +
      '<path fill="currentColor" d="M41.5 61 L46.5 61 L44 72 Z M53.5 61 L58.5 61 L56 72 Z"/>' +
      '<path d="M50 88 V96 M50 94 L44 100 M50 94 L56 100" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none"/>';
  }
  function gCrown() {
    return '<path fill="currentColor" d="M12 74 L18 26 L35 48 L50 14 L65 48 L82 26 L88 74 Z"/>' +
      '<rect x="12" y="78" width="76" height="11" rx="2" fill="currentColor"/>' +
      '<circle cx="18" cy="24" r="5" fill="currentColor"/><circle cx="50" cy="12" r="5" fill="currentColor"/><circle cx="82" cy="24" r="5" fill="currentColor"/>';
  }
  const G = {
    liberal: gOlive,
    fascist: gCobra,
    dictator: gCrown,
    investigate: () => '<circle cx="42" cy="42" r="24" fill="none" stroke="currentColor" stroke-width="9"/><path d="M60 60 L84 84" stroke="currentColor" stroke-width="13" stroke-linecap="round"/><circle cx="42" cy="42" r="8" fill="currentColor"/>',
    peek: () => '<path d="M6 50 Q50 8 94 50 Q50 92 6 50 Z" fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/><circle cx="50" cy="50" r="17" fill="currentColor"/><circle cx="56" cy="44" r="5" fill="#fff" opacity=".7"/>',
    special: () => '<path fill="currentColor" d="M50 8 L61 36 L91 37 L67 55 L76 84 L50 67 L24 84 L33 55 L9 37 L39 36 Z"/>',
    execute: () => '<circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" stroke-width="8"/><path d="M50 6 V30 M50 70 V94 M6 50 H30 M70 50 H94" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="50" r="7" fill="currentColor"/>',
    veto: () => '<circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" stroke-width="9"/><path d="M24 24 L76 76" stroke="currentColor" stroke-width="9"/>'
  };
  // Per-theme emblems so each theme looks like itself (the cobra and olive branch are the Hitler theme's only).
  // CUT = a see-through detail that reads on any card color.
  const CUT = ' fill="#000" fill-opacity=".32"';
  const OV = {
    vikings: {
      liberal: () => '<path fill="currentColor" d="M24 46 Q6 42 8 14 Q16 30 32 34 Z M76 46 Q94 42 92 14 Q84 30 68 34 Z"/>' +
        '<path fill="currentColor" d="M20 62 Q20 24 50 24 Q80 24 80 62 Z"/><rect x="16" y="58" width="68" height="12" rx="3" fill="currentColor"/>' +
        '<path fill="currentColor" d="M45 68 H55 V90 Q50 94 45 90 Z"/>' +
        '<path d="M50 26 V58"' + CUT + ' stroke="#000" stroke-opacity=".32" stroke-width="4"/>' +
        '<circle cx="26" cy="64" r="2.6"' + CUT + '/><circle cx="38" cy="64" r="2.6"' + CUT + '/><circle cx="62" cy="64" r="2.6"' + CUT + '/><circle cx="74" cy="64" r="2.6"' + CUT + '/>',
      fascist: () => '<path fill="currentColor" opacity=".72" d="M6 48 L66 18 L94 40 Z"/><path fill="currentColor" d="M6 48 L94 40 L94 78 L6 84 Z"/>' +
        '<circle cx="26" cy="62" r="7"' + CUT + '/><circle cx="52" cy="70" r="5"' + CUT + '/><circle cx="74" cy="56" r="6"' + CUT + '/><circle cx="84" cy="70" r="3"' + CUT + '/><circle cx="44" cy="54" r="3"' + CUT + '/>',
      dictator: () => '<ellipse cx="50" cy="50" rx="44" ry="26" transform="rotate(-30 50 50)" fill="currentColor"/>' +
        '<path d="M22 68 L30 63 M70 37 L78 32" stroke="#000" stroke-opacity=".32" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M34 61 L66 39 M40 49 L46 58 M47 44 L53 53 M54 39 L60 48" stroke="#000" stroke-opacity=".38" stroke-width="4" stroke-linecap="round"/>',
      investigate: () => '<circle cx="50" cy="50" r="40" fill="currentColor"/><circle cx="50" cy="50" r="7"' + CUT + '/>' +
        [0, 72, 144, 216, 288].map((a) => '<circle cx="' + (50 + 22 * Math.cos(a * Math.PI / 180)).toFixed(1) + '" cy="' + (50 + 22 * Math.sin(a * Math.PI / 180)).toFixed(1) + '" r="9"' + CUT + '/>').join(''),
      peek: () => '<rect x="18" y="14" width="64" height="80" rx="6" fill="currentColor"/><rect x="36" y="6" width="28" height="14" rx="4" fill="currentColor"/>' +
        '<path d="M30 36 L40 46 M40 36 L30 46 M60 60 L70 70 M70 60 L60 70" stroke="#000" stroke-opacity=".38" stroke-width="4" stroke-linecap="round"/>' +
        '<circle cx="64" cy="40" r="6" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="4"/><path d="M36 64 Q46 50 58 44" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="3" stroke-dasharray="4 4"/>',
      special: () => '<path d="M18 56 Q18 14 50 14 Q82 14 82 56" fill="none" stroke="currentColor" stroke-width="9"/>' +
        '<rect x="8" y="50" width="22" height="32" rx="8" fill="currentColor"/><rect x="70" y="50" width="22" height="32" rx="8" fill="currentColor"/>' +
        '<path d="M20 80 Q22 94 48 92" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="52" cy="92" r="6" fill="currentColor"/>',
      execute: () => '<circle cx="28" cy="74" r="14" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="72" cy="74" r="14" fill="none" stroke="currentColor" stroke-width="8"/>' +
        '<path fill="currentColor" d="M36 62 L74 8 L80 12 L46 66 Z M64 62 L26 8 L20 12 L54 66 Z"/><circle cx="50" cy="52" r="4"' + CUT + '/>'
    },
    alien: {
      liberal: () => '<circle cx="50" cy="50" r="38" fill="currentColor"/>' +
        '<path' + CUT + ' d="M30 26 Q42 20 46 30 Q40 40 46 48 Q38 56 30 50 Q24 40 30 26 Z M58 44 Q70 40 76 50 Q74 66 62 74 Q56 64 60 56 Q54 52 58 44 Z M40 66 Q48 64 50 72 Q46 80 40 76 Z"/>' +
        '<ellipse cx="50" cy="50" rx="48" ry="12" transform="rotate(-20 50 50)" fill="none" stroke="currentColor" stroke-width="4"/>',
      fascist: () => '<path fill="currentColor" d="M50 8 Q86 8 86 46 Q86 70 62 90 L50 94 L38 90 Q14 70 14 46 Q14 8 50 8 Z"/>' +
        '<ellipse cx="34" cy="48" rx="13" ry="7.5" transform="rotate(25 34 48)"' + CUT + '/><ellipse cx="66" cy="48" rx="13" ry="7.5" transform="rotate(-25 66 48)"' + CUT + '/>' +
        '<path d="M43 74 Q50 77 57 74" stroke="#000" stroke-opacity=".32" stroke-width="3" fill="none" stroke-linecap="round"/>',
      dictator: () => '<path d="M28 56 Q28 22 50 22 Q72 22 72 56 Z" fill="currentColor" opacity=".72"/><ellipse cx="50" cy="58" rx="46" ry="15" fill="currentColor"/>' +
        '<circle cx="22" cy="60" r="3.5"' + CUT + '/><circle cx="50" cy="64" r="3.5"' + CUT + '/><circle cx="78" cy="60" r="3.5"' + CUT + '/>' +
        '<path d="M34 74 L22 96 L78 96 L66 74 Z" fill="currentColor" opacity=".4"/>',
      investigate: () => '<ellipse cx="50" cy="24" rx="34" ry="10" fill="currentColor"/><path d="M36 22 Q36 6 50 6 Q64 6 64 22 Z" fill="currentColor" opacity=".7"/>' +
        '<path d="M38 32 L18 94 L82 94 L62 32 Z" fill="currentColor" opacity=".45"/><circle cx="50" cy="80" r="9" fill="currentColor"/>',
      peek: () => '<circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="50" cy="50" r="26" fill="none" stroke="currentColor" stroke-width="3" opacity=".7"/>' +
        '<path d="M50 50 L50 8 A42 42 0 0 1 86 30 Z" fill="currentColor" opacity=".8"/><circle cx="68" cy="62" r="5" fill="currentColor"/><circle cx="30" cy="36" r="3.5" fill="currentColor"/>',
      special: () => '<path fill="currentColor" d="M50 4 Q68 22 66 60 L34 60 Q32 22 50 4 Z"/><circle cx="50" cy="32" r="7"' + CUT + '/>' +
        '<path fill="currentColor" d="M34 46 L18 70 L34 66 Z M66 46 L82 70 L66 66 Z"/><path fill="currentColor" opacity=".6" d="M38 64 L50 96 L62 64 Z"/>',
      execute: () => '<circle cx="50" cy="50" r="42" fill="currentColor"/><circle cx="50" cy="50" r="30"' + CUT + '/>' +
        '<path d="M50 20 V80 M20 50 H80 M29 29 L71 71 M71 29 L29 71" stroke="currentColor" stroke-width="5"/><circle cx="50" cy="50" r="10" fill="currentColor"/>'
    },
    mob: {
      liberal: () => '<path fill="currentColor" d="M50 6 L88 20 V50 Q88 78 50 94 Q12 78 12 50 V20 Z"/>' +
        '<path d="M50 26 L56 44 L76 44 L60 56 L66 74 L50 62 L34 74 L40 56 L24 44 L44 44 Z"' + CUT + '/>',
      fascist: () => '<ellipse cx="50" cy="66" rx="44" ry="11" fill="currentColor"/><path d="M22 64 Q22 26 38 24 Q50 32 62 24 Q78 26 78 64 Z" fill="currentColor"/>' +
        '<rect x="22" y="48" width="56" height="9"' + CUT + '/>',
      dictator: () => '<path fill="currentColor" d="M26 60 L30 12 H70 L74 60 Z"/><ellipse cx="50" cy="66" rx="44" ry="12" fill="currentColor"/>' +
        '<rect x="28" y="44" width="44" height="10"' + CUT + '/><path d="M76 48 Q90 40 88 26 Q80 34 74 34" fill="currentColor" opacity=".7"/>',
      peek: () => '<path fill="currentColor" d="M10 18 Q30 12 50 20 Q70 12 90 18 V86 Q70 80 50 88 Q30 80 10 86 Z"/>' +
        '<path d="M50 20 V88" stroke="#000" stroke-opacity=".35" stroke-width="3"/>' +
        '<path d="M18 34 H42 M18 46 H42 M18 58 H38 M58 34 H82 M58 46 H82 M58 58 H78" stroke="#000" stroke-opacity=".3" stroke-width="3.5" stroke-linecap="round"/>',
      special: () => '<circle cx="50" cy="62" r="28" fill="none" stroke="currentColor" stroke-width="9"/><path fill="currentColor" d="M50 8 L66 26 L50 44 L34 26 Z"/><path d="M42 26 H58"' + CUT + ' stroke="#000" stroke-opacity=".35" stroke-width="3"/>',
      execute: () => '<path fill="currentColor" d="M6 70 V56 Q6 50 14 48 L26 46 L36 30 Q40 26 48 26 H70 Q76 26 80 32 L86 46 Q94 48 94 56 V70 Z"/>' +
        '<path d="M40 34 H52 V46 H32 Z M58 34 H72 L78 46 H58 Z"' + CUT + '/><circle cx="26" cy="72" r="11" fill="currentColor"/><circle cx="74" cy="72" r="11" fill="currentColor"/>' +
        '<circle cx="26" cy="72" r="4.5"' + CUT + '/><circle cx="74" cy="72" r="4.5"' + CUT + '/>'
    },
    pirates: {
      liberal: () => [[28, 1], [-28, 1]].map(([r]) => '<rect x="8" y="64" width="84" height="10" rx="5" transform="rotate(' + r + ' 50 69)" fill="currentColor"/>').join('') +
        '<circle cx="13" cy="49" r="7" fill="currentColor"/><circle cx="87" cy="49" r="7" fill="currentColor"/><circle cx="13" cy="89" r="7" fill="currentColor"/><circle cx="87" cy="89" r="7" fill="currentColor"/>' +
        '<circle cx="50" cy="36" r="25" fill="currentColor"/><rect x="36" y="48" width="28" height="20" rx="6" fill="currentColor"/>' +
        '<circle cx="40" cy="36" r="7.5"' + CUT + '/><circle cx="60" cy="36" r="7.5"' + CUT + '/><path d="M50 45 L45.5 53 H54.5 Z"' + CUT + '/>' +
        '<path d="M43 60 V67 M50 60 V67 M57 60 V67" stroke="#000" stroke-opacity=".32" stroke-width="3"/>',
      fascist: () => '<path fill="currentColor" d="M8 50 Q38 16 70 42 L92 24 L87 50 L92 76 L70 58 Q38 84 8 50 Z"/><path fill="currentColor" d="M36 30 L48 12 L58 34 Z M40 70 L50 84 L56 66 Z"/>' +
        '<circle cx="24" cy="46" r="4.5"' + CUT + '/><path d="M36 36 Q43 50 36 64 M48 38 Q54 50 48 62" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="3"/>',
      dictator: () => '<path fill="currentColor" d="M27 56 Q22 8 50 8 Q78 8 73 56 Z"/>' +
        '<ellipse cx="40" cy="38" rx="6" ry="8"' + CUT + '/><ellipse cx="60" cy="38" rx="6" ry="8"' + CUT + '/>' +
        ['M30 52 Q14 66 24 80 Q30 90 18 94', 'M42 56 Q36 76 44 86 Q50 94 42 98', 'M58 56 Q64 76 56 86 Q50 94 58 98', 'M70 52 Q86 66 76 80 Q70 90 82 94']
          .map((d) => '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>').join(''),
      investigate: () => '<circle cx="60" cy="13" r="7" fill="none" stroke="currentColor" stroke-width="6"/>' +
        '<path d="M60 20 V60 Q60 86 38 86 Q18 86 18 66 L28 56" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M28 56 L32 74 L18 66 Z" fill="currentColor"/>',
      peek: () => '<path fill="currentColor" d="M8 60 L64 26 L72 40 L16 74 Z"/><path fill="currentColor" d="M62 22 L84 10 L94 28 L72 42 Z"/><circle cx="12" cy="68" r="8" fill="currentColor"/>' +
        '<path d="M30 52 L36 62 M44 44 L50 54"' + CUT + ' stroke="#000" stroke-opacity=".35" stroke-width="3"/>',
      special: () => '<circle cx="50" cy="50" r="27" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="50" cy="50" r="10" fill="currentColor"/>' +
        Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, x = (r) => (50 + r * Math.cos(a)).toFixed(1), y = (r) => (50 + r * Math.sin(a)).toFixed(1);
          return '<path d="M' + x(10) + ' ' + y(10) + ' L' + x(42) + ' ' + y(42) + '" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="' + x(44) + '" cy="' + y(44) + '" r="5" fill="currentColor"/>'; }).join(''),
      execute: () => '<path fill="currentColor" d="M6 40 L76 50 L76 58 L6 48 Z"/><rect x="6" y="40" width="8" height="40" fill="currentColor"/>' +
        '<path d="M10 82 Q22 72 34 82 T58 82 T82 82 T100 80" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M30 94 Q42 86 54 94 T78 94" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".7"/>'
    },
    krampus: {
      liberal: () => '<rect x="18" y="44" width="64" height="46" rx="3" fill="currentColor"/><rect x="12" y="32" width="76" height="15" rx="3" fill="currentColor"/>' +
        '<rect x="45" y="32" width="10" height="58"' + CUT + '/><rect x="12" y="38" width="76" height="4"' + CUT + '/>' +
        '<ellipse cx="38" cy="24" rx="13" ry="8" transform="rotate(20 38 24)" fill="currentColor"/><ellipse cx="62" cy="24" rx="13" ry="8" transform="rotate(-20 62 24)" fill="currentColor"/><circle cx="50" cy="30" r="5" fill="currentColor"/>',
      fascist: () => '<path fill="currentColor" d="M16 62 L26 34 L48 20 L72 28 L88 50 L80 76 L54 88 L28 82 Z"/>' +
        '<path d="M48 20 L50 52 L26 34 M50 52 L88 50 M50 52 L54 88 M50 52 L16 62" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="3"/>',
      dictator: () => '<path fill="currentColor" d="M31 42 Q8 32 12 4 Q22 24 40 30 Z M69 42 Q92 32 88 4 Q78 24 60 30 Z"/>' +
        '<path fill="currentColor" d="M28 36 Q50 22 72 36 L68 70 Q50 96 32 70 Z"/>' +
        '<path d="M34 46 L46 50 L36 54 Z M66 46 L54 50 L64 54 Z"' + CUT + '/><path d="M40 68 Q50 74 60 68 L56 72 L53 80 L50 72 L47 80 L44 72 Z"' + CUT + '/>' +
        '<path d="M50 78 Q54 92 46 98" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
      investigate: () => '<rect x="22" y="12" width="56" height="76" rx="3" fill="currentColor"/><rect x="15" y="6" width="70" height="11" rx="5.5" fill="currentColor"/><rect x="15" y="83" width="70" height="11" rx="5.5" fill="currentColor"/>' +
        '<path d="M44 30 H68 M44 44 H68 M44 58 H68 M44 72 H62" stroke="#000" stroke-opacity=".32" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M28 30 L32 34 L38 26 M28 58 L32 62 L38 54 M29 42 L37 48 M37 42 L29 48 M29 70 L37 76 M37 70 L29 76" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="3" stroke-linecap="round"/>',
      peek: () => '<rect x="26" y="40" width="48" height="46" rx="3" fill="currentColor"/><rect x="20" y="30" width="60" height="13" rx="3" fill="currentColor"/>' +
        '<rect x="45" y="30" width="10" height="56"' + CUT + '/><path d="M12 44 L6 50 L12 56 M88 44 L94 50 L88 56 M14 66 L8 72 L14 78 M86 66 L92 72 L86 78" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M38 22 Q36 8 50 8 Q64 8 60 20 Q56 26 52 26" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
      special: () => '<path fill="currentColor" d="M14 74 Q28 22 66 16 Q86 18 86 40 Q76 30 68 34 Q62 56 86 74 Z"/><rect x="8" y="70" width="84" height="18" rx="9" fill="currentColor"/>' +
        '<circle cx="86" cy="42" r="9" fill="currentColor"/><path d="M8 79 H92"' + CUT + ' stroke="#000" stroke-opacity=".25" stroke-width="3" stroke-dasharray="2 5"/>',
      execute: () => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), P = (r, o) => (50 + r * c - o * s).toFixed(1) + ' ' + (50 + r * s + o * c).toFixed(1);
        return '<path d="M50 50 L' + P(42, 0) + ' M' + P(24, 0) + ' L' + P(34, 10) + ' M' + P(24, 0) + ' L' + P(34, -10) + '" stroke="currentColor" stroke-width="6" stroke-linecap="round" fill="none"/>'; }).join('') +
        '<circle cx="50" cy="50" r="9" fill="currentColor"/>'
    },
    zombie: {
      liberal: () => '<rect x="12" y="30" width="76" height="58" rx="9" fill="currentColor"/><path d="M38 30 V20 Q38 13 45 13 H55 Q62 13 62 20 V30" fill="none" stroke="currentColor" stroke-width="7"/>' +
        '<path' + CUT + ' d="M44 41 H56 V53 H68 V65 H56 V77 H44 V65 H32 V53 H44 Z"/>',
      fascist: () => '<path fill="currentColor" d="M2 96 Q50 70 98 96 Z"/>' +
        '<path fill="currentColor" d="M40 86 L43 48 L35 24 Q33 17 38.5 16 Q43 15 45 21 L49 38 L49 12 Q49.5 6 55 6.5 Q60 7.5 59 13 L58 36 L63 16 Q65 10 69.5 12 Q73 14 72 19 L65 44 L72 33 Q75 28.5 78.5 31 Q81 34 78 38.5 L63 62 L61 86 Z"/>' +
        '<path d="M46 52 L52 60 M54 50 L58 56" stroke="#000" stroke-opacity=".32" stroke-width="3" stroke-linecap="round"/>',
      dictator: () => [-90, 30, 150].map((d) => { const a = d * Math.PI / 180;
          return '<circle cx="' + (50 + 17 * Math.cos(a)).toFixed(1) + '" cy="' + (50 + 17 * Math.sin(a)).toFixed(1) + '" r="21" fill="currentColor"/>' +
            '<circle cx="' + (50 + 25 * Math.cos(a)).toFixed(1) + '" cy="' + (50 + 25 * Math.sin(a)).toFixed(1) + '" r="13" fill="#000" fill-opacity=".42"/>'; }).join('') +
        '<circle cx="50" cy="50" r="15" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="50" cy="50" r="6" fill="#000" fill-opacity=".42"/>',
      investigate: () => '<g transform="rotate(45 50 50)"><rect x="40" y="22" width="20" height="48" rx="3" fill="currentColor"/><rect x="47.5" y="70" width="5" height="24" fill="currentColor"/>' +
        '<rect x="33" y="15" width="34" height="8" rx="2" fill="currentColor"/><rect x="46" y="3" width="8" height="14" fill="currentColor"/><rect x="38" y="2" width="24" height="5" rx="2" fill="currentColor"/>' +
        '<path d="M40 34 H50 M40 46 H50 M40 58 H50" stroke="#000" stroke-opacity=".35" stroke-width="3"/></g>',
      peek: () => '<path d="M58 36 L96 14 V86 L58 64 Z" fill="currentColor" opacity=".4"/><rect x="6" y="40" width="34" height="20" rx="4" fill="currentColor"/><path fill="currentColor" d="M38 34 H58 V66 H38 Z"/>' +
        '<rect x="14" y="44" width="10" height="5" rx="2"' + CUT + '/>',
      special: () => '<rect x="28" y="26" width="44" height="70" rx="8" fill="currentColor"/><rect x="58" y="4" width="7" height="26" rx="3" fill="currentColor"/>' +
        '<rect x="36" y="36" width="28" height="18" rx="3"' + CUT + '/><path d="M37 66 H63 M37 74 H63 M37 82 H63" stroke="#000" stroke-opacity=".32" stroke-width="3.5" stroke-linecap="round"/>',
      execute: () => '<path d="M30 46 V32 Q30 12 50 12 Q70 12 70 32 V46" fill="none" stroke="currentColor" stroke-width="10"/><rect x="18" y="44" width="64" height="50" rx="7" fill="currentColor"/>' +
        '<circle cx="50" cy="64" r="7"' + CUT + '/><rect x="46.5" y="66" width="7" height="16" rx="2"' + CUT + '/>'
    },
    west: {
      liberal: () => '<path fill="currentColor" d="' + Array.from({ length: 12 }, (_, i) => { const a = (i * 30 - 90) * Math.PI / 180, r = i % 2 ? 19 : 44;
          return (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); }).join(' ') + ' Z"/>' +
        [0, 60, 120, 180, 240, 300].map((d) => { const a = (d - 90) * Math.PI / 180;
          return '<circle cx="' + (50 + 44 * Math.cos(a)).toFixed(1) + '" cy="' + (50 + 44 * Math.sin(a)).toFixed(1) + '" r="5.5" fill="currentColor"/>'; }).join('') +
        '<circle cx="50" cy="50" r="13"' + CUT + '/><circle cx="50" cy="50" r="6" fill="currentColor"/>',
      fascist: () => '<path fill="currentColor" d="M30 56 Q28 22 40 18 Q50 26 60 18 Q72 22 70 56 Z"/>' +
        '<path fill="currentColor" d="M4 52 Q22 66 50 66 Q78 66 96 52 Q92 78 50 80 Q8 78 4 52 Z"/>' +
        '<path' + CUT + ' d="M31 46 Q50 52 69 46 L69.5 54 Q50 60 30.5 54 Z"/>',
      dictator: () => '<circle cx="50" cy="70" r="24" fill="currentColor"/>' +
        '<path fill="currentColor" d="M32 46 Q30 14 42 10 Q50 16 58 10 Q70 14 68 46 Z M4 46 Q50 36 96 46 Q94 56 50 56 Q6 56 4 46 Z"/>' +
        '<path' + CUT + ' d="M33 43 Q50 47 67 43 L67.5 49 Q50 53 32.5 49 Z"/>' +
        '<path' + CUT + ' d="M27 72 Q50 67 73 72 L50 93 Z"/><circle cx="41" cy="63" r="3.5"' + CUT + '/><circle cx="59" cy="63" r="3.5"' + CUT + '/>',
      investigate: () => '<rect x="16" y="8" width="68" height="86" rx="3" fill="currentColor"/><rect x="26" y="16" width="48" height="9" rx="1.5"' + CUT + '/>' +
        '<circle cx="50" cy="45" r="11"' + CUT + '/><path' + CUT + ' d="M30 74 Q30 58 50 58 Q70 58 70 74 Z"/><rect x="26" y="80" width="48" height="5" rx="1.5"' + CUT + '/>' +
        '<circle cx="22" cy="13" r="3" fill="#000" fill-opacity=".5"/><circle cx="78" cy="13" r="3" fill="#000" fill-opacity=".5"/>',
      peek: () => '<rect x="46" y="8" width="8" height="88" rx="2" fill="currentColor"/><rect x="16" y="16" width="68" height="7" rx="2" fill="currentColor"/>' +
        '<rect x="22" y="30" width="56" height="6" rx="2" fill="currentColor"/><circle cx="20" cy="13" r="4" fill="currentColor"/><circle cx="80" cy="13" r="4" fill="currentColor"/>' +
        '<path d="M20 14 Q4 40 0 44 M80 14 Q96 40 100 44" fill="none" stroke="currentColor" stroke-width="2.5"/>' +
        '<path d="M8 70 H18 M24 70 H28 M34 70 H44 M60 70 H64 M70 70 H80 M86 70 H90" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
      special: () => '<circle cx="34" cy="34" r="22" fill="none" stroke="currentColor" stroke-width="7"/>' +
        '<path fill="currentColor" d="M46 44 L52 38 L88 74 L88 84 L80 84 L80 78 L74 78 L74 72 L68 72 L68 66 L62 66 Z"/>' +
        '<path fill="currentColor" d="M22 52 L30 54 L34 94 L28 94 L27 86 L21 86 L21 80 L26 80 Z"/>',
      execute: () => '<rect x="44" y="2" width="12" height="9" rx="3" fill="currentColor"/><circle cx="50" cy="56" r="40" fill="currentColor"/>' +
        '<circle cx="50" cy="56" r="31"' + CUT + '/>' + Array.from({ length: 12 }, (_, i) =>
          '<rect x="48" y="27" width="4" height="' + (i % 3 ? 4 : 8) + '" fill="currentColor" transform="rotate(' + (i * 30) + ' 50 56)"/>').join('') +
        '<path d="M50 56 V32 M50 56 V36" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="56" r="5" fill="currentColor"/>'
    },
    dragon: {
      liberal: () => '<path fill="currentColor" d="M50 4 L88 16 Q90 62 50 96 Q10 62 12 16 Z"/>' +
        '<path' + CUT + ' d="M44 18 H56 V40 H76 V52 H56 V84 H44 V52 H24 V40 H44 Z"/>',
      fascist: () => '<path fill="currentColor" d="M50 4 Q82 10 84 50 L92 96 H8 L16 50 Q18 10 50 4 Z"/>' +
        '<path fill="#000" fill-opacity=".55" d="M50 22 Q68 26 68 52 Q66 72 50 76 Q34 72 32 52 Q32 26 50 22 Z"/>' +
        '<path fill="currentColor" d="M40 50 L47 53 L40 55 Z M60 50 L53 53 L60 55 Z"/>',
      dictator: () => '<path fill="currentColor" d="M2 50 Q26 16 50 16 Q74 16 98 50 Q74 84 50 84 Q26 84 2 50 Z"/>' +
        '<circle cx="50" cy="50" r="27"' + CUT + '/><path fill="currentColor" d="M50 24 Q58 50 50 76 Q42 50 50 24 Z"/>' +
        '<path fill="currentColor" d="M14 30 L6 4 L28 22 Z M86 30 L94 4 L72 22 Z"/>',
      investigate: () => '<path fill="currentColor" d="M50 4 Q64 22 58 34 Q66 30 64 20 Q76 34 66 50 H34 Q24 34 36 20 Q34 30 42 34 Q36 22 50 4 Z"/>' +
        '<path fill="currentColor" d="M14 50 H86 Q84 74 50 76 Q16 74 14 50 Z"/><path' + CUT + ' d="M24 56 H76 Q72 66 50 68 Q28 66 24 56 Z"/>' +
        '<path d="M34 76 L22 96 M66 76 L78 96 M50 76 V96" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
      peek: () => '<circle cx="50" cy="42" r="36" fill="currentColor"/><path d="M28 30 Q34 16 50 14" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="5" stroke-linecap="round"/>' +
        '<path' + CUT + ' d="M50 30 L53 39 L62 42 L53 45 L50 54 L47 45 L38 42 L47 39 Z"/><path fill="currentColor" d="M26 76 H74 L82 96 H18 Z"/>',
      special: () => '<path fill="currentColor" d="M10 30 L30 54 L50 18 L70 54 L90 30 L84 78 H16 Z"/><rect x="14" y="82" width="72" height="12" rx="3" fill="currentColor"/>' +
        '<circle cx="10" cy="28" r="6" fill="currentColor"/><circle cx="50" cy="15" r="6" fill="currentColor"/><circle cx="90" cy="28" r="6" fill="currentColor"/>' +
        '<circle cx="50" cy="62" r="7"' + CUT + '/><circle cx="30" cy="66" r="4.5"' + CUT + '/><circle cx="70" cy="66" r="4.5"' + CUT + '/>',
      execute: () => '<path fill="currentColor" d="M10 96 V40 Q10 6 50 6 Q90 6 90 40 V96 Z"/>' +
        '<path fill="#000" fill-opacity=".55" d="M20 96 V42 Q20 16 50 16 Q80 16 80 42 V96 Z"/>' +
        '<path d="M32 18 V96 M50 16 V96 M68 18 V96 M20 46 H80 M20 72 H80" stroke="currentColor" stroke-width="6"/>' +
        '<path fill="currentColor" d="M28 92 L32 100 L36 92 Z M46 92 L50 100 L54 92 Z M64 92 L68 100 L72 92 Z"/>'
    },
    heroes: {
      liberal: () => '<path fill="currentColor" d="M50 4 L94 30 L50 96 L6 30 Z"/>' +
        '<path' + CUT + ' d="M56 16 L32 52 H48 L40 84 L68 42 H52 L62 16 Z"/>',
      fascist: () => '<path fill="currentColor" d="M4 40 Q20 28 50 40 Q80 28 96 40 Q96 68 74 70 Q60 70 50 58 Q40 70 26 70 Q4 68 4 40 Z"/>' +
        '<path' + CUT + ' d="M16 46 L40 52 Q38 60 28 60 Q18 58 16 46 Z M84 46 L60 52 Q62 60 72 60 Q82 58 84 46 Z"/>' +
        '<path fill="currentColor" d="M8 24 L36 36 L30 40 Z M92 24 L64 36 L70 40 Z"/>',
      dictator: () => '<path fill="currentColor" d="M50 16 Q40 6 28 12 Q12 12 12 30 Q2 40 10 54 Q6 70 22 76 Q30 90 46 84 L50 86 L54 84 Q70 90 78 76 Q94 70 90 54 Q98 40 88 30 Q88 12 72 12 Q60 6 50 16 Z"/>' +
        '<path d="M50 18 V84 M26 30 Q36 34 32 44 Q24 50 30 58 M74 30 Q64 34 68 44 Q76 50 70 58 M22 66 Q32 64 38 72 M78 66 Q68 64 62 72" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="3.5" stroke-linecap="round"/>' +
        '<rect x="44" y="86" width="12" height="12" rx="2" fill="currentColor"/>',
      investigate: () => '<path fill="currentColor" d="M20 96 V78 Q8 74 10 60 L4 52 L12 46 Q8 14 38 10 Q60 10 64 34 Q66 52 52 62 V96 Z"/>' +
        '<path d="M70 28 Q78 40 70 52 M80 20 Q92 40 80 60 M90 12 Q106 40 90 68" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="36" cy="34" r="8"' + CUT + '/>',
      peek: () => '<path fill="currentColor" d="' + Array.from({ length: 24 }, (_, i) => { const a = (i * 15 - 90) * Math.PI / 180, r = i % 2 ? 32 : 48;
          return (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); }).join(' ') + ' Z"/>' +
        '<path' + CUT + ' d="M45 24 H55 L53 58 H47 Z"/><circle cx="50" cy="70" r="6"' + CUT + '/>',
      special: () => '<path fill="currentColor" d="M30 10 H70 L90 92 Q70 84 50 92 Q30 84 10 92 Z"/>' +
        '<path' + CUT + ' d="M30 10 H70 L64 22 Q50 28 36 22 Z"/><path d="M40 34 L30 84 M60 34 L70 84 M50 32 V88" stroke="#000" stroke-opacity=".22" stroke-width="3"/>',
      execute: () => '<circle cx="50" cy="50" r="46" fill="currentColor"/><circle cx="50" cy="50" r="36"' + CUT + '/><circle cx="50" cy="50" r="30" fill="currentColor"/>' +
        [0, 60, 120].map((d) => '<rect x="47" y="26" width="6" height="48" rx="3"' + CUT + ' transform="rotate(' + d + ' 50 50)"/>').join('') +
        '<circle cx="50" cy="50" r="9"' + CUT + '/><circle cx="50" cy="50" r="5" fill="currentColor"/>' +
        [0, 90, 180, 270].map((d) => '<rect x="46" y="1" width="8" height="8" rx="1" fill="currentColor" transform="rotate(' + d + ' 50 50)"/>').join('')
    },
    pets: {
      liberal: () => '<ellipse cx="20" cy="46" rx="12" ry="26" transform="rotate(18 20 46)" fill="currentColor"/><ellipse cx="80" cy="46" rx="12" ry="26" transform="rotate(-18 80 46)" fill="currentColor"/>' +
        '<circle cx="50" cy="48" r="30" fill="currentColor"/><ellipse cx="50" cy="72" rx="18" ry="15" fill="currentColor"/>' +
        '<ellipse cx="50" cy="64" rx="7" ry="5"' + CUT + '/><circle cx="39" cy="44" r="4"' + CUT + '/><circle cx="61" cy="44" r="4"' + CUT + '/>' +
        '<path d="M50 69 V76 M42 78 Q50 84 58 78" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="3" stroke-linecap="round"/>',
      fascist: () => '<path fill="currentColor" d="M18 52 L16 10 L40 28 Q50 25 60 28 L84 10 L82 52 Q82 88 50 88 Q18 88 18 52 Z"/>' +
        '<path' + CUT + ' d="M30 50 Q37 44 44 50 Q37 54 30 50 Z M56 50 Q63 44 70 50 Q63 54 56 50 Z"/><path' + CUT + ' d="M46 62 H54 L50 67 Z"/>' +
        '<path d="M4 60 L34 66 M4 72 L34 70 M96 60 L66 66 M96 72 L66 70" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
      dictator: () => '<path fill="currentColor" d="M18 64 L18 36 L36 46 Q50 43 64 46 L82 36 L82 64 Q82 96 50 96 Q18 96 18 64 Z"/>' +
        '<rect x="24" y="34" width="52" height="7" rx="2" fill="currentColor"/><rect x="33" y="4" width="34" height="32" rx="2" fill="currentColor"/>' +
        '<rect x="33" y="26" width="34" height="5"' + CUT + '/>' +
        '<path' + CUT + ' d="M31 64 Q38 60 45 64 Z M55 64 Q62 60 69 64 Z"/><path' + CUT + ' d="M46 74 H54 L50 79 Z"/>',
      investigate: () => '<path fill="currentColor" d="M50 92 Q14 86 12 54 Q12 30 50 30 Q88 30 88 54 Q86 86 50 92 Z"/>' +
        '<ellipse cx="36" cy="56" rx="7" ry="10"' + CUT + '/><ellipse cx="64" cy="56" rx="7" ry="10"' + CUT + '/>' +
        '<path d="M30 22 Q34 12 30 4 M50 20 Q54 10 50 2 M70 22 Q74 12 70 4" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>',
      peek: () => '<rect x="26" y="6" width="48" height="12" rx="4" fill="currentColor"/><path fill="currentColor" d="M22 22 H78 Q86 22 86 32 V84 Q86 96 74 96 H26 Q14 96 14 84 V32 Q14 22 22 22 Z"/>' +
        '<path' + CUT + ' d="M30 52 Q24 46 30 42 Q36 40 38 46 H62 Q64 40 70 42 Q76 46 70 52 Q76 58 70 62 Q64 64 62 58 H38 Q36 64 30 62 Q24 58 30 52 Z"/>',
      special: () => '<circle cx="50" cy="50" r="42" fill="currentColor"/>' +
        '<path d="M14 30 Q50 44 22 82 M86 30 Q50 44 78 82" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="5" stroke-linecap="round"/>',
      execute: () => '<path fill="currentColor" d="M50 6 L94 44 H84 V94 H16 V44 H6 Z"/>' +
        '<path' + CUT + ' d="M34 94 V66 Q34 52 50 52 Q66 52 66 66 V94 Z"/><rect x="40" y="28" width="20" height="9" rx="2"' + CUT + '/>'
    },
    ninja: {
      liberal: () => '<path fill="currentColor" d="M50 34 L28 2 H38 L50 18 L62 2 H72 Z"/><path fill="currentColor" d="M16 64 Q16 30 50 28 Q84 30 84 64 Z"/>' +
        '<path fill="currentColor" d="M6 62 H94 L86 90 H14 Z"/><path d="M14 72 H86 M16 81 H84" stroke="#000" stroke-opacity=".32" stroke-width="3"/>' +
        '<circle cx="50" cy="48" r="7"' + CUT + '/>',
      fascist: () => '<path fill="currentColor" d="M50 2 L60 40 L98 50 L60 60 L50 98 L40 60 L2 50 L40 40 Z"/>' +
        '<circle cx="50" cy="50" r="9"' + CUT + '/><path' + CUT + ' d="M50 14 L54 40 L50 44 L46 40 Z M86 50 L60 54 L56 50 L60 46 Z M50 86 L46 60 L50 56 L54 60 Z M14 50 L40 46 L44 50 L40 54 Z"/>',
      dictator: () => '<circle cx="48" cy="52" r="40" fill="currentColor"/><rect x="8" y="38" width="80" height="18" rx="3"' + CUT + '/>' +
        '<path fill="currentColor" d="M24 47 Q32 42 40 47 Q32 50 24 47 Z M56 47 Q64 42 72 47 Q64 50 56 47 Z"/>' +
        '<path fill="currentColor" d="M86 42 Q98 34 98 26 Q92 38 84 40 Z M86 50 Q100 52 98 62 Q94 52 84 52 Z"/>',
      investigate: () => '<rect x="38" y="2" width="24" height="8" rx="2" fill="currentColor"/><rect x="38" y="90" width="24" height="8" rx="2" fill="currentColor"/>' +
        '<path fill="currentColor" d="M36 10 H64 Q90 30 90 50 Q90 70 64 90 H36 Q10 70 10 50 Q10 30 36 10 Z"/>' +
        '<path d="M16 30 H84 M11 50 H89 M16 70 H84" stroke="#000" stroke-opacity=".3" stroke-width="3"/><circle cx="50" cy="50" r="10"' + CUT + '/>',
      peek: () => '<rect x="4" y="18" width="10" height="64" rx="4" fill="currentColor"/><rect x="86" y="18" width="10" height="64" rx="4" fill="currentColor"/>' +
        '<rect x="14" y="24" width="72" height="52" fill="currentColor"/><path d="M70 32 V68 M58 32 V60 M46 32 V68 M34 32 V54 M24 32 V64" stroke="#000" stroke-opacity=".32" stroke-width="4" stroke-linecap="round"/>',
      special: () => '<path fill="currentColor" d="M50 90 L4 44 Q50 -6 96 44 Z"/>' +
        [-40, -20, 0, 20, 40].map((d) => '<path d="M50 88 L50 38" stroke="#000" stroke-opacity=".3" stroke-width="2.5" transform="rotate(' + d + ' 50 88)"/>').join('') +
        '<circle cx="50" cy="88" r="5" fill="currentColor"/>',
      execute: () => '<path fill="currentColor" d="M2 14 Q50 22 98 14 L94 26 Q50 32 6 26 Z"/><rect x="12" y="34" width="76" height="9" rx="2" fill="currentColor"/>' +
        '<rect x="22" y="26" width="10" height="72" fill="currentColor"/><rect x="68" y="26" width="10" height="72" fill="currentColor"/><rect x="45" y="30" width="10" height="13" fill="currentColor"/>'
    },
    robots: {
      liberal: () => '<rect x="6" y="12" width="88" height="76" rx="8" fill="currentColor"/><rect x="14" y="26" width="72" height="54" rx="3"' + CUT + '/>' +
        '<circle cx="16" cy="19" r="2.5" fill="#000" fill-opacity=".4"/><circle cx="24" cy="19" r="2.5" fill="#000" fill-opacity=".4"/>' +
        '<path d="M24 40 L36 50 L24 60" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="42" y="58" width="24" height="6" rx="2" fill="currentColor"/>',
      fascist: () => '<rect x="47" y="4" width="6" height="16" fill="currentColor"/><circle cx="50" cy="6" r="5" fill="currentColor"/>' +
        '<rect x="16" y="20" width="68" height="60" rx="10" fill="currentColor"/><rect x="6" y="38" width="10" height="24" rx="3" fill="currentColor"/><rect x="84" y="38" width="10" height="24" rx="3" fill="currentColor"/>' +
        '<rect x="28" y="36" width="14" height="12" rx="2"' + CUT + '/><rect x="58" y="36" width="14" height="12" rx="2"' + CUT + '/>' +
        '<path d="M30 62 H70 M38 58 V66 M50 58 V66 M62 58 V66" stroke="#000" stroke-opacity=".35" stroke-width="3"/><rect x="34" y="84" width="32" height="10" rx="3" fill="currentColor"/>',
      dictator: () => '<rect x="18" y="18" width="64" height="64" rx="6" fill="currentColor"/>' +
        [26, 38, 50, 62, 74].map((v) => '<rect x="' + (v - 3) + '" y="4" width="6" height="14" fill="currentColor"/><rect x="' + (v - 3) + '" y="82" width="6" height="14" fill="currentColor"/>' +
          '<rect x="4" y="' + (v - 3) + '" width="14" height="6" fill="currentColor"/><rect x="82" y="' + (v - 3) + '" width="14" height="6" fill="currentColor"/>').join('') +
        '<rect x="30" y="30" width="40" height="40" rx="3"' + CUT + '/><circle cx="50" cy="50" r="11" fill="currentColor"/><circle cx="50" cy="50" r="4"' + CUT + '/>',
      investigate: () => '<path d="M6 26 V6 H26 M74 6 H94 V26 M94 74 V94 H74 M26 94 H6 V74" fill="none" stroke="currentColor" stroke-width="7"/>' +
        '<circle cx="50" cy="40" r="14" fill="currentColor"/><path fill="currentColor" d="M24 82 Q24 58 50 58 Q76 58 76 82 Z"/><rect x="4" y="47" width="92" height="5" fill="currentColor"/>',
      peek: () => '<path fill="currentColor" d="M14 4 H68 L86 22 V96 H14 Z"/><path fill="#000" fill-opacity=".3" d="M68 4 V22 H86 Z"/>' +
        '<path d="M24 34 H50 M24 46 H72 M32 58 H64 M32 70 H56 M24 82 H44" stroke="#000" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>',
      special: () => '<rect x="30" y="34" width="40" height="62" rx="6" fill="currentColor"/><rect x="36" y="6" width="28" height="30" rx="2" fill="currentColor"/>' +
        '<rect x="42" y="14" width="6" height="8"' + CUT + '/><rect x="52" y="14" width="6" height="8"' + CUT + '/><circle cx="50" cy="66" r="8"' + CUT + '/>',
      execute: () => '<path d="M50 62 V96" stroke="currentColor" stroke-width="8"/><rect x="30" y="38" width="40" height="28" rx="5" fill="currentColor"/>' +
        '<rect x="36" y="22" width="7" height="18" rx="2" fill="currentColor"/><rect x="57" y="22" width="7" height="18" rx="2" fill="currentColor"/>' +
        '<path fill="currentColor" d="M30 4 L40 14 L34 16 L42 24 L28 16 L34 14 Z M70 4 L60 14 L66 16 L58 24 L72 16 L66 14 Z"/>'
    },
    egypt: {
      liberal: () => '<path fill="currentColor" d="M18 62 Q18 22 50 20 Q82 22 82 62 Z"/><ellipse cx="50" cy="66" rx="46" ry="12" fill="currentColor"/>' +
        '<rect x="18" y="50" width="64" height="9"' + CUT + '/><circle cx="50" cy="18" r="4" fill="currentColor"/><path d="M30 32 Q34 26 42 24" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="4" stroke-linecap="round"/>',
      fascist: () => '<path fill="currentColor" d="M22 94 V42 Q22 8 50 8 Q78 8 78 42 V94 Z"/>' +
        '<path d="M22 28 L78 20 M22 62 L78 56 M22 76 L78 70 M22 90 L78 84" stroke="#000" stroke-opacity=".3" stroke-width="4"/>' +
        '<rect x="28" y="36" width="44" height="15" rx="3"' + CUT + '/><circle cx="40" cy="43.5" r="4" fill="currentColor"/><circle cx="60" cy="43.5" r="4" fill="currentColor"/>',
      dictator: () => '<path fill="currentColor" d="M50 6 Q74 6 78 30 L92 88 H66 L64 60 H36 L34 88 H8 L22 30 Q26 6 50 6 Z"/>' +
        '<path d="M36 30 H64 V58 Q50 68 36 58 Z"' + CUT + '/>' +
        '<path d="M14 50 H31 M12 62 H33 M10 74 H34 M69 50 H86 M67 62 H88 M66 74 H90" stroke="#000" stroke-opacity=".3" stroke-width="4"/>' +
        '<path d="M50 12 Q57 16 53 22 L50 28 L47 22 Q43 16 50 12 Z" fill="#000" fill-opacity=".35"/><rect x="45" y="62" width="10" height="22" rx="3" fill="currentColor"/>' +
        '<circle cx="43" cy="42" r="3" fill="currentColor"/><circle cx="57" cy="42" r="3" fill="currentColor"/>',
      investigate: () => '<path d="M8 46 Q50 16 92 46 Q50 70 8 46 Z" fill="currentColor"/><circle cx="50" cy="44" r="13"' + CUT + '/><circle cx="50" cy="44" r="7" fill="currentColor"/>' +
        '<path d="M10 28 Q50 6 92 28" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M46 62 V86 Q46 95 36 93" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path d="M64 60 L80 84 Q84 91 91 85" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
      peek: () => '<rect x="18" y="20" width="64" height="60" fill="currentColor"/><rect x="10" y="12" width="80" height="12" rx="6" fill="currentColor"/><rect x="10" y="76" width="80" height="12" rx="6" fill="currentColor"/>' +
        '<path d="M30 36 H42 M56 36 H70 M30 50 H70 M30 64 H52" stroke="#000" stroke-opacity=".32" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="64" r="4"' + CUT + '/>',
      special: () => '<path fill="currentColor" d="M42 54 H58 L54 96 H46 Z"/><rect x="35" y="46" width="30" height="10" rx="3" fill="currentColor"/>' +
        '<path fill="currentColor" d="M50 4 Q70 22 63 36 Q60 44 50 44 Q40 44 37 36 Q33 24 44 13 Q44 26 50 28 Q55 18 50 4 Z"/>' +
        '<path d="M44 66 L56 62 M45 76 L55 72 M46 86 L54 82" stroke="#000" stroke-opacity=".3" stroke-width="3"/>',
      execute: () => '<path fill="currentColor" d="M50 8 L96 90 H4 Z"/><path d="M30 46 H70 M17 68 H83" stroke="#000" stroke-opacity=".3" stroke-width="3"/>' +
        '<rect x="38" y="62" width="24" height="28"' + CUT + '/><rect x="32" y="71" width="36" height="8" rx="2" fill="currentColor"/>'
    },
    rome: {
      liberal: () => '<rect x="12" y="8" width="76" height="10" rx="2" fill="currentColor"/><rect x="20" y="18" width="60" height="10" fill="currentColor"/>' +
        '<circle cx="20" cy="24" r="8" fill="currentColor"/><circle cx="80" cy="24" r="8" fill="currentColor"/><circle cx="20" cy="24" r="3"' + CUT + '/><circle cx="80" cy="24" r="3"' + CUT + '/>' +
        '<rect x="28" y="28" width="44" height="58" fill="currentColor"/><path d="M38 32 V82 M50 32 V82 M62 32 V82" stroke="#000" stroke-opacity=".3" stroke-width="4"/>' +
        '<rect x="18" y="86" width="64" height="10" rx="2" fill="currentColor"/>',
      fascist: () => '<g transform="rotate(32 50 50)"><path fill="currentColor" d="M50 2 L60 18 V60 H40 V18 Z"/><path d="M50 14 V56" stroke="#000" stroke-opacity=".3" stroke-width="3"/>' +
        '<rect x="24" y="60" width="52" height="9" rx="4" fill="currentColor"/><rect x="44" y="69" width="12" height="20" fill="currentColor"/><circle cx="50" cy="92" r="6" fill="currentColor"/>' +
        '<path d="M44 74 H56 M44 80 H56" stroke="#000" stroke-opacity=".3" stroke-width="2"/></g>',
      dictator: () => '<path fill="currentColor" d="M10 78 L14 30 L30 52 L38 14 L50 46 L62 14 L70 52 L86 30 L90 78 Z"/><rect x="8" y="76" width="84" height="14" rx="3" fill="currentColor"/>' +
        '<circle cx="28" cy="83" r="3.5"' + CUT + '/><circle cx="50" cy="83" r="3.5"' + CUT + '/><circle cx="72" cy="83" r="3.5"' + CUT + '/>' +
        '<circle cx="14" cy="28" r="5" fill="currentColor"/><circle cx="38" cy="12" r="5" fill="currentColor"/><circle cx="62" cy="12" r="5" fill="currentColor"/><circle cx="86" cy="28" r="5" fill="currentColor"/>' +
        '<path d="M50 56 L56 66 L50 72 L44 66 Z"' + CUT + '/>',
      investigate: () => '<path fill="currentColor" d="M50 30 Q30 20 4 26 Q18 34 20 40 Q8 42 6 50 Q24 48 34 54 Q38 62 44 64 L40 88 L50 80 L60 88 L56 64 Q62 62 66 54 Q76 48 94 50 Q92 42 80 40 Q82 34 96 26 Q70 20 50 30 Z"/>' +
        '<circle cx="50" cy="22" r="9" fill="currentColor"/><path fill="currentColor" d="M56 20 L66 24 L56 27 Z"/><circle cx="52" cy="20" r="2.2"' + CUT + '/>' +
        '<path d="M14 34 Q24 36 30 42 M86 34 Q76 36 70 42" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="3"/>',
      peek: () => '<path fill="currentColor" d="M20 48 H80 Q78 66 50 68 Q22 66 20 48 Z"/><rect x="16" y="44" width="68" height="7" rx="3" fill="currentColor"/>' +
        '<rect x="45" y="66" width="10" height="20" fill="currentColor"/><path fill="currentColor" d="M28 97 L38 84 H62 L72 97 Z"/>' +
        '<path fill="currentColor" d="M50 4 Q66 18 62 32 Q60 42 50 42 Q40 42 38 32 Q36 22 44 14 Q45 24 50 26 Q54 16 50 4 Z"/><path d="M30 56 H70" stroke="#000" stroke-opacity=".3" stroke-width="3"/>',
      special: () => [100, 122, 144, 166, 188, 210, 232].map((a) => {
        const r = a * Math.PI / 180, x = (50 + 34 * Math.cos(r)).toFixed(1), y = (50 + 34 * Math.sin(r)).toFixed(1), x2 = (100 - x).toFixed(1);
        return '<ellipse cx="' + x + '" cy="' + y + '" rx="11" ry="5" transform="rotate(' + (a + 60) + ' ' + x + ' ' + y + ')" fill="currentColor"/>' +
          '<ellipse cx="' + x2 + '" cy="' + y + '" rx="11" ry="5" transform="rotate(' + (-(a + 60)) + ' ' + x2 + ' ' + y + ')" fill="currentColor"/>';
      }).join('') + '<path d="M44 82 L36 98 L46 94 L50 86 L54 94 L64 98 L56 82 Z" fill="currentColor"/><circle cx="50" cy="83" r="6" fill="currentColor"/>',
      execute: () => '<path fill="currentColor" d="' + Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2, r = i % 2 ? 36 : 46;
        return (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (52 + r * Math.sin(a)).toFixed(1);
      }).join(' ') + ' Z"/><circle cx="50" cy="54" r="25"' + CUT + '/><circle cx="41" cy="48" r="3.6" fill="currentColor"/><circle cx="59" cy="48" r="3.6" fill="currentColor"/>' +
        '<path d="M43 58 H57 L50 66 Z" fill="currentColor"/><path d="M50 66 V70 M41 72 Q50 79 59 72" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/>'
    },
    witch: {
      liberal: () => '<path fill="currentColor" d="M50 4 L76 78 H24 Z"/><ellipse cx="50" cy="80" rx="46" ry="11" fill="currentColor"/>' +
        '<path d="M50 30 L52.4 36.6 L59.5 36.9 L53.9 41.2 L55.9 48 L50 44 L44.1 48 L46.1 41.2 L40.5 36.9 L47.6 36.6 Z"' + CUT + '/>' +
        '<path d="M58 58 A9 9 0 1 1 48 68 A7 7 0 1 0 58 58 Z"' + CUT + '/>',
      fascist: () => '<path fill="currentColor" d="M30 76 L44 32 Q48 14 68 6 Q58 18 58 32 L70 76 Z"/><ellipse cx="50" cy="80" rx="46" ry="10" fill="currentColor"/>' +
        '<path d="M34 62 H66 L69 74 H31 Z"' + CUT + '/><rect x="44" y="62" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3"/>',
      dictator: () => '<path fill="currentColor" d="M14 44 H86 Q90 88 50 90 Q10 88 14 44 Z"/><rect x="8" y="36" width="84" height="11" rx="5.5" fill="currentColor"/>' +
        '<rect x="22" y="84" width="8" height="12" rx="2" fill="currentColor"/><rect x="70" y="84" width="8" height="12" rx="2" fill="currentColor"/>' +
        '<circle cx="34" cy="26" r="7" fill="currentColor"/><circle cx="54" cy="20" r="9" fill="currentColor"/><circle cx="70" cy="28" r="5" fill="currentColor"/><circle cx="44" cy="8" r="4" fill="currentColor"/>' +
        '<path d="M58 56 A13 13 0 1 1 44 72 A10 10 0 1 0 58 56 Z"' + CUT + '/>',
      investigate: () => '<circle cx="50" cy="42" r="33" fill="currentColor"/><path d="M30 28 Q36 16 50 14" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M42 50 Q42 38 54 40 Q64 42 60 52 Q56 58 50 54" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="4" stroke-linecap="round"/>' +
        '<path fill="currentColor" d="M26 72 H74 L82 92 H18 Z"/><rect x="14" y="90" width="72" height="6" rx="2" fill="currentColor"/>',
      peek: () => '<path fill="currentColor" d="M12 36 H76 Q74 74 44 76 Q14 74 12 36 Z"/><path d="M74 44 Q92 42 90 55 Q88 67 70 63" fill="none" stroke="currentColor" stroke-width="7"/>' +
        '<ellipse cx="46" cy="84" rx="42" ry="8" fill="currentColor"/>' +
        '<path d="M30 28 Q24 20 30 12 M46 28 Q40 20 46 10 M62 28 Q56 20 62 12" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>' +
        '<circle cx="32" cy="46" r="3.5"' + CUT + '/><circle cx="44" cy="54" r="3"' + CUT + '/><circle cx="56" cy="45" r="3.5"' + CUT + '/>',
      special: () => '<g transform="rotate(-40 50 50)"><rect x="46" y="30" width="8" height="68" rx="3" fill="currentColor"/><rect x="45" y="76" width="10" height="22" rx="3" fill="#000" fill-opacity=".3"/></g>' +
        '<path fill="currentColor" d="M27 2 L31 17 L46 21 L31 25 L27 40 L23 25 L8 21 L23 17 Z"/>' +
        '<path fill="currentColor" d="M54 8 L56 14 L62 16 L56 18 L54 24 L52 18 L46 16 L52 14 Z M10 46 L12 51 L17 53 L12 55 L10 60 L8 55 L3 53 L8 51 Z"/>',
      execute: () => '<ellipse cx="50" cy="66" rx="40" ry="25" fill="currentColor"/><circle cx="30" cy="44" r="12" fill="currentColor"/><circle cx="70" cy="44" r="12" fill="currentColor"/>' +
        '<circle cx="30" cy="44" r="5"' + CUT + '/><circle cx="70" cy="44" r="5"' + CUT + '/>' +
        '<path d="M24 64 Q50 78 76 64" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>' +
        '<path fill="currentColor" d="M6 90 Q12 80 24 84 L20 94 Z M94 90 Q88 80 76 84 L80 94 Z M38 34 L40 20 L45 27 L50 14 L55 27 L60 20 L62 34 Z"/>'
    },
    vampire: {
      liberal: () => '<path fill="currentColor" d="M50 8 Q53 20 60 26 Q88 38 86 62 Q84 88 50 90 Q16 88 14 62 Q12 38 40 26 Q47 20 50 8 Z"/>' +
        '<path d="M48 30 Q34 56 42 88 M52 30 Q66 56 58 88 M44 30 Q22 52 26 80 M56 30 Q78 52 74 80" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="3"/>' +
        '<path d="M40 90 L36 98 M50 90 V98 M60 90 L64 98" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
      fascist: () => '<path fill="currentColor" d="M50 42 Q44 32 38 36 Q30 24 12 28 Q20 34 18 42 Q10 42 4 52 Q18 50 22 58 Q30 52 38 58 Q42 52 50 66 Q58 52 62 58 Q70 52 78 58 Q82 50 96 52 Q90 42 82 42 Q80 34 88 28 Q70 24 62 36 Q56 32 50 42 Z"/>' +
        '<path fill="currentColor" d="M42 40 L43 28 L48 37 Z M58 40 L57 28 L52 37 Z"/><circle cx="46" cy="44" r="1.8"' + CUT + '/><circle cx="54" cy="44" r="1.8"' + CUT + '/>',
      dictator: () => '<path fill="currentColor" d="M36 4 L64 4 L80 30 L66 96 L34 96 L20 30 Z"/>' +
        '<path' + CUT + ' d="M46 22 H54 V36 H66 V44 H54 V74 H46 V44 H34 V36 H46 Z"/>',
      peek: () => '<rect x="20" y="6" width="60" height="88" rx="6" fill="currentColor"/><rect x="27" y="13" width="46" height="74" rx="3" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="2.5"/>' +
        '<path d="M32 50 Q50 32 68 50 Q50 68 32 50 Z"' + CUT + '/><circle cx="50" cy="50" r="6" fill="currentColor"/>' +
        '<path d="M50 20 L52 26 L58 26 L53 30 L55 36 L50 32 L45 36 L47 30 L42 26 L48 26 Z"' + CUT + '/>',
      special: () => '<rect x="36" y="40" width="28" height="52" rx="3" fill="currentColor"/><path d="M50 6 Q62 22 56 32 Q50 40 44 32 Q38 22 50 6 Z" fill="currentColor"/>' +
        '<path d="M40 48 Q46 56 40 64"' + CUT + ' fill="none" stroke="#000" stroke-opacity=".3" stroke-width="3"/><rect x="26" y="88" width="48" height="8" rx="2" fill="currentColor"/>',
      execute: () => '<path fill="currentColor" d="M44 4 H56 L60 72 L50 98 L40 72 Z"/><path d="M42 20 H58 M42 34 H58"' + CUT + ' stroke="#000" stroke-opacity=".32" stroke-width="3"/>' +
        '<rect x="30" y="58" width="40" height="8" rx="2" fill="currentColor"/>'
    }
  };
  let TH = 'hitler';
  // Small screen words (stamps, labels) per theme, from view.theme.copy (server: COPY_DEFAULT + the theme's own).
  const COPY = { tracker: 'Election tracker', session: 'Legislative session', law: 'New law', elected: 'Elected', rejected: 'Rejected',
    secret: 'Top secret', role: 'Secret role', party: 'Party membership', chaos: 'Chaos', history: 'Government history',
    executed: 'executed', out: 'Executed', night: 'Night', round: 'Round', policy: 'Policy', check: 'Investigate', kill: 'Execute' };
  const cp = (t, k) => (t && t.copy && t.copy[k]) || COPY[k];
  // Theme words for the cards: 'policy' / 'policies' in the base game, 'rule' / 'rules' for the dogs, and so on.
  const plainTheme = (t) => cp(t, 'policy') === 'Policy';
  const pol = (t, n) => { const w = cp(t, 'policy').toLowerCase(); return n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(ch|sh|s|x)$/.test(w) ? w + 'es' : w + 's'; };
  const aPol = (t) => (/^[aeiou]/.test(pol(t, 1)) ? 'an ' : 'a ') + pol(t, 1);
  const lc = (t, k) => cp(t, k).toLowerCase();
  const svg = (name, cls) => '<svg class="sd-ico ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true">' + ((OV[TH] && OV[TH][name]) || G[name])() + '</svg>';

  // Hub tile and lobby art. In a lobby the shell passes the room settings, so the art follows the theme.
  const ART = {
    hitler: { lib: '#2f6f97', fas: '#c9442b', paper: '#efe2c4', ink: '#1f1a14', gold: '#e3a92f', rays: '#fff', label: 'PRESIDENT' },
    mob: { lib: '#2e4a7d', fas: '#8c1c23', paper: '#efe4cc', ink: '#15110e', gold: '#c9a24a', rays: '#c9a24a', label: 'MAYOR' },
    pirates: { lib: '#b3261e', fas: '#1a8f87', paper: '#f2e3bd', ink: '#0b2233', gold: '#e8b53a', rays: '#e8b53a', label: 'CAPTAIN' },
    alien: { lib: '#3a86ff', fas: '#38d06e', paper: '#ddf3ff', ink: '#070b1f', gold: '#ff4fa3', rays: '#ddf3ff', label: 'COMMANDER' },
    vikings: { lib: '#4f2683', fas: '#203731', paper: '#f5f3ec', ink: '#1b1233', gold: '#ffc62f', rays: '#ffc62f', label: 'HEAD COACH' },
    vampire: { lib: '#c98303', fas: '#9b0a1d', paper: '#ebddc5', ink: '#120a12', gold: '#8e9aaf', rays: '#8e9aaf', label: 'ELDER' },
    krampus: { lib: '#17804b', fas: '#4a4650', paper: '#f4f1ea', ink: '#0d1b2a', gold: '#f0803c', rays: '#f4f1ea', label: 'HEAD ELF' },
    zombie: { lib: '#e0661f', fas: '#6f8f2a', paper: '#e9e4d0', ink: '#14170f', gold: '#d7263d', rays: '#e9e4d0', label: 'LEADER' },
    west: { lib: '#3f67a8', fas: '#a8452a', paper: '#f3dfb6', ink: '#2b1810', gold: '#e7b75f', rays: '#e7b75f', label: 'MAYOR' },
    dragon: { lib: '#1d4ea8', fas: '#8a2b73', paper: '#ece3cf', ink: '#12141f', gold: '#ff5a36', rays: '#ece3cf', label: 'KING' },
    heroes: { lib: '#2167e8', fas: '#8e24aa', paper: '#fff6d6', ink: '#0f1330', gold: '#ffde21', rays: '#ffde21', label: 'COMMANDER' },
    pets: { lib: '#3a9bd9', fas: '#e2507f', paper: '#fff3e4', ink: '#231d33', gold: '#9ad14b', rays: '#9ad14b', label: 'TOP DOG' },
    ninja: { lib: '#d14b36', fas: '#4b3f72', paper: '#f4ecdf', ink: '#1a1214', gold: '#f2a7b8', rays: '#f4ecdf', label: 'SHOGUN' },
    robots: { lib: '#00c2a8', fas: '#ff2e4c', paper: '#e6fbff', ink: '#0a0714', gold: '#b967ff', rays: '#b967ff', label: 'ADMIN' },
    egypt: { lib: '#1d8f9c', fas: '#a3324f', paper: '#ead7a4', ink: '#1a1206', gold: '#d9a520', rays: '#d9a520', label: 'PROFESSOR' },
    rome: { lib: '#c22f3a', fas: '#2f7d4f', paper: '#f4efe6', ink: '#1b1d24', gold: '#d4af37', rays: '#f4efe6', label: 'CONSUL' },
    witch: { lib: '#4a56d6', fas: '#3fa34d', paper: '#ece4f2', ink: '#0e1410', gold: '#ff9326', rays: '#ff9326', label: 'HEADMASTER' }
  };
  // Logo (Dec 2026 set): Role envelope. An open secret role envelope with a card from each side inside.
  // Fills the hub tile like the original six. Colors, emblems follow the room's theme, like before.
  function art(settings) {
    const id = settings && ART[settings.theme] ? settings.theme : 'hitler';
    const a = ART[id];
    const keep = TH;
    TH = id;
    const em = (n) => ((OV[id] && OV[id][n]) || G[n])();
    const card = (x, rot, fill, emblem) =>
      '<g transform="rotate(' + rot + ' ' + (x + 22) + ' 60)">' +
      '<rect x="' + x + '" y="16" width="44" height="66" rx="4.4" fill="' + a.paper + '" stroke="' + a.ink + '" stroke-width="2"/>' +
      '<rect x="' + (x + 4.4) + '" y="20.4" width="35.2" height="55.44" rx="2.64" fill="' + fill + '"/>' +
      '<g color="' + a.paper + '" transform="translate(' + (x + 6) + ' 32) scale(.32)">' + emblem + '</g></g>';
    const env = 'M30 62 L100 92 L170 62 V114 H30 Z';
    const out = '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Secret Hitler">' +
      '<path d="M30 42 L100 6 L170 42 Z" fill="' + a.paper + '"/><path d="M30 42 L100 6 L170 42 Z" fill="' + a.ink + '" opacity=".22" stroke="' + a.ink + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<rect x="30" y="42" width="140" height="72" fill="' + a.paper + '"/><rect x="30" y="42" width="140" height="72" fill="' + a.ink + '" opacity=".14" stroke="' + a.ink + '" stroke-width="2.4"/>' +
      card(52, -8, a.fas, em('fascist')) + card(104, 8, a.lib, em('liberal')) +
      '<path d="' + env + '" fill="#000" opacity=".2" transform="translate(0 -3)"/>' +
      '<path d="' + env + '" fill="' + a.paper + '" stroke="' + a.ink + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<circle cx="100" cy="92" r="11" fill="' + a.fas + '"/><circle cx="100" cy="92" r="7.5" fill="none" stroke="' + a.paper + '" stroke-opacity=".55" stroke-width="1.6"/>' +
      '<path d="M61.96 111.12C64.13 111.12 65.37 110.17 65.37 108.49C65.37 107.21 64.60 106.50 62.76 106.17L62.11 106.05C61.28 105.90 60.92 105.69 60.92 105.31C60.92 104.91 61.36 104.62 61.99 104.62C62.66 104.62 63.10 104.97 63.16 105.53H65.21C65.15 103.85 63.95 102.86 61.95 102.86C60.00 102.86 58.68 103.90 58.68 105.42C58.68 106.61 59.51 107.43 61.06 107.72L61.86 107.87C62.76 108.05 63.17 108.27 63.17 108.66C63.17 109.08 62.69 109.36 61.99 109.36C61.18 109.36 60.67 108.98 60.64 108.33H58.53C58.53 110.13 59.75 111.12 61.96 111.12ZM67.03 111.0H73.23V109.10H69.26V107.91H72.92V106.09H69.26V104.88H73.23V102.99H67.03ZM78.53 111.12C80.58 111.12 82.02 109.88 82.25 107.99H80.00C79.86 108.74 79.34 109.19 78.57 109.19C77.48 109.19 76.90 108.40 76.90 107.00C76.90 105.60 77.49 104.80 78.57 104.80C79.34 104.80 79.86 105.25 80.00 106.01H82.25C82.03 104.12 80.58 102.86 78.53 102.86C76.35 102.86 74.64 104.32 74.64 107.00C74.64 109.65 76.35 111.12 78.53 111.12ZM83.76 111.0H86.00V108.49H87.00L88.19 111.0H90.52L89.05 108.01C89.83 107.55 90.27 106.78 90.27 105.79C90.27 104.07 89.07 102.99 87.16 102.99H83.76ZM86.00 106.76V104.81H87.00C87.67 104.81 88.09 105.20 88.09 105.79C88.09 106.37 87.67 106.76 87.00 106.76ZM91.96 111.0H98.16V109.10H94.20V107.91H97.86V106.09H94.20V104.88H98.16V102.99H91.96ZM99.58 104.88H101.86V111.0H104.09V104.88H106.37V102.99H99.58ZM110.79 111.0H113.03V108.49H114.03L115.22 111.0H117.55L116.08 108.01C116.86 107.55 117.30 106.78 117.30 105.79C117.30 104.07 116.10 102.99 114.19 102.99H110.79ZM113.03 106.76V104.81H114.03C114.70 104.81 115.12 105.20 115.12 105.79C115.12 106.37 114.70 106.76 114.03 106.76ZM122.67 111.12C124.84 111.12 126.56 109.67 126.56 107.00C126.56 104.32 124.84 102.86 122.67 102.86C120.48 102.86 118.78 104.32 118.78 107.00C118.78 109.65 120.48 111.12 122.67 111.12ZM122.67 109.19C121.62 109.19 121.03 108.38 121.03 107.00C121.03 105.61 121.62 104.80 122.67 104.80C123.72 104.80 124.30 105.61 124.30 107.00C124.30 108.38 123.72 109.19 122.67 109.19ZM128.08 111.0H133.76V109.10H130.31V102.99H128.08ZM135.29 111.0H141.49V109.10H137.52V107.91H141.18V106.09H137.52V104.88H141.49V102.99H135.29Z" fill="' + a.ink + '"/></svg>';
    TH = keep;
    return out;
  }
  // Card words for the art (the server sends the full theme only once a game runs).
  const THEME_WORDS = { mob: ['COP', 'MOBSTER'], pirates: ['PIRATE', 'FISH'], alien: ['HUMAN', 'ALIEN'], vikings: ['VIKING', 'PACKER'], vampire: ['VILLAGER', 'VAMPIRE'], krampus: ['ELF', 'GOBLIN'], zombie: ['SURVIVOR', 'ZOMBIE'], west: ['LAWMAN', 'OUTLAW'], dragon: ['KNIGHT', 'CULTIST'], heroes: ['HERO', 'VILLAIN'], pets: ['DOG', 'CAT'], ninja: ['SAMURAI', 'NINJA'], robots: ['HACKER', 'ROBOT'], egypt: ['EXPLORER', 'MUMMY'], rome: ['SENATOR', 'PLOTTER'], witch: ['WIZARD', 'WITCH'] };

  // ---------------------------------------------------------------- per-theme background art (TV, Themed look only)
  function skyline() {
    const b = [[0, 40], [40, 70], [70, 55], [110, 95], [150, 60], [180, 120], [205, 80], [245, 130], [270, 70], [310, 100], [350, 65], [385, 140], [415, 90], [455, 75], [490, 110], [530, 60], [565, 125], [595, 85], [635, 70], [670, 105], [710, 55], [745, 95], [780, 75], [820, 135], [850, 80], [890, 60], [925, 100], [960, 70], [1000, 0]];
    let d = 'M0 160';
    for (let i = 0; i < b.length - 1; i++) d += ' L' + b[i][0] + ' ' + (160 - b[i][1]) + ' L' + b[i + 1][0] + ' ' + (160 - b[i][1]);
    return '<svg class="sd-deco-sky" viewBox="0 0 1000 160" preserveAspectRatio="none"><path d="' + d + ' L1000 160 Z" fill="currentColor"/>' +
      Array.from({ length: 40 }, (_, i) => '<rect x="' + ((i * 97) % 990) + '" y="' + (70 + ((i * 37) % 70)) + '" width="5" height="7" fill="#c9a24a" opacity="' + (0.25 + (i % 3) * 0.2) + '"/>').join('') + '</svg>';
  }
  const DECO = {
    mob: () => skyline() + '<div class="sd-deco-fan l"></div><div class="sd-deco-fan r"></div>',
    pirates: () => '<div class="sd-deco-moon"></div><svg class="sd-deco-ship" viewBox="0 0 120 100"><path fill="currentColor" d="M10 70 H110 L98 88 H22 Z M58 10 V70 H62 V10 Z M62 16 Q92 30 62 56 Z M58 22 Q30 36 58 60 Z M62 6 H80 L74 12 L80 18 H62 Z"/></svg>' +
      '<svg class="sd-deco-tentacle" viewBox="0 0 120 200"><path fill="currentColor" d="M60 200 Q30 140 48 100 Q64 64 40 40 Q24 24 40 8 Q54 -2 62 14 Q48 18 54 32 Q80 62 72 104 Q64 150 96 200 Z"/>' +
      [[46, 30], [56, 60], [62, 92], [62, 126], [70, 160]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="4" fill="#000" fill-opacity=".3"/>').join('') + '</svg>' +
      '<svg class="sd-deco-waves" viewBox="0 0 1000 80" preserveAspectRatio="none"><path d="M0 40 Q62 10 125 40 T250 40 T375 40 T500 40 T625 40 T750 40 T875 40 T1000 40 V80 H0 Z" fill="currentColor" opacity=".55"/><path d="M0 58 Q62 34 125 58 T250 58 T375 58 T500 58 T625 58 T750 58 T875 58 T1000 58 V80 H0 Z" fill="currentColor"/></svg>',
    alien: () => '<div class="sd-deco-stars"></div><svg class="sd-deco-planet" viewBox="0 0 200 120"><circle cx="100" cy="60" r="38" fill="currentColor"/><ellipse cx="100" cy="60" rx="92" ry="16" transform="rotate(-14 100 60)" fill="none" stroke="currentColor" stroke-width="5"/></svg>' +
      '<svg class="sd-deco-ufo" viewBox="0 0 120 70"><path d="M40 30 Q40 8 60 8 Q80 8 80 30 Z" fill="#ddf3ff" opacity=".5"/><ellipse cx="60" cy="34" rx="56" ry="14" fill="currentColor"/><circle cx="28" cy="36" r="3" fill="#ff4fa3"/><circle cx="60" cy="40" r="3" fill="#ff4fa3"/><circle cx="92" cy="36" r="3" fill="#ff4fa3"/><path d="M44 46 L30 70 H90 L76 46 Z" fill="#38d06e" opacity=".18"/></svg>',
    vikings: () => '<div class="sd-deco-field"></div><div class="sd-deco-light l"></div><div class="sd-deco-light r"></div>',
    west: () => '<div class="sd-deco-sun"></div>' +
      '<svg class="sd-deco-mesa" viewBox="0 0 1000 160" preserveAspectRatio="none"><path fill="currentColor" d="M0 160 V120 H60 L80 70 H210 L232 120 H420 L436 96 H520 L540 120 H700 L716 60 H860 L884 120 H1000 V160 Z"/></svg>' +
      '<svg class="sd-deco-cactus" viewBox="0 0 60 100"><path fill="currentColor" d="M24 100 V20 Q24 8 30 8 Q36 8 36 20 V58 H44 Q46 58 46 54 V32 Q46 26 50 26 Q54 26 54 32 V58 Q54 66 46 66 H36 V100 Z M24 50 H16 Q8 50 8 42 V26 Q8 20 12 20 Q16 20 16 26 V40 Q16 42 18 42 H24 Z"/></svg>' +
      '<svg class="sd-deco-weed" viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="40"/><path d="M14 40 Q50 10 86 44 M18 66 Q48 30 84 62 M30 86 Q40 40 74 18 M26 22 Q66 46 64 90 M10 54 Q50 70 90 50"/></g></svg>',
    dragon: () => '<div class="sd-deco-embers"></div>' +
      '<svg class="sd-deco-dragon" viewBox="0 0 200 80"><path fill="currentColor" d="M6 50 L22 44 L32 46 L46 42 Q60 38 72 44 L82 18 L102 2 L98 26 L116 12 L110 36 L124 28 L114 46 Q138 48 156 54 Q174 60 196 50 Q184 68 158 64 Q138 62 120 58 L110 72 L102 58 Q90 60 80 56 L68 72 L64 56 Q52 54 42 52 L28 56 Z"/></svg>' +
      '<svg class="sd-deco-peaks" viewBox="0 0 1000 170" preserveAspectRatio="none"><path fill="currentColor" d="M0 170 V120 L80 60 L150 110 L240 40 L330 120 L400 90 L470 120 H560 V70 H572 V58 H584 V70 H596 V40 H608 V28 H620 V40 H632 V70 H644 V58 H656 V70 H668 V120 L740 70 L820 120 L900 50 L1000 120 V170 Z"/></svg>',
    heroes: () => '<div class="sd-deco-dots"></div><div class="sd-deco-beam"></div>' +
      '<svg class="sd-deco-city" viewBox="0 0 1000 200" preserveAspectRatio="none"><path fill="currentColor" d="M0 200 V' +
      [[0, 120], [60, 70], [130, 110], [180, 40], [250, 95], [320, 60], [400, 130], [450, 30], [520, 85], [600, 55], [680, 115], [730, 45], [810, 90], [880, 65], [950, 105]]
        .map(([x, y], i, a) => 'H' + x + ' V' + y + ' H' + ((a[i + 1] || [1000])[0])).join(' ') + ' V200 Z"/>' +
      [[200, 60], [470, 50], [750, 64], [345, 82], [620, 76]].map(([x, y]) => [0, 1, 2].map((r) => '<rect x="' + x + '" y="' + (y + r * 22) + '" width="8" height="10" fill="#ffde21" opacity=".55"/><rect x="' + (x + 20) + '" y="' + (y + r * 22 + 6) + '" width="8" height="10" fill="#ffde21" opacity=".35"/>').join('')).join('') + '</svg>',
    pets: () => '<div class="sd-deco-window"></div>' +
      '<svg class="sd-deco-cat" viewBox="0 0 60 80"><path fill="currentColor" d="M18 80 Q10 60 16 44 Q12 40 14 30 L12 14 L22 24 Q30 22 38 24 L48 14 L46 30 Q48 40 44 44 Q52 60 44 80 Z M44 80 Q60 76 56 60 Q54 54 58 50 Q62 60 60 70 Q58 82 44 80 Z"/></svg>' +
      '<svg class="sd-deco-couch" viewBox="0 0 1000 120" preserveAspectRatio="none"><path fill="currentColor" d="M0 120 V60 H90 Q110 30 150 30 H420 Q460 30 470 60 H560 Q570 20 620 20 H880 Q930 20 940 60 H1000 V120 Z"/></svg>' +
      '<svg class="sd-deco-yarn" viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="40"/><path d="M16 34 Q50 52 84 34 M12 54 Q50 74 88 54 M30 14 Q50 50 34 88 M66 12 Q48 50 68 88"/></g></svg>',
    ninja: () => '<div class="sd-deco-moon"></div><div class="sd-deco-petals"></div>' +
      '<svg class="sd-deco-castle" viewBox="0 0 1000 200" preserveAspectRatio="none"><path fill="currentColor" d="M0 200 V160 H330 L340 150 L300 150 Q360 136 380 122 H400 L380 112 Q430 100 450 86 H470 L452 76 Q490 62 500 46 Q510 62 548 76 L530 86 H550 Q570 100 620 112 L600 122 H620 Q640 136 700 150 L660 150 L670 160 H1000 V200 Z"/>' +
      '<path fill="currentColor" d="M0 200 V150 Q40 140 60 120 Q80 140 120 150 H140 Q170 128 190 104 Q210 128 240 150 V200 Z M760 200 V150 Q800 136 820 112 Q840 136 880 150 Q920 140 940 120 Q960 140 1000 150 V200 Z" opacity=".75"/></svg>',
    egypt: () => '<div class="sd-deco-sun"></div><div class="sd-deco-dust"></div>' +
      '<svg class="sd-deco-pyr" viewBox="0 0 1000 200" preserveAspectRatio="none"><path fill="currentColor" d="M0 200 V170 Q120 150 240 168 L330 168 L470 40 L610 168 L660 168 L740 92 L820 168 Q900 150 1000 166 V200 Z"/>' +
      '<path fill="currentColor" opacity=".6" d="M120 168 L190 104 L260 168 Z M560 168 L620 118 L680 168 Z"/><path d="M470 40 L520 168" stroke="#d9a520" stroke-width="2" opacity=".35"/></svg>' +
      '<svg class="sd-deco-palm" viewBox="0 0 100 160"><path fill="currentColor" d="M48 160 Q44 110 52 60 L56 60 Q50 110 56 160 Z M54 60 Q30 40 4 52 Q28 30 54 56 Q40 20 14 14 Q48 10 56 54 Q60 18 88 12 Q70 28 58 56 Q80 34 98 46 Q72 44 56 62 Z"/></svg>',
    rome: () => '<div class="sd-deco-glow l"></div><div class="sd-deco-glow r"></div>' +
      '<svg class="sd-deco-cols l" viewBox="0 0 120 400" preserveAspectRatio="none"><g fill="currentColor"><rect x="0" y="0" width="120" height="22"/><rect x="10" y="22" width="100" height="14"/>' +
      '<rect x="24" y="36" width="72" height="330"/><rect x="10" y="366" width="100" height="16"/><rect x="0" y="382" width="120" height="18"/></g>' +
      '<path d="M40 40 V362 M60 40 V362 M80 40 V362" stroke="#000" stroke-opacity=".35" stroke-width="5"/></svg>' +
      '<svg class="sd-deco-cols r" viewBox="0 0 120 400" preserveAspectRatio="none"><g fill="currentColor"><rect x="0" y="0" width="120" height="22"/><rect x="10" y="22" width="100" height="14"/>' +
      '<rect x="24" y="36" width="72" height="330"/><rect x="10" y="366" width="100" height="16"/><rect x="0" y="382" width="120" height="18"/></g>' +
      '<path d="M40 40 V362 M60 40 V362 M80 40 V362" stroke="#000" stroke-opacity=".35" stroke-width="5"/></svg>' +
      '<svg class="sd-deco-steps" viewBox="0 0 1000 60" preserveAspectRatio="none"><path fill="currentColor" d="M0 60 V40 H1000 V60 Z M40 40 V22 H960 V40 Z M90 22 V6 H910 V22 Z"/></svg>',
    witch: () => '<div class="sd-deco-moon"></div><div class="sd-deco-stars"></div>' +
      '<svg class="sd-deco-broom" viewBox="0 0 120 70"><path fill="currentColor" d="M4 52 L84 40 L86 44 L6 56 Z M84 34 L118 30 L112 44 L118 58 L86 48 Z M40 46 Q36 30 46 22 Q40 14 46 6 Q52 2 54 10 L58 4 L56 14 Q66 20 60 34 L66 44 Z"/></svg>' +
      '<svg class="sd-deco-towers" viewBox="0 0 1000 220" preserveAspectRatio="none"><path fill="currentColor" d="M0 220 V150 H60 V110 L90 60 L120 110 V150 H200 V130 H260 V150 H330 V90 L370 20 L410 90 V150 H560 V120 H600 V150 H680 V80 L720 30 L760 80 V150 H860 V100 L895 54 L930 100 V150 H1000 V220 Z"/>' +
      [[88, 120], [366, 104], [716, 96], [893, 116]].map(([x, y]) => '<rect x="' + x + '" y="' + y + '" width="8" height="14" rx="4" fill="#ff9326" opacity=".6"/>').join('') + '</svg>',
    robots: () => '<div class="sd-deco-grid"></div><div class="sd-deco-scan"></div>' +
      '<svg class="sd-deco-towers" viewBox="0 0 1000 200" preserveAspectRatio="none"><path fill="currentColor" d="M0 200 V' +
      [[0, 110], [50, 60], [110, 130], [160, 40], [230, 100], [280, 20], [330, 90], [400, 120], [450, 50], [510, 110], [560, 30], [620, 95], [690, 60], [760, 125], [810, 45], [880, 100], [940, 70]]
        .map(([x, y], i, a) => 'H' + x + ' V' + y + ' H' + ((a[i + 1] || [1000])[0])).join(' ') + ' V200 Z"/>' +
      [[170, 52, '#00c2a8'], [290, 34, '#ff2e4c'], [570, 44, '#b967ff'], [820, 58, '#00c2a8'], [460, 64, '#ff2e4c']].map(([x, y, c]) =>
        [0, 1, 2, 3].map((r) => '<rect x="' + x + '" y="' + (y + r * 20) + '" width="26" height="3" fill="' + c + '" opacity="' + (.7 - r * .12) + '"/>').join('')).join('') + '</svg>',
    krampus: () => '<div class="sd-deco-snow"></div><div class="sd-deco-moon"></div>' +
      '<svg class="sd-deco-pines" viewBox="0 0 1000 160" preserveAspectRatio="none"><path fill="currentColor" d="M0 160 V130 ' +
      [[30, 70], [90, 40], [150, 85], [230, 55], [300, 95], [380, 60], [470, 100], [560, 70], [640, 90], [720, 45], [800, 85], [880, 60], [960, 80]]
        .map(([x, h]) => 'L' + (x - 30) + ' 130 L' + x + ' ' + (130 - h) + ' L' + (x + 30) + ' 130').join(' ') + ' L1000 130 V160 Z"/></svg>',
    zombie: () => '<div class="sd-deco-fog"></div><div class="sd-deco-flicker"></div><svg class="sd-deco-ruins" viewBox="0 0 1000 170" preserveAspectRatio="none"><path fill="currentColor" d="M0 170 V120 H40 V70 L52 62 L60 78 L72 66 V120 H110 V96 H150 V40 L162 52 L170 34 L184 46 V120 H230 V100 H290 V58 H300 L312 72 L322 50 V120 H380 V86 H430 V120 H470 V30 L486 44 L494 20 L510 36 V120 H560 V90 H600 V64 L616 80 L630 60 V120 H690 V100 H740 V48 L752 38 L768 56 V120 H820 V80 H870 V120 H910 V66 L926 58 L940 74 V120 H1000 V170 Z"/>' +
      Array.from({ length: 24 }, (_, i) => '<rect x="' + (20 + ((i * 113) % 960)) + '" y="' + (84 + ((i * 29) % 30)) + '" width="6" height="8" fill="#e0661f" opacity="' + (i % 4 ? 0.08 : 0.35) + '"/>').join('') + '</svg>',
    vampire: () => '<div class="sd-deco-moon"></div><svg class="sd-deco-castle" viewBox="0 0 1000 200" preserveAspectRatio="none"><path fill="currentColor" d="M0 200 V150 Q120 120 220 140 L240 140 V96 L250 96 V84 L262 84 V96 L272 96 V140 L300 140 V70 L310 54 L320 70 V140 L360 140 Q460 118 560 132 L600 132 V60 L612 60 V44 L622 30 L632 44 V60 L644 60 V132 L680 132 V90 L692 90 V78 L704 78 V90 L716 90 V132 Q840 110 1000 140 V200 Z"/></svg>' +
      '<svg class="sd-deco-bats" viewBox="0 0 300 120">' + [[40, 30, 1], [110, 60, .7], [190, 24, .85], [250, 70, .6]].map(([x, y, k]) =>
        '<path transform="translate(' + x + ' ' + y + ') scale(' + (k * 0.5) + ')" fill="currentColor" d="M0 10 Q-6 0 -12 4 Q-20 -8 -38 -4 Q-30 2 -32 10 Q-40 10 -46 20 Q-32 18 -28 26 Q-20 20 -12 26 Q-8 20 0 34 Q8 20 12 26 Q20 20 28 26 Q32 18 46 20 Q40 10 32 10 Q30 2 38 -4 Q20 -8 12 4 Q6 0 0 10 Z"/>').join('') + '</svg>'
  };
  const deco = () => (DECO[TH] ? '<div class="sd-deco" aria-hidden="true">' + DECO[TH]() + '</div>' : '');

  // ---------------------------------------------------------------- local phone state
  let roleOpen = false, roleTimer = null, lastDeal;
  let picked = { key: null, val: null };
  function setRoleOpen(open) {
    roleOpen = open;
    document.querySelectorAll('.sd-secret').forEach((x) => x.classList.toggle('open', open));
    clearTimeout(roleTimer);
    if (open) roleTimer = setTimeout(() => setRoleOpen(false), 9000);
  }
  // Night: the Fascists' "Show my team" box (hides itself again after a few seconds).
  let teamOpen = false, teamTimer = null;
  function setTeamOpen(open) {
    teamOpen = open;
    document.querySelectorAll('.sd-nightteam').forEach((x) => x.classList.toggle('open', open));
    clearTimeout(teamTimer);
    if (open) teamTimer = setTimeout(() => setTeamOpen(false), 10000);
  }
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-sd-role]');
    if (r) { setRoleOpen(!roleOpen); return; }
    if (e.target.closest('[data-sd-team]')) { setTeamOpen(!teamOpen); return; }
    const b = e.target.closest('[data-sd-pick]');
    if (!b || b.disabled) return;
    const group = b.closest('[data-sd-group]');
    if (!group) return;
    const key = group.dataset.sdGroup;
    picked = { key, val: b.dataset.sdPick };
    group.querySelectorAll('[data-sd-pick]').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('[data-sd-go="' + key + '"]').forEach((go) => {
      go.disabled = false;
      go.dataset[go.dataset.sdField] = b.dataset.sdPick;
      if (b.dataset.sdLabel) go.textContent = b.dataset.sdLabel;
    });
  });
  const pickedFor = (key) => (picked.key === key ? picked.val : null);

  // ---------------------------------------------------------------- shared helpers
  const seatOf = (v, id) => v.seats.find((s) => s.id === id);
  const nm = (v, id) => { const s = seatOf(v, id); return s ? s.name : 'Someone'; };
  const nmE = (v, id) => '<b>' + esc(nm(v, id)) + '</b>';
  const roleName = (t, role) => (role === 'dictator' ? t.leaderName : role === 'liberal' ? t.liberal.member : t.fascist.member);
  const teamOf = (t, party) => (party === 'liberal' ? t.liberal : t.fascist);
  const fresh = (v, api) => !api.prev || api.prev.step !== v.step;
  const up = (s) => String(s).toUpperCase();

  function policyCard(t, type, cls) {
    if (!type) return '<div class="sd-policy back ' + (cls || '') + '"><div class="sd-policy-in"><span>' + esc(up(cp(t, 'policy'))) + '</span></div></div>';
    const team = teamOf(t, type);
    return '<div class="sd-policy ' + type + ' ' + (cls || '') + '"><div class="sd-policy-in">' + svg(type) + '</div><div class="sd-policy-label">' + esc(up(team.member)) + '</div></div>';
  }
  // Long vote words ("AFFIRMATIVE!") get a smaller size so they stay inside the card.
  function ballot(t, ja, cls, attrs) {
    const word = up(ja ? t.ja : t.nein);
    const len = word.length > 10 ? ' len-xl' : word.length > 7 ? ' len-l' : word.length > 5 ? ' len-m' : '';
    return '<div class="sd-ballot ' + (ja ? 'ja' : 'nein') + len + ' ' + (cls || '') + '"' + (attrs || '') + '><div class="sd-ballot-in"><span>' + esc(word) + '</span></div></div>';
  }
  function placard(t, kind, extra) {
    return '<span class="sd-placard ' + kind + ' ' + (extra || '') + '">' + esc(up(kind === 'pres' ? t.president : t.chancellor)) + '</span>';
  }
  function roleCard(t, role, cls) {
    const party = role === 'liberal' ? 'liberal' : 'fascist';
    return '<div class="sd-rolecard ' + role + ' ' + (cls || '') + '"><div class="sd-rc"><div class="sd-rc-top">' + esc(up(cp(t, 'role'))) + '</div>' +
      '<div class="sd-rc-art">' + svg(role) + '</div><div class="sd-rc-name">' + esc(up(roleName(t, role))) + '</div>' +
      '<div class="sd-rc-team">' + esc(teamOf(t, party).team) + '</div></div></div>';
  }
  function partyCard(t, party, cls) {
    return '<div class="sd-rolecard party ' + party + ' ' + (cls || '') + '"><div class="sd-rc"><div class="sd-rc-top">' + esc(up(cp(t, 'party'))) + '</div>' +
      '<div class="sd-rc-art">' + svg(party) + '</div><div class="sd-rc-name">' + esc(up(teamOf(t, party).member)) + '</div>' +
      '<div class="sd-rc-team">' + esc(teamOf(t, party).party) + '</div></div></div>';
  }
  function chancellorElected(v) {
    return ['legPres', 'legChan', 'veto', 'power'].includes(v.phase) ||
      (v.phase === 'pause' && v.pause && v.pause.kind !== 'vote') ||
      (v.phase === 'pause' && v.pause && v.pause.kind === 'vote' && v.pause.passed);
  }

  // ---------------------------------------------------------------- boards (TV + phones-only)
  function powerLabel(t, p) { return p ? t.powers[p].short : ''; }
  function boards(v, api, opts) {
    const t = v.theme;
    const prev = api.prev;
    const newLib = prev && prev.lib < v.lib ? v.lib - 1 : -1;
    const newFas = prev && prev.fas < v.fas ? v.fas - 1 : -1;
    let lib = '';
    for (let i = 0; i < v.libGoal; i++) {
      const filled = i < v.lib;
      lib += '<div class="sd-slot' + (filled ? ' filled' : '') + '">' +
        (filled ? policyCard(t, 'liberal', i === newLib ? 'sd-landed' : '') :
          (i === v.libGoal - 1 ? '<div class="sd-slot-mark win">' + svg('liberal') + '<small>' + esc(up(t.liberal.team)) + '<br>WIN</small></div>' : '')) + '</div>';
    }
    let fas = '';
    for (let i = 0; i < v.fasGoal; i++) {
      const filled = i < v.fas;
      const p = v.track[i];
      const zone = i >= v.zone;
      let mark = '';
      if (i === v.fasGoal - 1) mark = '<div class="sd-slot-mark win">' + svg('fascist') + '<small>' + esc(up(t.fascist.team)) + '<br>WIN</small></div>';
      else if (p) mark = '<div class="sd-slot-mark">' + svg(p) + '<small>' + esc(up(powerLabel(t, p))) + '</small></div>';
      fas += '<div class="sd-slot' + (filled ? ' filled' : '') + (zone ? ' zone' : '') + (i === 4 && v.vetoOn ? ' veto' : '') + '">' +
        (filled ? policyCard(t, 'fascist', i === newFas ? 'sd-landed' : '') : mark) +
        (i === 4 && v.vetoOn ? '<span class="sd-veto-tag">VETO</span>' : '') + '</div>';
    }
    const trackerTitle = cp(t, 'tracker');
    const tvTracker = '<div class="sd-tracker sd-tracker-tv" role="group" aria-label="' + esc(trackerTitle) + '">' +
      '<span class="sd-tracker-l">' + esc(up(trackerTitle)) + '</span>' +
      '<b class="sd-tracker-count">' + v.tracker + '<small> / 3</small></b>' +
      '<span class="sd-tracker-steps" aria-hidden="true">' + [1, 2, 3].map((i) =>
        '<span class="sd-tdot' + (v.tracker >= i ? ' on' : '') + (i === 3 ? ' chaos' : '') + '">' + i + '</span>'
      ).join('<span class="sd-tline"></span>') + '</span>' +
      '<span class="sd-tracker-r">' + esc(v.tracker === 2 ? 'Next rejection: the top card is played automatically' : 'At 3: the top card is played automatically') + '</span></div>';
    const tracker = !(opts && opts.compact) ? tvTracker : '<div class="sd-tracker"><span class="sd-tracker-l">' + esc(up(trackerTitle)) + '</span>' +
      [1, 2, 3].map((i) => '<span class="sd-tdot' + (v.tracker >= i ? ' on' : '') + (i === 3 ? ' chaos' : '') + '">' + (i === 3 ? '!' : '') + '</span>').join('<span class="sd-tline"></span>') +
      '<span class="sd-tracker-r">3 = ' + esc(lc(t, 'chaos')) + '</span></div>';
    const piles = (side) => side === 'draw'
      ? '<div class="sd-pile draw"><div class="sd-pile-stack">' + policyCard(t, null) + '</div><b>' + v.drawCount + '</b><small>DRAW</small></div>'
      : '<div class="sd-pile discard"><div class="sd-pile-stack">' + policyCard(t, null) + '</div><b>' + v.discardCount + '</b><small>DISCARD</small></div>';
    return '<div class="sd-boards' + (opts && opts.compact ? ' compact' : '') + '">' +
      '<div class="sd-board liberal"><div class="sd-board-title">' + svg('liberal') + '<span>' + esc(up(t.liberal.team)) + '</span></div><div class="sd-slots">' + lib + '</div></div>' +
      '<div class="sd-board fascist"><div class="sd-board-title">' + svg('fascist') + '<span>' + esc(up(t.fascist.team)) + '</span></div><div class="sd-slots">' + fas + '</div>' +
      '<div class="sd-zone-note">After ' + v.zone + ': ' + esc(t.Leader) + ' elected ' + esc(t.chancellor) + ' = ' + esc(t.fascist.team) + ' win</div></div>' +
      '<div class="sd-boardfoot">' + piles('draw') + tracker + piles('discard') + '</div></div>';
  }

  // ---------------------------------------------------------------- seats
  function seatHtml(v, s, i, opts) {
    const t = v.theme;
    const cls = ['sd-seat'];
    if (!s.alive) cls.push('dead');
    if (s.president) cls.push('is-pres');
    if (s.chancellor) cls.push('is-chan');
    if (opts.mine === s.id) cls.push('mine');
    let tag = '';
    if (s.president) tag += placard(t, 'pres');
    if (s.chancellor) tag += placard(t, 'chan', chancellorElected(v) ? '' : 'cand');
    if (!tag && s.termLimited) tag = '<span class="sd-tl">TERM LIMIT</span>';
    if (!tag && !s.alive) tag = '<span class="sd-tl dead">' + (s.left ? 'LEFT' : esc(up(cp(t, 'out')))) + '</span>';
    let badge = '';
    if (v.phase === 'roles') badge = s.ready ? '<span class="sd-badge ok">✓</span>' : '<span class="sd-badge wait">…</span>';
    if (v.phase === 'vote' && s.alive) badge = s.voted ? '<span class="sd-badge ok">✓</span>' : '<span class="sd-badge wait">…</span>';
    let card = '';
    if (s.vote !== undefined && s.vote !== null) card = ballot(t, s.vote, 'sd-seat-vote' + (opts.anim ? ' sd-flip' : ''), opts.anim ? ' style="animation-delay:' + (0.15 + i * 0.11).toFixed(2) + 's"' : '');
    let role = '';
    if (s.role) role = '<div class="sd-seat-role ' + s.role + '">' + svg(s.role) + '<span>' + esc(up(roleName(t, s.role))) + '</span></div>';
    else if (s.party && !s.alive) role = '<div class="sd-seat-role ' + s.party + '">' + svg(s.party) + '<span>' + esc(up(teamOf(t, s.party).member)) + '</span></div>';
    return '<div class="' + cls.join(' ') + '"><div class="sd-seat-av">' + PG.avatar(s) + (s.alive ? '' : '<span class="sd-x"></span>') + badge +
      (s.investigated && s.alive ? '<span class="sd-inv" title="Investigated">' + svg('investigate') + '</span>' : '') + card + '</div>' +
      '<div class="sd-seat-name">' + esc(s.name) + '</div>' + role + '<div class="sd-seat-tag">' + tag + '</div></div>';
  }
  function seatsRow(v, api, opts) {
    const anim = v.phase === 'pause' && v.pause && v.pause.kind === 'vote' && fresh(v, api);
    return '<div class="sd-seats n' + v.seats.length + (opts && opts.cls ? ' ' + opts.cls : '') + '">' +
      v.seats.map((s, i) => seatHtml(v, s, i, { anim, mine: opts && opts.mine })).join('') + '</div>';
  }

  // ---------------------------------------------------------------- history
  function historyHtml(v, limit) {
    const t = v.theme;
    const items = v.history.slice(-(limit || 8));
    if (!items.length) return '<div class="sd-hist-empty">' + (plainTheme(t) ? 'No governments yet' : 'No votes yet') + '</div>';
    return items.map((h) => {
      if (h.chaos) return '<div class="sd-hist chaos"><span class="sd-hist-chaos">' + esc(up(cp(t, 'chaos'))) + '</span><span class="sd-hist-pol ' + h.policy + '"></span></div>';
      const p = seatOf(v, h.president), c = seatOf(v, h.chancellor);
      return '<div class="sd-hist' + (h.passed ? '' : ' failed') + '">' + PG.avatar(p) + '<span class="sd-hist-arrow">›</span>' + PG.avatar(c) +
        '<span class="sd-hist-res">' + (h.passed ? (h.veto ? 'VETO' : h.policy ? '' : '…') : esc(up(t.nein))) + '</span>' +
        (h.policy ? '<span class="sd-hist-pol ' + h.policy + '"></span>' : '') + '</div>';
    }).join('');
  }

  // ---------------------------------------------------------------- the stage (what is happening now)
  function govPair(v, opts) {
    const t = v.theme;
    const p = seatOf(v, v.president), c = v.chancellor ? seatOf(v, v.chancellor) : null;
    const big = (s, kind, cand) => '<div class="sd-gov-one">' + (s ? PG.avatar(s, { cls: 'sd-gov-av' }) : '<span class="sd-gov-empty">?</span>') +
      '<div class="sd-gov-name">' + (s ? esc(s.name) : '&nbsp;') + '</div>' + placard(t, kind, cand ? 'cand' : '') + '</div>';
    return '<div class="sd-gov">' + big(p, 'pres') + '<div class="sd-gov-plus">+</div>' + big(c, 'chan', opts && opts.cand) + '</div>';
  }
  function nightScript(t, knows) {
    const who = esc(t.fascist.team) + (knows ? ' and ' + esc(t.leader) : '');
    return ['Everyone, close your eyes and keep them closed.',
      who + ', open your eyes and look at your phone to see your team.' + (knows ? '' : ' ' + esc(t.Leader) + ' keeps their eyes closed.'),
      who + ', close your eyes. Put your phones face down.',
      'Everyone, open your eyes.'];
  }
  function stageFor(v, api) {
    const t = v.theme;
    const P = nmE(v, v.president), C = v.chancellor ? nmE(v, v.chancellor) : '';
    const s = { kicker: '', head: '', sub: '', body: '', tone: '' };
    switch (v.phase) {
      case 'night': {
        s.kicker = esc(up(cp(t, 'night'))); s.head = 'Close your eyes'; s.tone = 'night';
        s.sub = 'One person reads this out loud, slowly:';
        s.body = '<ol class="sd-script">' + nightScript(t, v.knowsRule).map((x) => '<li>' + x + '</li>').join('') + '</ol>' +
          '<div class="sd-nightfoot">' + (v.timerEnds ? '<span class="sd-nightclock">Morning in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span></span>' : '') +
          (api && api.isController ? '<button class="btn btn-primary sd-wake" data-act="wake">Wake up everyone</button>' : '') + '</div>';
        break;
      }
      case 'roles':
        s.kicker = esc(up(cp(t, 'secret'))); s.head = 'Check your secret role';
        s.sub = 'Tap the card on your phone. Keep it hidden from everyone.';
        s.body = '<div class="sd-envelopes"><div class="sd-env"></div><div class="sd-env"></div><div class="sd-env"></div></div><div class="sd-count">' + v.readyCount + ' / ' + v.voterCount + ' ready</div>';
        break;
      case 'nominate':
        s.kicker = esc(up(cp(t, 'round'))) + ' ' + (v.history.length + 1); s.head = P + ' is choosing a ' + esc(t.chancellor);
        s.sub = 'The ' + esc(t.president) + ' nominates one player. Then everyone votes.';
        s.body = govPair(v, { cand: true });
        break;
      case 'discuss':
        s.kicker = 'NOMINATION'; s.head = 'Discuss!';
        s.sub = P + ' nominated ' + C + ' for ' + esc(t.chancellor) + '. Voting opens in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span>';
        s.body = govPair(v, { cand: true });
        break;
      case 'vote':
        s.kicker = plainTheme(t) ? 'ELECTION' : 'VOTE NOW'; s.head = 'Vote!'; s.tone = 'vote';
        s.sub = 'Should ' + P + ' and ' + C + ' form a ' + esc(t.government) + '? Vote on your phone.';
        s.body = govPair(v, { cand: true }) + '<div class="sd-count">' + v.votedCount + ' / ' + v.voterCount + ' voted</div>';
        break;
      case 'legPres':
        s.kicker = esc(up(cp(t, 'session'))); s.head = 'The ' + esc(t.president) + ' is choosing';
        s.sub = P + ' draws 3 ' + esc(pol(t, 3)) + ' and secretly discards 1. No talking!';
        s.body = '<div class="sd-hand3"><div class="sd-hc">' + policyCard(t, null) + '</div><div class="sd-hc">' + policyCard(t, null) + '</div><div class="sd-hc">' + policyCard(t, null) + '</div></div>';
        break;
      case 'legChan':
        s.kicker = esc(up(cp(t, 'session'))); s.head = 'The ' + esc(t.chancellor) + ' is choosing';
        s.sub = C + ' enacts 1 of the 2 ' + esc(pol(t, 2)) + '.' + (v.vetoRefused ? ' The veto was refused.' : v.vetoUnlocked ? ' Veto is unlocked.' : '');
        s.body = '<div class="sd-hand2"><div class="sd-hc">' + policyCard(t, null) + '</div><div class="sd-hc">' + policyCard(t, null) + '</div></div>';
        break;
      case 'veto':
        s.kicker = 'VETO PROPOSED'; s.head = 'Veto?'; s.tone = 'veto';
        s.sub = C + ' wants to throw out both ' + esc(pol(t, 2)) + '. Does ' + P + ' agree?';
        s.body = '<div class="sd-bigico veto">' + svg('veto') + '</div>';
        break;
      case 'power': {
        const pw = t.powers[v.power.type];
        s.kicker = esc(up(t.president + "'s power")); s.head = esc(pw.name); s.tone = 'power';
        if (v.power.type === 'investigate') s.sub = v.power.target ? P + (plainTheme(t) ? ' investigated ' : ' checked ') + nmE(v, v.power.target) + '. Only the ' + esc(t.president) + (plainTheme(t) ? ' saw their party.' : ' saw their side.') : P + ' is choosing who to ' + (plainTheme(t) ? 'investigate' : 'check') + '.';
        else if (v.power.type === 'peek') s.sub = P + ' is secretly looking at the top 3 ' + esc(pol(t, 3)) + '.';
        else if (v.power.type === 'special') s.sub = P + ' is choosing the next ' + esc(t.president) + '.';
        else s.sub = P + ' is choosing a player. ' + esc(pw.desc);
        s.body = '<div class="sd-bigico ' + v.power.type + '">' + svg(v.power.type) + '</div>';
        break;
      }
      case 'pause': {
        const p = v.pause;
        if (p.kind === 'vote') {
          s.kicker = 'THE VOTES ARE IN'; s.tone = p.passed ? 'yes' : 'no';
          s.head = '<span class="sd-stamp ' + (p.passed ? 'yes' : 'no') + '">' + esc(up(cp(t, p.passed ? 'elected' : 'rejected'))) + '</span>';
          s.sub = esc(t.ja) + ' ' + p.ja + ' · ' + esc(t.nein) + ' ' + p.nein + (p.passed ? '. ' + P + ' and ' + C + ' take office.' : '. The ' + esc(lc(t, 'tracker')) + ' moves.');
          s.body = v.showVotes ? govPair(v, { cand: !p.passed }) : '<div class="sd-tally">' + ballot(t, true) + '<b>' + p.ja + '</b>' + ballot(t, false) + '<b>' + p.nein + '</b></div>';
        } else if (p.kind === 'enact') {
          const team = teamOf(t, p.policy);
          s.kicker = p.chaos ? esc(up(cp(t, 'chaos'))) + '! THREE FAILED VOTES' : esc(up(cp(t, 'law')));
          s.head = esc(team.policy) + ' enacted'; s.tone = p.policy;
          s.sub = p.chaos ? 'The top ' + esc(pol(t, 1)) + ' was enacted. Term limits are reset.' : 'The ' + esc(t.chancellor) + (plainTheme(t) ? ' signed it into law.' : ' played it.');
          s.body = '<div class="sd-slam">' + policyCard(t, p.policy, 'big') + '</div>';
        } else if (p.kind === 'veto') {
          s.kicker = 'VETO'; s.head = 'Both ' + esc(pol(t, 2)) + ' thrown out'; s.tone = 'veto';
          s.sub = 'The ' + esc(lc(t, 'tracker')) + ' moves.';
          s.body = '<div class="sd-bigico veto">' + svg('veto') + '</div>';
        } else if (p.kind === 'execute') {
          const vic = seatOf(v, p.target);
          s.kicker = esc(up(t.powers.execute.name)); s.head = nmE(v, p.target) + ' was ' + esc(cp(t, 'executed')); s.tone = 'execute';
          s.sub = p.leader ? 'They were ' + esc(t.leader) + '!' : p.party ? 'They were a member of the ' + esc(teamOf(t, p.party).party) + '.' : 'They were not ' + esc(t.leader) + '.';
          s.body = '<div class="sd-victim">' + PG.avatar(vic, { cls: 'sd-gov-av' }) + '<span class="sd-x big"></span></div>';
        }
        break;
      }
      default: break;
    }
    return s;
  }

  // ---------------------------------------------------------------- TV
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  function overTv(v, api) {
    const t = v.theme;
    const team = teamOf(t, v.winner);
    const seats = v.seats.map((s) => '<div class="sd-end-seat ' + s.role + (s.alive ? '' : ' dead') + '">' + roleCard(t, s.role, 'mini') +
      '<div class="sd-end-who">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span></div></div>').join('');
    return '<div class="sd-over ' + v.winner + '"><div class="sd-over-rays"></div><div class="sd-over-in">' +
      '<div class="sd-over-kicker">' + esc(up(t.name)) + '</div>' +
      '<div class="sd-over-title">' + svg(v.winner) + '<span>' + esc(up(team.team)) + ' WIN</span></div>' +
      '<p class="sd-over-why">' + esc(v.winReason) + '</p>' +
      '<div class="sd-end-seats">' + seats + '</div>' +
      statsHtml(v) +
      '<div class="sd-over-hist"><div class="sd-over-hist-k">' + esc(up(cp(t, 'history'))) + '</div><div class="sd-hists over" style="flex-wrap:wrap;justify-content:center;overflow:visible;max-width:1500px">' + historyHtml(v, 99) + '</div></div>' +
      (api.isController ? '<div class="sd-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  // TV sound: compare the last view with this one. Never on the first render, at most two per update.
  // The shell re-renders the same view on room updates, so each view object plays once.
  let soundedView = null;
  // Each theme has its own sounds (public/audio/sfx/sd-<theme>-<event>.mp3). The classic theme keeps the shared ones.
  const SND = { policy: 'law', bad: 'bad', sting: 'power', reveal: 'reveal', vote: 'vote', phase: 'phase' };
  const sound = (n) => (TH !== 'hitler' && SND[n] ? 'sd-' + TH + '-' + SND[n] : n === 'phase' ? 'flip' : n);
  function tvSounds(v, api) {
    const p = api.prev;
    if (v === soundedView) return;
    soundedView = v;
    if (!p || v.phase === 'over' || p.phase === 'over') return; // the shell plays 'win' at the end
    const out = [];
    const add = (n) => { if (out.length < 2 && !out.includes(n)) out.push(n); };
    const newPause = (kind) => v.phase === 'pause' && v.pause && v.pause.kind === kind && !(p.pause && p.pause.id === v.pause.id);
    const deadNow = v.seats.filter((s) => !s.alive).length, deadBefore = p.seats.filter((s) => !s.alive).length;
    if (newPause('vote')) add('reveal');
    if (newPause('enact') && v.pause.chaos) add('bad'); // chaos: the tracker ran out
    if (v.lib > p.lib || v.fas > p.fas) add('policy');
    if (newPause('execute') && deadNow > deadBefore) add('sting');
    if (v.phase === 'power' && p.phase !== 'power') add('sting');
    if (v.tracker > p.tracker) add('bad');
    if (v.phase === 'vote' && p.phase === 'vote' && v.votedCount > p.votedCount) add('vote');
    if (!out.length && v.phase !== p.phase) add('phase'); // quietPhases: the game picks its own phase sounds
    out.forEach((n) => api.sfx(sound(n)));
  }
  function tv(el, v, api) {
    TH = v.themeId || 'hitler';
    const t = v.theme;
    tvSounds(v, api);
    if (v.phase === 'over') {
      api.render(el, '<div class="sd-tv sd-skin-themed th-' + TH + ' phase-over">' + overTv(v, api) + '</div>');
      return;
    }
    const st = stageFor(v, api);
    const isFresh = fresh(v, api);
    const last = v.log.length ? v.log[v.log.length - 1] : '';
    const ctrl = api.isController && v.phase !== 'night'
      ? '<div class="sd-ctrl">' + (v.phase === 'pause' ? '<button class="btn btn-ghost btn-sm" data-act="advance">Continue ›</button>'
        : '<button class="btn btn-ghost btn-sm" data-act="forceSkip" data-confirm="' + esc(skipAsk(v)) + '">Skip step</button>') + '</div>' : '';
    api.render(el, '<div class="sd-tv sd-skin-themed th-' + TH + ' phase-' + v.phase + '">' + deco() +
      '<header class="sd-top"><div class="sd-logo"><span>' + esc(up(t.name)) + '</span></div>' +
      '<div class="sd-hists">' + historyHtml(v, 6) + '</div></header>' +
      '<main class="sd-main">' + boards(v, api) +
      '<section class="sd-stage tone-' + st.tone + (isFresh ? ' sd-in' : '') + '">' +
      '<div class="sd-kicker">' + st.kicker + '</div><div class="sd-head">' + st.head + '</div>' +
      '<div class="sd-sub">' + st.sub + '</div><div class="sd-body">' + st.body + '</div>' +
      '<div class="sd-lastlog">' + esc(last) + '</div>' + ctrl + '</section></main>' +
      seatsRow(v, api) + '</div>');
  }

  // ---------------------------------------------------------------- phone
  function secretPanel(v, dock) {
    const t = v.theme, me = v.me;
    let knows = '';
    if (me.opensEyes && !me.knows.length && v.nightOn && v.phase === 'roles') knows = 'You will see your team during the night, when everyone else has their eyes closed. Win by ' + (me.role === 'fascist' ? 'helping ' + esc(t.leader) + ' stay hidden.' : 'getting elected ' + esc(t.chancellor) + ' after ' + v.zone + ' ' + esc(t.fascist.policies) + '.');
    else if (me.role === 'liberal') knows = 'Find and stop the ' + esc(t.fascist.team) + '. Trust carefully.';
    else if (me.role === 'fascist') knows = 'Your team: ' + me.knows.map((k) => nmE(v, k.id) + (k.role === 'dictator' ? ' <em class="sd-k dictator">' + esc(t.leaderName) + '</em>' : ' <em class="sd-k fascist">' + esc(t.fascist.member) + '</em>')).join(', ') + '. Help ' + esc(t.leader) + ' stay hidden.';
    else if (me.knows.length) knows = 'Your ' + esc(t.fascist.team) + ': ' + me.knows.map((k) => nmE(v, k.id)).join(', ') + '. Get elected ' + esc(t.chancellor) + '.';
    else knows = 'You do not know who the ' + esc(t.fascist.team) + ' are, but they know you. Get elected ' + esc(t.chancellor) + '.';
    const intel = me.intel.length ? '<div class="sd-intel"><b>' + (plainTheme(t) ? 'Your investigations' : 'What you found') + '</b>' + me.intel.map((x) => '<div>' + nmE(v, x.target) + ' is <em class="sd-k ' + x.party + '">' + esc(teamOf(t, x.party).party) + '</em></div>').join('') + '</div>' : '';
    return '<div class="sd-secret' + (dock ? ' dock' : ' big') + (roleOpen ? ' open' : '') + '">' +
      '<button class="sd-secret-cover" data-sd-role><span class="sd-seal">' + esc(up(cp(t, 'secret'))) + '</span><span class="sd-secret-cta">' + (dock ? 'Your secret role' : 'Tap to see your secret role') + '</span>' +
      (dock ? '<span class="sd-secret-tap">TAP</span>' : '<span class="sd-secret-hint">Make sure nobody is looking</span>') + '</button>' +
      '<div class="sd-secret-body" data-sd-role><div class="sd-cards">' + roleCard(t, me.role) + partyCard(t, me.party) + '</div>' +
      '<p class="sd-knows">' + knows + '</p>' + intel + '<div class="sd-secret-hide">Tap to hide</div></div></div>';
  }
  function banner(kicker, head, tone) {
    return '<div class="sd-ph-banner ' + (tone || '') + '"><div class="sd-ph-kicker">' + kicker + '</div><div class="sd-ph-head">' + head + '</div></div>';
  }
  function playerPicker(v, ids, all, key, act, field, verb) {
    const label = typeof verb === 'function' ? verb : (name) => verb + ' ' + name;
    const sel = pickedFor(key);
    const list = all.map((s) => {
      const ok = ids.includes(s.id);
      let why = '';
      if (!ok) why = !s.alive ? (s.left ? 'Left' : cp(v.theme, 'out')) : s.president ? v.theme.president : s.termLimited ? 'Term limited' : 'Already checked';
      return '<button class="sd-pp' + (sel === s.id ? ' on' : '') + '"' + (ok ? ' data-sd-pick="' + s.id + '" data-sd-label="' + esc(label(s.name)) + '"' : ' disabled') + '>' +
        PG.avatar(s) + '<span class="sd-pp-name">' + esc(s.name) + '</span>' + (why ? '<small>' + esc(why) + '</small>' : '') + '</button>';
    }).join('');
    const selSeat = sel ? seatOf(v, sel) : null;
    if (selSeat && !ids.includes(selSeat.id)) return playerPicker(v, ids, all, key + 'x', act, field, verb);
    // 7+ choices (9-10 players) go to three short columns so the confirm button stays above the role bar
    return '<div class="sd-picker' + (all.length > 6 ? ' many' : '') + '" data-sd-group="' + key + '">' + list + '</div>' +
      '<button class="btn btn-primary btn-big btn-block sd-go" data-sd-go="' + key + '" data-sd-field="' + field + '" data-act="' + act + '"' +
      (selSeat ? ' data-' + field + '="' + selSeat.id + '"' : ' disabled') + '>' + esc(selSeat ? label(selSeat.name) : 'Pick a player') + '</button>';
  }
  function cardPicker(v, cards, key, act, verb, help) {
    const t = v.theme;
    const sel = pickedFor(key);
    return '<div class="sd-cardpick n' + cards.length + '" data-sd-group="' + key + '">' + cards.map((c, i) =>
      '<button class="sd-cp' + (String(sel) === String(i) ? ' on' : '') + '" data-sd-pick="' + i + '" data-sd-label="' + esc(verb + ' this ' + (plainTheme(t) ? teamOf(t, c).member + ' policy' : teamOf(t, c).policy)) + '">' + policyCard(t, c) + '</button>').join('') + '</div>' +
      '<p class="sd-help">' + help + '</p>' +
      '<button class="btn btn-primary btn-big btn-block sd-go" data-sd-go="' + key + '" data-sd-field="index" data-act="' + act + '"' +
      (sel !== null ? ' data-index="' + sel + '"' : ' disabled') + '>' + (sel !== null && cards[sel] ? esc(verb + ' this ' + (plainTheme(t) ? teamOf(t, cards[sel]).member + ' policy' : teamOf(t, cards[sel]).policy)) : 'Tap a card') + '</button>';
  }
  function govStrip(v) {
    const t = v.theme;
    if (!v.president || v.phase === 'roles') return '';
    const p = seatOf(v, v.president), c = v.chancellor ? seatOf(v, v.chancellor) : null;
    return '<div class="sd-govstrip"><div class="sd-office-pres">' + PG.avatar(p) + '<span><small>' + esc(up(t.president)) + '</small>' + esc(p.name) + '</span></div>' +
      '<div class="' + (c ? chancellorElected(v) ? 'sd-office-chan' : 'sd-office-nominee' : '') + '">' + (c ? PG.avatar(c) : '<span class="sd-gov-empty sm">?</span>') + '<span><small>' + (c && !chancellorElected(v) ? 'NOMINEE' : esc(up(t.chancellor))) + '</small>' + (c ? esc(c.name) : '...') + '</span></div></div>';
  }
  function miniTracks(v) {
    const t = v.theme;
    const pips = (n, goal, cls) => Array.from({ length: goal }, (_, i) => '<span class="sd-pip ' + cls + (i < n ? ' on' : '') + '"></span>').join('');
    return '<div class="sd-mini"><div class="sd-mini-row"><span class="sd-mini-l liberal">' + svg('liberal') + v.lib + '/' + v.libGoal + '</span>' + pips(v.lib, v.libGoal, 'liberal') + '</div>' +
      '<div class="sd-mini-row"><span class="sd-mini-l fascist">' + svg('fascist') + v.fas + '/' + v.fasGoal + '</span>' + pips(v.fas, v.fasGoal, 'fascist') + '</div>' +
      '<div class="sd-mini-meta">' + (plainTheme(t) ? 'Tracker' : esc(cp(t, 'tracker'))) + ' <b>' + v.tracker + '/3</b> · Draw <b>' + v.drawCount + '</b> · Discard <b>' + v.discardCount + '</b></div></div>';
  }
  function voteResults(v, full) {
    const t = v.theme;
    const lv = v.lastVote;
    if (!lv) return '';
    const list = lv.votes && full ? '<div class="sd-vlist">' + lv.votes.map((x) => { const s = seatOf(v, x.id); return '<div class="sd-vrow">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span>' + ballot(t, x.ja, 'xs') + '</div>'; }).join('') + '</div>' : '';
    return '<div class="sd-vresult ' + (lv.passed ? 'yes' : 'no') + '"><div class="sd-stamp sm ' + (lv.passed ? 'yes' : 'no') + '">' + esc(up(cp(t, lv.passed ? 'elected' : 'rejected'))) + '</div>' +
      '<div class="sd-vtally">' + esc(t.ja) + ' <b>' + lv.ja + '</b> · ' + esc(t.nein) + ' <b>' + lv.nein + '</b></div>' + list + '</div>';
  }

  function phoneAction(v, api) {
    const t = v.theme, me = v.me;
    const P = nmE(v, v.president), C = v.chancellor ? nmE(v, v.chancellor) : '';
    const key = v.phase + ':' + v.step;
    const wait = (txt) => '<div class="wait-note">' + txt + '<span class="dots"></span></div>';
    const alive = me && me.alive;
    switch (v.phase) {
      case 'roles':
        if (!me) return banner(esc(up(cp(t, 'secret'))), 'Players are checking their roles') + wait(v.readyCount + ' of ' + v.voterCount + ' ready');
        return banner(esc(up(cp(t, 'secret'))), 'Your secret role') + secretPanel(v, false) +
          (me.ready ? wait('Waiting for everyone (' + v.readyCount + '/' + v.voterCount + ')') : '<button class="btn btn-primary btn-big btn-block" data-act="ready">I\'ve seen my role</button>');
      case 'night': {
        // Everyone sees the same dark screen. Only a player who opens their eyes gets the team button.
        const wake = api.isHost ? '<button class="btn btn-ghost btn-block sd-wakebtn" data-act="wake">Wake up everyone</button>' : '';
        const clock = v.timerEnds ? '<div class="sd-night-clock">Morning in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span></div>' : '';
        const script = api.isHost && api.mode === 'phones' ? '<ol class="sd-script ph">' + nightScript(t, v.knowsRule).map((x) => '<li>' + x + '</li>').join('') + '</ol>' : '';
        // Every phone shows the same text and the same button, so a glance at a neighbour's phone gives nothing away.
        // Only a player who opens their eyes sees names inside it.
        let inner = '<div class="sd-nt-row">Keep your eyes closed.</div>';
        if (me && me.opensEyes && me.alive) {
          inner = me.knows.map((k) => '<div class="sd-nt-row">' + PG.avatar(seatOf(v, k.id)) + '<span>' + esc(nm(v, k.id)) + '</span><em class="sd-k ' + k.role + '">' + svg(k.role) + esc(roleName(t, k.role)) + '</em></div>').join('') || '<div class="sd-nt-row">Nobody else</div>';
        }
        const team = me && me.alive ? '<div class="sd-nightteam' + (teamOpen ? ' open' : '') + '"><button class="btn btn-big btn-block sd-teambtn" data-sd-team>Show my team</button>' +
          '<div class="sd-nt-body" data-sd-team>' + inner + '<div class="sd-secret-hide">Tap to hide. Then close your eyes.</div></div></div>' : '';
        return '<div class="sd-night"><div class="sd-night-moon"></div><div class="sd-night-t">Eyes closed</div>' +
          '<p class="sd-night-p">Keep your phone to yourself. When you are told to open your eyes, tap Show my team.</p>' + clock + team + '</div>' + script + wake;
      }
      case 'nominate':
        if (me && me.isPres) return banner('YOU ARE THE ' + esc(up(t.president)), 'Nominate a ' + esc(t.chancellor), 'gold') +
          playerPicker(v, v.eligible, v.seats.filter((s) => s.id !== me.id), key, 'nominate', 'target', 'Nominate');
        return banner(esc(up(cp(t, 'round'))) + ' ' + (v.history.length + 1), P + ' is choosing a ' + esc(t.chancellor)) + govStrip(v) + wait('Talk it over while you wait');
      case 'discuss':
        return banner('DISCUSS', P + ' nominated ' + C) + govStrip(v) +
          '<div class="sd-ph-timer">Voting opens in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span></div>' +
          ((me && me.isPres) || api.isHost ? '<button class="btn btn-primary btn-block" data-act="startVote">Start the vote now</button>' : '');
      case 'vote':
        if (!alive) return banner('VOTE', 'Everyone is voting') + govStrip(v) + wait(v.votedCount + ' of ' + v.voterCount + ' voted');
        return banner('VOTE', 'Should ' + P + ' and ' + C + ' lead?', 'vote') + govStrip(v) +
          '<div class="sd-ballots">' + ballot(t, true, 'big' + (me.vote === true ? ' on' : me.vote === false ? ' off' : ''), ' data-act="vote" data-ja="1" role="button"') +
          ballot(t, false, 'big' + (me.vote === false ? ' on' : me.vote === true ? ' off' : ''), ' data-act="vote" data-ja="0" role="button"') + '</div>' +
          '<p class="sd-help center">' + (me.vote === null ? 'Your vote is secret until everyone has voted.' : 'You voted ' + esc(me.vote ? t.ja : t.nein) + ' You can change it until the last vote is in. (' + v.votedCount + '/' + v.voterCount + ')') + '</p>';
      case 'legPres':
        if (me && me.isPres && me.hand) return banner(esc(up(cp(t, 'session'))), 'Discard one ' + esc(pol(t, 1)), 'gold') +
          cardPicker(v, me.hand, key, 'discard', 'Discard', 'The other 2 go to ' + C + '. No talking!');
        return banner(esc(up(cp(t, 'session'))), P + ' is choosing ' + esc(pol(t, 2))) + govStrip(v) + wait(plainTheme(t) ? 'No talking during the session' : 'No talking right now');
      case 'legChan':
        if (me && me.isChan && me.hand) return banner(esc(up(cp(t, 'session'))), 'Enact one ' + esc(pol(t, 1)), 'gold') +
          cardPicker(v, me.hand, key, 'enact', 'Enact', 'The other one is discarded.' + (v.vetoRefused ? ' The ' + esc(t.president) + ' refused your veto.' : '')) +
          (me.canVeto ? '<button class="btn btn-red btn-block sd-vetobtn" data-act="proposeVeto" data-confirm="Propose a veto? If the ' + esc(t.president) + ' agrees, both ' + esc(pol(t, 2)) + ' are discarded.">Propose a veto</button>' : '');
        if (me && me.isPres) return banner(esc(up(cp(t, 'session'))), 'You passed 2 ' + esc(pol(t, 2)) + ' to ' + C) + govStrip(v) + wait('Waiting for the ' + esc(t.chancellor));
        return banner(esc(up(cp(t, 'session'))), C + ' is choosing ' + esc(aPol(t))) + govStrip(v) + wait(plainTheme(t) ? 'No talking during the session' : 'No talking right now');
      case 'veto':
        if (me && me.isPres) return banner('VETO PROPOSED', C + ' wants to veto', 'red') +
          '<div class="sd-cardpick n2 static">' + (me.hand || []).map((c) => '<div class="sd-cp">' + policyCard(t, c) + '</div>').join('') + '</div>' +
          '<p class="sd-help center">Agree and both ' + esc(pol(t, 2)) + ' are discarded. The ' + esc(lc(t, 'tracker')) + ' moves.</p>' +
          '<div class="row"><button class="btn btn-green btn-big grow" data-act="vetoReply" data-accept="1">Agree</button><button class="btn btn-red btn-big grow" data-act="vetoReply" data-accept="0">Refuse</button></div>';
        return banner('VETO PROPOSED', C + ' asked ' + P + ' for a veto') + govStrip(v) + wait('Waiting for the ' + esc(t.president));
      case 'power': {
        const pw = t.powers[v.power.type];
        if (me && me.isPres) {
          const others = v.seats.filter((s) => s.id !== me.id);
          if (v.power.type === 'investigate') {
            if (me.result) return banner(esc(up(pw.name)), nmE(v, me.result.target) + ' is…', 'gold') +
              '<div class="sd-result">' + partyCard(t, me.result.party) + '</div><p class="sd-help center">Only you saw this. You may tell the truth, or not.</p>' +
              '<button class="btn btn-primary btn-big btn-block" data-act="powerDone">Done</button>';
            return banner(esc(up(pw.name)), 'Who do you want to check?', 'gold') +
              '<p class="sd-help">You will see their ' + esc(cp(t, 'party').toLowerCase()) + ' card. Each player can be checked once.</p>' + playerPicker(v, v.powerTargets, others, key, 'investigate', 'target', cp(t, 'check'));
          }
          if (v.power.type === 'peek') return banner(esc(up(pw.name)), 'The next 3 ' + esc(pol(t, 3)), 'gold') +
            '<div class="sd-cardpick n3 static">' + (me.peek || []).map((c) => '<div class="sd-cp">' + policyCard(t, c) + '</div>').join('') + '</div>' +
            '<p class="sd-help center">Top of the deck on the left. Only you see this.</p><button class="btn btn-primary btn-big btn-block" data-act="powerDone">Done</button>';
          if (v.power.type === 'special') return banner(esc(up(pw.name)), 'Pick the next ' + esc(t.president), 'gold') +
            '<p class="sd-help">After their turn, the order goes back to normal.</p>' + playerPicker(v, v.powerTargets, others, key, 'special', 'target', (name) => 'Make ' + name + ' ' + t.president);
          return banner(esc(up(pw.name)), 'Choose a player', 'red') +
            '<p class="sd-help">' + esc(pw.desc) + ' If they are ' + esc(t.leader) + ', the ' + esc(t.liberal.team) + ' win.</p>' + playerPicker(v, v.powerTargets, others, key, 'execute', 'target', cp(t, 'kill'));
        }
        if (v.power.type === 'investigate' && v.power.target) return banner(esc(up(pw.name)), P + (plainTheme(t) ? ' investigated ' : ' checked ') + nmE(v, v.power.target)) + wait('Waiting for the ' + esc(t.president));
        return banner(esc(up(t.president + "'s power")), esc(pw.name)) + '<p class="sd-help center">' + esc(pw.desc) + '</p>' + wait(nm(v, v.president) + ' is deciding');
      }
      case 'pause': {
        const p = v.pause;
        const skip = api.isHost ? '<p class="center"><button class="link-btn" data-act="advance">Continue ›</button></p>' : '';
        if (p.kind === 'vote') return banner(esc(up(cp(t, p.passed ? 'elected' : 'rejected'))), p.passed ? P + ' and ' + C + ' are in' : 'The vote failed', p.passed ? 'green' : 'red') + voteResults(v, api.mode === 'phones') + skip;
        if (p.kind === 'enact') return banner(esc(up(cp(t, p.chaos ? 'chaos' : 'law'))) + (p.chaos ? '!' : ''), esc(teamOf(t, p.policy).policy) + ' enacted', p.policy) + '<div class="sd-slam ph">' + policyCard(t, p.policy, 'big') + '</div>' + skip;
        if (p.kind === 'veto') return banner('VETO', 'Both ' + esc(pol(t, 2)) + ' were thrown out', 'red') + skip;
        if (p.kind === 'execute') {
          const meDead = me && me.id === p.target;
          return banner(esc(up(t.powers.execute.name)), (meDead ? 'You were ' : nmE(v, p.target) + ' was ') + esc(cp(t, 'executed')), 'red') +
            '<p class="sd-help center">' + (p.leader ? 'They were ' + esc(t.leader) + '!' : p.party ? 'They were in the ' + esc(teamOf(t, p.party).party) + '.' : 'They were not ' + esc(t.leader) + '.') + '</p>' + skip;
        }
        return skip;
      }
      default: return '';
    }
  }
  function phoneOver(v, api) {
    const t = v.theme, me = v.me;
    const team = teamOf(t, v.winner);
    const won = me && me.party === v.winner;
    return '<div class="sd-ph-over ' + v.winner + '"><div class="sd-ph-over-art">' + svg(v.winner) + '</div><div class="sd-ph-over-t">' + esc(up(team.team)) + ' WIN</div>' +
      '<p>' + esc(v.winReason) + '</p>' + (me ? '<div class="sd-you ' + (won ? 'won' : 'lost') + '">' + (won ? 'Your team won!' : 'Your team lost') + '</div>' : '') + '</div>' + statsHtml(v) +
      '<div class="sd-section">' + esc(cp(t, 'history')) + '</div><div class="sd-hists ph">' + historyHtml(v, 99) + '</div>' +
      (api.isHost ? '<div class="row" style="margin:14px 0"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
      '<div class="sd-section">Everyone\'s roles</div><div class="sd-endlist">' + v.seats.map((s) => '<div class="sd-endrow ' + s.role + '">' + PG.avatar(s) + '<span>' + esc(s.name) + (me && s.id === me.id ? ' (you)' : '') + '</span>' +
        '<em class="sd-k ' + s.role + '">' + svg(s.role) + esc(roleName(t, s.role)) + '</em></div>').join('') + '</div>';
  }
  function phone(el, v, api) {
    TH = v.themeId || 'hitler';
    const t = v.theme, me = v.me;
    // A peek belongs to its deal. Close it even when the new card has the same role.
    const deal = me ? me.dealId + ':' + me.id : null;
    if (deal !== lastDeal) {
      lastDeal = deal;
      if (roleOpen) setRoleOpen(false);
      if (teamOpen) setTeamOpen(false);
    }
    const alive = me && me.alive;
    if (v.phase === 'over') { api.render(el, '<div class="sd-ph th-' + TH + '">' + phoneOver(v, api) + '</div>'); return; }
    const phonesOnly = api.mode === 'phones';
    let html = '';
    if (!me) html += '<div class="sd-watch">You are watching this game</div>';
    else if (!me.alive) html += '<div class="sd-watch dead">You are out of the game. Do not reveal your role.</div>';
    html += '<div class="sd-act' + (fresh(v, api) ? ' sd-in' : '') + '">' + phoneAction(v, api) + '</div>';
    if (v.phase !== 'roles' && v.phase !== 'night') {
      // TV mode: everyone sees the TV, so the phone keeps only a small score glance.
      // Phones only: there is no TV, so show the whole public table, history and log.
      if (phonesOnly) {
        html += '<div class="sd-section">The table</div>' + boards(v, api, { compact: true }) + seatsRow(v, api, { cls: 'ph', mine: me && me.id });
        html += '<details class="sd-histbox" open><summary>' + esc(cp(v.theme, 'history')) + '</summary><div class="sd-hists ph">' + historyHtml(v, 10) + '</div></details>';
        html += '<div class="sd-logbox"><div class="sd-section" style="margin:0 0 4px">What happened</div>' + v.log.slice().reverse().map((x) => '<div>' + esc(x) + '</div>').join('') + '</div>';
      } else {
        html += miniTracks(v);
      }
    }
    if (api.isHost && v.phase !== 'pause' && v.phase !== 'night') html += '<p class="center"><button class="link-btn" data-act="forceSkip" data-confirm="' + esc(skipAsk(v)) + '">Host: skip this step</button></p>';
    if (alive && v.phase !== 'roles' && v.phase !== 'night') html += '<div class="sd-dock-space"></div>' + secretPanel(v, true);
    api.render(el, '<div class="sd-ph th-' + TH + (phonesOnly ? ' phones' : '') + '">' + html + '</div>');
  }

  // Music, lobby words and the page look follow the theme picked in the lobby.
  const MUSIC = { hitler: 'secret-classic', mob: 'secret-mob', pirates: 'secret-pirates', alien: 'secret-alien', vikings: 'secret-vikings', vampire: 'secret-vampire', krampus: 'secret-krampus', zombie: 'secret-zombie', west: 'secret-west', dragon: 'secret-dragon', heroes: 'secret-heroes', pets: 'secret-pets', ninja: 'secret-ninja', robots: 'secret-robots', egypt: 'secret-egypt', rome: 'secret-rome', witch: 'secret-witch' };
  const themeOf = (settings) => (settings && ART[settings.theme] ? settings.theme : 'hitler');
  function lobbyMeta(m, settings) {
    const th = m.themes && m.themes[themeOf(settings)];
    return th ? Object.assign({}, m, { name: th.name, emoji: th.emoji, tagline: th.tagline, desc: th.desc, howTo: th.howTo }) : m;
  }
  PG.register('secret', {
    art, tv, phone, mood: 'tense', quietPhases: true, themeOf, lobbyMeta,
    music: (v) => MUSIC[v.themeId] || 'secret-classic'
  });
})();
