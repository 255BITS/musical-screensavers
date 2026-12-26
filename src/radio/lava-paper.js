import { TAU, clamp, mix } from '../random.js';
import { Wax, floor, glassRadius, loose, pieces, pits, stride } from './wax-troupe.js';

const { hypot, acos, atan2, sin } = Math;
const foot = -1.75,
  top = 1.9,
  scale = 205,
  rare = 18.4;

// The outline of a round cone seen from the front: two circles and the lines
// that touch both.
function cone(c, x, y, r, X, Y, R) {
  const d = hypot(X - x, Y - y);
  if (d <= Math.abs(r - R) + 1e-3) {
    const big = r > R;
    c.moveTo(big ? x + r : X + R, big ? y : Y);
    c.arc(big ? x : X, big ? y : Y, Math.max(r, R), 0, TAU);
    return;
  }
  const a = atan2(Y - y, X - x),
    b = acos(clamp((r - R) / d, -1, 1));
  c.moveTo(x + r * Math.cos(a + b), y + r * Math.sin(a + b));
  c.arc(x, y, r, a + b, a - b + TAU);
  c.arc(X, Y, R, a - b, a + b);
  c.closePath();
}

// The lamp of the 3D version, cut out of paper: the same wax and the same acts.
export function lava(frame) {
  const { c, design, a, b, d, m, v, clock, w, h, cache, gradient, punch } = frame;
  const activity = frame.meter?.activity ?? 0;
  const state = (cache.lava ??= {
    wax: new Wax(
      design,
      Array.from({ length: loose }, (_, i) => [a, b, d][i % 3][i]),
    ),
    clock: clock - 0.05,
    rare: -1,
    seen: 0,
  });
  const { wax } = state;
  state.clock = Math.max(state.clock, clock - 0.2);
  while (state.clock < clock) {
    state.clock += 1 / 30;
    if (state.rare >= 0) state.rare = state.rare > rare ? -1 : state.rare + 1 / 30;
    else if (activity > 0.5 && wax.act === 'lamp' && wax.shown > state.seen + 1) {
      state.seen = wax.shown;
      state.rare = 0;
    }
    wax.step(1 / 30, {
      ...frame, bands: m, view: v, response: frame, rare: state.rare, calm: false, activity,
    });
  }
  // Paper of the seventies.
  c.fillStyle = '#1a0a1c';
  c.fillRect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h);
  const tints = ['#c05a24', '#5a1a34', '#b8704e', '#3c1230', '#a2431a'];
  for (let i = -7; i <= 7; i++)
    for (let j = -4; j <= 4; j++) {
      const x = i * 190,
        y = j * 190 + (i & 1 ? 95 : 0);
      c.globalAlpha = 0.75 * Math.exp(-((x * x + y * y) / 420 ** 2)) + 0.12;
      tints.forEach((tint, k) => {
        const r = 88 - 17 * k;
        c.beginPath();
        c.moveTo(x - r, y + 88);
        c.lineTo(x - r, y);
        c.arc(x, y, r, Math.PI, TAU);
        c.lineTo(x + r, y + 88);
        c.fillStyle = tint;
        c.fill();
      });
    }
  c.globalAlpha = 1;
  c.save();
  c.translate(0, -38);
  c.scale(0.76, 0.76);
  const bottle = () => {
    c.beginPath();
    for (let k = -24; k <= 24; k++) {
      const s = k < 0 ? -1 : 1,
        y = mix(foot, top, k < 0 ? (k + 24) / 24 : 1 - k / 24);
      c.lineTo(s * glassRadius(y) * scale, -y * scale);
    }
    c.closePath();
  };
  bottle();
  c.fillStyle = gradient(0, -top * scale, 0, -foot * scale, '#160a3c', '#34157c', '#7a2478');
  c.fill();
  c.save();
  c.clip();
  const [red, gold] = ['#b8140e', '#d9922a'];
  const paints = [
    gradient(0, -top * scale, 0, -foot * scale, '#6e0a0c', red, '#e0401a'),
    gold,
    '#fff0d4',
    '#1d0a18',
  ];
  const mass = (tint, draw) => {
    c.beginPath();
    draw();
    c.fillStyle = tint;
    c.fill('nonzero');
  };
  const { now } = wax;
  const list = Array.from({ length: pieces }, (_, i) => stride * i)
    .filter((k) => now[k + 3] > 0.001)
    .sort((p, q) => now[p + 2] + now[p + 6] - now[q + 2] - now[q + 6]);
  const draw = (k, grow) =>
    cone(
      c,
      now[k] * scale,
      -now[k + 1] * scale,
      Math.max(0.5, now[k + 3] * scale + grow),
      now[k + 4] * scale,
      -now[k + 5] * scale,
      Math.max(0.5, now[k + 7] * scale + grow),
    );
  const pools = (grow) => {
    c.moveTo(2.62 * scale + grow, 4.12 * scale);
    c.arc(0, 4.12 * scale, 2.62 * scale + grow, 0, TAU);
    c.moveTo(2.62 * scale + grow, -4.36 * scale);
    c.arc(0, -4.36 * scale, 2.62 * scale + grow, 0, TAU);
  };
  const gown = (i, grow) => {
    const [x, , waist, hem, tight, turn, folds, on] = wax.gowns.subarray(8 * i, 8 * i + 8);
    if (!on) return;
    for (let k = -20; k <= 20; k++) {
      const y = 1 - Math.abs(k) / 20,
        s = k < 0 ? -1 : 1;
      const r = Math.max(0, mix(tight, hem + folds * sin(5 * turn + s), y ** 1.6)) * scale + grow;
      c[k > -20 ? 'lineTo' : 'moveTo'](x * scale + s * r, -mix(waist, floor - 0.15, y) * scale);
    }
    c.closePath();
  };
  // One dark outline round everything, then the wax: so it is one mass.
  mass('#3a0610', () => {
    pools(5);
    gown(0, 5);
    gown(1, 5);
    for (const k of list) if (now[k + 8] < 1.5) draw(k, 5);
  });
  mass(paints[0], () => {
    pools(0);
    gown(0, 0);
  });
  mass(paints[3], () => gown(1, 0));
  for (const k of list) mass(paints[Math.round(now[k + 8])], () => draw(k, 0));
  // Sockets, and a mouth.
  mass('#0c0206', () => {
    for (let i = 0; i < pits; i++) {
      const [x, y, , r] = wax.hollows.subarray(8 * i, 8 * i + 4);
      if (r <= 0.005) continue;
      c.moveTo((x + r) * scale, -y * scale);
      c.arc(x * scale, -y * scale, r * scale, 0, TAU);
    }
  });
  c.fillStyle = 'rgb(255 226 200 / .3)';
  for (const k of list) {
    const r = now[k + 3] * scale;
    if (r < 28 || now[k + 8] > 1.5) continue;
    c.beginPath();
    c.ellipse(now[k] * scale - 0.35 * r, -now[k + 1] * scale - 0.45 * r, 0.2 * r, 0.12 * r, -0.6, 0, TAU);
    c.fill();
  }
  c.fillStyle = 'rgb(255 240 230 / ' + (0.22 + 0.12 * punch[0]) + ')';
  c.fillRect(-1.15 * scale, -1.2 * scale, 0.13 * scale, 2.4 * scale);
  c.restore();
  bottle();
  c.lineWidth = 6;
  c.strokeStyle = '#ffb27a';
  c.stroke();
  const copper = gradient(-1.8 * scale, 0, 1.8 * scale, 0, '#5b1d10', '#f0a266', '#6b2412');
  const metal = (points) => {
    c.beginPath();
    for (const s of [-1, 1])
      for (const [r, y] of s < 0 ? points : points.toReversed()) c.lineTo(s * r * scale, -y * scale);
    c.closePath();
    c.fillStyle = copper;
    c.fill();
  };
  metal([
    [2.1, -3.4],
    [1.76, -2.9],
    [1.47, -2.05],
    [1.56, -1.7],
  ]);
  metal([
    [1.12, 1.84],
    [0.98, 2.3],
    [0.84, 2.78],
  ]);
  c.restore();
}
