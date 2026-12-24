// The gentlemen's feet on the ballroom floor. A foot that is down stays where
// it was put; the other goes on to where its hip will be. The round goes by the
// floor covered, so a man who stands still does not step.
import { smooth, clamp, mix } from '../random.js';

const stride = 0.46; // floor covered in two steps

// world(x, z) is a place under the body, given in its own frame.
export function stepping(state, world, dt) {
  const hips = [world(-0.085, 0), world(0.085, 0)];
  if (!state.hips) {
    state.hips = hips;
    state.feet = hips.map((h) => h.slice());
    state.from = hips.map((h) => h.slice());
    state.air = [false, false];
    state.phase = 0.25;
  }
  const moves = hips.map((h, i) => [h[0] - state.hips[i][0], h[1] - state.hips[i][1]]);
  const covered = moves.reduce((sum, [x, z]) => sum + Math.hypot(x, z) / 2, 0);
  state.hips = hips;
  // A step begun is finished, however slowly the body goes.
  const least = state.air.includes(true) ? 0.6 * dt : 0;
  state.phase += Math.max(covered / stride, least);
  let lift = 0;
  state.feet.forEach((foot, i) => {
    const round = state.phase + i * 0.5,
      u = round - Math.floor(round),
      over = 2 * u - 1;
    if (over < 0) {
      // Down it comes, where it was bound.
      state.air[i] = false;
      return;
    }
    if (!state.air[i]) state.from[i] = foot.slice();
    state.air[i] = true;
    const [mx, mz] = moves[i],
      far = Math.hypot(mx, mz),
      // What the hip has still to go until the foot lands, and half a stance.
      reach = far > 1e-5 ? (stride * (0.5 * (1 - over) + 0.25)) / far : 0,
      k = smooth(0, 1, over);
    foot[0] = mix(state.from[i][0], hips[i][0] + mx * reach, k);
    foot[1] = mix(state.from[i][1], hips[i][1] + mz * reach, k);
    lift = (i ? -1 : 1) * 0.085 * Math.sin(Math.PI * clamp(over));
  });
  // Down as the weight comes onto a foot, up as it passes over.
  const rise = 0.045 * Math.sin(2 * Math.PI * state.phase) ** 2;
  return { feet: state.feet, lift, rise };
}
