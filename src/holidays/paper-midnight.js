import { clamp, mix, smooth, TAU } from '../random.js';
import { fade, mirror, sheet } from './paper-tools.js';

const { sin, cos, floor, sqrt } = Math;
// One round lasts as long as the greeting takes to come back.
const cycle = 27.6,
  zero = 9,
  each = 0.72,
  climb = 1.7;
const last = zero + 9 * each + 0.9, // the clock tower leaves
  bang = last + 2,
  year = bang + 0.7,
  home = bang + 4.6;
const level = 180,
  size = 40; // of one meter of the town
const glyphs = [
  '01110100011001110101110011000101110',
  '00100011000010000100001000010001110',
  '01110100010000100010001000100011111',
  '11110000010000101110000010000111110',
  '00010001100101010010111110001000010',
  '11111100001111000001000011000101110',
  '00110010001000011110100011000101110',
  '11111000010001000100010000100001000',
  '01110100011000101110100011000101110',
  '01110100011000101111000010001001100',
];
// Middle, width, height, roof and light of every house, in the order they stand.
const town = [
  [-13.35, 2.3, 5.5, 'dome', '#ff7fa3'],
  [-10.65, 2.35, 7.5, 'spire', '#ffb14d'],
  [-5, 2.7, 9.3, 'steep', '#5fc8ff'],
  [-1.5, 3.5, 10.4, 'steps', '#ffcf6e'],
  [2, 2.7, 8.5, 'spire', '#ff8266'],
  [5, 2.5, 6.4, 'steep', '#6fe6b8'],
  [7.85, 2.4, 5.6, 'dome', '#bb95ff'],
  [10.6, 2.3, 5, 'steps', '#ff9acb'],
  [13.3, 2.3, 5.7, 'steep', '#6cadff'],
];
const order = [3, 1, 4, 0, 5, 2, 6, 8, 7];
const leaves = town.map((_, k) => zero + each * order.indexOf(k));
const stand = -7.95;
const lit = (n, x, y) => x >= 0 && x < 5 && y >= 0 && y < 7 && glyphs[n][y * 5 + x] === '1';

// The windows count, the houses take off and break into their windows, and
// the windows write the year before they come home.
export function midnight({ entry, fields, rng, stroke }) {
  const panes = [];
  const houses = town.map(([x, wide, high, roof, ink], k) => {
    const w = wide * size,
      h = high * size,
      wall = 0.84 * h;
    const cols = Math.round(w / 15),
      rows = Math.round(wall / 21);
    const a = w / cols,
      b = (wall - 6) / rows;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++)
        panes.push({
          k,
          x: x * size + (i + 0.5) * a - w / 2,
          y: (j + 0.5) * b,
          i,
          j,
          cols,
          rows,
          dice: rng(),
          low: rng(),
        });
    const body = sheet(w + 24, h + 60, (c) => {
      c.translate(12 + w / 2, h + 60);
      const shape = (paint, ...p) => {
        c.fillStyle = paint;
        c.beginPath();
        for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
        c.fill();
      };
      shape(['#2b2440', '#1f2849', '#3a2136'][k % 3], -w / 2, 0, -w / 2, -wall, w / 2, -wall, w / 2, 0);
      for (const s of [-1, 1]) shape('#5b4d66', (s * w) / 2, 0, s * (w / 2 + 10), 0, (s * w) / 2, -70);
      shape('#7d6f86', -w / 2 - 3, -wall, w / 2 + 3, -wall, w / 2 + 3, -wall - 5, -w / 2 - 3, -wall - 5);
      const top = -wall - 5,
        rest = h - wall;
      if (roof === 'steep') {
        shape('#3f7a7e', -w / 2, top, w / 2, top, 8, top - rest, -8, top - rest);
        shape('#ffd08a', -6, top - rest, 6, top - rest, 0, top - rest - 22);
      } else if (roof === 'dome') {
        c.fillStyle = '#52688f';
        c.beginPath();
        c.ellipse(0, top, 0.36 * w, rest, 0, Math.PI, TAU);
        c.fill();
        shape('#ffd08a', -4, top - rest + 2, 4, top - rest + 2, 0, top - rest - 20);
      } else {
        const steep = roof === 'spire' ? 0.7 : 1;
        for (let i = 0; i < 3; i++) {
          const q = w * (0.36 - 0.1 * i) * steep,
            y = top - (i * rest) / 3;
          shape(ink + '99', -q, y, q, y, q, y - rest / 3, -q, y - rest / 3);
        }
        shape('#ffe2b0', -2.5, top - rest, 2.5, top - rest, 0, top - rest - 48);
      }
    });
    return { x: x * size, w, h, ink, body };
  });
  // Every window that the year needs, where the four numerals want it.
  const places = [];
  for (const [n, digit] of [...String(entry.year)].entries())
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 10; x++)
        if (lit(+digit, x >> 1, y >> 1)) places.push([(n - 1.5) * 206 + (x - 4.5) * 17, 262 - y * 18]);
  places.sort((a, b) => a[0] - b[0]);
  const write = panes.map((p, i) => [p.x + 160 * (p.dice - 0.5), i]).sort((a, b) => a[0] - b[0]);
  places.forEach((at, j) => (panes[write[floor(((j + 0.5) * write.length) / places.length)][1]].slot = at));

  // The clock tower: pale stone, narrow lights, a dial of milk glass.
  function tower(c, x, y, tilt, turns, fire, built) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    flame(c, 60, fire);
    if (built < 1) {
      c.beginPath();
      c.rect(-90, -520 * built, 180, 530 * built + 10);
      c.clip();
    }
    const block = (ink, w, from, to) => {
      c.fillStyle = ink;
      c.fillRect(-w / 2, -to, w, to - from);
    };
    block('#a8947f', 82, 0, 52);
    block('#94826f', 64, 52, 274);
    for (let f = 0; f < 3; f++)
      for (const i of [-1, 0, 1]) {
        c.fillStyle = '#ffd173';
        c.fillRect(17 * i - 3, -120 - 70 * f, 6, 52);
      }
    block('#d3c4b0', 80, 270, 278);
    block('#b9a793', 78, 278, 362);
    block('#d3c4b0', 88, 362, 369);
    block('#8d7d70', 54, 369, 404);
    for (const i of [-1, 0, 1]) {
      c.fillStyle = '#ffc065';
      c.fillRect(15 * i - 5, -398, 10, 26);
    }
    c.fillStyle = '#5d7fa6';
    c.beginPath();
    c.moveTo(-32, -404);
    c.lineTo(32, -404);
    c.lineTo(0, -480);
    c.fill();
    for (const [r, ink] of [
      [37, '#ffbe61'],
      [33, '#ffe9c4'],
    ]) {
      c.fillStyle = ink;
      c.beginPath();
      c.arc(0, -320, r, 0, TAU);
      c.fill();
    }
    c.strokeStyle = '#191c2c';
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      c.lineWidth = i % 3 ? 2 : 4;
      c.beginPath();
      c.moveTo(26 * sin(a), -320 - 26 * cos(a));
      c.lineTo(31 * sin(a), -320 - 31 * cos(a));
      c.stroke();
    }
    hands(c, 0, -320, 28, turns, '#191c2c');
    c.restore();
  }
  function hands(c, x, y, r, turns, ink = '#fff3cf') {
    c.strokeStyle = ink;
    c.lineCap = 'round';
    for (const [k, reach, weight] of [
      [0, 0.6, 0.12],
      [1, 0.94, 0.08],
    ]) {
      c.lineWidth = r * weight;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + reach * r * sin(turns[k]), y - reach * r * cos(turns[k]));
      c.stroke();
    }
    c.lineCap = 'butt';
  }
  function flame(c, w, power) {
    if (power <= 0) return;
    const long = 170 * power;
    const g = c.createLinearGradient(0, 0, 0, long);
    g.addColorStop(0, '#fff3cf');
    g.addColorStop(0.35, '#ffb03a');
    g.addColorStop(1, '#ff4a1000');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-0.42 * w, 0);
    c.lineTo(5 * sin(power * 90), long);
    c.lineTo(0.42 * w, 0);
    c.fill();
  }
  function star(c, x, y, r, age, life, ink) {
    const q = age / life;
    if (q <= 0 || q >= 1) return;
    c.strokeStyle = ink;
    c.lineWidth = 2.4;
    for (let i = 0; i < 64; i++) {
      const v = fields[1][i],
        a = i * 2.39996;
      const to = r * sqrt((i + 0.5) / 64) * (1 - Math.exp(-4.5 * q)),
        from = to * mix(0.35, 0.93, q);
      const drop = 90 * q * q;
      c.globalAlpha = (1 - q) * (0.7 + 0.3 * v[1]);
      c.beginPath();
      c.moveTo(x + from * cos(a), y + from * sin(a) + drop * 0.8);
      c.lineTo(x + to * cos(a), y + to * sin(a) + drop);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  return (c, { t, seconds, turns, width, height, dx }) => {
    // On the day itself the greeting opens on the show, not on the count.
    const now = t + (entry.phase === 'day' ? zero : 0),
      q = now % cycle,
      round = floor(now / cycle);
    const final = seconds !== null;
    const counting = final || q < zero;
    const word = final ? String(seconds) : counting ? String(9 - floor(q)) : '';
    const away = (k) => (final ? -1 : q - leaves[k]);
    const back = final ? -1 : q - home;
    // The whole island fits into a narrow picture as well,
    // and stands aside for the greeting.
    const k0 = Math.min(1, width / 1230) * (1 - 0.23 * Math.min(1, -dx / 300));
    c.save();
    c.translate(0.93 * dx, level);
    c.scale(k0, k0);
    c.fillStyle = '#17142c';
    c.fillRect(-640, -9, 1280, 9);
    const reach = (k) => -330 - 40 * fields[2][k + 9 * (round % 30)][2] - (k % 2 ? 40 : 0);
    const course = (k) => houses[k].x * (houses[k].x > 0 ? 0.8 : 0.95);
    for (const [k, o] of houses.entries()) {
      const z = away(k),
        s = clamp((z - 0.45) / climb),
        gone = z > 0.45 + climb;
      const built = gone ? clamp((back - 1.5) / 1.6) : 1;
      if (built <= 0) continue;
      const up = gone ? 0 : s ** 2.2,
        side = gone ? 0 : smooth(0.2, 1.1, s) / 0.95;
      c.save();
      c.translate(mix(o.x, course(k), side), -9 + up * (reach(k) + 0.5 * o.h));
      c.rotate((o.x - course(k)) * -0.0006 * sin(Math.PI * Math.min(1, 1.1 * side)));
      if (!gone && z > 0) flame(c, 0.7 * o.w, clamp(2 * z) * (0.45 + 0.55 * s) * (1 + 0.08 * sin(40 * t)));
      const tall = o.body.height * built;
      c.drawImage(
        o.body,
        0,
        o.body.height - tall,
        o.body.width,
        tall,
        -o.w / 2 - 12,
        -tall,
        o.body.width,
        tall,
      );
      for (const p of panes) {
        if (p.k !== k || p.y > built * o.h) continue;
        let bright =
          p.dice < 0.5 ? 0.35 + 0.5 * p.low + 0.25 * stroke.part(p.i % 3, 0.2, p.j / p.rows) : 0.07;
        if (!gone && z > 0) bright = mix(bright, 0.95, clamp(3 * z));
        if (word) {
          // One numeral stands on one house, two on two.
          const n = word.length === 1 ? (k === 3 ? 0 : -1) : k - 2;
          const digit =
            n >= 0 &&
            n < word.length &&
            lit(
              +word[n],
              floor(((p.i + 0.5) / p.cols) * 5.6 - 0.3),
              6 - floor((p.j - 2) / ((p.rows - 4) / 7)),
            );
          bright = digit ? 1 : 0.22 * bright;
        }
        c.globalAlpha = clamp(bright);
        c.fillStyle = word && bright === 1 ? '#fff0b8' : p.low > 0.5 ? '#ffc476' : '#ffa850';
        c.fillRect(p.x - o.x - 4, -p.y - 6, 8, 12);
      }
      c.globalAlpha = 1;
      c.restore();
    }

    const z = final ? -1 : q - last,
      s = clamp(z / (bang - last));
    const cx = 0,
      cy = -430,
      r = 118;
    const built = q > home ? smooth(0.6, 3.2, back) : 1;
    const togo = final ? 0 : Math.max(0, zero - q);
    const face =
      counting && !final ? [(-TAU * togo) / 720, (-TAU * togo) / 60] : !final && q < home ? [0, 0] : turns;
    if (s < 1 || back > 0.6) {
      const e = s < 1 ? s : 0;
      tower(
        c,
        mix(stand * size, cx, smooth(0.15, 1.05, e) / 0.98),
        -9 + e ** 2.2 * (cy + 330),
        0.22 * sin(Math.PI * smooth(0.1, 1, e)),
        face,
        e > 0 ? 0.6 + 0.4 * e + 0.05 * sin(40 * t) : 0,
        s < 1 ? 1 : built,
      );
    }

    c.globalCompositeOperation = 'lighter';
    if (!counting) {
      for (const p of panes) {
        const o = houses[p.k],
          age = away(p.k) - 0.45 - climb;
        if (age <= 0 || (back - 1.5) / 1.6 > p.y / o.h) continue;
        const x0 = course(p.k),
          y0 = reach(p.k);
        // Columns become meridians and storeys the rings of a globe.
        const v = 2 * ((p.j + 0.5) / p.rows) - 1,
          a = ((p.i + 0.5) / p.cols - 0.5) * Math.PI;
        const e = 1 - Math.exp(-3.4 * age),
          far = 95 + 0.22 * o.h;
        let x = mix(x0 + p.x - o.x, x0 + far * sqrt(1 - v * v) * sin(a) * 1.05, e),
          y = mix(y0 + 0.5 * o.h - p.y, y0 - far * v, e);
        const sink = smooth(0.7 + p.low, 3.6 + 1.5 * p.dice, age);
        x =
          mix(x, mix(x, 1300 * (p.dice - 0.5), 0.5), sink) +
          9 * sin(1.7 * t + 9 * p.dice) * sin(Math.PI * sink);
        y = mix(y, 4 + 3 * sin(2 * t + 30 * p.dice), sink);
        let bright = mix(1, p.low < 0.3 ? 0.8 : 0, smooth(0.2, 0.8, sink));
        const call = p.slot ? smooth(0, 1.5, q - year - 0.6 * p.dice) : 0;
        if (call) {
          x = mix(x, p.slot[0], call);
          y = mix(y, -p.slot[1], call);
          bright = mix(bright, 1, call);
        }
        const come = back > 0 ? smooth(0, 1.2, back - 0.1 - (1.6 * p.y) / o.h) : 0;
        x = mix(x, p.x, come) + 40 * sin(Math.PI * come) * sin(20 * p.low);
        y = mix(y, -9 - p.y, come);
        bright = mix(bright, p.dice < 0.5 ? 0.8 : 0.3, smooth(0, 0.4, back));
        if (bright < 0.02) continue;
        c.globalAlpha = bright;
        c.fillStyle = call > 0.5 || sink > 0.4 || back > 0 ? '#ffcf7e' : o.ink;
        c.fillRect(x - 5, y - 7, 10, 14);
      }
      for (const [k, o] of houses.entries())
        star(c, course(k), reach(k), 80 + 0.2 * o.h, away(k) - 0.45 - climb, 1.5, o.ink);
      star(c, cx, cy, 250, q - bang, 2.6, '#ffd98a');
      // Twelve strokes make a clock, and at the end it falls as gold.
      const drop = Math.max(0, back);
      for (let k = 0; k < 12; k++) {
        const age = q - bang - 0.4 - 0.16 * k;
        if (age <= 0 || drop > 2.6) continue;
        const a = ((k + 1) * TAU) / 12,
          grow = 1 - Math.exp(-6 * age);
        c.fillStyle = k % 3 === 2 ? '#ff9f43' : '#ffe2a6';
        for (let i = 0; i < 36; i++) {
          const v = fields[2][i + 40 * k];
          const b = i * 2.39996,
            m = (k % 3 === 2 ? 34 : 26) * grow * sqrt((i + 1) / 36);
          const y = cy - r * cos(a) + m * sin(b) + drop * drop * (70 + 50 * Math.abs(v[3]));
          if (y > 0) continue;
          c.globalAlpha = (0.65 + 0.35 * sin(4 * t + i * 2 + k)) * (1 - smooth(1.2, 2.6, drop));
          c.fillRect(cx + r * sin(a) + m * cos(b) - 2, y - 2, 4, 4 + 12 * Math.min(1, drop));
        }
      }
      if (q > bang + 2.4 && drop < 1) {
        const w = 1 - smooth(bang + 2.6, bang + 3.4, q);
        c.globalAlpha = 1 - drop;
        hands(c, cx, cy, r * 0.62, [-0.8 * w, 2 * w]);
      }
    }
    fade(c);
    c.restore();
    mirror(c, level, width, height, t, '#070a20');
  };
}
