# BlockDen — Architecture

A 2D side-view mining and building sandbox inspired by *The Blockheads*, written
as native ES modules with no build step, no bundler, and no runtime
dependencies. Open `index.html` from any static HTTP server and it runs.

> **Audience.** This document is for someone (human or agent) about to change
> the code. It explains where things live, why the seams are where they are, and
> which invariants will bite you if you break them.

**Target platform is an iPad used by a child.** That single fact explains most
of the design: touch-first controls, no keyboard requirement, an aggressive
service-worker update path, defensive rendering that never leaves a blank
screen, and a save format that fights for storage quota.

---

## 1. Ten-second tour

```
index.html          shell: canvas, DOM menus, play-chrome buttons
  └── js/main.js    composition root: DOM wiring, rAF loop, menu screens
        └── js/session/GameController.js   the game: update + render orchestration
              ├── js/world/       tiles, generation, lighting, liquids
              ├── js/player/      movement, collision, mining, placing
              ├── js/entities/    critters, hostiles, dropped items
              ├── js/systems/     camera, survival, weather, nav, autosave
              ├── js/inventory/   hotbar, bag, crafting maths
              ├── js/interact/    doors, chests, beds, stations, milestones
              ├── js/render/      all canvas drawing
              └── js/save/        multi-world library + per-world payloads
```

Roughly 11,000 lines of JavaScript. The two large files are
`js/render/index.js` (~3,000 lines) and `js/session/GameController.js`
(~1,700 lines); everything else is small and focused.

---

## 2. Layering and the dependency rule

The intended dependency direction is one-way:

```
main.js  →  session  →  systems / player / entities / world / inventory / interact  →  content / core
                                              ↓
                                           render
```

- **`core/`** holds engine constants and pure maths (`rng`, `seed`,
  `worldSize`, `difficulty`). It imports almost nothing.
- **`content/`** is the data catalog — blocks, tools, recipes, items,
  milestones. Pure data plus tiny predicates. Adding game content should mostly
  mean editing these files.
- **Domain modules** (`world`, `player`, `inventory`, `entities`, `interact`)
  own rules and state shape. They must not touch the DOM or the canvas.
- **`render/`** reads state and draws. It never mutates game state.
- **`session/GameController.js`** is the orchestrator: it owns the single
  `session` object and calls everything in a fixed order each frame.
- **`main.js`** is the only file that knows about the DOM, and the only file
  that owns the `requestAnimationFrame` loop.

**The rule that matters:** domain and content modules stay free of `document`,
`window`, and `CanvasRenderingContext2D`. This is what lets the tests
import them directly in Node with no browser shim. Breaking it breaks the test
suite's ability to test behaviour at all.

---

## 3. The world model

### Tiles

A world is flat typed arrays of size `WORLD_W × WORLD_H`:

| Array | Type | Meaning |
|---|---|---|
| `tiles` | `Uint16Array` | block id per cell; tables indexed by id are `BLOCK_TABLE_SIZE` long |
| `light` | `Uint8Array` | computed light level per cell |
| `surface` | `Int16Array` | terrain height per column |
| `biome` | `Uint8Array` | 0 forest, 1 desert, 2 snow, 3 plains |

`WORLD_H` is a fixed **128**. `WORLD_W` is *mutable* — chosen per world from
`WORLD_SIZE_PRESETS`:

| Preset | Width | Feel |
|---|---|---|
| Tour | 1,024 | ~3 min lap |
| Standard | 4,096 | ~12 min lap (default) |
| Vast | 8,192 | ~25 min lap |
| Epic | 16,384 | Blockheads 1× |

At Epic that is ~4 MB of tiles (two bytes each). `js/core/worldSize.js` exports `WORLD_W` as a
live binding reassigned by `applyWorldSize()` at generation and load time.

> **Invariant.** Anything that captures `WORLD_W` into a module-level constant
> at import time will be wrong for every world that is not 4,096 wide. Read the
> live binding, or call `getWorldW()`.

### Horizontal wrap

The signature feature: walk far enough and you return to where you started.
Every horizontal coordinate must be normalised through `wrapX()`, and every
horizontal *difference* through `wrapDeltaX()`. Vertical is clamped, not
wrapped — `y = 0` is the sky edge, `SKY_LIMIT = 2` is the build ceiling, and
`WORLD_H - 1` is bedrock.

> **Invariant.** A raw `a.x - b.x` is a bug waiting to happen: near the seam it
> produces a distance of nearly a whole world. Camera, mob AI, drop pickup, and
> reach checks all go through `wrapDeltaX`.

### Vertical bands

```
y=0            space edge
y=2            SKY_LIMIT — hard build ceiling
y≈36           SURFACE_Y — nominal sea / surface band
   …           caves, ores
y=WORLD_H-8    MAGMA_Y — magma crust caps the molten lava
y=WORLD_H-1    bedrock floor
```

**Magma vs Lava** is a deliberate two-block design. `MAGMA` is a solid,
mineable, faintly glowing crust that does not burn. `LAVA` beneath it is a
non-solid hazard you sink into, unmineable (`mine: 99`). Breaking the crust is
therefore a deliberate act with consequences. The route to bedrock is to quench
lava with water, which turns it to stone, then mine the stone.

### Lighting

Light is flood-filled with radius `LIGHT_RADIUS = 16`, which must stay at or
above the brightest emitter (lantern, 14) or light will not fully spread.
After generation, lighting is **column-local**: edits mark dirty columns in
`world.lightDirtyCols` and `flushLight()` recomputes only those. This is what
keeps mining responsive at Epic width.

### Liquids

`js/world/liquid.js` is a finite-level flow simulation, and its two design
constraints are worth preserving:

1. **Levels, not booleans.** A binary "is water" spreads without bound — one
   bucket would flood a flat world. Each flowing tile carries a level; a source
   is `MAX_LEVEL`, each sideways step is one lower, and it stops at zero.
2. **Levels live in a sparse map, not a parallel array.** A `Uint8Array` of
   levels would double world memory and every save — 2 MB on Epic. Storage
   quota has been a real problem in this project. Only *flowing* tiles carry an
   entry; a settled world stores almost nothing.

Work is driven by an active-cell queue (`scheduleCell`), so a still world costs
nothing per frame.

### Seas

`js/world/ocean.js` owns the shape of a sea and is pure. `planLand` places the
seas first, so that biomes, mountains, valleys, lakes and bamboo regions keep
off them, and cuts them in last; caves, villages and trees ask `inOcean`. Sea
level is `SEA_TOP`, two rows under ordinary ground. `world.land` is not saved,
so nothing in play may depend on it.

### Adding a material or place so old worlds get it

Anything new that the ground holds goes in as one row of `ADDITIONS` in
`js/world/additions.js` (the header there gives the fields), not as a new step
in world making. The same row serves new worlds (`buildWorld`) and old ones
(`js/session/newThings.js`, on opening, before play).

1. Add the block as usual (`content/blocks.js`, textures, and for an ore its
   row in `content/materials.js`).
2. Add the row, with an `id` that will never change or be reused. A kind of
   thing that is neither a `vein` nor a `site` needs a placer, its rule in
   `additionsCheck.js`, and tests.
3. For a `site`, read where it went with `siteSpot(world, id)`. Null means there
   was no untouched room (always so for cave sites in older worlds): provide a
   fallback that leaves the ground alone.
4. A shipped row is finished. To change what it places, add a row with a new id.

What keeps worlds safe: `MARGINS` round everything explored or made (wider when
the world was not recorded from its first day, `meta.tracked`); a spare copy of
the save in its own slot; an independent check of every changed cell; and the
new save written at once or not at all. `meta.added` says what a world has.
Never loosen the margins to make something fit, and keep `tracked` true only
while the explored map is complete. The one exception is a site with `stands`
(the Forest Stone): it takes only air above the ground, so when nowhere
untouched is left it may go on explored ground, still a full margin from
anything made (`keepOut().again`, checked separately in `additionsCheck.js`).

---

## 4. The session object

`GameController.js` owns exactly one module-level `session`. Its shape:

| Field | What it is |
|---|---|
| `world` | tiles, light, surface, biome, meta |
| `player` | position, velocity, hp/hunger/energy, flags |
| `inv` | hotbar (8) + bag (24) + selected + equipped tool |
| `ents` | `{ critters, hostiles, drops }` |
| `input` | shared input state, written by `js/input/input.js` |
| `ui` | panel open flags, zoom, toast, weather, camera mirror |
| `cam` | camera x/y/zoom in tile space |
| `stats` | blocks mined, distance walked, circumnavigations, milestones |
| `timeOfDay` | 0..1, full cycle every `DAY_LEN` = 480 s |
| `difficultyId` | `creative` \| `easy` \| `normal` \| `hard` |
| `paused` | pause flag |

### Frame order

`gameUpdate(dt)` runs a deliberate sequence. The order is load-bearing:

1. Toast timer, **pause handling** (Esc closes an open panel before it pauses)
2. Zoom (wheel delta or iPad pinch absolute)
3. Difficulty-derived flags — `godMode`, `canFly`, `hazardMul`
4. Panel toggles — craft / bag / creative / chest
5. `applyKidsNav` — converts tap targets into per-frame movement intent
6. `updateSurvival` — hunger, energy, regen, death and respawn
7. `updatePlayer` — physics, collision, mining and placing
8. Mining and placing results — drops, gravity, light, milestones
9. `updateDrops`, `updateCritters`, `updateHostiles`
10. `updateWeather`
11. `updateCamera`
12. `tickLiquids`
13. `updateWorldServices` — autosave

> **Invariant.** When paused, `clearLatchedInput(input)` runs before the early
> return. One-shot input flags would otherwise accumulate while paused and all
> fire at once on resume — press Esc, mash keys, unpause, and the character does
> all of it at once.

---

## 5. Input and the two control modes

`js/input/input.js` produces one shared input object consumed by the session.
Two control modes exist, and **`kids` is the default**:

| | Kids (default) | Classic |
|---|---|---|
| Move | tap where to walk | stick / WASD |
| Mine | tap a block to queue digging | hold to dig |
| Place | select a block, tap to queue | tap to place |
| Camera | free pan by drag; soft box follow | lag-follow, player above centre |
| Keyboard | never required | supported |

Kids mode routes through `js/systems/nav.js`, which turns a tap target into
per-frame steering intent and a queue of mine/place/use jobs the character walks
to and performs. The character does the work; a second tap cancels.

The camera has two implementations in `js/systems/camera.js`. Kids mode uses a
**box pull, never a re-centre** for walking and jumping — children jump and place
a block under themselves, and a centring camera yanks the view out from under
that. The vertical dead zone is asymmetric: the downward edge is derived from
the real HUD height so the character can never settle behind the hotbar. Real
travel up or down (flying, a long fall, ladder, swim, hook) is the exception, in
both modes: the view keeps pace and, in kids, settles with him in the middle.
The view may look half a screen past either end of the world, where
`getTile` answers bedrock, so the floor is painted on downwards.

---

## 6. Rendering

`js/render/index.js` draws in strict back-to-front order:

1. Sky gradient (`skyColors` from time of day and weather)
2. Sun / moon / stars (`drawCelestial`)
3. Clouds, then parallax hills
4. Cave walls, water, terrain, grass fringe and leaves (`drawSeamlessTerrain`)
   onto one offscreen canvas
5. A dark light glaze over that canvas (`source-atop`, so never over the sky)
6. The canvas composited, then lava and magma, which light themselves
7. Deferred non-terrain blocks — torches, doors, chests, ladders
8. Entities, particles, player
9. HUD — hotbar, bars, minimap, coordinates, toast, panels

| File | Draws |
|---|---|
| `scale.js` | works out the canvas size in real screen pixels |
| `tiles.js` | all block art, painted by code at load and cached |
| `sky.js` | sun, moon, clouds, hills, rain and snow |
| `furniture.js`, `items.js`, `iconCache.js` | doors, chests, torches; tools and food |
| `hero/` | the player: `pose.js` (pure skeleton), `animator.js` (blending), `draw.js` |

The hero is posed live every frame rather than played from a sprite sheet.
`art/hero/hero-sheet.png` is an export of him (`scripts/export-hero-sheet.mjs`),
and `art/hero/preview.html` and `art/props/preview.html` show the art on its own.
No picture files are loaded during play. `titleScene.js` draws the place behind
the menus with the same renderer, and `logo.js` cuts the logo from block art.

Three things to know:

- **Draw in logical `W × H`; the canvas is bigger.** Offscreen layers that cover
  the screen must be sized with `SX` / `SY` from `scale.js`, or they come out
  stretched and grainy. Large shapes should be cached: filling the hills live
  every frame cost 17 fps on a laptop.
- **Every stage is wrapped in `try/catch` with a flat-colour fallback.** This is
  intentional. On an iPad there is no console to read, and a thrown render error
  would otherwise leave a child staring at a blank screen. `js/main.js` also
  installs a DOM error reporter for the same reason.
- **Layout constants are shared, not duplicated.** `hudLayout.js` and
  `chestLayout.js` export the real pixel geometry so that non-render code (the
  camera, hit-testing) can reason about where the UI actually is.

---

## 7. Content catalogs

Adding content should mean editing data, not logic.

- **`content/blocks.js`** — `BLOCK` ids and `BLOCK_META`. Metadata flags drive
  behaviour generically: `solid`, `mine` (seconds), `drops`, `gravity`,
  `fluid`, `hazard`, `climb`, `platform`, `hang`, `light`, `alpha`, `interact`.
  A new block usually needs only an id, a meta row, and a texture.
- **`content/tools.js`** — `TOOLS` (power, durability, mine bonuses),
  `FOOD`, `ITEM_NAMES`. Note `isTool()` tests `TOOLS`, and `canStack()` is
  `!isTool()`, so anything in `TOOLS` does not stack.
- **`content/recipes.js`** — `RECIPES` with `station: 'hand' | 'workbench' |
  'furnace'`, plus `SMELTS`.
- **`content/milestones.js`** — one-time celebratory toasts.

### Difficulty

`core/difficulty.js` is a single profile table, and most mode differences are
multipliers rather than branches: `mobDamageMul`, `playerDamageMul`,
`hungerDrainSec`, `starveHpSec`, `sprintMinHungerFrac`, plus the booleans
`creative`, `invincible`, `hostiles`. Magma burn deliberately reuses
`mobDamageMul` rather than introducing a parallel dial.

---

## 8. Persistence

The game was first called BlockBound. Save names, the manifest id and the
address still say so, on purpose: renaming any of them loses or strands worlds
(`tests/name.test.mjs` pins them). The saved copy of a release is the cache
`blockden-<version>`; up to 1.9.178 it was `blockbound-<version>`, so both
prefixes are still ours to recognise and clear.

Two-tier, because a single blob hits storage quota:

- **Library** (`blockbound-library-v1`) — small. Global prefs plus a list of
  `WorldMeta` (id, name, seed, difficulty, size, timestamps, stats).
- **Per-world payload** (`blockbound-w-<id>`) — heavy. World tiles, player,
  inventory, entities, time of day.

`save` is a live façade over the active world plus global preferences.
`persistSession()` writes the payload; `js/systems/autosave.js` schedules it.

> **Known hazard.** Autosave overwrites player fields continuously. Any external
> tool that pokes at saved player state while the game is running will have its
> writes stamped over on the next autosave.

### Service worker and updates

There are two workers on purpose. `sw-bb.js` is the real one; `sw.js` is a
legacy bridge that exists only to rescue iPads stuck on an old shell.

**Offline.** The game is served from the saved copy of one release (any
`?query` ignored), so it opens with no connection or a weak one and never mixes
releases. A release reaches players like this: the page calls `reg.update()`;
the new worker fetches every file in `ASSETS` past the HTTP cache (with
retries), checks the server really is on its version, and saves all or nothing.
It then waits until a page on the title screen tells it to take over, and the
page reloads there, never during play. `systems/offline.js` answers how much is
saved (`offlineStatus`), fetches what is missing (`saveForOffline`, also run on
each opening) and asks the browser to keep the storage. The worker tells open
pages of each file saved (`BB_PROGRESS`); `ui/offlinePanel.js` (title and
Options) shows it, and says ready only when the worker reports this release
complete. `systems/install.js` picks the home-screen steps for the device.

A download that fails is asked for again after 2 minutes, then twice as long up
to 30; the browser's own check when the game is opened is not held back. Because
only the running game lets a new release take over, an inline guard in
`index.html` covers a release that cannot start: it updates, restarts once per
tab, and otherwise shows a box leading to `update.html`. `main.js` must end with
`window.__bbStarted?.()`.

Caches and worker registrations are shared by the whole site (Arcade Hub and
other games), so `sw-bb.js`, `sw.js`, `main.js` and `update.html` only touch
`blockden-*` and `blockbound-*` caches and this game's own scope. `update.html` throws nothing
away until it has a replacement. Tests: `offline*.test.mjs`.

> **Invariant.** The version appears in six places that must move together:
> `GAME_VERSION` in `core/constants.js`, the cache name in `sw-bb.js`, the
> `start_url` in `manifest.webmanifest`, and in `index.html` the stylesheet
> query, the script query and the `BUILD` var. `update.html` holds none; it
> reads the version from the server. Change them with
> `node scripts/bump-version.mjs X.Y.ZZZ`, which writes nothing if any place is
> missing. The tests check all six; a mismatch silently breaks the update path.

Separately, every JavaScript file reachable by imports from `js/main.js` must be
listed in `ASSETS` in `sw-bb.js`, or it is missing offline. The tests check this
too.

---

## 9. Testing

`npm test` runs `tests/all.mjs`, which runs every other `tests/*.mjs` file as
its own process, four at a time, prints the output of any that fail, and exits
non-zero if one does. `npm run test:unit` leaves out the browser test. GitHub
Actions runs it on every push and pull request, in five parts side by side
(`--part=i/5`).

| File | What it covers |
|---|---|
| `run.mjs` | the original suite: structure, source assertions and behaviour |
| `fixes.test.mjs` | version places, the bump script, buckets, boats and crafting with a full bag, biome weather, the precache list |
| `browser.test.mjs` | the real game in the installed Chrome: load, create, walk, mine, place, save and reload, iPad tap-to-walk, canvas resolution |
| other `*.test.mjs` | one file per newer area (for example the hero and prop art) |

Each file is plain Node with a small `ok(cond, msg)` helper and no framework.
The dev dependencies are `playwright-core`, for the browser tests, and `eslint`
with `globals`, for `npm run lint`.

`npm run lint` (its own online job) looks only for bugs, above all a name used
before its line or never defined; `imports.test.mjs` checks that every imported
name exists. Online, each part runs its tests through `scripts/coverage.mjs`,
and a last job joins them and fails below `scripts/coverage-floor.json`. To
record the figures per file there, so a failure names what lost coverage,
download a run's `coverage-part-*` artifacts into one folder and run
`node scripts/coverage.mjs --merge=<folder> --write-floor` on the same commit.

There are three kinds of check:

1. **Structure**: required files exist, version strings agree.
2. **Source assertions**: a regression is pinned by asserting the source
   contains (or no longer contains) a specific construct. About a third of
   `run.mjs` is like this. These can pass while the behaviour is broken, so
   prefer the next kind.
3. **Behavioural**: modules imported directly and driven with real or stub
   state. This is possible because domain modules avoid the DOM.

Many tests are named for the bug they pin. When fixing a regression, add the
test that fails before the fix and passes after, and *verify it fails*, or it
is decoration.

---

## 10. Conventions

- **ES modules only**, no build step. Imports use explicit `.js` extensions.
- **Comments explain why, not what.** The codebase's existing comments are
  unusually good at recording the failed approach that motivated the current
  one. Match that.
- **Version bump per release commit**, message `vX.Y.ZZZ: summary`.
- **Defensive at the edges, strict in the middle.** Render and boot code
  swallow errors and degrade; domain logic should not hide bugs.

---

## 11. Where the sharp edges are

| Area | Watch out for |
|---|---|
| `WORLD_W` | mutable; never capture at import time |
| Horizontal maths | always `wrapX` / `wrapDeltaX` |
| Lighting | `LIGHT_RADIUS` ≥ brightest emitter |
| Liquids | keep levels sparse; a parallel array blows the save |
| `GAME_VERSION` | six places, move them with `scripts/bump-version.mjs` |
| Global `button` CSS | `button { width: 100% }` stretches any new chrome button unless it sets `width: auto` |
| Storage quota | the reason for the two-tier save and the sparse liquid map |
| Paused input | latched one-shot flags must be cleared |
