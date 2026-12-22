import { Matrix4, Vector4 } from 'three';
import { clamp, mix, random, smooth } from '../random.js';
import { uniform } from '../world.js';

// Nine tall houses and a clock tower share an island in the harbor. Every one
// of them can leave: it lights its engine, climbs and breaks into its windows.
export const houses = 9;
export const clockTower = houses; // the last of the ten
export const floor = 0.36; // the top of the quay
export const wait = 1.05; // from the first smoke until it lifts
export const never = 1e5;

// Center, width and height, from left to right. Tall where the numbers count,
// low where the greeting stands in the sky.
const plots = [
  [-13.35, 2.3, 5.5],
  [-10.65, 2.35, 7.5],
  [-5.0, 2.7, 9.3],
  [-1.5, 3.5, 10.6],
  [2.0, 2.7, 8.5],
  [5.0, 2.5, 6.4],
  [7.85, 2.4, 5.6],
  [10.6, 2.3, 5.0],
  [13.3, 2.3, 5.7],
];
export const stand = [-7.95, floor, 0.35];
export const tall = 12.1; // the clock tower with its spire

// Which houses may stand on which plot.
const kinds = [
  ['dome', 'wedge'],
  ['wings', 'twin'],
  ['copper', 'crown'],
  ['spire'],
  ['drum', 'wedge'],
  ['twin', 'copper'],
  ['wings', 'tank'],
  ['stack', 'dome'],
  ['tank', 'wedge'],
];
export const tints = [
  0xff5d8a, 0xffa53a, 0x4fc3ff, 0xffc861, 0xff6a4a, 0x63e6b0, 0xb387ff, 0xff8fc4, 0x5aa2ff,
];

export function layout(w) {
  const rng = random(w.seed ^ 0x51c7),
    net = w.models.nets.skyline;
  const shift = Math.floor(rng() * tints.length);
  return plots.map(([x, wide, high], k) => {
    const v = net.sample(rng, 0.23);
    return {
      x,
      wide,
      deep: 2.1 + 0.25 * v[1],
      high: high * (1 + 0.045 * v[2]),
      kind: kinds[k][Math.floor((((rng() + 0.35 * v[4]) % 1) + 1) % 1 * kinds[k].length)],
      tint: k === 3 ? 0xffc861 : tints[(k + shift) % tints.length],
      // Never the same walls next door.
      stone: (2 * k + shift) % 5,
      salt: Math.floor(rng() * 900) + 20 * k,
    };
  });
}

// Smoke, sparks, flames and flying windows all know the way of every tower:
// seconds are counted from midnight, so they stay exact through a long day.
export const planGLSL = /* glsl */ `
uniform vec4 pad[${houses + 1}];
uniform vec4 flight[${houses + 1}];
uniform vec4 act;
#define since act.x
// Where the foot of tower k is, t seconds after midnight.
vec3 wayUp(int k,float t){
  vec4 f=flight[k];
  float s=clamp((t-f.x-${wait.toFixed(2)})/(f.y-f.x-${wait.toFixed(2)}),0.,1.);
  float u=pow(s,2.1);
  return vec3(mix(pad[k].x,f.z,smoothstep(.22,1.1,s)/.9446),${floor.toFixed(2)}+u*(f.w-${floor.toFixed(2)}-.5*pad[k].y),pad[k].w+u*2.2);
}
`;

export function plan(w, blocks) {
  const pads = blocks.map((b) => new Vector4(b.x, b.high, b.wide, 0));
  pads.push(new Vector4(stand[0], tall, 2, stand[2]));
  const flights = pads.map(() => new Vector4(never, never + 9, 0, 9));
  // Seconds since midnight, since the year was called, since the way home,
  // and how high the island floats.
  const act = new Vector4(-99, -99, -99, 0);
  w.uniforms.pad = uniform(pads);
  w.uniforms.flight = uniform(flights);
  w.uniforms.act = uniform(act);
  // The island may turn and lean as well: its place in the world, and the way back.
  w.uniforms.ground = uniform(new Matrix4());
  w.uniforms.grounded = uniform(new Matrix4());
  return {
    pads,
    flights,
    act,
    clear() {
      for (const f of flights) f.set(never, never + 9, 0, 9);
    },
    // The same path as in the shaders, for the houses themselves.
    way(k, t, out) {
      const f = flights[k],
        p = pads[k];
      const s = clamp((t - f.x - wait) / (f.y - f.x - wait)),
        u = s ** 2.1;
      out[0] = mix(p.x, f.z, smooth(0.22, 1.1, s) / 0.9446);
      out[1] = floor + u * (f.w - floor - 0.5 * p.y);
      out[2] = p.w + u * 2.2;
      return s;
    },
  };
}
