import { smooth } from '../../random.js';

// Every trick lands on a beat. The new picture is whole from about q = .86.
// The first beat after that is the one, or, in quiet music, the moment itself.
export class Landing {
  listen(pass, first, chime) {
    const { q, age, duration } = pass;
    const hit = pass.sound[3];
    if (first) {
      this.at = null;
      this.before = 1;
    }
    const struck = hit > 0.28 && hit > this.before + 0.02;
    if (this.at === null && q > 0.84 && (struck || q > 0.92)) {
      this.at = age;
      this.force = struck ? 1 : 0.6;
    }
    this.before = hit;
    if (this.at === null || q >= 1) return chime.set(0, 0, 0, 0);
    const [x, y] = pass.heroes?.[1] ?? [0, 0];
    const since = age - this.at,
      left = (1 - q) * duration;
    const strength = smooth(0, 0.35, since) * Math.exp(-1.6 * since) * Math.min(1, left / 0.22);
    return chime.set(x, y, since, this.force * strength * (pass.calm ? 0.5 : 1));
  }
}
