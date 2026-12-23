import { spawnBurst } from '../particles/particles.js';
import { unlockMilestone } from '../interact/milestones.js';
import { wrapX } from '../world/index.js';

/** By biome id: forest, desert, snow, plains, meadow, autumn, bamboo. */
const PRECIP = ['rain', 'none', 'snow', 'rain', 'rain', 'rain', 'rain'];
/** Intensity change per second, both ways, so a biome border never pops. */
const EASE = 0.3;
/** Faint enough that swapping rain for snow or nothing goes unseen. */
const FAINT = 0.05;

export function updateWeather(s, dt) {
  const { player, ui, world, stats } = s;
  const dayAmt = Math.sin(s.timeOfDay * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  const rainWave = Math.sin(s.timeOfDay * Math.PI * 4 + (s.seed || 0) * 0.001);
  // ui.precip is what is falling, which lags the biome: across a border the old
  // kind fades out before the new one starts.
  const here = PRECIP[world.biome[wrapX(Math.floor(player.x))]] || 'rain';
  if (!ui.precip || ui.weather <= FAINT) ui.precip = here;
  let target = ui.precip === here && here !== 'none' && dayAmt > 0.2 && rainWave > 0.55
    ? Math.min(1, (rainWave - 0.55) * 3) : 0;
  let step = dt * EASE;
  // Chosen by a cheat or the debug menu: there at once.
  const set = (s.dbg && s.dbg.weather) || s.weatherSet;
  if (set) {
    if (set.kind !== 'clear') ui.precip = set.kind;
    target = set.strength;
    step = 1;
  }
  ui.weather += Math.max(-step, Math.min(step, target - ui.weather));
  // Blue splashes are rain; snow is left to the renderer.
  if (ui.precip === 'rain' && ui.weather > 0.3 && Math.random() < dt * 20) {
    spawnBurst(s.particles, player.x + (Math.random() - 0.5) * 8, player.y - 4 - Math.random() * 6, '#8ec8ff', 1);
  }

  const isNight = dayAmt < 0.35;
  if (ui.wasNight && !isNight) unlockMilestone(world.meta, stats, ui, 'survived_night');
  ui.wasNight = isNight;
}
