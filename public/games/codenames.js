// Codenames screens. TV = the board everyone looks at. Phone = your team, your clue, your guesses.
(function () {
  const esc = PG.esc;
  const TEAM = { red: 'Red', blue: 'Blue' };
  const COLOR_NAME = { red: 'Red agent', blue: 'Blue agent', neutral: 'Bystander', assassin: 'Assassin' };

  function art() {
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg">' +
      '<g transform="rotate(-14 60 70)"><rect x="18" y="34" width="78" height="52" rx="7" fill="#2f7de1"/><rect x="26" y="66" width="62" height="13" rx="3" fill="#fff" opacity=".9"/><circle cx="57" cy="50" r="9" fill="#173f80"/></g>' +
      '<g transform="rotate(10 140 70)"><rect x="104" y="34" width="78" height="52" rx="7" fill="#1b1b1b"/><text x="143" y="66" font-size="26" text-anchor="middle">☠</text></g>' +
      '<g><rect x="60" y="44" width="80" height="54" rx="7" fill="#eedfc0" stroke="#c9b48a" stroke-width="2"/><rect x="68" y="74" width="64" height="16" rx="3" fill="#fbf7ef"/><text x="100" y="86.5" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="12" text-anchor="middle" fill="#2a2420">AGENT</text>' +
      '<rect x="88" y="52" width="24" height="16" rx="3" fill="#e8443a"/></g></svg>';
  }

  // number picker + reveal selection live only on this phone
  let pickedNumber = 1;
  document.addEventListener('click', (e) => {
    const n = e.target.closest('.cn-num');
    if (!n) return;
    pickedNumber = n.dataset.n === 'inf' ? 'inf' : Number(n.dataset.n);
    document.querySelectorAll('.cn-num').forEach((b) => b.classList.toggle('on', b === n));
    const hidden = document.getElementById('cn-number');
    if (hidden) hidden.value = pickedNumber;
  });

  function fit(word) {
    const n = word.length;
    return n > 11 ? 'xl' : n > 9 ? 'l' : n > 7 ? 'm' : '';
  }
  function newlyRevealed(v, prev) {
    if (!prev || !prev.board || prev.board.length !== v.board.length) return new Set();
    const s = new Set();
    v.board.forEach((c, i) => { if (c.revealed && !prev.board[i].revealed) s.add(i); });
    return s;
  }
  function card(c, i, opts) {
    const cls = ['cn-card', 'f-' + fit(c.word)];
    if (c.revealed) cls.push('revealed', c.color);
    else if (c.color) cls.push('key', 'key-' + c.color);
    if (opts.flip && opts.flip.has(i)) cls.push('flip');
    if (opts.tap && !c.revealed) cls.push('tap');
    if (opts.mark === i) cls.push('picked');
    const marks = c.marks && c.marks.length && !c.revealed
      ? '<div class="cn-marks">' + c.marks.map((m) => PG.avatar(m, { cls: 'cn-mark' })).join('') + '</div>' : '';
    const attrs = opts.tap && !c.revealed ? ' data-act="mark" data-index="' + i + '"' : '';
    return '<div class="' + cls.join(' ') + '"' + attrs + '><div class="cn-face"><span class="cn-word">' + esc(c.word) + '</span></div>' + marks + '</div>';
  }
  function board(v, opts) {
    return '<div class="cn-board s' + v.size + '">' + v.board.map((c, i) => card(c, i, opts)).join('') + '</div>';
  }
  function guessPips(v) {
    if (v.guessesLeft === null) return '<span class="cn-pips">Unlimited guesses</span>';
    return '<span class="cn-pips">' + PG.plural(v.guessesLeft, 'guess', 'guesses') + ' left</span>';
  }
  function timer(v) { return v.timerEnds ? '<span class="cn-timer" data-ends="' + v.timerEnds + '"></span>' : ''; }
  function spyName(v, team) { const s = v.roster[team].find((p) => p.role === 'spymaster'); return s ? s.name : 'Spymaster'; }
  function historyHtml(v, team, limit) {
    const items = v.history.filter((h) => !team || h.team === team).slice(-(limit || 99));
    if (!items.length) return '<div class="cn-log-empty">No clues yet</div>';
    return items.map((h) => '<div class="cn-log-item ' + h.team + '"><div class="cn-log-clue"><b>' + (h.word ? esc(h.word) : '🗣️ Clue') + '</b><span>' + esc(h.number) + '</span></div>' +
      '<div class="cn-log-guesses">' + h.guesses.map((g) => '<span class="g ' + g.color + '">' + esc(g.word) + '</span>').join('') + '</div></div>').join('');
  }

  // ---------------------------------------------------------------- TV
  function tvSide(v, team) {
    const active = v.turn === team && v.phase !== 'over' && v.phase !== 'teams';
    return '<aside class="cn-side ' + team + (active ? ' active' : '') + '">' +
      '<div class="cn-team-head"><div><div class="cn-team-name">' + TEAM[team].toUpperCase() + '</div><small>' + (v.startTeam === team ? 'went first' : '&nbsp;') + '</small></div>' +
      '<div class="cn-left"><b>' + v.left[team] + '</b><small>left</small></div></div>' +
      '<div class="cn-roster">' + v.roster[team].map((p) =>
        '<div class="cn-member' + (p.role === 'spymaster' ? ' spy' : '') + '">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span>' + (p.role === 'spymaster' ? '<em>Spymaster</em>' : '') + '</div>').join('') + '</div>' +
      '<div class="cn-log" >' + historyHtml(v, team, 6) + '</div></aside>';
  }
  function tvBanner(v) {
    if (v.phase === 'clue') {
      return '<div class="cn-banner ' + v.turn + '"><div class="cn-thinking"><span class="cn-dot"></span><span class="cn-dot"></span><span class="cn-dot"></span></div>' +
        '<div><div class="cn-banner-small">' + TEAM[v.turn].toUpperCase() + ' SPYMASTER</div><div class="cn-banner-big">' + esc(spyName(v, v.turn)) + ' is thinking of a clue</div></div>' + timer(v) + '</div>';
    }
    if (v.phase === 'guess' && v.clue) {
      return '<div class="cn-banner ' + v.turn + ' cluecard"><div class="cn-banner-small">' + TEAM[v.turn].toUpperCase() + ' CLUE</div>' +
        '<div class="cn-clue' + (v.clue.word ? '' : ' spoken') + '"><span class="w">' + (v.clue.word ? esc(v.clue.word) : 'CLUE FOR') + '</span><span class="n">' + esc(v.clue.number) + '</span></div>' + guessPips(v) + timer(v) + '</div>';
    }
    return '';
  }
  function tvTeams(v, api) {
    const col = (team) => '<div class="cn-pickcol ' + team + (v.ready[team] ? ' ready' : '') + '"><h2>' + TEAM[team].toUpperCase() + ' TEAM</h2>' +
      v.roster[team].map((p) => '<div class="cn-member big' + (p.role === 'spymaster' ? ' spy' : '') + '">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span>' + (p.role === 'spymaster' ? '<em>Spymaster</em>' : '') + '</div>').join('') +
      '<div class="cn-ready">' + (v.ready[team] ? '✔ Ready' : 'Needs a Spymaster and a guesser') + '</div></div>';
    return '<div class="cn-tv cn-teams-tv"><div class="cn-teams-head"><h1>Pick your teams</h1><p>Choose Red or Blue on your phone. One person per team is the Spymaster.</p></div>' +
      '<div class="cn-teams-cols">' + col('red') + '<div class="cn-vs">VS</div>' + col('blue') + '</div>' +
      '<div class="cn-teams-actions"><button class="btn btn-ghost" data-act="shuffleTeams">🔀 Shuffle teams</button>' +
      '<button class="btn btn-primary btn-big" data-act="begin"' + (v.ready.red && v.ready.blue ? '' : ' disabled') + '>START THE GAME</button></div></div>';
  }
  function overlay(v, isController) {
    if (v.phase !== 'over') return '';
    return '<div class="cn-over ' + v.winner + '"><div class="cn-over-card"><div class="cn-over-kicker">MISSION COMPLETE</div>' +
      '<div class="cn-over-title">' + TEAM[v.winner].toUpperCase() + ' WINS</div><p>' + esc(v.winReason) + '</p>' +
      (isController ? '<div class="row" style="justify-content:center;margin-top:18px"><button class="btn btn-primary btn-big" data-core="restart">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button></div>' : '<p class="dim">The host can start a new game.</p>') +
      '</div></div>';
  }
  function tv(el, v, api) {
    if (v.phase === 'teams') { api.render(el, tvTeams(v, api)); return; }
    const flip = newlyRevealed(v, api.prev);
    api.render(el, '<div class="cn-tv turn-' + v.turn + ' phase-' + v.phase + '">' + tvSide(v, 'red') +
      '<main class="cn-center">' + tvBanner(v) + board(v, { flip }) + '</main>' + tvSide(v, 'blue') +
      overlay(v, api.isController) + '</div>');
  }

  // ---------------------------------------------------------------- phone
  function scoreStrip(v) {
    return '<div class="cn-strip"><div class="cn-score red' + (v.turn === 'red' && v.phase !== 'over' ? ' on' : '') + '"><b>' + v.left.red + '</b> Red</div>' +
      '<div class="cn-score blue' + (v.turn === 'blue' && v.phase !== 'over' ? ' on' : '') + '"><b>' + v.left.blue + '</b> Blue</div></div>';
  }
  function myBadge(v) {
    if (!v.me) return '<div class="cn-me none">You are watching</div>';
    return '<div class="cn-me ' + v.me.team + '">' + TEAM[v.me.team] + ' team · ' + (v.me.role === 'spymaster' ? '🕵️ Spymaster' : 'Guesser') + '</div>';
  }
  function phoneTeams(v, api) {
    const me = v.me || {};
    const roster = (team) => v.roster[team].map((p) => '<div class="cn-member">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span>' + (p.role === 'spymaster' ? '<em>Spy</em>' : '') + '</div>').join('') || '<div class="dim">Nobody yet</div>';
    return '<div class="cn-ph">' +
      '<h2 class="cn-ph-title">Pick a team</h2>' +
      '<div class="cn-picks">' + ['red', 'blue'].map((t) =>
        '<button class="cn-pick ' + t + (me.team === t ? ' on' : '') + '" data-act="setTeam" data-team="' + t + '"><span>' + TEAM[t].toUpperCase() + '</span><div class="cn-pick-roster">' + roster(t) + '</div></button>').join('') + '</div>' +
      (me.team ? '<div class="seg cn-role"><button class="' + (me.role === 'operative' ? 'on' : '') + '" data-act="setRole" data-role="operative">Guesser</button><button class="' + (me.role === 'spymaster' ? 'on' : '') + '" data-act="setRole" data-role="spymaster">🕵️ Spymaster</button></div>' : '') +
      '<p class="help center" style="margin-top:12px">The Spymaster sees the secret key and gives the clues.</p>' +
      (api.isHost ? '<div class="stack" style="margin-top:18px"><button class="btn btn-primary btn-big btn-block" data-act="begin"' + (v.ready.red && v.ready.blue ? '' : ' disabled') + '>START THE GAME</button>' +
        '<button class="btn btn-ghost btn-block" data-act="shuffleTeams">🔀 Shuffle teams</button></div>'
        : '<div class="wait-note">' + (v.ready.red && v.ready.blue ? 'Teams look good. Waiting for the host' : 'Each team needs a Spymaster and a guesser') + '<span class="dots"></span></div>') +
      '</div>';
  }
  function clueForm(v) {
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
    if (v.spokenClues) {
      return '<div class="cn-clueform"><div class="cn-banner-small" style="margin-bottom:6px">YOUR TURN</div>' +
        '<div class="cn-say">Say your one-word clue out loud.<br>Then tap how many words it is for.</div>' +
        '<div class="cn-nums big">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button class="cn-num" data-act="clue" data-number="' + n + '">' + n + '</button>').join('') +
        '<button class="cn-num" data-act="clue" data-number="0">0</button><button class="cn-num" data-act="clue" data-number="inf">∞</button></div>' +
        '<p class="help">0 or ∞ means your team can keep guessing.</p></div>';
    }
    if (pickedNumber !== 'inf' && !nums.includes(pickedNumber)) pickedNumber = 1;
    return '<form class="cn-clueform" data-act="clue">' +
      '<div class="cn-banner-small" style="margin-bottom:8px">YOUR TURN. GIVE A CLUE</div>' +
      '<input class="input" id="cn-word" name="word" data-keep maxlength="20" placeholder="One word" autocomplete="off" autocapitalize="characters" spellcheck="false">' +
      '<input type="hidden" id="cn-number" name="number" value="' + pickedNumber + '">' +
      '<div class="cn-nums">' + nums.map((n) => '<button type="button" class="cn-num' + (pickedNumber === n ? ' on' : '') + '" data-n="' + n + '">' + n + '</button>').join('') +
      '<button type="button" class="cn-num' + (pickedNumber === 'inf' ? ' on' : '') + '" data-n="inf">∞</button></div>' +
      '<button class="btn btn-primary btn-block btn-big" type="submit">SEND CLUE</button>' +
      '<p class="help">The number is how many words your clue points to. 0 or ∞ means unlimited guesses.</p></form>';
  }
  function phoneBanner(v) {
    if (v.phase === 'clue') return '<div class="cn-ph-banner ' + v.turn + '">' + (v.me && v.me.canClue ? 'Your team is waiting on you' : esc(spyName(v, v.turn)) + ' (' + TEAM[v.turn] + ') is thinking') + timer(v) + '</div>';
    if (v.phase === 'guess' && v.clue) return '<div class="cn-ph-banner ' + v.turn + ' clue"><span class="w">' + (v.clue.word ? esc(v.clue.word) : '🗣️') + '</span><span class="n">' + esc(v.clue.number) + '</span><small>' + guessPips(v) + '</small>' + timer(v) + '</div>';
    return '';
  }
  function guessBar(v) {
    if (!v.me || !v.me.canGuess) return '';
    const m = v.me.mark;
    const c = m !== null && m !== undefined ? v.board[m] : null;
    return '<div class="cn-guessbar">' +
      (c && !c.revealed ? '<button class="btn btn-primary btn-big grow" data-act="reveal" data-index="' + m + '">Reveal ' + esc(c.word) + '</button>'
        : '<div class="cn-guesshint grow">Tap a word to point at it. Tap Reveal to guess.</div>') +
      '<button class="btn btn-ghost" data-act="pass"' + (v.guessesMade < 1 ? ' disabled' : '') + '>End turn</button></div>';
  }
  function phone(el, v, api) {
    if (v.phase === 'teams') { api.render(el, phoneTeams(v, api)); return; }
    const flip = newlyRevealed(v, api.prev);
    const tap = !!(v.me && v.me.canGuess);
    let body = scoreStrip(v) + myBadge(v);
    if (v.phase === 'over') {
      body += '<div class="cn-ph-over ' + v.winner + '"><div class="t">' + TEAM[v.winner].toUpperCase() + ' WINS</div><p>' + esc(v.winReason) + '</p>' +
        (v.me && v.me.team === v.winner ? '<div class="cn-you-won">🎉 Your team won!</div>' : '') + '</div>' +
        (api.isHost ? '<div class="row" style="margin:12px 0"><button class="btn btn-primary grow" data-core="restart">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else {
      body += phoneBanner(v);
      if (v.me && v.me.canClue) body += clueForm(v);
    }
    body += board(v, { flip, tap, mark: v.me ? v.me.mark : null });
    if (v.me && v.me.role === 'spymaster' && v.phase !== 'over') body += '<p class="help center">You see the secret key. Do not show your phone!</p>';
    body += '<details class="cn-history"><summary>Clue history</summary>' + historyHtml(v) + '</details>';
    if (api.isHost && (v.phase === 'clue' || v.phase === 'guess')) body += '<p class="center"><button class="link-btn" data-act="skipTurn" data-confirm="Skip ' + TEAM[v.turn] + '\'s turn?">Skip this turn</button></p>';
    body += guessBar(v);
    api.render(el, '<div class="cn-ph' + (tap ? ' guessing' : '') + '">' + body + '</div>');
  }

  PG.register('codenames', { art, tv, phone });
})();
