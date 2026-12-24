import * as T from 'three';
import { smooth } from '../random.js';
import { Contact } from './contact.js';

function throwHems(pair, x, z) {
  for (const one of pair.two) {
    one.drift[0] -= x * 0.8;
    one.drift[1] -= z * 0.8;
    one.flying += 0.9;
  }
}

// Two pairs never dance through each other: each keeps the room of its skirts,
// and where skirts meet both hems are thrown. Keeping clear is geometry.
export class Floor {
  constructor(models, seed, pairs) {
    this.touch = new Contact(models, seed);
    // The pair seen close is not to be shoved about.
    this.bodies = pairs.map((p) => ({ at: new T.Vector3(), radius: 0, mass: p.i ? 1 : 30 }));
  }
  keepClear(pairs) {
    const { bodies } = this;
    for (let i = 0; i < pairs.length; i++) {
      const p = pairs[i],
        b = bodies[i];
      b.at.set(p.at[0], 0, p.at[1]);
      // It takes room as it comes down, and gives it up as it lifts off. The
      // room is what is drawn: half their hold, and the wider flared skirt.
      const flare = Math.max(p.two[0].flare, p.two[1].flare);
      b.radius = (0.88 + 0.44 * Math.min(1, flare)) * smooth(0.4, 0.95, p.k);
    }
    const meets = this.touch.clear(bodies);
    for (let i = 0; i < pairs.length; i++) {
      pairs[i].at[0] = bodies[i].at.x;
      pairs[i].at[1] = bodies[i].at.z;
    }
    for (let m = 0; m < meets.count; m++) {
      const { a, b, fresh, nx, nz } = meets.pairs[m];
      if (!fresh) continue;
      throwHems(pairs[a], -nx, -nz);
      throwHems(pairs[b], nx, nz);
    }
  }
}
