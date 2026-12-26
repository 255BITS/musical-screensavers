import { clamp, random, smooth } from './random.js';

// The first breath, opening jaw, compressed lids, quick swallow and nose
// lick follow Grendelkhan's slow motion tabby. Each visit gets a fresh
// gesture sample. Times are relative to the first twitch, in real seconds.
export function sleepCycle(net, seed) {
  const rng = random(seed ^ 0x3c686d);
  const settle = 10.014;
  let code, start, pace, repeat;
  function begin(t = 0, length = Infinity) {
    code = net.sample(rng, 0.21);
    pace = 1 + 0.146 * clamp(code[7], -1, 1);
    // Even a long stretch should release the camera before the earliest
    // musical cut. Short film crops deliberately start inside the gesture.
    const room = clamp(length - 5.2 - 1.25 - settle * pace, 0, 29);
    start = t + 5.2 + room * clamp(0.48 + 0.52 * code[0]);
    repeat = length === Infinity;
  }
  begin();
  function pose(t) {
    if (repeat && t > start + 14) begin(start + 14);
    const u = (t - start) / pace;
    const arc = (a, b, c, d) => smooth(a, b, u) * (1 - smooth(c, d, u));
    const blink = arc(0.948, 1.087, 1.122, 1.316) + arc(4.51, 4.747, 4.826, 5.167);
    const up = arc(0.56, 2.173, 4.862, 6.898);
    const open = arc(1.879, 2.818, 3.024, 3.472);
    const jaw = open * clamp(0.947 + 0.123 * code[2], 0.812, 1.024);
    const chin = arc(1.927, 2.974, 3.22, 3.927);
    const eyes = arc(0.368, 1.67, 5.053, 6.34) * (1 - arc(2.203, 2.686, 3.226, 3.661)) * (1 - blink);
    const ear = arc(0.02, 0.196, 0.208, 0.476) - 0.43 * arc(0.28, 0.409, 0.462, 0.593);
    const lick = arc(3.71, 3.924, 3.949, 4.172);
    const look = arc(0.67, 1.49, 1.788, 2.231) - 0.86 * arc(3.856, 4.628, 5.259, 6.523);
    const nod = arc(5.287, 6.384, 6.437, 7.163);
    return {
      start,
      pace,
      up: up * (1 + 0.225 * code[1]),
      height: chin,
      eyes: eyes * (0.939 + 0.115 * code[6]),
      jaw,
      lick,
      ear,
      roll: code[6] * up,
      turn: look * code[3],
      spread: open * (1 + 0.142 * code[5]),
      paw: arc(1.306, 2.386, 3.361, 4.918) * (0.824 + 0.213 * code[4]),
      nod,
      focus: arc(-4.981, 0.71, 5.317, settle),
    };
  }
  return { begin, pose };
}

// At home he sleeps through most of a visit and wakes near its end. Gives the
// start and the length to ask of the cycle.
export function longNap(at, length) {
  const shift = Math.max(0, length - 17.93);
  return [at + shift, length - shift];
}

// Give the hearth a quiet opening and enough time for a complete swim.
// Both renderers latch one onset so a rest never cuts the fish in half.
export function dreamCue(from, wake, start) {
  let waiting = true;
  return (t, air) => {
    if (!waiting || t < from + 4 || !air.accent.fresh) return;
    waiting = false;
    if (wake - t > 9.5) start(t, wake);
  };
}
