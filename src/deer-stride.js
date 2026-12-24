// The legs of the fir deer from recorded strides (w.gaits): a horse's walk and
// gallop, turned once into the four joint angles of each leg of reindeer.js at
// 32 moments of a stride. Beats are counted by the ground covered, so a planted
// hoof stays where it is.
import * as T from 'three';
import { twoBone } from './radio/locomotion.js';

export const moments = 32;
// A height of the withers in the model's units, its ground and its recorded
// trunk rise and pitch, drawn larger.
const tall = 0.9,
  ground = -0.8,
  heft = 2,
  // The modelled fore legs are nearly straight: walking, the body sinks a
  // little so that they can reach forward and back.
  crouch = 0.045;

const down = (x, y) => Math.atan2(x, -y);
const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const legOf = (root, a, b, c, hoof, mid, side) => {
  const joints = [root, a, b, c, hoof],
    long = [],
    angle = [];
  for (let i = 0; i < 4; i++) {
    const x = joints[i + 1][0] - joints[i][0],
      y = joints[i + 1][1] - joints[i][1];
    long.push(Math.hypot(x, y));
    angle.push(down(x, y));
  }
  return { root, long, angle, mid, side };
};
const fore = legOf([0.28, -0.02], [0.25, -0.24], [0.285, -0.47], [0.27, -0.7], [0.285, -0.8], 0.29, -1),
  hind = legOf([-0.34, 0.02], [-0.27, -0.23], [-0.46, -0.45], [-0.41, -0.7], [-0.395, -0.8], -0.36, 1);
// reindeer.js numbers its legs 1 to 4: two fore, two hind. Strides: LH LF RH RF.
const legs = [
  [fore, 1],
  [fore, 3],
  [hind, 0],
  [hind, 2],
];

function angles(pose, [leg, which], rise, pitch) {
  const step = pose.legs[which],
    lean = step.pastern,
    // The hoof on the ground, then as the moving body sees it.
    x = leg.mid + tall * step.x,
    y = ground + tall * step.y - rise,
    hoof = [Math.cos(pitch) * x + Math.sin(pitch) * y, Math.cos(pitch) * y - Math.sin(pitch) * x],
    fetlock = [hoof[0] - leg.long[3] * Math.sin(lean), hoof[1] + leg.long[3] * Math.cos(lean)],
    knee = [
      fetlock[0] - leg.long[2] * Math.sin(step.cannon),
      fetlock[1] + leg.long[2] * Math.cos(step.cannon),
    ],
    upper = twoBone(leg.root, knee, leg.long[0], leg.long[1], leg.side),
    got = [
      upper.middle[0] + leg.long[1] * Math.sin(upper.second),
      upper.middle[1] - leg.long[1] * Math.cos(upper.second),
    ];
  // Each joint turns what hangs below it, on top of the joints above.
  let turned = 0;
  return [upper.first, upper.second, down(fetlock[0] - got[0], fetlock[1] - got[1]), lean].map((a, i) => {
    const turn = near(a - leg.angle[i] - turned);
    turned += turn;
    return turn;
  });
}

export function deerStrides(gaits) {
  const strides = [gaits.stride('walk'), gaits.stride('gallop')];
  const data = new Float32Array(moments * 8 * 4);
  const trunks = strides.map((stride, g) =>
    Array.from({ length: moments }, (_, k) => {
      const pose = stride.pose(k / moments),
        rise = heft * tall * pose.rise - crouch,
        pitch = heft * pose.pitch;
      legs.forEach((leg, i) => data.set(angles(pose, leg, rise, pitch), 4 * ((4 * g + i) * moments + k)));
      return { rise, pitch };
    }),
  );
  const table = new T.DataTexture(data, moments, 8, T.RGBAFormat, T.FloatType);
  table.needsUpdate = true;
  return {
    table,
    // Model units a stride carries the body: [walk, gallop].
    long: strides.map((s) => s.length * tall),
    // Rise and pitch of the body after so many strides, walking (0) or galloping (1).
    trunk(gait, beat) {
      const at = (beat - Math.floor(beat)) * moments,
        k = Math.floor(at),
        f = at - k,
        a = trunks[gait][k % moments],
        b = trunks[gait][(k + 1) % moments];
      return { rise: a.rise + (b.rise - a.rise) * f, pitch: a.pitch + (b.pitch - a.pitch) * f };
    },
  };
}

// The four turns of a leg, hip first, from the table.
export const strideTable = /* glsl */ `
uniform highp sampler2D striding;
vec4 stepping(int leg,float beat){
  float at=fract(beat)*${moments}.;
  int k=int(at);
  return mix(texelFetch(striding,ivec2(k%${moments},leg),0),texelFetch(striding,ivec2((k+1)%${moments},leg),0),fract(at));
}
`;
