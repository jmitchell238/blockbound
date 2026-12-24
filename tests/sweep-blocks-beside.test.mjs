/**
 * Every block he can carry, once it is down: everything round it dug away, then
 * flooded. It stays whole or comes off whole, one for one.
 */
import { finish } from './lib/gamePage.mjs';
import { beside } from './lib/sweepBeside.mjs';

await beside(0);
finish('block neighbour sweep');
