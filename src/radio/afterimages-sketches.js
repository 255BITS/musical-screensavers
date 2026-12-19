// Alternate drawings for Canvas-only displays, with the same trained
// gestures, director and three particle fields as the WebGL pieces.
import {
  school,
  voyage,
  jet,
  lantern,
  watch,
  orbit,
  foam,
  rosette,
  resonators,
  modes,
} from './encounters.js';
import { TAU, clamp, smooth } from '../random.js';
const { sin, cos, PI, abs } = Math;
const frac = (x) => x - Math.floor(x);
function stroke(c, color, width) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function fill(c, color) {
  c.fillStyle = color;
  c.fill();
}
function wave(c, n, point) {
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const [x, y] = point(i / n, i);
    c.lineTo(x, y);
  }
}
export function polar({
  stroke: touch,
  c,
  t,
  design,
  oval,
  v,
  w,
  h,
  a,
  b,
  d,
  lightBands,
  mass,
  wash,
  tideOut,
  rect,
  gradient,
  spot,
  line,
}) {
  const horizon = 109 + 21 * v[5];
  spot(0, horizon, 692, '#454d9d77');
  const width = 1.31 * w;
  const moon = watch(design);
  const mx = moon.x * 977,
    my = horizon - 985 * moon.y,
    r = 978 * moon.radius;
  if (r) {
    spot(mx, my, 4 * r, '#78ccff52');
    oval(mx, my, r, r, '#fff2cb');
    c.save();
    c.clip();
    oval(mx + Math.sign(mx) * r * (0.77 + 0.58 * moon.phase), my + 0.26 * r, r, r, '#182656');
    c.restore();
  }
  // Soft folds with a sharp lower hem. Sample the same height again
  // in the broken reflection below the tree line.
  for (let z = 0; z < 3; z++) {
    const step = (2 * width) / 261;
    for (let j = 0; j < 261; j++) {
      const x = (j - 130) * step;
      const wavefront = j / 261,
        ray = 0.33 * z + 0.4 * wavefront;
      const q = 0.22 * touch.part(1, wavefront, ray) + x * 0.0051 * moon.spread + 0.26 * t + 0.86 * z;
      const u = lightBands[(j >> 4) % 12];
      const y =
        -85 -
        919 * moon.altitude -
        24 * touch.part(0, wavefront, ray) -
        69 * z +
        73 * sin(q) +
        53 * cos(1.56 * q + 0.94 * a[21][0]) +
        22 * tideOut[1] +
        12 * b[j][4];
      const length = 146 + 71 * u + 43 * mass[0] + 51 * a[j][1];
      const green = z === 1 ? '#49ccff' : '#4ffeca';
      const color = gradient(0, y, 0, y - length, green + '00', green + '81', '#596dff64', '#cc6aff00');
      c.globalAlpha =
        clamp(0.68 + 0.27 * a[j][3] + 0.11 * u) * (r ? 1 - 0.83 * Math.exp(-(((x - mx) / 178) ** 2)) : 1);
      rect(x, y - length, step + 1, length, color);
      line(
        x,
        y - 11,
        x + 8 * sin(q) + 23 * touch.part(2, wavefront, ray),
        y - length * 0.78,
        green + '37',
        1.4
      );
      c.globalAlpha = 1;
    }
  }
  for (let z = 0; z < 3; z++) {
    wave(c, 230, (u, i) => [
      (u - 0.5) * 2 * width,
      horizon -
        7 -
        (2 - z) * 47 +
        23 * b[i][2] +
        21 * cos(13 * u + z) +
        27 * sin(19 * u + 0.39 * z + 0.58 * v[6]),
    ]);
    c.lineTo(width, horizon + 44);
    c.lineTo(-width, horizon + 44);
    fill(c, ['#516a96', '#263a64', '#0d182d'][z]);
  }
  rect(
    -width,
    horizon,
    2 * width,
    h * 2,
    gradient(0, horizon, 0, horizon + h, '#0f1631', '#092434', '#081425')
  );
  for (let i = 0; i < 470; i++) {
    const r = frac(0.631 * i),
      x = width * a[i][0] + 83 * d[i][3] + 17 * sin(i + 0.91 * t);
    const y = horizon + 1.32 * h * r;
    const energy = sin(x * 0.0051 + t * 0.26 + 2.6 * r + 0.48 * wash[1]);
    if (moon.radius && i % 5 === 2) {
      const q = mx + (123 + 179 * r) * d[i][2];
      line(q, y, q + 6 + 22 * r, y, '#ffe8ad74', 1.3);
    }
    line(x, y, x + 7 + 51 * r + 13 * b[i][0], y, energy > 0 ? '#33eac044' : '#8071fb53', 1 + r * 2.1);
  }
}

export function magnetar({
  stroke: touch,
  c,
  t,
  w,
  h,
  design,
  a,
  b,
  d,
  m,
  punch,
  mass,
  tideIn,
  oval,
  spot,
  gradient,
  bead,
}) {
  const system = orbit(design);
  c.save();
  c.rotate(system.angle + 0.087 * sin(0.115 * t));
  const zoom = 1 - 0.079 * system.distance;
  c.scale(system.side * zoom, zoom);
  const x = -131 * system.x,
    y = -159 * system.y;
  const r = 349 + 24 * mass[0] + 11 * tideIn[0];
  const fire = a[2][0] > 0;
  const steel = fire ? '#ff7041' : '#4fbffd',
    light = fire ? '#ffdf9e' : '#90f7ff';
  spot(x, y, r * 2.51, steel + '68');
  for (let i = 0; i < 204; i++) {
    const k = i % 12;
    const theta = k * 0.207 - 0.23 + system.tilt + 0.17 * a[k][0] + 0.064 * sin(t * 0.41 + k);
    const reach = 111 + 83 * sin(0.32 * t + k) + 69 * m[k] + 47 * b[i][1];
    wave(c, 34, (u) => {
      const s = sin(PI * u);
      const at =
        theta +
        s * (0.149 * touch.part(1, u, k / 12) + 0.086 * touch.part(2, u, k / 12) * sin(14 * u)) +
        (0.22 + 0.14 * a[i][1]) * cos(PI * u) +
        0.12 * s * sin(5 * u + k + 0.63 * t) +
        0.06 * d[i][0];
      const rr = r - 18 + (reach + 43 * touch.part(0, u, k / 12)) * s;
      return [x + rr * cos(at), y - rr * sin(at)];
    });
    stroke(c, i % 5 ? steel + '68' : light + 'a4', 1.14 + 0.93 * punch[2]);
  }
  c.save();
  c.translate(x, y);
  oval(0, 0, r, r, gradient(-r, r, r, -r, fire ? '#4b0a21' : '#131955', steel, light));
  c.clip();
  c.rotate(0.058 * t);
  for (let i = 0; i < 480; i++) {
    const px = r * (1.44 * a[i][3] + 0.18 * b[i][0]),
      py = r * (1.43 * d[i][6] + 0.12 * sin(t * 0.57 + i));
    oval(
      px,
      py,
      24 + 18 * abs(a[i][2]),
      12 + 7 * b[i][3],
      i % 3 ? light + '55' : steel + 'aa',
      2 + 0.94 * m[i % 12],
      0.44 * i,
      0.44 * i + 3.86
    );
  }
  c.restore();
  oval(x, y, r, r, light, 5);
  const moonX = Math.min(w * 0.68, 362) + 51 * cos(0.16 * t);
  const moonY = 54 * sin(t * 0.28) - h * 0.18;
  bead(moonX, moonY, 58, '#514460');
  oval(moonX + 6, moonY - 5, 56, 56, '#07091a');
  for (let i = 1; i < system.satellites; i++) {
    const dx = moonX + 66 * i + 32 * cos(0.13 * t + 2 * i);
    const dy = moonY + 112 * i + 19 * sin(0.2 * t + i);
    const r = i === 1 ? 19 : 9;
    oval(dx, dy, r, r, steel);
    oval(dx + 2, dy + 1, r, r, '#090a17');
  }
  c.restore();
}
export function koi({
  stroke: touch,
  c,
  t,
  w,
  h,
  design,
  a,
  b,
  d,
  m,
  v,
  rect,
  oval,
  gradient,
  spot,
  punch,
  mass,
  tideIn,
}) {
  rect(-w * 1.35, -h * 1.36, w * 2.7, h * 2.72, gradient(0, -h, 0, h, '#052334', '#09575f', '#071229'));
  for (let i = 0; i < 60; i++) {
    const x = 1.39 * w * a[i][3] + 27 * sin(0.31 * t + i);
    const y = 1.34 * h * d[i][1] + 23 * cos(0.41 * t + 0.21 * i);
    const f = frac(0.21 * t + i * 0.611);
    c.globalAlpha = 0.39 * sin(PI * f);
    const stretch = 1 + 0.54 * touch.part(2, f, 0.38 * i);
    oval(x, y, 98 * f * stretch, (77 * f) / stretch, '#81edee', 1.7);
    c.globalAlpha = 1;
  }
  const group = school(design);
  for (let i = group.count - 1; i >= 0; i--) {
    const outer = i >= group.inner;
    const spin = group.direction * (outer ? group.current : 1);
    const slot = outer ? (i - group.inner) / group.outer : i / group.inner;
    const phase = spin * (outer ? 0.165 : 0.247) * t + TAU * slot + 0.38 * v[6] + 0.18 * a[i][0];
    const rx = (outer ? 501 : 288) - 48 * group.aspect,
      ry = (outer ? 321 : 182) + 93 * group.aspect;
    c.save();
    c.rotate(-group.angle);
    c.translate(rx * cos(phase), -ry * sin(phase));
    c.rotate(Math.atan2(-spin * ry * cos(phase), -spin * rx * sin(phase)));
    const size = outer ? 0.63 : 1.244 - 0.1 * group.inner + 0.091 * d[i][2];
    c.scale(size, size);
    const yaw = sin(2.63 * t + i + 0.39 * b[i][4]);
    // The body starts the turn. The fork catches up later and swings
    // farther. Keep the tail root attached and carry the markings along.
    const turn = sin(t * 2.31 + i);
    const bend = 20 * touch.part(0, 0.085, slot) * turn;
    const tail = 39 * touch.part(0, 0.64, slot) * turn;
    const fin = 31 * yaw + 0.43 * bend + 0.57 * tail + 17 * tideIn[0];
    const kind = (i + group.offset) % group.markings;
    const ivory = kind === 1 ? '#ffdb75' : kind === 3 ? '#aac6da' : '#e7e9d3';
    spot(-15, 19, 156, '#031b2ddd');
    if (!outer)
      for (const side of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const drift =
            6 * j +
            14 * touch.part(2, 0.28 + 0.41 * j, slot + 0.14 * side) +
            2.7 * sin(2.43 * t + i + 0.83 * j);
          c.beginPath();
          c.moveTo(126 + drift, side * 11);
          c.bezierCurveTo(86, side * (61 + drift), 27, side * (97 + drift), -61, side * (98 + drift));
          stroke(c, j ? '#91e9fa42' : '#caf7ee65', 1.6 + 0.55 * mass[0]);
        }
      }
    for (const sign of [-1, 1]) {
      c.beginPath();
      c.moveTo(-96, fin * 0.5);
      c.quadraticCurveTo(-139, sign * 44 + fin, -214, sign * (43 + 13 * m[i]) + fin + 0.43 * (tail - bend));
      c.quadraticCurveTo(-164, fin, -124, fin * 0.47);
      fill(c, ivory + 'bc');
      c.beginPath();
      c.moveTo(46, sign * 17);
      c.quadraticCurveTo(
        12,
        sign * (91 + 13 * yaw + 42 * touch.part(1, 0.158 + 0.053 * sign, slot + 0.19 * sign)),
        -36,
        sign * 69
      );
      c.lineTo(-7, sign * 28);
      fill(c, ivory + 'ac');
    }
    c.save();
    c.beginPath();
    c.moveTo(113, 0);
    c.bezierCurveTo(97, -83, 9, -41 + bend, -128, fin * 0.48 - 9);
    c.lineTo(-128, fin * 0.48 + 9);
    c.bezierCurveTo(6, 42 + bend, 97, 83, 113, 0);
    fill(c, gradient(0, -45, 0, 46, '#995429', ivory, '#feedd7', '#b55328'));
    c.clip();
    for (let j = 0; j < 13; j++) {
      const q = b[i * 16 + j];
      oval(
        114 - 17 * j + 8 * q[2],
        33 * q[0] + 0.42 * bend * sin((PI * j) / 14) + 0.4 * tail * (j / 13) ** 3,
        19 + 13 * q[4],
        23 + 15 * q[1],
        kind === 1 ? '#ffad22' : kind === 3 && j > 1 ? '#4e738e' : kind === 2 && j % 2 ? '#171621' : '#ed3712'
      );
    }
    for (let j = 0; j < 13; j++)
      oval(34 - 10 * j, 0.41 * bend + 0.19 * tail * (j / 12) ** 3, 20, 36, '#fff9df78', 1.3, 1.3, 4.95);
    c.restore();
    for (const sign of [-1, 1]) {
      oval(77, sign * 31, 8, 8, '#ffcb72');
      oval(77, sign * 31, 6, 6, '#081525');
      oval(79, sign * 28, 2, 2, '#fffec7');
    }
    c.restore();
  }
  for (let i = 0; i < 22; i++) {
    const x = (i % 2 ? -1 : 1) * (w * 0.76 + 116 * a[i][0]);
    const y = (i % 4 >= 2 ? -1 : 1) * (0.59 * h + 147 * d[i][1]) + 10 * sin(i + 0.47 * t);
    const scale = 58 + 22 * b[i][2];
    oval(x, y, scale, scale, gradient(x, y - scale, x, y + scale, '#41a568', '#113b38'), 0, i, i + 5.99);
    if (i % 7 === 0) {
      c.save();
      c.translate(x, y);
      c.rotate(0.054 * t);
      for (let j = 0; j < 16; j++) {
        c.rotate(2.4);
        const fold = touch.part(2, 0.054 * j, j * 0.382);
        oval(21 - 5 * fold, 0, (26 - 0.38 * j) * (1 + 0.13 * mass[1] - 0.32 * fold), 12, '#ffc7dbaa');
      }
      oval(0, 0, 11 + 4 * punch[1], 11, '#ffb13c');
      c.restore();
    }
  }
}

export function nautilus({
  stroke: touch,
  c,
  t,
  w,
  design,
  tideIn,
  a,
  b,
  d,
  m,
  oval,
  gradient,
  spot,
  line,
  tideOut,
  punch,
  mass,
}) {
  spot(93, -249, 681, '#1670917f');
  for (let i = 0; i < 72; i++) {
    const x = 875 * a[i][0] + 43 * sin(i + 0.29 * t),
      y = 1091 * (0.5 - frac(0.417 * i + 0.049 * t));
    const r = 7 + 6 * d[i][0];
    oval(x, y, r, r, '#70ffed66', 1.4);
  }
  const path = voyage(design);
  const light = lantern(path, t, tideOut);
  if (path.companion) swimmer(t * 0.72 + 2.46, true);
  swimmer(t, false);
  function swimmer(t, small) {
    c.save();
    const { glide, tilt, lift, breath } = jet(path, t, small ? tideOut : tideIn);
    if (small) {
      c.globalAlpha = 0.42;
      c.translate(
        path.facing * (Math.min(456, w - 183) - 39 * sin(0.34 * t) - 79 * glide),
        -244 - 28 * cos(0.41 * t) - 73 * lift
      );
      c.scale(-0.31 * path.facing, 0.31);
      c.rotate(0.21 - 0.23 * sin(0.38 * t) - tilt);
    } else {
      const zoom = 1 + 0.068 * path.depth;
      c.translate(
        path.facing * (-71 + 52 * sin(0.28 * t) + 100 * (glide + path.lead)),
        -26 + 41 * sin(0.41 * t) - 100 * lift
      );
      c.scale(path.facing * zoom, zoom);
      c.rotate(0.14 * cos(0.36 * t) + 0.1 * tideOut[1] - tilt - 0.22 * path.turn);
    }
    const center = -1.21;
    for (let j = 0; j < 421; j++) {
      const angle = center - (420 - j) * 0.046;
      const r = 228 * Math.exp(0.16 * (angle - center));
      const x = r * cos(angle),
        y = -r * sin(angle);
      const size = 0.48 * r;
      oval(x, y, size, size, j % 7 < 3 ? '#ae421d' : '#feeacc');
      if (j % 7 < 1) oval(x, y, size, size, '#64214c', 1.6);
    }
    if (light > -0.16) {
      c.save();
      const alpha = c.globalAlpha;
      // Follow the same bowed chamber walls and twelve bands as the mesh.
      for (let n = 3; n < 43; n++) {
        const glass = smooth(0.05, 0.83, light + 0.21 * sin(1.6 - (0.32 * n) / 2.42));
        if (!glass) continue;
        c.globalAlpha = 0.89 * glass * alpha;
        const trace = (k, q) => {
          const a = (k - 0.422 * q * q - 0.156 * q) / 2.42;
          const r = 228 * Math.exp(-0.16 * a) * (1 + 0.447 * q);
          c.lineTo(r * cos(center - a), -r * sin(center - a));
        };
        c.beginPath();
        for (let j = 0; j <= 8; j++) trace(n, 1 - j * 0.25);
        for (let j = 0; j <= 8; j++) trace(n + 1, j * 0.25 - 1);
        c.closePath();
        const hue = 210 + 44 * cos(0.68 * n + 1.9 * tideOut[2] + 2.14 * a[n][1]);
        fill(c, `hsl(${hue},62%,${34 + 27 * m[n % 12]}%)`);
        stroke(c, '#fee5a9', 1.7);
      }
      c.restore();
    }
    oval(101, 192, 118, 88, '#1b1b2b');
    for (let i = 0; i < 59; i++) {
      wave(c, 27, (q) => {
        // The first fifth of each tentacle is tucked inside the hood.
        // Start the gesture at the first visible part.
        const reach = clamp((q - 0.22) / 0.78);
        const x =
          189 +
          q * (195 - 49 * touch.part(0, reach, i * 0.38) + 61 * b[i][3] + 14 * breath) +
          18 * sin(7 * q + 0.61 * t + i) * q;
        const y =
          144 +
          34 * a[i][2] +
          (69 * b[i][0] + 39 * d[i][2] + 43 * touch.part(1, reach, i * 0.38) * b[i][1]) * q +
          31 * touch.part(2, reach, i * 0.38) * q * q * sin(12 * q + i) +
          q * 34 * sin(7 * q - 0.89 * t + a[i][0]) -
          0.33 * q * q * 62;
        return [x, y];
      });
      stroke(c, i % 3 ? '#f89c74' : '#ffe0a3', 2.2 + 1.81 * m[i % 12]);
    }
    oval(141, 171, 103, 84, gradient(50, 83, 177, 262, '#aa371a', '#fdaf69', '#ad4827'));
    oval(152, 91, 128, 51, gradient(100, 33, 157, 145, '#ffc170', '#bb4921'));
    for (let j = 0; j < 42; j++) {
      const x = 147 + 109 * a[j][0],
        y = 89 + 49 * b[j][1];
      if (((x - 152) / 128) ** 2 + ((y - 91) / 51) ** 2 < 0.89) oval(x, y, 3.71, 2.75, '#ffdee98b');
    }
    oval(171, 161, 38, 37, '#562422');
    oval(171, 161, 32, 32, '#ffd775');
    oval(171, 161, 16 + 2.6 * mass[0], 18, '#100d1e');
    oval(176, 154, 5 + 2 * punch[2], 6, '#fffcff');
    line(113, 241, 224 + 8 * breath, 227 + 6 * breath, '#e58761', 15 - 2.1 * breath);
    c.restore();
  }
}

export function tesla({
  stroke: touch,
  c,
  t,
  design,
  a,
  b,
  d,
  m,
  gradient,
  rect,
  line,
  spot,
  oval,
  punch,
  tideIn,
}) {
  const layout = resonators(design);
  const pole = (x, y, r) => {
    const g = gradient(x - r, y, x + r, y, '#462136', '#e07d39', '#f3c98a', '#431f2c', '#b36941');
    const conductor = gradient(x - r, y, x + r, y, '#683333', '#feac73', '#ffe99c', '#52243b', '#a86a35');
    const w = r * 0.55;
    oval(x, y, r, 0.31 * r, g);
    rect(x - w * 0.46, y - 62, w * 0.92, 63, conductor);
    for (let i = 0; i < 21; i++) oval(x, y - i * r * 0.123, w, 0.19 * r, conductor);
    oval(x, y - 2.73 * r, r, 0.33 * r, g);
    oval(x, y - 2.83 * r, r * 0.86, r * 0.19, '#1c133b');
    oval(x, y - 2.71 * r, r * 0.66, r * 0.157, '#feefb775', 2.6);
    line(x, y - 2.82 * r, x, y - 3.26 * r, '#f1b96f', r * 0.15);
    spot(x, y - r * 3.22, r * 0.94, '#57cdfb9d');
    oval(x, y - r * 3.26, r * 0.145, r * 0.145, '#e6feff');
  };
  spot(0, -170, 542, '#2e30d398');
  for (let k = 0; k < 12; k++) {
    const x = (k - 5.5) * 114,
      r = 49 + 14 * m[k] + 7 * b[k][2];
    const y = 161 + 37 * layout.steps * (k % 2 ? 1 : -1);
    pole(x, y, r);
    wave(c, 26, (u, i) => [
      x * (1 - 0.26 * u) + 0.49 * x * u * touch.part(1, u, k / 12) + 15 * a[i + k * 11][1] * sin(PI * u),
      y - 3.26 * r - (133 + 63 * m[k]) * u + 17 * cos(i * 0.85 + t * 2.1 + 4 * k),
    ]);
    stroke(c, k % 2 ? '#7b71ffa8' : '#c068ee9a', 1.4 + 2 * m[k]);
  }
  const span = 118 * layout.span;
  const depth = 37 * layout.depth;
  const offset = depth - 118 * 3.26 * layout.slope;
  for (const s of [-1, 1]) pole(s * span, 324 + s * depth, 118 * (1 + s * layout.slope));
  for (let j = 0; j < 5; j++) {
    wave(c, 121, (u, i) => [
      (u * 2 - 1) * span,
      324 -
        118 * 3.26 +
        (u * 2 - 1) * offset -
        sin(PI * u) *
          (99 +
            63 * touch.part(0, u, j / 5) +
            32 * touch.part(2, u, j / 5) * cos(17 * u) +
            56 * j +
            43 * sin(12 * u + 0.94 * t + j) +
            16 * tideIn[0] +
            39 * a[i][3] +
            31 * d[i][2] +
            34 * m[j] +
            26 * cos(i + 3 * t)),
    ]);
    stroke(c, '#4a65fa38', 21 + 9 * m[j]);
    stroke(c, '#54d0ffbd', 6.3 + 2 * punch[2]);
    stroke(c, '#dff5ff', 1.5 + 2.14 * punch[3]);
  }
}
// A single small strip of polished beads per palette. Thousands of
// per-particle paths and transforms dominated this Canvas scene. Sample
// the strip smoothly across the wave instead of snapping between colors.
const charts = new WeakMap();
function enamel(colors) {
  if (charts.has(colors)) return charts.get(colors);
  const n = 32;
  const chart = document.createElement('canvas');
  chart.width = 33 * n;
  chart.height = n;
  const pen = chart.getContext('2d');
  // Sample a continuous three-stop palette for all the tiny spheres once.
  const gradient = pen.createLinearGradient(0.5, 0, 32.5, 0);
  colors.forEach((ink, i) => gradient.addColorStop(i / 2, ink));
  pen.fillStyle = gradient;
  pen.fillRect(0, 0, 33, 1);
  const tint = pen.getImageData(0, 0, 33, 1).data;
  pen.clearRect(0, 0, 33, 1);
  for (let i = 0; i < 33; i++) {
    const x = n * i + 16;
    const color = 'rgb(' + tint.slice(i * 4, i * 4 + 3).join(' ') + ')';
    const glaze = pen.createRadialGradient(x - 5, 9, 1, x, 16, 16);
    glaze.addColorStop(0, '#fffddd');
    glaze.addColorStop(0.14, '#eafaff');
    glaze.addColorStop(0.39, color);
    glaze.addColorStop(0.88, '#0a1131');
    glaze.addColorStop(1, color);
    pen.fillStyle = glaze;
    pen.beginPath();
    pen.arc(x, 16, 15.5, 0, TAU);
    pen.fill();
  }
  charts.set(colors, chart);
  return chart;
}

export function cymatics({
  stroke: touch,
  c,
  t,
  w,
  h,
  design,
  a,
  b,
  d,
  mass,
  tideOut,
  wash,
  lightLevel,
  colors,
}) {
  const layout = modes(design);
  const phi = 0.051 * t * layout.rotation + 0.11 * wash[0];
  const co = cos(phi) * 0.15,
    si = sin(phi) * 0.15;
  const polished = enamel(colors);
  for (let y = -26; y < 43; y++) {
    const z = 1.08 + y * 0.019;
    const span = Math.ceil((1.18 * w + 67) / (19 * z));
    for (let x = -span; x <= span; x++) {
      const i = (124 * (y + 26) + x + 62) & 511;
      const u = x * co - y * si,
        v = x * si + y * co;
      const r = Math.sqrt(u * u + v * v);
      const f =
        cos(layout.harmonic * u) * cos(v * layout.overtone) -
        cos(layout.overtone * u) * cos(v * layout.harmonic);
      const height =
        0.67 * f + 0.54 * sin(3.12 * r - 1.22 * t + 0.29 * b[i][2]) + 0.11 * a[i][0] + 0.18 * tideOut[1];
      const seat = Math.atan2(v, u) / TAU,
        delay = Math.min(1, r * 0.18);
      const antinode = 4.1 * touch.part(0, delay, seat) * sin(3 * r) + 3.6 * touch.part(1, delay, seat) * f;
      const py = antinode + 12 * y + z * (61 + 27 * mass[0] + 9 * d[i][3]) * height - 96;
      if (abs(py) > h * 1.22 + 52) continue;
      const k = Math.round(32 * clamp(0.46 + 0.39 * height + 0.061 * d[i][1]));
      const s = z * (7.9 + 0.65 * a[i][3] + 1.3 * lightLevel[1]);
      c.drawImage(
        polished,
        32 * k,
        0,
        32,
        32,
        z * x * 19 - s + 3.1 * touch.part(2, delay, seat) * cos(v),
        py - s,
        s * 2,
        s * 2
      );
    }
  }
}

export function opal({
  stroke: touch,
  c,
  t,
  oval,
  spot,
  a,
  b,
  d,
  m,
  colors,
  punch,
  mass,
  wash,
  design,
  tideOut,
}) {
  const style = foam(design);
  for (let i = 31; i >= 0; i--) {
    c.save();
    const phase = t * 0.151 + i * 0.72 + 2 * a[i][1];
    const x = i ? 752 * b[i][1] + 112 * cos(phase) : 64 * sin(0.19 * t);
    const y = i ? 706 * a[i][3] + 86 * sin(phase) : 38 * sin(0.31 * t);
    const pair = style.twin && i < 2;
    const r = pair
      ? 211 + 13 * mass[0] + 23 * style.size
      : i
        ? 52 + 132 * abs(d[i][3]) + 29 * m[i % 12]
        : 289 + 17 * mass[0] + 23 * style.size;
    if (pair) {
      const side = i === 0 ? -1 : 1;
      c.translate(51 * sin(0.19 * t), 34 * sin(0.31 * t));
      c.rotate(-style.roll - style.turn * sin(0.119 * t) - 0.26 * tideOut[0]);
      c.beginPath();
      c.rect(0, -2 * r, 2 * r * side, 4 * r);
      c.clip();
      c.translate(r * 0.5 * side, 0);
    } else c.translate(x, y);
    const squash = 0.062 * touch.part(0, 0.17, pair ? 0 : i * 0.38);
    c.scale(1 + squash, 1 / (1 + squash));
    spot(0, 0, r * 1.31, colors[i % 3] + '54');
    const g = c.createRadialGradient(-r * 0.23, -r * 0.29, 0, 0, 0, r);
    g.addColorStop(0, '#523bb261');
    g.addColorStop(0.39, '#15144573');
    g.addColorStop(0.68, colors[i % 3] + '71');
    g.addColorStop(0.82, colors[(i + 1) % 3] + 'ad');
    g.addColorStop(0.97, '#0f245e9d');
    g.addColorStop(1, '#eeecfd');
    oval(0, 0, r, r, g);
    c.clip();
    for (let k = 0; k < (i ? 8 : 26); k++) {
      const theta = phase + k * 0.287 + wash[0] + 0.19 * touch.part(1, k / 20, k / 19);
      const radius =
        r * (0.36 + 0.093 * touch.part(2, k / 22, k * 0.117) + 0.46 * abs(cos(theta * 0.8)) + 0.14 * b[k][0]);
      oval(
        0.22 * r * cos(theta),
        0.22 * r * sin(theta),
        radius,
        radius * (1 + 0.123 * sin(theta + t)),
        colors[k % 3] + '80',
        r * (0.016 + 0.019 * punch[2]),
        theta,
        theta + 1.21 + 1.6 * a[k][0]
      );
    }
    oval(0, 0, r * 0.74, r * 0.74, '#fffffecb', r * 0.064, 3.89, 4.83);
    oval(0.57 * r, -r * 0.42, 0.062 * r, 0.046 * r, '#faffff');
    oval(0, 0, r * 0.86, r * 0.86, '#b8ffff9a', r * 0.016, 0.89, 1.96);
    if (pair) {
      c.beginPath();
      const seam = i === 0 ? 0.5 * r : -0.5 * r;
      c.moveTo(seam, -0.866 * r);
      c.lineTo(seam, 0.866 * r);
      stroke(c, '#e6faffc4', 4);
    }
    c.restore();
  }
}

export function vault({ stroke: touch, c, t, a, b, d, m, design, colors, spot, oval, tideOut, mass, w, h }) {
  const z =
    MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : t * 0.208 + 0.34 * a[9][0];
  const phase = frac(z);
  const { sectors: n, hand, winding, aperture } = rosette(design);
  c.rotate(hand * (0.104 * t + 0.11 * tideOut[0]));
  spot(0, 0, 2 * Math.hypot(w, h), colors[0] + '76');
  for (let k = -7; k < 6; k++) {
    const r = 367 * 2 ** (phase + k);
    if (r > 5 * Math.hypot(w, h) || r < 7) continue;
    c.save();
    const lag = r / (r + 271);
    // Use the apparent size of each arch, including through a zoom
    // seam. A run catches the nearest full arch first, then splits.
    const sweep = abs(r - 203) / (r + 203);
    c.rotate(hand * winding * (phase + k) + 0.19 * d[0][0]);
    for (let j = 0; j < n; j++) {
      c.rotate(TAU / n);
      c.save();
      const bow = hand * 0.106 * touch.part(1, sweep, j / n);
      // Hold the feet in place as the keystone and both windows
      // lean together. The roses turn inside the circular opening.
      c.transform(1, 0, bow, 1, -bow * 0.57 * r, 0);
      const chime = touch.part(2, lag, j / n);
      const width = ((0.72 + 0.083 * chime) * PI * r) / n,
        top =
          r *
          (1.56 - 0.137 * touch.part(0, lag, j / n) + 0.17 * aperture + 0.13 * b[j][2] + 0.16 * m[j % 12]);
      c.beginPath();
      c.moveTo(-width, 0.57 * r);
      c.bezierCurveTo(-width * 1.47, 1.13 * r, -width, 1.41 * r, 0, top);
      c.bezierCurveTo(width, 1.41 * r, 1.47 * width, 1.13 * r, width, 0.57 * r);
      const ink = colors[j % 3];
      stroke(c, ink + '44', r * 0.079);
      stroke(c, ink + 'ce', r * 0.017 + 0.81 * mass[2]);
      stroke(c, '#daeeff', r * 0.0031);
      oval(0, r * 1.27, width * 0.57, width * 0.57, ink, r * 0.012);
      for (let i = 0; i < 7; i++) {
        const angle = (TAU * i) / 7 + 0.37 * t + 0.51 * a[j][3] + 0.78 * chime;
        const s = width * (0.143 + 0.039 * mass[1]);
        oval(
          width * 0.37 * sin(angle),
          r * 1.27 + width * 0.37 * cos(angle),
          s,
          s,
          colors[(j + 1) % 3] + 'a9',
          r * 0.009
        );
      }
      for (let i = -1; i <= 1; i += 2) {
        oval(i * 0.54 * width, 0.834 * r, 0.38 * width, 0.23 * r, colors[(j + 2) % 3] + 'b8', r * 0.008);
      }
      c.restore();
    }
    c.restore();
  }
  spot(0, 0, 68, colors[2] + 'e4');
}
