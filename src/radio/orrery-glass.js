import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';

// The machine is all thin bright edges, and every one of them shows its steps. So what is
// solid is drawn into a picture of its own with several samples to a pixel. Light far brighter
// than the screen would drown the darker samples at an edge, so it is squeezed under one
// first and let out again after they are averaged. Its root is kept, in ten bits, so that
// the darkest shades have the most steps. Mist and glow are soft already and are
// drawn over it in the scene, which gets the depth too.
export const squeezeGLSL = /* glsl */ `
vec4 squeezed(vec3 c){c=max(c,vec3(0.));return vec4(sqrt(c/(1.+max(max(c.r,c.g),c.b))),1.);}
`;

export function glass(w) {
  const stage = new T.Scene();
  const target = new T.WebGLRenderTarget(1, 1, {
    type: 'UNSIGNED_INT_2_10_10_10_REV',
    internalFormat: 'RGB10_A2',
    format: T.RGBAFormat,
    samples: 2,
    depthBuffer: true,
    stencilBuffer: false,
    generateMipmaps: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  w.uniforms.tall = uniform(1080);
  const uniforms = { picture: uniform(target.texture), deep: uniform(target.depthTexture) };
  w.scene.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        uniforms,
        /* glsl */ `void main(){gl_Position=vec4(position.xy,0.,1.);}`,
        /* glsl */ `
        uniform highp sampler2D picture,deep;
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          vec3 c=texelFetch(picture,p,0).rgb;
          c*=c;
          gl_FragColor=vec4(c/max(.004,1.-max(max(c.r,c.g),c.b)),1.);
          gl_FragDepth=texelFetch(deep,p,0).r;
        }`,
        { depthFunc: T.AlwaysDepth },
      ),
      -100,
    ),
  );
  w.offstage = [stage];
  w.prepass = (renderer, width, height) => {
    target.setSize(width, height);
    w.uniforms.tall.value = height;
    const saved = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(stage, w.camera);
    } finally {
      renderer.setRenderTarget(saved);
    }
  };
  const { dispose } = w;
  w.dispose = function () {
    dispose?.call(this);
    target.depthTexture.dispose();
    target.dispose();
  };
  return stage;
}
