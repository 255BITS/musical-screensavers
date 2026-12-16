export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const wrap = (x, n) => ((x % n) + n) % n;

// Local, repeatable set dressing. Time only advances in the animation loop.
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
export function seedForRun() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
export function shuffled(items, rng) {
  const bag = items.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor((i + 1) * rng());
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}
