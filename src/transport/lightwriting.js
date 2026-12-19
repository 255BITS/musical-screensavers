import { contour, water, facets } from './contour.js';
import { inlay, dip } from './inlay.js';
import { graze } from './links.js';
import { resolveInk, peel, turnAtEdge } from './release.js';
import { reaction } from './wake.js';
import { move, movement, sceneAt } from './inertia.js';
import { glassPen } from './glass.js';
import { Exposure } from './exposure.js';
import { flourish } from './flourishes.js';
import { filament, passage } from './flight.js';
import { underpainting } from './light.js';
import { generator, hasGenerator, lanes, nibs } from './nibs.js';
import { materials } from './materials.js';
import { blend, followSource, ink, mix, rgb, setting, smooth, unit } from './setting.js';

const { abs, sin, cos, PI } = Math;
const tau = 2 * PI;
const still = {
  script: new Float32Array(72),
  voice: new Float32Array(8),
  memory: new Float32Array(16),
  clock: 0,
  dt: 0,
  bass: 0,
  air: 0,
  flash: 0,
};

function pigment(c) {
  const peak = Math.max(...c);
  if (peak < 1) return c;
  return c.map((v) => Math.min(255, Math.max(23, 255 * (1 - 1.63 * (1 - v / peak)))));
}

export function palette(spot, frame, sound) {
  const { source, features } = spot;
  const a = blend(rgb(frame.a.tone), rgb(frame.b.tone), frame.mix);
  const b = blend(rgb(frame.a.flare), rgb(frame.b.flare), frame.mix);
  const exposure = 255 / Math.max(67, ...source.rgb);
  const flame = source.rgb.map((v) => v * exposure);
  const wash = unit(0.39 + 0.13 * features[5] + 0.16 * sound.voice[7]);
  const first = pigment(blend(a, flame, wash));
  const second = pigment(blend(b, flame, 0.12));
  return [first, second];
}

// Read the light *under* the proposed inks as well as at their source.
// Sampling across the phrase lets a bright patch under one word contribute
// without making the letters strobe as individual motes pass behind them.
export function pigments(spot, frame, sound) {
  const [first, second] = palette(spot, frame, sound);
  let shade = spot.shade,
    rim = spot.shade;
  const { light } = frame;
  if (light && hasGenerator('gesso')) {
    const proof = (spot.gesso ??= {
      pen: generator('gesso'),
      input: new Float32Array(16),
      sample: new Float32Array(8),
      sum: new Float32Array(8),
      high: new Float32Array(8),
      lift: new Float32Array(8),
    });
    const { pen, input, sample, sum, high, lift } = proof;
    sum.fill(0);
    high.fill(-1);
    const row = Math.min(17, Math.floor(18 * unit(spot.y)));
    for (let j = 0; j < 9; j++) {
      const x = unit(spot.x + ((j - 4) * spot.span) / 9);
      const key = 32 * row + Math.min(31, Math.floor(32 * x));
      pen.run(underpainting(light, key, first, second, input), spot.seed + 881, sample);
      for (let k = 0; k < 8; k++) {
        sum[k] += sample[k];
        high[k] = Math.max(high[k], sample[k]);
      }
    }
    const approach = proof.ready ? -Math.expm1(-4.2 * sound.dt) : 1;
    proof.ready = true;
    for (let k = 0; k < 8; k++) {
      const value = mix(sum[k] / 9, high[k], 0.22);
      const target = k < 6 ? unit(0.06 + 0.76 * value) : unit(value);
      lift[k] = mix(lift[k], target, approach);
    }
    for (let k = 0; k < 3; k++) {
      first[k] = mix(first[k], 255, lift[k]);
      second[k] = mix(second[k], 255, lift[k + 3]);
    }
    // Lightwell owns its own time history. Apply only to this exposure.
    shade += 0.5 * lift[6];
    rim += 0.78 * lift[7];
  }
  return {
    first,
    second,
    shade,
    rim,
    primary: ink(first),
    secondary: ink(second),
    white: ink(blend(first, [255, 255, 255], 0.72)),
  };
}

function shade(c, spot, amount, shadow) {
  const { cx, cy, height: em, width } = spot;
  c.save();
  c.translate(cx, cy);
  c.scale(width * 0.74 + 0.76 * em, em * 1.36);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, '#020315');
  g.addColorStop(0.48, 'rgba(2,5,22,.85)');
  g.addColorStop(1, 'rgba(2,5,22,0)');
  c.globalAlpha = amount * unit(0.19 + 0.39 * shadow);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function mirror(c, spot, plate, style, amount) {
  const { left, top, w, h, surface, scale } = plate;
  const { height: em, cy } = spot;
  const start = style.surface;
  const band = (em * 0.76) / facets;
  const sheet = style.facets;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < facets; k++) {
    const d = k / facets;
    const j = k * 8;
    const y = cy + em * (0.63 - d * 1.53 + 0.107 * sheet[j + 1]);
    const row = (y - top) * scale;
    if (row >= h || row < 0) continue;
    const offset = (0.043 + 0.178 * d) * em * (sheet[j] + 0.37 * sheet[j + 6]);
    const bright = unit(0.47 + 0.45 * sheet[j + 2] + 0.23 * sheet[j + 5]);
    const spread = em * (0.059 + 0.044 * sheet[j + 4]);
    const fade = (1 - smooth((d - 0.41) * 1.73)) * unit(0.78 + 0.3 * sheet[j + 7]);
    const alpha = amount * style.reflection * fade * (0.13 + 0.44 * bright);
    const pos = start + k * band;
    c.globalAlpha = alpha;
    c.drawImage(
      surface,
      0,
      row,
      w,
      em * scale * 0.057,
      left + offset,
      pos,
      w / scale,
      band * (0.71 + 0.22 * sheet[j + 5])
    );
    c.globalAlpha = alpha * (0.25 + 0.11 * sheet[j + 3]);
    c.drawImage(surface, 0, row, w, em * scale * 0.052, left + offset + spread, pos, w / scale, band * 0.86);
  }
  c.restore();
}

function sample(row, index, z) {
  return row[index] + (row[index + 12] - row[index]) * z;
}

function tintAt(a, b, tint, sheen, value, keyRGB, local, brightness, offset) {
  const base = mix(a, b, tint) / 255;
  const hue = Math.max(0.137, unit(base * (1 + 1.42 * (local - keyRGB)) + brightness));
  return 255 * mix(Math.max(0.093, unit(value * (hue + offset))), 1, sheen);
}

// The hard-to-read part of the gathering is short. A lead strand arrives
// first, the bulk of the ink follows, and a small number of tips stay free.
// The landing is exact even when a title is interrupted mid-stroke.
export function drawLine(c, take, stage, frame, sound, plate, previous, gpu, couple) {
  const { line, figure, reduced, enter, exit } = take;
  take.lens = take.pluck = null;
  if (!line.dots.length || !line.width) {
    gpu?.clear();
    return previous;
  }
  if (reduced) sound = still;
  let spot = take.spot;
  if (!spot || spot.line !== line || spot.stage !== stage) {
    spot = take.spot = setting(frame, stage, take, sound.script, previous);
    spot.line = line;
    spot.stage = stage;
    spot.gl = !reduced && !!gpu?.ready();
    if (!spot.gl) spot.pens = nibs(line);
  }
  if (!spot.gather || (!reduced && enter < 1 && !spot.arrival)) {
    const name = sceneAt(spot, frame);
    spot.start = materials[name][0];
    if (!reduced) spot.arrival = movement(spot, frame, sound, take, false, name);
    spot.gather = passage(spot, stage, sound.memory, false, spot.start, spot.arrival?.source);
  }
  if (!enter) {
    gpu?.clear();
    return spot;
  }
  if (spot.gl && (reduced || !gpu?.ready())) {
    gpu?.clear();
    spot.gl = false;
    spot.pens = nibs(line);
  }
  if (!reduced) followSource(spot, frame, sound.dt);
  const { width, cx, cy, scale, pens, height: em, features } = spot;
  const left = cx - 0.5 * width;
  const interrupted = take.cut && enter < 1;
  const out = exit > 0 && !interrupted;
  const opacity = interrupted ? 1 - smooth(exit) : 1;
  if (out && (!spot.release || (!reduced && !spot.departure))) {
    const end = sceneAt(spot, frame);
    spot.finish = materials[end][1];
    if (!reduced) spot.departure = movement(spot, frame, sound, take, true, end);
    spot.release = passage(spot, stage, sound.memory, true, spot.finish, spot.departure?.source);
  }
  const path = out ? spot.release : spot.gather;
  const motion =
    reduced || (!out && enter === 1)
      ? null
      : move(spot, out ? spot.departure : spot.arrival, sound, frame, take);
  if (motion) {
    resolveInk(motion, spot, couple);
    motion.light = graze(motion, frame.light, stage, sound.dt);
  }
  const paint = reduced ? (spot.still ??= pigments(spot, frame, sound)) : pigments(spot, frame, sound);
  const { script, bass, air, flash, voice } = sound;
  const t = reduced ? 0 : sound.clock;
  const wave = !reduced && take.wave > 0 ? take.force * sin(PI * take.wave) : 0;
  const phase = 1.36 * take.wave - 0.18;
  const sweeping = !reduced && frame.mix > 0 && frame.mix < 1;
  const bend = spot.zone === 'disc' ? (spot.y < 0.47 ? -0.44 : 0.39) : spot.zone === 'reef' ? -0.315 : 0;
  const plane = ['river', 'lake', 'pond', 'bridge', 'card'].includes(spot.zone);
  const arch = reduced
    ? 0
    : Math.min(width * 0.16, em) * (bend + (plane ? 0.135 : 0.35) * features[2] + 0.065 * voice[5]);
  const incline = reduced
    ? 0
    : Math.min(width * 0.126, em * 0.9) *
      (plane ? 0.25 : 1) *
      Math.min(1, Math.max(-1, features[1] - (spot.x - 0.5) * bend * 6.8));
  const gain = em / 48;
  const amount = out ? smooth((1 - exit) * 2.46) : smooth(enter * 2.21) * opacity;
  const turn = out ? (figure + 1) % 3 : figure;
  const body = unit(0.47 * bass + 0.26 * flash + 0.25 * (1 + voice[3]));
  const gleam = unit(0.37 * air + 0.28 * flash + 0.22 * (1 + voice[6]));
  shade(c, spot, reduced ? take.amount : amount, paint.shade);
  const style = { motion, turn, out, arch, incline, phase, wave, gleam, body, sweeping, amount, opacity };
  const curve = (style.curve = contour(spot, sound, style, reduced, frame));
  if (!reduced) {
    style.surfaceLight = inlay(spot, frame, sound, style);
    if (motion) take.lens = reaction(c, spot, motion, paint, sound, take, opacity);
    if (!out) filament(c, take, spot, path, paint, sound);
    water(spot, frame, sound, style);
    flourish(c, take, spot, paint, sound, style, frame);
  }
  if (spot.gl) {
    gpu.draw(take, spot, path, paint, sound, style);
    return spot;
  }
  plate.begin(left, cy, width, em, stage.density);
  const { dots } = line;
  const airborne = !!motion;
  const pose = motion?.pose;
  const flake = out && motion ? {} : null;
  let id = 0;
  if (airborne) plate.flights(dots.length / 4);
  const gleamX = 0.5 + 0.78 * sin(t * 0.78 + features[7]);
  let inkCount = 0;
  for (let i = 0; i < dots.length; i += 4) {
    const x0 = scale * dots[i],
      y0 = scale * dots[i + 1],
      seed = dots[i + 2],
      h = dots[i + 3];
    if (airborne) while (i >= motion.mass[id].end) id++;
    const index = 16 * id;
    const p = airborne ? pose[index + 2] : 1;
    if (!p) continue;
    const u = unit(x0 / width);
    const k = i * 2;
    const nx = pens[k],
      ny = pens[k + 1],
      thickness = pens[k + 4],
      tip = pens[k + 5],
      edge = pens[k + 6],
      core = pens[k + 7];
    const pos = u * 8;
    const j = Math.min(7, Math.floor(pos));
    const z = pos - j;
    const v = smooth(z);
    const knot = j * 12;
    const at = j * 8;
    const delay = mix(script[at + 4], script[at + 12], v);
    const light = mix(script[at + 6], script[at + 14], v);

    const lag = 0.145 * (h - 0.43) + 0.041 * delay + 0.024 * tip;
    const gathered = p - 4 * p * (1 - p) * lag;
    if (gathered <= 0) continue;
    const distance = figure === 2 ? abs(u * 2 - 1) : figure === 0 ? u : 1 - u;
    const crest = wave ? wave * smooth(1 - 4.1 * abs(distance - phase)) : 0;
    const sweep = sweeping ? mix(style.pulse[j], style.pulse[j + 1], v) : 0;
    const shine = reduced ? 0 : 0.5 + 0.5 * sin(2.16 * t + seed * 13.1 + 5.2 * u + tip + light);
    const ripple = reduced ? 0 : sin(1.98 * t - 5.36 * u + delay);
    const angle = seed * tau + 1.1 * t + 2.42 * edge;
    const dust = reduced
      ? 0
      : smooth((shine - 0.84) / 0.16) *
        smooth((h - 0.816) / 0.184) *
        (0.56 + 0.24 * tip + 0.35 * gleam + sample(curve, knot + 11, z));
    let x = left + x0,
      y = cy + y0;
    if (!reduced) {
      const sway = mix(script[at + 5], script[at + 13], v);
      const lift = mix(script[at + 1], script[at + 9], v);
      x +=
        -sample(curve, knot + 2, z) * y0 +
        em *
          (0.022 * cos(1.51 * t + 3.75 * u) + 0.004 * cos(angle) + dust * (0.104 * nx + 0.086 * cos(angle)));
      y +=
        y0 * sample(curve, knot + 1, z) +
        em * sample(curve, knot + 0, z) +
        incline * (u - 0.5) +
        arch * (4 * u * (1 - u) - 0.48) +
        em *
          (0.048 * sway -
            0.055 * lift +
            (0.035 + 0.037 * body) * ripple +
            0.018 * sin(1.1 * t + 4.72 * u) +
            0.004 * sin(angle) -
            0.091 * crest +
            dust * (0.16 * ny - 0.14 - 0.08 * h));
    }
    let lane,
      attr,
      glint = 0;
    let bonded = 0,
      shadeScale = 1,
      refracted = 0;
    if (gathered < 1) {
      const front = turn === 2 ? abs(u * 2 - 1) : turn === 0 ? u : 1 - u;
      lane = Math.min(lanes - 1, Math.floor((0.38 * front + 0.62 * seed) * lanes));
      const grip = smooth(4.6 * (0.85 + 0.19 * pose[index + 3] - h));
      const dx = x - pose[index],
        dy = y - pose[index + 1];
      const bx = pose[index + 8] + pose[index + 4] * dx + pose[index + 5] * dy;
      const by = pose[index + 9] + pose[index + 6] * dx + pose[index + 7] * dy;
      // A grain firmly attached to the letter cannot use the free
      // flight. Only an exposed glint may still need its colour.
      if (motion.release) {
        attr = path.attributes(lane, gathered);
        const phase = 3.8 * attr[6] + t * 1.32 + tau * (seed + 0.72 * gathered);
        peel(
          flake,
          motion.release.field,
          id * 8,
          (bx - pose[index + 8]) / em,
          (by - pose[index + 9]) / em,
          nx,
          ny,
          h,
          seed,
          attr,
          phase,
          p
        );
        x = bx + em * flake.x;
        y = by + em * flake.y;
        bonded = flake.bond;
        shadeScale = flake.transmission;
        glint += flake.edge;
        if (bonded < 1) {
          const margin = (0.64 + 0.54 * seed) * em;
          const d = turnAtEdge(y, stage.height, margin) * (1 - bonded);
          y += d;
          x += d * (0.62 * attr[0] + 0.43 * nx);
          x += turnAtEdge(x, stage.width, margin) * (1 - bonded);
        }
      } else if (grip === 1) {
        x = bx;
        y = by;
      } else {
        const point = path(
          gathered,
          lane,
          motion.anchors[id],
          x,
          y,
          t,
          (0.25 + 0.74 * h) * (0.91 + 0.22 * body),
          seed
        );
        attr = point.attr;
        x = mix(point.x, bx, grip);
        y = mix(point.y, by, grip);
      }
      if (!motion.release) bonded = grip * smooth((p - 0.09) * 2.86);
      if (motion.light && p < 0.85) {
        const l = motion.light,
          s = id * 8;
        const ux = l[s],
          uy = l[s + 1];
        const through = smooth((0.85 - p) * 2.68) * smooth(7 * p);
        const border = unit(0.28 + 0.43 * l[s + 2] + 0.31 * l[s + 7] + (1.12 * (ux * dx + uy * dy)) / em);
        const fall = through * border;
        // Rupture the edge of the clump where it passes an actual light.
        // The effect is completely gone before a letter finishes settling.
        const shift = em * fall * (0.12 + 0.25 * h);
        x -= shift * ux;
        y -= shift * uy;
        refracted = fall * 0.67;
        shadeScale *= 1 - fall * unit(0.61 + 0.29 * l[s + 3] + 0.13 * h);
        glint += through * (0.41 * l[s + 2] - 0.17 * l[s + 3]);
      }
    }
    // Hand off grains to the high resolution plate inside its padded
    // border. Outside it they travel as small, coloured light sources.
    const settled = smooth((gathered - 0.84) / 0.135);
    const margin = Math.min(
      x - plate.left,
      plate.left + plate.w / plate.scale - x,
      y - plate.top,
      plate.top + plate.h / plate.scale - y
    );
    const arrived = gathered >= 1 ? 1 : Math.max(settled, bonded) * smooth(margin / (em * 0.22));
    if (arrived > 0) {
      const vivid = unit(
        0.43 + 0.14 * light + 0.23 * shine + 0.16 * gleam + 0.14 * core + 0.53 * crest + 0.38 * sweep
      );
      const pigment = unit(0.49 + (1.4 * y0) / em + 0.14 * ny + 0.06 * nx + 0.15 * ripple + 0.12 * voice[7]);
      const wet = unit(0.48 + 0.24 * edge + 0.18 * core + 0.19 * tip + 0.11 * shine);
      const lit = reduced ? 0 : smooth(1 - 3.5 * abs(u - gleamX));
      const key =
        sample(curve, knot + 3, z) +
        0.17 * (nx * sample(curve, knot + 8, z) + ny * sample(curve, knot + 9, z));
      const gleaming = unit(
        key + 0.23 * vivid + 0.04 * wet + 0.46 * crest + 0.15 * flash - 0.13 * ny + 0.23 * lit + 0.22 * sweep
      );
      const r = gain * (1.33 + 0.26 * seed - 0.17 * thickness + 0.17 * wet + 0.09 * vivid);
      const layer = reduced ? null : dip(spot.inlay, u, y0 / em, nx, ny, tip, edge, core, pigment, gleaming);
      const tint = layer ? layer[0] : pigment;
      const sheen = layer ? layer[1] : gleaming;
      const value = layer ? layer[2] : 1;
      const split = layer ? layer[3] : 0;
      const red = sample(curve, knot + 4, z) + (refracted ? refracted * motion.light[8 * id + 4] : 0),
        green = sample(curve, knot + 5, z) + (refracted ? refracted * motion.light[8 * id + 5] : 0),
        blue = sample(curve, knot + 6, z) + (refracted ? refracted * motion.light[8 * id + 6] : 0),
        brightness = 0.067 * sample(curve, knot + 7, z);
      const keyRGB = 0.25 * red + 0.59 * green + 0.16 * blue;
      const { first, second } = paint;
      plate.grain(
        x,
        y,
        r,
        arrived * shadeScale * (0.92 + 0.31 * seed + 0.36 * wet),
        pens[k + 2],
        pens[k + 3],
        tintAt(first[0], second[0], tint, sheen, value, keyRGB, red, brightness, split),
        tintAt(first[1], second[1], tint, sheen, value, keyRGB, green, brightness, -0.17 * split),
        tintAt(first[2], second[2], tint, sheen, value, keyRGB, blue, brightness, -split)
      );
      inkCount++;
    }
    if (airborne && arrived < 1) {
      attr ??= path.attributes(lane, gathered);
      const depth = attr[2],
        dye = attr[5],
        flare = attr[4] + 0.5 * pose[index + 10] + glint;
      const hue = unit(0.48 + 0.44 * dye + 0.23 * seed - 0.16 * h);
      const color = hue < 0.44 ? 0 : hue < 0.79 ? 1 : 2;
      const flux = unit(0.46 + 0.21 * flare + 0.29 * gleam + 0.27 * seed + 0.18 * depth);
      const alpha = opacity * shadeScale * smooth(8 * gathered) * (1 - arrived) * flux;
      const r = gain * (0.41 + 0.57 * seed + 0.18 * depth + 0.19 * flux + 0.2 * bonded);
      plate.jet(color, x, y, r, alpha * (0.15 + 0.28 * h + 0.19 * gathered));
      if (i % 68 === 0 && flux > 0.51) plate.jet(color, x, y, 1.3 * r, 0.86 * alpha);
    }
  }
  if (airborne) plate.scatter(c, paint);
  if (inkCount) {
    plate.develop(c, reduced ? take.amount : opacity, unit(0.79 + 0.21 * paint.rim));
    if (style.facets) mirror(c, spot, plate, style, amount);
  }
  return spot;
}

export function lightwriting(canvas, glass) {
  const gpu = glassPen(glass);
  const c = canvas.getContext('2d', { alpha: true });
  const plate = new Exposure(document.createElement('canvas'));
  let stage,
    previous,
    visible = false;
  return {
    resize(next) {
      stage = next;
      gpu?.resize(next);
      const { width, height, density } = stage;
      const w = Math.round(width * density),
        h = Math.round(height * density);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      c.setTransform(w / width, 0, 0, h / height, 0, 0);
    },
    destroy: () => gpu?.destroy(),
    draw(take, frame, sound) {
      if (!visible && !take) return;
      if (visible) c.clearRect(0, 0, stage.width, stage.height);
      visible = !!take;
      if (take) previous = drawLine(c, take, stage, frame, sound, plate, previous, gpu);
      else gpu?.clear();
    },
  };
}
