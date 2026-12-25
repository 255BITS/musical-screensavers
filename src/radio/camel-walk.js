// The caravan's walk comes from the gait network's camels (training/gait.md):
// one stride each of two individuals, painted once into a small table that the
// vertex shader reads by the ground each camel has covered. Planted feet go
// back at exactly that rate, so they stay where they were put.
import * as T from 'three';
import { mix, smooth } from '../random.js';

// Height of the withers in the model's units, and how much of the recorded
// step a camel takes at this slow pace.
export const WITHERS = 1.8,
  STEP = 0.72;
const PHASES = 32,
  ROWS = 5;

// The network's feet, on the bones of this camel. Its painted fore knee sinks
// in the swing until the shank lies flat under the chest, for the legs here are
// longer than those of the plates. The foot keeps its place along the ground
// and its moment; it is lifted a little less, and the knee is put where a
// forearm of .72 and a shank of .66 from the shoulder at 1.42 would have it.
const LIFT = 1.3;
function carried(leg, fore) {
  const [kx, ky] = leg.knee;
  if (!fore) return [leg.x, leg.y, kx, ky];
  const y = leg.y * (1 - 0.38 * smooth(0, 0.12, leg.y));
  const fx = leg.x * WITHERS * STEP,
    fy = y * WITHERS * LIFT - 1.34;
  const long = Math.hypot(fx, fy),
    reach = Math.min(1.375, long);
  const a = (0.72 ** 2 - 0.66 ** 2 + reach ** 2) / (2 * reach),
    b = Math.sqrt(Math.max(0, 0.72 ** 2 - a ** 2));
  // Bent forward, as a knee is.
  const x = (fx * a - fy * b) / long,
    h = 1.34 + (fy * a + fx * b) / long;
  const own = smooth(0.4, 0.36, ky);
  return [leg.x, y, mix(kx, x / (WITHERS * STEP), own), mix(ky, h / WITHERS, own)];
}

// Two individuals with a full stride (some seeds paint the short, shuffling one).
export function camelTable(gaits, seed) {
  const strides = [];
  for (let k = 0; strides.length < 2 && k < 24; k++) {
    const stride = gaits.stride('walk', undefined, seed + k, 'gait', 'camel');
    if (stride.length > 1.8 || k > 21) strides.push(stride);
  }
  const data = new Float32Array(PHASES * ROWS * 2 * 4);
  strides.forEach((stride, v) => {
    const poses = Array.from({ length: PHASES }, (_, k) => stride.pose(k / PHASES));
    const mean = [0, 1].map((c) => poses.reduce((sum, p) => sum + p.head[c], 0) / PHASES);
    poses.forEach((pose, k) => {
      pose.legs.forEach((leg, i) =>
        data.set(carried(leg, i % 2 === 1), 4 * ((ROWS * v + i) * PHASES + k)),
      );
      data.set(
        [pose.front, pose.rear, pose.head[0] - mean[0], pose.head[1] - mean[1]],
        4 * ((ROWS * v + 4) * PHASES + k),
      );
    });
  });
  const texture = new T.DataTexture(data, PHASES, ROWS * 2, T.RGBAFormat, T.FloatType);
  texture.needsUpdate = true;
  return { texture, lengths: new T.Vector2(strides[0].length, strides[1].length) };
}

// Needs id, and `float along()`, the final place of this camel along its road,
// growing as it goes forward.
export const camelWalkGLSL = /* glsl */ `
uniform highp sampler2D camelSteps;
uniform vec2 camelStride;
float stepPhase(float size){
  float len=mod(id,2.)<.5?camelStride.x:camelStride.y;
  return fract(along()/(len*${(WITHERS * STEP).toFixed(4)}*size)+id*.381);
}
vec4 stepRow(int row,float phase){
  float t=phase*${PHASES}.;
  int k=int(t)%${PHASES};
  row+=${ROWS}*int(mod(id+.5,2.));
  return mix(texelFetch(camelSteps,ivec2(k,row),0),texelFetch(camelSteps,ivec2((k+1)%${PHASES},row),0),fract(t));
}
// A point of the standing leg, carried to where the stride has that leg. The
// hip is at 1.42, the knee at .72 and the foot at .08; rear throws the fore
// legs up to paw the air.
vec2 camelLeg(vec2 q,float bone,float phase,float lifted,float rear,float wave){
  bool fore=bone<3.5;
  int leg=bone<2.5?1:bone<3.5?3:bone<4.5?0:2;
  vec4 s=stepRow(leg,phase);
  float hip=fore?.55:-.62,x=q.x-hip;
  vec2 top=vec2(hip,1.42+lifted);
  vec2 foot=vec2(hip+s.x*${(WITHERS * STEP).toFixed(4)},.08+s.y*${(WITHERS * LIFT).toFixed(4)});
  vec2 knee=vec2(hip+s.z*${(WITHERS * STEP).toFixed(4)},.08+s.w*${WITHERS.toFixed(4)});
  if(fore){
    float a=-.95-.5*wave;
    vec2 up=top+turn(-a)*vec2(0.,-.7);
    knee=mix(knee,up,rear);
    foot=mix(foot,up+turn(-a)*turn(.6)*vec2(0.,-.64),rear);
  }else{
    knee=mix(knee,vec2(hip,.72),.6*rear);
    foot=mix(foot,vec2(hip,.08),.6*rear);
  }
  vec2 down=normalize(foot-knee);
  vec2 joint=foot-down*.64;
  vec2 thigh=joint-top,across=normalize(vec2(-thigh.y,thigh.x));
  vec2 upper=top+thigh*((1.42-q.y)/.7)+across*x;
  vec2 lower=joint+down*(.72-q.y)+vec2(-down.y,down.x)*x;
  vec2 m=mix(upper,lower,smoothstep(.84,.6,q.y));
  return mix(m,foot+vec2(x,q.y-.08),smoothstep(.17,.09,q.y));
}
`;
