/**
 * Run every tests/*.mjs as its own process (tests/lib holds shared helpers). `--unit` leaves out the browser test.
 * Test file names may be given to run only those.
 */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const self = path.basename(fileURLToPath(import.meta.url));
const unitOnly = process.argv.includes('--unit');
// `--jobs=2` runs fewer at once, for a computer busy with other work.
const LIMIT = Number((process.argv.find(a => a.startsWith('--jobs=')) || '').slice(7)) || 4;
const TIMEOUT_MS = 240000;

const named = process.argv.slice(2).filter(a => !a.startsWith('--')).map(a => path.basename(a));
const isNamed = (f, n) => f === n || f === `${n}.mjs` || f === `${n}.test.mjs`;
const queue = fs.readdirSync(dir)
  .filter(f => f.endsWith('.mjs') && f !== self && !(unitOnly && f === 'browser.test.mjs'))
  .filter(f => !named.length || named.some(n => isNamed(f, n)))
  .sort();
if (named.some(n => !queue.some(f => isNamed(f, n)))) {
  console.log(`No such test file among: ${named.join(', ')}`);
  process.exit(1);
}
const total = queue.length;
const failures = [];

function run(file) {
  return new Promise(resolve => {
    const started = Date.now();
    const chunks = [];
    // scripts/coverage.mjs asks for each test's coverage in a folder of its own.
    const v8 = process.env.BB_V8_DIR;
    const env = v8 ? { ...process.env, NODE_V8_COVERAGE: path.join(v8, file) } : process.env;
    const child = spawn(process.execPath, [path.join(dir, file)], { cwd: path.join(dir, '..'), env });
    const timer = setTimeout(() => {
      chunks.push(Buffer.from(`\nKilled after ${TIMEOUT_MS / 1000} s\n`));
      child.kill();
    }, TIMEOUT_MS);
    child.stdout.on('data', d => chunks.push(d));
    child.stderr.on('data', d => chunks.push(d));
    child.on('close', code => {
      clearTimeout(timer);
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      if (code !== 0) {
        failures.push(file);
        console.log(`\n----- ${file} -----\n${Buffer.concat(chunks).toString()}`);
      }
      console.log(`${code === 0 ? 'PASS' : 'FAIL'}  ${file}  (${secs} s)`);
      resolve();
    });
  });
}

async function worker() {
  while (queue.length) await run(queue.shift());
}
await Promise.all(Array.from({ length: LIMIT }, worker));

console.log(failures.length
  ? `\n${failures.length} of ${total} test files failed: ${failures.join(', ')}`
  : `\nAll ${total} test files passed`);
process.exit(failures.length ? 1 : 0);
