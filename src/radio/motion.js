import { clamp, mix } from '../random.js';
import { controls } from './response.js';

// Integrate once at the analysis rate. Display between adjacent states
// instead of showing a still frame and then skipping a step when the
// display clock drifts past a 30 Hz boundary. The small glints and plucks
// can still use the very latest attack.
const rates = {
  redshift: 0.71,
  vitrail: 0.69,
  metropolis: 0.73,
  mosaic: 0.71,
  agate: 0.78,
  iris: 0.83,
  julia: 0.82,
  prism: 0.88,
  terrain: 0.9,
  cymatics: 0.67,
  magnetar: 0.78,
  polar: 0.83,
  shoal: 0.84,
  koi: 0.9,
  nautilus: 0.94,
  tesla: 0.84,
  opal: 0.79,
  vault: 0.74,
};

function state() {
  const s = {
    pose: new Float32Array(12),
    resonance: new Float32Array(12),
    response: {},
  };
  for (const key of controls) s.response[key] = new Float32Array(4);
  return s;
}

function fill(out, from, to, k) {
  for (let i = 0; i < out.length; i++) out[i] = mix(from[i], to[i], k);
}

export class Motion {
  constructor(name, action, meter) {
    this.rate = rates[name] ?? 1;
    this.action = action;
    this.meter = meter;
    this.last = state();
    Object.assign(this, state());
    this.capture();
    this.read(0);
  }
  get index() {
    return this.action.index;
  }
  capture() {
    const { last, action, meter } = this;
    last.pose.set(action.pose);
    last.resonance.set(meter.resonance);
    last.lift = action.lift;
    last.travel = meter.travel;
    last.tempo = action.tempo;
    last.flow = meter.response.flow;
    last.emphasis = meter.response.emphasis;
    last.drive = meter.drive;
    last.centroid = meter.centroid;
    for (const key of controls) last.response[key].set(key === 'punch' ? meter.gesture : meter.response[key]);
  }
  read(fraction) {
    const { action, meter, last, response } = this;
    const f = clamp(fraction);
    fill(this.pose, last.pose, action.pose, f);
    fill(this.resonance, last.resonance, meter.resonance, f);
    const current = meter.response;
    for (const key of controls)
      fill(response[key], last.response[key], key === 'punch' ? meter.gesture : current[key], f);
    for (let j = 0; j < 4; j++) {
      const detail = (j === 2 ? 0.315 : 0.275) + 0.073 * mix(last.emphasis, current.emphasis, f);
      response.punch[j] = mix(response.mass[j], response.punch[j], detail);
      response.inflect[j] = mix(response.lean[j], response.inflect[j], 0.29);
    }
    const v = this.resonance;
    this.low = (v[0] + v[1] + v[2]) / 3;
    this.mid = (v[3] + v[4] + v[5] + v[6] + v[7]) / 5;
    this.high = (v[8] + v[9] + v[10] + v[11]) / 4;
    this.drive = mix(last.drive, meter.drive, f);
    this.centroid = mix(last.centroid, meter.centroid, f);
    this.travel = mix(last.travel, meter.travel, f);
    this.lift = mix(last.lift, action.lift, f);
    this.time =
      this.rate * (mix(last.tempo, action.tempo, f) + 0.43 * this.travel + mix(last.flow, current.flow, f));
  }
}
