// Puffs of steam that feet beat out of the sky. Each stays where in the world it
// was made, so that an animal is seen to leave its steps behind.
import * as T from 'three';
import { noiseGLSL } from './shaders.js';
import { shader } from './world.js';

const count = 40;

const vertex = /* glsl */ `
attribute vec4 spot; // the place, and the size
attribute vec4 puff; // its age from 0 to 1, a number of its own, how flat, the way it is blown
uniform float fore; // how far away they count as being, for what covers them
varying vec2 q;
varying vec3 kind;
void main(){
  q=position.xy;
  kind=puff.xyz;
  vec4 eye=viewMatrix*vec4(spot.xyz,1.);
  float grown=1.-exp(-4.*puff.x);
  eye.xy+=vec2(q.x*(1.+.7*grown)-.55*grown*puff.w,q.y*(1.-.42*puff.z)+.3*grown*(1.-.7*puff.z)+.25*puff.x)*spot.w*(.35+.75*grown);
  gl_Position=puff.x<1.?projectionMatrix*eye:vec4(2.,2.,2.,1.);
  vec4 near=projectionMatrix*vec4(0.,0.,-fore,1.);
  if(puff.x<1.)gl_Position.z=near.z/near.w*gl_Position.w;
}
`;
const fragment = /* glsl */ `
${noiseGLSL}
uniform float clock;
varying vec2 q;
varying vec3 kind;
void main(){
  float n=.6*noise(q*2.6+kind.y*17.)+.4*noise(q*6.+kind.y*31.+.4*clock);
  float d=1.-length(q)-.75*(1.-n)*(.45+.55*kind.x);
  float a=smoothstep(0.,.32,d)*(1.-kind.x)*(1.-kind.x)*smoothstep(0.,.05,kind.x);
  if(a<.01)discard;
  float top=smoothstep(-.7,.6,q.y+.6*(n-.5));
  gl_FragColor=vec4(mix(vec3(.30,.27,.47),vec3(.74,.78,1.),top),mix(.42,.85,kind.z)*a);
}
`;

export function steamPuffs(w, fore) {
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.instanceCount = count;
  const attribute = (name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(4 * count), 4);
    a.setUsage(T.DynamicDrawUsage);
    shape.setAttribute(name, a);
    return a;
  };
  const spot = attribute('spot'),
    puff = attribute('puff'),
    long = new Float32Array(count).fill(1);
  for (let i = 0; i < count; i++) puff.setX(i, 1);
  const mesh = new T.Mesh(
    shape,
    shader({ clock: w.uniforms.clock, fore }, vertex, fragment, { transparent: true, depthWrite: false }),
  );
  mesh.name = 'Steps in the sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7.5;
  mesh.visible = false;
  w.scene.add(mesh);
  let next = 0,
    made = 0;
  const one = (at, size, flat, blown, life) => {
    const i = next;
    next = (next + 1) % count;
    made++;
    spot.setXYZW(i, at.x, at.y, at.z, size);
    puff.setXYZW(i, 0, (0.618 * made) % 1, flat, blown);
    long[i] = life;
  };
  return {
    // A step throws one flat cloud under the foot and one up behind it; a shred
    // is what comes off the animal itself.
    add(at, size, way, shred = false) {
      if (shred) one(at, size, 0.2, way, 1.1);
      else {
        one(at, size, 1, 0, 1.7);
        one(at, 0.6 * size, 0, way, 1.2);
      }
      spot.needsUpdate = puff.needsUpdate = true;
    },
    step(dt) {
      let any = false;
      for (let i = 0; i < count; i++) {
        const age = puff.getX(i);
        if (age >= 1) continue;
        puff.setX(i, Math.min(1, age + dt / long[i]));
        any = true;
      }
      mesh.visible = any;
      if (any) puff.needsUpdate = true;
    },
  };
}
