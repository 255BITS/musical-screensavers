// Animals drawn with one line that never leaves the paper. x and y in
// hundredths, y up. The line is a smooth curve through its points, and ! makes
// a corner. The eye is not part of it, nor is the nose, where it takes a ball.
const drawings = {
  cat: {
    eye: [50, 160],
    nose: [77, 154],
    line: `-86 60 -80 76 -94 88 -112 76 -110 48 -88 20 -56 7 -62 30 -58 60 -42 92 -20 118 -4 136 -2 152 -2 170 ! -4 204 ! 18 188 40 188 ! 62 204 ! 65 182 72 166 77 152 ! 72 140 60 134 54 130 58 114 62 94 58 68 54 42 58 20 74 9 ! 60 3 44 5 38 22 36 50 28 72 12 86 -10 82 -22 62 -16 40 2 26 20 18 ! 24 5 0 3 -30 3 -56 7`,
  },
  swan: {
    eye: [68, 182],
    nose: [116, 166],
    line: `118 164 96 172 82 190 60 198 40 186 32 164 38 140 50 116 50 92 32 80 4 92 -28 114 -66 128 -112
      132 ! -88 112 -98 102 ! -72 94 -82 82 ! -52 76 -20 74 10 60 18 46 4 42 -24 54 -60 70 -98 82 -88
      52 -62 26 -24 10 20 8 58 18 82 44 88 74 78 104 62 132 56 156 66 168 84 164 100 158 118 164`,
  },
  hare: {
    eye: [52, 132],
    nose: [78, 122],
    line: `-96 26 -114 34 -110 52 -92 54 -86 38 -90 58 -78 86 -48 108 -16 120 8 136 18 152 2 172 -8 198 6
      208 18 190 26 158 26 186 38 210 50 200 46 174 38 154 58 146 74 130 78 118 66 108 50 104 52 80 48
      48 52 24 68 10 ! 40 5 34 24 24 48 10 62 -10 72 -34 66 -44 44 -30 24 -4 16 10 6 ! -40 4 -76 8 -96
      26`,
  },
  tortoise: {
    eye: [106, 184],
    nose: [127, 182],
    line: `-126 40 -108 50 -96 56 -98 84 -84 122 -52 152 -12 162 28 150 54 122 64 92 78 108 84 132 78 160 80
      184 94 200 116 196 128 180 122 168 108 164 104 148 108 120 100 86 82 62 68 50 72 30 80 14 88 5 !
      54 3 50 22 46 44 10 46 -30 46 -44 38 -42 16 -36 4 ! -74 3 -76 24 -84 44 -96 56 -60 62 -16 64 28
      62 32 90 8 112 -34 112 -58 90 -56 62`,
  },
  elephant: {
    eye: [70, 152],
    nose: [146, 148],
    line: `-126 58 -124 78 -120 104 -108 130 -82 158 -40 170 0 166 26 152 38 120 20 94 -8 100 -20 130 -8 158
      18 178 44 194 74 196 94 180 100 156 106 130 118 110 130 108 135 122 132 146 ! 150 148 ! 156 118
      146 92 124 82 104 90 88 104 80 84 78 56 76 30 80 6 ! 44 3 44 30 38 54 10 60 -24 60 -38 50 -44 28
      -40 5 ! -78 3 -80 34 -94 64 -106 98 -108 130`,
  },
  mouse: {
    eye: [-46, 126],
    nose: [-94, 112],
    line: `122 66 134 42 112 20 78 22 44 8 62 28 68 62 56 98 36 126 42 150 64 158 74 180 58 200 32 198 18 178 24 154 8 160 0 180 -20 188 -36 172 -30 152 -50 144 -74 126 -96 110 ! -86 100 -58 94 -36 82 -32 68 -48 62 ! -68 54 ! -46 48 -36 40 -40 24 -36 16 -56 14 -66 4 ! -24 3 12 3 28 16 32 38 16 56 -6 50 -10 32`,
  },
  fox: {
    eye: [66, 144],
    nose: [110, 126],
    line: `-20 8 -60 6 -104 22 -128 56 -134 96 -120 124 -104 96 -84 66 -62 52 -54 76 -36 104 -8 124 16 138
      24 158 22 180 ! 26 204 ! 44 180 52 178 ! 62 198 ! 72 168 86 146 112 126 ! 108 118 88 116 68 112
      58 96 58 66 54 36 54 14 68 5 ! 42 4 36 24 30 56 20 34 16 14 26 4 ! -4 4 2 30 -2 56 -20 66 -40 54
      -44 28 -24 12 0 5`,
  },
  rooster: {
    eye: [56, 164],
    nose: [96, 156],
    line: `58 4 ! 36 8 ! 14 4 ! 36 8 ! 32 30 36 52 4 50 0 30 4 8 ! 26 4 ! 4 8 ! -18 4 ! 4 8 ! 0 30 4 50 -20
      56 -44 74 -58 96 -78 84 -102 82 -114 96 ! -86 104 -112 112 -126 134 ! -90 130 -112 152 -106 174
      -82 170 -62 146 -44 122 -20 108 4 114 22 136 32 160 30 176 ! 24 194 ! 38 184 ! 46 204 ! 54 185 !
      70 194 ! 70 174 78 166 98 156 ! 78 151 84 138 76 124 68 138 66 148 76 120 78 92 64 66 36 52 4 50
      -12 62 -30 86 -6 76 14 72 28 84 26 102 6 98 -14 96`,
  },
  horse: {
    eye: [90, 164],
    nose: [140, 128],
    line: `-130 40 -138 74 -126 106 -100 119 -80 106 -84 84 -82 62 -98 44 -94 24 -104 6 ! -82 4 -80 24 -78 42 -56 62 -44 76 -18 70 14 70 28 58 29 34 20 6 ! 43 4 43 34 48 58 58 74 76 62 94 52 84 34 76 24 ! 97 22 106 42 112 62 94 76 78 90 74 106 82 124 98 134 114 128 130 116 142 126 136 142 118 164 106 184 ! 104 208 ! 90 188 70 182 48 166 32 142 16 126 -8 119 -44 122 -80 120 -100 119`,
  },
  seahorse: {
    eye: [34, 168],
    nose: [98, 139],
    line: `30 20 30 32 46 38 58 22 46 4 20 2 4 14 -6 34 -14 54 -24 76 ! -58 82 ! -48 96 ! -60 112 ! -30 110 -20 126 -16 142 -22 160 -10 180 ! 6 206 ! 20 192 42 184 56 168 74 152 100 138 ! 92 124 70 134 50 142 36 136 40 122 56 106 64 84 58 62 40 44 20 34`,
  },
};
export const animals = Object.keys(drawings);
// Who shares a wire with whom. They are drawn to look at one another.
export const pairs = [
  ['cat', 'swan'],
  ['hare', 'tortoise'],
  ['mouse', 'elephant'],
  ['fox', 'rooster'],
  ['seahorse', 'horse'],
];
// How much of a line, from its beginning, is a tail that can wag.
export const tails = { cat: 0.13, mouse: 0.1, elephant: 0.055, horse: 0.05, tortoise: 0.02 };

// The points of a drawing, close together, between -1 and 1 in height. way: 1
// if it is to look to the right, -1 to the left.
export function trace(name, way) {
  const { eye, nose, line } = drawings[name],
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
  const turned = way * Math.sign(nose[0]);
  const fit = ([x, y]) => [turned * (x - (left + right) / 2) * size, (y - low) * size - 1];
  return { points: points.map(fit), eye: fit(eye), nose: fit(nose) };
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
