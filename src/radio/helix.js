import * as T from 'three';
import { studio, backdrop, sheet, scatter } from './stage.js';
import { attachHistory } from './history.js';
import { omens } from './dream.js';
import { winding } from './encounters.js';
import { uniform } from '../world.js';
import { clamp, mix, wrap } from '../random.js';
import { kindred } from './kin.js';
import { keyboard, behind, long, octave, table } from './keyboard.js';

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
    hand: uniform(form.turns > 0 ? 1 : -1),
    sun: uniform(new T.Vector3(0.3, 0.16, -1).normalize()),
  });
  omens(w, { rest: 42, first: 26, rise: 2.4, hold: 13, fall: 2.8 });

  backdrop(
    w,
    airGLSL +
      /* glsl */ `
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

  const conductor = conduct(w, still);
  w.updates.push((t, fraction) => {
    const k = conductor.read(fraction);
    const v = w.movement.pose;
    const time = still ? 0.3 * w.time : w.time;
    lay(data, form, time, w.movement.response);
    map.needsUpdate = true;
    u.course.value.set(wrap(k.along, octave), k.spin, Math.floor(k.along / octave) % 997, k.along);
    u.fork.value.set(k.fork, k.leave, k.copies, 0);
    const omen = smooth(u.omen.value.x);
    // A slow arc before it. Further off while there are two, and when
    // something swims up between us and the strand.
    const a = (still ? 0.12 : 0.34) * Math.sin(0.11 * time + 2 * v[4]) * (1 - 0.6 * omen) + 0.06 * v[5],
      high = 0.1 * Math.sin(0.083 * time + v[6]) + 0.05 * v[6];
    const far =
      9.6 + 0.35 * v[7] + 3.9 * k.middle * (1 - omen) + 5.5 * omen - 0.16 * w.movement.response.punch[0];
    const at = [0.25 * v[8], 0.15 + 2.5 * omen, 0];
    w.view(
      [
        at[0] + far * Math.sin(a) * Math.cos(high),
        at[1] + far * Math.sin(high),
        far * Math.cos(a) * Math.cos(high),
      ],
      at,
      42,
      1.2,
    );
    kin.place(w.camera, u.omen.value);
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
    alpha=here*smoothstep(23.,12.,abs(y))*(.6+.4*(kind<1.5?s:st.x*2.-1.)*sin(a));
    float level=lightBand(int(mod(floor(y/.62)+48.,12.)));
    lie=vec4(st.x,y,kind,level);
  `,
    {
      order: -5,
      code: 'uniform vec4 fork;' + vary,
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
function lay(data, form, time, { tideIn }) {
  const line = courses[form.knot],
    n = line.length - 1;
  const at = (i, j) => line[Math.max(0, Math.min(n, i))][j];
  const fine = knots.length - 1;
  let home = 0;
  const along = lay.along;
  for (let i = 0; i <= fine; i++) {
    const q = (i / fine) * n,
      k = Math.min(n - 1, Math.floor(q)),
      f = q - k;
    const curve = (j) => {
      const [a, b, c, d] = [at(k - 1, j), at(k, j), at(k + 1, j), at(k + 2, j)];
      return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    };
    const slow = 0.5 * Math.sin(1.1 * q - 0.21 * time) + 0.25 * tideIn[1] * Math.sin(1.7 * q);
    knots[i].set(
      curve(0),
      curve(1) * (1 + 0.5 * form.tilt) + slow,
      curve(2) + 0.6 * Math.sin(0.9 * q + 0.13 * time),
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
}
lay.along = new Float32Array(knots.length);

function conduct(w, still) {
  const pace = still ? 0.45 : 1;
  const u = w.uniforms;
  let stage = 0,
    age = 0,
    bed = 0,
    speed = 0.6;
  const now = { along: 40 * w.rng(), spin: 6 * w.rng(), fork: 99, leave: 0, copies: 3.6, middle: 0 };
  const last = { ...now },
    out = { ...now };
  w.simulations.push((dt) => {
    Object.assign(last, now);
    const { punch } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    const peak = hit - bed > 0.13;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    const goal = 0.35 + 0.5 * w.meter.drive + 0.5 * punch[0];
    speed += (goal - speed) * -Math.expm1(-dt * 3);
    now.along += dt * speed * pace;
    now.spin += dt * 0.16 * pace;
    age += dt;
    const rare = u.omen.value.x > 0;
    if (stage === 0) {
      if (!rare && (age > 16 || (peak && age > (now.copies < 4 ? 7 : 11)))) {
        stage = 1;
        age = 0;
      }
    } else if (stage === 1) {
      // It comes from the far end and slows as it passes.
      const f = clamp(age / (still ? 12 : 8));
      now.fork = -behind - 10 + (long + 10) * (1 - f) ** 1.35;
      // Something rare is on its way: make room for it.
      if (f >= 1 && (rare || age > (still ? 15 : 11))) {
        stage = 2;
        age = 0;
      }
    } else {
      const f = clamp(age / (still ? 8 : 5));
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
    read(f) {
      for (const key in now) out[key] = mix(last[key], now[key], f);
      return out;
    },
  };
}
