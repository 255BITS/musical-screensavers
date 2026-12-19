import signatures from './relay.json' with { type: 'json' };
import { clamp, mix, random } from '../random.js';

const cols = 8,
  rows = 5,
  cells = cols * rows;
const stored = new Map();

function lighting(name) {
  if (!stored.has(name)) {
    const code = atob(signatures[name]);
    if (code.length !== 2 * cells * 5) throw Error('Missing light profile for ' + name);
    const values = Int8Array.from(code, (ch) => ch.charCodeAt(0));
    stored.set(
      name,
      Float32Array.from(values, (v) => v / 127)
    );
  }
  return stored.get(name);
}

// Follow the same two designs throughout a crossing. The network infers
// two displacements toward brighter details, then gives each flight its
// own lead, curvature, brightness and warmth. No screen readback.
export function relay(net, pass, sound) {
  const a = lighting(pass.source),
    b = lighting(pass.destination);
  const lanes = pass.strands.length / 16;
  const routes = new Float32Array(lanes * 8);
  const cue = new Float32Array(16);
  // Don't perturb the selection, duration or shape of any other passage.
  const rng = random((pass.salt * 0x1000000) ^ 0x36d7530);
  const pick = () => Math.floor(rng() * net.count);
  cue.set(sound, 12);
  for (let i = 0; i < lanes; i++) {
    const k = i % cells,
      offset = (k + (pass.paper ? cells : 0)) * 5;
    const x = ((k % cols) + 0.5) / cols,
      y = (Math.floor(k / cols) + 0.5) / rows;
    cue.set(a.subarray(offset, offset + 5));
    cue.set(b.subarray(offset, offset + 5), 5);
    cue[10] = 2 * x - 1;
    cue[11] = 2 * y - 1;
    const j = i * 8;
    net.between(pick(), pick(), 0.12, routes, j, cue);
    // Both ends of a single route share one offset. The two routes in
    // each cell jitter independently, once per crossing.
    const dx = 0.65 * (rng() - 0.5),
      dy = 0.65 * (rng() - 0.5);
    for (const m of [j, j + 2]) {
      routes[m] = clamp(x + (0.93 * routes[m] + dx) / cols, 0.008, 0.992);
      routes[m + 1] = clamp(y + (0.93 * routes[m + 1] + dy) / rows, 0.008, 0.992);
    }
    for (let m = j + 4; m < j + 8; m++) routes[m] = clamp(routes[m], -1, 1);
  }
  return routes;
}

// Project from texture coordinates (origin at lower left) into logical
// pixels. Both the Canvas renderer and the lab inspect these same curves.
// Match the normal and head position in the instanced WebGL program.
export function flight(pass, i, w, h, out) {
  const { trails, strands, choice, hand } = pass;
  const k = i * 8;
  out.x0 = trails[k] * w;
  out.y0 = (1 - trails[k + 1]) * h;
  out.x1 = trails[k + 2] * w;
  out.y1 = (1 - trails[k + 3]) * h;
  const dx = out.x1 - out.x0,
    dy = out.y1 - out.y0;
  const short = Math.min(w, h);
  const length = Math.hypot(dx, dy);
  // As in the vertex shader, follow the two path samples through the crossing.
  const progress = pass.controls[0];
  const j = i * 16;
  const angle = mix(strands[j + 3], strands[j + 11], progress);
  const bend = mix(strands[j + 5], strands[j + 13], progress);
  let bow = 0.077 * trails[k + 5] + hand * 0.041 * (0.38 + 0.39 * angle) + 0.027 * bend;
  if (choice === 1 || choice === 4 || choice === 8) bow += 0.024 * hand;
  if (choice === 7 || choice === 10) bow *= 0.37;
  const reach = bow * short;
  out.px = length > 0.001 * short ? dy / length : 0;
  out.py = length > 0.001 * short ? -dx / length : -1;
  out.nx = out.px * reach;
  out.ny = out.py * reach;
  out.head = (progress - 0.5) * 1.74 + 0.56 + 0.174 * trails[k + 4];
  out.warm = trails[k + 7] >= 0;
  return out;
}
