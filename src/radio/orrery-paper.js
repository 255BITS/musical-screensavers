import { TAU, clamp, smooth } from '../random.js';

const { sin, cos, floor } = Math;
const scale = 8,
  size = 250;
// The ground, what stands on it, its seas, and the light in its windows. The same six
// worlds as orrery-lands.js.
const lands = [
  ['#2a2220', '#0d0b0d', '#d8470e', '255,120,30'],
  ['#5d6d7c', '#8fb0bf', '#16384a', '120,200,230'],
  ['#6b4329', '#d8c8a4', '#0a080a', '255,150,60'],
  ['#0c2422', '#20261f', '#157a5c', '200,215,110'],
  ['#2a0f18', '#0e070b', '#3a0410', '255,40,70'],
  ['#1b181f', '#0b0a0e', '#050509', '255,150,60'],
];
const colors = ['#6d5140', '#b08a50', '', '#8a3418', '#a5683c', '#a08050', '#2c6a68', '#1f3f86'];
const orbits = [92, 128, 0, 218, 258, 312, 356, 392];
// Where the third planet stands. It keeps its place, so that one can always
// fall towards it.
const third = [-150, -128];

// The machine on its small world, on a planet of the same machine, and so on:
// the drawing calls itself.
export function orrery({ c, t, clock, m, v, design, oval, line, spot, bead, punch, lightBands }) {
  const n = lands.length,
    first = floor(n * (((0.35 * (design[6] + 1) + design[9]) % 1) + 1)) % n;
  // Two worlds and more inwards, then quickly two out again.
  const u = clock % 72,
    trip = floor(clock / 72) / 4 + Math.min(u, 54) / 24 - 2 * smooth(54, 72, u),
    grown = scale ** (trip - floor(trip));
  const machine = (depth) => {
    const [ground, dark, water, glow] = lands[(((floor(trip) + depth + first) % n) + n) % n];
    const g = c.createRadialGradient(-90, 120, 20, 0, size, size * 1.05);
    g.addColorStop(0, ground);
    g.addColorStop(0.75, ground);
    g.addColorStop(1, '#08080d');
    oval(0, size, size, size, g);
    // Its seas are long crooked rifts.
    for (let i = 0; i < 5; i++) {
      let x = -190 + 40 * (i % 3),
        y = 130 + 62 * i;
      for (let k = 0; k < 7; k++) {
        const to = x + 44 + 12 * sin(3 * i + k),
          down = y + 26 * sin(2.3 * i + 1.9 * k);
        if (Math.hypot(to, down - size) < 0.92 * size) line(x, y, to, down, water, 9 + 7 * sin(1 + k + i));
        [x, y] = [to, down];
      }
    }
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        r = size * 0.95 * ((i + 0.5) / 26) ** 0.5;
      const x = r * cos(a),
        y = size + r * sin(a);
      // Spires, and in every third a lit window.
      const h = 26 + 9 * (i % 4);
      line(x, y + 8, x, y - 0.4 * h, dark, 9);
      line(x, y - 0.4 * h, x, y - h, dark, 3);
      if (i % 3) continue;
      c.fillStyle = `rgba(${glow},${0.4 + 0.6 * clamp(lightBands[i % 12])})`;
      c.fillRect(x - 2, y - 6, 4, 9);
    }
    // The foot, the wheels, the ring on its legs.
    for (const s of [-1, 1]) {
      line(s * 150, 60, s * 330, -84, '#6a4822', 9);
      line(s * 60, 30, s * 160, -52, '#4a3018', 7);
    }
    oval(0, -128, 420, 66, '#4a3218', 13);
    oval(0, -130, 420, 66, '#a87a3a', 5);
    oval(0, 6, 128, 26, '#4a3218');
    oval(0, -6, 128, 26, '#8a6230');
    for (let i = 0; i < 4; i++) {
      const a = (i % 2 ? -1 : 1) * t * (0.2 + 0.1 * i),
        r = 104 - 20 * i,
        y = -22 - 13 * i;
      oval(0, y, r, r * 0.22, i % 2 ? '#6a3a1e' : '#8f652c', 8);
      for (let k = 0; k < 6; k++)
        line(0, y, r * cos(a + (k * TAU) / 6), y + 0.22 * r * sin(a + (k * TAU) / 6), '#7a5426', 5);
    }
    line(0, 0, 0, -128, '#7a5426', 12);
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
      line(0, -70, x, y + 44, '#5c3e1e', 5);
      line(x, y + 44, x, y, '#8a632e', 4);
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
}
