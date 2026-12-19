import { ParticleGAN } from '../../src/transport/network.js';

const comma = (x) => x.toLocaleString('en-US');
const colours = ['#abe8cb', '#ffce75', '#ff977a'];

function draw(canvas, bytes, frame, aspect) {
  const values = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
  const points = new ParticleGAN(values).table();
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const fit = Math.max(0.98, frame.extent + 0.05);
  const scale = (0.47 * Math.min(w / aspect, h)) / fit;
  const X = (x) => w * 0.5 + x * scale * aspect;
  const Y = (y) => h * 0.5 + y * scale;
  g.clearRect(0, 0, w, h);
  const edges = frame.edges;
  for (const j of [0, 1]) {
    g.fillStyle = colours[j] + '20';
    g.strokeStyle = colours[j] + 'a0';
    const rect = [X(-0.85), Y(edges[2 * j]), X(0.85) - X(-0.85), Y(edges[2 * j + 1]) - Y(edges[2 * j])];
    g.fillRect(...rect);
    g.strokeRect(...rect);
  }
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i],
      y = points[i + 1];
    const band =
      Math.abs(x) > 0.85 ? 2 : y >= edges[0] && y < edges[1] ? 0 : y >= edges[2] && y < edges[3] ? 1 : 2;
    g.fillStyle = colours[band];
    g.fillRect(X(x) - 1.5, Y(y) - 1.5, 3, 3);
  }
}

function repeated(streams) {
  if (!streams) return () => {};
  const table = document.querySelector('#streams');
  const best = table.querySelector('#pick');
  const follow = table.querySelector('#follow');
  const when = table.querySelector('caption span');
  table.hidden = false;
  let step,
    useBest = true;
  const cells = [];
  for (const [key, stream] of Object.entries(streams).sort(([a], [b]) => (b === '1729') - (a === '1729'))) {
    const line = table.querySelector('tbody').insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = key;
    line.append(label);
    for (const mode of ['relief', 'local-balance', 'balance', 'transverse']) {
      const cell = line.insertCell();
      cells.push([cell, stream[mode]]);
    }
  }
  function draw(current) {
    step = current;
    when.textContent = useBest ? 'at the best recorded score' : 'at step ' + comma(step);
    for (const [cell, series] of cells) {
      const t = useBest ? series.selected : step;
      const n = series.strip[t / 100 - 1];
      cell.textContent = comma(n);
      cell.title = 'Step ' + comma(t);
      cell.style.setProperty('--width', (100 * n) / 1024 + '%');
      cell.classList.toggle('scarce', n < 1024 / 2);
    }
  }
  best.onclick = follow.onclick = (e) => {
    useBest = e.currentTarget === best;
    best.setAttribute('aria-pressed', String(useBest));
    follow.setAttribute('aria-pressed', String(!useBest));
    draw(step);
  };
  return draw;
}

export function traces(study, headings) {
  if (!study?.replays?.length) return;
  const wrap = document.querySelector('#trace');
  wrap.hidden = false;
  const repeat = repeated(study.streams);
  const track = wrap.querySelector('#step');
  const play = wrap.querySelector('#run');
  const stages = Object.keys(study.replays[0].relief.weights).map(Number);
  track.max = stages.length - 1;
  track.value = track.max;
  let showing = 0,
    timer;
  const panes = ['relief', 'balance'].map((view, i) => {
    const pane = wrap.querySelector('#roll').content.firstElementChild.cloneNode(true);
    const chooser = pane.querySelector('select');
    chooser.setAttribute('aria-label', (i ? 'Right' : 'Left') + ' training replay');
    for (const key of ['relief', 'balance', 'local-balance', 'transverse'])
      chooser.add(new Option(headings[key], key));
    chooser.value = view;
    chooser.onchange = () => {
      stop();
      refresh();
    };
    const jump = (step) => {
      stop();
      track.value = String(stages.indexOf(step));
      refresh();
    };
    pane.querySelector('.pickstep').onclick = () => jump(study.replays[showing][chooser.value].selected);
    const plot = pane.querySelector('svg');
    plot.onclick = (e) => {
      const box = plot.getBoundingClientRect();
      const tick = 100 + ((stages.at(-1) - 100) * (e.clientX - box.left)) / box.width;
      jump(stages.reduce((a, b) => (Math.abs(tick - a) < Math.abs(tick - b) ? a : b)));
    };
    wrap.querySelector('#rolls').append(pane);
    return { pane, chooser };
  });
  function refresh() {
    const step = stages[track.valueAsNumber];
    repeat(step);
    const label = 'Step ' + comma(step);
    wrap.querySelector('#when').value = label + ' / ' + comma(stages.at(-1));
    track.setAttribute('aria-valuetext', label);
    const place = (step) => (480 * (step - 100)) / (stages.at(-1) - 100);
    for (const { pane, chooser } of panes) {
      const view = chooser.value;
      const { frames, weights, selected } = study.replays[showing][view];
      const snap = frames[step / 100 - 1];
      draw(pane.querySelector('canvas'), weights[step], snap, study.shape[1] / study.shape[0]);
      const jump = pane.querySelector('.pickstep');
      jump.textContent = 'Best at ' + comma(selected);
      jump.setAttribute('aria-label', headings[view] + ' · Jump to best step ' + comma(selected));
      jump.setAttribute('aria-pressed', String(step === selected));
      pane.querySelector('.pickline span').textContent = 'Validation ' + snap.score.toFixed(4);
      pane.querySelector('.rows').textContent = comma(snap.distinct) + ' distinct';
      const labels = [
        'Upper ' + comma(snap.top),
        'Lower ' + comma(snap.bottom),
        'Outside ' + comma(snap.outside),
      ];
      pane.querySelector('.count').replaceChildren(
        ...labels.map((label, i) => {
          const el = document.createElement('span');
          el.className = ['above', 'below', 'off'][i];
          el.textContent = label;
          return el;
        })
      );
      pane.querySelector('canvas').setAttribute('aria-label', [headings[view], label, ...labels].join(', '));
      for (const [key, field] of [
        ['.above', 'top'],
        ['.below', 'bottom'],
      ]) {
        const path = frames.map((f) => place(f.step) + ',' + (78 - (68 * f[field]) / 2048)).join(' L');
        pane.querySelector('svg ' + key).setAttribute('d', 'M' + path);
      }
      pane.querySelector('.cursor').setAttribute('transform', 'translate(' + place(step) + ' 0)');
    }
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = 'Play';
  }
  const switches = study.replays.map(({ relief }, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = relief.device === 'cpu' ? 'CPU' : 'GPU';
    el.title = 'PyTorch ' + relief.torch;
    el.setAttribute('aria-pressed', String(!i));
    el.onclick = () => {
      stop();
      showing = i;
      for (const b of switches) b.setAttribute('aria-pressed', String(b === el));
      refresh();
    };
    wrap.querySelector('.machines').append(el);
    return el;
  });
  play.onclick = () => {
    if (timer) return stop();
    if (track.valueAsNumber === stages.length - 1) track.value = 0;
    refresh();
    play.textContent = 'Pause';
    timer = setInterval(() => {
      track.stepUp();
      refresh();
      if (track.valueAsNumber === stages.length - 1) stop();
    }, 450);
  };
  track.oninput = () => {
    stop();
    refresh();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  refresh();
}
