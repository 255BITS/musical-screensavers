// Tricks. An ordinary crossing uncovers the next scene behind a moving edge.
// A trick does something to the picture as a whole: it takes it apart, walks
// around it, or finds that it was a detail of the next one all along.
// Each file exports one trick; README.md in this folder describes the parts.
import { alchemy } from './alchemy.js';
import { anamorph } from './anamorph.js';
import { droste } from './droste.js';
import { kaleidoscope } from './kaleidoscope.js';
import { knit } from './knit.js';
import { marble } from './marble.js';
import { match } from './match.js';
import { mirror } from './mirror.js';
import { mosaic } from './mosaic.js';
import { origami } from './origami.js';
import { relief } from './relief.js';
import { zip } from './zip.js';

const all = [
  alchemy,
  anamorph,
  droste,
  kaleidoscope,
  knit,
  marble,
  match,
  mirror,
  mosaic,
  origami,
  relief,
  zip,
];
export const tricks = Object.fromEntries(all.map((trick) => [trick.name, trick]));
export const trickNames = Object.keys(tricks);

// How well a trick suits this pair, 0 to about 1. A trick that needs a round
// subject on both sides asks for it with `heroes`.
export function suits(name, source, destination, heroes) {
  const trick = tricks[name];
  if (trick.heroes && !(heroes?.[0] && heroes[1])) return -Infinity;
  return trick.suits?.(source, destination, heroes) ?? 0.5;
}
