# Oceans: design (bb-836)

Approved by James, 2026-12-29. Released in two steps: new worlds, then current worlds.

**Why:** somewhere big to sail across and dive into. **For:** the kids, on iPads.

## What is there
- A sea about 300 columns across, 30 to 40 deep at its deepest, with sandy beaches that slope gently.
- 2 or 3 small islands (1 on Tour), sand with a little green on top.
- On the bed: one sunken ship with a chest, and 3 loose chests (1 on Tour).
- The fish there are now, more of them in deep water.
- Count: Tour 1 (about 150 across), Standard 1, Vast 2, Epic 4.
- The nearest shore is 300 to 500 columns from the start (Tour: as near as 120).

## Rules
- The bed can be walked: one row a column at the most, as all land. The first 12 columns of a beach fall one row in two.
- Solid ground under the bed: no cavern, tunnel or cave mouth under a sea, small caves at least 10 rows down.
- Water light fades with depth but never under a dim level, so the bed can be seen. (Our call.)
- No breath limit, no drowning, no sea monsters.
- Old saves hold every block, so none changes in step one.

## Current worlds (step two, its own plan)
Same shape cut into undiscovered land when the world is opened, once, keeping the margins in
`js/world/additions.js`, after a copy of the world is kept. Smaller when room is short, down to
120 across; none when that does not fit. Tried on copies of the kids' own backups first.

## Approaches
1. **Picked:** one sea shape used two ways: planned with the land in new worlds, cut in to old ones.
2. Cut it in to both: simpler, but coasts look less natural.
3. Make undiscovered land again from the seed: mismatched edges beside what was built.

## Game rules (GAME_PRINCIPLES.md)
19 and 20 apply: shallow water teaches before the deep, and nothing there hurts. Pickup, combat
and dash rules do not apply: nothing of that kind is added.
