import { ParticleGAN } from '../../src/transport/network.js';

import { traces } from './traces.js';

const evidence = JSON.parse(document.querySelector('#data').textContent);

const host = document.querySelector('#pair');
const press = document.querySelector('#marks');
const audit = document.querySelector('#audit');
const lens = document.querySelector('#lens');
const crowd = document.querySelector('#crowd');
const intro = document.querySelector('.intro');
const headings = {
  relief: 'Relief',
  cubic: 'Cubic',
  'plain-cubic': 'Uniform cubic',
  balance: 'Batch vote',
  'local-balance': 'Single vote',
  'deep-relief': 'Long relief',
  'plain-relief': 'Uniform relief',
  'blank-relief': 'Five zeros',
  section: 'Section',
  'blank-section': 'Section control',
  screen: 'Tuned screen',
  transverse: 'Quarter turn',
  null8: 'Eight zeros',
  hatch: 'Fixed hatch',
  renew: 'Original view',
  gravity: 'Gravity · 0.18.1',
};
traces(
  evidence.find((mark) => mark.id === 'roman61'),
  headings
);
const decode = (data) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const analyses = new WeakMap();
const fmt = (x) => (100 * x).toFixed(2) + '%';
const sides = [];
const probe = [0.5, 0.5];
let subject,
  auditGaps = true,
  crowded = false,
  enlarged = false;
const dim = 48,
  padding = 16,
  extent = 80;

function inspect(mark, result) {
  if (analyses.has(result)) return analyses.get(result);
  const net = new ParticleGAN(decode(result.weights));
  const particles = net.table();
  const mask = decode(mark.mask);
  const hits = new Uint8Array(extent * extent);
  const misses = [];
  function bin(x) {
    return Math.min(extent - 1, Math.max(0, Math.floor((x * dim) / 1.7 + padding + dim / 2)));
  }
  for (let i = 0; i < particles.length; i += 2) {
    hits[bin(particles[i]) + extent * bin(particles[i + 1])] = 1;
  }
  let cells = 0;
  for (let i = 0; i < dim * dim; i++) {
    if (!(mask[i >> 3] & (128 >> (i % 8)))) continue;
    cells++;
    const x = i % dim,
      y = Math.floor(i / dim),
      k = x + padding + extent * (y + padding);
    let found = false;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) found ||= !!hits[k + dx + dy * extent];
    if (!found) misses.push([x, y]);
  }
  // The archived audit runs in float64. Float32 in the player can put
  // a grain on the neighbouring side of a bin edge.
  if (Math.abs(cells * (1 - result.coverage) - misses.length) > 1.01)
    throw Error('Coverage drift on ' + mark.id);
  // Find near pairs among the actual rows in this browser. Dividing
  // the median by the reported ratio recovers the harmonic mean of
  // the four independent reference medians in the validation audit.
  const near = new Float64Array(net.count).fill(Infinity);
  for (let i = 0; i < near.length; i++) {
    const x = particles[2 * i],
      y = particles[2 * i + 1];
    for (let j = 0; j < i; j++) {
      const dx = x - particles[2 * j],
        dy = y - particles[2 * j + 1];
      const d = dx * dx + dy * dy;
      if (d < near[i]) near[i] = d;
      if (d < near[j]) near[j] = d;
    }
  }
  const limit = near.slice().sort()[net.count / 2 - 1] / (4 * result.spacing) ** 2;
  const dense = Uint8Array.from(near, (r) => Number(r < limit));
  const sample = { particles, misses, cells, dense };
  analyses.set(result, sample);
  return sample;
}

function viewport(c) {
  const [h, w] = subject.shape;
  const k = 0.81 * Math.min(c.width / w, c.height / h);
  return [k * w, k * h];
}

function paint({ canvas, colour, sample }) {
  const g = canvas.getContext('2d');
  const [w, h] = viewport(canvas);
  const x = canvas.width / 2,
    y = canvas.height / 2;
  const zoom = enlarged ? 3 : 1;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.save();
  g.translate(x, y);
  g.scale(zoom, zoom);
  g.translate(-(enlarged ? probe[0] : 0.5) * w, -(enlarged ? probe[1] : 0.5) * h);
  const [cw, ch] = [w / dim, h / dim];
  if (auditGaps) {
    g.lineWidth = 0.7 / zoom;
    g.strokeStyle = '#87c2b025';
    g.beginPath();
    for (let i = 0; i <= dim; i++) {
      g.moveTo(i * cw, 0);
      g.lineTo(i * cw, h);
      g.moveTo(0, i * ch);
      g.lineTo(w, i * ch);
    }
    g.stroke();
    g.fillStyle = '#fc7354';
    for (const [u, v] of sample.misses) g.fillRect(u * cw + 0.4, v * ch + 0.4, cw - 0.8, ch - 0.8);
  }
  const p = sample.particles;
  const r = Math.max(1.1, Math.min(2.45, Math.sqrt(w * h) / 220));
  g.fillStyle = colour;
  g.globalAlpha = 0.84;
  for (let i = 0; i < p.length; i += 2) {
    if (crowded) g.fillStyle = sample.dense[i / 2] ? '#fc7354' : colour;
    g.beginPath();
    g.arc((p[i] / 1.7 + 0.5) * w, (p[i + 1] / 1.7 + 0.5) * h, r, 0, 2 * Math.PI);
    g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = colour;
  g.lineWidth = 1.7 / zoom;
  for (const a of [0, 1])
    for (const b of [0, 1]) {
      g.beginPath();
      g.moveTo(a * w + ((2 * a - 1) * 11) / zoom, b * h);
      g.lineTo(a * w, b * h);
      g.lineTo(a * w, b * h + ((2 * b - 1) * 11) / zoom);
      g.stroke();
    }
  g.restore();
  if (enlarged) {
    g.strokeStyle = '#fff7db99';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, 21, 0, 2 * Math.PI);
    g.stroke();
  }
}

function bands(side, id) {
  const row = side.root.querySelector('.waves');
  row.replaceChildren();
  if (id !== 'transverse' && id !== 'screen') return;
  for (const [a, b] of subject.waves) {
    const [x, y] = id === 'screen' ? [a, b] : [-b, a];
    const angle = Math.atan2(x, -y);
    const spacing = 15 / Math.sqrt(x * x + y * y);
    const stamp = document.createElement('i');
    stamp.style.backgroundImage =
      'repeating-linear-gradient(' +
      angle +
      'rad,transparent,transparent ' +
      spacing * 0.66 +
      'px,' +
      side.colour +
      ' ' +
      spacing * 0.66 +
      'px,' +
      side.colour +
      ' ' +
      spacing +
      'px)';
    row.append(stamp);
  }
}

function render() {
  for (const [k, button] of [...press.children].entries())
    button.setAttribute('aria-pressed', evidence[k] === subject);
  audit.setAttribute('aria-pressed', auditGaps);
  lens.setAttribute('aria-pressed', enlarged);
  crowd.setAttribute('aria-pressed', crowded);
  document.querySelector('.gap').parentElement.style.visibility = auditGaps || crowded ? 'visible' : 'hidden';
  document.querySelector('#legend').textContent = crowded ? 'Close neighbours' : 'Missed ink';
  const choices = Object.entries(subject.views);
  const blocked = choices.filter(([, r]) => r.rejected);
  document.querySelector('#omitted').textContent = blocked
    .map(
      ([key, r]) =>
        headings[key] +
        ' did not qualify for ' +
        subject.name.toLowerCase() +
        '. Its test W1 of ' +
        r.rejected.toFixed(4) +
        ' exceeded the 0.022 limit.'
    )
    .join(' ');

  const [a, b] = sides.map((s) => s.select.value);
  if (a === b) intro.textContent = 'The same weights and input rows reproduce every grain in both views.';
  else if (subject.id === 'roman61' && a === 'transverse' && b === 'screen' && auditGaps)
    intro.innerHTML =
      'Quarter turn scores better on distance. Look closely at the gaps inside its two bars. <strong>Where did the ink go?</strong>';
  else if (subject.fine || crowded) {
    const first = subject.views[a],
      second = subject.views[b];
    intro.textContent =
      subject.name +
      ' · Compared with independent ink, typical spacing is ' +
      fmt(first.spacing) +
      ' for ' +
      headings[a] +
      ' and ' +
      fmt(second.spacing) +
      ' for ' +
      headings[b] +
      '.';
  } else {
    const first = subject.views[a],
      second = subject.views[b];
    const higher = first.coverage > second.coverage ? headings[a] : headings[b];
    const gap = 100 * Math.abs(first.coverage - second.coverage);
    intro.textContent =
      subject.name +
      ' · ' +
      (gap < 0.005
        ? 'Both generators cover the same fraction of ink. Compare the grain patterns.'
        : higher + ' covers ' + gap.toFixed(2) + ' percentage points more ink on the reference grid.');
  }
  for (const side of sides) {
    const { root, select, canvas } = side;
    const id = select.value,
      data = subject.views[id];
    const sample = (side.sample = inspect(subject, data));
    const label =
      headings[id] + ' · ' + subject.name + ' · ' + sample.misses.length + ' missed cells of ' + sample.cells;
    canvas.setAttribute('aria-label', label);
    root.querySelector('.caption').textContent =
      (crowded
        ? sample.dense.reduce((x, y) => x + y) + ' grains with near neighbours'
        : sample.misses.length + ' of ' + sample.cells + ' cells missed') +
      ' · Step ' +
      data.selected.toLocaleString('en-US') +
      ' of ' +
      data.steps.toLocaleString('en-US');
    for (const el of root.querySelectorAll('[data-k]')) {
      const key = el.dataset.k;
      el.textContent =
        key === 'test'
          ? data.test.toFixed(4)
          : key === 'coverage'
            ? fmt(data[key])
            : data[key].toFixed(2) + '×';
    }
    bands(side, id);
    paint(side);
  }
}
// Aim the lens at actual ink. The centre of '=' or '°' is empty.
function centerLens() {
  const mask = decode(subject.mask);
  let distance = Infinity;
  for (let i = 0; i < dim * dim; i++) {
    if (!(mask[i >> 3] & (128 >> (i % 8)))) continue;
    const x = ((i % dim) + 0.5) / dim,
      y = (Math.floor(i / dim) + 0.5) / dim;
    const d = (x - 0.5) ** 2 + (y - 0.5) ** 2;
    if (d < distance) {
      distance = d;
      probe[0] = x;
      probe[1] = y;
    }
  }
}
function setProbe(nx, ny) {
  probe[0] = Math.max(0, Math.min(1, nx));
  probe[1] = Math.max(0, Math.min(1, ny));
  sides.forEach(paint);
}
function choose(mark, reset = false) {
  const swap = reset || subject?.fine !== mark.fine;
  subject = mark;
  if (swap) {
    crowded = !!mark.fine;
    auditGaps = !crowded;
    enlarged = false;
  }
  const defaults =
    mark.id === 'roman247'
      ? ['plain-cubic', 'cubic']
      : mark.fine
        ? ['gravity', 'relief']
        : ['transverse', 'screen'];
  const available = Object.keys(mark.views).filter((k) => !mark.views[k].rejected);
  sides.forEach(({ select }, i) => {
    const name = swap ? defaults[i] : select.value;
    select.replaceChildren();
    for (const [key, v] of Object.entries(mark.views)) {
      const option = new Option(headings[key], key);
      option.disabled = !!v.rejected;
      select.add(option);
    }
    select.value = available.includes(name)
      ? name
      : available.includes(defaults[i])
        ? defaults[i]
        : available[i % available.length];
  });
  centerLens();
  render();
}
for (const mark of evidence) {
  const button = document.createElement('button');
  button.setAttribute('aria-label', mark.name);
  button.title = mark.name;
  const symbol = document.createElement('b');
  if (mark.symbol) symbol.textContent = mark.symbol;
  else
    symbol.innerHTML =
      '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 17Q25-1 29 3Q33 7 15 20ZM12 17C7 14 5 25 2 27Q16 29 15 20Z"/></svg>';
  const label = document.createElement('span');
  label.textContent = mark.name;
  button.append(symbol, label);
  button.onclick = () => choose(mark);
  press.append(button);
}
for (const label of ['First training view', 'Second training view']) {
  const root = document.querySelector('#pane').content.firstElementChild.cloneNode(true);
  host.append(root);
  const select = root.querySelector('select'),
    canvas = root.querySelector('canvas');
  select.setAttribute('aria-label', label);
  select.onchange = render;
  const side = { root, canvas, select, colour: getComputedStyle(root).getPropertyValue('--accent').trim() };
  sides.push(side);
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    const [w, h] = viewport(canvas);
    setProbe(
      0.5 + (((e.clientX - rect.left) / rect.width - 0.5) * canvas.width) / w,
      0.5 + (((e.clientY - rect.top) / rect.height - 0.5) * canvas.height) / h
    );
  }
  canvas.onpointermove = (e) => {
    if (enlarged) point(e);
  };
  canvas.onpointerdown = (e) => {
    if (!enlarged) {
      enlarged = true;
      render();
    }
    point(e);
  };
  canvas.onkeydown = (e) => {
    if (e.key === 'Escape') {
      enlarged = false;
      render();
      return;
    }
    const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!dir) return;
    e.preventDefault();
    if (!enlarged) {
      enlarged = true;
      render();
    }
    setProbe(probe[0] + dir[0] / dim, probe[1] + dir[1] / dim);
  };
}
crowd.onclick = () => {
  crowded = !crowded;
  auditGaps = false;
  render();
};
audit.onclick = () => {
  crowded = false;
  auditGaps = !auditGaps;
  render();
};
lens.onclick = () => {
  enlarged = !enlarged;
  centerLens();
  render();
};
function reset() {
  choose(evidence[0], true);
}
document.querySelector('#reset').onclick = reset;
reset();
