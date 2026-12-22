import { TAU } from '../random.js';
import { livery } from './encounters.js';
export { comb } from './comb-paper.js';
export { manta } from './pelagic-paper.js';
export { moonbell } from './moonbell-paper.js';

const { sin, cos, abs, PI } = Math;

const ice = '#a1ebff',
  ink = '#050c21',
  pearl = '#ffdfbc';

// A separate illustration pass for Canvas devices. Draw every limb from
// root to tip using a moving tangent so that the two edges taper together.
function stroke(c, color, width) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function paint(c, color, outline, width = 1.8) {
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (outline) stroke(c, outline, width);
}

function water({ c, w, h, rect, gradient, spot, a, b, d, t, wash, lightBands, stroke: wave }) {
  const x = 1.34 * w,
    y = 1.36 * h;
  rect(-x, -y, x * 2, y * 2, gradient(0, -y, 0, y, '#0f7199', '#042345', '#080a21', '#030410'));
  const sun = x * (0.26 * sin(t * 0.13) + 0.23 * wash[0]);
  spot(sun, -h, 1.46 * h, '#35ecf045');
  for (let i = 0; i < 17; i++) {
    const at = sun + x * a[i][1] + 42 * sin(0.57 * t + i);
    c.beginPath();
    c.moveTo(at, -y);
    c.lineTo(at - 143, y * 0.24);
    c.lineTo(at - 61, y * 0.24);
    c.lineTo(at + 153, -y);
    paint(c, gradient(0, -y, 0, y * 0.27, '#c7fffa1b', '#07acdf00'));
  }
  for (let i = 0; i < 207; i++) {
    const u = (0.6 + 0.27 * d[i][0] + i * 0.61803 + t * 0.064) % 1;
    const cx = x * (a[i][2] + 0.61 * b[i][1]) + 36 * sin(i + u * TAU);
    const s = 1 + 4 * abs(d[i][3]) + 3.7 * lightBands[i % 12];
    const seat = cx / 1200,
      curl = 18 * wave.part(2, u, seat);
    ovalRing(
      cx + 37 * wave.part(1, u, seat) + curl * a[i][0],
      (0.5 - u) * 2 * y - 36 * wave.part(0, u, seat) + curl * d[i][2],
      s
    );
  }
  function ovalRing(x, y, s) {
    c.beginPath();
    c.arc(x, y, s, 0, TAU);
    stroke(c, '#99fbff40', 1.2);
  }
}

function ribbon(c, x, y, angle, steps, span, width, bend, tint, rim) {
  const l = [],
    r = [],
    dots = [];
  for (let k = 0; k <= steps; k++) {
    const q = k / steps;
    const h = width * Math.pow(1 - q, 1.12) + 0.8;
    const dx = cos(angle),
      dy = sin(angle);
    l.push([x - dy * h, y + dx * h]);
    r.push([x + dy * h, y - dx * h]);
    dots.push([x - dy * h * 0.61, y + dx * h * 0.61, h]);
    x += (span * dx) / steps;
    y += (span * dy) / steps;
    angle += bend(q) / steps;
  }
  c.beginPath();
  for (const p of l) c.lineTo(...p);
  for (const p of r.reverse()) c.lineTo(...p);
  paint(c, tint, rim);
  return dots;
}

function eye({ c, oval, spot, t, punch }, x, y, r, color, focus = 0) {
  const q = 0.096 + 0.18 * (1 - Math.pow(0.5 + 0.5 * sin(t * 1.1), 43));
  oval(x, y, r, r * 0.89, ink);
  oval(x, y, r * 0.83, r * 0.71, color);
  oval(x + (sin(t) * 0.083 + focus) * r, y, r * 0.66, r * q * (1 + 0.26 * punch[0]), ink);
  oval(x - 0.37 * r, y - 0.32 * r, 0.113 * r, 0.107 * r, '#ffffff');
  spot(x, y - r * 0.7, r * 0.86, '#fff8d23b');
  c.beginPath();
  c.arc(x, y, r * 1.063, 3.53, 5.78);
  stroke(c, color, 3);
}

export function cuttle(s) {
  const { c, design, w, t } = s;
  water(s);
  const form = livery(design);
  for (let i = 0; i <= (form.partner ? 1 : 0); i++) {
    c.save();
    const side = form.direction * (i ? -1 : 1);
    const scale = form.partner ? 0.639 - 0.036 * i : 1;
    c.scale(Math.min(1, w / 693), Math.min(1, w / 693));
    if (form.partner) c.translate(-side * (312 + 28 * cos(0.47 * t)), side * (114 + 23 * sin(0.29 * t)));
    c.scale(-scale * side, scale);
    mantle(s, form, t + (PI * i) / form.frequency);
    c.restore();
  }
}

function mantle(s, form, t) {
  const { c, m, a, b, d, punch, wash, inflect, oval, gradient } = s;
  const colors =
    form.pattern === 1
      ? ['#371061', '#2f83d5', '#61e4d7']
      : form.pattern === 2
        ? ['#9e163c', '#fa7336', '#ffe791']
        : s.colors;
  c.rotate(-0.2 + 0.14 * cos(t * 0.49) + 0.13 * wash[1]);
  c.translate(53 * cos(t * 0.71), 34 * sin(t * 0.54));
  const strike = (0.5 + 0.5 * sin(t * 0.61 + 1.21 * s.v[11] + 0.44 * s.mass[0])) ** 6;
  for (const side of [-1, 1]) {
    const knots = ribbon(
      c,
      -154,
      31 * side,
      PI - 0.33 * side,
      39,
      289 + 49 * s.stroke.part(2, 0.61, side * 0.25) + 111 * strike,
      9,
      (u) => 1.03 * sin(5 * u + 0.81 * t) + side * (0.27 + 1.09 * s.stroke.part(2, u, side * 0.25)),
      ink,
      colors[1]
    );
    const [x, y] = knots.at(-1);
    oval(x, y, 26, 10, colors[2]);
  }
  for (let i = 0; i < 8; i++) {
    const k = i / 7 - 0.5;
    ribbon(
      c,
      -159,
      121 * k,
      PI - 1.58 * k,
      32,
      259 + 96 * a[i][2] + 61 * m[i],
      14 + 7 * m[i],
      (u) => 3.4 * sin(9 * u + t + i) + 3 * k + 0.7 * inflect[0],
      colors[i % 3] + 'dc',
      ice + '77'
    );
  }
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(-151, 0);
    for (let j = 0; j < 121; j++) {
      const x = j / 120,
        y =
          sin(x * PI) *
            (176 +
              26 * sin(29 * x + 4.7 * t + 1.54 * s.stroke.part(1, 1 - x, side * 0.17)) +
              24 * m[j % 12]) +
          31;
      c.lineTo(-151 + 544 * x, side * y);
    }
    c.lineTo(347, 0);
    paint(c, colors[0] + '71', ice, 3);
  }
  oval(
    106,
    0,
    288,
    141 + 13 * punch[0] - 17 * s.stroke.at(0, 0.26),
    gradient(99, -147, 119, 152, colors[0], colors[1], colors[2], ink)
  );
  c.save();
  c.clip();
  const response = form.frequency * t + 0.42 * s.tideIn[3] + 0.29 * s.tideOut[1];
  // A pluck at the head travels along the mantle. Carry it through
  // stripes, eyespots or blotches without turning up their brightness.
  const skin = (x, y) => s.stroke.part(2, (x + 120) / 510, y / 320);
  if (form.pattern === 0)
    for (let j = 0; j < 24; j++) {
      const x = 629 * ((j / 24 + response / TAU) % 1) - 202;
      c.beginPath();
      c.moveTo(x, -168);
      c.quadraticCurveTo(x + 114 + 43 * skin(x, 0), 49 + 24 * skin(x, 120), x, 164);
      stroke(c, colors[(j + 1) % 3] + '9d', 11 + 6 * m[j % 12]);
    }
  if (form.pattern === 1)
    for (let j = 0; j < 40; j++) {
      const x = -146 + (j % 8) * 76 + 23 * a[j][0],
        y = -110 + ((j / 8) | 0) * 57 + 21 * d[j][2];
      const pulse = sin(response - 0.011 * x);
      const stretch = 1 + 0.47 * skin(x, y);
      const rx = (22 + 6 * pulse) * stretch,
        ry = 19 / stretch;
      oval(x, y, rx, ry, ink + '9c');
      oval(x, y, rx, ry, colors[2], 4 + 2 * pulse);
    }
  if (form.pattern === 2)
    for (let j = 0; j < 67; j++) {
      const x = 137 + 335 * a[j][0],
        y = d[j][2] * 161;
      const radius = 23 + 17 * b[j][3] + 6 * sin(response - 0.013 * x);
      const stretch = 1 + 0.48 * skin(x, y);
      oval(x, y, (radius * 1.21) / stretch, radius * stretch, colors[j % 3] + '99');
    }
  s.spot(111 - 318 * cos(response), 0, 162, colors[2] + '9d');
  for (let i = 0; i < 351; i++) {
    const x = 136 + 349 * a[i][1],
      y = d[i][0] * 152,
      r = 3 + 5 * abs(b[i][2]);
    oval(x + 11 * skin(x, y), y, r, r * 0.74, i % 4 ? '#1320538a' : pearl);
  }
  c.restore();
  oval(-136, 0, 104, 123, gradient(-146, -93, -97, 131, colors[0], colors[1], '#111143'));
  for (const side of [-1, 1]) eye(s, -166, side * 77, 39, pearl);
}
