// Each point is a different part of the quadratic family. Stay at one
// parameter for a whole piece. Moving c even slightly at high magnification
// shakes the filaments. Let the director move the lens instead.
export const spirals = [
  [-0.203, 0.79, 3],
  [0.278, 0.568, 4],
  [-0.038, 0.778, 3],
  [0.322, 0.525, 4],
  [0.387, 0.442, 5],
  [-0.21, 0.717, 3],
  [0.305, 0.59, 4],
  [-0.08, 0.813, 3],
];

export function spiral(design) {
  const v = 0.5 + 0.39 * design[4] + 0.27 * design[10] + 0.18 * design[1];
  return spirals[Math.max(0, Math.min(spirals.length - 1, Math.floor(v * spirals.length)))];
}

// For f(z)=z²+c the chosen repelling fixed point is a=(1-sqrt(1-4c))/2.
// Work in displacements from a. One step then becomes D(p)=p*(2a+p),
// even when p is so small that a+p would round to a. After k steps the
// linear part has made almost a full turn. Keep only the residual twist.
export function orbit([re, im, k]) {
  const x = 1 - 4 * re,
    r = Math.hypot(x, 4 * im);
  const u = 1 - Math.sqrt((r + x) / 2),
    v = Math.sqrt((r - x) / 2);
  return { u, v, k, zoom: k * Math.log(Math.hypot(u, v)), twist: k * Math.atan2(v, u) - 2 * Math.PI };
}

// The end of a dive is p. The beginning is D^k(p), on exactly the same
// orbit. Transport the inward velocity through those same k iterations
// and use cubic Hermite interpolation to match position AND speed. This
// is a change of coordinates, not a dissolve between two fractal images.
export function dive(o, t, x, y, out) {
  const { u, v, k, zoom, twist } = o;
  let a = x,
    b = y,
    dx = twist * y - zoom * x,
    dy = -twist * x - zoom * y;
  const s = t * t * (3 - 2 * t),
    h = t * (1 - t);
  const left = x * s - h * t * dx,
    top = y * s - h * t * dy;
  for (let j = 0; j < k; j++) {
    const dd = (u + 2 * a) * dx - (v + 2 * b) * dy;
    dy = (u + 2 * a) * dy + (v + 2 * b) * dx;
    dx = dd;
    const f = (u + a) * a - (v + b) * b;
    b = (v + b) * a + (u + a) * b;
    a = f;
  }
  out[0] = left + (1 - s) * a + h * (1 - t) * dx;
  out[1] = top + (1 - s) * b + h * (1 - t) * dy;
  return out;
}
