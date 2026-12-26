import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { WINGBEAT_GLSL } from './wingbeat.js';

// A raven, feather by feather. It looks along +x with its wings spread flat; the
// shader beats them. Its own plumage is black, and the light it is made of shows
// only as the sheen on its feathers and in their edges. The white one is the same
// bird with all of the light in it.
// part: 0 the body, 1 a wing, 2 the tail, 3 a foot, 4 a feather of the body.
// plume: on a feather, across it, along it, a number of its own. On the body, round
// it, x, and what it is: 0 plumage, 1 horn, 2 an eye.
// root: where a feather grows from the bone, and how late it grows (0..1).
// vane: from the shaft of a feather to its edge; nothing for what is not one.
const { sin, cos, PI, sqrt, max, min, hypot } = Math;
// Midpoint between the feet in the folded pose. The perch uses the same
// point after rotating the bird into its current orientation.
export const toe = [0.03, -0.212];

// Points of the arm: shoulder, elbow, wrist, the end of the hand. x, z.
const arm = [
  [0.15, 0.06],
  [0.055, 0.25],
  [0.185, 0.47],
  [0.1, 0.69],
];
const along = (u) => {
  const s = clamp(u) * 3,
    i = min(2, Math.floor(s)),
    f = s - i,
    p = [arm[max(0, i - 1)], arm[i], arm[i + 1], arm[min(3, i + 2)]];
  return [0, 1].map(
    (c) =>
      p[1][c] +
      0.4 * f * (p[2][c] - p[0][c] + f * (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c] + f * (3 * (p[1][c] - p[2][c]) + p[3][c] - p[0][c]))) +
      0.2 * f * (p[2][c] - p[1][c]),
  );
};

class Mesh {
  position = [];
  normal = [];
  part = [];
  plume = [];
  root = [];
  vane = [];
  index = [];
  put(p, n, part, plume, root, vane = [0, 0, 0]) {
    const l = hypot(...n) || 1;
    this.position.push(...p);
    this.normal.push(n[0] / l, n[1] / l, n[2] / l);
    this.part.push(part);
    this.plume.push(...plume);
    this.root.push(...root);
    this.vane.push(...vane);
  }
  strip(rows, across) {
    const from = this.position.length / 3 - rows * across;
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < across - 1; i++) {
        const k = from + j * across + i;
        this.index.push(k, k + 1, k + across, k + 1, k + across + 1, k + across);
      }
  }
  // Rings round a line: x, y of the middle, half width, half height above and below.
  body(rings, round, kind, part = 0, side = 0, late = () => 0) {
    rings.forEach(([x, y, wide, up, down = up], j) => {
      const [a, b] = [rings[max(0, j - 1)], rings[min(rings.length - 1, j + 1)]],
        run = b[0] - a[0] || 1e-3,
        slope = -((b[2] + b[3]) / 2 - (a[2] + a[3]) / 2) / Math.abs(run);
      for (let i = 0; i <= round; i++) {
        const q = (i / round) * 2 * PI,
          s = sin(q),
          c = cos(q),
          tall = s > 0 ? up : down;
        this.put([x, y + tall * s, side + wide * c], [Math.sign(run) * slope, s / max(0.3, tall / (wide || 1)), c], part, [i / round, x, kind], [x, y, side, late(x)]);
      }
    });
    this.strip(rings.length, round + 1);
  }
  // A vane with a raised shaft and a tip that is round in its outline, not cut out
  // of it: an edge of geometry can be smoothed, one of discarded pixels cannot.
  feather({ at: [x, y, z], angle, long, wide, part, side = 1, own, late = [0, 1], rows = 8, bend = 0, fall = 0.02, slim = 0, tip = 0.72, dir }) {
    let a = angle,
      px = x,
      pz = z,
      py = y,
      last = 0;
    for (let j = 0; j < rows; j++) {
      const t = 1 - (1 - j / (rows - 1)) ** 1.35,
        dx = dir ? dir[0] : -cos(a),
        dy = dir ? dir[1] : -fall / long,
        dz = dir ? dir[2] : sin(a),
        step = (t - last) * long;
      px += step * dx;
      py += step * dy;
      pz += step * dz;
      a -= bend * (t - last);
      last = t;
      const round = t > tip ? sqrt(max(0, 1 - ((t - tip) / (1 - tip)) ** 2)) : 1,
        w = wide * mix(0.42, 1, smooth(0, 0.3, t)) * (1 - slim * smooth(0.4, 0.66, t)) * round;
      // Across the vane, level with the wing; for one on the body, across its line.
      const l = hypot(dx, dz) || 1,
        cx = -dz / l,
        cz = dx / l;
      for (const s of [-1, 0, 1])
        this.put(
          [px + s * w * cx, py + (s ? 0 : 0.2 * w) - 0.1 * s * w, side * (pz + s * w * cz)],
          dir ? [s * cx * 0.5 - dy * 1.2, 1 + dx * 0.2, side * (s * cz * 0.5) + dir[3] * side] : [s * cx * 0.42, 1, side * s * cz * 0.42],
          part,
          [s, t, own],
          [x, y, side * z, mix(late[0], late[1], t)],
          [cx * max(w, 0.1 * wide), 0, side * cz * max(w, 0.1 * wide)],
        );
    }
    this.strip(rows, 3);
  }
  done() {
    const g = new T.BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['part', 1],
      ['plume', 3],
      ['root', 4],
      ['vane', 3],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(this[name], size));
    g.setIndex(this.index);
    return g;
  }
}

// A smooth run through a few rings.
function drawn(rings, each) {
  const out = [];
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < each; j++) {
      const f = j / each,
        [a, b, c, d] = [rings[max(0, i - 1)], rings[i], rings[i + 1], rings[min(rings.length - 1, i + 2)]];
      out.push(b.map((_, k) => b[k] + 0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k])))));
    }
  out.push(rings.at(-1));
  return out.map((r) => r.map((v, k) => (k > 1 ? max(0, v) : v)));
}

export function raven() {
  const m = new Mesh();
  m.body(
    drawn(
      [
        [0.485, 0.052, 0.022, 0.022, 0.022],
        [0.468, 0.054, 0.034, 0.036, 0.036],
        [0.435, 0.059, 0.05, 0.053, 0.053],
        [0.385, 0.062, 0.062, 0.064, 0.066],
        [0.33, 0.054, 0.067, 0.066, 0.08],
        [0.27, 0.038, 0.074, 0.074, 0.094],
        [0.2, 0.017, 0.092, 0.092, 0.108],
        [0.11, -0.004, 0.11, 0.11, 0.12],
        [0, -0.014, 0.116, 0.116, 0.12],
        [-0.12, -0.009, 0.102, 0.102, 0.104],
        [-0.24, 0.004, 0.073, 0.07, 0.074],
        [-0.36, 0.013, 0.04, 0.034, 0.036],
        [-0.46, 0.016, 0.012, 0.01, 0.01],
      ],
      2,
    ),
    20,
    0,
    0,
    0,
    (x) => 0.1 + 0.5 * Math.abs(x - 0.1),
  );
  // The bill: a heavy arched upper half that hooks over the lower one.
  m.body(
    drawn(
      [
        [0.45, 0.064, 0.027, 0.033, 0.02],
        [0.492, 0.065, 0.023, 0.03, 0.014],
        [0.532, 0.059, 0.018, 0.024, 0.011],
        [0.566, 0.047, 0.011, 0.016, 0.009],
        [0.586, 0.031, 0.005, 0.008, 0.006],
        [0.59, 0.018, 0.0005, 0.001, 0.001],
      ],
      2,
    ),
    10,
    1,
    0,
    0,
    () => 0.35,
  );
  m.body(
    drawn(
      [
        [0.45, 0.036, 0.022, 0.012, 0.018],
        [0.495, 0.036, 0.018, 0.01, 0.015],
        [0.537, 0.036, 0.011, 0.007, 0.01],
        [0.565, 0.034, 0.002, 0.002, 0.003],
      ],
      2,
    ),
    10,
    1,
    0,
    0,
    () => 0.35,
  );
  for (const side of [1, -1]) {
    // An eye: a bead, set under a flat brow.
    const r = 0.0135;
    m.body(
      Array.from({ length: 7 }, (_, i) => {
        const q = (i / 6) * PI;
        return [0.44 + r * cos(q), 0.073, r * sin(q), r * sin(q)];
      }),
      10,
      2,
      0,
      side * 0.0425,
      () => 0.3,
    );
    // Bristles over the nostrils, and the long loose feathers of the throat.
    for (let i = 0; i < 5; i++)
      m.feather({ at: [0.45, 0.083 - 0.011 * i, 0.014 + 0.005 * i], long: 0.052, wide: 0.006, part: 4, side, own: (i * 0.618) % 1, late: [0.2, 0.4], rows: 4, tip: 0.2, dir: [0.98, -0.12 - 0.02 * i, 0.05, 0.5] });
    for (let i = 0; i < 15; i++) {
      const row = i % 5,
        k = Math.floor(i / 5),
        q = 0.16 + 0.3 * row + 0.12 * (k % 2);
      m.feather({
        at: [0.4 - 0.052 * k, 0.052 - 0.012 * k - (0.058 + 0.008 * k) * cos(q), (0.052 + 0.006 * k) * sin(q)],
        long: 0.13 + 0.02 * k,
        wide: 0.013,
        part: 4,
        side,
        own: (i * 0.618) % 1,
        late: [0.2, 0.5],
        rows: 5,
        tip: 0.25,
        dir: [-0.94, -0.3 * cos(q) - 0.06, 0.05 * sin(q), 0.9 * sin(q)],
      });
    }
    // The thigh, a shank and four toes, that are only out when it sits.
    const limb = (a, b, wide, end, round = 5) => {
      for (const [p, w] of [
        [a, wide],
        [b, end],
      ])
        for (let i = 0; i <= round; i++) {
          const q = (i / round) * 2 * PI,
            flat = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
          const n = flat ? [cos(q), 0, sin(q)] : [0, sin(q), cos(q)];
          m.put(
            p.map((v, c) => (c === 2 ? side * v : v) + w * n[c]),
            n,
            3,
            [0, 0.52, 1],
            [p[0], p[1], side * p[2], 0.5],
          );
        }
      m.strip(2, round + 1);
    };
    limb([0.0, -0.085, 0.042], [0.02, -0.16, 0.042], 0.028, 0.009);
    const ankle = [...toe, 0.042];
    limb([0.02, -0.15, 0.042], ankle, 0.0085, 0.0075);
    for (const [x, z] of [
      [0.1, 0.018],
      [0.108, 0.042],
      [0.096, 0.066],
      [-0.035, 0.042],
    ])
      limb(ankle, [x, -0.214, z], 0.0075, 0.003, 4);
  }
  // A wedge of a tail, longest in the middle.
  for (let i = 0; i < 12; i++) {
    const s = (i / 11) * 2 - 1,
      k = Math.abs(s);
    m.feather({
      at: [-0.27, 0.02 - 0.007 * k, 0.03 * s],
      angle: 0.36 * s,
      long: 0.45 - 0.1 * k ** 1.5,
      wide: 0.04,
      part: 2,
      own: (i * 0.618) % 1,
      late: [0.45, 0.95],
      fall: 0.012,
      tip: 0.8,
    });
  }
  for (const side of [1, -1]) {
    // The arm itself, so that a wing seen edge-on is still a limb and not a line.
    const rings = [],
      round = 6,
      n = 9;
    for (let j = 0; j <= n; j++) {
      const u = j / n,
        [x, z] = along(u),
        [x2, z2] = along(min(1, u + 0.02)),
        [x1, z1] = along(max(0, u - 0.02)),
        l = hypot(x2 - x1, z2 - z1),
        [cx, cz] = [(z2 - z1) / l, -(x2 - x1) / l],
        thick = mix(0.026, 0.006, u ** 0.7),
        wide = mix(0.05, 0.018, u);
      rings.push([x, z]);
      for (let i = 0; i <= round; i++) {
        const q = (i / round) * 2 * PI,
          c = cos(q),
          s = sin(q);
        m.put(
          [x - 0.02 + wide * c * cx, 0.022 + thick * s, side * (z + wide * c * cz)],
          [c * cx * 0.6, s, side * c * cz * 0.6],
          1,
          [0.4 * c, 0.42 + 0.3 * u, (j * 0.618) % 1],
          [x, 0.024, side * z, 0.1 + 0.5 * u],
        );
      }
    }
    m.strip(n + 1, round + 1);
    const row = (count, from, to, high, shape) => {
      for (let i = 0; i < count; i++) {
        const k = i / (count - 1),
          u = mix(from, to, k),
          [x, z] = along(u);
        const { reach = 0, ...more } = shape(k);
        m.feather({ at: [high > 0.03 ? x - 0.4 * (high - 0.02) - 0.008 : x, high + (high > 0.03 ? 0.0006 : 0.0016) * i, z], part: 1, side, own: (i * 0.618) % 1, late: [0.15 + 0.5 * u, 0.4 + 0.55 * u], ...more });
      }
    };
    // Secondaries, primaries with their fingers, then the coverts in three rows.
    row(11, 0.03, 0.62, 0.012, (k) => ({ angle: mix(0.02, 0.46, k), long: mix(0.31, 0.36, k), wide: 0.043, tip: 0.8 }));
    row(10, 0.67, 1, 0.006, (k) => ({
      angle: mix(0.56, 1.36, k),
      long: 0.41 + 0.18 * sin(0.4 + 2 * k),
      wide: 0.037,
      slim: 0.62 * smooth(0.25, 0.7, k),
      bend: mix(0.12, -0.12, k),
      rows: 10,
      tip: 0.78,
    }));
    row(14, 0.02, 0.98, 0.031, (k) => ({ angle: mix(0.05, 1.08, k * k), long: mix(0.2, 0.24, k), wide: 0.036, rows: 5 }));
    row(16, 0, 0.98, 0.036, (k) => ({ angle: mix(0.1, 1, k * k), long: 0.13, wide: 0.029, rows: 4, tip: 0.6 }));
    row(19, 0, 0.99, 0.041, (k) => ({ angle: mix(0.3, 1, k * k), long: 0.085, wide: 0.022, rows: 4, tip: 0.5 }));
  }
  return m.done();
}

// The same bird from far away: a wedge tail, a hand of six fingers.
export function mote() {
  const m = new Mesh();
  m.body(
    [
      [0.52, 0.03, 0.002, 0.002],
      [0.42, 0.05, 0.028, 0.034],
      [0.36, 0.056, 0.066, 0.068],
      [0.24, 0.03, 0.086, 0.09],
      [0.05, -0.01, 0.125, 0.12],
      [-0.32, 0, 0.065, 0.045],
    ],
    6,
    0,
  );
  for (const [x, w] of [
    [-0.18, 0.07],
    [-0.54, 0.125],
    [-0.7, 0.045],
  ])
    for (const s of [-1, 0, 1]) m.put([x, s ? 0 : 0.018, s * w], [0, 1, 0.4 * s], 2, [s, clamp((-0.22 - x) / 0.48), 0.5], [0, 0, 0, 0]);
  m.strip(3, 3);
  for (const side of [1, -1]) {
    const own = side > 0 ? 0.3 : 0.7;
    const rows = [
      [0.17, -0.09, 0.05],
      [0.09, -0.15, 0.25],
      [0.2, -0.07, 0.47],
      [0.165, -0.04, 0.64],
      [0.09, -0.01, 0.8],
    ];
    rows.forEach(([lead, trail, z], j) => {
      for (const s of [-1, 0, 1])
        m.put([mix(lead, trail, (s + 1) / 2), s ? 0 : 0.034 - 0.004 * j, side * z], [-0.35 * s, 1, 0], 1, [s, 0.2 + 0.42 * (s + 1) * 0.5 + 0.06 * j, own], [0, 0, 0, 0]);
    });
    m.strip(rows.length, 3);
    // Under the coverts the secondaries, each with an end of its own.
    for (let i = 0; i < 6; i++) {
      const k = i / 5,
        a = mix(0.05, 0.5, k),
        x = mix(0.02, 0.03, k),
        z = mix(0.08, 0.62, k),
        long = mix(0.2, 0.25, k),
        w = 0.062,
        [dx, dz] = [-cos(a), sin(a)];
      for (const [t, e] of [
        [0, 1],
        [0.8, 1],
        [1, 0.62],
      ])
        for (const s of [-1, 1])
          m.put([x + t * long * dx - s * w * e * dz, 0.012 + 0.002 * i - 0.006 * s, side * (z + t * long * dz + s * w * e * dx)], [-0.3 * s, 1, 0], 1, [s, 0.35 + 0.5 * t, (own + 0.38 * i) % 1], [0, 0, 0, 0], [-w * e * dz, 0, side * w * e * dx]);
      m.strip(3, 2);
    }
    // Six long fingers with sky between them.
    for (let i = 0; i < 6; i++) {
      const k = i / 5,
        a = mix(0.8, 1.22, k),
        x = mix(-0.07, 0.07, k),
        z = mix(0.6, 0.8, k),
        long = 0.33 + 0.12 * sin(0.4 + 2 * k),
        w = mix(0.036, 0.021, k),
        [dx, dz] = [-cos(a), sin(a)];
      for (const [t, e] of [
        [0, 1.1],
        [0.62, 0.9],
        [1, 0.12],
      ])
        for (const s of [-1, 1])
          m.put([x + t * long * dx - s * w * e * dz, 0.018 + 0.004 * i, side * (z + t * long * dz + s * w * e * dx)], [-0.25 * s, 1, 0], 1, [s, 0.45 + 0.55 * t, own], [0, 0, 0, 0], [-w * e * dz, 0, side * w * e * dx]);
      m.strip(3, 2);
    }
  }
  return m.done();
}

export const flight = /* glsl */ `
attribute float part;
attribute vec3 plume;
attribute vec4 root;
attribute vec3 vane;
varying vec3 face,feather;
// How much of its pixel a feather fills that is drawn a pixel wide.
varying float thin;
// The size of a pixel one unit away.
uniform float dot_;
// Which of the seven, as a number; how white; how it is dimmed in the table; a
// number of its own.
varying vec4 tint;
varying float piece,reach;
uniform highp sampler2D doveBeats;
${WINGBEAT_GLSL}
// The stroke, the turning and folding of the hand and the rise of the body with
// each beat are one recorded bird's, painted by the network (training/wings.md).
// phase is in radians, one turn a beat from the top of the stroke. power 0 glides.
// fold: 1 sits. grown: below 1 it is drawn out into a streak of light, wings swept back.
// across: the vane, turned as the feather is.
vec3 limb(int bird,float phase,float power,float fold,float feet,float grown,float glance,out vec3 n,out vec3 across){
  float beats=phase/6.2831853;
  Wing now=wingbeat(doveBeats,bird,beats,1.-power),late=wingbeat(doveBeats,bird,beats-.11,1.-power);
  float stroke=atan(now.span.z,now.span.y),lag=atan(late.span.z,late.span.y);
  vec3 q=position;
  n=normal;across=vane;
  float sg=q.z<0.?-1.:1.,d=abs(q.z),free=1.-fold;
  reach=d;
  if(part>.5&&part<1.5){
    // Heavy and level: the recorded stroke, about the middle of it.
    float a1=.06+.8*(stroke-.36),a2=a1-.06+.9*(lag-stroke);
    float up_=sat((1.-now.fold)*3.5);
    float past=max(d-.3,0.),out_=d<.54?past*past/.48:d-.42,in_=d-out_;
    float a=mix(a1,a2,smoothstep(.3,.54,d)),tw=.27*(now.chord.z-.4)*smoothstep(.05,.7,d);
    vec3 w=vec3(q.x-.42*up_*d*d+.22*d*now.span.x,in_*sin(a1)+out_*sin(a2),(in_*cos(a1)+out_*cos(a2))*(1.-.14*up_));
    // The thickness stands on the wing, and the wing is turned about its front edge.
    float high=q.y+(q.x-.12)*tw;
    w.y+=high*cos(a);w.z-=high*sin(a);
    float nx=n.x-n.y*tw,no=n.z*sg,ny=n.y;
    n=normalize(vec3(nx,ny*cos(a)+no*sin(a),sg*(no*cos(a)-ny*sin(a))));
    float ay=across.x*tw,az=across.z*sg;
    across=vec3(across.x,ay*cos(a)+az*sin(a),sg*(az*cos(a)-ay*sin(a)));
    // Closed, it lies along the back.
    vec3 c=vec3(.17-.74*d+.25*min(0.,q.x)*(1.-.6*d),.085-.12*d+.34*(q.x-.1)*(1.-.45*min(1.,d)),.092+.03*(1.-d)+.3*(q.y-.02));
    c.z*=smoothstep(-.75,-.2,c.x)*.65+.35;
    w=mix(w,c,fold);
    across=mix(across,vec3(-.74*vane.z*sg+.1*vane.x,.34*vane.x-.12*vane.z*sg,0.),fold);
    n=normalize(mix(n,vec3(normal.x*.6,.35+.5*normal.x,sg),fold));
    q=vec3(w.x,w.y,sg*w.z);
  }else if(part>2.5&&part<3.5){
    // Drawn up into the feathers; put out ahead of it before it lands.
    float ahead_=.75*feet*(1.-smoothstep(.0,.6,fold)),s=sin(ahead_),c=cos(ahead_);
    vec2 h=vec2(q.x,q.y+.085);
    q.x=mix(-.02,h.x*c-h.y*s,feet);q.y=mix(-.03,h.x*s+h.y*c-.085,feet);
    n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);
  }else if(part>1.5&&part<2.5){
    q.z*=mix(1.,.45,fold)*(1.+.3*power*max(0.,-stroke));
    q.y+=(q.x+.29)*(.16*power*lag-.12*fold);
  }else if(glance!=0.){
    // It turns its head.
    float a=glance*smoothstep(.24,.4,root.x),s=sin(a),c=cos(a);
    vec2 h=vec2(q.x-.36,q.z);
    q.x=.36+h.x*c-h.y*s;q.z=h.x*s+h.y*c;
    n.xz=vec2(n.x*c-n.z*s,n.x*s+n.z*c);
  }
  // Lifted and driven on by the stroke; the head rides steadier than the body.
  q.y+=1.5*now.rise*free*mix(1.,.3,smoothstep(.2,.45,q.x));
  q.x+=1.2*now.surge*free;
  if(grown<1.){
    float narrow=mix(.05,1.,smoothstep(.1,.85,grown));
    q.x=(q.x-(1.-narrow)*.55*d*step(.5,part)*step(part,1.5))*mix(.55,1.,narrow);
    q.yz*=narrow;across*=narrow;
  }
  return q;
}
// Set it in the world: where it looks, and where its back is.
void pose(inout vec3 q,inout vec3 n,vec3 ahead,vec3 back){
  vec3 side=cross(ahead,back);
  q=ahead*q.x+back*q.y+side*q.z;
  n=ahead*n.x+back*n.y+side*n.z;
}
// A wing seen edge-on is thinner than a pixel, and would break into dots. No feather
// is drawn narrower than that: what it lacks, it is paler by.
vec3 stout(vec3 p,vec3 n,vec3 across,float size){
  thin=1.;
  vec3 v=cameraPosition-p;
  float far=length(v),px=dot_*far;
  v/=far;
  if(part>2.5&&part<3.5)return p+n*.45*px;
  if(dot(across,across)<1e-9)return p;
  // Seen along the wing its feathers close up, or their tips stand in a row like the
  // teeth of a comb; not the short ones along the arm.
  float level=abs(dot(n,v));
  vec3 d=across*size;
  p+=d*plume.x*1.1*smoothstep(.42,.08,level)*step(.5,part)*step(part,1.5)*step(root.y,.03);
  d-=v*dot(d,v);
  float l=length(d),least=.85*px;
  if(l>=least)return p;
  thin=max(l/least,.5);
  vec3 e=normalize(n-v*dot(n,v)+1e-5);
  d=normalize(d/least+.2*e*(dot(d,e)<0.?-1.:1.));
  return p+d*(least-l)*plume.x;
}
`;

// Black plumage: what light there is lies in the sheen, which turns through the
// neighboring colors with the angle, and burns in the edges and tips.
export const plumage = /* glsl */ `
varying vec3 face,feather;
varying vec4 tint;
varying float piece,reach,thin;
vec3 band(float h){
  h=clamp(h,0.,6.);
  int i=int(min(5.,floor(h)));
  return mix(seventh(i),seventh(i+1),smoothstep(0.,1.,h-float(i)));
}
// Rounded feathers in rows, each over the next: how far along its own one is.
float laid(vec2 p,out float own){
  float a=abs(fract(p.x)-.5)*2.,b=abs(fract(p.x+.5)-.5)*2.;
  float s=p.y-.42*a*a,t=p.y+.5-.42*b*b,u=fract(s),v=fract(t);
  own=fract(.618*(u>v?floor(p.x)+3.*floor(s):floor(p.x+.5)+3.*floor(t)+.4));
  return max(u,v);
}
// How far its wings are closed: less light comes through them.
float closed=0.;
// there: below 1 it is that much light. beam: the light of the wire it sits on, from below.
vec3 bird(vec3 seen,float loud,float there,vec3 beam){
  vec3 n=normalize(face),v=normalize(cameraPosition-seen);
  if(dot(n,v)<0.)n=-n;
  float x=feather.x,t=feather.y,own=feather.z,shade=1.,edge=0.,burn=0.,vane=1.;
  const vec3 key=vec3(-.336,.816,.48);
  float horn=0.;
  // It pales or darkens feather by feather, a little later at the tips.
  float at_=.35+.15*sat(reach)+.2*(piece>.5?own:.4),white=smoothstep(at_-.2,at_+.2,tint.y*1.4-.2);
  if(piece>.5&&(piece<2.5||piece>3.5)){
    // A shaft, fine barbs that lean away from it, and the shadow of the next feather.
    float fine=smoothstep(.55,.12,fwidth(t*46.+abs(x)*9.)),mid=smoothstep(1.2,.3,fwidth(x)*3.);
    shade=mix(1.,mix(.34,1.05,smoothstep(-1.,.3,x)),.5+.5*mid)*(.62+.38*smoothstep(0.,.4,t));
    shade*=1.-.2*fine*(.5+.5*sin(290.*t+56.*abs(x)));
    vane=1.-.5*bell(x*9.)*mid;
    edge=smoothstep(.72,1.,abs(x))*mid*(x>0.?1.:.45);
    burn=smoothstep(.35,1.,t);
    burn*=burn*(piece>3.5?.4:1.);
  }else if(own>1.5){
    // The eye: a black bead with one point of light in it, and a thin ring of its color.
    float ndv=dot(n,v);
    float glint=smoothstep(.955,.985,dot(n,normalize(key+1.6*v)));
    vec3 ring=mix(band(tint.x)*.8+.1,vec3(.2,.17,.14),white);
    return vec3(.003)+ring*smoothstep(.3,.5,ndv)*smoothstep(.86,.66,ndv)+vec3(1.3,1.27,1.2)*glint;
  }else if(own>.5)horn=1.;
  else{
    // Small on the head, longer down the back, and never quite in line.
    float loose=noise(vec2(x*18.,t*15.))-.5;
    vec2 p=vec2(x*34.+.5*loose,(.62-t)*mix(38.,15.,smoothstep(.38,.05,t))+.7*loose);
    float seenAt=max(fwidth(p.y),.7*fwidth(p.x)),show=smoothstep(.55,.12,seenAt),h=laid(p,own);
    float barb=.5+.5*sin(240.*x+30.*own+40.*t);
    shade=mix(.8,mix(.62,1.,smoothstep(.1,.8,h))*(.93+.07*barb)*(.88+.24*own),show)*(.9+.4*loose);
    edge=show*smoothstep(.8,.97,h)*.35;
    burn=.05;
    own=mix(.5,own,show);
    n=normalize(n+vec3(-.25,.1,0.)*show*.6*(own-.5));
  }
  float ndv=sat(dot(n,v)),lam=sat(dot(n,key)*.62+.38);
  float shine=pow(sat(dot(n,normalize(key+v))),14.),graze=pow(1.-ndv,2.6);
  if(horn>0.){
    vec3 c=mix(vec3(.012,.012,.016),vec3(.12,.115,.12),white)*(.3+lam);
    return c+(.35*pow(sat(dot(n,normalize(key+v))),26.)+.14*graze)*mix(band(tint.x)+.25,vec3(.8),white);
  }
  // The sheen leans to the next colors as the feather turns, and never leaves its own.
  // The eye sees less of blue and violet, and they get more.
  vec3 hue=band(tint.x+.8*(ndv-.6)+.45*(own-.5))*(1.+.7*smoothstep(4.,5.,tint.x)),other=band(tint.x<3.5?tint.x+1.3:tint.x-1.2);
  float glow=.8+.5*loud,wing_=step(.5,piece);
  // It is black. Its color is only in the gloss, which runs over the feathers as they
  // turn to the lamp, in the light behind their edges, and a little in the thin vanes.
  float pane=wing_*shade*shade*vane*mix(.12,1.,smoothstep(.1,.9,t))*mix(.35,1.,smoothstep(.1,.6,reach))*(1.-.6*closed);
  // Most are all one or the other, and only that is worked out.
  vec3 dark=vec3(0.),pale=vec3(0.);
  if(white<.999){
    float gloss=pow(sat(dot(n,normalize(key+v))),16.),rim=pow(1.-ndv,3.6),throat=piece>3.5?1.:piece<.5?smoothstep(.12,.3,t)*.6:0.;
    // Soft reflected color remains on the belly and the undersides
    // of the wings even when the specular lobe turns away.
    dark=vec3(.0062,.0064,.0085)*(.3+lam)*shade
      +hue*(.032+.072*lam)*shade*vane
      +hue*shade*shade*vane*(.0025+(.2+.25*throat)*gloss+(.15+.35*(1.-wing_))*rim+.02*throat*lam)*glow
      // A cool light high behind the bird separates the folded
      // primaries from the night and from the next ray above.
      +mix(hue,vec3(.56,.78,1.),.41)*rim*(.27+.63*sat(.54*n.y-.73*n.z))*shade
      +other*shade*(.05+.1*throat)*gloss
      +hue*pane*(.024+.071*lam)*glow
      +hue*wing_*(.3*edge*(.12+.88*burn)+.13*burn*burn*burn*shade)*(.25+.75*lam)*glow;
  }
  if(white>.001){
    // The white one holds all seven: they show where its feathers are thin.
    vec3 all_=band(6.*sat(reach*.95+.25*(own-.5)+.35*(.5-ndv)));
    float ash=mix(.3,1.,shade*shade)*mix(.6,1.,vane)*(piece>.5?mix(.42,1.,smoothstep(.0,.7,t)):1.);
    pale=vec3(.95,.94,.95)*ash*(.13+.72*lam*lam)*mix(vec3(.62,.74,1.),vec3(1.04,1.,.93),lam)
      +(all_*.9*smoothstep(.02,.4,reach+.3*burn)+.06)*(.3*edge+.25*graze+.2*shine+.16*burn)+.16*shine;
  }
  vec3 c=mix(dark,pale,white);
  // The wire it sits on lights it from under its feet.
  c+=beam*mix(hue*.45+.05,vec3(1.),white)*(.35+.65*shade)*mix(sq(sat(.3-.8*n.y)),.25+.75*sat(.45-.75*n.y),white);
  // What is not yet a bird, or is one no longer, is light.
  float lit=smoothstep(.95,.3,there);
  vec3 own_=mix(hue,vec3(1.,.97,.92),white);
  return c*(1.-lit)+lit*(own_*mix(.1+.45*shade*shade*vane+1.1*graze+.6*edge+.3*burn,.34+.72*shade*shade*vane+.9*graze+.4*edge,white)+.06*white+.5*graze*graze);
}
`;

// A feather is thinner than a pixel at its edge, and a far bird is all edge. So each
// is drawn twice: first all that fills its pixels, then the edges, each laid over
// what is behind it by as much as it covers.
export const edges = /* glsl */ `
float covered(vec3 seen,float there){
  float lies=piece>2.5&&piece<3.5?1.:sat((1.-abs(feather.x))/max(1e-5,fwidth(feather.x)));
  float s=dot(normalize(face),normalize(cameraPosition-seen));
  s*=s;
  float round_=sat(s/max(1e-5,fwidth(s)));
  return (piece<.5?round_:lies)*thin*smoothstep(.18,.5,there);
}
`;
// Whose pixel it is, is settled before any of it is painted; only a bird that is
// coming or going has to be painted to know.
const early = (not) => `if(there>=1.){float own=covered(at,1.);if(${not('own')})discard;}`,
  inside = (v) => `${v}<.99`,
  outside = (v) => `${v}>=.99||${v}<.004`;
export const whole = {
  early: early(inside),
  fragment: `if(${inside('covers')})discard;gl_FragColor=vec4(c,1.);`,
};
export const fringe = {
  early: early(outside),
  fragment: `if(${outside('covers')})discard;gl_FragColor=vec4(c,covers);`,
  material: { transparent: true, depthWrite: false },
};
