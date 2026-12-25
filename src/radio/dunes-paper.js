import { smooth, TAU } from '../random.js';

const { sin, cos, abs, PI } = Math;

// One camel as a flat shape, 100 high, with its feet at 0. `rear` stands it on
// its hind legs.
function silhouette(c, step, rear, rider) {
  const leg = (x, turn, bend) => {
    c.save();
    c.translate(x, -58);
    c.rotate(turn);
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 30);
    c.stroke();
    c.lineWidth = 5.5;
    c.translate(0, 29);
    c.rotate(bend);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, 28);
    c.lineTo(5, 28);
    c.stroke();
    c.restore();
  };
  c.lineCap = c.lineJoin = 'round';
  for (const side of [0, PI])
    leg(-25, -0.36 * sin(step + side) * (1 - 0.6 * rear), -0.3 * Math.max(0, cos(step + side)));
  c.save();
  c.translate(-25, -58);
  c.rotate(-1.02 * rear);
  c.translate(25, 58);
  for (const side of [0.5, PI + 0.5]) {
    const swing = -0.36 * sin(step + side) * (1 - rear) - rear * (0.95 + 0.5 * sin(2 * step + side));
    leg(23, swing, 0.35 * Math.max(0, cos(step + side)) + 0.6 * rear);
  }
  c.beginPath();
  c.ellipse(0, -63, 36, 15, -0.04, 0, TAU);
  c.fill();
  c.beginPath();
  c.ellipse(-2, -78, 18, 17, 0, 0, TAU);
  c.fill();
  c.save();
  c.translate(30, -60);
  c.rotate(0.75 * rear);
  c.lineWidth = 9;
  c.beginPath();
  c.moveTo(-3, 0);
  c.bezierCurveTo(18, 12, 26, -4, 29, -32);
  c.stroke();
  c.beginPath();
  c.ellipse(37, -35, 12, 5, 0.2, 0, TAU);
  c.fill();
  c.restore();
  if (rider) {
    c.save();
    c.translate(-4, -84);
    c.rotate(0.85 * rear);
    c.beginPath();
    c.moveTo(-12, 0);
    c.quadraticCurveTo(-8, -32, 0, -38);
    c.quadraticCurveTo(9, -30, 11, 0);
    c.fill();
    c.beginPath();
    c.ellipse(1, -43, 7, 7, 0, 0, TAU);
    c.fill();
    // A lance, and what is left of its pennant.
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(18, 6);
    c.lineTo(-4, -84);
    c.stroke();
    c.beginPath();
    c.moveTo(-1.5, -74);
    c.lineTo(-27, -66);
    c.lineTo(-7, -65);
    c.lineTo(-22, -56);
    c.lineTo(1, -63);
    c.fill();
    c.restore();
  } else {
    // A rolled tent and its poles.
    c.beginPath();
    c.ellipse(-3, -95, 19, 8, 0, 0, TAU);
    c.fill();
    c.lineWidth = 1.8;
    for (const y of [-91, -97, -102]) {
      c.beginPath();
      c.moveTo(-44, y + 9);
      c.lineTo(28, y - 7);
      c.stroke();
    }
  }
  // Hair under the neck and the belly.
  c.lineWidth = 1.6;
  c.beginPath();
  for (let x = -30; x < 48; x += 3.5) {
    const y = -50 - 6 * sin(0.08 * (x + 30));
    c.moveTo(x, y);
    c.lineTo(x - 2, y + 8 + 4 * sin(5 * x));
  }
  c.stroke();
  c.restore();
}

// The same from straight above.
function above(c, coat, cloth, rider) {
  const oval = (x, y, a, b, ink) => {
    c.fillStyle = ink;
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, TAU);
    c.fill();
  };
  oval(0, 0, 36, 13, coat);
  oval(43, 0, 17, 5, coat);
  oval(66, 0, 12, 5, coat);
  oval(-3, 0, 19, 15, cloth);
  if (rider) oval(-3, 0, 8, 8, '#15121a');
}

// The caravan. After a while one sees it from above, and there the shadows get
// up, dance, and fly away under the shadows of balloons. The camels walk on.
// Returns how far we are above.
export function train(c, { w, h, t, clock, side, night, dusk, punch }) {
  const age = (clock % 46) - 8,
    over = smooth(0, 3, age) * (1 - smooth(27, 30, age));
  const sand = night ? '#6c8fc2' : dusk ? '#ee7c33' : '#f6b355',
    shade = night ? '#1d2558' : dusk ? '#5d1c4c' : '#7c3148',
    coat = night ? '#17141f' : '#2c1712';
  const cloths = ['#5a1a1a', '#6b4424', '#1f3a42'];
  const foot = 150 + 95 * over;
  c.fillStyle = sand;
  c.beginPath();
  c.moveTo(-1.6 * w, 1.6 * h);
  for (let x = -1.6 * w; x <= 1.6 * w; x += 30)
    c.lineTo(x, foot - 42 - (h + 260) * over + 7 * sin(0.006 * x + 1));
  c.lineTo(1.6 * w, 1.6 * h);
  c.fill();
  // Ripples in it.
  c.strokeStyle = shade + '30';
  c.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const y = foot + 330 - 38 * i;
    if (y < foot - 25 - (h + 250) * over) break;
    c.beginPath();
    for (let x = -1.5 * w; x <= 1.5 * w; x += 40) c.lineTo(x, y + 9 * sin(0.013 * x + 1.7 * i) + 0.03 * x);
    c.stroke();
  }
  const row = 11,
    gap = 165;
  const tempo = 2.7 * t;
  for (let i = 0; i < row; i++) {
    const far = i * gap + 34 * t,
      x = -side * ((((far % (row * gap)) + row * gap) % (row * gap)) - (row * gap) / 2);
    const small = i === 3 || i === 8,
      size = small ? 0.7 : 1,
      rider = !small && i % 3 !== 2;
    const now = age - 0.1 * (i % 7),
      alive = smooth(4, 5.2, now) * (1 - smooth(24, 25.2, now)),
      fly = smooth(13, 17, now) * (1 - smooth(21, 24, now)),
      dance = alive * (1 - fly),
      // By the ground covered, so that a planted foot stays where it is.
      step = far / (13 * size) + 2.1 * i;
    // Its shadow lies toward us, and stands upright once we are above.
    c.save();
    c.translate(x, foot);
    const up = 2 * over - 1;
    c.translate(
      22 * sin(0.4 * t + 2 * i) * fly,
      -(abs(sin(tempo)) * (small ? 55 : 14 + 10 * punch[0]) * dance + (150 + 45 * sin(2.4 * i)) * fly),
    );
    c.rotate(0.13 * sin(tempo) * dance + 0.17 * sin(0.9 * t + 1.9 * i) * fly);
    const down = smooth(11, 13.4, now),
      off = smooth(21, 24, now);
    if (now > 11 && off < 1) {
      const y = -290 - 420 * (1 - down) - 460 * off * off;
      c.strokeStyle = shade;
      c.lineWidth = 3;
      c.beginPath();
      for (const k of [-1, 1]) {
        c.moveTo(9 * k, y + 52);
        c.lineTo(18 * k, y + 215);
      }
      c.stroke();
      for (let k = 0; k < 4; k++) {
        c.fillStyle = k % 2 ? cloths[i % 3] + '90' : shade;
        c.beginPath();
        c.ellipse(0, y, 47 - 13 * k, 56, 0, 0, TAU);
        c.fill();
      }
    }
    const flip = cos(
      PI * (i % 2) * (smooth(5.4, 6.4, now) + smooth(21.4, 22.6, now)) + TAU * smooth(8.6, 10, now),
    );
    c.scale(-side * size * flip, size * (abs(up) < 0.05 ? 0.05 : up) * 1.15);
    c.fillStyle = c.strokeStyle = shade;
    silhouette(c, step + (tempo - step) * alive, alive * (1 - 0.75 * fly), rider);
    c.restore();
    c.save();
    c.translate(x, foot);
    c.scale(-side * size, size);
    if (over < 0.99) {
      c.save();
      c.scale(1, 1 - over);
      c.fillStyle = c.strokeStyle = coat;
      silhouette(c, step, 0, rider);
      c.fillStyle = cloths[i % 3];
      c.beginPath();
      c.ellipse(-3, -72, 20, 15, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    if (over > 0.01) {
      c.scale(1, over);
      above(c, coat, cloths[i % 3], rider);
    }
    c.restore();
  }
  return over;
}
