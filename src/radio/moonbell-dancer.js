import * as T from 'three';
import { sheet } from './stage.js';
import { normals } from './ocean.js';
import { clamp, mix, smooth } from '../random.js';

// The dancer that rises out of the crown of the bell, which is her gown. Her
// frame: x to her left, y up, z ahead, the waist at the origin and the radius of
// the bell as the unit.
export const crew = 7;

// Directions of upper arm, forearm and hand, then of thigh, shin and foot, for
// the side it is given and the other. bow: how far she leans to the front.
const arms = {
  crown: [
    [0.72, 0.62, 0.22],
    [-0.42, 0.9, 0.1],
    [-0.72, 0.62, 0.05],
  ],
  open: [
    [0.93, 0.02, 0.3],
    [0.9, 0.22, 0.3],
    [0.96, -0.02, 0.2],
  ],
  low: [
    [0.55, -0.78, 0.25],
    [-0.1, -0.82, 0.55],
    [-0.6, -0.5, 0.6],
  ],
  hold: [
    [0.62, -0.28, 0.68],
    [-0.62, 0.12, 0.72],
    [-0.9, 0.05, 0.3],
  ],
  ahead: [
    [0.42, 0.42, 0.82],
    [0.12, 0.5, 0.86],
    [0, 0.3, 0.95],
  ],
  behind: [
    [0.88, -0.12, -0.42],
    [0.86, 0.12, -0.46],
    [0.9, 0.2, -0.3],
  ],
  sweep: [
    [0.86, -0.48, -0.1],
    [0.9, -0.36, 0.2],
    [0.85, 0.1, 0.4],
  ],
};
const legs = {
  stand: [
    [0.03, -1, 0.02],
    [-0.06, -1, -0.02],
    [-0.03, -1, 0.05],
  ],
  step: [
    [0.2, -0.95, 0.24],
    [0.1, -0.98, -0.16],
    [0.05, -0.95, 0.3],
  ],
  passe: [
    [0.8, -0.38, 0.46],
    [-0.8, -0.58, -0.3],
    [-0.5, -0.85, 0],
  ],
  back: [
    [0.1, -0.5, -0.86],
    [0.04, -0.28, -0.95],
    [0, -0.1, -1],
  ],
  cross: [
    [0.02, -0.98, -0.2],
    [-0.16, -0.95, -0.25],
    [-0.1, -0.95, -0.1],
  ],
};
const poses = {
  open: ['open', 'open', 'stand', 'step', 0, 0],
  crown: ['crown', 'crown', 'stand', 'cross', -0.08, 0],
  turn: ['hold', 'hold', 'stand', 'passe', 0, 1],
  arabesque: ['ahead', 'behind', 'stand', 'back', 0.3, 0, 0.6],
  asking: ['crown', 'open', 'stand', 'step', -0.06, 0],
  curtsy: ['sweep', 'sweep', 'stand', 'cross', 0.42, 0],
  low: ['low', 'low', 'stand', 'step', 0.06, 0],
};
// A dance in phrases. Every step waits for its beat.
const dance = ['low', 'open', 'crown', 'turn', 'asking', 'arabesque', 'open', 'turn', 'crown', 'curtsy'];
const bones = { arm: [0.255, 0.235, 0.14], leg: [0.5, 0.5, 0.2] };

export class Dancer {
  constructor(hand) {
    this.hand = hand;
    // Twelve directions of three numbers and the bow.
    this.now = new Float32Array(37);
    this.speed = new Float32Array(37);
    this.goal = new Float32Array(37);
    this.angle = this.before = 0;
    this.rate = 0;
    this.points = Array.from({ length: 16 }, () => new T.Vector3());
    this.begin();
    this.now.set(this.goal);
  }
  begin() {
    this.index = 0;
    this.age = 0;
    this.aim('low');
  }
  aim(name) {
    const [left, right, still, free, bow, spin, lift = 0] = poses[name];
    // Change sides with every phrase.
    const swap = this.index % 2 === (this.hand > 0 ? 1 : 0);
    const four = swap
      ? [arms[right], arms[left], legs[free], legs[still]]
      : [arms[left], arms[right], legs[still], legs[free]];
    four.forEach((limb, i) =>
      limb.forEach(([x, y, z], j) => {
        this.goal.set([i % 2 ? -x : x, y, z], 9 * i + 3 * j);
      }),
    );
    this.goal[36] = bow;
    this.spin = spin;
    // How far the gown rises to make room for a leg.
    this.lift = lift;
  }
  step(dt, beat, energy, still) {
    this.age += dt;
    this.before = this.angle;
    const wait = this.spin ? 3.3 : 1.7;
    if (this.age > wait + 1.4 || (this.age > wait && beat)) {
      this.age = 0;
      this.index++;
      this.aim(dance[this.index % dance.length]);
    }
    // Limbs swing into place like something with a weight in the water. What
    // is further from the shoulder comes later.
    for (let i = 0; i < 37; i++) {
      const late = Math.floor(i / 3) % 3;
      const k = (i === 36 ? 9 : 17 - 4 * late) * (still ? 0.5 : 1);
      this.speed[i] += dt * (k * (this.goal[i] - this.now[i]) - 2 * 0.78 * Math.sqrt(k) * this.speed[i]);
      this.now[i] += dt * this.speed[i];
    }
    const pull = this.spin ? (still ? 1.2 : 5.4) * (1 - smooth(2.3, 3.4, this.age)) : 0;
    this.rate += (this.hand * (0.3 + pull + 0.25 * energy) - this.rate) * -Math.expm1(-dt * 2.2);
    this.angle += dt * this.rate;
  }
  // Joints: two arms and two legs of four points each.
  pose(fraction) {
    const { now, points } = this;
    const roots = [
      [0.128, 0.4, 0],
      [-0.128, 0.4, 0],
      [0.062, -0.07, 0],
      [-0.062, -0.07, 0],
    ];
    const bow = now[36];
    for (let i = 0; i < 4; i++) {
      const at = points[4 * i].set(...roots[i]);
      if (i < 2) lean(at, bow);
      let last = at;
      (i < 2 ? bones.arm : bones.leg).forEach((length, j) => {
        const p = points[4 * i + j + 1];
        p.set(now[9 * i + 3 * j], now[9 * i + 3 * j + 1], now[9 * i + 3 * j + 2]).normalize();
        p.multiplyScalar(length).add(last);
        last = p;
      });
    }
    return mix(this.before, this.angle, fraction);
  }
}
const lean = (p, bow) => {
  const k = clamp(p.y / 0.42, 0, 1.6);
  p.z += Math.sin(bow) * p.y * k;
  p.y -= (1 - Math.cos(bow)) * p.y * k;
};

const bodyGLSL = /* glsl */ `
uniform vec3 joints[16];
uniform vec2 carriage; // bow, tilt of the head
varying vec3 nrm;
varying vec3 seen;
flat varying int part;
vec3 leaning(vec3 p){
  float k=clamp(p.y/.42,0.,1.6),b=carriage.x;
  return p+vec3(0.,-(1.-cos(b))*p.y*k,sin(b)*p.y*k);
}
// Height, half width, half depth, forward.
vec4 trunk(int i){
  if(i<=0)return vec4(-.1,.128,.1,0.);
  if(i==1)return vec4(-.02,.088,.07,0.);
  if(i==2)return vec4(.05,.08,.062,0.);
  if(i==3)return vec4(.14,.098,.072,.004);
  if(i==4)return vec4(.225,.118,.09,.014);
  if(i==5)return vec4(.29,.121,.094,.018);
  if(i==6)return vec4(.355,.13,.07,.004);
  if(i==7)return vec4(.405,.128,.05,-.004);
  if(i==8)return vec4(.435,.075,.043,-.004);
  if(i==9)return vec4(.465,.041,.038,0.);
  if(i==10)return vec4(.52,.033,.034,.004);
  return vec4(.6,.034,.036,.012);
}
vec3 torso(float a,float t){
  float x=t*11.;
  int i=int(min(floor(x),10.));
  float f=x-float(i);
  vec4 p0=trunk(i-1),p1=trunk(i),p2=trunk(i+1),p3=trunk(i+2);
  vec4 r=p1+.5*f*(p2-p0+f*(2.*p0-5.*p1+4.*p2-p3+f*(3.*(p1-p2)+p3-p0)));
  return leaning(vec3(r.y*cos(a),r.x,r.z*sin(a)+r.w));
}
vec3 head(float a,float t){
  // A face with a chin, a brow and a nose, longer at the back.
  float b=pi*(t-.5);
  vec3 q=vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));
  float low=sat(-q.y);
  vec3 p=vec3(q.x*(.078-.03*low*low),q.y*.108,q.z*(q.z>0.?.084-.012*low:.094));
  p.z+=.012*low*step(0.,q.z);
  p.z+=.016*exp(-sq(q.x*8.))*exp(-sq((q.y+.12)*5.5))*step(0.,q.z);
  p.z-=.006*exp(-sq((q.y-.12)*8.))*step(0.,q.z);
  return p;
}
vec3 upper(vec3 p){
  // The head follows the neck and tilts.
  p.xy=turn(carriage.y)*p.xy;
  vec3 neck=leaning(vec3(0.,.56,.01));
  p.yz=turn(-.5*carriage.x)*p.yz;
  return neck+p+vec3(0.,.1,.014);
}
vec3 bezier(vec3 a,vec3 b,vec3 c,float t){return mix(mix(a,b,t),mix(b,c,t),t);}
vec3 spineOf(int limb,float t){
  vec3 a=joints[4*limb],b=joints[4*limb+1],c=joints[4*limb+2],d=joints[4*limb+3];
  // Rounded at the elbow and the wrist.
  float x=t*3.;
  if(x<1.35){float k=x/1.35;return bezier(a,b+.12*(b-mix(a,c,.5)),mix(b,c,.35),k);}
  if(x<1.75)return mix(b,c,x-1.);
  if(x<2.3)return bezier(mix(b,c,.75),c,mix(c,d,.3),(x-1.75)/.55);
  return mix(c,d,x-2.);
}
vec3 limbAt(int limb,float a,float t){
  vec3 c=spineOf(limb,t),f=normalize(spineOf(limb,min(1.,t+.02))-spineOf(limb,max(0.,t-.02)));
  vec3 s=normalize(cross(f,vec3(.02,.03,1.))),u=cross(s,f);
  float x=t*3.,r,flat_=1.;
  if(limb<2){
    r=mix(.041,.029,smoothstep(0.,1.,x))+.007*bell((x-1.25)*3.)-.011*smoothstep(1.4,2.,x);
    r=mix(r,.019*sqrt(max(0.,1.-pow(max(0.,x-2.),3.))),smoothstep(1.9,2.3,x));
    flat_=mix(1.,.45,smoothstep(2.,2.4,x));
  }else{
    r=mix(.083,.041,smoothstep(0.,1.,x))+.013*bell((x-1.32)*3.2)-.017*smoothstep(1.4,2.,x);
    r=mix(r,.027*sqrt(max(0.,1.-pow(max(0.,x-2.),4.))),smoothstep(2.,2.35,x));
  }
  return c+r*(s*cos(a)+u*sin(a)*flat_);
}
vec3 bodyAt(int n,vec2 uv){
  float a=tau*fract(uv.x);
  if(n==0)return torso(a,uv.y);
  if(n==1)return upper(head(a,uv.y));
  if(n==2){
    // Her hair is put up in a knot.
    float b=pi*(uv.y-.5);
    return upper(vec3(0.,.075,-.092)+.046*vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a))*(1.+.05*sin(3.*a+9.*uv.y)));
  }
  return limbAt(n-3,a,uv.y);
}
`;

export function figure(w, pose) {
  const parts = 7;
  sheet(
    w,
    crew * parts,
    26,
    56,
    /* glsl */ `
    part=idx%${parts};
    animal(idx/${parts});
    vec2 g=vec2(st.x,clamp(st.y,.004,.996));
    vec3 q=bodyAt(part,g);
    vec3 a=bodyAt(part,g+vec2(.004,0.))-q,b=bodyAt(part,g+vec2(0.,g.y>.98?-.004:.004))-q;
    nrm=cross(a,b)*(g.y>.98?-1.:1.);
    // She grows out of the crown.
    float out_=smoothstep(.15,.92,gown);
    vec3 seed=vec3(q.xz*.12,0.).xzy+vec3(0.,.02,0.);
    q=mix(seed,q,out_);
    seen=part==1?head(tau*st.x,g.y):bodyAt(part,g);
    p=place(q);
    nrm=place(q+normalize(nrm+1e-9)*.01)-p;
    paint=vec3(st,out_);
    alpha=float(idx/${parts});
    if(gown<.02)p=vec3(0.,0.,1e5);
  `,
    {
      code: pose + bodyGLSL,
      fragmentCode: /* glsl */ `
      varying vec3 nrm;
      varying vec3 seen;
      flat varying int part;
      ${normals}
    `,
      order: 1,
      fragment: /* glsl */ `
      vec3 n=normalize(nrm),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float rim=pow(1.-sat(dot(n,v)),2.4);
      vec3 key=normalize(vec3(.45,.8,.5));
      float day=sat(dot(n,key)*.65+.35);
      vec3 pearl=mix(vec3(1.,.78,.68),dye[2],.16);
      vec3 skin=pearl*(.16+.62*day)+dye[0]*.12*(1.-day);
      float shine=.3*pow(sat(dot(n,normalize(v+key))),40.);
      if(part==0){
        // The bodice, with a neckline like a heart.
        float cut=.318+.03*smoothstep(.0,.07,abs(seen.x))-.09*smoothstep(.0,.05,-seen.z);
        float cloth=smoothstep(.004,-.004,seen.y-cut);
        float lace=pow(.5+.5*cos(seen.x*260.),2.)*pow(.5+.5*cos(seen.y*190.+2.*cos(seen.x*130.)),2.);
        float seams=bell(180.*(abs(seen.x)-.052-.1*sq(seen.y-.2)))+bell(260.*seen.x);
        vec3 silk=mix(dye[0],dye[1],sat(.35+seen.y*1.6))*(.13+.5*day)+dye[1]*(.4*lace+.35*seams)*(.35+.6*lightLevel.y);
        silk+=dye[2]*bell(150.*(seen.y-cut))*1.1;
        skin=mix(skin,silk,cloth);
        shine*=1.+2.*cloth;
      }else if(part==1){
        vec3 q=seen/vec3(.078,.108,.09);
        float front=smoothstep(.1,.35,q.z);
        // Closed eyes, brows, lips and a little color in the cheeks.
        vec2 e=vec2(abs(q.x)-.4,q.y-.02);
        float lid=bell(26.*(e.y+.11-.62*sq(e.x)*2.))*smoothstep(.27,.2,abs(e.x));
        float brow=bell(24.*(e.y-.26+.5*sq(e.x+.05)*2.))*smoothstep(.3,.2,abs(e.x));
        float lips=bell(17.*(q.y+.555+.05*cos(q.x*14.)))*smoothstep(.26,.12,abs(q.x));
        float cheek=bell(5.*length(vec2(abs(q.x)-.5,q.y+.27)));
        skin=mix(skin,vec3(.16,.035,.05),front*sat(.95*lid+.5*brow));
        skin=mix(skin,vec3(.85,.1,.13)*(.4+.6*day),front*.85*lips);
        skin+=vec3(.35,.05,.05)*front*cheek*day;
        // Hair, combed back.
        float hair=smoothstep(-.03,.03,q.y-.47+1.4*max(0.,.25-q.z)+.2*sq(q.x));
        hair=max(hair,smoothstep(.05,-.08,q.z+.1)*smoothstep(-.75,-.55,q.y));
        float comb=.5+.5*sin(70.*q.x+14.*q.y);
        vec3 locks=mix(dye[2]*.16,dye[2]*.62,comb)*(.35+.8*day)+dye[2]*.3*rim;
        skin=mix(skin,locks,hair);
        skin+=dye[1]*1.4*bell(16.*(q.y-.55+.2*sq(q.x)))*step(0.,q.z)*(.3+.7*pow(.5+.5*cos(40.*q.x),4.));
      }else if(part==2){
        float comb=.5+.5*sin(200.*seen.x+160.*seen.y+80.*seen.z);
        skin=mix(dye[2]*.16,dye[2]*.62,comb)*(.35+.8*day);
      }else if(part>4){
        // Stockings, and the ribbons of the shoes.
        float t=st.y*3.;
        skin=mix(skin,mix(dye[0],dye[1],.5)*(.08+.34*day),.72);
        float shoe=smoothstep(1.98,2.03,t);
        float band=(bell(9.*(sin(2.*t*14.+tau*st.x)))+bell(9.*(sin(2.*t*14.-tau*st.x))))*smoothstep(1.62,1.68,t)*(1.-shoe);
        skin=mix(skin,dye[2]*(.2+.7*day),sat(shoe+band));
      }
      vec3 c=skin+shine+rim*(dye[1]*.75+.12)*(.8+.5*lightLevel.z);
      // While she forms she is only light.
      c=mix(dye[1]*(.4+rim),c,smoothstep(.55,1.,paint.z));
      c*=alpha>0.?.62:1.;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
