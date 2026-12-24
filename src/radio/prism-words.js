// The song title is one of the seven rays, split again: it opens into a sheaf of
// fine threads of every color, which run on side by side and grow thick where a
// letter is, and close into the one ray behind the last. The birds sit on until
// it has been read.
import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, lettering, readable } from './words.js';
import { lane, split } from './prism-play.js';

const birdAt = (play, k) => play.perch(k)[0];

// tense: how far the rays have closed into the one thread.
export function staved(w, play, tense) {
  const u = w.uniforms;
  // Left end of the line, which ray, one em.
  u.wordsAt = uniform(new T.Vector3(5, 0, 0.2));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    point = new T.Vector3(),
    spot = new T.Vector3();
  const words = inscribe(w, 'prism', { rows: 2, seen: () => clear(u.wordsAt.value) });

  // Only while they sit on their rays is there a stave to write on.
  const sitting = () =>
    !play.many && play.age > split + 2.5 && play.age < (play.lift < 1e5 ? play.lift : 1e6) && tense() < 0.01;

  function clear({ x, y: k, z: em }) {
    if (!sitting()) return 0;
    // x is where the first letter stands; the threads take some way to open.
    const long = words.box.x * em,
      high = (words.box.z > 1 ? 2.25 : 1.25) * em,
      lead = 1.3 * em;
    // The bird of this ray keeps its seat, and so does the one below, whose head
    // comes up to here.
    for (const n of [k, k + 1]) {
      if (n > 6) continue;
      const bird = birdAt(play, n);
      if (bird > x - lead - 0.75 && bird < x + long + 0.95) return 0;
    }
    // Under the ray above, but for the red one, which has none.
    if (k > 0 && high > 0.46) return 0;
    from.set(x, lane(k, x) + 0.05, -0.12);
    to.set(x + long, lane(k, x + long) + 0.05, -0.12);
    const read = readable(w.camera, from, to, up.set(0, em, 0));
    if (!read) return 0;
    if (point.copy(from).project(w.camera).y < -0.64) return 0;
    if (point.set(x + long, to.y + high, -0.12).project(w.camera).y > 0.95) return 0;
    return read;
  }

  w.updates.push(() => {
    const there = u.wordsTake.value.z > 0;
    // Nobody takes off under words that are still being read.
    play.reading = there;
    if (there) return;
    const { camera } = w;
    const far = camera.position.z,
      tall = 2 * far * Math.tan((camera.fov * Math.PI) / 360);
    // Two rows have to fit under the ray above.
    const em = Math.min(
      words.box.z > 1 ? 0.195 : 1,
      tall * Math.min(1 / 21, (0.44 * camera.aspect) / Math.max(1, words.box.x)),
    );
    let best = 0;
    for (const k of [6, 0, 5, 1, 4, 2, 3])
      for (let x = 4; x < 13 - words.box.x * em; x += 0.2) {
        const good = clear(spot.set(x, k, em));
        if (good > best + 0.05) {
          best = good;
          u.wordsAt.value.copy(spot);
        }
      }
  });

  lettering(w, {
    order: 4,
    blending: T.AdditiveBlending,
    head: 'uniform vec3 wordsAt;uniform float clock;uniform vec4 punch;',
    lib: `// The sheet is wider than the letters, for the threads to open and close in.
    float along_(float x){return (x-.5*wordsBox.x)*(wordsBox.x+2.6)/(wordsBox.x+.7)+.5*wordsBox.x;}
    float ray_y(){return wordsBox.z>1.5?-.86:-.33;}
    vec3 ray_(float k){
      return k<.5?vec3(1.,.07,.05):k<1.5?vec3(1.,.3,.02):k<2.5?vec3(1.,.72,.05):k<3.5?vec3(.1,.85,.2)
        :k<4.5?vec3(.05,.72,.95):k<5.5?vec3(.1,.22,1.):vec3(.56,.13,1.);
    }`,
    place: `vec3 place(vec2 p){
      float x=wordsAt.x+along_(p.x)*wordsAt.z,k=wordsAt.y;
      float f=clamp((x-.78)/5.42,0.,1.);
      float y=mix(-.26,2.3-.5*k,f*(1.5-.5*f*f))-.045*(k-3.)*(1.-f);
      return vec3(x,y+(p.y-ray_y())*wordsAt.z,-.11);
    }`,
    body: `vec4 body(Words unused,vec2 p,vec3 at,float aa){
      float x=along_(p.x),up=p.y-ray_y(),wide=wordsBox.x;
      // Out from the glass, and in the end on and away.
      float along=clamp((x+1.3)/(wide+2.6),0.,1.);
      float lit=smoothstep(0.,.14,wordsTake.x*1.15-along)*(1.-smoothstep(0.,.14,wordsTake.y*1.15-along));
      float open_=smoothstep(-1.3,.05,x)*(1.-smoothstep(wide-.05,wide+1.3,x))
        *smoothstep(0.,.45,wordsTake.x)*(1.-smoothstep(.5,1.,wordsTake.y));
      float all_=wordsBox.z>1.5?2.12:1.16,pitch=wordsBox.z>1.5?.096:.082;
      float high=up/max(open_,.02);
      if(lit<=0.||high<-.04||high>all_+.04)return vec4(0.);
      float v=high/pitch,j=floor(v+.5);
      // The thread this dot belongs to, and whether the letter lies on it.
      float off=abs(v-j)*pitch*max(open_,.02),dot_=max(aa,.001)*1.2;
      Words k=words(vec2(x,p.y));
      float in_=inked(k,aa*1.5)*step(.98,open_);
      float thick=mix(.006,.031,in_);
      float thread=clamp((thick-off)/dot_+.5,0.,1.)*step(-.5,j)*step(j,all_/pitch+.5);
      float rank=clamp(j*pitch/all_,0.,1.);
      // The ray that opens keeps its own color where it is whole.
      vec3 tone=ray_(6.*(1.-rank));
      tone=mix(ray_(wordsAt.y),tone,smoothstep(.0,.75,open_));
      // Light runs out along every thread, each at its own pace.
      float run=.8+.2*sin(2.3*x-clock*(3.+.37*mod(j,5.))+1.7*j)+.12*punch.x;
      float front=exp(-90.*(wordsTake.x*1.15-along-.07)*(wordsTake.x*1.15-along-.07))*(1.-step(1.,wordsTake.x));
      vec3 light=mix(tone*.34,mix(tone,vec3(1.),.55)*1.05,in_);
      light*=run*(1.+.8*front+.6*wordsCrest(x,1.));
      // Between the threads a letter holds a faint glow of its own.
      float soft=in_*.16*step(.0,high)*step(high,all_);
      return vec4(light*thread+mix(tone,vec3(1.),.5)*soft,lit);
    }`,
  });
}
