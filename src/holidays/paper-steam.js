import { clamp, mix, random, smooth } from '../random.js';
import { herd, limbs } from '../steam-bones.js';
import { face } from './kitten.js';

const { sin, max } = Math;
const lit = [226, 232, 248],
  dim = [150, 158, 204];

// The paper engine breathes out the same animals, cut from soft tissue.
export function paperSteam(seed, gaits) {
  const animal = herd(random(seed ^ 0x571e4), gaits);
  const order = Array.from({ length: limbs }, (_, i) => i);
  // Where it runs, in pixels from the middle of the sheet, and how far it is on
  // its way to the edge. It moves by its steps, never the other way about.
  let place = null,
    along = -1,
    speed = 0,
    then = 0;
  const begin = (t) => {
    place = null;
    along = -1;
    animal.begin(t);
  };
  return {
    begin,
    leave: animal.leave,
    strike: animal.strike,
    // still: somebody is looking at it. One that has set off runs on; the next
    // one stays.
    step(t, air, dt, still) {
      animal.hold(still && along < -0.7);
      speed = animal.step(t, air.accent.fresh && air.accent.strength > 0.55, dt, along);
      if (along > 1.25) animal.leave(t, false);
      if (animal.over(t)) begin(t);
    },
    // `from` is the chimney. It sets out `x` from the middle, for the edge.
    draw(d, t, from, x, y, size, way, edge) {
      const ground = place === null ? 0 : speed * clamp(t - then, 0, 0.1);
      then = t;
      place = (place ?? x) + ground * size * animal.state.scale;
      along = (2 * (place - x)) / (edge - x) - 1;
      const s = animal.pose(t, ground);
      s.struck.length = 0;
      if (s.fade <= 0) return;
      x = way * place;
      const { c, oval } = d;
      const { line, girth } = s;
      const far = (i) => girth[4 * i + 2];
      order.sort((a, b) => far(b) - far(a) || a - b);
      const rise = smooth(0.2, 3, s.age);
      const k = size * s.scale * (0.3 + 0.7 * rise);
      x = mix(from[0], x, rise);
      y = mix(from[1] - 20, y, rise);
      // Puffs climb from the chimney into the animal.
      const toX = x + way * k * s.root[0],
        toY = y - k * s.root[1];
      for (const [tone, shift] of [
        [dim, 0],
        [lit, -4],
      ]) {
        c.globalAlpha = s.fade * 0.9;
        for (let i = 0; i < 16; i++) {
          const u = (i + ((0.9 * t) % 1)) / 16,
            r = mix(9, 0.24 * k, u) * (1 + 0.15 * sin(2.4 * i));
          oval(
            mix(from[0], toX, u * u * (3 - 2 * u)) + shift * way * -0.5,
            mix(from[1], toY, u) + shift,
            r,
            r,
            `rgb(${tone})`,
          );
        }
      }
      c.save();
      c.translate(x, y);
      c.scale(way * k, -k);
      // Rim, body and light are one drawing shifted twice, so no seam shows between limbs.
      for (const [grow, dx, dy, tone, alpha] of [
        [0.05, 0, 0, dim, 0.2],
        [0, 0, 0, dim, 1],
        [-0.026, 0.012 * way, 0.026, lit, 1],
      ]) {
        c.globalAlpha = s.fade * alpha;
        for (const i of order) {
          const [ax, ay, bx, by] = line.subarray(4 * i, 4 * i + 4);
          const [ra, rb, back] = girth.subarray(4 * i, 4 * i + 3);
          const shade = 1 - 0.2 * clamp(Math.abs(back));
          c.fillStyle = `rgb(${tone.map((v) => Math.round(v * shade))})`;
          limb(c, ax + dx, ay + dy, bx + dx, by + dy, max(0.008, ra + grow), max(0.004, rb + grow));
        }
      }
      if (s.form > 0.5) {
        c.globalAlpha = s.fade * smooth(0.5, 0.95, s.form);
        const [ex, ey, r] = s.eye;
        oval(ex, ey, 1.2 * r, 1.2 * r, '#1d1838');
        oval(ex + 0.3 * r, ey + 0.4 * r, 0.4 * r, 0.4 * r, '#fff3d2');
        const [mx, my, nx, ny] = s.mouth;
        c.strokeStyle = '#4c4774';
        c.lineWidth = 0.018;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(mx, my);
        c.quadraticCurveTo((mx + nx) / 2, (my + ny) / 2 - 0.04, nx, ny);
        c.stroke();
      }
      c.restore();
    },
  };
}

// Two discs and the band that joins them.
function limb(c, ax, ay, bx, by, ra, rb) {
  const l = Math.hypot(bx - ax, by - ay) || 1e-5;
  const nx = (ay - by) / l,
    ny = (bx - ax) / l;
  c.beginPath();
  c.arc(ax, ay, ra, 0, 7);
  c.fill();
  c.beginPath();
  c.arc(bx, by, rb, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo(ax + nx * ra, ay + ny * ra);
  c.lineTo(bx + nx * rb, by + ny * rb);
  c.lineTo(bx - nx * rb, by - ny * rb);
  c.lineTo(ax - nx * ra, ay - ny * ra);
  c.fill();
}

// He rises behind the hills, as large as they are, and watches the steam.
export function giantKitten(d, t, up, side, stroke, hit = 0) {
  if (up <= 0) return;
  const { c, oval } = d;
  c.save();
  c.translate(-430 * side, -205 + 520 * (1 - up));
  c.scale(1.25, 1.25);
  oval(-190 * side, 190, 280, 190, '#dc6a2b');
  oval(0, 150, 105, 110, '#ffdfaa');
  const blink = max(0, 1 - Math.abs(((t + 1.3) % 4.1) - 0.13) / 0.13);
  const pose = {
    up: 1,
    roll: 0.7 * sin(0.62 * t),
    turn: 0,
    ear: 0.3 * sin(2.1 * t),
    follow: 0,
    pitch: 0,
    height: 0,
    nod: 0,
    eyes: smooth(0.2, 0.7, up) * (1 - blink),
    jaw: 0,
    lick: 0,
    reach: 0,
    mote: 1,
    moteX: (173 + 118 * side) / 146,
    moteY: 0.5,
  };
  face(d, pose, 0, 0, false, stroke);
  // A paw comes round and strikes the smoke.
  if (hit > 0) {
    const x = mix(120, 330, hit) * side,
      y = 150 - 230 * sin(1.9 * hit);
    c.lineCap = 'round';
    c.strokeStyle = '#dc6a2b';
    c.lineWidth = 84;
    c.beginPath();
    c.moveTo(110 * side, 230);
    c.quadraticCurveTo(230 * side, 190, x, y);
    c.stroke();
    oval(x, y, 54, 50, '#ffdfaa');
    oval(x, y + 14, 21, 15, '#e58a80');
    for (const [dx, dy] of [
      [-31, -4],
      [-12, -20],
      [12, -20],
      [31, -4],
    ])
      oval(x + dx, y + dy, 8, 10, '#e58a80');
  }
  c.restore();
}

// Baubles of the tree the valley lies under.
export function overhead({ c, oval, line }, up, width, height) {
  if (up <= 0) return;
  const top = -height / 2;
  for (const [x, y, r, tone, glint] of [
    [-0.41, 120, 74, '#b21b30', '#ff8a86'],
    [0.42, 90, 62, '#0f7e70', '#84e0cd'],
  ]) {
    const at = top + y - 240 * (1 - up);
    line(x * width, top - 260, x * width, at - r, '#d9a94e', 5);
    oval(x * width, at - r, 0.24 * r, 0.2 * r, '#e8bd62');
    oval(x * width, at, r, r, tone);
    oval(x * width - 0.34 * r, at - 0.36 * r, 0.2 * r, 0.14 * r, glint);
  }
  c.globalAlpha = 1;
}
