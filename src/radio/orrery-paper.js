import { TAU, clamp, smooth } from '../random.js';
import { horse } from './wonders/carving.js';

const { sin, cos, floor } = Math;
const scale = 8,
  size = 250;
const lands = [
  ['#4f9a3c', '#2f6f2c', '#2c7fb8'],
  ['#dbe8fb', '#ffffff', '#6fa9d6'],
  ['#dd9a4c', '#4d8a4a', '#2a9aa0'],
  ['#1c5fae', '#f4e6bd', '#57b7a8'],
];
const colors = ['#a58a78', '#e8b768', '', '#c5502c', '#d99a62', '#e3c47f', '#8fd6d8', '#3d6fe0'];
const orbits = [92, 128, 0, 218, 258, 312, 356, 392];
// Where the third planet stands. It keeps its place, so that one can always
// fall towards it.
const third = [-150, -128];

// The machine on its small world, on a planet of the same machine, and so on:
// the drawing calls itself.
export function orrery({ c, t, clock, m, v, design, oval, line, spot, bead, punch, lightBands }) {
  const first = floor(4 * (((0.35 * (design[6] + 1) + design[9]) % 1) + 1)) % 4;
  const trip = clock / 24,
    grown = scale ** (trip % 1);
  const machine = (depth) => {
    const [ground, wood, water] = lands[(((floor(trip) + depth + first) % 4) + 4) % 4];
    const g = c.createRadialGradient(-90, 120, 20, 0, size, size * 1.05);
    g.addColorStop(0, ground);
    g.addColorStop(0.75, ground);
    g.addColorStop(1, '#182246');
    oval(0, size, size, size, g);
    oval(80, 190, 74, 46, water);
    oval(-110, 300, 90, 60, water);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        r = size * 0.95 * ((i + 0.5) / 26) ** 0.5;
      const x = r * cos(a),
        y = size + r * sin(a);
      if (i % 3) oval(x, y, 9, 13, wood);
      else {
        c.fillStyle = '#7a3f2a';
        c.fillRect(x - 9, y - 7, 18, 14);
        c.fillStyle = `rgba(255,205,110,${0.4 + 0.6 * clamp(lightBands[i % 12])})`;
        c.fillRect(x - 5, y - 3, 10, 6);
      }
    }
    // The foot, the wheels, the ring on its legs.
    for (const s of [-1, 1]) {
      line(s * 150, 60, s * 330, -84, '#a8743a', 9);
      line(s * 60, 30, s * 160, -52, '#7d5328', 7);
    }
    oval(0, -128, 420, 66, '#8a5d2a', 13);
    oval(0, -130, 420, 66, '#f0bd63', 5);
    oval(0, 6, 128, 26, '#8a5d2a');
    oval(0, -6, 128, 26, '#e0a64c');
    for (let i = 0; i < 4; i++) {
      const a = (i % 2 ? -1 : 1) * t * (0.2 + 0.1 * i),
        r = 104 - 20 * i,
        y = -22 - 13 * i;
      oval(0, y, r, r * 0.22, i % 2 ? '#a8602f' : '#cf9440', 8);
      for (let k = 0; k < 6; k++)
        line(0, y, r * cos(a + (k * TAU) / 6), y + 0.22 * r * sin(a + (k * TAU) / 6), '#b77f38', 5);
    }
    line(0, 0, 0, -128, '#b77f38', 12);
    const bodies = orbits.map((r, i) => {
      const a = i === 2 ? 0 : i * 2.4 + design[3] + (t * 34) / r + 0.03 * m[i];
      return i === 2 ? [...third, -1, i] : [r * cos(a), -128 + 0.16 * r * sin(a), sin(a), i];
    });
    bodies.push([0, -134, 0, 8]);
    bodies.sort((p, q) => p[2] - q[2]);
    for (const [x, y, , i] of bodies) {
      if (i === 8) {
        spot(0, y, 110 + 30 * punch[0], '#ffab42a0');
        oval(0, y, 34, 34, '#ffc24a');
        oval(-4, y - 5, 24, 23, '#ffe6a0');
        continue;
      }
      line(0, -70, x, y + 44, '#94642e', 5);
      line(x, y + 44, x, y, '#d49a48', 4);
      if (i !== 2) bead(x, y, [9, 14, 0, 12, 27, 21, 16, 17][i], colors[i]);
      if (i === 5) oval(x, y, 40, 9, '#e8cf9a', 4);
    }
    if (depth > 1) return;
    c.save();
    c.translate(...third);
    c.scale(1 / scale, 1 / scale);
    machine(depth + 1);
    c.restore();
  };
  const fixed = third.map((x) => x / (1 - 1 / scale));
  c.save();
  c.translate(12 * v[4], -20);
  c.translate(...fixed);
  c.scale(grown * scale, grown * scale);
  c.translate(...fixed.map((x) => -x));
  machine(-1);
  c.restore();
  // Now and then the old figure of the horse runs over the sky.
  const run = clock % 48,
    here = smooth(20, 22, run) * smooth(34, 32, run);
  if (!here) return;
  c.globalAlpha = here;
  const at = ([x, y]) => [(run - 27) * 26 + 330 * x, -190 - 300 * y];
  for (const [p, q, r] of horse((0.95 * clock) % 1)) {
    line(...at(p), ...at(q), '#a9c8ff66', 300 * r);
    line(...at(p), ...at(q), '#fff1cf', 2.5);
    oval(...at(q), 4, 4, '#ffffff');
  }
  c.globalAlpha = 1;
}
