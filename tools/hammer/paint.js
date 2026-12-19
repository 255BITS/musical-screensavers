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

// The first 49 readings are checked against the short run in bundle.mjs.
// Draw only their shared trace, with a single scale across all eight seeds.
export function checkpoints(canvas, fit, step, top, floor) {
  const { c, w, h } = context(canvas);
  if (w < 80 || h < 60) return;
  const x = (n) => 40 + ((n - 100) * (w - 64)) / (fit.steps - 100);
  const y = (error) => h - 27 - ((error - floor) * (h - 39)) / (top - floor);
  c.font = '11px monospace';
  c.lineWidth = 1;
  for (let v = floor; v < top + 0.0001; v += 0.025) {
    const row = y(v);
    c.fillStyle = '#243746';
    c.fillRect(40, row, w - 64, 1);
    c.fillStyle = '#a4b7c7';
    c.fillText(v.toFixed(3), 0, row + 4);
  }
  for (const at of [4900, 9800, 14700, 19600]) {
    const col = x(at);
    c.fillStyle = at === 4900 ? '#ffc07a' : '#a4b7c7';
    c.fillText(at.toLocaleString('en-US'), col - 19, h - 6);
    if (at === 4900) c.fillRect(col, 9, 1, h - 35);
  }
  c.beginPath();
  let best = Infinity;
  for (const [i, error] of fit.curve.entries()) {
    const col = x((i + 1) * 100);
    c.fillStyle = (i + 1) * 100 > step ? '#385064' : '#8bd0ff';
    c.fillRect(col - 1.2, y(error) - 1.2, 2.4, 2.4);
    if ((i + 1) * 100 > step) continue;
    if (i) c.lineTo(col, y(best));
    best = Math.min(best, error);
    c.lineTo(col, y(best));
  }
  c.strokeStyle = '#80efcf';
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = '#dae7ef';
  c.fillRect(x(step), 9, 1, h - 35);
  const mark = (at, error, size, color) => {
    c.beginPath();
    c.arc(x(at), y(error), size, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  mark(step, fit.curve[step / 100 - 1], 3, '#f1f3ec');
  mark((fit.curve.indexOf(best) + 1) * 100, best, 4, '#80efcf');
}
