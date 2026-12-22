import { smooth } from '../random.js';

// Three potters: Minoan clay, blue and white porcelain, black-figure ware.
// Height and radius of each outline from the foot to the lip.
const outlines = [
  [
    0, 0.44, 0.07, 0.52, 0.5, 0.86, 1.1, 1.15, 1.62, 1.04, 1.95, 0.68, 2.15, 0.36, 2.3, 0.3, 2.41, 0.35, 2.5,
    0.46,
  ],
  [
    0, 0.6, 0.06, 0.63, 0.4, 0.74, 0.95, 1.03, 1.45, 1.14, 1.8, 1.03, 2.07, 0.62, 2.22, 0.31, 2.36, 0.29, 2.5,
    0.42,
  ],
  [
    0, 0.52, 0.09, 0.42, 0.34, 0.55, 0.9, 1.0, 1.4, 1.13, 1.77, 1.0, 2.04, 0.6, 2.2, 0.33, 2.38, 0.31, 2.5,
    0.45,
  ],
];
export const kinds = outlines.length;
export const tall = 2.5;
const steps = 65;

// A smooth line through the points, equally spaced in height.
export const profiles = outlines.map((points) => {
  const at = (i) => {
    const k = Math.max(0, Math.min(points.length / 2 - 1, i));
    return [points[2 * k], points[2 * k + 1]];
  };
  const slope = (i) => {
    const [a, p] = at(i - 1),
      [b, q] = at(i + 1);
    return (q - p) / (b - a);
  };
  return Float32Array.from({ length: steps }, (_, n) => {
    const y = (tall * n) / (steps - 1);
    let i = 0;
    while (i < points.length / 2 - 2 && at(i + 1)[0] < y) i++;
    const [a, p] = at(i),
      [b, q] = at(i + 1),
      h = b - a,
      t = (y - a) / h;
    return (
      (1 + 2 * t) * (1 - t) ** 2 * p +
      t * (1 - t) ** 2 * h * slope(i) +
      t * t * (3 - 2 * t) * q +
      t * t * (t - 1) * h * slope(i + 1)
    );
  });
});
export function radiusAt(kind, y) {
  const line = profiles[kind],
    x = Math.max(0, Math.min(0.9999, y / tall)) * (steps - 1),
    i = Math.floor(x);
  return line[i] + (line[i + 1] - line[i]) * (x - i);
}
// How wide the painted world is: s runs around the pot at its belly.
export const girth = 1.12;
// A point of the picture, z off the clay, in the space of the pot. Writes the
// way out of the clay as well.
export function onClay(kind, s, y, z, out, at, way, to) {
  const a = s / girth,
    r = radiusAt(kind, y),
    lean = (radiusAt(kind, y + 0.05) - radiusAt(kind, y - 0.05)) / 0.1;
  const l = 1 / Math.hypot(1, lean),
    nx = l * Math.sin(a),
    nz = l * Math.cos(a),
    ny = -lean * l;
  out[at] = r * Math.sin(a) + z * nx;
  out[at + 1] = y + z * ny;
  out[at + 2] = r * Math.cos(a) + z * nz;
  way[to] = nx;
  way[to + 1] = ny;
  way[to + 2] = nz;
}
// Inside, where something soft has to squeeze through.
export const bore = (kind, y) =>
  y > tall ? 9 * smooth(tall, tall + 0.5, y) + radiusAt(kind, tall) - 0.05 : radiusAt(kind, y) - 0.05;

export const claysGLSL = /* glsl */ `
const float clays[${kinds * steps}]=float[${kinds * steps}](${profiles.map((p) => [...p].map((r) => r.toFixed(4)).join()).join()});
float clayR(int kind,float y){
  float x=clamp(y/${tall.toFixed(1)},0.,.9999)*${steps - 1}.;
  int i=int(x),k=kind*${steps}+i;
  return mix(clays[k],clays[k+1],x-float(i));
}
vec3 onClay(int kind,vec3 q,out vec3 way){
  float a=q.x/${girth};
  float lean=(clayR(kind,q.y+.05)-clayR(kind,q.y-.05))*10.;
  way=normalize(vec3(sin(a),-lean,cos(a)));
  float r=clayR(kind,q.y);
  return vec3(r*sin(a),q.y,r*cos(a))+q.z*way;
}
`;
