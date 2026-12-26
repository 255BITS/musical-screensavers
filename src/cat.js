import { gradual } from './gradual.js';
import { lightVisitor } from './visitors.js';
import { tabbyPerformance } from './tabby.js';
import { clamp, mix, smooth } from './random.js';
import { shimmer } from './lighting.js';
import { Parts, velvet, knit, gold, PI, lit, vec } from './craft.js';

// Tag the coat, shoulder and brow separately from the cushion's velvet.
// Local coordinates keep the hair and stripes attached while he rolls over.
const coat = (color, amount = 2) => ({ ...velvet(color), amount });
const tabby = coat(0xcf925f),
  stripe = coat(0x895438),
  cream = coat(0xf4dfbd);
const pelt = /* glsl */ `
    if(style.y>1.5) {
      float ridge=noise(loc.xy*19.+loc.z*5.);
      float hair=noise(loc.xy*vec2(85.,212.)+loc.z*29.+ridge*3.);
      float wave=loc.x+.033*sin(loc.y*12.+loc.z*7.)+.024*(ridge-.5)+.012*(hair-.5);
      float marks=0.;
      if(style.y>3.5){
        // Taper the brow markings towards the eyes.
        float brow=abs(loc.x)+.16*(.23-loc.y)+.015*(hair-.5);
        float head=smoothstep(.043,.24,loc.y)*smoothstep(.015,.20,loc.z);
        marks=head*(1.-smoothstep(.012,.038,abs(mod(brow+.044,.088)-.044)));
        marks=max(marks,smoothstep(.20,.36,abs(loc.x))*smoothstep(.01,.10,loc.y)*.75);
      }else if(style.y>2.5){
        float back=smoothstep(-.12,.26,loc.y+.08*(ridge-.5)+.08*wave);
        marks=back*smoothstep(.28,.9,cos(30.*wave+3.*loc.z));
      }
      base*=mix(vec3(1.),vec3(.40,.33,.34),marks);
      base*=.68+.43*edge+.38*hair+.10*ridge;
    }else base*=.78+.48*edge+.14*noise(loc.xy*160.);`;
const { sin, cos } = Math;
const sides = [-1, 1];
function ear(w, parent, s) {
  const b = new Parts(w);
  b.polygon(
    tabby,
    [
      [-0.145, -0.056],
      [0.145, -0.056],
      [0.072 * s, 0.211],
    ],
    0,
    0.127,
    0.027
  );
  b.polygon(
    velvet(0xe17e64),
    [
      [-0.094, -0.042],
      [0.094, -0.042],
      [0.042 * s, 0.151],
    ],
    0.087,
    0.026,
    0.009
  );
  b.ball(cream, 0, -0.023, 0.085, 0.093, 0.052, 0.016);
  const pinna = b.bake(parent);
  pinna.position.set(0.199 * s, 0.225, 0);
  return pinna;
}
export const dozing = gradual(function* (w, x, z, yaw = 0.37) {
  w.material.fragmentShader = w.material.fragmentShader.replace(
    'base*=.78+.48*edge+.14*noise(loc.xy*160.);',
    pelt,
  );
  const pillow = new Parts(w);
  pillow.at(x, 0, z, [0, yaw, 0], () => {
    pillow.ball(velvet(0x3b2024), 0, 0.132, 0, 1.178, 0.167, 0.738, null, 32);
    pillow.ball(knit(0x77403b), 0, 0.188, 0, 1.15, 0.168, 0.696, null, 32);
    for (let i = 0; i < 55; i++) {
      const a = (i * 2 * PI) / 55,
        b = ((i + 1) * 2 * PI) / 55;
      pillow.rod(gold, [cos(a) * 1.161, 0.18, sin(a) * 0.716], [cos(b) * 1.161, 0.18, sin(b) * 0.716], 0.015);
    }
    pillow.ball(velvet(0x59262a), 0, 0.303, 0, 0.989, 0.061, 0.561, null, 24);
  });
  pillow.bake();
  const body = new Parts(w);
  body.ball(coat(tabby.color, 3), 0.182, 0.317, -0.082, 0.727, 0.411, 0.499, [0.093, -0.143, 0], 32);
  body.ball(tabby, 0.506, 0.242, 0.096, 0.381, 0.273, 0.373, null, 24);
  body.ball(cream, 0.109, 0.194, 0.121, 0.512, 0.168, 0.301, null, 24);
  const torso = body.bake();
  torso.position.set(x, 0.313, z);
  torso.rotation.y = yaw;
  yield;
  const paws = [];
  for (let i = 0; i < 2; i++) {
    const feet = new Parts(w);
    feet.ball(tabby, -0.541 + 0.231 * i, 0.121, 0.221, 0.257, 0.118, 0.199, [0, 0.354, 0], 20);
    feet.ball(cream, -0.661 + 0.232 * i, 0.095, 0.342, 0.163, 0.094, 0.141, null, 16);
    for (const s of sides)
      feet.ball(cream, -0.663 + 0.232 * i + 0.069 * s, 0.085, 0.414, 0.065, 0.064, 0.074);
    paws.push(feet.bake(torso));
  }
  // The paw pivots and slides relative to the shoulder as the foreleg
  // extends. Fit the segment to both joints, including during a swipe.
  const limb = new Parts(w);
  limb.ball(tabby, 0, 0, 0, 0.123, 0.59, 0.116, null, 18);
  const foreleg = limb.bake(torso);
  const up = vec(0, 1, 0),
    shoulder = vec(-0.348, 0.252, 0.112),
    arm = vec();
  const bib = new Parts(w);
  bib.ball(tabby, 0, 0, -0.034, 0.317, 0.325, 0.301, null, 24);
  bib.ball(cream, 0, -0.043, 0.128, 0.256, 0.281, 0.152, null, 24);
  const neck = bib.bake(torso);
  const head = new Parts(w);
  head.ball(coat(tabby.color, 4), 0, 0, 0, 0.392, 0.342, 0.321, null, 32);
  head.ball(cream, 0, -0.134, 0.157, 0.34, 0.18, 0.177, null, 24);
  const lids = [],
    fans = [];
  for (const s of sides) {
    head.ball(cream, 0.098 * s, -0.125, 0.28, 0.123, 0.089, 0.072, null, 20);
    head.ball(0x6d1c17, 0.048 * s, -0.179, 0.331, 0.042, 0.009, 0.009, [0, 0, 0.33 * s]);
    const lid = new Parts(w);
    lid.curve(
      0x351c23,
      [
        [s * 0.066, -0.011, 0.328],
        [s * 0.132, -0.04, 0.321],
        [s * 0.188, -0.037, 0.29],
        [s * 0.246, 0.003, 0.254],
      ],
      0.013,
      false,
      13,
      6
    );
    lids.push(lid);
    const fan = new Parts(w);
    fans.push(fan);
    for (let j = 0; j < 3; j++) {
      const y = -0.033 * j;
      fan.rod(0xffdab7, [0, y, 0], [s * (0.293 + j * 0.021), y + 0.083 - 0.049 * j, 0.064], 0.0051, 5, 0.27);
    }
  }
  head.polygon(
    0xb85e52,
    [
      [-0.052, -0.097],
      [0.051, -0.097],
      [0, -0.151],
    ],
    0.352,
    0.016,
    0.01
  );
  head.ball(0x54221c, 0, -0.157, 0.341, 0.009, 0.027, 0.011);
  const face = head.bake(torso);
  face.name = 'Tabby';
  face.position.set(-0.476, 0.37, 0.143);
  face.rotation.set(0.159, -0.19, -0.221);
  yield;
  const ears = sides.map((s) => ear(w, face, s));
  const whiskers = fans.map((a, i) => {
    const fan = a.bake(face);
    fan.position.set(sides[i] * 0.142, -0.117, 0.323);
    return fan;
  });
  const closed = lids.map((l) => l.bake(face));
  const pupils = [];
  const eyes = sides.map((s) => {
    const b = new Parts(w);
    b.ball(0x391923, 0, 0, 0, 0.095, 0.075, 0.021, null, 20);
    b.ball(lit(0xadac55, 0.15), 0, 0, 0.009, 0.083, 0.063, 0.021, null, 20);
    // Keep the firelight on the cornea while the pupil tracks the visitor.
    const iris = new Parts(w);
    iris.ball(0x111824, 0, 0, 0, 0.047, 0.059, 0.015, null, 20);
    b.ball(lit(0xffedcf, 1.93), -0.023, 0.031, 0.036, 0.014, 0.015, 0.006);
    b.ball(lit(0xffdb8c, 0.87), 0.017, -0.016, 0.037, 0.006, 0.006, 0.004);
    const eye = b.bake(face);
    eye.position.set(0.157 * s, -0.01, 0.293);
    eye.rotation.y = s * 0.334;
    pupils.push(iris.bake(eye));
    return eye;
  });
  const throat = new Parts(w);
  throat.ball(0x441121, 0, -0.5, 0, 0.113, 0.53, 0.053, null, 24);
  throat.ball(0x230f1c, 0, -0.44, 0.018, 0.098, 0.45, 0.047, null, 24);
  const mouth = throat.bake(face);
  mouth.position.set(0, -0.168, 0.321);
  const teeth = new Parts(w);
  for (const s of sides) teeth.cyl(0xffe4b9, s * 0.071, -0.213, 0.369, 0.003, 0.059, null, 10, 4.38);
  const canines = teeth.bake(face);
  const chin = new Parts(w);
  chin.ball(cream, 0, -0.053, 0.149, 0.142, 0.082, 0.118, null, 24);
  chin.ball(cream, 0, -0.022, 0.066, 0.12, 0.094, 0.137, null, 20);
  for (const s of sides) chin.cyl(0xffebbf, s * 0.069, -0.003, 0.222, 0.011, 0.05, null, 10, 0.22);
  const lower = chin.bake(face);
  lower.position.set(0, -0.174, 0.117);
  const pink = new Parts(w);
  pink.ball(0xef7474, 0, 0.061, 0, 0.062, 0.086, 0.024, null, 20);
  pink.ball(0xf48281, 0, 0.125, 0.009, 0.057, 0.034, 0.022, null, 18);
  pink.ball(0xb44158, 0, 0.077, 0.023, 0.004, 0.056, 0.003);
  const tongue = pink.bake(face);
  yield;
  // A tapered, striped tail curled over the sleeping paws.
  const tail = new Parts(w);
  const path = [
    [0.776, 0.284, -0.153],
    [0.861, 0.234, 0.083],
    [0.75, 0.148, 0.334],
    [0.369, 0.111, 0.494],
    [0.031, 0.098, 0.489],
    [-0.21, 0.13, 0.452],
  ];
  const spline = tail.curve(tabby, path, 0.098, false, 35, 9);
  for (let i = 0; i < 7; i++) {
    const a = 0.085 + i * 0.126;
    const band = [0, 0.024, 0.048].map((u) => spline.getPointAt(a + u).toArray());
    tail.curve(stripe, band, 0.101, false, 4, 9);
  }
  tail.ball(cream, -0.193, 0.13, 0.45, 0.143, 0.088, 0.096, [0, -0.12, -0.18]);
  const curl = tail.bake(torso);
  // A little wandering snow crystal gives the eyes and paws one target.
  const mote = new Parts(w);
  const ice = lit(0xffdf9b, 2.74);
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3;
    const arm = (r, d) => [r * cos(a) - d * sin(a), r * sin(a) + d * cos(a), 0];
    mote.rod(ice, [0, 0, 0], arm(0.058, 0), 0.0034, 5);
    for (const s of sides) mote.rod(ice, arm(0.026, 0), arm(0.042, 0.013 * s), 0.0023, 5);
  }
  mote.glow(0, 0, 0, 0.216, 0xffcd67, 1.244, 0, 0.49);
  const crystal = mote.bake(torso);
  yield;
  const visitor = lightVisitor(w, torso);
  yield;
  const gaze = vec(),
    inverse = face.quaternion.clone();
  const cycle = tabbyPerformance(w.models.nets, w.seed);
  w.begin = (t, length) => (cycle.begin(t, length, w.take.sound), cycle.pose(t).start);
  w.simulations.push((_dt, air, time) => cycle.step(time, air));
  w.updates.push((t) => {
    const p = (w.catState = cycle.pose(t));
    w.dreaming?.(p, t);
    const breath = sin(t * 2.516 * p.breath + 0.38 * sin(t * 0.461));
    const lift = p.up * 0.306 + p.height * 0.052;
    torso.scale.y = 1 + 0.021 * breath;
    neck.position.set(-0.373, 0.311 + 0.426 * lift, 0.077);
    neck.scale.y = 1 + 1.27 * lift;
    for (let i = 0; i < paws.length; i++) {
      const pad = Math.max(0, sides[i] * p.knead);
      const bat = i === 0 ? p.reach : 0;
      const rub = i === 0 ? p.rub : 0;
      paws[i].position.set(
        -p.paw * 0.112 - 0.106 * pad - 0.203 * bat + 0.137 * rub,
        0.007 * p.paw + 0.089 * pad + 0.195 * bat + 0.219 * rub,
        0.088 * p.paw + 0.088 * pad + 0.182 * bat + 0.082 * rub
      );
    }
    arm.set(-0.519, 0.119, 0.236).add(paws[0].position).sub(shoulder);
    foreleg.position.copy(shoulder).addScaledVector(arm, 0.5);
    foreleg.scale.y = arm.length();
    foreleg.quaternion.setFromUnitVectors(up, arm.normalize());
    visitor(p.toy === null ? { mote: 0 } : p, t);
    crystal.visible = p.toy === 0 && p.mote > 0.005;
    if (crystal.visible) {
      crystal.position.set(p.moteX, p.moteY, p.moteZ);
      crystal.rotation.z = t * 1.76 + p.reach * 0.34;
      crystal.scale.setScalar(p.mote * (1 + shimmer.radius * w.air.accent.glint));
    }
    face.position.set(-0.476 - 0.024 * p.up, 0.37 + lift - 0.017 * p.nod, 0.143 - 0.047 * p.up);
    face.rotation.set(
      0.159 - 0.192 * p.up - 0.383 * p.height + 0.11 * p.nod + p.pitch,
      -0.19 + 0.245 * p.turn - 0.038 * p.up,
      -0.221 + 0.217 * p.up + 0.072 * p.roll + 0.013 * breath
    );
    // Share tracking between head and eyes. What is left after the
    // head turn is a small glance in face coordinates. A bat can pass
    // quite close, so cap the turn before the target leaves the frame.
    gaze.set(0, 0, 1);
    if (p.mote > 0) {
      gaze.set(p.moteX, p.moteY, p.moteZ).sub(face.position);
      const yaw = clamp(Math.atan2(gaze.x, gaze.z), -0.72, 0.528);
      const pitch = clamp(Math.atan2(-gaze.y, Math.hypot(gaze.x, gaze.z)), -0.349, 0.446);
      face.rotation.y = mix(face.rotation.y, yaw, 0.76 * p.mote);
      face.rotation.x = mix(face.rotation.x, pitch, 0.61 * p.mote);
      gaze.applyQuaternion(inverse.copy(face.quaternion).invert()).normalize();
    }
    for (let i = 0; i < 2; i++) {
      const s = sides[i];
      const squint = p.eyes * (1 + 0.11 * s * p.turn);
      const glance = Math.tanh(gaze.x * 4.37) * p.mote;
      const high = Math.tanh(gaze.y * 3.45) * p.mote;
      pupils[i].position.set(-s * 0.011 + 0.024 * glance, 0.002 + 0.011 * high, 0.021);
      pupils[i].scale.set(1 - 0.157 * p.mote - 0.17 * Math.abs(glance), 1 - 0.186 * p.mote, 1);
      eyes[i].position.x = 0.157 * s;
      eyes[i].visible = squint > 0.149;
      eyes[i].scale.y = Math.max(0.015, squint);
      closed[i].visible = squint <= 0.149;
      closed[i].rotation.x = -0.047 * p.spread;
      whiskers[i].rotation.z = s * (0.222 * p.spread + 0.031 * breath - 0.06 * p.nod);
      whiskers[i].rotation.y = s * 0.237 * p.spread;
      // A larger chord can catch one ear without waking the cat.
      const listen = (0.071 * p.up + 0.211 * w.stroke.spark) * w.stroke.part(2, 0.151, i * 0.5);
      ears[i].rotation.set(
        listen + 0.078 + 0.15 * p.spread + 0.063 * p.ear,
        -s * (0.09 + 0.28 * p.spread - 0.176 * p.turn),
        s * (-0.183 + 0.117 * p.up - 0.346 * p.spread + (0.304 - 0.128 * s) * p.ear)
      );
    }
    const o = p.jaw + 0.101 * p.lick;
    lower.rotation.x = 0.734 * o;
    lower.position.y = -0.18 - 0.067 * o;
    lower.visible = o > 0.017;
    // Keep the upper lip fixed under the nose. The throat spans the
    // hinge opening and the tongue rolls forward as the jaw closes.
    mouth.visible = o > 0.024;
    mouth.scale.set(0.82 + 0.18 * o, 0.013 + 0.262 * o, 1);
    mouth.rotation.x = 0.149 * o;
    canines.visible = o > 0.294;
    tongue.visible = p.jaw > 0.137 || p.lick > 0.015;
    const curlUp = smooth(0.13, 0.86, p.jaw);
    tongue.scale.set(0.64 + 0.36 * curlUp, Math.max(0.028, 0.893 * curlUp + 0.78 * p.lick), 1);
    tongue.rotation.set(-0.224 + 0.42 * p.lick, 0.12 * p.turn, 0.36 * p.lick - 0.08 * p.turn);
    tongue.position.set(0.022 * p.lick, -0.195 - 0.216 * p.jaw, 0.379 - 0.031 * p.jaw + 0.009 * p.lick);
    curl.rotation.x = 0.014 * cos(t * 0.581) + 0.059 * p.paw * sin(t * 5.1) + 0.087 * p.ear + p.tail;
    curl.rotation.y = -0.057 * p.paw;
  });
  return face;
});
