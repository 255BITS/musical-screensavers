import * as T from 'three';
import { batch, sheet } from './stage.js';
import { assemble, cut, egg, join, rod, sculpt } from './sculpt.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { ring, solo, veil } from './moonbell-cast.js';

// The dancer that rises out of the crown of the bell, which is her gown. She is
// a figure of light, known by her outline and the way she moves. She has no
// legs: under the gown are the arms of the jelly. Her frame: x to her left, y up,
// z ahead, the waist at the origin and the radius of the bell as the unit.

// Directions of upper arm, forearm and hand, for the side it is given.
// bow: how far she leans to the front.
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
  mast: [
    [0.5, 0.82, 0.2],
    [-0.4, 0.92, 0.1],
    [-0.15, 0.98, 0.05],
  ],
  lift: [
    [0.66, 0.72, 0.16],
    [0.2, 0.96, 0.1],
    [0.3, 0.9, 0.1],
  ],
  sweep: [
    [0.86, -0.48, -0.1],
    [0.9, -0.36, 0.2],
    [0.85, 0.1, 0.4],
  ],
};
// Two arms, how far she bows, turns, lifts the gown and leans aside.
const poses = {
  open: ['open', 'open', -0.06, 0, 0, 0.1],
  crown: ['crown', 'crown', -0.16, 0, 0, -0.08],
  turn: ['hold', 'hold', -0.03, 1, 0, 0],
  arabesque: ['ahead', 'behind', 0.3, 0, 0.6, 0],
  asking: ['crown', 'open', -0.12, 0, 0, 0.26],
  curtsy: ['sweep', 'sweep', 0.4, 0, 0, 0.12],
  low: ['low', 'low', 0.06, 0, 0, 0.14],
  mast: ['mast', 'open', -0.08, 0, 0, 0.14],
  mastlow: ['mast', 'sweep', -0.04, 0, 0, 0.24],
  mastturn: ['mast', 'hold', -0.02, 1, 0, 0.02],
  mastback: ['mast', 'behind', 0.1, 0, 0.5, 0.06],
  lift: ['lift', 'lift', -0.05, 0, 0.3, 0],
};
// A dance in phrases. Every step waits for its beat.
const dances = {
  jelly: ['low'],
  gown: ['crown', 'open', 'asking', 'arabesque', 'turn', 'crown', 'open', 'turn', 'asking', 'curtsy'],
  parasol: ['mast', 'mastlow', 'mastturn', 'mastback', 'mast', 'mastturn'],
  moon: ['crown', 'asking', 'arabesque', 'turn', 'open', 'crown'],
};
const bones = [0.283, 0.24, 0.135];
const size = 20;
const joints = () => Array.from({ length: 8 }, () => new T.Vector3());

export class Dancer {
  constructor(hand) {
    this.hand = hand;
    // Six directions of three numbers, the bow and the lean.
    this.now = new Float32Array(size);
    this.last = new Float32Array(size);
    this.mean = new Float32Array(size);
    this.speed = new Float32Array(size);
    this.goal = new Float32Array(size);
    this.angle = this.before = this.rate = this.flare = this.twist = 0;
    this.audience = null; // where the camera is, as an angle: she plays to it
    this.points = joints();
    this.others = joints();
    this.head = new T.Vector3();
    this.begin('gown');
    this.last.set(this.goal);
  }
  begin(dance) {
    this.dance = dances[dance];
    this.index = 0;
    this.age = 0;
    this.aim(this.dance[0]);
    // Nobody sees her yet: she comes out of the crown with her arms up.
    if (dance === 'gown') this.now.set(this.goal);
  }
  aim(name) {
    const [left, right, bow, spin, lift, aside] = poses[name];
    // Change sides with every phrase, but not the hand that holds something.
    const swap = left === 'mast' ? this.hand < 0 : this.index % 2 === (this.hand > 0 ? 1 : 0);
    const both = swap ? [arms[right], arms[left]] : [arms[left], arms[right]];
    both.forEach((limb, i) =>
      limb.forEach(([x, y, z], j) => {
        this.goal.set([i ? -x : x, y, z], 9 * i + 3 * j);
      }),
    );
    this.goal[18] = bow;
    this.goal[19] = swap ? -aside : aside;
    this.spin = spin;
    // How far the gown flies up, though she stands still.
    this.lift = lift;
  }
  step(dt, beat, energy, still, held) {
    this.age += dt;
    this.before = this.angle;
    this.last.set(this.now);
    // The first figure lasts until she is out of the bell.
    const wait = this.spin ? 3.3 : this.index || this.dance !== dances.gown ? 1.7 : 4;
    if (held) this.aim(held);
    else if (this.age > wait + 1.4 || (this.age > wait && beat)) {
      this.age = 0;
      this.index++;
      this.aim(this.dance[this.index % this.dance.length]);
    }
    // Limbs swing into place like something with a weight in the water. What
    // is further from the shoulder comes later.
    for (let i = 0; i < size; i++) {
      const late = Math.floor(i / 3) % 3;
      const k = (i > 17 ? 9 : 17 - 4 * late) * (still ? 0.5 : 1);
      this.speed[i] += dt * (k * (this.goal[i] - this.now[i]) - 2 * 0.78 * Math.sqrt(k) * this.speed[i]);
      this.now[i] += dt * this.speed[i];
    }
    const pull = this.spin ? (still ? 1.2 : 5.4) * (1 - smooth(2.3, 3.4, this.age)) : 0;
    let rate = this.hand * (0.3 + pull + 0.25 * energy);
    if (this.audience !== null && pull < 0.5) {
      // In profile, now to one side, now to the other.
      const face = this.audience + (this.index % 2 ? -1.2 : 1.1) * this.hand;
      const off = face - this.angle;
      rate = clamp(1.3 * (off - TAU * Math.round(off / TAU)), -1.1, 1.1);
    }
    this.rate += (rate - this.rate) * -Math.expm1(-dt * 2.2);
    this.angle += dt * this.rate;
    // It spins, and the gown flies.
    const flying = Math.max(this.lift, smooth(0.5, 4.4, Math.abs(this.rate)));
    this.flare += (flying - this.flare) * -Math.expm1(-dt * 3.2);
    this.twist += (0.17 * this.rate - this.twist) * -Math.expm1(-dt * 2.6);
  }
  turned(fraction) {
    return mix(this.before, this.angle, fraction);
  }
  pose(fraction) {
    const { mean, last, now, points } = this;
    for (let i = 0; i < size; i++) mean[i] = mix(last[i], now[i], fraction);
    this.shape(mean, points);
    lean(this.head.set(0, 0.63, 0.02), mean[18], mean[19]);
    return { joints: points, hands: [points[3], points[7]], head: this.head };
  }
  // Joints: two arms of four points each.
  shape(now, points = this.others) {
    const roots = [
      [0.09, 0.39, -0.008],
      [-0.09, 0.39, -0.008],
    ];
    for (let i = 0; i < 2; i++) {
      const at = points[4 * i].set(...roots[i]);
      lean(at, now[18], now[19]);
      let last = at;
      bones.forEach((length, j) => {
        const p = points[4 * i + j + 1];
        p.set(now[9 * i + 3 * j], now[9 * i + 3 * j + 1], now[9 * i + 3 * j + 2]).normalize();
        p.multiplyScalar(length).add(last);
        last = p;
      });
    }
    return points;
  }
}
const lean = (p, bow, aside) => {
  const k = clamp(p.y / 0.42, 0, 1.6) * p.y;
  p.x += Math.sin(aside) * k;
  p.z += Math.sin(bow) * k;
  p.y -= (2 - Math.cos(bow) - Math.cos(aside)) * k;
};

const bodyGLSL = /* glsl */ `
uniform vec3 joints[24];
uniform vec3 carriage[3]; // bow, lean, tilt of the head
varying vec3 nrm;
varying vec3 seen;
flat varying int part;
// The ring moves in two voices, so a step runs round it like a wave.
float voice(){return .5-.5*cos(tau*float(who)/7.);}
vec3 stance(){return who>=${solo}?carriage[0]:mix(carriage[1],carriage[2],voice());}
vec3 joint(int i){return who>=${solo}?joints[i]:mix(joints[8+i],joints[16+i],voice());}
vec3 leaning(vec3 p,vec3 c){
  float k=clamp(p.y/.42,0.,1.6)*p.y;
  return p+vec3(sin(c.y)*k,(cos(c.x)+cos(c.y)-2.)*k,sin(c.x)*k);
}
vec3 upper(vec3 p,vec3 c){
  // The head follows the neck and tilts.
  p*=1.04;
  p.xy=turn(c.z-1.5*c.y)*p.xy;
  vec3 neck=leaning(vec3(0.,.55,.01),c);
  p.yz=turn(-.5*c.x)*p.yz;
  return neck+p+vec3(0.,.068,.006);
}
// She stands on the crown from the first and grows with the gown, so there is
// always a whole figure to see.
vec3 risen(vec3 p){
  return p*(.04+.96*smoothstep(.08,.94,gown))+vec3(0.,shell(0.,0.).y-.03,0.);
}
vec3 bones[4];
vec3 bent(float x){
  x=clamp(x,0.,3.);
  int i=int(min(x,2.));
  return mix(bones[i],bones[i+1],x-float(i));
}
vec3 spineOf(int limb,float x){
  // A dancer has no corners: the elbow and the wrist are arcs.
  float w=.46*smoothstep(0.,.7,x)*smoothstep(3.,2.4,x);
  return .24*bent(x)+.23*(bent(x-.5*w)+bent(x+.5*w))+.15*(bent(x-w)+bent(x+w));
}
void limbFrame(int limb,float x,out vec3 c,out vec3 s,out vec3 u){
  vec3 b=spineOf(limb,max(0.,x-.05)),e=spineOf(limb,min(3.,x+.05));
  c=spineOf(limb,x);
  vec3 f=normalize(e-b);
  s=normalize(cross(f,vec3(.02,.03,1.)));u=cross(s,f);
}
float girth(float x){
  float r=mix(.037,.0255,smoothstep(.1,.95,x))+.006*bell((x-1.28)*3.2)-.0125*smoothstep(1.35,1.95,x);
  r=mix(r,(.0125+.0075*bell((x-2.3)*4.5)-.006*smoothstep(2.4,3.,x))*sqrt(max(0.,1.-pow(max(0.,x-2.),12.))),smoothstep(1.95,2.2,x));
  return r*sqrt(max(0.,1.-sq(1.-min(1.,x/.2))));
}
`;

const { abs, max } = Math;
// Trunk and neck: a long waist, small breasts, shoulders that slope.
const trunk = (x, y, z) => {
  x = abs(x);
  let d = egg(x, y, z, 0.03, -0.09, -0.012, 0.088, 0.095, 0.085);
  d = join(d, rod(x, y * 0.98, z * 1.18, [0, -0.02, 0], [0, 0.1, 0.004], 0.07, 0.058), 0.06);
  d = join(d, egg(x, y, z, 0, 0.235, 0.0, 0.093, 0.15, 0.066), 0.07);
  d = join(d, egg(x, y, z, 0.044, 0.262, 0.048, 0.04, 0.045, 0.036), 0.03);
  d = join(d, rod(x, y, z * 1.15, [0, 0.405, -0.012], [0.108, 0.384, -0.008], 0.028, 0.0365), 0.06);
  d = join(d, rod(x, y, z, [0, 0.4, -0.014], [0, 0.565, 0.004], 0.027, 0.0235), 0.08);
  return d;
};
// Her head, about the root of the skull: x to a side, y up, z ahead.
const face = (x, y, z) => {
  x = abs(x);
  let d = egg(x, y, z, 0, 0.026, -0.014, 0.061, 0.074, 0.08);
  d = join(d, egg(x, y, z, 0, -0.02, 0.022, 0.046, 0.06, 0.055), 0.04);
  d = join(d, egg(x, y, z, 0, -0.052, 0.022, 0.034, 0.031, 0.042), 0.03);
  d = join(d, egg(x, y, z, 0.031, -0.017, 0.043, 0.018, 0.014, 0.019), 0.02);
  d = join(d, egg(x, y, z, 0, -0.08, 0.055, 0.0135, 0.012, 0.0145), 0.026);
  // No eyes, only the shadow under each brow.
  d = cut(d, egg(x, y, z, 0.026, 0.002, 0.084, 0.019, 0.011, 0.014), 0.02);
  d = join(d, rod(x, y, z, [0, 0.012, 0.069], [0, -0.021, 0.088], 0.0052, 0.0062), 0.014);
  d = join(d, egg(x, y, z, 0.0072, -0.0245, 0.079, 0.0058, 0.0048, 0.0075), 0.006);
  d = join(d, egg(x, y, z, 0, -0.0455, 0.0755, 0.0135, 0.0042, 0.0072), 0.005);
  d = join(d, egg(x, y, z, 0, -0.0535, 0.074, 0.0108, 0.005, 0.0068), 0.005);
  // Hair, combed back into a knot, without an edge at the brow.
  const hair = max(egg(x, y, z, 0, 0.03, -0.018, 0.07, 0.081, 0.087), -hairline(x, y, z));
  d = join(d, hair, 0.02);
  d = join(d, egg(x, y, z, 0, 0.053, -0.098, 0.034, 0.034, 0.028), 0.014);
  return d;
};
// How far a point of the head lies inside her hair.
const hairline = (x, y, z) => y - 0.62 * (z + 0.03) + 0.012 + 0.3 * x;
// A hand held as in ballet: the wrist at the origin, y to the finger tips, x to
// the thumb, z out of the back of the hand.
const palm = (x, y, z) => {
  let d = egg(x, y, z, 0.001, 0.036, 0, 0.0185, 0.032, 0.0085);
  d = join(d, rod(x, y, z, [0, -0.012, 0], [0, 0.012, 0], 0.0125, 0.0115), 0.012);
  const finger = (a, b, c) =>
    (d = join(join(d, rod(x, y, z, a, b, 0.0052, 0.0045), 0.004), rod(x, y, z, b, c, 0.0045, 0.0032), 0.003));
  finger([0.0135, 0.06, 0], [0.018, 0.09, 0.001], [0.02, 0.118, 0.002]);
  finger([0.005, 0.063, 0], [0.006, 0.094, -0.006], [0.006, 0.122, -0.014]);
  finger([-0.0045, 0.061, 0], [-0.006, 0.09, -0.005], [-0.007, 0.115, -0.011]);
  finger([-0.0125, 0.055, 0], [-0.0165, 0.079, 0.001], [-0.0195, 0.099, 0.002]);
  finger([0.012, 0.02, -0.002], [0.025, 0.044, -0.008], [0.026, 0.066, -0.014]);
  return d;
};
export function* maiden() {
  const none = () => [0, 0, 0, 0];
  const make = function* (solid, lo, hi, cell) {
    return assemble([yield* sculpt(solid, lo, hi, cell)], none);
  };
  const shapes = [
    [trunk, [-0.17, -0.2, -0.13], [0.17, 0.62, 0.13]],
    [face, [-0.09, -0.11, -0.145], [0.09, 0.125, 0.11]],
  ];
  const fine = [],
    plain = [];
  for (const [i, shape] of shapes.entries()) {
    fine.push(yield* make(...shape, i ? 0.0036 : 0.009));
    plain.push(yield* make(...shape, i ? 0.012 : 0.02));
  }
  const hand = yield* make(palm, [-0.03, -0.025, -0.022], [0.034, 0.13, 0.014], 0.003);
  return { fine, plain, hand };
}

const glowGLSL = /* glsl */ `
varying vec3 nrm;
varying vec3 seen;
flat varying int part;
flat varying int cast_;
uniform vec4 acts,glow;
uniform float struck;
float line(float x,float wide){return smoothstep(wide,.35*wide,abs(x));}
`;
const glass = /* glsl */ `
  if(paint.z<0.)discard;
  vec3 n=normalize(nrm),v=normalize(cameraPosition-at);
  if(dot(n,v)<0.)n=-n;
  float facing=sat(dot(n,v)),rim=pow(1.-facing,part>1?2.1:1.6);
  // No edge is lit where a limb grows out of her trunk.
  if(part>2)rim*=smoothstep(.1,.75,st.y*3.);
  if(part==0)rim*=1.-.6*bell(length(vec2(abs(seen.x)-.112,seen.y-.388))*17.);
  bool star=cast_>=${solo};
  float dusk=star?acts.y:0.;
  // Cold light falls from the surface, warm light comes from the golden jelly.
  float cold=sat(dot(n,normalize(vec3(-.45,.8,.35)))*.62+.38);
  vec3 to=glow.xyz-at;
  float warm=sat(dot(n,normalize(to))*.6+.4)*glow.w/(.6+.1*dot(to,to))*(1.-.7*acts.w);
  float h=seen.y,pulse=exp(-2.6*struck);
  vec3 tint=mix(dye[0],mix(dye[1],vec3(.8,1.,1.),.22),sat(.2+.9*(part==1?h+.55:h)));
  vec3 edge=mix(mix(dye[1],vec3(.85,1.,1.),.6),vec3(1.,.72,.4),sat(warm*.9));
  vec3 c=tint*(.1+.3*cold*cold)+edge*rim*(1.25+.4*lightLevel.z)+vec3(1.,.5,.2)*warm*(.35+.25*lightLevel.x);
  if(part==0){
    // The bodice: canals that run together at the waist.
    float neckline=.318+.026*smoothstep(0.,.05,abs(seen.x));
    float sewn=smoothstep(neckline,neckline-.012,h);
    float canal=pow(.5+.5*cos(atan(seen.x,seen.z)*14.+3.*sin(h*17.)),9.);
    float lace=sewn*.5*canal+.8*bell((h-neckline)*190.);
    c+=mix(dye[1],vec3(1.),.35)*lace*(.4+.35*lightLevel.y+pulse*bell(7.*(h-.3+.5*struck)));
  }else if(part==1){
    // Her face is only a profile.
    c=tint*(.12+.24*cold*cold)+edge*1.5*pow(rim,1.6)+vec3(1.,.5,.2)*.4*warm;
  }else{
    // A beat runs down her arms and out at the fingers.
    float x=part==2?1.:st.y*.7;
    c+=edge*.8*pulse*bell(7.*(x-1.7*struck));
  }
  if(!star){
    // The ring dances in half light, each a shade with an edge.
    tint=mix(dye[0],dye[1],.75);
    c=mix(c*.7,tint*(.08+.2*cold+.95*rim),.6);
  }
  // Before the moon she is a shadow with a burning edge.
  c=mix(c,vec3(.012,.02,.05)+tint*.04*cold+vec3(1.,.8,.52)*pow(rim,1.6)*1.1,dusk*.93);
  float shown=smoothstep(0.,.35,paint.z);
  gl_FragColor=vec4(c,shown*mix(sat(.4+.6*rim),1.,dusk));
`;

export function figure(w, pose, { fine, plain, hand }) {
  const code = pose + bodyGLSL + 'flat varying int cast_;';
  const settle = /* glsl */ `
    q=risen(q);
    float above=q.y-shell(0.,0.).y;
    p=place(q);
    nrm=turned(normalize(nrm+1e-9));
    paint=vec3(st,above*30.);
    cast_=who;
    if(gown<.02)p=vec3(0.,0.,1e5);
  `;
  const solid = (head) => /* glsl */ `
    part=${head ? 1 : 0};
    animal(crew(uv.x,idx));
    vec3 pose_=stance();
    seen=position;
    float under=${head ? '1.' : 'position.y*25.+1.5'};
    vec3 q=${head ? 'upper' : 'leaning'}(position,pose_);
    nrm=${head ? 'upper' : 'leaning'}(position+.01*normal,pose_)-q;
    ${settle}
    // Nor what the gown covers.
    paint.z=min(paint.z,under);
  `;
  const limb = /* glsl */ `
    int lead=int(position.z+.5);
    part=idx%2+3;
    animal(lead+idx/2);
    int j=part-3;
    for(int i=0;i<4;i++)bones[i]=joint(4*j+i);
    float around=tau*fract(st.x);
    // The hands of the soloist are modeled apart.
    float x=st.y*(lead==${solo}?2.03:3.);
    vec3 c,s,t;
    limbFrame(j,x,c,s,t);
    float r=girth(x),slope=(girth(x+.02)-girth(x-.02))/.04;
    float flat_=mix(1.,.42,smoothstep(2.05,2.4,x));
    vec3 q=c+r*(s*cos(around)+t*sin(around)*flat_);
    nrm=normalize(s*cos(around)*flat_+t*sin(around))-clamp(slope*3.,-3.,3.)*smoothstep(.3,.6,x)*cross(t,s);
    seen=q;
    ${settle}
  `;
  const grip = /* glsl */ `
    part=2;
    animal(${solo});
    int j=idx%2;
    vec3 wrist=joint(4*j+2),f=normalize(joint(4*j+3)-wrist),ref=normalize(vec3(j==0?.3:-.3,.25,1.));
    vec3 t=normalize(ref-f*dot(ref,f)),b=cross(t,f)*(j==0?1.:-1.);
    for(int i=0;i<4;i++)bones[i]=joint(4*j+i);
    wrist=spineOf(j,2.);
    f=normalize(mix(f,normalize(wrist-spineOf(j,1.8)),.35));
    vec3 g=position*1.06;
    vec3 q=wrist+t*g.x+f*g.y+b*g.z;
    nrm=t*normal.x+f*normal.y+b*normal.z;
    seen=q;
    ${settle}
    paint.y=1.;
  `;
  const troupe = (geometry, first) => {
    const g = geometry.clone();
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setX(i, first);
    return g;
  };
  const strands = (x, y, first) => {
    const g = new T.PlaneGeometry(1, 1, x, y);
    const { position } = g.attributes;
    for (let i = 0; i < position.count; i++) position.setZ(i, first);
    return g;
  };
  const [body, head] = fine.map((g) => troupe(g, solo));
  const [bodies, heads] = plain.map((g) => troupe(g, 1));
  // First her depth, then her light, so that no far side shows through.
  for (const only of [true, false]) {
    const options = {
      code,
      fragmentCode: glowGLSL,
      fragment: only ? 'if(paint.z<.1)discard;gl_FragColor=vec4(0.);' : glass,
      material: only ? { colorWrite: false } : { transparent: true, depthWrite: false },
    };
    const add = (geometry, n, text, order) => {
      // The same program serves the soloist and the ring.
      const mesh = batch(w, geometry, 1, text, { ...options, order: order + (only ? 0 : 0.5) });
      mesh.geometry.instanceCount = n;
    };
    add(bodies, ring, solid(false), -4);
    add(heads, ring, solid(true), -4);
    add(strands(9, 26, 1), 2 * ring, limb, -4);
    add(body, 1, solid(false), -3);
    add(head, 1, solid(true), -3);
    add(hand, 2, grip, -3);
    add(strands(20, 64, solo), 2, limb, -3);
  }
  // Long hair, the same threads as at the rim of the bell. Each runs back over
  // her head to the knot, leaves it, falls and drifts; in a turn it flies.
  sheet(
    w,
    190,
    1,
    56,
    /* glsl */ `
    animal(${solo});
    float n=float(idx),k=st.y,lot=fract(n*.618034),b=2.*fract(n*.7548)-1.;
    const float knot=.2;
    float over=min(1.,k/knot),loose=max(0.,k-knot)/(1.-knot);
    vec3 from=normalize(vec3(b,.8-.95*b*b,.62-.56*b*b));
    vec3 way=normalize(mix(from,normalize(vec3(.35*b,.42-.5*lot,-.9)),over));
    vec3 root=vec3(0.,.03,-.018)+way*vec3(.071,.082,.088)*(1.+.03*sin(pi*over)+.03*lot);
    root.z-=.03*smoothstep(.5,1.,over);
    float long_=.5+.5*lot,fly=.55*mood.x*(1.-.7*acts.w),a=1.5*pi+1.15*b;
    vec3 out_=normalize(vec3(cos(a)*.6,.3,-.8-.4*lot));
    vec3 curve=out_*(.1+.3*fly)*(1.-exp(-4.*loose))-vec3(0.,(1.-.78*fly)*long_*pow(loose,1.25),0.)+out_*vec3(1.,0.,1.)*loose*long_*(.22+.7*fly);
    curve.x+=loose*(.085*sin(6.5*loose-2.1*swift+3.*lot)+.06*D.x);
    curve.z+=loose*(.085*cos(5.7*loose-1.7*swift+4.*lot));
    vec3 q=upper(root,stance())+curve;
    q.xz=turn(.9*mood.y*loose*loose)*q.xz;
    q=risen(q);
    p=place(q);
    vec3 along=loose>0.?vec3(curve.x,curve.y-.05,curve.z):vec3(-way.x,.2,-1.);
    vec3 side=normalize(cross(cameraPosition-p,turned(along)));
    p+=(2.*st.x-1.)*.0052*size*smoothstep(.1,.9,gown)*(1.-.6*loose)*side;
    // Light runs down it. It shines across its length, but never outshines the face.
    vec3 lie=normalize(turned(along)),v=normalize(cameraPosition-p);
    float over_=dot(lie,normalize(.9*v+vec3(-.3,.8,.1)));
    float shine=pow(max(0.,1.-over_*over_),14.);
    float fire=bell(9.*(k-fract(.4*swift+lot)));
    paint=mix(mix(vec3(.7,1.,1.),dye[1],.45),dye[lot>.6?2:0],smoothstep(.05,.95,loose));
    paint*=.2+.35*shine+.55*fire+.35*fract(lot*7.3);
    paint=mix(paint,vec3(1.,.72,.4)*(.15+.5*fire),.85*acts.y);
    alpha=smoothstep(0.,.07,k)*(.75+.25*smoothstep(.1,.3,k))*(1.-smoothstep(.35,1.,loose))*smoothstep(.1,.5,gown);
  `,
    {
      code,
      material: veil,
      order: 4,
      fragment: 'float a=alpha*(1.-pow(abs(2.*st.x-1.),3.));gl_FragColor=vec4(paint*a,a*.45);',
    },
  );
}
