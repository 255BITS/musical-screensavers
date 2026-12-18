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
      this.mass = new Float32Array(w * h);
      this.color = new Float32Array(w * h);
      this.shine = new Float32Array(w * h);
    } else {
      this.mass.fill(0);
      this.color.fill(0);
      this.shine.fill(0);
    }
    this.w = w;
    this.h = h;
  }

  // The learned local tangent is a double-angle vector. Use it directly
  // as a symmetric quadratic form, without a branch at a vertical stem.
  grain(x, y, r, pressure, tint, light, tx, ty) {
    const { scale, w, h, mass, color, shine } = this;
    const u = (x - this.left) * scale - 0.5,
      v = (y - this.top) * scale - 0.5;
    const radius = Math.max(1.13, r * scale),
      limit = radius * 1.27;
    const left = Math.max(0, Math.ceil(u - limit)),
      right = Math.min(w - 1, Math.floor(u + limit));
    const top = Math.max(0, Math.ceil(v - limit)),
      bottom = Math.min(h - 1, Math.floor(v + limit));
    const inverse = 1 / (radius * radius);
    const a = (1 - 0.24 * tx) * inverse,
      b = -0.48 * ty * inverse,
      d = (1 + 0.24 * tx) * inverse;
    for (let j = top; j <= bottom; j++) {
      const dy = j - v;
      const base = 1 - d * dy * dy,
        side = b * dy;
      let k = j * w + left;
      for (let i = left; i <= right; i++, k++) {
        const dx = i - u,
          amount = base - dx * (a * dx + side);
        if (amount <= 0) continue;
        const ink = amount * amount * pressure;
        mass[k] += ink;
        color[k] += tint * ink;
        shine[k] += light * ink;
      }
    }
  }

  develop(c, first, second, alpha, shadow, curve, em, width) {
    const { scale, w, h, mass, color, shine, image } = this;
    const pixels = image.data;
    const keys = this.keys?.length === w * 4 ? this.keys : (this.keys = new Float32Array(w * 4));
    for (let i = 0; i < w; i++) {
      const u = Math.max(0, Math.min(8, (8 * (i / scale - 0.75 * em)) / width));
      const cell = Math.min(7, Math.floor(u));
      for (let step = 0; step < 4; step++) {
        const j = cell * 12 + 4 + step;
        keys[i * 4 + step] = curve[j] + (curve[j + 12] - curve[j]) * (u - cell);
      }
      const base = i * 4;
      const d = 0.25 * keys[base] + 0.59 * keys[base + 1] + 0.16 * keys[base + 2];
      for (let h = 0; h < 3; h++) keys[base + h] = 1 + 1.42 * (keys[base + h] - d);
    }
    const r = first[0],
      g = first[1],
      b = first[2];
    const red = second[0] - r,
      green = second[1] - g,
      blue = second[2] - b;
    for (let i = 0; i < mass.length; i++) {
      const energy = mass[i],
        k = 4 * i;
      if (energy < 0.006) {
        pixels[k + 3] = 0;
        continue;
      }
      const tint = color[i] / energy;
      const gleam = Math.min(1, shine[i] / energy + 0.047 * Math.min(2.15, energy));
      const pigment = 1 - gleam;
      const j = (i % w) * 4;
      const luminous = 255 * gleam + 17 * keys[j + 3] * pigment;
      pixels[k] = (r + tint * red) * pigment * keys[j] + luminous;
      pixels[k + 1] = (g + tint * green) * pigment * keys[j + 1] + luminous;
      pixels[k + 2] = (b + tint * blue) * pigment * keys[j + 2] + luminous;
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
