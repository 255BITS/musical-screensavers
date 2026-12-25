import { TAU, clamp, mix, smooth } from '../../../random.js';
import { CIRCLES, POINTS, Picture, pictures, transform } from '../epicycle-math.js';

const { sin, cos, floor, hypot, atan2, PI } = Math;
const ladder = [3, 4, 5, 6, 8, 11, 16, 24, 40, 80, 150, CIRCLES];
const span = 26;

// The drawing machine again, with a pen on paper: the same outlines, taken apart
// into circles in the same way, and drawn by the tip of the last arm.
export function epicycle({ c, t, clock, a, b, m, design, colors, punch, cache, oval, line, spot, gradient }) {
  const play = (cache.epicycle ??= {
    first: floor(pictures.length * clamp(0.5 + 0.45 * design[3], 0, 0.999)),
    known: {},
    re: new Float64Array(POINTS),
    im: new Float64Array(POINTS),
  });
  const { re, im } = play;
  const act = floor(clock / span),
    into = clock % span;
  const picture = (i) => {
    const name = pictures[(play.first + 3 * i) % pictures.length];
    return (play.known[name] ??= new Picture(name, 268));
  };
  const from = picture(act),
    to = picture(act + 1);
  const life = smooth(10, 12, into),
    q = smooth(span - 3, span, into);
  from.pose(life * (1 - q), 3 * t, t);
  if (q > 0) to.pose(0, 0, 0);
  // One more circle with every step, and near the end they fold away again.
  const rung = clamp(into / 0.8, 0, ladder.length - 1),
    low = floor(rung);
  const count = mix(ladder[low], ladder[Math.min(low + 1, ladder.length - 1)], smooth(0.6, 1, rung - low));
  const start = mix(CIRCLES, ladder[0], q);
  const weight = (i) => clamp(Math.min(count, start) - i);
  const arm = (i, s) => {
    const turn = (p, share) => {
      const [k, x, y] = p.arm(i),
        g = TAU * ((k * s) % 1),
        n = share * weight(i);
      return [n * (x * cos(g) - y * sin(g)), n * (y * cos(g) + x * sin(g))];
    };
    const [x, y] = turn(from, 1 - q);
    if (!q) return [x, y];
    const [u, w] = turn(to, q);
    return [x + u, y + w];
  };
  re.fill(0);
  im.fill(0);
  for (const [p, share] of [
    [from, 1 - q],
    [to, q],
  ]) {
    if (!share) continue;
    re[0] += share * p.re[0];
    im[0] += share * p.im[0];
    for (let i = 0; i < CIRCLES; i++) {
      const k = p.order[i],
        n = share * weight(i);
      re[k] += n * p.re[k];
      im[k] += n * p.im[k];
    }
  }
  const root = [re[0], im[0]];
  transform(re, im, 1);

  // Lacquer, the engraved chart and the brass ring with its twelve windows.
  spot(0, 0, 720, colors[0] + '30');
  const gold = gradient(-400, -400, 400, 400, '#fff0b8', '#d79a3c', '#7a4714', '#e8b45a', '#5a3310');
  for (const r of [96, 190, 284, 360]) oval(0, 0, r, r, '#d8a65a55', 1.2);
  for (let i = 0; i < 72; i++) {
    const g = (i / 72) * TAU,
      r = i % 6 ? 360 : 350;
    line(r * cos(g), r * sin(g), 372 * cos(g), 372 * sin(g), '#d8a65a88', i % 6 ? 1 : 2);
  }
  for (let i = 0; i < 28; i++) {
    const g = (i / 28) * TAU - PI / 2,
      x = 322 * cos(g),
      y = 322 * sin(g);
    oval(x, y, 9, 9, '#d8a65a77');
    oval(x + 18 * sin((PI * i) / 28), y, 9.6, 9.6, '#0a1130ee');
  }
  oval(0, 0, 408, 408, '#02040e', 44);
  oval(0, 0, 405, 405, gold, 34);
  for (let i = 0; i < 12; i++) {
    const g = ((i + 0.12) / 12) * TAU;
    c.globalAlpha = 0.3 + 0.7 * clamp(m[i]);
    oval(0, 0, 405, 405, colors[i % 3], 15, g, g + (0.76 * TAU) / 12);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 60; i++) {
    const g = TAU * i * 0.382 + 0.3 * a[i][0],
      r = 455 + 300 * Math.abs(b[i][1]);
    const s = 1 + 2.4 * m[i % 12];
    oval(r * cos(g), 0.8 * r * sin(g), s, s, i % 3 ? '#ffdf9a' : '#bfe0ff');
  }

  const wheel = (x, y, r, turn, tint, spokes) => {
    const teeth = floor(r / 5.2) + 9,
      wide = Math.min(4 + 0.075 * r, 0.4 * r);
    c.beginPath();
    for (let i = 0; i < 4 * teeth; i++) {
      const g = turn + ((i + 0.5) / (4 * teeth)) * TAU,
        o = r + wide * (i % 4 < 2 ? 1.15 : 0.75);
      c.lineTo(x + o * cos(g), y + o * sin(g));
    }
    c.closePath();
    const inner = Math.max(0.1, r - 0.6 * wide);
    c.moveTo(x + inner, y);
    c.arc(x, y, inner, 0, TAU);
    c.fillStyle = tint;
    c.fill('evenodd');
    if (r < 14) return;
    c.strokeStyle = '#2a1608';
    c.lineWidth = 1.1;
    c.stroke();
    oval(x, y, r + 0.1 * wide, r + 0.1 * wide, spokes ? '#00000044' : colors[1], 0.3 * wide);
    for (let i = 0; i < spokes; i++) {
      const g = turn + (i / spokes) * TAU;
      line(x, y, x + r * cos(g), y + r * sin(g), tint, 0.8 * wide);
    }
  };
  const brass = ['#e2ac4d', '#dd9470', '#b9c4d6'];
  // Clockwork in the corners.
  for (const side of [-1, 1]) {
    let x = side * 620,
      y = side * 210,
      r = 118,
      turn = side * 0.5 * t;
    for (let i = 0; i < 4; i++) {
      wheel(x, y, r, turn, brass[(i + (side > 0 ? 1 : 0)) % 3], 6);
      oval(x, y, 9, 9, colors[i % 3]);
      const next = [42, 74, 30, 0][i],
        way = -side * (PI / 2 + [0.2, -0.45, 0.4, 0][i]);
      const d = r + next + 14;
      x += d * cos(way);
      y += d * sin(way);
      turn = (-turn * r) / next;
      r = next;
    }
  }

  // The picture: enamel inside a line that is brightest at the pen.
  const s = 0.13 * t;
  // The machine: a great ring round the first arm, and along each long arm three
  // equal wheels in mesh. It runs behind the picture and inside the rim.
  c.save();
  c.beginPath();
  c.arc(0, 0, 386, 0, TAU);
  c.clip();
  let [x, y] = root;
  for (let i = 0; i < 90; i++) {
    const [u, w] = arm(i, s),
      r = hypot(u, w);
    if (r > 1.2) {
      if (!i) {
        oval(x, -y, 1.38 * r, 1.38 * r, '#9a6a2c', 0.24 * r);
        oval(x, -y, 1.38 * r, 1.38 * r, '#1a0f06', 0.07 * r);
      }
      if (r > 24 && i < 3) {
        const [u2, w2] = arm(i + 1, s),
          way = -atan2(w, u),
          next = -atan2(w2, u2);
        for (let k = 0; k < 3; k++)
          wheel(x + (k / 2) * u, -(y + (k / 2) * w), r / 4, k === 1 ? 2 * way - next : next, brass[(i + k) % 3], 5);
      }
      line(x, -y, x + u, -(y + w), '#f4e3bb', clamp(0.05 * r, 1, 7));
      if (r > 14) oval(x, -y, 3 + 0.05 * r, 3 + 0.05 * r, colors[i % 3]);
    }
    x += u;
    y += w;
  }
  c.restore();
  const shape = new Path2D();
  for (let i = 0; i < POINTS; i += 2) shape.lineTo(re[i], -im[i]);
  shape.closePath();
  const full = smooth(9, 11, into) * (1 - q);
  c.globalAlpha = 0.96 * full + 0.1;
  c.fillStyle = act % 2 ? gold : gradient(-260, -260, 200, 280, colors[0], '#14265e', colors[0]);
  c.fill(shape);
  c.globalAlpha = 1;
  c.strokeStyle = '#ffd98a';
  c.lineWidth = 3 + 3 * punch[0];
  c.stroke(shape);
  const head = floor(s * POINTS);
  for (let k = 0; k < 9; k++) {
    c.beginPath();
    for (let i = 0; i <= 14; i++) {
      const n = (((head - 14 * k - i) % POINTS) + POINTS) % POINTS;
      c.lineTo(re[n], -im[n]);
    }
    c.globalAlpha = 1 - k / 9;
    c.strokeStyle = '#fffbe8';
    c.lineWidth = 7 - 0.5 * k;
    c.stroke();
  }
  c.globalAlpha = 1;
  const n = ((head % POINTS) + POINTS) % POINTS;
  spot(re[n], -im[n], 60 + 40 * punch[0], '#ffe6a8');
  oval(re[n], -im[n], 6, 6, '#ffffff');
}
