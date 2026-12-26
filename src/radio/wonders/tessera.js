import * as T from 'three';
import { studio, backdrop, scatter, stageGLSL } from '../stage.js';
import { omens } from '../dream.js';
import { mix, shuffled, smooth, TAU } from '../../random.js';
import { color, noCull, shader, uniform } from '../../world.js';
import { bake } from './tessera-bake.js';
import { high } from './tessera-tiles.js';
import { body, skin, wall } from './tessera-skin.js';
import { dive, freedAt, landed, nest, nextPhase, round, seatOf, swap, wallAt, whole } from './tessera-story.js';
import { gradual } from '../../gradual.js';

// Pale, its second, dark, its second, accent, wire / zenith, horizon, shallows, deep.
const sets = [
  [0xcfa258, 0x9a5a28, 0x122a66, 0x167f8c, 0xe8502a, 0xf5b445, 0x1d2f86, 0xf0643a, 0x0d6f86, 0x031638],
  [0xd97a5c, 0x9c2f3c, 0x05444f, 0x14907c, 0xffb02c, 0xf2a765, 0x3c2590, 0xf4553c, 0x0c6070, 0x021d2a],
  [0x86bf9c, 0x2f7d68, 0x5a0c26, 0xb9223c, 0xffc044, 0xf5bd55, 0x0d4560, 0xe8863a, 0x86203c, 0x25030f],
  [0xd0a04c, 0xa04a22, 0x16264a, 0x2f6a86, 0xd23e26, 0xf0c060, 0x1c3f80, 0xf0843c, 0x155f70, 0x081a2c],
  [0x9a92e8, 0x4a4cc0, 0x20104e, 0x6a2c9c, 0xff6a9c, 0xdfe2f5, 0x1c1470, 0xe03c86, 0x163f96, 0x070428],
];
const crafts = [
  [1, 0, 0],
  [0.12, 0, 1],
  [1, 0, 0.35],
  [0.6, 0.3, 0],
  [0.9, 0, 0.2],
];
const most = 90,
  around = [12, 1.6],
  ball = [around[1] / TAU, -around[0] / TAU];
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

export const tessera = gradual(function* (models, seed) {
  const w = studio(models, seed, 'tessera', { bloom: 0.1, exposure: 1.02 });
  const { rng, design, uniforms: u } = w;
  const chosen = w.palette(...sets);
  const craft = crafts[sets.indexOf(chosen)];
  const order = ['bird', ...shuffled(['butterfly', 'lizard', 'horse', 'cat'], rng)];
  const ready = yield* bake(w, order);
  yield;
  const at = (name) => order.indexOf(name);

  const away = new Float32Array(16 * 16 * 4);
  const awayMap = new T.DataTexture(away, 16, 16, T.RGBAFormat, T.FloatType);
  awayMap.needsUpdate = true;
  const { dispose } = w;
  w.dispose = () => {
    awayMap.dispose();
    dispose.call(w);
  };
  const clicks = [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 9, 0));
  const globe = new T.Vector4(0, 0, 1.2, 0),
    lead = new T.Vector4(0, 0, 0, 1);
  Object.assign(u, {
    away: uniform(awayMap),
    coat: uniform(chosen.slice(0, 6).map((c) => color(c))),
    airs: uniform(
      chosen.slice(6).map((c) => {
        const { r, g, b } = color(c);
        return new T.Vector4(r, g, b, 0);
      }),
    ),
    pairs: uniform(new T.Vector4()),
    flow: uniform(0),
    night: uniform(0),
    grid: uniform(new T.Vector4(0, 0, 1, 0)),
    seat: uniform(new T.Vector4()),
    slip: uniform(new T.Vector4()),
    hollow: uniform(0),
    within: uniform(0),
    click: uniform(clicks),
    craft: uniform(new T.Vector4(...craft, 0)),
    lamp: uniform(new T.Vector3(-2, 3, 5)),
    kinds: uniform(new T.Vector4(at('bird'), at('butterfly'), at('lizard'), at('horse'))),
    tanHalf: uniform(0.4),
    globe: uniform(globe),
    spin: uniform(new T.Vector4()),
    ballCoil: uniform(new T.Vector4(...ball, 0, 0)),
    leadAt: uniform(lead),
    leadPairs: uniform(new T.Vector2()),
    leadForm: uniform(1),
    leadTurn: uniform(new T.Matrix3()),
  });

  let phase = 8.8,
    level = 0,
    bed = 0,
    waited = 0,
    moved = 3 * design[1],
    speed = 1,
    turn = 0,
    hatched = null,
    called = 0,
    shown = -1,
    night = 0;
  // The ball only comes while the sky is open, or a wall has just closed.
  const omen = omens(w, {
    rest: 60,
    first: 30,
    rise: 1.6,
    hold: 14.2,
    fall: 1.2,
    ready: () => w.musicActivity > 0.5 && level !== shown && phase > 3.4 && phase < 11,
  });

  backdrop(w, skin + wall);
  const herd = animals(w);
  sparks(w);

  const pairNow = (n) => ((n % order.length) + order.length) % order.length;
  const { grid, spin } = u;
  const toWorld = (x, y) => {
    const g = grid.value;
    return [(x - g.x) * g.z, (y - g.y) * g.z];
  };
  const places = clicks.map(() => [0, 0]);
  const fall = (x, y, side) => {
    const i = clicks.reduce((best, c, k) => (c.z > clicks[best].z ? k : best), 0);
    places[i] = [x, y];
    clicks[i].z = 0;
    clicks[i].w = 1 + side;
  };

  // Everybody on the ball, the nearest first to leave.
  const hatch = () => {
    const out = [];
    const { y, z, w: tilt } = spin.value;
    for (let side = 0; side < 2; side++)
      for (let i = -12; i < 13; i++)
        for (let j = -12; j < 13; j++) {
          const home = [2 * i + side, 2 * high * j + side * high];
          if (
            Math.floor(
              (home[0] * around[0] + home[1] * around[1]) / (around[0] ** 2 + around[1] ** 2) + 0.137,
            )
          )
            continue;
          const a = home[0] - y,
            b = home[1] - z,
            n = ball[0] ** 2 + ball[1] ** 2,
            s = (a * ball[0] + b * ball[1]) / n,
            v = (b * ball[0] - a * ball[1]) / n;
          if (Math.abs(s) > 1.9) continue;
          const front = -Math.sin(tilt) * Math.tanh(s) + (Math.cos(tilt) * Math.sin(v)) / Math.cosh(s);
          out.push({
            home,
            side,
            key:
              4 *
                (16 * (Math.floor(home[1] / (2 * high) + 0.01) & 15) +
                  (Math.floor(home[0] / 2 + 0.01) & 15)) +
              side,
            when: 0.3 + 1.7 * (1 - front) + 0.7 * rng(),
            dice: rng(),
          });
        }
    return out.sort((p, q) => p.when - q.when).slice(0, most - 1);
  };

  w.simulations.push((dt, air) => {
    const { punch } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1],
      peak = hit - bed;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    const { x: rare, y: age, z: count } = omen.value;
    const pace = still?.matches ? 0.7 : 1;
    // Every third sky is a night.
    const dark = (level + +(phase > 3)) % 3 === 2 ? 0.92 : 0;
    night += (dark - night) * -Math.expm1(-1.3 * dt);
    speed += (1 + 1.4 * Math.max(0, peak) + 0.3 * w.meter.drive - speed) * -Math.expm1(-3 * dt);
    moved += dt * speed * pace;
    for (const c of clicks) c.z += dt;
    if (rare > 0 || age >= 0) {
      if (count !== called) {
        called = count;
        hatched = null;
      }
      if (!hatched && age > 7.2 && (air.justBeat || age > 7.9)) {
        hatched = { from: age, all: hatch() };
        fall(0, 0, 1);
      }
      if (age > 1.7) phase = 6.4;
      shown = level;
      return;
    }
    hatched = null;
    // Turns of the story wait a little for the beat.
    let next = nextPhase(phase, dt * pace * (1 + 0.2 * Math.max(0, peak)), w.musicActivity);
    for (const mark of [landed, round])
      if (phase < mark && next >= mark && !air.justBeat && waited < 0.5) {
        waited += dt;
        next = phase;
      }
    if (phase < swap && next >= swap && !ready(pairNow(level))) next = phase;
    if (next !== phase) waited = 0;
    if (phase < landed && next >= landed) {
      const [x, y] = seatOf(order[pairNow(level + 1)]).at;
      fall(x, y, 0);
    }
    phase = next;
    if (phase >= round) {
      phase -= round;
      level++;
      turn = 0;
    }
    // On the beat the empty seat of the large one calls.
    if (air.justBeat && phase > whole && phase < dive && clicks.every((c) => c.z > 0.9))
      fall(...seatOf(order[pairNow(level + 1)]).at, 0);
  });

  const home = new Float32Array(most * 4),
    mood = new Float32Array(most * 4),
    euler = new T.Euler(),
    matrix = new T.Matrix4();
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      { x: rare, y: age } = omen.value,
      early = phase < swap;
    const now = pairNow(level),
      next = pairNow(level + 1),
      before = level ? pairNow(level - 1) : 0;
    u.lamp.value.set(
      -2.2 + 2.2 * Math.sin(0.23 * t + design[7]) + 0.5 * v[4],
      2.4 + 0.9 * Math.cos(0.19 * t),
      3.7 + 0.4 * v[6],
    );
    u.flow.value = 0.55 * moved;

    const dusk = age >= 0 ? smooth(0.4, 3, age) * (1 - smooth(14, 16.6, age)) : 0;
    u.night.value = Math.max(dusk, night);
    // The wall: at first the one it left, then the one it will be part of.
    const seat = seatOf(order[next]),
      own = seatOf(order[now]),
      { size, middle, open, seen } = wallAt(phase);
    grid.value.set(seat.at[0] * middle, seat.at[1] * middle, size, seen);
    u.slip.value.set(...(early ? own : seat).slip, ...own.slip);
    u.pairs.value.set(early ? before : now, early ? now : next, now, rare > 0 ? Math.max(open, rare) : open);
    u.hollow.value = +early;
    const golden = early ? 9 : Math.max(0, phase - landed) * 1.3;
    u.seat.value.set(...(early ? own : seat).home, golden, early || phase >= landed ? 1 : 0);
    clicks.forEach((c, i) => {
      const [x, y] = places[i];
      if (c.z < 3) [c.x, c.y] = rare > 0 ? [0, 0] : toWorld(x, y);
    });

    // The one we follow.
    const T_ = 0.62 * moved + design[3],
      calm = still?.matches ? 0.5 : 1,
      aside = smooth(11.2, 13.8, phase);
    const freed = freedAt(phase);
    const base = early ? [0, 0] : toWorld(...seat.at),
      from = early ? size : size / nest;
    const hand = design[5] > 0 ? 1 : -1;
    let goal = [
      mix(1.15 * calm * Math.sin(T_), hand * (4.1 + 0.1 * Math.sin(T_)), aside),
      mix(0.5 * Math.sin(1.37 * T_ + 1), 0.75 + 0.35 * Math.sin(1.37 * T_ + 1), aside),
      mix(0.75 + 0.3 * Math.sin(0.8 * T_), 0.4, aside),
    ];
    let wide = mix(2, 0.6, smooth(11.2, 13.8, phase));
    const inside = age >= 0 ? smooth(0, 1.4, age) * (1 - smooth(14.6, 16.6, age)) : 0;
    if (inside) {
      goal = goal.map((x, i) => mix(x, [0, 0, 1.2][i], inside));
      wide = mix(wide, hatched ? mix(0.66, 0.98, smooth(1, 4, age - hatched.from)) : 0.66, inside);
    }
    const arc = Math.sin(Math.PI * freed) * (early ? 0.5 : 1.1);
    lead.set(
      mix(base[0], goal[0], freed),
      mix(base[1], goal[1], freed),
      goal[2] * freed + arc,
      from * (wide / from) ** freed,
    );
    euler.set(
      0.22 * freed * Math.sin(0.9 * T_ + 2),
      0.42 * freed * calm * Math.sin(1.1 * T_),
      freed * (0.2 * calm * Math.cos(T_ + 0.5) + (early ? 0 : 0.5 * Math.sin(Math.PI * freed))),
    );
    u.leadTurn.value.setFromMatrix4(matrix.makeRotationFromEuler(euler));
    u.leadPairs.value.set(before, now);
    u.leadForm.value = early ? 1 : smooth(landed - 0.1, dive + 0.3, phase);
    let n = 0;
    // Hidden while the ball is closed.
    if (phase < landed && !(age > 2.4 && !hatched && rare > 0)) {
      home.set([0, 0, 0, 0], 0);
      mood.set([now, 0.3, 1, smooth(0, 0.35, freed)], 0);
      n = 1;
    }

    // The set piece: the wall closes into a ball, and the ball is an egg.
    if (rare > 0 || age >= 0) {
      globe.set(0, 0.05 * Math.sin(age), 1.2, 2.05 * (0.9 + 0.1 * smooth(1, 3, age)));
      const since = hatched ? age - hatched.from : -1;
      spin.value.set(
        smooth(1, 3.2, age) * (hatched ? 1 - smooth(3.4, 5, since) : 1),
        0.36 * age,
        0.05 * age - 0.3,
        -0.45 + 0.25 * Math.sin(0.3 * age),
      );
      u.within.value = hatched
        ? 0.35 + 1.1 * smooth(0, 1.6, since) * (1 - 0.75 * smooth(3, 6, since))
        : 0.3 * smooth(3.4, 7, age) * (0.6 + 0.6 * u.tone.value.x);
      u.within.value *= 1 - smooth(14, 16, age);
      away.fill(0);
      if (hatched)
        for (const o of hatched.all) {
          const out = since - o.when;
          if (out < 0) continue;
          away[o.key] = 1;
          home.set([...o.home, o.side, out], 4 * n);
          mood.set([now, o.dice, 0, 0], 4 * n++);
        }
      awayMap.needsUpdate = true;
      if (since > 5) globe.w = Math.max(0.021, globe.w);
    } else globe.w = 0;
    herd(n, home, mood);

    const fov = 41,
      far = 3 / Math.tan((fov * Math.PI) / 360);
    const sway = 0.05 * Math.sin(0.21 * t) + 0.04 * v[5],
      dip = 0.05 * Math.cos(0.17 * t) + 0.03 * v[4];
    w.view(
      [far * Math.sin(sway), -far * Math.sin(dip), far * Math.cos(dip) * Math.cos(sway)],
      [0, 0, 0],
      fov,
      1.35,
    );
    u.tanHalf.value = Math.tan((w.camera.fov * Math.PI) / 360);
  });
  w.hero = () =>
    globe.w > 0.5
      ? { at: [globe.x, globe.y, globe.z], radius: globe.w, turn: spin.value.y }
      : phase > whole && phase < round
        ? { at: [0, 0, 0], radius: 0.85 * grid.value.z, turn: 0 }
        : { at: [lead.x, lead.y, lead.z], radius: lead.w, turn: 0 };
  return w;
});

// The animals that are out: a front and a back that swell apart as they leave.
function animals(w) {
  const g = new T.InstancedBufferGeometry(),
    points = [],
    index = [];
  const nx = 22,
    ny = 18;
  for (const face of [-1, 1]) {
    const first = points.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) points.push(2.5 * (i / nx - 0.5), 2.2 * (j / ny - 0.5), face);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = first + j * (nx + 1) + i,
          b = a + nx + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
  g.setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const [home, mood] = ['home', 'mood'].map((name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  });
  g.instanceCount = 0;
  const vertex = (shadow) => /* glsl */ `
    ${stageGLSL}
    ${skin}
    ${body}
    void main(){
      q=position.xy;
      first=mood.z;
      ${shadow ? 'if(position.z<0. || mood.z<.5 || pairs.w>.98){gl_Position=vec4(2.,2.,2.,1.);return;}' : ''}
      bool pale=home.z<.5;
      vec2 s=shapeAt(home.xy+q,mood.x);
      if(!pale)s.x=-s.x;
      if(mood.z>.5)s=mix(s,vec2(formAt(q,mood.x)),leadForm);
      face=position.z;
      float dome=face*.15*(1.-exp(-6.*max(s.y,0.)))*step(0.,s.x);
      at=place(q,dome);
      vec3 flat_=dome==0.?at:place(q,0.);
      ex=place(q+vec2(.02,0.),0.)-flat_;
      ey=place(q+vec2(0.,.02),0.)-flat_;
      kin=vec4(mood.x,home.z,home.xy);
      ${shadow ? 'high_=at.z; at.xy-=(lamp.xy-at.xy)*max(at.z,0.)/max(lamp.z-at.z,.5); at.z=.004;' : ''}
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `;
  const mine = /* glsl */ `
      vec2 l=kin.zw+q;
      Tile t=tileAt(l,kin.x);
      bool own=t.pale==(kin.y<.5) && distance(t.home,kin.zw)<.1;
      float d=own?abs(t.d):-abs(t.d);
      if(first>.5)d=mix(d,formAt(q,kin.x),leadForm);
      else if(!own)discard;
  `;
  const varyings =
    'varying vec2 q;varying vec3 at,ex,ey;varying vec4 kin;varying float face,first;uniform vec2 leadPairs;uniform float leadForm;uniform vec4 slip;';
  const fragment = /* glsl */ `
    ${stageGLSL}
    ${skin}
    ${varyings}
    void main(){
      ${mine}
      float px=length(fwidth(q))*.6;
      float a=smoothstep(0.,1.6*px,d);
      if(a<.3)discard;
      vec3 x=normalize(ex),y=normalize(ey);
      vec3 n=normalize(cross(x,y))*face;
      mat3 frame=mat3(x,y,n);
      vec3 c;
      if(first>.5){
        Tile f=tileAt(q*${nest}.+slip.zw,leadPairs.x);
        c=cloth(f,q,d,leadPairs.x,leadPairs.y,1.,1.,1.,px*${nest}.,frame,at)*1.1;
        float rim=1.-smoothstep(.01,.01+1.5*px,d);
        c=mix(c,gild(reflect(normalize(at-cameraPosition),n),coat[5])*1.3,rim);
      }else c=paint(t,kin.x,px,frame,at);
      vec3 v=normalize(cameraPosition-at);
      c+=mix(airs[1].rgb,coat[5],.4)*.3*pow(1.-sat(dot(n,v)),3.);
      gl_FragColor=vec4(c,a);
    }
  `;
  const shade = /* glsl */ `
    ${stageGLSL}
    ${skin}
    ${varyings}
    varying float high_;
    void main(){
      ${mine}
      float soft=.02+.13*max(high_,0.);
      float a=smoothstep(0.,soft,d)*.62*exp(-.35*max(high_,0.))*smoothstep(0.,.05,high_);
      a*=1.-pairs.w;
      gl_FragColor=vec4(coat[2]*.02,a);
    }
  `;
  const under = noCull(
    g,
    shader(w.uniforms, 'varying float high_;' + vertex(true), shade, {
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.DoubleSide,
    }),
    -5,
  );
  const mesh = noCull(
    g,
    shader(w.uniforms, vertex(false), fragment, {
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
    3,
  );
  w.scene.add(under, mesh);
  return (n, homes, moods) => {
    g.instanceCount = n;
    mesh.visible = under.visible = n > 0;
    home.array.set(homes);
    mood.array.set(moods);
    home.needsUpdate = mood.needsUpdate = true;
  };
}

// Gold dust jumps out of the joint when a tile snaps home.
function sparks(w) {
  scatter(
    w,
    360,
    /* glsl */ `
    vec4 k=click[idx%4];
    float a=k.z,r=fract(id*.7548),s=tau*fract(id*.61803);
    if(a>1.4 || k.w<.5){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float far=(.62+.75*r)*(1.-exp(-3.2*a))+.35;
      p=vec3(k.xy+far*vec2(cos(s),.8*sin(s)),.1+.9*r*a*(1.4-a));
      size=.028*(.5+r)*(1.-a/1.4);
      paint=coat[5]*(1.2+1.4*step(.8,r));
      alpha=smoothstep(0.,.05,a)*(1.-a/1.4)*(.5+.5*sin(21.*a+id));
    }
  `,
    { points: true, code: 'uniform vec4 click[4];uniform vec3 coat[6];', order: 6 },
  );
}
