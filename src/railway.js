import { bloom } from './lighting.js';
import * as T from 'three';
import { world, uniform } from './world.js';
import { wonder } from './illumination.js';
import { dedication } from './inscription.js';
import { Parts, stone, wood, snow, iron, CANDLE, PI, RIGHT, bow } from './craft.js';
import { random, mix, clamp, smooth } from './random.js';
import { sky, lake, peaks, snowfall } from './weather.js';
import { fir, forest, garland, lantern } from './greens.js';
import { train } from './engine.js';
import { trainMotion } from './track.js';
import { chalet, clockTower, hamlet } from './village.js';
const { cos, sin } = Math;
const track = 3.3,
  span = 5.01;
const blocks = [0x946457, 0xa66e4d, 0x875452, 0x875849, 0xb27657, 0x8f584d].map(stone);

function viaduct(b) {
  // A continuous deck with true arched openings, individual wedge stones,
  // ice on the coping and a lit evergreen swag hung between each pair.
  const r = 1.943,
    h = 0.485,
    half = span / 2;
  const cut = [
    [-half, -0.361],
    [-half, 2.881],
    [half, 2.881],
    [half, -0.361],
    [r, -0.361],
  ];
  for (let j = 0; j <= 28; j++) cut.push([cos((j * PI) / 28) * r, h + sin((j * PI) / 28) * r]);
  cut.push([-r, -0.361]);
  for (let arch = -6; arch <= 6; arch++)
    b.at(arch * span, 0, 0, null, () => {
      b.polygon(stone(0x664542), cut, 0, 1.687);
      for (let j = 0; j < 17; j++) {
        const a = ((j + 0.5) * PI) / 17,
          p = blocks[(arch * 13 + j + 170) % 6];
        b.at(0, h, 0, [0, 0, a - RIGHT], () => {
          const k = j === 8;
          b.polygon(
            k ? stone(0xc99365) : p,
            [
              [-0.173, r - 0.027],
              [0.173, r - 0.027],
              [0.204, r + 0.31],
              [-0.204, r + 0.31],
            ],
            0,
            k ? 1.931 : 1.807,
            0.008
          );
        });
      }
      b.box(stone(0x735657), -half, 0.223, 0, 1.321, 0.894, 1.836);
      b.box(stone(0x8b6b68), -half, 0.689, 0, 1.411, 0.183, 1.974);
      b.box(snow, -half, 0.811, 0.963, 1.328, 0.094, 0.192);
      b.box(stone(0x9a6a58), -half, 1.688, 0.956, 0.449, 2.117, 0.408);
      b.box(stone(0x936755), -half, 2.724, 1.014, 0.648, 0.278, 0.477);
      b.box(snow, -half, 2.884, 1.014, 0.69, 0.111, 0.462);
      for (let j = 0; j < 9; j++)
        b.box(blocks[j % 6], ((j - 4) * span) / 9, 2.78, 0.91, span / 9 - 0.021, 0.315, 0.218);
      b.box(0x463641, 0, 2.918, 0, span, 0.185, 2.064);
      b.box(snow, 0, 3.041, 0, span, 0.156, 2.027);
      for (let j = 0; j < 14; j++) {
        const x = ((j - 6.5) * span) / 14;
        b.box(wood(0x62362c), x, 3.151, 0, 0.169, 0.113, 1.476);
        if (b.random() < 0.78) {
          const drop = 0.11 + b.random() ** 2 * 0.38;
          b.cyl(snow, x, 2.993 - 0.47 * drop, 1.031, 0.012, drop, null, 5, 3.5);
        }
      }
      for (const s of [-1, 1]) b.box(iron, 0, 3.249, 0.455 * s, span, 0.102, 0.1);
      garland(b, (u) => [(u - 0.5) * span, 2.964 - 0.509 * sin(u * PI), 1.113], 39, 0.101);
      bow(b, -half, 2.843, 1.243, 0.325);
      if (Math.abs(arch) < 5) {
        for (let j = 0; j < 21; j++) {
          const u = (j + 0.5) / 21,
            a = u * PI;
          b.lamp(
            (u - 0.5) * span,
            2.96 - 0.509 * sin(a),
            1.26,
            0.027,
            j % 3 ? CANDLE : 0xffe593,
            3.42,
            9,
            18 + arch * 1.36 + u * 1.36
          );
        }
        lantern(b, -half, 3.091, -0.887, 0.575);
      }
    });
}
function hills(w, b) {
  forest(b, -49, 49, -23, 3.5, 122, 2.69, 8.55, 5);
  b.ball(snow, 0, 0.31, -20, 61, 4.63, 8.44, null, 48);
  hamlet(b, { z: -17.3, y: 4.34, n: 15, step: 3.9, scale: 0.9, seed: w.seed + 319 });
  forest(b, -30, 30, -13.36, 3.46, 29, 2.62, 5.232, 1.8);
  b.ball(snow, 0, -0.52, -9.701, 52, 4.081, 6.713, null, 48);
  for (let j = -6; j <= 6; j++) {
    if (j === -2 || j === 1) continue;
    const lot = w.models.nets.village.sample(b.random, 0.19);
    const x = j * 4.25 + 0.66 + 0.32 * lot[3];
    const s = 0.993 + 0.153 * lot[4];
    const z = -9.087 - 0.73 * lot[7];
    const y = 2.869 - 0.13 * (x / 12) ** 2;
    chalet(b, x, y, z, s, lot[5] * 0.345, { fancy: true, smoke: lot[6] > 0.23 });
    fir(b, x + 1.877, y, z + 1.32, 2.623 + b.random() * 1.93, { detail: 1, broad: 0.213 });
  }
  for (let j = -21; j <= 21; j++) {
    const x = j * 1.37 + 0.539;
    const z = -4.061 - b.random() * 1.167;
    fir(b, x, 1.216, z, 1.775 + b.random() * 1.691, { detail: 1, broad: 0.21 });
    if (j % 2 === 1) lantern(b, x, 1.876, z + 0.529, 0.491);
    b.ball(
      snow,
      x + 0.3 * (b.random() - 0.5),
      0.462,
      -4.893 + b.random() * 0.931,
      1.66 + b.random() * 0.76,
      1.503 + b.random() * 0.42,
      1.79
    );
    for (let k = 0; k < 3; k++) {
      const r = 0.44 + b.random() * 0.93;
      const ox = x + (b.random() - 0.5) * 1.353,
        oz = -2.634 + b.random() * 0.81;
      const yf = r * (0.46 + b.random() * 0.49);
      b.pebble(stone(0x3d3d53), ox, 0.235, oz, r, yf, r * 0.824, [0.11, 0.389 * k, 0.116]);
      b.ball(snow, ox, 0.243 + yf * 0.64, oz, r * 0.755, 0.153 + 0.134 * r, r * 0.604, null, 8);
    }
    if (j % 2 === 0) {
      b.box(wood(0x43222a), x, 0.435, -1.849, 0.14, 0.921, 0.19);
      b.lamp(x, 0.978, -1.849, 0.072, CANDLE, 4.5, 11, j * 0.212);
    }
  }
  const towerX = -7.7 + 0.734 * w.layout[3],
    towerScale = 0.913 + 0.072 * w.layout[1];
  const firX = 4.831 + 0.661 * w.layout[4],
    firHeight = 7.302 + 0.921 * w.layout[0];
  clockTower(w, b, towerX, 2.91, -9.101, towerScale, 0.24 + 0.099 * w.layout[5]);
  fir(b, firX, 2.87, -7.216, firHeight, { festive: true, iced: true, hero: true, broad: 0.25 });
  w.point(2, towerX + 0.207, 2.91 + 4.425 * towerScale, -6.65, 0xffb447, 1.58, 6);
  w.point(3, firX + 0.233, 2.87 + 0.345 * firHeight, -5.15, CANDLE, 2.148, 5);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const x = s * (12.29 + 1.74 * k);
      b.ball(snow, x, -0.938, 4.323, 3.481, 1.908, 3.207);
      fir(b, x, 0.628, 3.83 + 0.42 * b.random(), 3.465 + b.random() * 4.16, { detail: 1, broad: 0.275 });
    }
    b.ball(snow, s * 10.897, -0.53, 5.044, 2.679, 1.009, 1.596);
    lantern(b, s * 10.04, 0.38, 4.814, 0.773);
    w.point(s < 0 ? 4 : 5, s * 10.04, 2.102, 5.098, CANDLE, 3.035, 4);
  }
}

// Steam from the engine closes up into an iron horse. It gallops over the roofs
// beside the train it used to be, then the wind takes it apart.
function ironHorse(w, stack, course) {
  return wonder(
    w,
    ['ironhorse'],
    /* glsl */ `
    float lag=.4*fract(id*.7548);
    float here=ramp(lag,lag+.6,omen.x);
    float way=course.w,t=5.6*clock;
    vec2 q=dream(0,latent(0,id,.6*clock));
    // Each pair of legs swings from the hip, the second leg a little later.
    float front=step(0.,q.x);
    vec2 hip=mix(vec2(-.38,.06),vec2(.27,.06),front);
    float second=step(q.x,mix(-.5,.42,front));
    float swing=.62*sin(t+2.1*(1.-front)+.8*second);
    q=mix(q,hip+turn(swing)*(q-hip),ramp(.04,-.16,q.y));
    // Mane and tail stream, the whole body rocks.
    float loose=max(ramp(-.5,-.95,q.x),ramp(.5,.8,q.y)*ramp(.42,.1,q.x));
    q.y+=.07*loose*sin(7.*q.x+1.6*t);
    q=turn(.09*sin(t+.9))*q;
    float s=1.72;
    vec3 at=course.xyz+vec3(way*q.x*s,q.y*s+.16*sin(t),.25*sin(id*2.1));
    float rise=fract(id*.31);
    vec3 puff=stack+vec3(-way*(.3+3.2*rise)+.5*rise*sin(id*1.9),.4+1.7*rise+.6*rise*cos(id*2.3),.4*sin(id));
    vec3 torn=at+vec3(-way*(1.4+2.6*fract(id*.77)),.5+.9*fract(id*.53),.3*sin(id));
    p=mix(omen.y>5.?torn:puff,at,here);
    p+=.07*vec3(sin(id+clock),cos(id*1.7+1.3*clock),0.);
    size=mix(.3,.075+.05*fract(id*.618),here)*(1.+.35*loose);
    // The lit windows below warm its belly.
    tint=mix(vec3(.95,.62,.5),vec3(.66,.7,.96),ramp(-.55,.4,q.y));
    alpha=mix(.03,.24,here*here)*(1.-.3*loose)*ramp(0.,.12,omen.x);
  `,
    {
      count: 3600,
      solid: true,
      order: 7,
      code: 'uniform vec3 stack;uniform vec4 course;',
      extra: { stack: uniform(stack), course: uniform(course) },
      rest: 36,
      first: 14,
      rise: 2.2,
      hold: 6.5,
      fall: 2.6,
    }
  );
}

export function railway(models, seed, showTitle = true, edition) {
  const w = world(models, {
    seed,
    fields: { village: 2, frost: 40, swell: 16, veil: 8, draft: 4, express: 2, lace: 16 },
    sky: 0x6677b1,
    fill: 0x41254c,
    light: 0xd78c65,
    dir: [0.41, 0.31, 0.79],
    fog: 0x423861,
    fade: [13.51, 36.54],
  });
  w.uniforms.viaduct.value = 1;
  const heavens = sky(w, {
    moon: [-0.053, 0.252, -1],
    radius: 0.034,
    dawn: 0xfda17d,
    twilight: 0x4e558d,
    midnight: 0x090e35,
    aurora: 0.401,
  });
  peaks(w, { h: 14.7, y: -2.48, z: -37, seed: seed ^ 99 });
  const b = new Parts(w, seed ^ 88);
  // Keep the clock hands, smoke and local lights anchored to their lots.
  // Only the hill moves when the valley is resampled. Rails stay fixed.
  const first = w.scene.children.length;
  hills(w, b);
  const props = w.scene.children.slice(first);
  const hill = b.bake();
  hill.name = 'Village';
  hill.add(...props);
  const lamps = w.uniforms.localPos.value.slice(2, 6).map((lamp) => [lamp, lamp.clone()]);
  viaduct(b);
  b.bake();
  const engine = train(w);
  lake(w, { level: 0, z: 6, depth: 23, waves: 0.73, tint: 0x101b38 });
  snowfall(w, { count: 4760, speed: 0.724, size: 1.03 });
  const head = w.point(0, 0, track + 1.5, 0.319, 0xffc764, 4.21, 4.072);
  const cabin = w.point(1, 0, track + 1.454, 1.871, 0xffaf58, 1.269, 5.176);
  w.exposure = 0.818;
  const pen = showTitle && dedication(w, 'railway', edition);
  w.bloom = bloom.railway;
  const stack = new T.Vector3(),
    course = new T.Vector4();
  const horse = ironHorse(w, stack, course);
  let time = 0,
    duration = 30,
    motion,
    sign = 1,
    origin = 0,
    style = 0;
  const route = random(seed ^ 0x5de41);
  const valley = random(seed ^ 0x76b25d);
  const skyColor = w.uniforms.skyLight.value.clone();
  const sunlight = w.uniforms.keyLight.value.clone();
  let lastStyle = -1,
    profile,
    site;
  w.begin = (start = 0, length = 30) => {
    time = start;
    duration = length;
    site = models.nets.village.sample(valley, 0.19);
    hill.position.set(1.41 * site[3], 0, -0.456 * site[7]);
    hill.scale.set(1 + 0.062 * site[0], 1 + 0.047 * site[1], 1);
    for (const [lamp, p] of lamps) {
      lamp.x = hill.position.x + p.x * hill.scale.x;
      lamp.y = p.y * hill.scale.y;
      lamp.z = hill.position.z + p.z;
    }
    w.uniforms.skyLight.value.copy(skyColor).multiplyScalar(1 + 0.221 * site[5]);
    w.uniforms.keyLight.value.copy(sunlight).multiplyScalar(1 + 0.19 * site[2]);
    profile = models.nets.express.sample(route, 0.27);
    sign = profile[7] < 0 ? 1 : -1;
    style = Math.floor(clamp(0.5 + 0.576 * profile[5] + 0.204 * w.take.shot[7], 0, 0.99999) * 5);
    if (style === lastStyle) style = (style + (profile[4] > 0 ? 1 : 4)) % 5;
    lastStyle = style;
    motion = trainMotion(time, duration, profile[4]);
    origin = -5.516 - 0.875 * profile[2];
    w.consist = { ...engine.configure(profile), style, sign, pace: profile[4] };
    head.w = 1 / (4.072 + 0.686 * profile[6]) ** 2;
    cabin.w = 1 / (5.176 + 0.513 * profile[6]) ** 2;
    engine.root.rotation.y = sign > 0 ? 0 : PI;
  };
  w.begin();
  w.simulations.push((dt, air, t) => motion.update(t, air));
  w.updates.push((t) => {
    // Use one continuous axle position for the train, lamps and reflection.
    const u = clamp((t - time) / duration),
      dist = motion.at(t),
      x = sign * (origin + dist);
    engine.root.position.set(x, track, 0);
    engine.drive(dist);
    head.x = x + sign * 2.639;
    cabin.x = x - sign * 0.287;
    const view = w.take.shot;
    const width = Math.min(0.66 / w.camera.aspect, 0.54);
    const title = (w.titleState = pen
      ? pen(t, t - time, duration, {
          x: 0.5 - sign * Math.min(0.259, 0.46 - width / 2),
          y: 0.775,
          width,
          height: 0.625 * width * w.camera.aspect,
        })
      : null);
    const present = title?.cover || 0;
    const follow = style === 3 ? 1 - smooth(0.23, 0.65, u) : 0;
    const water = style === 4 ? 1 - 0.79 * present : 0;
    w.clarity.value = 0.21 + water * 0.24;
    const glide = smooth(0, 1, u),
      angle = sin(PI * u);
    const eyeX = sign * (mix(-0.28, 5.66, glide) + (style === 1 ? 1.52 : 4.05) * (1 - glide));
    const targetX = sign * mix(-2.86, 4.63, glide);
    const close = style === 1 ? sin(PI * u * 0.94) : 1 - glide;
    const z = style === 2 ? 18.051 - 2.671 * angle : 17.16 - 4.73 * close;
    const y = style === 0 ? 5.684 - 3.181 * glide : style === 1 ? 2.87 + 2.18 * angle : 6.31 - 2.35 * angle;
    // Track from ahead of the engine, or see the arches from the bank.
    // Blend out of the tracking shot before the final carriage clears.
    const depth = mix(mix(z + 0.876 * profile[3] + 1.484 * view[6], 8.19, follow), 16.97, water);
    const focusX = mix(targetX + 0.598 * w.director[0] + 0.877 * view[7], x + sign * 0.527, follow);
    const focusY = mix(3.94 + 0.409 * glide + 0.32 * profile[3] + 0.673 * view[8], 4.62, follow);
    const high = mix(Math.max(1.153, y + 0.881 * profile[5] + 1.548 * view[5]), 5.42, follow);
    w.look(
      [
        mix(eyeX + profile[1] * 1.187 + 2.19 * view[4], x + sign * (8.16 - 3.1 * angle), follow),
        mix(high, 2.52 + 0.49 * view[5], water),
        depth,
      ],
      [focusX, mix(focusY, 2.65 + 0.34 * view[8], water) + present * 2.24, 0],
      (style === 1 ? 37.746 : 39.921) + 4.93 * water
    );
    // The horse keeps to the open sky, on the side the lettering leaves free.
    stack.set(x + sign * 1.307, track + 2.38, 0);
    course.set(
      focusX + sign * (0.6 + 0.3 * Math.max(0, horse.value.y)),
      focusY + present * 2.24 + 2.85,
      -1.2,
      sign
    );
    w.focus = Math.hypot(depth, w.camera.position.x - focusX);
    w.aperture = 0.82;
    heavens.uniforms.aurora.value =
      0.295 + 0.135 * w.layout[6] + 0.145 * site[6] + 0.106 * w.air.phrase.energy;
  });
  return w;
}
