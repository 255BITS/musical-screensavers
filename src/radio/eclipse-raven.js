// The raven's wing beat: one painted by the ParticleGAN fitted to recorded
// birds (training/wings.md). No raven was recorded, so it beats the doves'
// way, at the rate the network gives a wing as long as a raven's, held down to
// what suits something that fills the sky. The recording gives the stroke, how
// far the wrist folds and how the body rises and falls with them.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (s) => {
  const t = clamp(s, 0, 1);
  return t * t * (3 - 2 * t);
};
// wing length in disc radii, and how much the recorded heave is shown
const WING = 2.2,
  HEAVE = 1.1;

export class Raven {
  constructor(wings, seed = 0, still = false) {
    this.bird = wings.flier({ kind: 'dove', seed, wing: WING, meters: 0.55, most: 0.95, phase: 0.9 });
    this.pace = still ? 0.6 : 1;
    this.wing = [0, 0, 1, 0]; // inner stroke, outer stroke, wrist spread, height
    this.rest();
  }
  rest() {
    this.bird.phase = 0.9;
    this.coil = this.push = 0;
  }
  // 0..1 before it leaves: the wings come to the top of the stroke and stay
  // there while it sinks.
  gather(k) {
    this.coil = smooth(k);
  }
  // seconds since it let go: the first strokes are the hardest
  leave(t) {
    this.coil = 1 - smooth(t / 0.35);
    this.push = smooth(t / 0.2) * (1 - smooth((t - 1.4) / 1.2));
  }
  advance(dt, punch = 0) {
    const bird = this.bird;
    bird.tempo = this.pace * (1 + 0.15 * punch + 0.35 * this.push);
    // gathering, it beats no further than the top of the next stroke
    const left = (1 - bird.phase) % 1;
    if (this.coil > 0 && !this.push) bird.advance(Math.min(dt, left / bird.hz));
    else bird.advance(dt);
    const phase = bird.phase,
      now = bird.pose();
    bird.phase = phase - 0.1;
    const late = bird.pose().stroke;
    bird.phase = phase;
    const hard = 0.57 * (1 + 0.3 * this.push);
    this.wing[0] = hard * (now.stroke - 0.45);
    this.wing[1] = hard * (late - 0.45);
    this.wing[2] = now.fold;
    this.wing[3] = HEAVE * now.rise * (1 + 0.6 * this.push) - 0.1 * this.coil;
  }
}
