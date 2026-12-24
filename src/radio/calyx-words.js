import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, wordsGLSL } from './words.js';
import { glintMap, penRuns, unpackGlints, EM } from './glint.js';
import { pond } from './calyx-flight.js';

// The moon's road on the dark water gathers into writing. The pen's lines lie on
// the lake itself, stretched away from the eye as letters painted on a road are,
// and are built of the road's own level glints, laid by a ParticleGAN that
// learned real glitter (see glint.js). The same wave slopes light them, and the
// road's strays run on through and past the words.
const margin = [4.5, 2];
export const glitterGLSL = /* glsl */ `
  ${wordsGLSL}
  uniform sampler2D glintMap;
  uniform vec4 lie;    // middle of the block on the water; one x height across and away
  uniform vec4 reach;  // the way the writing lies from the eye; half the block's width and depth in x heights
  // How still the water lies here: round the words the ripples sink, with a soft
  // edge, so that they are read.
  float stilled(vec2 k){
    if(wordsTake.z<=0.)return 0.;
    vec2 d=k-lie.xy,q=vec2(dot(d,vec2(-reach.y,reach.x))/lie.z,dot(d,reach.xy)/lie.w);
    float away=length(q/(reach.zw-vec2(${margin[0] - 1.2},${margin[1] - 0.6})));
    return (1.-smoothstep(.7,1.6,away+.3*(noise(q*.5+2.)-.5)))*sat(wordsTake.x*1.6)*(1.-wordsTake.y)*sat(wordsTake.z*1.5);
  }
  vec3 glitter(vec3 c,vec2 k,vec2 slope,float crest_){
    vec2 d=k-lie.xy,q=vec2(dot(d,vec2(-reach.y,reach.x))/lie.z,dot(d,reach.xy)/lie.w);
    float t=clock;
    // The waves carry each glint a little, row by row.
    vec2 moved=q+slope*vec2(.1,.1)+vec2((noise(vec2(q.y*5.,t*1.1+q.x*.35))-.5)*.14,(noise(vec2(q.x*1.5,t*.9))-.5)*.04);
    vec2 at_=vec2(.5+moved.x/(2.*reach.z),.5-moved.y/(2.*reach.w));
    // Read everywhere, so that no edge of the block can show.
    vec4 m=texture2D(glintMap,at_)*step(abs(q.x),reach.z)*step(abs(q.y),reach.w);
    float run=sat(at_.x),h=noise(q*3.5);
    float on=smoothstep(0.,.4,wordsTake.x*1.6-run-.2*h),off=smoothstep(0.,.4,wordsTake.y*1.6-run-.2*h);
    float there=sat(wordsTake.z*1.5)*on*(1.-off);
    // Between the glints the water is a little darker.
    float bright=smoothstep(.1,.5,dot(c,vec3(.33)));
    c*=1.-(.18+.4*bright)*m.b*there;
    // Two growths take turns in patches, as a wave face turns to the light and away.
    float turn_=smoothstep(.3,.7,noise(vec2(q.x*1.5+.3*t,q.y*2.5-.8*t)));
    float lit_=max(m.r*mix(1.,.6,turn_),m.a*mix(.6,1.,turn_));
    float twinkle=(.88+.24*sin((2.2+3.*m.g)*t+40.*m.g))*(.7+.3*smoothstep(-.92,-.6,sin((.5+m.g)*t+91.*m.g)));
    // The slope of the water here: faces that lean to the moon are bright.
    float face=.72+.4*smoothstep(-.1,.08,slope.x*reach.x+slope.y*reach.y);
    float whole=(1.-.35*sat(abs(crest_)*2.4))*face;
    // Level breaks run through the strokes as the ripples cross them, as they
    // do through the moon's own light.
    whole*=.68+.32*smoothstep(.2,.46,noise(vec2(q.x*1.3+.25*t,q.y*7.-1.3*t+slope.y*4.)));
    vec3 silver=mix(vec3(.62,.48,.62),vec3(1.05,.93,.96),smoothstep(.3,.9,lit_*twinkle));
    return mix(c,silver*.92,sat(lit_*twinkle*whole*there*1.2));
  }
`;

// A small letter in lines of a picture of 1080, as the eye has it, before the
// glints' own width makes it some six more: what is wanted and the least a sofa
// reads. The words are never wider or taller than these, tails and all.
const wanted = 32,
  least = 27,
  widest = 675,
  highest = 170,
  // Tall letters and tails beyond the rows' own distance, in x heights.
  ink = 3.8,
  // How much of a letter's height the slant of the water leaves to the eye, at
  // least and at most: as flat as the width allows, like the lily leaves.
  flat = 0.62,
  steep = 0.82,
  apart = 2.3, // rows, in x heights
  // The long tails of the hand would hang into the controls.
  tails = 0.55,
  // How far the eye dips to read.
  tilt = 0.14,
  // And how far it draws back, as a share of its distance.
  back = 0.24;

export function moonlight(w, bytes) {
  const u = w.uniforms;
  const net = unpackGlints(bytes);
  const blank = () => {
    const t = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat);
    t.needsUpdate = true;
    return t;
  };
  u.glintMap = uniform(blank());
  u.lie = uniform(new T.Vector4(0, 0, 1, 1));
  u.reach = uniform(new T.Vector4(0, -1, 1, 1));
  const point = new T.Vector3(),
    flower = new T.Vector3(0, 0.3, 0);
  // The eye dips a little while there is writing, to open the water before it.
  const eye = new T.PerspectiveCamera();
  let dip = 0;
  const look = () => {
    eye.copy(w.camera);
    // As it will be once it has drawn back and dipped.
    eye.translateZ((back * eye.position.length() * (1 - dip)) / (1 + back * dip));
    eye.rotateX(-tilt * (1 - dip));
    eye.updateMatrixWorld();
  };
  // Is this place on the water under the flower, or behind it from where we look?
  const flowered = (at) => {
    for (let k = 0; k <= 10; k++) {
      const t = k / 14,
        x = at.x + (eye.position.x - at.x) * t,
        y = at.y + (eye.position.y - at.y) * t,
        z = at.z + (eye.position.z - at.z) * t;
      if (y < 0.7 && x * x + z * z < 1.95 * 1.95) return true;
    }
    return false;
  };
  // The pen's writing in x heights: how wide, and from its top to its foot.
  const block = (words) => {
    const pen = words.pen;
    return { wide: pen.width, tall: 2.6 + (pen.rows - 1) * apart };
  };
  // How wide one x height is drawn, or 0 when the name cannot be both small and
  // read here.
  const size = ({ wide, tall }) => {
    const squash = Math.max(flat, Math.min(steep, (least * wide) / widest)),
      xh = Math.min(wide < 6 ? 42 : wide < 12 ? wanted + 4 : wanted, highest / (tall - 2.6 + ink), (widest * squash) / wide);
    // A hair under, from rounding, is not too small.
    return xh < least - 0.1 ? null : { px: xh / squash, squash };
  };
  // A place on the water under the point (x, y) of the picture, with the size
  // the letters need to have there.
  const lay_ = (x, y, words) => {
    const from = eye.position;
    point.set(x, y, 0.5).unproject(eye).sub(from);
    if (point.y > -1e-3) return null;
    point.multiplyScalar((pond - from.y) / point.y).add(from);
    const cx = point.x,
      cz = point.z,
      far = Math.hypot(cx - from.x, cz - from.z),
      slant = Math.hypot(far, from.y - pond),
      lines = 540 / Math.tan((eye.fov * Math.PI) / 360),
      fit = size(block(words));
    if (!fit) return null;
    const { px, squash } = fit,
      across = (px * slant) / lines;
    const f = eye.getWorldDirection(point),
      long = Math.hypot(f.x, f.z);
    return {
      x: cx,
      z: cz,
      across,
      away: (across * slant * squash) / (from.y - pond),
      dx: f.x / long,
      dz: f.z / long,
    };
  };
  const corner = new T.Vector3();
  // Where a point of the writing is in the picture: a across, b away, x heights.
  const at = new T.Vector3();
  const see = (place, a, b, camera = eye) =>
    corner
      .copy(
        at.set(
          place.x - a * place.across * place.dz + b * place.away * place.dx,
          pond,
          place.z + a * place.across * place.dx + b * place.away * place.dz,
        ),
      )
      .project(camera);
  // slack: writing which is there may stay a little closer to the edges.
  const measure = (place, words, slack = 0) => {
    const { wide, tall } = block(words);
    let inside = 1,
      hidden = 0;
    for (let i = 0; i <= 14; i++)
      for (let j = 0; j <= 4; j++) {
        // The tails of the lower row hang a little under the block.
        const p = see(place, (i / 14 - 0.5) * (wide + 1), (j / 4 - 0.5) * tall - (j ? 0 : 0.6));
        if (p.z > 1) return { seen: 0, xh: 0 };
        // The lowest sixth belongs to the controls.
        inside = Math.min(inside, 0.95 - Math.abs(p.x), p.y + 0.59, 0.95 - p.y);
        if (flowered(at)) hidden++;
      }
    // The smallest letters: a small letter of the far row.
    const low = see(place, 0, tall / 2 - 1.8).y;
    const xh = (see(place, 0, tall / 2 - 0.8).y - low) * 540;
    let seen = inside > -slack && xh >= least - 2 - 40 * slack ? 1 : 0;
    // Words which are there already may reach a little further under the petals.
    seen *= Math.max(0, 1 - hidden / (slack ? 22 : 14));
    return { seen, xh };
  };
  // The writing's box in the picture: left, foot, right, top.
  const box = (place, words, camera) => {
    const { wide, tall } = block(words),
      out = [9, 9, -9, -9];
    for (const i of [-0.5, 0, 0.5])
      for (const j of [-0.5, 0.5]) {
        const p = see(place, i * (wide + 0.8), j * tall - (j < 0 ? 0.5 : 0), camera);
        out[0] = Math.min(out[0], p.x);
        out[1] = Math.min(out[1], p.y);
        out[2] = Math.max(out[2], p.x);
        out[3] = Math.max(out[3], p.y);
      }
    return out;
  };
  const moonX = () => {
    const m = u.moonAt.value;
    point.set(m.x, 0, m.z).setLength(80).add(eye.position).setY(pond).project(eye);
    return point.z < 1 && Math.abs(point.x) < 1.2 ? point.x : null;
  };
  // On the road if it can be, and with the fewest leaves.
  const best = (words) => {
    look();
    const road = moonX();
    let place = null,
      spot = null,
      most = -9,
      seen = 0;
    for (let x = -0.6; x <= 0.61; x += 0.15)
      for (let y = -0.56; y <= 0.62; y += 0.03) {
        const p = lay_(x, y, words);
        if (!p) continue;
        const m = measure(p, words);
        const off = road === null ? 0 : Math.min(0.8, Math.abs(x - road));
        // A clear place comes before a near one.
        const value = m.seen - (m.seen < 0.8 ? 2 : 0) - 0.6 * off - 0.2 * Math.abs(y + 0.3);
        if (value > most) [place, spot, most, seen] = [p, [x, y], value, m.seen];
      }
    return { place, spot, seen };
  };
  // The leaves drift out of the way of the writing, and back after it.
  // The leaves, and the white lilies, which stand up and need more water round them.
  const floats = [
    ...u.leaf_.value.map((at) => ({ at, was: at.clone(), r: at.z + 0.1 })),
    ...u.white_.value.map((at) => ({ at, was: at.clone(), r: 2 * at.z + 0.4 })),
  ];
  const room = (place, words, much) => {
    const { wide, tall } = block(words),
      a = place.across * (wide / 2 + 0.5),
      b = place.away * (tall / 2 + 0.2);
    floats.forEach(({ at, was, r }) => {
      const x = was.x - place.x,
        z = was.y - place.z,
        along = -x * place.dz + z * place.dx,
        deep = x * place.dx + z * place.dz;
      // The shortest way out: to a side, or away from the eye and toward it.
      const side = a + r - Math.abs(along),
        out = b + r - Math.abs(deep);
      let da = 0,
        db = 0;
      if (side > 0 && out > 0) {
        if (side < out) da = (along < 0 ? -side : side) * much;
        else db = (deep < 0 ? -out : out) * much;
      }
      at.x = was.x - da * place.dz + db * place.dx;
      at.y = was.y + da * place.dx + db * place.dz;
    });
  };
  // It holds its place in the view: the eye moves slowly, and the light on the
  // water moves with it.
  let held = null,
    spot = null,
    lately = null,
    serial = -1,
    work = null,
    tipping = 0,
    far = null,
    then = 0;
  const ahead = new T.Vector3();
  w.updates.push(() => {
    const at = w.camera.getWorldDirection(ahead).y,
      dt = w.time - then;
    if (dt > 0.01) {
      if (far !== null) tipping += (Math.abs(at - far) / dt - tipping) * Math.min(1, dt * 3);
      far = at;
      then = w.time;
    }
  });
  const words = inscribe(w, 'garden', {
    rows: 2,
    longest: 14,
    strokes: true,
    seen(state) {
      if (!state.pen) return 0;
      if (held && u.wordsTake.value.z > 0) {
        look();
        const now = measure(held, state, 0.06).seen;
        return now < 0.7 ? Math.max(now, best(state).seen) : now;
      }
      // Not while the eye is tipping up or down: what is open water now will not be.
      return tipping > 0.02 ? 0 : best(state).seen;
    },
  });
  // The title's glints are grown once, when it comes, a little in each frame.
  const lay = function* (words) {
    const { wide, tall } = block(words),
      unit = EM / 2,
      width = wide + 2 * margin[0],
      high = tall + 2 * margin[1],
      W = Math.ceil(width * unit),
      H = Math.ceil(high * unit);
    const lines = penRuns(words.pen, unit, margin[0], margin[1] + 1.8, apart, tails);
    const map = yield* glintMap(
      net,
      lines,
      W,
      H,
      [margin[0] * unit, margin[1] * unit],
      Math.floor((w.design[0] + 2) * 1e8) + 997 * words.serial,
    );
    u.glintMap.value.dispose();
    const t = new T.DataTexture(map.data, map.w, map.h, T.RGBAFormat);
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    u.glintMap.value = t;
    u.reach.value.z = W / unit / 2;
    u.reach.value.w = H / unit / 2;
  };
  const { dispose } = w;
  w.dispose = function () {
    u.glintMap.value.dispose();
    dispose?.call(this);
  };
  // Where it will probably be, chosen while it waits, so that the air over it
  // is clear when it comes.
  let coming = null,
    chosen = -9;
  w.updates.push(() => {
    // It cannot be both small enough and read.
    if (words.pen && !size(block(words))) words.refuse();
    if ((u.wordsTake.value.z <= 0 && !words.due) || !words.pen) {
      held = coming = null;
      return;
    }
    if (!words.live && w.time - chosen > 0.5) {
      chosen = w.time;
      const next = best(words);
      coming = next.seen > 0.5 ? next.place : null;
    }
    if (serial !== words.serial) {
      serial = words.serial;
      held = null;
      u.glintMap.value.dispose();
      u.glintMap.value = blank();
      work = lay(words);
    }
    const until = performance.now() + 5;
    while (work && performance.now() < until) if (work.next().done) work = null;
    if (u.wordsTake.value.z <= 0) {
      held = null;
      return;
    }
    if (!held) ({ place: held, spot } = best(words));
    else {
      look();
      const now = lay_(...spot, words);
      // Where the flower would take the writing, it glides to open water.
      if (!now || measure(now, words, 0.06).seen < 0.7) {
        const other = best(words);
        if (other.seen > (now ? measure(now, words, 0.06).seen : 0) + 0.2) {
          spot = spot.map((v, i) => v + 0.04 * (other.spot[i] - v));
        }
      }
      if (now) for (const k of Object.keys(held)) held[k] += 0.2 * (now[k] - held[k]);
    }
    if (!held) return;
    u.lie.value.set(held.x, held.z, held.across, held.away);
    u.reach.value.x = held.dx;
    u.reach.value.y = held.dz;
  });
  const dipped = (camera, dt) => {
    lately = held ?? lately;
    if (lately) room(lately, words, Math.min(1, 1.3 * dip));
    dip += ((words.live ? 1 : 0) - dip) * -Math.expm1(-dt * 1.1);
    if (dip > 1e-4) {
      camera.translateZ(back * dip * camera.position.length());
      camera.rotateX(-tilt * dip);
      camera.updateMatrixWorld();
    }
    const place = words.live ? held : words.due ? coming : null;
    dipped.box = place && words.pen ? box(place, words, camera) : null;
  };
  return dipped;
}
