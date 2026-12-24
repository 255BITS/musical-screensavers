import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, wordsGLSL } from './words.js';
import { folder, foldGLSL } from './fold-words.js';
import { pond } from './calyx-flight.js';

// The moon's road on the dark water gathers into writing. It is reflected light,
// so it stands level to whoever looks, moves over with the moon, comes to pieces
// into dashes on every wave, and a ring from a falling drop breaks it in passing.
export const glitterGLSL = /* glsl */ `
  ${wordsGLSL}${foldGLSL}
  uniform vec4 gleam; // middle and one em, in heights of the picture; its width in heights
  vec3 glitter(vec3 c,vec2 uv,vec2 slope,float crest_){
    vec2 q=(uv*vec2(gleam.w,1.)-gleam.xy)/gleam.z;
    float half_=.5*(fold.x>0.?max(fold.x,wordsBox.x-fold.x):wordsBox.x);
    if(abs(q.x)>half_+2.2||abs(q.y)>2.4)return c;
    float t=clock;
    // Each dash rides its own wave, and they never quite line up.
    float lane=q.y*5.5+.5*sin(1.7*q.x+1.3*t)+.7*noise(vec2(q.x*2.2,q.y*3.-t))+slope.y*1.6,row=floor(lane),h=hash21(vec2(row,7.));
    vec2 moved=q+slope*.035;
    moved.x+=(noise(vec2(row*3.7,t*.9+q.x*.6))-.5)*.07;
    float run=sat((q.x+half_)/(2.*half_+.01));
    float on=smoothstep(0.,.4,wordsTake.x*1.6-run-.2*h),off=smoothstep(0.,.4,wordsTake.y*1.6-run-.2*h);
    moved.x+=((1.-on)*(1.-on)-off*off)*(h-.5)*7.;
    on*=1.-off;
    vec3 page=folded(moved.x,moved.y),aside=folded(moved.x+.1*(h-.5),moved.y);
    Words w_=words(page.xy);
    float aa=max(fwidth(q.y),.02);
    float core=smoothstep(-aa,aa,w_.d+.02)*page.z;
    // A reflection smears sideways: here and there a dash runs past its letter.
    float smear=smoothstep(-aa,aa,words(aside.xy).d-.03)*aside.z;
    float run_=noise(vec2(q.x*2.6+row*5.3,t*.8));
    core=max(core,smear*smoothstep(.45,.62,run_));
    float f=fract(lane),gap=smoothstep(0.,.16,f)*smoothstep(1.,.8,f);
    float spark=noise(vec2(q.x*4.+row*11.+t*.7,t*1.3))*.65+noise(vec2(q.x*11.-t*1.9,row*3.1))*.35;
    float whole=1.-.75*sat(abs(crest_)*2.4);
    float there=sat(wordsTake.z*1.5);
    // The troughs round it are darker than the rest of the road.
    float near=smoothstep(-.25,.05,mix(-.25,w_.d,page.z));
    c*=1.-.34*near*there*on;
    vec3 silver=mix(vec3(1.,.62,.46),vec3(1.14,1.02,.9),smoothstep(.25,.68,spark));
    float light=core*(.68+.32*gap)*(.72+.45*smoothstep(.25,.75,spark))*(.8+.3*h)*whole;
    c=mix(c,silver,sat(light*on*there));
    // Loose dashes of the same road above, below and beside.
    vec2 from_=q/vec2(half_+1.4,1.5+.6*step(.5,foldedTwo()-.5));
    float stray=smoothstep(.7,.86,noise(vec2(q.x*1.7+row*9.+t*.3,row*.7)))*gap*(1.-smoothstep(.45,1.05,length(from_)));
    return c+silver*stray*(.3+.25*(1.-on))*there*(1.-core)*min(1.,wordsTake.x*2.)*(1.-off);
  }
`;

export function moonlight(w) {
  const u = w.uniforms;
  u.gleam = uniform(new T.Vector4(0, 0, 0.05, 1));
  const fold = folder(u);
  const point = new T.Vector3(),
    ahead = new T.Vector3(),
    edge = new T.Vector3(),
    flower = new T.Vector3(0, 0.3, 0);
  // Where the far shore and the foot of the moon's road are, on the screen.
  const sights = () => {
    const eye = w.camera.position;
    w.camera.getWorldDirection(ahead);
    const horizon = point.set(ahead.x, 0, ahead.z).setLength(80).add(eye).setY(pond).project(w.camera).y;
    const m = u.moonAt.value;
    point.set(m.x, 0, m.z).setLength(80).add(eye).setY(pond).project(w.camera);
    return { horizon: Math.min(1, horizon), moon: point.z < 1 && Math.abs(point.x) < 1.2 ? point.x : null };
  };
  // Round things on the water and the flower, as the eye has them: x, y, two radii.
  const round = (at, r, flat) => {
    point.copy(at).project(w.camera);
    if (point.z > 1) return null;
    const span = r / (w.camera.position.distanceTo(at) * Math.tan((w.camera.fov * Math.PI) / 360));
    return [point.x, point.y, span / w.camera.aspect, span * flat];
  };
  const inTheWay = () => {
    const eye = w.camera.position;
    const slope = Math.max(0.12, (eye.y - pond) / Math.hypot(eye.x, eye.z));
    const leaves = u.leaf_.value
      .map((l) => round(edge.set(l.x, pond, l.y), l.z, slope))
      .filter((x) => x && Math.abs(x[0]) < 1.3);
    return { leaves, bloom: round(flower, 2.4, 0.46) };
  };
  // The block of writing about (x, y) of the screen.
  const measure = (x, y, words, sight, things) => {
    const long = Math.max(1, fold(words.box)),
      two = words.box.z > 1.5 || u.fold.value.x > 0;
    const em = Math.min(long < 4 ? 0.075 : 0.052, (0.38 * w.camera.aspect) / long);
    const hx = (long * em) / w.camera.aspect,
      hy = (two ? 2.1 : 1.05) * em;
    // It gives way to the flower as the eye comes down to it.
    const b_ = things.bloom;
    if (b_ && Math.abs(x) > 0.2) {
      const nearly = Math.max(0, Math.min(1, 1 - (y - 0.7 * hy - b_[1] - b_[3]) / 0.12));
      x += Math.sign(x) * Math.max(0, b_[2] + 0.85 * hx - Math.abs(x)) * nearly;
    }
    // The road may swing out to the edge; a long line stops short of it.
    x = Math.max(hx - 0.955, Math.min(0.955 - hx, x));
    const inside = Math.min(0.96 - Math.abs(x) - hx, sight.horizon - 0.02 - y - hy, y - hy + 0.66);
    let seen = inside > -0.001 ? 1 : 0,
      under = 0,
      hidden = 0;
    for (let a = -4; a <= 4; a++)
      for (let b = -1; b <= 1; b++) {
        const px = x + (a / 4) * hx,
          py = y + b * hy * 0.7;
        const covers = ([cx, cy, rx, ry]) => ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1;
        if (things.leaves.some(covers)) under++;
        const f = things.bloom;
        if (f && ((px - f[0]) / f[2]) ** 4 + ((py - f[1]) / f[3]) ** 4 < 1) hidden++;
      }
    seen *= Math.max(0, 1 - hidden / 3) * Math.max(0, 1 - under / 14);
    return { seen, under, em, x, y };
  };
  // A spot is a place across, from the road or from the middle, and how far
  // below the far shore.
  const place = ([dx, road, drop], sight) => {
    const x = road && sight.moon !== null ? sight.moon + dx : dx;
    return [Math.max(-0.7, Math.min(0.7, x)), sight.horizon - drop];
  };
  const spots = [-0.18, 0, 0.18]
    .map((x) => [x, true])
    .concat([-0.62, -0.45, -0.25, 0, 0.25, 0.45, 0.62].map((x) => [x, false]))
    .flatMap(([x, road]) => [0.18, 0.27, 0.38, 0.52, 0.7, 0.95, 1.2].map((drop) => [x, road, drop]));
  // On the road if it can be, high and far, and with the fewest leaves.
  const best = (words) => {
    const sight = sights(),
      things = inTheWay();
    let spot = spots[0],
      most = -9,
      seen = 0;
    for (const s of spots) {
      const [x, y] = place(s, sight);
      const m = measure(x, y, words, sight, things);
      const off = sight.moon === null ? 0 : Math.min(0.8, Math.abs(x - sight.moon));
      const value = m.seen - 0.5 * off - 0.012 * m.under - 0.12 * Math.abs(y - 0.55);
      if (value > most) [spot, most, seen] = [s, value, m.seen];
    }
    return { spot, seen };
  };
  let held = null;
  const now = (words) => {
    const sight = sights();
    return measure(...place(held, sight), words, sight, inTheWay());
  };
  const words = inscribe(w, 'garden', {
    rows: 2,
    seen(state) {
      if (held && u.wordsTake.value.z > 0) return now(state).seen;
      return best(state).seen;
    },
  });
  w.updates.push(() => {
    if (u.wordsTake.value.z <= 0) {
      held = null;
      return;
    }
    held ??= best(words).spot;
    const m = now(words);
    const aspect = w.camera.aspect;
    u.gleam.value.set(((m.x + 1) / 2) * aspect, (m.y + 1) / 2, m.em, aspect);
  });
}
