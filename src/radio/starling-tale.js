import { clamp, mix, smooth } from '../random.js';

// An evening on the lake, told by starlings. The flock turns into a whale. It
// swallows the sun, so it is night, and dives with the light in its belly. In
// the dark the lighthouse finds a moth, as large as itself. At last a great
// bird fetches the sun up out of the water, and it is day again.
export const LENGTH = 23;
export const DEEP = 10;
const bite = 10.4,
  end = 54;
// The story waits here for a beat, but not for long.
const gates = [2.6, bite, 21.5, 36.5];

export class Tale {
  constructor(still = false) {
    this.t = 0;
    this.wait = 0;
    this.turns = 0;
    this.pace = still ? 0.7 : 1;
    this.last = this.t;
  }
  // The eye keeps the story waiting.
  step(dt, beat, hold) {
    this.last = this.t;
    if (hold && this.t < 2.6) return;
    const next = this.t + dt * this.pace;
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
    const t = mix(this.last, this.t, fraction);
    const past = Math.max(0, t - bite);
    const head = mix(-7, sun + 2.9, clamp((t - 4) / (bite - 4))) + 4.1 * past * smooth(0, 0.9, past);
    // Down round a circle, nose first.
    const turn = Math.max(0, head - LENGTH * 0.4 - sun - 3) / DEEP;
    const belly = [
      turn > 0 ? sun + 3 + DEEP * Math.sin(turn) : head - LENGTH * 0.4,
      high - DEEP * (1 - Math.cos(turn)),
    ];
    const rise = smooth(38.5, 46, t);
    return {
      t,
      head,
      belly,
      whale: smooth(2.6, 5.4, t) * (1 - smooth(18.5, 20.5, t)),
      gape: smooth(6.6, 9.4, t) * (1 - smooth(bite - 0.32, bite, t)),
      // How much of the sun is in the sky, and how much in the whale.
      sun: t < bite ? 1 - smooth(bite - 0.25, bite + 0.05, t) : smooth(38.3, 38.8, t),
      lit: smooth(bite - 0.1, bite + 0.5, t) * (1 - smooth(18, 21, t)),
      day: t < bite ? 1 : Math.max(1 - smooth(bite, bite + 3.2, t), smooth(39, 47, t)),
      dawn: t > 30 ? 1 - smooth(48, end, t) : 0,
      low: smooth(16, 19, t) * (1 - smooth(34, 40, t)),
      moth: smooth(21.5, 25, t) * (1 - smooth(34.5, 37, t)),
      circling: t - 21.5,
      bird: smooth(36.5, 39.5, t) * (1 - smooth(48.5, 52, t)),
      rise,
      splash: t - 14.2,
      out: t - 39.2,
      near: smooth(21, 25.5, t) * (1 - smooth(34, 38, t)),
    };
  }
}
