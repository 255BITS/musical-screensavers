import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { batch, sheet, scatter, additive } from './stage.js';

const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
// Seconds of the set piece: the shell breaks, the bird reaches the star.
export const broken = 2.9,
  home = 13.2;

// The nearest planet hangs in the field of the star. The song goes down the
// lines and warms it, cracks spread over the crust, and it turns out to be an egg.
// egg = (place, size), shell = (cracks 0..1, tremble, open, seconds since then)
const trail = 24;
export function brood(w, system, still) {
  const { side } = system;
  const egg = (w.uniforms.egg = { value: new T.Vector4() });
  const shell = (w.uniforms.shell = { value: new T.Vector4() });
  const wings = (w.uniforms.wings = { value: new T.Matrix4() });
  const flight = (w.uniforms.flight = { value: new T.Vector4() });
  const phase = 6.28 * w.rng();
  let warm = 0.05 + 0.06 * w.rng(),
    fresh = 1,
    flap = 0,
    count = 0;
  w.simulations.push((dt) => {
    const { omen } = w.uniforms,
      { drive, response } = w.meter;
    const age = omen.value.y;
    if (age < 0) {
      if (count !== omen.value.z) {
        // The next one comes in from the dark, whole and cold.
        count = omen.value.z;
        warm = 0;
        fresh = 0;
      }
      fresh = clamp(fresh + dt / 9);
      warm = Math.min(0.93, warm + dt * (0.008 + 0.03 * drive + 0.02 * response.punch[0]));
    } else warm = mix(warm, 1, -Math.expm1(-dt * 1.4));
    flap += dt * (still ? 2.6 : 4.4) * (1 + 0.4 * response.mass[0]);
  });
  const place = new T.Vector3();
  const wake = (w.uniforms.wake = { value: Array.from({ length: trail }, () => new T.Vector3()) });
  const route = new T.CatmullRomCurve3(Array.from({ length: 8 }, () => new T.Vector3()));
  const ahead = new T.Vector3(),
    up = new T.Vector3(),
    right = new T.Vector3(),
    at = new T.Vector3(),
    next = new T.Vector3(),
    before = new T.Vector3();
  w.updates.push(() => {
    const a = 0.1 * w.time + phase,
      age = w.uniforms.omen.value.y;
    place.set(
      side * (3.2 + 0.26 * Math.cos(a) + 4.5 * (1 - ease(fresh)) ** 2),
      0.34 + 0.3 * Math.sin(a) + 0.35 * system.tilt + 1.4 * (1 - ease(fresh)),
      0.3,
    );
    const tremble = age < 0 ? 0.22 * smooth(0.6, 0.93, warm) : ease(age / 1.2) * (age < broken ? 1 : 0);
    const open = age < 0 ? 0 : clamp((age - broken) / 0.5);
    egg.value.set(place.x, place.y, place.z, 0.52);
    shell.value.set(warm, tremble, open, Math.max(0, age - broken));
    const { points } = route,
      x = side,
      star = -side * system.x;
    points[0].copy(place);
    points[1].set(place.x - 0.15 * x, place.y + 0.55, 1);
    points[2].set(1.9 * x, 1.15, 2.2);
    points[3].set(-0.1 * x, 0.55, 3);
    points[4].set(-2.2 * x, 0.75, 2.1);
    points[5].set(-2.6 * x, 1.7, 0.6);
    points[6].set(-0.8 * x, 2.1, 0.9);
    points[7].set(star + 0.7 * x, system.y + 1.3, 2.1);
    const k = clamp((age - broken) / (home - broken));
    const way = mix(k, k * k, 0.35);
    route.getPoint(way, at);
    route.getPoint(Math.min(1, way + 0.02), next);
    route.getPoint(Math.max(0, way - 0.02), before);
    ahead.subVectors(next, before).normalize();
    // Lean into the turn, and always show us some of the back.
    up.set(0, 1, 0)
      .addScaledVector(before.add(next).addScaledVector(at, -2), 26)
      .add(right.subVectors(w.camera.position, at).normalize().multiplyScalar(0.75));
    right.crossVectors(ahead, up).normalize();
    up.crossVectors(right, ahead);
    wake.value.forEach((v, i) => route.getPoint(Math.max(0, way - 0.011 * i), v));
    wings.value.makeBasis(right, up, ahead).setPosition(at);
    const size = 1.3 * mix(0.2, 1, ease((age - broken) / 1.9)) * (1 - 0.85 * ease((k - 0.9) / 0.1));
    const lit = age < broken ? 0 : ease((age - broken) / 0.4) * (1 - ease((k - 0.95) / 0.05));
    flight.value.set(flap, size, lit, age > home ? age - home : -1);
  });
}

export const eggGLSL = /* glsl */ `
uniform vec4 egg,shell,omen,flight;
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
    alpha*=held*smoothstep(0.,.05,k)*(1.-.4*k)*smoothstep(7.6,5.,abs(egg.x));
  `,
    {
      code: star + eggGLSL,
      order: 2,
      material: additive,
      fragment: 'float d=2.*(st.y-.5);gl_FragColor=vec4(paint,alpha*(bell(4.2*d)+.22*bell(1.7*d)));',
    },
  );
}

const crust = /* glsl */ `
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

// What was inside: a young thing of the same field, all of it lines that begin
// and end in light. It tries its wings, flies once round and goes home to the star.
export function firebird(w, star) {
  const quills = 54,
    coverts = 30,
    plumes = 24,
    crest = 7;
  const wing = 2 * (quills + coverts);
  const code =
    star +
    eggGLSL +
    /* glsl */ `
    uniform mat4 wings;
    // The bird in its own frame: x to the right, y up, z ahead.
    vec3 arm(float j,float a,float b){
      float inner=min(j,.4),outer=max(0.,j-.4);
      return vec3(.05,.05,.16)+vec3(cos(a),sin(a),.38)*inner*1.7+vec3(cos(b),sin(b),-.3)*outer*1.75;
    }
    vec3 feather(float i,float k){
      float beatAt=flight.x;
      if(i<${wing}.){
        float hand=mod(i,2.)<1.?1.:-1.,j=floor(i*.5);
        bool cover=j>=${quills}.;
        j=cover?(j-${quills}.)/${coverts}.*.93:j/${quills - 1}.;
        float a=.2+.66*sin(beatAt),b=a*.55+.62*sin(beatAt-.95)-.06;
        float open_=smoothstep(.25,1.,j);
        // Feathers turn from straight back at the body to straight out at the tip.
        vec3 way=normalize(mix(vec3(.12,0.,-1.),vec3(cos(b),sin(b),-.55),open_*open_*.92));
        float reach=(cover?.5:1.)*mix(.72,1.18,smoothstep(0.,.75,j))*(1.-.3*smoothstep(.85,1.,j));
        float bend=.24*cos(beatAt-1.5-2.*j);
        vec3 q=arm(j,a,b)+way*reach*k+vec3(0.,(cover?.03:0.)-bend*k*k,-.16*k*k*open_);
        q.y+=.015*sin(9.*k-5.*clock+i);
        return q*vec3(hand,1.,1.);
      }
      if(i>=${wing + plumes}.){
        float s=(i-${wing + plumes + (crest - 1) / 2}.)/3.;
        return vec3(s*(.01+.1*k),.2+(.3-.1*s*s)*k-.12*k*k+.012*sin(5.*k-4.*clock+i),.74-(.36+.05*s)*k);
      }
      float s=(i-${wing}.-${(plumes - 1) / 2})/${plumes / 2}.;
      float l=(2.1-.8*s*s)*k;
      return vec3(s*(.04+.6*k*k)+.08*k*sin(4.*k-2.2*clock+i),
        .02+.13*sin(3.1*k-1.7*clock+.25*i)*k-.1*k*k,-.3-l);
    }
  `;
  sheet(
    w,
    wing + plumes + crest,
    26,
    2,
    /* glsl */ `
    if(flight.z<=0.){p=vec3(0.,0.,99.);alpha=0.;}
    else{
      float k=st.x,wide=2.*st.y-1.;
      vec3 now=feather(id,k),then=feather(id,k+.02);
      now=(wings*vec4(now*flight.y,1.)).xyz;
      then=(wings*vec4(then*flight.y,1.)).xyz;
      vec3 across=cross(now-cameraPosition,then-now);
      across*=inversesqrt(max(1.e-14,dot(across,across)));
      bool tail=id>=${wing}.,cover=!tail&&floor(id*.5)>=${quills}.;
      float fat=id>=${wing + plumes}.?.008+.02*smoothstep(.6,.93,k):tail?.012+.06*exp(-90.*(k-.93)*(k-.93)):.052*pow(sin(pi*min(1.,.2+.8*k)),.6);
      p=now+across*wide*fat*flight.y;
      vane=vec4(k,wide,tail?2.:cover?1.:0.,fract(id*.618));
      alpha=flight.z;
      paint=vec3(beat(int(12.*vane.w)));
    }
  `,
    {
      code: code + 'varying vec4 vane;',
      order: 7,
      material: { transparent: true, depthWrite: false },
      fragmentCode: eggGLSL + 'varying vec4 vane;',
      fragment: /* glsl */ `
      float k=vane.x,x=abs(vane.y),run=bell(5.*(fract(k-.9*clock+vane.w)-.5));
      float quill=bell(9.*vane.y);
      // Burning at the root, dark towards the end, with a line of light round it.
      vec3 c=mix(ember[0]*1.05,ember[1],smoothstep(0.,.42,k));
      c=mix(c,ember[2],smoothstep(.4,.95,k));
      if(vane.z==1.)c=mix(c,ember[0],.25);
      c*=.62+.5*quill+.35*run+.5*paint.x-.3*x;
      c+=ember[1]*.55*smoothstep(.62,.95,x)*(1.-k);
      float a=smoothstep(1.,.72,x);
      if(vane.z==2.){
        float far=length(vec2((k-.93)*24.,vane.y*1.1));
        c=mix(c*1.1,mix(ember[2]*.5,ember[0]*1.25,bell(5.5*(far-.62))+bell(4.5*far)),smoothstep(.85,.89,k));
      }else a*=smoothstep(1.,.9,k);
      gl_FragColor=vec4(c,alpha*a*mix(1.,.86,k));
    `,
    },
  );
  // Trunk, neck, head and bill are one spindle, drawn out along z.
  batch(
    w,
    new T.SphereGeometry(1, 28, 56),
    1,
    /* glsl */ `
    if(flight.z<=0.)p=vec3(0.,0.,99.);
    else{
      float k=acos(clamp(p.y,-1.,1.))/pi,z=mix(1.02,-.52,k);
      float around=atan(p.z,p.x);
      float thick=.1*exp(-7.*(z-.04)*(z-.04))+.046*exp(-150.*(z-.74)*(z-.74))+.034*smoothstep(-.52,-.3,z)*smoothstep(.8,.6,z);
      thick+=.014*smoothstep(1.02,.8,z)*smoothstep(.7,.8,z);
      thick*=smoothstep(1.02,.97,z)*smoothstep(-.52,-.4,z);
      float neck=.19*smoothstep(.2,.66,z)-.05*smoothstep(.76,1.,z);
      body=vec3(around,z,0.);
      p=vec3(cos(around)*thick,sin(around)*thick*1.08+neck,z);
      p=(wings*vec4(p*flight.y,1.)).xyz;
    }
    alpha=flight.z;
  `,
    {
      code: code + 'varying vec3 body;',
      order: 8,
      material: { transparent: true, side: T.FrontSide },
      fragmentCode: eggGLSL + 'varying vec3 body;',
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
      float face=abs(dot(n,v)),z=body.y;
      // Down in overlapping rows, each a little lighter at its edge.
      vec2 row=vec2(body.x*3.2+.5*mod(floor(z*30.),2.),z*30.);
      float down=smoothstep(.75,.15,length(fract(row)-vec2(.5,.15)));
      vec3 c=mix(ember[2]*.75,ember[1],sat(.25+.9*face*face));
      c=mix(c,ember[0],(.2+.45*down)*face*face*smoothstep(-.4,.35,z));
      c=mix(c,ember[2],.75*smoothstep(-.12,-.45,z));
      c+=ember[1]*.5*sq(1.-face);
      c=mix(c,ember[2]*.3,smoothstep(.835,.86,z));
      float eye=length(vec2((z-.77)*55.,(sin(body.x)-.3)*2.6));
      c=mix(c,ember[0]*1.1,smoothstep(1.7,1.45,eye));
      c=mix(c,vec3(.01,.005,.02),smoothstep(1.05,.85,eye));
      gl_FragColor=vec4(c*(.9+.2*mass.x),alpha);
    `,
    },
  );
  // A glow in the breast, and sparks that stay a while where they fell.
  scatter(
    w,
    900,
    /* glsl */ `
    float hot=fract(id*.618),lag=fract(id*.7548),g=lag*lag*${trail - 1}.;
    paint=mix(ember[1],ember[0],hot);
    if(flight.z<=0.){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else if(id<2.){
      p=(wings*vec4(0.,.02,.1*flight.y,1.)).xyz;
      size=flight.y*(id<1.?1.1:.2);
      alpha=flight.z*(id<1.?.12:.5);
    }else{
      int i=int(g);
      p=mix(wake[i],wake[min(i+1,${trail - 1})],fract(g));
      float a=id*2.39996,b=acos(1.-2.*fract(id*.5698));
      p+=vec3(sin(b)*cos(a),cos(b)-.6*lag,sin(b)*sin(a))*(.1+.75*lag)*hot*flight.y;
      size=(.012+.03*hot*hot)*(1.-.5*lag);
      alpha=flight.z*(1.-lag)*(.4+.6*sin(id+7.*clock)*sin(id+7.*clock));
    }
  `,
    { code: star + eggGLSL + `uniform mat4 wings;uniform vec3 wake[${trail}];`, order: 6 },
  );
}
