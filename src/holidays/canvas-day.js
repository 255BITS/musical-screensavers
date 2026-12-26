import { paperGlobe, round } from './paper-globe.js';
import { wind } from './winding.js';

// Draw in local coordinates of the particle figure. Keep day-only
// decorations separate from the quiet anticipation in the preceding days.
export function celebration(entry, colors, fields, stroke) {
  const day = entry.phase === 'day';
  let globe, scene = 0, wheel = -0.84;
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const paint = (ctx, seal, { lift, tempo: t }) => {
    ctx.save();
    if (day) {
      globe ??= paperGlobe(ctx);
      globe(t, stroke, lift, scene, wheel);
    } else ctx.drawImage(seal, -383, -383);
    ctx.restore();
  };
  paint.step = (dt, air) => {
    if (entry.name !== 'musicbox') return;
    scene = wind(scene, dt, air, 7.4, round, !calm);
    wheel += dt * (0.074 + 0.38 * air.level + 0.17 * air.accent.body);
  };
  return paint;
}
