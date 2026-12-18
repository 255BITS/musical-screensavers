// Count the actual particles in small cells in units of one ninth of
// an em. A single nib serves the whole cell, including subscripts and
// overhangs. No guessed outline or font raster is used to move points.
const signed = (x) => Math.max(-1, Math.min(1, x));
export function grains(em, mark) {
  const [advance, , , w, h] = mark.dims;
  return Math.min(
    mark.xy.length >> 1,
    Math.ceil(62 + em * em * (mark.shaped ? 0.35 * advance : 0.59 * w * h))
  );
}

export function pressure(mark, count) {
  const {
    xy,
    dims: [advance, x, y, w, h],
  } = mark;
  const pitch = 9;
  const width = 6 + Math.ceil(advance * pitch);
  const height = 18;
  const size = width * height;
  const weight = new Float32Array(size * 6);
  const address = new Uint32Array(count);
  const sites = [];
  for (let i = 0; i < count; i++) {
    const j = mark.shaped ? 2 * Math.floor((i * (xy.length / 2)) / count) : 2 * i;
    const u = 3 + pitch * (x + w * xy[j]),
      v = 12 + pitch * (y + h * xy[j + 1]);
    const col = Math.max(1, Math.min(width - 2, Math.floor(u)));
    const row = Math.max(1, Math.min(height - 2, Math.floor(v)));
    const dx = signed(2 * (u - col) - 1),
      dy = signed(2 * (v - row) - 1);
    const k = (address[i] = row * width + col);
    const p = 6 * k;
    if (weight[p]++ === 0) sites.push(k);
    weight[p + 1] += dx;
    weight[p + 2] += dy;
    weight[p + 3] += dx * dx;
    weight[p + 4] += dy * dy;
    weight[p + 5] += dx * dy;
  }
  const ink = count / Math.max(1, pitch * pitch * w * h * (mark.shaped ? advance : 1));
  function inputs(k, buffer) {
    let p = 0;
    for (let j = -width; j <= width; j += width) {
      for (let i = -1; i <= 1; i++) {
        const n = weight[(k + j + i) * 6];
        buffer[p++] = (2 * n) / (n + 0.92 * ink + 0.5) - 1;
      }
    }
    const n = k * 6;
    const scale = 1 / (weight[n] + 0.35);
    buffer[9] = signed(1.75 * scale * weight[n + 1]);
    buffer[10] = signed(1.75 * scale * weight[n + 2]);
    buffer[11] = signed(3.3 * scale * weight[n + 3] - 1);
    buffer[12] = signed(3.3 * scale * weight[n + 4] - 1);
    buffer[13] = signed(3 * scale * weight[n + 5]);
    buffer[14] = signed((Math.floor(k / width) - 8.5) * 0.26);
    buffer[15] = signed((((k % width) - 2.5) / (advance * pitch)) * 2 - 1);
    return buffer;
  }
  return { width, pitch, sites, size, address, inputs };
}
