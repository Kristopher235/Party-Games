// Local authorization and token-resume regression tests. All rooms and players
// are synthetic; do not point this suite at a running production service.
const assert = require('node:assert/strict');
const { io: client } = require('socket.io-client');
process.env.HOLD_MS = '75';
process.env.HOST_PASS_MS = '45';
const { server, io, rooms, GAMES } = require('../server');
const peers = new Set();
let url;

function event(socket, name, matches = () => true) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(name, on);
      reject(new Error('Timed out waiting for ' + name));
    }, 3500);
    function on(payload) {
      if (!matches(payload)) return;
      clearTimeout(timeout);
      socket.off(name, on);
      resolve(payload);
    }
    socket.on(name, on);
  });
}
function request(socket, command, payload, reply, matches) {
  const waiting = event(socket, reply, matches);
  socket.emit(command, payload);
  return waiting;
}
async function connect() {
  const socket = client(url, { forceNew: true, reconnection: false, transports: ['websocket'] });
  peers.add(socket);
  await event(socket, 'connect');
  return socket;
}
const close = (socket) => { socket.close(); peers.delete(socket); };
const makeRoom = (tv, gameId) => request(tv, 'room:create', { role: 'screen', gameId }, 'room:joined');
const join = (phone, code, name) => request(phone, 'room:join', { code, name }, 'room:joined');
const resume = (phone, seat) => request(phone, 'room:resume', { code: seat.code, token: seat.you.token, role: seat.role }, 'room:joined');
const socketFor = (client) => io.sockets.sockets.get(client.id);
function checkBinding(socket, seat) {
  const bound = socketFor(socket);
  assert.deepEqual([...bound.rooms].sort(), [socket.id, seat.code].sort());
  assert.equal(bound.data.code, seat.code);
  assert.equal(bound.data.pid, seat.role === 'player' ? seat.you.id : null);
  assert.equal(bound.data.screenId, seat.role === 'screen' ? seat.you.id : null);
  assert(!bound.data.claim, 'attached socket must not have an outstanding claim');
  const attached = [...rooms.values()].flatMap((r) => [...r.players, ...r.screens]).filter((p) => p.socketId === socket.id);
  assert.deepEqual(attached.map((p) => p.id), [seat.you.id]);
}

async function checkGame(gameId) {
  const tv = await connect();
  const room = await makeRoom(tv, gameId);
  const phones = [];
  try {
    for (let i = 0; i < Math.max(GAMES[gameId].meta.min, gameId === 'colonists' ? 3 : 1); i++) {
      const phone = await connect();
      phones.push({ phone, seat: await join(phone, room.code, 'Tester ' + i) });
    }
    const first = phones[0];
    const shared = event(tv, 'game:view', (d) => d.gameId === gameId);
    const own = event(first.phone, 'game:view', (d) => d.gameId === gameId);
    tv.emit('room:start');
    const [tvReply, phoneReply] = await Promise.all([shared, own]);
    const tvView = tvReply.view;
    const phoneView = phoneReply.view;
    assert(tvView && phoneView, gameId);
    const away = event(tv, 'room:state', (r) => r.players.find((p) => p.id === first.seat.you.id)?.connected === false);
    close(first.phone);
    await away;
    first.phone = await connect();
    const fresh = event(first.phone, 'game:view', (d) => d.gameId === gameId);
    const back = await resume(first.phone, first.seat);
    assert.equal(back.you.id, first.seat.you.id);
    const rejoined = (await fresh).view;
    checkBinding(first.phone, back);
    if (gameId === 'holdem') {
      assert(!tvView.me?.hole, 'TV must never receive a private hand');
      assert.equal(rejoined.me.id, first.seat.you.id);
      assert.equal(rejoined.me.hole.length, 2);
      assert.deepEqual(rejoined.me.hole, phoneView.me.hole);
    }
    console.log('PASS token resume yields fresh authorized view: ' + gameId);
  } finally {
    await request(tv, 'room:leave', {}, 'room:left');
    close(tv);
    phones.forEach(({ phone }) => close(phone));
  }
}

async function checkMembership() {
  const a = await connect(), b = await connect(), moving = await connect(), previous = await connect();
  const ra = await makeRoom(a, 'monopoly'), rb = await makeRoom(b, 'monopoly');
  const alpha = await join(moving, ra.code, 'Alex');
  const beta = await join(previous, rb.code, 'Riley');
  checkBinding(moving, alpha);
  close(previous);
  const moved = await resume(moving, beta);
  checkBinding(moving, moved);
  assert.equal(moved.you.id, beta.you.id);
  assert.equal(rooms.get(ra.code).players.find((p) => p.id === alpha.you.id)?.connected ?? false, false);
  const left = request(moving, 'room:leave', {}, 'room:left');
  await left;
  assert.deepEqual([...socketFor(moving).rooms], [moving.id]);
  assert.equal(socketFor(moving).data.code, null);
  console.log('PASS a legitimate room switch and exit leave exactly one or zero room subscriptions');

  const tv = await connect(), player = await connect();
  const room = await makeRoom(tv, 'monopoly');
  const seat = await join(player, room.code, 'Temp');
  const expired = event(tv, 'room:state', (s) => s.players.every((p) => p.id !== seat.you.id));
  close(player);
  await expired;
  const back = await connect();
  await request(back, 'room:resume', { code: room.code, token: seat.you.token, role: 'player' }, 'room:resumeFailed');
  assert.deepEqual([...socketFor(back).rooms], [back.id]);
  assert(!socketFor(back).data.code);
  close(back);
  console.log('PASS expired lobby seat cannot restore a subscription');
}

async function checkClaimTransition() {
  const tv = await connect(), other = await connect(), phone = await connect(), buddy = await connect();
  const room = await makeRoom(tv, 'holdem'), newRoom = await makeRoom(other, 'monopoly');
  const awaySeat = await join(phone, room.code, 'Casey');
  await join(buddy, room.code, 'Drew');
  await request(tv, 'room:start', {}, 'game:view');
  const away = event(tv, 'room:state', (s) => s.players.find((p) => p.id === awaySeat.you.id)?.connected === false);
  close(phone);
  await away;
  const claimant = await connect();
  const posted = event(tv, 'room:state', (s) => s.claims.length === 1);
  await request(claimant, 'room:join', { code: room.code, name: 'Casey' }, 'room:claimWait');
  await posted;
  assert.deepEqual([...socketFor(claimant).rooms], [claimant.id]);
  const cleared = event(tv, 'room:state', (s) => s.claims.length === 0);
  const moved = await join(claimant, newRoom.code, 'Casey');
  await cleared;
  checkBinding(claimant, moved);
  assert.equal(rooms.get(room.code).claims.length, 0);
  console.log('PASS joining another room cancels the previous pending claim');
}

async function checkTestHost() {
  const tv = await connect(), phone = await connect();
  const room = await request(tv, 'room:create', { role: 'screen', gameId: 'holdem', test: true }, 'room:joined');
  const r = rooms.get(room.code);
  const bots = await request(tv, 'room:addBots', { count: 2 }, 'room:state', (x) => x.players.length === 2);
  assert.equal(bots.hostId, null, 'a TV with only test bots has no player host');
  assert.ok(bots.players.every((p) => p.botMade && p.bot && !p.isHost));
  const bot = bots.players[0];
  const hello = await join(phone, room.code, 'Taylor');
  assert.equal(r.hostId, hello.you.id, 'the first real phone hosts even when bots joined earlier');
  const observed = new Promise((resolve) => tv.emit('room:testSeat', { playerId: bot.id }, resolve));
  const botSeat = await observed;
  await request(tv, 'room:testBot', { playerId: bot.id, bot: false }, 'room:state', (x) => x.players.some((p) => p.id === bot.id && !p.bot));
  const observer = await connect();
  await resume(observer, { ...botSeat, role: 'player', you: { token: botSeat.token } });
  tv.emit('room:setHost', { playerId: bot.id });
  const transfer = await request(tv, 'room:testSpeed', { ms: 0 }, 'room:state', (x) => x.test.speed === 0);
  assert.equal(transfer.hostId, hello.you.id, 'an opened manual bot seat cannot steal or receive host');
  await request(tv, 'room:testBot', { playerId: bot.id, bot: true }, 'room:state', (x) => x.players.some((p) => p.id === bot.id && p.bot));
  await request(phone, 'room:start', {}, 'game:view');
  assert.equal(r.hostId, hello.you.id);
  await request(phone, 'room:restart', {}, 'game:view');
  assert.equal(r.hostId, hello.you.id);
  // Finish a local fixture hand early; exercise the real Play again/rematch event
  // as a human phone, using the same settings, players and host.
  r.state.phase = 'over';
  await request(phone, 'room:rematch', {}, 'game:view', (x) => x.view.phase !== 'over');
  assert.equal(r.hostId, hello.you.id);
  const away = event(tv, 'room:state', (x) => x.players.some((p) => p.id === hello.you.id && !p.connected));
  close(phone);
  await away;
  await new Promise((resolve) => setTimeout(resolve, 105));
  assert.equal(r.hostId, hello.you.id, 'the host timeout does not hand the test room to bots');
  const back = await connect();
  await resume(back, hello);
  const friend = await connect();
  const seat = await join(friend, room.code, 'Drew');
  await request(tv, 'room:setHost', { playerId: seat.you.id }, 'room:state', (x) => x.hostId === seat.you.id);
  await request(friend, 'room:leave', {}, 'room:left');
  assert.equal(r.hostId, hello.you.id, 'explicit transfer and actual departure can still hand off to real phones');
  await request(back, 'room:leave', {}, 'room:left');
  assert.equal(r.hostId, null, 'leaving the screen with only bots never promotes one');
  close(back); close(friend); close(observer); close(tv);
  console.log('PASS test host: bots first; watched/manual bot; start, restart and Play again; timeout/rejoin; human handoff/leave');
}

async function checkNormalHost() {
  const tv = await connect(), first = await connect(), second = await connect();
  const room = await makeRoom(tv, 'holdem');
  const a = await join(first, room.code, 'Alex'), b = await join(second, room.code, 'Blair');
  assert.equal(rooms.get(room.code).hostId, a.you.id);
  await request(tv, 'room:setHost', { playerId: b.you.id }, 'room:state', (x) => x.hostId === b.you.id);
  await request(tv, 'room:start', {}, 'game:view');
  const passed = event(tv, 'room:state', (x) => x.hostId === a.you.id);
  close(second); await passed;
  close(first); close(tv);
  console.log('PASS ordinary rooms still assign, explicitly transfer and time out their host normally');
}

async function main() {
  await new Promise((resolve) => server.listen(0, '::1', resolve));
  url = 'http://[::1]:' + server.address().port;
  assert.equal(Object.keys(GAMES).length, 16, 'update coverage when registered games change');
  for (const gameId of Object.keys(GAMES)) await checkGame(gameId);
  await checkMembership();
  await checkClaimTransition();
  await checkTestHost();
  await checkNormalHost();
  console.log('ALL PASSED');
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  peers.forEach((socket) => close(socket));
  // This suite creates only private, in-memory synthetic rooms.
  for (const room of rooms.values()) {
    Object.values(room.timers).forEach(clearTimeout);
    room.players.forEach((p) => { clearTimeout(p.holdTimer); clearTimeout(p.hostTimer); });
    (room.claims || []).forEach((c) => clearTimeout(c.timer));
  }
  io.close(() => process.exit(process.exitCode || 0));
});
