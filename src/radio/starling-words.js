// The song title, held by the birds. Some of the flock peel off, take their
// places letter by letter in the order of a pen, hang there on small wings
// while the rest give them room, and fall back into the wheel. The lake has
// them too. By night the moon finds their backs.
import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// Every fifth bird is one that can write.
const share = 5;

export const writersGLSL =
  wordsGLSL +
  /* glsl */ `
uniform vec4 wordsAt; // left end of the line and its baseline, how far away, one em
uniform vec3 wordsEye;
// A writer's place in xy (ems), and how far it has got there in z.
vec3 writer(int bird){
  if(wordsTake.z<=0.||bird%${share}!=0)return vec3(0.);
  int n=bird/${share};
  // So few to a letter that each is a bird, with sky between its wings and the next.
  float many=min(2048.,36.*wordsBox.w);
  if(float(n)>=many)return vec3(0.);
  vec4 home=wordsHome(int((float(n)+.5)*2048./many));
  float r=hash21(vec2(float(n),3.7));
  float come=smoothstep(0.,.3,wordsTake.x*1.45-home.z*.95-.2*r);
  float go=smoothstep(0.,.45,wordsTake.y*1.6-home.z*.6-.4*r);
  return vec3(home.xy,come*(1.-go));
}
// Where the writers are bound for, stirring a little on their wings.
vec3 perchOf(vec2 p,int bird){
  float n=float(bird);
  p+=.008*vec2(sin(3.1*swift+n),cos(3.7*swift+n*1.7));
  p.y+=.05*sin(1.1*p.x-2.2*swift)+.12*wordsCrest(p.x,1.2);
  return vec3(wordsAt.x+p.x*wordsAt.w,wordsAt.y+p.y*wordsAt.w,wordsAt.z);
}
// The others leave that patch of sky to them. The ones inside are moved out
// without crowding those beyond, and each as far as it likes, so that the
// clearing has no edge to it.
vec3 giveRoom(vec3 at,int bird){
  if(wordsTake.z<=0.)return at;
  float to=(wordsAt.z-wordsEye.z)/min(-1.,at.z-wordsEye.z);
  vec2 seen=wordsEye.xy+(at.xy-wordsEye.xy)*to;
  vec2 half_=vec2(.5*wordsBox.x+1.6,.5*wordsBox.y+1.1)*wordsAt.w;
  vec2 d=(seen-wordsAt.xy-vec2(.5*wordsBox.x,.3)*wordsAt.w)/half_;
  float r=max(length(d),.01),h=hash21(vec2(float(bird),9.1));
  float keep=(.8+1.1*h*h)*smoothstep(0.,.5,wordsTake.x)*(1.-smoothstep(.4,1.,wordsTake.y));
  at.xy+=d/r*(sqrt(r*r+keep*keep*exp(-.25*r*r*r*r))-r)*half_/to;
  return at;
}
`;

export function starlingWords(w, clear) {
  const u = w.uniforms;
  u.wordsAt = uniform(new T.Vector4(-8, 12, -30, 1.3));
  u.wordsEye = uniform(new T.Vector3(0, 2.35, 6));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'murmuration', {
    rows: 2,
    seen() {
      // Not while we are out with the lighthouse, or a great shape has the sky.
      const forms = u.forms.value;
      if (u.wordsTake.value.z <= 0 && (Math.max(forms.x, forms.y) > 0.02 || !clear())) return 0;
      const { x, y, z, w: em } = u.wordsAt.value;
      from.set(x, y, z);
      to.set(x + em * words.box.x, y, z);
      return readable(w.camera, from, to, up.set(0, em, 0));
    },
  });
  w.updates.push(() => {
    const camera = w.camera;
    u.wordsEye.value.copy(camera.position);
    if (u.wordsTake.value.z > 0) return;
    camera.updateMatrixWorld();
    const z = -30,
      side = u.cove.value.z;
    from
      .set(0.16 * side, 0.4, 0.5)
      .unproject(camera)
      .sub(camera.position);
    from.multiplyScalar((z - camera.position.z) / from.z).add(camera.position);
    const high = 2 * camera.position.distanceTo(from) * Math.tan((camera.fov * Math.PI) / 360);
    const em = Math.min(0.059 * high, (0.48 * high * camera.aspect) / Math.max(1, words.box.x));
    u.wordsAt.value.set(from.x - 0.5 * em * words.box.x, from.y, z, em);
  });
}
