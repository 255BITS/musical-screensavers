import { readFileSync, readdirSync } from 'node:fs';
import { infer } from '../src/particle.js';
export const models = infer(
  Object.fromEntries(
    readdirSync('models')
      .filter((f) => f.endsWith('.pgn'))
      .map((f) => [f.slice(0, -4), readFileSync('models/' + f).toString('base64')])
  )
);
