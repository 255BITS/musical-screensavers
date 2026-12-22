import { bloom } from './lighting.js';
import { contacts } from './shadows.js';
import { world, uniform } from './world.js';
import { wonder } from './illumination.js';
import {
  Parts,
  wood,
  snow,
  metal,
  velvet,
  brass,
  gold,
  white,
  PI,
  RIGHT,
  CANDLE,
  knit,
  star,
  parcel,
  vec,
} from './craft.js';
import { fir, forest, garland } from './greens.js';
import { chalet } from './village.js';
import { sky, peaks, snowfall } from './weather.js';
import { clamp, mix, smooth, TAU } from './random.js';
import { mantel, candle } from './mantel.js';
import { dozing } from './cat.js';
import { nightcap } from './holidays/nightcap.js';
import { plume } from './plume.js';
import { linePerch } from './radio/stage.js';

const dark = wood(0x42202a),
  beam = wood(0x643220);
const { sin, cos } = Math;
const sides = [-1, 1];
const mark = -0.992;

function room(w, b) {
  const rng = b.random;
  // Narrow old floorboards with irregular joints and a woven red rug.
  b.box(0x1d1020, 0, -0.13, 1.43, 28, 0.153, 7.2);
  for (let j = -4; j < 13; j++) {
    for (let k = -2; k < 2; k++) {
      const tint = [0x92523a, 0x925234, 0x81402a, 0x6c321f, 0x945835][Math.floor(rng() * 5)];
      b.box(wood(tint), k * 5.3 + (j % 2) * 2.65, -0.046, j * 0.483, 5.292, 0.084, 0.473);
    }
  }
  b.box(knit(0x6b1520), 0, 0.012, 2.24, 8.61, 0.026, 2.98);
  for (const s of sides) {
    b.box(knit(0xc19045), 0, 0.029, 2.24 + 1.409 * s, 8.58, 0.01, 0.043);
    b.box(knit(0x203534), 0, 0.03, 2.24 + 1.21 * s, 8.58, 0.011, 0.236);
    for (let j = 0; j < 45; j++) {
      b.box(knit(0xe0b968), (j - 22) * 0.191, 0.038, 2.24 + 1.21 * s, 0.107, 0.008, 0.104, [0, 0.786, 0]);
      b.box(knit(0x992926), (j - 22) * 0.191, 0.044, 2.24 + 1.21 * s, 0.053, 0.007, 0.053, [0, 0.786, 0]);
    }
  }
  for (let j = 0; j < 29; j++) {
    const x = (j - 14) * 0.29;
    b.box(knit(0x9a3825), x, 0.026, 2.24, 0.42, 0.008, 0.42, [0, 0.793, 0]);
    b.box(knit(0x641223), x, 0.031, 2.24, 0.34, 0.008, 0.34, [0, 0.793, 0]);
  }
  // The windows are physical openings into another snowy layer of the scene.
  const panel = (x, width) => {
    b.box(0x7c282a, x, 3.62, -1.881, width, 5.931, 0.214);
    for (let i = 0; i < width / 0.222; i++) {
      const u = x - width * 0.5 + (i + 0.47) * 0.222;
      b.box(0x974231, u, 3.41, -1.765, 0.067, 4.55, 0.016);
      for (let j = 0; j < 11; j++)
        b.box(0xab6849, u, 1.36 + j * 0.421 - 0.19 * (i % 2), -1.751, 0.079, 0.081, 0.024, [0, 0, 0.789]);
    }
  };
  panel(0, 6.702);
  panel(7.609, 3.11);
  panel(-7.609, 3.11);
  b.box(beam, 0, 0.413, -1.859, 18, 1.386, 0.205);
  b.box(beam, 0, 5.611, -1.859, 18, 1.441, 0.208);
  for (const y of [0.14, 0.817, 1.081, 4.95, 5.277]) b.box(beam, 0, y, -1.621, 18, 0.161, 0.286);
  for (let j = -23; j <= 23; j++) b.box(beam, j * 0.363, 0.496, -1.731, 0.075, 0.844, 0.101);
  for (const s of sides) {
    b.at(4.69 * s, 2.968, -1.719, null, () => {
      for (const j of sides) {
        b.box(beam, j * 1.342, 0, 0, 0.222, 4.061, 0.431);
        b.box(beam, 0, j * 1.889, 0, 2.94, 0.243, 0.437);
        b.box(gold, j * 1.21, 0, 0.133, 0.019, 3.675, 0.177);
        b.box(beam, 0, j * 0.634, -0.012, 2.719, 0.077, 0.236);
      }
      b.box(beam, 0, 0, -0.023, 0.097, 3.701, 0.181);
      b.soft(wood(0x823d21), 0, -1.749, 0.129, 3.29, 0.141, 0.567);
      garland(b, (u) => [2.827 * (u - 0.5), 1.802 - 0.261 * sin(u * PI), 0.305], 29, 0.081);
      for (let k = 0; k < 3; k++) {
        const x = (k - 1) * 0.711;
        const length = 0.403 + 0.378 * rng();
        b.rod(gold, [x, 1.79, 0.149], [x, 1.79 - length, 0.149], 0.009);
        star(b, x, 1.79 - length, 0.149, k === 1 ? 0.174 : 0.116);
      }
      for (let i = 0; i < 3; i++)
        candle(b, (i * 0.279 - 0.937) * s, -1.681, 0.175, 0.095, i === 1 ? 0.443 : 0.212 + i * 0.061);
    });
    for (const dx of [3.594, 3.772, 3.934, 5.514, 5.741, 5.941]) {
      b.cyl(
        velvet(dx === 3.772 || dx === 5.741 ? 0x992238 : 0x741528),
        s * dx,
        3.26,
        -1.442,
        0.164,
        3.981,
        [0, 0, s * (dx < 5 ? -0.096 : 0.087)],
        12,
        0.682
      );
    }
  }
  for (const x of [1.32, 3.122, -3.149]) b.box(dark, x, 2.872, -1.569, 0.208, 5.941, 0.259);
  b.box(wood(0x562319), 0, 5.532, -1.233, 17, 0.543, 0.61);
}

function presents(w, b) {
  fir(b, 2.772, 0.074, -0.066, 4.628, { hero: true, festive: true, iced: false, broad: 0.306 });
  b.cyl(velvet(0x981e27), 2.747, 0.133, 0.016, 1.42, 0.246, null, 36, 0.65);
  for (const [x, z, h, t, r, a, y = 0] of [
    [1.987, 0.713, 0.601, 0x156b60, gold, 0.171],
    [2.68, 1.008, 0.444, 0xb71832, gold, -0.298],
    [1.593, 1.117, 0.369, 0xc81b28, white, -0.392],
    [3.765, 0.813, 0.729, 0x91465a, gold, 0.378],
    [4.54, 0.112, 0.461, gold, 0xb51922, -0.283],
    [2.661, 1.7, 0.217, 0xffbb38, 0xc01a2a, -0.142],
    [2.734, 1.062, 0.24, 0xe4c487, 0x136e52, 0.121, 0.463],
    [1.613, 1.813, 0.252, 0x138b8c, white, 0.148],
    [3.594, 1.815, 0.356, 0x215544, gold, -0.61],
  ])
    parcel(b, x, 0.037 + y, z, 0.314 + h * 0.81, h, 0.201 + h * 0.824, t, r, a);
  w.point(1, 2.302, 2.225, 1.259, 0xffba69, 1.321, 4.711);
  w.point(6, 2.894, 3.879, -0.074, CANDLE, 0.937, 3.166);
  w.point(7, 2.666, 0.85, 1.988, 0xffad48, 0.994, 3.489);
  w.point(8, -0.888, 1.633, 4.019, 0xffdcac, 1.314, 4.35);
}
function cocoa(w, b) {
  const x = -3.367,
    z = 1.973;
  b.at(x, 0, z, null, () => {
    b.cyl(wood(0x753723), 0, 0.229, 0, 0.138, 0.457);
    b.cyl(wood(0x6f301a), 0, 0.522, 0, 1.114, 0.186, null, 36);
    b.cyl(wood(0x9f5130), 0, 0.641, 0, 1.171, 0.099, null, 36);
    b.cyl(brass, 0, 0.578, 0, 1.135, 0.034, null, 36);
    candle(b, -0.336, 0.698, -0.361, 0.174, 0.559, 0xffdec1);
    candle(b, -0.758, 0.698, -0.221, 0.127, 0.397, 0xeeb877);
    const mug = metal(0xa30e19, 0.216);
    b.at(0.268, 0.682, -0.131, [0, -0.1, 0], () => {
      b.lathe(
        mug,
        0,
        0,
        0,
        [
          [0.001, 0],
          [0.182, 0],
          [0.232, 0.033],
          [0.247, 0.14],
          [0.243, 0.478],
          [0.234, 0.498],
          [0.212, 0.498],
          [0.207, 0.395],
        ],
        32
      );
      b.ring(mug, 0.242, 0.268, 0, 0.151, 0.045);
      b.ring(0xffddaa, 0, 0.486, 0, 0.23, 0.017, [RIGHT, 0, 0]);
      b.cyl(0x521f16, 0, 0.452, 0, 0.216, 0.027, null, 32);
      for (let j = 0; j < 5; j++) {
        const a = (j * TAU) / 5;
        b.soft(
          white,
          0.123 * sin(a),
          0.482 + 0.007 * j,
          0.135 * cos(a),
          0.101,
          0.068,
          0.089,
          [0, a, 0.244],
          0.358
        );
      }
      for (let j = 0; j < 6; j++) {
        b.rod(
          white,
          [0, 0.261, 0.246],
          [0.107 * sin((j * PI) / 3), 0.261 + 0.109 * cos((j * PI) / 3), 0.243],
          0.009
        );
      }
    });
    b.cyl(white, 0.039, 0.719, 0.476, 0.412, 0.044, null, 24);
    b.ring(gold, 0.039, 0.745, 0.476, 0.376, 0.012, [RIGHT, 0, 0], 24);
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * 0.181,
        y = 0.764 + k * 0.031;
      const z = 0.436 + (k % 2) * 0.144;
      b.cyl(0xcf7830, x, y, z, 0.166, 0.053, null, 16);
      for (let j = 0; j < 6; j++)
        b.pebble(
          0x461d19,
          x + b.random() * 0.16 - 0.08,
          y + 0.026,
          z + b.random() * 0.17 - 0.084,
          0.024,
          0.012,
          0.017
        );
    }
  });
  plume(w, w.scene, x + 0.268, 1.177, z - 0.131, {
    size: 0.467,
    wind: 0.342,
    count: 49,
    period: 3.29,
    heat: 0,
    tint: 0xdabad5,
  });
  w.point(9, x - 0.328, 1.291, z - 0.36, CANDLE, 1.437, 2.389);
}

// While the cat sleeps, embers rise from the fire and show what it dreams of:
// a fish, which turns into a mouse, which gets away.
function dream(w, mark, asleep) {
  wonder(
    w,
    ['dreamfish', 'dreammouse'],
    /* glsl */ `
    float lag=.4*fract(id*.7548);
    float here=ramp(lag,lag+.6,omen.x);
    float turnover=ramp(4.6,6.8,omen.y);
    vec2 q=dreamWalk(0,1,id,.5*clock,turnover);
    // The fish beats its tail. The mouse trembles, then runs.
    q.y+=(1.-turnover)*.09*sin(3.4*q.x-5.*clock)*(.9-q.x);
    q.y+=turnover*.03*abs(sin(9.*clock));
    float run=ramp(9.6,12.6,omen.y);
    float s=.6;
    vec3 at=vec3(.78+q.x*s+1.5*run*run,1.78+q.y*s+.035*sin(1.1*clock),1.75);
    // Three small bubbles lead from the sleeping head up to it.
    float k=mod(id,26.);
    if(k<3.){
      float a=id*2.4;
      vec2 c=k<1.?vec2(-.16,.96):k<2.?vec2(-.05,1.13):vec2(.12,1.35);
      at=vec3(c+(.032+.024*k)*vec2(cos(a),sin(a)),1.95);
      here*=ramp(.1+.2*k,.4+.2*k,omen.y*.5);
    }
    vec3 fire=vec3(hearthAt+.7*sin(id*1.7),.62+.5*fract(id*.31),.25);
    vec3 rise=mix(fire,at,here);
    rise.xy+=vec2(.22*sin(id+3.*here),.5)*sin(3.1416*here);
    vec3 off=at+vec3(.3*sin(id),.35+.5*fract(id*.41),0.);
    p=omen.y>6.?mix(off,at,here):rise;
    float hot=fract(id*.61803);
    size=.0145*(.65+.9*hot*hot);
    tint=mix(vec3(1.,.42,.08),vec3(1.,.76,.32),hot)*(1.1+1.5*step(.9,hot));
    alpha=.7*here*(1.-run*.7)*slumber*(.72+.28*sin(id+5.*clock));
  `,
    {
      count: 4400,
      code: 'uniform float slumber,hearthAt;',
      extra: { slumber: asleep, hearthAt: uniform(mark) },
      ready: () => asleep.value > 0.9,
      rest: 40,
      first: 10,
      rise: 2.2,
      hold: 8,
      fall: 2.4,
    }
  );
}

// A song title stands on the front edge of the mantelpiece. When the camera
// leans in to the cat, the mantel leaves the picture. The words then slide down
// the chimney breast and draw together, just enough to stay in it.
function shelf(w, mark) {
  const edge = linePerch([mark - 2.3, 2.805, 0.5], [mark + 2.3, 2.805, 0.5], [0, 0.9, 0]);
  const left = vec(),
    right = vec(),
    top = vec();
  return (k) => {
    left.copy(edge(0)[0]).project(w.camera);
    top.copy(edge(0)[1]).project(w.camera);
    right.copy(edge(1)[0]).project(w.camera);
    const half = (right.x - left.x) / 2,
      x = (right.x + left.x) / 2,
      y = (right.y + left.y) / 2;
    const fit = Math.min(1, 0.68 / Math.max(0.01, half));
    const room = 0.94 - half * fit;
    // Near the cat a short name stays small enough to leave its face free.
    const tall = fit * (top.y - left.y);
    const squash = mix(1, Math.min(1, 0.28 / tall), smooth(0.3, 0.8, y));
    // Two rows and their flames reach this far above the edge.
    const roof = 0.97 - 1.7 * tall * squash - 0.5 * fit * Math.abs(left.y - right.y);
    const place = [x, y, clamp(x, -room, room), Math.min(y, roof)];
    const ends = edge(k);
    for (const v of ends) {
      v.project(w.camera);
      v.x = place[2] + fit * (v.x - place[0]);
      v.y = place[3] + fit * (v.y - place[1]);
    }
    const [foot, head] = ends;
    head.x = foot.x + squash * (head.x - foot.x);
    head.y = foot.y + squash * (head.y - foot.y);
    for (const v of ends) v.unproject(w.camera);
    return ends;
  };
}

export function hearth(models, seed, _showTitle, edition) {
  const w = world(models, {
    seed,
    fields: { village: 2, frost: 48, veil: 8, flame: 16, kindle: 4, draft: 4 },
    sky: 0x765967,
    fill: 0x532d32,
    light: 0x836f99,
    dir: [-0.82, 0.094, -0.592],
    fog: 0x132148,
    fade: [12, 29],
    room: 1,
  });
  const b = new Parts(w, seed ^ 238);
  sky(w, {
    midnight: 0x071441,
    twilight: 0x1c3c72,
    dawn: 0x4175a0,
    aurora: 0.491,
    moon: [-0.416, 0.133, -1],
    radius: 0.032,
  });
  peaks(w, { z: -36, h: 9.21, seed: seed ^ 567 });
  b.ball(snow, 0, -1.79, -13.924, 29, 2.392, 12.47, null, 32);
  forest(b, -33, 33, -19.8, -0.05, 61, 2.79, 8.95, 3);
  forest(b, -22, 22, -11, 0, 19, 2.57, 5.69, 2);
  for (const s of sides) {
    fir(b, 7.31 * s, 0.098, -5.928, 5.46, { detail: 1, festive: s === 1 });
    chalet(b, 9.44 * s, 0.09, -10.982, 1.128, -0.19 * s, { fancy: false });
  }
  snowfall(w, {
    follow: false,
    count: 5931,
    volume: [29, 12, 18],
    offset: [0, 3.537, -10.661],
    speed: 0.731,
    size: 1.25,
  });
  room(w, b);
  mantel(w, b, mark);
  presents(w, b);
  cocoa(w, b);
  const face = dozing(w, 0.081, 1.916, 0.137);
  if (edition?.name === 'musicbox') nightcap(w, face);
  b.bake();
  contacts(w, [
    [0.086, 0.054, 2.025, 1.66, 1.051, 0.89, 0.148],
    [0.263, 0.05, 2.526, 1.331, 1.243, 0.576, 0.17],
    [-3.463, 0.054, 2.099, 1.477, 1.451, 0.85],
    [2.836, 0.053, 1.226, 2.538, 1.617, 0.952],
    [1.728, 0.05, 1.851, 0.759, 0.712, 0.743],
    [3.672, 0.05, 1.901, 0.878, 0.681, 0.726],
    [-3.064, 0.697, 1.849, 0.457, 0.412, 0.826],
    [-3.845, 0.696, 1.694, 0.58, 0.412, 0.758],
    [-3.301, 0.694, 2.47, 0.628, 0.579, 0.671],
    [mark, 0.339, 0.343, 1.971, 0.928, 0.735],
    [mark + 1.594, 2.81, 0.129, 0.981, 0.532, 0.727],
    [mark - 1.594, 2.81, 0.129, 0.981, 0.532, 0.727],
  ]);
  w.exposure = 0.844;
  w.focus = 8.11;
  w.aperture = 1.861;
  w.perch = shelf(w, mark);
  const asleep = uniform(1);
  dream(w, mark, asleep);
  const phase = Math.PI * w.director[0] + w.director[1];
  w.updates.push((t) => {
    const view = w.take.shot;
    asleep.value = 1 - smooth(0.05, 0.45, Math.max(w.catState.focus, w.catState.eyes));
    const p = phase + t * 0.122,
      z = 8.97 + 0.546 * cos(p * 0.91);
    const cat = w.catState;
    const f = cat.focus;
    const close = 5.234 + 0.465 * view[6] + 0.156 * cos(p);
    w.look(
      [
        mix(0.72 * sin(p) + 1.07 * view[4], -0.553 + 0.926 * view[4] + 0.135 * sin(p), f),
        mix(2.273 + 0.263 * sin(p * 0.773) + 0.42 * view[5], 1.29 + 0.36 * view[5] + 0.101 * cat.up, f),
        mix(z, close, f),
      ],
      [
        mix(-0.222 + 0.291 * cos(p * 0.767) + 0.326 * view[8], -0.182 + 0.051 * cat.follow, f),
        mix(2.117 + 0.087 * sin(p), 0.836 + 0.114 * cat.up, f),
        mix(0.133, 2.077, f),
      ],
      mix(39.717, 32.94 + Math.max(0, 1.45 - w.camera.aspect) * 23, f)
    );
    w.focus = mix(z - 0.791, close - 2.157, f);
    w.aperture = mix(1.86, 1.44, f);
    w.bloom = bloom.hearth - 0.037 * f;
    w.exposure = 0.844 - 0.046 * f;
  });
  return w;
}
