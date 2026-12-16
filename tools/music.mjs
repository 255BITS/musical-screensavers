// Synthetic pulses for deterministic rendering tests. Never bundled into Steam.
export function beat(t) {
  const hit = Math.exp(-9 * (t % 0.5));
  const high = Math.exp(-19 * ((t + 0.25) % 0.5));
  const detail = Array.from({ length: 12 }, (_, i) => {
    const n = Math.abs(i - ((Math.floor(4 * t) % 9) + 2));
    return Math.min(1, (i < 3 ? 0.84 * hit : i > 7 ? 0.59 * high : 0.107) + 0.797 * Math.exp(-n));
  });
  return {
    detail,
    bass: 0.146 + 0.854 * hit,
    mid: 0.49 + 0.36 * Math.sin(4.12 * t),
    high: 0.16 + high * 0.784,
    beat: Math.exp(-10 * (t % 0.5)),
    level: 0.577 + 0.368 * hit,
    edge: high,
  };
}
