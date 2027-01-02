'use strict';

// Background music, the same file in every game. Songs are whole pieces played in a
// shuffled order with a quiet gap between them, and kept in their own cache for offline.

const MUSIC_GAP_SECONDS = [10, 40];
const MUSIC_VOLUME = 1;          // the files are quiet themselves (-24 LUFS): iPhone ignores this setting
const MUSIC_FADE_IN_MS = 1500;

/**
 * Order of play. Every song plays before any repeats, and never the same one twice
 * running. `saved` is what state() returned last time, so this holds across visits.
 */
function createShuffle(ids, saved, random = Math.random) {
  let bag = saved && Array.isArray(saved.bag) ? saved.bag.filter(id => ids.includes(id)) : [];
  let last = saved && ids.includes(saved.last) ? saved.last : '';

  function refill() {
    bag = ids.slice();
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }

  return {
    /** The next song among those that can be played right now, or null. */
    pick(available = ids) {
      if (!bag.length) refill();
      const ok = id => available.includes(id);
      const next = bag.find(id => ok(id) && id !== last);
      if (next) return next;
      // Nothing left in this round can be played (offline): any other song we do have.
      const others = ids.filter(id => ok(id) && id !== last);
      if (others.length) return others[Math.floor(random() * others.length)];
      return ok(last) ? last : null;      // only one song to be had
    },
    /** Call once the song has really started. */
    take(id) {
      bag = bag.filter(x => x !== id);
      last = id;
    },
    state: () => ({ bag: bag.slice(), last }),
  };
}

/**
 * The player. `game` names the cache and the saved order; `enabled` says whether
 * the Music switch is on. Call listen() once, and refresh() after the switch changes.
 *
 * Optional `scenes` ({ name: { ids, gap: [lo, hi] } }) gives each place its own songs:
 * setScene(name) crossfades when the song playing does not belong to the new place.
 */
//
// Optional, without scenes: `gap` [lo, hi] seconds of quiet between songs; `startDelay`
// [lo, hi] waits that long after the first tap instead of playing at once; `available()`
// names the songs that suit the moment (a song already playing is never cut off).
function createMusic({ game, tracks, enabled, random = Math.random, scenes = null, gap = MUSIC_GAP_SECONDS, startDelay = null, available = null }) {
  const cacheName = game + '-music-v1';
  const orderKey = game + '-music-order';
  const ids = tracks.map(t => t.id);
  const byId = id => tracks.find(t => t.id === id);
  const fetching = new Map();
  const shuffles = new Map();
  let scene = scenes ? Object.keys(scenes)[0] : null;
  let audio = null;
  let spare = null;         // scenes only: the second player, for crossfades
  let canFade = true;       // iPhone ignores the volume setting
  const fades = new Map();  // player -> fade-out timer
  let unlocked = false;
  let current = null;       // id of the song in the player
  let loading = false;
  let gapTimer = null;
  let gapLeft = 0;          // ms still to wait, kept while the page is hidden
  let gapStarted = 0;
  let fadeTimer = null;
  let ticket = 0;           // stale loads are dropped
  let filling = false;
  let silent = null;

  const hidden = () => typeof document !== 'undefined' && !!document.hidden;

  const pool = () => (scene ? scenes[scene].ids : ids);
  const suits = () => (available ? available() : pool());
  const keyFor = name => (name ? orderKey + '-' + name : orderKey);

  function order() {
    if (shuffles.has(scene)) return shuffles.get(scene);
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keyFor(scene))); } catch { /* first visit */ }
    shuffles.set(scene, createShuffle(pool(), saved, random));
    return shuffles.get(scene);
  }

  function saveOrder() {
    try { localStorage.setItem(keyFor(scene), JSON.stringify(order().state())); } catch { /* private mode */ }
  }

  function openCache() {
    return typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(cacheName).catch(() => null);
  }

  /** The song's bytes, from the cache or else the network (and then cached). */
  function getSong(id) {
    if (fetching.has(id)) return fetching.get(id);
    const url = byId(id).file;
    const job = (async () => {
      const cache = await openCache();
      const hit = cache && await cache.match(url);
      if (hit) return hit.blob();
      const res = await fetch(url);
      if (!res.ok || res.status === 206) return null;
      if (cache) await cache.put(url, res.clone()).catch(() => { /* storage full */ });
      return res.blob();
    })().catch(() => null).finally(() => fetching.delete(id));
    fetching.set(id, job);
    return job;
  }

  async function cachedIds() {
    const cache = await openCache();
    if (!cache) return [];
    const hits = await Promise.all(tracks.map(t => cache.match(t.file)));
    return ids.filter((_, i) => hits[i]);
  }

  /** Fetch the other songs one at a time, so they are there offline. */
  async function fillCache() {
    if (filling || typeof caches === 'undefined') return;
    filling = true;
    try {
      const cache = await openCache();
      if (!cache) return;
      // Songs no longer in the game give their space back.
      const wanted = tracks.map(t => t.file);
      for (const req of await cache.keys()) {
        const url = req.url || String(req);
        if (!wanted.some(f => url.endsWith(f))) await cache.delete(req);
      }
      for (const t of tracks) {
        if (!enabled()) break;
        if (!await cache.match(t.file)) await getSong(t.id);
      }
    } catch { /* try again next visit */ } finally { filling = false; }
  }

  function forget(el) {
    if (el && el.blobUrl) URL.revokeObjectURL(el.blobUrl);
    if (el) el.blobUrl = null;
  }

  function release() {
    clearInterval(fadeTimer);
    forget(audio);
    current = null;
  }

  /** Quieten a player that is being left, then let its song go. */
  function fadeOut(el) {
    clearInterval(fades.get(el));
    const from = el.volume;
    let step = 0;
    const done = () => { clearInterval(fades.get(el)); fades.delete(el); el.pause(); forget(el); };
    if (!canFade) { done(); return; }
    fades.set(el, setInterval(() => {
      step++;
      el.volume = Math.max(0, from * (1 - step / 15));
      if (step >= 15) done();
    }, MUSIC_FADE_IN_MS / 15));
  }

  /** Make way for the next song: the old one fades while the new one comes in. */
  function retire() {
    if (!current || !spare) { release(); return; }
    clearInterval(fadeTimer);
    const old = audio;
    audio = spare;
    spare = old;
    current = null;
    clearInterval(fades.get(audio));
    fades.delete(audio);
    audio.pause();
    forget(audio);
    fadeOut(old);
  }

  function stopSpare() {
    if (!spare) return;
    clearInterval(fades.get(spare));
    fades.delete(spare);
    spare.pause();
    forget(spare);
  }

  /** Is the song in the player one that belongs here? */
  const fits = () => !!current && pool().includes(current);

  function fadeIn() {
    clearInterval(fadeTimer);
    let step = 0;
    audio.volume = 0;
    fadeTimer = setInterval(() => {
      step++;
      audio.volume = Math.min(MUSIC_VOLUME, MUSIC_VOLUME * step / 15);
      if (step >= 15) clearInterval(fadeTimer);
    }, MUSIC_FADE_IN_MS / 15);
  }

  async function playNext() {
    if (!enabled() || !unlocked || hidden() || loading || fits()) return;
    loading = true;
    const mine = ++ticket;
    try {
      const wanted = suits();
      let id = order().pick(wanted);
      let song = id && await getSong(id);
      if (mine !== ticket) return;
      if (!song) {                       // offline: choose among the songs we have
        const have = await cachedIds();
        const fitting = have.filter(x => wanted.includes(x));
        id = order().pick(fitting.length ? fitting : have);
        song = id && await getSong(id);
      }
      if (mine !== ticket || !enabled() || hidden()) return;
      if (!song) { if (!current) wait(); return; }   // nothing to play yet: try again later
      retire();
      current = id;
      audio.blobUrl = URL.createObjectURL(song);
      audio.src = audio.blobUrl;
      fadeIn();
      try {
        await audio.play();
      } catch (err) {
        if (mine !== ticket) return;
        release();
        // The browser wants another tap first.
        if (err && err.name === 'NotAllowedError') unlocked = false;
        else wait();
        return;
      }
      order().take(id);
      saveOrder();
    } finally {
      if (mine === ticket) loading = false;
    }
  }

  function gapMs([lo, hi] = (scene && scenes[scene].gap) || gap) {
    return (lo + random() * (hi - lo)) * 1000;
  }

  /** Quiet for a while, then the next song. */
  function wait(ms = gapMs()) {
    clearTimeout(gapTimer);
    gapLeft = ms;
    gapStarted = Date.now();
    gapTimer = setTimeout(() => {
      gapTimer = null;
      gapLeft = 0;
      playNext();
    }, ms);
  }

  function stop() {
    ticket++;
    loading = false;
    clearTimeout(gapTimer);
    gapTimer = null;
    gapLeft = 0;
    if (audio) audio.pause();
    stopSpare();
    release();
  }

  function makePlayer() {
    const el = new Audio();
    el.addEventListener('ended', () => {
      if (el !== audio || !current) return;            // the silent clip, or a song left behind
      release();
      wait();
    });
    el.addEventListener('error', () => {
      if (el !== audio || !current || loading) return;  // a load that fails is handled where it starts
      release();
      wait();
    });
    return el;
  }

  function playSilence(el) {
    // Made once and kept: let go while the player is still reading it, it logs an error.
    silent = silent || silence();
    el.src = silent;
    const p = el.play();
    if (p) p.catch(() => {});
  }

  /** A short silent WAV: playing it inside a tap lets later songs start by themselves. */
  function silence() {
    const n = 800;
    const b = new DataView(new ArrayBuffer(44 + n));
    const text = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); b.setUint32(4, 36 + n, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true);
    b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true);
    b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true);
    text(36, 'data'); b.setUint32(40, n, true);
    for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
  }

  /** Must run inside a tap or key press. */
  function unlock() {
    if (unlocked || !enabled() || hidden() || typeof Audio === 'undefined') return;
    unlocked = true;
    if (!audio) {
      audio = makePlayer();
      audio.volume = 0.5;
      canFade = audio.volume === 0.5;
      if (scenes) spare = makePlayer();
    }
    if (!current) playSilence(audio);
    if (spare && !fades.has(spare)) playSilence(spare);
    if (!startDelay) playNext();
    else if (!current && !gapTimer && !loading) wait(gapMs(startDelay));
    fillCache();
  }

  function pauseForHidden() {
    if (gapTimer) {
      clearTimeout(gapTimer);
      gapTimer = null;
      gapLeft = Math.max(0, gapLeft - (Date.now() - gapStarted));
    }
    if (audio) audio.pause();
    stopSpare();
  }

  function resume() {
    if (!enabled() || !unlocked) return;
    if (current) {
      const p = audio.play();
      if (p) p.catch(() => { release(); unlocked = false; });
      if (!fits()) playNext();
    } else if (gapLeft > 0) wait(gapLeft);
    else playNext();
  }

  return {
    unlock,
    /** Start the quiet again with this [lo, hi] seconds; a song that is playing is left alone. */
    schedule(range) {
      if (enabled() && unlocked && !current && !loading) wait(gapMs(range));
    },
    /** The place changed. The song carries on if it belongs there too. */
    setScene(name) {
      if (!scenes || name === scene || !scenes[name]) return;
      scene = name;
      ticket++;             // a load for the old place is no longer wanted
      loading = false;
      clearTimeout(gapTimer);
      gapTimer = null;
      gapLeft = 0;
      if (unlocked && enabled() && !fits()) playNext();
    },
    /** Follow the Music switch. Safe to call from the switch's own click. */
    refresh() {
      if (!enabled()) { stop(); return; }
      if (!unlocked) { unlock(); return; }
      if (!current && !gapTimer) { playNext(); fillCache(); }
    },
    listen() {
      // pointerup, touchend, click and keydown all count as a tap to the browser.
      for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
        window.addEventListener(type, unlock, { capture: true, passive: true });
      }
      document.addEventListener('visibilitychange', () => (hidden() ? pauseForHidden() : resume()));
      window.addEventListener('online', () => { if (unlocked && enabled()) fillCache(); });
    },
    status: () => ({
      unlocked, current, scene, waiting: !!gapTimer, waitMs: gapTimer ? gapLeft : 0,
      time: audio ? audio.currentTime : 0, paused: audio ? audio.paused : true,
    }),
    element: () => audio,
    fillCache,
  };
}

/** The Credits list: each song with its author, source and licence. */
function creditsHtml(tracks) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const songs = tracks.map(t =>
    `<li><b>${esc(t.title)}</b> by ${esc(t.author)} (incompetech.com). ${link(t.source, 'Source')}. ` +
    `Licence: ${link(t.licenseUrl, t.license)}. Changes: ${esc(t.changes)}.</li>`).join('');
  return `<p><b>Music</b></p><ul>${songs}</ul>` +
    '<p><b>Sound effects</b></p><p>Made for this game with ElevenLabs, then trimmed and volume adjusted.</p>';
}

export { createShuffle, createMusic, creditsHtml };
