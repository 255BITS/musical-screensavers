import * as T from 'three';
import { studio, backdrop, sheet, scatter } from './stage.js';
import { attachHistory } from './history.js';
import { omens } from './dream.js';
import { winding } from './encounters.js';
import { uniform } from '../world.js';
import { TAU, clamp, mix, wrap } from '../random.js';
import { kindred } from './kin.js';
import { keyboard, behind, long, octave, table } from './keyboard.js';
import { horizon } from './foresight.js';

// A strand of DNA whose base pairs are the keys of a piano: one keyboard
// wound into a double helix. The melody lights it from the middle outwards. At
// a peak the strand comes unzipped, each half gathers the keys it lacks out of
// the dark, and there are two where there was one. The second joins the others
// in the distance.
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// The ways it can lie in the picture, from the end that is near us.
const courses = [
  [
    [-16, -10, 8.5],
    [-9.5, -4.9, 4.2],
    [-4.6, -1.9, 1.6],
    [0, 0, 0],
    [4.8, 1.5, -3],
    [10, 3.6, -8.5],
    [15, 7.6, -17],
    [24, 14, -30],
  ],
  [
    [-13, -13, 5],
    [-9.6, -5.6, 3.4],
    [-5, -0.6, 1.6],
    [0, 0.9, 0],
    [5, -0.4, -2.8],
    [9.5, -2.2, -8],
    [15, -1.4, -15],
    [26, 3, -26],
  ],
  [
    [15, -11, 8],
    [9.5, -5, 3.8],
    [4.6, -1.7, 1.4],
    [0, -0.2, 0],
    [-5.2, 0.7, -4],
    [-8.2, 4.4, -10],
    [-3, 8.4, -16],
    [8, 8.5, -22],
    [22, 5, -26],
  ],
];

const airGLSL = /* glsl */ `
  uniform vec3 sun;
  // Soft light from behind the strand, in the colours of the two rails.
  vec3 air(vec3 d,float soft){
    float f=dot(d,sun),r=acos(clamp(f,-1.,1.));
    vec3 deep=dye[1]*mix(.012,.07,exp(-1.5*r))*(1.+.35*d.y);
    vec3 c=deep+mix(dye[2],dye[1],.35)*.13*exp(-r*r*mix(4.2,1.6,soft));
    c+=mix(dye[2],vec3(1.,.88,.7),.55)*(.17+.12*lightLevel.x)*exp(-r*r*mix(17.,4.,soft));
    vec3 x=normalize(cross(sun,vec3(0.,1.,0.)));
    c+=dye[0]*.05*bell(1.6*(dot(d,x)+.8))*bell(1.3*(d.y+.35));
    return c;
  }
  vec3 fogged(vec3 c,vec3 at){
    vec3 d=at-cameraPosition;
    float l=length(d);
    return mix(air(d/l,.1),c,exp(-sq(max(0.,l-9.)*.042)));
  }
`;

export function helix(models, seed) {
  const w = studio(models, seed, 'helix', { bloom: 0.13, exposure: 1 });
  const u = w.uniforms;
  attachHistory(w);
  const form = winding(w.design);
  w.palette(
    [0xff5636, 0x4322c8, 0x2ad4ff],
    [0x2a97ff, 0x0b6a86, 0xffc84a],
    [0xff8a24, 0xa3177c, 0xff7ad2],
    [0x1fe0a8, 0x2046c0, 0xff7896],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const data = new Float32Array(table * 4 * 3);
  const map = new T.DataTexture(data, table, 3, T.RGBAFormat, T.FloatType);
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose();
  };
  Object.assign(u, {
    axisMap: uniform(map),
    course: uniform(new T.Vector4()),
    fork: uniform(new T.Vector4(99, 0, 0, 0)),
    twine: uniform(new T.Vector4()),
    drawn: uniform(0),
    hand: uniform(form.turns > 0 ? 1 : -1),
    sun: uniform(new T.Vector3(0.3, 0.16, -1).normalize()),
  });

  backdrop(
    w,
    airGLSL +
      /* glsl */ `
    uniform vec4 twine;
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=air(ray,.0);
      vec4 mist=fieldAt(neuralA,field1,16,ray.xy*3.+vec2(.02*swift,salt));
      float cloud=fbm(ray.xy*2.6+.3*mist.xy+vec2(.012*swift,.018*swift));
      c*=.55+.9*cloud;
      // Rays from behind it.
      vec3 x=normalize(cross(sun,vec3(0.,1.,0.)));
      vec2 q=vec2(dot(ray,x),dot(ray,cross(x,sun)));
      float l=length(q);
      vec2 way=q/max(l,1e-4);
      float shaft=noise(way*4.+vec2(.05*swift,3.))*noise(way*9.-vec2(.07*swift,9.));
      c+=mix(dye[2],vec3(1.,.9,.75),.5)*shaft*.34*exp(-2.6*l)*smoothstep(.0,.25,l)*(.7+.6*lightLevel.x);
      // The hall goes dark, and only the wire is left alight.
      if(twine.x>0.)c*=1.-.72*sq(min(1.,twine.x));
      return c;
    }
  `,
  );
  distant(w);
  keyboard(w, airGLSL);
  // Motes near and far, the near ones out of focus.
  scatter(
    w,
    420,
    /* glsl */ `
    float near=step(id,70.);
    p=vec3((fract(id*.61803)-.5)*30.,(fract(id*.7548)-.5)*17.,mix(-16.,4.5,fract(id*.5698)));
    if(near>.5)p=vec3((fract(id*.61803)-.5)*9.,(fract(id*.7548)-.5)*6.,5.5+1.5*fract(id*.5698));
    p+=.8*vec3(sin(.09*swift+id),sin(.07*swift+id*2.),0.)+.4*A.xyz;
    size=near>.5?.05+.13*fract(id*.37):.016+.022*sq(C.x);
    paint=mix(ramp(fract(id*.37)),vec3(1.,.95,.88),.3);
    alpha=near>.5?.035+.05*lightBand(idx):(.3+.7*lightBand(idx))*(.5+.5*sin(swift*.7+id));
    angle=near;
  `,
    {
      code: 'varying float blur_;',
      fragment: /* glsl */ `
    float r2=dot(st,st);
    float soft=exp(-r2*8.3)+.099*exp(-r2*2.6),disc=smoothstep(1.,.8,sqrt(r2))*(.7+.5*r2);
    gl_FragColor=vec4(paint,(blur_>.5?disc:soft)*alpha);
  `.replaceAll('blur_', 'step(alpha,.09)'),
      order: 7,
    },
  );
  const kin = kindred(w, airGLSL);

  // On a great peak all of evolution goes by at once.
  let conductor;
  const omen = omens(w, {
    rest: 60,
    first: 26,
    rise: 2.4,
    hold: 22.6,
    fall: 2.4,
    ready: () => conductor.idle,
  });
  conductor = conduct(w, kin, omen.value, form.turns > 0 ? 1 : -1, still);
  const coil = coiled(w, form.knot);
  const at = [0, 0, 0],
    eye = [0, 0, 0],
    seat = data.subarray(middle, middle + 3);
  w.updates.push((t, fraction) => {
    const k = conductor.read(fraction);
    const v = w.movement.pose;
    const time = still ? 0.3 * w.time : w.time;
    lay(data, form, time, w.movement.response, coil);
    u.twine.value.set(coil.tight, coil.twist, coil.front, coil.light);
    u.drawn.value = coil.shape;
    map.needsUpdate = true;
    // Whole octaves count too, for the winding takes four of them to come round.
    const rest = wrap(k.along, octave);
    u.course.value.set(rest, k.spin + (k.along - rest) * pitch, Math.floor(k.along / octave) % 997, k.along);
    u.fork.value.set(k.fork, k.leave, k.copies, smooth(k.play));
    const guest = kin.here * (1 - k.play) * (1 - coil.gone),
      { play } = k;
    // A slow arc before it. Further off while there are two, and when
    // something swims up between us and the strand. For the recital we take a
    // seat in the middle, and look down on the keys a little.
    let a =
        ((still ? 0.12 : 0.34) * Math.sin(0.11 * time + 2 * v[4]) * (1 - 0.6 * guest) + 0.06 * v[5]) *
          (1 - 0.75 * play) +
        0.12 * play * Math.sin(0.3 * time),
      high = mix(0.1 * Math.sin(0.083 * time + v[6]) + 0.05 * v[6], 0.2, play);
    let far =
      9.6 +
      (0.35 * v[7] + 3.9 * k.middle) * (1 - guest) * (1 - play) +
      5.5 * guest +
      0.2 * play -
      0.16 * w.movement.response.punch[0];
    // To read what the wire draws, we stand right before it.
    const face = 1 - coil.shape;
    a *= face;
    high *= face;
    if (face < 1) far = mix(9.6, far, face);
    at[0] = 0.25 * v[8] * (1 - play) * face;
    at[1] = (0.15 + 2.5 * guest + 1.75 * play) * face;
    eye[0] = at[0] + far * Math.sin(a) * Math.cos(high);
    eye[1] = at[1] + far * Math.sin(high);
    eye[2] = far * Math.cos(a) * Math.cos(high);
    w.view(eye, at, 42, 1.2);
    // Whoever is visiting melts away and leaves the stage to it.
    kin.place(w.camera, fraction, 0.5 * a, seat, coil.gone);
  });
  return w;
}

// The strands that were copied before, soft and far behind.
function distant(w) {
  const vary = 'varying vec4 lie;';
  sheet(
    w,
    8 * 3,
    2,
    160,
    /* glsl */ `
    float n=floor(id/3.),kind=mod(id,3.),row=mod(n*3.,8.);
    float here=smoothstep(-.5,.5,fork.z-n);
    float y=(st.y-.5)*46.;
    vec3 mid=vec3((row-3.5)*7.4+2.*sin(n*5.),0.,-20.-5.*mod(n,3.));
    mid+=vec3(1.6*sin(y*.11+n+.05*swift)+.18*y*sin(n*2.3),y,0.);
    float a=y*.62+n*2.+.16*swift*(mod(n,2.)*2.-1.),r=1.35;
    vec3 way=vec3(cos(a),0.,sin(a));
    float s=kind*2.-1.;
    if(kind<1.5)p=mid+r*s*way+vec3((st.x-.5)*.34,0.,0.);
    else p=mid+way*r*(st.x*2.-1.);
    paint=mix(kind<.5?dye[0]:kind<1.5?dye[2]:mix(dye[2],vec3(1.),.4),dye[1],.35);
    alpha=here*(1.-.85*clamp(twine.x,0.,1.))*smoothstep(23.,12.,abs(y))*(.6+.4*(kind<1.5?s:st.x*2.-1.)*sin(a));
    float level=lightBand(int(mod(floor(y/.62)+48.,12.)));
    lie=vec4(st.x,y,kind,level);
  `,
    {
      order: -5,
      code: 'uniform vec4 fork,twine;' + vary,
      material: { transparent: true, depthWrite: false },
      fragmentCode: vary,
      fragment: /* glsl */ `
    float bar=lie.z<1.5?sqrt(max(0.,1.-sq(2.*lie.x-1.))):.6*smoothstep(.42,.2,abs(fract(lie.y/.62)-.5));
    gl_FragColor=vec4(paint*(.3+.8*sq(lie.w)),bar*alpha*.42);
  `,
    },
  );
}

const knots = Array.from({ length: 401 }, () => new T.Vector3());
const tangent = new T.Vector3(),
  across = new T.Vector3(),
  toward = new T.Vector3();
// The axis for this moment, sampled evenly along its length: the points, the
// direction across the picture and the one towards us.
// Where in the table the strand passes the middle of the picture.
const middle = 4 * Math.round((behind / long) * (table - 1));
// A point of one course, p from 0 at the near end to 1.
function along_(line, p, j) {
  const n = line.length - 1,
    q = p * n,
    k = Math.min(n - 1, Math.floor(q)),
    f = q - k;
  const at = (i) => line[Math.max(0, Math.min(n, i))][j];
  const a = at(k - 1),
    b = at(k),
    c = at(k + 1),
    d = at(k + 2);
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}
function lay(data, form, time, { tideIn }, { from, to, morph, tight, shape, figure, size, squash }) {
  const old = courses[from],
    next = courses[to],
    n = next.length - 1;
  const fine = knots.length - 1;
  let home = 0;
  const along = lay.along;
  // Wound tight, it is pulled straight as a wire.
  const slack = 1 - 0.85 * clamp(tight);
  for (let i = 0; i <= fine; i++) {
    const p = i / fine,
      q = p * n;
    const slow = 0.5 * Math.sin(1.1 * q - 0.21 * time) + 0.25 * tideIn[1] * Math.sin(1.7 * q);
    knots[i].set(
      mix(along_(old, p, 0), along_(next, p, 0), morph),
      (mix(along_(old, p, 1), along_(next, p, 1), morph) * (1 + 0.5 * form.tilt) + slow) * slack,
      (mix(along_(old, p, 2), along_(next, p, 2), morph) + 0.6 * Math.sin(0.9 * q + 0.13 * time)) * (0.4 + 0.6 * slack),
    );
    along[i] = i ? along[i - 1] + knots[i].distanceTo(knots[i - 1]) : 0;
    if (q <= 3) home = along[i];
  }
  let k = 0;
  for (let i = 0; i < table; i++) {
    const s = home - behind + (long * i) / (table - 1);
    while (k < fine - 1 && along[k + 1] < s) k++;
    const f = (s - along[k]) / (along[k + 1] - along[k]);
    tangent.subVectors(knots[k + 1], knots[k]);
    for (let j = 0; j < 3; j++)
      data[4 * i + j] = mix(knots[k].getComponent(j), knots[k + 1].getComponent(j), f);
    tangent.normalize();
    toward.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
    across.crossVectors(toward, tangent).toArray(data, 4 * (table + i));
    toward.toArray(data, 4 * (2 * table + i));
  }
  if (shape > 0) draw(data, drawings[figure], shape, size, squash);
}
lay.along = new Float32Array(knots.length);

// Carries the strand over into a drawing, and turns its ribbon to match.
function draw(data, line, k, size, squash) {
  // The sign is pressed down like a spring about to go.
  const by = [size * (1 + 0.4 * squash), size * (1 - squash), size];
  for (let i = 0; i < table; i++)
    for (let j = 0; j < 3; j++) data[4 * i + j] = mix(data[4 * i + j], line[3 * i + j] * by[j], k);
  for (let i = 0; i < table; i++) {
    const a = 4 * Math.max(0, i - 1),
      b = 4 * Math.min(table - 1, i + 1);
    tangent.set(data[b] - data[a], data[b + 1] - data[a + 1], data[b + 2] - data[a + 2]).normalize();
    toward.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
    across.crossVectors(toward, tangent).toArray(data, 4 * (table + i));
    toward.toArray(data, 4 * (2 * table + i));
  }
}

// What the wire can draw: a treble clef, and two notes under one beam. Each is
// one line, x and y as we see it and z so that it passes itself.
const figures = [
  [
    [-0.75, -2.45, 0],
    [-0.35, -2.95, 0],
    [0.35, -2.9, 0],
    [0.6, -2.3, -0.2],
    [0.45, -1.4, -0.4],
    [0.15, -0.2, -0.4],
    [-0.2, 1.3, -0.3],
    [-0.35, 2.55, 0],
    [-0.1, 3.5, 0],
    [0.35, 3.9, 0],
    [0.75, 3.4, 0],
    [0.65, 2.6, 0.1],
    [0.05, 1.85, 0.2],
    [-0.8, 1.05, 0.2],
    [-1.35, 0.15, 0.2],
    [-1.3, -0.75, 0.3],
    [-0.65, -1.4, 0.3],
    [0.35, -1.55, 0.3],
    [1.2, -1.15, 0.2],
    [1.4, -0.35, 0.2],
    [0.95, 0.3, 0.2],
    [0.2, 0.4, 0.2],
    [-0.35, -0.05, 0.1],
    [-0.25, -0.6, 0],
    [0.2, -0.7, 0],
  ],
  [
    [-1.2, -1.9, 0],
    [-1.5, -1.45, 0],
    [-2.3, -1.45, 0],
    [-2.95, -1.95, 0],
    [-2.75, -2.55, 0],
    [-2, -2.65, 0],
    [-1.35, -2.3, 0],
    [-1.15, -1.7, 0],
    [-1.15, 0, 0],
    [-1.15, 2.2, 0],
    [-1.1, 2.6, 0],
    [-0.8, 2.75, 0],
    [0.8, 3.1, 0],
    [2.4, 3.45, 0],
    [2.7, 3.3, 0],
    [2.75, 2.9, 0],
    [2.75, 1, 0],
    [2.75, -1, 0],
    [2.6, -1.6, 0],
    [1.95, -1.95, 0],
    [1.2, -1.85, 0],
    [1, -1.25, 0],
    [1.55, -0.75, 0.1],
    [2.35, -0.7, 0.2],
    [2.75, -1.05, 0.2],
  ],
];
// Sampled once along the length of the strand, its middle in the middle of the
// drawing. What is left over runs off behind, out of sight.
const drawings = figures.map((figure) => {
  const fine = 600,
    points = Array.from({ length: fine + 1 }, (_, i) => [0, 1, 2].map((j) => along_(figure, i / fine, j)));
  const scale = 0.76,
    lift = -0.36;
  for (const p of points) p.splice(0, 3, p[0] * scale, p[1] * scale + lift, p[2]);
  const along = [0];
  for (let i = 1; i <= fine; i++)
    along.push(along[i - 1] + Math.hypot(...points[i].map((v, j) => v - points[i - 1][j])));
  const length = along[fine],
    out = new Float32Array(3 * table),
    // Straight away from the eye, so that each tail hides behind its own end.
    ends = [points[0], points[fine]].map(([x, y, z]) => {
      const d = Math.hypot(x, y, z - 9.6);
      return [x / d, y / d, (z - 9.6) / d];
    });
  for (let i = 0, k = 0; i < table; i++) {
    const s = -behind + (long * i) / (table - 1) + length / 2;
    while (k < fine - 1 && along[k + 1] < s) k++;
    const f = clamp((s - along[k]) / (along[k + 1] - along[k])),
      past = s < 0 ? -s : Math.max(0, s - length),
      end = ends[s < 0 ? 0 : 1];
    for (let j = 0; j < 3; j++) out[3 * i + j] = mix(points[k][j], points[k + 1][j], f) + past * end[j];
  }
  return out;
});

const pitch = TAU / (4 * octave);
// How it can be wound, as extra radians of turn for each unit of length: a
// helix, a slow road of keys, a close coil.
const windings = [0, -0.62, 0.8];
// Before a big moment the strand winds itself thin, to a wire of light, and the
// wire draws a great sign in the dark. On the hit the sign springs open into
// another helix, on another course. The same passage draws the same sign and
// opens the same way.
function coiled(w, knot) {
  const kept = new Map(),
    out = {
      from: knot,
      to: knot,
      morph: 1,
      tight: 0,
      twist: 0,
      age: 9,
      light: 0,
      shape: 0,
      figure: 0,
      size: 1,
      squash: 0,
      front: 9,
      gone: 0,
    },
    plan = { next: 0, figure: 0, theme: 0, grand: false, times: 0 };
  let wound = 0,
    form = 0,
    struck = 0,
    popped = 0,
    reach = 0,
    breath = 0,
    strain = 0,
    planned = false;
  w.simulations.push((dt) => {
    const f = w.foresight,
      calm = f.calm ? 0.3 : 1;
    out.age += dt;
    out.morph += (1 - out.morph) * -Math.expm1(-dt * 9);
    // Before the plan is renewed: the next moment may already be on the list.
    const hit = f.struck !== struck;
    struck = f.struck;
    if (hit && planned && wound > 0.3 * calm) {
      form = plan.next;
      // One map for both: the winding, and ten times the sign.
      kept.set(plan.theme, form + 10 * plan.figure);
      out.from = out.to;
      out.to = (knot + form) % courses.length;
      out.morph = 0;
      out.age = 0;
      popped = wound;
      wound = 0;
      reach = (plan.grand ? 2 : 1) + 0.3 * Math.min(2, plan.times);
      planned = false;
    }
    const coming = f.until < horizon;
    // A silence draws it in a little, and there it holds its breath.
    let want = 0.3 * Math.max(f.pause[0], f.pause[1]);
    if (coming) {
      const old = f.times ? kept.get(f.theme) : undefined;
      let next = old === undefined ? f.pick('helix', windings.length) : old % 10;
      if (next === form) next = (next + 1) % windings.length;
      plan.next = next;
      plan.figure =
        old !== undefined ? Math.floor(old / 10) : f.grand ? 0 : f.pick('helix:sign', figures.length);
      plan.theme = f.theme;
      plan.grand = f.grand;
      plan.times = f.times;
      want = Math.max(want, smooth(1.5 * clamp(1 - f.until / horizon)) * Math.min(1, f.force));
    }
    planned = coming;
    wound += clamp(want * calm - wound, -1.1 * dt, 0.6 * dt);
    // The drawing follows the wire, and on the hit lets go in a fifth of a second.
    const drawn = smooth((wound - 0.2) / 0.75);
    if (drawn > 0 && out.shape === 0) out.figure = plan.figure;
    out.shape = drawn > out.shape ? drawn : Math.max(drawn, out.shape - 6 * dt);
    // The visitor stays away until the sign has sprung open and been seen.
    out.gone = out.age < 2.5 && popped > 0 ? 1 : clamp(Math.max(1.1 * out.shape, out.gone - 0.7 * dt));
    // A last held breath, just before.
    breath += ((coming && !f.calm ? smooth((0.7 - f.until) / 0.65) : 0) - breath) * Math.min(1, dt * 9);
    out.size = (planned && plan.grand ? 1.06 : 1) * (1 - 0.1 * breath);
    // The sign never holds still: it is pressed harder, ever faster, up to the hit.
    const push = coming ? clamp((2 - f.until) / 1.95) ** 1.6 * Math.min(1, f.force) * calm : 0;
    strain += (push - strain) * Math.min(1, dt * (push > strain ? 14 : 6));
    const quiver = f.calm ? 0 : 0.012 * strain * strain * Math.sin(46 * w.time);
    out.squash = 0.26 * strain + quiver;
    // It springs past open, wider than it was, and settles.
    const spring = out.age < 3 ? popped * Math.exp(-4.5 * out.age) * Math.cos(12 * out.age) : 0;
    out.tight = wound + (spring > 0 ? spring : f.calm ? 0 : spring * 0.8 * reach);
    // In the sign the rails run side by side, so that its line reads clean.
    out.twist += (mix(windings[form] + 2.3 * wound, -pitch, drawn) - out.twist) * -Math.expm1(-dt * 7);
    // Light runs in along the wire from both ends, and on the hit runs out again.
    const fired = out.age < 2.5 && popped > 0;
    out.front = fired || strain < 1e-3 ? out.age : 0.65 * (1 - strain);
    out.light = fired ? 1.1 * reach * calm : 1.8 * strain;
  });
  return out;
}

function conduct(w, kin, omen, hand, still) {
  const pace = still ? 0.45 : 1;
  // First comes a fish, for nobody should wait for long. Then the strand is
  // copied; then the bird is back, and stays.
  const order = ['climb', 'recital'];
  let stage = 0,
    age = 0,
    turn = 0,
    speed = 0.6;
  const now = { along: 40 * w.rng(), spin: 6 * w.rng(), fork: 99, leave: 0, copies: 3.6, middle: 0, play: 0 };
  const last = { ...now },
    out = { ...now };
  w.simulations.push((dt) => {
    // In a silence it stops where it is.
    const going = 1 - 0.9 * w.foresight.pause[1];
    Object.assign(last, now);
    const { punch } = w.meter.response;
    const goal = 0.35 + 0.5 * w.meter.drive + 0.5 * punch[0];
    speed += (goal - speed) * -Math.expm1(-dt * 3);
    now.along += dt * speed * pace * going;
    now.spin += dt * (0.16 * (1 - now.play) - speed * pitch * now.play) * pace * going;
    age += dt;
    kin.step(dt, punch, pace);
    now.play += (Number(kin.ape > 0.4) - now.play) * -Math.expm1(-dt * 1.3);
    // While somebody plays, the strand lies flat under the hands.
    const off = -hand * 0.5 * Math.PI - now.along * pitch - now.spin;
    now.spin += (off - TAU * Math.round(off / TAU)) * now.play * -Math.expm1(-dt * 2.4);
    if (stage === 0) {
      if (kin.busy) age = 0;
      else if (omen.y >= 0 && omen.y < 1) kin.begin('whole');
      else if (age > (turn === 0 ? 2.2 : turn % 2 ? 0.6 : 1.4)) {
        // A visit, then a copy, by turns.
        if (turn % 2) stage = 1;
        else kin.begin(order[(turn / 2) % 2]);
        turn++;
        age = 0;
      }
    } else if (stage === 1) {
      // It comes from the far end and slows as it passes.
      const f = clamp(age / (still ? 12 : 6.5));
      now.fork = -behind - 10 + (long + 10) * (1 - f) ** 1.35;
      if (f >= 1 && age > (still ? 13 : 7.6)) {
        stage = 2;
        age = 0;
      }
    } else {
      const f = clamp(age / (still ? 8 : 4));
      now.leave = smooth(f);
      if (f >= 1) {
        // What is left is the strand we began with.
        stage = age = 0;
        now.fork = last.fork = 99;
        now.leave = last.leave = 0;
        now.copies = Math.min(8, now.copies + 1);
      }
    }
    const two = stage === 1 ? clamp((age - 1) / 3) : 0;
    now.middle += (two - now.middle) * -Math.expm1(-dt * 1.1);
  });
  return {
    get idle() {
      return stage === 0 && !kin.busy;
    },
    read(f) {
      for (const key in now) out[key] = mix(last[key], now[key], f);
      return out;
    },
  };
}
