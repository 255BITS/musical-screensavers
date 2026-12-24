import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { knots, land } from './pond-tale.js';
import { folder, foldGLSL } from './fold-words.js';

// The net of light on the bed of the pond is drawn into writing: its own threads
// bend until they run round the letters, and the light gathers inside them. It lies
// under the water, so it wobbles with the ripples and the fish swim over it.
export const writtenGLSL = /* glsl */ `
  ${wordsGLSL}${foldGLSL}
  uniform vec4 page; // middle on the bed, world units per em
  // x: inside a stroke, y: how far the net is drawn here, z: ems from the ink, w: how deep inside.
  vec4 writing(vec2 p){
    vec2 at_=(p-page.xy)/page.z;
    float half_=.5*(fold.x>0.?max(fold.x,wordsBox.x-fold.x):wordsBox.x);
    float aa=max(fwidth(p.y)/page.z,.02);
    if(abs(at_.x)>half_+1.||abs(at_.y)>1.9)return vec4(0.,0.,.5,0.);
    float t=swift;
    // Light moved by the water above it: the swell, and whatever fell in.
    vec2 swell=vec2(noise(at_*1.7+vec2(.5,-.4)*t),noise(at_*1.7+vec2(-.3,.45)*t+7.))-.5;
    vec2 moved=at_+.11*swell-.22*rings(p);
    float run=sat((moved.x+half_)/max(2.*half_,1.));
    float on=smoothstep(0.,.35,wordsTake.x*1.35-run)*(1.-smoothstep(0.,.35,wordsTake.y*1.35-run));
    // Before it gathers, and after, the light is as loose as the rest of the net.
    moved+=(1.-on)*(1.-on)*1.9*(vec2(fbm(at_*.8+vec2(3.,.2*t)),fbm(at_*.8+vec2(.2*t,11.)))-.5);
    vec3 a=folded(moved.x,moved.y),b=folded(moved.x+.2,moved.y+.2),e=folded(moved.x-.2,moved.y-.2);
    Words k=words(a.xy);
    float d=mix(-.25,k.d,a.z);
    float round_=max(mix(-.25,words(b.xy).d,b.z),mix(-.25,words(e.xy).d,e.z));
    float soft=aa+.16*(1.-on);
    // A thread of light is never the same width for long.
    float wide=.018+.045*(noise(moved*5.+vec2(.6,-.4)*t)-.5);
    float there=sat(wordsTake.z*1.5)*on;
    return vec4(smoothstep(-soft,soft,d+wide)*there,smoothstep(-.25,-.03,max(d,round_-.17))*there,
      max(0.,-d),smoothstep(-.02,.045,d));
  }
  vec3 written(vec3 c,vec4 say,float drawn,vec2 q,vec3 sun,float hour){
    // What gathers in the strokes is taken from the water right beside them.
    c*=1.-.22*say.y*(1.-say.x)*smoothstep(.02,.1,say.z)*smoothstep(.25,.12,say.z);
    // Focused light is never even: it pools, and thins almost to water.
    float pool=noise(q*4.1+vec2(.7,-.5)*swift),thread=bell(6.*(noise(q*2.6+vec2(-.4,.6)*swift+9.)-.5));
    vec3 rim=mix(vec3(.55,.78,.46),vec3(.44,.66,.8),hour),core=mix(vec3(.98,.76,.32),vec3(.93,.93,.8),hour);
    vec3 light=mix(rim,core,sat(.15+.85*say.w+.55*thread-.35*(1.-pool)))*(.82+.14*sun)*(.5+.9*pool+.2*thread+.1*lightLevel.y);
    // The threads on their way in and out carry the same light, fainter.
    c=mix(c,rim,sat(1.4*drawn*(1.-say.x))*.55);
    return mix(c,light,say.x);
  }
`;

export function bed(w, tale) {
  const u = w.uniforms;
  u.page = uniform(new T.Vector4(0, 0, 1, 0));
  const fold = folder(u);
  const ray = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  let held = null,
    spot = null,
    level = 0;
  const bone = new T.Vector3(),
    edge = new T.Vector3();
  // How much of the writing lies under a fish or the dragon now, as the eye has it.
  const covered = (place, long, em) => {
    const data = u.spines?.value.image.data;
    if (!data) return 0;
    const spots = new Set();
    for (let o = 0; o < data.length; o += 24) {
      bone.set(data[o], data[o + 1], data[o + 2]).project(w.camera);
      edge.set(data[o] + data[o + 3] + 0.25, data[o + 1], data[o + 2]).project(w.camera);
      const r = Math.abs(edge.x - bone.x) * w.camera.aspect;
      for (let i = 0; i < 9; i++) {
        from.set(place.x + (i / 8 - 0.5) * long * em, place.y, place.z).project(w.camera);
        if (Math.hypot((from.x - bone.x) * w.camera.aspect, from.y - bone.y) < r) spots.add(i);
      }
    }
    for (const fry of tale.small) {
      bone.set(fry.x, fry.y, fry.z).project(w.camera);
      for (let i = 0; i < 9; i++) {
        from.set(place.x + (i / 8 - 0.5) * long * em, place.y, place.z).project(w.camera);
        if (Math.hypot((from.x - bone.x) * w.camera.aspect, from.y - bone.y) < 0.04) spots.add(i);
      }
    }
    return spots.size / 9;
  };
  // Where on the bed a point of the screen looks.
  const down = (x, y) => {
    const eye = w.camera.position;
    ray.set(x, y, 0.5).unproject(w.camera).sub(eye);
    let z = 0,
      s = (z - eye.z) / ray.z;
    if (eye.y + s * ray.y > land.lip) {
      z = land.rise;
      s = (z - eye.z) / ray.z;
    }
    return new T.Vector3(eye.x + s * ray.x, eye.y + s * ray.y, z);
  };
  const sizeAt = (place, long) => {
    const d = place.distanceTo(w.camera.position);
    const tall = 2 * d * Math.tan((w.camera.fov * Math.PI) / 360);
    // About fifty lines in 1080, more for a single short word, and no wider
    // than a third of the picture.
    return Math.min((long < 4 ? 0.062 : 0.048) * tall, (0.26 * tall * w.camera.aspect) / long);
  };
  // shy: how much a fish across the line counts. Fish passing over writing that
  // is there already are only the pond.
  const measure = (place, words, shy = 2.5) => {
    const long = Math.max(1, fold(words.box));
    const em = sizeAt(place, long);
    from.copy(place).x -= 0.5 * long * em;
    to.copy(place).x += 0.5 * long * em;
    up.set(0, em, 0);
    let seen = readable(w.camera, from, to, up);
    const home = place.y > land.lip ? place.y - land.step : place.y;
    // The sign the two of them make lies over the bed.
    const ring = w.hero?.();
    if (ring?.radius === land.half) {
      const dx = Math.max(0, Math.abs(place.x - ring.at[0]) - 0.5 * long * em);
      const dy = Math.max(0, Math.abs(place.y - ring.at[1]) - em);
      if (Math.hypot(dx, dy) < land.half + 0.2) seen = 0;
    }
    // The falls are no place to write.
    if (place.y > land.lip - 1.5 && place.y < land.lip + 2.5) seen = 0;
    // The lilies lie over the four corners.
    for (const x of [-5.5, 5.5])
      for (const y of [-2.9, 2.9]) {
        const dx = Math.max(0, Math.abs(place.x - x) - 0.5 * long * em);
        const dy = Math.max(0, Math.abs(home - y) - em);
        if (Math.hypot(dx, dy) < 1.3) seen *= 0.3;
      }
    // The little fish are about to stand in their signs round the ring, or do.
    if (tale.act === 'meet' || tale.act === 'wheel') {
      const dx = Math.max(0, Math.abs(place.x) - 0.5 * long * em);
      const dy = Math.max(0, Math.abs(place.y) - em);
      if (Math.hypot(dx, dy) < land.half + 0.3) seen = 0;
    }
    // Going up the stream, or over the falls, the eye leaves its place behind.
    if (tale.act === 'stream' || tale.act === 'dive') seen = 0;
    // Nor the water the dragon is winding over, round the moon.
    if (tale.act === 'fly')
      for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const r = Math.hypot((place.x + k * long * em) / 1.42, place.y - land.step);
        if (r > 1.6 && r < 4.6) seen = 0;
      }
    return { seen: seen * Math.max(0, 1 - shy * covered(place, long, em)), em };
  };
  // Open water beside the ring the fish keep, else above or below it.
  const spots = [
    [-0.68, 0.04],
    [0.68, 0.04],
    [-0.68, -0.14],
    [0.68, 0.2],
    [0, 0.7],
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.55, 0.52],
    [0.55, 0.52],
    [0, -0.5],
  ];
  const best = (words) => {
    let top = null,
      from_ = null,
      most = -1;
    for (const s of spots) {
      const place = down(...s);
      const { seen } = measure(place, words);
      if (seen > most + 0.05) [top, from_, most] = [place, s, seen];
    }
    return { place: top, spot: from_, seen: most };
  };
  const words = inscribe(w, 'koi', {
    rows: 2,
    seen(state) {
      if (held && u.wordsTake.value.z > 0) return measure(held, state, 0.8).seen;
      // While the two come together they swim across any long line.
      return tale.act === 'meet' && fold(state.box) > 8 ? 0 : best(state).seen;
    },
  });
  // Called once the eye is in its place for this frame.
  return () => {
    // The upper pond has become the lower one, and the writing goes down with it.
    if (held && tale.level !== level) {
      held.y -= land.step * (tale.level - level);
      held.z -= land.rise * (tale.level - level);
    }
    level = tale.level;
    // While there is a title to read, the two stay in their ring.
    if ((words.live || words.due) && tale.act === 'wheel' && tale.age < 30)
      tale.long = Math.max(tale.long, tale.age + 2);
    if (u.wordsTake.value.z <= 0) {
      held = null;
      return;
    }
    if (!held) ({ place: held, spot } = best(words));
    // The eye drifts in toward the sign; the light keeps its place in the view.
    else if (tale.act === 'meet' || tale.act === 'wheel') held.lerp(down(...spot), 0.02);
    u.page.value.set(held.x, held.y, measure(held, words).em, 0);
  };
}
