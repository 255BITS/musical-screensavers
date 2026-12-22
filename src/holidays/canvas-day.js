import { paperGlobe } from './paper-globe.js';

// Draw in local coordinates of the particle figure. Keep day-only
// decorations separate from the quiet anticipation in the preceding days.
export function celebration(entry, colors, fields, stroke) {
  const day = entry.phase === 'day';
  let globe;
  return (ctx, seal, { lift, tempo: t }) => {
    ctx.save();
    if (day) {
      globe ??= paperGlobe(ctx);
      globe(t, stroke, lift);
    } else ctx.drawImage(seal, -383, -383);
    ctx.restore();
  };
}
