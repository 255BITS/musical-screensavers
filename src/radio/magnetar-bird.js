// The bird that is in the star's eggs. Its feathers are laid one by one: four rows on a
// wing that opens at three joints, a train of long plumes with eyes, a crest, and small
// ones over all of the body. In its own frame x is to the right, y up and z ahead.
import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { stageGLSL } from './stage.js';
import { along, bone, cross, curve, egg, melt, reachOf, Skin, slope, unit } from './hide.js';

const { cos, exp, max, min, PI, sin } = Math;
export const quills = 16;
const train = 11,
  fan = 12,
  crest = 7;
// Groups of feathers.
const wing = 0,
  plume = 1,
  rudder = 2,
  crown = 3,
  down = 4;

// How the wing stands: open from 0 to 1, and how far up each of its three parts is.
// lift raises it in its own plane, as on a coat of arms. Gives for each of some places along it where a quill begins, its way and its back.
const bones = [0.34, 0.5, 0.42];
export function pose(rig, open, [a, b, c], lift = 0) {
  const lean = [
      mix(-1.75, -0.3 + 0.75 * lift, open),
      mix(1.25, 0.6 + 0.55 * lift, open),
      mix(-1.5, -0.34 + 1.2 * lift, open),
    ],
    rise = [a, b, c];
  const joints = [[0.09, 0.045, 0.27]];
  bones.forEach((long, i) => {
    const out = cos(lean[i]) * long;
    joints.push(along(joints[i], [out * cos(rise[i]), out * sin(rise[i]), sin(lean[i]) * long], 1));
  });
  for (let i = 0; i < quills; i++) {
    const u = i / (quills - 1),
      root = curve(joints, 0.1 + 0.9 * u),
      // From straight back at the body to straight out at the tip.
      spread = mix(-1.66 + 0.2 * lift, -0.1 + 1.15 * lift, u ** 1.35),
      way = mix(-1.5 - 0.12 * u, spread, open),
      up = u < 0.5 ? mix(a, b, smooth(0, 0.5, u)) : mix(b, c, smooth(0.5, 1, u));
    rig[i].set(...root);
    rig[quills + i].set(cos(way) * cos(up), cos(way) * sin(up), sin(way));
    rig[2 * quills + i].set(-sin(up), cos(up), 0);
  }
}

// The body is carved with x ahead, like the other beasts, and turned at the end.
const neck = [
  [-0.62, 0.02, 0],
  [-0.2, 0, 0],
  [0.2, 0.01, 0],
  [0.42, 0.075, 0],
  [0.6, 0.17, 0],
  [0.76, 0.235, 0],
];
const trunk = (p) => {
  let d = egg(p, [0.05, -0.03, 0], [0.43, 0.175, 0.165]);
  d = melt(d, bone(p, [-0.35, 0.012, 0], [-0.62, 0.02, 0], 0.075, 0.03), 0.08);
  d = melt(d, bone(p, [0.22, 0.02, 0], [0.46, 0.095, 0], 0.135, 0.085), 0.12);
  d = melt(d, bone(p, [0.46, 0.095, 0], [0.72, 0.225, 0], 0.085, 0.058), 0.06);
  d = melt(d, egg(p, [0.775, 0.247, 0], [0.105, 0.08, 0.07]), 0.03);
  return melt(d, bone(p, [0.79, 0.295, 0.042], [0.87, 0.268, 0.034], 0.02, 0.013), 0.03);
};
const middle = (x) => {
  const u = neck.findIndex(([a]) => a > x);
  if (u <= 0) return [u ? 0.24 : 0.02, 0];
  const [a, b] = [neck[u - 1], neck[u]];
  return [mix(a[1], b[1], smooth(a[0], b[0], x)), 0];
};
const stout = 1.28;
const turned = ([x, y, z], k = 1) => [z * k, y * k, x * k];

function* body() {
  const skin = new Skin();
  skin.turned(trunk, -0.64, 0.878, middle, 90, 26, [0, 0, 0, 0], (p) => [p[0], p[1], p[2], 0]);
  yield;
  // The bill: two halves, the upper one with a hook.
  skin.tube(
    [
      [0.835, 0.246, 0],
      [0.915, 0.254, 0],
      [0.965, 0.234, 0],
      [0.975, 0.196, 0],
    ],
    (u) => 0.035 * (1 - u) ** 0.6 + 0.001,
    16,
    12,
    [0, 0, 0, 0],
    (u) => [u, 0, 0, 1],
  );
  skin.tube(
    [
      [0.835, 0.225, 0],
      [0.9, 0.206, 0],
      [0.935, 0.206, 0],
    ],
    (u) => 0.026 * (1 - u) ** 0.6 + 0.001,
    8,
    10,
    [0, 0, 0, 0],
    (u) => [u, 0, 0, 1],
  );
  for (const s of [-1, 1])
    skin.ball([0.815, 0.266, 0.053 * s], 0.0235, 12, 16, [0, 0, 0, s], (n) => [n[0], n[1], n[2] * s, 2]);
  const g = skin.bake();
  for (const key of ['position', 'normal']) {
    const { array } = g.attributes[key];
    for (let i = 0; i < array.length; i += 3)
      array.set(turned(array.slice(i, i + 3), key === 'position' ? stout : 1), i);
  }
  return g;
}

// foot: where it begins, or for a wing: side, place along the wing, row. way, back: its
// frame. form: how long, how wide, group, a number of its own.
function* plumage() {
  const rows = [],
    rng = random(77);
  const put = (foot, way, back, long, wide, group) =>
    rows.push(...foot, ...way, ...back, long, wide, group, rng());
  for (const s of [-1, 1]) {
    // The rows of the wing, from the long quills up to the small ones at the edge.
    for (const [row, n, long, wide] of [
      [0, 23, 1, 0.088],
      [1, 22, 0.52, 0.074],
      [2, 22, 0.33, 0.062],
      [3, 24, 0.19, 0.05],
      [4, 26, 0.1, 0.042],
      [-1, 22, 0.46, 0.074],
      [-2, 24, 0.22, 0.056],
    ])
      for (let i = 0; i < n; i++) {
        const u = clamp((i + (row & 1 ? 0.5 : 0)) / (n - 1));
        // Short at the body, longest at the hand, a round end.
        const reach = mix(0.62, 1.34, smooth(0.05, 0.78, u)) * (1 - 0.16 * smooth(0.88, 1, u));
        put([s, u, row], [0, 0, 0], [0, 1, 0], long * reach, wide * mix(1, 1.18, u), wing);
      }
    yield;
  }
  for (let i = 0; i < train; i++) {
    const s = (2 * i) / (train - 1) - 1,
      long = 2.5 - 0.85 * s * s + 0.12 * (i % 2);
    put([0.045 * s, 0.04 - 0.02 * s * s, -0.68], [0.24 * s, 0.03, -1], [0.1 * s, 1, 0], long, 0.12, plume);
  }
  for (let i = 0; i < fan; i++) {
    const s = (2 * i) / (fan - 1) - 1;
    put(
      [0.06 * s, 0.015 - 0.012 * Math.abs(s), -0.62],
      [0.62 * s, 0, -1],
      [-0.16 * s, 1, 0],
      0.62 - 0.12 * s * s,
      0.066,
      rudder,
    );
  }
  for (let i = 0; i < crest; i++) {
    const s = (2 * i) / (crest - 1) - 1;
    put(
      [0.03 * s, 0.4, 0.98 - 0.015 * i],
      [0.34 * s, 0.75 - 0.2 * s * s, -0.85],
      [0, 0.8, 0.6],
      0.5 - 0.1 * s * s,
      0.036,
      crown,
    );
  }
  yield;
  // Small feathers from the brow to the tail, in rows like tiles.
  let x = 0.845,
    row = 0;
  while (x > -0.56) {
    const size = mix(0.026, 0.115, smooth(0.72, 0.05, x)),
      centre = middle(x),
      girth = max(0.03, reachOf(trunk, x, centre, 0)[1] - centre[0]),
      n = Math.round(clamp((TAU * girth) / (size * 0.42), 9, 44));
    for (let j = 0; j < n; j++) {
      const a = (TAU * (j + (row & 1) * 0.5)) / n,
        p = reachOf(trunk, x, centre, a);
      if (Math.hypot(p[0] - 0.815, p[1] - 0.266, Math.abs(p[2]) - 0.06) < 0.036) continue;
      const n_ = slope(trunk, p),
        flat = unit(along([-1, 0, 0], n_, n_[0])),
        way = unit(along(flat, n_, 0.17));
      const wild = along(way, [0, rng() - 0.5, rng() - 0.5], 0.22);
      put(
        turned(along(p, n_, 0.01), stout),
        turned(wild),
        turned(n_),
        size * (1.15 + 0.5 * rng()),
        size * 0.44,
        down,
      );
    }
    x -= size * 0.4;
    if (row++ % 4 === 3) yield;
  }
  const steps = [0, 0.05, 0.12, 0.22, 0.34, 0.46, 0.58, 0.69, 0.78, 0.85, 0.9, 0.94, 0.97, 0.99, 1],
    across = 4,
    position = [],
    index = [];
  steps.forEach((k, i) => {
    for (let j = 0; j <= across; j++) {
      position.push((2 * j) / across - 1, k, 0);
      if (!i || !j) continue;
      const a = i * (across + 1) + j;
      index.push(a, a - 1, a - across - 1, a - across - 1, a - 1, a - across - 2);
    }
  });
  const g = new T.InstancedBufferGeometry(),
    buffer = new T.InstancedInterleavedBuffer(new Float32Array(rows), 13);
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.setAttribute('foot', new T.InterleavedBufferAttribute(buffer, 3, 0));
  g.setAttribute('way', new T.InterleavedBufferAttribute(buffer, 3, 3));
  g.setAttribute('back', new T.InterleavedBufferAttribute(buffer, 3, 6));
  g.setAttribute('form', new T.InterleavedBufferAttribute(buffer, 4, 9));
  g.instanceCount = rows.length / 13;
  return g;
}

const shared = /* glsl */ `
${stageGLSL}
uniform vec3 inks[3],lampAt;
uniform vec3 ember[3];
uniform float fire;   // how much of its plumage is flame
uniform vec4 heat;   // how far it has burnt, its own light, how long the train is, how the quills bend
varying vec3 at,vN;
varying vec4 leaf;   // across, along, group, a number of its own
varying vec3 kind;   // place along the wing, row, how long
// The star is a lamp as large as a house: soft, warm, and it shines through a vane.
vec3 lit(vec3 base,vec3 n,vec3 v,float thin){
  vec3 l=normalize(lampAt-at),key=normalize(vec3(-.35,.75,.75));
  float k=dot(n,l),through=thin*sat(-k)*(.5+.5*sat(dot(-v,l)));
  vec3 warm=mix(dye[2],vec3(1.,.95,.88),.45);
  vec3 c=base*(vec3(.17,.17,.24)+.86*sat(.85*dot(n,key)+.15)+warm*(.62*sat(k*.8+.2)+.95*through));
  float edge=pow(1.-sat(abs(dot(n,v))),3.);
  c+=mix(base,warm,.5)*edge*.55;
  c+=vec3(1.,.97,.92)*.16*pow(sat(dot(normalize(key+v),n)),24.);
  return c;
}
`;
const nodding = /* glsl */ `
uniform vec4 neck;   // how its foot bends, and how its upper half does: to the side, and up
float reach;
// A part of the neck bends like an arc; what is beyond goes along.
vec3 arc(vec3 p,float from,float long_,vec2 b,bool place){
  float s=clamp(reach-from,0.,long_),t=length(b);
  if(s<=0.||t<1e-4)return p;
  vec2 e=b/t;
  float a=t*s/long_,r=long_/t;
  vec3 o=place?vec3(0.,.3*smoothstep(.4,.97,from+s),from+s):vec3(0.);
  vec3 q=p-o;
  float side=dot(q.xy,e);
  vec3 c=place?vec3(o.xy+e*r*(1.-cos(a)),from+r*sin(a)):vec3(0.);
  return c+vec3(q.xy+e*(side*cos(a)+q.z*sin(a)-side),q.z*cos(a)-side*sin(a));
}
vec3 nod(vec3 p,bool place){return arc(arc(p,.64,.3,neck.zw,place),.3,.38,neck.xy,place);}
`;
const featherVertex = /* glsl */ `
${shared}
uniform mat4 frame;
uniform vec3 rig[${3 * quills}],bend;
attribute vec3 foot,way,back;
attribute vec4 form;
${nodding}
void main(){
  float s=position.x,k=position.y,long_=form.x,own=form.w;
  int group=int(form.z+.5);
  vec3 r=foot,d=way,n=back;
  float u=0.,row=0.,hand=1.,wide=form.y,raise=0.;
  if(group==${wing}){
    hand=foot.x;u=foot.y;row=foot.z;
    float f=u*${quills - 1}.;
    int i=min(int(f),${quills - 2});
    f-=float(i);
    r=mix(rig[i],rig[i+1],f);
    d=normalize(mix(rig[${quills}+i],rig[${quills + 1}+i],f));
    n=normalize(mix(rig[${2 * quills}+i],rig[${2 * quills + 1}+i],f));
    // Every row lies on the one below it.
    raise=row<0.?.018*row:.013*row;
    r+=n*raise-d*(row>0.?.018*row:0.);
  }else{
    d=normalize(d);
    n=normalize(n-d*dot(n,d));
  }
  vec3 b=cross(n,d);
  float bow=0.,sweep=0.,load=1.;
  if(group==${wing}){
    // The long quills of the hand give way to the air, and stand apart at their ends.
    bow=(row==0.?heat.w*(.1+.5*u*u):.05*row)*k*k;
    sweep=-.1*k*k*(1.-.6*u);
    bow+=.012*sin(3.*clock+9.*u+4.*k)*k;
    float hand_=smoothstep(.5,.85,u)*step(abs(row),.5);
    wide*=mix(1.,1.-.46*smoothstep(.36,.6,k),hand_);
    load=smoothstep(0.,.09,k)*sqrt(max(0.,1.-sq(max(0.,k-.8)/.2)));
  }else if(group==${plume}){
    long_*=heat.z;
    float wave=sin(5.5*k-2.1*clock+foot.x*50.)+.5*sin(9.*k-2.9*clock+foot.x*90.);
    bow=.085*wave*k;
    sweep=(.1*sin(4.2*k-1.6*clock+foot.x*40.)-foot.x*1.5*k)*k;
    // Bare below, a fringe, and the eye at the end.
    load=.2+.28*smoothstep(.1,.5,k)+.62*exp(-sq((k-.9)/.085));
    load*=sqrt(max(0.,1.-sq(max(0.,k-.86)/.14)));
  }else if(group==${crown}){
    bow=-.35*k*k+.04*sin(3.*clock+5.*k+foot.x*60.)*k;
    load=.16+1.*exp(-sq((k-.9)/.1));
    load*=sqrt(max(0.,1.-sq(max(0.,k-.88)/.12)));
  }else{
    load=smoothstep(0.,.25,k)*sqrt(max(0.,1.-sq(max(0.,k-.55)/.45)));
    if(group==${rudder})load=smoothstep(0.,.3,k)*sqrt(max(0.,1.-sq(max(0.,k-.86)/.14)));
    bow=-.12*k*k;
  }
  // Feathers overlap like tiles: one side is a little lower than the other.
  float slant=group==${wing}?.2:0.;
  vec3 p=r+long_*(d*k+n*bow+b*sweep)+(b+n*slant)*s*wide*load-n*.18*s*s*wide*load;
  if(group==${plume}||group==${rudder})p+=bend*long_*k*k;
  vec3 N=normalize(n-b*(.2*(group==${wing}?1.:0.)-.55*s)-d*2.*bow);
  // Small feathers bend with the skin that they lie on.
  reach=group==${down}?p.z:foot.z;
  if(group>=${crown}){p=nod(p,true);N=nod(N,false);}
  p.x*=hand;N.x*=hand;
  if(row<0.)N=-N;
  at=(frame*vec4(p,1.)).xyz;
  vN=mat3(frame)*N;
  leaf=vec4(s,k,form.z,own);
  kind=vec3(u,row,long_);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
const burning = /* glsl */ `
  // Fire runs in from the ends.
  float ash=noise(vec2(leaf.x*3.+20.*leaf.w,leaf.y*7.-1.5*clock));
  float left=1.25-1.45*heat.x-far+.22*(ash-.5);
  if(heat.x>.001){
    if(left<0.)discard;
    c=mix(c,mix(inks[0],vec3(1.,.97,.9),.4)*1.9,smoothstep(.34,.0,left)*.9);
    c=mix(c,inks[0]*1.25,.7*heat.x);
  }
`;
const featherFragment = /* glsl */ `
${shared}
void main(){
  float s=leaf.x,x=abs(s),k=leaf.y,own=leaf.w,u=kind.x,row=kind.y,far=k*.5+.3*u;
  int group=int(leaf.z+.5);
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  float inward=dot(n,v);
  if(inward<0.)n=-n;
  // Barbs: fine lines that leave the shaft at an angle.
  float fine=k*kind.z*150.-x*7.,w=fwidth(fine);
  float barb=mix(.5,.5+.5*sin(fine),sat(1.4-.6*w));
  vec4 mottle=fieldAt(neuralB,field2,8,vec2(19.*own,2.*k+own));
  float shaft=smoothstep(.13,.03,x/(1.-.6*k)),thin=.9;
  vec3 c;
  if(group==${wing}){
    float covert=step(.5,abs(row));
    // Pale at the arm, deep at the ends, and a bright hem.
    vec3 vane=mix(inks[1]*1.05,inks[2],smoothstep(.12,.78,k+.12*mottle.x));
    vane=mix(vane,inks[2]*.42,.75*bell((k-.86)*11.));
    vane=mix(vane,mix(inks[0],inks[1],.3),smoothstep(.955,.975,k+.02*x));
    // Bars across the arm, as on a hawk.
    vane*=1.-.3*smoothstep(.35,.6,sin(k*24.+2.*own))*smoothstep(.9,.4,u)*smoothstep(.15,.3,k);
    vec3 small=mix(mix(inks[1],inks[0],sat(.14*abs(row)-.12)),inks[2],smoothstep(.2,.8,k)*mix(.95,.5,sat(abs(row)/4.)));
    small=mix(small,mix(inks[1],inks[0],.55),smoothstep(.86,.97,k+.08*x*x)*.6);
    small*=.8+.4*own;
    c=mix(vane,small,covert);
    // Notes run along the wing.
    float note=lightBand(int(u*11.99));
    c*=.86+.4*note+.35*partAt(0.,u,.2);
    c*=mix(.52,1.,smoothstep(0.,.3,k));
  }else if(group==${plume}||group==${crown}){
    bool tail=group==${plume};
    // The fringe is open: only the barbs are there.
    float eye=tail?smoothstep(.76,.84,k):smoothstep(.7,.78,k);
    float comb=.5+.5*sin(k*kind.z*(tail?150.:190.)-9.*x+2.*sin(40.*k+30.*own));
    if(eye<.5&&x>.42+.58*comb)discard;
    c=mix(mix(inks[2],inks[1],.35+.65*comb),inks[0],.35*smoothstep(.5,0.,x)+.12*own);
    c*=mix(.7,1.,comb);
    vec2 q=vec2((k-(tail?.895:.88))*(tail?9.5:9.),s*.78);
    float r=length(q);
    float fw=fwidth(r)+.01;
    vec3 ring=mix(inks[1]*.9,inks[0]*1.25,smoothstep(.86+fw,.86-fw,r));
    ring=mix(ring,inks[2]*.85,smoothstep(.66+fw,.66-fw,r));
    ring=mix(ring,inks[1]*1.35,smoothstep(.46+fw,.46-fw,r));
    ring=mix(ring,inks[2]*.12,smoothstep(.27+fw,.27-fw,length(q-vec2(.05,0.))));
    c=mix(c,ring*(.8+.25*barb),eye);
    c*=.85+.7*lightBand(int(own*11.99));
    far=k*.6;
  }else if(group==${rudder}){
    c=mix(inks[1],inks[2],smoothstep(.1,.8,k));
    c=mix(c,inks[0]*1.1,smoothstep(.9,.95,k+.03*x));
    far=.3+.4*k;
  }else{
    float z=kind.z;
    // Dark and close on the head, light and long on the breast.
    c=mix(mix(inks[1],inks[2],.7),mix(inks[1],inks[0],.22),smoothstep(.02,.17,z+.05*(own-.5))*(.45+.55*own));
    c*=mix(.45,1.,smoothstep(.1,.55,k));
    c=mix(c,mix(inks[1],inks[0],.6),.55*smoothstep(.72,.98,k+.12*x*x))*(.75+.5*own);
    far=.12+.15*own;
    thin=0.;
  }
  c*=.8+.32*barb;
  c=mix(c,mix(inks[0],vec3(1.),.35),shaft*(group==${down}?.12:.5)*(1.-.5*k));
  c*=mix(1.,.72,smoothstep(.75,1.,x)*step(k,.9));
  c=lit(c,n,v,thin)*heat.y;
  if(fire>0.){
    // The quills are lit from within, and their ends are flames.
    float run=noise(vec2(u*17.+s*.8+3.*own,k*kind.z*6.-3.4*clock));
    run=.62*run+.38*noise(vec2(u*41.+s*2.1,k*kind.z*13.-5.2*clock));
    float f=group==${wing}?smoothstep(.42,1.05,k+.42*(run-.5)):group==${down}?.12*run:smoothstep(.2,1.,k+.6*(run-.5));
    if(group==${wing}&&row==0.&&k>1.1-.3*fire+.36*run)discard;
    vec3 flame=mix(mix(ember[2],ember[1]*1.3,smoothstep(.15,.5,run+.3*k-.15)),ember[0]*1.4,smoothstep(.55,.95,run+.3*k-.1));
    c=mix(c,flame,.85*fire*f);
    // Near the body everything glows, between the rows it is dark.
    if(group==${wing})c=c*mix(.72,1.,smoothstep(.1,.45,k))+inks[1]*.3*fire*exp(-7.*u)*(1.-k);
  }
  ${burning}
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
const skinVertex = /* glsl */ `
${shared}
uniform mat4 frame;
attribute vec4 joint,paint;
varying vec4 tint;
${nodding}
void main(){
  reach=position.z;
  at=(frame*vec4(nod(position,true),1.)).xyz;
  vN=mat3(frame)*nod(normal,false);
  tint=paint;
  leaf=vec4(joint.w,0.,0.,0.);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
const skinFragment = /* glsl */ `
${shared}
varying vec4 tint;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN),c;
  if(dot(n,v)<0.)n=-n;
  int matter=int(tint.w+.5);
  if(matter==0)c=lit(mix(inks[1],inks[2],.45)*(.55+.35*noise(vec2(atan(tint.y,tint.z)*7.,tint.x*42.))),n,v,0.);
  else if(matter==1){
    c=lit(mix(vec3(1.,.72,.25),vec3(.35,.14,.05),smoothstep(.35,1.,tint.x)),n,v,0.);
    c+=vec3(.5)*pow(sat(dot(normalize(vec3(-.35,.75,.75)+v),n)),40.);
  }else{
    vec3 e=normalize(tint.xyz);
    float r=length(vec2(e.x-.25,e.y-.05));
    c=mix(vec3(1.5,.85,.12),vec3(.9,.25,.02),smoothstep(.3,.75,r));
    c=mix(vec3(.004),c,smoothstep(.34,.4,r))*smoothstep(1.,.82,r);
    c+=vec3(1.6)*smoothstep(.16,.1,length(vec2(e.x-.45,e.y-.35)));
  }
  c*=heat.y;
  float far=.1;
  ${burning}
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;

// The two halves of a bird, once; any number of birds are drawn from them.
export function* hatchery() {
  return [yield* plumage(), yield* body()];
}
export class Bird {
  constructor(w, [feathers, skin], lamp, inks) {
    this.own = {
      frame: uniform(new T.Matrix4()),
      rig: uniform(Array.from({ length: 3 * quills }, () => new T.Vector3())),
      bend: uniform(new T.Vector3()),
      neck: uniform(new T.Vector4()),
      fire: uniform(0),
      heat: uniform(new T.Vector4(0, 1, 1, 0.3)),
      inks: uniform(inks),
      lampAt: uniform(lamp),
    };
    this.group = new T.Group();
    const u = { ...w.uniforms, ...this.own },
      both = { side: T.DoubleSide, forceSinglePass: true };
    this.group.add(noCull(feathers, shader(u, featherVertex, featherFragment, both), 4));
    this.group.add(noCull(skin, shader(u, skinVertex, skinFragment, both), 4));
    this.group.visible = false;
    w.scene.add(this.group);
    pose(this.own.rig.value, 1, [0.1, 0.05, 0]);
  }
  // ahead and up need not be at right angles.
  stand(at, ahead, up, size) {
    const z = unit(ahead),
      x = unit(cross(up, z)),
      y = cross(z, x);
    this.axes = [x, y, z];
    this.own.frame.value.set(
      ...[0, 1, 2].flatMap((i) => [x[i] * size, y[i] * size, z[i] * size, at[i]]),
      0,
      0,
      0,
      1,
    );
  }
  // beat: where it is in a stroke, in radians. deep: how large the stroke is.
  fly(open, beat, deep, base = 0.1, lift = 0) {
    const shut = open - 0.22 * deep * max(0, cos(beat)) * smooth(0.6, 1, open);
    pose(
      this.own.rig.value,
      clamp(shut),
      [
        (base + 0.8 * deep * sin(beat)) * mix(0.35, 1, open),
        (base * 0.6 + 0.72 * deep * sin(beat - 0.55)) * mix(0.35, 1, open),
        (base * 0.3 + 0.8 * deep * sin(beat - 1.15)) * mix(0.35, 1, open),
      ],
      lift,
    );
    this.own.heat.value.w = 0.3 - 0.5 * deep * cos(beat - 0.6);
  }
}
