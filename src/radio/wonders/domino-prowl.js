import * as T from 'three';
import { TAU, clamp, mix, random, smooth } from '../../random.js';
import { finish } from '../../gradual.js';
import { fall, flat } from './domino-fall.js';
import {
  COLS,
  ROWS,
  blob,
  engrave,
  flame,
  frame,
  glow,
  halo,
  line,
  oval,
  ramp,
  smoke,
  spire,
  strokes,
  wash,
  wedge,
} from './domino-pictures.js';
import { Relief, cloud, noise, smoothly } from './domino-relief.js';

// The set piece. The field shows a burning town under a black sun, and then the
// picture moves: something with the skull of a sabre-toothed cat and a fire
// between its ribs comes out of the smoke, stops, roars, and is gone. Only the
// dominoes in which the picture changes give a nod and lie down in their new
// color, so the town keeps still and the beast is all that moves.
//
// It walks and gallops on a recorded cat's strides (w.gaits), and a planted paw
// stays on its spot of the ground: the ground does not move, the beast does.
const { sin, cos, PI, hypot, atan2, max, min, abs, floor, ceil } = Math;
const fine = 6,
  wide = COLS * fine,
  high = ROWS * fine;
const tall = 25, // cells to a height of the withers
  ground = 60.6;
// Paces cut into n parts each, the speed going evenly over from one to the next.
const shares = (n, before, after) => (_, i, all) =>
  Array.from({ length: n }, (_, k) => {
    const u = (k + 0.5) / n - 0.5,
      to = u < 0 ? (all[i - 1] ?? before) : (all[i + 1] ?? after);
    return mix(all[i], to, abs(u)) / n;
  });
// Two bones from a to b, bent to one side.
function joint(a, b, l, m, side) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = clamp(hypot(dx, dy), abs(l - m) + 0.05, l + m - 0.05);
  const bend = Math.acos(clamp((l * l + d * d - m * m) / (2 * l * d), -1, 1));
  const t = atan2(dy, dx) + side * bend;
  return [a[0] + l * cos(t), a[1] + l * sin(t)];
}
// The town it comes through: nothing here ever moves.
function* town(c, rng, brush) {
  const sun = [79, 21];
  c.fillStyle = wash(c, ['#08040c', '#1c0814', '#4a0f12', '#8e2410', '#d8641c'], 0, 0, 0, 61);
  c.fillRect(0, 0, COLS, ROWS);
  yield;
  yield* strokes(
    c,
    rng,
    [
      [10, 4, 14],
      [66, 12, 22],
      [128, 26, 14],
      [186, 62, 16],
      [236, 132, 48],
    ],
    {
      n: 2700,
      length: 15,
      width: 0.85,
      alpha: 0.42,
      inside: (x, y) => y < 61,
      flow: (x, y) => {
        const [u, v] = smoke(brush, 0.2)(x, y);
        return [1.6 + u, 0.5 * v - 0.5];
      },
      tone: (x, y) => 0.06 + 0.9 * (y / 61) ** 1.9 + 0.5 * Math.exp(-hypot(x - sun[0], y - sun[1]) / 13),
    },
  );
  // The black sun, and its ring of fire.
  halo(c, ['rgba(255,140,50,.95)', 'rgba(214,52,14,.4)', 'rgba(90,8,10,0)'], ...sun, 30);
  for (let i = 0; i < 120; i++) {
    const a = (TAU * i) / 120,
      r = 13 + 3.2 * abs(sin(5 * a + brush[0])) + 5 * rng() ** 3;
    line(c, i % 3 ? 'rgba(255,170,70,.55)' : 'rgba(255,226,150,.8)', 0.3, [
      [sun[0] + 11 * cos(a), sun[1] + 11 * sin(a)],
      [sun[0] + r * cos(a + 0.05), sun[1] + r * sin(a + 0.05)],
    ]);
  }
  oval(c, '#fff0bc', ...sun, 11.9);
  oval(c, '#050207', ...sun, 11.3);
  yield;
  // Roofs and spires against the fire, the near ones black.
  for (let i = 0; i < 19; i++) {
    const x = 2 + 6.4 * i + 3 * rng();
    spire(c, rng, x, 58, 0.8 + 0.9 * rng(), 48 - 7 * rng() - 5 * abs(x - 60) / 60, '#360c0e', 0.2);
  }
  yield;
  for (const [x, w, top] of [
    [7, 3.1, 25],
    [15.5, 2.1, 37],
    [101, 2.2, 38],
    [110, 3.2, 27],
    [117.5, 2.4, 34],
  ])
    spire(c, rng, x, 62, w, top, '#12050a', 0.35);
  yield;
  // Burnt ground, with a hard light along its top.
  const top = (x) => ground - 0.9 + 0.35 * sin(0.21 * x + brush[1]) + 0.22 * sin(0.7 * x);
  const edge = [];
  for (let x = -2; x <= COLS + 2; x += 3) edge.push([x, top(x)]);
  blob(c, wash(c, ['#3a120c', '#160609', '#050205'], 0, 59, 0, 68), [...edge, [COLS + 6, 74], [-6, 74]]);
  line(c, 'rgba(255,140,50,.75)', 0.3, edge);
  // Graves, crosses and stakes: small and far, so that they give the size of it.
  for (let i = 0; i < 26; i++) {
    const x = 3 + 4.5 * i + 2.4 * rng(),
      s = 0.7 + 0.6 * rng(),
      y = top(x) + 0.5,
      lean = 0.5 * (rng() - 0.5);
    if (i % 3)
      blob(c, '#0b0407', [
        [x - s, y + 0.6],
        [x - s + lean, y - 2.2 * s],
        [x + lean, y - 3.2 * s],
        [x + s + lean, y - 2.2 * s],
        [x + s, y + 0.6],
      ]);
    else {
      line(c, '#0b0407', 0.6 * s, [
        [x, y + 0.6],
        [x + lean, y - 4.8 * s],
      ]);
      line(c, '#0b0407', 0.5 * s, [
        [x - 1.4 * s + lean, y - 3.4 * s],
        [x + 1.4 * s + lean, y - 3.5 * s + lean],
      ]);
    }
  }
  yield;
  for (let i = 0; i < 40; i++) {
    const x = COLS * rng(),
      y = 62 + 5 * rng();
    line(c, `rgba(${150 + 90 * rng()},${50 + 40 * rng()},20,${0.2 + 0.3 * rng()})`, 0.18, [
      [x, y],
      [x + 2 + 5 * rng(), y + 0.3 * (rng() - 0.5)],
    ]);
  }
  for (const [x, y, s] of [
    [3.8, 63.4, 0.42],
    [6.4, 64.6, 0.5],
    [112.6, 64.4, 0.5],
    [116, 63.2, 0.42],
  ]) {
    c.fillStyle = wash(c, ['#d8a860', '#5a3018'], 0, y, 0, y + 4);
    c.fillRect(x - 0.55, y, 1.1, 5);
    flame(c, x, y - 0.8, s);
  }
  for (let i = 0; i < 60; i++) {
    const x = COLS * rng(),
      y = 57 * rng() ** 0.6;
    if (hypot(x - sun[0], y - sun[1]) > 15) oval(c, `rgba(255,${120 + 110 * rng()},50,.8)`, x, y, 0.12 + 0.14 * rng());
  }
  frame(c);
}

// Every picture of the beast, in its order. It is the same animal on every visit,
// so they are painted once, a little at a time over the first visits, and kept.
const films = new Map();

// The canvas, the texture and the backdrop. They live as long as the scene.
export class Den {
  constructor({ w, seed, brush, still }) {
    const board = () =>
      Object.assign(document.createElement('canvas'), { width: wide, height: high }).getContext('2d', {
        willReadFrequently: true,
      });
    this.board = board;
    this.still = still;
    this.w = w;
    this.shown = new Uint8Array(4 * wide * high);
    this.aim = new Uint8Array(4 * wide * high);
    this.map = new T.DataTexture(this.shown, wide, high);
    this.map.minFilter = T.LinearMipmapLinearFilter;
    this.map.magFilter = T.LinearFilter;
    this.map.generateMipmaps = true;
    this.map.anisotropy = 8;
    this.work = this.build(random(seed ^ 0x51ab), brush);
    this.walker();
  }
  // The same individual every time; its strides are painted once.
  walker() {
    return this.w.gaits.walker({ animal: 'cat', gait: 'walk', withers: tall, seed: 5 });
  }
  *build(rng, brush) {
    for (const name of ['picture', 'coat', 'far']) {
      this[name] = this.board();
      this[name].lineCap = this[name].lineJoin = 'round';
      yield;
    }
    const c = this.far;
    c.setTransform(fine, 0, 0, fine, 0, 0);
    yield* town(c, rng, brush);
    yield;
    const image = c.getImageData(0, 0, wide, high);
    yield* engrave(image.data, fine);
    c.putImageData(image, 0, 0);
    yield;
    // The graver's lines over the beast lie still on the board, like all others.
    const cut = this.board(),
      lines = cut.createImageData(wide, high);
    yield;
    for (let y = 0; y < high; y++) {
      if (y % 40 === 0) yield;
      for (let x = 0; x < wide; x++)
        lines.data[4 * (y * wide + x) + 3] = 105 * smooth(0.45, 0.95, sin((x * 0.5 - y * 0.8) * 1.3 + 1.5 * sin(0.05 * x + 0.03 * y)));
    }
    cut.putImageData(lines, 0, 0);
    this.lines = cut;
    if (!films.has(this.still)) films.set(this.still, { shots: [], sprites: [], work: null });
    const film = films.get(this.still);
    film.work ??= this.story(film);
    while (!film.done) {
      film.done = film.work.next().done;
      yield;
    }
    film.work = true;
    this.shots = film.shots;
  }
  // Every picture of the visit in its order, one to a step of the simulation:
  // how far the beast has come, how wide its jaws are, for how many steps it is
  // shown. The walker goes exactly as far as the beast does from one to the next.
  *story(film) {
    const walker = this.walker(),
      parts = 72,
      stride = (walker.real.now.length * tall) / parts,
      beat = TAU / 1.35 / parts;
    let place = this.still ? 58 : -45,
      time = 0;
    const show = function* (go, ticks = 1, more = {}, same) {
      place += go;
      walker.advance(go);
      let sprite = same;
      if (!sprite) film.sprites.push((sprite = yield* this.carve(walker.pose(), { ...more, time })));
      film.shots.push({ place, jaw: more.jaw ?? 0, ticks, sprite });
      return sprite;
    }.bind(this);
    if (this.still) {
      yield* show(0, 240);
      return;
    }
    // One stride of the network is cut into as many pictures as it needs, and
    // the next stride uses them again.
    const paces = film.sprites;
    for (let i = 0; i < 100; i++, time += beat) yield* show(stride, 1, {}, paces[i - parts]);
    for (const go of [3.1, 2.5, 1.8, 1.2, 0.7, 0.4].flatMap(shares(4, 4 * stride, 0))) {
      yield* show(go);
      time += beat;
    }
    const rest = yield* show(0, 16);
    // The jaws open, and close the same way.
    const rests = time,
      gape = [];
    for (let i = 1; i <= 12; i++) {
      time += beat;
      const jaw = smooth(0, 1, i / 12);
      gape.push([jaw, yield* show(0, 1, { jaw, raise: jaw })]);
    }
    // While it roars only the fire moves.
    const [, full] = gape.pop();
    for (let i = 0; i < 44; i++) yield* show(0, 1, { jaw: 1 }, full);
    for (const [jaw, sprite] of gape.reverse()) yield* show(0, 1, { jaw }, sprite);
    yield* show(0, 8, {}, rest);
    time = rests;
    // It gathers itself, and is stretched again by the second bound.
    for (let i = 1; i <= 10; i++) {
      time += beat;
      yield* show(0.09, i < 10 ? 1 : 3, { crouch: smooth(0, 1, i / 10) });
    }
    walker.go('gallop');
    let i = 0;
    for (const go of [3.5, 6, 8, 9, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5].flatMap(shares(3, 0, 9.5))) {
      time += (4 / 3) * beat;
      yield* show(go, 1, { crouch: 1 - smooth(0, 1, ++i / 9) });
    }
  }
  // One picture of the beast on a canvas of its own.
  *carve(pose, more) {
    const { r, heart, eye, mouth, tilt } = carving(pose, more);
    const image = new ImageData(r.wide, r.high),
      { data } = image,
      fire = more.jaw ?? 0;
    yield* r.light(image, { key: [1.12, 0.86, 0.62], rim: [0.95, 0.34, 0.09], ambient: [0.17, 0.09, 0.1], deep: 1.15 });
    // The fire is seen only between the ribs.
    const [x, y] = [heart[0] * fine, heart[1] * fine];
    for (let v = floor(y - 8 * fine); v < y + 8 * fine; v++)
      for (let u = floor(x - 12 * fine); u < x + 12 * fine; u++) {
        const i = v * r.wide + u,
          d = hypot((u - x) / 11, (v - y) / 6.6) / fine;
        if (d >= 1 || r.z[i] > 0.9) continue;
        const lick = 0.7 + 0.6 * noise(0.13 * u + 5 * (more.time ?? 0), 0.07 * v);
        const q = clamp((1 - d) * 1.5 * lick * (0.75 + 0.5 * fire));
        data[4 * i] += 250 * q ** 0.7;
        data[4 * i + 1] += 165 * q ** 1.9;
        data[4 * i + 2] += 60 * q ** 4;
      }
    yield;
    // Its outline is rubbed smooth.
    const solid = new Uint8Array(r.wide * r.high);
    // No more of the board is kept than it fills.
    let [left, top, right, foot] = [r.wide, r.high, 0, 0];
    const cover = (x0, y0, x1, y1) => {
      left = max(0, min(left, floor(x0)));
      top = max(0, min(top, floor(y0)));
      right = min(r.wide, max(right, floor(x1) + 1));
      foot = min(r.high, max(foot, floor(y1) + 1));
    };
    for (let i = 0; i < solid.length; i++)
      if (data[4 * i + 3]) {
        solid[i] = 1;
        const x = i % r.wide,
          y = floor(i / r.wide);
        if (x < left || x >= right || y < top || y >= foot) cover(x, y, x, y);
      }
    if (fire) cover((mouth[0] - 5) * fine, (mouth[1] - 5) * fine, (mouth[0] + 5) * fine, (mouth[1] + 5) * fine);
    for (let v = 1; v < r.high - 1; v++)
      for (let u = 1; u < r.wide - 1; u++) {
        const i = v * r.wide + u;
        if (!solid[i]) continue;
        const n = solid[i - 1] + solid[i + 1] + solid[i - r.wide] + solid[i + r.wide];
        if (n < 4) data[4 * i + 3] = 60 + 40 * n;
      }
    const canvas = Object.assign(document.createElement('canvas'), { width: right - left, height: foot - top }),
      c = canvas.getContext('2d', { willReadFrequently: true });
    c.putImageData(image, -left, -top);
    c.setTransform(fine, 0, 0, fine, -left, -top);
    // It sees by its own fire: a coal, deep in the socket.
    c.globalCompositeOperation = 'lighter';
    oval(c, glow(c, ['rgba(255,150,50,1)', 'rgba(230,40,6,.55)', 'rgba(90,0,0,0)'], ...eye, 1.15), ...eye, 1.15);
    if (fire) oval(c, glow(c, ['rgba(255,170,70,.9)', 'rgba(220,50,8,.5)', 'rgba(90,0,0,0)'], ...mouth, 5), ...mouth, 5 * fire);
    yield;
    return { canvas, left, top, heart, mouth, tilt };
  }
  prepare() {
    for (let i = 0; i < 2 && this.work; i++) if (this.work.next().done) this.work = null;
  }
  ready() {
    if (this.work) finish(this.work);
    this.work = null;
  }
  dispose() {
    this.map.dispose();
    for (const { canvas } of [this.picture, this.coat, this.far, this.lines].filter(Boolean))
      canvas.width = canvas.height = 0;
  }
  // The town with the beast in it, or without: the bytes of that part of the
  // board where it is or was, in whole dominoes.
  paint(shot, time) {
    const { picture: c, coat, far, lines } = this;
    // The beast, the glow about its heart, its shadow, and its breath.
    const now = shot && [
        shot.place - mid + min(shot.sprite.left / fine - 1, shot.sprite.heart[0] - 13),
        ground - floorAt + min(shot.sprite.top / fine - 1, shot.sprite.heart[1] - 13),
        shot.place - mid + (shot.jaw > 0.02 ? 105 : 1 + (shot.sprite.left + shot.sprite.canvas.width) / fine),
        ground + 5,
      ],
      was = this.last ?? [0, 0, COLS, ROWS];
    this.last = now || was;
    const [x0, y0, x1, y1] = [min, min, max, max].map((f, i) => clamp((i < 2 ? floor : ceil)(now ? f(now[i], was[i]) : was[i]), 0, i % 2 ? ROWS : COLS));
    const box = [x0 * fine, y0 * fine, max(1, x1 - x0) * fine, max(1, y1 - y0) * fine];
    const whole = (to, from) => to.drawImage(from.canvas, ...box, ...box);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.beginPath();
    c.rect(...box);
    c.clip();
    c.globalAlpha = 1;
    whole(c, far);
    if (shot) {
      const { place, jaw, sprite } = shot,
        { canvas, left, top, heart, mouth, tilt } = sprite,
        dx = place - mid,
        dy = ground - floorAt;
      // Its shadow, and smoke of the fire it carries.
      c.setTransform(fine, 0, 0, fine, 0, 0);
      c.save();
      c.translate(place, ground + 1.3);
      c.scale(1, 0.085);
      oval(c, glow(c, ['rgba(0,0,0,.9)', 'rgba(0,0,0,.55)', 'rgba(0,0,0,0)'], 0, 0, 36), 0, 0, 36);
      c.restore();
      coat.globalCompositeOperation = 'source-over';
      coat.clearRect(...box);
      coat.drawImage(canvas, Math.round(dx * fine) + left, Math.round(dy * fine) + top);
      coat.globalCompositeOperation = 'source-atop';
      whole(coat, lines);
      c.setTransform(1, 0, 0, 1, 0, 0);
      whole(c, coat);
      c.setTransform(fine, 0, 0, fine, 0, 0);
      const heat = 0.3 + 0.7 * jaw + 0.08 * sin(3 * time);
      halo(c, [`rgba(255,80,14,${0.16 + 0.3 * heat})`, `rgba(170,24,6,${0.06 + 0.1 * heat})`, 'rgba(60,0,0,0)'], heart[0] + dx, heart[1] + dy, 13);
      if (jaw > 0.02) breath(c, [mouth[0] + dx, mouth[1] + dy], tilt, jaw, time);
    }
    c.setTransform(fine, 0, 0, fine, 0, 0);
    frame(c);
    c.restore();
    return { x0, y0, x1: x0 + box[2] / fine, y1: y0 + box[3] / fine, data: c.getImageData(...box).data };
  }
}

// The beast is carved like the still pictures (domino-relief.js), in a small
// board of its own that goes along with it: its middle is at `mid`.
const long = 90,
  tallest = 53,
  mid = 43,
  floorAt = 49;
const bone = [0.6, 0.5, 0.36],
  old = [0.36, 0.25, 0.16],
  flesh = [0.25, 0.085, 0.07],
  soot = [0.075, 0.045, 0.055],
  horn = [0.15, 0.1, 0.095];

// A color that changes along a limb, mixed beforehand: it is asked for at every point.
function along(color) {
  const mixed = Array.from({ length: 65 }, (_, i) => color(i / 64));
  return (u) => mixed[floor(64 * u + 0.5)];
}

function carving(pose, { crouch = 0, jaw = 0, raise = 0, time = 0 }) {
  const r = new Relief(long, tallest, fine);
  const { legs, front, rear, head } = pose;
  const at = (x, v) => [mid + x, floorAt - tall * v + 3.4 * crouch];
  const hip = at(-0.6 * tall, 0.74 + rear),
    shoulder = at(0.47 * tall, 0.66 + front),
    withers = at(0.4 * tall, 0.97 + front),
    loin = at(-0.14 * tall, 0.87 + 0.5 * (front + rear)),
    croup = at(-0.6 * tall, 0.93 + rear);
  const skull = [
    withers[0] + tall * (0.26 + 0.4 * head[0]) - 1.2 * raise,
    withers[1] - tall * (0.04 + 0.5 * head[1]) + 2.2 * crouch - 3.4 * raise,
  ];
  const tilt = 0.2 + 0.1 * crouch - 0.42 * raise;
  const skin = [0, 0];
  // Cords of muscle run along every limb.
  const cords = (w, v, half) => {
    const q = abs(sin((3.5 + 1.1 * half) * v + 0.9 * sin(0.3 * w) + 0.05 * w)),
      n = noise(1.7 * w, 3 * v + 9);
    skin[0] = 0.55 * q + 0.5 * (n - 0.5);
    skin[1] = 0.42 + 0.6 * q + 0.7 * (n - 0.5);
    return skin;
  };
  const rough = (w, v) => {
    const n = noise(2.6 * w + 5, 2.6 * v + 1);
    skin[0] = 0.4 * (n - 0.5);
    skin[1] = 0.55 + 0.75 * n;
    return skin;
  };
  const leg = ({ x, y, knee, fetlock }, i) => {
    const back = i % 2 === 0,
      near = i < 2,
      aside = near ? 0 : back ? 1.8 : -1.6,
      root = back ? hip : shoulder,
      under = mid + (back ? -0.6 : 0.47) * tall + aside;
    const on = ([u, v]) => [under + tall * u, floorAt - tall * v];
    const own = [root[0] + aside, root[1]],
      foot = on([x, y]),
      hock = on(knee),
      ankle = on(fetlock),
      l = (back ? 0.35 : 0.31) * tall,
      bend = joint(own, hock, l, l, back ? -1 : 1);
    const dim = near ? 1 : 0.42,
      tint = (c) => c.map((v) => v * dim),
      z = near ? 6 : -9;
    // Down to the knee it is flesh, below that bare bone.
    r.tube([own, [mix(own[0], bend[0], 0.5) + (back ? -0.6 : 0.8), mix(own[1], bend[1], 0.5)], bend], (u) => (back ? 3.7 - 2.6 * abs(u - 0.3) ** 1.3 : 3.1 - 1.6 * u), tint(flesh), {
      z,
      k: 1.4,
      round: 0.7,
      shine: 0.12,
      skin: cords,
    });
    r.tube([bend, [mix(bend[0], hock[0], 0.5), mix(bend[1], hock[1], 0.5)], hock], (u) => (back ? 2.7 : 2.3) - 1.35 * u ** 0.6, along((u) => tint([0, 1, 2].map((j) => mix(flesh[j], old[j], smooth(0.35, 0.9, u))))), {
      z: z + 0.8,
      k: 0.8,
      skin: cords,
    });
    r.tube([hock, ankle, [foot[0] + 0.3, foot[1] - 1]], (u) => 1.25 - 0.35 * sin(PI * u), tint(bone), { z: z + 1, k: 0.4, skin: rough });
    r.dome(...hock, 1.75, 1.6, tint(bone), { z: z + 1, k: 0.5, skin: rough });
    if (near) r.dome(...bend, 2, 1.8, old, { z: z + 2.4, h: 1.4, k: 1, skin: rough });
    // Toes, and claws like hooks.
    for (let n = 0; n < 3; n++) {
      const a = foot[0] + 0.2 + 1.2 * n,
        b = foot[1] - 1.1 + 0.18 * n;
      r.tube([[foot[0] - 0.6, foot[1] - 1.5], [a, b - 0.7], [a + 1.1, b + 0.5]], (u) => 0.95 - 0.3 * u, tint(old), { z: z + 1.4 + 0.5 * n, k: 0.3, skin: rough });
      r.tube([[a + 0.9, b + 0.1], [a + 2, b - 0.1], [a + 2.7, b + 1.3]], (u) => 0.62 * (1 - u) + 0.1, tint([0.78, 0.68, 0.48]), { z: z + 2 + 0.5 * n, k: 0, shine: 0.8 });
    }
  };
  // A tail of bare bones with a barb at the end.
  const tail = (u) => [
    croup[0] - 1 - 24 * u + 5 * u * u,
    croup[1] + 1.5 + 17 * u - 25 * u ** 2.6 + (0.5 + 2.6 * u) * sin(1.35 * time - 3.1 * u),
  ];
  for (let k = 0; k <= 13; k++) {
    const u = k / 13.5,
      s = 1.7 - 0.95 * u,
      [x, y] = tail(u),
      [a, b] = tail(u + 0.03),
      turn = atan2(b - y, a - x);
    r.dome(x, y, 1.05 * s, 0.7 * s, bone, { turn, z: 1, k: 0.2, skin: rough });
    r.tube([[x, y], [x + 0.5 * s, y - 1.6 * s]], (t) => 0.42 * s * (1 - t) + 0.08, bone, { z: 1, k: 0.3 });
  }
  {
    const [x, y] = tail(1),
      [a, b] = tail(0.93),
      turn = atan2(y - b, x - a);
    for (const s of [-0.7, 0, 0.7])
      r.tube([[x, y], [x + 2.2 * cos(turn + s), y + 2.2 * sin(turn + s)], [x + (s ? 3.4 : 5.2) * cos(turn + 0.5 * s), y + (s ? 3.4 : 5.2) * sin(turn + 0.5 * s)]], (t) => 0.85 * (1 - t) + 0.1, [0.72, 0.6, 0.4], { z: 1.4, k: 0.2, shine: 0.7 });
  }
  leg(legs[3], 3);
  leg(legs[2], 2);

  // The mane stands up from the neck like black fire.
  const nape = [skull[0] - 3.6, skull[1] - 0.8];
  for (let i = 0; i < 22; i++) {
    const u = (i * 0.618) % 1,
      x = mix(withers[0] - 6, nape[0], u),
      y = mix(withers[1] + 1.5, nape[1] - 1, u) - 1.6 * sin(PI * u),
      l = 7 + 3 * sin(2.4 * i),
      s = 0.8 * sin(2.7 * time + 1.7 * i);
    r.tube([[x + 1.4, y + 2.4], [x - 0.3 * l, y - 0.4 * l], [x - 0.9 * l, y - 0.66 * l + 0.5 * s], [x - 1.35 * l, y - 0.52 * l + s]], (t) => 1.3 * (1 - t) + 0.12, i % 4 ? soot : [0.22, 0.05, 0.04], {
      z: -3 + 5 * ((i * 0.37) % 1),
      k: 0.3,
      shine: 0.5,
      skin: (w, v) => [0.2 * abs(sin(4 * v)), 1],
    });
  }
  // Inside the ribs it is dark; the fire is laid in afterwards.
  r.dome(loin[0] + 2.5, loin[1] + 6.2, 12.6, 7.8, [0.05, 0.02, 0.022], { turn: -0.12, z: -4, h: 4, k: 1 });
  r.tube([[loin[0] - 9, loin[1] + 3.5], [loin[0] - 3, loin[1] + 9.4], [loin[0] + 6, loin[1] + 13], shoulder], 1.5, flesh, { z: -1, k: 1.4, skin: cords });
  // The haunch, and the breast.
  r.tube([[loin[0] - 5, loin[1] + 2.6], [croup[0] + 4.5, croup[1] + 3.6], [croup[0] + 0.4, croup[1] + 5.4], [hip[0] - 1.4, hip[1] + 4.6]], (u) => 1.5 + 1.5 * sin(PI * min(1, 0.15 + 0.75 * u)), flesh, { z: 0, k: 2, round: 0.8, skin: cords });
  r.tube([[withers[0] - 0.4, withers[1] + 3], [shoulder[0] + 1.6, shoulder[1] - 2], [shoulder[0] + 0.4, shoulder[1] + 2.4], [shoulder[0] - 3.6, shoulder[1] + 5.2]], (u) => 2.1 + 0.9 * sin(PI * min(1, 0.2 + 0.7 * u)), flesh, { z: 0, k: 2, round: 0.8, skin: cords });
  // The neck, its cords drawn tight.
  r.tube([[withers[0] - 0.4, withers[1] + 3.4], [mix(withers[0], nape[0], 0.5) + 0.8, mix(withers[1] + 4, nape[1] + 2.4, 0.55)], [nape[0] + 1.6, nape[1] + 1.8]], (u) => 4 - 1.1 * u, flesh, { z: 1.5, k: 2, round: 0.8, skin: cords });
  for (const o of [-1.6, 1.4])
    r.tube([[shoulder[0] + 3 + o, shoulder[1] - 1], [mix(shoulder[0], nape[0], 0.5) + 1 + o, mix(shoulder[1], nape[1], 0.5)], [nape[0] + 1.6, nape[1] + 2.6]], 0.75, [0.4, 0.17, 0.11], { z: 5.4, k: 0.8, shine: 0.4 });
  // Ribs: each stands out from the back, bows and ends free.
  for (let i = 0; i < 9; i++) {
    const u = i / 8,
      x = mix(loin[0] - 7, withers[0] - 2.8, u),
      y = mix(loin[1] + 1.2, withers[1] + 1.8, u ** 1.4),
      l = 13.4 - 6 * (1 - u) ** 1.3;
    r.tube([[x, y], [x - 1, y + 0.3 * l], [x - 1.2, y + 0.68 * l], [x + 1.9, y + l]], (t) => 0.8 - 0.28 * t, along((t) => ramp([bone, [0.52, 0.41, 0.28], old], t)), {
      z: (t) => 0.5 + 4.4 * sin(PI * min(1, 0.12 + 0.9 * t)),
      k: 0.1,
      shine: 0.35,
      skin: rough,
    });
  }
  // The spine, a thorn on every bone of it.
  const spine = smoothly([croup, [loin[0] - 5, loin[1] + 1], loin, [withers[0] - 6, withers[1] + 0.6], withers, [mix(withers[0], nape[0], 0.6), mix(withers[1], nape[1], 0.7) - 1.4]], 2.05);
  spine.forEach(([x, y], i) => {
    const s = 0.8 + 0.55 * sin((PI * i) / spine.length) + 0.12 * sin(5 * i);
    r.dome(x, y + 0.8, 1.35, 1.25, bone, { z: 4.4, h: 1.3, k: 0.2, skin: rough });
    r.tube([[x + 0.6, y + 0.8], [x - 0.2, y - 1.7 * s], [x - 1.9, y - 3.7 * s]], (t) => 0.8 * (1 - t) + 0.1, along((t) => ramp([old, bone, [0.7, 0.6, 0.42]], t)), { z: 3.6, k: 0.2, shine: 0.5, skin: rough });
  });
  leg(legs[0], 0);
  leg(legs[1], 1);
  // The blade of the shoulder has come through.
  r.plate(
    [
      [withers[0] - 2.6, withers[1] + 1.6],
      [withers[0] + 2.6, withers[1] + 1.8],
      [shoulder[0] + 2.2, shoulder[1] - 1],
      [shoulder[0] + 0.4, shoulder[1] + 0.4],
    ],
    old,
    { z: 8.6, h: 1, rim: 0.9, skin: rough },
  );
  r.tube([[withers[0], withers[1] + 1.8], [shoulder[0] + 1, shoulder[1]]], 0.6, bone, { z: 9.8, k: 0.6, skin: rough });
  // Hip bone.
  r.tube([[croup[0] + 3.4, croup[1] + 1.4], [hip[0] + 0.6, hip[1] - 1.4], [hip[0] - 3.6, hip[1] - 0.4]], (t) => 1.3 - 0.5 * t, old, { z: 6.4, k: 1, skin: rough });

  // The skull in its own frame: long and low, all jaw.
  const [c, q] = [cos(tilt), sin(tilt)],
    big = 1.16;
  const on = (x, y) => [skull[0] + big * (x * c - y * q), skull[1] + big * (x * q + y * c)];
  const list = (points) => points.map(([x, y]) => on(x, y));
  const dome = (x, y, rx, ry, color, more = {}) => r.dome(...on(x, y), big * rx, big * ry, color, { ...more, turn: tilt + (more.turn ?? 0) });
  const pit = (x, y, rx, ry, depth, more = {}) => r.pit(...on(x, y), big * rx, big * ry, depth, { ...more, turn: tilt + (more.turn ?? 0) });
  const worn = (u, v) => {
    const n = cloud(4 * u + 3, 4 * v + 1),
      grime = smooth(0.4, 0.7, cloud(2.3 * u + 11, 2.3 * v + 4));
    return [0.9 * (n - 0.5), (0.5 + 0.75 * n) * (1 - 0.45 * grime)];
  };
  for (const [o, z, dim] of [
    [1.8, 1, 0.5],
    [0, 9, 1],
  ])
    r.tube(list([[-0.6 + o, -1.8], [-3.6 + o, -6.4], [-9 + o, -8.6], [-14 + o, -6.4], [-16 + o, -3.4]]), (u) => 1.9 * (1 - u) ** 0.8 + 0.14, along((u) => ramp([horn, [0.2, 0.14, 0.11], [0.42, 0.33, 0.22]], u).map((v) => v * dim)), {
      z,
      k: 0.4,
      shine: 0.25,
      skin: (w, v) => [0.4 * abs(sin(2.2 * w + 0.5 * v * v)), 0.4 + 0.8 * abs(sin(2.2 * w + 0.5 * v * v))],
    });
  // The jaw hangs from behind the cheek.
  const open = 0.1 + 0.66 * jaw;
  const low = ([x, y]) => {
    const [a, b] = [cos(open), sin(open)];
    return on(-2.2 + x * a - y * b, 1.4 + x * b + y * a);
  };
  r.tube([[-0.8, -1.4], [0.4, 1], [4, 2.4], [8.6, 2.2], [12, 1.4]].map(low), (u) => 1.55 - 0.5 * u, along((u) => ramp([old, bone, bone], u)), { z: 6, k: 0.5, skin: rough });
  for (const [x, l] of [[4.6, 1.5], [6, 1.9], [7.4, 1.5], [8.8, 1.7], [11.6, 3.2]])
    r.tube([low([x, 1.7]), low([x + 0.1, 1 - 0.5 * l]), low([x - 0.3, 0.9 - l])], (u) => 0.6 * (1 - u) + 0.1, [0.76, 0.64, 0.42], { z: 7.4, k: 0.1, shine: 0.7 });
  dome(-0.8, -1.4, 5, 3.4, bone, { z: 6, h: 5, skin: worn });
  dome(4.4, -0.9, 6, 2.7, bone, { z: 6.4, h: 4.4, k: 2, turn: 0.1, skin: worn });
  dome(9.6, 0.1, 3.6, 2.3, bone, { z: 7, h: 3.8, k: 1.6, turn: 0.14, skin: worn });
  // Crest, brow and cheek.
  r.tube(list([[-5.6, -2.4], [-1.6, -4.6], [2.6, -3.7]]), 0.62, bone, { z: 9, k: 0.8, skin: rough });
  pit(-1.7, -0.7, 2.1, 0.85, 5, { turn: 0.42, stain: 0.8 });
  pit(3.5, -1.2, 1.8, 1, 9, { turn: 0.42, stain: 1 });
  r.tube(list([[1, -2.7], [3.4, -3.1], [6, -1.6]]), 0.72, bone, { z: 11, k: 0.7, skin: rough });
  r.tube(list([[-4.4, 0.9], [-0.6, 1.5], [3.4, 1.1], [6, -0.2]]), (u) => 0.85 - 0.2 * u, bone, { z: 10.4, k: 0.4, skin: rough });
  pit(11.4, -0.8, 1.2, 0.72, 6, { turn: 0.6, stain: 1 });
  for (const p of [
    [[0.8, -4], [0.2, -3], [1.2, -2.2]],
    [[6.8, -2.2], [7.6, -1], [7.2, 0.4]],
    [[-3.8, -3], [-2.6, -2.6], [-2.2, -1.6]],
  ])
    r.tube(list(p), 0.16, [0.05, 0.03, 0.03], { z: 11.4, k: 0, round: 0.2, shine: 0 });
  // Teeth: broken ones behind, and the two sabres.
  for (const [x, l] of [[3.6, 1.2], [5, 1.8], [6.4, 1.1], [11.4, 1.5], [12.4, 1.2]])
    r.tube(list([[x, 1.3], [x + 0.1, 1.7 + 0.5 * l], [x - 0.2, 1.8 + l]]), (u) => 0.6 * (1 - u) + 0.1, [0.72, 0.6, 0.4], { z: 9.4, k: 0.2, shine: 0.7 });
  for (const [x, z, dim] of [
    [10.4, 5.5, 0.55],
    [9.2, 11, 1],
  ])
    r.tube(list([[x, 0.6], [x + 0.7, 3.6], [x + 0.2, 7], [x - 1.5, 9.8]]), (u) => 1.05 * (1 - u) ** 0.7 + 0.1, along((u) => ramp([[0.46, 0.34, 0.2], [0.82, 0.72, 0.5], [0.9, 0.82, 0.62]], u).map((v) => v * dim)), { z, k: 0.3, shine: 0.9 });
  return {
    r,
    // What burns: in the ribs, in the socket of the eye, in the throat.
    heart: [loin[0] + 3, loin[1] + 7.2],
    eye: on(3.6, -1.15),
    mouth: on(7.6, 3.4),
    tilt,
  };
}

// Fire out of the open jaws.
function breath(c, [x, y], tilt, jaw, time) {
  const a = tilt + 0.32;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 11; i++) {
    const s = (i - 5) * 0.07,
      l = jaw * (19 + 7 * sin(2.3 * i) + 3 * sin(5 * time + 1.9 * i)),
      b = a + s;
    const p = [0, 1, 2, 3, 4].map((k) => {
      const d = (l * k) / 4;
      return [x + d * cos(b), y + d * sin(b) - 0.014 * d * d + 0.8 * sin(1.9 * k + i + 4 * time)];
    });
    wedge(c, i % 2 ? 'rgba(220,52,8,.42)' : 'rgba(255,140,40,.4)', p, 2.3 * jaw);
  }
  c.restore();
}

// Seconds from the first domino that falls until the beast comes, and that the
// empty town stays when it has gone.
const enters = 1.7,
  stays = 1.3;

export class Prowl {
  constructor(game, beat) {
    this.game = game;
    this.den = game.den;
    this.from = beat;
    this.age = -1; // waits until the bar has been over all that lies
    this.quiet = false;
    this.shot = -1;
    this.left = 0;
    this.gone = 0;
    // Below 0 while a domino stands, then the seconds that it falls, 1.5 at rest,
    // and from 2 on the seconds since it was told a new color.
    this.nod = new Float32Array(fall.field).fill(-1);
    this.ring = Float32Array.from({ length: fall.field }, (_, i) =>
      hypot((i % COLS) - (COLS - 1) / 2, floor(i / COLS) - (ROWS - 1) / 2),
    );
  }
  over() {
    return this.quiet;
  }
  begin() {
    const { den, game } = this;
    den.ready();
    this.age = 0;
    den.last = null;
    den.aim.set(den.paint(null).data);
    // Its own painting, for as long as it is there.
    game.w.uniforms.artFront.value = den.map;
  }
  // The next picture, one at every step: the beast never stands still between two.
  picture() {
    const { den, age } = this;
    if (age < enters) return false;
    if (this.left > 1) this.left--;
    else if (this.shot < den.shots.length) {
      this.shot++;
      this.left = den.shots[this.shot]?.ticks ?? 0;
    } else return false;
    this.next = den.paint(den.shots[this.shot], age);
    return true;
  }
  // Which dominoes the new picture changes. What is left of the old one in their
  // neighbors is too little to see.
  compare() {
    const { next, nod } = this,
      { x0, y0, x1, y1, data } = next,
      { aim, shown } = this.den,
      row = 4 * (x1 - x0) * fine,
      fresh = new Uint32Array(data.buffer),
      held = new Uint32Array(aim.buffer);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * COLS + x,
          at = (y - y0) * fine * row + 4 * (x - x0) * fine;
        const from = 4 * (y * fine * wide + x * fine);
        let off = 0;
        for (let v = 0; v < fine; v++)
          for (let u = 0, o = from + 4 * v * wide, n = at + v * row; u < fine; u++, o += 4, n += 4)
            // Most of the town is as it was: four bytes at a look.
            if (fresh[n >> 2] !== held[o >> 2])
              off += abs(data[n] - aim[o]) + abs(data[n + 1] - aim[o + 1]) + abs(data[n + 2] - aim[o + 2]);
        if (off < 170) continue;
        for (let v = 0; v < fine; v++) {
          const o = from + 4 * v * wide;
          aim.set(data.subarray(at + v * row, at + v * row + 4 * fine), o);
          if (nod[i] < 0.3) shown.set(aim.subarray(o, o + 4 * fine), o);
        }
        if (nod[i] >= 0.3) nod[i] = 2;
      }
  }
  step(dt, beat) {
    const { game, den, nod, ring } = this,
      { angle, struck } = game;
    if (this.age < 0) {
      game.wave(beat);
      if (!game.stood) game.raise(game.plan.side[0], 2);
      if (!game.stood || game.lifting) return;
      this.begin();
    }
    this.age += dt;
    const t = this.age;
    if (this.shot === den.shots.length) this.gone += dt;
    if (this.gone > stays) {
      // It lies until the bar has been over it.
      if (!this.closing) {
        this.closing = true;
        game.stood = false;
      }
      struck.fill(0);
      if (!game.stood) game.raise(-1, 2.2);
      if (game.stood) {
        angle.fill(0);
        this.quiet = true;
      }
      return;
    }
    if (this.picture()) this.compare();
    const face = game.front.image.data,
      { shown, aim } = den;
    let dirty = false,
      fell = false;
    for (let i = 0; i < fall.field; i++) {
      struck[i] *= 0.8;
      if (t * 64 < ring[i]) continue;
      const x = i % COLS,
        y = floor(i / COLS),
        from = 4 * (y * fine * wide + x * fine);
      if (nod[i] < 0) {
        nod[i] = 0;
        struck[i] = 0.2;
        for (let v = 0; v < fine; v++) {
          const o = from + 4 * v * wide;
          shown.set(aim.subarray(o, o + 4 * fine), o);
        }
        this.tell(face, i, from);
        dirty = fell = true;
      }
      const k = (nod[i] += dt);
      if (k < 1) angle[i] = -flat * clamp(k / 0.26) ** 1.7;
      else if (k >= 2 && k < 2.2) {
        // A quick nod, and the new color at once: mixed with the old one, even
        // for a single frame, the beast would have two outlines.
        angle[i] = -flat * (1 - 0.1 * sin(PI * clamp((k - 2) / 0.12)));
        if (k - dt < 2) {
          for (let v = 0; v < fine; v++) {
            const o = from + 4 * v * wide;
            shown.set(aim.subarray(o, o + 4 * fine), o);
          }
          this.tell(face, i, from);
          dirty = fell = true;
        }
      } else {
        angle[i] = -flat;
        if (k >= 1) nod[i] = 1.5;
      }
    }
    if (dirty) den.map.needsUpdate = true;
    if (fell) game.front.needsUpdate = true;
  }
  // The one color of a domino, for its edges and for the mirror.
  tell(face, i, from) {
    const { shown } = this.den,
      o = from + 4 * (2 * wide + 2);
    for (let j = 0; j < 3; j++) face[4 * i + j] = (shown[o + j] + shown[o + 4 + j] + shown[from + j]) / 3;
    face[4 * i + 3] = 255;
  }
}
