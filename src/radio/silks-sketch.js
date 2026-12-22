import { clamp, mix } from '../random.js';
import { loom } from './encounters.js';
import { Winding, change, gone, ribbons, slide, steps } from './silks-wind.js';
import { Butterfly, Dancer, Horse, stream } from './silks-shapes.js';

const { floor, hypot, max, min } = Math;
const stride = 4,
  long = 15,
  lamp = [-0.45, 0.76, 0.47];
const bytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function dress({ design, a, colors }) {
  const cast = [new Dancer(design), new Horse(design), new Butterfly(design)];
  const { fold } = loom(design);
  return {
    // The same first figure as in the full scene.
    order: [0, 1, 2].map((i) => cast[([0, 2, 1][fold] + i) % 3]),
    dyes: colors.map(bytes),
    tempers: a.slice(0, ribbons),
    now: new Winding(),
    last: new Winding(),
    next: new Winding(),
    ticks: 0,
    beats: 0,
  };
}

// The same silk in flat strokes: short pieces of ribbon, the far ones first.
export function silks({
  c,
  t,
  clock,
  w,
  h,
  a,
  colors,
  design,
  m,
  punch,
  lightLevel,
  cache,
  rect,
  gradient,
  spot,
}) {
  const show = (cache.silks ??= dress({ design, a, colors }));
  const { order, dyes, tempers, now, last, next } = show;
  const act = floor(clock / long),
    age = clock - act * long;
  const figure = order[act % 3],
    before = act && age < change ? order[(act + 2) % 3] : null;
  const s = { t, f: 1, a: tempers, press: punch[1] };
  for (let n = 0; show.ticks < floor(clock * 30); show.ticks++) {
    if (n++ > 5) {
      show.ticks = floor(clock * 30);
      break;
    }
    const beat = floor(show.ticks / 16) !== show.beats;
    if (beat) show.beats = floor(show.ticks / 16);
    const mood = { beat, hit: max(0, 0.6 * punch[0]), energy: clamp(m[1]), calm: false };
    for (const o of before ? [before, figure] : [figure]) o.step(1 / 30, mood);
  }
  const under = age < change,
    { lantern, many } = figure.draw(under ? next : now, s);
  if (under) {
    let left = 34;
    if (before) left = before.draw(last, s).many;
    else for (let k = 0; k < ribbons; k++) stream(last, k, s);
    for (let k = 0; k < ribbons; k++) slide(last, next, now, k, gone(k, max(left, many), age));
  } else now.still();

  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, h, '#050614', '#121038', '#090616'));
  const unit = 168,
    ground = 330;
  rect(-1.4 * w, ground - 60, 2.8 * w, 1.4 * h, gradient(0, ground - 60, 0, h, '#0c0a24', '#1d1740'));
  spot(0, -40, 720, colors[1] + '38');
  const parts = [];
  for (let k = 0; k < ribbons; k++) {
    const tone = now.tone[k] * 2,
      n = min(1, floor(tone)),
      silk = dyes[n].map((x, i) =>
        mix(mix(x, dyes[n + 1][i], tone - n), [235, 222, 214][i], 0.92 * now.pale[k])
      );
    for (let i = 0; i + stride < steps + 1; i += stride) {
      const o = 3 * (k * steps + i),
        q = 3 * (k * steps + min(steps - 1, i + stride)),
        { at, wide } = now;
      const x = at[q] - at[o],
        y = at[q + 1] - at[o + 1],
        z = at[q + 2] - at[o + 2],
        [p, u, v] = [wide[o], wide[o + 1], wide[o + 2]];
      const nx = y * v - z * u,
        ny = z * p - x * v,
        nz = x * u - y * p,
        l = hypot(nx, ny, nz) || 1;
      const inside = nz < 0 && now.on[k * steps + i] > 0.5,
        turned = nz < 0 ? -1 : 1;
      const lit = max(0, 0.5 + (0.5 * turned * (nx * lamp[0] + ny * lamp[1] + nz * lamp[2])) / l);
      const near = inside ? 1 / (1 + 0.8 * hypot(at[o] - lantern[0], at[o + 1] - lantern[1])) : 0;
      const shade = (0.25 + 0.95 * lit * lit) * mix(0.42, 1, now.near[k * steps + i]);
      const ink = inside
        ? [255, 150, 70].map((x) => x * near * (0.6 + 0.5 * lightLevel[0]))
        : silk.map((x) => min(255, x * shade));
      parts.push([at[o + 2], o, q, `rgb(${ink.map((x) => x | 0).join()})`]);
    }
  }
  parts.sort((x, y) => x[0] - y[0]);
  const hem = (o, side) => {
    const z = 1 + (now.at[o + 2] + side * now.wide[o + 2] - 1) * 0.085,
      k = unit / (2 - z);
    return [k * (now.at[o] + side * now.wide[o]), ground - k * (now.at[o + 1] + side * now.wide[o + 1])];
  };
  c.lineWidth = 1.2;
  for (const [, o, q, ink] of parts) {
    c.fillStyle = c.strokeStyle = ink;
    c.beginPath();
    c.moveTo(...hem(o, 1));
    c.lineTo(...hem(q, 1));
    c.lineTo(...hem(q, -1));
    c.lineTo(...hem(o, -1));
    c.closePath();
    c.fill();
    c.stroke();
  }
}
