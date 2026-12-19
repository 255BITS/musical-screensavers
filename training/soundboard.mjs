// A scene as a sounding board. Ring the three entry points separately
// and measure the first wavefront along the illuminated material using an
// eight-neighbour travel-time graph. Only D sees the measured paths.
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { clamp } from '../src/random.js';
import { contactPoints, geometry } from '../src/radio/soundboard.js';
import { fileURLToPath } from 'node:url';
const w = 32,
  h = 18,
  n = w * h;
const canvas = createCanvas(w, h);
const c = canvas.getContext('2d');
c.imageSmoothingQuality = 'high';
const real = (v) => clamp(v, -1, 1);
function travel(sites, lane, rgb, light) {
  const times = new Float64Array(n).fill(Infinity),
    used = new Uint8Array(n);
  const source = Math.floor((h * sites[2 * lane + 1]) / 100) * w + Math.floor((w * sites[2 * lane]) / 100);
  times[source] = 0;
  for (let pass = 0; pass < n; pass++) {
    let i = -1;
    for (let j = 0; j < n; j++) if (!used[j] && (i < 0 || times[j] < times[i])) i = j;
    used[i] = 1;
    const x = i % w,
      y = Math.floor(i / w);
    for (let u = -1; u <= 1; u++)
      for (let v = -1; v <= 1; v++) {
        const j = i + v * w + u;
        if (x + u < 0 || x + u >= w || y + v < 0 || y + v >= h || used[j]) continue;
        const gap =
          Math.hypot(
            rgb[j * 4] - rgb[i * 4],
            rgb[j * 4 + 1] - rgb[i * 4 + 1],
            rgb[j * 4 + 2] - rgb[i * 4 + 2]
          ) / 255;
        // Lower tones travel more freely through shade. Bright filaments
        // favour the top voice. Colour boundaries slow all three.
        const l = 0.5 * (light[i] + light[j]);
        const resistance =
          lane === 0 ? 0.76 + 0.38 * l : lane === 1 ? 1.22 - 0.53 * l : 1.31 - 0.88 * Math.sqrt(l);
        const step = Math.hypot(u * (0.7 + lane * 0.063), v) * (resistance + gap * (0.85 + lane * 0.25));
        times[j] = Math.min(times[j], times[i] + step);
      }
  }
  const span = times.slice().sort()[Math.floor(n * 0.92)];
  return times.map((t) => Math.min(1, t / span));
}
function board(rgb, sites, all) {
  const at = (i) => i * 4;
  const light = Float64Array.from(
    { length: n },
    (_, i) => (0.25 * rgb[at(i)] + 0.61 * rgb[at(i) + 1] + 0.14 * rgb[at(i) + 2]) / 255
  );
  const time = [0, 1, 2].map((lane) => travel(sites, lane, rgb, light));
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = Math.floor(i / w);
    const a = x ? i - 1 : i,
      b = x < w - 1 ? i + 1 : i,
      d = y ? i - w : i,
      e = y < h - 1 ? i + w : i;
    const t = light[i],
      edge = Math.hypot(light[a] - light[b], light[d] - light[e]);
    const dx = time[0][b] - time[0][a],
      dy = time[0][e] - time[0][d];
    const levels = time.map((times, lane) => {
      const conduct =
        lane === 0 ? 0.84 - 1.3 * t : lane === 1 ? 0.59 - 1.89 * Math.abs(t - 0.42) : 1.66 * t - 0.57;
      return real(conduct + 0.64 * edge - 0.54 * times[i]);
    });
    all.push(
      ...geometry(sites, (x + 0.5) / w, (y + 0.5) / h, t, new Float32Array(16)),
      ...time.map((v) => 1.64 * v[i] - 0.82),
      ...levels,
      real(dx * 8.2),
      real(dy * 6)
    );
  }
}
const rows = [[], [], []];
const entries = Object.entries(contactPoints);
for (const [index, [name, sites]] of entries.entries()) {
  const picture = await loadImage(readFileSync('build/lab/' + name + '.webp'));
  c.drawImage(picture, 0, 0, w, h);
  // Withhold entire scenes at regular intervals in the programme.
  const group = index % 7 === 2 ? 1 : index % 7 === 5 ? 2 : 0;
  board(c.getImageData(0, 0, w, h).data, sites, rows[group]);
}
const sizes = rows.map((a) => a.length / 24);
const values = rows.flat();
if (!values.every((v) => Math.abs(v) <= 1)) throw Error('Invalid measurement');
const bytes = Buffer.from(Int8Array.from(values, (v) => Math.round(127 * v)).buffer);
const header = Buffer.alloc(16);
sizes.forEach((v, i) => header.writeUInt32LE(v, i * 4));
const dest = fileURLToPath(new URL('./soundboard-targets.bin.gz', import.meta.url));
writeFileSync(dest, gzipSync(Buffer.concat([header, bytes]), { level: 9 }));
console.log(entries.length, 'scenes, train/validation/test cells', sizes);
