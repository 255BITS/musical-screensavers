import * as T from 'three';
import { batch, scatter } from './stage.js';
import { TAU, clamp, smooth } from '../random.js';
import { uniform } from '../world.js';

// An orca, black and white like the keys. It leaps from one side of the piano
// to the other. The body is bent along the path of the leap.
const { sin, cos, sqrt, PI } = Math;
const long = 4.6,
  z0 = -0.2;

// s runs from the nose (0) to the flukes (1).
const girth = (s) =>
  0.62 *
    Math.pow(sin(PI * Math.pow(clamp(s * 0.985 + 0.012), 0.62)), 0.8) *
    (1 - 0.35 * smooth(0.55, 0.9, s)) +
  0.035;

function body() {
  const position = [],
    uv = [],
    normal = [],
    index = [];
  function patch(nu, nv, f) {
    const first = position.length / 3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv,
          e = 1e-3;
        const p = f(u, v);
        const a = new T.Vector3(...f(Math.min(1, u + e), v)).sub(new T.Vector3(...f(Math.max(0, u - e), v))),
          b = new T.Vector3(...f(u, Math.min(1, v + e))).sub(new T.Vector3(...f(u, Math.max(0, v - e))));
        a.cross(b).normalize();
        position.push(...p);
        normal.push(a.x, a.y, a.z);
        uv.push(u, v);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = first + j * (nu + 1) + i;
        index.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
      }
  }
  // x is the way along the body, y up, z across.
  patch(36, 60, (u, s) => {
    const r = girth(s),
      a = TAU * u;
    return [s, r * 0.98 * cos(a) + 0.04 * sin(PI * s), r * 0.86 * sin(a)];
  });
  // A fin is a thin leaf: from its root along the body to its tip.
  const fin = (root, wide, tip, thick, bend) => (u, v) => {
    const chord = wide * sqrt(Math.max(0, 1 - v ** 2.4)) * (1 - 0.25 * v);
    const a = TAU * u,
      x = root[0] + tip[0] * v + bend * v * v + (chord * 0.5 * cos(a)) / long;
    const t = thick * sin(a) * sqrt(Math.max(0, 1 - v * v));
    return tip[2]
      ? [x, root[1] + tip[1] * v + t, root[2] + tip[2] * v]
      : [x, root[1] + tip[1] * v, root[2] + t];
  };
  patch(14, 12, fin([0.42, 0.5, 0], 0.95, [0.05, 1.05, 0], 0.055, 0.06));
  for (const s of [-1, 1]) {
    patch(14, 10, fin([0.26, -0.3, 0.3 * s], 0.72, [0.09, -0.42, 0.85 * s], 0.06, 0.03));
    patch(14, 10, fin([0.965, 0.02, 0.0], 0.5, [0.045, 0.03, 0.92 * s], 0.04, 0.035));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// The path of the leap at q: x, y. Below 0 and above 1 it is under water.
const span = 7.6,
  peak = 5.3;
const pathGLSL = /* glsl */ `
  uniform vec4 leap,entry,flight_;
  vec2 path(float q){return vec2(flight_.y*(q*2.-1.)*${span.toFixed(1)},sea+${peak.toFixed(1)}*4.*q*(1.-q));}
`;

export function orca(w, water, shading) {
  const u = w.uniforms;
  // leap, entry: where it broke the water, and how long ago.
  Object.assign(u, {
    leap: uniform(new T.Vector4(0, 0, -1, 0)),
    entry: uniform(new T.Vector4(0, 0, -1, 0)),
    flight_: uniform(new T.Vector4(-1, 1, 0, 0)),
  });
  const mesh = batch(
    w,
    body(),
    1,
    /* glsl */ `
    float s=position.x,dir=flight_.y;
    // The tail strikes once on the way up and once on the way down.
    float q=flight_.x-s*.2;
    vec2 c=path(q),d=normalize(path(q+.01)-path(q-.01));
    vec2 up=vec2(-d.y,d.x)*dir;
    float strike_=.22*smoothstep(.55,1.,s)*sin(9.*flight_.x+.6);
    float roll=.35*sin(3.1*flight_.x);
    vec2 across=turn(roll)*vec2(position.y+strike_,position.z);
    p=vec3(c+up*across.x,${z0.toFixed(1)}+across.y);
    vec2 n=turn(roll)*normal.yz;
    facing=vec3(up*n.x-d*normal.x*.25,n.y);
    local=position;
  `,
    {
      code: `uniform float sea;${pathGLSL}varying vec3 facing,local;`,
      fragmentCode: `${shading}varying vec3 facing,local;uniform float sea;`,
      fragment: /* glsl */ `
    if(at.y<sea)discard;
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 q=local;
    q.x*=${long.toFixed(1)};
    vec3 base=vec3(.012,.013,.019);
    // White below, with a lobe that sweeps up the flank, and round the eye.
    float line=-.26+.1*sin(q.x*1.5)+.34*bell((q.x-3.05)*1.5)-.5*smoothstep(3.6,4.3,q.x);
    float belly=smoothstep(.02,-.02,q.y-line)*step(length(q.yz),.75)*step(abs(q.z),.56);
    float patch_=smoothstep(1.03,.97,length((q.xy-vec2(.78,.2)-vec2(0.,.12*(q.x-.78)))/vec2(.25,.095)))*step(.12,abs(q.z));
    float saddle=smoothstep(1.,.6,length((q.xy-vec2(2.42,.42))/vec2(.42,.16)))*step(q.y,.62);
    base=mix(base,vec3(.86,.88,.9),max(belly,patch_));
    base=mix(base,vec3(.2,.22,.26),saddle);
    vec3 c=enamel(base,n,v,at)*1.05;
    c+=vec3(.7,.85,1.)*.1*pow(noise(vec2(q.x*7.,atan(q.z,q.y)*5.-3.*swift)),6.);
    float eye=length(q.xy-vec2(.53,.07));
    c=mix(c,vec3(.002),smoothstep(.034,.026,eye)*step(.2,abs(q.z)));
    c+=vec3(1.)*smoothstep(.01,.006,length(q.xy-vec2(.52,.08)))*step(.2,abs(q.z));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // Water that it throws up, and that runs off it.
  scatter(
    w,
    2600,
    /* glsl */ `
    bool out_=id<1000.,in_=id>=1000.&&id<2000.;
    vec3 h=vec3(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)));
    vec4 at_=out_?leap:entry;
    float t=at_.z-.35*h.z,big=in_?1.25:.9;
    if(id>=2000.){
      // Drops from the flanks.
      float s=h.x,q0=flight_.x-s*.2,fall=fract(h.y+1.1*swift);
      vec2 c=path(q0-.05*fall);
      p=vec3(c.x,c.y-.3-1.7*fall*fall,${z0.toFixed(1)}+.7*(h.z-.5));
      alpha=step(0.,q0)*step(q0,1.)*(1.-fall)*.7*step(sea,p.y);
      size=.035;
    }else{
      float a=tau*h.x,r=(.35+1.25*h.y)*big;
      float v0=(2.4+3.9*h.z*(1.-.6*h.y))*big;
      p=vec3(at_.x+cos(a)*r*t*1.35,sea+v0*t-3.9*t*t,at_.y+sin(a)*r*t*.9);
      alpha=step(0.,t)*step(sea,p.y)*exp(-.7*max(0.,t));
      size=.045+.05*fract(id*.193);
    }
    paint=mix(vec3(.75,.9,1.),dye[0],.2);
    if(flight_.x<-.5&&entry.z<0.)alpha=0.;
  `,
    { code: `uniform float sea;${pathGLSL}`, order: 7 },
  );
  let count = 0,
    side = w.design[6] > 0 ? 1 : -1;
  return (omen) => {
    const { y: age, z: serial } = omen;
    if (serial !== count) {
      count = serial;
      side = -side;
    }
    const q = (age - 0.7) / 3.1;
    const flying = age >= 0;
    mesh.visible = flying && q > -0.1 && q < 1.4;
    u.flight_.value.set(flying ? q : -1, side, 0, 0);
    u.leap.value.set(-side * span, z0, flying ? age - 0.7 : -1, 0);
    u.entry.value.set(side * span, z0, flying ? age - 3.8 : -1, 0);
    if (!flying) return null;
    const c = clamp(q - 0.08);
    return {
      show: smooth(0, 1.1, age) * (1 - smooth(4.9, 7, age)),
      at: [side * (2 * c - 1) * span, water + peak * 4 * c * (1 - c)],
    };
  };
}
