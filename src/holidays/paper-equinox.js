import { clamp, mix, smooth, TAU } from '../random.js';
import { sheet } from './paper-tools.js';

const { sin, cos, PI, floor } = Math;
const rest = [7.5, 15, 11, 11];
const hub = [265, -95],
  quarter = TAU / 4;
const looks = [
  { sky: ['#0b1440', '#7d86c4'], sun: ['#e6ecff', 34], hill: '#8f9cd0', wood: '#b9c4ee', ground: '#dfe6ff' },
  { sky: ['#0c4fa8', '#c8f0ee'], sun: ['#fff3c4', 40], hill: '#7fbfae', wood: '#4f9d52', ground: '#4f9a34' },
  { sky: ['#1c4d80', '#ffc66b'], sun: ['#fff0b0', 60], hill: '#c79a5a', wood: '#8f8a2c', ground: '#d0a032' },
  { sky: ['#3a1450', '#ff8a3c'], sun: ['#ffb84a', 78], hill: '#a34a4c', wood: '#b8481f', ground: '#a5481c' },
];
const petals = [
  null,
  ['#ff2f55', '#ff8a1e', '#ffd93a', '#fff3ec', '#9d4df0'],
  ['#ff4a1c', '#ffb01e', '#ffd52e', '#5a55d8'],
];
const crowns = [null, ['#ff9fb8', '#ffd0d8'], ['#3f8a2c', '#7fb23a'], ['#e0481a', '#ffa12e']];

const rise = (x) => 175 + 30 * sin(x * 0.0021 + 0.4) - 62 * Math.exp(-(((x - hub[0]) / 260) ** 2));

// Four pictures of the same place, a season apart.
function place(look, k, fields, rng) {
  return sheet(2600, 1000, (c) => {
    c.translate(1300, 500);
    const sky = c.createLinearGradient(0, -500, 0, 120);
    sky.addColorStop(0, look.sky[0]);
    sky.addColorStop(1, look.sky[1]);
    c.fillStyle = sky;
    c.fillRect(-1300, -500, 2600, 1000);
    c.fillStyle = '#fff';
    for (let i = 0; k === 0 && i < 500; i++)
      c.fillRect(2600 * rng() - 1300, -500 + 430 * rng(), 1 + 2 * rng(), 1 + 2 * rng());
    c.fillStyle = look.sun[0];
    c.beginPath();
    c.arc(-30, -20, look.sun[1], 0, TAU);
    c.fill();
    for (const [ink, y, size] of [
      [look.hill, 70, 40],
      [look.wood, 120, 18],
    ]) {
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(-1300, 500);
      for (let x = -1300; x <= 1300; x += 8)
        c.lineTo(x, y - size * sin(x * 0.004 + y) - (size < 30 ? 12 * Math.abs(sin(x * 0.045)) : 0));
      c.lineTo(1300, 500);
      c.fill();
    }
    c.fillStyle = look.ground;
    c.beginPath();
    c.moveTo(-1300, 500);
    for (let x = -1300; x <= 1300; x += 10) c.lineTo(x, rise(x));
    c.lineTo(1300, 500);
    c.fill();
    // The slope in soft folds.
    for (let j = 1; j < 6; j++) {
      c.fillStyle = k ? '#20100018' : '#5f7cd022';
      c.beginPath();
      c.moveTo(-1300, 500);
      for (let x = -1300; x <= 1300; x += 10)
        c.lineTo(x, rise(x) + 12 + 11 * j * j + 14 * sin(x * 0.004 * (1 + 0.2 * j) + 2.4 * j));
      c.lineTo(1300, 500);
      c.fill();
    }
    // Bands of flowers that meet at the door.
    for (let i = 0; petals[k] && i < 2400; i++) {
      const v = fields[1][i % 640];
      const u = Math.sqrt(rng()),
        lane = 34 * rng() - 17;
      const x = hub[0] + lane * (18 + 118 * u) + 5 * v[0],
        y = rise(x) + 12 + 330 * u * u;
      if (Math.abs(lane) < 0.6 || Math.abs(x) > 1290) continue;
      const kinds = petals[k];
      c.fillStyle = kinds[(floor(lane) + 40) % kinds.length];
      const r = 2 + 7 * u;
      c.beginPath();
      c.ellipse(x, y, r, r * 0.8, v[1], 0, TAU);
      c.fill();
      c.fillStyle = '#ffd44a';
      c.fillRect(x - r * 0.2, y - r * 0.2, r * 0.4, r * 0.4);
    }
    // The tree beside the mill.
    c.strokeStyle = '#3a2430';
    c.lineCap = 'round';
    const tips = [];
    const grow = (x, y, a, long, n) => {
      const u = x + long * sin(a),
        v = y - long * cos(a);
      c.lineWidth = 2 + 3 * n;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
      if (n < 2) tips.push([u, v]);
      if (n > 0) for (const s of [-0.62, 0.05, 0.6]) grow(u, v, a + s, long * 0.72, n - 1);
    };
    grow(690, rise(690) + 26, 0.05, 78, 4);
    for (let i = 0; crowns[k] && i < 1500; i++) {
      const [x, y] = tips[i % tips.length],
        v = fields[0][i % 640];
      c.fillStyle = crowns[k][i % 2];
      c.beginPath();
      c.ellipse(x + 26 * v[0], y + 20 * v[1], 9, 6, v[2] * 3, 0, TAU);
      c.fill();
    }
  });
}

// The sails carry the edges of the seasons round.
export function equinox({ fields, rng, stroke, entry }) {
  const sheets = looks.map((look, k) => place(look, k, fields, rng));
  const drops = fields[2].slice(0, 45).map((v) => [rng(), rng(), rng(), v]);

  function wedge(c, from, to) {
    c.beginPath();
    c.moveTo(...hub);
    c.arc(...hub, 2600, from, to);
    c.closePath();
  }

  let last = 0,
    t = 0,
    top = -quarter,
    angle = top,
    base = 0,
    more = 0,
    turning = false,
    since = entry.phase === 'day' ? 2.4 : -4.5;
  return (c, { t: now, width, air }) => {
    const dt = Math.max(0, now - last) * (0.62 + 0.38 * clamp(air.level * 3));
    last = now;
    t += dt;
    since += dt;
    // Each sweep starts at the leading sail. Only a musical accent can
    // send three seasons round together. Otherwise the mill coasts.
    const hit = air.accent.body > 0.1;
    if (!turning && since > rest[base] && (hit || since > rest[base] + 1.2)) {
      turning = true;
      top = angle;
      more = base === 1 && hit ? 2 : 0;
      since = 0;
    }
    angle += dt * (0.19 + 0.57 * (turning ? smooth(0, 1.2, since) : 0));
    if (turning && angle - top >= TAU + more * quarter) {
      turning = false;
      base = (base + 1 + more) % 4;
      more = 0;
      since = 0;
    }
    const came = turning ? angle - top : 0;
    const sail = angle + 0.025 * stroke.part(0, 0.2, 0.3);
    for (let n = -1; n <= more; n++) {
      const near = n < more ? Math.max(0, came - (n + 1) * quarter) : 0,
        far = n < 0 ? TAU : Math.min(TAU, came - n * quarter);
      if (far <= near) continue;
      c.save();
      if (far - near < TAU) {
        wedge(c, top + near, top + far);
        c.clip();
      }
      const k = (base + 1 + n) % 4;
      c.drawImage(sheets[k], -1300, -500);
      for (const [a, b, d, v] of drops) {
        const fall = (b + t * (0.04 + 0.03 * d)) % 1;
        const x = (a - 0.5) * width + 40 * sin(0.8 * t + 7 * d) + 26 * v[2],
          y = -500 + 1000 * fall;
        c.fillStyle = ['#ffffff', '#ffc4d2', '#fff0a0', '#ff9a30'][k];
        c.beginPath();
        c.ellipse(x, y, 5 + 3 * d, k ? 3 : 5 + 3 * d, t + 9 * a, 0, TAU);
        c.fill();
      }
      c.restore();
    }
    for (let n = 0; came > 0 && n <= more; n++) {
      const a = came - n * quarter;
      if (a <= 0 || a >= TAU) continue;
      c.strokeStyle = '#fff6d0';
      for (const [size, alpha] of [
        [14, 0.2],
        [3, 0.8],
      ]) {
        c.globalAlpha = alpha;
        c.lineWidth = size;
        c.beginPath();
        c.moveTo(...hub);
        c.lineTo(hub[0] + 2600 * cos(top + a), hub[1] + 2600 * sin(top + a));
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    c.save();
    c.translate(...hub);
    const foot = rise(hub[0]) - hub[1] + 14;
    c.fillStyle = '#f3dcb4';
    c.beginPath();
    for (const [x, y] of [
      [-44, 0],
      [44, 0],
      [72, foot],
      [-72, foot],
    ])
      c.lineTo(x, y);
    c.fill();
    c.fillStyle = '#a03a34';
    c.beginPath();
    for (const [x, y] of [
      [-62, foot * 0.66],
      [62, foot * 0.66],
      [73, foot],
      [-73, foot],
    ])
      c.lineTo(x, y);
    c.fill();
    c.fillStyle = '#17415a';
    c.fillRect(-86, foot * 0.62, 172, 9);
    c.fillRect(-17, foot - 52, 34, 52);
    c.beginPath();
    c.arc(0, 4, 50, PI, TAU);
    c.fill();
    c.fillStyle = '#ffcf63';
    for (const [x, y] of [
      [-26, 42],
      [8, 42],
      [-9, 86],
    ])
      c.fillRect(x, y, 18, 24);
    for (let j = 0; j < 4; j++) {
      c.save();
      c.rotate(sail + quarter - j * quarter);
      c.fillStyle = '#412839';
      c.fillRect(-4, -232, 8, 232);
      c.fillStyle = j ? '#fff0cf' : '#ffc02e';
      c.fillRect(-20, -226, 40, 172);
      c.fillStyle = '#412839';
      for (let i = 0; i < 9; i++) c.fillRect(-20, -226 + 21 * i, 40, 3);
      c.fillRect(-3, -232, 6, 232);
      c.restore();
    }
    c.fillStyle = '#c23a3a';
    c.beginPath();
    c.arc(0, 0, mix(13, 16, stroke.at(0, 0.2)), 0, TAU);
    c.fill();
    c.restore();
  };
}
