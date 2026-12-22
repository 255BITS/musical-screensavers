// Turn a line of type into a map of its strokes. Every texel knows how far
// it is from the edge, where it sits across the stroke (-1..1), how far along
// the stroke it is (in ems, from where a pen would start), and which letter
// it belongs to. A cast can then run a tentacle, a tube of gas or a groove
// *through* a letter instead of pasting a colour inside its outline.
export const em = 72;
export const pad = 30;
const big = 1e9;
const scratch = { canvas: null, c: null };

function surface(w, h) {
  if (!scratch.canvas) {
    scratch.canvas = document.createElement('canvas');
    scratch.c = scratch.canvas.getContext('2d', { willReadFrequently: true });
  }
  if (scratch.canvas.width < w || scratch.canvas.height < h) {
    scratch.canvas.width = Math.max(w, scratch.canvas.width);
    scratch.canvas.height = Math.max(h, scratch.canvas.height);
  }
  return scratch.c;
}

// Exact squared distance to the nearest seed, and which seed it was.
// Two passes of lower envelopes (Felzenszwalb and Huttenlocher). One flat
// function with shared scratch: this runs between two frames of the player.
let hull = new Int32Array(0),
  edge = new Float64Array(0),
  cost1 = new Float64Array(0),
  from1 = new Int32Array(0);
function envelope(source, target, near, length, start, stride, first) {
  const v = hull,
    z = edge,
    f = cost1,
    seeds = from1;
  let k = -1;
  for (let q = 0, at = start; q < length; q++, at += stride) {
    const c = source[at];
    f[q] = c;
    seeds[q] = first ? at : near[at];
    if (c >= big) continue;
    const lift = c + q * q;
    let s = -1e12;
    while (k >= 0) {
      const p = v[k];
      s = (lift - f[p] - p * p) / (2 * (q - p));
      if (s > z[k]) break;
      k--;
    }
    if (k < 0) s = -1e12;
    k++;
    v[k] = q;
    z[k] = s;
  }
  if (k < 0) {
    for (let q = 0, at = start; q < length; q++, at += stride) {
      target[at] = big;
      if (first) near[at] = -1;
    }
    return;
  }
  for (let q = 0, i = 0, at = start; q < length; q++, at += stride) {
    while (i < k && z[i + 1] < q) i++;
    const p = v[i];
    target[at] = (q - p) * (q - p) + f[p];
    near[at] = seeds[p];
  }
}
function nearest(cost, w, h) {
  const n = Math.max(w, h);
  if (hull.length < n) {
    hull = new Int32Array(n);
    edge = new Float64Array(n);
    cost1 = new Float64Array(n);
    from1 = new Int32Array(n);
  }
  const near = new Int32Array(w * h),
    out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) envelope(cost, out, near, h, x, w, true);
  for (let y = 0; y < h; y++) envelope(out, out, near, w, y * w, 1, false);
  return { near, out };
}

// Zhang and Suen's thinning over a shrinking list of ink.
function thin(ink, w) {
  const on = Uint8Array.from(ink);
  let live = [];
  for (let i = 0; i < on.length; i++) if (on[i]) live.push(i);
  const around = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  const p = new Uint8Array(8);
  for (let changed = true; changed;) {
    changed = false;
    for (let turn = 0; turn < 2; turn++) {
      const drop = [];
      for (const i of live) {
        let sum = 0,
          rise = 0;
        for (let j = 0; j < 8; j++) sum += p[j] = on[i + around[j]];
        if (sum < 2 || sum > 6) continue;
        for (let j = 0; j < 8; j++) rise += !p[j] && p[(j + 1) & 7];
        if (rise !== 1) continue;
        if (turn ? p[0] && p[6] && (p[2] || p[4]) : p[2] && p[4] && (p[0] || p[6])) continue;
        drop.push(i);
      }
      for (const i of drop) on[i] = 0;
      if (drop.length) {
        changed = true;
        live = live.filter((i) => on[i]);
      }
    }
  }
  return live;
}

// Thinning can erase a small round blob such as a full stop, or leave one
// texel of it on the rim. Such a piece gets its deepest texel as its middle.
function mend(ink, bones, depth, w) {
  const bone = new Uint8Array(ink.length),
    seen = new Uint8Array(ink.length);
  for (const i of bones) bone[i] = 1;
  const kept = [];
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i] || seen[i]) continue;
    const piece = [i],
      found = [];
    let deepest = i;
    seen[i] = 1;
    for (let q = 0; q < piece.length; q++) {
      const at = piece[q];
      if (bone[at]) found.push(at);
      if (depth[at] > depth[deepest]) deepest = at;
      for (let y = -w; y <= w; y += w)
        for (let x = -1; x <= 1; x++) {
          const j = at + y + x;
          if (!ink[j] || seen[j]) continue;
          seen[j] = 1;
          piece.push(j);
        }
    }
    if (found.length > 3) kept.push(...found);
    else kept.push(deepest);
  }
  return kept;
}

// Walk the skeleton from the first place a pen would touch. Every piece of
// a mark (an i and its dot) starts where the previous one finished.
function walk(bones, w) {
  const along = new Map(bones.map((i) => [i, -1]));
  const steps = [
    [1, 1],
    [-1, 1],
    [w, 1],
    [-w, 1],
    [w + 1, Math.SQRT2],
    [w - 1, Math.SQRT2],
    [-w + 1, Math.SQRT2],
    [-w - 1, Math.SQRT2],
  ];
  const order = bones.slice().sort((a, b) => (a % w) + 0.45 * Math.floor(a / w) - (b % w) - 0.45 * Math.floor(b / w));
  let total = 0;
  for (const start of order) {
    if (along.get(start) >= 0) continue;
    // A small bucket queue is enough: steps are 1 or 1.41 long.
    let front = [start];
    along.set(start, total);
    let far = total;
    while (front.length) {
      const next = [];
      for (const i of front) {
        const s = along.get(i);
        for (const [d, length] of steps) {
          const old = along.get(i + d);
          if (old === undefined || (old >= 0 && old <= s + length)) continue;
          along.set(i + d, s + length);
          far = Math.max(far, s + length);
          next.push(i + d);
        }
      }
      front = next;
    }
    total = far;
  }
  return { along, total };
}

// One mark, or one joined word of a script that needs shaping.
export function strokes(text, font, width) {
  const w = Math.ceil(width) + 2 * pad,
    h = Math.ceil(em * 1.75) + 2 * pad,
    base = pad + Math.round(em * 1.18);
  const c = surface(w, h);
  c.clearRect(0, 0, w, h);
  c.font = font;
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#fff';
  c.fillText(text, pad, base);
  const rgba = c.getImageData(0, 0, w, h).data;
  const ink = new Uint8Array(w * h),
    inside = new Float32Array(w * h).fill(big),
    outside = new Float32Array(w * h).fill(big);
  let any = false;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        a = rgba[4 * i + 3] / 255;
      if (a > 0.5) ink[i] = 1;
      any ||= a > 0.5;
    }
  for (let i = 0; i < ink.length; i++) {
    // Subpixel edges: grey texels sit part of the way across.
    const a = rgba[4 * i + 3] / 255;
    outside[i] = a >= 0.5 ? 0 : a > 0.02 ? (0.5 - a) ** 2 : big;
    inside[i] = a <= 0.5 ? 0 : a < 0.98 ? (a - 0.5) ** 2 : big;
  }
  const data = new Float32Array(w * h * 4).fill(-1);
  if (!any) return { w, h, base, data, total: 0, bones: [], inside: [] };
  const within = nearest(inside, w, h).out,
    beyond = nearest(outside, w, h).out;
  const bones = mend(ink, thin(ink, w), within, w);
  const { along, total } = walk(bones, w);
  const seeds = new Float32Array(w * h).fill(big);
  for (const i of bones) seeds[i] = 0;
  const { near, out } = nearest(seeds, w, h);
  // Which way the pen was going: least squares over a short run of bone.
  const run = new Float32Array(w * h).fill(-1),
    goingX = new Float32Array(w * h),
    goingY = new Float32Array(w * h);
  for (const i of bones) run[i] = along.get(i);
  for (const i of bones) {
    const s = run[i];
    let dx = 0,
      dy = 0;
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const t = run[i + y * w + x];
        if (t < 0 || Math.abs(t - s) > 7) continue;
        dx += x * (t - s);
        dy += y * (t - s);
      }
    const length = Math.hypot(dx, dy) || 1;
    goingX[i] = dx / length;
    goingY[i] = dy / length;
  }
  const body = [];
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const j = near[i];
      const d = (Math.sqrt(within[i]) - Math.sqrt(beyond[i])) / em;
      const tx = goingX[j],
        ty = goingY[j];
      const dx = x - (j % w),
        dy = y - ((j / w) | 0);
      const side = tx * dy - ty * dx < 0 ? -1 : 1;
      const radius = Math.max(1.2, Math.sqrt(within[j]));
      const slip = Math.max(-radius, Math.min(radius, tx * dx + ty * dy));
      if (d > 0.004) body.push(i);
      data[4 * i] = d;
      data[4 * i + 1] = Math.max(-2, Math.min(2, (side * Math.sqrt(out[i])) / radius));
      data[4 * i + 2] = (run[j] + (d < 0 ? slip : 0)) / em;
    }
  return { w, h, base, data, total: total / em, bones, inside: body };
}

// Letters in scripts with joined or reordered forms stay in one piece.
const joined = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const segments =
  typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export function units(text) {
  const parts = [];
  for (const word of text.split(/(\s+)/)) {
    if (!word) continue;
    if (/^\s+$/.test(word) || joined.test(word)) parts.push(word);
    else if (segments) for (const { segment } of segments.segment(word)) parts.push(segment);
    else parts.push(...word);
  }
  return parts;
}

// Positions from the browser's own kerning, so a pair never drifts apart.
// Some faces interlock pairs like OO and HE with glyphs of their own. Letters
// are drawn one by one here, so no pair may tuck in further than real kerning.
const tuck = 0.16;
export function spell(text, font, tracking = 0) {
  const c = surface(8, 8);
  c.font = font;
  const marks = [];
  let done = '',
    end = 0,
    given = 0;
  for (const part of units(text)) {
    const before = c.measureText(done).width;
    done += part;
    const width = c.measureText(part).width;
    const kern = c.measureText(done).width - before - width;
    const x = end + (given ? tracking * em : 0) + Math.max(-tuck * em, kern);
    given++;
    end = x + width;
    marks.push({ text: part.trim() ? part : ' ', x, width, ...(part.trim() ? {} : { space: true }) });
  }
  return { marks, width: end };
}

// Build a page (one or two rows) a few letters at a time. Every letter keeps
// its own plate, so a cast can throw, spin or stretch one without tearing a
// hole in its neighbour. Returns true when the page is complete.
export const leading = 1.06;
export function compose(page, cache, deadline = Infinity) {
  if (page.field) return true;
  if (!page.job) {
    const rows = page.rows.map((row) => spell(row, page.font, page.tracking));
    page.width = Math.max(...rows.map((r) => r.width)) / em;
    page.job = { i: 0, plates: [] };
    page.marks = rows.flatMap((row, j) =>
      row.marks
        .filter((mark) => !mark.space)
        .map((mark) => ({
          ...mark,
          x: (mark.x + mark.width / 2) / em + (page.width - row.width / em) * page.align,
          y: ((rows.length - 1) / 2 - j) * leading,
        }))
    );
  }
  const { job, marks } = page;
  while (job.i < marks.length) {
    const mark = marks[job.i];
    const key = page.font + '\n' + mark.text;
    let plate = cache.get(key);
    if (!plate) {
      plate = strokes(mark.text, page.font, mark.width);
      if (cache.size > 220) cache.delete(cache.keys().next().value);
      cache.set(key, plate);
    }
    job.plates.push(plate);
    job.i++;
    if (job.i < marks.length && performance.now() >= deadline) return false;
  }
  // Shelves of equal height. The plates touch: their rims are far outside.
  const high = Math.max(1, ...job.plates.map((p) => p.h));
  const limit = Math.max(2048, ...job.plates.map((p) => p.w));
  const table = new Float32Array(4 * marks.length * 3);
  let x = 0,
    y = 0,
    w = 1,
    total = 0;
  for (const [i, plate] of job.plates.entries()) {
    if (x + plate.w > limit) {
      x = 0;
      y += high;
    }
    const mark = marks[i],
      wide = mark.width / em;
    mark.left = x;
    mark.top = y;
    x += plate.w;
    w = Math.max(w, x);
    table.set([mark.x, wide, mark.y, plate.total], 4 * i);
    table.set([mark.left / em, mark.top / em, plate.w / em, plate.h / em], 4 * (marks.length + i));
    table.set([-pad / em - wide / 2, (plate.base - plate.h) / em], 4 * (2 * marks.length + i));
    total += plate.total;
  }
  page.field = { w, h: y + high, table, total, plates: job.plates };
  delete page.job;
  return true;
}

// Grains spread over the ink with a low-discrepancy sequence, so any prefix
// covers the whole page. Eight numbers each, see moteVertex in glsl.js.
export function grains(page, count) {
  const { plates } = page.field;
  const ends = [];
  let all = 0;
  for (const plate of plates) ends.push((all += plate.inside.length));
  const out = new Float32Array(count * 8);
  if (!all) return out;
  for (let k = 0; k < count; k++) {
    const r = (k * 0.6180339887) % 1,
      q = (k * 0.7548776662) % 1,
      p = (k * 0.5698402909) % 1;
    const j = Math.floor(r * all);
    let i = 0;
    while (ends[i] <= j) i++;
    const plate = plates[i],
      mark = page.marks[i],
      at = plate.inside[j - (i ? ends[i - 1] : 0)];
    const x = ((at % plate.w) + q - pad) / em + mark.x - mark.width / em / 2,
      y = (plate.base - Math.floor(at / plate.w) - p) / em + mark.y;
    const to = 8 * k;
    out[to] = x;
    out[to + 1] = y;
    out[to + 2] = plate.data[4 * at + 1];
    out[to + 3] = plate.data[4 * at + 2];
    out[to + 4] = i;
    out[to + 6] = q;
    out[to + 7] = (k * 0.8191725134) % 1;
  }
  return out;
}
