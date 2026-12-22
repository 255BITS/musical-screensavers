// The bird that is in the star's eggs: how its wings open at three joints, how its spine
// bends from the skull to the end of the train, and how its feathers burn. In its own
// frame x is to the right, y up and z ahead.
import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { stageGLSL } from './stage.js';
import { along, cross, curve, dot, unit } from './hide.js';
import { carved, crown, down, nape, plumage, plume, quills, rudder, rump, wing } from './magnetar-plumage.js';

const { cos, max, sin } = Math;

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
  const elbows = [[0.085, 0.04, 0.29]];
  bones.forEach((long, i) => {
    const out = cos(lean[i]) * long;
    elbows.push(along(elbows[i], [out * cos(rise[i]), out * sin(rise[i]), sin(lean[i]) * long], 1));
  });
  for (let i = 0; i < quills; i++) {
    const u = i / (quills - 1),
      root = curve(elbows, 0.1 + 0.9 * u),
      // From straight back at the body to straight out at the tip.
      spread = mix(-1.66 + 0.2 * lift, -0.1 + 1.15 * lift, u ** 1.35),
      way = mix(-1.5 - 0.12 * u, spread, open),
      up = u < 0.5 ? mix(a, b, smooth(0, 0.5, u)) : mix(b, c, smooth(0.5, 1, u));
    rig[i].set(...root);
    rig[quills + i].set(cos(way) * cos(up), cos(way) * sin(up), sin(way));
    rig[2 * quills + i].set(-sin(up), cos(up), 0);
  }
}

// The spine is a row of points: close together from the rump to the skull, wide apart in
// the train. Each has a place and the way of its back.
const links = 10,
  short = 0.1,
  far = 0.3,
  joints = links + Math.round((nape - rump) / short) + 2,
  chest = 0.3,
  slender = 1.24, // how much longer the neck is than it was carved
  bulk = 1.22; // the body against the wings
const stations = Array.from({ length: joints }, (_, i) =>
  i < links ? rump - (links - i) * far : rump + (i - links) * short,
);
export const spineGLSL = /* glsl */ `
uniform vec3 spine[${2 * joints}];
uniform float breath;
void vertebra(float z,out vec3 c,out mat3 m){
  float s=${links}.+(z-(${rump}))/(z>${rump}?${short}:${far});
  s=clamp(s,1.,${joints - 2}.);
  int i=int(s+.5);
  float f=s-float(i),a=.5-f,b=.5+f;
  c=.5*a*a*spine[i-1]+(.75-f*f)*spine[i]+.5*b*b*spine[i+1];
  vec3 t=normalize(b*spine[i+1]-2.*f*spine[i]-a*spine[i-1]);
  vec3 u=mix(spine[i+${joints}],f<0.?spine[i+${joints - 1}]:spine[i+${joints + 1}],abs(f));
  u=normalize(u-t*dot(u,t));
  m=mat3(cross(u,t),u,t);
}
// A point of the straight bird goes along with the part of the spine at z.
vec3 bent(vec3 p,float z,out mat3 m){
  vec3 c;
  z=min(z,${nape}.);
  vertebra(z,c,m);
  p.xy*=1.+breath*exp(-9.*(z-.12)*(z-.12));
  return ${bulk}*(c+m*vec3(p.xy,p.z-z));
}
`;

const shared = /* glsl */ `
${stageGLSL}
uniform vec3 inks[3],lampAt,lampInk;
uniform vec3 ember[3];
uniform float fire;   // how much of its plumage is flame
uniform vec4 heat;   // how far it has burnt, its own light, how long the train is, how the quills bend
varying vec3 at,vN;
varying vec4 leaf;   // across, along, group, a number of its own
varying vec3 kind;   // place along the wing, row, how long
// The star is a lamp as large as a house: soft, it goes round edges and through a vane.
vec3 lit(vec3 base,vec3 n,vec3 v,float thin){
  vec3 l=normalize(lampAt-at),key=normalize(vec3(-.35,.75,.75));
  float k=dot(n,l),through=thin*sat(-k)*(.5+.5*sat(dot(-v,l)));
  vec3 white=mix(lampInk,vec3(1.),.35);
  vec3 c=base*(vec3(.2,.19,.24)+.4*sat(.8*dot(n,key)+.2)+white*(.95*sq(sat(k*.65+.35))+.7*through));
  float edge=pow(1.-sat(abs(dot(n,v))),2.6);
  c+=lampInk*edge*sat(k*.7+.45)*.5;
  return c+white*.2*pow(sat(dot(normalize(l+v),n)),18.);
}
`;
const featherVertex = /* glsl */ `
${shared}
${spineGLSL}
uniform mat4 frame;
uniform vec3 rig[${3 * quills}];
attribute vec3 foot,way,back;
attribute vec4 form;
void main(){
  float s=position.x,k=position.y,long_=form.x,own=form.w;
  int group=int(form.z+.5);
  vec3 r=foot,d=way,n=back;
  float u=0.,row=0.,hand=1.,wide=form.y;
  if(group==${wing}){
    hand=foot.x;u=foot.y;row=foot.z;
    float f=u*${quills - 1}.;
    int i=min(int(f),${quills - 2});
    f-=float(i);
    r=mix(rig[i],rig[i+1],f);
    d=normalize(mix(rig[${quills}+i],rig[${quills + 1}+i],f));
    n=normalize(mix(rig[${2 * quills}+i],rig[${2 * quills + 1}+i],f));
    // Every row lies on the one below it.
    r+=n*(row<0.?.016:.013)*row-d*(row>0.?.018*row:0.);
  }else{
    // A short train is a wide one.
    if(group==${plume})d.x*=1.+2.4*(1.-heat.z);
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
    bow=(.05*sin(5.5*k-2.6*clock+foot.x*50.)+.02*sin(12.*k-4.1*clock+foot.x*90.))*k;
    sweep=(.07*sin(4.2*k-2.1*clock+foot.x*40.)-foot.x*1.3*k)*k;
    // Slim below, a fringe, and the eye at the end.
    load=.24+.24*smoothstep(.05,.45,k)+.6*exp(-sq((k-.9)/.07));
    load*=sqrt(max(0.,1.-sq(max(0.,k-.86)/.14)));
  }else if(group==${crown}){
    bow=(-.5*k+.05*sin(3.*clock+5.*k+own*9.))*k;
    load=(.35+.65*smoothstep(0.,.75,k))*sqrt(max(0.,1.-sq(max(0.,k-.72)/.28)));
  }else if(group==${rudder}){
    long_*=.4+.6*heat.z;
    load=smoothstep(0.,.3,k)*sqrt(max(0.,1.-sq(max(0.,k-.86)/.14)));
    bow=-.12*k*k;
  }else{
    // Hackles are pointed, the feathers of the breast are round.
    float point=smoothstep(.36,.18,wide/long_);
    load=smoothstep(0.,.25,k)*mix(sqrt(max(0.,1.-sq(max(0.,k-.55)/.45))),1.2*pow(1.-k,.75),point);
    bow=(-.16+.03*sin(2.6*clock-9.*foot.z+7.*own))*k*k;
    sweep=.1*(own-.5)*k*k;
  }
  // Feathers overlap like tiles: one side is a little lower than the other.
  float slant=group==${wing}?.2:0.;
  vec3 p=r+long_*(d*k+n*bow+b*sweep)+(b+n*slant)*s*wide*load-n*.18*s*s*wide*load;
  vec3 N=normalize(n-b*(.2*(group==${wing}?1.:0.)-.55*s)-d*2.*bow);
  if(group==${wing}){p.x*=hand;N.x*=hand;}
  else{
    mat3 m;
    p=bent(p,group==${crown}?foot.z:p.z,m);
    N=m*N;
  }
  if(row<0.)N=-N;
  at=(frame*vec4(p,1.)).xyz;
  vN=mat3(frame)*N;
  leaf=vec4(s,k,form.z,own);
  kind=vec3(group==${wing}?u:foot.z,row,long_);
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
// A bird of prey in its best plumage: a pale head, a neck that darkens to the shoulders,
// a bright breast.
const coat = /* glsl */ `
vec3 coat(float z){
  vec3 c=mix(inks[2]*.75,mix(inks[1],inks[2],.35),smoothstep(-.45,.1,z));
  c=mix(c,mix(inks[1],inks[0],.12),smoothstep(-.02,.28,z)*smoothstep(.62,.36,z));
  c=mix(c,mix(inks[1],inks[2],.5)*1.25,smoothstep(.36,.54,z));
  c=mix(c,mix(inks[1],inks[0],.35)*1.35,smoothstep(.56,.82,z));
  return mix(c,mix(inks[0],vec3(1.,.96,.88),.5)*1.5,smoothstep(.82,1.,z));
}
`;
const featherFragment = /* glsl */ `
${shared}
${coat}
void main(){
  float s=leaf.x,x=abs(s),k=leaf.y,own=leaf.w,u=kind.x,row=kind.y,far=k*.5+.3*u;
  int group=int(leaf.z+.5);
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  float inward=dot(n,v);
  if(inward<0.)n=-n;
  // Barbs: fine lines that leave the shaft at an angle.
  float fine=k*kind.z*150.-x*7.,w=fwidth(fine),seen=sat(1.4-.6*w);
  float barb=mix(.5,.5+.5*sin(fine),seen);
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
  }else if(group==${plume}){
    // The fringe is open: only the barbs are there. From afar it is a slim vane.
    float eye=smoothstep(.79,.85,k),wave=k*kind.z*210.-11.*x+2.*sin(40.*k+30.*own);
    float comb=mix(.5,.5+.5*sin(wave),sat(1.5-.8*fwidth(wave)));
    if(eye<.5&&x>.66+.34*comb)discard;
    c=mix(mix(inks[2]*.7,inks[1],.1+.8*k+.3*(comb-.5)),inks[0],.6*smoothstep(.35,0.,x)*(.3+.7*k));
    vec2 q=vec2((k-.905)*10.5,s*.82);
    float r=length(q),fw=fwidth(r)+.01;
    vec3 ring=mix(inks[1],inks[0]*1.3,smoothstep(.86+fw,.86-fw,r));
    ring=mix(ring,inks[2]*.85,smoothstep(.66+fw,.66-fw,r));
    ring=mix(ring,ember[1]*1.2,smoothstep(.46+fw,.46-fw,r));
    ring=mix(ring,inks[2]*.1,smoothstep(.27+fw,.27-fw,length(q-vec2(.05,0.))));
    c=mix(c,ring*(.8+.25*barb),eye);
    c*=.85+.7*lightBand(int(own*11.99));
    far=k*.6;
  }else if(group==${crown}){
    c=mix(mix(inks[0],inks[1],.4),inks[2],smoothstep(.1,.75,k));
    c=mix(c,ember[0]*1.3,smoothstep(.8,.97,k+.08*x));
    c*=.85+.7*lightBand(int(own*11.99));
    far=k*.6;
  }else if(group==${rudder}){
    c=mix(inks[1],inks[2],smoothstep(.1,.8,k));
    c=mix(c,inks[0]*1.1,smoothstep(.9,.95,k+.03*x));
    far=.3+.4*k;
  }else{
    c=coat(u-kind.z*k*.6)*(.72+.56*own);
    // In the shade of the one above, and a fine bright hem.
    c*=mix(.2,1.,smoothstep(.12,.7,k));
    c=mix(c,mix(inks[1],inks[0],.75),.6*smoothstep(.8,1.,k+.16*x*x));
    far=.12+.15*own;
    thin=.35;
  }
  c*=.8+.32*barb;
  c=mix(c,mix(inks[0],vec3(1.),.35),shaft*(group==${down}?.16:.5)*(1.-.5*k));
  c*=mix(1.,.72,smoothstep(.75,1.,x)*step(k,.9));
  c=lit(c,n,v,thin)*heat.y;
  if(fire>0.){
    // The quills are lit from within, and their ends are flames.
    float run=noise(vec2(u*17.+s*.8+3.*own,k*kind.z*6.-3.4*clock));
    run=.62*run+.38*noise(vec2(u*41.+s*2.1,k*kind.z*13.-5.2*clock));
    float f=group==${wing}?smoothstep(.72-.3*fire,1.2-.15*fire,k+.42*(run-.5))
      :group==${down}?smoothstep(.5,1.15,k+.6*(run-.5))*smoothstep(.95,.3,u)*.8:smoothstep(.2,1.,k+.6*(run-.5))*.8;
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
${spineGLSL}
uniform mat4 frame;
attribute vec4 joint,paint;
varying vec4 tint;
void main(){
  mat3 m;
  at=(frame*vec4(bent(position,position.z,m),1.)).xyz;
  vN=mat3(frame)*(m*normal);
  tint=paint;
  leaf=vec4(joint.w,0.,0.,0.);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
const skinFragment = /* glsl */ `
${shared}
${coat}
varying vec4 tint;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN),c;
  if(dot(n,v)<0.)n=-n;
  int matter=int(tint.w+.5);
  const vec3 horn=vec3(1.,.66,.2);
  if(matter==0){
    // Fine feathers that run back from the bill.
    float x=tint.x,y=tint.y,grain=noise(vec2(atan(y,tint.z)*16.,x*60.));
    c=coat(x)*mix(.3,.78+.3*grain,smoothstep(.96,1.02,x));
    // The dark line through the eye, and the skin at the gape.
    float line=(y-.018+.32*max(0.,1.1-x)-.25*max(0.,x-1.14))/mix(.007,.016,smoothstep(1.,1.1,x));
    c=mix(c,inks[2]*.1,.95*exp(-line*line)*smoothstep(1.0,1.06,x));
    c=mix(c,horn,smoothstep(1.156,1.163,x+.25*abs(y)));
    c=lit(c,n,v,0.);
  }else if(matter==1){
    float mouth=tint.z;
    c=mix(horn,vec3(.16,.07,.05),smoothstep(.45,1.,tint.x)*(1.-.4*mouth));
    c=lit(c*(1.-.45*mouth),n,v,0.);
    c+=mix(lampInk,vec3(1.),.5)*.5*pow(sat(dot(normalize(vec3(-.35,.75,.75)+v),n)),40.);
  }else{
    vec3 e=normalize(tint.xyz);
    float r=length(vec2(e.x-.2,e.y+.05));
    c=mix(vec3(1.7,1.,.2),vec3(.9,.28,.02),smoothstep(.35,.75,r));
    c=mix(vec3(.004),c,smoothstep(.33,.39,r))*smoothstep(.86,.72,r);
    c+=vec3(1.7)*smoothstep(.17,.1,length(vec2(e.x-.42,e.y-.25)));
    // The brow keeps the upper part in shade.
    c*=1.-.75*smoothstep(.25,.6,e.y);
  }
  c*=heat.y;
  float far=.1;
  ${burning}
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;

// The two halves of a bird, once; any number of birds are drawn from them.
export function* hatchery() {
  return [yield* plumage(), yield* carved()];
}
export class Bird {
  constructor(w, [feathers, skin], lamp, lampInk, inks) {
    this.own = {
      frame: uniform(new T.Matrix4()),
      rig: uniform(Array.from({ length: 3 * quills }, () => new T.Vector3())),
      spine: uniform(Array.from({ length: 2 * joints }, () => new T.Vector3())),
      breath: uniform(0),
      draft: uniform(new T.Vector3(0, 0, -1)), // where its flames blow
      fire: uniform(0),
      heat: uniform(new T.Vector4(0, 1, 1, 0.3)),
      inks: uniform(inks),
      lampAt: uniform(lamp),
      lampInk: uniform(lampInk),
    };
    this.group = new T.Group();
    const u = { ...w.uniforms, ...this.own },
      both = { side: T.DoubleSide, forceSinglePass: true };
    this.group.add(noCull(feathers, shader(u, featherVertex, featherFragment, both), 4));
    this.group.add(noCull(skin, shader(u, skinVertex, skinFragment, both), 4));
    this.group.visible = false;
    w.scene.add(this.group);
    pose(this.own.rig.value, 1, [0.1, 0.05, 0]);
    this.stand([0, 0, 0], [0, 0, 1], [0, 1, 0], 1);
    this.bend([0, 0, 1], [0, 0, 1], [0, 1, 0], () => [0, 0, 1]);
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
  // All in directions of the world: the way of the neck halfway up, the way the head
  // looks, where its crown is, and the way that the train came at a distance k behind.
  bend(neck, look, top, came) {
    const list = this.own.spine.value,
      own = (d) => unit(this.axes.map((e) => dot(e, d))),
      [middle, face, crest] = [neck, look, top].map(own);
    let p = [0, 0, chest],
      back = [0, 1, 0];
    const put = (i, at, up) => {
      list[i].set(...at);
      list[joints + i].set(...up);
    };
    stations.forEach((z, i) => {
      if (z >= rump - 1e-6 && z <= chest + 1e-6) put(i, [0, 0, z], back);
      else if (z > chest) {
        const u = (z - short / 2 - chest) / (nape - 0.08 - chest),
          rise = smooth(-0.05, 0.42, u),
          bow = smooth(0.42, 1, u),
          way = unit([0, 1, 2].map((k) => mix(mix(k === 2 ? 1 : 0, middle[k], rise), face[k], bow))),
          turn = smooth(0.1, 1, u);
        p = along(p, way, short * slender);
        put(i, p, unit([0, 1, 2].map((k) => mix(k === 1 ? 1 : 0, crest[k], turn))));
      }
    });
    p = [0, 0, rump];
    for (let i = links - 1; i >= 0; i--) {
      const way = own(came((links - i - 0.5) * far));
      p = along(p, way, -far);
      back = unit(along(back, way, -dot(back, way)));
      put(i, p, back);
    }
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
