// The exported network, read by the show's own reader, gives the weights that
// training gave for one cue: node training/contact/avoid_check.mjs
import { readFileSync } from 'node:fs';
import { Patterns } from '../../src/patterns.js';

const at = (name) => readFileSync(new URL('held-back/' + name, import.meta.url));
const meta = JSON.parse(at('avoid.json'));
const net = new Patterns(new Uint8Array(at('avoid.pgn')));
const { row, cue, codes } = meta.reference;
const got = net.run(row, row, 0, cue);
const off = Math.max(...codes.map((v, i) => Math.abs(v - got[i])));
if (off > 1e-3) throw Error('avoid: off by ' + off);
console.log('avoid: weights agree within', off.toExponential(1), 'block', net.steps, net.width, net.channels);
