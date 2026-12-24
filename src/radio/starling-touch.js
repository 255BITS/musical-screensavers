import * as T from 'three';
import { mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { Contact } from './contact.js';
import { scatter } from './stage.js';
import { DEEP, LENGTH } from './starling-tale.js';

// What the lake, the sun and the birds do when something touches them. The time
// course of an answer is the recorded knock; where things meet, and the water
// that pours off the whale, are written here.
export const PATS = [52.5, 55.1, 57.7].map((t) => t + 0.02);
const rate = 3.55; // how fast the whale comes on, in yards a second
const far = -35;

export function starlingTouch(w, models, seed) {
  const u = w.uniforms;
  const touch = (w.touch = new Contact(models, seed, u));
  const { dispose } = w;
  w.dispose = () => {
    touch.dispose();
    dispose?.call(w);
  };
  u.lakeNow = uniform(0);
  u.wake_ = uniform([new T.Vector4(), new T.Vector4()]); // where the whale is through the water
  u.shed_ = uniform(new T.Vector4()); // nose, where it breaks out, where back is, how much
  u.pawAt = uniform(new T.Vector3(0.47, 0.47, 0));
  u.squash_ = uniform(new T.Vector3(1, 0, 0));
  u.startle_ = uniform(new T.Vector4(0, 0, 0, 0));
  const swell = touch.knock('whale', { vn: 1.1, tilt: 0.2, spin: 0.4, size: 5, g: 9, slow: 1.6 });
  const tap = touch.knock('pat', { vn: 1, tilt: 0.25, spin: 0.3, size: 3, g: 14, slow: 1.3 });
  // The same course that a surface is given: nothing, a give, and back.
  const give = (age) => {
    const x = (age / tap.duration) * 47;
    if (x <= 0 || x >= 47) return 0;
    const i = Math.floor(x);
    return mix(tap.course[4 * i], tap.course[4 * i + 4], x - i);
  };
  let now = 0,
    next = 0,
    last = -1;

  scatter(
    w,
    1400,
    /* glsl */ `
    // Water pours off the whole of its back, in ragged falls of uneven length
    // that lean the way they are going.
    float h2=fract(id*.75488),h3=fract(id*.91731);
    float s=pow(fract(id*.754877),1.2)*${LENGTH}.,side=fract(id*.56984)*2.-1.,j=fract(id*.3819);
    float fallen=fract(id*.618+clock*(.8+.5*j));
    float life=fallen*.95;
    float u_=shed_.x-${rate}*life-s;
    float out_=(u_-shed_.y)/${rate};
    float rise=whale_.w-9.;
    float turn_=clamp((max(0.,u_-whale_.w)+min(0.,u_-rise))/${DEEP.toFixed(1)},-2.6,2.6);
    vec2 c=vec2(clamp(u_,rise,whale_.w),whale_.y-${DEEP.toFixed(1)})+${DEEP.toFixed(1)}*vec2(sin(turn_),cos(turn_));
    vec2 up=vec2(sin(turn_),cos(turn_));
    float girth=2.9*pow(sat(s/${LENGTH}.*6.5),.5)*mix(1.,.2,smoothstep(.2,.96,s/${LENGTH}.));
    c+=up*girth*(.95-.55*side*side);
    float z=girth*side*.9;
    float run=(.6+1.4*j)*life,fall=(5.+4.*h2)*life*life;
    vec3 from=vec3(c.x+run,c.y+1.2*h2*life-fall,${far.toFixed(1)}+z*(1.+.7*life));
    float wet_=shed_.w*step(0.,out_)*exp(-out_/3.5);
    bool on=wet_>.06&&from.y>.1&&fract(id*.27)<.3+.5*wet_;
    p=on?vec3(from.x*cove.z,from.y,from.z):vec3(0.,-60.,0.);
    size=on?(.1+.34*h3*h3)*(.6+.4*wet_):0.;
    shape=vec2(.42+.2*h2,1.+1.2*life);
    // Along the way it is moving just now.
    angle=atan(cove.z*(.6+1.4*j),max(.5,2.*(5.+4.*h2)*life-1.2*h2))+.3*(h3-.5);
    paint=mix(vec3(.42,.52,.72),vec3(1.25,.9,.6),day_.x*(.55+.45*j));
    alpha=smoothstep(0.,.1,life)*min(1.,1.5*wet_)*(.55+.45*h3);
  `,
    {
      glow: false,
      order: 7,
      code: 'uniform vec4 whale_,shed_,day_,cove;',
      fragment: /* glsl */ `
      // A tongue of water: heavy at its foot, torn and thinning behind.
      float t=st.y*.5+.5,half_=mix(.95,.1,t);
      float x=st.x+.22*sin(5.*t+paint.r*40.)+.12*sin(13.*t+paint.g*70.);
      float a=1.-smoothstep(half_*.35,half_,abs(x));
      a*=smoothstep(1.,.4,t)*smoothstep(-1.,-.75,st.y)*(.65+.35*sin(11.*t+paint.b*90.));
      gl_FragColor=vec4(paint*(1.+.35*(1.-smoothstep(0.,.5,abs(x+.3)))),alpha*a*.85);
    `,
    },
  );

  return {
    // Once a step, after the tale.
    step(t, tale) {
      now = u.lakeNow.value = t;
      touch.step(t, w.foresight.calm);
      const before = last;
      last = tale.t;
      if (tale.whale >= 0 || before < 0 || tale.t < before) return;
      for (const at of PATS)
        if (before < at && tale.t >= at) {
          const s = u.sunAt.value;
          touch.mark([s.x, 0, s.z + 2], 0.6, 4, tap, 10);
        }
    },
    // Where the sun gives way under the paw, and where the pad lands on it.
    pat(s, sun, side, offset) {
      let dip = 0,
        push = 0;
      if (s.t !== undefined && s.cat > 0) {
        for (let k = 0; k < PATS.length; k++) {
          const at = PATS[k];
          const c = give(s.t - at);
          if (k < 2) dip += c;
          push += Math.abs(c);
        }
      }
      // Struck, it goes: up and away, and comes back.
      sun.y += 2.4 * dip;
      sun.x -= side * 1.7 * dip;
      // In the cat's own units, its shoulder at (.13, .55).
      const cx = (sun.x * side - (offset - 7)) / 10.4,
        cy = sun.y / 10.4;
      const dx = 0.13 - cx,
        dy = 0.55 - cy,
        d = Math.hypot(dx, dy) || 1,
        r = (sun.w * (1 - Math.min(0.06, 0.1 * push)) + 0.2) / 10.4;
      const x = cx + (dx / d) * r,
        y = cy + (dy / d) * r;
      u.pawAt.value.set(x, y, 0);
      // The give under the pad is slight and over at once: the same recorded
      // course, run three times as fast.
      let squash = 0;
      if (s.t !== undefined && s.cat > 0) for (const at of PATS) squash += Math.abs(give(3 * (s.t - at)));
      u.squash_.value.set((side * dx) / d, dy / d, Math.min(0.08, 0.12 * squash));
      let age = 9;
      if (s.t !== undefined) for (const at of PATS) if (s.t >= at && s.t - at < age) age = s.t - at;
      u.startle_.value.set(
        side * (offset - 7 + 10.4 * x),
        10.4 * y,
        age < 3 && s.cat > 0 ? 2.6 * age * 2.7 * Math.exp(1 - 2.7 * age) : 0,
        0,
      );
    },
    // The whale through the surface: where, how hard, and the swell from it.
    whale(s, level, goal, side) {
      const turn = Math.acos(Math.max(-1, 1 - level / DEEP));
      const rise = goal - 6,
        [a, b] = [rise - DEEP * turn, goal + 3 + DEEP * turn];
      let through = false;
      for (let k = 0; k < 2; k++) {
        const u_ = k ? b : a,
          x = k ? goal + 3 + DEEP * Math.sin(turn) : rise - DEEP * Math.sin(turn);
        const gone = s.whale > 0 ? s.head - u_ : -1;
        // It widens with the body that is coming through.
        const hard = smooth(0.5, 6, gone) * (1 - smooth(LENGTH - 4, LENGTH + 3, gone)) * s.whale;
        u.wake_.value[k].set(x * side, far, 1.6 + 2.2 * hard, hard);
        if (hard > 0.25 && now >= next) through = touch.mark([x * side, 0, far], hard, 5.5, swell, 9) >= 0;
      }
      if (through) next = now + 0.85;
      u.shed_.value.set(s.whale > 0 ? s.head : -99, a, 0, s.whale);
    },
  };
}
