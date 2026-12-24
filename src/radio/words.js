// The song title as a thing in the set. The player sends the drawn shape of the
// words (transport/cast/plate.js) and how far their performance has come. A
// scene calls inscribe() once and builds the letters into its own surfaces with
// wordsGLSL, so its light, fog, reflections and occlusion fall on them.
import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';

const quiet = () => new T.Vector4(0, 1, 0, 0);
const blank = () => {
  const t = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat);
  t.needsUpdate = true;
  return t;
};
const dots = () => {
  const t = new T.DataTexture(new Float32Array(4 * 2048), 64, 32, T.RGBAFormat, T.FloatType);
  t.needsUpdate = true;
  return t;
};
const whole = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;
const real = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;

// Pen strokes, for a scene which asked for them: [x, y, time, starts a stroke]
// (see transport/cast/hand.js), with time never running back.
function strokes(pen) {
  const d = pen?.data;
  if (!(d instanceof Int16Array) || !d.length || d.length % 4 || d.length > 32000) return false;
  if (!real(pen.width, 0, 200) || !whole(pen.rows, 1, 2)) return false;
  for (let i = 2; i < d.length; i += 4) if (d[i] < (i > 2 ? d[i - 4] : 0)) return false;
  return true;
}

// After a scene has refused a page, the player is given no room for so long, then
// for a moment the room again, so that a new title can reach the scene.
export const HOLD = 25000,
  OPEN = 1500;

// The latest page for each of the last few scenes. A page is only a picture.
const pages = new Map(),
  arrived = new WeakMap();
let performed = null;
export function acceptWords(m) {
  if (m?.type !== 'midwinter-words' || typeof m.name !== 'string' || m.name.length > 24) return false;
  if (m.take !== undefined) {
    if (!(m.take instanceof Float32Array) || m.take.length !== 8 || !m.take.every(Number.isFinite)) return false;
    performed = { name: m.name, serial: m.serial, take: m.take, at: performance.now() };
    return true;
  }
  const { w, h, data, homes } = m;
  if (!whole(w, 1, 4096) || !whole(h, 1, 256) || !(data instanceof Uint8Array) || data.length !== 4 * w * h) return false;
  if (!(homes instanceof Float32Array) || homes.length !== 8192) return false;
  if (!whole(m.rows, 1, 2) || !whole(m.letters, 0, 256) || !real(m.width, 0, 80) || !real(m.high, 1, 4)) return false;
  if (m.pen !== undefined && !strokes(m.pen)) return false;
  arrived.set(m, performance.now());
  pages.delete(m.name);
  pages.set(m.name, m);
  if (pages.size > 3) pages.delete(pages.keys().next().value);
  return true;
}

// rows: how many rows this place has room for. longest: with two rows, break a name
// of more letters than this. seen(): 0..1, how well the place can be read now, asked
// after the size of the words is known. Below a half the player waits a few seconds,
// then writes beside its icon. state.due is true meanwhile: an act or a camera can
// make room. If a scene knows that its place opens later, soon() gives the seconds
// until then, and the player waits up to half a minute. state.stay is how long the
// words want to remain, in seconds.
// refuse(): this scene can never hold the present title, whatever the camera or the
// act does: by its size, its rows or a sign. seen() is then 0 and due false until
// another page arrives, and the player takes the strip at once. Never call it for
// what a later moment could mend.
// strokes: also send the title as a hand writes it; state.pen then holds it, or
// null when the pen has not learned one of the signs.
export function inscribe(w, name, { rows = 1, longest, strokes: handwritten = false, seen }) {
  const u = w.uniforms;
  Object.assign(u, {
    wordsMap: uniform(blank()),
    wordsHomes: uniform(dots()),
    wordsBox: uniform(new T.Vector4(1, 1.45, 1, 0)),
    wordsTake: uniform(quiet()),
    wordsWave: uniform(new T.Vector4()),
  });
  // The page the scene has refused, whether it was old when we met it, and from
  // when the turns of withholding and offering the room are counted.
  let page,
    refused,
    stale = false,
    since = 0,
    counted = null;
  const state = (w.inscription = {
    name,
    rows,
    longest,
    strokes: handwritten,
    pen: null,
    seen: () => 0,
    live: false,
    soon: () => Infinity,
    due: false,
    stay: 17,
    serial: 0,
    box: u.wordsBox.value,
    refuse() {
      if (!page || refused === page) return;
      refused = page;
      counted = null;
      state.due = false;
    },
    // Asked by the viewer while this scene alone is on: true when the player
    // should be told of no room at all. It was told of none for HOLD, then of
    // the room for OPEN, and so on: it posts a page only while it sees room, and
    // that is the one way a new title gets here. A scene which met an old page
    // offers the room first, as the title may have changed since.
    shut() {
      if (!page || refused !== page) return false;
      const now = performance.now();
      counted ??= stale ? now - HOLD : now;
      return (now - counted) % (HOLD + OPEN) < HOLD;
    },
  });
  w.updates.push(() => {
    const next = pages.get(name);
    if (next && next !== page) {
      page = next;
      u.wordsMap.value.dispose();
      u.wordsHomes.value.dispose();
      const map = new T.DataTexture(page.data, page.w, page.h, T.RGBAFormat);
      map.magFilter = map.minFilter = T.LinearFilter;
      map.needsUpdate = true;
      u.wordsMap.value = map;
      const homes = new T.DataTexture(page.homes, 64, 32, T.RGBAFormat, T.FloatType);
      homes.needsUpdate = true;
      u.wordsHomes.value = homes;
      u.wordsBox.value.set(page.width, page.high, page.rows, page.letters);
      state.serial = page.serial;
      state.pen = page.pen ?? null;
      since = w.time ?? 0;
      stale = performance.now() - (arrived.get(page) ?? 0) > 1000;
      // The pen has not learned one of the signs.
      if (handwritten && !page.pen) state.refuse();
    }
    const now = performed;
    // A player that has gone silent must not leave words behind.
    state.live =
      !!page && now?.name === name && now.serial === page.serial && (performance.now() - now.at < 900 || MIDWINTER_QA);
    if (state.live) {
      u.wordsTake.value.fromArray(now.take, 0);
      u.wordsWave.value.fromArray(now.take, 4);
    } else u.wordsTake.value.copy(quiet());
    if (state.live) since = -Infinity;
    state.due = !!page && refused !== page && !state.live && (w.time ?? 0) - since < 32;
  });
  state.seen = () => {
    const value = page && refused === page ? 0 : (seen?.(state) ?? 1);
    // The scene may find out only as it looks.
    return page && refused === page ? 0 : Math.max(0, Math.min(1, value));
  };
  const { dispose } = w;
  w.dispose = function () {
    dispose?.call(this);
    u.wordsMap.value.dispose();
    u.wordsHomes.value.dispose();
  };
  return state;
}

// How readable a flat stretch of the set is: from and to are the two ends of the
// line, em the world vector of one em upwards. 0 when it leaves the frame, is
// seen from behind, or its letters are smaller than about 24 lines in 1080.
const a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3();
const step = (low, high, x) => Math.max(0, Math.min(1, (x - low) / (high - low)));
export function readable(camera, from, to, em) {
  a.copy(from).project(camera);
  b.copy(to).project(camera);
  c.copy(from).add(em).project(camera);
  if (a.z > 1 || b.z > 1 || a.z < -1 || b.z < -1) return 0;
  // The lowest sixth belongs to the controls.
  const inside = Math.min(1 - Math.abs(a.x), 1 - Math.abs(b.x), 1 - a.y, 1 - b.y, a.y + 0.66, b.y + 0.66);
  const tall = Math.hypot((c.x - a.x) * camera.aspect, c.y - a.y) / 2;
  return step(0, 0.04, inside) * step(0.018, 0.026, tall) * (b.x > a.x ? 1 : 0);
}

// Everything is in ems. x runs from 0 to wordsBox.x along the line, y up from the
// baseline of a single row (two rows lie at +-.53).
export const wordsGLSL = /* glsl */ `
uniform sampler2D wordsMap;
uniform highp sampler2D wordsHomes;
uniform vec4 wordsBox;   // width, height with margins, rows, letters
uniform vec4 wordsTake;  // enter 0..1, exit 0..1, how much is there 0..1, seconds held
uniform vec4 wordsWave;  // crest along the line 0..1, its force, seed, seconds since the start
struct Words{float d,n,s,i;}; // to the edge (ems, + inside), across the stroke -1..1, pen order 0..1, letter
Words words(vec2 p){
  vec2 uv=vec2((p.x+.35)/(wordsBox.x+.7),(wordsBox.y*.5+.32-p.y)/wordsBox.y);
  vec4 t=texture2D(wordsMap,clamp(uv,.002,.998));
  vec2 out_=max(vec2(0.),abs(uv-.5)-.498);
  return Words((t.r*2.-1.)*.25-8.*(out_.x+out_.y)-(wordsTake.z<=0.?9.:0.),t.g*4.-2.,t.b,floor(t.a*255.+.5));
}
// Clean ink. aa: width of a pixel in ems, e.g. fwidth(p.y).
float inked(Words k,float aa){return clamp(k.d/max(aa,.0001)+.5,0.,1.);}
// 1 where a pen that writes the whole line in order has been; undone the same way.
float penned(Words k,float soft){
  float on=smoothstep(0.,soft,wordsTake.x*(1.+soft)-k.s),off=smoothstep(0.,soft,wordsTake.y*(1.+soft)-k.s);
  return on*(1.-off);
}
float wordsCrest(float x,float wide){
  float d=(x/max(wordsBox.x,.1)-mix(-.2,1.2,wordsWave.x))*wordsBox.x/wide;return wordsWave.y*exp(-d*d);
}
// Place i of 2048 inside the ink: xy in ems, z pen order, w letter.
vec4 wordsHome(int i){return texelFetch(wordsHomes,ivec2(i%64,i/64),0);}
`;

// A sheet of letters for scenes without a surface of their own to print on.
//   place: GLSL 'vec3 place(vec2 p)', from ems to the world. lib may add helpers.
//   body:  GLSL 'vec4 body(Words k,vec2 p,vec3 at,float aa)', straight colour and opacity.
export function lettering(w, { head = '', lib = '', place, body, order = 3, ...material }) {
  const mesh = noCull(
    new T.PlaneGeometry(1, 1, 120, 10),
    shader(
      w.uniforms,
      /* glsl */ `${head}${wordsGLSL}${lib}
      varying vec2 em_;varying vec3 at_;
      ${place}
      void main(){
        em_=vec2(mix(-.35,wordsBox.x+.35,uv.x),wordsBox.y*(uv.y-.5)+.32);
        at_=place(em_);
        gl_Position=wordsTake.z>0.?projectionMatrix*viewMatrix*vec4(at_,1.):vec4(2.,2.,2.,1.);
      }`,
      /* glsl */ `${head}${wordsGLSL}${lib}
      varying vec2 em_;varying vec3 at_;
      ${body}
      void main(){
        float aa=max(length(vec2(dFdx(em_.y),dFdy(em_.y))),length(vec2(dFdx(em_.x),dFdy(em_.x)))*.7);
        gl_FragColor=body(words(em_),em_,at_,aa);
        if(gl_FragColor.a<.002)discard;
      }`,
      {
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        ...material,
      },
    ),
    order,
  );
  w.scene.add(mesh);
  return mesh;
}
