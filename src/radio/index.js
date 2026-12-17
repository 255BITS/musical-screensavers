import { manta, cuttle } from './pelagic.js';
import { moonbell, comb } from './jellies.js';
import { octopus } from './octopus.js';
import * as cosmos from './cosmos.js';
import * as sculptures from './sculptures.js';
import * as optics from './optics.js';
import * as sky from './space.js';
import * as living from './living.js';
import * as kinetic from './kinetic.js';
import * as light from './light.js';
export const shows = {
  cuttle,
  manta,
  comb,
  moonbell,
  octopus,
  ...cosmos,
  ...sculptures,
  ...optics,
  ...sky,
  ...living,
  ...kinetic,
  ...light,
};
