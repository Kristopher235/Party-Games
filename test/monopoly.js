// Monopoly rules check with bots, no server. For 2, 4 and 6 players, 30 games each
// (half with the Free Parking jackpot and GO bonus on):
// - money always reconciles: cash + pot + destroyed - created = $1,500 per player
// - nobody ever holds negative cash
// - every game ends with a winner (no turn limit by default)
// - the token moves the TV animates (lastMove.legs) chain up and end where the token is
// Run: node test/monopoly.js
const mod = require('../games/monopoly');

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  (' + detail + ')' : ''));
  if (!ok) fails++;
}

for (const n of [2, 4, 6]) {
  const players = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).map((id, i) => ({ id, name: 'Bot ' + i, color: '#fff', emoji: '😎', connected: true }));
  let finished = 0, ledgerBad = 0, negative = 0, legsBad = 0, legsSeen = 0, jumps = 0, backs = 0, maxTurns = 0;
  for (let g = 0; g < 30; g++) {
    const on = g % 2 === 1;
    const settings = {};
    mod.settings.forEach((s) => { settings[s.key] = s.default; });
    settings.jackpot = on; settings.goBonus = on;
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
    const st = mod.setup(ctx(null));
    let lastSeq = 0;
    for (let i = 0; i < 40000 && st.phase !== 'over'; i++) {
      let acted = false;
      for (const p of players) {
        const actor = { id: p.id, isController: true };
        const m = mod.bot(st, p.id, ctx(actor));
        if (!m) continue;
        try { mod.actions[m.type](st, actor, m, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) break;
      const cash = st.order.reduce((a, pid) => a + st.players[pid].money, 0);
      if (cash + st.pot + st.ledger.destroyed - st.ledger.created !== 1500 * n) ledgerBad++;
      if (st.order.some((pid) => st.players[pid].money < 0)) negative++;
      const lm = st.lastMove;
      if (lm && lm.seq !== lastSeq) {
        lastSeq = lm.seq;
        if (lm.legs && lm.legs.length) {
          legsSeen++;
          let at = lm.from, ok = true;
          lm.legs.forEach((leg) => {
            if (leg.from !== at || leg.to < 0 || leg.to > 39) ok = false;
            if (leg.kind === 'jump') jumps++;
            if (leg.kind === 'back') backs++;
            at = leg.to;
          });
          const p = st.players[lm.pid];
          if (at !== lm.to || (!p.bankrupt && p.pos !== lm.to)) ok = false;
          if (!ok) legsBad++;
        }
      }
    }
    if (st.phase === 'over') finished++;
    maxTurns = Math.max(maxTurns, st.turnCount);
  }
  check(n + ' players: 30/30 games finish', finished === 30, finished + '/30, longest ' + maxTurns + ' turns');
  check(n + ' players: money always reconciles', ledgerBad === 0, ledgerBad + ' bad steps');
  check(n + ' players: nobody holds negative cash', negative === 0, negative + ' bad steps');
  check(n + ' players: token move legs chain up and end on the token', legsBad === 0 && legsSeen > 0, legsSeen + ' moves, ' + jumps + ' jail jumps, ' + backs + ' back moves, ' + legsBad + ' bad');
}


// ---------------------------------------------------------------- rule fixes (bug report, Dec 11)
{
  const players = ['a', 'b', 'c'].map((id, i) => ({ id, name: 'P' + i, color: '#fff', emoji: '😎', connected: true }));
  const settings = {}; mod.settings.forEach((s) => { settings[s.key] = s.default; });
  const errs = [];
  let timerFn = null;
  const ctx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; errs.push(m); throw e; }, win() {}, setTimer(k, ms, fn) { if (k === 'away') timerFn = fn; }, clearTimer() {} });
  const act = (st, pid, type, payload) => { try { mod.actions[type](st, { id: pid, isController: false }, payload || {}, ctx({ id: pid })); return true; } catch (e) { if (!e.isGameError) throw e; return false; } };

  // Round limit: everyone gets the same number of turns.
  const s1 = mod.setup(ctx(null)); s1.turnLimit = 3;
  const turns = {};
  for (let k = 0; k < 30 && s1.phase === 'play'; k++) { const pid = s1.turn.pid; turns[pid] = (turns[pid] || 0) + 1; s1.turn.step = 'end'; act(s1, pid, 'endTurn'); }
  check('round limit: game ends with equal turns for everyone', s1.phase === 'over' && Object.values(turns).every((t) => t === 3), JSON.stringify(turns));

  // Jail: paying with too little cash is refused, not a bankruptcy.
  const s2 = mod.setup(ctx(null)); const A = s2.turn.pid;
  Object.assign(s2.players[A], { money: 30, inJail: true, pos: 10 });
  check('jail: pay $50 with $30 is refused', !act(s2, A, 'payJail') && !s2.players[A].bankrupt && s2.players[A].inJail);

  // Trade: splitting a built set sells every building in the set.
  const s3 = mod.setup(ctx(null)); const T = s3.turn.pid; const O = s3.order.find((x) => x !== T);
  s3.owner = { 1: T, 3: T }; s3.houses = { 1: 2, 3: 2 }; s3.turn.step = 'end';
  act(s3, T, 'offer', { to: O, giveProps: [3], wantMoney: 0, giveMoney: 0 });
  act(s3, O, 'respondTrade', { answer: 'accept' });
  check('trade: splitting a built set leaves no houses in it', !s3.houses[1] && !s3.houses[3] && s3.owner[3] === O, JSON.stringify(s3.houses));

  // Too many players.
  const nine = 'abcdefghi'.split('').map((id) => ({ id, name: id, color: '#fff', emoji: '😎', connected: true }));
  let refused = false;
  try { mod.setup({ mode: 'tv', settings, players: nine, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, setTimer() {} }); } catch (e) { refused = !!e.isGameError; }
  check('start: 9 players is refused', refused);

  // Away: a current player who is offline gets safe moves after the wait, nothing bought.
  const s4 = mod.setup(ctx(null)); const W = s4.turn.pid;
  players.find((x) => x.id === W).connected = false;
  const before = s4.turnCount;
  timerFn(s4, ctx(null));
  check('away: first check only starts the clock', s4.away && s4.away.pid === W && s4.turnCount === before);
  s4.away.since -= 41000;
  timerFn(s4, ctx(null));
  check('away: after 40 s their turn is played safely and passes on', s4.turn.pid !== W || s4.phase !== 'play', 'turn=' + s4.turn.pid);
  check('away: nothing was bought for them', Object.values(s4.owner).every((o) => o !== W));
  players.find((x) => x.id === W).connected = true;
}

// Copy rule: no em dashes in any Monopoly text.
const fs = require('fs'), path = require('path');
const src = ['games/monopoly.js', 'public/games/monopoly.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
check('no em dashes in Monopoly copy', src.indexOf('—') < 0);

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
