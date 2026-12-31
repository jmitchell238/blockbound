/**
 * CRC-32 as 8 hex digits, for noticing that saved or backed up text has been
 * damaged. It stands alone so that both backup.js and squeeze.js can use it
 * without importing each other's neighbours.
 */
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function checksumBytes(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

/** The checksum of the text as UTF-8. Backup files depend on it: never change it. */
export const checksum = (text) => checksumBytes(new TextEncoder().encode(text));
