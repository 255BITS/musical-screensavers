import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { cargo, slot } from './octopus-hold.js';
import { radiusAt } from './octopus-pots.js';
import { folder, foldGLSL } from './fold-words.js';

// The song title is painted on the bare belly of a neighbor pot, as potters
// wrote across their ware: in that potter's own glaze, curved with the clay,
// under its crust and in the light of the hold.
const mid = 1.22,
  wrap = 2;

export const friezeGLSL = /* glsl */ `
  ${wordsGLSL}${foldGLSL}
  uniform vec4 frieze; // ems per unit, the near side, radius in ems, width in ems
  // ink: how much of the glaze is here. y: how wet the fresh brush still is.
  vec2 inscribed(int kind,float a,float y,float ink){
    float base=kind==2?1.:0.,wide=frieze.w,two=foldedTwo();
    float along=(mod(a-frieze.y+pi,tau)-pi)*frieze.z;
    float high=(y-${mid})*frieze.x;
    float aa=max(fwidth(y)*frieze.x,.02);
    float half_=.5*wide,edge=two>.5?1.22:.72,off=abs(high);
    if(abs(along)>half_+.9||off>edge+.3)return vec2(ink,0.);
    float x=along+half_;
    vec3 page=folded(along,high);
    vec2 p=page.xy;
    // The brush clears the field first and rules it off, in one pass.
    float run=sat(x/wide);
    float done=smoothstep(0.,.2,wordsTake.x*1.6-run)*(1.-smoothstep(0.,.2,wordsTake.y*1.2-run));
    float field=(1.-smoothstep(.0,.5,abs(along)-half_-.2))*(1.-smoothstep(.0,.25,off-edge));
    ink=mix(ink,base,field*sat(wordsTake.z*2.));
    float rule=1.-smoothstep(.035,.035+aa,abs(off-edge));
    float second=1.-smoothstep(.018,.018+aa,abs(off-edge+.14));
    ink=mix(ink,1.-base,max(rule,second)*done*(1.-smoothstep(0.,.3,abs(along)-half_-.35)));
    Words k=words(p);
    float on=penned(k,.08);
    // Wet paint soaks in from the middle of the stroke and dries out the same way.
    float soak=(noise(p*5.)-.5)*.16;
    float cover=smoothstep(-aa,aa,k.d+.005-(1.-on)*.3+soak*(1.-on))*sat(on*3.)*page.z;
    float wet=cover*(1.-smoothstep(0.,.3,wordsTake.x*1.3-k.s))*(1.-wordsTake.y);
    // A brush loaded by hand: thicker here, thinner there.
    return vec2(mix(ink,1.-base,cover*(.8+.2*smoothstep(.2,.7,noise(p*vec2(3.,7.))))),wet);
  }
`;

export function frieze(w, tale) {
  const u = w.uniforms;
  // World x and z of the chosen pot, and in w the pot turn to its near side.
  u.friezePot = uniform(new T.Vector2(1e4, 0));
  u.frieze = uniform(new T.Vector4(1, 0, 1, 0));
  const fold = folder(u);
  const at = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    spot = new T.Vector3();
  let held = null;
  // The two pots at the front flanks of this stage and of the next.
  const places = () => {
    const s = Math.round(tale.pots[1].x / slot);
    return [s, s + 1].flatMap((stage) =>
      [0, 1].map((n) => ({
        x: stage * slot + cargo[n][0],
        z: cargo[n][1],
        turn: cargo[n][2],
        size: cargo[n][3],
        stage,
        n,
      })),
    );
  };
  // How wide a disc on the screen stands before the writing.
  const before = (center, radius, a, b) => {
    spot.copy(center).project(w.camera);
    const r =
      (radius / center.distanceTo(w.camera.position)) * (1 / Math.tan((w.camera.fov * Math.PI) / 360));
    const x = spot.x * w.camera.aspect;
    const over = Math.min(x + r, b.x * w.camera.aspect) - Math.max(x - r, a.x * w.camera.aspect);
    return Math.max(0, over) / Math.max(0.001, (b.x - a.x) * w.camera.aspect);
  };
  const measure = (place, words) => {
    const { camera } = w;
    const h = 0.3 * (((3.1 * place.stage * 7) % 1) - 0.5),
      z = place.z + h * 0.2;
    const radius = radiusAt(0, mid) * place.size;
    const face = Math.atan2(camera.position.x - place.x, camera.position.z - z);
    const long = Math.max(1, fold(words.box));
    const em = Math.min(0.27, (wrap * radius) / long);
    const half = (0.5 * long * em) / radius;
    const y = mid * place.size;
    from.set(place.x + radius * Math.sin(face - half), y, z + radius * Math.cos(face - half));
    to.set(place.x + radius * Math.sin(face + half), y, z + radius * Math.cos(face + half));
    up.set(0, em, 0);
    let seen = readable(camera, from, to, up);
    at.copy(from).project(camera);
    const a = at.clone();
    at.copy(to).project(camera);
    const b = at.clone();
    const o = tale.out;
    let hidden = before(spot.clone().set(o.potX, 1.25 + o.lift, 0), 1.0, a, b);
    if (o.q > 0.3)
      hidden = Math.max(
        hidden,
        before(spot.clone().set(tale.pots[1].x + o.x, o.y, o.z), 1.7 * o.size + 0.2, a, b),
      );
    seen *= 1 - Math.min(1, 2.5 * hidden);
    // The great picture is thrown onto every pot.
    if (o.copies > 0.05) seen = 0;
    return { seen, face, em: em / place.size, radius: radius / place.size };
  };
  const words = inscribe(w, 'octopus', {
    rows: 2,
    seen(state) {
      if (held && u.wordsTake.value.z > 0) return measure(held, state).seen;
      return Math.max(...places().map((p) => measure(p, state).seen));
    },
  });
  w.updates.push(() => {
    tale.titled = words.live || words.due;
    if (u.wordsTake.value.z <= 0) held = null;
    else {
      if (!held) {
        let best = -1;
        for (const p of places()) {
          // Prefer the one that stays put while the hero walks off to the right.
          const s = measure(p, words).seen + (p.n === 1 ? 0.01 : 0);
          if (s > best) {
            best = s;
            held = p;
          }
        }
      }
      const m = measure(held, words);
      u.friezePot.value.set(held.x, held.z);
      u.frieze.value.set(1 / m.em, m.face - held.turn, m.radius / m.em, fold(words.box));
    }
  });
}
