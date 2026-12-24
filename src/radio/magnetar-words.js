import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';

const radius = 2.87;

// Sunspots that have the shape of the name. Each stroke is an umbra, cold and nearly
// black, in a penumbra of fibrils that lie across its edge, and the granules of the
// star gnaw at both. They gather out of pores and break up into them again.
export const spotsGLSL = /* glsl */ `
${wordsGLSL}
uniform vec3 spotAt;uniform float spotEm;
vec3 spots(vec3 fire,vec3 n){
  if(wordsTake.z<=0.||dot(n,spotAt)<.3)return fire;
  // Laid on the ball as we see it, so that no letter is crushed against the limb.
  vec3 off=(n-spotAt)*${radius};
  vec2 q=vec2(dot(off,vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),
    dot(off,vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])));
  // The rows sag a little, as lines of latitude do.
  q.y-=.05*q.x*q.x/${radius};
  vec2 p=q/spotEm+vec2(.5*wordsBox.x,.32);
  if(abs(p.x-.5*wordsBox.x)>.5*wordsBox.x+.8||abs(p.y-.32)>.5*wordsBox.y+.6)return fire;
  vec2 boil=vec2(fbm(p*3.1+vec2(.31*clock,salt)),fbm(p.yx*3.1-.27*clock))-.5;
  vec2 r=p+boil*.05;
  Words k=words(r);
  float near=smoothstep(-.248,-.1,k.d);
  if(near<=0.)return fire;
  float seed=noise(p*5.3+salt);
  float born=smoothstep(seed*.55,seed*.55+.45,penned(k,.16)*wordsTake.z);
  if(born<=0.)return fire;
  // Which way is out of the stroke: the fibrils are drawn out that way.
  vec2 out_=vec2(words(r+vec2(.05,0.)).d,words(r+vec2(0.,.05)).d)-k.d;
  out_/=length(out_)+1.e-5;
  vec2 g=r*24.+vec2(0.,.35*clock);
  float fib=(noise(g+out_*.7)+noise(g-out_*.7)+noise(g+out_*2.1))/3.;
  float d=k.d-.34*(1.-born);
  float heart=smoothstep(-.018,.018,d+.04*(fib-.5)+.02*(fire.g-.5));
  float skirt=smoothstep(-.115,-.085,d+.2*(fib-.5));
  // Round a group the deep lanes fill with light, and the spots stand out on it.
  float lum=dot(fire,vec3(.3,.55,.15));
  fire=mix(fire,dye[1]*.7+dye[2]*(.22+.3*lum),.6*near*born*(1.-skirt));
  vec3 pen=mix(dye[0]*.09,fire*.55,smoothstep(.42,.68,fib))+vec3(.01,.0,.03);
  fire=mix(fire,pen,skirt*born);
  float dots=smoothstep(.72,.9,noise(p*19.+boil*6.+.2*clock));
  return mix(fire,vec3(.004,.001,.012)+dye[0]*.11*dots,heart*born);
}
`;

// shut says when the star is not there to be written on; bird(later) where its
// bird will be and how large, or nothing.
export function starspots(w, shut, bird) {
  const u = w.uniforms,
    star = new T.Vector3(),
    axis = new T.Vector3(0, 1, 0),
    at = (u.spotAt = uniform(new T.Vector3(0, 0, 1))).value,
    em = (u.spotEm = uniform(0.4));
  const right = new T.Vector3(),
    above = new T.Vector3(),
    toward = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    spot = new T.Vector3(),
    was = new T.Vector3();
  const frame = () => {
    const { x, y, z } = u.stellar.value;
    star.set(-x * y, z, 0);
    w.camera.updateMatrixWorld();
    right.setFromMatrixColumn(w.camera.matrixWorld, 0);
    above.setFromMatrixColumn(w.camera.matrixWorld, 1);
    toward.copy(w.camera.position).sub(star).normalize();
  };
  // The point of the ball that is seen x to the right of the middle and y above it.
  const on = (x, y, out) =>
    out
      .copy(star)
      .addScaledVector(right, x)
      .addScaledVector(above, y)
      .addScaledVector(toward, Math.sqrt(Math.max(0, radius * radius - x * x - y * y)));
  // Where the middle of the line is seen now, and its half width and height.
  const size = (words) => {
    const wide = u.wordsTake.value.z > 0 ? words.box.x : Math.max(words.box.x, 4);
    return [0.5 * wide * em.value, 0.4 * words.box.y * em.value];
  };
  const look = (x, y, [half, tall]) => {
    if (Math.hypot(Math.abs(x) + half, Math.abs(y) + 0.8 * tall) > 0.95 * radius) return 0;
    on(x - half, y, from);
    on(x + half, y, to);
    return readable(w.camera, from, to, up.copy(above).multiplyScalar(em.value));
  };
  // How much of the line the bird covers, `later` seconds from now.
  const covered = (x, y, [half, tall], later) => {
    const b = bird(later);
    if (!b) return 0;
    spot.copy(b.at).project(w.camera);
    const far = w.camera.position.distanceTo(b.at);
    if (far > w.camera.position.distanceTo(star) - radius) return 0;
    const reach = (2 * b.size) / (far * Math.tan((w.camera.fov * Math.PI) / 360));
    let hit = 0;
    for (let i = 0; i < 14; i++) {
      on(x + half * ((i >> 1) / 3 - 1), y + tall * (i % 2 ? 0.6 : -0.6), from).project(w.camera);
      if (Math.hypot((from.x - spot.x) * w.camera.aspect, from.y - spot.y) < reach) hit++;
    }
    return hit / 14;
  };
  const places = [-1.15, -0.7, -1.55, -0.2, 0.5, 1.15].flatMap((y) => [0, -0.6, 0.6].map((x) => [x, y]));
  let still = 0,
    last = 0;
  const words = inscribe(w, 'magnetar', {
    rows: 2,
    longest: 14,
    seen() {
      if (shut()) return 0;
      frame();
      const half = size(words);
      if (u.wordsTake.value.z > 0) {
        // Where it was written, wherever that has drifted to.
        spot.copy(at).multiplyScalar(radius);
        const x = spot.dot(right),
          y = spot.dot(above);
        return covered(x, y, half, 0) > 0.6 ? Math.min(0.4, look(x, y, half)) : look(x, y, half);
      }
      // Not while the camera is still on its way out to see the whole star.
      spot.copy(star).project(w.camera);
      if (still < 0.6 || Math.abs(spot.x) > 0.6 || Math.abs(spot.y) > 0.56) return 0;
      let best = 1,
        place = null;
      for (const [x, y] of places) {
        if (look(x, y, half) < 0.8) continue;
        let lost = 0;
        for (const later of [1, 3, 5, 7, 9, 11, 13]) lost += covered(x, y, half, later) / 7;
        // Low on the star before high, the middle before the sides.
        lost += 0.02 * Math.abs(x) + 0.04 * (y + 1.55) + (covered(x, y, half, 0) > 0.2 ? 0.5 : 0);
        if (lost < best) [best, place] = [lost, [x, y]];
      }
      if (!place) return 0;
      on(...place, at)
        .sub(star)
        .divideScalar(radius);
      // A little bird in the way is only a bird in front of the star.
      return best < 0.3 ? 1 : 0.4;
    },
  });
  w.updates.push(() => {
    // Four lines in a hundred of the picture, as far off as the star is when they begin.
    if (u.wordsTake.value.z <= 0) {
      const { x, y, z } = u.stellar.value;
      star.set(-x * y, z, 0);
      const tall =
        2 * (w.camera.position.distanceTo(star) - radius) * Math.tan((w.camera.fov * Math.PI) / 360);
      em.value = Math.min(
        (words.box.x < 6 ? 0.056 : 0.043) * tall,
        4.5 / Math.max(1, words.box.x),
        1.5 / words.box.y,
      );
    }
    const dt = Math.min(1, Math.max(0, w.time - last));
    last = w.time;
    if (dt > 0) {
      const speed = was.distanceTo(w.camera.position) / dt;
      still = speed < 1.2 ? still + dt : 0;
      was.copy(w.camera.position);
    }
    // They turn with the star.
    if (u.wordsTake.value.z > 0) at.applyAxisAngle(axis, 0.004 * dt);
  });
}
