import { TAU, random } from '../random.js';
import { tour } from './chamber-tale.js';

// In section, the spiral holds a sequence of tide pools. Each has two
// layers of nacre and a floating, translucent skeleton. The outer wall
// and the live view through the last septum are rendered separately.
const { sin, cos, PI } = Math;
export const cell = 768;
export const lookout = { x: 500, y: 430, r: 262 };
const colors = [
  ['#062334', '#057483', '#69ffe5', '#ffd982'],
  ['#16132d', '#645199', '#91d3ff', '#ff9766'],
  ['#1b163a', '#883579', '#ffa0ce', '#6efbd5'],
  ['#062231', '#125da0', '#54e3ff', '#ffe186'],
];

function circle(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
function ring(c, x, y, r, width, color) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function basin(c, rng, pool) {
  const [black, blue, pearl, gold] = pool.ink;
  const wash = c.createRadialGradient(467, 390, 30, 500, 500, 680);
  wash.addColorStop(0, blue);
  wash.addColorStop(0.53, black);
  wash.addColorStop(0.71, blue);
  wash.addColorStop(1, '#020719');
  c.fillStyle = wash;
  c.fillRect(0, 0, 1000, 1000);
  // Each deposition line runs uninterrupted behind the animal.
  for (let i = 0; i < 44; i++) {
    const edge = i / 43;
    c.beginPath();
    for (let j = 0; j <= 120; j++) {
      const a = TAU * j / 120;
      const r = 215 + edge * 415 + 19 * sin(3 * a - 6 * edge) + 23 * cos(7 * a + pool.spokes);
      c.lineTo(500 + r * cos(a), 500 + r * sin(a));
    }
    c.lineWidth = i % 9 ? 1.4 : 3.1;
    c.strokeStyle = i % 9 ? pearl + '24' : gold + '69';
    c.stroke();
  }
  for (let j = 0; j < 205; j++) {
    const x = rng() * 1000, y = rng() * 1000;
    const radius = 1.4 + 11 * rng() ** 5;
    circle(c, x, y, radius, pearl + '25');
    circle(c, x - radius * 0.3, y - radius * 0.3, radius * 0.35, '#e5fffeae');
  }
  if (pool === last) {
    const { x, y, r } = lookout;
    circle(c, x, y, r, '#061124');
    for (const [width, offset, color] of [[38, 22, black], [4, 5, pearl], [4, 40, gold], [1.5, 56, pearl]])
      ring(c, x, y, r + offset, width, color);
    for (let j = 0; j < 60; j++) {
      const a = j * TAU / 60;
      circle(c, x + (r + 22) * cos(a), y + (r + 22) * sin(a), j % 5 ? 3 : 8, gold);
    }
  }
}

// A ribbed silica cage. Filaments run from one end of each spine to
// the next. Solid pores on the inner turns give way to hollow ones.
function drifter(c, rng, { ink, spokes, twist, shape }) {
  const [black, blue, pearl, gold] = ink;
  c.translate(500, 500);
  c.rotate(rng() * TAU);
  const halo = c.createRadialGradient(0, 0, 0, 0, 0, 400);
  halo.addColorStop(0, pearl + 'aa');
  halo.addColorStop(0.6, blue + '66');
  halo.addColorStop(1, pearl + '00');
  circle(c, 0, 0, 400, halo);
  const angle = TAU / spokes;
  const blade = c.createLinearGradient(36, 0, 364, 0);
  blade.addColorStop(0, gold);
  blade.addColorStop(0.52, pearl + 'bc');
  blade.addColorStop(1, blue + '44');
  c.lineCap = 'round';
  for (let i = 0; i < spokes; i++) {
    const length = 309 + (shape === 1 && i % 2 ? -65 : 26) + 14 * sin(i * angle * 3);
    const span = length * angle * (shape === 2 ? 0.28 : 0.45);
    const bend = twist * span;
    c.beginPath();
    c.moveTo(44, 0);
    c.bezierCurveTo(130, -span, length, bend - span, length, bend);
    c.bezierCurveTo(length, bend + span, 153, span, 44, 0);
    c.fillStyle = blade;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = pearl;
    c.stroke();
    for (let j = 0; j < 10; j++) {
      const t = j / 10, x = 68 + (length - 68) * t;
      const y = bend * t * t, w = 0.34 * span * sin(PI * t);
      c.beginPath();
      c.moveTo(x, y - w);
      c.quadraticCurveTo(x + 29, y, x, y + w);
      c.lineWidth = 2.1;
      c.strokeStyle = black + 'b0';
      c.stroke();
      if (j > 2 && j % 2 === 0) {
        circle(c, x, y, 5, black);
        ring(c, x, y, 6, 1.7, pearl);
      }
    }
    c.beginPath();
    c.moveTo(length, bend);
    c.quadraticCurveTo(length + 46, bend * 1.15, length + 64, 2 * bend);
    c.lineWidth = 3;
    c.strokeStyle = gold;
    c.stroke();
    circle(c, length + 64, 2 * bend, 6, '#f6ffe7');
    c.rotate(angle);
  }
  for (let j = 0; j < 3; j++) {
    ring(c, 0, 0, 89 - j * 13, 5 - j, j % 2 ? gold : black);
    for (let i = 0; i < spokes; i++) {
      const a = angle * (i + j / 2), r = 83 - j * 13;
      circle(c, r * cos(a), r * sin(a), 4 + j, j % 2 ? pearl : gold);
    }
  }
  circle(c, 0, 0, 46, black);
  ring(c, 0, 0, 43, 4, pearl);
  circle(c, -11, -8, 19, gold);
  circle(c, -16, -13, 8, '#fff8df');
}

export const rooms = Array.from({ length: tour }, (_, i) => ({
  ink: colors[i % colors.length],
  spokes: [7, 13, 19, 10, 17, 23, 9, 15, 21, 8, 14, 26][i],
  twist: (i % 2 ? 1 : -1) * (0.26 + 0.24 * (i % 3)),
  shape: i % 3,
  sway: [500, 500, i % 2 ? 0.12 : -0.13, 16],
}));
export const last = { ink: colors[0], spokes: 12, sway: [500, 430, 0, 0] };

export function paint(room, part, seed, size = cell) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = room === last && part === 'guest' ? 1 : size;
  const c = canvas.getContext('2d');
  c.scale(size / 1000, size / 1000);
  if (part === 'set') basin(c, random(seed), room);
  else if (room !== last) drifter(c, random(seed), room);
  return canvas;
}
