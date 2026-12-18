import { clamp, mix, random, smooth } from '../random.js';
import { listen } from '../score.js';

// Keep a broad selection at rest. During a song, narrow the search in
// the joint music/motion distribution so an equally loud change from
// bass to treble can change the staging even with a steady beat.
export function musicalPose(net, rng, sound, out) {
  const temperature = mix(0.31, 0.156, smooth(-0.623, 0.43, sound[0]));
  return listen(net, rng, sound, out, temperature);
}

// At a phrase boundary ask this holiday's generator for a joint camera
// move and performance. A new attack may bring the next move in early.
// Steps follow the same fixed simulation ticks as the music analysis.
export class Movement {
  constructor(net, seed, arrival) {
    this.rng = random(seed ^ 0x763aea);
    this.net = net;
    this.index = 0;
    this.pose = arrival
      ? musicalPose(net, this.rng, arrival)
      : net.sample(this.rng, 0.145).map((x) => clamp(x, -1, 1));
    this.from = this.pose.slice();
    this.to = net.sample(this.rng, 0.12).map((x) => clamp(x, -1, 1));
    // Discrete actions such as who leads a duet must survive a change
    // in the music until both performers have finished the gesture.
    this.cue = this.to.slice();
    this.phase = this.elapsed = this.pivot = 0;
    this.duration = 11.7 - 3.1 * this.to[11];
    this.tempo = 0;
    this.lift = 0;
  }
  // A gesture is chosen once per phrase. Visit the full repertoire,
  // then skip the last two gestures and bring back any long-absent one.
  perform(actions, opening) {
    this.played = new Map(actions.map((name) => [name, -Infinity]));
    if (this.played.size < 3 || (opening && !this.played.has(opening)))
      throw Error('Invalid movement repertoire');
    this.choose(opening);
  }
  choose(opening) {
    const eligible = [...this.played.keys()].filter((name) => this.index - this.played.get(name) > 2);
    const due = eligible.filter((name) => this.index - this.played.get(name) > this.played.size + 1);
    const options = due.length ? due : eligible;
    const v = this.cue;
    const k = clamp(0.5 + 0.373 * v[8] - 0.312 * v[9] + 0.21 * v[4], 0, 0.9999);
    this.action = opening ?? options[Math.floor(k * options.length)];
    this.played.set(this.action, this.index);
  }
  step(dt, air) {
    this.elapsed += dt;
    // Give articulated parts mass. A hit nudges a limb or a hinge over
    // several frames, while small lights can catch the attack instantly.
    this.lift = mix(this.lift, air.accent.body, -Math.expm1(-dt * 9.71));
    const c = this.pose;
    this.tempo += dt * (1 + 0.22 * c[11] + 0.29 * air.level + 0.35 * air.accent.body);
    this.phase = clamp(this.elapsed / this.duration);
    // The opening may come from silence or the previous piece. Once
    // a fresh phrase arrives, steer the current move toward it from the
    // current pose, without restarting the time of the action.
    if (this.index === 0 && !this.pivot && this.elapsed >= 1.12) {
      this.from.set(c);
      this.pivot = this.phase;
      musicalPose(this.net, this.rng, air.phrase.sound, this.to);
    }
    const u = smooth(this.pivot, 0.896, this.phase);
    for (let i = 0; i < 12; i++) c[i] = mix(this.from[i], this.to[i], u);
    if (this.phase === 1 || (this.phase > 0.896 && air.accent.fresh)) {
      this.from.set(c);
      musicalPose(this.net, this.rng, air.phrase.sound, this.to);
      this.cue.set(this.to);
      this.duration = 13.1 - 3.65 * this.to[11] - 2.8 * air.level;
      this.index++;
      if (this.played) this.choose();
      this.elapsed = this.phase = this.pivot = 0;
    }
  }
}
