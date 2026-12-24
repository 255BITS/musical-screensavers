// The song title is one thin vein of gold, drawn through the bath with a stylus
// in a joined hand. It comes in from the pattern, drags the bands round it after
// it, and runs out into them again. It is written where the bath itself has dark
// water, and the pattern there is spread a little wider, never darkened.
import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable } from './words.js';
import { extent, unpackVeins, veins } from './agate-growth.js';
import { bathLight } from './agate-bath.js';
import { sheets } from './ebru-sheets.js';

const blank = () => {
  const t = new T.DataTexture(new Uint16Array(4), 1, 1, T.RGBAFormat, T.HalfFloatType);
  t.needsUpdate = true;
  return t;
};
const texture = (data, w, h) => {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = T.DataUtils.toHalfFloat(data[i]);
  const t = new T.DataTexture(half, w, h, T.RGBAFormat, T.HalfFloatType);
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
};
// A small letter, in lines of a picture 1080 high: as written, and the least and
// most that may still be seen as the camera moves.
const LETTER = 32.5,
  LEAST = 31,
  MOST = 48;
// Where on the bath it may be written: the corners first, and the lower edge.
// Across, and how far the foot of the writing stands above the lowest it may.
// The foot of the writing stays above the player's line and buttons.
const FOOT = -0.6,
  PLACES = [1.05, 0.95, 0.85, 0.75, 0.6, 0.45, 0.2]
    .flatMap((x) => [-x, x])
    .flatMap((x) => [0, 0.07, 0.14].map((up) => [x, up]));

export function marbled(w, marbler, bytes, needle) {
  const u = w.uniforms;
  const net = unpackVeins(bytes);
  u.veinBands = uniform(blank());
  u.veinFlow = uniform(blank());
  u.veinBox = uniform(new T.Vector4(0, 0, 1, 1));
  u.veinPlace = uniform(new T.Vector4(0, -2, 1, 1)); // the middle of the writing, half its size
  u.veinAt = uniform(new T.Vector4()); // written, spread, leaving, there at all
  u.veinSet = uniform(0);
  const stylus = needle.clone(true);
  stylus.visible = false;
  w.scene.add(stylus);
  let pen = null,
    making = null,
    made = null,
    place = null,
    high = 0,
    set = 0;
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  // How many lines of 1080 one unit of the tray takes, along and across.
  const lines = (x, y, camera = w.camera) => {
    a.set(x, y, 0).project(camera);
    b.set(x + 1, y, 0).project(camera);
    c.set(x, y + 1, 0).project(camera);
    return [
      540 * camera.aspect * Math.hypot(b.x - a.x, (b.y - a.y) / camera.aspect),
      540 * Math.hypot((c.x - a.x) * camera.aspect, c.y - a.y),
    ];
  };
  // The camera when it is near the ink, which is where the writing is read.
  const near = new T.PerspectiveCamera(37.4);
  near.up.set(0, 0, 1);
  near.position.set(0, -1.56, 3.72);
  near.lookAt(0, -0.05, 0);
  const far = () => w.camera.position.y < -1.9;
  // The place on the water which the picture shows at this height, in NDC.
  const height = (x, at) => {
    let y = -0.7;
    for (let i = 0; i < 4; i++) {
      c.set(x, y, 0).project(near);
      const here = c.y;
      c.set(x, y + 0.1, 0).project(near);
      y += ((at - here) * 0.1) / (c.y - here);
    }
    return y;
  };
  // The darkest, quietest water, clear of the animal and above the controls.
  const choose = (p) => {
    near.aspect = w.camera.aspect;
    near.updateProjectionMatrix();
    near.updateMatrixWorld();
    const bath = bathLight(marbler),
      reach = extent(p);
    const [wx, wy, wr] = marbler.well;
    const body = [
      [wx, wy, wr],
      ...sheets[marbler.name].strokes.flatMap(([sx, sy, su, sv]) =>
        [0, 0.25, 0.5].map((k) => [marbler.hand * (sx - su * k), sy - sv * k, 0.05]),
      ),
    ];
    let best = null,
      least = Infinity,
      sized = false;
    for (const [x, up] of PLACES) {
      const foot = Math.max(-0.93, height(x, FOOT)),
        [along, across] = lines(x, foot + 0.2, near),
        size = LETTER / across,
        hx = reach.wide * size,
        hy = ((reach.high - reach.low) / 2) * size,
        y = foot + hy + up,
        // Where the hand's middle lies.
        middle = y - ((reach.high + reach.low) / 2) * size;
      // The cap: two fifths of the picture wide, and clear of the player.
      if (2 * hx * along > 0.4 * 1920 || 2 * hy * across > 0.16 * 1080) continue;
      if (Math.abs(x) + hx + 2.3 * size > 1.8) continue;
      sized = true;
      // Nothing may lie on the animal, the finished one: its body and every
      // place to which the needle will pull it.
      let over = 0;
      for (const [px, py, r] of body) {
        const dx = Math.max(0, Math.abs(px - x) - hx),
          dy = Math.max(0, Math.abs(py - y) - hy);
        over = Math.max(over, r - Math.hypot(dx, dy));
      }
      // Or on the ink of it as it lies now. Better beside the icon than there.
      let ink = 0;
      for (let i = 0; i <= 16; i++)
        for (let j = 0; j <= 6; j++) ink += bath(x + hx * (i / 8 - 1), y + hy * (j / 3 - 1)) > 1;
      if (ink > 4 || over > 0.12) continue;
      // The share of light water behind the letters, as it is seen once spread.
      let light = 0;
      for (let i = 0; i < 17; i++)
        for (let j = 0; j < 7; j++)
          light += bath(x + SPREAD * hx * (i / 8 - 1), y + SPREAD * hy * (j / 3 - 1)) > 0.35;
      const score = light / 119;
      if (score < least) [best, least] = [{ at: [x, y], middle, size, hx, hy }, score];
    }
    // Too long for the tray anywhere in it, whatever the ink and the animal do.
    if (!sized) words.refuse();
    return best;
  };
  const words = inscribe(w, 'agate', {
    rows: 2,
    longest: 14,
    strokes: true,
    seen() {
      // A title with a sign the hand never learned goes to the strip. It waits
      // until the ink is ready: working it out in one go would stop the picture.
      if (!words.pen || words.pen !== pen || !made || marbler.stage === 'lift') return 0;
      const [x, y] = place.at,
        [along, across] = lines(x, y),
        small = high * across,
        wide = 2 * place.hx * along;
      if (far() || small < LEAST || small > MOST || wide > 0.4 * 1920) return 0;
      a.set(x - place.hx, y - place.hy, 0);
      b.set(x + place.hx, y - place.hy, 0);
      c.set(0, 2 * place.hy, 0);
      return readable(w.camera, a, b, c);
    },
  });
  // The camera comes back to the ink when the animals are in the tray again.
  words.soon = () => (place && far() ? 8 : Infinity);
  const { dispose } = w;
  w.dispose = () => {
    u.veinBands.value.dispose();
    u.veinFlow.value.dispose();
    dispose?.call(w);
  };
  w.updates.push(() => {
    const take = u.wordsTake.value;
    marbler.reading = take.z > 0;
    if (words.pen !== pen && (!take.z || !made)) {
      pen = words.pen;
      made = null;
      place = pen && choose(pen);
      high = place?.size ?? 0;
      making = place
        ? veins(net, pen, {
            high,
            at: [place.at[0], place.middle],
            seed: (Math.floor((w.design[0] + 3) * 7e6) ^ words.serial) >>> 0,
          })
        : null;
    }
    if (making) {
      // A little every frame; all of it at once if it is wanted now.
      let step;
      const began = performance.now();
      do step = making.next();
      while (!step.done && (take.z > 0 || performance.now() - began < 8));
      if (step.done) {
        making = null;
        made = step.value;
        u.veinBands.value.dispose();
        u.veinFlow.value.dispose();
        u.veinBands.value = texture(made.bands, made.w, made.h);
        u.veinFlow.value = texture(made.flow, made.w, made.h);
        u.veinBox.value.set(...made.box);
        u.veinPlace.value.set(...place.at, place.hx, place.hy);
      }
    }
    const on = take.z > 0 && made && words.live;
    stylus.visible = false;
    if (!on) {
      u.veinAt.value.set(0, 0, 0, 0);
      set = marbler.set;
      return;
    }
    u.veinSet.value = set;
    const written = Math.max(0, Math.min(1.02, (take.x - 0.1) / 0.9));
    u.veinAt.value.set(written * 1.02, Math.min(1, take.x * 2.5), take.y, take.z);
    if (take.y || written >= 1) return;
    const tip = made.tips.find((p) => p[2] >= written);
    if (tip) {
      stylus.visible = true;
      stylus.position.set(tip[0], tip[1], 0.004);
    }
  });
}

// The pattern under the writing is spread to this much wider a part of the water.
const SPREAD = 0.4;

export const marbledGLSL = /* glsl */ `
uniform sampler2D veinBands,veinFlow;
uniform vec4 veinBox,veinPlace,veinAt;
uniform float veinSet;
// p: the place on the water. It comes back as the place its ink was before the
// writing.
vec2 written(vec2 p){
  if(veinAt.w<=0.)return p;
  float left=1.-smoothstep(0.,1.,veinAt.z);
  vec2 uv=(p-veinBox.xy)/veinBox.zw,q=p;
  // The bands bend after the stylus.
  if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
    float passed=smoothstep(-.02,.1,veinAt.x-texture2D(veinBands,uv).z);
    q+=texture2D(veinFlow,uv).xy*passed*left;
  }
  // Round the writing the water is drawn apart, and its bands lie broad and calm.
  vec2 r=(p-veinPlace.xy)/(veinPlace.zw+vec2(.2,.12));
  float wide=1.-smoothstep(.85,1.9,length(r));
  return q+(veinPlace.xy-q)*${(1 - SPREAD).toFixed(2)}*wide*smoothstep(0.,1.,veinAt.y)*left;
}
// The vein over whatever the bath shows at q.
vec3 inscribed(vec3 c,vec2 p,vec2 q){
  // Taken before any way out, or it is wild along the edge of the writing.
  float aa=max(fwidth(p.y),.0016)*.8;
  if(veinAt.w<=0.)return c;
  vec2 uv=(p-veinBox.xy)/veinBox.zw;
  if(uv.x<=0.||uv.x>=1.||uv.y<=0.||uv.y>=1.)return c;
  // A comb takes it away from the left.
  float gone=smoothstep(0.,1.,veinAt.z*1.7-.7*uv.x);
  if(gone>0.){
    uv.y+=gone*.16*pow(.5+.5*cos(p.x*70.),3.);
    uv.x+=gone*.012*sin(p.y*90.);
  }
  vec4 b=texture2D(veinBands,uv);
  // The same water moves the edges of this ink as of the rest.
  float d=b.x+.0032*(noise(p*38.+salt)-.5)+.0012*(noise(p*110.)-.5);
  float shown=(1.-smoothstep(veinAt.x-.012,veinAt.x,b.z))*(1.-smoothstep(.45,1.,gone))*step(.001,veinAt.x);
  if(shown<=0.||d>aa)return c;
  // One of the gold inks of the animals, speckled and crowding at its rim as the
  // ink of every drop does.
  vec3 ink=pigments[6+5*int(veinSet+.5)];
  ink*=(.72+.5*noise(q*5.+salt))*(.86+.28*noise(q*47.+veinSet*7.));
  ink*=1.-.35*exp(min(0.,d)*320.);
  return mix(c,ink,(1.-smoothstep(-aa,aa,d))*shown);
}
`;
