import { TAU, clamp, smooth } from '../random.js';
import { Liquid, bow, face, front, rim } from './ferro-shape.js';

const { sin, cos, abs, max } = Math;
const scale = 150,
  flat = 0.3,
  rare = 17.4;

// The two beside the vase, cut from one sheet each. The vase does the rest.
function head(c, side, near, tilt) {
  const point = (x, y) => {
    const [ahead, up] = bow(x, y, tilt);
    return [side * scale * (face.gap - near - ahead), -scale * (up + face.foot)];
  };
  c.beginPath();
  for (let y = 0; y <= 3.5; y += 0.03) c.lineTo(...point(front(y / face.high), y));
  c.bezierCurveTo(...point(-0.7, 4.15), ...point(-2.1, 4.3), ...point(-2.35, 3.2));
  c.bezierCurveTo(...point(-2.45, 2.3), ...point(-1.9, 2), ...point(-1.95, 1.2));
  c.lineTo(...point(-2.1, 0));
  c.closePath();
  return point;
}

export function ferro(frame) {
  const { c, design, m, meter, clock, w, h, cache, colors, gradient, punch } = frame;
  const state = (cache.ferro ??= { liquid: new Liquid(design), clock: clock - 0.4, age: 30, rare: -1 });
  const { liquid } = state;
  state.clock = max(state.clock, clock - 0.4);
  while (state.clock < clock) {
    state.clock += 1 / 30;
    state.age += 1 / 30;
    if (state.rare >= 0) state.rare = state.rare > rare ? -1 : state.rare + 1 / 30;
    else if (state.age > 48) state.age = state.rare = 0;
    const voice = 0.75 * meter.mid + 0.55 * punch[1] - 0.2 * meter.low;
    liquid.step(1 / 30, { punch, bands: m, voice, rare: state.rare, calm: false });
  }
  const [cold, , hot] = colors;
  c.fillStyle = gradient(-w, 0, w, 0, '#07131f', '#0a0812', '#1f0f0a');
  c.fillRect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h);
  c.save();
  c.translate(0, 265);
  const { line, table, view } = liquid;
  const lit = smooth(3.1, 4.6, state.rare) * smooth(17, 15.6, state.rare) * Number(state.rare >= 0);
  if (lit > 0) {
    const awake =
      smooth(7.9, 8.4, state.rare) * smooth(12.4, 11.6, state.rare) * Number(abs(state.rare - 10.2) > 0.1);
    for (const side of [-1, 1]) {
      const point = head(c, side, liquid.close, liquid.tilt);
      const tint = side < 0 ? cold : hot;
      c.globalAlpha = lit;
      c.fillStyle = gradient(0, 0, side * 2.5 * scale, 0, '#fff1dc', tint, '#0a0812');
      c.fill();
      c.strokeStyle = '#1a1020';
      const stroke = (width, ...points) => {
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(...point(...points[0]));
        c.quadraticCurveTo(...point(...points[1]), ...point(...points[2]));
        c.stroke();
      };
      stroke(6, [-0.06, 2.68], [-0.4, 2.86], [-0.75, 2.66]);
      stroke(4, [-0.18, 2.33], [-0.36, 2.26 + 0.36 * awake], [-0.56, 2.34]);
      stroke(3, [0.12, 1.53], [-0.1, 1.52], [-0.3, 1.5]);
      stroke(3, [-0.08, 1.98], [-0.2, 1.88], [-0.08, 1.8]);
      if (awake > 0.5) {
        c.beginPath();
        c.ellipse(...point(-0.27, 2.37), 7, 12, 0, 0, TAU);
        c.fillStyle = '#1a1020';
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }
  // The dish, then the liquid as rings from the back to the front.
  c.beginPath();
  c.ellipse(0, 0, (rim + 0.14) * scale, (rim + 0.14) * scale * flat, 0, 0, TAU);
  c.fillStyle = gradient(-rim * scale, 0, rim * scale, 0, cold, '#30283a', hot);
  c.fill();
  c.beginPath();
  c.ellipse(0, 0, rim * scale, rim * scale * flat, 0, 0, TAU);
  c.fillStyle = '#0b0b18';
  c.fill();
  const tall = max(...Object.values(view));
  if (tall > 0.02) {
    c.beginPath();
    for (let k = -line.length / 2 + 1; k < line.length / 2; k++) {
      const i = 2 * abs(k),
        side = k < 0 ? -1 : 1;
      c.lineTo(side * line[line.length - 2 - i] * scale, -line[line.length - 1 - i] * scale);
    }
    c.closePath();
    c.fillStyle =
      lit > 0.5 ? '#07060d' : gradient(-1.9 * scale, 0, 1.9 * scale, 0, cold, '#2b2850', '#191530', hot);
    c.fill();
  }
  // Spikes, drawn as thorns that stand on the rings.
  const n = table.length / 8;
  for (let ring = 4; ring < n; ring += 7) {
    const k = 4 * ring;
    const [r, y, out, up] = table.subarray(k, k + 4);
    const size = table[4 * n + k] * table[4 * n + k + 1] * 2.2;
    if (r < 0.06 || size < 0.012) continue;
    const count = 42,
      dim = lit * smooth(0.02, 0.3, y);
    c.beginPath();
    for (let j = 0; j < count; j++) {
      const a = ((j + 0.5 * (ring % 2)) * TAU) / count + 0.05 * clock;
      const s = sin(a),
        f = cos(a);
      if (y > 0.2 && f < -0.1) continue;
      const x = r * s * scale,
        z = -y * scale + r * f * scale * flat,
        half = clamp(r * 0.055 * scale, 1, 9);
      c.moveTo(x - half, z);
      c.lineTo(x + s * out * size * scale, z - (up + 0.12) * size * scale);
      c.lineTo(x + half, z);
    }
    c.fillStyle = gradient(-rim * scale, 0, rim * scale, 0, cold, '#8f86c4', hot);
    c.globalAlpha = 0.75 * (1 - dim);
    c.fill();
    c.globalAlpha = 1;
  }
  c.restore();
}
