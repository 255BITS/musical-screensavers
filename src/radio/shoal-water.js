import * as T from 'three';
import { backdrop, batch, scatter, sheet } from './stage.js';

// Height of the sea, and of its floor.
export const SEA = 2.6,
  FLOOR = -4.5;
const { sin, exp, abs } = Math;

// The picture is cut at the plane z = 0: over the line of the water we look
// through air, under it through the sea. Whatever stands behind the plane is
// colored by the place where our line of sight goes through it.
export const seaGLSL = /* glsl */ `
uniform float stream,night,mood,sunX;
uniform vec3 orb; // sun or moon on the picture: where, and how large
uniform vec4 swash[3]; // splashes: place, age, strength
const vec3 sun=vec3(-.36,.83,.42);
float surf(float x){
  float y=${SEA.toFixed(1)}+.075*sin(.8*x-1.1*clock)+.04*sin(2.1*x+1.7*clock)+.018*sin(5.3*x-2.3*clock);
  for(int i=0;i<3;i++){
    vec4 s=swash[i];
    float d=abs(x-s.x)-2.4*s.y;
    y+=s.z*exp(-.75*s.y)*(.34*exp(-1.4*d*d)-.2*exp(-1.4*sq(d+1.3)));
  }
  // The pull of the ball under the boat, and its burst.
  return y+swash[0].w*exp(-.12*x*x);
}
vec2 cutAt(vec3 ray){return (cameraPosition+ray*(cameraPosition.z/max(.2,-ray.z))).xy;}
float wet(vec3 ray){vec2 q=cutAt(ray);return smoothstep(.02,-.02,q.y-surf(q.x));}
vec3 horizonColor(){
  return mix(mix(vec3(1.25,.5,.16),mix(vec3(1.2,.42,.3),vec3(1.25,.66,.2),sat(mood-1.)),sat(mood)),vec3(.05,.13,.25),night)
    +vec3(.09,-.05,.1)*4.*night*(1.-night);
}
vec3 deep(vec3 ray){
  vec2 q=cutAt(ray);
  float t=(${SEA.toFixed(1)}-q.y)/7.4;
  vec3 c=mix(vec3(.015,.3,.37),vec3(.005,.12,.23),smoothstep(0.,.4,t));
  c=mix(c,vec3(.002,.03,.085),smoothstep(.3,.95,t));
  float glow=exp(-.055*sq(q.x-1.2*sunX))*exp(-2.2*max(0.,t));
  c+=mix(vec3(.42,.34,.16),vec3(.3,.5,.38),sat(1.4*t))*glow;
  return mix(c,c*vec3(.2,.24,.42)+vec3(.0,.006,.016),night);
}
float ripples(vec3 p){
  vec2 q=p.xz*1.1+p.y*vec2(.5,.7)+vec2(.3*stream,0.);
  q+=.5*sin(q.yx*1.7+.8*clock)+.3*sin(q.yx*3.1-1.1*clock);
  return pow(1.-abs(sin(q.x*1.3+sin(q.y*1.1+.6*clock))),5.);
}
`;
// For fragments: a skin in the light of the place where it is.
export const litGLSL = /* glsl */ `
vec3 lit(vec3 skin,vec3 n,vec3 p,float gloss){
  vec3 ray=p-cameraPosition,v=-normalize(ray);
  float under=wet(ray);
  // Seen from above, the sea behind the cut hides what is in it.
  if(under<.5&&p.z<-.05&&p.y<surf(p.x)-.03)discard;
  float rim=pow(1.-sat(dot(n,v)),3.);
  vec3 c=vec3(0.);
  if(under>0.){
    float day=sat(dot(n,sun)*.8+.2),net=ripples(p)*smoothstep(-.1,.7,n.y);
    vec3 light=mix(vec3(1.35,1.22,.98),vec3(.24,.42,.68),night);
    c=skin*(mix(vec3(.1,.19,.27),vec3(.03,.06,.13),night)*(.8+.5*n.y)+light*day*(.72+.95*net));
    c+=mix(vec3(.1,.45,.6),vec3(.05,.2,.36),night)*rim*(.3+.4*sat(n.y+.4));
    c+=gloss*light*pow(sat(dot(n,normalize(v+sun))),36.);
    c=mix(deep(ray),c,exp(-pow(length(ray)/22.,2.4)));
  }
  if(under<1.){
    // Low light from behind, and the bright sky before it.
    vec3 warm=horizonColor(),key=normalize(vec3(-.5*sign(sunX),.55,.62));
    vec3 d=skin*(mix(vec3(.3,.32,.42),vec3(.05,.08,.15),night)*(.75+.4*n.y)
      +mix(vec3(1.15,.86,.62),vec3(.24,.34,.5),night)*sat(dot(n,key)*.85+.15));
    d+=warm*(.25+.6*skin)*rim*1.1;
    d+=gloss*warm*pow(sat(dot(n,normalize(v+key))),30.);
    c=mix(d,c,under);
  }
  return c;
}
`;
export function surfAt(x, t, swash) {
  let y = SEA + 0.075 * sin(0.8 * x - 1.1 * t) + 0.04 * sin(2.1 * x + 1.7 * t);
  for (const { x: at, y: age, z: strong } of swash) {
    const d = abs(x - at) - 2.4 * age;
    y += strong * exp(-0.75 * age) * (0.34 * exp(-1.4 * d * d) - 0.2 * exp(-1.4 * (d + 1.3) ** 2));
  }
  return y + swash[0].w * exp(-0.12 * x * x);
}

const floorGLSL = /* glsl */ `
${seaGLSL}
float ground(vec2 p){
  return ${FLOOR.toFixed(1)}+.7*noise(p*.21+salt)+.22*noise(p*.6)+1.5*smoothstep(6.,17.,abs(p.x))*(.6+.8*noise(p*.3+7.))+.045*max(0.,-p.y-6.);
}
`;
const litFloor = floorGLSL + litGLSL;

export function water(w) {
  backdrop(
    w,
    /* glsl */ `
    ${seaGLSL}
    vec3 below(vec3 ray,vec2 p,vec2 q){
      vec3 c=deep(ray);
      // Shafts from where the sun stands over the water.
      vec2 from=q-vec2(1.2*sunX,${(SEA + 3.4).toFixed(1)});
      float a=atan(from.x,-from.y),r=length(from)*.075;
      float s=noise(vec2(a*7.+.05*clock,.21*clock))*noise(vec2(a*19.+4.,.37*clock+9.));
      c+=mix(vec3(.5,.66,.5),vec3(.07,.15,.26),night)*s*exp(-1.6*r)*(1.5+.8*mass.x);
      if(ray.y>.01&&cameraPosition.y<${SEA.toFixed(1)}){
        // The sea from underneath: a bright ceiling that never holds still.
        float far=(${SEA.toFixed(1)}-cameraPosition.y)/ray.y;
        vec2 h=cameraPosition.xz+ray.xz*far;
        float a=noise(h*vec2(.55,.8)+vec2(.35,.2)*clock),b=noise(h*vec2(1.3,2.)+1.8*a-vec2(.5,.35)*clock);
        float crest=pow(1.-abs(2.*b-1.),5.)*(.35+a);
        vec3 roof=mix(vec3(.03,.46,.5),vec3(.012,.1,.22),night)*(.5+.9*a);
        float lamp=exp(-.09*sq(h.x-1.2*sunX))*exp(-.0025*h.y*h.y);
        roof+=mix(vec3(1.,1.02,.78),vec3(.24,.42,.6),night)*(crest*(.45+.9*lamp)+.3*lamp)*(1.+.5*mass.x);
        c=mix(c,roof,exp(-far*.045)*smoothstep(.01,.14,ray.y));
      }
      // Reefs in the distance.
      for(int i=0;i<3;i++){
        float k=float(i),x=p.x*(1.9-.35*k)+stream*(.02+.02*k)+7.*k+salt;
        float top=-.255-.035*k+.3*(noise(vec2(x*1.3,k))-.45)+.1*(noise(vec2(x*4.1,k+4.))-.3)+.035*noise(vec2(x*15.,k))-.2*max(0.,cameraPosition.y-2.9);
        float land=smoothstep(.012,-.012,p.y-top);
        vec3 rock=mix(c*.86,vec3(.004,.05,.085)*(1.-.75*night),.25+.2*k);
        rock*=1.+.8*smoothstep(-.12,0.,p.y-top)*(.4+.6*noise(vec2(x*9.,p.y*30.)));
        c=mix(c,rock,land);
      }
      return c;
    }
    vec3 above(vec3 ray,vec2 p){
      vec3 warm=horizonColor();
      vec3 high=mix(mix(vec3(.16,.12,.36),mix(vec3(.2,.09,.3),vec3(.02,.19,.5),sat(mood-1.)),sat(mood)),vec3(.004,.012,.05),night);
      float y=p.y/.3,sx=p.x-orb.x;
      if(p.y<.0){
        // The sea out to the horizon, and the path of the light on it.
        float far=-p.y*34.;
        vec3 c=mix(warm*.8,mix(high,vec3(.02,.12,.17),.6),sat(.45+far*.8));
        float wave=noise(vec2(p.x*70./(.3+far),p.y*620.-1.4*clock));
        c*=.72+.56*wave;
        float path=exp(-sq(sx/(.035+.05*far)))*smoothstep(.36,.75,wave);
        return c+mix(vec3(2.4,1.5,.7),vec3(.5,.7,.95),night)*path;
      }
      vec3 c=mix(warm,mix(warm,high,.62),smoothstep(0.,.45,y));
      c=mix(c,high,smoothstep(.3,1.15,y));
      float r=length(vec2(sx,p.y-orb.y));
      c+=mix(vec3(1.2,.62,.2),vec3(.07,.12,.2),night)*exp(-max(0.,r-orb.z+.035)*11.);
      // Long clouds, lit from underneath.
      vec2 k=vec2(p.x*2.6+.01*clock+salt,p.y*11.);
      float cloud=fbm(k),lower=fbm(k-vec2(0.,.36));
      float thick=smoothstep(.47,.72,cloud)*smoothstep(0.,.3,y);
      vec3 puff=mix(mix(high,warm,.42)*.85,warm*1.35+.05,sat(.5+3.2*(cloud-lower)));
      if(night>0.){
        vec2 g=p*62.,cell=floor(g);
        float star=hash21(cell);
        c+=night*step(.93,star)*smoothstep(.16,.02,length(fract(g)-.5+.3*(hash21(cell+9.)-.5)))*(.5+.5*sin(clock*2.+60.*star))*vec3(.7,.85,1.);
      }
      float disc=smoothstep(orb.z+.001,orb.z-.0015,r);
      vec2 face=(p-orb.xy)/orb.z;
      vec3 sunny=mix(vec3(2.6,1.75,.85),vec3(1.05,1.12,1.1)*(.62+.42*smoothstep(.7,.3,fbm(face*1.7+4.))+.1*noise(face*9.))*(1.-.18*dot(face,face)),night);
      c=mix(c,sunny,disc);
      c=mix(c,puff,.82*thick*(1.-mix(.35,.8,smoothstep(.05,.12,orb.z))*disc));
      // A shore far off.
      float hill=.011+.03*noise(vec2(p.x*7.+salt,2.))*smoothstep(.1,.5,abs(p.x+.1*sunX))+.004*noise(vec2(p.x*60.,3.));
      c=mix(c,mix(warm,high,.62)*.8,smoothstep(.0015,-.0015,p.y-hill));
      return c;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=ray.xy/max(.2,-ray.z),q=cutAt(ray);
      float u=wet(ray);
      return u>=1.?below(ray,p,q):u<=0.?above(ray,p):mix(above(ray,p),below(ray,p,q),u);
    }`,
  );
  seabed(w);
  // The line of the water itself, right before the lens.
  sheet(
    w,
    1,
    220,
    2,
    /* glsl */ `
    float x=44.*(st.x-.5);
    p=vec3(x,surf(x)+.3*(st.y-.5),0.);
  `,
    {
      code: seaGLSL,
      order: 9,
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragmentCode: seaGLSL + 'uniform vec4 fins;',
      fragment: /* glsl */ `
      float v=(st.y-.5)*.3;
      float torn=.018*noise(vec2(at.x*5.-.6*clock,1.))+.01*noise(vec2(at.x*17.+clock,4.));
      float churn=fins.y*exp(-1.1*sq(at.x-fins.x))+fins.w*exp(-1.1*sq(at.x-fins.z));
      for(int i=0;i<3;i++)churn+=swash[i].z*exp(-1.1*swash[i].y)*exp(-.8*sq(abs(at.x-swash[i].x)-2.4*swash[i].y));
      churn=sat(churn);
      vec3 warm=horizonColor();
      vec3 glass=mix(vec3(.75,1.,.95),vec3(.3,.5,.65),night)+.35*warm;
      float edge=bell((v-.004)/.013);
      float shade=smoothstep(-.1,-.01,v)*smoothstep(.02,-.004,v);
      float foam=smoothstep(.02+.13*churn+torn*2.,.0,abs(v))*smoothstep(.62-.4*churn,.95,noise(vec2(at.x*11.-clock,v*34.))+.45*churn);
      vec3 c=mix(vec3(.01,.12,.16)*(1.-.6*night),glass,sat(edge+.25*shade));
      c=mix(c,mix(vec3(1.),vec3(.45,.6,.75),night),foam);
      gl_FragColor=vec4(c,sat(max(.9*edge,.6*shade)+foam*(.25+.75*churn)));
    `,
    },
  );
  // Drops that a splash throws up.
  scatter(
    w,
    900,
    /* glsl */ `
    int k=idx%3;
    vec4 s=swash[k];
    float a=hash21(vec2(id,3.)),b=hash21(vec2(id,8.)),t=s.y-.25*hash21(vec2(id,5.));
    float up=(1.4+5.2*b*b)*sqrt(s.z+.01);
    p=vec3(s.x+(a-.5)*(1.+.9*t*(1.2+up*.25)),0.,.5*(hash21(vec2(id,2.))-.5));
    p.y=${(SEA - 0.05).toFixed(2)}+up*t-2.6*t*t;
    size=(.016+.05*pow(hash21(vec2(id,11.)),4.))*(.6+.5*s.z);
    shape=vec2(1.,1.+.12*abs(up-5.2*t));
    paint=mix(vec3(.9,1.,1.),vec3(.35,.5,.7),night)+.4*horizonColor();
    alpha=.85*step(.01,s.z)*step(0.,t)*smoothstep(${(SEA - 0.1).toFixed(2)},${(SEA + 0.1).toFixed(2)},p.y);
  `,
    {
      code: seaGLSL,
      glow: false,
      order: 10,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint*(.75+.5*st.y),alpha*smoothstep(1.,.5,r2));',
    },
  );
  // What the whale blows.
  scatter(
    w,
    500,
    /* glsl */ `
    float s=fract(.5*swift+id*.618),a=id*2.4,k=hash21(vec2(id,4.));
    p=spout_.xyz+vec3((.2+k)*cos(a)*s*1.5,9.*s*(1.-s)*(.6+.5*k)-.6*s*s,.4*sin(a)*s);
    size=(.018+.03*k*k)*(1.+1.2*s);
    paint=mix(vec3(.85,.97,1.),vec3(.32,.46,.65),night)+.3*horizonColor();
    alpha=.42*spout_.w*smoothstep(0.,.08,s)*smoothstep(1.,.75,s);
  `,
    {
      code: seaGLSL + 'uniform vec4 spout_;',
      glow: false,
      order: 8,
      fragment: 'gl_FragColor=vec4(paint,alpha*smoothstep(1.,.1,dot(st,st)));',
    },
  );
  // Motes in the water.
  scatter(
    w,
    1500,
    /* glsl */ `
    float k=fract(id*.0742+swift*.011+.05*C.y);
    p=vec3(24.*(fract(id*.85192-stream*.06)-.5),${(FLOOR + 0.5).toFixed(1)}+k*6.6,-15.+17.*fract(id*.17361));
    p+=.4*A.xyz+.3*D.xyz;
    size=.012+.03*pow(fract(id*.734),6.);
    paint=mix(vec3(.55,.85,.95),vec3(.2,.75,.95),night);
    alpha=falloff(k)*(.2+.35*lightBand(idx))*smoothstep(-16.,0.,p.z)*smoothstep(1.5,4.,distance(p,cameraPosition))*wet(p-cameraPosition);
  `,
    { code: seaGLSL },
  );
}

function seabed(w) {
  sheet(
    w,
    1,
    110,
    64,
    /* glsl */ `
    float k=st.y*st.y;
    vec2 q=vec2((st.x-.5)*mix(28.,150.,k),3.5-40.*k);
    p=vec3(q.x,ground(q),q.y);
  `,
    {
      code: floorGLSL,
      fragmentCode: litFloor,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      if(n.y<0.)n=-n;
      float d=distance(at,cameraPosition),fine=smoothstep(26.,8.,d);
      vec2 q=at.xz;
      float comb=sin(q.y*7.+1.6*sin(q.x*.9)+3.*noise(q*.8));
      n=normalize(n+fine*vec3(.1*cos(q.x*3.),0.,.34*comb));
      float rock=smoothstep(.5,.75,noise(q*.55+3.)+.25*noise(q*3.));
      vec3 skin=mix(vec3(.62,.5,.32),vec3(.2,.2,.19),.75*rock)*(.8+.3*noise(q*9.)*fine);
      gl_FragColor=vec4(lit(skin,n,at,.03),1.);
    `,
    },
  );
  const varying = 'varying vec3 nrm;';
  // Antlers of coral: a stem, and twigs that leave it half way.
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 7, 1, true),
    540,
    /* glsl */ `
    int bush=idx/18,twig=idx%18;
    float b=float(bush),a=hash21(vec2(b,salt)),side=mod(b,2.)*2.-1.;
    vec2 foot=vec2(side*(3.2+9.*fract(b*.618)),-1.-9.5*fract(b*.4142));
    vec3 root=vec3(foot.x,ground(foot)-.1,foot.y);
    float tall=.7+.9*a,s=p.y+.5;
    float t0=float(twig<6?twig:(twig-6)/2);
    float r0=t0*tau/6.+6.*a;
    vec3 d0=normalize(vec3(.75*cos(r0),1.+.4*sin(5.*r0),.55*sin(r0)));
    vec3 from=root,dir=d0;
    float long_=tall*(.7+.5*hash21(vec2(b,t0))),thick=.085;
    if(twig>=6){
      float over=mod(float(twig),2.)*2.-1.;
      from=root+d0*long_*(.42+.12*over);
      dir=normalize(d0+over*vec3(-.8*sin(r0),.1,.7*cos(r0))+vec3(0.,.3,0.));
      long_*=.62;thick=.058;
    }
    vec3 u0=normalize(cross(dir,vec3(.2,.1,1.))),v0=cross(dir,u0);
    nrm=u0*p.x+v0*p.z;
    p=from+dir*long_*s+nrm*thick*(1.-.45*s);
    p.x+=.02*sin(clock+p.y);
    vec3 hue=a<.34?vec3(.95,.2,.2):a<.67?vec3(.95,.45,.12):vec3(.6,.22,.75);
    paint=mix(hue*.55,mix(hue,vec3(1.,.9,.75),.45),(twig<6?.5:1.)*s);
  `,
    {
      code: floorGLSL + varying,
      fragmentCode: litFloor + varying,
      fragment: 'gl_FragColor=vec4(lit(paint*(.75+.4*noise(at.xy*40.)),normalize(nrm),at,.05),1.);',
    },
  );
  // Brain corals and boulders.
  batch(
    w,
    new T.SphereGeometry(1, 30, 18),
    30,
    /* glsl */ `
    float a=hash21(vec2(id,salt+3.)),side=mod(id,2.)*2.-1.;
    vec2 foot=vec2(side*(3.+10.*fract(id*.7549)),-1.5-11.*fract(id*.5698));
    float r=.35+.75*a*a;
    vec3 q=p;
    float lump=.8+.35*noise(q.xy*2.2+id)+.18*noise(q.zy*4.+id);
    nrm=normalize(q*vec3(1.,1.3,1.));
    p=vec3(foot.x,ground(foot)-.05,foot.y)+r*lump*q*vec3(1.25,.85,1.);
    paint=a>.55?vec3(.75,.55,.2):a>.3?vec3(.3,.55,.4):vec3(.24,.25,.27);
    alpha=a>.3?1.:0.;
  `,
    {
      code: floorGLSL + varying,
      fragmentCode: litFloor + varying,
      fragment: /* glsl */ `
      vec2 q=at.xy*2.2+at.z;
      float maze=smoothstep(.2,.75,abs(sin(13.*noise(q)+5.*noise(q*2.3))));
      float shell=mix(.6+.7*noise(at.xy*5.)*noise(at.zy*11.+3.),.5+.65*maze,alpha);
      gl_FragColor=vec4(lit(paint*shell,normalize(nrm),at,.03),1.);
    `,
    },
  );
  // Sea fans.
  sheet(
    w,
    18,
    10,
    8,
    /* glsl */ `
    float a=hash21(vec2(id,salt+6.)),side=mod(id,2.)*2.-1.;
    vec2 foot=vec2(side*(3.4+8.*fract(id*.618)),-.6-8.*fract(id*.7549));
    float r=(.9+.8*a)*st.y,t=(st.x-.5)*(2.1+.5*a);
    p=vec3(foot.x,ground(foot)-.1,foot.y);
    p+=vec3(r*sin(t)*(1.+.1*sin(clock+id)),r*cos(t),.3*sin(3.*t+id)*st.y+.12*sin(.9*clock+id)*st.y*st.y);
    paint=a>.5?vec3(.7,.12,.45):vec3(.95,.55,.12);
    alpha=id;
  `,
    {
      code: floorGLSL,
      fragmentCode: litFloor,
      fragment: /* glsl */ `
      float r=st.y,t=st.x-.5;
      float edge=.86+.12*noise(vec2(t*9.,alpha));
      vec2 q=vec2(t*r*22.,r*13.)+1.4*vec2(noise(st*7.+alpha),noise(st*7.+alpha+4.));
      float vein=min(abs(fract(q.x)-.5),abs(fract(q.y+.5*floor(q.x))-.5));
      float stem=abs(sin(t*(5.+8.*r)*3.));
      if(r>edge||vein>.17&&stem>.2*(1.2-r))discard;
      gl_FragColor=vec4(lit(paint*(.55+.6*r),normalize(vec3(.2*sin(t*9.),.35,1.)),at,0.),1.);
    `,
    },
  );
  // Weed: a meadow of short blades, and tall ribbons at both sides.
  sheet(
    w,
    460,
    3,
    20,
    /* glsl */ `
    float y=st.y,tall=step(434.,id),k=hash21(vec2(id,salt));
    float width=(.07+.05*k)*(.14+.86*sin(pi*pow(y,.71)))*(1.+1.4*tall);
    vec2 foot=vec2(26.*(fract(id*.3471+.02*E.x)-.5),-12.+12.*fract(id*.18931));
    if(tall>0.)foot=vec2((mod(id,2.)*2.-1.)*(6.6+3.6*fract(id*.618)),-6.5+5.*fract(id*.4142));
    float h=mix((.35+.5*smoothstep(2.,8.,abs(foot.x)))*(1.3+.7*C.x+.5*F.y),4.6+1.6*k,tall);
    h=max(h,.2);
    p=vec3(foot.x,ground(foot)-.1+y*h,foot.y);
    p.y=min(p.y,${(SEA - 0.2).toFixed(1)});
    p.x+=y*(.33*sin(y*(4.6+4.*tall)+swift*.74+foot.y)+.31*C.y)*(1.+.5*tall);
    p.xz+=turn(y*3.+B.w)*vec2(width*(2.*st.x-1.)*(1.+.35*tall*sin(40.*y)),0.);
    vec3 col=mix(k>.88?vec3(.8,.26,.2):vec3(.12,.42,.2),vec3(.42,.36,.08),tall);
    paint=col*(.4+.8*y)*(.75+.5*st.x);
    alpha=y;
  `,
    {
      code: floorGLSL,
      fragmentCode: litFloor,
      fragment: 'gl_FragColor=vec4(lit(paint,normalize(vec3(st.x-.5,.55,.8)),at,.05),1.);',
    },
  );
}
