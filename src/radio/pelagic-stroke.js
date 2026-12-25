// The strokes of the rays and turtles of the manta scene: each animal's beat
// painted by a network (sea.js: the manta's wing tip and the young turtle's
// front flippers), laid on the angle the shapes already turn. It stands at 1,
// the top of the stroke, where their sine did, and the scene keeps the reach
// and the pace. Shader and scripts read the same 32 samples.
import * as T from 'three';
import { around } from './sea.js';

const STEPS = 32,
  TAU = 2 * Math.PI,
  STEP = 0.2; // radians either side, for the speed of a stroke

// Two individuals of each, so that two in the picture do not beat alike.
export function strokes(gaits) {
  // each between -1 and 1, so that the shapes keep the reach they had
  const reach = (curve) => {
    const low = Math.min(...curve),
      high = Math.max(...curve);
    return Float32Array.from(curve, (v) => (2 * (v - low)) / Math.max(0.05, high - low) - 1);
  };
  const curves = [
    ...[0, 1].map((n) => reach(gaits.ray({ seed: gaits.seed + 17 + 31 * n }).tip)),
    ...[0, 1].map((n) => reach(gaits.turtle({ seed: gaits.seed + 5 + 29 * n }).elevation)),
  ];
  const table = Array.from({ length: STEPS }, (_, k) => new T.Vector4(...curves.map((c) => around(c, k / STEPS - 0.25))));
  // turtle: false for a ray. who: which of the two.
  function at(turtle, who, angle) {
    const x = ((((angle / TAU) % 1) + 1) % 1) * STEPS,
      i = Math.floor(x) % STEPS,
      f = x - Math.floor(x),
      j = (turtle ? 2 : 0) + who;
    return (1 - f) * table[i].getComponent(j) + f * table[(i + 1) % STEPS].getComponent(j);
  }
  const speed = (turtle, who, angle) =>
    Math.max(-1.2, Math.min(1.2, (at(turtle, who, angle + STEP) - at(turtle, who, angle - STEP)) / (2 * STEP)));
  return { table, at, speed };
}

export const strokeGLSL = /* glsl */ `
uniform vec4 beats[${STEPS}];
int beatOne=0; // which of the two this animal is
float beatAt(int j,float angle){
  float x=fract(angle/${TAU.toFixed(7)})*${STEPS}.;
  int i=int(x)%${STEPS};
  return mix(beats[i][j],beats[(i+1)%${STEPS}][j],fract(x));
}
float rayBeat(float angle){return beatAt(beatOne,angle);}
float turtleBeat(float angle){return beatAt(2+beatOne,angle);}
float turtleSpeed(float angle){return clamp((turtleBeat(angle+${STEP})-turtleBeat(angle-${STEP}))*${(1 / (2 * STEP)).toFixed(4)},-1.2,1.2);}
// A turtle is lifted as its flippers go down.
float turtleLift(vec4 how){return -how.w*.03*turtleBeat(how.z-.9);}
`;
