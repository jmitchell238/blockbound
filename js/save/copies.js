/**
 * Spare copies of a world, made before the debug menu changes anything.
 *
 * They live in IndexedDB, apart from the saves in localStorage, so a copy can
 * never crowd out the real save. At most one automatic copy and three slots per
 * world, each gzipped where the browser can. One more, NEW_SLOT, holds the world
 * as it was before new things were put into it (js/session/newThings.js).
 */
export const NEW_SLOT = 'new';
export const COPY_SLOTS = ['auto', '1', '2', '3', NEW_SLOT];

const DB = 'blockbound-copies';
const STORE = 'copies';

function request(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      // Only a finished transaction means it is really on disk.
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || req.error); };
    };
  });
}

const indexed = {
  get: (key) => request('readonly', s => s.get(key)),
  set: (key, value) => request('readwrite', s => s.put(value, key)),
  del: (key) => request('readwrite', s => s.delete(key)),
};

let store = indexed;
/** Tests keep the copies in memory. */
export function setCopyStore(next) {
  store = next || indexed;
}

const keyOf = (worldId, slot) => worldId + '|' + slot;

const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

async function pack(text) {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream !== 'function') return { gz: false, data: bytes };
  return { gz: true, data: await pipe(bytes, new CompressionStream('gzip')) };
}

async function unpack(rec) {
  const bytes = rec.gz ? await pipe(rec.data, new DecompressionStream('gzip')) : rec.data;
  return new TextDecoder().decode(bytes);
}

/**
 * Keep `payload` (the world's save text) in a slot, and read it back to be sure.
 * @returns {Promise<{ok:boolean, size?:number, why?:string}>}
 */
export async function putCopy(worldId, slot, payload, stats) {
  if (!worldId || !COPY_SLOTS.includes(slot)) return { ok: false, why: 'There is no world to copy' };
  const key = keyOf(worldId, slot);
  let old;
  try {
    old = await store.get(key);
    const { gz, data } = await pack(payload);
    await store.set(key, { at: Date.now(), gz, data, stats });
    const back = await store.get(key);
    if (!back || await unpack(back) !== payload) throw new Error('copy does not match');
    return { ok: true, size: data.length };
  } catch (e) {
    console.warn('[blockbound] copy failed', e);
    try { if (old) await store.set(key, old); else await store.del(key); } catch (_) {}
    const full = e && /quota/i.test(e.name + ' ' + e.message);
    return { ok: false, why: full ? 'This device is out of room, so no copy could be made' : 'A safety copy could not be made on this device' };
  }
}

/** { at, size, stats, payload } or null. */
export async function getCopy(worldId, slot) {
  try {
    const rec = await store.get(keyOf(worldId, slot));
    if (!rec) return null;
    return { at: rec.at, size: rec.data.length, stats: rec.stats, payload: await unpack(rec) };
  } catch (e) {
    console.warn('[blockbound] copy unreadable', e);
    return null;
  }
}

/** slot -> { at, size } or null. */
export async function listCopies(worldId) {
  const out = {};
  for (const slot of COPY_SLOTS) {
    try {
      const rec = await store.get(keyOf(worldId, slot));
      out[slot] = rec ? { at: rec.at, size: rec.data.length } : null;
    } catch (_) {
      out[slot] = null;
    }
  }
  return out;
}

export async function dropCopy(worldId, slot) {
  try { await store.del(keyOf(worldId, slot)); } catch (_) {}
}

/** A deleted world takes its copies with it. */
export async function dropWorldCopies(worldId) {
  for (const slot of COPY_SLOTS) await dropCopy(worldId, slot);
}
