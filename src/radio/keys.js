import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Parts, brass, gold, iron, metal, wood } from '../craft.js';
import { clamp, mix, random, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { uniform } from '../world.js';
import { additive, backdrop, batch, linePerch, scatter, sheet, studio } from './stage.js';
import { omens } from './dream.js';
import { mirror } from './mirror.js';
import { Flock, birds, snow } from './keys-birds.js';
import { orca } from './keys-orca.js';
import { Cocked } from './cocked.js';

// A piano that plays itself. Its black keys sit up, turn round and are
// penguins, who dance on the white keys and play them with their feet. Then
// the white keys are ice, the lacquer below is the sea, and the strings run on
// into the sky as northern lights. At a peak an orca, in the colors of the
// keyboard, leaps over it all.
// What the sea and the sky fade to where they meet.
const haze = /* glsl */ `
  vec3 haze(){return mix(vec3(.004,.004,.011)+dye[1]*.02,mix(dye[0],dye[1],.55)*.13+vec3(.004,.01,.025),frost);}
`;
const { sin } = Math;
const frozen = 18.5,
  home = 38,
  round = 46;
const water = -0.92;

// Long studio lights reflected in a curved surface. Keep grazing
// highlights narrow so the colored enamel reads in the midtones.
const studioLight = `
  vec3 litMetal(vec3 base,vec3 n,vec3 pos,float polish) {
    vec3 v=normalize(cameraPosition-pos);
    vec3 r=reflect(-v,n);
    vec3 key=normalize(vec3(-.56,.92,.39));
    vec3 fill=normalize(vec3(.81,.61,-.46));
    float lamp=bell((r.x+.58)*14.)*smoothstep(-.09,.15,r.y);
    float box=bell((r.y-.72)*13.)*smoothstep(.06,.58,r.z);
    float shine=pow(sat(dot(r,fill)),66.)+.81*box+.64*lamp;
    float fresnel=pow(1.-sat(dot(n,v)),3.);
    vec3 value=base*(.21+.81*sat(dot(n,key))+.42*sat(dot(n,fill)));
    vec3 reflection=mix(dye[0],dye[2],sat(.5+.61*r.x));
    return value+polish*(.284*fresnel*reflection+shine*mix(vec3(1.),base,.36));
  }
  // Feathers, or black lacquer: soft in the light, glossy at the rim.
  vec3 enamel(vec3 base,vec3 n,vec3 v,vec3 pos){
    vec3 key=normalize(vec3(-.45,.8,.55)),r=reflect(-v,n);
    float edge=pow(1.-sat(dot(n,v)),3.);
    vec3 c=base*(.3+.85*sat(.12+dot(n,key))+.25*sat(n.y));
    c+=vec3(1.,.9,.76)*(.5*pow(sat(dot(r,key)),40.)+.09*pow(sat(dot(r,key)),6.));
    c+=mix(dye[0],dye[1],sat(.5+.5*n.x))*edge*.5;
    return c;
  }
`;

export const keys = gradual(function* (models, seed) {
  const w = studio(models, seed, 'keys', {
    sky: 0x9eadc5,
    fill: 0x29142c,
    light: 0xffd5a5,
    dir: [-0.57, 0.87, 0.49],
    fog: 0x0a0c1c,
    fade: [16, 26],
    bloom: 0.105,
  });
  w.palette(
    [0x38f0a8, 0x5a6cff, 0xffb85e],
    [0x4be3c0, 0xe8418c, 0xffc870],
    [0x5af08a, 0x26b8e0, 0xff9a62],
    [0x7a8bff, 0xe05ad0, 0xffd07a],
  );
  const u = w.uniforms;
  const rng = random(seed ^ 0x2be5);
  Object.assign(u, {
    frost: uniform(0),
    sea: uniform(water),
    pressed: uniform(new Float32Array(60)),
    // How far each hammer is cocked, and the chord they struck: seconds since,
    // how hard, and the note it spreads from.
    raised: uniform(new Float32Array(60)),
    chordHit: uniform(new T.Vector3()),
  });
  heaven(w);
  const b = new Parts(w);
  const walnut = wood(0x632b18),
    rim = metal(0x281a23, 0.57);
  b.soft(walnut, 0, -0.61, -0.85, 13.62, 0.67, 9.14);
  b.box(0x101327, 0, -0.25, -0.79, 12.78, 0.09, 8.71);
  b.soft(rim, 0, -0.473, 3.67, 13.63, 0.58, 0.24);
  b.rod(brass, [-6.7, -0.27, 3.79], [6.7, -0.27, 3.79], 0.024);
  for (const s of [-1, 1]) {
    b.soft(walnut, 6.42 * s, 0, -0.94, 0.71, 1.16, 8.97);
    b.soft(rim, 6.45 * s, 0.59, -1.01, 0.61, 0.166, 8.82);
    b.rod(gold, [6.25 * s, 0.683, -5.2], [6.25 * s, 0.683, 3.33], 0.019);
  }
  b.soft(rim, 0, 0.42, 0.336, 12.33, 0.49, 0.31);
  b.soft(0x8a182a, 0, 0.167, 0.512, 12.27, 0.116, 0.084);
  for (const y of [0.29, 0.6]) b.rod(brass, [-6.15, y, 0.493], [6.15, y, 0.493], 0.017);
  b.soft(walnut, 0, 0.23, -5.04, 13.61, 1.44, 0.57);
  b.soft(brass, 0, 0.89, -4.81, 12.64, 0.22, 0.44);
  b.soft(iron, 0, 0.07, -0.61, 12.25, 0.2, 0.34);
  for (let j = 0; j <= 5; j++) {
    const x = (j - 2.5) * 2.398;
    b.rod(brass, [x, 0.49, -0.02], [x * 0.91, 0.79, -4.9], 0.081, 10, 1.43);
    b.cyl(gold, x * 0.91, 1.011, -4.81, 0.141, 0.079);
  }
  for (let j = 0; j < 60; j++) {
    const x = (j - 29.5) * 0.179;
    b.cyl(iron, x, 1.086, -4.81, 0.061, 0.19, null, 8);
    b.box(0xd3a466, x, 1.19, -4.81, 0.061, 0.014, 0.063);
  }
  b.bake();
  yield;
  instrument(w);
  yield* birds(w, action, studioLight);
  const whale = orca(w, water, studioLight);
  yield;
  aurora(w);
  snow(w);
  drifts(w, rng);
  const floor = sea(w);
  mirror(w, [floor], water);
  let age = 0,
    last = 0,
    rounds = 0;
  const omen = omens(w, {
    rest: 32,
    first: 15,
    rise: 0.8,
    hold: 5.4,
    fall: 1.2,
    ready: () => age > frozen + 3 && age < home - 7,
  });

  const flock = new Flock(w, rng);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // Springs that throw a bird up when its register is struck.
  const jumps = [0, 0, 0],
    before = [0, 0, 0],
    speed = [0, 0, 0],
    shown = [0, 0, 0];
  w.simulations.push((dt, air) => {
    last = age;
    age += dt * (0.94 + 0.3 * w.meter.drive);
    // From one round to the next the keyboard is only a keyboard.
    if (age > round) {
      age -= round;
      last = age;
      rounds++;
    }
    const { punch } = w.meter.response;
    for (let i = 0; i < 3; i++) {
      before[i] = jumps[i];
      if (air.justBeat && jumps[i] < 0.03) speed[i] = 2.6 + 2.4 * punch[i];
      speed[i] -= 13 * dt;
      jumps[i] = Math.max(0, jumps[i] + speed[i] * dt);
      if (!jumps[i]) speed[i] = Math.max(0, speed[i]);
    }
  });
  const hammers = new Hammers(w, u);
  let lag = 0,
    then;
  w.updates.push((_, fraction) => {
    const now = mix(last, age, fraction),
      t = w.time,
      v = w.movement.pose;
    const frost = smooth(frozen, frozen + 4, now) * (1 - smooth(home, home + 4, now));
    u.frost.value = frost;
    for (let i = 0; i < 3; i++) shown[i] = mix(before[i], jumps[i], fraction) * (still ? 0.3 : 1);
    const leap = whale(omen.value, t);
    const poise = hammers.step(w.foresight);
    // While they wait for the note, or for the sound to come back, nobody walks on.
    lag += clamp(t - (then ?? t), 0, 0.1) * clamp(Math.max(poise.wait, w.foresight.pause[1] * poise.cue.calm));
    then = t;
    flock.place({
      poise,
      age: now,
      t: t - lag,
      frost,
      jumps: shown,
      orca: leap,
      away: home,
      parade: rounds % 2 === 1,
      still,
    });

    // First the keyboard from above, then the dancers at their height.
    const low = smooth(1.2, 5.4, now) * (1 - smooth(home + 1.5, home + 6, now));
    const sway = (still ? 0.3 : 1) * 2.1 * sin(0.107 * t + 2 * v[4]);
    const back = Math.max(0.55 * frost, leap ? leap.show : 0, 0.8 * poise.wait);
    w.view(
      [
        sway + 0.9 * v[4],
        mix(6.6 + 1.1 * v[5], 3.05 + 0.5 * v[5], low) + 0.5 * back,
        mix(7.9 + 0.8 * v[6], 8.5 + 0.7 * v[6], low) + 1.7 * back,
      ],
      [0.55 * sway + 0.5 * v[7], mix(0.3, 1.35, low) + 0.55 * back, mix(0.75, 0.2, low)],
      40,
      1.45,
    );
  });
  // The title is strung over the soundboard, just behind the hammers, on the
  // stretch of wire that the camera is looking at.
  const gaze = new T.Vector3();
  w.perch = (k) => {
    w.camera.getWorldDirection(gaze);
    const over = w.camera.position.x + (gaze.x / Math.min(-0.2, gaze.z)) * (-2 - w.camera.position.z);
    const middle = clamp(0.8 * over, -1.2, 1.2);
    return linePerch([middle - 4.6, 0.75, -1.85], [middle + 4.6, 0.75, -1.85], [0, 0.24, -1.62])(k);
  };
  return w;
});

// The hammers cock one by one towards a note: from both ends to a peak over
// it, or in a run up or down the keyboard. The note belongs to the passage and
// a return cocks them higher. The largest moment takes both hands: two peaks.
class Hammers {
  constructor(w, u) {
    this.cue = new Cocked();
    this.raised = u.raised.value;
    this.chordHit = u.chordHit.value;
    this.up = new Float32Array(60);
    this.way = this.tall = this.wait = this.power = this.age = 0;
    this.note = 29.5; // where they are cocked towards
    this.look = 29.5; // the same, as the birds turn to it
    this.from = 29.5; // where the last chord fell
    this.both = false;
    this.w = w;
    this.great = new Set(); // Passages that once took both hands
  }
  // How late in the run a hammer comes, and how high it stands.
  order(k) {
    const { way, note } = this;
    if (this.both) return clamp(1 - Math.min(Math.abs(k - 13), Math.abs(k - 46)) / 17);
    if (way) return way > 0 ? k / 59 : 1 - k / 59;
    return 1 - Math.abs(k - note) / Math.max(note, 59 - note);
  }
  high(order) {
    return 0.12 + 0.88 * order ** (this.both ? 1.4 : this.way ? 1.5 : 2);
  }
  step(f) {
    const { cue } = this;
    // The chord falls where they stood, whatever is promised next.
    if (cue.step(f)) this.from = this.note;
    const d = cue.calm;
    if (cue.waits) {
      // What took both hands once takes both hands when it returns.
      if (f.epoch !== this.epoch) {
        this.epoch = f.epoch;
        this.great.clear();
      }
      if (cue.grand && f.theme) this.great.add(f.theme);
      this.both = cue.grand || this.great.has(f.theme);
      const way = this.both ? 0 : ways[f.pick('keys', 3)];
      this.way = way;
      this.note = way ? (way > 0 ? 59 : 0) : this.both ? 29.5 : notes[f.pick('keys:note', 3)];
      this.tall = Math.min(1.3, (0.62 + 0.24 * cue.force) * (1 + 0.12 * Math.min(2, cue.times)) * (cue.grand ? 1.12 : 1));
    }
    const { p, age, amp, dt } = cue;
    // The run is full a second before the note, and then they tremble.
    const front = 1.15 * smooth(0.04, 0.8, p);
    // A promise that changes its mind moves them over, they do not jump.
    const ease = -Math.expm1(-dt * 16);
    this.look += (this.note - this.look) * ease;
    for (let k = 0; k < 60; k++) {
      const order = this.order(k);
      const want = amp * smooth(order, order + 0.15, front) * this.high(order) * this.tall;
      const up = (this.up[k] += (want - this.up[k]) * ease);
      const tremble = 0.018 * smooth(0.75, 0.95, p) * Math.sin(47 * f.time + k) * (up > 0.01);
      this.raised[k] = up < 0.001 ? 0 : d * Math.max(0, up + tremble);
    }
    const power = age < 4 ? Math.min(1.3, cue.power) : 0;
    this.chordHit.set(age < 4 ? age : 0, d * power, this.from);
    this.wait = amp;
    this.power = d * power;
    this.age = age;
    return this;
  }
}
// Both from the middle outwards, or a run up or down; and the notes aimed at.
const ways = [0, 1, -1],
  notes = [29.5, 17, 42];

// A spectrum is not a pitch detector. Use a chromatic layout as 12
// frequency meters. The score and the impact field voice the octaves.
const action = /* glsl */ `
  uniform float pressed[60],raised[60],frost;
  uniform vec3 chordHit;
  const float offset[12]=float[12](0.,.5,1.,1.5,2.,3.,3.5,4.,4.5,5.,5.5,6.);
  float keyX,black,stroke,stringX,tension,reflection;
  vec3 tint;
  float swell(float x){return .085*sin(.9*x-1.7*swift)+.05*sin(1.7*x+1.1*swift);}
  void note(int k){
    decode(k);
    int band=k%12;
    float stepX=offset[band];
    black=step(.125,fract(stepX));
    keyX=(float(k/12)*7.+stepX-17.)*.34;
    stringX=(float(k)-29.5)*.179;
    float impulse=smoothstep(-.32,.54,A.x+.49*D.y+.38*F.z+.29*movement.x);
    float velocity=beat(band);
    float idle=bell(5.1*sin(swift*1.83+float(k)*.234+E.y*2.));
    stroke=sat(impulse*(.84*velocity+.49*pluck[band]+.265*punch[band/4])+.54*idle*(1.-tone.w));
    // Play the lever, hammer, strings and felt from the same key.
    // Start each register near the attack and stagger the three
    // entrances slightly so a full chord rolls up the keyboard.
    float bank=float(k/20);
    float rank=.61*float(k%20)/19.+.106*bank;
    float touch=partAt(bank,rank,float(band)/12.);
    stroke=mix(stroke,1.,.93*touch*touch*(.39+.61*touch));
    // And whoever stands on it.
    stroke=max(stroke*.8,pressed[k]);
    // The chord lands under the cocked hammers and runs outwards from the note.
    float late=chordHit.x-.004*abs(float(k)-chordHit.z);
    float chord=chordHit.y*smoothstep(0.,.06,late)*exp(-1.5*max(0.,late));
    stroke=max(stroke,max(chord,raised[k]));
    reflection=stroke+.4*chord;
    tension=stroke*(.66+.26*B.w+.17*C.z);
    tint=ramp(sat(float(band)/11.+.2*B.z+.13*movement.z+.143*wash.x));
  }
`;

function instrument(w) {
  batch(
    w,
    new RoundedBoxGeometry(1, 1, 1, 2, 0.059),
    60,
    `
    note(idx);
    vec3 scale=vec3(mix(.329,.312,frost),.256,3.04);
    grain=p*scale;
    p*=scale;
    p.z+=scale.z*.5;
    p.yz=turn(.047+stroke*.056)*p.yz;
    // Ice floes ride on the sea, each a little crooked.
    p.xy=turn(frost*.05*sin(1.3*swift+keyX*3.))*p.xy;
    // One after the other the keys go down towards the note that comes.
    p+=vec3(keyX,.118+frost*swell(keyX)-.2*sat(raised[idx]*1.6),.391+frost*.16*(hash21(vec2(id,salt))-.3));
    if(black>.5)p=vec3(0.,-9.,0.);
    facing=normal;
    paint=tint;
    alpha=reflection;
  `,
    {
      code: action + 'varying vec3 facing,grain;',
      fragmentCode: studioLight + 'uniform float frost;varying vec3 facing,grain;',
      fragment: `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    float edge=min(st.x,1.-st.x);
    // Soundboard light reflects down the keyboard after the attack.
    // Its color and position follow the longer Afterglow envelopes.
    float echo=bell(1.69*(at.z-1.36-.41*wash.w-.28*reverb.z-.26*sin(.71*at.x+swift)));
    vec3 coat=mix(dye[0],dye[2],sat(.5+.46*wash.x+.36*reverb.y));
    vec3 ivory=litMetal(vec3(.73,.624,.47),n,at,.31)*(.78+.22*smoothstep(.01,.13,edge));
    // Snow on top, blue and clear below, with cracks and light inside.
    float crack=smoothstep(.03,.0,abs(noise(at.xz*vec2(3.1,2.2)+salt)-.5));
    float drift=smoothstep(.35,.62,fbm(at.xz*vec2(1.6,.9)+3.));
    vec3 deep=mix(vec3(.04,.2,.34),vec3(.2,.55,.68),smoothstep(-.13,.13,grain.y));
    vec3 white_=vec3(.62,.74,.86)*(.3+.75*sat(dot(n,normalize(vec3(-.45,.8,.5)))));
    vec3 ice=mix(deep*(.4+.5*sat(n.z)),mix(deep*1.15+vec3(.12,.2,.24)*crack,white_,.35+.65*drift),smoothstep(.2,.8,n.y));
    ice+=mix(dye[0],dye[1],sat(.5+.12*at.x))*(.1+.12*lightLevel.y)*sat(n.y);
    ice+=vec3(.6,.85,1.)*.4*pow(1.-sat(dot(n,v)),4.);
    vec3 key=mix(ivory,ice,frost);
    key+=paint*alpha*mix(.075,.3,frost)*mix(1.,.5+.8*smoothstep(1.4,3.2,at.z),frost);
    gl_FragColor=vec4(key+echo*coat*(.056+.067*alpha)*(1.-.5*frost),1.);
  `,
    },
  );
  batch(
    w,
    new RoundedBoxGeometry(1, 1, 1, 1, 0.086),
    60,
    `
    note(idx);
    float up=raised[idx],held=sat(up*3.);
    p*=vec3(.155,.39,.34)*vec3(1.+.06*held,1.-.2*held,1.+.1*held);
    p.yz=turn(-.5*held)*p.yz;
    p+=vec3(stringX*1.046,.47+.52*stroke*(1.-held)+1.95*up,-.71);
    vec3 felt=mix(vec3(.95,.82,.62),tint,.45+.35*sat(1.-up));
    paint=litMetal(mix(mix(vec3(.14,.076,.026),tint,.12+.75*reflection),felt,held),normal,p,.52)+held*tint*.16;
  `,
    { code: action + studioLight },
  );
  sheet(
    w,
    120,
    2,
    26,
    `
    float delta=mod(id,2.)-.5;
    note(idx/2);
    float a=st.y;
    float vibrate=sin(swift*27.+a*19.23+id)*.052*tension;
    // The note travels away along the strings.
    float run=chordHit.x*1.3-.3*abs(float(idx/2)-chordHit.z)/59.;
    float wave=.8*chordHit.y*exp(-sq((a-run)*6.))*exp(-.7*chordHit.x);
    p=vec3(stringX*(1.054-.054*a)+delta*.049+vibrate*sin(pi*a)+.023*(1.+2.5*wave)*(st.x-.5),
      .52+.61*a+.21*stroke*(1.-a)+.11*tension*sin(pi*a)+.32*wave,-.61-4.21*a);
    float sustain=bell((a-.49-.36*wash.z-.15*C.z)*4.7);
    paint=mix(vec3(.549,.317,.107),tint*2.,sat(reflection+.093*B.x+.24*sustain));
    paint=mix(paint,mix(dye[0],tint,.5)*(1.+a+1.4*reflection),frost*.85);
    paint+=wave*mix(tint,vec3(1.,.9,.7),.4)*.4;
  `,
    { code: action },
  );
  sheet(
    w,
    60,
    1,
    5,
    `
    note(idx);
    float up=raised[idx],held=sat(up*8.);
    p=vec3(keyX+.116*(st.x-.5),.318+black*.24+.23*st.y+.56*stroke*st.y,.529);
    paint=tint;
    alpha=reflection*1.19*(1.-st.y);
    // Or the shank of light on which a cocked hammer stands.
    if(held>0.){
      p=mix(p,vec3(stringX*1.046+.06*(st.x-.5),.4+st.y*1.95*up,-.71),held);
      paint=mix(tint,vec3(1.,.8,.5),.4);
      alpha=mix(alpha,.16+.55*st.y*st.y,held);
    }
  `,
    { code: action, material: additive },
  );
  scatter(
    w,
    2400,
    `
    float k=fract(id*.0762+swift*.41+.119*B.y);
    vec3 force=A.xyz+.57*E.xyz;
    note(idx%60);
    p=vec3(keyX+k*.33*force.x,.47+black*.22+k*(1.16+stroke+.44*force.y),.53-k*1.21+.23*k*force.z);
    size=.04+.03*k+.018*F.x;
    paint=tint;alpha=(1.-k)*reflection*.7;shape=vec2(.58,1.56);
  `,
    { code: action },
  );
}

// The night over the piano. A line of ice bergs stands on the horizon.
function heaven(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform float frost;${haze}
    float berg(float x){
      float h=.02+.045*pow(noise(vec2(x*5.+salt,1.)),2.)+.02*abs(fract(x*7.+salt)-.5)+.012*noise(vec2(x*31.,3.));
      return h*smoothstep(.2,.7,noise(vec2(x*2.3+salt,8.)));
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 room_=vec3(.004,.004,.011)+mix(dye[1],dye[2],sat(.4+.3*xy.x))*.045*bell(1.2*xy.y-.5);
      float up=ray.y;
      vec3 night=mix(mix(dye[0],dye[1],.55)*.16+vec3(.004,.01,.025),vec3(.002,.005,.02),pow(sat(up*2.2),.6));
      vec2 s=vec2(ray.x,ray.y)/max(.2,-ray.z)*120.;
      float star=hash21(floor(s)+salt);
      vec2 off=fract(s)-.5;
      night+=vec3(.8,.9,1.)*smoothstep(.955,1.,star)*exp(-dot(off,off)*34.)*(.8+.3*sin(3.*swift+star*400.))*smoothstep(.03,.2,up);
      float x=ray.x/max(.15,-ray.z);
      float ridge=berg(x)-up;
      vec3 ice=mix(vec3(.05,.11,.19),mix(dye[0],vec3(.5,.8,.95),.5)*.3,smoothstep(.05,.0,ridge)*noise(vec2(x*23.,up*40.)));
      night=mix(night,ice,smoothstep(-.001,.001,ridge)*step(0.,up));
      night=mix(night,haze(),smoothstep(.03,0.,up));
      return mix(haze(),mix(room_,night,frost),smoothstep(0.,mix(.3,.006,frost),up));
    }`,
  );
}

// The strings go on where the frame ends: every column of the curtain is one.
function aurora(w) {
  for (let layer = 0; layer < 2; layer++)
    sheet(
      w,
      1,
      220,
      14,
      /* glsl */ `
    float x=(st.x-.5)*2.,k=st.y,layer=${layer}.;
    float rise=frost*(5.2+1.6*layer);
    float fan=5.35+(3.4+3.2*layer)*k*k+2.6*k;
    float fold=.75*sin(3.1*x+.5*swift+layer*2.)+.4*sin(7.3*x-.8*swift+layer);
    p=vec3(x*fan+.35*k*fold,1.12+k*rise,-4.82-k*(1.4+2.6*layer)+k*fold*1.5);
    alpha=frost;
    paint=vec3(x,k,layer);
  `,
      {
        code: 'uniform float frost;',
        material: additive,
        order: 3,
        fragment: /* glsl */ `
    float x=paint.x,k=paint.y;
    float seat=(x*.5+.5)*59.;
    int lane=int(mod(floor(seat),12.));
    float wire=exp(-sq((fract(seat)-.5)*6.));
    float ray=.4+.6*noise(vec2(x*42.+.4*swift,paint.z*5.))*(.7+.6*noise(vec2(x*130.,k*1.5-.7*swift)));
    float wave=.25+.9*smoothstep(.25,.8,fbm(vec2(x*2.2-.13*swift+paint.z*4.,.09*swift+k*.4)));
    float sound_=.45+1.1*beat(lane);
    // Dense at its lower edge, thin and red at the top.
    float shape=smoothstep(0.,.05,k)*exp(-2.5*k)*(1.-smoothstep(.75,1.,k))*(1.-smoothstep(.86,1.,abs(x)));
    vec3 c=mix(dye[0],dye[1],smoothstep(.08,.6,k+.2*noise(vec2(x*3.,2.))));
    c+=mix(dye[1],vec3(1.,.3,.5),.4)*.5*smoothstep(.45,1.,k);
    float light=ray*wave*(.55+.6*sound_)+1.3*wire*sound_*exp(-7.*k);
    gl_FragColor=vec4(c,alpha*shape*light*mix(.82,.5,paint.z));
  `,
      },
    );
}

// Snow lies on the case and on the frame.
function drifts(w, rng) {
  const v = w.sample(1, 0.2);
  const heaps = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++)
      heaps.push([6.45 * s, 0.68, 3.1 - i * 0.98, 0.3, 0.13 + 0.06 * v[i % 8], 0.66]);
  for (let i = 0; i < 14; i++) heaps.push([-6 + i * 0.92, 0.95, -5.06, 0.62, 0.16 + 0.08 * rng(), 0.34]);
  for (let i = 0; i < 15; i++) heaps.push([-6.1 + i * 0.87, -0.2, 3.72, 0.55, 0.07 + 0.05 * rng(), 0.13]);
  const mesh = batch(
    w,
    new T.SphereGeometry(1, 16, 9),
    heaps.length,
    `
    p=p*size_*vec3(1.,frost,1.);
    p.y+=.03*sin(p.x*9.+id)*frost;
    p+=at_-vec3(0.,.12*(1.-frost),0.);
    facing=normalize(normal/size_);
  `,
    {
      code: 'uniform float frost;attribute vec3 at_,size_;varying vec3 facing;',
      fragmentCode: 'varying vec3 facing;',
      fragment: `
    vec3 n=normalize(facing);
    vec3 c=vec3(.6,.72,.86)*(.16+.7*sat(dot(n,normalize(vec3(-.45,.8,.5)))));
    c+=mix(dye[0],dye[1],.4)*.12*sat(.3-n.z);
    c+=vec3(1.)*step(.985,hash21(floor(at.xz*70.)))*.25;
    gl_FragColor=vec4(c,1.);`,
    },
  );
  mesh.geometry.setAttribute(
    'at_',
    new T.InstancedBufferAttribute(new Float32Array(heaps.flatMap((h) => h.slice(0, 3))), 3),
  );
  mesh.geometry.setAttribute(
    'size_',
    new T.InstancedBufferAttribute(new Float32Array(heaps.flatMap((h) => h.slice(3))), 3),
  );
  w.updates.push(() => (mesh.visible = w.uniforms.frost.value > 0.01));
}

// A lacquered floor, black as the piano, that turns into the sea.
function sea(w) {
  const mesh = batch(w, new T.PlaneGeometry(1, 1), 1, 'p=vec3(position.x*700.,sea,-190.-position.y*400.);', {
    code: 'uniform float sea;',
    fragmentCode:
      'uniform sampler2D mirrorImage;uniform vec2 frame;uniform float frost;uniform vec4 leap,entry;' + haze,
    fragment: /* glsl */ `
    vec3 v=at-cameraPosition;
    float d=length(v);
    vec4 tide=fieldAt(neuralA,field2,8,at.xz*.12);
    vec2 g=at.xz*vec2(.5,1.1)+.4*tide.xy;
    float a=noise(g+vec2(.25,.6)*swift)-.5,b=noise(g*2.6+vec2(-.6,1.)*swift)-.5;
    vec2 slope=vec2(.5*a+.4*b,a+b)*frost*(.7+.6*mass.x);
    // Rings where the whale went in and came out.
    for(int i=0;i<2;i++){
      vec3 ring=i==0?vec3(leap.xy,leap.z):vec3(entry.xy,entry.z);
      if(ring.z>0.){
        vec2 way=at.xz-ring.xy;
        float r=length(way);
        slope+=way/max(.1,r)*sin(5.*(r-2.4*ring.z))*exp(-1.1*abs(r-2.4*ring.z))*exp(-.6*ring.z)*1.3;
      }
    }
    vec2 uv=gl_FragCoord.xy*frame;
    vec3 image=vec3(0.);
    for(int i=0;i<3;i++)image+=texture2D(mirrorImage,uv+slope*vec2(.022,.05)+vec2(0.,(float(i)-1.)*.01*frost*(.6+b))).rgb/3.;
    float glance=pow(1.-sat(-v.y/d),3.);
    vec3 c=vec3(.004,.006,.012)+image*mix(.22,mix(.5,.9,glance),max(frost,glance*.6));
    c+=mix(dye[0],vec3(.7,.9,1.),.4)*.16*smoothstep(.3,.62,a+b)*frost;
    // Slush between the floes.
    float slush=smoothstep(.62,.7,noise(at.xz*1.7+tide.zw*.3+.05*swift))*smoothstep(11.,5.,length(at.xz-vec2(0.,.5)));
    c=mix(c,vec3(.3,.42,.52),slush*frost*.75);
    // Gone before the far plane cuts it off.
    float far=smoothstep(12.,50.,d);
    c=mix(c,haze(),far);
    gl_FragColor=vec4(c,1.);
  `,
  });
  // The contact shading of the film stops at a certain depth and would draw a
  // line across open water, so the sea lies in the background with the sky.
  mesh.material.depthWrite = false;
  mesh.renderOrder = -50;
  return mesh;
}
