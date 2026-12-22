import * as T from 'three';
import { noiseGLSL } from '../shaders.js';
import { noCull, shader, uniform } from '../world.js';
import { facing, pane } from './doorway.js';

// The snow of the village: low drifts under the moon, the long shadow of the
// carousel, the light of its lamps going round, and the big window lying on
// the ground in front of the house.
const vertex = /* glsl */ `
varying vec3 pos;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  pos=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const fragment = /* glsl */ `
${noiseGLSL}
uniform vec3 fogColor;
uniform vec2 fogRange,house,ahead;
uniform float clock,wheel,merry;
varying vec3 pos;
const vec3 moon=vec3(-.36,.95,-.78);
float drifts(vec2 p){
  return .3*noise(p*.55+3.)+.09*noise(p*1.7)+.02*noise(p*vec2(5.,8.)+2.*noise(p*2.));
}
// Whether something round at this height stands before the moon.
float disc(vec2 p,float height,float radius,float soft){
  return smoothstep(radius+soft,radius-soft,length(p+moon.xz*(height/moon.y)));
}
void main(){
  vec2 p=pos.xz;
  float far=distance(pos,cameraPosition),e=.05+.004*far;
  float h=drifts(p);
  vec3 n=normalize(vec3(h-drifts(p+vec2(e,0.)),e,h-drifts(p+vec2(0.,e))));
  float slope=dot(n,normalize(moon));
  float lit=smoothstep(.2,.95,slope);
  // The roof, the floor and the poles, each softer the higher it hangs.
  float shade=.85*disc(p,3.3,2.75,.3);
  shade=max(shade,.9*disc(p,.4,2.75,.08));
  lit*=1.-shade;
  vec3 c=mix(vec3(.075,.12,.3),vec3(.5,.62,.94),lit);
  c+=vec3(.05,.13,.14)*(n.z*.5+.5);
  // Lamps under the roof: rays between the reindeer, as they go by.
  float r=length(p),phi=atan(p.x,p.y);
  float spoke=.62+.38*smoothstep(-.5,.7,cos(8.*(phi-wheel)));
  float ring=exp(-1.05*max(0.,r-2.7));
  c+=vec3(1.,.5,.17)*ring*spoke*(.42+.5*merry)*(.75+.5*n.y);
  // The window, thrown on the snow with its bars.
  vec2 d=p-house;
  float out2=dot(d,ahead),side=dot(d,vec2(ahead.y,-ahead.x));
  float wide=.8+.3*out2;
  float beam=smoothstep(wide+.05+.09*out2,wide-.05-.09*out2,abs(side))*smoothstep(.1,.5,out2)*exp(-.62*out2);
  c+=vec3(1.,.47,.14)*beam*1.35;
  // Crystals that catch the light one after another.
  vec2 g=p*34.,cell=floor(g);
  float s=hash21(cell);
  vec2 q=fract(g)-.2-.6*vec2(hash21(cell+5.3),hash21(cell+8.1));
  float glint=pow(max(0.,sin(s*511.+clock*(.5+s)+7.*dot(normalize(cameraPosition-pos).xz,vec2(1.,.6)))),18.);
  float tiny=smoothstep(17.,5.,far);
  c+=(vec3(.8,.9,1.)*(.25+lit)+vec3(1.,.6,.3)*(ring+beam))*step(.8,s)*glint*exp(-dot(q,q)*26.)*2.6*tiny;
  float t=max(0.,far-fogRange.x)/fogRange.y;
  gl_FragColor=vec4(mix(c,fogColor,1.-exp(-t*(.6+t))),1.);
}`;

export function snowfield(w) {
  const wheel = uniform(0),
    merry = uniform(1);
  const { fogColor, fogRange, clock } = w.uniforms;
  const house = uniform(new T.Vector2(pane.x, pane.z)),
    ahead = uniform(new T.Vector2(facing.x, facing.z));
  const mesh = noCull(
    new T.CircleGeometry(1, 96).rotateX(-Math.PI / 2),
    shader({ fogColor, fogRange, clock, wheel, merry, house, ahead }, vertex, fragment),
    -1.5,
  );
  mesh.position.y = 0.015;
  w.scene.add(mesh);
  return { mesh, wheel, merry };
}
