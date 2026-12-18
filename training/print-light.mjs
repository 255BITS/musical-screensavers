// Retain 16 signed conditions and 8 responses from each crop. Nothing in
// training needs the raw picture, recording, glyph name or track title.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { aperture, daylight, meter, incident } from '../src/transport/light.js';
import { grains, pressure } from '../src/transport/pressure.js';
import { installAlphabet, letter } from '../src/transport/press.js';
import { random, shuffled } from '../src/random.js';

function notebook(name) {
  const groups = [[], [], [], []];
  return {
    add(part, x, y) {
      assert.equal(x.length, 16);
      assert.equal(y.length, 8);
      for (const n of [...x, ...y]) {
        assert.ok(Number.isFinite(n));
        groups[part].push(Math.max(-127, Math.min(127, Math.round(n * 127))));
      }
    },
    write() {
      const n = groups.map((a) => a.length / 24);
      const buf = Buffer.alloc(16);
      n.forEach((count, i) => buf.writeUInt32LE(count, 4 * i));
      const all = Buffer.concat([buf, ...groups.map((a) => Buffer.from(a))]);
      console.log(name, n, 'rows');
      writeFileSync('training/' + name + '-targets.bin.gz', gzipSync(all, { level: 9 }));
    },
  };
}

// Look at the entire exported mark for the training example. At show time
// the generator only sees statistics from the smaller set of active grains.
// A soft disk measures the local normal, tangent and pressure at two scales.
function nib(mark, sheet, k) {
  const {
    xy,
    dims: [, x, y, w, h],
  } = mark;
  const { width, pitch } = sheet;
  const col = (k % width) - 2.5,
    row = Math.floor(k / width) - 11.5;
  let mass = 0,
    mx = 0,
    my = 0,
    cxx = 0,
    cxy = 0,
    cyy = 0,
    near = 0,
    core = 0;
  for (let i = 0; i < xy.length; i += 2) {
    const dx = (x + w * xy[i]) * pitch - col;
    const dy = (y + h * xy[i + 1]) * pitch - row;
    const d = dx * dx + dy * dy;
    if (d > 5.7) continue;
    const l = Math.exp(-1.84 * d);
    const t = 0.71 * l + 0.29 * Math.exp(-0.75 * d);
    mass += t;
    near += l;
    core += l * l;
    mx += t * dx;
    my += t * dy;
    cxx += t * dx * dx;
    cyy += t * dy * dy;
    cxy += t * dx * dy;
  }
  const full = Math.max(1, mass);
  mx /= full;
  my /= full;
  cxx = cxx / full - mx * mx;
  cyy = cyy / full - my * my;
  cxy = cxy / full - mx * my;
  const size = 1 / (cxx + cyy + 0.06);
  const tx = (cxx - cyy) * size,
    ty = 2 * cxy * size;
  const weight = xy.length / 2 / Math.max(1, pitch * pitch * w * h);
  return [
    -2.35 * mx,
    -2.35 * my,
    1.48 * tx,
    1.56 * ty,
    (2 * near) / (near + weight * 1.47) - 1,
    2.24 * Math.hypot(mx, my) - 0.58,
    1.36 * Math.hypot(tx, ty) - 0.57,
    (3.72 * core) / (near + 0.1) - 2,
  ];
}

function hairlines() {
  const samples = notebook('hairline');
  const rng = random(103);
  installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
  const codes = shuffled(
    Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)),
    rng
  );
  for (const roman of [true, false]) {
    for (const [i, code] of codes.entries()) {
      const part = !roman ? 3 : i < 70 ? 0 : i < 82 ? 1 : 2;
      const mark = letter(code, roman);
      const labels = new Map();
      for (const em of roman ? [32, 48, 40] : [48]) {
        const sheet = pressure(mark, grains(em, mark));
        for (const k of sheet.sites) {
          if (!labels.has(k)) labels.set(k, nib(mark, sheet, k));
          samples.add(part, sheet.inputs(k, new Float32Array(16)), labels.get(k));
        }
      }
    }
  }
  samples.write();
}

function read(encoded) {
  // The motion recorder stores 80 by 45 RGB with y up.
  const frame = Buffer.from(encoded, 'base64');
  assert.equal(frame.length, 10800);
  const values = new Uint8Array(128 * 72 * 4);
  for (let j = 0; j < 72; j++) {
    for (let i = 0; i < 128; i++) {
      const from = 3 * (Math.floor(((j + 0.5) * 45) / 72) * 80 + Math.floor(((i + 0.5) * 80) / 128));
      values.set(frame.subarray(from, from + 3), 4 * (j * 128 + i));
    }
  }
  return daylight(meter(values, true));
}

function landing(now, later) {
  // A quiet area that stays quiet over the next shot scores best. A
  // printable margin close to a light also needs less travelling ink.
  const [mean, peak, noise, detail, warm, cross, slope, vertical, sides, x, y, width, dx, dy, source, flame] =
    now.values;
  const next = later.values;
  const veil = 0.56 * peak + 0.35 * mean + 0.29 * noise + 0.27 * detail;
  const motion =
    0.39 * Math.abs(next[0] - mean) + 0.23 * Math.abs(next[1] - peak) + 0.22 * Math.abs(next[3] - detail);
  const still = 0.27 * next[0] + 0.16 * next[1] + 0.18 * next[2] + 0.15 * next[3];
  const center = 1 - Math.min(1, 1.65 * Math.hypot(x, y));
  return [
    -0.58 * veil -
      0.33 * still -
      0.49 * center -
      0.29 * motion +
      0.23 * source -
      0.12 * Math.abs(dx) -
      0.14 * Math.abs(dy),
    0.62 * cross + 0.34 * slope - 0.24 * dx - 0.13 * vertical,
    0.52 * sides - 0.26 * vertical + 0.43 * dy - 0.18 * width,
    0.71 * veil + 0.36 * still + 0.26 * motion,
    0.72 * dx + 0.38 * slope + 0.28 * now.cx - 0.27 * x,
    0.54 * warm + 0.76 * flame + 0.18 * next[4],
    0.56 * source - 0.22 * peak + 0.46 * dy - 0.28 * y + 0.25 * warm,
    0.62 * dy + 0.54 * vertical + 0.24 * source + 0.37 * motion - 0.21 * detail,
  ];
}

// Reference lighting from two successive exposures. Use a wider
// neighbourhood than the 5x5 samples available to the live generator.
// Energy and direction inform specular highlights on the stroke. Only
// the trained generator sees the live meter, never this future frame.
function glaze(now, later, x, y) {
  let r = 0,
    g = 0,
    b = 0,
    u = 0,
    v = 0,
    light = 0,
    noise = 0,
    shine = 0,
    weight = 0,
    area = 0;
  const cx = Math.floor(x * 32),
    cy = Math.floor(y * 18);
  for (const [frame, s] of [
    [now, 0.78],
    [later, 0.22],
  ]) {
    for (let j = Math.max(cy - 3, 0); j <= Math.min(17, cy + 3); j++) {
      for (let i = Math.max(cx - 3, 0); i <= Math.min(31, cx + 3); i++) {
        const k = j * 32 + i;
        const dx = i - cx,
          dy = j - cy;
        const d = dx * dx + dy * dy;
        const l = frame.lum[k],
          e = frame.edge[k];
        const f = s / ((1.3 + d) * (1.3 + d));
        const m = ((l + 0.046) * s) / (3 + d);
        r += m * frame.rgb[3 * k];
        g += m * frame.rgb[3 * k + 1];
        b += m * frame.rgb[3 * k + 2];
        u += dx * m;
        v += dy * m;
        noise += f * e;
        light += f * l;
        shine += f * l * l;
        weight += m;
        area += f;
      }
    }
  }
  const unit = 1 / (14 * weight + 0.86 * Math.max(r, g, b));
  const l = light / area;
  const contrast = Math.sqrt(Math.max(0, shine / area - l * l));
  return [
    r * unit * 1.9 - 0.98,
    g * unit * 1.9 - 0.98,
    b * unit * 1.9 - 0.98,
    l * 3.16 + contrast * 2.25 + (noise / area) * 2.55 - 0.72,
    (1.8 * u) / weight,
    (1.8 * v) / weight,
    contrast * 5 + (noise / area) * 5.71 - 0.57,
    4.25 * l - 0.63 - 2.51 * contrast,
  ];
}

function readings(folder) {
  const samples = notebook('lightwell');
  const hues = notebook('glaze');
  const rng = random(1643);
  for (const model of ['gl', 'canvas']) {
    for (const [seed, part] of [
      [1431, 0],
      [2803, 0],
      [3539, 0],
      [7193, 0],
      [4111, 1],
      [8807, 2],
      [5877, 3],
    ]) {
      const maps = JSON.parse(readFileSync(folder + '/' + model + '-' + seed + '.json'));
      assert.equal(Object.keys(maps).length, 53);
      for (const scene of Object.values(maps)) {
        assert.equal(scene.webgl, model === 'gl');
        const fields = scene.data.map(read);
        assert.equal(fields.length, 6);
        for (let i = 0; i < fields.length - 1; i++) {
          for (let j = 0; j < 8; j++) {
            const width = 0.074 + rng() * 0.62;
            const x = 0.5 + (rng() - 0.5) * (0.92 - width);
            const y = 0.11 + 0.66 * rng();
            const args = [x, y, width, 0.055 + rng() * 0.04, 16 / 9];
            const here = aperture(fields[i], ...args);
            const next = aperture(fields[i + 1], ...args);
            samples.add(part, here.values, landing(here, next));
            hues.add(part, incident(fields[i], x, y), glaze(fields[i], fields[i + 1], x, y));
          }
        }
      }
    }
  }
  samples.write();
  hues.write();
}

if (process.argv[2]) readings(process.argv[2]);
else hairlines();
