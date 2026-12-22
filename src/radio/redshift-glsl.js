import { stageGLSL } from './stage.js';
import { lineGLSL, pieceGLSL } from './hide.js';
import { stations } from './redshift-hare.js';

// From one picture to the next, the opening of a picture, the ground in it, the road.
export const pitch = 6.9;
export const ground = -1.72;
export const road = -3.35;

// Four films. k: which, q: place in the picture (up to 3.1, 2.1), s: how far it has run.
const worldGLSL = /* glsl */ `
uniform vec4 reel;    // the film at home, first picture of the splices, run, lamp
uniform vec4 anchor;  // where the camera is, how high the road, the curtain, light on the road
uniform vec3 runner;  // the hare that got out
uniform vec2 shade;
uniform vec2 scope;   // the picture that is on the screen, and how far it has widened
const float apart=${pitch.toFixed(1)};
int filmAt(float i){
  float n=i-reel.y;
  return int(mod(reel.x+(n<0.?0.:1.+floor(n*.5+.01)),4.));
}
// In the house one picture grows as wide as the screen.
float wide(float i){return i==scope.x?mix(2.86,4.7,scope.y):2.86;}
float windowAt(float x){return abs(x-scope.x*apart)<wide(scope.x)+.5?scope.x:floor(x/apart+.5);}
float ridge(float x,float seed){return noise(vec2(x,seed))*.65+.25*noise(vec2(x*2.7,seed+4.))+.1*noise(vec2(x*7.1,seed+9.));}
float disc(vec2 q,float r,float e){return smoothstep(e,-e,length(q)-r);}
float dash(vec2 q,vec2 a,vec2 b,float r,float e){
  vec2 d=b-a;
  return smoothstep(e,-e,length(q-a-d*sat(dot(q-a,d)/dot(d,d)))-r);
}
// A moon of plaster that is not pleased with all this running.
vec3 plasterMoon(vec2 q,float e){
  float r=length(q);
  vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));
  float crater=noise(q*3.7+4.)*.6+.4*noise(q*9.+1.);
  float lit=.45+.6*sat(dot(n,normalize(vec3(-.55,.5,.7))))-.2*smoothstep(.55,.75,crater);
  for(int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    vec2 p=q-vec2(.34*s,.2);
    lit-=.32*exp(-9.*dot(p*vec2(1.,1.4),p*vec2(1.,1.4)));
    lit+=.55*disc(p*vec2(1.,1.5),.15,e*2.);
    vec2 g=vec2(-.05,-.03);
    lit-=.95*disc(p-g,.075,e*2.);
    lit-=.55*dash(p,vec2(-.2,.19-.05*s),vec2(.2,.19+.05*s),.035,e*2.);
    // Cheeks.
    vec2 c=q-vec2(.48*s,-.24);
    lit+=.2*exp(-11.*dot(c,c));
  }
  lit+=.32*exp(-60.*pow(abs(q.x+.03),2.))*smoothstep(-.28,-.1,q.y)*smoothstep(.28,.1,q.y);
  lit-=.35*exp(-90.*dot(q-vec2(.02,-.24),q-vec2(.02,-.24)));
  float smile=abs(length((q-vec2(0.,-.1))*vec2(.8,1.))-.4);
  lit-=.7*smoothstep(.045,.015,smile)*smoothstep(-.3,-.38,q.y);
  return vec3(lit);
}
vec3 filmWorld(int k,vec2 q,float s,float e){
  vec3 c;
  float low=${ground.toFixed(2)};
  float hop=beat(k*3)+.35*mass.x;
  if(k==0){
    // Cut out of cardboard, stars on threads, no color.
    c=vec3(.05+.12*smoothstep(-1.5,2.2,q.y));
    for(int i=0;i<6;i++){
      float f=float(i),x=mod(f*1.37-.05*s+3.4,7.)-3.5,y=1.55-.75*hash21(vec2(f,3.))+.05*sin(clock*1.3+f);
      c+=.16*step(y,q.y)*smoothstep(e+.006,.0,abs(q.x-x));
      vec2 p=turn(.25*sin(clock+f))*(q-vec2(x,y));
      float a=atan(p.y,p.x),r=length(p);
      c=mix(c,vec3(.9+.5*beat(i)),smoothstep(e,-e,r-.13*(.68+.4*cos(5.*a))));
    }
    vec2 m=(q-vec2(1.35,.72))/.98;
    float o=smoothstep(e,-e,length(m)-1.);
    c+=.3*exp(-2.6*max(0.,length(m)-1.));
    c=mix(c,plasterMoon(turn(.1*sin(.7*clock))*m,e),o);
    for(int i=0;i<3;i++){
      float f=float(i),x=q.x+s*(.12+.12*f);
      float h=-.5-.42*f+.8*(ridge(x*(.7+.2*f),f*5.)-.5);
      float t=smoothstep(e,-e,q.y-h);
      c=mix(c,vec3(.36-.1*f)*(.55+.6*smoothstep(-.5,.05,q.y-h)),t);
      c+=.25*t*smoothstep(.05,.0,h-q.y);
    }
    vec2 g=vec2(q.x+s*.9,q.y);
    c=mix(c,vec3(.32+.22*ridge(g.x*1.9,2.)-.25*disc((vec2(fract(g.x*.31)-.5,g.y+1.86))*vec2(3.2,9.),.7,.3)),smoothstep(e,-e,q.y-low-.22));
  }else if(k==1){
    // The west in too much color.
    c=mix(vec3(1.35,.42,.1),vec3(.42,.07,.2),smoothstep(-.7,1.1,q.y));
    c=mix(c,vec3(.09,.05,.2),smoothstep(.8,2.3,q.y));
    vec2 m=q-vec2(-1.15,.12);
    float r=length(m);
    c+=vec3(1.1,.45,.1)*.55*exp(-1.5*max(0.,r-1.1));
    float slats=smoothstep(-.02,.02,sin(m.y*24.)+.75+1.5*m.y);
    c=mix(c,vec3(2.2,1.25,.36),smoothstep(e,-e,r-1.1)*slats);
    for(int i=0;i<3;i++){
      float f=float(i),x=q.x+s*(.05+.09*f)+f*2.;
      float cell=floor(x*.42),v=fract(x*.42)-.5;
      float tall=.35+.8*hash21(vec2(cell,f));
      float flat_=smoothstep(.36,.2+.08*noise(vec2(q.y*5.,cell)),abs(v))*tall*(.9+.14*noise(vec2(x*3.,f)));
      float t=smoothstep(e,-e,q.y+1.05+.2*f-flat_);
      vec3 rock=mix(vec3(.62,.14,.13),vec3(.2,.035,.075),f*.5)*(.8+.35*step(.5,fract(q.y*4.6+.4*noise(vec2(x*2.,1.)))));
      c=mix(c,rock,t);
    }
    // A cactus now and then.
    float x=q.x+s*.42,cell=floor(x/3.7);
    vec2 p=vec2((fract(x/3.7)-.5)*3.7+.9*(hash21(vec2(cell,2.))-.5),q.y+1.5);
    float cactus=max(dash(p,vec2(0.),vec2(0.,1.45),.13,e),max(dash(p,vec2(.42,.62),vec2(.42,1.1),.09,e),dash(p,vec2(0.,.6),vec2(.42,.62),.08,e)));
    cactus=max(cactus,max(dash(p,vec2(-.38,.85),vec2(-.38,1.25),.085,e),dash(p,vec2(0.,.83),vec2(-.38,.85),.075,e)));
    c=mix(c,vec3(.05,.1,.075)+vec3(.5,.16,.03)*smoothstep(.02,.12,p.x),cactus);
    c=mix(c,mix(vec3(.72,.2,.07),vec3(.36,.08,.06),noise(vec2((q.x+s*.9)*1.6,q.y*11.))),smoothstep(e,-e,q.y-low-.2));
  }else if(k==2){
    // Under the sea; nobody told him that hares cannot.
    c=mix(vec3(.004,.05,.14),vec3(.02,.36,.56),smoothstep(-1.9,2.3,q.y));
    float ray=noise(vec2((q.x+.55*q.y)*1.9+.2*clock,.3*clock))*noise(vec2((q.x+.5*q.y)*4.3-.13*clock,7.));
    c+=vec3(.25,.7,.8)*1.3*ray*smoothstep(-1.8,2.,q.y);
    // A school of fish that turns together.
    for(int i=0;i<14;i++){
      float f=float(i);
      vec2 o=vec2(mod(hash21(vec2(f,1.))*8.-.35*s*.4-.4*clock,8.)-4.,.7+.75*sin(f*2.4)*.8+.14*sin(clock+f));
      vec2 p=(q-o)*vec2(-1.,1.);
      p.y+=.03*sin(7.*clock+f+p.x*9.);
      float body=length(p*vec2(1.,2.3))-.17;
      body=min(body,max(abs(p.y)-.6*(-.1-p.x),-.31-p.x));
      vec3 hue=i%3==0?vec3(1.5,.62,.1):vec3(1.25,.9,.25);
      c=mix(c,hue*(.55+1.6*sat(p.y+.1))*(1.-.8*disc(p-vec2(.1,.02),.018,e)),smoothstep(e,-e,body)*.95);
    }
    for(int i=0;i<2;i++){
      float f=float(i),x=q.x+s*(.18+.2*f);
      float cell=floor(x*1.5),v=(fract(x*1.5)-.5)/1.5;
      float tall=.7+1.5*hash21(vec2(cell,f+3.));
      v+=.1*sin(q.y*3.2+1.4*clock+cell)*smoothstep(-1.7,0.,q.y);
      float leaf=smoothstep(e,-e,abs(v)-.05*(1.+.7*sin(q.y*17.+cell))*smoothstep(tall,tall-.7,q.y+1.7))*step(q.y,tall-1.7);
      c=mix(c,mix(vec3(.01,.2,.17),vec3(.02,.32,.12),f)*(.6+.3*q.y+.6),leaf);
    }
    float x=q.x+s*.5,cell=floor(x/1.9);
    vec2 p=vec2((fract(x/1.9)-.5)*1.9,q.y+1.6);
    float a=atan(p.x,p.y),r=length(p);
    float coral=smoothstep(e,-e,r-.62*(.55+.45*pow(abs(cos(a*4.5)),.6))*(.6+.6*hash21(vec2(cell,8.))))*step(0.,p.y);
    c=mix(c,mix(vec3(1.15,.2,.32),vec3(.9,.42,.12),step(.5,hash21(vec2(cell,5.))))*(.35+r),coral);
    c=mix(c,vec3(.62,.6,.42)*(.55+.45*noise(vec2((q.x+s*.9)*2.,q.y*14.)))+vec3(.1,.35,.3)*ray,smoothstep(e,-e,q.y-low-.2));
    vec2 b=vec2(fract(q.x*1.1)-.5,fract(q.y*.55-.35*clock+hash21(vec2(floor(q.x*1.1),2.)))-.5)/vec2(1.1,.55);
    b.x+=.08*sin(q.y*6.);
    c+=vec3(.5,.9,.9)*smoothstep(e+.012,0.,abs(length(b)-.07));
  }else{
    // A winter night in the north.
    c=mix(vec3(.06,.13,.34),vec3(.006,.012,.06),smoothstep(-1.,2.,q.y));
    float v=q.y-.45-.4*noise(vec2(q.x*.55+.1*clock,2.))-.2*sin(q.x*.9+.3*clock);
    float curtain=exp(-2.1*max(v,0.))*smoothstep(-.12,.05,v)*(.5+.6*noise(vec2(q.x*7.+2.*v,clock*.4)));
    c+=mix(vec3(.1,1.1,.55),vec3(.65,.18,1.),sat(v*.9))*curtain*(.75+.5*hop);
    vec2 cell=floor(q*8.);
    c+=vec3(.8,.9,1.1)*disc(fract(q*8.)-.5,.06+.05*hash21(cell+9.),.05)*step(.86,hash21(cell))*smoothstep(-.4,.6,q.y);
    for(int i=0;i<3;i++){
      float f=float(i),x=q.x+s*(.08+.13*f)+3.*f,wide=1.25-.12*f;
      float n=floor(x/wide),u=(fract(x/wide)-.5)*wide+.3*(hash21(vec2(n,f))-.5);
      float tall=1.15+.75*hash21(vec2(n,f+4.)),y=q.y+1.6-.14*(2.-f);
      float k=fract(y*3.6/tall),half_=.42*(1.-y/tall)*(.62+.5*(1.-k));
      float t=smoothstep(e,-e,abs(u)-half_)*step(y,tall);
      vec3 tree=mix(vec3(.05,.13,.25),vec3(.012,.04,.085),f*.5);
      tree=mix(tree,vec3(.45,.62,.95)*(.42+.3*f),smoothstep(.35,.1,k-.5*abs(u))*.8);
      c=mix(c,tree,t);
    }
    // A house with a light on.
    float x=mod(q.x+s*.34+5.,13.)-6.5;
    vec2 p=vec2(x,q.y+1.5);
    float wall=smoothstep(e,-e,max(abs(p.x)-.62,abs(p.y-.3)-.42));
    c=mix(c,vec3(.13,.045,.03),wall);
    c=mix(c,vec3(2.4,1.25,.35),smoothstep(e,-e,max(abs(abs(p.x)-.29)-.13,abs(p.y-.36)-.16)));
    float roof=max(abs(p.x)*.72+p.y-1.3,.62-p.y);
    c=mix(c,vec3(.6,.75,1.1),smoothstep(e,-e,roof));
    c+=vec3(1.,.5,.15)*.35*exp(-3.*length(p-vec2(0.,.3)));
    float snow=low+.2+.1*sin((q.x+s*.9)*1.1);
    c=mix(c,mix(vec3(.27,.4,.72),vec3(.62,.78,1.05),smoothstep(-.5,.0,q.y-snow))*(.8+.25*noise(vec2((q.x+s*.9)*2.,q.y*9.))),smoothstep(e,-e,q.y-snow));
    for(int i=0;i<3;i++){
      float z=1.6+float(i)*1.5;
      vec2 g=q*z+vec2(s*.5+.3*sin(clock+float(i)),clock*1.3);
      vec2 o=fract(g)-.5,r=vec2(hash21(floor(g)),hash21(floor(g)+7.))-.5;
      c+=vec3(.75,.85,1.)*disc(o-.6*r,.06,.04)*step(.35,hash21(floor(g)+3.));
    }
  }
  return c;
}
// What the stock of each film does to color.
vec3 develop(vec3 c,int k){
  float l=dot(c,vec3(.3,.59,.11));
  if(k==0)return vec3(1.02,.98,.9)*smoothstep(-.02,1.15,l*1.25)*1.05;
  if(k==1)return mix(vec3(l)*vec3(1.35,.82,.45),c*vec3(1.25,.92,.7),.62);
  if(k==2)return mix(vec3(l)*vec3(.14,.8,1.15),c*vec3(.7,1.,1.),.55);
  return c*vec3(.82,.95,1.2);
}
// Lamps go out far away from us.
float lampAt(float x){return smoothstep(25.,13.,abs(x-anchor.x));}
`;

// For the hall: the films, and the light that a screen throws back.
export const hallGLSL = /* glsl */ `${worldGLSL}
vec3 screenLight(int k){
  vec3 c=k==0?vec3(.95,.93,.88):k==1?vec3(1.3,.62,.3):k==2?vec3(.3,.85,1.05):vec3(.5,.75,1.15);
  return c*reel.w*(.9+.25*lightLevel.y);
}`;

const loose = `uniform vec4 anchor;
vec3 bow(vec3 p){
  float d=p.x-anchor.x,a=max(0.,abs(d)-9.);
  p.z-=.028*a*a;
  p.y+=.006*a*a*(d>0.?1.:-.4);
  return p;
}`;
export const bowed = (x, far) => {
  const a = Math.max(0, Math.abs(x - far) - 9);
  return [0.006 * a * a * (x > far ? 1 : -0.4), -0.028 * a * a];
};

// Pictures behind the strip, and the strip with its windows and sprocket holes.
export const pictureGLSL = {
  code: loose,
  vertex: `p=bow(vec3(anchor.x+(st.x-.5)*62.,(st.y-.5)*5.,-1.5));`,
  fragmentCode: worldGLSL,
  fragment: /* glsl */ `
    // Which window we look through.
    float x0=mix(cameraPosition.x,at.x,(cameraPosition.z-at.z-1.5)/(cameraPosition.z-at.z));
    float i=windowAt(x0);
    vec2 q=vec2(at.x-i*apart,mix(-2.5,2.5,st.y));
    float e=max(.004,fwidth(q.y)*.8);
    int k=filmAt(i);
    vec3 c=filmWorld(k,q,reel.z+i*3.1,e);
    // The shadow of who runs here.
    float x=shade.x>.5?at.x-runner.x:shade.x<-.5&&i>=shade.y&&(i<shade.y+.5||i>shade.y+2.5)?99.:q.x;
    c*=1.-.55*exp(-.35*x*x-90.*pow(q.y-(${(ground - 0.03).toFixed(2)}),2.));
    c=develop(c,k);
    // An old lamp, scratches, dust.
    float scratch=smoothstep(.012,.0,abs(fract(q.x*.17+hash21(vec2(floor(clock*9.),i)))-.5)*6.)*step(.8,hash21(vec2(floor(clock*9.),i+5.)));
    float over=2.86/wide(i);
    c*=max(.2,1.-.041*dot(q*vec2(over,1.),q*vec2(over,1.)))*(.93+.07*noise(vec2(clock*7.,i)));
    c+=.1*scratch;
    c*=reel.w*lampAt(at.x)*(.9+.35*lightBand(int(mod(i,12.))));
    gl_FragColor=vec4(c,1.);`,
};
export const stripGLSL = (flat_) => ({
  code: loose,
  vertex: flat_
    ? `p=vec3(anchor.x+(st.x-.5)*110.,0.,0.);
       float d=p.x-anchor.x;
       p.y=anchor.y+.0035*d*d*(d>0.?.6:1.)+.05*chordAt(st.x,.4).x*smoothstep(6.,20.,abs(d));
       p.z=4.+(.5-st.y)*6.4;`
    : `p=bow(vec3(anchor.x+(st.x-.5)*62.,(st.y-.5)*6.4,0.));`,
  fragmentCode: worldGLSL,
  fragment: /* glsl */ `
    float i=windowAt(at.x);
    vec2 q=vec2(at.x-i*apart,(st.y-.5)*6.4);
    float fw=max(.004,length(vec2(fwidth(at.x),fwidth(q.y)))*.6);
    vec2 h=vec2((fract(at.x*6./apart)-.5)*apart/6.,abs(q.y)-2.66);
    vec2 b=abs(h)-vec2(.17,.12);
    float hole=length(max(b,0.))+min(max(b.x,b.y),0.)-.08;
    if(hole<0.)discard;
    b=abs(q)-vec2(wide(i),1.86);
    float pane=length(max(b,0.))+min(max(b.x,b.y),0.)-.24;
    ${flat_ ? '' : 'if(pane<0.)discard;'}
    vec3 v=normalize(cameraPosition-at),n=${flat_ ? 'vec3(0.,1.,0.)' : 'vec3(0.,0.,1.)'};
    vec3 c=vec3(.017,.011,.013);
    // Its gloss, and light that creeps out of the pictures.
    vec3 r=reflect(-v,n);
    c+=vec3(.16,.13,.17)*pow(sat(1.-abs(dot(r,normalize(vec3(-.35,.75,.5)))-.72)*2.4),6.);
    c+=mix(dye[0],dye[2],.5+.5*sin(at.x*.21))*.05*pow(1.-sat(dot(n,v)),3.);
    vec3 lampColor=develop(vec3(1.,.8,.55),filmAt(i));
    float on=reel.w*lampAt(at.x);
    c+=lampColor*on*(.42*exp(-16.*max(pane,0.))+.05);
    c+=vec3(.5,.4,.3)*bell(hole/max(.02,fw))*.32;
    // Marks between the holes and the edge.
    float mark=smoothstep(fw,-fw,max(abs(abs(q.y)-3.02)-.05,abs(fract(at.x*1.74)-.5)-.12-.2*step(.6,hash21(vec2(floor(at.x*1.74),1.)))));
    c+=vec3(1.,.5,.12)*.55*mark*(.5+beat(int(mod(floor(at.x*1.74),12.))));
    ${
      flat_
        ? `if(pane<fw){
      int k=filmAt(i);
      vec3 w=develop(filmWorld(k,q,reel.z*.3+i*3.1,max(.004,fw)),k)*anchor.w*(1.-.08*dot(q,q)*.5);
      // Steps light it up.
      float step_=exp(-.16*pow(at.x-runner.x,2.));
      w*=.5+.8*step_*(1.+.7*punch.x);
      w*=1.-.6*exp(-.5*pow(at.x-runner.x,2.)-1.4*pow(at.z-runner.z,2.))*step(-3.,runner.y-anchor.y)*smoothstep(3.,0.,runner.y-anchor.y);
      c=mix(c,w,smoothstep(fw,-fw,pane));
    }
    c*=smoothstep(52.,24.,abs(at.x-anchor.x));`
        : ''
    }
    gl_FragColor=vec4(c,1.);`,
});

const common = /* glsl */ `
${stageGLSL}
uniform vec4 stand,state; // place and size; film, inside of it, lids, gaze
uniform vec2 roll;    // over to the side, and around
varying vec3 at,vN,inner;
varying vec4 tint;
varying float hair,mirror_;
`;
const posed = /* glsl */ `
${common}
${lineGLSL(stations)}
uniform vec3 skull,ahead,over;
void hang(vec4 joint,vec3 o,vec3 n,out vec3 p,out vec3 N){
  int k=int(joint.x+.5);
  vec3 c;mat3 m;
  if(k<7){line(k,joint.y,c,m);if(k>4)o*=1.4;}
  else{c=skull;m=mat3(ahead,over,cross(ahead,over));o*=1.42;}
  p=(c+m*o)*stand.w;
  N=m*n;
  // It runs along x.
  mat2 lean=turn(roll.x),yaw=turn(roll.y);
  p=vec3(p.z,p.y,-p.x);N=vec3(N.z,N.y,-N.x);
  p.xy=lean*p.xy;N.xy=lean*N.xy;
  p.xz=yaw*p.xz;N.xz=yaw*N.xz;
  p+=stand.xyz;
}
`;
const light = /* glsl */ `
${worldGLSL}
vec3 finish(vec3 base,vec3 n,vec3 v,float shine){
  float in_=state.y;
  int k=int(state.x+.5);
  vec3 L=normalize(vec3(.35,.75,.8));
  float wrap=sat(dot(n,L)*.62+.38);
  vec3 key=mix(vec3(1.5,1.28,1.02),vec3(1.35,1.25,1.1),in_);
  vec3 c=base*(key*wrap*wrap*1.15*(.72+.28*sat(n.y+.75))+vec3(.1,.11,.17)*(.6+.4*n.y));
  // Light from the pictures under and behind it.
  vec3 glow=develop(vec3(1.,.8,.55),int(reel.x+.5));
  c+=base*glow*(.5*sat(-n.y)+.35*sat(-n.z))*(1.-in_);
  float edge=pow(1.-sat(dot(n,v)),3.);
  // Blue in front, red behind: so fast is it.
  vec3 speed=n.x>0.?vec3(.45,.75,1.7):vec3(1.7,.4,.24);
  c+=edge*mix(speed*(.35+.65*abs(n.x))*1.25,vec3(.6,.55,.5),in_)*shine;
  if(in_>.5)c=develop(c,k)*reel.w*lampAt(stand.x);
  else c*=smoothstep(40.,24.,abs(stand.x-anchor.x));
  return c;
}
const vec3 russet=vec3(.4,.225,.115),cream=vec3(.93,.84,.71),soot=vec3(.035,.022,.022);
`;
export const skinVertex = /* glsl */ `
${posed}
attribute vec4 joint,paint;
void main(){
  vec3 q=position,p,n;
  q.y+=joint.z*sin(2.1*clock+joint.w*1.7);
  hang(joint,q,normal,p,n);
  at=p;vN=n;mirror_=joint.w;hair=0.;
  inner=paint.w>2.5&&paint.w<3.5?paint.xyz:position;
  tint=paint;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const skinFragment = /* glsl */ `
${common}
${light}
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  int matter=int(tint.w+.5);
  vec3 base=mix(russet*.72,cream*.8,tint.x);
  base=mix(base,soot,tint.y);
  float shine=.3;
  vec3 more=vec3(0.);
  if(matter==1){base=mix(vec3(.75,.33,.27),vec3(.42,.16,.12),tint.z);more=vec3(.16,.03,.015)*sat(-n.z+.6);}
  else if(matter==2){base=vec3(.42,.13,.12);more=vec3(.5)*pow(sat(dot(n,normalize(v+vec3(.3,.8,.6)))),24.);}
  else if(matter==4)base=vec3(.9,.86,.8);
  else if(matter==3){
    // The eye looks out to the side of its head.
    vec3 e=normalize(inner);
    vec3 look=normalize(vec3(.42+state.w,.06,mirror_));
    vec3 a=normalize(cross(vec3(0.,1.,0.),look)),b=cross(look,a);
    vec2 q=vec2(dot(e,a),dot(e,b));
    float r=length(q);
    vec3 i=mix(vec3(.012,.006,.004),vec3(.4,.17,.04)*(1.1-1.1*q.y),smoothstep(.5,.68,r));
    i*=smoothstep(.92,.8,r);
    base=i;
    vec3 half_=normalize(v+normalize(vec3(-.1,.8,.75)));
    more=vec3(1.7)*smoothstep(.955,.975,dot(n,half_))+vec3(.1,.13,.2)*sat(n.y);
    more+=vec3(.25)*smoothstep(.93,.96,dot(n,normalize(v+vec3(.35,-.4,.2))));
    float lid=mix(-1.,.78,state.z)-e.y-.16*abs(q.x);
    float open=smoothstep(-.02,.03,lid);
    base=mix(russet*.55,base,open);
    more*=open;
    shine=.12;
  }
  gl_FragColor=vec4(max(finish(base,n,v,shine)+develop(more,state.y>.5?int(state.x+.5):3)*(state.y>.5?reel.w*lampAt(stand.x):1.),vec3(0.)),1.);
}
`;
export const coatVertex = /* glsl */ `
${posed}
${pieceGLSL}
void main(){
  vec3 d=way.xyz,n=normalize(face.xyz-d*dot(face.xyz,d));
  vec4 A1=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
  float lift=.08*A1.x+.24*max(0.,chordAt(hinge.y,.3).x)+hinge.z*sin(3.6*clock+9.*hinge.w+3.*hinge.y);
  vec3 e=d;d=e*cos(lift)+n*sin(lift);n=n*cos(lift)-e*sin(lift);
  vec3 p,N,q,M;
  piece(d,n,p,N);
  hang(hinge,p,N,q,M);
  // A soft coat takes the light of the body under it.
  vec3 q0,M0;
  hang(hinge,foot.xyz,face.xyz,q0,M0);
  at=q;vN=mix(M0,M,dot(M0,M)<0.?-.22:.22);tint=coat;inner=p;hair=position.y;mirror_=0.;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;
export const coatFragment = /* glsl */ `
${common}
${light}
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  n=normalize(n+v*max(0.,.12-dot(n,v)));
  // Dusky at the root, sandy towards the tip, and a few dark hairs among them.
  vec3 own=russet*mix(.86,1.14,tint.z);
  own=mix(own*.76,own,smoothstep(0.,.5,hair));
  own=mix(own,vec3(.7,.46,.26),smoothstep(.35,1.,hair)*.42);
  own=mix(own,russet*.42,smoothstep(.86,.93,tint.z)*.7);
  vec3 base=mix(own,cream*mix(.78,1.04,hair),tint.x);
  base=mix(base,soot,tint.y);
  gl_FragColor=vec4(max(finish(base,n,v,.2+.4*hair),vec3(0.)),1.);
}
`;

// Night. What we run towards is blue, what we leave is red.
export const voidGLSL = (heavens) => /* glsl */ `
${heavens}
vec3 sky(vec3 ray,vec2 xy){
  vec3 c=heavens(ray)*.55+vec3(.006,.005,.014);
  float h=exp(-7.*pow(ray.y+.12+.1*ray.x,2.));
  float mist=.45+.75*fbm(ray.xy*3.+vec2(ray.z*2.-.12*swift,1.));
  c+=mix(vec3(.62,.085,.03),vec3(.05,.17,.6),smoothstep(-.45,.45,ray.x))*h*mist*(.11+.05*mass.x);
  return c;
}`;

// A house for all this: velvet, a stage, and the light of the picture on them.
export const houseGLSL = {
  code: 'uniform vec4 anchor;',
  vertex: `p=vec3(anchor.x+(st.x-.5)*70.,(st.y-.5)*44.+3.,.9);`,
  fragmentCode: worldGLSL,
  fragment: /* glsl */ `
    float shut=anchor.z;
    vec2 q=vec2(at.x-anchor.x,at.y);
    vec3 lamp=develop(vec3(1.,.78,.55),filmAt(floor(anchor.x/apart+.5)))*reel.w*(.9+.2*lightLevel.y);
    float near=exp(-.17*max(0.,length(q*vec2(.62,1.))-2.6));
    vec3 c=vec3(0.);
    float a=0.,e=fwidth(q.x)*.8+.004;
    // The wings, gathered in folds.
    float edge=mix(17.5,4.62,shut)+.1*sin(q.y*.8+1.2*clock)*(1.-shut);
    float t=abs(q.x)-edge;
    float fold=t*mix(1.5,3.1,shut)+.35*sin(q.y*.45+q.x);
    float w=.5+.5*cos(fold*3.1),side=-sin(fold*3.1)*sign(q.x);
    vec3 velvet=vec3(.3,.012,.022)*(.18+.82*w*w)+vec3(.42,.05,.05)*pow(w,6.)*.5;
    vec3 folds=velvet*(.3+1.9*near*lamp*(.55+.45*sat(-side*.8+.4)));
    folds+=vec3(1.,.62,.2)*.5*bell((t-.16)*16.)*(.35+near);
    c=mix(c,folds,smoothstep(-e,e,t));a=max(a,smoothstep(-e,e,t));
    // The valance with its fringe.
    float x=abs(q.x)/2.6,drop=mix(13.,2.05,shut)-.55*(1.-pow(abs(fract(x)*2.-1.),2.))*step(5.2,abs(q.x))-.1;
    float up=q.y-drop;
    w=.5+.5*cos(q.x*5.+sin(q.x*2.));
    vec3 val=(vec3(.34,.014,.026)*(.25+.75*w)+vec3(.05,.01,.01))*(.35+1.7*near*lamp)*smoothstep(-.2,2.,up+1.);
    val=mix(val,vec3(.95,.6,.2)*(.55+.45*step(.5,fract(q.x*9.)))*(.22+near),smoothstep(.22,.2,up)*step(0.,up));
    c=mix(c,val,smoothstep(-e,e,up));a=max(a,smoothstep(-e,e,up));
    // The stage.
    float low=mix(-13.,-1.98,shut)-q.y;
    vec3 floor_=vec3(.07,.032,.02)*(.7+.5*noise(vec2(q.x*.7,q.y*9.)))*(.4+2.6*near*lamp);
    floor_=mix(floor_,vec3(.022,.011,.012)*(.6+.6*near),smoothstep(.8,.85,low));
    floor_+=vec3(1.,.6,.2)*.3*bell((low-.82)*22.)*(.2+near);
    c=mix(c,floor_,smoothstep(-e,e,low));a=max(a,smoothstep(-e,e,low));
    if(a<.004)discard;
    gl_FragColor=vec4(c,a);`,
};
