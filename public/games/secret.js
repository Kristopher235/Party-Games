// Secret Dictator screens. TV = the public table (tracks, seats, votes). Phone = your secret role and your moves.
// Every player-facing name comes from view.theme (set in games/secret.js), never hardcoded here.
(function () {
  const esc = PG.esc;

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
  const horn = '<path d="M10 30 Q6 12 24 10 Q16 22 24 34 Z M90 30 Q94 12 76 10 Q84 22 76 34 Z" fill="currentColor"/>';
  const OV = {
    vikings: {
      liberal: () => horn + '<path fill="currentColor" d="M22 34 Q50 4 78 34 L78 60 Q78 84 50 92 Q22 84 22 60 Z"/><path d="M50 34 V86" stroke="#fff" stroke-width="6" opacity=".55"/><rect x="34" y="50" width="32" height="7" fill="#fff" opacity=".55"/>',
      fascist: () => '<path fill="currentColor" d="M8 74 L8 40 Q8 30 22 34 L92 52 Q96 54 92 60 L92 74 Q92 82 84 82 L16 82 Q8 82 8 74 Z"/><circle cx="30" cy="62" r="6" fill="#fff" opacity=".55"/><circle cx="56" cy="66" r="5" fill="#fff" opacity=".55"/><circle cx="76" cy="62" r="4" fill="#fff" opacity=".55"/>',
      dictator: () => '<ellipse cx="50" cy="50" rx="42" ry="24" transform="rotate(-30 50 50)" fill="currentColor"/><path d="M26 66 L74 34 M40 46 L36 58 M50 40 L46 52 M60 34 L56 46" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>'
    },
    alien: {
      liberal: () => '<circle cx="50" cy="40" r="26" fill="currentColor"/><circle cx="41" cy="38" r="4" fill="#fff"/><circle cx="59" cy="38" r="4" fill="#fff"/><path d="M40 50 Q50 58 60 50" stroke="#fff" stroke-width="3" fill="none"/><path d="M24 92 Q24 66 50 66 Q76 66 76 92 Z" fill="currentColor"/>',
      fascist: () => '<path fill="currentColor" d="M50 8 Q86 8 86 46 Q86 70 62 90 L50 94 L38 90 Q14 70 14 46 Q14 8 50 8 Z"/><ellipse cx="34" cy="46" rx="12" ry="7" transform="rotate(25 34 46)" fill="#fff" opacity=".85"/><ellipse cx="66" cy="46" rx="12" ry="7" transform="rotate(-25 66 46)" fill="#fff" opacity=".85"/><path d="M42 72 Q50 76 58 72" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/>',
      dictator: () => '<ellipse cx="50" cy="58" rx="42" ry="14" fill="currentColor"/><path d="M26 56 Q26 24 50 24 Q74 24 74 56 Z" fill="currentColor" opacity=".7"/><circle cx="22" cy="62" r="3" fill="#fff"/><circle cx="50" cy="66" r="3" fill="#fff"/><circle cx="78" cy="62" r="3" fill="#fff"/><path d="M30 76 L18 94 M50 72 V94 M70 76 L82 94" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>'
    },
    mob: {
      liberal: () => '<path fill="currentColor" d="M50 6 L88 20 V50 Q88 78 50 94 Q12 78 12 50 V20 Z"/><path d="M50 26 L56 44 L76 44 L60 56 L66 74 L50 62 L34 74 L40 56 L24 44 L44 44 Z" fill="#fff" opacity=".75"/>',
      fascist: () => '<ellipse cx="50" cy="66" rx="42" ry="10" fill="currentColor"/><path d="M24 64 Q24 24 50 24 Q76 24 76 64 Z" fill="currentColor"/><rect x="24" y="48" width="52" height="8" fill="#fff" opacity=".55"/>',
      dictator: () => '<path fill="currentColor" d="M14 40 L30 40 L36 14 H64 L70 40 H86 V52 H14 Z"/><ellipse cx="50" cy="70" rx="40" ry="10" fill="currentColor"/><rect x="34" y="40" width="32" height="6" fill="#fff" opacity=".55"/>'
    },
    lizard: {
      liberal: () => gOlive(),
      fascist: () => '<path fill="currentColor" d="M92 20 Q70 10 62 30 L40 40 Q24 40 18 56 L8 60 L16 68 L30 66 Q46 70 58 60 L68 52 Q80 52 84 40 L96 38 Z"/><circle cx="72" cy="26" r="3" fill="#fff"/><path d="M30 66 L24 84 M46 66 L44 86 M58 58 L66 78" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
      dictator: () => gCrown()
    }
  };
  let TH = 'hitler';
  const svg = (name, cls) => '<svg class="sd-ico ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true">' + ((OV[TH] && OV[TH][name]) || G[name])() + '</svg>';

  function art() {
    const card = (x, y, rot, fill, emblem, label) =>
      '<g transform="rotate(' + rot + ' ' + (x + 30) + ' ' + (y + 42) + ')">' +
      '<rect x="' + x + '" y="' + y + '" width="60" height="84" rx="6" fill="#efe2c4" stroke="#1f1a14" stroke-width="2"/>' +
      '<rect x="' + (x + 5) + '" y="' + (y + 5) + '" width="50" height="58" rx="3" fill="' + fill + '"/>' +
      '<g color="#efe2c4" transform="translate(' + (x + 6) + ' ' + (y + 8) + ') scale(.48)">' + emblem + '</g>' +
      '<text x="' + (x + 30) + '" y="' + (y + 76) + '" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="11" text-anchor="middle" fill="#1f1a14" letter-spacing="1">' + label + '</text></g>';
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<g opacity=".18" fill="#fff">' + Array.from({ length: 12 }, (_, i) => '<path d="M100 62 L' + (100 + 160 * Math.cos(i * Math.PI / 6)) + ' ' + (62 + 160 * Math.sin(i * Math.PI / 6)) + ' L' + (100 + 160 * Math.cos(i * Math.PI / 6 + 0.22)) + ' ' + (62 + 160 * Math.sin(i * Math.PI / 6 + 0.22)) + ' Z"/>').join('') + '</g>' +
      card(30, 6, -12, '#2f63b8', gOlive(), 'LIBERAL') +
      card(110, 6, 12, '#c8372d', gCobra(), 'FASCIST') +
      '<g transform="translate(60 97) rotate(-3 40 12)"><rect width="80" height="24" rx="4" fill="#e2b23c" stroke="#1f1a14" stroke-width="2.5"/><rect x="4" y="4" width="72" height="16" rx="2" fill="none" stroke="#1f1a14" stroke-width="1.2"/>' +
      '<text x="40" y="17" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="13" text-anchor="middle" fill="#1f1a14" letter-spacing="2">PRESIDENT</text></g></svg>';
  }

  // ---------------------------------------------------------------- local phone state
  let roleOpen = false, roleTimer = null;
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
    if (!type) return '<div class="sd-policy back ' + (cls || '') + '"><div class="sd-policy-in"><span>' + esc(up('policy')) + '</span></div></div>';
    const team = teamOf(t, type);
    return '<div class="sd-policy ' + type + ' ' + (cls || '') + '"><div class="sd-policy-in">' + svg(type) + '</div><div class="sd-policy-label">' + esc(up(team.member)) + '</div></div>';
  }
  function ballot(t, ja, cls, attrs) {
    return '<div class="sd-ballot ' + (ja ? 'ja' : 'nein') + ' ' + (cls || '') + '"' + (attrs || '') + '><div class="sd-ballot-in"><span>' + esc(up(ja ? t.ja : t.nein)) + '</span></div></div>';
  }
  function placard(t, kind, extra) {
    return '<span class="sd-placard ' + kind + ' ' + (extra || '') + '">' + esc(up(kind === 'pres' ? t.president : t.chancellor)) + '</span>';
  }
  function roleCard(t, role, cls) {
    const party = role === 'liberal' ? 'liberal' : 'fascist';
    return '<div class="sd-rolecard ' + role + ' ' + (cls || '') + '"><div class="sd-rc"><div class="sd-rc-top">' + esc(up('Secret role')) + '</div>' +
      '<div class="sd-rc-art">' + svg(role) + '</div><div class="sd-rc-name">' + esc(up(roleName(t, role))) + '</div>' +
      '<div class="sd-rc-team">' + esc(teamOf(t, party).team) + '</div></div></div>';
  }
  function partyCard(t, party, cls) {
    return '<div class="sd-rolecard party ' + party + ' ' + (cls || '') + '"><div class="sd-rc"><div class="sd-rc-top">' + esc(up('Party membership')) + '</div>' +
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
    const tracker = '<div class="sd-tracker"><span class="sd-tracker-l">' + esc(up('Election tracker')) + '</span>' +
      [1, 2, 3].map((i) => '<span class="sd-tdot' + (v.tracker >= i ? ' on' : '') + (i === 3 ? ' chaos' : '') + '">' + (i === 3 ? '!' : '') + '</span>').join('<span class="sd-tline"></span>') +
      '<span class="sd-tracker-r">3 = chaos</span></div>';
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
    if (!tag && !s.alive) tag = '<span class="sd-tl dead">' + (s.left ? 'LEFT' : 'EXECUTED') + '</span>';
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
    if (!items.length) return '<div class="sd-hist-empty">No governments yet</div>';
    return items.map((h) => {
      if (h.chaos) return '<div class="sd-hist chaos"><span class="sd-hist-chaos">CHAOS</span><span class="sd-hist-pol ' + h.policy + '"></span></div>';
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
        s.kicker = 'NIGHT'; s.head = 'Close your eyes'; s.tone = 'night';
        s.sub = 'One person reads this out loud, slowly:';
        s.body = '<ol class="sd-script">' + nightScript(t, v.knowsRule).map((x) => '<li>' + x + '</li>').join('') + '</ol>' +
          '<div class="sd-nightfoot">' + (v.timerEnds ? '<span class="sd-nightclock">Morning in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span></span>' : '') +
          (api && api.isController ? '<button class="btn btn-primary sd-wake" data-act="wake">Wake up everyone</button>' : '') + '</div>';
        break;
      }
      case 'roles':
        s.kicker = 'TOP SECRET'; s.head = 'Check your secret role';
        s.sub = 'Tap the card on your phone. Keep it hidden from everyone.';
        s.body = '<div class="sd-envelopes"><div class="sd-env"></div><div class="sd-env"></div><div class="sd-env"></div></div><div class="sd-count">' + v.readyCount + ' / ' + v.voterCount + ' ready</div>';
        break;
      case 'nominate':
        s.kicker = 'ROUND ' + (v.history.length + 1); s.head = P + ' is choosing a ' + esc(t.chancellor);
        s.sub = 'The ' + esc(t.president) + ' nominates one player. Then everyone votes.';
        s.body = govPair(v, { cand: true });
        break;
      case 'discuss':
        s.kicker = 'NOMINATION'; s.head = 'Discuss!';
        s.sub = P + ' nominated ' + C + ' for ' + esc(t.chancellor) + '. Voting opens in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span>';
        s.body = govPair(v, { cand: true });
        break;
      case 'vote':
        s.kicker = 'ELECTION'; s.head = 'Vote!'; s.tone = 'vote';
        s.sub = 'Should ' + P + ' and ' + C + ' form a ' + esc(t.government) + '? Vote on your phone.';
        s.body = govPair(v, { cand: true }) + '<div class="sd-count">' + v.votedCount + ' / ' + v.voterCount + ' voted</div>';
        break;
      case 'legPres':
        s.kicker = 'LEGISLATIVE SESSION'; s.head = 'The ' + esc(t.president) + ' is choosing';
        s.sub = P + ' draws 3 policies and secretly discards 1. No talking!';
        s.body = '<div class="sd-hand3"><div class="sd-hc">' + policyCard(t, null) + '</div><div class="sd-hc">' + policyCard(t, null) + '</div><div class="sd-hc">' + policyCard(t, null) + '</div></div>';
        break;
      case 'legChan':
        s.kicker = 'LEGISLATIVE SESSION'; s.head = 'The ' + esc(t.chancellor) + ' is choosing';
        s.sub = C + ' enacts 1 of the 2 policies.' + (v.vetoRefused ? ' The veto was refused.' : v.vetoUnlocked ? ' Veto is unlocked.' : '');
        s.body = '<div class="sd-hand2"><div class="sd-hc">' + policyCard(t, null) + '</div><div class="sd-hc">' + policyCard(t, null) + '</div></div>';
        break;
      case 'veto':
        s.kicker = 'VETO PROPOSED'; s.head = 'Veto?'; s.tone = 'veto';
        s.sub = C + ' wants to throw out both policies. Does ' + P + ' agree?';
        s.body = '<div class="sd-bigico veto">' + svg('veto') + '</div>';
        break;
      case 'power': {
        const pw = t.powers[v.power.type];
        s.kicker = 'EXECUTIVE POWER'; s.head = esc(pw.name); s.tone = 'power';
        if (v.power.type === 'investigate') s.sub = v.power.target ? P + ' investigated ' + nmE(v, v.power.target) + '. Only the ' + esc(t.president) + ' saw their party.' : P + ' is choosing who to investigate.';
        else if (v.power.type === 'peek') s.sub = P + ' is secretly looking at the top 3 policies.';
        else if (v.power.type === 'special') s.sub = P + ' is choosing the next ' + esc(t.president) + '.';
        else s.sub = P + ' must choose a player to execute.';
        s.body = '<div class="sd-bigico ' + v.power.type + '">' + svg(v.power.type) + '</div>';
        break;
      }
      case 'pause': {
        const p = v.pause;
        if (p.kind === 'vote') {
          s.kicker = 'THE VOTES ARE IN'; s.tone = p.passed ? 'yes' : 'no';
          s.head = '<span class="sd-stamp ' + (p.passed ? 'yes' : 'no') + '">' + (p.passed ? 'ELECTED' : 'REJECTED') + '</span>';
          s.sub = esc(t.ja) + ' ' + p.ja + ' · ' + esc(t.nein) + ' ' + p.nein + (p.passed ? '. ' + P + ' and ' + C + ' take office.' : '. The election tracker moves.');
          s.body = v.showVotes ? govPair(v, { cand: !p.passed }) : '<div class="sd-tally">' + ballot(t, true) + '<b>' + p.ja + '</b>' + ballot(t, false) + '<b>' + p.nein + '</b></div>';
        } else if (p.kind === 'enact') {
          const team = teamOf(t, p.policy);
          s.kicker = p.chaos ? 'CHAOS! THREE FAILED ELECTIONS' : 'NEW LAW';
          s.head = esc(team.policy) + ' enacted'; s.tone = p.policy;
          s.sub = p.chaos ? 'The top policy was enacted. Term limits are reset.' : 'The ' + esc(t.chancellor) + ' signed it into law.';
          s.body = '<div class="sd-slam">' + policyCard(t, p.policy, 'big') + '</div>';
        } else if (p.kind === 'veto') {
          s.kicker = 'VETO'; s.head = 'Both policies thrown out'; s.tone = 'veto';
          s.sub = 'The election tracker moves.';
          s.body = '<div class="sd-bigico veto">' + svg('veto') + '</div>';
        } else if (p.kind === 'execute') {
          const vic = seatOf(v, p.target);
          s.kicker = 'EXECUTION'; s.head = nmE(v, p.target) + ' was executed'; s.tone = 'execute';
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
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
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
      '<div class="sd-over-hist"><div class="sd-over-hist-k">GOVERNMENT HISTORY</div><div class="sd-hists over" style="flex-wrap:wrap;justify-content:center;overflow:visible;max-width:1500px">' + historyHtml(v, 99) + '</div></div>' +
      (api.isController ? '<div class="sd-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  // TV sound: compare the last view with this one. Never on the first render, at most two per update.
  // The shell re-renders the same view on room updates, so each view object plays once.
  let soundedView = null;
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
    if (!out.length && v.phase !== p.phase) add('whoosh'); // quietPhases: the game picks its own phase sounds
    out.forEach((n) => api.sfx(n));
  }
  function tv(el, v, api) {
    TH = v.theme || 'hitler';
    const t = v.theme;
    tvSounds(v, api);
    if (v.phase === 'over') {
      api.render(el, '<div class="sd-tv sd-skin-themed phase-over">' + overTv(v, api) + '</div>');
      return;
    }
    const st = stageFor(v, api);
    const isFresh = fresh(v, api);
    const last = v.log.length ? v.log[v.log.length - 1] : '';
    const ctrl = api.isController && v.phase !== 'night'
      ? '<div class="sd-ctrl">' + (v.phase === 'pause' ? '<button class="btn btn-ghost btn-sm" data-act="advance">Continue ›</button>'
        : '<button class="btn btn-ghost btn-sm" data-act="forceSkip" data-confirm="Skip this step? Someone may be stuck.">Skip step</button>') + '</div>' : '';
    api.render(el, '<div class="sd-tv sd-skin-themed phase-' + v.phase + '">' +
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
    const intel = me.intel.length ? '<div class="sd-intel"><b>Your investigations</b>' + me.intel.map((x) => '<div>' + nmE(v, x.target) + ' is <em class="sd-k ' + x.party + '">' + esc(teamOf(t, x.party).party) + '</em></div>').join('') + '</div>' : '';
    return '<div class="sd-secret' + (dock ? ' dock' : ' big') + (roleOpen ? ' open' : '') + '">' +
      '<button class="sd-secret-cover" data-sd-role><span class="sd-seal">TOP SECRET</span><span class="sd-secret-cta">' + (dock ? 'Your secret role' : 'Tap to see your secret role') + '</span>' +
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
      if (!ok) why = !s.alive ? (s.left ? 'Left' : 'Executed') : s.president ? v.theme.president : s.termLimited ? 'Term limited' : 'Already checked';
      return '<button class="sd-pp' + (sel === s.id ? ' on' : '') + '"' + (ok ? ' data-sd-pick="' + s.id + '" data-sd-label="' + esc(label(s.name)) + '"' : ' disabled') + '>' +
        PG.avatar(s) + '<span class="sd-pp-name">' + esc(s.name) + '</span>' + (why ? '<small>' + esc(why) + '</small>' : '') + '</button>';
    }).join('');
    const selSeat = sel ? seatOf(v, sel) : null;
    if (selSeat && !ids.includes(selSeat.id)) return playerPicker(v, ids, all, key + 'x', act, field, verb);
    return '<div class="sd-picker" data-sd-group="' + key + '">' + list + '</div>' +
      '<button class="btn btn-primary btn-big btn-block sd-go" data-sd-go="' + key + '" data-sd-field="' + field + '" data-act="' + act + '"' +
      (selSeat ? ' data-' + field + '="' + selSeat.id + '"' : ' disabled') + '>' + esc(selSeat ? label(selSeat.name) : 'Pick a player') + '</button>';
  }
  function cardPicker(v, cards, key, act, verb, help) {
    const t = v.theme;
    const sel = pickedFor(key);
    return '<div class="sd-cardpick n' + cards.length + '" data-sd-group="' + key + '">' + cards.map((c, i) =>
      '<button class="sd-cp' + (String(sel) === String(i) ? ' on' : '') + '" data-sd-pick="' + i + '" data-sd-label="' + esc(verb + ' this ' + teamOf(t, c).member + ' policy') + '">' + policyCard(t, c) + '</button>').join('') + '</div>' +
      '<p class="sd-help">' + help + '</p>' +
      '<button class="btn btn-primary btn-big btn-block sd-go" data-sd-go="' + key + '" data-sd-field="index" data-act="' + act + '"' +
      (sel !== null ? ' data-index="' + sel + '"' : ' disabled') + '>' + (sel !== null && cards[sel] ? esc(verb + ' this ' + teamOf(t, cards[sel]).member + ' policy') : 'Tap a card') + '</button>';
  }
  function govStrip(v) {
    const t = v.theme;
    if (!v.president || v.phase === 'roles') return '';
    const p = seatOf(v, v.president), c = v.chancellor ? seatOf(v, v.chancellor) : null;
    return '<div class="sd-govstrip"><div>' + PG.avatar(p) + '<span><small>' + esc(up(t.president)) + '</small>' + esc(p.name) + '</span></div>' +
      '<div>' + (c ? PG.avatar(c) : '<span class="sd-gov-empty sm">?</span>') + '<span><small>' + (c && !chancellorElected(v) ? 'NOMINEE' : esc(up(t.chancellor))) + '</small>' + (c ? esc(c.name) : '...') + '</span></div></div>';
  }
  function miniTracks(v) {
    const t = v.theme;
    const pips = (n, goal, cls) => Array.from({ length: goal }, (_, i) => '<span class="sd-pip ' + cls + (i < n ? ' on' : '') + '"></span>').join('');
    return '<div class="sd-mini"><div class="sd-mini-row"><span class="sd-mini-l liberal">' + svg('liberal') + v.lib + '/' + v.libGoal + '</span>' + pips(v.lib, v.libGoal, 'liberal') + '</div>' +
      '<div class="sd-mini-row"><span class="sd-mini-l fascist">' + svg('fascist') + v.fas + '/' + v.fasGoal + '</span>' + pips(v.fas, v.fasGoal, 'fascist') + '</div>' +
      '<div class="sd-mini-meta">Tracker <b>' + v.tracker + '/3</b> · Draw <b>' + v.drawCount + '</b> · Discard <b>' + v.discardCount + '</b></div></div>';
  }
  function voteResults(v, full) {
    const t = v.theme;
    const lv = v.lastVote;
    if (!lv) return '';
    const list = lv.votes && full ? '<div class="sd-vlist">' + lv.votes.map((x) => { const s = seatOf(v, x.id); return '<div class="sd-vrow">' + PG.avatar(s) + '<span>' + esc(s.name) + '</span>' + ballot(t, x.ja, 'xs') + '</div>'; }).join('') + '</div>' : '';
    return '<div class="sd-vresult ' + (lv.passed ? 'yes' : 'no') + '"><div class="sd-stamp sm ' + (lv.passed ? 'yes' : 'no') + '">' + (lv.passed ? 'ELECTED' : 'REJECTED') + '</div>' +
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
        if (!me) return banner('TOP SECRET', 'Players are checking their roles') + wait(v.readyCount + ' of ' + v.voterCount + ' ready');
        return banner('TOP SECRET', 'Your secret role') + secretPanel(v, false) +
          (me.ready ? wait('Waiting for everyone (' + v.readyCount + '/' + v.voterCount + ')') : '<button class="btn btn-primary btn-big btn-block" data-act="ready">I\'ve seen my role</button>');
      case 'night': {
        // Everyone sees the same dark screen. Only a player who opens their eyes gets the team button.
        const wake = api.isHost ? '<button class="btn btn-ghost btn-block sd-wakebtn" data-act="wake">Wake up everyone</button>' : '';
        const clock = v.timerEnds ? '<div class="sd-night-clock">Morning in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span></div>' : '';
        const script = api.isHost && api.mode === 'phones' ? '<ol class="sd-script ph">' + nightScript(t, v.knowsRule).map((x) => '<li>' + x + '</li>').join('') + '</ol>' : '';
        let team = '';
        if (me && me.opensEyes && me.alive) {
          const list = me.knows.map((k) => '<div class="sd-nt-row">' + PG.avatar(seatOf(v, k.id)) + '<span>' + esc(nm(v, k.id)) + '</span><em class="sd-k ' + k.role + '">' + svg(k.role) + esc(roleName(t, k.role)) + '</em></div>').join('');
          team = '<div class="sd-nightteam' + (teamOpen ? ' open' : '') + '"><button class="btn btn-big btn-block sd-teambtn" data-sd-team>Show my team</button>' +
            '<div class="sd-nt-body" data-sd-team>' + (list || '<div class="sd-nt-row">Nobody else</div>') + '<div class="sd-secret-hide">Tap to hide. Then close your eyes.</div></div></div>';
        }
        return '<div class="sd-night"><div class="sd-night-moon"></div><div class="sd-night-t">Eyes closed</div>' +
          '<p class="sd-night-p">' + (team ? 'When you are told to open your eyes, tap Show my team.' : 'Wait for the signal. Keep your phone to yourself.') + '</p>' + clock + team + '</div>' + script + wake;
      }
      case 'nominate':
        if (me && me.isPres) return banner('YOU ARE THE ' + esc(up(t.president)), 'Nominate a ' + esc(t.chancellor), 'gold') +
          playerPicker(v, v.eligible, v.seats.filter((s) => s.id !== me.id), key, 'nominate', 'target', 'Nominate');
        return banner('ROUND ' + (v.history.length + 1), P + ' is choosing a ' + esc(t.chancellor)) + govStrip(v) + wait('Talk it over while you wait');
      case 'discuss':
        return banner('DISCUSS', P + ' nominated ' + C) + govStrip(v) +
          '<div class="sd-ph-timer">Voting opens in <span class="sd-timer" data-ends="' + v.timerEnds + '"></span></div>' +
          ((me && me.isPres) || api.isHost ? '<button class="btn btn-primary btn-block" data-act="startVote">Start the vote now</button>' : '');
      case 'vote':
        if (!alive) return banner('ELECTION', 'Everyone is voting') + govStrip(v) + wait(v.votedCount + ' of ' + v.voterCount + ' voted');
        return banner('VOTE', 'Should ' + P + ' and ' + C + ' lead?', 'vote') + govStrip(v) +
          '<div class="sd-ballots">' + ballot(t, true, 'big' + (me.vote === true ? ' on' : me.vote === false ? ' off' : ''), ' data-act="vote" data-ja="1" role="button"') +
          ballot(t, false, 'big' + (me.vote === false ? ' on' : me.vote === true ? ' off' : ''), ' data-act="vote" data-ja="0" role="button"') + '</div>' +
          '<p class="sd-help center">' + (me.vote === null ? 'Your vote is secret until everyone has voted.' : 'You voted ' + esc(me.vote ? t.ja : t.nein) + ' You can change it until the last vote is in. (' + v.votedCount + '/' + v.voterCount + ')') + '</p>';
      case 'legPres':
        if (me && me.isPres && me.hand) return banner('LEGISLATIVE SESSION', 'Discard one policy', 'gold') +
          cardPicker(v, me.hand, key, 'discard', 'Discard', 'The other 2 go to ' + C + '. No talking!');
        return banner('LEGISLATIVE SESSION', P + ' is choosing policies') + govStrip(v) + wait('No talking during the session');
      case 'legChan':
        if (me && me.isChan && me.hand) return banner('LEGISLATIVE SESSION', 'Enact one policy', 'gold') +
          cardPicker(v, me.hand, key, 'enact', 'Enact', 'The other one is discarded.' + (v.vetoRefused ? ' The ' + esc(t.president) + ' refused your veto.' : '')) +
          (me.canVeto ? '<button class="btn btn-red btn-block sd-vetobtn" data-act="proposeVeto" data-confirm="Propose a veto? If the ' + esc(t.president) + ' agrees, both policies are discarded.">Propose a veto</button>' : '');
        if (me && me.isPres) return banner('LEGISLATIVE SESSION', 'You passed 2 policies to ' + C) + govStrip(v) + wait('Waiting for the ' + esc(t.chancellor));
        return banner('LEGISLATIVE SESSION', C + ' is choosing a policy') + govStrip(v) + wait('No talking during the session');
      case 'veto':
        if (me && me.isPres) return banner('VETO PROPOSED', C + ' wants to veto', 'red') +
          '<div class="sd-cardpick n2 static">' + (me.hand || []).map((c) => '<div class="sd-cp">' + policyCard(t, c) + '</div>').join('') + '</div>' +
          '<p class="sd-help center">Agree and both policies are discarded. The election tracker moves.</p>' +
          '<div class="row"><button class="btn btn-green btn-big grow" data-act="vetoReply" data-accept="1">Agree</button><button class="btn btn-red btn-big grow" data-act="vetoReply" data-accept="0">Refuse</button></div>';
        return banner('VETO PROPOSED', C + ' asked ' + P + ' for a veto') + govStrip(v) + wait('Waiting for the ' + esc(t.president));
      case 'power': {
        const pw = t.powers[v.power.type];
        if (me && me.isPres) {
          const others = v.seats.filter((s) => s.id !== me.id);
          if (v.power.type === 'investigate') {
            if (me.result) return banner('INVESTIGATION RESULT', nmE(v, me.result.target) + ' is…', 'gold') +
              '<div class="sd-result">' + partyCard(t, me.result.party) + '</div><p class="sd-help center">Only you saw this. You may tell the truth, or not.</p>' +
              '<button class="btn btn-primary btn-big btn-block" data-act="powerDone">Done</button>';
            return banner(esc(up(pw.name)), 'Who do you want to investigate?', 'gold') +
              '<p class="sd-help">You will see their party card. Each player can be investigated once.</p>' + playerPicker(v, v.powerTargets, others, key, 'investigate', 'target', 'Investigate');
          }
          if (v.power.type === 'peek') return banner(esc(up(pw.name)), 'The next 3 policies', 'gold') +
            '<div class="sd-cardpick n3 static">' + (me.peek || []).map((c) => '<div class="sd-cp">' + policyCard(t, c) + '</div>').join('') + '</div>' +
            '<p class="sd-help center">Top of the deck on the left. Only you see this.</p><button class="btn btn-primary btn-big btn-block" data-act="powerDone">Done</button>';
          if (v.power.type === 'special') return banner(esc(up(pw.name)), 'Pick the next ' + esc(t.president), 'gold') +
            '<p class="sd-help">After their turn, the order goes back to normal.</p>' + playerPicker(v, v.powerTargets, others, key, 'special', 'target', (name) => 'Make ' + name + ' ' + t.president);
          return banner(esc(up(pw.name)), 'Choose a player to execute', 'red') +
            '<p class="sd-help">They are out of the game. If they are ' + esc(t.leader) + ', the ' + esc(t.liberal.team) + ' win.</p>' + playerPicker(v, v.powerTargets, others, key, 'execute', 'target', 'Execute');
        }
        if (v.power.type === 'investigate' && v.power.target) return banner(esc(up(pw.name)), P + ' investigated ' + nmE(v, v.power.target)) + wait('Waiting for the ' + esc(t.president));
        return banner('EXECUTIVE POWER', esc(pw.name)) + '<p class="sd-help center">' + esc(pw.desc) + '</p>' + wait(nm(v, v.president) + ' is deciding');
      }
      case 'pause': {
        const p = v.pause;
        const skip = api.isHost ? '<p class="center"><button class="link-btn" data-act="advance">Continue ›</button></p>' : '';
        if (p.kind === 'vote') return banner('THE VOTES ARE IN', p.passed ? P + ' and ' + C + ' are elected' : 'The ' + esc(t.government) + ' was rejected', p.passed ? 'green' : 'red') + voteResults(v, api.mode === 'phones') + skip;
        if (p.kind === 'enact') return banner(p.chaos ? 'CHAOS!' : 'NEW LAW', esc(teamOf(t, p.policy).policy) + ' enacted', p.policy) + '<div class="sd-slam ph">' + policyCard(t, p.policy, 'big') + '</div>' + skip;
        if (p.kind === 'veto') return banner('VETO', 'Both policies were thrown out', 'red') + skip;
        if (p.kind === 'execute') {
          const meDead = me && me.id === p.target;
          return banner('EXECUTION', meDead ? 'You were executed' : nmE(v, p.target) + ' was executed', 'red') +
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
      '<div class="sd-section">Government history</div><div class="sd-hists ph">' + historyHtml(v, 99) + '</div>' +
      (api.isHost ? '<div class="row" style="margin:14px 0"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
      '<div class="sd-section">Everyone\'s roles</div><div class="sd-endlist">' + v.seats.map((s) => '<div class="sd-endrow ' + s.role + '">' + PG.avatar(s) + '<span>' + esc(s.name) + (me && s.id === me.id ? ' (you)' : '') + '</span>' +
        '<em class="sd-k ' + s.role + '">' + svg(s.role) + esc(roleName(t, s.role)) + '</em></div>').join('') + '</div>';
  }
  function phone(el, v, api) {
    TH = v.theme || 'hitler';
    const t = v.theme, me = v.me;
    const alive = me && me.alive;
    if (v.phase === 'over') { api.render(el, '<div class="sd-ph">' + phoneOver(v, api) + '</div>'); return; }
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
        html += '<details class="sd-histbox" open><summary>Government history</summary><div class="sd-hists ph">' + historyHtml(v, 10) + '</div></details>';
        html += '<div class="sd-logbox"><div class="sd-section" style="margin:0 0 4px">What happened</div>' + v.log.slice().reverse().map((x) => '<div>' + esc(x) + '</div>').join('') + '</div>';
      } else {
        html += miniTracks(v);
      }
    }
    if (api.isHost && v.phase !== 'pause' && v.phase !== 'night') html += '<p class="center"><button class="link-btn" data-act="forceSkip" data-confirm="Skip this step? Use this if someone is stuck or away.">Host: skip this step</button></p>';
    if (alive && v.phase !== 'roles' && v.phase !== 'night') html += '<div class="sd-dock-space"></div>' + secretPanel(v, true);
    api.render(el, '<div class="sd-ph' + (phonesOnly ? ' phones' : '') + '">' + html + '</div>');
  }

  PG.register('secret', { art, tv, phone, mood: 'tense', quietPhases: true });
})();
