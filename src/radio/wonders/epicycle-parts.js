import * as T from 'three';
import { stageGLSL, additive } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { CIRCLES, POINTS } from './epicycle-math.js';

// Everything on the chart is flat and lies in known layers, so nothing needs a
// depth test: it is painted from the bottom up, and every edge is drawn by its
// distance, which stays smooth at any size.
export const ROW = 256;
export const STRANDS = 7;

// place = where a machine stands (x, y), its scale and the height of its foot.
export const metalGLSL = /* glsl */ `
  uniform vec4 pen,omen;      // the point of light: where it is, how bright
  // A dark workshop with a tall warm window on one side and a cool one opposite.
  vec3 room(vec3 r){
    float warm=smoothstep(.34,.7,r.y*.75-r.x*.62)*smoothstep(1.35,.55,r.y-r.x*.3)*(.62+.38*smoothstep(-.03,.03,abs(r.x+.55+.2*r.y)-.05));
    float cool=smoothstep(.25,.75,r.x*.85-r.y*.45);
    vec3 c=mix(vec3(.045,.06,.11),vec3(.26,.3,.4),sat(r.y*.5+.5));
    return c+vec3(2.2,1.6,.92)*warm+vec3(.3,.62,1.25)*cool;
  }
  const vec3 brass=vec3(1.,.63,.25),rose=vec3(1.,.52,.36),steel=vec3(.6,.72,.86);
  // t is the way the tool went round. Light stretches across its lines, which
  // gives turned metal its two bright fans.
  vec3 metal(vec3 n,vec3 t,vec3 v,vec3 at,vec3 tint,float polish){
    vec3 r=reflect(-v,n);
    vec3 c=tint*tint*room(r)*mix(.2,.5,polish);
    float wide=mix(.34,.14,polish);
    vec3 h=normalize(normalize(vec3(-.55,.72,.62))+v);
    c+=tint*vec3(1.5,1.2,.8)*exp(-sq(dot(h,t)/wide))*pow(sat(dot(n,h)),7.);
    h=normalize(normalize(vec3(.8,-.3,.55))+v);
    c+=tint*vec3(.3,.55,1.1)*exp(-sq(dot(h,t)/wide))*pow(sat(dot(n,h)),5.);
    vec3 d=pen.xyz-at;
    float far=dot(d,d);
    h=normalize(d/sqrt(far+1e-5)+v);
    c+=tint*mix(vec3(1.,.8,.5),dye[2],.4)*pen.w*(.5*exp(-sq(dot(h,t)/.3))+.12)/(.05+3.*far);
    return c;
  }
`;

const partVert = /* glsl */ `
  uniform highp sampler2D links;
  uniform vec4 place;
  uniform float row,fade,sunk;
  varying vec3 at;
  varying vec2 q;
  varying vec3 local;               // radius of this place, share of the band, height
  flat varying vec4 ring;           // R, angle, half width of the band, index
  flat varying float part,show,grow;
  float bandOf(float R){return min(.011+.052*pow(R,.8),.36*R);}
  void main(){
    int i=gl_InstanceID;
    vec4 a=texelFetch(links,ivec2(i,int(row)*2),0),b=texelFetch(links,ivec2(i,int(row)*2+1),0);
    float R=a.z,w=b.z==400.?.03:bandOf(R);
    ring=vec4(R,a.w,w,b.z);
    part=position.z; show=b.y*fade; grow=b.w;
    vec2 p;
    if(part<.5){
      float r=mix(max(0.,R-1.9*w),R+1.75*w,position.y);
      p=r*vec2(cos(position.x),sin(position.x));
    }else if(part<1.5){
      // The arm, from the middle of one circle to the rim.
      p=turn(a.w)*vec2(mix(-w,R+w,position.x),(position.y-.5)*3.2*w);
    }else p=(position.xy-.5)*2.*(part<2.5?1.9*w:R);
    q=p;
    float z=b.x;
    at=vec3(place.xy+(a.xy+p)*place.z,place.w+z*place.z);
    #ifdef SHADOW
    // Lamps high on the left: the higher a wheel, the farther and softer its shadow.
    at.xy+=vec2(.62,-.78)*z*place.z;
    at.z=place.w+.001*place.z;
    #endif
    local=vec3(z,0.,0.);
    bool rod=b.z==400.&&(part<.5||part>2.5);
    gl_Position=show>.003&&R>1e-5&&!rod?projectionMatrix*viewMatrix*vec4(at,1.):vec4(0.,0.,9.,1.);
  }
`;
const partFrag = /* glsl */ `
  varying vec3 at;
  varying vec2 q;
  varying vec3 local;
  flat varying vec4 ring;
  flat varying float part,show,grow;
  float armAt(vec2 p,float R,float w){
    float x=clamp(p.x/R,0.,1.);
    float half_=w*mix(.62,.34,x);
    float d=max(abs(p.y)-half_,max(-p.x,p.x-R));
    // Cut away to save weight.
    float slot=max(abs(p.y)-half_*.42,abs(x-.5)*R-.33*R);
    return R>.09?max(d,-slot):d;
  }
  #ifdef SHADOW
  void main(){
    float R=ring.x,w=ring.z,soft=.012+.17*local.x,d;
    if(part<.5)d=abs(length(q)-R)-w;
    else if(part<1.5&&ring.w<499.)d=armAt(q*turn(ring.y),R,w);
    else discard;
    gl_FragColor=vec4(0.,.0,.004,show*.62*smoothstep(soft,-soft,d)/(1.+7.*local.x*local.x)*sat(w/soft*1.6));
  }
  #else
  void main(){
    float R=ring.x,w=ring.z;
    float aa=max(max(length(dFdx(q)),length(dFdy(q))),1e-6);
    vec3 v=normalize(cameraPosition-at);
    vec2 slide=-v.xy/max(v.z,.3);
    float r=length(q),turned=atan(q.y,q.x),a=turned-ring.y;
    vec2 er=q/max(r,1e-6);
    vec3 along=vec3(-er.y,er.x,0.);
    int voice=int(mod(ring.w,12.));
    float loud=lightBand(voice),kick=pluck[voice];
    float kind=mod(ring.w,3.);
    vec3 tint=kind<.5?brass:kind<1.5?mix(brass,rose,.6):mix(brass,steel,.75);
    vec3 enamel=dye[int(mod(ring.w+1.,3.))];
    vec4 c;
    if(part<.5){
      float teeth=floor(R*86.)+9.,pitch=tau*R/teeth;
      float tooth=.34*w*clamp(cos(a*teeth)*2.4,-1.,1.)*smoothstep(2.2,5.,pitch/aa);
      float outer=R+.9*w+tooth,inner=R-w;
      float top=max(r-outer,inner-r);
      float side=top,h=.9*w+.004;
      for(int i=1;i<4;i++){
        float s=length(q+slide*h*float(i)*.3333);
        side=min(side,max(s-outer,inner-s));
      }
      float cover=sat(.5-top/aa),wall=sat(.5-side/aa);
      if(max(cover,wall)<=0.)discard;
      float x=(r-R)/w;
      vec4 grain=fieldAt(neuralA,field3,8,vec2(a*3.,r*7.)+ring.w*1.7);
      float lines=(noise(vec2(r/w*34.,ring.w))-.5)*smoothstep(4.,14.,w/aa);
      // Two rounded edges, a sunk channel of enamel, and degrees cut across it.
      float bevel=smoothstep(.62,.95,abs(x))*sign(x);
      float lip=smoothstep(.1+aa/w,.0,abs(abs(x)-.44));
      vec3 n=normalize(vec3(er*(1.1*bevel-.8*lip*sign(x)*sign(abs(x)-.44)+.5*lines)+.05*grain.xy,1.));
      vec3 face=metal(n,normalize(along+vec3(.06*grain.zw,0.)),v,at,tint,.55+.2*grain.x);
      float marks=floor(R*150.)+12.,step_=tau*R/marks;
      float m=abs(fract(a*marks/tau+.5)-.5)*step_,five=step(abs(mod(floor(a*marks/tau+.5),5.)),.5);
      float cut=smoothstep(.0011+aa,.0011,m)*step(abs(x),mix(.24,.4,five))*smoothstep(3.,7.,step_/aa);
      float channel=sat((.40-abs(x))*w/aa+.5);
      vec3 glass=enamel*(.05+.55*loud*loud+1.1*max(kick,0.))+.16*room(reflect(-v,vec3(0.,0.,1.)));
      glass=mix(glass,tint*(.35+.9*loud),cut);
      face=mix(face,glass,channel*smoothstep(3.,8.,w/aa)*(kind<1.5?1.:.85));
      face*=(.72+.28*smoothstep(0.,.2,abs(abs(x)-.7)))*(1.+.5*lines);
      vec3 nw=vec3(er*sign(x),.15);
      vec3 edge=tint*(.18*room(reflect(-v,normalize(nw)))+.02);
      c=vec4(mix(edge,face,cover),max(cover,wall));
    }else if(part<1.5){
      if(ring.w>499.)discard;
      vec2 p=q*turn(ring.y);
      vec2 s=slide*turn(ring.y);
      float d=armAt(p,R,w),e=d;
      for(int i=1;i<3;i++)e=min(e,armAt(p+s*.55*w*float(i)*.5,R,w));
      if(e>aa)discard;
      float half_=w*mix(.62,.34,sat(p.x/R));
      float rim=smoothstep(-.32*w,-.02*w,d)*sign(p.y);
      vec3 across=vec3(turn(ring.y)*vec2(0.,1.),0.),length_=vec3(cos(ring.y),sin(ring.y),0.);
      vec3 n=normalize(vec3(across.xy*(rim*.7+.3*sign(p.y)),1.));
      vec3 face=metal(n,length_,v,at,mix(tint,steel,.35),.8);
      c=vec4(mix(tint*.05,face,sat(.5-d/aa)),sat(.5-e/aa));
    }else if(part<2.5){
      // The bearing: a turned boss with a cut jewel in it.
      float h=1.35*w,x=r/h;
      float d=r-h;
      vec3 n=normalize(vec3(er*(1.2*smoothstep(.72,1.,x)-1.*smoothstep(.62,.52,x)*step(.45,x)),1.));
      vec3 face=metal(n,along,v,at,tint,.7);
      float jewel=sat((.5*h-r)/aa+.5);
      vec2 g=q/(.5*h);
      float facet=cos(8.*turned)*.5+.5;
      vec3 jn=normalize(vec3(g*(.7+.5*facet*step(.45,length(g))),sqrt(max(.05,1.-dot(g,g)))));
      vec3 stone=enamel*(.25+1.1*pow(sat(dot(refract(-v,jn,.6),-normalize(vec3(-.55,.72,.62)))),3.)+2.2*max(kick,0.)+.8*loud);
      stone+=.5*room(reflect(-v,jn))*.4+vec3(1.4)*bell(5.*length(g-vec2(-.32,.4)));
      float e=min(d,length(q+slide*w)-h);
      c=vec4(mix(tint*.1,mix(face,stone,jewel),sat(.5-d/aa)),sat(.5-e/aa));
    }else{
      if(ring.w>499.){
        // A wheel of the clockwork has six spokes.
        if(r>R)discard;
        float k=floor(a*6./tau+.5)*tau/6.+ring.y;
        vec2 p=q*turn(k),s=slide*turn(k);
        float d=max(abs(p.y)-w*(.75-.3*r/R),r-R),e=min(d,abs(p.y+s.y*w)-w*(.75-.3*r/R));
        if(e>aa)discard;
        vec3 n=normalize(vec3(turn(k)*vec2(0.,1.)*(.3+.6*smoothstep(-.3*w,0.,d))*sign(p.y),1.));
        vec3 face=metal(n,vec3(cos(k),sin(k),0.),v,at,tint,.7);
        c=vec4(mix(tint*.06,face,sat(.5-d/aa)),sat(.5-e/aa));
        gl_FragColor=vec4(c.rgb*c.a,c.a)*show;
        return;
      }
      // A pane of glass across the larger wheels.
      if(r>R||R<.12)discard;
      float sheen=pow(sat(1.-abs(dot(er,normalize(vec2(.7,-.72))))*1.5),3.)*r/R;
      vec3 g=mix(vec3(.3,.5,.9),enamel,.3)*(.018+.05*sheen)+vec3(1.,.8,.5)*.035*pow(sat(1.-abs(dot(er,normalize(vec2(.7,-.72))+.25))*2.),6.);
      float etched=exp(-sq((fract(r/R*5.)-.5)*R/5./(aa+.0007)))*.05*smoothstep(4.,9.,R/aa*.05);
      c=vec4(g+enamel*etched,.05);
    }
    c.rgb+=enamel*.8*grow*step(part,2.5);
    // Hair-fine wheels at the far end of the chain are only a shimmer.
    c.a*=show*mix(1.,smoothstep(.0,2.2,R/aa),step(R,.05));
    gl_FragColor=vec4(c.rgb*c.a,c.a);
  }
  #endif
`;

// One link is a pane, a ring, an arm and a bearing, in this order, so that each
// link covers the one before it.
function link(sectors) {
  const position = [],
    index = [];
  const quad = (part, corners) => {
    const n = position.length / 3;
    for (const [x, y] of corners) position.push(x, y, part);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const unit = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  quad(3, unit);
  for (let i = 0; i < sectors; i++) {
    const a = (2 * Math.PI * i) / sectors,
      b = (2 * Math.PI * (i + 1)) / sectors;
    quad(0, [
      [a, 0],
      [a, 1],
      [b, 1],
      [b, 0],
    ]);
  }
  quad(1, unit);
  quad(2, unit);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

const layered = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  side: T.DoubleSide,
  forceSinglePass: true,
};
const dark = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
};

// A chain of wheels read from one row of the table.
export function chain(w, { row, count = CIRCLES, order, place, fade }) {
  const u = { ...w.uniforms, place, fade, row: uniform(row) };
  return [true, false].map((shadow) => {
    const g = link(count > 40 ? 96 : 128);
    g.instanceCount = shadow ? Math.min(count, 48) : count;
    const define = shadow ? '#define SHADOW\n' : '';
    const m = shader(
      u,
      define + stageGLSL + partVert,
      define + stageGLSL + metalGLSL + partFrag,
      shadow ? dark : layered,
    );
    const mesh = noCull(g, m, order + (shadow ? 0 : 1));
    w.scene.add(mesh);
    return mesh;
  });
}

// The line itself: 1024 points, newest first.
export const trailGLSL = /* glsl */ `
  uniform highp sampler2D trail;
  uniform vec4 inked;   // share that is drawn, a second pen at the far end, gilding, closed
  vec2 spot(int i,int lane){return texelFetch(trail,ivec2(clamp(i,0,${POINTS}),lane),0).xy;}
`;
export function ribbon(w, { order, place, fade, clip, thick = { value: 1 }, strands = false }) {
  const n = POINTS;
  const position = [],
    index = [];
  for (let i = 0; i <= n; i++) {
    position.push(i, -1, 0, i, 1, 0);
    if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.instanceCount = strands ? STRANDS - 1 : 1;
  const vert = /* glsl */ `
    ${stageGLSL}
    ${trailGLSL}
    uniform vec4 place,clip;
    uniform float thick;
    varying vec3 at;
    varying float age,side;
    varying vec2 way;
    flat varying float lane;
    void main(){
      int i=int(position.x),k=${strands ? 'gl_InstanceID+1' : '0'};
      vec2 d=spot(i-1,k)-spot(i+1,k);
      float speed=length(d);
      way=d/max(speed,1e-5);
      age=position.x/${n}.; side=position.y; lane=float(k);
      // Slow in the curves, so the ink runs broader there. A beat travels along it.
      float swell=partAt(0.,age,.2);
      float wide=${strands ? '.0042' : '(.0105+.007*smoothstep(.03,.004,speed)+.016*swell*inked.w)*mix(1.,.8,inked.z)*mix(1.6,1.,inked.w)'};
      // The last short length before the edge of where it may be seen thins to a point.
      wide*=thick*smoothstep(0.,clip.w,clip.z-length(place.xy+spot(i,k)*place.z-clip.xy));
      vec2 p=spot(i,k)+vec2(-way.y,way.x)*side*wide*${strands ? '1.' : '1.9'};
      at=vec3(place.xy+p*place.z,place.w+.003*place.z);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`;
  const frag = /* glsl */ `
    ${stageGLSL}
    ${metalGLSL}
    ${trailGLSL}
    uniform float fade;
    uniform vec4 place,clip;
    varying vec3 at;
    varying float age,side;
    varying vec2 way;
    flat varying float lane;
    void main(){
      float end=smoothstep(inked.x+.0005,inked.x-.0015,age);
      if(end<=0.||length(at.xy-clip.xy)>clip.z)discard;
      vec3 hue=ramp(.5+.5*sin(${strands ? 'lane*1.3+3.*age' : '4.5*age+.3*swift'}),0.);
      ${
        strands
          ? `
      float d=exp(-side*side*4.);
      gl_FragColor=vec4(hue*d*fade*end*(.35+1.3*lightBand(int(lane)*2))*mix(2.2,1.,inked.w)*(1.-.6*lane/${STRANDS}.),1.);`
          : /* glsl */ `
      float d=abs(side)*1.9;
      float px=fwidth(d);
      float core=sat((1.-d)/max(px,.001)+.5);
      float halo=exp(-3.2*max(0.,d-.55))*smoothstep(1.9,1.3,d);
      // Seen from very near it would only dazzle.
      float wet=(exp(-9.*age)+inked.y*exp(-9.*max(0.,inked.x-age)))/max(1.,place.z);
      vec3 glow=mix(hue,vec3(1.,.86,.62),.25+.5*wet)*(.62+2.6*wet+1.1*partAt(1.,age,.6));
      // Once the picture is filled the ink has set to a round gold wire.
      float x=clamp(side*1.9,-1.,1.);
      vec3 n=normalize(vec3(vec2(-way.y,way.x)*x*1.1,sqrt(max(.05,1.-x*x))));
      vec3 v=normalize(cameraPosition-at);
      vec3 wire=metal(n,vec3(way,0.),v,at,brass,.9)*1.15+glow*.9*wet;
      vec3 c=mix(glow*(.35*halo+core),wire*core,inked.z);
      gl_FragColor=vec4(c*end*fade,core*end*fade*mix(.8,1.,inked.z));`
      }
    }`;
  const u = { ...w.uniforms, place, fade, clip, thick };
  const mesh = noCull(g, shader(u, vert, frag, strands ? { ...additive, depthTest: false } : layered), order);
  w.scene.add(mesh);
  return mesh;
}

// The area inside the line, counted by winding number: a fan of triangles from
// one corner, +1 for each that turns left and -1 for each that turns right. What
// the line goes round twice becomes a second enamel. Soft copies of it give the
// enamel its cushion shape and let the ink light up the lacquer.
export const sheetHalf = [3.6, 2.025];
export function bath(w) {
  const target = (x, y) =>
    new T.WebGLRenderTarget(x, y, {
      type: T.HalfFloatType,
      format: T.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });
  const sharp = target(1536, 864),
    near = [target(384, 216), target(384, 216)],
    wide = [target(96, 54), target(96, 54)];
  Object.assign(w.uniforms, {
    poured: uniform(sharp.texture),
    cushion: uniform(near[0].texture),
    haze: uniform(wide[0].texture),
  });
  const scene = new T.Scene(),
    camera = new T.Camera();
  scene.background = new T.Color(0);
  const map = `
    ${stageGLSL}
    ${trailGLSL}
    vec4 onSheet(vec2 p){return vec4(p/vec2(${sheetHalf[0].toFixed(3)},${sheetHalf[1].toFixed(3)}),0.,1.);}
  `;
  const add = {
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  };
  const fan = new T.BufferGeometry();
  fan.setDrawRange(0, 3 * POINTS);
  const area = shader(
    w.uniforms,
    `${map}
    void main(){
      int i=gl_VertexID/3,k=gl_VertexID%3;
      gl_Position=inked.w<.02||inked.x<.999?vec4(0.,0.,9.,1.):onSheet(spot(k==0?0:i+k-1,0));
    }`,
    'void main(){gl_FragColor=vec4(gl_FrontFacing?1.:-1.,0.,0.,0.);}',
    add,
  );
  scene.add(noCull(fan, area, 0));
  const strip = new T.BufferGeometry();
  strip.setDrawRange(0, 6 * POINTS);
  const light = shader(
    w.uniforms,
    `${map}
    varying float age;
    void main(){
      int i=gl_VertexID/6,k=gl_VertexID%6;
      int j=i+(k==1||k==2||k==4?1:0);
      float side=k==2||k==4||k==5?1.:-1.;
      vec2 d=spot(j-1,0)-spot(j+1,0);
      age=float(j)/${POINTS}.;
      gl_Position=onSheet(spot(j,0)+vec2(-d.y,d.x)/max(length(d),1e-5)*side*.013);
    }`,
    `${map}
    varying float age;
    void main(){
      if(age>inked.x)discard;
      gl_FragColor=vec4(0.,.45+3.*exp(-9.*age)+3.*inked.y*exp(-9.*(inked.x-age)),0.,0.);
    }`,
    add,
  );
  scene.add(noCull(strip, light, 1));
  const src = uniform(null),
    dir = uniform(new T.Vector2());
  const soft = new T.Scene();
  soft.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        { src, dir },
        'varying vec2 st;void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
        /* glsl */ `
        uniform sampler2D src;
        uniform vec2 dir;
        varying vec2 st;
        void main(){
          vec4 c=vec4(0.);
          float sum=0.;
          for(int i=-6;i<=6;i++){
            float k=exp(-float(i*i)/14.);
            vec4 s=texture2D(src,st+dir*float(i));
            s.r=clamp(abs(s.r),0.,1.);
            c+=k*s;sum+=k;
          }
          gl_FragColor=c/sum;
        }`,
        { depthTest: false, depthWrite: false },
      ),
    ),
  );
  w.offstage = [scene, soft];
  w.prepass = (renderer) => {
    const saved = renderer.getRenderTarget();
    renderer.setRenderTarget(sharp);
    renderer.render(scene, camera);
    let from = sharp;
    for (const [a, b] of [near, wide]) {
      for (const [to, x, y] of [
        [b, 1 / a.width, 0],
        [a, 0, 1 / a.height],
      ]) {
        src.value = from.texture;
        dir.value.set(x, y);
        renderer.setRenderTarget(to);
        renderer.render(soft, camera);
        from = to;
      }
    }
    renderer.setRenderTarget(saved);
  };
  const { dispose } = w;
  w.dispose = () => {
    for (const t of [sharp, ...near, ...wide]) t.dispose();
    dispose?.call(w);
  };
}
