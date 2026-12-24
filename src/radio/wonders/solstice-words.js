// The song title is wood of the old tree. A bough leaves the crown and runs
// clear under one row of words, which are twigs grown along
// the strokes of a handwriting (transport/cast/hand.js), as the growing tip of
// growth.js grows them: it learned from
// photographs of bare trees how a twig wanders and where it forks. Nothing here
// draws: the wood goes to the tree's own ribbons, so its snow, its moonlight,
// its wind and its summer twin in the water are the tree's.
import * as T from 'three';
import { uniform } from '../../world.js';
import { inscribe } from '../words.js';
import { growthNet, grow } from '../growth.js';
import { spend } from '../../gradual.js';
import { random } from '../../random.js';

const { abs, ceil, cos, hypot, max, min, PI, sin } = Math;
const clamp = (v, low, high) => min(high, max(low, v));
// All lengths of the writing are in x-heights: a step of the tip, the half width
// of a letter's wood, which is that of the crown's own bough ends.
const STEP = 0.2,
  THICK = 0.125,
  HAND = 4,
  // In lines of a 1080 picture, the x-height: the smallest and the largest, and
  // what a very short name may reach.
  SMALL = 32,
  LARGE = 44,
  LONE = 50,
  // The half width of the bough where it leaves.
  STOUT = 0.21,
  // How far the letters clear the top of the bough.
  CLEAR = 0.2,
  // Finer steps along the letters, whose corners would show.
  FINE = 0.13;
// How the ribbons weigh a limb of a given half width.
const load = (r) => (r / 0.00078) ** (1 / 0.488);

// An i which runs on into the next letter is read with it as an m: the join
// after its foot is taken out, and the next letter begins at its own head.
function unjoin(lines) {
  const dots = lines.filter((l) => {
    const xs = l.points.map((p) => p[0]),
      ys = l.points.map((p) => p[1]);
    return max(...xs) - min(...xs) < 0.6 && max(...ys) - min(...ys) < 0.6 && min(...ys) > 0.9;
  });
  for (const dot of dots) {
    const [dx] = dot.points[0];
    for (let at = 0; at < lines.length; at++) {
      const { points } = lines[at];
      // The point of the i's stem: under the dot, the lowest.
      let foot = -1;
      points.forEach(([x, y], i) => {
        if (abs(x - dx) < 0.4 && y < 0.5 && (foot < 0 || y < points[foot][1])) foot = i;
      });
      if (lines[at] === dot || foot < 0) continue;
      // Up and to the right to the head of the next letter.
      let head = foot + 1;
      while (head < points.length - 1 && !(points[head][1] > 0.55 && points[head + 1][1] < points[head][1])) head++;
      if (head >= points.length - 4 || points[head][0] - points[foot][0] < 0.3) continue;
      let flick = foot;
      while (flick < head && points[flick][0] < points[foot][0] + 0.15) flick++;
      lines.splice(at, 1, { ...lines[at], points: points.slice(0, flick + 1) }, { ...lines[at], points: points.slice(head) });
      break;
    }
  }
}

// The pen's strokes with room between the letters, which the thick wood needs,
// and no more than room between the words. Some hands write an i so low that it
// is lost: it is stood up to the height of its neighbours.
function written(pen) {
  const data = pen.data,
    lines = [];
  for (let i = 0; i < data.length; i += 4) {
    if (!i || data[i + 3]) lines.push({ points: [], from: data[i + 2] });
    const line = lines.at(-1);
    line.points.push([data[i] / 256, data[i + 1] / 256]);
    line.to = data[i + 2];
  }
  unjoin(lines);
  const boxed = lines.map((l) => {
    const xs = l.points.map((p) => p[0]),
      ys = l.points.map((p) => p[1]);
    return { l, x0: min(...xs), x1: max(...xs), y0: min(...ys), y1: max(...ys) };
  });
  for (const { l, x0, x1, y0, y1 } of boxed) {
    if (x1 - x0 > 0.7 || y1 - y0 < 0.25 || y1 - y0 > 0.8 || abs(y0) > 0.35) continue;
    const dotted = boxed.some(
      (d) => d.x1 - d.x0 < 0.7 && d.y1 - d.y0 < 0.6 && d.y0 > y1 && d.y0 < 2.3 && d.x0 < x1 + 0.6 && d.x1 > x0 - 0.6,
    );
    if (dotted) for (const p of l.points) p[1] = y0 + (p[1] - y0) * min(1.7, 0.95 / (y1 - y0));
  }
  boxed.sort((a, b) => a.x0 - b.x0);
  const lone = pen.width < 8;
  let far = boxed[0].x0,
    moved = -far;
  for (const { l, x0, x1 } of boxed) {
    const gap = x0 - far;
    if (gap > 0) moved += (gap > 0.75 ? 0.9 : clamp(gap, lone ? 0.46 : 0.36, 0.5)) - gap;
    far = max(far, x1);
    for (const p of l.points) p[0] += moved;
  }
  const all = lines.flatMap((l) => l.points);
  return {
    lines,
    lone,
    wide: far + moved,
    top: max(...all.map((p) => p[1])),
    bottom: min(...all.map((p) => p[1])),
  };
}

// How far below the baseline the bough must pass at x: under what hangs down
// there, and gently from one place to the next.
function dips(lines) {
  const ink = [];
  for (const { points } of lines)
    for (let i = 1; i < points.length; i++)
      for (let k = 0; k <= 4; k++)
        ink.push([0, 1].map((c) => points[i - 1][c] + ((points[i][c] - points[i - 1][c]) * k) / 4));
  const need = (x) => ink.reduce((d, [px, py]) => (abs(px - x) < 1.5 ? max(d, -py) : d), 0);
  return (x) => {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += need(x + 0.3 * k);
    return sum / 9 + CLEAR + 1.2 * STOUT;
  };
}

export function solsticeTitle(w, x, tree, wood, model) {
  const u = w.uniforms,
    net = growthNet(model);
  let job = null;
  u.titleLow = uniform(new T.Vector3(1, 0, 1));

  // Where a node of the tree stands on the screen, as its own shader turns it.
  const stood = (i, up) => {
    const a = u.yaw.value.x,
      tx = tree.x[i] * cos(a) - tree.z[i] * sin(a),
      tz = tree.x[i] * sin(a) + tree.z[i] * cos(a),
      deep = 1 / (1 - 0.14 * tz);
    return [up * (x + tx * deep), tree.y[i] * (0.4 + 0.6 * deep) + 0.034];
  };
  // How far the crown, or the moon, reaches to one side between two heights.
  const taken = (side, up, trunk, low, high) => {
    let far = 0.06;
    for (let i = 21; i < tree.x.length; i++) {
      const [sx, sy] = stood(i, up);
      if (sy > low && sy < high) far = max(far, side * (sx - trunk) + 0.035);
    }
    const { x: mx, y: my } = u.disc.value,
      moon = side * (up * mx - trunk);
    if (moon > 0 && my + 0.11 > low && my - 0.11 < high) far = max(far, moon + 0.13);
    return far;
  };
  // Where the writing goes, in the plane of the picture as the screen shows it:
  // one row which ends where the crown begins at its own height.
  function place(pen) {
    const { y: zoom, z: roll } = u.stage.value;
    const up = cos(roll) >= 0 ? 1 : -1,
      trunk = up * x,
      wider = w.camera.aspect / zoom,
      // Three in a hundred from the sides.
      edge = 0.94 * wider,
      hand = written(pen),
      // One line of a 1080 picture.
      line = 1 / (540 * zoom);
    for (let px = hand.lone ? LONE : LARGE; px >= SMALL; px -= 2) {
      const xh = px * line;
      // At most 40 in a hundred of the picture's width; a little narrower
      // letters before smaller ones.
      const tight = min(1, (0.8 * wider) / (hand.wide * xh)),
        wide = hand.wide * xh * tight;
      if (tight < 0.9 || (hand.top - hand.bottom) * xh > 0.32 / zoom) continue;
      // High, so that the tallest letter stays under the top of the picture.
      const most = 1 / zoom - 0.07 - (hand.top + 0.3) * xh;
      for (const height of [min(0.86, most), min(0.94, most), min(0.78, most), min(0.7, most)])
        // To the right the bough and the reading go the same way.
        for (const side of [1, -1]) {
          const near = taken(side, up, trunk, height - 0.6 * xh, height + 2.2 * xh) + 0.3 * xh;
          if (side * trunk + near + wide <= edge) return { side, xh, tight, height, near, wide, up, trunk, edge, hand };
        }
    }
    return { up, xh: 0 };
  }

  // Too wide or too tall even in the smallest letters, whatever the crown and the
  // moon leave free. The stage's zoom drops out of both.
  function never(pen) {
    const hand = written(pen);
    return (
      (0.8 * 540 * w.camera.aspect) / (hand.wide * SMALL) < 0.9 || ((hand.top - hand.bottom) * SMALL) / 540 > 0.32
    );
  }

  // The strokes of the hand as guides, and the bough which carries them.
  function guides(spot, rng) {
    const { up, side, xh, tight, near, wide, trunk, edge, hand, height } = spot;
    // The row and the bough follow one low arch.
    const arch = (sx) => {
      const k = clamp((side * (sx - trunk) - near) / wide, 0, 1.2);
      return xh * (0.3 * sin(PI * min(1, k)) - 0.4 * k * k);
    };
    const start = side > 0 ? trunk + near : trunk - near - wide,
      dip = dips(hand.lines);
    const sheet = hand.lines.map(({ points, from, to }) => ({
      from,
      to,
      // In x-heights from the trunk and the baseline.
      points: points.map(([px, py]) => {
        const sx = start + px * tight * xh;
        return [(sx - trunk) / xh, py + arch(sx) / xh];
      }),
    }));
    const all = max(...hand.lines.map((l) => l.to), 1),
      when = (t) => 0.22 + (0.7 * t) / all;
    const letters = sheet.map(({ points, from: a, to: b }) => {
      const length = points.reduce(
        (sum, p, i) => sum + (i ? hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0),
        0,
      );
      const dot = length < 0.5;
      return {
        // A dot is a bud on a short stalk, never a stub.
        points: dot
          ? [
              [points[0][0], points[0][1] + 0.12],
              [points[0][0] + 0.06, points[0][1] + 0.3],
            ]
          : points,
        width: (dot ? 1.5 : 1) * THICK,
        born: when(a),
        speed: max(length, 0.1) / max(0.01, when(b) - when(a)),
        // A letter is wood which wanders only a little, and nothing forks off
        // it: a twig there is read as part of the letter.
        wander: dot || length < 1.6 ? 0.05 : 0.09,
        forks: 0,
        taper: dot ? [0.85, 0.75] : [1, 0.75],
      };
    });

    // The bough: from a limb of the crown, under the row to its end.
    const bough = (sx) => height + arch(sx) - dip((sx - start) / (tight * xh)) * xh;
    const inner = trunk + side * near,
      outer = trunk + side * min(near + wide + 0.5 * xh, edge - side * trunk);
    let limb = null,
      best = Infinity;
    for (let i = 21; i < tree.x.length; i++) {
      const r = 0.00078 * tree.load[i] ** 0.488;
      if (r < 0.004 || r > 0.02) continue;
      const [sx, sy] = stood(i, up),
        out = side * (sx - trunk),
        d = hypot(sx - (inner - side * 0.2), 1.3 * (sy - height + 0.16));
      if (out > 0.04 && out < near && d < best) [best, limb] = [d, [sx, sy, r]];
    }
    const here = (sx, sy) => [(sx - trunk) / xh, (sy - height) / xh];
    const way = [];
    if (limb) {
      const mid = [inner - side * 0.14, bough(inner) - 0.015];
      for (let i = 0; i < 9; i++) {
        const k = i / 9,
          q = 1 - k;
        way.push(
          here(
            q * q * limb[0] + 2 * q * k * mid[0] + k * k * inner,
            q * q * limb[1] + 2 * q * k * mid[1] + k * k * bough(inner),
          ),
        );
      }
    }
    for (let i = 0; i <= 30; i++) {
      const sx = inner + ((outer - inner) * i) / 30;
      way.push(here(sx, bough(sx)));
    }
    const long = abs(outer - inner) / xh + 4;
    const boughs = [
      {
        points: way,
        width: STOUT,
        born: 0,
        speed: long / 0.24,
        wander: 0.25,
        forks: 1,
        least: 0.09,
        reach: 1.8,
        depth: 2,
        taper: [1, 0.55],
      },
    ];
    // It ends as the crown's limbs do, in a spray of twigs that turns down.
    const [ex, ey] = way.at(-1);
    // Not where the picture ends just past the words.
    const room = (edge - side * trunk - ex * side * xh) / xh;
    for (const [dx, dy] of room < 1.6 ? [] : [
      [1.9, -0.9],
      [1.3, -0.1],
      [0.7, -1.5],
    ])
      boughs.push({
        points: [
          [ex, ey],
          [ex + 0.55 * min(dx, room) * side, ey + 0.3 * dy],
          [ex + min(dx, room) * side, ey + dy],
        ],
        width: 0.11,
        born: 0.22,
        speed: 14,
        wander: 0.8,
        forks: 1,
        least: 0.07,
        reach: 1,
        depth: 1,
        taper: [1, 0.2],
      });
    // Where the words are, so that no side wood of the bough runs into them.
    const taking = sheet.flatMap((l) => l.points);
    const crowds = (px, py) => taking.some(([qx, qy]) => abs(px - qx) < 0.6 && abs(py - qy) < 0.6);
    return { letters, boughs, crowds };
  }

  // Grows the whole title, a little in each frame.
  function* build(pen, spot) {
    const rng = random(pen.data.length * 31 + pen.data[0] + ceil(pen.width * 100));
    const { letters, boughs, crowds } = guides(spot, rng);
    const strands = [];
    // Boughs carry thinner side wood than the little twigs of the letters do.
    for (const [list, step, branch] of [
      [letters, FINE, 0.55],
      [boughs, STEP, 0.45],
    ]) {
      const made = yield* grow(net, list, { step, rng, branch });
      const kept = [];
      for (const s of made) {
        let close = false;
        if (list === boughs && (s.depth))
          for (let i = 0; i < s.points.length && !close; i += 2) close = crowds(s.points[i], s.points[i + 1]);
        const parent = s.parent < 0 ? -1 : kept[s.parent];
        kept.push(close || parent === undefined ? undefined : strands.push({ ...s, parent }) - 1);
        yield;
      }
    }
    const { up, side, xh, trunk, near, height } = spot,
      nodes = { x: [], y: [], z: [], parent: [], load: [], born: [] },
      first = [];
    let low = [Infinity, Infinity],
      high = [-Infinity, -Infinity];
    for (const { points, width, born, parent, at } of strands) {
      first.push(nodes.x.length);
      for (let i = 0; i < width.length; i++) {
        // Into the tree's own lengths, which the screen may show mirrored.
        const px = up * (trunk + points[2 * i] * xh) - x,
          py = height + points[2 * i + 1] * xh - 0.034;
        nodes.parent.push(i ? nodes.x.length - 1 : parent < 0 ? -1 : first[parent] + at);
        nodes.x.push(px);
        nodes.y.push(py);
        nodes.z.push(0);
        nodes.load.push(load(max(0.0025, width[i] * xh)));
        nodes.born.push(born[i]);
        low = [min(low[0], px), min(low[1], py)];
        high = [max(high[0], px), max(high[1], py)];
      }
      yield;
    }
    const m = 0.07;
    wood.set(nodes, rng, [
      low[0] - m,
      low[1] + 0.034 - m,
      high[0] - low[0] + 2 * m,
      high[1] - low[1] + 2 * m,
    ]);
    // In the water only the part of the bough among the crown is seen: the
    // words would lie behind the player's controls.
    job.low = [up > 0 ? 1 : 0, up * (trunk + side * (near - 0.1)) - x, up * side];
  }

  const words = inscribe(w, 'solstice', {
    rows: 1,
    // The clearest of the pen's hands (see transport/cue.js).
    strokes: HAND + 2,
    // Only while the two worlds stand level and the year is not in its ball.
    seen() {
      const { z: roll } = u.stage.value;
      if (u.globe.value.x > 0.04 || u.taut.value.x > 0.05 || u.taut.value.z > 0.05) return 0;
      // The world may not be about to turn over.
      return job?.done && job.spot.xh && abs(sin(roll)) < 0.06 ? 1 : 0;
    },
  });
  let last = 0,
    judged = null;
  w.updates.push(() => {
    const take = u.wordsTake.value,
      { pen } = words;
    if (pen && pen !== judged && never((judged = pen))) words.refuse();
    const up = cos(u.stage.value.z) >= 0 ? 1 : -1;
    if (take.z <= 0 && pen && (job?.pen !== pen || job.spot.up !== up) && abs(sin(u.stage.value.z)) < 0.06) {
      const spot = place(pen);
      // A name too long for the sky here is not grown at all.
      job = { pen, spot, work: spot.xh ? build(pen, spot) : null, done: !spot.xh };
    }
    if (job && !job.done && spend(job.work, 4)) job.done = true;
    const there = job?.done && job.spot.xh && job.pen === pen && take.z > 0;
    if (there) u.titleLow.value.fromArray(job.low);
    wood.show(take.x, take.y, there);
    // The birds come down under the letters, never at once.
    const dt = clamp((w.time ?? 0) - last, 0, 0.1),
      coming = job?.spot.xh && job.pen === pen && (take.z > 0 || words.due);
    last = w.time ?? 0;
    const roost = u.roost.value;
    roost.x = clamp(roost.x + (coming ? dt : -dt) / 1.6, 0, 1);
    if (coming) roost.y = job.spot.height + min(0, job.spot.hand.bottom) * job.spot.xh - 0.09;
  });
}
