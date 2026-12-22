import { clamp, mix, random, smooth, TAU } from '../random.js';
import { lake } from '../weather.js';
import { clockHands, countdown } from './calendar.js';
import { lane } from './lane.js';
import { city } from './midnight-city.js';
import { radius, skyClock } from './midnight-dial.js';
import { climbs, flock, follow, row } from './midnight-flock.js';
import { hues, night, shells } from './midnight-shells.js';
import { apex, breaks, dial, stand, tower } from './midnight-tower.js';
import { frame, stage, titles } from './stage.js';

const { sin, cos } = Math;
const never = 1e9,
  show = 11; // seconds of finale once the clock in the sky lets go

// The windows of the town count down. At midnight the clock tower takes off,
// becomes the first firework, and the twelve strokes are twelve shells: a
// clock across the whole sky, over its own reflection.
export function midnight(models, seed, showTitle, edition) {
  const day = edition.phase === 'day';
  const w = stage(models, seed, edition, {
    sky: 0x56689f,
    fill: 0x3a2452,
    light: 0xf3bd86,
    dir: [0.34, 0.5, 0.8],
    fog: 0x0a0b1e,
    fade: [24, 40],
    fields: { swell: 16 },
  });
  w.uniforms.villageRow = w.uniforms.skylineRow;
  w.titleHalo = 0.5;
  const rng = random(seed ^ 14078);
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const fire = shells(w);
  night(w);
  const rocket = tower(w);
  const muster = follow(w);
  const town = city(w, rng);
  const face = skyClock(w);
  lake(w, { level: 0, z: 8, depth: 38, waves: 0.8, tint: 0x02040b, gleam: 1.75 });
  w.clarity.value = 0.5;
  w.mirrorScale = 0.5;
  w.bloom = 0.2;
  w.exposure = 1.02;

  const forced = MIDWINTER_QA && globalThis.midwinterOmen;
  const golden = [1, 0.5, 0.11];
  let round = 0,
    act = day ? 'rest' : 'count',
    left = 9,
    ticked = 0, // when the last number came
    zero = never, // midnight
    hours = 0,
    struck = 0,
    met = never, // when the hands meet
    falls = never, // when the clock in the sky lets go
    rested = 0,
    wanted = false,
    rare = Boolean(forced),
    last = -9,
    volley = 0,
    finale = 0;
  const say = { words: day ? null : '9', spell: day ? 0 : 1, dance: 0, all: 0, sleep: 0, tint: golden };
  const cascade = (at) => w.models.nets.cascade.sample(rng, 0.22, at);
  const v = cascade();

  function count(t, n) {
    act = 'count';
    left = n;
    ticked = t;
    wanted = false;
    zero = met = falls = never;
    hours = 0;
    fire.clear();
  }
  function launch(t) {
    act = 'sky';
    zero = t;
    hours = 0;
    met = falls = never;
    finale = 0;
    fire.clear();
  }
  // One of the last evenings of the old year ends for real.
  const last5 = () =>
    !day &&
    w.date.getMonth() === 11 &&
    w.date.getDate() === 31 &&
    w.date.getHours() === 23 &&
    w.date.getMinutes() > 56;

  // Two fans of comets from the quay, the same on either side.
  function fans(t, out, size, ink) {
    for (const s of [-1, 1])
      fire.fire(t, [s * out, 0.7, -10.2], {
        size,
        style: 5,
        ink: ink % hues,
        life: 2.7,
        power: 0.6,
        light: 0.25,
      });
  }
  // One chord of the finale: low, middle and high at once, the high one double.
  function chord(t, k) {
    cascade(v);
    const s = k % 2 ? 1 : -1,
      ink = k * 3 + round;
    fans(t, [9.5, 14, 11.5][k % 3], 8.5 + v[0], ink + 1);
    if (k % 4 === 0) {
      fire.fire(t, apex, { size: 13, style: 2, ink: 7, life: 5.4, power: 1.15, light: 0.42 });
      fire.fire(t, apex, { size: 7.5, style: 0, ink: ink + 2, life: 3, power: 1.1, light: 0.3 });
      return;
    }
    const at = [s * (7.5 + 2 * v[1]), 12 + 1.4 * v[2], -13];
    fire.fire(t, at, { size: 9.6, style: 0, ink, life: 3.8, power: 1.1, light: 0.4 });
    fire.fire(t, at, {
      size: 5.4,
      style: k % 3 === 0 ? 3 : 0,
      ink: ink + 4,
      life: 3.2,
      power: 1.1,
      light: 0.25,
    });
    fire.fire(t, [-s * (11.5 + 1.5 * v[3]), 7.4 + v[4], -14], {
      size: 7,
      style: k % 3 === 1 ? 2 : 0,
      ink: ink + 5,
      life: 3.6,
      light: 0.35,
    });
  }

  function salvo(t, strong) {
    cascade(v);
    const calmer = w.caption > 0.05;
    const side = volley++ % 2 ? 1 : -1;
    const wide = calmer ? -5 - 6 * clamp(0.5 + 0.5 * v[4]) : side * (3 + 8 * clamp(0.5 + 0.5 * v[4]));
    const style = volley % 5 === 3 ? 2 : volley % 7 === 5 ? 3 : volley % 3 === 1 ? 1 : 0;
    fire.fire(t, [wide, 9.5 + 2.6 * v[5], -13 + 1.5 * v[1]], {
      size: (style === 2 ? 8 : 6.4) + 1.1 * v[2] + 1.1 * strong,
      style,
      ink: Math.floor(clamp(0.5 + 0.5 * v[3], 0, 0.999) * hues),
      life: style === 2 ? 4.4 : 2.7,
      power: calmer ? 0.7 : 1,
      light: 0.6,
    });
    if (volley % 3 === 0) fans(t, 11.5 + v[6], 6.6, volley);
  }

  w.simulations.push((dt, air, t) => {
    const beat = air.accent.fresh;
    const final = countdown(w.date);
    if (final !== null) {
      // The true last minute of the year.
      act = 'final';
      Object.assign(say, { words: String(final), spell: 1, dance: 0, all: 0, sleep: 0, tint: golden });
      town.set(t, dt, say);
      return;
    }
    if (t < 0.05 && day && w.date.getHours() === 0 && w.date.getMinutes() === 0) launch(t);
    if (act === 'final') act = 'rest';
    if (act === 'count') {
      const gap = t - ticked;
      if (gap > 1.12 || (gap > 0.78 && beat)) {
        ticked = t;
        if (--left === 0) {
          round++;
          launch(t);
        }
      }
      Object.assign(say, {
        words: String(Math.max(left, 1)),
        spell: 1,
        dance: 0,
        all: 0,
        sleep: 0,
        tint: golden,
      });
    }
    if (act === 'sky') {
      const z = t - zero;
      say.sleep = z < breaks + 0.1 ? 1 : 0;
      say.spell = say.dance = say.all = 0;
      if (z > breaks + 0.3) say.all = 0.34;
      if (z > 1) say.words = '';
      if (z >= breaks && last < zero) {
        last = t;
        fire.fire(t, apex, { size: 11.5, style: 0, ink: 0, life: 3.4, power: 1.25, light: 0.55 });
        fire.fire(t, apex, { size: 8.2, style: 0, ink: 6, life: 3, power: 1.2, light: 0.3 });
        fire.fire(t, apex, { size: 9.5, style: 2, ink: 7, life: 5, power: 1, light: 0.4 });
        struck = t + 0.75;
      }
      if (rare && z > breaks) {
        // Every tower that follows breaks in its own colour.
        while (hours < flock.length && z > flock[hours][2] + climbs) {
          const [x, , , top] = flock[hours];
          fire.fire(t, [x, top, row], {
            size: 6.4,
            style: hours % 3,
            ink: hours * 3 + 1,
            life: 3.6,
            power: 1.2,
          });
          hours++;
        }
        if (met === never) met = zero + flock.at(-1)[2] + climbs + 0.6;
        if (falls === never && t > met + 3.6) falls = t;
      } else if (z > breaks + 1 && hours < 12 && ((beat && t - struck > 0.34) || t - struck > 0.62)) {
        struck = t;
        hours++;
        const a = (TAU * hours) / 12,
          big = hours % 3 === 0;
        fire.fire(t, [apex[0] + radius * sin(a), apex[1] + radius * cos(a), apex[2]], {
          size: big ? 2.25 : 1.75,
          style: 4,
          ink: hours === 12 ? 7 : (hours * 5 + round) % hues,
          life: 60,
          power: 1.15,
          slot: hours - 1,
          light: 1.5,
        });
        if (big) fans(t, 15 - hours * 0.7, 6 + hours * 0.2, hours);
        if (hours === 12) met = t + 1.7;
      }
      if (t > met) {
        // The year stands in the windows, and everybody is up.
        Object.assign(say, {
          words: String(edition.year),
          spell: 1,
          dance: 0.3,
          all: 1,
          tint: [1, 0.58, 0.2],
        });
        if (falls === never && !rare && t > met + 4.4) falls = t;
        // The finale: chords at the sides while the clock hangs there, then
        // the whole sky.
        const gap = t - last;
        if (t < falls + show - 1.5 && (gap > 1.45 || (gap > 1.05 && beat))) {
          last = t;
          if (t < falls) {
            const s = ++volley % 2 ? 1 : -1;
            cascade(v);
            fire.fire(t, [s * (12 + 1.5 * v[1]), 7.4 + 1.6 * v[2], -13], {
              size: 5.8 + 0.6 * v[4],
              style: volley % 3 === 0 ? 2 : 0,
              ink: volley,
              life: 2.9,
              light: 0.6,
            });
            fans(t, 13.5, 6.5, volley);
          } else chord(t, finale++);
        }
      }
      if (t > falls + show) {
        act = 'rest';
        rested = t;
      }
    } else if (act === 'rest') {
      const age = t - rested;
      Object.assign(say, { words: null, spell: Math.max(0, 1 - 0.3 * age), dance: 1, all: 0.25, sleep: 0 });
      if (beat && t - last > (calm ? 3 : 1.25) - 0.5 * air.level) {
        last = t;
        salvo(t, air.accent.strength);
      }
      if (!last5() && ((wanted && age > (day ? 17 : 8)) || age > 21)) {
        rare = Boolean(forced) || !rare;
        count(t, 10);
      }
    }
    town.set(t, dt, say);
  });

  const write = titles(
    w,
    day
      ? [
          ['To new', 'Beginnings'],
          ['Here we', 'Go!'],
          ['The year', 'is ours'],
          ['Hello', String(edition.year)],
          ['A fresh', 'Start'],
        ]
      : [
          ['Almost', 'Midnight'],
          ['See you in', String(edition.year)],
          ['Make a', 'Wish'],
          ['One last', 'Dance'],
          ['Counting', 'the Stars'],
        ],
    {
      y: 0.735,
      width: 0.372,
      ready: () => {
        wanted = true;
        // On the day itself the wish belongs to the party, not to the count.
        return (
          act === 'final' ||
          (day ? act === 'rest' && w.uniforms.clock.value - rested < 3 : act === 'count' && left > 7)
        );
      },
    },
  );
  w.perch = lane(w, { at: 0.16, tall: 0.115 });

  let near = 0;
  w.updates.push((t) => {
    const a = w.movement.pose;
    write(t);
    const z = act === 'sky' ? t - zero : -1;
    const built = act === 'sky' ? clamp((t - falls - show + 3) / 3.4) : 1;
    // The hands race to twelve while the windows count, then tell the time.
    const turns = clockHands(w.date);
    if (act === 'count') {
      const pace = clamp(t - ticked);
      const still = left - smooth(0.05, 0.6, pace) + 1;
      const togo = Math.max(0, still);
      turns[1] = (-TAU * togo) / 60;
      turns[0] = turns[1] / 12;
      turns[2] = -TAU * togo;
    } else if (z >= 0 && z < breaks) turns.fill(0);
    const strain = act === 'count' ? smooth(3, 0, left) : 0;
    const at = rocket.pose(t, z, built, turns, strain);
    const burning = z > 0 && z < breaks;
    fire.torch.at.set(at[0], Math.max(0.5, at[1] - 0.6), at[2] + 1.4, burning ? 1.5 * Math.min(1, 3 * z) : 0);
    if (falls < t) fire.letGo.value = t - falls + 0.001;

    const swept = smooth(met - 1.4, met, t);
    const settle = t > met ? 0.05 * Math.exp(-4 * (t - met)) * sin(19 * (t - met)) : 0;
    const seen = act === 'sky' && !rare ? hours + (hours < 12 ? smooth(0, 0.3, t - struck) - 1 : 0) : 0;
    face.set(
      seen,
      -0.78 * (1 - swept * swept) + settle,
      1.95 * (1 - swept) - settle,
      Math.max(0, fire.letGo.value),
    );
    if (t > falls + 4) face.x = 0;
    muster.set(Number(rare && act === 'sky'), built);

    // One slow breath back when it goes up, so that the sky and its mirror fit.
    const wide =
      act === 'sky' ? smooth(0.35, 3.3, z) * (1 - smooth(falls + show - 3.4, falls + show + 0.6, t)) : 0;
    near = wide;
    const sway = calm ? 0.2 : 1;
    const yaw = sway * (0.05 * a[4] + 0.03 * sin(t * 0.133)) * (1 - 0.5 * wide);
    const dist = mix(19.4 + 0.7 * a[6], 21.5, wide);
    const lift = mix(2.35 + 0.4 * a[5] * sway, 2.15, wide);
    const kick = calm || !burning ? 0 : 0.035 * Math.exp(-0.9 * z);
    frame(
      w,
      [dist * sin(yaw) + kick * sin(83 * t), lift + kick * sin(97 * t), dist * cos(yaw)],
      [0.25 * a[7] * sway, mix(4.15, 4.2, wide) + 0.12 * a[8] * sway, 0],
      mix(33.4 + 0.5 * a[7], 47.5, wide),
      0,
      1.619,
    );
    w.focus = dist;
    w.aperture = 0;
  });
  w.hero = () =>
    near > 0.6 && !rare
      ? { at: apex, radius: radius * 1.05, normal: [0, 0, 1] }
      : { at: [stand[0], dial.y, 1.15], radius: dial.radius, normal: [0, 0, 1] };
  return w;
}
