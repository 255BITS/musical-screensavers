import * as T from 'three';
import { gradual } from '../gradual.js';
import { world, uniform } from '../world.js';
import { playerInset, portraitCard } from '../greetings.js';
import { inscription } from '../inscription.js';
import { listen, verseIndex } from '../score.js';
import { random, smooth, clamp } from '../random.js';
import { catalog } from './catalog.js';
import { Movement } from './direction.js';
import { countdown, greetingFor } from './calendar.js';

// All three local networks share a single forward pass with the weather,
// lettering and any water. Directors and the model behind the seal are
// also local to this production.
export const stage = gradual(function* (models, seed, edition, options) {
  const { fields, motif } = catalog[edition.name];
  for (const name of [motif, edition.name]) {
    models.nets[name];
    yield;
  }
  const w = yield* world.steps(models, {
    ...options,
    seed,
    fields: {
      veil: 8,
      ...Object.fromEntries(fields.map((name) => [name, 16])),
      ...options.fields,
      ...(edition.days === null ? {} : { lace: 16 }),
    },
  });
  // Generic practical lights sample the village field. A set without a
  // village can borrow its own first local field for those fixtures.
  w.uniforms.villageRow ??= w.uniforms[fields[0] + 'Row'];
  w.date = new Date();
  w.holiday = edition;
  w.special = edition.phase === 'day';
  w.emblem = models.nets[motif].table();
  w.bloom = 0.135;
  const movement = (w.movement = new Movement(models.nets[edition.name], seed));
  w.uniforms.action = uniform(new T.Vector4());
  w.uniforms.tempo = uniform(0);
  w.uniforms.lift = uniform(0);
  w.uniforms.celebrate = uniform(Number(w.special));
  w.simulations.push((dt, air) => movement.step(dt, air));
  w.updates.push(() => {
    const v = movement.pose;
    w.uniforms.action.value.set(v[8], v[9], v[10], v[7]);
    w.uniforms.tempo.value = movement.tempo;
    w.uniforms.lift.value = movement.lift;
  });
  return w;
});

// A title occupies a reserved side of the composition. Start with the
// date, then alternate with brief lines chosen from the verse generator.
// A set with a story of its own says when it is `ready` for the next line, and
// may take them at a quicker `pace`.
// On a tall screen the title stands on the ground, or `above` in the sky where
// the ground is too pale for it. On a wide one a set may `place` it elsewhere.
export function titles(
  w,
  lines,
  { side = 1, y = 0.55, width = 0.441, ready = () => true, above = false, pace = 1, place } = {}
) {
  const rng = random(w.seed ^ 0x81d363);
  if (w.holiday.days === null) return () => 0;
  const recent = [];
  let words,
    last,
    next = 0,
    onset,
    span,
    index = 0;
  const write = inscription(w, () => words);
  w.letterBox = new T.Vector4(0, 0, 0, 0);
  return (t) => {
    const active = w.holiday.name === 'midnight' ? countdown(w.date) : null;
    w.countdown = active;
    if (t >= next && (index === 0 || ready())) {
      const v = (w.take.verse = listen(w.models.nets.verse, rng, w.air.phrase.sound));
      if (index % 2 === 0) last = null;
      else {
        const choices = lines.filter((pair) => !recent.includes(pair));
        last = choices[verseIndex(v, choices.length)];
        recent.unshift(last);
        recent.length = Math.min(2, Math.max(0, lines.length - 2), recent.length);
      }
      span = pace * (15.96 + 2.27 * v[6]);
      onset = index === 0 ? t - (w.special ? 0.139 : 0.089) * span : t;
      next = t + 25.1 + 4.6 * v[11] + 4.9 * w.movement.pose[7];
      index++;
    }
    const q = active !== null ? 0.435 : (t - onset) / span;
    // Finish the camera move before the next line starts. Ease out of
    // the wide shot only after the last strokes have cleared.
    w.roam = smooth(0.578, 0.942, q) * (1 - smooth(next - 4.86, next, t));
    if (w.holiday.name === 'midnight' && w.date.getDate() === 31 && w.date.getHours() === 23) {
      const seconds = w.date.getMinutes() * 60 + w.date.getSeconds() + w.date.getMilliseconds() * 0.001;
      w.roam *= 1 - smooth(3534, 3540, seconds);
    }
    words = last && active === null ? { heading: last[0], script: last[1] } : greetingFor(w.holiday, active);
    const aspect = w.camera.aspect;
    const portrait = aspect < 1.21;
    const inset = playerInset(w.viewer);
    const scale = portrait
      ? Math.min(0.86, 0.518 / aspect)
      : Math.min(width, (inset ? 0.88 : 0.902) / aspect);
    const card = portrait && portraitCard(aspect, scale, 0.17, inset);
    if (card && above) {
      card.y = 0.965 - card.height * 0.5;
      card.shiftY = -0.04;
    }
    const state = write(
      t,
      q,
      side,
      portrait
        ? card
        : place?.() ?? {
            x: 0.5 + side * Math.min(0.247, 0.475 / aspect),
            // Keep the top lane clear even when the animal stands up.
            y: inset && w.holiday.name === 'woodchuck' ? 0.485 : y,
            width: scale,
            height: scale * aspect * 0.625,
          },
      active > 1 ? greetingFor(w.holiday, active - 1) : null
    );
    if (state.reveal > -0.239 && state.fade > 0.001)
      w.letterBox.set(state.x, state.y, state.width, state.height);
    else w.letterBox.set(0, 0, 0, 0);
    if (MIDWINTER_QA)
      w.titleState = { ...state, words: words.heading + ' ' + words.script, writingAt: onset + 0.266 * span };
    w.caption = state.balance;
    return state.balance;
  };
}

// Two independent phrase clocks keep the camera from retracing the
// action. Vantage supplies a travelling shot. The local director pulls
// it toward the current performer. Retain extra headroom on tall screens.
export function travel(w, t) {
  const v = w.take.shot,
    d = w.movement.pose;
  const amount = (w.roam ?? 1) * smooth(1.62, 7.36, t) * (0.71 + 0.29 * smooth(0.79, 1.58, w.camera.aspect));
  return {
    close: amount * smooth(0.16, -0.673, 0.72 * v[6] + 0.28 * d[6]),
    side: amount * (0.8 * v[4] + 0.2 * d[4]),
    rise: amount * (0.82 * v[5] + 0.18 * d[5]),
  };
}

// Animate the lens instead of sliding the set. This preserves parallax
// and gives the mirrored camera the same off-axis projection.
export function frame(w, eye, focus, fov, offset = 0, portraitWidth = 1.19) {
  const c = w.camera,
    a = c.aspect;
  const fw = 1000 * a;
  const narrow = a < 1.21;
  // The hat and burrow share very little sky on a square phone. Pull
  // back with the original camera move while the greeting is in view.
  const room =
    narrow && w.holiday.name === 'woodchuck'
      ? smooth(0.63, 0.95, a) * smooth(0.162, 0.23, w.captionArea?.shiftY ?? 0)
      : 0;
  const fit = portraitWidth * (1 + room * 0.42 * (w.caption ?? 0));
  const lens = (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, fit / a));
  w.look(eye, focus, clamp(lens, 18, 92));
  const lift = 1000 * ((w.captionArea?.shiftY ?? 0.162) - 0.162);
  const rise = narrow ? (109 + 21 * smooth(1.21, 0.75, a) + lift + 13 * room) * (w.caption ?? 0) : 0;
  c.setViewOffset(fw, 1000, narrow ? 0 : fw * offset * Math.min(1, 1.89 / a), rise, fw, 1000);
}
