// The song title grows on the ground: hair-thin searching threads first, which
// thicken into a pale cord in the order in which a pen would write it, along the
// paths of the veins the network grew. Then it withers to a husk and is gone.
// It clings to the stones and bones and moves with them as the picture is pulled away.
import * as T from 'three';
import { inscribe, readable, wordsGLSL } from './words.js';
import { uniform } from '../world.js';

const { atan2, cos, exp, hypot, log, max, min, PI, sin, tan } = Math;
// Where on the screen it may first grow, best first, and how tall an em is there (of
// half the height).
const PLACES = [
    [-0.46, -0.3],
    [0.45, -0.3],
    [-0.47, -0.16],
    [0.46, -0.1],
    [0, -0.4],
    [-0.45, 0.02],
  ],
  EM = 0.12,
  WIDE = 0.78;

export const scriptGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 spore;   // log radius and angle of the middle on the ground, the turn of the line, one em
uniform float spread; // how much longer an em lies than it stands
// The hyphae. base: the ground as lit; u, angle: the place; lit: the low light
// that reaches it, open: how much the hollows leave. Two threads twist about each
// other along every stroke and put out side branches.
vec3 written(vec3 base,float u,float angle,float foot,float lit,float open){
  if(wordsTake.z<=0.)return base;
  vec2 v=vec2(mod(angle-spore.y+pi,tau)-pi,u-spore.x);
  float c=cos(spore.z),s=sin(spore.z);
  vec2 p=vec2(dot(v,vec2(c,s)),dot(v,vec2(-s,c))/spread)/spore.w+vec2(.5*wordsBox.x,.3);
  if(p.x<-.5||p.x>wordsBox.x+.5||abs(p.y-.3)>.5*wordsBox.y+.3)return base;
  float aa=foot/spore.w;
  // Nothing grown runs straight.
  vec2 q=p+(vec2(noise(p*8.),noise(p*8.+31.))-.5)*.034;
  Words k=words(q);
  float order=k.s+.07*noise(p*3.);
  // Threads run ahead, the cord follows; in the end it dies from the same side.
  float seek=smoothstep(0.,.1,wordsTake.x*1.35-order);
  float fill=smoothstep(.0,.22,wordsTake.x*1.3-.12-order);
  float dead=smoothstep(0.,.25,wordsTake.y*1.3-order);
  float gone=smoothstep(.45,1.,wordsTake.y*1.5-.4*order);
  float d=k.d+.036-.09*(1.-fill)-.05*dead;
  float body=clamp(d/max(aa,.001)+.5,0.,1.)*smoothstep(0.,.1,fill);
  // Two strands across the stroke, crossing and parting, with a slit between.
  float along=k.s*wordsBox.x*26.+2.2*noise(p*5.);
  float swing=.6*sin(along);
  float one=1.-smoothstep(.34,.56,abs(k.n-swing)),two=1.-smoothstep(.3,.52,abs(k.n+swing));
  float thread=max(one,two*(.8+.2*cos(along)));
  float broken=smoothstep(.12,.34,noise(p*17.+7.));
  float cord=body*mix(.36,1.,thread*mix(.5,1.,broken));
  // Side branches leave the stroke and look for more.
  vec2 h=q*13.+vec2(noise(q*6.+3.),noise(q*6.+9.))*2.2;
  float ridge=1.-abs(2.*noise(h)-1.);
  float hair=smoothstep(.87-aa*2.,.97,ridge)*smoothstep(-.22,-.04,k.d)*(1.-body)*smoothstep(.2,.5,noise(p*4.+5.))*seek*(1.-dead);
  // And the finer net of the ground itself runs in under them.
  float vein=smoothstep(.00015,.0011,textureLod(relief,p*vec2(.031,.083)+vec2(.13,.31),max(0.,log2(aa*70.))).y);
  hair=max(hair,.4*vein*smoothstep(-.3,-.05,k.d)*(1.-body)*seek*(1.-dead));
  // The net's violet and red, pale where the cord is thick.
  vec3 ink=mix(inks[1],vec3(1.,.03,.17),smoothstep(.35,.65,noise(vec2(p.x*.55,p.y*.8+4.))));
  ink=ink/max(max(ink.r,max(ink.g,ink.b)),.01);
  float round_=max(one,two)*smoothstep(-.01,.055,d);
  float run=pow(.5+.5*cos(tau*(k.s*3.-flow*.23)),6.)*(.3+.7*surge.x);
  vec3 skin=mix(ink,vec3(.92,.86,1.),.3+.45*round_)*(.6+.3*lit+.12*open+.35*run)*(.66+.42*round_+.18*noise(p*31.));
  skin=mix(ink*.6,skin,fill);
  skin=mix(skin,vec3(.09,.055,.045)*(.6+lit),dead);
  // Wet: a glint on the side of each strand which faces the low light.
  Words lee=words(q+vec2(-.022,.04));
  skin+=vec3(.5,.55,.65)*(1.-smoothstep(-.02,.03,words(q+vec2(.016,.016)).d))*cord*(.25+lit)*(1.-dead);
  // It is bedded in the slime and shades it all round, more on the near side.
  float shade=max(smoothstep(-.14,.02,lee.d),.85*smoothstep(-.22,0.,k.d))*fill*(1.-gone);
  vec3 col=base*(1.-.82*shade);
  col=mix(col,ink*(.12+.32*lit+.12*open),hair*(1.-gone));
  // Its own light on the wet stone about it.
  col+=ink*.008*smoothstep(-.24,-.02,k.d)*fill*(1.-gone)*(1.-body);
  return mix(col,skin,cord*(1.-gone));
}
`;

export function script(w, ready) {
  const u = w.uniforms;
  u.spore = uniform(new T.Vector4(0, 0, 0, 0.05));
  u.spread = uniform(1.5);
  const eye = new T.Vector3(),
    way = new T.Vector3(),
    right = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  let unit = 10;
  // The ground under a point of the screen, in units of the scene.
  const ground = (x, y, out) => {
    out.set(x, y, 0.5).unproject(w.camera).sub(w.camera.position);
    const t = (0.012 * unit - w.camera.position.y) / min(out.y, -1e-4);
    return out.multiplyScalar(t).add(w.camera.position);
  };
  // How much bone lies under the line, which would break its letters.
  const bony = (box) => {
    const { x: u0, y: a, z: turn, w: em } = u.spore.value,
      { x: long, y: wedge } = u.tile.value;
    let sum = 0;
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12 - 0.5) * box.x * em,
        along = u0 + x * sin(turn),
        angle = a + x * cos(turn) + u.bend.value.x * (along - u.tile.value.z);
      // The ground repeats outward, and is mirrored from wedge to wedge.
      const fold = wedge - Math.abs((((angle % (2 * wedge)) + 2 * wedge) % (2 * wedge)) - wedge);
      for (const { x: bx, y: by, w: size } of u.bonesAt.value) {
        if (!size) continue;
        const d = ((((along - bx) % long) + 1.5 * long) % long) - 0.5 * long;
        sum += max(0, 1 - hypot(d, fold - by) / (0.9 * size));
      }
    }
    return sum;
  };
  // Lays the line out from the camera of this moment.
  const lay = (box, place) => {
    const { camera } = w;
    const at = ground(PLACES[place][0], PLACES[place][1], eye),
      r = hypot(at.x, at.z) / unit,
      a = atan2(at.z, at.x);
    const far = at.distanceTo(camera.position);
    const high = 2 * tan((camera.fov * PI) / 360) * far * 0.5;
    const em = min(EM * high, (WIDE * high * camera.aspect) / max(1, box.x)) / unit;
    right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    // In the frame of the ground: round the middle, and outward.
    const turn = atan2(right.x * cos(a) + right.z * sin(a), -right.x * sin(a) + right.z * cos(a));
    u.spore.value.set(log(r) + u.tile.value.z, a, turn, em / r);
    u.spread.value = min(2.3, max(1, far / max(0.1, camera.position.y)));
  };
  // How readable the line is where it lies. Its own points are followed, as the
  // shader bends them: along the line it must run to the right, nearly level,
  // at about one size, on the glass.
  const spot = (box, x, y, out) => {
    const { x: u0, y: a0, z: turn, w: em } = u.spore.value,
      across = (x - 0.5 * box.x) * em,
      high = (y - 0.3) * em * u.spread.value,
      r = exp(u0 + across * sin(turn) + high * cos(turn) - u.tile.value.z) * unit,
      a = a0 + across * cos(turn) - high * sin(turn);
    return out.set(r * cos(a), 0.012 * r, r * sin(a));
  };
  const clear = (box) => {
    let score = 1,
      least = Infinity,
      most = 0;
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * box.x;
      spot(box, x, 0.3, from);
      spot(box, x + box.x / 6, 0.3, to);
      up.copy(spot(box, x, 1.3, way)).sub(from);
      score = min(score, readable(w.camera, from, to, up));
      from.project(w.camera);
      to.project(w.camera);
      way.project(w.camera);
      const dx = (to.x - from.x) * w.camera.aspect,
        size = hypot((way.x - from.x) * w.camera.aspect, way.y - from.y);
      if (Math.abs(to.y - from.y) > 0.75 * dx) return 0;
      [least, most] = [min(least, size), max(most, size)];
    }
    return most < 1.9 * least && most < 0.17 ? score : 0;
  };
  // The barest of the places. A later one has to be clearly better to be taken.
  const choose = (box) => {
    let best = 0,
      least = Infinity;
    PLACES.forEach((_, i) => {
      lay(box, i);
      const score = bony(box) + 0.12 * i + 20 * (1 - clear(box));
      if (score < least) [best, least] = [i, score];
    });
    lay(box, best);
  };
  const words = inscribe(w, 'mycelium', {
    rows: 2,
    seen: () => (ready() ? clear(words.box) : 0),
  });
  w.updates.push(() => {
    w.camera.updateMatrixWorld();
    w.camera.matrixWorldInverse.copy(w.camera.matrixWorld).invert();
    unit = u.unit.value;
    if (u.wordsTake.value.z <= 0) choose(words.box);
  });
  return words;
}
