import { studio, sheet, scatter, backdrop } from './stage.js';
import { dreamGLSL, figures, omens } from './dream.js';

// Set pieces face the viewer wherever the camera has wandered to.
const facing = /* glsl */ `
  vec3 facing(vec2 q,float near){
    vec3 across=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 upward=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    vec3 back=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    return across*q.x+upward*q.y+back*near;
  }
`;

// The golden angle spaces the blades on a continuous spiral. Each grows
// from a bud, opens, curls back and shrinks before returning to the center.
export function bloom(models, seed) {
  const w = studio(models, seed, 'bloom', { bloom: 0.128, exposure: 0.91 });
  w.palette(
    [0xd32aa4, 0x5327ca, 0xffc927],
    [0xf31e51, 0x72154f, 0xff9f34],
    [0x0fd4ce, 0x3923c5, 0xff619d],
    [0xff852f, 0xaa1674, 0xe9ff67],
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float r=length(xy);
      float a=atan(xy.y,xy.x);
      float wave=.56+.41*sin(a*13.+2.62*r-.22*swift);
      float veil=bell(2.11*(r-.67))*(.38+.55*wave);
      return vec3(.003,.001,.017)+dye[1]*.174*veil+dye[0]*.024*bell(r-.7);
    }
  `,
  );
  const extras = 'varying float wave,edgeLight;varying vec2 eyespot;uniform vec4 omen;';
  sheet(
    w,
    233,
    17,
    12,
    `
    float age=fract(u+.029*swift);
    float start=smoothstep(.0,.082,age);
    float end=1.-smoothstep(.868,1.,age);
    float x=st.x,y=st.y*2.-1.;
    float q=sqrt(age);
    float a=id*2.3999632+.187*swift+.39*movement.y+.51*wash.y*q;
    float vol=beat(idx);
    float roll=7.41*age-.83*swift+.47*movement.x+.22*E.y;
    wave=bell(2.83*sin(roll));
    float hinge=1.34-1.81*age+.36*cos(roll)+.16*D.w+.28*wash.w;
    // The outer blades lead. The response unfolds along each hinge
    // and narrows to a twist at the tip instead of lifting the hub.
    // Newly shed petals are already invisible. Let the first fully
    // open row catch the note, with the tip answering the hinge.
    float lag=.59*max(0.,.88-age);
    vec3 openBud=vec3(partAt(0.,lag+.31*x,a/tau),
      partAt(1.,lag+.39*(1.-x),a/tau),partAt(2.,lag+.38*x,a/tau));
    hinge+=.30*openBud.x+.18*vol+.39*wave*punch.x+.12*A.z;
    float lengthScale=(.47+.69*q+.17*B.y)*start*end;
    float span=pow(max(.0,sin(pi*x)),.717)*(.16+.22*q+.063*C.y)*start*end;
    float curve=sin(3.7*x+.42*A.x)*.223+.15*x*B.z;
    curve+=.46*openBud.y*x*x;
    float r=2.09*q+.048*A.y+x*lengthScale*cos(hinge-curve);
    float width=(y+.42*x*movement.z+.19*punch.y*inflect.x)*span;
    float z=.51-1.17*age+x*lengthScale*sin(hinge-curve);
    z+=span*(.61*openBud.z*y+.49*y*y+.17*y*D.z+.23*abs(y)-.064*abs(sin(y*17.)));
    float fold=.16*cos(y*5.7+x*2.1)+.33*A.x;
    p=vec3(turn(a)*vec2(r,width),z);
    float tint=.43+.34*sin(5.4*age-.32*swift+.61*B.z)+.29*F.z+.12*vol;
    edgeLight=.19+.22*C.z+.23*F.w+.12*fold;
    paint=ramp(tint);
    alpha=.59+.34*E.x+.29*wave*vol;
    // How far this petal has turned into a peacock's feather. The change
    // runs from the heart of the flower to its rim.
    float feather=smoothstep(.12,.3,age)*sat(2.4*omen.x-1.4*age);
    eyespot=vec2(feather,.24+.2*q);
    paint*=1.-.42*feather*(1.-x);
  `,
    {
      code: extras,
      fragmentCode: extras,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    vec3 eye=normalize(cameraPosition-at);
    float x=st.x,y=abs(st.y*2.-1.);
    float vein=bell(y*24.);
    float rim=smoothstep(.888,.996,y);
    float tip=smoothstep(.69,1.,x);
    float silk=.47+.48*cos(36.*y-7.42*x);
    float light=sat(dot(n,normalize(vec3(.61,.52,.47))));
    float sheen=pow(sat(dot(n,normalize(eye+vec3(.64,.74,.23)))),18.);
    float thin=sq(1.-sat(dot(eye,n)));
    vec3 tint=mix(paint,dye[2],sat(tip*(.61+.36*wave)+.133*silk+.34*vein));
    float body=(.19+.72*light+.14*silk+.15*wave+.53*thin)*(.42+.7*x)*alpha;
    vec3 color=tint*body;
    color+=dye[2]*(.48*vein+.63*rim+.34*tip)*(.36+edgeLight+.42*wave*lightLevel.w);
    color+=vec3(1.,.76,.61)*(.23*sheen+.38*rim*wave*lightLevel.z);
    if(eyespot.x>0.){
      float side=st.y*2.-1.;
      vec2 e=vec2((x-.7)*4.1,side*pow(max(0.,sin(pi*x)),.717)*1.3);
      float r=length(e*vec2(1.,1.08)), heart=length(e-vec2(-.2,0.));
      float iris=1.-smoothstep(.92,.99,r);
      vec3 look=mix(dye[2]*1.25,dye[0]*.95+.08,1.-smoothstep(.74,.8,r));
      look=mix(look,mix(dye[1],vec3(.05,.45,.8),.4)*.9,1.-smoothstep(.5,.56,heart));
      look=mix(look,vec3(.012,.006,.04),1.-smoothstep(.27,.33,heart));
      look*=.55+.5*light+.5*sheen+.35*mass.x;
      color=mix(color,look,iris*eyespot.x);
    }
    gl_FragColor=vec4(color,1.);
  `,
    },
  );
  scatter(
    w,
    904,
    `
    float age=fract(u+.093*swift);
    float a=2.39996*id+.187*swift+age*.49*C.z;
    float r=2.91*pow(age,1.47)+.17*age*E.x+.082*D.y;
    p=vec3(turn(a)*vec2(r,0.),.73+.49*sin(age*pi)+.26*B.x+.41*age*F.z);
    paint=mix(dye[2],dye[0],age)+.17;
    size=(.053+.046*lightBand(idx)+.015*A.z)*(1.-.62*age);
    alpha=falloff(age)*(.213+.41*lightLevel.z+.21*B.w);
  `,
  );
  peacock(w);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      a = t * 0.116 + 0.63 * v[4];
    const r = 7.86 + 0.79 * v[6] + 0.74 * Math.sin(0.14 * t);
    const tilt = 0.57 * Math.sin(0.17 * t + 0.72 * v[5]);
    w.view(
      [r * Math.sin(tilt) * Math.cos(a), r * Math.sin(tilt) * Math.sin(a), r * Math.cos(tilt)],
      [0.27 * v[7], 0.34 * v[8], 0.14],
      44,
      1.08,
    );
  });
  w.hero = () => ({ at: [0, 0, 0], radius: 2.55, turn: 0.187 * w.time });
  return w;
}

// Every petal grows an eye, and the flower turns out to be the fan of a
// peacock. The bird itself gathers out of the pollen: first its shadow, so it
// stands clear of the petals, then its light.
function peacock(w) {
  figures(w, ['strutter']);
  omens(w, { rest: 34, first: 15, rise: 2.4, hold: 8, fall: 2.6 });
  const bird = /* glsl */ `
    vec2 posture(vec2 q){
      // It struts: the neck draws an s, the head stays level, the crest shakes.
      float neck=smoothstep(-.1,.55,q.y);
      q.x+=neck*(.05*sin(1.5*clock)+.05*punch.x)+.03*sin(1.5*clock+2.4*q.y);
      q.x+=.012*smoothstep(.74,.95,q.y)*sin(23.*clock+7.*q.x);
      q.y+=.02*sin(3.*clock)*smoothstep(-.9,-.6,q.y);
      return q;
    }
  `;
  const code = facing + dreamGLSL + bird;
  scatter(
    w,
    2600,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=posture(dream(0,latent(0,id*3.,.1*clock)));
      p=vec3(0.,0.,.4)+facing(1.42*q-vec2(0.,.42),1.45);
      // Its own deep colour, lit from above like a satin waistcoat.
      size=.1;
      paint=mix(dye[1],vec3(.02,.2,.55),.45)*(.1+.26*smoothstep(-.8,.7,q.y)+.1*bell(3.*q.x+.9));
      alpha=.5*smoothstep(.25,.9,omen.x)*step(q.y,.76);
    }
  `,
    {
      glow: false,
      order: 6,
      code,
      points: true,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-3.4*r2)*step(r2,1.));',
    },
  );
  scatter(
    w,
    7200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float key=fract(id*.61803), lag=.4*fract(id*.7548);
      float here=smoothstep(lag,lag+.58,omen.x);
      vec2 raw=dream(0,latent(0,id,.5*clock));
      float crest=step(.77,raw.y);
      if(crest>0.){
        // The generator gives the crest as one cloud. Comb it into five plumes.
        float plume=mod(id,5.)-2., up=min(1.,1.7*fract(id*.7548));
        raw=mix(vec2(.02,.72),vec2(.02+.125*plume,1.-.022*plume*plume),up)
          +step(1.,up)*.038*sqrt(key)*vec2(cos(id),sin(id));
      }
      vec2 q=posture(raw);
      vec3 seat=vec3(0.,0.,.4)+facing(1.42*q-vec2(0.,.42),1.5+.04*sin(id));
      // Pollen climbs its own spiral on the way in and out.
      float a=2.39996*id+.6*clock+4.*(1.-here), r=.3+2.6*key;
      vec3 dust=vec3(turn(a)*vec2(r,0.),.9+.5*sin(id));
      p=mix(dust,seat,here);
      float glow=bell(2.4*sin(3.*raw.y-2.4*clock+raw.x));
      size=(.018+.014*key*key)*(1.+.4*glow+.2*crest)*(1.+1.2*glintHit.w);
      paint=mix(mix(dye[1],vec3(.1,.75,.95),.55)*(.7+.6*glow)+.08,dye[2]*1.15,max(crest,.8*smoothstep(-.6,-.8,raw.y)+.5*step(.8,key)));
      paint+=.18*step(.93,key);
      alpha=min(1.,2.*omen.x)*(.7+.3*sin(id+5.*clock));
    }
  `,
    { points: true, order: 8, code },
  );
}
