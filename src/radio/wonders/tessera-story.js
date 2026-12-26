import { mix, smooth } from '../../random.js';
import { high } from './tessera-tiles.js';
import { eyes } from './tessera-forms.js';

// So many small tiles go into the width of a large one, and into its height.
export const nest = 8;
// Which small tile is the eye, or the brightest spot, of the large animal.
export const seatOf = (name) => {
  const [x, y] = eyes[name],
    home = [2 * Math.round((nest * x) / 2), 2 * high * Math.round((nest * y) / (2 * high))];
  // The small tiles are shifted a little, so that one lies right there.
  return { at: [x, y], home, slip: [home[0] - nest * x, home[1] - nest * y] };
};
// Seconds of one round. The one we follow leaves the wall and crosses the open sky. A wall
// of its own kind closes behind it, and from further off some of that wall is a larger
// animal. When it stands there whole, without an eye, the one we follow flies home and is
// the eye. Gold runs through the large one, it stirs, and leaves the wall.
export const swap = 5.2,
  whole = 14.8,
  dive = 16.6,
  landed = 18.6,
  round = 22.4;
const large = 2.6; // the size of the large animal when we see it whole

// Let the smaller animal settle in its socket and the gold reach the far
// edge. The next trip into the sky can wait for a new phrase.
export function nextPhase(phase, step, activity) {
  const next = phase + step * mix(0.62, 1, activity);
  return activity < 0.5 ? Math.min(next, Math.max(phase, round - 0.4)) : next;
}

// size: of the large animal. middle: 1 while the empty seat is in the middle of the picture.
// open: how far the wall has gone. seen: how far from the seat the large animal has come out.
export function wallAt(phase) {
  if (phase < swap)
    return { size: large * (1 + 0.02 * phase), middle: 0, open: smooth(0.4, 4.7, phase), seen: 1 };
  return {
    size: Math.exp(mix(Math.log(nest * 0.72), Math.log(large), smooth(10.6, 14.6, phase))),
    middle: 1 - smooth(11.6, 14.4, phase),
    open: 1 - smooth(6.6, 9, phase),
    seen: smooth(12.3, 15.4, phase),
  };
}
// How free the one we follow is: 0 in its place, 1 in the air.
export const freedAt = (phase) =>
  phase >= landed ? 0 : Math.min(smooth(0, 3.4, phase), smooth(landed, dive, phase));
