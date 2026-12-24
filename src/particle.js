import { groupDecoder, unpackModel } from './weights.js';
import { painters } from './radio/catalog.js';
import { Patterns } from './patterns.js';
import { ParticleGAN } from './transport/network.js';
import { gaitModels } from './radio/gaits.js';

export { ParticleGAN };

export function generate(bytes, condition) {
  return new ParticleGAN(bytes).table(condition);
}

// A visit uses a small subset of the collection. Decode each weight
// table on demand, then make subsequent reads ordinary property accesses.
function defer(object, name, load) {
  Object.defineProperty(object, name, {
    enumerable: true,
    configurable: true,
    get() {
      const value = load();
      Object.defineProperty(object, name, { value, enumerable: true });
      return value;
    },
  });
}

// `skins` are networks that paint pictures (training/dark), each in a format of its own.
export function infer(models, skins = {}, gaits = {}) {
  const nets = {};
  const result = { nets, skins: {}, gaits: gaitModels(gaits) };
  for (const key of Object.keys(skins)) defer(result.skins, key, () => unpackModel(skins[key]));
  const decode = groupDecoder(models);
  for (const key of Object.keys(models)) {
    defer(nets, key, () => {
      const bytes = decode(key);
      // A painter runs on the graphics card and unpacks itself, and so does
      // PGNA, see radio/wonders/reliquary-net.js.
      if (painters.includes(key)) return bytes;
      if (bytes[3] === 65) return { bytes };
      // PGN6: patterns measured on real data, weighed by the network.
      if (bytes[3] === 54) return new Patterns(bytes);
      const net = new ParticleGAN(bytes);
      // Directors match incoming sound to rows of a learned joint law.
      if (!net.conditions && net.outputs === 12 && key !== 'flight' && key !== 'cadence')
        net.context = net.table();
      return net;
    });
  }
  for (const key of ['cadence', 'frost', 'ribbon', 'crystal', 'lace']) {
    if (Object.hasOwn(nets, key)) defer(result, key, () => nets[key].table());
  }
  return result;
}
