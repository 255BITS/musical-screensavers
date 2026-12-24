// The title is one more run of dominoes: little ones, set up on the rosewood
// behind the picture in the shape of its letters. A wave topples them in the
// order of writing and each lays its ivory face into its own place. When the
// song is over they get up again and are gone into the table.
import * as T from 'three';
import { inscribe, readable } from '../words.js';
import { clamp, mix, smooth } from '../../random.js';
import { WIDE } from './domino-fall.js';

export const LETTERS = 4096;
// Little dominoes to one em, and the texels of the drawn words to one em.
const cells = 11,
  texels = 56;
// The clear stretch of table: right of the tower, left of the end of the line.
const middle = 35,
  room = 46;

// Where the little dominoes stand: [x, y in ems, pen order].
export function places(data, w, h, width, high) {
  const out = [],
    step = 1 / cells;
  const sample = (x, y, c) => {
    const i = Math.floor((x + 0.35) * texels),
      j = Math.floor((high / 2 + 0.32 - y) * texels);
    return i < 0 || j < 0 || i >= w || j >= h ? 0 : data[4 * (j * w + i) + c] / 255;
  };
  for (let y = 0.32 - high / 2 + step / 2; y < 0.32 + high / 2; y += step)
    for (let x = step / 2; x < width && out.length < LETTERS; x += step) {
      // Ink where most of the little square is inked.
      let ink = 0;
      for (const [a, b] of [
        [0, 0],
        [-0.3, -0.3],
        [0.3, -0.3],
        [-0.3, 0.3],
        [0.3, 0.3],
      ])
        ink += sample(x + a * step, y + b * step, 0) > 0.49;
      if (ink >= 3) out.push([x, y, sample(x, y, 2)]);
    }
  return out;
}

export function writing(w, { game, run, from, seats, kinds, poses, front, rear, fields }) {
  const u = w.uniforms;
  const hand = run[0].x < 0 ? 1 : -1;
  const a = new T.Vector3(),
    b = new T.Vector3(),
    up = new T.Vector3();
  let set = [],
    drawn,
    em = 4,
    deep = 5.2,
    base = -40;
  const words = inscribe(w, 'domino', {
    rows: 2,
    longest: 18,
    seen(state) {
      const { now, wait, hunt } = game;
      // Seen from above, while no great moment is coming.
      if (wait || hunt || !now || now.act === 'run') return 0;
      // To begin, the camera has to have arrived; a sway afterwards is nothing.
      if (w.camera.position.y < (state.live ? 70 : 110)) return 0;
      const wide = words.box.x * em;
      a.set(middle * hand - wide / 2, 0, base);
      b.set(middle * hand + wide / 2, 0, base);
      return readable(w.camera, a, b, up.set(0, 0, -deep));
    },
  });
  const at = (k) => 4 * (from + k);
  w.updates.push(() => {
    const { x: enter, y: exit, z: there } = u.wordsTake.value;
    const map = u.wordsMap.value;
    const shown = there > 0 && map.image.width > 1;
    if (shown && map !== drawn) {
      drawn = map;
      const { x: width, y: high, z: rows } = words.box;
      em = Math.min(4.4, room / Math.max(1, width));
      // The table is seen at a slant: letters are set deeper than they are wide.
      deep = 1.3 * em;
      base = rows > 1 ? -42.5 : -39.5;
      set = places(map.image.data, map.image.width, map.image.height, width, high);
      set.forEach(([x, y, order], k) => {
        const i = at(k);
        seats.image.data.set([middle * hand + (x - width / 2) * em, 0, base - y * deep, 0], i);
        // Ivory, no two quite alike.
        const tone = 0.82 + 0.18 * ((k * 0.618) % 1);
        for (const t of [front, rear]) t.image.data.set([255 * tone, 236 * tone, 196 * tone, 0], i);
        poses.image.data.set([0, 0, 0, 0.25], i);
        set[k] = [x / width, y, order];
      });
      seats.needsUpdate = front.needsUpdate = rear.needsUpdate = true;
    }
    const count = shown ? set.length : 0;
    for (const g of fields) g.instanceCount = from + count;
    if (!count) return;
    const step = em / cells;
    for (let k = 0; k < count; k++) {
      const [along, , order] = set[k],
        i = at(k);
      // Set up from the left, toppled in the order of writing, and up again.
      const born = smooth(0, 0.06, enter - 0.16 * along) * (1 - smooth(0, 0.3, exit - 0.6 - 0.1 * along));
      const down = clamp((enter * 1.12 - 0.2 - 0.75 * order) / 0.1);
      const rise = clamp((exit * 1.5 - 0.5 * order) / 0.45);
      const fall = down * down * (1 - rise);
      poses.image.data[i] = poses.image.data[i + 1];
      poses.image.data[i + 1] = mix(0, Math.PI / 2, fall);
      poses.image.data[i + 2] = down > 0 && down < 1 ? 0.5 : 0;
      // size, height, depth, width: a small cube that lies down into one cell.
      kinds.image.data.set([step * born, 0.54, 1.3, 1.04], i);
    }
    kinds.needsUpdate = poses.needsUpdate = true;
  });
  return Math.ceil((from + LETTERS) / WIDE);
}
