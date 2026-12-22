// A woman's head as one open peel, with her hair in locks over it, at any size and turn.
import { TAU, mix, smooth } from '../random.js';
import { hairline, heart, knot, lift, ring } from './silks-face.js';
import { add } from './silks-path.js';

const { sin, cos, PI } = Math;
// From her own frame to the stage.
export const placed =
  ({ at, size, turn }) =>
  ([x, y, z]) => [
    at[0] + size * (x * cos(turn) - z * sin(turn)),
    at[1] + size * y,
    at[2] + size * (z * cos(turn) + x * sin(turn)),
  ];

export function* head(to, seat, { turns, per, locks }) {
  const stand = placed(seat),
    skin = (v, a) => {
      const { p, c } = ring(v, a);
      return { p: stand(p), c: stand(c) };
    };
  to.dyed(0.94, 0.78);
  // In pieces, so that the show can go on.
  const parts = Math.ceil((turns * per) / 140),
    n = turns / parts;
  for (let i = 0; i < parts; i++) {
    const [a, b] = [i / parts, (i + 1) / parts].map((k) => mix(0.05, 0.96, k));
    to.coil(skin, n, per, {
      from: a,
      till: b,
      phase: TAU * n * i,
      cover: (v) => mix(0.6, 0.93, smooth(0.28, 0.42, v)),
    });
    yield;
  }
  const middle = stand(heart);
  for (let i = 0; i < locks; i++) {
    // From both sides by turns, the ones at the back first.
    const k = i / (locks - 1),
      h = (i % 2 ? 1 : -1) * (1.04 - 1.0 * k),
      root = hairline(h);
    const lock = (s, over) => stand(lift(root, s, over, 0.055 + 0.05 * k + 0.012 * (i % 2)));
    const wide = (s) => 0.128 * smooth(-0.4, 0.12, s) * (1 - 0.6 * smooth(0.45, 1, s));
    to.hop(lock(0, 0), [middle]);
    to.dyed(0.04 + 0.62 * ((i * 0.618) % 1), 0);
    to.band((s) => {
      const w = wide(s);
      return [lock(s, h > 0 ? w : -w), lock(s, h > 0 ? -w : w)];
    }, 34);
    if (i % 3 === 2) yield;
  }
  const ball = stand(knot.map((x, i) => x - (i === 2 ? 0.16 : 0))),
    r = 0.267 * seat.size;
  to.dyed(0.98, 0);
  to.hop(ball);
  to.coil(
    (v, a) => {
      const t = PI * v,
        d = [sin(t) * cos(a), cos(t), sin(t) * sin(a)];
      return { p: add(ball, d, r), c: ball };
    },
    8,
    52,
    { from: 0.03, till: 0.97, cover: 0.92 },
  );
  return ball;
}
