// How the plates of a written comb row beat. A small ParticleGAN learned, from
// the rows of living warty comb jellies followed through a film
// (training/comb-beat), how the next plate of a row wavers and shines, given
// the three before it. The row of a title is grown plate by plate with it: a
// band of light runs along it, from the crown's end on, as it does along the
// animal's own rows, a little unevenly, plate by plate.
export const FRAMES = 21, // of a plate's round: about two beats
  RATE = 30; // frames a second, as learned
const LONG = 32;

export function unpackBeat(bytes) {
  const view = new DataView(bytes.slice().buffer);
  const head = view.getUint32(0, true),
    info = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + head)));
  const { z, eps, particles, hidden, cond, out, waves, rate, loud } = info;
  if (info.window !== LONG || out !== 2 * waves || cond !== 3 * out || rate !== RATE || !(loud > 0))
    throw Error('Unknown beat net');
  let at = 4 + head;
  const read = (n) =>
    Float32Array.from({ length: n }, () => {
      const v = view.getFloat32(at, true);
      at += 4;
      if (!Number.isFinite(v)) throw Error('Invalid beat numbers');
      return v;
    });
  const rows = read(particles * z);
  const layers = [
    [z + eps + cond, hidden],
    [hidden, hidden],
    [hidden, hidden],
    [hidden, out],
  ].map(([wide, high]) => ({ wide, high, w: read(wide * high), b: read(high) }));
  if (at !== bytes.length) throw Error('Unknown beat layout');
  return { ...info, rows, layers };
}

export function run(net, given) {
  let h = given;
  net.layers.forEach(({ wide, high, w, b }, n) => {
    const out = new Float32Array(high);
    for (let i = 0, k = 0; i < high; i++) {
      let sum = b[i];
      for (let j = 0; j < wide; j++) sum += w[k++] * h[j];
      out[i] = n < 3 && sum < 0 ? 0.2 * sum : sum;
    }
    h = out;
  });
  return h;
}

// Grows a row plate by plate. into: RGBA floats, FRAMES wide, one line a plate:
// shift (in plate spacings) and shine (log of brightness).
export function grower(net, into, seed) {
  const { z, eps, particles, waves, out, rows, mean, std, loud: held } = net;
  let state = seed || 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const cosines = Array.from({ length: waves }, (_, k) =>
    Float32Array.from(
      { length: LONG },
      (_, t) => Math.cos((Math.PI * k * (t + 0.5)) / LONG) * Math.sqrt((k ? 2 : 1) / LONG),
    ),
  );
  const before = [new Float32Array(out), new Float32Array(out), new Float32Array(out)];
  const given = new Float32Array(z + eps + 3 * out);
  let particle = 0,
    n = 0;
  const next = () => {
    // A particle keeps to a stretch of the row, as one beat does.
    if (n++ % 24 === 0) particle = Math.floor(random() * particles);
    given.set(rows.subarray(particle * z, (particle + 1) * z));
    for (let i = 0; i < eps; i++) given[z + i] = normal();
    before.forEach((b, i) => given.set(b, z + eps + i * out));
    const made = run(net, given);
    // Grown on its own output a long row might slowly beat ever harder: it is
    // held to the strength the filmed rows have (the net's file says which).
    const loud = Math.sqrt(made.reduce((a, v) => a + v * v, 0) / out);
    if (loud > held) for (let i = 0; i < out; i++) made[i] *= held / loud;
    before.shift();
    before.push(made);
    return made;
  };
  for (let i = 0; i < 12; i++) next();
  const series = new Float32Array(LONG);
  return (plate) => {
    const made = next();
    for (let c = 0; c < 2; c++) {
      series.fill(0);
      for (let k = 0; k < waves; k++)
        for (let t = 0; t < LONG; t++) series[t] += made[c * waves + k] * cosines[k][t];
      // The learned window is made into a round: its end runs into its start.
      for (let t = 0; t < FRAMES; t++) {
        const over = LONG - FRAMES,
          a = t < over ? t / over : 1,
          v = a * series[t] + (1 - a) * series[Math.min(LONG - 1, t + FRAMES)];
        into[4 * (plate * FRAMES + t) + c] = v * std[c] + mean[c];
      }
    }
  };
}
