import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { studio, batch, scatter } from './stage.js';
import { omens } from './dream.js';
import { Contact } from './contact.js';
import { Tale, ground, spot, legLength } from './dahlia-tale.js';
import { dropped, garden, leafLight, stalk } from './dahlia-garden.js';
import { company, Court, eyes, stalks } from './dahlia-guests.js';
import { gust } from './dahlia-gust.js';
import { bead, headFragment, headShape, socket } from './dahlia-head.js';

const sticks = 24;
// Goes to its goal with a run-up and without passing it.
class Spring {
  constructor(x = 0) {
    this.x = x;
    this.v = 0;
  }
  step(goal, rate, dt) {
    const d = this.x - goal,
      j = (this.v + rate * d) * dt,
      e = Math.exp(-rate * dt);
    this.x = goal + (d + j) * e;
    this.v = (this.v - rate * j) * e;
    return this.x;
  }
}

const birdGLSL = /* glsl */ `
varying float wave,edgeLight,near_;
varying vec4 eyespot;  // how far it is a feather, the fan, its eye, how wide that is open
uniform vec4 mood;   // eyes, fan, fold, how much of the bird there is
uniform vec4 stir;   // growth of the flower, its turn, the shaking, the garden joining in
uniform vec4 beatAt; // age of the last beat, bow, way of the garden, which petal turns first
uniform vec4 sprout; // how far the flower is open, its stalk, its height, the feather
uniform vec4 evening; // side of the moon, and the color of its light
uniform vec4 watch;   // the eyes of the fan: open, age of the last blink; and that of the lost feather
uniform vec2 heave;   // the weight of a beat, as petals feel it
uniform vec4 spine[8];
uniform mat4 stand,skull;
// The outline of a petal, and that of a feather: a stem, and wide round its eye.
float outline(float x,float feather){
  float leaf=pow(max(0.,sin(pi*x)),.717);
  float fan_=x<.7?mix(.34,1.,smoothstep(.04,.7,x))*smoothstep(0.,.05,x):sqrt(max(0.,1.-sq((x-.7)/.3)));
  return mix(leaf,fan_,feather);
}
// Oil on black water: green, blue, violet and copper by the angle.
vec3 film_(float t){return max(vec3(0.),vec3(.030,.17,.25)+vec3(.075,.17,.21)*cos(tau*(t+vec3(.60,.08,-.10))));}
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
// The train hangs over the back like a cloak.
vec3 draped(vec3 p,float r,float side,float shut){
  float girth=.44+.2*smoothstep(0.,2.5,r);
  p.xz=turn(shut*side*.42)*(p.xz+vec2(0.,girth))-vec2(0.,girth);
  return p;
}
// Where the quills stand: just under the skin of the back, before the rump. They
// stay there however the fan is held.
vec3 rump(float side){
  return mix(spine[1].xyz,spine[2].xyz,.15)+vec3(.13*sin(.5*side),.26-.05*abs(side),0.);
}
`;
// The light on a petal, whoever wears it. The moon stands behind it.
const silkGLSL = /* glsl */ `
vec3 silk(vec2 st,vec3 at,vec3 paint,float body_){
  vec3 n=normalize(cross(dFdx(at),dFdy(at)));
  vec3 eye=normalize(cameraPosition-at);
  if(dot(n,eye)<0.)n=-n;
  vec3 moon=normalize(vec3(.7*evening.x,.62,-.55)),key=normalize(vec3(-.5*evening.x,.42,.72));
  float x=st.x,y=abs(st.y*2.-1.),wy=fwidth(y);
  float thin=sq(1.-sat(dot(eye,n)));
  float front=sat(dot(n,key)),through=sat(-dot(n,moon)),graze=sat(dot(n,moon));
  float sheen=pow(sat(dot(n,normalize(eye+moon))),14.);
  vec3 c=vec3(0.);
  // Velvet, darker along its veins, and burnt at the rim. What is all feather has none.
  if(eyespot.x*1.3-.12-x<.07){
  float vein=bell(y*20.)+.55*bell((abs(fract(y*4.-1.3*x)-.5)-.5)*7.)*(1.-smoothstep(.06,.2,wy));
  float rim=smoothstep(.86-wy,.99,y)*(1.-.75*smoothstep(.02,.16,wy)),tip=smoothstep(.62,1.,x);
  float nap=.72+.56*noise(vec2(x*9.,st.y*34.));
  nap=mix(nap,1.,smoothstep(.03,.1,wy));
  float body=(.03+.46*front*front+.16*thin)*(.10+.95*x)*nap;
  c=paint*body*(1.-.5*vein*body_);
  c+=paint*evening.yzw*(1.1*through*x*x+.3*graze*thin)*body_;
  c+=dye[2]*(.05*tip*tip+.30*rim*x)*(.25+edgeLight+.7*wave*lightLevel.w)*(.15+front)*body_;
  c+=evening.yzw*mix(vec3(.06),paint,.7)*(.5*sheen+.4*graze*thin);
  }
  if(eyespot.x>0.){
    // The change runs along the petal, from its root to its tip.
    float edge=eyespot.x*1.3-.12-x;
    float turned=smoothstep(0.,.07,edge);
    float seam=bell(edge*24.)*step(eyespot.x,.985);
    float side=st.y*2.-1.;
    vec2 e=vec2((x-.7)*4.1,side*outline(x,eyespot.x)*1.12);
    // Barbs: fine hairs that leave the shaft at a slant, and part at the rim. Where
    // they are finer than the picture only their mean is left.
    float run=x*36.-y*13.,lean_=26.*sign(side);
    // How many barbs go to a pixel.
    float fw=length(vec2(36.*dFdx(x)-lean_*dFdx(st.y),36.*dFdy(x)-lean_*dFdy(st.y)));
    // No two are alike: a comb with even teeth would be cardboard.
    float own=paint.r*50.+step(0.,side)*9.;
    float hair=.5+.85*(noise(vec2(run*1.05,y*1.7+own))-.5)*(1.-smoothstep(.25,.50,fw))
      +.9*(noise(vec2(run*2.7,y*2.6+own))-.5)*(1.-smoothstep(.11,.22,fw));
    float far=smoothstep(.6,1.,y)*(.5+.5*smoothstep(.0,.5,x));
    float gap=.62*far*(1.-smoothstep(.10,.24,fw));
    // They hang together in locks, and the locks have come apart.
    float lock_=noise(vec2(run*.42,3.+step(0.,side)*9.+paint.r*50.)),split=(1.-smoothstep(.25,.7,fw*.42));
    // A gap is open to the rim: there are no holes in a feather.
    // The locks keep their shape at every distance we look from: what a feather hides
    // must not change while we draw back, or the eyes behind it crawl.
    // The barbs that end at the very tip all meet there: a gap between them would close
    // again and be a hole. So round the tip the vane parts along its rays, from the rim.
    float free_=smoothstep(22.,15.,run),part_=smoothstep(.2,.45,x)*free_;
    bool cut=false;
    if(x>.7&&free_<1.){
      vec2 cap=vec2((x-.7)/.3,side*outline(x,1.));
      float rim_=length(cap),ray=atan(cap.y,cap.x);
      if(rim_>.4)cut=rim_>1.-(.30*smoothstep(.2,.95,ray)*(.5+.7*noise(vec2(ray*1.9,own+3.)))
        +split*smoothstep(.1,.5,ray)*(.16*smoothstep(.50,.20,noise(vec2(ray*5.5,own+5.)))+.06*noise(vec2(ray*15.,own))))*(1.-free_);
    }
    if(turned>.5&&(noise(vec2(run*1.05,own))<gap*free_-.02||y>1.-.62*smoothstep(.52,.2,lock_)*split*part_
      ||y>1.-.42*smoothstep(.50,.28,noise(vec2(run*.21,7.+step(0.,side)*9.+paint.g*90.)))*part_
      ||cut))discard;
    float strand=mix(1.,.72+.56*lock_,1.-smoothstep(.2,.5,fw*.42));
    // From afar only the broad waves of it are left.
    strand*=.55+.9*noise(vec2(run*.13+paint.r*70.,step(0.,side)*5.));
    float barb=max(.05,.12+1.0*hair)*strand;
    float glance=thin*1.3+.22*side;
    // While they turn, the moon is on them: that is what we have come to see.
    float lit=(.08+.52*front+.30*thin)*mix(1.75,1.12,eyespot.y);
    vec3 web=film_(.80+.22*x+glance)*lit*(.04+.50*x*x)*barb;
    web+=dye[2]*.13*lit*barb*x*smoothstep(.2,.9,y);
    web+=evening.yzw*(.30*through*x+.35*graze*thin)*barb*(.25+.4*film_(glance));
    // The shaft.
    web=mix(web,vec3(.20,.16,.12)*(.3+lit),bell(side*outline(x,1.)*26.)*.8*smoothstep(.62,.4,x));
    // The bare quill goes down into the dark, and one thinner than a pixel is left out:
    // there is only the dark tail behind it, and it would break up into dots.
    web*=mix(1.,smoothstep(1.1,.30,fwidth(st.y)),smoothstep(.62,.40,x)*eyespot.y);
    web*=mix(1.,mix(.12,1.,smoothstep(.02,.30,x)),smoothstep(.42,.22,x)*eyespot.y);
    c=mix(c,web,turned);
    if(eyespot.z>.01){
      float big=eyespot.z*.80,r=length(e*vec2(1.,1.1))/big,fr=fwidth(r),w=max(.05,fr*1.1);
      vec2 h=(e-vec2(-.10,0.))/big;
      float heart=length(h*vec2(1.,.9)),hw=max(.03,fwidth(heart)*1.1);
      // Metal rings: copper, green, a blue that shifts, and a heart without light.
      vec3 look=mix(dye[2],vec3(.5,.26,.10),.45)*.60;
      look=mix(look,film_(.86+.5*glance)*.8,smoothstep(.82+w*2.,.82-w*2.,r));
      look=mix(look,mix(dye[2],vec3(.45,.16,.05),.6)*.62,smoothstep(.70+w,.70-w,r));
      look=mix(look,film_(.03+.8*glance)*1.6,smoothstep(.60+hw,.60-hw,heart));
      // Every ring is hairs of another color, not paint.
      look*=(lit*1.25+.30*through+.3*sheen)*(.25+1.0*barb);
      look=mix(look,vec3(.0035,.002,.009)+film_(.3+glance)*.03*sheen,smoothstep(.46+hw,.46-hw,heart));
      // What looks out of it: an iris that burns low, and a slit.
      float lid=eyespot.w,seen=1.-smoothstep(.07,.24,hw);
      if(lid>.01){
        float slot=.315*lid*(1.-sq(h.y/.40)),in_=smoothstep(-hw,hw,slot-abs(h.x))*step(abs(h.y),.40);
        vec2 g=h-vec2(.02,.09*watch.z);
        float ball=length(g),around=atan(g.y,g.x);
        float fibre=.55+.75*noise(vec2(around*7.,ball*9.))*mix(.5,1.,seen);
        vec3 iris=mix(dye[2]*1.1,vec3(.85,.10,.02),.5)*fibre*smoothstep(.03,.24,ball)*smoothstep(.31+hw,.25-hw,ball)*.95;
        float slit=smoothstep(hw*.7,-hw*.7,abs(g.y)-.055*(1.-sq(g.x/.30)));
        iris*=1.-slit*mix(.45,1.,seen);
        look=mix(look,iris,in_);
      }
      // An eye of a few pixels is not drawn ring by ring: it goes over into the mean of
      // what it is made of, or it would crawl when we draw back.
      float small=smoothstep(.035,.20,fr);
      vec3 mean_=(mix(dye[2],vec3(.5,.26,.10),.5)*.24+film_(.03+.8*glance)*.42)*lit*1.05;
      look=mix(look,mean_,.75*small);
      c=mix(c,look,smoothstep(.97+w,.97-w*3.,r)*turned*sat(4.*edge)*smoothstep(.3,.6,eyespot.z));
    }
    c+=dye[2]*vec3(1.,.55,.3)*seam*(.20+.36*lock_);
  }
  return c;
}
`;
// One petal of the flower in slot age, the golden angle from the last.
const petalGLSL = /* glsl */ `
vec3 petal(inout vec2 st,float id,float age,float turned,float fan,float fold,float eyes,float open,out vec3 shade){
  float start=smoothstep(.0,.082,age);
  float end=1.-smoothstep(.868,1.,age);
  st.x=1.-pow(1.-st.x,1.35);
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
  float hinge=1.34-1.81*age+.20*cos(roll)*(1.-.6*fan)+.05*D.w+.28*wash.w;
  float lag=.59*max(0.,.88-age);
  vec3 bud=vec3(partAt(0.,lag+.31*x,a/tau),partAt(1.,lag+.39*(1.-x),a/tau),partAt(2.,lag+.38*x,a/tau));
  hinge+=.12*bud.x+.07*beat(idx)+.39*wave*heave.x+.12*A.z;
  hinge=mix(hinge,.25-.4*age+.12*bud.x,fan);
  // A bud holds them all together.
  hinge+=(1.-open)*(1.5-.35*age);
  // One that turns gives a shiver.
  float shiver=conv*(1.-conv)*4.;
  hinge+=shiver*(.16*sin(23.*clock+id)-.25)*(1.-fan);
  float lengthScale=(.47+.69*q+.17*B.y)*start*end*mix(.75,1.+.1*conv,open);
  float feather=conv*smoothstep(.17,.24,age);
  float span=outline(x,conv)*(.16+.22*q+.063*C.y)*start*end*(1.+.10*conv*q)*mix(1.,mix(.62,1.,feather),conv);
  // A train shows fewer feathers, and wider ones.
  span*=mix(1.,step(mod(id,3.),.5)*(1.5+.5*q),shut);
  float curve=(sin(3.7*x+.42*A.x)*.223+.15*x*B.z)*(1.-.5*fan)+.20*bud.y*x*x;
  float r=2.09*q*mix(.35,1.,open)+.048*A.y+x*lengthScale*cos(hinge-curve);
  // The lower part of a feather is a bare quill that runs back to the bird.
  float quill=(1.-smoothstep(0.,.34,x))*fan*conv;
  float width=(y+.42*x*movement.z*(1.-fan)+.19*heave.y)*span*mix(1.,.45,quill);
  float z=.51-1.17*age+x*lengthScale*sin(hinge-curve);
  // In the fan they lie flat, one behind the other, and do not cut into their neighbors.
  z+=span*(.22*bud.z*y+.13*y*y+.10*y*D.z+.07*abs(y)-.03*abs(sin(y*17.)))*(1.-.8*fan);
  z=mix(z,-.05-.95*age+.35*(z-.51+1.17*age),fan);
  // The whole fan shivers, and a beat runs out through it.
  float ripple=sin(19.*clock+5.*side+9.*q)*.05*stir.z*fan*q*(1.-fold);
  float front=bell(3.*(r-5.5*beatAt.x+.4))*exp(-1.3*beatAt.x);
  z+=ripple+.35*front*fan*(1.-fold);
  r*=mix(1.,1.3,fan)*mix(1.,1.62,shut);
  vec3 p=vec3(turn(a)*vec2(r,width),z);
  p=draped(p,r,side,shut);
  p.y-=.5*fan;
  p=folded(p,fold,.16*(1.-age)+.05*A.w);
  p=mix(p,rump(side),quill);
  float tint=.20+.20*sin(5.4*age-.32*swift*(1.-fan)+.61*B.z)+.16*F.z+.06*beat(idx);
  edgeLight=.19+.22*C.z+.23*F.w+.02*cos(y*5.7+x*2.1);
  wave=max(wave*(1.-.6*fan),front);
  float order_=.5*abs(side)/pi+.35*hash21(vec2(id,4.4));
  float lid=smoothstep(0.,.45,watch.x*1.3-order_),shut_=watch.y-.8*order_;
  if(shut_>0.&&shut_<.7)lid*=1.-sq(sin(pi*shut_/.7));
  eyespot=vec4(conv,fan,feather,lid);
  // Nearly black at the outside, blood within.
  // Three dyes run through it in rings, and each petal is dipped in the next.
  float hue=.5+.5*sin(7.4*age-.36*swift*(1.-fan)+.8*sin(a+salt)+.9*tint+.9*x);
  vec3 one=dye[0],two=dye[1]*.23/max(.04,max(dye[1].r,max(dye[1].g,dye[1].b))),three=dye[2]*.54;
  vec3 dipped=mix(mix(two,one,smoothstep(.06,.46,hue)),three,smoothstep(.66,1.,hue)*smoothstep(.12,1.05,x));
  shade=pow(dipped,vec3(1.12))*1.25*mix(1.,.62,smoothstep(.25,.8,age))*(1.-.35*fan*(1.-smoothstep(.1,.55,age)));
  return p;
}
`;

// A black dahlia in a ruined garden at night. Its petals open their eyes, and it was
// a peacock. Then the eyes open too.
export const bloom = gradual(function* (models, seed) {
  const w = studio(models, seed, 'bloom', { bloom: 0.075, exposure: 1.08 }),
    u = w.uniforms;
  const nights = [
    // Blood under a cold moon, verdigris under a red one, violet under a green one,
    // and embers under a pale one.
    [[0xa80d22, 0x2a0a40, 0xf08a30], [0.42, 0.62, 1.0]],
    [[0x0c7a62, 0x181452, 0xe0a232], [1.0, 0.36, 0.17]],
    [[0x6a18b4, 0x0a2a5c, 0xf0603c], [0.36, 0.95, 0.78]],
    [[0xb82c0e, 0x3c0a30, 0xf2b24a], [0.66, 0.56, 1.0]],
  ];
  const dyed = w.palette(...nights.map(([dyes]) => dyes)),
    moon = nights.find(([dyes]) => dyes[0] === dyed[0])[1];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tale = new Tale(w.rng, w.design, still);
  tale.walker = w.gaits.walker({ seed, withers: legLength, gait: 'walk', speed: 0.45 });
  let called = -1;
  const omen = omens(w, {
    rest: 60,
    // In half the visits it takes the first show, at 17 s. The next is a minute in.
    first: seed % 2 ? 24 : -6,
    rise: 2,
    hold: 14,
    fall: 2.5,
    ready: () => tale.act === 'show' && tale.age < 5 && called !== tale.lap,
  });
  u.mood = uniform(new T.Vector4());
  u.stir = uniform(new T.Vector4());
  u.beatAt = uniform(new T.Vector4(9, 0, 0, 0));
  u.spine = uniform(Array.from({ length: 8 }, () => new T.Vector4()));
  u.heave = uniform(new T.Vector2());
  u.sprout = uniform(new T.Vector4(1, 1, 0, 0));
  u.stage = uniform(new T.Vector4());
  u.evening = uniform(new T.Vector4(tale.hand, ...moon));
  u.watch = uniform(new T.Vector4(0, 9, 0, 0));
  u.stem = uniform(1);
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
    const many = Math.round(mix(18, 30, girth));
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
  // The smallest cover the seam between head and neck, half on the one, half on the other.
  for (let row = 0; row < 9; row++)
    for (let j = 0; j < 24; j++) scales.push(row / 8, ((j + 0.5 * (row % 2)) / 24) * 2 * Math.PI, 1 / 24, -100);
  const plumage = sheetOf(5, 6),
    rows = new T.InstancedBufferAttribute(new Float32Array(scales), 4);
  plumage.setAttribute('scale_', rows);
  batch(
    w,
    plumage,
    scales.length / 4,
    /* glsl */ `
    vec3 way;
    float ruff=step(scale_.w,-50.),low=scale_.x;
    float s=mix(scale_.x,1.-.10*low,ruff),x=st.x,y=st.y*2.-1.,wing=step(.5,abs(scale_.w))*(1.-ruff);
    // The heart of a flower has fewer, larger petals than a breast has feathers.
    float grown=smoothstep(.25,.8,mood.w),few=mod(floor(id*.5)+floor(id/19.),7.)<.5?1.:0.;
    vec4 c=along(s,way);
    if(ruff>.5){
      float on=smoothstep(0.,1.,low);
      vec3 seat=(skull*vec4(0.,-.05-.17*low,-.035-.085*low,1.)).xyz,down=normalize((skull*vec4(0.,.89,.46,0.)).xyz);
      way=normalize(mix(down,way,on));
      c=vec4(mix(seat,c.xyz,on),mix(.122,c.w*1.03,on));
    }
    // The uppermost reach over the edge of the head.
    c.xyz+=way*.12*smoothstep(.93,1.,s)*(1.-ruff);
    // They do not lie in rows like tiles.
    c.xyz+=way*(hash21(vec2(id,4.))-.5)*mix(.03,.055,smoothstep(.1,.5,c.w))*grown*(1.-wing);
    // Where the body widens they lie on the slope, and do not go under the skin.
    vec3 way2;
    vec4 below=along(max(0.,s-.05),way2);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    float a=scale_.y;
    float hand_=up.y<0.?-1.:1.;
    vec3 n=cos(a)*side+sin(a)*up*hand_;
    float slope=grown*(1.-wing)*clamp((below.w-c.w)/max(.03,distance(below.xyz,c.xyz)),-.5,1.1);
    // Where the neck bends the skin farther down stands out more than that.
    vec3 side2=normalize(vec3(1.,0.,0.)-way2*way2.x);
    vec3 lies=below.xyz+(cos(a)*side2+sin(a)*cross(side2,way2)*hand_)*below.w-c.xyz-n*c.w;
    lies=length(lies)>.02?normalize(lies):-way;
    vec3 b=normalize(cross(way,n));
    float run=bell(2.2*(s*3.2-4.*beatAt.x+.3))*exp(-1.1*beatAt.x);
    float width=wing>.5?.17:c.w*tau*scale_.z*mix(.86,.98,grown),tall=wing>.5?.62+.16*scale_.z:.1+.3*c.w;
    tall*=mix(1.15,1.,grown);
    // In the bud the tips come together before us. On the bird they lie down.
    width*=mix(3.4*few,1.,grown);
    tall*=mix(2.*few,1.,grown);
    float swing=mix(-1.,1.,grown);
    float open_=mix(.75,.2+.35*run+.14*mass.x*bell(4.*(s-.55)),grown)+.18*sin(pi*grown);
    if(wing>.5){open_=.06+.2*run;tall*=smoothstep(.55,1.,mood.w);width*=smoothstep(.55,1.,mood.w);}
    // The back of the head stands out over the neck: there they begin farther out.
    if(ruff>.5)c.w+=.085*(1.-smoothstep(0.,1.,low))*max(0.,dot(n,normalize((skull*vec4(0.,.1,-1.,0.)).xyz)));
    vec3 d=normalize(-mix(way,way2,.9*grown*(1.-wing))*swing+n*(open_+slope));
    d=normalize(mix(d,normalize(lies+n*open_),grown*(1.-wing)*(1.-ruff)*smoothstep(.38,.48,s)*smoothstep(.85,.75,s)));
    // Hackles: narrow, and drawn out to a point. Round is for a petal.
    float span=mix(pow(max(0.,sin(pi*min(.98,x*.86+.1))),.8),min(1.,x*5.+.35)*pow(max(0.,1.-x),.62)*1.15,grown*(1.-.5*wing))*width;
    tall*=1.+grown*(1.-wing)*(.05+.4*hash21(vec2(id,6.)));
    if(ruff>.5){tall=mix(.075,.16,low)*smoothstep(.55,.9,mood.w);span*=smoothstep(.55,.9,mood.w);}
    p=c.xyz+n*(c.w+wing*(.085+.028*(3.-scale_.z)))+d*tall*x+b*span*y-n*sq(span*y)*.42/max(.08,c.w)-n*.06*x*x*tall;
    wave=run;
    edgeLight=.12+.2*C.z;
    eyespot=vec4(0.);
    near_=wing>.5?-1.-scale_.z:s;
    vec3 petal_=ramp(.10+.62*pow(s,3.)+.12*F.z)*(.35+.3*s);
    // One by one they turn black; all at once would be mud.
    float blued=smoothstep(0.,.12,grown*1.12-hash21(vec2(id,3.)));
    paint=mix(petal_,vec3(.5+.5*A.x,hash21(vec2(id,8.)),.5),blued);
    if(wing>.5)blued=1.;
    alpha=blued;
    p=(stand*vec4(p,1.)).xyz;
  `,
    {
      order: 1,
      code: `${extras}attribute vec4 scale_;`,
      fragmentCode: seen,
      fragment: /* glsl */ `
      vec3 c=alpha<.999?silk(st,at,paint,1.):vec3(0.);
      if(alpha>.001){
        vec3 n=normalize(cross(dFdx(at),dFdy(at))),eye=normalize(cameraPosition-at);
        if(dot(n,eye)<0.)n=-n;
        vec3 moon=normalize(vec3(.8*evening.x,.55,.05)),key=normalize(vec3(-.8*evening.x,.38,.42));
        float thin=1.-sat(dot(n,eye)),x=st.x,y=st.y*2.-1.,run=x*17.-abs(y)*6.;
        float fine=1.-smoothstep(.2,.55,fwidth(run)),hairs=mix(.8,.45+.7*abs(fract(run)-.5)*2.,fine);
        float root=smoothstep(.0,.5,x),shaft=bell(y*11.);
        float light=.03+.42*sat(dot(n,key)),back=sat(dot(n,moon));
        float down=near_<0.?0.:near_;
        // Black, with a skin of oil on it whose color goes with the angle.
        vec3 oil=film_(thin*.40+.22*down+.10*paint.y-.12);
        vec3 coat=vec3(.010,.012,.018)*(.5+hairs)+oil*(.02+1.1*root*root)*hairs*light*(.2+1.2*paint.y);
        if(near_<0.){
          // The wing: bars of bone and soot.
          float bar=.5+.5*sin(x*31.+4.*y*y+paint.y*9.)*(1.-smoothstep(.5,1.4,fwidth(x)*31.));
          coat=mix(vec3(.012,.011,.014),vec3(.075,.055,.045),bar*bar*.8)*hairs*(.5+2.2*light)+oil*(.05+.6*light)*hairs;
        }
        // Each stands out dark against the next: deep at the root, worn at the margin.
        coat*=(near_<0.?.5+.8*smoothstep(.1,.8,x):mix(.12,.40,smoothstep(.5,.95,near_))+1.15*smoothstep(.2,.85,x))*(.30+1.0*smoothstep(1.,.45,abs(y)))*(.55+.8*paint.y);
        coat+=mix(evening.yzw,oil*2.,.6)*back*(.05+.50*thin*thin)*hairs*smoothstep(.2,.9,x)*(.3+.9*paint.y);
        coat*=1.-.3*shaft;
        c=mix(c,coat,alpha);
      }
      gl_FragColor=vec4(c,1.);`,
    },
  );
  yield;

  // The other flowers of the garden. Once in a while they too have eyes.
  const touch = new Contact(models, seed);
  const court = new Court(w);
  const { dispose } = w;
  w.dispose = () => {
    touch.dispose();
    dispose?.call(w);
  };
  stalks(w, leafLight);
  company(w, { extras, petals: petalGLSL, seen });
  eyes(w, { extras, seen });
  yield;
  const paintBody = (geometry, n, vertex, fragment, order = 1) =>
    batch(w, geometry, n, vertex, {
      order,
      code: `${extras}varying vec3 skin_;uniform vec4 rods[${sticks}];`,
      fragmentCode: `${seen}varying vec3 skin_;`,
      fragment,
    });
  // The stiff short tail that carries the fan, so that no light comes through beside
  // the body. It folds with the fan and goes under the train.
  batch(
    w,
    sheetOf(40, 5),
    1,
    /* glsl */ `
    float a=(st.x-.5)*tau*mix(1.,.74,mood.y),y=st.y,shut=smoothstep(0.,.75,mood.z);
    float r=y*(2.02+.05*sin(a*23.)+.04*sin(a*51.))*mix(1.,1.3,shut);
    a*=mix(1.,mix(1.,.80,smoothstep(.35,.75,y)),mood.y);
    // Behind the flower it is the dark of its calyx, just under the petals.
    float cup=y*1.72*mix(.35,1.,sprout.x);
    float b=a*mix(1.,.09,shut);
    vec3 tail=draped(vec3(r*sin(b),r*cos(b),-1.09-.05*y),r,-a,shut)-vec3(0.,.5,0.);
    tail=mix(rump(0.)-vec3(0.,.05,.06),folded(tail,mood.z,0.),smoothstep(0.,.3,y));
    p=mix(vec3(cup*sin(a),cup*cos(a),.30-1.17*sq(cup/2.09)),tail,mood.y);
    p=(stand*vec4(p,1.)).xyz;
    paint=mix(dye[0]*.012+.001,mix(vec3(.003,.003,.006),vec3(.007,.008,.013),y),mood.y);`,
    { order: 0, code: extras, fragment: 'gl_FragColor=vec4(paint*(.6+.5*noise(st*vec2(190.,3.))),1.);' },
  );
  // Under the feathers.
  paintBody(
    new T.CylinderGeometry(1, 1, 1, 18, 40, true),
    1,
    /* glsl */ `
    vec3 way;
    float s=clamp(position.y+.5,0.,1.);
    vec4 c=along(s,way);
    vec3 side=normalize(vec3(1.,0.,0.)-way*way.x),up=cross(side,way);
    p=c.xyz+(position.x*side+position.z*up)*c.w*mix(.99,.90,mood.w);
    paint=mix(dye[1]*.05,vec3(.006,.008,.014),mood.w);
    p=(stand*vec4(p,1.)).xyz;`,
    'gl_FragColor=vec4(paint,1.);',
  );
  const crown = yield* headShape();
  yield;
  paintBody(
    crown,
    1,
    /* glsl */ `
    paint=position;
    p=(stand*skull*vec4(position,1.)).xyz;
    skin_=mat3(stand)*mat3(skull)*normal;`,
    headFragment,
  );
  paintBody(
    bead(),
    2,
    /* glsl */ `
    float side=mod(id,2.)*2.-1.;
    vec3 q=normalize(position);
    p=vec3(side*${socket[0]},${socket[1]},${socket[2]})+q*vec3(.026,.036,.036);
    paint=q;alpha=side;
    p=(stand*skull*vec4(p,1.)).xyz;`,
    /* glsl */ `
    vec3 q=normalize(paint),eye=normalize(cameraPosition-at);
    float a=acos(clamp(dot(q,normalize(vec3(alpha,.02,.2))),-1.,1.));
    // An ember with a dark rim.
    float fibre=.6+.7*noise(vec2(atan(q.y,q.z)*9.,a*14.));
    vec3 c=mix(vec3(.002),mix(dye[2],vec3(1.,.2,.04),.4)*fibre*(.35+.9*smoothstep(.75,.5,a)),smoothstep(.27,.33,a));
    c*=smoothstep(.95,.72,a);
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,eye)<0.)n=-n;
    vec3 back=reflect(-eye,n);
    c+=evening.yzw*.8*smoothstep(.93,.975,dot(back,normalize(vec3(.35*evening.x,.7,.6))));
    gl_FragColor=vec4(c,1.);`,
  );
  // The crest: wires that sweep back, each with a black blade at its end.
  batch(
    w,
    sheetOf(6, 4),
    36,
    /* glsl */ `
    float plume=floor(id/4.)-4.,part_=mod(id,4.),x=st.x,y=st.y*2.-1.;
    float grown=smoothstep(.55,1.,mood.w);
    float a=plume*.115+.04*sin(2.1*clock+plume)+.10*beatAt.y*plume*.4,tall=(.80-.018*plume*plume+.07*sin(plume*4.7))*grown;
    vec3 up=normalize(vec3(sin(a),cos(a),-.75-.35*beatAt.y+.055*plume)),across=normalize(vec3(cos(a),-sin(a),0.));
    // They stand in the skin of the skull.
    vec3 root=vec3(.009*plume,.145,-.02),wide,run=up;
    float half_;
    if(part_<.5){
      p=root+up*tall*x+vec3(0.,.0,-.22*x*x*tall);
      run=up-vec3(0.,0.,.44*x);wide=across;half_=mix(.0075,.005,x)*grown;
    }else{
      float b=(part_-2.)*.34;
      vec3 d=normalize(up*cos(b)+across*sin(b));
      vec3 e=normalize(across*cos(b)-up*sin(b));
      p=root+up*tall*.96+d*.21*x*grown+vec3(0.,0.,.02*y*y-.203*tall);
      run=d;wide=e;half_=.030*(1.-x)*min(1.,x*6.)*grown;
    }
    // A wire is round, and as thick from the side as from the front; a blade turns to us.
    mat3 way=mat3(stand)*mat3(skull);
    p=(stand*skull*vec4(p,1.)).xyz;
    vec3 flat_=normalize(way*wide),face=normalize(cross(way*run,cameraPosition-p)+flat_*1e-4);
    face*=dot(face,flat_)<0.?-1.:1.;
    p+=normalize(mix(flat_,face,part_<.5?1.:.6))*half_*y*length(way[0]);
    // Bare horn at the skull, and the color of the blade where that begins.
    vec3 blade=film_(.1*plume+.3)*.30;
    paint=part_<.5?mix(vec3(.060,.048,.040),blade*.95+dye[2]*.03,smoothstep(.1,1.,x)):blade*(.35+.8*x);
    alpha=.35+.65*x;`,
    {
      order: 2,
      code: extras,
      fragmentCode: seen,
      fragment: 'gl_FragColor=vec4(paint+evening.yzw*.05*alpha,1.);',
    },
  );
  paintBody(
    new T.CylinderGeometry(1, 1, 1, 9, 5, true),
    sticks / 2,
    /* glsl */ `
    int i=gl_InstanceID*2;
    vec3 a=rods[i].xyz,b=rods[i+1].xyz,d=normalize(b-a+vec3(1e-4,0.,0.)),e=normalize(cross(d,vec3(.9,.1,.3))),f=cross(e,d);
    p=mix(a,b,position.y+.5)+(position.x*e+position.z*f)*mix(rods[i].w,rods[i+1].w,sq(position.y+.5)*(3.-2.*(position.y+.5)));
    // Bark at first, then horn and black feathers.
    paint=mix(vec3(.05,.045,.03),gl_InstanceID%6==0?vec3(.012,.014,.022):vec3(.022,.019,.021),smoothstep(.3,.8,mood.w));
    alpha=position.y+.5;
    p=(stand*vec4(p,1.)).xyz;`,
    `vec3 n=normalize(cross(dFdx(at),dFdy(at)));if(dot(n,cameraPosition-at)<0.)n=-n;
     vec3 eye=normalize(cameraPosition-at);
     float thin=1.-sat(dot(n,eye)),plate=mix(1.,.8+.4*abs(fract(at.y*17.)-.5)*2.,1.-smoothstep(.2,.6,fwidth(at.y*15.)));
     vec3 moon=normalize(vec3(.75*evening.x,.62,-.2));
     gl_FragColor=vec4(paint*plate*(.3+1.8*sat(dot(n,normalize(vec3(-.5*evening.x,.4,.7)))))+evening.yzw*sat(dot(n,moon))*(.02+.30*thin*thin)*plate,1.);`,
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
    paint=mix(dye[2],dye[0],age)+.04;
    size=(.016+.018*lightBand(idx)+.006*A.z)*(1.-.62*age);
    alpha=falloff(age)*(.213+.41*lightLevel.z+.21*B.w)*(1.-mood.w);
  `,
    { code: 'uniform vec4 mood;' },
  );

  const heavy = [new Spring(), new Spring()];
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
    // It calls them once: it bows, and a shudder goes out through its train.
    if (omen.value.y >= 0 && called !== tale.lap && tale.act === 'show') {
      called = tale.lap;
      tale.call();
    }
    // A petal has weight: it does not jump when the drum does.
    heavy[0].step(punch[0], 11, dt);
    heavy[1].step(punch[1] * w.meter.response.inflect[0], 11, dt);
    tale.step(dt, { hit, beat, rare: omen.value.x });
    moved += tale.shift;
    // They look on for as long as the fan is open.
    const watched = called === tale.lap && (tale.act === 'show' || tale.act === 'portrait');
    court.step(dt, { on: watched, travel: tale.travel, beat });
  });
  const Z = new T.Vector3(),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    head = new T.Vector3(),
    move = new T.Matrix4(),
    eye = [0, 0, 8].map((x) => new Spring(x)),
    aim = [0, 0, 0].map((x) => new Spring(x)),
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
      const a = h * mix(0.85, 0.2, k),
        far = mix(3.5, 7, smooth(0.42, 1, k)) + 1.6 * (1 - smooth(0, 0.3, k));
      return [
        [head.x + far * sin(a), head.y - 0.1, head.z + far * cos(a)],
        [head.x * 0.8, head.y - 0.22 - 0.2 * (far - 3.5), head.z - 0.15],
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
    u.watch.value.set(tale.watch, tale.blink, tale.look[0], tale.wink);
    u.stem.value = tale.stem;
    u.heave.value.set(heavy[0].x, heavy[1].x);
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
      eye[0].x -= moved;
      aim[0].x -= moved;
      moved = 0;
    }
    // The seat has weight too: it starts slowly, so that the way from the close view
    // to the wide one is a flight and never a cut.
    const rate = still ? 1.2 : act === 'turn' ? 3.8 : act === 'portrait' ? 2.5 : act === 'fold' ? 2.2 : 3.1;
    for (let i = 0; i < 3; i++) {
      if (!set) [eye[i].x, aim[i].x] = [from[i], to[i]];
      eye[i].step(from[i], rate, dt);
      aim[i].step(to[i], rate, dt);
    }
    set = true;
    w.view(eye.map((s) => s.x), aim.map((s) => s.x), 44, 1.08);
  });
  w.hero = () =>
    tale.act === 'flower' || tale.act === 'show' ? { at: [0, tale.up, 0], radius: 2.55 * tale.size, turn: turned } : null;
  return w;
});
