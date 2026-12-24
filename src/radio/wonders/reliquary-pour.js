// How a poured line lies. A small ParticleGAN learned it from lines of flour
// that hands poured on the ground (kolam), followed along in photographs
// (training/reliquary-pour): given the last four steps of a line, the next four,
// each the flour at fifteen places across and how far the line strays.
export const BINS = 15,
  REACH = 2.1, // of the places across, in line widths
  STEP = 0.5; // between two steps, in line widths
const NV = BINS + 1,
  RUN = 4;

export function unpackPour(bytes) {
  const view = new DataView(bytes.slice().buffer);
  const head = view.getUint32(0, true),
    info = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + head)));
  const { z, eps, particles, hidden, cond, out } = info;
  if (cond !== NV * RUN || out !== NV * RUN) throw Error('Unknown pour net');
  let at = 4 + head;
  const read = (n) =>
    Float32Array.from({ length: n }, () => {
      const v = view.getFloat32(at, true);
      at += 4;
      if (!Number.isFinite(v)) throw Error('Invalid pour numbers');
      return v;
    });
  const rows = read(particles * z);
  const layers = [
    [z + eps + cond, hidden],
    [hidden, hidden],
    [hidden, hidden],
    [hidden, out],
  ].map(([wide, high]) => ({ wide, high, w: read(wide * high), b: read(high) }));
  if (at !== bytes.length) throw Error('Unknown pour layout');
  return { ...info, rows, layers };
}

function run(net, given) {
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

// steps(count): the next steps of one poured line, each [15 densities, stray].
export function pourer(net, random) {
  const { z, eps, particles, rows, mean, std } = net;
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const given = new Float32Array(z + eps + NV * RUN);
  return (count) => {
    let before = new Float32Array(NV * RUN);
    // One hand pours one line.
    const particle = Math.floor(random() * particles);
    const made = [];
    for (let turn = -1; made.length < count; turn++) {
      given.set(rows.subarray(particle * z, (particle + 1) * z));
      for (let i = 0; i < eps; i++) given[z + i] = normal();
      given.set(before, z + eps);
      before = run(net, given);
      if (turn >= 0)
        for (let t = 0; t < RUN && made.length < count; t++)
          made.push(Float32Array.from({ length: NV }, (_, k) => before[t * NV + k] * std[k] + mean[k]));
    }
    return made;
  };
}
