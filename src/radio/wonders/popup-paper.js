import * as T from 'three';
import { shader, noCull, uniform } from '../../world.js';
import { stageGLSL } from '../stage.js';

// Everything in the scene is paper, and this is what paper does with light:
// fibres, ink that sinks in, a white core at the cut, a glow when lit from
// behind.
const placing = /* glsl */ `
uniform highp sampler2D panels;
uniform int row;
// Where this world stands in the one around it: offset and scale.
uniform vec4 level;
attribute vec3 dir;
attribute vec2 part;
vec3 put(out vec3 n,out float glow){
  int i=int(part.x+.5)+row;
  vec4 x=texelFetch(panels,ivec2(0,i),0),y=texelFetch(panels,ivec2(1,i),0),z=texelFetch(panels,ivec2(2,i),0),o=texelFetch(panels,ivec2(3,i),0);
  n=normalize(x.xyz*dir.x+y.xyz*dir.y+z.xyz*dir.z);
  glow=y.w;
  return o.xyz+x.xyz*position.x+y.xyz*position.y+z.xyz*position.z*x.w;
}
`;
const sunView = /* glsl */ `
uniform mat4 lampView;
`;

export const paperVertex = /* glsl */ `
${placing}
attribute vec4 inkA,inkB,spot;
varying vec4 A,B,where;
varying vec3 at,norm;
flat varying vec2 own;
void main(){
  float glow;
  at=put(norm,glow);
  A=inkA; B=inkB; where=spot;
  own=vec2(part.y,glow);
  gl_Position=projectionMatrix*viewMatrix*vec4(at*level.w+level.xyz,1.);
}
`;
export const shadowVertex = /* glsl */ `
${placing}
${sunView}
void main(){
  vec3 n;
  float glow;
  vec3 p=put(n,glow)*level.w+level.xyz;
  gl_Position=lampView*vec4(p,1.);
}
`;

export const paperFragment = /* glsl */ `
${stageGLSL}
uniform vec4 level;
uniform highp sampler2D shadeA,shadeB;
uniform mat4 lampView;
uniform vec3 lampAt,lampTint,moonTint;
// Light of this world's own lamp, of the lamp of the world around it, and the
// place of this world in that one.
uniform vec2 burning;
uniform vec4 inOuter;
uniform vec4 glowAt[4];
uniform vec3 glowTint[4];
uniform vec4 stir;
uniform float leak;
varying vec4 A,B,where;
varying vec3 at,norm;
flat varying vec2 own;

float shadowIn(highp sampler2D map,vec3 p,vec3 n,float bias){
  vec4 q=lampView*vec4(p,1.);
  vec3 c=q.xyz/q.w*.5+.5;
  if(any(greaterThan(abs(c.xy-.5),vec2(.495))))return 1.;
  // How the depth of this very sheet runs across the map: with it a wide look
  // around does not take the sheet for its own shadow.
  vec3 t1=normalize(cross(n,vec3(.31,.89,.33)));
  vec4 a=lampView*vec4(p+t1*.05,1.),b=lampView*vec4(p+cross(n,t1)*.05,1.);
  vec3 da=a.xyz/a.w*.5+.5-c,db=b.xyz/b.w*.5+.5-c;
  float area=da.x*db.y-da.y*db.x;
  vec2 slope=abs(area)<1e-9?vec2(0.):clamp(vec2(da.z*db.y-da.y*db.z,da.x*db.z-da.z*db.x)/area,-4.,4.);
  float spin=tau*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  mat2 m=turn(spin);
  float me=c.z-bias,near=0.,found=0.;
  // How far in front is what stands in the light? Far means a soft edge.
  for(int i=0;i<6;i++){
    vec2 o=m*(vec2(cos(float(i)*2.4),sin(float(i)*2.4))*sqrt((float(i)+.5)/6.)*.0135);
    float d=textureLod(map,c.xy+o,0.).x;
    if(d<me+dot(o,slope)){near+=d-dot(o,slope);found+=1.;}
  }
  if(found<.5)return 1.;
  float wide=clamp((me-near/found)*1.05,.0009,.0125);
  float open=0.;
  for(int i=0;i<14;i++){
    vec2 o=m*(vec2(cos(float(i)*2.4),sin(float(i)*2.4))*sqrt((float(i)+.5)/14.)*wide);
    open+=step(me+dot(o,slope),textureLod(map,c.xy+o,0.).x);
  }
  return open/14.;
}
// The lamp's shade makes a pool with a soft edge.
float pool(vec3 l){return smoothstep(.775,.93,dot(normalize(l),normalize(lampAt-vec3(0.,.4,-.3))));}

struct Sheet{vec3 base;vec3 shine;float gloss,through;vec2 tooth;};
float ink(float d,float w){return sat(.5-d/max(w,1e-4));}

Sheet print(vec2 g,float t,float seed){
  Sheet s;
  int kind=int(A.w+.5);
  float px=max(fwidth(g.x),fwidth(g.y));
  // Fine detail leaves before it can sparkle.
  float fine=smoothstep(.022,.006,px);
  vec2 o=g+seed*vec2(37.,91.);
  vec2 f1=turn(.5+seed)*o,f2=turn(-.8+seed)*o;
  float fibre=noise(f1*vec2(9.,78.))*.5+noise(f2*vec2(11.,95.))*.5;
  float pulp=noise(o*19.);
  s.base=A.rgb; s.shine=vec3(0.); s.gloss=.025; s.through=.32;
  s.tooth=vec2(fibre-.5,noise(f2*vec2(80.,8.))-.5)*fine;
  vec4 wet=fieldAt(neuralA,field1,16,o*1.4);
  float bloom=fbm(o*2.1+.55*wet.xy);
  // Pigment gathers where a puddle dried.
  float tide=bell((bloom-.47)*26.)+.6*bell((bloom-.62)*34.);
  float wash=sat(t+.55*(bloom-.5)+.07*wet.z);
  if(kind==1){
    s.base=mix(A.rgb,B.rgb,wash)*(1.-.13*tide)*(.86+.3*bloom);
    s.base*=1.-.1*(noise(o*47.)-.4)*fine;
  }else if(kind==2){
    vec2 q=turn(.785)*g*21.;
    float r=.74*sqrt(sat(t+.1*wet.x)),w=fwidth(q.x)+fwidth(q.y);
    float d=length(fract(q)-.5)-r;
    float dots=mix(ink(d,w),3.14*r*r*.8,smoothstep(.4,.9,w));
    s.base=mix(A.rgb,B.rgb,sat(dots));
    vec2 q2=turn(1.3)*g*21.;
    s.base*=1.-.13*ink(length(fract(q2)-.5)-.3*sqrt(1.-sat(t)),w)*(1.-smoothstep(.4,.9,w));
  }else if(kind==3){
    vec2 q=g/vec2(.21,.095);
    q.x+=.5*mod(floor(q.y),2.);
    vec2 c=floor(q),e=abs(fract(q)-.5);
    float w=fwidth(q.y);
    float seam=max(smoothstep(.40-w,.46+w,e.y),smoothstep(.45-w*.5,.48+w*.5,e.x));
    float each=hash21(c+seed*31.);
    s.base=mix(A.rgb,B.rgb,sat(.62*wash+.55*(each-.5)))*(.93+.1*pulp);
    s.base=mix(s.base,s.base*vec3(.5,.44,.5),seam*.62*(1.-smoothstep(.5,1.4,w)));
  }else if(kind==4){
    // Scallops, each row laid over the one below.
    float n=B.w>0.?B.w:9.;
    vec2 q=g*vec2(n,n*1.25);
    float row_=floor(q.y),d=9.,each=0.;
    for(int i=0;i<2;i++){
      float r=row_+float(i);
      vec2 c=vec2(floor(q.x+.5*mod(r,2.))+.5-.5*mod(r,2.),r+.35);
      vec2 v=q-c;
      float m=length(v*vec2(1.,.8))-.62;
      if(v.y<.35&&m<0.){d=m;each=hash21(c+seed*7.);break;}
    }
    float w=fwidth(q.y)+.02;
    float lip=smoothstep(-.17-w,-.02,d)*step(d,0.);
    s.base=mix(A.rgb,B.rgb,sat(.55*wash+.6*(each-.4)));
    s.base*=(1.-.5*lip)*(1.+.22*smoothstep(-.6,-.25,d)*(1.-lip));
  }else if(kind==5||kind==17){
    // Printed wood: long rings, now and then a knot.
    vec2 q=kind==17?g.yx:g;
    float plank=kind==17?floor(q.y/B.w):0.;
    vec2 k=vec2(q.x*.8+plank*7.3,q.y*5.+plank*3.1);
    vec4 knot=fieldAt(neuralB,field1,16,vec2(q.x*.35+plank*3.7,plank*1.7+q.y*.4));
    k.y+=1.1*knot.x+.8*noise(vec2(q.x*1.1,plank*5.+q.y*1.2));
    float ring=.5+.5*sin(k.y*9.+2.5*noise(k*vec2(1.3,1.)));
    float grain=noise(vec2(q.x*4.,q.y*96.)+plank*17.);
    s.base=mix(A.rgb,B.rgb,sat((kind==17&&B.w>.5?.3:.62)*ring*ring+.34*(grain-.25)+.2*(hash21(vec2(plank,3.))-.5)));
    if(kind==17){
      float e=abs(fract(q.y/B.w)-.5)*B.w,w=fwidth(q.y);
      float seam=smoothstep(.5*B.w-.012-w,.5*B.w,e);
      s.base*=1.-.72*seam;
      s.gloss=.055;
    }
  }else if(kind==6){
    // Leaves dabbed on with a small brush.
    float a=noise(f1*vec2(9.,21.)),b=noise(f2*vec2(17.,36.)+5.),c=noise(f2*vec2(17.,36.)+vec2(5.,5.7));
    s.base=mix(A.rgb,B.rgb,sat(wash*.8+.5*(a-.5)));
    s.base*=.82+.3*smoothstep(.45,.6,b)+.55*(b-c)*fine;
  }else if(kind==7){
    // Tissue, lit from behind.
    float crease=abs(noise(o*7.+2.*noise(o*3.))-.5);
    int band=int(B.w);
    float power=B.w<0.?1.:mix(.34,1.5,sat(lightBands[band%12]*1.15))+.8*pluck[band%12];
    // A fraction is a height: windows fill like the bars of a meter.
    float floor_=fract(B.w);
    if(B.w>0.&&floor_>.01)power=.16+1.25*smoothstep(-.08,.06,lightBands[band%12]*1.1+.12-floor_);
    s.shine=mix(A.rgb,B.rgb,sat(t+.3*(bloom-.5)))*(1.1-.9*smoothstep(.06,.0,crease)*.4+.25*(fibre-.5))*power*own.y;
    s.base=A.rgb*.35;
  }else if(kind==8){
    vec2 q=g*64.;
    float over=step(.5,fract((floor(q.x)+floor(q.y))*.5));
    float thread=mix(sin(pi*fract(q.x)),sin(pi*fract(q.y)),over);
    s.base=mix(A.rgb,B.rgb,sat(bloom*1.3-.25))*mix(.92,.62+.5*thread,fine)*(.8+.4*pulp);
    s.tooth=vec2(over-.5,thread-.5)*.7*fine;
    s.through=0.;
  }else if(kind==9){
    // A page: the picture was painted inside a margin, with a loose hand.
    vec2 e=vec2(3.4,2.28)-abs(g);
    vec4 hand=fieldAt(neuralB,field2,8,g*2.6+seed*5.);
    float d=min(e.x,e.y)+.045*hand.x+.06*(noise(g*7.)-.5)+.02*(noise(g*31.)-.5);
    float in_=smoothstep(0.,.016,d);
    vec3 paper=vec3(.86,.795,.67)*(.93+.1*pulp-.05*tide*.4);
    
    vec3 paint_=mix(A.rgb,B.rgb,sat(.5+.21*g.y+.9*(bloom-.5)))*(1.-.11*tide);
    paint_*=1.-.3*bell((d-.02)*42.);
    s.base=mix(paper,paint_,in_)*(.78+.22*smoothstep(0.,.3,abs(g.x)));
    s.through=.1;
  }else if(kind==11){
    s.base=mix(A.rgb,B.rgb,wash)*(1.-.1*tide)*(.86+.3*bloom);
    vec2 q=g*11.,c=floor(q);
    float r=hash21(c+seed*9.);
    vec2 v=fract(q)-.2-.6*vec2(hash21(c+3.),hash21(c+8.));
    float dot_=step(.72,r)*ink(length(v)-.055-.09*fract(r*17.),fwidth(q.x)+.02);
    s.base=mix(s.base,vec3(1.,.93,.72),dot_*.9);
    s.shine=vec3(1.,.86,.5)*dot_*(.1+.9*lightBand(int(r*977.)))*step(.86,r);
  }else if(kind==12){
    // Water: lines that a comb drew through wet paint.
    vec2 q=g*vec2(1.,4.6);
    q.y+=.42*sin(g.x*4.1+seed*20.+.5*wet.x)+.22*sin(g.x*9.7+seed*7.);
    float w=fwidth(q.y*2.4),l=abs(fract(q.y*2.4)-.5);
    s.base=mix(A.rgb,B.rgb,sat(wash+.3*(fract(q.y*1.2)-.5)))*(1.-.1*tide);
    s.base=mix(s.base,s.base*1.5+.06,smoothstep(.12+w,.03,l)*(.3+.5*noise(q*vec2(3.,2.))));
  }else if(kind==13){
    // The moon. Seas, craters, a warm limb.
    float r=length(g)/max(B.w,.01);
    float seas=fbm(g/B.w*1.9+3.7),pock=noise(g/B.w*9.);
    vec3 c=mix(A.rgb*vec3(.8,.62,.5),B.rgb,sat(smoothstep(.34,.6,seas)*.85+.22*pock-.05));
    c*=mix(vec3(1.),vec3(1.,.66,.34),smoothstep(.5,1.,r));
    s.base=c*.6;
    s.shine=c*(.62+.3*lightLevel.x+.45*stir.x)*own.y;
  }else if(kind==14){
    // Wallpaper: a small repeat in a second blue.
    vec2 q=g*1.45;
    q.x+=.5*mod(floor(q.y),2.);
    vec2 v=fract(q)-.5;
    float a=atan(v.y,v.x),r=length(v);
    float bud=r-.17-.07*cos(5.*a+1.57)-.02*cos(10.*a),ring=abs(r-.36)-.008;
    float w=fwidth(q.x)+.01;
    s.base=A.rgb*(.86+.28*bloom);
    s.base=mix(s.base,B.rgb,.75*max(ink(bud,w),.7*ink(ring,w)));
    float stripe_=abs(fract(g.x*1.45+.5)-.5);
    s.base*=1.-.12*smoothstep(.03,.0,stripe_);
  }else if(kind==15){
    float r=length(g);
    s.base=A.rgb*(.7+.5*noise(vec2(atan(at.y,at.x)*3.,r*60.)));
    s.gloss=.7; s.through=0.;
  }else if(kind==16){
    vec2 q=g*vec2(1.,B.w);
    float line=step(.55,fract(q.y))*step(.32,noise(vec2(g.x*34.+floor(q.y)*9.,floor(q.y))));
    s.base=mix(A.rgb,B.rgb,line*.75*fine)*(.94+.1*pulp);
  }else if(kind==18){
    float w=fwidth(g.x*B.w);
    s.base=mix(A.rgb,B.rgb,ink(abs(fract(g.x*B.w)-.5)-.25,w))*(.84+.3*bloom);
  }else if(kind==19){
    // Fur: short strokes down the body.
    float a=noise(turn(.35)*o*vec2(64.,11.)),b=noise(turn(-.2)*o*vec2(46.,8.));
    s.base=mix(A.rgb,B.rgb,sat(wash*.85+.45*(a-.5)))*(.84+.3*b);
  }else if(kind==20){
    // Fir: swept strokes, tier on tier, lit at their tips.
    vec2 q=vec2(g.x*30.+3.*noise(o*9.),g.y*7.+.9*noise(o*vec2(7.,3.)));
    float tier=fract(q.y),stroke_=noise(vec2(q.x+floor(q.y)*5.,q.y*1.3));
    s.base=mix(A.rgb,B.rgb,sat(.5*wash+.62*(1.-tier)*stroke_-.08));
    s.base*=.78+.42*smoothstep(.2,.8,stroke_)*fine+.1*(1.-tier);
  }else{
    s.base=mix(A.rgb,B.rgb,sat(t))*(.9+.12*bloom+.08*(pulp-.5));
  }
  s.base*=1.+.12*(fibre-.5)*fine;
  // Loose fibres in the pulp.
  float hair=smoothstep(.93,.985,noise(f1*vec2(3.,46.)))*fine;
  s.base=mix(s.base,s.base*.7+.13,hair*.35);
  return s;
}
void main(){
  vec3 v=(cameraPosition-level.xyz)/level.w-at;
  float dist=length(v);
  v/=dist;
  vec3 n=normalize(norm);
  vec3 flat_=n;
  float edge=where.w;
  Sheet s;
  if(edge<-.5){
    float px=fwidth(where.x)+fwidth(where.y);
    s.base=A.rgb*(.82+.25*noise(where.xy*160.)*smoothstep(.02,.005,px));
    // The side of the book: hundreds of pages.
    if(A.w>1.01)s.base=A.rgb*(.62+.55*noise(vec2((at.x+at.z)*.8,at.y*120.)));
    s.shine=vec3(0.); s.gloss=.02; s.through=.3; s.tooth=vec2(0.);
  }else{
    s=print(where.xy,where.z,own.x);
    // A blade lifts the rim a little: worn white, then a line of shadow.
    float rim=1.-edge;
    s.base=mix(s.base,s.base*.75+.2,smoothstep(.2,.9,rim)*.55);
    vec3 e=normalize(cross(n,vec3(.31,.89,.33))),b=cross(n,e);
    n=normalize(n+.17*(e*s.tooth.x+b*s.tooth.y));
  }
  vec3 light=vec3(0.),spec=vec3(0.);
  // The warm lamp.
  for(int i=0;i<2;i++){
    float power=i==0?burning.x:burning.y;
    if(power<=.002)continue;
    vec3 where_=i==0?lampAt:(lampAt-inOuter.xyz)/inOuter.w;
    vec3 l=where_-at;
    float d2=dot(l,l);
    vec3 dir_=l*inversesqrt(d2);
    float nl=dot(n,dir_);
    float cone=i==0?pool(l):1.;
    float face=max(nl,0.)+s.through*.55*max(-nl,0.);
    if(cone*face<.002)continue;
    float bias=nl>0.?.0011+.0022*(1.-nl):.006;
    float open=i==0?shadowIn(shadeA,at,flat_,bias):shadowIn(shadeB,at*inOuter.w+inOuter.xyz,flat_,bias);
    float fall=i==0?min(78./d2,1.35):1.;
    light+=lampTint*power*fall*cone*face*open;
    vec3 h=normalize(dir_+v);
    spec+=lampTint*power*fall*cone*open*s.gloss*pow(max(0.,dot(n,h)),mix(18.,60.,s.gloss))*step(0.,nl);
  }
  // Blue night from the window behind, and what the bright page gives back.
  float low=at.y+.1;
  float close=1.-.42*exp(-max(0.,low)*2.4)*(1.-abs(n.y)*.6);
  vec3 toMoon=normalize(vec3(.62,.55,-.55));
  float back=max(0.,dot(n,toMoon))+.42*s.through*max(0.,-dot(n,toMoon));
  light+=moonTint*(back*.62+(.13+.1*n.y))*close;
  float reach=exp(-.16*dot(at.xz,at.xz)*.35);
  light+=lampTint*burning.x*reach*vec3(.115,.085,.06)*(.75-.45*n.y)*(1.2-.5*sat(low*.35))*close;
  // Lanterns inside the pictures. Card lets a little of them through.
  for(int i=0;i<4;i++){
    if(glowAt[i].w<=0.)continue;
    vec3 l=glowAt[i].xyz-at;
    float d2=dot(l,l),r2=glowAt[i].w*glowAt[i].w;
    float nl=dot(n,l*inversesqrt(d2+.0001));
    float w=max(0.,nl*.72+.28)+1.1*s.through*max(0.,-nl);
    light+=glowTint[i]*w*r2/(d2+.16*r2)*sq(sat(1.-d2/(16.*r2)));
  }
  float rim=pow(1.-sat(dot(n,v)),3.);
  vec3 c=s.base*light+spec+s.shine+rim*s.base*moonTint*.35;
  // The cut rims near the fold catch the light that is shut in.
  if(leak>0.&&edge>-.5)c+=vec3(2.6,1.25,.3)*leak*smoothstep(.15,.8,1.-edge)*smoothstep(2.2,.3,abs(at.x))*step(.08,at.y);
  gl_FragColor=vec4(c,1.);
}
`;

export const shadowFragment = 'void main(){gl_FragColor=vec4(1.);}';

// The picture is drawn with four samples a pixel: cut paper is all edges. Then
// it goes into the scene, with its depth for the lens.
export function screen(w) {
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, stencilBuffer: false });
  target.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const plate = shader(
    { shot: uniform(target.texture), deep: uniform(target.depthTexture) },
    'varying vec2 st;void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    `uniform sampler2D shot;uniform highp sampler2D deep;varying vec2 st;
     void main(){gl_FragColor=vec4(texture2D(shot,st).rgb,1.);gl_FragDepth=texture2D(deep,st).x;}`,
  );
  w.scene.add(noCull(new T.PlaneGeometry(2, 2), plate, -100));
  return target;
}
export function shadowMap(size) {
  const target = new T.WebGLRenderTarget(size, size, { type: T.UnsignedByteType, stencilBuffer: false });
  target.depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType);
  target.depthTexture.minFilter = target.depthTexture.magFilter = T.NearestFilter;
  return target;
}
