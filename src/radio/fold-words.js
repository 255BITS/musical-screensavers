import * as T from 'three';
import { uniform } from '../world.js';

// From ems about the middle of a block of writing to the page: a long row is
// turned into two at the space. z is 0 beside a row.
export const foldGLSL = /* glsl */ `
  uniform vec2 fold; // where a long row turns into two
  float foldedTwo(){return step(.01,fold.x)+step(1.5,wordsBox.z);}
  vec3 folded(float along,float high){
    if(fold.x<=0.)return vec3(along+.5*wordsBox.x,high+.3,1.);
    float top=step(0.,high),row=top>.5?fold.x:wordsBox.x-fold.x;
    float x=along+.5*row+(1.-top)*fold.x;
    // The space is where one row ends and the other begins.
    return vec3(x,high-(top>.5?.53:-.53)+.3,top>.5?step(x,fold.x):step(fold.x,x));
  }
`;

// The player keeps a short title on one row, which no pot is wide enough for.
// Find the space nearest the middle from where the ink lies, to fold it there.
// gap: the least space between words, in ems; wider for widely tracked letters.
export function folder(u, gap = 0.14) {
  u.fold = uniform(new T.Vector2());
  let page;
  return (box) => {
    const at = u.wordsHomes.value.image.data;
    if (at !== page) {
      page = at;
      const xs = Array.from({ length: 2048 }, (_, i) => at[4 * i]).sort((a, b) => a - b);
      let cut = 0;
      for (let i = 1; i < xs.length; i++) {
        const mid_ = (xs[i] + xs[i - 1]) / 2;
        if (xs[i] - xs[i - 1] > gap && Math.abs(mid_ - box.x / 2) < Math.abs(cut - box.x / 2)) cut = mid_;
      }
      // A very short name stays whole.
      u.fold.value.set(box.z < 1.5 && box.x > 6 && cut > 0.2 * box.x && cut < 0.8 * box.x ? cut : 0);
    }
    const cut = u.fold.value.x;
    return cut ? Math.max(cut, box.x - cut) : box.x;
  };
}
