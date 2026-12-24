// The title is the shadow of a tangle of brass. The wire is bent along the very
// strokes of the letters, each at its own depth, so from where we sit it is
// nonsense; it comes down turning just over the place on the wall where its
// shadow lies, and when it faces its lamp the blur draws together into words.
import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { smooth } from '../random.js';
import { inscribe, readable } from './words.js';
import { stageGLSL } from './stage.js';

const most = 2048;
// Texels of the drawn words to one em, and how many go into one piece of wire.
const texels = 56,
  piece = 5;

// The middle of every stroke, one texel wide (Zhang and Suen).
function thin(ink, w, h) {
  const around = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  let left = [];
  for (let i = w + 1; i < ink.length - w - 1; i++) if (ink[i]) left.push(i);
  const n = new Uint8Array(8);
  for (let changed = true; changed;) {
    changed = false;
    for (const turn of [0, 1]) {
      const gone = [];
      for (const i of left) {
        let count = 0,
          steps = 0;
        for (let k = 0; k < 8; k++) count += n[k] = ink[i + around[k]];
        for (let k = 0; k < 8; k++) steps += !n[k] && n[(k + 1) & 7];
        if (count < 2 || count > 6 || steps !== 1) continue;
        const [a, b, c, d] = [n[0], n[2], n[4], n[6]];
        if (turn ? a && b && d : a && b && c) continue;
        if (turn ? a && c && d : b && c && d) continue;
        gone.push(i);
      }
      for (const i of gone) ink[i] = 0;
      changed ||= gone.length > 0;
      left = left.filter((i) => ink[i]);
    }
  }
  return left;
}

// The middles of the specks of ink that are too small to have a stroke.
function dots(ink, w, h) {
  const seen = new Uint8Array(ink.length),
    out = [];
  for (let start = w; start < ink.length - w; start++) {
    if (!ink[start] || seen[start]) continue;
    const speck = [start];
    seen[start] = 1;
    for (let k = 0; k < speck.length && speck.length <= 90; k++)
      for (const d of [-1, 1, -w, w]) {
        const j = speck[k] + d;
        if (ink[j] && !seen[j]) {
          seen[j] = 1;
          speck.push(j);
        }
      }
    if (speck.length > 90) continue;
    const x = speck.reduce((a, i) => a + (i % w), 0) / speck.length,
      y = speck.reduce((a, i) => a + Math.floor(i / w), 0) / speck.length;
    out.push(Math.round(y) * w + Math.round(x));
  }
  return out;
}

// The strokes as runs of texels, from end to end.
export function strokes(data, w, h) {
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = data[4 * i] > 130 ? 1 : 0;
  const lone = dots(ink, w, h);
  const bones = thin(ink, w, h);
  const next = new Map(
    bones.map((i) => {
      const out = [-1, 1, -w, w].map((d) => i + d).filter((j) => ink[j]);
      // A corner is cut only where there is no square way round it.
      for (const [a, b] of [
        [-1, -w],
        [1, -w],
        [-1, w],
        [1, w],
      ])
        if (ink[i + a + b] && !ink[i + a] && !ink[i + b]) out.push(i + a + b);
      return [i, out];
    }),
  );
  const walked = new Set(),
    key = (a, b) => (a < b ? a * ink.length + b : b * ink.length + a);
  const runs = [];
  const walk = (from) => {
    const run = [from];
    for (let at = from; ;) {
      const to = next.get(at).find((j) => !walked.has(key(at, j)));
      if (to === undefined) break;
      walked.add(key(at, to));
      run.push((at = to));
      if (next.get(at).length !== 2) break;
    }
    if (run.length > 1) runs.push(run);
    return run.length > 1;
  };
  // Ends first, then forks, then what closes on itself.
  for (const want of [(n) => n === 1, (n) => n > 2, () => true])
    for (const i of bones) if (want(next.get(i).length)) while (walk(i));
  // The dot of an i thins away to next to nothing: it gets a bead of wire.
  for (const i of lone) runs.push([i, i]);
  return runs;
}

// Ends of every piece of wire in ems from the middle of the title.
export function pieces(data, w, h, width, high, out) {
  let n = 0;
  for (const run of strokes(data, w, h)) {
    // A spur of a texel or two is only the thinning.
    if (run.length < 3 && run[0] !== run.at(-1)) continue;
    const at = (k) => {
      let x = 0,
        y = 0,
        count = 0;
      // Rounded a little, as a bent wire is.
      for (let j = Math.max(0, k - 2); j <= Math.min(run.length - 1, k + 2); j++, count++) {
        x += run[j] % w;
        y += Math.floor(run[j] / w);
      }
      if (k === 0 || k === run.length - 1) [x, y, count] = [run[k] % w, Math.floor(run[k] / w), 1];
      return [(x / count + 0.5) / texels - 0.35 - width / 2, high / 2 - (y / count + 0.5) / texels];
    };
    const parts = Math.max(1, Math.round((run.length - 1) / piece));
    for (let i = 0, from = at(0); i < parts && n < most; i++) {
      const to = at(Math.round(((i + 1) * (run.length - 1)) / parts));
      // A bead still needs a direction.
      if (to[0] === from[0] && to[1] === from[1]) to[0] += 0.004;
      out.set([...from, ...to], 4 * n++);
      from = to;
    }
  }
  // Two threads up to the ceiling, from the highest wire on either side.
  for (const side of [-1, 1]) {
    let best;
    for (let i = 0; i < n; i++) {
      const [x, y] = out.subarray(4 * i);
      if (Math.abs(x - side * 0.3 * width) < 0.6 && !(best && best[1] >= y)) best = [x, y];
    }
    if (best && n < most) out.set([...best, best[0], best[1] + 40], 4 * n++);
  }
  return n;
}

const wireGLSL = /* glsl */ `
  attribute vec4 ends;
  uniform vec4 hangAt;   // middle of the shadow on the right wall, one em there, how far turned
  uniform vec4 hanging;  // height still to come down, how much is there, size of the wire, seed
  uniform vec3 wireAt;   // the middle of the wire in the room
  const float FOOT=1.45,WALL=12.2;
  // How far behind or before the drawing a point of it has been bent.
  float bent_(vec2 e){
    return 2.6*sin(1.7*e.x+2.3*e.y+hanging.w)+1.7*sin(1.1*e.x-3.7*e.y+2.*hanging.w);
  }
  // e in the frame of the turning wire: along, up, deep.
  vec3 turned_(vec2 e,vec2 foot){
    // A thread hangs plumb.
    float deep=bent_(e.y>20.?foot:e),c=cos(hangAt.w),s=sin(hangAt.w);
    return vec3((e.y>20.?foot.x:e.x)*c+deep*s,e.y,deep*c-(e.y>20.?foot.x:e.x)*s);
  }
  vec3 hung_(vec2 e,vec2 foot){
    vec3 q=turned_(e,foot);
    // The lamp stands low, so what hangs deeper hangs higher for the same shadow.
    q.y+=e.y>20.?0.:.3*bent_(e);
    return wireAt+q*hanging.z+vec3(0.,hanging.x,0.);
  }
`;

export function writing(w, show) {
  const u = w.uniforms;
  u.hangAt = uniform(new T.Vector4(0, 16, 1, 0));
  u.hanging = uniform(new T.Vector4(0, 0, 1, 1));
  u.wireAt = uniform(new T.Vector3());
  // Where the lamp reaches up to meet the writing: middle, half width, strength.
  u.titleLight = uniform(new T.Vector4(0, 16, 1, 0));

  const ends = new T.InstancedBufferAttribute(new Float32Array(4 * most), 4);
  const geometry = () => {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('ends', ends);
    g.instanceCount = 0;
    return g;
  };
  const wire = noCull(
    geometry(),
    shader(
      u,
      /* glsl */ `${stageGLSL}${wireGLSL}
      varying vec2 across;
      varying vec3 round_; // along and across the piece in thicknesses, its length
      varying float near;
      void main(){
        vec3 a=hung_(ends.xy,ends.xy),b=hung_(ends.zw,ends.xy),p=mix(a,b,position.x);
        vec3 way=normalize(b-a+vec3(1e-5,0.,0.)),side=normalize(cross(way,cameraPosition-p));
        float thick=(ends.w>20.?.014:.085)*hanging.z;
        near=smoothstep(-3.,3.,(p.z-wireAt.z)/hanging.z);
        float l=distance(a,b)/thick;
        round_=vec3(mix(-1.,l+1.,position.x),position.y,l);
        p+=side*position.y*thick+way*(position.x*2.-1.)*thick;
        across=vec2(position.y,dot(normalize(side),vec3(.7,.5,.5)));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      /* glsl */ `${stageGLSL}
      uniform vec4 hanging;
      varying vec2 across;
      varying vec3 round_;
      varying float near;
      void main(){
        float off=length(vec2(max(0.,max(-round_.x,round_.x-round_.z)),round_.y));
        if(off>1.)discard;
        float lit=sqrt(max(0.,1.-off*off));
        vec3 c=vec3(1.,.63,.24)*(.12+.42*lit+.5*pow(sat(1.-abs(across.x-.45*sign(across.y))),6.));
        // The far side of the tangle hangs in the dusk.
        gl_FragColor=vec4(c*(.42+.75*near),hanging.y);
      }`,
      { transparent: true, side: T.DoubleSide },
    ),
    3,
  );
  // Its shadow: the same wire, seen from the lamp.
  const shadow = noCull(
    geometry(),
    shader(
      u,
      /* glsl */ `${stageGLSL}${wireGLSL}
      varying vec2 at_;
      varying float long_,soft_;
      void main(){
        // Turned away from the wall it is a blur; facing it, sharp.
        float blur=min(1.,abs(sin(hangAt.w))+.12*hanging.x);
        vec2 foot=hangAt.xy+vec2(0.,hanging.x);
        vec2 qa=turned_(ends.xy,ends.xy).xy*hangAt.z+foot,qb=turned_(ends.zw,ends.xy).xy*hangAt.z+foot;
        vec2 way=qb-qa;
        float l=max(length(way),1e-4),nib=.083*hangAt.z*(1.+1.6*blur);
        way/=l;
        vec2 q=mix(qa,qb,position.x)+way*(position.x*2.-1.)*nib+vec2(-way.y,way.x)*position.y*nib;
        at_=vec2(mix(-nib,l+nib,position.x),position.y*nib)/nib;
        long_=l/nib;
        soft_=.7-.6*blur;
        // Threads are too thin to reach the wall.
        gl_Position=ends.w>20.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(q,-WALL+.035,1.);
      }`,
      /* glsl */ `
      uniform vec4 hanging;
      varying vec2 at_;
      varying float long_,soft_;
      void main(){
        float d=length(vec2(max(0.,max(-at_.x,at_.x-long_)),at_.y));
        float a=smoothstep(1.,soft_,d)*hanging.y*(.5+.5*smoothstep(0.,.7,soft_));
        if(a<=0.)discard;
        gl_FragColor=vec4(mix(vec3(1.6),vec3(.034,.02,.017),a),1.);
      }`,
      {
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendEquation: T.MinEquation,
        blendSrc: T.OneFactor,
        blendDst: T.OneFactor,
        side: T.DoubleSide,
      },
    ),
    1,
  );
  wire.visible = shadow.visible = false;
  w.scene.add(wire, shadow);

  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'marbles', {
    rows: 2,
    seen(state) {
      const { now } = show;
      // The mobile and the great moment need the whole wall.
      if (now.mobile > 0.02 || u.mood.value.w > 0.15 || u.omen.value.x > 0.02) return 0;
      if (!state.live && !['live', 'spin', 'after', 'open'].includes(show.act)) return 0;
      const { x, y, z } = u.hangAt.value;
      const half = 0.5 * state.box.x * z;
      from.set(x - half, y, -12.2);
      to.set(x + half, y, -12.2);
      return readable(w.camera, from, to, up.set(0, z, 0));
    },
  });
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const wall = new T.Vector3();
  let bent;
  w.updates.push(() => {
    const { x: enter, y: exit, z: there, w: held } = u.wordsTake.value;
    const map = u.wordsMap.value;
    const { x: width, y: high, z: rows } = words.box;
    // Two rows are set smaller and higher, clear of the animals' ears.
    const two = rows > 1;
    const em = Math.min(1.15, (two ? 10.4 : 12) / Math.max(1, width)),
      rest = two ? 10.9 : 10.6;
    u.hangAt.value.set(-2.6, rest, em, 0);
    wire.visible = shadow.visible = there > 0 && map.image.width > 1;
    u.titleLight.value.set(-2.6, rest, 0.5 * width * em, 0);
    if (!wire.visible) return;
    if (map !== bent) {
      bent = map;
      wire.geometry.instanceCount = shadow.geometry.instanceCount = pieces(
        map.image.data,
        map.image.width,
        map.image.height,
        width,
        high,
        ends.array,
      );
      ends.needsUpdate = true;
    }
    const come = still ? 1 : smooth(0, 1, enter),
      go = still ? 0 : smooth(0, 1, exit);
    // It never hangs quite still.
    u.hangAt.value.w = 1.9 * (1 - come) ** 1.3 - 1.9 * go + (still ? 0 : 0.012 * Math.sin(0.9 * held));
    // It hangs in the beam just over its shadow, as we see it, and a good way out from the wall.
    const eye = w.camera.position;
    wall.set(-2.6, rest, -12.2);
    const far = wall.distanceTo(eye);
    wall.project(w.camera);
    wall.y += two ? 0.215 : 0.205;
    wall
      .unproject(w.camera)
      .sub(eye)
      .setLength(0.74 * far);
    u.wireAt.value.copy(eye).add(wall);
    u.hanging.value.set(4 * ((1 - come) ** 2 + go * go), there, (two ? 0.44 : 0.52) * em, 1 + 5 * u.wordsWave.value.z);
    u.titleLight.value.w = there * smooth(0, 0.7, enter) * (1 - smooth(0.4, 1, exit));
  });
}
