import * as T from 'three';
import { uniform } from '../world.js';
import { backdrop, sheet, scatter } from './stage.js';
import { heavens } from './sky.js';
import { skyWords } from './polar-words.js';
import { contactGLSL } from './contact.js';

// A valley in the far north with nothing in the sky but stars. Whatever light
// falls on the snow comes from what the fox has painted.
export const prints = 72;
export const landGLSL = /* glsl */ `
uniform vec4 sheen,brush;
uniform vec3 foxAt;
float swell(vec2 p){
  float far=smoothstep(.5,2.4,abs(p.y));
  float h=far*(.34*noise(p*vec2(.33,.6)+salt)-.12+.1*noise(p*vec2(1.1,1.6)));
  h+=.02*noise(p*vec2(2.,3.));
  float shore=-2.7-.5*noise(vec2(p.x*.45,salt));
  return h-1.1*smoothstep(shore+.35,shore-.7,p.y);
}
float ridge(float x,float z){
  vec2 q=vec2(4.73*x+salt,13.1*z+salt);
  float h=1.-abs(2.*noise(q)-1.);
  q.x*=2.4;h+=.48*(1.-abs(2.*noise(q)-1.));
  q.x*=2.8;h+=.18*noise(q);
  q.x*=2.1;h+=.093*noise(q);
  q.x*=2.7;h+=.05*noise(q);
  return h;
}
// The height of the far range, seen along x.
float skyline(float x){return .012+.082*ridge(x,2.)+.012*noise(vec2(24.9*x+salt,salt));}
// Whether a far place is hidden behind that range.
bool beyond(vec3 p){
  if(p.z>-9.)return false;
  vec3 r=p-cameraPosition;
  return r.y/-r.z<skyline(r.x/-r.z+.0075*cameraPosition.x);
}
vec3 aurora(float x){return mix(mix(dye[1]*1.1+vec3(.1,.25,.16),dye[1],smoothstep(0.,.18,x)),mix(dye[0],dye[2],smoothstep(.42,.95,x)),smoothstep(.2,.72,x));}
`;

export function land(w) {
  const u = w.uniforms;
  // Color and strength of the painted sky, and where the brush is now.
  u.sheen = uniform(new T.Vector4());
  u.brush = uniform(new T.Vector4());
  u.foxAt = uniform(new T.Vector3());
  u.moonAt = uniform(new T.Vector4(0, -50, 0, 1));
  u.steps = uniform(Array.from({ length: prints }, () => new T.Vector4(0, -50, 0, -99)));
  u.now = uniform(0);
  backdrop(
    w,
    /* glsl */ `
    ${heavens}
    ${landGLSL}
    ${skyWords}
    uniform vec4 moonAt,great;
    uniform vec2 sunk;
    float spruce(float x){
      float id=floor(x),h=hash21(vec2(salt,id)),r=abs(fract(x)-.5);
      return (.24+.76*h)*max(0.,1.-2.1*r+.16*noise(vec2(x*14.,id)));
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 q=ray.xy/max(.3,-ray.z);
      float d=max(-q.y,0.),t=swift*.12;
      float sea=1.-smoothstep(-.003,.001,q.y);
      float line=q.x+.0075*cameraPosition.x;
      vec2 water=vec2(17.*line,32./(.63+d))+vec2(salt,.58*t);
      vec4 tide=fieldAt(neuralA,field3,8,water*.68);
      float ripple=noise(water*vec2(.59,8.6)+vec2(.47*t,1.5*t)+.63*tide.zw);
      float narrow=noise(water*vec2(1.5,23.)+tide.xy*.81-t);
      float stir=.24*tide.x+.52*(ripple-.47)+.29*(narrow-.5);
      vec2 uv=vec2(line,abs(q.y))+sea*sqrt(d)*vec2(.05*stir,.2*stir);
      float x=uv.x,y=uv.y;
      vec4 stone=fieldAt(neuralB,field2,8,vec2(x*4.45,2.2)+salt);
      float lit_=sheen.w,dusk=exp(-6.5*max(y,0.));
      vec3 c=heavens(normalize(vec3(uv,-1.)))*(1.05-.6*sea);
      // The moon, for the night when it is needed.
      if(moonAt.y>-9.){
        vec3 way=moonAt.xyz-cameraPosition;
        vec2 m=(vec2(uv.x-.0075*cameraPosition.x,uv.y)-way.xy/-way.z)*-way.z/moonAt.w;
        float r=dot(m,m),up=sqrt(max(0.,1.-r));
        float dark=smoothstep(.43,.72,fbm(m*2.1+salt)+.2*noise(m*9.));
        vec3 rock_=mix(vec3(1.05,.98,.84),vec3(.6,.6,.62),.65*dark)*(.86+.2*noise(m*23.+up))*(.55+.5*up);
        c=mix(c+vec3(.16,.2,.25)*exp(-.6*max(0.,r-1.)),rock_,1.-smoothstep(.97,1.02,sqrt(r)));
      }
      // The writing in the sky, and lower down its image in the water.
      vec2 mir=vec2(line+sea*.006*stir,mix(abs(q.y),3.8*d+.012*stir,sea));
      float aa=fwidth(line)/wordsSky.z;
      vec3 script=skyWords(mir,aa*(1.+2.*sea))*mix(1.,.5+.25*ripple,sea);
      // In the water it also lies over the image of the far shore.
      c=c*(1.-.4*wordsNear(mir))+script*(1.-sea);
      c+=vec3(.002,.005,.015)+vec3(.007,.017,.04)*dusk+sheen.rgb*lit_*(.05+.09*dusk);
      float far=skyline(x);
      // What went down behind the range still lights the air over it.
      c+=aurora(.1)*sunk.y*(.55*exp(-sq((x-sunk.x)*9.))+.12*exp(-sq((x-sunk.x)*2.5)))*exp(-22.*max(0.,y-far));
      float mid=.008+.05*ridge(1.1*x+3.,3.);
      float shadow=fbm(vec2(8.*x-3.*y,7.*y+salt)+.34*stone.zw);
      float vein=fbm(vec2(x*25.-y*10.,y*5.+salt)+.6*noise(vec2(x*68.+24.*y,y*16.+salt)));
      float facet=fbm(vec2(59.*x+21.*y+2.*shadow,74.*y+4.*vein)+salt);
      float side=smoothstep(.32,.64,facet+.55*(vein-.5));
      vec3 dim=vec3(.018,.03,.068)+sheen.rgb*lit_*.62;
      vec3 rock=mix(vec3(.05,.07,.12),vec3(.12,.16,.25),shadow)*dim*3.;
      rock+=dim*(.75+.6*side)*smoothstep(.42,.62,vein+.19*shadow)*smoothstep(far-.075,far+.02,y);
      c=mix(rock,c,smoothstep(far-.0014,far+.0008,y));
      vec3 shale=mix(vec3(.03,.05,.09),vec3(.08,.12,.2),vein)*dim*2.;
      shale+=dim*.55*smoothstep(.46,.7,vein+.25*side)*smoothstep(mid-.05,mid,y);
      c=mix(shale,c,smoothstep(mid-.001,mid+.0007,y));
      float wood=.006+.012*noise(vec2(7.1*x,salt))+spruce(x*118.+salt)*.016;
      c=mix(vec3(.002,.004,.009)+dim*.02,c,smoothstep(wood-.001,wood+.001,y));
      vec3 deep_=c*vec3(.5,.55,.66)*(.62+.5*ripple)*exp(-1.4*d)+vec3(.002,.006,.016);
      float crest=smoothstep(.77,.98,narrow+.27*stir);
      deep_+=(crest*.35+.1*ripple)*sheen.rgb*lit_*smoothstep(.0,.07,d)*(1.+lightLevel.y);
      // The great fox in the water, broken by the ripples.
      float over=(great.x-cameraPosition.x)/max(1.,cameraPosition.z-great.z);
      deep_+=aurora(.1)*great.w*.16*exp(-sq((q.x-over+.05*stir)*9.))*smoothstep(-.01,-.06,q.y)*(.5+ripple)*smoothstep(-22.,-4.,great.z);
      return mix(c,deep_,sea)+sea*script*.8+.0014*(hash21(xy*659.4)-.5);
    }
  `,
  );
  // The bank it runs along.
  sheet(
    w,
    1,
    150,
    60,
    /* glsl */ `
    vec2 q=vec2(floor(cameraPosition.x)+(st.x-.5)*44.,mix(-4.4,10.5,pow(st.y,1.35)));
    p=vec3(q.x,swell(q),q.y);
    vec3 hit=touched(p,now);
    p.y+=hit.x+hit.y;
    lit=hit.z;
    float e=.05;
    out_=normalize(vec3(swell(q-vec2(e,0.))-swell(q+vec2(e,0.)),2.*e,swell(q-vec2(0.,e))-swell(q+vec2(0.,e))));
  `,
    {
      code: `${landGLSL}${contactGLSL} uniform float now;varying vec3 out_;varying float lit;`,
      fragmentCode: `${landGLSL} uniform vec4 pads[12],great;uniform float now;varying vec3 out_;varying float lit;`,
      fragment: /* glsl */ `
      vec3 v=cameraPosition-at;
      float far=length(v);v/=far;
      vec2 q=at.xz;
      float soft=1.-smoothstep(5.,16.,far);
      vec4 grain=fieldAt(neuralB,field2,8,q*1.7);
      float g1=noise(q*vec2(9.,15.)+grain.xy),g2=noise(q*vec2(38.,60.));
      vec3 n=normalize(out_+soft*vec3(.16*(g1-.5)+.12*(g2-.5),0.,.2*(noise(q.yx*vec2(17.,10.))-.5)));
      vec3 ambient=mix(vec3(.01,.017,.045),vec3(.03,.048,.11),.5+.5*n.y);
      ambient+=vec3(.03,.045,.08)*pow(1.-sat(dot(n,v)),3.);
      vec3 c=ambient+sheen.rgb*sheen.w*(.1+.36*noise(vec2(q.x*.42+.12*q.y,.35*swift)))*sat(n.y);
      // The brush lights the snow that it passes.
      vec3 l=brush.xyz-at;
      float d=dot(l,l);
      c+=aurora(.12)*brush.w*sat(.25+dot(n,normalize(l)))/(.35+1.9*d);
      vec2 f=(at.xz-foxAt.xz-vec2(.06,.05))/vec2(.62,.2);
      c*=1.-.6*exp(-dot(f,f)*1.4)*exp(-2.2*foxAt.y);
      // It stands in its own light.
      vec3 gl=great.xyz-at;
      gl.y*=.5;
      c+=aurora(.1)*great.w*sat(.25+dot(n,normalize(gl)))*.6/(1.+.09*dot(gl,gl))+aurora(.05)*lit*.5;
      // The great paws' prints: a pad and four toes pressed with a ragged edge,
      // shaded by the near wall, lit on the far one, and soon drifted full.
      for(int i=0;i<12;i++){
        vec4 pad=pads[i];
        float age=now-pad.w;
        if(age<0.||age>5.)continue;
        vec2 o=(at.xz-pad.xy)/vec2(pad.z,.27);
        if(dot(o,o)>4.)continue;
        o+=.22*(vec2(noise(at.xz*11.),noise(at.zx*13.+5.))-.5);
        // Lying down, a forearm leaves one long mark without toes.
        float toes=step(pad.z,.9),r=length((o+vec2(.22*toes,0.))/vec2(mix(1.,.5,toes),mix(.9,.75,toes)));
        for(int k=0;k<4;k++){
          float side=float(k)-1.5;
          r=min(r,mix(9.,length((o-vec2(.62-.09*side*side,side*.52))/vec2(.2,.24)),toes));
        }
        // Loose snow runs back in from the edges.
        float fill=smoothstep(1.2,5.,age),deep=smoothstep(1.,.65,r+.7*fill*noise(at.xz*23.));
        float wall=clamp(o.y*1.4-.3*o.x,-1.,1.),lip=bell((r-1.15)*5.)*(1.-fill);
        c*=1.-deep*(1.-fill)*(.38-.2*wall);
        c+=vec3(.06,.095,.17)*(deep*(1.-fill)*sat(-wall)+.5*lip);
      }
      // Crystals that catch the light one after the other.
      vec2 cell=floor(q*110.),in_=fract(q*110.)-.5;
      float h=hash21(cell+salt);
      float spark=step(.985,h)*smoothstep(.5,.1,length(in_))*pow(.5+.5*sin(h*900.+3.*dot(v,vec3(31.,17.,23.))+swift),14.)*soft;
      c+=spark*(vec3(.3,.42,.6)+2.2*sheen.rgb*sheen.w+brush.w*dye[1]/(.4+d));
      c=mix(c,vec3(.012,.022,.05)+.1*sheen.rgb*sheen.w,smoothstep(9.,30.,far)*.6);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Spruces on the shore, bowed with snow.
  sheet(
    w,
    26,
    20,
    110,
    /* glsl */ `
    float step_=2.1,x=step_*(floor(cameraPosition.x/step_)+id-13.);
    float h=hash21(vec2(x*1.7,salt)),h2=hash21(vec2(salt,x*1.7+4.));
    float ok=step(.42,noise(vec2(x*.23,salt+3.))+.22*(h-.5)),k=st.y;
    float tall=(.7+1.7*h*h2+.5*h)*ok;
    float a=st.x*tau,count=11.*(.8+.4*h),tier=fract(k*count),floor_=floor(k*count);
    float r=(.31*(1.-k)*(1.15-.72*tier)+.012)*tall*(.62+.38*abs(sin(a*3.5+floor_*2.3+h*9.)))*(.9+.2*noise(vec2(floor_*3.,h*9.)));
    r*=step(.05,k);
    vec2 q=vec2(x+1.7*h2,-2.55-1.1*h);
    p=vec3(q.x+r*cos(a)+.04*tall*k*k*(h2-.5)+.01*k*sin(swift+x),swell(q)-.06+tall*(k-.045*(1.-tier)*(1.-k)),q.y+r*sin(a));
    if(ok<.5)p=vec3(0.,-60.,0.);
    paint=vec3(k,tier,h);
    out_=vec3(cos(a),.55+.5*tier,sin(a));
  `,
    {
      code: `${landGLSL} varying vec3 out_;`,
      fragmentCode: `${landGLSL} varying vec3 out_;`,
      fragment: /* glsl */ `
      vec3 n=normalize(out_+.6*(vec3(noise(at.xy*31.),noise(at.yz*29.),noise(at.zx*33.))-.5));
      float snow=smoothstep(.1,.3,paint.y+.25*(noise(at.xy*vec2(23.,31.))-.5))*smoothstep(1.,.55,paint.y)*.85;
      vec3 base=mix(vec3(.012,.026,.03),vec3(.6,.68,.82),snow);
      vec3 c=base*(mix(vec3(.02,.03,.07),vec3(.07,.1,.2),.5+.5*n.y)+sheen.rgb*sheen.w*(.5*sat(n.y)+.65*sat(-n.z)));
      vec3 l=brush.xyz-at;float d=dot(l,l);
      c+=base*aurora(.12)*brush.w*sat(.2+dot(n,normalize(l)))/(.5+1.6*d);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Prints with a light in them, and the snow that a paw throws up.
  sheet(
    w,
    prints,
    1,
    1,
    /* glsl */ `
    vec4 s=steps[idx];
    float age=now-s.w;
    vec2 q=(st-.5)*vec2(.15,.105);
    p=vec3(s.x+q.x,.026+.0004*float(idx%7),s.z+q.y);
    paint=vec3(st-.5,age);
    if(s.y<-9.)p=vec3(0.,-60.,0.);
  `,
    {
      order: 1,
      material: { transparent: true, depthWrite: false },
      code: `uniform vec4 steps[${prints}];uniform float now;`,
      fragmentCode: landGLSL,
      fragment: /* glsl */ `
      vec2 q=paint.xy*2.;
      float pad=length((q+vec2(.14,0.))*vec2(1.5,1.5));
      for(int i=0;i<4;i++){float a=(float(i)-1.5)*.52;pad=min(pad,length(q-vec2(.42*cos(a)+.02,.62*sin(a)))*2.7);}
      float dent=smoothstep(1.,.7,pad),fresh=exp(-.42*paint.z);
      vec3 c=mix(vec3(.012,.02,.05),aurora(.1)*1.5,fresh*.9);
      gl_FragColor=vec4(c,dent*mix(.55,.95,fresh)*smoothstep(26.,16.,paint.z));
    `,
    },
  );
  scatter(
    w,
    prints * 12,
    /* glsl */ `
    vec4 s=steps[idx%${prints}];
    float age=now-s.w,h=fract(id*.61803),h2=fract(id*.7548),h3=fract(id*.5698);
    if(s.y<-9.||age>1.3||age<0.){size=0.;alpha=0.;p=vec3(0.,-60.,0.);}
    else{
      vec3 v=vec3(-s.y*(.5+1.1*h)+.5*(h3-.5),.7+1.5*h2,.9*(h3-.5));
      p=vec3(s.x,.03,s.z)+v*age*exp(-.6*age)-vec3(0.,1.9*age*age,0.);
      if(p.y<.02)alpha=0.;
      size=.008+.016*h*h;
      paint=vec3(.5,.62,.85)*.5+sheen.rgb*sheen.w+aurora(.1)*brush.w*.5;
      alpha*=.75*(1.-age/1.3);
    }
  `,
    { code: `${landGLSL} uniform vec4 steps[${prints}];uniform float now;`, order: 6 },
  );
  // Powder from the great paws: low ragged clouds that run out and settle.
  sheet(
    w,
    12 * 7,
    1,
    1,
    /* glsl */ `
    vec4 pad=pads[idx/7];
    float age=now-pad.w,h=fract(id*.61803+pad.x),h2=fract(id*.7548),h3=fract(id*.5698);
    float run=1.-exp(-2.6*age),wide=(.14+.42*run)*(.6+.8*h2);
    vec3 c=vec3(pad.x+(h-.5)*2.4*run,.02+(.03+.24*h3)*run*exp(-1.5*age),pad.y+(.35+.9*h2)*run);
    p=c+vec3((st.x-.5)*wide*2.,(st.y-.3)*wide*.5,0.);
    paint=vec3(st-.5,age);
    own=vec2(h,h3);
    if(age<0.||age>1.8)p=vec3(0.,-60.,0.);
  `,
    {
      order: 2,
      material: { transparent: true, depthWrite: false },
      code: 'uniform vec4 pads[12];uniform float now;varying vec2 own;',
      fragmentCode: `${landGLSL} uniform vec4 great;varying vec2 own;`,
      fragment: /* glsl */ `
      vec2 q=paint.xy*2.;
      float age=paint.z;
      // Torn by the air: holes open in it until nothing is left.
      float torn=fbm(q*vec2(2.2,3.)+own*17.+vec2(0.,-1.4*age));
      float body=smoothstep(1.,.25,length(q))*smoothstep(.28+.28*age,.6+.28*age,torn+.12);
      if(body<.01)discard;
      vec3 c=vec3(.2,.3,.5)+.3*aurora(.1)*great.w;
      gl_FragColor=vec4(c*(.75+.45*sat(q.y+.5)),.5*body*smoothstep(0.,.08,age));
    `,
    },
  );
  // Fine snow in the air.
  scatter(
    w,
    900,
    /* glsl */ `
    float age=fract(id*.61347+swift*(.03+.011*sin(id)));
    p=vec3(cameraPosition.x+15.*(fract(id*.8519-cameraPosition.x/15.+.05*swift)-.5),4.2-4.4*age,7.-10.*fract(id*.1736));
    p.xy+=.4*A.xy+.2*D.xy;
    size=.006+.01*sq(fract(id*.734))+.016*smoothstep(3.,6.,p.z);
    paint=mix(vec3(.35,.45,.7),sheen.rgb*1.6,.6*sheen.w);
    alpha=falloff(age)*(.22+.3*lightBand(idx));
  `,
    { points: true, code: landGLSL },
  );
}
