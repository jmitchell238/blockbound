# Very tall mountains (bb-li0)

Approved by James 2027-01-01. **New worlds only**; worlds that exist keep their height and open just as they do now.

**Why.** Somewhere huge to climb, seen from far off. **For** the kids, on iPads.

## What is there
- Mountains about 200 rows above normal ground. Every one has gentle slopes **and** cliffs on **both** sides.
- **Nobody is ever trapped** (James, 2027-01-01: "I dont wanna be trapped from a mountain on one side"). Both sides can be walked from foot to top and back down, with no tools, no digging and no fall that hurts. A test walks every mountain both ways.
- A cliff is always the choice, never the only way: where the slope meets one, a wide, lit ramp goes in at its foot, climbs through the rock one row a column and comes out on the flat ground above (our way of doing it). Cliffs have ledges that break a fall and give the Grappling Hook and ladders a hold.
- Forest at the foot, then bare rock, then snow.
- About halfway up: a small cave with a chest. On top: a better chest, and a flag that can be seen from below.
- Count: Standard 1, Vast 2, Epic 4, a good walk from the start. Tour 1, about 90 rows high.
- Today's smaller mountains stay, and as much ground below as now.
- Nothing new that hurts.

## Approaches
- A: walk up both sides. Simple, but 400 wide and even.
- B: walk up one side, cliffs on the other.
- **Picked: a mix of A and B on every mountain:** slopes and cliffs on both sides, and always a way to walk.
- C: steep both sides. Small children could not get up.

## Height
- A new world is 320 rows, an old one 128. All of today's land lies 192 rows lower in a tall world: normal ground 228, magma 312. Depth below ground is the same.
- The height is the world's own: in its save (`h`, already there) and in its library entry (`worldHeight`; absent means 128).

## Parts, each released on its own
1. **Height per world.** Everything works at 128 and at 320; the game still makes only 128-row worlds. Out first, because an older version given a tall world would take it for unreadable.
2. **Speed and saves at 320.** Measure; fix what is slow. James tries a tall world on an iPad.
3. **The mountain,** its cave, chests and flag, and new worlds 320 rows high.

## Game rules (GAME_PRINCIPLES.md)
- 7 (look ahead): the view must show the next ledge when climbing and what is below when going down.
- 17 (collectibles): chests as they already are.
- 19 and 20: the small mountains teach climbing before the big one; the walking way is safe, the cliffs are the choice.
- Combat, dash and jump rules: nothing of that kind changes.
