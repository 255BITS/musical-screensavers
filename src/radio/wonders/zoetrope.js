import * as T from 'three';
import { studio, backdrop, scatter, stageGLSL, additive } from '../stage.js';
import { omens } from '../dream.js';
import { shader, noCull, uniform } from '../../world.js';
import { TAU, clamp, mix, smooth } from '../../random.js';
import { Block, bloom, flowers, horses, birds, menagerie, pegasus, rotor, smear, stuff } from './carving.js';
import { Drive, places } from './drive.js';
import { workshopGLSL } from './workshop.js';
import { gradual } from '../../gradual.js';

// A zoetrope of three tiers, a column of liquid and a Fibonacci bloom. Every
// figure on it is still. The drum turns; a strobe lights it once for each
// place it has turned; and the eye joins the pictures into a gallop. The rows
// hold 24, 26 and 22 figures, so while one row runs on the spot the others
// creep forward or back, as they must. One figure in each row is gilt: it goes
// round with the drum and gives the trick away.
const turned = /* glsl */ `
  uniform float mirror;
  vec2 about(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
`;
const lathed = /* glsl */ `
  // Inlay, engraving and wear at an angle that rides on the drum.
  // x = gilding, y = wood or relief, z = shadow of the figures.
  vec3 marking(float a,vec3 at,float r,float side){
    float w=fwidth(at.y)+fwidth(r)+.002;
    vec3 m=vec3(0.,.5,0.);
    float slot=a/slotAngle;
    if(side<.5){
      vec4 grain=fieldAt(neuralA,field1,16,vec2(a*6.,r*5.)+salt);
      float ring=noise(vec2(a*r*7.+grain.x,r*64.+5.*grain.y));
      m.y=.38+.5*ring+.16*grain.z;
      if(at.y<.8){
        float c=abs(fract(slot)-.5);
        float ray=c*slotAngle*r;
        m.x=smoothstep(w*1.5+.007,.006,ray)*smoothstep(2.03,2.06,r)*smoothstep(2.6,2.57,r);
        float diamond=abs(fract(slot+.5)-.5)*slotAngle*r+abs(r-2.55)*.8;
        m.x=max(m.x,smoothstep(.03+w,.03,diamond));
        float h=abs(fract(a*${horses.count}./tau+.5)-.5)*tau/${horses.count}.*r;
        m.z=exp(-sq(h/.19)-sq((r-${horses.radius})/.1));
      }else{
        float h=abs(fract(slot+.5)-.5)*slotAngle*r;
        m.z=exp(-(sq(h)+sq(r-${flowers.radius}))/.016);
        m.x=smoothstep(w+.008,.006,abs(length(vec2(h,r-${flowers.radius}))-.15));
      }
    }else if(at.y<.42){
      // Gear teeth, six to a place.
      m.y=.5+.5*sin(slot*6.*tau);
    }else if(at.y<1.09){
      // An arcade of 24 gilded arches.
      vec2 q=vec2((fract(slot)-.5)*slotAngle*r,at.y-.76);
      float arch=max(abs(q.x)-.2,-q.y-.3);
      arch=q.y>0.?length(vec2(abs(q.x)+.11,q.y))-.31:arch;
      m.x=smoothstep(.008+w,.004,abs(arch))+.7*smoothstep(.005+w,.002,abs(arch+.035));
      m.y=arch<0.?.25:.6;
    }else{
      m.y=.5+.5*cos(slot*tau*2.);
    }
    return m;
  }
  vec3 wood(vec3 at,vec3 n,vec3 v,float kind,float rotorOf){
    float a=atan(at.z,at.x),r=length(at.xz);
    float side=1.-step(.7,n.y);
    vec3 m;
    vec3 mean=vec3(side>.5?.1:.05,.5,.35*bell((r-${horses.radius})*7.)*step(at.y,.8));
    if(rotorOf<.5){
      vec4 grain=fieldAt(neuralA,field1,16,vec2(a*5.,at.y*7.+r*3.)+salt);
      m=vec3(0.,.35+.4*noise(vec2(a*21.+grain.x,at.y*90.+r*50.+4.*grain.y))+.2*grain.z,0.);
    }else{
      float crisp=1.-smoothstep(.1,.7,drum.w/slotAngle);
      vec3 now=mix(mean,marking(a-drum.y,at,r,side),crisp);
      m=mix(now,mix(mean,marking(a-drum.x,at,r,side),.86),drum.z);
    }
    float gain=1.;
    if(kind>.5&&kind<1.5){
      // Turned brass: the tool left fine rings and the teeth bend them.
      float relief=(m.y-.5)*side*(at.y<.5?.55:.2);
      vec3 t=vec3(-n.z,0.,n.x);
      float lines=(noise(vec2(at.y*310.+r*240.,1.3))-.5)*sat(1.4-300.*fwidth(at.y+r));
      n=normalize(n+t*relief+vec3(0.,.1*lines*side,0.));
      return shade(at,n,v,vec4(1.,.55+.45*m.y,0.,0.),gain);
    }
    vec3 base=kind<2.5?mix(vec3(.045,.013,.005),vec3(.25,.085,.026),m.y):vec3(.013,.011,.014)*(.5+m.y);
    vec3 toKey=normalize(vec3(3.6,6.2,4.2)-at);
    float nv=sat(dot(n,v)),coat=.045+.62*pow(1.-nv,4.);
    vec3 light=lampColor*spot(at)*sat(dot(n,toKey))+vec3(.2,.34,.62)*.42*sat(dot(n,northLight)*.7+.3)+vec3(.045,.04,.05);
    if(spirit.w>0.){
      vec3 d=spirit.xyz-at;
      light+=mix(vec3(1.,.66,.28),dye[1],.35)*spirit.w*2.6*sat(.3+.7*dot(n,normalize(d)))/(.6+dot(d,d));
    }
    // The next tier up shades the inner part of each floor.
    float shelter=side>.5?.75:at.y<.8?smoothstep(1.9,2.25,r):at.y<1.3?smoothstep(1.08,1.45,r):smoothstep(.4,.8,r);
    light*=mix(.3,1.,shelter)*(1.-.72*m.z);
    vec3 c=base*light;
    c=mix(c,vec3(1.,.66,.24)*(light*.5+room(reflect(-v,n),.12)*.6),sat(m.x)*.9);
    c+=room(reflect(-v,n),.05)*coat*mix(.35,1.,shelter)+.5*lampColor*gloss(n,v,toKey,180.);
    return c;
  }
`;

export const zoetrope = gradual(function* (models, seed) {
  const w = studio(models, seed, 'zoetrope', { bloom: 0.105, exposure: 0.98 });
  const u = w.uniforms;
  w.palette(
    [0x0c5f8f, 0x27c4b4, 0xf2603c],
    [0x5a2b8c, 0xf0587c, 0xffb13d],
    [0x0d6b58, 0xa9d14c, 0xe8447a],
    [0x1f3f9c, 0x4fb4f0, 0xf08a34],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const v = w.design;
  const hand = v[8] + 0.4 * v[6] < 0 ? -1 : 1;
  omens(w, { rest: 38, first: 16, rise: 1.4, hold: 11.5, fall: 2.6 });
  Object.assign(u, {
    drum: uniform(new T.Vector4()),
    spindle: uniform(new T.Vector4()),
    spirit: uniform(new T.Vector4()),
    beatOf: uniform(new T.Vector4()),
    hand: uniform(hand),
  });

  const trait = w.sample(1),
    figure = w.sample(2);
  const { block, marks } = yield* menagerie(hand, {
    petals: 6 + Math.round(1.5 * clamp(0.5 + 0.5 * trait[0])),
    curl: 0.35 + 0.35 * trait[1],
    spread: 0.36 + 0.06 * trait[2],
    lobes: 4,
  });
  yield* bloom(block, hand, {
    count: 190,
    radius: 0.66,
    y: 2.74,
    cup: 0.75 * figure[0] - 0.25,
    point: 0.62 + 0.24 * figure[1],
    waist: 0.12 + 0.16 * figure[2],
  });
  marks.push(block.count);
  yield;
  const shell = new Block();
  veil(shell, block, marks);
  const frame = new Block();
  cabinet(frame);
  yield;

  room(w);
  const parts = [];
  for (const made of [frame, block, shell]) {
    parts.push(made.geometry());
    yield;
  }
  for (const mirror of [-1, 1]) build(w, parts, mirror);
  bulbs(w);
  dust(w);
  yield* leap(w);

  const drive = new Drive(w.rng, v);
  const now = {};
  w.simulations.push((dt, air) => drive.step(dt, air, w.meter.response.emphasis, still));
  const first = Math.floor(3 * clamp(0.5 + 0.45 * v[7], 0, 0.99));
  w.updates.push((t, fraction) => {
    drive.read(fraction, now);
    const slot = (hand * TAU) / places;
    // What the eye keeps of a moving thing is about a fifteenth of a second.
    const trail = Math.abs(now.flow) / 15;
    u.drum.value.set(
      slot * (now.caught % places),
      slot * (now.angle % places),
      now.lock,
      (TAU / places) * trail,
    );
    u.spindle.value.set(
      hand * TAU * (now.caughtSpindle % 1),
      hand * TAU * (now.spindle % 1),
      now.lock,
      TAU * trail * 0.38,
    );
    u.beatOf.value.set(now.pulse % 1300, now.phase - now.pulse, drive.rate, 0);
    const omen = u.omen.value;
    const p = w.movement.pose;
    // Long, slow moves: the whole machine, then a visit to one of the tiers.
    const wide = omen.x;
    const round = 0.21 * t + 1.2 * v[4] - 1.2;
    const visit = still ? 0 : smooth(0.3, 0.92, Math.sin(round)) * (1 - wide);
    // Only change the goal of a visit while the whole machine is in view.
    const shot = shots[(Math.floor(round / TAU + 0.25) + first + 3) % 3];
    const sway = still ? 0 : 0.16 * Math.sin(0.11 * t + v[5]) + 0.09 * p[4];
    const far = mix(9.9 + 0.35 * p[6], shot.far, visit) + 1.6 * wide;
    const high = mix(2.75 + 0.3 * p[5], shot.high, visit) + 0.1 * wide;
    w.view(
      [far * Math.sin(sway), high, far * Math.cos(sway)],
      [0.25 * p[7] * visit, mix(1.34, shot.look, visit), 0],
      30.5,
      1.5,
    );
    w.focus -= mix(2.3, shot.front, visit);
    w.aperture = 1.5 + 1.6 * visit;
  });
  w.hero = () => ({ at: [0, 1.7, 0], radius: 2.9, turn: u.drum.value.y });
  return w;
});

// Horses at their own height, the garden and the birds, the bloom from above.
const shots = [
  { far: 6.3, high: 1.5, look: 0.88, front: 2.2 },
  { far: 6.5, high: 3.0, look: 1.95, front: 1.5 },
  { far: 4.7, high: 5.3, look: 2.3, front: 0.4 },
];

// The stand, the drum and its floors, all turned on a lathe.
function cabinet(frame) {
  const { walnut, brass, ebony } = stuff;
  const bead = (r, y, a, n = 6) =>
    Array.from({ length: n + 1 }, (_, i) => [
      r + a * Math.sin((Math.PI * i) / n),
      y - a * Math.cos((Math.PI * i) / n),
    ]);
  frame.lathe(
    [
      {
        material: ebony,
        line: [
          [3.02, 0],
          [3.05, 0.05],
          [3.0, 0.08],
        ],
      },
      { material: walnut, line: [[3.0, 0.08], ...bead(2.96, 0.13, 0.05), [2.94, 0.2], [2.88, 0.225]] },
      { material: brass, line: [[2.92, 0.215], ...bead(2.88, 0.24, 0.024), [2.7, 0.265]] },
    ],
    160,
    rotor.still,
  );
  frame.lathe(
    [
      {
        material: brass,
        line: [[2.62, 0.25], [2.66, 0.27], [2.66, 0.375], ...bead(2.655, 0.392, 0.017), [2.63, 0.42]],
      },
      {
        material: walnut,
        line: [
          [2.63, 0.42],
          [1.95, 0.42],
        ],
      },
      {
        material: ebony,
        line: [
          [1.95, 0.42],
          [1.95, 1.05],
        ],
      },
      { material: brass, line: [[1.97, 1.045], ...bead(1.98, 1.072, 0.026), [1.95, 1.1]] },
      {
        material: walnut,
        line: [
          [1.95, 1.1],
          [1.16, 1.1],
        ],
      },
      {
        material: brass,
        line: [[1.16, 1.1], [1.12, 1.14], [1.12, 1.44], ...bead(1.17, 1.475, 0.032), [1.16, 1.51]],
      },
      {
        material: walnut,
        line: [
          [1.16, 1.51],
          [0.6, 1.51],
        ],
      },
      { material: brass, line: [[0.62, 1.51], ...bead(0.6, 1.535, 0.028), [0.4, 1.56]] },
      { material: brass, line: [[0.46, 2.4], [0.53, 2.44], ...bead(0.55, 2.465, 0.02), [0.3, 2.5]] },
    ],
    160,
    rotor.drum,
  );
}

// Rings of figures seen by an eye that is too slow for them.
function veil(shell, block, marks) {
  const [a, b, c, d, e, f] = marks;
  const rings = [
    [a, b, rotor.drum, 0.42, 1.08, stuff.ivory, 0.62],
    [b, c, rotor.drum, 1.72, 2.36, stuff.petal, 0.55],
    [c, d, rotor.drum, 1.1, 1.5, stuff.petal, 0.7],
    [d, e, rotor.drum, 1.54, 2.45, stuff.liquid, 1],
    [e, f, rotor.spindle, 2.2, 3.5, stuff.scale, 1],
  ];
  for (const [from, to, carrier, low, high, material, body] of rings) {
    const line = smear(block, from, to, carrier, low, high).filter(([r]) => r > 0);
    const n = 96;
    const at = (v) => {
      const x = clamp(v) * (line.length - 1),
        i = Math.min(line.length - 2, Math.floor(x));
      return line[i].map((q, k) => mix(q, line[i + 1][k], x - i));
    };
    shell.patch(
      n,
      line.length - 1,
      (p, q) => {
        const [r, y] = at(1 - q);
        return [r * Math.cos(TAU * p), y, r * Math.sin(TAU * p)];
      },
      {
        material,
        carrier,
        tint: (p, q) => q,
        open: (p, q) => (body === 1 ? 1 : body * Math.pow(at(1 - q)[2], 0.6)),
      },
    );
  }
}

function build(w, [frame, cast, shell], mirror) {
  const u = { ...w.uniforms, mirror: uniform(mirror), live: uniform(0) };
  const order = mirror < 0 ? -60 : 0;
  const head = /* glsl */ `
    ${stageGLSL}
    ${workshopGLSL}
    ${turned}
    uniform float live,hand;
    uniform vec4 omen,beatOf;
    varying vec3 at,norm;
    varying vec4 made;
    varying float amount,carrier,leaving;
  `;
  const voices = `
    // Low notes light the horses, the voice the flowers, high notes the birds.
    float beatLight(float y){return y<1.09?punch.x:y<1.6?punch.y:punch.z;}
  `;
  const vert = (body) => /* glsl */ `
    ${head}
    attribute vec4 finish;
    attribute float rotor;
    void main(){
      vec3 p=position,n=normal;
      made=finish; carrier=rotor; amount=1.; leaving=0.;
      ${body}
      at=p; norm=n;
      gl_Position=projectionMatrix*viewMatrix*vec4(p.x,p.y*mirror,p.z,1.);
    }`;
  // Below the table everything is drawn again upside down. The lacquer
  // gives back less of what is far above it.
  const frag = (body, code) => /* glsl */ `
    ${head}
    ${code}
    ${voices}
    void main(){
      vec3 eye=vec3(cameraPosition.x,cameraPosition.y*mirror,cameraPosition.z);
      vec3 v=normalize(eye-at),n=normalize(norm);
      vec4 c=vec4(0.,0.,0.,1.);
      ${body}
      if(mirror<0.){
        float f=.16+.5*pow(1.-sat(-v.y),3.);
        c.rgb=c.rgb*f*exp(-.42*at.y)+vec3(.0035,.003,.0035);
      }
      gl_FragColor=c;
    }`;
  const add = (geometry, vertex, fragment, at, extra = {}, more = u) => {
    const mesh = noCull(
      geometry,
      shader(more, vert(vertex), frag(fragment, geometry === frame ? lathed : ''), {
        side: T.DoubleSide,
        forceSinglePass: true,
        ...extra,
      }),
      order + at,
    );
    w.scene.add(mesh);
    return mesh;
  };
  add(frame, '', 'if(dot(n,v)<0.)n=-n;c.rgb=wood(at,n,v,made.x,carrier);', 0);
  // Two exposures of the same still figures. One is the open shutter: they
  // smear along their way. The other is the drum at the last pulse, sharp.
  for (const live of [1, 0]) {
    add(
      cast,
      /* glsl */ `
      vec4 way=rotor>1.5?spindle:drum;
      float a=live>.5?way.y:way.x;
      float blur=way.w;
      if(live>.5){
        vec2 along=normalize(vec2(-p.z,p.x))*hand;
        a-=hand*min(blur,.5)*(.5-.5*dot(n.xz,along));
        // A thin rod is gone long before a horse is.
        float gone=finish.x>.5&&finish.x<1.5&&finish.w<.5?.3:1.;
        amount=(1.-way.z)*(1.-smoothstep(.35*gone,1.15*gone,blur/slotAngle));
      }else amount=way.z;
      if(omen.x>0.&&p.y<1.09&&length(p.xz)>2.04&&(finish.x<.5||(finish.w>.5&&finish.x<1.5))){
        float i=mod(floor(hand*atan(p.z,p.x)*${horses.count}./tau+.5)+${horses.count}.,13.);
        leaving=smoothstep(.15+.05*i,.9+.05*i,omen.y)*smoothstep(0.,.5,omen.x);
      }
      if(amount<.004)p=vec3(0.,0.,0.);
      p.xz=about(p.xz,a); n.xz=about(n.xz,a);
    `,
      /* glsl */ `
      if(leaving>0.&&leaving*1.1>.1+.9*noise(at.xy*70.+at.z*50.))discard;
      bool thin=made.x>2.5&&made.x<3.5||made.x>5.5;
      if(thin&&dot(n,v)<0.)n=-n;
      c=vec4(shade(at,n,v,made,1.+.35*beatLight(at.y)),amount);
      // A round body thins out to nothing at its outline.
      float nv=dot(n,v);
      if(made.x<.5)c.a*=smoothstep(-.1,1.3,nv/max(fwidth(nv),.0001));
      c.rgb+=vec3(1.,.6,.2)*leaving*1.6;
    `,
      3 - live,
      { transparent: true },
      { ...u, live: uniform(live) },
    );
  }
  add(
    shell,
    /* glsl */ `
    vec4 way=rotor>1.5?spindle:drum;
    amount=smoothstep(.3,1.1,way.w/slotAngle)*mix(1.,rotor>1.5?.02:.13,way.z);
    if(omen.x>0.&&p.y<1.09&&length(p.xz)>2.04)amount*=1.-omen.x;
    if(amount<.004)p=vec3(0.);
  `,
    /* glsl */ `
    if(dot(n.xz,at.xz)<0.)n=-n;
    if(dot(n,v)<0.){
      if(made.y>.99)discard;
      n=-n;
    }
    float streak=.72+.56*noise(vec2((at.y-.4*length(at.xz))*110.,2.));
    vec4 m=vec4(made.x,.8,made.x<.5?.12:made.x<3.5?.35:made.z,0.);
    c.rgb=shade(at,n,v,m,1.)*mix(streak,1.,made.y>.99?.75:.3);
    float thick=1.-pow(1.-min(.97,made.y),1./max(.25,dot(n,v)));
    c.a=(made.y>.99?1.:thick*streak)*amount;
  `,
    1,
    { transparent: true, depthWrite: false },
  );
}

// The workshop after dark, out of focus, and the lacquered table.
function room(w) {
  backdrop(
    w,
    /* glsl */ `
    ${workshopGLSL}
    // A light out of focus is a disc with a bright rim.
    float disc(vec2 p,float r){
      float d=length(p)/r;
      return smoothstep(1.,.86,d)*(.55+.45*smoothstep(.35,.95,d));
    }
    vec3 shop(vec3 d){
      vec2 q=vec2(atan(d.x,-d.z),d.y);
      vec4 wall=fieldAt(neuralB,field2,8,q*vec2(4.1,9.)+salt);
      vec3 c=mix(vec3(.022,.013,.011),vec3(.006,.011,.02),smoothstep(-.02,.2,q.y));
      c+=vec3(.06,.024,.009)*(.55+.45*wall.x)*bell(9.*(q.y-.02))*smoothstep(-.5,.4,q.x);
      // The tall arched window with the last of the daylight.
      vec2 k=(q-vec2(-.33,.075))/vec2(.115,.2);
      float arch=k.y>.25?length(vec2(k.x,(k.y-.25)*1.5)):abs(k.x);
      float e=smoothstep(1.,.82,arch)*smoothstep(-.55,-.43,k.y);
      vec2 grid=abs(fract(k*vec2(1.5,2.3)+vec2(.5,.2))-.5);
      float bars=smoothstep(.0,.09,grid.x)*smoothstep(.0,.1,grid.y);
      vec3 dusk=mix(vec3(.82,.36,.16),mix(vec3(.05,.17,.4),dye[0],.35),smoothstep(-.42,.2,k.y+.12*wall.y));
      c+=dusk*e*mix(.12,1.,bars)*.42;
      c+=dusk*.05*bell(.52*length(k));
      // Shelves with jars of something colored.
      for(int i=0;i<3;i++){
        float y=q.y-.012-.062*float(i);
        float x=q.x*24.+3.7*float(i),n=floor(x);
        vec4 jar=fieldAt(neuralA,field2,8,vec2(n*.71,float(i)*2.+salt));
        float tall=.026+.017*jar.x,wide=.34+.12*jar.w;
        float body=smoothstep(wide+.1,wide-.1,abs(fract(x)-.5))*smoothstep(tall+.009,tall-.006,y)*smoothstep(-.007,.006,y);
        vec3 tint=mix(vec3(.9,.42,.12),jar.y>0.?dye[1]:dye[2],.7);
        float where=smoothstep(.06,.16,q.x)*step(-.45,jar.z);
        float glint=bell(9.*(fract(x)-.32));
        c+=where*body*tint*(.045+.07*glint+.13*lightBand(int(abs(n))));
        c*=1.-.8*bell(150.*(y+.006))*smoothstep(.02,.1,q.x);
      }
      // Lamps on long cords, each with a note of its own.
      for(int i=0;i<15;i++){
        vec4 a=texelFetch(neuralA,fieldCell(field2,i*7+3),0),b=texelFetch(neuralB,fieldCell(field2,i*7+3),0);
        float f=float(i);
        vec2 at=vec2(-.62+f*.09+.03*a.x,.078+.035*a.y+.022*sin(f*2.4));
        float r=.0105+.006*a.z;
        vec3 tint=mix(vec3(1.,.5,.15),i%4==1?dye[1]:i%4==3?dye[2]:vec3(1.,.6,.24),.8);
        vec2 o=q-at;
        c+=tint*disc(o,r)*(.2+.1*b.x+.6*lightBand(i));
        c+=tint*.022*bell(length(o)*24.);
      }
      return c;
    }
    vec3 sky(vec3 ray,vec2 xy){
      if(ray.y>-.004)return shop(ray);
      vec3 at=cameraPosition-ray*cameraPosition.y/ray.y;
      float r=length(at.xz);
      vec3 mirrorRay=vec3(ray.x,-ray.y,ray.z);
      float edge=pow(1.+ray.y,3.);
      // Old lacquer over walnut, hand rubbed.
      float rub=fbm(at.xz*vec2(.8,3.)+salt);
      float grain=noise(vec2(at.x*1.6+rub*3.,at.z*23.));
      vec3 c=vec3(.021,.0085,.005)*(.4+.7*grain)*(.5+.9*rub);
      vec3 lit=vec3(1.5,1.1,.7)*exp(-sq(length(at.xz-vec2(.5,1.6))/5.2));
      c*=.25+1.7*lit;
      c+=shop(mirrorRay)*(.17+.6*edge);
      vec3 h=normalize(normalize(vec3(3.6,6.2,4.2)-at)-ray);
      c+=vec3(1.5,1.05,.66)*(.022*pow(sat(h.y),26.)+.05*pow(sat(h.y),240.))*(.8+.4*grain);
      c*=smoothstep(2.7,4.,r)*.75+.25;
      if(spirit.w>0.){
        vec3 d=spirit.xyz-at;
        c+=mix(vec3(1.,.6,.22),dye[1],.35)*spirit.w*(.045+.03*grain)/(.35+.5*dot(d.xz,d.xz));
      }
      // The far edge of the table is lost in the room.
      return mix(c,shop(ray),smoothstep(9.,13.,-at.z));
    }
  `,
  );
}

// A fairground ring of small bulbs on the stand. It does not turn: each bulb
// is a note, low ones in front.
function bulbs(w) {
  const n = 72;
  for (const mirror of [-1, 1])
    scatter(
      w,
      n,
      /* glsl */ `
      float a=tau*u;
      p=vec3(2.79*cos(a),${mirror > 0 ? '.285' : '-.285'},2.79*sin(a));
      float k=11.9*abs(1.-2.*fract(u+.25+.5));
      float note=beat(int(k));
      size=.052+.05*note;
      paint=mix(vec3(1.,.56,.19),dye[int(k)%3],.25+.3*note)*(.4+2.6*note*note);
      alpha=${mirror > 0 ? '1.' : '.3'};
    `,
      {
        points: true,
        order: mirror > 0 ? 6 : -50,
        fragment: /* glsl */ `
        float r=length(st);
        float glow=1.3*smoothstep(.34,.2,r)+.5*exp(-r*r*7.);
        gl_FragColor=vec4(paint,glow*(1.-smoothstep(.8,1.,r))*alpha);
      `,
      },
    );
}

// Motes in the lamplight. The drum carries those near it along.
function dust(w) {
  scatter(
    w,
    640,
    /* glsl */ `
    float age=fract(id*.618+.021*swift);
    float r=2.2+3.4*fract(id*.7548)+.5*A.x;
    float a=tau*fract(id*.5698)+.3*B.x+hand*(.05*swift+.5*travel/(r*r));
    p=vec3(r*cos(a),.15+4.*age+.3*C.y,r*sin(a));
    size=.009+.01*sq(.5+.5*D.x);
    float lamp=bell(.42*length(p-vec3(1.6,2.8,1.6)));
    paint=mix(vec3(1.,.72,.4),dye[1],.25+.25*E.x);
    alpha=falloff(age)*(.1+.5*lamp)*(.5+.5*sin(id+1.7*swift))*(.6+.9*glintHit.z);
  `,
    { points: true, order: 7, code: 'uniform float hand;' },
  );
}

// The horses jump down, one phase after another, and fall into step: thirteen
// carvings are one creature, and with the wings of the row above it flies
// around the room. Its earlier poses hang in the air behind it, as in a
// photograph by Marey.
const track = /* glsl */ `
  uniform float hand;
  uniform vec4 omen,beatOf;
  // Angle on the wide circle at a time of the set piece, in seconds.
  float course(float t){return hand*(1.15*(t-1.)+.35);}
  vec3 circle(float a,float r,float y){return vec3(r*cos(a),y,r*sin(a));}
  float height(float t){return .1+.55*smoothstep(2.5,6.,t)*(.6+.4*sin(.8*t));}
`;
function* leap(w) {
  const { geometry, phases } = yield* pegasus();
  const rate = phases;
  for (const mirror of [-1, 1]) {
    const vert = /* glsl */ `
      ${stageGLSL}
      ${workshopGLSL}
      ${track}
      uniform float mirror;
      attribute vec4 finish;
      varying vec3 at,norm;
      varying vec4 made;
      varying float glow;
      void main(){
        vec3 p=position,n=normal;
        at=p; norm=n; made=vec4(finish.xy,p.x,finish.w); glow=0.;
        gl_Position=vec4(0.,0.,9.,1.);
        if(omen.x>0.){
          float phase=finish.z,other=float(gl_InstanceID);
          float age=mod(beatOf.x-phase,${rate}.);
          float seat=mod(${rate}.-phase,${rate}.)+${rate}.*other;
          float t=omen.y-(age+beatOf.y)/beatOf.z;
          float go=smoothstep(.2+.05*seat,1.7+.055*seat,omen.y);
          float from=hand*seat*tau/${horses.count}.+drum.x;
          float to=course(t);
          float lap=mod(hand*(to-from),tau);
          float a=from+hand*lap*go;
          float r=mix(${horses.radius},4.05,go),scale=mix(${horses.scale},2.05,go*go);
          float y=mix(${horses.floor},height(t),go)+1.1*sin(pi*go);
          // The wings open on the way.
          float wing=finish.x*(1.-smoothstep(.5,1.,go));
          p=mix(p,vec3(p.x*.4,.62,0.),wing);
          p*=scale;
          vec3 er=vec3(cos(a),0.,sin(a)),et=vec3(-sin(a),0.,cos(a))*hand;
          at=er*(r+p.z)+et*p.x+vec3(0.,y+p.y,0.);
          norm=er*n.z+et*n.x+vec3(0.,n.y,0.);
          // The latest pose is bright. Every fourth one before it lingers.
          float together=age<.5?1.:mod(age,4.)<.5?.2*exp(-.09*age):.12*exp(-.8*age);
          together*=other<.5?1.:0.;
          glow=mix(.75,together,smoothstep(.75,1.,go))*smoothstep(.1+.05*seat,.5+.05*seat,omen.y)*omen.x;
          if(glow>.004)gl_Position=projectionMatrix*viewMatrix*vec4(at.x,at.y*mirror,at.z,1.);
        }
      }`;
    const frag = /* glsl */ `
      ${stageGLSL}
      uniform float mirror;
      varying vec3 at,norm;
      varying vec4 made;
      varying float glow;
      void main(){
        vec3 v=normalize(vec3(cameraPosition.x,cameraPosition.y*mirror,cameraPosition.z)-at);
        float face=dot(normalize(norm),v);
        if(made.x<.5&&face<0.)discard;
        face=abs(face);
        float rim=pow(1.-face,1.7);
        vec3 gold=mix(vec3(1.,.55,.14),dye[2],.2),cool=mix(dye[1],vec3(.25,.6,1.),.35);
        vec3 c;
        if(made.x>.5){
          // Quills, and brighter lines of feathers across them.
          float quill=pow(.5+.5*cos(made.z*52.),2.),row=pow(.5+.5*cos(made.y*20.),4.);
          c=mix(cool,gold,made.y)*(.1+.42*rim+.36*quill+.3*row);
        }else{
          float mane=smoothstep(.3,.9,made.w);
          float scan=.7+.3*sin(at.y*120.);
          c=mix(gold,vec3(1.,.9,.7),rim*rim)*(.05+1.5*rim)*scan+cool*(.05+.3*mane);
        }
        c*=1.+.6*punch.x;
        gl_FragColor=vec4(c*glow*(mirror>0.?1.:.28*exp(-.4*at.y)),1.);
      }`;
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const [key, value] of Object.entries(geometry.attributes)) g.setAttribute(key, value);
    g.instanceCount = 2;
    const mesh = noCull(
      g,
      shader({ ...w.uniforms, mirror: uniform(mirror) }, vert, frag, {
        ...additive,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
      mirror > 0 ? 8 : -49,
    );
    w.scene.add(mesh);
    w.updates.push(() => (mesh.visible = w.uniforms.omen.value.x > 0));
  }
  // Sparks from its hooves and wings stay where they were struck.
  scatter(
    w,
    2600,
    /* glsl */ `
    if(omen.x<=0.){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else{
      float life=.9+1.5*fract(id*.7548),age=fract(omen.y/life+id*.618)*life;
      float t=omen.y-age;
      float a=course(t)-hand*.12*fract(id*.31),wide=fract(id*.5698)*2.-1.;
      p=circle(a,4.05+1.1*wide*fract(id*.217),height(t)+.1+1.7*fract(id*.4142)*(1.-.4*abs(wide)));
      p+=vec3(.12*sin(id+2.*age),.12*age-.16*age*age,.12*cos(1.7*id+2.*age));
      float q=age/life;
      size=(.012+.02*sq(fract(id*.927)))*(1.-.6*q);
      paint=mix(vec3(1.4,.95,.45),mix(dye[1],dye[2],fract(id*.77)),q);
      alpha=step(1.9,t)*omen.x*(1.-q)*(.5+.5*sin(id+9.*clock));
    }
  `,
    { points: true, order: 9, code: track },
  );
  w.updates.push(() => {
    const { omen, spirit, hand } = w.uniforms;
    const [x, t] = omen.value;
    const a = hand.value * (1.15 * (t - 1) + 0.35);
    spirit.value.set(4.05 * Math.cos(a), 1.2, 4.05 * Math.sin(a), x * smooth(0.8, 2.6, t));
  });
}
