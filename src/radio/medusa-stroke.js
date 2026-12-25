// The stroke of the large bells in the scene, painted by the network fitted to filmed
// moon jellies (training/sea.md): a few individuals, each a table the card
// reads. It gives the outline through the squeeze and the refill, the margin
// coming after, and when in the stroke the jelly is thrown up and settles. How
// far that carries it, and how often it beats, are the scene's. The small ones
// (medusa-small.js) share the table.
import * as T from 'three';
import { uniform } from '../world.js';
import { BELL_ROWS, COURSES, small, WIDE } from './medusa-small.js';

const STEPS = 32,
  POINTS = 12,
  WHO = 4;

// The outline is read from twelve points marked on film: drawn large, what one
// point stands out from its neighbours reads as a knob, so it is faired twice.
function fair(row) {
  let out = Array.from(row);
  for (let pass = 0; pass < 2; pass++)
    out = out.map((v, i) => (i < 2 || i >= out.length - 2 ? v : 0.25 * out[i - 2] + 0.5 * v + 0.25 * out[i + 2]));
  return out;
}

// Columns 0 to 11: from the top of the bell to its margin, out and down, then
// the same on average. Column 12: how far contracted, how high it has been
// thrown (-1 to 1), and the phase of the deepest squeeze.
export function strokes(gaits) {
  const wide = WIDE,
    data = new Float32Array(4 * wide * (BELL_ROWS + 2 * COURSES));
  small(gaits, data);
  for (let who = 0; who < WHO; who++) {
    const jelly = gaits.jelly({ seed: gaits.seed + 31 * who }),
      rows = Array.from({ length: STEPS }, (_, k) => fair(jelly.profile(undefined, k / STEPS))),
      climb = Array.from({ length: STEPS }, (_, k) => {
        jelly.turns = k / STEPS;
        return jelly.rise() - (jelly.perStroke * k) / STEPS;
      }),
      girth = rows.map((r) => [6, 7, 8, 9, 10, 11].reduce((sum, i) => sum + r[2 * i], 0) / 6),
      mean = (v) => v.reduce((a, b) => a + b, 0) / v.length,
      high = mean(climb),
      reach = Math.max(1e-6, ...climb.map((v) => Math.abs(v - high))),
      open = Math.max(...girth),
      shut = Math.min(...girth),
      peak = girth.indexOf(shut) / STEPS;
    for (let k = 0; k < STEPS; k++) {
      const at = 4 * wide * (who * STEPS + k);
      for (let i = 0; i < POINTS; i++)
        data.set(
          [rows[k][2 * i], rows[k][2 * i + 1], mean(rows.map((r) => r[2 * i])), mean(rows.map((r) => r[2 * i + 1]))],
          at + 4 * i,
        );
      // and how far the throw reaches for one stroke's way, held back so that
      // it never slides tail first while the bell refills
      const least = Math.min(...climb.map((v, i) => (climb[(i + 1) % STEPS] - v) * STEPS)) + jelly.perStroke,
        even = Math.max(1e-3, jelly.perStroke),
        far = (reach / even) * Math.min(1, 0.85 / Math.max(1e-3, 1 - least / even));
      data.set([(open - girth[k]) / Math.max(1e-6, open - shut), (climb[k] - high) / reach, peak, far], at + 4 * POINTS);
    }
  }
  const map = new T.DataTexture(data, wide, BELL_ROWS + 2 * COURSES, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  // contracted, thrown and the phase of the squeeze, for what is placed here
  const beat = (who, turns) => {
    const t = (turns - Math.floor(turns)) * STEPS,
      k = Math.floor(t) % STEPS,
      at = (row, c) => data[4 * (wide * (who * STEPS + (row % STEPS)) + POINTS) + c];
    return [0, 1, 2].map((c) => (c === 2 ? at(k, c) : at(k, c) + (at(k + 1, c) - at(k, c)) * (t - Math.floor(t))));
  };
  return { map, uniform: uniform(map), beat };
}

export const strokeGLSL = /* glsl */ `
uniform highp sampler2D jellies;
vec4 jellyAt(int who,int column,float turns){
  float t=fract(turns)*${STEPS}.;
  int k=int(t)%${STEPS},row=(who%${WHO})*${STEPS};
  return mix(texelFetch(jellies,ivec2(column,row+k),0),texelFetch(jellies,ivec2(column,row+(k+1)%${STEPS}),0),fract(t));
}
// contracted 0..1, thrown -1..1, phase of the squeeze
vec3 jellyBeat(int who,float turns){return jellyAt(who,${POINTS},turns).xyz;}
// How many strokes' way it is ahead of or behind a steady glide at this point of
// the stroke: its way, sent through this, goes as the filmed jelly's did.
float jellyWay(int who,float turns){vec4 b=jellyAt(who,${POINTS},turns);return b.y*b.w;}
// At s (0 top, 1 margin): how much wider than on average, and how much lower in
// half widths of the bell. Three quarters of what was filmed.
vec2 jellyBell(int who,float s,float turns){
  float c=clamp(s,0.,1.)*${POINTS - 1}.;
  int i=int(min(c,${POINTS - 2}.));
  vec4 a=mix(jellyAt(who,i,turns),jellyAt(who,i+1,turns),c-float(i));
  float wide=mix(1.,a.x/max(a.z,.05),smoothstep(0.,.2,s));
  return .75*vec2(wide-1.,a.y-a.w)+vec2(1.,0.);
}
`;
