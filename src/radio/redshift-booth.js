// Where the film is kept: a dark booth with reels as big as moons, the strands between
// them, and the lamp, whose light comes through the dust and through every picture.
import * as T from 'three';
import { additive } from '../world.js';
import { backdrop, sheet } from './stage.js';
import { pitch } from './redshift-plan.js';
import { worldGLSL } from './redshift-worlds.js';

const every = 12.5,
  many = 7;
// Reel number n: its middle, its radius, how far it has turned. They stand still as we go by.
const reelGLSL = /* glsl */ `
uniform vec4 anchor;
void reelAt(float n,out vec3 c,out float r,out float a){
  vec3 h=vec3(hash21(vec2(n,salt)),hash21(vec2(n+3.,salt)),hash21(vec2(n+9.,salt+2.)));
  r=3.6+2.5*h.x;
  bool up=mod(n,2.)<.5;
  c=vec3(n*${every}+3.*(h.y-.5),up?4.6+1.6*h.z:-4.4-1.8*h.z,-9.-7.*h.y);
  a=(up?1.:-1.)*(.35*swift+.25*travel)*4./r+n;
}
`;
export function booth(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform vec4 anchor;
    vec3 sky(vec3 ray,vec2 xy){
      // A wall of panels, out of focus. What we run towards is blue, what we leave is red.
      float side=smoothstep(-.6,.6,ray.x);
      vec3 c=mix(vec3(.075,.022,.016),vec3(.012,.04,.085),side);
      c*=.35+.9*exp(-3.*sq(ray.y-.16));
      vec2 p=vec2(atan(ray.x,-ray.z)*2.6+anchor.x*.02,ray.y*3.2);
      float seam=.5+.5*cos(p.x*tau);
      c*=.72+.4*smoothstep(0.,.5,seam);
      c+=vec3(.05,.022,.01)*smoothstep(.9,1.,1.-abs(p.y-.95))*.8;
      // Small lamps on it, as large soft discs.
      for(int i=0;i<2;i++){
        vec2 q=p*vec2(1.6,2.1)*(1.+.5*float(i))+vec2(0.,.37*float(i)),n=floor(q);
        float h=hash21(n+salt+float(i)*7.),r=.13+.2*fract(h*17.);
        float d=length((fract(q)-.5-.3*(vec2(fract(h*91.),fract(h*37.))-.5))*vec2(1.,.82));
        float on=step(.7,h)*(smoothstep(r,r-.03,d)*(.6+.5*smoothstep(r-.09,r,d)));
        c+=mix(vec3(.5,.13,.04),vec3(.06,.22,.45),side*.8+.4*(fract(h*53.)-.5))*on*(.16+.4*lightBand(int(h*97.)));
      }
      c+=vec3(.9,.55,.26)*.06*exp(-5.*length(vec2(ray.x+.42,ray.y-.3)))*(1.+lightLevel.x);
      return c;
    }`,
  );
  // Two flanges for each of them, and what is wound between them.
  sheet(
    w,
    many * 2,
    1,
    1,
    /* glsl */ `
    float front=float(idx%2),n=floor(anchor.x/${every}+.5)+float(idx/2)-3.;
    vec3 c;float r,a;
    reelAt(n,c,r,a);
    body=vec4((st-.5)*2.12,a,n);
    p=c+vec3((st-.5)*2.12*r,front*1.15);
    level=vec3(front,r,smoothstep(44.,24.,abs(c.x-anchor.x)));
  `,
    {
      code: reelGLSL + 'varying vec4 body;varying vec3 level;',
      fragmentCode: worldGLSL + 'varying vec4 body;varying vec3 level;',
      order: -20,
      fragment: /* glsl */ `
      vec2 q=turn(body.z)*body.xy;
      float r=length(q),e=fwidth(r)+.003;
      if(r>1.+e)discard;
      float five=tau/5.,a=atan(q.y,q.x),k=(fract(a/five)-.5)*five;
      vec2 h=r*vec2(cos(k),sin(k))-vec2(.6,0.);
      float hole=length(h*vec2(1.,.92))-.245;
      bool front=level.x>.5;
      if(front&&(hole<0.||r<.06))discard;
      // Brushed metal throws the light back in two long wedges that stay while it turns.
      float flat_=atan(body.y,body.x);
      float sheen=pow(.5+.5*cos(2.*(flat_-2.1)),7.)+.5*pow(.5+.5*cos(2.*(flat_-.5)),18.);
      float lines=.85+.15*noise(vec2(r*90.,a*2.));
      vec3 warm=vec3(1.,.62,.32),cold=vec3(.3,.5,.85);
      vec3 light=mix(warm,cold,sat(.5+.045*(at.x-anchor.x)));
      vec3 c=vec3(.045,.043,.05)+light*(.05+.42*sheen)*lines;
      float rim=smoothstep(.94,.955,r)+smoothstep(.17,.16,r);
      c=mix(c,light*(.16+.75*sheen),rim*.7);
      c+=light*.6*smoothstep(.02+e,0.,abs(hole-.012))*(.25+sheen)*step(.5,level.x);
      c+=light*.5*bell((r-1.+.012)/.012)*(.3+sheen);
      if(!front){
        // The film itself: hundreds of turns, some of them brighter.
        float full=.8+.1*sin(body.w);
        float turns=noise(vec2(r*170.,body.w))*.6+.4*noise(vec2(r*47.,body.w));
        vec3 f=vec3(.03,.018,.017)+light*(.03+.34*pow(.5+.5*cos(2.*(flat_-2.3)),9.))*turns;
        c=mix(f,c*.35,smoothstep(full,full+e,r));
        c=mix(c,vec3(.02),smoothstep(.27+e,.27,r));
      }
      c*=(.75+.35*lightBand(int(mod(body.w*3.+24.,12.))))*level.z;
      gl_FragColor=vec4(c,1.);`,
    },
  );
  // Film goes from every reel to the next.
  sheet(
    w,
    many,
    60,
    1,
    /* glsl */ `
    float n=floor(anchor.x/${every}+.5)+id-3.;
    vec3 c,d;float r,s,a,b;
    reelAt(n,c,r,a);reelAt(n+1.,d,s,b);
    bool up=mod(n,2.)<.5;
    // It leaves at the outside of the one and arrives at the outside of the other.
    vec2 way=normalize(d.xy-c.xy),out_=vec2(-way.y,way.x)*(up?-1.:1.);
    vec3 from=c+vec3(-out_*r*.8,.6),to=d+vec3(out_*s*.8,.6);
    float k=st.x;
    p=mix(from,to,k);
    p.y-=.35*sin(pi*k)+.12*sin(tau*k*2.+3.*clock)*chordAt(k,.3).x;
    p.z+=(st.y-.5)*1.05;
    p.xy+=out_*(st.y-.5)*.35;
    body=vec3(k*length(to-from)/1.3+a,(st.y-.5)*2.,n);
    alpha=smoothstep(40.,22.,abs(p.x-anchor.x));
  `,
    {
      code: reelGLSL + 'varying vec3 body;',
      fragmentCode: 'varying vec3 body;',
      order: -19,
      fragment: /* glsl */ `
      float x=fract(body.x),y=abs(body.y);
      vec2 h=vec2(fract(body.x*5.)-.5,(y-.86)*2.4);
      if(max(abs(h.x)*.8,abs(h.y)*1.5)<.2)discard;
      float pane=max(abs(x-.5)-.42,y-.68),e=fwidth(body.x)+.01;
      vec3 hue=mix(vec3(1.2,.5,.2),vec3(.2,.55,1.2),hash21(vec2(floor(body.x),floor(body.z+.5))));
      vec3 c=vec3(.02,.015,.016)+hue*(.05+.5*smoothstep(e,-e,pane)*(.5+.8*lightBand(int(mod(floor(body.x),12.)))));
      gl_FragColor=vec4(c*alpha,1.);`,
    },
  );
  // The beam: from high behind us on the left, through the dust, to where he runs.
  sheet(
    w,
    3,
    40,
    1,
    /* glsl */ `
    vec3 from=vec3(anchor.x-19.+3.*D.x,11.+2.*C.y,-20.),to=vec3(anchor.x+15.+8.*id,-7.-1.5*id,1.-6.*id);
    vec3 d=normalize(to-from);
    vec3 side=normalize(cross(d,cameraPosition-from));
    float k=st.x,wide_=.25+(5.2+1.6*id)*k;
    p=mix(from,to,k)+side*(st.y-.5)*2.*wide_;
    body=vec3(k,(st.y-.5)*2.,id);
  `,
    {
      code: 'uniform vec4 anchor;varying vec3 body;',
      fragmentCode: worldGLSL + 'varying vec3 body;',
      order: -18,
      material: { ...additive, side: T.DoubleSide },
      fragment: /* glsl */ `
      float k=body.x,y=body.y;
      float dust=noise(vec2(k*9.-.35*clock,y*2.+body.z*7.+.2*clock))*.6+.4*noise(vec2(k*31.-.8*clock,y*9.*k+.3*clock));
      float ray=.55+.75*noise(vec2(y*4.6+body.z*5.,.23*clock+body.z));
      float a=pow(max(0.,1.-y*y),1.6)*ray*(.35+1.1*dust)*exp(-1.9*k)*smoothstep(0.,.03,k)*smoothstep(1.,.7,k);
      vec3 c=mix(vec3(1.2,.82,.45),vec3(.55,.7,1.),k)*a*.3*(.75+.5*mass.x+.35*punch.x)*reel.w*(1.-anchor.z);
      gl_FragColor=vec4(c,1.);`,
    },
  );
  shafts(w);
}
// Light of its own color comes out of each picture. From the front you see hardly any of
// it, from the side whole beams, slanting down to the road.
function shafts(w) {
  const layers = 9,
    windows = 7;
  sheet(
    w,
    layers * windows,
    1,
    1,
    /* glsl */ `
    float n=floor(anchor.x/apart+.5)+float(idx/${layers})-3.,k=(float(idx%${layers})+.5)/${layers}.;
    body=vec4((st-.5)*2.,k,n);
    p=vec3(n*apart+(st.x-.5)*2.*(3.05+.5*k),(st.y-.5)*2.*(1.95+.25*k)-1.9*k*k,.25+4.6*k);
  `,
    {
      code: `uniform vec4 anchor;const float apart=${pitch};varying vec4 body;`,
      fragmentCode: worldGLSL + 'varying vec4 body;uniform vec3 lights[6];',
      order: 2,
      material: { ...additive, side: T.DoubleSide },
      fragment: /* glsl */ `
      vec2 b=abs(body.xy);
      float soft=.12+.3*body.z,a=smoothstep(1.,1.-soft,b.x)*smoothstep(1.,1.-soft,b.y);
      vec3 v=normalize(cameraPosition-at);
      float side=pow(1.-abs(v.z),1.5);
      float dust=.6+.8*noise(vec2(at.x*.9-.3*clock+body.z*4.,at.y*.9+.2*clock+body.z*9.));
      vec3 c=lights[filmAt(body.w)]*(.8+.35*(body.y<0.?.6:1.));
      a*=side*dust*(1.-body.z)*(.7+.8*lightBand(int(mod(body.w+24.,12.))));
      gl_FragColor=vec4(c*a*.105*reel.w*smoothstep(12.5,8.5,abs(at.x-anchor.x))*(1.-anchor.z),1.);`,
    },
  );
}
