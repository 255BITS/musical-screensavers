// The song title in the northern light: a fold of the hem runs across the sky
// in writing, its rays standing on the letters, and the lake holds it upside
// down. The curtains near it give up their light while it is there.
import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, wordsGLSL } from './words.js';

// wordsSky: the middle of the line as a direction (x/-z, y/-z), and one em.
export const wordsRoom = /* glsl */ `
uniform vec4 wordsSky;
vec2 wordsEm(vec2 q){return (q-wordsSky.xy)/wordsSky.z+vec2(0.,.3);}
float wordsNear(vec2 q){
  vec2 p=wordsEm(q);
  vec2 r=vec2(p.x/(.5*wordsBox.x+2.5),(p.y-.3)/(.5*wordsBox.y+2.2));
  return smoothstep(1.3,.45,length(r))*smoothstep(0.,.4,wordsTake.x)*(1.-smoothstep(.5,1.,wordsTake.y))*step(.001,wordsTake.z);
}
`;
export const curtainWords = 'uniform vec4 wordsBox,wordsTake;' + wordsRoom;

export const skyWords =
  wordsGLSL +
  wordsRoom +
  /* glsl */ `
// The hem of the curtain where it has folded itself into writing.
float wordsHem(vec2 p,out Words k){
  k=words(p);
  return smoothstep(-.05,.012,k.d)*penned(k,.07);
}
vec3 skyWords(vec2 q,float aa){
  if(wordsTake.z<=0.)return vec3(0.);
  vec2 p=wordsEm(q);
  p.x+=.5*wordsBox.x;
  float high=.5*wordsBox.y+.3;
  if(p.x<-2.6||p.x>wordsBox.x+2.6||p.y<.3-high-.3||p.y>.3+high+1.8)return vec3(0.);
  // It is cloth, and stirs: more the higher above its hem.
  p.x+=.025*sin(2.3*p.y+1.3*swift+.7*p.x);
  p.y+=.05*sin(1.25*p.x+1.1*swift)+.024*sin(2.9*p.x-1.7*swift);
  // The rays of a curtain: fine and unequal, wandering along it.
  float fine=noise(vec2(p.x*13.+.6*p.y,.7*swift)),broad=noise(vec2(p.x*2.1-.3*swift,.4*swift+5.));
  float grain=noise(vec2(p.x*31.,p.y*1.5-1.4*swift));
  float thin=noise(vec2(p.x*19.,.9*swift+3.));
  float rays=smoothstep(.3,.85,thin)*(.5+1.3*fine)+.12*broad*grain;
  Words k,low,mid,far;
  float ink=wordsHem(p,k);
  float under=wordsHem(p-vec2(0.,.085),low);
  // Each ray climbs its own height, so no second writing stands above the first.
  float lift=.06+.25*noise(vec2(p.x*11.,.5*swift))+.04*broad;
  float near=wordsHem(p-vec2(0.,lift),mid),off=wordsHem(p-vec2(.012*sin(swift+3.*p.x),2.35*lift),far);
  float shimmer=.8+.45*grain+.5*wordsCrest(p.x,1.2);
  // Bright along the foot of every stroke, green within, and streaming upward.
  float foot=ink*(1.-under);
  vec3 green=aurora(.02),pale=mix(green,vec3(.8,1.,.93),.6);
  vec3 c=mix(green*.9+.06,pale*1.55+.2,foot)*ink*shimmer*(.45+.6*fine+.4*thin);
  c+=(mix(green,aurora(.3),.6)*near*.6+aurora(.66)*off*.42)*rays*(1.-ink);
  float head=exp(-sq((wordsTake.x*1.07-k.s)*16.))*(1.-step(1.,wordsTake.x));
  c+=pale*head*smoothstep(-.1,.02,k.d)*.7;
  // The ribbon it was folded out of comes in from one side and goes on out.
  float beyond=max(-p.x,p.x-wordsBox.x);
  if(beyond>-.15){
    float sweep=smoothstep(0.,.2,wordsTake.x*1.3-step(.5*wordsBox.x,p.x))*(1.-smoothstep(.3,.9,wordsTake.y));
    float hem=.3-.5*wordsBox.y+.34+(p.x>0.?.2:-.12)*beyond*beyond*.4+.07*sin(1.7*p.x+.8*swift);
    float up=p.y-hem;
    float cloth_=exp(-sq(up*16.))*.7+smoothstep(-.04,.05,up)*exp(-up*3.2)*rays*.55;
    c+=mix(green,aurora(.6),sat(up*1.3))*cloth_*smoothstep(-.15,.2,beyond)*smoothstep(2.6,.5,beyond)*sweep;
  }
  return c;
}
`;

export function polarWords(w, clear) {
  const u = w.uniforms;
  u.wordsSky = uniform(new T.Vector4(0, 0.2, 0.036, 0));
  const ray = new T.Vector3();
  const words = inscribe(w, 'polar', {
    rows: 2,
    longest: 32,
    // The great fox needs the whole sky: not now, and not about to.
    seen: () =>
      u.weave.value.x > 0.02 || u.moonAt.value.y > 0 || (u.wordsTake.value.z <= 0 && !clear()) ? 0 : 1,
  });
  let last = 0;
  w.updates.push(() => {
    const dt = Math.min(0.1, Math.max(0, w.time - last));
    last = w.time;
    const camera = w.camera;
    camera.updateMatrixWorld();
    const at = (x, y) => {
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position);
      return [ray.x / -ray.z, ray.y / -ray.z];
    };
    const [x, y] = at(0, 0.56);
    const high = at(0, 1)[1] - at(0, -1)[1],
      wide = at(1, 0)[0] - at(-1, 0)[0];
    const em = Math.min(0.056 * high, (0.48 * wide) / Math.max(1, words.box.x));
    const sky = u.wordsSky.value;
    // While it hangs there it drifts after the eye, as a curtain far off seems to.
    const k = u.wordsTake.value.z > 0 ? 1 - Math.exp(-0.8 * dt) : 1;
    sky.x += (x + 0.0075 * camera.position.x - sky.x) * k;
    sky.y += (y - sky.y) * k;
    sky.z += (em - sky.z) * k;
  });
}
