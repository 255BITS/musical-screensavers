import * as T from 'three';
import { random } from '../random.js';
import { additive, billboards, noCull, shader } from '../world.js';
import { fieldsGLSL } from '../neural.js';

// Everything the reindeer leave behind. All three kinds are rings of marks:
// a new one replaces the oldest.
function marks(count, width, fields) {
  const g = billboards(count, {});
  const out = fields.map((name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(count * width).fill(-99), width);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  });
  return [g, ...out];
}
const flat = { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true };

// Snow from the village sticks to their hooves and melts on the cloth.
export function hoofprints(w, count = 220) {
  const [g, spot, foot] = marks(count, 4, ['spot', 'foot']);
  const mesh = noCull(
    g,
    shader(
      { clock: w.uniforms.clock },
      /* glsl */ `
attribute vec4 spot,foot; // place and time; heading and size
uniform float clock;
varying vec2 st;
varying float power;
void main(){
  float c=cos(foot.x),s=sin(foot.x),age=clock-spot.w;
  vec2 q=mat2(c,-s,s,c)*(position.xy*vec2(1.,.82))*foot.y;
  st=position.xy;
  power=smoothstep(0.,.08,age)*(1.-smoothstep(3.5,9.,age));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(spot.xyz+vec3(q.x,0.,q.y),1.);
}`,
      /* glsl */ `
varying vec2 st;
varying float power;
void main(){
  // Two halves with a gap between them, pointed in front.
  vec2 p=vec2(st.x,abs(st.y));
  float d=length((p-vec2(-.02,.36-.12*p.x))*vec2(1.,2.5-.5*p.x))-.72;
  float a=smoothstep(.1,-.12,d)*power;
  gl_FragColor=vec4(vec3(.86,.93,1.)*.95,a*.85);
}`,
      flat
    ),
    0
  );
  let next = 0;
  return {
    mesh,
    press(x, y, z, heading, size, t) {
      spot.array.set([x, y, z, t], 4 * next);
      foot.array.set([heading, size, 0, 0], 4 * next);
      spot.needsUpdate = foot.needsUpdate = true;
      next = (next + 1) % count;
    },
  };
}

// The soft dark spot under each of them.
export function blots(count) {
  const [g, spot] = marks(count, 4, ['spot']);
  const mesh = noCull(
    g,
    shader(
      {},
      /* glsl */ `
attribute vec4 spot; // place, and how dark
varying vec3 fade;
void main(){
  float wide=1.+.5*(1.-spot.w);
  fade=vec3(position.xy,max(0.,spot.w));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(spot.xyz+vec3(position.x*2.3,0.,position.y*1.7)*wide,1.);
}`,
      /* glsl */ `
varying vec3 fade;
void main(){
  gl_FragColor=vec4(.01,.004,.004,.78*fade.z*pow(max(0.,1.-dot(fade.xy,fade.xy)),1.4));
}`,
      flat
    ),
    0
  );
  return {
    mesh,
    set(i, x, y, z, dark) {
      spot.array.set([x, y, z, dark], 4 * i);
      spot.needsUpdate = true;
    },
  };
}

// Snow off their coats on the way to the carousel, lit by the lamps.
export function wake(w, count = 1500) {
  const [g, from] = marks(count, 4, ['from']);
  const rng = random(w.seed ^ 0x71aa);
  const mesh = noCull(
    g,
    shader(
      w.uniforms,
      /* glsl */ `
${fieldsGLSL}
uniform float clock;
uniform int streamerRow;
attribute vec4 from;
varying vec2 st;
varying vec3 ink;
void main(){
  ivec2 cell=fieldCell(streamerRow,gl_InstanceID);
  vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
  float age=clock-from.w,life=2.6+.7*b.x;
  vec3 p=from.xyz+vec3(a.x,a.y+.25,a.z)*(.07+.11*age)-vec3(0.,.09*age*age,0.);
  float power=smoothstep(0.,.1,age)*(1.-smoothstep(.25*life,life,age));
  power*=.35+.65*pow(.5+.5*sin(clock*(3.+2.*b.y)+float(gl_InstanceID)),2.);
  st=position.xy;
  ink=mix(vec3(1.,.62,.24),vec3(.75,.88,1.),smoothstep(-.3,.5,a.w))*power*1.25;
  vec4 eye=modelViewMatrix*vec4(p,1.);
  eye.xy+=st*(.028+.012*b.z)*length(modelMatrix[0].xyz)*step(.001,power);
  gl_Position=projectionMatrix*eye;
}`,
      /* glsl */ `
varying vec2 st;
varying vec3 ink;
void main(){
  float d=dot(st,st);
  gl_FragColor=vec4(ink*exp(-6.*d)*max(0.,1.-d),1.);
}`,
      additive
    ),
    7
  );
  let next = 0;
  w.scene.add(mesh);
  return {
    mesh,
    shed({ x, y, z }, n, spread, t) {
      for (let k = 0; k < n; k++) {
        from.array.set(
          [x + spread * (rng() - 0.5), y + spread * (rng() - 0.6), z + spread * (rng() - 0.5), t],
          4 * next
        );
        next = (next + 1) % count;
      }
      from.needsUpdate = true;
    },
  };
}
