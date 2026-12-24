import * as T from 'three';
import { uniform } from '../world.js';
import { scatter } from './stage.js';
import { inscribe, readable, wordsGLSL } from './words.js';

// Stars behind the hole are bent into the name. Its images of them are drawn out
// along arcs about the shadow, swing round it until they stand in letters, each of
// its own brightness and never quite still, and at the end wind on and fall in.
const middle = 2.28; // how far from the middle of the hole the line stands
const count = 1000;

// The faint glow of the stars too many and too small to tell apart, on the sky.
export const starsGLSL = /* glsl */ `
${wordsGLSL}
uniform float wordsEm;
// across: the ray's miss of the hole, to the right and up as we see it.
vec3 starWords(vec3 across){
  if(wordsTake.z<=0.)return vec3(0.);
  float b=length(across.xy),a=atan(across.x,across.y);
  vec2 p=vec2(a*${middle.toFixed(2)}/wordsEm+.5*wordsBox.x,(b-${middle.toFixed(2)})/wordsEm+.3);
  if(abs(p.y-.3)>.5*wordsBox.y+.5||abs(a)>2.5)return vec3(0.);
  float near=smoothstep(-.1,.04,words(p).d);
  return mix(dye[1],dye[2],.6)*near*(.06+.12*noise(p*7.+vec2(.3*clock,salt)))*wordsTake.z*sq(wordsTake.x)*(1.-wordsTake.y);
}
`;

// dark(starting): whether the sky over the hole is free of the gas.
export function starry(w, dark) {
  const u = w.uniforms;
  u.wordsEm = uniform(0.36);
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    right = new T.Vector3(),
    above = new T.Vector3();
  const at = (a, r, out) =>
    out
      .copy(right)
      .multiplyScalar(r * Math.sin(a))
      .addScaledVector(above, r * Math.cos(a));
  const words = inscribe(w, 'pulsar', {
    rows: 2,
    seen() {
      const starting = u.wordsTake.value.z <= 0;
      if (!dark(starting)) return 0;
      w.camera.updateMatrixWorld();
      right.setFromMatrixColumn(w.camera.matrixWorld, 0);
      above.setFromMatrixColumn(w.camera.matrixWorld, 1);
      const half = (0.5 * words.box.x * u.wordsEm.value) / middle;
      // A long line comes down the sides of the hole, where it is read with a tilted head.
      if (half > 1.45) return 0;
      at(-half, middle, from);
      at(half, middle, to);
      return readable(w.camera, from, to, up.copy(above).multiplyScalar(u.wordsEm.value));
    },
  });
  const stars = scatter(
    w,
    count,
    /* glsl */ `
    // As many stars as the letters have room for, evenly along the pen's way.
    float keep=min(${count}.,62.*wordsBox.x);
    vec4 home=wordsHome(int(min((id+.5)/keep,1.)*2047.));
    float h=hash21(vec2(id*.731+salt,3.7)),k=hash21(vec2(id*1.93,3.7)),m=hash21(vec2(id*3.17+5.,3.7));
    // Each swings in from its own side of the hole, the first to be written first.
    float come=smoothstep(0.,1.,sat((wordsTake.x*1.5-home.z*.5-.35*k)/.65)),gone=wordsTake.y*wordsTake.y;
    float raw=1.-come,side=h<.5?-1.:1.;
    vec2 q=home.xy+.028*vec2(sin(clock*(.6+1.3*h)+40.*k),cos(clock*(.7+1.1*k)+40.*m));
    float a=(q.x-.5*wordsBox.x)*wordsEm/${middle.toFixed(2)};
    float b=${middle.toFixed(2)}+(q.y-.3)*wordsEm;
    a+=side*raw*raw*(1.+2.2*m)+gone*(1.2+1.5*m);
    b+=raw*(k-.45)*1.3;
    b*=1.-.42*gone;
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 high=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    // Well behind the hole, where all that flies about it passes in front of them.
    p=cameraPosition+((right*sin(a)+high*cos(a))*b-cameraPosition)*1.3;
    float bright=m*m*m;
    size=id<keep?wordsEm*(.062+.2*bright):0.;
    angle=-a;
    shape=vec2(1.2+4.*raw+2.5*gone+1.1*h*h*h,1.);
    float twinkle=.82+.18*sin(clock*(1.5+2.*k)+60.*h);
    paint=mix(vec3(.72,.84,1.),vec3(1.,.82,.58),smoothstep(.55,.95,k));
    paint=mix(paint,dye[2],.18)*(.85+.8*bright);
    alpha=wordsTake.z*(1.-smoothstep(.7,1.,gone))*(.4+.6*bright)*twinkle*smoothstep(0.,.25,come)
      *(1.+.6*wordsCrest(home.x,1.));
  `,
    {
      code: wordsGLSL + 'uniform float wordsEm;',
      order: 2,
      fragment: /* glsl */ `
      float r2=dot(st,st);
      gl_FragColor=vec4(paint,alpha*(exp(-r2*11.)+.12*exp(-r2*3.))*smoothstep(1.,.7,r2));
    `,
    },
  );
  stars.visible = false;
  w.updates.push(() => {
    u.wordsEm.value = Math.min(0.46, (2.7 * middle) / Math.max(1, words.box.x), 1.05 / words.box.y);
    stars.visible = u.wordsTake.value.z > 0;
  });
}
