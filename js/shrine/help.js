/**
 * The help light. Pure: after a long while in one room it offers help, one step
 * plainer with each tap, and last shows what to do (the room's `show` list).
 */
import { isOn, sproutById, crystalById, sproutPoint } from './engine.js';

/** Seconds of play in one room before the light appears. */
export const HELP_AFTER = 240;
/** How long its words, and what it shows, stay up. */
export const SAY_SECS = 10;
export const AT_THE_DOOR = 'Now go to the door.';

export const makeHelp = () => ({ ready: false, step: 0, at: 0, t: 0 });

/** Has this step of `show` been done? */
export function stepDone(engine, player, step) {
  const { room } = engine;
  if (step.log != null) return engine.blocks.some(b => b.x === room.x0 + step.log);
  if (step.stand) {
    return !!player.onGround && Math.abs(player.x - (room.x0 + step.stand[0] + 0.5)) < 0.6
      && Math.abs(player.y - (room.y0 + step.stand[1] + 1)) < 0.6;
  }
  if (step.part === 'staff') return engine.staff;
  if (crystalById(engine, step.part)) {
    return engine.lit.includes(step.part) && (step.turn == null || engine.turn[step.part] === step.turn);
  }
  return isOn(engine, step.part) !== !!step.off;
}

/** Past every step done so far. It never goes back until the room starts again. */
export function follow(help, engine, player) {
  const { show } = engine.room;
  const done = (i) => i < show.length && stepDone(engine, player, show[i]);
  // A walk whose purpose is already served is not asked for.
  while (done(help.at) || (show[help.at]?.stand && done(help.at + 1))) help.at++;
}

/** The next tap's help: 1, 2, then 3 for good. */
export function ask(help) {
  if (!help.ready) return false;
  help.step = Math.min(3, help.step + 1);
  help.t = SAY_SECS;
  return true;
}

/** What it is saying now, or '' when quiet. */
export function words(help, room) {
  if (!(help.t > 0) || !help.step) return '';
  if (help.step < 3) return room.hints[help.step - 1] || '';
  if (help.at >= room.show.length) return AT_THE_DOOR;
  return help.at ? room.show[help.at].say : room.hints[2] || '';
}

/**
 * Where the third help points: { ring: {x, y} } on a thing to tap, or
 * { spot: {x, y} } the feet of a place to go to.
 */
export function pointAt(help, engine) {
  const { room } = engine;
  const step = room.show[help.at];
  if (!step) return { spot: { x: room.exit.x + 0.5, y: room.exit.y + 1 } };
  if (step.stand) return { spot: { x: room.x0 + step.stand[0] + 0.5, y: room.y0 + step.stand[1] + 1 } };
  if (step.part === 'staff') return { spot: { x: engine.pedestal.x + 0.5, y: engine.pedestal.y + 1 } };
  const c = crystalById(engine, step.part);
  if (c) return { ring: { x: c.x + 0.5, y: c.y + 0.5 } };
  return { ring: sproutPoint(sproutById(engine, step.part)) };
}
