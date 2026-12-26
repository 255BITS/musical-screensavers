import { ferro } from './ferro-paper.js';
import { garden } from './calyx-paper.js';
import { murmuration } from './starling-paper.js';
import * as wonders from './wonders/paper/index.js';
import * as afterimages from './afterimages-sketches.js';
import * as abstracts from './light-sketches.js';
import { tesla } from './tesla-paper.js';
import { cymatics } from './cymatics-paper.js';
import { eclipse } from './eclipse-paper.js';
import { polar } from './polar-paper.js';
import { prism } from './prism-paper.js';
import { orrery } from './orrery-paper.js';
import { marbles } from './marble-paper.js';
import { pendulum } from './pendulum-paper.js';
import { pulsar } from './pulsar-paper.js';
import { redshift } from './redshift-paper.js';
import { rings } from './rings-paper.js';
import { stardust } from './stardust-paper.js';
import * as reef from './reef-sketches.js';
import { octopus } from './octopus-paper.js';
import { medusa } from './medusa-paper.js';
import { mycelium } from './mycelium-paper.js';
import { train } from './dunes-paper.js';
import { winding, caravan } from './encounters.js';
import { silks } from './silks-sketch.js';
import { nave } from './nave-paper.js';
import { TAU, smooth, clamp, mix } from '../random.js';

const { sin, cos, abs, PI } = Math;

const ivory = '#ffe8be',
  gold = '#ecac54',
  ink = '#0b1024';

const frac = (x) => x - Math.floor(x);

function dunes({
  stroke: touch,
  c,
  w,
  h,
  t,
  m,
  rect,
  gradient,
  a,
  b,
  d,
  oval,
  line,
  spot,
  design,
  wash,
  punch,
  clock,
}) {
  const plan = caravan(design),
    night = plan.hour === 1,
    dusk = plan.hour === 2;
  const sky = night
    ? ['#030821', '#27285a', '#ae96ab']
    : dusk
      ? ['#291549', '#de464f', '#ffbd68']
      : ['#0a5882', '#96c0c2', '#ffe7a3'];
  const colors = night
    ? ['#101238', '#342c5c', '#6c8fc2']
    : dusk
      ? ['#491339', '#b33027', '#ff842a']
      : ['#6a283b', '#bc4d24', '#ffc161'];
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, 68, ...sky));
  if (night)
    for (let i = 0; i < 272; i++) {
      const x = w * 1.25 * sin(i * 39.51 + a[i][0]),
        y = (-h * (i + 1)) / 237;
      const r = 1.32 + 0.82 * b[i][1] + 0.36 * cos(t * 0.81 + i);
      oval(x, y, r, r, i % 5 ? '#c7c9ffac' : '#ffe4b4cd');
    }
  const x = -plan.side * w * 0.49,
    y = -174 - plan.rise * 81,
    radius = dusk ? 107 : 67;
  spot(x, y, night ? 151 : 312, night ? '#889ff7ad' : '#ffc469ba');
  oval(x, y, radius, radius, night ? '#fff5bc' : '#fffbe6');
  if (night) oval(x + plan.side * 25, y - 14, 59, 59, '#242457');
  if (plan.hour) {
    for (let j = 2; j >= 0; j--) {
      const left = plan.side * (j === 0 ? -0.26 : j === 1 ? -0.63 : 0.06) * w;
      const size = [216, 139, 123][j];
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(left, 69 - size);
        c.lineTo(left + side * size * 1.16, 69);
        c.lineTo(left + 0.33 * plan.side * size, 69);
        c.closePath();
        c.fillStyle = gradient(0, 69 - size, 0, 69, colors[side === plan.side ? 0 : 1], sky[2]);
        c.fill();
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    c.moveTo(-2 * w, 2 * h);
    for (let j = 0; j <= 201; j++) {
      const x = (j / 201 - 0.5) * 4 * w;
      const y =
        69 +
        i * 65 +
        64 * sin(0.0054 * x + i * 1.7 + 0.096 * t) +
        47 * cos(x * 0.009 + 2.2 * i) +
        5 * a[j][0] +
        11 * wash[1];
      // Low notes raise the dunes in succession. The much finer
      // ripples run downwind with the higher voice.
      const u = 0.5 + (0.44 * plan.side * x) / w;
      const gust =
        23 * touch.part(0, i / 7, u + 0.11 * i) + 11 * touch.part(2, u, 0.38 * i) * sin(0.048 * x + i);
      c.lineTo(x, y - gust);
    }
    c.lineTo(2 * w, 2 * h);
    c.closePath();
    c.fillStyle = gradient(
      -w * plan.side,
      0,
      w * plan.side,
      0,
      colors[2],
      i % 2 ? colors[1] : colors[0],
      colors[2]
    );
    c.fill();
    c.strokeStyle = night ? '#a0e7ff77' : '#ffd39c77';
    c.lineWidth = 1.9 + 1.24 * punch[2];
    c.stroke();
  }
  for (let j = 7; j > 0; j--) balloon(j);
  // The large one makes room when one looks from above.
  const over = train(c, { w, h, t, clock, side: plan.side, night, dusk, punch });
  balloon(0);
  function balloon(j) {
    c.save();
    const near = !j || (j === 1 && plan.two);
    const cx = near ? (j ? -246 : plan.two ? 192 : 115) * plan.side : 804 * b[j][1];
    c.translate(
      cx + 79 * sin(0.136 * t + j),
      near ? -161 + 26 * sin(t * 0.36 + j) - 42 * plan.rise - (j ? 0 : 1.6 * h * over) : -145 + 94 * d[j][2] + 32 * cos(t * 0.39 + j)
    );
    const scale = j === 0 ? 1 : near ? 0.83 : 0.239 + 0.114 * a[j][2];
    c.scale(scale, scale);
    for (const side of [-1, 1]) line(32 * side, 91, 18 * side, 162, ink, 3);
    rect(-19, 151, 38, 32, '#4f201e');
    rect(-22, 149, 44, 6, '#b9793c');
    const trim = night ? '#670e3d' : dusk ? '#381134' : '#c32625',
      glow = night ? '#eb6642' : dusk ? '#b74a2b' : '#fba536';
    c.save();
    c.beginPath();
    c.translate(0, 100);
    c.rotate(0.094 * touch.part(1, j / 8, j * 0.382));
    c.scale(1 + 0.094 * touch.part(0, j / 8, j * 0.382), 1 + 0.035 * touch.part(2, j / 8, j * 0.382));
    c.translate(0, -100);
    c.ellipse(0, 0, 117, 133, 0, 0, TAU);
    c.clip();
    for (let i = 0; i < 5; i++) oval(0, 0, 117 - 22 * i, 133, i % 2 ? trim : glow);
    if (plan.weave === 2) {
      for (const offset of [-1, 0, 1])
        for (let i = -3; i <= 3; i++) {
          c.save();
          c.translate(44 * i, 51 * offset);
          c.rotate(PI / 4);
          rect(-12, -12, 24, 24, ink);
          rect(-7, -7, 14, 14, '#ffdc65');
          c.restore();
        }
    } else {
      for (const y of [-22, 17]) {
        c.beginPath();
        for (let i = -5; i <= 5; i++) c.lineTo(i * 24, y + (i % 2 === 0 ? 0 : plan.weave === 1 ? 19 : 4));
        c.strokeStyle = '#ffeb95';
        c.lineWidth = 7;
        c.stroke();
      }
    }
    rect(
      -119,
      -143,
      238,
      288,
      gradient(-117 * plan.side, 0, 117 * plan.side, 0, '#fff7c256', '#fff67800', '#220c38c4')
    );
    spot(0, 86, (night ? 121 : 57) + 63 * m[j], '#ffe073d0');
    c.restore();
    line(0, 125, 0, 144, '#fff2af', 7 + 6 * punch[0]);
    c.restore();
  }
}

// The strings run on as northern lights, colouring the ivory underneath.
function keys({ stroke: touch, musicalTime: t, clock, cache, meter, w, c, m, a, b, rect, gradient, line, spot, colors, wash, reverb }) {
  const dt = clamp(clock - (cache.last ?? clock), 0, 0.2);
  cache.last = clock;
  const fit = Math.min(1, w / 775);
  c.scale(fit, fit);
  cache.age = meter.activity ? ((cache.age ?? 0) + dt * meter.activity) % 43 : 0;
  const frost = meter.activity * smooth(5, 14, cache.age) * (1 - smooth(32, 43, cache.age));
  if (frost > 0.01)
    for (let i = 0; i < 48; i++) {
      const x = (i - 23.5) * 29,
        sway = 40 * sin(0.21 * i + 0.6 * t);
      const high = -470 - 60 * sin(0.33 * i - 0.5 * t) - 90 * m[i % 12];
      c.globalAlpha = frost;
      c.fillStyle = gradient(0, -340, 0, high, colors[0] + 'b0', colors[1] + '60', colors[1] + '00');
      c.beginPath();
      c.moveTo(x - 14, -340);
      c.lineTo(x + 14, -340);
      c.lineTo(1.35 * x + sway + 20, high);
      c.lineTo(1.35 * x + sway - 20, high);
      c.fill();
      c.globalAlpha = 1;
    }
  rect(-746, -351, 1492, 702, '#49231c');
  rect(-715, -324, 1430, 648, ink);
  const offsets = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
  for (const black of [false, true])
    for (let i = 0; i < 48; i++) {
      const j = i % 12,
        k = offsets[j];
      if (Boolean(k % 1) !== black) continue;
      const x = 50 * (((i / 12) | 0) * 7 + k - 13.5);
      const y = meter.activity * m[j] * (0.63 + 0.39 * a[i][0]);
      const lane = Math.floor(i / 16);
      const voice = meter.activity * touch.part(lane, (i % 16) / 19, j / 12);
      const press = voice * voice;
      const col = y > 0.11 || voice > 0.1 ? colors[i % 3] : '#b68451';
      const top = (i - 23.5) * 29;
      const bend = voice * 17 * sin(j + 4.7 * t);
      line(x, -35, 0.5 * (x + top) + bend, -174, col, 1 + 3 * y);
      line(0.5 * (x + top) + bend, -174, top, -313, col, 1 + 3 * y);
      rect(x - 9, -86 - y * 68 - 39 * press, 18, 55 + y * 65, col);
      spot(x, -37, 42 + 14 * b[i][0], col + '7b');
      if (black)
        rect(
          x - 13,
          -23,
          26,
          181 + y * 14 - 23 * press,
          gradient(x - 13, 0, x + 12, 0, '#07040f', '#24163b', '#070512')
        );
      else
        rect(
          x - 24,
          -28,
          48,
          326 + y * 21 - 26 * press,
          gradient(x - 24, 0, x + 24, 0, '#d4b989', '#fff9e7', '#eadcbf')
        );
      if (!black && frost > 0.01) {
        c.globalAlpha = frost;
        rect(x - 24, -28, 48, 326 + y * 21 - 26 * press, gradient(0, -28, 0, 300, '#e9f6ff', '#a9dcee', '#4fa6c8'));
        c.globalAlpha = 1;
      }
      const echo = 79 + wash[3] * 32 + reverb[2] * 21 + sin(0.007 * x + t) * 20;
      const reach = black ? 13 : 24;
      rect(
        x - reach,
        echo - 34,
        reach * 2,
        68,
        gradient(0, echo - 34, 0, echo + 34, col + '00', col + '39', col + '00')
      );
      if (y > 0.34) rect(x - 11, (black ? 134 : 273) + y * 19 - 23 * press, 22, 5, col);
    }
  rect(-718, -38, 1436, 13, gold);
}

// A spectral reflection in the grooves. The printed sunset rises from
// the spindle and becomes the moon over a ridge of lights.
function turntable({ stroke: touch, c, cache, clock, meter, w, m, b, rect, gradient, bead, line, oval, spot, colors }) {
  const dt = clamp(clock - (cache.last ?? clock), 0, 0.2);
  cache.last = clock;
  const power = meter.activity;
  const reveal = (cache.reveal = clamp((cache.reveal ?? 0) + (power > 0.35 ? dt : -dt) / 2.7));
  const t = (cache.age = reveal ? (cache.age ?? 0) + dt * power * (0.9 + 0.35 * meter.drive) : 0);
  const age = t % 48;
  const up = smooth(0, 1, reveal) * smooth(17, 23, age) * (1 - smooth(42, 48, age));
  const hills = smooth(0, 1, reveal) * smooth(20.5, 27, age) * (1 - smooth(36, 42, age));
  const speed = cache.speed ?? 0;
  cache.speed = speed + clamp((3.49 - 3.08 * up) * power - speed, -2.25 * dt, 4 * dt);
  const spin = (cache.spin = (cache.spin ?? 0) + dt * cache.speed);
  const flat = 0.92 - 0.24 * up;
  const fit = Math.min(1, w / 755);
  c.scale(fit, fit);
  rect(-700, -384 + 151 * up, 1400, 768 - 151 * up, '#764129');
  rect(-676, -363 + 151 * up, 1352, 726 - 151 * up, gradient(-510, -340, 690, 353, '#1d2032', '#292a3f', '#111522'));
  c.save();
  c.translate(-150, 73 * up);
  oval(0, 9, 366, 366 * flat, '#9ca4c6');
  oval(0, 0, 354, 354 * flat, gradient(-197, -219, 221, 239, '#020414', '#4e536f', '#070b16', '#343c52', '#040413'));
  for (let i = 0; i < 62; i++) {
    const r = 121 + i * 3.6 + 5 * touch.part(0, i / 62, i / 32);
    oval(0, 0, r, r * flat, '#04061690', 2);
    const a = 0.42 * t - i * 0.15 + 0.42 * touch.part(1, i / 62, i / 41);
    c.globalAlpha = 0.15 + 0.37 * power + 0.35 * m[i % 12];
    for (const side of [0, PI]) oval(0, 0, r, r * flat, colors[Math.floor(i / 8) % 3], 2, a + side, a + side + 0.53);
  }
  c.globalAlpha = 1;
  const top = -281 * up;
  if (up > 0.01) {
    c.globalAlpha = up;
    spot(0, top, 248, '#fec18b84');
    c.globalAlpha = 1;
  }
  c.save();
  c.translate(0, top);
  c.scale(1, mix(flat, 1, up));
  c.rotate(spin);
  oval(0, 0, 119, 119, gradient(0, -117, 0, 119, '#7d243c', '#4c2648', '#18224b'));
  oval(0, 0, 108, 108, gold, 1.8);
  oval(24, -26, 49, 49, gold);
  oval(100, 0, 5, 5, ivory);
  if (up > 0.01) {
    c.globalAlpha = up;
    oval(0, 0, 119, 119, gradient(-78, -94, 72, 112, '#fde2be', '#ffdc9f', '#c37352'));
    for (let i = 0; i < 34; i++) {
      const r = 96 * Math.sqrt(i / 34), a = 2.4 * i;
      oval(r * cos(a), r * sin(a), 10 + 9 * b[i][0], 12 + 7 * b[i][1], '#88507621');
    }
    c.globalAlpha = 1;
  }
  c.restore();
  if (hills > 0.01) {
    c.save();
    c.beginPath();
    c.ellipse(0, 0, 326, 326 * flat, 0, 0, TAU);
    c.clip();
    c.globalAlpha = hills;
    for (let j = 0; j < 4; j++) {
      const ridge = (x) => -118 + j * 47 + 36 * sin(x * 0.014 + spin + j) + 14 * sin(x * 0.039 - spin * 2);
      c.beginPath();
      c.moveTo(-330, 139);
      for (let x = -330; x <= 330; x += 6) c.lineTo(x, ridge(x));
      c.lineTo(330, 139);
      c.fillStyle = ['#483867', '#313059', '#14223e', '#0e192e'][j];
      c.fill();
      for (let i = -24; i <= 24; i++) {
        const x = 12 * i, y = ridge(x) + 5 + 6 * b[24 + i][0];
        const h = 2 + 3 * m[(i + 24) % 12];
        if (sin(0.23 * i + j) > 0) rect(x, y, h, h, ivory);
      }
    }
    for (let i = 0; i < 12; i++) {
      const r = 207 + 9 * i;
      oval(0, 0, r, flat * r, '#ffb7727a', 2, 1.3 + 0.08 * sin(i + t), 1.79 + 0.15 * b[i][0]);
    }
    c.restore();
  }
  bead(0, 0, 8, '#a0a7bc');
  c.restore();
  // Continuous meter tips. A rising level travels across a cell
  // before taking the next one, even on a very short attack.
  for (let i = 0; i < 12; i++) {
    const height = m[i] * 6 + 0.59 * b[i][1];
    for (let j = 0; j < 6; j++) {
      const part = clamp(height - j),
        x = 306 + i * 28,
        y = 300 - 24 * j;
      rect(x, y, 20, 17, '#161525');
      if (part) rect(x, y + 17 * (1 - part), 20, 17 * part, colors[(j / 2) | 0]);
    }
  }
  // Now and then the arm lifts its head and looks about.
  const awake = reveal * smooth(13, 15.5, age) * (1 - smooth(19, 22, age));
  bead(520, -40, 62, '#aba89b');
  const x = mix(176, 420 + 24 * sin(t), awake),
    y = mix(114 + 42 * up, -185, awake);
  c.strokeStyle = ivory;
  c.lineWidth = 15 + 12 * awake;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(520, -40);
  c.bezierCurveTo(mix(400, 640, awake), mix(20, -100, awake), mix(330, 500, awake), mix(120, -290, awake), x, y);
  c.stroke();
  line(x + 4, y, x - 46, y + 10, '#101324', 24);
  if (awake > 0.01) {
    c.globalAlpha = smooth(0.15, 0.75, awake);
    line(x + 4, y, x - 46, y + 10, '#bb4933', 18);
    bead(x - 2, y - 14, 15, '#ffffff');
    oval(x - 7, y - 14, 6, 7, '#090a10');
    for (let i = -3; i < 4; i++) line(560, -40, 660, -92 + 24 * i, ivory, 13);
    c.globalAlpha = 1;
  }
}

// The windows of a town across the water are the dots of an owl's face. It
// blinks, looks about and, now and then, lifts its wings of tall houses.
function metropolis({ stroke: touch, musicalTime: t, meter, w, h, m, lightBands, rect, gradient, a, line, oval, colors, punch }) {
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#070423', '#38206b', '#120d29'));
  oval(520, -250, 62, 62, ivory);
  const quay = 190,
    dx = 15,
    dy = 14;
  const lift = meter.activity * smooth(0.55, 0.9, sin(t * 0.21)) * (0.8 + 0.2 * sin(2.6 * t));
  const shut = smooth(0.984, 1, sin(t * 0.74)) + 1 - smooth(1, 2, t);
  const look = 15 * sin(t * 0.45);
  // The houses on both sides are feathers.
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const tall = 250 - 9 * i + 60 * a[i + (s > 0 ? 9 : 0)][0];
      const lean = lift * (0.12 + 0.15 * i) * s;
      const x = s * (252 + 58 * i * (1 - 0.72 * lift)),
        y = quay - lift * (110 + 9 * i);
      const at = (u, v) => [
        x + u * cos(lean) + v * sin(lean),
        y + u * sin(lean) - v * cos(lean),
      ];
      line(...at(0, 0), ...at(0, tall), ink, 48);
      for (let j = 1; j < tall / 16; j++) {
        const bar = lift > 0.3 && (j + i) % 4 < 2;
        if (!bar && frac(j * 0.618 + i * 0.37 + s * 0.2) > 0.3 + 0.4 * lightBands[j % 12]) continue;
        line(...at(-18, j * 16), ...at(18, j * 16), bar ? colors[0] : colors[2] + 'a8', 8);
      }
    }
  rect(-222, quay - 400, 444, 400, ink);
  for (const s of [-1, 1])
    for (let j = 0; j < 9; j++) line(s * (214 - 4 * j), quay - 400 - j * 11, s * (142 + 4 * j), quay - 400 - j * 11, colors[0], 7);
  for (let j = 0; j < 28; j++)
    for (let i = -14; i < 15; i++) {
      const x = i * dx,
        y = quay - 14 - j * dy;
      const ex = abs(x) - 102,
        ey = y + 60;
      const r = Math.hypot(ex, ey);
      const beak = ey > 6 && ey < 104 && abs(x) < 36 - 0.32 * ey;
      if (abs(x) < 30 && j < 6) continue;
      let hue = colors[1];
      let on = 0.35 + 0.3 * frac(0.618 * i + 0.37 * j * j) + 0.15 * (0.5 + 0.5 * cos(0.4 * i + 0.1 * j - 0.51 * t)) ** 10;
      if (r < 78) {
        const lid = ey < -76 + 130 * shut;
        const pupil = Math.hypot(ex * Math.sign(x) - look, ey) < 24 + 14 * punch[0];
        hue = lid ? colors[0] : colors[2];
        on = lid ? 0.4 : pupil || r > 70 ? 0 : 1;
      } else if (r < 132) {
        hue = r > 116 ? ivory : colors[0];
        on = r > 116 ? 0.95 : 0.5 + 0.3 * touch.part(1, r / 132, i / 14);
      }
      if (beak) [hue, on] = [colors[2], 0.95];
      if (on) rect(x - 5, y - 5, 10, 9, hue + Math.round(255 * Math.min(1, on)).toString(16).padStart(2, '0'));
    }
  rect(-2 * w, quay, 4 * w, 2 * h, '#0a0a26');
  for (let i = 0; i < 70; i++) {
    const x = (i - 34.5) * 24,
      y = quay + 8 + 74 * frac(i * 0.618);
    const width = 16 + 40 * m[i % 12];
    line(x - width / 2 + 9 * sin(2 * t + i), y, x + width / 2, y, colors[abs(x) < 220 ? 0 : i % 3] + '78', 3);
  }
  // Cars on the causeway.
  rect(-2 * w, quay + 92, 4 * w, 74, '#15131f');
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * ((((i * 211 + t * 95) % 1700) + 1700) % 1700) - s * 850,
      y = quay + (s > 0 ? 142 : 116);
    line(x - 42, y, x + 42, y, colors[i % 3], 15);
    line(x - 17, y - 11, x + 15, y - 11, '#9fb6d8', 10);
    for (const u of [-26, 26]) oval(x + u, y + 8, 7, 7, '#05050a');
    line(x + 43 * s, y, x + 47 * s, y, ivory, 7);
    line(x - 43 * s, y, x - 47 * s, y, '#ff3322', 7);
  }
}

// A ring meets at 0 and 1. The most recent row lives at the centre,
// with the same split into bass and treble as the WebGL helix. A fast
// change of pitch cannot rewrite the history of the entire coil.
export function coilEcho(meter, seat, blend) {
  const s = 2 * seat - 1;
  const column = 5.5 + 4.67 * sin(PI * s);
  const where = 110 * abs(s) + 1 - clamp(blend);
  const k = Math.floor(column);
  const i = Math.floor(where);
  const f = smooth(0, 1, column - k);
  const row = (j) => mix(meter.ago(k, j), meter.ago(k + 1, j), f);
  const a = row(i),
    b = row(i + 1),
    c = row(i + 2),
    d = row(i + 3);
  return mix(0.47 * a + 0.35 * b + 0.18 * c, 0.47 * b + 0.35 * c + 0.18 * d, where - i);
}

function helix({
  stroke: touch,
  historyBlend,
  musicalTime: t,
  c,
  meter,
  a,
  b,
  d,
  spot,
  line,
  bead,
  colors,
  design,
  wash,
  reverb,
  mass,
  tideIn,
  punch,
}) {
  const plan = winding(design),
    lead = 0.5 + 0.46 * sin(t * 0.58 + design[3]),
    key = (u) => Math.exp(-(((u - lead) * 44) ** 2)) * (0.38 + 0.62 * meter.activity);
  if (plan.knot) {
    c.rotate(plan.tilt + 0.061 * sin(0.19 * t) + 0.112 * reverb[0]);
    const ring = plan.knot === 1,
      count = 168;
    const strands = [[], []];
    for (let i = 0; i < count; i++) {
      const u = (i * TAU) / count,
        phi = u + (ring ? 0.16 * t : 0);
      const seat = i / count,
        age = 0.5 - 0.5 * cos(u);
      const h = coilEcho(meter, seat, historyBlend);
      const high = touch.part(2, age, seat);
      const pick = high - 0.73 * touch.part(2, 0.46 + 0.54 * age, seat);
      const depth = ring ? 0.41 * sin(phi) + 0.12 * cos(3 * phi) : 0.39 * cos(u);
      const scale = 1 + 0.27 * depth;
      const cx = scale * (ring ? 419 * cos(phi) : 464 * sin(u));
      const cy = scale * (ring ? (229 + 17 * plan.depth) * sin(phi) : 194 * sin(2 * u));
      const nx = ring ? -229 * cos(phi) : -388 * cos(2 * u),
        ny = ring ? -419 * sin(phi) : 464 * cos(u);
      const phase =
        0.43 * touch.part(1, age, seat) +
        0.17 * high * sin(4 * u) +
        u * plan.turns +
        0.69 * t +
        0.17 * a[i][0] +
        0.14 * d[i][1] +
        0.43 * wash[1] +
        0.28 * tideIn[2];
      const r =
        (scale * (69 + 27 * touch.part(0, age, seat) + 7 * b[i][1] + 14 * h + 9 * mass[1]) * cos(phase)) /
        Math.hypot(nx, ny);
      const dx = nx * r,
        dy = ny * r;
      for (let j = 0; j < 2; j++) {
        const s = j * 2 - 1,
          color = colors[2 * j];
        const x = cx + s * dx,
          y = cy + s * dy;
        strands[j].push([x, y, (6 + s * 2 * sin(phase) + 2 * h) * scale]);
        if (i % 2 === 0) {
          // Bow the end of the short crossbar, keeping the bead fixed.
          line(
            x,
            y,
            x - s * dx * (h + 0.13) - 0.35 * dy * pick,
            y - s * dy * (h + 0.13) + 0.35 * dx * pick,
            color + 'bf',
            2.9 + 1.9 * punch[j]
          );
        }
      }
    }
    for (let j = 0; j < 2; j++) {
      const color = colors[2 * j],
        strand = strands[j];
      for (let i = 0; i < count; i++) {
        const [x, y, r] = strand[i],
          [u, v] = strand[(i + 1) % count];
        line(x, y, u, v, color, 3.3);
        spot(x, y, 3.6 * r, color + '6b');
        const note = key(i / count);
        if (note > 0.05) spot(x, y, 46 * note, '#ffe6bfb8');
        if (i % 2 === 0) bead(x, y, r + 2 * note, note > 0.48 ? '#fff4c8' : color);
      }
    }
    return;
  }
  c.rotate(0.26 * sin(0.27 * t));
  for (let i = 0; i < 116; i++) {
    const x = 14 * i - 811;
    const arc = i / 116;
    const high = touch.part(2, arc, arc);
    const center = 21 * high + 64 * sin(x * 0.006 + t * 0.41) + 26 * b[i][1];
    const q = 0.32 * touch.part(1, arc, arc) + x * 0.013 + t * 0.84 + 0.061 * d[i][2];
    const h = coilEcho(meter, arc, historyBlend);
    const amplitude = 143 + 34 * touch.part(0, arc, arc) + 22 * a[i][3] + 43 * h;
    const note = key(arc),
      dy = cos(q) * (amplitude - 9 * note);
    const pick = 27 * (high - 0.73 * touch.part(2, 0.46 + 0.54 * arc, arc));
    line(x, center + dy, x + pick, center + dy * (1 - h - 0.1), colors[0], 4);
    line(x, center - dy, x + pick, center - dy * (1 - h - 0.1), colors[2], 4);
    for (const s of [-1, 1]) {
      const r = colors[s + 1];
      spot(x, center + s * dy, 36, r + '7b');
      if (note > 0.05) spot(x, center + s * dy, 54 * note, '#ffe6bfd2');
      bead(x, center + s * dy, 9 + s * sin(q) * 4, note > 0.48 ? '#fff4c8' : r);
    }
  }
}

export const sketches = {
  ...wonders,
  ...reef,
  octopus,
  polar,
  ...afterimages,
  tesla,
  cymatics,
  eclipse,
  ...abstracts,
  orrery,
  pulsar,
  rings,
  stardust,
  redshift,
  medusa,
  mycelium,
  garden,
  murmuration,
  dunes,
  keys,
  pendulum,
  turntable,
  metropolis,
  marbles,
  silks,
  prism,
  ferro,
  helix,
  nave,
};
