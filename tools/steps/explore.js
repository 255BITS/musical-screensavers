const el = (id) => document.getElementById(id);
const { ledger, curves, controls } = JSON.parse(el('records').textContent);
const number = new Intl.NumberFormat('en-US').format;
const names = Object.keys(ledger);
const integer = (step) => number(step);
const metric = (v) => Number(v).toFixed(5);
const family = (group) => el('family').querySelector('[value="' + group + '"]').textContent;
const label = (name) => {
  const found = /^(roman|grotesk)(\d+)$/.exec(name);
  if (found) return (found[1] === 'roman' ? 'Serif' : 'Sans') + '  ' + String.fromCodePoint(+found[2]);
  return name[0].toUpperCase() + name.slice(1);
};
const trial = (key) =>
  ({
    gravity: 'Gravity',
    matched: 'Matched budgets',
    order: 'Five places',
    'order-blend': 'Five places · blend',
    'order-control': 'Zero control · 32,800',
    'order-mix-control': 'Blend control · 32,800',
    'order-short': 'Five places · short',
    'order-mix-short': 'Five places · short blend',
    'order-old': 'Preferences · 32,800',
    'order-plain': 'Plain · 32,800',
    renew: 'First refit',
    intervals: 'Style intervals',
    blank: 'Zero control',
    null8: 'Eight zeros',
    null32: '32 zeros',
    'extended-21': 'Long split run',
    'deployed-21': 'Long joint run',
    'seed-blank': 'Other seed · blank',
    'seed-intervals': 'Other seed · intervals',
    'fine-relief': 'Relief · 22,800',
    'fine-cubic': 'Cubic · 22,800',
    'deep-relief': 'Long relief',
    transverse: 'Quarter turn',
    screen: 'Tuned screen',
    duet: 'Preferences · blend',
    'duet-control': 'Zero control · blend',
    'duet-plain': 'Plain · blend',
    runoff: 'Runoff',
    'runoff-blend': 'Runoff · blend',
    'duet-long': 'Long preferences · blend',
    'choice-long': 'Plain · long',
    'prefer-long': 'Long preferences',
    'blank-long': 'Long zero control',
    'local-balance': 'Single vote',
    balance: 'Batch vote',
    'wide-base': 'Eight coordinates',
    'wide-order': 'Eight · five places',
    'wide-order-blend': 'Eight · five places · blend',
    'wide-preferences': 'Eight · preferences',
    'wide-runoff': 'Eight · runoff',
    'wide-control': 'Eight · zero control',
    'phase-joint': 'Phase · joint',
    'phase-split': 'Phase · split',
    'phase-intervals': 'Phase · style intervals',
    'path-pairs': 'Adjacent knots',
    'path-flight': 'Grain velocity',
    'path-control': 'Flight · zero control',
    'path-styles': 'Flight · style intervals',
    'global-ranks': 'Whole glyph ranks',
    'rank-control': 'Ranks · zero control',
  })[key] ?? label(key.replaceAll('-', ' '));
const late = ({ fits }) => fits.renew.selected > fits.gravity.steps;
const count = names.filter((n) => late(ledger[n])).length;
el('late').textContent = number(count);
document.querySelector('.bar i').style.width = (100 * count) / names.length + '%';
const selectors = {
  all: () => true,
  late,
  matched: (_, n) => !!controls[n],
  early: (r) => !late(r),
  kept: (r) => r.winner === 'gravity',
  changed: (r) => r.winner !== 'gravity',
  more: (r) => Object.keys(r.fits).length > 2,
};
const list = el('list'),
  plot = el('plot'),
  slider = el('step');
const colors = ['var(--ice)', 'var(--gold)'];
let shown = [],
  id,
  choice,
  lines,
  records,
  limit,
  x,
  left,
  right;
const point = (samples, n) => samples[n / 100 - 1] / 1e7;
function filter() {
  const search = el('search').value.trim().toLowerCase();
  const group = el('family').value;
  shown = names.filter((n) => {
    const r = ledger[n];
    return (
      (group === 'all' || group === r.group) &&
      selectors[el('filter').value](r, n) &&
      (n + ' ' + label(n)).toLowerCase().includes(search)
    );
  });
  list.replaceChildren();
  el('count').textContent = number(shown.length) + (shown.length === 1 ? ' network' : ' networks');
  for (const n of shown) {
    const b = document.createElement('button');
    b.dataset.name = n;
    b.dataset.pick = ledger[n].winner === 'gravity' ? '0.18' : '0.19';
    b.title = n + ' · ' + trial(ledger[n].winner);
    b.textContent = label(n);
    b.onclick = () => select(n);
    list.append(b);
  }
  if (!shown.length) {
    list.textContent = 'No matches. Clear a filter or try a symbol.';
    el('previous').disabled = el('next').disabled = true;
  } else if (el('filter').value === 'matched') select(shown.includes(id) ? id : shown[0], 'matched');
  else if (!shown.includes(id)) select(shown[0]);
  else indicate(true);
}
function indicate(scroll = false) {
  const k = shown.indexOf(id);
  el('previous').disabled = k <= 0;
  el('next').disabled = k < 0 || k >= shown.length - 1;
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const here = list.querySelector('[data-name="' + id + '"]');
  if (!here) return;
  here.setAttribute('aria-current', 'true');
  if (scroll) {
    const row = here.getBoundingClientRect(),
      box = list.getBoundingClientRect();
    if (row.top < box.top || row.bottom > box.bottom)
      list.scrollTop += row.top - box.top - (box.height - row.height) / 2;
  }
}
function select(name, mode) {
  id = name;
  const { fits, winner, group } = ledger[id];
  indicate(true);
  el('kind').textContent = family(group) + '  /  ' + id;
  el('name').textContent = label(id);
  const box = el('fit');
  box.replaceChildren();
  for (const k of Object.keys(fits)) {
    if (k === 'gravity') continue;
    if (k === 'renew' && controls[id]) box.add(new Option(trial('matched'), 'matched'));
    box.add(new Option(trial(k) + (winner === k ? ' ✓' : ''), k));
  }
  const matched = controls[id] && (mode === 'matched' || (!mode && el('filter').value === 'matched'));
  choice = matched
    ? 'matched'
    : mode && Object.hasOwn(fits, mode) && mode !== 'gravity'
      ? mode
      : winner === 'gravity'
        ? (ledger[id].failed_export ?? 'renew')
        : winner;
  box.value = choice;
  box.title = trial(choice);
  el('reference').textContent = el('compared').textContent = matched ? 'Control' : 'Gravity';
  records = matched ? controls[id] : [fits.gravity, fits[choice]];
  lines = matched ? records.map((m) => m.line) : [curves[id].gravity, curves[id][choice]];
  limit = Math.max(...records.map((f) => f.steps));
  slider.max = limit;
  slider.value = records[1].selected;
  el('stamp').textContent = winner === 'gravity' ? 'Gravity retained' : trial(winner) + ' chosen';
  const [baseline, picked] = records;
  const what = choice === 'renew' ? 'The first refit' : 'This trial';
  const relation = picked.selected - baseline.steps;
  const timing =
    relation === 0
      ? 'at the previous budget'
      : integer(Math.abs(relation)) +
        ' steps ' +
        (relation < 0 ? 'before' : 'after') +
        ' the previous budget';
  const identical = baseline.sha256 === picked.sha256;
  let result;
  if (matched) {
    const agree = lines[0].every((v, i) => lines[1][i] === v);
    const cause = identical ? 'The weights are byte for byte identical.' : 'The exported weights differ.';
    result =
      'One machine. Both runs had ' +
      integer(limit) +
      ' steps. ' +
      (agree ? 'Every validation reading matches. ' : '') +
      cause;
    if (picked.sha256 !== fits.renew.sha256)
      result += ' The first refit ran on a different CPU and produced different weights.';
  } else {
    const decision = identical
      ? 'Both exports contain identical weights.'
      : picked.rejected ||
        (ledger[id].failed_export === choice
          ? ledger[id].export_issue || 'This trial failed the export check.'
          : winner === choice
            ? 'The player uses that checkpoint.'
            : picked.rejected === undefined && winner === 'gravity'
              ? 'The player keeps Gravity.'
              : 'Another fit ranked higher in selection.');
    result = what + ' selected its checkpoint ' + timing + '. ' + decision;
  }
  el('decision').textContent = result;
  measurements();
  draw();
  picks();
  try {
    history.replaceState(null, '', '#' + id + '/' + choice);
  } catch {
    /* local-file navigation can be restricted */
  }
}
function measurements() {
  const body = document.querySelector('tbody');
  body.replaceChildren();
  const rows = [
    ['steps', 'Training budget', integer],
    ['selected', 'Selected step', integer],
    ['valid', 'Validation', metric],
    ['score', 'Selection score', metric],
    ['test', 'Independent W₁', metric],
    ['test_score', 'Combined test error', metric],
    ['coverage', 'Coverage', (v) => (100 * v).toFixed(2) + '%'],
    ['printed', 'Print coverage', (v) => (100 * v).toFixed(2) + '%'],
    ['precision', 'Precision', (v) => (100 * v).toFixed(2) + '%'],
    ['gap', 'Gap ratio', (v) => v.toFixed(3) + '×'],
    ['spacing', 'Local spacing', (v) => v.toFixed(3) + '×'],
    ['min_spacing', 'Minimum spacing', (v) => v.toFixed(3) + '×'],
    ['min_radius', 'Minimum radius', (v) => v.toFixed(3) + '×'],
    ['alignment', 'Music alignment', metric],
    ['stroke', 'Weakest stroke', (v) => (100 * v).toFixed(2) + '%'],
    ['variation', 'Variation', (v) => v.toFixed(3) + '×'],
    ['unique', 'Distinct rows', integer],
    ['effective_rank', 'Effective rank', (v) => v.toFixed(3)],
    ['speed_ratio', 'Speed', (v) => v.toFixed(3) + '×'],
    ['extended.min_spacing', 'Spacing over 256 cues', (v) => v.toFixed(3) + '×'],
    ['extended.min_radius', 'Radius over 256 cues', (v) => v.toFixed(3) + '×'],
    ['style_critic', 'Style comparison', String],
    ['critic_view', 'Critic view', String],
    ['board_critic', 'Spatial pairs', String],
    ['phase_critic', 'Travelling phase', (v) => (v ? 'Yes' : 'No')],
    ['route_blend', 'Mixed sources', (v) => (v ? 'Yes' : 'No')],
    ['path_pairs', 'Adjacent knots', (v) => (v ? 'Yes' : 'No')],
    ['z_dim', 'Style coordinates', integer],
    ['critic', 'Critic', String],
    ['interface', 'Interface', String],
  ];
  for (const [k, label] of [
    ['first', 'Opening'],
    ['alternate', 'Alternate'],
  ]) {
    rows.push(
      ['playback.' + k + '.total_variation', label + ' error', metric],
      ['playback.' + k + '.effective_choices', label + ' variety', (v) => v.toFixed(2)],
      ['playback.' + k + '.changed_by_music', label + ' music switches', (v) => (100 * v).toFixed(1) + '%']
    );
  }
  for (const [key, description, format] of rows) {
    if (choice === 'matched' && !['steps', 'selected', 'valid', 'test'].includes(key)) continue;
    const values = records.map((r) => key.split('.').reduce((o, k) => o?.[k], r));
    if (!values.some((v) => v != null)) continue;
    const line = body.insertRow();
    line.insertCell().textContent = description;
    for (const v of values) line.insertCell().textContent = v == null ? '—' : format(v);
  }
  el('metric').textContent =
    'W₁ measures distance between distributions along projections. Lower is better. ' +
    {
      marks:
        'The selection score also checks how much ink lands inside the strokes, which cells are missed and which strokes survive at print size. Independent W₁ sets a final export limit.',
      points: 'The score includes penalties for missed lines and stray particles in outline drawings.',
      motion:
        'Scene controls also have to cover the reference distribution without crowding their neighbours.',
      crossings:
        'The combined error includes centre, spread and motion. A low score can still hide missing variations at a fixed cue. We repeat the style check on 256 cues.',
      response:
        'The combined error includes the response to music. We also check the full set of styles at fixed musical cues.',
    }[ledger[id].group];
  if (id === 'segue' && choice !== 'matched')
    el('metric').textContent +=
      ' Opening and alternate error compare transition shares in a replay of the player. We exclude the three most popular choices on the second pass. Variety is the effective number of choices.';
}
function draw() {
  const svg = el('chart');
  const w = plot.clientWidth,
    h = plot.clientHeight;
  left = w < 480 ? 48 : 59;
  right = w - (w < 480 ? 21 : 30);
  const top = 14,
    bottom = h - 29;
  x = (t) => left + (t / limit) * (right - left);
  const values = lines.flat().map((v) => v / 1e7);
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const range = Math.max(0.05, Math.log(hi / lo));
  const floor = Math.log(lo) - 0.09 * range,
    spread = 1.16 * range;
  const y = (v) => bottom - ((Math.log(v) - floor) / spread) * (bottom - top);
  const chunks = [];
  for (let i = 0; i <= 4; i++) {
    const val = Math.exp(floor + (spread * i) / 4);
    const py = y(val);
    chunks.push(
      '<line class="rule" x1="' + left + '" x2="' + right + '" y1="' + py + '" y2="' + py + '"/>',
      '<text x="' +
        (left - 8) +
        '" y="' +
        (py + 4) +
        '" text-anchor="end">' +
        Number(val.toPrecision(2)) +
        '</text>'
    );
  }
  const divisions = w < 460 ? 2 : 4;
  for (let j = 0; j <= divisions; j++) {
    const t = Math.round((j * limit) / (100 * divisions)) * 100;
    chunks.push(
      '<line class="minor" x1="' + x(t) + '" x2="' + x(t) + '" y1="' + top + '" y2="' + bottom + '"/>',
      '<text x="' + x(t) + '" y="' + (bottom + 20) + '" text-anchor="middle">' + integer(t) + '</text>'
    );
  }
  // Never extend the old curve beyond the last measured checkpoint.
  for (let i = 0; i < 2; i++) {
    const d = lines[i]
      .map((v, j) => (j ? 'L' : 'M') + x((j + 1) * 100).toFixed(2) + ' ' + y(v / 1e7).toFixed(2))
      .join('');
    const overlay = i && choice === 'matched' ? ' stroke-dasharray="6 4"' : '';
    chunks.push('<path d="' + d + '" stroke="' + colors[i] + '"' + overlay + '/>');
  }
  for (let i = 0; i < 2; i++) {
    const { selected, valid } = records[i];
    chunks.push(
      '<circle cx="' +
        x(selected) +
        '" cy="' +
        y(valid) +
        '" fill="' +
        colors[i] +
        '" r="' +
        (i ? 5.5 : 7.5) +
        '"/>'
    );
  }
  svg.innerHTML = chunks.join('');
  if (!el('cursor').hidden) inspect();
}
function report(step) {
  const box = document.querySelector('.readout');
  box.replaceChildren();
  for (let i = 0; i < 2; i++) {
    const data = records[i];
    const current = step ?? data.selected;
    const pane = document.createElement('section');
    const score = point(lines[i], current);
    const name = choice === 'matched' ? (i ? '0.19.0' : '0.18.1') : i ? trial(choice) : 'Gravity';
    for (const [kind, text] of [
      ['span', name + ' · ' + (step ? 'Step ' : 'Pick at ') + integer(current)],
      ['b', Number.isFinite(score) ? metric(score) : '—'],
      [
        'span',
        !step
          ? 'of ' + integer(data.steps) + ' steps'
          : current > data.steps
            ? 'Run ended at ' + integer(data.steps)
            : current === data.selected
              ? 'Selected step'
              : 'Recorded error',
      ],
    ]) {
      const node = document.createElement(kind);
      node.textContent = text;
      pane.append(node);
    }
    box.append(pane);
  }
}
function inspect() {
  const n = +slider.value;
  const tip = el('tip'),
    cursor = el('cursor');
  cursor.hidden = tip.hidden = false;
  slider.setAttribute('aria-valuetext', 'Step ' + integer(n));
  cursor.style.left = x(n) + 'px';
  tip.textContent = 'Step ' + integer(n);
  for (const samples of lines) {
    const v = point(samples, n);
    const b = document.createElement('span');
    b.textContent = Number.isFinite(v) ? metric(v) : 'Finished';
    tip.append(b);
  }
  tip.style.left =
    Math.min(
      Math.max(0, x(n) + (x(n) > plot.clientWidth / 2 ? -tip.offsetWidth - 8 : 8)),
      plot.clientWidth - tip.offsetWidth
    ) + 'px';
  report(n);
}
function picks() {
  slider.value = records[1].selected;
  slider.setAttribute('aria-valuetext', 'Showing both selected steps');
  el('cursor').hidden = el('tip').hidden = true;
  report();
}
plot.onpointerdown = (e) => {
  plot.setPointerCapture(e.pointerId);
  seek(e);
};
function seek(e) {
  const px = e.clientX - plot.getBoundingClientRect().left;
  slider.value = Math.round((((px - left) / (right - left)) * limit) / 100) * 100;
  inspect();
}
plot.onpointermove = (e) => {
  if (plot.hasPointerCapture(e.pointerId)) seek(e);
};
slider.oninput = inspect;
el('inspect').onclick = picks;
el('previous').onclick = () => select(shown[shown.indexOf(id) - 1]);
el('next').onclick = () => select(shown[shown.indexOf(id) + 1]);
for (const key of ['search', 'family', 'filter']) el(key).oninput = filter;
el('clear').onclick = () => {
  el('search').value = '';
  el('filter').value = 'all';
  el('family').value = 'all';
  filter();
  el('search').focus();
};
el('fit').onchange = () => select(id, el('fit').value);
const [first, mode] = location.hash.slice(1).split('/');
id = Object.hasOwn(ledger, first) ? first : 'billow';
filter();
select(id, mode);
new ResizeObserver(() => {
  draw();
  indicate(true);
}).observe(plot);
