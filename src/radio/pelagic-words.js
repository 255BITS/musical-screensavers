// The song title is scarred into the hide of the one below, as tooth rakes are
// into an old whale's skin. A small ParticleGAN that learned from the scars of
// Risso's dolphins how such a line wanders and swells gives each stroke
// (training/growth, grown.js); the hides of pelagic-skin.js draw it in their
// own pale scar colour, as a shallow furrow in their own light. The letters are
// held in the skin's own coordinates, so they ride on it.
import * as T from 'three';
import { uniform } from '../world.js';
import { smooth } from '../random.js';
import { inscribe, wordsGLSL } from './words.js';
import { grownGLSL } from './grown.js';
import { APART, snug } from './snug-words.js';

export const scarGLSL = /* glsl */ `
${wordsGLSL}
${grownGLSL}
uniform vec3 scarX,scarY; // one em along the line and up, on the skin of the one below
uniform vec4 scarAt;      // the middle of the line on that skin, and whose it is
uniform vec4 scarBox;     // in x heights: the line's width, its rows, and the bow and slope of its foot
uniform float scarProbe; // 1 while we ask where skin lies
// skin, n: the hide's colour and facing here. pale: what a healed wound is on
// this animal.
void scarred(vec3 q,vec3 pale,vec3 smooth_,inout vec3 skin,inout vec3 n){
  if(wordsTake.z<=0.||float(slot*8+limb+2)!=floor(scarAt.w+.5)||n.y<-.2)return;
  vec3 from=q-scarAt.xyz;
  vec2 p=vec2(dot(scarX,from),dot(scarY,from));
  float u=2.*p.x/max(scarBox.x,1.);
  if(abs(p.x)>.5*scarBox.x+4.||abs(p.y)>7.)return;
  // The foot of the line bows and leans as the plate it lies in does.
  p.y-=scarBox.z*(u*u-.33)+scarBox.w*u;
  p+=vec2(.5*scarBox.x,.32);
  float g=noise(p*2.5+3.),fine=noise(p*11.);
  // Round the writing the hide lies smooth and even, so that no grain or crease
  // of its own runs through a letter. It has no edge.
  vec2 o=(p-vec2(.5*scarBox.x,.32))/vec2(.5*scarBox.x+1.3,scarBox.y*1.2+1.1);
  o*=o;
  float calm_=exp(-dot(o,o))*smoothstep(0.,.5,wordsTake.x)*(1.-wordsTake.y)*wordsTake.z;
  n=normalize(mix(n,smooth_,.95*calm_));
  skin=mix(skin,vec3(dot(skin,vec3(.3,.6,.1)))*.4+skin*.6,.6*calm_);
  // A dark hide is worn a little paler there, or the cut would be lost in it.
  skin=mix(skin,max(skin,pale*.34),.85*calm_);
  Grown k=grown(p+.012*vec2(fine-.5,noise(p*11.+7.)-.5));
  // Raked stroke by stroke, in the order of a hand; it heals over again.
  float front=wordsTake.x*1.08-k.order;
  float there=smoothstep(0.,.05,front)*(1.-smoothstep(g*.6,g*.6+.4,wordsTake.y))*wordsTake.z;
  float aa=clamp(fwidth(p.x)+fwidth(p.y),.01,.09);
  float inside=smoothstep(-aa,aa,k.deep-(1.-there)*.1)*step(.01,there);
  // Some strokes went deeper than others.
  float dug=clamp(length(k.out_),.3,1.);
  // Round an old wound the skin is a little paler.
  float near=smoothstep(-.1,0.,k.deep)*there;
  float wide=clamp(fwidth(p.x)+fwidth(p.y),.04,.07);
  float lip=(1.-inside)*smoothstep(-.11,-.085,k.deep)*smoothstep(-wide,-.5*wide,k.deep)*smoothstep(-.05,-.5,k.out_.y/max(length(k.out_),.001))*there;
  skin=mix(skin,pale*.75+vec3(.12),lip);
  if(inside<=0.)return;
  float deep=sat(k.deep/.06);
  // Raked open and healed: bare and rough at the bottom, in the shade under one
  // wall and catching the sun on the other.
  // A deep cut: dark to the bottom, and one lit lip on the side the sun finds.
  float lit_=smoothstep(.1,-.5,k.out_.y/max(length(k.out_),.001));
  vec3 way=normalize(scarX)*k.out_.x+normalize(scarY)*k.out_.y;
  way-=n*dot(way,n);
  way/=max(length(way),1e-4);
  skin=mix(skin,vec3(.008,.006,.004)*(.7+.6*fine),inside*.96);
  n=normalize(n-inside*.5*way);
}
`;

// Half the width of each one's eye on the screen, in heights of the picture.
const eyeWide = [0.19, 0.42, 0.26];
const WIDE = 320,
  HIGH = 180;

// Least squares for dx = x . (q - c) and dy = y . (q - c) over samples
// [dx, dy, qx, qy, qz]: the flat view of the skin that best gives the picture.
// What the samples do not tell (across a flat patch) is left at nothing.
export function fit(samples) {
  const n = samples.length,
    m = [0, 0, 0, 0, 0];
  for (const s of samples) for (let i = 0; i < 5; i++) m[i] += s[i] / n;
  const a = [0, 0, 0, 0, 0, 0, 0, 0, 0],
    r = [
      [0, 0, 0],
      [0, 0, 0],
    ];
  for (const s of samples)
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) a[3 * i + j] += (s[2 + i] - m[2 + i]) * (s[2 + j] - m[2 + j]);
      for (let k = 0; k < 2; k++) r[k][i] += (s[2 + i] - m[2 + i]) * (s[k] - m[k]);
    }
  const ridge = 0.004 * (a[0] + a[4] + a[8]);
  if (!(ridge > 0)) return null;
  for (const i of [0, 4, 8]) a[i] += ridge;
  const [p, q, s_, , t, u, , , v] = a,
    inv = [
      t * v - u * u,
      s_ * u - q * v,
      q * u - s_ * t,
      s_ * u - q * v,
      p * v - s_ * s_,
      q * s_ - p * u,
      q * u - s_ * t,
      q * s_ - p * u,
      p * t - q * q,
    ],
    det = p * inv[0] + q * inv[3] + s_ * inv[6];
  if (!(Math.abs(det) > 0)) return null;
  const solve = (b) => [0, 1, 2].map((i) => (inv[3 * i] * b[0] + inv[3 * i + 1] * b[1] + inv[3 * i + 2] * b[2]) / det);
  return { x: solve(r[0]), y: solve(r[1]), at: [m[0], m[1]], c: [m[2], m[3], m[4]] };
}

// Lines of 1080 in an x height: large, and the least.
const SIZES = [44, 40, 36, 33],
  SHORT = [56, 50, ...SIZES];
const WIDEST = 0.39, // of the picture's width, the whole title, and of its height
  TALLEST = 0.162;

// The bow and the slope a foot line may take, in x heights.
const BENDS = [0, -0.4, 0.4].flatMap((bow) => [0, -0.4, 0.4, -0.8, 0.8].map((lean) => [bow, lean]));

// A place for the writing inside one plate of the hide, of which we know, at
// each point, whose skin it shows, where on it, and whether a seam is there.
// at(x, y): [skin x, y, z, id, seam] or null; x, y in heights of the picture,
// y upward. eye: where the great eye is. pen: the strokes to be written.
export function place(at, pen, aspect, eye, kind) {
  const wide = pen.width + 0.5,
    tall = APART * (pen.rows - 1) + 2.3;
  for (const size of pen.width < 6 ? SHORT : SIZES) {
    const em = size / 1080,
      half = (wide * em) / 2,
      high = (tall * em) / 2;
    if (2 * half > aspect * WIDEST || 2 * high > TALLEST) continue;
    // Over the whole of the writing, near enough that no seam slips between.
    const across = Math.ceil((2 * half) / 0.011),
      up = Math.ceil((2 * high) / 0.011),
      points = [];
    for (let b = 0; b <= up; b++)
      for (let a = 0; a <= across; a++) points.push([(a / across) * 2 - 1, (b / up) * 2 - 1]);
    // Scattered, so that a place which fails does so at once.
    points.sort((a, b) => ((a[0] * 37.7 + a[1] * 91.3 + 99) % 1) - ((b[0] * 37.7 + b[1] * 91.3 + 99) % 1));
    let best = null;
    for (let y = 0.23 + high; y <= 0.93 - high; y += 0.02)
      for (let x = half + 0.04; x <= aspect - half - 0.04; x += 0.02) {
        // Beside the great eye and never over it.
        if (Math.abs(x - eye[0]) < eyeWide[kind] + half && Math.abs(y - eye[1]) < 0.11 + high) continue;
        // Low on the plate, under the schools which skim the top of the back.
        const score = -Math.abs(y - 0.54) - 0.3 * Math.abs(x - aspect / 2);
        if (best && score <= best.score) continue;
        for (const [curve, tilt] of BENDS) {
          // A short name cannot lean as far as a long one, or it would stand aslant.
          const bow = curve * Math.min(1, pen.width / 14),
            lean = tilt * Math.min(1, pen.width / 14);
          // What it leans and bows counts in its height.
          if (2 * high + (2 * Math.abs(lean) + 0.7 * Math.abs(bow)) * em > TALLEST * 1.12) continue;
          let id = 0,
            clear = true;
          for (const [u, v] of points) {
            const q = at(x + u * half, y + v * high + (bow * (u * u - 0.33) + lean * u) * em);
            if (!q || q[4] || (id && q[3] !== id)) {
              clear = false;
              break;
            }
            id = q[3];
          }
          if (!clear) continue;
          const own = points.map(([u, v]) => {
            const q = at(x + u * half, y + v * high + (bow * (u * u - 0.33) + lean * u) * em);
            return [(u * half) / em, (v * high) / em, q[0], q[1], q[2]];
          });
          const f = fit(own);
          if (!f) continue;
          let off = 0;
          for (const s of own) {
            const d = [0, 1, 2].map((k) => s[2 + k] - f.c[k]),
              ex = f.x[0] * d[0] + f.x[1] * d[1] + f.x[2] * d[2] - (s[0] - f.at[0]),
              ey = f.y[0] * d[0] + f.y[1] * d[1] + f.y[2] * d[2] - (s[1] - f.at[1]);
            off += Math.hypot(ex, ey) / own.length;
          }
          if (off > 0.22) continue;
          best = { score, q: f.c, x: f.x, y: f.y, shift: f.at, id, bow, lean, size, screen: [x, y, half, high] };
          break;
        }
      }
    if (best) return best;
  }
  return null;
}

// The view stays where it is while the writing is up.
export function sunwrite(w, play, clearSea) {
  const u = w.uniforms;
  u.scarX = uniform(new T.Vector3());
  u.scarY = uniform(new T.Vector3());
  u.scarAt = uniform(new T.Vector4(0, 0, 0, -1));
  u.scarProbe = uniform(0);
  // Where the writing is on the screen, for the little fish to keep out of.
  u.scarSea = uniform(new T.Vector4());
  u.scarBox = uniform(new T.Vector4(1, 1, 0, 0));
  const eye = new T.Vector3(),
    pixels = new Float32Array(4 * WIDE * HIGH);
  let spot = null,
    target = null,
    since = 0;
  // The view has to have come to rest, or the writing would slide out of it.
  const ready = () => play.pull === 0 && play.rest > 6.2 && play.close > 0.999 && clearSea();
  // Asks the picture itself what skin lies where: whatever bends it, we see it
  // as it is.
  function look(renderer) {
    target ??= new T.WebGLRenderTarget(WIDE, HIGH, { type: T.FloatType });
    const saved = renderer.getRenderTarget();
    u.scarProbe.value = 1;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(w.scene, w.camera);
    renderer.readRenderTargetPixels(target, 0, 0, WIDE, HIGH, pixels);
    renderer.setRenderTarget(saved);
    u.scarProbe.value = 0;
    if (!words.pen) return null;
    const aspect = w.camera.aspect,
      slot = u.grown.value[1];
    eye.copy(play.eye).project(w.camera);
    let n0 = 0, n1 = 0;
    for (let k = 3; k < pixels.length; k += 4) { const c = -pixels[k] - 1000; if (c > 256) n1++; else if (c > 0) n0++; }
    return place(
      (x, y) => {
        const i = Math.floor((x / aspect) * WIDE),
          j = Math.floor(y * HIGH);
        if (i < 0 || j < 0 || i >= WIDE || j >= HIGH) return null;
        const k = 4 * (j * WIDE + i),
          code = -pixels[k + 3] - 1000,
          seam = code > 256 ? 1 : 0,
          id = code - 256 * seam;
        if (!(id > 0) || Math.abs(id - Math.round(id)) > 0.01 || Math.floor((Math.round(id) - 1) / 8) !== slot) return null;
        return [pixels[k], pixels[k + 1], pixels[k + 2], Math.round(id), seam];
      },
      words.pen,
      aspect,
      [(0.5 + 0.5 * eye.x) * aspect, 0.5 + 0.5 * eye.y],
      play.kin,
    );
  }
  // A name too wide for any plate.
  const never = () => !!words.pen && (words.pen.width + 0.5) * SIZES.at(-1) > 1080 * w.camera.aspect * WIDEST;
  const words = inscribe(w, 'manta', {
    rows: 2,
    longest: 14,
    strokes: true,
    seen: () => +(ready() && !!spot),
    soon: () => (never() ? Infinity : 3),
  });
  const { prepass } = w;
  w.prepass = (renderer, ...size) => {
    prepass?.(renderer, ...size);
    if (u.wordsTake.value.z > 0 || !words.due || !ready() || w.camera.aspect < 1.3) return;
    if (since++ % 20 === 0) spot = look(renderer);
  };
  const { dispose } = w;
  w.dispose = function () {
    dispose?.call(this);
    target?.dispose();
  };
  let closed = null;
  w.updates.push(() => {
    // Before anything is grown from it (pelagic.js).
    if (words.pen !== closed) closed = words.pen = snug(words.pen);
    if (never()) words.refuse();
    play.titled = words.live || words.due;
    if (u.wordsTake.value.z <= 0) {
      if (!words.due && !words.live) {
        spot = null;
        since = 0;
      }
      u.scarAt.value.w = -1;
      u.scarSea.value.set(0, 0, 0, 0);
      return;
    }
    if (!spot) return;
    const [sx, sy, half, high] = spot.screen,
      there = smooth(0, 1, u.wordsTake.value.z);
    u.scarSea.value.set((2 * sx) / w.camera.aspect - 1, 2 * sy - 1, (2 * half) / w.camera.aspect, 2 * high * there);
    u.scarBox.value.set(words.pen?.width ?? 1, words.pen?.rows ?? 1, spot.bow, spot.lean);
    u.scarX.value.set(...spot.x);
    u.scarY.value.set(...spot.y);
    // The samples met their own middle, which may lie off the middle of the line.
    const [ax, ay] = spot.shift,
      xx = u.scarX.value.lengthSq(),
      yy = u.scarY.value.lengthSq();
    const c = u.scarAt.value.set(...spot.q, spot.id);
    c.x -= (ax * u.scarX.value.x) / xx + (ay * u.scarY.value.x) / yy;
    c.y -= (ax * u.scarX.value.y) / xx + (ay * u.scarY.value.y) / yy;
    c.z -= (ax * u.scarX.value.z) / xx + (ay * u.scarY.value.z) / yy;
  });
  return words;
}
