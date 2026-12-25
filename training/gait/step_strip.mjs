// Poses for step_strip.py: node training/gait/step_strip.mjs MODEL_DIR > poses.json
import { readFileSync } from 'node:fs';
import { Steps } from '../../src/radio/dancer.js';

const dir = process.argv[2],
  record = JSON.parse(readFileSync(dir + '/step.json')),
  model = new Steps(new Uint8Array(readFileSync(dir + '/step.pgn')), record);

// where the dancer is t seconds in: [x, z, heading], a leg being 1
const paths = {
  forward: (t) => [0, 0.9 * t, 0],
  waltz: (t) => [0.8 * t * 0.3 + 0.4 * Math.sin(1.6 * t), 0.4 * Math.cos(1.6 * t), -1.6 * t],
  sideways: (t) => [0.6 * t, 0, 0],
};

const out = [];
for (const style of model.styles)
  for (const [name, path] of Object.entries(paths)) {
    const dancer = model.dancer({ style, seed: 5 }),
      frames = [];
    for (let k = 0; k <= 480; k++) {
      dancer.move(...path(k / 60));
      const pose = dancer.pose();
      frames.push({
        pelvis: [pose.pelvis.x, pose.pelvis.y, pose.pelvis.z, pose.pelvis.yaw],
        legs: pose.legs.map((l) => [l.hip, l.knee, l.ankle, l.toe, l.down]),
      });
    }
    out.push({ style, path: name, frames });
  }
console.log(JSON.stringify(out));
