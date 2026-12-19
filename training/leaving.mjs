// Run the frozen body, neighbour and word networks on the actual ink
// of whole titles. Record the proposed motion in the local letter frame
// before the release network sees it. Never pair different characters,
// songs or visits across a time derivative.
import { readFileSync, writeFileSync } from 'node:fs';
import { random } from '../src/random.js';
import { prepareType, installAlphabet } from '../src/transport/press.js';
import { movement, move, project } from '../src/transport/inertia.js';
import { cloud, scoreLines } from '../src/transport/phrase.js';
import { exchange } from '../src/transport/links.js';
import { gestures, releases } from '../src/transport/materials.js';
import { proposal } from '../src/transport/release.js';

installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const repertoire = [
  [
    'train',
    [
      'Rivers',
      'Moonlit Walk',
      '12:45',
      'Windswept',
      'Flux',
      'Starlings',
      'Echo',
      'Pearl & Wine',
      'Strata',
      'Rêve',
      'Drifting',
      'Flume',
    ],
  ],
  ['valid', ['Thistle', 'Clockwork', 'Islands']],
  ['holdout', ['Last Light', 'Ocean Drive', 'Impromptu']],
  ['reef', ['Starfish', 'Seahorse', 'Nautilus']],
  ['afterimages', ['Distance', 'Three Suns', 'Spectrum']],
  ['lightwriting', ['Daybreak', 'Heavy Rain', 'Into the blue']],
];
const media = Object.keys(releases);
const scenes = media.map((m) => Object.keys(gestures).filter((k) => gestures[k][2] === m));
for (const [j, [part, words]] of repertoire.entries()) {
  const rand = random(71268 + j * 391);
  const lines = words.map((title) => {
    prepareType(title, true, Infinity);
    const [line] = scoreLines(title, 720, false);
    cloud(line);
    return line;
  });
  const clip = readFileSync('build/memory-' + part + '.bin');
  const music = new Float32Array(clip.buffer, clip.byteOffset, clip.byteLength / 4);
  const choose = (items) => items[Math.floor(rand() * items.length)];
  const result = media.map(() => []);
  const count = part === 'train' ? 1812 : 317;
  for (const [kind, batch] of result.entries())
    for (let e = 0; e < count; e++) {
      const line = choose(lines);
      const name = choose(scenes[kind]);
      const w = 1280,
        h = 720,
        em = line.em;
      const x = 0.25 + 0.5 * rand(),
        y = 0.21 + 0.42 * rand();
      const spot = {
        stage: { width: w, height: h },
        aspect: w / h,
        x,
        y,
        cx: x * w,
        cy: y * h,
        span: line.width / w,
        height: em,
        ratio: em / h,
        width: line.width,
        scale: 1,
        line,
        hand: rand() > 0.5 ? 1 : -1,
        seed: Math.floor(49123 * rand()),
      };
      const frame = { shore: 0.53 + 0.23 * rand() };
      const take = { figure: e % 3, enter: 1, exit: 0.045 + 0.86 * rand() };
      const audioIndex = 32 * Math.floor((music.length * rand()) / 32);
      const sound = { memory: music.subarray(audioIndex + 16, audioIndex + 32), dt: 1 / 30 };
      const cast = movement(spot, frame, sound, take, true, name);
      const capture = () => {
        move(spot, cast, sound, frame, take);
        exchange(cast, em);
        project(cast, spot);
        return cast.mass.map((_, i) => proposal(cast, i, em, new Float32Array(16)));
      };
      const prev = capture();
      take.exit += 0.011 + 0.031 * rand();
      sound.memory = music.subarray(audioIndex, audioIndex + 16);
      const next = capture();
      for (let k = 0; k < next.length; k++)
        if (prev[k][0] < 1 && next[k][0] > -1) batch.push(...next[k], ...prev[k]);
    }
  for (const [k, v] of result.entries()) {
    if (!v.length || v.length % 32 || !v.every((a) => Math.abs(a) <= 1.000001))
      throw Error('Invalid release data for ' + part + ' ' + media[k]);
    writeFileSync('build/release' + k + '-' + part + '.bin', new Uint8Array(Float32Array.from(v).buffer));
  }
  console.log(part, 'release pairs', result.map((x) => x.length / 32).join(' '));
}
