import { Parts, knit, velvet, surface, gold } from '../craft.js';
import { TAU, random, clamp } from '../random.js';

// The brim sits between the ears and follows the head. Rings normal to
// the curved seam make a soft folded tip with a separate weighted bobble.
export function nightcap(w, face) {
  const b = new Parts(w);
  const rng = random(w.seed ^ 0x524753);
  const cuff = velvet(0xfff0da);
  const { cos, sin } = Math;
  const code = w.models.nets.streamer.sample(rng, 0.271);
  const side = code[3] > 0.17 ? 1 : -1;
  const rings = [
    [0, 0.014, 0.204],
    [0, 0.092, 0.191],
    [0.019, 0.184, 0.151],
    [0.074, 0.262, 0.116],
    [0.165, 0.304, 0.083],
    [0.251, 0.311, 0.064],
    [0.326, 0.287, 0.045],
    [0.379, 0.231, 0.032],
    [0.398, 0.165, 0.018],
  ];
  const points = [],
    faces = [],
    n = 32;
  for (let j = 0; j < rings.length; j++) {
    const [x, y, r] = rings[j];
    const a = rings[Math.max(0, j - 1)],
      d = rings[Math.min(j + 1, rings.length - 1)];
    const tip = Math.atan2((d[0] - a[0]) * side, d[1] - a[1]);
    for (let i = 0; i < n; i++) {
      const arc = (TAU * i) / n;
      const width = r * (1 + 0.047 * cos(arc * 6 + j * 0.477));
      points.push(
        x * side + cos(arc) * cos(tip) * width,
        y - cos(arc) * sin(tip) * width,
        0.918 * sin(arc) * width + (0.071 * j) / 8
      );
      const k = j * n + i,
        l = j * n + ((i + 1) % n);
      if (j) faces.push(k - n, k, l, k - n, l, l - n);
    }
  }
  b.part(surface(points, faces), knit(0xdd1629), 0, 0, 0);
  for (let i = 0; i < 34; i++) {
    const p = (TAU * i) / 34;
    const v = w.models.nets.gilt.sample(rng, 0.145);
    b.ball(
      cuff,
      0.194 * cos(p),
      0.027 + 0.007 * v[0],
      0.189 * sin(p),
      0.048,
      0.064 + 0.012 * v[1],
      0.05,
      null,
      9
    );
  }
  for (const s of [-1, 1]) {
    b.ball(velvet(0x158349), -0.052 + s * 0.032, 0.05, 0.233, 0.029, 0.064, 0.014, [0, 0, -0.826 * s]);
  }
  b.ball(gold, -0.052, 0.041, 0.256, 0.028);
  const hat = b.bake(face);
  hat.position.set(0, 0.264, 0.035);
  hat.rotation.z = -0.043 * side;
  b.ball(cuff, 0, -0.052, 0, 0.088, 0.093, 0.087, null, 16);
  for (let k = 0; k < 22; k++) {
    const a = k * 2.4,
      y = k / 11 - 1,
      r = 0.067 * Math.sqrt(1 - y * y);
    b.ball(cuff, r * cos(a), -0.052 + 0.071 * y, r * sin(a), 0.034);
  }
  const pom = b.bake(hat);
  pom.position.set(0.398 * side, 0.164, 0.071);
  let angle = 0,
    speed = 0;
  w.simulations.push((dt, air) => {
    if (air.accent.fresh) {
      const v = w.models.nets.streamer.sample(rng, 0.23);
      speed += clamp(v[5], -1, 1) * air.accent.strength * 5.61;
    }
    speed -= dt * (angle * 98 + speed * 5.32);
    angle += dt * speed;
  });
  w.updates.push(() => {
    const p = w.catState;
    pom.rotation.z = angle - 0.817 * face.rotation.z + 0.342 * p.ear;
    pom.rotation.x = 0.243 * p.up - 0.524 * face.rotation.x;
    hat.rotation.x = 0.074 * p.ear - 0.087 * p.up;
  });
}
