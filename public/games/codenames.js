// Codenames screens. TV = the board everyone looks at. Phone = your team, your clue, your guesses.
// Looks: Party (base CSS), Clean (body.skin-clean) and Themed (body.skin-themed: wood table + paper cards).
(function () {
  const esc = PG.esc;
  const TEAM = { red: 'Red', blue: 'Blue' };

  // Logo: the table mid-game. A 5x3 grid of word cards on wood, some already covered by red/blue
  // agents (and the black assassin), with the spymaster's key card tilted in front.
  function art() {
    const cover = { 1: 'r', 3: 'b', 5: 'b', 7: 'r', 9: 'k', 12: 'r', 14: 'b' };
    const fill = { r: '#e8443a', b: '#2f7de1', k: '#1b1b1b' };
    let cells = '';
    for (let i = 0; i < 15; i++) {
      const x = 22 + (i % 5) * 26, y = 20 + Math.floor(i / 5) * 26;
      const c = cover[i];
      cells += c
        ? '<rect x="' + x + '" y="' + y + '" width="23" height="22" rx="3" fill="' + fill[c] + '"/>' +
          (c === 'k' ? '<g transform="translate(' + (x + 5.5) + ' ' + (y + 5) + ') scale(.5)" color="#fffdf6" fill="#fffdf6">' + PG.icon('skull').replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</g>'
                     : '<circle cx="' + (x + 11.5) + '" cy="' + (y + 9) + '" r="4" fill="rgba(0,0,0,.35)"/><rect x="' + (x + 5) + '" y="' + (y + 14) + '" width="13" height="5" rx="2.5" fill="rgba(0,0,0,.35)"/>')
        : '<rect x="' + x + '" y="' + y + '" width="23" height="22" rx="3" fill="#eedfc0"/><rect x="' + (x + 3) + '" y="' + (y + 13) + '" width="17" height="6" rx="1.5" fill="#fbf7ef"/>';
    }
    let key = '';
    const kc = ['r', 'n', 'b', 'n', 'r', 'b', 'r', 'n', 'k', 'b', 'n', 'b', 'r', 'n', 'r', 'b'];
    for (let i = 0; i < 16; i++) {
      const c = kc[i];
      key += '<rect x="' + (149 + (i % 4) * 9) + '" y="' + (58 + Math.floor(i / 4) * 9) + '" width="7.5" height="7.5" rx="1" fill="' + (c === 'n' ? '#d9c9a3' : fill[c]) + '"/>';
    }
    return '<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Codenames" data-cn-mark="wood">' +
      '<rect class="cn-logo-wood" x="12" y="10" width="176" height="104" rx="12" fill="#8e5630" stroke="#b37648" stroke-width="2"/><path d="M18 92c58-6 111 4 164-3v11q0 8-8 8H26q-8 0-8-8Z" fill="#794525"/>' +
      '<g stroke="rgba(0,0,0,.12)" stroke-width="1.5" fill="none"><path d="M12 38c60-6 110 6 176-2"/><path d="M12 76c50 5 120-6 176 3"/></g>' +
      cells +
      '<g transform="rotate(10 166 80)"><rect x="142" y="50" width="48" height="48" rx="5" fill="#fffdf6" stroke="#eadfcb" stroke-width="2"/>' + key + '</g>' +
      '</svg>';
  }

  // ---------------------------------------------------------------- clue entry (this phone only)
  // Both ways, always: type the word and tap a number, or tap "I said it out loud" and tap a number.
  let saidAloud = false;
  let liveApi = null;
  const wordInput = () => document.getElementById('cn-word');
  const typedWord = () => { const w = wordInput(); return w ? w.value.trim() : ''; };
  function syncClueForm() {
    const f = document.querySelector('.cn-clueform');
    if (!f) return;
    const typed = !!typedWord();
    f.classList.toggle('said', saidAloud);
    f.classList.toggle('typed', !saidAloud && typed);
    f.classList.toggle('ready', saidAloud || typed);
    const b = f.querySelector('.cn-said');
    if (b) { b.classList.toggle('on', saidAloud); b.setAttribute('aria-pressed', String(saidAloud)); }
  }
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'cn-word') return;
    if (e.target.value) saidAloud = false;
    syncClueForm();
  });
  document.addEventListener('keydown', (e) => {
    // Enter closes the keyboard so the numbers show. The number tap sends.
    if (e.target.id === 'cn-word' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });
  document.addEventListener('click', (e) => {
    const said = e.target.closest('.cn-said');
    if (said) {
      saidAloud = !saidAloud;
      const w = wordInput();
      if (saidAloud && w) { w.value = ''; w.blur(); }
      syncClueForm();
      return;
    }
    const n = e.target.closest('.cn-clueform .cn-num');
    if (!n || !liveApi) return;
    const number = n.dataset.n === 'inf' ? 'inf' : Number(n.dataset.n);
    if (saidAloud) { liveApi.action('clue', { spoken: true, number }); return; }
    const word = typedWord();
    if (word) { liveApi.action('clue', { word, number }); return; }
    const f = n.closest('.cn-clueform');
    f.classList.remove('nudge'); void f.offsetWidth; f.classList.add('nudge');
    liveApi.toast('Type your clue, or tap "I said it out loud" first.', true);
  });

  // ---------------------------------------------------------------- shared bits
  function fit(word) {
    const n = Math.max(...word.split(' ').map((part) => part.length));
    return n > 11 ? 'xl' : n > 9 ? 'l' : n > 7 ? 'm' : '';
  }
  function newlyRevealed(v, prev) {
    if (!prev || !prev.board || prev.board.length !== v.board.length) return new Set();
    const s = new Set();
    v.board.forEach((c, i) => { if (c.revealed && !prev.board[i].revealed) s.add(i); });
    return s;
  }
  // Cards keep their flip class for the whole animation, even when another
  // update (a teammate pointing) redraws the board a moment later.
  const flipUntil = {};
  let flipBoard = '';
  function flipping(v, prev) {
    const id = v.board.map((c) => c.word).join('|');
    if (id !== flipBoard) { flipBoard = id; Object.keys(flipUntil).forEach((k) => delete flipUntil[k]); }
    const now = Date.now();
    newlyRevealed(v, prev).forEach((i) => { flipUntil[i] = now + 900; });
    const s = new Set();
    Object.keys(flipUntil).forEach((k) => { if (flipUntil[k] > now) s.add(Number(k)); else delete flipUntil[k]; });
    return s;
  }
  function card(c, i, opts) {
    const cls = ['cn-card', 'f-' + fit(c.word)];
    if (c.word.includes(' ')) cls.push('cn-phrase');
    if (c.revealed) cls.push('revealed', c.color);
    else if (c.color) cls.push('key', 'key-' + c.color);
    if (opts.flip && opts.flip.has(i)) cls.push('flip');
    if (opts.tap && !c.revealed) cls.push('tap');
    if (opts.mark === i) cls.push('picked');
    const marks = c.marks && c.marks.length && !c.revealed
      ? '<div class="cn-marks">' + c.marks.map((m) => PG.avatar(m, { cls: 'cn-mark' })).join('') + '</div>' : '';
    const attrs = opts.tap && !c.revealed ? ' data-act="mark" data-index="' + i + '"' : '';
    // cn-word2: the upside-down copy printed on real cards (shown in the Themed look only).
    return '<div class="' + cls.join(' ') + '" style="--i:' + i + '"' + attrs + '><span class="cn-word2">' + esc(c.word) + '</span>' +
      '<div class="cn-face"><span class="cn-word">' + esc(c.word) + '</span></div>' + (c.color === 'assassin' ? PG.icon('skull', 'cn-assassin-mark') : '') + marks + '</div>';
  }
  function board(v, opts) {
    return '<div class="cn-board s' + v.size + '">' + v.board.map((c, i) => card(c, i, opts)).join('') + '</div>';
  }
  function guessPips(v) {
    if (v.guessesLeft === null) return '<span class="cn-pips">Unlimited guesses</span>';
    return '<span class="cn-pips">' + PG.plural(v.guessesLeft, 'guess', 'guesses') + ' left</span>';
  }
  function timer(v) { return v.timerEnds ? '<span class="cn-timer" data-ends="' + v.timerEnds + '"></span>' : ''; }
  // The last log line under the board. "Red goes first." is only news before the first clue.
  function logLine(v) {
    const l = v.log && v.log.length ? v.log[v.log.length - 1] : '';
    if (!l || (/ goes first\.$/.test(l) && ((v.history && v.history.length) || v.phase !== 'clue'))) return '';
    return '<div class="cn-logline">' + esc(l) + '</div>';
  }
  // TV callout when a new Spymaster takes over (the old one's phone went away). Replaces the log line.
  function noticeLine(v) { return v.notice && v.phase !== 'over' ? '<div class="cn-notice ' + v.notice.team + '">' + PG.icon('hidden') + ' ' + esc(v.notice.text) + '</div>' : logLine(v); }
  // Last-clue recap on the TV, so late joiners can catch up: the most
  // recent clue (word + number, and which team gave it), plus what it
  // found. Shown between turns and at game over — during a guess the
  // banner above the board already shows the live clue.
  function lastClueHtml(v) {
    if (!v.history || !v.history.length) return '';
    if (v.phase !== 'clue' && v.phase !== 'over') return '';
    const h = v.history[v.history.length - 1];
    return '<div class="cn-lastclue ' + h.team + '"><span class="cn-lc-k">Last clue · ' + TEAM[h.team].toUpperCase() + '</span>' +
      '<span class="cn-lc-clue"><b class="' + (h.word ? clueLen(h.word) : '') + '">' + clueLabel(h) + '</b><span class="n">' + esc(h.number) + '</span></span>' +
      (h.guesses.length ? '<span class="cn-lc-g">' + h.guesses.map((g) => '<span class="g ' + g.color + '">' + esc(g.word) + '</span>').join('') + '</span>' : '') + '</div>';
  }
  function spyName(v, team) { const s = v.roster[team].find((p) => p.role === 'spymaster'); return s ? s.name : 'Spymaster'; }
  function spyAway(v, team) { const s = v.roster[team].find((p) => p.role === 'spymaster'); return !!s && s.connected === false; }
  function clueLen(w) { return w.length > 13 ? ' xlong' : w.length > 9 ? ' long' : ''; }
  function clueLabel(h) { return h.word ? esc(h.word) : '<i class="cn-spoke">' + PG.icon('speak') + ' Out loud</i>'; }
  function historyHtml(v, team, limit) {
    const items = v.history.filter((h) => !team || h.team === team).slice(-(limit || 99));
    if (!items.length) return '<div class="cn-log-empty">No clues yet</div>';
    return items.map((h) => '<div class="cn-log-item ' + h.team + '"><div class="cn-log-clue"><b class="' + (h.word ? clueLen(h.word) : '') + '">' + clueLabel(h) + '</b><span>' + esc(h.number) + '</span></div>' +
      (h.guesses.length ? '<div class="cn-log-guesses">' + h.guesses.map((g) => '<span class="g ' + g.color + '">' + esc(g.word) + '</span>').join('') + '</div>' : '') + '</div>').join('');
  }

  // ---------------------------------------------------------------- TV sounds
  // Compare the last view with this one. Never on the first render, at most two per update.
  // Card drops: your own agent rings out (red a bit lower, blue a bit higher, climbing with each
  // agent found on the same clue), a bystander is a soft plunk, the other team's agent is a sour note,
  // the assassin is a dramatic hit. The shell adds the game-over fanfare.
  let sfxSeen = null;
  const markCount = (v) => v.board.reduce((n, c) => n + (c.marks ? c.marks.length : 0), 0);
  const markKey = (v) => v.board.map((c) => (c.marks || []).map((m) => m.id).join(',')).join('|');
  function sounds(v, api) {
    if (v === sfxSeen) return; // same view drawn again (room update): already played
    sfxSeen = v;
    const p = api.prev;
    if (!p || !p.board || p.board.length !== v.board.length) return;
    if (p.phase === 'teams' && v.phase === 'teams') {
      const sig = (x) => ['red', 'blue'].map((t) => x.roster[t].map((m) => m.id + m.role).join(',')).join('|');
      if (sig(v) !== sig(p)) api.sfx('pop', { vol: 0.6 });
      return;
    }
    const flips = newlyRevealed(v, p);
    if (flips.size) {
      const c = v.board[[...flips][0]];
      const team = p.turn; // the team that was guessing
      // Assassin: an alarm (sfx/codenames/alarm.mp3) under the sting while the TV goes dark red.
      if (c.color === 'assassin') { api.sfx('slide'); api.sfx('alarm'); api.sfx('sting', { vol: 0.8 }); return; }
      api.sfx('slide', { vol: 0.8 });
      if (v.phase === 'over') return; // last agent found: the shell plays the win
      if (c.color === team) {
        const streak = Math.max(0, (v.guessesMade || 1) - 1);
        api.sfx('correct', { rate: (team === 'red' ? 0.94 : 1.06) * (1 + Math.min(streak, 5) * 0.06) });
      } else if (c.color === 'neutral') api.sfx('pop', { rate: 0.72, vol: 0.8 });
      else api.sfx('bad');
      return;
    }
    if (p.phase === 'teams' && v.phase === 'clue') { api.sfx('start'); return; }
    if (p.phase === 'clue' && v.phase === 'guess') { api.sfx('reveal'); return; }
    if (p.phase === 'guess' && v.phase === 'clue' && p.turn === v.turn) { api.sfx('pop', { rate: 0.8 }); return; } // clue taken back
    if ((p.phase === 'clue' || p.phase === 'guess') && v.phase === 'clue' && p.turn !== v.turn) {
      const last = v.log[v.log.length - 1] || '';
      const fresh = last !== (p.log[p.log.length - 1] || '');
      if (fresh && /ran out of time/.test(last)) api.sfx('timeup');
      else if (fresh && /skipped/.test(last)) api.sfx('skip');
      // Clue to clue (same phase) already gets the shell's turn chime.
      else if (p.phase === 'guess') api.sfx('ding');
      return;
    }
    // Someone points at a card: a light tap (deduped, so a bot flurry stays quiet).
    if (v.phase === 'guess' && markKey(v) !== markKey(p) && markCount(v) >= markCount(p)) api.sfx('pop', { rate: 1.25, vol: 0.45 });
  }

  // ---------------------------------------------------------------- TV
  function member(p, big) {
    return '<div class="cn-member' + (big ? ' big' : '') + (p.role === 'spymaster' ? ' spy' : '') + (p.connected === false ? ' away' : '') + '">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span>' + (p.role === 'spymaster' ? '<em>' + (big ? 'Spymaster' : 'Spy') + '</em>' : '') + '</div>';
  }
  function tvSide(v, team) {
    const active = v.turn === team && v.phase !== 'over' && v.phase !== 'teams';
    return '<aside class="cn-side ' + team + (active ? ' active' : '') + '">' +
      '<div class="cn-team-head"><div><div class="cn-team-name">' + TEAM[team].toUpperCase() + '</div><small>' + (v.startTeam === team ? 'went first' : '&nbsp;') + '</small></div>' +
      '<div class="cn-left"><b>' + v.left[team] + '</b><small>left</small></div></div>' +
      '<div class="cn-roster' + (v.roster[team].length > 5 ? ' many' : '') + '">' + v.roster[team].map((p) => member(p)).join('') + '</div>' +
      (v.phase === 'over' ? '' : '<div class="cn-log">' + historyHtml(v, team, 6) + '</div>') + '</aside>';
  }
  function tvBanner(v) {
    if (v.phase === 'clue') {
      return '<div class="cn-banner ' + v.turn + '" id="cn-ban-c' + v.history.length + v.turn + '"><div class="cn-thinking"><span class="cn-dot"></span><span class="cn-dot"></span><span class="cn-dot"></span></div>' +
        '<div><div class="cn-banner-small">' + TEAM[v.turn].toUpperCase() + ' SPYMASTER</div><div class="cn-banner-big">' + esc(spyName(v, v.turn)) + (spyAway(v, v.turn) ? '\'s phone is away' : ' is thinking of a clue') + '</div></div>' + timer(v) + '</div>';
    }
    if (v.phase === 'guess' && v.clue) {
      const spoken = !v.clue.word;
      if (!v.timerEnds) {
        return '<div class="cn-banner ' + v.turn + ' cluecard" id="cn-ban-g' + v.history.length + '"><div class="cn-banner-small">' + TEAM[v.turn].toUpperCase() + (spoken ? ' CLUE, SAID OUT LOUD' : ' CLUE') + '</div>' +
          '<div class="cn-clue' + (spoken ? ' spoken' : clueLen(v.clue.word)) + '"><span class="w">' + (spoken ? 'CLUE FOR' : esc(v.clue.word)) + '</span><span class="n">' + esc(v.clue.number) + '</span></div>' + guessPips(v) + timer(v) + '</div>';
      }
      return '<div class="cn-banner ' + v.turn + ' cluecard cn-turn-clue" id="cn-ban-g' + v.history.length + '"><div class="cn-turn-paper">' +
        '<div class="cn-banner-small">' + TEAM[v.turn].toUpperCase() + (spoken ? ' · SPOKEN CLUE' : ' · ACTIVE CLUE') + '</div>' +
        '<div class="cn-clue' + (spoken ? ' spoken' : clueLen(v.clue.word)) + '"><span class="w">' + (spoken ? 'SAID OUT LOUD' : esc(v.clue.word)) + '</span><span class="n">' + esc(v.clue.number) + '</span></div></div>' +
        '<div class="cn-turn-budget"><small>GUESS LIMIT</small>' + guessPips(v) + timer(v) + '</div></div>';
    }
    return '';
  }
  // Game over: the winner banner sits above the full key (everyone wants to see the board).
  function overBanner(v, isController) {
    const why = v.winReason.replace(/\s*\w+ wins!?$/i, '');
    return '<div class="cn-banner ' + v.winner + ' over-banner"><div class="cn-ob-text"><div class="cn-banner-small">' + esc(why.toUpperCase()) + '</div>' +
      '<div class="cn-banner-big">' + TEAM[v.winner] + ' team wins!</div></div>' +
      (isController ? '<div class="cn-ob-btns"><button class="btn btn-primary" data-core="rematch">Play again, same teams</button><button class="btn btn-ghost" data-core="rematch" data-fresh="1">New teams</button><button class="btn btn-ghost" data-core="lobby">Pick teams (lobby)</button></div>' : '') + '</div>';
  }
  // Game-over stats (server-computed in v.stats) plus the one best-moment line.
  function statsHtml(v) {
    if (!v.stats || !v.stats.length) return '';
    return '<div class="go-stats">' + v.stats.map((s) => '<div class="go-stat"><div class="k">' + esc(s.label) + '</div><div class="v">' + esc(s.value) + '</div></div>').join('') + '</div>' +
      (v.bestMoment ? '<div class="go-best">' + PG.icon('star') + ' ' + esc(v.bestMoment) + '</div>' : '');
  }
  function tvTeams(v) {
    const col = (team) => '<div class="cn-pickcol ' + team + (v.ready[team] ? ' ready' : '') + '"><h2>' + TEAM[team].toUpperCase() + ' TEAM</h2>' +
      '<div class="cn-pickcol-list' + (v.roster[team].length > 5 ? ' many' : '') + '">' + (v.roster[team].map((p) => member(p, true)).join('') || '<div class="cn-nobody">Nobody yet</div>') + '</div>' +
      '<div class="cn-ready">' + (v.ready[team] ? PG.icon('check') + ' Ready' : 'Needs a Spymaster and a guesser') + '</div></div>';
    return '<div class="cn-tv cn-teams-tv"><div class="cn-teams-head"><h1>Pick your teams</h1><p>Choose Red or Blue on your phone. One person per team is the Spymaster.</p></div>' +
      '<div class="cn-teams-cols">' + col('red') + '<div class="cn-vs">VS</div>' + col('blue') + '</div>' +
      '<div class="cn-teams-actions"><button class="btn btn-ghost" data-act="shuffleTeams">' + PG.icon('swap') + ' Shuffle teams</button>' +
      '<button class="btn btn-primary btn-big" data-act="begin"' + (v.ready.red && v.ready.blue ? '' : ' disabled') + '>START THE GAME</button></div></div>';
  }
  // Big "RED WINS" stamp, then it fades away and the board key stays (CSS animation).
  function overlay(v) {
    if (v.phase !== 'over') return '';
    return '<div class="cn-over ' + v.winner + '"><div class="cn-over-card"><div class="cn-over-kicker">MISSION COMPLETE</div>' +
      '<div class="cn-over-title">' + TEAM[v.winner].toUpperCase() + ' WINS</div><p>' + esc(v.winReason) + '</p></div></div>';
  }
  function tv(el, v, api) {
    sounds(v, api);
    if (v.phase === 'teams') { api.render(el, tvTeams(v)); return; }
    const flip = flipping(v, api.prev);
    api.render(el, '<div class="cn-tv turn-' + v.turn + ' phase-' + v.phase + '">' + tvSide(v, 'red') +
      '<main class="cn-center">' + (v.phase === 'over' ? overBanner(v, api.isController) : tvBanner(v)) + board(v, { flip }) + (v.phase === 'over' ? statsHtml(v) : '') + noticeLine(v) + lastClueHtml(v) + '</main>' + tvSide(v, 'blue') +
      overlay(v) + '</div>');
  }

  // ---------------------------------------------------------------- phone
  function scoreStrip(v) {
    const box = (team) => {
      const mine = v.me && v.me.team === team;
      const on = v.turn === team && v.phase !== 'over';
      return '<div class="cn-score ' + team + (on ? ' on' : '') + (mine ? ' mine' : '') + '"><b>' + v.left[team] + '</b><span>' + TEAM[team] + '</span>' +
        (mine ? '<em>' + (v.me.role === 'spymaster' ? '<span role="img" aria-label="Spymaster">' + PG.icon('hidden') + '</span> You' : 'You') + '</em>' : '') + '</div>';
    };
    return '<div class="cn-strip">' + box('red') + box('blue') + '</div>';
  }
  function phoneTeams(v, api) {
    const me = v.me || {};
    // Big groups: avatars only (wrapping), so START stays on screen.
    const many = v.roster.red.length > 5 || v.roster.blue.length > 5;
    const roster = (team) => v.roster[team].map((p) => '<div class="cn-member' + (p.role === 'spymaster' ? ' spy' : '') + '" title="' + esc(p.name) + '">' + PG.avatar(p) + '<span>' + esc(p.name) + '</span>' + (p.role === 'spymaster' ? '<em>Spy</em>' : '') + '</div>').join('') || '<div class="cn-nobody">Nobody yet</div>';
    return '<div class="cn-ph cn-ph-teams">' +
      '<h2 class="cn-ph-title">Pick a team</h2>' +
      '<div class="cn-picks">' + ['red', 'blue'].map((t) =>
        '<button class="cn-pick ' + t + (me.team === t ? ' on' : '') + '" data-act="setTeam" data-team="' + t + '"><span>' + TEAM[t].toUpperCase() + (many ? ' · ' + v.roster[t].length : '') + '</span><div class="cn-pick-roster' + (many ? ' many' : '') + '">' + roster(t) + '</div></button>').join('') + '</div>' +
      (me.team ? '<div class="seg cn-role"><button class="' + (me.role === 'operative' ? 'on' : '') + '" data-act="setRole" data-role="operative">Guesser</button><button class="' + (me.role === 'spymaster' ? 'on' : '') + '" data-act="setRole" data-role="spymaster">' + PG.icon('hidden') + ' Spymaster</button></div>' : '') +
      '<p class="help center" style="margin-top:12px">The Spymaster sees the secret key and gives the clues.</p>' +
      (api.isHost ? '<div class="stack" style="margin-top:18px"><button class="btn btn-primary btn-big btn-block" data-act="begin"' + (v.ready.red && v.ready.blue ? '' : ' disabled') + '>START THE GAME</button>' +
        '<button class="btn btn-ghost btn-block" data-act="shuffleTeams">' + PG.icon('swap') + ' Shuffle teams</button></div>'
        : '<div class="wait-note">' + (v.ready.red && v.ready.blue ? 'Teams look good. Waiting for the host' : 'Each team needs a Spymaster and a guesser') + '<span class="dots"></span></div>') +
      '</div>';
  }
  function clueForm(v) {
    const typed = !!typedWord();
    const cls = saidAloud ? ' said ready' : typed ? ' typed ready' : '';
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 'inf'];
    return '<div class="cn-clueform ' + v.turn + cls + '">' +
      '<div class="cn-cf-head"><b>Your turn, Spymaster</b>' + timer(v) + '</div>' +
      '<div class="cn-cf-row"><input class="input cn-cf-word" id="cn-word" data-keep maxlength="20" aria-label="Type one word for your clue" placeholder="Type clue" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">' +
      '<span class="cn-or">or</span>' +
      '<button type="button" class="cn-said' + (saidAloud ? ' on' : '') + '" aria-pressed="' + saidAloud + '">' + PG.icon('speak') + '<span>I said it<br>out loud</span></button></div>' +
      '<div class="cn-cf-step"><span class="s1">Type it or say it, then tap the number</span><span class="s2">Now tap the number to send</span></div>' +
      '<div class="cn-nums" role="group" aria-label="Number of words your clue points to">' + nums.map((n) => '<button type="button" class="cn-num' + (n === 'inf' ? ' inf' : '') + '" data-n="' + n + '"' + (n === 'inf' ? ' aria-label="Unlimited guesses"' : n === 0 ? ' aria-label="Zero, unlimited guesses"' : '') + '>' + (n === 'inf' ? '∞' : n) + '</button>').join('') + '</div>' +
      '<p class="cn-cf-help">The number is how many words your clue points to. 0 or ∞ means no limit.</p></div>';
  }
  function phoneBanner(v) {
    if (v.phase === 'clue') return '<div class="cn-ph-banner ' + v.turn + '"><span class="cn-ph-dots"><i></i><i></i><i></i></span><span class="t">' + esc(spyName(v, v.turn)) + ' (' + TEAM[v.turn] + ') is thinking</span>' + timer(v) + '</div>';
    if (v.phase === 'guess' && v.clue) {
      return '<div class="cn-ph-banner ' + v.turn + ' clue"><span class="w' + (v.clue.word ? clueLen(v.clue.word) : ' spoken') + '">' + (v.clue.word ? esc(v.clue.word) : PG.icon('speak') + ' Out loud') + '</span><span class="n">' + esc(v.clue.number) + '</span><small>' + guessPips(v) + '</small>' + timer(v) + '</div>';
    }
    return '';
  }
  function guessBar(v) {
    if (!v.me || !v.me.canGuess) return '';
    const m = v.me.mark;
    const c = m !== null && m !== undefined ? v.board[m] : null;
    return '<div class="cn-guessbar">' +
      (c && !c.revealed ? '<button class="btn btn-primary btn-big grow cn-reveal" data-act="reveal" data-index="' + m + '" data-confirm="Reveal ' + esc(c.word) + '? This flips the card for everyone."><small>Reveal</small><b class="cn-rw' + clueLen(c.word) + '">' + esc(c.word) + '</b></button>'
        : '<div class="cn-guesshint grow">Tap a word to point at it. Tap Reveal to guess.</div>') +
      '<button class="btn btn-ghost" data-act="pass"' + (v.guessesMade < 1 ? ' disabled' : '') + '>End turn</button></div>';
  }
  // Who is on my team (always visible, one line).
  function myTeam(v) {
    if (!v.me) return '';
    const mates = v.roster[v.me.team].map((p) => '<span class="' + (p.role === 'spymaster' ? 'spy' : '') + '">' + esc(p.name) + (p.role === 'spymaster' ? ' ' + PG.icon('hidden') : '') + '</span>').join(', ');
    return '<div class="cn-myteam ' + v.me.team + '"><b>' + (v.me.role === 'spymaster' ? 'You are the Spymaster' : 'You guess') + '</b><span class="cn-mates">' + mates + '</span></div>';
  }
  // One plain line: what to do right now (or why you are waiting).
  function whatNow(v) {
    const me = v.me;
    if (!me) return '';
    if (me.canUndo) return '<p class="cn-now">Wrong number? <button class="link-btn cn-undo" data-act="undoClue">Take the clue back</button></p>';
    if (me.role === 'spymaster') return '<p class="cn-now">' + PG.icon('hidden') + ' You see the secret key. Keep your phone hidden' + (me.team === v.turn && v.phase === 'guess' ? ' and stay quiet while your team guesses.' : '.') + '</p>';
    if (me.team !== v.turn) return '<p class="cn-now">' + TEAM[v.turn] + ' team is up. Watch the board and listen.</p>';
    if (v.phase === 'clue') return '<p class="cn-now">Wait for ' + esc(spyName(v, me.team)) + ' to give your team a clue.</p>';
    return '';
  }
  // A short buzz when it becomes your job: your clue to give, or your team's clue to guess.
  let hapSeen = null;
  function haptics(v, api) {
    const p = api.prev;
    if (v === hapSeen) return; // same view drawn again
    hapSeen = v;
    if (!p || !v.me || typeof navigator === 'undefined' || !navigator.vibrate) return;
    const was = p.me || {};
    if (v.me.canClue && !was.canClue) navigator.vibrate([40, 60, 40]);
    else if (v.me.canGuess && !was.canGuess) navigator.vibrate(60);
  }
  // Host only: a team's Spymaster phone is away. Small links to hand the role to a teammate who is here.
  function spyFix(v) {
    return ['red', 'blue'].filter((t) => spyAway(v, t)).map((t) => {
      const ops = v.roster[t].filter((p) => p.role === 'operative' && p.connected !== false).slice(0, 3);
      if (!ops.length) return '';
      return '<p class="cn-spyfix">' + TEAM[t] + ' Spymaster is away. ' + ops.map((p) => '<button class="link-btn" data-act="makeSpy" data-pid="' + esc(p.id) + '" data-confirm="Make ' + esc(p.name) + ' the ' + TEAM[t] + ' Spymaster?">Make ' + esc(p.name) + ' Spymaster</button>').join(' ') + '</p>';
    }).join('');
  }
  function phone(el, v, api) {
    liveApi = api;
    haptics(v, api);
    const clueing = !!(v.me && v.me.canClue && v.phase === 'clue');
    if (!clueing) saidAloud = false;
    if (v.phase === 'teams') { api.render(el, phoneTeams(v, api)); return; }
    const flip = flipping(v, api.prev);
    const tap = !!(v.me && v.me.canGuess);
    let body = scoreStrip(v) + (clueing ? '' : myTeam(v));
    if (v.phase === 'over') {
      body += '<div class="cn-ph-over ' + v.winner + '"><div class="t">' + TEAM[v.winner].toUpperCase() + ' WINS</div><p>' + esc(v.winReason) + '</p>' +
        (v.me && v.me.team === v.winner ? '<div class="cn-you-won">Your team won!</div>' : '') + '</div>' + statsHtml(v) +
        (api.isHost ? '<div class="row" style="margin:12px 0"><button class="btn btn-primary grow" data-core="rematch">Same teams</button><button class="btn btn-ghost grow" data-core="rematch" data-fresh="1">New teams</button><button class="btn btn-ghost grow" data-core="lobby">Lobby</button></div>' : '');
    } else if (clueing) {
      body += clueForm(v);
    } else {
      if (!v.me) body += '<div class="cn-me none">You are watching</div>';
      body += phoneBanner(v);
    }
    body += board(v, { flip, tap, mark: v.me ? v.me.mark : null });
    if (!clueing) body += logLine(v); // the clue panel needs the room
    if (v.phase !== 'over' && !clueing) body += whatNow(v);
    if (v.phase !== 'over') body += '<details class="cn-history"><summary>Clue history</summary>' + historyHtml(v) + '</details>';
    if (api.isHost && (v.phase === 'clue' || v.phase === 'guess')) body += spyFix(v) + '<p class="center"><button class="link-btn" data-act="skipTurn" data-confirm="Skip ' + TEAM[v.turn] + '\'s turn?">Skip this turn</button></p>';
    body += guessBar(v);
    const keyView = !!(v.me && v.me.role === 'spymaster' && v.phase !== 'over');
    api.render(el, '<div class="cn-ph' + (tap ? ' guessing' : '') + (clueing ? ' clueing' : '') + (keyView ? ' keyview' : '') + '">' + body + '</div>');
    if (clueing) syncClueForm();
  }

  // Music: spy jazz, turning tense once either team is one agent from winning.
  function music(v) {
    if (v.phase !== 'teams' && v.left && (v.left.red === 1 || v.left.blue === 1)) return 'codenames-close';
    return 'spy';
  }

  // Look setting: the shell puts the id on body[data-gtheme]; codenames.css styles each one.
  const LOOKS = ['dossier', 'neon', 'blueprint'];
  const themeOf = (settings) => (settings && LOOKS.includes(settings.look) ? settings.look : 'dossier');
  PG.register('codenames', { art, tv, phone, mood: 'spy', music, quietPhases: true, themeOf });
})();
