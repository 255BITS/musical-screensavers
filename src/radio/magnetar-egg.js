import * as T from 'three';
import { batch, sheet, scatter, additive } from './stage.js';
import { moonGLSL } from './magnetar-touch.js';

export const eggGLSL = /* glsl */ `
uniform vec4 egg,shell,flight;   // flight: x how brightly it burns, y seconds since then
uniform vec3 ember[3];
`;

// Where one strand of a line is, u of the way along as much of it as is out. Let go,
// it whips back into the star along its own curve, and later grows out again.
const harpGLSL = (moons) => /* glsl */ `
uniform vec4 grip;
float outOf(float lane){return sat(grip.x*1.35-.35*fract(lane*.618));}
vec3 harpPoint(int line,float f,float u,out float k,out vec3 tangent,out float draped){
  float lane=float(line),x=outOf(lane),held=pow(x,2.2);
  k=u*held;
  vec3 far=egg.xyz,dir=normalize(far-primary());
  vec3 side=normalize(vec3(-dir.y,dir.x,0.))*stellar.x,deep=cross(dir,side);
  float s=(lane-5.5)/5.5;
  // Both feet stand on a round body, so the lines bulge between two poles.
  float spread=.62*s+.02*sin(lane*2.4+salt);
  vec3 from=primary()+(dir*cos(spread)+side*sin(spread)+deep*.12*sin(lane*1.7))*(radius-.03);
  vec3 to=far-(dir*cos(1.15*s)-side*sin(1.15*s))*egg.w*.93;
  vec3 middle=mix(from,to,.5)+side*s*(.42+.1*sin(.23*swift+lane));
  float loud=beat(line);
  // A plucked string is seen at both ends of its swing at once.
  float n=1.+mod(lane,3.);
  float swing=(.012+.15*loud)*sin(n*pi*k)*sin(swift*(3.1+.23*lane)+lane)*(.55+.45*f);
  swing+=.09*partAt(mod(lane,3.),k,lane/12.);
  // The recoil of the loose end, dying as it comes home.
  swing+=(1.-held)*x*(.12+.2*grip.y)*sin(7.*u+17.*x+lane*2.1)*u*u;
  vec3 p=mix(mix(from,middle,k),mix(middle,to,k),k);
  tangent=mix(middle-from,to-middle,k);
  // Round a moonlet, as we see it: a line that would meet it is carried past its limb,
  // and one that would meet it head on goes behind it.
  float held_=0.;
  draped=0.;
  int own=idx;
  for(int i=0;i<${moons};i++){
    decode(i);
    vec3 moon=moonAt(float(i)+1.,A.w,B.z),ray=normalize(moon-cameraPosition);
    float wide=(i==0?.124:.071)*(1.45+.12*f+.35*fract(lane*.618));
    // The place on the whole line which comes nearest to it.
    float kc=.5;
    vec3 q,t;
    for(int j=0;j<3;j++){
      q=mix(mix(from,middle,kc),mix(middle,to,kc),kc)-moon;q-=ray*dot(q,ray);
      t=2.*mix(middle-from,to-middle,kc);t-=ray*dot(t,ray);
      kc=clamp(kc-dot(q,t)/max(1.e-4,dot(t,t)),0.,1.);
    }
    t=normalize(t);
    vec3 aside=cross(ray,t),off=p-moon;
    float d=dot(q,aside),which=clamp(d/(.4*wide),-1.,1.);
    float g=exp(-sq(dot(off-q,t)/(2.4*wide)));
    float push=(abs(d)<wide?which*wide-d:0.)+which*wide*.3*exp(-sq(d/(1.8*wide)));
    p+=aside*push*g;
    p+=ray*max(0.,.8*wide-dot(off,ray))*g*(1.-smoothstep(.65,1.,abs(which)));
    held_=max(held_,g*exp(-sq(d/(2.*wide))));
  }
  decode(own);
  draped=held_;
  return p+(side*.8+deep*.6)*swing*(1.-.85*held_);
}
`;

// Twelve lines of the field reach from the star to the planet. They are tuned:
// each belongs to a band of the music, swings with it, and carries the light of a
// note across. At their far end the crust takes it in.
export function harp(w, star, moons) {
  const strands = 5,
    code = star + eggGLSL + moonGLSL + harpGLSL(moons);
  sheet(
    w,
    12 * strands,
    240,
    1,
    /* glsl */ `
    int line=idx/${strands};
    float f=mod(id,${strands}.)-2.,lane=float(line);
    float k,draped,held=pow(outOf(lane),2.2);
    vec3 tangent;
    p=harpPoint(line,f,st.x,k,tangent,draped);
    vec3 across=normalize(cross(p-cameraPosition,tangent));
    float loud=beat(line);
    // A loose end comes to a point.
    float taper=1.-.92*smoothstep(.8,1.,st.x)*smoothstep(0.,.06,1.-held);
    float width=(f==0.?.021:.012)*(1.+.7*loud);
    p+=across*(st.y-.5)*width*2.4*taper;
    float note=fract(.31*swift+lane*.618);
    float spark=bell(13.*(k-note*1.3+.12))*(.25+1.3*loud);
    paint=mix(mix(dye[1],dye[2],.35+.5*loud+.3*spark),vec3(1.),sat(.25*spark+.15*draped));
    alpha=(f==0.?.8:.2)*(.55+1.3*loud)+(f==0.?1.:.3)*spark;
    // The lines let go when the shell breaks, and take hold of the next one.
    alpha*=(1.-.4*k)*taper*smoothstep(0.,.05,k)*smoothstep(0.,.02,held);
  `,
    {
      code,
      order: 2,
      material: additive,
      fragment: 'float d=2.*(st.y-.5);gl_FragColor=vec4(paint,alpha*(bell(4.2*d)+.22*bell(1.7*d)));',
    },
  );
  // A spark rides the end that lets go, and the one that takes hold.
  scatter(
    w,
    12,
    /* glsl */ `
    float k,draped,held=pow(outOf(id),2.2);
    vec3 tangent;
    p=harpPoint(idx,0.,1.,k,tangent,draped);
    // Small, no two alike, and spent before the line is home.
    float own=fract(id*.618+.3);
    float live=grip.y>.5?smoothstep(0.,.08,1.-held):(held<.999?1.:exp(-9.*grip.z));
    alpha=live*smoothstep(.2+.3*own,.75,held)*(.35+.65*own);
    size=(.016+.03*own*own)*(1.+.6*beat(idx));
    paint=mix(dye[2],vec3(1.),.6)*1.4;
    if(alpha<=.001){p=vec3(0.,0.,99.);size=0.;}
  `,
    { code, order: 3 },
  );
}

export const crust = /* glsl */ `
vec3 seed(vec3 c){
  return vec3(hash21(c.xy+c.z*7.3+salt),hash21(c.yz+c.x*5.1+salt),hash21(c.zx+c.y*3.7+salt));
}
// Distance to the nearest border between plates, and a number for the plate.
vec2 plates(vec3 q){
  vec3 cell=floor(q),near=vec3(0.);
  float best=9.;
  for(int i=0;i<27;i++){
    vec3 o=vec3(ivec3(i%3,(i/3)%3,i/9))-1.;
    vec3 v=cell+o+.12+.76*seed(cell+o)-q;
    float d=dot(v,v);
    if(d<best){best=d;near=v;}
  }
  float edge=9.;
  for(int i=0;i<27;i++){
    vec3 o=vec3(ivec3(i%3,(i/3)%3,i/9))-1.;
    vec3 v=cell+o+.12+.76*seed(cell+o)-q;
    vec3 between=v-near;
    float l=dot(between,between);
    if(l>.0001)edge=min(edge,dot(.5*(v+near),between)*inversesqrt(l));
  }
  return vec2(edge,hash21(near.xy+q.xy+near.z+q.z));
}
`;

// Dark rock with a fire inside. Cracks begin where the lines arrive.
export function planet(w, star) {
  batch(
    w,
    new T.SphereGeometry(1, 72, 48),
    1,
    /* glsl */ `
    // Not quite a ball: a little longer, and narrower at one end.
    float y=p.y;
    p*=vec3(vec2(1.-.13*y),1.-.13*y).xzy;
    p.y=y*1.17;
    body=p;
    float shake=shell.y*(.05+.05*punch.x);
    p.xy=turn(.32*stellar.x+shake*sin(31.*clock)+.05*sin(.4*swift))*p.xy;
    p+=shake*.35*vec3(sin(43.*clock),sin(37.*clock+1.),0.);
    p=shell.z>0.?vec3(0.,0.,99.):egg.xyz+p*egg.w;
  `,
    {
      material: { side: T.FrontSide },
      code: star + eggGLSL + 'varying vec3 body;',
      fragmentCode: star + eggGLSL + crust + 'varying vec3 body;',
      fragment: /* glsl */ `
      vec3 n=normalize(at-egg.xyz),v=normalize(cameraPosition-at),l=normalize(primary()-at);
      vec3 q=body;
      q.xz=turn(.05*swift)*q.xz;
      vec3 wobble=vec3(fbm(q.xy*3.1+salt),fbm(q.yz*3.1-salt),fbm(q.zx*3.1+4.))-.5;
      vec2 k=plates(q*2.35+.55*wobble);
      vec2 fine=plates(q*5.3+.8*wobble+3.);
      // Heat enters on the side of the star.
      float reach=dot(normalize(body),vec3(-stellar.x,.1,.25))*.5+.5;
      float grown=smoothstep(-.12,.16,shell.x*1.34-(1.-reach)-.32*k.y);
      float more=smoothstep(-.1,.2,shell.x*1.2-(1.-reach)-.5*fine.y-.24);
      float fw=max(.004,fwidth(k.x));
      float open_=mix(.003,.034,shell.x*shell.x)*(1.+.9*punch.x+1.4*shell.y);
      float line=grown*smoothstep(open_+fw,open_-fw,k.x)*min(1.,open_/fw+.35);
      float hair=more*smoothstep(.022+fw,.012,fine.x)*.55;
      float glow=grown*exp(-k.x*17.)*(.35+.65*shell.x);
      float rough=fbm(q.xy*7.+q.z*5.)+.35*noise(q.yz*31.);
      float day=sat(dot(n,l)*1.1+.12);
      float relief=.6+.8*smoothstep(0.,.1,k.x)*rough;
      vec3 stone=mix(vec3(.05,.045,.075),vec3(.34,.27,.29),rough)*relief;
      vec3 c=stone*(vec3(.02,.024,.045)+mix(dye[1],dye[2],.5)*day*.85);
      float limb=pow(sat(1.-dot(n,v)),3.);
      c+=mix(dye[1],dye[2],.6)*limb*(.1+.75*day);
      float beatIn=.72+.38*mass.x+.5*punch.x;
      vec3 fire=mix(ember[1],ember[0],.55*line);
      c+=fire*glow*.75*beatIn;
      c=mix(c,(fire*1.15+ember[0]*.35)*beatIn,sat(max(line,hair)));
      c+=fire*shell.y*.45*smoothstep(.0,1.,rough);
      // Fresh from the fire it is still all light.
      c=mix(c,(ember[0]*1.1+.35)*(.6+.5*rough),flight.x);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Light leaks from the cracks, and at the end it stands out in beams.
  scatter(
    w,
    46,
    /* glsl */ `
    float hot=fract(id*.618),lag=fract(id*.7548);
    bool halo=id<2.;
    // It breaks open, and the light wells up out of it.
    float broken=step(.001,shell.z),well=broken*smoothstep(0.,.45,shell.w);
    // The rays do not go out: they leave, light that travels off past the frame.
    float force=shell.w<2.6?shell.y:0.,thrown=shell.w*(4.5+3.5*lag)+1.5*sq(shell.w);
    if(force<=.001&&!halo){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else if(halo){
      p=egg.xyz;
      size=egg.w*(id<1.?1.75:3.4)*(1.+.9*exp(-1.8*shell.w)*well);
      paint=ember[1];
      alpha=(id<1.?.34:.12)*mix(mix(shell.x*shell.x,1.,broken)*(.5+.5*mass.x),2.2*exp(-1.6*shell.w),well);
    }else{
      float a=tau*hot+.25*sin(clock*.7+id);
      vec3 out_=vec3(cos(a),sin(a),.2);
      float long_=(.5+1.5*lag)*force*(.7+.5*punch.x);
      p=egg.xyz+out_*(egg.w*.8+long_*.5+thrown*broken);
      size=long_*.5;
      shape=vec2(1.,.045+.05*lag);
      angle=a;
      alpha=.38*force;
      paint=mix(ember[0],ember[1],.35);
    }
  `,
    {
      code: star + eggGLSL,
      order: 3,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*(exp(-r2*4.2)-.015));',
    },
  );
}
