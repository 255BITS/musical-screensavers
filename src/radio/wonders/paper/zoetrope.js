import { TAU, clamp, mix, smooth } from '../../../random.js';
import { birds, horse, horses, places, wing } from '../carving.js';

const { abs, sin, cos, floor, PI } = Math;
const tilt = 0.2;
const unit = 178;
const coats = ['#e5cead', '#808994', '#814527', '#302b3a', '#a57746'];
const strides = Array.from({ length: places }, (_, i) => horse(i / places));

// The same machine drawn with a pen: a lamp, a ring of horses, a ring of
// birds, and their shadows on the wall. It stands, it runs up until all is a
// blur, and then the lamp flashes once for each place and they are alive. The
// birds settle on the horses, on the wall and on the drum, and one flies off.
export function zoetrope({ c, cache, clock, meter, m, design, colors, oval, rect, spot, gradient }) {
  const dt = clamp(clock - (cache.last ?? clock), 0, 0.2);
  cache.last = clock;
  const t = (cache.time = (cache.time ?? 0) + dt * meter.activity);
  const hand = design[8] + 0.4 * design[6] < 0 ? -1 : 1;
  const into = t % 34;
  const power = smooth(1, 4, into) * (1 - smooth(30.5, 33.5, into));
  const flash = smooth(5, 6.6, into) * (1 - smooth(29, 30.2, into));
  const blur = smooth(0.1, 0.7, power * meter.activity) * (1 - flash);
  const pulse = floor(t * 15);
  const turned = power === 1 ? pulse : 1.2 * into;
  // While they are alive a coat belongs to a place in the room.
  const turned0 = power === 1 ? pulse % places : 0;
  const y = (h) => -h * unit;
  const phase = (i) => (places - i) % places;
  const angleOf = (i) => (hand * TAU * (i + turned)) / places + 0.12 * sin(0.2 * t);

  // The pair that leaves, in seconds of its own: together, away, and home.
  const age = into - 12.5;
  const wed = smooth(0, 2, age) * (1 - smooth(12.5, 14, age));
  const gone = smooth(2.2, 4, age) * (1 - smooth(10.5, 12.3, age));
  const seat = (i) => {
    const a = angleOf(i) - PI / 2;
    return wed > 0 && abs(a - TAU * Math.round(a / TAU)) <= PI / places;
  };

  // The rods of a horse, or of its shadow, in one color or in its own.
  const steed = (rods, flat, across, up, shade, hide = '#fff6e8') => {
    for (const outline of shade ? [false] : [true, false])
      for (const [p, q, r, s, tint] of rods) {
        c.strokeStyle = shade ?? (outline ? '#2a1c2c' : tint ? '#e9b04c' : hide);
        c.lineWidth = (r + s) * -up + (outline ? 4 : 0);
        c.beginPath();
        c.moveTo(p[0] * flat + (p[2] ?? 0) * across, p[1] * up);
        c.lineTo(q[0] * flat + (q[2] ?? 0) * across, q[1] * up);
        c.stroke();
      }
    if (shade) return;
    c.strokeStyle = colors[2];
    c.lineWidth = 0.13 * -up;
    c.beginPath();
    c.moveTo(-0.03 * flat, 0.61 * up);
    c.lineTo(-0.03 * flat, 0.54 * up);
    c.stroke();
  };
  const flier = (i, flat, across, size, shade, body = 1) => {
    for (const side of [-1, 1]) {
      c.beginPath();
      for (let k = 0; k <= 20; k++) {
        const back = k > 10;
        const p = wing(phase(i) / places, side, (back ? 20 - k : k) / 10, back ? 1 : 0);
        c.lineTo(p[0] * flat + p[2] * across, (0.4 * p[2] * tilt - p[1]) * size);
      }
      c.closePath();
      c.fillStyle = shade ?? (side > 0 ? colors[1] : colors[2]);
      c.fill();
      if (shade) continue;
      c.strokeStyle = '#2a1c2c';
      c.lineWidth = 2;
      c.stroke();
    }
    c.strokeStyle = shade ?? '#fff6e8';
    c.lineWidth = 0.14 * size * body;
    if (body < 0.1) return;
    c.beginPath();
    c.moveTo(-0.22 * flat, 0);
    c.lineTo(0.24 * flat, -0.05 * size);
    c.stroke();
  };
  // Half of a ring, the far one or the near one.
  const seats = (ring, front, draw) => {
    if (blur > 0.99) return;
    c.globalAlpha = 1 - blur;
    for (let i = 0; i < places; i++) {
      const a = angleOf(i),
        depth = sin(a);
      if (depth > 0 !== front) continue;
      const size = ring.scale * unit * (0.94 + 0.12 * depth);
      c.save();
      c.translate(ring.radius * unit * cos(a), y(ring.floor) + ring.radius * unit * tilt * depth);
      draw(i, -sin(a) * hand * size, cos(a) * size, size);
      c.restore();
    }
    c.globalAlpha = 1;
  };
  const milk = (ring, from, to, front, color) => {
    for (let i = 0; i < 12; i++) {
      c.globalAlpha = 0.34 * blur * (0.6 + 0.4 * sin(1.9 * i + 5 * t));
      const h = y(ring.floor + mix(from, to, i / 11));
      const r = ring.radius * unit;
      oval(0, h, r, r * tilt, color, ((to - from) * unit) / 9, front ? 0 : PI, front ? PI : TAU);
    }
    c.globalAlpha = 1;
  };
  const drum = (r, from, to, side, top) => {
    const R = r * unit;
    c.fillStyle = side;
    c.beginPath();
    c.ellipse(0, y(from), R, R * tilt, 0, 0, PI);
    c.ellipse(0, y(to), R, R * tilt, 0, PI, 0, true);
    c.fill();
    oval(0, y(to), R, R * tilt, top);
    oval(0, y(to), R, R * tilt, '#e7b65c', 2.4);
  };

  c.translate(0, 330);
  rect(-1400, -1000, 2800, 1000, gradient(0, -900, 0, 0, colors[0], '#5a3040'));
  spot(0, -330, 1050, '#ffb76acc');
  // The moon, where the first of the shadows is wed.
  spot(0, -500, 430, '#fff1cf66');
  oval(0, -500, 205, 205, '#f6e8c8');
  for (const [x, h, r] of [
    [-70, -570, 52],
    [40, -600, 38],
    [80, -500, 46],
    [-30, -420, 34],
  ])
    oval(x, h, r, 0.8 * r, '#dccdb4');
  // Shadows, as high as the room.
  const dark = '#4d3646';
  if (blur < 0.99) {
    for (let i = 0; i < places; i++) {
      const a = angleOf(i),
        deep = -sin(a);
      if (deep < 0.12) continue;
      c.globalAlpha = (1 - blur) * smooth(0.1, 0.45, deep);
      const size = 1.75 * unit;
      c.save();
      c.translate(6.1 * unit * cos(a), -30);
      steed(strides[phase(i)], deep * hand * size, cos(a) * size, -size, dark);
      const big = size * (1 + 0.3 * wed);
      c.translate(0, -mix(3.5, 1.3, wed) * unit);
      flier(i, deep * hand * big, cos(a) * big, big, dark, 1 - wed);
      c.restore();
    }
    c.globalAlpha = 1;
  }
  rect(-1400, 0, 2800, 500, gradient(0, 0, 0, 240, '#3a2230', '#120b16'));
  drum(2.86, -0.12, 0.2, gradient(-500, 0, 500, 0, '#0c0910', '#3a2c40', '#0c0910'), '#1a1420');
  drum(2.7, 0.2, horses.floor, gradient(-480, 0, 480, 0, '#5a3408', '#f4cc78', '#5a3408'), '#1c1520');
  spot(0, y(0.42), 330, '#ffb76a55');
  milk(horses, 0.08, 0.64, false, '#fff2dc');
  const ride = (i, flat, across, size) => {
    if (!seat(i)) steed(strides[phase(i)], flat, across, -size, null, coats[(i + turned0) % 5]);
  };
  const perch = (i, flat, across, size) => {
    if (!seat(i)) flier(i, flat, across, size);
  };
  // The horse that has taken the wings of the bird above it.
  const free = (front) => {
    const i = Array.from({ length: places }, (_, k) => k).find(seat);
    const a = PI / 2 + hand * TAU * smooth(2, 12.3, age);
    // Late in its flight it comes close to us.
    const past = smooth(7.5, 9.5, age) * (1 - smooth(10, 12, age));
    if (i === undefined || sin(a) >= 0 !== front) return;
    const size = horses.scale * unit * (1 + 0.55 * gone * (1 + 1.5 * past)) * (0.94 + 0.12 * sin(a));
    const r = mix(horses.radius, 3.2, gone) * unit;
    const flat = -sin(a) * hand * size,
      across = cos(a) * size;
    c.save();
    c.translate(r * cos(a), y(mix(horses.floor, 1.5 - 0.7 * sin(a), gone)) + r * tilt * sin(a));
    spot(0, -0.5 * size, 1.5 * size, '#ffe2a066');
    steed(strides[phase(i)], flat, across, -size);
    c.translate(0.06 * flat, -mix(birds.floor - horses.floor + 0.5, 0.64, wed) * size);
    flier(i, 1.3 * flat, 1.3 * across, 1.3 * size, null, 1 - wed);
    c.restore();
  };
  if (wed > 0) free(false);
  seats(horses, false, ride);
  milk(birds, -0.1, 0.24, false, colors[1]);
  seats(birds, false, perch);
  // The lamp.
  const glow = 0.9 + 0.1 * clamp(m[0]);
  spot(0, y(1), 330 * glow, '#ffd08a');
  rect(-0.5 * unit, y(1.48), unit, 1.02 * unit, gradient(-90, 0, 90, 0, '#ffb45c', '#fffbe6', '#ffb45c'));
  // Slits round the lamp, and a striped dome on it.
  for (let i = -3; i <= 3; i++) {
    const x = 0.5 * unit * sin(i * 0.42);
    rect(x - 4, y(1.46), 8, 0.96 * unit, '#c4852f');
  }
  rect(-0.28 * unit, y(1.9), 0.56 * unit, 0.4 * unit, '#d99a3c');
  for (let i = -1; i <= 1; i++) oval(0.17 * unit * i, y(1.72), 9, 9, '#fff3cf');
  c.beginPath();
  c.moveTo(-0.32 * unit, y(1.9));
  c.bezierCurveTo(-0.55 * unit, y(2.25), -0.12 * unit, y(2.4), 0, y(2.7));
  c.bezierCurveTo(0.12 * unit, y(2.4), 0.55 * unit, y(2.25), 0.32 * unit, y(1.9));
  c.fillStyle = colors[2];
  c.fill();
  c.strokeStyle = '#ffe2a2';
  c.lineWidth = 5;
  for (const x of [-0.2, 0, 0.2]) {
    c.beginPath();
    c.moveTo(x * unit, y(1.9));
    c.quadraticCurveTo(1.7 * x * unit, y(2.25), 0, y(2.68));
    c.stroke();
  }
  spot(0, y(2.76), 46, '#ffe9a8');
  oval(0, y(2.76), 11, 11, '#fff3cf');
  oval(0, y(0.47), 0.56 * unit, 0.56 * unit * tilt, '#d99a3c');
  oval(0, y(1.5), 0.56 * unit, 0.56 * unit * tilt, '#d99a3c');
  c.strokeStyle = '#d99a3c';
  c.lineWidth = 2.5;
  for (let i = 0; i < places; i++) {
    const a = angleOf(i);
    c.globalAlpha = 1 - blur;
    c.beginPath();
    c.moveTo(0.4 * unit * cos(a), y(1.55));
    c.quadraticCurveTo(
      1.2 * unit * cos(a),
      y(2.4) + 0.8 * unit * tilt * sin(a),
      birds.radius * unit * cos(a),
      y(birds.floor) + birds.radius * unit * tilt * sin(a),
    );
    c.stroke();
  }
  c.globalAlpha = 1;
  seats(birds, true, perch);
  milk(birds, -0.1, 0.24, true, colors[1]);
  seats(horses, true, ride);
  if (wed > 0) free(true);
  milk(horses, 0.08, 0.64, true, '#fff2dc');
}
