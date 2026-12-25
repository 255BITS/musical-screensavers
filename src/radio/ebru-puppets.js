import { mix } from '../random.js';
import { stepLegs, stepPillars } from './ebru-stride.js';

const { sin, cos, max, PI } = Math;

// The animals of ebru-sheets.js can move. Each has some bones in the picture, and
// the ink around a bone goes with it. A bone: parent, where it starts and ends, how
// thick the body is there. Nothing here knows how the animal was drawn: what
// moves is the print itself.
export const most = 16;

const bone = (parent, a, b, thick) => ({ parent, a, b, thick });
// Four legs of two bones each, from bone 4 on.
const legs = (list, [far, near]) =>
  list.flatMap(([hip, knee, foot], i) => [
    bone(i < 2 ? 1 : 0, hip, knee, i & 1 ? far : near),
    bone(4 + 2 * i, knee, foot, 0.6 * near),
  ]);

// How far a leg swings and folds at a moment of its stride.
const swing = (p, wide, fold) => [wide * cos(p), fold * max(0, -sin(p)) ** 1.3];

// rest: where in its stride each leg was when it was drawn.
function stride(turn, p, k, { rest, wide, fold, flex }) {
  rest.forEach((r, i) => {
    const hind = i > 1,
      now = swing(p + r, wide[+hind], fold[+hind]),
      was = swing(r, wide[+hind], fold[+hind]);
    turn[4 + 2 * i] = k * (now[0] - was[0]);
    turn[5 + 2 * i] = -k * (now[1] - was[1]);
  });
  turn[0] = k * flex * (sin(p) - 0.2);
  turn[1] = -k * 1.5 * flex * sin(p);
  turn[2] = -k * 1.2 * flex * sin(p - 0.7);
  turn[3] = k * flex * sin(p - 1.2);
  turn[12] = k * 0.2 * sin(p - 0.9);
  turn[13] = k * 0.32 * sin(p - 2.1);
}

export const rigs = {
  horse: {
    foot: 0.81,
    pace: 1.5,
    long: 2.5,
    bones: [
      bone(-1, [-0.1, 0.05], [-0.46, 0.06], 0.17),
      bone(0, [-0.1, 0.05], [0.33, 0.06], 0.18),
      bone(1, [0.38, 0.17], [0.76, 0.57], 0.12),
      bone(2, [0.8, 0.6], [1.12, 0.28], 0.08),
      ...legs(
        [
          [
            [0.38, 0.0],
            [0.85, -0.22],
            [1.2, -0.44],
          ],
          [
            [0.27, -0.06],
            [0.62, -0.43],
            [0.38, -0.69],
          ],
          [
            [-0.46, 0.02],
            [-0.85, -0.29],
            [-1.15, -0.6],
          ],
          [
            [-0.38, -0.05],
            [-0.5, -0.46],
            [-0.46, -0.77],
          ],
        ],
        [0.08, 0.09],
      ),
      bone(0, [-0.56, 0.16], [-0.95, 0.26], 0.08),
      bone(12, [-0.95, 0.26], [-1.5, 0.14], 0.08),
    ],
    gait: (turn, p, k) =>
      stride(turn, p, k, { rest: [0, -1.05, PI, 1.2], wide: [0.64, 0.46], fold: [1.3, 0.7], flex: 0.09 }),
    hop: 0.1,
  },
  stag: {
    foot: 0.79,
    pace: 1.4,
    long: 2.4,
    bones: [
      bone(-1, [-0.19, 0], [-0.45, -0.02], 0.15),
      bone(0, [-0.19, 0], [0.24, 0.08], 0.15),
      bone(1, [0.27, 0.13], [0.5, 0.45], 0.1),
      bone(2, [0.54, 0.49], [0.85, 0.33], 0.07),
      ...legs(
        [
          [
            [0.28, 0],
            [0.75, -0.06],
            [0.71, -0.36],
          ],
          [
            [0.19, -0.06],
            [0.55, -0.3],
            [0.39, -0.56],
          ],
          [
            [-0.48, -0.06],
            [-0.84, -0.3],
            [-1.18, -0.59],
          ],
          [
            [-0.4, -0.1],
            [-0.61, -0.46],
            [-0.8, -0.78],
          ],
        ],
        [0.07, 0.08],
      ),
      // The antlers go with the head.
      bone(3, [0.5, 0.56], [-0.16, 0.76], 0.1),
      bone(3, [0.6, 0.56], [1.1, 0.8], 0.1),
    ],
    gait(turn, p, k) {
      stride(turn, p, k, { rest: [-0.7, -1.1, PI, 2.5], wide: [0.58, 0.5], fold: [1.1, 0.7], flex: 0.1 });
      turn[12] = turn[13] = 0;
    },
    hop: 0.16,
  },
  hare: {
    foot: 0.79,
    pace: 1.45,
    long: 2.1,
    bones: [
      bone(-1, [-0.2, 0.08], [-0.58, 0.04], 0.23),
      bone(0, [-0.2, 0.08], [0.34, 0.06], 0.17),
      bone(1, [0.4, 0.16], [0.6, 0.35], 0.1),
      bone(2, [0.64, 0.4], [1.02, 0.14], 0.08),
      ...legs(
        [
          [
            [0.4, 0],
            [0.76, -0.11],
            [1.14, -0.18],
          ],
          [
            [0.3, -0.06],
            [0.6, -0.31],
            [0.92, -0.46],
          ],
          [
            [-0.66, -0.08],
            [-0.98, -0.3],
            [-1.34, -0.54],
          ],
          [
            [-0.5, -0.16],
            [-0.74, -0.46],
            [-1.04, -0.75],
          ],
        ],
        [0.07, 0.08],
      ),
      // The horns are part of the skull.
      bone(3, [0.6, 0.46], [0.1, 0.72], 0.08),
      bone(3, [0.7, 0.47], [0.3, 0.88], 0.07),
    ],
    gait(turn, p, k) {
      stride(turn, p, k, { rest: [0, -0.35, PI, 2.8], wide: [0.75, 0.75], fold: [0.8, 0.5], flex: 0.17 });
      turn[12] = turn[13] = 0;
    },
    hop: 0.24,
  },
  cat: {
    foot: 0.83,
    pace: 1.15,
    long: 1.3,
    bones: [
      bone(-1, [-0.1, 0], [-0.5, -0.02], 0.18),
      bone(0, [-0.1, 0], [0.32, 0.04], 0.17),
      bone(1, [0.34, 0.12], [0.6, 0.19], 0.13),
      bone(2, [0.66, 0.2], [1.26, 0.05], 0.12),
      ...legs(
        [
          [
            [0.34, -0.04],
            [0.6, -0.5],
            [0.78, -0.78],
          ],
          [
            [0.22, -0.06],
            [0.15, -0.54],
            [0.12, -0.79],
          ],
          [
            [-0.56, -0.08],
            [-0.94, -0.48],
            [-0.94, -0.79],
          ],
          [
            [-0.5, -0.08],
            [-0.48, -0.52],
            [-0.32, -0.79],
          ],
        ],
        [0.08, 0.09],
      ),
      bone(0, [-0.6, 0.07], [-0.98, 0.0], 0.07),
      bone(12, [-0.98, 0.0], [-1.42, -0.04], 0.07),
    ],
    gait(turn, p, k) {
      stride(turn, p, k, { rest: [0, PI, PI + 0.3, 0.3], wide: [0.4, 0.4], fold: [0.8, 0.6], flex: 0.035 });
      turn[12] = 0.24 * k * sin(0.5 * p);
      turn[13] = 0.4 * k * sin(0.5 * p - 1);
    },
    hop: 0.02,
  },
  elephant: {
    foot: 0.85,
    pillars: true,
    pace: 0.95,
    long: 1.15,
    bones: [
      bone(-1, [-0.2, 0.15], [-0.6, 0.12], 0.33),
      bone(0, [-0.2, 0.15], [0.24, 0.14], 0.33),
      bone(1, [0.4, 0.3], [0.74, 0.36], 0.26),
      bone(2, [0.8, 0.2], [1.12, 0.13], 0.1),
      ...legs(
        [
          [
            [0.24, -0.04],
            [0.43, -0.45],
            [0.54, -0.76],
          ],
          [
            [0.04, -0.08],
            [0.01, -0.46],
            [-0.02, -0.77],
          ],
          [
            [-0.6, -0.04],
            [-0.8, -0.45],
            [-0.84, -0.76],
          ],
          [
            [-0.46, -0.08],
            [-0.43, -0.45],
            [-0.42, -0.77],
          ],
        ],
        [0.12, 0.13],
      ),
      bone(3, [1.16, 0.15], [1.24, 0.42], 0.07),
      bone(12, [1.24, 0.44], [1.31, 0.72], 0.06),
      // The tail hangs on the rump.
      bone(0, [-0.86, 0.14], [-0.97, -0.08], 0.05),
      bone(14, [-0.97, -0.08], [-1.01, -0.3], 0.05),
    ],
    gait(turn, p, k) {
      stride(turn, p, k, { rest: [0, PI, PI + 0.4, 0.4], wide: [0.3, 0.3], fold: [0.5, 0.45], flex: 0.03 });
      turn[14] = 0.12 * k * sin(0.5 * p - 0.6);
      turn[15] = 0.2 * k * sin(0.5 * p - 1.5);
      turn[3] = 0.13 * k * sin(0.5 * p);
      turn[12] = 0.24 * k * sin(0.5 * p - 0.8);
      turn[13] = 0.36 * k * sin(0.5 * p - 1.6);
    },
    hop: 0.03,
  },
  swan: {
    foot: 0.54,
    pace: 1.2,
    long: 2,
    bones: [
      bone(-1, [0.1, -0.25], [-0.6, -0.2], 0.2),
      bone(0, [0.1, -0.25], [0.45, -0.2], 0.16),
      bone(1, [0.5, -0.12], [0.7, 0.2], 0.08),
      bone(2, [0.7, 0.22], [0.61, 0.6], 0.06),
      bone(3, [0.63, 0.66], [1.18, 0.54], 0.07),
      bone(0, [0.12, -0.1], [-0.02, 0.8], 0.2),
      bone(5, [-0.1, 0.62], [-0.9, 0.62], 0.12),
      bone(5, [-0.2, 0.24], [-0.96, 0.24], 0.12),
      // Its tail, and its talons.
      bone(0, [-0.5, -0.32], [-1.04, -0.42], 0.07),
      bone(8, [-1.08, -0.42], [-1.48, 0.0], 0.06),
      bone(0, [0.1, -0.36], [-0.14, -0.52], 0.06),
    ],
    front: { 5: 0.6, 6: 0.6, 7: 0.6, 9: -0.6 },
    gait(turn, p, k) {
      turn[0] = 0.05 * k * sin(p);
      turn[2] = 0.1 * k * sin(p - 0.5);
      turn[3] = -0.16 * k * sin(p - 0.9);
      turn[4] = 0.1 * k * sin(p - 1.2);
      turn[5] = 0.24 * k * (sin(p) - 0.4);
      turn[6] = 0.3 * k * (sin(p - 0.9) + 0.3);
      turn[7] = 0.22 * k * sin(p - 1.1);
      turn[8] = 0.16 * k * sin(p - 2.2);
      turn[9] = 0.3 * k * sin(p - 3);
      turn[10] = 0.1 * k * (sin(p - 1.6) + 0.6);
    },
    hop: 0.1,
    flies: 0.06,
  },
  butterfly: {
    foot: 0.55,
    pace: 1.1,
    long: 0.8,
    bones: [bone(-1, [0, -0.3], [0, 0.3], 1.2)],
    gait(turn, p, k) {
      turn[0] = 0.14 * k * sin(0.5 * p);
    },
    // Its wings close toward the eye.
    flap: (p, k) => k * (0.68 + 0.6 * sin(p)),
    hop: 0.22,
    flies: 0.12,
  },
  whale: {
    foot: 0.5,
    pace: 1.1,
    long: 2.4,
    bones: [
      bone(-1, [0.4, 0.04], [1.2, 0.0], 0.3),
      bone(0, [0.4, 0.04], [-0.05, 0.04], 0.3),
      bone(1, [-0.05, 0.04], [-0.5, 0.04], 0.16),
      bone(2, [-0.5, 0.04], [-0.95, 0.06], 0.08),
      bone(3, [-1.0, 0.07], [-1.38, 0.18], 0.24),
      bone(0, [0.44, -0.24], [0.02, -0.7], 0.08),
    ],
    gait(turn, p, k) {
      turn[0] = 0.07 * k * sin(p);
      turn[1] = 0.1 * k * sin(p - 0.7);
      turn[2] = 0.17 * k * sin(p - 1.4);
      turn[3] = 0.24 * k * sin(p - 2.1);
      turn[4] = 0.34 * k * sin(p - 2.8);
      turn[5] = 0.3 * k * sin(p - 0.8);
    },
    hop: 0.12,
    flies: 0.2,
  },
};

// Numbers for skinGLSL, from the angles of all the bones.
export class Skeleton {
  constructor() {
    this.rest = new Float32Array(most * 4);
    this.move = new Float32Array(most * 4);
    this.turn = new Float32Array(most);
    // What lies in front where the animal crosses itself: 1 near, -1 far.
    this.layer = new Float32Array(most);
    this.take('horse');
  }
  take(name) {
    this.rig = rigs[name];
    const { front = {} } = this.rig;
    this.layer.fill(0);
    // The rigs with legs list them fore, fore, hind, hind, the near one first.
    if (this.rig.bones.length > 11 && !this.rig.flies)
      for (let i = 4; i < 12; i++) this.layer[i] = (i - 4) & 2 ? -1 : 1;
    for (const i in front) this.layer[i] = front[i];
    this.rig.bones.forEach(({ a, b }, i) => this.rest.set([...a, ...b], 4 * i));
    this.pose(0, 0);
  }
  // gait: {trot: the recorded stride, cycles, legs: 0 to 1 how much it has the
  // legs, rise} while the animal goes; without it the legs swing as drawn.
  pose(phase, much, gait) {
    const { rig, turn } = this;
    turn.fill(0);
    rig.gait(turn, phase, much);
    this.join();
    if (gait?.legs > 0 && rig.pillars) {
      stepPillars(this, gait.trot, gait.cycles, gait.legs, gait.rise);
    } else if (gait?.legs > 0) {
      stepLegs(this, gait.trot, gait.cycles, gait.legs, gait.rise);
      this.join();
    }
  }
  // Each bone hangs on its parent.
  join() {
    const { rig, turn, move } = this;
    move.fill(0);
    rig.bones.forEach(({ parent, a, thick }, i) => {
      let [x, y] = a,
        angle = turn[i];
      if (parent >= 0) {
        const q = 4 * parent,
          t = move[q + 2],
          [u, v] = rig.bones[parent].a;
        const dx = x - u,
          dy = y - v;
        x = move[q] + dx * cos(t) - dy * sin(t);
        y = move[q + 1] + dx * sin(t) + dy * cos(t);
        angle += t;
      }
      move.set([x, y, angle, thick], 4 * i);
    });
  }
}

// Where the ink at p goes, and how near the eye it lies.
const skinned = (layered) => /* glsl */ `
vec${layered ? '3 layered' : '2 skin'}(vec2 p){
  vec2 sum=vec2(0.);
  float all=0.${layered ? ',near=0.' : ''};
  for(int i=0;i<${most};i++){
    vec4 b=bones[i],m=moves[i];
    if(m.w<=0.)continue;
    vec2 d=b.zw-b.xy,r=p-b.xy;
    float far=max(0.,length(r-d*clamp(dot(r,d)/dot(d,d),0.,1.))-m.w),w=1./(.0015+far*far);
    w*=w;
    sum+=w*(m.xy+turn(m.z)*r);
    ${layered ? 'near+=w*layer[i];' : ''}
    all+=w;
  }
  return ${layered ? 'vec3(sum,near)/all' : 'sum/all'};
}
`;
export const skinGLSL = `uniform vec4 bones[${most}],moves[${most}];${skinned(false)}`;
export const layeredGLSL = `uniform vec4 bones[${most}],moves[${most}];uniform float layer[${most}];${skinned(true)}`;

// One leap: from a, up and over, to b. Returns the place and the way it goes.
export function leap(a, b, up, t) {
  const at = a.map((v, i) => mix(v, b[i], t));
  at[2] += 4 * up * t * (1 - t);
  return { at, climb: b[2] - a[2] + 4 * up * (1 - 2 * t) };
}
