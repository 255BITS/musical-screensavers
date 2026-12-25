import * as T from 'three';
import { Foresight } from './foresight.js';
import { width, height, depth, taps, makeBoard, Overtones } from './overtones.js';

// One small response strip is shared by every material in both worlds.
// Values already contain the superposed, retarded responses of all the
// notes in the last instant. No per-pixel loop over the score.
function sample(texture) {
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export class Conduction {
  constructor(nets, seed) {
    this.sound = new Overtones(nets, seed);
    this.strip = sample(new T.DataTexture(this.sound.stroke.pixels, taps, 3));
    this.foresight = new Foresight(seed);
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
  }
  attach(world, name, seed) {
    const { packed } = makeBoard(this.sound.mold, name, seed);
    world.board = sample(new T.Data3DTexture(packed, width, height, depth * 2));
    world.stroke = this.sound.stroke;
    world.foresight = this.foresight;
    if (world.uniforms?.voices) world.uniforms.voices.value = this.strip;
  }
  play(t, music) {
    const was = this.sound.active;
    this.foresight.step(t, music, this.reduce.matches);
    const muted = this.reduce.matches || (MIDWINTER_QA && window.testMute?.includes?.('overtones'));
    const active = this.sound.step(t, music, muted);
    if (was || active) this.strip.needsUpdate = true;
  }
  // A world that sets `stain` below 1 takes that much less color from the notes.
  bind(world, u) {
    u.voices.value = this.strip;
    u.soundboard.value = world.board;
    u.sounding.value = this.sound.active && !(MIDWINTER_QA && window.testMute?.includes?.('pigment')) ? (world.stain ?? 1) : 0;
  }
}

export const strikesGLSL = /* glsl */ `
uniform highp sampler2D voices;
vec4 excitationAt(float lane,float distanceAlong) {
  vec4 a=texture(voices,vec2((.5+${taps - 1}.*clamp(distanceAlong,0.,1.))/${taps}.,(lane+.5)/3.));
  return vec4(a.r,(255.*a.gba-128.)/127.);
}
float shareOf(vec4 note,float seat) {
  float a=6.2831853*seat;
  float share=clamp(.49*note.r+.51*dot(note.ba,vec2(cos(a),sin(a))),0.,note.r);
  return share*(.29+.71*share/max(1./255.,note.r));
}
float partAt(float lane,float d,float seat){return shareOf(excitationAt(lane,d),seat);}
vec3 chordAt(float d,float seat) {
 return vec3(partAt(0.,d,seat),partAt(1.,d,seat),partAt(2.,d,seat));
}
`;

// Read the picture underneath the lettering. The network chooses when
// a note reaches this part of the picture and how much of each voice
// the material conducts. Dark space stays dark. No camera displacement.
export const conductionGLSL = /* glsl */ `
${strikesGLSL}
uniform highp sampler3D soundboard;
uniform float sounding;
vec3 conduct(vec3 c,vec3 hot) {
 float y=dot(c,vec3(.25,.61,.14));
 // Luminance moves only between slice centres 0..3 and 4..7.
 // Even a saturated pixel cannot interpolate across the join.
 vec3 site=vec3(st.x,1.-st.y,.0625+.375*clamp(y,0.,1.));
 vec4 path=texture(soundboard,site);
 vec4 ear=texture(soundboard,site+vec3(0.,0.,.5));
 vec4 lo=excitationAt(0.,path.x), mid=excitationAt(1.,path.y), hi=excitationAt(2.,path.z);
 // Rotate pigment where the material has texture. Project the change
 // onto a plane of constant luma, then shorten it to fit the gamut.
 vec3 luma=vec3(.2126,.7152,.0722);
 vec3 spin=c.gbr-c.brg;
 spin-=dot(spin,luma);
 float rim=smoothstep(.012,.24,length(fwidth(c))+.055*length(hot));
 float mask=.19+.81*rim;
 if(inscription.z>0.) {
   vec2 gap=abs(st-inscription.xy)/inscription.zw;
   mask*=smoothstep(.48,.87,max(gap.x,gap.y));
 }
 float brush=dot(vec3(lo.r,-mid.r,hi.r),ear.xyz*vec3(.74,1.,.62))+
             .43*(lo.g+mid.g-hi.g)+dot(vec2(path.w,ear.w)-.5,vec2(lo.b,hi.a));
 vec3 shift=spin*(.23*sounding*clamp(brush,-1.,1.)*mask);
 vec3 room=mix(c,1.-c,step(vec3(0.),shift))/max(abs(shift),vec3(1e-5));
 return c+shift*clamp(min(min(room.x,room.y),room.z),0.,1.);
}
`;
