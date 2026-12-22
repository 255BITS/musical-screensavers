import { readFileSync, readdirSync } from 'node:fs';
import { infer } from '../src/particle.js';
export const models = infer(
  Object.fromEntries(
    ['models/', 'models/figures/'].flatMap((folder) =>
      readdirSync(folder)
        .filter((f) => f.endsWith('.pgn'))
        .map((f) => [f.slice(0, -4), readFileSync(folder + f).toString('base64')])
    )
  )
);
