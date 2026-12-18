// Codenames checks: bots play whole games to the end with every board and
// guess setting, the key never leaks to the TV or guessers, and the TV and
// phone screens draw every view without errors (client code run in a sandbox).
// Run with: node test/codenames.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const mod = require('../games/codenames');

let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) passed++; else failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
}

// The client in a sandbox: a stub PG and document, so tv() / phone() can run in Node.
function loadClient() {
  let def = null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PG = { icon: require('../public/js/icons').icon, esc, avatar: (p) => '<span class="avatar">' + esc(p && p.name) + '</span>', plural: (n, a, b) => n + ' ' + (n === 1 ? a : b), register: (id, d) => { def = d; } };
  const document = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'games', 'codenames.js'), 'utf8'),
    { PG, document, window: { addEventListener() {} }, setTimeout: () => 0, clearTimeout() {}, console, Date, Math });
  return def;
}
const client = loadClient();
check('client registers tv, phone and art', client && typeof client.tv === 'function' && typeof client.phone === 'function' && /<svg/.test(client.art()));

function play(settings, n, mode) {
  const players = 'abcdefghij'.split('').slice(0, n).map((id) => ({ id, name: 'Bot ' + id.toUpperCase(), color: '#fff', connected: true }));
  const timers = {};
  const sfx = [];
  const ctx = (actor) => ({ mode, settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {},
    setTimer(k, ms, fn) { timers[k] = fn; }, clearTimer(k) { delete timers[k]; } });
  const st = mod.setup(ctx(null));
  st.teamsSince = 0;
  const out = { leak: false, html: true, sfx, phases: new Set() };
  let prevTv = null; const prevPh = {};
  const api = (me, screen, prev, host) => ({ me, mode, isController: screen || host, isHost: host, prev, now: () => Date.now(), action() {}, toast() {},
    sfx: (s) => sfx.push(s), render: (el, h) => { if (/undefined|NaN|\[object /.test(h)) out.html = false; } });
  for (let i = 0; i < 3000 && st.phase !== 'over'; i++) {
    let acted = false;
    for (const p of players) {
      const actor = { id: p.id, name: p.name, isController: p.id === 'a' };
      const m = mod.bot(st, p.id, ctx(actor)); if (!m) continue;
      try { mod.actions[m.type](st, actor, m, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
    }
    if (!acted) { const k = Object.keys(timers)[0]; if (!k) break; const f = timers[k]; delete timers[k]; f(st, ctx(null)); }
    out.phases.add(st.phase);
    const tv = JSON.parse(JSON.stringify(mod.view(st, { id: 'tv', isScreen: true, isController: true }, ctx(null))));
    if (st.phase !== 'over' && tv.board.some((c) => !c.revealed && c.color)) out.leak = true;
    client.tv({}, tv, api(null, true, prevTv, false)); prevTv = tv;
    players.forEach((p) => {
      const v = JSON.parse(JSON.stringify(mod.view(st, { id: p.id }, ctx(null))));
      const seat = st.seats[p.id];
      if (st.phase !== 'over' && st.phase !== 'teams' && seat && seat.role !== 'spymaster' && v.board.some((c) => !c.revealed && c.color)) out.leak = true;
      client.phone({}, v, api({ id: p.id, name: p.name }, false, prevPh[p.id] || null, p.id === 'a')); prevPh[p.id] = v;
    });
  }
  out.state = st;
  return out;
}

const combos = [
  [{ size: 25, assassins: 1, guessLimit: 'plus1', timer: 0, pack: ['classic'] }, 6, 'tv'],
  [{ size: 16, assassins: 1, guessLimit: 'exact', timer: 60, pack: ['easy', 'pop'] }, 4, 'tv'],
  [{ size: 25, assassins: 3, guessLimit: 'unlimited', timer: 90, pack: ['classic'] }, 8, 'phones'],
  [{ size: 25, assassins: 2, guessLimit: 'plus1', timer: 0, pack: ['custom'], customWords: 'Pizza, Taco, Burrito' }, 5, 'tv']
];
let allOver = true, noLeak = true, cleanHtml = true, wins = { red: 0, blue: 0 };
const sounds = new Set();
for (const [settings, n, mode] of combos) {
  for (let g = 0; g < 6; g++) {
    const r = play(settings, n, mode);
    if (r.state.phase !== 'over') allOver = false;
    else wins[r.state.winner]++;
    if (r.leak) noLeak = false;
    if (!r.html) cleanHtml = false;
    r.sfx.forEach((s) => sounds.add(s));
  }
}
check('bots play every board and guess setting to game over (24 games)', allOver, JSON.stringify(wins));
check('both teams win some games', wins.red > 0 && wins.blue > 0, JSON.stringify(wins));
check('the key never shows on the TV or a guesser phone before game over', noLeak);
check('TV and phone screens draw every view with no undefined/NaN', cleanHtml);
check('TV plays card drops and turn sounds, and never the whoosh', sounds.has('slide') && sounds.has('reveal') && !sounds.has('whoosh'), [...sounds].join(','));

// Custom words show up (weighted), and a board never repeats a word.
(function customWords() {
  const ctx = { settings: { pack: ['classic'], customWords: 'Zorbalix, Quantumoose, Fizzleboot, Wobbleton, Snorkfish, Glimmerpaw, Tinkerbash, Moonwaffle, Crumbleton, Yodelbee', size: 25, assassins: 1 }, players: [{ id: 'a', name: 'A' }], fail() {}, setTimer() {}, clearTimer() {}, win() {} };
  let seen = 0;
  for (let i = 0; i < 40; i++) { const st = mod.setup(ctx); const words = st.board.map((c) => c.word); if (new Set(words).size !== words.length) seen = -999; if (words.some((w) => /ZORBALIX|QUANTUMOOSE|FIZZLEBOOT|WOBBLETON|SNORKFISH|GLIMMERPAW|TINKERBASH|MOONWAFFLE|CRUMBLETON|YODELBEE/i.test(w))) seen++; }
  check('10 custom words: most boards use some, and boards never repeat a word', seen >= 20, 'boards with a custom word: ' + seen + '/40');
})();

// Phrase cards are normal board entries. They do not change the one-word clue rule.
(function phraseCards() {
  const packs = require('../games/data/codenames-words');
  check('Classic preserves official-style phrase labels', ['ICE CREAM', 'LOCH NESS', 'NEW YORK', 'SCUBA DIVER'].every((card) => packs.classic.includes(card)));
  check('an expanded Pop pack uses complete names as one card', ['STEVIE WONDER', 'DOLLY PARTON', 'KEANU REEVES', 'MILLENNIUM FALCON', "SHAQUILLE O'NEAL"].every((card) => packs.pop.includes(card)) &&
    !['STEVIE', 'KEANU', 'MILLENNIUM'].some((fragment) => packs.pop.includes(fragment)));
  check('all built-in cards stay within the custom card length and have no quotes leaked by the parser', Object.values(packs).flat().every((card) => card.length <= 18 && !card.includes('"')));
  const players = 'abcd'.split('').map((id) => ({ id, name: id.toUpperCase(), connected: true }));
  const ctx = { mode: 'tv', settings: { size: 16, timer: 0, pack: ['custom'], customWords: 'Stevie Wonder, Darth   Vader, Alice, Baker, Cup, Door, Echo, Finch, Golf, Hill, Ice, Jack, Knight, Loop, Marker, North' }, players,
    fail(message) { throw new Error(message); }, setTimer() {}, clearTimer() {}, win() {} };
  const st = mod.setup(ctx);
  st.seats = { a: { team: 'red', role: 'spymaster' }, b: { team: 'red', role: 'operative' }, c: { team: 'blue', role: 'spymaster' }, d: { team: 'blue', role: 'operative' } };
  mod.actions.begin(st, { id: 'a', isController: true }, {}, ctx);
  st.turn = 'red';
  st.phase = 'clue';
  const boardWords = st.board.map((card) => card.word);
  check('custom spaces are normalized, and phrases survive board sampling as one card', boardWords.includes('STEVIE WONDER') && boardWords.includes('DARTH VADER') && !boardWords.includes('DARTH') && new Set(boardWords).size === 16);
  for (const [name, viewer] of [['TV', { id: 'tv', isScreen: true }], ['phone', { id: 'b' }]]) {
    let html = '';
    const view = mod.view(st, viewer, ctx);
    const api = { mode: 'tv', me: { id: 'b' }, isController: false, isHost: false, prev: null, now: Date.now, sfx() {}, render(el, rendered) { html = rendered; } };
    client[name === 'TV' ? 'tv' : 'phone']({}, view, api);
    check(name + ' renders the complete label inside a distinct phrase card', /cn-phrase[^>]*>[^]*?cn-word">STEVIE WONDER/.test(html));
  }
  function rejection(word) {
    try { mod.actions.clue(st, { id: 'a' }, { word, number: 1 }, ctx); } catch (error) { return error.message; }
    return '';
  }
  check('spymaster cannot type the name or an unrevealed part of it as a clue', /One word only/.test(rejection('Stevie Wonder')) && /word on the board/.test(rejection('Stevie')));
  mod.actions.clue(st, { id: 'a' }, { word: 'Singer', number: 1 }, ctx);
  check('normal single-word clues still work for a name card', st.phase === 'guess' && st.clue.word === 'SINGER');
})();

// Spymaster phone away: a teammate who is here takes over (autoSkip), the TV says so, and the host
// can do it by hand. A former Spymaster saw the key, so they don't guess while a teammate can.
(function spyAway() {
  const mk = (n) => {
    const players = 'abcdefgh'.split('').slice(0, n).map((id) => ({ id, name: 'P' + id.toUpperCase(), color: '#fff', connected: true }));
    const c = { settings: { size: 25, assassins: 1, guessLimit: 'plus1', timer: 60, pack: ['classic'] }, players, timers: {},
      fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer(k) { c.timers[k] = 1; }, clearTimer(k) { delete c.timers[k]; } };
    const st = mod.setup(c);
    st.seats = {};
    players.forEach((p, i) => { st.seats[p.id] = { team: i < n / 2 ? 'red' : 'blue', role: i === 0 || i === n / 2 ? 'spymaster' : 'operative' }; });
    mod.actions.begin(st, { id: 'a', isController: true }, {}, c);
    st.turn = 'red'; st.phase = 'clue';
    return { st, c, players };
  };
  // 6 players: red a (spy), b, c. a's phone goes away.
  let { st, c, players } = mk(6);
  players[0].connected = false;
  const did = mod.autoSkip(st, 'a', c);
  check('spy away: a teammate here becomes Spymaster', did && st.seats.b.role === 'spymaster' && st.seats.a.role === 'operative', JSON.stringify(st.seats));
  check('spy away: still Red\'s clue turn, game goes on', st.turn === 'red' && st.phase === 'clue');
  const tv = mod.view(st, { id: 'tv', isScreen: true, isController: true }, c);
  check('spy away: TV gets a plain-words notice', tv.notice && /PB is the new Red Spymaster/.test(tv.notice.text) && !/—/.test(tv.notice.text), JSON.stringify(tv.notice));
  let html = '';
  client.tv({}, JSON.parse(JSON.stringify(tv)), { prev: null, isController: true, sfx() {}, render: (el, h) => { html = h; } });
  check('spy away: TV draws the notice', /cn-notice red/.test(html) && /new Red Spymaster/.test(html));
  mod.actions.clue(st, { id: 'b' }, { spoken: true, number: 2 }, c);
  players[0].connected = true;
  check('spy away: the old Spymaster saw the key, so can\'t guess while a teammate can', !mod.view(st, { id: 'a' }, c).me.canGuess && mod.view(st, { id: 'c' }, c).me.canGuess);
  check('spy away: the notice clears at the next clue', !st.notice);
  players[0].connected = false;
  check('spy away: a later tick for the old Spymaster does nothing', !mod.autoSkip(st, 'a', c) && st.seats.b.role === 'spymaster' && st.phase === 'guess');

  // 4 players: promoting red's only guesser would leave nobody fair to guess, so the turn is skipped instead.
  ({ st, c, players } = mk(4));
  players[0].connected = false;
  mod.autoSkip(st, 'a', c);
  check('spy away, 4 players: no fair swap, turn passes instead', st.seats.a.role === 'spymaster' && st.turn === 'blue', JSON.stringify(st.seats) + ' turn ' + st.turn);

  // Host button: only for a team whose Spymaster is away, only to a teammate who is here.
  ({ st, c, players } = mk(6));
  let err = null;
  try { mod.actions.makeSpy(st, { id: 'a', isController: true }, { pid: 'b' }, c); } catch (e) { err = e.message; }
  check('host makeSpy: refused while the Spymaster is here', err && st.seats.a.role === 'spymaster');
  players[0].connected = false;
  mod.actions.makeSpy(st, { id: 'd', isController: false }, { pid: 'b' }, c);
  check('host makeSpy: only the host can use it', st.seats.a.role === 'spymaster');
  const hv = JSON.parse(JSON.stringify(mod.view(st, { id: 'd' }, c)));
  client.phone({}, hv, { me: { id: 'd' }, isHost: true, isController: true, prev: null, sfx() {}, render: (el, h) => { html = h; } });
  check('host phone shows "Make X Spymaster" for the away team', /data-act="makeSpy" data-pid="b"/.test(html) && /Red Spymaster is away/.test(html));
  mod.actions.makeSpy(st, { id: 'd', isController: true }, { pid: 'c' }, c);
  check('host makeSpy: c is the new Red Spymaster', st.seats.c.role === 'spymaster' && st.seats.a.role === 'operative' && /PC is the new Red Spymaster/.test(st.log[st.log.length - 1]));
})();

// The game-over copy has no em dashes (house style).
(function copy() {
  const r = play(combos[0][0], 6, 'tv');
  const v = mod.view(r.state, { id: 'tv', isScreen: true }, { players: [], settings: {} });
  check('game-over stats use no em dashes', !JSON.stringify(v.stats || []).includes('—') && !String(v.bestMoment || '').includes('—'));
})();

// Looks: every look plays a whole game drawing the TV and phones, and themeOf picks the look.
(function looks() {
  const lookSetting = mod.settings.find((x) => x.key === 'look');
  const ids = lookSetting ? lookSetting.options.map((o) => o.value) : [];
  check('look setting has 3 looks, default Spy Dossier', ids.length === 3 && lookSetting.default === 'dossier', ids.join(','));
  for (const look of ids) {
    const settings = Object.assign({}, combos[0][0], { look });
    let ok = true, err = '';
    try { for (const [n, mode] of [[6, 'tv'], [4, 'phones']]) { const r = play(settings, n, mode); if (r.state.phase !== 'over' || !r.html || r.leak) ok = false; } }
    catch (e) { ok = false; err = e.message; }
    check('look "' + look + '": themeOf gives it, TV and phones draw a whole game', client.themeOf(settings) === look && ok, err);
  }
  check('themeOf falls back to Spy Dossier', client.themeOf({}) === 'dossier' && client.themeOf({ look: 'nope' }) === 'dossier' && client.themeOf(null) === 'dossier');
})();

// Play again, same teams: each team's Spymaster job passes to the next teammate, and comes back round.
(function spyRotation() {
  const players = 'abcdefg'.split('').map((id) => ({ id, name: 'P' + id.toUpperCase(), color: '#fff', connected: true }));
  const c = { settings: { size: 25, assassins: 1, guessLimit: 'plus1', timer: 60, pack: ['classic'] }, players, fail() {}, win() {}, setTimer() {}, clearTimer() {} };
  let prev = mod.setup(c);
  prev.seats = { a: { team: 'red', role: 'spymaster' }, b: { team: 'red', role: 'operative' }, c: { team: 'red', role: 'operative' },
    d: { team: 'blue', role: 'operative' }, e: { team: 'blue', role: 'spymaster' }, f: { team: 'blue', role: 'operative' }, g: { team: 'blue', role: 'operative' } };
  const spies = (st) => ['red', 'blue'].map((t) => Object.keys(st.seats).find((pid) => st.seats[pid].team === t && st.seats[pid].role === 'spymaster')).join(',');
  const seen = [spies(prev)];
  for (let i = 0; i < 4; i++) { prev = mod.setup(c, prev); seen.push(spies(prev)); }
  check('rematch: same teams, Spymasters rotate in seat order', seen.join(' ') === 'a,e b,f c,g a,d b,e', seen.join(' '));
  const one = Object.values(prev.seats).filter((s) => s.role === 'spymaster').length;
  check('rematch: still one Spymaster per team, teams unchanged', one === 2 && ['a', 'b', 'c'].every((p) => prev.seats[p].team === 'red') && ['d', 'e', 'f', 'g'].every((p) => prev.seats[p].team === 'blue'));
  // The old Spymaster left: the next teammate after them still gets it.
  const c2 = Object.assign({}, c, { players: players.filter((p) => p.id !== 'b') });
  const after = mod.setup(c2, prev);
  check('rematch: Spymaster who left is skipped, the next one takes it', after.seats.c.role === 'spymaster', spies(after));
})();

console.log(failed ? failed + ' FAILED, ' + passed + ' passed' : 'ALL ' + passed + ' PASSED');
process.exit(failed ? 1 : 0);
