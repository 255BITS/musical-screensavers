import * as T from 'three';
import { uniform } from '../world.js';
import { smooth } from '../random.js';
import { inscribe, wordsGLSL } from './words.js';

// The title is light that the lamp throws on the wallpaper. The wax in its way
// is a lens, never still: a shaft of it leaves the glass, and beside the lamp
// the wandering bright lines draw together into the words. The light takes the
// color of the printed arches, splits at its edges and swims.
export const thrownWordsGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 castAt; // the middle of the words on the wall, one em, one pixel in ems
// lit: the wallpaper as it is; paint: its own color; net: the wandering light.
vec3 cast_(vec2 at_,vec3 lit,vec3 paint,float net){
  if(wordsTake.z<=0.)return lit;
  vec2 from=(at_-castAt.xy)/castAt.z;
  vec2 p=from+vec2(.5*wordsBox.x,.32);
  float wide_=wordsBox.x,rows=wordsBox.z;
  float tall=abs(from.y),end=abs(from.x)-.5*wide_;
  // Gathering, it swims and is soft; gathered, it still moves as water does.
  float loose_=1.-smoothstep(0.,1.,wordsTake.x)+wordsTake.y*wordsTake.y;
  vec2 q=p+(.05+.5*loose_)*vec2(sin(2.1*p.y+1.3*p.x+1.9*swift),sin(1.7*p.x-2.3*p.y-1.6*swift))
    +.022*vec2(sin(5.7*p.y-3.1*swift+2.*p.x),sin(6.3*p.x+2.7*swift));
  float there=smoothstep(0.,.6,wordsTake.x)*(1.-smoothstep(.25,1.,wordsTake.y))*wordsTake.z;
  float soft_=2.2*max(castAt.w,.001)+.2*loose_;
  // Glass bends each color a little differently.
  vec2 split=vec2(.034,.018)*(1.+.35*sin(p.x*.9+swift));
  Words k=words(q);
  vec3 ink=clamp(vec3(words(q-split).d,k.d,words(q+split).d)/soft_+.5,0.,1.);
  // Light folds up along the edges of what it draws, and runs in fine lines inside.
  float fold=exp(-sq((k.d-.022)/.018));
  float veins=pow(1.-abs(sin(7.*q.x+2.4*sin(5.*q.y+1.3*swift)+swift)),5.);
  float body=.4+.85*fold+.8*veins+.3*min(1.,net)+.45*wordsCrest(p.x,1.2);
  // What is gathered into the letters is missing around them.
  float round_=exp(-sq(sq(tall/(.75+.55*rows))))*smoothstep(1.6,-.2,end);
  lit*=1.-.55*round_*there;
  // The shaft comes from the glass, widening, streaked by the wax it passed.
  float toLamp=clamp(at_.x/(castAt.x+sign(castAt.x)*.001),0.,1.);
  float reach=castAt.z*(.6+.5*rows);
  float off=(at_.y-mix(.2,castAt.y,toLamp))/mix(.22,reach,toLamp);
  float along=step(0.,at_.x*castAt.x)*smoothstep(1.15,.7,abs(at_.x)/max(.1,abs(castAt.x)-.3*wide_*castAt.z));
  float streak=.45+.55*sin(off*9.+2.5*sin(off*3.7-.8*swift)+.6*swift)*sin(off*5.+.5*swift+1.);
  float shaft=exp(-sq(sq(off)))*along*streak*there;
  vec3 warm=mix(vec3(1.,.74,.38),dye[2],.14);
  lit+=warm*(.09+min(paint,vec3(.45)))*shaft*1.6;
  // The arches print through the light: their dark bands stay darker in it.
  vec3 tint=mix(vec3(1.,.84,.5),vec3(1.,.97,.86),fold);
  vec3 bright=tint*(.16+2.3*paint+1.4*paint.r*paint.r)*body;
  return mix(lit,bright,ink*there);
}
`;

// Call after the camera has moved. reach: half the width of the lamp.
export function throwing(w, wall, reach) {
  const u = w.uniforms;
  u.castAt = uniform(new T.Vector4(0, 0, 0.2, 0.03));
  const most = 0.22;
  let clear = 0,
    side = 0,
    high = 0.3;
  const words = inscribe(w, 'lava', { rows: 2, longest: 16, seen: () => clear });
  const p = new T.Vector3();
  const wallAt = (x, y, to) => {
    const { camera } = w;
    p.set(x, y, 0.5).unproject(camera).sub(camera.position);
    return to.copy(camera.position).addScaledVector(p, (wall - camera.position.z) / p.z);
  };
  const at = new T.Vector3(),
    other = new T.Vector3();
  // The screen room beside the lamp on a side, -1 to 1 across the picture.
  const room = (which) => {
    let near = -1;
    for (const y of [-1.9, -1.6, -0.3, 1, 1.9]) {
      p.set(which * reach(y), y, 0).project(w.camera);
      near = Math.max(near, which * p.x);
    }
    return Math.min(1.9, 0.95 - near);
  };
  w.updates.push(() => {
    const { camera } = w,
      take = u.wordsTake.value,
      box = words.box;
    camera.updateMatrixWorld();
    camera.projectionMatrix.elements[8] = 0;
    const long = box.x;
    if (take.z <= 0) side = room(1) >= room(-1) ? 1 : -1;
    // One em is four lines in a hundred if the wall beside the lamp is that
    // wide. To make room for it the view slides a little, and the lamp with it.
    // A very short name may be written a little larger.
    const ideal = ((long < 6 ? 0.115 : 0.09) / camera.aspect) * long,
      beside = room(side) - 0.02,
      slide = Math.max(0, Math.min(most, ideal - beside)),
      wide = Math.max(0.05, Math.min(ideal, beside + slide)),
      moved = slide * smooth(0, 1, take.x) * (1 - smooth(0, 1, take.y)) * smooth(0, 1, take.z),
      // Where it will lie once the view has slid.
      // Near the lamp that throws it, not out at the edge of the picture.
      x = side * Math.min(0.95 - wide / 2, 1.07 - room(side) + wide / 2),
      em = (wide / long) * camera.aspect * 0.5;
    // With the whole slide, so that the light stays put on the wall meanwhile.
    camera.projectionMatrix.elements[8] = side * slide;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    wallAt(x, high, at);
    wallAt(x + wide / 2, high, other);
    camera.projectionMatrix.elements[8] = side * moved;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const size = (2 * (other.x - at.x)) / long;
    u.castAt.value.set(at.x, at.y, size, 1 / Math.max(1, em * 1080));
    clear = smooth(0.026, 0.031, em);
    // The eye goes to the wall while something is written there.
    w.aperture *= 1 - 0.85 * take.z;
  });
}
