import * as T from 'three';
import { uniform } from '../world.js';
import { aboard, cycle, spot } from './mirage-voyage.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// The name lies in the near arc of the ring. Its ice is drawn out of the lanes round it
// into letters, each thin lane sliding at its own speed until they line up, and when
// the song has been named the faster inner lanes draw it out again.
export const sortGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 ringWords;   // middle of the line (angle), radius of its middle, one em along and across
void sorted(inout vec3 c,inout float cover,float r,float a,float px,vec3 lit,float body,float dim){
  if(wordsTake.z<=0.||abs(a)>1.4)return;
  // Along the arc by how far across the picture, so that no letter is crowded at the turn.
  vec2 p=vec2(r*(sin(a)-sin(ringWords.x))*globe.w/ringWords.z+.5*wordsBox.x,(ringWords.y-r)*globe.w/ringWords.w+.3);
  if(p.x<-1.5||p.x>wordsBox.x+1.5||abs(p.y-.3)>wordsBox.y*.5+.1)return;
  float raw=1.-wordsTake.x,gone=wordsTake.y,loose=raw*raw+gone*gone;
  float lane=floor(p.y*13.);
  vec2 q=p+vec2((hash21(vec2(lane,3.))-.5)*5.*loose+(p.y-.3)*5.*(gone*gone-raw*raw),0.);
  float there=wordsTake.z*(1.-smoothstep(.55,1.,loose));
  // Lumps of ice, a few lines high, sliding along their lanes. Each one is in the
  // letter or out of it, so that the edges are ragged with them.
  vec2 g=vec2(p.x*9.-clock*(.3+.4*hash21(vec2(floor(p.y*9.),9.))),p.y*9.);
  vec2 id=floor(g),f=fract(g)-.5;
  float h=hash21(id);
  f-=(vec2(fract(h*37.),fract(h*91.))-.5)*.3;
  Words k=words(q+(vec2(fract(h*13.),fract(h*57.))-.5)*.05);
  // The sun is up and to one side: what stands proud is lit there and shades the other.
  Words low=words(q+vec2(-.07,.085));
  float aa=max(px*globe.w/ringWords.w,.004);
  float ink=smoothstep(-.035-aa,.012+aa,k.d),near=smoothstep(-.248,-.06,k.d);
  float lump=1.-smoothstep(.3,.66,length(f-vec2(0.,.04)));
  float side=sat(.5+1.1*(f.y-f.x));
  float shade=smoothstep(-.04,.04,low.d)*(1.-ink);
  float rim=sat((k.d-low.d)*11.)*ink;
  // What was gathered came from round about, which is left dark.
  c*=1.-there*max(.55*near*(1.-ink),.7*shade);
  vec3 ice=mix(lit,vec3(1.,.96,.88),.25+.6*fract(h*7.3))*(.7+.45*body)*(.3+.85*dim);
  float glint=step(.9,h)*lump*pow(.5+.5*sin(h*400.+2.5*clock),6.);
  vec3 letter=ice*(.52+.62*lump*(.45+.8*side))+ice*.3*rim+(lit+.4)*glint*.8;
  c=mix(c,letter,ink*there);
  cover=mix(cover,1.,max(ink,near*.75)*there);
}
`;

export function sortWords(w, plan, voyage, clock) {
  const u = w.uniforms,
    R = plan.radius,
    radius = 1.57;
  u.ringWords = uniform(new T.Vector4(0, radius, 1.7, 3));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    low = new T.Vector3(),
    high = new T.Vector3(),
    ship = spot(),
    mast = new T.Vector3();
  const at = (a, r, out) =>
    out
      .copy(plan.center)
      .addScaledVector(plan.down, r * R * Math.cos(a))
      .addScaledVector(plan.across, r * R * Math.sin(a));
  let middle = 0.1;
  // The angle that lies x world units along the line from its middle.
  const along = (x) => Math.asin(Math.max(-1, Math.min(1, Math.sin(middle) + x / (radius * R))));
  const half = () => 0.5 * words.box.x * u.ringWords.value.z;
  const look = () => {
    const em = u.ringWords.value.w;
    at(along(-half()), radius, from);
    at(along(half()), radius, to);
    at(middle, radius - em / R, up).sub(at(middle, radius, low));
    return readable(w.camera, from, to, up);
  };
  // How much of the line has a ship in front of it, `later` seconds from now.
  const spots = Array.from({ length: 22 }, () => new T.Vector3()),
    hit = Array(22);
  const hidden = (later) => {
    const tall = (0.3 * words.box.y * u.ringWords.value.w) / R;
    spots.forEach((p, n) => {
      at(along(((n >> 1) / 5 - 1) * half()), radius + (n % 2 ? tall : -tall), p).project(w.camera);
      hit[n] = 0;
    });
    for (let i = 0; i < 6; i++) {
      const own = clock() + later - 2.1 * i;
      if (i && own < (i < 3 ? 18 : cycle + 18)) continue;
      voyage.at(own, ship);
      const size = i ? 0.85 : 1.12;
      mast.copy(ship.at).project(w.camera);
      high.copy(ship.at).setY(ship.at.y + 2.3 * size);
      high.project(w.camera);
      const far = w.camera.position.distanceTo(ship.at),
        wide = (1.1 * size) / (far * Math.tan((w.camera.fov * Math.PI) / 360) * w.camera.aspect);
      spots.forEach((p, n) => {
        if (mast.z < 1 && Math.abs(p.x - mast.x) < wide && p.y > mast.y && p.y < high.y) hit[n] = 1;
      });
    }
    return hit.reduce((a, b) => a + b, 0) / hit.length;
  };
  const free = (later) => aboard((((clock() + later) % cycle) + cycle) % cycle) < 0.3;
  // The stretch of the arc that stays clearest, and how much of the line is lost there.
  const choose = () => {
    let best = 9,
      lost = 1,
      kept = 0.05;
    for (const a of [0.05, -0.08, 0.16, -0.18, 0.27, -0.29, 0.38, -0.4]) {
      middle = a;
      if (look() < 0.8) continue;
      // The voyage all but stops for the words, so what is clear now stays clear.
      const now = (hidden(0) + hidden(1.5)) / 2,
        score = now + 0.08 * Math.abs(a);
      if (score < best) [best, lost, kept] = [score, now, a];
    }
    middle = kept;
    return lost;
  };
  let lost = 1;
  const words = inscribe(w, 'mirage', {
    longest: 14,
    rows: 2,
    seen() {
      if (u.wordsTake.value.z > 0) {
        if (!free(0)) return 0;
        const over = hidden(0);
        return over > 0.5 ? 0.3 : look() * (over > 0.25 ? 0.45 : 1);
      }
      // Only with the shore under us, and no ship much in the way.
      if (!free(0) || !free(1.5)) return 0;
      lost = choose();
      return lost < 0.14 ? look() : 0.3;
    },
  });
  w.updates.push(() => {
    const box = words.box,
      value = u.ringWords.value;
    if (value.w && u.wordsTake.value.z > 0) return;
    // Under four lines in a hundred of the picture, seen from the shore.
    const tall =
      2 * w.camera.position.distanceTo(at(0, radius, low)) * Math.tan((w.camera.fov * Math.PI) / 360);
    value.z = Math.min((box.x < 6 ? 0.056 : 0.044) * tall, 24 / Math.max(1, box.x));
    value.w = Math.min(1.85 * value.z, 8.6 / box.y);
    if (free(0) && words.due) choose();
    value.x = middle;
  });
  // How fast the voyage may go: while the ring spells, the ships all but wait, and
  // before it does they hurry out of its way.
  return () => {
    if (!words.live && !words.due) return 1;
    // Nearly home from the ring, she comes down the sooner.
    if (!free(0)) return words.due && ((clock() % cycle) + cycle) % cycle > 18 ? 1.8 : 1;
    if (words.live) return 0.12;
    return lost < 0.14 ? 0.12 : 1.8;
  };
}
