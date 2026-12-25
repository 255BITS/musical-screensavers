import { clamp, mix, smooth } from '../../random.js';
import { slam } from './domino-run.js';
import { ROWS } from './domino-pictures.js';

// The camera is a small thing on a long arm. Every shot names a place where it
// would like to be; the arm takes it there with some weight.
const channels = ['ex', 'ey', 'ez', 'ax', 'ay', 'az', 'fov', 'fx', 'fy', 'fz', 'open', 'half', 'cx', 'cz'];
const { sin, cos } = Math;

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
  const list = {
    above,
    over,
    // Behind the first wave: a carpet unrolls in front of the lens.
    carpet: ({ u, game }) => {
      const z = ROWS / 2 - 0.86 * clamp(u / 0.62) * ROWS;
      if (u > 0.5) return above();
      return goal([-17 * h, 31 + 4 * u, z + 30 - 8 * u], [6 * h, 0.6, z - 9], {
        fov: 38,
        focus: [-4 * h, 1, z - 1],
        open: 0.012,
        half: 46,
        center: [0, z - 12],
        weight: u < 0.02 && !started ? 40 : 3,
        game,
      });
    },
    low: ({ u }) =>
      goal([-57 * h, 9 - 3 * u, 41], [6 * h, 0, -8], {
        fov: 36,
        focus: [-34 * h, 1, 20],
        open: 0.012,
        half: 66,
        weight: 2,
      }),
    // In front of a wave that comes toward the viewer.
    toward: ({ u }) => {
      const z = -ROWS / 2 + clamp(u / 0.6) * ROWS;
      if (u > 0.6) return above();
      return goal([13 * h, 6.5 + 9 * u, 43], [-4 * h, 0, 4], {
        fov: 36,
        focus: [0, 1, Math.min(z + 2, 34)],
        open: 0.012,
        half: 66,
        weight: 2.6,
      });
    },
    edge: () =>
      goal([-61 * h, 7, -22], [-30 * h, 1, -50], {
        fov: 38,
        focus: [-36 * h, 1, -40],
        open: 0.012,
        half: 40,
        center: [-36 * h, -46],
        weight: 2.1,
      }),
    high: ({ u }) =>
      u > 0.55 ? above() : goal([30 * h, 34, 74], [0, 0, 6], { fov: 34, half: 70, weight: 2.1 }),
    // Along the edge of the waiting field, before a great moment: the tower
    // leans across the picture, not towards the lens.
    brink: ({ left }) => {
      const u = smooth(4, 0.3, left);
      return goal(
        [mix(41, 36, u) * h, mix(13, 7.5, u), mix(-22, -31, u)],
        [tower.x + 1 * h, mix(4, 6, u), -45.5],
        {
          fov: 41,
          focus: [tower.x + 6 * h, 4, -44],
          open: 0.006,
          half: 46,
          center: [4 * h, -36],
          weight: mix(1.9, 2.8, u),
        },
      );
    },
    slam: ({ since, burst }) => {
      // Up at once, for the picture runs out from under the tower.
      if (burst && since > 0.08)
        // Then drift up: a quick pull back runs the picture's pattern past.
        return since > 0.8
          ? { ...above(), weight: 1.45 }
          : goal([31 * h, 27, -8], [3 * h, 0, -29], {
              fov: 41,
              half: 60,
              center: [0, -20],
              weight: 3,
            });
      if (since > 1.6) return above();
      const kick = Math.exp(-5 * since) * sin(38 * since) * (still ? 0 : 1);
      return goal([27 * h, 6.4, -23], [tower.x + 1 * h, 4 + 1.4 * kick, -46], {
        fov: 44,
        focus: [tower.x, 2, -38],
        open: 0.012,
        half: 44,
        center: [0, -40],
        weight: 3,
      });
    },
    chase: ({ b, spot }) => {
      const { x, y, z } = spot;
      const X = x * h;
      const o = (eye, at, more = {}) =>
        goal([eye[0] * h, eye[1], eye[2]], [at[0] * h, at[1], at[2]], {
          fov: 36,
          focus: [x, y + 1, z],
          open: 0.012,
          half: 24,
          center: [x, z],
          weight: 3.1,
          ...more,
        });
      if (b < 3.6) return o([X + 7, 4.2, z + 11], [X - 0.5, 0.8, z - 5]);
      if (b < 9.4)
        return o([-29, 15 - 0.5 * b, -57], [mix(X, -44, 0.7), 1, mix(z, -82, 0.7)], {
          half: 26,
          center: [-44 * h, -80],
          weight: 2.4,
        });
      if (b < 12)
        return o([-30, 6, -58], [-39, 5.5, -82], {
          fov: 42,
          focus: [-42 * h, 5, -82],
          half: 28,
          center: [-38 * h, -82],
          weight: 2.4,
        });
      if (b < 15)
        return o([X + 1, y + 6.4, -63], [X + 3, y + 0.4, -82], {
          center: [X * h + 5 * h, -80],
        });
      if (b < 17.6)
        return o([X - 5, y + 1.2, -62.5], [X + 2.5, y - 2, -82], {
          fov: 40,
          center: [x, -80],
        });
      if (b < 21.4)
        return o([X + 5, y + 6.5, -65], [X + 2, y - 0.6, -82], {
          center: [x, -80],
        });
      if (b < 24)
        return o([mix(X, 46, 0.6), 11, -52], [mix(X, 46, 0.5), 1.6, -74], {
          half: 30,
          center: [44 * h, -74],
          weight: 2.5,
        });
      if (b < 28)
        return o([20, 9.5, -51], [mix(X, 34, 0.4), 0, -67], {
          fov: 40,
          focus: [x, 1, -65],
          half: 28,
          center: [34 * h, -66],
          weight: 2.4,
        });
      // Down on the table: every one is taller than the last.
      const u = smooth(28, 32.4, b);
      return o(
        [mix(31, 25, u), mix(6, 2.8, u), mix(-49, -33, u)],
        [mix(18, 7.6, u), mix(2, 6.4, u), mix(-66, -51, u)],
        {
          fov: mix(40, 46, u),
          focus: [mix(x, tower.x, u), 3, mix(z, -50, u)],
          open: 0.014,
          half: 30,
          center: [8 * h, -52],
          weight: 2.6,
        },
      );
    },
  };
  return {
    step(dt, game) {
      time += dt;
      const b = game.beats.now - game.from;
      const u = game.now ? clamp(b / game.beatsOf) : 0;
      let name = game.now?.shot ?? 'carpet';
      if (game.wait) name = 'brink';
      if (game.hunt || (still && game.now?.burst && !game.wait)) name = 'above';
      // Stay over the table while there is, or is to be, writing on it.
      if (game.titled && !game.wait && game.now && game.now.act !== 'run' && !game.now.burst) name = 'above';
      if (game.strike.away(game)) name = 'over';
      const calm = still && name !== 'above' && name !== 'over';
      const { v, weight } = (calm ? list.high : list[name])({
        u: game.wait ? 0 : u,
        b: game.runBeat,
        since: game.slammed,
        burst: game.now?.burst,
        left: game.wait?.left,
        spot: game.where(),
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
