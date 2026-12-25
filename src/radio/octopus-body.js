import * as T from 'three';
import { uniform } from '../world.js';
import { sheet, scatter } from './stage.js';
import { globe } from './ocean.js';
import { girth, tall } from './octopus-pots.js';
import { actors, cargo, lightGLSL, print } from './octopus-hold.js';
import { roughGLSL, wareGLSL } from './octopus-ware.js';
import { drops, landedGLSL, splashGLSL } from './octopus-drops.js';

export const knots = 97;
// Three rows for each arm: where it is and how thick, its way and the way its
// cups look, how far it is off the clay. Then the picture of it, unrolled.
export const rows = 32;
export { print };
const cups = 24;

const spine = /* glsl */ `
uniform highp sampler2D armature;
vec4 row(int n,float u){
  float x=clamp(u,0.,1.)*${knots - 1}.;
  int i=min(int(x),${knots - 2});
  return mix(texelFetch(armature,ivec2(i,n),0),texelFetch(armature,ivec2(i+1,n),0),x-float(i));
}
vec3 base,axis,up,side;
float r,off;
void frame(int arm,float u){
  vec4 a=row(arm*3,u),b=row(arm*3+1,u),c=row(arm*3+2,u);
  base=a.xyz;r=a.w;off=b.w;
  axis=normalize(b.xyz+vec3(1e-6));
  up=c.xyz-axis*dot(c.xyz,axis);
  up=normalize(up+vec3(0.,0.,1e-5));
  side=cross(axis,up);
}
`;
const looks = /* glsl */ `
uniform vec4 bodyAt,mood,look;
uniform mat3 bodyTurn;
uniform float flood,bloomK[8],stalk[8],puff,cling;
uniform vec3 coatDye[3];
uniform float hidden; // how far it has taken the color of its pot
uniform vec3 charge; // the color it is about to burst into
`;
const flesh = /* glsl */ `
${globe}
// Nothing soft goes through fired clay. How far from the middle of the pot, at
// this height, there is water again.
float shut(float y){return (clayR(potKind,min(y,${tall.toFixed(1)}))+.014)*smoothstep(${(tall + 0.12).toFixed(2)},${(tall - 0.06).toFixed(2)},y);}
vec3 outside(vec3 g,float much){
  float l=length(g.xz),room=shut(g.y),o=l-room;
  float to=room+.5*(o+sqrt(o*o+.0006));
  g.xz*=mix(1.,to/max(l,.001),much);
  return g;
}
// From the model to the pot: a flat picture on the clay at first, which swells
// out of it into a body that swims, tucks itself in and squeezes through
// whatever is there. g: the place in the picture.
vec3 settle(vec3 q,vec2 g,float layer){
  vec3 way,f=vec3(0.);
  if(mood.x<1.)f=onClay(potKind,vec3(g.x*${print.size},${print.y}+${print.size}*(g.y-.42*max(0.,g.y-.9)),layer),way);
  float high=max(0.,q.y-.9);
  q.y-=high*.38*mood.y;
  q.xz*=1.-.12*mood.y;
  q=bodyAt.xyz+bodyTurn*q*bodyAt.w;
  if(mood.z>0.){
    float l=length(q.xz),rise=max(0.,q.y-${(tall - 0.05).toFixed(2)});
    float room=clayR(potKind,min(q.y,${tall.toFixed(1)}))-.075+9.*rise*rise;
    q.xz*=mix(1.,pow(1.+pow(l/max(room,.02),5.),-.2),mood.z);
  }
  return outside(mix(f,q,mood.x),smoothstep(0.,.12,mood.x)*(1.-mood.z));
}
const vec3 socket=vec3(.47,.98,.36);
// The loose skin: a head on a skirt, and behind it a heavy bag which has
// fallen over to one side and drags.
vec3 torso(vec2 uv){
  float a=tau*uv.x-pi,t=mix(uv.y,.5-.5*cos(pi*uv.y),.6);
  vec3 o=vec3(sin(a),0.,cos(a)),q;
  float fold=noise(vec2(o.x*1.7+t*9.,o.z*1.7-t*6.)+salt);
  if(t<.42){
    float k=t/.42,l=(.4+.18*smoothstep(.15,.72,k)-.04*smoothstep(.75,1.,k))*sqrt(1.-sq(1.-min(1.,k*2.2)));
    l*=1.+.035*sin(30.*k+5.*fold)*smoothstep(.65,.8,k)*smoothstep(1.,.85,k);
    q=vec3(o.x*l,mix(-.3,1.04,k),o.z*l*.9);
  }else{
    float s=(t-.42)/.58;
    float lean_=max(.1,(2.55+.2*sin(.47*swift)-.5*puff)*(1.-.8*mood.z*(1.-.75*mood.y)));
    float side_=1.1+.3*sin(.31*swift+2.);
    vec3 dir=vec3(sin(side_),0.,-cos(side_));
    float th=lean_*s,od=dot(o,dir);
    // Neck and bag meet without a step.
    float past=smoothstep(0.,.14,s);
    vec3 e=o*vec3(1.,1.,mix(.9,1.,past));od=dot(e,dir);
    e=e-od*dir+od*(cos(th)*dir-vec3(0.,sin(th),0.));
    // It breathes through the bag, and the bag wrinkles where it empties.
    float l=mix(.54,.9*(1.+.055*cos(1.63*swift)+.05*mass.x+.2*puff),smoothstep(0.,.62,s))*sqrt(max(0.,1.-pow(s,3.4)));
    // Most of the bag stays below when it only looks out.
    l*=1.-.2*mood.y;
    l*=1.-past*(.07*sq(1.-abs(2.*fold-1.))*(1.-.6*puff)-.025*sin(34.*s+6.*fold)*smoothstep(.5,.0,s));
    q=vec3(0.,1.04,0.)+2.3*(dir*(1.-cos(th))+vec3(0.,sin(th),0.))/lean_+e*l;
    q.y-=.2*sin(pi*s)*(.5-.5*e.y);
  }
  // Warts, which it can raise.
  vec2 g=vec2(uv.x*17.,t*13.);
  vec2 c=floor(g),d=fract(g)-.5;
  float h=hash21(vec2(mod(c.x,17.),c.y)+3.);
  d-=.34*(vec2(fract(h*17.),fract(h*41.))-.5);
  q+=o*.095*h*h*(.55+.6*hidden+.35*punch.y)*exp(-dot(d,d)*22.)*smoothstep(.12,.3,t);
  // The eyes ride in turrets with a hood of skin, and a horn over each.
  float s=q.x<0.?-1.:1.;
  vec3 at_=socket*vec3(s,1.,1.),off_=q-at_;
  q+=normalize(vec3(.7*s,.2,.72))*.17*exp(-dot(off_,off_)*9.);
  off_=q-at_-vec3(.12*s,.21,.1);
  q+=vec3(.06*s,.08,.13)*(1.+.4*look.w)*exp(-dot(off_,off_)*34.);
  off_=q-at_-vec3(.1*s,.3,.02);
  q+=vec3(.09*s,.13,.03)*(.5+.5*hidden)*exp(-dot(off_.xz,off_.xz)*55.-off_.y*off_.y*40.);
  return q;
}
// The same skin as a potter drew it: a hooded bag on a narrow neck.
vec2 glyph(vec2 uv){
  float a=tau*uv.x-pi,t=mix(uv.y,.5-.5*cos(pi*uv.y),.6),y=mix(-.3,2.62,t);
  float s=sat((y-1.06)/1.56);
  float l=y<1.06?mix(.5,.36,smoothstep(.1,1.06,y))*sqrt(1.-sq(1.-min(1.,(y+.3)*2.4)))
    :mix(.36,.7,smoothstep(0.,.42,s))*pow(1.-s*s*sqrt(s),.72);
  l+=.13*bell((y-.8)*6.);
  return vec2(sin(a)*l+.32*s*s,y);
}
// Where an arm leaves, the body swells to meet it, so that they are one skin.
vec3 shoulders(vec3 p,float much){
  if(much<=0.)return p;
  vec3 hub=bodyAt.xyz+bodyTurn*vec3(0.,.22,0.)*bodyAt.w,d=p-hub;
  float l=length(d),reach=l;
  d/=max(l,1e-4);
  for(int i=0;i<8;i++)for(int k=0;k<3;k++){
    vec4 a=texelFetch(armature,ivec2(2+5*k,i*3),0);
    vec3 c=a.xyz-hub;
    // Further out it dives under the skin of the arm, so no hem is left.
    float r=a.w*(k==0?1.02:k==1?.94:.8),b=dot(c,d),r2=r*r,h=(r2-dot(c,c)+b*b)/r2;
    if(h<-.3||b<=0.)continue;
    float to=b+r*sqrt(max(h,0.)),x=max(0.,.09*bodyAt.w-abs(to-reach));
    reach=mix(reach,max(reach,to)+x*x/(.36*bodyAt.w),smoothstep(-.3,.75,h));
  }
  return p+d*(min(reach,l+1.25*bodyAt.w)-l)*much;
}
`;
// Skin is hung between neighbouring arms, and cut out in a bow at the edge.
const webGLSL = /* glsl */ `
float webEnd(float s){
  float bow=sin(pi*s);
  return mix(.26-.12*bow,.43-.1*bow,cling)*mix(1.,.3,mood.z*(1.-cling))
    // On the clay there is only paint: the web grows as the body rises out of it.
    *smoothstep(.3,1.,mood.x);
}
vec3 web(vec2 uv,out vec3 n,out float o){
  int next=idx==0?1:idx==7?6:idx+(idx%2==1?2:-2);
  float s=uv.y,x=uv.x*webEnd(s);
  frame(idx,x);
  vec3 l=base,m=up;
  o=off;
  frame(next,x);
  vec3 q=mix(l,base,s);
  n=normalize(m+up+1e-5);
  o=min(o,off);
  float bow=sin(pi*s);
  q-=n*(.09*o*bow*uv.x*(1.-cling)*(1.+.5*sin(1.1*swift+2.*float(idx)))-.004);
  // Round a pot it lies on the clay, drawn tight.
  if(cling>0.){
    float room=length(q.xz),want=shut(q.y)+.03+.015*sin(23.*s+3.*sin(9.*uv.x));
    q.xz*=mix(1.,max(room,want)/max(room,.01),cling*smoothstep(.35,.55,uv.x));
  }
  return outside(q,(1.-mood.z)*smoothstep(0.,.1,o));
}
`;
// Of the painter's brush, and of the living skin.
const hide = /* glsl */ `
${roughGLSL}${wareGLSL}
// q: a place on the clay. The slip went on thin in places and has worn since.
vec3 glaze(int kind,float edge,vec2 q){
  float brush=noise(q*vec2(9.,41.))*.6+.4*noise(q*vec2(23.,5.));
  vec3 thin=kind==0?vec3(.13,.05,.024):kind==1?vec3(.022,.013,.011):vec3(.36,.22,.12);
  return mix(slipTone(kind),thin,brush*brush*(1.-.6*edge));
}
// The picture shares its cracks and its crust with the clay under it.
vec3 aged(vec3 c,int kind,vec2 q,float seed){
  vec3 worn=ruin(q,seed);
  c=mix(c,clayTone(kind)*.9,.8*worn.z);
  c*=.62+.7*fbm(q*vec2(1.7,3.1)+seed);
  c=mix(c,vec3(.1,.1,.075)*(.4+.9*noise(q*34.)),.8*worn.y);
  return c*(1.-.86*worn.x);
}
// Cells of skin. x: how near the seam, y: which one, z: how far from its middle.
// to: the way to the middle.
vec3 cells(vec2 q,out vec2 to){
  vec2 c=floor(q),f=q-c;
  float a=9.,b=9.,id=0.;
  for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
    vec2 g=vec2(float(i),float(j));
    float h=hash21(c+g+salt);
    vec2 d=g+.12+.76*vec2(h,fract(h*37.3))-f;
    float l=dot(d,d);
    if(l<a){b=a;a=l;id=h;to=d;}else b=min(b,l);
  }
  a=sqrt(a);
  return vec3(sqrt(b)-a,id,a);
}
vec3 living(vec2 q,float under,vec3 p,inout vec3 n,out float wet_){
  float fine=max(fwidth(q.x),fwidth(q.y));
  vec4 f=fieldAt(neuralB,field2,8,q*1.3+.04*swift);
  vec2 bent=q+.3*vec2(noise(q*1.7),noise(q*1.7+9.))+.05*f.xy;
  float cloud=fbm(bent*1.25+salt),spread_=fbm(bent*.62-salt*.7);
  // Where the arms grow out of the body both wear the same plain color.
  cloud=mix(cloud,.5,.85*joint);spread_=mix(spread_,.5,joint);
  // What passes over it: a front of open pigment cells that follows the music.
  float phase=fract(.2*q.x+.35*cloud-.4*travel),wave=bell((phase-.5)*5.)*(.35+.9*mass.y+.5*punch.y);
  vec3 c=mix(coatDye[0],coatDye[1],smoothstep(.36,.64,cloud+.07*f.z+.12*wave));
  // Dead pale islands, like something kept in a jar.
  vec3 pallor=mix(vec3(.34,.29,.24),coatDye[1],.3);
  c=mix(c,pallor,.72*smoothstep(.52,.68,spread_)*(1.-.6*wave));
  if(coat==2){
    float bar=sin(4.1*q.x+3.4*(cloud-.5)+2.6*(noise(q*vec2(.9,1.6))-.5));
    c=mix(c,coatDye[0]*.32,.86*smoothstep(-.05,.3,bar)*(1.-joint));
  }
  // Pebbled like a toad: soft plates, and grains between them.
  vec2 to1,to2;
  vec3 big=cells(bent*3.7,to1),small_=cells(q*15.,to2);
  float seam=smoothstep(.3,.0,big.x),see=1.-smoothstep(.02,.07,fine);
  c*=1.-.42*seam*(1.-.6*under);
  c*=.75+.5*big.y;
  // Pigment cells: pinpoints that stretch open as the front goes by.
  float open=.2+.2*wave+.1*sin(1.4*swift+30.*small_.y),spot=(1.-smoothstep(open,open+.16,small_.z))*see;
  c=mix(c,coatDye[0]*.3,spot*.6*step(.3,small_.y)*(1.-under));
  vec3 light=coatDye[2]*spot*step(small_.y,.24)*(.015+.5*wave*wave)*(1.-.8*under);
  // Papillae: a few plates end in a pale point.
  float point=smoothstep(.4,.08,big.z)*step(.66,big.y);
  c=mix(c,pallor*1.2,.5*point*(1.-under));
  vec2 rise=(1.-.55*under)*(to1*.1*(1.+2.2*step(.66,big.y)*smoothstep(.5,.2,big.z))+to2*.11*see);
  if(coat==1){
    // Rings that light up on a beat, and are a warning.
    vec2 g=bent*2.7;g.x+=.5*mod(floor(g.y),2.);
    float k=hash21(floor(g)+7.),l=length(fract(g)-.5+.24*(vec2(k,fract(k*13.))-.5))*(1.+.35*(noise(q*9.)-.5));
    float on=step(.45,k)*(1.-under);
    c=mix(c,vec3(.004,.004,.008),smoothstep(.36,.27,l)*on*.85);
    light+=vec3(.01,.3,.85)*bell((l-.19-.03*punch.x)*21.)*on*(.12+.95*punch.x);
  }
  vec3 belly=mix(vec3(.3,.22,.19),coatDye[1],.3)*(.5+.6*noise(q*vec2(23.,29.)))*(1.-.5*seam);
  c=mix(c,belly,under*.85);
  // Bloodless when it holds its breath, with every seam and wart drawn in black.
  vec3 bare=mix(vec3(.27,.255,.225),charge,.12)*(.35+.75*cloud)*(1.-.7*seam);
  bare=mix(bare,vec3(.012,.01,.012),.8*max(spot*step(.5,small_.y),smoothstep(.5,.72,spread_)*.8));
  bare+=charge*(.5*spot*step(small_.y,.16)+.1*seam*seam*(1.-under));
  c=mix(c,bare,hidden*.88);light*=1.-hidden;
  n=roughen(n,p,q,rise*mix(1.,.4,smoothstep(.03,.12,fine)));
  // Slime lies in patches: it shines here and is dull there.
  wet_=smoothstep(.3,.75,noise(q*2.1+5.))*(1.-.6*seam);
  return c+light;
}
// Skin that has just left the clay has no edge yet for light to go through.
float thin_=1.;
vec3 wet(vec3 c,vec3 n,vec3 p,float slime){
  vec3 v=normalize(cameraPosition-p),o=lit(c,n,p,.05+.3*slime,mix(18.,70.,slime),.2);
  float rim=pow(1.-sat(dot(n,v)),3.);
  // A little light goes through the thin edges, red like blood.
  return o+rim*(c*vec3(.55,.2,.14)+vec3(.006,.026,.03)*thin_)*(.6+.5*n.y)*(1.-.5*dusk);
}
// Two eyes that work as a picture and as eyes. q: the ball, z looks out.
vec3 eyeball(vec3 q,int kind,vec3 n,vec3 p,float f,vec3 flaw,float s){
  vec2 al=almond(q.xy/vec2(.95,1.05));
  vec3 a=glaze(kind,0.,flaw.xy);
  a=mix(a,lineTone(kind),al.x);a=mix(a,slipTone(kind),al.y);
  a=aged(a,kind,flaw.xy,flaw.z);
  // It looks at you out of the side of its head.
  vec2 d=q.xy-vec2(look.x-.26*s,look.y+.02);
  float m=length(d*vec2(.92,1.)),w=fwidth(m)+.012,t=atan(d.y,d.x);
  float vein=noise(vec2(t*7.,m*5.)+salt)*.6+.4*noise(vec2(t*19.,m*3.));
  vec3 iris=mix(vec3(.16,.06,.012),mix(vec3(1.1,.52,.08),coatDye[2],.3),smoothstep(.3,.8,vein)*smoothstep(.95,.35,m));
  iris*=1.-.9*smoothstep(.55,.86,m);
  // The slit stays level, and opens when it is afraid of nothing.
  vec2 c=vec2(d.x/.66,(d.y+.12*d.x*d.x)/mix(.1,.27,look.w));
  float slit=pow(pow(abs(c.x),3.)+pow(abs(c.y),2.),.4);
  iris=mix(vec3(.001),iris,smoothstep(1.-2.*w,1.12+2.*w,slit));
  iris=lit(iris,n,p,.0,30.,.6)+iris*.16;
  iris+=vec3(.75,.95,.9)*smoothstep(.09,.05,length(q.xy-vec2(-.2*s,.17)))*(1.-.6*dusk);
  // Heavy lids, and a fold under each.
  float x2=q.x*q.x,edge=mix(-.2,.36+.3*look.w,look.z)-.6*x2+.12*q.x*s,low=-mix(.2,.42+.1*look.w,look.z)+.55*x2;
  float shut_=max(smoothstep(edge-.035,edge+.035,q.y),smoothstep(low+.035,low-.035,q.y));
  float ws;
  vec3 m2=n;
  vec3 lid=living(q.xy*.36+vec2(5.,2.*s),.25,p,m2,ws)*.9;
  lid*=.3+.7*smoothstep(.0,.35,max(q.y-edge,low-q.y));
  iris*=.25+.75*smoothstep(.0,.3,min(edge-q.y,q.y-low));
  vec3 alive=mix(iris,wet(lid,m2,p,ws),shut_);
  alive*=.3+.7*smoothstep(1.,.6,length(q.xy));
  return mix(lit(a,n,p,.1,20.,.12),alive,f);
}
// Ink runs across the clay as it dries.
bool still_wet(vec2 q){return mood.w<1.&&fbm(q*3.1+3.)*.75+.25*noise(q*23.)>mood.w*1.05-.02;}
`;

export function beast(w, crowd) {
  const u = w.uniforms;
  const cords = new Float32Array(knots * 4 * rows),
    texture = new T.DataTexture(cords, knots, rows, T.RGBAFormat, T.FloatType);
  u.armature = uniform(texture);
  u.bodyAt = uniform(new T.Vector4(0, 1.2, 1.5, 0.45));
  u.bodyTurn = uniform(new T.Matrix3());
  // Off the clay, tucked in, inside a pot, how dry the painting is.
  u.mood = uniform(new T.Vector4(0, 0, 0, 1));
  u.look = uniform(new T.Vector4(0, 0, 1, 0));
  u.flood = uniform(0);
  u.puff = uniform(0);
  u.bloomK = uniform(new Float32Array(8));
  // How far each arm is a stalk, and how far the arms hold on to a pot.
  u.stalk = uniform(new Float32Array(8));
  u.cling = uniform(0);
  u.coatDye = uniform([0, 1, 2].map(() => new T.Color()));
  u.coat = uniform(0);
  u.wetInk = uniform(new T.Vector4(-1, 0, 0, 0));
  u.inkFrom = uniform(new T.Vector3());
  u.copies = uniform(new T.Vector4());
  u.stain = uniform(new T.Vector3());
  u.hidden = uniform(0);
  u.charge = uniform(new T.Color());
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
  const casters = [];
  const code = `${crowd}${spine}${looks}${flesh}${webGLSL} varying vec3 out_,flaw;varying vec4 kin;varying float joint;`;
  const fragmentCode = `${lightGLSL}${looks} uniform int coat; varying vec3 out_,flaw;varying vec4 kin;varying float joint;${hide}`;
  const skin = {
    code,
    fragmentCode,
    fragment: /* glsl */ `
    // kin: off the clay, colored in, kind of pot, how far round the edge.
    int kind=int(kin.z+.5);
    if(still_wet(at.xy))discard;
    vec3 n=normalize(out_);
    float f=kin.y;
    thin_=kin.x<0.?sq(mood.x):sq(sat(kin.x));
    vec3 a=vec3(0.),b=vec3(0.);
    if(f<1.){
      vec2 g=vec2(flaw.x,(flaw.y-${print.y})/${print.size});
      g.y+=max(0.,g.y-.9)*.42/.58;
      float bare=kin.x<0.?bared(g,kin.w):smoothstep(.86,.9,kin.w);
      a=mix(glaze(kind,kin.w,flaw.xy),lineTone(kind),bare);
      // Before a great moment the slip smoulders along every line.
      a=lit(aged(a*(1.-.5*hidden),kind,flaw.xy,flaw.z),n,at,.08,40.,.12);
      a+=charge*hidden*(.75*bare+.05)*(.5+.5*noise(flaw.xy*9.-.4*swift));
    }
    if(f>0.){vec3 m=n;float slime;vec3 c=living(paint.xy,paint.z,at,m,slime);b=wet(c,m,at,slime);}
    // The colors arrive with a bright seam.
    vec3 c=mix(a,b,f)+coatDye[1]*.14*f*(1.-f);
    gl_FragColor=vec4(veil(c*alpha,at),1.);
  `,
  };
  // The body and the head are one skin.
  casters.push(
    sheet(
      w,
      1,
      136,
      104,
      /* glsl */ `
      stand(1);
      float e=.006;
      vec2 uv=vec2(st.x,clamp(st.y,.004,.996));
      // The back of the picture lies under its front.
      float front=.022-.012*step(cos(tau*st.x-pi),0.),join=smoothstep(.3,1.,mood.x);
      vec3 q=torso(uv);
      vec3 a=shoulders(settle(q,glyph(uv),front),join);
      vec3 b=shoulders(settle(torso(uv+vec2(e,0.)),glyph(uv+vec2(e,0.)),front),join);
      vec3 c=shoulders(settle(torso(uv+vec2(0.,e)),glyph(uv+vec2(0.,e)),front),join);
      vec3 bare_=settle(q,glyph(uv),front);
      p=seat(a);
      vec3 n=normalize(cross(b-a,c-a)+vec3(0.,0.,1e-9)),way;
      // Body and arms are shaded as one round thing where they meet.
      vec3 hub=bodyAt.xyz+bodyTurn*vec3(0.,.22,0.)*bodyAt.w;
      n=normalize(mix(n,normalize(a-hub),.85*join*smoothstep(.45,.05,q.y)));
      vec2 g=glyph(uv);
      onClay(potKind,vec3(g.x*${print.size},${print.y}+${print.size}*g.y,0.),way);
      out_=facing(normalize(mix(way,n,smoothstep(.0,.35,mood.x))));
      flaw=vec3(g.x*${print.size},${print.y}+${print.size}*(g.y-.42*max(0.,g.y-.9)),potSeed);
      float t=mix(st.y,.5-.5*cos(pi*st.y),.6);
      // Paint turns to flesh only where it has left the clay.
              float f=smoothstep(0.,.55,flood*2.4-1.3*abs(t-.3)-.35*noise(q.xy*5.))*smoothstep(.22,.75,mood.x+.2*(noise(q.xy*4.+7.)-.5));
      paint=vec3(t*3.3-.8*length(a-bare_)/bodyAt.w+9.,(st.x-.5)*5.6,.0);
      joint=smoothstep(.75,.1,q.y);
      // The sign says that this is the body.
      kin=vec4(-1.,f,float(potKind),abs(sin(tau*st.x-pi)));
      // Dark where skin lies against skin: the neck, the sockets, between the arms.
      vec3 to=q-socket*vec3(q.x<0.?-1.:1.,1.,1.);
      alpha=1.-.5*bell((t-.42)*13.)*smoothstep(.5,-.5,q.z)-.5*exp(-dot(to,to)*17.);
      alpha*=mix(.85,1.,smoothstep(-.3,.35,q.y+.35*dot(normalize(q.xz+1e-4),vec2(0.,1.))));
      alpha=mix(1.,alpha,mood.x);
    `,
      skin,
    ),
  );
  casters.push(
    sheet(
      w,
      8,
      26,
      110,
      /* glsl */ `
      stand(1);
      float x=st.y,a=(st.x-.5)*tau;
      frame(idx,x);
      vec4 nerve=excitationAt(1.,x+.06*B.y);
      float pad=1.+off*(.05*sin(58.*x+B.y)+.06*nerve.g*falloff(x)+.09*(noise(vec2(x*31.+B.y*9.,2.*cos(a)+3.))-.5));
      // Rounded off inside the body, not a sleeve.
      float n0=.055,cap=x<n0?sqrt(1.-sq(1.-x/n0)):1.;
      vec3 n=side*sin(a)+up*cos(a);
      p=base+r*pad*mix(1.,cap,off)*(side*sin(a)+up*cos(a)*off*.94)+up*(1.-off)*.003*cos(a);
      vec3 hub=bodyAt.xyz+bodyTurn*vec3(0.,.22,0.)*bodyAt.w;
      n=normalize(mix(n,normalize(p-hub),.85*smoothstep(.27,.1,x)*smoothstep(-1.1,-.2,dot(n,normalize(p-hub)))*off));
      flaw=vec3(atan(p.x,p.z)*${girth},p.y,potSeed);
      out_=facing(normalize(mix(up,n,smoothstep(0.,.35,off))));
      float f=smoothstep(0.,.5,flood*2.2-.9*x-.1*float(idx%3))*smoothstep(.25,.85,off);
      joint=smoothstep(.27,.1,x);
      float under=smoothstep(.3,.9,cos(a))*(1.-joint);
      paint=vec3(x*3.8+float(idx)*2.3,a*.42*(1.-.55*x),under);
      kin=vec4(off,f,float(potKind),abs(sin(a)));
      alpha=mix(1.,mix(.8,1.,smoothstep(.02,.17,x)),off*smoothstep(-.4,.5,cos(a)));
      st.x=stalk[idx]*smoothstep(0.,.1,x);
      p=seat(p);
    `,
      {
        ...skin,
        finish: /* glsl */ `
      if(st.x>0.){
        // It plays a sea lily: a stalk of bone beads.
        vec3 n=normalize(out_);
        float bead=abs(sin(paint.x*31.)),see=1.-smoothstep(.3,1.,fwidth(paint.x)*31.);
        vec3 c=mix(vec3(.05,.03,.04),vec3(.26,.2,.17),mix(.5,smoothstep(.1,.8,bead),see)*(.5+.6*noise(vec2(paint.x*9.,paint.y*22.))));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,veil(lit(c,n,at,.15,30.,.2),at),st.x);
      }
    `,
      },
    ),
  );
  // Skin between the roots of the arms.
  casters.push(
    sheet(
      w,
      8,
      16,
      14,
      /* glsl */ `
      stand(1);
      vec3 n;
      float o;
      vec3 a=web(st,n,o),b=web(st+vec2(.03,0.),n,o),c=web(st+vec2(0.,.03),n,o);
      a=web(st,n,o);
      vec3 m=cross(b-a,c-a);
      m=dot(m,n)>0.?m:-m;
      // Cups are on the side the arms turn in, and here the skin faces out.
      p=seat(a);
      out_=facing(normalize(mix(n,m/max(length(m),1e-6),smoothstep(0.,.3,o))));
      float x=webEnd(st.y)*st.x;
      flaw=vec3(atan(a.x,a.z)*${girth},a.y,potSeed);
      joint=smoothstep(.27,.1,x);
      paint=vec3(x*3.8+float(idx)*2.3,st.y*1.1+.4,.25*(1.-joint));
      kin=vec4(o,smoothstep(0.,.5,flood*2.2-.5*x)*smoothstep(.25,.85,o),float(potKind),0.);
      alpha=mix(1.,mix(.35,.95,smoothstep(.1,.8,st.x))+.35*smoothstep(.93,1.,st.x),o);
    `,
      skin,
    ),
  );
  // The funnel it breathes through, on one side, behind the eye.
  sheet(
    w,
    1,
    16,
    14,
    /* glsl */ `
    stand(1);
    float a=(st.x-.5)*tau,k=st.y,pump=.5+.5*cos(1.63*swift-1.2);
    vec3 way=normalize(vec3(-.8,-.2+.5*k,-.75)),ex=normalize(cross(way,vec3(0.,1.,0.))),ey=cross(ex,way);
    float l=mix(.17,.1,smoothstep(0.,.6,k))+.05*smoothstep(.75,1.,k)*(.4+pump+puff);
    vec3 q=vec3(-.26,.5,-.22)+way*(.4*k+.05*pump*k+.1*puff*k)+vec3(0.,.16*k*k,0.)+(ex*cos(a)+ey*sin(a))*l;
    p=seat(settle(q,vec2(0.,.4),-.05));
    out_=facing(normalize(bodyTurn*(ex*cos(a)+ey*sin(a))));
    flaw=vec3(0.);
    joint=1.-k;
    paint=vec3(k*1.3+3.,a*.35,.3);
    kin=vec4(1.,1.,float(potKind),0.);
    alpha=mix(.35,1.,smoothstep(0.,.5,k));
    if(mood.x<.4)p=vec3(0.,-60.,0.);
  `,
    {
      ...skin,
      finish: 'if(dot(normalize(out_),cameraPosition-at)<0.)gl_FragColor.rgb*=.4;',
    },
  );
  sheet(
    w,
    2,
    30,
    22,
    /* glsl */ `
    stand(1);
    vec3 q=orb(st);
    float s=2.*id-1.;
    float big=.25*(1.+.1*look.w);
    vec3 c=socket*vec3(s,1.,1.),e=q*big*vec3(1.,1.,.85);
    e.xz=turn(-.5*s)*e.xz;
    vec2 g=vec2(.23*s,.82)+q.xy*vec2(.15,.115);
    p=seat(settle(c+e,g,.034));
    vec3 way;
    onClay(potKind,vec3(g.x*${print.size},${print.y}+.33,0.),way);
    vec3 n=q;n.xz=turn(-.5*s)*n.xz;
    out_=facing(normalize(mix(way,bodyTurn*n,smoothstep(0.,.4,mood.x))));
    flaw=vec3(g*${print.size}+vec2(0.,${print.y}),potSeed);
    paint=q;joint=0.;
    kin=vec4(mood.x,smoothstep(.1,.6,flood)*smoothstep(.3,.75,mood.x),float(potKind),s);
  `,
    {
      code,
      fragmentCode,
      fragment: /* glsl */ `
      if(paint.z<-.2||still_wet(at.xy))discard;
      if(kin.x<.02&&length(paint.xy)>.9)discard;
      gl_FragColor=vec4(veil(eyeball(paint,int(kin.z+.5),normalize(out_),at,kin.y,flaw,kin.w),at),1.);
    `,
    },
  );
  // Two rows of cups. When it plays the plant, the last ones are petals and
  // some of the others are leaves.
  sheet(
    w,
    8 * 2 * cups,
    14,
    7,
    /* glsl */ `
    stand(1);
    int arm=idx%8,two=(idx/8)%2,number=idx/16;
    float k=(float(number)+.42*float(two))/${cups}.,x=.07+.9*(1.-pow(1.-k,1.5));
    frame(arm,x);
    float hand=2.*float(two)-1.,t=st.x*tau;
    float a=hand*mix(1.28,.58,off);
    float grip=partAt(2.,x,float(arm)/8.);
    float fresh=noise(vec2(x*40.,float(arm)*3.+float(two)));
    float width=.36*r*(.75+.5*fresh)*(1.+.25*grip)*mix(1.25,1.,off)+.0015;
    width*=smoothstep(.12,.2,x)*(1.-stalk[arm]);
    vec3 n=side*sin(a)*1.+up*cos(a),l=normalize(cross(axis,n));
    float lip=bell(4.5*(st.y-.72))-.75*smoothstep(.55,.0,st.y);
    vec3 cup=base+r*(side*sin(a)+up*cos(a)*off)*mix(1.12,1.,off)+up*(1.-off)*.006
      +n*off*r*.2*lip+(axis*sin(t)+l*cos(t))*st.y*width;
    flaw=vec3(atan(base.x,base.z)*${girth},base.y,potSeed);
    vec3 look_=normalize(n*.9+off*(axis*sin(t)+l*cos(t))*(st.y>.72?.8:-.8));
    float f=smoothstep(0.,.5,flood*2.2-.9*x)*smoothstep(.25,.85,off);
    paint=vec3(st.y,k,f);
    kin=vec4(off,0.,float(potKind),float(arm));
    float b=bloomK[arm];
    if(b>0.){
      float in1=st.y*sin(t),in2=st.y*cos(t);
      vec3 goal=base,m=n;
      float kind_=0.;
      // A crown of feathers which the current turns inside out and back.
      if(number>=${cups - 9}){
        int j=(number-${cups - 9})*2+two;
        float h=fract(float(j)*.618+float(arm)*.37),turnIt=tau*(float(j)+.5*h)/18.+float(arm);
        frame(arm,.99);
        vec3 face=up,ex=normalize(cross(vec3(0.,1.,.01),face)),ey=cross(face,ex);
        vec3 way=ex*cos(turnIt)+ey*sin(turnIt),across=cross(face,way);
        float o=.5+.5*in1,len=.44+.24*h,rise=.45+.35*sin(.9*swift+float(arm)+3.*h)+1.1*(1.-smoothstep(.4,1.,b));
        // Each is a curl: up out of the cup, over, and in again at the tip.
        goal=base+len*(way*o*(1.-.62*o*o)*(1.5-.7*rise)+face*o*(.2+.25*rise+.75*o))
          +across*in2*len*.13*sin(pi*min(1.,o*.9+.12));
        m=normalize(face*(1.-.6*o)-way*(.2+.9*o)+across*in2*.5);
        kind_=1.+.9*o;
      }
      float e=smoothstep(0.,1.,b*1.5-.5*k);
      cup=mix(cup,goal,e);
      look_=normalize(mix(look_,m,e));
      kin.y=e*step(.1,kind_);
      if(kind_>.1)paint=mix(paint,vec3(kind_,in2,f),e);
    }
    p=seat(cup);
    out_=facing(look_);
  `,
    {
      code,
      fragmentCode: `${fragmentCode} uniform vec3 petals[4];`,
      fragment: /* glsl */ `
      if(still_wet(at.xy))discard;
      int kind=int(kin.z+.5),arm=int(kin.w+.5);
      vec3 n=normalize(out_),v=normalize(cameraPosition-at);
      if(kin.y>.4){
        // Barbs on a rib, thin enough for light.
        if(dot(n,v)<0.)n=-n;
        float o=sat((paint.x-1.)/.9),l=abs(paint.y),barb=o*46.-l*9.,see=1.-smoothstep(.25,.9,fwidth(barb)*.5);
        if(see>.05&&l>.12&&fract(barb)>mix(1.,.56,see))discard;
        vec3 hue=petals[arm%4];
        vec3 c=mix(hue*.16,hue,smoothstep(.1,.95,o))*(.55+.6*l)*mix(.75,1.,see);
        float pulse=bell(5.*(fract(o*.7-.35*swift+.13*float(arm))-.5));
        gl_FragColor=vec4(veil(lit(c,n,at,.08,20.,.6)+coatDye[2]*smoothstep(.72,1.,o)*(.05+.35*pulse),at),1.);
      }else{
        float f=paint.z,edge=smoothstep(.45,.6,paint.x);
        vec3 a=aged(mix(lineTone(kind),glaze(kind,0.,flaw.xy),edge),kind,flaw.xy,flaw.z);
        // Old rubber: a pale worn rim round a dark throat.
        vec3 b=mix(vec3(.012,.004,.006),mix(vec3(.27,.19,.16),coatDye[1],.4),smoothstep(.25,.85,paint.x));
        b*=.55+.6*noise(vec2(paint.x*9.,paint.y*97.));
        b=mix(b,mix(vec3(.02,.015,.015),vec3(.17,.15,.13),smoothstep(.5,.8,paint.x)),hidden*.85);
        b+=(1.-hidden)*coatDye[2]*.3*bell((paint.x-.72)*8.)*bell(8.*(fract(paint.y-.52*swift)-.5));
        vec3 c=mix(lit(a,n,at,.06,20.,.12),wet(b,n,at,.45),f);
        gl_FragColor=vec4(veil(c,at),1.);
      }
    `,
    },
  );
  copies(w, code, fragmentCode);
  drops(w, code, fragmentCode);
  ink(w, code);
  return { cords, texture, casters };
}

// Every other pot can carry the same picture. The first is what the clay
// remembers of the one that left.
function copies(w, code, fragmentCode) {
  const many = cargo.length + 1;
  const place = /* glsl */ `
    int j=idx%${many},n=idx/${many};
    stand(j==0?1:${actors + cargo.length - 1}+j);
    float flip=j%2==0?1.:-1.,fj=float(j);
    // The first few have a moment to be seen before the rest.
    float wet_=j==0?copies.y:step(1e-4,copies.x);
    // Wet paint slides down the clay in drips, each column at its own speed.
    float ran=j==0?0.:copies.z*copies.z;
    vec3 way;
    kin=vec4(wet_,j==0?1.:0.,float(potKind),fj);
    float wear=-potTurn*${girth};
    mkA=vec4(aim(0,flip),aim(1,flip));mkB=vec4(aim(2,flip),aim(3,flip));mkC=aim(4,flip);
  `;
  const options = {
    code: `${code} ${splashGLSL}
      float drip(float x,float j){return 2.3+.8*noise(vec2(x*3.5+3.*j,j));}`,
    fragmentCode: `${fragmentCode} ${landedGLSL}`,
    material: { transparent: true, depthWrite: false },
  };
  const finish = /* glsl */ `
    float dry=kin.y>.5?smoothstep(0.,.12,kin.x*1.12-fbm(paint.xy*4.+kin.w)*.8-.2*noise(paint.xy*29.)):kin.x*landed(on_,kin.w);
    // The foot of a run thins away into the sand.
    dry*=smoothstep(.22,.7,low);
    vec3 n=normalize(out_);
    c=aged(c,kind,flaw.xy,flaw.z);
    if(kin.y>.5)gl_FragColor=vec4(veil(lit(mix(clayTone(kind),slipTone(kind),.55),n,at,.0,20.,.12),at),.42*dry*cover*(1.-paint.z*paint.z));
    else gl_FragColor=vec4(veil(lit(c,n,at,.1,40.,.12),at),dry*cover);
  `;
  const live = '.02*sin(9.*x+3.*swift+fj*2.)*x*(1.+3.*punch.x)';
  sheet(
    w,
    many * 8,
    2,
    56,
    /* glsl */ `
    ${place}
    float x=st.y;
    vec4 a=row(24+n,x),b=row(24+n,x+.01),c=row(24+n,x-.01);
    vec2 t=normalize(b.xy-c.xy+vec2(1e-6));
    vec2 q=a.xy+vec2(-t.y,t.x)*(st.x-.5)*2.*a.z;
    q.x=flip*q.x+${live};q.y+=${live};
    on_=q;q.y-=ran*drip(q.x,fj);low=q.y;
    // In the great chorus they all throw up their arms.
    float free_=j==0||potPlace.z<-4.6?0.:(n<2?.3:.9)*copies.w*x*x*(.55+.45*sin(5.*x-6.*swift+fj+float(n)));
    p=seat(onClay(potKind,vec3(q,j==0?.004:.012+free_),way));
    out_=facing(way);
    paint=vec3(q,(st.x-.5)*2.);
    flaw=vec3(q+vec2(wear,0.),potSeed);
  `,
    {
      ...options,
      order: 2,
      fragment: `int kind=int(kin.z+.5);float cover=1.;vec3 c=mix(glaze(kind,abs(paint.z),paint.xy),lineTone(kind),smoothstep(.12,.05,abs(paint.z))*.8);${finish}`,
    },
  );
  sheet(
    w,
    many,
    12,
    40,
    /* glsl */ `
    ${place}
    vec2 q=glyph(vec2(.5,st.y)),q2=glyph(vec2(.75,st.y));
    vec2 s=vec2(q.x+(st.x-.5)*2.*(q2.x-q.x),q.y-.42*max(0.,q.y-.9))*${print.size}+vec2(0.,${print.y});
    paint.z=q.y;
    on_=s;s.y-=ran*drip(s.x,fj);low=s.y;
    p=seat(onClay(potKind,vec3(s,j==0?.005:.014),way));
    out_=facing(way);
    flaw=vec3(s+vec2(wear,0.),potSeed);
    paint=vec3(s.x,paint.z,abs(st.x-.5)*2.);
  `,
    {
      ...options,
      order: 3,
      fragment: `int kind=int(kin.z+.5);float cover=1.;vec3 c=mix(glaze(kind,paint.z,flaw.xy),lineTone(kind),bared(paint.xy,paint.z));${finish}`,
    },
  );
  sheet(
    w,
    many * 8 * 36,
    1,
    1,
    /* glsl */ `
    ${place}
    int arm=n%8,m=n/8;
    float hand=m%2==0?1.:-1.,x=.09+.86*(1.-pow(1.-(float(m)+.5)/36.,1.5));
    vec4 a=row(24+arm,x),b=row(24+arm,x+.01),c=row(24+arm,x-.01);
    vec2 t=normalize(b.xy-c.xy+vec2(1e-6));
    vec2 q=a.xy+vec2(-t.y,t.x)*hand*a.z*1.1;
    q.x=flip*q.x+${live};q.y+=${live};
    q+=(st-.5)*2.*(.46*a.z+.002);
    on_=q;q.y-=ran*drip(q.x,fj);low=q.y;
    float free_=potPlace.z<-4.6?0.:(arm<2?.3:.9)*copies.w*x*x*(.55+.45*sin(5.*x-6.*swift+fj+float(arm)));
    p=seat(onClay(potKind,vec3(q,.016+free_),way));
    if(j==0)p=vec3(0.,-60.,0.);
    out_=facing(way);
    paint=vec3(q,0.);
    flaw=vec3(q+vec2(wear,0.),potSeed);
  `,
    {
      ...options,
      order: 4,
      fragment: `int kind=int(kin.z+.5);float l=length(st-.5)*2.,e=fwidth(l),cover=smoothstep(1.,1.-e*1.5,l);
      vec3 c=mix(clayTone(kind),glaze(kind,0.,paint.xy),smoothstep(.5-e,.5+e,l));${finish}`,
    },
  );
  sheet(
    w,
    many * 2,
    12,
    12,
    /* glsl */ `
    ${place}
    float s=2.*float(n)-1.;
    vec2 d=(st-.5)*2.;
    d*=max(abs(d.x),abs(d.y))/max(length(d),1e-4);
    vec2 q=(vec2(.23*s,.82)+d*vec2(.15,.115))*${print.size}+vec2(0.,${print.y});
    flaw=vec3(q+vec2(wear,0.),potSeed);
    on_=q;q.y-=ran*drip(q.x,fj);low=q.y;
    p=seat(onClay(potKind,vec3(q,j==0?-.05:.02),way));
    out_=facing(way);
    paint=vec3(d,fj);
  `,
    {
      ...options,
      order: 5,
      fragment: /* glsl */ `
      int kind=int(kin.z+.5);
      // Only paint: it does not move. That is the worst of it.
      vec2 al=almond(paint.xy/vec2(.95,1.05));
      vec3 c=mix(glaze(kind,0.,flaw.xy),lineTone(kind),al.x);
      c=mix(c,slipTone(kind),al.y);
      float l=length(paint.xy),cover=smoothstep(1.,.92,l);
      ${finish}
    `,
    },
  );
}

// Ink leaves in a cloud and knows where to go: every drop has its place in the
// next painting.
function ink(w, code) {
  scatter(
    w,
    1100,
    /* glsl */ `
    float age=wetInk.x;
    if(age<0.){alpha=0.;size=0.;p=vec3(0.,-60.,0.);}
    else{
      bool all_=wetInk.y>.5;
      int j=all_?idx%${cargo.length + 1}:0;
      stand(all_?(j==0?1:${actors + cargo.length - 1}+j):int(wetInk.w+.5));
      float h=fract(id*.61803),h2=fract(id*.75488),h3=fract(id*.56984);
      vec4 a=row(24+idx%8,.03+.9*sqrt(h2));
      vec3 way,goal=seat(onClay(potKind,vec3(a.xy+(idx%3==0?vec2(-a.x,.3+.4*h-a.y+${print.y}):vec2(0.)),.03),way));
      float born=.55*h3,life=age-born;
      float shot=1.-exp(-2.6*max(life,0.)),home=smoothstep(1.3+1.1*h,3.4+1.2*h,life);
      float an=tau*h2;
      float lump=.72+.28*sin(3.*an+floor(h*4.)*2.1);
      vec3 burst=(vec3(cos(an),sin(an)*.72,.7*sin(7.*id))*sqrt(h)*.95*lump+vec3(all_?.0:1.15,all_?.1:-.25,.35))*shot*(1.+.14*life);
      burst+=.2*vec3(sin(2.1*life+9.*h),cos(1.7*life+7.*h2),sin(1.9*life+5.*h3))*shot;
      p=mix(inkFrom+burst,goal,home);
      // The stream winds on its way over.
      p+=sin(pi*home)*vec3(.35*sin(4.*home+tau*h2),.12+.3*sin(3.*h2),.3*sin(5.*home+tau*h));
      size=mix(mix(.1,.36,shot)*(.5+.9*h3),.05,home*home);
      // Each puff is lit from above, and so is the cloud.
      paint=mix(vec3(.002,.0015,.006),vec3(.022,.014,.05),sat(.45+.8*(burst.y-burst.x*.4)+.4*(h3-.5)));
      alpha=smoothstep(0.,.12,life)*mix(.55,.8,home)*(1.-smoothstep(.93,1.,home));
      angle=an+.4*life;
    }
  `,
    {
      glow: false,
      order: 8,
      code: `${code} uniform vec4 wetInk;uniform vec3 inkFrom;`,
      fragment: /* glsl */ `
      float r2=dot(st,st);
      float ragged=.5+.5*sin(st.x*5.+3.*sin(st.y*4.));
      float day=clamp(.4+.75*dot(st,vec2(-.45,.8)),0.,1.);
      gl_FragColor=vec4(paint*(.35+2.1*day*day),alpha*exp(-r2*1.6)*smoothstep(1.,.35,r2)*(.6+.5*ragged));
    `,
    },
  );
}
