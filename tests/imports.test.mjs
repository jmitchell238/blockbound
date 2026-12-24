/**
 * Every name a module in js/ imports is one the other module exports: the
 * browser refuses to start the game otherwise. Node's own linker checks it,
 * without running any of the code (`npm run lint` cannot see this).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const self = fileURLToPath(import.meta.url);
if (!vm.SourceTextModule) {
  const again = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', self], { stdio: 'inherit' });
  process.exit(again.status ?? 1);
}

/** What is wrong with the imports of the modules under `dir`, and how many there are. */
async function check(dir) {
  const files = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')).map(f => path.join(dir, f));
  const wrong = [];
  for (const entry of files) {
    // A fresh set each time: a failed link leaves its modules unusable.
    const made = new Map();
    const get = (file) => {
      if (!made.has(file)) made.set(file, new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { identifier: file }));
      return made.get(file);
    };
    try {
      await get(entry).link((name, from) => get(fileURLToPath(new URL(name.split('?')[0], pathToFileURL(from.identifier)))));
    } catch (e) {
      wrong.push(`${path.relative(dir, entry)}: ${e.message}`);
    }
  }
  return { files: files.length, wrong };
}

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

const made = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-imports-'));
fs.writeFileSync(path.join(made, 'a.js'), 'export const here = 1;\n');
fs.writeFileSync(path.join(made, 'b.js'), "import { here, gone } from './a.js';\nthrow new Error('never run');\n");
const bad = await check(made);
fs.rmSync(made, { recursive: true, force: true });
ok(bad.wrong.length === 1 && /gone/.test(bad.wrong[0]), 'a name that is not there is found');

const game = await check(path.resolve(path.dirname(self), '../js'));
ok(game.files > 100 && !game.wrong.length, `${game.files} modules link` + game.wrong.map(w => `\n    ${w}`).join(''));
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
