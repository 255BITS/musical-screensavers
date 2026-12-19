import { clamp } from '../random.js';

// Measure the leading edge before the animation or the slow meter
// followers. One bright band in a chord can start a voice by itself.
// Compare with the previous reading *and* the bed over the last phrase.
export class Attacks {
  constructor() {
    this.tags = 0;
    this.tip = new Float32Array(14);
    this.bed = new Float32Array(14);
    this.now = new Float32Array(16);
    this.held = new Float32Array(16);
    this.recent = new Float32Array(4);
    this.touch = new Float32Array(16);
  }
  read(dt, music) {
    const { tip, bed, now, held } = this;
    const { bass, mid, high, detail, beat, edge } = music;
    const follow = -Math.expm1(-dt / 0.046);
    const decay = -Math.expm1(-dt / 0.38);
    for (let lane = 0; lane < 3; lane++) {
      const start = [0, 3, 8][lane],
        end = [3, 8, 12][lane];
      const broad = clamp(lane === 0 ? bass : lane === 1 ? mid : high);
      let sum = 0,
        peak = 0,
        rise = 0,
        contrast = 0,
        moment = 0,
        weight = 0,
        center = 0;
      for (let j = start; j < end; j++) {
        const v = clamp(detail?.[j] ?? broad);
        const d = Math.max(0, v - tip[j]);
        const level = 0.035 + v + d;
        sum += d;
        center += d * ((2 * (j - start)) / (end - start - 1) - 1);
        peak = Math.max(peak, d);
        rise = Math.max(rise, v - bed[j]);
        contrast += v - bed[j];
        moment += ((2 * (j - start)) / (end - start - 1) - 1) * level;
        weight += level;
        tip[j] += (v - tip[j]) * follow;
        bed[j] += (v - bed[j]) * decay;
      }
      this.touch[3 + lane] = Math.tanh(4.7 * (broad - this.recent[lane]));
      this.touch[6 + lane] = center / (0.028 + sum);
      this.touch[9 + lane] = Math.tanh(2 * sum);
      this.recent[lane] += (broad - this.recent[lane]) * follow;
      now[lane] = Math.tanh(3.2 * (0.64 * peak + (0.36 * sum) / (end - start)));
      now[lane + 3] = Math.tanh(2.1 * (0.7 * rise + (0.3 * contrast) / (end - start)));
      now[lane + 6] = 2 * broad - 1;
      now[lane + 9] = moment / weight;
    }
    for (let i = 12; i <= 13; i++) {
      const v = clamp(i === 12 ? beat : edge);
      now[i] = Math.tanh(2.6 * Math.max(0, v - tip[i]));
      tip[i] += (v - tip[i]) * follow;
    }
    // Let Felt distinguish a meter with no beat detector from a
    // performance between beats. A short rest cannot switch modes.
    this.tags = Math.max(this.tags * Math.exp(-dt / 0.85), clamp(420 * Math.max(beat, edge)));
    this.unmarked = 1 - clamp(this.tags * 3.7);
    this.touch[12] = now[12] - 0.7 * this.unmarked;
    this.touch[13] = now[13] - 0.7 * this.unmarked;
    this.touch[14] = Math.tanh(6 * (clamp(music.level) - this.recent[3]));
    this.recent[3] += (clamp(music.level) - this.recent[3]) * follow;
    this.touch[15] = now[6] - 0.5 * (now[7] + now[8]);
    // Encode whether the 12 sub-bands are observations or copies.
    this.touch[15] = 0.32 * clamp(this.touch[15], -1, 1) + (detail ? 0.66 : -0.66);
    now[14] = 2 * clamp(music.level) - 1;
    now[15] = clamp(beat) - clamp(edge);
    // Same loudness, tone colour, slowly changing contrast and prior.
    // Only the instantaneous rises differ between the two hearings.
    held.set(now);
    held.fill(0, 0, 3);
    held.fill(0, 12, 14);
    return now;
  }
  texture(gain) {
    for (let i = 0; i < 3; i++) this.touch[i] = clamp(1.4 * gain[i] - 0.6, -1, 1);
    return this.touch;
  }
}

// Playing both cues with exactly the same row is important. The
// counterfactual cannot change style when the room is quiet.
export function performer(net, scale) {
  const condition = new Float32Array(16);
  return (cue, row, result = new Float32Array(8)) => {
    for (let k = 0; k < 16; k++) condition[k] = scale * clamp(cue[k], -1, 1);
    const i = (row >>> 0) % net.count;
    net.between(i, i, 0, result, 0, condition);
    for (let k = 0; k < 8; k++) result[k] = clamp(result[k], -1, 1);
    return result;
  };
}

export function hammering(hear) {
  const actual = new Float32Array(8),
    sustain = new Float32Array(8);
  const gain = new Float32Array(3);
  return (live, held, row) => {
    hear(live, row, actual);
    hear(held, row, sustain);
    for (let i = 0; i < 3; i++) gain[i] = clamp(actual[i] - sustain[i], 0, 1.6);
    return { gain, actual };
  };
}

// Ten coordinates travel with the hammer's note. The six remaining
// coordinates are the local time along the impulse response.
export function noteCue(lane, live, { gain, actual }, cue) {
  cue[6] = clamp(1.6 * gain[lane] - 1, -1, 1);
  cue[7] = live[lane + 9];
  cue[8] = live[lane + 3];
  cue[9] = clamp(gain[(lane + 1) % 3] - gain[(lane + 2) % 3], -1, 1);
  cue[10] = live[14];
  cue.set(actual.subarray(3), 11);
  return cue;
}

// Strike on the first rise. A following frame can strengthen the same
// note but cannot retrigger its attack. Each band rearms independently.
export class Hammers {
  constructor(hear, seed = 0, felt) {
    this.felt = felt;
    this.dry = new Float32Array(8);
    this.vote = new Float32Array(8);
    this.attacks = new Attacks();
    this.hear = hammering(hear);
    this.lanes = Array.from({ length: 3 }, () => ({ floor: 0, peak: 0, age: 10 }));
    this.start = true;
    this.serial = 0;
    this.row = seed >>> 0;
  }
  reset() {
    for (const key of this.lanes) Object.assign(key, { peak: 0, age: 10, floor: 0 });
    this.start = true;
  }
  step(dt, music, emit) {
    if (this.start) {
      this.start = false;
      this.attacks.read(20, music);
    }
    const x = this.attacks.read(dt, music);
    // With zero rises the two hearings are identical. Age the keys
    // normally, without running six identical or inaudible evaluations.
    const changes = Math.max(x[0], x[1], x[2], x[12], x[13]) > 1e-5;
    const hit = changes ? this.hear(x, this.attacks.held, this.row) : null;
    // Hold the same four interpretations over a phrase. Judge the
    // attack together, then let one voice perform the resulting note.
    if (this.felt && hit) {
      const touch = this.attacks.texture(hit.gain);
      this.dry.fill(0);
      for (let j = 0; j < 4; j++) {
        this.felt(touch, this.row + 13 + 91 * j, this.vote);
        for (let k = 0; k < 8; k++) this.dry[k] += 0.25 * this.vote[k];
      }
    }
    for (let i = 0; i < 3; i++) {
      const key = this.lanes[i];
      key.age += dt;
      // If both auxiliary inputs are absent, preserve a little more
      // of Hammer's own attack on a rising band. A global beat tag
      // alone cannot strum an instrument whose signal did not rise.
      const riseInBand = this.attacks.touch[3 + i];
      const minimum = music.detail ? 0.1 : 0.1 + 0.5 * this.attacks.unmarked * clamp(2.4 * riseInBand);
      const touchWeight = this.felt
        ? clamp(0.74 + this.dry[i] + 0.48 * this.dry[i + 3] + 0.01 * this.dry[6], minimum, 1.36)
        : 1;
      const present = clamp(Math.max(x[i], riseInBand) / (music.detail ? 0.15 : 0.075));
      const v = hit ? hit.gain[i] * touchWeight * present : 0;
      const gate = this.felt
        ? [0.21, 0.17, 0.15][i] + 0.45 * key.floor
        : [0.245, 0.275, 0.23][i] + 0.66 * key.floor;
      // Independent release times let a closed hat follow a low note.
      const rise = v > gate && v > key.peak * (this.felt ? 1.15 : 1.18) && key.age > [0.119, 0.099, 0.074][i];
      key.peak = Math.max(v, key.peak * Math.exp(-dt / 0.138));
      key.floor += (v - key.floor) * -Math.expm1(-dt / 0.66);
      if (rise) {
        key.age = 0;
        key.force = v;
        key.id = ++this.serial;
        emit(i, key, noteCue(i, x, hit, new Float32Array(16)));
      } else if (key.age < 0.064 && v > key.force) {
        key.force = v;
        emit(i, key, null);
      }
    }
    return hit;
  }
}
