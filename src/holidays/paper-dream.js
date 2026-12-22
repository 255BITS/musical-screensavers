import { clamp, mix, smooth, TAU } from '../random.js';

const { sin, cos, max } = Math;
const deep = '#0b3a52';

// The dream of the paper cat: water fills the room, the fire swims round it as
// a fish, and one enormous eye looks in at the window.
export function paperDream() {
  let from = 0,
    wake = 0;
  // Out of the hearth, round the room, then to the sleeping nose and home.
  function place(t) {
    const u = t - from,
      left = wake - t;
    const a = 0.62 * u + 1.2;
    const ring = [-10 + 610 * sin(a), -105 + 165 * cos(a)];
    const home = [-162, 10],
      nose = [-330, 70];
    const out = smooth(0, 2.6, u),
      near = smooth(4.4, 1.7, left),
      back = smooth(0.3, -0.45, left);
    return [0, 1].map((i) => mix(mix(mix(home[i], ring[i], out), nose[i], near), home[i], back));
  }
  const size = (t) =>
    mix(0.2, 1, smooth(from, from + 2.8, t)) *
    mix(1, 0.5, smooth(wake - 4.6, wake - 2, t)) *
    mix(1, 0.3, smooth(wake - 0.2, wake + 0.45, t));

  function eye(d, t) {
    const { c, oval, path } = d;
    const opens = from + max(5, 0.42 * (wake - from));
    const come = smooth(opens, opens + 1.4, t) * smooth(1.2, 2.2, wake - t);
    if (come <= 0) return;
    const open = smooth(opens + 1.2, opens + 2.2, t) * smooth(1.9, 2.8, wake - t);
    const [x, y] = place(t);
    c.save();
    c.beginPath();
    for (const [a, b] of [
      [-868, -440],
      [-690, -440],
      [-868, -193],
      [-690, -193],
    ])
      c.rect(a, b, a < -800 ? 158 : 168, b < -300 ? 228 : 219);
    c.clip();
    c.translate(-695, -205 + 520 * (1 - come));
    path('#c8672b', 'M-190-250H190V270H-190Z');
    for (let i = 0; i < 5; i++)
      path('#7c3120', `M${-150 + 75 * i}-250Q${-130 + 65 * i}-190 ${-110 + 55 * i}-150L${-165 + 75 * i}-250`);
    c.beginPath();
    c.moveTo(-170, 20);
    c.quadraticCurveTo(0, 20 - 260 * open, 170, -10);
    c.quadraticCurveTo(0, 20 + 210 * max(0.12, open), -170, 20);
    c.lineWidth = 16;
    c.strokeStyle = '#2b1220';
    c.stroke();
    c.clip();
    oval(0, 0, 190, 190, '#d3b63c');
    const gx = 26 * clamp((x + 695) / 500, -1, 1),
      gy = 26 * clamp((y + 205) / 300, -1, 1);
    oval(gx, gy, 118, 118, '#7fc06a');
    oval(gx, gy, 27, 96, '#10131c');
    oval(gx - 40, gy - 45, 17, 22, '#eefbff');
    c.restore();
  }

  function fish(d, t) {
    const { c, path, oval, spot } = d;
    const [x, y] = place(t),
      [nx, ny] = place(t + 0.12);
    const way = nx >= x ? 1 : -1;
    const wave = sin(6.5 * t);
    c.save();
    c.translate(x, y);
    spot(0, 0, 430 * size(t), '#ff8a2c70');
    c.scale(way * size(t), size(t));
    c.rotate(clamp(Math.atan2(ny - y, Math.abs(nx - x) + 1), -0.6, 0.6));
    for (const s of [-1, 1])
      path(
        s < 0 ? '#e8431c' : '#ff7a24',
        `M-108 0C-170 ${s * 20 + 14 * wave} -190 ${s * 120 + 20 * wave} -262 ${s * 142 - 16 * wave}Q-226 ${s * 60} -232 ${10 * wave}Q-170 ${8 * wave} -108 0`,
      );
    path('#f45a1e', `M52-66Q${8 + 5 * wave}-132 -62-108Q-40-80 -60-46Z`);
    path('#ff8a2c', 'M136 0C112-54 44-86-22-62C-70-46-96-14-120 0C-96 16-66 48-20 58C48 78 112 48 136 0Z');
    path('#ffc04a', 'M130 8C104 50 48 70-20 54C-62 44-84 22-108 6C-40 34 70 36 130 8Z');
    c.globalAlpha = 0.75;
    for (let i = 0; i < 6; i++)
      for (let j = -2; j <= 2; j++) {
        const u = -78 + 24 * i,
          v = 19 * j + (i % 2 ? 9 : 0);
        if (Math.abs(v) > 50 - Math.abs(u - 14) * 0.42) continue;
        c.beginPath();
        c.arc(u, v, 12, 1.7, 4.6);
        c.lineWidth = 3;
        c.strokeStyle = '#ffe58c';
        c.stroke();
      }
    c.globalAlpha = 1;
    path('#e8431c', `M36 30Q${10 - 8 * wave} 78 -34 ${76 + 9 * wave}Q-8 48 8 28Z`);
    oval(92, -14, 12, 12, '#fff0b0');
    oval(94, -14, 7, 8, '#2a1016');
    oval(96, -17, 2.4, 2.4, '#ffffff');
    c.restore();
  }

  return {
    begin(start, wakes) {
      from = start;
      wake = wakes;
    },
    // How much of the fire is still in the hearth.
    fire: (t) =>
      wake - from < 9.5 || t < from ? 1 : max(1 - smooth(0, 2, t - from), smooth(0.2, 0.9, t - wake)),
    paint(d, t) {
      if (wake - from < 9.5 || t < from || t > wake + 1.5) return;
      const { c } = d;
      const top = mix(mix(560, -620, smooth(1.2, 4.6, t - from)), 560, smooth(-0.2, 1.2, t - wake));
      c.save();
      c.beginPath();
      c.moveTo(-1400, 620);
      for (let x = -1400; x <= 1400; x += 70) c.lineTo(x, top + 9 * sin(0.012 * x + 2 * t));
      c.lineTo(1400, 620);
      c.closePath();
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = '#b4b2e2';
      c.fill();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.17;
      c.fillStyle = deep;
      c.fill();
      c.globalAlpha = 0.8;
      c.lineWidth = 5;
      c.strokeStyle = '#8fe6ee';
      c.stroke();
      c.globalAlpha = 0.55;
      c.lineWidth = 3;
      for (let i = 0; i < 26; i++) {
        const u = (t * 0.13 + i * 0.618) % 1,
          x = (i % 2 ? -190 : -721) + 60 * u * sin(3 * u + i),
          y = 190 - 720 * u;
        if (y < top + 14) continue;
        c.beginPath();
        c.arc(x, y, 5 + 9 * ((i * 0.37) % 1), 0, TAU);
        c.stroke();
      }
      c.restore();
      eye(d, t);
      if (t < wake + 0.45) fish(d, t);
    },
  };
}
