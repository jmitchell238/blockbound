# Shrine Groundwork and Forest Rooms 1-3: Implementation Plan

> **For agentic workers:** work task by task, tests first. Steps use checkbox
> (`- [ ]`) syntax. One agent at a time; do not commit (the lead reviews and releases).

**Goal:** From the debug menu you can enter the Forest Shrine, solve its first
three rooms with the Sun Staff, and come back to a world that has not changed.

**Architecture:** A shrine is its own small world and its own session. The outside
session is saved, set aside in memory, and put back on leaving. While inside,
`gameUpdate` hands over to a short shrine update, so farming, survival, cheats,
weather, monsters and autosave never run. Puzzle parts are one pure engine that
turns room data and taps into tile changes.

**Tech Stack:** plain ES modules, canvas 2D, Node tests, playwright-core.

**Spec:** `docs/superpowers/specs/2026-12-23-forest-shrine-design.md`

## Global Constraints
- The outside world, bag, armor, health and clock are the same after a visit.
- If saving the outside world fails, do not enter.
- Nothing about a shrine's tiles is ever saved; only `meta.shrines[id] = { room, done, best }`.
  Left out of saves that have none. Older saves must load.
- Physics are values the shrine sets, never special cases in player code.
- Shrine walls cannot be dug; nothing can be built. Cheats do nothing inside.
- Falling puts you back at the room's start. Nothing hurts in this part.
- Reset and Leave are always on screen. Every tap target at least 44 CSS px.
- Playable in Kids controls, Classic touch, and mouse with keyboard, at 390x600, 640x400 and larger.
- The staff holds two lights; a third takes back the oldest. Leaves and walls block light.
- Nothing in normal play shows a shrine yet: the debug menu is the only way in.
- Plain words, American spelling, no real person's name anywhere.

## Review Focus
1. Menu button, closing the tab, or the iPad putting the page to sleep while inside: back outside later, beside where you stood, nothing lost.
2. A plant shrinking while you stand on it, or growing into you: you fall or are moved to a free spot, never stuck in a wall.
3. Tapping a sprout in Kids controls also starts a walk or a dig job: only the light changes.
4. Entering while riding, in a boat, on a rope, with a window open, holding an item with the pointer, or from a very wide world: works, and all is as it was on return.
5. Two fingers, fast repeated taps, or Reset during growth: the lights shown and the plants grown always agree.

## Files
| File | Job |
|---|---|
| `js/content/blocks.js` | four new ids at the end: `SHRINE_WALL`, `SHRINE_DOOR`, `VINE` (climb), `ROOT` (solid). `mine: 99`, no drops, in no creative, craft, give or auto lists |
| `js/shrine/shrines.js` | data: `SHRINES = { forest: { name, tool, physics, light, wall, rooms: [...] } }` |
| `js/shrine/rooms.js` | pure: rooms to a world; positions of parts |
| `js/shrine/engine.js` | pure: lights, growing, buttons, blocks, doors, room progress |
| `js/shrine/session.js` | enter, leave, update; the only file that knows both sessions |
| `js/render/shrineDraw.js` | staff, sprouts, light beams, plants, doors, buttons, blocks, room name |
| `js/session/GameController.js` | one early branch in `gameUpdate` and in `gameRender`; swapping the session |
| `js/ui/debugMenu.js`, `js/content/debug.js` | tab "Shrines": enter at any room, "solve this room" |
| `tests/shrine.test.mjs`, `tests/shrinerooms.test.mjs` | groundwork; rooms |

---

### Task 1: Rooms become a world
**Produces:**
- `buildShrine(shrine) -> { world, rooms }`; each room `{ x0, y0, w, h, start: {x, y}, exit: {x, y}, parts }`.
- Room data: `{ id, name, art: string[], key?: {...}, parts: [...] }`. In `art`: `#` wall, `.` open,
  `S` start, `E` exit door (2 high), `%` leaves (block light, solid), `~` pit floor (sends you back).
- `applyWorldSize(w, { shrine: true })` accepts 256 and 512. Without the option it behaves as today.

- [ ] Tests: every room is closed (a flood fill from `start` stays inside the room until its exit opens); all art rows are one width; every part sits on an open cell; no two rooms closer than 12 columns; solid rock across the world's seam; saves of size 256 are refused by `deserializeWorld`.
- [ ] Implement. Back walls fill the open cells so it reads as indoors; `world.bright` lights it.

### Task 2: In and out without a trace
**Consumes:** Task 1.
**Produces:** `enterShrine(id, room = 0) -> { ok, why? }`, `leaveShrine()`, `inShrine() -> boolean`, `s.shrine = { id, room, engine, outside, t }`.

- [ ] Test: for normal, easy and creative worlds of 1024 and 8192, play a while (animals, crops, a chest, armor on, mid job queue, riding), enter, move about, leave. The outside save text (`sessionSaveText`), health, clock and position are equal before and after, apart from `meta.shrines`. Twenty times in a row too.
- [ ] Test: storage full on entry: not entered, message "Could not save your world, so the door stays shut", still playing outside.
- [ ] Test: `saveSession`, the pagehide save, the Menu button and the debug and cheat panels while inside never write shrine tiles; opening the world afterward puts you outside where you stood.
- [ ] Test: inside, bag and armor are empty, hunger and health do not move, `player.look` is the same, no cheat has any effect, dig and place do nothing.
- [ ] Implement. The shrine session has `noSave: true`. The Menu button first leaves the shrine, so its save is the real world's. `applyWorldSize` is put back before the outside session runs again.

### Task 3: Lights and plants
**Consumes:** Task 1. **Pure.**
**Produces:**
- `makeEngine(world, room, tool)`, `tapSprout(engine, id, from) -> 'lit' | 'dark' | 'blocked'`, `resetRoom(engine)`, `stepEngine(engine, dt, body)`; `engine.lit: string[]` (oldest first, at most 2).
- Sprout part: `{ type: 'sprout', id, x, y, grows: 'vine' | 'root', dir: 'up' | 'down' | 'left' | 'right', len }`. `block` and `button` are Task 5's.
- A plant grows or shrinks one tile every 0.12 s from its sprout, and stops at anything solid.
- `clearLine(world, from, to) -> boolean`: walls, leaves and grown roots block it; range 14 tiles.

- [ ] Test, over random taps, resets and steps: never more than two lit; a third darkens the oldest; when growth settles, exactly the lit plants stand; tiles equal to the room's own after `resetRoom`; a body is never left inside something solid.
- [ ] Test: light through a wall, leaves or a root gives 'blocked' and changes nothing.
- [ ] Implement.

### Task 4: Playing it
**Consumes:** Tasks 1-3.
- [ ] `updateShrine(s, dt)`: pause, `updatePlayer`, Kids walking, camera kept inside the room, engine, falling back to start on `~`, walking through an open exit goes to the next room and records it in the outside world's `meta.shrines` and saves it.
- [ ] A tap on or within one tile of a sprout is the staff and nothing else, in every control mode. With the keyboard, F lights the nearest sprout in view.
- [ ] Shown on screen: Menu, Reset, Leave, stick and Jump on touch, the room's number and name for 3 seconds, and the staff with its two lights as two suns, bright or dark. Hidden: hotbar, hearts, food, bag, craft, small map, HIT.
- [ ] Sprouts that can be lit from here glow softly, so a child can see what to tap. A blocked tap shows the beam stopping where it was stopped.
- [ ] Test in a real browser at 390x600 and 640x400, touch and mouse: buttons fit, do not overlap, and work; a sprout tap makes no walk or dig job; plants, lights and picture agree.

### Task 5: Rooms 1-3
Jump is a little over 2 tiles high. Ledges to need a vine are at least 5 high; pits to need a root are at least 9 wide.
1. **First Light.** The staff stands on a pedestal; walking into it takes it. One sprout grows a vine up a 6-high cliff to the door. Another sprout is not here: one idea only.
2. **The Gap.** A root bridge over a 9-wide pit. Beyond it a corridor is shut by a root that is already lit when you arrive: take its light away to get by.
3. **Only Two.** Bridge A over a pit to an island, vine B up the island's cliff, bridge C from the top. C's sprout can be seen only from the island. Two lights, three plants: you must let A go.
After room 3 a closed door says "More rooms are coming", with Leave.

- [ ] Test: for every room a list of real inputs (moves, jumps, taps) reaches the exit, in Kids and in Classic controls.
- [ ] Test: with the staff's taps ignored, 60 seconds of varied running and jumping, from many seeds, never reaches any exit but none is ever stuck in a wall.
- [ ] Test: from any state random play leaves a room in, Reset makes the written solution work again.
- [ ] Pictures of every room at 390x600, 640x400 and 1024x768; the whole way to the next step is visible or hinted by the camera.
- [ ] Debug tab "Shrines": Forest rooms 1-3, and "Solve this room".

## After this
The lead reviews, runs everything, releases. Then the user tries it before rooms 4-8 are planned.
