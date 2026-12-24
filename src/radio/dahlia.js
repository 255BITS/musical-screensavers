import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, batch, scatter } from './stage.js';
import { omens } from './dream.js';
import { Contact } from './contact.js';
import { Tale, ground, spot, legLength } from './dahlia-tale.js';
import { around, dropped, garden, leafLight, stalk } from './dahlia-garden.js';
import { company, Court, guestGLSL, guests, stalks } from './dahlia-guests.js';
import { gust } from './dahlia-gust.js';
import { bead, headFragment, headShape, socket } from './dahlia-head.js';

const sticks = 24;

const birdGLSL = /* glsl */ `
varying float wave,edgeLight,near_;
varying vec2 eyespot;
uniform vec4 mood;   // eyes, fan, fold, how much of the bird there is
uniform vec4 stir;   // growth of the flower, its turn, the shaking, the garden joining in
uniform vec4 beatAt; // age of the last beat, bow, way of the garden, which petal turns first
uniform vec4 sprout; // how far the flower is open, its stalk, its height, the feather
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
  // The light of the evening comes from behind the hedge.
  c+=tint*vec3(1.,.72,.46)*.5*thin*(.4+.6*x);
  float turned=0.,seam=0.;
  if(eyespot.x>0.){
    // The change runs along the petal, from its root to its tip.
    float edge=eyespot.x*1.3-.12-x;
    turned=smoothstep(0.,.07,edge);
    seam=bell(edge*15.)*step(eyespot.x,.985);
    float side=st.y*2.-1.;
    vec2 e=vec2((x-.7)*4.1,side*pow(max(0.,sin(pi*x)),.717)*1.3);
    float r=length(e*vec2(1.,1.08)),heart=length(e-vec2(-.2,0.));
    float iris=1.-smoothstep(.92,.99,r);
    vec3 look=mix(dye[2]*.95,dye[0]*.8+.05,1.-smoothstep(.74,.8,r));
    look=mix(look,mix(dye[1],vec3(.02,.42,.7),.7)*1.05,1.-smoothstep(.5,.56,heart));
    look=mix(look,vec3(.012,.006,.04),1.-smoothstep(.27,.33,heart));
    // Barbs: fine hairs that leave the shaft at a slant, and part at the rim.
    float run=x*46.-y*13.,fine=1.-smoothstep(.22,.55,fwidth(run));
    float hair=abs(fract(run)-.5)*2.,far=smoothstep(.62,1.,y)+smoothstep(.93,1.,x);
    if(turned>.5&&fine>.3&&hair<.55*far-.06)discard;
    float barb=mix(.5+.5*cos(26.*atan(e.y,e.x+1.1)+3.*x),.25+.75*hair,fine);
    vec3 web=mix(dye[0],dye[2],.35+.5*sin(5.*x+3.*y))*(.25+.55*light+.5*thin)*(.45+.75*barb);
    web=mix(web,dye[2]*(.4+.7*light),bell(side*30.)*.85);
    c=mix(c,web,turned*.85);
    look*=(.62+.38*barb)*(.45+.55*light)+.5*sheen+.35*mass.x+.9*wave*eyespot.y;
    c=mix(c,look,iris*turned*sat(4.*edge));
    c+=(dye[2]*.8+vec3(.5,.4,.25))*seam*.8;
  }
  return c;
}
`;
// One petal of the flower in slot age, the golden angle from the last.
const petalGLSL = /* glsl */ `
vec3 petal(vec2 st,float id,float age,float turned,float fan,float fold,float eyes,float open,out vec3 shade){
  float start=smoothstep(.0,.082,age);
  float end=1.-smoothstep(.868,1.,age);
  float x=st.x,y=st.y*2.-1.;
  float q=sqrt(age);
  float a=id*2.3999632+turned+.51*wash.y*q*(1.-fan);
  // Petals turn to feathers one after another, away from the first.
  float ord=.7*abs(mod(a-beatAt.w+pi,tau)-pi)/pi+.22*(1.-q);
  float conv=sat((eyes*1.1-ord)/.14);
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
  // A bud holds them all together.
  hinge+=(1.-open)*(1.5-.35*age);
  // One that turns gives a shiver.
  float shiver=conv*(1.-conv)*4.;
  hinge+=shiver*(.16*sin(23.*clock+id)-.25)*(1.-fan);
  float lengthScale=(.47+.69*q+.17*B.y)*start*end*mix(.75,1.+.1*conv,open);
  float span=pow(max(.0,sin(pi*x)),.717)*(.16+.22*q+.063*C.y)*start*end;
  // A train shows fewer feathers, and wider ones.
  span*=mix(1.,step(mod(id,3.),.5)*(1.5+.5*q),shut);
  float curve=(sin(3.7*x+.42*A.x)*.223+.15*x*B.z)*(1.-.5*fan)+.46*bud.y*x*x;
  float r=2.09*q*mix(.35,1.,open)+.048*A.y+x*lengthScale*cos(hinge-curve);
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
  float feather=step(.21,age)*conv;
  eyespot=vec2(feather,fan);
  shade=ramp(tint)*(1.-.42*feather*(1.-x))*(1.-.5*fan*(1.-smoothstep(.1,.55,age)));
  return p;
}
`;

// A dahlia in a garden at night. Its petals open their eyes, and it was a peacock.
export const bloom = gradual(function* (models, seed) {
  const w = studio(models, seed, 'bloom', { bloom: 0.075, exposure: 0.98 }),
    u = w.uniforms;
  w.palette(
    [0xc22c86, 0x4a2ab4, 0xf5b53a],
    [0xf31e51, 0x72154f, 0xff9f34],
    [0x16a7a4, 0x2a2fae, 0xf2a552],
    [0xff852f, 0xaa1674, 0xe9ff67],
  );
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tale = new Tale(w.rng, w.design, still);
  tale.walker = w.gaits.walker({ seed, withers: legLength, gait: 'walk', speed: 0.45 });
  const omen = omens(w, {
    rest: 60,
    // In half the visits it takes the first show, at 17 s. The next is a minute in.
    first: seed % 2 ? 24 : -6,
    rise: 2,
    hold: 14,
    fall: 2.5,
    ready: () => tale.act === 'show' && tale.age < 5,
  });
  u.mood = uniform(new T.Vector4());
  u.stir = uniform(new T.Vector4());
  u.beatAt = uniform(new T.Vector4(9, 0, 0, 0));
  u.spine = uniform(Array.from({ length: 8 }, () => new T.Vector4()));
  u.sprout = uniform(new T.Vector4(1, 1, 0, 0));
  u.stage = uniform(new T.Vector4());
  u.evening = uniform(new T.Vector4(tale.hand, 0, 0, 0));
  u.plume = uniform(new T.Matrix4());
  u.stand = uniform(new T.Matrix4());
  u.skull = uniform(new T.Matrix4());
  u.rods = uniform(Array.from({ length: sticks }, () => new T.Vector4()));
  garden(w);
  yield;

  const extras = birdGLSL,
    seen = birdGLSL + silkGLSL;
  stalk(w, extras);
  dropped(w, extras, seen);
  const sheetOf = (x, y) => new T.PlaneGeometry(1, 1, x, y);
  batch(
    w,
    sheetOf(20, 14),
    233,
    /* glsl */ `
    float age=fract(u+stir.x);
    p=petal(st,id,age,stir.y,mood.y,mood.z,mood.x,sprout.x,paint);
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
  const rings = 62;
  for (let k = 0; k < rings; k++) {
    const s = 0.02 + 0.98 * (k / rings) ** 0.8,
      girth = Math.sin(Math.PI * Math.min(1, 0.12 + 0.95 * s)) ** 0.8;
    const many = Math.round(mix(14, 23, girth));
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
    // The heart of a flower has fewer, larger petals than a breast has feathers.
    float grown=smoothstep(.25,.8,mood.w),few=mod(floor(id*.5)+floor(id/19.),7.)<.5?1.:0.;
    vec4 c=along(s,way);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    float a=scale_.y;
    vec3 n=cos(a)*side+sin(a)*up*(up.y<0.?-1.:1.);
    vec3 b=normalize(cross(way,n));
    float run=bell(2.2*(s*3.2-4.*beatAt.x+.3))*exp(-1.1*beatAt.x);
    float width=wing>.5?.17:c.w*tau*scale_.z*.86,tall=wing>.5?.62+.16*scale_.z:.1+.3*c.w;
    tall*=mix(1.15,1.,grown);
    // In the bud the tips come together before us. On the bird they lie down.
    width*=mix(3.4*few,1.,grown);
    tall*=mix(2.*few,1.,grown);
    float swing=mix(-1.,1.,grown);
    float open_=mix(.75,.2+.35*run+.14*mass.x*bell(4.*(s-.55)),grown)+.18*sin(pi*grown);
    if(wing>.5){open_=.06+.2*run;tall*=smoothstep(.55,1.,mood.w);width*=smoothstep(.55,1.,mood.w);}
    vec3 d=normalize(-way*swing+n*open_);
    float span=pow(max(0.,sin(pi*min(.98,x*.86+.1))),.8)*width;
    p=c.xyz+n*(c.w+wing*(.05+.02*(3.-scale_.z)))+d*tall*x+b*span*y-n*sq(span*y)*.42/max(.08,c.w)-n*.06*x*x*tall;
    wave=run;
    edgeLight=.12+.2*C.z;
    eyespot=vec2(0.);
    near_=s;
    vec3 petal_=ramp(.3+.5*s+.25*F.z);
    vec3 neck=mix(blue*(.9+.5*A.x),mix(dye[1],vec3(0.,.42,.5),.45),.22+.2*sin(5.*s+2.5*n.y+2.*A.y));
    // Cobalt on the neck, and toward the breast more and more green and bronze.
    neck=mix(neck,mix(vec3(0.,.3,.27),vec3(.3,.2,.03),.35*hash21(vec2(id,8.))),smoothstep(.55,.2,s))*(.6+.4*smoothstep(.1,.4,s));
    // One by one they turn blue; all at once would be mauve.
    float blued=smoothstep(0.,.12,grown*1.12-hash21(vec2(id,3.)));
    paint=mix(petal_,neck*1.05,blued);
    if(wing>.5)paint=mix(dye[2]*.55,dye[0]*.42,mod(scale_.z+abs(scale_.w),2.));
    alpha=blued*(1.-wing);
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
      // Every feather is dark at its root, with a rim that changes with the angle,
      // and hairs on both sides of its shaft.
      float x=st.x,y=st.y*2.-1.,run=x*13.-abs(y)*5.,fine=1.-smoothstep(.3,.7,fwidth(run));
      float hairs=mix(.8,.5+.6*abs(fract(run)-.5)*2.,fine);
      float rim=smoothstep(.5,.92,x+.35*y*y),root=smoothstep(.05,.55,x);
      vec3 gloss=mix(vec3(0.,.4,.46),vec3(.26,.09,.75),sat(1.5*thin+.25*sin(9.*near_)));
      float key=.35+.75*sat(dot(n*sign(dot(n,eye)),normalize(vec3(.55,.6,.55))));
      vec3 plume=paint*(.35+1.3*root)*hairs*key;
      plume=mix(plume,gloss*(.55+.5*key),rim*(.5+.3*thin)*alpha*alpha);
      // The low sun catches the edge of every feather on that side.
      plume+=vec3(1.,.62,.3)*rim*pow(thin,3.)*.3;
      plume+=vec3(1.,.7,.42)*thin*thin*.16;
      c=mix(c,plume,alpha);
      // Feathers change color with the angle.
      c+=alpha*(.13*mix(vec3(0.,.5,.42),vec3(.35,.1,.8),sat(1.6*thin))*thin*thin);
      gl_FragColor=vec4(c,1.);`,
    },
  );
  yield;

  // The other flowers of the garden. Once in a while they too have eyes.
  const salt = u.salt.value,
    ballTop = (k) => {
      const x = ((k + 0.5) * around) / 6,
        a = (2 * Math.PI * x) / around;
      const top = 1.55 + 0.2 * Math.sin(3 * a + salt) + 0.1 * Math.sin(8 * a + 2 * salt);
      return [x, top + 1.44 + 0.12 * Math.sin(2.6 * k + salt)];
    };
  const touch = new Contact(models, seed);
  const court = new Court(w, ballTop);
  const { dispose } = w;
  w.dispose = () => {
    touch.dispose();
    dispose?.call(w);
  };
  stalks(w, leafLight);
  company(w, { extras, petals: petalGLSL, seen });
  yield;
  // Whose head it is: that of the peacock, or of one of the guests.
  const wearer = /* glsl */ `
    ${guestGLSL}
    varying vec3 skin_;
    varying float pale;
    vec3 worn(int k,vec3 p){
      near_=1.;pale=0.;
      if(k==0)return (stand*skull*vec4(p,1.)).xyz;
      pale=mod(float(k-1),5.)==2.?1.:0.;
      if(poses[k-1].x<.35)return vec3(0.,0.,-90.);
      return headOf(p,k-1);
    }`;
  const paintBody = (geometry, n, vertex, fragment, order = 1) =>
    batch(w, geometry, n, vertex, {
      order,
      code: `${extras}${wearer}uniform vec4 rods[${sticks}];`,
      fragmentCode: `${seen}varying vec3 skin_;varying float pale;`,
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
  const crown = yield* headShape();
  yield;
  paintBody(
    crown,
    1 + guests,
    /* glsl */ `
    paint=position;
    p=worn(gl_InstanceID,position);
    skin_=(worn(gl_InstanceID,position+.02*normal)-p)*50.;`,
    headFragment,
  );
  paintBody(
    bead(),
    2 + 2 * guests,
    /* glsl */ `
    float side=mod(id,2.)*2.-1.;
    vec3 q=normalize(position);
    p=vec3(side*${socket[0]},${socket[1]},${socket[2]})+q*vec3(.026,.036,.036);
    paint=q;alpha=side;
    p=worn(gl_InstanceID/2,p);`,
    /* glsl */ `
    vec3 q=normalize(paint),eye=normalize(cameraPosition-at);
    float a=acos(clamp(dot(q,normalize(vec3(alpha,.02,.2))),-1.,1.));
    vec3 c=mix(vec3(.003),mix(vec3(.16,.05,.015),vec3(.34,.13,.03),smoothstep(.6,.85,a)),smoothstep(.52,.6,a));
    c=mix(c,vec3(.006),smoothstep(.95,1.08,a));
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,eye)<0.)n=-n;
    vec3 back=reflect(-eye,n);
    c+=1.5*smoothstep(.94,.975,dot(back,normalize(vec3(.35,.7,.6))))+vec3(1.,.6,.35)*.16*sat(-back.z+.2);
    gl_FragColor=vec4(c*near_,1.);`,
  );
  // The crest: a small fan of petals on stalks.
  batch(
    w,
    sheetOf(6, 4),
    36 * (1 + guests),
    /* glsl */ `
    id=mod(id,36.);
    float plume=floor(id/4.)-4.,part_=mod(id,4.),x=st.x,y=st.y*2.-1.;
    float a=plume*.17+.05*sin(3.*clock+plume)+.12*beatAt.y*plume*.4,tall=(.56-.012*plume*plume)*smoothstep(.55,1.,gl_InstanceID<36?mood.w:1.);
    vec3 up=normalize(vec3(sin(a),cos(a),-.42-.35*beatAt.y)),across=normalize(vec3(cos(a),-sin(a),0.));
    vec3 root=vec3(.009*plume,.17,-.02);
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
      fragmentCode: `${seen}varying vec3 skin_;varying float pale;`,
      fragment: 'gl_FragColor=vec4(mix(silk(st,at,paint,.8),vec3(.7,.66,.6),.8*pale)*near_,1.);',
    },
  );
  paintBody(
    new T.CylinderGeometry(1, 1, 1, 9, 1, true),
    sticks / 2,
    /* glsl */ `
    int i=gl_InstanceID*2;
    vec3 a=rods[i].xyz,b=rods[i+1].xyz,d=normalize(b-a+vec3(1e-4,0.,0.)),e=normalize(cross(d,vec3(.9,.1,.3))),f=cross(e,d);
    p=mix(a,b,position.y+.5)+(position.x*e+position.z*f)*mix(rods[i].w,rods[i+1].w,sq(position.y+.5)*(3.-2.*(position.y+.5)));
    paint=rods[i].w>.1?blue*.5:dye[2]*.8+.08;
    p=(stand*vec4(p,1.)).xyz;`,
    `vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,cameraPosition-at)<0.)n=-n;
     gl_FragColor=vec4(paint*(.16+.6*sat(dot(n,normalize(vec3(.6,.5,.5))))),1.);`,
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
    size=(.026+.03*lightBand(idx)+.01*A.z)*(1.-.62*age);
    alpha=falloff(age)*(.213+.41*lightLevel.z+.21*B.w)*(1.-mood.w);
  `,
    { code: 'uniform vec4 mood;' },
  );

  let bed = 0,
    waited = 9,
    last = 0,
    turned = 0,
    moved = 0;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response,
      hit = Math.max(0, punch[0] - bed);
    bed += (punch[0] - bed) * -Math.expm1(-dt * 3.4);
    waited += dt;
    const beat = hit > 0.12 && waited > (still ? 1.4 : 0.36);
    if (beat) waited = 0;
    tale.step(dt, { hit, beat, rare: omen.value.x });
    moved += tale.shift;
    court.step(dt, { age: omen.value.y, over: 2 + 14, travel: tale.travel, beat, hit });
  });
  const Z = new T.Vector3(),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    head = new T.Vector3(),
    move = new T.Matrix4(),
    eye = [0, 0, 8],
    aim = [0, 0, 0],
    first = 0.95;
  const { PI, sin, cos } = Math;
  // Where we look from in each act: k is how far it has come.
  const shots = {
    flower: (h) => [
      [1.9 * h, 0.5, 8.9],
      [0.1 * h, -0.12, 0],
    ],
    // Close along the rim, from petal to petal, and back at the end.
    turn: (h, k) => {
      const a = (h > 0 ? first : PI - first) + 1.5 * h * smooth(0.1, 0.85, k),
        back = smooth(0.74, 1, k),
        [x, y] = [cos(a), sin(a)];
      return [
        [mix(2.3 * x + 0.9 * h, -1.5 * h, back), mix(2.15 * y + 0.1, 0.2, back), mix(3, 8.6, back)],
        [mix(1.76 * x, 0, back), mix(1.72 * y + 0.35, -0.15, back), 0],
      ];
    },
    rise: (h, k) => [
      [mix(-1.5, -2.6, k) * h, -0.4 - 0.7 * k, 9],
      [0, -0.35, 0],
    ],
    show: (h, k) => {
      const a = h * mix(-0.42, 0.46, smooth(0, 1, k));
      return [
        [9.3 * sin(a), -1.5, 9.3 * cos(a)],
        [0, -0.3, 0],
      ];
    },
    // First all of them from the front, and at the end along the rows, from the grass.
    all: (h, k) => {
      const q = smooth(0.42, 1, k),
        a = h * mix(-0.12, 0.27, q);
      return [
        [11.6 * sin(a), mix(0.5, -1.7, q), mix(11.6, 10.4, q) * cos(a)],
        [mix(0, -0.5 * h, q), mix(-0.75, -0.45, q), -2],
      ];
    },
    portrait: (h, k) => {
      const a = h * mix(0.85, 0.2, k);
      return [
        [head.x + 3.5 * sin(a), head.y - 0.1, head.z + 3.5 * cos(a)],
        [head.x * 0.8, head.y - 0.22, head.z - 0.15],
      ];
    },
    fold: (h) => [
      [-1.2 * h, 0.9, 10.2],
      [-1.4 * h, -0.5, 0],
    ],
    stroll: (h, k) => [
      [mix(-0.2, -1.8, k) * h, mix(-1.1, -1.5, k), 9.3],
      [-1.35 * h, -0.55, 0],
    ],
    plant: (h, k) => {
      const q = smooth(0.3, 0.95, k);
      return [
        [(-spot + mix(0.5, -0.2, q)) * h, -1.55, mix(9.3, 4.6, q)],
        [(-spot + mix(0.9, 0, q)) * h, mix(-0.55, -1.6, q), 0],
      ];
    },
    grow: (h, k) => {
      const q = smooth(0.1, 0.95, k);
      return [
        [mix(-0.2, 1.9, q) * h, mix(-1.55, 0.5, q), mix(4.6, 8.9, q)],
        [0.1 * h * q, mix(-1.6, -0.12, q), 0],
      ];
    },
  };
  const wind = { x: 0, y: 0, z: 0, spin: 0, roll: 0, held: 1 };
  let set = false,
    brushed = -1,
    brush = null;
  const origin = [0, 0, 0],
    answer = [0, 0, 0];
  w.updates.push(() => {
    const t = w.time,
      dt = Math.max(0, Math.min(0.1, t - last)),
      v = w.movement.pose,
      calm = still ? 0.35 : 1,
      { hand, act } = tale;
    last = t;
    if (act === 'flower' || act === 'grow') turned += dt * 0.16;
    u.mood.value.set(tale.eyes, tale.fan, tale.fold, tale.rise);
    u.stir.value.set(0.036 * tale.grow, turned, tale.shake * (still ? 0.4 : 1), tale.all);
    u.beatAt.value.set(tale.ring, tale.bow, tale.travel, hand > 0 ? first : PI - first);
    u.sprout.value.set(tale.open, tale.stalk, tale.up, tale.drop);
    const away = Math.abs(tale.leave) > 13;
    u.stage.value.set(tale.leave, away ? 0 : tale.size, act === 'grow' ? 0 : -spot * hand, tale.drop ** 3);
    u.stand.value
      .makeTranslation(tale.leave, tale.up + tale.bob, 0)
      .multiply(move.makeRotationY(tale.yaw))
      .multiply(move.makeScale(tale.size, tale.size, tale.size));

    // The feather floats out of the train, turns over and stands.
    const d = tale.drop,
      float_ = sin(PI * Math.min(1, d * 1.05)),
      foot = act === 'grow' ? 0 : -spot * hand;
    gust(act === 'grow' ? tale.age : 0, hand, wind);
    u.stage.value.w *= wind.held;
    // The end of the train flicks past it, and it sways: the course of that is
    // the recorded knock's.
    if (act === 'plant' && tale.leave * hand > 1.9 && brushed !== tale.lap) {
      brushed = tale.lap;
      touch.step(t, still);
      brush = touch.knock('brush' + tale.lap, { vn: 0.6, vt: 0.8, size: 1, slow: 1.7 }, brush);
      touch.mark(origin, 0.7, 1, brush, 5, t);
    }
    touch.step(t, still);
    const bent = touch.touched(0, 0, 0, t, answer)[0];
    const lean = mix(hand > 0 ? PI - 0.25 : 0.25, PI / 2, smooth(0.1, 0.95, d)) + 0.5 * hand * sin(7 * d) * float_;
    // It is one of the train's own: it lifts from behind it, and comes forward.
    const big = mix(0.72, 1, smooth(0, 0.35, d));
    u.plume.value
      .makeTranslation(
        foot + hand * (1 - d) * -0.7 + 0.5 * hand * sin(5 * d) * float_ + wind.x,
        ground - 0.12 + 1.5 * float_ + wind.y,
        mix(-0.75, 0.95, smooth(0.22, 0.55, d)) + wind.z,
      )
      // In the wind it turns about its middle, not about its quill.
      .multiply(move.makeTranslation(0, big, 0))
      .multiply(move.makeRotationZ(wind.spin))
      .multiply(move.makeTranslation(0, -big, 0))
      .multiply(move.makeRotationX(-bent))
      .multiply(move.makeRotationZ(0.8 * hand * bent))
      .multiply(move.makeRotationZ(lean))
      .multiply(move.makeRotationX(2.2 * float_ + 0.12 * sin(0.9 * t) + wind.roll))
      .multiply(move.makeScale(big, big, big));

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

    head.fromArray(at).applyMatrix4(u.stand.value);
    // With reduced motion we stay back, and follow only the walk and the feather.
    const seat = still && ['turn', 'rise', 'portrait', 'fold'].includes(act) ? 'show' : act;
    const shot = tale.all > 0.08 && act === 'show' ? 'all' : seat;
    const k =
      shot === 'all'
        ? Math.max(0, omen.value.y) / 16
        : still && seat === 'show'
          ? 0.45
          : Math.min(1, tale.age / tale.long);
    const [from, to] = shots[shot](hand, k, t);
    // The seat of the camera drifts with the learned pose.
    from[0] += 0.3 * calm * sin(0.17 * t + v[4]);
    from[1] += 0.12 * calm * sin(0.21 * t + v[5]);
    // The garden has moved over for the next flower, and we with it.
    if (moved) {
      eye[0] -= moved;
      aim[0] -= moved;
      moved = 0;
    }
    const pull = set ? 1 - Math.exp(-dt * (still ? 0.6 : act === 'turn' ? 1.9 : act === 'fold' ? 3 : 1.6)) : 1;
    set = true;
    for (let i = 0; i < 3; i++) {
      eye[i] += (from[i] - eye[i]) * pull;
      aim[i] += (to[i] - aim[i]) * pull;
    }
    w.view(eye, aim, 44, 1.08);
  });
  w.hero = () =>
    tale.act === 'flower' || tale.act === 'show' ? { at: [0, tale.up, 0], radius: 2.55 * tale.size, turn: turned } : null;
  return w;
});
