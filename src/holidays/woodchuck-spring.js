import * as T from 'three';
import { velvet } from '../craft.js';
import { flutter } from '../radio/flutter.js';
import { color, noCull, shader, uniform } from '../world.js';
import { TAU, clamp, smooth } from '../random.js';
import { instances } from './atmosphere.js';
import { Poses, Wings, bodyGLSL, insect, wingGLSL } from './butterfly.js';

const { sin, cos, exp, atan2, PI, hypot } = Math;
const wrap = (a) => atan2(sin(a), cos(a));
const count = 15;
const dyes = [0xff7a12, 0xffc21f, 0x3f9dff, 0xff5c8f, 0xfff1d6];
// Beds of flowers. Each melts the snow it stands in.
export const beds = 11;

// The petals of the shadow flower fly along the snow as shadows. Where the snow
// ends there is nothing to carry a shadow, and they go on as butterflies. The
// whole way is that of recorded ones (src/radio/flutter.js).
export function* butterflies(w, rng, crest) {
  const air = flutter(w),
    book = yield* air.book(160);
  const poses = new Poses(count),
    beats = Array.from({ length: 4 }, (_, i) => new Wings(w, i)),
    edge = Array.from({ length: count }, () => new T.Vector4());
  // The snow wall behind, the ground, the woodchuck and the lens.
  const lens = new T.Vector3(0, 0, 20);
  const danger = (x, y, z) =>
    Math.max(0, 0.6 - y) +
    (y < crest(x) + 0.5 ? Math.max(0, -2.1 - z) : 0) +
    Math.max(0, 1.5 - hypot(x + 2.32, z)) * (y < 3.7 ? 1 : 0) +
    Math.max(0, 2.6 - hypot(x - lens.x, y - lens.y, z - lens.z));
  // The one that comes to the nose keeps before the hat and to the open side.
  const inFront = (x, y, z) => danger(x, y, z) + 1.5 * Math.max(0, 1.7 - z) + 1.5 * Math.max(0, -1.3 - x);
  const own = Array.from({ length: count }, (_, i) => ({
    a: (TAU * i) / count,
    side: (((i * 0.618) % 1) - 0.42) * 1.5,
    late: 0.07 * i + 0.12 * rng(),
    far: 1.5 + 2.6 * ((i * 0.381) % 1),
    high: ((i * 0.727) % 1) * 2.6 - 0.9,
    size: i ? 0.36 * (0.85 + 0.35 * rng()) : 0.25,
    seed: Math.floor(1e6 * rng()),
    wings: beats[i % beats.length],
  }));
  const m = shader(
    {
      ...w.uniforms,
      ...poses.uniforms,
      edge: uniform(edge),
      dyes: uniform(Array.from({ length: count }, (_, i) => color(dyes[(i + 2) % dyes.length]))),
    },
    /* glsl */ `
    ${bodyGLSL(count)}
    uniform vec4 edge[${count}];
    uniform vec3 dyes[${count}];
    varying vec3 st,at,ink;
    varying vec3 rim;
    void main(){
      rim=edge[gl_InstanceID].xyz;
      ink=dyes[gl_InstanceID];
      st=vec3(point.xy,point.w);
      at=spot[gl_InstanceID].xyz+poised(gl_InstanceID,mix(.04,1.,rim.z));
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
    /* glsl */ `
    uniform vec3 keyDir;
    varying vec3 st,at,ink;
    varying vec3 rim;
    ${wingGLSL}
    void main(){
      vec4 c=wingAt(st,ink);
      if(c.a<.02)discard;
      vec3 N=normalize(cross(dFdx(at),dFdy(at))),V=normalize(cameraPosition-at);
      if(dot(N,V)<0.)N=-N;
      vec3 L=normalize(keyDir+vec3(0.,.25,.15));
      float d=dot(N,L);
      // The sun shines on a wing, or through it.
      vec3 lit=c.rgb*(vec3(.42,.42,.66)+vec3(1.5,1.12,.80)*max(0.,d)+vec3(.85,.52,.30)*max(0.,-d));
      lit+=c.rgb*.5*pow(1.-abs(dot(N,V)),3.);
      // On the snow it is still a shadow.
      float over=rim.z>.5?0.:smoothstep(.025,-.025,at.y-rim.x-rim.y*at.x);
      gl_FragColor=mix(vec4(lit,c.a),vec4(.075,.105,.36,c.a*.88),over);
    }`,
    { side: T.DoubleSide, transparent: true },
  );
  const mesh = noCull(instances(insect(), count), m, 4);
  mesh.visible = false;
  w.scene.add(mesh);
  const seen = new T.Vector3();
  let before = 0;
  function start(o, x0, y0, visit) {
    const out = cos(o.a) > 0 ? 0 : PI;
    o.fly = air.flight({
      book,
      landing: air.landing,
      seed: o.seed + 977 * visit,
      at: [x0 + 0.4 * cos(o.a), y0 + 0.4 * sin(o.a), -2.5],
      yaw: out,
      wing: o.size,
      reach: 0.75,
      tempo: 0.62,
      danger: o === own[0] ? inFront : danger,
    });
    // up over the edge of the snow first, each on a side of its own
    const x = x0 + 2.2 * o.side + 0.5 * cos(o.a);
    o.fly.goal = [x, crest(x) + 1.6 + 0.5 * o.high, -2.5];
    Object.assign(o, {
      free: -1,
      up: atan2(-cos(o.a), sin(o.a)),
      slip: 0,
      act: 'shadow',
      since: 0,
      gone: false,
    });
  }
  let visit = 0;
  // age: seconds since the first petal let go of the flower at [x, y]. One of
  // them comes down on `nose` about `rest`, and they all go from `off` on.
  return (age, [x0, y0], eye, nose, [rest, off]) => {
    mesh.visible = age > 0;
    if (age <= 0) {
      before = 0;
      return;
    }
    if (before <= 0 || age < before) {
      visit++;
      for (const o of own) start(o, x0, y0, visit);
      before = 0;
    }
    const all = Math.min(1, age - before);
    before = age;
    lens.copy(eye);
    own.forEach((o, i) => {
      const { fly } = o;
      if (o.gone) return;
      for (let left = Math.min(all, Math.max(0, age - o.late)); left > 1e-6; left -= 1 / 30) {
        const dt = Math.min(left, 1 / 30);
        o.since += dt;
        if (
          o.act === 'roam' &&
          (hypot(...fly.goal.map((v, c) => v - fly.p[c])) < 0.7 * fly.unit || o.since > 3)
        ) {
          // round in the sun, over the hollow
          const q = TAU * rng();
          fly.goal = [
            1.9 + 0.5 * x0 + 1.35 * o.far * cos(q) + 0.5 * o.side,
            3.35 + o.high + 0.4 * (rng() - 0.5),
            0.4 + 0.62 * o.far * sin(q),
          ];
          if (i === 0) fly.goal = [nose.x + 2 + 0.6 * cos(q), nose.y + 0.7, nose.z + 0.6];
          o.since = 0;
        }
        if (i === 0 && o.act === 'roam' && age > rest - 2.4) {
          // in from the open side, and nearly broadside, or the shut wings are a
          // line. They stand between his eyes.
          fly.sit(nose.toArray(), 2.95, 0.2);
          fly.turnOff(rest - age);
          o.act = 'land';
        }
        if (o.act === 'land') nose.toArray(fly.seat.at);
        if (o.act !== 'go' && age > (i ? off - 2.8 + 0.11 * i : off)) {
          fly.leave(i ? [o.side > 0 ? 9 : -7, 9, 0.5] : [-6, 7, 3.4]);
          o.act = 'go';
        }
        fly.advance(dt);
        const [vx, vy] = fly.velocity;
        if (hypot(vx, vy) > 0.3) o.up += wrap(atan2(-vx, vy) - o.up) * clamp(6 * dt);
      }
      let [x, y] = fly.p;
      // The line where the snow ends, as it is seen from here.
      const far = (eye.z + 3) / (eye.z + 2.5);
      const rim = (u) => eye.y + (crest(eye.x + (u - eye.x) * far) + 0.05 - eye.y) / far;
      const here = rim(x),
        slope = (rim(x + 0.2) - rim(x - 0.2)) / 0.4;
      if (o.free < 0 && y > here + 0.42) {
        o.free = age;
        o.slip = -2.5 - fly.p[2];
        if (o.act === 'shadow') Object.assign(o, { act: 'roam', since: 9 });
      }
      const round = o.free < 0 ? 0 : smooth(0, 0.9, age - o.free),
        z = o.free < 0 ? -2.5 : fly.p[2] + o.slip * (1 - smooth(0, 1.6, age - o.free));
      const size = o.size * smooth(0, 0.25, age - 0.3 * o.late);
      poses.put(i, fly, o.wings, size);
      poses.spot[i].z = z;
      const { x: yaw, y: pitch, w: bank } = poses.turn[i];
      poses.turn[i].set(round * wrap(yaw), round * pitch, (1 - round) * o.up, round * bank);
      edge[i].set(here - slope * x, slope, round > 0.02 ? Math.min(1, 0.51 + round * 2) : 0, 0);
      if (o.act === 'go' && o.free >= 0) {
        seen.copy(poses.spot[i]).project(w.camera);
        const out = 1 + (3 * size) / Math.max(1, eye.z - z);
        o.gone = Math.abs(seen.x) > out || Math.abs(seen.y) > out;
        if (o.gone) poses.hide(i);
      }
    });
  };
}

// Crocuses in beds. Two stand in the snow from the start, and the rest come up
// when spring is decided.
export function* crocuses(w, b, rng, catkin) {
  // x, z, how many flowers.
  const plan = [
    [-4.7, 1.1, 9],
    [3.3, 1.5, 6],
    [0.5, 0.55, 7],
    [1.6, 2.7, 13],
    [-0.7, 2.6, 9],
    [4.9, 0.2, 10],
    [5.6, 2.6, 12],
    [-3.4, 3.5, 10],
    [2.7, -0.4, 5],
    [7.3, 0.9, 10],
    [-6.2, 2.5, 9],
  ];
  const own = [];
  for (const [k, [cx, cz, many]] of plan.entries()) {
    const wide = 0.2 * Math.sqrt(many);
    const place = () => {
      const a = TAU * rng(),
        r = wide * Math.sqrt(-0.42 * Math.log(1 - 0.92 * rng()));
      return [1.4 * r * cos(a), r * sin(a)];
    };
    for (let i = 0; i < many * 9; i++) {
      const [x, z] = place(),
        h = 0.07 + 0.13 * rng(),
        lean = 0.09 * (rng() - 0.5);
      b.rod(i % 3 ? 0x3f7a35 : 0x7d9a3c, [x, -0.02, z], [x + lean, h, z + 0.04 * rng()], 0.011, 4, 0.1);
    }
    const hue = [0x8a45ea, 0xb891ff, 0xffb223, 0xf4ecff];
    for (let i = 0; i < many; i++) {
      const c = catkin(),
        [x, z] = place();
      const tone = hue[rng() < 0.62 ? k % 2 : Math.floor(4 * rng())];
      const open = 0.16 + 0.34 * rng();
      b.at(
        x,
        0,
        z,
        [0.22 * c[0], 4.09 * c[4], 0.3 * c[1]],
        () => {
          for (const s of [-1, 0.6, 1.3])
            b.ball(0x2c6a41, 0.055 * s, 0.13, 0.03 * s, 0.014, 0.18, 0.012, [0.1 * s, 0, -0.42 * s], 7);
          b.cyl(0xb9c9a0, 0, 0.128, 0, 0.015, 0.257, null, 6);
          for (let j = 0; j < 6; j++)
            b.at(0, 0.24, 0, [0, (j * TAU) / 6, 0], () =>
              b.ball(
                velvet(tone),
                0,
                0.075,
                0.03 + 0.05 * open,
                0.045,
                0.115,
                0.013,
                [open + 0.12 * (j % 2), 0, 0],
                9,
              ),
            );
          b.ball(0xff8f12, 0, 0.31, 0, 0.016, 0.055, 0.016, null, 7);
        },
        0.62 + 0.5 * rng(),
      );
    }
    const bed = yield* b.baking();
    bed.position.set(cx, 0, cz);
    own.push({
      bed,
      wide: 1.05 * wide + 0.2,
      x: cx,
      z: cz,
      open: k < 2,
      late: 0.2 * hypot(cx - 0.6, cz - 1),
    });
    yield;
  }
  // grown: seconds of spring so far. It spreads from under the flower.
  return (grown, holes) =>
    own.forEach(({ bed, wide, x, z, open, late }, k) => {
      const q = Math.max(0, grown - late);
      const up = open ? 1 : 1 - exp(-3.4 * q) * cos(6.5 * q);
      bed.visible = up > 0.01;
      // They push up through the ground.
      bed.position.y = 0.46 * (up - 1);
      holes[k].set(x, z, wide, open ? 0.8 : smooth(0, 1.6, q));
    });
}
