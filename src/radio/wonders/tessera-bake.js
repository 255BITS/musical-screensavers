import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { inkwork, wide, tall } from './tessera-ink.js';
import { formTall, formWide, formwork } from './tessera-forms.js';
import { each, even, high, outlines, tiles } from './tessera-tiles.js';

// For each pair of animals one layer holds: the distance to the shared edge (+ in A, - in B), a rounded
// height, and which of the neighboring copies this place belongs to.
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
  const target = new T.WebGLArrayRenderTarget(...size, order.length, {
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
  const layers = (x, y, format, type, Data, k) => {
    const map = new T.DataArrayTexture(new Data(k * x * y * order.length), x, y, order.length);
    Object.assign(map, { format, type, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    map.needsUpdate = true;
    return map;
  };
  const inks = layers(wide, tall, T.RGBAFormat, T.UnsignedByteType, Uint8Array, 4),
    formInks = layers(formWide, formTall, T.RGBAFormat, T.UnsignedByteType, Uint8Array, 4),
    forms = layers(formWide / 2, formTall / 2, T.RedFormat, T.HalfFloatType, Uint16Array, 1);
  for (const map of [inks, formInks])
    Object.assign(map, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true });
  Object.assign(inks, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping });
  const put = (map, layer, data) => {
    map.image.data.set(data, data.length * layer);
    map.addLayerUpdate(layer);
    map.needsUpdate = true;
  };
  // Two forms are there from the start: the one we follow, and the first giant.
  const drawn = { tiles: 0, forms: 0 };
  let work = null;
  const draw = () => {
    const form = drawn.forms < Math.min(order.length, drawn.tiles + 1);
    const layer = form ? drawn.forms : drawn.tiles;
    work ??= (form ? formwork : inkwork)(order[layer]);
    const { done, value } = work.next();
    if (!done) return;
    if (form) {
      put(forms, layer, value.edge);
      put(formInks, layer, value.ink);
    } else put(inks, layer, value);
    drawn[form ? 'forms' : 'tiles']++;
    work = null;
  };
  while (drawn.forms < 2) {
    yield;
    draw();
  }
  yield;
  for (const map of [inks, forms, formInks]) map.clearLayerUpdates();
  Object.assign(w.uniforms, {
    shapes: uniform(target.texture),
    inks: uniform(inks),
    forms: uniform(forms),
    formInks: uniform(formInks),
  });

  const shapes = order.map((name) => outlines(tiles[name]).map((side) => side.map(even)));
  const outline = new Float32Array(16 * each);
  const material = shader(
    { outline: uniform(outline) },
    'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    measure,
    { depthTest: false, depthWrite: false },
  );
  const scene = new T.Scene(),
    camera = new T.Camera();
  scene.add(noCull(new T.PlaneGeometry(2, 2), material));
  w.offstage = [scene];
  let done = 0;
  const { generate, dispose } = w;
  w.generate = function (renderer) {
    if (done && drawn.tiles < order.length) draw();
    if (done < order.length) {
      const before = renderer.getRenderTarget();
      shapes[done].forEach((side, s) =>
        side.forEach((edge, e) => outline.set(edge.flat(), 2 * (4 * s + e) * each)),
      );
      renderer.setRenderTarget(target, done++);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
    }
    generate.call(this, renderer);
  };
  w.dispose = () => {
    target.dispose();
    for (const map of [inks, forms, formInks]) map.dispose();
    material.dispose();
    dispose?.call(w);
  };
  // Can the wall of this animal be shown, and the next one in it?
  return (i) => Math.min(drawn.tiles, done) > i && drawn.forms > (i + 1) % order.length;
}
