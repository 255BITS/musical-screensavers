// Poses for beast_strip.py: node training/gait/beast_strip.mjs MODEL_DIR recorded.json > poses.json
// The plates' strides are read by the same geometry as the painted ones.
import { readFileSync } from 'node:fs';
import { Locomotion, Stride } from '../../src/radio/locomotion.js';
import { lender } from '../../src/radio/plate-gaits.js';

const [dir, file] = process.argv.slice(2),
  record = JSON.parse(readFileSync(dir + '/gait.json')),
  model = new Locomotion(new Uint8Array(readFileSync(dir + '/gait.pgn')), record),
  recorded = JSON.parse(readFileSync(file));

const moments = (stride) =>
  Array.from({ length: 8 }, (_, k) => {
    const pose = stride.pose(k / 8);
    return {
      legs: pose.legs.map((l) => [l.knee, l.fetlock, [l.x, l.y], l.down]),
      front: pose.front,
      rear: pose.rear,
      head: pose.head,
    };
  });

const shapeOf = (animal) => Object.values(record.animals[animal].gaits)[0].shape;
const out = [];
for (const animal of ['camel', 'cat', 'deer', 'dog', 'fox'])
  for (const gait of model.gaitsOf(animal)) {
    const [from, as] = lender(record, animal, gait),
      made = model.stride(gait, undefined, 3, animal),
      own = from === animal;
    out.push({
      animal,
      gait,
      from: own ? null : from + ' ' + as,
      shape: shapeOf(record.animals[animal] ? animal : from),
      length: made.length,
      painted: moments(made),
      plates: (own ? recorded.filter((r) => r.animal === animal && r.gait === gait) : []).map((r) => ({
        plate: r.plate,
        frames: r.frames,
        recorded: moments(
          new Stride({
            gait,
            speed: made.speed,
            length: r.length,
            on: r.on,
            duty: r.duty,
            curves: Float32Array.from(r.curves.flat()),
            head: Float32Array.from(r.head.flat()),
            bones: made.bones,
          })
        ),
      })),
    });
  }
console.log(JSON.stringify(out));
