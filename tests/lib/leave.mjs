/**
 * Leaving a world, as a player does: Menu, then Save and leave. `press` is the
 * file's own way of pressing a button by selector.
 */
export async function leaveWorld(press) {
  await press('#btnMenu');
  await press('#btnPauseLeave');
}
