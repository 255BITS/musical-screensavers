import * as T from 'three';
import { batch, backdrop, studio } from './stage.js';
import { omens } from './dream.js';
import { onSky } from './subject.js';
import { mirror } from './mirror.js';
import { gradual } from '../gradual.js';
import { clamp, mix, random, shuffled, smooth } from '../random.js';
import { uniform, color } from '../world.js';
import { pictures } from './metropolis-faces.js';
import { lamps, signs, street, town, townGLSL } from './metropolis-town.js';
import { causeway, traffic } from './metropolis-traffic.js';
import { writing } from './metropolis-words.js';
import { brackets, garages } from './metropolis-fittings.js';
import { BeatShape, wingbeats } from './fliers.js';
import { horizon } from './foresight.js';
import { freighter, freighterGLSL } from './metropolis-freighter.js';

// A town at night, seen across the harbor. Its lit windows are the dots of a
// picture: a face as wide as a district wakes up, blinks and watches the cars.
// Then we drive in between its eyes, and something runs along with us through
// the windows. At a peak the owl spreads its wings, which are skyscrapers.
const owl = 0,
  cat = 1,
  whale = 2,
  horses = 3,
  serpent = 4;
const harbor = 21.5,
  ride = 17;
const { sin, exp, PI } = Math;
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);

export const metropolis = gradual(function* (models, seed) {
  const w = studio(models, seed, 'metropolis', { bloom: 0.135, exposure: 1.02 });
  w.palette(
    [0x21c8ff, 0x3a2bd0, 0xff8a2a],
    [0x2fe6c4, 0x1650b4, 0xff5a3c],
    [0xff6fb0, 0x5a2bc8, 0xffb03a],
    [0x7fb2ff, 0x243fb0, 0xffc04a],
  );
  // The far districts lie 420 beyond the quay. Cut off earlier, the avenue ended in bare sky.
  w.camera.near = 0.3;
  w.camera.far = 700;
  const u = w.uniforms;
  const rng = random(seed ^ 0x41f7);
  Object.assign(u, {
    aim: uniform(new T.Vector3(0, 9, 100)),
    flight: uniform(new T.Vector4()),
    owlWing: uniform(new T.Vector4()),
    inTown: uniform(0),
    night: uniform(color(0x04060f)),
    moonAt: uniform(new T.Vector3()),
    murk: uniform(0),
    power: uniform(new T.Vector4(0, -1, 0, 0)),
    hub: uniform(new T.Vector3(0, -15, 0)),
    echo: uniform(0),
    rush: uniform(0),
    beam: uniform(new T.Vector4()),
  });
  const show = yield* pictures(w);
  yield;
  writing(w, () => stage);
  const sail = freighter(w);
  sky(w);
  town(w, show, seed);
  yield;
  signs(w);
  brackets(w);
  traffic(w);
  garages(w);
  causeway(w);
  lamps(w);
  ground(w);
  cloud(w);
  yield;
  // The owl stays seated while the town is spelling.
  const ready = () => stage.act.town && u.wordsTake.value.z <= 0;
  const omen = omens(w, { rest: 34, first: 14, rise: 2.4, hold: 8.2, fall: 3, ready });
  const stage = new Stage(w, rng, omen, sail);
  mirror(w, [w.scene.getObjectByName('ground')], 0, (renderer) => u.gaze.value.w > 0 && show.draw(renderer));
  const { dispose } = w;
  w.dispose = () => {
    show.dispose();
    dispose();
  };
  w.updates.push((_, fraction) => stage.show(fraction));
  w.hero = () => {
    const { x, y } = u.moonAt.value;
    return onSky(w, x, y, 0.065);
  };
  return w;
});

// The program of a visit. Faces over the harbor and rides through the avenue
// take turns, and the music pushes the hands of the clock.
class Stage {
  constructor(w, rng, omen, sail) {
    this.w = w;
    this.sail = sail;
    this.omen = omen;
    // No owl was recorded: its wings go the doves' way, very slowly.
    this.owlBeat = new BeatShape(wingbeats(w), 'dove', Math.floor(1e4 * (1 + w.design[2])));
    const v = w.design;
    const guests = shuffled(v[9] > 0 ? [cat, whale, horses] : [cat, serpent, horses], rng);
    this.program = [owl, ...guests].flatMap((face) => [
      { town: true, face },
      { town: false, face },
    ]);
    // Who asked for less motion stays on the quay.
    this.still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (this.still) this.program = this.program.filter((act) => act.town);
    this.part = 0;
    this.age = 0;
    this.first = true;
    this.side = v[4] > 0 ? 1 : -1;
    this.look = [0, 0, 0, 0];
    this.last = this.look.slice();
    this.blink = 3;
    this.wink = 0;
    this.pupil = 3;
    this.wings = 0;
    this.lastAge = 0;
    // The blackout: how far it has closed in, seconds since the light came
    // back, how strong that was, and what it takes from the moment.
    this.dark = this.rush = this.woke = this.mode = this.side2 = this.gold = 0;
    this.wave = Infinity;
    this.blow = this.echo = this.fill = this.linger = 0;
    this.struck = null;
    w.simulations.push((dt) => this.step(dt));
    const { moonAt } = w.uniforms;
    moonAt.value.set(0.4 * this.side + 0.05 * v[8], 0.33 + 0.03 * v[5], -1);
    this.rng = rng;
  }
  get act() {
    return this.program[this.part];
  }
  // Before a big moment the town goes dark around one last house, which fills
  // with light. On the moment that light runs out through every street.
  blackout(dt) {
    const f = this.w.foresight,
      flying = this.omen.value.y >= 0;
    this.struck ??= f.struck;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      this.release(clamp(f.force, 0.6, 1.5) * (0.35 + 0.65 * Math.min(1, 1.6 * this.dark)), f.times > 0, f.landedGrand);
    } else if (f.pause[2] > this.woke + 0.3 && this.wave > 2.4 && this.dark > 0.2)
      this.release(0.7 * f.pause[2], false, false);
    this.woke = f.pause[2];
    const soon = f.until < horizon ? smooth(horizon, 0.8, f.until) * Math.min(1, f.force) : 0;
    const quiet = 0.85 * Math.max(f.pause[0], f.pause[1]);
    const goal = flying ? 0 : Math.max(soon, quiet);
    if (this.dark < 0.02 && goal > 0 && this.wave > 2.3) {
      this.mode = f.pick('metropolis', 3);
      this.side2 = f.pick('metropolis:ear', 2) ? 1 : -1;
    }
    // The last house fills in step with the time that is left.
    const fill = f.until < horizon ? smooth(horizon - 0.3, 0.15, f.until) : 0;
    this.fill += this.wave < 1 ? 0 : clamp(fill - this.fill, -0.9 * dt, 0.8 * dt);
    this.wave += dt;
    // The dark stays until the returning light has covered it.
    if (this.wave > 2.3 && this.wave - dt <= 2.3) this.dark = 0;
    else if (this.wave > 2.3) this.dark += clamp(goal - this.dark, -0.9 * dt, 0.6 * dt);
    this.rush += dt * (this.wave < 8 ? 3.5 * smooth(0, 0.5, this.wave) * this.blow * Math.exp(-0.7 * this.wave) * (f.calm ? 0.3 : 1) : 0);
  }
  release(blow, again, grand) {
    this.wave = 0;
    this.blow = blow;
    this.echo = +(again || grand);
    this.gold = +grand;
  }
  step(dt) {
    const { w, omen, rng } = this;
    const { punch, mass } = w.meter.response;
    const flying = omen.value.y >= 0;
    this.blackout(dt);
    this.lastAge = this.age;
    this.last = this.look.slice();
    // Nobody leaves while the bird is in the air, and nobody starts for the
    // clouds with a moment about to land or just landed.
    const f = w.foresight,
      end = this.act.town ? harbor - 4 : ride - 8.5,
      stay =
        ((f.until < horizon || this.wave < 3) && this.age > end && this.age < end + 3) ||
        // The town stays up until what its windows spell has been read.
        (this.act.town && w.uniforms.wordsTake.value.z > 0 && this.age > harbor - 3);
    this.linger += clamp(+stay - this.linger, -1.5 * dt, 1.5 * dt);
    // A title that waits for the town brings the ride home sooner.
    const haste = !this.act.town && w.inscription.due ? 2.3 : 1;
    this.age += dt * (flying ? 0.05 : (0.94 + 0.3 * w.meter.drive + 0.3 * mass[3]) * (1 - 0.92 * this.linger) * haste);
    // Nor does the bird have to be cut off in the air.
    if (!flying && this.age > (this.act.town ? harbor : ride)) {
      this.part = (this.part + 1) % this.program.length;
      this.age = this.lastAge = 0;
      this.first = false;
      this.blink = 2.4;
    }
    // It looks at one thing for a while, then quickly at another.
    this.blink -= dt;
    if (this.blink < 0) {
      this.blink = 1.5 + 2.4 * rng();
      this.wink = 1;
      const wide = rng() < 0.3 ? 0 : 1;
      this.look[2] = wide * (rng() < 0.5 ? -1 : 1) * (1.4 + 1.6 * rng());
      this.look[3] = wide * (rng() - 0.62) * 3;
    }
    this.wink = Math.max(0, this.wink - dt * 3.4);
    const swift = -Math.expm1(-dt * 5);
    this.look[0] += (this.look[2] - this.look[0]) * swift;
    this.look[1] += (this.look[3] - this.look[1]) * swift;
    this.pupil += (2.4 + 2.5 * punch[0] - this.pupil) * -Math.expm1(-dt * 9);
  }
  show(fraction) {
    const { w, act, omen } = this;
    const u = w.uniforms;
    const v = w.movement.pose;
    const age = mix(this.lastAge, this.age, fraction);
    const t = w.time;
    const [bird, since] = omen.value;
    const waking = this.first ? smooth(1.6, 2.6, age) : smooth(2.6, 3.6, age);
    const shut = Math.sin(PI * clamp(this.wink)) ** 2;
    const lid = act.town ? Math.max(1 - waking, shut) : 0;
    let kind = act.face;
    // For the great flight everybody makes room for the owl.
    let awake = act.town ? (this.first ? 1 : smooth(0.6, 2.4, age)) : 1 - smooth(3.4, 5.2, age);
    if (this.still) awake *= 1 - smooth(harbor - 1.6, harbor, age);
    if (act.town && since >= 0 && kind !== owl) {
      awake *= Math.abs(2 * clamp(since / 1.4) - 1);
      if (since > 0.7 && since < 13) kind = owl;
    }
    const nod = 0.05 * sin(0.7 * t) + 0.14 * this.side * bump((age - 9.2) / 3.2) * (kind < whale);
    u.mien.value.set(kind, lid, lid, nod * (1 - bird));
    u.gaze.value.set(
      mix(this.last[0], this.look[0], fraction),
      mix(this.last[1], this.look[1], fraction),
      this.pupil,
      awake,
    );
    if (kind >= whale) u.gaze.value.x = clamp((age - 1.5) / (harbor - 2), 0, 0.999);
    u.speak.value = w.movement.response.punch[1];
    u.squint.value = act.town ? 0 : 3.2 * smooth(0.8, 3, age);
    u.inTown.value = act.town ? 0 : smooth(2.5, 8, age);

    u.flight.value.set(bird, bird * (9 + 3.5 * bump((since - 2) / 9)), 0, 0);
    const beat = 0.4 * Math.max(0, since),
      owl_ = this.owlBeat;
    // root, middle and tip of the wing, each a little later, then the body
    u.owlWing.value.set(owl_.stroke(beat), owl_.stroke(beat - 0.055), owl_.stroke(beat - 0.11), owl_.rise(beat));
    // Where the camera stands on the quay and looks to, also as the ride begins.
    const wander = 6 * sin(0.13 * t + 2 * v[4]);
    const eye = [wander, 9 + 0.8 * v[5], 104 + 3 * v[6]];
    let slope = [0, 5.4 / eye[2]],
      fov = 41.5,
      murk = 0,
      up = 0;
    if (act.town) {
      // Along the quay. Once, the camera steps aside, and the face comes apart
      // into houses that stand far behind each other.
      const aside =
        34 *
        this.side *
        bump((age - 13.4) / 5.6) *
        (1 - bird) *
        (this.still ? 0 : act.face < whale ? 1 : 0.25);
      up = this.first || this.still ? 0 : 1 - smooth(0, 3.2, age);
      eye[0] = wander * (1 - bird) + aside;
      eye[1] += 62 * up - 2.5 * bird;
      eye[2] += 22 * bird;
      slope = [(-0.55 * eye[0] - 0.2 * aside) / eye[2], (5.4 + 15 * bird) / eye[2]];
      murk = this.first || this.still ? 0 : 1 - smooth(0.2, 2.6, age);
      u.aim.value.set(wander * (1 - bird), 9, 100);
    } else {
      const go = smooth(0, 10, age);
      const climb = ease(clamp((age - 9.2) / 7.2));
      const z = eye[2] - eye[2] * go - 4.6 * (age - 1 + exp(-age));
      const weave = 0.9 * sin(0.31 * t) * go * (1 - climb);
      eye[0] = wander * (1 - go) + weave;
      eye[1] = mix(mix(eye[1], 3.3 + 0.4 * v[5], smooth(0.35, 0.95, go)), 78, climb);
      const near = [(-0.7 * weave + 0.6 * sin(0.23 * t + 1)) / 16, 0.12 - 0.42 * bump((age - 10.4) / 6.4)];
      // At last it looks up at the moon, over the roofs of the town.
      up = smooth(13.9, ride - 0.05, age);
      slope = [mix((-0.55 * wander) / eye[2], near[0], go), mix(slope[1], near[1], go)];
      eye[2] = z;
      fov = mix(41.5, 60 + 3 * v[7], go);
      murk = smooth(13.3, 16, age);
      u.aim.value.set(wander, 9, 100);
    }
    // The ride ends and the next sight of the harbor begins with one and the
    // same piece of sky, which is too far away to show where we stand.
    this.sail(act.town ? (this.first || this.still || age > 9 ? null : ride + age) : age);
    fov = mix(fov, 25, up);
    const half = Math.atan(Math.tan((1.08 * fov * PI) / 360) * Math.max(1, 1.45 / w.camera.aspect));
    const lift = Math.max(0.3, half + 0.06);
    slope[0] = mix(slope[0], 0.31 * this.side, up);
    slope[1] = mix(slope[1], Math.tan(lift), up);
    const at = [eye[0] + 60 * slope[0], eye[1] + 60 * slope[1], eye[2] - 60];
    u.murk.value = murk;
    // Until the second ring too has left the farthest houses.
    const run = this.wave < 2.4 && this.wave >= 0;
    u.power.value.set(this.dark, run ? 62 * this.wave : -1, run ? Math.min(1.3, this.blow) : 0, this.mode);
    u.echo.value = this.echo;
    u.rush.value = this.rush;
    // The central house, one of the two ears, or in the avenue a house ahead.
    const side = this.mode === 1 ? this.side2 : 0;
    const ahead = act.town ? (side ? -2.5 : -15) : Math.min(side ? -2.5 : -15, eye[2] - 70);
    // The central house stands on arches, so its light starts higher.
    const foot = side || !act.town ? 1 : 13,
      top = side ? 54 : 41;
    u.hub.value.set(side * (street + 15), ahead, foot + (top - foot) * this.fill);
    // For the greatest moment two beams of gold stand up from the house.
    const crown = side ? 57 : 41;
    u.beam.value.set(
      (u.hub.value.x - eye[0]) / Math.max(1, eye[2] - ahead),
      (crown - eye[1]) / Math.max(1, eye[2] - ahead),
      this.gold && this.wave < 8 && up < 1 ? smooth(0, 0.35, this.wave) * Math.exp(-0.45 * Math.max(0, this.wave - 3)) * smooth(8, 5, this.wave) * (1 - up) : 0,
      0.3 + 0.4 * smooth(0, 3, this.wave),
    );
    w.view(eye, at, fov, 1.45);
    // What fills the picture then is the sky, and that is far away.
    w.focus += 6000 * up ** 8;
  }
}
const bump = (x) => (x <= 0 || x >= 1 ? 0 : ease(clamp(3 * x)) * ease(clamp(3 - 3 * x)));

function sky(w) {
  return backdrop(
    w,
    /* glsl */ `
    uniform vec3 moonAt;
    uniform vec4 beam;
    ${townGLSL}${freighterGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      float up=ray.y;
      vec3 low=mix(dye[1]*.5,dye[2],.6)*.14*(1.-.45*gloom()),high=mix(dye[1],dye[0],.15)*.008+night*.5;
      vec3 c=mix(low,high,pow(sat(up*1.7+.02),.62));
      vec2 q=ray.xy/max(.12,-ray.z);
      // Down between the houses the air is thick and dark.
      c*=mix(.4,1.,smoothstep(-.02,.1,up));
      vec3 air=c;
      // Long banks of cloud, lit by the town from below.
      float bank=fbm(vec2(q.x*2.2+.012*swift+salt,q.y*8.5));
      float wisp=fbm(vec2(q.x*5.+.02*swift,q.y*22.+salt));
      float cover=smoothstep(.3,.62,bank+.3*wisp-.12);
      vec3 lit_=mix(dye[2],dye[1],sat(.2+2.2*up))*(.15-.2*sat(up))*(1.-.6*gloom());
      c=mix(c,max(lit_,vec3(0.))+high,cover*.72*smoothstep(-.02,.1,up));
      vec2 s=q*190.;
      vec2 cell=floor(s);
      float star=hash21(cell+salt);
      vec2 off=fract(s)-.5-.3*(vec2(hash21(cell+3.),hash21(cell+9.))-.5);
      c+=mix(vec3(.75,.85,1.),vec3(1.,.8,.6),hash21(cell+5.))*smoothstep(.93,1.,star)*exp(-dot(off,off)*46.)*
        (.8+.3*sin(3.*swift+star*400.))*smoothstep(.12,.4,up)*(1.-cover);
      // The moon.
      // Measured on the picture, so that it stays round towards the edge.
      vec3 seen_=mat3(viewMatrix)*ray,there=mat3(viewMatrix)*normalize(moonAt);
      vec2 m=(seen_.xy/max(.01,-seen_.z)-there.xy/max(.05,-there.z))/.065;
      float r=length(m);
      if(there.z<-.05){
        float seas=fbm(m*1.7+4.)*.7+.3*fbm(m*5.+9.);
        vec3 disc=vec3(.85,.66,.45)*(1.05-.62*smoothstep(.42,.66,seas))*(1.-.35*r*r);
        c=mix(c,disc*mix(1.,.42,cover),smoothstep(1.02,.985,r));
        c+=mix(vec3(1.,.86,.66),dye[1],.4)*(.2*exp(-1.3*max(0.,r-1.))+.05*exp(-.35*r));
      }
      c=freighter(c,q,air);
      if(beam.z>0.&&ray.z<0.){
        vec2 d=q-beam.xy;
        float a=atan(d.x,max(.001,d.y));
        float ray_=bell((abs(a)-beam.w)*17.)+.6*bell(a*22.);
        c+=mix(vec3(1.,.76,.38),dye[2],.2)*.34*beam.z*ray_*smoothstep(0.,.1,d.y)*exp(-.75*length(d));
      }
      return c;
    }`,
  );
}

// The harbor, the quay and the wet avenue, which all lie on one level and
// reflect the town.
function ground(w) {
  batch(w, new T.PlaneGeometry(1, 1), 1, 'p=vec3(position.x*560.,0.,-60.-position.y*420.);', {
    code: townGLSL,
    fragmentCode: townGLSL + 'uniform sampler2D mirrorImage;uniform vec2 frame;uniform float murk;',
    fragment: /* glsl */ `
    vec3 v=at-cameraPosition;
    float d=length(v);
    vec2 uv=gl_FragCoord.xy*frame;
    vec3 c;
    if(at.z>5.9){
      // Swell that lies across the view, finer with the distance.
      vec4 tide=fieldAt(neuralA,field3,8,at.xz*.05);
      vec2 g=at.xz*vec2(.22,.62)+tide.xy*.5;
      float a=noise(g+vec2(.3,.7)*swift)-.5,b=noise(g*2.3+vec2(-.5,1.1)*swift)-.5,e=noise(g*vec2(4.,6.3)+vec2(.8,-1.7)*swift)-.5;
      float rough=.55+.6*mass.x+.5*flight.x;
      vec2 slope=vec2(.42*a+.3*b,a+.8*b+.5*e)*rough*smoothstep(0.,14.,at.z-5.9);
      vec3 image=vec3(0.);
      for(int i=0;i<4;i++)
        image+=texture2D(mirrorImage,uv+slope*vec2(.02,.05)+vec2(0.,(float(i)-1.2)*.013*(.5+b))).rgb*.25;
      float glance=pow(1.-sat(-v.y/d),3.);
      c=mix(vec3(.004,.009,.018)+dye[1]*.012,image,mix(.45,.86,glance));
      // Crests catch the lamps.
      c+=haze(0.)*.5*smoothstep(.2,.42,a+.6*b);
      c+=mix(vec3(1.,.7,.35),dye[2],.3)*smoothstep(.55,.8,a+b+e)*.35*(.4+lightLevel.z);
    }else if(at.z>-3.||abs(at.x)>street+.1){
      // The quay.
      c=vec3(.02,.019,.026)*(.8+.4*noise(at.xz*2.));
      c+=vec3(1.,.66,.32)*.11*bell(.6*(at.z-4.4));
      // Streets between the blocks, full of lamps, seen from above the roofs.
      vec2 block=abs(fract(at.xz/vec2(23.,17.))-.5)*vec2(23.,17.),soft_=fwidth(at.xz)+1.1;
      c+=vec3(1.,.5,.2)*.3*inTown*(bell(block.x/soft_.x)/soft_.x+bell(block.y/soft_.y)/soft_.y)*(1.-gloom());
    }else{
      float wet=fbm(at.xz*vec2(.8,.35)+salt);
      float grit=noise(at.xz*17.);
      vec2 slope=vec2(noise(at.xz*3.)-.5,noise(at.xz*vec2(4.,1.3)+9.)-.5)*(1.3-wet);
      vec3 image=vec3(0.);
      for(int i=0;i<4;i++)image+=texture2D(mirrorImage,uv+slope*vec2(.02,.03)+vec2(0.,(float(i)-1.5)*.016)).rgb*.25;
      float shine=mix(.14,.72,smoothstep(.36,.62,wet))*mix(.6,1.,pow(1.-sat(-v.y/d),2.));
      c=vec3(.013,.014,.02)*(.7+.6*grit)+image*shine;
      float dash=smoothstep(.42,.46,fract(at.z*.2))*(1.-smoothstep(.92,.96,fract(at.z*.2)));
      float line=bell(abs(at.x)*15.)*dash+bell((abs(at.x)-3.5)*17.);
      c+=vec3(.62,.6,.52)*.32*line*(.6+.4*grit);
      // Sidewalk with a curb.
      float walk=smoothstep(3.9,3.93,abs(at.x));
      c=mix(c,vec3(.03,.029,.035)*(.7+.5*grit)+image*.2+vec3(1.,.66,.36)*.05,walk);
      c+=vec3(.2)*bell((abs(at.x)-3.92)*40.)*.4;
      // A crossing now and then.
      float zebra=step(.5,fract(at.x*.9))*step(abs(mod(at.z,46.)-20.),1.5)*step(abs(at.x),3.4);
      c+=vec3(.6,.58,.52)*.22*zebra*(.6+.4*grit);
    }
    gl_FragColor=vec4(mix(c,haze(0.),veil(at)),1.);
  `,
  }).name = 'ground';
}

// Torn cloud between us and the moon, as we rise from the avenue and sink to the harbor.
function cloud(w) {
  const veil = batch(w, new T.PlaneGeometry(2, 2), 1, 'st=position.xy;', {
    order: 60,
    material: { transparent: true, depthTest: false, depthWrite: false },
    fragmentCode: townGLSL + 'uniform float murk;',
    fragment: /* glsl */ `
    vec2 q=st*vec2(.95,3.1);
    float far=fbm(q+vec2(.09*swift,-1.3*murk)+salt),near=fbm(q*vec2(2.3,2.7)+vec2(-.13*swift,-2.2*murk)+1.6*far);
    // Torn dark banks that slide over the stars and the moon, never a wall.
    float thick=smoothstep(.42,.66,far*.7+near*.36)*murk;
    // Their thin edges hold the light, their bodies none.
    vec3 c=mix(dye[1],dye[2],.5)*(.018+.09*bell((thick-.35)*4.));
    gl_FragColor=vec4(c,.86*thick);
  `,
  });
  veil.material.vertexShader = veil.material.vertexShader.replace(
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);',
    'gl_Position=vec4(position.xy,0.,1.);',
  );
  w.updates.push(() => (veil.visible = w.uniforms.murk.value > 0));
}
