import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { horn, put, solid, surface } from './shoal-solids.js';

const { sin, cos, exp, PI, abs, max, min, hypot, atan2 } = Math;
const yellow = 0xf2a812,
  seam = 0xd68a0a,
  flesh = 0xe0936c,
  hair = 0xefe9da,
  navy = 0x1c2c46,
  brass = 0xc99a3a;
const both = [1, -1];

// The coat: from the hem to the collar, with folds that hang from the arms.
const cut = [
  [0, 0.41],
  [0.06, 0.435],
  [0.2, 0.385],
  [0.45, 0.335],
  [0.62, 0.315],
  [0.74, 0.27],
  [0.82, 0.17],
  [0.86, 0.02],
];
function girth(y) {
  let i = 1;
  while (i < cut.length - 1 && y > cut[i][0]) i++;
  const [[y0, r0], [y1, r1]] = [cut[i - 1], cut[i]];
  return mix(r0, r1, smooth(0, 1, clamp((y - y0) / (y1 - y0))));
}
const coat = () =>
  surface(
    (u, v) => {
      const a = 2 * PI * u,
        y = 0.88 * v - 0.05;
      const slack = 1 - smooth(0.1, 0.62, y);
      const r =
        girth(max(0, y)) *
        (1 +
          0.045 * slack * sin(7 * a + 5 * y) * sin(3 * a + 1) +
          0.02 * sin(23 * y + 3 * sin(2 * a)) * (1 - v));
      return [r * cos(a), y, 0.94 * r * sin(a)];
    },
    72,
    40,
  );
const collar = () =>
  surface(
    (u, v) => {
      // Up on the inside, over, and down on the outside.
      const a = 2 * PI * u,
        open = exp(-((a - PI) ** 2) * 2.2),
        q = v * PI;
      const r = 0.175 + 0.075 * (1 - cos(q)) * 0.5 + 0.03 * sin(q);
      return [-r * cos(a) * 1.02, 0.77 + (0.15 - 0.1 * open) * sin(0.62 * q) - 0.07 * v, r * sin(a)];
    },
    48,
    12,
  );

// The head looks along +x. Bumps for the cheeks and the brow, hollows for the eyes.
function skull() {
  const bumps = both.flatMap((s) => [
    [0.76, -0.14, 0.55 * s, 0.3, 0.034],
    [0.86, 0.44, 0.34 * s, 0.24, 0.02],
    [0.9, 0.2, 0.38 * s, 0.2, -0.026],
  ]);
  return surface(
    (u, v) => {
      const a = 2 * PI * u,
        p = PI * v;
      const x = cos(a) * sin(p),
        y = cos(p),
        z = sin(a) * sin(p);
      let r = 1;
      for (const [bx, by, bz, s, high] of bumps)
        r += 4.5 * high * exp(-((x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2) / (s * s));
      return [0.212 * r * x, 0.245 * r * y, 0.2 * r * z];
    },
    56,
    36,
  );
}
// From ear to ear along the jaw, and down to a point.
const beard = () =>
  surface(
    (u, v) => {
      const a = 2 * PI * (u - 0.5),
        ahead = 0.5 + 0.5 * cos(a);
      const top = mix(0.05, -0.17, smooth(0.45, 1, ahead)),
        low = mix(-0.2, -0.53, ahead ** 1.4);
      const k = v ** 0.9,
        y = mix(top, low, k);
      let r = mix(0.175, 0.245, smooth(0, 0.22, v)) * (1 - 0.94 * smooth(0.3, 1.06, v) ** 1.25);
      // Locks that part toward the ends.
      const lock = abs(sin(6.5 * a + 2.2 * sin(3 * v + a)));
      r *= 1 + (0.03 + 0.13 * v) * (lock ** 0.6 - 0.6);
      r *= 1 - 0.35 * smooth(0.45, 0, ahead);
      return [0.035 + 0.075 * k * ahead + r * cos(a), y, 0.95 * r * sin(a)];
    },
    110,
    34,
  );
const whisker = (s) =>
  horn(
    [
      [0.262, -0.088, 0.004 * s],
      [0.262, -0.11, 0.06 * s],
      [0.225, -0.145, 0.125 * s],
      [0.175, -0.15, 0.19 * s],
      [0.155, -0.105, 0.232 * s],
      [0.165, -0.075, 0.228 * s],
    ],
    (v) => 0.05 * (1 - v) ** 0.55 * smooth(-0.35, 0.18, v) + 0.004,
    16,
    22,
    0.22,
  );
const brow = (s) =>
  solid([
    [
      horn(
        [
          [0.012, -0.004, -0.062 * s],
          [0.026, 0.012, -0.022 * s],
          [0.018, 0.014, 0.03 * s],
          [-0.012, -0.012, 0.074 * s],
        ],
        (v) => 0.027 * sin(PI * (0.1 + 0.86 * v ** 0.75)) ** 0.7,
        14,
        20,
        0.28,
      ),
      put(0, 0, 0),
      hair,
      3,
    ],
  ]);
const crown = () =>
  surface(
    (u, v) => {
      const a = 2 * PI * u,
        p = 0.5 * PI * v;
      const r = 1 - 0.035 * abs(cos(4 * a)) ** 8;
      return [0.262 * r * cos(a) * cos(p) ** 0.8, 0.205 * r * sin(p), 0.252 * r * sin(a) * cos(p) ** 0.8];
    },
    64,
    16,
  );
// Long and drooping behind, turned up before the eyes.
const brim = () =>
  surface(
    (u, v) => {
      const a = 2 * PI * u,
        back = 0.5 - 0.5 * cos(a);
      const out = v < 0.5 ? 2 * v : 2 - 2 * v,
        under = v < 0.5 ? 0 : 0.014 * min(1, 6 * out);
      const wide = 0.115 + 0.17 * back ** 1.6,
        r = 0.245 + wide * out;
      const drop = (0.16 * back ** 1.3 + 0.065) * out ** 1.5 - 0.085 * (1 - back) ** 3 * out ** 2;
      return [r * cos(a), 0.01 - drop - under + 0.006 * sin(5 * a) * out, 0.97 * r * sin(a)];
    },
    72,
    18,
  );

// A fist round a rod that runs along x, and a hand that waves.
const finger = (points, r = 0.021) => [
  horn(points, (v) => r * (1 - 0.25 * v) * (v > 0.96 ? 0.3 : 1), 8, 10),
  put(0, 0, 0),
  flesh,
  5,
];
const ball = new T.SphereGeometry(1, 26, 18),
  small = new T.SphereGeometry(1, 12, 8);
function fist() {
  const list = [[ball, put(0, 0.004, -0.045, 0.064, 0.056, 0.036), flesh, 5]];
  for (let i = 0; i < 4; i++) {
    const x = -0.052 + 0.035 * i;
    list.push(
      finger([
        [x, 0.045, -0.05],
        [x, 0.058, 0.0],
        [x, 0.03, 0.045],
        [x, -0.018, 0.044],
        [x, -0.038, 0.012],
      ]),
    );
  }
  list.push(
    finger(
      [
        [-0.05, 0.01, -0.06],
        [-0.02, 0.06, -0.045],
        [0.045, 0.072, -0.012],
      ],
      0.023,
    ),
  );
  return list;
}
function palm() {
  const list = [[ball, put(0, 0.05, 0, 0.055, 0.066, 0.026), flesh, 5]];
  for (let i = 0; i < 4; i++) {
    const s = (i - 1.5) / 1.5,
      long = 0.1 - 0.02 * s * s;
    list.push(
      finger(
        [
          [0.036 * s, 0.09, 0],
          [0.05 * s, 0.1 + 0.55 * long, 0.006],
          [0.066 * s, 0.1 + long, 0.014],
        ],
        0.018,
      ),
    );
  }
  list.push(
    finger(
      [
        [0.035, 0.03, 0.005],
        [0.082, 0.06, 0.012],
        [0.1, 0.105, 0.016],
      ],
      0.02,
    ),
  );
  return list;
}
// Along y from -1 to 1. Creases before the hand, and the end turned back.
const sleeve = () =>
  surface(
    (u, v) => {
      const a = 2 * PI * u,
        y = 2 * v - 1;
      const fold = 0.075 * sin(9 * y + 1.4 * sin(a)) * smooth(-1, 0.2, y);
      const end = v < 0.1 ? Math.sqrt(1 - (1 - v / 0.1) ** 2) : 1;
      const r = v > 0.97 ? 0.5 : v > 0.82 ? 1.2 : 1 + fold;
      return [r * end * cos(a), y, r * end * sin(a)];
    },
    20,
    36,
  );

// The old fisherman. He sits on the thwart, half turned to us.
export function fisherman(tilt, add) {
  const man = new T.Group();
  man.position.set(-0.55, 0.4, 0);
  man.scale.setScalar(1.16);
  tilt.add(man);
  const lean = new T.Group();
  man.add(lean);
  const facing = -0.62; // the buttons are a little to our side
  const front = (y, off = 0.012, turn = 0) => {
    const r = girth(y) + off;
    return [r * cos(facing + turn), y, -0.94 * r * sin(facing + turn)];
  };
  const flap = (turn) => [
    ball,
    put(...front(0.27, -0.012, turn), 0.03, 0.045, 0.095, 0, facing + turn),
    seam,
    4,
  ];
  add(
    solid([
      [coat(), put(0, 0, 0), yellow, 4],
      [collar(), put(0, 0, 0), yellow, 4],
      [new T.TorusGeometry(0.15, 0.062, 12, 30), put(0.01, 0.86, 0, 1, 1, 1, PI / 2), navy, 7],
      // The seam down the front, toggles, pockets.
      ...Array.from({ length: 15 }, (_, i) => [
        small,
        put(...front(0.02 + 0.05 * i, -0.004, -0.13), 0.014, 0.03, 0.014),
        seam,
        4,
      ]),
      ...[0.16, 0.34, 0.52, 0.68].flatMap((y) => [
        [ball, put(...front(y, 0.012), 0.018, 0.016, 0.045, 0, facing), brass],
        [ball, put(...front(y, 0.002, -0.16), 0.01, 0.007, 0.06, 0, facing - 0.16), 0x4a2a12],
      ]),
      flap(0.62),
      flap(-0.75),
      // Knees and boots.
      [ball, put(0.3, 0.02, 0.17, 0.32, 0.14, 0.14), yellow, 4],
      [ball, put(0.3, 0.02, -0.17, 0.32, 0.14, 0.14), yellow, 4],
      [new T.CylinderGeometry(0.115, 0.1, 0.36, 18), put(0.54, -0.16, 0.17), navy],
      [new T.CylinderGeometry(0.115, 0.1, 0.36, 18), put(0.54, -0.16, -0.17), navy],
    ]),
    lean,
  );
  const head = new T.Group();
  head.position.set(0.02, 1.15, 0);
  head.scale.setScalar(1.24);
  lean.add(head);
  add(
    solid([
      [skull(), put(0, 0, 0), flesh, 5],
      [ball, put(0.232, 0.018, 0, 0.042, 0.075, 0.034, 0, 0, 0.35), flesh, 5],
      [ball, put(0.262, -0.036, 0, 0.056, 0.05, 0.05), flesh, 5],
      ...both.map((s) => [ball, put(0.243, -0.045, 0.038 * s, 0.034, 0.03, 0.026), flesh, 5]),
      ...both.flatMap((s) => [
        [ball, put(-0.005, -0.012, 0.212 * s, 0.045, 0.064, 0.024, 0, -0.35 * s), flesh, 5],
        [ball, put(0.006, -0.012, 0.228 * s, 0.022, 0.04, 0.014, 0, -0.35 * s), 0xb5613f, 5],
        // Hair before the ears and at the back.
        [ball, put(0.045, -0.02, 0.192 * s, 0.035, 0.1, 0.03), hair, 3],
      ]),
      [ball, put(-0.07, -0.05, 0, 0.18, 0.165, 0.2), hair, 3],
      [whisker(1), put(0, 0, 0), hair, 3],
      [whisker(-1), put(0, 0, 0), hair, 3],
    ]),
    head,
  );
  // What drops when his mouth falls open.
  const jaw = new T.Group();
  jaw.position.set(0.02, -0.04, 0);
  head.add(jaw);
  add(
    solid([
      [beard(), put(-0.02, 0.04, 0), hair, 3],
      [ball, put(0.18, -0.132, 0, 0.045, 0.02, 0.06), 0xb04a3c],
    ]),
    jaw,
  );
  const mouth = add(
    solid([
      [ball, put(0, 0, 0, 0.07, 0.07, 0.078), 0x2a0709],
      [ball, put(0.035, -0.035, 0, 0.045, 0.026, 0.045), 0xb0453f],
    ]),
    head,
  );
  const eyes = both.map((s) => {
    const socket = new T.Group();
    socket.position.set(0.163, 0.054, 0.086 * s);
    socket.rotation.y = -0.16 * s;
    head.add(socket);
    const pupil = add(solid([[ball, put(0, 0, 0, 0.07), 0xffffff, 6]]), socket);
    const shell = (top) =>
      add(
        solid([
          [
            new T.SphereGeometry(0.0765, 24, 10, 0, 2 * PI, top ? 0 : PI / 2, PI / 2),
            put(0, 0, 0),
            top ? 0xd2805c : 0xdb8c66,
            5,
          ],
          [new T.TorusGeometry(0.0755, 0.0042, 6, 24), put(0, 0, 0, 1, 1, 1, PI / 2), 0xb9694a, 5],
        ]),
        socket,
      );
    const tuft = add(brow(s), head);
    return { s, pupil, upper: shell(true), lower: shell(false), tuft };
  });
  const hat = add(
    solid([
      [crown(), put(-0.012, 0, 0), yellow, 4],
      [brim(), put(-0.012, 0, 0), yellow, 4],
      [new T.TorusGeometry(0.256, 0.012, 8, 40), put(-0.012, 0.022, 0, 1, 0.965, 1, PI / 2), seam, 4],
      [ball, put(-0.012, 0.205, 0, 0.026, 0.014, 0.026), seam, 4],
    ]),
    head,
  );
  const cloth = solid([[sleeve(), put(0, 0, 0), yellow, 4]]);
  const arms = both.map(() => [add(cloth, lean), add(cloth, lean)]);
  const reel = [
    [new T.CylinderGeometry(0.06, 0.06, 0.05, 20), put(0.13, -0.085, 0.01, 1, 1, 1, PI / 2), 0x8b9aa2],
    [new T.TorusGeometry(0.06, 0.01, 8, 22), put(0.13, -0.085, 0.036), brass],
    [small, put(0.16, -0.11, 0.055, 0.014, 0.014, 0.022), 0x3a2412],
  ];
  const holds = both.map((s) => add(solid(s > 0 ? [...fist(), ...reel] : fist()), lean));
  const waving = add(solid(palm()), lean);

  const a = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  const bone = (mesh, from, to, r) => {
    a.subVectors(to, from);
    const long = a.length();
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(up, a.divideScalar(long));
    mesh.scale.set(r, long / 2 + r * 0.35, r);
  };
  const shoulder = both.map((s) => new T.Vector3(0.02, 0.68, 0.26 * s)),
    hands = both.map(() => new T.Vector3()),
    elbow = new T.Vector3(),
    aim = new T.Vector3();
  let nod = 0,
    turned = 0,
    rolled = 0,
    raised = 0;
  return {
    lean,
    hat,
    // hand: which way the picture runs. s: what the tale says about him.
    pose(hand, lie, s, look, dt, t, beat) {
      const { scare, haul, wave, duck, jaw: open } = s;
      const shiver = scare * sin(31 * t);
      man.scale.set(1.16 * (1 - 0.25 * s.pop), 1.16 * (1 + 0.4 * s.pop), 1.16 * (1 - 0.25 * s.pop));
      lean.rotation.set(
        0.5 * s.peer,
        0,
        0.12 * haul * (1 + 0.25 * sin(9 * t)) + 0.2 * scare - 0.34 * duck - 0.16 * s.peer - 0.5 * lie,
      );
      // In a fright he is on his feet, and shakes.
      lean.position.set(-0.16 * scare, 0.26 * scare - 0.12 * duck + 0.012 * shiver, 0.16 * s.peer);
      lean.parent.updateMatrixWorld(true);
      head.getWorldPosition(aim);
      const dx = hand * (look.x - aim.x),
        dy = look.y - aim.y,
        dz = look.z - aim.z;
      // The head never turns its back on us, the eyes go all the way.
      const yaw = max(-2.4, min(0.5, -atan2(dz + 3, dx))),
        pitch = max(-0.6, min(0.8, atan2(dy, hypot(dx, dz + 3))));
      const k = -Math.expm1(-(6 + 16 * scare) * dt),
        quick = -Math.expm1(-18 * dt);
      turned += k * (yaw - turned);
      nod += k * (pitch - nod);
      head.rotation.set(
        0.05 * sin(0.9 * t) * (1 - scare),
        turned,
        nod - 0.07 * exp(-6 * beat) * (1 - scare),
        'YXZ',
      );
      let way = -atan2(dz, dx) - turned;
      way = atan2(sin(way), cos(way));
      rolled += quick * (clamp(way, -0.5, 0.5) - rolled);
      raised += quick * (clamp(atan2(dy, hypot(dx, dz)) - nod, -0.4, 0.5) - raised);
      const blink = exp(-(((((t + 1.1) % 3.9) - 0.12) / 0.075) ** 2)) * (1 - scare);
      const lid = max(s.lids * (1 - scare), blink);
      for (const { s: side, pupil, upper, lower, tuft } of eyes) {
        pupil.rotation.set(0, rolled + 0.16 * side, raised, 'YXZ');
        pupil.scale.setScalar(1 + 0.05 * scare);
        upper.rotation.z = mix(0.95, -0.42, lid) + 0.35 * raised;
        lower.rotation.z = mix(-0.62, -0.3, max(lid, 0.6 * s.merry)) + 0.2 * raised;
        tuft.position.set(0.205, 0.142 + 0.045 * scare + 0.02 * s.merry - 0.012 * lid, 0.086 * side);
        tuft.rotation.set(side * (0.2 - 0.45 * scare), -0.3 * side, 0);
      }
      jaw.rotation.z = -0.5 * open + 0.03 * shiver * open;
      mouth.position.set(0.185 - 0.02 * open, -0.125 - 0.06 * open, 0);
      mouth.scale.set(1, 0.25 + 0.85 * open, 0.9 - 0.15 * open);
      hat.position.set(-0.012, 0.115 + 0.55 * s.hat, 0);
      hat.rotation.set(0, 0, 0.17 + 0.8 * s.hat);
      // Hands on the rod. The off hand goes up in a fright, or to his hat.
      hands[0].set(0.42 - 0.1 * haul, 0.5 + 0.22 * haul, 0.1);
      hands[1].set(
        0.27 - 0.12 * haul + 0.14 * wave,
        0.41 + 0.14 * haul + 0.84 * wave + 0.09 * wave * sin(8 * t),
        0.08 - 0.62 * wave,
      );
      if (duck > 0) hands[1].lerp(aim.set(-0.12, 1.36, -0.24), duck);
      for (let i = 0; i < 2; i++) {
        const free = i ? max(wave, duck) : 0;
        elbow.addVectors(shoulder[i], hands[i]).multiplyScalar(0.5);
        elbow.x -= 0.1;
        elbow.y -= 0.14 * (1 - free);
        elbow.z += (i ? -1 : 1) * (0.1 + 0.12 * free);
        bone(arms[i][0], shoulder[i], elbow, 0.105);
        bone(arms[i][1], elbow, hands[i], 0.088);
      }
      const loose = max(wave, duck) > 0.25;
      holds[0].position.copy(hands[0]);
      holds[0].rotation.z = 0.62 + 0.3 * haul;
      holds[1].position.copy(hands[1]);
      holds[1].rotation.z = 0.62 + 0.3 * haul;
      holds[1].visible = !loose;
      waving.visible = loose;
      waving.position.copy(hands[1]);
      waving.rotation.set(-0.15, 0, 0.35 * sin(8 * t) * wave - 0.2);
      waving.scale.setScalar(1.15);
    },
  };
}
