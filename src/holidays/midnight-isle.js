import * as T from 'three';
import { Parts, surface } from '../craft.js';
import { mix, random, TAU } from '../random.js';
import { scatter } from '../radio/stage.js';
import { noiseGLSL } from '../shaders.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { planGLSL } from './midnight-plan.js';
import { skinOf } from './midnight-city.js';

const jets = [
  [-11.2, 2.1, 0.8],
  [-6, 4.1, 1.05],
  [0, 5.1, 1.35],
  [6.2, 4, 1.05],
  [11.3, 2.2, 0.8],
];

// Once in a long while no house leaves alone. The whole island goes, with its
// quay, its lamps and everybody on it, and the harbor runs off its roots.
export function isle(w, land) {
  const net = w.models.nets.skyline,
    rng = random(w.seed ^ 0x15e);
  const around = 88,
    down = 13;
  const deep = (x) =>
    0.7 * Math.sin(1.7 * x + 1) +
    0.35 * Math.sin(3.9 * x) +
    jets.reduce(
      (d, [at, more, wide]) => Math.max(d, 1.1 + more * Math.exp(-(((x - at) / (2.6 * wide)) ** 2))),
      1.1,
    );
  const rows = [];
  for (let j = 0; j <= down; j++) {
    const q = j / down,
      row = [];
    for (let i = 0; i < around; i++) {
      const a = (TAU * i) / around,
        v = net.sample(rng, 0.3);
      const x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55 * 15.9,
        z = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8 * 3.0;
      const rough = Math.min(1, 3 * q);
      const near = jets.reduce((p, [at]) => (Math.abs(at - x) < Math.abs(p - x) ? at : p), 99);
      row.push([
        mix(x, near + 0.12 * (x - near), q ** 1.7) + 0.4 * rough * v[0],
        -0.28 - deep(x) * q + 0.5 * rough * v[2],
        0.5 + z * (1 - q ** 2.2) + 0.45 * rough * v[1],
      ]);
    }
    rows.push(row);
  }
  const index = [];
  for (let j = 0; j < down; j++)
    for (let i = 0; i < around; i++) {
      const a = j * around + i,
        b = j * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  const g = surface(rows.flat(2), index).toNonIndexed();
  g.computeVertexNormals();
  const b = new Parts(skinOf(w, uniform(new T.Vector4(60, 0, 0, 0))));
  b.part(g, 0x48425e, 0, 0, 0);
  const root = b.bake(land);

  const lift = (w.uniforms.hoist = uniform(new T.Vector4()));
  const fire = noCull(
    billboards(jets.length, {
      jet: [jets.flatMap(([x, d, wide], i) => [x, -0.9 - d, wide, i]), 4],
    }),
    shader(
      w.uniforms,
      /* glsl */ `
      ${planGLSL}
      attribute vec4 jet;
      uniform vec4 hoist;
      varying vec2 at;
      varying float power;
      void main(){
        float long_=6.5*(.75+.25*power);
        power=hoist.x;
        at=vec2(position.x*1.5,(1.-position.y)*.5*long_);
        vec4 eye=viewMatrix*vec4(jet.x,act.w+jet.y,.6,1.);
        eye.xy+=vec2(position.x*1.5*jet.z*1.9,.5-at.y*jet.z*1.25);
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${noiseGLSL}
      uniform float clock;
      varying vec2 at;
      varying float power;
      void main(){
        float v=at.y/6.5;
        float wind=noise(vec2(at.x*2.,at.y*.9-clock*13.))-.5+.5*(noise(vec2(at.x*5.,at.y*2.-clock*24.))-.5);
        float x=at.x+wind*(.1+.8*v);
        float heat=exp(-sq(x/(.30+.42*smoothstep(0.,.35,v))))*smoothstep(0.,.07,v)*smoothstep(1.,.2,v+.3*wind);
        heat*=power*smoothstep(1.5,1.,abs(at.x));
        vec3 c=mix(vec3(1.,.17,.02),vec3(1.,.55,.12),sat(heat*1.2));
        gl_FragColor=vec4(mix(c,vec3(1.,.90,.70),smoothstep(.6,1.1,heat))*heat*2.2,1.);
      }`,
      additive,
    ),
    18,
  );

  w.scene.add(fire);

  // Water runs off the rim in long threads down to the harbor.
  const falls = noCull(
    new T.PlaneGeometry(1, 1).translate(0, -0.5, 0),
    shader(
      w.uniforms,
      /* glsl */ `
      ${planGLSL}
      varying vec2 at;
      void main(){
        float high=max(.01,act.w-.2);
        at=vec2(position.x*31.6,position.y*high);
        gl_Position=projectionMatrix*viewMatrix*vec4(at.x,act.w-.2+at.y,3.6,1.);
      }`,
      /* glsl */ `
      ${noiseGLSL}
      uniform float clock;
      uniform vec4 hoist;
      varying vec2 at;
      void main(){
        // Seconds since this drop left the rim.
        float s=sqrt(max(0.,-at.y)/2.6),x=at.x+.12*s*sin(at.x*2.+clock);
        float place=noise(vec2(x*.9,3.))+.45*noise(vec2(x*3.1,9.));
        float thread=smoothstep(.72,1.02,place+.10*sin(clock*.5+x));
        float veil=.25+.75*noise(vec2(x*13.,3.2*(s-clock*.95)))+.7*smoothstep(.62,.95,noise(vec2(x*24.,6.*(s-clock))));
        float a=thread*veil*smoothstep(.0,.12,s)*(1.-.17*s);
        vec3 c=mix(vec3(.30,.46,.74),vec3(1.,.60,.28),.5*hoist.x*smoothstep(.5,1.7,s));
        gl_FragColor=vec4(c*a*hoist.y*.85,1.);
      }`,
      { ...additive, side: T.DoubleSide },
    ),
    19,
  );
  w.scene.add(falls);
  // Spray stands where the sea was.
  const spray = scatter(
    w,
    1000,
    /* glsl */ `
    float a=fract(id*.61803),b=fract(id*.75488),c=fract(id*.56984);
    float s=fract(clock*.45+c),q=tau*a;
    p=vec3(cos(q)*(13.+4.*b+1.5*s),.05+(.3+1.4*b)*4.*s*(1.-s),.6+sin(q)*(3.5+4.*b));
    paint=mix(vec3(.45,.58,.80),vec3(1.,.62,.30),.6*hoist.x);
    size=.05;alpha=hoist.z*(1.-s)*.8;`,
    { points: true, order: 19, code: 'uniform vec4 hoist;' },
  );
  // The engines, the water still on the rim, and the spray.
  return (power, wet, foam) => {
    lift.value.set(power, wet, foam, 0);
    const up = w.uniforms.act.value.w > 0.001;
    root.visible = up;
    fire.visible = power > 0.01;
    falls.visible = up;
    spray.visible = foam > 0.01;
  };
}
