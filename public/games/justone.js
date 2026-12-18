// Mind Match (Just One) screens. TV = the shared board (never shows the secret word while
// anyone is still guessing). Phone = clue-givers see the word, the guesser
// sees only the surviving clues and guesses.
(function () {
  const esc = PG.esc;
  const timer = (v) => (v.timerEnds ? '<span class="jo-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const doneCount = (v) => (v.givers || []).filter((g) => g.done).length;

  // Logo (Dec 2026 set): Two minds. Same overlapping thought bubbles, now filling the hub tile like the others.
  function art() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 125" role="img" aria-label="Mind Match"><circle cx="76" cy="58" r="44" fill="#FFFFC7"/><circle cx="124" cy="58" r="44" fill="#FCAA67"/><path d="M100 21.12 A44 44 0 0 1 100 94.88 A44 44 0 0 1 100 21.12 Z" fill="#548687"/><circle cx="76" cy="58" r="44" fill="none" stroke="#473335" stroke-width="4.5"/><circle cx="124" cy="58" r="44" fill="none" stroke="#473335" stroke-width="4.5"/><path d="M100 43 Q102.7 55.3 115 58 Q102.7 60.7 100 73 Q97.3 60.7 85 58 Q97.3 55.3 100 43Z" fill="#FFFFC7"/><circle cx="30" cy="98" r="7" fill="#FFFFC7" stroke="#473335" stroke-width="3"/><circle cx="16" cy="112" r="4" fill="#FFFFC7" stroke="#473335" stroke-width="3"/><circle cx="170" cy="98" r="7" fill="#FCAA67" stroke="#473335" stroke-width="3"/><circle cx="184" cy="112" r="4" fill="#FCAA67" stroke="#473335" stroke-width="3"/></svg>';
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
  // Reveal: what the miss cost, in plain words (Cooperative only).
  function lostNote(v) {
    if (v.teamsMode || v.correct) return '';
    if (v.lostNext) return '<p class="jo-lost">Wrong guess: the next card is lost too.</p>';
    if (v.passed) return '<p class="jo-lost">Pass: only this card is lost.</p>';
    return '';
  }
  function cancelledHint(v) {
    const n = cancelledNote(v);
    return n ? '<p class="jo-hint">' + n + '. They never reached the guesser.</p>' : '';
  }
  function clueChips(list, cls) {
    if (!list || !list.length) return '<p class="jo-none">No clues survived.</p>';
    return '<div class="jo-chips">' + list.map((c) => '<span class="jo-chip ' + (cls || '') + '">' + esc(c.text) + '</span>').join('') + '</div>';
  }
  // Guess phase, TV only: one blank sticky note per cancelled clue. It lands,
  // gets an X, then crumples into a ball and falls away. The text never shows (the guesser can see the TV).
  function goneNotes(v) {
    const n = v.cancelledCount || 0;
    if (!n) return '';
    const shown = (v.shown || []).length;
    let out = '';
    for (let i = 0; i < n; i++) out += '<span class="jo-chip big jo-gone" style="--d:' + (0.35 + (shown + i) * 0.14).toFixed(2) + 's" aria-label="Cancelled clue"></span>';
    return out;
  }
  function guessChips(v) {
    const shown = v.shown || [];
    if (!shown.length && !v.cancelledCount) return '<p class="jo-none">No clues survived.</p>';
    return '<div class="jo-chips">' + shown.map((c) => '<span class="jo-chip big">' + esc(c.text) + '</span>').join('') + goneNotes(v) + '</div>' +
      (!shown.length ? '<p class="jo-none">No clues survived.</p>' : '');
  }
  function cancelledList(v) {
    if (!v.cancelled || !v.cancelled.length) return '';
    return '<div class="jo-cancel"><div class="jo-k">Cancelled clues</div>' + v.cancelled.map((c) =>
      '<div class="jo-cx"><span class="jo-cx-word">' + esc(c.text) + '</span><span class="jo-cx-who">' + esc(c.name) + '</span><span class="jo-cx-why">' +
      (c.reason === 'word' ? 'it was the word!' : 'someone else wrote it too') + '</span></div>').join('') + '</div>';
  }
  // Teams, same word: the other team plays this word next, so its clues stay hidden here.
  function sameHiddenNote(v) {
    const n = v.shownCount || 0;
    return '<p class="jo-none jo-same-hide">' + n + ' clue' + (n === 1 ? '' : 's') + ' reached ' + esc(v.guesser ? v.guesser.name : 'the guesser') +
      '. They stay hidden: both teams are still playing this word.</p>';
  }
  function modeNoteHtml(v) {
    return v.modeNote ? '<p class="jo-hint jo-mode-note">' + esc(v.modeNote) + '</p>' : '';
  }
  function ratingLine(v) {
    return '<div class="jo-rating">' + esc(v.rating || '') + '</div>';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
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
    const big = v.teams ? v.teams.map((t) => t.name + ' ' + t.score).join(' · ') : v.score + ' / ' + v.rounds;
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

  // TV sounds. Phase changes are handled here (quietPhases), so nothing doubles up.
  // Clues in: a glass pop that rises with each clue. Clues shown: reveal, then a sad note
  // as the cancelled ones crumple. Guess reveal: a short rise, then the payoff on the stamp.
  let revealTimer = null, heard = null;
  function tvSounds(v, api) {
    if (v === heard) return; // same view re-drawn: no repeat
    heard = v;
    const p = api.prev;
    if (!p || !api.sfx) return;
    if (p.phase === v.phase && p.round === v.round && (p.currentTeam || '') === (v.currentTeam || '')) {
      if (v.phase === 'clue' && doneCount(v) > doneCount(p)) api.sfx('pop', { rate: 0.95 + Math.min(doneCount(v), 8) * 0.02, force: true });
      return;
    }
    clearTimeout(revealTimer);
    if (v.phase === 'clue') api.sfx('transition');
    else if (v.phase === 'guess') {
      if (p.phase === 'clue' && p.timerEnds && v.now >= p.timerEnds - 600) api.sfx('timeup'); // the clue timer ran out
      api.sfx('reveal');
      const shown = (v.shown || []).length;
      // the cancelled notes crumple and fall away: a soft paper scrunch as the first one balls up
      if (v.cancelledCount) revealTimer = setTimeout(() => api.sfx('crumple', { vol: 0.75 }), Math.round((0.35 + shown * 0.14 + 0.68) * 1000));
    } else if (v.phase === 'confirm') api.sfx('lock');
    else if (v.phase === 'reveal') {
      api.sfx('riser', { vol: 0.7 });
      revealTimer = setTimeout(() => {
        if (v.correct) { api.sfx('correct'); api.sfx('applause', { vol: 0.5 }); } else api.sfx('bad');
      }, 1050);
    }
  }

  function tv(el, v, api) {
    tvSounds(v, api);
    if (v.phase === 'over') { api.render(el, overHtml(v, api)); return; }
    const g = v.guesser || {};
    let head = '', main = '', ctl = '';
    if (v.phase === 'clue') {
      head = '<div class="jo-k">Round ' + v.round + ' of ' + v.rounds + teamTag(v) + '</div>' +
        '<div class="jo-said">' + PG.avatar(g) + '<span><b>' + esc(g.name) + '</b> is guessing</span></div>';
      main = '<div class="jo-mark">' + art() + '</div>' +
        '<div class="jo-wait">' + (v.teamsMode ? esc(v.currentTeam || '') + ' is writing clues on their phones.<br>' : 'Everyone else is writing a one-word clue on their phone.<br>') + 'Same clue twice? Both clues vanish.</div>' +
        '<div class="jo-prog"><b>' + doneCount(v) + '</b> of ' + v.givers.length + ' clues in</div>' + giverProgress(v) + timer(v) + modeNoteHtml(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Show clues ›</button>' : '';
    } else if (v.phase === 'guess') {
      head = '<div class="jo-k">' + esc(g.name) + ' is guessing' + teamTag(v) + '</div><div class="jo-sub">One guess. The clues below are all that survived.' + (cancelledNote(v) ? ' ' + cancelledNote(v) + '.' : '') + '</div>' + timer(v);
      main = v.sameHidden ? sameHiddenNote(v) : guessChips(v);
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block" data-act="next">Guesser passes ›</button>' : '';
    } else if (v.phase === 'confirm') {
      head = '<div class="jo-k">' + esc(g.name) + (v.guessSpoken ? ' said it out loud' : ' made a close guess') + '</div><div class="jo-sub">' +
        (v.sameHidden ? esc(v.currentTeam || 'Their team') + ' judges it on their phones.' : 'The clue-givers judge it on their phones.' + (api.isController ? ' Or tap here.' : '')) + '</div>' +
        (v.guess && !v.guessSpoken ? '<div class="jo-word">' + esc(v.guess) + '</div>' : '');
      main = v.sameHidden ? sameHiddenNote(v) : clueChips(v.shown, 'big');
      ctl = api.isController
        ? '<div class="jo-confirm"><button class="btn btn-primary btn-big" data-act="confirm" data-correct="1">✓ Correct</button><button class="btn btn-red btn-big" data-act="confirm" data-correct="0">✗ Wrong</button></div>' : '';
    } else if (v.phase === 'reveal' && v.sameMiss) {
      // Teams, same word: the other team plays this word next. Result only, no word.
      head = '<div class="jo-k">' + esc(v.currentTeam || '') + ' turn done</div><div class="jo-word">???</div>';
      main = '<div class="jo-verdict ' + (v.correct ? 'yes' : 'no') + '">' + (v.correct ? '✓ ' + esc(g.name) + ' got it! +1' : '✗ ' + esc(g.name) + ' missed') + '</div>' +
        '<div class="jo-later"><p class="jo-none">' + (v.sameWordOutOfTries ? 'Both teams are out of guesses. No point for this word.' : 'The word stays secret. The other team goes next.') + '</p></div>';
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block jo-auto" data-act="next"' + autoStyle(v, api, 'tv') + '>' + (v.sameWordOutOfTries ? 'Next round' : 'Next team') + ' ›</button>' : '';
    } else if (v.phase === 'reveal') {
      // Staged (CSS delays): the word flips up, the verdict stamps down at about 1 s, then the clues and the cancelled ones.
      head = '<div class="jo-k">The word was</div><div class="jo-word jo-flip">' + esc(v.revealWord || '') + '</div>';
      main = '<div class="jo-verdict ' + (v.correct ? 'yes' : 'no') + '">' + (v.correct ? '✓ ' + esc(g.name) + ' got it! +1' : v.passed ? '✗ ' + esc(g.name) + (v.guess === '(out of time)' ? ' ran out of time' : ' passed') : '✗ ' + esc(g.name) + ' guessed “' + esc(v.guess || '') + '”') + '</div>' +
        lostNote(v) + '<div class="jo-later">' + clueChips(v.shown, '') + cancelledList(v) + '</div>';
      ctl = api.isController ? '<button class="btn btn-ghost btn-sm btn-block jo-auto" data-act="next"' + autoStyle(v, api, 'tv') + '>Next round ›</button>' : '';
    }
    api.render(el, '<div class="jo-tv' + (((v.scores || []).length > 8) ? ' many' : '') + '" data-phase="' + esc(v.phase) + '"><main class="jo-main"><div class="jo-head">' + head + '</div><div class="jo-dev">' + main + '</div></main>' +
      '<aside class="jo-side"><div class="jo-side-h"><span class="jo-k">Round ' + v.round + ' / ' + v.rounds + '</span><span class="jo-k sc" id="jo-sc-' + (v.teams ? v.teams.map((t) => t.score).join('-') : v.score) + '">' + (v.teams ? v.teams.map((t) => esc(t.name) + ' ' + t.score).join(' · ') : 'Score ' + v.score) + '</span></div>' +
      '<div class="jo-rows">' + sideRows(v) + '</div><div class="jo-ctl">' + ctl + '</div></aside></div>');
  }

  // ---------------------------------------------------------------- phone
  // Phones stay silent, but the guesser (looking away) feels it when the clues arrive,
  // and everyone feels a got-it.
  function phoneHaptics(v, api) {
    const p = api.prev;
    if (!p || !navigator.vibrate || p.phase === v.phase) return;
    const me = v.me || {};
    try {
      if (v.phase === 'guess' && me.guesser) navigator.vibrate([40, 60, 40]);
      else if (v.phase === 'reveal' && v.correct) navigator.vibrate(60);
    } catch (e) { /* no haptics */ }
  }

  function phone(el, v, api) {
    phoneHaptics(v, api);
    const me = v.me || {};
    // Teams mode: show your own team's score, not the combined total.
    const stripScore = v.teamsMode
      ? '<span>' + esc(me.team || 'Your team') + ' <b>' + (me.myTeamScore == null ? v.score : me.myTeamScore) + '</b></span>'
      : '<span>Score <b>' + v.score + '</b></span>';
    let body = '<div class="jo-strip"><span>Round <b>' + v.round + '</b> / ' + v.rounds + '</span>' + stripScore + timer(v) + '</div>';
    if (v.phase === 'over') {
      const overBig = v.teams ? v.teams.map((t) => esc(t.name) + ' ' + t.score).join(' · ') : v.score + ' / ' + v.rounds;
      body += '<div class="jo-pcard"><div class="jo-mark sm">' + art() + '</div><div class="big">' + overBig + '</div>' + ratingLine(v) + '<p>' + (v.teams ? 'You are on ' + esc(me.team || 'a team') : 'Everyone guessed, everyone clued. One team score.') + '</p></div>' +
        // Host buttons right under the result, so they never fall below the fold.
        (api.isHost ? '<div class="row" style="margin:12px 0"><button class="btn btn-primary grow" data-core="rematch">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '') +
        statsHtml(v);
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
          '<form data-act="clue" class="jo-form"><input class="input" id="jo-clue-edit" name="text" data-keep maxlength="24" value="' + esc(me.clue) + '" placeholder="One word only" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send">' +
          '<button class="btn btn-ghost" type="submit">Change</button></form>' +
          '<p class="jo-hint">Changed your mind? Send a new clue to replace it.</p>' +
          '<div class="jo-wait">' + doneCount(v) + ' of ' + v.givers.length + ' clues in</div>' + giverProgress(v);
      } else {
        body += '<div class="jo-role"><span>Write a clue</span></div>' +
          '<div class="jo-wordcard"><small>The secret word</small><b>' + esc(me.word || '???') + '</b></div>' +
          '<form data-act="clue" class="jo-form"><input class="input" id="jo-clue" name="text" data-keep maxlength="24" placeholder="One word only" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Send</button></form>' +
          '<p class="jo-hint">If someone else writes the same word, both clues vanish. And never write the secret word itself.</p>' + giverProgress(v);
      }
      body += modeNoteHtml(v);
      // Host phone: skip waiting for clues without needing the TV.
      if (api.isController) body += '<button class="btn btn-ghost btn-block jo-next" data-act="next">Show clues ›</button>';
    } else if (v.phase === 'guess') {
      if (me.guesser) {
        body += '<div class="jo-role"><span>Your guess</span></div>' + clueChips(v.shown, '') + cancelledHint(v) +
          '<form data-act="guess" class="jo-form"><input class="input" id="jo-guess" name="text" data-keep maxlength="24" placeholder="Your one guess" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send">' +
          '<button class="btn btn-primary" type="submit">Guess</button></form>' +
          '<p class="jo-hint">Close guesses go to your clue-givers to judge.</p>' +
          '<div class="jo-or"><span>or</span></div>' +
          '<div class="jo-confirm"><button class="btn btn-ghost" data-act="guess" data-spoken="1">' + PG.icon('speak') + ' Said it out loud</button>' +
          '<button class="btn btn-ghost" data-act="pass" data-confirm="Pass? You lose only this card.">Pass</button></div>' +
          (v.teamsMode ? '' : '<p class="jo-hint">A wrong guess loses the next card too. A pass does not.</p>');
      } else {
        body += '<div class="jo-pcard">' + PG.avatar(v.guesser) + '<div class="big">' + esc(v.guesser.name) + ' is guessing</div><p>' +
          (v.sameHidden ? 'Both teams are still playing this word.' : 'These are the clues that survived.') + '</p></div>' +
          (v.sameHidden ? sameHiddenNote(v) : clueChips(v.shown, '') + cancelledHint(v)) +
          // Phones only: the host can move on if the guesser's phone went quiet.
          (api.isController && api.mode === 'phones' ? '<button class="btn btn-ghost btn-block jo-next" data-act="next" data-confirm="Pass for the guesser? Only this card is lost.">Guesser passes ›</button>' : '');
      }
    } else if (v.phase === 'confirm') {
      const phones = api.mode === 'phones';
      // Clue-givers judge on their phones in every mode. They see the word; the guesser never does.
      const wordCard = me.word ? '<div class="jo-wordcard jo-judge-word"><small>The secret word</small><b>' + esc(me.word) + '</b></div>' : '';
      const judgeBtns = '<div class="jo-confirm"><button class="btn btn-primary btn-big" data-act="confirm" data-correct="1">✓ Correct</button><button class="btn btn-red btn-big" data-act="confirm" data-correct="0">✗ Wrong</button></div>';
      if (me.guesser) {
        // Phones only: the clue-givers judge, so a host who is guessing is never stuck.
        body += '<div class="jo-pcard"><div class="big">' + (v.guessSpoken ? 'You said it out loud' : 'Close guess. Your clue-givers judge it.') + '</div><p>' + (v.guess && !v.guessSpoken ? 'You guessed “' + esc(v.guess) + '”. ' : '') + 'Your clue-givers are judging…</p></div>' +
          (api.isController && phones ? '<button class="btn btn-ghost btn-block jo-next" data-act="next" data-confirm="Skip? It counts as a miss.">Skip (counts as wrong) ›</button>' : '');
      } else if (me.giver && !api.isController) {
        body += '<div class="jo-pcard"><div class="big">Did they get it right?</div><p>' + esc(v.guesser.name) + (v.guessSpoken ? ' said it out loud. ' : ' guessed “' + esc(v.guess || '') + '”. ') + 'Any clue-giver can judge.</p></div>' + wordCard + judgeBtns;
      } else if (api.isController) {
        body += '<div class="jo-pcard"><div class="big">Host: did they get it right?</div><p>' + esc(v.guesser.name) + (v.guessSpoken ? ' said it out loud. ' : (v.guess ? ' guessed “' + esc(v.guess) + '”. ' : ' made a close guess. ')) + 'You decide, right here on your phone. No need to go to the TV.</p></div>' + wordCard +
          '<div class="jo-confirm"><button class="btn btn-primary btn-big" data-act="confirm" data-correct="1">✓ Correct</button><button class="btn btn-red btn-big" data-act="confirm" data-correct="0">✗ Wrong</button></div>' +
          '<button class="btn btn-ghost btn-block jo-next" data-act="next">Skip (counts as wrong) ›</button>';
      } else {
        body += '<div class="jo-pcard"><div class="big">' + esc(v.guesser.name) + (v.guessSpoken ? ' said it out loud' : (v.guess ? ' guessed “' + esc(v.guess) + '”' : ' made a guess')) + '</div><p>' + 'The clue-givers are judging the guess…' + '</p></div>' +
          (v.sameHidden ? '' : clueChips(v.shown, ''));
      }
    } else if (v.phase === 'reveal' && v.sameMiss) {
      body += '<div class="jo-pcard"><div class="big">' + esc(v.currentTeam || 'Their team') + (v.passed ? ' passed' : ' missed') + '</div><p>' + (v.sameWordOutOfTries ? 'Both teams are out of guesses. No point for this word.' : 'The word stays secret. The other team goes next.') + '</p></div>' +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block jo-next jo-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>' + (v.sameWordOutOfTries ? 'Next round' : 'Next team') + ' ›</button>' : '');
    } else if (v.phase === 'reveal') {
      body += '<div class="jo-pcard"><div class="big">' + (v.correct ? '✓ Got it!' : v.passed ? 'Passed' : '✗ Missed it') + '</div><p>The word was <b>' + esc(v.revealWord || '') + '</b> · ' +
        esc(v.guesser.name) + (v.passed ? ' passed' : ' guessed “' + esc(v.guess || '') + '”') + '</p>' + lostNote(v) + '</div>' +
        clueChips(v.shown, '') + cancelledMini(v) +
        (api.isController ? '<button class="btn btn-primary btn-big btn-block jo-next jo-auto" data-act="next"' + autoStyle(v, api, 'ph') + '>Next round ›</button>' : '');
    }
    api.render(el, '<div class="jo-ph" data-phase="' + esc(v.phase) + '">' + body + '</div>');
  }

  // mood: the cozy playlist. quietPhases: no shell phase chime; tv() plays its own sounds.
  // Look (host setting): warm (default), night, garden. The shell puts it on body[data-gtheme].
  const LOOKS = ['warm', 'night', 'garden'];
  const themeOf = (settings) => (settings && LOOKS.indexOf(settings.look) >= 0 ? settings.look : 'warm');
  // The Party view reads better than Themed here (Themed is pale on a TV), so new rooms start in Party.
  PG.register('justone', { art, tv, phone, mood: 'cozy', quietPhases: true, themeOf, preferSkin: 'party' });
})();
