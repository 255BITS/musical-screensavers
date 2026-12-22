import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, batch, backdrop, scatter } from './stage.js';
import { omens } from './dream.js';
import { Tale, ground } from './dahlia-tale.js';

const neighbors = 9,
  each = 96,
  sticks = 24;

const birdGLSL = /* glsl */ `
varying float wave,edgeLight,near_;
varying vec2 eyespot;
uniform vec4 mood;   // eyes, fan, fold, how much of the bird there is
uniform vec4 stir;   // growth of the flower, its turn, the shaking, the garden joining in
uniform vec4 beatAt; // age of the last beat, bow, way walked, portrait
uniform vec4 spine[8];
uniform mat4 stand,skull;
const vec3 blue=vec3(.015,.19,.62);
vec4 along(float s,out vec3 way){
  float k=clamp(s,0.,.9999)*5.;
  int i=int(k);
  float t=k-float(i);
  vec4 a=spine[i],b=spine[i+1],c=spine[i+2],d=spine[i+3];
  way=normalize((.5*(c-a+2.*t*(2.*a-5.*b+4.*c-d)+3.*t*t*(3.*(b-c)+d-a))).xyz+vec3(0.,0.,1e-4));
  vec4 p=b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));
  p.w=max(p.w,.01);
  return p;
}
// From the open fan to a train on the ground.
vec3 folded(vec3 p,float fold,float lay){
  float k=smoothstep(.2,1.,fold)*1.7,c=cos(k),s=sin(k);
  vec3 root=vec3(0.,-.66,.1),v=p-vec3(0.,-.5,0.);
  v=vec3(v.x,v.y*c+v.z*s,v.z*c-v.y*s);
  p=mix(p,v+root,smoothstep(0.,.35,fold));
  float back=max(0.,-p.z-.8);
  p.y-=fold*.05*back*back;
  float low=${ground.toFixed(2)}+.07+lay;
  return vec3(p.x,p.y<low+.4?low+.4*exp((p.y-low)/.4-1.):p.y,p.z);
}
`;
// The light on a petal, whoever wears it.
const silkGLSL = /* glsl */ `
vec3 silk(vec2 st,vec3 at,vec3 paint,float body_){
  vec3 n=normalize(cross(dFdx(at),dFdy(at)));
  vec3 eye=normalize(cameraPosition-at);
  if(dot(n,eye)<0.)n=-n;
  float x=st.x,y=abs(st.y*2.-1.);
  float vein=bell(y*24.);
  float rim=smoothstep(.888,.996,y);
  float tip=smoothstep(.69,1.,x);
  float weave=.47+.48*cos(36.*y-7.42*x);
  float light=sat(dot(n,normalize(vec3(.61,.52,.47))));
  float sheen=pow(sat(dot(n,normalize(eye+vec3(.64,.74,.23)))),18.);
  float thin=sq(1.-sat(dot(eye,n)));
  vec3 tint=mix(paint,dye[2],sat(tip*(.61+.36*wave)+.133*weave+.34*vein)*body_);
  float body=(.19+.72*light+.14*weave+.15*wave+.53*thin)*(.42+.7*x);
  vec3 c=tint*body*.86;
  c+=dye[2]*.84*(.48*vein+.63*rim+.34*tip)*(.36+edgeLight+.42*wave*lightLevel.w)*body_;
  c+=vec3(1.,.76,.61)*(.23*sheen+.38*rim*wave*lightLevel.z);
  if(eyespot.x>0.){
    float side=st.y*2.-1.;
    vec2 e=vec2((x-.7)*4.1,side*pow(max(0.,sin(pi*x)),.717)*1.3);
    float r=length(e*vec2(1.,1.08)),heart=length(e-vec2(-.2,0.));
    float iris=1.-smoothstep(.92,.99,r);
    vec3 look=mix(dye[2]*.95,dye[0]*.8+.05,1.-smoothstep(.74,.8,r));
    look=mix(look,mix(dye[1],vec3(.02,.42,.7),.7)*1.05,1.-smoothstep(.5,.56,heart));
    look=mix(look,vec3(.012,.006,.04),1.-smoothstep(.27,.33,heart));
    float barb=.5+.5*cos(26.*atan(e.y,e.x+1.1)+3.*x);
    look*=(.62+.38*barb)*(.45+.55*light)+.5*sheen+.35*mass.x+.9*wave*eyespot.y;
    c=mix(c,look,iris*eyespot.x);
  }
  return c;
}
`;
// One petal of the flower in slot age, the golden angle from the last.
const petalGLSL = /* glsl */ `
vec3 petal(vec2 st,float id,float age,float turned,float fan,float fold,float eyes,out vec3 shade){
  float start=smoothstep(.0,.082,age);
  float end=1.-smoothstep(.868,1.,age);
  float x=st.x,y=st.y*2.-1.;
  float q=sqrt(age);
  float a=id*2.3999632+turned+.51*wash.y*q*(1.-fan);
  // The fan opens at the bottom, and shuts to a train.
  float side=mod(a-.5*pi+pi,tau)-pi;
  float shut=smoothstep(0.,.75,fold);
  a=.5*pi+side*mix(mix(1.,.62,fan),.09,shut);
  float roll=7.41*age-.83*swift*(1.-.6*fan)+.47*movement.x+.22*E.y;
  wave=bell(2.83*sin(roll));
  float hinge=1.34-1.81*age+.36*cos(roll)*(1.-.6*fan)+.16*D.w+.28*wash.w;
  float lag=.59*max(0.,.88-age);
  vec3 bud=vec3(partAt(0.,lag+.31*x,a/tau),partAt(1.,lag+.39*(1.-x),a/tau),partAt(2.,lag+.38*x,a/tau));
  hinge+=.30*bud.x+.18*beat(idx)+.39*wave*punch.x+.12*A.z;
  hinge=mix(hinge,.25-.4*age+.12*bud.x,fan);
  float lengthScale=(.47+.69*q+.17*B.y)*start*end;
  float span=pow(max(.0,sin(pi*x)),.717)*(.16+.22*q+.063*C.y)*start*end;
  // A train shows fewer feathers, and wider ones.
  span*=mix(1.,step(mod(id,3.),.5)*(1.5+.5*q),shut);
  float curve=(sin(3.7*x+.42*A.x)*.223+.15*x*B.z)*(1.-.5*fan)+.46*bud.y*x*x;
  float r=2.09*q+.048*A.y+x*lengthScale*cos(hinge-curve);
  float width=(y+.42*x*movement.z*(1.-fan)+.19*punch.y*inflect.x)*span;
  float z=.51-1.17*age+x*lengthScale*sin(hinge-curve);
  z+=span*(.61*bud.z*y+.49*y*y+.17*y*D.z+.23*abs(y)-.064*abs(sin(y*17.)));
  z=mix(z,-.05-.75*age+.35*(z-.51+1.17*age),fan);
  // The whole fan shivers, and a beat runs out through it.
  float ripple=sin(19.*clock+5.*side+9.*q)*.05*stir.z*fan*q*(1.-fold);
  float front=bell(3.*(r-5.5*beatAt.x+.4))*exp(-1.3*beatAt.x);
  z+=ripple+.35*front*fan*(1.-fold);
  r*=mix(1.,1.3,fan)*mix(1.,1.62,shut);
  vec3 p=vec3(turn(a)*vec2(r,width),z);
  // The train hangs over the back like a cloak.
  float drape=shut*side*.42,girth=.44+.2*smoothstep(0.,2.5,r);
  p.xz=turn(drape)*(p.xz+vec2(0.,girth))-vec2(0.,girth);
  p.y-=.5*fan;
  p=folded(p,fold,.16*(1.-age)+.05*A.w);
  float tint=.43+.34*sin(5.4*age-.32*swift*(1.-fan)+.61*B.z)+.29*F.z+.12*beat(idx);
  edgeLight=.19+.22*C.z+.23*F.w+.02*cos(y*5.7+x*2.1);
  wave=max(wave*(1.-.6*fan),front);
  float feather=smoothstep(.12,.3,age)*sat(2.4*eyes-1.4*age);
  eyespot=vec2(feather,fan);
  shade=ramp(tint)*(1.-.42*feather*(1.-x))*(1.-.5*fan*(1.-smoothstep(.1,.55,age)));
  return p;
}
`;

// A dahlia in a garden at night. Its petals open their eyes, and it was a peacock.
export const bloom = gradual(function* (models, seed) {
  const w = studio(models, seed, 'bloom', { bloom: 0.128, exposure: 0.95 }),
    u = w.uniforms;
  w.palette(
    [0xd32aa4, 0x5327ca, 0xffc927],
    [0xf31e51, 0x72154f, 0xff9f34],
    [0x0fd4ce, 0x3923c5, 0xff619d],
    [0xff852f, 0xaa1674, 0xe9ff67],
  );
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tale = new Tale(w.rng, w.design, still);
  const omen = omens(w, {
    rest: 60,
    first: 34,
    rise: 2,
    hold: 15,
    fall: 2.5,
    ready: () => tale.act === 'fold' || tale.act === 'show',
  });
  u.mood = uniform(new T.Vector4());
  u.stir = uniform(new T.Vector4());
  u.beatAt = uniform(new T.Vector4(9, 0, 0, 0));
  u.spine = uniform(Array.from({ length: 8 }, () => new T.Vector4()));
  u.stand = uniform(new T.Matrix4());
  u.skull = uniform(new T.Matrix4());
  u.rods = uniform(Array.from({ length: sticks }, () => new T.Vector4()));
  backdrop(
    w,
    /* glsl */ `
    uniform vec4 beatAt,mood;
    vec3 sky(vec3 ray,vec2 xy){
      // A hedge in moonlight, wet stone before it.
      vec3 o=cameraPosition;
      float down=(${ground.toFixed(2)}-o.y)/min(-1e-3,ray.y);
      float wall=(-9.5-o.z)/min(-1e-3,ray.z);
      vec3 far=o+ray*wall;
      vec2 q=far.xy*vec2(.55,.7)+vec2(beatAt.z*.55*sign(mood.w+1.),0.);
      float leafy=0.;
      for(int i=0;i<3;i++){
        vec2 g=q*(1.+.5*float(i))+float(i)*7.7,c=floor(g);
        vec2 f=fract(g)-.5+.3*(vec2(hash21(c),hash21(c+9.1))-.5);
        f=turn(6.28*hash21(c+3.3))*f;
        float leaf=smoothstep(.02,-.05,abs(f.y)-.24*(1.-4.*f.x*f.x));
        leafy=max(leafy,leaf*(.35+.4*hash21(c+5.))*(1.-.6*bell(f.y*30.)));
      }
      float glow=bell(.23*length(far.xy-vec2(0.,.4)));
      vec3 hedge=mix(vec3(.004,.007,.014),vec3(.012,.05,.05),leafy)*(.35+1.5*glow);
      hedge+=(dye[1]*.05+dye[0]*.015)*glow*(.8+.6*lightLevel.x);
      if(ray.y>-1e-3||down>wall)return hedge;
      vec3 g=o+ray*down;
      vec2 s=g.xz-vec2(0.,-.4);
      float pool=bell(.24*length(s*vec2(1.,1.3)));
      vec2 slab=vec2(g.x+beatAt.z*1.6,g.z)*vec2(.42,.55);
      slab.x+=.5*mod(floor(slab.y),2.);
      vec2 e=abs(fract(slab)-.5);
      float seam=smoothstep(.5,.46,max(e.x,e.y));
      vec3 stone=mix(vec3(.006,.008,.02),mix(dye[1],dye[0],.35)*.16,pool)*(.55+.45*hash21(floor(slab)+4.))*(.5+.5*seam);
      stone*=.75+.4*noise(g.xz*9.);
      stone*=1.-.7*mood.x*bell(1.1*length(s*vec2(1.,1.5)));
      return mix(stone,hedge,smoothstep(3.,9.,-g.z));
    }
  `,
  );

  const extras = birdGLSL,
    seen = birdGLSL + silkGLSL;
  const sheetOf = (x, y) => new T.PlaneGeometry(1, 1, x, y);
  batch(
    w,
    sheetOf(17, 12),
    233,
    /* glsl */ `
    float age=fract(u+stir.x);
    p=petal(st,id,age,stir.y,mood.y,mood.z,mood.x,paint);
    p=(stand*vec4(p,1.)).xyz;
  `,
    {
      code: extras + petalGLSL,
      fragmentCode: seen,
      fragment: 'gl_FragColor=vec4(silk(st,at,paint,1.)*alpha,1.);',
    },
  );
  yield;

  // Small petals: the heart of the flower, and then breast, back and neck.
  const scales = [];
  for (let k = 0; k < 47; k++) {
    const s = 0.02 + 0.98 * (k / 47) ** 0.86,
      girth = Math.sin(Math.PI * Math.min(1, 0.12 + 0.95 * s)) ** 0.8;
    const many = Math.round(mix(11, 21, girth));
    for (let j = 0; j < many; j++) scales.push(s, ((j + 0.5 * (k % 2)) / many) * 2 * Math.PI, 1 / many, 0);
  }
  // Longer ones lie on the flanks: the wings.
  for (const side of [-1, 1])
    for (let row = 0; row < 4; row++)
      for (let j = 0; j < 11; j++)
        scales.push(
          0.5 - 0.075 * row - 0.012 * j,
          side * (0.95 + 0.115 * j) + Math.PI / 2,
          row,
          side * (j + 1),
        );
  const plumage = sheetOf(5, 6),
    rows = new T.InstancedBufferAttribute(new Float32Array(scales), 4);
  plumage.setAttribute('scale_', rows);
  batch(
    w,
    plumage,
    scales.length / 4,
    /* glsl */ `
    vec3 way;
    float s=scale_.x,x=st.x,y=st.y*2.-1.,wing=step(.5,abs(scale_.w));
    vec4 c=along(s,way);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    float a=scale_.y;
    vec3 n=cos(a)*side+sin(a)*up*(up.y<0.?-1.:1.);
    vec3 b=normalize(cross(way,n));
    float grown=smoothstep(.25,.8,mood.w);
    float run=bell(2.2*(s*3.2-4.*beatAt.x+.3))*exp(-1.1*beatAt.x);
    float width=wing>.5?.17:c.w*tau*scale_.z*.86,tall=wing>.5?.62+.16*scale_.z:.12+.34*c.w;
    tall*=mix(1.15,1.,grown);
    // In the bud the tips come together before us. On the bird they lie down.
    float swing=mix(-1.,1.,grown);
    float open_=mix(.32,.13+.35*run+.12*mass.x*bell(4.*(s-.55)),grown)+.5*sin(pi*grown);
    if(wing>.5){open_=.06+.2*run;tall*=smoothstep(.55,1.,mood.w);width*=smoothstep(.55,1.,mood.w);}
    vec3 d=normalize(-way*swing+n*open_);
    float span=pow(max(0.,sin(pi*min(.98,x*.86+.1))),.8)*width;
    p=c.xyz+n*(c.w+wing*(.05+.02*(3.-scale_.z)))+d*tall*x+b*span*y-n*sq(span*y)*.42/max(.08,c.w)-n*.06*x*x*tall;
    wave=run;
    edgeLight=.12+.2*C.z;
    eyespot=vec2(0.);
    near_=s;
    vec3 petal_=ramp(.3+.5*s+.25*F.z);
    vec3 neck=mix(blue*(.9+.5*A.x),mix(dye[1],vec3(0.,.42,.5),.45),.5+.45*sin(9.*s+2.*n.y));
    neck=mix(neck,mix(blue,vec3(0.,.34,.3),.6),smoothstep(.42,.12,s))*(.55+.45*smoothstep(.1,.4,s));
    paint=mix(petal_,neck*1.35,grown);
    if(wing>.5)paint=mix(dye[2]*.55,dye[0]*.42,mod(scale_.z+abs(scale_.w),2.));
    alpha=grown*(1.-wing);
    p=(stand*vec4(p,1.)).xyz;
  `,
    {
      order: 1,
      code: `${extras}attribute vec4 scale_;`,
      fragmentCode: seen,
      fragment: /* glsl */ `
      vec3 c=silk(st,at,paint,1.-.72*alpha);
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);
      float thin=1.-abs(dot(n,eye));
      // Feathers change color with the angle.
      c+=alpha*(.55*mix(vec3(0.,.5,.42),vec3(.35,.1,.8),sat(1.6*thin))*thin*thin+paint*.4*smoothstep(.75,1.,st.x));
      gl_FragColor=vec4(c,1.);`,
    },
  );
  yield;

  // Other flowers in the hedge. Once in a while they too have eyes.
  const plots = Array.from({ length: neighbors }, (_, i) => {
    const s = w.sample(i % 3);
    return new T.Vector4(
      (i - 4) * 4.1 + 1.1 * s[0],
      [0.9, -1.3, 1.7, -0.7][i % 4] + 0.4 * s[1],
      -6.4 - 1.2 * (i % 2) + 0.4 * s[2],
      0.62 + 0.13 * s[3],
    );
  });
  u.plots = uniform(plots);
  const plotGLSL = /* glsl */ `
    uniform vec4 plots[${neighbors}];
    vec4 plot(int i){
      vec4 o=plots[i];
      o.x=mod(o.x-beatAt.z*1.6+18.45,36.9)-18.45;
      return o;
    }`;
  // Whose head it is: the peacock's, or one of those in the hedge.
  const wearer = /* glsl */ `
    ${plotGLSL}
    float woken(float own){return smoothstep(.15,1.,2.*stir.w-.12*own);}
    vec3 worn(int k,vec3 p){
      near_=1.;
      if(k==0)return (stand*skull*vec4(p,1.)).xyz;
      float own=float(k-1),rise=woken(own),look=.9*sin(.8*clock+own*2.);
      if(rise<.02)return vec3(0.,0.,-90.);
      vec4 o=plot(k-1);
      near_=.8*(1.-smoothstep(13.,18.,abs(o.x)));
      p.xz=turn(-look)*p.xz;
      p=p*1.5*rise+vec3(.1*sin(3.3+clock+own),1.45*rise,.75);
      return p*o.w+o.xyz;
    }`;
  const paintBody = (geometry, n, vertex, fragment, order = 1) =>
    batch(w, geometry, n, vertex, {
      order,
      code: `${extras}${wearer}uniform vec4 rods[${sticks}];`,
      fragmentCode: seen,
      fragment,
    });
  // Under the feathers.
  paintBody(
    new T.CylinderGeometry(1, 1, 1, 18, 40, true),
    1,
    /* glsl */ `
    vec3 way;
    float s=clamp(position.y+.5,0.,1.);
    vec4 c=along(s,way);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    p=c.xyz+(position.x*side+position.z*up)*c.w*.99;
    paint=mix(dye[1]*.05,blue*.12,mood.w);
    p=(stand*vec4(p,1.)).xyz;`,
    'gl_FragColor=vec4(paint,1.);',
  );
  // The head: one egg, drawn out to a beak.
  paintBody(
    new T.SphereGeometry(1, 56, 40),
    1 + neighbors,
    /* glsl */ `
    vec3 d=normalize(position),beak=normalize(vec3(0.,-.12,1.));
    float k=sat(dot(d,beak)),b=pow(k,22.);
    p=d*vec3(.205,.235,.29);
    p.x*=1.-.25*smoothstep(.0,1.,d.z);
    p=mix(p,p*vec3(.8,.75,1.),b)+beak*.4*b-vec3(0.,.085*b*b,0.);
    paint=d;
    alpha=b;
    p=worn(gl_InstanceID,p);`,
    /* glsl */ `
    vec3 d=normalize(paint),n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);
    if(dot(n,eye)<0.)n=-n;
    float light=.25+.8*sat(dot(n,normalize(vec3(.61,.62,.47))))+.25*sat(-n.y),thin=1.-sat(dot(n,eye));
    float side=abs(d.x);
    // Small feathers, a mask of white about the eye, a beak of horn.
    vec2 g=vec2(atan(d.y,d.x)*7.,acos(clamp(d.z,-1.,1.))*9.);
    g.x+=.5*mod(floor(g.y),2.);
    vec2 f=fract(g)-.5;
    float plume=smoothstep(.55,.2,length(f*vec2(1.,.8)+vec2(0.,-.15)));
    vec3 c=mix(blue*.5,mix(blue,vec3(0.,.45,.62),.4)*1.5,plume)*light;
    c+=mix(vec3(0.,.4,.4),vec3(.4,.1,.8),thin)*thin*thin*.8;
    float lane=d.y-.02;
    float about=acos(clamp(dot(vec3(side,d.yz),vec3(.85,.21,.48)),-1.,1.));
    float white=smoothstep(.045,.015,abs(about-.4)-.05)*smoothstep(.36,.46,d.y);
    white=max(white,smoothstep(.05,.0,abs(about-.42)-.11)*smoothstep(.06,-.04,d.y));
    c=mix(c,vec3(.95,.9,.82)*light*1.1,white*step(alpha,.2));
    c=mix(c,vec3(.01,.01,.03),smoothstep(.07,.03,abs(lane-.14*(1.-d.z)))*smoothstep(.1,.3,d.z)*(1.-smoothstep(.1,.2,alpha))*smoothstep(.2,.4,side));
    float gape=smoothstep(.012,.004,abs(dot(d,vec3(0.,1.,.12))+.0))*step(.12,alpha);
    vec3 horn=mix(vec3(.25,.2,.18),vec3(.9,.82,.68),smoothstep(-.4,.5,n.y))*light+.35*pow(sat(dot(reflect(-eye,n),normalize(vec3(.6,.7,.4)))),20.);
    c=mix(c,horn*(1.-.8*gape),smoothstep(.09,.16,alpha));
    gl_FragColor=vec4(c*near_,1.);`,
  );
  paintBody(
    new T.SphereGeometry(1, 20, 14),
    2 + 2 * neighbors,
    /* glsl */ `
    float side=mod(id,2.)*2.-1.;
    vec3 q=normalize(position);
    p=vec3(side*.158,.045,.125)+q*vec3(.05,.056,.056);
    paint=q;alpha=side;
    p=worn(gl_InstanceID/2,p);`,
    /* glsl */ `
    vec3 q=normalize(paint),eye=normalize(cameraPosition-at);
    vec3 axis=normalize(vec3(alpha,.05,.35));
    float a=acos(clamp(dot(q,axis),-1.,1.));
    vec3 c=mix(vec3(.004),mix(vec3(.5,.18,.02),vec3(1.,.55,.1),smoothstep(.5,.9,a)),smoothstep(.56,.62,a));
    c=mix(c,vec3(.01),smoothstep(1.,1.12,a));
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,eye)<0.)n=-n;
    c+=1.5*smoothstep(.93,.97,dot(reflect(-eye,n),normalize(vec3(.5,.75,.45))));
    gl_FragColor=vec4(c*near_,1.);`,
  );
  // The crest: a small fan of petals on stalks.
  batch(
    w,
    sheetOf(6, 4),
    36 * (1 + neighbors),
    /* glsl */ `
    id=mod(id,36.);
    float plume=floor(id/4.)-4.,part_=mod(id,4.),x=st.x,y=st.y*2.-1.;
    float a=plume*.17+.05*sin(3.*clock+plume)+.12*beatAt.y*plume*.4,tall=(.56-.012*plume*plume)*smoothstep(.55,1.,gl_InstanceID<36?mood.w:1.);
    vec3 up=normalize(vec3(sin(a),cos(a),-.42-.35*beatAt.y)),across=normalize(vec3(cos(a),-sin(a),0.));
    vec3 root=vec3(.012*plume,.2,-.03);
    if(part_<.5)p=root+up*tall*x+across*.008*y;
    else{
      float b=(part_-2.)*.55;
      vec3 d=normalize(up*cos(b)+across*sin(b));
      vec3 e=normalize(across*cos(b)-up*sin(b));
      p=root+up*tall*.96+(d*.17*x+e*.055*y*pow(max(0.,sin(pi*x)),.6))*smoothstep(.6,1.,gl_InstanceID<36?mood.w:1.)+vec3(0.,0.,.02*y*y);
    }
    wave=lightLevel.z;edgeLight=.4;eyespot=vec2(0.);
    paint=part_<.5?dye[2]*.5:mix(blue*1.6,dye[0],.25);
    p=worn(gl_InstanceID/36,p);`,
    {
      order: 2,
      code: extras + wearer,
      fragmentCode: seen,
      fragment: 'gl_FragColor=vec4(silk(st,at,paint,.8)*near_,1.);',
    },
  );
  paintBody(
    new T.CylinderGeometry(1, 1, 1, 9, 1, true),
    sticks / 2,
    /* glsl */ `
    int i=gl_InstanceID*2;
    vec3 a=rods[i].xyz,b=rods[i+1].xyz,d=normalize(b-a+vec3(1e-4,0.,0.)),e=normalize(cross(d,vec3(.9,.1,.3))),f=cross(e,d);
    p=mix(a,b,position.y+.5)+(position.x*e+position.z*f)*rods[i].w*(1.-.25*position.y);
    paint=dye[2];
    p=(stand*vec4(p,1.)).xyz;`,
    `vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,cameraPosition-at)<0.)n=-n;
     gl_FragColor=vec4(paint*(.07+.4*sat(dot(n,normalize(vec3(.6,.5,.5))))),1.);`,
  );
  yield;

  batch(
    w,
    sheetOf(7, 4),
    neighbors * each,
    /* glsl */ `
    int k=gl_InstanceID/${each},j=gl_InstanceID%${each};
    vec4 o=plot(k);
    float own=float(k),leaf=step(${each - 8}.,float(j));
    float awake=smoothstep(0.,.8,2.*stir.w-.12*own);
    if(leaf<.5){
      float age=(float(j)+.5)/${each - 8}.;
      age=min(.93,age);
      p=petal(st,float(j),age,own*1.7+.05*swift*(1.-awake),awake,0.,awake,paint);
      p.xy*=1.12;
      vec3 other=mix(dye[int(mod(own,3.))],dye[int(mod(own+1.,3.))],age);
      paint=mix(paint,other,.6);
    }else{
      float a=float(j)*2.4+own,x=st.x,y=st.y*2.-1.;
      p=vec3(turn(a)*vec2(1.7+2.1*x,y*.75*sin(pi*min(.97,x+.06))),-1.-.5*x*x+.2*y*y);
      paint=vec3(.02,.13,.08);wave=0.;edgeLight=-.2;eyespot=vec2(0.);
    }
    alpha=leaf;
    near_=1.-smoothstep(13.,18.,abs(o.x));
    p=p*o.w+o.xyz;`,
    {
      order: 0,
      code: extras + petalGLSL + plotGLSL,
      fragmentCode: seen,
      fragment: 'gl_FragColor=vec4(silk(st,at,paint,1.-.95*alpha)*mix(.34,.75,stir.w)*near_,1.);',
    },
  );
  // Their necks.
  batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 14, 34, true),
    neighbors,
    /* glsl */ `
    vec4 o=plot(gl_InstanceID);
    float own=id,rise=woken(own),s=position.y+.5;
    float r=s<.4?mix(.1,.62,sin(pi*.5*s/.4)):mix(.62,.2,smoothstep(.4,.82,s));
    vec3 c=vec3(.1*sin(3.3*s+clock+own)*smoothstep(.3,.9,s),mix(-1.7,1.5,s),.75);
    p=(c+vec3(position.x*r,0.,position.z*r))*vec3(rise,rise,1.);
    paint=mix(blue,mix(dye[1],dye[0],.4),smoothstep(.4,.05,s));
    alpha=(1.-smoothstep(13.,18.,abs(o.x)))*step(.01,rise);
    st=vec2(position.x,s);
    p=p*o.w+o.xyz;
    if(rise<.01)p=vec3(0.,0.,-90.);`,
    {
      order: 1,
      code: extras + wearer,
      fragmentCode: seen,
      fragment: /* glsl */ `
      vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);if(dot(n,eye)<0.)n=-n;
      float thin=1.-sat(dot(n,eye));
      vec2 g=vec2(st.x*5.,st.y*30.);g.x+=.5*mod(floor(g.y),2.);
      float plume=smoothstep(.6,.25,length(fract(g)-.5));
      vec3 c=paint*(.2+.8*sat(dot(n,normalize(vec3(.6,.5,.5)))))*(.6+.6*plume)+.3*vec3(0.,.4,.5)*thin*thin;
      gl_FragColor=vec4(c*.8*alpha,1.);`,
    },
  );
  yield;
  scatter(
    w,
    500,
    `
    float age=fract(u+.093*swift);
    float a=2.39996*id+.187*swift+age*.49*C.z;
    float r=2.91*pow(age,1.47)+.17*age*E.x+.082*D.y;
    p=vec3(turn(a)*vec2(r,0.),.73+.49*sin(age*pi)+.26*B.x+.41*age*F.z);
    paint=mix(dye[2],dye[0],age)+.17;
    size=(.04+.04*lightBand(idx)+.012*A.z)*(1.-.62*age);
    alpha=falloff(age)*(.213+.41*lightLevel.z+.21*B.w)*(1.-mood.w);
  `,
    { code: 'uniform vec4 mood;' },
  );

  let bed = 0,
    waited = 9,
    last = 0,
    turned = 0;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response,
      hit = Math.max(0, punch[0] - bed);
    bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
    waited += dt;
    const beat = hit > 0.12 && waited > (still ? 1.4 : 0.36);
    if (beat) waited = 0;
    tale.step(dt, { hit, beat, rare: omen.value.x });
  });
  const Z = new T.Vector3(),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    head = new T.Vector3();
  w.updates.push(() => {
    const t = w.time,
      dt = Math.max(0, Math.min(0.1, t - last)),
      v = w.movement.pose;
    last = t;
    turned += dt * 0.187 * (1 - tale.fan);
    u.mood.value.set(tale.eyes, tale.fan, tale.fold, tale.rise);
    u.stir.value.set(0.036 * tale.grow, turned, tale.shake * (still ? 0.4 : 1), tale.all);
    u.beatAt.value.set(tale.ring, tale.bow, tale.way * tale.hand, tale.close);
    u.stand.value.makeRotationY(tale.yaw);
    const { at, dir } = tale.spine(u.spine.value);
    Z.fromArray(dir);
    X.crossVectors(up, Z).normalize();
    Y.crossVectors(Z, X);
    const size = 0.001 + 1.12 * smooth(0.1, 0.62, tale.rise);
    u.skull.value
      .makeBasis(X.multiplyScalar(size), Y.multiplyScalar(size), Z.multiplyScalar(size))
      .setPosition(...at);
    tale.legs(u.rods.value);

    // Every other flower wears its colors the other way about.
    const [one, two] = u.dye.value,
      kept = one.clone();
    one.lerp(two, tale.dress);
    two.lerp(kept, tale.dress);

    // Close to the flower, back for the fan, along with the walk, and up to the face.
    const calm = still ? 0.35 : 1,
      a = t * 0.116 + 0.63 * v[4],
      tilt =
        0.4 * calm * Math.sin(0.17 * t + 0.72 * v[5]) * (1 - tale.fan) + 0.12 * tale.fan * Math.sin(0.3 * t);
    const walk = tale.fold,
      R = mix(mix(7.7 + 0.5 * v[6] + 0.5 * Math.sin(0.14 * t), 9.4, tale.fan), 10, walk);
    const aim = [
      mix(0.27 * v[7] * (1 - tale.fan), -1.75 * Math.sin(tale.yaw), walk),
      mix(0.2 * v[8] * (1 - tale.fan) + 0.1 * tale.fan, -0.75, walk),
      0.14,
    ];
    let eye = [
      aim[0] + R * Math.sin(tilt) * Math.cos(a),
      aim[1] + R * Math.sin(tilt) * Math.sin(a) * mix(1, 0.25, tale.fan) + 1.7 * walk,
      R * Math.cos(tilt),
    ];
    // While it dances we walk round it, low.
    if (tale.round) {
      const g = 0.75 * calm * tale.round;
      eye = [
        aim[0] + 8.4 * Math.sin(g) + eye[0] * (1 - Math.abs(g)),
        eye[1] - 1.2 * Math.abs(g),
        9.4 * Math.cos(g),
      ];
    }
    if (tale.close > 0) {
      const k = tale.close;
      head.fromArray(at).applyMatrix4(u.stand.value);
      eye = eye.map((x, i) => mix(x, [head.x - 0.55 * Math.sin(0.4 * t), head.y + 0.05, head.z + 2.7][i], k));
      aim.forEach((x, i) => (aim[i] = mix(x, [head.x * 0.7, head.y - 0.1, head.z][i], k)));
    }
    w.view(eye, aim, 44, 1.08);
  });
  w.hero = () =>
    tale.fold > 0.05 || tale.close > 0.1 ? null : { at: [0, 0, 0], radius: 2.55, turn: turned };
  return w;
});
