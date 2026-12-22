// What the tricks with solid things in them share.

// The two pictures melted into a few soft lights, for the air in a room:
// dark and rich, never the grey that two mixed pictures tend to.
export function haze(kit) {
  const { T } = kit;
  const linear = { minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const rough = kit.buffer(32, 18, linear),
    soft = kit.buffer(32, 18, linear);
  const melt = kit.pass(`void main(){
    vec3 c=vec3(0.);
    for(int i=0;i<16;i++){
      vec2 o=(vec2(float(i&3),float(i>>2))-1.5)*.045;
      c+=mix(was(st+o),will(st+o),ramp(0.,1.,1.8*q-.4+.6*hand*(st.x-.5)));
    }
    gl_FragColor=vec4(c/16.,1.);
  }`);
  const soften = kit.pass(
    `uniform sampler2D source;
    void main(){
      vec3 c=vec3(0.);float sum=0.;
      for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){
        float w=exp(-.14*float(i*i+j*j));
        c+=w*textureLod(source,clamp(st+vec2(float(i),float(j))*vec2(.05,.07),0.,1.),0.).rgb;sum+=w;
      }
      c/=sum;float l=luma(c);
      gl_FragColor=vec4(max(vec3(0.),l+1.5*(c-l))*.62,1.);
    }`,
    { source: { value: rough.texture } },
  );
  return {
    map: { value: soft.texture },
    draw() {
      melt(rough);
      soften(soft);
    },
  };
}

// An empty room with two slow shafts of light in it. `away` is 0 while the
// old picture, or the new one, still hangs in front of it.
export function room(kit, uniforms, glow = 1) {
  return kit.pass(
    `uniform sampler2D haze;
    uniform float away;
    void main(){
      vec2 p=plane(st);
      float s=dot(p,vec2(.86*hand,.5))+.3*(q-.5);
      float shaft=gauss((s+.1)*2.2)*.6+gauss((s-.85)*5.)*.35+gauss((s+.95)*4.)*.25;
      shaft*=.75+.25*noise(vec2(s*9.,age*.4))+.3*pulse.x;
      vec3 air=${glow.toFixed(2)}*textureLod(haze,st,0.).rgb*(.6+1.7*shaft*ramp(-1.3,1.,p.y))*(1.-.12*dot(p,p));
      air+=(hash21(gl_FragCoord.xy)-.5)/200.;
      vec3 c=q<.5?was(st):will(st);
      gl_FragColor=vec4(mix(c,air,ramp(0.,.12,away)),1.);
    }`,
    uniforms,
  );
}

// A picture of the size of the frame with depth and smooth edges. It is large,
// and only one trick plays at a time, so those of one engine share it. The tiny
// rehearsals have one of their own, or they would shrink it, and to build it
// again takes a tenth of a second or two in the middle of the show.
const shared = new WeakMap(),
  tiny = new WeakMap();
function deepOf({ T, u, buffer }, width, height) {
  const samples = width * height > 5e6 ? 2 : 4,
    keep = height < 32 ? tiny : shared;
  let deep = keep.get(u);
  if (!deep) {
    deep = buffer(width, height, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: true,
      samples,
    });
    keep.set(u, deep);
  } else if (deep.width !== width || deep.height !== height) {
    deep.samples = samples;
    deep.setSize(width, height);
  }
  return deep;
}
// Make it before the first trick needs it.
export const reserve = (kit, width, height) => kit.renderer.initRenderTarget(deepOf(kit, width, height));
export function stage(kit) {
  const map = { value: null };
  const show = kit.pass(
    `uniform sampler2D map;
    void main(){gl_FragColor=vec4(textureLod(map,st,0.).rgb,1.);}`,
    { map },
  );
  return {
    show,
    open({ width, height }) {
      const deep = deepOf(kit, width, height);
      map.value = deep.texture;
      return deep;
    },
  };
}
