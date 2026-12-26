import { TAU, clamp, mix, random, smooth } from '../random.js';
import { voyage, jet } from './encounters.js';
import { Voyage, ballast, coil, middle, radiusAt } from './chamber-tale.js';
import { rooms, last, lookout, paint } from './chamber-rooms.js';

const { sin, cos, PI, abs, min, max } = Math;
const height = 5.75;
const all = [...rooms, last];
const place = (a, r) => {
  const R = radiusAt(a) * (1 + r * coil.wide);
  return [R * cos(a + coil.mouth), R * sin(a + coil.mouth)];
};
const wall = (n, r) => middle(n - 0.4 - 0.2 * r * r);

// The same way into the shell in flat color, for screens without accelerated
// WebGL.
export function nautilus({
  c,
  t,
  clock,
  w,
  h,
  design,
  tideIn,
  a,
  b,
  d,
  v,
  punch,
  meter,
  cache,
  rect,
  oval,
  gradient,
}) {
  if (!cache.tale) {
    cache.tale = new Voyage(false);
    const rng = random(Math.floor(1e6 * abs(design[4] + 3 * design[9] + 7 * design[6])));
    cache.order = all.map((_, i) => [i === 12 ? 2 : rng(), i]).sort((p, q) => p[0] - q[0]);
    cache.maps = [];
    cache.from = clock;
    cache.steps = cache.bed = 0;
  }
  const { tale, maps, order } = cache;
  const goal = (clock - cache.from) * 30;
  if (goal > cache.steps + 6) cache.steps = Math.floor(goal) - 6;
  while (cache.steps < goal) {
    const hit = punch[0] + punch[3];
    tale.step(1 / 30, hit - cache.bed > 0.16, cache.steps > 0 && cache.steps % 3600 === 0, meter.activity);
    cache.bed += (hit - cache.bed) * 0.2;
    cache.steps++;
  }
  const [lit, open, near, room, out, boat] = tale.read(1 - clamp(cache.steps - goal));
  // A room is painted when it is first needed, one to a frame.
  if (maps.length < all.length) {
    const it = all[order[maps.length][1]];
    maps.push([paint(it, 'set', 5, 420), paint(it, 'guest', 7, 420)]);
  }
  const k = h / 3.46;
  const path = voyage(design);
  const { glide, tilt, lift, breath } = jet(path, t, tideIn);
  const { waterline, heave } = ballast(t);
  const facing = path.facing;
  const shape = (points, color) => {
    c.beginPath();
    for (const p of points) c.lineTo(p[0], p[1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };

  // The lines of an animal move with the ground it is drawn on.
  const line = (draw, color) => {
    c.beginPath();
    draw();
    c.strokeStyle = color;
    c.stroke();
  };

  function sea() {
    rect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h, gradient(0, -h, 0, h, '#1a7f95', '#0d3f6d', '#1b1550'));
    for (let i = 0; i < 9; i++) {
      const x = w * (0.55 + 0.5 * a[i][0]) - 0.1 * i * w,
        wide = 26 + 30 * abs(b[i][2]);
      shape(
        [
          [x, -1.2 * h],
          [x + wide, -1.2 * h],
          [x - 0.9 * h + 3 * wide, 1.1 * h],
          [x - 0.9 * h, 1.1 * h],
        ],
        '#7fe3ea12',
      );
    }
    for (let i = 0; i < 70; i++) {
      const k_ = (i * 0.618 + 0.02 * t) % 1;
      oval(
        1.3 * w * a[i % 40][3] + 90 * sin(i * 2.4),
        h * (1.1 - 2.2 * k_),
        2 + 2 * (i % 3),
        2 + 2 * (i % 3),
        '#a9f3f555',
      );
    }
    for (let i = 0; i < 22; i++) {
      const s = i % 2 ? 1 : -1,
        x = s * w * (0.98 - 0.36 * ((i * 0.618) % 1)),
        long = h * (0.3 + 0.45 * ((i * 0.37) % 1));
      c.beginPath();
      c.moveTo(x - 11, 1.1 * h);
      const lean = 42 * sin(0.7 * t + i) + 22 * d[i][2];
      c.quadraticCurveTo(x - 22, 1.1 * h - 0.6 * long, x + lean, 1.05 * h - long);
      c.quadraticCurveTo(x + 24, 1.1 * h - 0.5 * long, x + 13, 1.1 * h);
      c.fillStyle = i % 3 ? '#0a2b4d' : '#113c5c';
      c.fill();
    }
  }

  // Everything below is in the units of the shell, y up.
  function animal({ at, turn, size }, house, visit) {
    c.save();
    c.translate(at[0] * k, -at[1] * k);
    c.rotate(-turn);
    c.scale(facing * size * k, -size * k);
    const brass = house.boat > 0.5;
    if (visit < 0.95) (brass ? stern : head)();
    // Every turn lies on the one outside it.
    for (let q = 0; q < 4; q++) {
      const from = -TAU * q;
      const rim = Array.from({ length: 73 }, (_, i) => place(from - (TAU * i) / 72, 1));
      if (q === 0) for (let i = 0; i < 9; i++) rim.push(place(-0.4 * (1 - i / 8) ** 2, -1 + (2 * i) / 8));
      shape(rim, brass ? '#b98232' : house.lit > 2 ? '#ffe2a6' : '#fff0dc');
      for (let i = 0; i < 27; i++) {
        const s = from - 0.08 - i * 0.233,
          wide = 0.05 + 0.03 * sin(i * 2.4);
        if (brass) {
          c.lineWidth = 0.025 * radiusAt(s);
          line(() => {
            c.moveTo(...place(s, 1));
            c.lineTo(...place(s, -0.4));
          }, '#5d3a14');
          for (let j = 0; j < 6; j++)
            oval(...place(s - 0.03, 0.9 - 0.24 * j), 0.018 * radiusAt(s), 0.018 * radiusAt(s), '#ffe2a0');
        } else
          shape(
            [
              place(s + wide, 1),
              place(s + 0.7 * wide, 0.5),
              place(s - 0.05, 0.1),
              place(s - 0.1, -0.2),
              place(s - 0.12, 0.2),
              place(s - wide, 0.6),
              place(s - wide, 1),
            ],
            '#c8391c',
          );
      }
      const turnOf = (r, wide, color) => {
        for (let j = 0; j < 12; j++) {
          c.lineWidth = wide * radiusAt(from - j * 0.52);
          line(() => {
            for (let i = 0; i <= 6; i++) c.lineTo(...place(from - (j + i / 6) * 0.5236, r));
          }, color);
        }
      };
      turnOf(0.94, 0.09, '#3a0f2433');
      if (q) turnOf(1.02, 0.045, '#4a1c2a99');
    }
    if (brass)
      for (let n = 0; n < 14; n++) {
        const p = place(middle(n), 0.1),
          r = 0.2 * radiusAt(middle(n));
        oval(...p, 1.3 * r, 1.3 * r, '#ffd98a');
        oval(...p, r, r, '#ffb648');
        rect(p[0] - r, p[1] - 0.06 * r, 2 * r, 0.12 * r, '#5d3a14');
      }
    for (let n = 0; n < 18; n++) if (n + 0.7 < house.open) cell(n, house, visit, size, turn);
    c.restore();
  }

  function cell(n, house, visit, size, turn) {
    const maps_ = maps[n % 13];
    if (!maps_ || (visit === 1 && abs(n - room) > 9)) return;
    const mid = place(middle(n), 0),
      R = radiusAt(middle(n));
    if (R * size * k < 9) return;
    c.save();
    const edge = [];
    for (let i = 0; i <= 8; i++) edge.push(place(wall(n, i / 4 - 1) - 0.0, i / 4 - 1));
    for (let i = 1; i < 8; i++) edge.push(place(mix(wall(n, 1), wall(n + 1, 1), i / 8), 1));
    for (let i = 8; i >= 0; i--) edge.push(place(wall(n + 1, i / 4 - 1), i / 4 - 1));
    for (let i = 1; i < 8; i++) edge.push(place(mix(wall(n + 1, -1), wall(n, -1), i / 8), -1));
    shape(edge, '#4a2c22');
    c.save();
    c.clip();
    c.translate(...mid);
    c.save();
    c.rotate(middle(n) + coil.mouth + PI / 2);
    c.scale(R * 0.00158, -R * 0.00114);
    c.drawImage(maps_[0], -500, -500, 1000, 1000);
    const it = all[order[n % 13][1]];
    if (it === last) window_(house, size * R);
    if (it !== last) {
      const [x, y, sway, hop] = it.sway;
      c.translate(x - 500, y - 500 - hop * sin(0.87 * t + 1.5 * n));
      c.rotate(sway * sin(0.58 * t + n));
      c.drawImage(maps_[1], -x, -y, 1000, 1000);
    }
    c.restore();
    if (it !== last) {
      // Undo the shell's roll before filling the clipped pool.
      c.rotate(-turn * facing);
      rect(-R, -R, 2 * R, R * (1 + waterline), '#006da23d');
      rect(-R, R * waterline, 2 * R, 0.005 * R, '#80f7ffb4');
    }
    c.restore();
    shape(edge, '#0000');
    c.lineWidth = 0.055 * R;
    c.strokeStyle = '#fff3e2';
    c.stroke();
    c.restore();
  }

  // The view from the last room is the sea outside, with the shell in it.
  function window_(house, big) {
    const { x, y, r } = lookout;
    c.save();
    c.beginPath();
    c.arc(x - 500, y - 500, r, 0, TAU);
    c.clip();
    c.translate(x - 500, y - 500);
    // Back to the units of the sea.
    const part = min(1, (r * 0.00114 * big * 1.15) / 3.46);
    c.scale((facing * part) / (0.00158 * big * k), part / (0.00114 * big * k));
    if (house.inside) {
      sea();
      animal(afloat, { lit: -1, open: 0, boat, inside: false }, 0);
    } else rect(-w, -h, 2 * w, 2 * h, '#145a7e');
    c.restore();
  }

  const F = [-sin(coil.mouth), cos(coil.mouth)];
  function atMouth(draw) {
    c.save();
    c.translate(radiusAt(0) * cos(coil.mouth), radiusAt(0) * sin(coil.mouth));
    c.rotate(Math.atan2(F[1], F[0]));
    draw();
    c.restore();
  }
  function head() {
    atMouth(() => {
      c.lineCap = 'round';
      for (let i = 0; i < 34; i++) {
        const y = 0.5 - i * 0.034,
          long = 1.2 + 0.5 * ((i * 0.618) % 1) - 0.08 * breath,
          bend = 0.26 * sin(1.1 * t + i * 1.7) + 0.2 * b[i][1];
        c.lineWidth = 0.055;
        line(
          () => {
            c.moveTo(0.75, y);
            c.bezierCurveTo(1.2, 1.5 * y, 0.7 + 0.7 * long, 2.1 * y + 0.2, 0.75 + long, 1.9 * y + bend - 0.1);
          },
          ['#ffc9a0', '#f0936a', '#ffb48c'][i % 3],
        );
      }
      shape(
        [
          [0.3, -0.6],
          [1.25, -0.72],
          [1.35, -1.02],
          [0.3, -1.1],
        ],
        '#e8a071',
      );
      oval(0.1, -0.05, 1.12, 0.95, '#f3b485');
      c.beginPath();
      c.ellipse(0.05, 0.12, 1.12, 0.93, 0, 0.12, PI);
      c.fillStyle = '#b8401f';
      c.fill();
      for (let i = 0; i < 26; i++) {
        const x = -0.7 + ((i * 0.618) % 1) * 1.5,
          y = 0.3 + ((i * 0.38) % 1) * 0.65;
        if ((x / 1.05) ** 2 + (y / 0.98) ** 2 < 0.9) oval(x, y, 0.035, 0.035, '#ffd3a6');
      }
      oval(0.42, 0.0, 0.36, 0.33, '#8d2c18');
      oval(0.42, 0.0, 0.29, 0.27, '#ffc53a');
      oval(0.44, 0.0, 0.17, 0.1, '#0d0710');
      oval(0.52, 0.11, 0.05, 0.05, '#fff');
    });
  }
  function stern() {
    atMouth(() => {
      for (let i = 0; i < 4; i++) {
        const y = 0.95 * cos(7 * clock + (i * PI) / 2);
        oval(0.8, 0.5 * y, 0.13, abs(0.52 * y) + 0.03, i % 2 ? '#e9b858' : '#c88f36');
      }
      oval(0, 0, 0.6, 1.02, '#a86d28');
      rect(0.3, -0.12, 0.6, 0.24, '#ffd98a');
    });
    rect(-0.45, 1.1, 0.2, 1.35, '#c88f36');
    rect(-0.45, 2.3, 0.6, 0.2, '#e9b858');
    shape(
      [
        [0.15, 2.3],
        [0.15, 2.5],
        [7, 3.2 + 0.6 * sin(0.5 * clock)],
        [7, 1 + 0.6 * sin(0.5 * clock)],
      ],
      '#ffe6a433',
    );
  }

  const afloat = {
    at: [
      facing * (-0.62 + 0.4 * sin(0.26 * t) + 0.24 * v[8] + glide),
      0.3 + heave + lift - 0.5 * boat,
    ],
    turn: facing * (0.05 + 0.118 * sin(0.26 * t) + 0.07 * v[9] + tilt),
    size: 1,
  };
  const n = near > 0 ? room : 0;
  const seen = lookout.r * 0.00114 * height;
  const zoom = max(1, (1.2 * Math.hypot(w, h)) / k / seen) ** out;
  const size = Math.exp(near * Math.log((height / radiusAt(middle(n))) * zoom));
  const turn = mix(afloat.turn, facing * (-PI / 2 - middle(n) - coil.mouth), near);
  const [px, py] = place(middle(n), -0.14 * smooth(0, 0.6, out));
  const spun = (s, angle) => [
    s * (facing * px * cos(angle) - py * sin(angle)),
    s * (facing * px * sin(angle) + py * cos(angle)),
  ];
  const was = spun(1, afloat.turn),
    now = spun(size, turn);
  const at = [0, 1].map((i) => (1 - near) * (was[i] + afloat.at[i]) - now[i]);
  if (near < 1 || room < 5) sea();
  else rect(-1.2 * w, -1.2 * h, 2.4 * w, 2.4 * h, '#fff0dc');
  animal({ at, turn, size }, { lit, open, boat, inside: true }, near);
}
