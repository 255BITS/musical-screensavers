import * as T from 'three';
import { backdrop, stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { horses, places } from './carving.js';
import { pairs } from './posture.js';

// The lamp, the round room it lights, and the drum that turns about it.
export const wall = 7.6;
const rim = 2.72;

// The strip of shadows (imprint.js): pixels for each place, rows, how much of the
// wall a place takes, its height in the room, the size of the horses and the
// birds in it, and the middle of a bird.
export const shadow = {
  column: 384,
  rows: 288,
  span: (Math.PI * 2 * wall) / places,
  high: 3,
  horse: 1.92,
  bird: 1.08,
  middle: 1.3,
};

export const lanternGLSL = /* glsl */ `
// The drum: its angle and how far it blurs, in places. The lamp goes down
// while those that left the drum (torches: place and strength) carry its flame.
uniform vec4 ring,torches[${pairs}];
uniform float hand,dusk;
// Where on the wall the moon stands, as an angle and a height; how bright it
// is; and how far a ring of light has run from it.
uniform vec4 moon;
vec3 lampTint(){return mix(vec3(1.,.72,.42),dye[1],.45)*(.94+.16*punch.x+.1*mass.x)*(1.-.6*dusk);}
// Unlit plaster, and what a shadow is made of.
vec3 nightTint(){return mix(vec3(.012,.022,.05),dye[0],.16);}
// The room as something shiny sees it.
vec3 around(vec3 d){
  vec3 lamp=lampTint();
  return nightTint()+lamp*lamp*.5*bell(1.7*(d.y-.08))*(.55-.45*d.z)*smoothstep(-.5,.1,d.y);
}
`;

const wallGLSL = /* glsl */ `
uniform sampler2D shadows;
uniform highp sampler2DArray hazes;
uniform float wed;
// The great shadow: where on the wall it stands, how large, which picture of
// the gallop or the wingbeat, and how much of it there is. And which it is:
// 0 a horse, 1 a bird, 2 both as one, and a smaller one after it.
uniform vec4 giant,breed;
vec3 strip(vec2 q){
  vec3 c=smoothstep(.16,.84,texture2D(shadows,q).rgb);
  if(ring.y>.03){
    float w=ring.y*(1.+ring.y),k=clamp(log2(max(w,.001)*16.),0.,5.),f=fract(k);
    vec3 s=mix(texture(hazes,vec3(q,floor(k))),texture(hazes,vec3(q,min(floor(k)+1.,5.))),f).rgb;
    c=mix(c,s,smoothstep(.04,.16,ring.y));
  }
  return c;
}
float inside(float y){return step(0.,y)*step(y,1.);}
// The hills along which the shadows run.
float ridge(float a){return 1.8+.22*sin(a*3.+salt)+.07*sin(a*6.-salt);}
// Poplars in small groups, as a height to add to a hill.
float grove(float x,float n){
  // A tree stands anywhere in its cell, and is slender or broad.
  float i=floor(x),k=hash21(vec2(i,n)),here=step(.52,hash21(vec2(floor(i/7.),n+7.)))*step(.2,k);
  float f=abs(fract(x)-.5+.4*(hash21(vec2(i,n+3.))-.5))*mix(6.4,4.,k);
  return here*(.35+.65*k)*(1.-pow(min(1.,f),1.7));
}
// The birds fly above the horses. When they wed, each comes down on the
// shoulders of the horse under it, and it is the wings of that horse. The one
// before the moon is the first, and then it goes round the room.
float shades(float a,float y){
  float s=hand*(a-ring.x)*${places}./tau,i=floor(s+.5);
  float ground=y-ridge(a);
  float horse=strip(vec2((s+.5)/${places}.,(ground+.02)/${shadow.high.toFixed(2)})).r*inside((ground+.02)/${shadow.high.toFixed(2)});
  float off=abs(mod((ring.x+hand*i*tau/${places}.)-moon.x+pi*.5+pi,tau)-pi)*${places}./tau;
  float joined=sat(wed*3.6-.42*max(0.,off-.5));
  joined=joined*joined*(3.-2.*joined);
  float size=mix(1.,1.62,joined);
  float middle=mix(4.6+.1*sin(a*3.+swift*.4),ridge(a)+${(0.66 * shadow.horse - 0.08).toFixed(3)},joined);
  float up=(y-middle)/size/${shadow.high.toFixed(2)}+${(shadow.middle / shadow.high).toFixed(4)};
  float fore=(s-i-.02*joined)/size;
  // While they blur there is no one figure to keep to.
  vec2 q=vec2((i+.5+fore)/${places}.,up);
  vec2 fly=strip(q).gb*inside(up);
  float bird=mix(fly.x,fly.y,smoothstep(.5,.92,joined));
  return 1.-(1.-horse)*(1.-bird);
}
// It is thrown from nearer the flame, so it is many times as large.
float loomed(float a,float y,float g,float off){
  float d=mod(a-giant.x-off+pi,tau)-pi;
  float x=hand*d*${places}./tau/g;
  float up=(y-ridge(a)-breed.z)/g;
  float c=0.;
  if(breed.x!=1.&&abs(x)<.5){
    float v=(up+.02)/${shadow.high.toFixed(2)};
    c=smoothstep(.16,.84,texture2D(shadows,vec2((giant.z+.5+x)/${places}.,v)).r)*inside(v);
  }
  // Its wings grow from the shoulders of the horse; or a bird comes alone,
  // and since it is small in the drum, it is thrown from nearer still.
  float big=breed.x>1.?1.62:1.9;
  if(breed.x>0.&&abs(x)<.49*big){
    float v=(breed.x>1.?up-${(0.66 * shadow.horse - 0.08).toFixed(3)}:(y-ridge(a)-breed.z-2.2)/g)/big/${shadow.high.toFixed(2)}+${(shadow.middle / shadow.high).toFixed(4)};
    vec3 s=smoothstep(.16,.84,texture2D(shadows,vec2((giant.z+.5+x/big)/${places}.,v)).rgb);
    c=1.-(1.-c)*(1.-(breed.x>1.?s.b:s.g)*inside(v));
  }
  return c;
}
// The wall at an angle and a height. The drum of the lamp is painted with
// hills, and pierced with stars.
vec3 plaster(vec3 hit,float soft){
  float a=atan(hit.x,-hit.z),y=hit.y;
  float high=smoothstep(.2,6.4,y);
  vec4 wash_=fieldAt(neuralA,field1,16,vec2(a*2.2,y*.5)+salt);
  float glow=exp(-sq((y-1.9)/2.9))*(.86+.16*wash_.x)*(.3+.7*bell(a*.62));
  vec3 lamp=lampTint();
  vec3 c=nightTint()*(1.1-.35*high)+lamp*lamp*glow*.74+dye[0]*.15*high*(.8+.3*wash_.y);
  // The moon is a round hole in the lamp, painted thin.
  vec2 m=vec2(mod(a-moon.x+pi,tau)-pi,0.)*${wall.toFixed(1)}+vec2(0.,y-moon.y);
  float far_=length(m),disc=smoothstep(1.72+soft,1.69-soft,far_);
  vec3 pale=mix(mix(vec3(1.,.93,.8),lamp,.22),vec3(.93,.96,1.),.7*dusk);
  c+=pale*moon.z*(.26*exp(-1.9*max(0.,far_-1.7))+.07*exp(-.45*far_));
  if(disc>0.){
    // Round seas, and a few bright craters with rays.
    float seas=0.,rough=noise(m*6.+salt),pits=0.;
    vec2 bent=m+.22*(vec2(noise(m*2.6+salt),noise(m*2.6+salt+9.))-.5);
    for(int i=0;i<6;i++){
      float k=float(i)*2.4+salt,r=.5+.32*sin(k*1.7);
      vec2 q=vec2(cos(k),sin(k))*(.25+.21*float(i));
      seas=max(seas,smoothstep(r,r*.72,length(bent-q)));
      q=vec2(cos(k*1.3+1.),sin(k*1.3+1.))*(1.4-.2*float(i));
      pits+=bell(length(m-q)*14.)*.8+.22*bell(length(m-q)*4.);
    }
    vec3 rock=mix(vec3(1.,.97,.9),vec3(.66,.63,.66),seas*.75)*(.93+.14*rough)+.12*pits;
    c=mix(c,pale*moon.z*rock*(1.04-.2*smoothstep(1.05,1.7,far_)),disc);
  }
  c+=pale*.55*moon.w*(1.-moon.w)*4.*bell((far_-1.7-7.*moon.w)*1.6);
  if(soft==0.){
    // Stars, pierced large and small; the largest have rays.
    vec2 g=vec2(a*13.,y*1.75),cell=floor(g);
    float s=hash21(cell+3.),big=pow(hash21(cell+41.),5.);
    vec2 o=(fract(g)-.5-.5*(vec2(hash21(cell+11.),hash21(cell+23.))-.5))*vec2(.585,.571);
    float r=.018+.034*big,ray=max(0.,1.-length(o)/.2)*(smoothstep(.013,0.,abs(o.x))+smoothstep(.013,0.,abs(o.y)))*smoothstep(.12,.4,big);
    c+=mix(lamp,vec3(1.,.93,.82),.35+.5*dusk)*step(.42,s)*smoothstep(3.2,4.6,y)*(1.-disc)*(smoothstep(r,r*.3,length(o))+.55*ray)*(.45+.75*dusk+.5*lightBand(int(s*97.)));
  }
  // Far hills in the haze, then the ridge.
  for(int i=0;i<2;i++){
    float k=float(i),x=a*(1.5+.55*k)-swift*(.03+.02*k)+7.3*k+salt;
    float h=2.95-.4*k+(.42-.09*k)*sin(x*1.7+1.3*sin(x*.8))+.12*sin(x*4.3+k)+(.36+.18*k)*grove(x*(15.-5.*k),k);
    c=mix(c,c*(.8-.05*k)+nightTint()*.2,smoothstep(.03+soft,-.03-soft,y-h));
  }
  float real=atan(hit.z,hit.x),d=y-ridge(real);
  float dark=max(soft>0.?0.:shades(real,y),smoothstep(.02+soft*.3,-.02-soft*.3,d));
  // Below the ridge the lamp shines on the fields, and on a nearer hill.
  vec3 night=nightTint()*.8+lamp*lamp*.03;
  float field=smoothstep(.1,-1.5,d)*(.4+.6*bell(a*.8));
  night+=lamp*lamp*.2*field;
  night=mix(night,nightTint()*.6+lamp*lamp*.07*field,smoothstep(.03+soft,-.03-soft,y-.95-.22*sin(a*3.1-salt)-.08*sin(a*6.7+salt)-.75*grove(a*9.,5.)));
  c=mix(c,night,dark*mix(.9,.8,smoothstep(2.,6.,y))*(1.-.6*soft));
  if(giant.w>0.&&soft==0.){
    // The wall grows bright where it will stand.
    float d=(mod(real-giant.x+pi,tau)-pi)*${wall.toFixed(1)};
    float shade=loomed(real,y,giant.y,0.);
    if(breed.y>0.)shade=max(shade,loomed(real,y,giant.y*.58,-hand*1.15));
    c+=lamp*lamp*giant.w*.55*exp(-sq(d/5.4)-sq((y-3.6)/2.9))*(1.-dark);
    c=mix(c,nightTint()*.55,shade*giant.w*.93*smoothstep(-.05,.1,y-ridge(real)));
  }
  for(int i=0;i<${pairs};i++){
    vec3 q=torches[i].xyz-hit;
    c+=vec3(1.,.66,.34)*torches[i].w*.62*exp(-dot(q,q)*.09)*(1.-.75*dark);
  }
  return c;
}
`;

export function room(w) {
  backdrop(
    w,
    /* glsl */ `
    ${lanternGLSL}
    ${wallGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec2 o=cameraPosition.xz,d=ray.xz;
      float A=dot(d,d),B=dot(o,d),C=dot(o,o)-${(wall * wall).toFixed(2)};
      float t=(-B+sqrt(max(0.,B*B-A*C)))/A;
      vec3 hit=cameraPosition+ray*t;
      if(hit.y>0.)return plaster(hit,0.);
      // The floor is dark and polished: the wall hangs in it upside down.
      vec3 at=cameraPosition-ray*cameraPosition.y/ray.y;
      vec3 up=vec3(ray.x,-ray.y,ray.z);
      vec3 far=at+up*(length(hit-cameraPosition)-length(at-cameraPosition));
      float grain=.85+.3*noise(vec2(at.x*2.,at.z*26.));
      vec3 c=nightTint()*.35+plaster(vec3(far.x,max(0.,far.y),far.z),.35)*(.13+.5*pow(1.-abs(ray.y),6.))*grain;
      return c*(.35+.65*smoothstep(2.6,4.4,length(at.xz)));
    }
  `,
  );
  // One line on the lathe for each material.
  const brass = 1,
    lacquer = 0;
  const floor = horses.floor;
  const parts = [
    [lacquer, [2.86, 0], [2.9, 0.03], [2.9, 0.16], [2.86, 0.2], [2.6, 0.215]],
    [brass, [rim - 0.02, 0.215], [rim, 0.24], [rim, 0.385], [rim - 0.012, 0.408], [rim - 0.05, floor]],
    [3, [rim - 0.05, floor], [0.4, floor]],
  ];
  for (const [kind, ...line] of parts) {
    const geometry = new T.LatheGeometry(
      line.map(([r, y]) => new T.Vector2(r, y)),
      144,
    );
    w.scene.add(
      noCull(
        geometry,
        shader(
          { ...w.uniforms, kind: uniform(kind) },
          /* glsl */ `
          varying vec3 at,norm;
          void main(){at=position;norm=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
        `,
          /* glsl */ `
          ${stageGLSL}
          ${lanternGLSL}
          uniform float kind;
          varying vec3 at,norm;
          void main(){
            vec3 v=normalize(cameraPosition-at),n=normalize(norm);
            if(dot(n,v)<0.)n=-n;
            float nv=sat(dot(n,v)),edge=pow(1.-nv,4.),r=length(at.xz);
            vec3 back=reflect(-v,n),lamp=lampTint();
            vec3 c;
            float alpha=1.;
            if(kind==1.){
              vec3 key=normalize(vec3(-.45,.72,.6));
              c=vec3(1.,.66,.28)*(around(back)*1.5+.05+.5*sat(dot(n,key))+.9*pow(sat(dot(back,key)),24.))*.75;
              {
                // Bulbs round the rim, three to a place; a fast rim is one line of light.
                float b=fract((atan(at.z,at.x)-ring.x)*${places}./tau*3.)-.5,step_=tau/${places * 3}.*r;
                float bulb=length(vec2(b*step_,at.y-.32));
                float lit=smoothstep(.034,.02,bulb)+.35*exp(-bulb*bulb*260.);
                float line=.2*smoothstep(.034,.02,abs(at.y-.32))+.1*exp(-sq(at.y-.32)*260.);
                c+=vec3(1.,.74,.42)*1.6*mix(lit,line,smoothstep(.02,.16,ring.y))*(.75+.7*punch.x);
              }
            }else{
              c=vec3(.012,.011,.016)+around(back)*(.07+.7*edge);
              if(kind==3.){
                float a=atan(at.z,at.x)-ring.x,step_=tau/${places}.;
                float slot=fract(a/step_+.5)-.5,w_=fwidth(r)+.002;
                float spin=smoothstep(.02,.5,ring.y);
                // A gold line under each figure, and the figure's own shade.
                float ray=smoothstep(w_*1.4+.008,.004,abs(abs(slot)-.5)*step_*r)*step(1.05,r)*step(r,2.55);
                float gold=mix(ray,.012/step_,spin);
                gold=max(gold,smoothstep(w_+.008,.004,min(abs(r-1.05),abs(r-2.55))));
                float under=exp(-sq((r-${horses.radius})/.13))*mix(bell(slot*3.4),.55,spin);
                c+=lamp*lamp*.5*exp(-1.1*(r-.5));
                c*=1.-.75*under;
                c=mix(c,vec3(1.,.66,.28)*(.1+.9*exp(-.7*(r-.5))+edge*.4),sat(gold)*.75);
                alpha=.8+.2*sat(gold);
              }else c+=lamp*.02;
            }
            gl_FragColor=vec4(c,alpha);
          }
        `,
          { side: T.DoubleSide, forceSinglePass: true, transparent: kind === 3 },
        ),
        kind === 3 ? -40 : -30,
      ),
    );
  }
}
