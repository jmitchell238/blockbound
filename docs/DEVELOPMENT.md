# Development

## Running locally

The game uses ES modules, which don't load from `file://`, so serve the folder:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080.

## Tests

Node 22. Run `npm ci` once, then:

```bash
npm test            # everything, including the browser test
npm run test:unit   # everything except the browser test
node tests/fixes.test.mjs   # one file
```

`tests/all.mjs` runs every `tests/*.mjs` file, four at a time, and prints the output of any that fail.

`node scripts/coverage.mjs` runs the tests and reports which lines and functions of `js/` none of them ran, into the system temp folder (`--out=DIR`, `--jobs=2`, or name a few test files).

`tests/browser.test.mjs` plays the real game in the installed Google Chrome (it does not download a browser). It serves the folder itself on a free port, so nothing needs to be running first.

GitHub Actions runs `npm test` on every push and pull request.

## Versioning

Change the version with the script, which updates every place at once:

```bash
node scripts/bump-version.mjs 1.9.087
```

That covers `GAME_VERSION` in `js/core/constants.js`, the `CACHE` name in `sw-bb.js`, the `start_url` in `manifest.webmanifest`, and the two query strings and `BUILD` in `index.html`. `update.html` reads the version from the server, so it has nothing to change. The tests check all of them.

New JavaScript files must also be added to the `ASSETS` list in `sw-bb.js`, or they are missing offline. The tests check that too.

`sw-bb.js` is the service worker for new installs. `sw.js` only exists to move older installs that are stuck on it over to `update.html`.

## Sound

`js/audio/`: `audio.js` plays the effects (`clips.js` lists the takes in `assets/sfx/`), `blockSounds.js` maps every block to a material (the tests fail if one is missing), `soundtrack.js` and `director.js` choose the music, `ambience.js` makes the wind, birds, crickets, drips and rain.

`music.js`, `sfx.js`, `tracks.js` and `clips.js` are written by the tools in `games-refresh` (beside this folder), so change them there:

```bash
python -I tools/get_music.py blockbound --catalog pieces.json --js-dir js/audio --fades
python -I tools/copy_shared.py blockbound --js-dir js/audio
node tools/make_sfx.mjs blockbound --js-dir js/audio
```

Add `--dir <folder>` to write into a worktree. Songs are not in the service worker's list: the page fetches them after the first tap into `bd-blockden-music-v1`, which releases leave alone. New effect files go in `ASSETS` in `sw-bb.js`.

## Other docs

- [ARCHITECTURE.md](ARCHITECTURE.md): layers, world model, frame order, rendering, save format
- [ROADMAP.md](ROADMAP.md): planned cleanups and feature ideas
- [handbook.html](handbook.html): both of the above on one page, for reading in a browser
