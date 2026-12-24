import * as T from 'three';
import { uniform } from '../world.js';
import { R } from './eclipse-figures.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// Valleys on the edge of the moon let the light behind it through, and they spell
// the name, along the inside of the limb. A bead of sun runs along the edge and cuts
// them one after another; a second bead closes them again.
export const beadGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 valleys;   // one em, radius of the middle of the line
vec3 baily(vec3 at,vec3 middle){
  if(wordsTake.z<=0.)return vec3(0.);
  vec3 f=normalize(cameraPosition-middle),side=normalize(cross(vec3(0.,1.,0.),f)),up=cross(f,side);
  // Where the ray passes the middle of the moon, as we see it.
  vec3 v=normalize(at-cameraPosition),h=cameraPosition+v*dot(middle-cameraPosition,v)-middle;
  vec2 q=vec2(dot(h,side),dot(h,up));
  float r=length(q),a=atan(q.x,q.y),em=valleys.x,rm=valleys.y;
  // Before the branch: a derivative taken along its edge draws a line there.
  float px=max(length(fwidth(q))/em,.008);
  if(r<rm-.5*wordsBox.y*em-.1)return vec3(0.);
  vec2 p=vec2(a*rm/em+.5*wordsBox.x,(r-rm)/em+.3);
  // Ragged as the edge of the moon is: its hills and valleys cross every letter.
  Words k=words(p);
  float tooth=(noise(q*60.)-.5)*.045+(noise(q*150.+7.)-.5)*.025;
  float cut=penned(k,.04),ink=clamp((k.d+tooth)/px+.5,0.,1.)*cut;
  // What shows through is the corona: white at the end nearest the rim, dying to
  // its own colour inwards, and streaked along the radius as it is outside.
  float rise=wordsBox.z>1.5?p.y-(p.y>0.?.53:-.53):p.y;
  float hot=smoothstep(.02,.7,rise);
  float streak=noise(vec2(a*190.+salt,r*9.-.4*clock))*.65+.35*noise(q*120.-.5*clock);
  vec3 sun_=mix(mix(dye[2],dye[0],.18),vec3(1.,.95,.86),.55);
  vec3 deep=mix(dye[1],dye[2],.5);
  vec3 c=mix(deep*.85,mix(sun_,vec3(1.,.97,.92),.6)*1.2,hot)*ink*(.66+.68*streak);
  // Thin rays spill from each gap, inwards and out towards the rim.
  float ray=pow(noise(vec2(a*240.,salt+3.)),6.)*(1.-ink)*cut;
  Words over=words(p+vec2(0.,.13)),under=words(p-vec2(0.,.13));
  c+=(deep*smoothstep(-.04,.03,over.d)*.5+mix(deep,sun_,.6)*smoothstep(-.04,.03,under.d)*.75)*ray;
  Words column=words(vec2(p.x,wordsBox.z>1.5?.87:.34));
  float above=smoothstep(wordsBox.z>1.5?1.15:.62,wordsBox.z>1.5?1.35:.9,p.y)*step(r,${R.toFixed(3)});
  c+=mix(sun_,deep,.4)*above*smoothstep(-.1,.02,column.d)*penned(column,.04)
    *pow(noise(vec2(a*170.,salt)),3.)*(.2+.8*smoothstep(rm,${R.toFixed(3)},r))*1.5;
  // The bead on the edge, over the valley that is being cut or closed.
  float going=step(.001,wordsTake.y),front=mix(wordsTake.x,wordsTake.y,going);
  float busy=smoothstep(0.,.08,front)*smoothstep(1.,.9,front);
  vec2 bead=vec2((a-(front-.5)*wordsBox.x*em/rm)*${R.toFixed(3)},r-${R.toFixed(3)}+.012);
  c+=sun_*busy*(1.3*exp(-900.*dot(bead,bead))+.45*exp(-length(bead*vec2(16.,70.))));
  return c*wordsTake.z;
}
`;

// look, sight and flown are the scene's own account of what hangs in the sky.
export function beads(w, play) {
  const u = w.uniforms;
  u.valleys = uniform(new T.Vector4(0.2, 1.2, 0, 0));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const at = (a, r, out) => {
    const x = 0.45 * u.look.value.x * u.sight.value.y,
      y = 0.45 * u.look.value.x * u.sight.value.z;
    return out.set(x + r * Math.sin(a), y + r * Math.cos(a), 0);
  };
  const words = inscribe(w, 'eclipse', {
    rows: 2,
    seen() {
      // Not across the lion, the wings or the sun laid bare.
      const { y, z, w: bare } = u.look.value;
      if (y > 0.25 || z > 0.25 || bare > 0.01 || u.flown.value.x > 0.01) return 0;
      const { x: em, y: r } = u.valleys.value,
        half = (0.5 * words.box.x * em) / r;
      // Further round than this it is read with a tilted head.
      if (half > 1.35) return 0;
      at(-half, r, from);
      at(half, r, to);
      return readable(w.camera, from, to, up.set(0, em, 0));
    },
  });
  w.updates.push(() => {
    const box = words.box,
      // Two and a half radians of the limb hold the line.
      em = Math.min(box.x < 6 ? 0.23 : 0.19, (2.5 * 1.2) / Math.max(1, box.x), 0.48 / box.y);
    u.valleys.value.set(em, R - 0.04 - 0.5 * box.y * em, 0, 0);
    // The threads do not weave a new picture across the name while it is up.
    play.named = u.wordsTake.value.z > 0;
    play.wanted = w.inscription.due;
  });
}
