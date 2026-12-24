// The title is written by one of the machine's own pens, along the near edge of
// the sheet, in a person's handwriting: the player sends the strokes (see
// transport/cast/hand.js) and the nib travels them, lifting, going back for the
// dots and crosses. Ink lies wet and dries. A title with a sign no hand has
// learned is written in type instead, in the same ink.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { batch } from './stage.js';
import { horizon } from './foresight.js';
import { inkGLSL } from './harmonograph-desk.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// The pen needs a moment to get there.
const flight = 0.13,
  lead = 0.6;
// Stroke segments there is room for.
const room = 8000;
// The near edge of the writing: the title has the sheet's near margin, just
// inside the printed frame, and the drawings draw back from it.
const near = 3.38;
// How far the drawings reach toward the near edge when nothing is written.
const reach = 2.9;

export const writingGLSL = /* glsl */ `
  ${wordsGLSL}
  uniform vec4 writeAt; // left end, middle, one em to the right, one em toward the back
  uniform float typed; // 1 when no hand could write these words
  // The paper at q with what has been printed on it.
  vec3 written_(vec3 paper,vec2 q,vec3 ink,float dark){
    vec2 p=vec2((q.x-writeAt.x)/writeAt.z,.32+(writeAt.y-q.y)/writeAt.w);
    float aa=fwidth(p.y);
    if(typed<.5||wordsTake.z<=0.||p.x<-.3||p.x>wordsBox.x+.3||abs(p.y-.32)>.5*wordsBox.y)return paper;
    Words k=words(p);
    float W=sat((wordsTake.x-${flight})/${1 - flight}),Y=sat((wordsTake.y-.1)/.72);
    float on=smoothstep(0.,.012,W*1.012-k.s)*(1.-smoothstep(0.,.012,Y*1.012-k.s));
    // The nib bleeds a little into the fibers.
    float d=k.d+.032+.014*(noise(q*34.)-.5);
    float a=sat(d/max(aa,.001)+.5)*on*wordsTake.z;
    vec3 c=ink*(.92+.16*noise(q*19.));
    return mix(paper,c,a*.97);
  }
`;

// Where the nib is at time t (in the pen's own units), and how high.
export function nib(data, t, out) {
  let a = 0,
    b = data.length / 4;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (data[4 * mid + 2] <= t) a = mid + 1;
    else b = mid;
  }
  const i = Math.max(0, a - 1),
    j = Math.min(data.length / 4 - 1, a);
  const from = data[4 * i + 2],
    k = clamp((t - from) / Math.max(1, data[4 * j + 2] - from));
  out[0] = mix(data[4 * i], data[4 * j], k) / 256;
  out[1] = mix(data[4 * i + 1], data[4 * j + 1], k) / 256;
  // Lifted between strokes.
  out[2] = data[4 * j + 3] ? Math.sin(Math.PI * k) * Math.min(1, Math.hypot(data[4 * j] - data[4 * i], data[4 * j + 1] - data[4 * i + 1]) / 512) : 0;
  return out;
}

// A broad nib held at an angle, a little thinner where the hand hurries: there
// is no pressure in the strokes, so the thick and thin are ours.
export function cut(data, seg, info) {
  const count = Math.min(room, data.length / 4);
  const x = (i) => data[4 * i] / 256,
    y = (i) => data[4 * i + 1] / 256;
  let width = 0.09;
  for (let i = 0; i < count; i++) {
    const starts = i === 0 || data[4 * i + 3] === 1,
      j = starts ? i : i - 1;
    const dx = x(i) - x(j),
      dy = y(i) - y(j);
    const long = Math.hypot(dx, dy),
      time = Math.max(1, data[4 * i + 2] - data[4 * j + 2]);
    const turn = Math.abs(Math.sin(Math.atan2(dy, dx) - 0.6));
    const goal = 0.085 + 0.075 * turn - 0.016 * clamp((long / time - 0.012) / 0.03);
    // A dot is the nib set down and left a moment.
    const last = width;
    width = starts ? 0.13 : mix(width, goal, 0.6);
    seg.set([x(j), y(j), x(i), y(i)], 4 * i);
    info.set([data[4 * j + 2], data[4 * i + 2], starts ? width : last, width], 4 * i);
  }
  return count;
}

export function writing(w, stageHand, still) {
  const u = w.uniforms;
  u.writeAt = uniform(new T.Vector4(0, 2.55, 0.4, 0.4));
  u.typed = uniform(1);
  // Where the writing lies: from, to, its far edge, and how much it is there.
  u.penRoom = uniform(new T.Vector4(0, 0, 9, 0));
  // Left end and first baseline on the sheet, one x height across and back.
  u.penAt = uniform(new T.Vector4(0, 2.5, 0.2, 0.2));
  // Time written, time taken up again, time units a second.
  u.penClock = uniform(new T.Vector3(0, 0, 500));
  // How far everything drawn has drawn back from the writing.
  u.aside = uniform(0);
  const quad = new T.PlaneGeometry(2, 2);
  const seg = new T.InstancedBufferAttribute(new Float32Array(4 * room), 4).setUsage(T.DynamicDrawUsage),
    info = new T.InstancedBufferAttribute(new Float32Array(4 * room), 4).setUsage(T.DynamicDrawUsage);
  const strokes = batch(
    w,
    quad,
    1,
    /* glsl */ `
      vec2 a=seg.xy,b=seg.zw,d=b-a;
      vec2 along=length(d)>1e-5?normalize(d):vec2(1.,0.),side=vec2(-along.y,along.x);
      float r=1.6*max(more.z,more.w)+.04;
      q=(position.x<0.?a-along*r:b+along*r)+side*position.y*r;
      ends=seg;pace=more;
      p=vec3(penAt.x+q.x*penAt.z,.004,penAt.y-q.y*penAt.w);
      if(wordsTake.z<=0.||typed>.5||penClock.x<more.x||penClock.y>more.y)p=vec3(0.,-99.,0.);
    `,
    {
      order: 1,
      code: `uniform vec4 penAt,wordsTake;uniform vec3 penClock;uniform float typed;
        attribute vec4 seg,more;varying vec2 q;varying vec4 ends,pace;`,
      fragmentCode:
        inkGLSL +
        'uniform vec4 wordsTake;uniform vec3 penClock;uniform vec2 night;varying vec2 q;varying vec4 ends,pace;',
      material: { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 },
      fragment: /* glsl */ `
        vec2 a=ends.xy,d=ends.zw-a;
        float span=max(1.,pace.y-pace.x);
        float lo=sat((penClock.y-pace.x)/span),hi=sat((penClock.x-pace.x)/span);
        float h=clamp(dot(q-a,d)/max(dot(d,d),1e-6),lo,max(lo,hi));
        vec2 off=q-a-d*h;
        // Fibers take up the ink unevenly.
        float wide=mix(pace.z,pace.w,h)*(.93+.14*noise(q*11.));
        float aa=max(1e-4,.75*length(fwidth(q)));
        float ink=sat((wide-length(off))/aa+.5),halo=sat(1.-length(off)/(2.3*wide));
        if(halo<=0.&&ink<=0.)discard;
        float age=max(0.,penClock.x-mix(pace.x,pace.y,h))/penClock.z;
        float wet=exp(-age/1.9);
        vec3 base=inks[0]*inks[0]*.6+inks[0]*.12;
        // Dry ink is matte and mottled; wet ink is nearly black and holds the lamp.
        vec3 c=mix(base*(.8+.2*noise(q*6.)),base*.45,wet);
        // No bead of light: stroke by stroke it striped the line like a rope.
        vec3 col=lamplit(c,at)+.035*wet*(1.-night.y)*vec3(.62,.68,.9);
        gl_FragColor=vec4(col,max(ink*.97,halo*(.03+.03*wet))*wordsTake.z);
      `,
    },
  );
  // One segment with no length keeps the program warm until there is a title.
  strokes.geometry.setAttribute('seg', seg);
  strokes.geometry.setAttribute('more', info);
  strokes.geometry.instanceCount = 1;

  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    low = new T.Vector3(),
    middle = new T.Vector3(0, 0, 2.55);
  let pen = null,
    lean = 0,
    was = 0,
    far = near,
    total = 0,
    takes = 1;
  // The rows of the strokes, in x heights about the first baseline.
  const under = () => 4 * (pen.rows - 1) + 1.4;
  const words = inscribe(w, 'harmonograph', {
    rows: 2,
    longest: 22,
    strokes: true,
    seen() {
      const f = w.foresight;
      // The knot and the great rose take the whole sheet.
      if (stageHand.veil > 0.05 || (f.until < horizon && f.force > 0.3)) return 0;
      let x, z, wide, deep, tall;
      if (words.pen) {
        const at = u.penAt.value;
        ((x = at.x), (z = at.y), (wide = words.pen.width * at.z), (deep = under() * at.w), (tall = 2 * at.w));
      } else {
        const at = u.writeAt.value;
        ((x = at.x), (z = at.y), (wide = words.box.x * at.z), (deep = 0.5 * (words.box.y - 0.45) * at.w), (tall = at.w));
      }
      from.set(x, 0, z);
      to.set(x + wide, 0, z);
      up.set(0, 0, -tall);
      // The controls must not cover the last row. The camera leans in a little more.
      low.set(x, 0, z + deep).project(w.camera);
      return readable(w.camera, from, to, up) * (low.y > -0.7 ? 1 : 0);
    },
  });
  w.updates.push(() => {
    // The view turns to the margin while words wait for it or lie in it.
    const step = clamp((w.time ?? 0) - was);
    was = w.time ?? 0;
    lean += ((words.live || words.due ? 1 : 0) - lean) * (1 - Math.exp(-2 * step));
    if (words.pen !== pen) {
      pen = words.pen;
      u.typed.value = pen ? 0 : 1;
      if (pen) {
        strokes.geometry.instanceCount = cut(pen.data, seg.array, info.array);
        seg.needsUpdate = info.needsUpdate = true;
        total = pen.data[pen.data.length - 2];
        // A hand takes a quarter of a minute for a long title; the pen here
        // hurries, but keeps its hesitations in proportion.
        // Never so fast that it is over before one looks: five seconds at least.
        takes = clamp((total / 500) * 0.55, 5.2, 8);
      }
    }
    const { position } = w.camera;
    // Seen from low down, the letters are drawn longer, like a sign on a road.
    const height = position.y / Math.max(1, Math.hypot(position.y, position.z - 2.5));
    const long = 1 / clamp(height - 0.02, pen?.rows > 1 ? 0.55 : 0.44, 0.9);
    // In the middle of the sheet: the view pans to either side.
    if (pen) {
      const xh = Math.min(pen.rows > 1 ? 0.31 : 0.38, 8 / Math.max(1, pen.width));
      const z = near - under() * xh * long;
      u.penAt.value.set(-0.5 * pen.width * xh, z, xh, xh * long);
      middle.z = z;
      const { y: exit, z: there } = u.wordsTake.value,
        age = u.wordsWave.value.w;
      far = z - 2 * xh * long;
      u.penRoom.value.set(u.penAt.value.x, -u.penAt.value.x, far, there);
      u.penClock.value.set(
        still ? total + 1 : total * clamp((age - lead) / takes) * 1.001,
        total * clamp((exit - 0.1) / 0.72) * 1.02,
        total / takes,
      );
    } else {
      const em = Math.min(0.46, 6.8 / Math.max(1, words.box.x)),
        deep = em * long,
        z = near - 0.5 * (words.box.y - 0.05) * deep;
      far = z - deep;
      u.writeAt.value.set(-0.5 * words.box.x * em, z, em, deep);
      u.penRoom.value.set(u.writeAt.value.x, -u.writeAt.value.x, z - deep, u.wordsTake.value.z);
      middle.z = z;
    }
    u.aside.value = lean * clamp(reach - far, 0.35, 1.6);
  });
  const point = [0, 0, 0];
  return {
    // How much the view belongs to the writing.
    get here() {
      return lean;
    },
    middle,
    // One of the three pens goes over to do the writing.
    pen(tips) {
      const { x: enter, y: exit, z: there } = u.wordsTake.value;
      if (there <= 0 || still) return;
      const age = u.wordsWave.value.w,
        leaving = exit > 0;
      const k = leaving
        ? smooth(0, 0.1, exit) * (1 - smooth(0.83, 1, exit))
        : smooth(0, lead, age) * (1 - smooth(lead + takes, lead + takes + 0.9, age));
      if (k <= 0 || !pen) return;
      nib(pen.data, leaving ? u.penClock.value.y : u.penClock.value.x, point);
      const at = u.penAt.value,
        tip = tips[2];
      tip.set(
        tip.x + (at.x + point[0] * at.z - tip.x) * k,
        tip.y + (0.015 + 0.16 * point[2] - tip.y) * k + 0.8 * k * (1 - k),
        tip.z + (at.y - point[1] * at.w - tip.z) * k,
      );
    },
  };
}
