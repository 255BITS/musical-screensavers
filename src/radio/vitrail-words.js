// The song title is leaded into the great window: a band of pale glass with
// black paint arches over the creature, inside the border of small squares. It
// is set pane by pane from the left and taken out the same way, and as glass it
// lets the sun through onto the floor with all the rest.
import * as T from 'three';
import { inscribe, wordsGLSL } from './words.js';
import { uniform } from '../world.js';

// In radii of the window: one em, the longest the line may run round it.
const EM = 0.125,
  EM_TWO = 0.112,
  ROOM = 2.1,
  OUT = 0.9;

export const scrollGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 scroll;  // one em, half the thickness of the band, radius of its middle
// c from the middle of the window in radii of it, px the width of a pixel there.
vec3 inscribed(vec3 col,vec2 c,float px){
  if(wordsTake.z<=0.)return col;
  float em=scroll.x,r=length(c),a=atan(c.x,c.y);
  vec2 p=vec2(a*scroll.z/em+.5*wordsBox.x,(r-scroll.z)/em+.3);
  float half_=scroll.y,end=(.5*wordsBox.x+.6)*em;
  float along=abs(a)*scroll.z-end,across=abs(r-scroll.z)-half_;
  float out_=max(along,across);
  if(out_>.03)return col;
  // Panes a letter or three wide, cut aslant. Each is set in its turn.
  float cut=(p.x+.35*(r-scroll.z)/em)/2.6,pane=floor(cut);
  float at=clamp((pane*2.6+1.3)/max(wordsBox.x,1.),0.,1.);
  float in_=smoothstep(0.,.14,wordsTake.x*1.14-at)*(1.-smoothstep(0.,.14,wordsTake.y*1.14-at));
  if(in_<=0.)return col;
  float h=hash21(vec2(pane,4.));
  // Old amber, thick and thin, pulled into streaks, with seeds of air in it.
  float thick=noise(p*vec2(.9,2.3)+h*9.),flow=noise(vec2(p.x*1.3+2.*noise(p),p.y*9.+h*5.));
  vec3 glass=mix(vec3(.93,.5,.12),vec3(.95,.68,.27),h)*(.56+.56*thick+.3*flow);
  glass*=1.+.5*smoothstep(.78,.92,noise(p*11.));
  Words k=words(p);
  float aa=px/em;
  // Black enamel, thin at its edge where the light creeps in.
  float ink=clamp((k.d+.012)/max(aa,.001)+.5,0.,1.);
  // Matt paint, brushed on: worn thin in places, and a shade run round each letter.
  glass*=1.-.34*smoothstep(-.12,0.,k.d)*(.5+.5*noise(p*19.));
  glass=mix(glass,leadInk*.6,ink*(.9+.1*smoothstep(.2,.5,noise(p*vec2(23.,6.)))));
  float came=abs(fract(cut)-.5)-.5;
  glass=mix(glass,leadInk,smoothstep(.007+px,.007-px,-came*2.6*em));
  glass=mix(glass,leadInk,smoothstep(.011+px,.011-px,abs(out_+.004)));
  return mix(col,glass,in_*smoothstep(px,-px,out_-.01));
}
`;

// ready(): whether the whole wheel is before us and will stay.
export function scroll(w, ready) {
  const u = w.uniforms;
  u.scroll = uniform(new T.Vector4(EM, 0.1, 0.8, 0));
  // A long name is set in two bands, one within the other.
  const words = inscribe(w, 'vitrail', {
    rows: 2,
    longest: 30,
    seen: () => (ready() && w.camera.aspect > 1.2 ? 1 : 0),
  });
  w.updates.push(() => {
    const two = words.box.z > 1,
      em = Math.min(two ? EM_TWO : EM, ROOM / Math.max(1, words.box.x)),
      half = (two ? 1.2 : 0.68) * em;
    u.scroll.value.set(em, half, OUT - half, 0);
  });
}
