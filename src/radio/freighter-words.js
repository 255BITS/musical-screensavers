import * as T from 'three';
import { uniform } from '../world.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { stage } from './wonders/freighter-voyage.js';

// The name of the ship is sprayed through a stencil onto a plate along her flank,
// whichever is turned to us. On the near side a rig on a rail does the spraying under
// its own lamp, and later strips it.
export const plate = { from: -3.45, to: 1.7, y: -0.73, z: 1.16, high: 0.74 };
const park = plate.to - 0.14,
  rail = plate.y + plate.high / 2 + 0.07;

export function fittings(y, { works, bare, board, rig, glow }) {
  const { from, to, z, high } = plate,
    mid = (from + to) / 2;
  for (const s of [1, -1]) {
    y.box([mid, plate.y, s * (z - 0.03)], [to - from, high, 0.05], board, { edge: 0.014 });
    for (const h of [-high / 2, high / 2])
      y.box([mid, plate.y + h, s * (z - 0.01)], [to - from + 0.06, 0.045, 0.075], works, { edge: 0.008 });
    for (let x = from + 0.2; x < to; x += 0.78) y.tube([x, plate.y, s * (z - 0.05)], [x, plate.y + 0.1, s * 0.45], 0.028, 0.028, works, { sides: 6 }); // prettier-ignore
  }
  y.tube([from, rail, z + 0.04], [to, rail, z + 0.04], 0.022, 0.022, bare, { sides: 6 });
  for (const x of [from, to]) y.box([x, rail - 0.04, z], [0.07, 0.13, 0.12], works, { edge: 0.01 });
  // The carriage, its arm, the nozzle and the lamp.
  y.box([park, rail, z + 0.07], [0.17, 0.11, 0.1], rig, { edge: 0.02 });
  y.tube([park, rail, z + 0.1], [park + 0.04, rail - 0.11, z + 0.2], 0.018, 0.014, rig, { sides: 6 });
  y.box([park + 0.04, rail - 0.12, z + 0.19], [0.08, 0.045, 0.07], rig, { edge: 0.012 });
  y.box([park + 0.04, rail - 0.149, z + 0.18], [0.055, 0.012, 0.045], glow, { edge: 0.002 });
}

// Goes into the shader of the hull. q is a place on the ship.
export const paintGLSL = /* glsl */ `
${wordsGLSL}
uniform vec4 boardAt;   // start of the baseline, one em, where the rig is
uniform float nameSide; // which flank: 1 or -1
// The bare plate.
vec3 boardPaint(vec2 q,float blot,float grain){
  vec3 c=mix(vec3(.046,.042,.04),vec3(.066,.045,.032),step(.5,fract(floor((q.x-(${plate.from.toFixed(2)}))/.78)*.62)))*(.6+.9*blot)*(.75+.5*grain);
  // Seams where the plates meet, and their rivets.
  float along=fract((q.x-(${plate.from.toFixed(2)}))/.78)*.78;
  float edge=abs(abs(q.y-(${plate.y.toFixed(2)}))-${(plate.high / 2 - 0.075).toFixed(3)});
  c*=1.-.6*(1.-smoothstep(.004,.012,min(along,.78-along)));
  c+=.08*(1.-smoothstep(.009,.016,length(vec2(mod(q.x,.13)-.065,edge))));
  return mix(c,vec3(.16,.06,.03),smoothstep(.64,.8,blot*.7+grain*.35)*.7);
}
// The name, over whatever c the hull has there. seam: how deep in a joint. flood: how
// much the work lamps give to this place.
vec3 shipName(vec3 c,vec3 q,vec3 l,float px,float blot,float grain,float seam,out float flood,out float wet){
  flood=0.;wet=0.;
  if(wordsTake.z<=0.||l.z*nameSide<.9)return c;
  float em=boardAt.z;
  vec2 p=vec2(nameSide*(q.x-boardAt.x),q.y-boardAt.y)/em;
  float high=wordsBox.z>1.5?1.3:.8;
  if(p.x<-1.5||p.x>wordsBox.x+1.5||abs(p.y-.3)>high+1.)return c;
  // Lamps hung along the flank: bright under each, dim between.
  float pool=.45+.75*pow(.5+.5*cos((q.x+.4)*3.1),3.);
  flood=pool*(1.-smoothstep(high,high+.9,abs(p.y-.3)))*smoothstep(-1.5,0.,p.x)*smoothstep(1.5,0.,p.x-wordsBox.x)
    *smoothstep(0.,.3,wordsTake.x)*(1.-wordsTake.y);
  float aa=px/em;
  Words k=words(p);
  float done=penned(k,.02)*wordsTake.z;
  float line=p.y-(wordsBox.z>1.5?(p.y>.3?.53:-.53):0.);
  // The bridges that hold a stencil together.
  float bridge=1.-.75*(1.-smoothstep(.02,.02+aa,abs(line-.3)))*step(.35,fract(k.i*.37));
  // Paint does not hold on old rust, and flakes off the rivets and out of the joints.
  float fleck=noise(q.xy*95.),chip=smoothstep(.7,.82,noise(q.xy*23.)*.65+fleck*.35);
  float rivet=1.-smoothstep(.012,.02,length(fract(q.xy*vec2(7.3,6.1))-.5)/6.5);
  float ink=clamp((k.d+.03)/max(aa,.001)+.5,0.,1.)*bridge*(1.-.6*chip)*(1.-.6*rivet)*(1.-.55*sat(seam))*done;
  // Spray that got past the edge of the mask, and rust that has run from under it.
  float over=smoothstep(-.12,-.02,k.d)*(1.-step(-.02,k.d))*step(.66,fleck)*done;
  Words above=words(p+vec2(0.,.3));
  float run=smoothstep(.62,.8,noise(vec2(q.x*46.,q.y*2.)))*step(0.,above.d)*penned(above,.02)*wordsTake.z;
  // The mask has kept the grime off the ground round the letters.
  c*=1.-.45*smoothstep(-.24,-.05,k.d)*done;
  c=mix(c,vec3(.34,.11,.03),run*.85);
  vec3 white=mix(vec3(.82,.77,.64),vec3(.6,.33,.14),smoothstep(.55,.8,blot))*(.72+.4*grain);
  c=mix(c,white,max(ink,.45*over));
  wet=ink*(1.-smoothstep(.0,.1,wordsTake.x*1.02-k.s));
  return c;
}
`;

// Puts a camera where the voyage has it at a time, the ship held still.
const ahead = {},
  there = new T.Vector3();
export function shot(time, camera, aspect) {
  stage(time, ahead);
  const { cos, sin, PI } = Math,
    a = (ahead.turn * PI) / 180,
    e = (ahead.high * PI) / 180,
    half = ahead.far * Math.tan((ahead.lens * PI) / 360);
  camera.position.set(cos(e) * cos(a), sin(e), cos(e) * sin(a)).multiplyScalar(ahead.far);
  camera.position.x += ahead.along;
  camera.position.y = Math.max(camera.position.y, 2.8 - ahead.moon);
  there.set(
    ahead.along - sin(a) * ahead.left * half * 1.78,
    -ahead.up * half,
    cos(a) * ahead.left * half * 1.78,
  );
  camera.fov = ahead.lens;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  camera.lookAt(there);
  camera.updateMatrixWorld();
  // Whether the gas has her: on the way in it does, later she stands clear of it.
  return ahead.gas >= 0.55 && !(ahead.t > 31 && ahead.t < 47);
}

export function registry(w, clock) {
  const u = w.uniforms;
  u.boardAt = uniform(new T.Vector4(0, plate.y, 0.2, park));
  u.nameSide = uniform(1);
  u.rig ??= uniform(0);
  const probe = new T.PerspectiveCamera(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    low = new T.Vector3();
  let middle = 0,
    side = 1,
    em = 0.27,
    long = 0;
  const two = () => words.box.z > 1.5;
  const look = (camera, half) => {
    const y = plate.y;
    from.set(middle - side * half, y, side * plate.z);
    to.set(middle + side * half, y, side * plate.z);
    const v = camera.position;
    // Not from too far round to the bow or the stern.
    if ((side * v.z - plate.z) / Math.hypot(v.x - middle, v.y - y, v.z - side * plate.z) < 0.32) return 0;
    // And clear of the buttons.
    low.copy(from).setY(y - (two() ? 0.8 : 0.3) * em);
    if (low.project(camera).y < -0.66) return 0;
    return readable(camera, from, to, up.set(0, em, 0));
  };
  // The flank and the stretch of it that stay in the picture longest, and for how
  // many seconds of the voyage from now that is.
  const choose = () => {
    // About four lines in a hundred of the picture, as far off as she will soon be.
    shot(clock() + 2, probe, w.camera.aspect);
    const tall =
      2 * probe.position.distanceTo(from.set(-0.8, plate.y, 0)) * Math.tan((probe.fov * Math.PI) / 360);
    em = Math.min(
      Math.max(0.2, (words.box.x < 6 ? 0.058 : 0.042) * tall),
      0.52,
      (plate.to - plate.from - 0.25) / Math.max(1, words.box.x),
      (1.3 * plate.high) / words.box.y,
    );
    const half = 0.5 * em * words.box.x,
      room = Math.max(0, plate.to - plate.from - 2 * half - 0.2);
    let best = -1;
    let chosen;
    side = probe.position.z > 0 ? 1 : -1;
    for (const place of [0.5, 0.25, 0.75, 0, 1]) {
      middle = plate.from + 0.1 + half + room * place;
      let lasts = 0;
      while (lasts < 6) {
        const lost = shot(clock() + lasts, probe, w.camera.aspect);
        if (lost || look(probe, half) <= 0.55) break;
        lasts++;
      }
      if (lasts > best) [best, chosen] = [lasts, middle];
    }
    middle = chosen;
    return Math.max(0, best - 1);
  };
  const words = inscribe(w, 'freighter', {
    rows: 2,
    longest: 30,
    seen() {
      const half = 0.5 * em * words.box.x;
      if (u.wordsTake.value.z > 0) return look(w.camera, half);
      // Only where it can be read for a good while, sprayed and all.
      long = choose();
      return long >= 4 ? look(w.camera, 0.5 * em * words.box.x) : 0.1 * long;
    },
  });
  w.updates.push(() => {
    const take = u.wordsTake.value,
      box = words.box;
    if (take.z <= 0 && words.due) long = choose();
    const left = middle - side * 0.5 * em * box.x;
    u.boardAt.value.set(left, plate.y - 0.3 * em, em, 0);
    u.nameSide.value = side;
    // The rig goes where the pen is: along the line writing, along it again stripping.
    const data = u.wordsHomes.value.image.data;
    const pen = (s) => {
      let sum = 0;
      for (let i = 0; i < 48; i++)
        sum += data[4 * Math.min(2047, Math.max(0, Math.round(s * 2047) - 24 + i))];
      return Math.min(plate.to - 0.1, left + (sum / 48) * em);
    };
    const ease = (x) => x * x * (3 - 2 * x),
      part = (x) => ease(Math.max(0, Math.min(1, x)));
    let at = park;
    if (take.z > 0 && side > 0) {
      if (take.y > 0) at = mix(mix(park, pen(take.y), part(take.y * 5)), park, part((take.y - 0.85) / 0.15));
      else if (take.x < 1) at = mix(park, pen(take.x), part(take.x * 6));
      else at = mix(pen(1), park, part(take.w / 1.5));
    }
    u.rig.value = at - park;
    u.boardAt.value.w = at;
  });
  // How fast she sails: all but waiting while her name is on her, and before that
  // hurrying round to where it can be read.
  return () => (words.live ? 0.3 : words.due ? (long >= 4 ? 0.3 : 1.8) : 1);
}
const mix = (a, b, t) => a + (b - a) * t;
