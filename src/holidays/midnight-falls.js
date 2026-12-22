import * as T from 'three';
import { random } from '../random.js';
import { scatter } from '../radio/stage.js';
import { noiseGLSL } from '../shaders.js';
import { billboards, noCull, shader, uniform } from '../world.js';
import { instances } from './atmosphere.js';
import { nozzles, underGLSL } from './midnight-rock.js';
import { burstsGLSL } from './midnight-shells.js';

const end = 15.6,
  round = 2.66,
  middle = 0.5; // the rim of the quay: a long street with round ends
const length = 4 * end + 2 * Math.PI * round;

// A point of the rim, and the way out from it.
const rimGLSL = /* glsl */ `
void rimAt(float u,out vec3 p,out vec2 away){
  float l=u*${length.toFixed(3)},half_=${(2 * end).toFixed(2)},turn=${(Math.PI * round).toFixed(3)};
  if(l<half_){away=vec2(0.,1.);p=vec3(l-${end.toFixed(2)},0.,0.);}
  else if(l<half_+turn){float a=(l-half_)/${round.toFixed(2)};away=vec2(sin(a),cos(a));p=vec3(${end.toFixed(2)},0.,0.);}
  else if(l<2.*half_+turn){away=vec2(0.,-1.);p=vec3(${end.toFixed(2)}-(l-half_-turn),0.,0.);}
  else{float a=(l-2.*half_-turn)/${round.toFixed(2)};away=vec2(-sin(a),-cos(a));p=vec3(-${end.toFixed(2)},0.,0.);}
  p+=vec3(away.x*${round.toFixed(2)},-.12,away.y*${round.toFixed(2)}+${middle.toFixed(2)});
}
// Water that left s seconds ago stays behind when the town turns.
vec3 lag(vec3 p,float s){
  float a=-.34*hoist.z*s,c=cos(a),d=sin(a);
  return vec3(c*p.x+d*p.z,p.y,c*p.z-d*p.x);
}
`;

// The harbor runs off the island: sheets that tear into strands, strands that
// break into drops, and mist where they land. At the end the way back.
export function falls(w, drains) {
  const rng = random(w.seed ^ 0xfa11);
  const splash = (w.uniforms.splash = uniform(new T.Vector4(-99, 0, 0, 0)));
  const place = [],
    look = [];
  for (let l = 0; l < length;) {
    const wide = 0.7 + 2.1 * rng() ** 2;
    place.push((l + wide / 2) / length, wide, rng(), rng());
    look.push(0, 0, 0, 0);
    l += wide * (0.72 + 0.4 * rng());
  }
  // The drains run longest.
  for (const [x, y, z, side] of drains) {
    place.push(-1, 0.46, rng(), 1.6);
    look.push(x, y, z, side);
  }
  const strip = new T.PlaneGeometry(2, 1, 1, 22).translate(0, 0.5, 0);
  const streams = noCull(
    instances(strip, place.length / 4, { place: [place, 4], look: [look, 4] }),
    shader(
      w.uniforms,
      /* glsl */ `
      ${underGLSL}
      ${rimGLSL}
      attribute vec4 place,look;
      uniform float clock,windShift;
      varying vec4 at;
      varying vec3 pos;
      varying float s;
      void main(){
        vec3 p;vec2 away;
        if(place.x<0.){p=look.xyz;away=vec2(0.,look.w);}else rimAt(place.x,p,away);
        float high=max(.02,(ground*vec4(p,1.)).y),begin=place.x<0.?.2:.05;
        // How long it falls: high = begin * s + 1.7 * s * s
        float all=(sqrt(begin*begin+6.8*high)-begin)/3.4;
        s=all*position.y;
        float force=place.x<0.?1.5:1.25;
        p.xz+=away*force*s+vec2(away.y,-away.x)*position.x*.5*place.y*(1.+.22*s);
        p=(ground*vec4(lag(p,s),1.)).xyz;
        p.y=max(.02,high-begin*s-1.7*s*s);
        p.x+=.16*s*s*(windShift*.3+sin(clock*.7+place.z*20.));
        pos=p;
        at=vec4(position.x,place.y,place.z*60.,place.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      /* glsl */ `
      ${noiseGLSL}
      ${burstsGLSL}
      ${underGLSL}
      uniform float clock;
      varying vec4 at;
      varying vec3 pos;
      varying float s;
      void main(){
        float flow=smoothstep(at.w*.85-.02,at.w*.85+.25,hoist.y*1.9+.02);
        if(flow<.01)discard;
        float x=at.x*at.y*.5+.05*sin(6.*s+at.z)*s,born=s-clock;
        float strand=noise(vec2(x*5.5+at.z,born*2.6)),thread=noise(vec2(x*17.+at.z,born*5.)),drop=noise(vec2(x*30.,born*30.+at.z));
        float tear=smoothstep(.12,1.5,s);
        float body=.5*strand+.32*thread+.18*mix(thread,drop,tear);
        float gate=mix(.16,.66,tear)+.22*(1.-flow);
        float a=smoothstep(gate,gate+mix(.34,.14,tear),body);
        a*=smoothstep(1.,.72,abs(at.x)+.5*(strand-.5));
        a*=1.-.55*smoothstep(1.2,2.8,s);
        vec3 here=(grounded*vec4(pos,1.)).xyz;
        vec3 c=vec3(.10,.14,.29)+vec3(.27,.34,.54)*smoothstep(gate+.12,gate+.5,body);
        c+=vec3(1.,.62,.30)*.42*exp(-2.2*s);
        c+=engineLight(here,normalize(vec3(nozzle[2].x-here.x,-2.,-here.z)))*.22+burstLight(pos,vec3(0.,.4,.9))*.4;
        gl_FragColor=vec4(c,a*(.86-.2*tear)*min(1.,flow*1.5));
      }`,
      { transparent: true, depthWrite: false, side: T.DoubleSide },
    ),
    16,
  );
  w.scene.add(streams);

  // Loose drops round every stream; at the splash they are all thrown up.
  const drops = scatter(
    w,
    5200,
    /* glsl */ `
    float a=fract(id*.61803),b=fract(id*.75488),c=fract(id*.56984);
    vec3 o;vec2 away;
    rimAt(a,o,away);
    alpha=0.;size=.05;p=vec3(0.,0.,999.);
    if(splash.x>0.&&splash.x<3.4){
      float q=splash.x-.22*b,up=(3.+6.4*c*c)*(.6+.55*sin(a*51.)*sin(a*23.+2.));
      float y=.1+up*q-3.1*q*q;
      if(q>0.&&y>0.){
        p=o+vec3(away.x,0.,away.y)*((1.2+3.4*b)*q+.3);p.y=y;
        paint=mix(vec3(.42,.52,.80),vec3(1.,.72,.42),.55*exp(-.35*y)*step(.3,b));
        size=.045+.05*b;alpha=.85*(1.-smoothstep(1.8,3.3,splash.x));
      }
    }else if(hoist.y>.01){
      float high=(ground*vec4(o,1.)).y,all=sqrt(max(.02,high)/1.7),s=fract(clock*(.34+.12*b)+c)*3.1;
      if(s<all&&b<hoist.y*1.5){
        o.xz+=away*(1.2+.8*(c-.4))*s+vec2(away.y,-away.x)*(b-.5)*s;
        p=(ground*vec4(lag(o,s),1.)).xyz;p.y=high-1.7*s*s;
        paint=vec3(.45,.55,.82)+vec3(1.,.45,.15)*hoist.x*.6*exp(-.5*abs(p.y-high*.45));
        size=.030+.03*b;alpha=.55*smoothstep(0.,.4,s);
      }
    }`,
    { points: true, order: 19, code: underGLSL + 'uniform vec4 splash;' + rimGLSL },
  );

  // Mist, at the foot of the falls and between the crags.
  const count = 46;
  const mist = noCull(
    billboards(count, {}),
    shader(
      w.uniforms,
      /* glsl */ `
      ${underGLSL}
      ${rimGLSL}
      uniform vec4 splash;
      uniform float clock,windShift;
      varying vec2 st;
      varying vec3 pos;
      varying vec4 look_;
      float h1(float x){return fract(sin(x*91.17)*4391.37);}
      void main(){
        float id=float(gl_InstanceID),a=h1(id+1.),b=h1(id+2.7),c=h1(id+5.1);
        float cycle=clock*(.16+.08*b)+c,u=fract(cycle);
        bool low=gl_InstanceID<34;
        vec3 p;vec2 away;
        float size,seen;
        rimAt(fract(id*.61803+.37*floor(cycle)),p,away);
        float high=max(0.,(ground*vec4(p,1.)).y);
        if(low){
          p.xz+=away*(.8+1.4*sqrt(high)*.45+2.2*u);
          p=(ground*vec4(p,1.)).xyz;
          p.y=.25+(.5+1.1*b)*u;
          size=(1.1+1.2*b)*(.6+.9*u);
          seen=.42*hoist.y+.34*hoist.x*smoothstep(0.,.3,high+.3)*(1.-smoothstep(5.,9.,high));
          if(splash.x>0.){
            float q=splash.x;
            size*=1.+.9*(1.-exp(-1.6*q));
            p.xz+=away*2.6*(1.-exp(-1.2*q));p.y+=(1.6+2.*c)*(1.-exp(-2.4*q));
            seen=max(seen,.95*smoothstep(0.,.35,q)*exp(-.62*q));
          }
        }else{
          vec3 o=nozzle[gl_InstanceID%${nozzles}].xyz+vec3(3.*(a-.5),1.2+1.8*b,(u-.5)*7.);
          p=(ground*vec4(o,1.)).xyz;
          p.x+=1.3*(u-.5)+.1*windShift;
          size=1.1+1.1*b;
          seen=.34*smoothstep(1.,5.,high);
        }
        seen*=smoothstep(0.,.25,u)*smoothstep(1.,.55,u);
        if(seen<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec4 eye=viewMatrix*vec4(p,1.);
        st=position.xy;
        eye.xy+=st*size*vec2(1.5,1.);
        pos=p;
        look_=vec4(id,seen,u,smoothstep(1.5,6.,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${noiseGLSL}
      ${burstsGLSL}
      ${underGLSL}
      varying vec2 st;
      varying vec3 pos;
      varying vec4 look_;
      void main(){
        float r=length(st);
        if(r>1.)discard;
        vec2 q=st*1.5+look_.x*3.7+vec2(0.,-look_.z);
        float f=.6*noise(q)+.4*noise(q*2.4+3.);
        float a=smoothstep(.0,.8,(1.-r)*1.5+1.1*f-.85)*smoothstep(1.,.3,r)*look_.y*look_.w;
        vec3 here=(grounded*vec4(pos,1.)).xyz,d=nozzle[2].xyz-here;
        vec3 c=vec3(.15,.165,.31)*(.5+f)+engineLight(here,normalize(vec3(0.,.8,.0)+vec3(0.,d.y,0.)))*.22;
        c+=vec3(1.,.55,.25)*.10*(1.-r)+burstLight(pos,vec3(st,.6))*.22;
        gl_FragColor=vec4(c,a);
      }`,
      { transparent: true, depthWrite: false },
    ),
    17,
  );
  w.scene.add(mist);

  // The great wave runs out from the whole length of the quay.
  const ring = 150,
    steps = 26;
  const flat = [],
    faces = [];
  for (let j = 0; j <= steps; j++)
    for (let i = 0; i <= ring; i++) {
      flat.push(i / ring, j / steps, 0);
      if (i < ring && j < steps) {
        const k = j * (ring + 1) + i;
        faces.push(k, k + 1, k + ring + 1, k + 1, k + ring + 2, k + ring + 1);
      }
    }
  const sheet = new T.BufferGeometry();
  sheet.setAttribute('position', new T.Float32BufferAttribute(flat, 3));
  sheet.setIndex(faces);
  const wave = noCull(
    sheet,
    shader(
      w.uniforms,
      /* glsl */ `
      ${noiseGLSL}
      ${underGLSL}
      ${rimGLSL}
      uniform vec4 splash;
      varying vec3 pos,n;
      varying vec4 at;
      float swell(float r,float u){
        float q=splash.x,front=8.4*q-.3*q*q,tall=splash.y*smoothstep(0.,.35,q)*exp(-.36*q);
        tall*=.8+.34*sin(u*44.+q)*sin(u*17.)+.18*sin(u*91.+2.*q);
        float d=r-front;
        float crest=d>0.?exp(-d*d*1.3):exp(-d*d*.16);
        return tall*(crest+.30*exp(-sq((d+5.2)/1.1))+.16*exp(-sq((d+8.6)/1.)));
      }
      void main(){
        vec3 p;vec2 away;
        float u=fract(position.x);
        rimAt(u,p,away);
        float front=8.4*splash.x-.3*splash.x*splash.x;
        float r=max(0.,mix(front-11.,front+3.,position.y));
        float h=swell(r,u),slope=(swell(r+.1,u)-h)/.1;
        p.xz+=away*r;p.y=h+.02;
        pos=p;
        n=normalize(vec3(-away.x*slope,1.,-away.y*slope));
        at=vec4(u*${length.toFixed(1)},r-front,h,position.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      /* glsl */ `
      ${noiseGLSL}
      ${burstsGLSL}
      uniform vec4 splash;
      uniform float clock;
      varying vec3 pos,n;
      varying vec4 at;
      void main(){
        vec2 q=vec2(at.x*(1.+.05*at.y),at.y);
        float a1=noise(q*vec2(1.1,1.6)+vec2(0.,clock*.6)),a2=noise(q*vec2(4.6,3.4)-vec2(0.,clock)),a3=noise(q*vec2(13.,8.));
        vec3 m=normalize(n+vec3((a1-.5)*.5+(a3-.5)*.28,0.,(a2-.5)*.6));
        vec3 v=normalize(cameraPosition-pos),r=reflect(-v,m);
        float fres=.05+.95*pow(1.-max(0.,dot(m,v)),4.);
        vec3 sky=mix(vec3(.17,.075,.12),vec3(.03,.035,.10),smoothstep(.0,.5,r.y));
        vec3 c=vec3(.010,.022,.050)+sky*fres*1.2;
        // The windows of the town, in long broken streaks.
        float toward=max(0.,dot(normalize(r.xz+vec2(.0001)),normalize(vec2(clamp(pos.x,-13.,13.)-pos.x,.4-pos.z)+vec2(.0001))));
        c+=vec3(1.,.60,.24)*pow(toward,5.)*smoothstep(.0,.35,r.y)*smoothstep(1.,.4,r.y)*(.18+.8*smoothstep(.5,.8,a2))*exp(-.05*at.y*at.y)*.8;
        // Light through the thin top.
        c+=vec3(.03,.16,.20)*smoothstep(.35,2.2,at.z)*.8;
        float foam=smoothstep(.60,.86,.45*a1+.33*a2+.22*a3+.52*exp(-2.2*sq(at.y+.1))*smoothstep(.15,1.,at.z)+.12*step(at.y,0.)*exp(.3*at.y));
        c=mix(c,vec3(.44,.50,.68)*(.5+.6*a3)+vec3(.35,.17,.06)*exp(-.12*splash.x*8.),foam*.85);
        c+=burstLight(pos,m)*.12;
        float edge=smoothstep(0.,.35,at.w)*smoothstep(1.,.86,at.w)*smoothstep(.02,.16,at.z+.3*foam*exp(-.2*at.y*at.y));
        gl_FragColor=vec4(c,edge*(1.-smoothstep(4.2,5.6,splash.x)));
      }`,
      { transparent: true, side: T.DoubleSide },
    ),
    3,
  );
  w.scene.add(wave);
  return (up) => {
    const { value: s } = splash,
      { value: h } = w.uniforms.hoist;
    const spray = s.x > 0 && s.x < 6;
    streams.visible = up && h.y > 0.01;
    drops.visible = streams.visible || (spray && s.x < 3.4);
    mist.visible = up || spray || h.x > 0.01;
    wave.visible = spray;
  };
}
