import { mix } from '../random.js';

// An integer lattice shared by the transition shader, the paper mask
// and the controls. Its arithmetic is exact at highp float precision.
// Cache it once on CPU so each octave needs just four indexed reads.
export const latticeGLSL = /* glsl */ `
float grain(vec2 cell){
  vec2 q=mod(cell,256.);
  float v=mod(q.x*37.+q.y*113.+q.x*q.y*17.,2048.);
  return mod(v*(v+53.)+q.x*19.+q.y*23.,2048.)/2048.;
}
float softNoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
    mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
}
float mist(vec2 p){
  mat2 m=mat2(.82,.572,-.572,.82);
  float f=.53*softNoise(p);
  p=m*p*2.03; f+=.26*softNoise(p);
  p=m*p*2.04; f+=.135*softNoise(p);
  p=m*p*2.08; f+=.075*softNoise(p);
  return f;
}
`;

let table;
export function grain(x, y) {
  const a = x & 255,
    b = y & 255;
  const v = (a * 37 + b * 113 + a * b * 17) & 2047;
  return ((v * (v + 53) + a * 19 + b * 23) & 2047) / 2048;
}

function softNoise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const a = i & 255,
    b = (i + 1) & 255,
    c = (j & 255) << 8,
    d = ((j + 1) & 255) << 8;
  const u = x - i,
    v = y - j;
  const t = u * u * (3 - 2 * u);
  return mix(mix(table[c | a], table[c | b], t), mix(table[d | a], table[d | b], t), v * v * (3 - 2 * v));
}

export function mist(x, y) {
  if (!table) {
    table = new Float32Array(256 * 256);
    for (let i = 0; i < table.length; i++) table[i] = grain(i, i >> 8);
  }
  let result = 0.53 * softNoise(x, y);
  for (let i = 0; i < 3; i++) {
    const factor = i === 0 ? 2.03 : i === 1 ? 2.04 : 2.08;
    const nx = (0.82 * x - 0.572 * y) * factor;
    y = (0.572 * x + 0.82 * y) * factor;
    x = nx;
    result += (i === 0 ? 0.26 : i === 1 ? 0.135 : 0.075) * softNoise(x, y);
  }
  return result;
}
