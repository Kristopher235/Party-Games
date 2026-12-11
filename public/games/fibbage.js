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

  // Logo: a case file on a teal desk. Pale index card with typed lines, a terracotta FIB stamp, a light teal magnifier.
  function art() {
    return '<div class="fb-art"><svg viewBox="0 0 120 120" width="100%" role="img" aria-label="Fibbage">' +
      '<defs><radialGradient id="fbNight" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#0b828d"/><stop offset="1" stop-color="#004A52"/></radialGradient></defs>' +
      '<rect x="6" y="6" width="108" height="108" rx="26" fill="url(#fbNight)"/>' +
      '<circle cx="92" cy="24" r="7" fill="#FFDDD2" opacity=".9"/><circle cx="95" cy="22" r="6" fill="#00646d"/>' +
      '<g transform="rotate(-7 56 58)"><rect x="20" y="30" width="66" height="52" rx="4" fill="#EDF6F9"/>' +
      '<rect x="20" y="30" width="66" height="9" rx="4" fill="#83C5BE"/>' +
      '<g stroke="#006D77" stroke-width="3" stroke-linecap="round" opacity=".55"><path d="M28 50h40"/><path d="M28 59h48"/><path d="M28 68h30"/></g></g>' +
      '<g transform="rotate(-14 62 72)"><rect x="40" y="62" width="44" height="20" rx="4" fill="#FFDDD2" stroke="#E29578" stroke-width="4"/>' +
      '<text x="62" y="77.5" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="14" fill="#A54E33" letter-spacing="2">FIB</text></g>' +
      '<circle cx="84" cy="80" r="13" fill="rgba(131,197,190,.3)" stroke="#83C5BE" stroke-width="5"/>' +
      '<path d="M93 90 L104 101" stroke="#83C5BE" stroke-width="8" stroke-linecap="round"/>' +
      '</svg></div>';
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
  function answerCards(v) {
    if (!v.choices || !v.choices.length) return '<p class="fb-none">No answers yet.</p>';
    const many = v.choices.length > 6;
    return '<div class="fb-answers' + (many ? ' many' : '') + '">' + v.choices.map((a, i) =>
      '<div class="fb-ans' + (a.truth ? ' truth' : '') + (a.starPick ? ' star-pick' : '') + '">' +
      '<span class="fb-letter">' + (letters[i] || '?') + '</span>' +
      '<span class="fb-text">“' + esc(a.text) + '”</span>' +
      (v.phase === 'reveal' || v.phase === 'over'
        ? '<span class="fb-meta">' + (a.truth ? '' : (a.author ? esc(a.author.name) : '')) +
          (a.starPick ? (a.truth ? '' : ' · ') + '\u2605 STAR\u2019S PICK +200' : '') +
          (!a.truth && a.author ? ' · ' : '') + (a.votes || 0) + ' vote' + ((a.votes || 0) === 1 ? '' : 's') +
          (a.pts ? ' · +' + a.pts : '') + '</span>' +
          ((a.votedBy || []).length ? '<span class="fb-voters">' + a.votedBy.map((p) => '<i class="fb-vchip"><b>' + (letters[i] || '?') + '</b>' + esc(p.name) + '</i>').join('') + '</span>' : '')
        : '') +
      '</div>').join('') + '</div>';
  }
  // Game-over stats (server-computed in v.stats). The best-moment line is
  // the "Best lie of the night" award above, so none is added here.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }
  // One award for the whole night (computed server-side from the per-round
  // best lies). Shown on the game-over screen only.
  function bestLieHtml(v) {
    const b = v.bestLie;
    if (!b) return '';
    return '<div class="fb-bestlie"><div class="fb-k">🏆 Best lie of the night</div>' +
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
    if (v.mode === 'definitions') return 'Write a fake definition on your phone — make it sound real.';
    return 'Write a lie on your phone that sounds like the true answer.';
  }
  function voteLine(v) {
    if (v.mode === 'aboutyou') return 'Vote on your phone for the funniest answer. <span class="fb-starnote">\u2605 STAR\u2019S PICK: ' + esc(v.star ? v.star.name : 'The star') + ' is the star. They choose their own favorite answer, and it earns +200 extra.</span>';
    if (v.mode === 'definitions') return 'Vote on your phone for the definition you think is real. +100 for the truth, +50 for every player your fake fools.';
    return 'Vote on your phone for the answer you think is the truth. +100 for the truth, +50 for every player your lie fools.';
  }
  function skipLabel(v) {
    if (v.mode === 'aboutyou') return 'Skip prompt ›';
    if (v.mode === 'definitions') return 'Skip word ›';
    return 'Skip question ›';
  }

  // ---------------------------------------------------------------- TV
  function tv(el, v, api) {
    if (v.phase === 'over') {
      const wins = (v.winners || []);
      const winScore = wins.length ? (v.scores.find((s) => s.id === wins[0].id) || {}).score : null;
      const many = (v.scores || []).length > 8;
      api.render(el, '<div class="fb-tv over' + (many ? ' many' : '') + '"><div class="fb-over">' +
        '<div class="fb-mark">🔍</div><div class="fb-k">Game over</div>' +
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
      head = '<div class="fb-k">' + roundKicker(v) + (v.mode === 'trivia' ? ' · ' + esc(q.category || '') : '') + '</div>' + promptKicker(v);
      main = promptHtml(v) +
        '<div class="fb-wait">' + writeLine(v) + '</div>' +
        '<div class="fb-prog"><b>' + done + '</b> of ' + v.writers.length + ' in</div>' + writerProgress(v) + timer(v);
      ctl = api.isController
        ? '<button class="btn btn-ghost btn-sm btn-block" data-act="skip">' + skipLabel(v) + '</button>' +
          '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show answers ›</button>'
        : '';
    } else if (v.phase === 'vote') {
      head = '<div class="fb-k">' + roundKicker(v) + (v.mode === 'trivia' ? ' · ' + esc(q.category || '') : '') + '</div>' + promptKicker(v);
      main = promptHtml(v, true) +
        '<div class="fb-sub">' + voteLine(v) + '</div>' +
        answerCards(v) +
        '<div class="fb-prog"><b>' + v.voted + '</b> of ' + v.voters + ' votes in' + (v.mode === 'aboutyou' ? (v.starPicked ? ' · ★ star picked' : ' · star still picking') : '') + '</div>' + timer(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Count the votes ›</button>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="fb-k">' + roundKicker(v) + '</div>';
      main = promptHtml(v, true) + answerCards(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Next round ›</button>' : '';
    }
    api.render(el, '<div class="fb-tv' + (((v.scores || []).length > 8) ? ' many' : '') + '"><main class="fb-main"><div class="fb-head">' + head + '</div><div class="fb-dev">' + main + '</div></main>' +
      '<aside class="fb-side"><div class="fb-side-h"><span class="fb-k">Round ' + v.round + ' / ' + v.rounds + '</span></div>' +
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
    return '<div class="fb-promptcard"><small>' + esc(q.category || '') + ' · Hint: ' + esc(q.hint || '') + '</small><b>' + esc(q.text || '') + '</b></div>';
  }
  function writeRole(v) {
    if (v.mode === 'aboutyou') return '<span>✏️ Write something funny</span>';
    if (v.mode === 'definitions') return '<span>✏️ Write a fake definition</span>';
    return '<span>✏️ Write a lie</span>';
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
    if (v.mode === 'aboutyou') return '<span>🗳️ Which one is funniest?</span>';
    if (v.mode === 'definitions') return '<span>🗳️ Which one is real?</span>';
    return '<span>🗳️ Which one is true?</span>';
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
      body += '<div class="fb-pcard"><div class="fb-mark sm">🔍</div><div class="big">' + (wins.length ? esc(wins.map((w) => w.name).join(' & ')) + (wins.length > 1 ? ' win' : ' wins') + ' · ' + winScore + ' pts' : 'No points scored') + '</div>' +
        '<p>Lies told, truths found. Probably.</p></div>' + bestLieHtml(v) + statsHtml(v) +
        v.scores.map((s) => '<div class="player-row"><span style="font-weight:900;min-width:1.4em;text-align:right">' + s.rank + '</span>' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span><b>' + s.score + '</b></div>').join('') +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'write') {
      if (me.star) {
        // About You star: sit this one out, the room is writing about you.
        body += '<div class="fb-pcard"><div class="fb-mark sm">⭐</div><div class="big">You\'re the star this round!</div><p>' + esc(v.prompt || '') + '</p><p>The room is writing funny answers about you. You\'ll pick your favorite next.</p></div>' +
          '<div class="fb-wait">' + (v.writers || []).filter((w) => w.done).length + ' of ' + v.writers.length + ' answers in</div>' + writerProgress(v);
      } else if (me.lie) {
        body += '<div class="fb-pcard"><div class="big">Sent: “' + esc(me.lie) + '”</div><p>Waiting for the rest of the room.</p></div>' +
          '<form data-act="lie" class="fb-form"><input class="input" id="fb-lie-edit" name="text" data-keep maxlength="80" value="' + esc(me.lie) + '" placeholder="Your answer" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-ghost" type="submit">Change</button></form>' +
          '<p class="fb-hint">Changed your mind? Send a new one — it replaces the old one.</p>' +
          '<div class="fb-wait">' + (v.writers || []).filter((w) => w.done).length + ' of ' + v.writers.length + ' in</div>' + writerProgress(v);
      } else {
        body += '<div class="fb-role">' + writeRole(v) + '</div>' +
          phonePromptCard(v) +
          '<form data-act="lie" class="fb-form"><input class="input" id="fb-lie" name="text" data-keep maxlength="80" placeholder="' + esc(writePlaceholder(v)) + '" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Send</button></form>' +
          '<button class="btn btn-ghost btn-block fb-random" type="button" id="fb-random">🎲 Random</button>' +
          '<p class="fb-hint">' + writeHint(v) + '</p>' + writerProgress(v);
      }
      if (api.isController && !me.star) body += '<div class="fb-host"><button class="btn btn-ghost btn-block" data-act="skip">' + skipLabel(v) + '</button><button class="btn btn-ghost btn-block fb-next" data-act="next">Show answers ›</button></div>';
    } else if (v.phase === 'vote') {
      if (me.star) {
        // About You star: pick a favorite (changeable until votes are counted).
        body += '<div class="fb-role"><span>⭐ You are the star: pick your favorite</span></div>' +
          phonePromptCard(v) +
          '<p class="fb-hint">The author of your favorite gets +200 on top of the votes. Tap one — you can change it until the votes are counted.</p>' +
          '<div class="fb-vote-list">' + (v.choices || []).map((a) =>
            '<button class="btn fb-vote-btn' + (me.starPick === a.key ? ' picked' : '') + '" data-act="starPick" data-pick="' + a.key + '">' +
            '<span class="fb-text">“' + esc(a.text) + '”</span>' + (me.starPick === a.key ? '<span class="fb-picked">★ your pick</span>' : '') + '</button>').join('') + '</div>' +
          '<div class="fb-wait">' + v.voted + ' of ' + v.voters + ' votes in' + (v.starPicked ? ' · ★ you picked' : '') + '</div>';
      } else if (me.vote) {
        const myChoice = (v.choices || []).find((a) => a.key === me.vote);
        body += '<div class="fb-pcard"><div class="big">Vote in: “' + esc(myChoice ? myChoice.text : '') + '”</div><p>Waiting for the rest of the room to vote.</p></div>' +
          '<div class="fb-wait">' + v.voted + ' of ' + v.voters + ' votes in' + (v.mode === 'aboutyou' ? (v.starPicked ? ' · ★ star picked' : ' · star still picking') : '') + '</div>';
      } else {
        body += '<div class="fb-role">' + voteRole(v) + '</div>' +
          phonePromptCard(v) +
          '<div class="fb-vote-list">' + (v.choices || []).map((a) => {
            const isMine = me.lieKey && a.key === me.lieKey;
            return isMine
              ? '<div class="btn fb-vote-btn mine" aria-disabled="true"><span class="fb-text">“' + esc(a.text) + '”</span><span class="fb-picked">Yours — you can\'t vote for it</span></div>'
              : '<button class="btn fb-vote-btn" data-act="vote" data-pick="' + a.key + '"><span class="fb-text">“' + esc(a.text) + '”</span></button>';
          }).join('') + '</div>' +
          '<p class="fb-hint">' + voteHint(v) + '</p>';
      }
      if (api.isController) body += '<button class="btn btn-ghost btn-block fb-next" data-act="next">Count the votes ›</button>';
    } else if (v.phase === 'reveal') {
      const gained = me.lastPts || 0;
      body += '<div class="fb-pcard"><div class="big">' + revealTitle(v) + '</div><p>' + esc(v.mode === 'aboutyou' ? (v.prompt || '') : v.mode === 'definitions' ? (v.word ? v.word.word : '') : (q.text || '')) + '</p>' +
        (gained ? '<p><b>+' + gained + ' points this round</b></p>' : '<p>No points this round — better luck next round.</p>') + '</div>' +
        answerCards(v) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block fb-next" data-act="next">Next round</button>' : '');
    }
    api.render(el, '<div class="fb-ph">' + body + '</div>');
    // Random button fills the write box (client-side only, no server call).
    const rb = el.querySelector('#fb-random');
    const input = el.querySelector('#fb-lie');
    if (rb && input) rb.addEventListener('click', () => { input.value = randomLine(v.mode); input.focus(); });
  }

  PG.register('fibbage', { art, tv, phone, mood: 'quirky' });
})();
