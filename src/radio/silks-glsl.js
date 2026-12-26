import { apart, leads, slow } from './silks-path.js';
import { stageGLSL } from './stage.js';

// So many steps in a row of the texture, and in one piece of the ribbon.
export const row = 1024,
  piece = 16;

export const ribbonVertex = /* glsl */ `
  ${stageGLSL}
  uniform highp sampler2D skein,lead;
  uniform vec4 span;
  uniform vec2 loose_,cut;
  uniform float place,flip,wound_;
  // Up to where it is broad, from where it still is, and how long the figure is.
  uniform vec3 broad;
  uniform mat4 before,pose,joints[6];
  varying vec3 at,local,normal_,along;
  varying vec2 st,ends;
  varying vec3 dyed;
  varying float step_,shut;
  struct Spot{vec3 at,hem,local;vec4 kind;vec2 dye;float cup;};
  void fetch_(int i,out vec4 a,out vec4 b,out vec4 c){
    if(i<${leads}){
      a=texelFetch(lead,ivec2(i,0),0);b=texelFetch(lead,ivec2(i,1),0);c=texelFetch(lead,ivec2(i,2),0);
    }else{
      i-=${leads};
      ivec2 q=ivec2(i%${row},3*(i/${row}));
      a=texelFetch(skein,q,0);b=texelFetch(skein,q+ivec2(0,1),0);c=texelFetch(skein,q+ivec2(0,2),0);
    }
  }
  Spot spot(float x){
    x=clamp(x,0.,span.z-1.);
    int i=int(x),j=min(i+1,int(span.z)-1);
    float f=x-float(i);
    vec4 a,b,c,d,e,g;
    fetch_(i,a,b,c);fetch_(j,d,e,g);
    a=mix(a,d,f);
    int joint=int(b.w+.01);
    float held=mix(c.w,g.w,f);
    vec3 hem=mix(b.xyz,e.xyz,f);
    Spot s;
    s.local=a.xyz;
    vec3 p=mix(a.xyz,(joints[joint]*vec4(a.xyz,1.)).xyz,held);
    hem=mix(hem,mat3(joints[joint])*hem,held);
    // It leaves the last figure as that one moves, and comes to the next as this one does.
    float u=x/${leads - 1}.,here=smoothstep(.72,.98,u),there=1.-smoothstep(0.,.3,u);
    vec3 off=vec3(${apart.toFixed(2)},0.,0.);
    p+=here*((pose*vec4(p,1.)).xyz-p)+there*((before*vec4(p+off,1.)).xyz-off-p);
    hem+=here*(mat3(pose)*hem-hem)+there*(mat3(before)*hem-hem);
    s.at=p;s.hem=hem;
    s.cup=mix(fract(b.w),fract(e.w),f);
    s.kind=vec4(a.w,b.w,c.z,held);
    s.dye=mix(c.xy,g.xy,f);
    return s;
  }
  void main(){
    float x=clamp((float(gl_InstanceID)+floor(span.x/${piece}.)+uv.x)*${piece}.,span.x,span.y);
    float side=2.*uv.y-1.;
    Spot s=spot(x),a=spot(x-1.),b=spot(x+1.);
    vec3 way=b.at-a.at,hem=s.hem;
    vec3 n=cross(way,hem);
    n*=inversesqrt(max(dot(n,n),1.e-12));
    ends=vec2(x-span.x,span.y-x);
    vec3 p=s.at;
    // Both ends are off the figure while they run.
    float tail=loose_.x*exp(-ends.x/20.),head=loose_.y*exp(-ends.y/15.);
    p+=n*(.42*tail+.3*head)*(.4+.6*s.kind.z);
    p+=tail*vec3(.22,.12+.1*sin(5.*swift),.1);
    // Loose silk waves in the air. What is wound answers a string with a breath.
    float y=x+wound_;
    // Turns that close in the end, and stay so.
    float fine=step(1.5,s.dye.y),bend=side>0.?s.kind.x:(s.cup-.5)/.8;
    float wave=sin(y*.11-4.2*swift)+.5*sin(y*.047-2.7*swift+1.);
    p+=n*s.kind.x*(1.-fine)*wave*(.045+.03*lightLevel.y);
    p+=n*s.kind.z*(1.-fine)*.05*pluck[int(x*.02)%12]*bell(mod(x-420.*swift,1500.)/90.-4.);
    float whole=length(hem),k=(x-${leads}.)/broad.z;
    float grown=mix(mix(.5,.16,cut.y),1.,smoothstep(0.,${slow.toFixed(2)},broad.x-k)*smoothstep(0.,${slow.toFixed(2)},k-broad.y));
    // Only the figure is drawn so. What flies there and what flies on is as broad as ever.
    grown=mix(1.,grown,smoothstep(-30.,20.,x-${leads}.)*smoothstep(0.,70.,span.z-40.-x));
    // A face is whole as soon as it is there.
    grown=max(grown,fine);
    vec3 across=hem/max(whole,1.e-5);
    // Never thinner than a line on the screen.
    if(whole>.004)grown=max(grown,min(1.,.0008*distance(cameraPosition,s.at+vec3(place,0.,0.))/whole));
    hem*=grown;
    shut=fine;
    s.cup*=1.-fine;
    p+=hem*side+n*s.cup*whole*(1.-grown*side*side);
    normal_=normalize(n+mix(max(2.*s.cup,mix(.45,.2,s.kind.z))*side,bend*abs(side),fine)*across+vec3(0.,1.e-6,0.));
    along=normalize(way+vec3(1.e-6,0.,0.));
    // Where the other stretch goes on there is no end.
    ends+=1e4*(1.-cut);
    local=s.local+vec3(0.,hem.y*side,0.);
    p.x+=place;
    p.y=max(p.y,.012+.002*side);
    if(flip<0.){p.y=-p.y;normal_.y=-normal_.y;along.y=-along.y;}
    at=p;
    st=vec2(y,uv.y);
    dyed=vec3(s.dye,s.kind.z);
    step_=length(way)*.5/max(whole,1.e-3);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    // On its edge it is still a line.
    if(whole>.004){
      vec2 u=(mat3(viewMatrix)*vec3(way.x,flip*way.y,way.z)).xy,o=(mat3(viewMatrix)*vec3(hem.x,flip*hem.y,hem.z)).xy;
      vec2 out_=vec2(-u.y,u.x)*inversesqrt(max(dot(u,u),1.e-9));
      out_*=dot(out_,o)<0.?-1.:1.;
      gl_Position.xy+=side*.0011*gl_Position.w*out_*vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.);
    }
  }
`;

// What was painted on the silk before it was wound, seen only from in front: her lips, a
// breath on the cheeks, lashes and brows; or the face of the cat.
const paintedGLSL = /* glsl */ `
  uniform float puss;
  // Where the middle of a face is and its size; the way it looks.
  uniform vec4 face;
  uniform vec4 gaze;
  vec3 whiskered(vec3 c,vec3 q){
    if(q.z<-.1)return c;
    float x=abs(q.x),y=q.y;
    vec3 ink=vec3(.03,.014,.035),cream=vec3(1.,.88,.76);
    vec3 mark=ramp(.52);
    // Tabby: strokes on the brow and the cheeks.
    float s=min(abs(q.x)-.045*smoothstep(.85,.4,y),abs(x-.2-.1*(y-.5))-.04*smoothstep(.8,.45,y));
    c=mix(c,mark,.85*smoothstep(.012,-.012,s)*smoothstep(.36,.42,y));
    s=abs(y+.1+.22*(x-.6))-.035*smoothstep(.5,.8,x);
    s=min(s,abs(y+.27+.1*(x-.6))-.03*smoothstep(.55,.8,x));
    c=mix(c,mark,.8*smoothstep(.012,-.012,s)*smoothstep(.62,.68,x));
    // A pale muzzle, and a blaze up to the brow.
    c=mix(c,cream,smoothstep(.04,-.04,length(vec2(x-.1,(y+.38)*1.15))-.3));
    c=mix(c,cream,smoothstep(.03,-.03,x-.07+.1*(y-.1))*smoothstep(.3,.1,y)*step(-.4,y));
    c=mix(c,vec3(.95,.42,.4),.3*bell((x-.55)/.15)*bell((y+.28)/.11));
    // Large eyes; she looks up at it.
    vec2 e=vec2(x-.35,y-.03)*mat2(.97,.24,-.24,.97);
    float d=length(e*vec2(1.,1.08+.2*step(0.,e.y)))-.185;
    c=mix(c,ink,smoothstep(.045,.03,d));
    vec3 iris=mix(vec3(.2,.78,.55),vec3(.95,.85,.3),sat(.5-3.*e.y));
    iris*=.75+.35*smoothstep(-.18,-.03,d);
    c=mix(c,iris,smoothstep(.008,-.008,d));
    vec2 p=vec2(q.x-.35*sign(q.x),y-.03)-vec2(.035,.045);
    c=mix(c,ink,smoothstep(.012,-.012,length(p*vec2(1.2,1.))-.12)*step(d,0.));
    c=mix(c,vec3(1.),smoothstep(.01,-.01,length(p-vec2(-.045,.055))-.038)*step(d,0.));
    c=mix(c,vec3(1.),.7*smoothstep(.01,-.01,length(p-vec2(.05,-.06))-.018)*step(d,0.));
    // A nose, and a small smile.
    float nose=max(abs(y+.19)-.045,x-.075-.6*(y+.19));
    c=mix(c,vec3(.86,.25,.3),smoothstep(.012,-.006,nose));
    float m=min(max(x-.012,abs(y+.28)-.05),abs(length(vec2(x-.085,y+.33))-.085)+step(-.33,y));
    c=mix(c,ink,.85*smoothstep(.02,.006,m));
    return c;
  }
  vec3 painted(vec3 c){
    vec3 q=(local-face.xyz)/face.w;
    q.xz=vec2(q.x*gaze.x+q.z*gaze.y,q.z*gaze.x-q.x*gaze.y);
    q.yz=vec2(q.y*gaze.z+q.z*gaze.w,q.z*gaze.z-q.y*gaze.w);
    if(puss>.5)return whiskered(c,q);
    if(q.z<.3)return c;
    float x=abs(q.x),y=q.y;
    vec3 rose=vec3(.6,.04,.07);
    // A small face is seen from afar.
    float bold=1.+1.2*step(face.w,.5);
    vec3 skin=mix(c,rose+.14,.24*bell((x-.4)/.17)*bell((y+.08)/.15));
    float w=q.x/.225,seam=-.342+.012*cos(9.*q.x);
    float top_=seam+.075*(1.-w*w)-.018*bell(q.x/.03),low=seam-.095*(1.-w*w);
    float lips=smoothstep(.01,-.01,y-top_)*smoothstep(-.01,.01,y-low)*step(abs(w),1.);
    skin=mix(skin,rose,.9*lips);
    skin*=1.-.65*bell((y-seam)/.007)*step(abs(w),.95);
    float t=(x-.265)/.15;
    float lash=.105+.055*t*t+.012*t;
    float in_=smoothstep(1.12,.95,abs(t));
    skin=mix(skin,vec3(.03,.012,.03),.92*in_*bell((y-lash)/((.017+.008*t)*bold)));
    skin=mix(skin,mix(dye[0],dye[1],.5)*.55+.05,.3*in_*smoothstep(lash,lash+.02,y)*smoothstep(.27,.15,y));
    float brow=.385+.05*sin((x-.1)*6.)-.1*max(0.,x-.36);
    skin=mix(skin,vec3(.07,.03,.05),.8*bell((y-brow)/(.022*(1.3-1.6*abs(x-.24))))*smoothstep(.09,.15,x)*smoothstep(.47,.38,x));
    return skin;
  }
`;
export const ribbonFragment = /* glsl */ `
  ${stageGLSL}
  uniform vec2 loose_;
  uniform vec4 lantern;
  uniform vec3 airs[3];
  uniform float flip;
  varying vec3 at,local,normal_,along;
  varying vec2 st,ends;
  varying vec3 dyed;
  varying float step_,shut;
  ${paintedGLSL}
  void main(){
    if(at.y*flip<0.)discard;
    // Where it crosses inside from limb to limb it is only a thread.
    if(step_>12.)discard;
    // Cut like a swallow's tail.
    float notch=1.1*(1.-abs(2.*st.y-1.))/max(step_,.05);
    if(min(ends.x,ends.y)<notch)discard;
    vec3 v=normalize(cameraPosition-at),n=normalize(normal_),t=normalize(along);
    float out_=dot(n,v),facing=abs(out_),inside=step(out_,0.);
    vec3 f=out_<0.?-n:n;
    vec3 key=normalize(vec3(-.5,.75,.6)),fill=normalize(vec3(.8,.15,.55)),back_=normalize(vec3(.35,.3,-.85));
    vec3 heart=lantern.xyz;
    key.y*=flip;back_.y*=flip;heart.y*=flip;
    vec3 silk=ramp(sat(dyed.x+.04*sin(.013*st.x)));
    silk=silk*silk*.45+silk*.55;
    vec3 ivory=vec3(.92,.79,.69);
    float pale=dyed.y-2.*step(1.5,dyed.y);
    // Her skin is warmer than any silk.
    ivory=mix(ivory,vec3(.97,.73,.6),smoothstep(.91,.925,pale));
    silk=mix(silk,ivory,pale);
    // Hair; an eye, a nostril: ink.
    silk=mix(silk,vec3(.17,.045,.06),step(1.1,dyed.x));
    silk=mix(silk,vec3(.02,.012,.03),step(1.5,dyed.x));
    if(face.w>0.&&inside<.5&&(puss>.5?dyed.y>1.5:pale>.5))silk=mix(silk,painted(silk),mix(1.,shut,step(1.5,dyed.y)));
    // Warp of one dye, weft of another.
    vec3 weft=mix(ramp(fract(dyed.x+.35)),vec3(.62,.56,.8),pale);
    silk=mix(silk,weft,.45*pow(1.-facing,2.));
    float day=sat(.55*dot(f,key)+.45);
    vec3 h=normalize(key+v),h2=normalize(fill+v);
    float a=dot(t,h),b=dot(t,h2);
    float shine=pow(max(0.,1.-a*a),40.)*pow(sat(dot(f,h)),7.);
    float shine2=pow(max(0.,1.-b*b),26.)*pow(sat(dot(f,h2)),5.);
    float rim=pow(1.-facing,3.)*sat(.5+dot(f,back_));
    vec3 c=silk*(.1+.95*day*day);
    c+=mix(vec3(1.,.95,.88),silk,.4)*(.6*shine+.16*shine2);
    c+=airs[2]*rim*.5;
    // Within, a lamp.
    float warm=lantern.w*exp(-.6*length(at-heart));
    vec3 within=silk*.12+(.25+silk)*vec3(1.,.5,.2)*warm*1.6;
    c=mix(c,within,inside*dyed.z);
    // A gold thread along each hem, and the notes that run on it.
    float hem=min(st.y,1.-st.y),edge=max(fwidth(st.y),1.e-4);
    float gold=smoothstep(.1+edge,.1,hem)*smoothstep(.035-edge,.035,hem)*sat(.12/edge);
    float note=bell(9.*(fract(st.x/260.-.5*swift)-.5))*lightBand(int(st.x/260.));
    c=mix(c,vec3(1.,.68,.3)*(.2+.7*day+shine+1.6*note),gold*mix(.8,.65,pale)*(1.-shut)*step(dyed.x,1.5));
    // The loose ends keep their own color as the silk changes hands.
    // Their glow follows the moving cuts, fading as the figure closes.
    float tail=loose_.x*exp(-ends.x/15.);
    float head=loose_.y*exp(-ends.y/15.);
    c+=(vec3(.11,.79,1.)*tail+vec3(1.,.5,.09)*head)*(.6+.65*gold);
    // The shadow of a turn on the one below it.
    c*=1.-.35*dyed.z*(1.-shut)*smoothstep(.13,0.,st.y);
    float there=smoothstep(0.,min(1.3*edge,.09),hem);
    there=max(there,shut);
    if(flip<0.){there*=.42*exp(1.1*at.y);}
    gl_FragColor=vec4(max(c,vec3(0.)),there);
  }
`;
