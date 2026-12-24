// The drawn shape of a title for the scene to build with: how far every texel
// is from the edge of a stroke, where it lies across and along it, and which
// letter it is. The words themselves and the recording id stay in the player.
export const plateEm = 56; // texels per em
export const homesCount = 2048;
const field = 72; // texels per em in field.js
const margin = 0.35;
// Distances of +-reach ems fill the range of a byte.
export const reach = 0.25;

const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));

export function plate(page, serial, name) {
  const { marks, field: made, width } = page;
  const rows = page.rows.length;
  const high = 1.45 + 1.06 * (rows - 1);
  const w = Math.min(4096, Math.ceil((width + 2 * margin) * plateEm)),
    h = Math.ceil(high * plateEm);
  const data = new Uint8Array(w * h * 4);
  const best = new Float32Array(w * h).fill(-9);
  const table = made.table;
  let before = 0;
  const all = Math.max(0.01, made.total);
  made.plates.forEach((p, i) => {
    const wide = table[4 * i + 1],
      // Plate texel (0, base) is the left end of the baseline of the letter.
      left = marks[i].x - wide / 2 - 30 / field,
      foot = marks[i].y;
    const x0 = Math.max(0, Math.floor((left + margin) * plateEm)),
      x1 = Math.min(w, Math.ceil((left + p.w / field + margin) * plateEm));
    for (let y = 0; y < h; y++) {
      const up = high / 2 + 0.32 - (y + 0.5) / plateEm; // ems above the middle baseline
      const v = p.base - (up - foot) * field - 0.5;
      const v0 = Math.floor(v);
      if (v0 < 0 || v0 + 1 >= p.h) continue;
      for (let x = x0; x < x1; x++) {
        const u = ((x + 0.5) / plateEm - margin - left) * field - 0.5,
          u0 = Math.floor(u);
        if (u0 < 0 || u0 + 1 >= p.w) continue;
        const a = 4 * (v0 * p.w + u0),
          b = a + 4 * p.w,
          fu = u - u0,
          fv = v - v0;
        const d =
          (p.data[a] * (1 - fu) + p.data[a + 4] * fu) * (1 - fv) + (p.data[b] * (1 - fu) + p.data[b + 4] * fu) * fv;
        const at = y * w + x;
        if (d <= best[at]) continue;
        best[at] = d;
        const near = 4 * (Math.round(v) * p.w + Math.round(u));
        data[4 * at] = byte(127.5 + (127.5 * d) / reach);
        data[4 * at + 1] = byte(127.5 + 63.75 * p.data[near + 1]);
        data[4 * at + 2] = byte((255 * (before + Math.max(0, p.data[near + 2]))) / all);
        data[4 * at + 3] = Math.min(255, i);
      }
    }
    before += p.total;
  });
  // Places inside the ink, evenly spread, in the order in which a pen gets there.
  const ink = [];
  for (let i = 0; i < best.length; i++) if (best[i] > 0.012) ink.push(i);
  const homes = new Float32Array(homesCount * 4);
  if (ink.length) {
    const picks = Array.from({ length: homesCount }, (_, k) => ink[Math.floor(((k * 0.6180339887) % 1) * ink.length)]);
    picks.sort((a, b) => data[4 * a + 2] - data[4 * b + 2] || a - b);
    picks.forEach((at, k) =>
      homes.set(
        [
          ((at % w) + 0.5) / plateEm - margin,
          high / 2 + 0.32 - (Math.floor(at / w) + 0.5) / plateEm,
          data[4 * at + 2] / 255,
          data[4 * at + 3],
        ],
        4 * k
      )
    );
  }
  return { type: 'midwinter-words', name, serial, w, h, rows, width, high, letters: marks.length, data, homes };
}
