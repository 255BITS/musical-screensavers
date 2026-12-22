import { clamp, mix, smooth } from '../random.js';

// An evening on the lake. One light is handed on through all of it. The flock
// makes an eye of the setting sun, and the lake adds the other half. What is left
// of the light they carry to the lighthouse, whose lamp was dark; it grows wings
// of it and goes for a turn past the moon. At the end of the night they bring the
// light back to where the sun comes up, and there a cat plays ball with it until
// it is in the sky again.
// Now and then there is a whale instead of the eye. It swallows the sun, so that
// it is night, and dives with the light in its belly.
export const LENGTH = 17;
export const DEEP = 7.5;
export const HIGH = 9.8;
const bite = 10.4,
  end = 66,
  dark = 18.4;
// The story waits here for a beat, but not for long.
const gates = [3.4, 9.6, 14.4, 24.6, 28, 48, 52.4, 55, 57.6];
// When the paw comes down on the sun.
const pats = [52.5, 55.1, 57.7];
const { sin, cos, exp, max, PI } = Math;

export class Tale {
  constructor(still = false) {
    this.t = 0;
    this.whale = -1;
    this.wait = 0;
    this.turns = 0;
    this.pace = still ? 0.7 : 1;
    this.last = this.t;
    this.before = -1;
  }
  step(dt, beat, call) {
    this.last = this.t;
    this.before = this.whale;
    dt *= this.pace;
    if (call && this.whale < 0 && this.t < 2) this.whale = this.before = 1;
    if (this.whale >= 0) {
      this.whale += dt;
      // It has taken the sun with it, and the night goes on from there.
      if (this.whale > 18.6) {
        this.whale = this.before = -1;
        this.t = this.last = dark;
      }
      return;
    }
    const next = this.t + dt;
    const gate = gates.find((g) => this.t < g && next >= g);
    if (gate && !beat && this.wait < 0.7) {
      this.wait += dt;
      return;
    }
    this.wait = 0;
    this.t = next;
    if (this.t >= end) {
      this.t -= end;
      this.last -= end;
      this.turns++;
    }
  }
  // sun is where the sun stands, seen as if the whale always swam to the right.
  read(fraction, sun, high) {
    const none = { whale: 0, head: -30, gape: 0, lit: 0, belly: [0, -20], splash: -1, spout: 0, aside: 0 };
    if (this.whale >= 0)
      return { ...none, ...this.swallow(mix(this.before, this.whale, fraction), sun, high) };
    const t = mix(this.last, this.t, fraction);
    const flight = clamp((t - 29.5) / 14);
    const blink = (at) => 1 - smooth(at - 0.24, at, t) * (1 - smooth(at + 0.05, at + 0.42, t));
    const [first, second, third] = pats.map((at) => t - at);
    const after = (x, f) => (x > 0 ? f(x) : 0);
    // Up it flies, a little too far, and comes to rest.
    const fly = clamp(third / 2.7) - 1,
      tossed = third > 0 ? 1 + 2.3 * fly ** 3 + 1.3 * fly ** 2 : 0;
    return {
      ...none,
      t,
      height:
        t < 30
          ? mix(mix(HIGH, 0, smooth(0.6, 7, t)), -4.6, smooth(15, 18.4, t))
          : mix(
              mix(-3.6, 1.7, smooth(48.6, 52, t)) +
                0.8 * smooth(53, 54.6, t) -
                after(first, (x) => 1.5 * exp(-2.6 * x) * sin(8 * x)),
              HIGH,
              tossed,
            ),
      sun: t < 30 ? 1 - smooth(18, 18.6, t) : smooth(48.6, 49.2, t),
      day: t < 30 ? 1 - smooth(14.6, 18.8, t) : smooth(46.5, 56, t),
      dawn: t > 30 ? 1 - smooth(61, end, t) : 0,
      eye: smooth(3.4, 6.2, t) * (1 - smooth(17.6, 19.4, t)),
      open: smooth(5.6, 7.4, t) * blink(9.8) * blink(12.6) * blink(13.15) * (1 - smooth(14.6, 16.4, t)),
      look:
        smooth(8, 8.5, t) * (1 - smooth(9.7, 9.9, t)) -
        0.9 * smooth(10.6, 11.1, t) * (1 - smooth(12.5, 12.7, t)),
      wings: smooth(21.6, 25, t) * (1 - smooth(44, 46, t)),
      // It strains, comes loose, and is set down again.
      strain: smooth(25.5, 28, t) * (1 - smooth(29.4, 30.2, t)),
      lift: smooth(0, 0.2, flight) * (1 - smooth(0.8, 1, flight)),
      round: flight * flight * (3 - 2 * flight) * 2 * PI,
      cat: smooth(47.6, 50.6, t) * (1 - smooth(61, 63.6, t)),
      // The paw goes up, and down; and the ball rolls off a little.
      paw: pats.reduce(
        (sum, at) =>
          sum +
          (smooth(at - 0.75, at - 0.2, t) + smooth(at - 0.12, at + 0.05, t)) *
            (1 - smooth(at + 0.55, at + 1.25, t)),
        0,
      ),
      gaze: -0.3 + 0.12 * smooth(51, 52, t) + 0.75 * smooth(57.8, 58.8, t),
      roll: after(second, (x) => 3 * exp(-1.5 * x) * sin(2.9 * x)) * (1 - tossed),
      // What the birds carry between the sun and the lamp: how far, which way, and
      // whether the lamp has it.
      ember: t < 30 ? smooth(18.4, 21.5, t) : 1 - smooth(46, 49, t),
      carry:
        t < 30
          ? smooth(18, 18.8, t) * (1 - smooth(21.4, 21.9, t))
          : -smooth(45.7, 46.2, t) * (1 - smooth(48.9, 50, t)),
      lamp: smooth(21.2, 21.7, t) * (1 - smooth(45.9, 46.4, t)),
      low: smooth(17, 20, t) * (1 - smooth(45, 49, t)),
      near: smooth(18.6, 23.4, t) * (1 - smooth(43.6, 48, t)),
      calm: max(smooth(3, 6, t) * (1 - smooth(17, 20, t)), smooth(47, 50.4, t) * (1 - smooth(61.4, 64, t))),
      down: max(smooth(2, 6.4, t) * (1 - smooth(16, 20, t)), smooth(46, 51, t) * (1 - smooth(60.5, 65.5, t))),
      out: t - 50.4,
    };
  }
  swallow(t, sun, high) {
    const past = max(0, t - bite);
    const head =
      mix(sun - 22, sun + 2.9, clamp((t - 3.4) / (bite - 3.4))) + 3.5 * past * smooth(0, 0.9, past);
    // Down round a circle, nose first.
    const turn = clamp((head - LENGTH * 0.4 - sun - 3) / DEEP, 0, 2.4);
    return {
      t,
      head,
      belly: [turn > 0 ? sun + 3 + DEEP * sin(turn) : head - LENGTH * 0.4, high - DEEP * (1 - cos(turn))],
      height: HIGH,
      whale: smooth(1.6, 4.4, t) * (1 - smooth(16.2, 18.2, t)),
      gape: smooth(6.6, 9.4, t) * (1 - smooth(bite - 0.32, bite, t)),
      // How much of the sun is in the sky, and how much in the whale.
      sun: 1 - smooth(bite - 0.25, bite + 0.05, t),
      lit: smooth(bite - 0.1, bite + 0.5, t) * (1 - smooth(16.6, 18.5, t)),
      day: 1 - smooth(bite + 0.6, bite + 6.4, t),
      spout: smooth(10.9, 11.3, t) * (1 - smooth(12.6, 13.6, t)),
      splash: t < bite ? t - 5 : t - 14.4,
      coming: t < bite ? 1 : 0,
      // We step aside, so that the tower does not stand before it.
      aside: smooth(0.8, 4.4, t) * (1 - smooth(13.6, 18.4, t)),
      dawn: 0,
      eye: 0,
      open: 0,
      look: 0,
      wings: 0,
      strain: 0,
      lift: 0,
      round: 0,
      cat: 0,
      paw: 0,
      gaze: 0,
      roll: 0,
      ember: 0,
      carry: 0,
      lamp: 0,
      low: smooth(15, 18.4, t),
      near: 0,
      calm: 0,
      down: 0,
      out: -1,
    };
  }
}
