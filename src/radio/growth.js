// A growing tip. A small ParticleGAN (training/growth) learned from traced
// cords how one wanders round its own smooth course, how thick it is, and where
// something leaves it, at what angle and how far. Here it grows along guides:
// polylines in, tapered strands out, each with its parent, birth times and
// widths. A scene draws them as it draws its own cords, twigs or arcs.

// The model of training/growth/train.py, which says its own shapes.
export function growthNet(data) {
  const copy = new Uint8Array(data).slice().buffer,
    head = new DataView(copy);
  const [z, particles, past, next, count] = [4, 6, 8, 10, 12].map((i) => head.getUint16(i, true));
  const layers = Array.from({ length: count }, (_, i) => ({
    n: head.getUint16(16 + 4 * i, true),
    m: head.getUint16(18 + 4 * i, true),
  }));
  let at = 16 + 4 * count;
  const floats = (n) => new Float32Array(copy, (at += 4 * n) - 4 * n, n),
    whole = (n) => new Int8Array(copy, (at += n) - n, n);
  const [offset, width, bend, branching] = floats(4),
    span = floats(z);
  for (const layer of layers) Object.assign(layer, { size: floats(layer.m), bias: floats(layer.m) });
  const rows = Float32Array.from(whole(particles * z), (v, i) => v * span[i % z]);
  for (const layer of layers) layer.table = whole(layer.n * layer.m);
  const given = new Float32Array(layers[0].n);
  // Every layer sees what was given.
  const run = (particle, cond) => {
    given.set(rows.subarray(particle * z, (particle + 1) * z));
    given.set(cond, z);
    let h = [];
    layers.forEach(({ n, m, size, bias, table }, l) => {
      const out = new Float32Array(m),
        hidden = n - given.length;
      for (let j = 0; j < m; j++) {
        let sum = 0;
        for (let i = 0, k = j * n; i < n; i++) sum += table[k + i] * (i < hidden ? h[i] : given[i - hidden]);
        sum = sum * size[j] + bias[j];
        out[j] = sum < 0 && l < layers.length - 1 ? 0.2 * sum : sum;
      }
      h = out;
    });
    return h;
  };
  return { particles, past, next, scale: { offset, width, bend, fork: branching }, run };
}

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

// A polyline at even steps: [x, y, ...] and the length.
export function resample(points, step) {
  const sum = [0];
  for (let i = 1; i < points.length; i++)
    sum.push(sum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const length = sum.at(-1),
    n = Math.max(2, Math.round(length / step) + 1),
    out = new Float32Array(2 * n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / (n - 1)) * length;
    while (j < points.length - 2 && sum[j + 1] < s) j++;
    const k = clamp((s - sum[j]) / (sum[j + 1] - sum[j] || 1), 0, 1),
      next = points[Math.min(j + 1, points.length - 1)];
    out[2 * i] = points[j][0] + k * (next[0] - points[j][0]);
    out[2 * i + 1] = points[j][1] + k * (next[1] - points[j][1]);
  }
  return { points: out, length };
}

// What the tip does over n steps of a guide with these bends (radians a step):
// offset (steps), log width, fork and angle, each an array of n.
function walk(net, bend, rng) {
  const { past, next, scale } = net,
    n = bend.length,
    out = [0, 1, 2, 3].map(() => new Float32Array(past + n + next)),
    cond = new Float32Array(4 * past + next);
  for (let i = 0; i < n; i += next >> 1) {
    for (let k = 0; k < past; k++) for (let c = 0; c < 3; c++) cond[c * past + k] = out[c][i + k];
    for (let k = 0; k < past + next; k++)
      // Guides may turn far harder than anything which was traced: it is not told.
      cond[3 * past + k] = clamp(bend[clamp(i + k - past, 0, n - 1)] / scale.bend, -1.5, 1.5);
    const y = net.run(Math.floor(rng() * net.particles), cond);
    for (let c = 0; c < 4; c++)
      for (let k = 0; k < next >> 1; k++) out[c][past + i + k] = clamp(y[c * next + k], -3, 3);
  }
  const [offset, wide, fork, angle] = out.map((v) => v.subarray(past, past + n));
  return {
    offset: offset.map((v) => v * scale.offset),
    wide: wide.map((v) => v * scale.width),
    fork: fork.map((v) => v * scale.fork),
    angle,
  };
}

// guides: [{ points: [[x, y], ...], width, born, speed, wander, forks, reach, depth, taper }]
//   width   of the cord, in the units of the points
//   born    when its first point appears; speed: units of length for one of time
//   wander  how far it may stray from the guide, 1 as the real thing does
//   forks   share of the side branches which are taken, reach: longest one
//   least   the faintest rise of the fork signal which counts (.2)
//   depth   how often a branch may branch again
//   taper   [at the start, at the end]: share of the width left there
// step: the length of one step of the network in the units of the points.
// clear(x, y): moves a point out of whatever must be gone round.
// Returns strands { points, width, born, parent, at, depth }: points [x, y, ...],
// width and born one a point, mothers before their daughters. Yields between them.
export function* grow(net, guides, { step, rng, clear, speed = 1, branch = 0.62 }) {
  const strands = [],
    todo = guides.map((g) => ({ born: 0, wander: 1, forks: 1, reach: 40 * step, depth: 1, speed, ...g, parent: -1 }));
  for (let which = 0; which < todo.length; which++) {
    const g = todo[which];
    const { points: p, length } = resample(g.points, step),
      n = p.length / 2;
    const at = (i) => 2 * clamp(i, 0, n - 1);
    // Courses across a few steps, so that a corner of the guide turns smoothly.
    const heading = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = at(i - 2),
        b = at(i + 2);
      let h = Math.atan2(p[b + 1] - p[a + 1], p[b] - p[a]);
      if (i) h += Math.round((heading[i - 1] - h) / (2 * Math.PI)) * 2 * Math.PI;
      heading[i] = h;
    }
    const bend = Array.from(heading, (h, i) => (i ? h - heading[i - 1] : 0));
    const tip = walk(net, bend, rng);
    const points = new Float32Array(2 * n),
      width = new Float32Array(n),
      born = new Float32Array(n),
      [from, to] = g.taper ?? [1, 0.35];
    for (let i = 0; i < n; i++) {
      // It leaves its guide's first point where that is, and holds back in a sharp corner.
      const free = Math.min(1, i / 4) / (1 + 5 * Math.abs(bend[i]));
      const side = clamp(tip.offset[i], -1.5, 1.5) * step * g.wander * free,
        x = p[2 * i] - Math.sin(heading[i]) * side,
        y = p[2 * i + 1] + Math.cos(heading[i]) * side,
        q = clear ? clear(x, y) : [x, y],
        k = i / (n - 1);
      points[2 * i] = q[0];
      points[2 * i + 1] = q[1];
      const end = from + (1 - from) * Math.min(1, (i * step) / (6 * step));
      width[i] = g.width * Math.exp(0.6 * tip.wide[i]) * end * (1 - (1 - to) * Math.max(0, 4 * k - 3));
      born[i] = g.born + (k * length) / g.speed;
    }
    const me = strands.push({ points, width, born, parent: g.parent, at: g.at ?? 0, depth: g.level ?? 0 }) - 1;
    // Others leave where the hills of the fork channel have their tops.
    if ((g.level ?? 0) < g.depth)
      for (let i = 2; i < n - 1; i++) {
        const f = tip.fork[i],
          s = Math.sign(f);
        if (Math.abs(f) < (g.least ?? 0.2) || s * f < s * tip.fork[i - 1] || s * f <= s * tip.fork[i + 1] || rng() > g.forks)
          continue;
        // The length it learned, in steps.
        const long = Math.min(g.reach, step * 10 * Math.exp((Math.abs(f) - 0.2) * 2.5) * (0.6 + 0.8 * rng()));
        let way = heading[i] + s * clamp(0.8 + tip.angle[i], 0.25, 1.7),
          x = points[2 * i],
          y = points[2 * i + 1];
        const course = [[x, y]],
          parts = Math.max(2, Math.ceil(long / step / 3));
        for (let j = 0; j < parts; j++) {
          // It turns forward again, as cords do.
          way += (heading[at(i + j * 3) / 2] - way) * 0.12;
          x += (Math.cos(way) * long) / parts;
          y += (Math.sin(way) * long) / parts;
          course.push([x, y]);
        }
        todo.push({
          ...g,
          points: course,
          width: width[i] * branch,
          born: born[i],
          taper: [1, 0.25],
          parent: me,
          at: i,
          level: (g.level ?? 0) + 1,
        });
      }
    yield;
  }
  return strands;
}
