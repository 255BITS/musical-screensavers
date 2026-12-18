import { generator, hasGenerator } from './nibs.js';
import { pickups } from './materials.js';
import { tensionAt } from './inertia.js';
import { unit, mix, smooth } from './setting.js';

// A short-lived impression of the track. One strike per cell, drawn
// where it actually sounded. Never interpolate across a seek or infer
// any music that played before the viewer opened.
export const divisions = 192;
export function strength(q) {
  return 0.32 * q[0] + 0.22 * q[1] + 0.31 * q[2] + 0.15 * q[6];
}

export function pickupCue(cue, q, wire, x) {
  for (let j = 0; j < 8; j++) {
    cue[j] = q[j];
    cue[j + 8] = Math.max(-1, Math.min(1, tensionAt(wire, x, j)));
  }
  return cue;
}

// How the material carries a strike. Offset, width at the root, belly
// and tip, lean, scale, curl and tip roundness. Each pen controls its
// own attack, torque, two amplitudes, spread and release.
const shapes = {
  pickup: [0.18, 0.56, 0.54, 0.49, 0.32, 0.89, 0.14, 0.06],
  reed: [0.69, 0.06, 0.83, 0.48, 1.36, 1.16, 0.46, 0.26],
  sidereal: [0.91, 0.01, 0.37, 0.16, 0.8, 1.11, 0.08, 0.16],
  kindling: [0.38, 0.22, 0.78, 0, 0.83, 1.17, 1.73, 0.0],
  foil: [0.29, 0, 1.24, 0, 1.06, 1.12, 0.09, 0.01],
  bract: [0.07, 0.08, 1.1, 0.12, 1.55, 0.97, 0.69, 0.05],
};
const tools = Object.fromEntries(
  Object.entries(pickups).flatMap(([pen, materials]) => materials.map((key) => [key, pen]))
);
export function material(scene) {
  if (!scene) return 'pickup';
  if (['redshift', 'lava', 'dunes', 'midnight'].includes(scene.name)) return 'kindling';
  if (['equinox', 'illumination'].includes(scene.name)) return 'bract';
  return tools[scene.shape];
}
export function engraving() {
  const cuts = new Array(divisions);
  const cue = new Float32Array(16);
  const stamp = new Float32Array(8);
  const sample = new Float32Array(8),
    alternate = new Float32Array(8);
  let serial,
    row,
    end = 0;
  function clear() {
    cuts.fill(undefined);
    serial = row = undefined;
    end = 0;
  }
  function listen(id, memory, wire, played, running, dt, frame, sweep) {
    if (serial !== id || played == null || !wire) clear();
    if (played == null || !wire || !hasGenerator('stylus') || !hasGenerator('pickup')) return null;
    if (row === undefined) {
      serial = id;
      row = 137 + 71 * (id ?? 0);
    }
    const index = Math.min(divisions - 1, Math.floor(unit(played) * divisions));
    if (index < end) cuts.fill(undefined, index + 1, end + 1);
    end = index;
    if (running && memory && Math.max(memory[0], memory[1], memory[2]) > -0.971) {
      generator('stylus').run(memory, row, stamp);
      const previous = cuts[index];
      if (!previous || strength(stamp) > strength(previous.ink))
        cuts[index] = {
          x: played,
          ink: stamp.slice(),
          response: previous?.response,
          style: previous?.style,
          facet: previous?.facet,
          star: previous?.star,
        };
    }
    // The moving wire reads the frozen cuts again. A wave from the
    // title makes past accents shine, without moving their time stamps.
    const follow = -Math.expm1(-dt * 12);
    if (!running) return cuts;
    const a = material(frame?.a),
      b = material(frame?.b);
    const before = generator(a),
      after = generator(b);
    const from = shapes[a],
      to = shapes[b];
    for (let i = 0; i <= index; i++) {
      const cut = cuts[i];
      if (!cut || cut.x > played) continue;
      const { ink, x } = cut;
      const blend = a === b ? 0 : sweep ? sweep(x) : frame.mix;
      pickupCue(cue, ink, wire, x);
      if (blend < 1) before.run(cue, row + 379, sample);
      if (blend > 0) after.run(cue, row + 379, alternate);
      const s = cut.response ? follow : 1;
      const response = (cut.response ??= new Float32Array(8));
      const style = (cut.style ??= new Float32Array(8));
      cut.star = mix(cut.star ?? 0, mix(+(a === 'sidereal'), +(b === 'sidereal'), blend), s);
      cut.facet = mix(cut.facet ?? 0, mix(+(a === 'foil'), +(b === 'foil'), blend), s);
      for (let j = 0; j < 8; j++) {
        const next =
          blend === 1 ? alternate[j] : blend === 0 ? sample[j] : mix(sample[j], alternate[j], blend);
        response[j] = mix(response[j], next, s);
        style[j] = mix(style[j], mix(from[j], to[j], blend), s);
      }
    }
    return cuts;
  }
  listen.clear = clear;
  return listen;
}

// Split at one half before drawing a shoulder. At zero glass the
// two halves exactly trace the original cubic, even on a slanted note.
function bend(c, x, y, u, v, control, offset, corner, shoulder, middle) {
  if (corner < 0.001) {
    c.bezierCurveTo(control, y + offset, control, v - offset, u, v);
  } else if (corner > 0.999) {
    c.lineTo(shoulder, middle);
    c.lineTo(u, v);
  } else {
    const a = 0.5 * (x + control),
      b = 0.5 * (u + control);
    c.bezierCurveTo(
      mix(a, shoulder, corner),
      mix(y + 0.5 * offset, middle, corner),
      mix(0.5 * (a + control), shoulder, corner),
      mix(0.25 * (3 * y + v + offset), middle, corner),
      mix(0.125 * (x + 6 * control + u), shoulder, corner),
      mix(0.5 * (y + v), middle, corner)
    );
    c.bezierCurveTo(
      mix(0.5 * (b + control), shoulder, corner),
      mix(0.25 * (3 * v + y - offset), middle, corner),
      mix(b, shoulder, corner),
      mix(v - 0.5 * offset, middle, corner),
      u,
      v
    );
  }
}

// Leave a brass or silver edge above the wire for high notes and a
// broader stroke underneath for bass. Both edges end under the star.
export function etching(c, cuts, left, width, end, height, high, low, opacity) {
  if (!cuts || opacity <= 0) return;
  const pitch = width / divisions;
  const scale = Math.min(1, Math.max(0.59, width / 990));
  c.save();
  for (let band = 0; band < 2; band++) {
    c.beginPath();
    for (let i = 0; i < cuts.length; i++) {
      const cut = cuts[i];
      if (!cut?.response) continue;
      const { ink: q, x, response: r, style: m } = cut;
      const u = left + x * width;
      const amount = smooth((end - u - 2) / 13);
      if (!amount) continue;
      const v = height(x, 0);
      const voice = unit(0.36 + 0.53 * q[band] - 0.16 * q[1 - band] + 0.19 * q[2] + 0.14 * q[4]);
      const weight = unit(0.41 + 0.37 * r[band] + 0.24 * r[2] + 0.13 * q[6]);
      const reach =
        scale * amount * (band ? -1 : 1) * m[5] * (1.8 + voice * (5.2 + 9.5 * weight) + 2.1 * r[6]);
      if (Math.abs(reach) < 2.15) continue;
      const lean =
        Math.min(5.7, 0.88 * pitch) *
        m[4] *
        (0.54 * q[3] + 0.55 * r[3] + (band ? 0.36 : -0.36) * r[5] + 0.26 * q[5]);
      const wide =
        Math.min(2.84, pitch * 0.43) * amount * (0.44 + 0.25 * q[7] + 0.36 * weight + 0.24 * voice);
      const root = wide * m[1],
        belly = wide * m[2],
        tip = wide * m[3];
      const curl = (r[4] + 0.49 * r[7]) * scale * 2.7 * m[6];
      const base = unit(m[0] + 0.097 * r[7]);
      const x0 = u + lean * base,
        y0 = v + reach * base;
      const x1 = u + lean,
        y1 = v + reach;
      const offset = reach * (1 - base) * m[7];
      const arc = 0.5 * (x0 + x1) + curl;
      const middle = mix(y0, y1, 0.48 + 0.17 * r[4]);
      const corner = cut.facet;
      const rim = belly * (0.83 + 0.22 * corner);
      c.moveTo(x0 - root, y0);
      bend(c, x0 - root, y0, x1 - tip, y1, arc - belly, offset, corner, arc - rim, middle);
      c.quadraticCurveTo(x1, y1 + offset * 1.42, x1 + tip, y1);
      bend(c, x1 + tip, y1, x0 + root, y0, arc + belly, -offset, corner, arc + rim, middle);
      c.closePath();
      // A strong transient and an answering wave make a little star.
      // Its reach is bounded by cell pitch even on a narrow phone.
      const star =
        cut.star *
        amount *
        Math.min(3.54, pitch * 0.72) *
        (0.21 + 0.71 * weight + 0.42 * unit(0.49 + 0.45 * q[2] + 0.38 * r[7]));
      if (star > 0.23) {
        c.moveTo(x1, y1 - star);
        c.quadraticCurveTo(x1, y1, x1 + 0.84 * star, y1);
        c.quadraticCurveTo(x1, y1, x1, y1 + star);
        c.quadraticCurveTo(x1, y1, x1 - 0.84 * star, y1);
        c.quadraticCurveTo(x1, y1, x1, y1 - star);
        c.closePath();
      }
    }
    c.globalAlpha = opacity * (band ? 0.62 : 0.53);
    c.fillStyle = band ? high : low;
    c.fill();
  }
  c.restore();
}
