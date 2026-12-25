// The weight of the great fox on the land: it comes down on the snow and throws
// it, presses a bed where it bows, kicks off again, and lights what it stands on.
// The snow's ring and the dip of the landing are answers of the contact
// network (recorded human landings); the thrown clumps and prints are physics
// and drawing by hand.
import * as T from 'three';
import { shader, uniform } from '../world.js';
import { stageGLSL } from './stage.js';
import { Contact } from './contact.js';
import { landGLSL } from './polar-land.js';
import { clamp } from '../random.js';

// When it leaves the air (meet act, seconds), how high it was, and gravity.
export const drop = { from: 3.9, at: 4.75, high: 1.2 };
const g = (2 * drop.high) / (drop.at - drop.from) ** 2;
const chunks = 120,
  pads = 12,
  fall = 5.5;

export function greatWeight(w, tale, models) {
  const u = w.uniforms,
    { rng } = w;
  const touch = (w.touch = new Contact(models, w.seed, u));
  u.pads = uniform(Array.from({ length: pads }, () => new T.Vector4(0, 0, 0, 1e9)));
  const e = touch.land('great', { speed: Math.sqrt((2 * drop.high) / 5), size: 5, g });
  const o = new Float64Array(4),
    deep = Math.max(...Array.from({ length: 48 }, (_, i) => -e.at((i / 47) * e.duration, o)[0]));
  // It folds its legs under the blow and rises again.
  tale.dip = (age) => (age < 0 ? 0 : clamp(-e.stand(age, o)[0] / deep));

  // Clumps of snow: a lumpy stone, thrown, falling, lying, sinking in.
  const lump = new T.IcosahedronGeometry(1, 0),
    at = lump.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const h = Math.sin(at.getX(i) * 12.9 + at.getY(i) * 78.2 + at.getZ(i) * 37.7);
    const k = 1 + 0.35 * h;
    at.setXYZ(i, at.getX(i) * k, at.getY(i) * k * 0.55, at.getZ(i) * k * 0.8);
  }
  lump.computeVertexNormals();
  const material = shader(
    u,
    /* glsl */ `
    varying vec3 n,at;
    void main(){
      vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
      at=p.xyz;n=normalize(mat3(instanceMatrix)*normal);
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
    /* glsl */ `
    ${stageGLSL}
    ${landGLSL}
    uniform vec4 great;
    varying vec3 n,at;
    void main(){
      vec3 m=normalize(n);
      vec3 c=mix(vec3(.025,.045,.1),vec3(.17,.25,.42),.5+.5*m.y)+sheen.rgb*sheen.w*.5*sat(m.y);
      vec3 l=great.xyz-at;
      c+=aurora(.1)*great.w*(.1+.35*sat(dot(m,normalize(l))))/(1.+.05*dot(l,l));
      gl_FragColor=vec4(c,1.);
    }`,
  );
  const snow = new T.InstancedMesh(lump, material, chunks);
  snow.frustumCulled = false;
  const bits = Array.from({ length: chunks }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    r: 0,
    size: 0,
    floor: 0,
    spin: rng() * 6,
  }));
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    s = new T.Vector3(),
    axis = new T.Vector3(0.6, 0.3, 0.74).normalize(),
    none = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < chunks; i++) snow.setMatrixAt(i, none);
  w.scene.add(snow);
  const { dispose } = w;
  w.dispose = () => {
    lump.dispose();
    material.dispose();
    snow.dispose();
    touch.strip.dispose();
    dispose?.call(w);
  };

  let next = 0,
    printed = 0;
  // Snow blown off from under one paw; way leans the throw along x.
  function burst(x, z, many, power, way, floor = 0) {
    for (let k = 0; k < many; k++) {
      const b = bits[next++ % chunks],
        a = rng() * 6.283,
        out = (0.5 + 1.8 * rng()) * power;
      b.p.set(x + 0.25 * Math.cos(a), floor + 0.05, z + 0.2 * Math.sin(a));
      b.floor = floor;
      // Toward the viewer: the water behind would not catch them.
      b.v.set(out * Math.cos(a) + way, (0.8 + 2.4 * rng()) * power, 0.6 * out * Math.abs(Math.sin(a)));
      b.size = 0.02 + 0.09 * rng() ** 3;
      b.r = 0;
    }
  }
  const print = (x, z, long, t) => u.pads.value[printed++ % pads].set(x, z, long, t);
  // Every paw of the great fox: press, ring and throw.
  function paws(t, many, power, way, long, only = 0) {
    const { legs } = tale.big;
    for (let i = only; i < 4; i++) {
      const x = legs[i][18],
        z = legs[i][20];
      print(x, z, long, t);
      burst(x, z, many, power, way);
      touch.mark([x, 0, z], 0.13 * power, 1.3, e, 5, t);
    }
  }

  const h3 = [0, 0, 0];
  let was = 0,
    act = '';
  w.simulations.push((dt) => {
    const t = tale.time,
      age = tale.age;
    if (tale.act !== act) {
      act = tale.act;
      was = 0;
    }
    touch.step(t, w.foresight.calm);
    // It stands on the snow as dented as the snow now is.
    let sink = 0;
    for (const leg of tale.big.legs) {
      touch.touched(leg[18], 0, leg[20], t, h3);
      sink += (h3[0] + h3[1]) / 4;
    }
    tale.sink = act === 'meet' && age > drop.at && !tale.route ? Math.min(0, sink) : 0;
    if (act === 'meet') {
      const past = (s) => was < s && age >= s;
      if (past(drop.at)) paws(t, 4, 1, 0, 0.5);
      // It bows: the forearms lie down in the snow.
      if (past(6.6))
        for (let i = 0; i < 2; i++) {
          const leg = tale.big.legs[i];
          print((leg[9] + leg[18]) / 2, leg[20], 1.15, t);
          burst(leg[18], leg[20], 4, 0.45, 0.5);
        }
      if (!tale.big.gait && past(12)) paws(t, 6, 1.25, -1.4, 0.62, 2);
    }
    // Its bounds throw snow and spray from whatever it stands on. Only the
    // first push is on the snow by the shore, where a print stays.
    for (const { kind, bound } of tale.events) {
      const hind = kind === 'off';
      if (hind && !bound) paws(t, 6, 1.25, -1.4, 0.62, 2);
      else
        for (let i = hind ? 2 : 0; i < (hind ? 4 : 2); i++) {
          const leg = tale.big.legs[i];
          // (not behind the range, where nobody can see it)
          if (leg[19] > -2) burst(leg[18], leg[20], 9, hind ? 0.9 : 1.2, hind ? -1 : 0.8, leg[19]);
        }
    }
    tale.events.length = 0;
    was = age;
    const slow = w.foresight.calm ? 0.5 : 1;
    for (let i = 0; i < chunks; i++) {
      const b = bits[i];
      if (!b.size) continue;
      const h = dt * slow;
      if (b.p.y > b.floor + b.size * 0.3 || b.v.y > 0) {
        b.v.y -= fall * h;
        b.p.addScaledVector(b.v, h);
        b.spin += 3 * h;
      } else {
        // It lies where it fell and the snow takes it back.
        b.r += h;
        b.p.y = b.floor + b.size * (0.2 - 1.1 * clamp((b.r - 0.6) / 3.4));
        b.v.y = 0;
        if (b.r > 4) b.size = 0;
      }
      q.setFromAxisAngle(axis, b.spin + i);
      m.compose(b.p, q, s.setScalar(b.size));
      snow.setMatrixAt(i, m);
    }
    snow.instanceMatrix.needsUpdate = true;
  });
}
