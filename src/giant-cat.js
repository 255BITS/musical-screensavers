import * as T from 'three';
import { Parts, gold } from './craft.js';
import { garland } from './greens.js';
import { houseCat } from './house-cat.js';
import { noCull, shader, uniform } from './world.js';
import { noiseGLSL } from './shaders.js';
import { mix, smooth } from './random.js';

const { exp, max, sin } = Math;
const size = 5.6;

// The visit in seconds. He comes up behind the hills, sees the smoke run by, and
// strikes it to pieces. A mouse gathers from them; that one ducks, and it is
// the bauble he hits.
export const visit = { rise: 2.6, hold: 9.6, fall: 2.4 };
const strikes = [4.5, 8.4];
export const caught = strikes[0] + 0.1;
// The mouse sits still before him, as mice do, until he has hit the bauble.
export const bolts = strikes[1] + 0.3;

// How far a paw is on its way: lifted, and struck.
function swipe(age) {
  let lift = 0,
    down = 0;
  for (const at of strikes) {
    const here = smooth(at - 0.95, at - 0.25, age) * (1 - smooth(at + 0.6, at + 1.6, age));
    if (here > lift) {
      lift = here;
      down = smooth(at - 0.02, at + 0.17, age) * (1 - 0.5 * smooth(at + 0.5, at + 1.5, age));
    }
  }
  return [lift, down];
}

// The valley is a toy under a tree, and the cat of the house has found it.
export function* giantCat(w) {
  const cat = yield* houseCat(w);
  const stage = new T.Group();
  stage.name = 'Boughs';
  w.scene.add(stage);
  // Boughs of the tree over the valley. They hang above every ordinary view.
  const own = Object.assign(Object.create(w), { scene: stage });
  const b = new Parts(own, w.seed ^ 0x3c1);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++)
      garland(
        b,
        (u) => [
          s * (27 - 13 * u - 2.4 * k),
          21.4 - 4 * u * u + 1.7 * k - 0.9 * sin(3 * u),
          2.5 - 3 * k + 2 * u,
        ],
        20,
        0.95 - 0.12 * k,
        true,
      );
  }
  b.bake();
  const ball = bauble(w);
  stage.add(ball);
  const mist = bank(w);
  stage.add(mist.mesh);

  const paws = [
      [0, 0, 0],
      [0, 0, 0],
    ],
    laid = [1, 1, 0],
    prey = new T.Vector3();
  // `dir` is the side on which the smoke runs, `smoke` where it is.
  return (t, age, dir, x, smoke, wide) => {
    const up = age < 0 ? 0 : smooth(0.5, 2.7, age) * (1 - smooth(11.6, 13.8, age));
    stage.visible = age >= 0;
    cat.group.visible = up > 0;
    if (age < 0) return null;
    const [lift, down] = swipe(age);
    mist.shown.value = up;
    mist.mesh.position.set(x - 9.5 * dir * wide, 6.3, -12.4);
    const hunt = smooth(2.4, 3.6, age) * (1 - smooth(10, 11, age));
    const near = dir > 0 ? 0 : 1;
    const home = [x - 9 * dir * wide, mix(-27, -6.5, up), -13.5];
    // The bauble hangs on his side of the valley, and swings when it is hit.
    const rung = Math.max(0, age - strikes[1] - 0.12);
    ball.position.set(home[0] + 19.4 * dir, 17.6 + thread, -20.5);
    ball.rotation.z = dir * (0.02 * sin(0.9 * t) + 0.34 * sin(2.5 * rung) * exp(-0.42 * rung));
    // One paw lies on the hill; the other one strikes.
    const lay = (s) => [0.95 * s, 2.62 + 0.05 * sin(1.3 * t + s), -1.7];
    // The first blow goes to the smoke, the second to the bauble behind it.
    const goal =
      age < 6.6
        ? [(smoke.x - home[0]) / size, (smoke.y - home[1]) / size - 0.1, (smoke.z - home[2]) / size + 0.06]
        : [3.04 * dir, 4.15, -1.05];
    const high = [goal[0] - 0.75 * dir, goal[1] + 0.95, goal[2] - 0.35],
      low = [goal[0] + 0.12 * dir * down, goal[1], goal[2]];
    paws[1 - near] = lay(-dir);
    paws[near] = lay(dir).map((v, i) => mix(v, mix(high[i], low[i], down), lift));
    const blink = max(0, 1 - Math.abs(((t + 1.3) % 4.7) - 0.12) / 0.12) * (1 - lift);
    laid[near] = 1 - smooth(0, 0.35, lift);
    laid[1 - near] = 1;
    laid[2] = w.camera.position.z + 20;
    prey.copy(smoke);
    cat.sit(t, {
      x: home[0],
      y: home[1],
      z: home[2],
      size,
      back: -dir,
      prey,
      paws,
      laid,
      eyes: (0.86 + 0.14 * hunt) * (1 - blink),
      pupil: 0.25 + 0.65 * hunt + 0.1 * sin(3 * t) * hunt,
      ears: -0.1 * hunt + 0.75 * lift * down * (1 - smooth(strikes[0] + 0.6, strikes[0] + 1.4, age)),
      stretch: 0.4 * hunt + 0.6 * lift,
    });
    // The mouse ducks when the paw comes down again.
    const duck = age - strikes[1] + 0.45;
    return { up, duck: duck > 0 && duck < 1.7 ? sin((Math.PI * duck) / 1.7) : 0 };
  };
}

// Mist lies in the wood where he leans on it, warm from the windows below.
function bank(w) {
  const shown = uniform(0);
  const mesh = noCull(
    new T.PlaneGeometry(25, 6.4),
    shader(
      { clock: w.uniforms.clock, shown },
      /* glsl */ `
      varying vec2 at;
      void main(){at=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      /* glsl */ `
      ${noiseGLSL}
      uniform float clock,shown;
      varying vec2 at;
      void main(){
        float n=.65*noise(at*vec2(.42,.8)+vec2(.09*clock,0.))+.35*noise(at*vec2(1.1,1.7)-vec2(.13*clock,.05*clock));
        float top=1.-smoothstep(-.9,.9,at.y-2.6*(n-.35));
        float a=top*smoothstep(-3.1,-1.2,at.y)*(1.-smoothstep(7.,12.2,abs(at.x)))*(.7+.5*n);
        gl_FragColor=vec4(mix(vec3(.33,.17,.22),vec3(.23,.17,.33),smoothstep(-2.2,1.2,at.y)),min(a,.96)*shown);
      }`,
      { transparent: true, depthWrite: false },
    ),
    6,
  );
  return { mesh, shown };
}

const thread = 9;
// A ball of thin glass on a thread. It holds the sky, the lit windows and the
// snow, small and bent. It turns about the upper end of the thread.
function bauble(w) {
  const group = new T.Group();
  const cap = new Parts(Object.assign(Object.create(w), { scene: group }), 7);
  cap.cyl(gold, 0, 2.62 - thread, 0, 0.6, 0.75, null, 20);
  cap.ring(gold, 0, 3.25 - thread, 0, 0.38, 0.1);
  cap.rod(gold, [0, 3.6 - thread, 0], [0, 9, 0], 0.05, 5);
  cap.bake();
  const mesh = noCull(
    new T.SphereGeometry(2.5, 64, 40),
    shader(
      { clock: w.uniforms.clock, tint: uniform(new T.Color(0xb80d22)) },
      /* glsl */ `
      varying vec3 at,norm;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);at=p.xyz;norm=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
      /* glsl */ `
      ${noiseGLSL}
      uniform vec3 tint;uniform float clock;
      varying vec3 at,norm;
      void main(){
        vec3 v=normalize(cameraPosition-at),n=normalize(norm),r=reflect(-v,n);
        float edge=pow(1.-max(0.,dot(n,v)),3.);
        vec3 c=mix(vec3(.30,.20,.34),vec3(.05,.08,.26),smoothstep(-.05,.6,r.y));
        c=mix(c,vec3(.42,.40,.62),smoothstep(-.08,-.3,r.y));
        // A row of small houses, and the lamps of the tree above.
        float a=atan(r.x,r.z)*9.,house=abs(fract(a)-.5);
        float roof=step(r.y,.02+.13*(.5-house))*step(-.12,r.y);
        c=mix(c,vec3(.09,.05,.08),roof);
        vec2 pane=vec2(house*1.4,(r.y+.055)*5.);
        c+=vec3(1.,.55,.16)*2.2*smoothstep(.2,.1,max(abs(pane.x),abs(pane.y)));
        vec2 g=vec2(atan(r.x,r.z)*3.4,r.y*5.),o=fract(g)-.5;
        c+=vec3(1.,.72,.36)*smoothstep(.16,.05,length(o))*step(.45,r.y)*step(.35,hash21(floor(g)))*1.6;
        c=tint*(.35+2.1*c)+c*(.16+.7*edge);
        c+=vec3(1.,.93,.82)*pow(max(0.,dot(r,normalize(vec3(-.45,.65,.6)))),90.)*2.2;
        c+=tint*.5*pow(max(0.,dot(n,normalize(vec3(.5,-.7,.4)))),2.);
        gl_FragColor=vec4(c,1.);
      }`,
    ),
    3,
  );
  mesh.position.y = -thread;
  group.add(mesh);
  return group;
}
