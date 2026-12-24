// A few painted wing beats as rows of a texture, for creatures that are drawn
// only in a shader: beatOf(row, beats) gives the stroke at the root in radians,
// the stroke a little later (for the tip) and the height of the body, -1..1.
import * as T from 'three';
import { BeatShape, wingbeats } from './fliers.js';
import { STEPS } from './wingbeat.js';

export const BEATS_GLSL = `
uniform highp sampler2D beatRows;
vec3 beatOf(int row,float beats){
  float t=fract(beats)*${STEPS}.;
  int k=int(floor(t))%${STEPS};
  return mix(texelFetch(beatRows,ivec2(k,row),0),texelFetch(beatRows,ivec2((k+1)%${STEPS},row),0),fract(t)).xyz;
}
`;

// Call after the scene has set w.dispose.
export function beatRows(w, kinds, seed = 0) {
  const data = new Float32Array(STEPS * kinds.length * 4),
    wings = wingbeats(w);
  kinds.forEach((kind, row) => {
    const shape = new BeatShape(wings, kind, seed + row);
    const angle = (phase) => shape.middle + shape.half * shape.stroke(phase);
    for (let k = 0; k < STEPS; k++) {
      const phase = k / STEPS;
      data.set([angle(phase), angle(phase - 0.11), shape.rise(phase), 0], 4 * (STEPS * row + k));
    }
  });
  const texture = new T.DataTexture(data, STEPS, kinds.length, T.RGBAFormat, T.FloatType);
  texture.needsUpdate = true;
  w.uniforms.beatRows = { value: texture };
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
}
