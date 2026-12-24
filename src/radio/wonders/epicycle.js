import * as T from 'three';
import { studio, backdrop, scatter } from '../stage.js';
import { omens } from '../dream.js';
import { uniform } from '../../world.js';
import { TAU, clamp, mix, shuffled, smooth } from '../../random.js';
import {
  CIRCLES,
  POINTS,
  Picture,
  Tones,
  VOICES,
  between,
  pictures,
  start,
  transform,
} from './epicycle-math.js';
import { ROW, STRANDS, bath, chain, ribbon } from './epicycle-parts.js';
import { heavens, plate, rim } from './epicycle-chart.js';
import { Necklace, far, swarm } from './epicycle-watches.js';
import { GivingWay, makeRoom } from './epicycle-room.js';
import { Show } from './epicycle-show.js';
import { engraving } from './epicycle-words.js';
import { gradual } from '../../gradual.js';

// The drawing machine of Fourier. Circles ride on circles, each turning at its own
// steady speed, and the point of light at the end of the last draws a horse, a
// clef, a face, a ship in one closed line. Nothing is faked: the arms are the
// transform of the outline, taken again in every frame while the picture moves
// (epicycle-math.js). Epicycle-show.js decides what happens when.
const partial = [0, 1, 2, 3, 5, 8, 13];
const foot = -2.05;

export const epicycle = gradual(function* (models, seed) {
  const w = studio(models, seed, 'epicycle', { bloom: 0.15, exposure: 1.0 });
  const u = w.uniforms;
  w.palette(
    [0x1246c8, 0x15b8c9, 0xff8a3c],
    [0x8a1238, 0xe8506a, 0x3fd0e8],
    [0x0b6b52, 0x35cf8a, 0xffb347],
    [0x4a1fa8, 0xc154e0, 0x58e0d0],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const v = w.design;
  omens(w, { rest: 40, first: 26, rise: 1.2, hold: 13.5, fall: 1.6 });

  // The generators choose which pictures come and in which order.
  const taste = w.sample(1);
  const first = Math.floor(pictures.length * clamp(0.5 + 0.3 * taste[0] + 0.2 * v[3], 0, 0.999));
  const rest = shuffled(
    pictures.filter((_, i) => i !== first),
    w.rng,
  );
  const cast = [];
  for (const name of [pictures[first], ...rest]) {
    yield;
    const stride = name === 'horse' ? w.gaits.stride('trot', 1.23) : undefined;
    cast.push(new Picture(name, 1.42, stride));
  }
  yield;
  const tones = new Tones(0.72);
  const show = new Show(cast, { still, rng: w.rng, taste });

  // Tables for the shaders: two texels for each link, one point of the line in each.
  const table = (width, height) => {
    const t = new T.DataTexture(
      new Float32Array(4 * width * height),
      width,
      height,
      T.RGBAFormat,
      T.FloatType,
    );
    t.needsUpdate = true;
    return t;
  };
  const links = table(ROW, 6),
    trail = table(POINTS + 1, STRANDS),
    coefs = table(8, 1);
  const main = uniform(new T.Vector4(0, 0, 1, 0)),
    giant = uniform(new T.Vector4(0, 0, far, 0)),
    around = uniform(new T.Vector4(0, 0, 1, 0)),
    hand = uniform(new T.Vector4(0, 0, 1, 0));
  const fades = Object.fromEntries(
    ['main', 'giant', 'floor', 'wheels', 'twin', 'cogs', 'gears', 'strands', 'loose'].map((k) => [
      k,
      uniform(k === 'main' || k === 'twin' || k === 'cogs' ? 1 : 0),
    ]),
  );
  // Where a line may be seen: the drawing goes in under the rim of its dial. The
  // road of watches has no end in view: it swells from a wire, whole.
  const under_ = uniform(new T.Vector4(0, 0, rim, 0.3)),
    open_ = uniform(new T.Vector4(0, 0, 1e5, 1)),
    swelling = uniform(0);
  Object.assign(u, {
    links: uniform(links),
    trail: uniform(trail),
    coefs: uniform(coefs),
    inked: uniform(new T.Vector4(1, 0, 0, 1)),
    front: uniform(new T.Vector4()),
    stuff: uniform(new T.Vector4()),
    pen: uniform(new T.Vector4(0, 0, 0.1, 1)),
    pens: uniform([new T.Vector4(), new T.Vector4()]),
    // What scatter() and sheet() see: the surroundings.
    place: around,
    mainPlace: hand,
    fade: fades.gears,
  });
  const { dispose } = w;
  w.dispose = () => {
    for (const t of [links, trail, coefs, necklace.seats]) t.dispose();
    dispose?.call(w);
  };
  bath(w);
  engraving(w, main, () => show.dive >= 0);
  yield;

  backdrop(w, 'vec3 sky(vec3 ray,vec2 xy){return dye[0]*.004+vec3(.0008,.0015,.005);}');
  // The enamel of the large picture is poured when the beads have become a line.
  const inked = uniform(new T.Vector4()),
    front = uniform(new T.Vector4());
  const under = plate(w, { order: -90, place: giant, fade: fades.floor, loose: uniform(1), inked, front });
  const bigRoad = ribbon(w, { order: -80, place: giant, fade: fades.giant, clip: open_, thick: swelling });
  const bigChain = chain(w, { row: 0, count: 90, order: -55, place: giant, fade: fades.wheels });
  const necklace = new Necklace();
  swarm(w, { order: -60, small: main, large: giant, seats: necklace.seats });
  plate(w, { order: -50, place: main, fade: fades.main, loose: fades.loose, named: uniform(1) });
  heavens(w, { order: -40 });
  const train = chain(w, { row: 2, count: 12, order: -30, place: around, fade: fades.cogs });
  const strands = ribbon(w, { order: -20, place: main, fade: fades.strands, strands: true, clip: under_ });
  ribbon(w, { order: -10, place: main, fade: fades.main, clip: under_ });
  const twin = chain(w, { row: 1, count: CIRCLES + 1, order: 0, place: main, fade: fades.twin });
  chain(w, { row: 0, count: CIRCLES + 1, order: 4, place: main, fade: fades.main });
  light(w);
  sparks(w);

  yield;
  const gears = clockwork(v, taste);
  const spots = new Float64Array(3 * gears.length),
    way = new GivingWay();
  const re = new Float64Array(POINTS),
    im = new Float64Array(POINTS),
    height = new Float32Array(POINTS + 1);
  const reach = (i) => 0.05 + 0.3 * (1 - Math.exp(-i / 9));
  const link = (row, i, x, y, a, b, seen, name = i, glow = 0) => {
    const k = 4 * (2 * row * ROW + i),
      m = k + 4 * ROW,
      d = links.image.data;
    d[k] = x;
    d[k + 1] = y;
    d[k + 2] = Math.hypot(a, b);
    d[k + 3] = Math.atan2(b, a);
    d[m] = i === CIRCLES ? 0.36 : reach(i);
    d[m + 1] = seen;
    d[m + 2] = name;
    d[m + 3] = glow;
  };

  // Lay the arms of a machine end to end and return where the tip is.
  function assemble(row, s, side) {
    const { from, to } = show,
      { e, beam } = now;
    const root = (p) => (p === tones ? [foot, 0] : [p.re[0], p.im[0]]);
    const [ax, ay] = root(from),
      [bx, by] = root(to);
    const off = beam - Math.min(beam, way.give[row]);
    let x = mix(ax, bx, e) - side * off,
      y = mix(ay, by, e) - 0.16 * off * (side ? 1 : 0);
    const unfold = show.twin.weight,
      out = row ? Math.min(1, unfold[0]) : 1;
    const arm = (p, i) => {
      if (p === tones) {
        if (i >= VOICES) return [0, 0, 0];
        const a = TAU * (i + 1) * s + start(i),
          r = tones.loud(i, s);
        return [r * Math.cos(a), r * Math.sin(a), 1];
      }
      const [k, c, d] = p.arm(i),
        a = TAU * ((k * s) % 1),
        n = show.weight[i];
      return [n * (c * Math.cos(a) - d * Math.sin(a)), n * (d * Math.cos(a) + c * Math.sin(a)), n];
    };
    for (let i = 0; i < CIRCLES; i++) {
      const [a, b, m] = e < 1 ? arm(from, i) : [0, 0, 0],
        [c, d, n] = e > 0 ? arm(to, i) : [0, 0, 0];
      const grown = row ? unfold[i] : 1;
      const p = mix(a, c, e) * grown,
        q = mix(b, d, e) * grown;
      // Large wheels are like glass while they stand before the finished picture.
      // Judged at full size, so that a wheel folding away keeps its glass.
      const wide = Math.hypot(mix(a, c, e), mix(b, d, e));
      const veil = now.set * mix(smooth(0.16, 0.4, wide), 0.65 * smooth(0.45, 0.7, wide), beam / 1.62);
      const solid = clamp(mix(m, n, e)) * clamp(12 * grown);
      link(row, i, x, y, p, q, solid * (1 - 0.72 * veil), i, row ? clamp(1 - grown) : show.fresh[i]);
      x += p;
      y += q;
    }
    // A rod that never turns carries the tip across to the picture, or to the
    // place where the wave begins.
    const bx2 = side * off * out + now.open * (-0.95 - x) * (side ? 0 : 1),
      by2 = 0.16 * off * out * (side ? 1 : 0);
    link(row, CIRCLES, x, y, bx2, by2, smooth(0.02, 0.2, Math.max(beam, now.open)) * clamp(8 * out), 400);
    return [x + bx2, y + by2];
  }

  // The whole line for the first `count` circles, newest point first.
  function trace(lane, count) {
    const { from, to } = show,
      { q, pen } = now;
    re.fill(0);
    im.fill(0);
    const both = from !== tones && to !== tones;
    for (const [p, share] of [
      [from, both ? 1 - now.e : 1],
      [to, both ? now.e : 1],
    ]) {
      if (p === tones || !share) continue;
      re[0] += share * p.re[0];
      im[0] += share * p.im[0];
      for (let i = 0; i < count; i++) {
        const k = p.order[i],
          n = share * show.weight[i];
        re[k] += n * p.re[k];
        im[k] += n * p.im[k];
      }
    }
    transform(re, im, 1);
    const d = trail.image.data;
    for (let i = 0; i <= POINTS; i++) {
      const k = 4 * (lane * (POINTS + 1) + i),
        g = i / POINTS;
      const unrolled = to === tones || from === tones ? clamp(1.6 * q - 0.6 * g) : 0;
      const e = unrolled * unrolled * (3 - 2 * unrolled),
        open = to === tones ? e : from === tones ? 1 - e : 0;
      let x = between(re, pen - g),
        y = between(im, pen - g);
      if (open > 0) {
        x = mix(x, -0.95 + 3.2 * g, open);
        y = mix(y, height[i], open);
      }
      d[k] = x;
      d[k + 1] = y;
    }
  }
  // What the tip has drawn of the song so far, as a wave.
  const span = 1.55;
  function sing(count) {
    height.fill(0);
    for (let j = 0; j < Math.min(count, VOICES); j++)
      for (let i = 0; i <= POINTS; i++) {
        const g = i / POINTS;
        height[i] +=
          tones.loud(j, now.pen - span * g) * Math.sin(TAU * (j + 1) * (now.pen - span * g) + start(j));
      }
  }

  const now = {};
  const eye = new T.Vector3(),
    at = new T.Vector3();
  w.simulations.push((dt, air) => {
    show.held = w.inscription.live || w.inscription.due;
    show.step(dt, air, w.meter, u.omen.value, tones);
    way.step(dt);
    tones.step(w.meter.resonance, show.now.pen);
  });
  w.updates.push((t, fraction) => {
    show.read(fraction, now);
    const stirred = clamp(1.6 * now.q);
    now.e =
      show.from === tones || show.to === tones
        ? stirred * stirred * (3 - 2 * stirred)
        : now.q * now.q * (3 - 2 * now.q);
    for (const p of new Set([show.from, show.to])) if (p !== tones) p.pose(now.life, now.phase, t);

    const singing = show.from === tones || show.to === tones;
    for (let lane = 0; lane < STRANDS; lane++) {
      if (lane && now.threads < 0.01) break;
      if (singing) sing(lane ? partial[lane] : VOICES);
      trace(lane, lane ? partial[lane] : CIRCLES);
    }
    const tip = assemble(0, now.pen, now.beam > 0.001 ? 1 : 0);
    // The second machine works its way round from the other end, all its wheels
    // turning the other way.
    const twinned = now.pair > 0 || show.twin.weight[0] > 0;
    const other = twinned ? assemble(1, show.origin * 2 - now.pen, -1) : tip;
    twin.forEach((m) => (m.visible = twinned));

    // Pull back until the whole string of beads can be seen.
    const dive = show.dive >= 0 ? now.dive : 0,
      zoom = far ** dive;
    const share = (zoom - 1) / (far - 1);
    const small = 1 / zoom,
      big = far / zoom,
      melt = dive > 0 ? now.melt : 0;
    // In units of the picture on the screen, from the point the camera follows.
    const [gx, gy] = trail.image.data;
    main.value.set(gx * big * share, gy * big * share, small, 0);
    // The other watches begin past the edge of the frame, and draw in.
    const wide = big * (dive > 0 && dive < 0.5 ? 1 + 1.1 * (1 - smooth(0.0, 0.045, dive)) : 1);
    giant.value.set(gx * big * share - gx * wide, gy * big * share - gy * wide, wide, 0);
    if (dive <= 0) main.value.set(0, 0, 1, 0);
    const past = dive > 0.5;
    around.value.copy(past ? giant.value : main.value);
    hand.value.copy(around.value);
    under_.value.set(main.value.x, main.value.y, rim * main.value.z, 0.3);
    swelling.value = smooth(0.008, 0.14, dive);
    // The clockwork leaves by the sides as the camera pulls back, and slides
    // back to its seat as the beads melt. It gives way to any great wheel.
    const gone = dive <= 0 ? 0 : past ? 1 - smooth(0, 0.8, melt) : smooth(0.02, 0.42, Math.cbrt(dive));
    for (let i = 0; i < gears.length; i++) spots.set(gears[i].turn(now.pen * TAU), 3 * i);
    makeRoom(gears, spots, links.image.data, ROW, twinned ? 2 : 1, way.need);
    for (let i = 0; i < gears.length; i++) {
      const g = gears[i],
        side = 2 * i < gears.length ? -1 : 1;
      const x = spots[3 * i] + side * (way.shift[side < 0 ? 0 : 1] + (2.8 * gone) / around.value.z),
        a = spots[3 * i + 2];
      link(2, i, x, spots[3 * i + 1], g.r * Math.cos(a), g.r * Math.sin(a), 1, 501 + i, 0);
    }
    links.needsUpdate = trail.needsUpdate = true;
    fades.gears.value = dive <= 0 ? 1 : smooth(0.12, 0, dive) + melt;
    fades.loose.value = smooth(0.035, 0.0, dive);
    fades.giant.value = dive > 0 ? 1 : 0;
    fades.floor.value = mix(0.4 * smooth(0.7, 1, dive), 1, melt);
    fades.wheels.value = smooth(0.45, 1, melt);
    fades.main.value = 1 - smooth(0, 0.4, melt);
    fades.strands.value = now.threads * fades.loose.value;
    strands.visible = fades.strands.value > 0.01;
    const seen = dive > 0;
    under.visible = bigRoad.visible = seen;
    for (const m of bigChain) m.visible = fades.wheels.value > 0;
    if (seen) necklace.thread(trail.image.data);
    else necklace.count = 0;
    train.forEach((m) => (m.visible = gone < 0.999));
    u.ride.value.set(
      now.pen,
      necklace.count,
      smooth(0.45, 0.95, dive),
      seen ? 1 - smooth(0, 0.4, melt) : 0,
    );
    if (seen && show.to !== tones) {
      const d = coefs.image.data;
      for (let i = 0; i < 7; i++) {
        const [k, a, b] = show.to.arm(i);
        d.set([a, b, k, 0], 4 * i);
      }
      d.set([show.to.re[0], show.to.im[0], 0, 0], 28);
      coefs.needsUpdate = true;
    }

    u.inked.value.set(now.laid, now.meet, now.set, 1 - now.open);
    u.front.value.set(show.source[0], show.source[1], now.gilt, now.ripple);
    inked.value.copy(u.inked.value);
    if (melt < 0.1) inked.value.z = 0;
    front.value.set(gx, gy, 4.4 * melt * melt, now.ripple);
    u.stuff.value.set(0.1 * v[6], 0.1 * v[7], show.leaf, 0);
    const p = hand.value;
    u.pen.value.set(
      p.x + tip[0] * p.z,
      p.y + tip[1] * p.z,
      p.w + 0.09 * p.z,
      (0.5 + 0.8 * u.punch.value[0]) * (smooth(0.45, 0.2, dive) + melt),
    );
    u.pens.value[0].set(tip[0], tip[1], 1, 0.36);
    u.pens.value[1].set(other[0], other[1], twinned ? clamp(show.twin.weight[0]) : 0, 0.36);

    // The camera leans over the table, breathes, and at times rides on the arm.
    const m = w.movement.pose;
    const ride = now.ride;
    const lean = still ? 0.3 : mix(0.36 + 0.07 * m[5] + 0.05 * Math.sin(0.13 * t), 0.86, ride);
    const yaw = still
      ? 0
      : mix(0.1 * Math.sin(0.09 * t + v[4]) + 0.07 * m[4], 0.35 * Math.sin(0.17 * t + v[8]), ride);
    const away = mix(5.05 - 0.12 * m[6] - 0.05 * u.punch.value[0], 2.05, ride);
    at.set(mix(0.0, now.x, ride), mix(-0.1, now.y, ride), 0);
    eye.set(
      at.x + away * Math.sin(lean) * Math.sin(yaw),
      at.y - away * Math.sin(lean) * Math.cos(yaw),
      away * Math.cos(lean),
    );
    w.view(eye.toArray(), at.toArray(), 41, 1.6);
    w.aperture = 1.1 + 2.2 * ride;
    if (dive > 0) w.aperture = 0.6;
  });
  w.hero = () => {
    const d = links.image.data;
    return { at: [d[0], d[1], 0.1], radius: Math.max(0.2, d[2]), turn: d[3] };
  };
  return w;
});

// Two trains of wheels in the corners, geared to one another: each turns as fast
// as its teeth allow, and the first is driven by the pen.
function clockwork(v, taste) {
  const bearing = (r) => 0.011 + 0.052 * r ** 0.8;
  const pitch = (r) => r + 0.9 * bearing(r);
  const teeth = (r) => Math.floor(r * 86) + 9;
  // Radius of each wheel and the way to it from the one before.
  const trains = [
    [[0.62], [0.2, 1.72], [0.36, 0.95], [0.13, 2.4], [0.3, 1.5]],
    [[0.34], [0.52, 1.35], [0.15, 1.95], [0.24, 0.8], [0.4, 1.75]],
    [[0.46], [0.13, 2.1], [0.3, 1.2], [0.58, 1.55], [0.12, 1.1]],
    [[0.78], [0.16, 1.9], [0.24, 1.15], [0.38, 1.7], [0.14, 0.9]],
  ];
  const pick = Math.floor(4 * clamp(0.5 + 0.45 * taste[2], 0, 0.99));
  const all = [];
  for (const side of [-1, 1]) {
    const train = trains[(pick + (side > 0 ? 1 + (taste[3] > 0) : 0)) % 4];
    // One train starts at the foot of the table and the other at its head.
    const up = side * (taste[4] > 0 ? 1 : -1);
    let last;
    for (const [r, a] of train) {
      const before = last;
      if (!before) {
        const x = side * (2.9 + 0.12 * v[1] + 0.3 * Math.max(0, r - 0.5));
        last = { x, y: up * -1.2 - 0.1, r, turn: (s) => [x, up * -1.2 - 0.1, side * s * 0.09] };
      } else {
        const way = (side > 0 ? a : Math.PI - a) * up,
          d = pitch(before.r) + pitch(r);
        const x = before.x + d * Math.cos(way),
          y = before.y + d * Math.sin(way);
        last = {
          x,
          y,
          r,
          turn(s) {
            const b = before.turn(s)[2];
            return [x, y, way + Math.PI - Math.PI / teeth(r) + (teeth(before.r) * (way - b)) / teeth(r)];
          },
        };
      }
      all.push(last);
    }
  }
  return all;
}

// The point of light, and the needle that lets it down from the last wheel.
function light(w) {
  scatter(
    w,
    4,
    /* glsl */ `
    vec4 k=pens[idx/2];
    bool needle=idx%2==0;
    vec4 o=mainPlace;
    p=vec3(o.xy+k.xy*o.z,o.w+(needle?.5*k.w:.01)*o.z);
    float kick=punch.x+.6*glintHit.x;
    size=(needle?.5*k.w:.2+.07*kick)*o.z;
    shape=vec2(1.);
    if(needle){
      // It hangs straight down, so the view shortens it.
      vec2 down=(viewMatrix*vec4(0.,0.,1.,0.)).xy;
      float l=length(down);
      shape=vec2(.06,max(l,.05));
      angle=atan(down.y,down.x)-pi*.5;
    }
    paint=mix(vec3(1.,.8,.5),dye[2],.25)*(needle?2.:2.3+1.6*kick);
    alpha=k.z*(needle?-min(1.,2.*pen.w):pen.w);
  `,
    {
      order: 12,
      code: 'uniform vec4 pens[2],pen,mainPlace;',
      fragment: /* glsl */ `
      float r=length(st);
      vec2 q=abs(st);
      float star=exp(-q.x*30.)*exp(-q.y*3.6)+exp(-q.y*30.)*exp(-q.x*3.6);
      if(alpha<0.){
        // A bright wire, so that one sees what holds the light.
        gl_FragColor=vec4(paint,.55*exp(-9.*q.x*q.x)*smoothstep(1.,.96,q.y)*-alpha);
        return;
      }
      float k=exp(-r*r*90.)*2.+.5*star+.16*exp(-r*r*9.);
      gl_FragColor=vec4(paint,k*smoothstep(1.,.6,r)*alpha);
    `,
    },
  ).material.depthTest = false;
}

// Bright dust the pen throws off. It keeps to the line it was thrown from.
function sparks(w) {
  scatter(
    w,
    900,
    /* glsl */ `
    float life=.35+.65*fract(id*.7548);
    float age=fract(id*.618+.23*clock/life);
    vec4 o=mainPlace;
    int n=int(age*life*.16*${POINTS}.*(id<760.?1.:6.));
    vec2 s=texelFetch(trail,ivec2(n,0),0).xy;
    vec2 e=texelFetch(trail,ivec2(n+2,0),0).xy;
    vec2 way=normalize(s-e+1e-5);
    float side=fract(id*.5698)*2.-1.;
    vec2 off=vec2(-way.y,way.x)*side*(.02+.34*age*sq(fract(id*.31)))-way*.1*age+.05*A.xy*age;
    p=vec3(o.xy+(s+off)*o.z,o.w+(.02+.35*age*fract(id*.217)+.05*E.x*age)*o.z);
    size=(.007+.012*sq(fract(id*.927)))*(1.-.6*age)*o.z;
    paint=mix(vec3(1.4,1.,.55),dye[int(id)%3],.3+.6*age)*(1.+1.4*punch.z);
    alpha=pow(1.-age,1.6)*pen.w*(.55+.45*sin(id+11.*clock))*step(float(n)/${POINTS}.,inked.x)*step(length(s+off),2.02);
  `,
    { points: true, order: 13, code: 'uniform highp sampler2D trail;uniform vec4 pen,mainPlace,inked;' },
  ).material.depthTest = false;
}
