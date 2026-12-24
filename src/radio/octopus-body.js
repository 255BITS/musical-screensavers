import * as T from 'three';
import { uniform } from '../world.js';
import { sheet, scatter } from './stage.js';
import { globe } from './ocean.js';
import { tall } from './octopus-pots.js';
import { actors, cargo, lightGLSL, print } from './octopus-hold.js';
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
uniform float flood,bloomK[8],puff;
uniform vec3 coatDye[3];
uniform float hidden; // how far it has taken the color of its pot
uniform vec3 charge; // the color it is about to burst into
`;
const flesh = /* glsl */ `
${globe}
// From the model to the pot: a flat picture on the clay at first, then a body
// that swims, tucks itself in and squeezes through whatever is there.
vec3 settle(vec3 q,float layer){
  vec3 way;
  float high=max(0.,q.y-.9);
  vec3 f=onClay(potKind,vec3(q.x*${print.size},${print.y}+${print.size}*(q.y-.42*high),layer),way);
  vec3 g=q;
  g.y-=high*.72*mood.y;
  g.xz*=1.-.12*mood.y;
  g=bodyAt.xyz+bodyTurn*g*bodyAt.w;
  if(mood.z>0.){
    float l=length(g.xz),rise=max(0.,g.y-${(tall - 0.05).toFixed(2)});
    float room=clayR(potKind,min(g.y,${tall.toFixed(1)}))-.075+4.*rise*rise;
    float k=l/max(room,.02);
    g.xz*=mix(1.,pow(1.+pow(k,5.),-.2),mood.z);
  }
  return mix(f,g,mood.x);
}
float hump(float a,float b){return sqrt(max(0.,1.-sq((a)/(b))));}
vec3 torso(vec2 uv){
  float a=tau*uv.x-pi,b=pi*(uv.y-.5),y=mix(-.32,2.66,.5+.5*sin(b));
  float swell=1.+.05*cos(1.63*swift)+.05*mass.x+.22*puff;
  float m=.94*swell*hump(y-1.5,1.16)*(1.-.13*(y-1.5)),h=.92*hump(y-.42,.76);
  float k=max(.2-abs(m-h),0.)/.2,l=max(m,h)+k*k*.05;
  l*=min(1.,cos(b)*5.);
  float back=smoothstep(.55,1.35,y);
  vec3 q=vec3(sin(a)*l,y,cos(a)*l*.88);
  // The mantle is a soft bag that hangs back and sways.
  q.z+=mix(.06,-.24-.2*(y-1.35),back);
  q.x+=back*(y-.9)*.13*sin(.61*swift);
  float s=q.x<0.?-1.:1.;
  vec3 c=q-vec3(.52*s,.88,.42),out1=vec3(.45*s,.25,.86);
  q+=out1*.3*exp(-dot(c,c)*7.5);
  // A brow over each eye.
  c-=vec3(.1*s,.24,.12);
  q+=vec3(.1*s,.17,.12)*exp(-dot(c,c)*26.)*(1.+.5*look.w);
  return q;
}
`;
// Of the painter's brush, and of the living skin.
const hide = /* glsl */ `
vec3 glaze(int kind,float edge,vec2 q){
  float brush=noise(q*vec2(7.,31.))*.6+.4*noise(q*vec2(19.,3.));
  if(kind==0)return mix(vec3(.05,.018,.01),vec3(.15,.055,.026),brush*(1.-.6*edge));
  if(kind==1)return mix(mix(vec3(.05,.15,.55),vec3(.02,.065,.36),brush),vec3(.008,.03,.22),smoothstep(.62,.86,edge));
  return mix(mix(vec3(.62,.19,.06),vec3(.8,.29,.1),brush),vec3(.012),smoothstep(.8,.92,edge));
}
vec3 clayTone(int kind){return kind==0?vec3(.82,.6,.37):kind==1?vec3(.78,.83,.86):vec3(.012);}
vec3 bright(int kind){return kind==0?vec3(.9,.72,.48):kind==1?vec3(.85,.9,.93):vec3(.86,.72,.55);}
vec3 dark(int kind){return kind==1?vec3(.008,.03,.22):vec3(.015,.01,.01);}
vec3 living(vec2 q,float under,inout vec3 n){
  vec4 f=fieldAt(neuralB,field2,8,q*1.3+.04*swift);
  float cloud=fbm(q*1.9+salt+.25*f.xy);
  vec3 c=mix(coatDye[0],coatDye[1],smoothstep(.34,.6,cloud+.08*f.z));
  // Blushes run down from the head with the music.
  float blush=bell(2.2*(fract(.22*q.x-.4*travel)-.5)*2.);
  c=mix(c,coatDye[1]*1.12,.4*blush*(.4+mass.y));
  vec2 lean=vec2(0.);
  for(int i=0;i<2;i++){
    float s=i==0?17.:39.;
    vec2 g=q*s+3.*noise(q*3.)+float(i)*5.;
    g.x+=.5*mod(floor(g.y),2.);
    vec2 id=floor(g),d=fract(g)-.5;
    float k=hash21(id+salt);
    d+=.3*(vec2(k,fract(k*37.))-.5);
    float open=(.13+.17*k)*(1.+.5*sin(1.4*swift+9.*cloud+k*4.)+.6*blush);
    float l=length(d),spot=1.-smoothstep(open,open+.1,l);
    c=mix(c,i==0?coatDye[0]*.42:coatDye[0]*.7,spot*(i==0?.62:.4)*(1.-under));
    lean+=d*(i==0?-.9:-.5)*smoothstep(.5,.2,l)*step(.35,k);
    c+=coatDye[2]*.16*smoothstep(.93,1.,k)*spot;
  }
  c=mix(c,mix(vec3(.9,.66,.52),coatDye[1],.4)*(.78+.35*noise(q*vec2(31.,37.))),under*.9);
  n=normalize(n+(1.-.8*under)*(lean.x*normalize(cross(n,vec3(.1,1.,.2)))+lean.y*vec3(0.,1.,0.))*.42);
  if(coat==1){
    // Blue rings light up on a beat.
    vec2 g=q*3.3;g.x+=.5*mod(floor(g.y),2.);
    float k=hash21(floor(g)+7.),l=length(fract(g)-.5+.24*(vec2(k,fract(k*13.))-.5));
    float ring=bell((l-.2-.03*punch.x)*22.)*step(.3,k);
    c=mix(c,coatDye[0]*.2,smoothstep(.34,.22,l)*step(.3,k)*.7*(1.-under));
    c+=vec3(.02,.5,1.1)*ring*(.35+1.1*punch.x)*(1.-under);
  }else if(coat==2){
    float bar=smoothstep(-.15,.15,sin(5.2*q.x+1.1*sin(2.*q.y)));
    c=mix(c,mix(vec3(.9,.74,.55),c,.35),bar*.6);
  }
  return c;
}
vec3 wet(vec3 c,vec3 n,vec3 p){
  vec3 v=normalize(cameraPosition-p),o=lit(c,n,p,.32,46.,.42);
  float rim=pow(1.-sat(dot(n,v)),3.);
  // Light goes through the thin edges.
  return o+rim*(c*vec3(.6,.35,.3)+vec3(.03,.12,.15))*(.5+.5*n.y+.3)*(1.-.5*dusk);
}
// Two eyes that work as a picture and as eyes.
vec3 eyeball(vec3 q,int kind,vec3 n,vec3 p,float f){
  vec2 d=q.xy-look.xy*(1.-.6*dot(q.xy,q.xy));
  float l=length(q.xy);
  float w=fwidth(l)+.01,lid=look.z;
  // Painted: rings of glaze and bare clay, a round pupil.
  vec3 a=mix(dark(kind),bright(kind),smoothstep(.95,.95-w,l));
  a=mix(a,dark(kind),smoothstep(.72+w,.72,l)*smoothstep(.6-w,.6,l));
  float pin=length(q.xy-1.25*look.xy);
  a=mix(a,dark(kind),smoothstep(.36+w,.36,pin));
  // Living: gold, with a slit that stays level.
  float t=atan(d.y,d.x),m=length(d);
  float rays=.5+.5*sin(41.*t+3.*sin(13.*t)+9.*m);
  vec3 iris=mix(vec3(.24,.06,.008),vec3(1.25,.66,.13),sat(.35+.55*rays*smoothstep(.2,.8,m)+.5*q.y));
  iris=mix(iris,coatDye[2]*.8,.25*bell((m-.45)*7.));
  iris*=1.-.85*smoothstep(.74,.92,m);
  vec2 s=vec2(d.x/.62,(d.y+.1*d.x*d.x-.03)/mix(.17,.42,look.w));
  float slit=pow(pow(abs(s.x),3.2)+pow(abs(s.y),2.4),.36);
  iris=mix(vec3(.003,.002,.006),iris,smoothstep(.92,1.04,slit));
  iris=lit(iris,n,p,.0,30.,.7);
  iris+=vec3(1.1,1.2,1.25)*(1.4*smoothstep(.13,.08,length(q.xy-vec2(-.3,.38)))+.35*smoothstep(.07,.03,length(q.xy-vec2(.28,-.25))));
  iris+=.25*deep(vec3(0.,.8,.3))*smoothstep(.1,.9,q.y);
  vec3 c=mix(lit(a,n,p,.1,20.,.12),iris,f);
  // Lids of the same stuff as the rest.
  float edge=mix(-.12,mix(1.3,.72+.3*look.w,f),lid)-.55*q.x*q.x*mix(.4,1.,f),low=-mix(.12,1.2,lid)+.5*q.x*q.x*.6;
  float shut=max(smoothstep(edge-.03,edge+.03,q.y),smoothstep(low+.03,low-.03,q.y));
  vec3 skinned=mix(coatDye[1],coatDye[0],.4+.4*noise(q.xy*9.))*(.8+.3*q.y);
  vec3 cover=mix(lit(glaze(kind,0.,q.xy),n,p,.1,20.,.12),wet(skinned,n,p),f);
  cover*=1.-.6*bell((q.y-min(edge,1.))*14.);
  cover=mix(cover,lit(clayTone(kind),n,p,.1,20.,.12),hidden*.85);
  c=mix(c,cover,shut);
  // The eye sits in the head, not on it.
  c*=mix(1.,.35+.65*smoothstep(1.02,.8,l),f);
  return c;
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
  const code = `${crowd}${spine}${looks}${flesh} varying vec3 out_;varying vec4 kin;`;
  const fragmentCode = `${lightGLSL}${looks} uniform int coat; varying vec3 out_;varying vec4 kin;${hide}`;
  const skin = {
    code,
    fragmentCode,
    fragment: /* glsl */ `
    // kin: off the clay, colored in, kind of pot, how far round the edge.
    int kind=int(kin.z+.5);
    if(still_wet(at.xy))discard;
    vec3 n=normalize(out_);
    float f=kin.y;
    vec3 a=vec3(0.),b=vec3(0.);
    if(f<1.)a=lit(mix(glaze(kind,kin.w,paint.xy),clayTone(kind),smoothstep(.93,.95,kin.w)),n,at,kind==0?.06:.4,40.,.12);
    if(f>0.){vec3 m=n;vec3 c=living(paint.xy,paint.z,m);b=wet(c,m,at);}
    // Before a great moment it is all but gone: only the eyes stay.
    if(hidden>0.){
      // Holding its breath: a pale shade of what is coming, lit round the edge.
      vec3 bare=lit(mix(clayTone(kind),charge,.4),n,at,kind==0?.06:.4,40.,.12);
      bare+=charge*1.1*pow(1.-sat(dot(n,normalize(cameraPosition-at))),2.);
      a=mix(a,bare,hidden*.93);b=mix(b,bare,hidden*.9);
    }
    // The colors arrive with a bright seam.
    vec3 c=mix(a,b,f)+coatDye[1]*.5*f*(1.-f);
    gl_FragColor=vec4(veil(c*alpha,at),1.);
  `,
  };
  // The body and the head are one skin.
  casters.push(
    sheet(
      w,
      1,
      84,
      72,
      /* glsl */ `
      stand(1);
      float e=.006;
      vec2 uv=vec2(st.x,clamp(st.y,.004,.996));
      vec3 q=torso(uv);
      vec3 a=settle(q,.022),b=settle(torso(uv+vec2(e,0.)),.022),c=settle(torso(uv+vec2(0.,e)),.022);
      p=seat(settle(torso(st),.022));
      vec3 n=normalize(cross(b-a,c-a)+vec3(0.,0.,1e-9)),way;
      onClay(potKind,vec3(q.x*${print.size},${print.y}+${print.size}*q.y,0.),way);
      out_=facing(normalize(mix(way,n,smoothstep(.0,.5,mood.x))));
      float f=smoothstep(0.,.5,flood*2.2-.35*abs(q.y-.7));
      paint=vec3(q.y*1.1+9.,(st.x-.5)*5.2,.35*smoothstep(.0,-.3,q.y));
      kin=vec4(mood.x,f,float(potKind),abs(sin(tau*st.x-pi)));
      alpha=1.-.3*bell((q.y-.75)*4.)*smoothstep(.3,-.3,q.z);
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
      float pad=1.+off*(.04*sin(58.*x+B.y)+.06*nerve.g*falloff(x));
      vec3 n=side*sin(a)+up*cos(a);
      p=base+r*pad*(side*sin(a)+up*cos(a)*off*.94);
      out_=facing(normalize(mix(up,n,smoothstep(0.,.35,off))));
      float f=smoothstep(0.,.5,flood*2.2-.9*x-.1*float(idx%3));
      float under=smoothstep(.45,.95,cos(a))*(1.-.4*bloomK[idx]);
      paint=vec3(x*3.8+float(idx)*2.3,a*.42*(1.-.55*x),under);
      kin=vec4(off,f,float(potKind),abs(sin(a)));
      st.x=bloomK[idx]*smoothstep(1.1,.6,x-.3*bloomK[idx]);
      p=seat(p);
    `,
      {
        ...skin,
        finish: /* glsl */ `
      if(st.x>0.){
        vec3 n=normalize(out_);
        vec3 c=mix(vec3(.05,.19,.035),vec3(.2,.4,.08),noise(vec2(paint.x*1.5,paint.y*22.))*.6+.4*paint.z);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,veil(wet(c,n,at)*.9,at),st.x);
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
      int next=idx==0?1:idx==7?6:idx+(idx%2==1?2:-2);
      float s=st.y,x=st.x*(.2-.085*sin(pi*s));
      frame(idx,x);
      vec3 l=base,n=up;
      float o=off;
      frame(next,x);
      p=mix(l,base,s);
      n=normalize(n+up);
      o=min(o,off);
      p+=n*(.004-.05*o*sin(pi*s));
      out_=facing(n);
      paint=vec3(x*3.8+float(idx)*2.3,s*1.4,.3);
      kin=vec4(o,smoothstep(0.,.5,flood*2.2-.5*x),float(potKind),0.);
      alpha=.9;
      p=seat(p);
    `,
      skin,
    ),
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
    float big=mix(.3,.27,mood.x)*(1.+.1*look.w);
    vec3 c=vec3(.68*s,.95,.68),e=q*big*vec3(1.,1.,.8);
    e.xz=turn(-.34*s*mood.x)*e.xz;
    if(mood.x<.3)c.x=mix(.56*s,c.x,mood.x/.3);
    p=seat(settle(c+e,.036));
    vec3 way;
    onClay(potKind,vec3(c.x*${print.size},${print.y}+.35,0.),way);
    vec3 n=q;n.xz=turn(-.34*s)*n.xz;
    out_=facing(normalize(mix(way,bodyTurn*n,smoothstep(0.,.4,mood.x))));
    // Both look at you, whichever way the head is turned.
    paint=q;
    kin=vec4(mood.x,smoothstep(.1,.6,flood),float(potKind),0.);
  `,
    {
      code,
      fragmentCode,
      fragment: /* glsl */ `
      if(paint.z<-.2||still_wet(at.xy))discard;
      gl_FragColor=vec4(veil(eyeball(paint,int(kin.z+.5),normalize(out_),at,kin.y),at),1.);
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
    float width=.4*r*(.96+.12*C.x)*(1.+.25*grip)*mix(1.25,1.,off)+.0015;
    vec3 n=side*sin(a)*1.+up*cos(a),l=normalize(cross(axis,n));
    float lip=bell(4.5*(st.y-.72))-.75*smoothstep(.55,.0,st.y);
    vec3 cup=base+r*(side*sin(a)+up*cos(a)*off)*mix(1.12,1.,off)+up*(1.-off)*.006
      +n*off*r*.3*lip+(axis*sin(t)+l*cos(t))*st.y*width;
    vec3 look_=normalize(n*.9+off*(axis*sin(t)+l*cos(t))*(st.y>.72?.8:-.8));
    float f=smoothstep(0.,.5,flood*2.2-.9*x);
    paint=vec3(st.y,k,f);
    kin=vec4(off,0.,float(potKind),float(arm));
    float b=bloomK[arm];
    if(b>0.){
      float in1=st.y*sin(t),in2=st.y*cos(t);
      vec3 goal=base,m=n;
      float kind_=0.;
      if(number>=${cups - 9}){
        int j=(number-${cups - 9})*2+two;
        int ring=j<8?0:j<14?1:2;
        float many=ring==0?8.:ring==1?6.:4.,first=ring==0?0.:ring==1?8.:14.;
        float turnIt=tau*(float(j)-first)/many+.4*float(ring)+float(arm);
        frame(arm,.99);
        vec3 face=up,ex=normalize(cross(vec3(0.,1.,.01),face)),ey=cross(face,ex);
        vec3 way=ex*cos(turnIt)+ey*sin(turnIt),across=cross(face,way);
        float len=(ring==0?.36:ring==1?.27:.16)*(.85+.3*fract(float(arm)*.618)),o=.5+.5*in1;
        float cupped=(ring==0?.12:ring==1?.5:1.)+.25*sin(1.1*swift+float(arm));
        cupped+=1.1*(1.-smoothstep(.5,1.,b));
        goal=base+(way*cos(cupped*(.4+.9*o))+face*sin(cupped*(.4+.9*o)))*o*len+across*in2*len*.36*(1.1-.35*in1)+face*(.012*float(ring)-.06*in2*in2*len);
        m=normalize(face+way*(-.4*o)+across*in2*.4);
        kind_=1.+.3*float(ring)-.29*o;
      }else if(number>3&&(number*2+two+arm)%5==0){
        float o=.5+.5*in1,len=.34+.2*fract(float(number)*.37);
        vec3 way=normalize(side*hand+axis*.7+vec3(0.,.2,0.)),across=normalize(cross(way,up));
        goal=base+way*o*len+across*in2*len*.24*(1.25-.75*o)-vec3(0.,.3,0.)*o*o*len;
        m=normalize(up+.5*across*in2);
        kind_=2.5+.4*o;
      }
      float e=smoothstep(0.,1.,b*1.5-.5*k);
      cup=mix(cup,goal,e);
      look_=normalize(mix(look_,m,e));
      kin.y=e*step(.1,kind_);
      if(kind_>.1)paint=mix(paint,vec3(kind_,abs(in2),f),e);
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
        // Petals and leaves are thin, light comes through.
        if(dot(n,v)<0.)n=-n;
        vec3 c;
        if(paint.x<2.2){
          float o=fract(paint.x)<.0?0.:sat((1.+.3*floor((paint.x-.7)/.3+.01)-paint.x)/.29);
          vec3 hue=petals[arm%4];
          c=mix(hue*.55,mix(hue,vec3(1.,.95,.9),.35),smoothstep(0.,.9,o));
          c*=.9+.12*sin(paint.y*17.);
          c=mix(vec3(.95,.62,.1),c,smoothstep(.02,.25,o));
        }else{
          c=mix(vec3(.05,.2,.04),vec3(.22,.42,.1),sat((paint.x-2.5)/.4))*(1.-.4*bell(paint.y*14.));
        }
        gl_FragColor=vec4(veil(lit(c,n,at,.08,20.,.75)+c*.12,at),1.);
      }else{
        float f=paint.z,edge=smoothstep(.45,.6,paint.x);
        vec3 a=mix(clayTone(kind),glaze(kind,0.,at.xy),edge);
        vec3 b=mix(vec3(.12,.03,.045),mix(vec3(1.,.8,.68),coatDye[1],.25),smoothstep(.2,.75,paint.x));
        b+=coatDye[2]*.5*bell((paint.x-.72)*8.)*bell(8.*(fract(paint.y-.52*swift)-.5));
        vec3 c=mix(lit(a,n,at,.06,20.,.12),wet(b,n,at),f);
        if(hidden>0.){
          vec3 bare=lit(mix(clayTone(kind),charge,.4),n,at,.06,20.,.12);
          bare+=charge*1.1*pow(1.-sat(abs(dot(n,normalize(cameraPosition-at)))),2.);
          c=mix(c,bare,hidden*.92);
        }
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
    if(kin.y>.5)gl_FragColor=vec4(veil(lit(kind==0?bright(kind):kind==1?vec3(.36,.5,.74):vec3(.62,.56,.5),n,at,.0,20.,.12),at),.42*dry*cover);
    else gl_FragColor=vec4(veil(lit(c,n,at,kind==0?.05:.35,40.,.12),at),dry*cover);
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
  `,
    {
      ...options,
      order: 2,
      fragment: `int kind=int(kin.z+.5);float cover=1.;vec3 c=glaze(kind,abs(paint.z),paint.xy);${finish}`,
    },
  );
  sheet(
    w,
    many,
    12,
    40,
    /* glsl */ `
    ${place}
    vec3 q=torso(vec2(.5,st.y));
    float half_=max(length(torso(vec2(.75,st.y)).x),.0);
    float high=max(0.,q.y-.9);
    vec2 s=vec2((st.x-.5)*2.*half_,q.y-.42*high)*${print.size}+vec2(0.,${print.y});
    on_=s;s.y-=ran*drip(s.x,fj);low=s.y;
    p=seat(onClay(potKind,vec3(s,j==0?.005:.014),way));
    out_=facing(way);
    paint=vec3(s,abs(st.x-.5)*2.);
  `,
    {
      ...options,
      order: 3,
      fragment: `int kind=int(kin.z+.5);float cover=1.;vec3 c=glaze(kind,paint.z,paint.xy);${finish}`,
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
    vec2 q=vec2(.56*s,.95)*${print.size}+vec2(0.,${print.y})+d*.3*${print.size};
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
      // Each blinks in its turn, and they all look at the one that lives.
      float w=fwidth(paint.x)+.01,l=length(paint.xy),turn_=fract(.21*swift+.37*paint.z);
      float lid=1.-bell((turn_-.5)*26.);
      vec2 aim=.24*vec2(sin(.7*swift+paint.z),.3*cos(.9*swift+2.*paint.z));
      vec3 c=mix(dark(kind),bright(kind),smoothstep(.95,.95-w,l));
      c=mix(c,dark(kind),smoothstep(.72+w,.72,l)*smoothstep(.6-w,.6,l));
      c=mix(c,dark(kind),smoothstep(.36+w,.36,length(paint.xy-aim)));
      c=mix(c,glaze(kind,0.,paint.xy),smoothstep(lid-.05,lid+.02,abs(paint.y)));
      float cover=smoothstep(1.,1.-w,l);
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
      paint=mix(vec3(.004,.003,.012),vec3(.05,.035,.12),sat(.45+.8*(burst.y-burst.x*.4)+.4*(h3-.5)));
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
