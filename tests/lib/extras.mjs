/**
 * The cheat and debug buttons are put away behind Extras (bb-92g8). This brings
 * them out by pressing it, as a player would; nothing if they are out already.
 */
export async function openExtras(page, press, step) {
  await step?.(3);
  await page.waitForSelector('#btnExtras', { state: 'visible' });
  for (let i = 0; i < 5 && await page.$('#btnExtras[aria-expanded="false"]'); i++) {
    // A second press at once is ignored.
    if (i) await page.waitForTimeout(400);
    await press('#btnExtras');
    await step?.(1);
  }
}
