import { mix, smooth } from '../random.js';

const { sin, cos, PI, max } = Math;
const TAU = 2 * PI;

// Two bodies for the sculpture, modeled in the round (see umbra-statue.js):
// what lies coiled there before a great moment, and what stands up out of it.

// A slit of an eye that burns through. Closed it is a mere scratch.
const eye = (st, x, y, d, side, long, high) =>
  st.skin(
    [
      [x - side * long * 0.5, y - high * 0.35, d + 0.012],
      [x + side * long * 0.1, y - high * 0.5, d + 0.008],
      [x + side * long * 0.55, y + high * 0.75, d - 0.03],
      [x - side * long * 0.05, y + high * 0.4, d + 0.004],
    ],
    [
      [0, 1, 2],
      [0, 2, 3],
    ],
    1,
    1,
    14,
  );

// The serpent. Its thorned body is tied into a star that slides through itself,
// and out of the notch on top its head watches the room.
const RUN = 130;
export function serpent(st, { slide = 0, turn = 0, tight = 0, bristle = 0, open = 0, look = 0, sway = 0, gape = 0, size = 1, tremble = 0 } = {}) {
  st.at([tremble, -0.13, 0], { scale: size, turn: 0.12 * sin(0.3 * turn) }, () => {
    const from = PI / 5 - TAU * 0.95,
      path = [];
    for (let i = 0; i <= RUN; i++) {
      const s = i / RUN,
        a = from + TAU * 0.95 * s;
      const r = 0.6 + 0.34 * cos(5 * a) * (1 - 0.12 * tight) + 0.05 * sin(2 * a + 0.5 * turn),
        q = 2 * a - PI / 10 + 0.1 * sin(a + 0.7 * turn);
      const thick = (0.074 + 0.034 * tight + 0.012 * sin(9 * TAU * s - 1.4 * slide)) * smooth(-0.02, 0.2, s) * (1 - 0.18 * smooth(0.9, 1, s));
      path.push([1.24 * r * cos(q), 0.9 * r * sin(q), 0.2 * sin(5 * a), max(0.006, thick)]);
    }
    // The neck comes forward out of the middle, up, and over.
    const [ex, ey, ed] = path[RUN];
    const hx = 0.08 * sway + 0.05 * look,
      hy = 0.93 + 0.05 * bristle - 0.05 * tight,
      hd = 0.3 + 0.1 * gape;
    const neck = [
      path[RUN],
      [ex - 0.09, ey + 0.13, ed + 0.24, 0.088],
      [0.02 + 0.3 * hx, 0.56, 0.3, 0.092],
      [0.6 * hx - 0.05, 0.75, 0.16, 0.088],
      [hx, hy - 0.02, hd - 0.16, 0.08],
      [hx, hy, hd - 0.03, 0.085],
    ];
    st.limb(path, { steps: 1, side: [0, 0, 1] });
    st.limb(neck, { steps: 6, side: [1, 0, 0.1], weight: 1.3 });
    // A crest of spines down the back of the neck.
    for (let i = 0; i < 6; i++) {
      const f = i / 5,
        y = mix(0.42, hy - 0.02, f),
        d = mix(0.24, hd - 0.2, f);
      st.spike([0.6 * f * hx, y, d - 0.04], [0.6 * f * hx, y + 0.05 + 0.08 * bristle, d - 0.2 - 0.05 * sin(PI * f) - 0.06 * bristle], 0.036, 2);
    }
    // Thorns ride along on its back, hooked one way, and rise when it strains.
    const thorns = 58;
    for (let k = 0; k < thorns; k++) {
      const s = ((((k + 0.55 * slide) % thorns) + thorns) % thorns) / thorns,
        f = 0.05 + 0.93 * s,
        i = Math.min(RUN - 1, Math.floor(f * RUN)),
        g = f * RUN - i;
      const p = path[i],
        o = path[i + 1];
      const tu = o[0] - p[0],
        ty = o[1] - p[1],
        l = 1 / (Math.hypot(tu, ty) + 1e-6);
      const out = k % 2 ? 1 : -1,
        nu = -ty * l * out,
        ny = tu * l * out;
      const r = p[3],
        grown = smooth(0, 0.06, s) * smooth(1, 0.94, s),
        long = (0.15 + 0.05 * sin(k * 2.4) + 0.08 * bristle) * (0.5 + 5 * r) * grown,
        lean = mix(0.75, 0.2, bristle) * long;
      const u = mix(p[0], o[0], g),
        y = mix(p[1], o[1], g),
        d = mix(p[2], o[2], g);
      st.spike([u + 0.7 * r * nu, y + 0.7 * r * ny, d], [u + (r + long) * nu - lean * tu * l, y + (r + long) * ny - lean * ty * l, d + 0.02], 0.042 * grown, 2.6);
    }
    // A hood of spines and torn skin, shut along the neck until it is roused.
    for (const side of [-1, 1]) {
      const rays = 5,
        web = [],
        faces = [];
      for (let i = 0; i < rays; i++) {
        const f = i / (rays - 1),
          a = mix(-1.15, 1.0, f) * mix(0.45, 1, open) + mix(-0.9, 0.1, open),
          long = (0.3 + 0.26 * sin(PI * (0.22 + 0.62 * f))) * mix(0.5, 1, open);
        const root = [side * 0.045 + mix(0.02, 0.8, f) * hx, mix(0.52, hy - 0.03, f), mix(0.24, 0.12, f)];
        const tip = [root[0] + side * long * cos(a), root[1] + long * sin(a), root[2] - 0.1 - 0.14 * open];
        const mid = [mix(root[0], tip[0], 0.55), mix(root[1], tip[1], 0.55) + 0.02, mix(root[2], tip[2], 0.55) + 0.03];
        st.limb([[...root, 0.03], [...mid, 0.02], [...tip, 0.004]], { steps: 3, weight: 1.2 });
        web.push(root, mid, [mix(mid[0], tip[0], 0.72), mix(mid[1], tip[1], 0.72), mix(mid[2], tip[2], 0.72)]);
        if (i < rays - 1) {
          const j = 3 * i;
          faces.push([j, j + 1, j + 4], [j, j + 4, j + 3]);
        }
      }
      // Between two rays the edge hangs in.
      for (let i = 0; i < rays - 1; i++) {
        const [a, b, c, d] = [web[3 * i + 1], web[3 * i + 2], web[3 * i + 4], web[3 * i + 5]];
        const at = web.length;
        web.push([(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4]);
        faces.push([3 * i + 1, 3 * i + 2, at], [3 * i + 1, at, 3 * i + 4], [3 * i + 4, at, 3 * i + 5]);
      }
      st.skin(web, faces, 0.86);
    }
    // The head: a flat wedge, wide at the jaws, with two pairs of horns.
    st.at([hx, hy + 0.03, hd], { turn: 0.85 * look, nod: 0.16 - 0.24 * gape, tip: 0.1 * sway, scale: 1.34 }, () => {
      st.limb([[0, 0.02, -0.1, 0.07], [0, 0.03, 0.0, 0.09], [0, 0.015, 0.12, 0.066], [0, 0.0, 0.23, 0.05], [0, -0.005, 0.3, 0.034]], { steps: 4, side: [1, 0, 0], weight: 2 });
      for (const s of [-1, 1]) {
        // Cheeks, brows, horns.
        st.limb([[s * 0.06, 0.0, -0.08, 0.05], [s * 0.112, -0.005, -0.01, 0.052], [s * 0.075, -0.005, 0.12, 0.04], [s * 0.035, -0.01, 0.27, 0.026]], { steps: 3, side: [0, 1, 0], weight: 1.8 });
        st.limb([[s * 0.055, 0.075, -0.05, 0.03], [s * 0.095, 0.085, 0.04, 0.026], [s * 0.05, 0.05, 0.15, 0.014]], { steps: 3, side: [0, 1, 0], weight: 2 });
        st.limb([[s * 0.06, 0.09, -0.02, 0.04], [s * 0.12, 0.17, -0.12, 0.034], [s * 0.19, 0.2, -0.24, 0.025], [s * 0.24, 0.3, -0.36, 0.003]], { steps: 4, weight: 2 });
        st.limb([[s * 0.1, 0.02, -0.08, 0.03], [s * 0.19, 0.03, -0.16, 0.022], [s * 0.27, 0.09, -0.2, 0.003]], { steps: 4, weight: 2 });
        // Fangs of the upper jaw fold down as it opens.
        st.spike([s * 0.042, -0.02, 0.23], [s * 0.04, -0.045 - 0.11 * mix(0.3, 1, gape), 0.24 - 0.03 * gape], 0.016, 2.5);
        eye(st, s * 0.07, 0.045, 0.115, s, 0.085, mix(0.012, 0.042, open));
      }
      st.at([0, -0.03, -0.04], { nod: 0.1 + 0.95 * gape }, () => {
        for (const s of [-1, 1]) {
          st.limb([[s * 0.085, -0.01, 0, 0.034], [s * 0.07, -0.03, 0.13, 0.026], [s * 0.012, -0.02, 0.3, 0.02]], { steps: 3, side: [0, 1, 0], weight: 1.8 });
          st.spike([s * 0.035, -0.01, 0.25], [s * 0.035, 0.05, 0.26], 0.012, 2);
        }
      });
    });
  });
}

// One wing: an arm, four long fingers, and torn skin between them.
// open 0 is folded about the body like a cloak, 1 is wide.
function wing(st, side, open, beat) {
  const o = open;
  const shoulder = [side * 0.12, 0.3, -0.13];
  const elbow = [side * mix(0.36, 0.5, o), mix(0.5, 0.58, o) + 0.05 * beat, mix(-0.12, -0.34, o)],
    wrist = [side * mix(0.27, 0.86, o), mix(0.82, 1.03, o) + 0.12 * beat, mix(0.03, -0.38, o)];
  const reach = [
    [mix(0.2, 0.62, o), mix(-0.5, 0.04, o), mix(0.28, 0.02, o)],
    [mix(0.28, 0.66, o), mix(-0.94, -0.42, o), mix(0.26, -0.06, o)],
    [mix(0.27, 0.36, o), mix(-1.22, -0.86, o), mix(0.1, -0.14, o)],
    [mix(0.16, -0.08, o), mix(-1.34, -1.08, o), mix(-0.1, -0.06, o)],
  ];
  const tips = reach.map(([x, y, d], i) => [wrist[0] + side * x, wrist[1] + y + beat * (0.12 - 0.05 * i), wrist[2] + d]);
  const mids = tips.map((p, i) => [mix(wrist[0], p[0], 0.5) + side * (0.09 - 0.02 * i), mix(wrist[1], p[1], 0.5) + 0.07 * o, mix(wrist[2], p[2], 0.5) - 0.05]);
  st.limb([[...shoulder, 0.075], [...elbow, 0.05], [...wrist, 0.04]], { steps: 7, weight: 1.2 });
  st.spike(wrist, [wrist[0] + side * 0.05, wrist[1] + 0.16, wrist[2] + 0.09], 0.032, 1.5);
  tips.forEach((p, i) => st.limb([[...wrist, 0.032], [...mids[i], 0.023], [...p, 0.004]], { steps: 6, weight: 1.3 }));
  // The skin: a strip from finger to finger, and one from the last to the hip.
  const hip = [side * 0.07, -0.3, -0.12],
    rows = [...mids.map((m, i) => [wrist, m, tips[i]]), [elbow, [mix(shoulder[0], hip[0], 0.5), 0.02, -0.14], hip]];
  const steps = 5,
    points = [],
    faces = [];
  const along = ([a, b, c], t) => {
    const p = (1 - t) * (1 - t),
      q = 2 * t * (1 - t),
      r = t * t;
    // through b in the middle
    return a.map((v, j) => p * v + q * (2 * b[j] - 0.5 * (v + c[j])) + r * c[j]);
  };
  for (let i = 0; i < 4; i++) {
    const at = points.length;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps,
        a = along(rows[i], t),
        b = along(rows[i + 1], t);
      // The free edge is drawn in toward the wrist, and ragged.
      const sag = 0.27 * t * t * (1 + 0.16 * sin(7.3 * i + 2 * k)),
        c = a.map((v, j) => mix(mix(v, b[j], 0.33), wrist[j], sag)),
        d = a.map((v, j) => mix(mix(v, b[j], 0.68), wrist[j], sag * 0.86));
      points.push(a, c, d, b);
      if (k)
        for (let j = 0; j < 3; j++) {
          const n = at + 4 * k + j;
          // A rent here and there.
          if ((i === 1 && k === 4 && j === 1) || (i === 2 && k === 3 && j === 1)) continue;
          faces.push([n - 4, n - 3, n], [n, n - 3, n + 1]);
        }
    }
  }
  st.skin(points, faces, 0.84);
}

// A thing with horns that crouches on a broken pinnacle, wrapped in its wings.
export function fiend(st, { t = 0, open = 1, roar = 0, look = 0, turn = 0, beat = 0, size = 1 } = {}) {
  const heave = 0.012 * sin(1.7 * t) * (1 - roar);
  st.at([0, size - 1, 0], { turn, scale: size }, () => {
    // The top of a spire: a broken shaft, a neck, and the slab it sits on.
    const lathe = [[-1.04, 0.05], [-0.99, 0.12], [-0.955, 0.12], [-0.95, 0.17], [-0.92, 0.17], [-0.915, 0.13], [-0.85, 0.15], [-0.8, 0.22], [-0.78, 0.3], [-0.74, 0.31], [-0.735, 0.27], [-0.7, 0.27], [-0.69, 0.32], [-0.655, 0.32]];
    st.limb(lathe.map(([y, r]) => [0, y, 0, r]), { steps: 1, side: [1, 0, 0], weight: 0.6, turned: true });
    // A barbed tail round the stone.
    const w = 0.05 * sin(1.1 * t);
    st.limb([[0, -0.42, -0.16, 0.06], [-0.24, -0.55, -0.24, 0.04], [-0.42 + w, -0.78, -0.08, 0.03], [-0.36 + w, -0.92, 0.2, 0.022], [-0.52 + 2 * w, -0.88, 0.34, 0.014]], { steps: 6 });
    st.skin([[-0.5 + 2 * w, -0.89, 0.32], [-0.53 + 2 * w, -0.8, 0.38], [-0.68 + 2 * w, -0.86, 0.5], [-0.55 + 2 * w, -0.96, 0.37]], [[0, 1, 2], [0, 2, 3]], 1);
    for (const side of [-1, 1]) wing(st, side, open, beat);
    // A starved trunk that leans out over the edge: hips, a spine, hoops of ribs.
    st.limb([[0, -0.52, -0.06, 0.12], [0, -0.38, -0.1, 0.13], [0, -0.22, -0.13, 0.072], [0, -0.04, -0.13, 0.062], [0, 0.16, -0.1, 0.07], [0, 0.34, -0.03, 0.08]], { steps: 4, side: [1, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const y = 0.215 - 0.092 * i,
        a = (0.2 - 0.026 * i) * (1 + 3 * heave),
        b = 0.15 - 0.012 * i,
        hoop = [];
      for (let k = 0; k <= 10; k++) {
        const q = (TAU * k) / 10;
        hoop.push([a * sin(q), y - 0.016 * cos(q), -0.0 - b * cos(q), 0.021]);
      }
      st.limb(hoop, { steps: 2, side: [0, 1, 0], weight: 1.2 });
    }
    st.limb([[0, 0.24, 0.15, 0.036], [0, 0.08, 0.155, 0.03], [0, -0.07, 0.12, 0.014]], { steps: 3, side: [1, 0, 0] });
    // Shoulders.
    st.limb([[-0.23, 0.25, 0, 0.07], [-0.12, 0.34, -0.03, 0.085], [0, 0.35, -0.02, 0.09], [0.12, 0.34, -0.03, 0.085], [0.23, 0.25, 0, 0.07]], { steps: 4, side: [0, 0, 1] });
    for (const side of [-1, 1]) {
      // Knees high beside the ribs, heels under it, hooks over the edge.
      const knee = [side * 0.37, -0.13, 0.17],
        heel = [side * 0.25, -0.61, 0.1];
      st.limb([[side * 0.09, -0.44, -0.05, 0.11], [side * 0.24, -0.33, 0.08, 0.1], [...knee, 0.058]], { steps: 5 });
      st.limb([[...knee, 0.058], [side * 0.35, -0.36, 0.08, 0.048], [...heel, 0.034]], { steps: 5 });
      st.spike(knee, [side * 0.44, 0.03, 0.2], 0.04, 1.3);
      for (let i = -1; i <= 1; i++)
        st.limb([[...heel, 0.03], [heel[0] + 0.055 * i + side * 0.02, -0.63, 0.27, 0.028], [heel[0] + 0.075 * i + side * 0.03, -0.8, 0.35, 0.003]], { steps: 4, weight: 1.3 });
      // Arms hang before it, and are thrown wide when it roars.
      const elbow = [side * mix(0.4, 0.44, roar), mix(0.04, 0.12, roar), mix(0.12, 0.16, roar)],
        hand = [side * mix(0.27, 0.6, roar), mix(-0.22, 0.3, roar), mix(0.33, 0.36, roar)];
      st.limb([[side * 0.22, 0.25, 0, 0.055], [...elbow, 0.037], [...hand, 0.032]], { steps: 6, weight: 1.2 });
      for (let i = 0; i < 4; i++) {
        const f = (i - 1.5) * 0.055;
        st.limb(
          [
            [...hand, 0.022],
            [hand[0] + side * (0.02 + 0.07 * roar) + f, hand[1] + mix(-0.07, 0.09, roar) + 0.4 * f * side * roar, hand[2] + 0.06, 0.018],
            [hand[0] + side * 0.05 * roar + 1.5 * f, hand[1] + mix(-0.19, 0.17, roar), hand[2] + 0.1 + 0.05 * roar, 0.003],
          ],
          { steps: 4, weight: 1.4 },
        );
      }
    }
    // The skull on a bent neck.
    const hy = 0.6 + 0.04 * roar;
    st.limb([[0, 0.32, -0.02, 0.09], [0, 0.45, 0.06, 0.07], [0, hy - 0.02, 0.12, 0.07]], { steps: 4, side: [1, 0, 0], weight: 1.3 });
    st.at([0, hy, 0.16], { turn: look, nod: 0.2 - 0.5 * roar, tip: 0.12 * look, scale: 1.16 }, () => {
      st.limb([[0, 0.05, -0.1, 0.07], [0, 0.06, -0.01, 0.095], [0, 0.02, 0.1, 0.07], [0, -0.012, 0.22, 0.046], [0, -0.022, 0.33, 0.034]], { steps: 4, side: [1, 0, 0], weight: 2 });
      for (const s of [-1, 1]) {
        st.limb([[s * 0.075, 0.0, -0.06, 0.036], [s * 0.095, -0.005, 0.04, 0.03], [s * 0.05, -0.025, 0.16, 0.026], [s * 0.022, -0.035, 0.31, 0.016]], { steps: 3, side: [0, 1, 0], weight: 2 });
        st.limb([[s * 0.09, 0.115, -0.02, 0.026], [s * 0.08, 0.09, 0.08, 0.026], [s * 0.025, 0.04, 0.15, 0.016]], { steps: 3, side: [0, 1, 0], weight: 2 });
        // Horns that sweep out, back and up; a second pair below, like a ram's.
        st.limb([[s * 0.055, 0.12, -0.04, 0.05], [s * 0.15, 0.25, -0.12, 0.042], [s * 0.3, 0.32, -0.15, 0.033], [s * 0.42, 0.42, -0.07, 0.022], [s * 0.44, 0.56, 0.03, 0.003]], { steps: 6, weight: 2 });
        st.limb([[s * 0.09, 0.06, -0.07, 0.038], [s * 0.2, 0.07, -0.13, 0.03], [s * 0.26, -0.03, -0.08, 0.022], [s * 0.21, -0.12, 0.02, 0.003]], { steps: 5, weight: 2 });
        for (let i = 0; i < 4; i++)
          st.spike([s * (0.024 + 0.007 * i), -0.035, 0.32 - 0.05 * i], [s * (0.024 + 0.008 * i), -0.085 - (i === 1 ? 0.04 : 0), 0.325 - 0.05 * i], 0.012, 2);
        eye(st, s * 0.062, 0.052, 0.115, s, 0.075, 0.036);
      }
      st.at([0, -0.02, -0.03], { nod: 0.08 + 0.72 * roar }, () => {
        for (const s of [-1, 1]) {
          st.limb([[s * 0.075, -0.01, 0, 0.032], [s * 0.05, -0.045, 0.15, 0.024], [s * 0.01, -0.04, 0.32, 0.02]], { steps: 3, side: [0, 1, 0], weight: 2 });
          for (let i = 0; i < 3; i++) st.spike([s * (0.016 + 0.008 * i), -0.03, 0.31 - 0.06 * i], [s * (0.016 + 0.008 * i), 0.022, 0.315 - 0.06 * i], 0.011, 2);
        }
        // A beard of bone.
        st.spike([0, -0.05, 0.3], [0, -0.17, 0.34], 0.022, 2);
      });
    });
  });
}
