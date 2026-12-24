// The evening wind takes the dropped feather before the next flower comes up: it
// bends, is plucked out of the ground and tumbles off over the top of the picture.
// Staging. age counts from the start of the grow act; hand is the way the bird went.
const { sin, min, max } = Math;

export function gust(age, hand, out) {
  const s = min(2.6, max(0, age - 0.7)),
    // It flutters as a feather does, more once it is free.
    flutter = sin(7 * s) * min(1, 2 * s);
  out.x = hand * (2 * s * s + 0.25 * flutter);
  out.y = 1.5 * s * s + 0.5 * s * s * s + 0.12 * flutter;
  out.z = -0.35 * s;
  // It bends to the wind first, gently: a quick shiver would double in the afterimage.
  const k = min(1, age / 0.7),
    bent = k * k * (3 - 2 * k) * max(0, 1 - 2 * s);
  out.spin = -hand * (1.7 * s * s + 0.35 * flutter + 0.12 * bent);
  out.roll = 1.3 * s + 0.6 * flutter;
  out.held = max(0, 1 - 2.5 * s);
  return out;
}
