// The song title lies on the black table beyond the dish: liquid that has been
// drawn out of it runs along the strokes of a pen, stands in glossy black beads
// which throw back the two lamps, puts up a thorn here and there, and is drawn
// home again. The dish keeps still for as long as it is out.
import * as T from 'three';
import { uniform } from '../world.js';
import { batch } from './stage.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { rim } from './ferro-shape.js';

const table = -0.42;
// Places to try, in parts of half the picture: beyond the dish, to its sides,
// and before it.
const spots = [
  [0, 0.76],
  [0, 0.7],
  [-0.5, 0.66],
  [0.5, 0.66],
  [0, 0.56],
  [-0.62, 0.48],
  [0.62, 0.48],
  [-0.55, -0.55],
  [0.55, -0.55],
];
const circle = Array.from({ length: 24 }, (_, i) => [
  Math.sin((i * Math.PI) / 12),
  Math.cos((i * Math.PI) / 12),
]);

// state(): how tall the liquid stands, and how far it is a vase.
export function bristling(w, state) {
  const u = w.uniforms;
  // Middle of the line on the table, one em across and one em in depth; its way.
  u.wordsAt = uniform(new T.Vector4(0, -4, 0.15, 0.2));
  u.wordsWay = uniform(new T.Vector2(1, 0));
  const words = inscribe(w, 'ferro', { rows: 2, seen: () => clear(u.wordsAt.value, u.wordsWay.value) });
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    point = new T.Vector3(),
    spot = new T.Vector4(),
    way = new T.Vector2();

  // How well a place reads: in the picture, over the controls, beside the dish
  // and whatever stands in it.
  function clear({ x, y: z, z: em, w: deep }, { x: rx, y: rz }) {
    const { tall, vase } = state();
    // For the two faces the table goes dark.
    if (vase > 0.05) return 0;
    const half = 0.5 * words.box.x * em,
      high = 0.4 * words.box.y * deep;
    from.set(x - rx * half, table, z - rz * half);
    to.set(x + rx * half, table, z + rz * half);
    const read = readable(w.camera, from, to, up.set(rz * deep, 0, -rx * deep));
    if (!read) return 0;
    from.project(w.camera);
    to.project(w.camera);
    const low = point.set(x - rz * high, table, z + rx * high).project(w.camera).y,
      top = point.set(x + rz * high, table, z - rx * high).project(w.camera).y;
    if (low < -0.66 || top > 0.94) return 0;
    const inside = () =>
      point.x > from.x - 0.03 && point.x < to.x + 0.03 && point.y > low - 0.03 && point.y < top + 0.03;
    for (const [sx, sz] of circle)
      for (const [r, y] of [
        [rim + 0.15, 0],
        [0.6 * rim, 1.1 * tall],
        [0.2 * rim, 2.6 * tall],
      ]) {
        point.set(sx * r, y, sz * r).project(w.camera);
        if (inside()) return 0;
      }
    return read;
  }

  // The liquid lies under the same place of the picture for as long as it is
  // out: the magnet below the table goes round with the eye.
  let seat = null;
  function lay([sx, sy]) {
    const { camera } = w;
    point.set(sx, sy, 0.5).unproject(camera).sub(camera.position);
    if (point.y >= -1e-3) return false;
    point.multiplyScalar((table - camera.position.y) / point.y);
    const far = point.length(),
      steep = Math.max(0.4, (camera.position.y - table) / far);
    point.add(camera.position);
    // An em is an eighteenth of the height (less for two rows), the line never
    // over half of the width.
    const em =
      2 *
      far *
      Math.tan((camera.fov * Math.PI) / 360) *
      Math.min(words.box.z > 1 ? 1 / 23 : 1 / 18, (0.5 * camera.aspect) / Math.max(1, words.box.x));
    const e = camera.matrixWorld.elements,
      wide = Math.hypot(e[0], e[2]);
    way.set(e[0] / wide, e[2] / wide);
    spot.set(point.x, point.z, em, em / steep);
    return true;
  }
  const take = () => {
    u.wordsAt.value.copy(spot);
    u.wordsWay.value.copy(way);
  };

  w.updates.push(() => {
    w.camera.updateMatrixWorld();
    if (u.wordsTake.value.z > 0) {
      if (seat && lay(seat)) take();
      return;
    }
    let best = 0;
    for (const at of spots) {
      if (!lay(at)) continue;
      const good = clear(spot, way);
      // The higher place is tried first and kept unless another is far better: the
      // camera may still come nearer, and the dish with it.
      if (good > best + 0.05) {
        best = good;
        seat = at;
        take();
      }
    }
  });
}

// A few thorns, where the strokes are thickest.
const thorns = 100;
export function spikes(w, worldGLSL) {
  const u = w.uniforms;
  const mesh = batch(
    w,
    new T.ConeGeometry(1, 1, 9, 6, true).translate(0, 0.5, 0),
    thorns,
    /* glsl */ `
    // Every place in the ink, in the order of the pen; only the deep ones count,
    // and only one to a patch.
    vec4 h=wordsHome(int(mod(id*37.,2048.)));
    float r=hash21(vec2(id,3.7));
    Words k=words(h.xy);
    float run=smoothstep(0.,1.,sat((wordsTake.x*1.3-h.z-.25)*4.));
    float gone=smoothstep(0.,1.,sat((wordsTake.y*1.8-h.z)*3.5));
    float big=smoothstep(.028,.05,k.d)*run*(1.-gone);
    vec2 right=wordsWay,forth=vec2(wordsWay.y,-wordsWay.x),from=h.xy-vec2(.5*wordsBox.x,.32);
    vec2 foot=wordsAt.xy+right*from.x*wordsAt.z+forth*from.y*wordsAt.w;
    float em=wordsAt.z;
    // They breathe with the low notes, as the pool does.
    float tall=(.07+.09*r*r)*(1.+.45*mass.x*sin(3.*clock+6.28*r)+.7*wordsCrest(h.x,1.));
    float q=position.y;
    // Flared at the foot, as the field draws it.
    float wide=.052*(1.-q)*(1.-q)+.006*(1.-q);
    vec2 round=normalize(position.xz+1e-4);
    p=vec3(foot.x,${(table + 0.004).toFixed(3)},foot.y)+vec3(round.x*wide,q*tall,round.y*wide)*em*big;
    paint=normalize(vec3(round.x,.35,round.y));
    alpha=q;
    if(wordsTake.z<=0.||big<.05)p=vec3(0.,0.,99.);`,
    {
      order: 1,
      code: `${wordsGLSL}uniform vec4 wordsAt;uniform vec2 wordsWay;`,
      fragmentCode: worldGLSL,
      fragment: /* glsl */ `
      vec3 n=normalize(paint),v=normalize(cameraPosition-at),r=reflect(-v,n);
      float nv=sat(dot(n,v));
      vec3 c=mirrored(r)*(.2+.6*pow(1.-nv,3.));
      // One lamp on either side.
      c+=mix(dye[0],vec3(1.),.45)*1.5*pow(sat(dot(n,normalize(vec3(-.8,.45,.4)))),10.);
      c+=mix(dye[2],vec3(1.),.25)*1.2*pow(sat(dot(n,normalize(vec3(.85,.4,.2)))),10.);
      c+=vec3(.9)*smoothstep(.82,1.,alpha);
      gl_FragColor=vec4(c,1.);`,
    },
  );
  w.updates.push(() => (mesh.visible = u.wordsTake.value.z > 0));
}

// Over the table: c is what was there. Uses mirrored() of the room.
export const bristlingGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 wordsAt;
uniform vec2 wordsWay;
vec4 bristle(vec3 at,vec4 under){
  if(wordsTake.z<=0.)return under;
  vec2 from=at.xz-wordsAt.xy,right=wordsWay,forth=vec2(wordsWay.y,-wordsWay.x);
  vec2 e=vec2(dot(from,right)/wordsAt.z,dot(from,forth)/wordsAt.w)+vec2(.5*wordsBox.x,.32);
  Words k=words(e);
  // It runs in along the strokes, and draws back into beads as it goes.
  float run=smoothstep(0.,1.,sat((wordsTake.x*1.3-k.s)*4.));
  float gone=smoothstep(0.,1.,sat((wordsTake.y*1.4-k.s)*3.5));
  float bead=.5+.5*sin(e.x*14.+2.*sin(e.y*9.));
  float swell=.022-.2*(1.-run)*(1.-.4*bead)-.2*gone*(1.-.5*bead);
  float d=k.d+swell;
  vec2 way=vec2(words(e+vec2(.03,0.)).d-k.d,words(e+vec2(0.,.03)).d-k.d)/.03;
  way/=max(1.,length(way));
  float aa=max(fwidth(e.y),.012),wet=sat(d/aa+.5);
  // The lacquer catches the two lamps in long soft streaks, far wider than the
  // line, and the black stands against them.
  float out_=abs(e.x-.5*wordsBox.x)-.5*wordsBox.x;
  float near_=exp(-sq((e.y-.32)/(.45+.3*wordsBox.y)))*exp(-sq(max(0.,out_+1.)/3.))
    *smoothstep(0.,.5,wordsTake.x)*(1.-wordsTake.y);
  float shade=smoothstep(-.07,-.0,d);
  vec3 sheen=mix(dye[0],dye[2],smoothstep(-5.,5.,e.x-.5*wordsBox.x));
  float grain=.8+.35*noise(vec2(e.x*.5,e.y*7.))+.15*noise(e*vec2(2.,23.));
  under=vec4(under.rgb+(sheen*.55+.16)*.3*near_*grain,mix(under.a,1.,max(shade,near_)));
  under.rgb*=1.-.75*shade;
  if(wet<=0.)return under;
  // A round back: steep at the edge, level along the middle.
  float q=sat(d/.06);
  vec2 lie=vec2(dot(way,vec2(-1.,0.)),dot(way,vec2(0.,-1.)));
  float edge=(1.-q)*(1.-q);
  // Black as oil, with one clean line of each lamp: over the top, and under.
  float top_=pow(sat(dot(lie,vec2(-.45,.89))),2.),low=pow(sat(dot(lie,vec2(.6,-.8))),3.);
  float line_=exp(-sq((q-.34)/.15));
  vec3 c=vec3(.002,.003,.007)+mix(dye[2],dye[1],.5)*.035*edge;
  c+=mix(dye[0],vec3(1.),.6)*1.3*line_*top_+mix(dye[2],vec3(1.,.75,.55),.4)*.75*line_*low;
  c*=1.+.7*wordsCrest(e.x,1.2)+.12*sin(e.x*3.-2.*clock);
  return mix(under,vec4(c,1.),wet);
}
`;
