// The song title is poured on the flagstones out of the dead god's own dust. It
// runs down from the foot of the figure and lies where a pen goes (the writing
// network of transport/cast/hand.js), heaped as a line of poured flour heaps: a
// network learned that from lines poured by hand (reliquary-pour.js). The grains
// are lit by the church's own candles, moon and haze, and cast their shadows on
// the floor. When the title goes they rise back into the figure.
import * as T from 'three';
import { inscribe } from '../words.js';
import { APART, snug } from '../snug-words.js';
import { noCull, shader, uniform } from '../../world.js';
import { random } from '../../random.js';
import { stageGLSL } from '../stage.js';
import { lightGLSL, spaceGLSL } from './reliquary-church.js';
import { BINS, REACH, STEP, pourer, unpackPour } from './reliquary-pour.js';
import { FLOOR, METER } from './reliquary-hall.js';

const MOST = 80000,
  HIGH = 0.043, // an x height, of the height of the picture
  SHORT = 0.056, // the same for a very short name
  LEAST = 0.0292, // below that the heap is crumbs, and the title goes beside the icon
  WIDE = 0.39, // of the picture's width, and TALL of its height, the whole title
  TALL = 0.168,
  CLEAR = 2.9, // of the nave's floor to each side, inside the candles at the piers (meters)
  MIDDLE = -0.32, // of the writing on the screen, above the controls
  LINE = 0.19, // width of the poured line, in x heights
  EACH = 75; // grains to a full step of it

// Two rows stand each in the middle, the second close under the first, with the
// middle of the writing at nought. Returns what it covers.
function setRows(strokes, rows) {
  const rowOf = (s) => (rows > 1 && s.reduce((a, p) => a + p[1], 0) / s.length < -1.8 ? 1 : 0);
  const sets = [0, 1].map((row) => strokes.filter((s) => rowOf(s) === row));
  const found = sets
    .filter((set) => set.length)
    .map((set) => {
      const points = set.flat(),
        xs = points.map((p) => p[0]),
        ys = points.map((p) => p[1]).sort((a, b) => a - b);
      // Where the small letters stand, whatever hangs below them.
      return {
        set,
        from: Math.min(...xs),
        to: Math.max(...xs),
        middle: ys[ys.length >> 1],
        low: ys[0],
        high: ys.at(-1),
      };
    });
  let wide = 0,
    top = -Infinity,
    bottom = Infinity;
  found.forEach(({ set, from, to, middle, low, high }, i) => {
    const lift = (found.length > 1 ? (APART / 2) * (1 - 2 * i) : 0) - middle;
    for (const s of set)
      for (const p of s) {
        p[0] -= (from + to) / 2;
        p[1] += lift;
      }
    wide = Math.max(wide, to - from);
    top = Math.max(top, high + lift + 0.15);
    bottom = Math.min(bottom, low + lift - 0.15);
  });
  return { wide, top, bottom };
}

// The strokes of the pen, step by step, filled with grains as the network says.
function pile(pen, net, at, more) {
  const { data } = pen;
  const next = random((data.length * 2654435761) >>> 0);
  const pour = pourer(net, next);
  const strokes = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] || !strokes.length) strokes.push([]);
    strokes.at(-1).push([data[i] / 256, data[i + 1] / 256, data[i + 2]]);
  }
  const { wide, top, bottom } = setRows(strokes, pen.rows);
  const total = Math.max(1, data[data.length - 2]),
    step = STEP * LINE;
  let n = 0;
  for (const s of strokes) {
    const lengths = [0];
    for (let i = 1; i < s.length; i++)
      lengths.push(lengths[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
    const long = lengths.at(-1),
      count = Math.max(3, Math.round(long / step) + 1),
      // A dot is one pinch of dust, let fall close over its letter.
      dot = long < 0.45;
    const made = pour(count);
    let j = 0;
    for (let k = 0; k < count; k++) {
      const d = (long * k) / (count - 1);
      while (j < s.length - 2 && lengths[j + 1] < d) j++;
      const a = s[j],
        b = s[j + 1] ?? a,
        f = Math.min(1, Math.max(0, (d - lengths[j]) / (lengths[j + 1] - lengths[j] || 1)));
      const p = s[Math.max(0, j - 1)],
        q = s[Math.min(s.length - 1, j + 2)];
      let dx = q[0] - p[0],
        dy = q[1] - p[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      if (!dx && !dy) dx = 1;
      const cx = a[0] + (b[0] - a[0]) * f,
        cy = a[1] + (b[1] - a[1]) * f - (dot ? 0.2 : 0),
        when = (a[2] + (b[2] - a[2]) * f) / total;
      const step_ = made[k],
        // The network says how the heap swells, thins and spills; a hand that
        // means to write leaves no gap along its middle.
        density = step_.subarray(0, BINS).map((v, b) => {
          const across = ((b / (BINS - 1)) * 2 - 1) * REACH;
          return Math.max(0.95 * Math.exp(-((across / 0.55) ** 2)), Math.min(1.3, v - 0.14));
        });
      let all = 0;
      const sum = density.map((v) => (all += v));
      const stray = Math.max(-0.5, Math.min(0.5, step_[BINS]));
      const grains = Math.round((EACH * all * (dot ? 1.8 : 1)) / 5);
      for (let g = 0; g < grains && n < MOST; g++, n++) {
        const u = next() * all;
        // Here and there it spilled: a few grains lie well away from the line.
        const loose = next() < 0.012 ? 1 : 0;
        let bin = 0;
        while (bin < BINS - 1 && sum[bin] < u) bin++;
        const across = ((bin + next() - 0.5) / (BINS - 1)) * 2 * REACH - REACH,
          wobble = 0.75 + 0.5 * Math.sin(k * 0.9 + s.length) * Math.sin(k * 0.37),
          off = (across * 0.38 * wobble + 0.4 * stray) * LINE + loose * (next() - next()) * 0.45,
          along = (next() - 0.5) * step * (loose ? 6 : 1.6);
        // A heap: grains lie anywhere from the ground up to as high as the flour is thick there.
        const thick = density[bin],
          up = loose ? 0 : next() * thick * thick * LINE * 0.12;
        const slope = (density[Math.max(0, bin - 1)] - density[Math.min(BINS - 1, bin + 1)]) * 0.7;
        at.set([cx - dy * off + dx * along, cy + dx * off + dy * along, when, up], 4 * n);
        more.set([-dy * slope, dx * slope, loose ? 0.3 * next() : next(), thick], 4 * n);
      }
    }
  }
  return { n, wide, rows: pen.rows, top, bottom };
}

const head = /* glsl */ `
${stageGLSL}
${spaceGLSL}
attribute vec4 grain,more;
uniform vec4 wordsTake;
uniform vec3 penAt,penRight,penUp,source;
uniform float sizeAt;
// Where this grain is, 0..1 down on its way, and how much of it there is.
vec3 lie(out float there,out float down){
  float r=more.z,r2=fract(r*91.7),r3=fract(r*417.3);
  float high=length(penRight);
  vec3 home=penAt+penRight*grain.x+penUp*grain.y;
  home.y=.008+grain.w*high;
  float come=clamp((wordsTake.x*1.3-grain.z*1.-.06*r2)/.24,0.,1.);
  float go=clamp(wordsTake.y*1.5-grain.z*.35-.15*r2,0.,1.);
  // Taken up again it thins out: ever fewer grains are left in the air.
  there=step(.001,come)*wordsTake.z*step(go,.12+.8*r2*r2);
  down=come*(1.-go);
  // A thin thread from the foot of the figure, spreading as it falls.
  float t=come<1.?come:1.-go*go;
  vec3 from=source+vec3(r2-.5,(r3-.5)*.5,r-.5)*.16;
  vec3 p=mix(from,home,vec3(1.-(1.-t)*(1.-t),t*t,1.-(1.-t)*(1.-t)));
  float loose=t*(1.-t);
  p+=loose*vec3(sin(9.*r2+7.*t),.6*sin(13.*r3),cos(9.*r2+7.*t))*(.14+.9*go);
  return p;
}
`;
const vertex = /* glsl */ `
${head}
${lightGLSL}
uniform vec3 stoneTint,lampTint,veinTint;
varying vec3 lit_;
void main(){
  float there,down,r=more.z,r2=fract(r*91.7),r3=fract(r*417.3);
  vec3 p=lie(there,down);
  vec3 jitter=normalize(vec3(r2-.5,fract(r*37.1)-.2,r3-.5)+1e-3);
  vec3 side=normalize(penRight)*more.x+normalize(penUp)*more.y;
  vec3 n=normalize(vec3(0.,1.,0.)+.35*side+.35*jitter);
  vec3 stone=stoneTint/max(.01,max(stoneTint.r,max(stoneTint.g,stoneTint.b)));
  vec3 lamp=lampTint/max(.01,max(lampTint.r,max(lampTint.g,lampTint.b)));
  // Pale dust: it is the lightest thing on the floor.
  vec3 base=mix(stone,vec3(1.),.6)*(.86+.26*r3);
  float far=length(p-cameraPosition);
  // One light for the whole spill, that of its middle, so that no end of the
  // name is dimmer than the other.
  vec3 mid=mix(p,penAt,.8);
  vec3 c=lit(mid,n,normalize(cameraPosition-mid),base,24.,1.)*.35;
  c+=base*(lamp*.2*sat(dot(n,normalize(vec3(-.6,.7,.35))))+vec3(.56,.51,.45));
  if(r2>.994)c+=lamp*.3*(.6+.4*sin(clock*(1.+2.*r)+40.*r3));
  // In the air it is fine dust with the dark between, on the floor a heap.
  float rest=smoothstep(.86,1.,down);
  lit_=haze(c,far,p.y)*mix(.42,1.,rest);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  gl_PointSize=clamp(sizeAt*length(penRight)*(.058+.04*r*r*r)*(more.w>.3?1.:.7)*mix(.3,1.,rest)/max(.1,gl_Position.w),mix(1.,more.w>.3?2.:1.2,rest),14.);
  // Most of what falls is too fine to be seen.
  if(rest<.5&&r3>.4)there=0.;
  if(there<=0.)gl_Position=vec4(9.,9.,9.,1.);
}
`;
const fragment = /* glsl */ `
varying vec3 lit_;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  // Each grain lies on its flat side.
  q.y*=1.5;
  if(dot(q,q)>1.)discard;
  gl_FragColor=vec4(lit_*(.94+.14*dot(q,vec2(-.55,-.75))),1.);
}
`;
// What the heap keeps from the floor: its shadow, away from the moon.
const shade = /* glsl */ `
${head}
varying float deep;
void main(){
  float there,down;
  vec3 p=lie(there,down);
  float high=length(penRight);
  p.y=.006;
  // Every third grain is enough to darken the floor.
  if(gl_VertexID%3!=0)there=0.;
  deep=.4*down*down*wordsTake.z;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  gl_PointSize=clamp(sizeAt*high*.12/max(.1,gl_Position.w),1.5,26.);
  if(there<=0.)gl_Position=vec4(9.,9.,9.,1.);
}
`;
const shadow = /* glsl */ `
varying float deep;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  gl_FragColor=vec4(0.,0.,0.,deep*(1.-r));
}
`;

// hall: the church. ready(): the figure stands, with room below it. tall():
// its height, in the figure's own space.
export function inscription(w, { hall, tints, ready, tall, bytes }) {
  const net = unpackPour(bytes);
  const own = {
    penAt: uniform(new T.Vector3(0, 0, -8)),
    penRight: uniform(new T.Vector3(0.1, 0, 0)),
    penUp: uniform(new T.Vector3(0, 0, -0.3)),
    source: uniform(new T.Vector3(0, 2, -13)),
    sizeAt: uniform(1),
  };
  let clear = 0,
    pen = null,
    made = null;
  const words = inscribe(w, 'reliquary', { rows: 2, longest: 14, strokes: true, seen: () => clear });
  const at = new Float32Array(4 * MOST),
    more = new Float32Array(4 * MOST);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * MOST), 3));
  geometry.setAttribute('grain', new T.BufferAttribute(at, 4));
  geometry.setAttribute('more', new T.BufferAttribute(more, 4));
  geometry.setDrawRange(0, 1);
  const uniforms = { ...hall.u, ...tints, wordsTake: w.uniforms.wordsTake, ...own };
  const points = [
    noCull(geometry, shader(uniforms, shade, shadow, { transparent: true, depthWrite: false }), 3.1),
    noCull(geometry, shader(uniforms, vertex, fragment), 3.2),
  ].map((mesh) => {
    const p = new T.Points(mesh.geometry, mesh.material);
    p.frustumCulled = false;
    p.renderOrder = mesh.renderOrder;
    hall.scene.add(p);
    return p;
  });
  const ray = new T.Vector3(),
    q = new T.Vector3(),
    right = new T.Vector3(),
    ahead = new T.Vector3();
  let lay = null;
  w.updates.push(() => {
    const take = w.uniforms.wordsTake.value,
      camera = hall.camera;
    if (words.pen !== pen) {
      pen = words.pen;
      made = null;
      lay = null;
      if (pen) {
        made = pile(snug(pen), net, at, more);
        geometry.attributes.grain.needsUpdate = geometry.attributes.more.needsUpdate = true;
        geometry.setDrawRange(0, made.n);
      }
    }
    // Too wide or too tall for any distance from the floor. Of two rows the far
    // one is too small to be read.
    const { wide: long, top: up, bottom: down } = made ?? {};
    if (made && (made.rows > 1 || Math.min((WIDE * w.camera.aspect) / (long + 0.3), TALL / (up - down - 0.3)) < LEAST))
      words.refuse();
    // While it is written the church holds still, and is drawn sharp.
    hall.sharp = take.z > 0;
    hall.hush = take.z > 0 || words.due;
    for (const p of points) p.visible = w.time < 0.5 || (!!made && take.z > 0);
    clear = 0;
    if (!made) return;
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    // The church's camera borrows the scene's lens (reliquary-hall.js): only the
    // matrix tells what it sees.
    const lens = camera.projectionMatrix.elements,
      half = 1 / lens[5],
      aspect = lens[5] / lens[0];
    // The foot of the figure, in the church's own measure.
    own.source.value.set(0, (-0.42 * tall() - FLOOR) / METER, -13);
    // Laid out while the camera still settles, then left lying.
    if (!lay || take.z <= 0 || take.x < 0.4) {
      // Where the middle of the writing is on the screen, on the floor.
      ray.set(0, MIDDLE, 0.5).unproject(camera).sub(camera.position).normalize();
      if (ray.y > -0.02) return;
      const far = -camera.position.y / ray.y;
      camera.getWorldDirection(ahead);
      const deep = far * ray.dot(ahead),
        high = 2 * deep * half;
      const x = Math.min(
        (made.wide < 6 ? SHORT : HIGH) * high,
        (WIDE * high * aspect) / (made.wide + 0.3),
        (TALL * high) / (made.top - made.bottom - 0.3),
        (2 * CLEAR) / (made.wide + 0.6),
      );
      lay ??= {};
      lay.big = x >= LEAST * high;
      // Lying flat it is seen aslant: written long, so that it stands well to the eye.
      const long = Math.min(4.4, 1.04 / -ray.y);
      right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
      ahead.setY(0).normalize();
      own.penAt.value.copy(camera.position).addScaledVector(ray, far);
      // In the middle of the picture, or as near to it as the candles allow.
      const room = Math.max(0, CLEAR - 0.5 * (made.wide + 0.6) * x);
      own.penAt.value.x = Math.max(-room, Math.min(room, own.penAt.value.x));
      own.penRight.value.copy(right).multiplyScalar(x);
      own.penUp.value.copy(ahead).multiplyScalar(x * long);
    }
    own.sizeAt.value = hall.rt.height * camera.projectionMatrix.elements[5] * 0.5 * 2;
    // Is all of it in the picture, above the controls and below the figure?
    const wide = 0.5 * made.wide + 0.3,
      { top, bottom } = made;
    let inside = 1,
      crown = -1;
    for (const [a, b] of [
      [-wide, top],
      [wide, top],
      [-wide, bottom],
      [wide, bottom],
    ]) {
      q.copy(own.penAt.value)
        .addScaledVector(own.penRight.value, a)
        .addScaledVector(own.penUp.value, b)
        .project(camera);
      // The icon and the buttons stand higher than the line, at the sides.
      inside *= +(
        Math.abs(q.x) < 0.96 &&
        q.y > (Math.abs(q.x) > 0.78 ? -0.64 : -0.72) - (take.z > 0 ? 0.06 : 0) &&
        q.z < 1
      );
      crown = Math.max(crown, q.y);
    }
    q.set(0, -0.5 * tall(), 0).project(w.camera);
    // Once poured it is given some rope, for the camera breathes.
    const under = +(crown < q.y + (take.z > 0 ? 0.16 : 0));
    clear = (ready() && hall.open < 0.12 ? 1 : 0) * inside * under * +lay.big;
  });
  words.dispose = () => {
    geometry.dispose();
    for (const p of points) p.material.dispose();
  };
  return words;
}
