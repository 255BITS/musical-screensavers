import * as T from 'three';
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
    this.strip = sample(new T.DataTexture(this.sound.pixels, taps, 3));
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
  }
  attach(world, name, seed) {
    const { packed } = makeBoard(this.sound.mold, name, seed);
    world.board = sample(new T.Data3DTexture(packed, width, height, depth * 2));
    if (world.uniforms?.voices) world.uniforms.voices.value = this.strip;
  }
  play(t, music) {
    const was = this.sound.active;
    const muted = this.reduce.matches || (MIDWINTER_QA && window.testMute?.includes?.('overtones'));
    const active = this.sound.step(t, music, muted);
    if (was || active) this.strip.needsUpdate = true;
  }
  bind(world, u) {
    u.voices.value = this.strip;
    u.soundboard.value = world.board;
    u.sounding.value = this.sound.active ? 1 : 0;
  }
}

export const strikesGLSL = /* glsl */ `
uniform highp sampler2D voices;
vec4 excitationAt(float lane,float distanceAlong) {
  vec4 a=texture(voices,vec2((.5+63.*clamp(distanceAlong,0.,1.))/64.,(lane+.5)/3.));
  return vec4(a.r,(255.*a.gba-128.)/127.);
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
 float peak=max(max(c.r,c.g),c.b);
 float pigment=max(.0,peak-min(min(c.r,c.g),c.b));
 float rim=smoothstep(.013,.26,length(fwidth(c)))+.36*smoothstep(.018,.57,length(hot));
 float mask=smoothstep(.018,.23,peak)*(.36+.37*min(rim,1.)+.34*smoothstep(.038,.3,pigment));
 if(inscription.z>0.) {
   vec2 gap=abs(st-inscription.xy)/inscription.zw;
   mask*=smoothstep(.48,.87,max(gap.x,gap.y));
 }
 vec3 strength=vec3(lo.r,mid.r,hi.r)*(.27+.82*ear.xyz);
 strength*=vec3(1.,.91,.58+.52*rim);
 float light=dot(strength,vec3(1.));
 strength*=mask/(1.+.58*light);
 vec3 response=lo.gba*ear.r+mid.gba*ear.g+hi.gba*ear.b;
 // Make a crest visible by laying a gently darkening trough behind it.
 float pressure=(.47*response.x+.42*response.y)*mask;
 vec2 flow=vec2(path.w-.5,.5-ear.w);
 vec3 warm=vec3(1.,.6,.29),cool=vec3(.32,.85,1.);
 vec3 accent=mix(warm,cool,clamp(.49+.54*response.z+.26*flow.x,.0,1.));
 vec3 lightness=strength.r*mix(c,warm,.34)+strength.g*mix(c,accent,.46)+strength.b*mix(c,cool,.49);
 vec3 reflected=c*(1.-.58*c);
 c+=lightness*(1.-.73*c)*.75+reflected*pressure*.37;
 c+=(c.gbr-c.brg)*(.27*strength.g+.13*strength.b)*(.8*response.z+flow.y);
 return max(vec3(.0),c);
}
`;
