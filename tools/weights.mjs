import { constants, deflateRawSync } from 'node:zlib';

// Group equal-significance bytes of adjacent floats before DEFLATE.
// The original header and weights round-trip exactly, including the prior.
export function packModel(bytes) {
  if (bytes.length % 4) throw Error('Expected a four-byte aligned model');
  const order = Buffer.allocUnsafe(bytes.length);
  const n = bytes.length / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) order[j * n + i] = bytes[i * 4 + j];
  // Short Huffman blocks separate near-random mantissas from the much
  // narrower exponent distribution. Reuse the same lossless viewer decoder.
  const packed = deflateRawSync(order, { strategy: constants.Z_HUFFMAN_ONLY, memLevel: 5 });
  return '!' + packed.toString('base64');
}
