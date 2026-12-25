// What a scene sees of the gait networks: w.gaits, on every world from the start.
// Making a creature costs nothing until it is painted: the theater paints the
// waiting ones in slices while the scene is still off screen (paint), and one
// that is asked for its pose before that is painted on the spot.
//
//   const horse = w.gaits.walker({ withers: 2.1, gait: 'walk' }); // in the constructor
//   const trail = w.gaits.travel({ size: 2.1 });
//   w.updates.push(() => {
//     ...place the creature, collisions and all, then
//     trail.move(body.position, dt);
//     body.rotation.y = trail.heading;          // +x of the model is its nose
//     horse.advance(trail.distance);
//     const { legs, rise, pitch } = horse.pose();
//   });
//
// Leaps (leap.js) and the steps of people (dancer.js) are asked for the same way.
//
// The readers themselves are in locomotion.js. Weights are every pair of files
// in models/gait, under the name of the file; a new one needs no change here.
import { decodePairs } from '../digits.js';
import { spend } from '../gradual.js';
import { Locomotion, Swimmers, Travel, froude } from './locomotion.js';
import { Leaps } from './leap.js';
import { Steps } from './dancer.js';
import { Crab, Cycles, Fin, Jelly, Octopus, Turtle, Wing } from './sea.js';

// { name: { data, record } } from a build into { name: { bytes, record } },
// each unpacked when first asked for.
export function gaitModels(table = {}) {
  const models = {};
  for (const [name, { data, record }] of Object.entries(table))
    Object.defineProperty(models, name, {
      enumerable: true,
      configurable: true,
      get() {
        const value = { bytes: decodePairs(data), record };
        Object.defineProperty(models, name, { value, enumerable: true });
        return value;
      },
    });
  return models;
}

// One reader for each network, shared by all scenes so that strides are reused.
const readers = new WeakMap();
function reader(entry, Kind) {
  let made = readers.get(entry);
  if (!made) readers.set(entry, (made = new Kind(entry.bytes, entry.record)));
  return made;
}

// A walker or swimmer that is painted when first needed.
class Later {
  constructor(options, make) {
    this.options = options;
    this.make = make;
    this.painted = null;
  }
  get real() {
    if (!this.painted) this.painted = this.make(this.options);
    return this.painted;
  }
  go(kind, speed) {
    // Before the first picture there is nothing to change over from.
    if (this.painted) this.painted.go(kind, speed);
    else Object.assign(this.options, { [this.key]: kind, speed });
    return this;
  }
  advance(distance) {
    return this.real.advance(distance);
  }
  get phase() {
    return this.real.phase;
  }
}

class LaterWalker extends Later {
  get key() {
    return 'gait';
  }
  pose() {
    return this.real.pose();
  }
}

class LaterSwimmer extends Later {
  get key() {
    return 'mode';
  }
  y(s) {
    return this.real.y(s);
  }
  now() {
    return this.real.now();
  }
}

export class Gaits {
  constructor(models, seed = 0) {
    this.models = models ?? {};
    this.seed = seed;
    this.made = 0;
    this.waiting = [];
  }

  // The bytes and record of models/gait/<name>, for a network with its own reader.
  model(name) {
    const entry = this.models[name];
    if (!entry) throw Error('No gait model ' + name);
    return entry;
  }

  add(creature) {
    this.waiting.push(creature);
    return creature;
  }

  // Each creature is another individual unless it is given a seed.
  next() {
    return this.seed + 101 * this.made++;
  }

  walker({ model = 'gait', ...options } = {}) {
    options.seed ??= this.next();
    return this.add(new LaterWalker(options, (o) => reader(this.model(model), Locomotion).walker(o)));
  }

  swimmer({ model = 'swim', ...options } = {}) {
    options.seed ??= this.next();
    return this.add(new LaterSwimmer(options, (o) => reader(this.model(model), Swimmers).swimmer(o)));
  }

  // A leap (leap.js) and the legs of a person (dancer.js); both cost little and
  // are painted as they are asked.
  leaper({ model = 'leap', ...options } = {}) {
    options.seed ??= this.next();
    return reader(this.model(model), Leaps).leaper(options);
  }

  dancer({ model = 'step', ...options } = {}) {
    options.seed ??= this.next();
    return reader(this.model(model), Steps).dancer(options);
  }

  // The sea networks (sea.js): a crab's legs, a moon jelly's bell, a turtle's
  // front flippers, a manta's wing and one side of a cuttlefish's fin.
  crab(options) {
    return this.sea(Crab, 'crab', options);
  }

  jelly(options) {
    return this.sea(Jelly, 'jelly', options);
  }

  turtle(options) {
    return this.sea(Turtle, 'turtle', options);
  }

  cuttle(options) {
    return this.sea(Fin, 'cuttle', options);
  }

  ray(options) {
    return this.sea(Wing, 'ray', options);
  }

  // The cycles a sea network paints, for a creature with a mover of its own.
  cycles(model) {
    return reader(this.model(model), Cycles);
  }

  // The arms of a walking octopus, their free ends, and when each of them steps
  // (octopus-walk.js).
  octopus({ seed = this.next() } = {}) {
    return new Octopus(this.model('octopus'), this.model('octotip'), this.model('octoround'), { seed });
  }

  sea(Kind, model, options = {}) {
    return new Kind(reader(this.model(model), Cycles), { ...options, seed: options.seed ?? this.next() });
  }

  // Whole strides with no memory, for crowds drawn from a table: paint these in
  // the constructor or a generator, they are done at once.
  stride(gait, speed, seed = this.seed, model = 'gait', animal) {
    return reader(this.model(model), Locomotion).stride(gait, speed, seed, animal);
  }

  beat(mode, speed, seed = this.seed, model = 'swim') {
    return reader(this.model(model), Swimmers).stride(mode, speed, seed);
  }

  // The gait and the dimensionless speed for go(), from a speed in scene units
  // a second and the height of the withers, taking the horse to be 1.36 m there.
  gaitFor(speed, withers, model = 'gait') {
    const u = froude((speed / withers) * 1.36, 1.36);
    return [reader(this.model(model), Locomotion).gaitAt(u), u];
  }

  travel(options) {
    return new Travel(options);
  }

  get pending() {
    return this.waiting.length > 0;
  }

  *work() {
    while (this.waiting.length) {
      this.waiting.shift().real;
      yield;
    }
  }

  // Paint waiting creatures for about this many milliseconds. True when done.
  paint(budget = Infinity) {
    return spend(this.work(), budget);
  }
}
