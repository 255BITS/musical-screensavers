import * as T from 'three';
import { stageGLSL, backdrop } from '../stage.js';
import { noCull, shader, billboards, additive } from '../../world.js';
import { sizes } from './stairs-stone.js';

// A parallel projection along (azimuth, elevation) with the point at in the
// middle and half units of height above it. The whole set is deep: reach.
export function look(w, u, at, az, el, half, slide, deep) {
  const { camera } = w;
  const dir = u.gaze.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  u.sight.value.copy(dir);
  const back = 45 * deep;
  w.look([at.x + back * dir.x, at.y + back * dir.y, at.z + back * dir.z], [at.x, at.y, at.z], 16);
  const tall = Math.max(half, (half * 1.28) / camera.aspect),
    wide = tall * camera.aspect;
  const [x, y] = slide.map((v) => v * half);
  camera.projectionMatrix.makeOrthographic(x - wide, x + wide, y + tall, y - tall, 1, 2 * back);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  w.focus = back;
  w.aperture = 0;
}

// Shadows, the reflection in the sea and the picture itself, smoothed, since
// long straight edges are all there is to see.
export function stage(w, u) {
  const { scene, camera } = w;
  const wide = 2048;
  const shadow = new T.WebGLRenderTarget(wide, wide, { format: T.RedFormat });
  shadow.depthTexture = new T.DepthTexture(wide, wide, T.UnsignedIntType);
  shadow.depthTexture.compareFunction = T.LessEqualCompare;
  shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = T.LinearFilter;
  const options = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const mirror = new T.WebGLRenderTarget(1, 1, options);
  const picture = new T.WebGLRenderTarget(1, 1, { ...options, samples: 4 });
  u.shade.value = shadow.depthTexture;
  u.mirrorImage.value = mirror.texture;
  u.picture.value = picture.texture;
  const light = new T.OrthographicCamera(-11.5, 11.5, 11.5, -11.5, 1, 60);
  light.layers.set(3);
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const clear = new T.Color(),
    aim = new T.Vector3();
  const frame = u.frame.value;
  w.prepass = (renderer, width, height) => {
    const saved = renderer.getRenderTarget(),
      background = scene.background,
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const mask = camera.layers.mask;
    scene.background = null;
    renderer.setClearColor(0, 0);
    const { shade, mirrorImage } = u;
    try {
      aim.set(0.4, 5.2 + u.hover.value, 0.4);
      light.position.copy(aim).addScaledVector(u.sunDir.value, 28);
      light.lookAt(aim);
      light.updateMatrixWorld();
      u.toShade.value.copy(bias).multiply(light.projectionMatrix).multiply(light.matrixWorldInverse);
      // A picture cannot be read while it is painted.
      shade.value = mirrorImage.value = null;
      renderer.setRenderTarget(shadow);
      renderer.render(scene, light);
      shade.value = shadow.depthTexture;

      // Everything is turned upside down where it stands.
      mirror.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      frame.set(2 / mirror.width, 2 / mirror.height, width / height, 0);
      u.mirrored.value = 1;
      u.gaze.value.y *= -1;
      camera.layers.set(1);
      renderer.setRenderTarget(mirror);
      renderer.render(scene, camera);
      u.mirrored.value = 0;
      u.gaze.value.y *= -1;
      mirrorImage.value = mirror.texture;

      // At 4K the steps are fine enough for half the samples.
      const samples = width > 2600 ? 2 : 4;
      if (picture.samples !== samples) {
        picture.dispose();
        picture.samples = samples;
      }
      picture.setSize(width, height);
      frame.set(2 / width, 2 / height, width / height, 0);
      camera.layers.enable(2);
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
    } finally {
      camera.layers.mask = mask;
      scene.background = background;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(saved);
    }
  };
  backdrop(
    w,
    'uniform sampler2D picture;vec3 sky(vec3 ray,vec2 xy){return texelFetch(picture,ivec2(gl_FragCoord.xy),0).rgb;}',
  );
  const { generate } = w;
  // The first shadow is read before it is painted, so it has to exist.
  w.generate = (renderer) => {
    generate?.call(w, renderer);
    renderer.initRenderTarget(shadow);
  };
  w.dispose = () => [shadow, mirror, picture].forEach((target) => target.dispose());
}

// A soft round glow around every lamp, at our size and at the great one. The
// first three lamps are those the mothers carry.
export function halos(u, own, list) {
  const all = [0, 1].flatMap((great) => list.map((l) => [...l, great]));
  const mesh = billboards(all.length, {
    lampAt: [all.flatMap((l) => l.slice(0, 4)), 4],
    cue: [all.flatMap((l) => [l[4], l[5]]), 2],
  });
  const material = shader(
    { ...u, ...own },
    /* glsl */ `
    attribute vec4 lampAt;
    attribute vec2 cue;
    uniform mat4 place[${sizes}];
    uniform vec4 rank[${sizes}],lantern[3];
    uniform mat3 tilt;
    uniform vec3 pivot,gaze,sight;
    uniform float hover,lampPower,great,pane;
    uniform vec4 tone;
    varying vec2 st;
    varying float power;
    void main(){
      st=position.xy;
      gl_Position=vec4(0.,0.,-9.,1.);
      power=0.;
      if(cue.y>great)return;
      int at=cue.y>.5?int(great+.5):0;
      vec3 p=lampAt.xyz;
      power=lampAt.w*rank[at].w;
      if(cue.x<0.){
        vec4 l=lantern[int(-cue.x-.5)];
        p=l.xyz;power=1.3*l.w*step(.5,l.w);
      }else if(cue.x<2.)p=tilt*(p-pivot)+pivot+vec3(0.,hover,0.);
      power*=lampPower*(.75+.5*tone.y);
      p=(place[at]*vec4(p+gaze*.35,1.)).xyz;
      vec2 q=p.xz-sight.xz*(p.y/sight.y);
      if(cue.y>.5&&max(abs(q.x),abs(q.y))<pane)power=0.;
      vec4 eye=viewMatrix*vec4(p,1.);
      eye.xy+=st*.95*length(place[at][0].xyz);
      gl_Position=projectionMatrix*eye;
    }`,
    /* glsl */ `
    uniform vec3 lampColor;
    varying vec2 st;
    varying float power;
    void main(){
      float r=length(st);
      gl_FragColor=vec4(lampColor*power*(.5*exp(-9.*r)+.16*exp(-3.6*r))*smoothstep(1.,.6,r),1.);
    }`,
    additive,
  );
  return noCull(mesh, material, 5);
}

// The bubbles that they breathe in on the moon.
export const glassFragment = /* glsl */ `
${stageGLSL}
uniform vec3 gaze,sunDir,sunColor;
uniform float mirrored;
varying vec3 facing;
varying vec3 site;
void main(){
  vec3 n=normalize(facing);
  float back=dot(n,gaze);
  if(back<0.)discard;
  float rim=pow(1.-back,3.2);
  float shine=pow(max(0.,dot(n,normalize(gaze+sunDir))),130.);
  float pane=smoothstep(.955,.97,dot(n,normalize(gaze+vec3(-.5,.75,-.1))))*.22;
  gl_FragColor=vec4(vec3(.5,.8,1.)*(.8*rim+.03+pane)+sunColor*shine*2.,1.);
}
`;
