// Two compact lenses over the artwork. Deliberately accept only this
// shape from a paired host. A missed closing packet cannot leave the
// picture bent. The view never receives a player state or a song name; the
// drawn shape of a title comes separately (radio/words.js).
export function refraction() {
  const sample = new Float32Array(16);
  let received = -Infinity,
    patch;
  function accept(bytes, now = performance.now()) {
    if (
      !(bytes instanceof Uint8Array) ||
      bytes.length !== sample.length ||
      bytes.buffer.byteLength !== sample.length
    )
      return false;
    for (let i = 0; i < sample.length; i += 8) {
      sample[i] = bytes[i] / 255;
      sample[i + 1] = 1 - bytes[i + 1] / 255;
      sample[i + 2] = Math.max(0.02, (0.46 * bytes[i + 2]) / 255);
      sample[i + 3] = (0.0083 * bytes[i + 3]) / 255;
      sample[i + 4] = Math.max(0.16, bytes[i + 4] / 255);
      sample[i + 5] = Math.PI * (0.5 - bytes[i + 5] / 255);
      sample[i + 6] = (2 * bytes[i + 6]) / 255 - 1;
      sample[i + 7] = 0.14 + (0.24 * bytes[i + 7]) / 255;
    }
    received = now;
    return true;
  }
  const fade = (now) => Math.max(0, Math.min(1, (235 + received - now) / 140));
  function read(lens, response, body, drag, now = performance.now()) {
    const gain = fade(now);
    for (let i = 0; i < sample.length; i += 8) {
      const strength = sample[i + 3] * gain;
      (i ? body : lens).set(sample[i], sample[i + 1], sample[i + 2], strength);
      if (strength > 0) (i ? drag : response).set(sample[i + 4], sample[i + 5], sample[i + 6], sample[i + 7]);
    }
  }

  // Canvas uses two overlapping bands cut from a local copy made
  // after metering. Never read the screen back into JavaScript.
  function paint(c, caption, now = performance.now()) {
    const gain = fade(now);
    if (!gain) return;
    const { canvas } = c,
      { width: w, height: h } = canvas;
    for (let i = 0; i < sample.length; i += 8) {
      const r = sample[i + 2] * h,
        stretch = sample[i + 4],
        angle = -sample[i + 5],
        spin = sample[i + 6],
        edge = sample[i + 7];
      const strength = Math.min(gain * sample[i + 3] * h, 0.28 * r * edge * stretch);
      if (strength < 0.24) continue;
      const x = Math.round(w * sample[i]),
        y = Math.round(h * (1 - sample[i + 1]));
      const radius = Math.ceil(r * 1.44 + 3);
      const left = Math.max(0, x - radius),
        top = Math.max(0, y - radius);
      const width = Math.min(w, x + radius) - left,
        height = Math.min(h, y + radius) - top;
      if (!patch) patch = document.createElement('canvas').getContext('2d', { alpha: false });
      if (patch.canvas.width < width) patch.canvas.width = Math.ceil(width / 128) * 128;
      if (patch.canvas.height < height) patch.canvas.height = Math.ceil(height / 128) * 128;
      patch.drawImage(canvas, left, top, width, height, 0, 0, width, height);
      c.save();
      c.resetTransform();
      c.globalCompositeOperation = 'source-over';
      if (caption) {
        const { x: u, y: v, width: a, height: b } = caption;
        c.beginPath();
        c.rect(0, 0, w, h);
        c.rect(w * (u - a * 0.64), h * (1 - v - b * 0.64), w * a * 1.28, h * b * 1.28);
        c.clip('evenodd');
      }
      c.translate(x, y);
      const zoom = 1 - (strength / r) * (1 - 0.69 * Math.abs(spin));
      for (const band of [0.87, 0.43]) {
        c.save();
        c.beginPath();
        for (const k of [1 + edge * band, 1 - edge * band]) {
          c.moveTo(Math.cos(angle) * r * k, Math.sin(angle) * r * k);
          c.ellipse(0, 0, r * k, r * stretch * k, angle, 0, 2 * Math.PI);
        }
        c.clip('evenodd');
        c.rotate((spin * strength) / r);
        c.scale(zoom, zoom);
        c.globalAlpha = band > 0.5 ? 0.38 : 0.68;
        c.drawImage(patch.canvas, 0, 0, width, height, left - x, top - y, width, height);
        c.restore();
      }
      c.restore();
    }
  }
  return { accept, read, paint };
}
