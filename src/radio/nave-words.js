// The song title is cut into the floor, as the names on the ledger stones of a
// church are: V cuts that the light of the windows finds, one wall in shadow and
// one catching it. A small ParticleGAN that learned from photographs of Roman
// lettering in marble carves them (training/matter/nave.md): it gets only the
// strokes a mason would draw, and puts in the serifs, the wedge ends, the depth,
// the chips and the dirt. The stone belongs to the floor, so we walk up to it,
// stop to read, and walk on over it.
import * as T from 'three';
import { inscribe, wordsGLSL } from './words.js';
import { matterGLSL } from './matter.js';
import { uniform } from '../world.js';

const AHEAD = 11.8, // meters before us, where we come to stand and read
  EM = 0.064, // of the height of the picture
  BETWEEN = 5.5, // meters: the longest line, between the candelabra
  SLOWING = 1.2; // per second, as the walk in nave.js comes to rest

// For the floor's vertex shader: the stones under the writing lie still.
export const stillGLSL = /* glsl */ `
uniform vec3 calm;  // middle of the writing across and ahead, and how much of it is there
float resting(float x,float d){
  return 1.-calm.z*smoothstep(7.5,5.,abs(d-calm.y))*smoothstep(5.6,3.8,abs(x-calm.x));
}
`;

export const castGLSL = /* glsl */ `
${wordsGLSL}
${matterGLSL}
uniform vec4 lectern;  // middle of the line across and ahead, one em across and in depth
// The depth alone, one read: stone does not stir, so there is only one painting.
float relief(vec2 p){
  vec2 uv=vec2((p.x+.75)/matterBox.x,.5-(p.y-.32)/matterBox.y);
  return matterBox.w<.5||uv.x<=0.||uv.x>=1.?.75:texture2D(matterNew,vec2(uv.x*.5+.5,uv.y)).r;
}
// c: the stone as it is lit. at: across and ahead on the floor. base: its own
// colour. light: of the windows. top: 1 on the upper face.
vec3 carved(vec3 c,vec2 at,vec3 base,vec3 light,float top){
  if(wordsTake.z<=0.||top<.5)return c;
  vec2 p=(at-lectern.xy)/lectern.zw;
  p+=vec2(.5*wordsBox.x,.3);
  vec2 half_=vec2(.5*wordsBox.x,.5*wordsBox.y-.3);
  vec2 off=(p-vec2(half_.x,.3))/(half_+vec2(1.6,1.1));
  if(dot(off,off)>2.2)return c;
  vec4 n=texture2D(grit,p*.13+.37);
  Matter m=matter(p);
  // Cut from the start of the line to its end; worn away in patches.
  float front=wordsTake.x*(wordsBox.x+2.4)-.7-p.x-1.4*(n.r-.5);
  float cut=smoothstep(0.,.7,front)*(1.-smoothstep(n.g*.6,n.g*.6+.4,wordsTake.y))*wordsTake.z;
  float near=smoothstep(-.5,-.2,m.d)*cut;
  float h=mix(.75,m.height,near),deep=max(0.,.72-h);
  // A window's light pooled on the stones that are written on.
  float pool=smoothstep(1.35,.25,length(off)+.5*(n.b-.5))*smoothstep(0.,.25,wordsTake.x)*(1.-wordsTake.y)*wordsTake.z;
  vec3 tint=light/max(.001,max(light.r,max(light.g,light.b)));
  tint=mix(tint,vec3(1.,.8,.58),.55);
  float lum=dot(m.tone,vec3(.3,.6,.1));
  vec3 stone=(base*1.4+.085)*tint*mix(1.,clamp(1.+1.7*(lum-.5),.45,1.7),near);
  c=c*(1.-.35*pool)+stone*pool*1.9;
  // The groove: dark at its bottom, its near wall catching the light from above,
  // its far wall turned from it.
  float above=mix(.75,relief(p+vec2(-.008,.024)),near),below=mix(.75,relief(p-vec2(-.008,.024)),near);
  float lit_=clamp((below-above)*3.6,-1.,1.);
  float inside=max(smoothstep(.04,.34,deep),.85*smoothstep(.3,.75,m.cover)*near);
  c*=1.-.86*inside*(1.-.6*max(0.,lit_));
  c*=1.+min(0.,lit_)*.6;
  c+=(tint*.8+.12)*max(0.,lit_)*(1.-.5*inside)*pool;
  // Stone newly cut is pale with its own dust.
  c+=vec3(.16,.13,.11)*smoothstep(1.1,.2,front)*step(0.,front)*(1.-wordsTake.x*wordsTake.x)*inside;
  return c;
}
`;

// ready(): there is a floor, and there will be while we read. walk: how fast we go
// and how far we have come.
export function cast(w, ready, walk) {
  const u = w.uniforms;
  u.lectern = uniform(new T.Vector4(0, AHEAD, 0.5, 2));
  u.calm = uniform(new T.Vector3());
  const words = inscribe(w, 'nave', {
    rows: 2,
    longest: 14,
    seen: () => (ready() && w.camera.aspect > 1.3 ? 1 : 0),
  });
  let far = AHEAD,
    from = 0;
  w.updates.push(() => {
    const { trek, speed } = walk();
    if (u.wordsTake.value.z > 0) {
      u.lectern.value.y = far - (trek - from);
      u.calm.value.set(0, u.lectern.value.y, u.wordsTake.value.z);
      return;
    }
    u.calm.value.z = 0;
    const { camera } = w,
      high = 2 * Math.tan((camera.fov * Math.PI) / 360) * AHEAD,
      em = Math.min(EM * high, BETWEEN / Math.max(1, words.box.x)),
      tall = Math.max(2.2, camera.position.y),
      // Two rows reach nearer, so they lie a little farther off.
      ahead = words.box.z > 1 ? AHEAD + 1.2 : AHEAD;
    from = trek;
    far = ahead + speed / SLOWING;
    u.lectern.value.set(0, far, em, (1.2 * em * Math.hypot(tall, ahead)) / tall);
  });
  return words;
}
