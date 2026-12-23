import * as T from 'three';
import { batch, scatter } from './stage.js';
import { carve } from './wonders/carving.js';
import { TAU, clamp, mix, smooth } from '../random.js';
import { uniform } from '../world.js';

// The black keys of a piano are penguins. They lie
// between the white ones until they sit up and turn round.
export const count = 25;
export const tall = 1.12;
const blackBands = [1, 3, 6, 8, 10];
const whiteBands = [0, 2, 4, 5, 7, 9, 11];
export const offsets = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
export const noteOf = (i) => 12 * Math.floor(i / 5) + blackBands[i % 5];
export const keyX = (note) => (Math.floor(note / 12) * 7 + offsets[note % 12] - 17) * 0.34;
// The white key under a foot.
export function under(x) {
  const k = clamp(Math.round(x / 0.34 + 17), 0, 34);
  return 12 * Math.floor(k / 7) + whiteBands[k % 7];
}
// The keyboard is afloat when it is ice.
export const swell = (x, t) => 0.085 * Math.sin(0.9 * x - 1.7 * t) + 0.05 * Math.sin(1.7 * x + 1.1 * t);

const { sin, cos, abs, exp, PI } = Math;

function* penguin() {
  const rods = [
    [[0, 0.17, 0], [0, 0.42, 0.015], 0.19, 0.2],
    [[0, 0.42, 0.015], [0, 0.68, 0], 0.195, 0.112],
    [[0, 0.68, 0], [0, 0.86, 0.012], 0.11, 0.108],
    [[0, 0.875, 0.09], [0, 0.852, 0.27], 0.034, 0.01],
    [[0, 0.13, -0.12], [0, 0.035, -0.25], 0.055, 0.016],
  ];
  for (const s of [-1, 1]) {
    rods.push([[0.15 * s, 0.63, 0], [0.285 * s, 0.47, -0.01], 0.036, 0.036]);
    rods.push([[0.285 * s, 0.47, -0.01], [0.335 * s, 0.31, -0.02], 0.036, 0.016]);
    rods.push([[0.09 * s, 0.026, 0.0], [0.115 * s, 0.022, 0.2], 0.03, 0.04]);
  }
  const { points, index } = yield* carve(rods, 0.027);
  const position = [],
    normal = [],
    limb = [];
  for (const [x, y, z, a, b, c, open] of points) {
    position.push(x, y, z);
    normal.push(a, b, c);
    let best = 0,
      sum = 0,
      wing = 0,
      low = 9;
    rods.forEach(([p, q, r, s], i) => {
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const t = clamp(
        ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2),
      );
      const gap = Math.hypot(x - p[0] - t * d[0], y - p[1] - t * d[1], z - p[2] - t * d[2]) - r - (s - r) * t;
      const k = exp(-60 * Math.max(-0.02, gap));
      sum += k;
      if (i > 4 && (i - 5) % 3 < 2) wing += k;
      if (gap < low) [low, best] = [gap, i];
    });
    // 0 body, 1 wing, 2 bill, 3 foot.
    limb.push(best === 3 ? 2 : best > 4 ? ((best - 5) % 3 === 2 ? 3 : 1) : 0, wing / sum, open);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('limb', new T.Float32BufferAttribute(limb, 3));
  g.setIndex(index);
  return g;
}

// seat: x, y, z, the way it faces. form: how far it has got up, how much of a
// penguin it is, its wings, its roll. mood: slide, head to the side, head up.
export function* birds(w, action, shading) {
  const u = w.uniforms;
  const four = () => uniform(Array.from({ length: count }, () => new T.Vector4()));
  Object.assign(u, { seat: four(), form: four(), mood: four() });
  const geometry = yield* penguin();
  const pose = /* glsl */ `
    uniform vec4 seat[${count}],form[${count}],mood[${count}];
    int noteOf(int i){return (i/5)*12+(i%5==0?1:i%5==1?3:i%5==2?6:i%5==3?8:10);}
  `;
  batch(
    w,
    geometry,
    count,
    /* glsl */ `
    vec4 s=seat[idx],f=form[idx],m=mood[idx];
    note(noteOf(idx));
    vec3 n=normal,key,keyN;
    // The key: the same skin, pressed into a long box.
    key=vec3(clamp(p.x*3.4,-.1015,.1015),clamp(p.y*2.1-.02,0.,1.85),clamp(p.z*3.4,-.11,.11));
    vec3 far=vec3(abs(p.x*3.4)/.1015,abs(p.y*2.1-.94)/.94,abs(p.z*3.4)/.11);
    float top=max(far.x,max(far.y,far.z));
    keyN=normalize(sign(vec3(p.x,p.y-.45,p.z))*pow(far/top,vec3(9.))+.0001);
    // The bird: wings turn at the shoulder, the head on its neck.
    float s_=p.x<0.?-1.:1.;
    vec2 joint=vec2(.15*s_,.63);
    mat2 lift=turn(-s_*f.z);
    p.xy=mix(p.xy,joint+lift*(p.xy-joint),limb.y);
    n.xy=mix(n.xy,lift*n.xy,limb.y);
    float head=smoothstep(.62,.8,position.y)*step(limb.y,.5);
    mat2 nod=turn(-m.z*head),shake=turn(-m.y*head);
    p.yz=vec2(.7,0.)+nod*(p.yz-vec2(.7,0.));n.yz=nod*n.yz;
    p.xz=shake*p.xz;n.xz=shake*n.xz;
    // It breathes, and stretches a little when the note under it sounds.
    p.xz*=1.+.03*sin(2.*swift+id)*smoothstep(.1,.4,p.y)*smoothstep(.8,.5,p.y);
    // They duck under the cocked hammers.
    p*=vec3(1.+.28*m.w,1.-.4*m.w,1.+.28*m.w);
    p*=${tall.toFixed(2)};
    p=mix(key,p,f.y);n=normalize(mix(keyN,n,f.y)+.0001);
    // Roll from foot to foot, slide on the belly, turn, sit up.
    p.xy=turn(f.w)*p.xy;n.xy=turn(f.w)*n.xy;
    float pitch=m.x*1.5;
    mat2 dive=turn(pitch);
    p.yz=dive*p.yz+vec2(.21*sin(pitch),0.);n.yz=dive*n.yz;
    mat2 yaw=turn(-s.w);
    p.xz=yaw*p.xz;n.xz=yaw*n.xz;
    float lie=(1.-f.x)*(1.5708-.05*stroke);
    mat2 bed=turn(-lie);
    p.yz=bed*p.yz;n.yz=bed*n.yz;
    p+=s.xyz+vec3(0.,(1.-f.x)*(.09-.095*stroke),0.);
    facing=n;local=position;kindOf=limb.x;crease=limb.z;grown=f.y;
    glow=reflection*(1.-f.y);
    // Some wear a tie.
    paint=vec3(step(.55,hash21(vec2(id,salt))),step(.5,hash21(vec2(salt,id))),0.);
    tintOf=tint;
  `,
    {
      code: `${action}${pose}attribute vec3 limb;varying vec3 facing,local;varying vec3 tintOf;varying float kindOf,crease,grown,glow;`,
      fragmentCode: `${shading}varying vec3 facing,local;varying vec3 tintOf;varying float kindOf,crease,grown,glow;`,
      fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 q=local;
    vec3 black_=vec3(.013,.014,.02);
    // White from the throat down to the feet, and gold behind the ears.
    float front=smoothstep(-.02,.03,q.z-.35*abs(q.x)-.02);
    float belly=front*smoothstep(.7,.655,q.y)*smoothstep(1.02,.9,length(vec2(q.x/.165,(q.y-.36)/.36)));
    float cheek=smoothstep(.05,.035,length(vec2((q.z-.035)*.8,(q.y-.8)*.62)))*step(.075,abs(q.x));
    float gold_=smoothstep(.09,.02,abs(q.y-.665-.3*(abs(q.x)-.04)))*front;
    vec3 base=black_;
    base=mix(base,vec3(.86,.85,.83),belly);
    base=mix(base,mix(vec3(1.,.6,.12),dye[2],.3)*.95,max(cheek,gold_*step(.5,belly+.4)));
    if(kindOf>.5&&kindOf<1.5)base=black_;
    if(kindOf>1.5)base=vec3(1.,.36,.08)*.85;
    // Black tie.
    if(paint.x>.5){
      vec2 t=vec2(abs(q.x),q.y-.655);
      float tie=step(t.x,.075)*step(abs(t.y),.012+.36*t.x)*step(.05,q.z);
      base=mix(base,paint.y>.5?dye[1]*.9:vec3(.75,.05,.06),tie);
    }
    base=mix(black_,base,smoothstep(.25,.75,grown));
    vec3 c=enamel(base,n,v,at)*(.42+.58*mix(1.,crease,grown));
    vec2 eye=vec2(length(vec2(q.z-.075,q.y-.885)),abs(q.x));
    float seen=smoothstep(.6,.9,grown)*step(.05,eye.y)*step(kindOf,.5);
    c=mix(c,vec3(.75,.74,.7),smoothstep(.023,.018,eye.x)*seen);
    c=mix(c,vec3(.004),smoothstep(.014,.01,eye.x)*seen);
    c+=vec3(1.1)*smoothstep(.006,.003,length(vec2(q.z-.08,q.y-.891)))*seen;
    c+=glow*tintOf*.11;
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}

// The dance. Everything is a function of the hours of the show, so nobody can
// get lost. now = { age, t, frost, jump, orca, still }.
export class Flock {
  constructor(w, rng) {
    this.w = w;
    this.order = Array.from({ length: count }, (_, i) => 0.075 * abs(i - 12) + 0.35 * rng());
    this.steps = Array.from({ length: count }, () => TAU * rng());
    this.pressed = new Float32Array(60);
  }
  place({ age, t, frost, jumps, orca, away, parade, still, poise }) {
    const { seat, form, mood, pressed: press } = this.w.uniforms;
    const pressed = press.value;
    pressed.fill(0);
    for (let i = 0; i < count; i++) {
      const note = noteOf(i),
        home = keyX(note),
        late = this.order[i];
      const up = smooth(2 + late, 3 + late, age) * (1 - smooth(away + 1.6 + late, away + 2.6 + late, age));
      const morph =
        smooth(2.25 + late, 3.3 + late, age) * (1 - smooth(away + 1.4 + late, away + 2.3 + late, age));
      const turned =
        smooth(4.1 + 1.2 * late, 4.9 + 1.2 * late, age) *
        (1 - smooth(away + 0.8 + late, away + 1.4 + late, age));
      const out =
        smooth(5.6 + late, 7.4 + late, age) * (1 - smooth(away - 0.6 + late, away + 0.8 + late, age));
      const lane = i % 2;
      const way = lane ? -1 : 1;
      // Two rows pass each other, there and back.
      const beat = 0.62 * t;
      let x = home + way * 1.25 * sin(beat),
        speed = way * cos(beat),
        z = 2.42 + 0.56 * lane,
        slide = 0,
        hop = jumps[i % 3] * 0.26;
      if (parade) {
        // Every other time all of them march in one long line, round and round.
        const u = (i / count + 0.021 * t) % 1,
          front = u > 0.5,
          k = 2 * (u % 0.5);
        const corner = smooth(0, 0.07, k);
        x = (front ? -1 : 1) * 5.35 * (2 * k - 1);
        speed = (front ? -1 : 1) * (2 * corner - 1);
        z = 2.42 + 0.62 * (front ? corner : 1 - corner);
        if (front && !still)
          slide = smooth(0.55, 0.9, frost) * smooth(0.1, 0.22, k) * (1 - smooth(0.78, 0.9, k));
      }
      // On the ice the front row throws itself on its belly.
      else if (lane && !still) {
        const reach = smooth(0.55, 0.9, frost);
        slide = reach * smooth(0.35, 0.75, abs(speed));
        x += way * 0.55 * reach * sin(beat);
      }
      // One of them crosses the whole keyboard in one go: a glissando.
      if (!parade && (i === 0 || i === count - 1)) {
        const k = (((0.098 * t + (i ? 0.25 : 0)) % 1) + 1) % 1;
        const there = smooth(0.1, 0.36, k) - smooth(0.6, 0.86, k);
        const run =
          k < 0.5
            ? smooth(0.1, 0.16, k) * (1 - smooth(0.31, 0.37, k))
            : smooth(0.6, 0.66, k) * (1 - smooth(0.81, 0.87, k));
        const s = i ? -1 : 1;
        x = s * 5.55 * (2 * there - 1);
        speed = s * (k < 0.36 ? 1 : k < 0.6 ? 0.05 : k < 0.86 ? -1 : 0.05);
        z = i ? 3.4 : 3.16;
        slide = still ? 0 : run;
        hop *= 1 - run;
      }
      x = clamp(mix(home, x, out), -5.72, 5.72);
      z = mix(2.24, z, out);
      const walking = out * smooth(0.12, 0.5, abs(speed)) * (1 - slide);
      const stepping = sin(6.6 * t + this.steps[i]);
      // Face the way it goes, or us when it stands.
      const heading = (speed > 0 ? 1 : -1) * 1.32 * smooth(0.15, 0.6, abs(speed)) * out;
      const yaw = mix(PI, 0, turned) * (i % 3 ? 1 : -1) + heading;
      // The chord throws them up, those at the note first.
      const note_ = keyX(Math.round(poise.look));
      const hit = keyX(Math.round(poise.from));
      const k_ = clamp((poise.age - 0.035 * abs(x - hit)) / 1.05);
      const flight = 4 * k_ * (1 - k_) * poise.power * (still ? 0.3 : 1) * morph;
      const lift = hop * out * (1 - poise.wait) + 0.05 * walking * abs(stepping) * (1 - poise.wait) + 1.6 * flight;
      const y = mix(0.27, 0.262 + frost * swell(x, t) - 0.05 * out, up) + lift;
      seat.value[i].set(x, y, z, yaw);
      const flap =
        0.12 + 2 * hop + 0.22 * walking + 0.5 * slide + 0.16 * sin(3 * t + i) * (1 - walking) * turned +
        1.5 * Math.min(1, flight);
      form.value[i].set(up, morph, flap * morph, 0.13 * walking * stepping);
      // Everybody watches the whale go over.
      const seen = orca ? smooth(0, 0.5, orca.show) : 0;
      let head = 0.5 * sin(0.9 * t + this.steps[i]) * turned,
        raise = 0.1 * sin(1.3 * t + i) + 1.05 * slide;
      if (seen) {
        const to = Math.atan2(orca.at[0] - x, 4.5) - heading;
        head = mix(head, clamp(to, -1.4, 1.4), seen);
        raise = mix(raise, 0.62, seen);
      }
      // Everybody stops to look at where it will land, and ducks.
      const heed = poise.wait * turned;
      head = mix(head, clamp(Math.atan2(note_ - x, 2.5) - heading, -1.4, 1.4), heed);
      raise = mix(raise, 0.55, heed);
      const duck = morph * Math.max(heed * smooth(0.25, 0.9, poise.cue.p), 0.8 * still_(this.w)) - 0.25 * Math.min(1, flight);
      mood.value[i].set(slide * (1 - heed), head, raise, duck);
      if (out > 0.3) {
        // Feet and bellies play the keys they are on.
        const weight = lift < 0.05 ? out : 0;
        const k = under(x);
        pressed[k] = Math.max(
          pressed[k],
          weight * mix(0.42 + 0.5 * walking * (abs(stepping) < 0.5), 1, slide),
        );
      }
    }
  }
}

// The silence, as far as it is to show.
const still_ = (w) => w.foresight.pause[1] * (w.foresight.calm ? 0.3 : 1);

// Snow that they kick up, and snow that falls.
export function snow(w) {
  scatter(
    w,
    1500,
    /* glsl */ `
    float k=fract(id*.618+(.045+.03*fract(id*.37))*swift);
    p=vec3(19.*(fract(id*.7548)-.5)+.7*sin(swift*.4+id),7.6*(1.-k)-1.,-7.+13.*fract(id*.5698)+.5*cos(swift*.33+id*2.));
    p.x+=1.6*k*(.5+lean.x);
    size=.022+.03*fract(id*.193);
    paint=vec3(.75,.88,1.);
    alpha=frost*.62*falloff(k)*step(fract(id*.411),frost);
  `,
    { code: 'uniform float frost;', points: true, order: 7 },
  );
}
