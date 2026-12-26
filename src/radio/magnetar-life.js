// The life of the bird, from one egg to the next. A song warms the egg until it breaks;
// the bird grows on its way to the star, crosses it, goes round it, stands before it
// and burns, and what is left of the fire cools into the next egg. Once in a while the
// star itself turns out to be the egg of a bird far larger.
import * as T from 'three';
import { clamp, mix, smooth, TAU } from '../random.js';
import { uniform } from '../world.js';
import { omens } from './dream.js';
import { along, curve } from './hide.js';
import { Bird, hatchery } from './magnetar-bird.js';
import { grip, wingbeats } from './magnetar-touch.js';

const broken = 2.4, // seconds of trembling
  flown = 29, // from the shell to the end of the fire
  cooled = 5,
  step = 2,
  // The bird in the star: when the shell gives way, when she turns to her egg, when
  // she folds her wings again, and when the star is whole.
  bursts = 2.9,
  turns = 11,
  folds = 16.6,
  closed = 21,
  trail = 24;
export const size = 0.52;

// Where it is every two seconds: place, way, back, then how large it is,
// how far its wings are open, how deep they beat, how high they are held, and how far
// it looks to the side. x runs from the star to the egg,
// and all but the first two lines are measured from the middle of the star.
const route = [
  { p: [0, -0.05, 0], way: [0, 1, 0.1], up: [0, 0.1, 1], form: [0.4, 0, 0, 0, 0] },
  { p: [0, 0.35, 0.7], way: [-0.1, 1, 0.1], up: [0, 0, 1], form: [0.52, 0.9, 0.35, 0, 0] },
  { p: [4.1, 1.5, 3.2], way: [-0.7, 0.62, 0.3], up: [0.2, 0.55, 0.8], form: [0.8, 1, 0.75, 0, 0] },
  { p: [3.2, 1.35, 4.7], way: [-1, 0.05, 0.12], up: [0, 0.8, 0.6], form: [1, 1, 0.6, 0, 0] },
  { p: [1.7, 0.8, 5.3], way: [-1, -0.14, 0.05], up: [0.05, 0.85, 0.5], form: [1.12, 1, 0.42, 0, 0.12] },
  { p: [0.1, 0.6, 5.4], way: [-1, 0.02, -0.03], up: [0, 0.6, 0.8], form: [1.14, 1, 0.2, 0, 0.2] },
  { p: [-1.6, 0.75, 4.9], way: [-0.95, 0.2, -0.2], up: [0.1, 0.3, 0.95], form: [1.1, 1, 0.4, 0, 0] },
  { p: [-3.3, 1.8, 2.5], way: [-0.45, 0.8, -0.5], up: [0.5, 0.2, 0.8], form: [0.95, 1, 0.6, 0, 0] },
  { p: [-2.6, 3.4, -1], way: [0.75, 0.35, -0.35], up: [-0.2, 0.6, 0.8], form: [0.95, 1, 0.6, 0, 0] },
  { p: [0.7, 3.6, -1.6], way: [1, -0.1, 0.25], up: [0, 0.7, 0.75], form: [0.95, 1, 0.45, 0, 0] },
  { p: [3.1, 1.9, 1.4], way: [0.3, -0.75, 0.75], up: [0.6, 0.45, 0.7], form: [0.95, 1, 0.4, 0, 0] },
  { p: [1.3, 0.75, 4.2], way: [-0.75, 0.65, 0.1], up: [0.1, 0.1, 1], form: [1, 1, 0.45, 0, 0] },
  { p: [0, 1.35, 4.5], way: [0, 1, 0], up: [0, 0, 1], form: [1.02, 1, 0.3, 0.35, 0.4] },
  { p: [0, 1.5, 4.5], way: [0, 1, 0], up: [0, 0, 1], form: [1.04, 1, 0.42, 0.75, 1] },
  { p: [0, 1.45, 4.5], way: [0, 1, 0], up: [0, 0, 1], form: [1.04, 1, 0.3, 0.85, 1] },
  { p: [0, 1.4, 4.5], way: [0, 1, 0], up: [0, 0, 1], form: [1.02, 1, 0.12, 1, 1] },
].map(({ p, way, up, form }) => [...p, ...way, ...up, ...form]);

export function* life(w, system) {
  const { side } = system,
    u = w.uniforms;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const egg = (u.egg = uniform(new T.Vector4(0, 0, 0, size)));
  const shell = (u.shell = uniform(new T.Vector4()));
  const flight = (u.flight = uniform(new T.Vector4(0, -1, 0, 0)));
  const wake = (u.wake = uniform(Array.from({ length: trail }, () => new T.Vector4())));
  const torch = (u.torch = uniform(new T.Vector4(0, 0, 0, 0)));
  // The star that she becomes: how large it is.
  const core = (u.core = uniform(0));
  const star = [-side * system.x, system.y, 0],
    lamp = new T.Vector3(...star);
  let age = -1;
  // While the song is being named on the star, the camera stands back from it and
  // the great egg of the star holds.
  const naming = () => Boolean(w.inscription?.live || w.inscription?.due);
  let warm = 0.36 + 0.1 * w.rng();
  const omen = omens(w, {
    rest: 60,
    first: 24,
    rise: 3,
    hold: 18,
    fall: 2.5,
    // Or when the young bird has just burnt before her.
    ready: () => w.musicActivity > 0.55 && !naming() && ((age < 0 && warm < 0.8) || age > broken + flown + 0.8),
  });
  const parts = yield* hatchery();
  yield;
  const bird = new Bird(w, parts, lamp, u.dye.value[2], u.ember.value),
    // She has the colors of her star.
    giant = new Bird(
      w,
      parts,
      // Her own fire lights her from below.
      new T.Vector3(star[0], star[1] - 3.4, 3.2),
      u.ember.value[0].clone().lerp(u.ember.value[1], 0.5),
      [2, 1, 0].map((i) => u.dye.value[i]),
    );
  const phase = TAU * w.rng();
  let stroke = 0,
    strokeWas = 0,
    ageWas = -1,
    bed = 0,
    grand = 0,
    grandWas = 0,
    view = null,
    lag = null,
    viewWas = null;
  // Egg, star, and how the camera sees them: its place, what it looks at.
  const nest = (t) => {
    const a = 0.1 * t + phase;
    return [side * (3.2 + 0.2 * Math.cos(a)), 0.34 + 0.22 * Math.sin(a) + 0.35 * system.tilt, 0.3];
  };
  const wanted = () => {
    const t = w.time,
      v = w.movement.pose,
      [x, y, z] = nest(t),
      [sx, sy] = star;
    if (omen.value.x > 0) {
      // Low and close: up at her while she rises, then with her to the egg.
      const up = smooth(1.5, 4.5, grand) * smooth(folds + 1.6, folds - 0.6, grand),
        near = smooth(turns - 1.2, turns + 1, grand) * smooth(folds + 0.4, folds - 1.6, grand),
        slow = still ? 0 : 0.5 * Math.sin(0.3 * grand);
      const far = [
        sx + (0.9 + slow) * side,
        sy - 1.2 - 0.6 * up,
        12.8 + 4.55 * up,
        sx + 0.25 * side,
        sy + 0.2 - 0.3 * up,
        0,
      ];
      const beside = [sx + 2.3 * side, sy - 0.6, 15.8, sx + 0.8 * side, sy + 0.05, 0];
      return far.map((q, i) => mix(q, beside[i], near));
    }
    const wide = [
      0.44 * Math.sin(0.071 * t) + 0.19 * v[6],
      0.36 * v[5],
      9.55 + 0.32 * v[7] + system.distance,
      0.31 * v[4],
      0.27 + 0.17 * v[5],
      0,
    ];
    const close = [x - 0.2 * side, y + 0.3, z + 5.0, x - 0.72 * side, y + 0.08, z];
    if (naming() && (age < broken + 1.6 || age > broken + flown + 1)) return wide;
    if (age < 0) {
      // Near the egg while the first light comes; then all that feeds it.
      const k = smooth(0.4, 0.62, warm) * smooth(0.97, 0.86, warm);
      return close.map((q, i) => mix(q, wide[i], k));
    }
    if (age < broken + 1.6) return close.map((q, i) => mix(q, wide[i], 0.54 + 0.38 * smooth(0, broken, age)));
    if (age > broken + flown + 1) return close;
    const s = 0.05 * Math.sin(0.2 * t);
    // Low and close while it goes by, with all of it in sight.
    const near = smooth(3.5, 7.5, age - broken) * smooth(17, 13.5, age - broken) * (still ? 0.4 : 1),
      gone = clamp((age - broken - 5) / 10);
    return [
      sx + (0.5 + s + mix(2.2, -1.6, gone) * near) * side,
      sy + 0.9 - 1.1 * near,
      14.2 + 1.95 * near,
      sx + (0.12 + mix(2.6, -1.5, gone) * near) * side,
      sy + 0.62 + 0.65 * near,
      0,
    ];
  };
  const ready = (goal) => {
    view ??= goal;
    lag ??= goal;
    viewWas ??= goal;
  };
  const at = (list, t) => curve(list, t / step / (list.length - 1));
  w.simulations.push((dt) => {
    const { drive, response } = w.meter,
      hit = 0.65 * response.punch[0] + 0.35 * response.punch[3],
      struck = hit - bed > 0.2;
    bed += (hit - bed) * -Math.expm1(-3 * dt);
    const pace = 0.34 + 0.66 * w.musicActivity;
    ageWas = age;
    strokeWas = stroke;
    grandWas = grand;
    if (omen.value.x > 0) grand += dt;
    else grand = 0;
    if (age < 0) {
      // What she breathes on wakes up sooner.
      if (omen.value.x) warm = Math.min(0.9, warm + 0.13 * dt * u.burst.value.z);
      else warm += dt * pace * (0.03 + 0.024 * drive + 0.03 * response.punch[0]);
      if (warm > 0.93 && (struck || warm > 1.03)) age = ageWas = 0;
    } else {
      age += dt * pace * (0.9 + 0.2 * drive) * (still ? 0.8 : 1);
      warm =
        age < broken + flown
          ? mix(warm, 1, -Math.expm1(-1.4 * dt))
          : 1 - 0.95 * smooth(0, cooled, age - broken - flown);
      if (age > broken + flown + cooled) {
        age = ageWas = -1;
        warm = 0.05;
      }
    }
    stroke += dt * (omen.value.x ? 1 : pace) * (still ? 2 : 2.9) * (1 + 0.35 * drive + 0.5 * response.mass[0]);
    // The camera is on two soft springs, one behind the other.
    const goal = wanted();
    ready(goal);
    viewWas = view;
    const soft = -Math.expm1(-(still ? 0.6 : 1.15) * dt);
    lag = lag.map((q, i) => q + (goal[i] - q) * soft);
    view = view.map((q, i) => q + (lag[i] - q) * soft);
  });
  grip(w, () => {
    const t = age - broken,
      torn = grand > 0.3 && grand < closed - 0.9;
    // No shell to hold: broken and not yet cooled into the next egg, or the star in pieces.
    const bare = age >= broken && !(t > flown - 0.5 && (t - flown + 0.5) / cooled > 0.75);
    return { lines: bare || torn, loops: torn };
  });
  // The corona is stirred wherever the bird comes near the star.
  wingbeats(w, (out) => {
    const t = age - broken;
    if (t < 0 || t > flown - 1) return 0;
    const a = Math.min(route.length - 1.001, t / step),
      i = Math.floor(a);
    if (i < 2) return 0;
    const k = a - i,
      x = side * mix(route[i][0], route[i + 1][0], k),
      y = mix(route[i][1], route[i + 1][1], k),
      z = mix(route[i][2], route[i + 1][2], k);
    if (x * x + y * y + 0.3 * z * z > 30) return 0;
    out.set(star[0] + x, star[1] + y, z);
    return mix(route[i][9], route[i + 1][9], k);
  });
  const brush = (u.brush = uniform(new T.Vector4())),
    wash = (u.wash_ = uniform(new T.Vector3()));
  const world = (row, from) => {
    const place = [side * row[0] + from[0], row[1] + from[1], row[2] + from[2]];
    return { place, way: [side * row[3], row[4], row[5]], up: [side * row[6], row[7], row[8]] };
  };
  w.updates.push((_, fraction) => {
    const now = mix(ageWas, age, fraction),
      t = now - broken,
      home = nest(w.time),
      beat = mix(strokeWas, stroke, fraction);
    // The first two places belong to the egg, the others to the star.
    const list = route.map((row, i) => {
      const from = i < 2 ? home : star;
      const { place, way, up } = world(row, from);
      return [...place, ...way, ...up, ...row.slice(9)];
    });
    const last = list.at(-1);
    bird.group.visible = now >= broken && t < flown;
    const burn = clamp((t - (flown - 3.6)) / 3.6);
    if (bird.group.visible) {
      const row = at(list, t),
        [big, open, deep, lift, look] = row.slice(9),
        up = row.slice(6, 9),
        pull = Math.cos(beat) * deep * open;
      // Every stroke lifts the body and tips it.
      bird.stand(
        along(row.slice(0, 3), up, -0.09 * big * Math.sin(beat - 0.5) * deep),
        along(row.slice(3, 6), up, 0.13 * pull),
        up,
        big * (1 - 0.25 * burn * burn),
      );
      bird.fly(open, beat, deep, 0.12, lift);
      const [across, back, ahead] = bird.axes,
        sum = (x, y, z) => [0, 1, 2].map((i) => across[i] * x + back[i] * y + ahead[i] * z),
        glance = 0.3 * Math.sin(0.9 * t) * (1 - look),
        // Before the star it lays its head to the side, and we see all of it.
        face = [side, 0.16, 0.18],
        rest = sum(glance, -0.16 - 0.12 * pull, 1);
      bird.bend(
        sum(-0.62 * look - 0.3 * glance, (0.72 - 0.14 * pull) * (1 - look), 0.8),
        rest.map((x, i) => mix(x, face[i], look)),
        back.map((x, i) => mix(x, [0, 1, 0][i], look)),
        // The train follows the way that the bird came, and every stroke runs down it.
        (k) =>
          along(
            at(list, Math.max(0, t - 0.8 * k * big)).slice(3, 6),
            up,
            (0.1 + 0.35 * deep) * Math.sin(beat - 1.7 * k) * smooth(0, 0.8, k),
          ),
      );
      bird.own.breath.value = 0.035 * Math.sin(beat);
      bird.own.draft.value.set(0, mix(0.15, 0.5, look), mix(-1, 1, look));
      bird.own.fire.value = 0.5 + 0.35 * w.meter.response.mass[0];
      torch.value.set(
        ...row.slice(0, 3),
        smooth(0, 1, t) * (1 + 0.5 * w.meter.response.mass[0]) * (1 + burn),
      );
      const { heat } = bird.own;
      heat.value.set(burn, 1.3 + 0.3 * w.meter.response.mass[0], mix(0.45, 1, smooth(1, 6, t)), heat.value.w);
      wake.value.forEach((q, i) => q.set(...at(list, Math.max(0, t - 0.075 * i)).slice(0, 3), big));
    }
    // What it does to the light and the loops goes with it, and does not stop dead.
    const gone = smooth(flown, flown + 1.1, t);
    if (bird.group.visible) {
      wash.value.fromArray(at(list, Math.max(0, t - 0.6)));
      brush.value.set(0, 0, smooth(0, 1, t), 1.05 * wake.value[0].w);
    } else if (now >= broken && gone < 1) {
      torch.value.w = 2 * (1 + 0.5 * w.meter.response.mass[0]) * (1 - gone);
      brush.value.z = 1 - gone;
    } else torch.value.w = brush.value.z = 0;
    // The giant: all light and folded wings while the shell is closed, then the whole sky.
    const old = mix(grandWas, grand, fraction),
      open_ = smooth(bursts, bursts + 2.4, old) * smooth(closed - 0.9, folds + 0.2, old);
    u.burst.value.set(
      smooth(0.1, bursts, old) * smooth(closed + 0.6, closed - 0.7, old),
      open_,
      smooth(turns + 0.6, turns + 2.4, old) * smooth(folds, folds - 1, old),
      old,
    );
    giant.group.visible = open_ > 0;
    if (giant.group.visible) {
      const out = smooth(bursts + 0.3, bursts + 3.4, old) * smooth(folds + 2.6, folds, old),
        care = smooth(turns, turns + 2, old) * smooth(folds + 0.8, folds - 0.8, old),
        deep = 0.42 * smooth(5.6, 7, old) * smooth(turns + 0.6, turns - 0.6, old) * (still ? 0.6 : 1),
        wave = 0.62 * beat,
        pull = Math.cos(wave) * deep;
      giant.stand(
        [
          star[0] + (0.15 + 0.35 * care) * side * out,
          star[1] + 0.5 * out - 0.45 * deep * Math.sin(wave - 0.5) * out,
          -1.1 * out,
        ],
        [side * (0.16 + 0.12 * care + 0.05 * Math.sin(0.5 * old)) * out, 0.86, 0.42 + 0.12 * pull],
        [0, 0.5, -0.86],
        mix(2.15, 2.8, out),
      );
      giant.fly(
        mix(0.16, 1, smooth(0, 0.92, out)),
        wave,
        deep,
        -0.16 - 0.1 * care,
        smooth(0.2, 1, out) * (0.6 + 0.12 * Math.sin(0.9 * old) - 0.2 * care),
      );
      // Bowed at first, then she looks far out, and down to her egg.
      const turn = side * mix(-1.25, 1.2, smooth(turns - 0.6, turns + 1.8, old)),
        [sx, cz] = [Math.sin(turn), Math.cos(turn)];
      giant.bend(
        [-0.8 * sx * out, 0.8, 0.16 + 0.5 * (1 - out)],
        [sx, mix(-0.55, 0.1 + 0.1 * Math.sin(0.7 * old), out) - 0.35 * care, cz + 0.1],
        [0.12 * sx, 1, 0.1],
        // The train sweeps to the side that the neck does not lean to.
        (k) => [
          side *
            (1.5 * smooth(0.2, 2, k) - 0.35 + 0.4 * Math.sin(0.6 * old - 1.1 * k) * smooth(0, 1.2, k)) *
            out,
          1 - 0.35 * smooth(0.6, 2.2, k),
          0.3 - 0.45 * smooth(0.3, 2, k) + 0.2 * Math.sin(wave - 1.2 * k) * deep,
        ],
      );
      giant.own.breath.value = 0.04 * Math.sin(1.5 * old);
      giant.own.draft.value.set(0, 0.12, 1);
      giant.own.fire.value = 0.45 + 0.55 * out;
      giant.own.heat.value.x = 0.7 * smooth(folds + 1.6, folds + 3.2, old);
      giant.own.heat.value.y = mix(1.5, 1, out) + 0.2 * w.meter.response.mass[0];
      giant.own.heat.value.z = mix(0.3, 0.55, out);
    }
    core.value = smooth(folds + 0.6, folds + 3.5, old);
    // What the fire leaves goes back to where the egg was.
    const cool = clamp((t - flown + 0.5) / cooled),
      way = smooth(0.05, 0.95, cool);
    let place = home,
      wide = size;
    if (now >= 0 && t > flown - 0.5) {
      place = [0, 1, 2].map((i) => mix(last[i], home[i], way));
      place[1] += 0.9 * Math.sin(Math.PI * way) + 0.2 * (1 - way);
      wide = mix(0.05, size, smooth(0.1, 1, cool)) * smooth(0, 0.06, cool);
    }
    egg.value.set(...place, Math.max(0.001, wide));
    const tremble =
      now < 0 ? 0.22 * smooth(0.55, 0.93, warm) : now < broken ? smooth(0, 1.2, now) : t > flown - 0.5 ? 0 : 1;
    const open = now < broken || t > flown - 0.5 ? 0 : clamp(t / 0.5);
    shell.value.set(warm, tremble, open, Math.max(0, t));
    flight.value.set(
      now >= 0 && t > flown - 0.5 ? 1 - smooth(0.35, 1, cool) : 0,
      now >= 0 && t > flown - 2 ? t - flown + 2 : -1,
      now >= broken && t < flown ? smooth(0, 0.5, t) * (1 - burn) : 0,
      burn * smooth(flown + 1.2, flown - 0.3, t),
    );
    if (!view) ready(wanted());
    const eye = view.map((q, i) => mix(viewWas[i], q, fraction));
    w.view(eye.slice(0, 3), eye.slice(3), 43 + 2 * w.movement.pose[6], 1.45);
  });
  // Where the bird will be, `later` seconds from now.
  const there = { at: new T.Vector3(), size: 0 };
  const ahead = (later) => {
    const t = (age < 0 ? age - Math.max(0, 0.93 - warm) / 0.055 + 1 : age) + later - broken;
    if (t < 0 || t > flown) return null;
    const home = nest(w.time + later),
      a = Math.min(route.length - 1.001, t / step),
      i = Math.floor(a),
      from = i < 2 ? home : star,
      next = i + 1 < 2 ? home : star;
    const [x, y, z] = [0, 1, 2].map((n) =>
      mix((n ? 1 : side) * route[i][n] + from[n], (n ? 1 : side) * route[i + 1][n] + next[n], a - i),
    );
    there.at.set(x, y, z);
    there.size = mix(route[i][9], route[i + 1][9], a - i) * mix(0.4, 1, route[i][10]);
    return there;
  };
  // While her vision is up she crosses the whole star.
  const vision = () => omen.value.x > 0;
  return { trail, bird, giant, ahead, vision, broken: () => u.burst.value.x > 0 };
}
