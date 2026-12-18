// Accumulate small elliptical light sources. The picture is rebuilt at
// every tick from the moving learned particles. There is no text layer
// behind it, including in reduced motion.
export class Exposure {
  constructor(surface) {
    this.surface = surface;
    this.c = surface.getContext('2d');
  }

  begin(x, y, width, em, scale) {
    this.scale = scale;
    const w = Math.ceil((width + em * 1.5) * scale),
      h = Math.ceil(2.9 * em * scale);
    this.left = Math.floor((x - 0.75 * em) * scale) / scale;
    this.top = Math.floor((y - 1.45 * em) * scale) / scale;
    if (w !== this.surface.width || h !== this.surface.height || !this.image) {
      this.surface.width = w;
      this.surface.height = h;
      this.image = this.c.createImageData(w, h);
      this.light = new Float32Array(w * h * 4);
    } else this.light.fill(0);
    this.w = w;
    this.h = h;
  }

  // Flights add light. The order of the three inks is immaterial, so
  // queue the real deposits by colour. A long name can otherwise force
  // several thousand Canvas paint changes on a single frame.
  flights(count) {
    const size = (count + Math.ceil(count / 17)) * 4;
    if (!this.buffers || this.buffers[0].length < size) {
      this.buffers = Array.from({ length: 3 }, () => new Float64Array(size));
      this.ends = new Uint32Array(3);
    }
    this.ends.fill(0);
  }

  jet(colour, x, y, r, alpha) {
    if (alpha <= 0) return;
    const buf = this.buffers[colour],
      n = this.ends[colour];
    buf[n] = x - r;
    buf[n + 1] = y - r;
    buf[n + 2] = 2 * r;
    buf[n + 3] = alpha;
    this.ends[colour] += 4;
  }

  scatter(c, paint) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const end = this.ends[k],
        buf = this.buffers[k];
      if (!end) continue;
      c.fillStyle = k === 0 ? paint.primary : k === 1 ? paint.secondary : paint.white;
      for (let i = 0; i < end; i += 4) {
        c.globalAlpha = buf[i + 3];
        c.fillRect(buf[i], buf[i + 1], buf[i + 2], buf[i + 2]);
      }
    }
    c.restore();
  }

  // The learned local tangent is a double-angle vector. Use it directly
  // as a symmetric quadratic form, without a branch at a vertical stem.
  grain(x, y, r, pressure, tx, ty, red, green, blue) {
    const { scale, w, h, light } = this;
    const u = (x - this.left) * scale - 0.5,
      v = (y - this.top) * scale - 0.5;
    // The diagonal of the inverse form gives the exact axis-aligned
    // bounds. Visit only the part of the plate that can receive ink.
    const radius = Math.max(1.13, r * scale);
    const aspect = radius / Math.sqrt(1 - 0.0576 * (tx * tx + ty * ty));
    const rx = aspect * Math.sqrt(1 + 0.24 * tx);
    const ry = aspect * Math.sqrt(1 - 0.24 * tx);
    const left = Math.max(0, Math.ceil(u - rx)),
      right = Math.min(w - 1, Math.floor(u + rx));
    const top = Math.max(0, Math.ceil(v - ry)),
      bottom = Math.min(h - 1, Math.floor(v + ry));
    const inverse = 1 / (radius * radius);
    const a = (1 - 0.24 * tx) * inverse,
      b = -0.48 * ty * inverse,
      d = (1 + 0.24 * tx) * inverse;
    for (let j = top; j <= bottom; j++) {
      const dy = j - v;
      const base = 1 - d * dy * dy,
        side = b * dy;
      let k = 4 * (j * w + left);
      for (let i = left; i <= right; i++, k += 4) {
        const dx = i - u,
          amount = base - dx * (a * dx + side);
        if (amount <= 0) continue;
        const ink = amount * amount * pressure;
        light[k] += red * ink;
        light[k + 1] += green * ink;
        light[k + 2] += blue * ink;
        light[k + 3] += ink;
      }
    }
  }

  develop(c, alpha, shadow) {
    const { scale, w, h, light, image } = this;
    const pixels = image.data;
    for (let k = 0; k < light.length; k += 4) {
      const energy = light[k + 3];
      if (energy < 0.006) {
        pixels[k + 3] = 0;
        continue;
      }
      const glint = 0.047 * Math.min(2.15, energy);
      const exposure = (1 - glint) / energy;
      pixels[k] = light[k] * exposure + 255 * glint;
      pixels[k + 1] = light[k + 1] * exposure + 255 * glint;
      pixels[k + 2] = light[k + 2] * exposure + 255 * glint;
      const fall = 1 / (1 + energy);
      pixels[k + 3] = 255 * (1 - fall * fall);
    }
    this.c.putImageData(image, 0, 0);
    c.save();
    c.globalAlpha = alpha;
    c.shadowColor = 'rgba(1,4,17,' + shadow + ')';
    c.shadowOffsetY = 1.35 * scale;
    c.shadowBlur = 3.4 * scale;
    c.drawImage(this.surface, this.left, this.top, w / scale, h / scale);
    c.globalCompositeOperation = 'lighter';
    c.shadowColor = 'transparent';
    c.globalAlpha = alpha * 0.42;
    c.filter = 'blur(' + 5 * scale + 'px)';
    c.drawImage(this.surface, this.left, this.top, w / scale, h / scale);
    c.restore();
  }
}
