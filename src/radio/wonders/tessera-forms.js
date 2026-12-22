import { DataUtils } from 'three';
import { smoothLine } from './tessera-tiles.js';
import { black, blue, half, pen, red } from './tessera-ink.js';

// The animals as they are when no neighbor holds them: the giants, and the one we
// follow. A form lies between -1.25 and 1.25 across, and -1 and 1 upwards.
export const across = 2.5,
  upwards = 2;
export const formWide = 1024,
  formTall = 820;
// Where the eye is that the small one flies home to.
export const eyes = {
  bird: [-0.8, 0.05],
  butterfly: [0.78, 0.62],
  lizard: [0.74, 0.56],
  horse: [-0.78, 0.56],
  cat: [-0.35, 0.53],
};

const mirror = (points, s) => points.map(([x, y, r]) => [s * x, y, r]);
const both = (draw) => [1, -1].forEach(draw);

// Fills a closed smooth line, or a chain of joints with a radius at each.
export function solid(c) {
  const s = {
    body(points) {
      c.beginPath();
      for (const [x, y] of smoothLine([...points, points[0]], 0.02)) c.lineTo(x, y);
      c.closePath();
      c.fill();
    },
    limb(joints) {
      const run = smoothLine(
        joints.map(([x, y]) => [x, y]),
        0.012,
      );
      // The radius follows the line from joint to joint.
      let from = 0;
      const marks = joints.map(([x, y]) => {
        let best = from;
        for (let i = from; i < run.length; i++)
          if (Math.hypot(run[i][0] - x, run[i][1] - y) < Math.hypot(run[best][0] - x, run[best][1] - y))
            best = i;
        return (from = best);
      });
      let k = 0;
      run.forEach(([x, y], i) => {
        while (k < joints.length - 2 && i > marks[k + 1]) k++;
        const t = Math.min(1, Math.max(0, (i - marks[k]) / Math.max(1, marks[k + 1] - marks[k])));
        c.beginPath();
        c.arc(x, y, joints[k][2] + (joints[k + 1][2] - joints[k][2]) * t, 0, 7);
        c.fill();
      });
    },
  };
  return s;
}

// The legs of the lizard: shoulder, elbow, wrist, and where the toes point.
const legs = [
  [[0.42, 0.26, 0.08], [0.2, 0.44, 0.066], [0.27, 0.68, 0.05], 1.25],
  [[0.5, 0.2, 0.08], [0.66, -0.06, 0.066], [0.92, -0.06, 0.05], -0.12],
  [[-0.2, -0.1, 0.09], [-0.45, 0.1, 0.074], [-0.4, 0.36, 0.052], 1.5],
  [[-0.08, -0.22, 0.09], [0.12, -0.46, 0.074], [0.0, -0.7, 0.052], -1.9],
];
const spine = [
  [0.99, 0.63, 0.03],
  [0.9, 0.58, 0.09],
  [0.77, 0.5, 0.13],
  [0.62, 0.38, 0.095],
  [0.42, 0.22, 0.14],
  [0.14, 0.02, 0.165],
  [-0.14, -0.16, 0.14],
  [-0.36, -0.3, 0.095],
  [-0.6, -0.44, 0.07],
  [-0.86, -0.45, 0.055],
  [-1.06, -0.28, 0.042],
  [-1.05, -0.03, 0.03],
  [-0.88, 0.06, 0.02],
  [-0.78, -0.05, 0.01],
];
const wing = [
  [-0.56, 0.06],
  [-0.46, 0.3],
  [-0.32, 0.56],
  [-0.08, 0.77],
  [0.26, 0.9],
  [0.62, 0.95, 1],
  [0.45, 0.8],
  [0.55, 0.75, 1],
  [0.37, 0.65],
  [0.47, 0.57, 1],
  [0.29, 0.5],
  [0.39, 0.4, 1],
  [0.21, 0.34],
  [0.31, 0.22, 1],
  [0.12, 0.08],
];
const upper = [
  [0.02, 0.1],
  [0.2, 0.42],
  [0.48, 0.74],
  [0.82, 0.88],
  [1.04, 0.8],
  [1.03, 0.54],
  [0.86, 0.24],
  [0.56, 0.05],
  [0.2, -0.02],
];
const lower = [
  [0.02, 0.05],
  [0.28, 0.05],
  [0.58, -0.02],
  [0.72, -0.2],
  [0.68, -0.42],
  [0.55, -0.54],
  [0.54, -0.72],
  [0.45, -0.95, 1],
  [0.38, -0.72],
  [0.28, -0.58],
  [0.16, -0.46],
  [0.06, -0.24],
  [0.02, -0.1],
];
const crest = [
  [-0.62, 0.75],
  [-0.5, 0.67],
  [-0.42, 0.56],
  [-0.34, 0.45],
  [-0.26, 0.35],
];

// prettier-ignore
export const forms = {
  // From above, with its wings swept back and a forked tail.
  bird: {
    solid(s) {
      s.limb([[-1.12, 0, 0.004], [-0.99, 0, 0.03], [-0.86, 0, 0.082], [-0.74, 0, 0.09], [-0.6, 0, 0.09], [-0.36, 0, 0.14], [0, 0, 0.14], [0.4, 0, 0.09], [0.68, 0, 0.06]]);
      both((k) => {
        s.body(wing.map(([x, y, r]) => [x, k * y, r]));
        s.body([[0.4, 0], [0.62, 0.075 * k], [0.86, 0.17 * k], [1.16, 0.34 * k, 1], [1, 0.13 * k], [0.84, 0]]);
      });
    },
    ink(p) {
      both((k) => p.flip(() => {
        const mid = [[-0.24, 0.62], [-0.06, 0.57], [0.06, 0.44], [0.12, 0.28], [0.1, 0.12]];
        const fore = [[-0.36, 0.48], [-0.24, 0.42], [-0.15, 0.3], [-0.12, 0.16]];
        p.shape([[-0.2, 0.68], [-0.02, 0.8], [0.3, 0.92], [0.7, 1], [0.6, 0.6], [0.4, 0.1], [0.12, 0.08], [0.12, 0.28], [0.06, 0.44], [-0.06, 0.57]], half);
        p.fan(mid, [[0.6, 0.94], [0.53, 0.75], [0.45, 0.57], [0.37, 0.4], [0.29, 0.22]], 11, 0.016, -0.06);
        p.fan(fore, mid, 9, 0.011, -0.06);
        p.line(0.017, mid);
        p.line(0.013, fore);
        p.fan([[0.6, 0.02], [0.64, 0.05]], [[0.95, 0.06], [1.12, 0.3]], 4, 0.013);
      }, 1, k));
      p.shape([[-1.2, 0.05], [-0.985, 0.045], [-0.96, 0], [-0.985, -0.045], [-1.2, -0.05]], blue);
      p.scales(-0.62, -0.11, 0.5, 0.11, 0.07, 0, 0.007);
      p.eye(-0.84, 0.05, 0.022);
      p.eye(-0.84, -0.05, 0.022);
    },
  },
  butterfly: {
    solid(s) {
      both((k) => {
        s.body(mirror(upper, k));
        s.body(mirror(lower, k));
        s.limb(mirror([[0.015, 0.36, 0.014], [0.1, 0.6, 0.013], [0.2, 0.78, 0.014], [0.27, 0.84, 0.028]], k));
      });
      s.limb([[0, 0.34, 0.066], [0, 0.24, 0.05], [0, 0.1, 0.072], [0, -0.1, 0.06], [0, -0.34, 0.042], [0, -0.52, 0.012]]);
    },
    ink(p) {
      both((k) => p.flip(() => {
        const root = [[0.05, 0.16], [0.06, 0.08]];
        // A dark margin, and in it a row of pale spots.
        p.shape([[0.44, 0.76], [0.8, 0.77], [0.92, 0.7], [0.9, 0.52], [0.76, 0.28], [0.64, 0.13], [0.7, 0], [1.2, 0.4], [1.2, 1], [0.6, 1]]);
        p.shape([[0.66, 0], [0.62, -0.18], [0.58, -0.36], [0.44, -0.46], [0.36, -0.6], [0.4, -1.1], [0.9, -0.7], [0.9, -0.1]]);
        for (const [x, y, r] of [[0.74, 0.82, 0.024], [0.88, 0.8, 0.028], [0.97, 0.7, 0.028], [0.965, 0.56, 0.026], [0.89, 0.41, 0.024], [0.8, 0.27, 0.022], [0.67, -0.2, 0.024], [0.65, -0.33, 0.024], [0.57, -0.45, 0.022]]) p.clear(x, y, r);
        p.fan(root, [[0.5, 0.74], [0.76, 0.75], [0.9, 0.6], [0.78, 0.3], [0.64, 0.12]], 7, 0.016, 0.05);
        p.fan([[0.05, 0.02], [0.05, -0.12]], [[0.64, -0.04], [0.6, -0.32], [0.42, -0.5], [0.2, -0.42]], 6, 0.015, -0.05);
        for (const [x, y, r] of [[...eyes.butterfly, 0.095], [0.46, -0.2, 0.09]]) {
          p.clear(x, y, 1.25 * r);
          p.dot(x, y, r, blue);
          p.clear(x, y, 0.55 * r);
          p.dot(x, y, 0.5 * r);
          p.clear(x + 0.2 * r, y + 0.2 * r, 0.16 * r);
        }
      }, k));
      for (let i = 0; i < 6; i++) p.line(0.014, [[-0.06, 0.13 - 0.09 * i], [0, 0.115 - 0.09 * i], [0.06, 0.13 - 0.09 * i]]);
      p.line(0.01, [[-0.06, 0.29], [0, 0.275], [0.06, 0.29]]);
    },
  },
  // A gecko from above.
  lizard: {
    solid(s) {
      s.limb(spine);
      for (const [a, b, c, way] of legs) {
        s.limb([a, b, c]);
        for (const k of [-2, -1, 0, 1, 2]) {
          const u = way + 0.55 * k,
            r = 0.17 - 0.012 * k * k,
            at = (q) => [c[0] + q * r * Math.cos(u), c[1] + q * r * Math.sin(u)];
          s.limb([[...at(0), 0.03], [...at(0.6), 0.017], [...at(1), 0.027]]);
        }
      }
    },
    ink(p) {
      const run = smoothLine(spine.map(([x, y]) => [x, y]), 0.012);
      p.scales(-1.1, -0.7, 0.72, 0.5, 0.075, 3.8, 0.007, '#980000');
      for (let i = 34; i < run.length - 14; i += 13) {
        const [x, y] = run[i],
          [u, v] = run[i + 5],
          far = Math.hypot(u - x, v - y),
          w = (0.2 * (1 - (0.8 * i) / run.length)) / far;
        p.shape([[x - (v - y) * w, y + (u - x) * w], [u, v], [x + (v - y) * w, y - (u - x) * w], [x - 0.4 * (u - x), y - 0.4 * (v - y)]]);
      }
      for (let i = 38; i < run.length - 20; i += 8) p.dot(...run[i], 0.02 * (1.2 - i / run.length), blue);
      p.line(0.016, [[0.58, 0.5], [0.66, 0.4], [0.71, 0.29]]);
      p.eye(...eyes.lizard, 0.036);
      p.eye(0.845, 0.435, 0.036);
      p.dot(0.965, 0.635, 0.01);
      p.dot(0.985, 0.6, 0.01);
    },
  },
  // At a trot, mane and tail in the wind.
  horse: {
    solid(s) {
      s.body([[0.62, 0.14], [0.48, 0.25], [0.24, 0.2], [0, 0.185], [-0.2, 0.27], [-0.36, 0.28], [-0.47, 0.12], [-0.42, -0.08], [-0.2, -0.16], [0.08, -0.17], [0.28, -0.1], [0.54, -0.07], [0.66, 0.03]]);
      s.body([[-0.1, 0.24], [-0.26, 0.38], [-0.41, 0.58], [-0.55, 0.71], [-0.68, 0.715], [-0.78, 0.63], [-0.9, 0.49], [-1.0, 0.37], [-0.99, 0.285], [-0.92, 0.27], [-0.84, 0.325], [-0.72, 0.4], [-0.64, 0.42], [-0.57, 0.35], [-0.52, 0.2], [-0.44, 0.02], [-0.2, 0.05]]);
      s.body([[-0.53, 0.67], [-0.56, 0.86, 1], [-0.64, 0.78], [-0.67, 0.67]]);
      crest.forEach(([x, y], i) => s.limb([[x - 0.06, y - 0.06, 0.055], [x + 0.06, y + 0.035, 0.05], [x + 0.18, y + 0.02, 0.03], [x + 0.29 + 0.02 * (i % 2), y + 0.06, 0.005]]));
      s.limb([[0.56, 0.14, 0.06], [0.7, 0.22, 0.075], [0.88, 0.19, 0.08], [1.03, 0.06, 0.06], [1.2, 0.03, 0.006]]);
      s.limb([[0.6, 0.12, 0.05], [0.78, 0.11, 0.065], [0.93, -0.03, 0.055], [1.05, -0.19, 0.006]]);
      // Fore legs, then the hind ones, each with its hoof.
      s.limb([[-0.36, 0.04, 0.15], [-0.52, -0.1, 0.09], [-0.7, -0.18, 0.058], [-0.8, -0.38, 0.037], [-0.87, -0.52, 0.036], [-0.95, -0.58, 0.05]]);
      s.limb([[-0.26, 0, 0.13], [-0.32, -0.22, 0.078], [-0.4, -0.4, 0.052], [-0.27, -0.57, 0.034], [-0.17, -0.67, 0.036], [-0.15, -0.76, 0.05]]);
      s.limb([[0.46, 0.05, 0.19], [0.5, -0.14, 0.118], [0.65, -0.3, 0.062], [0.8, -0.38, 0.042], [0.93, -0.55, 0.037], [0.99, -0.64, 0.05]]);
      s.limb([[0.36, 0.02, 0.17], [0.31, -0.18, 0.104], [0.3, -0.36, 0.06], [0.43, -0.53, 0.04], [0.45, -0.7, 0.037], [0.39, -0.78, 0.05]]);
    },
    ink(p) {
      const hair = [[-0.64, 0.68], [-0.53, 0.58], [-0.45, 0.46], [-0.37, 0.36], [-0.3, 0.27]];
      p.shape([[-0.66, 0.74], ...hair, [-0.1, 0.34], [0.2, 0.5], [-0.1, 0.84], [-0.4, 0.9], [-0.54, 0.76]]);
      p.fan(hair, crest.map(([x, y]) => [x + 0.27, y + 0.05]), 16, 0.012, -0.08);
      p.line(0.015, hair);
      p.shape([[0.62, 0.2], [0.68, 0.06], [0.84, -0.04], [1.02, -0.3], [1.3, 0], [1, 0.3], [0.7, 0.34]]);
      p.line(0.013, [[0.64, 0.17], [0.86, 0.17], [1.02, 0.06], [1.16, 0.03]]);
      p.line(0.013, [[0.64, 0.12], [0.8, 0.08], [0.94, -0.06], [1.03, -0.17]]);
      // Saddle cloth and bridle.
      p.shape([[0.2, 0.3], [0.24, 0.08], [0.16, -0.05], [-0.04, -0.05], [-0.14, 0.08], [-0.12, 0.3]]);
      p.line(0.03, [[0.215, 0.28], [0.24, 0.08], [0.16, -0.05], [-0.04, -0.05], [-0.14, 0.08], [-0.12, 0.3]], blue);
      p.clear(0.05, 0.08, 0.07);
      p.dot(0.05, 0.08, 0.05, blue);
      p.line(0.02, [[0.05, -0.05], [0.04, -0.12], [0.05, -0.2]], blue);
      p.line(0.026, [[-0.62, 0.41], [-0.7, 0.51], [-0.68, 0.62], [-0.63, 0.7]], blue);
      p.line(0.026, [[-0.84, 0.31], [-0.89, 0.39], [-0.93, 0.47]], blue);
      p.line(0.018, [[-0.87, 0.35], [-0.6, 0.3], [-0.34, 0.24], [-0.14, 0.2]], blue);
      p.eye(...eyes.horse, 0.033);
      p.dot(-0.965, 0.36, 0.013);
      p.line(0.01, [[-0.99, 0.3], [-0.94, 0.315], [-0.89, 0.335]]);
      p.line(0.014, [[-0.46, 0.14], [-0.34, 0.1], [-0.24, 0], [-0.24, -0.12]]);
      p.line(0.014, [[0.3, 0.14], [0.27, 0.02], [0.32, -0.12], [0.42, -0.2]]);
      for (const [x, y] of [[-0.97, -0.6], [-0.15, -0.79], [1.01, -0.67], [0.385, -0.81]]) p.dot(x, y, 0.062, blue);
    },
  },
  // Sitting up, its tail beside it.
  cat: {
    solid(s) {
      const x = -0.2;
      s.body([[-0.19, 0.34], [-0.25, 0.12], [-0.4, -0.14], [-0.53, -0.46], [-0.52, -0.76], [-0.36, -0.9], [0, -0.915], [0.36, -0.9], [0.52, -0.76], [0.53, -0.46], [0.4, -0.14], [0.25, 0.12], [0.19, 0.34]].map(([u, v]) => [x + u, v]));
      s.body([[-0.38, 0.47], [-0.35, 0.64], [-0.21, 0.75], [0, 0.765], [0.21, 0.75], [0.35, 0.64], [0.38, 0.47], [0.28, 0.31], [0.1, 0.23], [-0.1, 0.23], [-0.28, 0.31]].map(([u, v]) => [x + u, v]));
      both((k) => s.body([[0.1, 0.72], [0.33, 0.97, 1], [0.365, 0.8], [0.35, 0.58]].map(([u, v, r]) => [x + k * u, v, r])));
      s.limb([[0.2, -0.8, 0.105], [0.5, -0.82, 0.1], [0.76, -0.68, 0.095], [0.86, -0.42, 0.09], [0.76, -0.16, 0.085], [0.72, 0.08, 0.08], [0.86, 0.26, 0.075], [1.02, 0.22, 0.05]]);
    },
    ink(p) {
      const x = -0.2;
      const at = (points) => points.map(([u, v]) => [x + u, v]);
      // Stripes on brow, sides and tail.
      for (const [u, d] of [[-0.09, 0.13], [0, 0.18], [0.09, 0.13]]) p.shape(at([[u - 0.028, 0.79], [u + 0.028, 0.79], [0.85 * u, 0.76 - d]]));
      both((k) => {
        for (const [v, w] of [[0.02, 0.33], [-0.18, 0.44], [-0.38, 0.53], [-0.58, 0.56]])
          p.shape(at([[k * w, v + 0.05], [k * (w - 0.13), v + 0.02], [k * (w - 0.27), v - 0.05], [k * (w - 0.12), v - 0.03], [k * w, v - 0.04]]));
        p.shape(at([[k * 0.2, 0.74], [k * 0.315, 0.9], [k * 0.325, 0.7]]), blue);
        const e = x + k * 0.15;
        p.shape([[e - 0.105 * k, 0.5], [e - 0.03 * k, 0.585], [e + 0.075 * k, 0.59], [e + 0.115 * k, 0.555], [e + 0.05 * k, 0.49], [e - 0.04 * k, 0.475]]);
        p.clear(e, 0.535, 0.026, 1.9);
        p.dot(e, 0.535, 0.024, red, 1.9);
        p.clear(e + 0.022, 0.56, 0.013);
        for (const v of [0, 1, 2]) p.line(0.009, at([[k * 0.13, 0.4 - 0.025 * v], [k * 0.25, 0.41 - 0.05 * v], [k * 0.36, 0.4 - 0.075 * v]]));
        p.line(0.012, at([[0, 0.375], [k * 0.035, 0.335], [k * 0.1, 0.35]]));
        p.line(0.016, at([[k * 0.44, -0.87], [k * 0.25, -0.76], [k * 0.23, -0.58], [k * 0.35, -0.44], [k * 0.46, -0.5]]));
        for (const u of [0.07, 0.12]) p.line(0.011, at([[k * u, -0.8], [k * u, -0.86], [k * u, -0.93]]));
      });
      p.shape(at([[-0.045, 0.43], [0.045, 0.43], [0, 0.375]]), red);
      p.line(0.014, at([[0, -0.92], [0.004, -0.7], [0, -0.45]]));
      p.shape(at([[-0.25, 0.27], [0, 0.2], [0.25, 0.27], [0.26, 0.2], [0, 0.12], [-0.26, 0.2]]), blue);
      p.clear(x, 0.085, 0.075);
      p.dot(x, 0.085, 0.06, blue);
      p.line(0.012, at([[-0.05, 0.085], [0, 0.075], [0.05, 0.085]]));
      for (const [u, v, a] of [[0.62, -0.79, 1.1], [0.84, -0.56, 0.2], [0.83, -0.3, -0.35], [0.73, -0.04, 0.05], [0.79, 0.18, -0.7]])
        p.shape([[u - 0.13 * Math.cos(a), v - 0.13 * Math.sin(a)], [u, v + 0.035], [u + 0.13 * Math.cos(a), v + 0.13 * Math.sin(a)], [u, v - 0.035]]);
    },
  },
};

// The distance to the edge, + inside, from how much of each dot is covered: the parabolas
// of Felzenszwalb and Huttenlocher, first down the columns, then along the rows.
const far = 1e9;
function* spread(field) {
  const n = Math.max(formWide, formTall) / 2,
    f = new Float64Array(n),
    v = new Uint16Array(n),
    z = new Float64Array(n + 1);
  const run = (at, step, count) => {
    for (let i = 0; i < count; i++) f[i] = field[at + i * step];
    let k = 0;
    v[0] = 0;
    z[0] = -far;
    z[1] = far;
    for (let q = 1; q < count; q++) {
      let s;
      do {
        const r = v[k];
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
      } while (s <= z[k] && --k > -1);
      v[++k] = q;
      z[k] = s;
      z[k + 1] = far;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      field[at + q * step] = f[r] + (q - r) ** 2;
    }
  };
  const [w, h] = [formWide / 2, formTall / 2];
  for (let x = 0; x < w; x++) run(x, w, h);
  yield;
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  yield;
}

const canvas = (scale) => {
  const one = document.createElement('canvas');
  one.width = formWide * scale;
  one.height = formTall * scale;
  const c = one.getContext('2d', { willReadFrequently: true });
  c.fillStyle = black;
  c.fillRect(0, 0, one.width, one.height);
  c.setTransform(one.width / across, 0, 0, one.height / upwards, one.width / 2, one.height / 2);
  c.lineCap = 'round';
  return c;
};
const read = (c, scale) => c.getImageData(0, 0, formWide * scale, formTall * scale).data;
// Draws a little on every call of next(). At the end: the distances at half the size, and
// what is drawn on the form.
export function* formwork(name) {
  const c = canvas(0.5);
  c.fillStyle = '#fff';
  forms[name].solid(solid(c));
  const covered = read(c, 0.5),
    n = covered.length / 4,
    outer = new Float64Array(n),
    inner = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = covered[4 * i] / 255;
    outer[i] = a === 1 ? 0 : a === 0 ? far : Math.max(0, 0.5 - a) ** 2;
    inner[i] = a === 1 ? far : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  yield;
  yield* spread(outer);
  yield* spread(inner);
  const edge = new Uint16Array(n),
    dot = (2 * across) / formWide;
  for (let i = 0; i < n; i++)
    edge[i] = DataUtils.toHalfFloat((Math.sqrt(inner[i]) - Math.sqrt(outer[i])) * dot);
  yield;
  const inked = canvas(1);
  inked.globalCompositeOperation = 'lighter';
  forms[name].ink(pen(inked));
  yield;
  return { edge, ink: read(inked, 1) };
}
