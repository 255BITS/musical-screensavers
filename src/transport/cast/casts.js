// Which hand writes the title of each scene. Every family file exports casts
// by scene name; see README.md in this folder for what a cast can use.
import { space } from './space.js';
import { nights } from './nights.js';
import { living } from './living.js';
import { reef } from './reef.js';
import { kinetic } from './kinetic.js';
import { sculpture } from './sculpture.js';
import { optics } from './optics.js';
import { hearths } from './hearths.js';
import { seasons } from './seasons.js';
import { wonders } from './wonders/index.js';

export const casts = {
  ...space,
  ...nights,
  ...living,
  ...reef,
  ...kinetic,
  ...sculpture,
  ...optics,
  ...hearths,
  ...seasons,
  ...wonders,
};

export const defaults = {
  face: 'groove',
  upper: false, // set the whole title in capitals
  tracking: 0, // ems added between letters
  size: 1, // 1 = 58 css px per em at 720p
  align: 0.5, // rows and perch: 0 start, 0.5 centre, 1 end
  tilt: 0, // radians, counter-clockwise
  arc: 0, // radians each end turns away from the middle, + is a hill
  perch: 0, // letter height as a share of the scene's perch, 0 = never sit on it
  rise: 1, // pace of the entrance, the pause and the exit
  hold: 1.5,
  fall: 1,
  press: 0.5, // how hard the words push on the picture
  twist: 0, // -1..1, swirl in that push
  wake: 'chronos',
  motes: 0,
  // Without its own shader a title is a clean strand of its scene.
  body: `vec4 body(Ink i) {
    vec3 normal = relief(i, .8);
    vec4 c = strand(i.i * 5., i.s * .5 + i.i * .3, i.n);
    vec3 col = vivid(c, .7) * (.7 + .5 * normal.y) + shine(normal, lamp(i), 30.) * .5;
    float a = solid(i, 0.) * written(i, uEnter, 3.) * (1. - ramp(0., .8, uExit));
    return vec4(col * a, a);
  }`,
  under: `vec4 under(Ink i) {
    float a = .6 * halo(i, .1) * written(i, uEnter, 3.) * (1. - ramp(0., .8, uExit));
    return vec4(uBed * .2 * a, a);
  }`,
};
