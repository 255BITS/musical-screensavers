import * as T from 'three';
import { noiseGLSL } from './shaders.js';
import { noCull, shader, uniform } from './world.js';
import { lineGLSL, pieceGLSL, spineTexture } from './radio/hide.js';
import { cat, lines, poses, rig, stations } from './radio/stardust-cat.js';

// The ginger tabby of the house, tuft by tuft. He sits behind the hills, with
// the moon at his back and the windows of the village under his chin.
const common = /* glsl */ `
${noiseGLSL}
uniform float clock;
uniform vec4 seat; // where he sits, and his size
uniform vec4 mien; // -, ears, lids, pupils
uniform vec3 laid; // how firmly each fore paw rests, and how far off the wood ends
uniform vec3 skyLight,mist;
varying vec3 at,vN,rest,inner;
varying vec4 tint,spot;
float sat_(float x){return clamp(x,0.,1.);}
`;
const posed = /* glsl */ `
${common}
uniform vec3 skull,ahead,over;
uniform float flick;
${lineGLSL(stations)}
// A paw that rests lies over the trees, so it is drawn as near as their front row.
vec4 seen(int k,float u){
  vec4 e=viewMatrix*vec4(at,1.);
  if(k==2||k==3){
    float d=-e.z,near=min(d,laid.z+.15*(d-laid.z));
    e.xyz*=mix(1.,near/d,(k==2?laid.x:laid.y)*smoothstep(.25,.5,u));
  }
  return projectionMatrix*e;
}
mat2 spun(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
void hang(vec4 joint,vec3 o,vec3 n,out vec3 p,out vec3 N){
  int k=int(joint.x+.5);
  vec3 c;mat3 m;
  if(k<${lines})line(k,joint.y,c,m);
  else{
    c=skull;m=mat3(ahead,over,cross(ahead,over));
    // His mouth is shut.
    if(k==7)o=mix(vec3(.66,-.4,0.),o,.02);
    else if(k==8){
      vec3 root=vec3(0.,.55,.55*joint.w);
      float lay=mien.y+flick*step(0.,joint.w);
      mat2 r=spun(.7*lay);
      o-=root;
      o.xy=r*o.xy;n.xy=r*n.xy;
      o.zy=spun(-.35*lay*joint.w)*o.zy;
      o+=root;
    }
  }
  p=(c+m*o)*seat.w+seat.xyz;
  N=m*n;
}
`;
const fur = /* glsl */ `
// The stripes of a tabby, in the coordinates of his rest: along a line of the
// body, or on the skull, where x is forward and z to the side.
vec3 pelt(vec3 o,vec4 joint,float own){
  int k=int(joint.x+.5);
  float dark=0.,pale=0.,u=joint.y,wob=.5*sin(o.z*5.+u*9.)+.25*(own-.5);
  if(k==0){
    float back=smoothstep(-.5,.3,o.y);
    dark=smoothstep(-.1,.35,sin(u*27.+wob*1.8))*back;
    pale=smoothstep(.55,.72,u)*smoothstep(-.1,-.5,o.y+.12*wob);
  }else if(k<6){
    dark=smoothstep(.3,.65,sin(u*(k==1?46.:30.)+wob));
    pale=k==1?0.:smoothstep(.84,.88,u+.03*own);
    if(k==1)dark=max(dark,smoothstep(.88,.94,u));
  }else{
    // An M on the brow, rings on the cheeks, a line from the eye.
    float z=abs(o.z);
    float brow=smoothstep(.32,.5,o.y)*smoothstep(1.,.5,o.x);
    dark=brow*smoothstep(-.1,.35,cos(z*15.+.8*o.x-.3+.5*wob));
    float cheek=smoothstep(.55,.75,z)*smoothstep(.75,.3,o.x);
    dark=max(dark,cheek*smoothstep(0.,.4,sin(o.y*14.+o.x*7.+wob)));
    dark=max(dark,smoothstep(.055,.03,abs(o.y-.14+.42*(z-.72)))*smoothstep(.66,.72,z)*smoothstep(.85,.6,o.x+0.));
    pale=smoothstep(-.12,-.24,o.y+.08*wob-.12*smoothstep(.62,.9,o.x))*smoothstep(.25,.55,o.x);
    pale=max(pale,smoothstep(.2,.14,length((o.yz-vec2(.36,sign(o.z)*.44))*vec2(1.3,1.)))*step(.4,o.x)*.75);
    if(k==8)dark=.55*smoothstep(.55,1.,joint.y);
  }
  vec3 c=mix(vec3(.80,.27,.055),vec3(.93,.42,.12),own);
  c=mix(c,vec3(.27,.062,.016),.88*dark*(1.-pale));
  return mix(c,vec3(.95,.82,.64),pale);
}
// Moon behind, village below, and the lights of the tree in front.
vec3 lit(vec3 base,vec3 n,vec3 v,float tip){
  float nv=sat_(dot(n,v));
  float low=exp(-.075*max(0.,at.y-6.));
  vec3 c=base*mix(vec3(.13,.085,.17),vec3(.16,.21,.42)*(.6+.6*skyLight),n.y*.5+.5);
  c+=base*vec3(1.,.66,.40)*.62*sat_(dot(n,normalize(vec3(.34,.30,.9)))*.8+.2);
  // The windows light him from below, a little restless.
  c+=(base*.85+.12)*vec3(1.,.52,.2)*1.55*low*sat_(.5-.75*n.y+.4*n.z)*(.93+.07*sin(clock*2.3+at.x*.4));
  c*=mix(.42,1.12,tip);
  float rim=pow(1.-nv,2.4)*sat_(dot(n,normalize(vec3(-.12,.8,-.5)))+.45);
  c+=vec3(.62,.72,1.)*rim*(.25+.95*tip);
  return c;
}
// The glow and the breath of the village lie on what is far down.
vec3 hazy(vec3 c){float deep=smoothstep(12.,4.,at.y);return mix(c,mix(mist,vec3(.52,.25,.2),deep),.08+.36*deep);}
`;
const skinVertex = /* glsl */ `
${posed}
attribute vec4 joint,paint;
void main(){
  vec3 q=position,p,n;
  q.y+=joint.z*sin(2.1*clock+joint.w*1.7);
  hang(joint,q,normal,p,n);
  at=p;vN=n;rest=position;
  inner=paint.w>2.5&&paint.w<3.5?paint.xyz:position;
  tint=paint;spot=joint;
  gl_Position=seen(int(joint.x+.5),joint.y);
}
`;
const skinFragment = /* glsl */ `
${common}
${fur}
uniform vec2 gaze;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  int matter=int(tint.w+.5);
  vec3 c=lit(pelt(rest,spot,.4),n,v,.35);
  if(matter==0&&spot.x>5.5&&rest.x>.6){
    // The line under the nose, and the smile it ends in.
    float z=abs(rest.z),bow=-.315-.09*sin(min(z,.24)*13.);
    float line=min(max(abs(rest.y-bow),z-.24),max(z,max(rest.y+.2,-.33-rest.y)));
    c*=mix(.45,1.,smoothstep(.004,.022,line));
  }
  if(matter==3){
    vec3 e=normalize(inner);
    vec3 look=normalize(vec3(1.,gaze.y,gaze.x+.1*spot.w));
    vec3 a=normalize(cross(vec3(0.,1.,0.),look)),b=cross(look,a);
    vec2 q=vec2(dot(e,a),dot(e,b));
    float r=length(q),t=atan(q.y,q.x);
    float slit=(length(q/vec2(mix(.12,.56,mien.w),.6))-1.)*mix(.16,.5,mien.w);
    float ray=.76+.24*sin(37.*t+3.*sin(5.*t))*sin(19.*t+8.*r);
    vec3 i=mix(vec3(.72,.74,.10),vec3(.20,.46,.07),smoothstep(.42,.8,r))*ray*(1.2-.5*smoothstep(-.2,.7,q.y));
    i=mix(vec3(.006,.004,.012),i,smoothstep(-.01,.05,slit));
    i*=smoothstep(.93,.8,r);
    // Moonlight, and a little of the village.
    i+=vec3(1.5)*smoothstep(.13,.08,length(q-vec2(-.24,.32)));
    i+=vec3(1.,.6,.25)*.7*smoothstep(.2,.02,length((q-vec2(.2,-.34))*vec2(.8,1.6)));
    float open=mien.z,top=mix(-.32,.8,open)-.34*q.x*q.x-.05*q.x*spot.w,low=mix(-.36,-.9,open)+.4*q.x*q.x;
    float lid=min(top-q.y,q.y-low);
    vec3 skin=lit(vec3(.55,.17,.04),n,v,.6);
    c=mix(skin,i,smoothstep(-.01,.02,lid));
    c*=mix(1.,.2+.8*smoothstep(0.,.09,lid),step(0.,lid));
    c*=1.-.75*exp(-abs(lid)*24.)*step(lid,0.);
  }else if(matter==1)
    c=lit(mix(vec3(.78,.26,.20),vec3(.95,.52,.36),smoothstep(0.,.7,tint.y)),n,v,.62);
  else if(matter==2){
    c=lit(vec3(.86,.26,.24),n,v,.85);
    c+=vec3(.6)*pow(sat_(dot(normalize(v+vec3(-.2,.9,.3)),n)),26.);
  }else if(matter==4)c=vec3(.95,.93,.98)*.9;
  gl_FragColor=vec4(hazy(c),1.);
}
`;
const coatVertex = /* glsl */ `
${posed}
${pieceGLSL}
varying vec2 leaf;
void main(){
  vec3 d=way.xyz,n=normalize(face.xyz-d*dot(face.xyz,d));
  float lift=hinge.z*sin(1.6*clock+9.*hinge.w+3.*hinge.y);
  vec3 e=d;d=e*cos(lift)+n*sin(lift);n=n*cos(lift)-e*sin(lift);
  vec3 p,N,q,M;
  piece(d,n,p,N);
  hang(hinge,p,N,q,M);
  at=q;vN=M;rest=foot.xyz;
  tint=coat;spot=hinge;inner=p;
  leaf=position.xy;
  gl_Position=seen(int(hinge.x+.5),hinge.y);
}
`;
const coatFragment = /* glsl */ `
${common}
${fur}
varying vec2 leaf;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float own=tint.x,k=leaf.y;
  // Every tuft is combed into fine hairs, each of a length and a shade of its own.
  float hairs=leaf.x*4.5+own*31.,strand=hash21(vec2(floor(hairs),own*57.)),part=abs(fract(hairs)-.5)*2.;
  if(k>.74+.27*strand-.3*part*part)discard;
  vec3 c=lit(pelt(rest,spot,own)*(.72+.26*own+.34*strand)*(1.-.35*part*part*smoothstep(.1,.5,k)),n,v,smoothstep(.0,.75,k));
  // A few flakes have settled on him.
  float up=sat_(n.y*1.6-.35),flake=step(.90,fract(own*17.3))*smoothstep(.55,.8,k);
  c=mix(c,vec3(.72,.79,1.),flake*up);
  gl_FragColor=vec4(hazy(c),1.);
}
`;

// The end of a fore paw: four toes, and pink pads under them.
const toesVertex = /* glsl */ `
${posed}
void main(){
  int k=2+gl_InstanceID;
  vec3 c;mat3 m;
  line(k,.97,c,m);
  // Toes bulge out of the round.
  vec3 q=position;
  float toe=abs(sin((atan(q.z,.75+.4*q.x)*3.1)));
  float rests=k==2?laid.x:laid.y;
  q*=1.+mix(.09,.24,rests)*toe*smoothstep(-.2,.7,q.x);
  at=(c+m*(q*mix(vec3(.27,.31,.35),vec3(.27,.25,.37),rests)+vec3(.05,0.,0.)))*seat.w+seat.xyz;
  vN=m*normalize(normal/vec3(.27,.31,.35));
  rest=q;inner=q;tint=vec4(0.);spot=vec4(rests);
  gl_Position=seen(k,1.);
}
`;
const toesFragment = /* glsl */ `
${common}
${fur}
float bean(vec2 p,vec2 c,vec2 r){return smoothstep(1.12,.88,length((p-c)/r));}
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  vec2 q=rest.zy;
  float end=smoothstep(.05,.3,rest.x);
  vec3 c=vec3(.95,.82,.64)*(.82+.18*noise(rest.yz*vec2(60.,14.)));
  float split=exp(-abs(abs(q.x)-.33)*30.)+exp(-abs(q.x)*30.);
  split=mix(split,exp(-abs(abs(q.x)-.41)*13.)+exp(-abs(q.x)*13.),spot.x);
  c*=1.-mix(.45,.72,spot.x)*split*smoothstep(mix(.15,-.9,spot.x),mix(.5,-.2,spot.x),q.y);
  vec2 z=vec2(abs(q.x),q.y);
  float pads=max(bean(z,vec2(.17,.42),vec2(.135,.17)),bean(z,vec2(.50,.20),vec2(.13,.17)));
  pads=max(pads,max(bean(z,vec2(.16,-.20),vec2(.22,.19)),bean(q,vec2(0.,-.1),vec2(.24,.17))));
  // The pads are under a paw that rests.
  pads*=1.-smoothstep(.3,.9,spot.x);
  c=mix(c,vec3(.92,.36,.33),pads*end);
  c=lit(c,n,v,.72);
  c*=1.-.45*spot.x*smoothstep(.35,-.7,rest.y);
  c+=vec3(.35,.25,.25)*pads*end*pow(sat_(dot(normalize(v+vec3(-.2,.9,.3)),n)),14.);
  gl_FragColor=vec4(hazy(c),1.);
}
`;

// It takes a while to comb him, so it is done once and kept.
let combed = null;
export function* houseCat(w) {
  combed ??= yield* cat.steps();
  const { texture, put } = spineTexture(stations, lines);
  const u = {
    clock: w.uniforms.clock,
    skyLight: w.uniforms.skyLight,
    mist: uniform(new T.Color(0x6a4a78)),
    spine: uniform(texture),
    skull: uniform(new T.Vector3()),
    ahead: uniform(new T.Vector3(0, 0, 1)),
    over: uniform(new T.Vector3(0, 1, 0)),
    seat: uniform(new T.Vector4()),
    mien: uniform(new T.Vector4(0, 0, 1, 0.4)),
    gaze: uniform(new T.Vector2()),
    laid: uniform(new T.Vector3(0, 0, 50)),
    flick: uniform(0),
  };
  const group = new T.Group();
  group.name = 'Kitten';
  const skin = noCull(combed.skin, shader(u, skinVertex, skinFragment, { side: T.DoubleSide }), 1),
    coat = noCull(combed.coat, shader(u, coatVertex, coatFragment, { side: T.DoubleSide }), 2);
  const ball = new T.InstancedBufferGeometry().copy(new T.SphereGeometry(1, 32, 24));
  ball.instanceCount = 2;
  const toes = noCull(ball, shader(u, toesVertex, toesFragment), 1);
  group.add(skin, coat, toes);
  w.scene.add(group);
  const { dispose } = w;
  w.dispose = () => {
    dispose?.call(w);
    texture.dispose();
  };
  const at = new T.Vector3(),
    side = new T.Vector3();
  // Crouched behind the hills: the back rises beside the head, on the side `back`.
  const pose = { ...structuredClone(poses.sit), curl: 0, hips: 0.3 };
  const crouch = (back, wag) => {
    pose.rump = [2.75 * back + 0.12 * wag, 2.6, -3.95];
    pose.mid = [1.75 * back + 0.06 * wag, 3.05, -3.75];
    pose.chest = [0.55 * back, 2.7, -3.1];
    pose.neck = [0.12 * back, 3.2, -2.75];
    pose.head = [0, 3.85, -2.3];
    pose.toes = [1, -1].map((s) => [2.75 * back + 0.3 * s, 0.3, s === back ? -3 : -4]);
  };
  return {
    group,
    // `prey` is in the world, `laid` as in the shader, `paws` and the rest in his own units.
    sit(t, { x, y, z, size, prey, paws, laid, eyes, pupil, ears, back, stretch = 0 }) {
      u.laid.value.fromArray(laid);
      u.seat.value.set(x, y, z, size);
      at.set(prey.x - x, prey.y - y, prey.z - z)
        .divideScalar(size)
        .sub(side.set(...pose.head));
      const turn = Math.max(-0.62, Math.min(0.62, 0.62 * Math.atan2(at.x, Math.max(0.6, at.z + 1))));
      const lean = 0.35 * stretch * Math.sign(turn);
      crouch(back, stretch * Math.sin(9 * t));
      pose.chest[0] += 0.4 * lean;
      pose.neck[0] += 0.8 * lean;
      pose.head[0] = lean;
      pose.paws = paws;
      const { skull, fwd, up } = rig(put, pose, {
        time: t,
        sway: 1,
        breath: Math.sin(1.4 * t),
        turn,
        tilt: 0.16 * Math.sin(0.5 * t) + 0.2 * turn,
        nod: 0,
      });
      texture.needsUpdate = true;
      u.skull.value.set(...skull);
      u.ahead.value.set(...fwd);
      u.over.value.set(...up);
      side.crossVectors(u.ahead.value, u.over.value);
      const deep = Math.max(0.5, at.dot(u.ahead.value));
      const bound = (v) => Math.max(-0.42, Math.min(0.42, v / deep));
      u.gaze.value.set(bound(at.dot(side)), bound(at.dot(u.over.value)));
      u.mien.value.set(0, ears, eyes, pupil);
      u.flick.value = 0.35 * Math.max(0, Math.sin(2.3 * t)) * Math.max(0, Math.sin(0.9 * t + 1)) ** 4;
    },
  };
}
