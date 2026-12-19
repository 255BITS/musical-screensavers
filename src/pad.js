import { TAU } from './random.js';

export function paper(c) {
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function oval(x, y, w, h, color, width = 0, from = 0, to = TAU) {
    if (w <= 0 || h <= 0) return;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, from, to);
    if (width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function line(x, y, a, b, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  function spot(x, y, r, color) {
    if (r <= 0) return;
    const aura = c.createRadialGradient(x, y, 0, x, y, r);
    aura.addColorStop(0, color);
    aura.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - r, y - r, 2 * r, 2 * r, aura);
  }
  function bead(x, y, r, color) {
    if (r <= 0) return;
    const g = c.createRadialGradient(x - r * 0.32, y - r * 0.39, 0, x, y, r * 1.08);
    g.addColorStop(0, '#ffffec');
    g.addColorStop(0.27, color);
    g.addColorStop(0.81, '#10162a');
    g.addColorStop(1, color);
    oval(x, y, r, r, g);
  }
  function gradient(x, y, xx, yy, ...colors) {
    const g = c.createLinearGradient(x, y, xx, yy);
    colors.forEach((t, i) => g.addColorStop(i / (colors.length - 1), t));
    return g;
  }
  // Long, thin strokes can spend most of a software frame shading
  // the same stops over and over. Paint them once, with both ends
  // extended so the colour holds even beyond the ends of the ramp.
  function strip(span, ...colors) {
    const tile = document.createElement('canvas');
    tile.width = 2048;
    tile.height = 1;
    const p = tile.getContext('2d');
    p.fillStyle = gradient(1024 - span, 0, 1024 + span, 0, ...colors);
    p.fillRect(0, 0, 2048, 1);
    const paint = c.createPattern(tile, 'repeat');
    return (radius) => {
      const a = radius / span;
      paint.setTransform({ a, e: -1024 * a });
      return paint;
    };
  }
  return { c, rect, line, oval, spot, bead, gradient, strip };
}
