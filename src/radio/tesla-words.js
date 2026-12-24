// The song title is the current itself. A streamer leaves the ball of the left
// coil, runs to the boards right of the window and writes: the growing tip of
// growth.js, trained on lightning and coil streamers traced in photographs, gives
// the strokes of a handwriting (transport/cast/hand.js) its jags and thickness,
// and grows what forks off them. Every piece of it is one
// of the short strokes of light which the cat and the great bolt are drawn with
// (tesla-great.js).
import * as T from 'three';
import { sheet } from './stage.js';
import { stroke, glow, glowing, brightest } from './tesla-great.js';
import { inscribe, readable } from './words.js';
import { growthNet, grow, resample } from './growth.js';
import { spend } from '../gradual.js';
import { random } from '../random.js';
import { uniform } from '../world.js';

const { abs, cos, hypot, max, min, PI, sin, tan } = Math;
// The writing stands in the air before the wall and all that hangs on it.
const BACK = -5.6,
  MOST = 8192,
  WIDE = 1024,
  // In x-heights of the hand: a step of the tip, and how close its rows stand.
  STEP = 0.1,
  CLOSER = 1.6,
  // With two rows, tall letters are this share as tall over and under the
  // small ones, or the two would not fit the height.
  SQUAT = 0.65,
  // Of the pen's sixteen hands, one whose k cannot be taken for a d.
  HAND = 0,
  // Its words and letters are drawn together: the widest space left between two
  // words and between two letters, in x-heights.
  WORD = 0.8,
  LETTER = 0.24,
  // In lines of a 1080 picture: the smallest x-height a sofa can read, the
  // largest, and what a very short name may reach. The whole title takes at
  // most 40 in a hundred of the width and 16 of the height.
  FLOOR = 32,
  LARGE = 39,
  LONE = 52,
  WIDEST = 760,
  TALLEST = 170,
  // Places on the writing's plane: where the dark boards right of the window
  // begin, the right edge, and the first row of two.
  BOARD = 2.3,
  EDGE = 8.45,
  FIRST = 4.7;

// The pen's data with its wide spaces closed, each row about its own middle.
// Returns [{ points: [[x, y]], from, to, lower }] in x-heights, and the width.
export function compact(pen) {
  const d = pen.data,
    lines = [];
  for (let i = 0; i < d.length; i += 4) {
    if (!i || d[i + 3]) lines.push({ points: [], from: d[i + 2] });
    const line = lines.at(-1),
      y = d[i + 1] / 256;
    line.lower = pen.rows > 1 && y < -2;
    line.points.push([d[i] / 256, line.lower ? y + CLOSER : y]);
    line.to = d[i + 2];
  }
  const rows = [false, true].map((lower) => lines.filter((l) => l.lower === lower)).filter((r) => r.length);
  const sizes = rows.map((row) => {
    const spans = row
      .map((l) => ({ l, low: min(...l.points.map((p) => p[0])), high: max(...l.points.map((p) => p[0])) }))
      .sort((a, b) => a.low - b.low);
    let far = spans[0].low,
      cut = 0;
    const start = far;
    for (const { l, low, high } of spans) {
      const gap = low - far;
      // A lone word has room to keep its letters apart.
      if (gap > 0) cut += gap - min(gap, gap > 1.1 ? WORD : pen.width < 8 ? 2 * LETTER : LETTER);
      far = max(far, high);
      for (const p of l.points) p[0] -= cut + start;
    }
    return far - cut - start;
  });
  // Some hands write an i so low that it is lost among jags: it is stood up to
  // the height of its neighbours, under its own dot.
  const box_ = (l) => [0, 1].map((c) => [min(...l.points.map((p) => p[c])), max(...l.points.map((p) => p[c]))]);
  for (const row of rows) {
    const base = row[0].lower ? CLOSER - 4 : 0,
      all = row.map(box_);
    row.forEach((l, i) => {
      const [[x0, x1], [y0, y1]] = all[i];
      if (x1 - x0 > 0.7 || y1 - y0 < 0.25 || y1 - y0 > 0.8 || y0 - base > 0.35 || y0 - base < -0.3) return;
      const dotted = all.some(([[a, b], [c, d]]) => b - a < 0.7 && d - c < 0.6 && c > y1 && c < base + 2.3 && a < x1 + 0.6 && b > x0 - 0.6);
      if (dotted) for (const p of l.points) p[1] = y0 + (p[1] - y0) * min(1.7, 0.95 / (y1 - y0));
    });
  }
  if (rows.length > 1)
    for (const l of lines) {
      const base = l.lower ? CLOSER - 4 : 0;
      for (const p of l.points) {
        const r = p[1] - base;
        p[1] = base + (r > 1 ? 1 + (r - 1) * SQUAT : r < 0 ? r * SQUAT : r);
      }
    }
  const width = max(...sizes);
  rows.forEach((row, i) => {
    for (const l of row) for (const p of l.points) p[0] += (width - sizes[i]) / 2;
  });
  return { lines, width };
}

export function writing(w, model, busy) {
  const u = w.uniforms,
    net = growthNet(model);
  // Each piece: from (xyz, born), to (xyz, born), (width, kind, variant, luck).
  const data = new Float32Array(4 * WIDE * Math.ceil((3 * MOST) / WIDE)),
    table = new T.DataTexture(data, WIDE, data.length / 4 / WIDE, T.RGBAFormat, T.FloatType);
  table.needsUpdate = true;
  Object.assign(u, {
    sparkAt: uniform(table),
    spark: uniform(new T.Vector4(0, 0, 0, 0)), // written, gone, how much is there, one x-height
  });
  // Only as many pieces are drawn as the title grew.
  const drawn = arcs(w);
  // The workshop's camera at rest, which it goes back to while a title is up.
  const home = new T.PerspectiveCamera(43, 16 / 9, 0.1, 100);
  home.position.set(0, 0.95, 7.9);
  home.lookAt(0, 0.62, 0);
  home.updateMatrixWorld();
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  // Where a thing of the room appears on that wall.
  const behind = (x, y, z) => {
    const c = home.position,
      t = (BACK - c.z) / (z - c.z);
    return [c.x + (x - c.x) * t, c.y + (y - c.y) * t];
  };
  let job = null;

  // The height on the writing's plane which appears at y of the screen (-1..1).
  const height = (y) => {
    const v = new T.Vector3(0, y, 0.5).unproject(home).sub(home.position);
    return home.position.y + (v.y * (BACK - home.position.z)) / v.z;
  };
  // Three in a hundred from the top and the sides, with room for the crawl.
  const TOP = height(0.92),
    SIDE = 8.7;
  const outside = (t) => t.width.some((_, i) => t.points[2 * i + 1] > TOP || Math.abs(t.points[2 * i]) > SIDE);

  // High on the boards right of the window, over the cat's ears whichever coil
  // it sits on. A long title begins over the window, above the moon.
  const lay = (pen) => {
    const written = compact(pen),
      rows = pen.rows > 1,
      // One line of a 1080 picture on the writing's plane.
      line = (tan((home.fov * PI) / 360) * (home.position.z - BACK)) / 540;
    const ys = written.lines.flatMap((l) => l.points.map((p) => p[1])),
      top = max(...ys),
      bottom = min(...ys),
      lone = written.width < 8;
    // Letters a little narrower before they are smaller.
    let px = min(lone ? LONE : LARGE, TALLEST / (top - bottom)),
      tight = min(1, WIDEST / (px * (written.width + 0.2)));
    if (tight < 0.86) (px = min(px, WIDEST / (0.86 * (written.width + 0.2)))), (tight = 0.86);
    for (const l of written.lines) for (const p of l.points) p[0] *= tight;
    const s = px * line,
      width = written.width * tight * s;
    const x0 = max(BOARD, min(5.35 - width / 2, EDGE - width)) - max(0, BOARD + width - EDGE),
      y0 = min(rows ? FIRST : 4.15, TOP - (top + 0.15) * s);
    return { s, px, x0, y0, width: written.width * tight, rows, lines: written.lines };
  };
  const spot = (box, x, y, out) => out.set(box.x0 + x * box.s, box.y0 + y * box.s, BACK);
  const clearly = (box) => {
    let score = 1;
    for (const y of box.rows ? [0, CLOSER - 4] : [0]) {
      spot(box, 0, y, from);
      spot(box, box.width, y, to);
      score = min(score, readable(home, from, to, up.set(0, 2 * box.s, 0)));
    }
    return box.px < FLOOR - 0.5 ? 0 : score;
  };

  // The strokes of the hand, and the ways the current comes and goes.
  function guides(pen, box) {
    const all = pen.data[pen.data.length - 2] || 1,
      when = (t) => 0.14 + (0.76 * t) / all;
    const letters = box.lines.map(({ points, from: a, to: b, lower }) => {
      const at = points.map(([x, y]) => [box.x0 + x * box.s, box.y0 + y * box.s]);
      const length = at.reduce((sum, p, i) => sum + (i ? hypot(p[0] - at[i - 1][0], p[1] - at[i - 1][1]) : 0), 0);
      const dot = length < 0.5 * box.s;
      return {
        points: at.length > 1 ? at : [at[0], [at[0][0] + 0.12 * box.s, at[0][1]]],
        base: box.y0 + (lower ? CLOSER - 4 : 0) * box.s,
        dot,
        born: when(a),
        speed: max(length, 0.1 * box.s) / max(0.008, when(b) - when(a)),
        lower,
      };
    });
    // A streamer in a bow from one place to another, past a third.
    const way = (a, mid, b, born, more) => ({
      points: Array.from({ length: 13 }, (_, i) => {
        const k = i / 12;
        return [0, 1].map((c) => (1 - k) * (1 - k) * a[c] + 2 * k * (1 - k) * mid[c] + k * k * b[c]);
      }),
      born,
      ...more,
    });
    // It comes from the left ball, up into the first letter from below, and
    // leaves the last one for the wheel on the wall.
    const span = u.stage_.value.x,
      ball = behind(-span, 0.34, 0),
      s = box.s,
      first = letters[0].points[0],
      // The far end of the last row, not wherever the pen put its last dot.
      last = letters
        .filter((l) => !l.lower === !letters.some((m) => m.lower))
        .flatMap((l) => l.points)
        .reduce((a, b) => (b[0] > a[0] ? b : a)),
      lead = way(ball, [first[0] - 4 * s, first[1] + 0.8 * s], [first[0] - 0.1 * s, first[1]], 0, {
        width: 1.1,
        wander: 1.5,
        forks: 0.8,
        reach: 2.6 * s,
        depth: 2,
        taper: [1.2, 0.4],
      });
    // Both stop a spark's jump short, or they read as strokes of the letters.
    const jump = 0.45 * s;
    lead.points[12] = [first[0] - 0.1 * s - jump, first[1] + 0.5 * jump];
    lead.speed = (1.2 * hypot(first[0] - ball[0], first[1] - ball[1])) / 0.14;
    to.set(8.1, 1.4, BACK);
    const out = way([last[0] + jump, last[1] - 0.5 * jump], [last[0] + 1.3 * s, last[1] - 1.6 * s], [to.x, to.y], when(all), {
      width: 0.6,
      wander: 1.6,
      forks: 0.9,
      reach: 2 * s,
      depth: 1,
      taper: [0.8, 0.5],
    });
    out.speed = (1.2 * hypot(to.x - last[0], to.y - last[1])) / 0.09;
    return { letters, lead: [lead, out], from: ball };
  }

  // A stroke of the hand, jagged and swelling as a spark does: the tip grows
  // along a straight guide of the same length, and what it did there, sideways
  // and in thickness, is laid along the stroke. Only its slow meander is taken
  // out, which would pull a letter out of its shape.
  function* sparks(letters, step, rng) {
    const raw = [];
    for (const g of letters) {
      const { points: p, length } = resample(g.points, step),
        [t] = yield* grow(net, [{ ...g, points: [[0, 0], [length, 0]], width: 1, wander: 1, forks: 0, taper: [1, 1] }], {
          step,
          rng,
        });
      const n = min(p.length / 2, t.width.length),
        // A short stroke keeps its shape: the i of Rain is three jags long.
        calm = max(0.15, min(1, (length * STEP) / step / 3.5));
      const jag = Array.from({ length: n }, (_, i) => {
        let sum = 0,
          m = 0;
        for (let k = max(0, i - 4); k <= min(n - 1, i + 4); k++, m++) sum += t.points[2 * k + 1];
        return t.points[2 * i + 1] - sum / m;
      });
      raw.push({ g, p, n, jag, calm, width: t.width, born: t.born });
    }
    const size = raw.reduce((a, r) => a + r.n, 0),
      rms = Math.sqrt(raw.reduce((a, r) => a + r.jag.reduce((b, j) => b + j * j, 0), 0) / size) || 1,
      mean = raw.reduce((a, r) => a + r.width.reduce((b, v) => b + Math.log(v), 0), 0) / size;
    return raw.map(({ g, p, n, jag, calm, width, born }) => {
      const points = new Float32Array(2 * n),
        wide = new Float32Array(n),
        unit = step / STEP;
      for (let i = 0; i < n; i++) {
        const a = 2 * max(0, i - 2),
          b = 2 * min(n - 1, i + 2),
          dx = p[b] - p[a],
          dy = p[b + 1] - p[a + 1],
          l = hypot(dx, dy) || 1,
          side = g.dot ? 0 : max(-0.085, min(0.085, (jag[i] / rms) * 0.035)) * unit * calm;
        points[2 * i] = p[2 * i] - (dy / l) * side;
        points[2 * i + 1] = p[2 * i + 1] + (dx / l) * side;
        wide[i] = g.dot ? 1.4 : max(0.55, min(1.9, Math.exp(2.2 * (Math.log(width[i]) - mean))));
      }
      return { points, width: wide, born, depth: 0 };
    });
  }

  // Short forks which die in the air, off the feet of the letters which hang
  // below the line: anywhere else a fork closes a letter or is read with it.
  function twigs(letters, trunk, box, rng) {
    const s = box.s,
      ink = [];
    for (const t of trunk) for (let i = 0; i < t.width.length; i++) ink.push([t.points[2 * i], t.points[2 * i + 1]]);
    const free = (x, y) => ink.every(([a, b]) => hypot(a - x, b - y) > 0.3 * s);
    const found = [];
    trunk.forEach((t, which) => {
      const g = letters[which],
        n = t.width.length;
      if (g.dot || n < 5) return;
      let i = 0;
      for (let k = 1; k < n; k++) if (t.points[2 * k + 1] < t.points[2 * i + 1]) i = k;
      const [x, y] = [t.points[2 * i], t.points[2 * i + 1]];
      if (y > g.base - 0.45 * s) return;
      const long = (0.3 + 0.3 * rng()) * s;
        for (const turn of [0.35, -0.35, 0.9, -0.9]) {
          const way = turn - PI / 2,
            to = (k, bend) => [x + cos(way + bend) * long * k, y + sin(way + bend) * long * k],
            end = to(1, 0.3 * turn),
            up = (end[1] - g.base) / s;
          // Never among the small letters, where a counter or a gap would fill.
          if (up > -0.3) continue;
          if (end[1] > TOP || Math.abs(end[0]) > SIDE) continue;
          if (![0.5, 0.75, 1].every((k) => free(...to(k, 0.3 * turn * k)))) continue;
          found.push({ points: [[x, y], to(0.5, 0), end], born: t.born[i], luck: rng() });
          break;
        }
    });
    // Not so many that they are read.
    const most = 1 + Math.round(0.15 * box.width);
    return found.sort((a, b) => a.luck - b.luck).slice(0, most);
  }

  // Grows the whole title, a little in each frame.
  function* build(pen, box) {
    const rng = random(pen.data.length * 31 + pen.data[0] + Math.round(pen.width * 100));
    const { letters, lead, from: ball } = guides(pen, box),
      s = box.s,
      step = STEP * s;
    let count = 0;
    const c = home.position,
      // How near the ball lies, as a share of the way to the wall.
      near = (0 - c.z) / (BACK - c.z),
      start = hypot(lead[0].points.at(-1)[0] - ball[0], lead[0].points.at(-1)[1] - ball[1]);
    const lift = (x, y, out) => {
      // The first of the way comes out of the room.
      const k = min(1, hypot(x - ball[0], y - ball[1]) / (0.8 * start + 1e-3)),
        t = near + (1 - near) * k * k * (3 - 2 * k);
      out[0] = c.x + (x - c.x) * t;
      out[1] = c.y + (y - c.y) * t;
      out[2] = c.z + (BACK - c.z) * t;
    };
    const a = [0, 0, BACK],
      b = [0, 0, BACK];
    const lay_ = (strands, kind, variant, lifted, scale = 1) => {
      for (const { points, width, born, depth } of strands) {
        const luck = rng();
        for (let i = 1; i < width.length && count < MOST; i++) {
          if (lifted) {
            lift(points[2 * i - 2], points[2 * i - 1], a);
            lift(points[2 * i], points[2 * i + 1], b);
          } else {
            (a[0] = points[2 * i - 2]), (a[1] = points[2 * i - 1]);
            (b[0] = points[2 * i]), (b[1] = points[2 * i + 1]);
            a[2] = b[2] = BACK;
          }
          const at = 12 * count++;
          data.set([...a, born[i - 1], ...b, born[i], scale * width[i], depth && kind === 2 ? 1 : kind, variant, luck], at);
        }
      }
    };
    const trunk = yield* sparks(letters, step, rng);
    lay_(trunk, 0, 0, false);
    // What forks off the way in and out stays out of the writing.
    const [high, low] = [box.y0 + 2.4 * s, box.y0 - (box.rows ? 3.6 : 1.3) * s],
      written = (x, y) => x > box.x0 - 0.4 * s && x < box.x0 + (box.width + 0.4) * s && y > low && y < high;
    const ways = (yield* grow(net, lead, { step: 1.5 * step, rng })).filter(
      (t) => !t.depth || (!outside(t) && !t.width.some((_, i) => written(t.points[2 * i], t.points[2 * i + 1]))),
    );
    lay_(
      ways.filter((t) => t.born[0] < 0.5),
      2,
      0,
      true,
    );
    lay_(
      ways.filter((t) => t.born[0] >= 0.5),
      2,
      0,
      false,
    );
    const short = twigs(letters, trunk, box, rng);
    for (let v = 0; v < 3; v++) {
      const grown = yield* grow(
        net,
        short
          .filter((_, i) => i % 3 === v)
          .map((g) => ({ ...g, width: 0.75, speed: 8 * s, wander: 1.3, forks: 0, taper: [1, 0.2] })),
        { step: 0.8 * step, rng },
      );
      lay_(
        grown.filter((t) => !outside(t)),
        1,
        v,
        false,
      );
    }
    data.fill(0, 12 * count);
    table.needsUpdate = true;
    drawn.geometry.instanceCount = count;
    u.spark.value.w = s;
  }

  const words = inscribe(w, 'tesla', {
    rows: 2,
    longest: 14,
    strokes: HAND + 2,
    // A cat as large as the room stands before the wall.
    seen: () => (busy() || !job?.done || w.camera.aspect < 1.7 ? 0 : clearly(job.box)),
  });
  w.updates.push((t) => {
    const take = u.wordsTake.value,
      { pen } = words;
    if (take.z <= 0 && pen && u.stage_.value.x) {
      if (job?.pen !== pen) {
        const box = lay(pen),
          fits = box.px >= FLOOR - 0.5;
        // A name which can never fit is not grown at all.
        if (!fits) words.refuse();
        job = { pen, box, work: fits ? build(pen, box) : null, done: !fits };
      }
    }
    if (job && !job.done && spend(job.work, 4)) job.done = true;
    const on = job?.done && job.pen === pen ? take.z : 0;
    u.spark.value.x = 1.06 * take.x;
    u.spark.value.y = take.y;
    u.spark.value.z = on;
  });
  const { dispose } = w;
  w.dispose = () => {
    table.dispose();
    dispose?.call(w);
  };
}

// One piece of the grown thing: its two ends as they stand now.
const piece = /* glsl */ `
  uniform highp sampler2D sparkAt;
  uniform vec4 spark;
  vec4 sparkTexel(int i){return texelFetch(sparkAt,ivec2(i%${WIDE},i/${WIDE}),0);}
  // It crawls: every point stirs by where it is, so that pieces stay joined.
  vec3 stir(vec3 q,float far){
    vec2 k=q.xy/spark.w;
    float t=clock*3.1;
    return q+spark.w*far*vec3(noise(k*1.9+vec2(t,3.))-.5,noise(k*1.7+vec2(7.,-t*.9))-.5,0.);
  }
`;

// The light: the strokes of the great cat's face and of the bolt.
function arcs(w) {
  const mesh = sheet(
    w,
    MOST,
    1,
    1,
    /* glsl */ `
    vec4 A=sparkTexel(idx*3),B=sparkTexel(idx*3+1),C=sparkTexel(idx*3+2);
    float W=spark.x,gone=spark.y,width=C.x,kind=C.y,variant=C.z,luck=C.w;
    // It lets go from the start to the end.
    float leave=1.-smoothstep(-.03,.03,gone*1.5-.1-A.w*.95);
    alpha=spark.z*step(A.w,W)*leave*step(1e-4,width);
    float age=max(0.,W-A.w),tip=exp(-28.*age)*(1.-smoothstep(.98,1.05,W));
    // The light crawls along in the order in which it was written: a soft
    // swell which takes three seconds to come again. Nothing goes dark.
    float bead=exp(-sq((fract(A.w*2.6-.3*clock)-.5)*4.5));
    float far=.04,bold=.027,wide=.125;
    if(kind<.5){
      alpha*=.92+.12*bead+.5*tip;
    }else if(kind<1.5){
      // A fork dies and another tries, each of the three in its while.
      float turn=.5+.5*cos(tau*(.21*clock+variant/3.+luck*.2));
      far=.14;bold=.022;wide=.13;alpha*=(.3+.6*turn)*(.8+.3*bead+.5*tip);
    }else{
      far=.16;bold=.028;wide=.24;alpha*=.62+.3*bead+.6*tip+.25*punch.x;
      // Fainter where it is thin, so that it does not read as a tail of a letter.
      alpha*=.4+.6*smoothstep(.35,1.,width);
    }
    vec3 a=stir(A.xyz,far),b=stir(B.xyz,far);
    core_=spark.w*bold*clamp(width,.5,2.)*(1.+.7*tip+.25*bead);
    warm_=0.;
    lay(a,b,spark.w*wide*(.65+.35*min(width,1.8))*(1.+.5*tip),uv,p);
    if(alpha<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: stroke + piece,
      fragmentCode: glowing,
      order: 7,
      material: { ...brightest, depthTest: true },
      fragment: glow,
    },
  );
  mesh.frustumCulled = false;
  w.updates.push(() => (mesh.visible = w.uniforms.spark.value.z > 0));
  return mesh;
}
