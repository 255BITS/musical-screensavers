// Both sources have already been tone mapped. Work in image coordinates,
// with aspect-correct distances for lenses, hexagons and the dust stream.
import * as T from 'three';
import { screenVertex, noiseGLSL } from '../shaders.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { strikesGLSL } from '../radio/conduction.js';
import { lanes } from './direction.js';
import { latticeGLSL } from './texture.js';

const field = /* glsl */ `
${noiseGLSL}
${latticeGLSL}
uniform sampler2D oldImage,newImage;
uniform vec2 aspect;
uniform vec4 pathA,pathB,pulse,motif;
uniform float turn,hand,salt,height;
uniform int style;
const float tau=6.28318530718;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float hub(){return pathA.x;}
vec2 center(){return vec2(.27,.32)*pathA.yz;}
float bend(){return pathB.y;}
float focus(){return pathA.w;}
vec2 frame(vec2 p){return .5+.5*p;}
float gauss(float v){return exp(-v*v);}
float flow(float value){return .5+.5*sin(value);}
vec2 hex(vec2 p){
  const vec2 cell=vec2(1.7320508,1.);
  vec2 a=mod(p,cell)-.5*cell, b=mod(p+.5*cell,cell)-.5*cell;
  return dot(a,a)<dot(b,b)?a:b;
}
float bevel(vec2 p){
  p=abs(p);return max(p.y,dot(p,vec2(.8660254,.5)));
}
float sizeHex(){return 5.74-.89*sin(salt);}
float slant(){return .324*turn+.17*focus();}
float axis(vec2 q,float a){return (rot(a)*q).x/(abs(cos(a))+abs(sin(a)));}

// Delay the meeting of neighbouring lenses until the nearest raindrop
// has crossed its own cell. Nine local origins are enough, even in portrait.
float dropHash(vec2 p,float key){
  float v=mod(37.*p.x+113.*p.y+17.*p.x*p.y+101.*key+floor(salt),251.);
  return mod(v*(v+53.+key)+19.*p.x+23.*p.y,251.)/251.;
}
float rainDensity(){return 1.53+.22*sin(salt)+.44*motif.z;}
float rain(vec2 z, out vec4 aux){
  vec2 q=rot(.225*turn)*vec2(hand*z.x,z.y);
  float density=rainDensity();
  aux=vec4(0.);
  vec2 cell=floor(q*density);
  float arrival=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 at=cell+vec2(float(i),float(j));
    vec2 point=at+.15+.7*vec2(dropHash(at,1.),dropHash(at.yx,2.));
    point+=.14*motif.xy*vec2(sin(at.y+salt),cos(at.x-salt));
    vec2 delta=q*density-point;
    float radius=length(delta);
    float seed=dropHash(at,3.);
    float t=.115+(.181+.082*motif.w)*point.x/(density*length(aspect))+.251*seed+.489*radius;
    // Surface tension. The two fronts and their refraction normals
    // join gradually at a contact, including at triple junctions.
    float blend=clamp(.5+.5*(arrival-t)/.063,0.,1.);
    arrival=mix(arrival,t,blend)-.063*blend*(1.-blend);
    aux=mix(aux,vec4(delta,radius,seed),blend);
  }
  return arrival;
}
float petal(float facing){
  // A soft shoulder below a short tip, with a fold at the overlap.
  return .79-.48*sqrt(.509-.5*facing)-1.34*(1.-sqrt(.506+.5*facing));
}
float cometPath(float u){
  return (.33+.171*motif.x)*sin((2.76+.69*motif.w)*u+turn+.29*bend())+.16*pathA.z+.069*focus()*cos(5.47*u);
}
// Signed travel relative to the local front. Both shaders use this field,
// so a particle can take its color from one world and land in the next.
float gate(vec2 uv,out vec4 aux){
  float p=hub(), k=bend();
  vec2 h=uv*2.-1., z=h*aspect, v=(h-center())*aspect;
  vec2 a=vec2(hand*h.x,h.y);
  float f;
  aux=vec4(0.);
  if(style==0){
    // A deep-water crest with finer ripples riding the swell.
    vec2 q=rot(slant())*vec2(hand*z.x,z.y);
    float ridge=sin(3.8*q.y+turn-3.1*p+.61*k);
    float spume=mist(vec2(4.25*q.x,7.*q.y)+salt+vec2(-2.4,1.7)*p);
    f=.5+.342*axis(a,slant())+.074*ridge+.028*sin(8.41*q.y+1.7*k+7.*p)+.081*(spume-.5);
    aux=vec4(q,ridge,spume);
  }else if(style==1 || style==4){
    float rad=length(v);
    float r=rad/length((1.+abs(center()))*aspect);
    float angle=atan(v.y,v.x+1.e-6);
    float spiral=angle+hand*(.89*rad-1.19*p+.26*focus());
    float feather=sin(7.*spiral+turn);
    if(style==1){
      // A seven-blade aperture. The outer edge of each leaf curls first.
      f=.042+.85*pow(r,1.29)+(.067+.031*k)*feather*smoothstep(0.,.32,r)
        +.023*cos(14.*spiral+turn*2.);
    } else {
      // Light reaches one limb first. While the outer lens expands,
      // close the centre from the other side so a small bright subject
      // can survive the middle of the crossing.
      float sweep=flow(angle+turn+hand*(.91*p-.74*r));
      float outer=.033+.918*pow(r,1.1)-.079*sweep*exp(-1.7*r)+.017*sin(3.*angle+turn+3.1*p)*k;
      float core=.708-2.12*r-.542*pow(sweep,4.)*smoothstep(0.,.108,r);
      f=max(outer,core);
      feather=smoothstep(-.062,.062,outer-core)*2.-1.;
    }
    aux=vec4(angle,rad,spiral,feather);
  }else if(style==2){
    vec2 q=rot(.15*turn)*z*sizeHex();
    vec2 tile=hex(q);
    vec2 id=q-tile;
    vec2 address=floor(id*vec2(1.15470054,2.)+.5);
    float flick=grain(address+floor(17.*salt));
    f=.5+.281*axis(a,slant())-.089*h.y+.13*(flick-.5)+.054*sin(.69*id.y+turn+.39*id.x);
    aux=vec4(tile,bevel(tile),flick);
  }else if(style==3){
    // Smaller and larger flocks encounter a diagonal stream at different times.
    vec2 q=rot(.19*turn)*z;
    vec2 stream=q+.15*vec2(sin(q.y*4.+salt+p),cos(q.x*3.-turn-2.1*p));
    float n=mist(2.21*stream+salt);
    float mote=grain(floor(z*87.+.009));
    f=.5+.29*axis(a,.54+slant())+.287*(n-.5)+.14*(mote-.5);
    aux=vec4(stream,n,mote);
  }else if(style==5){
    // Interleaving silk bands, with a thin woven edge.
    vec2 q=rot(.24*turn)*z;
    float row=(q.y+.114*sin(2.6*q.x+turn+1.32*p)+.056*sin(4.3*q.x+q.y*3.+k))*4.7;
    float stripe=floor(row),g=fract(row);
    float direction=-sin(3.141593*row)/max(.125,abs(sin(3.141593*row)));
    float speed=.119*sin(1.97*row+turn+.28*k);
    f=.5+.269*direction*axis(a,.24*turn)+speed+.034*sin(tau*g);
    aux=vec4(q.x,g,stripe,direction);
  }else if(style==6){
    // The outline of a drop is carried along by a second flow field.
    vec2 q=rot(.42*turn)*v;
    vec2 u=q*1.92+salt;
    vec2 vel=vec2(mist(u+.37*p),mist(u.yx+vec2(-.33*p,17.)));
    vec2 dye=u+(1.54+.35*k)*(vel-.5);
    float ink=mist(dye+.25*sin(dye.yx*2.+p));
    float r=length(v)/length((1.+abs(center()))*aspect);
    f=.187+.54*r+.49*(ink-.5)+.138*(vel.x-.5);
    aux=vec4(vel,ink,r);
  }else if(style==7){
    // Fold alternating faces over a moving spine.
    vec2 q=rot(.21*turn)*vec2(hand*z.x,z.y);
    float row=q.x*3.16;
    float page=floor(row);
    float local=fract(row);
    float signX=mod(page,2.)*2.-1.;
    // A shared crease keeps the two clocks together at a fold, even
    // when the GPU and a player scan line round to opposite pages.
    float fold=.5*(1.-smoothstep(0.,.006,min(local,1.-local)));
    float other=page+(local<.5?-1.:1.);
    float offset=mix(sin(page*1.76+turn),sin(other*1.76+turn),fold);
    f=.5+.266*axis(a,.21*turn)+.058*h.y+.105*offset+.057*(local-.5)*signX;
    aux=vec4(local,signX,page,q.y);
  }else if(style==8){
    float r=length(v)/length((1.+abs(center()))*aspect);
    float petals=5.+floor(3.5+2.4*motif.x+1.1*sin(salt));
    float a=atan(v.y,v.x+1.e-6)+turn*.17+hand*(.27*focus()+.31*p-.39*r);
    // Each pointed tip leads two broad, overlapping sides. A second
    // whorl follows half a petal behind the first, turning against it.
    float cycle=petals*a;
    float leaf=cos(cycle);
    float growth=smoothstep(.0,.32,r);
    float tip=petal(leaf);
    float walk=.097+.848*pow(r,1.056);
    float rim=(.123+.023*motif.z)*tip+.036*motif.w*sin(3.*a)-.021*k*leaf;
    f=walk-growth*rim;
    aux=vec4(leaf,sin(cycle),r,cycle);
  }else if(style==9){
    float drop=rain(z,aux);
    f=drop+.047*k+.029*pathA.y+.017*focus()*sin(6.*aux.w);
  }else if(style==10){
    // Each intersection alternates which thread lies on top. A warp
    // segment advances on a different clock from its crossing weft.
    float angle=.64+.174*turn;
    vec2 grid=rot(angle)*vec2(hand*z.x,z.y)*(3.63+.46*sin(salt)+.73*motif.y);
    vec2 index=floor(grid);
    float over=mod(index.x+index.y,2.);
    vec2 local=fract(grid);
    float strip=mix(local.y,local.x,over),i=mix(index.y,index.x,over);
    float along=axis(a,angle+over*1.570796);
    float signT=1.-2.*mod(i,2.);
    float skew=sin(i*1.782+turn+.27*focus());
    f=.5+.302*signT*along+(.086+.039*motif.x)*skew+.047*k+.051*over-.026;
    aux=vec4(strip,over,signT,i);
  }else{
    float along=axis(a,.147*turn);
    float side=axis(a,.147*turn+1.570796)-cometPath(along);
    float strands=sin(57.*side+4.83*along+3.1*k+.31*sin(17.*along));
    float head=.338+.296*along;
    f=head+(.327+.036*motif.z)*abs(side)+.032*strands*smoothstep(.04,.29,abs(side));
    aux=vec4(side,along,head,strands);
  }
  float span=style==3?.224:style==2?.144:style==7?.162:.094;
  return p*(1.+2.*span)-span-clamp(f,.018,.982);
}
vec3 tint(float x) {
  return .55+.39*cos(tau*(vec3(.0,.71,.39)+.51+.25*pathB.w+.104*x));
}
`;
export const fragment = /* glsl */ `
${field}
varying vec2 st;
void main(){
  vec4 a;
  float p=hub(),d=gate(st,a);
  float grade=sin(3.14159265*p);
  float width=.077+.018*pathB.x;
  float f=smoothstep(-width,width,d);
  float rim=gauss(d*23.);
  float shade=1.;
  float drive=.89+.27*pathB.z+.21*pulse.x;
  float gleam=.58+.12*pathB.z+.061*pulse.z+.047*pulse.w;
  vec2 uv=st*2.-1., metric=(uv-center())*aspect;
  vec2 drift=vec2(0.), lens=vec2(0.);
  vec3 trim=vec3(0.);
  if(style==0){
    float swell=sin(29.*d+1.23*a.z);
    vec2 n=rot(-slant())*vec2(hand,.18*a.z);
    drift=n*(.061*swell+.034*sin(53.*d+3.2*a.w))*gauss(9.1*d)*drive;
    float foam=gauss(133.*(d+.023*a.w+.012*a.z))+.62*gauss(97.*(d+.043));
    float thread=gauss(146.*(d-.054+.021*a.z+.037*a.w));
    trim=mix(tint(a.w),vec3(.44,.92,.94),.67)*(.37*foam+.18*thread+.16*rim*(.5+a.w));
  }else if(style==1){
    float arc=gauss(42.*d);
    float leaf=flow(a.z*7.+turn+1.57);
    float seam=gauss(85.*(d-.04));
    drift=(rot(.19*hand*drive*rim)*metric-metric)+.056*metric*arc;
    shade=1.-.26*gauss((d-.018)*25.)*leaf;
    trim=tint(leaf+sin(2.*a.z))*(.32*arc+.21*seam+.25*gauss(d*114.))*(.67+.44*leaf);
  }else if(style==2){
    float q=smoothstep(-.141,.141,d), flip=sin(3.141593*q);
    vec2 dir=rot(.55*sin(12.*a.w+turn))*a.xy;
    // Back and front of one cell meet on a beveled glass edge.
    float face=abs(cos(3.141593*q));
    float side=abs(dir.x)*2.;
    float hinge=smoothstep(face-.08,face+.08,side);
    float bevelLight=gauss((a.z-.48)*43.);
    float shine=gauss((dir.x-(q-.5)*1.41)*18.);
    shade=1.-(.31+.17*hinge)*flip;
    f=smoothstep(.26,.74,q+.18*dir.x);
    drift=rot(-.15*turn)*vec2(dir.x*.84,dir.y*.27)*flip/sizeHex();
    trim=(.37*bevelLight+.19*shine+.13*hinge)*tint(a.w)*flip;
  }else if(style==3){
    f=smoothstep(-.18,.18,d);
    float haze=gauss(9.*d);
    vec2 vel=vec2(hand*(a.z+.61),sin(3.21*a.x+turn+2.*a.y));
    drift=vel*haze*(.049+.012*pathB.x)*drive;
    trim=tint(a.z)*(.042+.074*pow(a.w,3.))*haze;
    shade=1.-.19*haze;
  }else if(style==4){
    float wave=sin(58.*d-2.1*p);
    float lens=gauss(d*9.4);
    float glow=gauss(65.*d);
    vec2 norm=metric/(a.y+.09);
    drift=norm*lens*(.112*drive+.067*wave)*a.w+(rot(.11*hand*lens)*metric-metric);
    f=smoothstep(-.055,.055,d);
    float ring=gauss(128.*(d-.052))+.39*gauss(102.*(d+.074));
    float rays=pow(flow(a.x*41.+5.*sin(9.*a.x)+5.3*p),5.);
    shade=1.-.26*lens;
    trim=mix(tint(1.4*wave),vec3(1.,.78,.4),.31)*(.55*glow+.21*ring+.14*rim+.15*rays*lens);
  }else if(style==5){
    float edge=gauss(34.*min(a.y,1.-a.y)), arch=sin(a.y*3.14159);
    drift=rot(-.24*turn)*vec2(a.w*.114*hand,.017*cos(a.z))*gauss(9.*d)*drive;
    float thread=.46+.54*flow(91.*a.y-4.*a.x+11.*p);
    trim=tint(a.z+.45*a.x)*(.36*edge*gauss(5.4*d)+rim*(.146+.074*thread));
    shade=1.-.35*gauss(8.*d)*(1.-arch);
  }else if(style==6){
    drift=gauss(12.*d)*.125*(a.xy-.5)*drive;
    shade=1.-.41*gauss((d-.011)*31.);
    float vein=gauss(158.*d)+.36*gauss(138.*(d+.029))+.24*gauss(172.*(d-.036));
    trim=(.36*vein+.064*gauss(d*17.))*mix(tint(a.z),vec3(1.,.67,.24),.56);
    f=smoothstep(-.037,.037,d);
  }else if(style==7){
    float q=smoothstep(-.16,.16,d);
    float lift=sin(q*3.141593);
    float angle=a.y*(a.x-.5);
    float ridges=gauss(36.*(angle-.43));
    vec2 lead=rot(-.21*turn)*vec2(.31*(a.x-.5),.13*angle);
    drift=vec2(hand,1.)*lead*drive*lift;
    shade=1.-lift*(.39-.29*a.y+.34*angle);
    float burn=gauss(54.*(angle+q-.5));
    f=smoothstep(.29,.71,q-.32*angle);
    trim=tint(a.z*.73)*lift*(.46*ridges+.34*burn+.037);
  }else if(style==8){
    // The second whorl rides on the surface of the first. Leave the
    // centre clear so a face or a moon can appear early and stay readable.
    float phase=a.w+3.14159+hand*(.64*p+.28*bend()-.35);
    float cup=cos(phase);
    float nextTip=petal(cup);
    float second=1.188*p-.094-(.097+.848*pow(a.z,1.056))-.164+
      smoothstep(0.,.32,a.z)*(.109+.021*motif.y)*nextTip;
    float under=smoothstep(.008,.09,d)*smoothstep(.03,.22,a.z);
    float curl=gauss(9.1*d), fold=gauss(10.6*second)*under;
    float tip=sqrt(.508-.5*a.x);
    float veins=pow(flow(27.*tip-88.*d+3.6*turn),6.)*gauss(11.*(d-.065));
    float vein=gauss(9.4*tip)+.31*veins;
    float core=gauss(142.*d)+.52*gauss(116.*(d-.026));
    vec2 normal=metric/max(.071,length(metric));
    vec2 tangent=vec2(-normal.y,normal.x);
    drift=normal*(curl*(.104+.062*a.x)-.076*fold)*drive
      +tangent*(curl*a.y*.099-fold*sin(phase)*.074);
    shade=1.-.29*gauss(39.*(d+.019))-.19*fold+.111*curl*a.x;
    vec3 blush=mix(vec3(1.,.22,.45),vec3(.44,.21,.99),.46-.43*pathB.w);
    vec3 silk=mix(tint(.39*a.x+1.7*a.z),blush,.67);
    trim=silk*(.45*curl*curl+.53*fold+.27*gauss(42.*(d+.047)))
      +vec3(1.,.68,.41)*(.66*core+.31*vein*curl+.61*gauss(101.*second)*under)
      +blush*.34*fold*pow(flow(26.*cup+79.*second),5.);
    f=smoothstep(-.041,.041,d);
  }else if(style==9){
    // Bend both sources towards the droplet centre before they meet.
    float wet=gauss(8.1*d);
    float film=gauss(67.*d)+.53*gauss(91.*(d-.067));
    float light=gauss(5.7*(a.x+a.y+.32))*gauss(11.*(d+.016));
    vec2 n=a.xy/max(a.z,.043);
    float caustic=sin(d*49.+4.1*a.z);
    vec2 normal=rot(-.225*turn)*n*vec2(hand,1.);
    // Magnify the incoming world inside a bead. The bulge drains away
    // as its neighbours merge and the surface becomes a flat pool.
    float pool=gauss(5.8*(d-.071))*(1.-smoothstep(.19,.67,a.z));
    lens=normal*(.61+.10*motif.w)*pool*a.z/rainDensity();
    drift=normal*(.068+.035*caustic)*drive*wet;
    shade=1.-.39*gauss(28.*(d-.032))+.09*wet*caustic;
    trim=mix(tint(a.w+1.16*caustic),vec3(.28,.77,1.),.48)*(.53*film+.081*wet)
       +vec3(.71,.91,1.)*.59*light;
    f=smoothstep(-.047,.047,d);
  }else if(style==10){
    float bend=gauss(d*10.7);
    float edge=gauss(23.*min(a.x,1.-a.x)), arch=sin(a.x*3.141593);
    float fiber=pow(flow(16.*tau*a.x-7.8*p),6.);
    float join=gauss(76.*d);
    vec2 pull=vec2(.17*a.z,.025*(a.x-.5));
    drift=vec2(hand,1.)*(rot(-.64-.174*turn-a.y*1.570796)*pull)*bend*drive;
    shade=1.-gauss(5.6*d)*(.61-.57*arch);
    trim=tint(a.y*1.37+.29*a.w)*(.47*join+.13*fiber*bend+.43*edge*gauss(5.7*d));
    f=smoothstep(-.056,.056,d);
  }else{
    float behind=p*1.188-.094-a.z;
    vec2 delta=vec2(behind*3.378,a.x);
    float head=gauss(length(delta)*14.);
    float star=gauss(132.*delta.x)*gauss(4.7*a.x)+gauss(153.*a.x)*gauss(3.3*delta.x);
    float plume=gauss(a.x/(.017+.41*max(0.,behind)))*gauss(3.18*behind)*smoothstep(-.044,.03,behind);
    float streak=pow(.5+.5*a.w,4.);
    vec2 push=vec2(.177,.061*a.x+.024*a.w);
    drift=vec2(hand,1.)*(rot(-.147*turn)*push)*gauss(d*9.7)*drive;
    shade=1.-.31*gauss(31.*(d+.031));
    trim=tint(a.w*.53+behind*1.72)*(.17*rim+.36*gauss(78.*d)*streak+.47*plume)
      +vec3(1.,.713,.32)*(.71*plume*streak+1.33*head+.81*star);
    f=smoothstep(-.058,.058,d);
  }
  vec2 shift=.5*drift*grade/aspect;
  vec2 src=clamp(st-f*shift,0.,1.);
  vec2 dst=clamp(st+(1.-f)*shift-.5*lens*grade/aspect,0.,1.);
  vec3 old=texture2D(oldImage,src).rgb,newColor=texture2D(newImage,dst).rgb;
  vec3 color=mix(old,newColor,f)*(1.+grade*(shade-1.));
  // A local glint can borrow color from either side of the moving front.
  vec3 light=trim*gleam*grade*(.76+.54*max(old,newColor));
  gl_FragColor=vec4(color+(1.-.73*color)*light,1.);
}`;

// Which flights answer together? Use the local coordinates already
// produced by this transition's trained reveal field. One full turn
// moves through all the voices and returns to the first.
export const sectionGLSL = /* glsl */ `
float sectionAt(vec4 v) {
  if(style==0)return .64*v.y+.09*v.z;
  if(style==1)return v.z/tau;
  if(style==2)return 2.51*v.z;
  if(style==3)return 1.82*v.z+.34*v.w;
  if(style==4)return .76*v.y;
  if(style==5)return .5*(v.y+v.z);
  if(style==6)return 1.86*v.z+.49*v.x;
  if(style==7)return .89*(v.x-.5)*v.y;
  if(style==8)return v.w/tau;
  if(style==9)return 1.15*v.z+.61*v.w;
  if(style==10)return .5*v.y+.19*v.w+.14*v.x;
  // The two sides of the comet's wake answer in pairs.
  return .61*v.y+1.38*abs(v.x);
}
`;

const flights = /* glsl */ `
${field}
${sectionGLSL}
${strikesGLSL}
uniform highp sampler2D profiles;
varying vec4 paint;
varying vec2 xy;
void main(){
  int i=gl_InstanceID;
  float id=float(i);
  int lane=i%${lanes};
  vec4 a=mix(texelFetch(profiles,ivec2(0,lane),0),texelFetch(profiles,ivec2(2,lane),0),hub());
  vec4 b=mix(texelFetch(profiles,ivec2(1,lane),0),texelFetch(profiles,ivec2(3,lane),0),hub());
  vec2 jitter=vec2(hash21(vec2(id,salt)),hash21(vec2(salt,id+.15)));
  vec2 root=jitter*1.08-.04;
  vec4 ends=texelFetch(profiles,ivec2(4,lane),0);
  vec4 arc=texelFetch(profiles,ivec2(5,lane),0);
  int part=i/${lanes};
  bool courier=part>=96;
  vec4 v;
  float d=gate(courier?.5*(ends.xy+ends.zw):root,v);
  if(courier){
    // One head and a curved, tapering wake. Read the actual colors at
    // both ends in the vertex program, with no trip back to the CPU.
    float tip=float(part-96)/15.;
    float t=clamp((hub()-.5)*1.74+.56+.174*arc.x-.237*tip,0.,1.);
    float u=t*t*(3.-2.*t);
    vec2 axis=(ends.zw-ends.xy)*aspect;
    float lengthLine=length(axis);
    vec2 direction=lengthLine>.001?axis/lengthLine:vec2(1.,0.);
    float laneAngle=hand*(.38+.39*a.w);
    float bow=.077*arc.y+.041*laneAngle+.027*b.y;
    if(style==1||style==4||style==8)bow+=.024*hand;
    if(style==7||style==10)bow*=.37;
    // Keep both landing sites fixed. A bass stroke bows a flight,
    // the middle voice winds down it and the treble forks its tail.
    float seat=sectionAt(v);
    vec3 pluck=chordAt(.15*(1.-ends.y)+.8*tip,seat);
    bow+=.096*hand*pluck.x+.076*sin(6.7*tip+3.1*arc.w)*pluck.y;
    bow+=.079*(part%2==0?1.:-1.)*tip*pluck.z;
    vec2 normal=vec2(-direction.y,direction.x);
    float curve=4.*u*(1.-u);
    vec2 ray=mix(ends.xy,ends.zw,u)+normal*(curve*bow)/aspect;
    vec2 tangent=axis+normal*(4.*(1.-2.*u)*bow);
    tangent/=max(.001,length(tangent));
    vec3 departure=texture2D(oldImage,ends.xy).rgb;
    vec3 arrival=texture2D(newImage,ends.zw).rgb;
    vec3 luminous=mix(departure,arrival,u);
    float flux=dot(luminous,vec3(.26,.59,.15));
    float pickup=smoothstep(.055,.42,flux);
    float wing=1.-.76*tip;
    float radius=(1.37+1.33*pickup+.24*pulse.z+.48*arc.z)*wing;
    xy=position.xy;
    vec2 shape=mat2(tangent,vec2(-tangent.y,tangent.x))*xy;
    shape+=tangent*xy.x*(.61+3.7*lengthLine);
    vec2 where=ray*2.-1.+shape*radius*2./(aspect*height);
    vec3 hue=mix(vec3(.35,.78,1.),vec3(1.,.68,.32),.5+.5*arc.w);
    float film=curve*wing*(.19+.81*gauss(4.21*d));
    float alpha=film*(.12+pickup*.74)*(.79+.073*pulse.w+.29*arc.z);
    paint=vec4(mix(luminous,hue,.37)+.14,alpha);
    gl_Position=alpha>.004?vec4(where,0.,1.):vec4(2.,2.,0.,1.);
    return;
  }
  float span=(style==3?.245:.109)*(.93+.27*b.x);
  float age=d/max(.048,span);
  float life=gauss(1.82*age)*sin(hub()*3.141593);
  vec2 dir=rot(turn+a.w+1.4*b.y+.74*age)*vec2(hand,.21);
  float speed=(.86+.27*a.x+.29*pulse.x)*(style==3?.23:.081);
  vec2 delta=speed*(dir*age+vec2(a.y,a.z)*.63*age*age);
  // Give the particles a local tangent from the very same reveal field.
  // The lane latent remains fixed while the neighbouring image changes.
  if(style==8){
    vec2 n=(2.*root-1.-center())*aspect;
    dir=rot(.38*v.y+.37*a.w)*n/max(.06,length(n));
    delta+=dir*.13*age*speed*11.;
  }else if(style==9){
    vec2 n=v.xy/max(.046,v.z);
    dir=vec2(hand,1.)*(rot(-.225*turn)*n);
    delta+=dir*(.093+.043*b.x)*age;
  }else if(style==10){
    dir=vec2(hand,1.)*(rot(-.64-.174*turn-v.y*1.570796)*vec2(v.z,0.));
    delta=dir*age*(.18+.057*a.w)+.017*b.xy;
  }else if(style==11){
    dir=vec2(hand,1.)*(rot(-.147*turn)*vec2(1.,.56*v.x));
    delta=dir*age*(.27+.071*b.x)+.059*b.yz*age*age;
    life*=.57+2.21*gauss(v.x*5.47);
  }
  // A local kick along the field, middle notes across it, high
  // notes part a flock down the centre. Preserve coverage and life.
  vec3 flick=chordAt(abs(age)*.91,sectionAt(v));
  delta+=dir*(.066*hand*flick.x)+vec2(-dir.y,dir.x)*
    (.072*flick.y+.063*flick.z*(part%2==0?1.:-1.));
  vec2 uv=root+.5*delta/aspect;
  float size=hash21(vec2(id+.01,salt));
  float r=(.74+1.68*size*size)*(style==3?2.4:1.)*(.83+.29*b.z+.052*pulse.z);
  xy=position.xy;
  float brightness=(.48+.32*size+.043*pulse.w+.061*pulse.z)*life;
  vec2 blob=rot(-turn-a.w)*xy*vec2(1.35+.79*abs(age),1.)*r;
  if(style>=8){
    float reach=style==11?5.71:style==10?3.2:2.11;
    blob=mat2(dir,vec2(-dir.y,dir.x))*xy*vec2(reach,1.)*r;
  }
  vec2 where=uv*2.-1.+blob*2./(aspect*height);
  gl_Position=life>.005?vec4(where,0.,1.):vec4(2.,2.,0.,1.);
  vec3 old=texture2D(oldImage,root).rgb;
  vec3 target=texture2D(newImage,uv).rgb;
  vec3 color=mix(old,target,smoothstep(-.48,.48,age));
  paint=vec4(.158+color*.74+tint(b.w+.47*a.y)*.37,brightness);
}
`;
const glow = /* glsl */ `
varying vec4 paint;
varying vec2 xy;
void main(){
 float d=dot(xy,xy);
 gl_FragColor=vec4(paint.rgb,paint.a*(exp(-6.7*d)+.105*exp(-2.71*d)));
}`;

// One program for all fields, one instanced draw for all the lit trails.
// The tiny lane texture is uploaded just once per change of scene.
export class Projection {
  constructor() {
    this.scene = new T.Scene();
    const map = new T.DataTexture(new Float32Array(lanes * 24), 6, lanes, T.RGBAFormat, T.FloatType);
    map.needsUpdate = true;
    this.map = map;
    this.u = {
      oldImage: uniform(null),
      newImage: uniform(null),
      aspect: uniform(new T.Vector2()),
      pathA: uniform(new T.Vector4()),
      pathB: uniform(new T.Vector4()),
      motif: uniform(new T.Vector4()),
      pulse: uniform(new T.Vector4()),
      voices: uniform(null),
      turn: uniform(0),
      hand: uniform(1),
      height: uniform(1),
      salt: uniform(0),
      style: uniform(0),
      profiles: uniform(map),
    };
    const surface = shader(this.u, screenVertex, fragment, { depthTest: false, depthWrite: false });
    const dust = shader(this.u, flights, glow, { ...additive, depthTest: false });
    this.scene.add(noCull(new T.PlaneGeometry(2, 2), surface));
    this.sparks = noCull(billboards(lanes * 112, {}), dust, 1);
    this.scene.add(this.sparks);
  }
  paint(renderer, camera, prev, next, pass, target, voices = null) {
    const u = this.u;
    if (pass.strands && this.strands !== pass.strands) {
      this.strands = pass.strands;
      const texels = this.map.image.data;
      for (let i = 0; i < lanes; i++) {
        texels.set(pass.strands.subarray(i * 16, i * 16 + 16), i * 24);
        texels.set(pass.trails.subarray(i * 8, i * 8 + 8), i * 24 + 16);
      }
      this.map.needsUpdate = true;
    }
    if (MIDWINTER_QA) this.sparks.geometry.instanceCount = lanes * (window.testNoRelay ? 96 : 112);
    u.voices.value = MIDWINTER_QA && window.testMute?.includes?.('flight') ? null : voices;
    u.oldImage.value = prev.texture;
    u.newImage.value = next.texture;
    const short = Math.min(next.width, next.height);
    u.aspect.value.set(next.width / short, next.height / short);
    u.height.value = short;
    u.pathA.value.fromArray(pass.controls);
    u.pathB.value.fromArray(pass.controls, 4);
    u.motif.value.fromArray(pass.motif);
    u.pulse.value.fromArray(pass.sound);
    u.style.value = pass.choice;
    u.turn.value = pass.turn;
    u.hand.value = pass.hand;
    u.salt.value = pass.salt;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, camera);
  }
}
