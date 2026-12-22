// Animals drawn with one line that never leaves the paper. x and y in
// hundredths, y up. The line is a smooth curve through its points, and ! makes
// a corner. The eye is not part of it: there a marble sits.
const drawings = {
  elephant: {
    eye: [68, 132],
    line: `-124 30 -118 58 -108 90 -98 110 -76 138 -44 153 -8 153 18 147 36 152
      26 134 4 116 -2 88 16 70 38 80 48 108 47 134 36 152 54 170 80 169 100 148 112 118 122 88 136 72 150 74 157 94
      ! 173 89 ! 168 60 150 41 126 45 110 68 100 90 84 90 76 74 73 46 74 12
      ! 38 9 ! 41 46 32 64 4 56 -28 61 -40 44 -38 8 ! -74 5 ! -74 40 -84 68 -93 90 -98 110`,
  },
  cat: {
    eye: [52, 160],
    line: `-52 84 -70 98 -94 96 -106 76 -98 50 -76 40 -58 54 -46 84 -26 112 -6 132 0 156 -2 178 ! -4 210 ! 20 196 44 196
      ! 66 210 ! 68 184 72 168 80 157 ! 74 144 56 138 48 128 54 104 54 74 48 44 50 20 68 9 ! 54 3 36 4 31 18 32 42 24 66
      6 78 -12 68 -14 46 0 26 14 14 4 5 -24 4 -60 6 -88 20 -98 50`,
  },
  swan: {
    eye: [68, 182],
    line: `118 164 96 172 82 190 60 198 40 186 32 164 38 140 50 116 50 92 32 80 4 92 -28 114 -66 128 -112 132
      ! -88 112 -96 102 ! -72 94 -80 82 ! -52 76 -20 74 10 60 18 46 4 42 -24 54 -60 70 -98 82 -88 52 -62 26 -24 10 20 8 58 18
      82 44 88 74 78 104 62 132 56 156 66 168 84 164 100 158 118 164`,
  },
  horse: {
    eye: [88, 164],
    line: `-128 40 -138 74 -126 106 -100 118 -80 106 -84 84 -82 62 -98 44 -94 24 -104 6 ! -84 4 -80 24 -78 42 -56 62 -44 76
      -18 70 14 70 28 58 29 34 20 6 ! 41 4 43 34 48 58 58 74 76 62 94 52 84 34 76 24 ! 95 22 106 42 112 62 94 76 78 90 74 106
      82 124 98 134 114 128 130 116 140 126 134 142 116 164 104 184 ! 102 206 ! 88 186 62 180 38 156 22 130 -8 119 -44 122 -80 118`,
  },
  hare: {
    eye: [52, 132],
    line: `-98 28 -112 38 -104 54 -88 50 -84 34 -90 56 -78 86 -48 108 -16 120 8 136 18 152 2 172 -6 198 6 206 18 190 26 158
      24 186 34 208 46 200 44 174 38 154 58 146 74 130 78 118 66 108 50 104 52 80 48 48 52 24 66 10 ! 40 6 34 24 24 48 10 62
      -10 72 -34 66 -44 44 -30 24 -4 16 8 6 ! -40 4 -76 8 -90 24`,
  },
  fox: {
    eye: [66, 144],
    line: `-20 8 -60 6 -104 22 -128 56 -134 96 -120 124 -104 96 -84 66 -62 52 -54 76 -36 104 -8 124 16 138 24 158 22 180
      ! 26 204 ! 44 180 52 178 ! 62 198 ! 72 168 86 146 112 126 ! 108 118 88 116 68 112 58 96 58 66 54 36 54 14 66 6 ! 42 5
      36 24 30 56 20 34 16 14 24 5 ! -2 5 2 30 -2 56 -20 66 -40 54 -44 28 -24 12 0 5`,
  },
  camel: {
    eye: [98, 160],
    line: `-114 48 -108 78 -98 104 -82 118 -66 126 -56 154 -42 166 -28 154 -20 128 -8 124 4 148 16 162 30 150 36 118 52 98
      68 104 77 130 78 154 86 172 98 178 ! 97 194 ! 110 178 128 170 150 160 156 146 144 138 122 142 104 136 98 110 86 84 66 72 51 62 48 36
      54 6 ! 30 4 34 36 26 66 0 72 -32 68 -46 58 -50 34 -44 6 ! -68 4 -68 34 -78 60 -90 80 -98 104`,
  },
  rooster: {
    eye: [66, 164],
    line: `-14 6 ! 28 3 ! 12 14 8 34 0 50 -24 60 -44 82 -50 102 -72 92 -92 70 -108 84 -92 114 -116 106 -124 130 -98 146 -112 160 -94 178
      -66 162 -46 130 -30 112 -6 108 16 122 32 144 40 172 ! 32 200 ! 52 186 ! 60 212 ! 72 188 ! 90 198 ! 84 172 110 158 ! 84 150 94 130 80 118
      70 138 80 112 72 82 50 60 24 51 -4 62 -26 84 -8 94 18 88 38 92`,
  },
};
export const animals = Object.keys(drawings);
// These two would make a wire that is too much of a tangle on the way.
export const strangers = (a, b) =>
  [a, b].includes('elephant') && ['horse', 'swan', 'rooster', 'fox'].some((name) => name === a || name === b);

// The points of a drawing, close together, between -1 and 1 in height.
export function trace(name) {
  const { eye, line } = drawings[name],
    words = line.trim().split(/\s+/),
    knots = [];
  for (let i = 0; i < words.length;)
    if (words[i] === '!') {
      knots[knots.length - 1][2] = true;
      i++;
    } else knots.push([+words[i++], +words[i++], false]);
  const n = knots.length,
    points = [],
    corners = [0];
  for (let i = 0; i < n - 1; i++) {
    const [b, c] = [knots[i], knots[i + 1]];
    if (b[2]) corners.push(points.length);
    const a = b[2] || !i ? [2 * b[0] - c[0], 2 * b[1] - c[1]] : knots[i - 1],
      d = c[2] || i === n - 2 ? [2 * c[0] - b[0], 2 * c[1] - b[1]] : knots[i + 2];
    // Spaced by the root of the distance, so that no loops grow between close points.
    const gap = (p, q) => Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1])) || 1e-3,
      [da, db, dc] = [gap(a, b), gap(b, c), gap(c, d)];
    const steps = Math.max(3, Math.ceil(db ** 2 / 1.6));
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      points.push(
        [0, 1].map((j) => {
          const m = c[j] - b[j] + db * ((b[j] - a[j]) / da - (c[j] - a[j]) / (da + db)),
            o = c[j] - b[j] + db * ((d[j] - c[j]) / dc - (d[j] - b[j]) / (db + dc));
          return b[j] + f * (m + f * (3 * (c[j] - b[j]) - 2 * m - o + f * (m + o - 2 * (c[j] - b[j]))));
        }),
      );
    }
  }
  points.push(knots[n - 1].slice(0, 2));
  corners.push(points.length - 1);
  soften(points, corners);
  // Even a corner is bent, not broken.
  for (let pass = 0; pass < 2; pass++) {
    const before = points.slice();
    for (let i = 1; i < before.length - 1; i++)
      points[i] = [0, 1].map((j) => (before[i - 1][j] + before[i][j] + before[i + 1][j]) / 3);
  }
  const [left, right, low, high] = [0, 1].flatMap((j) => {
    const list = points.map((p) => p[j]);
    return [Math.min(...list), Math.max(...list)];
  });
  const size = 2 / (high - low);
  const fit = ([x, y]) => [(x - (left + right) / 2) * size, (y - low) * size - 1];
  return { points: points.map(fit), eye: fit(eye) };
}

// A hand draws in long strokes: take the small bumps out, but leave the corners.
function soften(points, corners) {
  for (let pass = 0; pass < 4; pass++)
    for (let c = 1; c < corners.length; c++) {
      const before = points.slice(corners[c - 1], corners[c] + 1);
      for (let i = 1; i < before.length - 1; i++) {
        const r = Math.min(5, i, before.length - 1 - i);
        points[corners[c - 1] + i] = [0, 1].map((j) => {
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += before[i + k][j];
          return sum / (2 * r + 1);
        });
      }
    }
}
