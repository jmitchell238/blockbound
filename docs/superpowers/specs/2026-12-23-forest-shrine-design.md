# The Heart of the World: groundwork and the Forest

Status: waiting for approval. Covers the shared groundwork and ONE land. The
other six lands, the final shrine and the ending each get their own design.

## Why
BlockBound is a good sandbox with no point to reach. The goal: the Heart of the
World, down in the magma, has gone dark. Each of the seven lands hides a piece.
Bring them all back and wake it. Outside, in the lands, you fight, and your gear
matters. Inside the shrines you think, and everyone has the same tools.

Decided with the user:
- Heart pieces, one per land; a land comes back to life when its piece is lit.
- An enemy to beat outside; a heart piece opens a portal to a different universe.
- Shrines are puzzles, not fights. You bring nothing in; all you need is there.
- One longer shrine per land, about 15-30 minutes, with its own kind of
  challenge or physics. Each must be beaten once; all can be replayed.
- Forest is first.

## Goals
- A child can play the whole Forest chapter on an iPad with touch alone.
- Sandbox play is never forced aside: the quest waits until it is wanted.
- The next six shrines are mostly new rooms and one new tool, not new engine.

## Not in this part
Other lands, the final fight, playing together, making your own shrines.

## This would make it a failure
- Any harm to a saved world, a build or a bag.
- A room that can be made impossible, or a child stuck with no way on.
- Taking color or anything else away from worlds the children already love.

## How the chapter plays
1. **The clue.** In every forest-holding world there is one Forest Stone in a
   clearing. A thin beam of light stands over it at night, and villagers mention
   it. It shows on the big map once found.
2. **The guardian: Old Bramble,** a big walking tangle of logs and thorns. It
   sleeps until you touch the stone, so it never ambushes anyone. It charges,
   and if it misses it gets stuck in the ground with its glowing knot showing:
   that is when to hit it. Later it also throws acorns. Meant for a stone sword
   and some armor. If you fall, you wake at your bed with everything, and it is
   healed and asleep again. Kids controls and Easy: slower, softer, longer stuck.
3. **The portal.** It drops the dim heart piece. The stone becomes a portal that
   stays for good.
4. **The shrine.** Your bag, armor and clothes effects wait at the door. Hunger
   is off. Your character looks the same.
5. **The win.** The piece lights up, you come home with all your things, and
   the Forest comes to life.
6. **After.** The portal offers "Play again", with your best time. Replays give a
   small chest of useful things, never the big rewards twice.

**Coming to life only adds.** Nothing is dulled beforehand. Forests gain
fireflies at night, butterflies and glowing flowers by day, and new visitors.
It is drawn on top or uses free spots only; no block of yours changes.

**Rewards:** the lit heart piece, one extra heart, and a fox that can be tamed.

## The Forest Shrine
Tool: the **Sun Staff**. Tap a sprout you can see and it is lit and grows; tap
again to take the light back and it shrinks. The staff holds **two lights**: a
third takes back the oldest. Leaves and walls block the light.

Things that grow: a vine (climb it), a root bridge (walk on it), a lifting root
(raises what stands on it), a sun flower (a lock that opens a door while lit).

| Room | What it teaches or asks |
|---|---|
| 1. First Light | Get the staff. One vine up to the door. |
| 2. The Gap | A root bridge, and what happens when you take its light away. |
| 3. Only Two | Three plants, two lights: cross, then reuse the first light. |
| 4. The Heavy Log | Push a block over a bridge onto a button. |
| 5. In the Shade | Leaves block the light: find the place to stand. |
| 6. Crystals | A turning crystal sends the light round a corner. |
| 7. Lift | A lifting root carries a block, then you. Hidden chest. |
| 8. The Great Tree | Three sun flowers, two lights: uses all of it. |

Rules in every room:
- Walls cannot be dug and nothing can be built.
- Falling puts you back at the room's start. No damage is kept.
- A Reset button is always on screen, and Leave is always possible.
- Reaching a room saves it. You come back to the start of that room.
- After 4 minutes in a room a small light offers help: first a nudge, then a
  plainer one, then it shows the first step. Only when tapped.

The 15-30 minutes is a target. We learn the truth when the children play it, and
add, cut or ease rooms then.

## Approaches
1. **A separate small world for each shrine (chosen).** The outside world stops
   and waits in memory; the shrine is built from its room plans each time and is
   never saved. Only "which room, done, best time" is kept. Safest for saves, and
   each shrine can have its own physics. Costs some work splitting the game's
   one-world habit.
2. **Shrines hidden in the same world,** far below or above. Less groundwork, but
   they could be dug into, would change old worlds, make every save bigger, and
   could not have their own physics. Rejected.
3. **Shrines as a separate game page.** Easy to keep apart, but controls,
   character and pictures would be copied and drift apart. Rejected.

## Rules for the builder
- Entering saves the outside world first; if that save fails, do not enter.
  While inside, the outside world, bag and time do not change. Closing the page
  inside a shrine loses nothing: you reopen outside, beside the portal.
- Progress lives in the world's own record and is shared by everyone who plays
  that world, like the bag. New fields must be safe for old saves and for an
  older version of the game reading them.
- Physics (gravity, wind, slipperiness) are values a shrine sets, never special
  cases in the player code. Leaving puts back the normal ones.
- A shrine is data: size, physics, tool, rooms, hints. Puzzle parts (button,
  door, block, sprout, crystal, lift) are shared by all shrines.
- Old worlds: the Forest Stone may only be put in untouched, unexplored ground
  (bb-pge is needed first). If there is none, use a grassy spot well away from
  anything built or dug, and leave the ground as it is.
- Worlds with no forest: the stone goes in the nearest green land.
- Cheats do nothing in a shrine. The debug menu can open any room, solved or not.
- Creative: the guardian can be fought or skipped.
- Every tap target at least 44 px; all of it playable in Kids controls and with
  mouse and keyboard, at 390x600, 640x400 and larger.

## How we know it works
- For every room a written solution is played through the real controls and must
  reach the door. Every room is also checked for places with no way back.
- Rooms cannot be skipped: without the tool, no room can be passed.
- Going in and out any number of times, or closing the page at any moment,
  leaves the outside world, bag and armor exactly as they were.
- Worlds saved before this open unchanged, apart from the Forest Stone.
- Then the real test: the children play it.

## Order of work, each released on its own
1. New things in old worlds (bb-pge).
2. Shrine groundwork and rooms 1-3, opened from the debug menu only.
3. Rooms 4-8, hints, saving by room, replay.
4. The Forest Stone, Old Bramble, the portal, and the Forest coming to life.

## My calls, not the user's: please check
Old Bramble and how it fights; the Sun Staff and its two lights; the eight rooms;
an extra heart and a fox as rewards; progress shared by everyone in a world;
coming to life only adds; the waiting time for hints.
