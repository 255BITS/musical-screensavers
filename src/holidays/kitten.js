import { clamp } from '../random.js';
import { star } from './cutouts.js';

const { sin, cos } = Math;
const cream = '#ffdfaa',
  stripe = '#9d3925',
  brown = '#411e2e',
  rose = '#ee907b',
  mane = '#df742e';

function cushion(d) {
  const { oval, path, gradient, polygon } = d;
  oval(35, 389, 503, 69, '#1d152685');
  path(
    gradient(0, 267, 0, 446, '#275164', '#153548', '#17273b'),
    'M-379 305Q-341 223 24 203Q349 206 444 294Q513 352 424 397Q259 455-89 426Q-397 413-379 305Z'
  );
  oval(46, 302, 428, 96, '#337273');
  oval(46, 306, 428, 96, '#dd8856', 6);
  oval(49, 302, 401, 81, '#24595d', 4);
  for (let i = 0; i < 35; i++) {
    const a = 0.254 + 0.077 * i;
    const x = 46 + 400 * cos(a),
      y = 304 + 89 * sin(a);
    const r = 7 * sin(a);
    polygon('#8bd2b38a', x - r, y, x, y - r, x + r, y, x, y + r);
  }
  oval(47, 299, 354, 57, '#17333eb8');
}

function body(d, p, breath) {
  const { c, oval, path, gradient } = d;
  c.save();
  c.translate(29, 290);
  c.scale(1, 1 + 0.021 * breath);
  path(
    gradient(0, -253, 0, 13, '#fbab4e', '#e56d26', '#963424'),
    'M-141-82Q-140-129-56-152C34-179 57-245 191-217Q328-192 317-61Q313 25 178 28H-63Z'
  );
  path('#ffba54', 'M-108-124C-16-147 45-245 191-217Q282-204 310-120Q270-186 209-193Q68-227-108-124');
  path(
    stripe,
    'M87-210Q63-168 104-133Q89-186 132-221ZM149-221Q116-161 164-117Q147-168 193-216ZM212-213Q186-165 223-124Q207-165 263-188ZM280-169Q243-140 265-92Q273-149 311-125Z'
  );
  oval(186, -56, 99, 72, '#ce5726');
  path('#ae4324', 'M193-127Q152-99 182-66Q171-109 223-123ZM243-116Q213-90 234-68Q231-96 264-100Z');
  c.restore();
  // The shoulder rises under the cheek. Keep the chest on the cushion.
  c.save();
  c.translate(-17, 239);
  c.scale(1, 1 + 0.81 * p.up);
  oval(0, -22, 107, 70, mane);
  oval(-33, -19, 81, 68, cream);
  c.restore();
}

function tail(d, p, t) {
  const { c, path, oval } = d;
  c.save();
  c.translate(315, 229);
  c.rotate(0.097 + 0.027 * sin(0.81 * t) + p.tail);
  const curl = 'M0 0Q96 31 36 88C-29 145-191 68-231 101';
  path('#a13c25', curl, 69);
  path('#ec7e30', curl, 61);
  path(
    stripe,
    'M38 16Q65 41 64 71L31 69Q35 54 14 44ZM26 56L61 89Q43 119 26 121L0 77ZM-18 72L-1 130Q-18 133-36 131L-50 73ZM-77 71L-75 129L-109 126L-110 68ZM-139 65L-140 122L-170 122L-171 64Z'
  );
  oval(-228, 100, 36, 32, cream);
  c.restore();
}

// Locate the visitor once for the paw, the pupils and the airborne light.
// During a strike the moving point meets the paw, then clears the ears.
export function aim(p) {
  return [-173 + 146 * (p.moteX ?? 0) + 39 * p.reach, 104 - 197 * (p.moteY ?? 0) + 65 * p.reach];
}

function arm(d, p, side) {
  const { c, line, path, oval } = d;
  const left = side < 0;
  const swat = left ? clamp(p.reach) : 0;
  const clean = left ? p.rub : 0;
  const [tx, ty] = aim(p);
  const x = left ? (-148 - 28 * p.paw + 54 * clean) * (1 - swat) + tx * swat : 12 + 14 * p.paw;
  const y = left
    ? (282 + 16 * p.knead - 31 * p.paw - 101 * clean) * (1 - swat) + ty * swat
    : 294 - 16 * p.knead;
  const a = left ? -110 - 103 * swat - 59 * clean : 32;
  const b = 222 - 38 * swat - 18 * clean;
  line(-27 + side * 45, 206 - 36 * p.up, a, b, '#d9692b', 64);
  line(a, b, x, y, '#ed873a', 58);
  const length = Math.hypot(y - b, x - a);
  c.save();
  c.translate(a, b);
  c.rotate(Math.atan2(a - x, y - b));
  c.translate(0, length * 0.397);
  path(stripe, 'M-29-12Q-12 4 29-7L29 9Q-17 16-29 5Z');
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate(-0.12 + 2.31 * swat + 2.73 * clean);
  oval(0, 1, 43, 30, cream);
  for (let i = -1; i <= 1; i++) oval(i * 23, 12, 19, 20, '#ffe7ba');
  for (const sign of [-1, 1]) line(sign * 12, 30, sign * 10, 16, '#d29b67', 3);
  if (swat > 0.02) {
    c.globalAlpha = clamp(1.64 * swat);
    oval(0, -5, 14, 11, rose);
    for (let i = -1; i <= 1; i++) oval(i * 19, 12, 7, 7, rose);
  }
  c.restore();
}

function ear(d, side, p, stroke) {
  const { c, path } = d;
  c.save();
  c.scale(side, 1);
  c.translate(79, -54);
  const listen = (0.071 * p.up + 0.211 * stroke.spark) * stroke.part(2, 0.151, (side + 1) * 0.25);
  c.rotate(-0.102 + 0.127 * p.ear * side - 0.087 * p.up - listen);
  path('#ffab57', 'M-55-6Q-23-54 18-99Q35-120 40-92Q58-28 35 40Z');
  path('#bb4728', 'M-47-10L17-91Q28-107 35-87Q49-16 32 18Z');
  path(rose, 'M-37-6L22-80Q35-40 26 5Z');
  path('#ffc889', 'M-17-7L14-37L1-16L21-26L6-8Z');
  c.restore();
}

export function face(d, p, headX, headY, festive, stroke) {
  const { c, oval, line, path, gradient, box } = d;
  c.save();
  c.translate(headX, headY);
  c.rotate(0.106 * p.roll - 0.074 * (1 - p.up) + p.turn * 0.042);
  ear(d, -1, p, stroke);
  ear(d, 1, p, stroke);
  oval(0, 2, 129, 102, gradient(0, -87, 0, 96, '#ffb654', '#ec7831', '#ce5125'));
  // The curled white bib and brows remain readable in silhouette.
  path(cream, 'M-124 20Q-78 53-23 12L0-29L20 13Q69 56 125 16Q86 113 0 104Q-79 99-124 20');
  path('#a43b23', 'M-69-83Q-50-96-28-96L-29-39Q-44-67-69-83ZM-17-99L14-99L-2-48ZM27-95Q52-90 70-81L27-42Z');
  if (festive) {
    path('#c5293d', 'M-96-84Q-48-192 52-149Q107-131 144-47Q88-84 76-55Z');
    box(-96, -108, 193, 43, 20, '#fff0c7');
    oval(143, -45, 29, 29, '#ffefc3');
    star(d, 45, -132, 10, '#ffc35f');
  }
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    path(stripe, 'M119-29Q128-12 127-8L84-11ZM129-3L125 22L88 14Z');
    path('#b14329', 'M114 42L102 59L79 39Z');
    c.restore();
  }
  c.translate(14 * p.turn + 8 * p.follow, 17 * p.pitch - 9 * p.height + 3 * p.nod);
  const openness = clamp(p.eyes);
  const [tx, ty] = aim(p);
  const followX = clamp((tx - headX) / 145, -1, 1) * p.mote;
  const followY = clamp((ty - headY) / 124, -1, 1) * p.mote;
  for (const side of [-1, 1]) {
    c.save();
    c.translate(53 * side, 3 + side * p.turn * 3);
    oval(0, -25, 22, 6, '#ffa95d');
    c.strokeStyle = brown;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-24, 1);
    c.quadraticCurveTo(0, 18 - 40 * openness, 24, 1);
    c.stroke();
    if (openness > 0.12) {
      c.save();
      c.scale(1, openness);
      oval(0, 0, 23, 26, brown);
      oval(0, 1, 19, 21, '#9ccc8a');
      c.clip();
      const x = 9 * followX + 3 * p.turn - side * 2,
        y = 8 * followY;
      oval(x, y, 12.7, 19, brown);
      oval(x - 4, y - 7, 4, 5, '#fffae0');
      c.restore();
    }
    c.restore();
    oval(side * 76, 25, 14, 7, '#fa9e70a6');
  }
  const open = p.jaw;
  const base = 47 + 17 * open;
  oval(0, base, 28 + 13 * open, 12 + 29 * open, cream);
  if (open > 0.005) {
    c.save();
    c.translate(0, 47 + 15 * open);
    c.scale(0.81 + open * 0.293, open);
    oval(0, 0, 29, 37, brown);
    c.clip();
    oval(0, 27, 26, 18, '#f08077');
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      path('#fff4df', 'M13-26L21-8L27-25Z');
      c.restore();
    }
    c.restore();
  }
  if (p.lick > 0) oval(0, 46 - 8 * p.lick, 10, 22 * p.lick, '#f08077');
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.translate(0, -6 * open);
    oval(22, 35, 30, 20, '#ffe6b6');
    path(brown, 'M0 36Q11 53 25 44', 3);
    for (let i = 0; i < 3; i++) {
      oval(24 + i * 6, 34 + 3 * (i % 2), 1.8, 1.7, '#b96b47');
      line(48, 34 + i * 5, 133 + 8 * sin(i), 25 + i * 23, '#fff0cd', 2.1);
    }
    c.restore();
  }
  line(0, 28, 0, 36 - 6 * open, brown, 3.4);
  path('#993d46', 'M-14 24Q-17 17 0 18Q18 17 14 24Q2 41-5 33Z');
  oval(-4, 21, 6, 2.6, rose);
  c.restore();
}

export function kitten(d, p, t, festive, stroke) {
  const breath = sin(t * 2.516 * p.breath + 0.38 * sin(t * 0.461));
  cushion(d);
  body(d, p, breath);
  tail(d, p, t);
  const x = -81 - 10 * p.up + 17 * p.turn,
    y = 192 - 96 * p.up - 17 * p.height + 8 * p.nod + 3 * breath;
  const wash = p.action === 'wash';
  if (!wash) arm(d, p, -1);
  arm(d, p, 1);
  face(d, p, x, y, festive, stroke);
  if (wash) arm(d, p, -1);
}
