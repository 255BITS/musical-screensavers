// Where the large bells are, told to the small jellies so that they go round
// them. This follows animal() in medusa.js closely enough to keep clear of,
// from the same generators, without allocating. Plain geometry, nothing learned.
const { sin, max, min } = Math;
export const large = 14;
const smooth = (a, b, x) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const fract = (x) => x - Math.floor(x);

export function bigs(w, { duet, side, height, spacing, lag }) {
  const z = new Float32Array(8),
    A = new Float32Array(8),
    E = new Float32Array(8);
  const row = (block, i, out) => {
    const { latents } = w.atlas.blocks[block],
      { data: d, net } = latents,
      at = i * (d.length / latents.count),
      u = smooth(d[at + 16], d[at + 16] + d[at + 17], w.atlas.u.clock.value),
      c = w.atlas.chord;
    for (let k = 0; k < net.latent; k++) {
      const j = k < 4 ? k : (k - 2) % 4,
        push = (j === 0 ? c.x : j === 1 ? c.y : j === 2 ? c.z : c.w) * (k < 4 ? 1 : 0.76);
      z[k] = (1 - u) * d[at + k] + u * d[at + 8 + k] + push;
    }
    net.run(z, 0, out, 0);
  };
  return () => {
    const u = w.uniforms,
      s = w.time,
      move = u.movement.value.x,
      lift = u.lift.value,
      core = u.core.value,
      tuck = min(1, u.foretold.value.x),
      glow = u.foretold.value.w,
      aside = max(core.w, core.x);
    u.bigs.value.forEach((out, i) => {
      const n = i * 57 + 12;
      row(0, n & 2047, A);
      row(2, (n * 43) & 1023, E);
      const partner = duet && i === 1;
      let x = 0.53 * sin(0.41 * s + i * 3) + 0.38 * A[0] + 0.23 * move,
        y = 0.91 + 0.37 * sin(0.57 * s + i) + 0.21 * A[1] + 0.14 * lift,
        deep = 0.39 * sin(0.26 * s) + 0.56 * A[2],
        scale = 1.22;
      if (partner) {
        x = side * (spacing - 0.83) + 0.47 * sin(0.41 * s - lag) + 0.23 * move;
        y = 0.48 + height + 0.33 * sin(0.57 * s - lag) + 0.18 * lift;
        deep = -0.92 + 0.34 * sin(0.26 * s - lag);
        scale = 0.94;
      } else if (i > 0) {
        const far = -2.5 - 0.91 * i,
          half = (9.4 - far) * 0.375,
          low = -half - 2.4,
          high = half + 3.5,
          age = fract(0.618 * i + (0.266 * s) / (high - low));
        x += (i % 2 === 1 ? 1 : -1) * (3.82 + 4.1 * fract(0.117 * i) + 0.88 * A[7]);
        y += low + (high - low) * age;
        deep += far + 1.13 * E[1];
        scale = 0.56 + 0.34 * fract(i * 0.715) + 0.21 * A[6];
      }
      if (i === 0 && duet) x -= side * 1.01;
      y += scale * (1.15 * glow - 0.6 * tuck);
      if (i === 0) {
        x *= 1 - 0.75 * tuck;
        y += (0.35 - y) * 0.75 * tuck;
        const near = smooth(0, 0.6, core.x);
        x *= 1 - near;
        y += (core.y + 0.35 - y) * near;
        deep = deep * (1 - near) - 13 * core.w;
        y += 3.4 * core.w;
        scale += (core.z - scale) * near;
      } else {
        if (partner) {
          x += tuck * 2.3 * side + side * 3.2 * smooth(0, 0.5, aside);
          y += -1.1 * tuck + 1.6 * aside;
          deep += -6 * tuck - 6.5 * smooth(0.2, 1, aside);
          scale *= 1 - 0.25 * tuck;
        } else {
          y += 1.2 * aside;
          deep -= 6.5 * aside;
        }
      }
      // In the middle of the great bell the largest is where it belongs.
      out.set(x, y, deep, i === 0 ? scale * (1 - core.x) : scale);
    });
  };
}
