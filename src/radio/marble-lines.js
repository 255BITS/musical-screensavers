// Dark things drawn with one line that never leaves the paper, as an engraver
// would: an outline, and strokes that go out from it and come back. What is
// dark is not filled but laid on in a few broad strokes that follow the body,
// with light between them. x and y in hundredths, y up. A line is a smooth curve
// through its points, and ! makes a corner.
//
// more: strokes, each from the nearest point of what is already drawn.
//   'line W: ...'    out along the points and back, W times as broad as an
//                    outline and thinner toward the tip
//   'swell W: ...'   the same, but thin, W times as broad, and thin again
//   'lance W: ...'   broad all the way, and pointed at the end
//   'ring W: ...'    once round
// twin: the line is the right half, from the top to the foot, and the left is
// its mirror image. A stroke marked = is not doubled.
//
// The outlines of raven, wolf, serpent, stag and moth follow silhouettes traced
// from real animals: phylopic.org, images 73ae2599, e629188b, b58a7ca7, cc03f5c2
// and dd150b9b, all CC0 or public domain. The rest is drawn by hand.
const TAU = 2 * Math.PI;
const drawings = {
  raven: {
    line: `-124 174 ! -108 180 -88 181 ! -102 173 -117 162 ! -98 162 -82 164 -78 156 ! -88 149 ! -80 145 ! -94 134 ! -87
      128 ! -97 114 ! -88 108 -81 98 -68 87 -57 69 -47 61 ! -42 64 ! -36 54 -25 51 -23 43 ! -44 12 -49 8 -60 7 ! -66 0 ! -58
      3 ! -15 12 ! -10 11 -8 14 ! 5 16 ! 0 21 ! -6 20 -12 20 ! 2 42 11 50 24 40 ! 26 34 ! 38 40 ! 52 50 77 36 ! 101 30 ! 102
      35 ! 122 35 ! 112 44 ! 129 41 ! 122 50 ! 121 60 112 62 100 69 92 83 73 99 67 109 40 131 30 144 -4 167 -18 191 -26 198
      -40 204 -54 205 -80 197 -97 195 ! -112 188 -124 174`,
    more: [
      'swell 4.6: -22 176 8 142 40 108 72 80 98 58 118 50',
      'swell 4: -20 150 4 122 34 90 62 66 90 46 ! 112 40',
      'swell 3.2: -24 128 -8 106 14 82 36 62 60 50',
      'swell 2.4: -26 104 -12 86 4 70 20 58',
      'swell 3.6: -100 190 -78 199 -54 199 -36 188 -20 168',
      'ring 1.2: -86 183 ! -76 189 -65 185 ! -75 178 -86 183',
      'line 1.8: -78 183 -73 184',
      'line 1.2: -120 173 ! -100 177 -84 176',
      'line 1.9: -90 130 -76 128 -62 118',
      'line 1.9: -84 108 -70 106 -54 96',
      'line 1.8: -68 88 -56 88 -42 78',
      'line 1.6: -48 68 -36 70 -24 62',
      'line 2.4: -4 44 -14 24 -30 17 ! -40 22 ! -50 18',
      'line 1.6: -30 17 -14 13',
    ],
  },
  skull: {
    twin: true,
    line: `0 205 30 203 56 192 72 168 74 142 69 124 ! 74 114 73 98 63 84 ! 51 76 ! 49 62 48 44 41 20 27 4 ! 14 0 0 3`,
    more: [
      'ring 3.6: 25 108 29 117 42 118 53 112 52 102 43 97 31 98 25 108',
      'ring 1.4: 9 108 12 122 30 128 52 125 64 113 62 98 48 87 28 86 14 94 9 108',
      'swell 2.6: 5 95 9 84 6 71',
      'ring 2: 17 108 20 121 37 124 55 117 58 102 46 92 28 92 17 108',
      'line 3.8: 62 86 54 76 48 62 43 48',
      'swell 3.4: 64 90 55 76 48 60 42 44',
      '= line 1.5: 22 204 ! 15 189 ! 24 179 ! 13 167 ! 19 155 ! 10 143',
      '= line .9: 24 179 ! 35 172 ! 37 160',
      'swell 2.2: 40 20 26 12 10 14',
      '= line 1.2: 46 60 ! 38 50 ! 31 47 ! 32 60 ! 31 34 ! 31 47 ! 22 45 ! 23 60 ! 22 30 ! 22 45 ! 12 44 ! 13 61 ! 12 28 ! 12 44 ! 0 43 ! 0 61 ! 0 27 ! 0 43 ! -12 44 ! -13 61 ! -12 28 ! -12 44 ! -22 45 ! -23 60 ! -22 30 ! -22 45 ! -31 47 ! -32 60 ! -31 34 ! -31 47 ! -38 50 ! -46 60',
    ],
  },
  wolf: {
    line: `-131 142 ! -112 151 -97 157 -88 170 -80 176 ! -80 200 ! -66 187 -60 178 ! -50 186 ! -44 177 ! -32 184 ! -26 172 !
      -10 173 ! 4 163 34 157 62 150 84 136 95 112 ! 106 92 114 64 113 30 ! 104 40 98 60 90 78 ! 84 60 93 48 88 34 84 8 ! 80 0
      ! 60 1 ! 57 7 ! 68 12 72 30 66 46 50 60 40 78 ! 30 82 ! 24 77 ! 8 82 ! 0 76 ! -14 80 ! -28 74 -33 44 -38 10 ! -41 0 !
      -62 1 ! -64 7 ! -54 12 -52 42 -58 72 -66 86 ! -76 90 ! -73 98 ! -86 103 ! -82 110 ! -94 115 ! -90 122 -96 126 -110 121
      ! -122 121 ! -118 127 -104 133 -94 141 ! -112 137 -128 134 ! -133 138 -131 142`,
    more: [
      'swell 4.4: -70 184 -42 178 -8 163 30 150 64 142 88 122 98 98',
      'swell 4: -64 172 -44 164 -14 142',
      'swell 4: -26 162 -4 154 22 132',
      'swell 4: 16 150 36 142 60 118',
      'swell 3.6: -64 150 -48 142 -26 122',
      'swell 3.6: -30 142 -10 132 12 112',
      'swell 3.6: 10 132 30 122 52 104',
      'line 1.3: -58 180 ! -52 184 ! -46 178',
      'line 5: 92 106 84 86 70 68 57 48 46 30 38 6 ! 48 1',
      'line 1.8: -100 152 ! -91 155 ! -84 164',
      'line 1.3: -124 135 ! -121 126 ! -117 136 ! -108 137 ! -105 129 ! -101 139',
      'line 2: -130 141 -122 146',
      'line 1.7: -92 124 -76 128 -66 140',
      'line 1.7: -84 106 -68 112 -58 124',
      'line 1.6: -66 88 -50 96 -38 110',
      'swell 1.7: -46 90 -16 92 16 98 46 96',
      'swell 2.8: 100 92 109 66 107 44',
      'line 3.6: -12 80 -18 56 -21 30 -22 6 ! -10 1',
      'line 1.5: -74 178 ! -73 194',
    ],
  },
  tree: {
    line: `-48 0 ! -25 9 -14 32 -11 62 -17 92 -12 114 -27 138 ! -9 127 -2 119 4 132 11 152 ! 11 130 8 108 15 84 12 56 14 32
      25 10 50 0 ! 24 3 10 9 0 0 -12 8 -26 1 -48 0`,
    more: [
      'line 5: 1 4 1 34 1 62 -1 94 -1 134',
      'swell 2: -11 18 -7 56 -11 92 -13 118',
      'line 3.4: -2 108 -20 130 -44 149 -70 156 -98 171 -121 168',
      'line 1.9: -70 156 -80 176 -73 194',
      'line 1.5: -98 172 -110 186 -108 201',
      'line 2: -44 150 -51 172 -41 188 -45 205',
      'line 1.2: -79 176 -94 186 -96 196',
      'line 3.4: 0 108 10 134 26 156 48 168 70 186 92 183 112 197',
      'line 2: 48 168 54 188 45 205',
      'line 1.4: 70 186 72 194 82 204',
      'line 1.2: 92 183 104 176 118 178',
      'line 3: 2 66 16 88 36 103 62 104 88 122 114 117',
      'line 1.6: 62 104 74 90 98 87',
      'line 1.4: 88 122 96 138 117 145',
      'line 1.8: 36 104 45 124 61 131 63 148',
      'line 2.8: -2 62 -18 84 -40 96 -62 92 -86 106 -112 99',
      'line 1.5: -62 92 -74 78 -98 74',
      'line 1.7: -40 96 -53 114 -76 121 -84 134',
      'line 1.2: -86 106 -98 116 -114 118',
      'line 2.6: 0 124 1 156 -9 178 3 205',
      'line 1.5: 1 156 16 174 21 194',
    ],
  },
  serpent: {
    line: `107 175 ! 94 178 82 181 72 187 ! 88 191 ! 87 179 ! 94 192 ! 107 193 ! 111 199 102 204 88 206 74 205 63 202 56 196 46
      190 13 199 2 196 -7 187 -13 171 -10 157 0 143 ! 21 129 24 123 21 120 10 126 ! -10 152 -28 162 -40 164 -55 161 -72 149 -81
      134 -84 116 -81 101 -70 83 -60 75 -45 67 -15 63 15 58 22 52 24 44 18 31 8 28 0 31 -22 50 -32 52 -39 51 -54 39 -68 17 -84
      1 ! -70 7 -55 24 -42 38 -36 36 -17 11 1 1 12 0 25 3 43 16 51 30 53 45 50 61 41 76 30 85 18 90 -10 93 -35 97 -52 109 -56
      121 -49 133 -35 136 -23 129 -6 107 4 99 19 95 34 99 42 105 46 113 48 123 46 133 37 145 20 155 9 161 5 169 5 177 9 181 15
      184 28 181 42 175 60 171 80 168 98 169 ! 107 175`,
    more: [
      'line 1.2: 72 187 94 184 112 186 ! 124 192',
      'line .9: 112 186 124 180',
      'line 1.6: 86 198 ! 97 197',
      'swell 3: 78 199 50 188 24 192 4 190 -4 176 -4 160 8 148 28 138 42 122 40 108 30 98',
      'swell 2.8: 12 98 -8 116 -26 130 -42 146 -62 140 -74 120 -66 98 -46 84 -16 78 14 72 34 58 34 44 24 28',
      'swell 2.2: 12 18 0 24 -14 38 -32 46',
    ],
  },
  hand: {
    line: `-34 0 ! -27 20 -28 40 -36 58 -42 78 -45 94 -54 112 -62 124 -66 140 ! -74 160 ! -58 146 -49 130 -45 116 -36 104 ! -35
      122 -41 138 -38 156 -42 174 ! -42 197 ! -31 177 -28 158 -30 140 -22 118 ! -17 134 -20 152 -14 170 -15 184 ! -10 205 ! -4
      184 -5 168 -9 152 -4 134 -2 116 ! 7 132 8 148 18 162 20 176 ! 34 196 ! 31 172 28 158 19 146 20 130 14 112 14 96 ! 26 88
      36 92 46 104 56 110 ! 78 118 ! 64 100 55 90 48 76 36 62 28 48 25 30 28 16 36 0 ! 19 8 ! 8 -4 ! -7 8 ! -20 -3 ! -26 7 !
      -34 0`,
    more: [
      'ring 1.2: -30 66 ! -18 79 -6 83 6 79 18 66 ! 7 55 -6 50 -18 54 -30 66',
      'ring 2.6: -12 67 -9 73 -4 74 1 70 1 64 -4 60 -9 61 -12 67',
      'line 1.5: -32 78 -20 91 -6 95 8 91 22 78',
      'swell 2.4: -26 6 -22 24 -26 44',
      'swell 1.8: 28 14 18 30 20 46',
      'line 1.3: -28 118 -24 106 -18 98',
      'line 1.3: -11 116 -10 106 -8 100',
      'line 1.3: 9 112 5 104 2 98',
      'line 1.3: 44 104 ! 51 90',
      'line 1.2: -39 138 ! -30 141',
      'line 1.2: -38 157 ! -28 159',
      'line 1.2: -20 152 ! -9 152',
      'line 1.2: 9 148 ! 19 146',
      'line 1.2: 18 162 ! 28 158',
      'line 1.2: -60 124 -49 130',
      'swell 2.2: -62 143 -68 151 -73 159',
      'swell 2.2: -37 176 -39 185 -41 195',
      'swell 2.2: -10 184 -10 194 -10 203',
      'swell 2.2: 25 177 29 186 33 194',
      'swell 2.2: 58 107 67 112 76 117',
    ],
  },
  moth: {
    twin: true,
    line: `0 180 10 179 15 172 ! 19 164 28 158 27 148 ! 45 132 68 102 92 60 108 22 ! 110 7 ! 92 7 66 15 50 27 ! 44 20 28 22 16
      36 ! 13 20 6 5 0 0`,
    more: [
      'line 2: 9 178 22 186 31 205',
      'line 1.4: 27 160 44 162 58 174',
      'swell 3.8: 32 142 54 112 74 76 90 46 100 14',
      'swell 3: 28 124 46 92 62 58 78 18',
      'swell 2.4: 24 104 38 76 48 48 54 32',
      'swell 2: 20 78 28 54 34 32',
      '= swell 4.4: 0 128 -2 92 0 58 0 14',
      '= line 1.8: -14 92 0 85 14 92',
      '= line 1.8: -14 68 0 61 14 68',
      '= line 1.7: -13 44 0 37 13 44',
      'ring 1.4: 4 147 5 152 11 152 13 146 8 142 4 147',
      '= ring 1: 0 165 14 160 17 148 11 138 ! 8 126 -8 126 ! -11 138 -17 148 -14 160 0 165',
      '= line 1: -7 134 ! -4 127 ! -3 135 ! 0 127 ! 3 135 ! 4 127 ! 7 134',
    ],
  },
  mask: {
    twin: true,
    line: `0 152 18 146 30 153 ! 48 166 72 172 90 188 97 205 ! 109 186 104 162 86 142 62 130 ! 66 112 ! 78 104 ! 67 92 60 66 45 38
      26 14 ! 10 2 0 0`,
    more: [
      'swell 3.4: 10 95 26 103 42 112 60 122',
      'line 2.4: 5 100 14 114 34 126 62 131',
      'line 2: 14 94 28 91 44 98 56 112',
      'line 1.7: 0 47 14 47 27 40 35 27 ! 26 31 13 31 0 29',
      '= line 1: -33 28 ! -28 38 ! -25 31 ! -20 43 ! -16 31 ! -10 46 ! -6 30 ! 0 46 ! 6 30 ! 10 46 ! 16 31 ! 20 43 ! 25 31 ! 28 38 ! 33 28',
      'line 2.6: 21 30 ! 27 44 26 60',
      '= line 1.2: 6 96 7 80 14 68 17 60 ! 8 55 0 51 -8 55 ! -17 60 -14 68 -7 80 -6 96',
      'swell 3.4: 64 100 56 78 48 56 40 40',
      'line 1.8: 20 68 33 60 44 46',
      'line 1.4: 0 150 6 136 3 122 7 110',
      'line 1.4: 20 144 22 134 16 122',
      'swell 3.4: 40 152 68 160 88 176 98 198',
      'line 1.2: 54 140 60 152',
      'line 1.2: 74 148 72 164',
      'line 1.2: 92 164 84 178',
    ],
  },
  stag: {
    line: `62 146 ! 72 142 90 132 ! 94 126 ! 88 121 78 118 71 111 ! 73 102 ! 66 97 ! 66 88 ! 58 80 48 72 38 63 ! 42 56 51 46 58
      14 61 1 ! 53 1 ! 53 20 44 40 37 47 26 54 ! 8 53 -25 53 -44 59 ! -60 30 -57 12 -51 1 ! -59 1 ! -69 32 -65 49 ! -76 44
      -81 38 -85 10 -83 1 ! -92 1 ! -89 21 -88 50 -75 61 -71 70 -78 88 ! -84 84 ! -83 94 -70 105 -58 109 -8 107 20 112 34 121
      43 134 ! 32 139 24 148 ! 40 148 52 144 ! 62 146`,
    more: [
      'line 2.8: 55 145 36 153 14 165 1 183 3 205',
      'line 1.6: 36 153 33 167 40 180',
      'line 1.6: 14 165 -5 168 -17 181',
      'line 1.5: 1 183 -13 190 -20 203',
      'line 2.8: 62 146 77 157 93 169 103 187 98 205',
      'line 1.6: 77 157 72 171 77 185',
      'line 1.7: 93 169 109 173 119 186',
      'line 1.4: 103 187 114 192 119 203',
      'line 1.5: 68 150 84 148 95 155',
      'swell 4.2: 52 136 38 116 12 104 -16 100 -48 101 -74 92',
      'swell 4: 60 122 54 106 38 94 10 90 -20 90 -52 86',
      'swell 1.5: 58 88 40 73 10 68 -24 68 -52 71',
      'line 3.6: 26 56 17 34 10 4 ! 18 0',
      'swell 2.8: -50 56 -62 30 -57 4 ! -49 0',
      'swell 2.6: -80 58 -80 36 -88 8',
      'line 1.9: 68 135 ! 77 132',
    ],
  },
  abbey: {
    twin: true,
    line: `0 160 ! 1 146 ! 24 112 ! 24 152 ! 28 154 ! 38 186 ! 40 205 ! 42 186 ! 52 154 ! 56 152 ! 56 104 ! 60 112 ! 64 98 !
      64 66 ! 74 60 ! 78 70 ! 82 56 ! 82 0 ! 24 0 ! 20 8 ! 0 8`,
    more: [
      '= ring 1.4: 0 122 14 118 24 107 27 94 24 81 14 70 0 66 -14 70 -24 81 -27 94 -24 107 -14 118 0 122',
      '= ring 1.1: 0 119 ! 12 71 ! -22 106 ! 25 94 ! -22 82 ! 12 117 ! 0 69 ! -12 117 ! 22 82 ! -25 94 ! 22 106 ! -12 71 ! 0 119',
      '= lance 4.2: 0 6 0 30 0 56',
      '= line 2.2: 0 58 -13 46 -17 32 -17 6',
      '= line 2.2: 0 58 13 46 17 32 17 6',
      'lance 2.6: 40 116 40 132 40 149',
      'lance 2.6: 40 66 40 84 40 104',
      'lance 3: 40 6 40 30 40 54',
      'lance 2.2: 71 6 71 28 71 50',
      'line 3.4: 40 156 40 178 40 205',
      'line 1.3: 24 110 ! 56 110',
      'line 1.3: 24 60 ! 64 60',
      'line 1.5: 24 151 17 156 11 153',
      'line 1.5: 56 153 63 158 69 155',
      'line 1.2: 0 148 ! 0 126',
    ],
  },
};
export const figures = Object.keys(drawings);
// What shares a wire with what.
export const pairs = [
  ['raven', 'skull'],
  ['wolf', 'tree'],
  ['serpent', 'hand'],
  ['moth', 'mask'],
  ['stag', 'abbey'],
];

const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// A smooth curve through the knots of a string, points close together.
function curve(text) {
  const words = text.trim().split(/\s+/),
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
    if (b[2] && i) corners.push(points.length);
    const a = b[2] || !i ? [2 * b[0] - c[0], 2 * b[1] - c[1]] : knots[i - 1],
      d = c[2] || i === n - 2 ? [2 * c[0] - b[0], 2 * c[1] - b[1]] : knots[i + 2];
    // Spaced by the root of the distance, so that no loops grow between close points.
    const root = (p, q) => Math.sqrt(gap(p, q)) || 1e-3,
      [da, db, dc] = [root(a, b), root(b, c), root(c, d)];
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
  return points;
}

// A hand draws in long strokes: take the small bumps out, but leave the corners.
function soften(points, corners) {
  for (let pass = 0; pass < 3; pass++)
    for (let c = 1; c < corners.length; c++) {
      const before = points.slice(corners[c - 1], corners[c] + 1);
      for (let i = 1; i < before.length - 1; i++) {
        const r = Math.min(3, i, before.length - 1 - i);
        points[corners[c - 1] + i] = [0, 1].map((j) => {
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += before[i + k][j];
          return sum / (2 * r + 1);
        });
      }
    }
}

const flipped = (text) =>
  text.replace(/(-?[\d.]+)(\s+)(-?[\d.]+)/g, (_, x, space, y) => -x + space + y);

// How broad a stroke of the pen is on its way out.
const swell = (kind, f) =>
  kind === 'line'
    ? Math.max(0.18, 1 - 0.84 * f ** 1.6)
    : kind === 'lance'
      ? Math.max(0.08, Math.min(1, 2.6 * (1 - f)) ** 0.8)
      : Math.max(0.08, Math.sin(Math.PI * f ** 0.8) ** 0.75);

// All of a drawing as one line of [x, y, breadth].
function draw({ line, more = [], twin }) {
  let outline = curve(line);
  if (twin) {
    const other = outline.map(([x, y]) => [-x, y]).reverse();
    outline = [...outline, ...other.slice(1)];
  }
  // A closed one starts where the wire does, at its foot.
  if (gap(outline[0], outline.at(-1)) < 2) {
    const foot = outline.reduce((a, p, i) => (p[1] < outline[a][1] ? i : a), 0);
    outline = [...outline.slice(foot), ...outline.slice(1, foot + 1)];
  }
  const strokes = [{ points: outline.map(([x, y]) => [x, y, 1]), out: [] }];
  for (const entry of more) {
    const alone = !twin || entry[0] === '=',
      [head, body] = entry.replace(/^=\s*/, '').split(':'),
      [kind, breadth] = head.trim().split(/\s+/);
    for (const text of alone ? [body] : [body, flipped(body)]) {
      const closed = kind === 'ring';
      let points = curve(text);
      // From the nearest place of what is there.
      let near = Infinity,
        from,
        at = 0,
        start = 0;
      const starts = closed ? points.length - 1 : 1;
      for (const s of strokes)
        for (let i = 0; i < s.points.length; i++)
          for (let j = 0; j < starts; j++) {
            const far = gap(s.points[i], points[j]);
            if (far < near) [near, from, at, start] = [far, s, i, j];
          }
      if (closed) points = [...points.slice(start), ...points.slice(1, start + 1)];
      const n = points.length - 1;
      points = points.map(([x, y], i) => [x, y, breadth * (closed ? 1 : swell(kind, i / n))]);
      const stroke = { points, closed, out: [] };
      strokes.push(stroke);
      from.out.push([at, stroke]);
    }
  }
  const all = [];
  const walk = ({ points, closed, out }, back) => {
    out.sort((a, b) => a[0] - b[0]);
    let k = 0;
    points.forEach((p, i) => {
      all.push(p);
      for (; k < out.length && out[k][0] === i; k++) {
        walk(out[k][1], true);
        all.push(p);
      }
    });
    if (back && !closed) for (let i = points.length - 2; i >= 0; i--) all.push(points[i]);
  };
  walk(strokes[0], false);
  return all;
}

// The points of a drawing, close together, between -1 and 1 in height, each
// with how broad the line is there. way: 1 if it is to look to the right, -1 to
// the left.
const looking = { raven: -1, wolf: -1, serpent: 1, stag: 1 };
export function trace(name, way) {
  const all = draw(drawings[name]);
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of all) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  const size = 2 / (high - low),
    turned = way * (looking[name] ?? way),
    across = (x) => turned * (x - (left + right) / 2) * size,
    up = (y) => (y - low) * size - 1;
  return all.map(([x, y, b]) => [across(x), up(y), b]);
}
