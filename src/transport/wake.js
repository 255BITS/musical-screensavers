import { displacement } from './materials.js';
import { cadence, spatial, loadCue } from './inertia.js';
import { generator, hasGenerator } from './nibs.js';
import { smooth, unit } from './setting.js';

const { sin, cos, PI } = Math;
const segments = 32;

// The player sends only two small pressure lenses back to the artwork.
// One at the contact, one moving with the whole word.
// This fixed-size description has no track, title, glyph or room fields.
// The receiver independently limits the displacement and its lifetime.
export function pressure(x, y, radius, power, squash, angle, spin, width) {
  return Uint8Array.from(
    [x, y, radius / 0.46, power, squash, 0.5 + angle / PI, 0.5 + 0.5 * spin, width],
    (v) => Math.round(255 * unit(v))
  );
}

function line(c, color, width, alpha) {
  c.globalAlpha = unit(alpha);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function point(c, x, y, r, color, alpha) {
  c.fillStyle = color;
  c.globalAlpha = unit(alpha);
  c.beginPath();
  c.arc(x, y, r, 0, 2 * PI);
  c.fill();
}

function ribbon(c, track, start, length) {
  const at = (j) => 8 * ((j + start) % segments);
  c.beginPath();
  for (let j = 0; j < length; j++) {
    const a = at(j),
      b = at(j + 1);
    const x = 0.5 * (track[a] + track[b]),
      y = 0.5 * (track[a + 1] + track[b + 1]);
    if (!j) c.moveTo(x, y);
    else c.quadraticCurveTo(track[a], track[a + 1], x, y);
  }
}

function rings(c, track, pigment, alpha, em, orbital) {
  const { primary, secondary, white } = pigment;
  ribbon(c, track, 0, segments + 1);
  line(c, primary, em * 0.087, 0.072 * alpha);
  line(c, secondary, 1.06, 0.38 * alpha);
  // Break up the leading and receding edges. Small patches catch more
  // light while a second surface carries the afterwave away.
  for (let j = 0; j < 4; j++) {
    const offset = 8 * j + 1,
      k = 8 * offset;
    const strength = unit(0.53 + 0.37 * track[k + 6] - 0.25 * track[k + 4]);
    ribbon(c, track, offset, 6);
    line(c, white, 0.92 + 0.38 * track[k + 3], alpha * strength);
    const x = track[k],
      y = track[k + 1];
    point(c, x, y, 1.23 + 0.61 * track[k + 5], primary, alpha * strength);
    if (orbital) point(c, x, y, 3.9 + 1.14 * track[k + 3], secondary, 0.17 * alpha * strength);
  }
}

function spray(c, track, pigment, alpha, em, name, age, count = segments) {
  const { primary, secondary, white } = pigment;
  const bubbles = name === 'effervescence';
  const sparks = name === 'tinder';
  const petals = name === 'petals';
  for (let i = 0; i < count; i += 2) {
    const k = 8 * i,
      x = track[k],
      y = track[k + 1],
      turn = PI * track[k + 5];
    const light = unit(0.61 + 0.46 * track[k + 6]);
    const size = em * (0.094 + 0.047 * track[k + 2]);
    const color = i % 4 ? primary : secondary;
    if (bubbles) {
      const r = size * (0.29 + 0.54 * age);
      c.beginPath();
      c.arc(x, y, r, 0, 2 * PI);
      line(c, color, 0.95, 0.67 * light * alpha);
      c.beginPath();
      c.arc(x, y, r * 0.69, 3.7, 5.1);
      line(c, white, 1.09, light * alpha);
      point(c, x + 0.89 * size * track[k + 4], y + size * 2.6, 0.94, color, light * alpha);
    } else if (sparks) {
      c.beginPath();
      c.moveTo(x - size * track[k + 3], y + size * (1.19 + track[k + 4]));
      c.lineTo(x, y);
      line(c, color, 0.9, 0.56 * alpha * light);
      point(c, x, y, size * 0.21, white, light * alpha);
      point(c, x, y, size * 0.69, color, 0.17 * light * alpha);
    } else {
      const dx = cos(turn) * size,
        dy = sin(turn) * size;
      const thin = (petals ? 0.48 : 0.22) + 0.115 * track[k + 4];
      c.beginPath();
      c.moveTo(x - dx, y - dy);
      if (petals) {
        c.quadraticCurveTo(x - 2 * dy * thin, y + 2 * dx * thin, x + dx, y + dy);
        c.quadraticCurveTo(x + 2 * dy * thin, y - 2 * dx * thin, x - dx, y - dy);
      } else {
        c.lineTo(x - dy * thin, y + dx * thin);
        c.lineTo(x + dx, y + dy);
        c.lineTo(x + dy * thin, y - dx * thin);
      }
      c.closePath();
      c.fillStyle = color;
      c.globalAlpha = unit(alpha * light * 0.57);
      c.fill();
      line(c, white, 0.61, 0.56 * light * alpha);
    }
  }
}

// A second displacement follows the word through the picture. Both
// the displacement and the pluck see the completed movement, including
// momentum exchanged between letters. A held title exerts no pressure.
export function recoil(motion, spot, take, sound, opacity) {
  const { cue, x, y, reach } = loadCue(motion, spot.height, sound.dt);
  const { stage, height: em } = spot;
  const gain = smooth(0.5 + 0.5 * cue[1]) * opacity;
  if (gain <= 0) return null;
  const key = displacement[motion.wake];
  if (hasGenerator('resonance')) {
    const signal = generator('resonance').run(cue, motion.row + 761, new Float32Array(8));
    for (let i = 0; i < 8; i++) signal[i] *= gain;
    take.pluck = {
      row: motion.row,
      x: unit(motion.release ? x / stage.width : motion.source.centreX),
      signal,
    };
  }
  if (!hasGenerator(key)) return null;
  const q = generator(key).run(cue, motion.row + 509, motion.value);
  const sx = (x + 0.85 * em * q[0]) / stage.width,
    sy = (y + 0.85 * em * q[1]) / stage.height;
  const radius = (em * (1.03 + 1.61 * reach) * (1.05 + 0.32 * q[2])) / stage.height;
  const impulse = gain * (0.63 + 0.33 * q[3]);
  return pressure(sx, sy, radius, impulse, 0.59 + 0.36 * q[4], 0.45 * q[5], q[6], 0.61 + 0.35 * q[7]);
}

// One stable row for each sheet. Use the same phase and music as the
// letter mass. Four coefficients of its physical response also deform
// the light in the world underneath, on hosts that accept the lens.
export function reaction(c, spot, motion, paint, sound, take, opacity) {
  const body = recoil(motion, spot, take, sound, opacity);
  const origin = motion.release
    ? impacts(c, spot, motion, paint, sound, opacity)
    : surface(c, spot, motion, paint, sound, take, opacity);
  if (!body && !origin) return null;
  const lens = new Uint8Array(16);
  if (origin) lens.set(origin);
  if (body) lens.set(body, 8);
  return lens;
}

function surface(c, spot, motion, paint, sound, take, opacity) {
  const { source, wake: name, port, row, out, hand, heading } = motion;
  const { height: em, stage } = spot;
  const water = name === 'capillary';
  const orbital = name === 'chronos';
  const hot = name === 'tinder';
  const age = out ? (take.exit - 0.33) / 0.67 : take.enter / 0.72;
  if (age <= 0 || age >= 1 || opacity <= 0) return null;
  const { cue, pen, track } = response(motion);
  const x = source.x * stage.width,
    y = source.y * stage.height;
  const rotation = water ? 0 : orbital ? (port === 'pivot' ? -0.59 * hand : -0.16) : 0.12 * hand;
  const gain = unit(0.44 + 0.62 * motion.impulse + 0.17 * sound.bass + 0.12 * sound.flash);
  const weight = smooth(age * 4.2) * (1 - smooth((age - 0.53) / 0.47)) * opacity;
  const radius = em * (0.64 + 2.26 * age) + (water ? Math.abs(source.dx) * 0.81 : 0);
  const reach = water ? 0.71 : orbital ? 0.91 : 1;
  const strength = weight * gain;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(x, y);
  c.rotate(rotation);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  cue.set(motion.cue.subarray(11), 11);
  let lens;
  const count = water ? 3 : orbital ? 2 : 1;
  for (let layer = 0; layer < count; layer++) {
    const p = (age - 0.137 * layer) / (1 - 0.137 * layer);
    if (p <= 0) continue;
    cadence(cue, p);
    const fall = smooth(p * 6) * (1 - 0.24 * layer) * strength;
    const scale = radius * (1 - 0.225 * layer);
    const sy = water ? Math.min(em * 1.35, scale * 0.58) : scale * (hot ? 1.46 : 1);
    for (let j = 0; j < segments; j++) {
      const k = 8 * j;
      spatial(cue, (2 * j) / segments - 1, count === 1 ? 0 : (2 * layer) / (count - 1) - 1, heading);
      pen.run(cue, row + 71 + layer * 19, track, k);
      track[k] *= scale * hand;
      track[k + 1] *= sy;
    }
    if (layer === 0) {
      const power = strength * unit(0.87 + 0.24 * track[6]);
      const height = water ? 0.195 : orbital ? 0.49 : hot ? 0.87 : 0.71;
      const spin = orbital ? 0.74 * hand : 0.32 * track[3];
      lens = pressure(
        source.x,
        source.y,
        (scale / stage.height) * (reach + 0.14 * track[2]),
        power,
        height + 0.073 * track[5],
        rotation,
        spin,
        0.63 + 0.27 * track[7]
      );
    }
    if (water || orbital) rings(c, track, paint, fall, em, orbital);
    else spray(c, track, paint, fall, em, name, age);
  }
  c.restore();
  return lens;
}

function response(motion) {
  const name = motion.wake;
  return (motion.response ??= {
    pen: generator(hasGenerator(name) ? name : 'capillary'),
    cue: new Float32Array(16),
    track: new Float32Array(segments * 8),
  });
}

// A contact is a strip crossing the type one stroke at a time. Sample
// at most six letters. A ripple starts under each falling piece of ink,
// while a bubble or spark leaves with its own letter's momentum.
// Send the artwork one broad, low pressure lens over the active strip.
function impacts(c, spot, motion, paint, sound, opacity) {
  const { stage, height: em } = spot;
  const { pose: z, mass, release, wake: name, hand, heading } = motion;
  const { field: q } = release;
  const water = name === 'capillary';
  const orbit = name === 'chronos';
  const arc = water || orbit;
  const { cue, pen, track } = response(motion);
  const count = Math.min(6, mass.length);
  const knots = arc ? 14 : 8;
  const gain = unit(0.46 + 0.48 * motion.impulse + 0.19 * sound.bass + 0.11 * sound.flash) * opacity;
  let energy = 0,
    cx = 0,
    cy = 0,
    spin = 0;
  cue.set(motion.cue.subarray(11), 11);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (let n = 0; n < count; n++) {
    const i = Math.floor(((n + 0.5) * mass.length) / count),
      j = 16 * i,
      k = 8 * i;
    const age = unit((q[k + 2] + 0.48) * 0.574);
    const weight = smooth(age * 3.1) * smooth(2.1 * (1 - age)) * smooth(z[j + 2] * 7) * gain;
    if (weight <= 0) continue;
    const x = z[j + 8] + em * (0.23 * q[k] + 0.44 * age * q[k + 4]);
    const y = z[j + 9] + em * (0.23 * q[k + 1] + 0.44 * age * q[k + 5]);
    const size = em * (0.22 + 0.91 * age) * (0.75 + 0.54 * mass[i].mass);
    const row = motion.row + 71 + i * 19;
    cadence(cue, age);
    for (let l = 0; l < knots; l++) {
      const at = l * 8;
      spatial(cue, (2 * l) / (knots - 1) - 1, 2 * mass[i].mass - 1, heading);
      pen.run(cue, row, track, at);
      track[at] *= size * hand;
      track[at + 1] *= size * (water ? 0.49 : 1);
    }
    energy += weight;
    cx += weight * x;
    cy += weight * y;
    spin += weight * track[3];
    c.save();
    c.translate(x, y);
    if (arc) {
      c.rotate(orbit ? 0.54 * hand + q[k + 6] : q[k + 6] * 0.14);
      ribbon(c, track, 0, knots - 1);
      line(c, paint.primary, 0.057 * em, 0.084 * weight);
      line(c, paint.secondary, 1.02, 0.46 * weight);
      ribbon(c, track, 3, 4);
      line(c, paint.white, 0.93, 0.59 * weight);
      point(c, track[32], track[33], 1.16 + 0.47 * track[34], paint.secondary, 0.83 * weight);
    } else {
      c.rotate(0.25 * q[k + 6]);
      spray(c, track, paint, 0.92 * weight, 0.91 * em, name, age, knots);
    }
    c.restore();
  }
  c.restore();
  if (!energy) return null;
  return pressure(
    cx / (energy * stage.width),
    cy / (energy * stage.height),
    (0.35 * spot.width + 1.34 * em) / stage.height,
    (0.68 * energy) / count,
    water ? 0.14 : 0.31,
    0,
    orbit ? 0.58 * hand : (0.31 * spin) / energy,
    0.79
  );
}
