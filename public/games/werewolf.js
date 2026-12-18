// Werewolf screens. TV = the narrator and the village square. Phone = your secret role and your night move.
// Every player-facing word comes from view.theme (games/werewolf.js). Looks live in werewolf.css.
(function () {
  const esc = PG.esc;

  // ---------------------------------------------------------------- emblems (all original, 100x100, currentColor)
  const CUT = ' fill="#000" fill-opacity=".34"';
  const G = {
    wolf: () => '<path fill="currentColor" d="M14 10 L38 34 Q50 30 62 34 L86 10 L84 48 Q84 58 78 64 L66 82 Q58 94 50 94 Q42 94 34 82 L22 64 Q16 58 16 48 Z"/>' +
      '<path' + CUT + ' d="M30 48 L44 54 L40 59 Z M70 48 L56 54 L60 59 Z M42 74 Q50 70 58 74 L54 82 Q50 85 46 82 Z"/>',
    villager: () => '<circle cx="50" cy="30" r="17" fill="currentColor"/><path fill="currentColor" d="M18 92 Q18 54 50 54 Q82 54 82 92 Z"/>' +
      '<path' + CUT + ' d="M30 16 Q50 0 70 16 Q72 26 68 30 Q50 18 32 30 Q28 26 30 16 Z"/>',
    seer: () => '<path d="M6 50 Q50 6 94 50 Q50 94 6 50 Z" fill="currentColor"/><circle cx="50" cy="50" r="18"' + CUT + '/><circle cx="50" cy="50" r="9" fill="currentColor"/>' +
      '<path d="M50 4 V14 M50 86 V96 M14 20 L21 27 M86 20 L79 27" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
    healer: () => '<path fill="currentColor" d="M50 4 L88 16 V46 Q88 76 50 96 Q12 76 12 46 V16 Z"/><path' + CUT + ' d="M43 28 H57 V43 H72 V57 H57 V72 H43 V57 H28 V43 H43 Z"/>',
    hunter: () => '<circle cx="50" cy="50" r="32" fill="none" stroke="currentColor" stroke-width="8"/><circle cx="50" cy="50" r="8" fill="currentColor"/>' +
      '<path d="M50 4 V30 M50 70 V96 M4 50 H30 M70 50 H96" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>',
    witch: () => '<path fill="currentColor" d="M40 6 H60 V14 H56 V36 Q82 46 82 70 Q82 94 50 94 Q18 94 18 70 Q18 46 44 36 V14 H40 Z"/>' +
      '<path' + CUT + ' d="M22 66 Q50 58 78 66 Q78 90 50 90 Q22 90 22 66 Z"/><circle cx="40" cy="76" r="4" fill="currentColor"/><circle cx="58" cy="72" r="3" fill="currentColor"/>',
    fool: () => '<path fill="currentColor" d="M10 70 Q14 30 6 14 Q30 24 40 52 Q46 20 50 8 Q54 20 60 52 Q70 24 94 14 Q86 30 90 70 Z"/>' +
      '<rect x="10" y="68" width="80" height="16" rx="4" fill="currentColor"/><circle cx="6" cy="12" r="6" fill="currentColor"/><circle cx="50" cy="6" r="6" fill="currentColor"/><circle cx="94" cy="12" r="6" fill="currentColor"/>' +
      '<path' + CUT + ' d="M18 72 H30 V80 H18 Z M44 72 H56 V80 H44 Z M70 72 H82 V80 H70 Z"/>',
    elder: () => '<path fill="currentColor" d="M30 92 V40 Q30 14 50 14 Q70 14 70 40 V92 Z"/><path' + CUT + ' d="M38 40 Q38 24 50 24 Q62 24 62 40 Z"/>' +
      '<path d="M80 92 V20 Q80 8 90 8" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path d="M40 60 H60 M40 72 H60" stroke="#000" stroke-opacity=".34" stroke-width="5"/>',
    cursed: () => '<circle cx="50" cy="50" r="40" fill="currentColor"/><path' + CUT + ' d="M50 18 Q72 30 66 50 Q60 70 50 82 Q40 70 34 50 Q28 30 50 18 Z"/>' +
      '<path fill="currentColor" d="M44 40 L50 30 L56 40 L50 60 Z"/>',
    skull: () => '<path fill="currentColor" d="M50 8 Q86 8 86 44 Q86 60 74 66 V80 H26 V66 Q14 60 14 44 Q14 8 50 8 Z"/>' +
      '<circle cx="36" cy="44" r="10"' + CUT + '/><circle cx="64" cy="44" r="10"' + CUT + '/><path' + CUT + ' d="M46 58 L50 50 L54 58 Z"/>' +
      '<path d="M36 80 V92 M50 80 V92 M64 80 V92" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
    moon: () => '<path fill="currentColor" d="M62 6 Q30 14 30 50 Q30 86 62 94 Q14 98 8 50 Q14 2 62 6 Z"/>',
    sun: () => '<circle cx="50" cy="50" r="22" fill="currentColor"/>' + Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4;
      return '<path d="M' + (50 + 30 * Math.cos(a)).toFixed(1) + ' ' + (50 + 30 * Math.sin(a)).toFixed(1) + ' L' + (50 + 44 * Math.cos(a)).toFixed(1) + ' ' + (50 + 44 * Math.sin(a)).toFixed(1) + '" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>'; }).join(''),
    vote: () => '<rect x="16" y="40" width="68" height="52" rx="6" fill="currentColor"/><rect x="30" y="34" width="40" height="10" rx="3"' + CUT + '/>' +
      '<path fill="currentColor" d="M34 6 H66 V40 H34 Z"/><path d="M40 18 L48 26 L62 12" fill="none" stroke="#000" stroke-opacity=".34" stroke-width="5" stroke-linecap="round"/>'
  };
  // Per-theme emblems so each theme looks like itself.
  const OV = {
    lodge: {
      wolf: () => '<path fill="currentColor" d="M50 6 Q70 6 78 20 Q92 22 90 38 Q98 48 90 60 Q92 80 74 86 Q62 96 50 94 Q38 96 26 86 Q8 80 10 60 Q2 48 10 38 Q8 22 22 20 Q30 6 50 6 Z"/>' +
        '<path' + CUT + ' d="M24 34 Q50 26 76 34 Q80 56 50 60 Q20 56 24 34 Z"/><circle cx="38" cy="42" r="5" fill="currentColor"/><circle cx="62" cy="42" r="5" fill="currentColor"/>' +
        '<path' + CUT + ' d="M34 70 Q50 64 66 70 L60 80 Q50 84 40 80 Z"/><path fill="currentColor" d="M40 70 L43 76 L46 70 Z M54 70 L57 76 L60 70 Z"/>',
      villager: () => '<path fill="currentColor" d="M18 46 Q18 12 50 12 Q82 12 82 46 Z"/><rect x="14" y="44" width="72" height="22" rx="11" fill="currentColor"/>' +
        '<rect x="22" y="48" width="56" height="14" rx="7"' + CUT + '/><path fill="currentColor" d="M26 70 H74 L80 94 H20 Z"/><path d="M8 96 L92 76" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
      seer: () => '<rect x="8" y="34" width="36" height="46" rx="12" fill="currentColor"/><rect x="56" y="34" width="36" height="46" rx="12" fill="currentColor"/>' +
        '<rect x="38" y="40" width="24" height="16" rx="4" fill="currentColor"/><circle cx="26" cy="64" r="10"' + CUT + '/><circle cx="74" cy="64" r="10"' + CUT + '/><rect x="14" y="22" width="24" height="14" rx="4" fill="currentColor"/><rect x="62" y="22" width="24" height="14" rx="4" fill="currentColor"/>',
      healer: () => Array.from({ length: 6 }, (_, i) => '<rect x="46" y="4" width="8" height="46" rx="4" fill="currentColor" transform="rotate(' + i * 60 + ' 50 50)"/>').join('') +
        '<circle cx="50" cy="50" r="22" fill="currentColor"/><path' + CUT + ' d="M45 36 H55 V45 H64 V55 H55 V64 H45 V55 H36 V45 H45 Z"/>',
      hunter: () => '<path d="M10 62 Q10 26 50 26 Q90 26 90 62" fill="none" stroke="currentColor" stroke-width="7"/>' +
        Array.from({ length: 7 }, (_, i) => '<path fill="currentColor" d="M' + (18 + i * 11) + ' 60 L' + (23 + i * 11) + ' 44 L' + (28 + i * 11) + ' 60 Z"/>').join('') +
        '<rect x="6" y="60" width="88" height="10" rx="4" fill="currentColor"/><rect x="44" y="70" width="12" height="20" fill="currentColor"/><path d="M30 92 H70" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
      witch: () => '<path fill="currentColor" d="M16 36 H72 V76 Q72 92 56 92 H32 Q16 92 16 76 Z"/><path d="M72 46 Q90 46 90 60 Q90 74 72 74" fill="none" stroke="currentColor" stroke-width="7"/>' +
        '<path d="M30 28 Q24 18 32 10 M44 28 Q38 18 46 10 M58 28 Q52 18 60 10" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path' + CUT + ' d="M30 52 Q44 44 58 52 Q44 60 30 52 Z"/>',
      fool: () => '<rect x="24" y="4" width="52" height="92" rx="10" fill="currentColor"/><rect x="30" y="14" width="40" height="66" rx="3"' + CUT + '/>' +
        '<path fill="currentColor" d="M50 66 Q30 52 36 42 Q42 34 50 42 Q58 34 64 42 Q70 52 50 66 Z"/><circle cx="50" cy="88" r="4"' + CUT + '/>'
    },
    camp: {
      wolf: () => '<path fill="currentColor" d="M22 18 Q50 0 78 18 Q92 44 82 70 Q74 92 50 96 Q26 92 18 70 Q8 44 22 18 Z"/>' +
        '<path' + CUT + ' d="M28 42 L44 38 L42 50 L30 52 Z M72 42 L56 38 L58 50 L70 52 Z"/><path d="M34 70 Q50 64 66 70" stroke="#000" stroke-opacity=".34" stroke-width="4" fill="none"/>' +
        '<path d="M38 66 V74 M46 65 V73 M54 65 V73 M62 66 V74 M24 28 L34 34 M76 28 L66 34 M50 10 V22" stroke="#000" stroke-opacity=".34" stroke-width="3"/>',
      villager: () => '<path fill="currentColor" d="M50 8 L94 88 H6 Z"/><path' + CUT + ' d="M50 40 L68 88 H32 Z"/><path d="M50 8 V2 M50 2 L60 6 L50 10" stroke="currentColor" stroke-width="4" fill="currentColor"/>',
      seer: () => '<path fill="currentColor" d="M22 30 L30 8 L40 24 Q50 20 60 24 L70 8 L78 30 Q90 50 80 72 Q68 94 50 94 Q32 94 20 72 Q10 50 22 30 Z"/>' +
        '<circle cx="38" cy="44" r="11"' + CUT + '/><circle cx="62" cy="44" r="11"' + CUT + '/><circle cx="38" cy="44" r="4" fill="currentColor"/><circle cx="62" cy="44" r="4" fill="currentColor"/><path fill="currentColor" d="M44 56 L50 66 L56 56 Z"/>',
      healer: () => '<rect x="8" y="34" width="84" height="32" rx="16" fill="currentColor" transform="rotate(-35 50 50)"/><rect x="34" y="34" width="32" height="32"' + CUT + ' transform="rotate(-35 50 50)"/>' +
        '<circle cx="44" cy="44" r="2.5" fill="currentColor"/><circle cx="56" cy="44" r="2.5" fill="currentColor"/><circle cx="44" cy="56" r="2.5" fill="currentColor"/><circle cx="56" cy="56" r="2.5" fill="currentColor"/>',
      hunter: () => '<path fill="currentColor" d="M8 40 L44 40 L70 28 V72 L44 60 L8 60 Z"/><rect x="70" y="24" width="10" height="52" rx="3" fill="currentColor"/>' +
        '<path d="M84 30 L96 22 M84 50 H98 M84 70 L96 78" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><rect x="18" y="44" width="16" height="12" rx="2"' + CUT + '/>',
      witch: () => '<path fill="currentColor" d="M10 40 H90 V48 H84 V78 Q84 92 70 92 H30 Q16 92 16 78 V48 H10 Z"/><rect x="40" y="30" width="20" height="10" rx="3" fill="currentColor"/>' +
        '<path d="M28 22 Q24 14 30 6 M50 22 Q46 14 52 6 M72 22 Q68 14 74 6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path' + CUT + ' d="M24 56 H76 V62 H24 Z"/>',
      fool: () => '<path fill="currentColor" d="M10 62 Q10 26 50 26 Q90 26 90 62 Q90 86 50 86 Q10 86 10 62 Z"/><path fill="currentColor" d="M42 28 Q42 10 50 6 Q58 10 58 28 Z"/>' +
        '<path d="M28 56 Q50 70 72 56" stroke="#000" stroke-opacity=".34" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M70 90 Q80 96 90 90 M76 82 Q88 84 94 78" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/>'
    },
    masque: {
      wolf: () => '<path fill="currentColor" d="M8 30 Q30 18 50 30 V92 Q30 92 18 76 Q8 60 8 30 Z"/><path fill="currentColor" opacity=".5" d="M50 30 Q70 18 92 30 Q92 60 82 76 Q70 92 50 92 Z"/>' +
        '<path' + CUT + ' d="M18 44 Q28 38 38 44 Q28 52 18 44 Z"/><path d="M50 30 V92" stroke="#000" stroke-opacity=".34" stroke-width="2"/>',
      villager: () => '<path fill="currentColor" d="M4 40 Q20 28 50 40 Q80 28 96 40 Q96 66 74 70 Q60 70 50 58 Q40 70 26 70 Q4 66 4 40 Z"/>' +
        '<path' + CUT + ' d="M16 48 Q26 40 38 48 Q26 56 16 48 Z M62 48 Q74 40 84 48 Q74 56 62 48 Z"/><path d="M86 36 Q90 14 98 6" stroke="currentColor" stroke-width="4" fill="none"/><circle cx="96" cy="8" r="4" fill="currentColor"/>',
      seer: () => '<circle cx="50" cy="44" r="34" fill="currentColor"/><path' + CUT + ' d="M34 34 Q38 22 50 20 Q40 28 40 40 Z"/><path fill="currentColor" d="M24 80 H76 L84 96 H16 Z"/>' +
        '<path d="M50 34 L53 42 L61 44 L53 46 L50 54 L47 46 L39 44 L47 42 Z" fill="#000" fill-opacity=".34"/>',
      healer: () => '<rect x="42" y="40" width="16" height="54" rx="3" fill="currentColor"/><path fill="currentColor" d="M50 4 Q64 22 58 32 Q50 42 42 32 Q36 22 50 4 Z"/>' +
        '<path d="M30 94 H70" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path' + CUT + ' d="M46 46 H54 V60 H46 Z"/>',
      hunter: () => '<path d="M14 86 L82 18 M86 86 L18 18" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M22 66 L36 80 M78 66 L64 80" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><circle cx="14" cy="88" r="7" fill="currentColor"/><circle cx="86" cy="88" r="7" fill="currentColor"/>',
      witch: () => '<path fill="currentColor" d="M30 40 Q30 30 40 30 H60 Q70 30 70 40 V84 Q70 94 60 94 H40 Q30 94 30 84 Z"/><rect x="42" y="16" width="16" height="16" fill="currentColor"/>' +
        '<circle cx="50" cy="10" r="8" fill="currentColor"/><path d="M58 10 Q76 4 82 16 Q86 24 92 20" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/><path' + CUT + ' d="M36 56 H64 V80 H36 Z"/>',
      fool: () => G.fool()
    },
    farm: {
      wolf: () => '<g opacity=".55">' + [[22, 22], [50, 12], [78, 22], [16, 50], [84, 50]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="16" fill="currentColor"/>').join('') + '</g>' + G.wolf(),
      villager: () => [[24, 30], [50, 20], [76, 30], [18, 54], [82, 54], [50, 40]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="17" fill="currentColor"/>').join('') +
        '<ellipse cx="50" cy="66" rx="22" ry="27" fill="currentColor"/><ellipse cx="50" cy="66" rx="16" ry="21"' + CUT + '/><circle cx="43" cy="62" r="3.5" fill="currentColor"/><circle cx="57" cy="62" r="3.5" fill="currentColor"/>' +
        '<ellipse cx="24" cy="54" rx="12" ry="6" fill="currentColor" transform="rotate(25 24 54)"/><ellipse cx="76" cy="54" rx="12" ry="6" fill="currentColor" transform="rotate(-25 76 54)"/>',
      seer: () => '<path fill="currentColor" d="M26 30 Q22 8 12 14 Q6 30 18 50 Q16 76 36 88 Q50 96 64 88 Q84 76 82 50 Q94 30 88 14 Q78 8 74 30 Q62 22 50 22 Q38 22 26 30 Z"/>' +
        '<circle cx="38" cy="48" r="5"' + CUT + '/><circle cx="62" cy="48" r="5"' + CUT + '/><ellipse cx="50" cy="68" rx="10" ry="7"' + CUT + '/>',
      healer: () => '<path d="M26 8 V40 Q26 62 50 62 Q74 62 74 40 V8" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M50 62 V74 Q50 90 66 90 Q78 90 78 78" fill="none" stroke="currentColor" stroke-width="7"/><circle cx="78" cy="72" r="10" fill="currentColor"/><circle cx="26" cy="8" r="5" fill="currentColor"/><circle cx="74" cy="8" r="5" fill="currentColor"/>',
      hunter: () => '<path d="M38 30 Q10 6 6 38 Q4 64 30 62 Q42 60 40 48 Q38 38 28 40" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>' +
        '<path d="M62 30 Q90 6 94 38 Q96 64 70 62 Q58 60 60 48 Q62 38 72 40" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>' +
        '<path fill="currentColor" d="M36 26 Q50 18 64 26 L62 70 Q56 92 50 92 Q44 92 38 70 Z"/><circle cx="44" cy="46" r="3.5"' + CUT + '/><circle cx="56" cy="46" r="3.5"' + CUT + '/>',
      fool: () => OV.farm.villager()
    }
  };
  let TH = 'classic';
  const em = (role) => ((OV[TH] && OV[TH][role]) || G[role] || G.villager)();
  const svg = (role, cls) => '<svg class="ww-ico ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true">' + em(role) + '</svg>';

  // ---------------------------------------------------------------- scenes (TV backdrops), 1600x900
  const houses = (xs, y, h) => xs.map(([x, w, r]) => '<path d="M' + x + ' ' + (y) + ' V' + (y - h) + ' L' + (x + w / 2) + ' ' + (y - h - r) + ' L' + (x + w) + ' ' + (y - h) + ' V' + y + ' Z"/>').join('');
  const pines = (xs, base, cls) => xs.map(([x, h]) => '<path class="' + (cls || '') + '" d="M' + x + ' ' + (base - h) + ' L' + (x - h * 0.28) + ' ' + (base - h * 0.45) + ' H' + (x - h * 0.12) + ' L' + (x - h * 0.36) + ' ' + base + ' H' + (x + h * 0.36) + ' L' + (x + h * 0.12) + ' ' + (base - h * 0.45) + ' H' + (x + h * 0.28) + ' Z"/>').join('');
  const windows = (pts) => pts.map(([x, y, w, h]) => '<rect class="ww-sc-win" x="' + x + '" y="' + y + '" width="' + (w || 16) + '" height="' + (h || 20) + '" rx="2"/>').join('');
  const SCENES = {
    classic: () =>
      '<path class="ww-sc-far" d="M0 640 Q200 560 420 610 T860 590 T1300 600 T1600 570 V900 H0 Z"/>' +
      '<g class="ww-sc-far">' + pines([[90, 140], [160, 110], [1420, 150], [1500, 120], [1555, 160]], 640) + '</g>' +
      '<g class="ww-sc-near">' + houses([[250, 120, 60], [380, 90, 50], [1040, 110, 55], [1170, 140, 70], [1330, 90, 45]], 760, 90) +
      '<path d="M640 760 V560 L700 470 L760 560 V760 Z"/><path d="M690 470 V420 M675 440 H705" stroke="currentColor" stroke-width="8"/>' +
      '<path d="M0 760 Q400 720 800 750 T1600 740 V900 H0 Z"/></g>' +
      windows([[285, 690], [330, 690], [410, 700], [1075, 690], [1120, 690], [1210, 680], [1260, 680], [690, 600, 20, 34], [1360, 700]]),
    lodge: () =>
      '<path class="ww-sc-far" d="M0 640 L180 420 L300 540 L470 330 L650 560 L800 450 L980 600 L1160 380 L1330 560 L1450 470 L1600 600 V900 H0 Z"/>' +
      '<path class="ww-sc-snow" d="M180 420 L222 470 L200 468 L180 490 L158 466 L140 470 Z M470 330 L520 390 L494 386 L470 410 L444 384 L420 392 Z M1160 380 L1206 436 L1182 432 L1160 454 L1136 430 L1112 436 Z"/>' +
      '<g class="ww-sc-near">' + pines([[90, 170], [170, 130], [1380, 180], [1470, 140], [1540, 190]], 770) +
      '<path d="M560 770 V600 L800 420 L1040 600 V770 Z"/><path d="M0 770 Q400 735 800 760 T1600 750 V900 H0 Z"/></g>' +
      '<path class="ww-sc-snow" d="M530 610 L800 404 L1070 610 L1050 622 L800 432 L550 622 Z"/>' +
      windows([[650, 640, 46, 60], [904, 640, 46, 60], [760, 560, 80, 90], [780, 690, 40, 80]]),
    camp: () =>
      '<g class="ww-sc-far">' + pines([[60, 260], [150, 210], [230, 280], [320, 200], [1290, 230], [1370, 290], [1450, 220], [1540, 270]], 640) + '</g>' +
      '<path class="ww-sc-water" d="M0 640 H1600 V720 H0 Z"/><path class="ww-sc-glint" d="M300 670 H520 M700 690 H980 M1100 668 H1300" stroke-width="5" stroke-linecap="round"/>' +
      '<g class="ww-sc-near"><path d="M0 720 Q400 700 800 720 T1600 715 V900 H0 Z"/>' + houses([[150, 200, 70], [1230, 220, 80]], 790, 110) +
      '<path d="M720 790 L760 740 L800 790 Z M780 790 L820 735 L860 790 Z" /></g>' +
      windows([[200, 710, 30, 26], [280, 710, 30, 26], [1290, 705, 30, 26], [1370, 705, 30, 26]]) +
      '<path class="ww-sc-fire" d="M790 790 Q770 760 790 735 Q792 755 805 748 Q800 728 815 712 Q818 740 832 752 Q842 735 838 720 Q860 748 845 790 Z"/>',
    masque: () =>
      '<path class="ww-sc-far" d="M0 900 V130 Q120 220 140 420 L160 900 Z M1600 900 V130 Q1480 220 1460 420 L1440 900 Z"/>' +
      '<g class="ww-sc-near">' + [260, 520, 1080, 1340].map((x) => '<rect x="' + x + '" y="300" width="56" height="520"/><rect x="' + (x - 14) + '" y="280" width="84" height="30" rx="4"/><rect x="' + (x - 14) + '" y="810" width="84" height="30" rx="4"/>').join('') +
      '<path d="M316 300 Q430 160 520 300 Z M1136 300 Q1230 160 1340 300 Z" opacity=".6"/>' +
      '<path d="M0 840 H1600 V900 H0 Z"/></g>' +
      '<g class="ww-sc-chand"><path d="M800 0 V90" stroke-width="5"/><path d="M700 150 Q800 210 900 150 M730 120 Q800 160 870 120" fill="none" stroke-width="7"/>' +
      [700, 750, 800, 850, 900].map((x, i) => '<circle class="ww-sc-win" cx="' + x + '" cy="' + (i % 2 ? 128 : 140) + '" r="9"/>').join('') + '</g>',
    farm: () =>
      '<path class="ww-sc-far" d="M0 620 Q300 540 620 600 T1200 580 T1600 560 V900 H0 Z"/>' +
      '<g class="ww-sc-near"><path d="M560 780 V540 L620 470 H980 L1040 540 V780 Z"/><path d="M1080 780 V430 Q1130 380 1180 430 V780 Z"/>' +
      '<path d="M0 780 Q400 750 800 770 T1600 765 V900 H0 Z"/>' +
      [0, 1, 2, 3, 4, 5, 6].map((i) => '<rect x="' + (60 + i * 60) + '" y="700" width="12" height="80"/>').join('') + '<rect x="50" y="715" width="380" height="10"/><rect x="50" y="745" width="380" height="10"/>' +
      [0, 1, 2, 3].map((i) => '<rect x="' + (1260 + i * 70) + '" y="710" width="12" height="70"/>').join('') + '<rect x="1250" y="725" width="230" height="10"/></g>' +
      '<path class="ww-sc-trim" d="M760 780 V640 H840 V780 M760 640 L840 780 M840 640 L760 780" fill="none" stroke-width="8"/>' +
      windows([[640, 580, 50, 40], [910, 580, 50, 40], [1115, 470, 30, 40]])
  };
  const scene = (th) => '<svg class="ww-scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + (SCENES[th] || SCENES.classic)() + '</svg>';

  // ---------------------------------------------------------------- looks (palettes per theme)
  // Each theme's 5 colors: bg (sky), ink (text), moon (village / light), blood (wolves), mid (scenery).
  // The game uses LOOK[theme]; the preview page shows the other options.
  const PALETTES = {
    classic: {
      a: { label: 'Harvest moon', bg: '#0b1d33', ink: '#f2e9d8', moon: '#f4b942', blood: '#c0392b', mid: '#1f3d5c', font: "'Cinzel', 'Barlow Condensed', serif" },
      b: { label: 'Blood moon', bg: '#120a0c', ink: '#f1e3d3', moon: '#e9d8a6', blood: '#ae2012', mid: '#3a1f24', font: "'Cinzel', 'Barlow Condensed', serif" },
      c: { label: 'Sage and plum', bg: '#2b2134', ink: '#eef0e2', moon: '#b5c99a', blood: '#9e2a4a', mid: '#4b3a5a', font: "'Cinzel', 'Barlow Condensed', serif" },
      d: { label: 'Silver forest', bg: '#0e1f1a', ink: '#e8efe9', moon: '#cfd8dc', blood: '#d1495b', mid: '#24443a', font: "'Cinzel', 'Barlow Condensed', serif" }
    },
    lodge: {
      a: { label: 'Glacier', bg: '#0f2a43', ink: '#f4f9ff', moon: '#9fd8ff', blood: '#ff6b35', mid: '#2f5d7c', font: "'Bungee', 'Barlow Condensed', sans-serif" },
      b: { label: 'Apres-ski', bg: '#2a1a1f', ink: '#fff4e6', moon: '#ffd27a', blood: '#d7263d', mid: '#5a3a3a', font: "'Bungee', 'Barlow Condensed', sans-serif" },
      c: { label: 'Northern lights', bg: '#061a26', ink: '#eafff8', moon: '#5ef2c4', blood: '#f25f5c', mid: '#1b4b5a', font: "'Bungee', 'Barlow Condensed', sans-serif" }
    },
    camp: {
      a: { label: 'Neon summer', bg: '#130a2b', ink: '#fdf0d5', moon: '#ffd23f', blood: '#ff2e63', mid: '#203a43', font: "'Creepster', 'Bungee', sans-serif" },
      b: { label: 'Campfire', bg: '#1b1410', ink: '#fbeed7', moon: '#f6aa1c', blood: '#bc3908', mid: '#3e3226', font: "'Creepster', 'Bungee', sans-serif" },
      c: { label: 'VHS', bg: '#0a1128', ink: '#e0fbfc', moon: '#3bf4fb', blood: '#ff206e', mid: '#283d3b', font: "'Creepster', 'Bungee', sans-serif" }
    },
    masque: {
      a: { label: 'Burgundy and gold', bg: '#1d0b14', ink: '#f8edd9', moon: '#d4af37', blood: '#8e1b3a', mid: '#3b1a2a', font: "'Cormorant SC', 'Cinzel', serif" },
      b: { label: 'Midnight velvet', bg: '#0d0b26', ink: '#f2ecff', moon: '#c9a9ff', blood: '#e0245e', mid: '#262055', font: "'Cormorant SC', 'Cinzel', serif" },
      c: { label: 'Emerald ball', bg: '#06201b', ink: '#f3f1e7', moon: '#e6c35c', blood: '#b3203f', mid: '#14453b', font: "'Cormorant SC', 'Cinzel', serif" }
    },
    farm: {
      a: { label: 'Barn red', bg: '#1e3a5f', ink: '#fffdf5', moon: '#ffe66d', blood: '#d62828', mid: '#4f772d', font: "'Chewy', 'Fredoka', sans-serif" },
      b: { label: 'Sunset pasture', bg: '#3d2c4e', ink: '#fff8ef', moon: '#ffb86f', blood: '#e63946', mid: '#6a994e', font: "'Chewy', 'Fredoka', sans-serif" },
      c: { label: 'Clover', bg: '#173b2f', ink: '#fbfbf2', moon: '#f7d08a', blood: '#c44536', mid: '#3e7c59', font: "'Chewy', 'Fredoka', sans-serif" }
    }
  };
  // The current pick for each theme. Change a letter here to switch a theme's colors.
  const LOOK = { classic: 'b', lodge: 'a', camp: 'a', masque: 'a', farm: 'a' };
  function palVars(th, opt) {
    const set = PALETTES[th] || PALETTES.classic;
    const p = set[opt || LOOK[th]] || set.a;
    return '--ww-bg:' + p.bg + ';--ww-ink:' + p.ink + ';--ww-moon:' + p.moon + ';--ww-blood:' + p.blood + ';--ww-mid:' + p.mid + ';--ww-font:' + p.font;
  }
  let OPT = null; // preview page sets a palette option

  // ---------------------------------------------------------------- small helpers
  const up = (s) => String(s || '').toUpperCase();
  const seatOf = (v, id) => v.seats.find((s) => s.id === id) || { id, name: 'Someone', color: '#888' };
  const nm = (v, id) => esc(seatOf(v, id).name);
  const av = (p, cls) => PG.avatar(p, { cls: cls || '' });
  const roleName = (t, r) => (t.roles[r] && t.roles[r].name) || '';
  const teamName = (t, team) => (team === 'wolves' ? t.wolves.team : team === 'fool' ? t.roles.fool.name : t.village.team);
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
  function timer(v, cls) {
    return v.timerEnds ? '<span class="ww-timer ' + (cls || '') + '" data-ends="' + v.timerEnds + '"></span>' : '';
  }
  // Public line under a dead player's name, by the reveal setting.
  function deadTag(t, s) {
    if (s.role) return roleName(t, s.role);
    if (s.team) return teamName(t, s.team);
    return t.w.out;
  }
  function setupChips(v) {
    const t = v.theme;
    const order = ['wolf', 'seer', 'healer', 'hunter', 'witch', 'fool', 'elder', 'cursed', 'villager'];
    return '<div class="ww-setup">' + order.filter((r) => v.setup[r]).map((r) =>
      '<span class="ww-chip r-' + r + '">' + svg(r) + '<b>' + (v.setup[r] > 1 ? v.setup[r] + ' × ' : '') + esc(roleName(t, r)) + '</b></span>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- hub / lobby art
  // Rounded frame for the home tile art (Dec 15): the picture sits as a rounded card with a faint rim.
  const FRAME_END = '</g><rect width="200" height="125" rx="16" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="2"/></g>';
  function art(settings) {
    const th = settings && PALETTES[settings.theme] ? settings.theme : 'classic';
    const keep = TH; TH = th;
    const p = (PALETTES[th] || PALETTES.classic)[LOOK[th]];
    const card = (x, rot, role, fill) => '<g transform="rotate(' + rot + ' ' + (x + 30) + ' 62)">' +
      '<rect x="' + x + '" y="20" width="60" height="84" rx="7" fill="' + p.ink + '" stroke="' + p.bg + '" stroke-width="2"/>' +
      '<rect x="' + (x + 5) + '" y="25" width="50" height="62" rx="4" fill="' + fill + '"/>' +
      '<g color="' + p.ink + '" transform="translate(' + (x + 8) + ' 31) scale(.44)">' + em(role) + '</g>' +
      '<rect x="' + (x + 12) + '" y="92" width="36" height="5" rx="2.5" fill="' + p.bg + '" opacity=".5"/></g>';
    const out = '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<clipPath id="wwArtC"><rect width="200" height="125" rx="16"/></clipPath><g transform="translate(100 62.5) scale(.9) translate(-100 -62.5)"><g clip-path="url(#wwArtC)">' +
      '<rect width="200" height="125" fill="' + p.bg + '"/>' +
      '<circle cx="158" cy="30" r="20" fill="' + p.moon + '"/><circle cx="150" cy="26" r="20" fill="' + p.bg + '" opacity=".25"/>' +
      '<g fill="' + p.mid + '"><path d="M0 104 Q50 92 100 100 T200 96 V125 H0 Z"/>' + pines([[14, 46], [30, 36], [186, 50]], 108) + '</g>' +
      card(38, -10, 'villager', p.mid) + card(102, 10, 'wolf', p.blood) + FRAME_END + '</svg>';
    TH = keep;
    return out;
  }

  // ---------------------------------------------------------------- narrator (TV, browser speech)
  let spokenStep = -1;
  function say(v, lines, keep) {
    if (!v.narrator || !lines.length) return;
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    if (window.SFX && window.SFX.isMuted && window.SFX.isMuted()) return;
    try {
      if (!keep) window.speechSynthesis.cancel();
      lines.forEach((line) => {
        const u = new SpeechSynthesisUtterance(line);
        u.rate = 0.92; u.pitch = TH === 'farm' ? 1.15 : 0.85; u.volume = 1;
        window.speechSynthesis.speak(u);
      });
    } catch (e) { /* no voice on this TV */ }
  }
  function narrate(v, api) {
    if (!api.prev || v.step === spokenStep) return;
    spokenStep = v.step;
    const t = v.theme, w = t.w;
    const names = (ids) => ids.map((id) => seatOf(v, id).name).join(' and ');
    const lines = [];
    if (v.phase === 'night' && api.prev.phase !== 'night') {
      lines.push(w.nightFalls, w.sleep, v.peacefulNight ? w.peaceful : w.wolfCall);
      if (v.setup.seer || v.setup.healer || v.setup.witch) lines.push('Everyone with a night role, use your phone now.');
    } else if (v.phase === 'pause' && v.pause) {
      const p = v.pause;
      if (p.kind === 'dawn') { lines.push(w.dawn, 'Everyone, open your eyes.'); lines.push(p.died.length ? names(p.died) + ' ' + w.died + '.' : w.nobody); }
      if (p.kind === 'verdict') lines.push(p.banished ? names([p.banished]) + ' ' + w.banished + '.' : p.revote ? 'It is a tie. Vote again.' : w.spared);
      // After the card flips, say what they were (when this game shows roles).
      const d = p.kind === 'verdict' && p.banished && (p.dead || [])[0];
      if (d && (d.role || d.team)) {
        const step = v.step;
        setTimeout(() => { if (spokenStep === step) say(v, ['They were ' + (d.role ? 'the ' + roleName(t, d.role) : d.team === 'fool' ? 'the ' + roleName(t, 'fool') : 'with ' + (d.team === 'wolves' ? t.wolves.side : t.village.side)) + '.'], true); }, (FLIP_AT + 0.9) * 1000);
      }
      if (p.kind === 'shot' && p.died.length) lines.push(p.byName + ' ' + w.shot + '. ' + names(p.died) + ' is out.');
    } else if (v.phase === 'day' && api.prev.phase !== 'day') lines.push(w.talk + '.');
    else if (v.phase === 'vote' && api.prev.phase !== 'vote') lines.push(v.revote ? 'Vote again, between ' + names(v.revote) + '.' : w.voteQ);
    else if (v.phase === 'hunter') lines.push(v.hunter.name + ', you were the ' + roleName(t, 'hunter') + '. Take your shot.');
    else if (v.phase === 'over') lines.push(v.winner === 'village' ? w.villageWins + '.' : v.winner === 'wolves' ? w.wolvesWin + '.' : w.foolWins + '.');
    say(v, lines);
  }

  // ---------------------------------------------------------------- TV sound
  // Each theme has its own sounds: public/audio/sfx/ww-<theme>-<event>.mp3.
  let soundedView = null;
  const FLIP_AT = 3.1; // seconds into the verdict when the banished card turns over (matches werewolf.css)
  function tvSounds(v, api) {
    const p = api.prev;
    if (v === soundedView) return;
    soundedView = v;
    if (!p || v.phase === 'over' || p.phase === 'over') return;
    const out = [];
    const add = (n) => { if (out.length < 2 && !out.includes(n)) out.push(n); };
    const newPause = (kind) => v.phase === 'pause' && v.pause && v.pause.kind === kind && !(p.pause && p.pause.id === v.pause.id);
    if (v.phase === 'night' && p.phase !== 'night') add('night');
    if (newPause('dawn')) { add('dawn'); if (v.pause.died.length) add('death'); }
    if (newPause('verdict')) {
      if (v.pause.banished) { const id = v.pause.id; setTimeout(() => { if (soundedView && soundedView.pause && soundedView.pause.id === id) api.sfx('ww-' + TH + '-banish'); }, FLIP_AT * 1000); }
      else add('reveal');
    }
    if (newPause('shot')) add('death');
    if (v.phase === 'vote' && p.phase !== 'vote') add('reveal');
    if (v.phase === 'vote' && p.phase === 'vote' && v.votedCount > p.votedCount) add('vote');
    if (v.phase === 'day' && p.phase === 'day' && v.readyCount > p.readyCount) add('vote');
    if (v.phase === 'hunter' && p.phase !== 'hunter') add('death');
    out.forEach((n) => api.sfx('ww-' + TH + '-' + n));
  }

  // ---------------------------------------------------------------- TV
  function seatsTv(v, opt) {
    const t = v.theme;
    const o = opt || {};
    return '<div class="ww-seats n' + Math.min(16, v.seats.length) + '">' + v.seats.map((s) => {
      const cls = ['ww-seat', s.alive ? 'alive' : 'dead', s.left ? 'left' : '', s.connected || s.left ? '' : 'away',
        (o.ready && s.ready) || (o.voted && s.voted) || (o.readyVote && s.readyVote) ? 'done' : '',
        o.mark && o.mark.includes(s.id) ? 'marked' : '', s.winner ? 'winner' : '', s.role ? 'r-' + s.role : '', s.team ? 't-' + s.team : ''].join(' ');
      const tag = !s.alive ? '<span class="ww-seat-tag">' + (s.role ? svg(s.role) : svg('skull')) + esc(deadTag(t, s)) + '</span>' : '';
      return '<div class="' + cls + '">' + av(s) + '<span class="ww-seat-n">' + esc(s.name) + '</span>' + tag + '</div>';
    }).join('') + '</div>';
  }
  function deadCards(v, list) {
    const t = v.theme;
    return '<div class="ww-reveals">' + list.map((d, i) =>
      '<div class="ww-reveal ' + (d.role ? 'r-' + d.role : 'r-unknown') + (d.team ? ' t-' + d.team : '') + '" style="--i:' + i + '">' +
      '<div class="ww-reveal-in"><div class="ww-card-face front">' + svg('skull') + '</div>' +
      '<div class="ww-card-face back">' + (d.role ? svg(d.role) : svg('skull')) + '<b>' + esc(d.role ? roleName(t, d.role) : d.team ? teamName(t, d.team) : t.w.out) + '</b></div></div>' +
      '<div class="ww-reveal-who">' + av(d) + '<span>' + esc(d.name) + '</span></div></div>').join('') + '</div>';
  }
  function stageTv(v, api) {
    const t = v.theme, w = t.w;
    switch (v.phase) {
      case 'roles': {
        const ready = v.seats.filter((s) => s.ready).length;
        return '<div class="ww-stage">' +
          '<div class="ww-kicker">' + esc(up(t.name)) + '</div><h1 class="ww-head">Check your phone</h1>' +
          '<p class="ww-sub">Look at your secret role, then tap that you have it.</p>' +
          setupChips(v) + '<div class="ww-count"><b>' + ready + '</b> of ' + v.seats.length + ' ready</div>' +
          (api.isController ? '<button class="btn btn-ghost ww-skip" data-act="forceSkip" data-confirm="Start the night now?">Start the night</button>' : '') + '</div>';
      }
      case 'night':
        return '<div class="ww-stage night">' +
          '<div class="ww-moonbig">' + svg('moon') + '</div>' +
          '<div class="ww-kicker">' + esc(up(w.night + ' ' + v.night)) + '</div><h1 class="ww-head">' + esc(w.nightFalls) + '</h1>' +
          '<p class="ww-sub big">' + esc(w.sleep) + '</p>' +
          '<p class="ww-sub">' + esc(v.peacefulNight ? w.peaceful : 'Night roles: use your phone. Everyone else, tap yours too so nobody can tell.') + '</p>' +
          '<div class="ww-nightbar"><i style="--dur:' + Math.max(1, (v.nightEnds - v.now) / 1000) + 's"></i></div></div>';
      case 'pause': return pauseTv(v, api);
      case 'day': {
        const last = lastNight(v);
        return '<div class="ww-stage day">' +
          '<div class="ww-kicker">' + esc(up(w.day + ' ' + v.day)) + ' · ' + plural(v.aliveCount, 'player', 'players') + ' left</div>' +
          '<h1 class="ww-head">' + esc(w.talk) + '</h1>' +
          (recapCard(v) || (last ? '<p class="ww-sub">' + last + '</p>' : '')) +
          '<div class="ww-count"><b>' + v.readyCount + '</b> of ' + v.aliveCount + ' ready to vote · more than half starts it</div>' +
          (api.isController ? '<button class="btn btn-primary ww-skip" data-act="startVote">Start the vote</button>' : '') + '</div>';
      }
      case 'vote':
        return '<div class="ww-stage vote">' +
          '<div class="ww-kicker">' + esc(up(w.vote + ' · ' + w.day + ' ' + v.day)) + '</div>' +
          '<h1 class="ww-head">' + (v.revote ? 'Tie! Vote again' : esc(w.voteQ)) + '</h1>' +
          (v.revote ? '<div class="ww-tied">' + v.revote.map((id) => '<span>' + av(seatOf(v, id)) + nm(v, id) + '</span>').join('<em>or</em>') + '</div>' : '<p class="ww-sub">Vote on your phone. Votes stay hidden until everyone is in.</p>') +
          '<div class="ww-ballots">' + Array.from({ length: v.aliveCount }, (_, i) => '<i class="' + (i < v.votedCount ? 'on' : '') + '">' + svg('vote') + '</i>').join('') + '</div>' +
          '<div class="ww-count"><b>' + v.votedCount + '</b> of ' + v.aliveCount + ' voted</div>' +
          (api.isController ? '<button class="btn btn-ghost ww-skip" data-act="forceSkip" data-confirm="Count the votes now? Missing votes count as no vote.">Count votes now</button>' : '') + '</div>';
      case 'hunter':
        return '<div class="ww-stage hunter">' + '<div class="ww-scope">' + svg('hunter') + '</div>' +
          '<div class="ww-kicker">' + esc(up(roleName(t, 'hunter'))) + '</div>' +
          '<h1 class="ww-head">' + esc(v.hunter.name) + ' ' + esc(w.shot) + '</h1><p class="ww-sub">They pick on their phone. ' + timer(v) + '</p></div>';
      default: return '';
    }
  }
  // Day recap: who died last night and who went at yesterday's vote, with what the game shows of their role.
  function recapCard(v) {
    const t = v.theme, w = t.w;
    const night = v.history.filter((x) => x.kind === 'night').slice(-1)[0];
    if (!night) return '';
    const vote = v.history.filter((x) => x.kind === 'vote' && x.n === v.day - 1 && !x.revote).slice(-1)[0];
    const nights = v.history.map((x, i) => (x.kind === 'night' ? i : -1)).filter((i) => i >= 0);
    const shots = v.history.slice(nights.length > 1 ? nights[nights.length - 2] + 1 : 0).filter((x) => x.kind === 'shot' && x.died.length);
    const who = (id) => { const s = seatOf(v, id); return '<span class="ww-rc-who">' + av(s) + '<b>' + esc(s.name) + '</b><small>' + esc(deadTag(t, s)) + '</small></span>'; };
    const row = (label, body) => '<div class="ww-recap-row"><small>' + esc(label) + '</small><div>' + body + '</div></div>';
    // In order: yesterday's vote, any shot, then last night.
    const out = (vote ? row(w.vote + ' · ' + w.day + ' ' + vote.n, vote.banished ? who(vote.banished) : '<span class="ww-rc-none">' + esc(w.spared) + '</span>') : '') +
      shots.map((x) => row(roleName(t, 'hunter'), x.died.map(who).join(''))).join('') +
      row(w.night + ' ' + night.n, night.died.length ? night.died.map(who).join('') :
        '<span class="ww-rc-none">' + esc(night.peaceful ? 'A quiet first night.' : w.nobody) + (night.saved ? ' Someone was saved.' : '') + '</span>');
    return '<div class="ww-recap">' + out + '</div>';
  }
  function lastNight(v) {
    const t = v.theme;
    const h = v.history.filter((x) => x.kind === 'night').slice(-1)[0];
    if (!h) return '';
    if (!h.died.length) return esc(h.peaceful ? 'A quiet first night.' : t.w.nobody);
    return 'Last night: ' + h.died.map((id) => '<b>' + nm(v, id) + '</b>').join(' and ') + ' ' + esc(t.w.died) + '.';
  }
  function pauseTv(v) {
    const t = v.theme, w = t.w, p = v.pause;
    if (p.kind === 'dawn') {
      return '<div class="ww-stage dawn">' + '<div class="ww-sunrise">' + svg('sun') + '</div>' +
        '<div class="ww-kicker">' + esc(up(w.day + ' ' + (v.day + 1))) + '</div><h1 class="ww-head">' + esc(w.dawn) + '</h1>' +
        (p.died.length ? '<p class="ww-sub big">' + p.dead.map((d) => '<b>' + esc(d.name) + '</b>').join(' and ') + ' ' + esc(w.died) + '.</p>' + deadCards(v, p.dead)
          : '<p class="ww-sub big">' + esc(p.peaceful ? 'A quiet first night.' : w.nobody) + '</p>' + (p.saved ? '<div class="ww-saved">' + svg('healer') + '<span>Someone was saved in the night.</span></div>' : '')) + '</div>';
    }
    if (p.kind === 'verdict') {
      const tally = Object.keys(p.count || {}).sort((a, b) => p.count[b] - p.count[a]);
      const voters = (id) => (p.votes ? Object.keys(p.votes).filter((x) => p.votes[x] === id) : []);
      const skips = p.votes ? Object.keys(p.votes).filter((x) => p.votes[x] === 'skip') : [];
      const max = Math.max(1, ...Object.values(p.count || { a: 1 }));
      const rows = tally.map((id) => '<div class="ww-bar' + (id === p.banished ? ' out' : '') + '"><span class="ww-bar-who">' + av(seatOf(v, id)) + nm(v, id) + '</span>' +
        '<span class="ww-bar-fill" style="--w:' + (p.count[id] / max * 100) + '%"><b>' + p.count[id] + '</b>' + voters(id).map((x) => av(seatOf(v, x), 'tiny')).join('') + '</span></div>').join('') +
        (skips.length ? '<div class="ww-bar skip"><span class="ww-bar-who">No vote</span><span class="ww-bar-fill" style="--w:' + (skips.length / max * 100) + '%"><b>' + skips.length + '</b>' + skips.map((x) => av(seatOf(v, x), 'tiny')).join('') + '</span></div>' : '');
      const head = p.banished ? esc(seatOf(v, p.banished).name) + ' ' + esc(w.banished) : p.revote ? 'A tie. Vote again.' : esc(w.spared);
      return '<div class="ww-stage verdict">' + '<div class="ww-kicker">' + esc(up(w.vote + ' · ' + w.day + ' ' + p.day)) + '</div>' +
        '<h1 class="ww-head">' + head + '</h1>' +
        (p.fool ? '<p class="ww-sub big">' + esc(w.foolWins) + '!</p>' : '') +
        // Banished: the tally shows, then steps back while their card flies to the middle and flips (about 3 s in).
        '<div class="ww-verdict' + (p.banished ? ' out' : '') + '">' + '<div class="ww-bars">' + rows + '</div>' + (p.banished ? deadCards(v, p.dead) : '') + '</div></div>';
    }
    if (p.kind === 'shot') {
      return '<div class="ww-stage shot">' + '<div class="ww-kicker">' + esc(up(roleName(t, 'hunter'))) + '</div>' +
        '<h1 class="ww-head">' + esc(p.byName) + ' ' + esc(w.shot) + '</h1>' +
        (p.died.length ? deadCards(v, p.dead) : '<p class="ww-sub big">They held their fire.</p>') + '</div>';
    }
    return '<div class="ww-stage"></div>';
  }
  function overTv(v, api) {
    const t = v.theme, w = t.w;
    const title = v.winner === 'village' ? w.villageWins : v.winner === 'wolves' ? w.wolvesWin : w.foolWins;
    const cards = v.seats.map((s) => '<div class="ww-end-card r-' + s.role + (s.alive ? '' : ' dead') + (s.winner ? ' won' : '') + '">' + svg(s.role) +
      '<b>' + esc(roleName(t, s.role)) + '</b><span>' + av(s) + esc(s.name) + '</span>' + (s.alive ? '' : '<small>' + esc(s.diedOn || w.out) + '</small>') + '</div>').join('');
    const stats = (v.stats || []).map((x) => '<div class="ww-stat"><small>' + esc(x.label) + '</small><b>' + esc(x.value) + '</b></div>').join('');
    return '<div class="ww-over win-' + v.winner + '"><div class="ww-over-in">' +
      '<div class="ww-kicker">' + esc(up(t.name)) + '</div>' +
      '<h1 class="ww-over-t">' + svg(v.winner === 'wolves' ? 'wolf' : v.winner === 'fool' ? 'fool' : 'villager') + '<span>' + esc(title) + '</span></h1>' +
      '<p class="ww-sub">' + esc(v.winReason) + '</p>' +
      '<div class="ww-end-cards">' + cards + '</div>' +
      (stats ? '<div class="ww-stats">' + stats + '</div>' : '') +
      (v.bestMoment ? '<p class="ww-best">' + esc(v.bestMoment) + '</p>' : '') +
      (api.isController ? '<div class="ww-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  let duskKey = null, duskVars = '';
  function tv(el, v, api) {
    TH = v.themeId || 'classic';
    tvSounds(v, api);
    narrate(v, api);
    const style = palVars(TH, OPT);
    const night = v.phase === 'night' || (v.phase === 'pause' && false) || v.phase === 'roles';
    const sky = v.phase === 'night' ? 'is-night' : v.phase === 'roles' ? 'is-dusk' : v.phase === 'over' ? 'is-over' : 'is-day';
    let body;
    if (v.phase === 'over') body = overTv(v, api);
    else {
      const mark = v.phase === 'pause' && v.pause ? v.pause.died : v.phase === 'hunter' ? [v.hunter.id] : [];
      body = '<header class="ww-top"><div class="ww-logo"><span>' + esc(up(v.theme.name)) + '</span></div>' +
        '<div class="ww-phase">' + svg(v.phase === 'night' ? 'moon' : v.phase === 'vote' ? 'vote' : 'sun') + '<b>' + esc(phaseMark(v)) + '</b>' +
        (v.phase === 'night' || v.phase === 'day' || v.phase === 'vote' ? timer(v, 'ww-phase-clock') : '') + '</div>' +
        '<div class="ww-left">' + svg('wolf') + '<b>' + v.setup.wolf + '</b><span>' + esc(v.theme.wolves.team) + ' in play</span></div></header>' +
        stageTv(v, api) +
        seatsTv(v, { ready: v.phase === 'roles', voted: v.phase === 'vote', readyVote: v.phase === 'day', mark });
    }
    void night;
    // Day: the sky slowly turns from midday to dusk with the talk timer (and stays at dusk for the vote).
    let dusk = '';
    if (v.phase === 'day') {
      const key = v.step;
      if (duskKey !== key) {
        duskKey = key;
        const total = v.discussSecs && v.timerEnds ? v.discussSecs : 240;
        const left = v.timerEnds ? Math.max(0, (v.timerEnds - v.now) / 1000) : total;
        duskVars = '--dusk-dur:' + total + 's;--dusk-at:-' + Math.max(0, total - left).toFixed(1) + 's;';
      }
      dusk = ' dusking';
    } else if (v.phase === 'vote' || v.phase === 'hunter' || (v.phase === 'pause' && v.pause && v.pause.kind !== 'dawn')) dusk = ' dusk';
    api.render(el, '<div class="ww-tv th-' + TH + ' ' + sky + dusk + ' ph-' + v.phase + (v.phase === 'pause' && v.pause ? ' pz-' + v.pause.kind : '') + '" style="' + style + (v.phase === 'day' ? ';' + duskVars : '') + '">' +
      '<div class="ww-sky"><div class="ww-orb"></div><div class="ww-stars"></div><div class="ww-dusk"></div></div>' + scene(TH) + '<div class="ww-fx"></div>' +
      '<div class="ww-main">' + body + '</div></div>');
  }

  // ---------------------------------------------------------------- phone
  // The role card stays face down until you hold it open, so neighbors can't peek.
  function roleCard(v, opt) {
    const t = v.theme, me = v.me, r = me.role;
    const o = opt || {};
    const team = me.team;
    const mates = (me.wolves || []).map((id) => '<span>' + av(seatOf(v, id)) + nm(v, id) + '</span>').join('');
    const turned = me.turned ? '<p class="ww-turned">You were bitten on ' + esc(t.w.night) + ' ' + me.turned + '. Now you hunt with them.</p>' : '';
    const extra = turned + (r === 'wolf' ? (mates ? '<div class="ww-mates"><small>Your pack</small>' + mates + '</div>' : '<div class="ww-mates"><small>You hunt alone</small></div>') : '') + secretBits(v);
    // PG.render preserves fx-ww-open on reused nodes. Replace the card on a new deal.
    return '<div id="ww-role-' + esc((me.dealId || 'preview') + '-' + me.id) + '" class="ww-rolecard r-' + r + ' t-' + team + (o.open ? ' open' : '') + (o.small ? ' small' : '') + '" data-ww-peek>' +
      '<div class="ww-rc-in"><div class="ww-rc-back"><div class="ww-rc-pattern">' + svg('moon') + '</div><b>Tap to see your role</b><small>Keep it hidden from your neighbors</small></div>' +
      '<div class="ww-rc-front"><div class="ww-rc-art">' + svg(r) + '</div><div class="ww-rc-team">' + esc(up(teamName(t, team))) + '</div>' +
      '<div class="ww-rc-name">' + esc(roleName(t, r)) + '</div><p>' + esc(t.roles[r].blurb) + '</p>' + extra + '<small class="ww-rc-hide">Tap to hide</small></div></div></div>';
  }
  function targetList(v, ids, act, opt) {
    const o = opt || {};
    // Big games: tighter rows (11+ names), then three columns (14+), so the list fits one phone screen.
    return '<div class="ww-targets' + (ids.length >= 14 ? ' lots' : ids.length >= 11 ? ' many' : '') + '">' + ids.map((id) => {
      const s = seatOf(v, id);
      const picks = o.picks ? Object.keys(o.picks).filter((w) => o.picks[w] === id) : [];
      const blocked = o.blocked === id;
      const on = o.mine === id;
      const off = o.off ? o.off.includes(id) : false;
      const tag = o.tags && o.tags[id];
      return '<button class="ww-target' + (on ? ' on' : '') + (blocked ? ' blocked' : '') + '"' + (blocked || off || o.disabled ? ' disabled' : '') +
        ' data-act="' + act + '" data-target="' + esc(id) + '"' + (o.confirm ? ' data-confirm="' + esc(o.confirm.replace('{name}', s.name)) + '"' : '') + '>' +
        av(s) + '<span class="ww-tn">' + esc(s.name) + (id === v.me.id ? ' (you)' : '') + '</span>' +
        (blocked ? '<small>Last night</small>' : tag ? '<small>' + esc(tag) + '</small>' : '') +
        (picks.length ? '<span class="ww-picks">' + picks.map((w) => av(seatOf(v, w), 'tiny')).join('') + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  // Night: every phone looks the same from across the room. Same title, same name grid, same note box, same Done
  // button, same colours and motion. Only the small note and the row you tapped say what your role is doing.
  // Players with no move pick a "suspect", which does nothing.
  function phaseMark(v) {
    const w = v.theme.w;
    if (v.phase === 'roles') return 'Roles';
    if (v.phase === 'night') return w.night + ' ' + v.night;
    if (v.phase === 'vote') return w.vote + ' · ' + w.day + ' ' + v.day;
    if (v.phase === 'hunter') return roleName(v.theme, 'hunter');
    return w.day + ' ' + Math.max(1, v.day + (v.phase === 'pause' && v.pause && v.pause.kind === 'dawn' ? 1 : 0));
  }
  function phaseLine(v) {
    return '<div class="ww-ph-phase"><small>' + esc(up(phaseMark(v))) + '</small>' + timer(v, 'ww-phase-clock') + '</div>';
  }
  function nightPhone(v, api) {
    const t = v.theme, w = t.w, me = v.me, task = me.task || { kind: 'sleep' };
    const all = v.seats.filter((s) => s.alive).map((s) => s.id);
    const offExcept = (ok) => all.filter((id) => !(ok || []).includes(id));
    const names = (ids) => ids.map((id) => nm(v, id)).join(', ');
    let act = 'suspect';
    let opt = { mine: task.suspect, off: offExcept(task.targets) };
    let note = '';
    let foot = { act: 'rest', done: !!task.rest, off: false };
    switch (task.kind) {
      case 'meet': {
        const pack = me.wolves || [];
        note = (pack.length ? 'Your pack: <b>' + names(pack) + '</b>.' : 'You hunt alone.') + ' ' + esc(w.peaceful);
        foot = { act: 'meet', done: !!task.done };
        break;
      }
      case 'bite': {
        const pack = me.wolves || [];
        const tags = {}; pack.forEach((id) => { tags[id] = 'pack'; });
        act = 'bite';
        opt = { picks: task.picks, mine: task.mine, disabled: task.locked, off: offExcept(task.targets), tags };
        const agreed = task.locked && task.mine ? nm(v, task.mine) : '';
        note = task.locked ? 'The pack agreed' + (agreed ? ' on <b>' + agreed + '</b>' : '') + '.' :
          pack.length ? (Object.keys(task.picks || {}).length ? 'Not agreed yet. ' : '') + 'Your pack must all pick the same player. When time runs out, the most picked player is chosen.' :
          'Pick your target.';
        break;
      }
      case 'see':
        if (task.result) {
          act = 'see';
          opt = { mine: task.result.target, disabled: true };
          note = '<b>' + nm(v, task.result.target) + '</b> ' + (task.result.wolf ? 'IS ' + esc(t.wolves.one) : 'is not ' + esc(t.wolves.one)) + '. Remember it.';
        } else {
          act = 'see';
          opt = { off: offExcept(task.targets) };
          note = esc(w.check) + ': pick a player to learn if they are ' + esc(t.wolves.one) + '.';
        }
        break;
      case 'protect':
        act = 'protect';
        opt = { blocked: task.blocked, mine: task.mine, disabled: task.done, off: offExcept(task.targets) };
        note = esc(w.protect) + ': they are safe from the ' + esc(t.wolves.team) + ' tonight.';
        break;
      case 'brew': {
        const ch = task.chose || {};
        foot = { act: 'brew', done: !!task.done, off: !!task.waiting };
        if (task.waiting) { note = 'Wait for the ' + esc(t.wolves.team) + ' to choose…'; break; }
        if (task.poison && !task.done) { act = 'witchPoison'; opt = { mine: ch.poison, off: offExcept(task.targets) }; }
        else opt = { mine: ch.poison || task.suspect, off: offExcept(task.targets), disabled: !!task.done };
        const att = task.attacked ? seatOf(v, task.attacked) : null;
        note = (att ? 'The ' + esc(t.wolves.team) + ' chose <b>' + esc(att.name) + '</b>. ' : 'Nobody was attacked. ') +
          (task.save && att && !task.done ? '<button class="ww-nchip' + (ch.save ? ' on' : '') + '" data-act="witchSave" data-on="' + (ch.save ? 0 : 1) + '">' + (ch.save ? '✓ ' : '') + esc(w.save) + '</button> ' : '') +
          (task.poison ? esc(w.poison) + ': tap a name, or none.' : 'Your ' + esc(w.poison.toLowerCase()) + ' is used up.');
        break;
      }
      default:
        note = 'Nothing to do tonight. Pick a suspect anyway. It changes nothing, and it looks like a move.';
    }
    void api;
    return '<div class="ww-night-ph">' +
      '<div class="ww-ph-head">' + phaseLine(v) + '<h2>Pick a name</h2></div>' +
      '<div class="ww-nnote">' + note + '</div>' +
      targetList(v, all, act, opt) +
      '<button class="ww-nfoot' + (foot.done ? ' done' : '') + '" data-act="' + foot.act + '"' + (foot.done || foot.off ? ' disabled' : '') + '>' + (foot.done ? 'Done ✓ Close your eyes' : 'Done') + '</button>' +
      '</div>';
  }
  function deadPhone(v) {
    const t = v.theme, me = v.me;
    return '<div class="ww-ghost">' + svg('skull') + '<h2>' + esc(t.w.out) + '</h2><p>' + esc(t.w.ghost) + '</p>' +
      '<small>You were the ' + esc(roleName(t, me.role)) + '</small></div>';
  }
  function tablePhone(v) {
    const t = v.theme;
    return '<div class="ww-sect">The table</div><div class="ww-table">' + v.seats.map((s) =>
      '<span class="' + (s.alive ? '' : 'dead') + '">' + av(s) + esc(s.name) + (s.alive ? '' : '<small>' + esc(deadTag(t, s)) + '</small>') + '</span>').join('') + '</div>' +
      '<details class="ww-log"><summary>What happened</summary>' + v.log.slice().reverse().map((x) => '<div>' + esc(x) + '</div>').join('') + '</details>';
  }
  function secretBits(v) {
    const t = v.theme, me = v.me;
    let out = '';
    if (me.checks && me.checks.length) out += '<div class="ww-intel"><small>Your checks</small>' + me.checks.map((c) => '<span class="' + (c.wolf ? 'bad' : 'good') + '">' + nm(v, c.target) + ': ' + esc(c.wolf ? t.wolves.member : 'not ' + t.wolves.member) + '</span>').join('') + '</div>';
    if (me.potions) out += '<div class="ww-intel"><small>Left</small><span>' + esc(t.w.save) + ': ' + (me.potions.save ? 'yes' : 'used') + '</span><span>' + esc(t.w.poison) + ': ' + (me.potions.poison ? 'yes' : 'used') + '</span></div>';
    return out;
  }
  function phone(el, v, api) {
    TH = v.themeId || 'classic';
    const t = v.theme, w = t.w, me = v.me;
    const style = palVars(TH, OPT);
    const phonesOnly = v.mode === 'phones';
    let html = '';
    if (!me) {
      html = '<div class="ww-ph-head"><h2>' + esc(t.name) + '</h2><p>You are watching this one.</p></div>' + tablePhone(v);
    } else if (v.phase === 'over') {
      const won = v.seats.find((s) => s.id === me.id).winner;
      const title = v.winner === 'village' ? w.villageWins : v.winner === 'wolves' ? w.wolvesWin : w.foolWins;
      html = '<div class="ww-ph-over ' + (won ? 'won' : 'lost') + '">' + svg(me.role) + '<h2>' + (won ? 'You win!' : 'You lose') + '</h2><p>' + esc(title) + '</p><small>You were the ' + esc(roleName(t, me.role)) + '</small></div>' +
        (phonesOnly ? tablePhone(v) : '<p class="ww-note center">See the TV for everyone\'s roles.</p>');
    } else if (v.phase === 'roles') {
      html = '<div class="ww-ph-head"><small>' + esc(up(t.name)) + '</small><h2>Your secret role</h2></div>' + roleCard(v) +
        (me.ready ? '<p class="ww-done">Got it. Waiting for the others…</p>' : '<button class="btn btn-primary btn-block btn-big" data-act="ready">I have seen my role</button>');
    } else if (v.phase === 'hunter' && me.shooter) {
      const ids = v.seats.filter((s) => s.alive && s.id !== me.id).map((s) => s.id);
      html = '<div class="ww-ph-head"><small>' + esc(up(roleName(t, 'hunter'))) + ' · ' + timer(v) + '</small><h2>Take one with you</h2><p>Pick a player. They are out too.</p></div>' +
        targetList(v, ids, 'shoot', { confirm: 'Take {name} down with you?' }) + '<button class="link-btn" data-act="shoot" data-target="" data-confirm="Hold your fire?">Hold my fire</button>';
    } else if (!me.alive) {
      html = deadPhone(v) + (phonesOnly || v.phase === 'pause' ? stagePhone(v) : '');
    } else if (v.phase === 'night') {
      html = nightPhone(v, api);
    } else {
      html = stagePhone(v) + roleCard(v, { small: true });
    }
    if (phonesOnly && me && v.phase !== 'night' && v.phase !== 'roles' && v.phase !== 'over') html += tablePhone(v);
    if (api.isHost && v.phase !== 'over' && v.phase !== 'pause') html += '<p class="center"><button class="link-btn" data-act="forceSkip" data-confirm="Skip this step? Use it if someone is stuck or away.">Host: skip this step</button></p>';
    api.render(el, '<div class="ww-ph th-' + TH + ' ph-' + v.phase + (me && !me.alive ? ' is-dead' : '') + (phonesOnly ? ' phones' : '') + '" style="' + style + '">' + html + '</div>');
  }
  // "was found dead" -> "You were found dead".
  const you = (s) => 'You ' + String(s).replace(/^was\b/, 'were');
  // The middle of the phone by day: what is going on and your move.
  function stagePhone(v) {
    const t = v.theme, w = t.w, me = v.me;
    switch (v.phase) {
      case 'pause': {
        const p = v.pause;
        if (p.kind === 'dawn') {
          const meDied = p.died.includes(me.id);
          return '<div class="ww-ph-head"><small>' + esc(up(w.day + ' ' + (v.day + 1))) + '</small><h2>' + (meDied ? esc(you(w.died)) : p.died.length ? p.dead.map((d) => esc(d.name)).join(' and ') + ' ' + esc(w.died) : esc(w.nobody)) + '</h2><p>Look at the TV.</p></div>';
        }
        if (p.kind === 'verdict') return '<div class="ww-ph-head"><small>' + esc(up(w.vote)) + '</small><h2>' + (p.banished === me.id ? esc(you(w.banished)) : p.banished ? nm(v, p.banished) + ' ' + esc(w.banished) : p.revote ? 'A tie. Vote again.' : esc(w.spared)) + '</h2><p>Look at the TV.</p></div>';
        return '<div class="ww-ph-head"><h2>' + (p.died.includes(me.id) ? 'You were taken down' : 'Look at the TV') + '</h2></div>';
      }
      case 'day':
        return '<div class="ww-ph-head">' + phaseLine(v) + '<h2>' + esc(w.talk) + '</h2><p>' + (lastNight(v) || 'Who do you trust?') + '</p></div>' +
          (me.alive ? '<button class="ww-ready' + (me.readyVote ? ' on' : '') + '" data-act="readyVote"><b>' + (me.readyVote ? 'Ready to vote ✓' : 'Ready to vote') + '</b><small>' + v.readyCount + ' of ' + v.aliveCount + ' ready</small></button>' : '');
      case 'vote': {
        if (!me.alive) return '<div class="ww-ph-head">' + phaseLine(v) + '<h2>' + esc(w.voteQ) + '</h2><p>The living are voting.</p></div>';
        if (me.vote) {
          return '<div class="ww-ph-head">' + phaseLine(v) + '<h2>Vote recorded</h2><p>Waiting for the others · ' + v.votedCount + ' of ' + v.aliveCount + ' voting seats are in.</p></div>' +
            '<button class="btn btn-ghost btn-block" data-act="unvote">Change my vote</button>';
        }
        return '<div class="ww-ph-head">' + phaseLine(v) + '<h2>' + (v.revote ? 'Tie! Vote again' : esc(w.voteQ)) + '</h2></div>' +
          targetList(v, me.voteTargets, 'vote', { confirm: esc(w.banish) + ' {name}?' }) +
          '<button class="ww-target skip" data-act="vote" data-target="skip"><span class="ww-tn">No one</span></button>';
      }
      case 'hunter':
        return '<div class="ww-ph-head"><small>' + esc(up(roleName(t, 'hunter'))) + '</small><h2>' + esc(v.hunter.name) + ' ' + esc(w.shot) + '</h2><p>Look at the TV.</p></div>';
      default: return '';
    }
  }

  // Local phone taps (no server message): flip the role card, the bedtime busy button.
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', (e) => {
      const card = e.target.closest && e.target.closest('[data-ww-peek]');
      if (card) {
        const open = !(card.classList.contains('open') || card.classList.contains('fx-ww-open'));
        card.classList.remove('open');
        card.classList.toggle('fx-ww-open', open); // fx- classes survive re-renders
        clearTimeout(card.wwHide);
        if (open) card.wwHide = setTimeout(() => card.classList.remove('fx-ww-open'), 7000);
        return;
      }
      const busy = e.target.closest && e.target.closest('[data-ww-busy]');
      if (busy) {
        const b = busy.querySelector('b');
        if (b) b.textContent = String((Number(b.textContent) || 0) + 1);
        busy.classList.remove('pop'); void busy.offsetWidth; busy.classList.add('pop');
        if (navigator.vibrate) navigator.vibrate(8);
      }
    });
  }

  // ---------------------------------------------------------------- shell hooks
  const MUSIC_NIGHT = (th) => 'ww-' + th + '-night';
  const MUSIC_DAY = (th) => 'ww-' + th + '-day';
  const themeOf = (settings) => (settings && PALETTES[settings.theme] ? settings.theme : 'classic');
  function lobbyMeta(m, settings) {
    const th = m.themes && m.themes[themeOf(settings)];
    return th ? Object.assign({}, m, { name: th.name, emoji: th.emoji, tagline: th.tagline, desc: th.desc, howTo: th.howTo }) : m;
  }
  PG.register('werewolf', {
    art, tv, phone, mood: 'tense', quietPhases: true, themeOf, lobbyMeta,
    // A new public day/night mood is a scene transition, not a small game step.
    musicOnMoodChange: true,
    music: (v) => (v.phase === 'night' || v.phase === 'roles' ? MUSIC_NIGHT(v.themeId || 'classic') : MUSIC_DAY(v.themeId || 'classic')),
    bed: (v) => (v.phase === 'night' ? 'ww-' + (v.themeId || 'classic') + '-night' : null), // wind, crickets and the like under the night music
    // For the preview page: pick a palette option ('a'..'d') or null for the game's pick.
    _look(opt) { OPT = opt || null; },
    _palettes: PALETTES, _pick: LOOK
  });
})();
