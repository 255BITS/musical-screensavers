import * as T from 'three';
import { studio } from '../stage.js';
import { omens } from '../dream.js';
import { uniform, color, shader, noCull } from '../../world.js';
import { clamp, mix, shuffled, smooth } from '../../random.js';
import { Rig, hinge, openPages } from './popup-fold.js';
import { Scissors } from './popup-cut.js';
import { desk, players, drop } from './popup-desk.js';
import { Book, perform } from './popup-play.js';
import { castle } from './popup-castle.js';
import { sea, reef } from './popup-sea.js';
import { city, forest, dragon } from './popup-night.js';
import {
  paperVertex,
  paperFragment,
  shadowVertex,
  shadowFragment,
  screen,
  shadowMap,
} from './popup-paper.js';
import { gradual } from '../../gradual.js';

const { sin, cos, PI, floor, max } = Math;
// The little desk stands on the page at this scale, this far toward us.
const small = 0.2,
  forward = 0.55,
  above = 0.012;
const flat = PI / 2;

export const popup = gradual(function* (models, seed) {
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const w = studio(models, seed, 'popup', { bloom: 0.16, exposure: 1.02 });
  const u = w.uniforms,
    { rng } = w;
  const tones = [
    {
      desk: [0x14265a, 0x2b4c96],
      wall: [0x1b3a78, 0x2c56a0],
      cloth: [0x8e1f2e, 0xc8403c],
      drape: [0xb8433f, 0xe9785a],
    },
    {
      desk: [0x1a2058, 0x3a4494],
      wall: [0x233377, 0x3a4fa2],
      cloth: [0x14605f, 0x2f9a8a],
      drape: [0xc27a2c, 0xf0b850],
    },
    {
      desk: [0x10305c, 0x235a94],
      wall: [0x1a4478, 0x2b68a4],
      cloth: [0x5a2470, 0x9a4aa6],
      drape: [0xa83a62, 0xe07a94],
    },
  ];
  const tone = tones[floor(clamp(0.5 + 0.35 * w.design[3] + 0.5 * (rng() - 0.5), 0, 0.999) * tones.length)];
  w.palette([0xffb45e, 0xff7d5a, 0x7fa8ff], [0xffc070, 0xf0608a, 0x6fd0e8]);

  // What the puppets and the paper engines look at.
  const act = {
    time: 0,
    notch: 0,
    hit: 0,
    bass: 0,
    bands: u.lightBands.value,
    plucks: u.pluck.value,
    fox: { at: [2.7, 0, 1.8], stride: 0, pace: 0 },
    hare: { at: [2, 0, 2.1], stride: 0 },
    bird: { at: [-2.9, 0.3, 1.7], way: [1, 0, 0], bank: 0, beat: 0.4 },
    rise: 1,
    pupil: 1,
    look: 0,
    lid: 0,
    roar: 0,
    fire: 0,
    alarm: 0,
    moon: 0,
  };
  // Fold and cut everything once.
  const rig = new Rig(act),
    cut = new Scissors();
  const deskHinge = hinge(),
    spreads = {};
  desk(rig, cut, deskHinge, { rng, v: w.sample(0), tone });
  players(rig, cut);
  // The dragon comes first: he knows where the forest needs its pond.
  let pond;
  for (const [name, make] of Object.entries({ dragon, forest, castle, sea, reef, city })) {
    yield;
    const h = hinge();
    spreads[name] = { h, ...make(rig, cut, h, { rng, v: w.sample(1), pond }) };
    pond ??= spreads[name].pond;
  }
  const chapters = shuffled([['castle'], ['sea', 'reef'], ['city'], ['forest', 'dragon']], rng);
  const order = chapters.flat();
  yield;
  const geometry = cut.geometry();
  yield;
  const table = new Float32Array(rig.count * 2 * 16);
  const panels = new T.DataTexture(table, 4, rig.count * 2, T.RGBAFormat, T.FloatType);

  let sight = null;

  const lampAt = new T.Vector3(-4.3, 7.6, 4.7);
  const eye = new T.PerspectiveCamera(62, 1, 3, 20);
  eye.position.copy(lampAt);
  eye.lookAt(0, 0.4, -0.3);
  eye.updateMatrixWorld();
  const lampView = new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  const maps = [shadowMap(2048), shadowMap(2048)];
  Object.assign(u, {
    panels: uniform(panels),
    lampAt: uniform(lampAt),
    lampTint: uniform(color(0xffd9a0, 1.12)),
    moonTint: uniform(color(0x7fa2ff, 0.62)),
    lampView: uniform(lampView),
    stir: uniform(new T.Vector4()),
    leak: uniform(0),
  });
  // Two worlds: the one we are in, and the one on its page.
  const layers = [0, 1].map((n) => {
    const own = {
      ...u,
      row: uniform(n * rig.count),
      level: uniform(new T.Vector4(0, 0, 0, 1)),
      inOuter: uniform(new T.Vector4(0, 0, 0, 1)),
      burning: uniform(new T.Vector2(1, 0)),
      shadeA: uniform(maps[n].depthTexture),
      shadeB: uniform(maps[0].depthTexture),
      glowAt: uniform(Array.from({ length: 4 }, () => new T.Vector4())),
      glowTint: uniform(Array.from({ length: 4 }, () => new T.Vector3())),
    };
    const paper = shader(own, paperVertex, paperFragment);
    const dark = shader({ ...own, level: uniform(new T.Vector4(0, 0, 0, 1)) }, shadowVertex, shadowFragment, {
      side: T.DoubleSide,
    });
    // The small world also throws its shadow on the large page.
    const inside = shader({ ...own, level: uniform(new T.Vector4()) }, shadowVertex, shadowFragment, {
      side: T.DoubleSide,
    });
    const parts = {};
    for (const [name, [start, count]] of Object.entries(cut.ranges)) {
      const g = new T.BufferGeometry();
      for (const [key, value] of Object.entries(geometry.attributes)) g.setAttribute(key, value);
      g.setIndex(geometry.index);
      g.setDrawRange(start, count);
      parts[name] = {
        seen: noCull(g, paper, name === 'desk' ? 2 - n : -n),
        cast: noCull(g, dark),
        ...(n && { nested: noCull(g, inside) }),
      };
    }
    return { own, dark, inside, parts, shown: new Set() };
  });
  const picture = new T.Scene(),
    casts = [new T.Scene(), new T.Scene()];
  picture.background = color(0x070b22);
  layers.forEach((layer, n) => {
    for (const { seen, cast, nested } of Object.values(layer.parts)) {
      picture.add(seen);
      casts[n].add(cast);
      if (nested) casts[0].add(nested);
    }
  });
  w.offstage = [picture, ...casts];
  const target = screen(w);

  const omen = omens(w, { rest: 50, first: 27, rise: 1, hold: 9, fall: 2 });
  const book = new Book(order, rng, still);
  w.simulations.push((dt, air, t) =>
    book.step(dt, t, air, w.movement.pose, w.meter.response.emphasis, omen.value.z, w.foresight),
  );
  const glowColors = new Map();
  // right, left: angles of the two halves of this desk. visible: spreads and the
  // angles of their pages while the desk lies flat.
  const place = (layer, n, right, left, visible, flare = 0) => {
    const m = (left + right) / 2,
      k = (left - right) / PI;
    openPages(deskHinge, right, left);
    deskHinge.o[1] -= drop;
    // The little desk is glued to its page and must stay before it, not above it.
    const shift = n ? above / small / max(0.1, sin((k * PI) / 2)) : 0,
      [ux, uy] = deskHinge.u;
    const glue = (h) => {
      h.o[0] += shift * ux;
      h.o[1] += shift * uy - (n ? above / small : 0);
    };
    glue(deskHinge);
    rig.squash = clamp(k * 4, 0.02, 1);
    rig.solve('desk');
    layer.shown = new Set(['desk', 'players']);
    const lights = [];
    for (const [name, a, b] of visible) {
      const { h, glows } = spreads[name];
      openPages(h, m + (a - flat) * k, m + (b - flat) * k, drop / max(0.3, sin((k * PI) / 2)) - drop);
      glue(h);
      rig.squash = clamp(1.6 * h.half - 0.45, 0.012, 1);
      rig.solve(name);
      layer.shown.add(name);
      const open = smooth(0.5, 1.5, h.half);
      for (const g of glows) lights.push([rig.point(g.panel, g.x, g.y, g.lift), g, open]);
    }
    rig.squash = 1;
    act.rise = smooth(0.9, 1, k);
    rig.solve('players');
    rig.write(table, n * rig.count * 16);
    lights.sort((a, b) => b[2] - a[2]);
    for (let i = 0; i < 4; i++) {
      const at = layer.own.glowAt.value[i],
        ink = layer.own.glowTint.value[i];
      if (!lights[i] || lights[i][2] <= 0) {
        at.w = 0;
        continue;
      }
      const [p, g, open] = lights[i];
      at.set(...p, g.reach);
      if (!glowColors.has(g)) glowColors.set(g, color(g.tint));
      const c = glowColors.get(g),
        power = g.power(act) * open * (1 + flare);
      ink.set(c.r * power, c.g * power, c.b * power);
    }
    // Light forces its way out of the shut book. Its own lamps are dark by then.
    if (!n && book.strain > 0.001) {
      layer.own.glowAt.value[3].set(0, 0.75, 0.9, 1.7);
      layer.own.glowTint.value[3].set(1, 0.48, 0.12).multiplyScalar(2.2 * book.strain);
    }
  };
  // Through the hole in the forest something can be seen that lies below.
  const resting = (name, breath, left = PI) => [
    [name, breath, left],
    ...(name === 'forest' ? [['dragon', 0, breath]] : []),
  ];
  const seat = [0, small * drop + above, forward],
    pole = seat.map((v) => v / (1 - small));
  layers[1].own.inOuter.value.set(...seat, small);
  layers[1].inside.uniforms.level.value.set(...seat, small);

  w.updates.push((t, fraction) => {
    const { response } = w.movement;
    act.time = w.time;
    act.hit = mix(book.hitWas, book.hit, fraction);
    act.bass = clamp(response.mass[0] + 0.5 * response.punch[0], 0, 1.4);
    act.notch = book.beats - 1 + smooth(0, 0.24, t - book.beatAt);
    u.stir.value.set(act.hit, act.bass, 0, 0);
    u.leak.value = book.strain;
    const view = book.view(t),
      { angle, turning, closing, opening, inner } = view;
    // Each beat lifts the open page a little, and all that stands on it nods.
    const quiet = turning && inner === null ? 1 - smooth(0, 0.15, view.p) : smooth(0, 0.6, t - book.landed);
    const breath = 0.035 + (0.055 * act.hit + 0.02 * act.bass) * quiet;
    // The covers stand up from both sides. The animals stay on the flat page
    // below and watch.
    const up = turning ? 0 : book.angle;
    perform(act, book, view, t, breath);
    const visible = [];
    // Angles of the page that carries the little desk.
    let right = 0,
      left = PI;
    if (turning) {
      const lift = max(angle, breath);
      if (closing && angle < PI - 0.012) visible.push([closing, lift, PI]);
      if (opening) visible.push([opening, 0, lift]);
      if (closing) left = lift;
      else right = lift;
    } else if (closing) visible.push(...resting(closing, max(breath, up), PI - up));
    place(layers[0], 0, 0, PI, visible, book.flare(t));
    const face = visible.length === 1 || !turning ? spreads[closing]?.hero : null;
    sight = null;
    if (face) {
      const at = rig.point(face.panel, face.x, face.y);
      sight = { at, radius: face.r, turn: 0 };
    }
    const nested = inner !== null && left - right > 0.4;
    if (nested) place(layers[1], 1, right, left, resting(inner, breath));
    else layers[1].shown = new Set();
    for (const layer of layers)
      for (const [name, part] of Object.entries(layer.parts))
        for (const mesh of Object.values(part)) mesh.visible = layer.shown.has(name);
    panels.needsUpdate = true;

    // Going in, everything grows about the one point that stays where it is.
    const grown = small ** -view.zoom;
    layers[0].own.level.value.set(...pole.map((v) => v * (1 - grown)), grown);
    layers[1].own.level.value.set(...pole.map((v, i) => v * (1 - grown) + grown * seat[i]), grown * small);
    layers[1].own.burning.value.set(view.lamp, 0.9 * (1 - smooth(0.25, 0.9, view.zoom)));

    // Lean in while a world stands open, sit back when its page turns. Each is
    // looked at from another side. The journeys start and end at the middle.
    const v = w.movement.pose,
      calm = still ? 0.25 : 1;
    const seen = book.look(t);
    const a = calm * (0.07 * v[4] + 0.05 * sin(0.11 * w.time) + seen.side);
    const near = calm * seen.near;
    const r = 9.75 + 0.25 * v[6] - 1.35 * near,
      high = 4.75 + calm * (0.25 * v[5] + 0.25 * sin(0.083 * w.time + 1)) + (seen.high - 0.55) * near;
    const lift = 0.98 - 0.08 * near;
    w.view(
      [r * sin(a), high, r * cos(a)],
      [0.05 * v[7] - 0.6 * sin(a) * near, lift, -0.25],
      33.5 + 0.8 * v[7],
      1.5,
    );
    w.camera.near = 0.5;
    w.camera.updateProjectionMatrix();
    w.aperture = 5;
    w.focus = r;
  });
  // The round thing in the picture: a moon, an eye, a sun, a wheel.
  w.hero = () => sight;

  const lens = new T.Camera();
  w.prepass = (renderer, width, height) => {
    const saved = renderer.getRenderTarget();
    layers.forEach((layer, n) => {
      if (!layer.shown.size) return;
      renderer.setRenderTarget(maps[n]);
      renderer.clear();
      renderer.render(casts[n], lens);
    });
    target.setSize(width, height);
    renderer.setRenderTarget(target);
    renderer.render(picture, w.camera);
    renderer.setRenderTarget(saved);
  };
  w.dispose = () => {
    for (const map of [target, ...maps]) {
      map.depthTexture.dispose();
      map.dispose();
    }
    panels.dispose();
    geometry.dispose();
    for (const layer of layers) {
      for (const { seen } of Object.values(layer.parts)) seen.geometry.dispose();
      Object.values(layer.parts)[0].seen.material.dispose();
      layer.dark.dispose();
      layer.inside.dispose();
    }
  };
  return w;
});
