import { gradual } from '../gradual.js';
import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch } from './stage.js';
import { resonators } from './encounters.js';
import { omens } from './dream.js';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { horizon } from './foresight.js';
import { Cat, catGLSL, BONES } from './tesla-cat.js';
import { Wire, N } from './tesla-line.js';
import { great, brightest, glow, glowing, stroke } from './tesla-great.js';
import { workshop } from './tesla-shop.js';
import { Play, LENGTH } from './tesla-play.js';
import { writing } from './tesla-words.js';

// As a boy Tesla stroked his cat in the dark, saw its back become a sheet of
// light, and asked whether nature was a giant cat, and who strokes its back.
// Here one wire of lightning hangs between two coils. It draws, it is a
// tightrope, it is a ball of wool, and it is the only lamp in the room.
const floor = -2.9,
  back = -6.6,
  lamps = 9,
  high = 0.2;

const hall = /* glsl */ `
  uniform vec4 lamp[${lamps}];
  uniform vec3 lampColor[${lamps}];
  uniform vec4 stage_; // coil at x, breath of the giant, pull of the wire, break
  uniform vec3 dusk; // what is left when the lightning is out
  uniform vec4 bolt; // charge on the coils, the great bolt, its way, its age
  uniform vec4 mark; // grand, times performed before, where the cat is
  vec3 lit(vec3 p,vec3 n){
    vec3 c=dusk*(.7+.3*n.y);
    for(int i=0;i<${lamps};i++){
      vec3 d=lamp[i].xyz-p;
      float q=dot(d,d);
      c+=lampColor[i]*lamp[i].w*max(0.,dot(n,d)*inversesqrt(q)*.85+.15)/(1.2+q);
    }
    return c;
  }
`;

export const tesla = gradual(function* (models, seed) {
  const w = studio(models, seed, 'tesla', { bloom: 0.17, exposure: 1.0 });
  const u = w.uniforms;
  // The wire has one color and the metal it springs from another.
  const pairs = [
    [[0x5a2cff, 0x2f9dff, 0xc4f2ff], 0xff7a1c],
    [[0x7a1cff, 0xff4f9a, 0xffe6f4], 0xff9a2a],
    [[0x1c3cff, 0x9a5cff, 0xece6ff], 0xff6a4a],
    [[0x0b6cf0, 0x12e0c4, 0xe2fff0], 0xff8a2a],
  ];
  const chosen = w.palette(...pairs.map(([dyes]) => dyes));
  u.ember = uniform(new T.Color(pairs.find(([dyes]) => dyes === chosen)[1]));
  const layout = resonators(w.design);
  const span = 2.95 + 0.22 * (layout.span - 3);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const omen = omens(w, {
    rest: 40,
    first: 21,
    rise: 1.6,
    hold: 11.4,
    fall: 1.6,
    // The great cat waits while there is writing on its wall.
    ready: () => play.rest > 7 && u.wordsTake.value.z <= 0,
  });
  const wire = new Wire(span, high),
    cat = new Cat(w.gaits);
  const play = new Play({ wire, cat, omen, rng: w.rng, still, crown: high - 0.33 });

  const table = (data, width, height) => {
    const t = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    return t;
  };
  const live = table(new Float32Array(4 * N * 2), N, 2);
  yield;
  Object.assign(u, {
    wireAt: uniform(live),
    lamp: uniform(Array.from({ length: lamps }, () => new T.Vector4())),
    lampColor: uniform(Array.from({ length: lamps }, () => new T.Color())),
    stage_: uniform(new T.Vector4(span, 0, 1, 0)),
    catAt: uniform(new T.Vector4()),
    catHead: uniform(new T.Vector4()),
    catMood: uniform(new T.Vector4()),
    catEyes: uniform(new T.Vector4()),
    bone: uniform(Array.from({ length: BONES }, () => new T.Vector4())),
    girth: uniform(Array.from({ length: BONES }, () => new T.Vector4())),
    burst: uniform(new T.Vector4(9, 0, 0, 0)),
    paws: uniform(Array.from({ length: 6 }, () => new T.Vector4())),
    spot: uniform(new T.Vector4()),
    giant: uniform(new T.Vector4()),
    jaw: uniform(new T.Vector4()),
    claw: uniform(new T.Vector4()),
    dusk: uniform(new T.Color()),
    moon: uniform(new T.Vector4(0, 0, 0, 1)),
    cheer: uniform(0),
    bolt: uniform(new T.Vector4(0, 0, 0, 9)),
    mark: uniform(new T.Vector4()),
    // The great arc itself: its power, how much of it still stands out from
    // each end, and the power its embers were born with.
    snap: uniform(new T.Vector4()),
  });

  writing(w, models.nets['growth-tesla'], () => play.giant > 0.05);
  room(w);
  yield;
  yield* workshop(w, hall, lamps, w.rng);
  yield;
  coils(w);
  yield;
  bulbs(w);
  yield;
  const release = yield* great(w, span, w.rng, table);
  const { dispose } = w;
  w.dispose = () => {
    live.dispose();
    release();
    dispose?.call(w);
  };
  yield;
  lightning(w);
  yield;
  sparks(w);
  pelt(w);
  yield;

  // The play runs at the rate of the analysis. We look between two ticks.
  const flat = () => ({ wire: new Float32Array(4 * N), row: new Float32Array(8 * BONES + 48) });
  let was = flat(),
    is = flat();
  const store = () => {
    [was, is] = [is, was];
    is.wire.set(wire.data);
    const r = is.row;
    r.set(cat.bones, 0);
    r.set(cat.girth, 4 * BONES);
    r.set(
      [
        play.x,
        play.y,
        play.seen,
        play.air,
        ...cat.head,
        ...cat.mood,
        0,
        play.gaze[0],
        play.gaze[1],
        Math.cos(cat.yaw),
        cat.near,
        play.giant,
        play.close,
        play.surge * (still ? 0.35 : 1),
        wire.gap,
        wire.drawn,
        wire.ball.on,
        Math.max(0, play.shut),
        play.maw,
        play.gold,
        play.goldAge,
        ...play.claw,
        play.moon,
        play.lid,
        play.cheer,
        play.glance[0],
        play.glance[1],
        wire.swallow,
      ],
      8 * BONES,
    );
  };
  store();
  store();
  yield;
  const row = new Float32Array(8 * BONES + 48);
  // Before a big moment the lightning draws back into the coils, which charge
  // until the whole of it leaps out at once. A passage that returns throws it
  // the same way again, with more branches.
  const storm = { charge: 0, age: 9, blow: 0, struck: null };
  // When the great arc breaks, seconds after it struck, and how long it takes.
  const breaks = 1.25,
    whip = 0.8;
  function gather(dt) {
    const f = w.foresight,
      v = u.bolt.value;
    storm.struck ??= f.struck;
    storm.age += dt;
    if (f.struck !== storm.struck) {
      storm.struck = f.struck;
      storm.age = 0;
      storm.blow = Math.min(1.3, f.force) * (0.45 + 0.55 * Math.min(1, 1.6 * storm.charge)) * (1 - smooth(0, 0.3, play.giant));
      v.z = f.pick('tesla', 3);
      u.mark.value.set(+f.landedGrand, Math.min(2, f.times), play.x, play.y);
      if (storm.blow > 0.3) play.burst = { age: 0, power: 0.8, fresh: true };
    }
    const soon = f.until < horizon ? smooth(horizon, 0.6, f.until) * Math.min(1, f.force) : 0;
    const goal = (1 - smooth(0, 0.3, play.giant)) * Math.max(soon, 0.35 * Math.max(f.pause[0], f.pause[1]));
    const down = storm.age < 1 ? 0.3 + 1.9 * smooth(0, 0.4, storm.age) : 0.9;
    storm.charge += Math.max(-down * dt, Math.min(0.6 * dt, goal - storm.charge));
    play.awe = Math.max(storm.charge, storm.age < 2 ? 1 - smooth(1.2, 2, storm.age) : 0);
    v.x = storm.charge;
    v.y = storm.blow * smooth(0, 0.45, storm.age) * (1 - smooth(1.3, 2.6, storm.age));
    v.w = storm.age;
    // It does not dim where it hangs: it breaks at the top and both halves
    // whip back into the balls, faster as they go.
    const gone = clamp((storm.age - breaks) / whip);
    u.snap.value.set(
      gone < 1 ? storm.blow * smooth(0, 0.45, storm.age) : 0,
      0.52 * (1 - gone * gone) - 0.02,
      storm.blow,
      0,
    );
  }
  w.simulations.push((dt, air) => {
    gather(dt);
    play.step(dt, air, w.meter.response.punch);
    store();
    if (play.burst.fresh) {
      play.burst.fresh = false;
      live.image.data.set(was.wire, 4 * N);
    }
  });
  w.updates.push((_, f) => {
    const data = live.image.data;
    for (let i = 0; i < 4 * N; i++) data[i] = mix(was.wire[i], is.wire[i], f);
    live.needsUpdate = true;
    for (let i = 0; i < row.length; i++) row[i] = mix(was.row[i], is.row[i], f);
    for (let i = 0; i < BONES; i++) {
      u.bone.value[i].fromArray(row, 4 * i);
      u.girth.value[i].fromArray(row, 4 * (BONES + i));
      // Its fur stands on end.
      const puff = 1 + 0.28 * u.bolt.value.x * (u.catAt.value.z > 0 ? 1 : 0);
      u.girth.value[i].x *= puff;
      u.girth.value[i].y *= puff;
    }
    const at = 8 * BONES;
    u.catAt.value.fromArray(row, at);
    u.catHead.value.fromArray(row, at + 4);
    u.catMood.value.fromArray(row, at + 8);
    u.catEyes.value.fromArray(row, at + 12);
    u.catEyes.value.w = is.row[at + 15];
    const [big, close, flash, gap, drawn, wound, shut] = row.subarray(at + 16, at + 23);
    const age = play.burst.age - (1 - f) / 30;
    u.burst.value.set(age, play.burst.power, 0, 0);
    u.paws.value.forEach((p, i) => p.set(...play.paws[i], 0));
    const [maw, gold, goldAge, px, py, turned, shown, moon, lid, cheer, gx, gy, eaten] = row.subarray(
      at + 23,
      at + 36,
    );
    u.giant.value.set(smooth(0, 1, big), 1 - Math.sin(Math.PI * Math.min(1, shut / 0.42)), gx, big);
    u.jaw.value.set(maw, goldAge, gold, gy);
    u.claw.value.set(px, py, turned, shown);
    u.moon.value.set(smooth(0, 1, moon), row[at] / span, row[at + 1] - high, lid);
    u.cheer.value = cheer;
    const alive = (1 - gap) * (1 - smooth(0.55, 1, eaten));
    u.stage_.value.set(span, big, alive, flash);
    const eye = wire.eye;
    u.spot.value.set(
      eye?.[0] ?? 0,
      eye?.[1] ?? 0,
      eye ? smooth(0.7, 1, drawn) : 0,
      Math.max(smooth(0, 1, drawn), smooth(0, 1, wound)),
    );
    light(row[at], row[at + 1], row[at + 2], alive, flash, big);
    look(row[at], row[at + 1], close, big, eaten);
  });

  const warm = new T.Color(0xffa64a),
    pale = new T.Color(0x8fa8ff),
    beam = new T.Color();
  function light(x, y, seen, power, surge, big) {
    const { lamp, lampColor, dye, mass, dusk, moon, jaw, cheer, ember } = u;
    const d = live.image.data,
      charge = u.bolt.value.x,
      zap = u.bolt.value.y,
      strong = power * (0.8 + 0.3 * mass.value[0] + 1.5 * surge) * (1 - 0.3 * big) * (1 - 0.6 * charge);
    for (let i = 0; i < 5; i++) {
      const k = 4 * Math.floor(((i + 0.5) / 5) * N);
      lamp.value[i].set(d[k], d[k + 1], 0.1, 1.65 * strong);
      lampColor.value[i].copy(dye.value[1]).lerp(dye.value[2], 0.5);
    }
    lamp.value[5].set(x, y + 0.7, 0.45, seen * (1.1 + 0.35 * mass.value[1]));
    lampColor.value[5].copy(dye.value[1]).lerp(dye.value[2], 0.55);
    // Both ends of the wire burn in the color of hot metal.
    for (let i = 0; i < 2; i++) {
      lamp.value[6 + i].set((i ? 1 : -1) * span, high + 0.1, 0.55, 2.1 * strong + 1.5 * big);
      lampColor.value[6 + i].copy(ember.value).lerp(warm, 0.3 + 0.7 * big);
    }
    // The moon, or whoever looks in, or what glows in the throat.
    const eye = moon.value.x,
      fed = jaw.value.z;
    beam.copy(pale).lerp(warm, Math.max(eye, fed));
    if (zap > 0.01) beam.lerp(dye.value[2], Math.min(1, zap));
    if (fed > 0.01 || jaw.value.x > 0.01)
      lamp.value[8].set(0, -1.6, 1.4, 1.6 * Math.max(fed, jaw.value.x) * (1 - eye));
    else if (zap > 0.01) lamp.value[8].set(0, 2.1, -0.6, 0.8 + 3.2 * Math.min(1, zap));
    else lamp.value[8].set(0.3, 2.2, back + 1.8, 0.8 + 1.9 * eye);
    lampColor.value[8].copy(beam);
    dusk.value.copy(pale).multiplyScalar(0.05 * (1 - 0.4 * big) * (1 - 0.5 * charge));
    dusk.value.r += 0.85 * cheer.value;
    dusk.value.g += 0.5 * cheer.value;
    dusk.value.b += 0.22 * cheer.value;
  }
  function look(x, y, close, big, eaten) {
    const v = w.movement.pose,
      t = w.time,
      k = still ? 0.3 : 1;
    const e = smooth(0, 1, big);
    // While there is writing on the wall it neither goes close nor follows far.
    const hush = u.wordsTake.value.z;
    close *= 1 - hush;
    const shift = (1 - e) * (1 - 0.7 * hush) * (0.16 + 0.24 * close) * x;
    w.view(
      [
        shift + k * (layout.order * 0.55 * Math.sin(0.12 * t) + 0.2 * v[4]) * (1 - 0.8 * e) * (1 - 0.7 * hush),
        mix(0.95 + 0.2 * v[5] + 0.16 * Math.cos(0.21 * t), 1.5, e),
        mix(7.9 - 1.5 * close - 0.2 * v[6], 15.9 - (still ? 0 : 0.9 * eaten), e),
      ],
      [shift * 1.05, mix(0.62 + 0.1 * close * (y - high), 1.3, e), 0],
      mix(43 + 1.2 * v[6], 44, e),
      1.3,
    );
  }
  return w;
});

function room(w) {
  backdrop(
    w,
    hall +
      /* glsl */ `
    uniform vec4 moon; // how near it has come, where it looks, how far its lids are open
    float block(vec2 p,vec2 h){vec2 d=abs(p)-h;return length(max(d,0.))+min(0.,max(d.x,d.y));}
    float opening(vec2 q){
      vec2 g=vec2(abs(q.x),q.y-1.);
      float arch=g.y<1.9?g.x-2.3:length(vec2(g.x,g.y-1.9))-2.3;
      return max(arch,-1.7-g.y);
    }
    float bars(vec2 q){
      vec2 cell=abs(fract(vec2(q.x/1.15+.5,(q.y+.7)/1.15))-.5)*1.15;
      return .575-max(cell.x,cell.y);
    }
    uniform vec4 giant,wordsTake;
    // There is a full moon in the window. It is not a moon.
    vec3 visitor(vec2 q,vec3 sky,float murk){
      float e=moon.x;
      // While there is writing above it, it sinks a little to be out of the way.
      vec2 at_=mix(vec2(.85,3.35-.45*wordsTake.z),vec2(0.,2.25),e),v=q-at_;
      float big=mix(.72,1.72,e),r=length(v)/big;
      vec3 gold=mix(vec3(1.25,.8,.42),vec3(1.,.62,.13),e);
      sky+=gold*.16*exp(-1.6*max(0.,r-1.)*big)*(1.-e)*(.5+murk);
      vec3 disc=gold*(.82-.5*smoothstep(.42,.68,fbm(v*2.1+3.)))*(1.-.25*r*r);
      vec2 g=v-e*vec2(.42*moon.y,.16*moon.z-.1);
      float a=atan(g.y,g.x),l=length(g)/big;
      float ray=noise(vec2(a*21.,l*3.+.1*clock));
      vec3 iris=mix(vec3(1.,.5,.05),vec3(.55,.95,.2),smoothstep(.25,.85,l))*(.35+.8*ray*ray+.3*noise(vec2(a*47.,l*7.)));
      iris*=smoothstep(1.06,.9,l);
      iris+=vec3(.32,.13,.02)*smoothstep(.95,1.08,l);
      float slit=length(vec2(g.x*(4.6-1.6*punch.x),g.y*.95))-1.22*e;
      iris*=smoothstep(0.,.1,slit);
      iris+=vec3(1.1)*smoothstep(.2,.15,length(v-vec2(-.55,.62)));
      disc=mix(disc,iris,smoothstep(.25,.8,e));
      // Two lids of dark fur close in from above and below.
      float open=mix(1.35,1.,e)*moon.w,arc=1.-sq(v.x/2.75);
      float lid=max(v.y-1.62*open*arc-.1*v.x*e,-v.y-1.45*open*arc+.1*v.x*e);
      vec3 c=mix(sky,disc,smoothstep(1.,.985,mix(r,min(r,.9),smoothstep(.45,.75,e))));
      if(e>.02){
        float hair=noise(vec2(v.x*16.+v.y*3.*sign(v.x),v.y*3.));
        vec3 fur=mix(dye[0],dye[1],.5)*(.03+.3*hair*hair)*(.5+.5*exp(-lid*2.))+vec3(1.,.55,.15)*.5*exp(-abs(lid)*13.);
        c=mix(c,fur,smoothstep(.02,-.02,-lid)*smoothstep(.35,.85,e));
        c*=mix(1.,.45+.55*smoothstep(0.,.5,-lid),smoothstep(.35,.85,e)*step(lid,0.));
      }
      return c;
    }
    // Boards, two beams and a tall window. Nothing here has a light of its own.
    vec3 wall(vec3 ro,vec3 rd){
      float t=(${back.toFixed(1)}-ro.z)/min(rd.z,-1e-3);
      vec3 p=ro+rd*t;
      vec2 q=p.xy;
      float x=q.x*1.55,board=floor(x),f=fract(x);
      vec4 own=fieldAt(neuralB,field2,8,vec2(board*1.7+salt,3.));
      float grain=fbm(vec2(x*9.+own.x*3.,q.y*.8+board*7.3));
      float seam=smoothstep(0.,.045,f)*smoothstep(1.,.955,f);
      vec3 n=normalize(vec3(.35*(f-.5)+.12*own.y+.5*(1.-seam)*sign(f-.5),.1*(grain-.5),1.));
      vec3 wood=mix(vec3(.17,.105,.075),vec3(.36,.25,.19),grain)*(.75+.3*own.z)*mix(.12,1.,seam);
      // Posts and rails stand out from the boards.
      float post=smoothstep(.27,.25,abs(abs(q.x)-6.1)),rail=smoothstep(.2,.185,abs(q.y-5.));
      float beam=max(post,rail);
      if(beam>.01){
        float edge=post>.5?(abs(q.x)-6.1)/.26:(q.y-5.)/.19;
        n=normalize(vec3(post>.5?edge*sign(q.x)*.7:0.,post>.5?0.:edge*.7,1.));
        wood=mix(wood,vec3(.3,.2,.15)*(.6+.7*fbm(post>.5?q.yx*vec2(.7,7.):q*vec2(.7,7.))),beam);
      }
      vec3 glow=lit(p,n);
      vec3 c=wood*glow*1.5;
      // The window: night outside, a moon, and glass that gives back a little of the arc.
      float arch=opening(q);
      // The furniture keeps the light of the arc from the boards behind it.
      vec2 far=q*.94;
      float hide=min(block(far-vec2(-7.4,.4),vec2(1.95,3.4)),block(far-vec2(7.6,-1.6),vec2(2.8,.8)));
      hide=min(hide,min(length(far-vec2(7.9,1.5))-1.25,block(far-vec2(0.,-2.3),vec2(2.,.75))));
      c*=mix(.42,1.,smoothstep(-.1,.5,hide));
      if(arch<.22){
        vec3 frame=vec3(.16,.105,.075)*lit(p+vec3(0.,0.,.2),normalize(vec3(sign(q.x)*smoothstep(0.,.2,arch)*.6,.2,1.)))*3.;
        float bar=min(bars(q),abs(arch));
        vec4 cloud=fieldAt(neuralA,field1,16,vec2(q.x*.55+.05*swift+salt,q.y*.8));
        float murk=fbm(q*.42+.2*cloud.xy+vec2(.02*clock,0.));
        vec3 sky=mix(vec3(.008,.013,.045),vec3(.05,.075,.17),murk*(.7+.3*cloud.z))+dye[0]*.018*murk;
        vec2 s=floor(q*17.);
        sky+=vec3(.5,.6,.8)*step(.988,hash21(s))*bell(9.*length(fract(q*17.)-.5))*smoothstep(.55,.3,murk);
        sky=visitor(q,sky,murk);
        float pane=hash21(floor(vec2(q.x/1.15+.5,(q.y+.7)/1.15)));
        sky+=lampColor[0]*(.02+.05*pane)*stage_.z*exp(-1.4*abs(q.y-.4-.6*pane));
        c=mix(c,arch<0.?mix(frame,sky,smoothstep(.035,.055,bar)):frame,smoothstep(.22,.2,arch));
      }
      return c*(1.-.45*smoothstep(8.,13.,abs(q.x)));
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 ro=cameraPosition;
      float down=(${floor.toFixed(1)}-ro.y)/min(ray.y,-1e-4);
      float far=(${back.toFixed(1)}-ro.z)/min(ray.z,-1e-3);
      if(ray.y>-1e-3||down>far)return wall(ro,ray);
      vec3 p=ro+ray*down;
      // Old boards, waxed for a hundred years.
      float x=p.x*1.25+40.,board=floor(x),f=fract(x);
      vec4 own=fieldAt(neuralB,field2,8,vec2(board*2.3,salt));
      float grain=fbm(vec2(x*8.,p.z*.6+board*5.1));
      float seam=smoothstep(0.,.03,f)*smoothstep(1.,.97,f);
      vec3 n=normalize(vec3(.05*(grain-.5)+.03*own.x,1.,.04*(grain-.5)));
      vec3 wood=mix(vec3(.11,.066,.045),vec3(.26,.17,.115),grain)*(.8+.25*own.w)*mix(.15,1.,seam);
      vec3 c=wood*lit(p,n)*1.2;
      // The window lies on the floor in moonlight.
      float run=p.z-(${back.toFixed(1)});
      vec2 q=vec2(p.x+.16*run,p.y+.62*run);
      float pane=smoothstep(.12,-.12,opening(q))*smoothstep(.0,.16,bars(q));
      c+=wood*mix(vec3(.5,.62,1.2),vec3(1.5,.8,.2)*moon.w,moon.x)*pane*.85*(1.-.75*giant.x);
      vec3 r=reflect(ray,n);
      float fresnel=.04+.6*pow(1.-sat(-ray.y),4.);
      c+=wall(vec3(p.x,p.y+.01,p.z),r)*fresnel*.8*seam;
      for(int i=0;i<${lamps};i++){
        // A lamp over a waxed floor is a long streak towards us.
        vec3 l=lamp[i].xyz-p;float q=dot(l,l);l*=inversesqrt(q);
        float side=l.x*r.z-l.z*r.x,rise=l.y-r.y;
        c+=lampColor[i]*lamp[i].w*(.5*exp(-300.*side*side-3.*rise*rise)+.5*exp(-30.*side*side-5.*rise*rise))*fresnel*1.3*seam/(1.+.15*q);
      }
      float foot=min(length((p.xz-vec2(stage_.x,0.))),length((p.xz+vec2(stage_.x,0.))));
      return c*(1.-.8*smoothstep(1.5,.9,foot));
    }
  `,
  );
}

// Everything on a coil is turned on a lathe: [part, points of the outline].
// 0 oak, 1 thick copper, 2 the fine winding, 3 polished metal, 4 porcelain.
function lathe() {
  const ring = (x, y, r, n = 26) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
  const parts = [
    [
      0,
      [
        [1.04, 0],
        [1.06, 0.03],
        [1.06, 0.15],
        [1.0, 0.2],
        [0.9, 0.21],
        [0.9, 0.25],
        [0.87, 0.31],
        [0.78, 0.33],
        [0.3, 0.33],
      ],
    ],
    ...[0, 1, 2, 3, 4, 5].map((i) => [1, ring(0.8 - 0.035 * i, 0.46 + 0.125 * i, 0.05, 14)]),
    [
      4,
      [
        [0.5, 0.33],
        [0.52, 0.4],
        [0.46, 0.44],
        [0.44, 0.5],
      ],
    ],
    [
      2,
      [
        [0.41, 0.5],
        [0.41, 2.32],
      ],
    ],
    [
      4,
      [
        [0.41, 2.32],
        [0.47, 2.35],
        [0.47, 2.41],
        [0.36, 2.44],
        [0.3, 2.5],
        [0.3, 2.62],
      ],
    ],
    [3, ring(0.42, 2.77, 0.2, 40)],
    [
      3,
      [
        [0.42, 2.96],
        [0.2, 2.95],
        [0.06, 2.93],
        [0.045, 2.98],
        [0.04, 3.02],
      ],
    ],
    [
      3,
      Array.from({ length: 17 }, (_, i) => [
        0.1 * Math.sin((Math.PI * i) / 16) + 1e-4,
        3.1 - 0.1 * Math.cos((Math.PI * i) / 16),
      ]),
    ],
  ];
  const position = [],
    normal = [],
    uv = [],
    index = [],
    round = 72;
  for (const [part, line] of parts) {
    const from = position.length / 3;
    line.forEach(([r, y], j) => {
      const a = line[Math.max(0, j - 1)],
        b = line[Math.min(line.length - 1, j + 1)];
      let nx = b[1] - a[1],
        ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      for (let i = 0; i <= round; i++) {
        const q = (i / round) * Math.PI * 2;
        position.push(r * Math.cos(q), y, r * Math.sin(q));
        normal.push(nx * Math.cos(q), ny, nx * Math.sin(q));
        uv.push(i / round, part);
        if (i === round || j === line.length - 1) continue;
        const k = from + j * (round + 1) + i;
        index.push(k, k + round + 1, k + 1, k + round + 1, k + round + 2, k + 1);
      }
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function coils(w) {
  batch(
    w,
    lathe(),
    2,
    /* glsl */ `
    float side=float(idx)*2.-1.;
    p=position+vec3(side*stage_.x,${floor.toFixed(1)},0.);
    facing=normal;
    st=vec2(uv.x,uv.y);
  `,
    {
      code: hall + 'varying vec3 facing;',
      fragmentCode: hall + 'uniform vec3 ember;uniform vec4 giant;varying vec3 facing;',
      fragment: /* glsl */ `
    int part=int(st.y+.5);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    float y=at.y-(${floor.toFixed(1)});
    vec3 base=vec3(.3,.16,.09)*(.5+.8*fbm(vec2(st.x*9.,y*24.)));
    float shine=30.,metal=.25,fine=0.;
    if(part==1){base=vec3(.95,.42,.19);shine=70.;metal=1.;}
    if(part==2){
      // Copper wire, turn upon turn. Far away the grooves melt together.
      float turns=y*58.-st.x;
      float seen=1.-smoothstep(.25,.9,fwidth(y*58.));
      fine=cos(tau*turns);
      n=normalize(n+vec3(0.,.75*sin(tau*turns)*seen,0.));
      base=vec3(.8,.3,.13)*(1.-.45*seen*sat(-fine))*(.85+.2*noise(vec2(floor(turns)*3.1,st.x*30.)));
      shine=46.;metal=.9;
    }
    if(part==3){base=vec3(.86,.82,.8);shine=190.;metal=1.;}
    if(part==4){base=vec3(.72,.68,.62);shine=90.;metal=.12;}
    vec3 c=base*lit(at,n)*(1.-.6*metal);
    vec3 r=reflect(-v,n);
    for(int i=0;i<${lamps};i++){
      vec3 l=lamp[i].xyz-at;float q=dot(l,l);l*=inversesqrt(q);
      float hit=sat(dot(l,r));
      vec3 tone=lampColor[i]*mix(vec3(1.),base,metal);
      c+=tone*lamp[i].w*(1.6*pow(hit,shine)+.5*metal*pow(hit,5.))/(.55+.5*q);
    }
    // The dark room in polished metal, and the window as a cold line.
    c+=base*metal*(vec3(.012,.012,.02)+dye[0]*.05*smoothstep(-.2,.8,r.y));
    c+=dye[1]*.05*pow(1.-sat(dot(n,v)),3.);
    // Charge climbs the winding on every bass note.
    if(part==2)c+=mix(dye[1],ember,.8)*(.5+.5*fine)*(.55*beat(at.x<0.?0:1)*bell(5.*(y-.5-1.9*fract(.42*swift+.5*st.x)))+.03)*stage_.z;
    c*=mix(.35,1.,smoothstep(0.,.5,y))*(1.-.8*giant.x*smoothstep(2.75,2.5,y));
    if(bolt.x>0.){
      // The charge climbs the winding, ring on ring, up to the polished ball.
      float level=.45+2.75*smoothstep(0.,.92,bolt.x);
      float under_=smoothstep(.06,-.06,y-level);
      float ring=.5+.5*sin(y*30.-9.*swift);
      vec3 glow_=mix(dye[1],dye[2],.3+.4*ring);
      if(part==2)c+=glow_*under_*(.12+.45*ring*ring)*(.4+.6*bolt.x)+dye[2]*1.4*bell((y-level)*12.);
      if(part>=3)c+=mix(dye[1],dye[2],.5)*under_*sq(bolt.x)*.3;
    }
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}

// Bulbs without a plug. Tesla lit them across a room; here each one answers its
// own note, as long as there is lightning to feed it.
function bulbs(w) {
  sheet(
    w,
    12,
    1,
    1,
    /* glsl */ `
    float k=float(idx);
    float side=mod(k,2.)*2.-1.,n=floor(k*.5);
    vec3 at_=vec3(side*(1.15+n*1.02+.3*A.x),3.05+.75*B.y-.22*n,-2.2-1.5*fract(k*.618)-.4*n);
    // Those that hang before the writing are hauled up out of its way.
    at_.y+=(3.4+.5*n)*step(0.,side)*smoothstep(0.,.45,wordsTake.x)*(1.-smoothstep(.55,1.,wordsTake.y))*wordsTake.z;
    float sway=.05*sin(.8*clock+k)+.05*punch.x*sin(2.*k);
    float s=.34;
    // One quad holds the cord as well.
    p=at_+vec3(position.x*s*2.+sway*(1.-uv.y),0.,0.);
    p.y+=mix(-s,6.,uv.y);
    st=vec2(position.x*2.,mix(-1.,6./s,uv.y));
    alpha=(.03+1.15*sq(beat(idx)))*stage_.z*(1.-.9*bolt.x)+1.5*cheer+1.3*min(1.,bolt.y);
    paint=at_;
  `,
    {
      code: hall + 'uniform float cheer;uniform vec4 wordsTake;',
      fragmentCode: hall,
      order: 1,
      material: {
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
      fragment: /* glsl */ `
    vec2 q=st;
    float glass=length(q)-.62;
    float neck=max(abs(q.x)-mix(.24,.42,sat((.75-q.y)*2.5)),abs(q.y-.6)-.2);
    glass=min(glass,neck);
    float cap=max(abs(q.x)-.2,abs(q.y-.98)-.2);
    float cord=max(abs(q.x)-.028,1.1-q.y);
    vec3 warm=mix(vec3(1.,.5,.14),dye[2],.12);
    vec3 c=vec3(0.);float a=0.;
    vec3 near=lit(paint,vec3(0.,-.5,.86));
    if(glass<.02){
      float rim=smoothstep(-.16,0.,glass);
      c+=near*(.12+.9*rim*rim)+near*2.4*bell(9.*length(q-vec2(-.24,.2)));
      float z=abs(q.y-.12-.1*cos(q.x*23.))+.4*smoothstep(.2,.24,abs(q.x));
      c+=warm*alpha*(3.2*bell(26.*z)+.6*bell(3.2*length(q-vec2(0.,.1))));
      c+=vec3(.5,.3,.2)*.12*bell(40.*(abs(q.x)-.13+.1*q.y))*step(.1,q.y);
      a=.12+.2*rim;
      float s=smoothstep(.02,-.01,glass);c*=s;a*=s;
    }
    float m=smoothstep(.02,0.,cap);
    c=mix(c,vec3(.7,.5,.25)*near*(.4+.6*sq(sat(1.-abs(q.x+.06)*7.)))*(.7+.3*sin(q.y*60.)),m);a=max(a,m);
    m=smoothstep(.012,0.,cord);
    c=mix(c,vec3(.3,.2,.14)*(near+.05),m);a=max(a,m*.9);
    c+=warm*alpha*.16*exp(-3.1*length(q))*smoothstep(1.,.7,abs(q.x))*smoothstep(-1.,-.7,q.y);
    gl_FragColor=vec4(c,a);
  `,
    },
  );
}

function lightning(w) {
  const parts = N - 1;
  const stray = parts >> 1,
    forks = 14,
    links = 9,
    leaps = 10;
  // Slivers of the great arc that drop as it breaks.
  const embers = 46,
    last = parts + 3 * stray + (forks + leaps) * links;
  sheet(
    w,
    last + embers,
    1,
    1,
    /* glsl */ `
    bool one=idx<${parts};
    // The wire sinks to a hum while the coils charge.
    float hum=1.-.82*bolt.x-.45*min(1.,bolt.y);
    vec3 a,b;float wide=.3,power;
    core_=.017;warm_=0.;
    if(idx>=${last}){
      float id=float(idx-${last}),t=hash21(vec2(id,13.));
      float from=bolt.z<1.5?min(t,1.-t):.5*t;
      // It lets go as the broken end passes where it sits.
      float age=bolt.w-1.25-.8*sqrt(max(0.,1.-(from+.02)/.52));
      float h=hash21(vec2(id,3.)),g=hash21(vec2(9.,id)),life=.35+.75*g*g;
      power=0.;a=vec3(0.,0.,99.);b=a;
      float thin=1.;
      if(age>0.&&age<life){
        vec3 root=trunkBase(t);
        vec2 v=vec2((h-.5)*3.+(t<.5?.5:-.5),-.4+2.6*g*hash21(vec2(id,7.)));
        // A streak along the way it flies, long when fast, thin toward the tail.
        float was=max(0.,age-.05-.07*hash21(vec2(id,17.)));
        a=root+vec3(v*age-vec2(0.,3.4*age*age),0.);
        b=root+vec3(v*was-vec2(0.,3.4*was*was),0.);
        power=snap.z*1.3*(1.-age/life);
        thin=mix(1.,.12,uv.x);
      }
      core_=(.004+.014*h*h*h)*thin;wide=.06;
      // White as it breaks off, then orange.
      warm_=1.+max(0.,1.-3.*age/life);
    }else if(one){
      vec4 u0=texelFetch(wireAt,ivec2(idx,0),0),u1=texelFetch(wireAt,ivec2(idx+1,0),0);
      a=u0.xyz;b=u1.xyz;
      power=u0.w*(1.+.3*punch.y+.4*stage_.w);
      // Notes run along the wire as brighter places.
      vec3 run=chordAt(float(idx)/${parts}.,.2);
      power*=(.9+.55*run.z+.3*run.x)*max(.12,hum);
      core_*=(1.+.5*run.x)*(1.-.4*spot.w)*(1.-.5*bolt.x);
    }else if(idx<${parts + 3 * stray}){
      // Thinner wires that leave the thick one and come back to it.
      int k=(idx-${parts})/${stray},j=(idx-${parts})%${stray};
      vec4 u0=texelFetch(wireAt,ivec2(2*j,0),0),u1=texelFetch(wireAt,ivec2(min(2*j+2,${N - 1}),0),0);
      float f=float(k),s0=float(2*j)/${N}.,s1=float(2*j+2)/${N}.;
      vec4 soul=fieldAt(neuralA,field1,16,vec2(f*5.+.7*clock,2.));
      float tall=(.16+.12*soul.x+.2*punch.x)*(1.-.75*max(spot.w,giant.x));
      float e0=sin(pi*fract(s0*(2.+f)+.13*soul.y)),e1=sin(pi*fract(s1*(2.+f)+.13*soul.y));
      if(abs(e1-e0)>.5)e1=e0;
      vec2 o0=vec2(noise(vec2(s0*31.+f*9.,6.*clock+f))-.5,noise(vec2(s0*37.-f*7.,5.*clock))-.5);
      vec2 o1=vec2(noise(vec2(s1*31.+f*9.,6.*clock+f))-.5,noise(vec2(s1*37.-f*7.,5.*clock))-.5);
      a=u0.xyz+vec3(.4*o0.x,2.*o0.y,o0.x)*tall*e0;
      b=u1.xyz+vec3(.4*o1.x,2.*o1.y,o1.x)*tall*e1;
      core_=.006;wide=.09;
      power=u0.w*(.34+.5*lightBand(3+3*k))*max(0.,hum);
    }else if(idx>=${parts + 3 * stray + forks * links}){
      // Hot metal lets go in brushes of its own color.
      int n=idx-${parts + 3 * stray + forks * links},k=n/${links},j=n%${links};
      float f=float(k),side=mod(f,2.)*2.-1.,no=floor(clock*(3.+2.*hash21(vec2(f,5.)))+f*.61);
      float way=mix(-.5,3.64,hash21(vec2(no,f*3.)));
      vec3 from=vec3(side*stage_.x+.6*cos(way),-.14+.18*sin(way),.35);
      float len=(.25+1.1*beat((k*5)%12)*hash21(vec2(f*7.,no)))*(1.-.7*giant.x)*(1.-.65*bolt.x);
      // Charging, they crowd into a crown on top of the two balls.
      if(bolt.x>0.){
        way=mix(way,mix(.35,2.8,hash21(vec2(no,f*3.))),bolt.x);
        from=mix(from,vec3(side*stage_.x+.22*cos(way),.12+.12*sin(way),.35),bolt.x);
        len=mix(len,.3+.22*hash21(vec2(f*7.,no)),bolt.x);
      }
      a=from;b=from;
      float angle=way;
      for(int i=0;i<=j;i++){
        angle+=1.3*(hash21(vec2(no+float(i)*2.7,f*5.))-.5);
        a=b;
        b+=vec3(cos(angle),sin(angle),.3*(hash21(vec2(f,no))-.3))*len/${links}.;
      }
      float t=float(j)/${links}.;
      core_=.011*(1.-.6*t);wide=.14;warm_=1.;
      power=stage_.z*(1.-t)*(.35+beat((k*5)%12))*step(.3,hash21(vec2(no,f*11.)));
      power=mix(power,1.-t,bolt.x);
      if(bolt.y>0.){
        warm_=0.;
        if(mark.x>.5){
          // For the greatest moment a second arch closes the ring below.
          if(k<4){
            float i=float(k*${links}+j);
            a=trunk(i/36.);b=trunk((i+1.)/36.);
            a.y=.45-(a.y-.25)*.82;b.y=.45-(b.y-.25)*.82;
            core_=.026;wide=.34;
            power=snap.x*1.2*step(min(i,35.-i)/36.,min(bolt.w*5.,snap.y));
          }else{bough(float(k)+10.,j,a,b,power);wide=.18;}
        }else{bough(float(k)+10.,j,a,b,power);wide=.18;}
      }
    }else{
      // Forks that find nothing to strike and go out.
      int n=idx-${parts + 3 * stray},k=n/${links},j=n%${links};
      float f=float(k),beatNo=floor(clock*(5.+2.*hash21(vec2(f,3.)))+f*.37);
      vec2 h=vec2(hash21(vec2(f,beatNo)),hash21(vec2(beatNo,f+9.)));
      vec4 root=texelFetch(wireAt,ivec2(int(h.x*${N - 1}.),0),0);
      float way=(h.y<.62?1.:-1.)*(.6+1.6*hash21(vec2(beatNo*1.7,f)))+pi*.5*0.;
      float len=(.18+.9*beat(k%12)*hash21(vec2(f*3.,beatNo)))*(1.-.6*max(spot.w,giant.x));
      vec3 s=root.xyz;a=s;b=s;
      float angle=way;
      for(int i=0;i<=j;i++){
        angle+=1.5*(hash21(vec2(beatNo+float(i)*3.1,f*7.))-.5);
        a=b;
        b+=vec3(cos(angle),sin(angle),.4*(h.y-.5))*len/${links}.;
      }
      float t=float(j)/${links}.;
      core_=.0085*(1.-.6*t);wide=.1;
      power=root.w*(1.-t)*(.3+.9*beat(k%12))*step(.25,hash21(vec2(beatNo,f*5.)))*max(0.,hum);
      if(bolt.y>0.){
        warm_=0.;
        if(k<4){
          // The great bolt, which grows in from its ends.
          float i=float(k*${links}+j);
          // The two trees do not touch.
          a=trunk(i/36.);b=trunk((i+1.-step(abs(i-17.),.5)*.04)/36.);
          float from=bolt.z<1.5?min(i,35.-i)/36.:i/72.;
          core_=.03*(1.+.35*mark.x);wide=.46;
          // The broken ends burn hottest.
          power=snap.x*1.25*step(from,min(bolt.w*5.,snap.y))*(1.+.8*step(snap.y-.06,from)*step(snap.y,.49));
        }else{bough(f-4.,j,a,b,power);wide=.22;}
      }
    }
    warm_=max(warm_,smoothstep(1.5,.25,stage_.x-abs(a.x))*.9);
    alpha=power;
    lay(a,b,wide,uv,p);
  `,
    {
      code: stroke + 'uniform highp sampler2D wireAt;uniform vec4 spot,giant,stage_,bolt,mark,snap;' + great_,
      fragmentCode: glowing,
      order: 4,
      material: brightest,
      fragment: glow,
    },
  );
  // The eye of whatever the wire has drawn.
  scatter(
    w,
    1,
    'p=vec3(spot.xy,.12);size=.13*(1.+.3*punch.y);alpha=2.2*spot.z*step(.05,spot.z);paint=mix(vec3(1.,.72,.3),dye[2],.25);',
    { code: 'uniform vec4 spot;', order: 5 },
  );
}

// The one great bolt: an arch from coil to coil, two trunks that climb to meet
// under the roof, or a stroke that comes down on the cat's back.
const great_ = /* glsl */ `
  vec3 trunkBase(float t){
    float S=stage_.x,H=2.05+.45*mark.x+.12*mark.y;
    vec3 p;
    if(bolt.z<.5)p=vec3(mix(-S,S,t),.25+H*pow(sin(pi*t),.7),.3);
    else if(bolt.z<1.5){
      float up_=2.*min(t,1.-t);
      // Two trees of light, each from its own ball, that lean in under the roof.
      p=vec3((t<.5?-1.:1.)*mix(S,S*.4,up_*up_),.25+(H+.95)*up_,.3);
    }else p=mix(vec3(mark.z*.3-.4,4.3,.3),vec3(mark.z,mark.w+.55,.3),t);
    return p;
  }
  vec3 trunk(float t){
    vec3 p=trunkBase(t);
    vec2 rough_=vec2(noise(vec2(t*13.,5.*clock)),noise(vec2(t*15.+9.,4.*clock)))-.5;
    vec2 fine=vec2(noise(vec2(t*41.,8.*clock)),noise(vec2(t*47.+3.,7.*clock)))-.5;
    p.xy+=(rough_*.42+fine*.16)*sin(pi*t);
    return p;
  }
  // A branch of it, k of twenty: it forks away and crackles.
  void bough(float k,int j,out vec3 a,out vec3 b,out float power){
    float t0=fract(k*.618+.08)*.84+.08,way;
    vec3 root=trunk(t0);
    if(bolt.z<.5)way=atan(root.y+.3,root.x*.7)+1.1*(hash21(vec2(k,5.))-.5);
    else if(bolt.z<1.5)way=1.571+(mod(k,2.)<1.?1.:-1.)*(.6+.8*hash21(vec2(k,5.)));
    else way=-1.571+(mod(k,2.)<1.?1.:-1.)*(.5+.9*hash21(vec2(k,5.)));
    // A branch draws in as the broken end comes to its root.
    float stands=clamp((snap.y-(bolt.z<1.5?min(t0,1.-t0):.5*t0))*9.,0.,1.);
    float len=(.35+.8*hash21(vec2(k,11.)))*(1.+.4*mark.x+.2*mark.y)*smoothstep(.04,.45,bolt.w)*stands;
    a=root;b=root;
    float angle=way;
    for(int i=0;i<=j;i++){
      angle+=1.35*(hash21(vec2(float(i)*3.1+floor(clock*7.+k*.37),k*7.))-.5);
      a=b;
      b+=vec3(cos(angle),sin(angle),0.)*len/9.;
    }
    float t=float(j)/9.;
    core_=.015*(1.-.6*t);
    power=snap.x*(1.-.75*t)*step(k,11.+4.*mark.y+8.*mark.x)*step(.001,stands);
  }
`;

function sparks(w) {
  scatter(
    w,
    1500,
    /* glsl */ `
    float h=hash21(vec2(id,3.)),g=hash21(vec2(7.,id)),k=hash21(vec2(id,id*.37));
    vec2 dir=vec2(cos(tau*h),sin(tau*h));
    float age,life;
    paint=mix(mix(dye[1],dye[2],k),vec3(1.,.8,.5),.35*step(.7,g));
    if(idx<900){
      // A picture bursts where it stood.
      vec4 at=texelFetch(wireAt,ivec2(int(k*${N - 1}.),1),0);
      age=burst.x;life=.5+1.3*g;
      float s=.4+2.6*g*g;
      p=at.xyz+vec3(dir*s*(1.-exp(-2.6*age))/2.6,.7*(h-.5)*age);
      p.y-=1.5*age*age;
      alpha=burst.y*step(.35,abs(at.x)<stage_.x*.93?1.:0.);
      size=.012+.014*k;
    }else if(idx<1260){
      // Paws strike sparks out of the wire.
      vec4 at=paws[idx%6];
      age=at.z;life=.22+.5*g;
      p=vec3(at.xy,.15)+vec3((h-.5)*1.7,.35+1.2*g,.5*(k-.5))*age;
      p.y-=2.6*age*age;
      alpha=1.2;size=.008+.009*k;
    }else{
      // Now and then a drop falls from the wire.
      float turn_=.35*clock+g*7.;
      float n=floor(turn_);
      vec4 at=texelFetch(wireAt,ivec2(int(hash21(vec2(id,n))*${N - 1}.),0),0);
      age=fract(turn_)/.35;life=1.3;
      p=at.xyz;p.x+=.2*(h-.5)*age;p.y-=1.7*age*age;
      float bounce=p.y-(${(floor + 0.03).toFixed(2)});
      if(bounce<0.)p.y=${(floor + 0.03).toFixed(2)}-.35*bounce;
      alpha=.8*at.w;size=.007+.008*k;
    }
    alpha*=1.7*max(0.,1.-age/life)*step(0.,age);
    if(alpha<=0.){p=vec3(0.,0.,99.);size=0.;}
  `,
    { points: true, order: 6, code: 'uniform highp sampler2D wireAt;uniform vec4 burst,paws[6],stage_;' },
  );
}

const TALL = 3.0,
  WIDE = 3.1;
function pelt(w) {
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    vec2 q=(uv-.5)*vec2(${WIDE},${TALL})+vec2(0.,.72);
    st=q;
    p=vec3(catAt.xy+q*${LENGTH},.14);
    if(catAt.z<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: 'uniform vec4 catAt;',
      fragmentCode: catGLSL + 'uniform vec4 catAt;' + coat,
      order: 7,
      material: {
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
      fragment: /* glsl */ `
    vec2 q=st;
    vec4 c=vec4(0.);
    float d,all=9.;vec3 lie;
    int near=catEyes.w>0.?3:7,far=catEyes.w>0.?7:3;
    coat(q,far,far+4,30.,d,lie);all=min(all,d);
    c=fur(d,lie,1.,.5,smoothstep(.05,.4,lie.z));
    coat(q,far+8,far+12,30.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,2.,.5,smoothstep(.05,.4,lie.z)));
    coat(q,19,${BONES},34.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,3.,.95,1.));
    coat(q,0,3,16.,d,lie);all=min(all,d);
    float body=d;
    c=over(c,fur(d,lie,4.,1.,1.));
    coat(q,near,near+4,24.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,5.,1.,1.)*melt(lie.z,body));
    coat(q,near+8,near+12,24.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,6.,1.,1.)*melt(lie.z,body));
    float s;
    c=over(c,cathead(q,s));all=min(all,s);
    // What stands on end glows into the room.
    c.rgb+=mix(dye[0],dye[1],.6)*(.3*exp(-max(all,0.)*9.)+.5*exp(-max(all,0.)*40.))*(1.-c.a)*(.8+.5*mass.x)
      *smoothstep(0.,.35,1.5-abs(q.x))*smoothstep(0.,.3,1.48-abs(q.y-.72));
    float show=catAt.z;
    float eaten=noise(q*9.)+.35*noise(q*31.);
    c*=smoothstep(eaten-.12,eaten+.05,show*1.6);
    c.rgb*=1.+2.2*(1.-show);
    gl_FragColor=c;
  `,
    },
  );
}

const coat = /* glsl */ `
  vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
  // Fur that lies along the bone, made of light: bright where it is seen edge on,
  // dark and deep where it is thick, with current running through it.
  vec4 fur(float d,vec3 lie,float who,float bright,float rimmed){
    if(d>.1)return vec4(0.);
    float side=lie.y>0.?3.:11.;
    float tuft=noise(vec2(lie.x*46.-d*60.+who*7.,side+who))*.65+noise(vec2(lie.x*110.-d*90.,side))*.35;
    float edge=d-(.014+.022*punch.x+.02*catMood.x)*tuft*tuft*1.8;
    float a=smoothstep(.007,-.007,edge);
    float deep=sat(-d/.15);
    vec4 plasma=fieldAt(neuralA,field1,16,vec2(lie.x*5.-.7*clock+who,lie.y*7.));
    float strand=.6*noise(vec2(lie.x*7.-.5*clock,lie.y*80.+2.4*plasma.x+who*9.))+.4*noise(vec2(lie.x*15.,lie.y*170.+4.*plasma.y));
    float vein=pow(1.-abs(2.*noise(vec2(lie.x*4.-1.9*clock+who,lie.y*12.+1.4*plasma.z))-1.),12.);
    float rim=exp(-abs(edge)*60.)+.24*exp(-abs(edge)*17.);
    vec3 c=dye[0]*.035+mix(dye[0],dye[1],strand)*(.03+1.05*pow(strand,4.))*(1.-.5*deep);
    c+=mix(dye[1],dye[2],.5)*vein*(.35+.6*punch.y)*(.4+deep);
    c+=mix(dye[1],dye[2],.62)*rim*rimmed*.95;
    return vec4(c*bright*a,a);
  }
  float melt(float down,float body){return max(smoothstep(.12,.42,down),smoothstep(-.06,.0,body));}
  vec4 cathead(vec2 p,out float d){
    float a=catHead.z,co=cos(a),si=sin(a);
    vec2 q=p-catHead.xy;
    q=vec2(co*q.x+si*q.y,-si*q.x+co*q.y);
    d=skull(q);
    vec2 g=catEyes.xy;
    vec3 whisker=vec3(0.);
    // Whiskers are the finest wires of all.
    vec2 m=vec2(abs(q.x-.05*g.x),q.y+.07);
    for(int i=0;i<3;i++){
      float f=float(i)-1.;
      float line_=m.y-f*.026-(m.x-.08)*(f*.3+.1)+.35*sq(m.x-.08)+.006*sin(m.x*60.+9.*clock+f);
      whisker+=mix(dye[1],dye[2],.6)*exp(-abs(line_)*300.)*smoothstep(.08,.12,m.x)*smoothstep(.44,.2,m.x);
    }
    if(d>.1)return vec4(whisker*.8,0.);
    float ang=atan(q.x,q.y+.05),r=length(q);
    vec4 c=fur(d,vec3(r*1.4,ang*.24,1.),8.,1.,1.);
    float in_=smoothstep(.01,-.02,d);
    // Dark inside of the ears.
    vec2 e=vec2(abs(q.x),q.y);
    float cup=corner(e,vec2(.095,.15),mix(vec2(.19,.285),vec2(.28,.165),catMood.x),vec2(.19,.07));
    c.rgb=mix(c.rgb,dye[0]*.08,smoothstep(.01,-.025,cup)*.8);
    // Eyes: gold, slit, wide open in the dark.
    vec2 eye=vec2(abs(q.x-.045*g.x)-.088,q.y-.012-.03*g.y);
    float sx=sign(q.x-.045*g.x);
    float open=catMood.y;
    vec2 lid=vec2(eye.x,eye.y-.22*eye.x);
    float almond=length(vec2(lid.x,lid.y/max(.05,open)))-.062+.9*sq(lid.x)*4.;
    float ball=smoothstep(.006,-.006,almond);
    vec2 pu=eye-vec2(.024*g.x*sx,.016*g.y);
    pu.x=eye.x*sx*1.-.024*g.x;
    float slit=length(vec2(pu.x/mix(.24,.92,catMood.z),pu.y))-.045;
    vec3 gold=mix(vec3(1.,.62,.12),vec3(.75,1.,.3),sat(.5+7.*eye.y))*(1.1+.5*punch.y);
    gold*=.75+.5*noise(vec2(atan(pu.y,pu.x)*9.,3.));
    vec3 look_=mix(vec3(0.),gold,smoothstep(-.008,.008,slit));
    look_+=vec3(1.4)*smoothstep(.014,.006,length(eye-vec2(-.018*sx,.022)));
    c.rgb=mix(c.rgb,vec3(.0),smoothstep(.02,.0,almond)*in_*.85);
    c.rgb=mix(c.rgb,look_*1.25,ball);
    // Nose and mouth.
    vec2 n=q-vec2(.06*g.x,-.062);
    float nose=corner(n,vec2(-.022,.012),vec2(.022,.012),vec2(0.,-.014))-.006;
    c.rgb=mix(c.rgb,mix(vec3(1.,.45,.5),dye[2],.2),smoothstep(.006,-.004,nose));
    vec2 l=vec2(abs(n.x)-.028,n.y+.034);
    float mouth=abs(length(l)-.028)+step(0.,l.y)*.1;
    c.rgb+=mix(dye[1],dye[2],.6)*.9*smoothstep(.008,.002,mouth);
    c.rgb+=whisker*.7*in_;
    c.rgb+=(1.-c.a)*whisker*.8;
    return c;
  }
`;
