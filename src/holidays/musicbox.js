import * as T from 'three';
import {
  Parts,
  PI,
  RIGHT,
  gold,
  brass,
  metal,
  wood,
  velvet,
  lit,
  ruby,
  snow,
  star,
  parcel,
  surface,
} from '../craft.js';
import { random, smooth, TAU } from '../random.js';
import { contacts } from '../shadows.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { chalet } from '../village.js';
import { fir } from '../greens.js';
import { snowfall, peaks } from '../weather.js';
import { atmosphere, flutter, particleInputs, constellation } from './atmosphere.js';
import { stage, frame, titles, travel } from './stage.js';
import { wonder } from '../illumination.js';

const { sin, cos } = Math;
const lacquer = wood(0xb01528),
  holly = wood(0x126055),
  cream = 0xffe4ae,
  ebony = 0x291522;
const warm = 0xffbb52;

// A carved fawn faces along the tangent to the turntable. Hoof to knee
// and knee to haunch are separate tapered pieces. The gait is set by the
// same vector that chooses its saddle and the cam under its brass pole.
function fawn(b, c, red) {
  const fur = wood(c[6] > 0.23 ? 0xffdb9a : c[6] < -0.24 ? 0xa94821 : 0xd7843e);
  const cloth = velvet(c[4] > 0 ? 0xb5162a : 0x0f665e);
  const ivory = 0xffebcb;
  b.ball(fur, 0, 0, 0, 0.46, 0.216, 0.177, null, 18);
  b.ball(fur, -0.28, -0.015, 0, 0.204, 0.205, 0.168);
  b.ball(ivory, 0.034, -0.075, 0.0, 0.342, 0.161, 0.143);
  b.ball(fur, -0.462, 0.11, 0, 0.107, 0.076, 0.062, [0, 0, -0.63]);
  b.ball(cream, -0.505, 0.147, 0.008, 0.076, 0.061, 0.053, [0, 0, -0.61]);
  for (const side of [-1, 1]) {
    const z = side * 0.097;
    const stride = c[3] * 0.16 + 0.16 * side;
    for (const front of [-1, 1]) {
      const x = front * 0.277;
      const knee = [x + front * (0.12 + stride), -0.321 + stride * 0.316, z];
      const hoof = [x + front * (0.102 + stride) - 0.081, -0.57 + 0.11 * front * side + 0.22 * stride, z];
      b.rod(fur, [x, -0.012, z], knee, 0.074, 9, 0.65);
      b.ball(fur, ...knee, 0.053);
      b.rod(fur, knee, hoof, 0.042, 8, 0.76);
      b.ball(ebony, hoof[0] + 0.021, hoof[1], z, 0.068, 0.046, 0.052);
      b.cyl(gold, hoof[0], hoof[1] + 0.063, z, 0.042, 0.03);
    }
    b.ball(cloth, -0.06, 0.106, 0.152 * side, 0.226, 0.142, 0.049);
    b.ball(gold, -0.06, 0.034, 0.196 * side, 0.041, 0.036, 0.012);
    b.ball(cloth, -0.06, 0.207, 0.064 * side, 0.167, 0.041, 0.104);
    for (let k = 0; k < 3; k++) b.ball(cream, -0.31 + 0.06 * k, 0.1 - 0.032 * (k % 2), 0.149 * side, 0.019);
  }
  b.ball(fur, 0.361, 0.19, 0, 0.151, 0.342, 0.136, [0, 0, -0.419]);
  b.ball(cream, 0.43, 0.16, 0, 0.109, 0.24, 0.104, [0, 0, -0.46]);
  b.ring(cloth, 0.394, 0.271, 0, 0.141, 0.042, [RIGHT, 0, -0.48], 20);
  b.ball(gold, 0.534, 0.226, 0, 0.044);
  b.at(0.48, 0.486, 0, [0, c[5] * 0.31, 0.1 * c[0]], () => {
    b.ball(fur, 0, 0, 0, 0.206, 0.156, 0.151, [0, 0, -0.25], 16);
    b.ball(cream, 0.153, -0.061, 0, 0.141, 0.091, 0.108);
    b.ball(red ? lit(0xff230c, 2) : ebony, 0.267, -0.02, 0, 0.06, 0.05, 0.056);
    if (red) b.glow(0.277, -0.02, 0, 0.28, 0xff3010, 0.36, 0.4);
    for (const side of [-1, 1]) {
      const z = side * 0.116;
      b.ball(fur, -0.145, 0.101, z, 0.116, 0.06, 0.051, [0, 0.43 * side, -0.472]);
      b.ball(cream, -0.158, 0.12, z * 1.12, 0.075, 0.032, 0.038, [0, 0.43 * side, -0.472]);
      b.ball(0x170c0e, 0.05, 0.023, z * 1.19, 0.041, 0.05, 0.027);
      b.ball(lit(cream, 1.26), 0.067, 0.046, z * 1.38, 0.012);
      const base = [-0.075, 0.114, z * 0.72],
        fork = [-0.132, 0.266, z * 1.16];
      b.rod(brass, base, fork, 0.035, 8, 0.67);
      b.rod(gold, fork, [-0.21, 0.39, z * 1.59], 0.026, 8, 0.37);
      b.rod(gold, fork, [-0.024, 0.391, z * 1.44], 0.023, 8, 0.41);
      b.rod(gold, [-0.16, 0.315, z * 1.32], [-0.271, 0.308, z * 1.29], 0.019, 8, 0.36);
    }
  });
}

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

function garden(w, b, rng) {
  const shadows = [[0, 0.012, 0, 3.75, 3.46, 0.89]];
  b.box(snow, 0, -0.231, 0, 85, 0.46, 68);
  for (let side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const c = w.models.nets.gilt.sample(rng, 0.197);
      const x = side * (2.55 + 5.07 * i + 0.64 * c[6]),
        z = -14.51 + 3.29 * c[0];
      chalet(b, x, 0, z, 1.08 + 0.301 * c[3] - 0.087 * (i % 2), 0.43 * c[5] - 0.23 * side, {
        fancy: i === 0 || i === 3,
      });
      b.ball(snow, x, -0.37, z + 1, 3.8, 0.58, 1.9);
    }
    for (let j = 0; j < 18; j++) {
      const c = w.models.nets.carousel.sample(rng, 0.25);
      const x = side * (j < 3 ? 5.824 + 0.87 * j : 0.41 + 1.71 * j);
      const z = j < 3 ? -2.241 - 2.07 * j : -17.92 + 2.49 * c[1];
      const h = 4.482 + 0.218 * j + 1.89 * c[3];
      fir(b, x, -0.123, z, h, { detail: j === 0 ? 1 : 0, festive: j === 0 });
      b.ball(snow, x, -0.32, z, 2, 0.54, 1.36);
    }
    for (let j = 0; j < 9; j++) {
      const c = w.models.nets.streamer.sample(rng, 0.21);
      const x = side * (3.55 + 1.08 * (j % 5) + 0.064 * c[2]),
        z = 1.915 + 0.19 * c[1] - 1.32 * Math.floor(j / 5);
      const l = 0.741 + 0.178 * c[5];
      const h = l * (0.82 + 0.59 * c[0] + (j > 4 ? 0.51 : 0));
      const tint = [0x085f57, 0xcc1b32, 0x145477, 0xf6e0ac][j % 4];
      parcel(b, x, 0, z, l, h, l * 0.84, tint, j % 3 ? gold : ruby, 0.67 * c[6]);
      shadows.push([x, 0.006, z, l * 1.125, l * 0.801, 0.72]);
    }
  }
  b.bake();
  contacts(w, shadows);
  peaks(w, { z: -30, h: 10, seed: w.seed });
  snowfall(w, { volume: [29, 16, 24], count: 2816, size: 0.83, follow: false, offset: [0, 4, -3] });
  flutter(w, 'streamer', {
    count: 384,
    kind: 'foil',
    center: [0, 3.6, 0.2],
    extent: [12, 8, 7, 1.7],
    rate: 0.746,
    size: 0.057,
    light: 1.7,
    palette: [0xffb951, 0xf12e35, 0x5de2b4],
  });
}

// Every music box has its dancer. Gilt from the rounding board climbs to the
// edge of the roof and pirouettes there.
function dancer(w, spot) {
  return wonder(
    w,
    ['ballerina'],
    /* glsl */ `
    float lag=.42*fract(id*.7548);
    float here=ramp(lag,lag+.58,omen.x);
    vec2 q=dream(0,latent(0,id,.4*clock));
    float spin=4.2*clock;
    // The skirt is a disc of tulle, the rest of her turns as one.
    float skirt=ramp(.1,.05,abs(q.y+.02))*ramp(.1,.18,abs(q.x));
    float a=id*2.39996+spin;
    float r=abs(q.x);
    vec3 whirl=vec3(r*cos(a),q.y+.07*r*sin(2.*a-3.*spin),r*sin(a));
    // Seen from the side she would be a line, so she never turns quite edge on.
    float wide=cos(spin);
    vec3 pose=vec3(q.x*sign(wide)*sqrt(.84*wide*wide+.16),q.y,q.x*sin(spin));
    vec3 at=stand+1.02*(mix(pose,whirl,skirt)+vec3(0.,.92+.05*abs(sin(.5*spin)),0.));
    float b=id*2.39996;
    vec3 board=vec3(2.98*sin(b),3.25,2.98*cos(b));
    vec3 burst=at+vec3(.9*sin(id*1.9),.5*fract(id*.31)-.7*fract(id*.77),.9*cos(id*1.3));
    p=mix(omen.y>6.?burst:board,at,here);
    p.y+=omen.y>6.?0.:.7*sin(3.1416*here);
    float hot=fract(id*.61803);
    size=.017*(.7+.9*hot*hot);
    tint=mix(vec3(1.,.42,.08),vec3(1.,.72,.3),hot)*(1.+1.6*step(.9,hot));
    alpha=.62*here*(.75+.25*sin(id+6.*clock));
  `,
    {
      count: 4200,
      code: 'uniform vec3 stand;',
      extra: { stand: uniform(spot) },
      rest: 36,
      first: 11,
      rise: 2,
      hold: 8,
      fall: 2,
    }
  );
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
    sun: [0.586, 0.266, -1],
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
  const herd = [];
  const carving = new Parts(w, seed ^ 134);
  const num = 8;
  for (let i = 0; i < num; i++) {
    const phi = (TAU * i) / num;
    const c = models.nets.carousel.sample(rng, 0.17);
    const mount = new T.Group();
    mount.position.set(2.14 * sin(phi), 0, 2.14 * cos(phi));
    mount.rotation.y = phi;
    turntable.add(mount);
    fawn(carving, c, i === 0);
    const toy = carving.bake(mount);
    toy.scale.setScalar(1.06 + 0.073 * c[4]);
    herd.push({ toy, c, phi });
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
  contacts(
    w,
    herd.map(({ phi }) => [2.14 * sin(phi), 0.605, 2.14 * cos(phi), 0.826, 0.373, 0.676, phi]),
    turntable
  );
  const notes = constellation(w, 'gilt', { scale: 0.363, radius: 0.0138 });
  w.point(0, -1.23, 2.62, 1.16, 0xffab55, 3, 4.1);
  w.point(1, 1.46, 2.384, 1.112, 0xffb86a, 2.36, 4.4);
  w.point(2, 0, 2.741, -2.441, 0xffc66b, 1.81, 5);
  w.point(3, 0.1, 3.47, 3.898, 0xff9957, 1.422, 5.4);
  w.exposure = 0.936;
  w.bloom = 0.126;
  const write = titles(w, [
    ['A little', 'Christmas Magic'],
    ['Joy to', 'the World'],
    ['All is', 'Bright'],
    ['Peace on', 'Earth'],
    ['A merry', 'Melody'],
    ['A song for', 'Christmas'],
  ]);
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
  const spot = new T.Vector3();
  const omen = dancer(w, spot);
  let wheel = TAU * rng(),
    gait = 0,
    note = 0;
  w.simulations.push((dt, air) => {
    const d = w.movement.pose;
    wheel += dt * (0.263 + 0.091 * d[8] + 0.18 * air.level + 0.205 * air.accent.body);
    gait += dt * (1.964 + 0.613 * d[11] + 1.05 * air.level + 0.573 * air.pulse);
    note += dt * (0.115 + 0.041 * d[9] + 0.039 * air.level);
  });
  w.updates.push((t) => {
    const d = w.movement.pose;
    turntable.rotation.y = wheel;
    const tilt = d[9];
    for (const { toy, c, phi } of herd) {
      const u = gait + 2 * phi + 0.49 * c[3];
      const lift = 0.186 + 0.058 * c[0] + 0.048 * tilt;
      // Ratchet a gallop around the carousel without changing the
      // spindle speed. Each rider lands before the following stroke.
      toy.position.y =
        1.59 +
        0.167 * w.stroke.part(0, 0.5 + 0.43 * cos(phi), phi / TAU) +
        lift * sin(u) +
        0.097 * w.movement.lift +
        0.065 * c[1];
      toy.rotation.z =
        0.139 * w.stroke.part(1, 0.5 + 0.43 * sin(phi), phi / TAU) +
        0.097 * cos(u) +
        0.069 * c[2] +
        0.069 * w.movement.lift;
      toy.rotation.y = 0.098 * c[4] + 0.104 * sin(gait * 0.485 + c[6]);
    }
    const age = note % 1;
    const vis = smooth(0, 0.24, age) * (1 - smooth(0.678, 1, age));
    notes.visible = vis > 0.001;
    notes.material.uniforms.visibility.value = vis;
    const side = Math.floor(note) % 2 ? 1 : -1;
    notes.position.set((3.32 + 0.34 * sin(age * TAU)) * side, 1.36 + 2.75 * age, 1.02);
    notes.rotation.z = 0.217 * sin(gait * 0.711) + side * 0.337 * w.stroke.at(2, 0.27);
    const balance = write(t);
    const view = travel(w, t);
    const yaw = d[4] * 0.321 + 0.117 * sin(t * 0.118) + 0.045 * w.take.shot[7] + 0.628 * view.side;
    const distance = 11.265 + 1.123 * d[6] + 0.324 * balance - 2.842 * view.close;
    const height = Math.max(1.42, 3.36 + 1.41 * d[5] + 0.297 * sin(0.3 * t) + 1.647 * view.rise);
    const focus = 2.548 + 0.124 * d[7] - 0.712 * view.close;
    frame(
      w,
      [sin(yaw) * distance, height, cos(yaw) * distance],
      [0, focus, 0],
      36.7 + 0.93 * d[7],
      0.198 * balance,
      1.033
    );
    // She keeps to the side of the roof that has the night behind it.
    const edge = yaw + (omen.value.z % 2 ? -1 : 1) * (0.98 + 0.12 * sin(0.4 * t));
    spot.set(2.8 * sin(edge), 3.5, 2.8 * cos(edge));
    finial.rotation.y = yaw + 0.166 * sin(gait * 0.458);
    notes.rotation.y = yaw;
    w.focus = distance - 1.17 - 0.897 * view.close;
    w.aperture = 2.54;
  });
  return w;
}
