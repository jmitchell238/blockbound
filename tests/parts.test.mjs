/** The parts the online test run is split into hold every test file once, and a bad part is an error. */
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const all = fileURLToPath(new URL('./all.mjs', import.meta.url));
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
const run = (...args) => spawnSync(process.execPath, [all, '--list', ...args], { encoding: 'utf8' });
const list = (...args) => run(...args).stdout.split(/\r?\n/).filter(Boolean);

const every = list();
ok(every.length > 50 && every.includes('run.mjs') && every.includes('parts.test.mjs'), `${every.length} test files`);
for (const n of [1, 2, 3, 4, 7]) {
  const parts = Array.from({ length: n }, (_, i) => list(`--part=${i + 1}/${n}`));
  ok(parts.flat().sort().join() === [...every].sort().join() && parts.every(p => p.length),
    `${n} parts: every file exactly once (${parts.map(p => p.length).join(', ')})`);
}
const named = [1, 2].flatMap(i => list('camera', 'run', 'controls', `--part=${i}/2`)).sort();
ok(named.join() === 'camera.test.mjs,controls.test.mjs,run.mjs', 'named files are split too');
for (const bad of ['0/3', '4/3', '1/0', 'a/3', '1', '', '1/3/2', '1.5/3', '-1/3']) {
  const r = run(`--part=${bad}`);
  ok(r.status !== 0 && !r.stdout.includes('.mjs'), `--part=${bad} is refused`);
}
ok(run('--part').status !== 0 && run('--prat=1/3').status !== 0, 'and so is a misspelt option');
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
