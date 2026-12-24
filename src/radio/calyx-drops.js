import * as T from 'three';
import { TAU, clamp, smooth } from '../random.js';
import { uniform } from '../world.js';
import { batch } from './stage.js';
import { each } from './calyx-tale.js';
import { pond } from './calyx-flight.js';
import { light } from './calyx-light.js';
import { drops } from './calyx-water.js';

// The rings on the water have a cause. A bead of dew swells at the tip of a
// petal, lets go on the beat, falls, and where it strikes a thin jet stands up
// with a few specks round it, and falls back. All of it is staging; only the spring of the
// petal it left is recorded (Flight.dip).
// The first piece of each splash is the jet.
const crown = 5,
  all = drops * (1 + crown),
  g = 17,
  swell = 0.32;

export function dew(w, flight) {
  const u = w.uniforms;
  const { rng } = w;
  const at = Array.from({ length: all }, () => new T.Vector4(0, -99, 0, 0));
  const way = Array.from({ length: all }, () => new T.Vector4(0, 1, 0, 1));
  u.bead_ = uniform(at);
  u.beadWay_ = uniform(way);
  batch(
    w,
    new T.SphereGeometry(1, 12, 8),
    all,
    /* glsl */ `
    vec4 b=bead_[idx],v=beadWay_[idx];
    vec3 along=v.xyz,side=normalize(cross(along,abs(along.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),other=cross(side,along);
    // What moves fast is drawn out along its way, to a thin tail: a falling
    // drop, not a bead of one width.
    float tail=1.-.75*smoothstep(1.3,2.2,v.w)*max(0.,-position.y);
    p=b.xyz+b.w*((side*position.x+other*position.z)*tail+along*position.y*v.w);
    paint=normalize(side*position.x+other*position.z+along*position.y/v.w);
    if(b.w<=0.)p=vec3(0.,-99.,0.);
  `,
    {
      code: `uniform vec4 bead_[${all}],beadWay_[${all}];`,
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 n=normalize(paint),eye=normalize(cameraPosition-at),lamp=lampAt(at);
      float rim=pow(1.-sat(dot(n,eye)),3.);
      // Water: dark, a little of the light of the flower low in it, one glint.
      vec3 c=vec3(.03,.06,.11)+lamp*(.14+.45*pow(sat(-n.y*.8+.3),2.))+vec3(.16,.24,.45)*rim;
      c+=vec3(1.1,1.2,1.4)*pow(sat(dot(reflect(-eye,n),normalize(vec3(-.3,.8,.4)))),40.);
      c+=warm*.8*pow(sat(dot(reflect(-eye,n),normalize(flame-at))),30.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  const falls = u.drops_.value;
  const list = Array.from({ length: drops }, () => ({
    age: -1,
    ring: -1,
    bird: 0,
    power: 0,
    fall: 1,
    from: new T.Vector3(),
    out: new T.Vector3(),
    // Each speck of the splash: heading, speed out, speed up, size.
    spray: Array.from({ length: crown }, () => new Float64Array(4)),
  }));
  let next = 0;
  const hang = (d) => {
    const t = flight.tips[d.bird];
    d.from.set(t.x, t.y - 0.05, t.z);
  };
  // A petal we can see: the outer row while it is there, else the next.
  const pick = (camera) => {
    const az = Math.atan2(camera.position.z, camera.position.x);
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < each; k++) {
        const j = (next * 3 + k) % each,
          i = row * each + j,
          b = flight.birds[i];
        if (
          flight.tale.t[i] === 0 &&
          Math.cos(b.seat - az) > 0.15 &&
          list.every((d) => d.age < 0 || d.bird !== i || d.age > 1.2)
        )
          return i;
      }
    return -1;
  };
  return {
    beat(pulse, camera) {
      const i = pick(camera);
      if (i < 0) return;
      const k = next++ % drops,
        d = list[k];
      d.age = 0;
      d.bird = i;
      d.power = 0.6 + 0.7 * pulse;
      d.ring = -1;
      for (const s of d.spray) {
        s[0] = TAU * rng();
        s[1] = 0.4 + 0.6 * rng();
        s[2] = 1.3 + 1.6 * rng() * rng();
        s[3] = 0.011 + 0.014 * rng();
      }
      hang(d);
    },
    step(dt) {
      for (const d of list) {
        if (d.age < 0) continue;
        const before = d.age;
        d.age += dt;
        if (d.age < swell) hang(d);
        else if (before < swell) {
          hang(d);
          const b = flight.birds[d.bird];
          d.out.set(0.4 * Math.cos(b.seat), 0, 0.4 * Math.sin(b.seat));
          d.fall = Math.sqrt((2 * Math.max(0.12, d.from.y - pond)) / g);
          // Freed of the weight, the petal springs up.
          flight.dip(d.bird, -0.14);
        }
        d.ring = d.age - swell - d.fall;
        if (d.ring > 6) d.age = d.ring = -1;
      }
    },
    // Places the beads and the rings at a moment between two steps.
    read(f, dt = 1 / 30) {
      for (let k = 0; k < drops; k++) {
        const d = list[k],
          n = k * (1 + crown);
        const age = d.age < 0 ? -1 : d.age - (1 - f) * dt,
          gone = age - swell,
          hit = gone - d.fall;
        const bead = at[n],
          to = way[n];
        bead.set(0, -99, 0, 0);
        to.set(0, -1, 0, 1);
        if (age >= 0 && hit < 0) {
          const q = Math.max(0, gone),
            r = 0.055 * smooth(0, swell, age),
            y = d.from.y - r;
          if (gone < 0) {
            bead.set(d.from.x, y, d.from.z, r);
            to.w = 1.25;
          } else {
            bead.set(
              d.from.x + d.out.x * q,
              y - (y - pond) * (q / d.fall) ** 2,
              d.from.z + d.out.z * q,
              0.05,
            );
            const l = Math.hypot(d.out.x, g * q, d.out.z);
            to.set(d.out.x / l, (-g * q) / l, d.out.z / l, 1.25 + 0.2 * Math.min(8, g * q));
          }
        }
        const x = d.from.x + d.out.x * d.fall,
          z = d.from.z + d.out.z * d.fall;
        for (let j = 0; j < crown; j++) {
          const s = d.spray[j],
            bit = at[n + 1 + j];
          bit.set(0, -99, 0, 0);
          if (age < 0 || hit <= 0) continue;
          if (j === 0) {
            // The jet stands on the water and sinks back into it.
            const tall = 2.9 * hit - 0.5 * g * hit * hit;
            if (tall <= 0) continue;
            const thick = 0.026 * clamp(tall * 12);
            bit.set(x, pond + tall / 2, z, thick);
            way[n + 1].set(0, 1, 0, Math.max(1, tall / 2 / Math.max(1e-3, thick)));
            continue;
          }
          const reach = 0.09 + s[1] * hit,
            up = s[2] * hit - 0.5 * g * hit * hit;
          if (up < -0.04) continue;
          bit.set(
            x + Math.cos(s[0]) * reach,
            pond + up,
            z + Math.sin(s[0]) * reach,
            s[3] * clamp(1 + up * 20),
          );
          const vx = Math.cos(s[0]) * s[1],
            vy = s[2] - g * hit,
            vz = Math.sin(s[0]) * s[1],
            l = Math.hypot(vx, vy, vz);
          way[n + 1 + j].set(vx / l, vy / l, vz / l, 1 + 0.35 * l);
        }
        // The ring starts where and when the drop lands.
        falls[k].set(x, z, d.age >= 0 && hit >= 0 ? hit : -1, d.power);
      }
    },
  };
}
