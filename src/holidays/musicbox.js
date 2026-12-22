import { gradual } from '../gradual.js';
import * as T from 'three';
import { Parts, PI, RIGHT, gold, brass, metal, wood, snow, star, surface } from '../craft.js';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { reindeer } from '../reindeer.js';
import { contacts } from '../shadows.js';
import { snowfield } from './snowfield.js';
import { additive, billboards, noCull, shader } from '../world.js';
import { chalet } from '../village.js';
import { fir } from '../greens.js';
import { snowfall } from '../weather.js';
import { particleInputs } from './atmosphere.js';
import { stage, frame, titles, travel } from './stage.js';
import { Herd, riders } from './herd.js';
import { glass, room, top } from './globe.js';
import {
  Window,
  atPane,
  backwards,
  beyond,
  glance,
  inside,
  inward,
  lodge,
  outward,
  pane,
} from './doorway.js';
import { blots, hoofprints, wake } from './tracks.js';

const { sin, cos } = Math;
const lacquer = wood(0x961c2b),
  holly = wood(0x1c5148),
  cream = 0xf0d8a8;
const warm = 0xffbb52;
// One round of the story, in seconds. It ends where it began.
const act = 67.5,
  leap = 6.6,
  through = 12.2, // the first of them at the glass
  leave = 17.6, // the camera, towards the window
  journey = 9.6,
  chase = leave + 3.7,
  ride = 34, // round the carousel, between it and the houses
  enter = 52, // in at the window, the other way
  inwards = 8;

// Alternating curved fabric gores with raised brass piping along each seam.
function crown(b) {
  const count = 20,
    step = TAU / count;
  const profile = [
    [0.062, 4.53],
    [0.32, 4.41],
    [0.553, 4.24],
    [1.25, 3.9],
    [1.96, 3.671],
    [2.51, 3.56],
    [2.847, 3.501],
  ];
  const vertices = [],
    indices = [];
  for (let j = 0; j < profile.length; j++) {
    const [r, h] = profile[j];
    for (let i = 0; i <= 6; i++) {
      const a = step * (i / 6 - 0.5);
      vertices.push(r * sin(a), h + 0.024 * sin((PI * i) / 6) * r, r * cos(a));
      const n = j * 7 + i;
      if (i && j) indices.push(n - 8, n - 7, n, n - 8, n, n - 1);
    }
  }
  const panel = surface(vertices, indices);
  for (let i = 0; i < count; i++)
    b.at(0, 0, 0, [0, i * step, 0], () => {
      b.part(panel, i % 2 ? lacquer : cream, 0, 0, 0);
      for (let k = 1; k < profile.length; k++) {
        const edge = ([r, h]) => [r * sin(step / 2), h + 0.012, r * cos(step / 2)];
        b.rod(gold, edge(profile[k - 1]), edge(profile[k]), 0.024, 6);
      }
      const tint = i % 2 ? holly : lacquer;
      b.ball(gold, 0, 3.193, 2.77, 0.462, 0.338, 0.077, null, 18);
      b.ball(tint, 0, 3.199, 2.799, 0.418, 0.288, 0.074, null, 18);
      b.ball(cream, 0, 3.156, 2.853, 0.272, 0.182, 0.042);
      b.ball(tint, 0, 3.157, 2.872, 0.249, 0.159, 0.036);
      star(b, 0, 3.15, 2.912, 0.129, gold, false);
      for (const side of [-1, 1]) {
        b.ball(gold, 0.331 * side, 3.206, 2.86, 0.053, 0.024, 0.027, [0, 0, 0.64 * side]);
        b.lamp(side * 0.171, 3.401, 2.857, 0.037, warm, 2.14, 5.2, i + 0.13);
      }
      b.lamp(0, 2.882, 2.804, 0.046, 0xffcc68, 2.45, 5.1, i + 0.4);
      b.ball(gold, 0, 2.926, 2.804, 0.067, 0.054, 0.065);
    });
  b.cyl(holly, 0, 3.249, 0, 2.793, 0.45, null, 64);
  b.cyl(lacquer, 0, 3.453, 0, 2.849, 0.084, null, 64);
  b.cyl(wood(0x632431), 0, 3.019, 0, 2.792, 0.106, null, 64);
  for (const h of [2.982, 3.346, 3.508]) b.ring(gold, 0, h, 0, 2.838, 0.035, [RIGHT], 96);
  b.cyl(gold, 0, 4.469, 0, 0.223, 0.152, null, 24, 0.42);
  b.ball(lacquer, 0, 4.579, 0, 0.151);
  b.cyl(gold, 0, 4.73, 0, 0.036, 0.36);
}

function platform(w, b) {
  b.lathe(
    lacquer,
    0,
    0,
    0,
    [
      [0, 0.01],
      [2.41, 0.01],
      [2.641, 0.089],
      [2.738, 0.176],
      [2.738, 0.48],
      [2.783, 0.55],
      [0, 0.55],
    ],
    72,
  );
  b.cyl(wood(0xbc6939), 0, 0.568, 0, 2.74, 0.044, null, 70);
  for (const h of [0.13, 0.199, 0.477, 0.559])
    b.ring(gold, 0, h, 0, h < 0.177 ? 2.694 : 2.754, 0.038, [RIGHT], 80);
  b.cyl(holly, 0, 1.768, 0, 0.789, 2.389, null, 24);
  for (const h of [0.62, 0.81, 2.7, 2.885]) b.cyl(gold, 0, h, 0, 0.866, 0.064, null, 36);
  for (let j = 0; j < 12; j++)
    b.at(0, 0, 0, [0, (TAU * j) / 12, 0], () => {
      b.soft(brass, 0, 1.752, 0.771, 0.376, 1.805, 0.088);
      b.soft(metal(j % 2 ? 0x34666f : 0xb06039, 0.59), 0, 1.752, 0.806, 0.313, 1.71, 0.065);
      b.cyl(gold, 0.183, 1.736, 0.798, 0.024, 1.834);
      for (let i = 0; i < 5; i++)
        b.lamp(0, 1.15 + i * 0.302, 0.855, 0.044, 0xffc181, 2.2, 5.65, j * 2 + i + 0.26);
    });
  for (let j = 0; j < 48; j++)
    b.at(0, 0, 0, [0, (TAU * j) / 48, 0], () => {
      b.ball(j % 2 ? holly : brass, 0, 0.337, 2.744, 0.165, 0.114, 0.036);
      b.lamp(0, 0.338, 2.777, 0.044, warm, 2.23, 4.5, 1.7 * j + 0.43);
      b.rod(brass, [0, 0.593, 1.019], [0, 0.593, 2.665], 0.008, 5);
    });
  crown(b);
  return b.bake(w.scene);
}
// These pinpricks are constrained to the circular grooves. On a hit a
// crest runs from one pole to the next, lifting the inlay into a stave.
function inlay(w, deck) {
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    uniform int carouselRow,giltRow;
    varying vec3 ink;
    varying vec2 st;
    void main(){
      int id=gl_InstanceID;
      float t=float(id & 511)/512.,k=float(id >> 9);
      ivec2 cell=fieldCell(giltRow,id);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      vec4 gait=texelFetch(neuralA,fieldCell(carouselRow,id),0);
      float phi=tau*t+.011*gait.w;
      float hit=crest(t);
      float stride=sin(8.*phi+tempo*2.7+.37*gait.y);
      float amp=.118+.076*action.x+.181*hit+.079*sound.y;
      float r=2.89+.046*a.y+.029*cos(phi*16.)+.031*gait.z;
      float h=.337+.061*(k-1.5)+stride*amp+.053*gait.x+.046*b.y;
      if(k>2.5){h=3.45+.057*stride+.07*a.x; r+=.019*gait.w;}
      vec4 eye=modelViewMatrix*vec4(r*sin(phi),h,r*cos(phi),1.);
      st=position.xy;
      eye.xy+=st*(.024+.012*b.x+.007*gait.x)*shimmerSize(hit);
      gl_Position=projectionMatrix*eye;
      ink=mix(vec3(1.,.22,.017),vec3(1.,.88,.43),.55+.51*a.w);
      ink*=shimmer(hit)*(.57+.37*b.z+.31*cos(tempo*2.45+t*32.+a.w));
    }
  `,
    /* glsl */ `
    varying vec3 ink;
    varying vec2 st;
    void main(){
      float d=dot(st,st);
      gl_FragColor=vec4(ink*(exp(-9.*d)+.16*exp(-4.*d)),1.);
    }
  `,
    additive,
  );
  deck.add(noCull(billboards(2048, {}), m, 6));
}

// The village under the glass: a ring of small houses with the carousel on
// its square. The front stays open to the viewer, and one house has a window
// larger than the others.
function* garden(w, b, rng) {
  const shadows = [
    [0, 0.03, 0, 3.75, 3.46, 0.89],
    [pane.x - 0.3, 0.03, pane.z - 1.2, 2.5, 2.2, 0.7],
  ];
  // The moon stands behind the village and draws everything out towards us.
  const cast = (x, z, wide, long) =>
    shadows.push([x + 0.42 * long, 0.028, z + 0.91 * long, wide, long, 0.5, 0.43]);
  cast(pane.x + 0.1, pane.z - 0.4, 1.7, 2.3);
  b.cyl(snow, 0, -0.24, 0, 8.86, 0.5, null, 96);
  for (let i = 0; i < 9; i++) {
    const c = w.models.nets.gilt.sample(rng, 0.197);
    const a = PI + (i - 4) * 0.42 + 0.03 * c[5];
    const r = 7.1 + 0.25 * c[3];
    let x = r * sin(a),
      z = r * cos(a);
    // One stands well to the side, where it leaves the way out free.
    if (i === 8) [x, z] = [-7.8, -0.9];
    else if (Math.hypot(x - pane.x, z - pane.z + 1.2) < 3.3) continue;
    chalet(b, x, 0, z, 0.5 + 0.05 * c[6], a + PI + 0.16 * c[4], { fancy: i % 3 !== 1, smoke: i % 4 === 1 });
    yield;
    shadows.push([x, 0.03, z, 1.25, 1.1, 0.6]);
    cast(x, z, 0.95, 1.7);
  }
  for (let j = 0; j < 26; j++) {
    const c = w.models.nets.carousel.sample(rng, 0.25);
    const back = j < 20;
    // The left side is kept clear: that is the way out.
    const a = back ? PI + (j - 9.5) * 0.235 + 0.05 * c[1] : 0.98 + 0.15 * (j - 20) + 0.03 * c[1];
    const r = back ? 8.2 + 0.2 * c[2] : 6.7 + 0.85 * (j % 2);
    if (j === 18 || j === 19) continue;
    if (back && Math.hypot(r * sin(a) - pane.x, r * cos(a) - pane.z + 1.2) < 2.3) continue;
    const festive = j === 21;
    cast(r * sin(a), r * cos(a), 0.55, 1.25);
    fir(b, r * sin(a), 0, r * cos(a), (back ? 2.3 : 1.85) + 0.35 * c[3] + (festive ? 0.6 : 0), {
      detail: festive ? 1 : 0,
      festive,
    });
  }
  yield;
  lodge(w, b);
  yield* b.baking();
  contacts(w, shadows);
  snowfall(w, { volume: [11.6, 9.4, 11.6], count: 1500, size: 0.6, follow: false, offset: [0, 4.9, 0] });
}

// How far along the way out at a share of the time: slow while the window is
// near, and slow again at the end.
const eased = (q) => q ** 3 / (q ** 3 + (1 - q) ** 2);

export const musicbox = gradual(function* (models, seed, showTitle, edition) {
  const w = yield* stage.steps(models, seed, edition, {
    sky: 0x607bba,
    fill: 0x472b61,
    light: 0xdaa78a,
    dir: [-0.63, 0.46, 0.68],
    fog: 0x1c3154,
    fade: [8.7, 23],
    fields: { frost: 32, village: 2, flame: 16, kindle: 16 },
  });
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const rng = random(seed ^ 81747);
  const b = new Parts(w, seed);
  yield;
  yield* garden(w, b, rng);
  yield;
  const turntable = platform(w, b);
  inlay(w, turntable);
  star(b, 0, 5.06, 0, 0.369, gold, true);
  const finial = b.bake();
  yield* reindeer.steps();
  const herd = new Herd(w);
  yield;
  for (let i = 0; i < riders; i++) {
    const phi = (TAU * i) / riders;
    b.at(0, 0, 0, [0, phi, 0], () => {
      b.cyl(gold, 0, 1.802, 2.14, 0.036, 2.423);
      for (const y of [0.64, 2.93]) {
        b.cyl(brass, 0, y, 2.14, 0.123, 0.107, null, 16, 0.68);
        b.ball(gold, 0, y + (y < 1 ? 0.095 : -0.115), 2.14, 0.084);
      }
      for (let j = 0; j < 35; j++) {
        const a = j * 0.72;
        b.ball(cream, 0.033 * sin(a), 0.751 + 0.062 * j, 2.14 + 0.033 * cos(a), 0.016, 0.023, 0.016, null, 6);
      }
    });
  }
  yield* b.baking(turntable);
  // Snow without end for the time outside, where there is no glass round it.
  const field = snowfield(w);
  const flakes = wake(w);

  const others = new Set(w.scene.children);
  yield;
  const home = yield* room(w);
  yield;
  const prints = hoofprints(w),
    blot = blots(riders);
  w.scene.add(prints.mesh, blot.mesh);
  // All of this is on the other side of the window. The night belongs to both.
  const indoors = w.scene.children.filter((o) => !others.has(o) && o !== home.night);
  const portal = new Window(w);
  w.dispose = () => portal.dispose();

  const lamps = [
    w.point(0, -1.23, 2.62, 1.16, 0xffab55, 3, 4.1),
    w.point(1, 1.46, 2.384, 1.112, 0xffb86a, 2.36, 4.4),
    w.point(2, 0, 2.741, -2.441, 0xffc66b, 1.81, 5),
  ].map((_, i) => [w.uniforms.localTint.value[i], w.uniforms.localTint.value[i].clone()]);
  // This one goes with the camera when it rides round.
  const escort = w.point(3, 0.1, 3.47, 3.898, 0xff9957, 1.422, 5.4);
  const glow = w.uniforms.localTint.value[3],
    dim = glow.clone();
  w.point(4, -19.5, 1.6, 3.4, 0xff9a48, 26, 17);
  w.point(5, 19.5, 0.8, 3.4, 0xff9a48, 26, 17);
  // What falls out of the big window onto the snow.
  const spill = atPane(0, -0.35, 0.95);
  w.point(6, spill.x, spill.y, spill.z, 0xff9a45, 2.1, 3.6);
  w.exposure = 0.936;
  w.bloom = 0.105;
  let scene = 0;
  const write = titles(
    w,
    [
      ['A little', 'Christmas Magic'],
      ['Joy to', 'the World'],
      ['All is', 'Bright'],
      ['Peace on', 'Earth'],
      ['A merry', 'Melody'],
      ['A song for', 'Christmas'],
    ],
    // Only in the village, where there is a quiet sky for the letters.
    {
      y: 0.7,
      pace: 0.72,
      ready: () => (scene > leave + journey && scene < leave + journey + 3) || scene < 0.5,
    },
  );
  // The rounding board under the canopy carries the name, as on any fairground.
  // It always faces the camera: the board turns, the letters stay readable.
  const foot = new T.Vector3(),
    head = new T.Vector3();
  w.perch = (k) => {
    const { position } = w.camera;
    const a = Math.atan2(position.x, position.z) + 2.1 * (k - 0.5);
    foot.set(2.96 * sin(a), 2.97, 2.96 * cos(a));
    head.copy(foot);
    head.y += 0.72;
    return [foot, head];
  };
  w.hero = () => ({ at: [0, 2.7, 0], radius: 3, turn: herd.wheel });

  let abroad = 0,
    glee = 0,
    steps = 0;
  w.begin = () => {
    scene = 0;
    herd.rest();
  };
  const within = new Uint8Array(riders).fill(1),
    passed = new Uint8Array(riders),
    hooves = new Uint32Array(riders);
  const mark = new T.Vector3();
  const landings = new Float32Array(riders).fill(1);
  w.simulations.push((dt, air, t) => {
    // They keep their places until the greeting has been read, and so do we.
    const reading = w.letterBox?.z > 0 && [leap, ride].some((at) => scene > at - 0.1 && scene <= at);
    if (!reading) scene += dt;
    if (scene > act) scene -= act;
    // Once round the roofs, out through the glass and over the table, and home.
    abroad = scene > through ? scene - through : 0;
    const call = scene > chase && scene < enter ? 2 : scene > leap && scene < through + 3 ? 1 : 0;
    const back = herd.step(dt, air, w.movement.pose, herd.lead === null && call === 2 ? 0 : call, abroad);
    // The carousel lights up again with every reindeer that comes home.
    for (let i = 0; i < riders; i++) {
      const here = herd.leaps[i] < 0 || herd.landed(i) || (scene < chase && herd.leaps[i] < 0.4);
      landings[i] += ((here ? 1 : 0) - landings[i]) * (1 - Math.exp(-dt * (here ? 5 : 0.7)));
    }
    glee *= Math.exp(-2.6 * dt);
    if (back >= 0) {
      glee = 1;
      flakes.shed(herd.at[back], 60, 0.9, t);
    }
    const heed = (i) => herd.leaps[i] >= 0 && herd.exits[i] < 0;
    // The candles duck when somebody jumps over them.
    home.wicks.forEach((wick, i) => {
      const near = herd.at.some(
        (at, k) => heed(k) && herd.out[k] > 0.9 && Math.hypot(at.x - wick.x, at.z - wick.z) < 2.1,
      );
      const gust = home.gust[i];
      gust.x += ((near ? 0.3 : 1) - gust.x) * (1 - Math.exp(-dt * (near ? 14 : 2.6)));
      gust.y += ((near ? 1 : 0) - gust.y) * (1 - Math.exp(-dt * (near ? 12 : 3)));
    });
    steps += dt;
    for (let i = 0; i < riders; i++) {
      const at = herd.at[i];
      if (herd.exits[i] >= 0) {
        if (herd.landed(i)) continue;
        flakes.shed(at, 2, 0.35, t);
        const out = beyond(at) > 0 ? 1 : 0;
        if (out && !passed[i]) {
          mark.copy(at).sub(portal.mesh.position);
          const x = mark.x * cos(pane.yaw) - mark.z * sin(pane.yaw);
          portal.rings[i].set(x, mark.y, t, 0);
          flakes.shed(at, 40, 0.5, t);
        }
        passed[i] = out;
        continue;
      }
      passed[i] = 0;
      mark.copy(at);
      mark.y -= glass.y;
      const now = mark.length() < glass.radius ? 1 : 0;
      if (now !== within[i] && heed(i)) {
        mark.normalize();
        home.rings[i].set(mark.x, mark.y, mark.z, t);
      }
      within[i] = now;
      // Hooves on the cloth: a dark spot under them, a print of snow behind.
      const height = at.y - 2.49 - top;
      const cloth = heed(i) && herd.out[i] > 0.95 && Math.hypot(at.x, at.z) < 17.6;
      blot.set(i, at.x, top + 0.035 + 0.002 * i, at.z, cloth ? Math.exp(-0.7 * Math.max(0, height)) : 0);
      const stamp = Math.floor(steps * 3.6 + i * 0.37);
      if (cloth && height < 0.25 && stamp !== hooves[i]) {
        const a = Math.atan2(at.x, at.z),
          side = stamp % 2 ? 0.34 : -0.34,
          r = Math.hypot(at.x, at.z) + side;
        prints.press(r * sin(a), top + 0.03, r * cos(a), -a + 0.14 * side, 0.4, t);
      }
      hooves[i] = stamp;
    }
  });
  // Where the picture in the window is taken from as long as nobody is outside.
  const still = new T.PerspectiveCamera(36.7, 16 / 9, 0.1, 60);
  still.position.set(0, 3.1, 11.8);
  const fog = w.uniforms.fogRange.value,
    clear = fog.clone(),
    cozy = home.uniforms.fogRange.value;
  const eye = new T.Vector3(),
    end = new T.Vector3(),
    start = new T.Vector3(),
    aim = new T.Vector3(),
    focusRoom = new T.Vector3(),
    focusYard = new T.Vector3(),
    via = new T.Vector3();
  let yard = false, // the camera is outside the house
    afield = false, // and so are the places of the reindeer
    big = 1;
  // Draw something that lives in the yard at its place in the room.
  const hang = (o, within) => {
    o.matrixAutoUpdate = false;
    if (within) o.matrix.copy(inward);
    else o.matrix.identity();
    o.matrixWorldNeedsUpdate = true;
  };
  // Set everything that differs between the two sides of the pane.
  const side = (outdoors, reach) => {
    for (const o of indoors) o.visible = !outdoors;
    const k = outdoors ? big : 1;
    home.night.scale.setScalar(k);
    home.night.position.y = glass.y * k;
    field.mesh.scale.setScalar(outdoors ? 12.5 * k : 8.86);
    fog.set(clear.x + reach, clear.y + 1.9 * reach);
  };
  w.updates.push((t) => {
    const d = w.movement.pose,
      gait = herd.gait;
    turntable.rotation.y = herd.wheel;
    // At first a square in a village. Then the lens draws back through the
    // glass, and it was a toy on a table all the time.
    // Later it goes in at the window and through the glass to where it began.
    const inbound = scene > enter;
    const q = inbound ? 1 - clamp((scene - enter) / inwards) : clamp((scene - leave) / journey),
      u = eased(q),
      away = q > 0 && q < 1;
    const wide =
        q === 1 ? 0 : inbound ? 1 - smooth(enter + inwards - 0.6, act - 1, scene) : smooth(8.8, 14.6, scene),
      near = 1 - wide;
    // Behind the letters there is only the night.
    w.shade = w.camera.aspect < 1.21 ? 0.5 : 0.12;
    const balance = write(t);
    const view = travel(w, t);
    const sway = calm ? 0.25 : 1;
    const base = (wide, near, out, focus) => {
      const yaw =
        0.6 *
          sway *
          (d[4] * 0.2 + 0.117 * sin(t * 0.118) + 0.045 * w.take.shot[7] + 0.36 * view.side) *
          (1 - 0.7 * wide) +
        // So that the house with the big window stands clear of the edge.
        0.1 * near;
      // Never as far back as the window behind the camera.
      const tall = clamp(1.25 / w.camera.aspect, 1, 1.1);
      const distance = mix(
        12 + 0.8 * d[6] + 0.324 * balance - 1.5 * view.close * near * sway,
        42.5 * tall + 0.8 * sin(0.2 * t),
        wide,
      );
      const height = mix(
        Math.max(1.6, 3 + 0.9 * d[5] + 0.297 * sin(0.3 * t) + 1.1 * view.rise * sway),
        11 + 0.8 * d[5],
        wide,
      );
      focus.set(0, mix(2.75 + 0.124 * d[7] - 0.712 * view.close * near, 1.2, wide), 0);
      out.set(sin(yaw) * distance, height, cos(yaw) * distance);
      return distance;
    };
    // The places in the yard: low on one side of the square, then all the way
    // round beside the reindeer, and at last in front of the big window.
    const v = clamp((scene - ride) / (enter - ride)),
      beside = smooth(0, 0.3, v) * (1 - smooth(0.76, 1, v));
    const go = smooth(0.1, 1, v),
      way = mix(-0.78, calm ? -0.62 : TAU - 0.62, go);
    const seat = (out, focus) => {
      const a = way + 0.03 * sway * sin(0.21 * t + d[4]);
      const r = mix(mix(11, 6.9, smooth(0.7, 1, v)) + 0.3 * d[6], calm ? 7.5 : 4.5, beside);
      const y = mix(1.35, 1.75, v) - beside * (0.75 - 1.7 * smooth(0.36, 0.62, v)) + 0.12 * sin(0.3 * t);
      out.set(r * sin(a), y, r * cos(a));
      const ahead = a + 0.62 * beside,
        off = 1.5 * beside;
      focus.set(off * sin(ahead), 2.75 - 0.85 * beside, off * cos(ahead));
      focus.lerp(portal.mesh.position, smooth(0.78, 1, v));
      return out.length();
    };
    escort.set(
      mix(0.1, 3.9 * sin(way), beside),
      mix(3.47, 2.3, beside),
      mix(3.898, 3.9 * cos(way), beside),
      escort.w,
    );
    glow.copy(dim).multiplyScalar(1 + 1.5 * beside);
    let distance = q === 1 ? seat(eye, aim) : base(wide, near, eye, aim);
    const before = yard;
    yard = false;
    let clip = 0.1;
    // Late ones are still seen coming when the camera has arrived.
    portal.live = q === 1 && (scene > enter - 4.5 || herd.exits.some((e) => e >= 0 && e < 2.4));
    if (away) {
      // The same walk seen from the room, and from the yard once outside.
      start.copy(eye).lerp(mark.set(inside.x, inside.y, eye.z), smooth(0, 0.25, q));
      focusRoom.copy(aim).applyMatrix4(outward);
      const reach = seat(end, focusYard);
      if (inbound) via.set(-4.05, 1.8, 4.4);
      else via.set(-4.6, 1.9, 6.4);
      backwards(u, start, end, via, eye);
      glance(eye, focusRoom, focusYard, smooth(0.22, 0.97, u), aim);
      const out = beyond(eye);
      yard = out > 0.002;
      if (yard) {
        portal.live = true;
        clip = clamp(0.3 * out, 0.0015, 0.1);
        distance = reach;
      } else {
        eye.applyMatrix4(inward);
        aim.applyMatrix4(inward);
        distance = eye.length();
      }
    }
    big = yard ? mix(2.3, 1, smooth(0.25, 1, u)) : 1;
    w.camera.near = clip;
    w.camera.far = yard ? 60 : 260;
    frame(
      w,
      eye.toArray(),
      aim.toArray(),
      36.7 + 0.93 * d[7] + (calm ? 0 : 13 * beside),
      (q === 1 ? 0.205 : 0.168) * balance,
      1.033,
    );
    afield = yard || q === 1;
    // From inside, the picture in the window has to be taken again.
    if (before && !yard && inbound) portal.size = 0;
    herd.show(w.stroke, d, w.movement.lift, distance, afield);
    hang(flakes.mesh, away && !yard);
    herd.trail.visible &&= !yard && q < 1;
    // In the yard nothing of the room is left, also below the picture.
    side(afield, distance - 11.3);
    const lit = landings.reduce((a, b) => a + b) / riders;
    for (const [now, full] of lamps) now.copy(full).multiplyScalar(0.35 + 0.65 * lit + 0.5 * glee);
    home.present.value = smooth(10.6, 20, distance);
    field.wheel.value = herd.wheel;
    field.merry.value = lit;
    // From afar it is the brightest thing in the village.
    portal.gain.value = 1 + 0.75 * smooth(3, 8, beyond(q === 1 || yard ? eye : still.position));
    // The works run down slowly and the key turns with them.
    home.bow.rotation.x = -0.5 * herd.wheel;
    finial.rotation.y = Math.atan2(eye.x, eye.z) + 0.166 * sin(gait * 0.458);
    w.focus = yard || q === 1 ? eye.length() : distance - mix(1.17 + 0.897 * view.close, 8, wide);
    w.aperture = yard ? 2.3 * smooth(0.5, 1, u) : mix(2.3, 1.5, wide) * (1 - smooth(0, 0.3, q) * (q < 1));
  });

  // The room for the picture in the window, and everything back as it was.
  const inner = (reach) => {
    const outdoors = afield,
      { x, y } = fog,
      seen = home.present.value;
    side(false, reach - 11.3);
    cozy.set(400 + reach, 400);
    home.present.value = 1;
    hang(herd.team, afield);
    hang(flakes.mesh, true);
    return () => {
      side(outdoors, 0);
      fog.set(x, y);
      cozy.set(400, 400);
      home.present.value = seen;
      hang(herd.team, false);
      hang(flakes.mesh, false);
    };
  };
  w.prepass = (renderer, width, height) => {
    if (portal.live) portal.take(renderer, width, height, w.camera, inner);
    else if (portal.size !== width * 10000 + height) portal.take(renderer, width, height, still, inner);
  };
  return w;
});
