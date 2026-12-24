import * as T from 'three';

// Everyone at the ball. A pair is a lady (even) and a gentleman (odd), and the
// first pair is the one seen near.
export const pairs = 25,
  guests = 2 * pairs;
// Three more of the same kind: the jelly the ball is in, the lamp and the moon.
export const great = guests,
  lamp = guests + 1,
  moon = guests + 2,
  cast = guests + 3;
// What is known about each: see `guest` in moonbell-gown.js.
export const facts = 9;
// The ballroom, in units of about a yard. Its floor is at height 0.
export const wide = 11,
  high = 3.3;
export const ground = -4.7;
// Light that adds up, and may also hide what is behind it.
export const veil = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
};
