// The star, its egg and the bird in ink. The egg hangs on strings of light, cracks and
// hatches; the bird crosses the star, stands before it, burns, and leaves the next egg.
import { clamp, mix, smooth } from '../random.js';
import { orbit } from './encounters.js';

const { sin, cos, PI, abs } = Math;
const frac = (x) => x - Math.floor(x);
const cycle = 40,
  hatched = 10,
  flight = 24;

function hatching(t) {
  const s = (t + 2) % cycle,
    age = s - hatched;
  return {
    age,
    warm: clamp(s / hatched) * (s < hatched ? 1 : 0),
    flying: age >= 0 && age < flight,
    burn: smooth(flight - 2.5, flight, age),
    cool: age < flight ? 1 : smooth(0, 4, age - flight),
  };
}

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

// Seen from above, its head up: quills in three rows, a train with eyes.
function phoenix(c, { oval, ink, t, lift, open, m }) {
  const quill = (px, py, way, long, wide, color) => {
    c.save();
    c.translate(px, py);
    c.rotate(way);
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(long * 0.6, -wide, long, 0);
    c.quadraticCurveTo(long * 0.6, wide, 0, 0);
    fill(c, color);
    c.restore();
  };
  for (let i = 0; i < 9; i++) {
    const k = i / 4 - 1,
      long = 330 - 70 * k * k,
      end = [120 * k + 14 * sin(1.7 * t + i), 60 + long];
    c.beginPath();
    c.moveTo(6 * k, 60);
    c.quadraticCurveTo(20 * k + 16 * sin(1.7 * t + i + 1), 60 + long * 0.6, ...end);
    stroke(c, ink[1], 5);
    oval(...end, 15, 24, ink[0]);
    oval(...end, 11, 18, ink[2]);
    oval(...end, 6, 10, ink[1]);
  }
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    const beat = 0.12 * sin(2.6 * t) * (1 - lift);
    for (const [row, long, wide, color] of [
      [0, 150, 15, ink[2]],
      [1, 84, 13, ink[1]],
      [2, 44, 11, ink[0]],
    ])
      for (let i = 17; i >= 0; i--) {
        const u = i / 17,
          up = 0.18 + beat + 0.75 * lift,
          px = 14 + 200 * u * mix(0.3, 1, open) * (1 - 0.25 * lift),
          py = -20 - 70 * sin(PI * Math.min(1, u * 0.8)) - 170 * up * u,
          way = mix(1.5, mix(0.35, -0.75, lift), u ** 1.2 * open);
        quill(px, py, way, long * mix(0.75, 1.15, u) * (1 + 0.1 * m[(i + row) % 12]), wide, color);
      }
    c.restore();
  }
  oval(0, 5, 21, 66, ink[1]);
  // A slim neck in the shape of an S, and the head of an eagle.
  for (let i = 0; i < 5; i++) quill(4, -128 + 3 * i, -0.45 + 0.2 * i, 52 - 4 * i, 3.5, ink[0]);
  c.beginPath();
  c.moveTo(-13, -34);
  c.bezierCurveTo(-8, -80, 22, -92, 4, -132);
  c.lineTo(-12, -112);
  c.bezierCurveTo(2, -88, 10, -70, 14, -34);
  c.closePath();
  fill(c, ink[2]);
  oval(-7, -122, 16, 11, ink[0]);
  c.beginPath();
  c.moveTo(-19, -129);
  c.quadraticCurveTo(-37, -131, -36, -114);
  c.quadraticCurveTo(-32, -119, -20, -115);
  c.closePath();
  fill(c, '#ffb43c');
  oval(-14, -125, 2.6, 2.6, '#120a18');
}

export function magnetar({
  stroke: touch,
  c,
  musicalTime: t,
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
  const { age, warm, flying, burn, cool } = hatching(t),
    wide = smooth(-2, 4, age) * (1 - smooth(18, 24, age)),
    zoom = 0.95 - 0.079 * system.distance - 0.13 * wide;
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
      0.44 * i + 3.86,
    );
  }
  c.restore();
  oval(x, y, r, r, light, 5);
  const nestX = Math.min(w * 0.68, 362) + 22 * cos(0.16 * t),
    nestY = 34 * sin(t * 0.28) - h * 0.14;
  const ink = fire ? ['#eaf9ff', '#5fb4ff', '#3a2bd0'] : ['#fff0cc', '#ffb23c', '#d81f5c'];
  for (let i = 1; i < system.satellites; i++) {
    const dx = nestX + 60 * i + 32 * cos(0.13 * t + 2 * i),
      dy = nestY + 150 * i + 19 * sin(0.2 * t + i),
      size = i === 1 ? 19 : 9;
    oval(dx, dy, size, size, steel);
    oval(dx + 2, dy + 1, size, size, '#090a17');
  }
  if (!flying) {
    // Strings from the star to the egg, and a note that runs along each.
    const ex = mix(x, nestX, cool),
      ey = mix(y - 40, nestY, cool) - 90 * sin(PI * cool),
      size = 62 * mix(0.2, 1, cool);
    for (let i = 0; i < 9 && cool >= 1; i++) {
      const at_ = (u) => {
        const v = i / 4 - 1;
        return [
          mix(x + r * 0.8, ex, u),
          mix(y + 170 * v, ey + 34 * v, u) -
            60 * sin(PI * u) +
            14 * m[i] * sin(3 * PI * u + 9 * t) * sin(PI * u),
        ];
      };
      wave(c, 24, at_);
      stroke(c, light + '90', 1.6 + 2 * m[i]);
      const [px, py] = at_(frac(0.4 * t + 0.37 * i));
      oval(px, py, 5, 5, '#ffffff');
    }
    spot(ex, ey, size * mix(1.6, 3.4, warm), ink[1] + '70');
    c.save();
    c.translate(ex, ey);
    c.rotate(0.3 + 0.038 * warm * sin(8 * t));
    oval(0, 0, size * 0.86, size, cool < 1 ? ink[0] : '#241d33');
    c.clip();
    for (let i = 0; i < 26; i++) {
      // Cracks from the side of the star over all of the shell.
      if (i / 26 > warm) break;
      const from = 2.4 * i,
        px = size * (0.1 * i ** 0.7 - 0.9 + 0.3 * sin(from)),
        py = size * 0.8 * sin(1.7 * from);
      wave(c, 4, (u, n) => [
        px + 34 * (u - 0.5) + 9 * sin(from + 5 * n),
        py + 30 * sin(from + 2 * u) * (u - 0.3),
      ]);
      stroke(c, ink[1], 1.5 + 5 * warm);
    }
    c.restore();
  } else {
    const u = clamp(age / 22),
      rise = smooth(0.6, 0.78, u),
      wideX = mix(nestX, x - 190, smooth(0.05, 0.6, u)),
      bx = mix(wideX, x, rise),
      by = mix(mix(nestY, y - 95, smooth(0, 0.3, u)), y - 150, rise) + 14 * sin(t);
    for (let i = 0; i < 22 && age < 4; i++) {
      const way = 2.4 * i,
        far = 60 + 150 * age * (0.6 + 0.4 * abs(a[i][1]));
      c.save();
      c.translate(nestX + far * cos(way), nestY + far * sin(way));
      c.rotate(way + 2 * age);
      c.globalAlpha = clamp(4 - age);
      c.beginPath();
      c.moveTo(-9, -7);
      c.lineTo(11, -4);
      c.lineTo(2, 10);
      c.closePath();
      fill(c, i % 2 ? '#4a3a55' : ink[1]);
      c.restore();
    }
    spot(bx, by, 330, ink[1] + '48');
    c.save();
    c.translate(bx, by);
    c.rotate(-1.35 * smooth(0.04, 0.16, u) * (1 - rise));
    const grown = mix(0.3, 1, smooth(0, 0.3, u)) * 0.86 * (1 - 0.85 * burn);
    c.scale(grown, grown);
    phoenix(c, {
      oval,
      ink: burn > 0.15 ? ['#ffffff', ink[0], ink[0]] : ink,
      t,
      lift: rise,
      open: smooth(0, 0.12, u),
      m,
    });
    c.restore();
  }
  c.restore();
}
