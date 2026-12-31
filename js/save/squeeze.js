/**
 * Makes a world's save text take less of the device's small storage, and gives
 * it back exactly. No DOM or storage.
 *
 * The squeezed form is `Z1.<bytes in>.<bytes packed>.<checksum>.<data>`. A
 * plain save starts with `{`, so the two cannot be mixed up. The data is the
 * UTF-8 text packed the LZ4 block way (repeats become "copy from a little way
 * back"), then written 15 bits to a character, because storage counts
 * characters and not bytes.
 *
 * These are the children's worlds: unsqueeze trusts nothing it is given, and
 * throws rather than return text that might differ from what was saved.
 */
import { checksumBytes } from './checksum.js';

const HEAD = /^Z1\.(0|[1-9]\d{0,7})\.([1-9]\d{0,7})\.([0-9a-f]{8})\./;

/** More than a device holds, so damaged lengths cannot ask for endless memory. */
const MAX_BYTES = 60e6;

/** A repeat shorter than this costs more to note down than to write out. */
const MIN_MATCH = 4;
/** How far back a repeat may start: the offset is two bytes. */
const WINDOW = 65535;
/** Earlier places tried for each repeat. More squeezes a little better, slower. */
const DEPTH = 8;

const BITS = 15;
/** Added to every 15 bit value, to keep clear of control characters. */
const BASE = 32;
const TOP = BASE + (1 << BITS) - 1;
/** Characters turned into a string at once; too many overflow the call stack. */
const CHUNK = 8192;

export const isSqueezed = (stored) => typeof stored === 'string' && stored.startsWith('Z1.');

// ------------------------------------------------------------- squeezing

/**
 * The LZ4 block form: a run of sequences, each a token, some bytes as they are,
 * then how far back to copy from and how much. The last has no copy.
 */
function pack(src) {
  const n = src.length;
  const out = new Uint8Array(n + (n >> 7) + 64);
  let size = 0;
  /** Where the bytes not yet written start. */
  let start = 0;

  // Places that began with the same four bytes, newest first, as linked lists.
  const newest = new Int32Array(65536).fill(-1);
  const earlier = new Int32Array(n);
  const remember = (at) => {
    const four = src[at] | (src[at + 1] << 8) | (src[at + 2] << 16) | (src[at + 3] << 24);
    const hash = Math.imul(four, 2654435761) >>> 16;
    const before = newest[hash];
    earlier[at] = before;
    newest[hash] = at;
    return before;
  };

  // A token holds up to 15 of a length; the rest follows in bytes of up to 255.
  const putRest = (length) => {
    if (length < 15) return;
    let left = length - 15;
    for (; left >= 255; left -= 255) out[size++] = 255;
    out[size++] = left;
  };
  const putSequence = (end, match, offset) => {
    const plain = end - start;
    const copied = match ? match - MIN_MATCH : 0;
    out[size++] = (Math.min(plain, 15) << 4) | Math.min(copied, 15);
    putRest(plain);
    out.set(src.subarray(start, end), size);
    size += plain;
    if (!match) return;
    out[size++] = offset & 255;
    out[size++] = offset >> 8;
    putRest(copied);
  };

  let at = 0;
  while (at < n - MIN_MATCH) {
    let from = remember(at);
    let best = 0;
    let offset = 0;
    for (let tries = 0; tries < DEPTH && from >= 0 && at - from <= WINDOW; tries++) {
      // Only worth counting if it could beat the best so far.
      if (src[from + best] === src[at + best]) {
        let length = 0;
        while (at + length < n && src[from + length] === src[at + length]) length++;
        if (length > best) {
          best = length;
          offset = at - from;
          if (at + length === n) break;
        }
      }
      from = earlier[from];
    }
    if (best < MIN_MATCH) {
      at++;
      continue;
    }
    putSequence(at, best, offset);
    const end = at + best;
    for (at++; at < end && at < n - MIN_MATCH; at++) remember(at);
    at = start = end;
  }
  putSequence(n, 0, 0);
  return out.subarray(0, size);
}

/** Bytes as characters of 15 bits each, never a surrogate. */
function toChars(bytes) {
  const parts = [];
  const codes = new Uint16Array(CHUNK);
  let used = 0;
  let held = 0;
  let bits = 0;
  const put = (value) => {
    codes[used++] = BASE + value;
    if (used < CHUNK) return;
    parts.push(String.fromCharCode.apply(null, codes));
    used = 0;
  };
  for (let i = 0; i < bytes.length; i++) {
    held = (held << 8) | bytes[i];
    bits += 8;
    if (bits < BITS) continue;
    bits -= BITS;
    put(held >> bits);
    held &= (1 << bits) - 1;
  }
  if (bits) put(held << (BITS - bits));
  parts.push(String.fromCharCode.apply(null, codes.subarray(0, used)));
  return parts.join('');
}

export function squeeze(text) {
  const src = new TextEncoder().encode(text);
  const packed = pack(src);
  return `Z1.${src.length}.${packed.length}.${checksumBytes(src)}.${toChars(packed)}`;
}

/**
 * A quick look at what a worker sent back: was it made from this text, and is it
 * all there? The worker has already proved it unsqueezes; doing that again on
 * the page would cost what the worker is there to save.
 */
export function headMatches(stored, text) {
  const head = typeof stored === 'string' && HEAD.exec(stored);
  if (!head) return false;
  const src = new TextEncoder().encode(text);
  return Number(head[1]) === src.length && head[3] === checksumBytes(src)
    && stored.length - head[0].length === Math.ceil(Number(head[2]) * 8 / BITS);
}

// ------------------------------------------------------------- unsqueezing

const must = (ok) => { if (!ok) throw new Error('squeezed text is damaged'); };

/** The bytes back from the characters after `first`, which must be exactly enough. */
function fromChars(stored, first, size) {
  must(stored.length - first === Math.ceil(size * 8 / BITS));
  const out = new Uint8Array(size);
  let made = 0;
  let held = 0;
  let bits = 0;
  for (let i = first; i < stored.length; i++) {
    const code = stored.charCodeAt(i);
    must(code >= BASE && code <= TOP);
    held = (held << BITS) | (code - BASE);
    bits += BITS;
    while (bits >= 8 && made < size) {
      bits -= 8;
      out[made++] = held >> bits;
    }
    held &= (1 << bits) - 1;
  }
  // The spare bits of the last character are always empty.
  must(held === 0);
  return out;
}

/** Undo pack(). Every length and offset is checked before it is used. */
function unpack(packed, size) {
  const out = new Uint8Array(size);
  let at = 0;
  let made = 0;
  const next = () => {
    must(at < packed.length);
    return packed[at++];
  };
  const length = (inToken) => {
    let total = inToken;
    if (inToken < 15) return total;
    let more;
    do {
      more = next();
      total += more;
      must(total <= size);
    } while (more === 255);
    return total;
  };
  for (;;) {
    const token = next();
    const plain = length(token >> 4);
    must(at + plain <= packed.length && made + plain <= size);
    out.set(packed.subarray(at, at + plain), made);
    at += plain;
    made += plain;
    // Only the last sequence ends here, with nothing to copy.
    if (at === packed.length) {
      must((token & 15) === 0 && made === size);
      return out;
    }
    const low = next();
    const offset = low | (next() << 8);
    const match = length(token & 15) + MIN_MATCH;
    must(offset > 0 && offset <= made && made + match <= size);
    // One at a time: a copy may run on into what it has just made.
    for (const end = made + match; made < end; made++) out[made] = out[made - offset];
  }
}

/** The text exactly as it was given to squeeze(). Throws on any damage. */
export function unsqueeze(stored) {
  must(typeof stored === 'string');
  const head = HEAD.exec(stored);
  must(head);
  const size = Number(head[1]);
  const packedSize = Number(head[2]);
  // No packed byte can stand for more than 255.
  must(size <= MAX_BYTES && packedSize <= MAX_BYTES && size <= packedSize * 255);
  const bytes = unpack(fromChars(stored, head[0].length, packedSize), size);
  must(checksumBytes(bytes) === head[3]);
  // ignoreBOM: a mark at the start is part of the text and must stay.
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}
