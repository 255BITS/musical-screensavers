import { TAU, clamp, mix, random, smooth } from '../random.js';
import { gradual, spend } from '../gradual.js';
import { POINTS, R, THREADS, eye, lids, lion, phoenix, raven } from './eclipse-figures.js';
import { Play } from './eclipse.js';

const { sin, cos, PI, abs, hypot, max, min } = Math,
  every = 3,
  step = 2,
  // The last point is needed too.
  count = POINTS / step + 1;

const figures = gradual(function* (cache, seed) {
  const rng = random(seed);
  cache.maps = [];
  for (const figure of [eye, lion, phoenix]) {
    cache.maps.push(yield* figure(rng));
    yield;
  }
});

// A field line, as in the shader but calmer.
function loop(p, own, dice, t, clock, m) {
  const nest = Math.floor(own * 26),
    h = abs(sin(nest * 12.99) * 437.5) % 1,
    row = 0.25 + 0.75 * ((dice * 7.13) % 1);
  if ((dice * 3.7) % 1 > 0.7) {
    const r = 1.5 + 3.1 * t * (0.45 + 0.55 * row),
      a = TAU * own + 0.04 * clock + 0.18 * sin(nest + 0.2 * clock) * t * t;
    p[0] = r * cos(a);
    p[1] = r * sin(a);
    p[2] = 0.6 * (1 - t);
    return;
  }
  const rise =
    row * (0.75 + 0.25 * sin(0.4 * clock + nest * 2.4)) * (0.25 + 1.1 * h * h) * (1 + 0.5 * m[nest % 12]);
  const r = 1.52 + rise * max(0, sin(PI * t)) ** 0.8,
    a =
      (TAU * (nest + 0.5)) / 26 +
      0.04 * clock +
      row * (0.17 * cos(PI * t) + 0.1 * sin(0.3 * clock + nest) * sin(PI * t));
  p[0] = r * cos(a);
  p[1] = r * sin(a);
  p[2] = 0.28;
}

function place(p, maps, seat, i, j, clock, m) {
  const { kind, life } = seat;
  if (!kind) return loop(p, i / THREADS, (i * 0.754877666) % 1, j / (POINTS - 1), clock, m);
  const k = 4 * (i * POINTS + j),
    map = maps[kind - 1];
  let x = map[k],
    y = map[k + 1],
    light = map[k + 2];
  const part = Math.floor(map[k + 3] / 10);
  if (kind === 1) {
    const [up, low] = lids(clamp(x, -4.5, 4.5)),
      high = up - low;
    if (part === 0) {
      x += 0.45 * life[1];
      y += 0.45 * life[2];
      const [u, l] = lids(x);
      if (y > mix(u, l, life[0]) || y < l) light = 0;
    } else if (part === 1) y -= life[0] * high * Math.exp(-0.9 * max(0, y - up));
    else if (part === 3) y = up - life[0] * high + (y - up) * (1 - 1.5 * life[0]);
  } else if (kind === 2) {
    const jaw = life[0];
    if (part === 4) {
      const l = hypot(x, y),
        far = max(0, l - 1.5),
        gust = sin(2.2 * life[1] - 1.3 * far + (19 * i) / THREADS) * far * (0.035 + 0.07 * jaw);
      [x, y] = [x - (y / l) * gust, y + (x / l) * gust];
      if (y < 0) y -= 0.55 * jaw * smooth(1, 0.2, abs(x));
    } else {
      let low = smooth(-0.98, -1.12, y + 0.1 * abs(x));
      if (part === 7 || part === 8) low = 0;
      if (part === 6 || part === 9) low = smooth(0.7, 0.4, abs(x));
      if (part === 6 || part === 7) light *= smooth(0.15, 0.6, jaw);
      y += 0.13 * jaw * Math.exp(-(((y + 0.6) / 0.35) ** 2)) - 0.62 * low * jaw;
    }
  } else if (part === 5) {
    const s = x < 0 ? -1 : 1,
      u = abs(x) - 1.35,
      v = y - 0.3,
      a = life[0] * (0.06 + 0.17 * smooth(0, 3.2, hypot(u, v)));
    x = s * (1.35 + u * cos(a) - v * sin(a));
    y = 0.3 + v * cos(a) + u * sin(a);
  }
  p[0] = x;
  p[1] = y;
  p[2] = light;
}

// The same threads, one of three, for screens without WebGL2.
export function eclipse({ c, clock, w, h, m, design, colors, mass, punch, cache, rect, spot, oval }) {
  if (!cache.work) {
    const seed = 1 + Math.floor(1e4 * (1 + design[3]));
    cache.work = figures.steps(cache, seed);
    cache.air = { beats: 0 };
    cache.omen = { value: { y: -1, z: 0 } };
    cache.play = new Play({ air: cache.air, omen: cache.omen, rng: random(seed) });
    cache.at = clock;
    cache.age = 0;
    cache.low = punch[0];
    cache.raven = raven(90);
    cache.ink = [colors[0], colors[1], colors[2]];
  }
  if (!cache.done) cache.done = spend(cache.work, 9);
  const { play, maps } = cache,
    dt = clamp(clock - cache.at, 0, 0.05);
  cache.at = clock;
  if (cache.done) {
    cache.age += dt;
    if (punch[0] - cache.low > 0.2) cache.air.beats++;
    cache.low += (punch[0] - cache.low) * 4 * dt;
    const age = (cache.age % 90) - 54;
    cache.omen.value.y = age >= 0 && age < 15 ? age : -1;
    cache.omen.value.z = Math.floor((cache.age + 36) / 90);
    play.step(dt, punch, mass);
  }
  const { from, to } = play,
    go = smooth(0, 1, play.go);
  const share = (kind) => (from.kind === kind ? 1 - go : 0) + (to.kind === kind ? go : 0);
  const scale = 172 - 24 * share(1) - 20 * share(2) - 32 * share(3) - 18 * play.bare;
  const open = 1 - share(1),
    dark = 1 - share(2);
  rect(-1.6 * w, -1.6 * h, 3.2 * w, 3.2 * h, '#06050c');
  spot(0, 0, 900, colors[0] + '38');
  c.save();
  c.scale(scale, -scale);
  if (open * dark > 0.02) {
    c.globalAlpha = open * dark;
    spot(0, 0, 3.3, colors[1] + (play.bare > 0 ? 'c0' : '80'));
    spot(0, 0, 2.1, colors[2] + 'e0');
    c.globalAlpha = 1;
  }
  const gaze = to.kind === 1 ? to.life : from.life;
  const gx = 0.45 * share(1) * gaze[1],
    gy = 0.45 * share(1) * gaze[2];
  oval(gx, gy, R, R, play.bare > 0 || play.unfold > 0 ? colors[2] : '#030308');
  if (open * dark < 1 || play.bare > 0) c.globalAlpha = 0.9 * dark * open;
  if (dark * open > 0.05) oval(0, 0, R, R, colors[2], 0.05);
  c.globalAlpha = 1;

  // Three colors and three strengths; every thread keeps one of each.
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  const paths = (cache.paths = Array.from({ length: 9 }, () => new Path2D()));
  const p = [0, 0, 0],
    q = [0, 0, 0];
  const line = new Float32Array(count * 2);
  // The face of the lion and the head of the bird need all their lines.
  const needed = (seat, i) => {
    const part = Math.floor((maps[seat.kind - 1]?.[4 * i * POINTS + 3] ?? 0) / 10);
    return seat.kind === 2 ? part === 3 || part > 4 : seat.kind === 3 && part === 7;
  };
  for (let i = 0; i < THREADS; i++) {
    if (i % every && !(cache.done && (needed(from, i) || needed(to, i)))) continue;
    const dice = (i * 0.754877666) % 1,
      e = smooth(0, 1, play.go * 1.45 - 0.45 * dice);
    let light = 0;
    for (let n = 0; n < count; n++) {
      const j = min(POINTS - 1, n * step);
      p[0] = p[1] = p[2] = q[0] = q[1] = q[2] = 0;
      if (e < 1) place(p, maps, from, i, j, clock, m);
      if (e > 0) place(q, maps, to, i, j, clock, m);
      line[2 * n] = mix(p[0], q[0], e);
      line[2 * n + 1] = mix(p[1], q[1], e);
      const here = mix(p[2], q[2], e);
      light += here / count;
      // Where it is dark, there is no line.
      if (here < 0.04) line[2 * n] = NaN;
    }
    if (light < 0.05) continue;
    const path = paths[3 * min(2, Math.floor(light * 3.4 + 0.6 * dice)) + min(2, Math.floor(light * 3))];
    let down = false;
    for (let n = 0; n < count; n++) {
      if (line[2 * n] !== line[2 * n]) down = false;
      else if (down) path.lineTo(line[2 * n], line[2 * n + 1]);
      else {
        path.moveTo(line[2 * n], line[2 * n + 1]);
        down = true;
      }
    }
  }
  c.lineWidth = 0.022;
  paths.forEach((path, i) => {
    c.strokeStyle = cache.ink[Math.floor(i / 3)];
    c.globalAlpha = (0.35 + 0.28 * (i % 3)) * (1 - 0.5 * play.bare);
    c.stroke(path);
  });
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  if (play.bare > 0 || play.unfold > 0) bird(c, play, cache.raven);
  c.restore();
}

function bird(c, play, outline) {
  const { unfold, flap, away, cover } = play,
    s = R * mix(1, 0.86, unfold) * (1 - away);
  if (s < 0.01) return;
  c.save();
  c.translate(-2.6 * R * cover, R * unfold * (0.13 * sin(flap - 1) * (1 - away) + 0.5 * sin(PI * away)));
  c.rotate(-0.75 * away * sin(2 * away));
  c.scale(s, s);
  c.fillStyle = '#07040a';
  c.beginPath();
  outline.forEach(([x, y], i) => {
    const a = (TAU * i) / (outline.length - 1),
      o = smooth(0, 0.8, unfold);
    c.lineTo(mix(sin(a), x, o), mix(cos(a), y, o));
  });
  c.fill();
  if (unfold > 0)
    for (const side of [1, -1]) {
      const up = sin(flap),
        feather = (x, y, a, l, wide) => {
          const far = max(0, x - 0.24);
          c.save();
          c.translate(side * (0.24 + far * (1 - 0.13 * up * up)), y + 0.25 * up * far);
          c.rotate(side > 0 ? a + 0.2 * up * far : PI - a - 0.2 * up * far);
          c.beginPath();
          c.ellipse(l / 2, 0, l / 2, wide, 0, 0, TAU);
          c.fill();
          c.restore();
        };
      const wrist = [mix(0.4, 1.42, unfold), mix(0.35, 0.86, unfold)],
        elbow = [mix(0.36, 0.82, unfold), mix(0.2, 0.52, unfold)];
      for (let i = 0; i < 10; i++) {
        const k = i / 9;
        feather(
          wrist[0] + 0.16 * (1 - k),
          wrist[1],
          mix(-1.9, mix(0.8, -0.98, k ** 0.85), unfold),
          mix(1.45, 1, k * k) * (0.35 + 0.65 * unfold),
          0.07,
        );
      }
      for (let i = 0; i < 22; i++) {
        const k = (i % 11) / 10,
          near = k > 0.5 ? 2 * k - 1 : 2 * k,
          a = k > 0.5 ? elbow : wrist,
          b = k > 0.5 ? [0.24, 0.42] : elbow;
        const l = i < 11 ? mix(1.02, 0.72, k) : 0.42;
        feather(
          mix(a[0], b[0], near),
          mix(a[1], b[1], near) + 0.03,
          mix(-1.7, mix(i < 11 ? -1.02 : -0.5, -1.5, k), unfold),
          l * (0.4 + 0.6 * unfold),
          0.12,
        );
      }
    }
  c.restore();
}
