import { smooth } from '../random.js';

// The little mechanism needs winding before the first leap. A brief sound
// can set it ticking, then it unwinds in place. Once the flight has started,
// finish the trip so every rider gets back to the right pole.
export function wind(scene, dt, air, leap, length, ready = true) {
  if (scene > leap) return scene + dt >= length ? 0 : scene + dt;
  if (air.level < 0.035) return Math.max(0, scene - dt);
  if (!scene && !air.accent.fresh) return 0;
  if (scene === leap && ready && air.accent.fresh) return scene + dt;
  return Math.min(leap, scene + dt);
}

// One brass stag at rest. The other figures appear in turn with the tune.
export function company(scene, length) {
  return smooth(0, 4, scene) * (1 - smooth(length - 5, length - 0.6, scene));
}
