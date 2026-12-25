import { clamp, mix, smooth } from '../random.js';
import { face, front, lips, pivot, throat } from './ferro-shape.js';

const { abs, exp, hypot, max, min, sqrt } = Math;

// The two people beside the vase. Nobody draws them: this is the relief of a
// face seen from the side, as a height for every point, and the scene throws
// light on it. x goes forward to the tip of the nose and y up from the chin,
// in the units of the vase.
export const sheet = { back: -2.3, ahead: 0.5, low: -0.25, high: 4.05 };
const wide = 288,
  tall = 440;

const bump = (x, y, a, b, w, h) => exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2);
// Like max, but the two run into each other.
const melt = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return max(a, b) + h * h * k * 0.25;
};
const dome = (t) => sqrt(max(0, 1 - (1 - clamp(t)) ** 2));

// How far the open eye is open at x, and where its middle is.
const lids = (x, open) => {
  const u = clamp((-0.19 - x) / 0.36);
  const low = 2.325 - 0.045 * Math.sin(Math.PI * min(1, u * 1.1)) + 0.01 * u,
    top = low + 0.004 + open * 0.17 * (1 - u) ** 0.55 * smooth(-0.02, 0.1, u + 0.03);
  return [low, top, u];
};

// The skull under nose and lips, from the throat to the top.
const bone = [
  [0.7, -0.35],
  [0.95, 0.04],
  [1.2, 0.09],
  [1.5, 0.1],
  [1.8, 0.09],
  [2.1, 0.06],
  [2.46, 0.03],
  [2.75, 0.07],
  [3.1, 0.04],
  [3.45, -0.14],
  [4.1, -0.7],
];
function skull(y) {
  let i = 0;
  while (i < bone.length - 2 && bone[i + 1][0] < y) i++;
  return mix(bone[i][1], bone[i + 1][1], smooth(bone[i][0], bone[i + 1][0], y));
}
// The large forms. They are smoothed once more before the small ones go on.
function mask(x, y, nose) {
  const edge = skull(y);
  const w = y < 2.2 ? mix(0.55, 0.97, smooth(0.8, 2.15, y)) : mix(0.97, 1.02, smooth(2.2, 2.9, y));
  const deep = 1.42;
  let z = w * dome((edge - x) / deep) ** 0.92;
  if (x < edge - deep) z = w * sqrt(max(0, 1 - ((edge - deep - x) / 1.4) ** 2));
  // Round over the top of the head, and under the line of the jaw.
  z *= dome((3.98 - 0.3 * (x + 1.3) ** 2 - y) / 1.1);
  const jaw = 0.84 + 0.62 * max(0, (0.05 - x) / 1.2) ** 1.5 + 0.9 * max(0, -1.05 - x);
  z *= dome((y - jaw) / 0.45) ** 0.8;
  const lean = -1.3 - 0.12 * (y - 1);
  z = melt(z, 0.6 * dome((0.78 - abs(x - lean)) / 0.78), 0.16);
  // Socket, brow, cheekbone, the hollow under it, muzzle and chin.
  z -= 0.15 * bump(x, y, -0.3, 2.44, 0.26, 0.17) + 0.06 * bump(x, y, -0.06, 2.4, 0.13, 0.16);
  z += 0.09 * bump(x, y, -0.38, 2.7, 0.42, 0.1);
  z +=
    0.11 * bump(x, y, -0.62, 2.02 + 0.12 * (x + 0.62), 0.32, 0.18) -
    0.07 * bump(x, y, -0.74, 1.6, 0.26, 0.26);
  z += 0.09 * bump(x, y, -0.1, 1.55, 0.3, 0.24) + 0.07 * bump(x, y, -0.03, 1.08, 0.2, 0.13);
  z -= 0.05 * bump(x, y, 0, 1.3, 0.25, 0.07);
  z += 0.1 * bump(x, y, -0.37, 2.37, 0.22, 0.15);
  // The nose stands on it like a tent.
  const bridge = mix(0.3, 0.13, smooth(1.86, 2.4, y));
  const tent = bridge * dome((nose - x) / 0.36) ** 1.1 * smooth(1.74, 1.86, y) * smooth(2.7, 2.4, y);
  return melt(z, tent, 0.07);
}
function detail(x, y, open) {
  // From the wing of the nose round the corner of the mouth.
  let z = 0;
  const fold = -0.12 - 0.3 * smooth(2.0, 1.45, y);
  z -= 0.03 * exp(-(((x - fold) / 0.07) ** 2)) * smooth(1.35, 1.6, y) * smooth(2.0, 1.88, y);
  // Lips: two rolls that end in the corner.
  const lip = smooth(-0.36, -0.08, x);
  const seam = 1.535 - 0.025 * smooth(-0.05, -0.33, x);
  z +=
    lip *
    (0.07 * exp(-(((y - seam - 0.07 * lip) / 0.05) ** 2)) +
      0.09 * exp(-(((y - seam + 0.078 * lip) / 0.058) ** 2)));
  z -= 0.06 * smooth(-0.38, -0.24, x) * exp(-(((y - seam) / 0.024) ** 2));
  z -= 0.045 * bump(x, y, -0.37, seam, 0.055, 0.06);
  // The wing of the nose.
  const wing = hypot((x - 0.01) / 0.15, (y - 1.885) / 0.12);
  z += 0.085 * exp(-(wing ** 4) * 0.8) - 0.04 * exp(-(((wing - 1.3) / 0.2) ** 2)) * smooth(0.06, -0.08, x);
  // The eye lies under two lids.
  const [low, top, u] = lids(x, open);
  const inside = smooth(-0.014, 0.014, y - low) * smooth(-0.014, 0.014, top - y) * (u > 0 && u < 1 ? 1 : 0);
  z -= 0.022 * inside;
  z -=
    0.024 *
    exp(-(((y - 2.5 + 0.5 * (x + 0.36) ** 2) / 0.026) ** 2)) *
    smooth(-0.7, -0.5, x) *
    smooth(-0.12, -0.24, x);
  // An ear, far back.
  const ey = y - 2.2,
    ex = x + 1.36 + 0.2 * ey,
    wide = 0.19 * (1 + 0.8 * ey),
    ear = hypot(ex / wide, ey / 0.36),
    behind = smooth(0.75, -0.35, ex / wide - 1.4 * max(0, ey));
  // Its rolled edge, the fold inside that, the bowl, the lobe and the flap before it.
  z += 0.085 * exp(-(((ear - 0.86) / 0.15) ** 2)) * mix(0.15, 1, behind) + 0.03 * smooth(1.05, 0.7, ear);
  z += 0.045 * exp(-(((ear - 0.47) / 0.13) ** 2)) * behind;
  z -= 0.075 * bump(ex, ey, 0.035, -0.03, 0.065, 0.12);
  z += 0.045 * bump(ex, ey, 0.13, -0.05, 0.035, 0.06) + 0.05 * bump(ex, ey, 0.02, -0.28, 0.08, 0.06);
  return z;
}
// How far a lock of the hair stands out. They are of all widths, run into each
// other and come to an end, or they would lie on the head like slices.
function lock(x, y) {
  const flow =
    y - 0.35 * x + 0.16 * (x + 1.2) ** 2 + 0.03 * Math.sin(4.3 * x + 2.1 * y) + 0.012 * Math.sin(11 * x - 5 * y);
  const ends = (k, s) => 0.5 + 0.5 * Math.sin(k * flow + s * x);
  return (
    0.0045 * Math.sin(23 * flow + 2.2 * Math.sin(2.6 * x + 1)) * ends(7, 2.7) +
    0.003 * Math.sin(57 * flow + 2.6 * Math.sin(3.7 * x)) * ends(13, -4.1) +
    0.0016 * Math.sin(121 * flow + 3 * Math.sin(5.1 * x + 2)) * ends(19, 5.3)
  );
}
// The head ends here; the wall behind it stays dark.
const covered = (x, y) =>
  smooth(0, 0.09, 3.97 - 0.3 * (x + 1.3) ** 2 - y) * mix(1, smooth(0.02, 0.35, skull(y) - x), smooth(2.9, 3.2, y));

// 0.6 is skin, 1 the white of an eye, 0 a lash.
function tone(x, y, open) {
  let t = 0.6 - 0.1 * smooth(-0.3, -0.1, x) * exp(-(((y - 1.53) / 0.1) ** 2));
  const arc = 2.72 - 0.5 * (x + 0.28) ** 2;
  const brow =
    exp(-(((y - arc) / mix(0.045, 0.024, smooth(-0.3, -0.75, x))) ** 2)) *
    smooth(-0.82, -0.6, x) *
    smooth(0.02, -0.08, x);
  t = mix(t, 0.12, 0.85 * brow);
  const [low, top, u] = lids(x, open);
  if (u > 0 && u < 1) {
    const inside = smooth(-0.01, 0.01, y - low) * smooth(-0.01, 0.01, top - y);
    t = mix(t, 0.95, inside);
    const iris = hypot((x + 0.245) / 0.055, (y - 2.375) / 0.09);
    t = mix(t, iris < 0.5 ? 0.02 : 0.2, inside * smooth(1.05, 0.9, iris));
  }
  const lash = exp(-(((y - top) / 0.014) ** 2)) * smooth(-0.56, -0.5, x) * smooth(-0.12, -0.18, x);
  t = mix(t, 0.03, 0.92 * lash);
  t = mix(t, 0.1, 0.9 * smooth(1, 0.6, hypot((x - 0.13) / 0.06, (y - 1.8) / 0.028)));
  return mix(t, 0.3 + 11 * lock(x, y), hairy(x, y));
}
const line = (y) => -0.5 - 0.28 * smooth(3.3, 2.7, y) + 0.36 * smooth(3.1, 3.5, y);
function hairy(x, y) {
  const top = smooth(0.1, -0.16, x - line(y) + 5 * lock(x, y));
  const nape = smooth(1.75, 2.05, y + 0.5 * (x + 1.6));
  const ear = smooth(0.95, 1.2, hypot((x + 1.36 + 0.2 * (y - 2.2)) / 0.21, (y - 2.2) / 0.38));
  // In front of the ear it comes to a point.
  return top * nape * ear * smooth(2.0, 2.5, y - 1.6 * min(0, x + 1.15));
}

// Normals, tone and the shade in the folds, for closed eyes and for open ones.
export function* relief() {
  const nx = wide,
    ny = tall,
    step = (sheet.high - sheet.low) / ny,
    side = (sheet.ahead - sheet.back) / nx;
  const data = new Uint8Array(4 * nx * ny * 2);
  const large = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const y = sheet.low + (j + 0.5) * step,
      nose = front(y / face.high);
    for (let i = 0; i < nx; i++) {
      const x = sheet.back + (i + 0.5) * side;
      large[j * nx + i] = mask(min(x, nose + 0.03), y, nose);
    }
    if (j % 24 === 0) yield;
  }
  for (const [stride, count, long] of [
    [1, nx, ny],
    [nx, ny, nx],
  ])
    for (let pass = 0; pass < 3; pass++) {
      const row = new Float32Array(count);
      for (let j = 0; j < long; j++) {
        const start = j * (stride === 1 ? nx : 1);
        for (let i = 0; i < count; i++) row[i] = large[start + i * stride];
        for (let i = 2; i < count - 2; i++)
          large[start + i * stride] = 0.2 * (row[i - 2] + row[i - 1] + row[i] + row[i + 1] + row[i + 2]);
      }
      yield;
    }
  const h = new Float32Array(nx * ny),
    at = (i, j) => h[clamp(j, 0, ny - 1) * nx + clamp(i, 0, nx - 1)];
  const col = (x) => Math.round((x - sheet.back) / side),
    row = (y) => Math.round((y - sheet.low) / step);
  for (const open of [0, 1]) {
    // Only the eye differs in the second picture.
    const [left, right, low, high] = open ? [col(-0.8), col(0), row(2.15), row(2.62)] : [0, nx, 0, ny];
    if (open) data.copyWithin(data.length / 2, 0, data.length / 2);
    for (let j = low; j < high; j++) {
      const y = sheet.low + (j + 0.5) * step;
      for (let i = left; i < right; i++) {
        const x = sheet.back + (i + 0.5) * side;
        const hair = hairy(x, y);
        h[j * nx + i] =
          large[j * nx + i] +
          detail(x, y, open) * (1 - hair) +
          // Combed back, lock by lock.
          hair * (0.03 + lock(x, y));
      }
      if (j % 12 === 0) yield;
    }
    for (let j = low; j < high; j++) {
      for (let i = left; i < right; i++) {
        const k = 4 * ((open * ny + j) * nx + i);
        const a = (at(i + 1, j) - at(i - 1, j)) / (2 * side),
          b = (at(i, j + 1) - at(i, j - 1)) / (2 * step),
          n = 1 / hypot(a, b, 1);
        // What stands higher close by takes some of the light away.
        let around = 0;
        for (const r of [7, 16])
          for (const [p, q] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ])
            around += max(-0.12, min(0.3, at(i + p * r, j + q * r) - at(i, j)));
        const x = sheet.back + (i + 0.5) * side,
          y = sheet.low + (j + 0.5) * step;
        data[k] = 255 * (0.5 - 0.5 * a * n);
        data[k + 1] = 255 * (0.5 - 0.5 * b * n);
        data[k + 2] = 255 * clamp(tone(x, y, open) * covered(x, y));
        data[k + 3] = 255 * clamp(1 - 0.9 * max(0, around));
      }
      if (j % 12 === 0) yield;
    }
  }
  return { data, size: [nx, 2 * ny] };
}

export const peopleGLSL = /* glsl */ `
uniform sampler2D people;
uniform vec4 pair;   // light, eyes open, how near, how far the heads are tilted
uniform vec4 candle; // where the light between them is: ahead, up, toward us; and its size
vec4 faceAt(vec2 p,float open){
  vec2 uv=(p-vec2(${sheet.back.toFixed(2)},${sheet.low.toFixed(2)}))/vec2(${(sheet.ahead - sheet.back).toFixed(2)},${(sheet.high - sheet.low).toFixed(2)});
  uv=clamp(uv,.002,.998);
  return mix(texture2D(people,vec2(uv.x,.5*uv.y)),texture2D(people,vec2(uv.x,.5+.5*uv.y)),open);
}
vec3 portrait(vec3 ray){
  if(pair.x<=0.)return vec3(0.);
  // Where this ray meets the upright sheet through the axis.
  vec3 to=-cameraPosition;
  vec3 front=normalize(vec3(to.x,0.,to.z));
  vec3 p=cameraPosition+ray*dot(to,front)/dot(ray,front);
  float q=dot(p,vec3(-front.z,0.,front.x)),y=p.y-${face.foot.toFixed(2)};
  float r=abs(q),x=${face.gap.toFixed(2)}-pair.z-r;
  // The head is turned back about the lips, and the throat is not.
  float a=pair.w*smoothstep(${throat.map((v) => v.toFixed(2)).join()},y);
  vec2 lip=vec2(${pivot.toFixed(3)},${lips.toFixed(3)}),e_=vec2(x,y)-lip;
  x=lip.x+dot(e_,vec2(cos(a),sin(a)));
  y=lip.y+dot(e_,vec2(-sin(a),cos(a)));
  if(x<${(sheet.back + 0.02).toFixed(2)}||y>${sheet.high.toFixed(2)})return vec3(0.);
  vec4 s=faceAt(vec2(x,y),pair.y);
  vec3 n=vec3(s.xy*2.-1.,0.);
  n.z=sqrt(max(0.,1.-dot(n,n)));
  vec3 hue=mix(dye[0],dye[2],step(0.,q)),far=mix(dye[2],dye[0],step(0.,q));
  vec3 skin=mix(hue,vec3(1.,.86,.74),.24);
  float dark=sq(s.b/.6);
  // One light, between the two and a little in front of them.
  vec3 l=candle.xyz-vec3(x,y,0.);
  float d=length(l);
  l/=d;
  float wrap=sat((dot(n,l)+.06)/1.06);
  float lit=wrap*wrap*(1.6-.6*wrap)*candle.w/(.55+.62*d*d)*mix(.35,1.,s.a*s.a);
  vec3 c=skin*dark*lit*vec3(1.);
  // It is a small light. At first it only reaches the edge of the face.
  float reach=mix(.55,2.1,smoothstep(-.35,.8,candle.z));
  float fade=exp(-pow(max(0.,.12-x)/reach,3.))*smoothstep(-.55,1.15,y);
  lit*=fade;
  // Blood under the skin, where the light just reaches.
  c+=hue*hue*dark*fade*.2*wrap*(1.-wrap)*candle.w/(.55+.62*d*d);
  // And hardly any from behind, on hair and neck, in the color of the other.
  vec3 b=normalize(vec3(-3.2,4.4,.35)-vec3(x,y,0.));
  c+=mix(far,dye[1],.5)*(.05+.12*dark)*.6*pow(sat(dot(n,b)),2.)*smoothstep(.9,.2,n.z)*smoothstep(.4,1.2,candle.z);
  // A wet eye.
  vec2 e=vec2(x,y)-vec2(-.232,2.405);
  c+=vec3(1.)*exp(-dot(e,e)*4200.)*pair.y*lit*1.6;
  c*=smoothstep(0.,.12,s.b+pair.y*step(y,2.7));
  c*=smoothstep(${(sheet.back + 0.02).toFixed(2)},-1.7,x)*smoothstep(-.2,.9,y)*smoothstep(${sheet.high.toFixed(2)},3.7,y);
  return c*pair.x;
}
`;
