import * as T from 'three';
import { studio, backdrop, scatter, stageGLSL } from '../stage.js';
import { omens } from '../dream.js';
import { clamp, mix, shuffled, smooth, TAU } from '../../random.js';
import { color, noCull, shader, uniform } from '../../world.js';
import { bake } from './tessera-bake.js';
import { high } from './tessera-tiles.js';
import { body, skin, wall } from './tessera-skin.js';
import { gradual } from '../../gradual.js';

// Pale, its second, dark, its second, accent, wire / zenith, horizon, shallows, deep.
const sets = [
  [0xf4e7c8, 0xd09a58, 0x122a66, 0x167f8c, 0xe8502a, 0xf5b445, 0x2f63b8, 0xffc48c, 0x12a3a6, 0x031638],
  [0xfbdcc4, 0xf0836a, 0x05444f, 0x14907c, 0xffb02c, 0xf2a765, 0x6c55b4, 0xff9c78, 0x12968c, 0x021d2a],
  [0xdaf0df, 0x62bb9d, 0x5a0c26, 0xb9223c, 0xffc044, 0xf5bd55, 0x17727c, 0xffd79a, 0xb23a48, 0x25030f],
  [0xeccb90, 0xbb7a3a, 0x37190d, 0x74371a, 0xa62e1b, 0xe8b659, 0x4d8f96, 0xffdf9e, 0x2f7462, 0x0a1f1a],
  [0xe4e6ff, 0x93a4ee, 0x20104e, 0x6a2c9c, 0xff6a9c, 0xdfe2f5, 0x2a3392, 0xf3a2c4, 0x2272b8, 0x070428],
];
const crafts = [
  [1, 0, 0],
  [0.12, 0, 1],
  [1, 0, 0.35],
  [0.25, 1, 0],
  [0.9, 0, 0.2],
];
const acts = {
  // tall: how much of the wall is in view. tip: the angle of the camera.
  sea: { tall: 7.5, tip: 0, long: 19, open: 1 },
  wall: { tall: 5.7, tip: 0.1, long: 15 },
  floor: { tall: 5.4, tip: 0.86, long: 15 },
  coil: { tall: 7.6, tip: 0, long: 17, coil: 1 },
};
const most = 90,
  period = [2, 2 * high];
const ease = (x) => smooth(0, 1, x);
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

export const tessera = gradual(function* (models, seed) {
  const w = studio(models, seed, 'tessera', { bloom: 0.1, exposure: 1.02 });
  const { rng, design, uniforms: u } = w;
  const chosen = w.palette(...sets);
  const craft = crafts[sets.indexOf(chosen)];
  // Air and sea first: it explains itself. The others in any order.
  const others = shuffled(['butterfly', 'lizard', 'pegasus', 'cat'], rng);
  const order = ['bird', ...others];
  const ready = yield* bake(w, order);
  yield;
  const at = (name) => order.indexOf(name);

  const away = new Float32Array(16 * 16 * 4);
  const awayMap = new T.DataTexture(away, 16, 16, T.RGBAFormat, T.FloatType);
  const { dispose } = w;
  w.dispose = () => {
    awayMap.dispose();
    dispose.call(w);
  };
  const eye = new T.Vector4(),
    clicks = [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 9, 0));
  const around = [2 * (8 + Math.round(clamp(design[3], -1, 1))), period[1] * (design[6] > 0 ? 2 : -2)];
  const factor = ([x, y]) => [y / TAU, -x / TAU];
  const coil = factor(around),
    ball = factor([12, 1.6]);
  Object.assign(u, {
    away: uniform(awayMap),
    coat: uniform(chosen.slice(0, 6).map((c) => color(c))),
    airs: uniform(
      chosen.slice(6).map((c) => {
        const { r, g, b } = color(c);
        return new T.Vector4(r, g, b, 0);
      })
    ),
    front: uniform(new T.Vector4(0, 0, 99, 1)),
    course: uniform(new T.Vector2(1, 0)),
    sheet: uniform(new T.Vector4(1, 0, 0.3 * design[1], 0.4 + 0.3 * design[2])),
    coil: uniform(new T.Vector4(...coil, 0, 0)),
    click: uniform(clicks),
    craft: uniform(new T.Vector4(...craft, 0)),
    stage: uniform(new T.Vector4()),
    lamp: uniform(new T.Vector3(-2, 3, 5)),
    kinds: uniform(new T.Vector4(at('bird'), at('butterfly'), at('lizard'), at('pegasus'))),
    tanHalf: uniform(0.4),
    globe: uniform(eye),
    spin: uniform(new T.Vector4()),
    ballCoil: uniform(new T.Vector4(...ball, 0, 0)),
  });
  const omen = omens(w, { rest: 38, first: 14, rise: 1.7, hold: 11, fall: 1.9 });

  backdrop(w, skin + wall);
  const herd = animals(w);
  sparks(w);

  // The same map as toTile and toWall in the shader.
  const { sheet, front, course, stage } = u;
  const coiled = () => u.coil.value.w > 20 && u.coil.value.z < 0.02;
  const toWall = (x, y) => {
    const s = sheet.value;
    x -= s.z;
    y -= s.w;
    if (!coiled()) return [s.x * x - s.y * y, s.y * x + s.x * y];
    const n = coil[0] ** 2 + coil[1] ** 2,
      r = Math.exp((x * coil[0] + y * coil[1]) / n),
      a = (y * coil[0] - x * coil[1]) / n;
    return [r * Math.cos(a), r * Math.sin(a)];
  };
  const toTile = (x, y) => {
    const s = sheet.value;
    if (!coiled()) return [s.x * x + s.y * y + s.z, s.x * y - s.y * x + s.w];
    const r = Math.log(Math.hypot(x, y)),
      a = Math.atan2(y, x);
    return [coil[0] * r - coil[1] * a + s.z, coil[0] * a + coil[1] * r + s.w];
  };
  const nearest = ([x, y], side) => [
    2 * Math.round((x - side) / 2) + side,
    period[1] * Math.round((y - side * high) / period[1]) + side * high,
  ];
  const slot = ([x, y], side) => {
    if (coiled()) {
      const k = Math.floor((x * around[0] + y * around[1]) / (around[0] ** 2 + around[1] ** 2) + 0.137);
      x -= k * around[0];
      y -= k * around[1];
    }
    const i = Math.floor(x / 2 + 0.01) & 15,
      j = Math.floor(y / period[1] + 0.01) & 15;
    return 4 * (16 * j + i) + side;
  };

  // The program of a visit.
  const plan = ['sea', ...shuffled(['wall', 'coil', 'floor'], rng)];
  let act = acts.sea,
    turn = 0,
    since = 0,
    pair = 0,
    grown = 99,
    solo = 0,
    soloAge = 5 + 2 * rng(),
    soloNext = rng() < 0.5 ? 1 : -1,
    wait = 1.2,
    side = 0,
    bed = 0,
    open = 1,
    tall = act.tall * 1.12,
    tip = act.tip,
    bank = 0,
    moved = 0;
  const roamers = [];
  const busy = () => roamers.length > 0;
  const fall = (x, y, side) => {
    clicks.sort((a, b) => b.z - a.z);
    clicks[0].set(x, y, 0, 1 + side);
  };

  w.simulations.push((dt, air) => {
    const { punch } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1],
      peak = hit - bed;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    const near = (k) => -Math.expm1(-dt * k);
    const special = omen.value.x > 0 || omen.value.y >= 0;
    since += dt;
    grown += dt;
    for (const c of clicks) c.z += dt;

    // Next act: only when every animal is back in its place.
    const leaving = since > act.long || (since > 0.7 * act.long && peak > 0.3);
    if (leaving && !special && !busy() && ready() > (pair + 1) % order.length) {
      const last = act;
      turn++;
      act = acts[plan[turn % plan.length]];
      since = 0;
      // The new pair sweeps over the wall like weather.
      const next = act.open ? (pair === 0 ? at('butterfly') : 0) : (pair + 1) % order.length;
      const a = act.coil || last.coil ? 0 : 0.6 * design[turn % 12] + (rng() < 0.5 ? 0 : Math.PI);
      course.value.set(Math.cos(a), Math.sin(a));
      front.value.set(pair, next, -9.5, 1.9);
      pair = next;
      grown = 0;
      if (act.coil) u.coil.value.set(...coil, 0, 0.001);
    }
    // A slow front stands across the picture for a while: that is the show.
    if (front.value.z < 12) front.value.z += dt * (2.1 + 1.6 * punch[0]);
    else front.value.set(pair, pair, 99, 1);
    const c = u.coil.value;
    if (act.coil) c.w = Math.min(40, c.w + dt * (1.5 + 5 * c.w));
    else if (c.w > 0) {
      c.z += dt * (1.5 + 5 * c.z);
      if (c.z > 14) c.set(...coil, 0, 0);
    }

    // Figure and ground change places.
    soloAge -= dt;
    if ((soloAge < 0 && air.justBeat) || soloAge < -1) {
      solo = solo || special || front.value.z < 12 ? 0 : (soloNext *= -1);
      soloAge = solo ? 2.6 : 5 + 3 * rng();
    }
    const s = stage.value;
    s.y += (Math.max(0, solo) - s.y) * near(7);
    s.z += (Math.max(0, -solo) - s.z) * near(7);
    s.w = omen.value.x;
    open +=
      ((act.open && grown > 3 && !special ? 1 : act.open && turn === 0 && !special ? 1 : 0) - open) *
      near(special ? 2.4 : 0.9);
    s.x = open < 0.004 ? 0 : open;

    // On a beat one of them wakes up.
    wait -= dt;
    const calm = front.value.z > 12 && since > 1 && since < 0.8 * act.long && !special && grown > 4;
    const settled = turn === 0 ? since > 1.5 && since < 0.8 * act.long && !special : calm;
    if (
      settled &&
      roamers.length < (still?.matches ? 2 : 7) &&
      ((air.justBeat && wait < 0.35) || wait < -0.6)
    ) {
      wait = 0.75 + 0.4 * rng();
      side = 1 - side;
      for (let tries = 0; tries < 6; tries++) {
        const r = act.coil ? 1.4 + 1.9 * rng() : 0,
          a = TAU * rng();
        const spot = act.coil
          ? [r * 1.3 * Math.cos(a), r * Math.sin(a)]
          : [(rng() - 0.5) * act.tall * 1.35, (rng() - 0.5) * act.tall * (act.open ? 0.25 : 0.62)];
        const home = nearest(toTile(...spot), side),
          key = slot(home, side);
        if (away[key] || roamers.some((o) => o.key === key)) continue;
        roamers.push({
          home,
          side,
          key,
          way: 0,
          age: 0,
          long: 5 + 2.2 * rng(),
          dice: rng(),
          reach: rng() < 0.27 ? 2.9 : 1.4 + 0.9 * rng(),
        });
        const [x, y] = toWall(...home);
        clicks.sort((a, b) => b.z - a.z);
        clicks[0].set(x, y, 0.12, 1 + side);
        break;
      }
    }
    for (let i = roamers.length - 1; i >= 0; i--) {
      const o = roamers[i];
      o.age += dt * (special ? 3 : 1);
      const t = o.age / o.long;
      o.way = 0.975 * mix(t, ease(t), 0.55);
      // It waits a hand's breadth above its place, and drops in on the beat.
      if (t >= 1 && (air.justBeat || o.age > o.long + 0.7)) {
        fall(...toWall(...o.home), o.side);
        roamers.splice(i, 1);
      } else if (t >= 1) o.way = 0.975;
    }

    // The wall drifts. In the whirlpool it runs into the eye without end.
    const flow = dt * (0.8 + 1.1 * w.meter.drive) * (still?.matches ? 0.4 : 1);
    if (act.coil) {
      sheet.value.z -= coil[0] * 0.11 * flow;
      sheet.value.w -= coil[1] * 0.11 * flow;
      sheet.value.z += around[0] * 0.008 * flow;
      sheet.value.w += around[1] * 0.008 * flow;
    } else {
      sheet.value.z += 0.12 * flow * (design[4] > 0 ? 1 : -1);
      sheet.value.w += 0.05 * flow;
    }
    moved += flow;
    tall += (act.tall * (1 - 0.05 * s.w) - tall) * near(0.55);
    tip += ((still?.matches ? 0 : act.tip) * (1 - omen.value.x) - tip) * near(0.6);
    bank += ((act.coil ? 0 : 0.13 * design[5] * (act.open ? 0.5 : 1)) - bank) * near(0.5);
  });

  const home = new Float32Array(most * 4),
    mood = new Float32Array(most * 4);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      o = omen.value;
    sheet.value.x = Math.cos(bank);
    sheet.value.y = Math.sin(bank);
    u.lamp.value.set(
      -2.2 + 2.6 * Math.sin(0.23 * t + design[7]) + 0.5 * v[4],
      2.4 + 0.9 * Math.cos(0.19 * t),
      3.5 + 0.4 * v[6]
    );
    // Who is out? Roamers, and in the open whoever has left the wall for good.
    away.fill(0);
    let n = 0;
    const put = (place, side, way, dice, reach, lift, key) => {
      if (n === most) return;
      away[key] = 1;
      home.set([...place, side, way], 4 * n);
      mood.set([pair, dice, reach, lift], 4 * n++);
    };
    for (const r of roamers) put(r.home, r.side, clamp(r.way), r.dice, r.reach, 0, r.key);
    if (open > 0.02) {
      const wide = 0.62 * tall * Math.max(1.3, w.camera.aspect) + 1;
      for (let side = 0; side < 2; side++) {
        const [cx, cy] = nearest(toTile(0, 0), side);
        for (let i = -Math.ceil(wide / 2); i <= wide / 2; i++)
          for (let j = -4; j <= 4; j++) {
            const place = [cx + 2 * i, cy + period[1] * j];
            const [x, y] = toWall(...place);
            const lift = open * smooth(1.1, 3.4, (side ? -y : y) + 0.25 * Math.sin(0.7 * x + 0.2 * t));
            if (lift < 0.004 || Math.abs(x) > wide || Math.abs(y) > 0.75 * tall) continue;
            const key = slot(place, side);
            if (away[key]) continue;
            const dice = Math.abs(Math.sin(12.9898 * (key + 1)) * 43758.5453) % 1;
            put(place, side, 0, dice, 0, lift, key);
          }
      }
    }
    awayMap.needsUpdate = true;
    herd(n, home, mood);

    // The set piece: first the disc without an edge, then the ball.
    if (o.x > 0) {
      const odd = o.z % 2 === 1,
        age = o.y;
      const pop = Math.sin(Math.min(1, age / 1.7) * Math.PI) * 0.09;
      const size = (o.x + pop * o.x) * tall;
      if (odd) {
        eye.set(0, 0, 0.7, 0.41 * size);
        const step = 3.05714,
          run = 0.34 * age + 0.6 * moved;
        const far = Math.tanh((run % step) / 2) * Math.SQRT1_2,
          passed = Math.floor(run / step);
        u.spin.value.set(0, 0.16 * age + 0.1 * Math.sin(0.5 * age), far, far);
        u.ballCoil.value.set(...ball, (2 * passed) % 32, (period[1] * passed) % (16 * period[1]));
      } else {
        eye.set(0.25 * Math.sin(0.4 * age), 0.12 * Math.sin(0.9 * age), 1.3, 0.3 * size);
        u.spin.value.set(1, 0.55 * age, -0.5 + 0.35 * Math.sin(0.31 * age), 0.9 * age);
      }
    } else eye.w = 0;

    const fov = 41,
      far = tall / 2 / Math.tan((fov * Math.PI) / 360);
    const sway = 0.05 * Math.sin(0.21 * t) + 0.05 * v[5],
      dip = tip + 0.04 * Math.cos(0.17 * t) + 0.03 * v[4];
    w.view(
      [far * Math.sin(sway), -far * Math.sin(dip), far * Math.cos(dip) * Math.cos(sway)],
      [0, 0, 0],
      fov,
      1.35
    );
    u.tanHalf.value = Math.tan((w.camera.fov * Math.PI) / 360);
  });
  w.hero = () =>
    eye.w > 0.5
      ? { at: [eye.x, eye.y, eye.z], radius: eye.w, turn: u.spin.value.y }
      : { at: [0, 0, 0], radius: 0.3 * tall, turn: 0 };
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
      for (let i = 0; i <= nx; i++) points.push(2.5 * (i / nx - 0.5), 2.1 * (j / ny - 0.5), face);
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
      ${shadow ? 'if(position.z<0. || mood.w>.4){gl_Position=vec4(2.,2.,2.,1.);return;}' : ''}
      bool pale=home.z<.5;
      vec2 s=shapeAt(home.xy+q,mood.x,1.);
      face=position.z;
      float dome=face*.13*(1.-exp(-6.*s.y))*step(0.,pale?s.x:-s.x);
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
      Tile t=tileAt(l,kin.x,1.);
      if(t.pale!=(kin.y<.5) || distance(t.home,kin.zw)>.1)discard;
  `;
  const varyings = 'varying vec2 q;varying vec3 at,ex,ey;varying vec4 kin;varying float face;';
  const fragment = /* glsl */ `
    ${stageGLSL}
    ${skin}
    ${varyings}
    void main(){
      ${mine}
      float px=length(fwidth(q))*.6;
      float a=smoothstep(0.,1.6*px,abs(t.d));
      if(a<.3)discard;
      t.name=coil.w>20.?named(t.home,coil.xy):t.home;
      vec3 x=normalize(ex),y=normalize(ey);
      vec3 n=normalize(cross(x,y))*face;
      vec3 c=paint(t,kin.x,1.,px,mat3(x,y,n),at,1.,1.);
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
      float a=smoothstep(0.,soft,t.h)*.62*exp(-.35*max(high_,0.))*smoothstep(0.,.05,high_);
      a*=1.-stage.x*smoothstep(.8,2.4,abs(at.y));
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
    -5
  );
  const mesh = noCull(
    g,
    shader(w.uniforms, vertex(false), fragment, {
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
    3
  );
  w.scene.add(under, mesh);
  return (n, homes, moods) => {
    g.instanceCount = n;
    under.visible = mesh.visible = n > 0;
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
    { points: true, code: 'uniform vec4 click[4];uniform vec3 coat[6];', order: 6 }
  );
}
