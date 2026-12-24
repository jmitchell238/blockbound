/**
 * Set the game version everywhere a release has to move together.
 *
 *   node scripts/bump-version.mjs 1.9.087
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { writePreloads } from './preload-modules.mjs';

// Each pattern captures the text around the version so only the number changes.
// The cache prefix is kept as found: the tests build old releases, saved as blockbound-.
export const PLACES = [
  ['js/core/constants.js', /(GAME_VERSION\s*=\s*')[^']+(')/],
  ['sw-bb.js', /(const CACHE = '(?:blockden|blockbound)-)[^']+(')/],
  ['manifest.webmanifest', /("start_url":\s*"\.\/\?v=)[^"]+(")/],
  ['index.html', /(css\/style\.css\?v=)[^"]+(")/],
  ['index.html', /(var BUILD = ')[^']+(')/],
  ['index.html', /(js\/main\.js\?v=)[^"]+(")/],
];

export function bumpVersion(root, version) {
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
    throw new Error(`Version must look like 1.9.087, got "${version}"`);
  }
  const out = new Map();
  for (const [file, re] of PLACES) {
    const text = out.has(file) ? out.get(file) : fs.readFileSync(path.join(root, file), 'utf8');
    if (!re.test(text)) throw new Error(`No version found in ${file} for ${re}`);
    out.set(file, text.replace(re, (_, before, after) => before + version + after));
  }
  // Written only once every place matched, so a failure leaves no half-bump.
  for (const [file, text] of out) fs.writeFileSync(path.join(root, file), text);
  return [...out.keys()];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const files = bumpVersion(root, process.argv[2]);
    writePreloads(root);
    console.log(`Set ${process.argv[2]} in ${files.join(', ')}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
