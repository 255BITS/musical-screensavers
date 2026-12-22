import { clamp, mix, random, smooth, TAU } from '../random.js';
import { FLOOR, Play, arch, bow, cast, exit, gate, lane, ray, split } from './prism-play.js';

const { sin, cos, max } = Math;
const hues = ['#ff3a30', '#ff8a1c', '#ffd21f', '#35cc55', '#2fc3ea', '#4468ff', '#b04cff'];
const white = '#f4f1ea';

// The same play on paper: one ray, one white bird, seven birds, and white again.
export function prism({ c, w, h, clock, m, meter, design, punch, cache, rect, spot, gradient, colors }) {
  if (!cache.play) {
    cache.air = { beats: 0 };
    cache.omen = { value: { y: -1 } };
    const stage = { rng: random(1 + Math.floor(1e4 * (1 + design[3]))), air: cache.air, simulations: [] };
    cache.play = new Play(stage, cache.omen, false);
    cache.low = punch[0];
  }
  const { play, air, omen } = cache;
  const dt = clamp(clock - (cache.at ?? clock), 0, 0.1);
  cache.at = clock;
  if (punch[0] - cache.low > 0.2) air.beats++;
  cache.low += (punch[0] - cache.low) * 4 * dt;
  // Every other time the flock comes.
  omen.value.y = play.round % 2 ? 1 : -1;
  play.step(dt, meter);
  const t = play.age;

  const out = play.many
    ? 0
    : smooth(split + 0.7, split + 5.6, t) * (1 - smooth(play.merge + 2.6, play.merge + 7, t));
  const k = play.many ? 105 : 142;
  const eye = mix(0.2, 8.1, out),
    high = play.many ? 1.2 : mix(0.2, 0.8, out);
  const X = (x) => (x - eye) * k,
    Y = (y) => (high - y) * k;
  const ground = Y(FLOOR);
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, '#070716');
  spot(0, -40, 900, colors[1] + '38');
  rect(-1.4 * w, ground, 2.8 * w, 2 * h, gradient(0, ground, 0, ground + 320, '#0b0a18', '#040409'));

  const lit =
    smooth(-0.6, 1.4, t) *
    (1 - (play.many ? smooth(split + 15, split + 18, t) : smooth(1, 3.5, t - play.lift)));
  const far = max(0, t - split + 0.12) * 5.2;
  c.lineCap = c.lineJoin = 'round';
  const line = (points, color, wide, alpha) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(X(x), Y(y));
    c.strokeStyle = color;
    c.globalAlpha = alpha * 0.25;
    c.lineWidth = wide * 3.5;
    c.stroke();
    c.globalAlpha = alpha;
    c.lineWidth = wide;
    c.stroke();
    c.globalAlpha = 1;
  };
  const from = eye - 1.4 * (w / k),
    reach = mix(from, gate[0], smooth(0, 1, lit));
  if (lit > 0.01)
    line(
      [
        [from, ray(from)],
        [reach, ray(reach)],
      ],
      white,
      5,
      0.9 * lit,
    );
  if (far > 0 && lit > 0)
    hues.forEach((hue, i) => {
      const points = [[gate[0], gate[1]]];
      const pluck = 0.05 * Math.exp(-3.2 * play.hopped[i]) * sin(38 * play.hopped[i]);
      for (let x = exit[0]; x < Math.min(gate[0] + far, eye + (1.4 * w) / k); x += 0.25)
        points.push([x, lane(i, x) + pluck * smooth(2, 6, x)]);
      line(points, hue, 3.5, lit * (0.55 + 0.45 * m[Math.floor(1.7 * i)]));
    });

  // The glass, and its image in the table.
  for (const down of [false, true]) {
    c.save();
    if (down) {
      c.translate(0, 2 * ground);
      c.scale(1, -1);
      c.globalAlpha = 0.2;
    }
    const corner = (x, y) => [X(x), Y(y)];
    const tri = (s) => {
      c.beginPath();
      for (const a of [0, 1, 2]) {
        const q = Math.PI / 2 + (a * TAU) / 3;
        c.lineTo(...corner(1.7 * s * cos(q), FLOOR + 0.85 + 1.7 * s * sin(q)));
      }
      c.closePath();
    };
    tri(1);
    c.fillStyle = gradient(X(-1.4), 0, X(1.4), 0, '#8fa0ff90', '#2a2a8c90', '#7a4bc080');
    c.fill();
    c.strokeStyle = '#eef2ff';
    c.lineWidth = 4;
    c.stroke();
    tri(0.84);
    c.strokeStyle = '#b8c4ff70';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }

  const seat = [0, 0, 0, 0, 0, 0];
  const now = [0, 0, 0, 0, 0, 0];
  if (play.many) {
    for (let i = 0; i < 210; i++) {
      const row = i % 7,
        s = 2.7 * (t - split - 0.9 - (8 * i) / 210),
        R = bow(row);
      if (s < 0 || s > 9 + 2.9 * R) continue;
      const jig = 0.16 * sin(i * 2.4);
      const way = (q) => (q < 9 ? [gate[0] - 9 + q, ray(gate[0] - 9 + q)] : arch(row, q - 9));
      const [x, y] = way(s),
        [x2, y2] = way(s + 0.1);
      const pale = s < 9.4 || s > 9 + 2.3 * R;
      dove(
        c,
        X(x),
        Y(y + jig),
        0.46 * k,
        Y(y2) - Y(y),
        X(x2) - X(x),
        9 * clock + i,
        0,
        pale ? white : hues[row],
      );
    }
  }
  for (let i = 0; i < cast; i++) {
    play.at(i, t, seat);
    if (seat[4] < 0.01) continue;
    play.at(i, t + 0.05, now);
    const sits = seat[5],
      last = i === 7 && t > split + 1,
      near = i < 7 && t > play.lift + 6.5;
    const hop = i < 7 ? max(0, sin(Math.PI * clamp(play.hopped[i] / 0.34))) * sits : 0;
    let dx = now[0] - seat[0],
      dy = seat[1] - now[1];
    if (sits > 0.5) [dx, dy] = [play.look[i] ? -1 : 1, -0.4];
    else if (last || near) [dx, dy] = [-1, 0];
    const beat = last || near ? play.flap[7] : play.flap[i] + play.phase[i];
    const ink = i === 7 || seat[3] > 0.6 ? white : hues[i];
    dove(c, X(seat[0]), Y(seat[1] + 0.17 * hop), 0.95 * seat[4] * k, dy, dx, beat, sits * (1 - hop), ink);
  }
}

// Seen from the side, looking to the right: a body, a fan of a tail, two wings.
function dove(c, x, y, size, dy, dx, beat, fold, color) {
  c.save();
  c.translate(x, y);
  const side = dx < 0 ? -1 : 1;
  c.scale(side * size, size);
  c.rotate(Math.atan2(dy, Math.abs(dx) + 1e-6));
  const wing = (far) => {
    const a = (0.15 + 0.85 * sin(beat - far * 0.3)) * (1 - fold),
      tip = -0.72 * a;
    c.beginPath();
    c.moveTo(0.17, -0.05);
    c.quadraticCurveTo(0.16 + 0.05 * a, tip * 0.6, -0.1 - 0.42 * fold - 0.1 * far, tip - 0.02);
    c.quadraticCurveTo(-0.28 - 0.1 * fold, tip * 0.45 + 0.04, -0.2, 0.02);
    c.closePath();
    c.fill();
  };
  c.fillStyle = color;
  c.globalAlpha = 0.65;
  if (fold < 0.6) wing(1);
  c.globalAlpha = 1;
  c.beginPath();
  c.moveTo(0.55, -0.03);
  c.quadraticCurveTo(0.44, -0.16, 0.32, -0.09);
  c.quadraticCurveTo(0.05, -0.13, -0.3, -0.02);
  c.lineTo(-0.68, 0.0);
  c.lineTo(-0.66, 0.1);
  c.lineTo(-0.3, 0.04);
  c.quadraticCurveTo(0.1, 0.22, 0.38, 0.03);
  c.closePath();
  c.fill();
  c.strokeStyle = '#05050e80';
  c.lineWidth = 0.012;
  wing(0);
  c.stroke();
  c.fillStyle = '#05050e';
  c.beginPath();
  c.arc(0.43, -0.07, 0.014, 0, TAU);
  c.fill();
  c.restore();
}
