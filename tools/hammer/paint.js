const colors = ['#ffc07a', '#80efcf', '#c6a7ff'];
const coral = '#ff8988';
function context(canvas) {
  const scale = Math.min(3, window.devicePixelRatio || 1);
  const { width: w, height: h } = canvas.getBoundingClientRect();
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  return { c, w, h };
}

export function waveform(canvas, source, duration) {
  const { c, w, h } = context(canvas);
  for (let i = 0; i < w; i++) {
    const a = Math.floor((source.x.length * i) / w),
      b = Math.floor((source.x.length * (i + 1)) / w);
    let v = 0;
    for (let j = a; j < b; j++) v = Math.max(v, Math.abs(source.x[j]), Math.abs(source.right?.[j] ?? 0));
    const height = Math.min(h - 19, 1 + Math.sqrt(v) * (h - 19) * 1.02);
    c.fillStyle = '#7894ab';
    c.fillRect(i, h * 0.36 - height / 2, 0.85, height);
  }
  c.fillStyle = '#9db4c6';
  c.font = '10px monospace';
  for (let sec = 0; sec < duration - 0.45; sec += duration > 9 ? 2 : 1)
    c.fillText(sec + 's', 2 + (sec * w) / duration, h - 4);
}

export function marks(canvas, row, duration, highlight) {
  const { c, w, h } = context(canvas);
  const x = (t) => (t * w) / duration;
  const y = (lane) => ((2.5 - lane) * h) / 3;
  const r = Math.max(2.3, Math.min(4, w / 161));
  c.fillStyle = '#1c2d3b';
  for (let i = 0; i < 3; i++) c.fillRect(0, Math.floor(y(i)), w, 1);
  c.fillStyle = '#20313f';
  for (let i = 0; i < duration; i++) c.fillRect(Math.floor(x(i)), 0, 1, h);
  if (row.notes) {
    c.fillStyle = '#85a1be0c';
    c.fillRect(0, 0, x(0.93), h);
    c.fillRect(x(12.21), 0, w - x(12.21), h);
  }
  if (highlight) {
    const size = Math.max(10, (w * 0.19) / duration);
    c.fillStyle = '#ffe7b533';
    c.fillRect(x(highlight.t) - 0.35 * size, y(highlight.lane) - h / 6, size, h / 3);
  }
  for (const n of row.notes ?? []) {
    const a = x(n.at),
      b = y(n.lane);
    c.fillStyle = '#dceefa99';
    c.fillRect(a - 0.55, b - 7, 1.1, 14);
    if (!n.done) {
      c.fillStyle = '#0c1723';
      c.strokeStyle = colors[n.lane];
      c.lineWidth = 1.35;
      c.beginPath();
      c.arc(a, b, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }
  for (const { lane, t, note, force } of row.strikes) {
    const a = x(t),
      b = y(lane);
    const col = colors[lane];
    if (note || !row.notes) {
      if (note) {
        c.fillStyle = col;
        c.fillRect(x(note.at), b - 0.65, a - x(note.at), 1.3);
      }
      const size = r * (0.79 + 0.36 * Math.min(1, force));
      c.fillStyle = col + '30';
      c.beginPath();
      c.arc(a, b, size + 2.7, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = col;
      c.beginPath();
      c.arc(a, b, size, 0, Math.PI * 2);
      c.fill();
    } else {
      c.strokeStyle = coral;
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(a - r, b - r);
      c.lineTo(a + r, b + r);
      c.moveTo(a - r, b + r);
      c.lineTo(a + r, b - r);
      c.stroke();
    }
  }
}
