/**
 * The game played at random, by fingers, mouse and keys, from fixed seeds:
 * no error, nothing left pressed, nothing lost or broken, always a way out.
 *
 *   node tests/monkey.test.mjs                        the fixed seeds
 *   node tests/monkey.test.mjs 4711 12                these seeds (to replay)
 *   node tests/monkey.test.mjs --from=100 --runs=50   a long hunt
 *   --actions=N  per seed      --trace  every action as it is played
 */
import { monkeyHouse, report } from './lib/monkey.mjs';

const args = process.argv.slice(2);
const flag = (name, or) => {
  const a = args.find(a => a.startsWith(`--${name}=`));
  return a ? Number(a.split('=')[1]) : or;
};
const named = args.filter(a => /^\d+$/.test(a)).map(Number);
const hunting = named.length || flag('runs', 0);

const FIXED = [1, 2, 3, 5, 6, 8, 11, 1331, 3302];
const seeds = named.length ? named
  : flag('runs', 0) ? Array.from({ length: flag('runs') }, (_, i) => flag('from', 100) + i)
    : FIXED;
const actions = flag('actions', hunting ? 300 : 75);

const house = await monkeyHouse();
let failed = 0;
let done = 0;
const totals = {};
const began = performance.now();
for (const seed of seeds) {
  const r = await house.play(seed, actions, { trace: args.includes('--trace') });
  done += r.done;
  for (const [k, v] of Object.entries(r.counts)) totals[k] = (totals[k] || 0) + v;
  if (r.failure) {
    failed++;
    console.error('  ✗ ' + report(r));
  } else console.log(`  ✓ seed ${seed}: ${r.done} actions, all well`);
  // A hunt is stopped between seeds, so it can be run in pieces.
  if (flag('seconds', 0) && performance.now() - began > flag('seconds') * 1000) {
    console.log(`  stopped after seed ${seed} for time`);
    break;
  }
}
await house.close();
console.log(`${done} actions`, hunting ? JSON.stringify(totals) : '');
console.log(failed ? `\n${failed} monkey checks failed` : '\nAll monkey tests passed');
process.exit(failed ? 1 : 0);
