import { studio } from './stage.js';
import { gradual } from '../gradual.js';
import { frills, threads, wear } from './moonbell-gown.js';
import { floor, lights } from './moonbell-hall.js';
import { sea } from './moonbell-sea.js';
import { Tale } from './moonbell-tale.js';

// A moon jelly turns into a ball gown. Another puts itself above it as a hat,
// with long bright hair, and she curtsies, and there is nobody in the gown. An
// empty tailcoat asks her to dance. Then the whole sea comes to the ball. Seen
// from above the pairs dance in stars and rings, and in the end in the four
// rings that every moon jelly wears: the room is inside one. It turns to the
// moon, and the moon answers, for that is a jelly as well.
export const moonbell = gradual(function* (models, seed) {
  const w = studio(models, seed, 'moonbell', { bloom: 0.13, exposure: 0.95 });
  w.palette([0x3067ef, 0x36f7e7, 0xff8f7a], [0x6043f8, 0x4fe8ff, 0xff7fa8], [0x1d8ff7, 0xa9b8ff, 0xff6f9c]);
  yield;
  const tale = new Tale(w, models, seed);
  yield;
  sea(w);
  const mirror = wear(w);
  yield;
  threads(w);
  frills(w);
  yield;
  const room = [mirror, ...floor(w)];
  lights(w);
  w.updates.push((_, fraction) => {
    tale.show(fraction);
    for (const mesh of room) mesh.visible = tale.inside;
  });
  w.hero = () => tale.hero();
  const { dispose } = w;
  w.dispose = () => {
    tale.chart.dispose();
    dispose?.call(w);
  };
  return w;
});
