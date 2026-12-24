/**
 * Every block he can carry, once it is down: everything round it dug away, then
 * flooded. It stays whole or comes off whole, one for one. The other half of them.
 */
import { finish } from './lib/gamePage.mjs';
import { beside } from './lib/sweepBeside.mjs';

await beside(1);
finish('block neighbour sweep');
