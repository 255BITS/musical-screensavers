// The title is written by one of the machine's own pens, along the near edge of
// the sheet, in a person's handwriting: the player sends the strokes (see
// transport/cast/hand.js) and the nib travels them, lifting, going back for the
// dots and crosses. Ink lies wet and dries. A title with a sign no hand has
// learned, or too long to stand small, is written in the strip instead.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { batch } from './stage.js';
import { horizon } from './foresight.js';
import { inkGLSL } from './harmonograph-desk.js';
import { size, tighten } from './pen-fit.js';
import { inscribe, readable } from './words.js';

// The pen needs a moment to get there.
const lead = 0.3;
// Stroke segments there is room for.
const room = 8000;
// The near edge of the writing: the title has the sheet's near margin, just
// inside the printed frame, and the drawings draw back from it.
const near = 3.38;
// How far the drawings reach toward the near edge when nothing is written.
const reach = 2.9;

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
    const goal = 0.068 + 0.05 * turn - 0.01 * clamp((long / time - 0.012) / 0.03);
    // A dot is the nib set down and left a moment.
    const last = width;
    width = starts ? 0.1 : mix(width, goal, 0.6);
    seg.set([x(j), y(j), x(i), y(i)], 4 * i);
    info.set([data[4 * j + 2], data[4 * i + 2], starts ? width : last, width], 4 * i);
  }
  return count;
}

export function writing(w, stageHand, still) {
  const u = w.uniforms;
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
      if(wordsTake.z<=0.||penClock.x<more.x||penClock.y>more.y)p=vec3(0.,-99.,0.);
    `,
    {
      order: 1,
      code: `uniform vec4 penAt,wordsTake;uniform vec3 penClock;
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
    middle = new T.Vector3(0, 0, 2.55);
  let sent = null,
    ink = null,
    px = null,
    lean = 0,
    was = 0,
    far = near,
    total = 0,
    takes = 1;
  // Pixels of 1080 lines for one world unit across and toward the back at depth z.
  const pixels = (z) => {
    from.set(0, 0, z).project(w.camera);
    to.set(0.5, 0, z).project(w.camera);
    up.set(0, 0, z - 0.5).project(w.camera);
    return [(to.x - from.x) * 1080 * w.camera.aspect, (up.y - from.y) * 1080];
  };
  // Lays the writing so that on the screen it is as large as size() says.
  function lay() {
    if (words.pen !== sent) {
      sent = words.pen;
      ink = sent && tighten(sent);
      px = ink && size(ink);
      if (ink && !px) words.refuse();
      if (px) {
        strokes.geometry.instanceCount = cut(ink.data, seg.array, info.array);
        seg.needsUpdate = info.needsUpdate = true;
        total = ink.data[ink.data.length - 2];
        // The pen hurries, but keeps its hesitations in proportion, and is
        // never so fast that it is over before one looks.
        takes = clamp((total / 500) * 0.22, 1.8, 3.8);
      }
    }
    if (!px) return false;
    let z = near - 0.4,
      xw = 0.2,
      xh = 0.3;
    for (let i = 0; i < 3; i++) {
      const [across, back] = pixels(z);
      if (!(across > 1 && back > 1)) return false;
      xw = px.across / across;
      xh = px.up / back;
      z = near - (0.3 - ink.low) * xh;
    }
    u.penAt.value.set((-0.5 * (ink.left + ink.right)) * xw, z, xw, xh);
    return true;
  }
  const words = inscribe(w, 'harmonograph', {
    rows: 2,
    longest: 28,
    strokes: true,
    seen() {
      const f = w.foresight;
      // The knot and the great rose take the whole sheet.
      if (stageHand.veil > 0.05 || (f.until < horizon && f.force > 0.3)) return 0;
      // Not while a drawing is up and about on the sheet.
      if (u.wordsTake.value.z <= 0 && stageHand.about() > 0) return 0;
      if (!lay()) return 0;
      const at = u.penAt.value;
      from.set(at.x + ink.left * at.z, 0, at.y);
      to.set(at.x + ink.right * at.z, 0, at.y);
      up.set(0, 0, -2 * at.w);
      const fit = readable(w.camera, from, to, up);
      // The controls have the lowest fifth.
      return from.set(at.x, 0, at.y - ink.low * at.w).project(w.camera).y > -0.6 ? fit : 0;
    },
  });
  words.soon = () => (stageHand.about() > 0 ? stageHand.about() : Infinity);
  w.updates.push(() => {
    // A drawing which is finished waits to get up until the words are gone.
    stageHand.wait = u.wordsTake.value.z > 0;
    // The view turns to the margin while words wait for it or lie in it.
    const step = clamp((w.time ?? 0) - was);
    was = w.time ?? 0;
    lean += ((words.live || words.due ? 1 : 0) - lean) * (1 - Math.exp(-2 * step));
    const { y: exit, z: there } = u.wordsTake.value,
      age = u.wordsWave.value.w;
    // Laid before it is written, then left where it is.
    if (there <= 0 || words.pen !== sent) lay();
    if (px) {
      const at = u.penAt.value;
      middle.z = at.y;
      far = at.y - ink.top * at.w;
      u.penRoom.value.set(at.x + ink.left * at.z, at.x + ink.right * at.z, far, there);
      u.penClock.value.set(
        still ? total + 1 : total * clamp((age - lead) / takes) * 1.001,
        total * clamp((exit - 0.1) / 0.72) * 1.02,
        total / takes,
      );
    } else u.penRoom.value.w = 0;
    u.aside.value = lean * clamp(reach - far, 0.35, 1.6);
  });
  const point = [0, 0, 0];
  let away = 0;
  return {
    // How far the third pen has gone over to write.
    get away() {
      return away;
    },
    // How much the view belongs to the writing.
    get here() {
      return lean;
    },
    middle,
    // One of the three pens goes over to do the writing.
    pen(tips) {
      const { y: exit, z: there } = u.wordsTake.value;
      away = 0;
      if (there <= 0 || still) return;
      const age = u.wordsWave.value.w,
        leaving = exit > 0;
      // Written, the nib is off the paper at once and away up to the right.
      const gone = smooth(lead + takes, lead + takes + 0.5, age);
      const k = leaving ? smooth(0, 0.1, exit) * (1 - smooth(0.83, 1, exit)) : smooth(0, lead, age) * (1 - gone);
      // The other two, and the arm which follows all three, keep behind the words.
      const clear = smooth(0, 0.5, age) * (1 - smooth(0.6, 1, exit)) * there;
      for (const tip of [tips[0], tips[1]]) tip.z = mix(tip.z, Math.min(tip.z, far - 1.3), clear);
      if (k <= 0 || !px) return;
      away = k;
      // Held as a right hand holds it: the barrel lies down to the right, over
      // paper not yet written on.
      const held = stageHand.pens.lean[2];
      held.set(mix(held.x, 0.8, k), mix(held.y, -0.3, k), mix(held.z, 0.85, k));
      nib(ink.data, leaving ? u.penClock.value.y : u.penClock.value.x, point);
      const at = u.penAt.value,
        tip = tips[2];
      tip.set(
        tip.x + (at.x + point[0] * at.z - tip.x) * k,
        tip.y + (0.015 + 0.16 * point[2] - tip.y) * k + (leaving ? 0.8 : 2.4) * k * (1 - k),
        tip.z + (at.y - point[1] * at.w - tip.z) * k,
      );
    },
  };
}
