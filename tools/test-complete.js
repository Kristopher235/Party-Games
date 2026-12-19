// Opt-in release gate. Existing quick and routine npm commands stay unchanged.
const { spawnSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const root = path.join(__dirname, '..');
const testDir = path.join(root, 'test');
const suites = [
  'smoke', 'rematch', 'witsbets', 'wits-receipt', 'taboo', 'secret', 'colonists', 'fibbage', 'quiplash',
  'kick', 'seats', 'membership', 'spotlight', 'chameleon', 'codenames', 'holdem', 'cribbage',
  'justone', 'live', 'monopoly', 'president', 'quiznight', 'secret-themes', 'wavelength',
  'werewolf', 'random-board', 'looks', 'music', 'bots',
];

// A newly added top-level test must be added here deliberately, not silently omitted.
const testFiles = readdirSync(testDir, { withFileTypes: true })
  .filter((file) => file.isFile() && file.name.endsWith('.js'))
  .map((file) => file.name.slice(0, -3))
  .sort();
if (JSON.stringify([...suites].sort()) !== JSON.stringify(testFiles)) {
  console.error('Complete test matrix does not match the scripts in test/. Update tools/test-complete.js.');
  console.error('Unlisted:', testFiles.filter((name) => !suites.includes(name)).join(', ') || 'none');
  console.error('Missing:', suites.filter((name) => !testFiles.includes(name)).join(', ') || 'none');
  process.exit(1);
}

const started = performance.now();
const failures = [];
let passed = 0;
for (const name of suites) {
  const start = performance.now();
  console.log('\n=== ' + name + ' ===');
  const result = spawnSync(process.execPath, [path.join(testDir, name + '.js')], {
    cwd: root, stdio: 'inherit',
  });
  const ok = result.status === 0 && !result.error && !result.signal;
  if (ok) passed++;
  else failures.push(name);
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  console.log('[' + (ok ? 'PASS' : 'FAIL') + '] ' + name + ' (' + seconds + 's)' +
    (result.error ? ' ' + result.error.message : result.signal ? ' signal ' + result.signal : ''));
  if (result.signal === 'SIGINT' || result.signal === 'SIGTERM') {
    process.exitCode = 1;
    break;
  }
}
console.log('\nComplete test gate: ' + passed + '/' + suites.length +
  ' suites passed in ' + ((performance.now() - started) / 1000).toFixed(1) + 's.');
if (failures.length) {
  console.error('Failed:', failures.join(', '));
  process.exitCode = 1;
}
