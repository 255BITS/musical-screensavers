import { inflateSync } from 'three/addons/libs/fflate.module.js';

import { decodePairs } from './digits.js';

function base64(encoded) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded);
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Only unpack the models used in this visit. Keep support for direct
// uncompressed inputs used by the offline evaluation tools.
export function unpackModel(encoded) {
  if (!encoded.startsWith('~') && !encoded.startsWith('!')) return base64(encoded);
  const order = inflateSync((encoded[0] === '~' ? decodePairs : base64)(encoded.slice(1)));
  if (order.length % 4) throw Error('Invalid packed model');
  const bytes = new Uint8Array(order.length);
  const n = bytes.length / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) bytes[i * 4 + j] = order[j * n + i];
  return bytes;
}

// Integer keys for IEEE 754 words. Reverse the magnitude bits below
// zero so nearby values have nearby keys, even across zero. Applying the
// same operation twice returns the *exact* bits, including signed zero.
export function ordered(word) {
  return word ^ ((word >> 31) & 0x7fffffff);
}

// Given a reference, use only its exponent and leading fraction bit
// to visit nearby magnitudes consecutively. Relative changes in small
// weights tend to be larger. Stable counting sort makes the same order
// available at both ends without storing or transmitting a permutation.
export function magnitudeOrder(bytes) {
  if (bytes.length % 4) throw Error('Invalid weight reference');
  const n = bytes.length / 4;
  const offsets = new Uint32Array(513);
  const order = new Uint32Array(n);
  const bucket = (i) => ((bytes[4 * i + 3] & 127) << 2) | (bytes[4 * i + 2] >> 6);
  for (let i = 0; i < n; i++) offsets[bucket(i) + 1]++;
  for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1];
  for (let i = 0; i < n; i++) order[offsets[bucket(i)]++] = i;
  return order;
}

// A delta has one standalone reference from the same size class. No
// reference chains, and no need to load every model on the first frame.
export function groupDecoder(table) {
  const anchors = new Map();
  return (name) => {
    const entry = table[name];
    if (typeof entry === 'string') return unpackModel(entry);
    const [key, payload, mode] = entry;
    if (typeof table[key] !== 'string') throw Error('Invalid weight reference');
    if (!(entry.length === 2 || (entry.length === 3 && mode === 9))) throw Error('Invalid weight ordering');
    if (!anchors.has(key)) anchors.set(key, { base: unpackModel(table[key]) });
    const anchor = anchors.get(key);
    const { base } = anchor;
    const bytes = unpackModel(payload);
    if (base.length !== bytes.length || bytes.length % 4) throw Error('Invalid weight delta');
    const ref = new DataView(base.buffer, base.byteOffset, base.length);
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const order = mode === 9 ? (anchor.order ??= magnitudeOrder(base)) : null;
    const result = order ? new DataView(new ArrayBuffer(bytes.length)) : data;
    for (let i = 0; i < bytes.length; i += 4) {
      const at = order ? 4 * order[i / 4] : i;
      const code = data.getInt32(i, true);
      const delta = (code >>> 1) ^ -(code & 1);
      const value = ordered(ref.getInt32(at, true)) + delta;
      result.setInt32(at, ordered(value), true);
    }
    return new Uint8Array(result.buffer, result.byteOffset, result.byteLength);
  };
}
