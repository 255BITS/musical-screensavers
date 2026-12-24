import { Contact, contactGLSL } from './contact.js';
import { uniform } from '../world.js';
import { FLOOR, cast, heart } from './prism-play.js';

// The glass answers what goes into it and what comes out: a ring from the place in
// its face, and a rock on the table. The time course is the recorded knock of
// contact.js; where the faces are and how hard is written here.
export const facing = contactGLSL;

// Inside the triangle of the glass, seen from the front.
const within = (x, y) => y > FLOOR && y < FLOOR + 2.55 && Math.abs(x) < (1.47 * (FLOOR + 2.55 - y)) / 2.55;

export function knocks(w, models, seed) {
  const touch = (w.touch = new Contact(models, seed, w.uniforms));
  const rock = (w.uniforms.rock = uniform(0));
  const was = new Int8Array(cast).fill(-1),
    at = [0, 0, 0.95];
  const cues = { vn: 0.5, vt: 0.4, tilt: 0.1, spin: 0.4, size: 0.9, g: 12 };
  let answer = null,
    blow = null,
    slot = -1,
    since = 0,
    count = 0,
    free = 0;
  const strike = (x, y, strength, t, speed) => {
    at[0] = x;
    at[1] = y;
    answer = touch.knock('glass' + (count++ % 24), cues, answer ?? undefined);
    return touch.mark(at, strength, cues.size, answer, speed, t);
  };
  return {
    dispose: () => touch.dispose(),
    // Bird k is here now, this large: has it crossed a face? The white bird is
    // large and strikes with its beak, and the glass tips under it.
    pass(k, p, size, t) {
      const reach = k === 7 ? 0.5 * size : 0;
      const now = size > 0 ? +within(p[0] + reach, p[1]) : -1;
      if (now >= 0 && was[k] >= 0 && now !== was[k]) {
        const x = p[0] + reach;
        if (k === 7 && now === 1 && p[0] < heart[0]) {
          slot = strike(x, p[1], 0.08, t, 1.5);
          blow = answer;
          answer = null;
          since = t;
        } else if (t >= free) {
          // One small ring at a time.
          free = t + 0.45;
          strike(x, p[1], 0.01 + 0.008 * size, t, 2.2);
        }
      }
      was[k] = now;
    },
    flare(face, strength) {
      const t = touch.t;
      if (t < free) return;
      free = t + 0.6;
      strike(face[0], face[1], strength, t, 2);
    },
    step(time) {
      touch.step(time, w.foresight.calm);
      // The time course of the tip is the recorded knock's.
      rock.value = slot < 0 ? 0 : 0.07 * touch.read(slot, (time - since) / blow.duration, 0) * (w.foresight.calm ? 0.33 : 1);
    },
  };
}
