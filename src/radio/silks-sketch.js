// The same ribbon in flat strokes: short pieces of it, the far ones first.
import * as T from 'three';
import { gradual, finish, spend } from '../gradual.js';
import { clamp, mix, smooth } from '../random.js';
import { loom } from './encounters.js';
import { figures, moves, orders } from './silks-cast.js';
import { ring } from './silks-face.js';
import { placed } from './silks-head.js';
import { scenes } from './silks-set.js';
import { apart, flight, leads, leave, reach } from './silks-path.js';
import { dark } from './silks-solid.js';

const { ceil, floor, max, min } = Math;
const stride = 4,
  long = 14.5,
  key = new T.Vector3(-0.5, 0.75, 0.6).normalize();
const bytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const ink = (c, k = 1, d = c) => `rgb(${c.map((x, i) => mix(d[i], x, k) | 0).join()})`;
const split = (hex) => [16, 8, 0].map((i) => (hex >> i) & 255);
// The scenery of a figure, each thing in a few rings or bands. It rises as we come.
function backcloth({ c, w, h, shore, dyes, rect, gradient, unit, clock }, set, there) {
  const [high, low, light] = set.airs.map(split),
    [hills, clouds, curtains, rays] = set.props.map((x) => x * there),
    [, , side, up, large] = set.view.map((x, i) => mix(i === 4 ? 1 : 0, x, there)),
    x0 = side * unit,
    y0 = shore - (3.9 + up) * unit,
    r = 4.6 * unit * large;
  const disc = (x, y, size, tint) => {
    c.fillStyle = tint;
    c.beginPath();
    c.arc(x, y, size, 0, 7);
    c.fill();
  };
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, shore, ink(high), ink(low)));
  if (rays > 0) {
    c.fillStyle = `rgba(${light.join()},${0.25 * rays})`;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + 0.02 * clock;
      c.beginPath();
      c.moveTo(x0, y0);
      c.arc(x0, y0, 2 * w, a, a + 0.19);
      c.fill();
    }
  }
  for (let i = 0; i < 6; i++) disc(x0, y0, r * (1 - i / 6), ink(light, i % 2 ? 0.8 : 0.86, high));
  if (set.moon) disc(x0 + 1.6 * unit, y0 - 0.8 * unit, 0.93 * r, ink(low, 0.6, high));
  const layer = (top, tint, size) => {
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(-1.4 * w, shore);
      for (let i = 0; i <= 60; i++) {
        const x = (i / 60 - 0.5) * 2.8 * w;
        c.lineTo(x, Math.min(shore, shore - (top(x / unit) - 0.42 * k) * unit * size));
      }
      c.lineTo(1.4 * w, shore);
      c.fillStyle = ink(tint, k % 2 ? 0.55 : 0.7, low);
      c.fill();
    }
  };
  if (hills > 0)
    for (let j = 0; j < 3; j++)
      layer((x) => 4.4 - 1.3 * j + 0.8 * Math.sin((0.25 + 0.08 * j) * x + 2.4 * j), dyes[j], hills);
  if (clouds > 0)
    for (let i = -8; i <= 8; i++)
      for (let k = 0; k < 4; k++)
        disc(
          1.9 * i * unit,
          shore - (0.7 + 0.9 * (i % 2 ? 1 : 0)) * unit * clouds,
          (1.8 - 0.42 * k) * unit,
          ink(light, k % 2 ? 0.4 : 0.52, low),
        );
  for (const [x, y, size, tone] of there > 0.3 ? set.blooms : []) {
    const at = [x * unit * 0.95, shore - y * unit * there];
    c.beginPath();
    c.moveTo(...at);
    c.lineTo(at[0], set.hang ? -1.4 * h : shore);
    c.strokeStyle = ink(set.hang ? [200, 150, 90] : dyes[0], 0.7, high);
    c.lineWidth = set.hang ? 1 : 0.16 * unit;
    c.stroke();
    for (let k = 0; k < 5; k++)
      disc(...at, size * unit * there * (1 - k / 5), ink(dyes[floor(3 * tone + k) % 3], 0.8, low));
  }
  if (curtains > 0)
    for (const side of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const x = side * (0.62 * w + 0.13 * w * k + (1 - curtains) * w);
        c.beginPath();
        c.moveTo(x - side * 0.14 * w, -1.4 * h);
        c.quadraticCurveTo(x + side * 0.2 * w, shore - 2 * unit, x, shore);
        c.lineTo(side * 2 * w, shore);
        c.lineTo(side * 2 * w, -1.4 * h);
        c.fillStyle = ink(dyes[1], k % 2 ? 0.45 : 0.62, high);
        c.fill();
      }
}

const gap = ({ p, q }) => p.distanceToSquared(q);
export function silks({ c, clock, w, h, colors, design, punch, lightLevel, cache, rect, gradient, spot }) {
  const show = (cache.silks ??= { order: orders[loom(design).fold], cast: {}, dyes: colors.map(bytes) });
  const { order, cast, dyes } = show,
    turn = floor(clock / long),
    age = clock - turn * long,
    names = [turn + order.length - 1, turn, turn + 1].map((i) => order[i % order.length]);
  // The next figure is made while this one stands.
  const make = (name) => (cast[name] ??= finish(figures[name]()));
  if (!cast[names[2]]) {
    show.work ??= gradual(function* () {
      cast[names[2]] = yield* figures[names[2]]();
    }).steps();
    if (spend(show.work, 4)) show.work = null;
  }
  const now = make(names[1]),
    last = turn ? make(names[0]) : null;
  if (show.turn !== turn) Object.assign(show, { turn, lead: flight(last, now) });

  const there = smooth(0.8, 4.2, age),
    past = scenes[names[1]].view[0],
    x0 = mix(turn ? scenes[names[0]].view[0] - apart : -2, past, there),
    y0 = mix(2.4, now.high, there),
    unit = (now.close ? 128 : 122) * (names[1] === 'butterfly' ? 0.92 : 1),
    ground = 0.12 * h + unit * y0;
  const shore = ground - 0.75 * unit;
  backcloth({ c, w, h, shore, dyes, rect, gradient, unit: 0.45 * unit, clock }, scenes[names[1]], there);
  rect(-1.4 * w, shore, 2.8 * w, 2 * h, gradient(0, shore, 0, h, '#6c3a66', '#150f30'));
  spot(0, ground, 320, colors[1] + '30');

  const parts = [],
    v = new T.Vector3();
  const stretch = (figure, name, lead, from, till, place, t) => {
    const { path } = figure,
      { pose, joints } = moves(name, figure, t, { beat: punch[0] });
    const flat = (i) => {
      const one = i < leads ? lead : path,
        k = i < leads ? i : i - leads;
      const [, joint, wound, held] = one.kind[k],
        near = i < leads ? smooth(0.72, 0.98, i / leads) : 1;
      const [p, q] = [1, -1].map((side) => {
        v.set(...one.at[k].map((x, j) => x + side * one.wide[k][j]));
        const o = v.clone();
        if (held) o.lerp(v.clone().applyMatrix4(joints[joint]), held);
        return o.lerp(o.clone().applyMatrix4(pose), near);
      });
      const s = [p, q].map((o) => {
        const size = unit / (1 - 0.07 * o.z);
        return [size * (o.x + place - x0), ground - size * max(0.01, o.y) + 14 * o.z];
      });
      return { p, q, s, wound, dye: one.dye[k] };
    };
    let a = null;
    // Coils need few corners. Petals and feathers need more.
    for (
      let i = ceil(from), end = floor(till);
      i <= end;
      i = i < end ? min(end, i + (a.wound ? stride : 2)) : end + 1
    ) {
      const b = flat(i);
      // Where it only crosses inside it is a thread.
      if (a && gap(b) > 3e-4) parts.push([a.p.z + a.q.z + b.p.z + b.q.z, a, b]);
      a = b;
    }
  };
  const size = leads + now.path.size,
    [lo, hi] = reach(age, now.path.size);
  stretch(now, names[1], show.lead, lo, min(size - 1, hi), 0, max(0, age - 7.2));
  if (last) {
    const from = leave(age, last.path.size);
    stretch(
      last,
      names[0],
      show.lead,
      max(leads, from),
      leads + last.path.size - 1,
      -apart,
      long - 7.2 + age,
    );
  }
  parts.sort((x, y) => x[0] - y[0]);
  const along = new T.Vector3(),
    across = new T.Vector3();
  c.lineWidth = 1;
  c.lineJoin = 'round';
  for (const [, a, b] of parts) {
    along.subVectors(b.p, a.p).add(b.q).sub(a.q);
    across.subVectors(a.p, a.q);
    v.crossVectors(along, across).normalize();
    const inside = v.z < 0;
    const shut = a.dye[1] >= 2;
    if (inside && shut) continue;
    if (inside) v.negate();
    // What closes is smooth, so its facets are hardly told apart.
    const lit = mix(0.3 + 0.8 * clamp(0.5 + 0.5 * v.dot(key)) ** 2, 0.86, shut ? 0.6 : 0),
      tone = min(2, 2 * a.dye[0]),
      n = min(1, floor(tone)),
      hair = a.dye[0] === dark;
    const silk = dyes[n].map((x, i) => {
      const plain = hair
        ? [92, 40, 48][i]
        : mix(mix(x, dyes[n + 1][i], tone - n), [236, 218, 206][i], a.dye[1] % 2);
      return inside && a.wound ? [230, 120, 50][i] * (0.45 + 0.4 * lightLevel[0]) : min(255, plain * lit);
    });
    c.fillStyle = c.strokeStyle = `rgb(${silk.map((x) => x | 0).join()})`;
    c.beginPath();
    c.moveTo(...a.s[0]);
    c.lineTo(...b.s[0]);
    c.lineTo(...b.s[1]);
    c.lineTo(...a.s[1]);
    c.closePath();
    c.fill();
    c.stroke();
    // The hem.
    if (shut) continue;
    c.strokeStyle = `rgba(255,214,140,${a.wound ? 0.3 : 0.75})`;
    c.beginPath();
    c.moveTo(...a.s[1]);
    c.lineTo(...b.s[1]);
    c.stroke();
  }
  if (now.close && hi > 0.62 * size)
    features({
      c,
      unit,
      ground,
      x0,
      stand: placed(now.face),
      pose: moves('woman', now, max(0, age - 7.2)).pose,
    });
}

const onSkin = (y, a) => ring((y + 1.5 + 0.07 * Math.sin(a)) / 2.7, a).p;
// Lashes, brows and lips on the outside of the peel.
function features({ c, unit, ground, x0, stand, pose }) {
  const v = new T.Vector3();
  const line = (points, ink, wide, fill) => {
    c.beginPath();
    for (const [x, y] of points) {
      let a = Math.PI / 2;
      for (let i = 0; i < 5; i++) a -= (x - onSkin(y, a)[0]) / 0.9;
      v.set(...stand(onSkin(y, a))).applyMatrix4(pose);
      const size = unit / (1 - 0.07 * v.z);
      c.lineTo(size * (v.x - x0), ground - size * v.y + 14 * v.z);
    }
    c.lineWidth = wide;
    c.strokeStyle = c.fillStyle = ink;
    if (fill) c.fill();
    else c.stroke();
  };
  const arc = (from, till, high) =>
    Array.from({ length: 11 }, (_, i) => {
      const x = mix(from, till, i / 10);
      return [x, high(x)];
    });
  for (const side of [1, -1]) {
    line(
      arc(0.12 * side, 0.41 * side, (x) => 0.105 + 2.4 * (x - 0.265 * side) ** 2),
      '#2a1626',
      2.4,
    );
    line(
      arc(0.11 * side, 0.45 * side, (x) => 0.385 + 0.05 * Math.sin(6 * (Math.abs(x) - 0.1))),
      '#7a5a64',
      2,
    );
  }
  const seam = -0.342;
  line(
    [
      ...arc(
        -0.22,
        0.22,
        (x) => seam + 0.075 * (1 - (x / 0.225) ** 2) - 0.018 * Math.exp(-((x / 0.03) ** 2)),
      ),
      ...arc(0.22, -0.22, (x) => seam - 0.095 * (1 - (x / 0.225) ** 2)),
    ],
    '#b03a4c',
    1,
    true,
  );
  line(
    arc(-0.21, 0.21, () => seam),
    '#5e1a2c',
    1.2,
  );
}
