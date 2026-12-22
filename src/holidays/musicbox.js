import * as T from 'three';
import { Parts, PI, RIGHT, gold, brass, metal, wood, ruby, snow, star, parcel, surface } from '../craft.js';
import { mix, random, smooth, TAU } from '../random.js';
import { contacts } from '../shadows.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { chalet } from '../village.js';
import { fir } from '../greens.js';
import { snowfall, peaks } from '../weather.js';
import { atmosphere, flutter, particleInputs, constellation } from './atmosphere.js';
import { stage, frame, titles, travel } from './stage.js';
import { omens } from '../radio/dream.js';
import { Herd, riders } from './herd.js';
import { glass, room } from './globe.js';

const { sin, cos } = Math;
const lacquer = wood(0xb01528),
  holly = wood(0x126055),
  cream = 0xffe4ae;
const warm = 0xffbb52;
const act = 44; // seconds from the first leap to the next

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
    72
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
    additive
  );
  deck.add(noCull(billboards(2048, {}), m, 6));
}

// The village under the glass: a ring of small houses with the carousel on
// its square. The front stays open to the viewer.
function garden(w, b, rng) {
  const shadows = [[0, 0.03, 0, 3.75, 3.46, 0.89]];
  b.cyl(snow, 0, -0.24, 0, 8.86, 0.5, null, 96);
  for (let i = 0; i < 9; i++) {
    const c = w.models.nets.gilt.sample(rng, 0.197);
    const a = Math.PI + (i - 4) * 0.42 + 0.03 * c[5];
    const r = 7.1 + 0.25 * c[3];
    const x = r * sin(a),
      z = r * cos(a);
    chalet(b, x, 0, z, 0.5 + 0.05 * c[6], a + PI + 0.16 * c[4], { fancy: i % 3 !== 1, smoke: i % 4 === 1 });
    shadows.push([x, 0.03, z, 1.25, 1.1, 0.6]);
  }
  for (let j = 0; j < 30; j++) {
    const c = w.models.nets.carousel.sample(rng, 0.25);
    const back = j < 20;
    const a = back
      ? Math.PI + (j - 9.5) * 0.235 + 0.05 * c[1]
      : (j % 2 ? 1 : -1) * (1.02 + 0.13 * Math.floor((j - 20) / 2)) + 0.03 * c[1];
    const r = back ? 8.2 + 0.2 * c[2] : 6.6 + 0.85 * (Math.floor((j - 20) / 2) % 2);
    const festive = j === 20 || j === 21;
    fir(b, r * sin(a), 0, r * cos(a), (back ? 2.3 : 1.75) + 0.35 * c[3] + (festive ? 0.5 : 0), {
      detail: festive ? 1 : 0,
      festive,
    });
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 7; j++) {
      const c = w.models.nets.streamer.sample(rng, 0.21);
      const a = side * (0.62 + 0.145 * (j % 4)),
        r = 4.7 + 0.86 * Math.floor(j / 4) + 0.15 * c[2];
      const l = 0.46 + 0.1 * c[5];
      const h = l * (0.86 + 0.4 * c[0]);
      const tint = [0x085f57, 0xcc1b32, 0x145477, 0xf6e0ac][j % 4];
      parcel(b, r * sin(a), 0.01, r * cos(a), l, h, l * 0.84, tint, j % 3 ? gold : ruby, a + 0.5 * c[6]);
      shadows.push([r * sin(a), 0.03, r * cos(a), l * 1.1, l * 0.8, 0.7]);
    }
  b.bake();
  contacts(w, shadows);
  // The real winter is outside, behind the window.
  peaks(w, { z: -60, y: -8, h: 18, seed: w.seed });
  snowfall(w, { volume: [90, 44, 16], count: 1500, size: 1.7, follow: false, offset: [0, 8, -32] });
  snowfall(w, { volume: [11.6, 9.4, 11.6], count: 1500, size: 0.6, follow: false, offset: [0, 4.9, 0] });
  flutter(w, 'streamer', {
    count: 230,
    kind: 'foil',
    center: [0, 4.4, 0],
    extent: [11, 7.6, 10, 1],
    rate: 0.6,
    size: 0.05,
    light: 1.7,
    palette: [0xffb951, 0xf12e35, 0x5de2b4],
  });
}

export function musicbox(models, seed, showTitle, edition) {
  const w = stage(models, seed, edition, {
    sky: 0x607bba,
    fill: 0x472b61,
    light: 0xdaa78a,
    dir: [-0.63, 0.46, 0.68],
    fog: 0x1c3154,
    fade: [8.7, 23],
    fields: { frost: 32, village: 2 },
  });
  const rng = random(seed ^ 81747);
  atmosphere(w, {
    top: 0x060c29,
    mid: 0x122452,
    edge: 0x5494a4,
    sun: [-0.34, 0.24, -1],
    disc: 0xffefca,
    radius: 0.042,
    stars: 1,
    clouds: 0.386,
  });
  const b = new Parts(w, seed);
  garden(w, b, rng);
  const turntable = platform(w, b);
  inlay(w, turntable);
  star(b, 0, 5.06, 0, 0.369, gold, true);
  const finial = b.bake();
  const herd = new Herd(w);
  const home = room(w);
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
  b.bake(turntable);
  const notes = constellation(w, 'gilt', { scale: 0.363, radius: 0.0138 });
  w.point(0, -1.23, 2.62, 1.16, 0xffab55, 3, 4.1);
  w.point(1, 1.46, 2.384, 1.112, 0xffb86a, 2.36, 4.4);
  w.point(2, 0, 2.741, -2.441, 0xffc66b, 1.81, 5);
  w.point(3, 0.1, 3.47, 3.898, 0xff9957, 1.422, 5.4);
  w.point(4, -19.5, 1.6, 3.4, 0xff9a48, 26, 17);
  w.point(5, 19.5, 0.8, 3.4, 0xff9a48, 26, 17);
  w.exposure = 0.936;
  w.bloom = 0.126;
  // Behind the letters there is only the night.
  w.shade = 0.22;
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
    { y: 0.665 }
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

  // The rarest sight: they leave the globe altogether.
  const punch = [0, 0, 0, 0];
  w.simulations.push((dt, air) => {
    punch[0] = air.accent.body;
    punch[1] = air.accent.glint;
    punch[3] = air.pulse;
  });
  const hint = omens(
    { uniforms: w.uniforms, simulations: w.simulations, meter: { response: { punch } } },
    { rest: 70, first: 13 }
  );
  let start = 0,
    scene = 0,
    abroad = -1,
    seen = 0,
    note = 0;
  w.begin = (at = 0) => (start = at);
  const inside = new Uint8Array(riders).fill(1);
  const mark = new T.Vector3();
  w.simulations.push((dt, air, t) => {
    const last = scene;
    scene = (t - start) % act;
    if (scene < last) {
      herd.rest();
      abroad = -1;
    }
    if (abroad < 0 && scene > 20.5 && scene < 24 && hint.value.z > seen) {
      seen = hint.value.z;
      abroad = 0;
    }
    if (abroad >= 0) abroad += dt;
    const beyond = abroad >= 0 && scene < 30.5 ? abroad : 0;
    const call = scene > 7.4 && scene < 20 ? 1 : scene > 34.5 ? -1 : 0;
    herd.step(dt, air, w.movement.pose, call, beyond);
    for (let i = 0; i < riders; i++) {
      mark.copy(herd.at[i]);
      mark.y -= glass.y;
      const within = mark.length() < glass.radius ? 1 : 0;
      if (within !== inside[i]) {
        mark.normalize();
        home.rings[i].set(mark.x, mark.y, mark.z, t);
        inside[i] = within;
      }
    }
    note += dt * (0.115 + 0.041 * w.movement.pose[9] + 0.039 * air.level);
  });
  const fog = w.uniforms.fogRange.value,
    clear = fog.clone();
  w.updates.push((t) => {
    const d = w.movement.pose,
      gait = herd.gait;
    turntable.rotation.y = herd.wheel;
    // At first a square in a village. Then the lens draws back through the
    // glass, and it was a toy on a window sill all the time.
    const wide = smooth(10.2, 18.2, scene) * (1 - smooth(34, 41.5, scene));
    const age = note % 1;
    const vis = smooth(0, 0.24, age) * (1 - smooth(0.678, 1, age)) * (1 - wide);
    notes.visible = vis > 0.001;
    notes.material.uniforms.visibility.value = vis;
    const side = Math.floor(note) % 2 ? 1 : -1;
    notes.position.set((3.32 + 0.34 * sin(age * TAU)) * side, 1.36 + 2.75 * age, 1.02);
    notes.rotation.z = 0.217 * sin(gait * 0.711) + side * 0.337 * w.stroke.at(2, 0.27);
    const balance = write(t);
    const view = travel(w, t);
    const near = 1 - wide;
    const yaw =
      0.6 *
      (d[4] * 0.2 + 0.117 * sin(t * 0.118) + 0.045 * w.take.shot[7] + 0.36 * view.side) *
      (1 - 0.5 * wide);
    const tall = Math.max(1, 1.25 / w.camera.aspect);
    const distance = mix(
      11.6 + 0.8 * d[6] + 0.324 * balance - 2.4 * view.close * near,
      36.5 * tall + 1.2 * sin(0.2 * t),
      wide
    );
    const height = mix(
      Math.max(1.6, 3.2 + 1.1 * d[5] + 0.297 * sin(0.3 * t) + 1.3 * view.rise),
      8.6 + 1.2 * d[5],
      wide
    );
    const focus = mix(2.75 + 0.124 * d[7] - 0.712 * view.close, 3.9, wide);
    herd.show(w.stroke, d, w.movement.lift, distance);
    frame(
      w,
      [sin(yaw) * distance, height, cos(yaw) * distance],
      [0, focus, 0],
      36.7 + 0.93 * d[7],
      0.198 * balance,
      1.033
    );
    const back = distance - 11.3;
    fog.set(clear.x + back, clear.y + 1.9 * back);
    home.present.value = smooth(10.6, 20, distance);
    // The works run down slowly and the key turns with them.
    home.bow.rotation.x = -0.5 * herd.wheel;
    finial.rotation.y = yaw + 0.166 * sin(gait * 0.458);
    notes.rotation.y = yaw;
    w.focus = distance - mix(1.17 + 0.897 * view.close, 5, wide);
    w.aperture = mix(2.54, 5, wide);
  });
  return w;
}
