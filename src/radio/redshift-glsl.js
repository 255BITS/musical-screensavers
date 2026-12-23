import { stageGLSL } from './stage.js';
import { lineGLSL, pieceGLSL } from './hide.js';
import { stations } from './redshift-hare.js';
import { ground } from './redshift-plan.js';
import { worldGLSL } from './redshift-worlds.js';

// For the hall: the films, and the light that a screen throws back.
export const hallGLSL = /* glsl */ `${worldGLSL}
uniform vec3 screenGlow;
vec3 screenLight(){return screenGlow*reel.w*(.9+.25*lightLevel.y);}`;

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
  vertex: `p=bow(vec3(anchor.x+(st.x-.5)*62.,(st.y-.5)*7.,-1.5));`,
  fragmentCode: worldGLSL,
  fragment: /* glsl */ `
    // Which window we look through.
    float x0=mix(cameraPosition.x,at.x,(cameraPosition.z-at.z-1.5)/(cameraPosition.z-at.z));
    float i=windowAt(x0);
    vec2 q=vec2(at.x-i*apart,(st.y-.5)*7.);
    float e=max(.004,max(fwidth(at.x)*.6,fwidth(q.y)*.8));
    int k=filmAt(i);
    vec3 c=filmWorld(k,q,i,clamp((at-cameraPosition).xy/(cameraPosition.z-at.z),-.8,.8),e);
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
      vec3 w=develop(filmWorld(k,q,i,vec2(0.),max(.004,fw)),k)*anchor.w*(1.-.08*dot(q,q)*.5);
      // Steps light it up.
      float step_=exp(-.16*pow(at.x-runner.x,2.));
      w*=.5+.8*step_*(1.+.7*punch.x);
      w*=1.-.6*exp(-.5*pow(at.x-runner.x,2.)-1.4*pow(at.z-runner.z,2.))*step(-3.,runner.y-anchor.y)*smoothstep(3.,0.,runner.y-anchor.y);
      c=mix(c,w,smoothstep(fw,-fw,pane));
    }
    c*=smoothstep(52.,24.,abs(at.x-anchor.x));`
        : ''
    }
    // In the house a black mask surrounds the picture.
    c*=1.-smoothstep(.5,1.,anchor.z)*smoothstep(.0,.07,pane);
    gl_FragColor=vec4(c,1.);`,
});

const common = /* glsl */ `
${stageGLSL}
uniform vec4 stand,state; // place and size; film, inside of it, lids, gaze
uniform vec2 roll;    // over to the side, and around
uniform vec4 worn;    // hat, scarf, the wind in it, what is left of the film's own color
uniform vec3 glow;    // the light of the pictures that he runs past
varying vec2 grain;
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
  vec3 key=mix(vec3(1.5,1.28,1.02),mix(vec3(1.35,1.25,1.1),glow*1.4,.3),in_);
  vec3 c=base*(key*wrap*wrap*1.15*(.72+.28*sat(n.y+.75))+vec3(.1,.11,.17)*(.6+.4*n.y));
  // Light from the pictures under and behind it.
  c+=base*glow*(.75*sat(-n.y)+.75*sat(-n.z))*(1.-in_);
  float edge=pow(1.-sat(dot(n,v)),3.);
  // Blue in front, red behind: so fast is it.
  vec3 speed=mix(n.x>0.?vec3(.45,.75,1.7):vec3(1.7,.4,.24),glow*1.3,.4);
  c+=edge*mix(speed*(.35+.65*abs(n.x))*1.25,vec3(.6,.55,.5),in_)*shine;
  // He is no part of the scenery: a little of his own color stays.
  if(in_>.5)c=mix(develop(k==0?c*1.45:c,k),c*mix(vec3(1.),glow,.5)*1.1,k==0?0.:.5)*reel.w*lampAt(stand.x);
  else{
    c*=smoothstep(40.,24.,abs(stand.x-anchor.x));
    // Some keep the color of the film that they come from.
    if(worn.w>0.)c=mix(c,develop(c,k)*(k==0?.85:1.15),worn.w);
  }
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
  vec3 out_=normal;
  if(paint.w>8.5){
    if(paint.x<.5)q.yz*=mix(.55,1.,worn.y);
    else{
      // In the wind when he runs, down his back when he sits.
      float l=position.y*worn.y;
      vec3 along_=normalize(mix(vec3(-1.,.42,0.),vec3(-.5,.8,0.),worn.z));
      vec3 over_=vec3(along_.y,-along_.x,0.);
      float w=1.3*l+2.6*clock+position.z*7.,blow=worn.z*(.12+.13*l);
      vec3 wide_=normalize(over_*cos(.55*sin(w*.7))+vec3(0.,0.,1.)*(.75*sin(w)+.5));
      q=vec3(0.,.95,position.z)+along_*l+wide_*position.x*.62*worn.y
        +over_*blow*sin(9.*clock-1.9*l+position.z*5.)+vec3(0.,0.,1.)*blow*1.3*sin(6.7*clock-1.5*l+position.z*9.);
      out_=cross(along_,wide_);
    }
  }else if(paint.w>7.5){
    // Pushed back a little.
    q-=vec3(.14,.72,0.);
    q.xy=turn(.2)*q.xy;out_.xy=turn(.2)*out_.xy;
    q=vec3(.1,.74,0.)+q*worn.x;
  }
  grain=joint.x<6.5?vec2(joint.y*(joint.x<.5?6.:5.),joint.w*(joint.x<.5?6.3:3.)):vec2(-position.x,atan(position.z,position.y));
  hang(joint,q,out_,p,n);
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
  vec3 base=mix(russet*.92,cream*.9,tint.x);
  base=mix(base,soot,tint.y);
  // The down between the hairs has a grain of its own.
  if(matter==0){
    float down=noise(vec2(grain.x*2.6,grain.y*26.))*.55+.45*noise(vec2(grain.x*6.1,grain.y*47.));
    base*=.74+.62*down;
  }
  float shine=.3;
  vec3 more=vec3(0.);
  if(matter==1){base=mix(vec3(.75,.33,.27),vec3(.42,.16,.12),tint.z);more=vec3(.16,.03,.015)*sat(-n.z+.6);}
  else if(matter==2){base=vec3(.42,.13,.12);more=vec3(.5)*pow(sat(dot(n,normalize(v+vec3(.3,.8,.6)))),24.);}
  else if(matter==4)base=vec3(.9,.86,.8);
  else if(matter==8){
    base=mix(vec3(.88,.72,.47),vec3(.42,.035,.03),step(.5,tint.x));
    base*=.88+.2*noise(at.xy*31.);
    more=base*.2*(state.y>.5?.6:1.);
  }else if(matter==9){
    float knit=.5+.5*sin(tint.y*21.)*sin(tint.z*31.);
    base=mix(vec3(.78,.035,.035),vec3(.9,.85,.76),step(.5,fract(tint.y)))*(.72+.4*knit);
  }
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
  grain=vec2(0.);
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
  vec3 own=russet*mix(.92,1.1,tint.z);
  own=mix(own*.84,own,smoothstep(0.,.5,hair));
  own=mix(own,vec3(.62,.4,.22),smoothstep(.35,1.,hair)*.3);
  own=mix(own,russet*.55,smoothstep(.88,.95,tint.z)*.45);
  vec3 base=mix(own,cream*mix(.78,1.04,hair),tint.x);
  base=mix(base,soot,tint.y);
  gl_FragColor=vec4(max(finish(base,n,v,.18+.3*hair),vec3(0.)),1.);
}
`;

// A house for all this: velvet, a stage, and the light of the picture on them.
export const houseGLSL = {
  code: 'uniform vec4 anchor;',
  vertex: `p=vec3(anchor.x+(st.x-.5)*70.,(st.y-.5)*44.+3.,.9);`,
  fragmentCode: hallGLSL,
  fragment: /* glsl */ `
    float shut=anchor.z;
    vec2 q=vec2(at.x-anchor.x,at.y);
    vec3 lamp=mix(vec3(.75,.6,.45),screenGlow,.6)*reel.w*(.9+.2*lightLevel.y);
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
