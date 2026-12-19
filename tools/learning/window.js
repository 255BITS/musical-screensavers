/* global EXAMPLE, STUDY */
import { ParticleGAN } from '../../src/transport/network.js';

const { panels, budgets, binaries } = STUDY;
const { cues, reference } = EXAMPLE;
const bytes = (source) => Uint8Array.from(atob(source), (s) => s.charCodeAt(0));
const targets = new DataView(bytes(reference).buffer);
const find = (id) => document.getElementById(id);
const axis = find('curve');
const metric = find('metric'),
  time = find('time'),
  target = find('target'),
  play = find('play');
const count = (n) => n.toLocaleString('en-US');
const name = (run) => run.version + ' · ' + (run.method === 'joint' ? 'Joint' : 'Split');
const colors = ['#303341', '#65697a', '#afb5c7'];
let pick = 1,
  view = 'best',
  playing = false,
  began;
const graphs = panels.map((run) => {
  const part = document.createElement('article');
  part.innerHTML =
    '<header><h2></h2><span></span></header><canvas width="744" height="480"></canvas><footer><span></span><span></span></footer>';
  const canvas = part.querySelector('canvas');
  canvas.setAttribute('aria-label', name(run) + ' at this point in the exit');
  part.querySelector('h2').textContent = name(run);
  find('panels').append(part);
  return {
    run,
    label: part.querySelector('header span'),
    step: part.querySelector('footer span'),
    unique: part.querySelector('footer span:last-child'),
    c: canvas.getContext('2d'),
  };
});
const steps = budgets.map((n, i) => {
  const b = document.createElement('button');
  b.textContent = count(n);
  b.onclick = () => {
    pick = i;
    choose();
  };
  find('steps').append(b);
  return b;
});

function pose() {
  const t = +time.value;
  let cx = 0,
    cy = 0;
  const scale = find('lens').checked ? 2.5 : 1;
  if (scale > 1) {
    for (let i = 0; i < 384; i++) {
      cx += targets.getInt16(4 * (384 * t + i), true) / (32767 * 384);
      cy += targets.getInt16(4 * (384 * t + i) + 2, true) / (32767 * 384);
    }
  }
  const condition = Float32Array.from(cues[t], (x) => 0.42 * x);
  find('percent').textContent = Math.round((100 * t) / (cues.length - 1)) + '%';
  for (const { net, c, run } of graphs) {
    const values = net.table(condition);
    c.clearRect(0, 0, 744, 480);
    c.save();
    c.translate(372, 240);
    c.strokeStyle = colors[0];
    c.lineWidth = 1.4;
    c.beginPath();
    for (let i = -3; i <= 3; i++) {
      c.moveTo(112 * i, -224);
      c.lineTo(112 * i, 224);
      if (Math.abs(i) <= 2) {
        c.moveTo(-336, 112 * i);
        c.lineTo(336, 112 * i);
      }
    }
    c.stroke();
    c.globalAlpha = 0.76;
    c.strokeStyle = colors[1];
    c.beginPath();
    c.moveTo(-336, 0);
    c.lineTo(336, 0);
    c.moveTo(0, -224);
    c.lineTo(0, 224);
    c.stroke();
    if (target.checked) {
      c.globalAlpha = 0.31;
      c.strokeStyle = '#fafffa';
      c.lineWidth = 1.35;
      c.beginPath();
      for (let i = 0; i < 384; i++) {
        const offset = 4 * (384 * t + i);
        const x = scale * 184 * (targets.getInt16(offset, true) / 32767 - cx);
        const y = -scale * 184 * (targets.getInt16(offset + 2, true) / 32767 - cy);
        c.moveTo(x + 4, y);
        c.arc(x, y, 4, 0, 2 * Math.PI);
      }
      c.stroke();
    }
    c.fillStyle = run.color;
    c.globalCompositeOperation = 'lighter';
    for (const [r, alpha] of [
      [8, 0.042],
      [3.1, 0.59],
    ]) {
      c.globalAlpha = alpha;
      c.beginPath();
      for (let j = 0; j < values.length; j += 8) {
        const x = (values[j] - cx) * 184 * scale,
          y = -(values[j + 1] - cy) * 184 * scale;
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, Math.PI * 2);
      }
      c.fill();
    }
    c.restore();
  }
}

function positions(width, i) {
  return 62 + (i * (width - 89)) / (budgets.length - 1);
}
function chart() {
  const width = Math.max(256, axis.clientWidth),
    height = axis.clientHeight;
  axis.width = Math.round(width * 2);
  axis.height = height * 2;
  const c = axis.getContext('2d');
  c.scale(2, 2);
  const values = panels.flatMap((run) => run.runs.map((row) => row[view][metric.value]));
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const spread = Math.max(0.0001, hi - lo);
  const y = (v) => 18 + ((height - 56) * (hi - v)) / spread;
  c.font = '12px system-ui';
  c.textAlign = 'right';
  for (let j = 0; j <= 3; j++) {
    const v = lo + ((hi - lo) * j) / 3;
    c.fillStyle = colors[2];
    c.fillText(v.toFixed(3), 47, y(v) + 4);
    c.fillStyle = colors[0];
    c.fillRect(58, y(v), width - 75, 1);
  }
  c.textAlign = 'center';
  for (const [i, n] of budgets.entries()) {
    const x = positions(width, i);
    if (i === pick) {
      c.fillStyle = '#c3ffff10';
      c.fillRect(x - 12, 5, 24, height - 28);
    }
    c.fillStyle = i === pick ? '#e6f7f6' : colors[2];
    c.fillText(n / 1000 + 'k', x, height - 8);
  }
  for (const { runs, color } of panels) {
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = 2.2;
    c.beginPath();
    const coords = runs.map((r, i) => [positions(width, i), y(r[view][metric.value])]);
    coords.forEach(([x, y]) => c.lineTo(x, y));
    c.stroke();
    coords.forEach(([x, y], i) => {
      c.beginPath();
      c.arc(x, y, i === pick ? 5.6 : 3.4, 0, Math.PI * 2);
      c.fill();
      if (i === pick) {
        c.fillStyle = '#141722';
        c.beginPath();
        c.arc(x, y, 2.4, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = color;
      }
    });
  }
}
function table() {
  const tbody = document.querySelector('tbody');
  tbody.replaceChildren();
  for (const run of panels)
    for (const entry of run.runs) {
      const row = entry[view];
      const tr = tbody.insertRow();
      for (const text of [
        name(run),
        count(row.budget),
        count(row.selected),
        ...['score', 'w1', 'velocity_error', 'center_error', 'spread_error', 'mean_rank'].map((k) =>
          row[k].toFixed(5)
        ),
      ]) {
        tr.insertCell().textContent = text;
      }
    }
}
function choose() {
  steps.forEach((b, i) => b.setAttribute('aria-pressed', String(i === pick)));
  for (const graph of graphs) {
    const r = graph.run.runs[pick][view];
    graph.net = new ParticleGAN(bytes(binaries[r.sha256]));
    graph.label.textContent = r[metric.value].toFixed(5);
    graph.step.textContent = 'Step ' + count(r.selected);
    graph.unique.textContent = r.unique + ' / 384 distinct';
  }
  chart();
  pose();
}
function stop() {
  playing = false;
  play.textContent = 'Play exit';
}
function tick(now) {
  if (!playing) return;
  time.value = Math.min(cues.length - 1, Math.floor(Math.max(0, now - began) / 55));
  pose();
  if (+time.value === cues.length - 1) stop();
  else requestAnimationFrame(tick);
}
play.onclick = () => {
  if (playing) return stop();
  playing = true;
  play.textContent = 'Pause';
  if (+time.value === cues.length - 1) time.value = 0;
  began = performance.now() - +time.value * 55;
  requestAnimationFrame(tick);
};
axis.onclick = (e) => {
  const width = axis.clientWidth;
  pick = Math.max(
    0,
    Math.min(budgets.length - 1, Math.round(((e.offsetX - 62) * (budgets.length - 1)) / (width - 89)))
  );
  choose();
};
time.oninput = () => {
  stop();
  pose();
};
target.onchange = find('lens').onchange = pose;
metric.onchange = choose;
const views = [...document.querySelectorAll('[data-view]')];
for (const b of views)
  b.onclick = () => {
    view = b.dataset.view;
    for (const button of views) button.setAttribute('aria-pressed', String(button === b));
    table();
    choose();
  };
new ResizeObserver(chart).observe(axis);
table();
choose();
