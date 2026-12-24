/**
 * Which parts of js/ does no test ever run?
 *
 *   node scripts/coverage.mjs                      every test
 *   node scripts/coverage.mjs walls.test.mjs ...   only these
 *   --part=i/n   only that part of the tests (tests/all.mjs); writes part-i.json,
 *                a small summary of what ran, and no report
 *   --merge=DIR  no tests: join the part-*.json under DIR, report, and fail if
 *                below the floor in scripts/coverage-floor.json
 *   --write-floor  with --merge: record each file's figures there, so that a
 *                later failure can name the files that lost coverage
 *   --jobs=4   tests at once (4 at most)
 *   --out=DIR  where to write, outside the repo (default: the system temp folder)
 *   --keep     keep the raw V8 data
 *   --self-check  only check the merging against a made-up module
 *
 * Node's coverage comes from NODE_V8_COVERAGE, Chrome's from tests/lib/cover.mjs.
 * Something counts as run if any test ran it. A line holds code if a word, name
 * or value starts on it (not only brackets and punctuation).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { createHash } from 'crypto';
import { spawn, spawnSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';

const self = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(self), '..');
const args = process.argv.slice(2);

// Node ships the acorn parser but only shows it to a process that asks.
if (!process.execArgv.includes('--expose-internals')) {
  const again = spawnSync(process.execPath, ['--expose-internals', self, ...args], { stdio: 'inherit' });
  process.exit(again.status ?? 1);
}
const acorn = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');
const FLOOR = path.join(root, 'scripts/coverage-floor.json');

const flag = (name) => (args.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3);

/** Lines that hold code and every function, with the offsets that say whether each ran. */
function inventory(source) {
  const tokens = [];
  const ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true, onToken: tokens });
  const starts = [0];
  for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) starts.push(i + 1);

  // Words that sit just outside a function's own range would make its first line look run.
  const skip = new Set(['export', 'default', 'async', 'static']);
  const lines = new Map();
  for (const t of tokens) {
    const word = t.type.keyword || (t.type.label === 'name' ? t.value : '');
    const value = ['name', 'num', 'string', 'regexp', 'template', 'privateId'].includes(t.type.label);
    if ((!word && !value) || skip.has(word) || (t.type.label === 'template' && !t.value)) continue;
    for (let line = t.loc.start.line; line <= t.loc.end.line; line++) {
      if (!lines.has(line)) lines.set(line, []);
      lines.get(line).push(Math.max(t.start, starts[line - 1]));
    }
  }

  const functions = [];
  const label = (node, parent, outer) => {
    if (node.id) return node.id.name;
    const key = parent?.type === 'Property' || parent?.type === 'MethodDefinition' || parent?.type === 'PropertyDefinition' ? parent.key
      : parent?.type === 'VariableDeclarator' ? parent.id
        : parent?.type === 'AssignmentExpression' ? parent.left : null;
    if (key) return source.slice(key.start, key.end);
    if (parent?.type === 'CallExpression') {
      const call = source.slice(parent.callee.start, parent.callee.end).replace(/\s+/g, ' ');
      return `(passed to ${call.length > 40 ? '...' + call.slice(-37) : call})`;
    }
    return outer ? `(inside ${outer})` : '(unnamed)';
  };
  (function walk(node, parent, outer) {
    if (/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type)) {
      const name = label(node, parent, outer);
      functions.push({ name, line: node.loc.start.line, lines: node.loc.end.line - node.loc.start.line + 1, at: node.body.start });
      outer = name.startsWith('(') ? outer : name;
    }
    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child.type === 'string') walk(child, node, outer);
      }
    }
  })(ast, null, '');
  return { lines, functions };
}

/**
 * Add one V8 report of a script to `hit`. Ranges nest and the inner one wins,
 * so they are painted outermost first; only then is it OR-ed with other runs.
 */
function addRun(hit, scratch, functions) {
  const ranges = functions.flatMap(f => f.ranges)
    .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
  if (!ranges.length) return;
  const low = ranges[0].startOffset;
  let high = 0;
  for (const r of ranges) high = Math.max(high, r.endOffset);
  high = Math.min(high, hit.length);
  scratch.fill(0, low, high);
  for (const r of ranges) scratch.fill(r.count > 0 ? 1 : 0, r.startOffset, r.endOffset);
  for (let i = low; i < high; i++) hit[i] |= scratch[i];
}

/** Every *.js under `dir` of `base`, as not yet run. */
function sources(base, dir) {
  const files = new Map();
  for (const name of fs.readdirSync(path.join(base, dir), { recursive: true }).sort()) {
    if (!name.endsWith('.js')) continue;
    const rel = `${dir}/${name.replaceAll('\\', '/')}`;
    const source = fs.readFileSync(path.join(base, rel), 'utf8').replace(/^\uFEFF/, '');
    files.set(rel, { source, hit: new Uint8Array(source.length), scratch: new Uint8Array(source.length), loaded: false });
  }
  return files;
}

/** The repo file behind a file:// or http://127.0.0.1:PORT/js/x.js?v=... address. */
function relative(url, base) {
  if (url.startsWith('file:')) {
    const clean = new URL(url);
    clean.search = clean.hash = '';
    return path.relative(base, fileURLToPath(clean)).replaceAll('\\', '/');
  }
  if (/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) return decodeURIComponent(new URL(url).pathname).slice(1);
  return '';
}

function add(files, scripts, base) {
  for (const script of scripts) {
    const file = files.get(relative(script.url, base));
    if (!file) continue;
    file.loaded = true;
    addRun(file.hit, file.scratch, script.functions);
  }
}

function merge(files, raw, base) {
  if (!fs.existsSync(raw)) return;
  for (const entry of fs.readdirSync(raw, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const text = fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8');
    if (entry.name.endsWith('.json')) {
      // A test killed half way through a write leaves a broken file.
      let report;
      try { report = JSON.parse(text); } catch { continue; }
      add(files, report.result || [], base);
    }
    // The same for a browser test: a broken last line.
    else for (const line of text.split('\n')) if (line.endsWith(']')) add(files, JSON.parse(line), base);
  }
}

function measure(files) {
  const rows = [];
  const never = [];
  for (const [file, { source, hit, loaded }] of files) {
    const { lines, functions } = inventory(source);
    const missed = [...lines].filter(([, at]) => !at.some(i => hit[i])).map(([line]) => line).sort((a, b) => a - b);
    const idle = functions.filter(f => !hit[f.at]);
    for (const { name, line, lines: size } of idle) never.push({ file, line, name, lines: size });
    rows.push({
      file, loaded, lines: lines.size, run: lines.size - missed.length, missed: missed.length,
      functions: functions.length, functionsRun: functions.length - idle.length, missedLines: missed,
    });
  }
  rows.sort((a, b) => b.missed - a.missed || a.file.localeCompare(b.file));
  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  const total = Object.fromEntries(['lines', 'run', 'missed', 'functions', 'functionsRun'].map(k => [k, sum(k)]));
  return { total, files: rows, never: never.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line) };
}

const digest = (source) => createHash('sha1').update(source.replaceAll('\r', '')).digest('hex');

/** What ran, small enough to upload: one compressed flag per character of each file. */
function summarize(files, extra) {
  const ran = {};
  for (const [name, { source, hit, loaded }] of files) {
    // Kept without carriage returns, so an online summary also fits a Windows checkout.
    const bare = hit.filter((_, i) => source[i] !== '\r');
    ran[name] = { digest: digest(source), loaded, hit: zlib.deflateSync(bare).toString('base64') };
  }
  return JSON.stringify({ ...extra, files: ran });
}

/** OR a summary into `files`, which must be the same source it was taken from. */
function addSummary(files, summary) {
  for (const [name, part] of Object.entries(summary.files)) {
    const file = files.get(name);
    if (!file || digest(file.source) !== part.digest) throw new Error(`${name} is not the file this summary measured`);
    const hit = zlib.inflateSync(Buffer.from(part.hit, 'base64'));
    for (let i = 0, j = 0; i < file.source.length; i++) if (file.source[i] !== '\r') file.hit[i] |= hit[j++];
    file.loaded ||= part.loaded;
  }
}

/** Join every part's summary under `dir`; all n parts must be there. */
function joinParts(dir) {
  const summaries = fs.readdirSync(dir, { recursive: true }).filter(f => /^part-\d+\.json$/.test(path.basename(f)))
    .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const count = summaries[0]?.parts || 0;
  const got = summaries.map(s => s.part).sort((a, b) => a - b);
  if (!count || got.join() !== Array.from({ length: count }, (_, i) => i + 1).join()) {
    throw new Error(`need the summaries of all ${count || '?'} parts under ${dir}, found parts: ${got.join(', ') || 'none'}`);
  }
  const files = sources(root, 'js');
  for (const summary of summaries) addSummary(files, summary);
  return { files, failed: summaries.flatMap(s => s.failed) };
}

const share = (run, all) => (all ? 100 * run / all : 100);

/** Why the result is below the floor, as lines to print; empty when it is not. */
function belowFloor(result, floor) {
  const { total } = result;
  const low = [['lines', share(total.run, total.lines)], ['functions', share(total.functionsRun, total.functions)]]
    .filter(([kind, got]) => got < floor[kind]);
  if (!low.length) return [];
  const out = low.map(([kind, got]) => `Coverage is below the floor: ${kind} ${got.toFixed(2)}%, the floor is ${floor[kind]}%.`);
  const now = result.files.map(f => ({ ...f, l: share(f.run, f.lines), fn: share(f.functionsRun, f.functions) }));
  const lost = now.map(f => ({ ...f, was: floor.files?.[f.file] }))
    .filter(f => (f.was ? f.l < f.was[0] - 0.5 || f.fn < f.was[1] - 0.5 : floor.files && Object.keys(floor.files).length && f.missed))
    .sort((a, b) => b.missed - a.missed);
  if (lost.length) {
    out.push('', 'Files that lost coverage (percent of lines and functions run):');
    for (const f of lost) {
      out.push(`  ${f.file}: ${f.was ? `lines ${f.was[0]} -> ${f.l.toFixed(1)}, functions ${f.was[1]} -> ${f.fn.toFixed(1)}`
        : `new, lines ${f.l.toFixed(1)}, functions ${f.fn.toFixed(1)}`} (${f.missed} lines not run)`);
    }
  } else {
    out.push('', 'No figures per file to compare with (see --write-floor). The files with most lines not run:');
    for (const f of now.slice(0, 15)) out.push(`  ${f.file}: ${f.missed} lines not run, ${f.functions - f.functionsRun} functions never run`);
  }
  out.push('', 'The coverage report lists every function never run. Add tests for what changed; the floor is in scripts/coverage-floor.json.');
  return out;
}

/** A made-up module run by two Node processes and a hand-made report, with the answers known. */
function selfCheck() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-cover-check-'));
  const made = [
    'export function pick(x) {',                  // 1 run
    '  if (x) {',                                 // 2 run
    "    return 'yes';",                          // 3 run by the first process only
    '  }',
    "  return 'no';",                             // 5 run by the second only
    '}',
    'export function outer() {',                  // 7 run
    '  const used = () => 1;',                    // 8 run
    '  const spare = () => 2;',                   // 9 `const spare` runs, its arrow never does
    '  if (used() > 5) {',                        // 10 run
    '    return spare;',                          // 11 never
    '  }',
    '  return used;',                             // 13 run
    '}',
    'export async function never(a) {',           // 15 never
    '  return [a].map(b => b);',                  // 16 never
    '}',
    '// not code',
    'export const TABLE = {',                     // 19 run
    '  draw() { return 3; },',                    // 20 `draw` counts as never: the line is all method
    '};',
  ].join('\r\n');
  fs.mkdirSync(path.join(dir, 'js'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(dir, 'js', 'made.js'), made);
  fs.writeFileSync(path.join(dir, 'js', 'unloaded.js'), 'export const a = () => 1;\n');
  for (const [name, x] of [['one', true], ['two', false]]) {
    fs.writeFileSync(path.join(dir, `${name}.mjs`), `import { pick, outer } from './js/made.js?v=1';\npick(${x});\nouter();\n`);
    const ran = spawnSync(process.execPath, [path.join(dir, `${name}.mjs`)], {
      env: { ...process.env, NODE_V8_COVERAGE: path.join(dir, 'raw', name), NODE_OPTIONS: '' },
    });
    if (ran.status !== 0) throw new Error(`self-check run failed: ${ran.stderr}`);
  }
  const files = sources(dir, 'js');
  merge(files, path.join(dir, 'raw'), dir);
  const got = measure(files);
  const of = (name) => got.files.find(f => f.file === `js/${name}.js`);

  // Inner beats outer within one report; another report can only add.
  const hit = new Uint8Array(10);
  const scratch = new Uint8Array(10);
  const range = (startOffset, endOffset, count) => ({ startOffset, endOffset, count });
  addRun(hit, scratch, [{ ranges: [range(0, 10, 1), range(2, 8, 0)] }, { ranges: [range(4, 6, 3)] }]);
  const first = hit.join('');
  addRun(hit, scratch, [{ ranges: [range(1, 9, 1), range(3, 7, 0)] }]);

  const checks = [
    ['nested ranges', first, '1100110011'],
    ['two reports', hit.join(''), '1110110111'],
    ['missed lines', of('made').missedLines.join(), '11,15,16,20'],
    ['code lines', of('made').lines, 14],
    ['functions never run', got.never.filter(f => f.file === 'js/made.js').map(f => `${f.line}:${f.name}`).join(),
      '9:spare,15:never,16:(passed to [a].map),20:draw'],
    ['a file nothing loads', `${of('unloaded').run}/${of('unloaded').lines} ${of('unloaded').loaded}`, '0/1 false'],
  ];
  // Through summaries, as the online parts do it, the answer must be the same.
  const again = sources(dir, 'js');
  for (const name of ['one', 'two']) {
    const half = sources(dir, 'js');
    merge(half, path.join(dir, 'raw', name), dir);
    addSummary(again, JSON.parse(summarize(half)));
  }
  checks.push(['joined summaries', measure(again).files.find(f => f.file === 'js/made.js').missedLines.join(), '11,15,16,20']);
  for (const file of again.values()) {
    file.source = file.source.replaceAll('\r', '');
    file.hit = new Uint8Array(file.source.length);
  }
  for (const name of ['one', 'two']) {
    const half = sources(dir, 'js');
    merge(half, path.join(dir, 'raw', name), dir);
    addSummary(again, JSON.parse(summarize(half)));
  }
  checks.push(['other line endings', measure(again).files.find(f => f.file === 'js/made.js').missedLines.join(), '11,15,16,20']);
  const under = belowFloor(got, { lines: 99, functions: 0, files: { 'js/made.js': [100, 100] } }).join('\n');
  checks.push(['floor names the file', /lines 100 -> 71\.4/.test(under), true]);
  checks.push(['floor met', belowFloor(got, { lines: 0, functions: 0 }).length, 0]);
  fs.rmSync(dir, { recursive: true, force: true });
  const wrong = checks.filter(([, a, b]) => a !== b);
  if (wrong.length) throw new Error('coverage self-check failed:\n' + wrong.map(([n, a, b]) => `  ${n}: got ${a}, want ${b}`).join('\n'));
  console.log(`Self-check of the merging: ${checks.length} checks passed`);
}

function report(result, notes) {
  const pct = (run, all) => (all ? (100 * run / all).toFixed(1) : '100.0') + '%';
  const row = (name, r) => [name.padEnd(40), String(r.lines).padStart(6), String(r.run).padStart(6),
    String(r.missed).padStart(7), pct(r.run, r.lines).padStart(7), `${r.functionsRun}/${r.functions}`.padStart(11)].join(' ');
  return [
    ...notes, '',
    `${'file'.padEnd(40)}  lines    run not run percent   functions`,
    row('TOTAL', result.total),
    ...result.files.map(f => row(f.file + (f.loaded ? '' : ' (never loaded)'), f)),
    '', `Functions never run (${result.never.length}), as file:line name (lines)`,
    ...result.never.map(f => `${f.file}:${f.line} ${f.name} (${f.lines})`),
    '',
  ].join('\n');
}

const part = /^(\d+)\/(\d+)$/.exec(flag('part'))?.slice(1).map(Number);
// A part's run is the test run itself: nothing but the tests may fail it.
if (!part) selfCheck();
if (args.includes('--self-check')) process.exit(0);

const out = path.resolve(flag('out') || path.join(os.tmpdir(), 'blockbound-coverage'));
const inside = path.relative(root, out);
if (!inside.startsWith('..') && !path.isAbsolute(inside)) {
  console.error('--out must be outside the repo');
  process.exit(1);
}
const toMerge = flag('merge');
if (toMerge) {
  const { files, failed } = joinParts(path.resolve(toMerge));
  const result = measure(files);
  const text = report(result, [`Joined from the parts in ${toMerge}.`, failed.length ? `Failed: ${failed.join(', ')}` : 'No test file failed.']);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'coverage.json'), JSON.stringify(result, null, 1));
  fs.writeFileSync(path.join(out, 'coverage.txt'), text);
  const floor = JSON.parse(fs.readFileSync(FLOOR, 'utf8'));
  const { total } = result;
  console.log(`Lines ${share(total.run, total.lines).toFixed(2)}% (floor ${floor.lines}%), functions ${share(total.functionsRun, total.functions).toFixed(2)}% (floor ${floor.functions}%)`);
  console.log(`Full report: ${path.join(out, 'coverage.txt')}`);
  if (args.includes('--write-floor')) {
    floor.files = Object.fromEntries(result.files.map(f => [f.file,
      [+share(f.run, f.lines).toFixed(1), +share(f.functionsRun, f.functions).toFixed(1)]]).sort());
    fs.writeFileSync(FLOOR, JSON.stringify(floor, null, 1).replace(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/g, '[$1, $2]') + '\n');
    console.log(`Figures per file written to ${FLOOR}`);
  }
  const why = belowFloor(result, floor);
  if (why.length) console.error('\n' + why.join('\n'));
  process.exit(why.length ? 1 : 0);
}
const jobs = Math.min(Number(flag('jobs')) || 4, 4);
const tests = args.filter(a => !a.startsWith('--'));
const v8 = path.join(out, 'raw', 'node');
const chrome = path.join(out, 'raw', 'browser');
fs.rmSync(path.join(out, 'raw'), { recursive: true, force: true });
fs.mkdirSync(chrome, { recursive: true });

const started = Date.now();
let log = '';
const status = await new Promise(done => {
  const preload = `--import=${pathToFileURL(path.join(root, 'tests/lib/cover.mjs')).href}`;
  const split = flag('part') ? [`--part=${flag('part')}`] : [];
  const child = spawn(process.execPath, [path.join(root, 'tests/all.mjs'), `--jobs=${jobs}`, ...split, ...tests], {
    cwd: root,
    env: { ...process.env, BB_V8_DIR: v8, BB_COVER: chrome, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} ${preload}`.trim() },
  });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', d => { log += d; process.stdout.write(d); });
  }
  child.on('close', done);
});
const seconds = Math.round((Date.now() - started) / 1000);
fs.writeFileSync(path.join(out, 'tests.log'), log);

if (part) {
  // Trouble here is said, not failed: the job that joins the parts will miss this one.
  try {
    const files = sources(root, 'js');
    merge(files, v8, root);
    merge(files, chrome, root);
    const failed = [...log.matchAll(/^FAIL {2}(\S+)/gm)].map(m => m[1]);
    fs.writeFileSync(path.join(out, `part-${part[0]}.json`), summarize(files, { part: part[0], parts: part[1], seconds, failed }));
    console.log(`\nCoverage of part ${part[0]} of ${part[1]}: ${path.join(out, `part-${part[0]}.json`)}`);
  } catch (e) {
    console.log(`\nCoverage of this part was lost: ${e.stack}`);
  }
  if (!args.includes('--keep')) fs.rmSync(path.join(out, 'raw'), { recursive: true, force: true });
  process.exit(status === 0 ? 0 : 1);
}

const files = sources(root, 'js');
merge(files, v8, root);
merge(files, chrome, root);
const result = measure(files);
const failed = [...log.matchAll(/^FAIL {2}(\S+)/gm)].map(m => m[1]);
const workers = [...files].filter(([, f]) => /new\s+(Shared)?Worker\s*\(/.test(f.source)).map(([name]) => name);
const notes = [
  `Test run: ${seconds} s at ${jobs} at once, ${tests.length ? tests.join(' ') : 'every test'}.`,
  failed.length ? `Failed under coverage (still counted): ${failed.join(', ')}` : 'No test file failed.',
  ...(workers.length ? [`NOT MEASURED: code running inside web workers, started in ${workers.join(', ')}`] : []),
];
fs.writeFileSync(path.join(out, 'coverage.json'), JSON.stringify({ seconds, jobs, tests, failed, ...result }, null, 1));
const text = report(result, notes);
fs.writeFileSync(path.join(out, 'coverage.txt'), text);
if (!args.includes('--keep')) fs.rmSync(path.join(out, 'raw'), { recursive: true, force: true });

console.log('\n' + text.split('\n').slice(0, 30).join('\n'));
console.log(`\nFull report: ${path.join(out, 'coverage.txt')} and coverage.json`);
process.exit(status ? 1 : 0);
