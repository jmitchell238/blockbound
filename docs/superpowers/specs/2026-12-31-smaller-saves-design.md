# Smaller saves (bb-4e3)

Approved by James 2026-12-31: option A, **new worlds only**.

**Why.** All worlds share about 5 MB of localStorage. The 200-block mountains (bb-li0) need worlds about 3 times bigger. These are the kids' worlds: losing one is the worst thing this change could do.

## Approaches
- **A, picked: squeeze a world's text in the localStorage key it has now.** Saving stays instant, so saving on leaving the page still works. The 5 MB limit stays.
- B: IndexedDB. Far more room, but writing is not instant, so closing the game could lose the last seconds.

## Rules
- Worlds that exist today are never rewritten in the new form. Keys and `blockbound-*` names never change.
- Text goes in and comes out exactly the same. Every squeezed write is proved by unsqueezing it; anything wrong means plain text is written, as today.
- Backup files and spare copies hold the same plain text inside as today, so their formats do not change.
- Two releases: the first can read squeezed worlds and never writes one. The second writes them.

## Part 1: read (release 1)
`js/save/squeeze.js`, pure, no DOM or storage:
- `squeeze(text) -> string`, `unsqueeze(string) -> string` (throws on any damage), `isSqueezed(string) -> boolean`.
- Form: `Z1.<bytes in>.<bytes packed>.<checksum of the UTF-8 text, 8 hex>.<data>`. A plain save starts with `{`, so they cannot be mixed up.
- Data: LZ4 block style (window 65535, hash chains, depth 8), then 15 bits a character, plus 32, so never a surrogate.
- `unsqueeze` checks every length, offset and the checksum, and never loops or allocates without bound on bad input (refuse over 60 MB).

`js/save/worldStore.js`, the only file that touches a world's key:
- `readWorldText(id) -> string|null` always plain text; throws if squeezed text is damaged.
- `readRawWorld(id) -> string|null` as stored, for setting damaged text aside.
- `writeWorldText(id, text, { squeezed = false } = {})` throws when storage is full, as `setItem` does.
- `removeWorldText(id)`.
- `save.js` and `session/newThings.js` go through these. Damaged squeezed text takes the same road as damaged JSON today: raw text set aside in `<key>.corrupt`, `loadError` set.
- Nothing in the game passes `squeezed: true` in release 1.

## Part 2: write (release 2)
- `createWorldEntry` puts `packed: true` on the world's library entry. Only such worlds are written squeezed, by every writer (save, new things, restored copy). A world brought in from a backup is packed only if its entry in the file was.
- The regular 12-second save squeezes and proves the text in a worker (`js/save/squeezeWorker.js`), then writes it. Everything else (leaving, first save, save and leave, no worker, worker error) is done on the spot.
- A worker's answer is dropped if that world was written, removed or restored since it was asked. Only one job runs at a time; the newest waits.
- A late write that fails sets `saveFailed` and warns the player exactly as today.
- The worker file is kept for offline play like every other file.

## Must hold (tests)
1. Saves with emoji and accents, empty text, text that does not repeat, and long runs round trip.
2. Cut short, changed or made-up squeezed text throws quickly and is set aside, never saved over.
3. Leaving while a background save runs keeps the newer save.
4. Deleting or restoring a world while a background save runs is not undone by it.
5. Storage full: the last good save is still there and the player is told.
6. A world made before this is byte for byte in the old form after playing and saving.
