/**
 * The quiet bed between pieces, made on the spot so that it never repeats: wind
 * and birds by day, crickets at night, drips in a cave, rain when it rains.
 * All very quiet, and part of the Sounds switch.
 */

const NOISE_SECONDS = 12;

/** How loud each part should be for where he is. Pure. */
export function mixFor({ inWorld, night, underground, rain = 0, snow = 0 }) {
  const off = { wind: 0, birds: 0, crickets: 0, drips: 0, rain: 0 };
  if (!inWorld) return off;
  if (underground) return { ...off, wind: 0.004, drips: 1 };
  const wet = Math.max(0, Math.min(1, rain));
  const calm = 1 - wet;
  return {
    wind: 0.014 + 0.012 * Math.min(1, snow),
    birds: night || snow > 0.3 ? 0 : calm,
    crickets: night && snow <= 0.3 ? calm : 0,
    drips: 0,
    rain: 0.05 * wet,
  };
}

export function createAmbience({ context, random = Math.random }) {
  let ctx = null;
  let master = null;
  let wind = null;
  let rain = null;
  let mix = mixFor({ inWorld: false });
  let nextBird = 0;
  let nextChirp = 0;
  let nextDrip = 0;
  let nextGust = 0;
  const count = { birds: 0, crickets: 0, drips: 0 };

  const between = (lo, hi) => lo + random() * (hi - lo);

  function noiseSource(type, freq, q) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    return { filter, gain };
  }

  function build(c) {
    ctx = c;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    wind = noiseSource('lowpass', 400, 0.6);
    rain = noiseSource('bandpass', 2400, 0.4);
  }

  /** One short sine note, sliding from f0 to f1, with an optional echo. */
  function note(at, f0, f1, dur, loud, echo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(loud, at + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(master);
    if (echo) {
      const delay = ctx.createDelay(1);
      const back = ctx.createGain();
      delay.delayTime.value = echo;
      back.gain.value = 0.35;
      g.connect(delay);
      delay.connect(back);
      back.connect(master);
      back.connect(delay);
      o.onended = () => setTimeout(() => { back.disconnect(); delay.disconnect(); }, 2500);
    }
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** A bird says a few quick notes; no two songs are the same. */
  function bird(now) {
    let at = now + 0.05;
    const base = between(2200, 3800);
    const loud = between(0.006, 0.016);
    const notes = 2 + Math.floor(random() * 5);
    for (let i = 0; i < notes; i++) {
      const dur = between(0.05, 0.14);
      const f = base * between(0.85, 1.2);
      note(at, f, f * between(0.75, 1.35), dur, loud);
      at += dur + between(0.02, 0.09);
    }
    count.birds++;
  }

  function cricket(now) {
    const pulses = 3 + Math.floor(random() * 4);
    const f = between(4100, 4700);
    const loud = between(0.003, 0.007);
    for (let i = 0; i < pulses; i++) note(now + 0.05 + i * 0.045, f, f, 0.022, loud);
    count.crickets++;
  }

  function drip(now) {
    const f = between(900, 2000);
    note(now + 0.05, f, f * 1.7, between(0.06, 0.1), between(0.012, 0.03), between(0.18, 0.34));
    count.drips++;
  }

  return {
    /** Call often. `where` is what mixFor takes; `live` is false while Sounds are off or the page is hidden. */
    update(where, live) {
      const c = live ? context() : ctx;
      if (!c) return;
      if (!ctx) {
        if (!live || !where.inWorld || !c.createBiquadFilter) return;
        build(c);
      }
      mix = live ? mixFor(where) : mixFor({ inWorld: false });
      const now = ctx.currentTime;
      // Hidden or switched off: straight to silence, nothing left humming.
      master.gain.setTargetAtTime(live && where.inWorld ? 1 : 0, now, live ? 1.5 : 0.05);
      rain.gain.gain.setTargetAtTime(mix.rain, now, 1);
      if (now >= nextGust) {
        const gust = between(0.4, 1.4);
        wind.gain.gain.setTargetAtTime(mix.wind * gust, now, 2.5);
        wind.filter.frequency.setTargetAtTime(between(220, 620), now, 3);
        nextGust = now + between(3, 9);
      }
      if (!live) return;
      if (mix.birds > 0 && now >= nextBird) {
        if (nextBird) bird(now);
        nextBird = now + between(4, 16) / mix.birds;
      }
      if (mix.crickets > 0 && now >= nextChirp) {
        if (nextChirp) cricket(now);
        nextChirp = now + between(0.5, 2.6);
      }
      if (mix.drips > 0 && now >= nextDrip) {
        if (nextDrip) drip(now);
        nextDrip = now + between(2.5, 11);
      }
    },
    status: () => ({ built: !!ctx, mix: { ...mix }, count: { ...count }, level: master ? master.gain.value : 0 }),
  };
}
