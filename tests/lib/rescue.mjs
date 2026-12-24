/** What the tests of the rescue guard in index.html share. */
import { device, newWorld, ok, saved, visit, worldKeys } from './offlineSite.mjs';
import { leaveWorld } from './leave.mjs';

export const BOX = '#bbRescue';
/** A device with its own clock, so a test can let seconds go by. */
export async function player(server, good) {
  server.dir = good.dir;
  const phone = await device(null, { clock: true });
  const page = await visit(phone, server);
  await saved(page, server, good.version);
  await newWorld(page);
  await leaveWorld(s => page.click(s));
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  const worlds = await worldKeys(page);
  await page.close();
  return { phone, worlds };
}
/** Open the game after `dir` has shipped, until that release has taken over and failed to start. */
export async function meetBroken(server, phone, dir) {
  server.dir = dir;
  const page = await phone.newPage();
  page.loads = 0;
  page.on('load', () => page.loads++);
  await page.goto(server.url);
  await page.waitForSelector(BOX);
  return page;
}
export const sameWorlds = async (page, worlds) => ok(JSON.stringify(await worldKeys(page)) === JSON.stringify(worlds), 'worlds are untouched');
