// The song title as a shadow card: cut letters hung on two threads between a
// lamp and its screen. It hangs near the lamp first, where its shadow is large,
// faint and soft, and sharpens as it is carried to the wall. Then back again.
import * as T from 'three';
import { inscribe, readable, wordsGLSL } from './words.js';
import { uniform } from '../world.js';
import { WALL } from './umbra-room.js';

// On the screen, along the wall from the middle of its niche, and up: above the
// heads of the players, under the arch.
const UP = 1.93,
  ASIDE = 0.16, // toward the curtain, away from the edge of the picture
  EM = 0.32,
  ROOM = 2.3;

export const cardGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 cardAt;  // which screen (1 left, 0 behind), up, one em, the top of the arch
// The light that gets past the card to the point q of one screen.
float cardShade(float screen,vec2 q){
  if(wordsTake.z<=0.||screen!=cardAt.x)return 1.;
  float t=wordsTake.x*wordsTake.x*(3.-2.*wordsTake.x),o=wordsTake.y*wordsTake.y;
  float away=max(1.-t,o),there=smoothstep(0.,.55,wordsTake.x)*(1.-smoothstep(.3,1.,wordsTake.y));
  // Its picture grows about the point of the wall that faces the lamp, and sways.
  float grow=1.+.34*away;
  vec2 c=vec2(q.x-${ASIDE}-.05*sin(clock*.7)*away,q.y-1.5)/grow;
  c.y+=1.5-cardAt.y;
  // It never quite stops swinging on its threads, more at its foot than at the arch.
  float swing=.016*sin(clock*1.15)+.006*sin(clock*2.7),hang=(wordsBox.z>1.5?1.15:.62)*cardAt.z+.5;
  c.x-=swing*(hang-c.y);
  c.y+=swing*c.x*.6;
  vec2 p=c/cardAt.z+vec2(.5*wordsBox.x,.3);
  // The flame is not steady, and the shadow's edge breathes with it.
  float flame=.5+.3*sin(clock*3.1+sin(clock*1.7)*2.)+.2*sin(clock*7.3);
  float soft=.012+.03*flame+.21*away,aa=fwidth(q.y)/cardAt.z;
  Words k=words(p);
  float ink=smoothstep(-soft-aa*.5,soft*.6+aa*.5,k.d+.012);
  // Two threads hold it, from the arch to the upper edge of the words.
  float half_=.5*wordsBox.x*cardAt.z,top=(wordsBox.z>1.5?.74:.21)*cardAt.z;
  float x=abs(abs(c.x)-.72*half_)-.006,thread=smoothstep(.005+.04*away,-.003,x);
  thread*=smoothstep(top-.02,top+.02,c.y)*step(c.y+cardAt.y,cardAt.w);
  return 1.-there*(1.-.55*away)*max(.94*ink,.8*thread*(1.-ink));
}
`;

export function card(w) {
  const u = w.uniforms;
  u.cardAt = uniform(new T.Vector4(1, UP, EM, 2.5));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const measure = (left, box) => {
    const half = 0.5 * box.x * Math.min(EM, ROOM / Math.max(1, box.x));
    // Right on the screen is toward -z on the left wall, toward +x on the other.
    if (left) {
      from.set(-WALL, UP, half - ASIDE);
      to.set(-WALL, UP, -half - ASIDE);
    } else {
      from.set(ASIDE - half, UP, -WALL);
      to.set(ASIDE + half, UP, -WALL);
    }
    up.set(0, Math.min(EM, ROOM / Math.max(1, box.x)), 0);
    return readable(w.camera, from, to, up);
  };
  const words = inscribe(w, 'umbra', {
    rows: 2,
    seen: () => measure(u.cardAt.value.x > 0.5, words.box),
  });
  w.updates.push(() => {
    // Take the screen which can be read best, and keep it while the card hangs.
    if (u.wordsTake.value.z <= 0) u.cardAt.value.x = measure(true, words.box) >= 0.9 ? 1 : 0;
    u.cardAt.value.z = Math.min(EM, ROOM / Math.max(1, words.box.x));
  });
}
