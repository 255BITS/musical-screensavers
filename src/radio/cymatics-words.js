// The song title is strewn on the black stage beside the plate: the sound throws
// sand off the wood, and it comes down in ridges which are letters, grain by
// grain in the order of a pen. The ridges are heaped as the figures on the plate
// are, lit from the lamp's side and dark behind, tremble with the note, and are
// thrown away again.
import * as T from 'three';
import { scatter } from './stage.js';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { outline } from './cymatics-figures.js';

// Places to try, in parts of half the picture: beyond the plate, then before it.
// The higher first: the eye may still swing, and the plate with it.
const spots = [0.8, 0.7, 0.62, -0.55].flatMap((y) => [0, -0.45, 0.45].map((x) => [x, y]));
const rim = outline().filter((_, i) => i % 8 === 0);

export function strewn(w, show, table) {
  const u = w.uniforms;
  // Middle of the line on the stage, one em across and one em in depth; its way.
  u.wordsAt = uniform(new T.Vector4(0, -1.4, 0.1, 0.13));
  u.wordsWay = uniform(new T.Vector2(1, 0));
  const words = inscribe(w, 'cymatics', { rows: 2, seen: () => clear(u.wordsAt.value, u.wordsWay.value) });
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    point = new T.Vector3(),
    spot = new T.Vector4(),
    way = new T.Vector2();

  // How well a place reads: in the picture, over the controls, beside the plate.
  function clear({ x, y: z, z: em, w: deep }, { x: rx, y: rz }) {
    // The violin fills the whole stage.
    if (show.wide > 0.05 || show.stands > 0.05) return 0;
    const half = 0.5 * words.box.x * em,
      high = (words.box.z > 1 ? 0.36 : 0.4) * words.box.y * deep;
    from.set(x - rx * half, table, z - rz * half);
    to.set(x + rx * half, table, z + rz * half);
    const read = readable(w.camera, from, to, up.set(rz * deep, 0, -rx * deep));
    if (!read) return 0;
    from.project(w.camera);
    to.project(w.camera);
    const low = point.set(x - rz * high, table, z + rx * high).project(w.camera).y,
      top = point.set(x + rz * high, table, z - rx * high).project(w.camera).y;
    if (low < -0.66 || top > 0.95) return 0;
    // No point of the plate's edge may come into the lines.
    for (const [px, pz] of rim) {
      point.set(px, 0.03, pz).project(w.camera);
      if (point.x > from.x - 0.03 && point.x < to.x + 0.03 && point.y > low - 0.02 && point.y < top + 0.02)
        return 0;
    }
    return read;
  }

  // The sand lies under the same place of the picture for as long as it is
  // there, however the eye wanders.
  let seat = null;
  function lay([sx, sy]) {
    const { camera } = w;
    point.set(sx, sy, 0.5).unproject(camera).sub(camera.position);
    if (point.y >= -1e-3) return false;
    point.multiplyScalar((table - camera.position.y) / point.y);
    const far = point.length(),
      steep = Math.max(0.45, (camera.position.y - table) / far);
    point.add(camera.position);
    // An em is a twenty-second of the height, the line never over half the width.
    const em =
      2 *
      far *
      Math.tan((camera.fov * Math.PI) / 360) *
      Math.min(words.box.z > 1 ? 1 / 27 : 1 / 22, (0.5 * camera.aspect) / Math.max(1, words.box.x));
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
      if (good > best + 0.05) {
        best = good;
        seat = at;
        take();
      }
    }
  });

  const each = 3;
  const grains = scatter(
    w,
    2048 * each,
    /* glsl */ `
    vec4 h=wordsHome(gl_VertexID%2048);
    float n_=float(gl_VertexID);
    float r=hash21(vec2(n_,4.1)),q=hash21(vec2(n_,9.3)),s=hash21(vec2(n_,1.9)),t_=hash21(vec2(n_,6.7));
    float em=wordsAt.z;
    // Most stay in the ridge; a few have missed it and lie about.
    float stray=step(.94,t_);
    vec2 in_=h.xy+(vec2(r,q)-.5)*(.03+.3*stray);
    Words k=words(in_);
    // How high the ridge is here, and which way its side faces.
    float up_=sqrt(sat((k.d+.008)/.07))*(1.-stray);
    vec2 side=vec2(words(in_+vec2(.03,0.)).d-k.d,words(in_+vec2(0.,.03)).d-k.d)/.03;
    side/=max(1.,length(side));
    float steep=1.-sat(k.d/.065);
    vec3 face=normalize(vec3(-side.x*steep*1.5,1.,side.y*steep*1.5));
    float lit=sat(dot(face,normalize(vec3(-.75,.5,-.45))));
    vec2 p_=in_-vec2(.5*wordsBox.x,.32);
    vec2 right=wordsWay,forth=vec2(wordsWay.y,-wordsWay.x);
    vec2 home=wordsAt.xy+right*p_.x*em+forth*p_.y*wordsAt.w;
    // Off the wood, from wherever it lay.
    vec2 off=vec2(home.x*.35+(s-.5)*1.7,(q-.5)*.7);
    float e=smoothstep(0.,1.,sat((wordsTake.x*2.5-h.z-.9*s)*1.7));
    float late=sat(wordsTake.y*1.8-.5*h.z-.3*s);
    float fly=smoothstep(0.,1.,late);
    vec2 at_=mix(off,home,e);
    at_+=.09*sin(vec2(9.,7.)*e+vec2(r,q)*6.28)*e*(1.-e);
    at_=mix(at_,vec2(home.x*.6,0.)+(vec2(r,q)-.5)*.8,fly*fly);
    // Heaped, and the note still shakes it: a wave runs along the line.
    float heap=up_*(.25+.75*s)*.14*em;
    float shake=go.z*(.02+.11*step(.95,r))*abs(sin(17.*clock+n_))+.025*ring.z*abs(sin(3.1*h.x-9.*clock));
    float high=4.*e*(1.-e)*(.25+.4*q)+(heap+shake*em)*e+1.3*fly*(1.-fly)*(.3+q);
    p=vec3(at_.x,mix(.04,${(table + 0.006).toFixed(3)},smoothstep(0.,1.,e))+high,at_.y);
    size=em*.036*(.7+.6*q)*(1.-fly*fly);
    vec3 tone=mix(vec3(1.,.5,.13),dye[2],.25);
    tone=mix(tone,vec3(1.,.78,.42),.4*r);
    float flying=1.-smoothstep(.85,1.,e)*(1.-step(.02,late));
    paint=tone*mix(.17+.86*lit*(.6+.4*up_),.6,flying)*(1.-.55*stray*e)*(.75+.5*s*s)
      *(1.+.8*wordsCrest(h.x,1.2));
    alpha=step(.985,fract(s*37.+.13*floor(clock*5.+r*9.)))*.7;
    if(wordsTake.z<=0.||e<=0.||late>.999){p=vec3(0.,0.,99.);size=0.;}`,
    {
      points: true,
      order: 2,
      glow: false,
      code: `${wordsGLSL}uniform vec4 wordsAt,go,ring;uniform vec2 wordsWay;`,
      fragment: /* glsl */ `
      float r2=dot(st,st);
      if(r2>1.)discard;
      vec3 n=vec3(st.x,-st.y,sqrt(1.-r2));
      gl_FragColor=vec4(paint*(.55+.6*max(0.,dot(n,normalize(vec3(-.6,.6,.5)))))+alpha*smoothstep(.55,0.,r2),1.);
    `,
    },
  );
  grains.material.transparent = false;
  grains.material.depthWrite = true;
  w.updates.push(() => (grains.visible = u.wordsTake.value.z > 0));
}
