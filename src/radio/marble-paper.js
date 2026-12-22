import { clamp, random } from '../random.js';
import { Run, size } from './marble-run.js';
import { middle, most } from './marble-wire.js';

const { sin, cos, abs, floor, max, PI } = Math;

// The wire animals as a drawing. Here a turn is a turn of the points.
export function marbles({
  c,
  w,
  clock,
  design,
  meter,
  punch,
  colors,
  cache,
  rect,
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
    angle = (now.turn * PI) / 2,
    [cs, sn] = [cos(angle), sin(angle)],
    unit = 505 / now.tall,
    wide = max(w, 1000) + 100;
  const see = ([x, y, z]) => [(x * cs - z * sn - now.x) * unit, (now.y - 0.45 - y) * unit];
  const ground = (now.y - 0.45) * unit;
  rect(-wide, -700, 2 * wide, 1500, gradient(0, -540, 0, ground, '#0a0c18', '#14162a'));
  rect(-wide, ground, 2 * wide, 1500, gradient(0, ground, 0, ground + 260, '#0d0e1a', '#06070d'));

  const { points, marks } = run.thread;
  // Along the wire, seen from the front, or as its shadow on one of two walls.
  const wire = (color, thick, place) => {
    c.strokeStyle = color;
    c.lineWidth = thick;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    let open = false;
    for (let i = 0; i < most; i += 4) {
      const s = marks[4 * i],
        there = s >= now.from && s <= now.drawn;
      if (there) {
        const [x, y] = place([points[4 * i], points[4 * i + 1], points[4 * i + 2]]);
        if (open) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      open = there;
    }
    c.stroke();
  };
  if (now.light > 0.01) {
    c.globalAlpha = now.light;
    const walls = [
      [-1, cs, (p) => p[0], colors[0]],
      [1, sn, (p) => -p[2], colors[2]],
    ];
    for (const [side, thin, flat, color] of walls) {
      const x = side * 640 * (side < 0 ? sn : cs) * 1.05,
        y = (now.y - 0.45 - middle) * unit;
      oval(x, y, 390 * max(0.05, thin), 390, color);
      wire('#14101c', 7, (p) => [x + flat(p) * unit * 0.68 * thin, y + (middle - p[1]) * unit * 0.68]);
    }
    c.globalAlpha = 1;
  }
  wire('#e0a04c40', 22, see);
  wire('#ffd694', 8, see);
  wire('#fff3da', 3, see);
  run.balls.forEach((ball, i) => {
    if (ball.there < 0.05) return;
    const [x, y] = see(ball.place),
      color = colors[i % 3];
    if (ball.flash > 0.05) spot(x, y, 20 + 70 * ball.flash, color + '90');
    bead(x, y, size * unit * ball.there, color);
  });
  const eye = run.eye(now);
  if (eye && now.drawn > 0.95 && now.from < 0.2) bead(...see(eye), 0.2 * unit, '#fff0d0');
  if (now.drawn < 1) {
    const [x, y] = see(run.work.drawnTo(now.drawn));
    spot(x, y, 80, '#ffd08a90');
    bead(x, y, 0.2 * unit, '#ffe2b0');
  }
}
