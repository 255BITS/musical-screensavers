// Steam can create the BrowserView at 1x1 and resize it before the first
// listener is installed. Always keep a useful drawing buffer, and poll the
// cheap layout dimensions along with the normal resize notification.
export function viewport(maxWidth, width = innerWidth, height = innerHeight, dpr = devicePixelRatio) {
  if (width < 64 || height < 64) return [maxWidth, Math.round((maxWidth * 9) / 16)];
  const s = Math.min(dpr || 1, maxWidth / width, maxWidth / height);
  return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))];
}
export function watchSize(resize) {
  let w = 0,
    h = 0,
    d = 0;
  const update = () => {
    if (w === innerWidth && h === innerHeight && d === devicePixelRatio) return;
    w = innerWidth;
    h = innerHeight;
    d = devicePixelRatio;
    resize();
  };
  addEventListener('resize', update);
  update();
  return update;
}
