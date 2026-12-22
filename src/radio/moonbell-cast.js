import * as T from 'three';

// The places in the lists of the moonbell scene: the golden jelly, the ring of
// small ones, and the soloist.
export const golden = 0,
  ring = 14,
  solo = 15;
// Points along the scarf.
export const scarf = 32;
export const ground = -4.7;
// Light that adds up, and may also hide what is behind it.
export const veil = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
};
