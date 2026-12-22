import { TAU, clamp, mix, random } from '../random.js';
import { Run, drum, drums } from './marble-run.js';
import { middle } from './marble-wire.js';

const { sin, cos, abs, floor, max, PI } = Math;
const unit = 84;

// The wire animals as a drawing. Here a turn is a turn of the points.
export function marbles({
  c,
  w,
  clock,
  design,
  meter,
  punch,
  colors,
  lightBands,
  cache,
  rect,
  line,
  oval,
  bead,
  spot,
  gradient,
}) {
  if (!cache.run) {
    cache.run = new Run(design, random(floor(1e6 * abs(design[3] + 3 * design[8]))), true);
    cache.from = clock;
    cache.left = 0;
  }
  const { run } = cache;
  cache.left += clamp(clock - cache.from, 0, 0.2);
  cache.from = clock;
  for (; cache.left >= 1 / 30; cache.left -= 1 / 30)
    run.step(1 / 30, { attacks: meter.attacks, punch, rare: -1 });
  const now = run.read(1),
    angle = ((run.quarter + now.turn) * PI) / 2,
    [cs, sn] = [cos(angle), sin(angle)];
  const see = ([x, y, z]) => [(x * cs - z * sn) * unit, (middle - y) * unit - 40, x * sn + z * cs];
  const ground = 400,
    wide = max(w, 1000) + 100;

  rect(-wide, -700, 2 * wide, 1500, '#1d1420');
  const off = ((angle / TAU) * 16 * 560) % 560;
  for (let i = -4; i <= 4; i++) {
    const x = i * 560 - off;
    c.fillStyle = gradient(0, -500, 0, 330, '#262a66', '#152050');
    c.beginPath();
    c.arc(x, -230, 210, PI, TAU);
    c.lineTo(x + 210, 320);
    c.lineTo(x - 210, 320);
    c.fill();
    for (let j = 0; j < 14; j++)
      oval(x + 200 * sin(j * 5.1 + i), -330 + 600 * ((j * 0.618) % 1), 2, 2, '#dfe7ff');
    for (const u of [-70, 70]) line(x + u, -440, x + u, 320, '#120d18', 8);
    for (let y = -330; y < 320; y += 150) line(x - 210, y, x + 210, y, '#120d18', 8);
    spot(x + 280, -100, 120, '#ff9a4055');
    oval(x + 280, -100, 11, 26, '#ffd48a');
  }
  rect(-wide, 335, 2 * wide, 500, gradient(0, 335, 0, 520, '#17111f', '#0c0a14'));
  // The drums at the back, the wire, the drums in front.
  const kit = (front) => {
    for (let i = 0; i < drums; i++) {
      const [x, , deep] = see(drum(i));
      if (deep > 0 !== front) continue;
      const y = ground + 6 * deep,
        hit = run.hits[i],
        color = colors[i % 3];
      rect(x - 58, y - 72, 116, 70, color);
      oval(x, y - 2, 58, 12, color);
      for (let k = 0; k < 6; k++)
        line(x - 55 + 18 * k, y - (k % 2 ? 6 : 66), x - 37 + 18 * k, y - (k % 2 ? 66 : 6), '#ffe6b8', 3);
      oval(x, y - 74, 60, 14, '#d9953f');
      oval(x, y - 77, 53, 11, hit > 0.3 ? '#fff3d8' : '#d8bfa0');
      if (hit > 0.05)
        oval(x, y - 90 - 40 * (1 - hit), 60 + 60 * (1 - hit), 14 + 12 * (1 - hit), color, 5 * hit);
    }
  };
  kit(false);
  const { points, marks, count } = run.work;
  const wire = (color, thick, lit) => {
    c.strokeStyle = color;
    c.lineWidth = thick;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    let open = false;
    for (let i = 0; i < count; i++) {
      const only = marks[4 * i + 3],
        s = marks[4 * i];
      const there =
        points[4 * i + 3] &&
        (!only || only === (now.turn > 0.5 ? 2 : 1)) &&
        (!lit || (s >= lit[0] && s <= lit[1]));
      if (there) {
        const [x, y] = see([points[4 * i], points[4 * i + 1], points[4 * i + 2]]);
        if (open) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      open = there;
    }
    c.stroke();
  };
  wire('#a8702f', 9);
  if (now.lit > 0.02 && now.drawn > 0) {
    c.globalAlpha = now.lit;
    for (let k = 0; k < 6; k++) {
      const to = Math.min((k + 1) / 6 + 0.004, now.drawn);
      if (to <= k / 6) break;
      const color = colors[floor(k / 2)];
      c.globalAlpha = 0.3 * now.lit;
      wire(color, 26 + 12 * lightBands[2 * k], [k / 6, to]);
      c.globalAlpha = now.lit;
      wire(color, 10, [k / 6, to]);
      wire('#fff4e0', 3, [k / 6, to]);
    }
    c.globalAlpha = 1;
  }
  kit(true);
  for (const ball of run.balls) {
    if (ball.u >= 1) continue;
    const u = ball.u,
      p = ball.from.map((x, i) => mix(x, ball.to[i], u));
    p[1] += 4 * ball.high * u * (1 - u) + 0.2;
    const [x, y] = see(p);
    spot(x, y, 50, colors[floor(2.99 * ball.tint)] + '90');
    bead(x, y, 17, colors[floor(2.99 * ball.tint)]);
  }
}
