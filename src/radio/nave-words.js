// The song title is cut into the floor, as the names on the ledger stones of a
// church are. A small ParticleGAN that learned from Roman lettering in marble
// how a mason's groove wanders and swells round the middle of a letter, and how
// it spreads at its ends, gives the cut (training/growth, grown.js); the floor
// here makes it a V of stone and lights it with its own windows and candles.
// Nothing is painted on: no pool of light, no colour of its own but the dirt
// that lies in every old cut. We walk up to it, stop to read, and walk on.
import * as T from 'three';
import { inscribe, wordsGLSL } from './words.js';
import { grownGLSL } from './grown.js';
import { uniform } from '../world.js';

// Where the two rows (or the one) lie on the picture, for 1080 lines: the foot
// and the capitals' height. The farther row first. Below, the controls.
const PLACE = [[{ foot: 752, cap: 70 }], [{ foot: 716, cap: 60 }, { foot: 808, cap: 66 }]],
  LEAST = 40, // lines of 1080 in a capital, or the floor does not take the title
  WIDEST = 510, // of those lines, the longest row
  CAP = 0.7, // ems in a capital
  STAND = 2.95, // meters from the middle to the candelabra (nave-glsl.js)
  SLOWING = 1.2; // per second, as the walk in nave.js comes to rest

// For the floor's vertex shader: the stones under the writing lie still.
export const stillGLSL = /* glsl */ `
uniform vec3 calm;  // middle of the writing across and ahead, and how much of it is there
float resting(float x,float d){
  return 1.-calm.z*smoothstep(7.5,5.,abs(d-calm.y))*smoothstep(5.6,3.8,abs(x-calm.x));
}
`;

export const castGLSL = /* glsl */ `
${wordsGLSL}
${grownGLSL}
uniform vec4 lectern[2]; // farther and nearer row: middle across, foot ahead, one em across and in depth
uniform float between;   // meters ahead, where one row ends and the other begins
// Where the stone is cut. at: across and ahead on the floor. Returns how far
// inside the line (0..1); face: which way the wall of the V there is turned, in
// x and z of the world; deep: 0 at the arris, 1 at the bottom.
float carved(vec2 at,float top,out float lip){
  lip=0.;
  if(wordsTake.z<=0.||top<.5)return 0.;
  float far_=step(between,at.y),rows=step(1.5,wordsBox.z);
  vec4 row=far_>.5?lectern[0]:lectern[1];
  vec2 p=(at-row.xy)/row.zw;
  p+=vec2(.5*wordsBox.x,(1.-rows)*.3+rows*(far_>.5?.53:-.53));
  // Each stretch of floor shows its own row only.
  if(rows>.5&&(far_>.5?p.y<.34:p.y>.34))return 0.;
  if(p.x<-.6||p.x>wordsBox.x+.6||abs(p.y-.3)>wordsBox.y)return 0.;
  vec4 g=texture2D(grit,p*.21+.37),fine=texture2D(grit,p*1.7);
  // Stone does not keep a ruled edge: it flakes a little along the cut.
  Grown k=grown(p+(fine.rg-.5)*.005);
  // Cut from the start of the line to its end; worn away again in patches.
  float front=wordsTake.x*(wordsBox.x+2.4)-.7-p.x-1.2*(g.r-.5);
  float cut=smoothstep(0.,.9,front)*(1.-smoothstep(g.g*.6,g.g*.6+.4,wordsTake.y))*wordsTake.z;
  if(cut<.01)return 0.;
  // Capped: at the rim of the patch the derivative is taken across a branch.
  float aa=clamp(fwidth(p.x),.004,.03);
  float d=k.deep-(1.-cut)*.08;
  float in_=smoothstep(-aa,aa,d);
  // One thin lip, along the near side of every stroke, where the arris of the
  // stone stands up to the light of the church before us.
  float wide=clamp(fwidth(p.x)+fwidth(p.y),.018,.04);
  lip=(1.-in_)*smoothstep(-wide-aa,-wide+aa,d)*smoothstep(-.1,-.55,k.out_.y/max(length(k.out_),.001))*cut;
  return in_;
}
// Round the writing the windows' pools grow calm, so that nothing there is as
// light or as dark as the cut and its lip. 0..1, with no edge to it.
float hushed(vec2 at){
  if(wordsTake.z<=0.)return 0.;
  float near_=lectern[1].y-.4*lectern[1].w,far_=lectern[0].y+1.*lectern[0].w;
  vec2 q=at-vec2(lectern[0].x,.5*(near_+far_));
  q/=vec2(.5*wordsBox.x*max(lectern[0].z,lectern[1].z)+1.1,.5*(far_-near_)+.8);
  q*=q;
  return exp(-.7*dot(q*q,vec2(1.)))*smoothstep(0.,.5,wordsTake.x)*(1.-wordsTake.y)*wordsTake.z;
}
`;

// Where on the floor the picture's point lies, at this height of 1080 lines:
// meters ahead, and meters for one of those lines across.
export function floorAt(camera, line) {
  // The lens is shifted (nave.js), so this is read from the projection itself.
  const { elements: e } = camera.projectionMatrix,
    half = 1 / e[5],
    way = new T.Vector3(0, (1 - line / 540 + e[9]) * half, -1).applyQuaternion(camera.quaternion),
    deep = -camera.position.y / way.y;
  return { ahead: -(camera.position.z + deep * way.z), per: (deep * half) / 540 };
}

// The title laid on the floor before us as it would be read from here: each row
// stretched in depth to undo the foreshortening. null when it cannot be had.
// stands: meters ahead of the first candelabrum, then one to a bay.
export function lay(camera, box, stands) {
  const rows = PLACE[box.z > 1 ? 1 : 0],
    out = [];
  for (const { foot, cap } of rows) {
    let em = Math.min(cap / CAP, WIDEST / Math.max(1, box.x)),
      high = cap;
    // Letters may be drawn narrower than they are tall, but not much.
    if (em < (0.72 * cap) / CAP) high = (em * CAP) / 0.72;
    if (high < LEAST) return null;
    const near = floorAt(camera, foot),
      top = floorAt(camera, foot - high),
      middle = floorAt(camera, foot - high / 2);
    if (!(near.ahead > 0 && top.ahead > near.ahead)) return null;
    out.push({
      foot: near.ahead,
      top: top.ahead,
      across: em * middle.per,
      deep: (top.ahead - near.ahead) / CAP,
      half: (em * box.x) / 2,
    });
  }
  // No candelabrum may stand between us and a letter.
  const lines = 2 / camera.projectionMatrix.elements[5] / 1080;
  for (let k = -1; k < 5; k++) {
    const at = stands + 6 * k;
    if (at < 2) continue;
    for (const row of out) if (at < row.top + 0.4 && STAND / (at * lines) - 92 < row.half) return null;
  }
  return out;
}

// ready(): there is a floor, and there will be while we read. walk: how fast we go
// and how far we have come.
export function cast(w, ready, walk) {
  const u = w.uniforms;
  u.lectern = { value: [new T.Vector4(0, 12, 0.8, 3), new T.Vector4(0, 9, 0.6, 2)] };
  u.between = uniform(10);
  u.calm = uniform(new T.Vector3());
  let rows = null,
    from = 0,
    stop = 0;
  // A name too long for the floor at any time.
  const never = () => WIDEST / Math.max(1, words.box.x) < (0.72 * LEAST) / CAP;
  const words = inscribe(w, 'nave', {
    rows: 2,
    longest: 14,
    seen: () => (ready() && w.camera.aspect > 1.3 && rows ? 1 : 0),
    // The candelabra pass, one to a bay: the floor between them comes round soon.
    soon: () => (never() ? Infinity : 3),
  });
  w.updates.push(() => {
    if (never()) words.refuse();
    const { trek, speed } = walk();
    // Once a place is found we make for it, and the writing stays where it is.
    // While something else holds the church we walk on, and it is found anew.
    if (rows && (words.live || (words.due && ready()))) {
      const come = trek - from;
      rows.forEach((r, i) => u.lectern.value[i].set(0, r.foot + stop - come, r.across, r.deep));
      if (rows.length < 2) u.lectern.value[1].copy(u.lectern.value[0]);
      const near = rows.at(-1),
        mid = rows.length > 1 ? (rows[0].foot + near.top) / 2 : 0;
      u.between.value = rows.length > 1 ? mid + stop - come : 1e4;
      u.calm.value.set(0, (near.foot + rows[0].top) / 2 + stop - come, u.wordsTake.value.z);
      return;
    }
    u.calm.value.z = 0;
    rows = null;
    if (!words.due) return;
    // As we shall see it when we have stopped: our eyes come down to read (nave.js).
    const rest = w.camera.clone();
    rest.position.y = 2.55;
    rest.lookAt(rest.position.x, 0.75, rest.position.z - 24);
    rest.updateMatrixWorld();
    from = trek;
    // A step farther than the slowing alone would take us, as the walk has it.
    stop = speed / SLOWING + 0.27;
    // The candelabra stand once a bay, the first half a bay on from its pier.
    rows = lay(rest, words.box, (((3 - trek - stop) % 6) + 6) % 6);
  });
  return words;
}
