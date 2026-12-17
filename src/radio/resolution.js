// Internal pixel budget for live playback. Keep the display size and
// simulation clock unchanged. Ignore short stalls, including shader
// preparation and scene changes. A higher setting can be tried
// once per piece, after sustained smooth playback of the previous one.
export class Resolution {
  constructor() {
    this.limit = 2560;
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
    if (rate >= 25.5 || pixels <= 1280) return false;
    // A severe deficit warrants a larger cut. Round to a multiple of
    // 32 so a 16:9 viewport always gets an even height.
    this.limit = Math.max(1280, 32 * Math.round((pixels * (rate < 19 ? 0.67 : 0.8)) / 32));
    return true;
  }
  next() {
    const previous = this.limit;
    if (this.smooth >= 12) this.limit = Math.min(2560, 32 * Math.round((previous * 1.25) / 32));
    this.clear();
    return this.limit !== previous;
  }
}
