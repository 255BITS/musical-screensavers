// Internal pixel budget for live playback. Keep the display size and
// simulation clock unchanged. Ignore short stalls, including shader
// preparation and scene changes. A higher setting can be tried
// once per piece, after sustained smooth playback of the previous one.
export class Resolution {
  constructor(maximum = 2560, minimum = 1280) {
    this.limit = this.maximum = maximum;
    this.minimum = minimum;
    this.clear();
  }
  clear() {
    this.start = this.last = null;
    this.frames = this.smooth = 0;
  }
  sample(seconds, pixels) {
    // Sample the real display cadence. The animation clock deliberately
    // caps large steps and would hide sustained low refresh rates.
    if (this.last !== null && seconds - this.last > 1) this.clear();
    this.last = seconds;
    if (this.start === null) {
      this.start = seconds;
      return false;
    }
    this.frames++;
    const span = seconds - this.start;
    if (span < 2.4) return false;
    const rate = this.frames / span;
    this.start = seconds;
    this.frames = 0;
    this.smooth = rate >= 28.5 ? this.smooth + span : 0;
    if (rate >= 25.5 || pixels <= this.minimum) return false;
    // A severe deficit warrants a larger cut. Round to a multiple of
    // 32 so a 16:9 viewport always gets an even height.
    this.limit = Math.max(this.minimum, 32 * Math.round((pixels * (rate < 19 ? 0.67 : 0.8)) / 32));
    return true;
  }
  next() {
    const previous = this.limit;
    if (this.smooth >= 12) this.limit = Math.min(this.maximum, 32 * Math.round((previous * 1.25) / 32));
    this.clear();
    return this.limit !== previous;
  }
}

// Two animated scenes can miss the budget even when either one runs at
// full size. Measure only the shared interval. Apply its advice to the
// next pair of offscreen targets, never to a scene or a display canvas.
export class CrossingResolution {
  limit = Infinity;
  smooth = 0;

  sample(now, pass, pixels) {
    if (this.pass !== pass) {
      if (this.pass && this.frames >= 15) {
        const rate = this.frames / this.span;
        const step = (scale) => 32 * Math.round((this.size * scale) / 32);
        if (rate < 26) {
          this.limit = Math.max(896, step(rate < 19 ? 0.72 : 0.86));
        }
        this.smooth = rate >= 29 && this.size === this.limit ? this.smooth + 1 : 0;
        if (this.smooth >= 6) {
          this.limit = step(1.1);
          this.smooth = 0;
        }
      }
      this.pass = pass;
      this.size = Math.min(this.limit, pixels);
      this.frames = this.span = this.warm = 0;
    } else if (pass) {
      // Discard upload time and pauses. Bound a single hitch so it
      // cannot outweigh a whole passage of smooth motion.
      const elapsed = now - this.last;
      if (++this.warm > 3 && elapsed > 0 && elapsed < 0.25) {
        this.span += Math.min(elapsed, 0.08);
        this.frames++;
      }
    }
    this.last = now;
    return pass ? Math.min(pixels, this.size) : pixels;
  }
}

// Extra detail for a scene that plays alone. The names are measured on the TV
// (see `crisp` in catalog.js), as a capped frame rate cannot show spare power.
// The size changes only where a scene change begins or ends. The exception is
// a scene that falls behind: it steps down once and keeps the usual size.
export class Sharpness {
  constructor(names, base = 2560, ceiling = 3840) {
    Object.assign(this, { names: new Set(names), base, ceiling });
    this.enter(null);
  }
  enter(name) {
    this.name = name;
    this.start = this.last = null;
    this.frames = 0;
  }
  limit(name) {
    return this.names.has(name) ? this.ceiling : this.base;
  }
  // True when the scene has just given its extra pixels back.
  sample(name, seconds, pixels) {
    if (name !== this.name) this.enter(name);
    if (this.last !== null && seconds - this.last > 1) this.start = null;
    this.last = seconds;
    if (this.start === null) {
      this.start = seconds;
      this.frames = 0;
      return false;
    }
    this.frames++;
    const span = seconds - this.start;
    if (span < 2.4) return false;
    const rate = this.frames / span;
    this.start = seconds;
    this.frames = 0;
    return pixels > this.base && rate < 27 && this.names.delete(name);
  }
}
