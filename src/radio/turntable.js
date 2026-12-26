import * as T from 'three';
import { printInscription } from '../transport/press.js';
import { Parts, RIGHT, brass, iron, lit, metal, wood } from '../craft.js';
import { TAU, clamp, mix, random, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { uniform } from '../world.js';
import { additive, arcPerch, backdrop, batch, sheet, studio } from './stage.js';
import { omens } from './dream.js';
import { mirror } from './mirror.js';
import { landscape } from './turntable-land.js';
import { Cocked } from './cocked.js';

// The grooves catch the spectrum of a phrase, then grow into the hills of
// a moonlit town. The moon is the label itself, with its printed sunset.
// At a peak the tonearm lifts its head and turns out to be a black swan.
const center = [-1.84, 0.614, 0];
const play = 17;
const { sin, cos, exp } = Math;
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);

export const discGLSL = /* glsl */ `
  // platter: how far the record has turned, how far moon, land and swan
  // have come. needle: the angle at which it touches.
  uniform vec4 platter;
  uniform float needle,lamps;
  uniform vec3 moon;
  uniform highp sampler2D relief;
  // How far the record is bent back before a moment, and what came of it:
  // cocked, seconds since the stroke, how hard, and which ripple.
  uniform vec4 spring;
  const vec3 hub=vec3(-1.84,.614,0.);
  // Whatever comes up starts under the needle and follows the turn.
  float played(float a,float k){
    // Both paths around a circle meet smoothly at the back.
    float late=.5-.5*cos(a-needle);
    return smoothstep(.62*late,.62*late+.38,k);
  }
  float height(vec2 v){
    float r=length(v);
    return texture2D(relief,vec2((atan(v.y,v.x+.00001)-platter.x)/tau,r/3.84)).r;
  }
  // The rim curls up like a bow, and lets a ring run out when it is let go.
  float bent(vec2 v){
    float r=length(v)/3.81;
    float span=3.81*r;
    if(spring.z>.0&&spring.w>.5){
      float a=atan(v.y,v.x+.00001)-platter.x;
      span*=1.+.14*cos(a*(spring.w<1.5?2.:5.));
    }
    float ring=spring.z*exp(-sq((span-spring.y*4.5)*2.2))*exp(-1.3*spring.y);
    return .95*spring.x*r*r*r+.3*ring*smoothstep(.1,.35,r);
  }
  float ground(vec2 v){
    return bent(v)+(platter.z<=0.?0.:height(v)*played(atan(v.y,v.x+.00001),platter.z));
  }
  // The room as the lacquer sees it: two soft boxes and the bulbs.
  vec3 studioAt(vec3 r,float soft){
    vec3 c=mix(vec3(.012,.013,.024),dye[0]*.09+vec3(.03,.032,.05),smoothstep(-.2,.9,r.y));
    float key=smoothstep(.34+soft,.3,abs(r.x+.45))*smoothstep(.3+soft,.26,abs(r.z-.35))*smoothstep(.1,.4,r.y);
    float side=smoothstep(.16+soft,.1,abs(r.y-.3))*smoothstep(-.1,.5,r.x-r.z*.4);
    c+=vec3(1.,.95,.86)*1.15*key+mix(vec3(.5,.7,1.),dye[1],.35)*.55*side;
    return c;
  }
  // Glossy vinyl, black or dyed.
  vec3 vinyl(vec3 base,vec3 n,vec3 v,vec3 p,float shade){
    float nv=sat(dot(n,v)),edge=pow(1.-nv,3.5);
    vec3 r=reflect(-v,n);
    vec3 key=normalize(vec3(-.5,.85,.42));
    vec3 c=base*(.13+.95*sat(dot(n,key))+.3*sat(n.y*.5+.5));
    // Dusk in the valley, moonlight on the ridges.
    vec3 up=hub+vec3(0.,1.9,0.)-p;
    vec3 warm=vec3(1.,.66,.36)*lamps;
    c+=base*warm*(.9*sat(dot(n,normalize(up)))+.25)*1.1;
    vec3 way=moon-p;
    c+=(base+.006)*vec3(1.,.86,.62)*platter.z*1.25*sat(dot(n,normalize(way))+.1);
    c+=studioAt(r,.12)*(.1+.9*edge)*shade;
    c+=warm*pow(sat(dot(r,normalize(up+vec3(0.,-.9,0.)))),18.)*.5*shade;
    c+=vec3(1.,.84,.6)*platter.z*pow(sat(dot(r,normalize(way))),46.)*.6*shade;
    return c;
  }
`;

export const turntable = gradual(function* (models, seed) {
  const w = studio(models, seed, 'turntable', {
    sky: 0xadbcdb,
    fill: 0x401824,
    light: 0xffecca,
    fog: 0x0d0a1a,
    fade: [15, 25],
    dir: [-0.58, 0.79, -0.33],
    bloom: 0.093,
  });
  w.palette(
    [0x192963, 0x972031, 0xee9939],
    [0x3a2268, 0x79368a, 0xdf8d42],
    [0x104b4e, 0x942745, 0xe08a3a],
    [0x164933, 0x91321c, 0xf0ac54],
  );
  const u = w.uniforms;
  const rng = random(seed ^ 0x1a5e);
  Object.assign(u, {
    platter: uniform(new T.Vector4()),
    spring: uniform(new T.Vector4()),
    needle: uniform(0),
    lamps: uniform(0),
    moon: uniform(new T.Vector3(center[0], 3, -1)),
    relief: uniform(null),
    neck: uniform(Array.from({ length: 4 }, () => new T.Vector3())),
    girth: uniform(0),
    opened: uniform(new T.Vector4()),
    cardX: uniform(new T.Vector3(1, 0, 0)),
    cardY: uniform(new T.Vector3(0, 0, 1)),
    cardAt: uniform(new T.Vector3()),
    armAngle: uniform(0),
  });
  backdrop(
    w,
    /* glsl */ `
    uniform vec4 platter;
    vec3 sky(vec3 ray,vec2 xy){
      vec3 light=mix(dye[1],dye[2],sat(.4+.4*xy.x));
      float glow=bell(1.1*xy.y-.5)*bell(.6*xy.x+.2);
      vec3 c=mix(vec3(.006,.006,.014),dye[0]*.05,sat(.6+.5*xy.y))+light*.05*glow;
      // Lamps of the room, far out of focus.
      for(int i=0;i<9;i++){
        float k=float(i);
        vec2 at=vec2(2.*hash21(vec2(k,salt))-1.,.45+.55*hash21(vec2(salt,k)));
        at.x*=1.9;
        float d=length(xy-at),r=.05+.07*hash21(vec2(k,7.));
        c+=dye[i%3]*.085*smoothstep(r,r-.02,d)*(.65+.35*smoothstep(r-.03,r,d))*(.6+.6*lightBand(i));
      }
      // The light of the grooves, drawn out across the night sky.
      float dusk=platter.y;
      if(dusk>.0){
        float y=xy.y+.096*sin(3.*xy.x+.27*swift)+.072*cos(4.7*xy.x-.14*swift);
        vec3 night=mix(vec3(.008,.007,.028),vec3(.021,.063,.14),bell((y-.65)*2.9));
        float veil=bell((y-.65-.087*sin(.27*swift+xy.x))*5.);
        float fold=.46+.54*fbm(vec2(6.*xy.x+.22*swift,1.7*y));
        night+=mix(vec3(.05,.58,.54),vec3(.35,.1,.53),sat(.48+.5*sin(3.*y+xy.x+.23*swift)))*
          (.31+.25*lightLevel.y)*veil*fold;
        vec2 cell=xy*32.;
        float seed=hash21(floor(cell)+salt);
        vec2 drift=.36*(vec2(hash21(floor(cell)+1.7),hash21(floor(cell)+2.2))-.5);
        night+=vec3(.74,.85,1.)*step(.952,seed)*bell(length(fract(cell)-.5+drift)*9.)*(.6+.22*lightLevel.z);
        c=mix(c,night,dusk);
      }
      return c;
    }`,
  );
  const { below, move } = deck(w);
  yield;
  const disc = record(w);
  const land = landscape(w, rng);
  yield;
  label(w);
  const arm = tonearm(w);
  yield;
  mirror(w, [disc, ...below], center[1]);
  const omen = omens(w, { rest: 30, first: 13, rise: 1.8, hold: 7.6, fall: 2.2 });
  const ride = new Ride(w, omen, arm);
  w.updates.push((t, fraction) => {
    ride.show(fraction);
    move(t);
  });

  // The title is pressed into the near half of the record, around the label.
  // Seen from high up the rim leaves the picture, so the words move inwards.
  const near = new T.Vector3();
  const span = 2.1;
  const [x0, , z0] = center;
  const fits = (r) => {
    const { x, z } = w.camera.position;
    const facing = Math.atan2(z, x - x0);
    return [-0.5, -0.25, 0, 0.25, 0.5].every((k) => {
      const a = facing + k * span;
      return near.set(x0 + r * cos(a), 0.64, z0 + r * sin(a)).project(w.camera).y > -0.67;
    });
  };
  w.perch = (k) => {
    let r = 3.6;
    if (!fits(r)) for (let i = 0, step = 0.55; i < 9; i++, step /= 2) r += fits(r) ? step : -step;
    return arcPerch(w, [x0, 0.64, z0], r, Math.max(1.3, r - 1.4), span)(k);
  };
  w.hero = () => ({ at: [x0, 0.64, z0], radius: 3.84, normal: [0, 1, 0], turn: -u.platter.value.x });
  w.dispose = ((dispose) => () => {
    dispose?.call(w);
    land.dispose();
    u.dialMap.value.dispose();
  })(w.dispose);
  return w;
});

// The record plays for a phrase before the label rises.
export class Ride {
  constructor(w, omen, arm) {
    this.w = w;
    this.omen = omen;
    this.arm = arm;
    this.cue = new Cocked();
    this.size = 0;
    this.way = this.ripple = 0; // which pattern is promised, and which is under way
    this.age = this.lastAge = 0;
    this.begin = this.reveal = this.speed = 0;
    this.spin = this.lastSpin = 9 * w.design[9];
    this.still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    w.simulations.push((dt) => this.step(dt));
  }
  // The label clears the spindle before the land grows, and the last
  // trees settle back into the grooves before the label comes home.
  stage(age) {
    const k = ((age - this.begin) % (play + 31)) - play;
    if (k < 0) return [0, 0];
    const show = ease(this.reveal);
    return [
      show * smooth(0, 6, k) * (1 - smooth(25, 31, k)),
      show * smooth(3.5, 10, k) * (1 - smooth(19, 25, k)),
    ];
  }
  step(dt) {
    const { w } = this;
    const { mass } = w.meter.response;
    this.lastAge = this.age;
    this.lastSpin = this.spin;
    const music = w.musicActivity;
    this.age += dt * music * (0.9 + 0.35 * w.meter.drive);
    this.reveal = clamp(this.reveal + (music > 0.35 ? dt : -dt) / 2.7);
    if (!this.reveal) this.begin = this.age;
    const [dusk] = this.stage(this.age);
    // Slow from 33 1/3 rpm to a single moonlit panorama in about 15 s.
    const pace = mix(3.49, 0.36 + 0.11 * mass[0], dusk);
    // A finger can pull the record back. Otherwise the platter takes time
    // to get up to speed and coasts to a stop when the signal disappears.
    const { cue } = this,
      { pause, calm } = w.foresight;
    const held = cue.calm * cue.amp * smooth(0.05, 0.45, cue.p),
      quiet = calm ? 0 : pause[1];
    const off = cue.age < 3 ? 3.5 * cue.calm * cue.power * Math.exp(-1.8 * cue.age) : 0;
    const target = music * ((pace * (1 - held) - 0.55 * held) * (1 - quiet) + off);
    this.speed += clamp(target - this.speed, -dt * (held ? 6 : 2.25), dt * (off ? 8 : 4));
    this.spin += dt * (this.still ? 0.5 : 1) * this.speed;
  }
  show(fraction) {
    const { w, omen, arm } = this;
    const u = w.uniforms;
    const v = w.design;
    const age = mix(this.lastAge, this.age, fraction);
    const [dusk, land] = this.stage(age);
    const t = w.time;
    const swan = omen.value.x * ease(this.reveal);
    const { cue } = this,
      f = w.foresight;
    // A ring keeps its shape as it travels out to the rim.
    if (cue.step(f)) this.ripple = this.way;
    if (cue.waits) {
      const size = Math.min(1.3, (0.6 + 0.28 * cue.force) * (1 + 0.15 * Math.min(2, cue.times)) * (cue.grand ? 1.15 : 1));
      // A changed promise bends it further or less, without a jump.
      this.size = cue.amp > 0.01 ? this.size + (size - this.size) * -Math.expm1(-cue.dt * 5) : size;
      this.way = f.pick('turntable', 3);
    }
    const cocked = w.musicActivity * cue.calm * cue.amp * smooth(0, 0.75, cue.p) * this.size;
    u.spring.value.set(
      cocked,
      cue.age < 4 ? cue.age : 0,
      cue.age < 4 ? cue.calm * cue.power : 0,
      this.ripple,
    );
    u.platter.value.set(mix(this.lastSpin, this.spin, fraction), dusk, land, swan);
    u.lamps.value = dusk * (0.35 + 0.16 * u.punch.value[1]);
    u.opened.value.x = w.musicActivity;

    // Keep the meters and the full circle of vinyl in frame. Only the
    // moonrise changes the elevation. No beat-by-beat orbit of the deck.
    const low = this.still ? 0 : dusk;
    const a = 0.05 * v[4], h = 0.92 + 0.075 * v[5] - 0.29 * low;
    const r = 13.95 + 0.34 * v[6] + 0.4 * low;
    const eye = [r * sin(a) * cos(h) - 0.2 * low, r * sin(h), r * cos(a) * cos(h)];
    w.view(eye, [0.16 * v[7] - 0.24 * low, 0.28 + 0.72 * low, 0.3 - 0.3 * low], 38.8, 1.53);
    // Rotate about the diameter that faces us. The lower edge lifts
    // clear of the grooves and the disc finally faces the lens squarely.
    const toEye = Math.atan2(eye[0] - center[0], eye[2]);
    const rise = dusk;
    const card = u.cardAt.value;
    card.set(center[0] - 2.1 * rise * sin(toEye), 0.63 + 2.18 * rise, -2.1 * rise * cos(toEye));
    u.moon.value.copy(card);
    u.cardX.value.set(cos(toEye), 0, -sin(toEye));
    const tilt = Math.atan2(Math.hypot(eye[0] - card.x, eye[2] - card.z), eye[1] - card.y) * rise;
    u.cardY.value.set(sin(toEye) * cos(tilt), -sin(tilt), cos(toEye) * cos(tilt));
    const lift = cocked * (1 + 0.025 * Math.sin(31 * f.time) * smooth(0.6, 0.9, cue.p));
    arm(age, t, swan, omen.value.y, eye, lift);
  }
}

// The deck, unchanged by all this: plinth, platter, meters, buttons.
function deck(w) {
  const b = new Parts(w);
  const satin = metal(0x6c7791, 0.64),
    black = metal(0x1e222e, 0.24),
    silver = metal(0xc6cbd7, 0.79);
  b.soft(wood(0x8a421f), 0, -0.691, 0, 12.92, 1.33, 9.26, null, 0.093);
  b.soft(black, 0, 0.014, 0, 12.38, 0.24, 8.86, null, 0.083);
  b.soft(iron, 0, -1.38, 0, 12.52, 0.23, 8.78);
  b.soft(brass, 0, -0.43, 4.625, 12.67, 0.037, 0.044);
  for (const x of [-5.87, 5.87])
    for (const z of [-4.06, 4.06]) {
      b.cyl(satin, x, 0.148, z, 0.086, 0.057, null, 18);
      b.box(0x1a1f28, x, 0.182, z, 0.113, 0.012, 0.012);
    }
  const x0 = center[0];
  for (const [y, r, h, m] of [
    [0.246, 3.96, 0.23, satin],
    [0.399, 3.96, 0.126, black],
    [0.481, 3.99, 0.054, silver],
    [0.53, 3.89, 0.077, iron],
    [0.575, 3.804, 0.047, black],
  ])
    b.cyl(m, x0, y, 0, r, h, null, 108);
  for (let j = 0; j < 178; j++)
    b.at(x0, 0, 0, [0, (TAU * j) / 178], () => b.box(silver, 0, 0.394, 3.96, 0.057, 0.057, 0.023));
  // A spindle beneath the rising label.
  b.cyl(silver, x0, 0.677, 0, 0.071, 0.15, null, 24);
  // Tonearm pivot, pitch slider and cue buttons.
  b.cyl(satin, 4.29, 0.31, -2.38, 0.813, 0.347, null, 52);
  b.cyl(iron, 4.29, 0.53, -2.38, 0.679, 0.126, null, 52);
  b.cyl(brass, 4.29, 0.73, -2.38, 0.44, 0.31, null, 40);
  b.cyl(black, 4.29, 0.876, -2.38, 0.366, 0.17, null, 40);
  b.soft(iron, 3.01, 0.21, -2.49, 0.323, 0.16, 2.17);
  b.soft(silver, 3.01, 0.358, -2.86, 0.46, 0.169, 0.183);
  for (let i = 0; i < 13; i++) b.box(satin, 2.654, 0.18, -1.53 - i * 0.163, 0.18, 0.07, 0.023);
  for (let i = 0; i < 2; i++) {
    const z = 1.17 + i * 1.21;
    b.soft(satin, 4.47, 0.241, z, 2.79, 0.21, 1.188);
    b.soft(iron, 4.47, 0.32, z, 2.65, 0.154, 1.09);
  }
  for (let i = 0; i < 3; i++) {
    b.cyl(satin, 3.49 + i * 0.91, 0.26, 3.65, 0.276, 0.249, null, 32);
    b.cyl(i === 0 ? lit(0xff7340, 1) : black, 3.49 + i * 0.91, 0.39, 3.65, 0.221, 0.041, null, 32);
  }
  const below = [b.bake()];
  w.uniforms.dialMap = { value: meterFace() };
  const dials = sheet(w, 2, 1, 1, 'p=vec3(4.47+position.x*2.48,.401,1.17+id*1.21-position.y*.982);', {
    fragmentCode: 'uniform sampler2D dialMap;',
    fragment: `
    float aura=1.32-.77*length(st-.5);
    gl_FragColor=vec4(texture(dialMap,st).rgb*aura*.8,1.);
  `,
  });
  const needles = [];
  for (let i = 0; i < 2; i++) {
    // Hide the part below the scale inside the fascia.
    b.rod(0x31121b, [0, -0.23, 0], [0, 0, -1.07], 0.017);
    b.rod(0x31121b, [0, 0, -1.07], [0, 0, -1.176], 0.017, 8, 0.5);
    const m = b.bake();
    m.position.set(4.47, 0.457, 1.91 + 1.21 * i);
    needles.push(m);
  }
  // Two illuminated meter strips along the edge of the plinth.
  const strips = batch(
    w,
    new T.BoxGeometry(),
    144,
    `
    int k=idx/12;
    float segment=mod(id,12.);
    p*=vec3(.17,.024,.099);
    p+=vec3(3.36+segment*.201,.193,-.66+.105*float(k));
    float amount=beat(k)*(.93+.129*A.x+.117*C.w+.079*E.x);
    paint=mix(vec3(.012,.022,.029),ramp(.094+.076*segment)*1.53,
      1.-smoothstep(amount-.092,amount+.12,(segment+.38)/12.));
  `,
  );
  below.push(dials, strips, ...needles);
  const move = (t) =>
    needles.forEach(
      (n, i) =>
        (n.rotation.y =
          0.747 -
          Math.min(
            1.47,
            1.43 * (i ? w.movement.high : w.movement.low) +
              0.407 * w.stroke.at(i ? 2 : 0, 0.09) +
              0.21 * w.stroke.part(1, 0.13, 0.5 * i),
          ) -
          0.028 * w.musicActivity * sin(t * 2.2 + i)),
    );
  return { below, move };
}

// The record is a round sheet that can rise into hills.
function record(w) {
  const ring = new T.PlaneGeometry(1, 1, 300, 84);
  const surface = batch(
    w,
    ring,
    1,
    /* glsl */ `
    float r=3.81*mix(.004,1.,st.y),a=tau*st.x;
    vec2 v=r*vec2(cos(a),sin(a));
    p=hub+vec3(v.x,ground(v),v.y);
  `,
    {
      code: discGLSL,
      fragmentCode: `${discGLSL}uniform float armAngle;uniform sampler2D mirrorImage;uniform vec2 frame;
        uniform vec4 opened;`,
      fragment: /* glsl */ `
    vec2 local=at.xz-hub.xz;
    float radius=length(local);
    vec2 dir=local/max(.003,radius);
    vec2 disk=turn(-platter.x)*local;
    vec4 die=fieldAt(neuralA,field1,16,disk*.91);
    vec3 view=normalize(cameraPosition-at);
    float r=radius+.004*sin(7.*disk.x+.48*die.z);
    // A pressure wave travels from the rim to the runout. The low register
    // bows the groove, the high register cuts finer ripples.
    float seat=atan(dir.y,dir.x+.0001)/tau;
    vec3 stroke_=chordAt((3.71-r)/2.15,seat);
    float cut=.27*stroke_.x*sin(6.*r+dir.x)+.17*stroke_.y*dir.y+.15*stroke_.z*sin(21.*r+7.*dir.x);
    cut+=.078*strain().z*sin(4.3*r+.32*swift);
    float radial=dot(turn(cut)*dir,normalize(vec2(-.47,.73)+.47*view.xz));
    float low=max(platter.y,platter.z);
    float spec=(pow(abs(radial),26.)+.42*pow(abs(radial),7.))*mix(1.,.3,low);
    r+=.047*stroke_.x*sin(3.*dir.y)+.027*stroke_.y*cos(6.*dir.x+2.*r);
    float fine=.21+.79*bell(fwidth(r)*44.);
    float groove=sin(294.*r+2.1*stroke_.z*dir.y)*fine;
    float space=smoothstep(1.56,1.61,r)*(1.-smoothstep(3.67,3.71,r));
    float gap=smoothstep(.092,.145,abs(sin((r+.32)*8.33)));
    vec3 iridescence=.58+.39*cos(vec3(1.1,2.4,4.1)+r*13.+2.*view.x+.86*wash.y+.81*inflect.z+.41*punch.y);
    vec3 base=vec3(.012,.015,.022);
    base+=vec3(.19,.27,.43)*spec*(.51+.62*space);
    base+=space*gap*(vec3(.014,.017,.021)+.19*iridescence*spec)*(1.+.47*groove);
    float arc=bell(2.12*(dir.y-.63*sin(3.14*r-.78*swift+.86*inflect.x+.58*stroke_.y)));
    float voice=mix(lightLevel.x,lightLevel.z,smoothstep(1.59,3.64,r));
    base+=space*gap*iridescence*(.44*arc+.48*sqrt(arc)+.08)*(.019+.135*voice)*(.78+.36*groove)*mix(1.,.45,low);
    base+=vec3(.17)*bell((r-3.765)*72.);
    // A ribbon of the spectrum winding down from the stylus toward
    // the runout. Its pitch and sheen persist between attacks.
    float winding=4.9*r+.61*sin(2.3*r+1.2*wash.z)+2.*pi*seat-.42*swift;
    float braid=bell((sin(winding)+.32*stroke_.y)*4.3);
    float shine=.36*voice+.16*sqrt(sat(stroke_.x+stroke_.z));
    vec3 iris=.57+.43*cos(vec3(.34,2.31,4.6)+3.6*r+1.1*dir.y-.22*swift);
    base+=space*gap*iris*opened.x*(.12+shine)*(.21+.78*braid)*(.79+.27*groove);
    // Where the label was, a brass star around the spindle.
    if(radius<1.27){
      float a=atan(disk.y,disk.x+.0001);
      float star=smoothstep(.02,-.02,radius-(.72+.34*pow(.5+.5*cos(8.*a),2.)));
      vec3 brass_=vec3(.9,.56,.2)*(.1+.9*pow(abs(radial),3.));
      base=mix(vec3(.02,.014,.02),brass_,max(star,bell((radius-1.18)*30.)));
    }
    // Hills. The grooves run round them like ploughed fields.
    vec3 up=vec3(0.,1.,0.);
    float hill=0.;
    if(platter.z>0.||spring.x+spring.z>0.){
      vec2 e=vec2(.03,0.);
      float h=ground(local)-bent(local);
      hill=smoothstep(.0,.12,h);
      up=normalize(vec3(ground(local-e.xy)-ground(local+e.xy),2.*e.x,ground(local-e.yx)-ground(local+e.yx)));
      float furrow=sin(74.*radius+3.*die.x)*smoothstep(.09,.02,fwidth(radius)*9.);
      float marble=fbm(disk*1.6+die.xy*.5+salt);
      vec3 field_=mix(vec3(.02,.024,.034),mix(dye[0],vec3(.1,.3,.2),.35)*.34,smoothstep(.36,.6,marble));
      field_=mix(field_,mix(dye[0],vec3(.03,.18,.23),.7)*.44,smoothstep(.43,.8,noise(disk*2.1+9.))*.75);
      vec3 soil=vinyl(field_*(1.+.35*furrow),up,view,at,.55);
      soil+=iridescence*.05*sat(furrow)*(.4+voice);
      base=mix(base,soil,platter.z*smoothstep(.0,.06,h));
    }
    if(spring.x+spring.z>0.){
      // Light slides over the bent vinyl, and gathers where the needle will fall.
      float turned=dot(up.xz,vec2(.55,-.83));
      // Its underside is dark, and only the edge of it is bright.
      float under=step(dot(up,view),0.)*(1.-platter.z);
      base=mix(base,vec3(.016,.018,.03)+vec3(.05,.06,.1)*groove*fine,under);
      base+=vec3(.2,.27,.42)*sat(turned*1.6)*(1.-platter.z)*(1.-under)*.6+dye[2]*spring.x*.55*bell((radius-3.76)*14.);
      vec2 aim=vec2(cos(needle),sin(needle))*opened.z;
      float far=length(local-aim),ring=mix(1.3,.16,sat(spring.x));
      base+=mix(dye[2],vec3(1.),.4)*sat(spring.x*1.5)*(bell((far-ring)*11.)+.6*bell(far*7.));
    }
    // What stands on the record stands in it twice.
    vec2 uv=gl_FragCoord.xy*frame+vec2(.0016,.003)*groove*fine+up.xz*.02*hill;
    vec3 image=texture2D(mirrorImage,uv).rgb;
    base+=image*low*mix(.62,.1,hill)*mix(1.,.72+.4*groove,.6)*(1.-.8*sat(spring.x));
    // Moonlight on the exposed grooves.
    base+=vec3(1.,.66,.36)*lamps*.045*bell(.42*(radius-1.9))*(1.+.8*groove)*gap;
    vec2 arm=turn(armAngle)*(at.xz+vec2(-4.29,2.38));
    float shadow=bell((arm.x+.17)*3.7)*smoothstep(0.,1.8,arm.y)*(1.-smoothstep(4.85,5.44,arm.y));
    base*=1.-.7*shadow*(1.-platter.w);
    // The needle writes with light.
    float touch=bell(5.*(radius-opened.z))*smoothstep(.0,.02,fract((atan(local.y,local.x)-needle)/tau))*
      exp(-9.*fract((atan(local.y,local.x)-needle)/tau));
    base+=dye[2]*touch*(.16+.9*punch.x)*(1.-platter.w)*opened.x;
    gl_FragColor=vec4(base,1.);
  `,
    },
  );
  return surface;
}

// The printed label tips off the spindle and catches the light.
function label(w) {
  const code = `${discGLSL}uniform vec3 cardX,cardY,cardAt;`;
  batch(
    w,
    new T.PlaneGeometry(1, 1, 128, 26),
    1,
    /* glsl */ `
    float a=tau*st.x,q=st.y;
    // Keep the printed point directly over the same groove as the
    // label begins to rise: cardX rotates into the plane of the lens.
    float bearing=a+platter.x+atan(-cardX.z,cardX.x);
    p=cardAt+(1.26+.16*platter.y)*q*(cos(bearing)*cardX+sin(bearing)*cardY);
    st=vec2(a,q);
  `,
    {
      code,
      fragmentCode: discGLSL,
      fragment: /* glsl */ `
    float q=st.y,a=st.x;
    vec2 disk=q*1.26*vec2(cos(a),sin(a));
    float radius=length(disk);
    vec3 swell=chordAt(.6+.35*disk.x,.42*disk.x+.28*disk.y);
    float night_=platter.y;
    float sun=length(disk-vec2(.17+.05*swell.y,-.23-.06*swell.x));
    vec3 card=mix(dye[0],dye[1],sat(.56-.6*disk.y));
    if(sun<.5)card=dye[2];
    for(int k=0;k<5;k++){
      float j=float(k);
      float horizon=.12+.143*j+.163*cos(3.71*disk.x+.67*j)+.091*sin(7.*disk.x-.36*j+.53*reverb.y);
      horizon+=.06*swell.x*cos(j-.5)+.04*swell.z*sin(9.*disk.x+j);
      if(disk.y>horizon)card=mix(dye[1],dye[0],j*.26);
    }
    card=mix(card,dye[0],step(1.12,radius));
    card+=dye[2]*(bell((radius-1.16)*105.)+.71*bell((radius-.226)*92.));
    // One foil lozenge catches the light as it passes the stylus.
    float mark=1.-smoothstep(.06,.085,abs(disk.x-1.04)+abs(disk.y));
    float glint=pow(max(0.,cos(platter.x-needle)),40.);
    card+=mark*vec3(1.,.78,.45)*(.76+1.45*glint);
    float spec=pow(abs(dot(normalize(vec2(-.47,.73)),normalize(at.xz-hub.xz+.001))),9.);
    vec3 c=card*(.7+.11*hash21(floor(disk*317.)))+vec3(.06)*spec;
    // The paper becomes translucent. Veins in the print become lunar seas.
    float seas=fbm(disk*1.9+salt);
    vec3 pale=mix(vec3(1.,.61,.37),vec3(.82,.78,1.),.42);
    pale*=1.32-.69*smoothstep(.35,.65,seas);
    pale*=1.-.36*smoothstep(.5,1.26,radius);
    pale+=.118*card+.09*vec3(1.,.64,.25)*bell((radius-1.24)*52.);
    c=mix(c,pale,smoothstep(.05,.78,night_));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // The light around the moon.
  sheet(
    w,
    1,
    1,
    1,
    'p=cardAt+(position.x*cardX+position.y*cardY)*7.4-normalize(cameraPosition-cardAt)*.08;',
    {
      code,
      fragmentCode: discGLSL,
      material: additive,
      order: 2,
      fragment: `
    float r=length(st-.5)*7.4/1.42;
    if(platter.y<=0.)discard;
    gl_FragColor=vec4(mix(vec3(1.,.34,.16),dye[1],.35),platter.y*(.22*exp(-1.6*max(0.,r-1.))+.06*exp(-.7*r))*smoothstep(2.6,1.6,r)*step(.99,r));`,
    },
  );
}

// The arm. Its tube is a curve with four handles, and so it can be a neck.
// How high each joint of the arm is lifted.
const raise = [0, 0.25, 1.3, 2.1];
function tonearm(w) {
  const u = w.uniforms;
  const satin = metal(0x6c7791, 0.64),
    silver = metal(0xc6cbd7, 0.79);
  const b = new Parts(w);
  b.cyl(silver, 0, 1.021, 0, 0.234, 0.34, null, 32);
  b.cyl(iron, 0, 1.205, 0, 0.162, 0.081, null, 32);
  b.cyl(satin, 0, 1.073, -0.751, 0.267, 0.541, [RIGHT], 32);
  for (let i = 0; i < 5; i++) b.cyl(iron, 0, 1.073, -0.57 - 0.092 * i, 0.272, 0.023, [RIGHT], 32);
  const body = b.bake();
  body.position.set(4.29, 0, -2.38);
  // The head shell, with a cartridge below, seen from its joint.
  b.soft(0x292d37, 0, -0.035, 0.27, 0.42, 0.2, 0.66);
  b.soft(metal(0xc6cbd7, 0.6), 0, 0.07, 0.2, 0.3, 0.03, 0.4);
  b.soft(0xed5e26, 0, -0.165, 0.36, 0.22, 0.12, 0.4);
  const stylus = [0.049, center[1] - 0.914, 0.407];
  b.rod(silver, [0, -0.214, 0.23], stylus, 0.017);
  b.rod(brass, [0.13, 0.03, 0.16], [0.42, 0.14, 0.24], 0.024);
  const head = b.bake();
  // A swan has a bill. The cartridge opens into it.
  b.lathe(
    0x9a1410,
    0,
    0,
    0,
    [
      [0.13, 0],
      [0.125, 0.16],
      [0.105, 0.36],
      [0.085, 0.47],
      [0.03, 0.54],
      [0, 0.545],
    ],
    20,
    [RIGHT],
  );
  b.ball(0x15161f, 0, 0.09, 0.06, 0.09, 0.07, 0.09);
  b.ball(0x14121c, 0, 0.07, -0.27, 0.225, 0.205, 0.35, null, 24);
  const bill = b.bake();
  const eyes = [-1, 1].map((s) => {
    b.ball(0x0c0810, 0, 0, 0, 0.09, 0.09, 0.09, null, 20);
    b.ball(lit(0xff5a1e, 1.5), 0, 0, 0.055, 0.045, 0.045, 0.045, null, 16);
    const eye = b.bake();
    eye.name = String(s);
    return eye;
  });
  const [p0, p1, p2, p3] = u.neck.value;
  batch(
    w,
    new T.PlaneGeometry(1, 1, 18, 60),
    1,
    /* glsl */ `
    float k=st.y,j=1.-k,a=tau*st.x;
    p=j*j*j*neck[0]+3.*j*j*k*neck[1]+3.*j*k*k*neck[2]+k*k*k*neck[3];
    vec3 way=normalize(3.*j*j*(neck[1]-neck[0])+6.*j*k*(neck[2]-neck[1])+3.*k*k*(neck[3]-neck[2]));
    vec3 side=normalize(neckSide-way*dot(neckSide,way)),top=cross(way,side);
    facing=cos(a)*side+sin(a)*top;
    p+=facing*(.068+girth*(.05+.12*pow(j,2.)));
    along=k;
  `,
    {
      code: `${discGLSL}uniform vec3 neck[4],neckSide;uniform float girth;varying vec3 facing;varying float along;`,
      fragmentCode: `${discGLSL}uniform float girth;varying vec3 facing;varying float along;`,
      fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    vec3 r=reflect(-v,n);
    // Polished steel, or black enamel feathers.
    vec3 steel=vec3(.5,.53,.6)*(.12+.45*sat(n.y))+studioAt(r,.05)*.85+vec3(1.,.63,.28)*lamps*.12;
    vec2 f=vec2(st.x*12.+.5*mod(floor(along*34.),2.),fract(along*34.));
    float scale=smoothstep(.62,.5,length(vec2(fract(f.x)-.5,f.y*.6)));
    vec3 black_=vec3(.055,.045,.075)*(.24+.66*sat(dot(n,normalize(vec3(-.5,.85,.42))))+.14*sat(-n.y))*(.72+.28*scale);
    black_+=mix(dye[1],dye[2],.5)*.7*pow(1.-sat(dot(n,v)),3.);
    gl_FragColor=vec4(mix(steel,black_,smoothstep(.1,.7,girth)),1.);
  `,
    },
  );
  u.neckSide = uniform(new T.Vector3(1, 0, 0));
  // Its tail: feathers that open behind the counterweight.
  batch(
    w,
    new T.PlaneGeometry(1, 1, 4, 12),
    9,
    /* glsl */ `
    float k=(id-4.)/4.,q=st.y;
    float open=smoothstep(.1,.9,platter.w);
    float wide=.23*pow(sin(pi*min(1.,q*.86+.1)),.7);
    float long_=1.5*open*(1.-.22*k*k);
    float a=k*1.05*open;
    vec3 v=vec3(position.x*2.*wide,.1+.05*cos(3.*position.x)+.55*q*q*open,-q*long_);
    v.xz=turn(a)*v.xz;
    v.y+=.02*abs(id-4.);
    v+=vec3(0.,1.07,-.9);
    float c=cos(armAngle),s=sin(armAngle);
    p=vec3(4.29+c*v.x+s*v.z,v.y,-2.38-s*v.x+c*v.z);
    if(open<=0.)p=vec3(0.,-9.,0.);
    paint=mix(vec3(.05,.04,.07),dye[1],.7*smoothstep(.6,1.,q));
  `,
    {
      code: discGLSL + 'uniform float armAngle;',
      fragment: `
    float quill=bell((st.x-.5)*22.),barb=.85+.15*sin(130.*(st.y-.5*abs(st.x-.5)));
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    if(n.y<0.)n=-n;
    gl_FragColor=vec4(paint*barb*(.2+.62*sat(dot(n,normalize(vec3(-.5,.85,.42)))))*(1.-.35*quill),1.);`,
    },
  );
  const lay = [
    new T.Vector3(0, 1.068, 0.1),
    new T.Vector3(0, 1.068, 1.7),
    new T.Vector3(0.42, 0.99, 3.4),
    new T.Vector3(-0.33, 0.914, 4.6),
  ];
  const stand = [
    new T.Vector3(0, 1.1, 0.1),
    new T.Vector3(0, 1.5, 3.1),
    new T.Vector3(0, 3.5, -0.7),
    new T.Vector3(0, 3.62, 1.75),
  ];
  const yaw = new T.Quaternion(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    away = new T.Matrix4(),
    seen = new T.Vector3(),
    from = new T.Vector3();
  const flat = new T.Quaternion(),
    tilt = new T.Quaternion(),
    side = new T.Vector3();
  const base = new T.Vector3(4.29, 0, -2.38);
  return (age, t, swan, since, eye, lift) => {
    const s = ease(clamp(swan));
    // It plays its way in, and starts over with every new picture.
    const plays = -0.535 - 0.035 * (0.5 - 0.5 * cos(age * 0.16));
    const angle = plays + s * (0.62 + 0.16 * sin(0.9 * since));
    u.armAngle.value = body.rotation.y = angle;
    yaw.setFromAxisAngle(up, angle);
    const beat = w.movement.response.punch[0];
    [p0, p1, p2, p3].forEach((p, i) => {
      p.lerpVectors(lay[i], stand[i], s);
      if (i > 1) p.y += s * (0.16 * sin(1.3 * since + i) + 0.12 * beat);
      if (i > 1) p.x += s * 0.35 * sin(0.8 * since);
      // Lifted off the groove, the head held high over it.
      p.y += lift * raise[i] * (1 - s);
      p.applyQuaternion(yaw).add(base);
    });
    u.neckSide.value.set(1, 0, 0).applyQuaternion(yaw);
    u.girth.value = smooth(0.15, 0.8, swan);
    // At work it looks down the groove. Then it looks at us.
    head.position.copy(p3);
    flat.setFromAxisAngle(up, angle - 0.34);
    flat.multiply(tilt.setFromAxisAngle(side.set(1, 0, 0), -0.38 * lift));
    seen
      .set(...eye)
      .lerp(from.set(center[0], 2, 0), 0.55 * smooth(4.2, 5, since) * (1 - smooth(6.6, 7.4, since)));
    away.lookAt(seen, p3, up);
    turn.setFromRotationMatrix(away);
    from.set(0, 0, 1);
    const nod = new T.Quaternion().setFromAxisAngle(from, 0.32 * sin(1.1 * since) * s);
    turn.multiply(nod);
    head.quaternion.slerpQuaternions(flat, turn, s);
    bill.visible = s > 0.02;
    bill.position.copy(from.set(0, -0.06, 0.5).applyQuaternion(head.quaternion)).add(p3);
    bill.quaternion.copy(head.quaternion);
    bill.scale.setScalar(Math.max(0.02, s) * 1.15);
    {
      const wink = Math.max(0.08, 1 - exp(-((((since * 0.42) % 1) - 0.5) ** 2) * 900));
      const size = smooth(0.35, 0.75, swan) * 0.7;
      eyes.forEach((e, i) => {
        e.visible = size > 0.01;
        e.position.copy(from.set((i ? 1 : -1) * 0.15, 0.13, 0.37).applyQuaternion(head.quaternion)).add(p3);
        e.quaternion.copy(head.quaternion);
        e.scale.set(size, size * wink, size);
      });
    }
    // Where the needle touches, as an angle round the spindle.
    const tip = from.set(...stylus).applyAxisAngle(up, -0.34).add(lay[3]).applyAxisAngle(up, plays).add(base);
    u.needle.value = Math.atan2(tip.z, tip.x - center[0]);
    u.opened.value.z = Math.hypot(tip.z, tip.x - center[0]);
  };
}

// Draw a dial once at print resolution. The actual needles are brass rods on
// pivots and are driven continuously by the low and high bands.
function meterFace() {
  const card = document.createElement('canvas');
  card.width = 720;
  card.height = 285;
  const c = card.getContext('2d');
  const dial = document.createElement('canvas');
  dial.width = card.width;
  dial.height = card.height;
  const labels = dial.getContext('2d', { willReadFrequently: true });
  labels.translate(360, 358);
  labels.textAlign = 'center';
  labels.font = 'bold 25px sans-serif';
  c.fillStyle = '#ffde91';
  c.fillRect(0, 0, 720, 285);
  c.save();
  c.translate(360, 358);
  for (let i = 0; i <= 40; i++) {
    const red = i >= 31,
      major = i % 5 === 0;
    c.save();
    c.rotate(-0.76 + (1.52 * i) / 40);
    c.fillStyle = red ? '#c12721' : '#211914';
    c.fillRect(-1.72, -315, 3.44, major ? 31 : 15);
    if (major) {
      labels.save();
      labels.fillStyle = c.fillStyle;
      labels.rotate(-0.76 + (1.52 * i) / 40);
      labels.fillText(['−20', '−12', '−9', '−6', '−4', '−2', '0', '+1', '+3'][i / 5], 0, -252);
      labels.restore();
    }
    c.restore();
  }
  c.restore();
  c.lineWidth = 7;
  c.strokeStyle = '#281b19';
  c.beginPath();
  c.arc(360, 358, 314, -RIGHT - 0.76, -RIGHT + 0.418);
  c.stroke();
  c.strokeStyle = '#c12721';
  c.beginPath();
  c.arc(360, 358, 314, -RIGHT + 0.418, -RIGHT + 0.77);
  c.stroke();
  labels.font = 'bold 34px serif';
  labels.fillStyle = '#201613';
  labels.fillText('VU', 0, -151);
  printInscription(labels);
  c.drawImage(dial, 0, 0);
  const tex = new T.CanvasTexture(card);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
