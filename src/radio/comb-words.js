import * as T from 'three';
import { uniform } from '../world.js';
import { smooth } from '../random.js';
import { inscribe, wordsGLSL } from './words.js';

// Whoever swims gives the written light room: fish and the small jellies slip
// over or under it.
export const asideGLSL = /* glsl */ `
uniform vec4 cutFrame,wordsBox,wordsTake;
// body: how far the swimmer itself reaches, in the world.
vec3 aside(vec3 p,float body){
  if(wordsTake.z<=0.)return p;
  float plane=heroAt.z-.3,near_=(plane-cameraPosition.z)/min(p.z-cameraPosition.z,-.5);
  vec2 d=cameraPosition.xy+(p.xy-cameraPosition.xy)*near_-heroAt.xy,along=cutFrame.xy,up=vec2(-along.y,along.x);
  float x=(dot(d,along)-cutFrame.z)/cutFrame.w,y=dot(d,up)/cutFrame.w;
  float high=.5+.55*wordsBox.z+body/cutFrame.w,side=y<0.?-1.:1.;
  float in_=smoothstep(.5*wordsBox.x+2.5,.5*wordsBox.x+.8,abs(x))*smoothstep(3.*high,1.5*high,abs(y));
  p.xy+=up*side*(sqrt(y*y+high*high)-abs(y))*in_*smoothstep(0.,1.,wordsTake.z)*cutFrame.w/max(near_,.1);
  return p;
}
`;

// The title is a cut-out in the rainbow: the comb jelly lets it through as dark
// letters in the colored light, which carries them out along its rays, holds
// them in the middle of the band, and takes them on out of the picture.
export const cutGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 cutFrame; // the reading direction, the middle of the line along it, one em
uniform vec2 cutOut;   // +-1: outwards is rightwards or leftwards; how far out the middle is
// What is left of the light that goes through d (from the animal).
float cutout(vec2 d){
  if(wordsTake.z<=0.)return 1.;
  vec2 along=cutFrame.xy,up=vec2(-along.y,along.x);
  float in_=1.-smoothstep(0.,1.,wordsTake.x),gone=wordsTake.y*wordsTake.y,em=cutFrame.w;
  // Drawn long along the rays while the light is still moving them.
  float long_=1.+1.3*in_+1.6*gone,out_=max(.3,dot(d,along)*cutOut.x/cutOut.y);
  float x=(dot(d,along)-cutFrame.z-cutOut.x*(2.4*gone-1.5*in_))/(em*long_);
  // They spread with the fan: a little taller the further out.
  float y=dot(d,up)/(em*pow(out_,.34));
  vec2 p=vec2(x+.5*wordsBox.x,y+.32);
  Words k=words(p);
  float here=smoothstep(0.,.35,wordsTake.x)*(1.-smoothstep(.3,1.,wordsTake.y));
  float soft=max(fwidth(y),.001)+.12*(in_+gone);
  float ink=clamp((k.d+.018)/soft+.5,0.,1.)*here;
  // Light crowds round the edge of a cut, and behind each letter its shadow
  // runs on down the beam.
  // (Only near the line: the map repeats its last row beyond its own edges.)
  float near_=step(abs(y),.55*wordsBox.y-.12)*step(abs(x-.5*wordsBox.x),.5*wordsBox.x+.3);
  float rim=exp(-sq((k.d+.045)/.035))*here*near_;
  float shade=clamp(words(p-vec2(.1*cutOut.x,-.07)).d/.06+.5,0.,1.)*.75
    +clamp(words(p-vec2(.24*cutOut.x,-.17)).d/.12+.5,0.,1.)*.45;
  shade=min(.8,shade)*here*(1.-ink)*near_;
  // The light is gathered where the letters are cut from it.
  float band=exp(-sq(y/(.75+.35*wordsBox.z))-sq(sq(x/(.56*wordsBox.x+.6))));
  return (1.+.75*band*here+1.1*band*rim+.25*band*wordsCrest(p.x,1.)*here)*(1.-.96*ink)*(1.-.7*shade);
}
`;

// Call before the light is built; the function returned places the words, once
// the animal, its rainbow and the camera have moved.
export function cutout(w) {
  const u = w.uniforms;
  u.cutFrame = uniform(new T.Vector4(1, 0, 4, 0.25));
  u.cutOut = uniform(new T.Vector2(1, 4));
  let clear = 0;
  const words = inscribe(w, 'comb', { rows: 2, seen: () => clear });
  const q = new T.Vector3();
  // A point of the light's plane, in normalized screen coordinates.
  const shown = (r, side, way) => {
    const hero = u.heroAt.value;
    q.set(hero.x + way.x * r - way.y * side, hero.y + way.y * r + way.x * side, hero.z - 0.3).project(
      w.camera,
    );
    return q;
  };
  const way = { x: 1, y: 0 };
  return () => {
    const fan = u.fan.value,
      box = words.box,
      line = u.surf.value.x;
    w.camera.updateMatrixWorld();
    const out = Math.cos(fan.x) > 0 ? 1 : -1;
    // Along one of the upper rays of the fan, where it lies nearest to level.
    const flat = out > 0 ? 0 : Math.PI,
      lean = Math.atan2(Math.sin(fan.x - flat), Math.cos(fan.x - flat)),
      // Up to the edge of the fan, but never above level.
      // The fan swings up once something is cut into it: measure the room there.
      swung = Math.min(Math.abs(lean), 0.38 * fan.y),
      ray = flat + Math.sign(lean) * Math.max(0.05, swung - 0.43 * fan.y);
    way.x = Math.cos(ray);
    way.y = Math.sin(ray);
    // From just past the animal to the edge of the picture, above the buttons.
    const from = 2.05 * (u.heroAt.value.w / 1.42);
    let to = from;
    while (to < 9) {
      const p = shown(to + 0.25, 0, way);
      if (Math.abs(p.x) > 0.92 || p.y < -0.45) break;
      to += 0.25;
    }
    // A very short name may be cut a little larger.
    // (A little is left free at the end: the view sways.)
    const em = Math.min(box.x < 6 ? 0.4 : 0.32, (to - from - 0.45) / Math.max(1, box.x));
    const middle = from + 0.55 * (to - from - em * box.x) + 0.5 * em * box.x;
    if (u.wordsTake.value.z <= 0 || !u.cutFrame.value.w) {
      u.cutFrame.value.set(out * way.x, out * way.y, out * middle, em);
      u.cutOut.value.set(out, middle);
    } else {
      // The line swings with the fan; it only draws together if the room shrinks.
      const held = Math.min(u.cutFrame.value.w, Math.max(0.2, (to - from) / Math.max(1, box.x))),
        centre = Math.max(from + 0.5 * held * box.x, Math.min(middle, to - 0.5 * held * box.x));
      u.cutFrame.value.set(out * way.x, out * way.y, out * centre, held);
      u.cutOut.value.set(out, centre);
    }
    // Is there a rainbow to cut, under water, in front of us, large enough?
    const size = u.cutFrame.value.w,
      mid = u.cutOut.value.y,
      half = 0.5 * size * box.x;
    let inside = 1;
    let under = 1;
    for (const r of [mid - half, mid + half]) {
      const p = shown(r, 0.4 * box.z * size, way);
      inside *= smooth(0.0, 0.05, 0.99 - Math.abs(p.x)) * smooth(0, 0.05, p.y + 0.52);
      under *= smooth(0, 0.08, line - p.y);
    }
    const tall = (size / Math.max(1, w.camera.position.z)) * w.camera.projectionMatrix.elements[5] * 0.5;
    // Not when the water's line is about to come down through the words.
    const rising = u.omen.value.y >= 0 && u.omen.value.y < 9 && u.wordsTake.value.z <= 0;
    clear =
      (rising ? 0 : 1) *
      inside *
      under *
      smooth(0.35, 0.8, fan.z) *
      smooth(0.35, 0.8, fan.y) *
      smooth(1.5, 3, u.ray.value.z) *
      (1 - smooth(0.2, 0.6, u.ray.value.w)) *
      (1 - smooth(0.2, 0.6, u.boom.value.x)) *
      smooth(0.022, 0.028, tall);
  };
}
