/**
 * Write the <link rel="modulepreload"> list into index.html, so the browser
 * fetches every module at once instead of finding them one level at a time.
 * Run it after adding, moving or removing an import (the tests say when).
 *
 *   node scripts/preload-modules.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ENTRY = 'js/main.js';
const START = '<!-- modulepreload: written by scripts/preload-modules.mjs -->';
const END = '<!-- /modulepreload -->';

/** Every file the entry module pulls in with a static import, sorted. */
export function moduleList(root) {
  const seen = new Set();
  const todo = [ENTRY];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    // Comments can mention import paths that are not imports.
    const src = fs.readFileSync(path.join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    for (const m of src.matchAll(/^\s*(?:import|export)\b(?:[^'";]*?\bfrom)?\s*['"](\.{1,2}\/[^'"]+)['"]/gm)) {
      todo.push(path.posix.join(path.posix.dirname(file), m[1]));
    }
  }
  // The entry has its own script tag, with the version on it.
  seen.delete(ENTRY);
  return [...seen].sort();
}

export function writePreloads(root) {
  const file = path.join(root, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const a = html.indexOf(START);
  const b = html.indexOf(END);
  if (a < 0 || b < a) throw new Error('No modulepreload markers in index.html');
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const links = moduleList(root).map(f => `  <link rel="modulepreload" href="${f}" />`);
  fs.writeFileSync(file, html.slice(0, a) + [START, ...links, '  ' + END].join(eol) + html.slice(b + END.length));
  return links.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  console.log(`Listed ${writePreloads(root)} modules in index.html`);
}
