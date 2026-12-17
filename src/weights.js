import { inflateSync } from 'three/addons/libs/fflate.module.js';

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
  if (!encoded.startsWith('!')) return base64(encoded);
  const order = inflateSync(base64(encoded.slice(1)));
  if (order.length % 4) throw Error('Invalid packed model');
  const bytes = new Uint8Array(order.length);
  const n = bytes.length / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) bytes[i * 4 + j] = order[j * n + i];
  return bytes;
}
