import { Parts, velvet, knit, gold, PI } from './craft.js';

const tabby = velvet(0xf19843),
  stripe = velvet(0xa94c20),
  cream = velvet(0xffe2b2);
const { sin, cos } = Math;
const sides = [-1, 1];
function ear(b, s) {
  b.at(0.199 * s, 0.225, 0, [0.078, -0.09 * s, -0.183 * s], () => {
    b.polygon(
      tabby,
      [
        [-0.145, -0.056],
        [0.145, -0.056],
        [0.072 * s, 0.211],
      ],
      0,
      0.127,
      0.027
    );
    b.polygon(
      velvet(0xe17e64),
      [
        [-0.094, -0.042],
        [0.094, -0.042],
        [0.042 * s, 0.151],
      ],
      0.087,
      0.026,
      0.009
    );
    b.ball(cream, 0, -0.023, 0.085, 0.093, 0.052, 0.016);
  });
}
export function dozing(w, x, z, yaw = 0.37) {
  const pillow = new Parts(w);
  pillow.at(x, 0, z, [0, yaw, 0], () => {
    pillow.ball(velvet(0x5c1020), 0, 0.132, 0, 1.178, 0.167, 0.738, null, 32);
    pillow.ball(knit(0xa41a2b), 0, 0.188, 0, 1.15, 0.168, 0.696, null, 32);
    for (let i = 0; i < 55; i++) {
      const a = (i * 2 * PI) / 55,
        b = ((i + 1) * 2 * PI) / 55;
      pillow.rod(gold, [cos(a) * 1.161, 0.18, sin(a) * 0.716], [cos(b) * 1.161, 0.18, sin(b) * 0.716], 0.015);
    }
    pillow.ball(velvet(0x790f1a), 0, 0.303, 0, 0.989, 0.061, 0.561, null, 24);
  });
  pillow.bake();
  const body = new Parts(w);
  body.ball(tabby, 0.182, 0.317, -0.082, 0.727, 0.411, 0.499, [0.093, -0.143, 0], 32);
  body.ball(tabby, 0.506, 0.242, 0.096, 0.381, 0.273, 0.373, null, 24);
  body.ball(cream, 0.109, 0.194, 0.121, 0.512, 0.168, 0.301, null, 24);
  for (let i = 0; i < 4; i++) {
    const x = -0.16 + i * 0.219;
    const radius = Math.sqrt(1 - ((x - 0.182) / 0.727) ** 2);
    const path = [];
    for (let j = -3; j < 7; j++) {
      const a = j * 0.216,
        dx = x + 0.027 * sin(a * 3);
      path.push([dx, 0.317 + (0.41 + 0.021) * cos(a) * radius, -0.079 + sin(a) * radius * 0.49]);
    }
    body.curve(stripe, path, 0.026 + i * 0.002, false, 12, 6);
  }
  for (let i = 0; i < 2; i++) {
    body.ball(tabby, -0.541 + 0.231 * i, 0.121, 0.221, 0.257, 0.118, 0.199, [0, 0.354, 0], 20);
    body.ball(cream, -0.661 + 0.232 * i, 0.095, 0.342, 0.163, 0.094, 0.141, null, 16);
    for (const s of sides)
      body.ball(cream, -0.663 + 0.232 * i + 0.069 * s, 0.085, 0.414, 0.065, 0.064, 0.074);
  }
  const torso = body.bake();
  torso.position.set(x, 0.313, z);
  torso.rotation.y = yaw;
  const head = new Parts(w);
  head.ball(tabby, 0, 0, 0, 0.392, 0.342, 0.321, null, 32);
  head.ball(cream, 0, -0.134, 0.157, 0.34, 0.18, 0.177, null, 24);
  for (const s of sides) {
    ear(head, s);
    head.ball(cream, 0.097 * s, -0.133, 0.278, 0.114, 0.089, 0.063);
    head.ball(0x6d1c17, 0.048 * s, -0.179, 0.331, 0.042, 0.009, 0.009, [0, 0, 0.33 * s]);
    head.curve(
      0x351c23,
      [
        [s * 0.066, -0.011, 0.328],
        [s * 0.132, -0.04, 0.321],
        [s * 0.188, -0.037, 0.29],
        [s * 0.246, 0.003, 0.254],
      ],
      0.013,
      false,
      13,
      6
    );
    for (let j = 0; j < 2; j++) {
      head.ball(stripe, 0.323 * s, 0.028 + j * 0.075, 0.16, 0.083, 0.023, 0.034, [0, -s * 0.759, 0.132 * s]);
    }
    for (let j = 0; j < 3; j++) {
      const y = -0.117 - j * 0.033;
      head.rod(
        0xffdab7,
        [s * 0.142, y, 0.323],
        [s * (0.435 + j * 0.021), y + 0.083 - 0.049 * j, 0.387],
        0.0051,
        5,
        0.27
      );
    }
  }
  head.polygon(
    0x9d4b42,
    [
      [-0.052, -0.097],
      [0.051, -0.097],
      [0, -0.151],
    ],
    0.352,
    0.016,
    0.01
  );
  head.ball(0x54221c, 0, -0.157, 0.341, 0.009, 0.027, 0.011);
  for (const s of [-1, 0, 1])
    head.ball(stripe, s * 0.082, 0.194 + 0.038 * Math.abs(s), 0.258, 0.019, 0.126, 0.017, [
      -0.68,
      0.1 * s,
      -s * 0.233,
    ]);
  head.ball(stripe, 0, 0.281, 0.195, 0.027, 0.098, 0.019, [-0.899, 0, 0]);
  const face = head.bake(torso);
  face.position.set(-0.476, 0.37, 0.143);
  face.rotation.set(0.159, -0.19, -0.221);
  // A tapered, striped tail curled over the sleeping paws.
  const tail = new Parts(w);
  const path = [
    [0.776, 0.284, -0.153],
    [0.861, 0.234, 0.083],
    [0.75, 0.148, 0.334],
    [0.369, 0.111, 0.494],
    [0.031, 0.098, 0.489],
    [-0.21, 0.13, 0.452],
  ];
  const spline = tail.curve(tabby, path, 0.098, false, 35, 9);
  for (let i = 0; i < 7; i++) {
    const a = 0.085 + i * 0.126;
    const band = [0, 0.024, 0.048].map((u) => spline.getPointAt(a + u).toArray());
    tail.curve(stripe, band, 0.101, false, 4, 9);
  }
  tail.ball(cream, -0.193, 0.13, 0.45, 0.143, 0.088, 0.096, [0, -0.12, -0.18]);
  const curl = tail.bake(torso);
  const rng = body.random;
  let next = 5.1 + rng() * 12,
    jig = 0;
  w.simulations.push((dt) => {
    if ((next -= dt) <= 0) {
      next = 6.8 + rng() * 18;
      jig = 1;
    }
    jig *= Math.exp(-dt * 2.75);
  });
  w.updates.push((t) => {
    const breath = sin(t * 2.516 + 0.38 * sin(t * 0.461));
    torso.scale.y = 1 + 0.025 * breath;
    face.rotation.z = -0.22 + 0.016 * breath + 0.045 * jig;
    curl.rotation.x = 0.011 * cos(t * 0.581) + 0.147 * jig * sin(t * 14.1);
  });
}
