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
import { apply, cols, compose, perch, pose, seats, shrink } from './seahorse.js';
import { herd, measures } from './seahorse-mesh.js';

// Rows of the pose texture: the few that have a part of their own, then two
// choirs of fourteen that sit side by side on a coil, one for each generation.
const soloists = 4,
  choir = 14,
  rows = soloists + 2 * choir;
const fall = 6;

const waters = [
  // back, breast and gilding of one generation, then of the next, then the sea
  [0xb8481c, 0xf5a95c, 0xffe3a0, 0x12706f, 0x6fd0b4, 0xe8fff0, 0x031420, 0x0c4a5c, 0x58c3cf],
  [0xa8324a, 0xf08a78, 0xffdf9e, 0x2b4f9c, 0x7fb0ee, 0xf0f6ff, 0x050d24, 0x173a78, 0x6aa8e8],
  [0xb06a12, 0xf2bd5e, 0xfff2c4, 0x5a3a96, 0xb48ce8, 0xfff0ff, 0x0c0a26, 0x3a2b74, 0x9c8ae6],
  [0x9c3c6e, 0xf08fae, 0xffe9c0, 0x11705a, 0x84d6a4, 0xf6ffdc, 0x03161a, 0x0b4d4a, 0x63cfae],
];

export const julia = gradual(function* (models, seed) {
  const w = studio(models, seed, 'julia', { bloom: 0.11, exposure: 0.98 });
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

  const data = new Float32Array(cols * (rows + 2) * 4);
  measures(data, rows);
  yield;
  const texture = new T.DataTexture(data, cols, rows + 2, T.RGBAFormat, T.FloatType);
  const focus = uniform(new T.Vector4(0, 0, 1, 0));
  const own = { coat: uniform(inks.slice(0, 6).map(vivid)), sea: uniform(inks.slice(6).map(vivid)), focus };
  const levels = herd(w, rows, texture, own, [24, 56, 240, 900]);
  yield;
  water(w);
  yield;

  // How far each row has unrolled, and how it sways.
  const open = new Float32Array(rows),
    speed = new Float32Array(rows),
    goal = new Float32Array(rows),
    nudge = new Float32Array(rows),
    lag = Float32Array.from({ length: rows }, () => rng());
  // A choir unrolls one after another round the coil. front counts them.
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
      data.copyWithin(slot * cols * 4, from * cols * 4, (from + 1) * cols * 4);
      data.copyWithin(
        ((rows + 1) * cols + slot) * 4,
        ((rows + 1) * cols + from) * 4,
        ((rows + 1) * cols + from + 1) * 4,
      );
    }
    goal[slot] = 1;
    line.push({ generation, k, row: slot, place: null });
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
    for (let k = 2; k < 10; k++) {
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
  let from = { one: line[2], view: 'coil', tilt: 0.5 },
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
  const lean = () => 0.16 * (rng() - 0.5);
  const shut = (generation) => {
    front[generation & 1] = 0;
  };
  // At first all are rolled up: nothing but curls.
  shut(line[2].generation + 1);
  open.fill(0, soloists);

  const go = (one, view, seconds) => {
    from = to;
    to = { one, view, tilt: lean() };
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
      open[one.row] = Math.min(open[one.row], 0.96);
      goal[one.row] = 0;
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
      front[g] += dt * (mine ? 0.55 + 0.9 * drive : 8);
      if (mine && beat) front[g] += 0.7;
      for (let k = 0; k < choir; k++) goal[soloists + g * choir + k] = front[g] > k + 0.6 ? 1 : 0;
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
      open[r] = clamp(open[r] + dt * speed[r], 0, 1.03);
    }
    if (birth) borne += dt;
    // Those already out swim until the last is past the edge of the picture.
    if (birth === 2 && 0.52 * (still ? 0.8 : 1) * (borne - last) > Math.log(60)) birth = 0;
    if (rare || birth === 1) {
      if (!birth && to.view !== 'birth') {
        go(to.one, 'birth', 2.4);
        front[0] = front[1] = 99;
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
          live * ((solo ? 0.07 : 0.13) * Math.sin(1.1 * t + a) + 0.06 * now[4 + (r % 8)] + 0.5 * nudge[r]),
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
  const visit = (place, generation, r, name, depth, except, glow, belly, z) => {
    const scale = Math.hypot(place.mx, place.my);
    const px = scale * tall * 0.5;
    if (px < 5 || depth > 6) return;
    const [cx, cy] = apply(place, 0, 0.45);
    if (Math.abs(cx) > wide + 0.95 * scale || Math.abs(cy) > 1 + 0.95 * scale) return;
    const angle = Math.atan2(place.my, place.mx);
    const size = scale * smooth(4.5, 11, px);
    const level = levels[px > 1300 ? 0 : px > 210 ? 1 : px > 46 ? 2 : 3];
    level.add(
      H * place.tx,
      H * place.ty,
      H * size,
      place.flip > 0 ? angle : angle + TAU / 2,
      r,
      place.flip,
      z,
      generation,
      glow,
      belly,
      (name * 0.61803) % 1,
      Math.max(
        0.45 * smooth(70, 8, px),
        0.92 * smooth(700, 2200, px) * (1 - glow),
        0.62 * smooth(150, 480, px) * (1 - glow),
      ),
    );
    if (px < 26) return;
    for (let k = 0; k < seats.length; k++) {
      if (k === except) continue;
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
      );
    }
  };

  // The father bears them. They come out of his pouch in two long files, and
  // swim out along the very spiral that he sits on.
  const files = 420,
    twist = TAU / Math.log(1 / shrink);
  const brood = (one, eye) => {
    const age = borne;
    const at = compose(eye, one.place);
    const i = (one.row * cols + 42) * 4;
    const [px, py] = apply(at, data[i] - 0.05, data[i + 1]);
    for (let j = 0; j < files; j++) {
      const t = age - 1.1 - 0.031 * j;
      if (t <= 0 || 1.1 + 0.031 * j > last) break;
      const r = 0.05 * Math.exp(0.52 * t * (still ? 0.8 : 1));
      if (r > 3) continue;
      const out = smooth(0.05, 0.5, r),
        a = at.flip * twist * Math.log(r) + (j & 1) * Math.PI + 0.12 * t;
      const c = Math.cos(a),
        s = Math.sin(a),
        size = 0.215 * r ** 0.92 * smooth(0, 0.7, t);
      levels[size > 0.4 ? 1 : size > 0.09 ? 2 : 3].add(
        H * (px * (1 - out) + 1.12 * r * c),
        H * (py * (1 - 0.7 * out) + 0.92 * r * s),
        H * size,
        a - TAU / 4 + 0.18 * Math.sin(2.1 * t + j),
        soloists + ((j * 5) % (2 * choir)),
        at.flip,
        H * (0.3 + 0.25 * r),
        one.generation + 1 + (j & 1),
        0.7,
        0,
        (j * 0.61803) % 1,
        0,
      );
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
      if (i) z += (2.5 * H * smooth(90, 700, size) * size) / tall;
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
      vec3 c=mix(sea[0]*.55,sea[1]*.62,smoothstep(-.15,1.05,up));
      c+=sea[2]*.16*bell(length((xy-vec2(-.55,1.25))*vec2(.55,.8)))*(1.+.4*lightLevel.x);
      vec2 d=xy-vec2(-.7,2.1);
      float a=atan(d.x,-d.y);
      float rays=noise(vec2(a*9.+.13*swift,.6+.05*swift))*noise(vec2(a*23.-.09*swift,3.));
      c+=sea[2]*.42*rays*smoothstep(-1.1,1.2,xy.y)*(.7+.5*lightLevel.y);
      // Far away in the blue there are more spirals.
      vec2 q=xy-focus.xy*.446;
      float r=max(.02,length(q)),arm=.5+.5*cos(2.*atan(q.y,q.x)+13.7*log(r)*.5+.12*swift);
      c+=sea[1]*.16*arm*arm*smoothstep(.1,.5,r)*(.6+.4*slow.y);
      return c*(1.-.28*dot(xy*vec2(.5,.75),xy*vec2(.5,.75)))+.004*(hash21(floor(xy*1135.))-.5);
    }
  `.replace('first_(', 'fieldAt(neuralA,field1,16,'),
  );
}
