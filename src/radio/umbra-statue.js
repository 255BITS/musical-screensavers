const { sin, cos, hypot, min, max, PI, SQRT1_2 } = Math;

// A figure in the round. The gold is its body, and what each lamp sees of that
// body is cut out of card, so neither shadow is ever a picture of its own: turn
// the thing and both of them change.
//
// It is modeled as the audience sees it: u to the right, y up, d toward them.
// The lamps stand half a right angle to either side.
export class Statue {
  // `model(statue, state)` draws the same parts in the same order every time.
  constructor(model, state) {
    this.model = model;
    this.points = []; // u, y, d, radius
    this.tubes = []; // two points, a side the tube never runs along, weight
    this.skins = []; // three points, ink, stain
    this.learning = true;
    this.pose(state);
    this.learning = false;
    this.seen = [0, 1].map(() => new Float32Array(3 * this.count));
  }
  pose(state) {
    this.count = 0;
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    this.scale = 1;
    this.model(this, state);
    return this;
  }
  // Everything inside is moved to a place, nodded, turned and tipped (in
  // radians), and scaled.
  at([x, y, d], { turn = 0, nod = 0, tip = 0, scale = 1 }, draw) {
    const old = this.m,
      was = this.scale;
    const [a, b] = [cos(turn), sin(turn)],
      [p, q] = [cos(nod), sin(nod)],
      [r, s] = [cos(tip), sin(tip)];
    // First tipped to a side, then nodded forward, then turned about.
    const own = [
      a * r + b * q * s, -a * s + b * q * r, b * p,
      p * s, p * r, -q,
      -b * r + a * q * s, b * s + a * q * r, a * p,
    ];
    const m = Array(12);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++)
        m[3 * i + j] = scale * (old[3 * i] * own[j] + old[3 * i + 1] * own[3 + j] + old[3 * i + 2] * own[6 + j]);
      m[9 + i] = old[3 * i] * x + old[3 * i + 1] * y + old[3 * i + 2] * d + old[9 + i];
    }
    this.m = m;
    this.scale *= scale;
    draw();
    this.m = old;
    this.scale = was;
  }
  point(x, y, d, r = 0) {
    const { m } = this,
      p = (this.points[this.count] ??= [0, 0, 0, 0]);
    for (let i = 0; i < 3; i++) p[i] = m[3 * i] * x + m[3 * i + 1] * y + m[3 * i + 2] * d + m[9 + i];
    p[3] = r * this.scale;
    return this.count++;
  }
  // A round limb along points of (u, y, d, radius). More weight means more gold.
  // What is turned on a lathe has flat ends instead of round joints.
  limb(points, { steps = 5, weight = 1, side = [0.31, 0.22, 0.92], turned = false } = {}) {
    const n = points.length,
      from = this.count;
    let last = -1;
    for (let i = 0; i < n; i++) {
      const [a, b, c, e] = [points[max(0, i - 1)], points[i], points[min(n - 1, i + 1)], points[min(n - 1, i + 2)]];
      const many = i < n - 1 ? steps : 1;
      for (let k = 0; k < many; k++) {
        const t = k / steps;
        const on = (j) =>
          0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t * t * t);
        const now = this.point(on(0), on(1), on(2), max(0.002, b[3] + (c[3] - b[3]) * t));
        if (this.learning && last >= 0) this.tubes.push([last, now, side, weight, last === from, turned]);
        last = now;
      }
    }
  }
  // A thorn, a tooth, a claw: straight, from a root to a point.
  spike(a, b, r, weight = 1) {
    const from = this.point(...a, r),
      to = this.point(...b, 0.003);
    if (this.learning) this.tubes.push([from, to, [0.31, 0.22, 0.92], weight, true, false]);
  }
  // Skin between points, as triangles that name them.
  skin(points, faces, ink = 0.86, stain = 0, weight = 1) {
    const from = this.count;
    for (const p of points) this.point(...p);
    if (this.learning) for (const [a, b, c] of faces) this.skins.push([from + a, from + b, from + c, ink, stain, weight]);
  }

  // Give every shard its own spot of the body, large and small ones mixed.
  seats(shards) {
    const { points, tubes, skins } = this,
      sums = [];
    let sum = 0;
    for (const [a, b, , weight] of tubes) {
      const p = points[a],
        q = points[b];
      const long = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      sums.push((sum += weight * (long + 0.004) * (0.022 + p[3] + q[3])));
    }
    for (const [a, b, c, , , weight] of skins) {
      const [p, q, r] = [points[a], points[b], points[c]],
        u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
        v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      sums.push((sum += 0.42 * weight * hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])));
    }
    const start = shards[0].rank;
    return shards.map((shard, i) => {
      const need = ((start + i * 0.6180339887) % 1) * sum;
      let a = 0,
        b = sums.length - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        if (sums[m] > need) b = m;
        else a = m + 1;
      }
      let u = shard.a,
        v = shard.b;
      if (a < tubes.length) return { tube: tubes[a], along: u, c: cos(2 * PI * v), s: sin(2 * PI * v) };
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      return { skin: skins[a - tubes.length], u, v, face: i % 2 ? 1 : -1 };
    });
  }
  // When each piece takes its place, from 0 for the first to 1 for the last: along
  // the first `spine` points of the model if there is such a line, or else from the
  // middle outward.
  order(seats, spine) {
    const { points } = this,
      rank = seats.map((seat, i) => {
        const p = points[seat.tube ? seat.tube[seat.along < 0.5 ? 0 : 1] : seat.skin[0]];
        let best = 0,
          near = Infinity;
        if (spine)
          for (let j = 0; j < spine; j++) {
            const q = points[j],
              d = hypot(p[0] - q[0], p[1] - q[1], 2 * (p[2] - q[2]));
            if (d < near) [near, best] = [d, j];
          }
        else best = hypot(p[0], p[1], p[2]);
        return [best, i];
      });
    const out = new Float32Array(seats.length);
    rank.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    rank.forEach(([, i], k) => (out[i] = k / (seats.length - 1)));
    return out;
  }
  // out as from hang(), only that a scale is long and narrow, and way says which way
  // it lies: along its limb. normal gets the way each piece faces and, as its fourth
  // number, 1, or 2 where it is a burning eye.
  sit(seats, shards, out, normal, way) {
    const { points } = this;
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i],
        o = 6 * i,
        k = 4 * i;
      let u, y, d, nu, ny, nd, room,
        eye = 0,
        x0 = 0,
        x1 = 0,
        x2 = 0;
      if (seat.tube) {
        const [a, b, side] = seat.tube,
          p = points[a],
          q = points[b],
          f = seat.along,
          r = p[3] + (q[3] - p[3]) * f;
        x0 = q[0] - p[0];
        x1 = q[1] - p[1];
        x2 = q[2] - p[2];
        let l = 1 / (hypot(x0, x1, x2) + 1e-9);
        x0 *= l;
        x1 *= l;
        x2 *= l;
        let n0 = x1 * side[2] - x2 * side[1],
          n1 = x2 * side[0] - x0 * side[2],
          n2 = x0 * side[1] - x1 * side[0];
        l = 1 / (hypot(n0, n1, n2) + 1e-9);
        n0 *= l;
        n1 *= l;
        n2 *= l;
        nu = seat.c * n0 + seat.s * (x1 * n2 - x2 * n1);
        ny = seat.c * n1 + seat.s * (x2 * n0 - x0 * n2);
        nd = seat.c * n2 + seat.s * (x0 * n1 - x1 * n0);
        u = p[0] + (q[0] - p[0]) * f + 0.86 * r * nu;
        y = p[1] + (q[1] - p[1]) * f + 0.86 * r * ny;
        d = p[2] + (q[2] - p[2]) * f + 0.86 * r * nd;
        room = 0.036 + 0.7 * r;
      } else {
        const [a, b, c, , stain] = seat.skin,
          p = points[a],
          q = points[b],
          r = points[c],
          w = 1 - seat.u - seat.v;
        u = w * p[0] + seat.u * q[0] + seat.v * r[0];
        y = w * p[1] + seat.u * q[1] + seat.v * r[1];
        d = w * p[2] + seat.u * q[2] + seat.v * r[2];
        const u0 = q[0] - p[0], u1 = q[1] - p[1], u2 = q[2] - p[2];
        const v0 = r[0] - p[0], v1 = r[1] - p[1], v2 = r[2] - p[2];
        nu = u1 * v2 - u2 * v1;
        ny = u2 * v0 - u0 * v2;
        nd = u0 * v1 - u1 * v0;
        const l = seat.face / (hypot(nu, ny, nd) + 1e-9);
        nu *= l;
        ny *= l;
        nd *= l;
        eye = stain;
        room = stain ? 0.05 : 0.13;
      }
      out[o] = (u + d) * SQRT1_2;
      out[o + 1] = y;
      out[o + 2] = (d - u) * SQRT1_2;
      const size = min(room, 0.045 + (seat.skin ? 0.6 : 0.36) * shards[i].size);
      out[o + 3] = out[o + 5] = size * (seat.tube ? 1.45 : 1);
      out[o + 4] = size * (seat.tube ? 0.66 : 1);
      const n0 = (normal[k] = (nu + nd) * SQRT1_2),
        n1 = (normal[k + 1] = ny),
        n2 = (normal[k + 2] = (nd - nu) * SQRT1_2);
      normal[k + 3] = 1 + eye;
      if (!seat.tube) {
        way[i] = 40 * shards[i].rank;
        continue;
      }
      // The angle of the limb in the plane of the scale, counted as in hung().
      const t0 = (x0 + x2) * SQRT1_2,
        t2 = (x2 - x0) * SQRT1_2;
      const level = Math.abs(n1) < 0.8,
        e0 = level ? -n2 : 0,
        e1 = level ? 0 : n2,
        e2 = level ? n0 : -n1;
      const l = 1 / (hypot(e0, e1, e2) + 1e-9);
      way[i] = Math.atan2(
        l * (t0 * (n1 * e2 - n2 * e1) + x1 * (n2 * e0 - n0 * e2) + t2 * (n0 * e1 - n1 * e0)),
        l * (t0 * e0 + x1 * e1 + t2 * e2),
      );
    }
  }
  // Its outline as lamp `side` throws it, cut out of card.
  draw(pen, side, far) {
    const { points, tubes, skins } = this,
      seen = this.seen[side],
      sign = side ? -1 : 1;
    for (let i = 0; i < this.count; i++) {
      const [u, y, d, r] = points[i];
      const across = (u + sign * d) * SQRT1_2,
        deep = (d - sign * u) * SQRT1_2,
        k = far / (far - deep);
      seen[3 * i] = across * k;
      seen[3 * i + 1] = y * k;
      seen[3 * i + 2] = r * k;
    }
    const at = (i) => [seen[3 * i], seen[3 * i + 1]];
    for (const [a, b, c, ink, stain] of skins) if (!stain) pen.with(ink, () => pen.triangle(at(a), at(b), at(c)));
    for (const [a, b, , , first, turned] of tubes) {
      const [x, y] = at(a),
        [p, q] = at(b),
        r = seen[3 * a + 2],
        s = seen[3 * b + 2],
        l = 1 / (hypot(p - x, q - y) + 1e-6);
      const m = -(q - y) * l,
        n = (p - x) * l;
      const e = [x + m * r, y + n * r],
        f = [x - m * r, y - n * r];
      if (s < 0.005) pen.triangle(e, f, [p, q]);
      else {
        const g = [p + m * s, q + n * s];
        pen.triangle(e, f, g);
        pen.triangle(g, f, [p - m * s, q - n * s]);
        // A joint is round. Eight corners are enough where it is small.
        if (s > 0.012 && !turned) this.joint(pen, p, q, s);
      }
      if (r > 0.012 && first && !turned) this.joint(pen, x, y, r);
    }
    // The eyes let the light of the lamp through red.
    for (const [a, b, c, , stain] of skins) if (stain) pen.with(1, () => pen.triangle(at(a), at(b), at(c)), stain);
  }
  joint(pen, x, y, r) {
    const n = r > 0.06 ? 12 : 8;
    let old = [x + r, y];
    const first = old;
    for (let i = 1; i < n; i++) {
      const now = [x + r * cos((2 * PI * i) / n), y + r * sin((2 * PI * i) / n)];
      if (i > 1) pen.triangle(first, old, now);
      old = now;
    }
  }
}

