// Monopoly rules check with bots, no server. For 2, 4 and 6 players, 30 games each
// (half with the Free Parking jackpot and GO bonus on):
// - money always reconciles: cash + pot + destroyed - created = $1,500 per player
// - nobody ever holds negative cash
// - every game ends with a winner (no turn limit by default)
// - the token moves the TV animates (lastMove.legs) chain up and end where the token is
// Run: node test/monopoly.js
const mod = require('../games/monopoly');
const THEME_IDS = require('../games/data/monopoly-themes').THEMES.map((t) => t.id);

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
    settings.auction = g % 3 !== 2; settings.theme = THEME_IDS[g % THEME_IDS.length]; settings.pieces = g % 2 === 1; settings.houseLimit = g % 4 !== 3;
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
  // If their pass opened an auction, the others drop out and the turn moves on right after.
  for (let k = 0; k < 6 && s4.auction; k++) { s4.order.forEach((x) => act(s4, x, 'auctionPass')); timerFn(s4, ctx(null)); }
  check('away: after 40 s their turn is played safely and passes on', s4.turn.pid !== W || s4.phase !== 'play', 'turn=' + s4.turn.pid + ' step=' + s4.turn.step);
  check('away: nothing was bought for them', Object.values(s4.owner).every((o) => o !== W));
  players.find((x) => x.id === W).connected = true;

  // ---- Auctions (real rule, host can turn off)
  const ledgerOk = (st) => st.order.reduce((a, pid) => a + st.players[pid].money, 0) + st.pot + st.ledger.destroyed - st.ledger.created === 1500 * st.order.length;
  const s5 = mod.setup(ctx(null)); const L = s5.turn.pid; const [B2, C2] = s5.order.filter((x) => x !== L);
  s5.turn.step = 'buy'; s5.turn.pendingBuy = 39; s5.players[L].pos = 39;
  act(s5, L, 'pass');
  check('auction: passing on a deed opens an auction', s5.auction && s5.auction.idx === 39 && s5.turn.step === 'auction');
  check('auction: no other moves while it runs', !act(s5, L, 'endTurn') && !act(s5, L, 'roll'));
  check('auction: a bid must beat the top bid', act(s5, B2, 'bid', { amount: 50 }) && !act(s5, C2, 'bid', { amount: 50 }));
  check('auction: cannot bid more cash than you have', !act(s5, C2, 'bid', { amount: 99999 }));
  check('auction: the leader cannot drop out', !act(s5, B2, 'auctionPass'));
  act(s5, C2, 'bid', { amount: 120 });
  const cBefore = s5.players[C2].money;
  act(s5, L, 'auctionPass'); act(s5, B2, 'auctionPass');
  check('auction: last bidder standing wins and pays the bank', !s5.auction && s5.owner[39] === C2 && s5.players[C2].money === cBefore - 120, 'owner=' + s5.owner[39]);
  check('auction: turn carries on after the sale', s5.turn.pid === L && (s5.turn.step === 'end' || s5.turn.step === 'roll'));
  check('auction: money still reconciles', ledgerOk(s5));

  const s6 = mod.setup(ctx(null)); const L6 = s6.turn.pid;
  s6.turn.step = 'buy'; s6.turn.pendingBuy = 1;
  act(s6, L6, 'pass');
  s6.auction.endsAt = Date.now() - 1;
  const fin = []; const tctx = Object.assign(ctx(null), { setTimer(k, ms, fn) { fin.push(fn); } });
  mod.actions.next(s6, { id: 'tv', isController: true }, {}, tctx);
  check('auction: host can close it, no bids leaves the deed with the bank', !s6.auction && !s6.owner[1] && s6.turn.pid === L6);

  const off = Object.assign({}, settings, { auction: false });
  const ctxOff = (actor) => Object.assign(ctx(actor), { settings: off });
  const s7 = mod.setup(ctxOff(null)); const L7 = s7.turn.pid;
  s7.turn.step = 'buy'; s7.turn.pendingBuy = 1;
  mod.actions.pass(s7, { id: L7 }, {}, ctxOff({ id: L7 }));
  check('auction off: passing leaves the deed unsold, no auction', !s7.auction && !s7.owner[1] && s7.turn.step !== 'auction');

  // ---- House limit: 32 houses, 12 hotels
  const s8 = mod.setup(ctx(null)); const H8 = s8.turn.pid; const O8 = s8.order.find((x) => x !== H8);
  s8.turn.step = 'end';
  [1, 3].forEach((i) => { s8.owner[i] = H8; });
  [6, 8, 9, 11, 13, 14, 16, 18, 19].forEach((i) => { s8.owner[i] = O8; s8.houses[i] = 4; }); // 36 > 32: set 8 of them
  s8.houses = { 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4, 18: 4 };
  s8.players[H8].money = 5000;
  check('houses: build refused when the bank has none left', !act(s8, H8, 'build', { space: 1 }) && /out of houses/.test(errs[errs.length - 1]));
  s8.houses[18] = 3;
  check('houses: build works once one comes back', act(s8, H8, 'build', { space: 1 }) && s8.houses[1] === 1);
  const s9 = mod.setup(ctx(null)); const H9 = s9.turn.pid; s9.turn.step = 'end';
  [1, 3].forEach((i) => { s9.owner[i] = H9; });
  s9.houses = { 1: 4, 3: 4 };
  const fillers = [6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24]; // 12 hotels
  fillers.forEach((i) => { s9.owner[i] = s9.order.find((x) => x !== H9); s9.houses[i] = 5; });
  s9.players[H9].money = 5000;
  check('houses: hotel refused when the bank has none left', !act(s9, H9, 'build', { space: 1 }) && /out of hotels/.test(errs[errs.length - 1]));
  // Hotel break-down with only 2 houses in the bank drops to 2 houses.
  const s10 = mod.setup(ctx(null)); const H10 = s10.turn.pid; s10.turn.step = 'end';
  [37, 39].forEach((i) => { s10.owner[i] = H10; s10.houses[i] = 5; });
  const other = s10.order.find((x) => x !== H10);
  [6, 8, 9, 11, 13, 14, 16].forEach((i) => { s10.owner[i] = other; s10.houses[i] = 4; }); // 28 houses used
  s10.houses[18] = 2; s10.owner[18] = other; // 30 used, 2 left
  const m10 = s10.players[H10].money;
  act(s10, H10, 'sellHouse', { space: 39 });
  check('houses: breaking a hotel with 2 houses in the bank leaves 2 houses', s10.houses[39] === 2 && s10.players[H10].money === m10 + 3 * 100, 'h=' + s10.houses[39] + ' +$' + (s10.players[H10].money - m10));
  check('houses: money reconciles after a short break-down', ledgerOk(s10));
  const s11 = mod.setup(ctxOff(null));
  const offH = Object.assign({}, settings, { houseLimit: false });
  const ctxNoLimit = (actor) => Object.assign(ctx(actor), { settings: offH });
  const s12 = mod.setup(ctxNoLimit(null)); const H12 = s12.turn.pid; s12.turn.step = 'end';
  [1, 3].forEach((i) => { s12.owner[i] = H12; });
  s12.houses = { 6: 4, 8: 4, 9: 4, 11: 4, 13: 4, 14: 4, 16: 4, 18: 4 };
  s12.players[H12].money = 5000;
  let okNL = true; try { mod.actions.build(s12, { id: H12 }, { space: 1 }, ctxNoLimit({ id: H12 })); } catch (e) { okNL = false; }
  check('houses off: building ignores the bank supply', okNL && s12.houses[1] === 1 && !!s11);

  // Motion (full / quick / off) reaches the screens; old rooms with walk: 'fast' read as quick.
  const vMotion = (set) => mod.view(mod.setup(Object.assign(ctx(null), { settings: Object.assign({}, settings, set) })), { id: 'tv', isScreen: true }, ctx(null));
  check('motion: full by default', settings.motion === 'full' && vMotion({}).motion === 'full' && vMotion({}).walk === 'normal');
  check('motion: quick walks fast', vMotion({ motion: 'quick' }).motion === 'quick' && vMotion({ motion: 'quick' }).walk === 'fast');
  check('motion: off is in the view', vMotion({ motion: 'off' }).motion === 'off');
  check('motion: old walk fast setting still works', vMotion({ motion: undefined, walk: 'fast' }).motion === 'quick');

  // ---- No auto-mortgage: a person who is short picks what to sell, then pays.
  const sD = mod.setup(ctx(null)); const DA = sD.turn.pid; const DB = sD.order.find((x) => x !== DA);
  sD.owner = { 39: DB, 1: DA, 3: DA, 5: DA, 15: DA, 25: DA }; sD.houses = { 39: 2 }; sD.owner[37] = DB;
  sD.players[DA].money = 300; sD.players[DA].pos = 37; sD.turn.step = 'roll';
  sD.turn.lastDice = { a: 1, b: 1, total: 2 }; sD.turn.doubles = 0;
  // roll 1+1 from Park Place onto Boardwalk (rent with 2 houses: $600)
  const books = (st) => st.order.reduce((a, pid) => a + st.players[pid].money, 0) + st.pot + st.ledger.destroyed - st.ledger.created;
  const booksD = books(sD);
  const debtCtx = ctx({ id: DA });
  sD.lastMove = null;
  // resolve the landing through the same path a roll uses
  const resolveVia = () => { sD.turn.step = 'roll'; sD.players[DA].pos = 37; const rnd = Math.random; Math.random = () => 0; try { mod.actions.roll(sD, { id: DA }, {}, debtCtx); } finally { Math.random = rnd; } };
  resolveVia();
  check('debt: short on rent stops for the player to choose', sD.turn.step === 'debt' && sD.debt && sD.debt.amt === 600 && sD.debt.creditor === DB, 'step=' + sD.turn.step + ' pos=' + sD.players[DA].pos);
  check('debt: nothing was mortgaged or sold for them', !Object.keys(sD.mortgaged).length && sD.players[DA].money === 300);
  check('debt: the view shows the debt', (() => { const v = mod.view(sD, { id: 'tv', isScreen: true }, ctx(null)); return v.debt && v.debt.amt === 600 && v.debt.pid === DA; })());
  check('debt: no rolling or ending the turn while owing', !act(sD, DA, 'endTurn') && !act(sD, DA, 'roll'));
  check('debt: paying while short is refused', !act(sD, DA, 'payDebt') && /more/.test(errs[errs.length - 1]));
  check('debt: building is not allowed while owing', !act(sD, DA, 'build', { space: 1 }));
  const bBefore = sD.players[DB].money;
  act(sD, DA, 'mortgage', { space: 1 }); act(sD, DA, 'mortgage', { space: 3 }); act(sD, DA, 'mortgage', { space: 5 });
  check('debt: the player mortgages what they pick', sD.mortgaged[1] && sD.mortgaged[3] && sD.mortgaged[5] && !sD.mortgaged[15] && sD.players[DA].money === 300 + 30 + 30 + 100);
  check('debt: still short, still owing', sD.turn.step === 'debt' && !act(sD, DA, 'payDebt'));
  act(sD, DA, 'mortgage', { space: 15 }); act(sD, DA, 'mortgage', { space: 25 });
  check('debt: pay once there is enough', act(sD, DA, 'payDebt') && !sD.debt && sD.players[DB].money === bBefore + 600 && ['end', 'roll'].includes(sD.turn.step));
  check('debt: money reconciles', books(sD) === booksD);

  // Hopeless: nothing to sell covers it, bankrupt right away.
  const sH = mod.setup(ctx(null)); const HA = sH.turn.pid; const HB = sH.order.find((x) => x !== HA);
  sH.owner = { 39: HB, 37: HB }; sH.houses = { 39: 5 }; sH.players[HA].money = 100; sH.players[HA].pos = 37;
  { const rnd = Math.random; Math.random = () => 0; try { mod.actions.roll(sH, { id: HA }, {}, ctx({ id: HA })); } finally { Math.random = rnd; } }
  check('debt: no way to raise it means bankrupt, no waiting', sH.players[HA].bankrupt && !sH.debt);

  // Give up: everything goes to the player owed.
  const sG = mod.setup(ctx(null)); const GA = sG.turn.pid; const GB = sG.order.find((x) => x !== GA);
  sG.owner = { 39: GB, 37: GB, 1: GA, 3: GA }; sG.houses = { 39: 2 }; sG.players[GA].money = 100; sG.players[GA].pos = 37;
  sG.owner[11] = GA; sG.owner[13] = GA; sG.owner[14] = GA; sG.owner[16] = GA; sG.owner[18] = GA; sG.owner[19] = GA;
  { const rnd = Math.random; Math.random = () => 0; try { mod.actions.roll(sG, { id: GA }, {}, ctx({ id: GA })); } finally { Math.random = rnd; } }
  check('debt: a player with deeds gets to choose', sG.turn.step === 'debt');
  check('debt: declaring bankruptcy hands the deeds to the player owed', act(sG, GA, 'goBankrupt') && sG.players[GA].bankrupt && sG.owner[1] === GB && sG.owner[19] === GB);

  // Bots and offline phones still sell automatically.
  const botPlayers = players.map((p) => Object.assign({}, p, { bot: true }));
  const botCtx = (actor) => Object.assign(ctx(actor), { players: botPlayers });
  const sB = mod.setup(botCtx(null)); const BA = sB.turn.pid; const BB = sB.order.find((x) => x !== BA);
  sB.owner = { 39: BB, 37: BB, 1: BA, 3: BA, 5: BA }; sB.houses = { 39: 2 }; sB.players[BA].money = 100; sB.players[BA].pos = 37;
  sB.players[BA].money = 500;
  { const rnd = Math.random; Math.random = () => 0; try { mod.actions.roll(sB, { id: BA }, {}, botCtx({ id: BA })); } finally { Math.random = rnd; } }
  check('debt: a bot sells on its own and pays', !sB.debt && sB.turn.step !== 'debt' && !sB.players[BA].bankrupt && Object.keys(sB.mortgaged).length > 0);

  // Host skip settles a debt the automatic way.
  const sK = mod.setup(ctx(null)); const KA = sK.turn.pid; const KB = sK.order.find((x) => x !== KA);
  sK.owner = { 39: KB, 37: KB, 1: KA, 3: KA, 5: KA }; sK.houses = { 39: 2 }; sK.players[KA].money = 500; sK.players[KA].pos = 37;
  { const rnd = Math.random; Math.random = () => 0; try { mod.actions.roll(sK, { id: KA }, {}, ctx({ id: KA })); } finally { Math.random = rnd; } }
  mod.actions.next(sK, { id: 'tv', isController: true }, {}, ctx({ id: 'tv', isController: true }));
  check('debt: host skip pays it off and moves on', !sK.debt && sK.turn.pid !== KA && !sK.players[KA].bankrupt);

  // Board themes: names and colours change, prices and rules do not.
  const { THEMES } = require('../games/data/monopoly-themes');
  const SETS = ['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue'];
  THEMES.forEach((t) => {
    const okNames = t.names.length === 40 && t.names.every((n) => typeof n === 'string' && n.trim() && n.indexOf('—') < 0);
    const okPal = SETS.every((k) => /^#[0-9a-f]{6}$/i.test(t.palette[k] || ''));
    check('theme ' + t.id + ': 40 names and a colour for every set', okNames && okPal);
    const own = mod.BOARD.filter((sp) => sp.type === 'property' || sp.type === 'station' || sp.type === 'utility' || sp.type === 'tax').map((sp) => t.names[mod.BOARD.indexOf(sp)]);
    check('theme ' + t.id + ': every street, railroad, utility and tax has its own name', new Set(own).size === own.length);
  });
  check('themes: the setting lists every theme', mod.settings.find((x) => x.key === 'theme').options.length === THEMES.length);
  const golf = Object.assign({}, settings, { theme: 'golf' });
  const ctxG = (actor) => Object.assign(ctx(actor), { settings: golf });
  const sg = mod.setup(ctxG(null));
  const vg = mod.view(sg, { id: 'tv', isScreen: true }, ctxG(null));
  check('theme: the view has the themed names', vg.board[39].name === 'Augusta National' && vg.board[5].name === 'Front Nine Cart');
  check('theme: the view has the palette and labels', vg.theme.id === 'golf' && vg.theme.palette.green && vg.theme.decks.chance === 'Mulligan' && vg.theme.stationWord === 'carts');
  check('theme: prices stay classic', vg.board[39].price === 400 && vg.board[1].price === 60);
  const G = sg.turn.pid; sg.players[G].pos = 38; sg.turn.step = 'roll';
  sg.players[G].pos = 1; sg.turn.step = 'buy'; sg.turn.pendingBuy = 1;
  mod.actions.buy(sg, { id: G }, {}, ctxG({ id: G }));
  check('theme: the log uses the themed name', sg.log.some((l) => /Chambers Bay/.test(l.text)) && !sg.log.some((l) => /Mediterranean/.test(l.text)));
  const vc = mod.view(mod.setup(ctx(null)), { id: 'tv', isScreen: true }, ctx(null));
  check('theme: classic is the default', vc.theme.id === 'classic' && vc.board[39].name === 'Boardwalk');
  const bad = mod.setup(Object.assign(ctx(null), { settings: Object.assign({}, settings, { theme: 'nope' }) }));
  check('theme: an unknown theme falls back to classic', bad.theme === 'classic');
  // Card text follows the board, and the money on a card never changes.
  const allCards = mod.CHANCE.concat(mod.CHEST);
  const ids = new Set(allCards.map((c) => c.id));
  check('cards: every card has its own id', ids.size === allCards.length && allCards.every((c) => /^[ck]\d+$/.test(c.id)));
  const nums = (t) => (t.match(/\$\d+|\d+ credits/g) || []).map((x) => x.replace(/\D/g, '')).join(',');
  let cardBad = [];
  THEMES.forEach((t) => Object.keys(t.cards || {}).forEach((id) => {
    const c = allCards.find((x) => x.id === id);
    if (!c) cardBad.push(t.id + ' ' + id + ' unknown');
    else if (nums(c.text) !== nums(t.cards[id])) cardBad.push(t.id + ' ' + id + ' amount');
    if (/\u2014/.test(t.cards[id])) cardBad.push(t.id + ' ' + id + ' dash');
  }));
  check('cards: themed cards match a real card and keep its amount' + (cardBad.length ? ' (' + cardBad.join('; ') + ')' : ''), !cardBad.length);
  const jailCard = mod.CHANCE.find((c) => c.id === 'c2'), freeCard = mod.CHANCE.find((c) => c.id === 'c10'), rrCard = mod.CHANCE.find((c) => c.id === 'c6');
  const gs = { theme: 'golf' }, ss = { theme: 'starwars' }, cs = { theme: 'classic' }, hs = { theme: 'hawley' };
  check('cards: golf sends you to the Bunker', /Bunker/.test(mod.cardText(gs, jailCard)) && !/Jail/.test(mod.cardText(gs, jailCard)));
  check('cards: golf keeps a Get Out of the Bunker card', /Get Out of the Bunker Free/.test(mod.cardText(gs, freeCard)));
  check('cards: the station card names the board\'s own word', /nearest Cart/.test(mod.cardText(gs, rrCard)) && /nearest Lane/.test(mod.cardText(ss, rrCard)) && /nearest Railroad/.test(mod.cardText(cs, rrCard)));
  check('cards: a board with no card of its own keeps the original', mod.cardText(hs, mod.CHANCE.find((c) => c.id === 'c7')) === mod.CHANCE.find((c) => c.id === 'c7').text);
  check('cards: classic text is unchanged', mod.cardText(cs, jailCard) === jailCard.text);
  check('theme: Hawley and Fargo-Moorhead are separate boards', THEMES.some((t) => t.id === 'hawley') && THEMES.some((t) => t.id === 'fm') && !THEMES.find((t) => t.id === 'fm').names.some((n) => /Hawley/.test(n)));
  const golfy = /golf|country club|oxbow|rose creek|village green|links\b|fairway/i;
  const tooGolf = THEMES.filter((t) => t.id !== 'golf' && t.names.filter((n) => n && golfy.test(n)).length > 1).map((t) => t.id);
  check('theme: only the golf board is full of golf courses (others keep one at most)' + (tooGolf.length ? ' (' + tooGolf.join(', ') + ')' : ''), !tooGolf.length);
  ['lotr', 'starwars', 'parks', 'potter'].forEach((id) => check('theme: ' + id + ' is on the list', THEMES.some((t) => t.id === id)));
  // Board tokens setting is gone: everyone moves their own token on every board.
  const sp0 = mod.setup(Object.assign(ctx(null), { settings: Object.assign({}, settings, { theme: 'golf', pieces: true }) }));
  const vp0 = mod.view(sp0, { id: 'tv', isScreen: true }, ctx(null));
  check('tokens: no board-token setting, players keep their own token', !mod.settings.some((x) => x.key === 'pieces') && vp0.players.every((p) => !p.piece && p.emoji));
  // Motion can change mid-game from the host or TV, not from a player.
  const mset = Object.assign({}, settings, { motion: 'full' });
  const sm = mod.setup(Object.assign(ctx(null), { settings: mset }));
  const pm = Object.keys(sm.players)[0];
  let pOk = true; try { mod.actions.setMotion(sm, { id: pm, isController: false }, { motion: 'off' }, ctx({ id: pm })); } catch (e) { pOk = false; }
  const playerBlocked = sm.motion === 'full';
  mod.actions.setMotion(sm, { id: 'tv', isController: true }, { motion: 'quick' }, Object.assign(ctx({ id: 'tv' }), { settings: mset }));
  const vm = mod.view(sm, { id: 'tv', isScreen: true }, ctx(null));
  let badM = false; try { mod.actions.setMotion(sm, { id: 'tv', isController: true }, { motion: 'warp' }, ctx({ id: 'tv' })); } catch (e) { badM = !!e.isGameError; }
  check('motion: host changes it mid-game, players cannot', pOk && playerBlocked && vm.motion === 'quick' && mset.motion === 'quick' && badM && sm.motion === 'quick');
}

// Copy rule: no em dashes in any Monopoly text.
const fs = require('fs'), path = require('path');
// A hotel is one log line, with its cost.
{
  const players = ['a', 'b'].map((id, i) => ({ id, name: 'P' + i, color: '#fff', emoji: '😎', connected: true }));
  const settings = {}; mod.settings.forEach((x) => { settings[x.key] = x.default; });
  const cx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
  const st = mod.setup(cx(null)); const P = st.turn.pid;
  st.owner[1] = P; st.owner[3] = P; st.houses[1] = 4; st.houses[3] = 4;
  const before = st.log.length;
  mod.actions.build(st, { id: P }, { space: 1 }, cx({ id: P }));
  const added = st.log.slice(before - st.log.length).map((e) => e.text);
  check('hotel: one log line with the cost', st.houses[1] === 5 && added.length === 1 && /HOTEL/.test(added[0]) && /\$50/.test(added[0]), JSON.stringify(added));
}

// Test-page bots wait for the TV to finish the dice and the walk before their next move.
{
  const players = ['a', 'b', 'c'].map((id, i) => ({ id, name: 'P' + i, color: '#fff', emoji: '😎', connected: true, bot: true }));
  const settings = {}; mod.settings.forEach((x) => { settings[x.key] = x.default; });
  const mk = (speed) => (actor) => ({ mode: 'tv', test: true, botSpeed: speed, settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
  const st = mod.setup(mk(0)(null)); const P = st.turn.pid;
  mod.actions.roll(st, { id: P, isBot: true }, {}, mk(0)({ id: P }));
  const moved = st.lastMove && st.lastMove.legs.length > 0;
  check('pacing: a watchable-speed bot waits for the walk', moved && mod.bot(st, st.turn.pid, mk(700)({ id: st.turn.pid })) === null);
  check('pacing: a fast test bot does not wait', mod.bot(st, st.turn.pid, mk(40)({ id: st.turn.pid })) !== null);
  st.lastMove.at = Date.now() - 20000;
  check('pacing: once the walk is over the bot moves', mod.bot(st, st.turn.pid, mk(700)({ id: st.turn.pid })) !== null);
  st.lastMove.at = Date.now(); st.motion = 'off';
  check('pacing: Motion off means no wait', mod.bot(st, st.turn.pid, mk(700)({ id: st.turn.pid })) !== null);
}

// Third missed Jail roll while short: the player sells, pays, then walks out as a new move the TV can show.
{
  const players = ['a', 'b'].map((id, i) => ({ id, name: 'P' + i, color: '#fff', emoji: '😎', connected: true, bot: false }));
  const settings = {}; mod.settings.forEach((x) => { settings[x.key] = x.default; });
  const c = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
  const st = mod.setup(c(null)); const P = st.turn.pid; const p = st.players[P];
  p.inJail = true; p.jailTurns = 2; p.money = 20; p.pos = 10; st.owner[39] = P;
  const real = Math.random; const seq = [0.01, 0.2]; Math.random = () => (seq.length ? seq.shift() : real());
  try { mod.actions.roll(st, { id: P }, {}, c({ id: P })); } finally { Math.random = real; }
  check('jail: third miss while short opens the debt step', st.turn.step === 'debt' && p.inJail);
  const seq0 = st.lastMove.seq;
  mod.actions.mortgage(st, { id: P }, { space: 39 }, c({ id: P }));
  mod.actions.payDebt(st, { id: P }, {}, c({ id: P }));
  check('jail: after paying, a fresh move walks out of Jail', !p.inJail && p.pos === 13 && st.lastMove.seq === seq0 + 1 && st.lastMove.legs.length === 1 && st.lastMove.legs[0].from === 10, JSON.stringify(st.lastMove));
  st.turn.step = 'end'; st.turn.pendingBuy = 13;
  check('view: no buy offer outside the buy step', mod.view(st, { id: P }, c({ id: P })).pendingBuy === null);
}

// Bank out of houses with every set short of hotels: a bot moves a house to its best set instead of
// waiting forever (two rich bots used to circle the board past 40,000 moves).
{
  const players = ['a', 'b'].map((id, i) => ({ id, name: 'P' + i, color: '#fff', emoji: '😎', connected: true, bot: true }));
  const settings = {}; mod.settings.forEach((x) => { settings[x.key] = x.default; }); settings.houseLimit = true;
  const c = (actor) => ({ mode: 'tv', test: true, settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
  const st = mod.setup(c(null)); const P = st.turn.pid; const Q = players.find((x) => x.id !== P).id;
  st.houseLimit = true; st.turn.step = 'end'; st.players[P].money = 100000; st.lastMove = null;
  [1, 3, 21, 23, 24].forEach((i) => { st.owner[i] = P; });
  [6, 8, 9, 11, 13, 14, 37, 39].forEach((i) => { st.owner[i] = Q; });
  Object.assign(st.houses, { 1: 2, 3: 3, 21: 3, 23: 4, 24: 4, 6: 2, 8: 2, 9: 2, 11: 2, 13: 2, 14: 2, 37: 2, 39: 2 });
  const m1 = mod.bot(st, P, c({ id: P }));
  check('shortage: bot sells a house from its weaker set', m1 && m1.type === 'sellHouse' && m1.space === 3, JSON.stringify(m1));
  mod.actions.sellHouse(st, { id: P }, m1, c({ id: P }));
  const m2 = mod.bot(st, P, c({ id: P }));
  check('shortage: then builds on its best set', m2 && m2.type === 'build' && m2.space === 21, JSON.stringify(m2));
}

const src = ['games/monopoly.js', 'public/games/monopoly.js', 'games/data/monopoly-themes.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
check('no em dashes in Monopoly copy', src.indexOf('—') < 0);

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
