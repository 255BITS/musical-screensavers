import * as T from 'three';
import { uniform, noCull, shader, additive } from '../../world.js';
import { noiseGLSL } from '../../shaders.js';
import { Pass, target, tall, wide } from './reliquary-cloud.js';

// Particles become stone. Each one is a small soft disc that knows its normal and its heat. The
// discs that face us are blended where they touch, which gives one smooth skin with a true
// depth. A lamp casts a shadow over it and through the dusty air in front of it.
const count = wide * tall;
const airs = 0.5; // The air is worked out at half the size.
const mapSize = 1024;

const flat = /* glsl */ `
varying vec2 st;
void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

// Where the grains are now. They belong to one figure or, in a change, leave it from the head
// down, go once around in a whirl of thin streams, and settle on the next one, its head first.
const storm = /* glsl */ `
precision highp float;
precision highp sampler2D;
${noiseGLSL}
uniform sampler2D ball,fromP,fromN,toP,toN;
uniform mat4 fromAt,toAt;
uniform vec4 fromIs,toIs; // foot and top of the figure, how much of its foot crumbles, whether it is all dust
uniform vec4 change; // how far, which way around, the calm of the audience, the strength of the break
uniform float clock,swift,heave;
uniform vec4 pull; // gather, release, trembling, music activity
uniform float bands[12];
layout(location=0) out vec4 place; // and how loose it is; more than one while it flies
layout(location=1) out vec4 facing; // and how hot
layout(location=3) out vec4 girth; // how large a grain has to be to touch the next
layout(location=2) out vec4 mark; // the voice it sings with, two numbers of its own, its light when it is loose
vec3 swirl(vec3 p){ // A field without sources, so that dust never piles up
  vec3 v=vec3(sin(p.y*1.9+1.7)+cos(p.z*2.3+9.2),sin(p.z*2.1+3.1)+cos(p.x*1.7+1.7),sin(p.x*2.2+9.2)+cos(p.y*2.+3.1));
  vec3 q=p*2.13+v*.6;
  return v+.6*vec3(sin(q.y*1.9)+cos(q.z*2.3),sin(q.z*2.1)+cos(q.x*1.7),sin(q.x*2.2)+cos(q.y*2.));
}
float patchy(vec3 x){return .5+.25*(sin(dot(x,vec3(7.1,3.3,-5.2)))+sin(dot(x,vec3(-4.1,8.7,6.3))+1.7*x.y));}
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy);
  vec3 x=texelFetch(ball,at,0).xyz;
  vec4 a=texelFetch(fromP,at,0),b=texelFetch(toP,at,0);
  vec3 na=texelFetch(fromN,at,0).xyz,nb=texelFetch(toN,at,0).xyz;
  float rnd=hash21(vec2(at)+.5),two=hash21(vec2(at.yx)*1.37+7.);
  float ha=clamp((a.y-fromIs.x)/(fromIs.y-fromIs.x),0.,1.),hb=clamp((b.y-toIs.x)/(toIs.y-toIs.x),0.,1.);
  // The edge of the break is ragged, and runs ahead along the cracks.
  float rag=.7*patchy(x*1.6)+.3*rnd;
  if(fromIs.w>.5)ha=1.-length(a.xz);
  if(toIs.w>.5)hb=1.-length(b.xz);
  float leaves=.02+.46*(1.-ha)+.09*rag,lands=max(.4+.46*(1.-hb)+.09*rag,leaves+.32);
  float s=clamp((change.x-leaves)/(lands-leaves),0.,1.);
  bool there=s>=1.;
  float fly=pow(sin(3.14159*s),.8)*step(s,.9999);
  float e=s*s*s*(s*(6.*s-15.)+10.);
  // Breath: the song presses from within, a voice for each part of the body.
  float lane=6.+5.9*sin(dot(x,vec3(2.1,1.3,-1.7))+.21*swift);
  int k=int(lane);
  float voice=mix(bands[k],bands[(k+1)%12],fract(lane));
  float press=.007*voice*sin(3.*dot(x,vec3(1.,2.,1.5))-1.3*swift)+pull.x*.012*sin(41.*dot(x,vec3(.3,.8,.5))+19.*clock)*pull.z;
  a.xyz=a.xyz*(1.+heave)+na*press;b.xyz=b.xyz*(1.+heave)+nb*press;
  vec3 pa=(fromAt*vec4(a.xyz,1.)).xyz,pb=(toAt*vec4(b.xyz,1.)).xyz;
  vec3 p=mix(pa,pb,e);
  // Streams: grains with the same number share one ribbon of the whirl, spread along it by their time.
  float thread=floor(rnd*22.),h1=hash21(vec2(thread,3.7)),h2=hash21(vec2(thread,9.1));
  vec3 own=vec3(hash21(vec2(at)+2.3),two,hash21(vec2(at)+8.9))-.5;
  float wide_=.4+1.25*h1,angle=6.28319*e*change.y,c=cos(angle),d=sin(angle);
  p.xz=mat2(c,-d,d,c)*p.xz;
  float turn_=thread*2.4+angle*1.35+.4*sin(thread+.3*clock);
  vec3 ribbon=vec3(wide_*cos(turn_),1.2*(1.-2.*h2)+.3*sin(turn_*1.7+thread)+.5-e,-wide_*sin(turn_)*.8);
  ribbon+=own*own*own*(.12+1.1*h2*h2)+.12*swirl(ribbon*.9+vec3(0.,.2*clock,h1*5.))+.03*swirl(ribbon*3.1+own*.4);
  p=mix(p,ribbon,.97*smoothstep(0.,.3,s)*smoothstep(1.,.7,s));
  p+=fly*.05*swirl(p*1.1+vec3(0.,.17*clock,0.));
  // A great break throws them outward first.
  p*=1.+change.w*fly*(1.-s)*.7;
  // How far the skin is stretched here. Where it hangs in threads between two limbs it is dust for
  // good, and so is what the network itself does not trust.
  int id=at.y*${wide}+at.x;
  const int steps[7]=int[7](55,89,144,233,377,610,987);
  float stretch=0.,size=length((there?toAt:fromAt)[0].xyz);
  vec3 here=there?texelFetch(toP,at,0).xyz:texelFetch(fromP,at,0).xyz;
  for(int i=0;i<14;i++){
    int j=id+(i<7?steps[i]:-steps[i-7]);
    if(j<0||j>=${count})continue;
    ivec2 q=ivec2(j%${wide},j/${wide});
    float d=distance(texelFetch(ball,q,0).xyz,x);
    if(d<.03)stretch=max(stretch,distance(there?texelFetch(toP,q,0).xyz:texelFetch(fromP,q,0).xyz,here)/d);
  }
  float torn=max(smoothstep(4.,5.5,stretch),1.-smoothstep(-1.,1.,there?b.w:a.w));
  if(s>0.&&!there)torn=0.;
  girth=vec4(clamp(stretch*.0068,.0065,.0175)*size,0.,0.,0.);
  vec3 n=there?nb:na;
  n=normalize(mat3(there?toAt:fromAt)*n);
  // Dust catches the silhouette. Keep the centre intact even on a swell.
  float low=there?hb:ha,crumbles=there?toIs.z:fromIs.z;
  float life=fract(.043*swift*(1.+two)+rnd*17.);
  float rim=1.-smoothstep(.08,.57,abs(n.z));
  float shed=.994-(.024+.092*pull.w)*rim-.27*crumbles*(1.-smoothstep(0.,.18,low));
  shed=smoothstep(shed,shed+.018,fract(rnd*91.7+two*3.));
  float off=shed*smoothstep(0.,.25,life)*(1.-fly);
  p+=off*(n*.3*life+vec3(.1,.34-.8*step(low,.2),0.)*life*life+.12*life*swirl(p*1.2+.25*clock));
  bool dusty=(there?toIs.w:fromIs.w)>.5;
  float loose=max(max(off,torn),dusty?1.:0.);
  float moves=s>0.&&s<1.?1.:0.;
  loose=max(loose,moves*smoothstep(0.,.02,min(s,1.-s)));
  // Only the seam glows, where the stone is about to part or has just closed.
  float seam=there?exp(-(change.x-lands)*60.)*step(toIs.w,.5):exp(-max(0.,leaves-change.x)*70.)*step(fromIs.w,.5)*smoothstep(0.,.03,change.x);
  place=vec4(p,loose+moves*fly);
  facing=vec4(n,moves>0.?.8*exp(-11.*s)*step(fromIs.w,.5)+.5*exp(-16.*(1.-s))*step(toIs.w,.5):.8*seam*smoothstep(.04,.2,low));
  mark=vec4(voice,two,h1,dusty||moves>0.?1.:(off*smoothstep(1.,.55,life)+(1.-off))*(1.-torn*.8));
}`;

const splat = (near, body) => /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D place,facing,mark,girth;
uniform mat4 look,lens;
uniform vec3 eye;
uniform float sizeAt,grain;
out vec3 vF;
out vec4 vN;
out vec4 vM;
void main(){
  ivec2 at=ivec2(gl_VertexID%${wide},gl_VertexID/${wide});
  vec4 p=texelFetch(place,at,0),n=texelFetch(facing,at,0);
  vec4 w=vec4(p.xyz,1.);
  vec3 m=n.xyz;
  vec4 v=look*w;
  gl_Position=lens*v;
  // Seen from the side a disc is an ellipse, so that no outline is a string of beads.
  vF=normalize(mat3(look)*m);vF=vec3(vF.xy*vec2(1.,-1.),0.)/max(abs(vF.z),.22);
  float solid=1.-smoothstep(.02,.12,p.w);
  ${body}
  gl_PointSize=min(sizeAt*grain*texelFetch(girth,at,0).x*solid/max(.05,gl_Position.w),64.);
  if(solid<.05)gl_Position=vec4(9.,9.,9.,1.);
}`;
// Depth only. Every color of the target still has to be written.
const none = (n) => /* glsl */ `precision highp float;
layout(location=0) out vec4 a;
${n > 1 ? 'layout(location=1) out vec4 b;' : ''}
in vec3 vF;
void main(){vec2 q=gl_PointCoord*2.-1.;float t=dot(q,vF.xy);if(dot(q,q)+t*t>1.)discard;a=vec4(0.);${n > 1 ? 'b=a;' : ''}}`;

class Dots {
  // Three draws all of this with one call: only the number of the vertex is read.
  constructor(vertex, fragment, uniforms, extra) {
    const g = new T.BufferGeometry();
    g.setDrawRange(0, count);
    this.points = new T.Points(
      g,
      new T.ShaderMaterial({
        uniforms,
        vertexShader: vertex,
        fragmentShader: fragment,
        glslVersion: T.GLSL3,
        ...extra,
      }),
    );
    this.points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(this.points);
    this.camera = new T.Camera();
  }
  draw(renderer, to) {
    renderer.setRenderTarget(to);
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

const common = /* glsl */ `
${noiseGLSL}
uniform sampler2D skin,flesh,dark;
uniform mat4 lampView,back;
uniform vec3 eye,lamp;
uniform float clock;
// Depth is kept as the distance from the middle of the figure, which half a float holds well.
float depthAt(vec2 y,float w){return y.y/max(.001,w)+length(eye);}
vec3 rayAt(vec2 st){vec4 q=back*vec4(st*2.-1.,.5,1.);return normalize(q.xyz/q.w-eye);}
// How much of the lamp comes by the stone at w, and through the ragged window in front of it.
float litAt(vec3 w,float bias){
  vec3 q=(lampView*vec4(w,1.)).xyz*.5+.5;
  return texture2D(dark,q.xy).x>q.z-bias?1.:0.;
}`;

// The lamp stands behind a tall window: three lancets, a rose above them, and iron in between.
const windowGLSL = /* glsl */ `
float lancet(vec2 p,float w,float h){ // Inside is below zero
  float side=abs(p.x)-w;
  vec2 a=vec2(abs(p.x)+w*.9,p.y-h);
  return p.y>h?length(a)-1.9*w:max(side,-1.15-p.y);
}
float panes(vec2 p){
  float d=lancet(p,.3,.42);
  d=min(d,lancet(vec2(abs(p.x)-.74,p.y),.27,.12));
  d=min(d,length(vec2(abs(p.x)-.45,p.y-1.02))-.17);
  float open=smoothstep(.05,-.05,d);
  float iron=min(abs(fract(p.y*2.6)-.5)*.38,abs(abs(p.x)-(abs(p.x)>.4?.74:0.)));
  return open*(1.-.8*smoothstep(.03,.012,iron));
}`;

// Occlusion of the stone and lamplight in the air, at half size.
const air = /* glsl */ `
varying vec2 st;
${common}
${windowGLSL}
uniform vec3 ahead;
uniform vec2 px;
uniform float reach;
void main(){
  float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec4 a=texture2D(skin,st),b=texture2D(flesh,st);
  float there=smoothstep(.05,.4,a.w),z=depthAt(b.xy,a.w);
  float shut=0.;
  if(there>0.){
    vec3 n=normalize(a.xyz);
    vec3 dir=rayAt(st),w=eye+dir*z/dot(dir,ahead);
    float turn=dither*6.2832;
    for(int i=0;i<12;i++){
      float r=(float(i)+.5)/12.,t=turn+float(i)*2.39996;
      vec2 o=vec2(cos(t),sin(t))*r*reach/z*vec2(px.y/px.x,1.)*(i%2==0?1.:.35);
      vec4 c=texture2D(skin,st+o);
      if(c.w<.1)continue;
      float y=depthAt(texture2D(flesh,st+o).xy,c.w);
      vec3 e=rayAt(st+o);
      vec3 g=eye+e*y/dot(e,ahead)-w;
      float far=length(g);
      shut+=max(0.,dot(n,g)/max(far,.001)-.12)*(1.-smoothstep(.25,.75,far));
    }
    shut=clamp(1.-shut/12.*2.1,0.,1.);
  } else shut=1.;
  // Sixteen steps through the ball of light around the figure.
  vec3 dir=rayAt(st);
  float mid=-dot(eye,dir),off=length(eye+dir*mid),wide_=4.6;
  float half_=sqrt(max(0.,wide_*wide_-off*off));
  float from=max(.2,mid-half_),to=mid+half_;
  if(there>.5)to=min(to,z/dot(dir,ahead));
  float glow=0.,step_=max(0.,to-from)/16.;
  for(int i=0;i<16;i++){
    vec3 w=eye+dir*(from+(float(i)+dither)*step_);
    float d=length(w);
    vec3 q=(lampView*vec4(w,1.)).xyz;
    float beam=panes(q.xy*1.45);
    if(beam<.01)continue;
    float smoke=.25+1.1*noise(w.xy*1.3+vec2(w.z,-.13*clock)+.3*sin(w.yx*2.+.2*clock));
    glow+=beam*litAt(w,.004)*smoke*smoothstep(4.6,1.5,d);
  }
  gl_FragColor=vec4(shut,glow*step_*.0085,0.,1.);
}`;

const finish = /* glsl */ `
varying vec2 st;
${common}
${windowGLSL}
uniform sampler2D haze;
uniform vec2 hazePx;
uniform vec3 lampTint,rimTint,coolTint,veinTint,stoneTint;
uniform vec4 stuff; // metal, gloss, veins, glow of the veins
uniform vec3 ahead;
uniform float heat,dim,swift,film,space;
uniform sampler2D behind;
vec3 ember(float t){ // Metal from dull red to white
  return vec3(.5,.015,.0)*smoothstep(0.,.4,t)+vec3(.9,.2,.015)*smoothstep(.3,.8,t)+vec3(1.,.55,.2)*smoothstep(.75,1.4,t)*1.6;
}
float hash31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float solid(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec2 e=vec2(0.,1.);
  return mix(mix(mix(hash31(i),hash31(i+e.yxx),f.x),mix(hash31(i+e.xyx),hash31(i+e.yyx),f.x),f.y),
    mix(mix(hash31(i+e.xxy),hash31(i+e.yxy),f.x),mix(hash31(i+e.xyy),hash31(i+1.),f.x),f.y),f.z);
}
float ggx(vec3 n,vec3 h,float r){float a=r*r,d=max(0.,dot(n,h));d=d*d*(a*a-1.)+1.;return a*a/(3.14159*d*d);}
// A dark hall with a few tall windows, for the metal to look at.
vec3 hall(vec3 r,float rough){
  float w=.06+rough*.7,az=atan(r.x,r.z);
  float bars=0.;
  for(int i=0;i<4;i++){
    float a=-2.4+1.5*float(i)+.3*sin(float(i)*4.);
    bars+=smoothstep(w+.1,0.,abs(az-a))*smoothstep(-.35-w,.05,r.y)*smoothstep(.95+w,.55,r.y)*(.5+.5*fract(float(i)*.618));
  }
  return coolTint*bars*.9+lampTint*.6*smoothstep(1.-w*1.6,1.,dot(r,normalize(lamp)))+coolTint*.05*max(0.,r.y+.3);
}
void main(){
  vec4 a=texture2D(skin,st),b=texture2D(flesh,st);
  vec3 dir=rayAt(st);
  vec2 q=vec2(0.);
  for(int i=0;i<4;i++)q+=texture2D(haze,st+hazePx*(vec2(i&1,i>>1)*1.6-.8)).xy*.25;
  vec3 c=vec3(0.);float cover=0.;
  if(a.w>.02){
    cover=smoothstep(.03,.3,a.w);
    vec3 n=normalize(a.xyz);
    float hot=max(0.,b.x/a.w)*heat,z=depthAt(b.xy,a.w),voice=b.z/a.w;
    vec3 w=eye+dir*z/dot(dir,ahead);
    vec3 v=-dir,l=normalize(lamp-w);
    float soft=0.;
    float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;
    for(int i=0;i<6;i++){
      float t=turn+float(i)*2.4;
      soft+=litAt(w+n*.035+.03*sqrt(float(i)/6.+.05)*(vec3(cos(t),sin(t),cos(t*1.7))),.0035);
    }
    soft/=6.;
    float ao=q.x;
    float metal=stuff.x;
    // Marks of the chisel and the weather, too fine for the particles.
    vec3 o=w*7.,g=abs(n);
    vec2 e=vec2(.09,0.);
    vec2 s2=g.z>max(g.x,g.y)?o.xy:g.x>g.y?o.zy:o.xz;
    float h0=fbm(s2),hx=fbm(s2+e.xy),hy=fbm(s2+e.yx);
    vec3 tx=normalize(cross(n,vec3(.02,1.,.03))),ty=cross(n,tx);
    // Veins run through the whole block; the surface only cuts them. x is the line, y the glow about it.
    vec3 bent=w*1.35+31.+.9*vec3(solid(w*2.3),solid(w*2.3+7.),solid(w*2.3+13.));
    float block=solid(bent);
    vec2 lines=vec2(block,solid(bent*2.7+3.))+.025*h0;
    // Divided by its slope a line is as thin everywhere, and where there is no slope there is no line.
    float slope=length(vec2(solid(bent+.15*tx)-block,solid(bent+.15*ty)-block))*9.;
    vec2 off=abs(lines-.51)/vec2(max(slope,.8),1.8),there=vec2(smoothstep(.5,1.1,slope),1.);
    there*=smoothstep(.42,.62,solid(w*1.1+20.))*vec2(1.,.7)*smoothstep(.93,.45,dot(n,v)); // A line across a face would be a second mouth.
    vec2 thin=smoothstep(vec2(.02,.012),vec2(.007,.004),off)*there,wide_=smoothstep(vec2(.12,.07),vec2(0.),off)*there;
    float vein=max(thin.x,thin.y),about=max(wide_.x,wide_.y);
    float p0=fbm(s2*4.3+7.),px_=fbm(s2*4.3+7.+vec2(.12,0.)),py_=fbm(s2*4.3+7.+vec2(0.,.12));
    float worn=smoothstep(.25,.8,h0),pit=smoothstep(.42,.26,p0);
    n=normalize(n-(tx*(.6*(hx-h0)+.5*(px_-p0))+ty*(.6*(hy-h0)+.5*(py_-p0)))*(1.-.6*stuff.y));
    float rough=mix(.7,.2,stuff.y)+.16*(1.-worn);
    vec3 base=mix(stoneTint,veinTint,vein*stuff.z)*(.74+.36*worn)*(1.-.22*pit)*(.8+.4*p0);
    base*=mix(vec3(.5,.42,.36),vec3(1.),smoothstep(.25,.95,ao)); // Dirt stays in the folds.
    float lit=max(0.,dot(n,l));
    vec3 wrap=pow(vec3(clamp((dot(n,l)+.22)/1.22,0.,1.)),vec3(1.4,1.9,2.3));
    vec3 day=lampTint*mix(wrap*ao*ao*vec3(.1,.066,.054)*(1.-metal),vec3(lit),soft);
    vec3 h=normalize(l+v);
    float f=pow(1.-max(0.,dot(n,v)),5.);
    vec3 f0=mix(vec3(.04),base,metal);
    vec3 fr=f0+(1.-f0)*f*(1.-rough);
    vec3 shine=fr*ggx(n,h,rough)*lit*soft*lampTint*.55;
    vec3 mirror=fr*hall(reflect(dir,n),rough)*mix(.5,1.5,metal)*ao;
    // Oil on the surface: a color for every angle.
    float nv=max(0.,dot(n,v));
    float turned=3.*nv+1.1*h0+1.3*solid(w*1.2)+.12*clock;
    vec3 oil=mix(rimTint,mix(coolTint,veinTint,.55),.5+.5*sin(6.2832*.5*turned));
    mirror=mix(mirror,mirror*(oil*2.4+.35),film)+film*oil*pow(1.-nv,1.8)*.3*ao;
    // One colored light behind and below, on the side away from the lamp.
    vec3 lb=normalize(cross(vec3(0.,1.,0.),l)*(dot(cross(vec3(0.,1.,0.),l),ahead)>0.?1.:-1.)*.75-normalize(vec3(l.x,.0,l.z))*.55+vec3(0.,-.12,0.));
    float back_=max(0.,dot(n,lb));
    vec3 side=1.7*rimTint*(back_*back_*(.5*base+.1)+.8*back_*fr*2.+ggx(n,normalize(lb+v),rough+.1)*back_*fr*.5)*smoothstep(.1,.8,ao);
    vec3 night=coolTint*base*(.02+.05*max(0.,.4+.6*n.y))*ao;
    vec3 stone=base*(1.-metal*.9)*day*mix(.45,1.,ao)+night+shine+mirror+side;
    // Heat breaks out in the folds and the cracks first, and songs run in the veins.
    float seam=.55*(1.-h0)+.35*vein+.5*(1.-ao);
    float fire=clamp(hot*1.5-.55+seam*.75*min(1.,hot*3.),0.,1.4)*smoothstep(.02,.2,hot);
    stone=mix(stone,stone*.3,smoothstep(.1,.8,fire));
    stone+=ember(fire);
    float pulse=.12+voice*(.5+.5*sin(9.*solid(w*.9+5.)+3.*w.y-1.1*swift));
    stone+=veinTint*stuff.w*(vein*(.12+1.7*pulse)+about*about*.16*pulse);
    c=stone*dim;
  }
  c=mix(texture2D(behind,st).rgb,c,cover);
  c+=lampTint/max(.6,lampTint.r)*1.1*q.y*dim*(1.-.93*space);
  gl_FragColor=vec4(c,1.);
}`;

// What is not stone at the moment.
const dust = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D place,facing,mark,skin,flesh,dark;
uniform mat4 lampView;
uniform vec3 eye;
uniform vec3 lampTint,rimTint,coolTint;
uniform float sizeAt,clock,dim,space;
varying vec3 vC;
void main(){
  ivec2 at=ivec2(gl_VertexID%${wide},gl_VertexID/${wide});
  vec4 p=texelFetch(place,at,0);
  gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=1.;vC=vec3(0.);
  if(p.w<.03)return;
  vec4 f=texelFetch(facing,at,0),m=texelFetch(mark,at,0);
  vec4 w=vec4(p.xyz,1.),v=viewMatrix*w;
  vec4 clip=projectionMatrix*v;
  vec2 st=clip.xy/clip.w*.5+.5;
  vec4 a=textureLod(skin,st,0.);
  if(a.w>.15&&textureLod(flesh,st,0.).y/a.w+length(eye)<-v.z-.03)return;
  vec3 q=(lampView*w).xyz*.5+.5;
  float lit=texture(dark,q.xy).x>q.z-.004?1.:0.;
  float r=length(p.xyz)/2.1,fly=clamp(p.w-1.,0.,1.);p.w=min(p.w,1.);
  float star=smoothstep(.95,1.,m.y);
  vec3 tint=mix(vec3(1.,.74,.46),coolTint*2.2,smoothstep(.05,.75,r));
  tint=mix(tint,rimTint*2.6,step(.86,fract(m.z*37.))*smoothstep(.15,.4,r));
  vec3 far=tint*(.5+.15*exp(-r*r*9.)+2.4*star)*(1.-.5*exp(-r*r*30.))*(.75+.25*sin(clock*(1.+2.*m.y)+40.*m.z));
  // The streams catch the lamp, and here and there the colored light behind.
  vec3 lamp_=lampTint/max(lampTint.r,max(lampTint.g,lampTint.b));
  vec3 close_=lampTint*(.02+.3*lit)*(.25+1.6*star);
  close_=mix(close_,mix(mix(vec3(1.,.5,.17),lamp_*lamp_,.16)*(.4+.6*lit),rimTint,step(.62,m.z))*(1.5+3.*star),fly);
  vC=mix(close_,far,space)*smoothstep(.0,.4,p.w)*min(1.,m.w*9.+.55)*dim;
  vC+=vec3(1.,.3,.05)*f.w*f.w*1.6*p.w*dim;
  float size=sizeAt*mix(.0014+.0014*star+.0002*fly,.0025+.0038*star,space)/clip.w;
  vC*=min(1.,size*size);
  gl_PointSize=clamp(size*2.2,1.7,22.);
  gl_Position=clip;
}`;
const speck = /* glsl */ `
varying vec3 vC;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);gl_FragColor=vec4(vC,max(0.,exp(-r*3.2)-.04));}`;

export class Light {
  constructor(w, cloud, hall, tints) {
    this.hall = hall;
    this.w = w;
    this.cloud = cloud;
    this.now = target(wide, tall, { count: 4 });
    this.map = new T.WebGLRenderTarget(mapSize, mapSize, {
      depthBuffer: true,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    });
    this.map.depthTexture = new T.DepthTexture(mapSize, mapSize, T.UnsignedIntType);
    this.map.depthTexture.minFilter = this.map.depthTexture.magFilter = T.NearestFilter;
    this.skin = new T.WebGLRenderTarget(4, 4, { count: 2, type: T.HalfFloatType, depthBuffer: true });
    this.haze = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
    const [place, facing, mark, girth] = this.now.textures.map(uniform);
    const m4 = () => uniform(new T.Matrix4()),
      v3 = (x = 0, y = 0, z = 0) => uniform(new T.Vector3(x, y, z));
    const clock = w.uniforms.clock;
    const u = (this.u = {
      lampView: m4(),
      back: m4(),
      eye: v3(),
      ahead: v3(0, 0, -1),
      lamp: v3(3, 5, 4),
      pull: uniform(new T.Vector4()),
      heave: uniform(0),
      heat: uniform(1),
      space: uniform(0),
      swift: w.uniforms.swift,
      film: uniform(0),
      dim: uniform(1),
      stuff: uniform(new T.Vector4(0, 0.4, 1, 0.3)),
      ...tints,
    });
    this.lampLook = m4();
    this.lampLens = uniform(new T.Matrix4().makeOrthographic(-2.6, 2.6, 2.6, -2.6, 0.5, 14));
    this.lampSize = uniform(mapSize / 2.6);
    const at = () => uniform(new T.Vector4()),
      map = () => uniform(cloud.slots[0].rt.textures[0]);
    this.move = { fromP: map(), fromN: map(), toP: map(), toN: map(), fromAt: m4(), toAt: m4() };
    Object.assign(this.move, { fromIs: at(), toIs: at(), change: at() });
    this.storm = new Pass(storm, {
      ...this.move,
      ball: uniform(cloud.ball),
      clock,
      swift: w.uniforms.swift,
      bands: w.uniforms.spectrum,
      pull: u.pull,
      heave: u.heave,
    });
    const cam = { look: m4(), lens: m4(), sizeAt: uniform(1), eye: u.eye };
    this.cam = cam;
    const base = { place, facing, mark, girth };
    const seen = 'if(dot(m,eye-w.xyz)<-.02)solid=0.;';
    this.shade = new Dots(
      splat(false, ''),
      none(1),
      {
        ...base,
        look: this.lampLook,
        lens: this.lampLens,
        sizeAt: this.lampSize,
        eye: u.lamp,
        grain: uniform(1.5),
      },
      {},
    );
    this.floor = new Dots(
      splat(true, `${seen} gl_Position=lens*(v-vec4(0.,0.,.022,0.));`),
      none(2),
      { ...base, ...cam, grain: uniform(1) },
      { colorWrite: false },
    );
    this.coat = new Dots(
      splat(true, `${seen} vN=vec4(m,-v.z-length(eye)); vM=vec4(n.w,texelFetch(mark,at,0).x,0.,0.);`),
      /* glsl */ `precision highp float;
      in vec3 vF;
      in vec4 vN,vM;
      layout(location=0) out vec4 skin;
      layout(location=1) out vec4 flesh;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float t=dot(q,vF.xy),r=dot(q,q)+t*t;if(r>1.)discard;
        float k=(1.-r)*(1.-r)*.5;
        skin=vec4(vN.xyz,1.)*k;
        flesh=vec4(vM.x,vN.w,vM.y,0.)*k;
      }`,
      { ...base, ...cam, grain: uniform(1.15) },
      {
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneFactor,
        depthWrite: false,
      },
    );
    const shared = {
      skin: uniform(this.skin.textures[0]),
      flesh: uniform(this.skin.textures[1]),
      dark: uniform(this.map.depthTexture),
      clock,
      ...u,
    };
    this.air = noCull(
      new T.PlaneGeometry(2, 2),
      shader({ ...shared, px: uniform(new T.Vector2(1, 1)), reach: uniform(0.42) }, flat, air, {
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.airs = new T.Scene();
    this.airs.add(this.air);
    this.flat = new T.Camera();
    this.wall = noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        {
          ...shared,
          haze: uniform(this.haze.texture),
          hazePx: uniform(new T.Vector2()),
          behind: uniform(hall.rt.texture),
        },
        flat,
        finish,
        { depthTest: false, depthWrite: false },
      ),
      -50,
    );
    const g = new T.BufferGeometry();
    g.setDrawRange(0, count);
    this.dust = new T.Points(
      g,
      shader({ ...shared, place, facing, mark, sizeAt: cam.sizeAt }, dust, speck, additive),
    );
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 5;
    w.scene.add(this.wall, this.dust);
    this.stages = [
      hall.scene,
      this.storm.scene,
      this.shade.scene,
      this.floor.scene,
      this.coat.scene,
      this.airs,
    ];
    this.up = new T.Vector3(0, 1, 0);
    this.gaze = new T.Matrix4();
  }
  draw(renderer, width, height) {
    const { w, u, cam, skin, haze } = this,
      { camera } = w;
    // The stone is worked out at 1080 lines at most; the dust always at full size.
    const scale = Math.min(1, 1080 / height),
      sw = Math.max(2, Math.round(width * scale)),
      sh = Math.max(2, Math.round(height * scale));
    if (skin.width !== sw || skin.height !== sh) {
      skin.setSize(sw, sh);
      haze.setSize(Math.ceil(sw * airs), Math.ceil(sh * airs));
      this.wall.material.uniforms.hazePx.value.set(1 / haze.width, 1 / haze.height);
      this.air.material.uniforms.px.value.set(1 / sw, 1 / sh);
    }
    cam.look.value.copy(camera.matrixWorldInverse);
    cam.lens.value.copy(camera.projectionMatrix);
    u.eye.value.copy(camera.position);
    camera.getWorldDirection(u.ahead.value);
    u.back.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    this.gaze.lookAt(u.lamp.value, new T.Vector3(), this.up).setPosition(u.lamp.value);
    this.lampLook.value.copy(this.gaze).invert();
    u.lampView.value.multiplyMatrices(this.lampLens.value, this.lampLook.value);
    const from = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    const paper = new T.Color(),
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(paper);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    this.hall.draw(renderer, width, height);
    this.storm.draw(renderer, this.now);
    this.shade.draw(renderer, this.map);
    cam.sizeAt.value = sh * camera.projectionMatrix.elements[5];
    this.floor.draw(renderer, skin);
    renderer.autoClear = false;
    this.coat.draw(renderer, skin);
    renderer.autoClear = true;
    renderer.setRenderTarget(haze);
    renderer.render(this.airs, this.flat);
    cam.sizeAt.value = height * camera.projectionMatrix.elements[5];
    renderer.setClearColor(paper, alpha);
    renderer.autoClear = auto;
    renderer.setRenderTarget(from);
  }
  dispose() {
    for (const t of [this.now, this.map, this.skin, this.haze]) t.dispose();
    this.map.depthTexture.dispose();
    for (const d of [this.storm, this.shade, this.floor, this.coat]) d.dispose();
    for (const m of [this.air]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
