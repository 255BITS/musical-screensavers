import { readFileSync, readdirSync } from 'node:fs';
import { infer } from '../src/particle.js';
import { painters } from '../src/radio/catalog.js';
import { encodePairs } from '../tools/weights.mjs';
// Recorded answers to contact, src/radio/contact.js: nets['contact-knock'] and so on.
const contact = readdirSync('models').includes('contact')
  ? readdirSync('models/contact').filter((f) => f.endsWith('.pgn'))
  : [];
export const models = infer(
  Object.fromEntries([
    ...painters.map((name) => [name, readFileSync(`models/${name}.bin`).toString('base64')]),
    ...contact.map((f) => ['contact-' + f.slice(0, -4), readFileSync('models/contact/' + f).toString('base64')]),
    ...['models/', 'models/figures/'].flatMap((folder) =>
      readdirSync(folder)
        .filter((f) => f.endsWith('.pgn'))
        .map((f) => [f.slice(0, -4), readFileSync(folder + f).toString('base64')])
    ),
  ]),
  Object.fromEntries(
    readdirSync('models/skins')
      .filter((f) => f.endsWith('.skn'))
      .map((f) => [f.slice(0, -4), readFileSync('models/skins/' + f).toString('base64')])
  ),
  Object.fromEntries(
    readdirSync('models/gait')
      .filter((f) => /\.(pgn|bin)$/.test(f))
      .map((f) => [
        f.slice(0, -4),
        {
          data: encodePairs(readFileSync('models/gait/' + f)),
          record: JSON.parse(readFileSync(`models/gait/${f.slice(0, -4)}.json`)),
        },
      ])
  )
);
