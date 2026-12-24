import { BEATS_GLSL, beatRows } from '../radio/fliers-gl.js';
import * as T from 'three';
import { Parts, RIGHT, brass, gold, lit, metal, stone, wood } from '../craft.js';
import { TAU } from '../random.js';
import { noCull, shader } from '../world.js';
import { instances, particleInputs } from './atmosphere.js';
import { yearGLSL } from './equinox-year.js';
import { height } from './meadow.js';

const { sin, cos } = Math;
const dark = wood(0x412839),
  brick = stone(0x963c34),
  cream = stone(0xffecc3),
  blue = wood(0x114055);

// A timber cap, winding gallery and four separate sails on a canted axle.
// Wind and bass feed the flywheel, which has to coast back down.
export function mill(w, b, rng) {
  const mx = 2.74,
    mz = -3.173,
    my = height(mx, mz) - 0.128;
  const yaw = -0.16;
  const shale = metal(0x27435e, 0.44);
  b.at(mx, my, mz, [0, yaw, 0], () => {
    b.cyl(brick, 0, 0.647, 0, 1.321, 1.529, null, 40, 0.886);
    b.cyl(cream, 0, 2.655, 0, 1.169, 2.646, null, 40, 0.689);
    for (let j = 0; j < 6; j++)
      b.ring(j % 2 ? brick : stone(0xb95c40), 0, 0.161 + j * 0.203, 0, 1.306 - j * 0.022, 0.027, [RIGHT], 54);
    b.cyl(dark, 0, 1.396, 0, 1.595, 0.135, null, 36);
    b.ring(cream, 0, 1.48, 0, 1.571, 0.051, [RIGHT], 52);
    b.ring(dark, 0, 1.894, 0, 1.529, 0.038, [RIGHT], 52);
    b.ring(dark, 0, 1.735, 0, 1.529, 0.022, [RIGHT], 52);
    for (let j = 0; j < 26; j++)
      b.at(0, 0, 0, [0, (j * TAU) / 26, 0], () => {
        b.cyl(dark, 0, 1.669, 1.522, 0.029, 0.534, null, 6);
        if (j % 2 === 1) b.rod(dark, [0, 0.738, 1.213], [0, 1.337, 1.473], 0.043);
      });
    for (let j = 0; j < 9; j++)
      b.at(0, 0, 0, [0, (TAU * j) / 9, 0], () => {
        for (let step = 0; step < 2; step++) {
          const y = 2.36 + step * 0.968,
            z = 1.055 - 0.128 * step;
          const w = 0.37 - 0.091 * step;
          b.at(0, y, z, [-0.143, 0, 0], () => {
            b.soft(0xffcf9d, 0, 0, 0, w + 0.142, w + 0.262, 0.093);
            b.box(blue, 0, 0, 0.059, w, w + 0.16, 0.075);
            b.box(lit(0xffba5f, 0.748, 0.249 + j), 0, 0, 0.093, w * 0.747, w + 0.035, 0.018);
            for (let s of [-1, 1])
              b.box(blue, s * w * 0.65, 0, 0.067, 0.078, w + 0.145, 0.041, [0, s * 0.245, 0]);
            b.box(blue, 0, 0, 0.118, w, 0.037, 0.029);
            b.box(blue, 0, 0, 0.118, 0.032, w + 0.106, 0.029);
          });
        }
      });
    b.soft(cream, 0, 0.528, 1.219, 0.777, 1.145, 0.294);
    b.soft(blue, 0, 0.467, 1.281, 0.603, 1.017, 0.234);
    b.ball(gold, 0.153, 0.486, 1.408, 0.048);
    for (let j = 0; j < 6; j++) {
      const h = j / 6;
      b.cyl(j % 2 ? shale : blue, 0, 4.029 + j * 0.127, 0, 1.077 * (1 - h * h), 0.215, null, 24, 0.844);
    }
    b.ring(dark, 0, 3.945, 0, 1.074, 0.073, [RIGHT], 56);
    b.ball(gold, 0, 4.791, 0, 0.107);
    b.cyl(brass, 0, 5.016, 0, 0.026, 0.426);
    b.at(0, 5.169, 0, [0, 0.261], () =>
      b.polygon(
        wood(0xcb2c3c),
        [
          [0, 0],
          [0.624, -0.172],
          [0, -0.31],
        ],
        0,
        0.056,
        0.009,
      ),
    );
    b.cyl(dark, 0, 3.808, 1.127, 0.112, 1.761, [RIGHT], 14);
  });
  const sails = new Parts(b.world);
  for (let j = 0; j < 4; j++)
    sails.at(0, 0, 0, [0, 0, j * RIGHT], () => {
      sails.rod(dark, [0, 0, 0], [0, 2.981, 0], 0.077, 8, 0.469);
      for (const s of [-1, 1])
        sails.rod(dark, [s * 0.214, 0.726, 0.043 * s], [s * 0.302, 2.898, 0.054 * s], 0.034, 5, 0.623);
      for (let i = 0; i <= 12; i++) {
        const u = i / 12,
          y = 0.736 + u * 2.173,
          d = 0.215 + 0.085 * u;
        sails.rod(dark, [-d, y, -0.052], [d, y, 0.056], 0.027, 6);
        if (i === 12 || i === 0) continue;
        const p = j === 0 ? (i > 8 ? 0xff9a1f : 0xffc62e) : i === 11 ? wood(0xc64236) : 0xffedc4;
        sails.box(p, 0.024, y + 0.088, 0.014, d * 1.9, 0.172, 0.027, [0, -0.181, 0]);
        if (i % 2 === 1) sails.rod(dark, [-d, y, -0.097], [d + 0.017, y + 0.315, 0.046], 0.014, 4);
      }
      sails.box(blue, 0, 2.971, 0, 0.633, 0.106, 0.101, [0, -0.176, 0]);
    });
  sails.cyl(blue, 0, 0, 0.069, 0.271, 0.387, [RIGHT], 18);
  sails.cyl(gold, 0, 0, 0.288, 0.206, 0.079, [RIGHT], 18);
  sails.ball(0xba2b33, 0, 0, 0.34, 0.121);
  const root = new T.Group();
  w.scene.add(root);
  root.position.set(mx + sin(yaw) * 1.845, my + 3.808, mz + cos(yaw) * 1.845);
  root.rotation.y = yaw;
  const rotor = sails.bake(root);
  const tip = new T.Vector3(),
    axle = new T.Vector3();
  return {
    turn(angle) {
      rotor.rotation.z = angle;
      root.updateMatrixWorld(true);
    },
    // Where the hub is in the picture, and which way the first sail points.
    seen(camera) {
      axle.set(0, 0, 0.1).applyMatrix4(rotor.matrixWorld).project(camera);
      tip.set(0, 2.9, 0.1).applyMatrix4(rotor.matrixWorld).project(camera);
      return [axle.x, axle.y, Math.atan2(tip.y - axle.y, (tip.x - axle.x) * camera.aspect)];
    },
    at: root.position,
  };
}

// Wings fold in three dimensions around the body. Each insect has its
// own flower, lift and wingbeat. A high note can start a new flight.
export function butterflies(w, rng, perches) {
  beatRows(w, ['butterfly'], 5);
  const place = [],
    flap = [];
  const count = w.special ? 42 : 20;
  for (let j = 0; j < count; j++) {
    const p = w.models.nets.monarch.sample(rng, 0.173);
    const root = perches[Math.floor(rng() * perches.length)];
    place.push(...root, rng() * TAU);
    flap.push(p[0], p[1], p[4], p[7]);
  }
  const base = new T.PlaneGeometry(2, 2, 16, 4);
  const g = instances(base, count, { home: [place, 4], flight: [flap, 4] });
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    ${yearGLSL}
    ${BEATS_GLSL}
    uniform int monarchRow;
    attribute vec4 home,flight;
    varying vec2 uvWing;
    varying vec3 dye;
    void main(){
      ivec2 cell=fieldCell(monarchRow,gl_InstanceID);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      float u=tempo*(.51+.169*flight.y)+home.w;
      float ascent=.5+.5*sin(u+.26*a.z);
      float f=smoothstep(.14,.684,ascent+.086*sound.z+.084*lift);
      vec3 p=home.xyz;
      vec3 wingbeat=chordAt(f,.057*home.x+.036*home.z);
      p.y+=.28*wingbeat.x*f;
      p.x+=f*(.31*wingbeat.y+sin(1.277*u+flight.w)*1.117+.731*b.x);
      p.z+=f*(cos(1.687*u+home.w)*.793+.668*b.w);
      p.y+=.192+f*(1.49+.971*sin(u)+.794*a.z+.263*action.y+.213*lift);
      float size=(.106+.036*flight.x+.017*a.x)*(.71+.32*f);
      Season s=seasonOf(home.xyz);
      size*=mix(float(s.was==1||s.was==2),float(s.now==1||s.now==2),clamp(sprout(s.age,.3),0.,1.));
      float wing=tempo*(23.283+3.977*flight.y)+home.w*4.+.514*a.y;
      float bend=.3+.3*wingbeat.z+(.55+.45*f)*beatOf(0,wing/tau).x;
      // the stroke of a recorded butterfly, and the lift it gives
      vec3 beat_=beatOf(0,wing/tau);
      p.y+=.3*beat_.z*size;
      vec3 local=vec3(position.xy,0.)*size;
      local.x=position.x*size*cos(bend);
      local.z=abs(position.x)*size*sin(bend);
      local.yz=rot(-.31+.571*b.y)*local.yz;
      local.xy=rot(.397*sin(u*2.)+.638*flight.w)*local.xy;
      local.xz=rot(.41*cos(u)+.361*b.z)*local.xz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p+local,1.);
      uvWing=position.xy;
      dye=flight.z<-.271?vec3(.064,.399,.977):flight.z>.42?vec3(.965,.616,.062):vec3(1.,.212,.013);
      dye*=shimmer(crest(.5+.125*p.x));
    }
  `,
    /* glsl */ `
    varying vec2 uvWing;
    varying vec3 dye;
    void main(){
      vec2 p=vec2(abs(uvWing.x),uvWing.y);
      float a=length(vec2((p.x-.524)*1.926,(p.y-p.x*.531-.102)*2.271));
      float b=length((p-vec2(.373,-.326))*vec2(2.656,2.483));
      float r=min(a,b);
      if(r>1. || abs(p.y)>.923)discard;
      float k=atan(p.y,p.x);
      float veins=smoothstep(.03,.168,abs(sin(10.58*k)));
      vec3 c=mix(vec3(.013,.006,.014),dye*(.873+.33*p.y),veins*(1.-smoothstep(.678,.815,r))*smoothstep(.048,.083,p.x));
      float dots=1.-smoothstep(.018,.088,abs(r-.841)+.058*abs(cos(32.*k)));
      gl_FragColor=vec4(c+dots*vec3(.976,.884,.621),1.);
    }
  `,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, m));
}
