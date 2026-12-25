import * as T from 'three';
import { backdrop, scatter, stageGLSL, additive } from './stage.js';
import { uniform, shader, noCull } from '../world.js';
import { HIGH } from './umbra-shards.js';
import { cardGLSL } from './umbra-words.js';

// A lamp stands FAR from the middle of the sculpture and the walls WALL behind
// it, so a shadow is about one and a half times what throws it.
export const FAR = 8,
  WALL = 4.6,
  GROUND = 1.74;
const f = (x) => x.toFixed(3);

export const optics = /* glsl */ `
const float FAR=${f(FAR)},WALL=${f(WALL)},GROUND=${f(GROUND)},HIGH=${f(HIGH)},GROW=${f((FAR + WALL) / FAR)};
uniform sampler2D shadowA,shadowB;
uniform vec2 power;
uniform vec3 glow[2];
// How far to each side the pictures reach, and how far the lamps are open.
uniform float wide,broad;
// How much of the heap is on the move: its shadow has no sharp edge then.
uniform float loosened;
vec3 lampAt(int i){return i==0?vec3(0.,0.,FAR):vec3(FAR,0.,0.);}
// A point as a lamp sees it: across, up (at the middle of the sculpture), and
// how far along the beam.
vec3 beamAt(int i,vec3 p){
  vec3 q=i==0?p:vec3(-p.z,p.y,p.x);
  float z=FAR-q.z;
  return vec3(q.xy*FAR/max(z,.01),z);
}
vec4 veil(int i,vec2 q,float lod){
  vec2 st=vec2(q.x/wide,q.y/HIGH)*.5+.5;
  if(any(greaterThan(abs(st-.5),vec2(.499))))return vec4(1.);
  return i==0?textureLod(shadowA,st,lod):textureLod(shadowB,st,lod);
}
// Distance to the edge of the round-headed niche in each wall.
float niche(vec2 q){
  q.y-=.3;
  float side=abs(q.x)-1.34;
  return q.y>0.?length(q)-1.34:side;
}
// The lamp fills its niche and a little of the wall around it.
float pool(vec2 q){
  float d=niche(q);
  float shut=smoothstep(.19,-.03,d)+.13*exp(-max(d,0.)*1.5);
  float open=smoothstep(3.5,1.2,abs(q.x))*smoothstep(2.6,1.2,abs(q.y));
  return mix(shut,open,broad)*max(.5,1.3-.34*dot(q,q)*(1.-.75*broad));
}
`;

// What a point of the room receives: two pools of light, the shadows in them,
// and the light the walls give back.
export const lighting = /* glsl */ `
vec3 lit(vec3 p,vec3 n,float lod){
  vec3 sum=vec3(0.);
  lod+=2.*loosened;
  for(int i=0;i<2;i++){
    vec3 b=beamAt(i,p);
    if(b.z<.1)continue;
    vec3 l=lampAt(i)-p;
    float d2=dot(l,l);
    float face=max(0.,dot(n,l)*inversesqrt(d2));
    float ring=pool(b.xy);
    if(ring*face<=.0005)continue;
    vec3 shade=veil(i,b.xy,lod).rgb;
    // The lamp has a size: a narrow soft edge, and a wide faint one.
    vec3 near=vec3(0.);
    float e=.0065+.011*loosened;
    near+=veil(i,b.xy+vec2(e,.4*e),lod).rgb+veil(i,b.xy+vec2(-.4*e,e),lod).rgb;
    near+=veil(i,b.xy+vec2(-e,-.4*e),lod).rgb+veil(i,b.xy+vec2(.4*e,-e),lod).rgb;
    shade=mix(.2*(shade+near),veil(i,b.xy,lod+4.2).rgb,.1);
    sum+=glow[i]*shade*(power[i]*ring*face*92./d2);
  }
  return sum;
}
// Each bright wall lights the rest of the room.
vec3 bounced(vec3 p,vec3 n){
  vec3 sum=vec3(0.);
  for(int i=0;i<2;i++){
    vec3 c=-lampAt(i)*(WALL/FAR)+vec3(0.,.4,0.),l=c-p;
    float d2=dot(l,l)+5.;
    float face=max(0.,.12+.88*dot(n,l)*inversesqrt(d2));
    sum+=glow[i]*(power[i]*face*1.7/d2);
  }
  return sum;
}
`;

export function room(w) {
  backdrop(
    w,
    optics +
      lighting +
      cardGLSL +
      /* glsl */ `
    uniform vec3 paper,cloth;
    const float FOOT=-1.2,WIDE=.6;
    // Distance to the walls and floor of the room, and which one it is.
    float strike_(vec3 o,vec3 r,out vec3 n){
      float t=60.;
      n=vec3(0.,-1.,0.);
      vec3 to=(vec3(-WALL,-GROUND,-WALL)-o)/r;
      if(r.x<0.&&to.x<t){t=to.x;n=vec3(1.,0.,0.);}
      if(r.z<0.&&to.z<t){t=to.z;n=vec3(0.,0.,1.);}
      if(r.y<0.&&to.y<t){t=to.y;n=vec3(0.,1.,0.);}
      return t;
    }
    // Slope of a molding with rounds and hollows across a width of 1.
    float molding(float x){
      if(x<0.||x>1.)return 0.;
      return 1.1*cos(x*3.14)*step(x,.42)-1.5*sin((x-.42)*9.4)*step(.42,x)*step(x,.76)-.9*smoothstep(.76,.9,x)*smoothstep(1.,.9,x);
    }
    vec3 wall(vec3 p,vec3 n,float lod){
      // Along the wall from the middle of its niche, and up.
      vec2 q=n.x>.5?vec2(-p.z,p.y):vec2(p.x,p.y);
      vec3 along=n.x>.5?vec3(0.,0.,-1.):vec3(1.,0.,0.);
      float corner=q.x*(n.x>.5?1.:-1.)+0.,near=WALL-corner;
      float px=lod*.004+.003;
      vec4 a=fieldAt(neuralA,field1,16,q*.42+salt+31.*n.x);
      vec4 b=fieldAt(neuralB,field2,8,q*1.9);
      float d=niche(q/GROW)*GROW;
      // Fine plaster in the niche, with the sweep of the trowel in it.
      vec2 k=turn(.4+.3*a.x)*q;
      float sweep=noise(k*vec2(1.3,7.)+.4*b.xy),beside=noise(k*vec2(1.3,7.)+.4*b.xy+vec2(0.,.25));
      float tooth=noise(q*67.)*.6+noise(q*151.)*.4;
      float cloud=fbm(q*.9+a.xy*.3+7.*n.x);
      float tone=.82+.3*(cloud-.5)+.34*(sweep-beside)+.09*(tooth-.5)+.025*a.y;
      vec3 albedo=vec3(1.,.955,.89)*tone;
      vec3 m=n;
      // The painted wall around it: old distemper, stenciled in a faint pattern.
      float outside=smoothstep(-px,px,d);
      vec2 cell=q*2.4;
      cell.x+=.5*mod(floor(cell.y),2.);
      vec2 g=fract(cell)-.5;
      float an=atan(g.y,g.x),leaf=length(g)-.25-.1*cos(4.*an)*cos(4.*an);
      float print=smoothstep(.02+px*2.,-.02-px*2.,abs(leaf)-.018)+.7*smoothstep(.03+px*2.,0.,length(g)-.055);
      vec3 painted=paper*(.8+.35*(cloud-.5)+.12*(tooth-.5)+.16*print);
      albedo=mix(albedo,painted,outside);
      // Gilded molding round the opening, a lighter one inside it.
      float r=d/.2;
      if(r>-.4&&r<1.05){
        vec2 e=vec2(.004,0.);
        vec2 grad=normalize(vec2(niche((q+e.xy)/GROW)-niche((q-e.xy)/GROW),niche((q+e.yx)/GROW)-niche((q-e.yx)/GROW))+1e-5);
        float s=molding(r);
        // An egg and dart runs along the round of it.
        float run=q.y/GROW>.3?atan(q.y/GROW-.3,q.x/GROW)*2.3:q.y;
        float bead=abs(fract(run*7.)-.5);
        s+=.5*smoothstep(.12,.3,bead)*step(.42,r)*step(r,.76);
        m=normalize(n-(along*grad.x+vec3(0.,grad.y,0.))*s*.85);
        float gilt=step(0.,r)*step(r,1.);
        albedo=mix(albedo,vec3(.95,.62,.27)*(.75+.3*tooth+.3*(sweep-.5)),gilt);
        albedo*=1.-.6*smoothstep(.1,0.,abs(r-.42))-.55*smoothstep(.08,0.,abs(r-.77));
        // The niche lies a little deeper than the wall.
        albedo*=1.-.42*smoothstep(-.35,0.,r)*step(r,0.);
      }
      // Skirting board, on which the figures stand.
      float up=p.y+GROUND;
      float board=smoothstep(.172,.168,up);
      if(up<.3){
        float ridge=smoothstep(.13,.16,up)*smoothstep(.172,.16,up);
        albedo=mix(albedo*(.62+.38*smoothstep(.17,.3,up)),vec3(.16,.085,.055)*(.8+.5*noise(vec2(q.x*2.,up*60.)))*(1.+3.*ridge),board);
        m=normalize(m+vec3(0.,.8*ridge,0.));
      }
      vec3 c=albedo*(lit(p,m,lod)*cardShade(step(.5,n.x),q)+bounced(p,m)*(1.+.25*outside));
      // A heavy curtain hides the corner, drawn in at the waist.
      float waist=.95+.42*pow(abs(p.y+.45)*.5,1.3)+.05*sin(2.*p.y+3.*a.z);
      if(near<waist+.25){
        float v=near/waist;
        float fold=v*17.+1.3*sin(1.1*p.y+2.*a.x)+.5*sin(6.*v+p.y*2.);
        float round_=sin(fold),slope=cos(fold);
        vec3 fn=normalize(n+along*slope*.95*(n.x>.5?-1.:1.));
        float hem=smoothstep(waist+.012,waist-.012,near+.02*round_);
        vec3 pile=cloth*(.25+1.1*smoothstep(-1.,.7,round_))*(.86+.28*tooth);
        float sheen=pow(1.-abs(dot(fn,normalize(cameraPosition-p))),2.);
        vec3 drape=pile*(.9*lit(p,fn,lod)+5.*bounced(p,fn)*(.6+2.2*sheen));
        // Two rows of gold braid on its edge.
        float braid=smoothstep(.035,.03,abs(near-waist+.05))*(.6+.4*sin(p.y*90.));
        drape=mix(drape,vec3(.8,.5,.2)*(lit(p,fn,lod)*.7+3.*bounced(p,fn)),braid*.8);
        c*=1.-.6*smoothstep(waist+.25,waist,near);
        c=mix(c,drape,hem);
      }
      return c;
    }
    vec3 marble(vec3 p){
      vec4 vein=fieldAt(neuralB,field2,8,p.xz*1.1+p.y*.7);
      float line=abs(fbm(p.xy*2.3+p.zz*1.7+vein.xy*.5)-.5);
      return vec3(.05,.045,.05)+vec3(.1,.085,.07)*smoothstep(.05,0.,line);
    }
    // The drum under the sculpture. Negative when the ray passes it.
    float drum(vec3 o,vec3 r,out vec3 n){
      float a=dot(r.xz,r.xz),b=dot(o.xz,r.xz),c=dot(o.xz,o.xz)-WIDE*WIDE,h=b*b-a*c;
      n=vec3(0.,1.,0.);
      if(h<0.)return -1.;
      h=sqrt(h);
      float t=(-b-h)/a,y=o.y+t*r.y;
      if(y<FOOT){n=vec3((o+r*t).xz/WIDE,0.).xzy;return y>-GROUND?t:-1.;}
      if(r.y>=0.)return -1.;
      t=(FOOT-o.y)/r.y;
      return length((o+r*t).xz)<WIDE?t:-1.;
    }
    vec3 stand(vec3 p,vec3 n,vec3 r){
      float rim=n.y>.5?smoothstep(WIDE-.044,WIDE-.036,length(p.xz)):smoothstep(FOOT-.045,FOOT-.041,p.y)+smoothstep(-GROUND+.062,-GROUND+.058,p.y);
      vec3 c=mix(marble(p),vec3(.55,.32,.12),min(1.,rim));
      vec3 up=reflect(r,n),m;
      vec3 seen=vec3(0.);
      float s=strike_(p,up,m);
      if(m.y>-.5&&s<50.)seen=wall(p+up*s,m,3.);
      // The heap above keeps the light off the top.
      float under=n.y>.5?.55+.45*smoothstep(.1,.6,length(p.xz)):1.;
      float f=.05+.6*pow(1.-max(0.,-dot(r,n)),4.);
      return under*c*(lit(p,n,1.)*.6+2.*bounced(p,n))+seen*mix(vec3(f),c,min(1.,rim)*.8);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 n,o=cameraPosition;
      float t=strike_(o,ray,n);
      vec3 dn;
      float dt=drum(o,ray,dn);
      if(dt>0.&&dt<t)return stand(o+ray*dt,dn,ray);
      vec3 p=o+ray*t;
      if(n.y<.5)return wall(p,n,.0);
      // Dark parquet, waxed.
      vec2 q=turn(.7854)*p.xz*2.1;
      float row=floor(q.x),odd=mod(row,2.);
      vec2 plank=vec2(fract(q.x),q.y*.28+odd*.5+hash21(vec2(row,3.))*.3);
      float id=hash21(vec2(row,floor(plank.y)));
      vec2 e=min(vec2(plank.x,fract(plank.y)),1.-vec2(plank.x,fract(plank.y)))*vec2(1.,3.6);
      float soft=fwidth(q.x)+.004;
      float seam=smoothstep(.018+soft,.0,min(e.x,e.y))*min(1.,.03/soft);
      float grain=fbm(vec2(q.x*7.+id*40.,q.y*.7));
      vec3 wood=mix(vec3(.05,.022,.012),vec3(.17,.075,.035),grain*.8+.3*(id-.3));
      vec3 up=normalize(vec3(.012*(id-.5)+.006*(grain-.5),1.,.012*(hash21(vec2(id,2.))-.5)));
      vec3 r=reflect(ray,up),m,seen=vec3(0.);
      float s=strike_(p,r,m);
      vec3 dm;
      float ds=drum(p,r,dm);
      if(ds>0.)seen=stand(p+r*ds,dm,r);
      else if(m.y>-.5)seen=wall(p+r*s,m,1.4+.3*s);
      // The drum stands in the way of both lamps.
      vec3 light=lit(p,vec3(0.,1.,0.),1.);
      float shade=1.;
      for(int i=0;i<2;i++){
        vec3 l=lampAt(i)-p;
        float k=clamp(-dot(p.xz,l.xz)/dot(l.xz,l.xz),0.,1.);
        vec3 c=p+l*k;
        shade*=1.-.5*smoothstep(WIDE+.05,WIDE-.03,length(c.xz))*smoothstep(FOOT+.08,FOOT-.04,c.y);
      }
      float close=smoothstep(WIDE-.05,WIDE+.35,length(p.xz));
      float fresnel=.09+.6*pow(1.-max(0.,-ray.y),4.);
      vec3 c=wood*(light*shade*1.6+2.2*bounced(p,vec3(0.,1.,0.)))*(.35+.65*close)+seen*fresnel;
      return c*(1.-.7*seam);
    }
  `,
  );
}

// The air in the beams, with the shadows running through it. It is soft, so a
// third of the resolution is enough.
export function haze(w) {
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  const scene = new T.Scene();
  scene.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        w.uniforms,
        /* glsl */ `
        varying vec3 direction;
        void main(){
          vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
          direction=transpose(mat3(viewMatrix))*v.xyz;
          gl_Position=vec4(position.xy,0.,1.);
        }
      `,
        /* glsl */ `
        ${stageGLSL}
        ${optics}
        varying vec3 direction;
        void main(){
          vec3 o=cameraPosition,r=normalize(direction);
          vec3 ends=(vec3(-WALL,-GROUND,-WALL)-o)/r;
          float stop=30.;
          if(r.x<0.)stop=min(stop,ends.x);
          if(r.y<0.)stop=min(stop,ends.y);
          if(r.z<0.)stop=min(stop,ends.z);
          float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec3 sum=vec3(0.);
          for(int i=0;i<2;i++){
            // A beam is a wedge as wide as its picture. In the frame of its
            // lamp: inside while |x| < k z.
            vec3 a=i==0?o:vec3(-o.z,o.y,o.x),b=i==0?r:vec3(-r.z,r.y,r.x);
            float k=mix(1.62,2.9,broad)/FAR;
            float t0=0.,t1=stop;
            for(int s=0;s<2;s++){
              float g=s==0?1.:-1.;
              float c=g*a.x-k*(FAR-a.z),v=g*b.x+k*b.z;
              float at=-c/(abs(v)<1e-5?1e-5:v);
              if(v>0.)t1=min(t1,at);else t0=max(t0,at);
            }
            if(t1<=t0)continue;
            float dt=(t1-t0)/16.;
            vec3 through=vec3(0.);
            for(int j=0;j<16;j++){
              vec3 p=o+r*(t0+dt*(float(j)+jitter));
              vec3 q=beamAt(i,p);
              if(q.z<.4)continue;
              vec4 dusty=fieldAt(neuralA,field3,8,p.xy*.5+p.z*.33+vec2(.05*clock,.021*clock));
              vec4 past=veil(i,q.xy,2.);
              vec3 shade=mix(vec3(1.),past.rgb,step(past.a*2.*FAR,q.z));
              // Thick near the lamp, where the beam would cover the picture.
              float clear_=smoothstep(2.5,7.5,q.z);
              through+=shade*(.7+.3*dusty.x+.2*dusty.z)*min(1.,pool(q.xy))*clear_/(q.z*q.z+6.);
            }
            sum+=glow[i]*through*(dt*power[i]*(.13+.1*lightLevel.x));
          }
          gl_FragColor=vec4(sum,1.);
        }
      `,
        { depthTest: false, depthWrite: false },
      ),
    ),
  );
  w.uniforms.haze = uniform(target.texture);
  w.scene.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      shader(
        w.uniforms,
        'varying vec2 st;void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
        /* glsl */ `
        uniform sampler2D haze;
        varying vec2 st;
        void main(){
          vec2 e=.75/vec2(textureSize(haze,0));
          vec3 c=texture2D(haze,st+e).rgb+texture2D(haze,st-e).rgb+texture2D(haze,st+vec2(e.x,-e.y)).rgb+texture2D(haze,st+vec2(-e.x,e.y)).rgb;
          gl_FragColor=vec4(.25*c,1.);
        }
      `,
        { ...additive, depthTest: false },
      ),
      6,
    ),
  );
  return {
    scenes: [scene],
    draw(renderer, width, height) {
      target.setSize(Math.ceil(width / 3), Math.ceil(height / 3));
      renderer.setRenderTarget(target);
      renderer.render(scene, w.camera);
    },
    dispose: () => target.dispose(),
  };
}

// Motes that shine only where a lamp reaches them.
export function dust(w) {
  scatter(
    w,
    1500,
    /* glsl */ `
    float h1=fract(id*.61803),h2=fract(id*.7548),h3=fract(id*.5698);
    vec3 way=vec3(.21*A.x+.09,.05+.1*B.y,.2*C.x-.05);
    p=vec3(9.*h1,4.4*h2,9.*h3)+.5*vec3(D.x,A.z,B.x);
    p+=way*clock*.35+.2*vec3(sin(.31*clock+id),sin(.23*clock+2.*id),cos(.27*clock+id));
    p=mod(p,vec3(9.,4.4,9.))-vec3(4.5,1.7,4.5);
    paint=vec3(0.);
    for(int i=0;i<2;i++){
      vec3 q=beamAt(i,p);
      if(q.z<.4)continue;
      vec3 shade=q.z>FAR?veil(i,q.xy,1.).rgb:vec3(1.);
      paint+=glow[i]*shade*(min(1.,pool(q.xy))*power[i]*26./(q.z*q.z+6.));
    }
    float spin=.5+.5*sin(clock*(1.+3.*h2)+id*9.);
    size=.005+.011*h3*h3;
    alpha=(.2+.9*spin*spin*spin)*(1.+1.5*lightBand(idx));
  `,
    { points: true, code: optics, order: 7 },
  );
}
