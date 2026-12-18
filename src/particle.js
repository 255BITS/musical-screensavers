import { groupDecoder } from './weights.js';
import { ParticleGAN } from './transport/network.js';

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

export function infer(models) {
  const nets = {};
  const result = { nets };
  const decode = groupDecoder(models);
  for (const key of Object.keys(models)) {
    defer(nets, key, () => {
      const net = new ParticleGAN(decode(key));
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
