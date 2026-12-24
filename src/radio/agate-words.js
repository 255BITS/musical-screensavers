// The song title is marbled into the bath along its far side: cream ink that
// wells up letter by letter in the order of a pen, shoves the bands of the sheet
// aside as any new drop does, and in the end is combed away.
import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';

export function marbled(w, marbler) {
  const u = w.uniforms;
  u.wordsAt = uniform(new T.Vector3(0, 0.8, 0.12));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'agate', {
    rows: 2,
    seen() {
      const { x, y, z: em } = u.wordsAt.value,
        half = 0.5 * words.box.x * em;
      from.set(x - half, y - 0.3 * em, 0);
      to.set(x + half, y - 0.3 * em, 0);
      up.set(0, em, 0);
      // Under the paper there is nothing to read.
      return marbler.stage === 'lift' ? 0 : readable(w.camera, from, to, up);
    },
  });
  w.updates.push(() => {
    marbler.reading = u.wordsTake.value.z > 0;
    // Small enough, with two rows too, to stay above the animals.
    const em = Math.min(words.box.z > 1 ? 0.106 : 0.125, 2.3 / Math.max(1, words.box.x));
    u.wordsAt.value.set(0, 0.985 - (0.3 + 0.27 * words.box.y) * em, em);
  });
}

// p: the place on the water, moved with its ripples. It comes back shoved aside
// where letters stand, so the ink around them is traced from there.
export const marbledGLSL = /* glsl */ `
${wordsGLSL}
uniform vec3 wordsAt;
struct Drop{float ink,rim,push;vec3 paint;vec2 lip;};
// The pigment of a letter: bands of the sheet's own combing run through it, the
// same waves in every stroke, and drift as the bath does.
vec3 pigmented(vec2 e,float d,vec2 p){
  vec2 q=e+.16*vec2(noise(e*2.3+salt),noise(e*2.3+7.+salt));
  // Combed up, then across: the scallops of a comb.
  float comb=q.y*3.7+.8*pow(abs(sin(q.x*3.9+.5*sin(q.y*2.)+.12*clock)),.55)+.9*noise(q*1.3+.04*clock);
  float x=fract(comb),soft=max(fwidth(comb),.04);
  vec3 c=vec3(.95,.82,.56);
  c=mix(c,vec3(.93,.50,.10),smoothstep(.40-soft,.40+soft,x));
  c=mix(c,vec3(.72,.09,.05),smoothstep(.60-soft,.60+soft,x));
  c=mix(c,vec3(.98,.66,.20),smoothstep(.74-soft,.74+soft,x));
  c=mix(c,vec3(.98,.90,.72),smoothstep(.86-soft,.86+soft,x));
  // Pigment crowds at the rim of a drop, and lies in grains.
  c=mix(c,vec3(.55,.11,.06),.75*(1.-smoothstep(.0,.03,d)));
  return c*(.84+.32*noise(p*55.+salt))*(.92+.16*noise(p*9.));
}
Drop dropped(inout vec2 p){
  Drop none=Drop(0.,0.,0.,vec3(0.),vec2(0.));
  if(wordsTake.z<=0.)return none;
  vec2 e=(p-wordsAt.xy)/wordsAt.z+vec2(.5*wordsBox.x,.32);
  // A comb goes through from the left, and draws the letters into its stripes.
  float gone=smoothstep(0.,1.,wordsTake.y*1.8-.8*sat(e.x/max(wordsBox.x,.1)));
  e.y+=gone*(1.5*pow(.5+.5*cos(e.x*8.),3.)-.5);
  e.x+=.25*gone*sin(e.y*5.);
  // The water does not leave a straight edge alone.
  e+=.022*vec2(sin(e.y*9.+.9*clock+2.*sin(e.x*4.)),sin(e.x*7.-.7*clock+1.7*sin(e.y*6.)));
  Words k=words(e);
  float grown=smoothstep(0.,.3,wordsTake.x*1.3-k.s);
  float bite=.028*(noise(e*11.+salt)-.5)+.01*(noise(e*27.)-.5);
  float d=k.d+bite+.012-.17*(1.-grown);
  // Away from the letter. Differences between pixels would step at its corners.
  vec2 way=vec2(words(e+vec2(.035,0.)).d-k.d,words(e+vec2(0.,.035)).d-k.d)/.035;
  way/=max(1.,length(way));
  float aa=max(fwidth(e.y),.012),left=1.-smoothstep(.55,1.,gone);
  // It shoves the sheet aside, further while it is still spreading.
  float spread=grown*(1.+1.4*(1.-smoothstep(.0,.6,wordsTake.x*1.3-k.s)));
  p+=way*wordsAt.z*.11*spread*left*smoothstep(-.24,-.02,d);
  float ink=inked(Words(d,k.n,k.s,k.i),aa)*left;
  // What it pushed lies crowded round it, ring within ring.
  float out_=max(0.,-d)+.018*noise(e*5.+.1*clock);
  float near_=(1.-smoothstep(.06,.19,out_))*grown*left;
  float rings=smoothstep(.3,.5,abs(fract(out_*13.)-.5));
  Drop t=Drop(ink,(1.-smoothstep(.03,.065,out_))*grown*left*(1.-ink),near_*(1.-ink),vec3(0.),vec2(0.));
  t.paint=ink>0.?pigmented(e,d,p):vec3(0.);
  // The meniscus catches the window.
  t.lip=-way*(1.-smoothstep(.0,.045,abs(d)))*grown*left;
  t.push*=rings;
  return t;
}
`;
