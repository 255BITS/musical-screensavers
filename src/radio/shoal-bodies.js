import * as T from 'three';
import { stations as whale } from './pelagic-bodies.js';

// A reef fish and a shark. Each looks along +x, is about two units long
// and is a function of two numbers, so that a mesh and a school of small fish
// can both take its shape. Stations: x, back, belly, half width.
const goldfish = [
  [1.0, 0.0, 0.0, 0.0],
  [0.975, 0.07, -0.075, 0.05],
  [0.89, 0.165, -0.15, 0.105],
  [0.76, 0.275, -0.235, 0.155],
  [0.57, 0.375, -0.33, 0.195],
  [0.32, 0.43, -0.4, 0.215],
  [0.05, 0.415, -0.4, 0.2],
  [-0.2, 0.335, -0.335, 0.165],
  [-0.42, 0.235, -0.24, 0.12],
  [-0.6, 0.155, -0.16, 0.078],
  [-0.72, 0.112, -0.115, 0.05],
  [-0.8, 0.1, -0.1, 0.035],
  [-0.85, 0.1, -0.1, 0.02],
];
const shark = [
  [1.27, 0.012, 0.0, 0.0],
  [1.22, 0.042, -0.022, 0.045],
  [1.1, 0.084, -0.062, 0.1],
  [0.9, 0.15, -0.165, 0.165],
  [0.66, 0.225, -0.245, 0.215],
  [0.36, 0.285, -0.285, 0.238],
  [0.04, 0.282, -0.268, 0.226],
  [-0.3, 0.222, -0.205, 0.178],
  [-0.62, 0.148, -0.135, 0.116],
  [-0.88, 0.092, -0.085, 0.068],
  [-1.04, 0.064, -0.06, 0.046],
  [-1.12, 0.056, -0.05, 0.036],
  [-1.18, 0.05, -0.045, 0.02],
];
// Fins: the front and the back end of the root, then of the edge. Last numbers:
// how deep the edge is forked, how much it waves. And its small fish: rays, rows.
const mirrored = ([a, b, c, d, plan]) => {
  const flip = ([x, y, z, k]) => [x, y, -z, k];
  return [flip(a), flip(b), flip(c), flip(d), plan];
};
const breast = [
  [0.44, -0.08, 0.17, 0],
  [0.36, -0.2, 0.17, 0],
  [0.04, 0.0, 0.5, 0.09],
  [0.02, -0.42, 0.42, 0],
  [10, 6],
];
const hip = [
  [0.2, -0.36, 0.05, 0],
  [0.04, -0.36, 0.05, 0],
  [-0.08, -0.68, 0.16, 0.05],
  [-0.2, -0.56, 0.12, 0],
  [5, 5],
];
const wing = [
  [0.54, -0.15, 0.17, 0],
  [0.2, -0.17, 0.17, 0],
  [0.0, -0.38, 0.78, 0.05],
  [-0.08, -0.37, 0.75, 0],
  [8, 6],
];
const keel = [
  [-0.36, -0.16, 0.06, 0],
  [-0.54, -0.13, 0.05, 0],
  [-0.6, -0.32, 0.2, 0.01],
  [-0.64, -0.31, 0.19, 0],
  [4, 4],
];
export const fins = [
  [
    [-0.76, 0.09, 0, 0.36],
    [-0.76, -0.09, 0, 0],
    [-1.3, 0.56, 0, 0.12],
    [-1.24, -0.5, 0, 0],
    [20, 12],
  ],
  [
    [0.46, 0.36, 0, 0],
    [-0.46, 0.19, 0, 0],
    [0.12, 0.74, 0, 0.05],
    [-0.78, 0.44, 0, 0],
    [16, 10],
  ],
  [
    [-0.12, -0.32, 0, 0],
    [-0.52, -0.17, 0, 0],
    [-0.36, -0.64, 0, 0.05],
    [-0.8, -0.36, 0, 0],
    [10, 7],
  ],
  breast,
  mirrored(breast),
  hip,
  mirrored(hip),
  [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [1, 0],
  ],
  [
    [0.3, 0.25, 0, 0],
    [-0.2, 0.2, 0, 0],
    [-0.2, 0.74, 0, 0.01],
    [-0.32, 0.7, 0, 0],
    [8, 8],
  ],
  [
    [-0.94, 0.07, 0, 0],
    [-1.24, -0.02, 0, 0],
    [-1.56, 0.6, 0, 0.02],
    [-1.68, 0.56, 0, 0],
    [8, 9],
  ],
  [
    [-0.98, -0.05, 0, 0],
    [-1.24, 0.01, 0, 0],
    [-1.38, -0.42, 0, 0.02],
    [-1.49, -0.38, 0, 0],
    [8, 6],
  ],
  wing,
  mirrored(wing),
  [
    [-0.62, 0.13, 0, 0],
    [-0.78, 0.1, 0, 0],
    [-0.86, 0.25, 0, 0],
    [-0.9, 0.24, 0, 0],
    [4, 2],
  ],
  keel,
  mirrored(keel),
];
// Two shoals, and both can close up into a shark: so many on the skin of the
// body, the others in the fins.
export const crowd = [1500, 1140].map((skin) => ({
  skin,
  all: skin + fins.slice(8).reduce((sum, [, , , , [a, b]]) => sum + a * b, 0),
}));
// The sea monster along its spine, from the nose to the tail: how thick it is.
export const girths = [0.13, 0.36, 0.3, 0.21, 0.24, 0.34, 0.62, 0.7, 0.56, 0.4, 0.24, 0.05];

// Where along the body the small fish go, so that they lie equally dense.
const steps = 32;
function spread(stations, long, girth) {
  const at = (t) => {
    const x = Math.min(t, 0.9999) * (stations.length - 1),
      i = Math.floor(x);
    return stations[i].map((v, k) => v + (x - i) * (stations[i + 1][k] - v));
  };
  const n = 600,
    sum = [0];
  for (let i = 0; i < n; i++) {
    const a = at(i / n),
      b = at((i + 1) / n);
    sum.push(sum[i] + (girth(a) + 0.03) * Math.hypot(a[long] - b[long], (girth(a) - girth(b)) / 4));
  }
  const table = [];
  for (let k = 0, i = 0; k <= steps; k++) {
    while (i < n - 1 && sum[i + 1] < (k / steps) * sum[n]) i++;
    table.push((i + ((k / steps) * sum[n] - sum[i]) / (sum[i + 1] - sum[i])) / n);
  }
  return table;
}

export function bodies(u) {
  const list = (rows) => ({ value: rows.map((row) => new T.Vector4(...row)) });
  u.outline = list([...goldfish, ...shark]);
  u.stations = list(whale);
  u.fin0 = list(fins.map((f) => f[0]));
  u.fin1 = list(fins.map((f) => f[1]));
  u.fin2 = list(fins.map((f) => f[2]));
  u.fin3 = list(fins.map((f) => f[3]));
  // First small fish of each fin, rays, rows.
  let next = 0;
  u.finPlan = list(
    fins.map(([, , , , [rays, rows]], i) => {
      if (i === 8) next = 0;
      const row = [next, rays, rows, 0];
      next += rays * rows;
      return row;
    }),
  );
  const girth = (s) => s[1] - s[2] + 2 * s[3];
  u.spread = {
    value: Float32Array.from([
      ...spread(goldfish, 0, girth),
      ...spread(shark, 0, girth),
      ...spread(whale, 0, (s) => s[1] + Math.abs(s[2]) + 2 * s[3]),
      ...spread(
        girths.map((r, i) => [i, r]),
        0,
        (s) => s[1],
      ),
    ]),
  };
}

export const bodiesGLSL = /* glsl */ `
uniform vec4 outline[26],fin0[16],fin1[16],fin2[16],fin3[16],finPlan[16];
uniform float spread[132];
// Of each animal: place; yaw, pitch, roll, open mouth; size, stroke, how strong
// it swims, bend. 0 the golden shark, 1 the gray one, 2 and 3 the two odd ones, 4 the whale.
uniform vec4 seat[5],way[5],how[5];
uniform vec4 acts; // gold gathered, gray shark come apart, sea monster, whale
uniform vec4 spine[12];
uniform float currentSide;

// The sea monster: around it by a, along it by t. Its spine lies in one plane.
vec3 wormAt(float a,float t,out vec3 along_,out vec3 out_){
  float x=clamp(t,0.,.9999)*11.;
  int i=int(x);
  float f=x-float(i);
  vec4 a0=spine[max(i-1,0)],b=spine[i],c=spine[i+1],d=spine[min(i+2,11)];
  vec4 r=b+.5*f*(c-a0+f*(2.*a0-5.*b+4.*c-d+f*(3.*(b-c)+d-a0)));
  vec3 g=.5*(c-a0).xyz+f*(2.*a0-5.*b+4.*c-d).xyz+1.5*f*f*(3.*(b-c)+d-a0).xyz;
  along_=normalize(g+vec3(1e-5,0.,0.));
  vec3 up=normalize(vec3(-along_.y,along_.x,0.)+1e-5);
  up*=currentSide;
  out_=normalize(cos(a)*vec3(0.,0.,1.)+sin(a)*up);
  return r.xyz+max(.01,r.w)*out_*vec3(1.,1.,.9);
}

vec4 hullAt(int kind,float t){
  float x=clamp(t,0.,.9999)*12.;
  int i=int(x),k=13*kind;
  float f=x-float(i);
  vec4 a=outline[k+max(i-1,0)],b=outline[k+i],c=outline[k+i+1],d=outline[k+min(i+2,12)];
  return b+.5*f*(c-a+f*(2.*a-5.*b+4.*c-d+f*(3.*(b-c)+d-a)));
}
vec3 bodyAt(int kind,float a,float t){
  vec4 r=hullAt(kind,t);
  float c=cos(a),s=sin(a);
  return vec3(r.x,s>0.?r.y*s:-r.z*s,r.w*sign(c)*pow(abs(c),.88));
}
float lengthwise(int kind,float k){
  float x=clamp(k,0.,.9999)*32.;
  int i=int(x);
  return mix(spread[33*kind+i],spread[33*kind+i+1],x-float(i));
}
vec2 hinge(int kind){return kind==0?vec2(.7,-.09):vec2(.72,-.12);}
float lipAt(int kind,float x){return kind==0?-.09+.27*(x-.7):-.12+.17*(x-.72);}
// upper: 1 for the upper jaw, 0 for the lower.
vec3 gapeAt(int kind,vec3 q,float gape,float upper){
  vec2 h=hinge(kind);
  float k=smoothstep(0.,.1,q.x-h.x);
  if(k<=0.||gape<=0.)return q;
  float skull=mix(1.,1.-smoothstep(.03,.17,q.y-lipAt(kind,q.x)),upper);
  q.xy=h+turn(gape*k*skull*mix(kind==0?-.55:-.8,kind==0?.26:.24,upper))*(q.xy-h);
  return q;
}
vec3 finAt(int f,float c,float s,float phase){
  vec3 tip=mix(fin2[f].xyz,fin3[f].xyz,c);
  tip.x+=fin0[f].w*(1.-sq(2.*c-1.))*smoothstep(0.,.5,s);
  vec3 p=mix(mix(fin0[f].xyz,fin1[f].xyz,c),tip,s);
  p.x+=.16*s*(1.-s)*length(tip-fin0[f].xyz)*(1.-c);
  float wave=fin2[f].w*s*s*sin(phase*.8-2.6*s+3.*c);
  if(abs(fin2[f].z)>.1)p.y+=1.6*wave;else p.z+=wave;
  return p;
}
vec3 swimming(int slot,vec3 q){
  vec4 h=how[slot];
  float back=max(0.,.75-q.x);
  q.z+=h.z*back*back*sin(h.y-2.1*back)+h.w*back*back;
  return q;
}
void frameOf(int slot,out vec3 f,out vec3 u,out vec3 s){
  vec3 w=way[slot].xyz;
  f=vec3(cos(w.x)*cos(w.y),sin(w.y),sin(w.x)*cos(w.y));
  s=normalize(cross(f,vec3(0.,1.,0.)));
  u=cross(s,f);
  vec3 s0=s;
  s=cos(w.z)*s0+sin(w.z)*u;
  u=cos(w.z)*u-sin(w.z)*s0;
}
vec3 toWorld(int slot,vec3 q){
  vec3 f,u,s;
  frameOf(slot,f,u,s);
  return seat[slot].xyz+how[slot].x*(f*q.x+u*q.y+s*q.z);
}
vec3 turned(int slot,vec3 q){
  vec3 f,u,s;
  frameOf(slot,f,u,s);
  return f*q.x+u*q.y+s*q.z;
}
vec3 wayOf(int slot){vec3 f,u,s;frameOf(slot,f,u,s);return f;}
// The shark comes apart from the tail to the nose.
float along(float x){return (x+1.7)/2.95;}
`;
