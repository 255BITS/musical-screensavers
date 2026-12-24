import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';
import { heavens } from './sky.js';
import { omens } from './dream.js';
import { uniform } from '../world.js';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth } from '../random.js';
import { horizon, resting } from './foresight.js';
import { POINTS, R, THREADS, eye, lidGLSL, lion, phoenix, raven } from './eclipse-figures.js';
import { wingbeats } from './fliers.js';
import { Raven } from './eclipse-raven.js';

// Words stand on the edge of the moon like mountains on its limb, so the
// corona shines behind them. The edge is where rays from the camera graze
// the sphere: a circle a little nearer and smaller than the equator.
function limbPerch(w, radius, high, span) {
  const foot = new T.Vector3(),
    head = new T.Vector3(),
    out = new T.Vector3(),
    up = new T.Vector3(),
    side = new T.Vector3();
  return (k) => {
    const { position, matrixWorld } = w.camera;
    const far = position.length();
    out.copy(position).divideScalar(far);
    up.setFromMatrixColumn(matrixWorld, 1).addScaledVector(out, -up.dot(out)).normalize();
    side.crossVectors(up, out);
    const a = span * (k - 0.5);
    head.set(0, 0, 0).addScaledVector(side, Math.sin(a)).addScaledVector(up, Math.cos(a));
    const edge = radius * Math.sqrt(1 - (radius / far) ** 2);
    foot
      .copy(out)
      .multiplyScalar(radius ** 2 / far)
      .addScaledVector(head, edge);
    head.multiplyScalar(high).add(foot);
    return [foot, head];
  };
}

// During an eclipse the corona hangs around the black disc in loops and long
// threads. Here the threads are kept and only change their course: around the
// same disc they become an iris, a mane, the feathers of two wings. And in the
// end the disc itself, which was never more than something in front of the sun,
// opens its own wings and flies away.
export const eclipse = gradual(function* (models, seed) {
  const w = studio(models, seed, 'eclipse', { bloom: 0.16, exposure: 0.95 });
  const u = w.uniforms;
  w.palette(
    [0xff4143, 0xff8612, 0xffe0a7],
    [0xb331ff, 0xff3969, 0xffc55a],
    [0x4441cd, 0x14c4fd, 0x80ffdb],
    [0xcd104a, 0xff602c, 0xffe699],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const omen = omens(w, { rest: 52, first: 12, rise: 1.5, hold: 13, fall: 1 });
  const maps = [];
  for (const figure of [eye, lion, phoenix]) {
    const t = new T.DataTexture(yield* figure(w.rng), POINTS, THREADS, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    maps.push(t);
    yield;
  }
  w.dispose = () => maps.forEach((t) => t.dispose());
  const play = new Play({ air: w.air, omen, rng: w.rng, still, raven: new Raven(wingbeats(w), seed, still) });
  const four = () => uniform(new T.Vector4());
  Object.assign(u, {
    fromMap: uniform(maps[0]),
    toMap: uniform(maps[0]),
    kinds: uniform(new T.Vector3(0, 0, 1)),
    fromLife: four(),
    toLife: four(),
    flown: four(),
    flying: four(),
    look: four(),
    sight: four(),
    spring: uniform(new T.Vector3()),
    burst: uniform(new T.Vector3()),
  });
  sun(w);
  threads(w);
  dust(w);
  yield;
  bird(w);

  let last = 0;
  w.updates.push((t) => {
    const { punch, mass } = w.movement.response,
      v = w.movement.pose;
    play.step(clamp(t - last, 0, 0.05), punch, mass, w.foresight);
    last = t;
    const { from, to } = play;
    if (from.kind) u.fromMap.value = maps[from.kind - 1];
    if (to.kind) u.toMap.value = maps[to.kind - 1];
    u.kinds.value.set(from.kind, to.kind, play.go);
    u.fromLife.value.fromArray(from.life);
    u.toLife.value.fromArray(to.life);
    u.flown.value.set(play.unfold, play.flap, play.away, play.cover);
    if (play.raven) u.flying.value.fromArray(play.raven.wing);
    u.spring.value.set(play.near, play.wound, play.arc);
    u.burst.value.set(play.hit, play.power, play.go < 1 ? play.sprung : 0);
    const e = smooth(0, 1, play.go);
    const blend = (kind) => (from.kind === kind ? 1 - e : 0) + (to.kind === kind ? e : 0);
    const seen = to.kind === 1 ? to : from;
    if (seen.kind === 1) u.sight.value.fromArray(seen.life);
    u.look.value.set(blend(1), blend(2), blend(3), play.bare);
    const k = still ? 0.3 : 1,
      calm = k * (1 - 0.55 * (1 - blend(0)));
    w.view(
      [
        calm * (1.26 * Math.sin(t * 0.196) + 0.68 * v[4]),
        calm * (0.92 * Math.cos(t * 0.156) + 0.43 * v[5]),
        7.3 +
          0.5 * calm * v[6] +
          0.32 * Math.cos(0.23 * t) +
          1.2 * blend(1) +
          1.05 * blend(2) +
          1.6 * blend(3) +
          0.9 * play.bare -
          0.85 * play.growth * (1 - blend(0)) -
          0.5 * Math.abs(play.wound),
      ],
      [0.46 * calm * v[7], 0.27 * calm * v[8] - 0.1 * blend(3), 0],
      40,
      1,
    );
  });
  // The pupil takes the letters along when the eye looks aside.
  const limb = limbPerch(w, R, 0.55, 2.5);
  w.perch = (k) => {
    const ends = limb(k);
    for (const end of ends) {
      end.x += 0.45 * u.look.value.x * u.sight.value.y;
      end.y += 0.45 * u.look.value.x * u.sight.value.z;
    }
    return ends;
  };
  w.hero = () => ({ at: [0, 0, 0], radius: 1.55, turn: -0.091 * w.time });
  return w;
});

// How fast the light runs round the rim when the diamond breaks.
const breaks = 3;
// How many seconds the wound blades take to fly open.
const unwinds = 2.2;
const ease = (now, goal, rate, dt) => now + (goal - now) * -Math.expm1(-rate * dt);
export class Play {
  constructor({ air, omen, rng, still, raven = null }) {
    Object.assign(this, { air, omen, still, raven, foresight: resting });
    const seat = (kind) => ({ kind, life: [0, 0, 0, 0], age: 0, beat: 0, shut: 0, wait: 2.4, aim: [0, 0] });
    this.seat = seat;
    this.from = seat(0);
    this.to = seat(0);
    this.go = 1;
    this.pace = 1;
    this.met = this.beats = 0;
    this.unfold = this.flap = this.away = this.cover = this.bare = 0;
    this.turn = Math.floor(3 * rng());
    // How far the threads are laid into blades, how tight these are wound
    // (signed), and how much of the sun's rim is covered.
    this.near = this.wound = this.arc = this.coiled = 0;
    // Which picture came out of which moment, so that it can come back.
    this.drawn = new Map();
    this.growth = 0;
    this.way = 1;
    this.hit = 9; // Seconds since the last stroke
    this.blow = this.power = 0; // How bright the diamond breaks
    this.sprung = 0; // 1 while a picture comes out of the spring
    this.script = this.acts();
  }
  become(kind, seconds) {
    this.from = this.to;
    this.to = this.seat(kind);
    this.go = 0;
    this.pace = 1 / seconds;
    this.sprung = 0;
  }
  *wait(least, most = least) {
    for (let t = 0; t < most; t += this.dt) {
      yield;
      if (t > least && this.beat) return;
    }
  }
  *acts(kind = 0) {
    if (!kind) yield* this.wait(3, 4.5);
    for (;;) {
      if (!kind) {
        // Begin no picture that could not stand for a while.
        while (!this.still && this.foresight.until < horizon + 8) yield;
        this.growth = 0;
        this.become(1 + (this.turn++ % 3), 2.4);
      }
      kind = 0;
      yield* this.wait(12, 13.5);
      this.become(0, 1.8);
      yield* this.wait(3.6, 5);
    }
  }
  // The threads leave the last picture, and what they become on the stroke
  // comes straight out of the spring. A passage that returns brings back its
  // own picture, nearer.
  *windup() {
    const { foresight: f } = this,
      { struck } = f;
    this.ready = true;
    while (this.go < 1) yield;
    if (this.to.kind) this.become(0, 1.5);
    // After a skip the next moment may be far away, and then this one is off.
    while (f.until < horizon + 1 && f.struck === struck) yield;
    this.ready = false;
    if (f.struck === struck) return yield* this.acts();
    if (this.called()) return yield* this.flight(true);
    const known = this.drawn.get(f.theme),
      next = known ?? { kind: 1 + (this.turn++ % 3), times: -1 };
    next.times++;
    if (this.drawn.size > 200) this.drawn.clear();
    if (f.theme) this.drawn.set(f.theme, next);
    this.growth = Math.min(1.4, next.times);
    this.become(next.kind, 3 / clamp(f.force, 0.8, 1.2));
    this.sprung = 1;
    // The eye is open and the lion roars as soon as they are there.
    this.to.age = [0, 2.6, 3.9, 0.8][next.kind];
    yield* this.acts(next.kind);
  }
  called() {
    if (this.omen.value.y < 0 || this.omen.value.z <= this.met) return false;
    this.met = this.omen.value.z;
    return true;
  }
  *flight(struck = false) {
    this.flying = true;
    if (this.to.kind) this.become(0, 1.4);
    if (!struck) yield* this.wait(1.4);
    // The wings come out, it beats them in front of the sun, and is off.
    for (let t = 0; t < 2.2; t += this.dt * (struck ? 2 : 1)) {
      this.unfold = smooth(0, 2.2, t);
      this.bare = smooth(0.4, 2.2, t);
      yield;
    }
    yield* this.wait(5);
    // It gathers itself, sinking with its wings high, and throws itself at the sun.
    for (let t = 0; t < 0.8; t += this.dt) {
      this.raven?.gather(t / 0.8);
      yield;
    }
    for (let t = 0; t < 3; t += this.dt) {
      this.raven?.leave(t);
      this.away = (t / 3) ** 1.6;
      yield;
    }
    this.away = 1;
    yield* this.wait(0.9);
    this.unfold = 0;
    this.away = 0;
    // Then the moon comes back, as it does.
    for (let t = 0; t < 2.8; t += this.dt) {
      this.cover = 1 - smooth(0, 1, t / 2.8);
      // Never quite nothing: the sun would show for a moment without the moon.
      this.bare = 0.001 + 0.998 * smooth(0, 0.35, this.cover);
      yield;
    }
    this.cover = this.bare = 0;
    this.flying = false;
    yield* this.wait(1.2);
    yield* this.acts();
  }
  step(dt, punch, mass, foresight = resting) {
    this.dt = dt;
    this.foresight = foresight;
    this.beat = this.air.beats !== this.beats;
    this.beats = this.air.beats;
    if (this.go >= 1 && !this.flying && !this.ready && this.called()) this.script = this.flight();
    this.brace(dt);
    this.flap += dt * (this.still ? 2 : 4.4) * (1 + 0.5 * punch[0]);
    this.script.next();
    if (this.flying) this.raven?.advance(dt, punch[0]);
    else this.raven?.rest();
    this.go = Math.min(1, this.go + dt * this.pace);
    for (const s of [this.from, this.to]) this.live(s, dt, punch, mass);
  }
  // The last seconds before a moment. Everything here follows the time that is
  // left, so that it is complete exactly on the stroke.
  brace(dt) {
    const { until, manner } = this.foresight,
      left = clamp(until / horizon);
    if (until < horizon && !this.ready && !this.flying && !this.still) this.script = this.windup();
    this.hit = this.foresight.struck === (this.struck ?? this.foresight.struck) ? this.hit + dt : 0;
    this.struck = this.foresight.struck;
    if (!this.hit) this.blow = this.still ? 0 : this.near * clamp(this.foresight.force, 0.8, 1.2);
    this.power = this.hit < 2 ? this.blow * smooth(0, 0.4, this.hit) * smooth(2, 0.2, this.hit) ** 1.4 : 0;
    const waits = until < horizon,
      k = this.still ? 0 : 1,
      // One promise may follow another; then nothing is undone in a hurry.
      keen = mix(14, 3, smooth(0.7, 0.95, left));
    this.way = waits && !this.wound ? (manner[0] < 0 ? -1 : 1) : this.way;
    // The blades hold for an instant after the stroke while they fly open.
    this.near = ease(this.near, waits ? k * smooth(1, 0.68, left) : 0, waits ? 0.86 * keen : this.hit < 1.1 ? 0 : 1.6, dt);
    if (!this.hit) this.coiled = this.wound;
    // Unwinding is one long turn with a soft start, or the whole corona would whip round.
    if (this.hit < unwinds && !waits) this.wound = this.coiled * (1 - smooth(0, unwinds, this.hit));
    else
      this.wound = ease(this.wound, waits ? k * this.way * smooth(0.82, 0, left) ** 1.2 : 0, waits ? keen : 2, dt);
    this.arc = ease(this.arc, waits ? (k || 0.3) * Math.min(1, 1.05 * (1 - left)) : 0, waits ? keen : this.hit < 1 ? breaks : 2, dt);
    if (!waits && this.near < 0.001 && this.arc < 0.001) this.near = this.wound = this.arc = 0;
  }
  live(s, dt, punch, mass) {
    const { life } = s;
    s.age += dt;
    if (this.beat) s.beat = 1;
    s.beat *= Math.exp(-2.6 * dt);
    if (s.kind === 1) {
      // life: how far shut, gaze x, gaze y, how wide the iris opens.
      s.wait -= dt;
      if (s.wait < 0 && this.beat) {
        s.wait = 3.8;
        // It looks somewhere else, and blinks every other time.
        const k = (s.looks = (s.looks ?? 1) + 1) % 5;
        if (k % 2) s.shut = 0.0001;
        s.aim = [
          [-0.75, 0.05],
          [0.7, 0.1],
          [0, -0.12],
          [0.45, -0.2],
          [-0.4, 0.15],
        ][k];
      }
      if (s.shut > 0) s.shut += dt / 2.3;
      if (s.shut > 1) s.shut = 0;
      life[0] = Math.max(1 - smooth(1.4, 3.2, s.age), Math.sin(Math.PI * clamp(s.shut)) ** 2);
      life[1] = ease(life[1], s.aim[0], 2.5, dt);
      life[2] = ease(life[2], s.aim[1], 2.5, dt);
      life[3] = ease(life[3], 0.5 * punch[0] + 0.5 * mass[0], 5, dt);
    } else if (s.kind === 2) {
      // The jaw, the wind in the mane, how angry.
      const roar = smooth(5, 5.6, s.age) * (1 - smooth(8.2, 8.9, s.age));
      life[0] = ease(life[0], roar * (0.78 + 0.22 * punch[0]) + 0.06 * (1 - roar), 9, dt);
      life[1] += dt * (0.8 + 2.4 * life[0]);
      life[2] = life[0];
      life[3] = s.beat;
    } else if (s.kind === 3) {
      life[1] += dt * (this.still ? 0.8 : 1.7 + 1.3 * s.beat);
      life[0] = Math.sin(life[1]) * smooth(1, 2.5, s.age);
      life[2] = s.age;
      life[3] = s.beat;
    }
  }
}

const shared =
  lidGLSL +
  /* glsl */ `
  uniform vec4 look,flown,sight;
  uniform vec3 spring,burst;
  // How far around the rim from the diamond, 0 to 1.
  float round_(vec2 d){return abs(atan(d.x*.6-d.y*.8,d.x*.8+d.y*.6))/pi;}
  vec3 gold(){return mix(dye[2],vec3(1.,.8,.45),.6);}
  // 1 inside the great eye, for whatever is not drawn by the threads.
  float open_(vec2 q){
    vec2 l=lids(q.x);
    l.x=mix(l.x,l.y,sight.x);
    float in_=smoothstep(-.02,.05,l.x-q.y)*smoothstep(-.02,.05,q.y-l.y);
    return mix(1.,in_,smoothstep(.35,.8,look.x));
  }
  vec2 gaze(){return look.x*sight.yz;}
`;

function sun(w) {
  backdrop(
    w,
    heavens +
      `
    vec3 sky(vec3 ray,vec2 xy){
      return heavens(ray)*(.8+.5*min(1.,foretold.x))+mix(dye[0],dye[1],.52+.37*ray.x)*.019*bell(length(xy)*.88);
    }
  `,
  );
  // The moon, and under it the sun, on one ball.
  batch(w, new T.SphereGeometry(R, 96, 56), 1, 'p=position;if(look.x>0.)p.xy+=.45*gaze();', {
    material: { side: T.FrontSide },
    code: shared,
    fragmentCode: shared,
    fragment: `
      vec3 n=normalize(at),v=normalize(cameraPosition-at);
      vec2 lat=turn(clock*.023)*n.xy;
      float limb=sat(1.-dot(n,v));
      if(flown.x>0.||look.w>0.){
        float grain=fbm(n.xy*9.+.2*clock)*.6+.4*noise(n.xy*31.-.3*clock);
        float curl=fbm(lat*3.+1.7*grain+salt);
        vec3 day=mix(dye[2]*1.1,dye[1],smoothstep(.05,.9,limb+.55*curl-.1))*(.45+.8*grain);
        gl_FragColor=vec4(day,1.);
      }else{
        float sea=fbm(lat*3.71+movement.z+salt)*.83+.17*noise(n.yz*32.);
        float edge=pow(limb,6.);
        float shadow=smoothstep(.1,.9,sea)*(.14+.73*limb);
        vec3 earth=mix(vec3(.0013,.0007,.0042),vec3(.017,.023,.052),shadow);
        earth+=mix(dye[0],dye[2],.12)*(.09*edge+.32*pow(limb,23.))*(1.-.8*look.y);
        gl_FragColor=vec4(earth*(1.-.8*max(look.x,look.y)),1.);
      }
    `,
  });
  sheet(w, 1, 1, 1, 'p=vec3(13.*position.xy,-.66);', {
    order: 1,
    material: additive,
    code: shared,
    fragmentCode: shared,
    fragment: `
      vec2 l=at.xy-.45*gaze();
      // Before a moment the sun slides exactly behind the moon.
      float away=length(cameraPosition),near=spring.x;
      l+=near*.66*cameraPosition.xy/cameraPosition.z;
      float r=length(l);vec2 d=l/max(.01,r);
      float t=swift*.091;
      vec2 q=turn(t)*d;
      vec4 current=fieldAt(neuralA,field1,16,3.56*q+.44*t+salt);
      vec4 dust=fieldAt(neuralB,field2,8,6.11*q-.33*t);
      vec4 flare=fieldAt(neuralA,field3,8,5.46*q+.071*at.xy+salt);
      float edge=1.694+.011*dust.x+.018*wash.w;
      edge=mix(edge,(away+.66)*${R}/sqrt(away*away-${R * R})+.012,near);
      float above=max(r-edge,0.);
      float prominence=fbm(6.73*q+.27*dust.xy+.23*t);
      float wind=.63+.22*current.x+.14*flare.y+.42*prominence;
      vec2 flow=turn(.063*r+.24*movement.w)*q;
      float rough=noise(flow*46.+t-.6*r)+.45*noise(flow*116.-r);
      float ray=pow(.38+.52*rough,4.)*wind*wind;
      vec3 fire=ramp(.31+.6*prominence+.16*current.w-.17*r+.19*wash.x);
      float rim=bell(mix(33.,20.,near)*(r-edge+.006))*(1.+2.*near);
      float reach=.46+.58*ray+.16*wash.z+.32*mass.x*prominence;
      float fog=exp(-above/max(.23,reach));
      // The figures want a dark sky; the bare sun wants a wide glow.
      float calm=1.-.8*max(max(look.x,look.y),.7*look.z);
      vec3 color=fire*fog*(.42*ray+.18*wind)*calm
        +mix(dye[1],dye[2],.6)*exp(-above*6.41)*(.31+.46*ray+.16*flare.z)*(.35+.65*calm)
        +dye[2]*((1.6*rim+(.83+.4*rough)*(1.-smoothstep(edge-.031,edge,r)))*(1.-.75*look.y));
      color*=1.-.6*near;
      if(spring.z>0.){
        // What is left of the rim runs together into one bead, the diamond.
        float off=round_(d);
        float left=1.-spring.z,lit=1.-smoothstep(left-.01,left+.02,off);
        color*=mix(1.,lit,(1.-look.w)*smoothstep(0.,.1,spring.z)*exp(-3.*above));
        float tip=bell((off-left)*r*pi*9.)*bell(14.*(r-edge-.02));
        vec2 b=l-edge*vec2(.8,.6);
        float gem=smoothstep(.75,1.,spring.z);
        color+=dye[2]*(1.6*tip*smoothstep(0.,.15,spring.z)+gem*(4.*exp(-45.*dot(b,b))+1.5*exp(-length(b*vec2(1.8,45.)))+1.5*exp(-length(b*vec2(45.,1.8)))));
        if(burst.y>0.){
          // It breaks in two. Both halves run around the rim, and the light
          // behind them pours outwards.
          float behind=max(0.,left-off);
          float trail=smoothstep(-.012,.012,left-off)*exp(-2.*behind);
          vec2 star=vec2((off-left)*pi*r,r-edge);
          color+=gold()*burst.y*smoothstep(0.,.12,spring.z)*(
            trail*(1.7*exp(-9.*above)+.2*exp(-1.6*above)*(.35+ray))*smoothstep(edge-.05,edge,r)
            +4.*exp(-38.*dot(star,star))+1.3*exp(-length(star*vec2(22.,1.5))));
        }
      }
      color*=1.-.96*look.y;
      color+=mix(dye[1],dye[2],.4)*look.w*.5*exp(-.75*above);
      color*=open_(at.xy*1.06);
      gl_FragColor=vec4(color,1.-smoothstep(4.4,6.4,r));
    `,
  });
}

function threads(w) {
  sheet(
    w,
    THREADS,
    POINTS - 1,
    1,
    /* glsl */ `
    float own=float(gl_InstanceID)/${THREADS}.;
    float dice=fract(id*.754877666);
    int j=int(st.x*${POINTS - 1}.+.5);
    // They leave one after another, and all points of a thread nearly together.
    float e=smoothstep(0.,1.,kinds.z*1.6-.45*dice-.15*st.x);
    vec4 a,b,a0,b0;
    vec3 tint=vec3(0.),tint0=vec3(0.);
    int k=j==${POINTS - 1}?j-1:j;
    a=place(fromMap,int(kinds.x),k,fromLife,own,dice);a0=place(fromMap,int(kinds.x),k+1,fromLife,own,dice);
    b=place(toMap,int(kinds.y),k,toLife,own,dice);b0=place(toMap,int(kinds.y),k+1,toLife,own,dice);
    float seen=1.;
    if(burst.z>0.&&kinds.y>1.5&&kinds.y<2.5){
      // The face does not fly in. Its threads go out in the blades and come up
      // where they belong: the eyes open first, the fur grows from the nose.
      vec4 at0=texelFetch(toMap,ivec2(12,gl_InstanceID),0);
      int part=int(at0.w/10.);
      if(part!=4){
        e=step(.3,kinds.z);
        float from_=part==3?.4:part>4?.54:.5+.2*min(1.6,length(at0.xy-vec2(0.,-.1)));
        float up=smoothstep(from_,from_+.14,kinds.z);
        seen=mix(1.-smoothstep(.02,.28,kinds.z),up,e);
        if(part==3){b.y=mix(.32,b.y,.12+.88*up);b0.y=mix(.32,b0.y,.12+.88*up);}
      }
    }
    vec4 m=mix(a,b,e),m0=mix(a0,b0,e),here=j==k?m:m0;
    vec2 along=normalize(m0.xy-m.xy+1e-5);
    // On the way they are blown out from the sun a little.
    float fly=4.*e*(1.-e);
    here.xy*=1.+.16*fly*(.4+dice);
    float depth=mix(kinds.x<.5?1.:0.,kinds.y<.5?1.:0.,e);
    p=vec3(here.xy+vec2(-along.y,along.x)*(st.y-.5)*.034*here.w*smoothstep(-.03,.07,min(st.x,1.-st.x)),mix(.02+1.56*ball(here.xy),.8*(dice-.5)*(1.-spring.x),depth));
    // Seen from the camera the figure keeps its size, near or far.
    p.xy*=1.-p.z/8.6*(1.-depth);
    float bandLight=beat(gl_InstanceID/217);
    float run=bell(9.*(st.x-fract(.35*swift+dice*3.)*1.5+.2));
    float warm=.16+.62*min(1.,here.z)+.2*(dice-.5);
    paint=ramp(warm+.25*run*depth)*(.75+.35*step(.8,here.z));
    alpha=here.z*(.5+.34*bandLight)*(1.+.7*run*(.4+.6*depth))*(1.+.3*fly);
    alpha*=seen*(1.-.55*look.w);
    if(burst.y>0.){
      // As the light passes the foot of a thread it runs out along it.
      float r=length(here.xy),late=burst.x+log(max(.03,1.-round_(here.xy/max(.01,r))))/${breaks.toFixed(1)};
      float front=1.5+(5.5+3.*dice)*late,lit=smoothstep(0.,.05,late)*smoothstep(front+.3,front-.5,r)*exp(-.5*max(0.,front-r));
      lit*=burst.y*depth;
      paint=mix(paint,gold()*1.25,min(1.,lit));
      alpha*=1.+.7*lit;
    }
  `,
    {
      code:
        shared +
        /* glsl */ `
      uniform highp sampler2D fromMap,toMap;
      uniform vec3 kinds;
      uniform vec4 fromLife,toLife;
      // Threads in front of the disc lie on the ball.
      float ball(vec2 q){float r=length(q-.45*gaze())/1.62;return sqrt(max(0.,1.-r*r))+.12*step(r,1.1);}
      vec4 loop_(float t,float own,float dice){
        // A field line: up from one foot, over, and down to the other.
        // They stand in arcades, one arch inside the other.
        float nest=floor(own*26.),h=fract(sin(nest*12.99+salt)*437.5),h1=fract(h*57.3);
        float a=tau*(nest+.5+.5*(h1-.5))/26.+.04*swift;
        int band=int(nest)%12;
        float row=(.25+.75*fract(dice*7.13)),theta=pi*t,arm=nest;
        vec3 flare=chordAt(t,own);
        float far=step(.7,fract(dice*3.7));
        float live=.75+.25*sin(.4*swift+nest*2.4);
        float rise=row*live*(.25+1.1*h*h)*(1.+.4*beat(band)+.25*mass.x)+.1*flare.x*row;
        float span=row*(.1+.15*h1+.07*h);
        float r=1.52+rise*pow(sin(theta),.8)+.04*flare.y*sin(theta*3.);
        float q=a+span*cos(theta)+(.3*(h1-.5)+.1*sin(.3*swift+nest))*sin(theta)*row+.02*flare.z*sin(5.*theta);
        // Some never come down again: the long streamers.
        float out_=1.5+3.1*t*(.45+.55*row);
        r=mix(r,out_,far);q=mix(q,tau*own+.04*swift+.18*sin(arm+.2*swift)*t*t+.03*sin(6.*t-swift+arm),far);
        float light=mix(.42*(.3+.7*row*row)*(.4+.6*sin(theta)),.6*(1.-t)*(1.-t),far);
        float wide=.75;
        if(spring.x>0.){
          // Before a moment they lie in twelve blades, like the shutter of a
          // camera. These wind up into a tight ring, and fly open on the stroke.
          // Each blade is a lock of single threads: they end where they like,
          // and only a few of them shine.
          float blade=floor(own*12.),f=fract(own*12.)*2.-1.,w=abs(spring.y);
          float h2=fract(dice*47.31),h3=fract(dice*113.7),h4=fract(dice*71.93);
          float long_=mix(mod(blade,2.)<.5?2.9:1.9,.42,smoothstep(0.,1.,w))+1.3*foretold.y;
          float x=t*mix(.3,1.,sqrt(h3));
          float q1=tau*(blade+.5+.47*f*pow(1.-x,1.2))/12.+.04*swift+spring.y*(1.+2.5*x);
          q1+=(1.-.7*w)*x*(.09*(h4-.5)+.03*sin(7.*x+40.*h3-1.3*swift));
          r=mix(r,1.56+long_*x*(1.+.6*w*(h4-.5)),spring.x);q=mix(q,q1,spring.x);
          float shine=.012+1.3*pow(h2,11.);
          light=mix(light,shine*(1.-.55*t)*smoothstep(1.,.75,t)*mix(1.15,.75,w),spring.x);
          wide=mix(.75,.6-.12*w,spring.x);
        }
        return vec4(cos(q)*r,sin(q)*r,light,wide);
      }
      vec4 place(highp sampler2D map,int kind,int j,vec4 life,float own,float dice){
        float t=float(j)/${POINTS - 1}.;
        if(kind==0)return loop_(t,own,dice);
        vec4 q=texelFetch(map,ivec2(j,gl_InstanceID),0);
        int part=int(q.w/10.);
        q.w-=10.*float(part);
        vec2 p=q.xy;
        if(kind==1){
          vec2 l=lids(clamp(p.x,-4.5,4.5));
          float high=l.x-l.y;
          if(part==0){
            float r=length(p);
            // The iris works, and the whole eye looks around.
            if(r<2.7&&abs(p.x)<2.75)p+=normalize(p)*.13*life.w*smoothstep(2.55,1.6,r);
            p+=vec2(life.y,life.z)*(r<2.75?.45:.2);
            l=lids(p.x);
            l.x=mix(l.x,l.y,life.x);
            q.z*=smoothstep(0.,.1,l.x-p.y)*smoothstep(0.,.07,p.y-l.y);
            // The upper lid throws a shadow.
            q.z*=.35+.65*smoothstep(.0,.75,l.x-p.y);
          }else if(part==1){
            float far=max(0.,p.y-l.x);
            p.y-=life.x*high*exp(-.9*far);
            p.y+=.1*life.z*exp(-far);
          }else if(part==3){
            // Lashes hang down from a shut lid.
            float root=l.x-life.x*high,out_=p.y-l.x;
            p.y=root+out_*(1.-1.5*life.x)+.1*life.z;
          }else p.y+=.07*life.x*smoothstep(4.5,0.,abs(p.x));
        }else if(kind==2){
          float jaw=life.x;
          if(part!=4){
            // The lower jaw falls; lips and nose pull up.
            float low=smoothstep(-.98,-1.12,p.y+.1*abs(p.x));
            // Lips and teeth know where they belong; teeth show when it opens.
            if(part==7||part==8)low=0.;
            if(part==6||part==9)low=smoothstep(.7,.4,abs(p.x));
            if(part==6||part==7)q.z*=smoothstep(.15,.6,jaw);
            p.y-=low*jaw*.62;
            p.x*=1.-.12*low*jaw;
            float mid=exp(-sq((p.y+.6)/.35));
            p.y+=.13*jaw*mid;p.x*=1.+.1*jaw*mid;
            // It narrows its eyes.
            if(part==3)p.y=mix(p.y,.32,.35*jaw);
          }else{
            float far=max(0.,length(p)-1.5);
            float gust=sin(2.2*life.y-1.3*far+3.*own*tau)+.5*sin(3.7*life.y-2.*far+dice*6.);
            p+=vec2(-p.y,p.x)/length(p)*gust*far*(.035+.07*jaw);
            p*=1.+.05*far*(jaw+.6*life.w);
            p.y-=.55*jaw*smoothstep(1.,.2,abs(p.x))*step(p.y,0.);
          }
          p*=1.04;
          q.z*=1.+.25*jaw;
        }else if(kind==3){
          if(part==5){
            float s=sign(p.x);
            vec2 a=vec2(1.35,.3);
            vec2 v=vec2(abs(p.x),p.y)-a;
            float far=smoothstep(.0,3.2,length(v));
            v=turn(life.x*(.06+.17*far))*v;
            v.x*=1.-.1*far*max(0.,life.x);
            p=a+v;p.x*=s;
          }else if(part==6){
            float far=max(0.,-1.4-p.y);
            p.x+=.13*far*sin(1.7*life.z-1.5*far+p.x);
          }else p.x+=.05*(p.y-1.4)*sin(.9*life.z);
          p.y+=.09*life.x-.12;
        }
        return vec4(p,q.z,q.w);
      }
    `,
      material: additive,
      order: 3,
      fragment: `gl_FragColor=vec4(paint,alpha*bell(3.3*(st.y-.5)));`,
    },
  );
}

function dust(w) {
  scatter(
    w,
    2600,
    `
    float age=fract(hash21(vec2(salt,id))+.14*swift*(1.+.22*sin(id+salt))+.043*A.y);
    float liftOff=age*(.33+age*(2.81+1.3*B.z+.22*punch.x))*(1.-.7*spring.x);
    float t=tau*u+.086*swift+.26*C.z+.081*E.w+.23*age*D.y;
    float r=1.59+liftOff;
    p=vec3(cos(t)*r,sin(t)*r,-.32+A.z+.27*F.y);
    size=.02+.025*sq(C.x)+.021*lightBand(idx);
    shape=vec2(1.+liftOff,.81);angle=t;
    paint=ramp(.6+.37*E.x-.45*age);
    alpha=falloff(age)*(.21+.35*lightLevel.z+.28*B.w)*(1.-.9*max(look.x,look.y))*(1.-.5*look.z);
  `,
    { code: 'uniform vec4 look;uniform vec3 spring;' },
  );
}

// All in black: a body that starts as the disc, and long feathers behind it.
function bird(w) {
  const steps = 160,
    rings = 6;
  const outline = raven(steps);
  const position = [],
    normal = [],
    uv = [],
    index = [];
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * 2 * Math.PI,
        f = j / rings;
      position.push(f * Math.sin(a), f * Math.cos(a), 0);
      normal.push(f * outline[i][0], f * outline[i][1], 0);
      uv.push(i / steps, f);
      if (j < rings && i < steps) {
        const k = j * (steps + 1) + i;
        index.push(k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1);
      }
    }
  const body = new T.BufferGeometry();
  body.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  body.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  body.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  body.setIndex(index);
  const stand = /* glsl */ `
    uniform vec4 flown,look,flying;
    varying vec2 flat_;
    // On the circle where the moon's limb is seen, facing the camera.
    vec3 stand(vec2 q,float near){
      float far=length(cameraPosition);
      vec3 out_=cameraPosition/far;
      vec3 up=normalize(vec3(0.,1.,0.)-out_*out_.y),side=cross(up,out_);
      float edge=${R}*sqrt(1.-sq(${R}/far));
      // It grows as it comes towards us, turns, and gets small in the sun.
      float s=mix(1.,.86,smoothstep(.2,1.,flown.x))*mix(1.,.0,flown.z);
      q=turn(.75*flown.z*sin(2.*flown.z)+.1*sin(.3*flown.y)*flown.x)*q*s;
      q.y+=flown.x*(flying.w*(1.-flown.z)+.5*sin(pi*flown.z));
      // It comes from outside the picture, however wide that is.
      q.x-=(far/(projectionMatrix[0][0]*edge)+1.4)*flown.w;
      flat_=q;
      return out_*(${(R * R).toFixed(4)}/far+near)+(side*q.x+up*q.y)*edge;
    }
  `;
  const black = /* glsl */ `
    float r=length(flat_);
    // Light bends a little round every edge in front of the sun.
    vec3 c=vec3(.0025,.0018,.005)+dye[0]*.012*flown.x;
    float glow=alpha*exp(-1.1*r*r);
    c+=mix(dye[1],dye[2],.4)*glow*.5*step(.001,look.w);
    gl_FragColor=vec4(c,1.);
  `;
  const material = {
    transparent: true,
    blending: T.NormalBlending,
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
  };
  sheet(
    w,
    2 * 34,
    22,
    4,
    /* glsl */ `
    float s=idx%2==0?-1.:1.;
    int own=idx/2;
    // Ten fingers, eleven feathers along the arm, thirteen short ones over them.
    float k=own<10?float(own)/9.:own<21?float(own-10)/10.:float(own-21)/12.;
    float along=st.x,across=st.y*2.-1.;
    float open=smoothstep(.0,1.,flown.x*1.35-.35*(own<10?1.-k:.5));
    vec2 shoulder=vec2(.24,.42),wrist=mix(vec2(.4,.35),vec2(1.42,.86),open),elbow=mix(vec2(.36,.2),vec2(.82,.52),open);
    vec2 root,way;float a,l,wide;
    if(own<10){
      root=mix(wrist,wrist+vec2(.16,.0),1.-k);
      a=mix(-1.9,mix(.8,-.98,pow(k,.85)),open);
      l=mix(1.45,1.0,k*k)*(.35+.65*open);wide=.088;
    }else if(own<21){
      root=k<.5?mix(wrist,elbow,2.*k):mix(elbow,shoulder,2.*k-1.);
      a=mix(-1.7,mix(-1.02,-1.5,k),open);l=mix(1.02,.72,k)*(.4+.6*open);wide=.13;
    }else{
      root=k<.5?mix(wrist+vec2(.12,.03),elbow,2.*k):mix(elbow,shoulder,2.*k-1.);
      root.y+=.03;a=mix(-1.7,mix(-.5,-1.45,k),open);l=.42;wide=.16;
    }
    // the fingers close and trail as the wrist folds, and bend behind the stroke
    a+=(flying.x-flying.y)*.5*(own<10?along:0.)-(1.-flying.z)*(own<10?1.4:.4)+.16*along*(own<10?1.:-.3);
    way=vec2(cos(a),sin(a));
    float shape_=sqrt(sat(along*9.))*sqrt(sat((1.-along)*(own<10?5.:9.)))*(own<10?mix(1.,.7,smoothstep(.3,.6,along)):1.);
    vec2 q=root+way*along*l+vec2(-way.y,way.x)*across*wide*shape_;
    // The stroke of the wing, seen from behind: it swings about the shoulder,
    // the outer part a little later.
    vec2 from_=q-vec2(.24,.42);
    float far=max(0.,from_.x);
    from_.x*=mix(1.,.45+.55*flying.z,smoothstep(.5,1.4,far)*open);
    from_=turn(mix(flying.x,flying.y,smoothstep(.6,1.7,far))*smoothstep(0.,.5,far)*open)*from_;
    q=from_+vec2(.24,.42);
    q.x*=s;
    p=stand(q*step(.001,flown.x),.004+.0001*float(own));
    alpha=.35*smoothstep(.55,1.,abs(across))+.12*(1.-along);
  `,
    {
      code: stand,
      fragmentCode: 'varying vec2 flat_;uniform vec4 flown,look;',
      material,
      order: 5,
      fragment: black,
    },
  );
  batch(
    w,
    body,
    1,
    /* glsl */ `
    float open=smoothstep(0.,.8,flown.x);
    vec2 q=mix(position.xy,normal.xy,open);
    q.x*=1.+.06*open*flying.x;
    p=stand(q*step(.0005,max(flown.x,look.w)),.01);
    alpha=.5*smoothstep(.86,1.,st.y)*open;
  `,
    {
      code: stand,
      fragmentCode: 'varying vec2 flat_;uniform vec4 flown,look;',
      material,
      order: 6,
      fragment: black,
    },
  );
}
