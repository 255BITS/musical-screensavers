import { mix, smooth, TAU } from '../random.js';
import { sheet } from './paper-tools.js';
import { whistle } from './whistle.js';

const { sin, PI } = Math;
const cycle = 41,
  level = 270,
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
      c.lineTo(0.2 * k, -0.8 - 0.28 * p.claws);
      c.stroke();
    }
    c.restore();
  };
  oval(c, tone('#b56332'), 0, 0.56, 0.66, 0.85);
  oval(c, tone('#f0b56e'), 0, 0.5, 0.46, 0.7);
  arm(-1, p.left);
  arm(1, p.right);
  c.save();
  c.translate(0, 1.6);
  c.rotate(-p.roll);
  for (const s of [-1, 1]) oval(c, tone('#8a4527'), 0.5 * s, 0.4, 0.17);
  oval(c, tone('#c06a36'), 0, 0, 0.75, 0.6);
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
      oval(c, '#1a1020', 0.28 * s + look, 0.1, 0.095, 0.125 * p.lids);
      oval(c, '#fff', 0.28 * s + look - 0.03, 0.14, 0.03, 0.03 * p.lids);
      oval(c, '#f0b56e', 0.16 * s + 1.3 * look, -0.17, 0.24, 0.16);
    }
    oval(c, '#fff3d8', 1.3 * look, -0.36, 0.11, 0.12);
    oval(c, '#2a1520', 1.4 * look, -0.05, 0.16, 0.09);
  }
  if (p.face > 0.05) {
    c.globalCompositeOperation = 'destination-out';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(0.1 * s, 0.05);
      c.lineTo(0.48 * s, 0.05 + 0.22 * p.face);
      c.lineTo(0.34 * s, 0.02);
      c.fill();
    }
    c.beginPath();
    for (let i = 0; i <= 8; i++) c.lineTo(-0.5 + i / 8, -0.16 - 0.1 * (i % 2) * p.face);
    for (let i = 8; i >= 0; i--) c.lineTo(-0.5 + i / 8, -0.18 - (0.2 - 0.1 * (i % 2)) * p.face);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  c.restore();
}

function topper(c, p, ink) {
  c.save();
  c.translate(p.hx, Math.max(2.12 + p.up + p.hy, 0.08));
  c.rotate(p.hs - p.roll);
  c.fillStyle = ink ?? '#1f1930';
  c.fillRect(-0.6, 0, 1.2, 0.09);
  c.fillRect(-0.4, 0.05, 0.8, 0.58);
  if (!ink) {
    c.fillStyle = '#0e7390';
    c.fillRect(-0.4, 0.09, 0.8, 0.15);
    c.fillStyle = '#ffc04a';
    c.fillRect(-0.09, 0.08, 0.18, 0.17);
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

  return (c, { t, width, dx }) => {
    whistle(stroke, cue);
    const q = t % cycle,
      hold = (a, b) => smooth(a, a + 0.5, q) * (1 - smooth(b - 0.5, b, q));
    const wag = 0.3 * sin(9 * t);
    const lift = hold(11, 15.4),
      big = hold(16, 20.6),
      gone = smooth(17.6, 18, q) * (1 - smooth(23.4, 24.4, q));
    const me = {
      up: -2.1 * Math.max(gone, 1 - smooth(0.3, 1.2, q)) + 0.8 * hold(21.4, 23.6),
      left: 0.1 + 2.5 * hold(12, 15),
      right: 0.1 + (2.3 + wag) * Math.max(hold(1.8, 5), hold(12, 15)),
      roll: 0.05 * sin(t) + 0.05 * cue.listen,
      turn: Math.max(hold(7.6, 10), hold(16.6, 18)),
      lids: q % 3.1 < 0.12 ? 0.1 : 1,
      claws: 0,
      face: 0,
      hx: 0.6 * lift * sin(2 * t),
      hy: lift * (0.6 + 0.1 * sin(5 * t)),
      hs: 0,
    };
    const it = { ...me };
    const own = hold(4.4, 7.8);
    it.right = mix(it.right, 2.3 + wag, own);
    it.left = mix(it.left, 2.3 - wag, own);
    it.roll += 0.2 * own * sin(4.5 * t);
    if (gone > 0) {
      it.up = me.up * (1 - smooth(17.6, 17.8, q)) - 2.6 * hold(22.2, 25);
      it.left = it.right = 1.3 * hold(20.6, 22) + 0.1;
    }
    // It takes a flower out of its hat.
    const spring = hold(26, 39),
      grown = smooth(27, 30, q) * spring,
      petals = smooth(30, 31, q),
      flown = q - 32.4;
    it.hx += 1.15 * spring;
    it.hy -= 0.55 * spring;
    it.hs = PI * spring;
    it.right = mix(it.right, 1.9, spring);
    if (flown > 0) me.left = me.right = mix(me.left, 2.5 + wag, hold(32.4, 38.5));
    it.left = mix(it.left, 2.3 + 0.2 * sin(5 * t), big);
    it.right = mix(it.right, 2.3 - 0.2 * sin(5 * t), big);
    it.claws = big;
    it.face = Math.max(big, 0.8 * lift);
    const grow = 1.3 * (1 + 0.28 * big);

    const middle = Math.max(dx, -width / 2 + 420);
    c.save();
    c.translate(middle + 60, 0);
    c.drawImage(land, -1300, -500);
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, 1100, 760);
    ink.setTransform(size * grow, 0, -0.1 * size * grow * big, -size * grow, 550, 740);
    ink.save();
    ink.translate(0, it.up);
    critter(ink, it, '#4a55ae');
    ink.restore();
    topper(ink, it, '#4a55ae');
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
      for (let i = 0; i < 12; i++) {
        const a = (TAU * i) / 12,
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
    topper(c, me);
    c.restore();
    c.strokeStyle = '#f3e6f0';
    c.lineWidth = 18;
    c.beginPath();
    c.ellipse(0, 6, 140, 26, 0, 0, PI);
    c.stroke();
    c.restore();
  };
}
