// Two printable characters hold thirteen bits. Exclude quotes, backslash
// and '<' so the result can live verbatim in a script or JSON string.
export const digits = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))
  .filter((c) => !['"', "'", '\\', '<'].includes(c))
  .join('');
const index = new Int16Array(128).fill(-1);
for (let i = 0; i < digits.length; i++) index[digits.charCodeAt(i)] = i;

export function decodePairs(encoded) {
  const bytes = new Uint8Array(Math.floor((encoded.length * 13) / 16));
  let bits = 0,
    word = 0,
    offset = 0;
  for (let i = 0; i < encoded.length; i += 2) {
    const pair = i + 1 < encoded.length;
    const a = index[encoded.charCodeAt(i)],
      b = pair ? index[encoded.charCodeAt(i + 1)] : 0;
    const code = a + 91 * b;
    if (!(a >= 0 && b >= 0 && code < (pair ? 8192 : 64))) throw Error('Invalid packed digit');
    word |= code << bits;
    bits += pair ? 13 : 6;
    while (bits >= 8) {
      bytes[offset++] = word & 255;
      bits -= 8;
      word >>>= 8;
    }
  }
  if (word || offset !== bytes.length || Math.ceil((offset * 16) / 13) !== encoded.length)
    throw Error('Invalid packed tail');
  return bytes;
}
