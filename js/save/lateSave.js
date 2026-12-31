/**
 * The regular save of a packed world, squeezed by a worker and written when it
 * answers. One job at a time; while it runs, only the newest later one waits.
 *
 * A job is { id, text, wanted(), write(), done(ok) }: `wanted` says the world
 * may still be written by whoever asked, `write` saves it on the spot, `done`
 * hears how the write went. A job made stale by any write or removal of its
 * world is dropped unheard. Whenever the worker is in doubt, the save is done
 * on the spot.
 */
import { worldChanges, writeSqueezedWorld } from './worldStore.js';
import { headMatches } from './squeeze.js';

export const lateWait = { ms: 10000 };

const real = () => new Worker(new URL('./squeezeWorker.js', import.meta.url), { type: 'module' });

let make = null;
/** { w, answered }: the worker in use. */
let hand = null;
/** It would not start: not tried again this visit. */
let broken = false;
let running = null;
let waiting = null;
let asked = 0;

/** Tests give their own stand-in; null goes back to the real one. */
export function setSqueezeWorker(factory) {
  if (running) clearTimeout(running.timer);
  make = factory;
  hand = running = waiting = null;
  broken = false;
}

export const canSaveLater = () => !broken && (!!make || typeof Worker === 'function');

const fresh = (job) => worldChanges(job.id) === job.seen && job.wanted();

/** Write it, if it still should be, and say how that went. */
function settle(job, write) {
  let ok = true;
  try {
    if (!fresh(job)) return;
    const before = worldChanges(job.id);
    try {
      write();
    } catch (e) {
      console.warn('[blockbound] world save failed (quota?)', e);
      ok = false;
    }
    // Its own write must not make the newer one behind it look stale.
    if (waiting && waiting.id === job.id && waiting.seen === before) waiting.seen = worldChanges(job.id);
    job.done(ok);
  } catch (e) {
    console.warn('[blockbound] background save', e);
  }
}

/** Save what is in hand and in line on the spot: for each world, only the newest. */
function saveNow() {
  const [a, b] = [running, waiting];
  if (a) clearTimeout(a.timer);
  running = waiting = null;
  if (a && !(b && b.id === a.id && fresh(b))) settle(a, a.write);
  if (b) settle(b, b.write);
}

function drop() {
  if (!hand) return;
  const { w, answered } = hand;
  hand = null;
  if (!answered) broken = true;
  try { w.terminate(); } catch (_) {}
}

/** It failed or took too long. */
function fail(e) {
  e?.preventDefault?.();
  drop();
  saveNow();
}

function answer({ data }) {
  // Anything said, even too late, shows that it started.
  hand.answered = true;
  const job = running;
  if (!job || !data || data.n !== job.n) return;
  clearTimeout(job.timer);
  running = null;
  const { small } = data;
  settle(job, headMatches(small, job.text) ? () => writeSqueezedWorld(job.id, small) : job.write);
  const next = waiting;
  waiting = null;
  if (next) start(next);
}

function start(job) {
  running = job;
  try {
    if (!fresh(job)) {
      running = null;
      return;
    }
    if (!hand) {
      const w = make ? make() : real();
      hand = { w, answered: false };
      // A worker already given up on may still speak.
      const mine = (fn) => (e) => { if (hand && hand.w === w) fn(e); };
      w.onmessage = mine(answer);
      w.onerror = w.onmessageerror = mine(fail);
    }
    job.n = ++asked;
    job.timer = setTimeout(fail, lateWait.ms);
    hand.w.postMessage({ n: job.n, text: job.text });
  } catch (e) {
    console.warn('[blockbound] no background save', e);
    if (!hand) broken = true;
    fail();
  }
}

/** Ask for a background save. Only when canSaveLater(). */
export function saveLater(job) {
  job.seen = worldChanges(job.id);
  if (running) waiting = job;
  else start(job);
}

/** Before anything reads a world, picks another or leaves: nothing stays in the air. */
export function finishLate() {
  if (running) saveNow();
}
