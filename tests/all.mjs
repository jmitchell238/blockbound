/**
 * Run every tests/*.mjs as its own process (tests/lib holds shared helpers). `--unit` leaves out the browser test.
 * Test file names may be given to run only those.
 * `--part=i/n` runs every n-th file of the sorted list starting at the i-th, so
 * the n parts together run each file once (the online run uses this).
 * `--list` only prints the names.
 */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const self = path.basename(fileURLToPath(import.meta.url));
// A misspelt option must not quietly run something else.
const odd = process.argv.slice(2).find(a => a.startsWith('--') && !/^(--unit|--list|--jobs=\d+|--part=.*)$/.test(a));
if (odd) {
  console.log(`Unknown option: ${odd}`);
  process.exit(1);
}
const unitOnly = process.argv.includes('--unit');
// `--jobs=2` runs fewer at once, for a computer busy with other work.
const LIMIT = Number((process.argv.find(a => a.startsWith('--jobs=')) || '').slice(7)) || 4;
// Collecting coverage slows a test, so it is given longer then.
const TIMEOUT_MS = process.env.BB_V8_DIR ? 420000 : 240000;

const named = process.argv.slice(2).filter(a => !a.startsWith('--')).map(a => path.basename(a));
const isNamed = (f, n) => f === n || f === `${n}.mjs` || f === `${n}.test.mjs`;
let queue = fs.readdirSync(dir)
  .filter(f => f.endsWith('.mjs') && f !== self && !(unitOnly && f === 'browser.test.mjs'))
  .filter(f => !named.length || named.some(n => isNamed(f, n)))
  .sort();
if (named.some(n => !queue.some(f => isNamed(f, n)))) {
  console.log(`No such test file among: ${named.join(', ')}`);
  process.exit(1);
}
const part = process.argv.find(a => a.startsWith('--part='));
if (part) {
  const [, i, n] = (/^--part=(\d+)\/(\d+)$/.exec(part) || []).map(Number);
  if (!(i >= 1 && i <= n)) {
    console.log(`Bad part, wanted --part=i/n with i from 1 to n: ${part}`);
    process.exit(1);
  }
  queue = queue.filter((_, k) => k % n === i - 1);
}
if (process.argv.includes('--list')) {
  console.log(queue.join('\n'));
  process.exit(0);
}
const total = queue.length;
const failures = [];

function attempt(file, env) {
  return new Promise(resolve => {
    const started = Date.now();
    const chunks = [];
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
      resolve({ code, secs, output: Buffer.concat(chunks).toString() });
    });
  });
}

async function run(file) {
  // scripts/coverage.mjs asks for each test's coverage in a folder of its own.
  const v8 = process.env.BB_V8_DIR;
  let result = await attempt(file, v8 ? { ...process.env, NODE_V8_COVERAGE: path.join(v8, file) } : process.env);
  // Collecting coverage must not decide whether a test passes: a failure seen
  // while collecting is judged by a second run without it.
  if (v8 && result.code !== 0) {
    console.log(`\n----- ${file}, with coverage -----\n${result.output}`);
    console.log(`AGAIN  ${file}  failed while coverage was collected, running it without`);
    const { BB_V8_DIR, BB_COVER, NODE_V8_COVERAGE, ...plain } = process.env;
    result = await attempt(file, plain);
  }
  const { code, secs, output } = result;
  if (code !== 0) {
    failures.push(file);
    console.log(`\n----- ${file} -----\n${output}`);
  }
  console.log(`${code === 0 ? 'PASS' : 'FAIL'}  ${file}  (${secs} s)`);
}

async function worker() {
  while (queue.length) await run(queue.shift());
}
await Promise.all(Array.from({ length: LIMIT }, worker));

console.log(failures.length
  ? `\n${failures.length} of ${total} test files failed: ${failures.join(', ')}`
  : `\nAll ${total} test files passed`);
process.exit(failures.length ? 1 : 0);
