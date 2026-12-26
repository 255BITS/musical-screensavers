import { mix, smooth, TAU } from '../random.js';
import { sheet } from './paper-tools.js';
import { whistle } from './whistle.js';

const { sin, PI } = Math;
const level = 270,
  size = 150;

function oval(c, ink, x, y, rx, ry = rx, angle = 0) {
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fill();
}

// One paper figure. With `ink` all of it is cut from the same dark sheet, and
// that is the shadow.
function critter(c, p, ink) {
  const tone = (s) => ink ?? s;
  const arm = (s, a) => {
    c.save();
    c.translate(0.47 * s, 0.98);
    c.rotate(s * a);
    c.strokeStyle = tone('#a0522b');
    c.lineWidth = 0.27;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -0.62);
    c.stroke();
    c.lineWidth = 0.09;
    for (const k of [-1, 0, 1]) {
      c.beginPath();
      c.moveTo(0, -0.62);
      c.lineTo(0.2 * k, -0.82);
      c.stroke();
    }
    c.restore();
  };
  oval(c, tone('#905c3b'), 0, 0.56, 0.66, 0.85);
  oval(c, tone('#d1ac87'), 0, 0.5, 0.46, 0.7);
  arm(-1, p.left);
  arm(1, p.right);
  c.save();
  c.translate(0, 1.6);
  c.rotate(-p.roll);
  for (const s of [-1, 1]) oval(c, tone('#8a4527'), 0.5 * s, 0.4, 0.17);
  oval(c, tone('#955e42'), 0, 0, 0.75, 0.6);
  c.strokeStyle = tone('#5b3325');
  c.lineWidth = 0.02;
  for (const s of [-1, 1])
    for (const k of [-1, 0, 1]) {
      c.beginPath();
      c.moveTo(s * 0.4, -0.12 - 0.05 * k);
      c.lineTo(s * 1.02, -0.07 - 0.13 * k);
      c.stroke();
    }
  const look = 0.2 * p.turn;
  if (ink) oval(c, ink, 2.6 * look, -0.14, 0.28, 0.22);
  else {
    for (const s of [-1, 1]) {
      oval(c, '#1a1020', 0.28 * s + look, 0.1, 0.069, 0.085 * p.lids);
      oval(c, '#fff', 0.28 * s + look - 0.03, 0.14, 0.02, 0.02 * p.lids);
      oval(c, '#d1ac87', 0.16 * s + 1.3 * look, -0.17, 0.24, 0.16);
    }
    oval(c, '#2a1520', 1.4 * look, -0.05, 0.16, 0.09);
  }
  c.restore();
}

// The animal in front, and on the drift behind it a shadow with other plans.
export function woodchuck({ rng, stroke }) {
  const wall = (x) => {
    const edge = 1 - smooth(210, 480, x);
    return level - 60 - edge * (520 + 26 * sin(x * 0.006 + 2) + 10 * sin(x * 0.021));
  };
  const land = sheet(2600, 1000, (c) => {
    c.translate(1300, 500);
    for (let i = 0; i < 26; i++) {
      const x = 380 + 40 * i + 14 * rng(),
        h = 90 + 70 * rng();
      for (let k = 0; k < 3; k++) {
        const y = level - 50 - h * (0.28 * k);
        c.fillStyle = k % 2 ? '#d9d2f0' : '#b9b3de';
        c.beginPath();
        c.moveTo(x - h * (0.3 - 0.07 * k), y);
        c.lineTo(x, y - h * 0.55);
        c.lineTo(x + h * (0.3 - 0.07 * k), y);
        c.fill();
      }
    }
    const g = c.createLinearGradient(0, -340, 0, 500);
    g.addColorStop(0, '#f7dfe0');
    g.addColorStop(0.7, '#e4d5ea');
    g.addColorStop(1, '#b8b4df');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-1300, 500);
    for (let x = -1300; x <= 1300; x += 10) c.lineTo(x, wall(x));
    c.lineTo(1300, 500);
    c.fill();
    for (let i = 0; i < 46; i++) {
      const x = (i % 3 ? 150 + 900 * rng() : -1000 + 480 * rng()) | 0,
        y = level + 70 + 130 * rng();
      c.strokeStyle = '#2f6b46';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y - 26);
      c.stroke();
      for (const k of [-1, 0, 1]) oval(c, i % 4 ? '#9258ea' : '#ffb233', x + 6 * k, y - 34, 6, 14, 0.35 * k);
    }
  });
  // The shadow needs a sheet of its own: its eyes are holes.
  const dark = sheet(1100, 760, () => {});
  const ink = dark.getContext('2d');
  const cue = {};

  let start = -Infinity;
  return (c, { t, air, width, dx }) => {
    whistle(stroke, cue);
    if (t > 12.8 && t > start + 38 && air.level > 0.07) start = t;
    const age = t - start;
    const hold = (a, b, q = age) => smooth(a, a + 0.8, q) * (1 - smooth(b - 0.8, b, q));
    const wag = 0.21 * sin(4.1 * t);
    const me = {
      up: -2.1 * (1 - smooth(0.36, 1.6, t)),
      left: 0.1,
      right: 0.1 + (1.86 + wag) * hold(1.6, 5.1, t),
      roll: 0.05 * sin(t) + 0.05 * cue.listen + 0.15 * cue.tip,
      turn: Math.max(hold(6, 9.9, t), hold(2, 10), hold(30, 35)),
      lids: t % 3.7 < 0.12 ? 0.1 : 1,
    };
    const it = { ...me };
    const own = hold(3.5, 8.1, t);
    it.right = mix(it.right, 1.86 + wag, own);
    it.roll += 0.13 * own * sin(2.25 * t);
    const spring = hold(0.2, 14.7),
      grown = smooth(1.7, 5, age) * spring,
      petals = smooth(4.7, 6.4, age),
      flown = age - 7.2;
    it.right = mix(it.right, 1.95, spring);
    const reach = hold(27, 32);
    it.right = mix(it.right, 1.8, reach);
    const grow = 1.3 * (1 + 0.16 * reach);

    const middle = Math.max(dx, -width / 2 + 420);
    c.save();
    c.translate(middle + 60, 0);
    c.drawImage(land, -1300, -500);
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, 1100, 760);
    ink.setTransform(size * grow, 0, -0.1 * size * grow * reach, -size * grow, 550, 740);
    ink.save();
    ink.translate(0, it.up);
    critter(ink, it, '#4a55ae');
    ink.restore();
    if (grown > 0.02) {
      const top = 1.55 + 1.25 * grown,
        tip = 1.15 - 0.6 * grown;
      ink.strokeStyle = '#4a55ae';
      ink.lineWidth = 0.06;
      ink.beginPath();
      ink.moveTo(1.15, 1.5);
      ink.quadraticCurveTo(1.4, 1.9 + 0.4 * grown, tip, top);
      ink.stroke();
      oval(ink, '#4a55ae', 1.0, 2.1, 0.2 * grown, 0.08, -0.5);
      oval(ink, '#4a55ae', 1.38, 2.3, 0.2 * grown, 0.08, 0.5);
      oval(ink, '#4a55ae', tip, top, 0.1);
      if (flown < 0)
        for (let i = 0; i < 10; i++) {
          const a = (TAU * i) / 10;
          oval(
            ink,
            '#4a55ae',
            tip + 0.24 * petals * Math.cos(a),
            top + 0.24 * petals * sin(a),
            0.16 * petals,
            0.06 * petals,
            a,
          );
        }
    }
    c.save();
    c.beginPath();
    c.moveTo(-1300, level + 10);
    for (let x = -1300; x <= 1300; x += 20) c.lineTo(x, wall(x));
    c.lineTo(1300, level + 10);
    c.clip();
    c.drawImage(dark, -500, level - 735);
    c.restore();
    // Its petals fly off as shadows, and as butterflies where the snow ends.
    if (flown > 0 && flown < 6.5)
      for (let i = 0; i < 9; i++) {
        const a = (TAU * i) / 9,
          u = Math.max(0, flown - 0.08 * i);
        const x = 157 + 55 * Math.cos(a) + (55 + 16 * (i % 5)) * u ** 1.2,
          y = -270 + 55 * sin(a) - (15 * (i % 6) - 10) * (1 - Math.exp(-u)) - 26 * sin(2.4 * u + i);
        const flap = 0.3 + 0.7 * Math.abs(Math.cos(9 * u + i));
        const tone = y > wall(x) ? '#4a55ae' : ['#ff8a1f', '#ffd23c', '#4fb4ff', '#ff6f9d'][i % 4];
        for (const s of [-1, 1]) {
          oval(c, tone, x + 9 * s * flap, y - 6, 10 * flap, 11, 0.5 * s);
          oval(c, tone, x + 7 * s * flap, y + 8, 7 * flap, 8, -0.4 * s);
        }
        oval(c, y > wall(x) ? tone : '#1a1020', x, y, 2, 11);
      }
    c.translate(-215, level + 40);
    oval(c, '#f3e6f0', 0, 8, 165, 34);
    oval(c, '#3a2028', 0, 4, 126, 21);
    c.save();
    c.beginPath();
    c.rect(-400, -900, 800, 906);
    c.clip();
    c.scale(size, -size);
    c.save();
    c.translate(0, me.up);
    critter(c, me);
    c.restore();
    c.restore();
    c.strokeStyle = '#f3e6f0';
    c.lineWidth = 18;
    c.beginPath();
    c.ellipse(0, 6, 140, 26, 0, 0, PI);
    c.stroke();
    c.restore();
  };
}
