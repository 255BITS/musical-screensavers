// Build the miniature from reusable parts. A batch makes a single instanced
// draw for each mesh shape, independent of the number of decorations.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { finish } from './gradual.js';
import { random } from './random.js';
import { lamp } from './lighting.js';

export const PI = Math.PI,
  RIGHT = PI / 2;
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const metal = (color, gloss = 1) => ({ color, type: 1, amount: gloss });
export const wood = (color) => ({ color, type: 2 });
export const snow = { color: 0xe1edff, type: 3 };
export const knit = (color, style = 1) => ({ color, type: 4, amount: style });
export const stone = (color) => ({ color, type: 5 });
export const velvet = (color) => ({ color, type: 6 });
export const lit = (color, power = 2, pulse = 0, type = lamp.steady) => ({
  color,
  type,
  amount: power,
  pulse,
});
export const gold = metal(0xffb441),
  brass = metal(0xd98932, 0.76),
  iron = metal(0x293145, 0.68);
export const white = 0xffefcb,
  ruby = 0xc81628,
  pine = 0x126046;
export const CANDLE = 0xffab46,
  ICE = 0x91cbff,
  GOLD = 0xffc05a;
const up = vec(0, 1, 0);
const transform = new T.Matrix4(),
  orient = new T.Quaternion(),
  euler = new T.Euler();
const pos = vec(),
  size = vec(),
  color = new T.Color();
const shapes = new Map();

function geometry(key, create) {
  let g = shapes.get(key);
  if (!g) {
    g = create();
    shapes.set(key, g);
  }
  return g;
}
export function clearShapes() {
  shapes.clear();
}
export function surface(vertices, indices, uvs) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  if (uvs) g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
function orientation(rotation) {
  if (rotation?.isQuaternion) return rotation;
  if (!rotation) return orient.identity();
  return orient.setFromEuler(euler.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0, 'YXZ'));
}
export class Parts {
  constructor(world, seed = 1) {
    this.world = world;
    this.random = random(seed);
    this.frame = new T.Matrix4();
    this.packs = new Map();
    this.lamps = [];
  }
  at(x, y, z, rotation, fn, scale = 1) {
    const prev = this.frame;
    this.frame = new T.Matrix4()
      .compose(pos.set(x, y, z), orientation(rotation), size.setScalar(scale))
      .premultiply(prev);
    fn(this);
    this.frame = prev;
  }
  part(geo, paint, x, y, z, w = 1, h = 1, d = 1, rotation) {
    const m = transform
      .compose(pos.set(x, y, z), orientation(rotation), size.set(w, h, d))
      .premultiply(this.frame);
    let pack = this.packs.get(geo);
    if (!pack) {
      pack = { matrices: [], colors: [], style: [] };
      this.packs.set(geo, pack);
    }
    m.toArray(pack.matrices, pack.matrices.length);
    color.set(paint.color ?? paint).toArray(pack.colors, pack.colors.length);
    pack.style.push(paint.type || 0, paint.amount ?? 1, paint.pulse || 0);
  }
  box(p, x, y, z, w, h, d, r) {
    this.part(
      geometry('box', () => new T.BoxGeometry()),
      p,
      x,
      y,
      z,
      w,
      h,
      d,
      r
    );
  }
  soft(p, x, y, z, w, h, d, r, round = 0.13) {
    // Quantized profiles keep a thin rail's bevel as narrow as its width.
    const min = Math.min(w, h, d);
    const profile = [w, h, d].map((v) => Math.min(16, 2 ** Math.round(Math.log2(v / min))));
    const key = 'soft/' + profile.join('/') + '/' + round;
    const geo = geometry(key, () => {
      const [a, b, c] = profile;
      return new RoundedBoxGeometry(a, b, c, 1, round).scale(1 / a, 1 / b, 1 / c);
    });
    this.part(geo, p, x, y, z, w, h, d, r);
  }
  ball(p, x, y, z, w, h = w, d = w, r, detail = 12) {
    const geo = geometry(
      'ball' + detail,
      () => new T.SphereGeometry(1, detail, Math.max(5, Math.round(detail * 0.65)))
    );
    this.part(geo, p, x, y, z, w, h, d, r);
  }
  pebble(p, x, y, z, w, h = w, d = w, r) {
    this.part(
      geometry('pebble', () => new T.IcosahedronGeometry(1, 0)),
      p,
      x,
      y,
      z,
      w,
      h,
      d,
      r
    );
  }
  cyl(p, x, y, z, radius, height, rotation, sides = 16, top = 1) {
    const key = 'cyl/' + sides + '/' + top;
    this.part(
      geometry(key, () => new T.CylinderGeometry(top, 1, 1, sides)),
      p,
      x,
      y,
      z,
      radius,
      height,
      radius,
      rotation
    );
  }
  ring(p, x, y, z, radius, width, rotation, detail = 32) {
    // Small cross section around a local XY ring. Default normal faces +Z.
    const ratio = Math.max(0.008, Math.round((width / radius) * 1000) / 1000);
    const key = 'ring/' + detail + '/' + ratio;
    this.part(
      geometry(key, () => new T.TorusGeometry(1, ratio, 8, detail)),
      p,
      x,
      y,
      z,
      radius,
      radius,
      radius,
      rotation
    );
  }
  rod(p, a, b, width, sides = 8, top = 1) {
    const axis = vec(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const h = axis.length();
    if (h < 0.00001) return;
    const r = new T.Quaternion().setFromUnitVectors(up, axis.multiplyScalar(1 / h));
    this.cyl(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, width, h, r, sides, top);
  }
  curve(p, points, radius, closed = false, segments = 24, sides = 6) {
    const spline = new T.CatmullRomCurve3(
      points.map((v) => vec(...v)),
      closed
    );
    const geo = new T.TubeGeometry(spline, segments, radius, sides, closed);
    this.part(geo, p, 0, 0, 0);
    return spline;
  }
  lathe(p, x, y, z, profile, n = 32, rotation) {
    const key = 'lathe/' + n + '/' + profile.flat().join('/');
    const geo = geometry(
      key,
      () =>
        new T.LatheGeometry(
          profile.map(([u, v]) => new T.Vector2(u, v)),
          n
        )
    );
    this.part(geo, p, x, y, z, 1, 1, 1, rotation);
  }
  polygon(p, points, z, thickness, bevel = 0) {
    const key = 'extrude/' + thickness + '/' + bevel + '/' + points.flat().join('/');
    const geo = geometry(key, () => {
      const path = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
      return new T.ExtrudeGeometry(path, {
        depth: thickness,
        bevelEnabled: bevel > 0,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 2,
        steps: 1,
      });
    });
    this.part(geo, p, 0, 0, z - thickness * 0.5);
  }
  glow(x, y, z, radius, tint = CANDLE, power = 1, phase = 0, star = 0) {
    pos.set(x, y, z).applyMatrix4(this.frame);
    // Pass a lit material for a halo with the same tint, phase and musical role.
    color.set(tint.color ?? tint).multiplyScalar(power);
    this.lamps.push(
      pos.x,
      pos.y,
      pos.z,
      color.r,
      color.g,
      color.b,
      radius * this.frame.getMaxScaleOnAxis(),
      tint.pulse ?? phase,
      star,
      tint.type ?? lamp.steady
    );
  }
  lamp(x, y, z, r, tint = CANDLE, energy = 5, halo = 8, phase = 0, star = 0, type = lamp.steady) {
    const paint = lit(tint, energy, phase, type);
    this.ball(paint, x, y, z, r, r, r, null, 8);
    if (halo) this.glow(x, y, z, r * halo, paint, energy * 0.18, phase, star);
  }
  bake(parent) {
    return finish(this.baking(parent));
  }
  *baking(parent = this.world.scene) {
    const root = new T.Group();
    for (const [shape, pack] of this.packs) {
      const count = pack.matrices.length / 16;
      // Share vertex data but keep per-batch attributes independent.
      const g = new T.BufferGeometry();
      g.index = shape.index;
      for (const [name, attr] of Object.entries(shape.attributes)) g.setAttribute(name, attr);
      g.setAttribute('finish', new T.InstancedBufferAttribute(new Float32Array(pack.style), 3));
      const mesh = new T.InstancedMesh(g, this.world.material, count);
      mesh.instanceMatrix.array.set(pack.matrices);
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(pack.colors), 3);
      mesh.computeBoundingSphere();
      root.add(mesh);
      yield;
    }
    if (this.lamps.length) root.add(this.world.glowMesh(this.lamps));
    parent.add(root);
    this.packs.clear();
    this.lamps.length = 0;
    return root;
  }
}

export function star(b, x, y, z, r, p = gold, litStar = true) {
  b.at(
    x,
    y,
    z,
    null,
    () => {
      const path = Array.from({ length: 10 }, (_, j) => {
        const a = (j * PI) / 5,
          l = j % 2 ? 0.45 : 0.99;
        return [Math.sin(a) * l, Math.cos(a) * l];
      });
      b.polygon(p, path, 0, 0.22, 0.04);
      if (!litStar) return;
      b.polygon(
        lit(0xffd372, 3.8),
        path.map(([x, y]) => [x * 0.83, y * 0.83]),
        0.175,
        0.035,
        0.016
      );
      b.glow(0, 0, 0.25, 3.2, GOLD, 1.25, 5.3, 0.86);
    },
    r
  );
}
export function bow(b, x, y, z, s, tint = ruby, angle = 0) {
  b.at(
    x,
    y,
    z,
    [0, 0, angle],
    () => {
      for (const side of [-1, 1]) {
        const u = side;
        b.ball(velvet(tint), 0.43 * u, 0.125, 0, 0.446, 0.282, 0.198, [0, -0.25 * u, 0.31 * u]);
        b.ball(0x661021, 0.535 * u, 0.117, 0.125, 0.24, 0.141, 0.09, [0, -0.19 * u, 0.31 * u]);
        b.ball(velvet(tint), 0.4 * u, 0.075, 0.146, 0.305, 0.125, 0.08, [0, -0.25 * u, 0.24 * u]);
        b.polygon(
          velvet(tint),
          [
            [0, 0.012],
            [u * 0.255, 0.01],
            [u * 0.587, -0.8],
            [u * 0.364, -0.626],
            [u * 0.214, -0.9],
          ],
          0.01,
          0.072,
          0.015
        );
      }
      b.soft(velvet(tint), 0, 0, 0.142, 0.378, 0.39, 0.35, null, 0.31);
    },
    s
  );
}
export function parcel(b, x, y, z, w, h, d, p, t, yaw = 0) {
  b.at(x, y, z, [0, yaw, 0], () => {
    const rw = Math.min(w, d) * 0.15;
    b.soft(p, 0, h * 0.48, 0, w, h * 0.96, d, null, 0.038);
    b.soft(p, 0, h * 0.9, 0, w * 1.045, h * 0.21, d * 1.045, null, 0.095);
    b.box(t, 0, h * 0.51, 0, rw, h * 1.025, d * 1.06);
    b.box(t, 0, h * 0.51, 0, w * 1.065, h * 1.03, rw);
    for (const side of [-1, 1])
      b.ring(t, side * rw * 0.59, h + rw * 0.49, 0, rw * 0.58, rw * 0.145, [0.1, side * 0.2, 0], 16);
    b.ball(t, 0, h + rw * 0.24, 0, rw * 0.375);
  });
}
