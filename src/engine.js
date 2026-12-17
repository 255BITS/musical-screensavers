import * as T from 'three';
import {
  Parts,
  iron,
  gold,
  white,
  brass,
  PI,
  RIGHT,
  CANDLE,
  metal,
  lit,
  wood,
  snow,
  parcel,
  star,
} from './craft.js';
import { lamp } from './lighting.js';
import { fir, wreath } from './greens.js';
import { TAU, clamp } from './random.js';
import { plume } from './plume.js';

const { sin, cos } = Math;
const enamel = metal(0xd01a23, 0.42),
  evergreen = metal(0x036454, 0.38),
  coal = 0x13162a;
const black = metal(0x232337, 0.56),
  steel = metal(0x8c8d95),
  lemon = lit(0xffae43, 2.28, -1);
const tires = metal(0x45404b, 0.72);

function wheels(w, parent, xs, radius, spacing = 0.455, detail = true) {
  const b = new Parts(w);
  for (const s of [-1, 1]) {
    b.cyl(coal, 0, 0, s * spacing, radius, 0.089, [RIGHT, 0, 0], 24);
    const z = s * (spacing + 0.052);
    b.ring(tires, 0, 0, z, radius * 0.919, 0.077 * radius, null, 24);
    b.ring(detail ? gold : brass, 0, 0, z, radius * 0.77, 0.038 * radius, null, 24);
    b.cyl(detail ? enamel : iron, 0, 0, z, radius * 0.238, 0.078, [RIGHT, 0, 0], 12);
    b.cyl(gold, 0, 0, z + s * 0.046, radius * 0.135, 0.036, [RIGHT, 0, 0], 10);
    const count = detail ? 12 : 7;
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count;
      b.box(
        detail ? enamel : brass,
        cos(a) * radius * 0.474,
        sin(a) * radius * 0.474,
        z,
        radius * 0.61,
        radius * 0.089,
        0.029,
        [0, 0, a]
      );
    }
  }
  // Every wheel in a set has the same radius and axle speed. Reuse all
  // of its meshes; turn the spokes around an actual axle at rail height.
  const wheel = b.bake(parent);
  const wheels = xs.map((x, i) => {
    const group = i === 0 ? wheel : wheel.clone();
    group.name = 'Axle';
    group.position.set(x, radius, 0);
    if (i !== 0) parent.add(group);
    return group;
  });
  return (distance) => {
    for (const group of wheels) group.rotation.z = -distance / radius;
  };
}

function locomotive(w, parent, detailed) {
  const b = new Parts(w);
  const long = [0, 0, -RIGHT];
  b.soft(black, -0.32, 0.58, 0, 4.42, 0.26, 1.04, null, 0.1);
  b.box(gold, -0.32, 0.713, 0, 4.38, 0.038, 1.074);
  b.box(enamel, -0.32, 0.491, 0, 4.48, 0.078, 1.1);
  // Hooped red boiler, a dark smokebox and a brass headlamp.
  b.cyl(enamel, 0.21, 1.137, 0, 0.502, 2.55, long, 36);
  b.cyl(black, 1.563, 1.137, 0, 0.503, 0.527, long, 36);
  for (const x of [-0.955, -0.406, 0.207, 0.778, 1.294, 1.81]) {
    b.cyl(brass, x, 1.137, 0, 0.519, 0.058, long, 32);
    b.cyl(gold, x + 0.028, 1.137, 0, 0.522, 0.012, long, 32);
  }
  b.cyl(black, 1.87, 1.137, 0, 0.435, 0.132, long, 28);
  b.ring(brass, 1.945, 1.137, 0, 0.34, 0.035, [0, RIGHT, 0]);
  b.at(1.95, 1.12, 0, [0, RIGHT, 0], () => wreath(b, 0, 0, 0, 0.37));
  b.cyl(black, 1.88, 1.64, 0, 0.167, 0.259, long, 20);
  b.cyl(gold, 2.015, 1.64, 0, 0.166, 0.05, long);
  b.cyl(lit(0xffdb93, 6.8), 2.045, 1.64, 0, 0.137, 0.035, long);
  b.glow(2.11, 1.64, 0.032, 1.42, 0xffc463, 2.51, -6, 1);
  // Flared stack with brass ferrules, two steam domes, chime whistle.
  b.lathe(
    black,
    1.307,
    1.58,
    0,
    [
      [0.29, 0],
      [0.29, 0.069],
      [0.178, 0.129],
      [0.158, 0.47],
      [0.258, 0.758],
      [0.26, 0.806],
      [0.206, 0.806],
      [0.206, 0.69],
    ],
    24
  );
  for (const [r, y] of [
    [0.21, 1.707],
    [0.184, 2.048],
    [0.268, 2.364],
  ])
    b.cyl(gold, 1.307, y, 0, r, 0.05);
  for (const [x, r] of [
    [0.464, 0.186],
    [-0.519, 0.23],
  ]) {
    b.cyl(brass, x, 1.739, 0, r, 0.31);
    b.ball(gold, x, 1.873, 0, r, r * 0.79, r);
    b.cyl(black, x, 1.642, 0, r * 1.138, 0.065);
  }
  b.cyl(gold, -0.191, 1.841, 0, 0.049, 0.382);
  b.cyl(gold, -0.191, 1.985, 0, 0.079, 0.096);
  // Wood-lined cab. Open on the step, windows on both sides.
  b.soft(evergreen, -1.71, 1.368, 0, 1.391, 1.357, 1.203, null, 0.053);
  b.box(gold, -1.705, 0.828, 0, 1.4, 0.103, 1.24);
  b.soft(enamel, -1.71, 2.111, 0, 1.676, 0.165, 1.448, null, 0.29);
  b.box(gold, -1.71, 2.026, 0, 1.675, 0.045, 1.458);
  b.soft(snow, -1.75, 2.208, 0, 1.621, 0.081, 1.405, null, 0.44);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = -2.017 + 0.615 * i;
      b.soft(gold, x, 1.617, 0.615 * s, 0.5, 0.622, 0.071, null, 0.25);
      b.soft(lemon, x, 1.617, 0.65 * s, 0.425, 0.54, 0.045, null, 0.25);
      b.box(0x4a1a1c, x, 1.706, 0.682 * s, 0.428, 0.037, 0.016);
      b.box(0x4a1a1c, x, 1.617, 0.682 * s, 0.026, 0.538, 0.015);
      b.glow(x, 1.59, 0.672 * s, 0.6, CANDLE, 0.51);
    }
    for (const x of [-2.351, -1.052]) b.cyl(brass, x, 1.379, 0.607 * s, 0.032, 1.25);
    b.rod(gold, [-1.12, 1.278, 0.52 * s], [1.71, 1.278, 0.52 * s], 0.028, 8);
    b.rod(iron, [-1.13, 0.905, 0.517 * s], [1.57, 0.905, 0.517 * s], 0.049, 8);
    b.box(black, 1.097, 0.558, 0.541 * s, 0.56, 0.31, 0.244);
    b.cyl(steel, 1.071, 0.531, 0.52 * s, 0.165, 0.57, long);
    b.box(enamel, -2.365, 0.331, 0.577 * s, 0.516, 0.068, 0.21);
    b.at(-1.71, 1.063, s * 0.63, [0, s === 1 ? 0 : PI, 0], () => star(b, 0, 0, 0, 0.171, gold, false));
    if (detailed) {
      for (let n = 0; n < 15; n++) {
        const x = -1.03 + n * 0.203;
        b.lamp(x, 0.788, 0.561 * s, 0.031, n % 3 ? 0xffc463 : 0xff4527, 3.55, 8, n * 0.85);
      }
      for (let n = 0; n < 8; n++) {
        b.lamp(-2.411 + n * 0.2, 2.074, 0.74 * s, 0.033, 0xffd673, 3.4, 8, n * 0.67);
      }
    }
  }
  // Curved red pilot, coupler and marker lamps.
  b.box(enamel, 1.94, 0.54, 0, 0.23, 0.22, 1.32);
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.117;
    b.rod(enamel, [1.99, 0.49, z], [2.336 - Math.abs(z) * 0.36, 0.091, z], 0.032, 6);
  }
  for (const s of [-1, 1]) {
    b.rod(enamel, [2.336, 0.091, 0], [2.12, 0.091, s * 0.594], 0.045);
    b.lamp(1.99, 0.733, s * 0.574, 0.064, 0xff4b23, 3, 7);
  }
  b.bake(parent);
  const axles = [-1.358, -0.533, 0.292],
    r = 0.398;
  const rotate = wheels(w, parent, axles, r);
  const pilot = wheels(w, parent, [0.93, 1.464], 0.235, 0.441, false);
  const crank = new Parts(w);
  for (const s of [-1, 1]) {
    crank.soft(steel, -0.533, 0.398, s * 0.591, 1.84, 0.087, 0.068);
    for (const x of axles) crank.cyl(brass, x, 0.398, 0.634 * s, 0.068, 0.061, [RIGHT, 0, 0], 12);
  }
  const rod = crank.bake(parent);
  const link = new Parts(w);
  for (const s of [-1, 1]) link.box(steel, 0.415, 0, 0.677 * s, 0.838, 0.052, 0.05);
  const piston = link.bake(parent);
  plume(w, parent, 1.307, 2.381, 0, { period: 3.81, count: 232, wind: 5.61, size: 1.2 });
  return (distance) => {
    rotate(distance);
    pilot(distance);
    const a = -distance / r,
      x = 0.216 * cos(a),
      y = 0.216 * sin(a);
    rod.position.set(x, y, 0);
    piston.position.set(0.292 + x, 0.398 + y, 0);
    piston.rotation.z = -Math.asin(y / 0.838);
  };
}

function cargo(w, parent) {
  // Build both loads once so a fresh train never rebuilds the meshes in motion.
  const parcels = new Parts(w, w.seed ^ 9338);
  const evergreens = new Parts(w, w.seed ^ 7201);
  const tilt = w.models.nets.express.sample(parcels.random, 0.22);
  for (let i = 0; i < 5; i++) {
    const col = [enamel, 0xf4b41a, 0x128e73, 0xc22e44, 0x284f7d][i];
    const x = (i - 2) * 0.65;
    const height = 0.72 + 0.18 * tilt[i];
    parcel(
      parcels,
      x,
      0,
      0.112 * tilt[7 - i],
      0.598,
      height,
      0.63,
      col,
      i % 2 ? enamel : gold,
      0.12 * tilt[5 - i]
    );
    if (i === 1 || i === 2)
      parcel(
        parcels,
        x + 0.067,
        height + 0.006,
        0,
        0.498,
        0.42,
        0.45,
        i === 1 ? 0xc62b25 : 0x12867a,
        i === 1 ? gold : white,
        0.16 * tilt[i]
      );
    parcel(evergreens, x, 0, 0.294 * Math.sign(tilt[i]), 0.495, 0.39, 0.391, col, gold, 0.27 * tilt[i]);
  }
  for (const side of [-1, 0, 1])
    fir(evergreens, side * 1.054, 0, 0, side === 0 ? 1.811 : 1.246, {
      broad: 0.29,
      festive: true,
      iced: true,
      detail: 1,
    });
  const loads = [parcels.bake(parent), evergreens.bake(parent)];
  loads[0].name = 'Parcels';
  loads[1].name = 'Firs';
  for (const load of loads) load.position.y = 1.337;
  return loads;
}

// A glazed roof over the observation car. The entire lantern can move
// between the three passenger cars while retaining its geometry.
function observation(w, parent) {
  const b = new Parts(w);
  b.box(evergreen, 0, 0.153, 0, 1.79, 0.337, 0.851);
  for (const side of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.342;
      b.box(brass, x, 0.166, side * 0.43, 0.325, 0.279, 0.031);
      const glass = lit(0xffb446, 1.33, 6 + i * 0.832, lamp.coach);
      b.box(glass, x, 0.167, side * 0.452, 0.269, 0.224, 0.021);
      b.box(wood(0x512728), x, 0.167, side * 0.47, 0.022, 0.231, 0.016);
      b.glow(x, 0.163, side * 0.484, 0.36, glass, 0.226);
    }
    b.box(brass, 0.904 * side, 0.171, 0, 0.028, 0.247, 0.668);
    b.box(lemon, 0.921 * side, 0.171, 0, 0.015, 0.194, 0.613);
  }
  b.soft(iron, 0, 0.357, 0, 1.99, 0.135, 1.019, null, 0.234);
  b.soft(snow, 0, 0.447, 0, 1.932, 0.084, 0.978, null, 0.366);
  const roof = b.bake(parent);
  roof.name = 'Observation lantern';
  roof.position.y = 2.151;
  return roof;
}

function coach(w, parent, index, body, kind) {
  const b = new Parts(w, index * 817 + 456);
  const l = kind === 'tender' ? 2.15 : 3.516;
  const half = l * 0.5;
  b.box(iron, 0, 0.484, 0, l + 0.19, 0.165, 1.144);
  b.box(brass, 0, 0.6, 0, l, 0.084, 1.17);
  b.box(black, 0, 0.394, 0, l + 0.578, 0.086, 0.161);
  if (kind === 'cabin') {
    b.soft(body, 0, 1.277, 0, l, 1.358, 1.172, null, 0.04);
    b.soft(iron, 0, 2.031, 0, l + 0.269, 0.202, 1.415, null, 0.32);
    b.soft(snow, 0, 2.135, 0, l + 0.196, 0.086, 1.318, null, 0.36);
    b.box(brass, 0, 1.952, 0, l + 0.216, 0.06, 1.41);
    for (const s of [-1, 1]) {
      b.box(gold, 0, 1.015, 0.597 * s, l, 0.038, 0.034);
      b.box(gold, 0, 0.741, 0.597 * s, l, 0.024, 0.033);
      for (let m = 0; m < 6; m++) {
        const x = (m - 2.5) * 0.55;
        b.soft(wood(0x683222), x, 1.469, s * 0.594, 0.503, 0.763, 0.068, null, 0.12);
        const glass = lit(m % 3 ? 0xffb446 : 0xff8022, 1.39, 0.65 + index + m * 0.33, lamp.coach);
        b.soft(glass, x, 1.462, s * 0.641, 0.422, 0.65, 0.05, null, 0.23);
        b.box(0x53212a, x, 1.593, s * 0.68, 0.444, 0.03, 0.033);
        b.box(0x542022, x, 1.465, s * 0.68, 0.023, 0.66, 0.031);
        b.glow(x, 1.505, s * 0.693, 0.64, glass, 0.39);
        b.box(brass, x, 0.877, s * 0.61, 0.27, 0.035, 0.035);
        const length = 0.094 + 0.093 * b.random();
        // Red velvet curtain valance and small brass pulls at each seat.
        b.box(0x83202a, x, 1.79, 0.682 * s, 0.49, 0.08, 0.032);
        b.box(0x671828, x - 0.169, 1.725, 0.697 * s, 0.069, length, 0.031, [0, 0, 0.25]);
        b.box(0x671828, x + 0.169, 1.725, 0.697 * s, 0.069, length, 0.031, [0, 0, -0.25]);
        if (m === 2 || m === 3) {
          b.cyl(0x173731, x, 1.278, 0.69 * s, 0.142, 0.311, null, 7, 0.044);
          b.cyl(0x0a4c37, x, 1.431, 0.69 * s, 0.097, 0.175, null, 7, 0.014);
          b.lamp(x, 1.539, 0.715 * s, 0.018, 0xffebac, 2.6, 5, 1 + index, 0, lamp.coach);
        }
      }
      for (let i = 0; i <= 18; i++)
        b.lamp(
          (i / 18 - 0.5) * l,
          1.972,
          s * 0.721,
          0.028,
          i % 3 ? CANDLE : 0xff361a,
          4.5,
          7.3,
          index * 0.72 + i * 0.61,
          0,
          lamp.coach
        );
    }
    for (const end of [-1, 1]) {
      b.box(black, half * end, 1.17, 0, 0.165, 1.262, 0.694);
      b.box(gold, (half + 0.076) * end, 1.34, 0, 0.064, 0.61, 0.45);
      b.box(lemon, (half + 0.11) * end, 1.34, 0, 0.064, 0.53, 0.376);
    }
  } else {
    b.soft(body, 0, 0.95, 0, l, 0.72, 1.108);
    b.box(gold, 0, 1.313, 0, l + 0.067, 0.055, 1.162);
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 6; i++) b.box(brass, l * (i / 6 - 0.5), 0.953, 0.561 * s, 0.043, 0.703, 0.04);
      b.at(0, 0.989, s * 0.629, [0, s === 1 ? 0 : PI, 0], () => wreath(b, 0, 0, 0, 0.348));
    }
    if (kind === 'tender') {
      for (let i = 0; i < 95; i++) {
        const x = (b.random() - 0.5) * 1.79,
          z = (b.random() - 0.5) * 0.84;
        b.pebble(0x191826, x, 1.338 + 0.118 * (1 - x * x) + b.random() * 0.098, z, 0.161, 0.128, 0.136);
      }
    }
  }
  b.bake(parent);
  return wheels(w, parent, [-half + 0.424, half - 0.424], 0.265, 0.492, false);
}

// Enamel, cab, observation coach and mail car. Trim and window temperature
// are continuous so even two runs from the same family have different light.
const finishes = [
  ['pine', 0x07765a, 0x9f1425, 0x184652, 0xd22333],
  ['cobalt', 0x1b4694, 0x12395a, 0x2d645d, 0xb51c37],
  ['cranberry', 0xd01a23, 0x036454, 0x164e60, 0xb81228],
  ['plum', 0x802154, 0x262c61, 0xa02e32, 0x155e53],
  ['vermilion', 0xdf3921, 0x9d1727, 0x16423b, 0x137151],
];
const paints = [
  enamel.color,
  evergreen.color,
  0x164e60,
  0xb81228,
  gold.color,
  brass.color,
  0xffb446,
  0xff8022,
];
function paintShop(root) {
  const targets = [];
  const c = new T.Color();
  root.traverse((mesh) => {
    if (!mesh.instanceColor) return;
    const indices = [];
    for (let k = 0; k < mesh.count; k++) {
      mesh.getColorAt(k, c);
      const paint = paints.indexOf(c.getHex());
      if (paint >= 0) indices.push([k, paint]);
    }
    if (indices.length) targets.push({ mesh, indices });
  });
  return (style, trim, light) => {
    const swatch = finishes[style].slice(1).map((rgb) => new T.Color(rgb));
    for (const [warm, cool, amount] of [
      [gold.color, 0xffefd0, trim],
      [brass.color, 0xc59c86, trim],
      [0xff8e2f, 0xffcc6a, light],
      [0xff721f, 0xff9a34, light],
    ])
      swatch.push(new T.Color(warm).lerp(new T.Color(cool), amount));
    for (const { mesh, indices } of targets) {
      for (const [k, paint] of indices) mesh.setColorAt(k, swatch[paint]);
      mesh.instanceColor.needsUpdate = true;
    }
  };
}
const index = (v, n) => Math.floor(clamp(0.5 + 0.57 * v, 0, 0.99999) * n);
// Local +X is forward. Distances are in track units; no frame-count motion.
export function train(w, { detailed = true } = {}) {
  const root = new T.Group();
  root.name = 'Midwinter Express';
  w.scene.add(root);
  const drivers = [locomotive(w, root, detailed)];
  const list = [
    [-3.73, evergreen, 'tender'],
    [-6.995, enamel, 'cabin'],
    [-10.897, evergreen, 'cabin'],
    [-14.8, 0xb81228, 'presents'],
    [-18.705, 0x164e60, 'cabin'],
  ];
  const cars = list.map(([x, finish, kind], i) => {
    const car = new T.Group();
    car.name = kind + '-' + i;
    root.add(car);
    car.position.x = x;
    drivers.push(coach(w, car, i + 1, finish, kind));
    return car;
  });
  const loads = cargo(w, cars[3]);
  const roof = observation(w, cars[1]);
  const paint = paintShop(root);
  let last = -1;
  return {
    root,
    configure(code) {
      let style = index(code[0], finishes.length);
      if (style === last) style = (style + 1 + index(code[1], finishes.length - 1)) % finishes.length;
      last = style;
      paint(style, clamp(0.42 + 0.57 * code[1]), clamp(0.51 + 0.47 * code[6]));
      const order = code[7] > 0 ? [1, 4, 2] : [2, 1, 4];
      const panorama = order[index(code[5], 3)];
      cars[panorama].add(roof);
      roof.scale.set(1 + 0.36 * code[4], 0.96 + 0.242 * code[1], 1);
      const slot = index(code[7] > 0 ? code[2] : -code[2], 4);
      order.splice(slot, 0, 3);
      order.forEach((id, i) => {
        cars[id].position.x = list[i + 1][0];
      });
      const trees = code[3] > 0.06;
      loads[0].visible = !trees;
      loads[1].visible = trees;
      loads[trees ? 1 : 0].scale.y = 1 + 0.19 * clamp(code[3], -1, 1);
      return { finish: finishes[style][0], order, panorama, load: trees ? 'firs' : 'parcels', slot };
    },
    drive: (distance) => {
      for (const advance of drivers) advance(distance);
    },
  };
}
