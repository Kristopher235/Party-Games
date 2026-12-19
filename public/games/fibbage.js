// Fibbage screens, three modes: Trivia, About You, Definitions. Rounds cycle
// through the checked modes in order.
// TV = the shared board (entries stay anonymous and the truth unmarked until
// the reveal). Phone = write something, then vote (or, as the About You star,
// pick a favorite).
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="fb-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const MODE_LABEL = { trivia: 'Trivia', aboutyou: 'About You', definitions: 'Definitions' };
  const modeLabel = (v) => MODE_LABEL[v.mode] || 'Trivia';
  const cap = (t) => (t ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : '');
  const roundKicker = (v) => 'Round ' + v.round + ' of ' + v.rounds + ' · ' + modeLabel(v);
  // Rank movement vs the standings at the start of this round: green up,
  // red down, grey dash for no change. Null move (round 1) shows nothing.
  function moveChip(s, big) {
    if (!s || s.move === null || s.move === undefined) return '';
    const fs = big ? 'calc(var(--u) * 1.4)' : '15px';
    if (s.move > 0) return '<span class="fb-up" style="font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u25b2' + s.move + '</span>';
    if (s.move < 0) return '<span class="fb-down" style="font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u25bc' + (-s.move) + '</span>';
    return '<span class="fb-same" style="font-weight:900;font-size:' + fs + ';min-width:1.9em;text-align:right;flex:none;white-space:nowrap">\u2013</span>';
  }

  // Stock lines for the "Random" button (same pools the test bots use).
  const STOCK = {
    trivia: [
      'Definitely the moon', 'A haunted toaster', 'Three raccoons in a trench coat', 'The void, probably',
      "Grandma's secret recipe", 'Free pizza', 'A goose with a knife', 'Exactly three bees',
      'Not again, Kevin', 'A suspicious amount of glitter', 'Probably taxes', 'The last slice of pizza',
      'A cursed sock puppet', 'My therapist knows why', 'The Wi-Fi password', 'A raccoon with a knife',
      'A haunted Roomba', 'The floor is lava', 'Vibes', 'A cursed USB cable',
      'The ghost in the walls', 'A haunted vending machine', 'The raccoon mafia', 'A very cursed burrito',
      'A clown in the vents', 'A sad clown', "Mom's meatloaf", 'Crocs with socks',
      'A strongly worded letter', 'The divorce lawyer\'s business card', 'Whatever the raccoons want',
      'Their secret third fridge', 'A collection of 47 traffic cones', 'Definitely not my fault'
    ],
    aboutyou: [
      'Their secret third fridge', 'A collection of 47 traffic cones', 'Definitely the couch cushions',
      'Three raccoons in a trench coat', 'A haunted air fryer', 'Whatever the raccoons want',
      'Their browser history, but worse', 'A cursed sock puppet', 'The void, probably',
      'Grandma\'s secret recipe', 'Free pizza', 'A goose with a knife', 'Exactly three bees',
      'Not again, Kevin', 'A suspicious amount of glitter', 'Their ex\'s new boyfriend',
      'A very disappointed grandma', 'The last slice of pizza', 'A forbidden snack',
      'My therapist knows why', 'A divorce lawyer\'s business card', 'The Wi-Fi password',
      'A raccoon with a knife', 'A haunted Roomba', 'The floor is lava', 'Vibes',
      'A cursed USB cable', 'The ghost in the walls', 'A suspiciously specific dream',
      'A haunted vending machine', 'The raccoon mafia', 'A very cursed burrito',
      'My own reflection, judging me', 'A clown in the vents', 'The last person you\'d expect',
      'A sad clown', 'Probably taxes', 'Mom\'s meatloaf', 'A strongly worded letter',
      'Crocs with socks', 'A haunted toaster', 'Definitely not my fault'
    ],
    definitions: [
      'The sound a kettle makes just before it boils.',
      'A folk dance from the north of England.',
      'A small coin once used to pay ferrymen.',
      'The first course of a medieval banquet.',
      'A knot used by sailors to tie two ropes together.',
      'A unit of measurement for the weight of spices.',
      'A game played with stones on a beach at low tide.',
      'The smell of rain on hot pavement in summer.',
      'A tool for mending fishing nets.',
      'A dance performed at weddings in the north.',
      'A breed of dog from the Scottish Highlands.',
      'A traditional dish served with butter at harvest festivals.',
      'A unit equal to roughly three handspans.',
      'A charm worn by sailors for good luck.',
      'A measure for the depth of wells.',
      'A young animal, before it grows its adult coat.'
    ]
  };
  function randomLine(mode) {
    const list = STOCK[mode] || STOCK.trivia;
    return list[Math.floor(Math.random() * list.length)];
  }

  // Logo (Dec 2026 set): Case card. A case file card with a big terracotta FIB stamp.
  // Fills the hub tile like the original six: 200x125 viewBox, no frame, lettering as paths.
  function art() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 125" role="img" aria-label="Fibbage"><g transform="rotate(-4 100 64)"><rect x="16" y="16" width="168" height="98" rx="7" fill="#00474e" opacity=".45" transform="translate(0 5)"/><rect x="16" y="16" width="168" height="98" rx="7" fill="#EDF6F9"/><path d="M16 23 A7 7 0 0 1 23 16 H177 A7 7 0 0 1 184 23 V32 H16 Z" fill="#83C5BE"/><path d="M16 46 H184" stroke="#E29578" stroke-opacity=".5" stroke-width="1.5"/><path d="M30 58 h120" stroke="#006D77" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/><path d="M30 72 h138" stroke="#006D77" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/><path d="M30 86 h92" stroke="#006D77" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/><path d="M30 100 h60" stroke="#006D77" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/><path d="M34 34 V8 a7 7 0 0 1 14 0 V30 a3.5 3.5 0 0 1 -7 0 V13" fill="none" stroke="#FFDDD2" stroke-width="3.4" stroke-linecap="round"/><path d="M131.04 41.10C132.71 41.10 133.90 40.08 134.08 38.53H132.24C132.12 39.15 131.70 39.52 131.07 39.52C130.18 39.52 129.70 38.87 129.70 37.73C129.70 36.58 130.19 35.92 131.07 35.92C131.70 35.92 132.13 36.30 132.24 36.92H134.08C133.90 35.37 132.71 34.34 131.04 34.34C129.25 34.34 127.86 35.54 127.86 37.73C127.86 39.90 129.25 41.10 131.04 41.10ZM134.25 41.0H136.25L136.57 39.92H138.76L139.07 41.0H141.12L138.91 34.45H136.44ZM136.99 38.51 137.01 38.45C137.24 37.66 137.46 36.90 137.68 36.10C137.89 36.90 138.11 37.66 138.33 38.45L138.35 38.51ZM144.22 41.10C145.99 41.10 147.01 40.32 147.01 38.95C147.01 37.90 146.37 37.32 144.87 37.04L144.34 36.95C143.66 36.82 143.37 36.66 143.37 36.35C143.37 36.02 143.73 35.78 144.24 35.78C144.79 35.78 145.15 36.06 145.19 36.52H146.87C146.83 35.15 145.84 34.34 144.20 34.34C142.61 34.34 141.53 35.19 141.53 36.43C141.53 37.40 142.21 38.08 143.48 38.32L144.13 38.44C144.87 38.58 145.20 38.77 145.20 39.08C145.20 39.43 144.82 39.66 144.24 39.66C143.58 39.66 143.16 39.35 143.13 38.82H141.41C141.41 40.29 142.40 41.10 144.22 41.10ZM147.64 41.0H152.71V39.45H149.47V38.47H152.46V36.98H149.47V35.99H152.71V34.45H147.64ZM154.98 41.0H156.81V38.60C156.81 38.34 156.81 37.83 156.79 37.24C157.09 37.80 157.38 38.31 157.57 38.60L159.06 41.0H160.92V34.45H159.09V36.85C159.09 37.16 159.10 37.69 159.12 38.22C158.86 37.75 158.59 37.26 158.44 37.02L156.84 34.45H154.98ZM164.01 41.10C165.52 41.10 166.54 40.16 166.54 38.67C166.54 37.19 165.52 36.25 164.01 36.25C162.50 36.25 161.48 37.19 161.48 38.67C161.48 40.16 162.50 41.10 164.01 41.10ZM164.01 39.73C163.59 39.73 163.25 39.37 163.25 38.67C163.25 37.98 163.59 37.62 164.01 37.62C164.42 37.62 164.76 37.98 164.76 38.67C164.76 39.37 164.42 39.73 164.01 39.73ZM167.94 41.08C168.44 41.08 168.85 40.67 168.85 40.16C168.85 39.66 168.44 39.25 167.94 39.25C167.43 39.25 167.02 39.66 167.02 40.16C167.02 40.67 167.43 41.08 167.94 41.08ZM171.41 41.0H173.24L175.82 35.87V34.45H170.96V35.93H173.97V35.94Z" fill="#006D77" opacity=".7"/></g><g transform="rotate(-12 132 78)"><rect x="94" y="60" width="76" height="36" rx="5" fill="#FFDDD2" fill-opacity=".6" stroke="#E29578" stroke-width="5"/><rect x="100" y="66" width="64" height="24" rx="3" fill="none" stroke="#E29578" stroke-width="1.8"/><path d="M114.20 87.5H118.67V81.74H125.79V78.11H118.67V75.27H126.22V71.49H114.20ZM133.74 71.49H129.27V87.5H133.74ZM137.21 87.5H144.76C148.22 87.5 150.28 85.58 150.28 82.96C150.28 80.71 148.71 79.16 146.65 79.08V79.06C148.50 78.71 149.74 77.34 149.74 75.49C149.74 73.15 147.81 71.49 144.15 71.49H137.21ZM141.55 84.14V80.99H143.92C145.00 80.99 145.70 81.61 145.70 82.56C145.70 83.52 145.00 84.14 143.92 84.14ZM141.55 77.83V74.84H143.65C144.64 74.84 145.27 75.43 145.27 76.33C145.27 77.24 144.64 77.83 143.65 77.83Z" fill="#E29578"/></g></svg>';
  }

  function writerProgress(v) {
    if (!v.writers || !v.writers.length) return '';
    return '<div class="fb-prog-row">' + v.writers.map((w) =>
      '<div class="fb-prog-p' + (w.done ? ' done' : '') + '">' + PG.avatar(w) + '<span>' + esc(w.name) + '</span></div>').join('') + '</div>';
  }
  // Which letter each player voted for (reveal only), from the per-answer voter lists.
  function voteLetters(v) {
    const m = {};
    (v.choices || []).forEach((a, i) => (a.votedBy || []).forEach((p) => { m[p.id] = letters[i] || '?'; }));
    return m;
  }
  function scoreRows(v) {
    const rev = v.phase === 'reveal';
    const vl = rev ? voteLetters(v) : {};
    return v.scores.map((s) => '<div class="fb-row' + (rev ? ' mv' : '') + '"><span class="rk">' + s.rank + '</span>' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span>' +
      (rev ? (vl[s.id] ? '<i class="fb-vl" title="Voted for ' + vl[s.id] + '">' + vl[s.id] + '</i>' : '') + (s.gained ? '<em class="fb-gain" style="font-weight:800">+' + s.gained + '</em>' : '') + moveChip(s, true) : '') +
      '<b>' + s.score + '</b></div>').join('');
  }
  // Reveal order: the lies turn over one by one, then the truth (About You: the star's pick) goes last.
  // One clock for the CSS (--d per card, --dt for the truth) and the TV sounds below.
  function revealClock(v) {
    const ch = v.choices || [];
    let last = ch.findIndex((a) => a.truth);
    if (last < 0 && v.mode === 'aboutyou') last = ch.findIndex((a) => a.starPick);
    const rest = ch.map((a, i) => i).filter((i) => i !== last);
    const step = Math.min(0.7, 3.2 / Math.max(1, rest.length));
    const d = {};
    rest.forEach((i, k) => { d[i] = 0.35 + k * step; });
    const dt = 0.35 + rest.length * step + 0.45;
    if (last >= 0) d[last] = dt;
    return { d, dt, last };
  }
  function fooledLabel(v, a) {
    if (a.truth || !a.votes) return '';
    return '<span class="fb-fooled">' + (v.mode === 'aboutyou' ? a.votes + ' vote' + (a.votes === 1 ? '' : 's') : 'Fooled ' + a.votes) + '</span>';
  }
  function answerCards(v) {
    if (!v.choices || !v.choices.length) return '<p class="fb-none">No answers yet.</p>';
    const many = v.choices.length > 6;
    const rev = v.phase === 'reveal';
    const clk = rev ? revealClock(v) : null;
    return '<div class="fb-answers' + (many ? ' many' : '') + (rev ? ' rev" style="--dt:' + clk.dt.toFixed(2) + 's' : '') + '">' + v.choices.map((a, i) =>
      '<div class="fb-ans' + (a.truth ? ' truth' : '') + (a.starPick ? ' star-pick' : '') + '"' + (rev ? ' style="--d:' + clk.d[i].toFixed(2) + 's"' : '') + '>' +
      '<span class="fb-letter">' + (letters[i] || '?') + '</span>' +
      '<span class="fb-text">“' + esc(a.text) + '”</span>' +
      (v.phase === 'reveal' || v.phase === 'over'
        ? '<span class="fb-meta">' + (a.truth ? '' : (a.author ? esc(a.author.name) : '')) +
          (a.starPick ? (a.truth ? '' : ' · ') + '\u2605 STAR\u2019S PICK +200' : '') +
          (!a.truth && a.author ? ' · ' : '') + (a.votes || 0) + ' vote' + ((a.votes || 0) === 1 ? '' : 's') +
          (a.pts ? ' · +' + a.pts : '') + '</span>' +
          ((a.votedBy || []).length ? '<span class="fb-voters">' + a.votedBy.map((p, k) => '<i class="fb-vchip" style="--i:' + k + '">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span></i>').join('') + '</span>' : '') +
          (rev ? fooledLabel(v, a) : '')
        : '') +
      '</div>').join('') + '</div>';
  }
  // TV sounds from Fibbage's own set (audio/sfx/fibbage): the case-file motif when a round or the vote
  // starts, a typewriter when an answer comes in, cards laid down when voting opens, a pencil tick per
  // vote, and the reveal on revealClock: a card per lie, a "fooled" stamp when it fooled someone, a soft tick
  // as each fooled player's face pops onto the card, then
  // the big stamp on the truth. Once per round and phase; timers die when the phase moves on.
  let sKey = null, sDone = 0, sVoted = 0;
  function sounds(v, api) {
    const key = v.round + '|' + v.phase;
    const first = sKey !== key;
    if (first) { sKey = key; sDone = 0; sVoted = 0; }
    const at = (sec, name, opts) => setTimeout(() => { if (sKey === key) api.sfx(name, opts); }, sec * 1000);
    if (v.phase === 'write') {
      const done = (v.writers || []).filter((w) => w.done).length;
      if (first) api.sfx('transition');
      else if (done > sDone) api.sfx('type');
      sDone = done;
    } else if (v.phase === 'vote') {
      if (first) {
        api.sfx('transition');
        (v.choices || []).slice(0, 8).forEach((a, i) => at(0.5 + i * 0.12, 'card', { force: true, rate: 0.94 + (i % 3) * 0.05, vol: 0.7 }));
      } else if ((v.voted || 0) > sVoted) api.sfx('vote');
      sVoted = v.voted || 0;
    } else if (v.phase === 'reveal' && first) {
      const clk = revealClock(v);
      (v.choices || []).forEach((a, i) => {
        if (i === clk.last) { at(clk.dt, 'card', { force: true }); at(clk.dt + 0.25, 'stamp'); return; }
        at(clk.d[i], 'card', { force: true, rate: 0.96 + (i % 3) * 0.04 });
        if (a.votes && !a.truth) at(clk.d[i] + 0.3, v.mode === 'aboutyou' ? 'vote' : 'fooled', { force: true });
        (a.votedBy || []).slice(0, 6).forEach((p, k) => at(clk.d[i] + 0.4 + k * 0.14, 'vote', { force: true, vol: 0.45, rate: 1 + k * 0.06 }));
      });
    }
  }
  // Game-over stats (server-computed in v.stats). The best-moment line is
  // the "Best lie of the night" award above, so none is added here.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  // One award for the whole night (computed server-side from the per-round
  // best lies). Shown on the game-over screen only.
  function bestLieHtml(v) {
    const b = v.bestLie;
    if (!b) return '';
    return '<div class="fb-bestlie"><div class="fb-k">' + PG.icon('trophy') + ' Best lie of the night</div>' +
      '<div class="fb-bestlie-text">“' + esc(b.text) + '”</div>' +
      '<div class="fb-bestlie-meta">' + esc(b.author ? b.author.name : '') +
      ' · fooled the room in round ' + b.round + ' · ' + b.votes + ' vote' + (b.votes === 1 ? '' : 's') +
      (b.pts ? ' · +' + b.pts : '') + '</div></div>';
  }

  // The round's prompt, per mode, for the TV.
  function promptHtml(v, small) {
    const cls = small ? 'fb-prompt small' : 'fb-prompt';
    if (v.mode === 'aboutyou') {
      return '<div class="' + cls + '">' + esc(v.prompt || '') + '</div>';
    }
    if (v.mode === 'definitions') {
      return '<div class="' + cls + '">' + esc(v.word ? v.word.word : '') + '</div>';
    }
    const q = v.q || {};
    return '<div class="' + cls + '">' + esc(q.text || '') + '</div>';
  }
  function promptKicker(v) {
    if (v.mode === 'aboutyou') return '<div class="fb-hint">About ' + esc(v.star ? v.star.name : '') + '</div>';
    if (v.mode === 'definitions') return '<div class="fb-hint">A real word. Probably one nobody knows.</div>';
    const q = v.q || {};
    return '<div class="fb-hint">Hint: ' + esc(q.hint || '') + '</div>';
  }
  function writeLine(v) {
    if (v.mode === 'aboutyou') return 'Write a funny answer about ' + esc(v.star ? v.star.name : '') + ' on your phone.';
    if (v.mode === 'definitions') return 'Write a fake definition on your phone. Make it sound real.';
    return 'Write a lie on your phone that sounds like the true answer.';
  }
  function voteLine(v) {
    if (v.mode === 'aboutyou') return 'Vote on your phone for the funniest answer. <span class="fb-starnote">\u2605 STAR\u2019S PICK: ' + esc(v.star ? v.star.name : 'The star') + ' is the star. They choose their own favorite answer, and it earns +200 extra.</span>';
    if (v.mode === 'definitions') return 'Vote on your phone for the definition you think is real. +100 for the truth, +50 for every player your fake fools.';
    return 'Vote on your phone for the answer you think is the truth. +100 for the truth, +50 for every player your lie fools.';
  }
  // Host buttons that throw away writing or votes ask first (one stray tap used to wipe a round).
  function skipConfirm(v) {
    if (v.mode === 'aboutyou') return 'Skip this prompt? Answers written so far are thrown out.';
    if (v.mode === 'definitions') return 'Skip this word? Answers written so far are thrown out.';
    return 'Skip this question? Answers written so far are thrown out.';
  }
  const SHOW_CONFIRM = 'Show the answers now? Anyone still writing is left out this round.';
  const COUNT_CONFIRM = 'Count the votes now? Anyone who has not voted is left out.';
  function skipLabel(v) {
    if (v.mode === 'aboutyou') return 'Skip prompt ›';
    if (v.mode === 'definitions') return 'Skip word ›';
    return 'Skip question ›';
  }

  // ---------------------------------------------------------------- TV
  const vLook = (api) => api.room?.skin === 'themed' && api.room.settings?.look === 'feed';
  function tv(el, v, api) {
    if (v.phase !== 'over') sounds(v, api); else sKey = null;
    if (v.phase === 'over') {
      const wins = (v.winners || []);
      const winScore = wins.length ? (v.scores.find((s) => s.id === wins[0].id) || {}).score : null;
      const many = (v.scores || []).length > 8;
      api.render(el, '<div class="fb-tv over' + (many ? ' many' : '') + '"><div class="fb-over">' +
        '<div class="fb-mark">' + PG.icon('search') + '</div><div class="fb-k">Game over</div>' +
        '<h1>' + (wins.length ? esc(wins.map((w) => w.name).join(' & ')) + (wins.length > 1 ? ' win' : ' wins') + ' with ' + winScore + ' point' + (winScore === 1 ? '' : 's') : 'No points scored') + '</h1>' +
        '<div class="fb-board">' + scoreRows(v) + '</div>' + bestLieHtml(v) + statsHtml(v) +
        (api.isController ? '<div class="fb-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
        '</div></div>');
      return;
    }
    const q = v.q || {};
    let head = '', main = '', ctl = '';
    if (v.phase === 'write') {
      const done = (v.writers || []).filter((w) => w.done).length;
      head = '<div class="fb-k">' + roundKicker(v) + (v.mode === 'trivia' ? ' · ' + esc(cap(q.category)) : '') + '</div>' + promptKicker(v);
      main = promptHtml(v) +
        '<div class="fb-wait">' + writeLine(v) + '</div>' +
        '<div class="fb-prog"><b>' + done + '</b> of ' + v.writers.length + ' in</div>' + writerProgress(v) + timer(v);
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="skip" data-confirm="' + esc(skipConfirm(v)) + '">' + skipLabel(v) + '</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="next" data-confirm="' + SHOW_CONFIRM + '">Show answers ›</button>'
        : '';
    } else if (v.phase === 'vote') {
      head = '<div class="fb-k">' + roundKicker(v) + (v.mode === 'trivia' ? ' · ' + esc(cap(q.category)) : '') + '</div>' + promptKicker(v);
      main = promptHtml(v, true) +
        '<div class="fb-sub">' + voteLine(v) + '</div>' +
        answerCards(v) +
        '<div class="fb-prog"><b>' + v.voted + '</b> of ' + v.voters + ' votes in' + (v.mode === 'aboutyou' ? (v.starPicked ? ' · star picked' : ' · star still picking') : '') + '</div>' + timer(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next" data-confirm="' + COUNT_CONFIRM + '">Count the votes ›</button>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="fb-k">' + roundKicker(v) + '</div>';
      main = promptHtml(v, true) + answerCards(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Next round ›</button>' : '';
    }
    api.render(el, '<div class="fb-tv' + (((v.scores || []).length > 8) ? ' many' : '') + '" data-fb-phase="' + v.phase + '"><main class="fb-main"><div class="fb-head">' + head + '</div><div class="fb-dev">' + main + '</div></main>' +
      '<aside class="fb-side"><div class="fb-side-h"><span class="fb-k">' + (vLook(api) ? 'Scores' : 'Round ' + v.round + ' / ' + v.rounds) + '</span></div>' +
      '<div class="fb-rows">' + scoreRows(v) + '</div><div class="fb-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function phonePromptCard(v) {
    if (v.mode === 'aboutyou') {
      return '<div class="fb-promptcard"><small>About ' + esc(v.star ? v.star.name : '') + '</small><b>' + esc(v.prompt || '') + '</b></div>';
    }
    if (v.mode === 'definitions') {
      return '<div class="fb-promptcard"><small>The word is</small><b>' + esc(v.word ? v.word.word : '') + '</b></div>';
    }
    const q = v.q || {};
    return '<div class="fb-promptcard"><small>' + esc(cap(q.category)) + ' · Hint: ' + esc(q.hint || '') + '</small><b>' + esc(q.text || '') + '</b></div>';
  }
  function writeRole(v) {
    if (v.mode === 'aboutyou') return '<span>Write something funny</span>';
    if (v.mode === 'definitions') return '<span>Write a fake definition</span>';
    return '<span>Write a lie</span>';
  }
  function writePlaceholder(v) {
    if (v.mode === 'aboutyou') return 'Make the room laugh.';
    if (v.mode === 'definitions') return 'Make it sound real.';
    return 'Make it sound true.';
  }
  function writeHint(v) {
    if (v.mode === 'aboutyou') return 'The room votes for the funniest. +100 per vote, and the star\'s favorite gets +200.';
    if (v.mode === 'definitions') return 'The true definition joins your fake on the TV. +100 if you spot it, +50 for every player your fake fools.';
    return 'The true answer joins your lie on the TV. If nobody can tell them apart, you win big.';
  }
  function voteRole(v) {
    if (v.mode === 'aboutyou') return '<span>Which one is funniest?</span>';
    if (v.mode === 'definitions') return '<span>Which one is real?</span>';
    return '<span>Which one is true?</span>';
  }
  function voteHint(v) {
    if (v.mode === 'aboutyou') return '+100 per vote your answer gets. The star\'s favorite gets +200.';
    if (v.mode === 'definitions') return '+100 if you pick the true definition. Your fake earns +50 for every player it fools.';
    return '+100 if you pick the truth. Your lie earns +50 for every player it fools.';
  }
  function revealTitle(v) {
    if (v.mode === 'aboutyou') return 'The answers are in!';
    if (v.mode === 'definitions') return 'The truth is out!';
    return 'The truth is out!';
  }

  function phone(el, v, api) {
    const me = v.me || {};
    const q = v.q || {};
    let body = '<div class="fb-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + ' · ' + modeLabel(v) + '</span><span>Score <b>' + (me.score || 0) + '</b></span>' + timer(v) + '</div>';
    if (v.phase === 'over') {
      const wins = (v.winners || []);
      const winScore = wins.length ? (v.scores.find((s) => s.id === wins[0].id) || {}).score : null;
      body += '<div class="fb-pcard"><div class="fb-mark sm">' + PG.icon('search') + '</div><div class="big">' + (wins.length ? esc(wins.map((w) => w.name).join(' & ')) + (wins.length > 1 ? ' win' : ' wins') + ' · ' + winScore + ' pts' : 'No points scored') + '</div>' +
        '<p>Lies told, truths found. Probably.</p></div>' + bestLieHtml(v) + statsHtml(v) +
        '<div class="fb-ph-board">' + v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span><b>' + s.score + '</b></div>').join('') + '</div>' +
        (api.isHost ? '<div class="row fb-ph-end"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'write') {
      if (me.star) {
        // About You star: sit this one out, the room is writing about you.
        body += '<div class="fb-pcard"><div class="fb-mark sm">' + PG.icon('star') + '</div><div class="big">You\'re the star this round!</div><p>' + esc(v.prompt || '') + '</p><p>The room is writing funny answers about you. You\'ll pick your favorite next.</p></div>' +
          '<div class="fb-wait">' + (v.writers || []).filter((w) => w.done).length + ' of ' + v.writers.length + ' answers in</div>' + writerProgress(v);
      } else if (me.lie) {
        body += '<div class="fb-pcard"><div class="big">Sent: “' + esc(me.lie) + '”</div><p>Waiting for the rest of the room.</p></div>' +
          '<form data-act="lie" class="fb-form"><input class="input" id="fb-lie-edit" name="text" data-keep maxlength="80" value="' + esc(me.lie) + '" placeholder="Your answer" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-ghost" type="submit">Change</button></form>' +
          '<p class="fb-hint">Changed your mind? Send a new one. It replaces the old one.</p>' +
          '<div class="fb-wait">' + (v.writers || []).filter((w) => w.done).length + ' of ' + v.writers.length + ' in</div>' + writerProgress(v);
      } else {
        body += '<div class="fb-role">' + writeRole(v) + '</div>' +
          phonePromptCard(v) +
          '<form data-act="lie" class="fb-form"><input class="input" id="fb-lie" name="text" data-keep maxlength="80" placeholder="' + esc(writePlaceholder(v)) + '" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Send</button></form>' +
          '<button class="btn btn-ghost btn-block fb-random" type="button" id="fb-random">' + PG.icon('dice') + ' Random</button>' +
          '<p class="fb-hint">' + writeHint(v) + '</p>' + writerProgress(v);
      }
      if (api.isController && !me.star) body += '<div class="fb-host"><button class="btn btn-ghost btn-block" data-act="skip" data-confirm="' + esc(skipConfirm(v)) + '">' + skipLabel(v) + '</button><button class="btn btn-ghost btn-block fb-next" data-act="next" data-confirm="' + SHOW_CONFIRM + '">Show answers ›</button></div>';
    } else if (v.phase === 'vote') {
      if (me.star) {
        // About You star: pick a favorite (changeable until votes are counted).
        body += '<div class="fb-role"><span>You are the star: pick your favorite</span></div>' +
          phonePromptCard(v) +
          '<p class="fb-hint">The author of your favorite gets +200 on top of the votes. Tap one. You can change it until the votes are counted.</p>' +
          '<div class="fb-vote-list">' + (v.choices || []).map((a, i) =>
            '<button class="btn fb-vote-btn' + (me.starPick === a.key ? ' picked' : '') + '" data-act="starPick" data-pick="' + a.key + '">' +
            '<span class="fb-letter">' + (letters[i] || '?') + '</span><span class="fb-text">“' + esc(a.text) + '”</span>' + (me.starPick === a.key ? '<span class="fb-picked">' + PG.icon('star') + ' your pick</span>' : '') + '</button>').join('') + '</div>' +
          '<div class="fb-wait">' + v.voted + ' of ' + v.voters + ' votes in' + (v.starPicked ? ' · you picked' : '') + '</div>';
      } else if (me.vote) {
        const myChoice = (v.choices || []).find((a) => a.key === me.vote);
        body += '<div class="fb-pcard"><div class="big">Vote in: “' + esc(myChoice ? myChoice.text : '') + '”</div><p>Waiting for the rest of the room to vote.</p></div>' +
          '<div class="fb-wait">' + v.voted + ' of ' + v.voters + ' votes in' + (v.mode === 'aboutyou' ? (v.starPicked ? ' · star picked' : ' · star still picking') : '') + '</div>';
      } else {
        body += '<div class="fb-role">' + voteRole(v) + '</div>' +
          phonePromptCard(v) +
          '<div class="fb-vote-list">' + (v.choices || []).map((a, i) => {
            const isMine = me.lieKey && a.key === me.lieKey;
            return isMine
              ? '<div class="btn fb-vote-btn mine" aria-disabled="true"><span class="fb-letter">' + (letters[i] || '?') + '</span><span class="fb-text">“' + esc(a.text) + '”</span><span class="fb-picked">Yours. You can\'t vote for it</span></div>'
              : '<button class="btn fb-vote-btn" data-act="vote" data-pick="' + a.key + '"><span class="fb-letter">' + (letters[i] || '?') + '</span><span class="fb-text">“' + esc(a.text) + '”</span></button>';
          }).join('') + '</div>' +
          '<p class="fb-hint">' + voteHint(v) + '</p>';
      }
      if (api.isController) body += '<button class="btn btn-ghost btn-block fb-next" data-act="next" data-confirm="' + COUNT_CONFIRM + '">Count the votes ›</button>';
    } else if (v.phase === 'reveal') {
      const gained = me.lastPts || 0;
      body += '<div class="fb-pcard"><div class="big">' + revealTitle(v) + '</div><p>' + esc(v.mode === 'aboutyou' ? (v.prompt || '') : v.mode === 'definitions' ? (v.word ? v.word.word : '') : (q.text || '')) + '</p>' +
        (gained ? '<p><b>+' + gained + ' points this round</b></p>' : '<p>No points this round. Better luck next round.</p>') + '</div>' +
        answerCards(v) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block fb-next" data-act="next">Next round</button>' : '');
    }
    api.render(el, '<div class="fb-ph' + (v.phase === 'over' ? ' over' : '') + '" data-fb-phase="' + v.phase + '">' + body + '</div>');
    // Random button fills the write box (client-side only, no server call).
    const rb = el.querySelector('#fb-random');
    const input = el.querySelector('#fb-lie');
    if (rb && input) rb.addEventListener('click', () => { input.value = randomLine(v.mode); input.focus(); });
  }

  // mood: its own sneaky jazz (music/casefile). quietPhases: tv() plays the phase sounds itself.
  const LOOKS = ['case', 'desk', 'feed'];
  const themeOf = (settings) => (settings && LOOKS.indexOf(settings.look) >= 0 ? settings.look : 'case');
  PG.register('fibbage', { art, tv, phone, themeOf, mood: 'casefile', quietPhases: true });
})();
