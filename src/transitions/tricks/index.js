// Tricks. An ordinary crossing uncovers the next scene behind a moving edge.
// A trick does something to the picture as a whole: it takes it apart, walks
// around it, or finds that it was a detail of the next one all along.
// Each file exports one trick; README.md in this folder describes the parts.
import { alchemy } from './alchemy.js';
import { anamorph } from './anamorph.js';
import { coin } from './coin.js';
import { droste } from './droste.js';
import { knit } from './knit.js';
import { marble } from './marble.js';
import { match } from './match.js';
import { mirror } from './mirror.js';
import { mosaic } from './mosaic.js';
import { origami } from './origami.js';
import { tablecloth } from './tablecloth.js';
import { zip } from './zip.js';
import { paced } from './pace.js';

const all = [
  alchemy,
  anamorph,
  coin,
  droste,
  knit,
  marble,
  match,
  mirror,
  mosaic,
  origami,
  tablecloth,
  zip,
];
export const tricks = Object.fromEntries(all.map((trick) => [trick.name, paced(trick)]));
// Tricks that rest: cozy props that break the spell between two dark scenes.
// Their code stays and they still play when asked for by name, but the director
// never chooses one. Take a name off the list to bring its trick back.
// The coin rests for another reason: it ran at 17 frames a second on the TV.
export const shelved = ['coin', 'knit', 'mosaic', 'tablecloth'];
export const trickNames = Object.keys(tricks).filter((name) => !shelved.includes(name));

// How well a trick suits this pair, 0 to about 1. A trick that needs a round
// subject on both sides asks for it with `heroes`.
export function suits(name, source, destination, heroes) {
  const trick = tricks[name];
  if (trick.heroes && !(heroes?.[0] && heroes[1])) return -Infinity;
  return trick.suits?.(source, destination, heroes) ?? 0.5;
}
