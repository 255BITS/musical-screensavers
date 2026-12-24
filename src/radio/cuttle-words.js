import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { folder, foldGLSL } from './fold-words.js';

// The animal says the name of the song with its skin: one pigment cell after
// another opens pale, the cells round them open dark, and the passing clouds of
// its display run on through the writing as they run over the rest of it.
export const sayGLSL = /* glsl */ `
  ${wordsGLSL}${foldGLSL}
  uniform vec4 say; // middle along the body, angle from the top that faces us, ems per unit, which way it heads
  uniform float sayWho;
  vec3 spoken(vec3 c,vec2 b,float around){
    if(wordsTake.z<=0.||abs(kin.x-sayWho)>.5)return c;
    float th=say.w>0.?around:tau-around;
    float along=(b.x-say.x)*say.w*say.z,high=(say.y-th)*.66*say.z;
    float half_=.5*(fold.x>0.?max(fold.x,wordsBox.x-fold.x):wordsBox.x);
    if(abs(along)>half_+1.||abs(high)>2.||th>2.2)return c;
    // Cells on a skin: six-sided rows, none quite where it should be.
    const float size=.098;
    vec2 g=vec2(along,high)/size;
    g+=.6*(vec2(noise(g*.33),noise(g*.33+17.))-.5);
    g.y*=1.15;
    float row=floor(g.y);
    g.x+=.5*mod(row,2.);
    vec2 id=floor(g),f=fract(g)-.5;
    float own=hash21(id+salt),other=hash21(id.yx+31.);
    vec2 middle=vec2(id.x+.5-.5*mod(row,2.),(row+.5)/1.15)*size;
    vec3 page=folded(middle.x,middle.y);
    Words k=words(page.xy);
    float d=mix(-.25,k.d,page.z);
    float run=sat((middle.x+half_)/(2.*half_+.01));
    float on=smoothstep(0.,.2,wordsTake.x*1.2-run-.12*own)*(1.-smoothstep(0.,.2,wordsTake.y*1.2-run-.12*other));
    // Each cell breathes at its own rate, and a wave crosses them all.
    float beat_=sin(swift*(1.5+2.*other)+40.*own);
    float cloud=.5+.5*sin(2.1*middle.x-2.6*swift+1.3*noise(middle*1.4));
    float aa=clamp(.6*fwidth(b.x)*say.z/size,.04,.4);
    float r=length(f);
    // Round about, the dark ones open: thickly by a letter, thinning outward.
    vec3 here=folded(along,high);
    float under_=mix(-.25,words(here.xy).d,here.z);
    float near=smoothstep(-.25,-.07,d),hush=smoothstep(-.25,-.06,under_)*sat(wordsTake.z*2.)*on;
    c=mix(c,c*.46/(1.+1.4*dot(c,vec3(.25,.6,.15))),hush);
    float deep=step(d,-.055)*step(other,.66*near)*on;
    float dark=smoothstep(aa,-aa,r-(.3+.14*own+.05*beat_)*near)*deep;
    c=mix(c,dye[0]*vec3(.07,.035,.09),dark*.94);
    // Where a letter runs, each cell swells past its neighbors or falls short.
    float fine=mix(d,under_,.72)+.026*(.45-r)*2.+.03*(own-.5);
    float soft=aa*size*.7;
    float open=sat(on*1.7-.6*own);
    float sac=smoothstep(-soft,soft,fine+.008)*max(smoothstep(aa,-aa,r-.8*open),smoothstep(.85,1.,open))
      *smoothstep(0.,.1,open);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    float lamp_=sat(.3+.75*dot(n,normalize(vec3(-.42,.82,.38))));
    // Yellow sacs and orange ones over the white.
    vec3 pale=mix(vec3(1.,.95,.8),vec3(1.,.73,.3),smoothstep(.3,.9,own));
    pale=mix(pale,mix(dye[2],vec3(1.,.93,.74),.55),.3*(1.-cloud));
    // Domed and wet, with a darker lip to each.
    float dome=sat(1.-sq(r/(.66+.08*beat_)));
    pale*=(.56+.5*lamp_)*(.66+.42*dome+.12*cloud)*(.86+.24*other);
    pale+=vec3(.9,1.,1.)*.3*smoothstep(.2,.06,length(f-vec2(-.13,.15)))*step(.72,other);
    pale+=vec3(.25,.6,.8)*pow(1.-sat(dot(n,v)),3.);
    return mix(c,pale,sac);
  }
`;

export function voice(w) {
  const u = w.uniforms;
  u.say = uniform(new T.Vector4(-1.1, 1, 4, 1));
  u.sayWho = uniform(0);
  const fold = folder(u);
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  let held = -1;
  // The middle of the flank, in the frame of one animal.
  const middle = -0.68;
  const measure = (i, words) => {
    const place = u.places.value[i];
    if (place.y < -9 || place.w <= 0 || u.airs.value[i].z < 0.5) return { seen: 0 };
    const yaw = u.moods.value[i].w,
      flip = Math.cos(yaw) < 0 ? -1 : 1;
    const eye = w.camera.position;
    const rise = Math.atan2(eye.y - place.y, Math.hypot(eye.x - place.x, eye.z - place.z));
    const th = Math.max(0.7, Math.min(1.05, Math.atan(1.96 / Math.max(0.05, Math.tan(rise))) - 0.3));
    const long = Math.max(1, fold(words.box));
    // Em in the units of the body: as large as a line along its back allows.
    const em = Math.min(0.38, 2.5 / long);
    const point = (x, out) => {
      const y = 0.4 * Math.cos(th),
        z = flip * 0.78 * Math.sin(th);
      return out
        .set(Math.cos(yaw) * x + Math.sin(yaw) * z, y, -Math.sin(yaw) * x + Math.cos(yaw) * z)
        .multiplyScalar(place.w)
        .add(place);
    };
    point(middle - flip * 0.5 * long * em, from);
    point(middle + flip * 0.5 * long * em, to);
    up.set(0, em * place.w, 0);
    let seen = readable(w.camera, from, to, up);
    // Turned end on, it cannot be read.
    seen *= Math.min(1, Math.max(0, (Math.abs(Math.cos(yaw)) - 0.6) / 0.25));
    return { seen, th, em, flip };
  };
  const words = inscribe(w, 'cuttle', {
    rows: 2,
    seen(state) {
      if (held >= 0 && u.wordsTake.value.z > 0) return measure(held, state).seen;
      return Math.max(measure(0, state).seen, measure(1, state).seen);
    },
  });
  w.updates.push(() => {
    if (u.wordsTake.value.z <= 0) {
      held = -1;
      return;
    }
    if (held < 0) held = measure(1, words).seen > measure(0, words).seen + 0.1 ? 1 : 0;
    const m = measure(held, words);
    if (m.em) u.say.value.set(middle, m.th, 1 / m.em, m.flip);
    u.sayWho.value = held;
  });
}
