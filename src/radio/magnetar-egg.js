import * as T from 'three';
import { batch, sheet, scatter, additive } from './stage.js';

export const eggGLSL = /* glsl */ `
uniform vec4 egg,shell,omen,flight;   // flight: x how brightly it burns, y seconds since then
uniform vec3 ember[3];
`;

// Twelve lines of the field reach from the star to the planet. They are tuned:
// each belongs to a band of the music, swings with it, and carries the light of a
// note across. At their far end the crust takes it in.
export function harp(w, star) {
  const strands = 5;
  sheet(
    w,
    12 * strands,
    72,
    1,
    /* glsl */ `
    int line=idx/${strands};
    float f=mod(id,${strands}.)-2.,lane=float(line),k=st.x;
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
    vec3 path=mix(mix(from,middle,k),mix(middle,to,k),k);
    p=path+(side*.8+deep*.6)*swing;
    vec3 tangent=mix(middle-from,to-middle,k);
    vec3 across=normalize(cross(p-cameraPosition,tangent));
    float width=(f==0.?.021:.012)*(1.+.7*loud);
    p+=across*(st.y-.5)*width*2.4;
    float note=fract(.31*swift+lane*.618);
    float spark=bell(13.*(k-note*1.3+.12))*(.25+1.3*loud);
    float held=1.-shell.z;
    paint=mix(mix(dye[1],dye[2],.35+.5*loud+.3*spark),vec3(1.),.25*spark);
    alpha=(f==0.?.8:.2)*(.55+1.3*loud)+(f==0.?1.:.3)*spark;
    // The lines let go when the shell breaks, and take hold of the next one.
    alpha*=held*smoothstep(0.,.05,k)*(1.-.4*k)*smoothstep(.36,.5,egg.w);
  `,
    {
      code: star + eggGLSL,
      order: 2,
      material: additive,
      fragment: 'float d=2.*(st.y-.5);gl_FragColor=vec4(paint,alpha*(bell(4.2*d)+.22*bell(1.7*d)));',
    },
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
    float force=shell.y*(1.-shell.z)+exp(-2.2*shell.w)*step(.001,shell.z);
    if(force<=.001&&!halo){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else if(halo){
      p=egg.xyz;
      size=egg.w*(id<1.?1.75:3.4)*(1.+.9*exp(-1.8*shell.w)*step(.001,shell.z));
      paint=ember[1];
      alpha=(id<1.?.34:.12)*(shell.x*shell.x*(.5+.5*mass.x)*(1.-shell.z)+2.2*exp(-1.6*shell.w)*step(.001,shell.z));
    }else{
      float a=tau*hot+.25*sin(clock*.7+id);
      vec3 out_=vec3(cos(a),sin(a),.2);
      float long_=(.5+1.5*lag)*force*(.7+.5*punch.x);
      p=egg.xyz+out_*(egg.w*.8+long_*.5);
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
  // Pieces of the shell tumble away.
  batch(
    w,
    new T.TetrahedronGeometry(1),
    54,
    /* glsl */ `
    float t=shell.w,hot=fract(id*.618),lag=fract(id*.7548);
    if(shell.z<=0.||t>9.){p=vec3(0.,0.,99.);}
    else{
      float h=1.-2.*u,a=id*2.39996;
      vec3 out_=vec3(sqrt(1.-h*h)*vec2(cos(a),sin(a)),h).xzy;
      p*=vec3(.24,.05,.17)*(.45+.9*lag);
      p.xy=turn(id+t*(1.+2.*hot))*p.xy;
      p.yz=turn(1.7*id+t*(.6+1.6*lag))*p.yz;
      norm_=normalize(p+out_*.02);
      float flown=(1.-exp(-1.5*t))*(.7+1.1*hot)+.13*t;
      p=p*(1.-smoothstep(5.,9.,t))+egg.xyz+out_*(egg.w*.9+flown)-vec3(0.,.02*t*t,0.);
      heat=exp(-t*(.5+.5*lag));
    }
  `,
    {
      code: star + eggGLSL + 'varying vec3 norm_;varying float heat;',
      fragmentCode: star + eggGLSL + 'varying vec3 norm_;varying float heat;',
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
      if(dot(n,v)<0.)n=-n;
      float day=sat(dot(n,normalize(primary()-at)));
      float grain=noise(at.xy*19.);
      vec3 c=mix(vec3(.02,.018,.035),vec3(.5,.4,.42),grain)*(.06+dye[2]*day);
      c+=ember[1]*heat*(.35+.9*grain);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
