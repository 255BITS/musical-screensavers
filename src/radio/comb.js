import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { studio, sheet, scatter, additive } from './stage.js';
import { omens } from './dream.js';
import { water, normals } from './ocean.js';

const others = 12;

// The song as it was, one column to a band. Everything that travels here, the
// pulses down the combs and out along the rainbow, is read from this strip.
function recording(w) {
  const { meter, uniforms: u } = w;
  const strip = new T.DataTexture(meter.history, 12, 128, T.RedFormat, T.FloatType);
  strip.needsUpdate = true;
  u.roll = uniform(strip);
  u.rollAt = uniform(127);
  w.simulations.push(() => (strip.needsUpdate = true));
  w.updates.push((_, fraction) => (u.rollAt.value = meter.head - 1 + fraction + 128));
  const { dispose } = w;
  w.dispose = () => {
    strip.dispose();
    dispose?.call(w);
  };
}

const animal = /* glsl */ `
uniform highp sampler2D roll;
uniform float rollAt;
uniform vec4 heroAt,ray,fan;
uniform mat3 heroFrame;
// Band k, that many seconds ago.
float heard(int k,float ago){
  float x=rollAt-clamp(ago,0.,4.1)*30.;
  int n=int(floor(x));
  float a=texelFetch(roll,ivec2(k,n&127),0).r,b=texelFetch(roll,ivec2(k,(n+1)&127),0).r;
  return mix(a,b,x-float(n));
}
// The rainbow, from red at 0 to violet at 1.
vec3 spectral(float x){
  x=sat(x);
  vec3 c=vec3(1.,.06,.05)*bell((x-.04)*5.2)+vec3(1.,.45,.02)*bell((x-.24)*6.6)+vec3(.62,.8,.03)*bell((x-.4)*7.4)
    +vec3(.04,1.,.3)*bell((x-.54)*7.)+vec3(.02,.5,1.)*bell((x-.71)*6.6)+vec3(.42,.1,1.)*bell((x-.91)*5.6);
  return c;
}
// How the light leaves the animal. fan: the middle of the rainbow, how wide it
// is, its strength. Wide open it is a wheel and closes on itself.
vec3 splitAt(vec2 d,out float lane){
  float r=length(d),a=atan(d.y,d.x)-fan.x;
  a=mod(a+pi,tau)-pi;
  float wheel=smoothstep(2.4,5.6,fan.y);
  float x=.5-a/fan.y;
  // Two halves that mirror each other, so that the wheel has no seam.
  float y=abs(mod(a+.5*pi+pi,tau)-pi)/pi;
  float edge=smoothstep(0.,.07,x)*smoothstep(1.,.93,x);
  x=mix(x,y,wheel);
  edge=mix(edge,1.,wheel);
  lane=clamp(x,0.,1.)*11.;
  int k=int(floor(lane));
  float f=lane-float(k);
  f=f*f*(3.-2.*f);
  float ago=r/fan.w;
  // A note swells and fades as it goes. It has no hard front.
  float level=0.;
  for(int i=0;i<4;i++){
    float when=ago+.075*float(i)-.02;
    level+=.25*mix(heard(k,when),heard(min(k+1,11),when),f);
  }
  float note=smoothstep(.14,.78,level);
  return spectral(x)*edge*(.13+1.5*note*note);
}
`;

// The body: a sack of clear jelly that opens at the bottom, with eight rows of
// beating plates from the crown to the lip.
const body = /* glsl */ `
${animal}
vec3 origin;
float size,drift,dim,wide;
bool hero;
mat2 tilt,rolls;
vec3 caught;
void creature(int n){
  hero=n==0;
  readFields(n*95+89);
  float i=float(n);
  drift=swift*.53+2.*A.x+i*2.4;
  dim=1.;
  caught=vec3(0.);
  wide=hero?ray.w:0.;
  if(hero){origin=heroAt.xyz;size=heroAt.w;dim=ray.z;return;}
  float age=fract(.147*i+.012*swift+.21);
  tilt=turn(.51*sin(drift*.44)+.5*E.x);
  rolls=turn(.121*drift+.56*C.y);
  size=(.42+.5*fract(i*.616)+.1*F.y)*falloff(age)+.0001;
  // They keep out of the great mouth.
  dim=1.-smoothstep(.1,.6,ray.w);
  float side=n%2==0?-1.:1.;
  origin=vec3(side*(3.3+5.4*fract(i*.353)+.31*C.x),13.*age-6.4,-1.9-.5*i+.9*E.y);
  origin.x+=.96*sin(.61*drift+.82*age);
  // Whoever drifts through the rainbow takes its color there.
  float lane;
  vec2 seen=origin.xy*8.45/(8.45-origin.z)-heroAt.xy;
  caught=splitAt(seen,lane)*fan.z*smoothstep(1.5,3.,length(seen))*smoothstep(12.,4.,length(seen));
}
vec3 carry(vec3 p){
  if(hero)return origin+heroFrame*(p*size);
  p.xz=rolls*p.xz;
  p.xy=tilt*p.xy;
  return origin+p*size;
}
vec3 surface(float a,float v){
  float t=sin(.5*pi*v);
  float r=.8*sqrt(max(0.,1.-pow(t,2.6)))*(1.-.2*sq(1.-t));
  // It swims by the combs. The sack only breathes.
  r*=1.+.045*sin(1.6*drift-3.6*t)+.03*punch.x*sin(pi*t);
  r*=1.-.035*cos(8.*a);
  r+=(1.-t)*(1.-t)*(.42*wide+.05*sin(3.*a+1.3*drift)+.03*sin(5.*a-1.9*drift));
  float y=-1.12+2.17*t+.05*(1.-t)*sin(2.*a+drift);
  y-=.1*bell((1.-t)*5.)*bell(r*7.);
  return vec3(1.1*r*cos(a),y,.9*r*sin(a));
}
`;

const jelly = /* glsl */ `
${normals}
${animal}
varying vec3 tint;
`;

export function comb(models, seed) {
  const w = studio(models, seed, 'comb', { bloom: 0.17, exposure: 0.98 });
  w.palette([0x2161ee, 0x3ff7ff, 0xff3994], [0x7326df, 0x15fef6, 0xff713e], [0x0e74e2, 0xed66ff, 0x31ffbd]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  water(w, true, true);
  recording(w);
  const u = w.uniforms;
  u.heroAt = uniform(new T.Vector4(0, 0, 0, 2));
  u.heroFrame = uniform(new T.Matrix3());
  // ray: the way the sunbeam comes, how clear the glass is, how open the mouth.
  u.ray = uniform(new T.Vector4(0.6, 1, 1, 0));
  u.fan = uniform(new T.Vector4(-0.5, 0.6, 1, 4.4));
  const omen = omens(w, { rest: 36, first: 15, rise: 3, hold: 9, fall: 3 });
  // One sheet across the picture holds the sunbeam and what becomes of it.
  sheet(
    w,
    1,
    1,
    1,
    `
    p=vec3((st.x*2.-1.)*17.+heroAt.x,(st.y*2.-1.)*13.+heroAt.y,heroAt.z-.35);
    paint=vec3(p.xy-heroAt.xy,0.);
  `,
    {
      order: -1,
      code: animal,
      material: additive,
      fragmentCode: animal,
      fragment: `
      vec2 d=paint.xy;
      float r=length(d);
      float lane;
      vec3 c=splitAt(d,lane);
      float grain=.72+.56*noise(vec2(lane*5.+.2*swift,r*1.4-1.1*swift));
      // Fine rays near every color, and dust that drifts through them.
      float a=atan(d.y,d.x);
      grain*=.8+.4*noise(vec2(a*70.,.3*swift));
      c*=grain*exp(-.105*r)*smoothstep(.35,1.5,r);
      // White light comes in. It is brighter with every beat.
      vec2 way=vec2(cos(ray.x),sin(ray.x));
      float along=-dot(d,way),off=dot(d,vec2(-way.y,way.x));
      float hit=0.;
      for(int k=0;k<4;k++)hit+=.25*heard(k,max(0.,.3-along*.03));
      float beam=(bell(off*4.6)+.35*bell(off*1.9))*smoothstep(-.3,.9,along)*(.75+.4*noise(vec2(off*9.,along*.7+2.*swift)));
      beam+=.9*bell(off*13.)*smoothstep(-.1,1.4,along);
      vec3 white=vec3(1.,.95,.84)*beam*(.36+.85*hit)*ray.y*exp(-.03*along);
      gl_FragColor=vec4((c*fan.z+white)*.8,1.);
    `,
    }
  );
  const glass = { material: additive, fragmentCode: jelly };
  sheet(
    w,
    others + 1,
    112,
    56,
    `
    creature(idx);
    float a=st.x*tau;
    p=carry(surface(a,st.y));
    paint=mix(dye[0],dye[1],sat(st.y+.23*A.y+.19*E.w));
    tint=caught;
    alpha=(hero?1.:.75+.2*D.w)*dim;
  `,
    {
      ...glass,
      code: body + 'varying vec3 tint;',
      fragment: `
      vec3 v=normalize(cameraPosition-at),n=viewNormal(at);
      float close=smoothstep(.15,1.6,distance(at,cameraPosition));
      float edge=pow(1.-sat(dot(n,v)),2.6);
      // Half of the space between two combs, folded over.
      float sector=st.x*8.,s=abs(fract(sector)-.5);
      vec2 q=vec2(s*3.2+.17*floor(sector),st.y*7.5);
      q+=.45*vec2(noise(q*2.+3.),noise(q.yx*2.));
      float web=1.-abs(2.*noise(q*1.7)-1.);
      float vein=pow(web,14.)*smoothstep(1.,.8,st.y);
      float pearl=smoothstep(.9,.99,noise(vec2(st.x*190.,st.y*90.)));
      // Oil colors, as on a soap bubble.
      float film=dot(n,v)*1.7+.6*noise(vec2(st.x*24.,st.y*5.+.2*swift))+.1*wash.x;
      vec3 oil=.5+.5*cos(tau*(film+vec3(0.,.33,.67)));
      vec3 c=paint*(.035+.34*edge)+oil*(.02+.23*edge);
      c+=mix(paint,dye[2],.55)*vein*(.1+.34*heard(int(floor(sector*1.5)),(1.-st.y)*1.2));
      c+=vec3(.7,.9,1.)*pearl*.05;
      float lip=bell((st.y-.008)*85.);
      c+=mix(dye[1],vec3(1.),.4)*lip*.42;
      vec3 sun=normalize(vec3(-cos(ray.x),-sin(ray.x),.55));
      c+=(1.-sat(1.4*ray.w))*vec3(1.,.97,.92)*(1.3*pow(sat(dot(n,normalize(v+sun))),120.)+.12*pow(sat(dot(n,normalize(v+sun))),9.));
      c+=tint*(.12+.8*edge+.4*vein);
      gl_FragColor=vec4(c*close,alpha);
    `,
    }
  );
  // The plates of the big one are there one by one. They are rows of oars, and
  // every oar is a grating: its color is only the angle of the light.
  const plates = 84;
  sheet(
    w,
    8 * plates,
    6,
    4,
    `
    int row=idx/${plates},j=idx%${plates};
    vec4 own=A;
    creature(0);
    float k=(float(j)+.5)/${plates}.,v=.96-.86*k;
    float a=tau*(float(row)+.5)/8.;
    vec3 c0=surface(a,v),down=normalize(surface(a,v-.012)-c0);
    vec3 side=normalize(surface(a+.02,v)-c0),out1=normalize(cross(side,down));
    if(dot(out1,vec3(c0.x,0.,c0.z))<0.)out1=-out1;
    float ago=1.5*k;
    float note=smoothstep(.2,.85,heard(int(float(row)*1.5),ago));
    // One oar after another, from the crown down.
    float phase=tau*(k*5.5-1.15*swift*.62)+.6*own.x;
    float swing=.62+.6*sin(phase)+.35*note*sin(phase+.7);
    float len=.03*(.8+.3*falloff(k));
    float broad=(.076-.026*wide)*(.35+.65*smoothstep(0.,.2,k))*(1.-.35*smoothstep(.75,1.,k));
    float x=st.x*2.-1.,y=1.-st.y;
    vec3 fan1=side*x*broad*(1.+.16*y)+normalize(down*cos(swing)+out1*sin(swing))*y*len;
    p=carry(c0+out1*.012+fan1);
    vec3 face=heroFrame*normalize(cross(side,down*cos(swing)+out1*sin(swing)));
    vec3 v0=normalize(cameraPosition-p),sun=normalize(vec3(-cos(ray.x),-sin(ray.x),.55));
    vec3 along=heroFrame*normalize(down*cos(swing)+out1*sin(swing));
    float grating=1.15*dot(along,v0+sun)+.16*x*x+.1*y+.22*float(row)/8.+.12*wash.x;
    paint=.03+spectral(fract(grating))*1.1;
    paint=mix(paint,vec3(1.,.97,.93),.12*note);
    float facing=abs(dot(face,v0));
    alpha=(.1+.16*facing+.85*note*note+.3*bell(2.2*sin(.5*phase)))*dim;
    // Seen from the crown the oars lie one on another.
    alpha*=1.-.55*smoothstep(3.,6.,fan.y)*(1.-smoothstep(0.,.5,wide));
    tint=vec3(x,y,note);
  `,
    {
      code: body + 'varying vec3 tint;',
      material: additive,
      fragmentCode: jelly,
      fragment: `
      float close=smoothstep(.35,1.6,distance(at,cameraPosition));
      float hair=.5+.5*cos(tint.x*64.);
      float tip=.55+.9*tint.y*tint.y;
      float ends=1.-smoothstep(.86,1.,abs(tint.x));
      gl_FragColor=vec4(paint*tip*mix(1.,.55+.9*hair,.6)*ends*close,alpha*.8);
    `,
    }
  );
  // The small ones wear theirs as a ribbon.
  sheet(
    w,
    others * 8,
    3,
    44,
    `
    int row=idx%8;
    creature(1+idx/8);
    float x=st.x*2.-1.,k=1.-st.y;
    float a=tau*(float(row)+.5)/8.+x*.1*falloff(st.y);
    p=carry(surface(a,.1+.86*st.y)*1.012);
    paint=vec3(x,k,drift);
    float note=smoothstep(.2,.85,heard(int(float(row)*1.5),1.2*k));
    alpha=(.45+1.5*note*note)*dim;
    tint=caught;
  `,
    {
      ...glass,
      code: body + 'varying vec3 tint;',
      fragment: `
      float phase=1.3*paint.y-.42*swift+.2*paint.z;
      float r=40.*paint.y;
      float plate=.4+.6*(.5+.5*cos(tau*r))/(.5+1.7*fwidth(r));
      vec3 c=spectral(fract(phase))*(.7+.9*bell(2.4*sin(pi*(phase*1.7))));
      c=mix(c,tint*2.2,sat(1.6*dot(tint,vec3(.4))));
      gl_FragColor=vec4(c*plate*bell(paint.x*1.5),alpha*.8);
    `,
    }
  );
  // Sparks that leave the plates and follow the colors out.
  scatter(
    w,
    2600,
    `
    float k=fract(id*.61803),age=fract(id*.7549+.19*swift);
    float a=fan.x+fan.y*(.5-k)*.94;
    float r=1.3+9.*age;
    float level=heard(int(k*12.),r/fan.w);
    p=vec3(heroAt.xy+r*vec2(cos(a),sin(a)),heroAt.z+1.4*(fract(id*.4142)-.5)*age);
    p.xy+=.25*age*A.xy+.12*vec2(sin(id+swift),cos(id*1.7+swift));
    size=(.012+.02*pow(fract(id*.2371),4.))*(1.+1.2*level);
    // The wheel closes on itself, as the light behind it does.
    float wheel=smoothstep(2.4,5.6,fan.y);
    float b=mod(a-fan.x+1.5*pi,tau)-pi;
    paint=mix(spectral(k),spectral(abs(b)/pi),wheel)+.12;
    alpha=falloff(age)*(1.-age)*(.12+1.1*level*level)*fan.z;
  `,
    { points: true, code: animal, order: 6 }
  );
  const euler = new T.Euler(),
    turn = new T.Quaternion(),
    basis = new T.Matrix4(),
    axis = new T.Vector3();
  const ease = (x) => smooth(0, 1, clamp(x));
  const hand = w.design[9] + 0.4 * w.design[5] < 0 ? -1 : 1;
  const first = 0.5 + 0.5 * w.design[7],
    steep = 0.42 + 0.34 * w.design[8];
  w.updates.push(() => {
    const t = w.time,
      clock = u.clock.value,
      v = w.movement.pose,
      { x: rare, y: age } = omen.value;
    // Now and then it turns its crown to the room. The eight rows make a star
    // and the rainbow opens until it is a wheel.
    const round = (clock + 9 * first) % 31;
    let crown = ease((round - 13) / 3.6) * ease((27 - round) / 3.6);
    if (!still) crown *= 1 - rare;
    else crown = Math.max(crown, rare);
    // Beroe does not sting, it swallows. Now it is our turn.
    // It comes in over us, and later drifts up again from below.
    const swallowing = !still && rare > 0 && age < 11.6;
    const eat = swallowing ? ease(age / 2.6) * ease((11.6 - age) / 0.2) : 0;
    const near = swallowing ? ease((age - 1.6) / 3.6) : 0;
    const past = swallowing ? ease((age - 10.1) / 1.5) : 0;
    const back = still || rare <= 0 || swallowing ? 0 : 1 - ease((age - 11.6) / 2.2);
    const eyeZ = 8.45 + 0.7 * v[6];
    const sway = 0.5 * Math.sin(0.23 * t);
    const away = 1 - Math.max(eat, near * (1 - past));
    const at = u.heroAt.value;
    at.set(
      away * (hand * -1.15 * (1 - 0.8 * crown) + sway),
      away * (0.12 + 0.3 * Math.sin(0.53 * t) + 0.2 * v[5]) - 3.6 * back,
      near * (eyeZ - 2.1) + past * 11 - 7 * back,
      mix(2.05 + 0.1 * v[4], 3.5, near) * (1 + 0.12 * crown)
    );
    const tip = 0.3 * Math.sin(0.31 * t) + 0.12 * v[5];
    euler.set(
      mix(mix(tip, 1.32, crown), -Math.PI / 2, eat),
      0.22 * t + 0.4 * v[8],
      (hand * 0.34 + 0.22 * Math.sin(0.27 * t)) * (1 - crown) * (1 - eat),
      'ZXY'
    );
    turn.setFromEuler(euler);
    u.heroFrame.value.setFromMatrix4(basis.makeRotationFromQuaternion(turn));
    u.ray.value.set(
      hand > 0 ? -steep + 0.08 * Math.sin(0.19 * t) : Math.PI + steep + 0.08 * Math.sin(0.19 * t),
      (1 - 0.75 * crown) * (1 - near),
      1 - back * 0.8,
      eat * 0.8 * (1 - past)
    );
    const aim = -0.36 + 0.13 * Math.sin(0.21 * t) + 0.1 * v[9];
    u.fan.value.set(
      hand > 0 ? aim : Math.PI - aim,
      mix(0.78 + 0.1 * v[10], 2 * Math.PI, Math.max(crown, near)),
      mix(0.85, 0.62, Math.max(crown, near)) * (1 - back * back) * (1 - past),
      4.4
    );
    axis.set(still ? 0 : 0.7 * Math.sin(0.17 * t) + 0.4 * v[4], 0.5 * v[5] * away, eyeZ);
    w.view([axis.x * away, axis.y, axis.z], [0.3 * v[5] * away, 0, 0], 42, 1.3);
  });
  w.hero = () => {
    const { x, y, z, w: s } = u.heroAt.value;
    return { at: [x, y, z], radius: 0.92 * s, turn: euler.z };
  };
  return w;
}
