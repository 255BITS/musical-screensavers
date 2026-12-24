// The strides of other animals in the horses' network: cat, camel, deer and
// dog from Muybridge's plates, one plate or two each, and so remembered rather
// than generalised (training/gait.md). Where an animal has no plate of a gait,
// record.standins names whose stride it borrows. Each plate has one speed, so
// a speed asked for is only heard for a borrowed horse stride. Where there are
// two plates (the camels), the seed picks which one an individual walks like.

const SIDES = ['hind', 'fore'];

// Whose stride an animal uses for a gait, as [animal, gait].
export function lender(record, animal, gait) {
  return record.animals?.[animal]?.gaits[gait] ? [animal, gait] : record.standins?.[animal]?.[gait];
}

// One animal keeps one length of bone whatever its gait; the angle at which its
// paw stands comes with the stride.
function bonesOf(record, animal, from) {
  const own = Object.values(record.animals[animal]?.gaits ?? {}),
    mean = (side, key) => own.reduce((sum, g) => sum + g.bones[side][key], 0) / own.length;
  return Object.fromEntries(
    SIDES.map((side) => [
      side,
      own.length
        ? { cannon: mean(side, 'cannon'), pastern: mean(side, 'pastern'), flat: from[side].flat }
        : from[side],
    ])
  );
}

export function plateStride(model, animal, gait, speed, seed) {
  const { record } = model,
    lent = lender(record, animal, gait);
  if (!lent) throw Error('No recorded ' + animal + ' ' + gait);
  const [from, as] = lent;
  if (from !== 'horse') {
    const source = record.animals[from].gaits[as];
    return model.paint({
      gait,
      as,
      speed: source.speeds[Math.abs(seed | 0) % source.speeds.length],
      seed,
      kind: from,
      reach: record.animals[from].reach,
      bones: bonesOf(record, animal, source.bones),
    });
  }
  const horse = model.stride(as, speed, seed),
    own = Object.keys(record.animals[animal]?.gaits ?? {})[0];
  let head = null;
  if (own) {
    // the horse's plates show no head: hold it where the animal carries its own
    const { head: carried } = plateStride(model, animal, own, undefined, seed),
      mean = [0, 0];
    carried.forEach((v, i) => (mean[i % 2] += (2 * v) / carried.length));
    head = Float32Array.from(carried, (_, i) => mean[i % 2]);
  }
  const { length, on, duty, curves } = horse;
  return new horse.constructor({
    gait,
    speed: horse.speed,
    length,
    on,
    duty,
    curves,
    head,
    bones: bonesOf(record, animal, record.bones),
  });
}
