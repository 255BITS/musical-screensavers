import { clamp, mix } from '../random.js';

// A single additive plate replaces hundreds of narrow, scaled drawImage
// operations on the software path. Brightness is accumulated in premultiplied
// color against black. Only the small plate travels back to the compositor.
function plate(w, h) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  const c = surface.getContext('2d', { alpha: false });
  const pixels = c.createImageData(w, h);
  const data = pixels.data;
  return {
    data,
    clear: () => data.fill(0),
    show(ctx, x, y, width, height) {
      c.putImageData(pixels, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(surface, x, y, width, height);
    },
  };
}

function curve(stops, radial = false) {
  const values = new Float32Array(1025);
  let k = 1;
  for (let i = 0; i <= 1024; i++) {
    const u = radial ? Math.sqrt(i / 1024) : i / 1024;
    while (u > stops[k][0]) k++;
    const [a, left] = stops[k - 1],
      [b, right] = stops[k];
    values[i] = mix(left, right, (u - a) / (b - a));
  }
  return values;
}

export function silk(cols, top, bottom, stops) {
  const rows = 124;
  const layer = plate(cols, rows);
  const ramp = curve(stops);
  const { data } = layer;
  const scale = rows / (bottom - top);
  function veil(x, y, height, opacity, r, g, b) {
    const from = (y - top) * scale;
    const span = height * scale;
    const start = Math.max(0, Math.ceil(from - 0.5));
    const end = Math.min(rows, Math.ceil(from + span - 0.5));
    let j = (x + cols * start) * 4;
    for (let i = start; i < end; i++, j += cols * 4) {
      const energy = ramp[Math.floor(((i + 0.5 - from) * 1024) / span)] * opacity;
      data[j] += r * energy;
      data[j + 1] += g * energy;
      data[j + 2] += b * energy;
      data[j + 3] = 255;
    }
  }
  return { veil, clear: layer.clear, show: (ctx, x, width) => layer.show(ctx, x, top, width, bottom - top) };
}

// Sprites for the tree still have continuously moving subpixel centers.
// Use a radial falloff table and accumulate each footprint in one buffer.
export function branches(palette) {
  let width, height, original, screen, data, transform;
  // Sample the painted landscape once at the current viewport size. Work
  // on a fresh copy every frame. The display canvas is never read back.
  function start(ctx, sky) {
    const surface = ctx.canvas;
    if (width !== surface.width || height !== surface.height) {
      width = surface.width;
      height = surface.height;
      const copy = document.createElement('canvas');
      copy.width = width;
      copy.height = height;
      const c = copy.getContext('2d', { alpha: false, willReadFrequently: true });
      c.setTransform(ctx.getTransform());
      c.drawImage(sky, -1300, -20);
      original = c.getImageData(0, 0, width, height).data;
      screen = c.createImageData(width, height);
      data = screen.data;
    }
    data.set(original);
  }
  function locate(ctx) {
    transform = ctx.getTransform();
  }
  const ramp = curve(
    [
      [0, 1],
      [0.045, 1],
      [0.13, 0.82],
      [0.21, 0.4],
      [0.36, 0.16],
      [0.62, 0.045],
      [1, 0],
    ],
    true
  );
  function light(x, y, size, color, strength, depth = size) {
    x = x * transform.a + transform.e;
    y = y * transform.d + transform.f;
    size = Math.max(1.08, size * transform.a);
    depth = Math.max(0.62, depth * transform.d);
    const a = clamp(strength);
    const left = Math.max(0, Math.ceil(x - size - 0.5)),
      right = Math.min(width, x + size - 0.5);
    const top = Math.max(0, Math.ceil(y - depth - 0.5)),
      bottom = Math.min(height, y + depth - 0.5);
    const red = palette[color][0] * a,
      green = palette[color][1] * a,
      blue = palette[color][2] * a;
    const sx = 1024 / (size * size),
      sy = 1024 / (depth * depth);
    for (let i = top; i < bottom; i++) {
      const dy = i + 0.5 - y,
        d = dy * dy * sy;
      let index = (i * width + left) * 4;
      for (let j = left; j < right; j++, index += 4) {
        const dx = j + 0.5 - x;
        const r = dx * dx * sx + d;
        if (r >= 1024) continue;
        const v = ramp[Math.floor(r)];
        data[index] += r < 4 ? 255 * a : red * v;
        data[index + 1] += r < 4 ? 253 * a : green * v;
        data[index + 2] += r < 4 ? 227 * a : blue * v;
      }
    }
  }
  return { light, start, locate, show: (ctx) => ctx.putImageData(screen, 0, 0) };
}
