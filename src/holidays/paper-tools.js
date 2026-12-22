const { sin } = Math;

export function sheet(width, height, draw) {
  const page = document.createElement('canvas');
  page.width = width;
  page.height = height;
  draw(page.getContext('2d'));
  return page;
}

export function fade(c, alpha = 1) {
  c.globalAlpha = alpha;
  c.globalCompositeOperation = 'source-over';
}

// Repeat what is drawn above a waterline below it, in strips that sway.
export function mirror(c, level, width, height, t, tint, calm = 1) {
  const m = c.getTransform();
  const px = (y) => m.d * y + m.f;
  const deep = height / 2 - level;
  const strips = 44,
    size = deep / strips;
  c.fillStyle = tint;
  c.fillRect(-width / 2, level, width, deep);
  c.globalAlpha = 0.62;
  for (let i = 0; i < strips; i++) {
    const y = i * size;
    const top = px(level - 1.55 * (y + size));
    if (top < 0) break;
    const sway = calm * (1 + 0.16 * i) * sin(i * 0.9 - t * 2.3 + 1.7 * sin(i * 0.31 + t));
    c.drawImage(
      c.canvas,
      0,
      top,
      c.canvas.width,
      Math.max(1, m.d * 1.55 * size),
      -width / 2 + sway,
      level + y,
      width,
      size + 0.6,
    );
  }
  c.globalAlpha = 1;
}
