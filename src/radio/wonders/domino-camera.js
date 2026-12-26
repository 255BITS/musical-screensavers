import { clamp, mix, smooth } from '../../random.js';
import { slam } from './domino-run.js';

// The camera is a small thing on a long arm. Every shot names a place where it
// would like to be; the arm takes it there with some weight.
const channels = ['ex', 'ey', 'ez', 'ax', 'ay', 'az', 'fov', 'fx', 'fy', 'fz', 'open', 'half', 'cx', 'cz'];
const { sin } = Math;

const goal = (
  eye,
  at,
  { fov = 32, focus = at, open = 0, half = 70, center = [0, 0], weight = 2.3 } = {},
) => ({
  v: [...eye, ...at, fov, ...focus, open, half, ...center],
  weight,
});

export function shots({ run, hand: h, still, trait, pose }) {
  const now = new Float64Array(channels.length),
    speed = new Float64Array(channels.length),
    last = new Float64Array(channels.length),
    out = new Float64Array(channels.length);
  let time = 0,
    started = false;
  const tower = run.find((d) => d.tower);

  const above = () => {
    const p = pose();
    const sway = still ? 0 : 7 * sin(0.13 * time + trait[0]) + 3 * p[4];
    const near = still ? 0 : 4 * sin(0.1 * time + 1.3) + 2 * p[6];
    return goal([sway, 122 - near, 62 - 0.4 * near + 4 * p[5]], [0.12 * sway, 0, -0.5], {
      fov: 35.3,
      weight: 1.9,
    });
  };
  // Nearly straight down, a little to the near side: the picture, with the
  // whole line behind it out of sight.
  const over = () => {
    const sway = still ? 0 : 6 * sin(0.13 * time + trait[0]);
    return goal([sway, 104, 46], [0.12 * sway, 0, 17], {
      fov: 35,
      weight: 2.4,
    });
  };
  // Keep a consistent side of the table and pan with the fall. The old
  // close-ups looked across the wave from opposite sides of the same stone.
  const frame = (x, y, z, high, back, half = 70, weight = 1.9, side = 0) => {
    const at = [x * h, y, z];
    return goal([at[0] + h * (0.07 * back + side), y + high, z + back], at, {
      fov: 37,
      open: high < 40 ? 0.004 : 0,
      half,
      center: [at[0], z],
      weight,
    });
  };
  // Beat, target, height and distance behind it. The spiral fits in one
  // view, then a single travelling shot crosses the steps, bridge and piano.
  const track = [
    [0, -33, 1, -43, 52, 36],
    [4, -41, 3, -80, 42, 34],
    [9, -42, 5, -82, 36, 34],
    [12, -27, 4, -82, 24, 28],
    [15, 1, 5, -82, 21, 27],
    [18, 21, 7, -82, 21, 27],
    [21.5, 37, 4, -82, 26, 29],
    [23.5, 46, 2, -75, 33, 31],
    [26, 35, 1, -67, 35, 32],
    // Frame both the incoming line and the first rows of the picture as
    // the tower teeters. From directly in front it eclipses the fall.
    [30, 15, 3, -60, 40, 37],
    [33, tower.x * h + 5, 3, -52, 43, 39],
    [slam, tower.x * h + 3, 3, -46, 46, 41],
  ];
  const chase = ({ b }) => {
    // Look ahead by the settling time of the camera arm, in beats.
    const beat = clamp(b + 1, 0, slam);
    const i = Math.max(1, track.findIndex(([when]) => when >= beat));
    const a = track[i - 1], c = track[i];
    const q = (beat - a[0]) / (c[0] - a[0]);
    const pick = (k) => mix(a[k], c[k], q);
    return frame(pick(1), pick(2), pick(3), pick(4), pick(5), 47, 3.6, 14 * smooth(25, 33, beat));
  };
  const list = {
    above,
    over,
    carpet: ({ u }) => frame(0, 0, 10 - 19 * smooth(0, 0.65, u), 98, 62),
    low: () => frame(-3, 0, 4, 102, 65),
    toward: ({ u }) => frame(0, 0, -10 + 19 * smooth(0, 0.65, u), 98, 62),
    edge: () => frame(-9, 0, -13, 106, 63),
    high: () => frame(0, 0, 1, 112, 62),
    brink: () => frame(tower.x * h + 3, 3, -46, 46, 41, 53, 1.9, 14),
    slam: ({ since }) => {
      const q = smooth(0.15, 1.65, since);
      return frame((tower.x * h + 3) * (1 - q), 3 * (1 - q), -46 * (1 - q), 46 + 73 * q, 41 + 21 * q, 70, 2.6, 14 * (1 - q));
    },
    chase,
  };
  return {
    step(dt, game) {
      time += dt * (game.parked ? 0.12 : 1);
      const b = game.beats.now - game.from;
      const u = game.now ? clamp(b / game.beatsOf) : 0;
      let name = game.now?.shot ?? 'carpet';
      if (game.wait) name = 'brink';
      if (game.quiet || game.parked) name = 'above';
      if (game.hunt || (still && game.now?.burst && !game.wait)) name = 'above';
      // Stay over the table while there is, or is to be, writing on it.
      if (game.titled && !game.wait && game.now && game.now.act !== 'run' && !game.now.burst) name = 'above';
      if (game.strike.away(game)) name = 'over';
      const calm = still && name !== 'above' && name !== 'over';
      const { v, weight } = (calm ? list.high : list[name])({
        u: game.wait ? 0 : u,
        b: game.runBeat,
        since: game.slammed,
      });
      last.set(now);
      if (!started) {
        now.set(v);
        last.set(v);
        started = true;
        return;
      }
      // Critically damped, a little stiffer near the table.
      const k = still ? 0.8 : 0.72 * weight;
      for (let i = 0; i < v.length; i++) {
        const pull = k * k * (v[i] - now[i]) - 2 * k * speed[i];
        speed[i] += pull * dt;
        now[i] += speed[i] * dt;
      }
    },
    read(f) {
      for (let i = 0; i < out.length; i++) out[i] = mix(last[i], now[i], f);
      const [ex, ey, ez, ax, ay, az, fov, fx, fy, fz, open, half, cx, cz] = out;
      const d = Math.hypot(ax - ex, ay - ey, az - ez) || 1;
      const focus = ((fx - ex) * (ax - ex) + (fy - ey) * (ay - ey) + (fz - ez) * (az - ez)) / d;
      return {
        eye: [ex, ey, ez],
        at: [ax, ay, az],
        fov,
        focus: Math.max(2, focus),
        aperture: open < 0.0012 ? 0 : open,
        half: Math.max(20, half),
        center: [cx, 0, cz],
      };
    },
  };
}
