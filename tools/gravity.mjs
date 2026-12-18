// The notes in Gravity are written. Build their instruments from the
// actual type and from an independent performance to the rhythm section.
// The finished soundtrack goes through the normal playback meter.
import { readFileSync } from 'node:fs';
import { gravity, gravityClips } from './cut.mjs';
import { Features } from '../src/radio/features.js';
import { Memory } from '../src/radio/memory.js';
import { move, movement } from '../src/transport/inertia.js';
import { instrument, resonance } from './voices.mjs';
import { installAlphabet, prepareType } from '../src/transport/press.js';
import { scoreLines, cloud } from '../src/transport/phrase.js';
import { stageSize, setting } from '../src/transport/setting.js';
import { readScene } from '../src/transport/art.js';

installAlphabet(new Uint8Array(readFileSync('models/letterpress/alphabets.bin')));
const score = JSON.parse(readFileSync('build/gravity-guide.json'));
const features = new Features(),
  history = new Memory();
const dt = 1 / 30,
  stage = stageSize(1280, 720, false);
const script = new Float32Array(72);

const parts = gravity.map(([start, title], index) => {
  prepareType(title, true, Infinity);
  const [line] = scoreLines(title, stage.length, false);
  cloud(line);
  if (line.spans.some(({ mark }) => mark.shaped)) throw Error('Use a learned mark in this recording');
  const take = { line, figure: index % 3, start, enter: 0, exit: 0 };
  const curve = [];
  // Four bars, one gesture in each direction. The guide track never
  // contains this instrument. No circular dependency on the master.
  for (const out of [false, true]) {
    const name = gravityClips[2 * index + Number(out)].name;
    const frame = readScene({ type: 'midwinter-scene', from: name, to: name, phase: 1, shore: 0.59 });
    const spot = { ...setting(frame, stage, take, script), line, stage };
    let body;
    for (let j = 0; j < 144; j++) {
      const t = Math.round(30 * start) + curve.length;
      const [bass, mid, high, beat, level, edge, ...detail] = score[Math.floor((t * 800) / 512)];
      const memory = history.read(dt, features.read(dt, { bass, mid, high, beat, level, edge, detail }));
      const sound = { dt, memory };
      take.enter = out ? 1 : j / 144;
      take.exit = out ? j / 144 : 0;
      body ??= movement(spot, frame, sound, take, out, name);
      move(spot, body, sound, frame, take);
      curve.push(Array.from(resonance(body, spot, dt)));
    }
  }
  return { title, start, voices: line.spans.map(instrument), curve };
});
process.stdout.write(JSON.stringify(parts));
