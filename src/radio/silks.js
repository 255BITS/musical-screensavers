// One ribbon. It is tied round a present; its end flies on and winds a butterfly, and as that
// takes shape the present runs out of silk. So a dancer comes of it, and a horse for her, and
// each has a place of its own in one long panorama. There is only ever one ribbon, there is
// air between its turns, and nobody inside. And whose is it? A cat sits there, and what she
// pats at is the end of her own tail. Once in a while the horse has wings.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { loom } from './encounters.js';
import { figures, moves, orders } from './silks-cast.js';
import { piece, ribbonFragment, ribbonVertex, row } from './silks-glsl.js';
import { act, apart, flight, hurried, leads, leave, reach, swell, thin } from './silks-path.js';
import { Scenery, scenes, skyGLSL } from './silks-set.js';
import { backdrop, scatter, studio } from './stage.js';

const { ceil, cos, expm1, floor, max, sin } = Math;
// Three rows for each thousand steps: the middle, the half width, the dye.
function skein(path, wide) {
  const rows = ceil(path.size / wide),
    data = new Float32Array(wide * rows * 3 * 4);
  for (let i = 0; i < path.size; i++) {
    const o = 4 * ((i % wide) + 3 * wide * floor(i / wide)),
      [loose, joint, wound, held, cup] = path.kind[i];
    data.set(path.at[i], o);
    data[o + 3] = loose;
    data.set(path.wide[i], o + 4 * wide);
    data[o + 4 * wide + 3] = joint + cup;
    data.set([...path.dye[i], wound, held], o + 8 * wide);
  }
  const map = new T.DataTexture(data, wide, rows * 3, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  return map;
}

export const silks = gradual(function* (models, seed) {
  const w = studio(models, seed, 'silks', { bloom: 0.1, exposure: 0.98 });
  const { design, rng, uniforms: u } = w;
  w.palette(
    [0x0fa9b8, 0xe2304c, 0xffb03a],
    [0xf08a1c, 0xd81e58, 0x3a56e0],
    [0x1a86d8, 0x7a3fe0, 0xff4f74],
    [0xe8347f, 0x5b22dd, 0x18bcae],
  );
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    live = still ? 0.3 : 1;
  const { fold, wind } = loom(design),
    order = orders[fold],
    scenery = new Scenery(design[3], rng);
  const cast = {};
  for (const name in figures) {
    cast[name] = yield* figures[name]();
    yield;
    cast[name].map = skein(cast[name].path, row);
    yield;
  }

  Object.assign(u, {
    ...scenery.uniforms,
    flown: uniform(0),
    foot: uniform(new T.Vector4(0, 0, 2, 0)),
  });
  backdrop(w, skyGLSL);
  // Two stretches of the ribbon: at the figure it winds, and at the one it leaves.
  const strip = new T.PlaneGeometry(1, 1, piece, 4);
  const stretch = () => {
    const own = {
      skein: uniform(cast.dancer.map),
      lead: uniform(skein(flight(null, cast.dancer), leads)),
      span: uniform(new T.Vector4(0, 0, 1, 0)),
      loose_: uniform(new T.Vector2()),
      cut: uniform(new T.Vector2(1, 1)),
      place: uniform(0),
      before: uniform(new T.Matrix4()),
      pose: uniform(new T.Matrix4()),
      joints: uniform(Array.from({ length: 6 }, () => new T.Matrix4())),
      lantern: uniform(new T.Vector4(0, 2, 0, 0)),
      broad: uniform(new T.Vector3(2, -1, 1)),
      face: uniform(new T.Vector4()),
      gaze: uniform(new T.Vector4(1, 0, 1, 0)),
      puss: uniform(0),
      // How much of the ribbon has gone before.
      wound_: uniform(0),
    };
    const g = new T.InstancedBufferGeometry();
    g.index = strip.index;
    for (const key in strip.attributes) g.setAttribute(key, strip.attributes[key]);
    for (const flip of [-1, 1])
      w.scene.add(
        noCull(
          g,
          shader({ ...u, ...own, flip: uniform(flip) }, ribbonVertex, ribbonFragment, {
            side: T.DoubleSide,
            forceSinglePass: true,
            transparent: true,
            depthWrite: true,
          }),
          flip > 0 ? 3 : 1,
        ),
      );
    return { own, g, name: null, age: 0 };
  };
  let now = stretch(),
    last = stretch();
  yield;

  let turn = 0,
    age = 0,
    was = 0,
    bed = 0,
    beat = 0,
    lit = 0,
    spin = 0,
    spun = 0;
  const omen = omens(w, {
    rest: 75,
    first: 32,
    rise: 1.2,
    hold: act.late,
    fall: 2,
    ready: () => w.musicActivity > 0.5 && age > act.early - 1.5,
  });
  const eye = new T.Vector3(-3, 2, 12),
    look = new T.Vector3(-3, 2.4, 0),
    stand = { x: 0, y: 2.4, r: 2.7 },
    // How we see it; no two figures alike.
    view = scenes[order[0]].view.slice(),
    seen = view.slice(),
    left = { y: 2.4, r: 2.7 };
  let panned = 1,
    count = 0;
  const next = (name) => {
    [now, last] = [last, now];
    const from = last.name && cast[last.name],
      to = cast[name],
      { own } = now;
    now.name = name;
    own.skein.value = to.map;
    own.lead.value.dispose();
    own.lead.value = skein(flight(from, to), leads);
    own.span.value.z = leads + to.path.size;
    own.broad.value.z = to.path.size;
    if (to.face) {
      own.face.value.set(...to.face.at, to.face.size);
      const { turn, tip = 0 } = to.face;
      own.gaze.value.set(cos(turn), sin(turn), cos(tip), sin(tip));
      own.puss.value = to.face.cat ? 1 : 0;
    } else own.face.value.w = 0;
    own.wound_.value = from ? (last.own.wound_.value + last.own.span.value.z - 1) % 1e5 : 0;
    // The last figure is now one stand to the left, and so are we.
    for (const v of [eye, look, stand]) v.x -= from ? apart : 0;
    left.y = stand.y;
    left.r = stand.r;
    seen.splice(0, 4, ...view);
    if (from) {
      panned = 0;
      count++;
    }
    age = was = spin = spun = 0;
  };
  next(order[0]);
  // The present is there when we come.
  age = was = act.early - 3.2;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response,
      hit = clamp(0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1]),
      peak = hit - bed;
    bed += (hit - bed) * -expm1(-dt * 1.3);
    beat += (max(0, peak) * 1.6 - beat) * -expm1(-dt * 7);
    lit += (0.5 + 0.8 * punch[0] + 0.3 * punch[1] - lit) * -expm1(-dt * 9);
    was = age;
    spun = spin;
    const rate = (still ? 0.63 : 1) * (0.25 + 0.75 * w.musicActivity),
      step = dt * rate;
    age += step;
    // She waits for a note, and turns once.
    if (now.name === 'dancer' && age > 7.4 && spin < 1 && (spin > 0 || peak > 0.12 || age > 8.6))
      spin = clamp(spin + step / 1.7);
    if (age < act.early || (age < act.late && peak < 0.2)) return;
    const rare = omen.value.y >= 0 && now.name !== 'pegasus';
    // Not two horses in a row.
    if ((rare || now.name === 'pegasus') && order[(turn + 1) % order.length] === 'horse') turn++;
    next(rare ? 'pegasus' : order[++turn % order.length]);
  });

  let before = -1;
  const show = (one, [from, till], [tail, head], place, t, turned, age_) => {
    const { own, g } = one,
      figure = cast[one.name],
      { pose, joints } = moves(one.name, figure, t, { live, beat, spin: turned });
    own.pose.value.copy(pose);
    own.joints.value.forEach((m, i) => m.copy(joints[i]));
    own.cut.value.set(one === now && last.name && from <= 0 ? 0 : 1, one === now ? 1 : 0);
    own.span.value.x = from;
    own.span.value.y = till;
    own.loose_.value.set(tail, head);
    own.place.value = place;
    const heart = new T.Vector3(0, figure.high, 0).applyMatrix4(pose);
    own.lantern.value.set(
      heart.x + place,
      heart.y,
      heart.z,
      lit * smooth(0, 0.6, (till - leads) / figure.path.size),
    );
    own.broad.value.x = one === now ? swell(age_) : 2;
    own.broad.value.y = one === now ? -1 : thin(age_);
    g.instanceCount = max(0, ceil(till / piece) - floor(from / piece));
    return heart;
  };
  w.updates.push((t, fraction) => {
    const T_ = mix(was, age, fraction),
      ease_ = (k) => k * k * (3 - 2 * k),
      figure = cast[now.name],
      size = figure.path.size;
    const [lo, far_] = reach(T_, size),
      hi = far_ < leads ? far_ : leads + hurried(far_ - leads, figure);
    const heart = show(
      now,
      [lo, hi],
      [smooth(6.2, 6.8, T_) * (1 - smooth(8, 8.8, T_)), 1 - smooth(act.drawn - 0.5, act.drawn, T_)],
      0,
      max(0, T_ - act.wound + 0.6),
      ease_(mix(spun, spin, fraction)),
      T_,
    );
    if (last.name) {
      const old = cast[last.name],
        from = leads + hurried(leave(T_, old.path.size) - leads, old);
      const hearts = leads + old.path.size;
      show(last, [from, hearts - 1], [smooth(0.4, 1, T_), 0], -apart, last.age + T_, 0, T_);
      now.own.before.value.copy(last.own.pose.value);
      if (from >= hearts - 1) last.g.instanceCount = 0;
    } else last.g.instanceCount = 0;
    now.age = max(0, T_ - act.wound + 0.6);

    const v = w.movement.pose,
      // The camera goes with the end of the ribbon, and halfway it stands back and waits: we
      // see the one figure run out as the other fills.
      there = 0.5 * smooth(0, 1.95, T_) + 0.5 * smooth(5.1, 7.5, T_),
      flat = w.camera.aspect < 1,
      both = last.name ? smooth(0, 1.55, T_) * (1 - smooth(5.6, 7.9, T_)) : 0;
    stand.x = mix(last.name ? -apart : -2, heart.x, there);
    stand.y = mix(mix(left.y, heart.y, there), 2.7, both);
    stand.r = mix(left.r, figure.radius, there);
    scenes[now.name].view.forEach((x, i) => (view[i] = mix(seen[i], x, there)));
    const [past_, close, high, round] = view.map((x, i) => mix(x, i === 1 ? 1 : 0, both)),
      near = 0.17 * smooth(7.9, 11, T_),
      solo = (5.1 + 2.02 * stand.r - near - 0.22 * v[6]) * (flat ? 1.1 : 1) * close,
      // Keep the entire span between stands, including both free hems.
      far = mix(solo, max(solo, 16.8), both),
      past = stand.x + (flat ? 0 : past_),
      sway = round + (1 - both) * (live * (0.095 * sin(0.17 * w.time + 3 * design[8]) + 0.05 * v[4]) + 0.06 * wind);
    u.flown.value =
      now.name === 'pegasus' ? smooth(8, 11, T_) : last.name === 'pegasus' ? smooth(3, 0.5, T_) : 0;
    const aim = [past, stand.y - 0.15, 0],
      seat = [
        past + far * sin(sway),
        max(0.7, stand.y - 0.25 + high + live * 0.3 * sin(0.13 * w.time + design[9])),
        far * cos(sway),
      ];
    const dt = before < 0 ? 1 : clamp(t - before, 0, 0.2),
      k = before < 0 ? 1 : -expm1(-dt * 2.2);
    before = t;
    eye.lerp(new T.Vector3(...seat), k);
    look.lerp(new T.Vector3(...aim), k);
    panned = mix(panned, there, k);
    w.view(eye.toArray(), look.toArray(), 34, 1.2 + 0.48 * both);
    const middle = mix(eye.x, look.x, (eye.z + 15) / eye.z);
    scenery.set(last.name, now.name, panned, beat, middle, count);
    u.foot.value.set(mix(-apart, 0, smooth(2.5, 6, T_)), 0, stand.r, last.name || T_ > 5 ? 1 : 0);
  });

  scatter(
    w,
    160,
    /* glsl */ `
    float k=fract(id*.61803+.012*swift*(1.+.5*B.x));
    p=vec3((fract(id*.7548)-.5)*17.+pan.x+.5*A.x*sin(.3*swift+id),mix(0.,6.,k),mix(-6.,3.,fract(id*.5698)));
    size=.012+.016*sq(fract(id*.317));
    paint=airs[2];
    size*=1.+flown;
    alpha=(.1+.5*glintHit.z+.6*flown)*sin(pi*k)*(.6+.4*sin(id+swift));
  `,
    { points: true, order: 9, code: 'uniform vec3 pan;uniform float flown;uniform vec3 airs[3];' },
  );
  const { dispose } = w;
  w.dispose = () => {
    for (const name in cast) cast[name].map.dispose();
    for (const one of [now, last]) one.own.lead.value.dispose();
    dispose?.call(w);
  };
  w.hero = () => ({ at: [stand.x, stand.y, 0], radius: stand.r * 0.9, turn: 0 });
  return w;
});
