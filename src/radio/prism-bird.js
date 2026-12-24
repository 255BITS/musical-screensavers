import * as T from 'three';
import { mix } from '../random.js';
import { WINGBEAT_GLSL } from './wingbeat.js';

// A white dove, feather by feather. It looks along +x with its wings spread flat;
// the shader beats them. part: 0 the body, 1 a wing, 2 the tail. plume: across a
// feather, along it, a number of its own.
const arm = [
  [0.15, 0.06],
  [0.07, 0.24],
  [0.19, 0.46],
  [0.1, 0.68],
];
const along = (u) => {
  const s = Math.min(2.999, u * 3),
    i = Math.floor(s),
    f = s - i;
  return [mix(arm[i][0], arm[i + 1][0], f), mix(arm[i][1], arm[i + 1][1], f)];
};

class Mesh {
  position = [];
  normal = [];
  part = [];
  plume = [];
  index = [];
  put(p, n, part, plume) {
    this.position.push(...p);
    this.normal.push(...n);
    this.part.push(part);
    this.plume.push(...plume);
  }
  strip(rows, across) {
    const from = this.position.length / 3 - rows * across;
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < across - 1; i++) {
        const k = from + j * across + i;
        this.index.push(k, k + 1, k + across, k + 1, k + across + 1, k + across);
      }
  }
  // Sections: x, height of the middle, half width, half height.
  body(sections, round) {
    for (const [x, y, wide, tall] of sections)
      for (let i = 0; i <= round; i++) {
        const a = (i / round) * 2 * Math.PI;
        this.put([x, y + tall * Math.sin(a), wide * Math.cos(a)], [0, Math.sin(a), Math.cos(a)], 0, [
          i / round,
          x,
          0,
        ]);
      }
    this.strip(sections.length, round + 1);
  }
  feather([x, z], angle, long, wide, high, part, side, own, steps = 5) {
    let a = angle,
      px = x,
      pz = z;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        dx = -Math.cos(a),
        dz = Math.sin(a);
      const w = wide * (0.55 + 0.45 * Math.min(1, 3 * t));
      for (const s of [-1, 1])
        this.put([px - s * w * dz, high - 0.012 * t, side * (pz + s * w * dx)], [0, 1, 0], part, [s, t, own]);
      px += (long / steps) * dx;
      pz += (long / steps) * dz;
      a -= part === 1 ? 0.05 : 0;
    }
    this.strip(steps + 1, 2);
  }
  done() {
    const g = new T.BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['part', 1],
      ['plume', 3],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(this[name], size));
    g.setIndex(this.index);
    return g;
  }
}

export function dove() {
  const m = new Mesh();
  m.body(
    [
      [0.545, 0.03, 0.001, 0.001],
      [0.52, 0.037, 0.011, 0.011],
      [0.485, 0.046, 0.019, 0.021],
      [0.475, 0.05, 0.033, 0.036],
      [0.445, 0.058, 0.055, 0.058],
      [0.4, 0.064, 0.068, 0.07],
      [0.35, 0.058, 0.068, 0.073],
      [0.29, 0.04, 0.07, 0.076],
      [0.22, 0.018, 0.09, 0.095],
      [0.13, -0.002, 0.113, 0.118],
      [0.02, -0.014, 0.123, 0.126],
      [-0.1, -0.012, 0.112, 0.112],
      [-0.22, 0, 0.083, 0.08],
      [-0.33, 0.012, 0.05, 0.045],
      [-0.42, 0.016, 0.02, 0.018],
    ],
    20,
  );
  // Two feet, that are only out when it sits.
  for (const side of [1, -1]) {
    for (const [x, y, z] of [
      [0.03, -0.09, 0.034],
      [0.03, -0.21, 0.034],
    ])
      for (const s of [-1, 1]) m.put([x + 0.007 * s, y, side * z], [0, 0, side], 3, [0, 0.52, 0]);
    m.strip(2, 2);
    for (const x of [-0.02, 0.09])
      for (const s of [-1, 1]) m.put([x, -0.21, side * (0.034 + 0.012 * s)], [0, 1, 0], 3, [0, 0.52, 0]);
    m.strip(2, 2);
  }
  for (let i = 0; i < 11; i++) {
    const s = i / 5 - 1;
    m.feather(
      [-0.29, 0.03 * s],
      0.42 * s,
      0.4 - 0.05 * s * s,
      0.043,
      0.012 - 0.006 * Math.abs(s),
      2,
      1,
      i / 11,
    );
  }
  for (const side of [1, -1]) {
    const row = (n, from, to, high, shape) => {
      for (let i = 0; i < n; i++) {
        const u = mix(from, to, i / (n - 1));
        const [angle, long, wide] = shape(u, i / (n - 1));
        m.feather(along(u), angle, long, wide, high + 0.0012 * i, 1, side, (i * 0.618) % 1);
      }
    };
    row(11, 0.02, 0.62, 0.02, (u, k) => [mix(0.02, 0.5, k), mix(0.3, 0.36, k), 0.043]);
    row(10, 0.66, 1, 0.014, (u, k) => [mix(0.55, 1.32, k), 0.4 + 0.17 * Math.sin(0.4 + 2.1 * k), 0.036]);
    row(14, 0, 0.98, 0.038, (u, k) => [mix(0.05, 1.05, k * k), mix(0.19, 0.24, k), 0.036]);
    row(16, 0, 0.98, 0.05, (u, k) => [mix(0.1, 0.95, k * k), 0.12, 0.028]);
    row(18, 0, 0.99, 0.058, (u, k) => [mix(0.3, 1, k * k), 0.06, 0.022]);
  }
  return m.done();
}

// The same bird from far away.
export function mote() {
  const m = new Mesh();
  m.body(
    [
      [0.54, 0.03, 0.002, 0.002],
      [0.43, 0.05, 0.05, 0.05],
      [0.1, 0, 0.1, 0.1],
      [-0.3, 0, 0.04, 0.03],
    ],
    5,
  );
  m.feather([-0.25, 0], 0, 0.42, 0.13, 0, 2, 1, 0, 1);
  for (const side of [1, -1]) {
    const edge = [
      [0.17, -0.2, 0.04],
      [0.12, -0.26, 0.24],
      [0.21, -0.2, 0.46],
      [0.12, -0.24, 0.72],
      [-0.22, -0.3, 1.0],
    ];
    edge.forEach(([lead, trail, z], j) => {
      m.put([lead, 0.02, side * z], [0, 1, 0], 1, [0.4, j / 4, 0]);
      m.put([trail, 0.01, side * z], [0, 1, 0], 1, [-0.4, j / 4, 0]);
    });
    m.strip(edge.length, 2);
  }
  return m.done();
}

export const flight = /* glsl */ `
attribute float part;
attribute vec3 plume;
varying vec3 face,feather;
varying vec4 tint;
varying float piece,eyeOn;
uniform highp sampler2D doveBeats;
${WINGBEAT_GLSL}
// The stroke, the folding wrist and the rise of the body with each beat are one
// recorded dove's, painted by the network (training/wings.md). phase is in
// radians, one turn a beat from the top of the stroke. power 0 glides. fold: 1 sits.
vec3 limb(int bird,float phase,float power,float fold,out vec3 n){
  float beats=phase/6.2831853;
  Wing now=wingbeat(doveBeats,bird,beats,1.-power),late=wingbeat(doveBeats,bird,beats-.11,1.-power);
  float stroke=atan(now.span.z,now.span.y),lag=atan(late.span.z,late.span.y);
  vec3 q=position;
  n=normal;
  float sg=q.z<0.?-1.:1.,d=abs(q.z);
  if(part>.5&&part<1.5){
    float a1=.12+.95*stroke,a2=a1-.12+.9*(lag-stroke);
    float up_=sat((1.-now.fold)*3.5);
    float in_=min(d,.42),out_=max(d-.42,0.);
    vec3 w=vec3(q.x-.45*up_*d*d+.22*d*now.span.x,q.y+in_*sin(a1)+out_*sin(a2),(in_*cos(a1)+out_*cos(a2))*(1.-.14*up_));
    float a=d<.42?a1:a2;
    n=vec3(0.,cos(a),-sg*sin(a));
    // Closed, it lies along the back.
    vec3 c=vec3(.17-.74*d+.25*min(0.,q.x)*(1.-.6*d),.085-.12*d+.34*(q.x-.1)*(1.-.75*min(1.,d)),.088+.03*(1.-d)+.22*(q.y-.02));
    c.z*=smoothstep(-.75,-.2,c.x)*.65+.35;
    w=mix(w,c,fold);
    n=normalize(mix(n,vec3(0.,.35,sg),fold));
    q=vec3(w.x,w.y,sg*w.z);
  }else if(part>2.5){
    q.y=mix(-.05,q.y,smoothstep(.6,1.,fold));
  }else if(part>1.5){
    q.z*=mix(1.,.45,fold)*(1.+.3*power*max(0.,-stroke));
    q.y+=(q.x+.29)*(.2*power*lag-.12*fold);
  }
  // Lifted and driven on by the stroke; the head rides steadier than the body.
  float free=1.-fold;
  q.y+=1.8*now.rise*free*mix(1.,.3,smoothstep(.2,.45,q.x));
  q.x+=1.4*now.surge*free;
  return q;
}
// Set it in the world: where it looks, how it leans.
void pose(inout vec3 q,inout vec3 n,vec3 ahead,float roll){
  vec3 up_=normalize(vec3(0.,1.,0.)-ahead*ahead.y+vec3(0.,1e-3,0.)),side=cross(ahead,up_);
  float c=cos(roll),s=sin(roll);
  vec3 u=up_*c+side*s,v=side*c-up_*s;
  q=ahead*q.x+u*q.y+v*q.z;
  n=ahead*n.x+u*n.y+v*n.z;
}
`;

// Plumage lit by one lamp above, and a little light of its own.
export const plumage = /* glsl */ `
varying vec3 face,feather;
varying vec4 tint;
varying float piece,eyeOn;
vec3 bird(vec3 seen){
  vec3 n=normalize(face),v=normalize(cameraPosition-seen);
  if(dot(n,v)<0.)n=-n;
  float x=feather.x,t=feather.y;
  float shade=1.;
  if(piece>.5){
    // A round tip, a shaft, fine barbs, and the shadow of the next feather.
    if(t>.72&&abs(x)>sqrt(max(0.,1.-sq((t-.72)/.28))))discard;
    float fine=smoothstep(.5,.1,fwidth(t*46.+abs(x)*9.));
    shade=mix(.5,1.06,smoothstep(-1.,.25,x))*(.8+.2*smoothstep(0.,.35,t));
    shade*=1.-.1*fine*(.5+.5*sin(290.*t+56.*abs(x)));
    shade*=1.-.22*bell(x*11.)*smoothstep(1.,.5,t);
    shade*=.94+.12*feather.z;
    shade+=.16*smoothstep(.7,1.,abs(x))*step(0.,x);
  }else{
    float down=noise(vec2(feather.x*46.,t*60.))*noise(vec2(feather.x*23.,t*24.));
    shade=.86+.24*down;
  }
  vec3 key=normalize(vec3(-.35,.85,.5));
  float lam=sat(dot(n,key)*.62+.38),edge=pow(1.-sat(dot(n,v)),3.);
  vec3 c=tint.rgb*shade*(.2+.72*lam)*mix(vec3(.7,.8,1.),vec3(1.05,1.,.93),lam)+tint.rgb*tint.rgb*.16;
  c+=mix(tint.rgb,vec3(1.),.5)*edge*.3;
  if(piece<.5){
    c=mix(c,mix(tint.rgb,vec3(1.,.62,.32),.55)*(.25+.5*lam),smoothstep(.468,.484,t));
    c=mix(c,vec3(.004),smoothstep(.0165,.0145,eyeOn));
    c+=.9*smoothstep(.006,.003,abs(eyeOn-.007))*step(.55,n.y+.4);
  }
  return c;
}
`;
