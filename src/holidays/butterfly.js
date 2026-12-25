// The butterfly of the holiday scenes: its mesh, the way it is posed and how its
// wings are painted. Where it flies is in src/radio/flutter.js, and how its wings
// beat in src/radio/wingbeat.js. Both are painted by networks of recorded ones.
import * as T from 'three';
import { wingbeats } from '../radio/fliers.js';
import { TAU } from '../random.js';
import { uniform } from '../world.js';

const { sin, cos, atan2, PI } = Math;

// Two wings that fold along the body, the body, and a pair of feelers. The nose
// is at +y and the back at +z.
export function insect() {
  const at = [],
    tri = [],
    n = 7;
  const add = (x, y, z, part) => at.push(x, y, z, part);
  for (const s of [-1, 1]) {
    const first = at.length / 4;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) add((s * i) / n, (2 * j) / n - 1, 0, 0);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = first + j * (n + 1) + i;
        tri.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
      }
  }
  const first = at.length / 4,
    girth = [0, 0.022, 0.04, 0.046, 0.034, 0.052, 0.058, 0.04, 0.05, 0.044, 0];
  girth.forEach((r, j) => {
    for (let i = 0; i < 8; i++)
      add(r * cos((TAU * i) / 8), -0.5 + 0.092 * j, r * sin((TAU * i) / 8), 1 + j / 20);
  });
  for (let j = 0; j < girth.length - 1; j++)
    for (let i = 0; i < 8; i++) {
      const a = first + 8 * j + i,
        b = first + 8 * j + ((i + 1) % 8);
      tri.push(a, b, a + 8, b, b + 8, a + 8);
    }
  for (const s of [-1, 1]) {
    const k = at.length / 4;
    for (let j = 0; j <= 6; j++) {
      const u = j / 6,
        wide = u > 0.9 ? 0.026 : 0.009;
      const x = s * (0.02 + 0.24 * u ** 1.4),
        y = 0.4 + 0.34 * u;
      add(x - wide, y, 0.05 * u, 1);
      add(x + wide, y, 0.05 * u, 1);
      if (j < 6)
        tri.push(k + 2 * j, k + 2 * j + 1, k + 2 * j + 2, k + 2 * j + 1, k + 2 * j + 3, k + 2 * j + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  g.setAttribute('point', new T.Float32BufferAttribute(at, 4));
  g.setIndex(tri);
  return g;
}

// spot: place and size. turn: about the upright, nose up less a quarter turn,
// round in the picture, about the body. fold: the wing at its root and at its
// tip, how far it is swung forward, and how much the belly hangs in the beat.
export const bodyGLSL = (count) => /* glsl */ `
attribute vec4 point;
uniform vec4 spot[${count}],turn[${count}],fold[${count}];
mat2 about(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 poised(int id,float flat_){
  vec4 r=turn[id],f=fold[id];
  vec3 p=point.xyz;
  if(point.w<.5){
    // A wing is a sail: its tip comes after its root and it bellies between.
    float out_=abs(p.x),side=p.x<0.?-1.:1.;
    p.y+=f.z*out_;
    float a=mix(f.x,f.y,out_)-.12*out_*sin(f.x);
    p=vec3(side*out_*cos(a),p.y,out_*sin(a));
  }else{
    // the rear of the body swings under it
    float rear=max(0.,.1-p.y);
    p.z-=f.w*rear;
  }
  p.z*=flat_;
  p.zx=about(r.w)*p.zx;
  p.xy=about(r.z)*p.xy;
  p.yz=about(r.y)*p.yz;
  p.zx=about(r.x)*p.zx;
  return p*spot[id].w;
}`;

// The color of a wing at st (across, along, part), and how much of it is there.
// How far the edge of a wing is from its root, in every direction. The veins run
// out from the root, and all markings follow that measure.
export const wingGLSL = /* glsl */ `
float lobe(float a,float to,float wide,float p){
  return pow(max(0.,1.-pow(abs(a-to)/wide,p)),.55);
}
vec4 wingAt(vec3 st,vec3 ink){
  float a=1.;
  vec3 c=vec3(.035,.022,.03);
  if(st.z<.5){
    vec2 q=vec2(abs(st.x),st.y-.06);
    float angle=atan(q.y,q.x),r=length(q);
    float fore=1.12*lobe(angle,.72,.80,2.4),hind=.86*lobe(angle,-.62,.86,2.2);
    fore*=1.+.02*cos(angle*26.);
    hind*=1.+.045*cos(angle*17.+.6);
    bool front=fore>hind;
    float reach=max(fore,hind),u=r/max(reach,.001);
    a=smoothstep(0.,1.5*fwidth(u)+.001,1.-u);
    float cell=angle*(front?8.2:6.6)+(front?.35:.1),vein=abs(fract(cell)-.5);
    float line=smoothstep(.011,.004,(.5-vein)*r/(front?8.2:6.6));
    vec3 wing=mix(ink*1.35,ink*vec3(1.1,.60,.50),smoothstep(.15,.85,u));
    wing=mix(wing,vec3(1.,.93,.78),.20*smoothstep(.34,.0,abs(u-.62))*(.4+.6*smoothstep(.5,.1,vein)));
    // A dark margin that dips between the veins, with a row of pale spots.
    float hem=smoothstep(.70,.80,u+.09*smoothstep(.2,.5,vein));
    if(front)hem=max(hem,smoothstep(.55,.72,u)*smoothstep(1.02,1.30,angle));
    float dots=smoothstep(.12,.06,length(vec2((vein)*.42,(u-.885)*1.2)));
    c=mix(wing,vec3(.045,.028,.05),max(hem,.8*line));
    c=mix(c,vec3(1.,.95,.86),dots*step(.3,hem));
    c=mix(c,c*.35,smoothstep(.16,.02,abs(st.x))*.8);
  }
  return vec4(c,a);
}`;

// The painted beat of one butterfly, as the angles of a wing.
export class Wings {
  constructor(w, seed = 3) {
    this.beat = wingbeats(w).beat('butterfly', { seed });
    this.row = new Float32Array(12);
    this.near = new Float32Array(12);
    // the moment of the stroke with the wings highest
    let best = -Infinity;
    for (let k = -8; k <= 8; k++) {
      const s = this.stroke(k / 64);
      if (s > best) [best, this.top] = [s, k / 64];
    }
  }
  stroke(phase, row = this.near) {
    this.beat.read(phase, row);
    return atan2(row[2], row[1]);
  }
  // A flight counts the way down from 0 to .5 and the way up from .5 to 1. The
  // recorded butterfly takes longer over the one than the other.
  at(phase) {
    const { share } = this.beat;
    return this.top + (phase < 0.5 ? 2 * share * phase : share + (2 * phase - 1) * (1 - share));
  }
  // The pose of a flight: [root, tip, sweep, hang] and the pitch of the body.
  pose(fly) {
    const phase = this.at(fly.phase),
      { row } = this;
    let root = this.stroke(phase, row),
      tip = this.stroke(phase - 0.07),
      sweep = row[0] - 0.45,
      pitch = row[9];
    if (fly.sat >= 0 && fly.phase === 0) {
      // Shut over its back, and spread half way through the same stroke.
      const wide = this.stroke(this.at(0.31 * fly.open));
      root = tip = wide + (1 - Math.min(1, 3 * fly.open)) * (1.47 - wide);
      sweep = -0.1;
      pitch = 0.1;
    }
    return { root, tip, sweep: 0.45 * sweep, pitch };
  }
}

// The uniforms for so many of them, and how a flight is put into them.
export class Poses {
  constructor(count) {
    const four = () => Array.from({ length: count }, () => new T.Vector4());
    this.spot = four();
    this.turn = four();
    this.fold = four();
    this.uniforms = { spot: uniform(this.spot), turn: uniform(this.turn), fold: uniform(this.fold) };
  }
  put(i, fly, wings, size) {
    const { root, tip, sweep, pitch } = wings.pose(fly),
      up = 0.8 * fly.pitch + pitch;
    // the body hangs over its feet and sinks on them
    this.spot[i].set(fly.p[0], fly.p[1] + size * 0.14 * fly.hold * (1 - fly.give), fly.p[2], size);
    this.turn[i].set(fly.yaw - PI / 2, up - PI / 2, 0, -fly.bank);
    this.fold[i].set(root, tip, sweep, fly.sat >= 0 ? 0.25 : 0.45 * pitch + 0.1);
  }
  hide(i) {
    this.spot[i].set(0, -99, 0, 0);
  }
}
