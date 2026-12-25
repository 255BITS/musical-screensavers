import * as T from 'three';
import { stageGLSL, additive } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { CIRCLES, POINTS } from './epicycle-math.js';
import { cartoucheGLSL } from './epicycle-words.js';

// Everything on the chart is flat and lies in known layers, so nothing needs a
// depth test: it is painted from the bottom up, and every edge is drawn by its
// distance, which stays smooth at any size.
export const ROW = 256;
export const STRANDS = 7;
export const rim = 2.02;
// The dial is a shallow well under a crystal. The machine stands on its floor and
// climbs to the crystal, where its pen writes; the rim, the name plate and the
// picture lie on the crystal, above every wheel.
export const well = 0.34;
export const sheetHalf = [3.6, 2.025];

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
  uniform float row,fade,hoop;
  varying vec3 at;
  varying vec2 q;
  varying vec3 local;               // radius of this place, share of the band, height
  flat varying vec4 ring;           // R, angle, half width of the band, index
  flat varying float part,show,grow,spin;
  uniform float cased;
  float teethOf(float i){return 36.-2.*min(i,8.);}
  float bandOf(float R){return min(.011+.052*pow(R,.8),.17*R);}
  void main(){
    int i=gl_InstanceID;
    vec4 a=texelFetch(links,ivec2(i,int(row)*2),0),b=texelFetch(links,ivec2(i,int(row)*2+1),0);
    float R=a.z,w=b.z==400.?.03:bandOf(R),lit=1.;
    ring=vec4(R,a.w,w,b.z);
    part=position.z; grow=b.w;
    vec2 p;
    spin=0.;
    bool machine=b.z<499.;
    if(part>3.5){
      // Three equal wheels in mesh along the arm. The first and the last turn with
      // the next arm, the one between them the other way.
      float next=texelFetch(links,ivec2(i+1,int(row)*2),0).w,k=part-4.;
      spin=k==1.?2.*a.w-next+pi/teethOf(b.z):next;
      p=(position.xy-.5)*2.*.25*R*1.34;
      q=p;
      p+=turn(a.w)*vec2(.5*k*R,0.);
    }else if(part<.5&&machine){
      // The great ring lies on the floor round the first arm. The last wheel of that
      // arm runs in its teeth, five times as many, and drives it.
      float next=texelFetch(links,ivec2(i+1,int(row)*2),0).w;
      spin=a.w+(next-a.w)*.2;
      lit=hoop;
      p=R*mix(1.2,1.56,position.y)*vec2(cos(position.x),sin(position.x));
    }else if(part<.5){
      float r=mix(max(0.,R-1.9*w),R+1.75*w,position.y);
      p=r*vec2(cos(position.x),sin(position.x));
    }else if(part<1.5){
      // The arm, from the middle of one circle to the rim.
      p=turn(a.w)*vec2(mix(-w,R+w,position.x),(position.y-.5)*3.2*w);
    }else p=(position.xy-.5)*2.*(part<2.5?1.9*w:R);
    show=b.y*fade*lit;
    if(part<3.5)q=p;
    float z=b.x;
    at=vec3(place.xy+(a.xy+p)*place.z,place.w+z*place.z);
    #ifdef SHADOW
    // Lamps high on the left: the higher a wheel, the farther and softer its shadow.
    z+=cased*${well.toFixed(2)};
    at.xy+=vec2(.62,-.78)*z*place.z;
    at.z=place.w+(.001-cased*${well.toFixed(2)})*place.z;
    #endif
    local=vec3(z,0.,0.);
    bool rod=b.z==400.&&(part<.5||part>2.5)||(machine?part==3.||part>3.5&&(R<.15||b.z>2.5)||part<.5&&(b.z>.5||R<.2):part>3.5);
    gl_Position=show>.003&&R>1e-5&&!rod?projectionMatrix*viewMatrix*vec4(at,1.):vec4(0.,0.,9.,1.);
  }
`;
const partFrag = /* glsl */ `
  varying vec3 at;
  varying vec2 q;
  varying vec3 local;
  flat varying vec4 ring;
  flat varying float part,show,grow,spin;
  uniform vec4 place,front,inked,wordsTake;
  uniform float cased;
  uniform sampler2D poured;
  ${cartoucheGLSL}
  // What lies above the machine: the rim, the name plate, and the picture as far
  // as its glass has run.
  float open_(){
    if(cased<.5)return 1.;
    vec3 ray=at-cameraPosition;
    vec2 p=(at.xy+ray.xy*(place.w-at.z)/ray.z-place.xy)/place.z;
    float r=length(p);
    if(r>${rim.toFixed(2)})return 0.;
    float free=smoothstep(${rim.toFixed(2)},${(rim - 0.02).toFixed(2)},r);
    if(wordsTake.z>0.&&p.y>0.){
      float out_=smoothstep(0.,.3,wordsTake.x)*(1.-smoothstep(.55,1.,wordsTake.y));
      free*=mix(1.,smoothstep(.0,.012,plated(p,out_)),wordsTake.z);
    }
    if(inked.z>.002){
      vec2 uv=p/vec2(${(2 * sheetHalf[0]).toFixed(3)},${(2 * sheetHalf[1]).toFixed(3)})+.5;
      float glass=texture2D(poured,uv).r;
      // An opening of the picture is black, and nothing shows through it.
      free*=1.-mix(.93,1.,step(glass,-.5))*smoothstep(.3,.7,abs(glass))*smoothstep(.15,.5,front.z-length(p-front.xy));
    }
    return free;
  }
  float teethOf(float i){return 36.-2.*min(i,8.);}
  // A wheel with five windows cut in it; its teeth reach .3 of a tooth past the
  // circle on which it rolls.
  float wheelAt(vec2 p,float r0,float n,float a0,float sharp){
    float r=length(p),a=atan(p.y,p.x)-a0;
    float tooth=.3*tau*r0/n*clamp(cos(a*n)*2.2,-1.,1.)*sharp;
    float d=r-r0-tooth;
    float k=(fract(a*5./tau)-.5)*tau/5.;
    float window=max(max(r-.74*r0,.34*r0-r),r*(abs(k)-.5*tau/5.)+.085*r0*(1.+.5*r/r0));
    return max(d,-window);
  }
  float armAt(vec2 p,float R,float w){
    float x=clamp(p.x/R,0.,1.);
    float half_=w*mix(.62,.34,x);
    float d=max(abs(p.y)-half_,max(-p.x,p.x-R));
    // Cut away to save weight.
    float slot=max(abs(p.y)-half_*.42,abs(x-.5)*R-.33*R);
    return R>.09?max(d,-slot):d;
  }
  // The great ring: teeth on the inside, twenty windows. Its pitch circle is 1.25 R.
  const float ringIn=1.25,ringOut=1.52;
  float ringAt(vec2 p,float R,float a0,float sharp){
    float r=length(p),a=atan(p.y,p.x)-a0,r0=.25*R;
    float tooth=.3*tau*r0/36.*clamp(cos(a*180.)*2.2,-1.,1.)*sharp;
    float d=max(ringIn*R+tooth+.002-r,r-ringOut*R);
    float k=(fract(a*20./tau)-.5)*tau/20.;
    vec2 e=abs(vec2(k*r,r-1.395*R))-vec2(.145,.028)*R;
    return max(d,-(length(max(e,0.))+min(max(e.x,e.y),0.)-.022*R));
  }
  #ifdef SHADOW
  void main(){
    float R=ring.x,w=ring.z,soft=.012+.17*local.x,d;
    if(part<.5)d=ring.w<499.?ringAt(q,R,spin,0.):abs(length(q)-R)-w;
    else if(part>3.5)d=wheelAt(q,.25*R,teethOf(ring.w),spin,0.);
    else if(part<1.5&&ring.w<499.)d=armAt(q*turn(ring.y),R,w);
    else discard;
    gl_FragColor=vec4(0.,.0,.004,show*.62*smoothstep(soft,-soft,d)/(1.+7.*local.x*local.x)*sat(w/soft*1.6)*open_());
  }
  #else
  void main(){
    float R=ring.x,w=ring.z;
    float aa=max(max(length(dFdx(q)),length(dFdy(q))),1e-6);
    float free=open_();
    if(free<=0.)discard;
    vec3 v=normalize(cameraPosition-at);
    // Behind a finished picture the machine stands in the dark, but for the pen's light.
    float rest_=mix(1.,.3+.7*exp(-5.*dot(pen.xy-at.xy,pen.xy-at.xy)/sq(place.z)),cased*inked.z);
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
    if(part>3.5){
      float r0=.25*R,n=teethOf(ring.w),pitch=tau*r0/n;
      float sharp=smoothstep(1.6,4.,pitch/aa);
      float d=wheelAt(q,r0,n,spin,sharp),e=d;
      for(int i=1;i<3;i++)e=min(e,wheelAt(q+slide*.05*float(i)*.5,r0,n,spin,sharp));
      float top=sat(.5-d/aa),wall=sat(.5-e/aa);
      // The next plane up throws a soft shadow on the one below.
      float dim=.5*smoothstep(.3*r0,-.05*r0,length(q-vec2(.05,-.06)*r0)-1.02*r0);
      float x=r/r0;
      float kind2=mod(ring.w+part,3.);
      vec3 alloy=kind2<.5?brass:kind2<1.5?mix(brass,rose,.5):mix(brass,steel,.8);
      vec4 grain=fieldAt(neuralA,field3,8,q*5.+ring.w);
      float lines=(noise(vec2(r*420.,ring.w+part))-.5)*smoothstep(.006,.002,aa);
      float edge=smoothstep(-.022,-.002,d);
      vec3 n3=normalize(vec3(er*(.45*edge+.3*lines+.5*bell((x-.8)*34.)*sign(x-.8))+.06*grain.xy,1.));
      vec3 face=metal(n3,normalize(along+vec3(.06*grain.zw,0.)),v,at,alloy,.5+.25*grain.x);
      // Old oil and soot in the corners.
      face*=mix(.34,.86,smoothstep(.2,.75,fbm(q*9.+ring.w*3.1)))*(1.-.5*bell((x-.8)*30.));
      vec3 edge_=alloy*(.16*room(reflect(-v,normalize(vec3(er,.2))))+.012);
      c=vec4(mix(edge_,face,top),max(top,wall));
      c=vec4(c.rgb*c.a,c.a+(1.-c.a)*dim);
      c*=show*free*smoothstep(.15,.2,R);
      c.rgb*=rest_;
      gl_FragColor=c;
      return;
    }
    if(part<.5&&ring.w<499.){
      float r0=.25*R,sharp=smoothstep(1.6,4.,tau*r0/36./aa);
      float d=ringAt(q,R,spin,sharp),e=d;
      for(int i=1;i<4;i++)e=min(e,ringAt(q+slide*.075*float(i)*.3333,R,spin,sharp));
      float top=sat(.5-d/aa),wall=sat(.5-e/aa);
      if(max(top,wall)<=0.)discard;
      vec4 grain=fieldAt(neuralA,field3,8,vec2((turned-spin)*3.,r*7.));
      float x=(r-1.395*R)/(.125*R),edge=smoothstep(-.02,-.002,d);
      float lines=(noise(vec2(r*420.,7.))-.5)*smoothstep(.006,.002,aa);
      vec3 n3=normalize(vec3(er*(.5*edge*sign(x)+.35*lines+.6*bell((abs(x)-.74)*26.)*sign(x))+.06*grain.xy,1.));
      vec3 face=metal(n3,normalize(along+vec3(.06*grain.zw,0.)),v,at,brass,.5+.25*grain.x);
      face*=mix(.42,.95,smoothstep(.2,.75,fbm(q*7.+3.)))*(1.-.5*bell((abs(x)-.7)*26.));
      // Degrees along the outer edge.
      float ticks=(turned-spin)*180./tau,m=abs(fract(ticks+.5)-.5)*tau*r/180.;
      face*=1.-.8*smoothstep(.0014+aa,.0014,m)*step(.8,x)*smoothstep(3.,7.,tau*r/180./aa);
      vec3 inner_=brass*(.2*room(reflect(-v,normalize(vec3(er*sign(x),.2))))+.014);
      c=vec4(mix(inner_,face,top),max(top,wall)*show*free);
      gl_FragColor=vec4(c.rgb*c.a*rest_,c.a);
      return;
    }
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
      vec3 glass=enamel*(.05+.55*loud*loud+.12*max(kick,0.))+.16*room(reflect(-v,vec3(0.,0.,1.)));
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
    c.rgb+=brass*.35*grow*step(part,2.5);
    // Hair-fine wheels at the far end of the chain are only a shimmer.
    c.a*=free*show*mix(1.,smoothstep(.0,2.2,R/aa),step(R,.05));
    gl_FragColor=vec4(c.rgb*c.a*rest_,c.a);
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
  for (const k of [4, 5, 6]) quad(k, unit);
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
// Cased: it stands in the well, under the crystal.
export function chain(w, { row, count = CIRCLES, order, place, fade, cased = 1, hoop = { value: 0 }, ...own }) {
  const u = { ...w.uniforms, place, fade, row: uniform(row), cased: uniform(cased), hoop, ...own };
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
      gl_FragColor=vec4(hue*d*fade*end*(.35+1.3*lightBand(int(lane)*2))*.6*mix(2.2,1.,inked.w)*(1.-.6*lane/${STRANDS}.),1.);`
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
    varying vec2 rest;
    void main(){
      int i=gl_VertexID/3,k=gl_VertexID%3;
      vec4 q=texelFetch(trail,ivec2(k==0?0:i+k-1,0),0);
      rest=q.zw-q.xy;
      gl_Position=inked.w<.02||inked.x<.999?vec4(0.,0.,9.,1.):onSheet(spot(k==0?0:i+k-1,0));
    }`,
    // Summed with the same signs, the way back to where each place lies when the
    // picture is at rest comes out whole, so its panes can move with it.
    'varying vec2 rest;void main(){gl_FragColor=(gl_FrontFacing?-1.:1.)*vec4(1.,0.,rest);}',
    add,
  );
  scene.add(noCull(fan, area, 0));
  // Where the line goes round an opening the area counts below nothing: two more
  // turns the other way, as a fan from the first point of that stretch.
  const pits = new T.BufferGeometry(),
    corner = new T.BufferAttribute(new Uint16Array(3 * POINTS), 1);
  corner.setUsage(T.DynamicDrawUsage);
  pits.setIndex(corner);
  pits.setDrawRange(0, 0);
  const pit = shader(
    w.uniforms,
    `${map}
    void main(){
      gl_Position=inked.w<.02||inked.x<.999?vec4(0.,0.,9.,1.):onSheet(spot(gl_VertexID,0));
    }`,
    'void main(){gl_FragColor=vec4(gl_FrontFacing?-2.:2.,0.,0.,0.);}',
    add,
  );
  scene.add(noCull(pits, pit, 0));
  // The stretches are numbered along the line, the trail back from the pen.
  w.open = (holes, pen) => {
    let n = 0;
    const seat = pen * POINTS;
    for (const [a, b] of holes) {
      const from = Math.ceil(seat - b),
        to = Math.floor(seat - a);
      const at = (i) => ((i % POINTS) + POINTS) % POINTS;
      for (let i = from + 1; i < to; i++) {
        corner.array[n++] = at(from);
        corner.array[n++] = at(i);
        corner.array[n++] = at(i + 1);
      }
    }
    corner.needsUpdate = n > 0;
    pits.setDrawRange(0, n);
  };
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
  const ground = new T.Color();
  w.prepass = (renderer) => {
    const saved = renderer.getRenderTarget(),
      veil = renderer.getClearAlpha();
    renderer.getClearColor(ground);
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(sharp);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setClearColor(ground, veil);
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
