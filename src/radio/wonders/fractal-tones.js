import * as T from 'three';
import { noCull, shader, uniform } from '../../world.js';
import { screenVertex } from '../../shaders.js';

// The hue of the light and the brightness of each skin, as slow averages of what the
// network paints. A hue taken straight from a picture jumps when the picture passes
// through grey; here every change of light takes its time.
// Four pixels: the pure hues of the two skins, then their mean colors.
const slow = 1.6; // seconds

export class Tones {
  constructor({ skins, melt }) {
    const target = () =>
      new T.WebGLRenderTarget(4, 1, {
        type: T.HalfFloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
      });
    this.kept = [target(), target()];
    this.uniform = uniform(this.kept[0].texture);
    this.material = shader(
      { skins, melt, before: uniform(this.kept[1].texture), keep: uniform(0) },
      screenVertex,
      /* glsl */ `
      precision highp float;
      uniform sampler2D skins[4];
      uniform float melt[2];
      uniform highp sampler2D before;
      uniform float keep;
      vec3 mean(sampler2D a,sampler2D b,float k){
        return mix(textureLod(a,vec2(.5),7.),textureLod(b,vec2(.5),7.),k).rgb;
      }
      void main(){
        int i=int(gl_FragCoord.x);
        vec3 c=(i&1)==0?mean(skins[0],skins[1],melt[0]):mean(skins[2],skins[3],melt[1]);
        if(i<2){
          c*=c;
          c=max(vec3(.004),c-.92*min(c.r,min(c.g,c.b)));
          c/=max(.006,max(c.r,max(c.g,c.b)));
        }
        // How light a skin is has to be known sooner: by a mean of long ago a skin that has
        // just turned black would be lit as if it were still a bright one, and vanish.
        gl_FragColor=vec4(mix(c,texelFetch(before,ivec2(i,0),0).rgb,i<2?keep:keep*keep*keep*keep),1.);
      }`,
      { depthTest: false, depthWrite: false },
    );
    this.camera = new T.Camera();
    this.quad = noCull(new T.PlaneGeometry(2, 2), this.material);
    this.stage = new T.Scene();
    this.stage.add(this.quad);
    this.last = null;
  }
  paint(renderer, time) {
    const { kept, material, last } = this,
      gone = last === null ? Infinity : Math.max(0, time - last);
    if (!gone) return;
    this.last = time;
    material.uniforms.before.value = kept[0].texture;
    material.uniforms.keep.value = Math.exp(-gone / slow);
    const saved = renderer.getRenderTarget();
    renderer.setRenderTarget(kept[1]);
    renderer.render(this.stage, this.camera);
    renderer.setRenderTarget(saved);
    kept.reverse();
    this.uniform.value = kept[0].texture;
  }
  dispose() {
    for (const t of this.kept) t.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
