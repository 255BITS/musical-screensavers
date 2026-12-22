import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { inkwork, wide, tall } from './tessera-ink.js';
import { chords, each, even, high, outlines, tiles } from './tessera-tiles.js';

// Every pair of animals grows out of plain diamonds in eight steps. For each step
// one layer holds: the distance to the shared edge (+ in A, - in B), a rounded
// height, and which of the neighboring copies this place belongs to.
export const steps = 9;
const size = [320, 256];

const measure = /* glsl */ `
  uniform vec4 outline[${4 * each}];   // two points in each
  vec2 corner(int i){vec4 v=outline[i>>1];return (i&1)==0?v.xy:v.zw;}
  // Signed distance, and the integral of 1/r^3 along the outline: its inverse
  // root is a distance without creases, so a tile swells like a cushion.
  vec2 look(vec2 p,int first){
    float near=9.,sum=0.;
    bool within=false;
    vec2 a=corner(first+${4 * each - 1});
    for(int i=0;i<${4 * each};i++){
      vec2 b=corner(first+i),e=b-a,v=p-a;
      float l=max(length(e),1e-5);
      vec2 f=e/l;
      float t=dot(v,f),q=v.x*f.y-v.y*f.x;
      vec2 g=v-f*clamp(t,0.,l);
      near=min(near,dot(g,g));
      float q2=max(q*q,1e-5);
      sum+=(t/sqrt(t*t+q2)-(t-l)/sqrt((t-l)*(t-l)+q2))/q2;
      if((a.y>p.y)!=(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)within=!within;
      a=b;
    }
    near=sqrt(near);
    float round=inversesqrt(max(.5*sum,1e-4));
    return vec2(within?near:-near,mix(near,round,smoothstep(.0,.04,near)));
  }
  varying vec2 st;
  void main(){
    vec2 p=st*vec2(2.,${2 * high});
    vec4 best=vec4(-9.,0.,-9.,0.);
    vec2 code=vec2(0.);
    for(int k=0;k<4;k++){
      vec2 n=vec2(k&1,k>>1);
      vec2 a=look(p-n*vec2(2.,${2 * high}),0);
      if(a.x>best.x){best.xy=a;code.x=float(k);}
      vec2 c=(floor(st-.5)+n)*vec2(2.,${2 * high})+vec2(1.,${high});
      vec2 b=look(p-c,${4 * each});
      if(b.x>best.z){best.zw=b;code.y=float(k);}
    }
    bool own=best.x>best.z;
    gl_FragColor=vec4(own?max(best.x,0.):-max(best.z,0.),own?best.y:best.w,code.x+4.*code.y,1.);
  }
`;

export function* bake(w, order) {
  const target = new T.WebGLArrayRenderTarget(...size, order.length * steps, {
    type: T.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  Object.assign(target.texture, {
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
  });
  const bytes = new Uint8Array(4 * wide * tall * order.length);
  const inks = new T.DataArrayTexture(bytes, wide, tall, order.length);
  Object.assign(inks, {
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    generateMipmaps: true,
    needsUpdate: true,
  });
  let drawn = 0,
    work = null;
  const draw = () => {
    work ??= inkwork(order[drawn]);
    const { done, value } = work.next();
    if (!done) return;
    bytes.set(value, 4 * wide * tall * drawn);
    inks.addLayerUpdate(drawn++);
    inks.needsUpdate = true;
    work = null;
  };
  while (!drawn) {
    yield;
    draw();
  }
  yield;
  inks.clearLayerUpdates();
  w.uniforms.shapes = uniform(target.texture);
  w.uniforms.inks = uniform(inks);

  const shapes = order.map((name) => outlines(tiles[name]).map((side) => side.map(even)));
  const outline = new Float32Array(16 * each);
  const material = shader(
    { outline: uniform(outline) },
    'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    measure,
    { depthTest: false, depthWrite: false }
  );
  const scene = new T.Scene(),
    camera = new T.Camera();
  scene.add(noCull(new T.PlaneGeometry(2, 2), material));
  w.offstage = [scene];
  let done = 0;
  const { generate, dispose } = w;
  // The first pair fully grown at once, everything else while it plays.
  w.generate = function (renderer) {
    if (done && drawn < order.length) draw();
    if (done < order.length * steps) {
      const before = renderer.getRenderTarget();
      const step = steps - 1 - (done % steps),
        grown = step / (steps - 1);
      shapes[Math.floor(done / steps)].forEach((side, s) =>
        side.forEach((edge, e) =>
          edge.forEach((p, i) => {
            const c = chords[e][i];
            const k = 2 * ((4 * s + e) * each + i);
            outline[k] = c[0] + grown * (p[0] - c[0]);
            outline[k + 1] = c[1] + grown * (p[1] - c[1]);
          })
        )
      );
      renderer.setRenderTarget(target, done - (done % steps) + step);
      renderer.render(scene, camera);
      done++;
      renderer.setRenderTarget(before);
    }
    generate.call(this, renderer);
  };
  w.dispose = () => {
    target.dispose();
    inks.dispose();
    material.dispose();
    dispose?.call(w);
  };
  return () => Math.min(drawn, Math.floor(done / steps));
}
