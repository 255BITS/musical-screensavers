import * as T from 'three';
import { mix, smooth } from '../../random.js';
import { noCull, shader, uniform } from '../../world.js';
import { grit } from '../nave.js';
import { Glass, unpackGlass } from '../nave-glass.js';
import { band, BAY, bay, HOOP, lowAisle, Mold, rod } from '../nave-stone.js';
import { additive } from '../stage.js';
import * as G from './reliquary-church.js';

// The church of the nave at night, without its kaleidoscope: here it only passes by, slowly,
// behind and beside what floats in it. It has its own camera, in meters. The picture is a little
// smaller than the screen, which sets it out of focus behind the figure.
export const METER = 0.6; // of the figure's space
export const FLOOR = -2.2;
const BAYS = 11,
  FAR = 58,
  AHEAD = 13; // The figure floats so many meters into the church.
const { cos, floor, expm1, max, PI, sin } = Math;

// Haze, moon, flame, fire below the floor; a taste in glass; how far the floor has opened.
export const nights = [
  { airs: [0x141f52, 0x6f98ff, 0xff9440, 0xff3208], glass: [-0.6, -0.5, 1.6], open: 0 },
  { airs: [0x3a0c1e, 0xff5a4a, 0xff8a38, 0xff2408], glass: [1.8, -1.1, -0.4], open: 0.85 },
  { airs: [0x2c1254, 0xb27cff, 0xffa04a, 0xff1e1e], glass: [0.9, -1.4, 1.4], open: 0 },
  { airs: [0x073436, 0x58e8cc, 0xffb050, 0xff4a08], glass: [-0.9, 1.1, 0.7], open: 0 },
];

// A plain hoop of iron on chains, for one ring of candles.
function hoop() {
  const m = new Mold();
  band(m, HOOP, 0, 0.17, 0.05, 48);
  band(m, HOOP * 0.5, 0.75, 0.11, 0.04, 28);
  for (let i = 0; i < 6; i++) {
    const c = HOOP * cos((PI / 3) * i),
      s = HOOP * sin((PI / 3) * i);
    rod(m, [c, 0.1, s], [0.5 * c, 0.8, 0.5 * s], 0.018);
    rod(m, [0.5 * c, 0.84, 0.5 * s], [0, 1.9, 0], 0.024);
    rod(m, [c, 0.05, s], [0, 0.05, 0], 0.024);
  }
  rod(m, [0, 1.85, 0], [0, 12, 0], 0.055);
  rod(m, [0, -0.35, 0], [0, 0.4, 0], 0.05);
  return m.build();
}

export class Hall {
  static *build(w, net, rng, first) {
    const hall = new Hall();
    hall.scene = new T.Scene();
    hall.camera = new T.PerspectiveCamera(34, 1, 0.1, 200);
    const night = nights[first];
    hall.wish = night.glass;
    const glass = (hall.glass = new Glass(unpackGlass(net), rng, ([r, g, b], tile) => {
      // Every third pane answers in another color.
      const [x, y, z] = tile % 3 === 2 ? [hall.wish[2], hall.wish[0], hall.wish[1]] : hall.wish;
      const top = max(r, g, b);
      return (
        (3.6 * (x * r + y * g + z * b)) / (0.25 + r + g + b) +
        (1.5 * (top - Math.min(r, g, b))) / (0.05 + top) +
        1.2 * Math.min(top, 0.3)
      );
    }));
    yield;
    const four = (...v) => uniform(new T.Vector4(...v));
    const u = (hall.u = {
      ...w.uniforms,
      fold: four(0, 8, 0.2, 0),
      way: four(0, 0, FAR, 2 * FAR),
      bow: four(0, 0, night.open, 0.1),
      airs: uniform(Array.from({ length: 8 }, () => new T.Color())),
      roseTint: uniform([new T.Color(), new T.Color()]),
      grit: uniform(grit(rng)),
      glass: uniform(glass.atlas.texture),
      beat_: four(0, 0, 0, 0),
      bays: uniform(BAYS),
      bloomed: four(0, 0, 0, 0),
      shake: uniform(Array.from({ length: 4 }, () => new T.Vector4(-99, 0, 0, 0))),
      flight: four(0, 0, 0, 0),
      hoist: four(0, 0, 0, 0),
      gust: four(99, 0, 99, 0),
      tone_: uniform(new T.Color(1, 1, 1)),
      wheel: four(0, 0, 0, 1),
      oculus: uniform(new T.Vector2()),
      trekked: uniform(0),
    });
    yield;
    const both = { side: T.DoubleSide, forceSinglePass: true };
    const add = (geometry, vertex, fragment, order, more = both) => {
      const mesh = noCull(geometry, shader(u, vertex, fragment, more), order);
      hall.scene.add(mesh);
      return mesh;
    };
    const many = (base, n) => {
      const g = new T.InstancedBufferGeometry();
      g.index = base.index;
      for (const key in base.attributes) g.setAttribute(key, base.attributes[key]);
      g.instanceCount = n;
      return g;
    };
    const stone = yield* bay(0.7, lowAisle);
    stone.instanceCount = 2 * BAYS;
    add(stone, G.bayVertex(0), G.bayFragment, 0);
    yield;
    const iron = hoop();
    iron.instanceCount = BAYS;
    add(iron, G.hoopVertex, G.hoopFragment, 1);
    yield;
    const candle = new T.CylinderGeometry(0.8, 1, 1, 7, 2).translate(0, 0.5, 0);
    add(many(candle, 40 * BAYS), G.waxVertex, G.waxFragment, 2);
    add(many(new T.BoxGeometry(1, 1, 1), G.COLUMNS * 5 * BAYS), G.slabVertex, G.slabFragment, 3);
    hall.lava = add(new T.PlaneGeometry(1, 1, 8, 60), G.lavaVertex, G.lavaFragment, 3.5);
    add(many(new T.PlaneGeometry(2, 2), 1), G.wallVertex, G.wallFragment, 4);
    yield;
    const quad = new T.PlaneGeometry(2, 2);
    add(quad, G.haloVertex, G.haloFragment, 6, { ...additive, depthTest: false });
    add(many(new T.PlaneGeometry(1, 1, 2, 12), 3 * BAYS), G.shaftVertex, G.shaftFragment, 7, {
      ...both,
      ...additive,
    });
    add(many(quad, 40 * BAYS), G.flameVertex, G.flameFragment, 8, { ...both, ...additive });
    hall.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
    hall.trek = BAY * floor(200 * rng()) + BAY * rng();
    hall.colors = Array.from({ length: 4 }, (_, i) => new T.Color(night.airs[i]));
    hall.open = night.open;
    hall.swell = hall.was = 0;
    hall.last = hall.trek;
    hall.painted = 0;
    hall.goal = new T.Color();
    hall.shine = 1;
    return hall;
  }
  // The storm of grains that just began: how hard, the sign for the way it whirls.
  blow(hard) {
    const g = this.u.gust.value;
    g.set(0, hard, g.x, g.y);
  }
  // night: whose colors the church is turning to. pace: meters in a second.
  step(dt, night, pace, bass) {
    const now = nights[night];
    this.wish = now.glass;
    this.last = this.trek;
    this.held_ = (this.held_ ?? 0) + ((this.hush ? 1 : 0) - (this.held_ ?? 0)) * -expm1(-3 * dt);
    this.trek += pace * dt * (1 - this.held_);
    this.was = this.swell;
    this.swell += (bass - this.swell) * -expm1(-(bass > this.swell ? 5 : 1.4) * dt);
    this.colors.forEach((c, i) => c.lerp(this.goal.set(now.airs[i]), -expm1(-0.55 * dt)));
    // Nothing is written on a floor that is giving way, nor on one that slides past.
    this.open += ((this.hush ? 0 : now.open) - this.open) * -expm1((this.hush ? -2 : -0.35) * dt);
    this.glass.step(dt, 1.2);
    this.u.gust.value.x += dt;
    this.u.gust.value.z += dt;
  }
  // Which of the high windows shines on the figure, 0 between two of them, 1 in the middle of one.
  window(k) {
    const at = (mix(this.last, this.trek, k) - AHEAD - 1.5) / BAY;
    return 0.5 - 0.5 * Math.cos(2 * Math.PI * at);
  }
  read(k, view, void_) {
    const { u, camera, colors } = this,
      along = mix(this.last, this.trek, k) / BAY,
      swell = mix(this.was, this.swell, k);
    u.way.value.set((along - floor(along)) * BAY, floor(along) % 512, FAR, 2 * FAR);
    u.trekked.value = along * BAY;
    const open = smooth(0, 1, this.open);
    u.bow.value.set(0, 0, open, 0.08 + (0.75 + 0.3 * swell) * open);
    u.beat_.value.set(swell, 0, 0, 0);
    u.bloomed.value.y = swell;
    u.wheel.value.set(0.03 * u.swift.value, 0.05 * u.swift.value, swell, 0.8 + 0.35 * swell);
    // In the great void only a glimmer of the church is left.
    const shine = 1 - 0.93 * void_;
    colors.forEach((c, i) => {
      for (const o of [i, i + 4]) u.airs.value[o].copy(c).multiplyScalar([0.42, 0.6, 1.1, 0.95][i] * shine);
    });
    const tint = u.roseTint.value[0].setRGB(0, 0, 0);
    for (const { light } of this.glass.tiles) {
      const top = max(...light, 0.05);
      tint.r += (light[0] / top) ** 1.6;
      tint.g += (light[1] / top) ** 1.6;
      tint.b += (light[2] / top) ** 1.6;
    }
    tint.multiplyScalar(((0.6 + 0.3 * swell) / this.glass.tiles.length) * shine);
    u.roseTint.value[1].copy(tint);
    u.tone_.value.setScalar(shine);
    this.lava.visible = open > 0.002;
    // From above we would fly through the chandeliers, which hang 6.6 meters high at the least.
    const high = (view.position.y - FLOOR) / METER;
    camera.position.set(
      view.position.x / METER,
      high < 4.4 ? high : 5.4 - Math.exp(4.4 - high),
      view.position.z / METER - AHEAD,
    );
    camera.quaternion.copy(view.quaternion);
    camera.projectionMatrix.copy(view.projectionMatrix);
    camera.projectionMatrixInverse.copy(view.projectionMatrixInverse);
    camera.updateMatrixWorld();
  }
  paint(renderer) {
    const t = this.u.clock.value;
    this.glass.render(renderer, Math.min(0.2, max(0, t - this.painted)));
    this.painted = t;
  }
  draw(renderer, width, height) {
    const scale = this.sharp ? Math.min(1, 1080 / height) : Math.min(0.75, 810 / height),
      w = max(2, Math.round(width * scale)),
      h = max(2, Math.round(height * scale));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    renderer.setRenderTarget(this.rt);
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.u.grit.value.dispose();
    this.glass.dispose();
    this.rt.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
}
