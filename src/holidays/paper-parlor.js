import { TAU } from '../random.js';

const { sin, cos, sqrt } = Math;

// The living room around the snow globe, on a sheet of 2400 by 1000. The
// table begins at 759.
export function paperParlor(c, rng) {
  const box = (ink, x, y, w, h) => {
    c.fillStyle = ink;
    c.fillRect(x, y, w, h);
  };
  const disk = (ink, x, y, r) => {
    c.fillStyle = ink;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  };
  const glow = (x, y, r, ink) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, ink);
    g.addColorStop(1, ink.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  c.globalAlpha = 1;
  box('#1d3a30', 0, 0, 2400, 1000);
  for (let x = 0; x < 2400; x += 60) box('#234437', x, 0, 22, 759);
  box('#bfa27c', 0, 690, 2400, 70);
  box('#a3865f', 0, 690, 2400, 8);

  // The fireplace.
  box('#7a4634', 330, 330, 440, 430);
  for (let row = 0; row < 22; row++)
    for (let k = 0; k < 6; k++) {
      const x = 330 + k * 76 - (row % 2 ? 38 : 0);
      const from = Math.max(330, x),
        to = Math.min(770, x + 72);
      if (to > from)
        box(['#8c5540', '#7f4a38', '#955f47'][Math.floor(3 * rng())], from, 332 + 20 * row, to - from, 16);
    }
  box('#231019', 420, 520, 260, 240);
  for (const [tall, wide, ink] of [
    [170, 105, '#f0641c'],
    [128, 76, '#ffab36'],
    [78, 44, '#fff0b8'],
  ])
    for (const [dx, s] of [
      [-52, 0.8],
      [50, 0.72],
      [0, 1],
    ]) {
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(550 + dx - 0.5 * wide * s, 750);
      c.quadraticCurveTo(550 + dx - 0.6 * wide * s, 750 - 0.45 * tall * s, 550 + dx + 6, 750 - tall * s);
      c.quadraticCurveTo(550 + dx + 0.7 * wide * s, 750 - 0.4 * tall * s, 550 + dx + 0.5 * wide * s, 750);
      c.fill();
    }
  glow(550, 660, 420, '#ff8a3460');
  box('#5b2f1e', 300, 468, 500, 26);
  for (let i = 0; i <= 50; i++) {
    const x = 312 + 9.5 * i,
      y = 492 + 22 * Math.abs(sin((i * Math.PI) / 16.6));
    disk(i % 2 ? '#2f7d5c' : '#1d5b45', x, y, 13);
    if (i % 5 === 2) disk(['#ffd37a', '#ff6a4a'][(i / 5) & 1], x, y, 5);
  }
  for (const x of [350, 385, 715, 750]) {
    box('#f4e4c8', x - 8, 420, 16, 48);
    glow(x, 408, 60, '#ffb45a90');
    disk('#fff0b8', x, 410, 6);
  }
  for (let i = 0; i < 40; i++)
    disk(i % 2 ? '#2f7d5c' : '#1d5b45', 550 + 62 * cos(i * 0.157), 385 + 62 * sin(i * 0.157), 17);
  disk('#c3172f', 550, 447, 14);

  // The window, and the winter it keeps out.
  box('#0f2354', 1480, 170, 300, 460);
  for (let i = 0; i < 70; i++) disk('#dfeaffb0', 1482 + 296 * rng(), 172 + 456 * rng(), 1.5 + 2 * rng());
  for (const x of [1470, 1625, 1770]) box('#bfa27c', x, 160, x === 1625 ? 10 : 20, 480);
  for (const y of [160, 395, 620]) box('#bfa27c', 1470, y, 320, y === 395 ? 10 : 20);
  for (const s of [0, 1])
    for (let k = 0; k < 5; k++) box(k % 2 ? '#8d1426' : '#a81a30', (s ? 1790 : 1370) + 20 * k, 130, 20, 560);
  box('#e9b04e', 1350, 122, 560, 10);

  // The tree.
  for (let k = 0; k < 6; k++) {
    const y = 250 + 78 * k,
      w = 52 + 27 * k;
    c.fillStyle = k % 2 ? '#1d5b45' : '#24694f';
    c.beginPath();
    c.moveTo(2020, y - 62);
    c.lineTo(2020 + w, y + 82);
    c.lineTo(2020 - w, y + 82);
    c.fill();
  }
  for (let i = 0; i < 110; i++) {
    const u = sqrt((i + 0.5) / 110),
      x = 2020 + (rng() * 2 - 1) * 168 * u,
      y = 210 + 510 * u;
    const ink = ['#ffd37a', '#ff6a4a', '#7fe0c0'][i % 3];
    glow(x, y, 16, ink + '80');
    disk(ink, x, y, i % 4 ? 4 : 8);
  }
  glow(2020, 188, 80, '#ffe29aa0');
  disk('#ffe9ae', 2020, 188, 15);

  for (let k = 0; k < 6; k++) box(['#6e3318', '#7b3d1f', '#633017'][k % 3], 0, 759 + 41 * k, 2400, 41);
  box('#a3563040', 0, 759, 2400, 5);
}
