import * as T from 'three';
import { flutter } from '../radio/flutter.js';
import { noCull, shader, uniform } from '../world.js';
import { instances } from './atmosphere.js';
import { Poses, Wings, bodyGLSL, insect, wingGLSL } from './butterfly.js';
import { yearGLSL } from './equinox-year.js';
import { height, plantInputs } from './meadow.js';

const { abs, hypot, max, min, floor } = Math;
const spring = 1;
// The camera stands about here (equinox.js), and half of what it sees at a
// distance of one is so high. Its picture is never taken for wider than this.
const eye = [0.1, 2.75, 12.1],
  half = 0.374,
  wide = 1.72,
  // how far it looks up
  tilt = 0.05;

const dyes = [
  [0.064, 0.399, 0.977],
  [0.965, 0.616, 0.062],
  [1, 0.212, 0.013],
];
// The colors of the flowers in spring and in summer, and of the grass (meadow.js),
// as an eye tells them apart.
const seenAs = (c) => c.map((v) => v ** 0.45);
const fields = [
    {
      flowers: [
        [1, 0.045, 0.09],
        [1, 0.36, 0.02],
        [1, 0.8, 0.1],
        [1, 0.9, 0.86],
        [0.5, 0.1, 0.86],
      ],
      grass: [0.27, 0.5, 0.07],
    },
    {
      flowers: [
        [1, 0.1, 0.02],
        [1, 0.62, 0.03],
        [1, 0.78, 0.08],
        [0.14, 0.17, 0.8],
        [1, 0.46, 0.04],
      ],
      grass: [0.75, 0.5, 0.1],
    },
  ].map(({ flowers, grass }) => ({ flowers: flowers.map(seenAs), grass: seenAs(grass) })),
  inks = dyes.map(seenAs);
// How well a butterfly stands out from a kind of flower, or from grass.
const contrast = fields.map(({ flowers, grass }) =>
  inks.map((ink) => [...flowers, grass].map((c) => hypot(...c.map((v, i) => v - ink[i])))),
);

// They come with the flowers and go with them. Some are near enough to see the
// weight of them, thrown up by every beat, against the sky and the far trees on
// either side of the mill. Now and then one of those shuts its wings on a flower
// that bends under it, but never so many that the air is empty. The rest are out
// over the field.
export function* butterflies(w, rng, time, { perches, load, kind }, calm) {
  const air = flutter(w),
    book = yield* air.book(160),
    near = w.special ? 4 : 3,
    count = near + (w.special ? 8 : 6);
  const poses = new Poses(count),
    wings = Array.from({ length: 5 }, (_, i) => new Wings(w, i));
  const seat = Array.from({ length: count }, () => new T.Vector4(0, 0, 0, 0)),
    plant = Array.from({ length: count }, () => new T.Vector4()),
    held = Array.from({ length: count }, () => new T.Vector4()),
    dye = [];
  const seen = new T.Vector3();
  const taken = new Set();

  // Where a place is in the picture, in halves of its height.
  const across = (x, z) => (x - eye[0]) / (half * (eye[2] - z)),
    up = (y, z) => (y - eye[1] - tilt * (eye[2] - z)) / (half * (eye[2] - z));

  // What is seen behind the wings of one that sits on each flower: the kinds of
  // flower, or grass (5), or nothing near. And how far its seat is clear of the
  // flowers before it.
  for (const [i, lot] of perches.entries()) {
    const [x, y, z] = lot.here;
    lot.behind = [];
    for (const [a, b] of [
      [0, 0.62],
      [-0.25, 0.7],
      [0.25, 0.7],
      [0, 0.95],
    ]) {
      const top = [x + a, y + b, z];
      let what = null;
      for (let k = 1; k < 24 && what === null; k++) {
        const s = 1 + (0.35 * k) / (eye[2] - z),
          [u, v, q] = top.map((c, n) => eye[n] + s * (c - eye[n]));
        if (v < height(u, q) + 0.4) what = kind(u, q) ?? 5;
      }
      lot.behind.push(what);
    }
    const top = y + 0.45 + 0.123 * lot.plant[0],
      slope = (eye[1] - top) / (eye[2] - z);
    lot.clear = 0.1;
    for (const { here, plant } of perches) {
      const near_ = here[2] - z;
      if (near_ <= 0.03 || near_ > 0.9 || abs(here[0] - x) > 0.28) continue;
      lot.clear = min(lot.clear, top - (here[1] + 0.5 + 0.123 * plant[0] - slope * near_));
    }
    if (i % 64 === 63) yield;
  }

  // How far into the words a place is, as they are written now.
  function inWords(x, y, z) {
    const box = w.letterBox;
    if (!box?.z) return 0;
    seen.set(x, y, z).project(w.camera);
    const a = 0.5 * box.z + 0.04 - abs(0.5 + 0.5 * seen.x - box.x),
      b = 0.5 * box.w + 0.06 - abs(0.5 + 0.5 * seen.y - box.y);
    return max(0, min(a, b));
  }
  // Out of bounds: in the flowers, out of the picture, in the lens, behind the
  // sails, in the tree or over the words, or where those will be. The near ones keep over the flower beds
  // and off the mill as well.
  const danger = (o) => (x, y, z) => {
    const d = max(1.5, eye[2] - z),
      reach = half * d,
      u = across(x, z),
      v = up(y, z),
      { act } = o;
    let bad = max(0, height(x, z) + 0.8 - y) + max(0, o.band[0] - 0.6 - z) + 3 * max(0, z - o.band[1] - 0.3);
    bad += reach * max(0, v - 0.8);
    if (act !== 'gone' && act !== 'come') bad += reach * max(0, abs(u) - 0.86 * wide);
    bad += 2 * reach * max(0, min(-0.8 - u, v - 0.3));
    if (o.close && act !== 'land')
      bad += reach * (0.8 * max(0, -0.3 - v) + 1.4 * max(0, 0.42 - hypot(u - 0.3, v - 0.1)));
    return bad + max(0, 2.3 - hypot(x + 5.1, y - 3, z + 0.9)) + 8 * reach * inWords(x, y, z);
  };

  const own = [];
  for (let i = 0; i < count; i++) {
    const close = i < near,
      v = w.models.nets.monarch.sample(rng, 0.173),
      wing = close ? 0.25 + 0.045 * rng() : 0.17 + 0.055 * rng(),
      hue = close ? [0, 2, 1][(i + (i > 2)) % 3] : v[4] < -0.271 ? 0 : v[4] > 0.42 ? 1 : 2;
    const o = {
      i,
      close,
      wing,
      wings: wings[i % wings.length],
      hue,
      band: close ? [3.4, 6.4] : [-0.6, 3.6],
      side: i % 2 ? 1 : -1,
      // Which of them comes when, and what it does next.
      late: 0.4 * floor((close ? i : i - near) / 2) + 0.3 * rng(),
      act: 'away',
      since: 0,
      stay: 0,
      lot: null,
      nod: 0,
      nodding: 0,
    };
    o.fly = air.flight({
      book,
      landing: air.landing,
      seed: floor(1e6 * rng()),
      wing,
      tempo: calm ? 0.39 : 0.54,
      // they are large here, and a way as long as a real one would not fit in
      reach: close ? 0.55 : 0.4,
      danger: danger(o),
    });
    own.push(o);
    poses.hide(i);
    dye.push(new T.Vector3(...dyes[hue]));
    if (i % 4 === 3) yield;
  }

  const m = shader(
    {
      ...w.uniforms,
      ...poses.uniforms,
      seat: uniform(seat),
      seatPlant: uniform(plant),
      held: uniform(held),
      dye: uniform(dye),
    },
    /* glsl */ `
    ${plantInputs.replace('attribute vec3 here;\nattribute vec4 plant;', '')}
    ${bodyGLSL(count)}
    uniform vec4 seat[${count}],seatPlant[${count}],held[${count}];
    uniform vec3 dye[${count}];
    uniform int monarchRow;
    varying vec3 st,at,tint,day,fog_;
    void main(){
      int id=gl_InstanceID;
      st=vec3(point.xy,point.w);
      vec3 p=spot[id].xyz;
      vec4 on=held[id];
      if(on.w>0.){
        // It rides on the very flower, whatever the wind does to that.
        int f=int(seat[id].w+.5)&2047;
        ivec2 cell=fieldCell(nectarRow,f);
        vec4 b=texelFetch(neuralB,cell,0),field=texelFetch(neuralA,fieldCell(meadowRow,f),0);
        vec3 top=seat[id].xyz+bloomAt(seat[id].xyz,seatPlant[id],field,b,1.,on.x);
        p+=on.w*(top-(seat[id].xyz+vec3(0.,.448+.123*seatPlant[id].x,0.)));
      }
      Season s=seasonOf(p);
      float k=clamp(s.age*3.,0.,1.);
      day=light4(s,k);
      fog_=haze4(s,k);
      vec4 wing=texelFetch(neuralB,fieldCell(monarchRow,(id*149)&2047),0);
      tint=dye[id]*(1.+.13*wing.xyz)*shimmer(crest(.5+.125*p.x));
      at=p+poised(id,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
    /* glsl */ `
    uniform vec3 keyDir;
    varying vec3 st,at,tint,day,fog_;
    ${wingGLSL}
    void main(){
      vec4 c=wingAt(st,tint);
      if(c.a<.02)discard;
      vec3 N=normalize(cross(dFdx(at),dFdy(at))),V=normalize(cameraPosition-at);
      if(dot(N,V)<0.)N=-N;
      float d=dot(N,normalize(keyDir+vec3(0.,.25,.15)));
      // The sun shines on a wing, or through it.
      vec3 lit=c.rgb*day*(vec3(.52,.54,.62)+vec3(.95,.88,.74)*max(0.,d)+vec3(.62,.50,.34)*max(0.,-d));
      lit=mix(lit,fog_,.4*smoothstep(12.,34.,distance(cameraPosition,at)));
      gl_FragColor=vec4(lit,c.a);
    }`,
    { side: T.DoubleSide, transparent: true },
  );
  w.scene.add(noCull(instances(insect(), count), m, 3));

  // A place in its part of the air. The near ones are sent to the calm parts of
  // the picture on both sides of the mill, in turn to where fewer of them are.
  function somewhere(o) {
    const z = o.band[0] + (o.band[1] - o.band[0]) * rng(),
      reach = half * (eye[2] - z);
    let u, v;
    if (o.close) {
      let sum = 0;
      for (const { close, act, fly } of own)
        if (close && act !== 'away' && act !== 'gone' && fly !== o.fly) sum += fly.goal[0] > 1.6 ? 1 : -1;
      const right = abs(sum) > 1 ? sum < 0 : rng() < (o.fly.p[0] > 1.6 ? 0.75 : 0.2);
      u = right ? 0.95 + 0.42 * rng() : -1.35 + 1.1 * rng();
      v = -0.18 + (right ? 0.7 : 0.45) * rng();
    } else
      for (let n = 0; n < 8; n++) {
        u = (1.6 * rng() - 0.8) * wide;
        v = 0.75 * rng() - 0.4;
        if (hypot(u - 0.3, v - 0.1) > 0.36 && (u > -0.8 || v < 0.25)) break;
      }
    const x = eye[0] + u * reach;
    return [x, max(height(x, z) + 1, eye[1] + tilt * (eye[2] - z) + v * reach), z];
  }
  // How far a whole butterfly is past the edge of the picture, in halves of it.
  const outside = (o, [x, y, z]) =>
    abs(seen.set(x, y, z).project(w.camera).x) - 1 - (4 * o.wing) / (eye[2] - z);
  // The flower on which it is best seen: of another color than its wings, as is
  // what is behind them, high in the picture and not where another one sits. None
  // if it would be lost on all of them, now or when the season turns.
  function bed(o) {
    const summer = contrast[1][o.hue],
      field =
        time.season !== spring
          ? summer
          : contrast[0][o.hue].map((v, k) => (time.warm < 17 ? min(v, summer[k]) : v));
    let best = null,
      most = -Infinity;
    for (const lot of perches) {
      const [x, y, z] = lot.here;
      if (taken.has(lot.id) || z > o.band[1]) continue;
      const u = across(x, z),
        v = up(y + 0.5, z);
      if (abs(u) > 0.8 * wide || v < -0.76) continue;
      let good = 0.2 * field[lot.plant[2]];
      for (const k of lot.behind) good += 0.2 * (k === null ? 0.8 : field[k]);
      if (good < 0.7) continue;
      good +=
        2 * max(-0.4, lot.clear) +
        0.5 * v +
        0.05 * z +
        0.2 * rng() -
        0.035 * hypot(x - o.fly.p[0], z - o.fly.p[2]);
      if (good < most) continue;
      const crowd = own.some(
        ({ lot: other }) =>
          other &&
          abs(across(other.here[0], other.here[2]) - u) < 0.24 &&
          abs(up(other.here[1] + 0.5, other.here[2]) - v) < 0.2,
      );
      if (!crowd) [best, most] = [lot, good];
    }
    return best;
  }
  function land(o) {
    const lot = bed(o);
    if (!lot) return;
    free(o);
    o.lot = lot;
    taken.add(lot.id);
    const [x, y, z] = lot.here;
    seat[o.i].set(x, y, z, lot.id);
    plant[o.i].set(...lot.plant);
    // Its back half to us on the flower that leans our way, so that its wings are
    // seen when they are shut and when they are spread.
    o.fly.sit(
      [x, y + 0.45 + 0.04 + 0.12 * o.wing + 0.123 * lot.plant[0], z],
      Math.PI / 2 + (across(x, z) < 0 ? -1 : 1) * (0.7 + 0.3 * rng()),
      0.5,
      0.4,
    );
    o.act = 'land';
    o.since = 0;
  }
  function free(o) {
    if (!o.lot) return;
    taken.delete(o.lot.id);
    load.array[o.lot.id] = 0;
    load.needsUpdate = true;
    o.lot = null;
  }

  // Whether it may come down now: the others go on flying, and there is time
  // to sit before the flowers are over.
  function mayLand(o) {
    if (time.warm < 8) return false;
    const like = own.filter((q) => q.close === o.close),
      aloft = like.filter((q) => q.act === 'roam').length,
      down = like.filter((q) => q.act === 'land' || q.act === 'sit').length;
    return o.close ? aloft > 2 && down < 2 && rng() < 0.8 : down < 3 && rng() < 0.3;
  }

  let last = null,
    beat = false;
  w.simulations.push((_, { accent }) => (beat ||= accent.fresh));
  w.updates.push((t) => {
    const dt = last === null ? 0 : Math.min(0.1, max(0, t - last)),
      swept = w.uniforms.turning.value.y;
    last = t;
    const welcome =
      (time.season === 0 && swept > 1.7) ||
      (time.season === spring && !time.wheel) ||
      (time.season === 2 && !time.sweeping);
    let sent = false,
      next = null;
    for (const o of own) {
      const { fly } = o;
      o.since += dt;
      if (o.act === 'away') {
        if (!welcome) o.since = 0;
        else if (o.since > o.late) {
          const z = o.band[0] + (o.band[1] - o.band[0]) * rng(),
            d = eye[2] - z;
          fly.p = [eye[0] + o.side * half * d, max(height(0, z) + 1.2, eye[1] - 0.2 * half * d * rng()), z];
          while (outside(o, fly.p) < 0) fly.p[0] += 0.2 * o.side;
          fly.origin = [...fly.p];
          fly.yaw = fly.course = o.side > 0 ? Math.PI : 0;
          fly.leaving = [-o.side * 1.2 * fly.unit, 0, 0];
          fly.part = fly.ahead = null;
          fly.goal = somewhere(o);
          o.act = 'come';
          o.since = 0;
        }
      } else if (!welcome && o.act !== 'gone') {
        fly.leave([eye[0] + (fly.p[0] > eye[0] ? 1 : -1) * 12, eye[1] + 1.5, fly.p[2]]);
        o.act = 'gone';
        o.since = 0;
      }
      if (o.act === 'away') continue;
      fly.advance(dt);
      const off = outside(o, fly.p);
      if (o.act === 'come' && off < -0.2) o.act = 'roam';
      if (o.act === 'gone' && off > 0) {
        free(o);
        poses.hide(o.i);
        Object.assign(o, { act: 'away', since: 0, side: fly.p[0] > eye[0] ? 1 : -1 });
        continue;
      }
      const goal = hypot(...fly.goal.map((v, c) => v - fly.p[c]));
      if (o.act === 'roam' && (goal < 0.6 * fly.unit || o.since > 4)) {
        o.since = 0;
        if (mayLand(o)) land(o);
        else fly.goal = somewhere(o);
      }
      if (o.act === 'land') {
        if (fly.sat >= 0) {
          o.act = 'sit';
          o.since = 0;
          o.stay = 3.6 + 3 * rng();
        } else if (o.since > 14) {
          free(o);
          fly.leave(somewhere(o));
          o.act = 'roam';
          o.since = 0;
        }
      }
      // One at a time takes off with the music once it has had its rest.
      if (o.act === 'sit' && (o.since > o.stay + 2 || (o.since > o.stay && beat && !sent))) {
        sent = true;
        fly.leave(somewhere(o));
        o.act = 'roam';
        o.since = -1;
      }
      // The flower gives under it, and more as it gathers itself to go.
      const weight = fly.sat < 0 ? 0 : fly.crouch > 0 ? 1.5 : 1;
      if (o.lot) {
        o.nodding += (90 * (weight - o.nod) - 7 * o.nodding) * dt;
        o.nod += o.nodding * dt;
        load.array[o.lot.id] = o.nod * (o.wing / 0.22);
        load.needsUpdate = true;
        if (o.act !== 'land' && fly.sat < 0 && abs(o.nod) + abs(o.nodding) < 0.01 && fly.hold === 0) free(o);
      }
      held[o.i].set(o.nod * (o.wing / 0.22), 0, 0, fly.hold);
      poses.put(o.i, fly, o.wings, o.wing);
      if (!next || fly.due < next.due) next = fly;
    }
    // one of them chooses its way ahead, the one that needs it first
    if (next && next.due < 1) next.think();
    beat = false;
  });
}
