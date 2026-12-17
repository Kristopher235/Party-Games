// Wavelength checks. Plays whole games with the module's own bots (solo and
// teams), renders the TV and every phone from the real views each step, and
// checks: the score race bars show each player's real score and move when
// scores change, the reveal moves on by itself, and players who leave or whose
// phone drops never stall a round. Run with: node test/wavelength.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const mod = require('../games/wavelength');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// ---- fake server context: timers are recorded and fired by hand
function makeRoom(n, settings) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, color: ['#e33', '#3a3', '#33e', '#ea3', '#a3e', '#3ae', '#e3a', '#999'][i % 8], connected: true }));
  const room = { players, timers: {}, wins: [] };
  room.ctx = (actor) => ({
    mode: 'tv', test: true, settings: Object.assign({ mode: 'solo', pack: ['classic'], customSpectrums: '', turns: 1, guessTime: 0 }, settings || {}),
    players: room.players.map((p) => Object.assign({}, p)), actor: actor || null,
    fail(m) { throw new GameError(m); },
    win(ids) { room.wins.push(...(ids || [])); },
    setTimer(key, ms, fn) { room.timers[key] = { fn, ms }; },
    clearTimer(key) { delete room.timers[key]; }
  });
  room.fire = (key) => { const t = room.timers[key]; if (!t) return false; delete room.timers[key]; t.fn(room.state, room.ctx(null)); return true; };
  room.act = (pid, msg) => {
    const p = room.players.find((x) => x.id === pid);
    const actor = pid === 'tv' ? { id: 'tv', isScreen: true, isController: true } : { id: pid, name: p.name, isScreen: false, isController: pid === 'p0' };
    try { mod.actions[msg.type](room.state, actor, msg, room.ctx(actor)); return true; } catch (e) { if (e.isGameError) return false; throw e; }
  };
  room.leave = (pid) => { mod.playerLeft(room.state, pid, room.ctx(null)); room.players = room.players.filter((p) => p.id !== pid); };
  room.view = (pid) => JSON.parse(JSON.stringify(mod.view(room.state, pid === 'tv' ? { id: 'tv', isScreen: true, isController: true } : { id: pid, isScreen: false, isHost: pid === 'p0', isController: pid === 'p0' }, room.ctx(null))));
  room.state = mod.setup(room.ctx(null));
  return room;
}

// ---- client, loaded with a stub PG and a tiny fake DOM (no browser here)
let reg = null;
const PG = {
  icon: require('../public/js/icons').icon,
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  avatar: (p) => (p ? '<span class="avatar">' + PG.esc((p.name || '?')[0]) + '</span>' : ''),
  register: (id, d) => { reg = d; }
};
// Timeouts are kept, not run (the reveal's delayed sounds are flushed by hand below).
const pending = [];
const sandbox = { PG, console, setTimeout: (fn) => { pending.push(fn); return 0; }, clearTimeout: () => {}, document: { addEventListener() {}, getElementById() { return null; } } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'wavelength.js'), 'utf8'), sandbox);
function fakeEl() {
  const kids = {};
  return { __html: null, html: '', kids, classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    querySelector(sel) { if (sel[0] !== '#') return null; const id = sel.slice(1); return kids[id] || (kids[id] = fakeEl()); } };
}
const sounds = [];
function api(me, isScreen, prev, mode) {
  return { me: me ? { id: me } : null, role: isScreen ? 'screen' : 'player', mode: mode || 'tv', isHost: me === 'p0', isController: isScreen || me === 'p0', prev,
    sfx: (n) => sounds.push(n), now: () => Date.now(), action() {}, render: (el, html) => { el.__html = html; el.html = html; } };
}
// Parse the TV race rows: [{ id, score, width, order }]
function raceRows(html) {
  const out = [];
  const re = /<div class="wl-row[^"]*" data-id="([^"]+)" style="order:(\d+)">[\s\S]*?<b>(-?\d+)<\/b><span class="wl-race"><i style="width:(\d+)%/g;
  let m;
  while ((m = re.exec(html))) out.push({ id: m[1], order: Number(m[2]), score: Number(m[3]), width: Number(m[4]) });
  return out;
}

// ---- play a whole game with bots, rendering every screen each step
function playGame(n, settings, label) {
  const room = makeRoom(n, settings);
  const tvEl = fakeEl();
  const phoneEls = {};
  let prevTv = null, renders = 0, errors = 0, steps = 0, revealsAuto = 0;
  let barChecks = 0, barBad = [], barMoved = false, lastWidths = null, revealsSeen = 0, preShown = 0, gains = 0;
  const draw = () => {
    const tvv = room.view('tv');
    try { reg.tv(tvEl, tvv, api(null, true, prevTv)); renders++; } catch (e) { errors++; console.log(e.stack); }
    if (tvv.phase !== 'over') {
      const rows = raceRows(tvEl.kids['wl-rows'].html);
      // The rows the TV shows must be the view's scores (pre-reveal scores in the first moments of a reveal).
      const pre = tvv.phase === 'reveal';
      const want = {};
      tvv.scores.forEach((s) => { want[s.id] = pre ? s.score - (s.gained || 0) : s.score; });
      const max = Math.max(1, ...Object.values(want));
      barChecks++;
      if (rows.length !== tvv.scores.length) barBad.push('row count ' + rows.length + ' vs ' + tvv.scores.length);
      rows.forEach((r) => {
        if (r.score !== want[r.id]) barBad.push(r.id + ' score ' + r.score + ' vs ' + want[r.id]);
        if (r.width !== Math.round(100 * want[r.id] / max)) barBad.push(r.id + ' width ' + r.width + ' vs ' + Math.round(100 * want[r.id] / max));
      });
      // CSS order must sort rows best first.
      const sorted = rows.slice().sort((a, b) => a.order - b.order);
      if (sorted.some((r, i) => i && r.score > sorted[i - 1].score)) barBad.push('order not by score');
      if (pre) {
        preShown++;
        if (tvv.scores.some((s) => s.gained)) gains++;
        // The delayed draw (after the dial drama) shows the new scores.
        const after = raceRows(sandboxRows(tvv));
        after.forEach((r) => { const s = tvv.scores.find((x) => x.id === r.id); if (r.score !== s.score) barBad.push('after-reveal ' + r.id + ' ' + r.score + ' vs ' + s.score); });
        const w = JSON.stringify(after.map((r) => r.width));
        if (lastWidths !== null && w !== lastWidths) barMoved = true;
        // ... or, within this reveal, the settled scores differ from the held ones.
        if (after.some((r) => { const was = rows.find((x) => x.id === r.id); return was && was.score !== r.score; })) barMoved = true;
        lastWidths = w;
      }
    }
    prevTv = tvv;
    room.players.forEach((p) => {
      const pv = room.view(p.id);
      const el = phoneEls[p.id] || (phoneEls[p.id] = fakeEl());
      el.querySelector = () => null;
      try { reg.phone(el, pv, api(p.id, false, null)); renders++; } catch (e) { errors++; console.log(e.stack); }
    });
  };
  // Re-render the TV rows as they look after the reveal drama (no pre).
  function sandboxRows(tvv) {
    const late = Object.assign({}, tvv, { revealAt: Date.now() - 10000 });
    const el = fakeEl();
    reg.tv(el, late, api(null, true, null));
    return el.kids['wl-rows'].html;
  }
  draw();
  while (room.state.phase !== 'over' && steps < 5000) {
    steps++;
    let acted = false;
    for (const p of room.players) {
      const m = mod.bot(room.state, p.id, room.ctx({ id: p.id, isController: p.id === 'p0' }));
      if (!m) continue;
      if (m.type === 'next') continue; // the reveal must move on by itself
      if (room.act(p.id, m)) { acted = true; break; }
    }
    if (!acted && room.state.phase === 'reveal') { revealsSeen++; if (room.fire('w')) revealsAuto++; acted = true; }
    if (!acted && room.fire('w')) acted = true;
    if (!acted) break;
    draw();
  }
  check(label + ': game reaches game over', room.state.phase === 'over', 'phase=' + room.state.phase + ' steps=' + steps);
  check(label + ': TV and phones render every step with no errors', errors === 0 && renders > 10, 'renders=' + renders + ' errors=' + errors);
  check(label + ': every reveal moved on by itself', revealsSeen > 0 && revealsAuto === revealsSeen, revealsAuto + '/' + revealsSeen);
  check(label + ': race bars show the right scores, widths and order (' + barChecks + ' TV draws)', barBad.length === 0, barBad.slice(0, 5).join('; '));
  // (A game where nobody ever scores has nothing to move.)
  check(label + ': race bars hold the old scores at the start of a reveal, then move', preShown > 0 && (barMoved || !gains), 'pre=' + preShown + ' gains=' + gains);
  const over = room.view('tv');
  check(label + ': game over has winners who are on the board', over.winners.length > 0 && over.winners.every((id) => over.scores.some((s) => s.id === id)));
  return room;
}

playGame(4, {}, 'solo 4 players');
playGame(8, { turns: 2 }, 'solo 8 players, twice each');
playGame(12, {}, 'solo 12 players');
playGame(6, { mode: 'teams', turns: 2 }, 'teams 6 players');
playGame(5, { guessTime: 30 }, 'solo with a guess timer');

// ---- sounds: no whoosh, and the key moments make a sound
// The reveal's needle and payoff sounds are timed after the riser: run the kept timeouts.
pending.splice(0).forEach((fn) => { try { fn(); } catch (e) { /* stale fake DOM */ } });
check('reveal starts with the slow sweep', sounds.includes('sweep'));
check('no whoosh in Wavelength sounds', !sounds.includes('whoosh'));
check('reveal plays the needle', sounds.includes('needle'));
check('a new turn deals a card', sounds.includes('card'));
check('locking in plays a vote', sounds.includes('vote'));

// ---- leaver and dropped-phone stalls
(function () {
  // Solo: everyone but p3 locked in, then p3 leaves the room -> reveal.
  const r = makeRoom(4);
  r.act(r.state.psychic, { type: 'clue', spoken: true });
  const gs = r.players.map((p) => p.id).filter((id) => id !== r.state.psychic);
  gs.slice(0, -1).forEach((id) => r.act(id, { type: 'guess', value: 40 }));
  r.leave(gs[gs.length - 1]);
  check('solo: last guesser leaves -> reveal', r.state.phase === 'reveal', r.state.phase);
})();
(function () {
  // Solo: the last guesser's phone drops (not removed) after the others locked in.
  const r = makeRoom(4);
  r.act(r.state.psychic, { type: 'clue', spoken: true });
  const gs = r.players.map((p) => p.id).filter((id) => id !== r.state.psychic);
  r.players.find((p) => p.id === gs[2]).connected = true;
  gs.slice(0, -1).forEach((id) => r.act(id, { type: 'guess', value: 40 }));
  check('solo: still waiting while the last guesser is here', r.state.phase === 'guess');
  r.players.find((p) => p.id === gs[2]).connected = false;
  // server.js calls autoSkip once the phone has been gone for AWAY_MS.
  check('solo: autoSkip reports a change', mod.autoSkip(r.state, gs[2], r.ctx(null)) === true);
  check('solo: dropped phone -> autoSkip reveals without them', r.state.phase === 'reveal', r.state.phase);
})();
(function () {
  // Solo: the psychic leaves after giving the clue -> the round goes on.
  const r = makeRoom(4);
  const psy = r.state.psychic;
  r.act(psy, { type: 'clue', text: 'Platypus' });
  r.leave(psy);
  check('solo: psychic leaves after the clue -> round goes on', r.state.phase === 'guess' && r.state.clue === 'Platypus', r.state.phase);
  r.players.filter((p) => p.id !== psy).forEach((p) => r.act(p.id, { type: 'guess', value: 50 }));
  check('solo: ... and reveals when the rest lock in', r.state.phase === 'reveal');
})();
(function () {
  // Solo: the psychic leaves before the clue -> next turn.
  const r = makeRoom(4);
  const psy = r.state.psychic, turn = r.state.turn;
  r.leave(psy);
  check('solo: psychic leaves before the clue -> next turn', r.state.phase === 'clue' && r.state.turn > turn && r.state.psychic !== psy);
})();
(function () {
  // Teams: the guessing captain leaves during the clue -> a teammate holds the dial.
  const r = makeRoom(6, { mode: 'teams' });
  const cap = r.state.captain;
  r.leave(cap);
  check('teams: captain leaves during the clue -> new captain', r.state.captain && r.state.captain !== cap && r.state.members[r.state.guessingTeam].includes(r.state.captain));
  r.act(r.state.psychic, { type: 'clue', spoken: true });
  check('teams: new captain can lock in', r.act(r.state.captain, { type: 'guess', value: r.state.target }) && r.state.phase === 'reveal');
})();
(function () {
  // Teams: the captain's phone drops during the guess -> the check hands the dial over.
  const r = makeRoom(6, { mode: 'teams' });
  r.act(r.state.psychic, { type: 'clue', spoken: true });
  const cap = r.state.captain;
  r.players.find((p) => p.id === cap).connected = false;
  mod.autoSkip(r.state, cap, r.ctx(null));
  check('teams: dropped captain -> autoSkip hands the dial to a teammate', r.state.captain !== cap && r.state.phase === 'guess');
})();
(function () {
  // Teams: the psychic leaves during the clue -> a teammate gives it instead (same turn).
  const r = makeRoom(6, { mode: 'teams' });
  const psy = r.state.psychic, turn = r.state.turn;
  r.leave(psy);
  check('teams: psychic leaves during the clue -> teammate takes over', r.state.turn === turn && r.state.psychic && r.state.psychic !== psy && r.state.phase === 'clue');
})();
(function () {
  // The top scorer leaves before the end: the winner is someone still here.
  const r = makeRoom(3);
  r.state.scores.p2 = 99;
  r.leave('p2');
  while (r.state.phase !== 'over') {
    let acted = false;
    for (const p of r.players) { const m = mod.bot(r.state, p.id, r.ctx(null)); if (m && m.type !== 'next' && r.act(p.id, m)) { acted = true; break; } }
    if (!acted && !r.fire('w')) break;
  }
  const v = r.view('tv');
  check('a player who left can not win', v.phase === 'over' && !v.winners.includes('p2') && v.winners.length > 0, JSON.stringify(v.winners));
})();

(function () {
  // Teams scoring: the guessing team gets the plain zone points (4/3/2), the
  // psychic's team gets 1 less, and neither depends on team size.
  const turn = (r, psyTeam, guess) => {
    const s = r.state;
    s.phase = 'clue'; s.psychicTeam = psyTeam; s.guessingTeam = psyTeam === 'A' ? 'B' : 'A';
    s.psychic = s.members[psyTeam][0]; s.captain = s.members[s.guessingTeam][0]; s.target = 50; s.teamGuess = null;
    r.act(s.psychic, { type: 'clue', spoken: true });
    r.act(s.captain, { type: 'guess', value: guess });
    return Object.assign({}, r.state.result);
  };
  const r = makeRoom(5, { mode: 'teams', turns: 3 });
  r.state.members = { A: ['p0', 'p1', 'p2'], B: ['p3', 'p4'] };
  r.state.teamOf = { p0: 'A', p1: 'A', p2: 'A', p3: 'B', p4: 'B' };
  const a = turn(r, 'A', 50), b = turn(r, 'B', 50);
  check('teams scoring: bullseye pays the guessers 4 and the psychic team 3', a.bandPts === 4 && a.psyPts === 3 && b.bandPts === 4 && b.psyPts === 3, JSON.stringify([a, b]));
  const c = turn(r, 'A', 58), d = turn(r, 'A', 64), e = turn(r, 'A', 90);
  check('teams scoring: 3 and 2 point guesses pay the psychic team 2 and 1', c.bandPts === 3 && c.psyPts === 2 && d.bandPts === 2 && d.psyPts === 1, JSON.stringify([c, d]));
  check('teams scoring: a miss pays nobody', e.bandPts === 0 && e.psyPts === 0, JSON.stringify(e));
})();

check('default guess timer is 60 seconds', mod.settings.find((x) => x.key === 'guessTime').default === 60);

// ---- clue timer: a psychic whose phone is on but who never gives a clue loses the turn
check('default clue timer is 90 seconds', mod.settings.find((x) => x.key === 'clueTime').default === 90);
(function () {
  const r = makeRoom(4, { clueTime: 90 });
  const psy = r.state.psychic, turn = r.state.turn;
  check('clue timer: runs during the clue (90 s)', r.state.phase === 'clue' && r.timers.w && r.timers.w.ms === 90000 && r.state.timerEnds > Date.now());
  check('clue timer: shown on the TV and the phones', r.view('tv').timerEnds === r.state.timerEnds && r.view('p1').timerEnds === r.state.timerEnds);
  r.fire('w');
  check('clue timer: time up skips to the next psychic', r.state.phase === 'clue' && r.state.turn === turn + 1 && r.state.psychic !== psy, r.state.phase + ' ' + r.state.turn);
  const tvv = r.view('tv');
  check('clue timer: the next turn says whose time ran out', tvv.skipped === 'Player ' + psy.slice(1), String(tvv.skipped));
  const el = fakeEl();
  reg.tv(el, tvv, api(null, true, null));
  check('clue timer: TV head shows "Time ran out"', /Time ran out for Player/.test(el.kids['wl-head'].html));
  check('clue timer: the new turn has its own clock', r.timers.w && r.timers.w.ms === 90000);
  r.act(r.state.psychic, { type: 'clue', text: 'Platypus' });
  check('clue timer: a clue starts the guess (and drops the note)', r.state.phase === 'guess' && r.view('tv').skipped === null);
  // The host can still push on before the clock runs out.
  const r2 = makeRoom(4, { clueTime: 60 });
  r2.act('tv', { type: 'next' });
  check('clue timer: host Clue given still moves on', r2.state.phase === 'guess');
  // No limit: nothing runs.
  const r3 = makeRoom(4, { clueTime: 0 });
  check('clue timer: No limit runs no clock', r3.state.phase === 'clue' && !r3.timers.w && r3.state.timerEnds === null);
  // Teams: the turn passes to the other team.
  const r4 = makeRoom(6, { mode: 'teams', clueTime: 60 });
  const team = r4.state.psychicTeam;
  r4.fire('w');
  check('clue timer (teams): time up passes the turn to the other team', r4.state.phase === 'clue' && r4.state.psychicTeam !== team);
})();

// ---- looks: the host's Look setting. Each look plays a whole game with the TV and every phone
// rendered every step; themeOf names the look (the shell puts it on body[data-gtheme]).
(function () {
  const look = mod.settings.find((x) => x.key === 'look');
  const ids = look ? look.options.map((o) => o.value) : [];
  check('Look setting: 70s Retro (default), Synthwave, Oscilloscope',
    !!look && look.type === 'select' && look.default === 'retro' && ids.join(',') === 'retro,synth,scope', JSON.stringify(look));
  check('themeOf falls back to the default look', typeof reg.themeOf === 'function' && reg.themeOf({}) === 'retro' && reg.themeOf({ look: 'nope' }) === 'retro' && reg.themeOf(null) === 'retro');
  ids.forEach((id) => {
    check('look ' + id + ': themeOf returns it', reg.themeOf({ look: id }) === id);
    const room = playGame(5, { look: id, clueTime: 90 }, 'look ' + id);
    const el = fakeEl();
    reg.tv(el, room.view('tv'), api(null, true, null));
    const ph = fakeEl(); ph.querySelector = () => null;
    reg.phone(ph, room.view('p1'), api('p1', false, null));
    check('look ' + id + ': game over TV and phone render cleanly', el.html.length > 100 && ph.html.length > 50 && !/undefined|NaN/.test(el.html + ph.html));
  });
})();

// ---- batch 3: team turns default, end-screen wording, turn counter at game over, clear average labels
(function () {
  const turns = mod.settings.find((x) => x.key === 'turns');
  check('turns setting still defaults to once each', turns.default === 1);
  [[4, 8], [6, 8], [8, 8], [10, 10]].forEach(([n, want]) => {
    const r = makeRoom(n, { mode: 'teams' });
    check('teams default with ' + n + ' players: ' + want / 2 + ' turns per team', r.state.totalTurns === want, 'totalTurns=' + r.state.totalTurns);
  });
  const r2 = makeRoom(4, { mode: 'teams', turns: 2 });
  check('teams twice each with 4 players: 8 turns per team', r2.state.totalTurns === 16, 'totalTurns=' + r2.state.totalTurns);
  check('solo default is unchanged: once each', makeRoom(5).state.totalTurns === 5);
  // Play a 4 player teams game to the end: it lasts more than 2 turns now, and the phone counter stays in range.
  const r = makeRoom(4, { mode: 'teams' });
  let steps = 0;
  while (r.state.phase !== 'over' && steps++ < 400) {
    if (r.state.phase === 'clue') r.act(r.state.psychic, { type: 'clue', spoken: true });
    // Only Team B finds the target, so Team B wins outright.
    else if (r.state.phase === 'guess') r.act(r.state.captain, { type: 'guess', value: r.state.guessingTeam === 'B' ? r.state.target : (r.state.target > 50 ? 0 : 100) });
    else if (r.state.phase === 'reveal') r.fire('w');
  }
  check('teams 4 players: the game plays 8 turns', r.state.phase === 'over' && r.state.history.length === 8, 'turns played=' + r.state.history.length);
  const ov = r.view('p1');
  check('game over: turn counter reads 8 / 8, not 9 / 8', ov.turn === ov.turns && ov.turns === 8, ov.turn + ' / ' + ov.turns);
  const ph = fakeEl(); ph.querySelector = () => null;
  reg.phone(ph, ov, api('p1', false, null));
  check('game over phone strip shows Turn 8 / 8', /Turn <b>8<\/b> \/ 8/.test(ph.html), (ph.html.match(/Turn <b>\d+<\/b> \/ \d+/) || [''])[0]);
  const tv = fakeEl();
  reg.tv(tv, r.view('tv'), api(null, true, null));
  const all = tv.html + JSON.stringify(tv.kids && Object.keys(tv.kids).map((k) => tv.kids[k].html));
  check('team win title says "Team B wins!"', /Team B wins!/.test(all) && !/Team [AB] win!/.test(all), (all.match(/Team [AB][^<]{0,8}!/) || [''])[0]);
  // Labels: "Average score N pts" on the reveal (points), "avg dial N" in the history (dial position).
  const s = makeRoom(4);
  s.act(s.state.psychic, { type: 'clue', spoken: true });
  s.players.filter((p) => p.id !== s.state.psychic).forEach((p, i) => s.act(p.id, { type: 'guess', value: Math.min(99, s.state.target + i * 4) }));
  const rv = s.view('tv');
  const t2 = fakeEl();
  reg.tv(t2, rv, api(null, true, null));
  const st = t2.kids['wl-status'] ? t2.kids['wl-status'].html : '';
  check('reveal labels the points average as a score in pts', /Average score <b>[\d.]+ pts<\/b>/.test(st) && !/Room average/.test(st), st.slice(0, 120));
  s.fire('w');
  const p2 = fakeEl(); p2.querySelector = () => null;
  reg.phone(p2, s.view('p1'), api('p1', false, null));
  check('history labels the dial average as avg dial', /avg dial \d+/.test(p2.html) && !/room avg/.test(p2.html), (p2.html.match(/target \d+[^<]*/) || [''])[0]);
})();

// ---- the dial: zones light in order on the reveal, a halo glows behind it, and a reveal plays sweep + zone chimes
(function () {
  const r = makeRoom(4);
  r.act(r.state.psychic, { type: 'clue', spoken: true });
  const prev = r.view('tv');
  r.players.filter((p) => p.id !== r.state.psychic).forEach((p) => r.act(p.id, { type: 'guess', value: r.state.target }));
  const tv = fakeEl();
  sounds.length = 0; pending.length = 0;
  reg.tv(tv, r.view('tv'), api(null, true, prev));
  pending.splice(0).forEach((fn) => { try { fn(); } catch (e) { /* stale fake DOM */ } });
  const dev = tv.kids['wl-dev'].html;
  check('reveal dial is marked opening (zones light in order)', /class="wl-dial[^"]* opening"/.test(dev) && /wl-dialbox rv/.test(dev));
  check('reveal plays the sweep, then three zone chimes', sounds[0] === 'sweep' && sounds.filter((x) => x === 'zone').length === 3, sounds.join(','));
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'wavelength.css'), 'utf8');
  check('zone light delays in the CSS match the chimes (1.25 s, +.15, +.3)', /\.wl-dial\.opening \{ --wl-z0: 1\.25s; \}/.test(css) && /calc\(var\(--wl-z0\) \+ \.15s\)/.test(css) && /calc\(var\(--wl-z0\) \+ \.3s\)/.test(css));
  check('reveal auto-advance is unchanged (8 s)', r.timers.w && r.timers.w.ms === 8000, r.timers.w && r.timers.w.ms);
  // Teams: the TV ticks as the captain turns the live dial, one click per 5 points.
  const t = makeRoom(6, { mode: 'teams' });
  t.act(t.state.psychic, { type: 'clue', spoken: true });
  const a = t.view('tv');
  t.act(t.state.captain, { type: 'dial', value: 63 });
  const b = t.view('tv');
  sounds.length = 0;
  reg.tv(fakeEl(), b, api(null, true, a));
  check('teams: the TV ticks while the captain turns the dial', b.teamDial === 63 && sounds.includes('tick'), 'dial=' + b.teamDial + ' sounds=' + sounds.join(','));
})();

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
