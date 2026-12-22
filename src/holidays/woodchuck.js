import * as T from 'three';
import { Parts, RIGHT, PI, gold, stone, velvet, wood, lit, knit, vec, snow } from '../craft.js';
import { noiseGLSL } from '../shaders.js';
import { color, uniform, noCull, shader, billboards } from '../world.js';
import { random, smooth, TAU, mix, clamp } from '../random.js';
import { peaks, snowfall } from '../weather.js';
import { fir } from '../greens.js';
import { whistle } from './whistle.js';
import { atmosphere, flutter, particleInputs } from './atmosphere.js';
import { stage, frame, titles, travel } from './stage.js';
import { scatter } from '../radio/stage.js';
import { dreamGLSL, figures } from '../radio/dream.js';
import { interlude, lane } from './midnight.js';

const { sin, cos } = Math;
const sides = [-1, 1],
  fur = velvet(0xb76b37),
  chest = velvet(0xf5bc76),
  cinnamon = velvet(0x874028);
const bark = wood(0x55342b),
  coal = 0x21121e;

// Guard hairs are rooted to each ellipsoid. Pelt controls growth direction,
// taper, length and tint. Only the tips move in the breeze.
function coat(w, parent, radii, tone, amount, shift) {
  const hairs = billboards(amount, {});
  const m = shader(
    { ...w.uniforms, radii: uniform(vec(...radii)), tint: uniform(color(tone)), population: uniform(amount) },
    /* glsl */ `
      ${particleInputs}
      uniform int peltRow;
      uniform float population;
      uniform vec3 tint,radii,keyDir,skyLight,keyLight,bounce;
      varying vec3 ink;
      varying vec2 st;
      void main(){
        int id=gl_InstanceID;
        ivec2 cell=fieldCell(peltRow,id&2047);
        vec4 g=texelFetch(neuralA,cell,0),k=texelFetch(neuralB,cell,0);
        float u=(float(id)+.5)/population;
        float a=float(id)*2.399963+.007*k.y;
        float y=u*2.-1.;
        float r=sqrt(max(0.,1.-y*y));
        vec3 n=vec3(r*cos(a),y,r*sin(a));
        vec3 root=n*radii;
        vec3 normal=normalize(n/radii);
        vec3 N=normalize(mat3(modelMatrix)*normal);
        vec3 tangent=normalize(vec3(-n.z,.001,n.x));
        float h=.5+.5*position.y;
        float len=.037+.016*g.x+.01*g.w;
        vec3 flow=vec3(.135*windShift,-.91,-.167)+tangent*(.376*g.y+.135*sin(tempo*3.+n.x*7.));
        float lifting=.15*lift+.083*sound.z;
        vec3 p=root+normal*(len*h*(.77+lifting)-.004)+flow*(h*h*len);
        p+=tangent*position.x*(1.-.941*h)*(.0088+.003*k.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float d=max(0.,dot(N,normalize(keyDir)));
        vec3 light=mix(bounce,skyLight,.5+.5*N.y)+keyLight*(.16+.84*d);
        ink=tint*light*(.763+.333*g.z+.316*k.x+.329*h);
        ink+=keyLight*max(0.,N.y)*h*h*(.034+.024*k.w);
        st=position.xy;
      }
    `,
    /* glsl */ `
      varying vec3 ink;
      varying vec2 st;
      void main(){
        gl_FragColor=vec4(ink,.81-.286*st.y*st.y);
      }
    `,
    { side: T.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false }
  );
  const mesh = noCull(hairs, m, 1);
  mesh.position.set(...shift);
  parent.add(mesh);
}

// Soft contact and directional shadows computed against a moving set of
// body volumes. The leading edge follows the animal, including the ears,
// snout and paws. There is no shadow texture stuck to the ground.
function clearing(w, volumes) {
  const bodies = volumes.map(() => new T.Vector4());
  const shade = uniform(0.324);
  const m = shader(
    { ...w.uniforms, occluder: uniform(bodies), shade },
    /* glsl */ `
      varying vec3 ground;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        ground=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,
    /* glsl */ `
      ${particleInputs}
      ${noiseGLSL}
      uniform int burrowRow,veilRow;
      uniform vec4 occluder[${volumes.length}];
      uniform vec3 keyDir, fogColor;
      uniform float shade;
      varying vec3 ground;
      void main(){
        vec2 p=ground.xz;
        vec4 a=fieldAt(neuralA,burrowRow,16,p*2.11);
        vec4 b=fieldAt(neuralB,burrowRow,16,p*7.8+.31*a.zy);
        float r=length(p*vec2(.972,1.18))+.065*a.x+.021*b.y;
        if(r<.971)discard;
        float bank=.069*a.y+.057*b.x+.021*noise(p*51.);
        float ridge=smoothstep(.927,1.189,r+bank);
        float shadeOfBlue=sat(.45+.186*a.z+.082*b.z+.22*cos(p.x*.635+p.y));
        vec3 c=mix(vec3(.322,.479,.864),vec3(.888,.842,.749),shadeOfBlue);
        // A low eye line sees clouds directly. In the overhead shot,
        // broad banks of shade cross the snow in the same wind.
        vec4 cloud=fieldAt(neuralA,veilRow,8,p*.37+vec2(.094*clock,.065*drift.x));
        float shadeCloud=smoothstep(-.45,.74,cloud.x+.54*cloud.z);
        c*=.953+bank+.055*noise(p*3.)-.113*shadeCloud;
        c=mix(vec3(.088,.035,.023),c,ridge);
        float occlusion=0.;
        vec3 l=normalize(keyDir);
        for(int i=0;i<${volumes.length};i++){
          vec3 v=occluder[i].xyz-ground;
          float h=dot(l,v);
          float w=occluder[i].w;
          if(h>0. && occluder[i].y>-.1){
            float d=length(v-l*h);
            float blur=.047+.035*h;
            occlusion=max(occlusion,1.-smoothstep(w-blur,w+blur,d));
          }
        }
        c*=mix(vec3(1.),vec3(.158,.236,.444),occlusion*shade);
        c*=.58+.42*smoothstep(.935,1.694,r);
        c+=smoothstep(.996,1.,hash21(floor(p*142.)))*.371;
        float mist=smoothstep(6.,23.,distance(ground,cameraPosition));
        gl_FragColor=vec4(mix(c,fogColor,mist),1.);
      }
    `
  );
  const floor = new T.Mesh(new T.PlaneGeometry(80, 80), m);
  floor.rotation.x = -RIGHT;
  w.scene.add(floor);
  const axis = vec();
  w.updates.push(() => {
    const { pose, tempo } = w.movement;
    for (let i = 0; i < volumes.length; i++) {
      const [root, x, y, z, r] = volumes[i];
      root.localToWorld(axis.set(x, y, z));
      bodies[i].set(axis.x, axis.y, axis.z, r);
    }
    const active = w.special ? smooth(0.14, 2.38, tempo) : 0.139;
    w.uniforms.keyDir.value.set(-0.713 + 0.091 * pose[4], 0.812 + 0.088 * pose[9], 0.138 + 0.108 * pose[7]);
    shade.value = 0.246 + 0.621 * active + 0.069 * pose[10];
  });
}

function woodland(w, b, rng) {
  const burrow = () => w.models.nets.burrow.sample(rng, 0.24);
  const catkin = () => w.models.nets.catkin.sample(rng, 0.21);
  b.cyl(wood(0x2d1a1a), 0, -0.483, 0, 1.42, 0.442, null, 64);
  for (let i = 0; i < 66; i++) {
    const a = (TAU * i) / 66,
      c = burrow();
    const r = 1.011 + 0.082 * c[0];
    b.ball(
      i % 4 ? stone(0x815542) : stone(0x4a3848),
      r * sin(a),
      0.031 + 0.045 * c[3],
      r * 0.834 * cos(a),
      0.146 + 0.063 * c[5],
      0.112 + 0.065 * c[2],
      0.154,
      [0, a, 0]
    );
    if (i % 3 !== 1)
      b.ball(
        snow,
        r * 1.12 * sin(a),
        0.036 + 0.074 * c[3],
        r * 0.936 * cos(a),
        0.196,
        0.137 + 0.065 * c[1],
        0.226,
        [0, a, 0]
      );
  }
  for (let j = -10; j <= 10; j++) {
    const x = j * 1.88 + 0.51,
      z = -2.879 - 0.42 * j;
    b.soft(wood(0x82442c), x, 0.58, z, 0.172, 1.274, 0.18);
    b.ball(snow, x, 1.231, z, 0.137, 0.082, 0.133);
    for (const y of [0.426, 0.91]) {
      b.box(bark, x + 0.938, y, z - 0.207, 1.977, 0.139, 0.111, [0, 0.221, 0]);
      b.soft(snow, x + 0.938, y + 0.083, z - 0.207, 1.992, 0.071, 0.134, [0, 0.221, 0]);
    }
  }
  for (let j = 0; j < 74; j++) {
    const c = burrow();
    const x = -18 + 36 * rng(),
      z = -4.814 - rng() * 12;
    const h = 2.71 + 1.294 * c[1] - 0.16 * z;
    fir(b, x, -0.217, z, h, { detail: 0, broad: 0.218 });
    b.ball(snow, x, -0.29, z, 1.978, 0.753, 1.613);
  }
  for (let side of sides) {
    for (let i = 0; i < 4; i++) {
      const x = (2.78 + i * 1.77) * side,
        z = -2.04 - i;
      const c = burrow();
      b.at(x, 0, z, [0, 0, 0.078 * c[1]], () => {
        b.cyl(0xede2cc, 0, 3.49, 0, 0.219, 7.05, null, 13, 0.717);
        for (let j = 0; j < 49; j++) {
          const g = catkin();
          const y = 0.21 + j * 0.129;
          const a = PI * g[3];
          const r = 0.218 - 0.009 * y;
          b.ball(
            wood(0x514448),
            r * sin(a),
            y,
            r * cos(a),
            0.057 + 0.069 * Math.abs(g[4]),
            0.02 + 0.009 * g[1],
            0.019,
            [0, a, 0.094 * g[2]],
            7
          );
        }
        for (let j = 0; j < 8; j++) {
          const q = catkin();
          const base = 1.522 + 0.493 * j + 0.3 * q[2],
            v = [q[0] * 1.52, base + 0.915 + q[5] * 0.43, q[6]];
          b.rod(0x88787b, [0, base, 0], v, 0.057, 7, 0.28);
          b.rod(snow, [0, base + 0.042, 0], [v[0], v[1] + 0.036, v[2]], 0.029, 7, 0.26);
          b.rod(0x594432, v, [v[0] + 0.504 * q[4], v[1] + 0.574, v[2] + q[3] * 0.41], 0.024, 7, 0.29);
        }
      });
      b.ball(snow, x, 0, z, 0.92, 0.34, 0.71);
    }
    for (let j = 0; j < 9; j++) {
      const x = side * (1.698 + 0.38 * j),
        z = 0.608 + 1.724 * rng();
      for (let k = 0; k < 9; k++) {
        const g = catkin();
        const dx = 0.576 * g[2],
          dy = 0.422 + 0.34 * g[0],
          dz = 0.25 * g[5];
        b.rod(bark, [x, -0.091, z], [x + dx, dy, z + dz], 0.014, 6, 0.359);
        b.ball(
          velvet(k % 3 ? 0xffce8b : 0xcc8454),
          x + dx,
          dy,
          z + dz,
          0.026,
          0.072 + 0.021 * g[3],
          0.026,
          [0, 0, -dx * 1.72],
          8
        );
      }
    }
  }
  // Young purple crocuses threaded between the last snow banks.
  for (let i = 0; i < 81; i++) {
    const c = catkin();
    const x = (i % 2 === 0 ? -1 : 1) * (1.252 + 4.28 * rng()),
      z = -2.3 + 4.372 * rng();
    if (w.special && x < 3.33 && x > 0 && z > -1.25 && z < 1.06) continue;
    b.at(
      x,
      0,
      z,
      [0, 4.09 * c[4], 0.365 * c[1]],
      () => {
        for (const s of sides) b.ball(0x285a42, 0.059 * s, 0.12, 0, 0.031, 0.157, 0.022, [0, 0, -0.446 * s]);
        b.cyl(0x487c44, 0, 0.128, 0, 0.017, 0.257, null, 6);
        for (let k = 0; k < 5; k++)
          b.at(0, 0.249, 0, [0, (k * TAU) / 5, 0], () => {
            b.ball(i % 3 ? 0xac6cf5 : 0xffac1d, 0, 0, 0.045, 0.044, 0.087, 0.021, [0.361], 8);
          });
        b.ball(0xffdc52, 0, 0.296, 0, 0.032, 0.027, 0.032);
      },
      0.603 + 0.246 * c[2] + (w.special ? 0.221 : 0)
    );
  }
  b.bake();
  peaks(w, { z: -24, h: 9, count: 2, seed: w.seed });
  snowfall(w, {
    volume: [15, 10, 14],
    count: 1640,
    size: 0.568,
    follow: false,
    offset: [0, 3, -1.36],
    speed: 0.624,
  });
  flutter(w, 'catkin', {
    kind: 'down',
    count: 720,
    center: [0, 1.51, 0.25],
    extent: [10, 6, 8, 0.754],
    size: 0.028,
    rate: 0.481,
    palette: [0xffeac1, 0xffda9c, 0xffffe8],
    light: 1.97,
  });
}
// Each beat can nudge a gesture. Larger reactions follow a fresh joint
// sample of attention, curiosity, glance, speed and turning direction.
function performance(w, rng) {
  const { movement } = w;
  const actions = ['sniff', 'duck', 'listen', 'wave', 'follow'];
  if (w.special) actions.push('shadow');
  movement.perform(actions, w.special ? 'shadow' : undefined);
  let action = movement.action;
  let blink = 1.776,
    nextBlink = 2.118,
    twitch = -4;
  const code = w.models.nets.burrow.sample(rng, 0.21);
  const pose = {};
  w.simulations.push((dt, air, t) => {
    if (action !== movement.action) {
      action = movement.action;
      w.models.nets.burrow.sample(rng, 0.21, code);
    }
    if (t >= nextBlink) {
      const c = w.models.nets.pelt.sample(rng, 0.279);
      blink = t;
      nextBlink = t + 3.181 + 2.138 * clamp(c[7], -1, 1);
    }
    if (air.accent.fresh && t > twitch + 0.819) twitch = t;
  });
  return (t) => {
    const a = movement.pose,
      u = movement.phase;
    const arc = (p, q, r, s) => smooth(p, q, u) * (1 - smooth(r, s, u));
    const wake = arc(0.103, 0.233, 0.723, 0.891);
    const hide =
      action === 'duck'
        ? arc(0.302, 0.42, 0.521, 0.762)
        : action === 'shadow'
          ? 0.884 * arc(0.49, 0.571, 0.649, 0.766)
          : 0;
    const startle = action === 'shadow' ? arc(0.416, 0.466, 0.494, 0.556) : 0;
    const shadowLook = action === 'shadow' ? arc(0.189, 0.361, 0.422, 0.464) : 0;
    const pat = action === 'wave' || action === 'shadow' ? arc(0.674, 0.752, 0.818, 0.89) : 0;
    const sniff = action === 'sniff' ? arc(0.108, 0.261, 0.57, 0.763) : 0;
    const follow = action === 'follow' ? wake : 0;
    const nod = action === 'listen' ? wake : 0;
    const inspection = arc(0.13, 0.275, 0.32, 0.471);
    const tremor = Math.exp(-Math.max(0, t - twitch) * 4.7) * sin((t - twitch) * 13.99);
    const blinkAge = t - blink;
    const breath = sin(t * 2.91 + a[10] * 2);
    const glance = 0.51 * a[9] + 0.177 * sin(movement.tempo * 1.415) + 0.166 * code[3] * wake;
    pose.action = action;
    pose.turn = mix(glance, 0.784, Math.max(shadowLook, follow)) - 0.37 * inspection * nod;
    pose.roll = nod * (0.211 * sin(4.378 * movement.tempo) + 0.13) + 0.138 * a[4] + 0.063 * tremor;
    pose.pitch =
      0.114 * a[5] + 0.056 * breath + 0.536 * shadowLook - 0.27 * startle - 0.123 * sniff + 0.05 * tremor;
    pose.up = 0.132 * a[8] + 0.024 * breath + 0.286 * startle - 1.604 * hide + 0.079 * movement.lift;
    pose.ear = 0.283 * tremor + 0.198 * startle;
    pose.wave = pat;
    pose.lift = sniff;
    pose.nose = 0.017 * sin(t * 11.929) + sniff * 0.041 * sin(t * 19.931) + 0.007 * w.air.pulse;
    pose.chatter =
      0.011 + 0.026 * (0.5 + 0.5 * sin(8.191 * t)) * sniff + 0.036 * movement.lift + 0.114 * startle;
    pose.lids = Math.max(
      0.064,
      1 - (smooth(0, 0.084, blinkAge) - smooth(0.152, 0.266, blinkAge)) - 0.188 * hide
    );
    pose.pupil = clamp(0.853 * a[9] + 0.269 * sin(1.913 * t) + shadowLook + follow, -1, 1);
    return pose;
  };
}

function animal(w, rng, volumes, cue) {
  const body = new T.Group(),
    head = new T.Group();
  w.scene.add(body);
  body.add(head);
  const b = new Parts(w, w.seed ^ 771),
    eyes = [],
    ears = [],
    paws = [];
  b.ball(fur, 0, 0.551, -0.068, 0.659, 0.857, 0.523, null, 36);
  b.ball(chest, 0, 0.584, 0.238, 0.493, 0.701, 0.323, null, 26);
  b.ball(cinnamon, 0, 0.177, -0.641, 0.316, 0.396, 0.567, [0.547], 23);
  b.bake(body);
  coat(w, body, [0.659, 0.857, 0.523], 0xa85429, 10368, [0, 0.551, -0.068]);
  volumes.push([body, 0, 0.451, -0.043, 0.655], [body, 0, 0.932, 0, 0.564]);
  b.ball(fur, 0, 0, 0, 0.724, 0.596, 0.55, null, 38);
  b.ball(fur, 0, -0.174, 0.036, 0.753, 0.411, 0.532, null, 30);
  coat(w, head, [0.724, 0.596, 0.55], 0xb16331, 15104, [0, 0, 0]);
  volumes.push([head, 0, 0, 0, 0.631], [head, 0, -0.119, 0.461, 0.273]);
  for (const s of sides) {
    b.ball(chest, 0.338 * s, -0.194, 0.318, 0.332, 0.249, 0.213, [0, s * 0.279, 0.18 * s], 22);
    b.ball(velvet(0xf7c881), 0.151 * s, -0.139, 0.527, 0.244, 0.171, 0.143, [0, 0.18 * s, -0.19 * s], 20);
    b.ball(cinnamon, 0.278 * s, 0.276, 0.446, 0.091, 0.024, 0.034, [0, 0.336 * s, -0.125 * s], 14);
    b.curve(
      0x683028,
      [
        [0.021 * s, -0.202, 0.631],
        [0.113 * s, -0.266, 0.627],
        [0.218 * s, -0.254, 0.611],
        [0.285 * s, -0.21, 0.596],
      ],
      0.009,
      false,
      11,
      6
    );
    for (let i = 0; i < 3; i++) {
      const y = -0.092 - 0.067 * i;
      b.ball(0x875635, 0.279 * s, y, 0.641, 0.013);
      const tip = [s * (0.771 + 0.095 * sin(4 * i)), y + 0.139 - 0.128 * i, 0.627];
      b.rod(0x543a37, [s * 0.283, y, 0.639], tip, 0.007, 5, 0.15);
    }
    b.soft(0xffedc1, s * 0.059, -0.35, 0.615, 0.109, 0.143, 0.085, [0.048, 0.159 * s, 0.052 * s], 0.23);
  }
  b.bake(head);
  const mug = new Parts(w);
  mug.ball(coal, 0, 0, 0, 0.163, 0.085, 0.104, [0.09], 24);
  mug.ball(0x984d43, 0, 0.044, 0.054, 0.112, 0.041, 0.056);
  for (const s of sides) mug.ball(coal, 0.084 * s, -0.018, 0.082, 0.031, 0.021, 0.016);
  mug.ball(lit(0xffdec1, 1.1), -0.037, 0.057, 0.096, 0.028, 0.009, 0.009);
  const nose = mug.bake(head);
  mug.ball(coal, 0, -0.04, 0, 0.188, 0.113, 0.062);
  mug.ball(0xe97965, 0, -0.092, 0.052, 0.086, 0.051, 0.027);
  mug.ball(chest, 0, -0.142, -0.032, 0.231, 0.081, 0.078);
  const lower = mug.bake(head);
  for (const s of sides) {
    b.ball(cinnamon, 0, 0.032, 0, 0.163, 0.171, 0.109, null, 23);
    b.ball(velvet(0xef9870), 0, 0.03, 0.086, 0.098, 0.112, 0.051);
    const ear = b.bake(head);
    ear.position.set(0.476 * s, 0.369, -0.042);
    ears.push(ear);
    volumes.push([ear, 0, 0, 0, 0.173]);
    b.ball(0x411e1b, 0, 0, 0, 0.107, 0.132, 0.061, null, 23);
    b.ball(0x100e1b, 0, -0.004, 0.019, 0.092, 0.116, 0.056, null, 21);
    b.ball(0x864227, 0, -0.07, 0.028, 0.075, 0.052, 0.038);
    b.ball(0x0f0d16, 0, 0.008, 0.049, 0.064, 0.092, 0.036);
    b.ball(lit(0xfff2d8, 1.86), -0.032, 0.044, 0.081, 0.028);
    b.ball(lit(0xffebbf, 1.061), 0.031, -0.047, 0.077, 0.012);
    const eye = b.bake(head);
    eyes.push(eye);
    b.ball(fur, 0, -0.207, 0, 0.143, 0.309, 0.144, [0.116], 20);
    b.ball(cinnamon, 0, -0.444, 0.025, 0.143, 0.181, 0.146, null, 21);
    for (let i = -1; i <= 1; i++) {
      b.ball(velvet(0x965236), 0.078 * i, -0.556, 0.086, 0.052, 0.096, 0.054, [0.34, -0.013, 0.091 * i]);
      b.ball(0x68372c, 0.078 * i, -0.616, 0.06, 0.028, 0.065, 0.029, [0.358]);
    }
    const paw = b.bake(body);
    paws.push(paw);
    paw.position.set(0.473 * s, 0.944, 0.165);
    volumes.push([paw, 0, -0.191, 0, 0.166], [paw, 0, -0.478, 0, 0.151]);
  }
  // A winter scarf on both dates, a formal forecasting outfit on the day.
  const yarn = knit(w.special ? 0x0e6883 : 0x148573),
    trim = knit(0xffbc36);
  for (let j = 0; j < 3; j++)
    b.ring(
      j === 1 ? trim : yarn,
      0,
      1.03 + 0.073 * j,
      0,
      0.486,
      j === 1 ? 0.081 : 0.096,
      [RIGHT, 0, -0.141],
      54
    );
  b.soft(yarn, -0.289, 0.799, 0.507, 0.268, 0.623, 0.146, [0.128, 0.168, -0.243], 0.29);
  for (let i = 0; i < 2; i++)
    b.soft(trim, -0.35 + 0.018 * i, 0.562 + 0.071 * i, 0.54, 0.276, 0.042, 0.132, [0.118, 0.141, -0.217]);
  for (let j = 0; j < 6; j++) b.cyl(yarn, -0.495 + j * 0.047, 0.432, 0.521, 0.017, 0.123, [0, 0, -0.246], 6);
  b.bake(body);
  let hat;
  if (w.special) {
    b.at(0, 0, 0, [0.051, 0.23, -0.144], () => {
      b.cyl(velvet(0x221a35), 0, 0.083, 0, 0.592, 0.067, null, 44);
      b.cyl(velvet(0x22243b), 0, 0.348, 0, 0.381, 0.527, null, 44, 1.13);
      b.cyl(velvet(0x0b6886), 0, 0.209, 0, 0.402, 0.14, null, 44, 1.04);
      b.ring(gold, 0, 0.282, 0, 0.413, 0.015, [RIGHT], 48);
      b.soft(gold, 0, 0.217, 0.421, 0.156, 0.116, 0.023);
      b.box(0x165069, 0, 0.217, 0.437, 0.111, 0.069, 0.01);
    });
    hat = b.bake(head);
    hat.position.set(0.012, 0.485, 0);
    volumes.push([hat, -0.012, 0.264, 0, 0.428], [hat, 0.007, 0.478, 0, 0.38]);
  }
  const play = performance(w, rng);
  w.updates.push((t) => {
    const p = play(t);
    const phase = w.movement.tempo;
    body.position.y = p.up;
    body.rotation.y = 0.388 * p.turn;
    head.position.set(-0.041 * p.roll, 1.608 + 0.023 * sin(t * 2.46), 0.014);
    head.rotation.set(
      p.pitch + 0.064 * w.stroke.at(0, 0.14),
      0.729 * p.turn,
      p.roll - 0.046 * cue.listen,
      'YXZ'
    );
    if (hat) hat.rotation.z = cue.tip;
    nose.position.set(0, -0.038 + p.nose, 0.679 + 0.35 * p.nose);
    lower.position.set(0, -0.189 - p.chatter, 0.534);
    for (const [i, s] of sides.entries()) {
      const flick = i ? cue.right : cue.left;
      ears[i].position.y = 0.369 + 0.045 * flick;
      ears[i].rotation.set(0.02, s * (0.419 - 0.21 * flick), s * (-0.642 + p.ear + 0.32 * flick));
      eyes[i].position.set(s * 0.287 + 0.012 * p.pupil, 0.082, 0.494);
      eyes[i].scale.y = p.lids;
      eyes[i].rotation.y = s * 0.269;
      const z = (i ? p.wave : 0) * (2.137 + 0.289 * sin(phase * 10.35));
      paws[i].rotation.set(
        -0.724 -
          0.33 * w.stroke.part(1, 0.5, i * 0.5) * (1 - p.wave) -
          0.25 * w.movement.lift -
          0.82 * p.lift +
          0.057 * sin(t * 5.6 + i),
        -s * 0.121,
        s * (z + 0.091 - 0.174 * p.lift),
        'ZXY'
      );
    }
    if (MIDWINTER_QA) w.performance = p.action;
  });
}
// A cardinal alternates between a fence post and the lip of the burrow.
function cardinal(w, volumes, rng, cue) {
  const b = new Parts(w);
  const red = velvet(0xe82928),
    wine = velvet(0x9e1331);
  b.ball(red, 0, 0.162, 0, 0.203, 0.167, 0.132, [0, 0, -0.261], 16);
  b.ball(red, -0.129, 0.323, 0, 0.138, 0.132, 0.129, null, 16);
  b.ball(coal, -0.223, 0.308, 0, 0.063, 0.096, 0.111);
  b.rod(red, [-0.126, 0.389, 0], [-0.026, 0.528, 0], 0.094, 13, 0.019);
  b.rod(0xff9721, [-0.248, 0.343, 0], [-0.377, 0.322, 0], 0.047, 10, 0.01);
  for (const s of sides) {
    b.ball(coal, -0.177, 0.349, 0.109 * s, 0.029);
    b.ball(0xffedce, -0.189, 0.361, 0.132 * s, 0.009);
    b.rod(wine, [0.147, 0.144, 0.021 * s], [0.414, 0.031, 0.058 * s], 0.048, 8, 0.411);
    b.rod(coal, [0.016, 0.117, 0.056 * s], [-0.014, 0.018, 0.063 * s], 0.013);
    b.rod(coal, [-0.014, 0.019, 0.063 * s], [-0.082, 0.013, 0.094 * s], 0.011);
  }
  const bird = b.bake();
  b.rod(0xff7415, [0, 0, 0], [-0.12, 0.014, 0], 0.036, 10, 0.009);
  const bill = b.bake(bird);
  bill.position.set(-0.248, 0.294, 0);
  const wings = [];
  for (const s of sides) {
    for (let i = 0; i < 4; i++)
      b.ball(i % 2 ? wine : red, 0.056 + i * 0.024, -0.035 * i, 0, 0.163, 0.061, 0.038, [
        0,
        0.086 * s,
        -0.136 * i,
      ]);
    const wing = b.bake(bird);
    wing.position.set(-0.042, 0.221, s * 0.118);
    wings.push(wing);
  }
  volumes.push([bird, 0, 0.196, 0, 0.169]);
  let index = 0,
    from = [2.39, 1.302, -3.299],
    to = [1.385, 0.023, 0.256];
  w.updates.push(() => {
    const m = w.movement;
    if (index !== m.index) {
      index = m.index;
      const c = w.models.nets.catkin.sample(rng, 0.16);
      from = to;
      to = index % 2 === 1 ? [2.39, 1.302, -3.299] : [1.402 + 0.147 * c[2], 0.011, 0.277 + 0.26 * c[4]];
    }
    const u = smooth(0.081, 0.301, m.phase),
      flight = sin(u * PI);
    const hop = 0.132 * Math.max(0, sin(m.tempo * 4.13) - 0.691) + 0.088 * w.movement.lift;
    bird.position.set(
      mix(from[0], to[0], u) + 0.637 * flight,
      mix(from[1], to[1], u) + flight * (0.913 + 0.414 * m.pose[9]) + hop,
      mix(from[2], to[2], u)
    );
    const perched = 1 - flight;
    bill.rotation.z = 0.57 * cue.call * perched;
    bird.rotation.set(
      0,
      0.36 + 0.24 * sin(m.tempo * 2.27) + flight * 1.32,
      -0.15 + 0.18 * sin(m.tempo * 4.61) - 0.2 * cue.call * perched
    );
    for (const [i, s] of sides.entries()) {
      wings[i].rotation.x = -s * (flight * (1.414 + 1.367 * sin(m.tempo * 32.25)) + 0.57 * cue.fan * perched);
    }
  });
}

// Six more weeks, or spring? Now and then the falling snow gathers into one
// great flake, turns once in the low sun, and thaws into a crocus: the
// generator of the crystal is blended into the generator of the flower.
function thaw(w) {
  figures(w, ['crystal', 'crocus']);
  interlude(w, { first: 12, rest: 16, rise: 2.2, hold: 5.8, fall: 2.2 });
  scatter(
    w,
    6400,
    /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      // The first half is the blue shade behind the second half.
      float shade=step(id,3199.5),k=mod(id,3200.);
      // It leaves when its time is up, or when the greeting needs the place.
      float t=omen.y,go=max(t>8.?1.-omen.x:0.,smoothstep(0.,.35,hush));
      vec3 dice=fract((k+1.)*vec3(.61803,.75488,.56984));
      float turnover=smoothstep(3.9,5.9,t-.5*dice.x);
      vec2 q=dreamWalk(0,1,k,.35*clock,turnover);
      float bend=turnover*.07*sin(1.3*clock)*(q.y+1.);
      vec2 v=mix(turn(.42*t+.2)*q,q+vec2(bend,0.),turnover);
      // It sinks as it thaws, and the flower stands in the snow where it melts.
      float s=.86*(1.+.09*exp(-2.4*max(0.,t-6.))*sin(9.*max(0.,t-6.))*step(6.,t));
      vec3 rest=vec3(1.98,mix(2.2,.9,turnover),-.7)+vec3(v*s,.06*sin(k));
      float lag=.5*dice.y;
      float here=smoothstep(lag,lag+.5,t/2.4);
      vec3 far=vec3(1.98+5.4*(dice.x-.5),2.4+3.4*dice.z,-1.5+2.6*dice.y);
      far.x+=.3*sin(2.*clock+k);
      p=mix(far,rest,here);
      // What is left comes down as petals and as water.
      p+=go*vec3(.9*(dice.x-.35)+.22*sin(7.*go+k),-go*(1.2+1.5*dice.z),.5*dice.y);
      vec3 ice=mix(vec3(.42,.68,1.),vec3(1.05,1.08,1.1),dice.x+.25*sin(4.*clock+k));
      float cup=smoothstep(-.13,-.06,q.y);
      vec3 petal=mix(vec3(.23,.05,.62),vec3(.62,.33,1.),smoothstep(-.1,.95,q.y+.35*(dice.x-.5)));
      float heart=bell(9.*q.x)*smoothstep(.05,.2,q.y)*smoothstep(.74,.6,q.y)*step(.45,dice.z);
      petal=mix(petal,vec3(1.,.42,.02),heart);
      vec3 flower=mix(mix(vec3(.03,.16,.07),vec3(.13,.42,.15),dice.y),petal,cup);
      float warm=smoothstep(.25,.85,turnover);
      paint=mix(ice,flower*(1.+.3*strike.x),warm);
      paint=mix(paint,mix(vec3(.11,.14,.36),flower*.25,warm),shade);
      size=(.0135+.009*dice.z)*(1.+.9*shade);
      p.xy+=shade*vec2(.018,-.022);
      alpha=smoothstep(0.,.2,omen.x)*mix(.6,1.,here)*mix(1.,.55,shade)*(1.-smoothstep(.6,1.,go));
    }
  `,
    {
      points: true,
      glow: false,
      order: 13,
      code: `uniform float hush;\n${dreamGLSL}`,
      fragment: 'gl_FragColor=vec4(paint*(1.06-.22*st.y),alpha*(1.-smoothstep(.62,1.,length(st))));',
    }
  );
}

export function woodchuck(models, seed, showTitle, edition) {
  const w = stage(models, seed, edition, {
    sky: 0xc3c3dc,
    fill: 0x967499,
    light: 0xffd293,
    dir: [-0.68, 0.72, -0.3],
    fog: 0xa296b1,
    fade: [6, 12.8],
    fields: { frost: 16 },
  });
  const rng = random(seed ^ 0x524c);
  atmosphere(w, {
    top: 0x453b77,
    mid: 0xea8791,
    edge: 0xffcb79,
    sun: [-0.421, 0.113, -1],
    radius: 0.076,
    intensity: 1.746,
  });
  const b = new Parts(w, seed),
    volumes = [];
  woodland(w, b, rng);
  const cue = {};
  w.updates.push(() => whistle(w.stroke, cue));
  animal(w, rng, volumes, cue);
  cardinal(w, volumes, rng, cue);
  clearing(w, volumes);
  thaw(w);
  w.point(0, 1.304, 1.873, 1.883, 0xffc78d, 0.713, 4.614);
  w.point(1, -0.623, 0.794, 2.671, 0xffb579, 0.391, 4.21);
  w.bloom = 0.083;
  w.exposure = 0.853;
  w.perch = lane(w, { at: 0.17, tall: 0.136, side: 1, above: true });
  const write = titles(
    w,
    w.special
      ? [
          ['Six more', 'Weeks?'],
          ['Me and my', 'Shadow'],
          ['Hello there', 'Sunshine!'],
          ['Up and', 'About'],
          ['Out of', 'Hiding'],
        ]
      : [
          ['Is it', 'Spring Yet?'],
          ['Back to', 'Bed'],
          ['A little', 'Longer'],
          ['One more', 'Nap'],
          ['Peek', 'a Boo!'],
        ],
    { side: 1, y: 0.621, width: 0.409 }
  );
  w.updates.push((t) => {
    const { pose: a } = w.movement;
    const balance = write(t);
    const view = travel(w, t);
    const yaw = 0.317 * a[4] + 0.076 * sin(t * 0.145) + 0.416 * view.side;
    const distance =
      5.476 + 0.432 * a[6] + 0.142 * sin(t * 0.261) + (w.special ? 0.344 : 0) - 1.023 * view.close;
    const y = Math.max(
      1.118,
      2.073 + 0.627 * a[5] + (w.special ? 0.896 : 0) + 1.018 * view.rise - 0.39 * view.close
    );
    frame(
      w,
      [distance * sin(yaw), y, distance * cos(yaw)],
      [
        (0.13 + 0.147 * a[7] + (w.special ? 0.337 : 0)) * (1 - view.close),
        1.074 + 0.094 * a[5] + (w.special ? 0.134 : 0) + 0.214 * view.close,
        0,
      ],
      38.42 + 0.82 * a[7],
      0.151 * balance,
      1.154
    );
    w.focus = distance - 0.306;
    w.aperture = 3.968;
  });
  return w;
}
