// How light the bath is at a place, worked out from the marbler's list of
// strokes as traceGLSL does for the picture, or 2 where it is an animal's ink: a
// place to write is chosen with it.
import { grounds } from './ebru-inks.js';
import { most } from './ebru.js';

const { exp, floor, hypot, cos, sin, sqrt, max, min } = Math;
const lum = (c) => (0.3 * ((c >> 16) & 255) + 0.6 * ((c >> 8) & 255) + 0.1 * (c & 255)) / 255;

export function bathLight(marbler) {
  const data = marbler.write(),
    count = marbler.ops.length,
    { inks, bath } = grounds[marbler.ink];
  const light = [...inks, bath].map(lum);
  return (x, y) => {
    for (let k = count - 1; k >= 0; k--) {
      const i = 4 * k,
        j = i + 4 * most;
      const [kind, u, v, s] = data.subarray(i, i + 4),
        [p, q, r, t] = data.subarray(j, j + 4);
      if (kind < 0.5) {
        const dx = x - u,
          dy = y - v,
          d = dx * dx + dy * dy;
        if (d < s * s) {
          // The ink of an animal.
          if (p > 7.5) return 2;
          const band = (1 - d / max(1e-6, s * s)) * r;
          return light[(floor(p + 0.5) + floor(band) * 3) & 3];
        }
        const back = sqrt(1 - (s * s) / d);
        x = u + dx * back;
        y = v + dy * back;
      } else if (kind < 1.5) {
        const n = v * x - u * y,
          along = x * u + y * v,
          tooth = (0.5 + 0.5 * cos(p * n + q)) ** r,
          far = min(1, max(0, (along - t + 0.03) / 0.19)),
          a = s * tooth * (1 - far * far * (3 - 2 * far));
        x -= u * a;
        y -= v * a;
      } else if (kind < 2.5) {
        const far = hypot(p, q);
        if (far < 1e-4) continue;
        const wx = p / far,
          wy = q / far,
          rx = x - u,
          ry = y - v,
          along = rx * wx + ry * wy,
          across = (rx * wy - ry * wx) / s,
          ahead = max(0, along) / s,
          back = min(1, max(0, -along / (2.2 * far + s))),
          a = exp(-across * across - ahead * ahead) * (1 - back * back * (3 - 2 * back));
        x -= p * a;
        y -= q * a;
      } else {
        const rx = x - u,
          ry = y - v,
          a = -p * exp((-3 * (rx * rx + ry * ry)) / (s * s));
        x = u + cos(a) * rx - sin(a) * ry;
        y = v + sin(a) * rx + cos(a) * ry;
      }
    }
    return light[4];
  };
}
