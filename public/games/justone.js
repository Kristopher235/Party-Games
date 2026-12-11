// Mind Match (Just One) screens. TV = the shared board (never shows the secret word while
// anyone is still guessing). Phone = clue-givers see the word, the guesser
// sees only the surviving clues and guesses.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="jo-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const doneCount = (v) => (v.givers || []).filter((g) => g.done).length;

  // Logo: two thought bubbles (two minds) overlapping like a Venn diagram;
  // the shared middle is where the minds match, marked with one spark.
  // Everything sits well inside the rounded frame, nothing clips.
  function art() {
    const ink = '#473335';
    return '<div class="jo-art"><svg viewBox="0 0 120 120" width="100%" role="img" aria-label="Mind Match">' +
      '<rect x="6" y="6" width="108" height="108" rx="26" fill="#B0413E" stroke="' + ink + '" stroke-width="4"/>' +
      '<rect x="12" y="12" width="96" height="96" rx="21" fill="none" stroke="#FCAA67" stroke-opacity=".35" stroke-width="2"/>' +
      // the two minds
      '<circle cx="46" cy="52" r="26" fill="#FFFFC7"/>' +
      '<circle cx="74" cy="52" r="26" fill="#FCAA67"/>' +
      // where they match
      '<path d="M60 30.1 A26 26 0 0 1 60 73.9 A26 26 0 0 1 60 30.1 Z" fill="#548687"/>' +
      '<circle cx="46" cy="52" r="26" fill="none" stroke="' + ink + '" stroke-width="3.5"/>' +
      '<circle cx="74" cy="52" r="26" fill="none" stroke="' + ink + '" stroke-width="3.5"/>' +
      '<path d="M60 40 Q61.6 50.4 66.5 52 Q61.6 53.6 60 64 Q58.4 53.6 53.5 52 Q58.4 50.4 60 40 Z" fill="#FFFFC7"/>' +
      // thought-bubble tails, low and outside, so the middle stays clean
      '<circle cx="29" cy="86" r="4.5" fill="#FFFFC7" stroke="' + ink + '" stroke-width="2.5"/>' +
      '<circle cx="22" cy="95" r="2.6" fill="#FFFFC7" stroke="' + ink + '" stroke-width="2"/>' +
      '<circle cx="91" cy="86" r="4.5" fill="#FCAA67" stroke="' + ink + '" stroke-width="2.5"/>' +
      '<circle cx="98" cy="95" r="2.6" fill="#FCAA67" stroke="' + ink + '" stroke-width="2"/>' +
      '</svg></div>';
  }

  // Per-player progress row (Quiplash-style): avatar + name per clue-giver,
  // done ones pop up with a green check. Uses v.givers, already in the view.
  function giverProgress(v) {
    if (!v.givers || !v.givers.length) return '';
    return '<div class="jo-prog-row">' + v.givers.map((g) =>
      '<div class="jo-prog-p' + (g.done ? ' done' : '') + '">' + PG.avatar(g) + '<span>' + esc(g.name) + '</span></div>').join('') + '</div>';
  }
  // How many times this player guessed correctly, from the history already in the view.
  function correctCount(v, pid) {
    return (v.history || []).filter((h) => h.guesser && h.guesser.id === pid && h.correct).length;
  }
  function cancelledNote(v) {
    if (!v.cancelledCount) return '';
    return v.cancelledCount + ' clue' + (v.cancelledCount === 1 ? '' : 's') + ' cancelled';
  }
  function cancelledHint(v) {
    const n = cancelledNote(v);
    return n ? '<p class="jo-hint">' + n + ' — they never reached the guesser.</p>' : '';
  }
  function clueChips(list, cls) {
    if (!list || !list.length) return '<p class="jo-none">No clues survived.</p>';
    return '<div class="jo-chips">' + list.map((c) => '<span class="jo-chip ' + (cls || '') + '">' + esc(c.text) + '</span>').join('') + '</div>';
  }
  function cancelledList(v) {
    if (!v.cancelled || !v.cancelled.length) return '';
    return '<div class="jo-cancel"><div class="jo-k">Cancelled clues</div>' + v.cancelled.map((c) =>
      '<div class="jo-cx"><span class="jo-cx-word">' + esc(c.text) + '</span><span class="jo-cx-who">' + esc(c.name) + '</span><span class="jo-cx-why">' +
      (c.reason === 'word' ? 'it was the word!' : 'someone else wrote it too') + '</span></div>').join('') + '</div>';
  }
  function ratingLine(v) {
    return '<div class="jo-rating">' + esc(v.rating || '') + '</div>';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">⭐ ' + esc(v.bestMoment) + '</div>' : '');
  }

  // ---------------------------------------------------------------- sound (TV only)
  // New word -> card, a clue in -> pop, clues shown -> flip (plus bad if some were
  // cancelled), guess waits on the host -> sting, reveal -> cheer or bad. No whoosh.
  let heard = null;
  function sounds(v, api) {
    if (v === heard) return; // same view re-drawn: no repeat
    heard = v;
    const p = api.prev;
    if (!p || !api.sfx || p.rounds !== v.rounds) return;
    if (v.phase === 'clue' && (p.phase !== 'clue' || p.round !== v.round || p.currentTeam !== v.currentTeam)) api.sfx('card');
    else if (v.phase === 'clue' && doneCount(v) > doneCount(p)) api.sfx('pop');
    else if (p.phase === 'clue' && v.phase === 'guess') {
      if (p.timerEnds && v.now >= p.timerEnds - 600) api.sfx('timeup');
      api.sfx('flip');
      if (v.cancelledCount) setTimeout(() => api.sfx('bad'), 700);
    } else if (v.phase === 'confirm' && p.phase !== 'confirm') api.sfx('sting');
    else if (v.phase === 'reveal' && p.phase !== 'reveal') api.sfx(v.correct ? 'cheer' : 'bad');
  }
  // Reveal: the Next button fills up until the next round starts by itself.
  // Worked out once per reveal, so a re-draw does not restart or jump it.
  const autoMemo = {};
  function autoStyle(v, api, where) {
    if (v.phase !== 'reveal' || !v.nextAt) return '';
    const m = autoMemo[where];
    if (m && m.at === v.nextAt) return m.css;
    const now = api.now ? api.now() : Date.now();
    const total = Math.max(1, v.nextAt - (v.revealAt || v.nextAt - 8000));
    const left = Math.max(0, Math.min(total, v.nextAt - now));
    const css = ' style="--jo-left:' + (left / 1000).toFixed(2) + 's;--jo-done:' + (1 - left / total).toFixed(3) + '"';
    autoMemo[where] = { at: v.nextAt, css };
    return css;
  }
  // Phone: cancelled clues as small crossed-out notes in one wrapping row (fits one screen).
  function cancelledMini(v) {
    if (!v.cancelled || !v.cancelled.length) return '';
    return '<div class="jo-cxmini"><span class="jo-k">Cancelled</span>' + v.cancelled.map((c) =>
      '<span class="jo-cxm" title="' + esc(c.reason === 'word' ? 'it was the word' : 'two people wrote it') + '"><s>' + esc(c.text) + '</s> <small>' + esc(c.name) + (c.reason === 'word' ? ' · the word!' : '') + '</small></span>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- TV
  function overHtml(v, api) {
    const teamBoard = v.teams ? '<div class="jo-board">' + v.teams.map((t) =>
      '<div class="jo-row"><span class="nm">' + esc(t.name) + '</span><b>' + t.score + '</b></div>').join('') + '</div>' : '';
    const big = v.teams ? v.teams.map((t) => t.name + ' ' + t.score).join(' — ') : v.score + ' / ' + v.rounds;
    const many = !v.teams && (v.scores || []).length > 8;
    return '<div class="jo-tv over' + (many ? ' many' : '') + '"><div class="jo-over">' +
      '<div class="jo-mark">' + art() + '</div>' +
      '<div class="jo-k">Game over</div>' +
      '<h1>' + esc(big) + '</h1>' +
      ratingLine(v) +
      (v.teams ? teamBoard : '<div class="jo-board">' + v.scores.map((s) =>
        '<div class="jo-row">' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span></div>').join('') + '</div>') +
      statsHtml(v) +
      '<div class="jo-over-sub">' + (v.teams ? 'Each team guessed and clued in turn' : 'Team score · everyone guessed, everyone clued') + '</div>' +
      (api.isController ? '<div class="jo-over-btns"><button class="btn btn-primary btn-big" data-core="rematch">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '') +
      '</div></div>';
  }
  function teamTag(v) {
    return v.teamsMode && v.currentTeam ? ' · ' + esc(v.currentTeam) : '';
  }
  function sideRows(v) {
    if (v.teams) return v.teams.map((t) => '<div class="jo-row"><span class="nm">' + esc(t.name) + '</span><b>' + t.score + '</b></div>').join('');
    // Co-op: per-player scores are always 0 (the team score lives in v.score), so show
    // each player's correct guesses from the history instead of a column of zeroes.
    return v.scores.map((s) => '<div class="jo-row">' + PG.avatar(s) + '<span class="nm">' + esc(s.name) + '</span><b>✓ ' + correctCount(v, s.id) + '</b></div>').join('');
  }

  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    const g = v.guesser || {};
    let head = '', main = '', ctl = '';
    if (v.phase === 'clue') {
      head = '<div class="jo-k">Round ' + v.round + ' of ' + v.rounds + teamTag(v) + '</div>' +
        '<div class="jo-said">' + PG.avatar(g) + '<span><b>' + esc(g.name) + '</b> is guessing</span></div>';
      main = '<div class="jo-mark">' + art() + '</div>' +
        '<div class="jo-wait">' + (v.teamsMode ? esc(v.currentTeam || '') + ' is writing clues on their phones.<br>' : 'Everyone else is writing a one-word clue on their phone.<br>') + 'Same clue twice? Both clues vanish.</div>' +
        '<div class="jo-prog"><b>' + doneCount(v) + '</b> of ' + v.givers.length + ' clues in</div>' + giverProgress(v) + timer(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show clues ›</button>' : '';
    } else if (v.phase === 'guess') {
      head = '<div class="jo-k">' + esc(g.name) + ' is guessing' + teamTag(v) + '</div><div class="jo-sub">One guess. The clues below are all that survived.' + (cancelledNote(v) ? ' ' + cancelledNote(v) + '.' : '') + '</div>';
      main = clueChips(v.shown, 'big');
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Guesser gave up ›</button>' : '';
    } else if (v.phase === 'confirm') {
      head = '<div class="jo-k">' + esc(g.name) + (v.guessSpoken ? ' said it out loud' : ' guessed') + '</div><div class="jo-sub">Did they get it right?</div>' +
        (v.guess && !v.guessSpoken ? '<div class="jo-word">' + esc(v.guess) + '</div>' : '');
      main = clueChips(v.shown, 'big');
      ctl = api.isController
        ? '<div class="jo-confirm"><button class="btn btn-primary btn-big" data-act="confirm" data-correct="1">✓ Correct</button><button class="btn btn-red btn-big" data-act="confirm" data-correct="0">✗ Wrong</button></div>' : '';
    } else if (v.phase === 'reveal') {
      head = '<div class="jo-k">The word was</div><div class="jo-word">' + esc(v.revealWord || '') + '</div>';
      main = '<div class="jo-verdict ' + (v.correct ? 'yes' : 'no') + '">' + (v.correct ? '✓ ' + esc(g.name) + ' got it! +1 for the team' : '✗ ' + esc(g.name) + ' guessed “' + esc(v.guess || '') + '”') + '</div>' +
        clueChips(v.shown, '') + cancelledList(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block jo-auto" data-act="next"' + autoStyle(v, api, 'tv') + '>Next round ›</button>' : '';
    }
    api.render(el, '<div class="jo-tv' + (((v.scores || []).length > 8) ? ' many' : '') + '"><main class="jo-main"><div class="jo-head">' + head + '</div><div class="jo-dev">' + main + '</div></main>' +
      '<aside class="jo-side"><div class="jo-side-h"><span class="jo-k">Round ' + v.round + ' / ' + v.rounds + '</span><span class="jo-k sc">' + (v.teams ? v.teams.map((t) => esc(t.name) + ' ' + t.score).join(' · ') : 'Team ' + v.score) + '</span></div>' +
      '<div class="jo-rows">' + sideRows(v) + '</div><div class="jo-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  function phone(el, v, api) {
    const me = v.me || {};
    // Teams mode: show your own team's score, not the combined total.
    const stripScore = v.teamsMode
      ? '<span>' + esc(me.team || 'Your team') + ' <b>' + (me.myTeamScore == null ? v.score : me.myTeamScore) + '</b></span>'
      : '<span>Team <b>' + v.score + '</b></span>';
    let body = '<div class="jo-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + '</span>' + stripScore + timer(v) + '</div>';
    if (v.phase === 'over') {
      const overBig = v.teams ? v.teams.map((t) => esc(t.name) + ' ' + t.score).join(' — ') : v.score + ' / ' + v.rounds;
      body += '<div class="jo-pcard"><div class="jo-mark sm">' + art() + '</div><div class="big">' + overBig + '</div>' + ratingLine(v) + '<p>' + (v.teams ? 'You are on ' + esc(me.team || 'a team') : 'Everyone guessed, everyone clued — one team score.') + '</p></div>' +
        statsHtml(v) +
        (v.teams ? v.teams.map((t) => '<div class="player-row"><span class="name">' + esc(t.name) + '</span><b>' + t.score + '</b></div>').join('')
          : v.scores.map((s) => '<div class="player-row">' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span></div>').join('')) +
        (api.isHost ? '<div class="row" style="margin-top:14px"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (v.phase === 'clue') {
      if (me.guesser) {
        body += '<div class="jo-pcard">' + PG.avatar(v.guesser) + '<div class="big">You are guessing</div><p>Look away from the other phones. Your clues are coming.</p></div>' +
          '<div class="jo-wait">' + doneCount(v) + ' of ' + v.givers.length + ' clues in</div>' + giverProgress(v);
      } else if (!me.giver) {
        // Teams mode: the other team is playing this turn. Just watch.
        body += '<div class="jo-pcard"><div class="big">' + esc(v.currentTeam || 'The other team') + ' is playing</div><p>' + esc(v.guesser.name) + ' is guessing. You are up when your team takes its turn.</p></div>' +
          '<div class="jo-wait">' + doneCount(v) + ' of ' + v.givers.length + ' clues in</div>' + giverProgress(v);
      } else if (me.clue) {
        body += '<div class="jo-pcard"><div class="big">Clue sent: “' + esc(me.clue) + '”</div><p>Waiting for the rest of the room.</p></div>' +
          '<form data-act="clue" class="jo-form"><input class="input" id="jo-clue-edit" name="text" data-keep maxlength="24" value="' + esc(me.clue) + '" placeholder="One word only" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-ghost" type="submit">Change</button></form>' +
          '<p class="jo-hint">Changed your mind? Send a new clue — it replaces the old one.</p>' +
          '<div class="jo-wait">' + doneCount(v) + ' of ' + v.givers.length + ' clues in</div>' + giverProgress(v);
      } else {
        body += '<div class="jo-role"><span>✏️ Write a clue</span></div>' +
          '<div class="jo-wordcard"><small>The secret word</small><b>' + esc(me.word || '???') + '</b></div>' +
          '<form data-act="clue" class="jo-form"><input class="input" id="jo-clue" name="text" data-keep maxlength="24" placeholder="One word only" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Send</button></form>' +
          '<p class="jo-hint">If someone else writes the same word, both clues vanish. And never write the secret word itself.</p>' + giverProgress(v);
      }
      // Host phone: skip waiting for clues without needing the TV.
      if (api.isController) body += '<button class="btn btn-ghost btn-block jo-next" data-act="next">Show clues ›</button>';
    } else if (v.phase === 'guess') {
      if (me.guesser) {
        body += '<div class="jo-role"><span>🤔 Your guess</span></div>' + clueChips(v.shown, '') + cancelledHint(v) +
          '<form data-act="guess" class="jo-form"><input class="input" id="jo-guess" name="text" data-keep maxlength="24" placeholder="Your one guess" autocomplete="off" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Guess</button></form>' +
          '<p class="jo-hint">Exact match scores right away. A close guess (like “cook” for “cooking”) goes to the host to judge.</p>' +
          '<div class="jo-or"><span>or</span></div>' +
          '<button class="btn btn-ghost btn-block" data-act="guess" data-spoken="1">🗣 I said it out loud instead</button>';
      } else {
        body += '<div class="jo-pcard">' + PG.avatar(v.guesser) + '<div class="big">' + esc(v.guesser.name) + ' is guessing</div><p>These are the clues that survived.</p></div>' +
          clueChips(v.shown, '') + cancelledHint(v);
      }
    } else if (v.phase === 'confirm') {
      if (me.guesser) {
        body += '<div class="jo-pcard"><div class="big">' + (v.guessSpoken ? 'You said it out loud' : 'Close guess — host is judging') + '</div><p>' + (v.guess && !v.guessSpoken ? 'You guessed “' + esc(v.guess) + '”. ' : '') + 'The host is judging your guess…</p></div>';
      } else if (api.isController) {
        body += '<div class="jo-pcard"><div class="big">You are the host — did they get it right?</div><p>' + esc(v.guesser.name) + (v.guessSpoken ? ' said it out loud. ' : ' guessed “' + esc(v.guess || '') + '”. ') + 'You decide, right here on your phone. No need to go to the TV.</p></div>' +
          '<div class="jo-confirm"><button class="btn btn-primary btn-big" data-act="confirm" data-correct="1">✓ Correct</button><button class="btn btn-red btn-big" data-act="confirm" data-correct="0">✗ Wrong</button></div>' +
          '<button class="btn btn-ghost btn-block jo-next" data-act="next">Skip — counts as wrong ›</button>';
      } else {
        body += '<div class="jo-pcard"><div class="big">' + esc(v.guesser.name) + (v.guessSpoken ? ' said it out loud' : ' guessed “' + esc(v.guess || '') + '”') + '</div><p>Close call. The host is judging it.</p></div>' + clueChips(v.shown, '');
      }
    } else if (v.phase === 'reveal') {
      body += '<div class="jo-pcard"><div class="big">' + (v.correct ? '✓ Got it!' : '✗ Missed it') + '</div><p>The word was <b>' + esc(v.revealWord || '') + '</b> · ' +
        esc(v.guesser.name) + ' guessed “' + esc(v.guess || '') + '”</p></div>' +
        clueChips(v.shown, '') + cancelledMini(v) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block jo-next jo-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>Next round ›</button>' : '');
    }
    api.render(el, '<div class="jo-ph">' + body + '</div>');
  }

  // mood: shell music. quietPhases: no shell whoosh; tv() plays its own sounds.
  PG.register('justone', { art, tv, phone, mood: 'playful', quietPhases: true });
})();
