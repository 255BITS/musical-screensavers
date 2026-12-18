import { loadCue, project } from '../src/transport/inertia.js';
import { exchange } from '../src/transport/links.js';
import { generator } from '../src/transport/nibs.js';

// Fourier coefficients of a stroke. Its vertical density controls the
// harmonic levels, its horizontal projection controls their phases.
// Keep the fundamental common so every glyph can play a tuned note.
export function instrument({ mark }) {
  if (!mark.xy.length) throw Error('Cannot sound an empty mark');
  const { xy } = mark;
  return Array.from({ length: 11 }, (_, k) => {
    let r = 0,
      i = 0;
    for (let j = 0; j < xy.length; j += 2) {
      const v = 2 * Math.PI * (k + 1);
      r += Math.cos(v * xy[j + 1]);
      i += Math.sin(v * xy[j]);
    }
    return [(2 * r) / xy.length, (2 * i) / xy.length];
  });
}

// Both recordings listen to the centre and extent of the printed
// word after the same neighbour exchanges as the live player.
export function resonance(body, spot, dt) {
  exchange(body, spot.height);
  project(body, spot);
  const { cue } = loadCue(body, spot.height, dt);
  return generator('resonance').run(cue, body.row + 761, new Float32Array(8));
}
