import { tiles, outlines, smoothLine, high } from './tessera-tiles.js';

// What is drawn inside the tiles: feathers, scales, eyes. Red holds the lines,
// green the parts in the second color, blue the accents. A canvas is quick and
// gives clean mipmaps. One picture covers the 2 x 1.6 rectangle that repeats.
export const wide = 1024,
  tall = 820;
const red = '#f00',
  green = '#0f0',
  blue = '#00f',
  half = '#008000',
  black = '#000';

function pen(c) {
  const path = (points, closed) => {
    c.beginPath();
    for (const [x, y] of points.length > 2 ? smoothLine(points, 0.05) : points) c.lineTo(x, y);
    if (closed) c.closePath();
  };
  const p = {
    // Thick in the middle, thin at the ends, as a burin cuts.
    line(width, points, color = red) {
      const run = smoothLine(points, 0.03),
        n = run.length - 1;
      const left = [],
        right = [];
      run.forEach(([x, y], i) => {
        const [a, b] = run[Math.max(0, i - 1)],
          [u, v] = run[Math.min(n, i + 1)];
        const far = Math.hypot(u - a, v - b) || 1,
          w = (0.5 * width * (0.3 + 0.9 * Math.sin((Math.PI * (i + 0.4)) / (n + 0.8)))) / far;
        left.push([x - (v - b) * w, y + (u - a) * w]);
        right.unshift([x + (v - b) * w, y - (u - a) * w]);
      });
      c.fillStyle = color;
      c.beginPath();
      for (const [x, y] of [...left, ...right]) c.lineTo(x, y);
      c.fill();
    },
    shape(points, color = green) {
      c.fillStyle = color;
      path(points, true);
      c.fill();
    },
    dot(x, y, r, color = red, flat = 1) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, r, r * flat, 0, 0, 7);
      c.fill();
    },
    // Wipe down to bare color, then draw again.
    clear(x, y, r, flat = 1) {
      c.globalCompositeOperation = 'source-over';
      p.dot(x, y, r, black, flat);
      c.globalCompositeOperation = 'lighter';
    },
    inside(points, draw) {
      c.save();
      path(points, true);
      c.clip();
      draw();
      c.restore();
    },
    // Rows of overlapping arcs that open towards the angle a.
    scales(x0, y0, x1, y1, size, a, width = 0.007, color = red) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      const s = Math.sin(a),
        k = Math.cos(a),
        mx = (x0 + x1) / 2,
        my = (y0 + y1) / 2,
        r = Math.hypot(x1 - x0, y1 - y0) / 2;
      for (let i = 0, u = -r; u < r; i++, u += 0.8 * size)
        for (let v = -r + (i % 2) * 0.5 * size; v < r; v += size) {
          const x = mx + u * k - v * s,
            y = my + u * s + v * k;
          if (x < x0 - size || x > x1 + size || y < y0 - size || y > y1 + size) continue;
          c.moveTo(x + 0.56 * size * Math.cos(a - 1.2), y + 0.56 * size * Math.sin(a - 1.2));
          c.arc(x, y, 0.56 * size, a - 1.2, a + 1.2);
        }
      c.stroke();
    },
    // Lines from one curve to the other: feathers, fin rays, a mane.
    fan(from, to, n, width, bend = 0, color = red) {
      const a = smoothLine(from, 0.01),
        b = smoothLine(to, 0.01);
      const at = (run, t) => run[Math.round(t * (run.length - 1))];
      for (let i = 0; i < n; i++) {
        const [x, y] = at(a, (i + 0.5) / n),
          [u, v] = at(b, (i + 0.5) / n);
        p.line(
          width,
          [
            [x, y],
            [(x + u) / 2 - bend * (v - y), (y + v) / 2 + bend * (u - x)],
            [u, v],
          ],
          color
        );
      }
    },
    eye(x, y, r, look = 0) {
      p.clear(x, y, 1.75 * r);
      p.dot(x, y, 1.45 * r, blue);
      p.clear(x, y, r);
      p.dot(x, y, r, red);
      c.globalCompositeOperation = 'source-over';
      p.dot(x + 0.35 * r + look, y + 0.35 * r, 0.32 * r, black);
      c.globalCompositeOperation = 'lighter';
    },
    flip(draw, x = -1, y = 1) {
      c.save();
      c.scale(x, y);
      draw();
      c.restore();
    },
  };
  return p;
}

// A wing of the bird, tip up: small coverts in front, then two rows of quills.
// prettier-ignore
function wing(p) {
  const edge = [[-0.03, 0.72], [0.05, 0.57], [0.2, 0.66], [0.34, 0.7], [0.46, 0.62], [0.54, 0.46], [0.58, 0.3], [0.62, 0.17]];
  const mid = [[-0.09, 0.64], [-0.03, 0.52], [0.06, 0.45], [0.15, 0.42], [0.22, 0.36], [0.27, 0.28], [0.31, 0.19], [0.36, 0.1]];
  const fore = [[-0.13, 0.62], [-0.13, 0.5], [-0.1, 0.4], [-0.06, 0.32], [-0.02, 0.25], [0.02, 0.18], [0.06, 0.1]];
  p.shape([...edge, ...mid.slice().reverse()], half);
  p.fan(mid, edge, 13, 0.013, -0.08);
  p.fan(
    mid,
    edge.map(([x, y]) => [0.55 * x + 0.05, 0.55 * y + 0.18]),
    39,
    0.004,
    -0.08,
  );
  p.fan(fore, mid, 12, 0.009, -0.06);
  p.line(0.014, mid);
  p.line(0.011, fore);
  p.inside([[-0.42, 0.16], [-0.34, 0.36], [-0.25, 0.55], [-0.12, 0.7], ...fore.slice(1)], () =>
    p.scales(-0.45, 0.05, 0.1, 0.75, 0.062, -0.1, 0.007),
  );
}

// prettier-ignore
const draw = {
  bird: [
    (p) => {
      wing(p);
      p.flip(() => wing(p), 1, -1);
      p.shape(
        [[-1, 0], [-0.89, 0.053], [-0.865, 0], [-0.89, -0.04]],
        blue,
      );
      p.line(0.007, [[-1, 0], [-0.93, 0.005], [-0.87, -0.012]]);
      p.eye(-0.79, 0.045, 0.026);
      p.line(0.01, [[-0.5, 0.075], [-0.3, 0.12], [0.1, 0.1], [0.62, 0.09]]);
      p.line(0.01, [[-0.5, -0.07], [-0.3, -0.12], [0.1, -0.1], [0.62, -0.08]]);
      p.inside(
        [[-0.68, 0.07], [-0.3, 0.11], [0.3, 0.09], [0.3, -0.09], [-0.3, -0.11], [-0.68, -0.06]],
        () => p.scales(-0.7, -0.13, 0.3, 0.13, 0.05, 0, 0.005),
      );
      p.fan(
        [[0.58, 0.1], [0.6, 0], [0.58, -0.1]],
        [[0.9, 0.2], [0.99, 0.03], [0.9, -0.17]],
        7,
        0.011,
      );
      p.shape(
        [[0.84, 0.21], [0.93, 0.235], [0.99, 0], [0.9, -0.2], [0.82, -0.17], [0.88, 0]],
        half,
      );
    },
    (p) => {
      const body = [[-0.66, 0.06], [-0.4, 0.3], [-0.1, 0.5], [0.25, 0.56], [0.6, 0.47], [0.86, 0.15], [1.02, 0], [0.86, -0.15], [0.6, -0.5], [0.25, -0.6], [-0.1, -0.52], [-0.4, -0.3], [-0.66, -0.06]];
      const gill = [[0.5, 0.52], [0.42, 0.3], [0.38, 0], [0.42, -0.3], [0.5, -0.56]];
      p.shape([[-0.99, 0.2], [-0.62, 0.08], [-0.55, 0], [-0.62, -0.08], [-0.99, -0.2]]);
      p.fan(
        [[-0.6, 0.09], [-0.57, 0], [-0.6, -0.09]],
        [[-0.94, 0.23], [-0.97, 0], [-0.94, -0.23]],
        13,
        0.011,
      );
      for (const s of [1, -1])
        p.flip(
          () => {
            p.shape([[-0.42, 0.29], [-0.1, 0.5], [0.25, 0.57], [0.6, 0.48], [0.58, 0.72], [0.3, 0.72], [0, 0.85], [-0.3, 0.7], [-0.44, 0.5]]);
            p.fan(
              [[-0.4, 0.31], [-0.1, 0.5], [0.25, 0.57], [0.58, 0.49]],
              [[-0.44, 0.55], [-0.2, 0.68], [0.02, 0.8], [0.5, 0.74]],
              21,
              0.01,
              0.05,
            );
          },
          1,
          s,
        );
      p.line(0.012, body.slice(0, 7));
      p.line(0.012, body.slice(6));
      p.inside([...body.slice(0, 4), ...gill, ...body.slice(9)], () => {
        p.scales(-0.75, -0.65, 0.5, 0.6, 0.105, Math.PI, 0.0095);
        for (const x of [0.17, -0.24])
          p.shape(
            [[x + 0.07, 0.7], [x - 0.01, 0.1], [x + 0.05, -0.7], [x - 0.07, -0.7], [x - 0.13, 0.1], [x - 0.05, 0.7]],
            blue,
          );
      });
      p.line(0.018, gill);
      p.line(0.009, [[0.56, 0.4], [0.49, 0.2], [0.47, 0], [0.5, -0.25]]);
      p.eye(0.7, 0.12, 0.05);
      p.line(0.014, [[1, 0], [0.9, -0.045], [0.8, -0.045], [0.74, -0.08]]);
      // A small fin at the side.
      p.shape([[0.36, -0.12], [0.2, -0.08], [0.05, -0.2], [0.1, -0.36], [0.3, -0.3]]);
      p.fan(
        [[0.34, -0.12], [0.36, -0.2], [0.32, -0.28]],
        [[0.12, -0.12], [0.04, -0.22], [0.1, -0.35]],
        6,
        0.01,
      );
    },
  ],
  butterfly: [
    (p) => {
      for (const s of [1, -1])
        p.flip(() => {
          // Fore wing, hind wing, a dark margin with pale spots, and veins.
          p.shape([[0.2, 0.56], [0.42, 0.62], [0.63, 0.61], [0.77, 0.54], [0.86, 0.4], [0.9, 0.18], [0.92, -0.01], [1.1, -0.01], [1, 0.8], [0.1, 0.75]]);
          p.shape([[0.86, -0.08], [0.74, -0.14], [0.73, -0.24], [0.68, -0.33], [0.58, -0.4], [0.43, -0.43], [0.33, -0.5], [0.22, -0.44], [0.2, -0.7], [0.9, -0.6]]);
          for (const [x, y, r] of [[0.87, 0.5, 0.022], [0.92, 0.36, 0.019], [0.935, 0.22, 0.016], [0.76, 0.6, 0.02], [0.62, 0.64, 0.017]])
            p.clear(x, y, r);
          for (const [x, y] of [[0.75, -0.3], [0.67, -0.39], [0.55, -0.44], [0.78, -0.18]])
            p.clear(x, y, 0.017);
          p.line(0.02, [[0.05, 0.06], [0.35, 0.04], [0.65, 0], [0.96, -0.02]]);
          const root = [[0.04, 0.3], [0.05, 0.22], [0.05, 0.12]];
          p.fan(
            root,
            [[0.3, 0.6], [0.62, 0.62], [0.82, 0.5], [0.9, 0.3], [0.94, 0.06]],
            8,
            0.011,
            0.07,
          );
          p.fan(
            [[0.05, 0.04], [0.05, -0.1], [0.06, -0.2]],
            [[0.84, -0.08], [0.74, -0.24], [0.6, -0.4], [0.4, -0.46], [0.22, -0.46]],
            7,
            0.01,
            -0.06,
          );
          p.line(0.009, [[0.42, 0.44], [0.5, 0.3], [0.46, 0.16]]);
          p.line(0.009, [[0.36, -0.06], [0.42, -0.2], [0.34, -0.3]]);
          p.shape(
            [[0.12, 0.38], [0.36, 0.45], [0.42, 0.3], [0.34, 0.16], [0.12, 0.18]],
            '#0000a0',
          );
          p.clear(0.62, 0.34, 0.075);
          p.dot(0.62, 0.34, 0.075, blue);
          p.clear(0.62, 0.34, 0.045);
          p.dot(0.62, 0.34, 0.04);
          p.clear(0.55, -0.2, 0.085);
          p.dot(0.55, -0.2, 0.085, blue);
          p.clear(0.55, -0.2, 0.055);
          p.dot(0.55, -0.2, 0.05);
          p.clear(0.565, -0.185, 0.016);
          p.line(0.012, [[0.02, 0.58], [0.05, 0.68], [0.02, 0.78]]);
        }, s);
      p.shape(
        [[0, 0.62], [0.045, 0.54], [0.03, 0.46], [0.055, 0.36], [0.05, 0.14], [0.04, -0.1], [0.03, -0.4], [0, -0.62], [-0.03, -0.4], [-0.04, -0.1], [-0.05, 0.14], [-0.055, 0.36], [-0.03, 0.46], [-0.045, 0.54]],
        red,
      );
    },
    (p) => {
      for (const s of [1, -1])
        p.flip(() => {
          p.shape([[0.05, 0.34], [0.2, 0.36], [0.4, 0.24], [0.62, 0.12], [0.5, 0.06], [0.28, 0.16], [0.14, 0.16]]);
          p.fan(
            [[0.1, 0.5], [0.14, 0.2], [0.1, -0.12]],
            [[0.3, 0.33], [0.7, 0.14], [0.96, -0.08], [0.6, -0.1], [0.24, -0.14]],
            9,
            0.009,
            0.04,
          );
          for (let i = 0; i < 5; i++)
            p.line(0.014, [[0.06, 0.2 - 0.05 * i], [0.12, 0.19 - 0.05 * i], [0.17, 0.215 - 0.05 * i]]);
          for (const [x, y, r] of [[0.3, 0.04, 0.02], [0.42, 0.02, 0.016], [0.36, -0.05, 0.013], [0.24, -0.06, 0.018], [0.55, -0.02, 0.012], [0.14, -0.2, 0.012], [0.66, 0.02, 0.01]])
            p.dot(x, y, r, blue);
          p.eye(0.165, 0.6, 0.026);
          p.shape(
            [[0.06, 0.78], [0.13, 0.77], [0.18, 0.7], [0.12, 0.68], [0.07, 0.7]],
            blue,
          );
          p.line(0.01, [[0, 0.64], [0.07, 0.64], [0.12, 0.6]]);
        }, s);
      p.line(0.014, [[0, 0.5], [0.004, 0], [0, -0.8]]);
    },
  ],
  lizard: [
    (p) => {
      const spine = [[0.8, 0.5], [0.6, 0.41], [0.35, 0.27], [0.1, 0.11], [-0.15, -0.09], [-0.38, -0.27], [-0.62, -0.38], [-0.79, -0.5], [-0.82, -0.66], [-0.7, -0.87]];
      const run = smoothLine(spine, 0.012);
      // Bars across the back, thinner towards the tail.
      for (let i = 14; i < run.length - 6; i += 9) {
        const [x, y] = run[i],
          [u, v] = run[i + 3];
        const far = Math.hypot(u - x, v - y),
          w = (0.17 * (1 - (0.75 * i) / run.length)) / far;
        p.shape([[x - (v - y) * w, y + (u - x) * w], [u, v], [x + (v - y) * w, y - (u - x) * w], [x - 0.6 * (u - x), y - 0.6 * (v - y)]]);
      }
      p.scales(-1.05, -0.95, 1, 0.85, 0.07, 3.8, 0.0065, '#980000');
      p.line(0.02, spine);
      for (let i = 8; i < run.length - 4; i += 5) p.dot(...run[i], 0.013, blue);
      // The head is smooth, with two gold eyes and a mouth.
      p.inside(
        [[0.5, 0.45], [0.55, 0.66], [0.72, 0.7], [0.95, 0.56], [0.97, 0.4], [0.8, 0.3], [0.64, 0.24]],
        () => p.clear(0.76, 0.48, 0.3),
      );
      p.line(0.012, [[0.53, 0.63], [0.58, 0.47], [0.7, 0.28]]);
      p.eye(0.69, 0.585, 0.03);
      p.eye(0.8, 0.39, 0.03);
      p.dot(0.89, 0.5, 0.008);
      p.dot(0.915, 0.455, 0.008);
      const toes = [
        [
          [-0.7, 0.24],
          [[-0.84, 0.28], [-0.88, 0.2], [-0.94, 0.08]],
        ],
        [
          [-0.28, 0.65],
          [[-0.4, 0.71], [-0.32, 0.77], [-0.2, 0.8], [-0.06, 0.79]],
        ],
        [
          [0.78, -0.08],
          [[0.95, -0.01], [0.94, -0.07], [0.87, -0.13], [0.77, -0.19]],
        ],
        [
          [0.17, -0.62],
          [[0.28, -0.66], [0.2, -0.72], [0.1, -0.75], [0.02, -0.76]],
        ],
      ];
      for (const [from, tips] of toes)
        for (const tip of tips) p.line(0.012, [from, [(from[0] + tip[0]) / 2, (from[1] + tip[1]) / 2], tip]);
    },
  ],
  pegasus: [
    (p) => {
      const edge = [[0.05, 0.8], [0.27, 0.85], [0.48, 0.93], [0.61, 0.83], [0.63, 0.71], [0.54, 0.56], [0.46, 0.44], [0.43, 0.33], [0.42, 0.22]];
      const mid = [[0, 0.72], [0.1, 0.7], [0.24, 0.7], [0.33, 0.66], [0.35, 0.56], [0.31, 0.46], [0.27, 0.36], [0.25, 0.27], [0.25, 0.18]];
      const fore = [[-0.05, 0.6], [0.04, 0.57], [0.11, 0.54], [0.14, 0.46], [0.13, 0.37], [0.11, 0.27], [0.1, 0.18]];
      p.shape([...edge, ...mid.slice().reverse()], half);
      p.fan(mid, edge, 11, 0.015, 0.07);
      p.fan(
        mid,
        edge.map(([x, y]) => [0.6 * x + 0.13, 0.6 * y + 0.24]),
        33,
        0.004,
        0.07,
      );
      p.fan(fore, mid, 9, 0.01, 0.05);
      p.line(0.014, mid);
      p.line(0.012, fore);
      p.inside([[-0.09, 0.12], [-0.05, 0.3], [-0.05, 0.5], [-0.08, 0.62], ...fore], () =>
        p.scales(-0.12, 0.1, 0.2, 0.65, 0.058, 0.5, 0.007),
      );
      p.line(0.016, [[-0.09, 0.14], [0, 0.13], [0.1, 0.17], [0.26, 0.17], [0.42, 0.2]]);
      // Head: eye, nostril, mouth, cheek, bridle.
      p.eye(-0.74, 0.27, 0.027);
      p.dot(-0.94, 0.09, 0.011);
      p.line(0.01, [[-0.95, 0.02], [-0.88, 0.05], [-0.82, 0.055]]);
      p.line(0.011, [[-0.66, 0.36], [-0.58, 0.27], [-0.62, 0.16]]);
      p.line(
        0.014,
        [[-0.86, 0.29], [-0.83, 0.17], [-0.81, 0.07]],
        blue,
      );
      p.line(
        0.014,
        [[-0.7, 0.45], [-0.66, 0.3], [-0.67, 0.12]],
        blue,
      );
      p.line(
        0.012,
        [[-0.83, 0.17], [-0.74, 0.19], [-0.67, 0.2]],
        blue,
      );
      p.shape(
        [[-0.64, 0.54], [-0.67, 0.46], [-0.61, 0.44]],
        half,
      );
      // Mane.
      p.shape(
        [[-0.6, 0.5], [-0.46, 0.38], [-0.22, 0.25], [-0.11, 0.1], [-0.22, 0.12], [-0.36, 0.22], [-0.5, 0.3], [-0.58, 0.4]],
        half,
      );
      p.fan(
        [[-0.6, 0.46], [-0.48, 0.39], [-0.34, 0.31], [-0.22, 0.25], [-0.13, 0.13]],
        [[-0.55, 0.35], [-0.44, 0.24], [-0.3, 0.16], [-0.2, 0.1], [-0.14, 0.04]],
        13,
        0.011,
        -0.2,
      );
      // The leg behind, dapples, shoulder, haunch and belly.
      p.shape([[-0.12, -0.5], [-0.16, -0.3], [0.1, -0.24], [0.28, -0.32], [0.12, -0.56], [0.06, -0.8], [-0.03, -0.8]], half);
      for (const [x, y, r] of [[0.52, 0, 0.045], [0.62, -0.1, 0.05], [0.47, -0.13, 0.04], [0.74, -0.2, 0.042], [0.64, -0.24, 0.032], [0.78, -0.07, 0.032], [0.4, 0.04, 0.026], [0.16, 0.02, 0.03], [0.05, -0.06, 0.036], [0.2, -0.1, 0.026], [-0.3, -0.05, 0.03], [-0.28, -0.18, 0.026]])
        p.dot(x, y, r, half, 0.8);
      p.line(0.012, [[-0.33, 0.1], [-0.2, 0], [-0.16, -0.16], [-0.2, -0.32]]);
      p.line(0.012, [[0.36, 0.1], [0.32, -0.05], [0.38, -0.2], [0.5, -0.3]]);
      p.line(0.009, [[0.62, -0.3], [0.66, -0.18], [0.7, -0.02]]);
      p.line(0.009, [[-0.02, -0.5], [0.05, -0.36], [0.16, -0.24]]);
      p.line(0.009, [[-0.44, -0.3], [-0.34, -0.26], [-0.22, -0.3]]);
      // Tail.
      p.shape(
        [[0.52, 0.17], [0.7, 0.24], [0.86, 0.22], [0.92, 0.1], [0.95, -0.05], [1.05, 0.05], [0.95, 0.32], [0.7, 0.36], [0.5, 0.26]],
        half,
      );
      p.fan(
        [[0.5, 0.2], [0.51, 0.15], [0.52, 0.1]],
        [[0.8, 0.29], [0.86, 0.2], [0.84, 0.12]],
        6,
        0.01,
        0.08,
      );
      p.fan(
        [[0.8, 0.29], [0.84, 0.2], [0.84, 0.12]],
        [[0.975, 0.1], [0.96, 0.03], [0.93, -0.08]],
        6,
        0.01,
        0.14,
      );
      // Hooves.
      for (const hoof of [
        [[-0.6, -0.53], [-0.46, -0.52], [-0.48, -0.7], [-0.62, -0.7]],
        [[-0.07, -0.64], [0.08, -0.62], [0.08, -0.82], [-0.08, -0.82]],
        [[0.8, -0.53], [0.98, -0.5], [0.98, -0.72], [0.82, -0.72]],
      ])
        p.shape(hoof, blue);
    },
  ],
  cat: [
    (p) => {
      // Tabby stripes from the back and round the tail.
      for (const [x, y, u, v] of [[0.06, 0.3, -0.16, 0.13], [0.16, 0.17, -0.06, 0], [0.28, 0.06, 0.08, -0.12], [0.4, 0.01, 0.24, -0.2], [0.55, 0.02, 0.44, -0.22]])
        p.shape([[x, y + 0.02], [(x + u) / 2 - 0.03, (y + v) / 2], [u, v], [(x + u) / 2 + 0.05, (y + v) / 2 - 0.05], [x + 0.07, y - 0.05]]);
      for (const [x, y, a] of [[0.78, 0.12, 0.1], [0.84, 0.28, 0], [0.9, 0.43, -0.3], [1.02, 0.52, -0.9]])
        p.shape([[x - 0.2 * Math.cos(a), y - 0.2 * Math.sin(a)], [x, y + 0.035], [x + 0.2 * Math.cos(a), y + 0.2 * Math.sin(a)], [x, y - 0.035]]);
      for (const [x, s] of [[-0.42, 0.75], [-0.32, 1], [-0.22, 0.75]])
        p.shape([[x - 0.02, 0.74], [x + 0.02, 0.74], [x, 0.74 - 0.13 * s]]);
      // Face.
      p.shape(
        [[-0.56, 0.79], [-0.56, 0.7], [-0.47, 0.71]],
        blue,
      );
      p.shape(
        [[-0.02, 0.77], [-0.12, 0.71], [-0.02, 0.68]],
        blue,
      );
      for (const [x, y] of [[-0.46, 0.51], [-0.17, 0.51]]) {
        p.dot(x, y, 0.066, blue, 0.92);
        p.clear(x, y, 0.028, 1.9);
        p.dot(x, y, 0.024, red, 2.1);
        p.clear(x + 0.02, y + 0.025, 0.012);
        p.line(0.016, [[x - 0.075, y - 0.01], [x - 0.03, y + 0.06], [x + 0.03, y + 0.06], [x + 0.075, y - 0.01]]);
      }
      p.shape(
        [[-0.35, 0.435], [-0.28, 0.435], [-0.315, 0.4]],
        red,
      );
      p.line(0.011, [[-0.315, 0.41], [-0.33, 0.36], [-0.4, 0.355], [-0.43, 0.38]]);
      p.line(0.011, [[-0.315, 0.41], [-0.3, 0.36], [-0.23, 0.355], [-0.2, 0.38]]);
      for (const k of [-1, 0, 1]) {
        p.line(0.006, [[-0.44, 0.41 + 0.012 * k], [-0.52, 0.415 + 0.03 * k], [-0.6, 0.41 + 0.055 * k]]);
        p.line(0.006, [[-0.19, 0.41 + 0.012 * k], [-0.09, 0.415 + 0.03 * k], [0.01, 0.41 + 0.055 * k]]);
      }
      // Collar and bell.
      p.line(
        0.05,
        [[-0.55, 0.25], [-0.4, 0.26], [-0.2, 0.27], [0.08, 0.31]],
        blue,
      );
      p.clear(-0.33, 0.2, 0.05);
      p.dot(-0.33, 0.2, 0.05, blue);
      p.line(0.01, [[-0.38, 0.2], [-0.33, 0.19], [-0.28, 0.2]]);
      p.dot(-0.33, 0.175, 0.01);
      // Paws, legs and haunch.
      for (const x of [-0.93, -0.89, -0.85])
        p.line(0.011, [[x, 0.03], [x + 0.03, -0.01], [x + 0.03, -0.05]]);
      p.line(0.011, [[-0.6, 0.02], [-0.48, 0.04], [-0.4, 0.1]]);
      for (const x of [-0.42, -0.36, -0.3])
        p.line(0.011, [[x, -0.64], [x - 0.01, -0.68], [x, -0.74]]);
      p.line(0.012, [[-0.12, -0.2], [-0.13, -0.05], [-0.2, 0.08]]);
      p.line(0.014, [[0.78, -0.45], [0.62, -0.36], [0.48, -0.42], [0.42, -0.58], [0.46, -0.72]]);
      for (const x of [0.5, 0.56, 0.62])
        p.line(0.011, [[x, -0.7], [x - 0.01, -0.74], [x, -0.79]]);
      p.line(0.008, [[-0.02, -0.12], [0.08, -0.16], [0.16, -0.12]]);
    },
  ],
};

// Draws a little on every call of next(), and returns the pixels at the end.
export function* inkwork(name) {
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = tall;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = black;
  c.fillRect(0, 0, wide, tall);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  const p = pen(c),
    tile = tiles[name],
    scale = [wide / 2, tall / (2 * high)];
  for (const [side, edges] of outlines(tile).entries()) {
    const line = edges.flat(),
      far = [0, 1].map((k) => Math.max(...line.map((v) => Math.abs(v[k]))));
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const x = 2 * i + side,
          y = 2 * high * j + side * high;
        if (Math.abs(x - 1) > 1 + far[0] || Math.abs(y - high) > high + far[1]) continue;
        c.setTransform(scale[0], 0, 0, scale[1], x * scale[0], y * scale[1]);
        c.save();
        c.beginPath();
        for (const [u, v] of line) c.lineTo(u, v);
        c.clip();
        if (side && tile.twin === 'glide') c.scale(-1, 1);
        (draw[name][side] ?? draw[name][0])(p);
        c.restore();
        yield;
      }
  }
  return c.getImageData(0, 0, wide, tall).data;
}
