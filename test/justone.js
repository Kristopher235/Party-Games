// Mind Match (id justone) checks. Plays whole games with the module's bots
// (co-op and both team modes), renders the TV and every phone from the real
// views each step, and checks the reveal moves on by itself, sounds fit (no
// whoosh), the secret word never leaks, and leavers or dropped phones never
// stall a round or cost the room a round. Run with: node test/justone.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const mod = require('../games/justone');
const { GameError } = require('../games/_util');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

function makeRoom(n, settings) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i, color: '#c33', connected: true }));
  const room = { players, timers: {} };
  room.ctx = (actor) => ({
    mode: 'tv', settings: Object.assign({ mode: 'coop', difficulty: 'standard', rounds: 13, clueTime: 0, customWords: '' }, settings || {}),
    players: room.players.map((p) => Object.assign({}, p)), actor: actor || null,
    fail(m) { throw new GameError(m); }, win() {},
    setTimer(key, ms, fn) { room.timers[key] = { fn, ms }; },
    clearTimer(key) { delete room.timers[key]; }
  });
  room.fire = (key) => { const t = room.timers[key]; if (!t) return false; delete room.timers[key]; t.fn(room.state, room.ctx(null)); return true; };
  room.actor = (pid) => (pid === 'tv' ? { id: 'tv', isScreen: true, isController: true } : { id: pid, isScreen: false, isController: pid === 'p0' });
  room.act = (pid, msg) => { try { mod.actions[msg.type](room.state, room.actor(pid), msg, room.ctx(room.actor(pid))); return true; } catch (e) { if (e.isGameError) return false; throw e; } };
  room.leave = (pid) => { mod.playerLeft(room.state, pid, room.ctx(null)); room.players = room.players.filter((p) => p.id !== pid); };
  room.view = (pid) => JSON.parse(JSON.stringify(mod.view(room.state, pid === 'tv' ? { id: 'tv', isScreen: true, isController: true } : { id: pid, isScreen: false, isHost: pid === 'p0', isController: pid === 'p0' }, room.ctx(null))));
  room.state = mod.setup(room.ctx(null));
  return room;
}

let reg = null;
const PG = {
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  avatar: (p) => (p ? '<span class="avatar">' + PG.esc((p.name || '?')[0]) + '</span>' : ''),
  register: (id, d) => { reg = d; }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'justone.js'), 'utf8'), { PG, console, setTimeout: (f) => f(), clearTimeout() {} });
const sounds = [];
function api(me, isScreen, prev) {
  let html = '';
  return { me: me ? { id: me } : null, mode: 'tv', isHost: me === 'p0', isController: isScreen || me === 'p0', prev, sfx: (n) => sounds.push(n), now: () => Date.now(),
    render: (el, h) => { html = h; el.html = h; }, get html() { return html; } };
}

function playGame(n, settings, label) {
  const room = makeRoom(n, settings);
  let prev = null, renders = 0, errors = 0, steps = 0, reveals = 0, autos = 0, leaks = 0;
  const draw = () => {
    const tvv = room.view('tv');
    const el = {};
    try { reg.tv(el, tvv, api(null, true, prev)); renders++; } catch (e) { errors++; console.log(e.stack); }
    // The secret word must never be on the TV before the reveal.
    if ((tvv.phase === 'clue' || tvv.phase === 'guess' || tvv.phase === 'confirm') && room.state.word && new RegExp('>' + room.state.word + '<', 'i').test(el.html)) leaks++;
    prev = tvv;
    room.players.forEach((p) => {
      const pv = room.view(p.id);
      const pel = {};
      try { reg.phone(pel, pv, api(p.id, false, null)); renders++; } catch (e) { errors++; console.log(e.stack); }
      if (p.id === room.state.guesser && pv.phase !== 'reveal' && pv.phase !== 'over' && room.state.word && pel.html.includes('<b>' + room.state.word + '</b>')) leaks++;
    });
  };
  draw();
  while (room.state.phase !== 'over' && steps++ < 4000) {
    let acted = false;
    for (const p of room.players) {
      const m = mod.bot(room.state, p.id, room.ctx(room.actor(p.id)));
      if (!m || (m.type === 'next' && room.state.phase === 'reveal')) continue; // reveals must move on by themselves
      if (room.act(p.id, m)) { acted = true; break; }
    }
    if (!acted && room.state.phase === 'confirm') { room.act('tv', { type: 'confirm', correct: Math.random() < 0.5 ? 1 : 0 }); acted = true; }
    if (!acted && room.state.phase === 'reveal') { reveals++; if (room.fire('j')) autos++; acted = true; }
    if (!acted && room.fire('j')) acted = true;
    if (!acted) break;
    draw();
  }
  check(label + ': game reaches game over', room.state.phase === 'over', 'phase=' + room.state.phase + ' steps=' + steps);
  check(label + ': TV and phones render every step with no errors', errors === 0 && renders > 20, 'renders=' + renders + ' errors=' + errors);
  check(label + ': every reveal moved on by itself (' + reveals + ')', reveals > 0 && autos === reveals);
  check(label + ': the secret word never shows on the TV or the guesser\'s phone early', leaks === 0, 'leaks=' + leaks);
  // Co-op: a wrong guess throws out the next card, so played + lost = rounds.
  const lostCards = room.state.history.filter((h) => h.lostNext).length;
  check(label + ': all rounds were played or lost to a wrong guess', room.state.history.length + lostCards === room.state.rounds * (room.state.teamsMode ? 2 : 1), room.state.history.length + ' + ' + lostCards + ' lost of ' + room.state.rounds);
  return room;
}
playGame(3, { rounds: 7 }, 'co-op 3 players');
playGame(7, {}, 'co-op 7 players');
playGame(12, { rounds: 10, clueTime: 60 }, 'co-op 12 players with a clue timer');
playGame(6, { mode: 'teams-same', rounds: 7 }, 'teams, same word');
playGame(5, { mode: 'teams-diff', rounds: 7 }, 'teams, different words');
check('no whoosh in Mind Match sounds', !sounds.includes('whoosh'));
check('Mind Match sounds: new word, clue in, clues shown, verdict', ['transition', 'pop', 'reveal', 'riser'].every((x) => sounds.includes(x)) && (sounds.includes('correct') || sounds.includes('bad')));
check('Mind Match opts out of the shell phase whoosh', reg.quietPhases === true);

// ---- leavers and dropped phones
(function () {
  const r = makeRoom(4, { rounds: 7 });
  const g = r.state.guesser, round = r.state.round;
  r.leave(g);
  check('co-op: guesser leaves mid-round -> same round, new guesser', r.state.round === round && r.state.phase === 'clue' && r.state.guesser !== g && r.players.some((p) => p.id === r.state.guesser));
  // Play out the rest of the game: the leaver is never the guesser again.
  let again = false, guard = 0;
  while (r.state.phase !== 'over' && guard++ < 2000) {
    if (r.state.guesser === g) again = true;
    let acted = false;
    for (const p of r.players) { const m = mod.bot(r.state, p.id, r.ctx(r.actor(p.id))); if (m && r.act(p.id, m)) { acted = true; break; } }
    if (!acted && r.state.phase === 'confirm') acted = r.act('tv', { type: 'confirm', correct: 1 });
    if (!acted && !r.fire('j')) break;
  }
  const lostCards = r.state.history.filter((h) => h.lostNext).length;
  check('co-op: the leaver never comes up as guesser again', !again && r.state.phase === 'over' && r.state.history.length + lostCards === r.state.rounds, r.state.phase + ' ' + r.state.history.length + ' + ' + lostCards);
})();
(function () {
  const r = makeRoom(4, { rounds: 7 });
  const givers = r.state.clueGivers.slice();
  givers.slice(0, -1).forEach((id, i) => r.act(id, { type: 'clue', text: 'Word' + 'abc'[i] }));
  check('co-op: waiting on the last clue while they are here', r.state.phase === 'clue');
  r.players.find((p) => p.id === givers[givers.length - 1]).connected = false;
  // server.js calls autoSkip once the phone has been gone for AWAY_MS.
  mod.autoSkip(r.state, givers[givers.length - 1], r.ctx(null));
  check('co-op: their phone drops -> autoSkip shows the clues', r.state.phase === 'guess', r.state.phase);
})();
(function () {
  const r = makeRoom(4, { rounds: 7 });
  const givers = r.state.clueGivers.slice();
  givers.slice(0, -1).forEach((id, i) => r.act(id, { type: 'clue', text: 'Word' + 'abc'[i] }));
  r.leave(givers[givers.length - 1]);
  check('co-op: last clue-giver leaves -> clues shown', r.state.phase === 'guess');
})();
(function () {
  // Confirm phase: a typed close guess must not say "said it out loud" on other phones.
  const r = makeRoom(4, { rounds: 7 });
  r.state.clueGivers.forEach((id, i) => r.act(id, { type: 'clue', text: 'Clue' + 'abcdef'[i] }));
  const word = r.state.word;
  r.act(r.state.guesser, { type: 'guess', text: word + 's' });
  const other = r.players.find((p) => p.id !== r.state.guesser && p.id !== 'p0').id;
  const a = api(other, false, null); const el = {};
  reg.phone(el, r.view(other), a);
  check('confirm: a typed close guess shows the guess, not "said it out loud"', r.state.phase === 'confirm' && !/said it out loud/.test(el.html) && el.html.includes(PG.esc(word + 's')), r.state.phase);
})();

// ---- official penalty: a wrong guess loses this card and the next; a pass loses only this one
function toGuess(r) { r.state.clueGivers.forEach((id, i) => r.act(id, { type: 'clue', text: 'Clue' + 'abcdefghijk'[i] })); }
function drawReveal(r) {
  const tel = {}; reg.tv(tel, r.view('tv'), api(null, true, null));
  const pel = {}; reg.phone(pel, r.view('p1'), api('p1', false, null));
  return tel.html + ' ' + pel.html;
}
(function () {
  const r = makeRoom(4, { rounds: 7 });
  toGuess(r);
  r.act(r.state.guesser, { type: 'guess', text: 'Zzzzqx' });
  check('wrong guess: reveal says the next card is lost too', r.state.phase === 'reveal' && r.state.lostNext && /next card is lost too/.test(drawReveal(r)));
  r.fire('j');
  check('wrong guess: the next round is skipped (round 1 -> 3)', r.state.round === 3 && r.state.phase === 'clue', 'round=' + r.state.round);
  toGuess(r);
  const notGuesser = r.players.find((p) => p.id !== r.state.guesser).id;
  r.act(notGuesser, { type: 'pass' });
  check('pass: only the guesser can pass', r.state.phase === 'guess');
  r.act(r.state.guesser, { type: 'pass' });
  check('pass: reveal says only this card is lost', r.state.phase === 'reveal' && r.state.passed && !r.state.lostNext && /only this card is lost/.test(drawReveal(r)));
  r.fire('j');
  check('pass: the next round is played (round 3 -> 4)', r.state.round === 4, 'round=' + r.state.round);
  toGuess(r);
  r.act('tv', { type: 'next' }); // host: guesser passes
  check('host "Guesser passes" counts as a pass', r.state.passed && !r.state.lostNext);
})();
(function () {
  // A wrong guess on the last card just ends the game.
  const r = makeRoom(4, { rounds: 7 });
  r.state.round = 7;
  toGuess(r);
  r.act(r.state.guesser, { type: 'guess', text: 'Zzzzqx' });
  check('wrong guess on the last card: nothing more to lose', r.state.phase === 'reveal' && !r.state.lostNext);
  r.fire('j');
  check('wrong guess on the last card: game over', r.state.phase === 'over');
  const r2 = makeRoom(4, { rounds: 7 });
  r2.state.round = 6;
  toGuess(r2);
  r2.act(r2.state.guesser, { type: 'guess', text: 'Zzzzqx' });
  r2.fire('j');
  check('wrong guess on the second-to-last card: the last card is lost, game over', r2.state.phase === 'over');
})();
(function () {
  // Teams: no card penalty, so each team keeps its turns.
  const r = makeRoom(6, { mode: 'teams-diff', rounds: 7 });
  toGuess(r);
  r.act(r.state.guesser, { type: 'guess', text: 'Zzzzqx' });
  check('teams: a wrong guess loses no extra turn', r.state.phase === 'reveal' && !r.state.lostNext && !/next card is lost/.test(drawReveal(r)));
})();
check('default clue timer is 90 seconds', mod.settings.find((x) => x.key === 'clueTime').default === 90);

// Guess phase: with a clue time limit on, the guesser gets a clock too, so one
// quiet phone never stalls the room. Running out counts as a pass.
(function () {
  const r = makeRoom(4, { rounds: 7, clueTime: 90 });
  toGuess(r);
  check('guess timer: runs in the guess phase when a time limit is on', r.state.phase === 'guess' && !!r.timers.j && r.timers.j.ms === 60000 && !!r.state.timerEnds);
  check('guess timer: shown on the TV', /jo-timer/.test((() => { const el = {}; reg.tv(el, r.view('tv'), api(null, true, null)); return el.html; })()));
  r.fire('j');
  check('guess timer: running out is a pass (only this card lost)', r.state.phase === 'reveal' && r.state.passed && !r.state.lostNext && r.state.guess === '(out of time)');
  check('guess timer: TV says they ran out of time', /ran out of time/.test(drawReveal(r)));
  const r2 = makeRoom(4, { rounds: 7, clueTime: 90 });
  toGuess(r2);
  r2.act(r2.state.guesser, { type: 'guess', spoken: true });
  check('guess timer: stops while the host judges a spoken guess', r2.state.phase === 'confirm' && !r2.timers.j && !r2.state.timerEnds);
  const r3 = makeRoom(4, { rounds: 7, clueTime: 0 });
  toGuess(r3);
  check('guess timer: "No limit" keeps the guess open', r3.state.phase === 'guess' && !r3.timers.j);
})();

// Looks: the host's "Look" setting. Every look draws the TV and a phone in every
// phase, themeOf names it (unknown or missing falls back to Warm), and the CSS
// for each look is scoped to this game.
(function () {
  const look = mod.settings.find((x) => x.key === 'look');
  const ids = look ? look.options.map((o) => o.value) : [];
  check('looks: setting has warm (default), night, garden', look && look.default === 'warm' && ids.join() === 'warm,night,garden' && look.label === 'Look');
  check('looks: themeOf falls back to warm', reg.themeOf({}) === 'warm' && reg.themeOf({ look: 'nope' }) === 'warm' && reg.themeOf(undefined) === 'warm');
  ids.forEach((id) => {
    const r = makeRoom(5, { rounds: 7, clueTime: 90, look: id });
    let errs = 0, draws = 0, bad = 0;
    const drawAll = () => {
      ['tv', 'p0', 'p1', 'p2', 'p3', 'p4'].forEach((pid) => {
        const el = {};
        try {
          if (pid === 'tv') reg.tv(el, r.view('tv'), api(null, true, null)); else reg.phone(el, r.view(pid), api(pid, false, null));
          draws++;
          if (/undefined|NaN|\[object /.test(el.html)) bad++;
        } catch (e) { errs++; console.log(e.stack); }
      });
    };
    drawAll(); // clue
    toGuess(r); drawAll(); // guess
    r.act(r.state.guesser, { type: 'guess', spoken: true }); drawAll(); // confirm
    r.act('tv', { type: 'confirm', correct: true }); drawAll(); // reveal
    r.state.round = r.state.rounds; r.fire('j'); drawAll(); // over
    check('looks: ' + id + ' draws TV and phones in every phase', errs === 0 && bad === 0 && draws === 30 && r.state.phase === 'over', 'draws=' + draws + ' errs=' + errs + ' bad=' + bad);
    check('looks: themeOf names ' + id, reg.themeOf({ look: id }) === id);
  });
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'justone.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const leaks = css.split(/\}/).filter((rule) => /data-gtheme/.test(rule) && rule.split(',').some((sel) => /data-gtheme/.test(sel) && !/g-justone\[data-gtheme="(night|garden)"\]/.test(sel)));
  check('looks: CSS for night and garden exists and is scoped to Mind Match', /g-justone\[data-gtheme="night"\]/.test(css) && /g-justone\[data-gtheme="garden"\]/.test(css) && !leaks.length, leaks.slice(0, 2).join(' | '));
})();

console.log((failed ? failed + ' FAILED, ' : 'ALL OK, ') + passed + ' passed');
process.exit(failed ? 1 : 0);
