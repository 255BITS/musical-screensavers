import * as T from 'three';
import { clamp, mix, TAU } from '../random.js';

// Three strips of film for the walls of the tunnel: a hare for the land, a crane
// for the sky and a carp for the water. Each frame is drawn from a few tapered
// limbs as a distance field, so it stays sharp close to the camera.
export const frames = 16;
const wide = 128,
  tall = 64;
// One frame shows x from -1.28 to 1.28 and y from -0.64 to 0.64.
const reach = 1.28;

const lerp = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
const wave = (t) => Math.sin(TAU * t);
const fold = (t) => t - Math.floor(t);

// Reach a foot from a hip with two bones. bend tells to which side the knee goes.
function limb(hip, foot, upper, lower, bend) {
  const dx = foot[0] - hip[0],
    dy = foot[1] - hip[1];
  const d = Math.min(Math.hypot(dx, dy), (upper + lower) * 0.995);
  const along = (upper ** 2 - lower ** 2 + d * d) / (2 * d);
  const out = bend * Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const c = dx / (Math.hypot(dx, dy) || 1),
    s = dy / (Math.hypot(dx, dy) || 1);
  return [
    [hip[0] + c * along - s * out, hip[1] + s * along + c * out],
    [hip[0] + c * d, hip[1] + s * d],
  ];
}
// A paw pushes back along the ground for a part of the cycle and swings
// forward through the air for the rest.
function step(t, from, to, ground, lift, push = 0.42) {
  const k = fold(t);
  if (k < push) return [mix(from, to, k / push), ground];
  const q = (k - push) / (1 - push),
    e = q * q * (3 - 2 * q);
  return [mix(to, from, e), ground + lift * Math.sin(Math.PI * q) ** 0.8];
}

function hare(t) {
  // 1 in the long leap, -1 when it is gathered with the hind feet in front.
  const long = Math.cos(TAU * t),
    up = 0.05 * Math.cos(TAU * t);
  const hip = [-0.36 - 0.13 * long, -0.02 + up + 0.05 * wave(t)],
    chest = [0.28 + 0.13 * long, 0 + up - 0.05 * wave(t)],
    back = [-0.05, 0.07 - 0.05 * long + up];
  const head = [chest[0] + 0.3, chest[1] + 0.2 + 0.02 * wave(t)];
  const parts = [
    [hip, back, 0.185, 0.165],
    [back, chest, 0.16, 0.155],
    [chest, head, 0.13, 0.085],
    [head, [head[0] + 0.12, head[1] - 0.035], 0.095, 0.055],
    [[hip[0] - 0.18, hip[1] + 0.13], [hip[0] - 0.25, hip[1] + 0.2], 0.062, 0.05],
  ];
  const thin = [];
  for (const [k, away] of [
    [0, 0],
    [0.07, 0.05],
  ]) {
    const ear = [head[0] - 0.05 - away, head[1] + 0.06];
    const tip = [ear[0] - 0.23 - 0.07 * long - 0.4 * away, ear[1] + 0.25 - 0.09 * long - away];
    thin.push([ear, lerp(ear, tip, 0.55), 0.028, 0.042], [lerp(ear, tip, 0.55), tip, 0.042, 0.012]);
    const paw = step(t + 0.94 + k, 0.92, 0.12, -0.5, 0.24, 0.36);
    const shoulder = [chest[0] + 0.02, chest[1] - 0.06];
    const [elbow, wrist] = limb(shoulder, [paw[0] - 0.03, paw[1] + 0.05], 0.25, 0.32, -1);
    thin.push([shoulder, elbow, 0.075, 0.045], [elbow, wrist, 0.045, 0.027], [wrist, paw, 0.028, 0.026]);
    const foot = step(t + 0.4 + k, 0.24, -0.92, -0.5, 0.26, 0.42);
    const heel = [foot[0] - 0.17, foot[1] + 0.09];
    const [knee, hock] = limb([hip[0] + 0.02, hip[1] - 0.05], heel, 0.27, 0.3, 1);
    thin.push([hip, knee, 0.15, 0.075], [knee, hock, 0.07, 0.033], [hock, foot, 0.034, 0.026]);
  }
  return { parts, thin, soft: 0.09, eye: [head[0] + 0.05, head[1] + 0.02] };
}

function crane(t) {
  const flap = wave(t),
    y = -0.02 - 0.05 * wave(t - 0.08);
  const chest = [0.12, y],
    tail = [-0.4, y + 0.02];
  const head = [0.86, y + 0.13 - 0.02 * flap];
  const parts = [
    [chest, tail, 0.115, 0.04],
    [chest, [0.42, y + 0.02], 0.09, 0.04],
    [[0.42, y + 0.02], [0.68, y + 0.12], 0.036, 0.028],
    [[0.68, y + 0.12], head, 0.028, 0.045],
    [head, [head[0] + 0.2, head[1] - 0.035], 0.03, 0.006],
  ];
  const thin = [
    [[-0.34, y - 0.01], [-1.02, y - 0.03 + 0.02 * flap], 0.018, 0.012],
    [[-0.34, y + 0.01], [-0.98, y + 0.02 + 0.02 * wave(t - 0.1)], 0.018, 0.012],
  ];
  // The far wing first, a little behind. The hand follows the arm.
  for (const [late, dx, size] of [
    [0.03, 0.12, 0.88],
    [0, 0, 1],
  ]) {
    const a = 0.16 + 0.82 * wave(t - late),
      b = 0.1 + 1.12 * wave(t - late - 0.13);
    const root = [0.14 + dx, y + 0.05];
    const elbow = [root[0] + 0.02 - 0.06 * Math.abs(a), root[1] + 0.3 * size * Math.sin(a) + 0.03];
    const tip = [elbow[0] - 0.3 - 0.08 * Math.cos(b), elbow[1] + 0.42 * size * Math.sin(b)];
    thin.push([root, elbow, 0.05, 0.04], [elbow, tip, 0.045, 0.012]);
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      const from = lerp(root, elbow, k),
        end = lerp([-0.22, y + 0.1 + 0.05 * a], [tip[0] + 0.02, tip[1]], k ** 1.2);
      thin.push([from, lerp(from, end, 0.92), 0.045, 0.022]);
      const quill = lerp(elbow, tip, k);
      thin.push([quill, [quill[0] - 0.28 + 0.16 * k, quill[1] - 0.05 * Math.sin(b)], 0.036, 0.012]);
    }
  }
  return { parts, thin, soft: 0.05, eye: [head[0] + 0.012, head[1] + 0.012] };
}

function carp(t) {
  const spine = (k) => [0.78 - 1.36 * k, 0.17 * (0.12 + k * k) * wave(t - 0.62 * k + 0.1)];
  const girth = (k) =>
    0.045 + 0.2 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.8 * k ** 0.8)) ** 1.2 * (1 - 0.45 * k);
  const parts = [];
  for (let i = 0; i < 8; i++)
    parts.push([spine(i / 8), spine((i + 1) / 8), girth(i / 8), girth((i + 1) / 8)]);
  const end = spine(1),
    way = 0.35 * wave(t - 0.72);
  const thin = [];
  for (let i = 0; i < 9; i++) {
    const a = mix(-0.76, 0.76, i / 8),
      l = 0.33 + 0.2 * a * a;
    thin.push([end, [end[0] - l * Math.cos(a), end[1] + l * Math.sin(a + way)], 0.03, 0.034]);
    const k = 0.26 + 0.05 * i,
      top = spine(k);
    thin.push([
      [top[0], top[1] + girth(k) * 0.8],
      [top[0] - 0.17, top[1] + girth(k) + 0.17 - 0.016 * i + 0.02 * wave(t - k)],
      0.036,
      0.02,
    ]);
  }
  for (const [k, l] of [
    [0.26, 0.3],
    [0.62, 0.2],
  ]) {
    const low = spine(k),
      a = 0.75 + 0.3 * wave(t + k);
    for (let i = 0; i < 3; i++)
      thin.push([
        [low[0], low[1] - girth(k) * 0.7],
        [low[0] - l * Math.cos(a - 0.2 * i), low[1] - girth(k) * 0.7 - l * Math.sin(a - 0.2 * i)],
        0.035,
        0.014,
      ]);
  }
  const nose = spine(0);
  return { parts, thin, soft: 0.06, eye: [nose[0] - 0.06, nose[1] + 0.045] };
}

// Red: distance to the outline. Green: distance to the parts of the trunk alone,
// which gives the light on the body something to turn around.
const far = 0.17;
export function drawStrip() {
  const width = wide * frames,
    height = tall * 3;
  const data = new Uint8Array(width * height * 4);
  const field = new Float32Array(wide * tall),
    trunk = new Float32Array(wide * tall);
  const dot = (2 * reach) / wide;
  const code = (d) => 255 * clamp(0.5 - d / 0.32);
  // Add one tapered limb, only where it can matter.
  function add([a, b, ra, rb], soft) {
    const edge = Math.max(ra, rb) + far,
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      over = 1 / (dx * dx + dy * dy + 1e-9);
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - edge + reach) / dot)),
      i1 = Math.min(wide, Math.ceil((Math.max(a[0], b[0]) + edge + reach) / dot));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - edge + reach / 2) / dot)),
      j1 = Math.min(tall, Math.ceil((Math.max(a[1], b[1]) + edge + reach / 2) / dot));
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const px = (i + 0.5) * dot - reach - a[0],
          py = (j + 0.5) * dot - reach / 2 - a[1];
        const k = clamp((px * dx + py * dy) * over),
          qx = px - dx * k,
          qy = py - dy * k;
        const e = Math.sqrt(qx * qx + qy * qy) - ra - (rb - ra) * k;
        const n = j * wide + i,
          d = field[n],
          h = soft - Math.abs(d - e);
        field[n] = Math.min(d, e) - (h > 0 ? (0.25 * h * h) / soft : 0);
      }
  }
  [hare, crane, carp].forEach((animal, row) => {
    for (let f = 0; f < frames; f++) {
      const { parts, thin, soft, eye } = animal(f / frames);
      field.fill(far);
      for (const part of parts) add(part, soft);
      trunk.set(field);
      for (const part of thin) add(part, 0.035);
      for (let n = 0; n < field.length; n++) {
        const i = n % wide,
          j = (n - i) / wide;
        const k = 4 * ((row * tall + j) * width + f * wide + i);
        const x = (i + 0.5) * dot - reach - eye[0],
          y = (j + 0.5) * dot - reach / 2 - eye[1];
        data[k] = code(field[n]);
        data[k + 1] = code(trunk[n]);
        data[k + 2] = code(Math.sqrt(x * x + y * y) - 0.017);
        data[k + 3] = 255;
      }
    }
  });
  return { data, width, height };
}

export function filmStrip(w) {
  const { data, width, height } = drawStrip();
  const texture = new T.DataTexture(data, width, height);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  w.uniforms.film = { value: texture };
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
}

export const filmGLSL = /* glsl */ `
uniform sampler2D film;
// Look at a frame of a strip. q runs from -1.28 to 1.28 and -.64 to .64, and the
// animal runs towards +x. Between two frames the outlines melt into each other.
vec3 frameAt(float row,float phase,vec2 q){
  vec2 s=vec2(clamp(q.x/${(2 * reach).toFixed(2)}+.5,.006,.994),clamp(q.y/${reach.toFixed(2)}+.5,.012,.988));
  float f=fract(phase)*${frames}.,a=floor(f);
  vec2 cell=vec2(1./${frames}.,1./3.);
  float y=(row+s.y)*cell.y;
  vec3 v=mix(texture2D(film,vec2((a+s.x)*cell.x,y)).rgb,texture2D(film,vec2((mod(a+1.,${frames}.)+s.x)*cell.x,y)).rgb,f-a);
  return (.5-v)*.32;
}
`;
