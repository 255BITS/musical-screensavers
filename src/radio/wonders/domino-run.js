import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../../random.js';
import { fall, lean, tip } from './domino-fall.js';
import { stone } from './domino-stage.js';

// The run: a single line of dominoes behind the field. It leaves the field,
// winds into a spiral, brings down a column, climbs a stack of books, crosses a
// bridge over a cup of tea, plays a scale on a piano, parts and meets again on
// the bar, and grows until its last domino is a tower that falls on the field.
const { sin, cos, PI, atan2, hypot } = Math;
export const slam = 36;
const back = -82;
const shelf = 6.9;
const books = { x: -23, deep: 3.9, rise: 1.15 };
const bridge = { x: 0.6, long: 18, high: 2.3 };
const piano = { x: 19, key: 2.3 };
const down = { x: 37.6, deep: 2.7, rise: 1.725 };
const lens = -67;
const deck = (x) => {
  const u = clamp((x - bridge.x) / bridge.long);
  return shelf + bridge.high * 4 * u * (1 - u);
};

// Points of a smooth curve, close together.
function curve(p) {
  const out = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const q = [-1, 0, 1, 2].map((k) => p[clamp(i + k, 0, p.length - 1)]);
    for (let j = 0; j < 40; j++) {
      const t = j / 40;
      out.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * q[1][k] +
              (q[2][k] - q[0][k]) * t +
              (2 * q[0][k] - 5 * q[1][k] + 4 * q[2][k] - q[3][k]) * t * t +
              (3 * q[1][k] - q[0][k] - 3 * q[2][k] + q[3][k]) * t ** 3),
        ),
      );
    }
  }
  out.push(p[p.length - 1]);
  return out;
}
// Set dominoes along a curve, one step after another.
function set(points, step) {
  const out = [];
  let walked = 0,
    due = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const l = hypot(b[0] - a[0], b[1] - a[1]);
    while (due <= walked + l && l > 0) {
      const t = (due - walked) / l;
      const size = step(out.length);
      out.push({
        x: mix(a[0], b[0], t),
        z: mix(a[1], b[1], t),
        y: 0,
        turn: atan2(b[0] - a[0], b[1] - a[1]),
        size,
      });
      due += (size + step(out.length)) / 2;
    }
    walked += l;
  }
  return out;
}

export function layRun(hand) {
  const run = [];
  const add = (list, from, to, more = () => ({}), weight = () => 1) => {
    const total = list.reduce((sum, d, i) => sum + weight(d, i), 0);
    let done = 0;
    list.forEach((d, i) => {
      run.push({
        tall: 1,
        deep: 1,
        wide: 1,
        next: run.length + 1,
        when: mix(from, to, done / total),
        ...d,
        ...more(d, i),
      });
      done += weight(d, i);
    });
  };
  const one = () => 1;
  add(
    set(
      curve([
        [-36, -38.4],
        [-35, -47],
        [-27.5, -56],
        [-26, -67],
        [-30, -77],
        [-31, back],
      ]),
      one,
    ),
    0,
    4,
  );
  const hub = [-44, back];
  const coil = Array.from({ length: 400 }, (_, i) => {
    const u = i / 399,
      a = -TAU * 2.12 * u,
      r = mix(13, 3.6, u ** 1.1) - 1.6 * smooth(0.93, 1, u);
    return [hub[0] + r * cos(a), hub[1] + r * sin(a)];
  });
  const length = coil.reduce(
    (sum, p, i) => (i ? sum + hypot(p[0] - coil[i - 1][0], p[1] - coil[i - 1][1]) : 0),
    0,
  );
  const last = Math.floor(length) - 8;
  add(set(coil, (i) => 1.22 ** clamp(i - last, 0, 5)).slice(1), 4.1, 10);
  add(
    [
      {
        x: hub[0],
        z: hub[1],
        y: 0,
        turn: PI / 2,
        size: 1,
        tall: 8.4,
        deep: 6,
        wide: 2.6,
        column: true,
      },
    ],
    10,
    12,
  );
  const line = [];
  const stand = (x, y, key) => line.push({ x, z: back, y, turn: PI / 2, size: 1, key });
  for (let i = 0; i < 4; i++) stand(books.x - 3.9 + 1.02 * i, 0);
  for (let i = 0; i < 6; i++) {
    // Leave room to clear the lip. Put the first domino of the next
    // tread close enough to be hit before the falling one rests on it.
    const edge = books.x + books.deep * i;
    line.at(-1).lip = edge;
    for (const offset of [0.35, 1.65, 2.95]) stand(edge + offset, books.rise * (i + 1));
  }
  add(line.splice(0), 12, 15);
  for (let x = bridge.x + 0.4; x < bridge.x + bridge.long; x += 1.03) stand(x, deck(x));
  add(line.splice(0), 15, 17.5);
  for (let i = 0; i < 8; i++) for (const o of [0.6, 1.72]) stand(piano.x + piano.key * i + o, shelf, i + 1);
  add(line.splice(0), 17.5, 21.5);
  for (let i = 0; i < 4; i++)
    for (const o of [0.85, 1.95]) stand(down.x + down.deep * i + o, shelf - down.rise * (i + 1));
  add(line.splice(0), 21.5, 22.4);
  const end = down.x + down.deep * 4 - 0.75;
  add(
    set(
      curve([
        [end + 1, back],
        [end + 5, back + 1],
        [end + 8, back + 6.6],
        [end + 5, back + 12.6],
        [46, lens],
      ]),
      one,
    ),
    22.4,
    24,
    (d) => ({
      wide: d.x < 46.9 && d.z > lens - 1 ? 2.6 : 1,
    }),
  );
  // The fork. Both arms have the same number of dominoes, so they meet again
  // on the very same beat.
  const split = run.length - 1;
  const arms = [-1, 1].map((s) =>
    set(
      curve(
        [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((u) => [
          45.1 - 20.6 * u,
          lens + s * (0.75 + 4.9 * sin(PI * u) ** 0.8),
        ]),
      ),
      one,
    ),
  );
  const first = run.length;
  const n = arms[0].length;
  for (const arm of arms) add(arm, 24, 28);
  run[split].fork = first + n;
  run[first + n - 1].next = first + 2 * n;
  const grow = (i) => 1.25 * 1.19 ** i;
  const path = curve([
    [23.2, lens],
    [16, lens + 0.6],
    [9.6, lens + 5.4],
    [7.5, lens + 12.5],
    [7.5, -40],
  ]);
  const big = set(path, grow).filter((d) => d.z < -53.4);
  add(
    big,
    28,
    32,
    (d, i) => ({ wide: i ? 1 : 1.9 }),
    (d) => Math.sqrt(d.size),
  );
  add([{ x: 7.5, z: -50, y: 0, turn: 0, size: 7.5, tower: true, next: -1 }], 32, slam);
  run.forEach((d, i) => {
    d.u = i / run.length;
    d.angle = 0;
    d.x *= hand;
    d.turn *= hand;
  });
  // How far each one can fall before it touches the next, and how it lies then.
  run.forEach((d) => {
    const q = run[d.next];
    d.h = fall.tall * d.size * d.tall;
    if (!q) return;
    const dx = q.x - d.x,
      dz = q.z - d.z;
    d.s = dx * sin(d.turn) + dz * cos(d.turn) + (fall.deep / 2) * (q.size * q.deep - d.size * d.deep);
    d.d = fall.deep * q.size * q.deep;
    d.e = q.y - d.y;
    if (d.lip !== undefined) {
      const foot = hand * d.x + (fall.deep * d.size * d.deep) / 2;
      d.limit = atan2(d.lip - foot, d.e);
    }
    if (d.column || d.e < 0) d.limit = PI / 2;
    d.touch = contact(d, q, 0);
  });
  return run;
}

// On a step down (or at the end of the tall column), the falling tip may
// pass above the next stone. While that stone's upper rear corner is in
// reach, it supports the face. Once it passes the tip, the tip rests on it.
function contact(d, q, phi) {
  if (d.column || d.e < 0) {
    const h = fall.tall * q.size * q.tall;
    const x = d.s - d.d * cos(phi) + h * sin(phi);
    const y = d.e + d.d * sin(phi) + h * cos(phi);
    if (x * x + y * y <= d.h * d.h) return atan2(x, y);
  }
  return lean(phi, d.h, d.s, d.d, d.e);
}

// Where a domino comes to lie against the next one, which has fallen by phi. The
// great tower goes right over, so what leaned on it comes to rest on the edge
// of its foot instead of staying tilted against nothing.
export function restOn(d, q) {
  const phi = q.column ? 0 : q.tower ? Math.max(0, q.angle) : q.angle;
  const face = contact(d, q, phi);
  const at = q.tower ? Math.min(face, atan2(d.s - d.d * cos(phi), d.d * sin(phi))) : face;
  return clamp(at, d.touch, d.limit ?? 1.5);
}

// The angle of every domino at a beat of the run. The front falls freely; all
// behind it are found from the one they lean on.
export function solveRun(run, beat, bold = 1) {
  for (let i = run.length - 1; i >= 0; i--) {
    const d = run[i],
      t = beat - d.when;
    if (t <= 0) {
      d.angle = 0;
      continue;
    }
    const q = run[d.next];
    if (d.tower) d.angle = teeter(t / (slam - d.when), bold);
    else if (d.column && beat < q.when) {
      const u = t / (q.when - d.when);
      d.angle = d.touch * (0.1 * smooth(0, 0.3, u) + 0.9 * clamp((u - 0.12) / 0.88) ** 2.6);
    }
    else if (t < q.when - d.when) d.angle = d.touch * tip(t / (q.when - d.when));
    else d.angle = restOn(d, q);
  }
}
// It rocks, it hangs on its edge, it thinks about it. Then it goes.
function teeter(u, bold) {
  if (u >= 1) return PI / 2;
  const edge = Math.atan(fall.deep / fall.tall);
  const rock = edge * bold * (1.15 * sin(PI * clamp(u / 0.26)) - 0.75 * sin(PI * clamp((u - 0.26) / 0.2)));
  const hang = edge * bold * 0.97 * smooth(0.46, 0.66, u) * (1 + 0.05 * sin(60 * u));
  const go = clamp((u - 0.78) / 0.22);
  return rock + hang + (PI / 2 - 0.97 * bold * edge) * go ** 2.7;
}

// The beat of the run when a great moment is so many seconds away. All the line
// is run through at once, the large ones fall in time, and the tower has the
// last seconds to itself.
const teeters = 2.6,
  grows = 1.2;
export function runUp(left, from) {
  if (left < teeters) return slam - ((slam - 32) * left) / teeters;
  const late = clamp((left - teeters) / grows);
  return mix(from, 32 - 4 * late, smooth(5, teeters + grows, left));
}

export const props = {
  books,
  bridge,
  piano,
  down,
  back,
  shelf,
  cup: [bridge.x + bridge.long / 2, back],
  metronome: [-8, -101],
  // Candles: where, how thick, how high.
  candles: [
    [-22, -97, 1.5, 15.5],
    [-26.4, -94.6, 1.25, 10.5],
    [-19.2, -101.5, 1.2, 19.5],
    [6, -98, 1.3, 18],
    [10.4, -101, 1.5, 22.5],
    [47, -97, 1.6, 16.5],
    [51.4, -94, 1.2, 11],
  ],
};
const stuff = {
  wood: 0,
  cloth: 1,
  paper: 2,
  china: 3,
  tea: 4,
  white: 5,
  black: 6,
  brass: 7,
  wax: 8,
  hot: 9,
};

class Works {
  constructor(hand) {
    this.hand = hand;
    this.position = [];
    this.normal = [];
    this.finish = [];
    this.mover = [];
    this.index = [];
  }
  put(p, n, finish, mover = 0) {
    this.position.push(p[0] * this.hand, p[1], p[2]);
    this.normal.push(n[0] * this.hand, n[1], n[2]);
    this.finish.push(...finish);
    this.mover.push(mover);
    return this.position.length / 3 - 1;
  }
  // A box standing on y, with its edges broken. turn leans it in the picture
  // plane, about the middle of its foot.
  box([x, y, z], size, material, { tint = 0, bevel = 0.08, turn = 0, mover = 0, end = -1 } = {}) {
    const { position, normal, index } = stone(size, bevel);
    const first = this.position.length / 3,
      c = cos(turn),
      s = sin(turn);
    for (let i = 0; i < position.length; i += 3) {
      const [a, b, d] = position.slice(i, i + 3),
        [k, l, m] = normal.slice(i, i + 3);
      this.put(
        [x + a * c - b * s, y + b * c + a * s, z + d],
        [k * c - l * s, l * c + k * s, m],
        [material, tint, a / size[0] + 0.5, end < 0 ? -1 : b / size[1]],
        mover,
      );
    }
    for (const i of index) this.index.push(first + i);
  }
  lathe([x, y, z], line, material, { sides = 64, tint = 0, low = 0, high = 1, mover = 0 } = {}) {
    for (let j = 0; j + 1 < line.length; j++) {
      const [r, h] = line[j],
        [q, k] = line[j + 1];
      const l = hypot(k - h, r - q) || 1;
      const first = this.position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const a = (TAU * i) / sides,
          n = [((k - h) / l) * cos(a), (r - q) / l, ((k - h) / l) * sin(a)];
        for (const [s, t] of [line[j], line[j + 1]])
          this.put(
            [x + s * cos(a), y + t, z + s * sin(a)],
            n,
            [material, tint, i / sides, (t - low) / (high - low)],
            mover,
          );
      }
      for (let i = 0; i < sides; i++) {
        const o = first + 2 * i;
        this.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
  }
  tube(points, radius, material, sides = 12, mover = 0) {
    const first = this.position.length / 3;
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(points.length - 1, i + 1)];
      const t = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const u = new T.Vector3(0.31, 0.2, 0.93).cross(t).normalize(),
        v = t.clone().cross(u);
      for (let j = 0; j <= sides; j++) {
        const c = cos((TAU * j) / sides),
          s = sin((TAU * j) / sides);
        const n = [u.x * c + v.x * s, u.y * c + v.y * s, u.z * c + v.z * s];
        const at = [p[0] + radius * n[0], p[1] + radius * n[1], p[2] + radius * n[2]];
        this.put(at, n, [material, 0, 0, -1], mover);
      }
    });
    for (let i = 0; i + 1 < points.length; i++)
      for (let j = 0; j < sides; j++) {
        const o = first + i * (sides + 1) + j;
        this.index.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1);
      }
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const [key, size] of [
      ['position', 3],
      ['normal', 3],
      ['finish', 4],
      ['mover', 1],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(this[key], size));
    g.setIndex(this.index);
    return g;
  }
}

function book(m, x, y, z, long, thick, wide, tint) {
  m.box([x, y, z], [long, 0.14, wide], stuff.cloth, { tint, bevel: 0.05 });
  m.box([x, y + thick - 0.14, z], [long, 0.14, wide], stuff.cloth, {
    tint,
    bevel: 0.05,
  });
  m.box([x, y + 0.13, z - 0.2], [long - 0.4, thick - 0.26, wide - 0.5], stuff.paper, { bevel: 0.01 });
  // The spine faces the viewer.
  m.box([x, y, z + wide / 2], [long, thick, 0.3], stuff.cloth, {
    tint,
    bevel: 0.12,
    end: 1,
  });
}

export function buildProps(hand, trait) {
  const m = new Works(hand);
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const x = books.x + books.deep * i,
      far = bridge.x - 0.1 + (i % 2 ? 0.15 : -0.2);
    book(
      m,
      (x + far) / 2,
      books.rise * i,
      back + 0.4 * trait[i],
      far - x,
      books.rise,
      10.5 - 0.5 * (i % 3),
      i * 1.27 + 0.2,
    );
  }
  for (let i = 0; i < 3; i++) {
    const x = down.x + down.deep * (i + 1);
    book(
      m,
      (down.x + x) / 2 - 0.3,
      down.rise * (2 - i),
      back - 0.3 * trait[i + 2],
      x - down.x + 0.6,
      down.rise,
      10 - 0.4 * i,
      i * 1.6 + 1.1,
    );
  }
  // A small wooden bridge on two arched beams.
  const planks = 24;
  const rib = (u, y) => {
    const x = bridge.x + bridge.long * u;
    return [x, deck(x) + y];
  };
  for (let i = 0; i < planks; i++) {
    const [x, y] = rib((i + 0.5) / planks, -0.24);
    const a = Math.atan((bridge.high * 4 * (1 - (2 * (i + 0.5)) / planks)) / bridge.long);
    m.box([x, y, back], [(bridge.long / planks) * 0.93, 0.24, 4.4], stuff.wood, {
      tint: i * 0.37,
      turn: a,
      bevel: 0.05,
    });
    for (const s of [-1, 1]) {
      m.box([x, y - 0.5, back + s * 1.7], [bridge.long / planks + 0.08, 0.55, 0.34], stuff.wood, {
        tint: 0.4 * s,
        turn: a,
        bevel: 0.04,
      });
      if (i % 3 === 1) {
        m.box([x, y + 0.1, back + s * 2.05], [0.16, 1.5, 0.16], stuff.brass, {
          bevel: 0.03,
        });
        m.lathe(
          [x, y + 1.55, back + s * 2.05],
          [
            [0, 0],
            [0.16, 0.06],
            [0.2, 0.18],
            [0.14, 0.32],
            [0, 0.36],
          ],
          stuff.brass,
          { sides: 12 },
        );
      }
    }
  }
  // The cup under it.
  const [cx, cz] = props.cup;
  m.lathe(
    [cx, 0, cz],
    [
      [0, 0.25],
      [4.2, 0.25],
      [6.4, 0.62],
      [7.6, 1],
      [7.66, 1.1],
      [7.5, 1.12],
      [6, 0.74],
      [3.4, 0.5],
    ],
    stuff.china,
    { low: -3, high: 1.6, mover: 12 },
  );
  m.lathe(
    [cx, 0.45, cz],
    [
      [2.1, 0],
      [2.2, 0.3],
      [2.6, 0.5],
      [3.7, 1.1],
      [4.45, 2.1],
      [4.85, 3.4],
      [5, 4.9],
      [5.02, 5],
      [4.9, 5.02],
      [4.75, 4.6],
      [4.6, 3.4],
      [4.2, 2.1],
    ],
    stuff.china,
    { low: 0, high: 5, mover: 12 },
  );
  m.lathe(
    [cx, 0.45, cz],
    [
      [4.7, 4.25],
      [0, 4.25],
    ],
    stuff.tea,
    { mover: 12 },
  );
  const ear = Array.from({ length: 18 }, (_, i) => {
    const a = PI * (0.62 - (1.24 * i) / 17);
    return [cx + 1.2 + 4.0 + 2.3 * cos(a), 3.1 + 1.7 * sin(a), cz + 3.4 + 0.9 * cos(a)];
  });
  m.tube(
    ear.map(([x, y, z]) => [x - 1.7 - 0.55 * clamp(3.4 - y, 0, 2), y, z - 0.5 * clamp(3.4 - y, 0, 2)]),
    0.3,
    stuff.china,
    12,
    12,
  );
  // Two octaves less one of a piano: eight white keys and the black ones.
  const end = piano.x + piano.key * 8;
  m.box([(piano.x + end) / 2, 0, back - 0.5], [end - piano.x, shelf - 1.1, 13], stuff.black, { bevel: 0.2 });
  m.box([(piano.x + end) / 2, 0, back - 7.4], [end - piano.x, shelf + 2.6, 1.2], stuff.black, { bevel: 0.3 });
  // The keys move under a fixed brass rail that carries the dominoes.
  m.box([(piano.x + end) / 2, shelf - 0.16, back], [end - piano.x, 0.16, 1.32], stuff.brass, { bevel: 0.035 });
  for (let i = 0; i < 8; i++) {
    const x = piano.x + piano.key * (i + 0.5);
    m.box([x, shelf - 1, back + 0.2], [piano.key - 0.09, 0.84, 12.4], stuff.white, {
      tint: i,
      mover: i + 1,
      bevel: 0.1,
    });
    if (![2, 6, 7].includes(i))
      m.box([x + piano.key / 2, shelf - 0.4, back - 3.9], [1.2, 1.1, 5], stuff.black, { bevel: 0.16 });
  }
  // Candles burn behind it all, each on its own iron dish and with its own runs.
  props.candles.forEach(([x, z, r, h], i) => {
    m.lathe(
      [x, 0, z],
      [
        [0, 0.5],
        [r + 1.5, 0.5],
        [r + 2.1, 0.9],
        [r + 2.2, 0.7],
        [r + 1.4, 0],
      ],
      stuff.black,
      { sides: 28 },
    );
    m.lathe(
      [x, 0.5, z],
      [
        [r + 0.7, 0],
        [r + 0.25, 0.7],
        [r, 2],
        [r * 0.95, h - 1.2],
        [r * 1.04, h - 0.35],
        [r * 0.86, h],
        [r * 0.5, h - 0.35],
        [0, h - 0.45],
      ],
      stuff.wax,
      { sides: 28, tint: h / 4.5, high: h },
    );
    for (let k = 0; k < 5; k++) {
      const a = 2.4 * k + i,
        down = h * (0.3 + 0.12 * ((3 * k + i) % 5));
      const [c, s] = [cos(a), sin(a)];
      m.lathe(
        [x + r * c, h - down, z + r * s],
        [
          [0, 0],
          [0.34, 0.25],
          [0.3, 0.9],
          [0.16, down * 0.7],
          [0.1, down],
        ],
        stuff.wax,
        { sides: 8, tint: h / 4.5, low: down - h, high: down },
      );
    }
    m.lathe(
      [x, h, z],
      [
        [0.09, 0],
        [0.07, 0.9],
        [0, 0.95],
      ],
      stuff.black,
      { sides: 6 },
    );
  });
  // The metronome keeps the time of the music.
  const [mx, mz] = props.metronome;
  const tier = (r) => r * Math.SQRT2;
  const turned = (x, y, z, line, material, tint) => {
    const from = m.position.length / 3;
    m.lathe([0, 0, 0], line, material, { sides: 4, tint, mover: 13 });
    for (let i = from; i < m.position.length / 3; i++) {
      const [a, b] = [m.position[3 * i], m.position[3 * i + 2]],
        [k, l] = [m.normal[3 * i], m.normal[3 * i + 2]];
      const c = Math.SQRT1_2;
      m.position[3 * i] = hand * x + (a - b) * c;
      m.position[3 * i + 1] += y;
      m.position[3 * i + 2] = z + (a + b) * c * 0.8;
      m.normal[3 * i] = (k - l) * c;
      m.normal[3 * i + 2] = (k + l) * c;
    }
  };
  turned(
    mx,
    0,
    mz,
    [
      [tier(7.6), 0],
      [tier(7.6), 1.4],
      [tier(7.1), 1.9],
      [tier(6.6), 2],
      [tier(3.1), 27],
      [tier(2.6), 27.6],
      [0, 30.6],
    ],
    stuff.wood,
    2.2,
  );
  m.box([mx, 4, mz + 5.4], [4, 20, 0.3], stuff.black, {
    bevel: 0.05,
    mover: 13,
  });
  m.box([mx, 5, mz + 6.4], [0.3, 25, 0.16], stuff.brass, {
    bevel: 0.04,
    mover: 9,
  });
  m.box([mx, 20, mz + 6.4], [2, 2.6, 0.6], stuff.brass, {
    bevel: 0.3,
    mover: 9,
  });
  gantry(m);
  return m.geometry();
}

// The bar that stands the field up again (domino-bar.js), over the middle row.
function gantry(m) {
  const iron = { mover: 14, bevel: 0.12 };
  const wide = 62.2;
  m.box([0, 3.05, 0], [2 * wide, 1, 1], stuff.china, iron);
  m.box([0, 4.05, 0], [2 * wide - 3, 0.16, 0.42], stuff.brass, { mover: 14, bevel: 0.05 });
  // Its magnets, close together, just clear of the standing tops.
  for (let i = 0; i < 31; i++) {
    const x = 4 * (i - 15);
    m.box([x, 2.5, 0], [2.5, 0.56, 0.7], stuff.hot, { mover: 15, bevel: 0.06 });
    if (i % 5 === 0) m.box([x, 3, 0], [0.7, 1.12, 1.16], stuff.brass, { mover: 14, bevel: 0.08 });
  }
  for (const s of [-1, 1]) {
    m.box([s * wide, 0.12, 0], [1.5, 4, 1.1], stuff.china, iron);
    m.box([s * wide, 0, 0], [1.9, 0.5, 1.16], stuff.brass, { mover: 14, bevel: 0.1 });
    m.lathe(
      [s * wide, 4.1, 0],
      [
        [0.62, 0],
        [0.3, 0.14],
        [0.42, 0.5],
        [0.2, 0.86],
        [0, 1.05],
      ],
      stuff.brass,
      { sides: 14, mover: 14 },
    );
  }
}
