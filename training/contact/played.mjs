// What src/radio/contact.js really plays for the held-out knocks of played.py:
// for each cue and draw, the network alone, the network with settle(), and the
// block as played (settle, rest and above, cues clamped).
//
//   node training/contact/played.mjs NET.pgn CUES.json OUT.f32 DRAWS
import { readFileSync, writeFileSync } from 'node:fs';
import { Patterns } from '../../src/patterns.js';
import { Contact, steps } from '../../src/radio/contact.js';

const [net, cuesFile, out, draws] = process.argv.slice(2);
const cues = JSON.parse(readFileSync(cuesFile, 'utf8')),
  nets = { 'contact-knock': new Patterns(new Uint8Array(readFileSync(net))) },
  K = Number(draws),
  size = steps * 6,
  all = new Float32Array(3 * K * cues.length * size);
for (let k = 0; k < K; k++) {
  const touch = new Contact({ nets }, 200 + k);
  let e;
  cues.forEach(([vn, vt, tilt, spin], n) => {
    e = touch.knock(n, { vn, vt, tilt, spin }, e);
    const at = (which) => (which * K * cues.length + k * cues.length + n) * size;
    const block = new Float32Array(size);
    nets['contact-knock'].block(e.codes, block);
    all.set(block, at(0));
    touch.settle({ block });
    all.set(block, at(1));
    all.set(e.block, at(2));
  });
}
writeFileSync(out, new Uint8Array(all.buffer));
