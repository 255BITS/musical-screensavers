import * as T from 'three';
import { noCull, shader, uniform, billboards } from '../../world.js';
import { stageGLSL } from '../stage.js';

// How balls become cumulus. First every ball is drawn as the front and the back
// of a crumpled sphere, keeping the nearest: a relief of the whole sky. Then that
// relief is lit from the sun: it marches a few steps toward it for the shadow,
// looks at its own blurred copies for the hollows, and lets light through where
// the cloud is thin. A third small picture holds the shafts of light.
const flat = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';

// A tile of crumpled cloud: billows on billows (r), the same finer (g), wisps (b).
const crumple = /* glsl */ `
  precision highp float;
  varying vec2 st;
  float rnd(vec2 p,float n){p=mod(p,n);vec3 v=fract(vec3(p.xyx)*.1031+n*.017);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
  float cells(vec2 p,float n){
    p*=n;
    vec2 i=floor(p),f=p-i;
    float best=2.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 g=vec2(x,y),o=vec2(rnd(i+g,n),rnd(i+g+61.,n));
      vec2 d=g+.15+.7*o-f;
      best=min(best,dot(d,d));
    }
    return 1.-min(1.,best*1.05);
  }
  float value(vec2 p,float n){
    p*=n;
    vec2 i=floor(p),f=p-i;
    f=f*f*(3.-2.*f);
    return mix(mix(rnd(i,n),rnd(i+vec2(1,0),n),f.x),mix(rnd(i+vec2(0,1),n),rnd(i+1.,n),f.x),f.y);
  }
  void main(){
    float wisp=0.,a=.5;
    for(int k=0;k<6;k++){wisp+=a*value(st,exp2(float(k)+2.));a*=.55;}
    vec2 p=st+.03*vec2(value(st+.31,8.),value(st+.77,8.));
    float r=.5*cells(p,4.)+.28*cells(p+.37,9.)+.15*cells(p+.71,19.)+.07*cells(p+.13,41.);
    float g=.5*cells(p+.5,11.)+.3*cells(p+.2,23.)+.2*cells(p+.9,47.);
    gl_FragColor=vec4(r,g,wisp,1.);
  }
`;

const puffVertex = /* glsl */ `
  ${stageGLSL}
  in vec4 seat;
  in vec4 trait;   // seed, warmth, size class, distance
  uniform vec4 thump;
  uniform vec4 frame;   // half width, half height, -, height of the middle
  varying vec2 st;
  varying vec2 grain;
  varying vec3 ball;   // depth, radius, warmth
  void main(){
    int id=gl_InstanceID;
    vec4 a=texelFetch(neuralA,fieldCell(field1,id&2047),0);
    vec4 b=texelFetch(neuralB,fieldCell(field3,(id*43)&1023),0);
    float r=seat.w;
    vec3 p=seat.xyz;
    // The learned tide pushes the billows about. Small ones follow a voice each,
    // and a strong beat runs through the whole cloud as a swelling.
    float live=1.-trait.w;
    p.xy+=r*live*(.16*a.xy+.1*vec2(sin(.4*swift+6.*trait.x),cos(.33*swift+9.*trait.x)));
    float front=length(p.xy-thump.xy)-1.5*thump.z;
    r*=1.+live*(.1*b.x+.1*trait.z*spectrum[id%12]+.3*thump.w*exp(-front*front*40.)*exp(-1.7*thump.z));
    st=position.xy;
    grain=vec2(fract(trait.x*17.3),fract(trait.x*61.7))+.011*swift*vec2(.6+a.z,b.y);
    ball=vec3(p.z+2.,r,trait.y);
    gl_Position=r<.0015?vec4(9.,9.,0.,1.):vec4((p.xy-vec2(0.,frame.w)+position.xy*r*1.16)/frame.xy,0.,1.);
  }
`;
const puffFragment = /* glsl */ `
  uniform sampler2D crumpled;
  varying vec2 st;
  varying vec2 grain;
  varying vec3 ball;
  void main(){
    vec2 p=st*1.16;
    float d=dot(p,p),r=ball.y;
    vec4 n=texture(crumpled,grain+p*(.045+.42*r));
    float f=texture(crumpled,grain.yx+p*(.03+1.25*r)).g;
    float skin=(n.r-.62)*1.05+(f-.6)*.22;
    float lump=1.-d+skin*(.32+.75*d);
    if(lump<=0.)discard;
    float up=r*sqrt(lump);
    gl_FragColor=vec4(ball.x+up,4.-ball.x+up,ball.z*min(1.,lump*1.6),min(1.,lump*2.));
  }
`;

const shade = /* glsl */ `
  uniform sampler2D relief,crumpled;
  uniform vec4 frame;
  uniform vec2 grid;
  uniform vec4 sun;         // place, height of the light over the picture, silver
  uniform vec3 sunTint,skyTint,groundTint,emberTint,hazeTint;
  uniform vec4 eyes[4];
  uniform vec4 folds[24];   // short strokes, in pairs of points
  uniform vec2 foldInk[24]; // width, depth
  uniform float clock,haze;
  varying vec2 st;
  float sq2(float x){return x*x;}
  float near(vec2 p,vec4 s){vec2 d=s.zw-s.xy,v=p-s.xy;return length(v-d*clamp(dot(v,d)/max(dot(d,d),1e-6),0.,1.));}
  void main(){
    vec2 q=(st*2.-1.)*frame.xy+vec2(0.,frame.w);
    // Wisps: the edge of the relief is read a little off its place.
    vec2 wisp=texture(crumpled,q*.55+vec2(.004*clock,0.)).bg-vec2(.55,.62);
    vec2 uv=st+wisp*.012/frame.xy;
    vec4 h=texture(relief,uv);
    float thick=max(0.,h.x+h.y-4.);
    // Frayed where it is thin, solid where it is deep.
    float fray=h.a+1.1*wisp.x*(1.-h.a);
    float a=1.-(1.-smoothstep(.04,.8,fray))*exp(-7.*thick);
    a*=smoothstep(0.,.12,h.a);
    // Vapour hangs about it.
    float mist=.3*smoothstep(.12,.95,textureLod(relief,uv+wisp*.05,3.6).a+.5*wisp.x);
    if(a<.004&&mist<.004){gl_FragColor=vec4(0.);return;}
    vec2 e=1.4*grid;
    float f=h.x;
    // Neighbours beyond the rim are far below. They may tilt the slope, not break it.
    float lo=f-.05;
    float gx=max(texture(relief,uv+vec2(e.x,0.)).x,lo)-max(texture(relief,uv-vec2(e.x,0.)).x,lo);
    float gy=max(texture(relief,uv+vec2(0.,e.y)).x,lo)-max(texture(relief,uv-vec2(0.,e.y)).x,lo);
    vec2 w=5.*grid;
    lo=f-.16;
    float wx=max(textureLod(relief,uv+vec2(w.x,0.),1.6).x,lo)-max(textureLod(relief,uv-vec2(w.x,0.),1.6).x,lo);
    float wy=max(textureLod(relief,uv+vec2(0.,w.y),1.6).x,lo)-max(textureLod(relief,uv-vec2(0.,w.y),1.6).x,lo);
    // The body as a whole, so that a cloud has a bright side and a dark belly.
    vec2 b=17.*grid;
    lo=f-.4;
    float bx=max(textureLod(relief,uv+vec2(b.x,0.),3.4).x,lo)-max(textureLod(relief,uv-vec2(b.x,0.),3.4).x,lo);
    float by=max(textureLod(relief,uv+vec2(0.,b.y),3.4).x,lo)-max(textureLod(relief,uv-vec2(0.,b.y),3.4).x,lo);
    vec2 slope=.2*vec2(gx,gy)/(4.*e*frame.xy)+.55*vec2(wx,wy)/(4.*w*frame.xy)+.8*vec2(bx,by)/(4.*b*frame.xy);
    vec3 normal=normalize(vec3(-slope,1.));
    vec2 toSun=sun.xy-q;
    float far=length(toSun);
    vec3 light=normalize(vec3(toSun/max(far,.05),sun.z));
    // March to the sun.
    float dark=0.,s=.014;
    for(int i=0;i<9;i++){
      vec2 at=uv+light.xy*s/(2.*frame.xy);
      float over=textureLod(relief,at,float(i)*.42).x-(f+light.z*s*.9);
      dark+=smoothstep(0.,.05+.35*s,over)*(i<4?.3:.42);
      s*=1.56;
    }
    // Hollows: lower than the neighbourhood.
    float hollow=clamp((textureLod(relief,uv,3.).x-f)*7.,0.,1.)*.55+clamp((textureLod(relief,uv,4.6).x-f)*3.4,0.,1.)*.6;
    float facing=clamp((dot(normal,light)+.12)/1.12,0.,1.);
    // Light that has bounced about inside keeps the shadows soft and pale.
    float direct=facing*exp(-1.55*dark)+.16*exp(-.4*dark);
    float up=.5+.5*normal.y;
    vec3 c=sunTint*direct+mix(groundTint,skyTint,up)*(1.-.62*min(1.,hollow));
    // Silver lining.
    float thin=exp(-15.*thick)+.35*exp(-5.*thick);
    float toward=exp(-1.5*far);
    c+=sunTint*thin*(.22+sun.w*toward)*exp(-.5*dark);
    // Eyes and folds are hollows full of blue shade.
    float dent=0.,glint=0.;
    vec2 wob=q+wisp*.02;
    float wavy=texture(crumpled,q*1.7).b;
    for(int i=0;i<24;i++){
      if(foldInk[i].y<=0.)break;
      float d=near(wob,folds[i])/(foldInk[i].x*(.75+1.1*wavy));
      dent=max(dent,foldInk[i].y*exp(-d*d));
    }
    for(int i=0;i<4;i++){
      if(eyes[i].z<=0.)continue;
      vec2 d=(wob-eyes[i].xy)/eyes[i].z;
      d.y/=max(.12,eyes[i].w);
      float r=length(d);
      // A hollow under a brow.
      dent=max(dent,(1.-smoothstep(.3,1.45,r))*(1.05+.2*d.y));
      glint+=.55*exp(-9.*dot(d-vec2(.3,.4),d-vec2(.3,.4)))*step(.5,eyes[i].w)+.2*exp(-8.*sq2(r-1.5))*step(0.,d.y);
    }
    c=mix(c,c*vec3(.36,.42,.58),clamp(dent,0.,1.));
    c+=sunTint*.8*min(1.,glint);
    // Warm breath.
    c=mix(c,emberTint*(.35+1.1*direct),min(.92,h.z));
    float air=haze*smoothstep(-.02,-.62,q.y);
    c=mix(c,hazeTint,air);
    vec3 vapour=mix(sunTint*.75+skyTint*.35,hazeTint,air);
    gl_FragColor=vec4(c*a+vapour*mist*(1.-a),a+mist*(1.-a));
  }
`;

const shafts = /* glsl */ `
  uniform sampler2D relief;
  uniform vec4 frame;   // half width, half height, -, height of the middle
  uniform vec4 sun;
  varying vec2 st;
  void main(){
    vec2 to=((sun.xy-vec2(0.,frame.w))/frame.xy*.5+.5-st);
    float sum=0.,all=0.,w=1.;
    for(int i=0;i<18;i++){
      vec2 p=st+to*(float(i)+.5)/18.;
      sum+=w*(1.-smoothstep(.1,.8,textureLod(relief,p,3.6).a));
      all+=w;
      w*=.97;
    }
    gl_FragColor=vec4(vec3(sum/all),1.);
  }
`;

function screen(scale) {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  target.scale = scale;
  return target;
}

export function skylight(w, sky, trait) {
  const u = w.uniforms;
  const tile = new T.WebGLRenderTarget(512, 512, { depthBuffer: false, stencilBuffer: false });
  Object.assign(tile.texture, {
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const relief = screen(1),
    lit = screen(1),
    rays = screen(0.25);
  relief.texture.minFilter = T.LinearMipmapLinearFilter;
  relief.texture.generateMipmaps = true;
  Object.assign(u, {
    crumpled: uniform(tile.texture),
    relief: uniform(relief.texture),
    clouds: uniform(lit.texture),
    rays: uniform(rays.texture),
    grid: uniform(new T.Vector2()),
  });
  const max = {
    transparent: true,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    depthTest: false,
    depthWrite: false,
  };
  const quads = billboards(trait.length / 4, {});
  const live = Object.entries({ seat: sky, trait }).map(([name, data]) => {
    const list = new T.InstancedBufferAttribute(data, 4);
    list.setUsage(T.DynamicDrawUsage);
    quads.setAttribute(name, list);
    return list;
  });
  const plate = new T.PlaneGeometry(2, 2),
    camera = new T.Camera();
  const pass = (mesh) => {
    const scene = new T.Scene();
    scene.add(mesh);
    return scene;
  };
  const still = { depthTest: false, depthWrite: false };
  const passes = {
    tile: pass(noCull(plate, shader(u, flat, crumple, still))),
    relief: pass(noCull(quads, shader(u, puffVertex, puffFragment, max))),
    lit: pass(noCull(plate, shader(u, flat, shade, still))),
    rays: pass(noCull(plate, shader(u, flat, shafts, still))),
  };
  w.offstage = Object.values(passes);
  const clear = new T.Color();
  let baked = false;
  w.prepass = (renderer, width, height) => {
    const rows = Math.min(810, Math.max(360, Math.round(height * 0.62))),
      cols = Math.round((rows * width) / height);
    u.grid.value.set(1 / cols, 1 / rows);
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    const paint = (target, scene) => {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    };
    if (!baked) paint(tile, passes.tile);
    baked = true;
    for (const list of live) list.needsUpdate = true;
    for (const target of [relief, lit, rays])
      target.setSize(Math.ceil(cols * target.scale), Math.ceil(rows * target.scale));
    paint(relief, passes.relief);
    paint(lit, passes.lit);
    paint(rays, passes.rays);
    renderer.setClearColor(clear, alpha);
  };
  const { dispose } = w;
  w.dispose = () => {
    for (const target of [tile, relief, lit, rays]) target.dispose();
    for (const { children } of Object.values(passes)) {
      children[0].geometry.dispose();
      children[0].material.dispose();
    }
    dispose?.call(w);
  };
}
