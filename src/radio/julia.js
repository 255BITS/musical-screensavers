// Seahorse valley. The curls of a Julia set are the rolled up tails of sea-
// horses. On the coil of every tail sit smaller ones, on theirs smaller ones
// still, and there is no first and no last.
import { gradual } from '../gradual.js';
import * as T from 'three';
import { studio, backdrop } from './stage.js';
import { omens } from './dream.js';
import { onGlass } from './subject.js';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { apply, clearance, cols, compose, perch, pose, seats, shrink } from './seahorse.js';
import { herd, measures } from './seahorse-mesh.js';

// Rows of the pose texture: the few that have a part of their own, then two
// choirs of fourteen that sit side by side on a coil, one for each generation.
const soloists = 4,
  choir = 14,
  rows = soloists + 2 * choir;
const fall = 6;
// Only those on the open side of the coil are visited, clear of the turn outside it.
const first = 2,
  beyond = 9;

const waters = [
  // back, breast and gilding of one generation, then of the next, then the sea
  [0x6e2410, 0xd9955a, 0xffd9a0, 0x0c3f44, 0x5fae9c, 0xd8fff0, 0x01070c, 0x06303c, 0x3fa0b0],
  [0x641626, 0xd8806c, 0xffcf9a, 0x182c66, 0x6f9cdc, 0xe0ecff, 0x02050f, 0x0d2554, 0x4f8ccc],
  [0x6a3810, 0xd8a050, 0xffe4b0, 0x321a62, 0x9f7cd4, 0xf2e2ff, 0x04030f, 0x201650, 0x7a68cc],
  [0x5e1c40, 0xd67a98, 0xffdfb4, 0x0a4234, 0x6cb890, 0xecffd0, 0x010a0b, 0x073430, 0x46a48a],
];

export const julia = gradual(function* (models, seed) {
  const w = studio(models, seed, 'julia', { bloom: 0.1, exposure: 1.02 });
  const v = w.design,
    { rng } = w,
    u = w.uniforms;
  const kind = Math.floor(
    clamp(0.5 + 0.324 * v[10] + 0.257 * v[5] + 0.287 * (rng() - 0.5), 0, 0.9999) * waters.length,
  );
  const inks = waters[kind];
  w.palette([inks[1], inks[4], inks[2]]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const omen = omens(w, { rest: 40, first: 18, rise: 1.5, hold: 9.5, fall: 3 });
  const vivid = (hex) => new T.Color(hex);

  const data = new Float32Array(cols * (rows + 3) * 4);
  measures(data, rows);
  yield;
  const texture = new T.DataTexture(data, cols, rows + 3, T.RGBAFormat, T.FloatType);
  const focus = uniform(new T.Vector4(0, 0, 1, 0));
  const own = { coat: uniform(inks.slice(0, 6).map(vivid)), sea: uniform(inks.slice(6).map(vivid)), focus };
  // Which way the little ones have to lean, for each seat that is visited.
  const aside = [];
  for (let k = first - 1; k <= beyond; k++) {
    aside[k] = Array.from({ length: choir }, (_, c) => clearance(k, c));
    yield;
  }
  const levels = herd(w, rows, texture, own, [24, 56, 240, 900]);
  yield;
  water(w);
  yield;

  // How far each row has unrolled, and how it sways.
  const open = new Float32Array(rows),
    speed = new Float32Array(rows),
    goal = new Float32Array(rows),
    nudge = new Float32Array(rows),
    lag = Float32Array.from({ length: rows }, () => rng()),
    lean = new Float32Array(rows),
    bias = new Float32Array(rows);
  // A choir unrolls one after another round the coil, the smallest first. front
  // counts them. So no head swings through one that is still rolled up beside it.
  const front = [0, 0];

  const child = (row, k) => perch(data, row * cols * 4, k);
  const row = (generation, k) => soloists + (generation & 1) * choir + (k % choir);

  // The line of descent that the visit follows. Each one is a child of the one
  // before; it has a row to itself as long as it matters.
  const line = [];
  let hand = v[3] > 0 ? 1 : -1;
  const descend = (k) => {
    const generation = line.length ? line.at(-1).generation + 1 : 0,
      slot = generation % soloists;
    if (line.length) {
      const from = row(generation, k);
      open[slot] = open[from];
      speed[slot] = 0;
      lag[slot] = lag[from];
      lean[slot] = lean[from];
      bias[slot] = 0;
      data.copyWithin(slot * cols * 4, from * cols * 4, (from + 1) * cols * 4);
      data.copyWithin(
        ((rows + 1) * cols + slot) * 4,
        ((rows + 1) * cols + from) * 4,
        ((rows + 1) * cols + from + 1) * 4,
      );
    }
    goal[slot] = 1;
    line.push({ generation, k, row: slot, place: null });
    // Their snouts point past the back of the giant below, or well across it, and
    // do not end on its edge.
    if (k)
      for (let c = 0; c < choir; c++)
        bias[row(generation + 1, c)] = aside[k][c] || aside[k - 1][c] || aside[k + 1][c];
    return line.at(-1);
  };
  const settle = (one) => {
    // Poses change, and with them the places of all who sit on them.
    let at = { mx: 1, my: 0, tx: 0, ty: 0, flip: hand };
    for (let i = 0; i < line.length; i++) {
      if (i) at = compose(at, child(line[i - 1].row, line[i].k));
      line[i].place = at;
      if (line[i] === one) break;
    }
    return one.place;
  };

  // What the camera may look at. Screen units: 1 is half the height.
  const frames = {
    whole: { x: -0.09, y: 0.5, scale: 1.52 },
    coil: { x: 0, y: 0, scale: 4.3 },
    birth: { x: -0.02, y: 0.44, scale: 1.12 },
  };
  let fit = 1;
  const frameOf = ({ one, view, tilt }) => {
    const place = one.place;
    let { x, y, scale } = frames[view];
    if (view === 'coil') {
      const i = (one.row * cols + cols - 1) * 4;
      x = data[i];
      y = data[i + 1];
    }
    const [cx, cy] = apply(place, x, y),
      [ux, uy] = apply(place, x, y + 1);
    const size = Math.hypot(place.mx, place.my),
      a = TAU / 4 - Math.atan2(uy - cy, ux - cx) + tilt,
      k = (scale * fit) / size;
    const mx = k * Math.cos(a),
      my = k * Math.sin(a);
    return { mx, my, tx: -(mx * cx - my * cy), ty: -(mx * cy + my * cx), flip: 1 };
  };
  // From one view to another along the spiral that both have in common.
  const between = (a, b, k) => {
    const d = a.mx * a.mx + a.my * a.my;
    const rx = (b.mx * a.mx + b.my * a.my) / d,
      ry = (b.my * a.mx - b.mx * a.my) / d;
    const tx = b.tx - (rx * a.tx - ry * a.ty),
      ty = b.ty - (rx * a.ty + ry * a.tx);
    const l = Math.log(Math.hypot(rx, ry)),
      turn = Math.atan2(ry, rx);
    const grow = Math.exp(k * l),
      mx = grow * Math.cos(k * turn),
      my = grow * Math.sin(k * turn);
    const ex = 1 - rx,
      ey = -ry,
      e = ex * ex + ey * ey;
    let px, py;
    if (e < 1e-3) {
      px = tx * k;
      py = ty * k;
    } else {
      const fx = (tx * ex + ty * ey) / e,
        fy = (ty * ex - tx * ey) / e;
      px = fx - (mx * fx - my * fy);
      py = fy - (mx * fy + my * fx);
    }
    return {
      mx: mx * a.mx - my * a.my,
      my: mx * a.my + my * a.mx,
      tx: mx * a.tx - my * a.ty + px,
      ty: mx * a.ty + my * a.tx + py,
      flip: 1,
    };
  };

  // Which of the little ones to visit: one that stands, near the outside.
  const choose = (one) => {
    let best = 6,
      most = -9;
    for (let k = first; k < beyond; k++) {
      const [x, y] = [child(one.row, k).mx, child(one.row, k).my];
      const upright = -x / Math.hypot(x, y);
      const score = upright - 0.05 * k + 0.9 * rng();
      if (score > most) {
        most = score;
        best = k;
      }
    }
    return best;
  };
  for (let r = 0; r < rows; r++) pose(data, r * cols * 4, { open: 1 });
  for (let i = 0; i < 3; i++) {
    const last = line.at(-1);
    descend(last ? choose(last) : 0);
  }
  open.fill(1, 0, soloists);
  goal.fill(1);
  const steep = 0.5;
  let from = { one: line[2], view: 'coil', tilt: steep },
    to = from,
    going = 1,
    lasts = 1,
    held = 0,
    acts = 0,
    quiet = 0,
    drift = 0,
    before = 0,
    birth = 0,
    bearer = null,
    borne = 0, // how long since the first of the brood
    last = 1e9, // and when the pouch closed
    since = 2;
  const slant = () => 0.16 * (rng() - 0.5);
  const shut = (generation) => {
    front[generation & 1] = 0;
  };
  // At first all are rolled up: nothing but curls.
  shut(line[2].generation + 1);
  open.fill(0, soloists);

  const go = (one, view, seconds) => {
    from = to;
    to = { one, view, tilt: slant() };
    going = 0;
    lasts = seconds * (still ? 1.7 : 1);
    held = 0;
    acts++;
    since++;
  };
  // Curls, then whose curls they were, then down to one of them, and so on.
  const next = () => {
    const here = to.one;
    if (to.view === 'coil') {
      const i = line.indexOf(here);
      const far = !still && acts > 3 && i > 0 && rng() < 0.4;
      go(far ? line[i - 1] : here, 'whole', far ? 6.5 : 4.2);
    } else {
      const i = line.indexOf(here);
      line.length = i + 1;
      const one = descend(choose(here));
      settle(one);
      // It only bows: rolled up it would lie in the way of the snout beside it.
      goal[one.row] = 0.8;
      go(one, 'coil', 6.5);
      shut(one.generation + 1);
    }
  };

  let beatAge = 9;
  w.simulations.push((dt, air) => {
    const beat = air.justBeat && beatAge > 0.28;
    beatAge = beat ? 0 : beatAge + dt;
    const { response, drive } = w.meter;
    before = going;
    going = Math.min(1, going + dt / lasts);
    if (going >= 1) held += dt;
    quiet += dt;
    drift += dt;
    const { x: shown, y: age } = omen.value;
    const rare = shown > 0 && (birth === 1 || (since > 2 && age < 0.3));
    // The one it falls towards wakes as it fills the picture.
    if (to.one && going > 0.5) goal[to.one.row] = 1;
    // A few unroll with every beat, once the coil is in sight.
    for (let g = 0; g < 2; g++) {
      const mine = ((to.one.generation + 1) & 1) === g;
      if (mine && to.view === 'coil' && going < 0.62) continue;
      // His neighbours roll up while he bears, and leave the water to the young.
      if (!mine && birth && borne - last < 2.5)
        front[g] = Math.max(0, Math.min(front[g], choir + 1) - 9 * dt);
      else front[g] += dt * (mine ? 0.55 + 0.9 * drive : 8);
      if (mine && beat) front[g] += 0.7;
      for (let k = 0; k < choir; k++) goal[soloists + g * choir + k] = front[g] > choir - 0.4 - k ? 1 : 0;
    }
    for (let r = 0; r < rows; r++) {
      const k = r < soloists ? 0 : (r - soloists) % choir;
      // A bow runs round the coil on the beat.
      const wave =
        beat && r >= soloists
          ? 0.9 * Math.max(0, Math.cos(TAU * (k / choir - 0.13 * acts - 0.21 * Math.floor(drift * 1.7)))) ** 3
          : 0;
      nudge[r] = nudge[r] * Math.exp(-3.1 * dt) + wave * 0.17 + (beat && r < soloists ? 0.05 : 0);
      const pull = goal[r] > 0.5 ? 13 : 7;
      speed[r] += dt * (pull * (goal[r] * (1 - nudge[r]) - open[r]) - 4.6 * speed[r]);
      lean[r] += (bias[r] - lean[r]) * -Math.expm1(-1.5 * dt);
      open[r] = clamp(open[r] + dt * speed[r], 0, 1.03);
    }
    if (birth) borne += dt;
    // Those already out swim until the last is past the edge of the picture.
    if (birth === 2 && pace * (borne - last) > 3.4) birth = 0;
    if (rare || birth === 1) {
      if (!birth && to.view !== 'birth') {
        go(to.one, 'birth', 2.4);
        front[(to.one.generation + 1) & 1] = 99;
        birth = 1;
        bearer = to.one;
        borne = age;
        last = 1e9;
        since = 0;
      }
      if (birth === 1 && !rare) {
        birth = 2;
        last = borne;
        go(to.one, 'whole', 3);
        held = 2;
      }
      return;
    }
    // A strong note calls the next act early.
    const patience = to.view === 'coil' ? 9 : 4.6;
    if (held > patience + 2.5 || (held > patience && (response.punch[0] > 0.55 || beat))) next();
  });

  const stir = (t) => {
    const { pose: now } = w.movement;
    for (let r = 0; r < rows; r++) {
      const a = lag[r] * TAU,
        solo = r < soloists;
      const live = still ? 0.4 : 1;
      pose(data, r * cols * 4, {
        open: clamp(open[r], 0, 1.03),
        sway:
          live * ((solo ? 0.07 : 0.13) * Math.sin(1.1 * t + a) + 0.06 * now[4 + (r % 8)] + 0.5 * nudge[r]) + lean[r],
        grip: live * 0.1 * Math.sin(0.7 * t + 2 * a),
      });
      const o = smooth(0, 1, open[r]);
      data.set(
        [mix(0.3, 1, o), mix(1.2, 0.2, o) + live * (0.09 * Math.sin(0.8 * t + 3 * a) + 0.5 * nudge[r]), 0, 0],
        ((rows + 1) * cols + r) * 4,
      );
    }
  };

  // Everybody in sight, largest first.
  const H = 6 * Math.tan((41 * TAU) / 720);
  let wide = 16 / 9,
    tall = 1080;
  // far: 0 for the family in front, up to 1 for those deep in the water, that
  // come out of the murk and go back into it.
  const visit = (place, generation, r, name, depth, except, glow, belly, z, far = 0) => {
    const scale = Math.hypot(place.mx, place.my);
    const px = scale * tall * 0.5;
    if (px < 9 || depth > 6) return;
    const [cx, cy] = apply(place, 0, 0.45);
    if (Math.abs(cx) > wide + 0.95 * scale || Math.abs(cy) > 1 + 0.95 * scale) return;
    const angle = Math.atan2(place.my, place.mx);
    const size = scale * smooth(9, 24, px);
    const level = levels[px > 1300 ? (far ? 1 : 0) : px > (far ? 420 : 210) ? 1 : px > 46 ? 2 : 3];
    // What stands further back is drawn as much larger as the lens makes it
    // smaller. So all keep the places they have on the flat fractal, where no two
    // of them touch.
    const lens = (H * (6 - z)) / 6;
    level.add(
      lens * place.tx,
      lens * place.ty,
      lens * size,
      place.flip > 0 ? angle : angle + TAU / 2,
      r,
      place.flip,
      z,
      generation,
      glow,
      belly,
      (name * 0.61803) % 1,
      Math.max(
        far && 2 - (far > 0.99 ? 1.24 : 1.24 * far),
        0.62 * smooth(80, 12, px),
        0.84 * smooth(700, 2200, px) * (1 - glow),
        0.72 * smooth(150, 480, px) * (1 - glow),
      ),
    );
    if (px < 26) return;
    for (let k = 0; k < seats.length; k++) {
      if (k === except || (far && k < except)) continue;
      visit(
        compose(place, child(r, k)),
        generation + 1,
        row(generation + 1, k),
        name * 7 + k + 1,
        depth + 1,
        -1,
        0,
        0,
        z,
        far,
      );
    }
  };

  // The father bears them. They leave his pouch in two files, rise behind him and
  // swim out along the very spiral that he sits on. It lies aslant in the water:
  // its far side runs low and small over the backs of those who hold on, its near
  // side comes up over his head, and past us.
  const files = 270,
    rate = 0.043,
    pace = 0.5 * (still ? 0.8 : 1),
    twist = TAU / Math.log(1 / shrink),
    aslant = 1.15,
    near = 1.15;
  const brood = (one, eye) => {
    const at = compose(eye, one.place),
      grown = Math.hypot(at.mx, at.my);
    const point = (bone, back) => {
      const i = (one.row * cols + bone) * 4;
      return apply(at, data[i] - back, data[i + 1]);
    };
    const [px, py] = point(42, 0.05),
      [mx, my] = point(22, 0);
    const whirl = (r, a) => {
      const y = r * Math.sin(a),
        k = near / Math.max(0.08, near - y * Math.sin(aslant));
      return [mx + 1.15 * grown * r * Math.cos(a) * k, my + grown * (0.21 + y * Math.cos(aslant) * k), k];
    };
    for (let j = 0; j < files; j++) {
      const t = borne - 1.1 - rate * j;
      if (t <= 0 || 1.1 + rate * j > last) break;
      const r = 0.17 * Math.exp(pace * t),
        out = smooth(0, 1.3, t);
      if (r > 3) continue;
      const a = at.flip * twist * pace * t + (j & 1) * Math.PI + 0.12 * t;
      const [x, y, k] = whirl(r, a),
        [x2, y2] = whirl(1.04 * r, a);
      const size = grown * (0.042 + 0.138 * r) * Math.min(k, 2.6) * mix(0.8, 1, smooth(0.4, 0.9, k)) * smooth(0, 0.35, t);
      if (y - size > 1.1 || Math.abs(x) - size > wide + 0.1) continue;
      // Behind him, his neighbours and the giant.
      const z = -1.35 * H * smooth(0, 0.7, t),
        lens = (H * (6 - z)) / 6;
      levels[size > 0.4 ? 1 : size > 0.09 ? 2 : 3].add(
        lens * mix(px, x, out),
        lens * mix(py, y, out),
        lens * size,
        Math.atan2(y2 - y, x2 - x) - TAU / 4 + 0.16 * Math.sin(2.1 * t + j),
        soloists + ((one.generation + 1) & 1) * choir + ((j * 5) % choir),
        at.flip,
        z,
        one.generation + 1 + (j & 1),
        0.7,
        0,
        (j * 0.61803) % 1,
        mix(0.1, 0.66, smooth(1.1, 0.5, k)),
      );
    }
  };

  // Another family, deep in the water on the side that he looks to. It shows when
  // a coil fills the picture, and holds on to a giant of its own.
  // Where the two giants have the heart of their coil, how large they are, which way
  // up, and which of their little ones can be seen beside the one in front.
  const kin = [
    { x: -0.353, y: -0.373, size: 1.57, turn: 0.09, least: 4, z: -2.6, row: 1, first: true },
    { x: -0.295, y: 0.2, size: 0.36, turn: 2.6, least: 0, z: -3.6, row: 0 },
  ];
  const distant = ({ one, tilt }) => {
    const at = compose(eye, one.place),
      far = smooth(2.9, 3.9, Math.hypot(at.mx, at.my) / fit);
    if (far <= 0) return;
    const [x, y] = coilOf(one);
    for (const [i, f] of kin.entries()) {
      // Later on, the ones next to him stand there.
      if (!!f.first !== (tilt === steep)) continue;
      const shown = f.first ? far * smooth(7.5, 5, held) : far;
      if (shown <= 0) continue;
      const r = row(one.generation + f.row, 0),
        end = (r * cols + cols - 1) * 4;
      const [mx, my] = [f.size * Math.cos(f.turn), f.size * Math.sin(f.turn)],
        giant = { mx, my, tx: 0, ty: 0, flip: -1 };
      const [hx, hy] = apply(giant, data[end], data[end + 1]);
      giant.tx = x + f.x - hx;
      giant.ty = y + f.y - hy;
      visit(compose(at, giant), one.generation + f.row, r, 29 + i, 4, f.least - 0.5, 0, 0, f.z * H, shown);
    }
  };

  let eye;
  w.updates.push((_, fraction) => {
    const t = w.time,
      aspect = w.camera.aspect;
    fit = Math.min(1, aspect / 1.2);
    wide = aspect;
    stir(t);
    texture.needsUpdate = true;
    settle(line.at(-1));
    const k = mix(Math.min(before, going), going, fraction);
    const ease = k * k * k * (k * (6 * k - 15) + 10);
    const a = frameOf(from),
      b = frameOf(to);
    eye = ease >= 1 ? b : ease <= 0 ? a : between(a, b, ease);
    // It never quite stands still.
    const live = still ? 0.3 : 1,
      push = 1 + live * (0.03 * Math.sin(0.21 * t) + 0.02 * u.mass.value[0]),
      roll = live * (0.07 * Math.sin(0.13 * t + v[7]) + 0.03 * w.movement.pose[4]);
    eye = compose(
      {
        mx: push * Math.cos(roll),
        my: push * Math.sin(roll),
        tx: 0.03 * live * Math.sin(0.17 * t),
        ty: 0.02 * live * Math.cos(0.23 * t),
        flip: 1,
      },
      eye,
    );
    for (const level of levels) level.clear();
    const swell = birth
      ? smooth(0, 1, borne / 1.2) *
        (1 - 0.8 * smooth(4, 9, borne)) *
        (1 - smooth(last, last + 2, borne)) *
        (1 + 0.12 * Math.sin(9 * t))
      : 0;
    // The one in the picture sits on this side of the branch that it holds.
    let z = 0;
    for (const [i, one] of line.entries()) {
      const size = 0.5 * tall * Math.hypot(eye.mx, eye.my) * Math.hypot(one.place.mx, one.place.my);
      if (i) z += (0.75 * H * smooth(90, 700, size) * size) / tall;
      one.z = z;
    }
    const level = mix(from.one.z, to.one.z, ease);
    line.forEach((one, i) => {
      const lit = (one === to.one ? ease : 0) + (one === from.one ? 1 - ease : 0);
      visit(
        compose(eye, one.place),
        one.generation,
        one.row,
        one.generation * 3 + 1,
        0,
        line[i + 1]?.k ?? -1,
        lit,
        one === bearer ? 0.85 * swell : 0,
        one.z - level,
      );
    });
    if (birth) brood(bearer, eye);
    for (const look of new Set([from, to])) if (look.view === 'coil') distant(look);
    for (const level of levels) level.send();
    // Let go of ancestors that are out of reach.
    if (line.length > soloists) {
      if (from.one === line.shift()) from = to;
      hand = line[0].place.flip;
    }
    const heart = apply(compose(b, to.one.place), ...coilOf(to.one));
    focus.value.set(H * heart[0], H * heart[1], 0, 0);
    w.view(
      [0.34 * live * Math.sin(0.19 * t) + 0.2 * v[4], 0.22 * live * Math.cos(0.16 * t), 6],
      [0, 0, 0],
      41,
      0,
    );
  });
  const coilOf = (one) => {
    const i = (one.row * cols + cols - 1) * 4;
    return [data[i], data[i + 1]];
  };
  // The coil of the tail.
  w.hero = () => {
    if (!eye || going < 1) return null;
    const place = compose(eye, to.one.place),
      [x, y] = apply(place, ...coilOf(to.one)),
      size = Math.hypot(place.mx, place.my);
    return onGlass(w, x, y, 0.19 * size, Math.atan2(place.my, place.mx));
  };
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
  return w;
});

// Deep water with the light coming down in shafts.
function water(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform vec3 sea[3];
    uniform vec4 focus;
    vec3 sky(vec3 ray,vec2 xy){
      vec4 slow=first_(xy*1.3+.06*swift);
      float up=.5+.5*xy.y+.07*slow.x;
      vec3 c=mix(sea[0]*.4,sea[1]*.5,smoothstep(.05,1.15,up)*smoothstep(-.4,1.2,up));
      vec2 d=xy-vec2(-.7,2.1);
      float a=atan(d.x,-d.y),deep=smoothstep(-1.,1.15,xy.y);
      c+=sea[2]*.2*bell(length((xy-vec2(-.55,1.25))*vec2(.6,.95)))*(1.+.4*lightLevel.x);
      float rays=noise(vec2(a*9.+.13*swift,.6+.05*swift))*noise(vec2(a*23.-.09*swift,3.))*(.6+.8*noise(vec2(a*61.+.07*swift,9.)));
      c+=sea[2]*.62*rays*deep*deep*(.7+.5*lightLevel.y);
      // Far away in the blue there are more spirals.
      vec2 q=xy-focus.xy*.446;
      float r=max(.02,length(q)),arm=.5+.5*cos(2.*atan(q.y,q.x)+13.7*log(r)*.5+.12*swift);
      c+=sea[1]*.3*arm*arm*smoothstep(.1,.5,r)*(.6+.4*slow.y);
      return c*(1.-.28*dot(xy*vec2(.5,.75),xy*vec2(.5,.75)))+.004*(hash21(floor(xy*1135.))-.5);
    }
  `.replace('first_(', 'fieldAt(neuralA,field1,16,'),
  );
}
