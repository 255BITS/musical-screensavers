import subjects from './subjects.json' with { type: 'json' };
import cards from './scenes.json' with { type: 'json' };
import { clamp, mix, random, smooth } from '../random.js';
import { relay } from './relay.js';
import { Phrase } from '../score.js';
import { tricks, trickNames, suits } from './tricks/index.js';

export const instruments = [
  'wave',
  'spiral',
  'honeycomb',
  'fireflies',
  'wormhole',
  'ribbons',
  'ink',
  'folds',
  'lotus',
  'droplets',
  'weave',
  'comet',
];
export const passageModels = ['segue', 'pace', 'relay', ...instruments];
const steps = 24;
export const lanes = 80;
const radial = (k) => k === 1 || k === 4 || k === 6 || k === 8;
const rotationWindow = 18;
// A trick begins and ends on the untouched pictures for a moment. The
// renderer uses it to upload a scene that arrived without notice.
export const curtain = 0.1;

function phase(x, t) {
  x[12] = 2 * t - 1;
  x[13] = 2 * Math.sin(Math.PI * t) - 1;
  x[14] = Math.cos(Math.PI * t);
  x[15] = Math.sin(2 * Math.PI * t);
  return x;
}

// A whole movement follows one learned style through time. Positive
// speeds integrate into an arrival schedule that never reverses direction.
function path(model, rng, a, b, sound) {
  const x = new Float32Array(16);
  x.set([a[0], a[1], a[2], a[4], b[0], b[1], b[2], b[4]]);
  x.set(sound, 8);
  const choose = () => Math.floor(rng() * model.count);
  const points = new Float32Array((steps + 1) * 8);
  const schedule = new Float64Array(steps + 1);
  const key = choose(),
    next = choose(),
    portion = 0.23 * rng();
  let previous = 0;
  for (let i = 0; i <= steps; i++) {
    const at = i * 8;
    model.between(key, next, portion, points, at, phase(x, i / steps));
    for (let j = at; j < at + 8; j++) points[j] = clamp(points[j], -1, 1);
    const rate = Math.exp(0.55 * points[at]);
    if (i) schedule[i] = schedule[i - 1] + 0.5 * (previous + rate);
    previous = rate;
  }
  for (let i = 0; i <= steps; i++) schedule[i] /= schedule[steps];

  // Particle streams belong to the same transition generator. Each stream
  // gets a fresh latent and keeps it as it crosses from one image to the other.
  const strands = new Float32Array(lanes * 16);
  for (let i = 0; i < lanes; i++) {
    const id = choose();
    model.between(id, key, 0.19, strands, 16 * i, phase(x, 0.17));
    model.between(id, key, 0.19, strands, 16 * i + 8, phase(x, 0.83));
  }
  // Keep one set of material decisions through the whole crossing.
  // Sample early and late strands of this path's generator. Re-evaluating
  // them every tick could change the petal count or teleport a raindrop.
  const motif = Float32Array.from([1, 18, 43, 61], (i) => clamp(strands[i], -1, 1));
  return { points, schedule, strands, motif, key, next, portion, condition: x, live: new Float32Array(8) };
}

// Project both subject distributions onto the axis of the upcoming
// gesture. An opening iris needs distance from its moving focus instead.
// These moments come from offline previews. No GPU readback at runtime.
function framing(pass, aspect, x) {
  const a = subjects[pass.source],
    b = subjects[pass.destination];
  const i = pass.paper ? 5 : 0;
  const mean = (j) => (a[i + j] + b[i + j]) / 2000;
  const u = mean(0),
    v = mean(1),
    xx = mean(2),
    yy = mean(3);
  const k = pass.choice;
  if (radial(k)) {
    const fx = 0.27 * pass.points[4 * steps + 1],
      fy = 0.32 * pass.points[4 * steps + 2];
    const size = Math.hypot((1 + Math.abs(fx)) * aspect, 1 + Math.abs(fy));
    const spread = (xx - 2 * u * fx + fx * fx) * aspect * aspect + yy - 2 * v * fy + fy * fy;
    x[10] = clamp((Math.sqrt(Math.max(spread, 0)) / size - 0.44) * 5.2, -1, 1);
    x[11] = clamp(4.1 * (Math.hypot(aspect * fx, fy) / size - 0.073), -1, 1);
  } else {
    const angle =
      (k === 3 ? 0.54 : k === 10 ? 0.64 : 0) +
      (k === 7 ? 0.21 : k === 5 ? 0.24 : k === 10 ? 0.174 : k === 11 ? 0.147 : k === 9 ? 0.225 : 0.324) *
        pass.turn;
    const c = Math.cos(angle) * pass.hand,
      s = -Math.sin(angle);
    const center = c * u + s * v;
    const variance = c * c * xx + s * s * yy + 2 * c * s * mean(4) - center * center;
    x[10] = clamp(4 * center, -1, 1);
    x[11] = clamp(5 * (Math.sqrt(Math.max(variance, 0)) - 0.47), -1, 1);
  }
}
// Code related movements near each other without merging their identities.
// A crest and ribbons sweep sideways, folds and honeycomb open by tile,
// and fireflies, droplets and weave expose many small areas together.
// Keep the other half of the input vector for this particular performance.
const families = [0, 1, 2, 3, 4, 0, 5, 2, 6, 3, 3, 7];
const accents = { 5: 4, 7: 0, 9: 5, 10: 2 };
const viewScale = Math.fround(0.35);
const framingScale = Math.fround(0.72);
const speedScale = Math.fround(1.42);
export function paceCondition(pass, aspect) {
  const x = new Float32Array(16);
  x.fill(-0.25, 0, 8);
  x[families[pass.choice]] = pass.paper ? 0.71 : 0.98;
  const accent = accents[pass.choice];
  if (accent !== undefined) x[accent] = 0.07;
  x[8] = clamp(Math.log(aspect), -1, 1);
  x[9] = clamp(0.41 * pass.turn, -1, 1);
  framing(pass, aspect, x);
  // Use the same float32 features as the archived training examples.
  x[8] *= viewScale;
  x[9] *= viewScale;
  x[10] *= framingScale;
  x[11] *= framingScale;
  for (let j = 1; j <= 3; j++) {
    const travel = Math.fround(6.5 * (pass.schedule[(j * steps) / 4] - j * 0.25));
    x[11 + j] = clamp(speedScale * travel, -1, 1);
  }
  x[15] = pass.urgency;
  return x;
}

// Generate durations for each eighth of a new motion. A bounded positive
// duration keeps even an unusual draw playable and guarantees arrival.
function clock(net, rng, pass, aspect) {
  const z = () => Math.floor(net.count * rng());
  const output = net.between(z(), z(), 0.17, new Float32Array(8), 0, paceCondition(pass, aspect));
  const knots = new Float64Array(9);
  for (let i = 0; i < 8; i++) knots[i + 1] = knots[i] + Math.exp(1.5 * clamp(output[i], -0.94, 1.03));
  for (let i = 1; i <= 8; i++) knots[i] /= knots[8];
  return knots;
}

// Invert the clock with a monotone cubic. Neighbouring intervals share a
// tangent (the harmonic mean of their rates), including a long hold.
export function mapClock(knots, q) {
  if (!knots || q <= 0 || q >= 1) return q;
  let i = 0;
  while (q > knots[i + 1]) i++;
  const span = knots[i + 1] - knots[i];
  const t = (q - knots[i]) / span;
  const a = i ? (2 * span) / (knots[i + 1] - knots[i - 1]) : 1;
  const b = i < 7 ? (2 * span) / (knots[i + 2] - knots[i]) : 1;
  return (i + t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * a - t * b)) / 8;
}

// A short interval can fall together with a steep part of the path, and the
// picture would leap. Even the clock out until no 72nd part of the motion
// covers more than a twelfth of the way or so.
function steady(pass, knots) {
  const at = (i) => {
    const u = mapClock(knots, ease(i / 72)) * steps,
      j = Math.min(steps - 1, Math.floor(u));
    return mix(pass.schedule[j], pass.schedule[j + 1], u - j);
  };
  for (let turn = 0; turn < 12; turn++) {
    let most = 0;
    for (let i = 1, last = at(0); i <= 72; i++) {
      const now = at(i);
      most = Math.max(most, now - last);
      last = now;
    }
    if (most < 0.09) break;
    for (let i = 1; i < 8; i++) knots[i] = mix(knots[i], i / 8, 0.15);
  }
  return knots;
}

// Shape the ends only. The middle uses the learned speed directly.
export function ease(p) {
  const k = 0.099;
  if (p < k) return (0.5 * p * p) / k / (1 - k);
  if (p > 1 - k) return 1 - ease(1 - p);
  return (p - 0.5 * k) / (1 - k);
}
export function samplePath(c, q, out) {
  const u = clamp(q) * steps;
  const i = Math.min(steps - 1, Math.floor(u));
  const f = u - i;
  out[0] = mix(c.schedule[i], c.schedule[i + 1], f);
  // Local cubic interpolation of focus, rotation, width, curl, bending
  // and color. It costs no additional model calls while both worlds draw.
  for (let j = 1; j < 8; j++) {
    const at = 8 * i + j;
    const a = c.points[at],
      b = c.points[at + 8];
    const l = 0.5 * (b - c.points[i ? at - 8 : at]);
    const r = 0.5 * (c.points[i + 1 < steps ? at + 16 : at + 8] - a);
    out[j] = clamp(mix(a, b, f * f * (3 - 2 * f)) + f * (1 - f) * ((1 - f) * l - f * r), -1, 1);
  }
}

export function routeScores(router, first, second, condition) {
  return router.between(first, second, 0.16, new Float32Array(instruments.length), 0, condition);
}

export function choosePath(scores, recent) {
  let choice = -1,
    best = -Infinity;
  const missing = instruments.length - new Set(recent).size;
  for (let i = 0; i < instruments.length; i++) {
    const last = recent.indexOf(i);
    if (last >= 0 && last < 3) continue;
    // Only spend the last slots in a rotation on forms it hasn't seen.
    // On the next tick at most one previously covered form can expire.
    if (last >= 0 && rotationWindow - recent.length <= missing) continue;
    const vote = scores[i] + (last < 0 ? 0.13 : 0.015 * last);
    if (vote > best) {
      best = vote;
      choice = i;
    }
  }
  return choice;
}

export class Crossings {
  constructor(nets, seed) {
    this.nets = nets;
    this.rng = random(seed ^ 0x4c97d101);
    this.recent = [];
    this.phrase = new Phrase();
    this.now = 0;
    this.level = this.mid = this.treble = this.hit = 0;
    this.count = 0;
    this.active = null;
    // Names of recent tricks, and how many ordinary crossings since.
    this.played = [];
    this.rest = 1;
  }
  // Every other crossing may be a trick. Among those whose shaders are linked,
  // the pair of scenes and the segue model choose one not seen lately.
  trick(source, destination, ready, heroes) {
    const able = trickNames.filter(ready);
    if (this.rest < 1 || !able.length) {
      this.rest++;
      return null;
    }
    const taste = this.nets.segue;
    const vote = taste.between(
      Math.floor(this.rng() * taste.count),
      Math.floor(this.rng() * taste.count),
      0.2,
      new Float32Array(instruments.length),
      0,
      new Float32Array([...cards[source].slice(2), ...cards[destination].slice(2), ...this.phrase.sound])
    );
    let best = -Infinity,
      choice = null;
    able.forEach((name, i) => {
      const last = this.played.indexOf(name);
      if (last >= 0 && last < Math.min(able.length - 1, 5)) return;
      const score =
        suits(name, cards[source], cards[destination], heroes) +
        0.3 * vote[i % vote.length] +
        (last < 0 ? 0.35 : 0.03 * last);
      if (score > best) {
        best = score;
        choice = name;
      }
    });
    if (!choice) return null;
    this.played.unshift(choice);
    this.played.length = Math.min(this.played.length, 24);
    this.rest = 0;
    return choice;
  }
  listen(t, music) {
    const dt = clamp(t - this.now, 0, 1);
    this.now = t;
    this.phrase.advance(dt, music);
    const short = -Math.expm1(-dt * 10);
    const slow = -Math.expm1(-dt * 4.6);
    this.level = mix(this.level, music.bass, slow);
    this.mid = mix(this.mid, music.mid, slow);
    this.treble = mix(this.treble, music.high, short);
    this.hit = mix(this.hit, Math.max(music.beat, music.edge * 0.81), short);
  }
  begin(
    source,
    destination,
    duration,
    { kind: override, elapsed = 0, aspect = 16 / 9, raw = false, paper = false, trick = null } = {}
  ) {
    const { nets, rng, recent, phrase } = this;
    const a = cards[source],
      b = cards[destination];
    const condition = new Float32Array([...a.slice(2), ...b.slice(2), ...phrase.sound]);
    const router = nets.segue;
    const scores = routeScores(
      router,
      Math.floor(rng() * router.count),
      Math.floor(rng() * router.count),
      condition
    );
    let choice = choosePath(scores, recent);
    if (override !== undefined) {
      if (!instruments.includes(override)) throw Error('Unknown transition ' + override);
      choice = instruments.indexOf(override);
    }
    // A trick borrows the path, the clock and the lettering of a related
    // crossing, and leaves the rotation of the ordinary ones alone.
    if (trick) choice = instruments.indexOf(tricks[trick].proxy);
    else {
      recent.unshift(choice);
      if (recent.length >= rotationWindow) recent.pop();
    }
    const kind = instruments[choice];
    const curve = path(nets[kind], rng, a, b, phrase.sound);
    const center = (8 * steps) / 2;
    const v = curve.points;
    const turn = 2.42 * v[center + 3] + 0.42 * scores[(choice + 1) % instruments.length];
    const hand = v[center + 5] + 0.55 * v[center + 1] + 0.25 * scores[(choice + 4) % instruments.length];
    this.active = {
      ...curve,
      kind,
      choice,
      duration,
      trick,
      q: 0,
      age: 0,
      source,
      destination,
      paper,
      turn,
      urgency: 0.45 * phrase.sound[0] + 0.55 * phrase.sound[2],
      hand: hand < 0 ? -1 : 1,
      salt: 13.7 + 80.1 * rng(),
      start: this.now - elapsed,
      serial: ++this.count,
      controls: new Float32Array(8),
      sound: new Float32Array(4),
      scores,
    };
    this.active.trails = relay(nets.relay, this.active, phrase.sound);
    // Training can measure the field before the timing model exists.
    if (!raw) this.active.knots = steady(this.active, clock(nets.pace, rng, this.active, aspect));
    return this.sample();
  }
  sample() {
    const pass = this.active;
    if (!pass) return null;
    const elapsed = this.now - pass.start;
    if (elapsed + 1e-7 >= pass.duration) {
      this.active = null;
      return null;
    }
    if (pass.stamp === this.now) return pass;
    pass.stamp = this.now;
    const phaseTime = mapClock(pass.knots, ease(clamp(elapsed / pass.duration)));
    samplePath(pass, phaseTime, pass.controls);
    pass.age = Math.max(0, elapsed);
    // Off gently, and to rest gently: no trick begins or lands with a step.
    pass.q = ease(clamp((elapsed - curtain) / (pass.duration - 2 * curtain)));
    pass.sound.set([this.level, this.mid, this.treble, this.hit]);
    if (elapsed > 0) {
      // Replay the same particle at the current phase with fresh music.
      // Only the refraction and light follow changes during the handoff.
      // A new note cannot reverse the reveal or steal the next scene.
      const x = pass.condition;
      x.set(this.phrase.sound, 8);
      x[8] = mix(x[8], 2 * this.level - 1, 0.32);
      x[9] = mix(x[9], this.treble - this.level, 0.34);
      x[10] = mix(x[10], 2 * this.hit - 1, 0.46);
      const model = this.nets[pass.kind];
      model.between(pass.key, pass.next, pass.portion, pass.live, 0, phase(x, phaseTime));
      for (let i = 6; i < 8; i++)
        pass.controls[i] = mix(pass.controls[i], clamp(pass.live[i], -1, 1), 0.78 * smooth(0, 0.19, elapsed));
    }
    return pass;
  }
}
