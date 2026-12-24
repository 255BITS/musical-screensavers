// The song title is mycelium: the growing tip of growth.js, trained on cords
// traced in photographs of a real fungus, follows the strokes of a handwriting
// (transport/cast/hand.js) across the ground, sets out from cords which already
// lie there and runs on into others. Nothing here colors a letter: the strands
// become heights and light like the rest of the network, and the ground's own
// shader draws them.
import * as T from 'three';
import { inscribe, readable } from './words.js';
import { growthNet, grow } from './growth.js';
import { spend } from '../gradual.js';
import { random } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { bonesMost, screenVertex, titleVertex, titleFragment, titleMixFragment } from './mycelium-glsl.js';

const { abs, atan2, cos, exp, floor, hypot, log, max, min, PI, round, sin, tan } = Math;
// Where on the screen it may grow: the barest of these, the lower ones first.
const PLACES = [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2].flatMap((y) =>
    [-0.5, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5].map((x) => [x, y]),
  ),
  // All lengths of the writing are in x-heights: how tall one is (of half the
  // picture's height), how wide the line may be, the half width of a cord, a step
  // of the tip, and the room round the writing for what runs out of it.
  XH = 0.07,
  // Two fifths of the picture at the widest, in half heights times its aspect.
  WIDE = 0.76,
  CORD = 0.08,
  // The smallest and the largest x-height, in half heights of the picture: 36
  // and 46 lines of 1080.
  SMALL = 36 / 540,
  LARGE = 46 / 540,
  // How far other cords keep from the ink.
  ROOM = 0.6,
  STEP = 0.15,
  MARGIN = 6,
  // The hand sets its rows four x-heights apart, far more than a low view can spare.
  CLOSER = 1,
  // The most open of the pen's hands.
  HAND = 9,
  SIZE = [2048, 768];

export function script(w, ready, model, cords) {
  const u = w.uniforms,
    net = growthNet(model);
  const half = T.HalfFloatType,
    raw = new T.WebGLRenderTarget(...SIZE, { type: half, depthBuffer: false }),
    made = new T.WebGLRenderTarget(...SIZE, {
      type: half,
      depthBuffer: false,
      count: 2,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
  Object.assign(u, {
    spore: uniform(new T.Vector4(0, 0, 0, 0.012)), // log radius and angle of the middle, turn, one unit
    spread: uniform(1.5), // how much longer a unit lies than it stands
    mine: uniform(made.textures[0]),
    mineLight: uniform(made.textures[1]),
    mineRaw: uniform(raw.texture),
    mineRect: uniform(new T.Vector4(0, 0, 1, 1)),
    mineMiddle: uniform(new T.Vector2()),
    mineCord: uniform(new T.Vector3(0.55, 0.3, 0)), // the heft, delay and family of the cords round it
        mineAt: uniform(new T.Vector3()), // how far it has grown, how far withered, how much is there
  });
  const strands = new T.Scene(),
    mesh = noCull(
      new T.BufferGeometry(),
      shader(u, titleVertex, titleFragment, {
        depthTest: false,
        depthWrite: false,
        transparent: true,
        side: T.DoubleSide,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneFactor,
      }),
    ),
    mix = new T.Scene();
  strands.add(mesh);
  mix.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(u, screenVertex, titleMixFragment, { depthTest: false, depthWrite: false, glslVersion: T.GLSL3 }),
    ),
  );
  w.offstage.push(strands, mix);

  const eye = new T.Vector3(),
    way = new T.Vector3(),
    right = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  let unit = 10,
    job = null;
  // The ground under a point of the screen, in units of the scene.
  const ground = (x, y, out) => {
    out.set(x, y, 0.5).unproject(w.camera).sub(w.camera.position);
    const t = (0.012 * unit - w.camera.position.y) / min(out.y, -1e-4);
    return out.multiplyScalar(t).add(w.camera.position);
  };
  // A place of the writing as (log radius + pull, angle) on the ground, and back.
  const onGround = (x, y) => {
    const { x: u0, y: a0, z: turn, w: s } = u.spore.value,
      m = u.mineMiddle.value,
      h = (x - m.x) * s,
      v = (y - m.y) * s * u.spread.value;
    return [u0 + h * sin(turn) + v * cos(turn), a0 + h * cos(turn) - v * sin(turn)];
  };
  const inWriting = (along, angle) => {
    const { x: u0, y: a0, z: turn, w: s } = u.spore.value,
      m = u.mineMiddle.value,
      da = angle - a0,
      du = along - u0;
    return [
      m.x + (da * cos(turn) + du * sin(turn)) / s,
      m.y + (-da * sin(turn) + du * cos(turn)) / u.spread.value / s,
    ];
  };
  // The bone over a place of the ground, which repeats outward and is mirrored.
  const boned = (along, angle, reach = 0.8) => {
    const { x: long, y: wedge } = u.tile.value,
      fold = wedge - abs((((angle % (2 * wedge)) + 2 * wedge) % (2 * wedge)) - wedge);
    let worst = 0,
      which = null;
    u.bonesAt.value.slice(0, bonesMost).forEach(({ x, y, w: size }) => {
      if (!size) return;
      const d = ((((along - x) % long) + 1.5 * long) % long) - 0.5 * long,
        deep = 1 - hypot(d, fold - y) / (reach * size);
      if (deep > worst) [worst, which] = [deep, { d, e: fold - y, size, mirrored: fold !== angle }];
    });
    return which && { ...which, worst };
  };
  // Round a bone, not over it.
  const clear = (x, y) => {
    const [along, angle] = onGround(x, y),
      b = boned(along, angle);
    if (!b) return [x, y];
    const k = (0.8 * b.size) / max(1e-4, hypot(b.d, b.e)) - 1,
      { y: wedge } = u.tile.value,
      turns = ((((angle % (2 * wedge)) + 2 * wedge) % (2 * wedge)) - wedge > 0 ? -1 : 1) * b.e * k;
    return inWriting(along + b.d * k, angle + turns);
  };

  // Lays the line out from the camera of this moment.
  const lay = (box, place) => {
    const { camera } = w;
    const at = ground(PLACES[place][0], PLACES[place][1], eye),
      r = hypot(at.x, at.z) / unit,
      a = atan2(at.z, at.x);
    const far = at.distanceTo(camera.position);
    const high = tan((camera.fov * PI) / 360) * far;
    // A very short name may be written a little larger.
    const s = min((box.x < 6 ? 1.18 : 1) * XH * high, (WIDE * high * camera.aspect) / (box.x + 2)) / unit;
    right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    // In the frame of the ground: round the middle, and outward.
    const turn = atan2(right.x * cos(a) + right.z * sin(a), -right.x * sin(a) + right.z * cos(a));
    u.spore.value.set(log(r) + u.tile.value.z, a, turn, s / r);
    u.spread.value = min(3.6, max(1, (1.12 * far) / max(0.1, camera.position.y)));
    u.mineMiddle.value.set(box.x / 2, box.middle);
  };
  const spot = (x, y, out) => {
    const [along, a] = onGround(x, y),
      r = exp(along - u.tile.value.z) * unit;
    return out.set(r * cos(a), 0.012 * r, r * sin(a));
  };
  // Each row by itself: the near one spreads wider on the glass than the far one.
  const clearly = (box, edge = 0.93, small = SMALL) => {
    let score = 1,
      least = Infinity,
      most = 0;
    for (const y of box.rows)
      for (let i = 0; i < 6; i++) {
        const x = (i / 6) * box.x;
        spot(x, y, from);
        spot(x + box.x / 6, y, to);
        up.copy(spot(x, y + 2, way)).sub(from);
        score = min(score, readable(w.camera, from, to, up));
        from.project(w.camera);
        to.project(w.camera);
        way.project(w.camera);
        const dx = (to.x - from.x) * w.camera.aspect,
          size = hypot((way.x - from.x) * w.camera.aspect, way.y - from.y);
        if (abs(to.y - from.y) > 0.75 * dx || abs(from.x) > edge || abs(to.x) > edge) return 0;
        [least, most] = [min(least, size), max(most, size)];
      }
    // Two x-heights were measured.
    // Two x-heights each time; and the whole line within its two fifths.
    spot(0, 0, from).project(w.camera);
    spot(box.x, 0, to).project(w.camera);
    const whole = abs(to.x - from.x) / 2;
    return least >= 2 * small && most <= 2 * LARGE * (box.x < 6 ? 1.18 : 1) && whole <= 0.4 ? score : 0;
  };
  // The barest of the places: the great skulls are what the picture is of, and
  // pale bone behind a letter spoils it.
  const choose = (box) => {
    const ranked = PLACES.map((_, i) => {
      lay(box, i);
      let bones = 0;
      for (let x = -0.5; x <= box.x + 0.5; x += 0.8)
        for (const row of box.rows)
          for (let y = row - 0.6; y <= row + 1.6; y += 0.55) {
            // Their sockets and horns reach well past their middles.
            const b = boned(...onGround(x, y), 1.05);
            if (b) bones += b.worst * min(4, max(1, (b.size / 0.14) ** 2));
          }
      const high = PLACES[i][1],
        fits = clearly(box, 0.88, 1.02 * SMALL) > 0.9;
      return [bones + 30 * max(0, high + 0.2) + (fits ? 0 : 1e4), i];
    }).sort((a, b) => a[0] - b[0]);
    // Of the barest, the one where no great cord of the ground runs by a letter.
    let best = ranked[0][1],
      least = Infinity;
    for (const [bare, i] of ranked.slice(0, 8)) {
      if (bare > ranked[0][0] * 1.25 + 8) break;
      lay(box, i);
      let crowd = 0;
      for (const [x, y, radius] of lying(box))
        if (radius * u.spore.value.w > 0.005 && x > -2 && x < box.x + 2 && y > box.low - 0.6 && y < box.high + 0.6)
          crowd++;
      if (bare + 0.6 * crowd < least) [best, least] = [i, bare + 0.6 * crowd];
    }
    lay(box, best);
  };

  // The cords of the network which lie round the writing, in its own places:
  // [x, y, radius in x-heights, heft, delay, family].
  const lying = (box) => {
    const { x: long, y: wedge } = u.tile.value,
      { x: u0, y: a0, w: s } = u.spore.value,
      data = cords(),
      near = [];
    for (let i = 0; i < data.length; i += 16) {
      const radius = data[i + 5];
      if (radius < 0.0022) continue;
      const along = data[i] + long * round((u0 - data[i]) / long);
      if (abs(along - u0) > 24 * s * u.spread.value) continue;
      for (const side of [1, -1]) {
        const angle = side * data[i + 1] + 2 * wedge * round((a0 - side * data[i + 1]) / (2 * wedge)),
          [x, y] = inWriting(along, angle);
        if (x < -MARGIN || x > box.x + MARGIN || y < box.low - MARGIN || y > box.high + MARGIN) continue;
        const k = min(1, max(0, (radius * 50 - 0.1) / 0.32));
        near.push([x, y, radius / s, k * k * (3 - 2 * k), data[i + 6], data[i + 7]]);
      }
    }
    return near;
  };
  // The word takes the color and the beat of the thicker cords round it.
  const alike = (near) => {
    if (!near.length) return;
    const thick = [...near].sort((a, b) => b[2] - a[2]).slice(0, max(1, near.length >> 2)),
      middle = (k) => thick.map((c) => c[k]).sort((a, b) => a - b)[thick.length >> 1];
    u.mineCord.value.set(0.55, middle(4), middle(5));
  };

  // The strokes of the hand, as guides for the tip.
  function guides(pen, box) {
    const data = pen.data,
      lines = [];
    for (let i = 0; i < data.length; i += 4) {
      if (!i || data[i + 3]) lines.push({ points: [], from: data[i + 2] });
      const line = lines.at(-1);
      const y = data[i + 1] / 256;
      line.points.push([data[i] / 256, pen.rows > 1 && y < -2 ? y + CLOSER : y]);
      line.to = data[i + 2];
    }
    const all = data[data.length - 2] || 1,
      when = (t) => 0.12 + (0.76 * t) / all;
    return lines.map(({ points, from: a, to: b }) => {
      const length = points.reduce(
        (sum, p, i) => sum + (i ? hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0),
        0,
      );
      const dot = length < 0.5,
        // The farther row is seen smaller: its cords are a little stouter.
        far = pen.rows > 1 && points[0][1] > (CLOSER - 4) / 2 ? 1.12 : 1;
      return {
        points: points.length > 1 ? points : [points[0], [points[0][0] + 0.12, points[0][1]]],
        width: (dot ? 1.2 : 1) * far * CORD,
        born: when(a),
        speed: max(length, 0.1) / max(0.01, when(b) - when(a)),
        wander: dot ? 0.2 : 0.25,
        forks: 0,
        depth: 0,
        taper: [0.9, 0.85],
        dot,
        ends: [when(a), when(b)],
      };
    });
  }

  // How far a place is from the ink of the letters.
  const inkOf = (strands) => {
    const cells = new Map(),
      key = (i, j) => i * 4096 + j;
    for (const { points } of strands)
      for (let i = 0; i < points.length; i += 2) {
        const k = key(floor(points[i]), floor(points[i + 1]));
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(points[i], points[i + 1]);
      }
    return (x, y) => {
      let least = 4;
      for (let i = floor(x) - 2; i <= floor(x) + 2; i++)
        for (let j = floor(y) - 2; j <= floor(y) + 2; j++) {
          const c = cells.get(key(i, j));
          if (c) for (let n = 0; n < c.length; n += 2) least = min(least, hypot(x - c[n], y - c[n + 1]));
        }
      return least;
    };
  };

  // From the outer ends of strokes, and from nowhere else, the writing grows on:
  // out into cords which really lie there.
  function onward(letters, ink, near, box, rng) {
    const ends = [];
    for (const { points, dot, ends: times } of letters) {
      if (dot) continue;
      for (const last of [0, 1]) {
        const at = last ? points.length - 1 : 0,
          p = points[at],
          q = points[last ? max(0, at - 4) : min(points.length - 1, 4)],
          d = hypot(p[0] - q[0], p[1] - q[1]) || 1,
          way = [(p[0] - q[0]) / d, (p[1] - q[1]) / d],
          // Its height over the line of its own row.
          y = p[1] - (box.rows.length > 1 && p[1] < box.rows[1] / 2 ? box.rows[1] : 0);
        // A way out from amid the small letters, or into the first one, is read
        // as part of it: only the tail of the line and what hangs below run on.
        if (!(p[0] > box.x - 1.2 && way[0] > 0.2) && y > -0.7) continue;
        let open = true;
        for (let k = 0.6; k < 3 && open; k += 0.3) open = ink(p[0] + way[0] * k, p[1] + way[1] * k) > 0.45;
        if (!open) continue;
        const aim = atan2(way[1], way[0]),
          found = [],
          trunks = [];
        for (const c of near) {
          const dx = c[0] - p[0],
            dy = c[1] - p[1],
            far = hypot(dx, dy);
          if (far < 1.6 || far > 10) continue;
          const off = abs(atan2(sin(atan2(dy, dx) - aim), cos(atan2(dy, dx) - aim)));
          if (off > 1.4 || ink(c[0], c[1]) < 1.6) continue;
          // The lead looks farther, for a cord as stout as the letters' own.
          if (c[2] > 0.7 * CORD) trunks.push({ c, score: off + 0.1 * far - 12 * min(c[2], 2 * CORD) });
          if (far <= 5 && off <= 1) found.push({ c, score: off + 0.12 * far - 3 * c[2] + 0.4 * rng() });
        }
        found.sort((a, b) => a.score - b.score);
        trunks.sort((a, b) => a.score - b.score);
        // The ends of the whole line first.
        const rank = min(p[0], box.x - p[0]) + 0.6 * rng();
        if (found.length || trunks.length)
          ends.push({ p, way, to: found.slice(0, 6), trunk: trunks[0], born: times[last], rank });
      }
    }
    ends.sort((a, b) => a.rank - b.rank);
    // First the lead: from an end of the line to the stoutest cord in reach. It
    // leaves that cord with its width, color and beat, and the word takes them on.
    const lead = ends
      .filter((e) => e.trunk && min(e.p[0], box.x - e.p[0]) < 1.5)
      .sort((a, b) => a.trunk.score - b.trunk.score)[0];
    if (lead) {
      lead.to.unshift(lead.trunk);
      ends.splice(ends.indexOf(lead), 1);
      ends.unshift(lead);
    }
    const chosen = [],
      joins = [];
    for (const { p, way, to, born } of ends) {
      if (joins.length >= 3 || chosen.some((c) => hypot(c[0] - p[0], c[1] - p[1]) < 2.5)) continue;
      for (const { c } of to) {
        const far = hypot(c[0] - p[0], c[1] - p[1]),
          mid = [p[0] + way[0] * far * 0.4, p[1] + way[1] * far * 0.4];
        const points = Array.from({ length: 11 }, (_, i) => {
          const k = i / 10;
          return [0, 1].map((n) => (1 - k) * (1 - k) * p[n] + 2 * k * (1 - k) * mid[n] + k * k * c[n]);
        });
        if (points.some(([x, y], i) => i > 2 && ink(x, y) < ROOM)) continue;
        const first = !joins.length && lead && p === lead.p,
          thick = min(1.2 * CORD, max(0.8 * CORD, c[2]));
        chosen.push(p);
        joins.push({
          points,
          width: first ? CORD : 0.7 * CORD,
          born,
          speed: 16,
          wander: first ? 0.8 : 1.3,
          forks: 0.45,
          reach: 1,
          depth: 1,
          taper: [1, first ? thick / CORD : 0.55],
          heft: max(0.7, c[3]),
          vein: first ? c : null,
        });
        break;
      }
    }
    return joins;
  }

  // Grows the whole title, a little in each frame.
  function* build(pen, box) {
    const rng = random(pen.data.length * 31 + pen.data[0] + round(pen.width * 100));
    const near = lying(box);
    alike(near);
    const lines = guides(pen, box),
      written = yield* grow(net, lines, { step: STEP, rng }),
      ink = inkOf(written);
    const joins = onward(lines, ink, near, box, rng),
      grown = yield* grow(net, joins, { step: STEP, rng, clear, branch: 0.6 });
    // No side branch of theirs may come back across a letter.
    const lost = new Set(),
      beyond = grown.filter((s, i) => {
        const { points, parent, depth } = s;
        let across = lost.has(parent);
        for (let k = 0; depth && k < points.length; k += 2) across ||= ink(points[k], points[k + 1]) < ROOM;
        if (across) lost.add(i);
        return !across;
      });
    const strands = [...written, ...beyond];
    const vein = joins[0]?.vein;
    if (vein) u.mineCord.value.set(0.55, vein[4], vein[5]);
    // The letters have the ink of the trunks; a way out takes on that of the
    // cord it runs into.
    let heft = 1,
      joined = 0;
    const at = [],
      ways = [],
      self = [],
      letter = [],
      faces = [];
    for (const [k, { points, width, born, depth }] of strands.entries()) {
      const n = width.length,
        first = at.length / 3,
        mine = k < written.length;
      if (!mine && !depth) heft = joins[joined++].heft;
      for (let i = 0; i < n; i++) {
        const a = 2 * max(0, i - 1),
          b = 2 * min(n - 1, i + 1),
          dx = points[b] - points[a],
          dy = points[b + 1] - points[a + 1],
          d = hypot(dx, dy) || 1;
        for (const side of [-1, 1]) {
          at.push(points[2 * i], points[2 * i + 1], 0);
          ways.push(-dy / d, dx / d);
          self.push(side, width[i], born[i], mine ? 1 : 1 + (heft - 1) * min(1, i / (n - 1)));
          letter.push(+mine);
        }
        if (i) {
          const q = first + 2 * i;
          faces.push(q - 2, q - 1, q, q, q - 1, q + 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    g.setAttribute('way', new T.Float32BufferAttribute(ways, 2));
    g.setAttribute('self', new T.Float32BufferAttribute(self, 4));
    g.setAttribute('letter', new T.Float32BufferAttribute(letter, 1));
    g.setIndex(faces);
    mesh.geometry.dispose();
    mesh.geometry = g;
  }

  const words = inscribe(w, 'mycelium', {
    rows: 2,
    longest: 14,
    // The clearest of the pen's hands (see transport/cue.js).
    strokes: HAND + 2,
    // Once it is there, the slow pull may take it a little under the floor.
    seen: () =>
      job?.done && ready() ? clearly(job.box, 0.93, u.wordsTake.value.z > 0 ? 0.93 * SMALL : SMALL) : 0,
  });
  const shape = (pen) => {
    const low = pen.rows > 1 ? CLOSER - 4.6 : -0.7,
      high = 1.7;
    return { x: pen.width, low, high, middle: (low + high) / 2, rows: pen.rows > 1 ? [0, CLOSER - 4] : [0] };
  };
  let time = 0;
  w.updates.push((t) => {
    w.camera.updateMatrixWorld();
    w.camera.matrixWorldInverse.copy(w.camera.matrixWorld).invert();
    unit = u.unit.value;
    const take = u.wordsTake.value,
      { pen } = words;
    time = t;
    // Two rows, and a line too long to be written large enough, cannot be read
    // among the cords: they are left to the strip.
    const never = pen && (pen.rows > 1 || (WIDE * w.camera.aspect) / (pen.width + 2) < SMALL);
    if (never) words.refuse();
    // A new title, or one which the camera has left behind before it began.
    if (take.z <= 0 && pen && ready()) {
      const lost = words.due && job?.done && t - job.began > 4 && clearly(job.box) < 0.6;
      if (job?.pen !== pen || lost) {
        const box = shape(pen);
        if (never) job = { pen, done: false };
        else {
          choose(box);
          u.mineRect.value.set(-MARGIN, box.low - MARGIN, box.x + 2 * MARGIN, box.high - box.low + 2 * MARGIN);
          job = { pen, box, began: time, work: build(pen, box), done: false };
        }
      }
    }
    if (job?.work && !job.done && spend(job.work, 4)) job.done = true;
    const on = job?.done && job.pen === pen ? take.z : 0;
    u.mineAt.value.set(1.12 * take.x, take.y, on);
  });
  return {
    words,
    prepass(renderer, camera) {
      if (u.mineAt.value.z <= 0) return;
      renderer.setRenderTarget(raw);
      renderer.render(strands, camera);
      renderer.setRenderTarget(made);
      renderer.render(mix, camera);
    },
    dispose() {
      raw.dispose();
      made.dispose();
      mesh.geometry.dispose();
    },
  };
}
