import { smooth, mix } from '../random.js';
import { knots, print } from './octopus-body.js';
import { onClay, radiusAt, bore, tall } from './octopus-pots.js';

const { sin, cos, hypot, min, max, PI } = Math;

// Where the flowers stand in the vase: across, height over the lip, to the front.
const stems = [
  [-1.02, 0.78, -0.05],
  [1.06, 0.7, 0],
  [-0.72, 1.32, 0.1],
  [0.78, 1.24, 0.05],
  [-0.24, 1.78, -0.15],
  [0.34, 1.62, -0.1],
  [-0.36, 0.66, 0.6],
  [0.44, 0.78, 0.55],
];

// What eight arms can do, each a line of points in the space of the pot.
export class Arms {
  constructor(cords, shapes, poseArms) {
    this.cords = cords;
    this.shapes = shapes;
    this.poseArms = poseArms;
    this.model = new Float32Array(16 * knots * 4);
    this.flat = new Float32Array(8 * knots * 4);
    this.place = new Float32Array(3 * knots);
    this.cup = new Float32Array(3 * knots);
    this.wide = new Float32Array(knots);
    this.place2 = new Float32Array(3 * knots);
    this.cup2 = new Float32Array(3 * knots);
    this.wide2 = new Float32Array(knots);
    this.line = new Float32Array(knots);
  }
  // The picture: arms that wave to both sides and curl at the ends.
  draw(t, stroke, stir, [gather, burst] = [0, 0]) {
    const { flat, shapes } = this;
    for (let i = 0; i < 8; i++) {
      const j = i >> 1,
        side = i % 2 ? 1 : -1,
        v = shapes[i],
        start = 0.29 + j * 0.498,
        aim = [0.36, 0.92, 1.5, 2.02][j] + 0.07 * v[1],
        long = [1.36, 1.7, 1.78, 1.72][j],
        curl = [1, 1, 1, -1][j] * (1 + 0.5 * gather - 0.75 * burst);
      let x = side * (0.057 + 0.402 * sin(start)) * print.size,
        y = print.y + (0.09 - 0.365 * cos(start)) * print.size;
      for (let k = 0; k < knots; k++) {
        const u = k / (knots - 1);
        const beat = stir * (0.5 * stroke.part(0, u, i / 8) + 0.4 * stroke.part(2, u, i / 8));
        const a =
          mix(start, mix(aim, 0.6 + 0.7 * j, burst), smooth(0, 0.2, u)) +
          curl * (-0.62 * sin(2 * PI * min(u, 0.62) * 0.92) + 6.6 * max(0, u - 0.46) ** 1.45 * 2.1) +
          (0.1 + 0.25 * stir) * sin(7 * u - 1.6 * t + 1.7 * i) * u * stir +
          0.5 * beat * sin(9 * u - 5 * t);
        if (k) {
          const step = (long / (knots - 1)) * (1 - 0.55 * gather + 0.15 * burst);
          x += side * sin(a) * step;
          y -= cos(a) * step;
        }
        const at = 4 * (i * knots + k);
        flat[at] = x;
        flat[at + 1] = max(0.2 + 0.1 * (y - 0.2) * (y < 0.2), min(y, 1.98));
        flat[at + 2] = 0.112 * (1 - u) ** 0.95 + 0.006;
        flat[at + 3] = a;
      }
    }
  }
  print(i, place, cup, wide, s) {
    for (let k = 0; k < knots; k++) {
      const at = 4 * (i * knots + k);
      onClay(
        s.kind,
        this.flat[at],
        this.flat[at + 1],
        0.008 +
          (i < 2 ? 0.25 : 0.8) *
            s.chorus *
            (k / knots) ** 2 *
            (0.55 + 0.45 * sin((5 * k) / knots - 6 * s.time + i)),
        place,
        3 * k,
        cup,
        3 * k,
      );
      wide[k] = this.flat[at + 2];
    }
  }
  free(i, place, cup, wide, s, thin = 1) {
    const { model } = this,
      m = s.turn,
      row = 2 * i * knots * 4,
      next = row + knots * 4;
    for (let k = 0; k < knots; k++) {
      const a = row + 4 * k,
        b = next + 4 * k,
        x = model[a],
        y = model[a + 1],
        z = model[a + 2];
      const dx = model[b],
        dy = model[b + 1],
        dz = model[b + 2],
        roll = model[b + 3];
      // The side with the cups.
      const l = 1 / hypot(dy, dx + 1e-6),
        nx = -dy * l,
        ny = (dx + 1e-6) * l;
      const vx = -dz * ny,
        vy = dz * nx,
        vz = dx * ny - dy * nx;
      const c = cos(roll),
        e = sin(roll);
      const ux = nx * c + vx * e,
        uy = ny * c + vy * e,
        uz = vz * e;
      for (let j = 0; j < 3; j++) {
        place[3 * k + j] = s.at[j] + s.size * (m[j] * x + m[j + 3] * y + m[j + 6] * z);
        cup[3 * k + j] = m[j] * ux + m[j + 3] * uy + m[j + 6] * uz;
      }
      wide[k] = model[a + 3] * s.size * thin;
    }
  }
  // All eight together, down through the neck of the pot.
  funnel(i, place, cup, wide, s) {
    this.free(i, place, cup, wide, s, 0.8);
    const a = (i * PI) / 4 + 0.3,
      y0 = place[1],
      ca = cos(a),
      sa = sin(a);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1),
        q = smooth(0, 0.3, u);
      const y = max(0.18, y0 - 1.75 * u);
      const r = 0.1 + 0.13 * u + 0.05 * sin(6 * u + 3 * s.time + i);
      let x = mix(place[3 * k], s.at[0] + r * ca, q),
        z = mix(place[3 * k + 2], s.at[2] + r * sa, q);
      const h = mix(place[3 * k + 1], y, q);
      if (h < tall + 0.5) {
        const room = max(0.05, bore(s.kind, h) - 0.12),
          l = hypot(x, z),
          f = mix(1, 1 / (1 + (l / room) ** 4) ** 0.25, s.squeeze);
        x *= f;
        z *= f;
        wide[k] *= mix(1, 0.6, s.squeeze * smooth(tall + 0.4, tall, h));
      }
      place[3 * k] = x;
      place[3 * k + 1] = h;
      place[3 * k + 2] = z;
      cup[3 * k] = mix(cup[3 * k], ca, q);
      cup[3 * k + 1] = mix(cup[3 * k + 1], 0, q);
      cup[3 * k + 2] = mix(cup[3 * k + 2], sa, q);
    }
  }
  // Eight stems in a vase. The tips turn their faces to the room.
  bloom(i, place, cup, wide, s) {
    const [x1, high, z1] = stems[i],
      g = s.grown[i],
      v = this.shapes[i],
      nod = 0.05 * sin(1.1 * s.time + 1.9 * i) + 0.07 * s.beat * sin(i * 2.4);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1),
        t = u * mix(0.1, 1, g),
        out = max(0, (t - 0.16) / 0.84),
        e = out ** 1.35,
        bow = 0.16 * sin(PI * out) * (i % 2 ? 1 : -1) * (1 + 0.5 * v[1]);
      place[3 * k] = 0.13 * sin(2.4 * i) * smooth(0, 0.16, t) + (x1 + nod * out) * e + bow * 0.7;
      place[3 * k + 1] =
        1.55 + 0.95 * min(1, t / 0.16) + high * (out * 1.06 - 0.1 * out ** 6) + 0.05 * v[4] * out;
      place[3 * k + 2] = 0.1 * cos(2.4 * i) * smooth(0, 0.16, t) + z1 * e + 0.16 * out ** 5;
      const face = smooth(0.72, 0.97, u);
      cup[3 * k] = mix(0.35 * sin(i * 1.7 + 4 * u), 0.28 * x1 + nod, face);
      cup[3 * k + 1] = mix(0.3, 0.34 + 0.1 * sin(2.3 * i), face);
      cup[3 * k + 2] = 1;
      wide[k] = mix(0.062, 0.026, u) * mix(1, 0.8, g);
    }
  }
  // Out over the lip and down to the sand: the pot has legs now.
  carry(i, place, cup, wide, s) {
    const a = ((i + 0.5) * PI) / 4,
      ca = cos(a),
      sa = sin(a);
    const foot = s.gait + i * 2.36,
      go = s.stride,
      // Half the round on the floor, going back evenly; half in the air.
      round = foot / (2 * PI) - Math.floor(foot / (2 * PI)),
      over = max(0, 2 * round - 1),
      swing = 0.34 * (round < 0.5 ? 1 - 4 * round : 2 * smooth(0, 1, over) - 1),
      step = 0.24 * sin(PI * over) * go;
    const lip = radiusAt(s.kind, tall);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1);
      const w = 0.105 * (1 - u) ** 0.8 + 0.018;
      let r, y, ox, oy;
      if (u < 0.2) {
        const t = u / 0.2,
          b = PI * (1 - t);
        r = 0.1 + (lip + 0.06 - 0.1) * (0.5 + 0.5 * cos(b)) + 0.02;
        y = tall - 0.22 + 0.34 * sin((PI * t) / 1.55) + w * 0.6;
        ox = mix(0.2, 0.9, t);
        oy = mix(-1, -0.4, t);
      } else if (u < 0.6) {
        const t = (u - 0.2) / 0.4;
        y = mix(tall - 0.02, 1.15, t);
        r = max(radiusAt(s.kind, y), mix(lip, 0.75, smooth(0, 0.35, t))) + w * 0.92;
        ox = -1;
        oy = 0;
      } else {
        const t = (u - 0.6) / 0.4,
          reach = 0.24 + step * 0.4;
        y = mix(1.15, -s.lift + w + step, smooth(0, 0.78, t)) + 0.03 * smooth(0.8, 1, t);
        r =
          radiusAt(s.kind, 1.15) +
          w * 0.92 +
          reach * sin(min(1, t * 1.15) * PI * 0.5) +
          0.42 * max(0, t - 0.6);
        ox = mix(-1, 0, smooth(0.3, 0.8, t));
        oy = mix(0, -1, smooth(0.3, 0.8, t));
      }
      const d = smooth(0.5, 0.95, u) * swing + 0.05 * sin(5 * u + 2 * s.time + i) * smooth(0.2, 0.5, u);
      place[3 * k] = r * ca + d;
      place[3 * k + 1] = y;
      place[3 * k + 2] = r * sa;
      cup[3 * k] = ox * ca;
      cup[3 * k + 1] = oy;
      cup[3 * k + 2] = ox * sa;
      wide[k] = w;
    }
    // No corners in a boneless arm.
    for (let turn = 0; turn < 4; turn++)
      for (let j = 0; j < 3; j++) {
        let sum = 0;
        const line = this.line;
        for (let k = 0; k < knots; k++) line[k] = place[3 * k + j];
        for (let k = -3; k < 4; k++) sum += line[max(0, k)];
        for (let k = 0; k < knots; k++) {
          place[3 * k + j] = sum / 7;
          sum += line[min(knots - 1, k + 4)] - line[max(0, k - 3)];
        }
      }
  }
  // One arm feels its way over the glass between us.
  press(i, place, cup, wide, s) {
    const { eye, right, above, ahead, reach } = s;
    const d = 1.3;
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1),
        q = reach * smooth(0, 0.6, u) * smooth(1.6 * (1 - reach), 1.6 * (1 - reach) + 0.4, 1.4 - u);
      if (q <= 0) continue;
      const t = max(0, (u - 0.25) / 0.75),
        coil = 5.6 * max(0, t - 0.42) ** 1.25,
        slide = 0.05 * sin(0.8 * s.time);
      let x = 0.42 + 0.24 * smooth(0, 0.35, t) + 0.03 * sin(5 * t + s.time * 0.6),
        y = -0.34 + 1.05 * t * t * (2.4 - t) + slide;
      if (t > 0.42) {
        const b = coil * 1.9,
          r = 0.2 * (1.12 - t);
        x += -0.224 + r * cos(b);
        y = 0.027 + slide + 0.75 * (t - 0.42) * (1 - (t - 0.42)) + r * sin(b);
      }
      const flat = mix(1.3, 1, smooth(0.3, 1, u));
      for (let j = 0; j < 3; j++) {
        const goal = eye[j] + d * ahead[j] + x * right[j] + y * above[j] - s.pot[j];
        place[3 * k + j] = mix(place[3 * k + j], goal, q);
        cup[3 * k + j] = mix(cup[3 * k + j], -ahead[j], q);
      }
      wide[k] = mix(wide[k], (0.082 * (1 - t) ** 0.8 + 0.008) * flat, q);
    }
  }
  write(s, time, pose, meter, stroke) {
    const { cords, place, cup, wide, place2, cup2, wide2 } = this;
    this.draw(time, stroke, s.stir, s.surge);
    this.poseArms(this.model, this.shapes, time, pose, meter, null, stroke, s.surge);
    cords.set(this.flat, 24 * knots * 4);
    for (let i = 0; i < 8; i++) {
      const [from, to] = s.way[i],
        k1 = s.k[i];
      const whole = k1 >= 1;
      this[whole ? to : from](i, place, cup, wide, s);
      if (!whole && k1 > 0) this[to](i, place2, cup2, wide2, s);
      if (s.reach > 0 && i === 7) this.press(i, place, cup, wide, s);
      const leaf = from === 'print' || to === 'print';
      for (let k = 0; k < knots; k++) {
        const u = k / (knots - 1);
        // An arm comes off the clay with its tip first.
        let q = whole
          ? 1
          : leaf
            ? smooth(0, 1, to === 'print' ? 1 - (1 - k1) * 1.9 + 0.9 * u : k1 * 1.9 - 0.9 * (1 - u))
            : smooth(0, 1, k1 * 1.5 - 0.5 * u);
        if (leaf && !whole)
          q = to === 'print' ? max(q * smooth(0, 0.2, u), 1 - s.q) : max(q * smooth(0, 0.25, u), s.q);
        if (!whole && q > 0)
          for (let j = 3 * k; j < 3 * k + 3; j++) {
            place[j] = mix(place[j], place2[j], q);
            cup[j] = mix(cup[j], cup2[j], q);
          }
        if (!whole && q > 0) wide[k] = mix(wide[k], wide2[k], q);
        const off = to === 'print' ? 1 - q : from === 'print' ? q : 1;
        const a = 3 * i * knots * 4 + 4 * k,
          b = a + knots * 4,
          c = b + knots * 4;
        cords[a] = place[3 * k];
        cords[a + 1] = place[3 * k + 1];
        cords[a + 2] = place[3 * k + 2];
        cords[a + 3] = wide[k];
        cords[b + 3] = off;
        cords[c] = cup[3 * k];
        cords[c + 1] = cup[3 * k + 1];
        cords[c + 2] = cup[3 * k + 2];
      }
      for (let k = 0; k < knots; k++) {
        const b = (3 * i + 1) * knots * 4 + 4 * k,
          p = 3 * min(k + 1, knots - 1),
          m = 3 * max(k - 1, 0);
        const x = place[p] - place[m],
          y = place[p + 1] - place[m + 1],
          z = place[p + 2] - place[m + 2],
          l = 1 / max(1e-6, hypot(x, y, z));
        cords[b] = x * l;
        cords[b + 1] = y * l;
        cords[b + 2] = z * l;
      }
    }
  }
}
