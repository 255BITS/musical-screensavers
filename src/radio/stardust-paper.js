// The night as a cat in ink: it bends over a dish and laps the galaxy out of it.
import { clamp, mix, smooth, TAU } from '../random.js';

const { abs, cos, exp, max, sin } = Math;
const ivory = '#ffe8be';
const frac = (x) => x - Math.floor(x);
const gold = ['#ffc83c', '#a8ea48', '#86dcff'];
const cycle = 34;

export function stardust({ stroke: touch, c, t, m, b, d, rect, spot, colors, design, punch }) {
  const s = t % cycle;
  // Drunk by two thirds of the way; then the cat looks up while it fills again.
  const drink = smooth(3, 5, s) * smooth(22, 20, s),
    milk = max(smooth(20, 6, s), smooth(23, 32, s)),
    full = smooth(8, 20, s) * smooth(34, 28, s);
  const lap = drink * max(0, sin(4.4 * t)) ** 2,
    y0 = mix(-190, -62, drink) + 9 * lap,
    nod = 0.05 * sin(0.7 * t) * (1 - drink);
  const night = '#0d1030',
    rim = colors[2];
  c.save();
  c.translate(0, 8);
  c.lineCap = c.lineJoin = 'round';
  // The tail, then the back.
  c.lineWidth = 44;
  c.strokeStyle = rim;
  const tail = () => {
    c.beginPath();
    c.moveTo(190, -20);
    c.bezierCurveTo(420, -40, 330 + 30 * sin(t), -260, 440 + 40 * sin(0.8 * t), -390);
    c.stroke();
  };
  tail();
  c.lineWidth = 36;
  c.strokeStyle = night;
  tail();
  const body = () => {
    c.beginPath();
    c.moveTo(-250, 150);
    c.bezierCurveTo(-330, -60, -210, y0 - 120, 0, y0 - 130);
    c.bezierCurveTo(210, y0 - 120, 330, -60, 250, 150);
    c.closePath();
  };
  const head = () => {
    c.beginPath();
    c.moveTo(-190, -30);
    c.quadraticCurveTo(-205, -150, -178, -262);
    c.quadraticCurveTo(-110, -215, -72, -150);
    c.quadraticCurveTo(0, -172, 72, -150);
    c.quadraticCurveTo(110, -215, 178, -262);
    c.quadraticCurveTo(205, -150, 190, -30);
    c.bezierCurveTo(180, 70, 80, 112, 0, 112);
    c.bezierCurveTo(-80, 112, -180, 70, -190, -30);
    c.closePath();
  };
  // Stars show through its coat.
  const starry = (path, seed) => {
    path();
    c.fillStyle = night;
    c.strokeStyle = rim;
    c.lineWidth = 5;
    c.fill();
    c.stroke();
    c.save();
    c.clip();
    for (let i = 0; i < 90; i++) {
      const size = 2 + 4 * frac(i * 0.731 + seed) ** 3 + 2 * m[i % 12];
      rect(
        560 * (frac(i * 0.6181 + seed) - 0.5),
        560 * (frac(i * 0.7549) - 0.55),
        size,
        size,
        i % 3 ? ivory : rim,
      );
    }
    c.restore();
  };
  starry(body, 0.3);
  c.save();
  c.globalAlpha = full;
  spot(0, 60, 130, colors[1] + 'cc');
  c.restore();
  c.save();
  c.translate(0, y0);
  c.rotate(nod);
  starry(head, 0.1);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.fillStyle = colors[1];
    c.globalAlpha = 0.6;
    c.beginPath();
    c.moveTo(168, -226);
    c.quadraticCurveTo(122, -190, 98, -146);
    c.quadraticCurveTo(140, -120, 172, -92);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
    // An almond, a slit, a spark.
    const open = (t + 1) % 5.3 < 0.16 ? 0.08 : mix(1, 0.72, drink);
    c.translate(84, -28);
    c.scale(1, open);
    c.fillStyle = gold[abs(Math.floor(1.5 + 1.4 * design[3])) % 3];
    c.beginPath();
    c.moveTo(-46, 12);
    c.quadraticCurveTo(-4, -56, 48, -16);
    c.quadraticCurveTo(26, 40, -46, 12);
    c.fill();
    c.fillStyle = '#06060f';
    c.beginPath();
    c.ellipse(2, -8, 10 + 9 * clamp(punch[0]), 27, 0, 0, TAU);
    c.fill();
    rect(-6, -22, 9, 9, '#ffffff');
    c.restore();
    c.strokeStyle = ivory;
    c.lineWidth = 2.5;
    for (let i = -1; i < 2; i++) {
      c.beginPath();
      c.moveTo(side * 66, 52 + 10 * i);
      c.quadraticCurveTo(side * 180, 34 + 26 * i, side * 290, 62 + 40 * i);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, 62);
    c.quadraticCurveTo(side * 6, 84, side * 34, 78);
    c.stroke();
  }
  c.fillStyle = '#ff8296';
  c.beginPath();
  c.moveTo(-19, 38);
  c.quadraticCurveTo(0, 30, 19, 38);
  c.quadraticCurveTo(8, 58, 0, 62);
  c.quadraticCurveTo(-8, 58, -19, 38);
  c.fill();
  if (lap > 0.05) {
    c.beginPath();
    c.ellipse(0, 78 + 34 * lap, 17, 36 * lap, 0, 0, TAU);
    c.fill();
  }
  c.restore();
  // The dish stands before it.
  c.translate(0, 205);
  c.fillStyle = '#e9ecf6';
  c.beginPath();
  c.moveTo(470, 0);
  c.bezierCurveTo(420, 110, 260, 190, 150, 196);
  c.lineTo(-150, 196);
  c.bezierCurveTo(-260, 190, -420, 110, -470, 0);
  c.fill();
  c.beginPath();
  c.ellipse(0, 0, 470, 112, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#0a1030';
  c.beginPath();
  c.ellipse(0, 6, 436, 96, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#2b55c4';
  for (let i = -2; i < 3; i++) {
    const x = 150 * i,
      y = 150 - 0.00018 * x * x;
    c.beginPath();
    c.ellipse(x, y, 26, 11, 0, 0, TAU);
    c.moveTo(x - 20, y);
    c.lineTo(x - 42, y - 12);
    c.lineTo(x - 42, y + 12);
    c.fill();
  }
  // Milk: an arm of stars for each third of them. The rim is drunk first.
  c.globalCompositeOperation = 'lighter';
  spot(0, 0, 150 * milk, colors[2] + '66');
  const arms = 3;
  for (let i = 0; i < 4200; i++) {
    const f = frac(i * 0.4787);
    if (f > milk) continue;
    const j = i & 511,
      seat = (i % arms) / arms,
      r = 420 * f * (1 - 0.05 * touch.part(0, f, seat)),
      q = TAU * seat + 0.011 * r + 0.16 * t + 0.09 * touch.part(1, f, seat) + 0.25 * (frac(i * 0.7549) - 0.5);
    const size = 2 + 1.4 * abs(b[j][0]) + 1.5 * m[i % 12],
      ring = 7 * lap * exp(-6 * f);
    rect(
      r * cos(q) + 12 * b[j][2],
      4 + 0.22 * r * sin(q) + 4 * d[j][1] - ring,
      size,
      size,
      colors[i % 3] + 'c8',
    );
  }
  spot(0, 0, 74 * milk, ivory);
  c.restore();
}
