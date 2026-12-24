import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, wordsGLSL } from './words.js';
import { folder, foldGLSL } from './fold-words.js';

// The sunlight playing over whatever back lies below gathers into writing. The
// ripples of the sand and the seams of a hide bend it and shade it.
export const sunwrittenGLSL = /* glsl */ `
  ${wordsGLSL}${foldGLSL}
  uniform vec4 gleam; // middle and one em, in heights of the picture
  uniform vec2 frame;
  // x: inside a stroke. y: the water right round it, which gives up its light.
  // z: threads of light on their way in and out of the letters.
  vec3 sunwritten(vec3 n){
    if(wordsTake.z<=0.)return vec3(0.);
    vec2 q=(gl_FragCoord.xy*frame.y-gleam.xy)/gleam.z;
    float aa=max(fwidth(q.y),.02);
    float half_=.5*(fold.x>0.?max(fold.x,wordsBox.x-fold.x):wordsBox.x);
    if(abs(q.x)>half_+1.||abs(q.y)>1.8)return vec3(0.);
    // Not over the one who swims.
    float clear_=smoothstep(3.,4.2,distance(at,swimmer.xyz));
    // Waves overhead move the light about.
    vec2 moved=q+n.xz*.08+.035*vec2(sin(3.1*q.y+1.7*clock),sin(2.3*q.x-1.3*clock))
      +.045*(vec2(noise(q*3.2+vec2(.7,.3)*clock),noise(q*3.2-vec2(.4,.6)*clock+7.))-.5);
    float run=sat((q.x+half_)/(2.*half_+.01));
    float on=smoothstep(0.,.3,wordsTake.x*1.3-run)*(1.-smoothstep(0.,.3,wordsTake.y*1.3-run));
    moved+=(1.-on)*(1.-on)*1.6*(vec2(noise(q*1.3+clock*.4),noise(q*1.3-clock*.4+9.))-.5);
    vec3 page=folded(moved.x,moved.y);
    Words k=words(page.xy);
    float d=mix(-.25,k.d,page.z);
    float soft=aa+.2*(1.-on);
    float wide=.018+.06*(noise(moved*6.+vec2(.5,-.3)*clock)-.5);
    float there=sat(wordsTake.z*1.5)*on*clear_;
    float near=smoothstep(-.25,-.04,d),line=noise(q*2.3+vec2(.4,-.5)*clock)-.5-1.3*(d+.09);
    return vec3(smoothstep(-soft,soft,d+wide),near,bell(17.*line)*smoothstep(-.25,-.17,d))*there;
  }
`;

// The view stays where it is while the writing is up: it lies on what is below.
// Half the width of each one's eye on the screen, in heights of the picture.
const eyeWide = [0.19, 0.42, 0.26];

export function sunwrite(w, play, clearSea) {
  const u = w.uniforms;
  u.gleam = uniform(new T.Vector4(0, 0, 0.05, 0));
  u.frame = uniform(new T.Vector2(1, 1));
  w.prepass = (_, width, height) => u.frame.value.set(1 / width, 1 / height);
  const fold = folder(u);
  const eye = new T.Vector3();
  let spot = null;
  const words = inscribe(w, 'manta', {
    rows: 2,
    seen: () => +(play.pull === 0 && play.rest > 6.2 && clearSea()),
  });
  w.updates.push(() => {
    play.titled = words.live || words.due;
    if (u.wordsTake.value.z <= 0) {
      spot = null;
      return;
    }
    const aspect = w.camera.aspect,
      long = Math.max(1, fold(words.box));
    const em = Math.min(long < 4 ? 0.064 : 0.055, (0.36 * aspect) / long);
    // Beside the great eye and never over it, as far in from the edge as the eye
    // allows: a hide can run out short of the picture's edge.
    eye.copy(play.eye).project(w.camera);
    const x = (0.5 + 0.5 * eye.x) * aspect,
      y = 0.5 + 0.5 * eye.y,
      half = (long * em) / 2,
      beside = eyeWide[play.kin] + half + 0.05,
      far =
        x < 0.5 * aspect
          ? Math.min(aspect - half - 0.06, Math.max(0.58 * aspect, x + beside))
          : Math.max(half + 0.06, Math.min(0.42 * aspect, x - beside));
    spot ??= [far, Math.abs(far - x) < beside - 0.1 ? Math.min(0.62, y + 0.27) : 0.29];
    u.gleam.value.set(spot[0], spot[1], em, 0);
  });
}
