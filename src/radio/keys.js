import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Parts, brass, gold, iron, metal, wood } from '../craft.js';
import { clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { uniform } from '../world.js';
import { additive, backdrop, batch, linePerch, scatter, sheet, studio } from './stage.js';
import { omens } from './dream.js';
import { mirror } from './mirror.js';
import { Cocked } from './cocked.js';

// The exposed action, brass frame and double strings of a grand piano.
// Each sounding wire carries a wave through the pins into the northern lights.
// What the sea and the sky fade to where they meet.
const haze = /* glsl */ `
  vec3 haze(){return mix(vec3(.004,.004,.011)+dye[1]*.02,mix(dye[0],dye[1],.55)*.13+vec3(.004,.01,.025),frost);}
`;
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
`;

export const keys = gradual(function* (models, seed) {
  const w = studio(models, seed, 'keys', {
    sky: 0x9eadc5,
    fill: 0x29142c,
    light: 0xffd5a5,
    dir: [-0.57, 0.87, 0.49],
    fog: 0x0a0c1c,
    fade: [16, 26],
    bloom: 0.084,
  });
  w.palette(
    [0x3bcb9f, 0x4a68bb, 0xe8a35e],
    [0x57caae, 0xa43a62, 0xf0bc6e],
    [0x53c89d, 0x257ea9, 0xe09c62],
    [0x657ec0, 0x9e5c98, 0xeab477],
  );
  const u = w.uniforms;
  Object.assign(u, {
    frost: uniform(0),
    sounding: uniform(0),
    sea: uniform(water),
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
  aurora(w);
  yield;
  const floor = sea(w);
  mirror(w, [floor], water);
  const omen = omens(w, { rest: 32, first: 15, rise: 2.8, hold: 7, fall: 3.2 });
  const hammers = new Hammers(w, u);
  let age = 0, last = 0;
  w.simulations.push((dt) => {
    last = age;
    age = w.musicActivity ? age + dt * w.musicActivity : 0;
  });
  const v = w.design;
  const eye = [0.34 * v[4], 8.5 + 0.4 * v[5], 9.75 + 0.4 * v[6]];
  const aim = [0.08 * v[7], 0.65, -0.4];
  w.updates.push((_, fraction) => {
    const now = mix(last, age, fraction) % 43;
    const curtains = smooth(5, 14, now) * (1 - smooth(32, 43, now));
    u.frost.value = w.musicActivity * Math.max(0.85 * curtains, omen.value.x);
    u.sounding.value = w.musicActivity;
    hammers.step(w.foresight);
    w.view(eye, aim, 40, 1.45);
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
    this.way = this.tall = 0;
    this.note = 29.5; // where they are cocked towards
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
    const d = cue.calm * this.w.musicActivity;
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
    for (let k = 0; k < 60; k++) {
      const order = this.order(k);
      const want = amp * smooth(order, order + 0.15, front) * this.high(order) * this.tall;
      const up = (this.up[k] += (want - this.up[k]) * ease);
      const tremble = 0.018 * smooth(0.75, 0.95, p) * Math.sin(47 * f.time + k) * (up > 0.01);
      this.raised[k] = up < 0.001 ? 0 : d * Math.max(0, up + tremble);
    }
    const power = age < 4 ? Math.min(1.3, cue.power) : 0;
    this.chordHit.set(age < 4 ? age : 0, d * power, this.from);
  }
}
// Both from the middle outwards, or a run up or down; and the notes aimed at.
const ways = [0, 1, -1],
  notes = [29.5, 17, 42];

// A spectrum is not a pitch detector. Use a chromatic layout as 12
// frequency meters. The score and the impact field voice the octaves.
const action = /* glsl */ `
  uniform float raised[60],frost,sounding;
  uniform vec3 chordHit;
  const float offset[12]=float[12](0.,.5,1.,1.5,2.,3.,3.5,4.,4.5,5.,5.5,6.);
  float keyX,black,stroke,stringX,tension,reflection,hammer;
  vec3 tint;
  void note(int k){
    decode(k);
    int band=k%12;
    float stepX=offset[band];
    black=step(.125,fract(stepX));
    keyX=(float(k/12)*7.+stepX-17.)*.34;
    stringX=(float(k)-29.5)*.179;
    float impulse=smoothstep(-.32,.54,A.x+.49*D.y+.38*F.z+.29*movement.x);
    float velocity=beat(band);
    stroke=sat(impulse*(.84*velocity+.49*pluck[band]+.265*punch[band/4]));
    // Play the lever, hammer, strings and felt from the same key.
    // Start each register near the attack and stagger the three
    // entrances slightly so a full chord rolls up the keyboard.
    float bank=float(k/20);
    float rank=.61*float(k%20)/19.+.106*bank;
    float touch=partAt(bank,rank,float(band)/12.);
    stroke=mix(stroke,1.,.93*touch*touch*(.39+.61*touch));
    stroke*=.8;
    // The chord lands under the cocked hammers and runs outwards from the note.
    float late=chordHit.x-.004*abs(float(k)-chordHit.z);
    float chord=chordHit.y*smoothstep(0.,.06,late)*exp(-1.5*max(0.,late));
    stroke=sounding*sat(max(stroke,chord));
    // The felt travels up to the wire, never through it. A cocked hammer
    // waits just below contact and does not excite the string.
    hammer=max(smoothstep(.035,.32,stroke),.65*sat(raised[k]));
    reflection=stroke+.4*chord;
    tension=stroke*smoothstep(.05,.24,stroke)*(.66+.26*B.w+.17*C.z);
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
    // Both sets turn about their back rail. The short ebony keys have
    // enough clearance to bottom out above an unpressed neighbour.
    vec3 scale=mix(vec3(.329,.256,3.04),vec3(.19,.19,1.87),black);
    p*=scale;
    p.z+=scale.z*.5;
    float tilt=.047+max(stroke,.45*sat(raised[idx]))*mix(.042,.04,black);
    p.yz=turn(tilt)*p.yz;
    p+=vec3(keyX,mix(.118,.441,black),.391);
    facing=normal;
    facing.yz=turn(tilt)*facing.yz;
    ebony=black;
    paint=tint;
    alpha=reflection;
  `,
    {
      code: action + 'varying vec3 facing;varying float ebony;',
      fragmentCode: studioLight + 'uniform float frost;varying vec3 facing;varying float ebony;',
      fragment: `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    float edge=min(st.x,1.-st.x);
    // Soundboard light reflects down the keyboard after the attack.
    // Its color and position follow the longer Afterglow envelopes.
    float echo=bell(1.69*(at.z-1.36-.41*wash.w-.28*reverb.z-.26*sin(.71*at.x+swift)));
    vec3 coat=mix(dye[0],dye[2],sat(.5+.46*wash.x+.36*reverb.y));
    vec3 ivory=litMetal(vec3(.73,.624,.47),n,at,.31)*(.78+.22*smoothstep(.01,.13,edge));
    vec3 black_=litMetal(vec3(.014,.012,.017),n,at,.13);
    vec3 key=mix(ivory,black_,ebony);
    float glint=.5+.5*cos(1.8*at.x+.76*swift+1.2*n.z);
    key+=coat*(.04+.085*glint)*frost;
    key+=paint*alpha*mix(.065,.18,frost)*(.42+.7*smoothstep(1.4,3.2,at.z));
    gl_FragColor=vec4(key+echo*coat*(.026*frost+.087*alpha),1.);
  `,
    },
  );
  batch(
    w,
    new RoundedBoxGeometry(1, 1, 1, 1, 0.086),
    60,
    `
    note(idx);
    vec3 felt=mix(vec3(.18,.053,.028),vec3(.74,.55,.32),smoothstep(-.09,.02,p.y));
    p*=vec3(.155,.20,.22);
    p+=vec3(stringX*1.053,.27+.15*hammer,-.71);
    paint=litMetal(mix(felt,tint,.3*sat(reflection)),normal,p,.14)+.28*tint*reflection;
  `,
    { code: action + studioLight },
  );
  batch(
    w,
    new T.BoxGeometry(),
    60,
    `
    note(idx);
    p*=vec3(.054,.16+.15*hammer,.06);
    p+=vec3(stringX*1.053,.19+.075*hammer,-.71);
    paint=litMetal(vec3(.39,.21,.06),normal,p,.42);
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
    float wave=.8*chordHit.y*exp(-sq((a-run)*6.))*exp(-.7*chordHit.x)*sin(pi*a);
    p=vec3(stringX*(1.054-.054*a)+delta*.049+vibrate*sin(pi*a)+.023*(1.+2.5*wave)*(st.x-.5),
      .52+.61*a+.035*tension*sin(27.*swift+a*19.23+id)*sin(pi*a)+.14*wave,-.61-4.21*a);
    float sustain=bell((a-.49-.36*wash.z-.15*C.z)*4.7);
    paint=mix(vec3(.549,.317,.107),tint*1.7,sat(reflection+.093*B.x+.24*sustain*sounding));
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
    // A line of light marks the hammer that is waiting to strike.
    if(held>0.){
      p=mix(p,vec3(stringX*1.053+.06*(st.x-.5),.52+.49*st.y,-.61-3.4*st.y),held);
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
    float rise=(.62+.38*frost)*(3.45+1.05*layer);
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
    float seat=(x*.5+.5)*59.+.5;
    int lane=int(mod(floor(seat),12.));
    float wire=exp(-sq((fract(seat)-.5)*6.));
    float ray=.4+.6*noise(vec2(x*42.+.4*swift,paint.z*5.))*(.7+.6*noise(vec2(x*130.,k*1.5-.7*swift)));
    float wave=.25+.9*smoothstep(.25,.8,fbm(vec2(x*2.2-.13*swift+paint.z*4.,.09*swift+k*.4)));
    float sound_=.39+1.1*beat(lane)+.46*pluck[lane];
    // Dense at its lower edge, thin and red at the top.
    float shape=smoothstep(0.,.05,k)*exp(-2.5*k)*(1.-smoothstep(.75,1.,k))*(1.-smoothstep(.86,1.,abs(x)));
    vec3 c=mix(dye[0],dye[1],smoothstep(.08,.6,k+.2*noise(vec2(x*3.,2.))));
    c+=mix(dye[1],vec3(1.,.3,.5),.4)*.5*smoothstep(.45,1.,k);
    float light=ray*wave*(.55+.6*sound_)+1.3*wire*sound_*exp(-7.*k);
    gl_FragColor=vec4(c,alpha*shape*light*mix(.96,.64,paint.z));
  `,
      },
    );
}

// A lacquered floor, black as the piano, that turns into the sea.
function sea(w) {
  const mesh = batch(w, new T.PlaneGeometry(1, 1), 1, 'p=vec3(position.x*700.,sea,-190.-position.y*400.);', {
    code: 'uniform float sea;',
    fragmentCode:
      'uniform sampler2D mirrorImage;uniform vec2 frame;uniform float frost;' + haze,
    fragment: /* glsl */ `
    vec3 v=at-cameraPosition;
    float d=length(v);
    vec4 tide=fieldAt(neuralA,field2,8,at.xz*.12);
    vec2 g=at.xz*vec2(.5,1.1)+.4*tide.xy;
    float a=noise(g+vec2(.25,.6)*swift)-.5,b=noise(g*2.6+vec2(-.6,1.)*swift)-.5;
    vec2 slope=vec2(.5*a+.4*b,a+b)*frost*(.7+.6*mass.x);
    vec2 uv=gl_FragCoord.xy*frame;
    vec3 image=vec3(0.);
    for(int i=0;i<3;i++)image+=texture2D(mirrorImage,uv+slope*vec2(.022,.05)+vec2(0.,(float(i)-1.)*.01*frost*(.6+b))).rgb/3.;
    float glance=pow(1.-sat(-v.y/d),3.);
    vec3 c=vec3(.004,.006,.012)+image*mix(.22,mix(.5,.9,glance),max(frost,glance*.6));
    c+=mix(dye[0],vec3(.7,.9,1.),.4)*.16*smoothstep(.3,.62,a+b)*frost;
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
