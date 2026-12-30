# Oceans in New Worlds: Implementation Plan

> **For agentic workers:** work task by task, tests first. One agent at a time; do not commit (the lead reviews and releases).

**Goal:** every newly made world has a sea to sail across and dive into.
**Architecture:** `js/world/ocean.js` is pure and owns the shape. `planLand` lays the sea before lakes and
features, so the fill, beaches and light work as for lakes; after caves and villages the same file puts in
islands' plants, the wreck and chests.
**Tech Stack:** plain ES modules, Node tests, playwright-core.
**Spec:** `docs/superpowers/specs/2026-12-29-oceans-design.md`

## Global Constraints
- Counts, sizes and distances exactly as in the spec, as named constants.
- Its own random stream (`makeRng(seed ^ constant)`); same seed, same world.
- Ground changes at most one row a column, all the way round, seam included.
- No water with air beside or under it. No bamboo region, village, mountain, valley, lake, cave mouth, cavern or tunnel in a sea or its beaches.
- The start stays as it is: dry, gentle, trees.
- Existing saves load unchanged. World making at most 15% slower.
- Plain words, short comments that say why.

## Review Focus
1. Digging into the bed or the beach: water flows in, no cave drains the sea.
2. A sea across the world seam, and on every world size, always present.
3. Boat: launched from the beach, sails to the islands and beaches on both shores.
4. Diving to the bed and back with touch and keys: never stuck, can reach and open the chests.
5. Monsters do not gather in the dim water; the map and minimap show the sea.

### Task 1: The shape, and a sea in every new world
**Files:** create `js/world/ocean.js`, `tests/ocean.test.mjs`; modify `js/world/land.js`, `js/world/underground.js`, `js/world/index.js`, `js/world/villages.js` only if needed; `sw-bb.js` ASSETS and the preload list (`scripts/preload-modules.mjs`); `docs/ARCHITECTURE.md`.
**Produces:**
- `planOceans(w, rng, blocked: (x) => boolean) -> [{ x, half, top, deep, islands: [{ x, half }] }]`
- `oceanBed(o, d) -> row` : last open row (as `surface`) at `d` columns from its middle; above `o.top` on an island.
- `inOcean(world, x, pad = 0) -> boolean`, from `world.land.oceans`.
- `world.land.oceans`, and `land.water[x] = top` in its wet columns.
- [ ] Failing tests on [1024,1],[1024,9001],[4096,777],[4096,5],[4096,42],[8192,3],[16384,99]: counts; width (Tour 130-170, else 270-330); deepest 30-40; nearest shore in range; islands stand above water; ground rule; no leaks; nothing forbidden inside; solid for 9 rows under the bed; same seed twice gives the same tiles.
- [ ] Implement. Existing `tests/land.test.mjs` may be changed only where it measures the lowest ground (`low < 70`): leave sea columns out of that number.

### Task 2: Light, wreck, chests, islands, fish
**Files:** modify `js/world/ocean.js`, `js/world/index.js` (light), `js/world/treasure.js` or `ocean.js` for chests, `js/entities/fish.js`; test `tests/oceanlife.test.mjs`.
**Produces:** `furnishOceans(world)`, called after `placeTreasure`; `WATER_GLOW = 5` in `core/constants.js`, the level water light never falls under when the sky is over it, the same in `recomputeSkyLight`, `fillSkyColumn` and the flood.
- [ ] Failing tests: open sea bed light is 5 or more by day, caves and lakes 5 deep are as before; one wreck a sea, on the bed, watertight cells (no air), a chest in it with loot, reachable by a 0.6 x 1.55 body from open water; loose chests as in the spec, in `meta.chests` and `meta.treasure`; each island has a palm-free plant or tree and room to stand; fish cap 14 where the water is 8 or more deep, 6 elsewhere.

### Task 3: Playing it (browser)
**Files:** `tests/ocean-play.test.mjs`, in the style of `tests/play.test.mjs`.
- [ ] Launch from a beach, sail to an island and to the far shore; dive to the wreck, open the chest, swim up and walk out; with touch and with keys. Pictures of beach, open sea, island, wreck and big map saved to a folder given by an environment variable for the lead to look at.
- [ ] Frame time over the sea no worse than over land by more than 20%.
