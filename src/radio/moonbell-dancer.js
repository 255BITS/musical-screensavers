import * as T from 'three';
import { additive, batch, sheet } from './stage.js';
import { assemble, cut, egg, join, rod, sculpt } from './sculpt.js';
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
    [0.9, -0.16, 0.3],
    [0.92, 0.14, 0.34],
    [0.92, 0.32, 0.2],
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
const bones = { arm: [0.265, 0.24, 0.13], leg: [0.5, 0.5, 0.2] };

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
      [0.112, 0.388, -0.008],
      [-0.112, 0.388, -0.008],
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
vec3 upper(vec3 p){
  // The head follows the neck and tilts.
  p*=1.06;
  p.xy=turn(carriage.y)*p.xy;
  vec3 neck=leaning(vec3(0.,.56,.01));
  p.yz=turn(-.5*carriage.x)*p.yz;
  return neck+p+vec3(0.,.066,.008);
}
vec3 bent(int limb,float x){
  x=clamp(x,0.,3.);
  int i=int(min(x,2.));
  return mix(joints[4*limb+i],joints[4*limb+i+1],x-float(i));
}
vec3 spineOf(int limb,float t){
  // A dancer has no corners: the elbow and the wrist are arcs.
  float x=t*3.,w=(limb<2?.62:.26)*smoothstep(0.,.7,x)*smoothstep(3.,2.4,x);
  return .24*bent(limb,x)+.23*(bent(limb,x-.5*w)+bent(limb,x+.5*w))+.15*(bent(limb,x-w)+bent(limb,x+w));
}
vec3 limbAt(int limb,float a,float t){
  vec3 c=spineOf(limb,t),f=normalize(spineOf(limb,min(1.,t+.02))-spineOf(limb,max(0.,t-.02)));
  vec3 s=normalize(cross(f,vec3(.02,.03,1.))),u=cross(s,f);
  float x=t*3.,r,flat_=1.;
  if(limb<2){
    r=mix(.036,.0255,smoothstep(0.,1.,x))+.006*bell((x-1.3)*3.)-.0105*smoothstep(1.4,2.,x);
    r=mix(r,(.0125+.0075*bell((x-2.3)*4.5)-.006*smoothstep(2.4,3.,x))*sqrt(max(0.,1.-pow(max(0.,x-2.),12.))),smoothstep(1.9,2.2,x));
    flat_=mix(1.,.42,smoothstep(2.,2.4,x));
  }else{
    r=mix(.08,.037,smoothstep(0.,1.,x))+.013*bell((x-1.32)*3.2)-.017*smoothstep(1.4,2.,x);
    r=mix(r,.027*sqrt(max(0.,1.-pow(max(0.,x-2.),4.))),smoothstep(2.,2.35,x));
  }
  r*=sqrt(max(0.,1.-sq(1.-min(1.,x/.2))));
  return c+r*(s*cos(a)+u*sin(a)*flat_);
}
`;

const { abs, max } = Math;
// Trunk and neck: a long waist, small breasts, shoulders that slope.
const trunk = (x, y, z) => {
  x = abs(x);
  let d = egg(x, y, z, 0.03, -0.09, -0.012, 0.088, 0.095, 0.085);
  d = join(d, rod(x, y * 0.98, z * 1.18, [0, -0.02, 0], [0, 0.1, 0.004], 0.078, 0.066), 0.05);
  d = join(d, egg(x, y, z, 0, 0.235, 0.004, 0.098, 0.15, 0.072), 0.07);
  d = join(d, egg(x, y, z, 0.044, 0.262, 0.052, 0.042, 0.045, 0.036), 0.025);
  d = join(d, rod(x, y, z * 1.15, [0, 0.405, -0.012], [0.112, 0.386, -0.008], 0.03, 0.037), 0.055);
  d = join(d, rod(x, y, z, [0, 0.4, -0.014], [0, 0.56, 0.004], 0.03, 0.0265), 0.075);
  // Collar bones, and the hollow over them.
  d = join(d, rod(x, y, z, [0.018, 0.402, 0.03], [0.1, 0.418, 0.012], 0.007, 0.006), 0.012);
  return d;
};
// Her head, about the root of the skull: x to a side, y up, z ahead.
const face = (x, y, z) => {
  x = abs(x);
  let d = egg(x, y, z, 0, 0.022, -0.012, 0.069, 0.079, 0.084);
  d = join(d, egg(x, y, z, 0, -0.03, 0.024, 0.049, 0.06, 0.052), 0.045);
  d = join(d, egg(x, y, z, 0, -0.078, 0.054, 0.017, 0.015, 0.016), 0.03);
  d = join(d, egg(x, y, z, 0.034, -0.018, 0.048, 0.022, 0.018, 0.02), 0.025);
  // Eyes lie deep under the brow; the lids are closed.
  d = cut(d, egg(x, y, z, 0.029, 0.007, 0.083, 0.02, 0.013, 0.015), 0.018);
  d = join(d, egg(x, y, z, 0.028, 0.004, 0.058, 0.014, 0.01, 0.013), 0.005);
  d = join(d, rod(x, y, z, [0, 0.014, 0.07], [0, -0.022, 0.088], 0.0065, 0.0075), 0.014);
  d = join(d, egg(x, y, z, 0.006, -0.026, 0.081, 0.006, 0.005, 0.008), 0.006);
  d = join(d, egg(x, y, z, 0.006, -0.047, 0.073, 0.012, 0.0042, 0.0075), 0.006);
  d = join(d, egg(x, y, z, 0, -0.0555, 0.072, 0.0115, 0.005, 0.0075), 0.005);
  d = join(d, egg(x, y, z, 0.068, -0.004, -0.006, 0.007, 0.019, 0.013), 0.008);
  // Hair, combed back into a knot.
  const hair = max(egg(x, y, z, 0, 0.026, -0.016, 0.075, 0.084, 0.088), 0.045 - y + 0.62 * (z + 0.03) - 0.06);
  d = join(d, hair, 0.006);
  d = join(d, egg(x, y, z, 0, 0.078, -0.09, 0.04, 0.036, 0.034), 0.012);
  return d;
};
export function* maiden() {
  const none = () => [0, 0, 0, 0];
  const body = yield* sculpt(trunk, [-0.17, -0.2, -0.13], [0.17, 0.62, 0.13], 0.0105);
  const head = yield* sculpt(face, [-0.09, -0.11, -0.14], [0.09, 0.125, 0.11], 0.0052);
  return [body, head].map((part) => assemble([part], none));
}

// She is made of what the bell is made of: water that glows at its edge, with
// canals of light in it, and a heart.
const glowGLSL = /* glsl */ `
varying vec3 nrm;
varying vec3 seen;
flat varying int part;
uniform vec4 form;
`;
const glass = /* glsl */ `
  vec3 n=normalize(nrm),v=normalize(cameraPosition-at);
  if(dot(n,v)<0.)n=-n;
  float facing=sat(dot(n,v)),rim=pow(1.-facing,2.2);
  // No edge is lit where a limb grows out of her trunk.
  if(part>1)rim*=smoothstep(.1,.75,st.y*3.);
  if(part==0)rim*=1.-.85*bell(length(vec2(abs(seen.x)-.115,seen.y-.388))*17.);
  if(part==1&&seen.z>-.02)rim*=1.-.9*bell((seen.y-.028-.62*(seen.z+.03))*70.);
  vec3 key=normalize(vec3(.5,.75,.55));
  float day=sat(dot(n,key)*.6+.4);
  float up=part==1?sat((seen.y+.66)*1.15):part==0?sat(seen.y*1.5+.15):.4;
  vec3 tint=mix(dye[0],dye[1],.35+.5*up);
  vec3 c=tint*(.2+.46*day*day)+vec3(.62,.8,.84)*.42*day*day*day;
  c+=mix(dye[1],vec3(.8,1.,1.),.35)*rim*(.85+.4*lightLevel.z);
  c+=.55*pow(sat(dot(n,normalize(v+key))),46.);
  float light=0.;
  if(part==0){
    // The four horseshoes shine through as her heart, on every beat.
    float beat_=exp(-2.6*form.w);
    vec2 h=seen.xy-vec2(0.,.255);
    float r=length(h),a=atan(h.y,h.x);
    float petal=bell((r-.036-.012*cos(4.*a))*(150.))+.35*bell(r*20.);
    c+=dye[2]*petal*(.35+1.1*beat_)*step(0.,seen.z);
    // The bodice: canals that run together at the waist.
    float cloth=smoothstep(.325+.022*smoothstep(0.,.05,abs(seen.x)),.3,seen.y);
    float canal=pow(.5+.5*cos(atan(seen.x,seen.z)*14.+3.*sin(seen.y*17.)),9.);
    float mesh=pow(.5+.5*cos(seen.y*150.+3.*cos(seen.x*90.)),6.);
    light=cloth*(.55*canal+.16*mesh)+.9*bell((seen.y-.312-.022*smoothstep(0.,.05,abs(seen.x)))*170.);
    c+=dye[1]*light*(.6+.7*lightLevel.y+beat_*bell(7.*(seen.y-.3+.5*form.w)));
  }else if(part==1){
    float hair=smoothstep(-.012,.004,seen.y-.045+.03-.62*(seen.z+.03)+.02);
    hair=max(hair,smoothstep(-.02,-.045,seen.z)*smoothstep(-.075,-.055,seen.y));
    float comb=pow(.5+.5*sin(160.*atan(seen.x,seen.y+.1)+60.*seen.z),3.);
    c=mix(c,mix(dye[2],vec3(1.,.86,.74),.35)*(.16+.6*day*(.4+.6*comb))+dye[1]*rim*.8,hair*.85);
    vec2 e=vec2(abs(seen.x)-.029,seen.y-.001);
    float front=step(.045,seen.z);
    // Lashes, brows and lips are drawn in shadow and in rose.
    float lash=bell((e.y+.0035-9.*e.x*e.x)*520.)*smoothstep(.0175,.013,abs(e.x));
    float brow=bell((e.y-.021+7.*sq(e.x-.002))*430.)*smoothstep(.021,.012,abs(e.x));
    float lips=smoothstep(.0085,.0055,length(vec2(seen.x*.62,seen.y+.051)))*front;
    c*=1.-front*(.86*lash+.5*brow);
    c=mix(c,dye[2]*(.45+.5*day),lips*.7);
    c+=dye[2]*.14*front*bell(length(vec2(abs(seen.x)-.038,seen.y+.021))*60.);
  }else{
    // Canals of light run down her limbs.
    float t=st.y*3.;
    float run=pow(.5+.5*sin(5.*t-5.*swift+float(part)),6.);
    light=pow(.5+.5*cos(tau*st.x*3.+1.4*sin(4.*t)),10.);
    c+=dye[1]*light*(.24+.75*run);
    if(part>4){
      float shoe=smoothstep(1.98,2.03,t);
      float band=(bell(9.*sin(28.*t+tau*st.x))+bell(9.*sin(28.*t-tau*st.x)))*smoothstep(1.62,1.68,t)*(1.-shoe);
      c=mix(c,dye[2]*(.16+.7*day)+rim*.4,.85*sat(shoe+band));
    }
  }
  float solid=sat(.5+.35*day*day+.6*rim+light*.3);
  // While she forms she is only light.
  solid*=smoothstep(.1,.9,paint.z);
  c*=alpha>0.?.72:1.;
  gl_FragColor=vec4(c,solid);
`;

export function figure(w, pose, [body, head]) {
  const code = pose + bodyGLSL;
  const settle = /* glsl */ `
    // She grows out of the crown.
    float out_=smoothstep(.15,.92,gown);
    vec3 seed=vec3(q.xz*.12,0.).xzy+vec3(0.,.02,0.);
    vec3 grown=mix(seed,q,out_);
    p=place(grown);
    nrm=place(grown+normalize(nrm+1e-9)*.01)-p;
    paint=vec3(st,out_);
    if(gown<.02)p=vec3(0.,0.,1e5);
  `;
  const solid = (geometry, n) => /* glsl */ `
    part=${n};
    maid=true;
    animal(idx);
    seen=position;
    vec3 q=${n ? 'upper(position)' : 'leaning(position)'};
    nrm=${n ? 'upper(position+.01*normal)' : 'leaning(position+.01*normal)'}-q;
    alpha=float(idx);
    ${settle}
  `;
  const limb = /* glsl */ `
    part=idx%4+3;
    maid=true;
    animal(idx/4);
    vec2 g=vec2(st.x,clamp(st.y,.004,.996));
    float around=tau*fract(g.x);
    vec3 q=limbAt(part-3,around,g.y);
    vec3 a=limbAt(part-3,around+.03,g.y)-q,b=limbAt(part-3,around,g.y+(g.y>.98?-.004:.004))-q;
    nrm=cross(a,b)*(g.y>.98?-1.:1.);
    seen=q;
    alpha=float(idx/4);
    ${settle}
  `;
  // First her depth, then her light, so that no far side shows through.
  for (const only of [true, false]) {
    const options = {
      code,
      fragmentCode: glowGLSL,
      order: only ? -4 : -3,
      fragment: only ? 'if(paint.z<.5)discard;gl_FragColor=vec4(0.);' : glass,
      material: only ? { colorWrite: false } : { transparent: true, depthWrite: false },
    };
    batch(w, body, crew, solid(body, 0), options);
    batch(w, head, crew, solid(head, 1), options);
    sheet(w, 4 * crew, 20, 64, limb, options);
  }
  // Loose strands of her hair, the same threads as at the rim of the bell.
  sheet(
    w,
    54,
    1,
    40,
    /* glsl */ `
    maid=true;
    animal(0);
    float n=float(idx),k=st.y,lot=fract(n*.618034);
    float a=1.5*pi+1.15*(2.*fract(n*.7548)-1.);
    vec3 root=vec3(.06*cos(a),.04-.09*fract(n*.381),-.03-.05*abs(sin(a)));
    float long_=.45+.5*lot;
    // It leaves the head, falls and drifts; in a turn it flies.
    vec3 out_=normalize(vec3(cos(a)*.8,.25,-.7-.4*lot));
    vec3 curve=out_*(.1+.3*whirl.y)*(1.-exp(-4.*k))-vec3(0.,(1.-.72*whirl.y)*long_*pow(k,1.25),0.)+out_*vec3(1.,0.,1.)*k*long_*(.18+.7*whirl.y);
    curve.x+=k*(.075*sin(6.5*k-2.1*swift+n)+.05*D.x);
    curve.z+=k*(.075*cos(5.7*k-1.7*swift+1.7*n));
    vec3 q=upper(root)+curve;
    q.xz=turn(.9*whirl.z*k*k)*q.xz;
    p=place(q);
    p.xy+=(2.*st.x-1.)*.0115*size*(1.-.6*k)*normalize(vec2(-curve.y,curve.x)+1e-4);
    float fire=bell(9.*(k-fract(.4*swift+lot)));
    paint=mix(dye[2],dye[1],sat(.35+.9*k));
    alpha=(.16+.4*fire)*smoothstep(0.,.3,k)*(1.-smoothstep(.55,1.,k))*smoothstep(.75,1.,gown);
  `,
    { code, material: additive },
  );
}
