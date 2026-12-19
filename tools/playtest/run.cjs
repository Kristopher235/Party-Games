'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdir, mkdtemp, writeFile } = require('node:fs/promises');
const http = require('node:http');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const repo = path.resolve(__dirname, '../..');
const phoneSizes = [{ width: 320, height: 568 }, { width: 390, height: 844 }];
const names = ['Avery', 'Blake', 'Casey', 'Devon', 'Emery', 'Finley', 'Gray', 'Haley'];
const loopback = '::1';

function options(args) {
  const result = { game: 'codenames', tvWidth: 1280, out: '' };
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i], value = args[i + 1];
    if (!value || value.startsWith('--')) throw new Error('Missing value for ' + key);
    if (key === '--game' && /^[a-z0-9-]+$/.test(value)) result.game = value;
    else if (key === '--tv-width' && ['1280', '1920'].includes(value)) result.tvWidth = Number(value);
    else if (key === '--out') result.out = path.resolve(value);
    else throw new Error('Unsupported argument: ' + key + ' ' + value);
  }
  return result;
}

// Import the app without running its public listener; bind the test server to
// IPv6 loopback only. Unlike localhost/127.0.0.1, this Host header does not
// invoke the app's LAN-address discovery (unavailable in some sandboxes).
const startLocal = `
  const { server } = require('./server.js');
  server.listen(0, '${loopback}', () => {
    process.send(server.address().port, () => process.disconnect());
  });
`;

function boundPort(child) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error('Local game server did not announce its bound port.')), 10000);
    const onPort = (port) => Number.isInteger(port) && port > 0 && port <= 65535
      ? finish(null, port) : finish(new Error('Local game server returned an invalid port.'));
    const onExit = (code, signal) => finish(new Error('Local game server exited before startup: ' + (signal || code)));
    function finish(error, port) {
      clearTimeout(timeout);
      child.off('message', onPort);
      child.off('error', finish);
      child.off('exit', onExit);
      if (error) reject(error); else resolve(port);
    }
    child.once('message', onPort);
    child.once('error', finish);
    child.once('exit', onExit);
  });
}

function publishedGames(origin) {
  // Never use the environment-configured global agent or fetch dispatcher for
  // this loopback-only request, even when NODE_USE_ENV_PROXY is enabled.
  const agent = new http.Agent({ keepAlive: false });
  return new Promise((resolve, reject) => {
    const request = http.get(origin + '/api/games', { agent }, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error('Local game list returned HTTP ' + response.statusCode));
        return;
      }
      response.setEncoding('utf8');
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('error', reject);
      response.on('end', () => {
        try { resolve(JSON.parse(body).games); } catch (error) { reject(error); }
      });
    });
    request.setTimeout(5000, () => request.destroy(new Error('Local game list timed out.')));
    request.on('error', reject);
  }).finally(() => agent.destroy());
}

async function show(page, selector) {
  await page.locator(selector).waitFor({ state: 'visible' });
}

async function capture(page, out, name) {
  await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
}

async function noHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    root: document.documentElement.scrollWidth, viewport: window.innerWidth,
  }));
  assert.ok(dimensions.root <= dimensions.viewport + 1, 'Unexpected horizontal overflow: ' + JSON.stringify(dimensions));
}

async function run() {
  const opts = options(process.argv.slice(2));
  const out = opts.out || await mkdtemp(path.join(tmpdir(), 'party-games-playtest-'));
  await mkdir(out, { recursive: true });
  const errors = [];
  let serverLog = '';
  const child = spawn(process.execPath, ['-e', startLocal], {
    cwd: repo, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true,
  });
  child.on('error', (error) => errors.push('server: ' + error.message));
  child.stdout.on('data', (chunk) => { serverLog = (serverLog + chunk).slice(-16000); });
  child.stderr.on('data', (chunk) => { serverLog = (serverLog + chunk).slice(-16000); });
  let browser;
  const state = { browserVersion: null, game: opts.game, tv: [opts.tvWidth, opts.tvWidth * 9 / 16], phoneViewports: phoneSizes, checks: [] };
  try {
    const origin = 'http://[' + loopback + ']:' + await boundPort(child);
    const games = await publishedGames(origin);
    const game = games.find(({ id }) => id === opts.game);
    assert.ok(game, 'Unknown game ' + opts.game + '; use a currently registered internal game ID.');
    const seats = Math.max(2, Number(game.min));
    assert.ok(Number.isInteger(seats) && seats <= names.length && seats <= game.max, 'Game needs a specific room-size scenario.');
    state.seats = seats;
    browser = await chromium.launch({
      ...(process.env.PARTY_PLAYTEST_CHROMIUM ? { executablePath: process.env.PARTY_PLAYTEST_CHROMIUM } : {}),
      args: ['--no-proxy-server'],
    });
    state.browserVersion = browser.version();
    async function pageFor(label, viewport, mobile = false) {
      const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      page.on('pageerror', (error) => errors.push(label + ': ' + error.message));
      return page;
    }
    const tv = await pageFor('TV', { width: state.tv[0], height: state.tv[1] });
    await tv.goto(origin + '/');
    const chosen = tv.locator('.sp-t[data-spot="' + game.id + '"]');
    // Clicking the already focused Spotlight tile immediately starts its game.
    await chosen.waitFor({ state: 'visible' });
    if (await chosen.getAttribute('aria-current') !== 'true') await chosen.click();
    await tv.getByRole('button', { name: 'Play ' + game.name, exact: true }).click();
    await show(tv, '#tvl-code[data-code]');
    const room = await tv.locator('#tvl-code').getAttribute('data-code');
    assert.match(room, /^[A-Z]{4}$/);
    state.checks.push('TV started a real room from the home Spotlight');
    const phones = [];
    for (let i = 0; i < seats; i++) {
      const viewport = phoneSizes[i % phoneSizes.length];
      const phone = await pageFor('Phone ' + viewport.width + ' seat ' + (i + 1), viewport, true);
      phones.push(phone);
      if (i === 0) {
        await phone.goto(origin + '/');
        await phone.locator('#hub-code').fill(room);
        await phone.locator('#hub-join button[type="submit"]').click();
      } else {
        await phone.goto(origin + '/join?room=' + room);
      }
      await phone.locator('#join-name').fill(names[i]);
      await phone.locator('#btn-join').click();
      await show(phone, '#view-lobby #pl-code-top');
      assert.equal(await phone.locator('#pl-code-top').innerText(), room, 'Joined phone is in its TV room');
      await noHorizontalOverflow(phone);
      if (i < 2) await capture(phone, out, 'lobby-phone-' + viewport.width);
    }
    for (const name of names.slice(0, seats)) {
      await tv.locator('#tvl-players').getByText(name, { exact: true }).waitFor();
    }
    await capture(tv, out, 'lobby-tv-' + opts.tvWidth);
    state.checks.push('Separate phone seats joined, using manual entry and the QR URL; every seat rendered on TV');
    const savedSeat = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('pg:player') || 'null'));
    const before = await savedSeat(phones[0]);
    assert.ok(before?.token, 'Joined client stored its private seat token');
    await phones[0].reload();
    await show(phones[0], '#view-lobby #pl-code-top');
    assert.equal(await phones[0].locator('#pl-code-top').innerText(), room);
    const after = await savedSeat(phones[0]);
    assert.ok(after?.token === before.token, 'Reload reused the private seat token');
    assert.equal(await tv.locator('#tvl-players').getByText(names[0], { exact: true }).count(), 1);
    state.checks.push('Reload kept the same room and one copy of the original phone seat');
    await tv.locator('#tvl-start').click();
    await Promise.all([show(tv, '#view-tv-game #tv-game'), ...phones.map((page) => show(page, '#view-phone-game #phone-game'))]);
    await Promise.all([tv, ...phones].map(noHorizontalOverflow));
    await capture(tv, out, 'opening-tv-' + opts.tvWidth);
    for (let i = 0; i < 2; i++) await capture(phones[i], out, 'opening-phone-' + phoneSizes[i].width);
    assert.deepEqual(errors, [], 'Unhandled page or server-process errors');
    state.checks.push('TV and all phones entered the opening phase with no horizontal overflow or uncaught page errors');
    console.log('PASS ' + game.name + ': ' + state.checks.length + ' join/start checks; evidence: ' + out);
  } catch (error) {
    state.error = error.message;
    state.pageErrors = errors;
    console.error('Evidence: ' + out);
    throw error;
  } finally {
    if (browser) await browser.close();
    child.kill();
    await writeFile(path.join(out, 'results.json'), JSON.stringify(state, null, 2) + '\n');
    if (state.error) await writeFile(path.join(out, 'server.log'), serverLog);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
