import { readFileSync, readdirSync } from 'node:fs';
import { infer } from '../src/particle.js';
import { painters } from '../src/radio/catalog.js';
export const models = infer(
  Object.fromEntries([
    ...painters.map((name) => [name, readFileSync(`models/${name}.bin`).toString('base64')]),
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
  )
);
