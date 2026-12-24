import * as T from 'three';
import { TAU } from '../random.js';
import { uniform } from '../world.js';
import { Contact, contactGLSL } from './contact.js';
import { cargo, slot } from './octopus-hold.js';
import { radiusAt, tall } from './octopus-pots.js';
import { scatter } from './stage.js';

// The sand answers what comes down on it. The time course of a pot's landing
// is the recorded knock. The grit, the ring a foot leaves and where things
// touch are written here.
const bursts = 4,
  grains = 36,
  prints = 24;

export const sandGLSL = /* glsl */ `
${contactGLSL}
uniform float sandNow;
uniform vec4 prints[${prints}];
// x: the height pressed into the sand or thrown up round it, y: shadowed.
vec2 pressed(vec3 p){
  vec3 h=touched(p,sandNow);
  vec2 o=vec2(.45*h.x,0.);
  for(int i=0;i<${prints};i++){
    vec4 f=prints[i];
    float age=sandNow-f.w;
    if(f.z<=0.||age<0.||age>20.||abs(p.x-f.x)>3.*f.z||abs(p.z-f.y)>3.*f.z) continue;
    float d=length(p.xz-f.xy)/f.z+.16*(noise(p.xz*19.)-.5);
    if(d>2.) continue;
    float worn=1.-smoothstep(9.,20.,age);
    o.x+=worn*f.z*(.13*bell((d-1.18)*3.4)-.1*(1.-smoothstep(.5,1.05,d)));
    o.y+=worn*(.45*bell((d-.98)*5.)+.18*(1.-smoothstep(.6,1.1,d)));
  }
  return o;
}
`;

export function sandContact(w, models, seed) {
  const u = w.uniforms;
  const touch = (w.touch = new Contact(models, seed, u));
  const { dispose } = w;
  w.dispose = () => {
    touch.dispose();
    dispose?.call(w);
  };
  u.sandNow = uniform(0);
  u.prints = uniform(Array.from({ length: prints }, () => new T.Vector4(0, 0, 0, 0)));
  u.spray = uniform(Array.from({ length: bursts }, () => new T.Vector4(0, 0, -99, 0)));
  u.sprayPower = uniform(new Float32Array(bursts));
  // A pot hops a hand's breadth; the one the arms carry is heavier and higher.
  const small = touch.knock('cargo', { vn: 0.8, tilt: 0.15, spin: 0.15, size: 1, g: 16 });
  const big = touch.knock('carried', { vn: 0.75, tilt: 0.12, spin: 0.1, size: 1.8, g: 9 });
  const o = new Float64Array(6);
  const bounce = (e, age) => {
    if (age < 0 || age > e.duration) return 0;
    const end = e.at(e.duration, o)[2];
    return Math.max(0, e.at(age, o)[2] - end);
  };
  const was = new Float32Array(cargo.length),
    fell = new Float64Array(cargo.length).fill(-99),
    round = new Float64Array(8),
    at = [0, 0, 0];
  let now = 0,
    printed = 0,
    sprayed = 0,
    sets = 0,
    set = -99;
  const print = (x, z, radius) => u.prints.value[printed++ % prints].set(x, z, radius, now);
  const spray = (x, z, radius, power) => {
    u.sprayPower.value[sprayed % bursts] = power;
    u.spray.value[sprayed++ % bursts].set(x, z, now, radius);
  };
  const land = (x, z, radius, e, power) => {
    at[0] = x;
    at[2] = z;
    touch.mark(at, power, 2.2 * radius, e);
    print(x, z, radius);
  };

  scatter(
    w,
    bursts * grains,
    /* glsl */ `
    int b=idx/${grains};
    vec4 s=spray[b];
    float age=sandNow-s.z;
    float h=fract(id*.61803),h2=fract(id*.75488),h3=fract(id*.56984);
    if(age<0.||s.w<=0.){size=0.;p=vec3(0.,-60.,0.);}
    else{
      float power=sprayPower[b],a=tau*(float(idx%${grains})+1.7*h)/${grains}.;
      // Thrown from under the rim; each falls back and lies where it fell.
      float rise=(1.+2.2*h3*h3)*power,fall=2.*rise/7.,t=min(age,fall);
      float far=s.w*(.95+.2*h)+(.3+1.1*h2*h2)*t*power;
      p=vec3(s.x+cos(a)*far,.012+rise*t-3.5*t*t,s.y+sin(a)*far);
      size=(.012+.05*h*h*h)*(.5+.5*power);
      angle=a+t*(h-.5)*9.;
      paint=mix(vec3(.07,.05,.034),vec3(.27,.2,.12),h2);
      shape=vec2(1.,.6+.35*h3);
    }
  `,
    {
      glow: false,
      order: 6,
      code: `uniform float sandNow,sprayPower[${bursts}];uniform vec4 spray[${bursts}];`,
      fragment: /* glsl */ `
      float a=atan(st.y,st.x),edge=.78+.22*sin(3.*a+paint.r*40.)*sin(2.*a+paint.g*70.);
      if(length(st)>edge)discard;
      gl_FragColor=vec4(paint*(.55+.75*clamp(dot(st,vec2(-.4,.9))+.35,0.,1.)),1.);
    `,
    },
  );

  return {
    // Once a step, after the tale.
    step(t, tale) {
      now = u.sandNow.value = t;
      touch.step(t, w.foresight.calm);
      const home = Math.round(tale.pots[1].x / slot);
      for (let k = 0; k < cargo.length; k++) {
        const h = tale.hops[k];
        if (was[k] > 0 && h === 0) {
          fell[k] = t;
          const [x, z, , size] = cargo[k];
          land(home * slot + x, z, radiusAt(tale.order[0], 0) * size, small, 0.8);
        }
        was[k] = h;
      }
      if (tale.sets !== sets) {
        sets = tale.sets;
        set = t;
        const pot = tale.pots[1];
        // The heavy one rams a wide crater, rimmed beyond its belly, and throws grit.
        const foot = radiusAt(pot.kind, 0);
        land(tale.now.potX, 0, 1.75 * foot, big, 1);
        print(tale.now.potX, 0, 1.2 * foot);
        spray(tale.now.potX, 0, 1.5 * foot, 1);
      }
      // Each arm that walks leaves a dimple where its tip comes down.
      for (let i = 0; i < 8; i++) {
        const foot = (tale.now.gait + i * 2.36) / TAU,
          r = foot - Math.floor(foot);
        if (tale.act === 'carry' && tale.now.stride > 0.4 && r < round[i] - 0.5) {
          const a = ((i + 0.5) * Math.PI) / 4;
          const reach = radiusAt(tale.pots[1].kind, 1.15) + 0.017 + 0.24 + 0.42 * 0.4;
          const x = tale.now.potX + reach * Math.cos(a) + 0.34,
            z = reach * Math.sin(a);
          print(x, z, 0.13);
        }
        round[i] = r;
      }
    },
    // The height of each cargo pot: its hop, then the knock of coming down.
    hop(k, h) {
      return 4 * h * (1 - h) + (h > 0 ? 0 : bounce(small, now - fell[k]) / 0.3);
    },
    carried: (fraction) => bounce(big, now + (fraction - 1) / 30 - set),
  };
}
