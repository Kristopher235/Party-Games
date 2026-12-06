// Chameleon screens. TV = topic card + clue board. Phone = your secret card, your clue, your vote.
(function () {
  const esc = PG.esc;
  const COLS = ['A', 'B', 'C', 'D'];
  const HEADS = ['#ff5a6e', '#3d8bff', '#ffb627', '#a66bff', '#17c3b2', '#ff8a3d', '#ff6bc6', '#2fd27a'];
  const headColor = (name) => HEADS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % HEADS.length];

  function art() {
    let cells = '';
    for (let i = 0; i < 16; i++) {
      const x = 46 + (i % 4) * 28, y = 18 + Math.floor(i / 4) * 23;
      cells += '<rect x="' + x + '" y="' + y + '" width="25" height="20" rx="4" fill="' + (i === 6 ? '#ffcf3f' : '#fff') + '" opacity="' + (i === 6 ? 1 : 0.9) + '"/>';
    }
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg"><rect x="38" y="8" width="128" height="106" rx="12" fill="#0e6b45" opacity=".55"/>' + cells +
      '<text x="150" y="112" font-size="54" text-anchor="middle">🦎</text></svg>';
  }

  // "tap to peek" card state lives on this phone only
  let peek = false, peekRound = 0;
  document.addEventListener('click', (e) => {
    const c = e.target.closest('.ch-peek');
    if (!c) return;
    peek = !peek;
    document.querySelectorAll('.ch-peek').forEach((n) => n.classList.toggle('open', peek));
  });

  function grid(v, opts = {}) {
    const words = v.topic.words;
    let html = '<div class="ch-card' + (opts.cls ? ' ' + opts.cls : '') + '" style="--head:' + headColor(v.topic.name) + '"><div class="ch-card-head"><span class="ch-topic-k">TOPIC</span><span class="ch-topic">' + esc(v.topic.name) + '</span></div>';
    html += '<div class="ch-grid"><span></span>' + COLS.map((c) => '<span class="ch-col">' + c + '</span>').join('');
    const rows = Math.ceil(words.length / 4);
    for (let r = 0; r < rows; r++) {
      html += '<span class="ch-row">' + (r + 1) + '</span>';
      for (let c = 0; c < 4; c++) {
        const i = r * 4 + c;
        if (i >= words.length) { html += '<span></span>'; continue; }
        const cls = ['ch-cell'];
        if (opts.secret !== null && opts.secret !== undefined && i === opts.secret) cls.push('secret');
        if (opts.guess !== null && opts.guess !== undefined && i === opts.guess) cls.push(opts.guess === opts.secret ? 'guess-right' : 'guess-wrong');
        if (opts.tap) cls.push('tap');
        const attrs = opts.tap ? ' data-act="guess" data-index="' + i + '" data-confirm="Guess ' + esc(words[i]) + '?"' : '';
        html += '<span class="' + cls.join(' ') + '"' + attrs + '>' + esc(words[i]) + '</span>';
      }
    }
    return html + '</div></div>';
  }
  const timer = (v) => (v.timerEnds ? '<span class="ch-timer" data-ends="' + v.timerEnds + '"></span>' : '');
  const pname = (v, id) => { const p = v.players.find((x) => x.id === id); return p ? p.name : 'Someone'; };
  function outcomeText(v) {
    const ch = pname(v, v.chameleon);
    switch (v.outcome) {
      case 'escaped': return { big: 'The Chameleon escaped!', small: 'You voted out ' + esc(pname(v, v.accused)) + '. ' + esc(ch) + ' was the Chameleon.' };
      case 'tie': return { big: 'Tie vote. The Chameleon slips away!', small: esc(ch) + ' was the Chameleon.' };
      case 'guessed': return { big: 'Caught, but they guessed it!', small: esc(ch) + ' knew the word was ' + esc(v.secretWord) + '.' };
      case 'caught': return { big: 'Chameleon caught!', small: esc(ch) + ' guessed ' + esc(v.topic.words[v.guess]) + '. The word was ' + esc(v.secretWord) + '.' };
      case 'left': return { big: 'The Chameleon ran off!', small: esc(ch) + ' left the game.' };
      case 'short': return { big: 'Round over', small: 'Not enough players left.' };
      default: return { big: '', small: '' };
    }
  }
  function stepText(v) {
    switch (v.phase) {
      case 'reveal': return 'Check your phone for your secret card';
      case 'clues': return v.clueMode === 'spoken' ? esc(pname(v, v.current)) + ', say your clue out loud' : esc(pname(v, v.current)) + ' is typing a clue';
      case 'discuss': return 'Discuss! Who is the Chameleon?';
      case 'vote': return v.revote ? 'Tie! Vote again between the tied players' : 'Vote on your phone';
      case 'accuse': return v.accused ? 'The group accuses...' : 'It\'s a tie...';
      case 'guess': return esc(pname(v, v.chameleon)) + ' was the Chameleon! One guess to escape...';
      case 'result':
      case 'over': return outcomeText(v).big;
      default: return '';
    }
  }

  // ---------------------------------------------------------------- TV
  function tvPlayer(v, p) {
    const cls = ['ch-pl'];
    if (v.current === p.id) cls.push('current');
    if (p.isChameleon) cls.push('was-ch');
    if (v.accused === p.id) cls.push('accused');
    let right = '';
    if (v.phase === 'reveal') right = p.ready ? '<span class="ch-tag ok">Ready</span>' : '<span class="ch-tag">Looking...</span>';
    else if (v.phase === 'vote') right = p.voted ? '<span class="ch-tag ok">Voted</span>' : '<span class="ch-tag">...</span>';
    else if (v.tally) {
      const n = v.tally.counts[p.id] || 0;
      right = '<span class="ch-votes">' + (n ? '<b>' + n + '</b> vote' + (n === 1 ? '' : 's') : '') + '</span>';
    }
    let clue = '';
    if (p.clue) clue = p.clue.spoken ? '<span class="ch-bubble spoken">🗣️ said it</span>' : p.clue.skipped ? '<span class="ch-bubble skip">no clue</span>' : '<span class="ch-bubble">' + esc(p.clue.text) + '</span>';
    else if (v.current === p.id) clue = '<span class="ch-bubble typing"><i></i><i></i><i></i></span>';
    const arrow = p.votedFor ? '<span class="ch-arrow">→ ' + esc(pname(v, p.votedFor)) + '</span>' : '';
    const pts = v.roundPoints && v.roundPoints[p.id] ? '<span class="ch-plus">+' + v.roundPoints[p.id] + '</span>' : '';
    return '<div class="' + cls.join(' ') + '">' + PG.avatar(p) + '<div class="ch-pl-mid"><div class="ch-pl-name">' + esc(p.name) +
      (p.isChameleon ? ' <span class="ch-lizard">🦎</span>' : '') + '<span class="ch-score">' + p.score + '</span>' + pts + '</div>' + clue + arrow + '</div>' + right + '</div>';
  }
  function tvControls(v) {
    if (v.phase === 'reveal') return '<button class="btn btn-primary" data-act="startClues">Everyone ready</button>';
    if (v.phase === 'clues') return '<button class="btn btn-ghost" data-act="advance">' + (v.clueMode === 'spoken' ? 'Next player' : 'Skip this clue') + '</button>';
    if (v.phase === 'discuss') return '<button class="btn btn-primary" data-act="advance">Vote now</button>';
    if (v.phase === 'vote') return '<button class="btn btn-ghost" data-act="advance" data-confirm="Count the votes now?">Count votes now</button>';
    if (v.phase === 'result') return '<button class="btn btn-primary btn-big" data-act="nextRound">Next round</button>';
    if (v.phase === 'over') return '<button class="btn btn-primary btn-big" data-core="restart">Play again</button><button class="btn btn-ghost btn-big" data-core="lobby">Back to lobby</button>';
    return '';
  }
  function tvOverlay(v) {
    if (v.phase === 'accuse') {
      return '<div class="ch-overlay"><div class="ch-drum">' + (v.accused
        ? '<div class="k">THE GROUP ACCUSES</div>' + PG.avatar(v.players.find((p) => p.id === v.accused) || {}, { cls: 'ch-big-av' }) + '<div class="t">' + esc(pname(v, v.accused)) + '</div>'
        : '<div class="k">IT\'S A TIE</div><div class="t">' + (v.revote ? 'Second vote!' : 'Nobody is out') + '</div>') + '</div></div>';
    }
    if (v.phase === 'over') {
      return '<div class="ch-overlay"><div class="ch-drum"><div class="k">GAME OVER</div><div class="t">🏆 ' + v.winners.map((id) => esc((v.scoreboard.find((s) => s.id === id) || {}).name)).join(' & ') + '</div><div class="ch-winner">win' + (v.winners.length > 1 ? '' : 's') + ' with ' + v.target + ' points</div></div></div>';
    }
    return '';
  }
  function tv(el, v, api) {
    const done = v.phase === 'result' || v.phase === 'over';
    const html = '<div class="ch-tv phase-' + v.phase + '">' +
      '<header class="ch-top"><div class="ch-round">Round ' + v.round + ' <span>first to ' + v.target + '</span></div><div class="ch-step' + (done ? ' out ' + (v.outcome === 'caught' || v.outcome === 'left' ? 'caught' : 'esc') : '') + '">' + stepText(v) +
      (done ? '<small>' + outcomeText(v).small + '</small>' : '') + '</div>' + timer(v) + '</header>' +
      '<div class="ch-main"><div class="ch-left">' + grid(v, { secret: done ? v.secret : null, guess: done ? v.guess : null }) + tvOverlay(v) + '</div>' +
      '<div class="ch-right"><div class="ch-players">' + v.players.map((p) => tvPlayer(v, p)).join('') + '</div>' +
      '<div class="ch-ctl">' + tvControls(v) + '</div></div></div></div>';
    api.render(el, html);
  }

  // ---------------------------------------------------------------- phone
  function myCard(v, compact) {
    if (!v.me) return '<div class="ch-mycard watch">You are watching this round. You will join next round.</div>';
    const inner = v.me.chameleon
      ? '<div class="ch-mycard-in cham"><div class="ch-liz">🦎</div><div class="k">YOU ARE THE</div><div class="w">CHAMELEON</div><div class="s">Topic: <b>' + esc(v.topic.name) + '</b>. Blend in. Nobody knows.</div></div>'
      : '<div class="ch-mycard-in"><div class="k">THE SECRET WORD IS</div><div class="w">' + esc(v.secretWord) + '</div><div class="s">' + esc(v.topic.name) + ' · ' + esc(v.secretCoord) + '</div></div>';
    return '<button class="ch-peek' + (peek ? ' open' : '') + (compact ? ' compact' : '') + '"><div class="ch-cover"><span>' + (compact ? 'Tap to peek at your card' : 'Tap to see your secret card') + '</span><small>Keep it hidden from others</small></div>' + inner + '</button>';
  }
  function clueList(v) {
    return '<div class="ch-clues">' + v.order.map((id) => {
      const p = v.players.find((x) => x.id === id);
      if (!p) return '';
      const c = p.clue;
      const txt = c ? (c.spoken ? '🗣️ said it out loud' : c.skipped ? 'no clue' : esc(c.text)) : (v.current === id ? '...' : '');
      return '<div class="ch-clue' + (v.current === id ? ' now' : '') + '">' + PG.avatar(p) + '<b>' + esc(p.name) + '</b><span>' + txt + '</span></div>';
    }).join('') + '</div>';
  }
  function scoreStrip(v) {
    return '<div class="ch-strip"><span>Round <b>' + v.round + '</b></span><span>First to <b>' + v.target + '</b></span>' + timer(v) + '</div>';
  }
  function phone(el, v, api) {
    if (v.round !== peekRound) { peek = false; peekRound = v.round; }
    const me = v.me;
    let body = scoreStrip(v);
    // TV mode: the TV shows the topic card and clues, so the phone stays short. Phones only: show it all.
    const remote = api.mode === 'phones';
    const showGrid = remote;
    const turnsUntil = me && v.current ? v.order.indexOf(api.me.id) - v.order.indexOf(v.current) : -1;
    switch (v.phase) {
      case 'reveal':
        body += myCard(v, false);
        if (me) body += me.ready ? '<div class="wait-note">Waiting for everyone to look<span class="dots"></span> (' + v.players.filter((p) => p.ready).length + '/' + v.players.length + ')</div>'
          : '<button class="btn btn-primary btn-big btn-block" data-act="ready" style="margin-top:14px">I\'VE SEEN MY CARD</button>';
        if (api.isHost) body += '<button class="btn btn-ghost btn-block" style="margin-top:10px" data-act="startClues">Start clues now</button>';
        if (showGrid) body += grid(v, { cls: 'ph' });
        break;
      case 'clues':
        body += myCard(v, true);
        if (me && me.myTurn) {
          body += v.clueMode === 'spoken'
            ? '<div class="ch-turn"><div class="t">Your turn!</div><p>Say one word out loud that proves you know the secret word.</p><button class="btn btn-primary btn-big btn-block" data-act="clue">DONE</button></div>'
            : '<form class="ch-turn" data-act="clue"><div class="t">Your turn!</div><input class="input" id="ch-clue" name="text" data-keep maxlength="24" placeholder="Your clue" autocomplete="off" spellcheck="false"><button class="btn btn-primary btn-big btn-block" type="submit">SEND CLUE</button><p class="help">One word. Not too obvious, not too vague.</p></form>';
        } else {
          body += '<div class="ch-now">' + PG.avatar(v.players.find((p) => p.id === v.current) || {}) + '<span><b>' + esc(pname(v, v.current)) + '</b> ' + (v.clueMode === 'spoken' ? 'is giving a clue' : 'is thinking') + '</span></div>';
          if (turnsUntil > 0) body += '<p class="help center">' + (turnsUntil === 1 ? 'You are next.' : 'Your turn in ' + turnsUntil + '.') + '</p>';
          else if (me && me.clue) body += '<p class="help center">You already gave your clue.</p>';
        }
        if (remote || v.clueMode !== 'spoken') body += clueList(v);
        if (api.isHost) body += '<p class="center"><button class="link-btn" data-act="advance">' + (v.clueMode === 'spoken' ? 'Next player' : 'Skip this player') + '</button></p>';
        if (showGrid) body += grid(v, { cls: 'ph' });
        break;
      case 'discuss':
        body += '<div class="ch-turn"><div class="t">Discuss!</div><p>Who gave a weird clue? Talk it out.</p></div>' + myCard(v, true) + (remote || v.clueMode !== 'spoken' ? clueList(v) : '');
        if (api.isHost) body += '<button class="btn btn-primary btn-block" data-act="advance">Vote now</button>';
        if (showGrid) body += grid(v, { cls: 'ph' });
        break;
      case 'vote': {
        const cands = v.players.filter((p) => (!v.candidates || v.candidates.includes(p.id)) && (!me || true));
        body += '<div class="ch-turn"><div class="t">' + (v.revote ? 'Revote!' : 'Who is the Chameleon?') + '</div><p>' + v.votesIn + ' of ' + v.votersCount + ' votes in</p></div>';
        if (me) {
          body += '<div class="ch-vote">' + cands.map((p) => {
            const self = api.me && p.id === api.me.id;
            const c = p.clue && !p.clue.spoken ? (p.clue.skipped ? 'no clue' : esc(p.clue.text)) : '';
            return '<button class="ch-vote-btn' + (me.vote === p.id ? ' on' : '') + '"' + (self ? ' disabled' : ' data-act="vote" data-target="' + p.id + '"') + '>' + PG.avatar(p) +
              '<span class="nc"><span class="n">' + esc(p.name) + (self ? ' (you)' : '') + '</span>' + (c ? '<span class="c">' + c + '</span>' : '') + '</span></button>';
          }).join('') + '</div>';
          if (me.vote) body += '<p class="help center">You can change your vote until everyone has voted.</p>';
        }
        if (api.isHost) body += '<p class="center"><button class="link-btn" data-act="advance" data-confirm="Count the votes now?">Count votes now</button></p>';
        break;
      }
      case 'accuse':
        body += '<div class="ch-turn big"><div class="k">' + (v.accused ? 'THE GROUP ACCUSES' : 'IT\'S A TIE') + '</div><div class="t">' + (v.accused ? esc(pname(v, v.accused)) : (v.revote ? 'Second vote coming' : 'Nobody is out')) + '</div></div>';
        break;
      case 'guess':
        if (me && me.canGuess) body += '<div class="ch-turn"><div class="t">You got caught!</div><p>Guess the secret word to escape.</p></div>' + grid(v, { cls: 'ph', tap: true });
        else body += '<div class="ch-turn big"><div class="k">' + esc(pname(v, v.chameleon)).toUpperCase() + ' WAS THE CHAMELEON</div><div class="t">Guessing the word...</div></div>' + (showGrid ? grid(v, { cls: 'ph' }) : '');
        break;
      case 'result':
      case 'over': {
        const o = outcomeText(v);
        const mine = api.me && v.roundPoints ? v.roundPoints[api.me.id] : 0;
        body += '<div class="ch-res ' + (v.outcome === 'caught' || v.outcome === 'left' ? 'caught' : 'esc') + '"><div class="big">' + o.big + '</div><p>' + o.small + '</p>' + (mine ? '<div class="pts">+' + mine + ' for you!</div>' : '') + '</div>';
        if (v.phase === 'over') body += '<div class="ch-res win"><div class="big">🏆 ' + v.winners.map((id) => esc((v.scoreboard.find((s) => s.id === id) || {}).name)).join(' & ') + '</div><p>wins the game!</p></div>';
        body += '<div class="section-title"><span>Scores</span></div>' + v.scoreboard.map((s) => '<div class="player-row">' + PG.avatar(s) + '<span class="name">' + esc(s.name) + '</span><span class="wins">' + s.score + '</span></div>').join('');
        if (api.isHost) body += v.phase === 'result'
          ? '<button class="btn btn-primary btn-big btn-block" style="margin-top:16px" data-act="nextRound">NEXT ROUND</button>'
          : '<div class="row" style="margin-top:16px"><button class="btn btn-primary grow" data-core="restart">Play again</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>';
        if (api.mode === 'phones') body += grid(v, { cls: 'ph', secret: v.secret, guess: v.guess });
        break;
      }
    }
    api.render(el, '<div class="ch-ph">' + body + '</div>');
  }

  PG.register('chameleon', { art, tv, phone });
})();
