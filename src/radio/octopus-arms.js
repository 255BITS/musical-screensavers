import { smooth, mix } from '../random.js';
import { knots, print } from './octopus-body.js';
import { LENGTH, aside, grip, seat } from './octopus-walk.js';
import { onClay, radiusAt, bore, tall } from './octopus-pots.js';

const { sin, cos, hypot, min, max, abs, sign, sqrt, floor, round, atan2, PI } = Math;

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
    this.points = new Float32Array(3 * 12);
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
  // Fired clay does not give. What would go through the pot slides round it.
  // out: the free arms that have not been told to go in.
  clear(place, wide, kind, much) {
    for (let k = 0; k < knots; k++) {
      const at = 3 * k,
        y = place[at + 1];
      const room = (radiusAt(kind, min(y, tall)) + 0.75 * wide[k]) * smooth(tall + 0.25, tall - 0.05, y);
      const l = hypot(place[at], place[at + 2]),
        o = l - room,
        f = mix(1, (room + 0.5 * (o + Math.sqrt(o * o + 0.001))) / max(l, 0.001), much);
      place[at] *= f;
      place[at + 2] *= f;
    }
  }
  // Over the lip the cups are always on the side of the clay.
  hang(i, cup) {
    const a = ((i + 0.5) * PI) / 4;
    for (let k = 0; k < 0.3 * knots; k++) {
      const u = k / (knots - 1),
        b = PI * smooth(0, 0.27, u);
      cup[3 * k] = cos(b) * cos(a);
      cup[3 * k + 1] = -sin(b);
      cup[3 * k + 2] = cos(b) * sin(a);
    }
  }
  // Paid out of the mouth of the pot, tip first, like rope: point k of the arm
  // follows the course that the tip has taken, and none of it stretches.
  pour(place, cup, wide, e) {
    const { place2, cup2, wide2 } = this;
    const starts = smooth(0, 0.15, e);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1) - 1 + smooth(0, 1, e),
        x = max(0, u) * (knots - 1),
        i = min(knots - 2, Math.floor(x)),
        f = x - i;
      for (let j = 0; j < 3; j++) {
        const sunk = j === 1 ? min(0, u) * 1.9 : 0;
        place[3 * k + j] = mix(
          place[3 * k + j],
          mix(place2[3 * i + j], place2[3 * i + 3 + j], f) + sunk,
          starts,
        );
        cup[3 * k + j] = mix(cup[3 * k + j], mix(cup2[3 * i + j], cup2[3 * i + 3 + j], f), starts);
      }
      wide[k] = mix(wide[k], wide2[k], starts);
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
      cup[3 * k + 1] = mix(0.3, 0.95 + 0.1 * sin(2.3 * i), face);
      cup[3 * k + 2] = mix(1, 0.6, face);
      wide[k] = mix(0.062, 0.026, u) * mix(1, 0.8, g);
    }
  }
  // Out over the lip and down to the sand: the pot has legs now. The free part
  // of each arm goes through the shape of a recorded octopus' arm at that part
  // of its step: it stands on a place short of its end, and the end curls.
  carry(i, place, cup, wide, s) {
    const { walk } = s,
      { octopus } = walk,
      a = seat(i),
      ca = cos(a),
      sa = sin(a),
      out = this.points,
      { stations } = octopus,
      at = stations.length, // the foot
      foot = walk.at(i, s.gait).slice(),
      phase = foot[2],
      lean = s.tilt ?? 0,
      cl = cos(lean),
      sl = sin(lean),
      // The sand, as seen from the pot, which hangs and sinks over it.
      sand = -s.lift - (s.bounce ?? 0),
      lip = radiusAt(s.kind, tall),
      belly = radiusAt(s.kind, grip) + 0.07,
      // The root of the free part goes with the clay.
      x0 = cl * belly * ca - sl * grip,
      y0 = cl * grip + sl * belly * ca,
      z0 = belly * sa,
      fx = foot[0],
      fy = sand + 0.075 + foot[1],
      fz = aside(i, radiusAt(s.kind, grip)) + sign(sa) * foot[4];
    // Painted from the root to the foot, bent as much as it takes to join root
    // and foot here.
    const root = 2 * octopus.rooted,
      ex = fx - x0 - LENGTH * octopus.value(i, root, phase),
      ey = fy - y0 - LENGTH * octopus.value(i, root + 1, phase),
      reach = hypot(fx - x0, fy - y0, fz - z0),
      // What the arm does not need to reach the foot bows out under the load.
      slack = sqrt(max(0, 1.95 ** 2 - reach * reach)),
      feels = walk.state(i, s.gait).feels ?? 0,
      others = walk.others(s.gait);
    out[0] = x0;
    out[1] = y0;
    out[2] = z0;
    for (let k = 1; k <= at; k++) {
      const x = octopus.value(i, 2 * k - 2, phase),
        y = octopus.value(i, 2 * k - 1, phase),
        u = 1 + stations[k - 1],
        o = 3 * k,
        bow = 0.68 * slack * sin(PI * u) * (1 - u); // high, like an elbow
      out[o] = x0 + LENGTH * x + ex * u + bow * ca * 0.55;
      out[o + 1] = y0 + LENGTH * y + ey * u + 0.12 * bow;
      out[o + 2] = mix(z0, fz, u) + bow * sa;
      if (feels) {
        // An arm that feels its way has bends running down it to the tip.
        const wave = 0.2 * feels * sin(PI * min(1, 0.85 * u));
        out[o + 1] += wave * sin(2.9 * s.gait - 3.2 * u + i);
        out[o + 2] += wave * sin(1.9 * s.gait - 2.8 * u);
      }
    }
    const count = this.end(i, s, at, sand, others);
    // From here on in the space of the pot, which leans.
    for (let k = 0; k < count; k++) {
      const x = out[3 * k],
        y = out[3 * k + 1];
      out[3 * k] = cl * x + sl * y;
      out[3 * k + 1] = cl * y - sl * x;
      // Nothing soft goes through fired clay.
      const h = out[3 * k + 1],
        // under the pot there is room again
        room = (radiusAt(s.kind, max(0, h)) + 0.09) * smooth(-0.4, 0, h),
        r = hypot(out[3 * k], out[3 * k + 2]);
      if (r < room) {
        out[3 * k] *= room / max(r, 0.01);
        out[3 * k + 2] *= room / max(r, 0.01);
      }
    }
    const from = 51 / 96, // where it leaves the clay
      stand = 75 / 96, // and its foot
      turns = count - 1,
      // Drawn long it gets thin, pushed together it swells.
      thick = min(1.3, max(0.78, sqrt(1.75 / max(0.6, reach)))) * (foot[3] ? 1.04 : 0.96);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1);
      let w = 0.125 * (1 - u) ** 0.5 + 0.012;
      if (u < from) {
        let r, y, ox, oy;
        if (u < 0.2) {
          const t = u / 0.2,
            b = PI * (1 - t);
          r = 0.1 + (lip + 0.06 - 0.1) * (0.5 + 0.5 * cos(b)) + 0.02;
          y = tall - 0.22 + 0.34 * sin((PI * t) / 1.55) + w * 0.6;
          ox = mix(0.2, 0.9, t);
          oy = mix(-1, -0.4, t);
        } else {
          const t = (u - 0.2) / (from - 0.2);
          y = mix(tall - 0.02, grip, t);
          r = max(radiusAt(s.kind, y), mix(lip, 0.75, smooth(0, 0.35, t))) + w * 0.92;
          ox = -1;
          oy = 0;
        }
        place[3 * k] = r * ca;
        place[3 * k + 1] = y;
        place[3 * k + 2] = r * sa;
        cup[3 * k] = ox * ca;
        cup[3 * k + 1] = oy;
        cup[3 * k + 2] = ox * sa;
      } else {
        const x =
            u < stand ? (at * (u - from)) / (stand - from) : at + ((turns - at) * (u - stand)) / (1 - stand),
          j = min(turns - 1, floor(x)),
          t = x - j;
        w *= mix(1, thick, smooth(from, from + 0.12, u));
        for (let q = 0; q < 3; q++) {
          const p0 = out[3 * max(0, j - 1) + q],
            p1 = out[3 * j + q],
            p2 = out[3 * j + 3 + q],
            p3 = out[3 * min(turns, j + 2) + q];
          place[3 * k + q] =
            p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
        }
        // The cups look at the clay, then at the sand, and on the curl to the inside.
        const down = smooth(0.3, at, x);
        cup[3 * k] = mix(-ca, 0, down);
        cup[3 * k + 1] = mix(0, -1, down);
        cup[3 * k + 2] = mix(-sa, 0, down);
      }
      wide[k] = w;
    }
    // No corners in a boneless arm, but its foot stays where it stands.
    const line = this.line,
      kf = round(stand * (knots - 1));
    for (let j = 0; j < 3; j++) {
      const held = place[3 * kf + j];
      for (let turn = 0; turn < 4; turn++) {
        for (let k = 0; k < knots; k++) line[k] = place[3 * k + j];
        for (let k = 1; k < knots - 1; k++) {
          let sum = 0;
          const n = min(3, knots - 1 - k);
          for (let q = -n; q <= n; q++) sum += line[max(0, k + q)];
          place[3 * k + j] = sum / (2 * n + 1);
        }
      }
      const off = held - place[3 * kf + j];
      for (let k = 0; k < knots; k++) place[3 * k + j] += off * smooth(kf - 16, kf, k);
    }
    for (let k = floor(from * knots); k < knots; k++) {
      const h = place[3 * k + 1],
        room = (radiusAt(s.kind, max(0, min(tall, h))) + 0.8 * wide[k]) * smooth(-0.4, 0, h),
        r = hypot(place[3 * k], place[3 * k + 2]),
        f = max(1, room / max(r, 0.01));
      place[3 * k] *= f;
      place[3 * k + 2] *= f;
    }
    if (s.way?.[i][1] === 'funnel') this.haul(i, place, cup, wide, s);
  }
  // The arm past its foot: pieces of one length, each turned a little further, so
  // it can roll up or lie down but never fold. What the foot does runs out along
  // it, the tip last: it peels off the sand and trails.
  end(i, s, at, sand, others) {
    const { walk } = s,
      { points: out } = this,
      long = 0.2,
      count = 6,
      foot = 3 * at,
      aside = (i > 1 && i < 6 ? 1 : -1) * (i < 4 ? 1 : -1),
      feels = walk.state(i, s.gait).feels ?? 0;
    // How the arm comes down to the foot, seen along the free end.
    const [az] = walk.lies(i, s.gait);
    // It is laid down on its foot, not stood on it like a stick.
    out[foot - 3] = mix(out[foot - 3], out[foot] - 0.3 * cos(az), 0.4);
    out[foot - 2] = mix(out[foot - 2], out[foot + 1] + 0.24, 0.4);
    out[foot - 1] = mix(out[foot - 1], out[foot + 2] - 0.3 * sin(az), 0.4);
    const tx = out[foot] - out[foot - 3],
      ty = out[foot + 1] - out[foot - 2],
      tz = out[foot + 2] - out[foot - 1],
      // (always a little down, so that it has no top to tip over)
      comes = max(-1.9, atan2(min(ty - 0.05, -0.08), tx * cos(az) + tz * sin(az))),
      // what of its way goes across that
      across = (tz * cos(az) - tx * sin(az)) / hypot(tx, ty, tz, 0.01);
    let was = comes;
    for (let j = 1; j <= count; j++) {
      const late = s.gait - 0.05 * j,
        [heads, first, second, speed] = walk.lies(i, late),
        o = foot + 3 * j,
        // The recorded bends: the first at the foot, the second a quarter of an
        // arm on. The rest was not tracked and goes on rolling, less and less.
        rolled = first * min(1, 0.7 * j) + second * [0, 0.35, 1, 1.4, 1.7, 1.9][j - 1],
        wave = feels * j * 0.13,
        most = j > 1 ? 0.52 : 0.8, // an arm bends only so much in one place
        side = [0.6, 0.25, 0.08, 0, 0, 0][j - 1] * across;
      let up = min(2.7, comes + rolled + wave * sin(2.9 * late - 0.8 * j + i)),
        turn = heads + 1.2 * wave * sin(1.9 * late - 0.7 * j);
      // The sand is in the way of an arm that lies on it: it turns aside instead.
      const low = sand + 0.055 + 0.03 * j,
        least = Math.asin(max(-1, min(0.9, (low - out[o - 2]) / long))),
        over = least - up,
        lies = max(0, 0.5 * (over + sqrt(over * over + 0.02)));
      up = was += most * Math.tanh((up + lies - was) / most);
      turn += aside * 0.13 * j * min(1, lies);
      let dx = cos(up) * cos(turn) - side * sin(az) - 0.09 * speed,
        dy = sin(up),
        dz = cos(up) * sin(turn) + side * cos(az);
      // Past a pot that stands there it goes along the clay.
      for (const x of others) {
        const px = out[o - 3] - x,
          pz = out[o - 1],
          far = hypot(px, pz),
          room = radiusAt(1, max(0, min(tall, out[o - 2] - sand))) + 0.13,
          near = smooth(room + 0.45, room, far),
          into = -(dx * px + dz * pz) / far;
        if (near > 0 && into > 0) {
          dx += (near * into * px) / far;
          dz += (near * into * pz) / far;
        }
      }
      const size = long / max(0.3, hypot(dx, dy, dz));
      out[o] = out[o - 3] + dx * size;
      out[o + 1] = max(low - 0.02, out[o - 2] + dy * size);
      out[o + 2] = out[o - 1] + dz * size;
    }
    return at + 1 + count;
  }
  // Pulled in over the lip, root first, along the course it lies on: fired clay
  // lets nothing through.
  haul(i, place, cup, wide, s) {
    const { place2, cup2, wide2 } = this,
      gone = 1.12 * smooth(0, 0.85, s.k[i]),
      a = seat(i);
    place2.set(place);
    cup2.set(cup);
    wide2.set(wide);
    for (let k = 0; k < knots; k++) {
      const u = k / (knots - 1) - gone,
        x = max(0, u) * (knots - 1),
        n = min(knots - 2, floor(x)),
        f = x - n,
        deep = max(0, -u);
      for (let j = 0; j < 3; j++) {
        place[3 * k + j] = mix(place2[3 * n + j], place2[3 * n + 3 + j], f);
        cup[3 * k + j] = mix(cup2[3 * n + j], cup2[3 * n + 3 + j], f);
      }
      place[3 * k] += 0.12 * deep * cos(a);
      place[3 * k + 1] = max(0.2, place[3 * k + 1] - 1.75 * deep);
      place[3 * k + 2] += 0.12 * deep * sin(a);
      wide[k] = min(wide2[k], mix(wide2[n], wide2[n + 1], f)) * mix(1, 0.6, smooth(0, 0.1, deep));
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
        // The curl begins where the arm has come to, without a corner.
        x += -0.14 + r * cos(b);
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
      if (to === 'carry') this.hang(i, whole ? cup : cup2);
      else if (from === 'carry') this.hang(i, cup);
      if (s.reach > 0 && i === 7) this.press(i, place, cup, wide, s);
      const leaf = from === 'print' || to === 'print';
      const pours = !whole && to === 'carry' && from === 'bloom';
      if (pours) this.pour(place, cup, wide, k1);
      for (let k = 0; k < knots; k++) {
        const u = k / (knots - 1);
        // An arm comes off the clay with its tip first.
        let q = whole
          ? 1
          : from === 'carry' && to === 'funnel'
            ? smooth(0.85, 1, k1)
            : leaf
              ? smooth(0, 1, to === 'print' ? 1 - (1 - k1) * 1.9 + 0.9 * u : k1 * 1.9 - 0.9 * (1 - u))
              : smooth(0, 1, k1 * 1.5 - 0.5 * u);
        if (leaf && !whole)
          q = to === 'print' ? max(q * smooth(0, 0.2, u), 1 - s.q) : max(q * smooth(0, 0.25, u), s.q);
        if (!whole && q > 0 && !pours)
          for (let j = 3 * k; j < 3 * k + 3; j++) {
            place[j] = mix(place[j], place2[j], q);
            cup[j] = mix(cup[j], cup2[j], q);
          }
        if (!whole && q > 0 && !pours) wide[k] = mix(wide[k], wide2[k], q);
        const off = to === 'print' ? 1 - q : from === 'print' ? q : 1;
        const b = (3 * i + 1) * knots * 4 + 4 * k;
        cords[b + 3] = off;
      }
      // Free arms go round the pot; an arm that holds it is pressed flat and wide.
      const inside = max(s.squeeze, from === 'funnel' || to === 'funnel' ? 1 : 0);
      if (inside < 1 && (whole ? to !== 'print' : leaf))
        this.clear(place, wide, s.kind, leaf && !whole ? min(1, 3 * k1) * (1 - inside) : 1 - inside);
      const grip = to === 'carry' ? (whole ? 1 : smooth(0.3, 1, k1)) : from === 'carry' ? 1 - k1 : 0;
      for (let k = 0; k < knots; k++) {
        const u = k / (knots - 1);
        const a = 3 * i * knots * 4 + 4 * k,
          c = a + 2 * knots * 4;
        wide[k] *= 1 + 0.42 * grip * smooth(0.93, 0.6, u);
        cords[a] = place[3 * k];
        cords[a + 1] = place[3 * k + 1];
        cords[a + 2] = place[3 * k + 2];
        cords[a + 3] = wide[k];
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
