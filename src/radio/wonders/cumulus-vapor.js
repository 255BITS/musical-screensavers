import * as T from 'three';
import { noCull, shader, uniform, billboards } from '../../world.js';
import { stageGLSL } from '../stage.js';

// Wool and clouds are one material. Every puff adds its thickness and the way it
// faces to two pictures, the front ones counting most. Then the whole is lit from
// the sun behind it: thin places let the light through, thick ones keep it out.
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
  in vec4 seat;    // place and radius
  in vec4 trait;   // seed, how dark, on the hill or in the sky, how loose
  in vec4 lay;     // how far in front of its body, size of the body, how much of it, how curly
  uniform vec4 thump;
  varying vec2 st;
  varying vec2 grain;
  varying vec4 kind;   // dark, hill, loose, weight
  varying vec4 depth;
  void main(){
    int id=gl_InstanceID;
    vec4 a=texelFetch(neuralA,fieldCell(field1,id&2047),0);
    vec4 b=texelFetch(neuralB,fieldCell(field3,(id*43)&1023),0);
    float r=seat.w,loose=trait.w;
    vec3 p=seat.xyz;
    // The learned tide pushes the billows about, and a beat runs through the flock.
    p.xy+=r*loose*(.22*a.xy+.14*vec2(sin(.4*swift+6.*trait.x),cos(.33*swift+9.*trait.x)));
    float front=length(p.xy-thump.xy)-3.4*thump.z;
    r*=1.+loose*(.1*b.x+.16*spectrum[id%12]*trait.x)+(.06+.12*loose)*thump.w*exp(-front*front*2.)*exp(-1.3*thump.z);
    st=position.xy;
    grain=vec2(fract(trait.x*17.3),fract(trait.x*61.7))+.009*swift*loose*vec2(.6+a.z,b.y);
    vec4 eye=viewMatrix*vec4(p,1.);
    kind=vec4(trait.yz,loose,exp(5.*lay.x+.5*min(1.5,p.z+8.)));
    depth=vec4(p.z+8.,r/max(.01,lay.y),lay.zw);
    eye.xy+=position.xy*r*mix(1.18,1.5,loose);
    gl_Position=r<.004?vec4(9.,9.,0.,1.):projectionMatrix*eye;
  }
`;
const puffFragment = /* glsl */ `
  layout(location=1) out highp vec4 bulk;
  uniform sampler2D crumpled;
  varying vec2 st;
  varying vec2 grain;
  varying vec4 kind;
  varying vec4 depth;
  void main(){
    float loose=kind.z;
    vec2 p=st*mix(1.18,1.5,loose);
    float d=dot(p,p);
    vec4 n=texture(crumpled,grain+p*.105);
    float f=texture(crumpled,grain.yx+p*(.16+.16*loose)).g;
    float skin=(n.r-.6)*1.1+(f-.6)*.35;
    vec2 roll=vec2(0.);
    if(depth.w>.02){
      // A lock of wool winds up like a snail.
      float r=sqrt(d)+.001,a=atan(p.y,p.x)*(grain.x>.5?1.:-1.)-7.5*r+6.3*grain.y;
      float on=depth.w*smoothstep(.05,.4,r)*smoothstep(1.25,.7,r);
      skin+=.3*on*cos(a);
      roll=-.7*on*sin(a)*p/r;
    }
    float lump=1.-d*mix(1.,.74,loose)+skin*mix(.7,.95,loose);
    lump*=1.-smoothstep(1.,mix(1.39,2.25,loose),d);
    if(lump<=0.)discard;
    float up=sqrt(min(1.4,lump));
    float thick=mix(smoothstep(0.,.42,lump)*1.35,lump*lump*1.25,loose);
    thick*=depth.z;
    vec3 way=normalize(vec3(p+roll,.55+up));
    float weight=thick*kind.w*exp(4.*up*depth.y);
    gl_FragColor=vec4(way.xy*weight,weight*kind.x,weight);
    bulk=vec4(thick,weight*kind.y,weight*depth.x,weight*(.5+skin));
  }
`;

const shade = /* glsl */ `
  uniform sampler2D facing,bulk,crumpled;
  uniform vec4 frame,sunAt,flash;
  uniform vec3 sunTint,skyTint,groundTint,hazeTint;
  uniform vec4 eyes[2];     // place on the picture, size, how open
  uniform vec4 lids[2];     // how the head is tilted, how narrow the eye looks, its outer side
  uniform vec4 nostrils[2]; // place on the picture, size, how much
  uniform vec3 zenithTint,middleTint;
  uniform float night;
  uniform vec4 gale;        // x: the storm that is coming
  uniform float clock,haze,aspect;
  varying vec2 st;
  void main(){
    vec2 q=vec2((st.x*2.-1.)*aspect,st.y*2.-1.),unit=vec2(.5/aspect,.5);
    vec3 far=texture(crumpled,q*.42+vec2(.003*clock,0.)).rgb;
    vec3 fine=texture(crumpled,q*1.35-vec2(.005*clock,.0)).rgb;
    vec2 wisp=vec2(far.b-.5,fine.b-.5);
    // The rim is read a little off its place, so it frays.
    float near=textureLod(bulk,st,1.).x;
    float rim=exp(-.7*near);
    vec2 uv=st+(.05*wisp+.018*wisp.yx)*unit*(.25+rim);
    vec4 m=textureLod(bulk,uv,0.),n=texture(facing,uv);
    // Four looks, or one would see the squares of the small picture.
    vec2 off=.022*unit;
    float veil=.25*(textureLod(bulk,st+.12*wisp*unit+off,3.5).x+textureLod(bulk,st+.12*wisp*unit-off,3.5).x
      +textureLod(bulk,st+.12*wisp*unit+vec2(off.x,-off.y),3.5).x+textureLod(bulk,st+.12*wisp*unit-vec2(off.x,-off.y),3.5).x);
    if(m.x+veil<.004){gl_FragColor=vec4(0.);return;}
    float w=max(1e-5,n.w);
    vec2 way=n.xy/w;
    float dark=clamp(n.z/w,0.,2.),bump=m.w/w-.5,depth=m.z/w;
    float t=max(0.,m.x-.5*rim*(1.-fine.b)*(1.-.6*smoothstep(.3,1.6,m.x)));
    float a=1.-exp(-2.3*t);
    // Vapor hangs about it.
    float mist=.2*(1.-exp(-1.1*veil))*smoothstep(.2,.75,far.b);
    vec2 to=sunAt.xy-q;
    float away=length(to);
    vec2 dir=to/max(.04,away);
    // What the light has to go through on its way.
    float block=0.,s=.018;
    for(int i=0;i<8;i++){
      block+=textureLod(bulk,uv+dir*s*unit,.6+.55*float(i)).x*(i<3?.16:.3);
      s*=1.55;
    }
    float open=exp(-.36*block);
    float body=textureLod(bulk,uv,3.2).x,deep=textureLod(bulk,uv,5.2).x;
    float lit=clamp(.45+.8*dot(way,dir)+.5*bump,0.,1.);
    lit=lit*lit*(3.-2.*lit);
    float up=clamp(.5+.62*way.y+.2*bump,0.,1.);
    float glow=exp(-1.15*away);
    // Light that got in anywhere spreads: even the heart of a cloud is not grey.
    vec3 c=sunTint*(lit*(.34+.72*open)+.16*open+.12);
    c+=mix(groundTint,skyTint,up)*(1.2-.3*(1.-exp(-.3*deep)));
    // The silver lining: thin at the rim, with the sun behind it.
    float thin=exp(-1.05*m.x)+.35*exp(-.55*body);
    c+=sunTint*thin*(.3+sunAt.w*1.1*glow)*(.35+.65*open);
    // Farther in than the lining, the edges glow like a lampshade.
    c+=sunTint*exp(-.3*body)*(.22+.5*glow)*(.4+.6*open);
    c*=1.+.5*bump;
    vec3 storm=c*vec3(.2,.225,.3)*(.55+1.1*lit+.9*bump)+sunTint*thin*.8*(.4+glow);
    // Every cloud and every fleece turns with the weather.
    dark=min(1.,dark+.95*gale.x);
    c=mix(c,storm,dark);
    // Lightning stays inside.
    float bolt=flash.w*exp(-5.*length(q-flash.xy-.5*wisp))*(.2+far.r)*smoothstep(.2,1.,dark);
    c+=vec3(.72,.8,1.25)*bolt*exp(-.12*body);
    float front=min(nostrils[0].w,nostrils[1].w);
    if(front>.01){
      // From the front a nose like a soft Y, and the corners of a smile.
      vec2 d=(q-.5*(nostrils[0].xy+nostrils[1].xy))/nostrils[0].z+.3*wisp;
      d=mat2(lids[0].x,-lids[0].y,lids[0].y,lids[0].x)*d;
      float soft=.5*exp(-1.4*d.x*d.x)*smoothstep(-3.,-2.2,d.y)*smoothstep(.2,-.4,d.y);
      soft+=.2*exp(-2.6*pow(d.y+3.1-.17*d.x*d.x,2.))*smoothstep(3.6,2.2,abs(d.x));
      c*=1.-front*soft;
    }
    for(int i=0;i<2;i++){
      vec4 n=nostrils[i];
      if(n.w>0.){
        vec2 d=(q-n.xy)/n.z+.25*wisp;
        d=mat2(lids[0].x,-lids[0].y,lids[0].y,lids[0].x)*d;
        c*=1.-.62*n.w*exp(-1.6*dot(d*vec2(1.,1.7),d*vec2(1.,1.7)));
      }
      vec4 e=eyes[i],l=lids[i];
      if(e.z<=0.)continue;
      // Its eyes are gaps in the cloud with the sky in them, stars and all.
      vec2 d=mat2(l.x,-l.y,l.y,l.x)*(q-e.xy)/e.z+.1*wisp;
      d.x/=l.z;
      if(dot(d,d)>5.)continue;
      float arch=sqrt(max(0.,1.-d.x*d.x)),px=3./(e.z*float(textureSize(bulk,0).y));
      float low=-.82*arch,high=mix(low+.12,.95*arch,e.w);
      float gap=smoothstep(-px,px,d.y-low)*smoothstep(px,-px,d.y-high)*step(abs(d.x),1.);
      vec3 sky=mix(middleTint*.5,zenithTint*.16,smoothstep(-.95,.15,d.y));
      vec2 g=d-vec2(.3*sign(sunAt.x-q.x),.36);
      sky+=(sunTint*1.3+.3)*smoothstep(.3,.17,length(g))+(skyTint+.12)*.8*smoothstep(.17,.08,length(d-vec2(-.34*sign(sunAt.x-q.x),-.4)));
      // The shade it lies in, then the sky, then the lashes.
      c*=1.-.3*e.w*exp(-.9*dot(d,d));
      c=mix(c,sky,gap);
      float lash=smoothstep(.17+px,.17-px,abs(d.y-high-.05)+.12*abs(d.x))*smoothstep(1.12,.95,abs(d.x));
      c=mix(c,vec3(.03,.025,.05)+.05*zenithTint,.9*lash);
    }
    float air=haze*smoothstep(-2.2,-7.5,depth);
    c=mix(c,hazeTint*.92,air);
    vec3 vapor=sunTint*(.55+.8*glow)+skyTint*.35;
    vapor=mix(vapor,vapor*.35,dark);
    gl_FragColor=vec4(c*a+vapor*mist*(1.-a),a+mist*(1.-a));
  }
`;

const shafts = /* glsl */ `
  uniform sampler2D bulk;
  uniform vec4 sunAt;
  uniform float aspect;
  varying vec2 st;
  void main(){
    vec2 to=vec2(sunAt.x/aspect,sunAt.y)*.5+.5-st;
    float sum=0.,all=0.,w=1.;
    for(int i=0;i<16;i++){
      sum+=w*exp(-1.4*textureLod(bulk,st+to*(float(i)+.5)/16.,3.2).x);
      all+=w;
      w*=.96;
    }
    gl_FragColor=vec4(vec3(sum/all),1.);
  }
`;

// The lit clouds are laid into the scene twice: behind the hill, and on it.
const laid = (hill) => /* glsl */ `
  uniform sampler2D clouds,facing,bulk;
  varying vec2 st;
  void main(){
    vec4 c=texture(clouds,st);
    float on=smoothstep(.3,.6,textureLod(bulk,st,0.).y/max(1e-5,texture(facing,st).w));
    gl_FragColor=c*${hill ? 'on' : '(1.-on)'};
  }
`;

function screen(scale, count = 1) {
  const target = new T.WebGLRenderTarget(1, 1, {
    count,
    type: T.HalfFloatType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  target.scale = scale;
  return target;
}

export function vapor(w, seats, traits, lays) {
  const u = w.uniforms;
  const tile = new T.WebGLRenderTarget(512, 512, { depthBuffer: false, stencilBuffer: false });
  Object.assign(tile.texture, {
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const heap = screen(1, 2),
    lit = screen(1),
    rays = screen(0.25);
  Object.assign(heap.textures[1], { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true });
  Object.assign(u, {
    crumpled: uniform(tile.texture),
    facing: uniform(heap.textures[0]),
    bulk: uniform(heap.textures[1]),
    clouds: uniform(lit.texture),
    rays: uniform(rays.texture),
    sunAt: uniform(new T.Vector4()),
  });
  const quads = billboards(seats.length / 4, {});
  const live = [
    ['seat', seats, 4],
    ['trait', traits, 4],
    ['lay', lays, 4],
  ].map(([name, data, size]) => {
    const list = new T.InstancedBufferAttribute(data, size);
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
  const plain = { depthTest: false, depthWrite: false };
  const add = {
    ...plain,
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
  };
  const passes = {
    tile: pass(noCull(plate, shader(u, flat, crumple, plain))),
    heap: pass(noCull(quads, shader(u, puffVertex, puffFragment, add))),
    lit: pass(noCull(plate, shader(u, flat, shade, plain))),
    rays: pass(noCull(plate, shader(u, flat, shafts, plain))),
  };
  w.offstage = Object.values(passes);
  const over = { ...add, blendDst: T.OneMinusSrcAlphaFactor };
  w.scene.add(noCull(plate, shader(u, flat, laid(false), over), -50));
  w.scene.add(noCull(plate, shader(u, flat, laid(true), over), -10));

  // Faces and legs have left their depth in the picture. The shading of the
  // player would draw their outlines on the wool before them.
  const wipe = shader(
    u,
    'void main(){gl_Position=vec4(position.xy,1.,1.);}',
    'void main(){gl_FragColor=vec4(0.);}',
    { transparent: true, colorWrite: false, depthFunc: T.AlwaysDepth },
  );
  w.scene.add(noCull(plate, wipe, 2));

  const clear = new T.Color(),
    sun = new T.Vector3();
  let baked = false;
  w.prepass = (renderer, width, height) => {
    const rows = Math.min(864, Math.max(360, Math.round(height * 0.66))),
      cols = Math.round((rows * width) / height);
    // Where the sun is on the picture.
    sun.copy(u.toSun.value).transformDirection(w.camera.matrixWorldInverse);
    const k = -w.camera.projectionMatrix.elements[5] / Math.min(-0.05, sun.z);
    u.sunAt.value.set(sun.x * k, sun.y * k, 0, u.silver.value);
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    const paint = (target, scene, eye = camera) => {
      renderer.setRenderTarget(target);
      renderer.render(scene, eye);
    };
    if (!baked) paint(tile, passes.tile);
    baked = true;
    for (const list of live) list.needsUpdate = true;
    for (const target of [heap, lit, rays])
      target.setSize(Math.ceil(cols * target.scale), Math.ceil(rows * target.scale));
    paint(heap, passes.heap, w.camera);
    paint(lit, passes.lit);
    paint(rays, passes.rays);
    renderer.setClearColor(clear, alpha);
  };
  const { dispose } = w;
  w.dispose = () => {
    for (const target of [tile, heap, lit, rays]) target.dispose();
    for (const { children } of Object.values(passes))
      for (const { geometry, material } of children) {
        geometry.dispose();
        material.dispose();
      }
    dispose?.call(w);
  };
}
