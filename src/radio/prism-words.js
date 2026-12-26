// The song title is written by the red string itself. It leaves its line beside
// the bird which sits on it, writes the words in one hand (the pen network's
// strokes, transport/cast/hand.js) and comes back to its line. It is the same
// string: same color, width and glow, and it swings on its bird's notes. Where
// the hand lifts, the string runs on faintly.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp } from '../random.js';
import { additive, batch } from './stage.js';
import { size, tighten } from './pen-fit.js';
import { inscribe, readable } from './words.js';
import { exit, lane, split, wire } from './prism-play.js';

// The string which writes: the top one, which has only the dark above it.
export const writer = 0;
// Where the ray shader draws this string (a little over lane() near the glass).
const course = (x) => lane(writer, x) + 0.135 * (1 - clamp((x - exit[0]) / (wire - exit[0])));
// Segments there is room for, and how long one may be.
const room = 6000,
  fine = 0.035;
// How far the view lifts to read.
export const lift = 0.62;

// The whole way of the string from x0 to x1 on its line, through the writing and
// back: points [x, y, faint].
export function thread(pen, x0, x1, left, base, xh, xw) {
  const d = pen.data;
  const out = [[x0, course(x0), 0]];
  // A smooth way to a far point, leaving along u and arriving along v.
  const sweep = (to, u, v, faint) => {
    const [ax, ay] = out.at(-1),
      [bx, by] = to,
      long = Math.hypot(bx - ax, by - ay),
      h = Math.min(0.7, 0.45 * long),
      n = Math.max(1, Math.ceil((long * 1.2) / fine));
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        s = 1 - t,
        a = s * s * s,
        b = 3 * s * s * t,
        c = 3 * s * t * t,
        e = t * t * t;
      out.push([
        a * ax + b * (ax + h * u[0]) + c * (bx - h * v[0]) + e * bx,
        a * ay + b * (ay + h * u[1]) + c * (by - h * v[1]) + e * by,
        faint,
      ]);
    }
  };
  const at = (i) => [left + (d[4 * i] / 256) * xw, base + (d[4 * i + 1] / 256) * xh];
  // It comes up to the baseline and stops short of the first letter: run into
  // it, the lead made the top of a 7 out of the arm of a Y.
  sweep([at(0)[0] - 0.45 * xh, base], [1, 0], [1, 0], 0);
  sweep(at(0), [1, 0], [1, 0], 1);
  for (let i = 1; i < d.length / 4; i++) {
    const to = at(i),
      [x, y] = out.at(-1),
      long = Math.hypot(to[0] - x, to[1] - y);
    // A lift of a hair is a join; a longer one is the string passing by.
    const faint = d[4 * i + 3] && long > 0.42 * xh ? 1 : 0;
    const n = Math.max(1, Math.ceil(long / fine));
    if (faint && long > 2.5 * xh) sweep(to, [0, -1], [0, 1], 1);
    else for (let j = 1; j <= n; j++) out.push([x + ((to[0] - x) * j) / n, y + ((to[1] - y) * j) / n, faint]);
  }
  // After its last dot it goes back, faintly, to where the last word ended, and
  // leaves from there.
  const rows = pen.rows - 1;
  let end = 0;
  for (let i = 1; i < d.length / 4; i++) {
    const y = d[4 * i + 1] / 256 + pen.apart * rows;
    if (y > -0.5 && y < 1.2 && d[4 * i] > d[4 * end]) end = i;
  }
  const [px, py] = out.at(-1),
    to = at(end);
  if (Math.hypot(to[0] - px, to[1] - py) > 0.3 * xh) sweep(to, [0, -1], [1, 0], 1);
  sweep([x1, course(x1)], [1, 0], [1, 0], 0);
  return out;
}

export function staved(w, play, tense) {
  const u = w.uniforms;
  // The stretch of the line which has left it: from, to, how much of it.
  u.stave = uniform(new T.Vector3(0, 0, 0));
  const quad = new T.PlaneGeometry(2, 2);
  const make = () =>
    new T.InstancedBufferAttribute(new Float32Array(4 * room), 4).setUsage(T.DynamicDrawUsage);
  const seg = make(),
    home = make(),
    more = make();
  const string = batch(
    w,
    quad,
    1,
    /* glsl */ `
      // The writing runs out along the string, and on leaving runs home after it.
      float front=wordsTake.x*1.12,back=wordsTake.y*1.12;
      vec2 m=vec2(smoothstep(more.x-.06,more.x+.02,front)*(1.-smoothstep(more.x-.06,more.x+.02,back)),
        smoothstep(more.y-.06,more.y+.02,front)*(1.-smoothstep(more.y-.06,more.y+.02,back)));
      vec2 a=mix(rest.xy,seg.xy,m.x),b=mix(rest.zw,seg.zw,m.y);
      // The note that struck it still runs in it, pinned where it leaves its line.
      float age=struck[${writer}],ring=light.w*(.045*exp(-3.2*age)*sin(38.*age)+.01*sin(1.3*clock));
      a.y+=ring*sin(3.14159*more.x)*(.7+.3*sin(a.x*3.1));
      b.y+=ring*sin(3.14159*more.y)*(.7+.3*sin(b.x*3.1));
      vec2 d=b-a,along=length(d)>1e-5?normalize(d):vec2(1.,0.),side=vec2(-along.y,along.x);
      float wide=.055;
      vec2 c=(position.x<0.?a-along*wide*.6:b+along*wide*.6)+side*position.y*wide;
      across=c-a;ends=vec4(d,wide,0.);
      p=vec3(c,-.12);
      // Faint only once it has left the line.
      float dim=mix(1.,.007,more.z*smoothstep(0.,.3,max(m.x,m.y)));
      float bead=exp(-sq((more.x-front+.03)*28.))*(1.-step(1.,wordsTake.x));
      paint=seventh(${writer})*(.6+1.5*spectrum[voice(${writer})]*spectrum[voice(${writer})])*light.y
        *(1.+1.8*bead+.5*min(m.x,m.y));
      alpha=dim*wordsTake.z;
      if(wordsTake.z<=0.||more.w<.5)p=vec3(0.,0.,99.);
    `,
    {
      order: 4,
      code: `uniform vec4 wordsTake,light;uniform float struck[7];
        attribute vec4 seg,rest,more;varying vec2 across;varying vec4 ends;
        vec3 seventh(int k){return vec3(1.,.07,.05);}
        int voice(int k){return k*17/10;}`,
      fragmentCode: 'varying vec2 across;varying vec4 ends;',
      // The brightest wins, so that the joins of the segments do not bead.
      material: {
        ...additive,
        blending: T.CustomBlending,
        blendEquation: T.MaxEquation,
        blendSrc: T.OneFactor,
        blendDst: T.OneFactor,
      },
      fragment: /* glsl */ `
        vec2 d=ends.xy;
        float h=clamp(dot(across,d)/max(dot(d,d),1e-8),0.,1.);
        float x=length(across-d*h)/ends.z;
        if(x>=1.)discard;
        // The same section as the rays, and a little more heart to read by.
        float ink=(bell(x*7.)*1.45+.2*bell(x*2.6))*smoothstep(1.,.8,x);
        vec3 c=paint+bell(x*9.)*.12*dot(paint,vec3(.5));
        gl_FragColor=vec4(c*ink*alpha,1.);
      `,
    },
  );
  // One segment with no length keeps the program warm until there is a title.
  for (const [name, value] of [
    ['seg', seg],
    ['rest', home],
    ['more', more],
  ])
    string.geometry.setAttribute(name, value);
  string.geometry.instanceCount = 1;

  function weave(pen, spot) {
    const way = thread(pen, spot.x0, spot.x1, spot.left, spot.base, spot.xh, spot.xw);
    const run = [0];
    for (let i = 1; i < way.length; i++)
      // The writing hurries over the faint parts.
      run.push(
        run[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]) * (way[i][2] ? 0.3 : 1),
      );
    const total = run.at(-1),
      count = Math.min(room, way.length - 1),
      flat = (i) => {
        const x = spot.x0 + (spot.x1 - spot.x0) * (run[i] / total);
        return [x, course(x)];
      };
    for (let i = 0; i < count; i++) {
      const a = way[i],
        b = way[i + 1];
      seg.array.set([a[0], a[1], b[0], b[1]], 4 * i);
      home.array.set([...flat(i), ...flat(i + 1)], 4 * i);
      more.array.set([run[i] / total, run[i + 1] / total, b[2], 1], 4 * i);
    }
    string.geometry.instanceCount = count;
    seg.needsUpdate = home.needsUpdate = more.needsUpdate = true;
  }

  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    eye = new T.PerspectiveCamera();
  let spot = null,
    sent = null,
    ink = null;

  const words = inscribe(w, 'prism', {
    rows: 2,
    longest: 28,
    strokes: true,
    seen: () => clear(),
  });
  // Only while they sit on their rays is there a string to spare.
  const sitting = () =>
    !play.many && play.age > split + 5.4 && play.age < (play.lift < 1e5 ? play.lift : 1e6) && tense() < 0.01;
  // Until they sit again, in this round or the next.
  words.soon = () => {
    if (play.many) return Infinity;
    if (play.age < split + 5.4) return split + 5.5 - play.age;
    return play.age > play.lift ? play.end - play.age + split + 6.1 : Infinity;
  };

  // The writing drawn together, and its size; none for a title too long or tall.
  function set() {
    if (words.pen !== sent) {
      sent = words.pen;
      ink = sent && tighten(sent);
      if (ink && !size(ink)) words.refuse();
    }
    return ink && size(ink);
  }
  // Where on the line the writing goes: the wider side of the bird of this string.
  function plan() {
    const px = set();
    if (!px) return null;
    const bird = play.perch(writer)[0];
    // What the lifted view will hold of the line.
    eye.copy(w.camera);
    eye.position.y += lift;
    eye.updateMatrixWorld();
    const far = eye.position.z + 0.12,
      half = far * Math.tan((eye.fov * Math.PI) / 360) * eye.aspect,
      // The view holds still while the string writes.
      mid = 8.1,
      edge = [Math.max(mid - half + 0.5, 3.4), mid + half - 0.5];
    const sides = [
      [edge[0], Math.min(edge[1], bird - 0.55)],
      [Math.max(edge[0], bird + 0.55), edge[1]],
    ];
    const [lo, hi] = sides[0][1] - sides[0][0] > sides[1][1] - sides[1][0] ? sides[0] : sides[1];
    // The way off the line and back takes some room at each end.
    const off = 0.3,
      // World units for one of the picture's 1080 lines, where the words are.
      line = (far * Math.tan((eye.fov * Math.PI) / 360)) / 540,
      span = ink.right - ink.left,
      xh = px.up * line,
      xw = Math.min(px.across * line, (hi - lo - 2 * off) / Math.max(1, span));
    if (!(xw >= 0.75 * xh)) return null;
    const wide = span * xw,
      left = clamp(mid - wide / 2, lo + off, hi - off - wide);
    // The last row stands clear above the line, descenders and all.
    const base = lane(writer, 9) + (2.5 - ink.low) * xh;
    return { pen: sent, ink, bird, xh, xw, left, base, x0: left - off - 0.2, x1: left + wide + off + 0.2 };
  }
  function clear() {
    if (!sitting()) return 0;
    if (u.wordsTake.value.z <= 0) {
      const next = plan();
      if (!next) return 0;
      if (
        !spot ||
        spot.pen !== next.pen ||
        Math.abs(spot.left - next.left) > 0.25 ||
        spot.bird !== next.bird
      ) {
        spot = next;
        weave(spot.ink, spot);
      }
    }
    if (!spot || spot.pen !== words.pen) return 0;
    const { left, base, xh, xw, ink: set } = spot;
    from.set(left, base, -0.12);
    to.set(left + (set.right - set.left) * xw, base, -0.12);
    // readable() measures an em, which is some two x heights.
    return readable(eye, from, to, up.set(0, 2 * xh, 0));
  }

  w.updates.push(() => {
    const there = u.wordsTake.value.z;
    set();
    // Nobody takes off under words that are still being read.
    play.reading = there > 0;
    if (spot && there > 0) u.stave.value.set(spot.x0 + 0.03, spot.x1 - 0.03, there);
    else u.stave.value.z = 0;
  });
  return words;
}
