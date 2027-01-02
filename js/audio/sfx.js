'use strict';

// Recorded sound effects, the same file in every game. A sound picks one of its takes
// (never the same twice running) and bends pitch and level a little. The old made-up
// beep is passed in as the stand-in for a file that is missing.

const SFX_LATE_MS = 400;     // a clip still being read may start this late, no later
const SFX_REPEAT_MS = 40;    // one sound asked for twice at once plays once

// `voices` caps how many sound at once. A clip with a higher `priority` is never dropped
// for a lower one; among equals the oldest gives way.
function createSfx({ clips, context, random = Math.random, voices = Infinity }) {
  let sounding = [];
  const bytes = new Map();     // file -> promise of its bytes
  const buffers = new Map();   // file -> decoded sound
  const decoding = new Map();
  const bad = new Set();
  const lastFile = {};
  const lastAt = {};

  function load(file) {
    if (!bytes.has(file)) {
      bytes.set(file, typeof fetch === 'function'
        ? fetch(file).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null)
        : Promise.resolve(null));
    }
    return bytes.get(file);
  }

  function decode(ctx, file) {
    if (!decoding.has(file)) {
      decoding.set(file, load(file).then(data => data && new Promise((done, no) => {
        const p = ctx.decodeAudioData(data.slice(0), done, no);
        if (p) p.then(done, no);
      })).catch(() => null).then(buf => {
        if (buf) buffers.set(file, buf);
        else { bad.add(file); bytes.delete(file); decoding.delete(file); }
        return buf;
      }));
    }
    return decoding.get(file);
  }

  /** Room for one more sound of this priority? Stops the least wanted if need be. */
  function room(now, priority) {
    sounding = sounding.filter(v => v.until > now);
    if (sounding.length < voices) return true;
    const least = sounding.reduce((a, b) => (b.priority < a.priority ? b : a));
    if (least.priority > priority) return false;
    if (least.src.stop) least.src.stop();
    sounding.splice(sounding.indexOf(least), 1);
    return true;
  }

  function start(ctx, clip, file, delay) {
    const priority = clip.priority || 0;
    if (voices < Infinity && !room(ctx.currentTime, priority)) return;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffers.get(file);
    src.playbackRate.value = 1 + (random() * 2 - 1) * clip.bend;
    gain.gain.value = clip.gain * (1 + (random() * 2 - 1) * 0.15);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
    if (voices < Infinity) sounding.push({ src, priority, until: ctx.currentTime + delay + (src.buffer.duration || 1) });
  }

  return {
    /** Fetch the files early; they are decoded once there has been a tap. */
    preload() {
      for (const clip of Object.values(clips)) clip.files.forEach(load);
    },
    play(name, standIn) {
      const ctx = context();
      if (!ctx) return;                     // Sounds are off, or there is no audio
      const now = Date.now();
      if (lastAt[name] && now - lastAt[name] < SFX_REPEAT_MS) return;
      lastAt[name] = now;
      const clip = clips[name];
      const good = clip ? clip.files.filter(f => !bad.has(f)) : [];
      if (!good.length || !ctx.createBufferSource) {
        if (standIn) standIn();
        return;
      }
      // Get every take ready, not only the one about to play.
      good.forEach(f => decode(ctx, f));
      const pool = good.length > 1 ? good.filter(f => f !== lastFile[name]) : good;
      const ready = pool.filter(f => buffers.has(f));
      const from = ready.length ? ready : pool;
      const file = from[Math.floor(random() * from.length)];
      lastFile[name] = file;
      const delay = clip.delay || 0;
      if (buffers.has(file)) { start(ctx, clip, file, delay); return; }
      decode(ctx, file).then(buf => {
        if (!buf) { if (standIn) standIn(); return; }
        const late = (Date.now() - now) / 1000;
        if (late * 1000 < SFX_LATE_MS) start(ctx, clip, file, Math.max(0, delay - late));
      });
    },
  };
}

export { createSfx };
