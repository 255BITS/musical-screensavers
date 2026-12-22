// The Milky Way is milk. Two of the stars above it blink, the dark between them turns
// out to be a cat, and it drinks the galaxy. From further off there is a dish, and a
// kitchen, and a night that is missing from the window: it sits on the floor.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth, wrap } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { glimmer } from './glimmer.js';
import { backdrop, lightLayers, scatter, sheet, studio, additive } from './stage.js';
import { spineTexture } from './hide.js';
import { blank, cat, lean, lines, poses, rig, stations } from './stardust-cat.js';
import {
  coatFragment,
  coatVertex,
  dishFragment,
  dishVertex,
  floorAt,
  roomGLSL,
  scale,
  skinFragment,
  skinVertex,
  wallAt,
} from './stardust-glsl.js';

const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);
const eyes = [
  [0xffd23c, 0xff7a10],
  [0xb8f04a, 0x1f9a3a],
  [0x8fe6ff, 0x2470e8],
];
// Where the camera stands: eye and aim. side mirrors a visit.
const shots = {
  sky: [[2, 12.8, 16.8], [0, 3.1, -2.8], 42],
  lean: [[-3.5, 8.6, 17.5], [0, 3.1, -3.6], 42],
  close: [[3.4, 5.2, 13.2], [0, 2.7, -4.6], 40],
  room: [[-5.5, 11.5, 40], [0.6, 7.6, -8], 40],
  portrait: [[4.5, 10, 31], [-0.4, 8.3, -8], 40],
};
const acts = [
  { name: 'sky', shot: 'sky', pose: 'watch', ride: 5, least: 4, most: 6 },
  { name: 'lean', shot: 'lean', pose: 'watch', ride: 4.5, least: 4, most: 5.5 },
  { name: 'lap', shot: 'close', pose: 'drink', ride: 5, least: 7, most: 9.5 },
  { name: 'room', shot: 'room', pose: 'drink', ride: 5.5, least: 7.5, most: 9.5 },
  { name: 'sated', shot: 'portrait', pose: 'sit', ride: 6, least: 8.5, most: 11 },
  { name: 'pour', shot: 'room', pose: 'sit', ride: 6, least: 8.5, most: 10 },
];

class Cat {
  constructor(w, { skin, coat }, order, [x, z, turn, size], tinge, iris) {
    const { put, texture } = spineTexture(stations, lines);
    Object.assign(this, { put, texture, home: [x, z, turn, size], pose: blank() });
    this.last = blank();
    this.now = blank();
    this.head = {
      turn: 0,
      tilt: 0,
      nod: 0,
      tongue: 0,
      ears: 0,
      lids: 0,
      pupil: 0.3,
      flick: 0,
      gazeX: 0,
      gazeY: 0,
    };
    this.was = { ...this.head };
    this.seen = { ...this.head };
    const own = (this.own = {
      spine: uniform(texture),
      skull: uniform(new T.Vector3()),
      ahead: uniform(new T.Vector3()),
      over: uniform(new T.Vector3()),
      stand: uniform(new T.Vector4(x, z, turn, size)),
      mien: uniform(new T.Vector4()),
      gaze: uniform(new T.Vector2()),
      flick: uniform(0),
      heart: uniform(new T.Vector4(0, 0, 0, 1)),
      meal: uniform(new T.Vector4()),
      tinge: uniform(color(tinge)),
      iris: uniform(iris.map((c) => color(c, 1.5))),
    });
    const u = { ...w.uniforms, ...own },
      both = { side: T.DoubleSide, forceSinglePass: true };
    this.group = new T.Group();
    this.group.add(
      noCull(skin, shader(u, skinVertex, skinFragment, both), order),
      noCull(coat, shader(u, coatVertex, coatFragment, both), order + 1),
    );
    w.scene.add(this.group);
  }
  // Pull the pose and the face towards what is wanted.
  step(dt, pose, wish, pace) {
    lean(this.last, this.pose, 1);
    Object.assign(this.was, this.head);
    lean(this.pose, poses[pose], -Math.expm1(-pace * dt));
    for (const key in wish) {
      const quick = key === 'tongue' || key === 'lids' ? 16 : key === 'flick' || key === 'nod' ? 12 : 3.2;
      this.head[key] += (wish[key] - this.head[key]) * -Math.expm1(-quick * dt);
    }
  }
  draw(fraction, time, breath) {
    const { own, now, seen, head, was } = this;
    lean(now, this.last, 1);
    lean(now, this.pose, fraction);
    for (const key in head) seen[key] = mix(was[key], head[key], fraction);
    const { skull, fwd, up } = rig(this.put, now, { time, sway: 1, breath, ...seen });
    this.texture.needsUpdate = true;
    own.skull.value.set(...skull);
    own.ahead.value.set(...fwd);
    own.over.value.set(...up);
    own.mien.value.set(seen.tongue, seen.ears, seen.lids, seen.pupil);
    own.gaze.value.set(seen.gazeX, seen.gazeY);
    own.flick.value = seen.flick;
    const [x, z, turn, size] = own.stand.value.toArray(),
      [hx, hy, hz] = now.chest.map((c, i) => mix(c, now.mid[i], 0.45));
    const c = Math.cos(turn),
      s = Math.sin(turn);
    own.heart.value.set(
      (hx * c - hz * s) * size + x,
      hy * size + floorAt,
      (hx * s + hz * c) * size + z,
      1.6 * size,
    );
  }
}

export const stardust = gradual(function* (models, seed) {
  const w = studio(models, seed, 'stardust', { bloom: 0.132, exposure: 0.88 });
  const tints = [
    [0xff894e, 0xed4c68, 0x59c8ff],
    [0xfbb34c, 0x932df9, 0x89cfff],
    [0xffc77b, 0xeb4882, 0x6f87f2],
  ];
  w.palette(...tints);
  const { design: v, rng, uniforms: u } = w;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  u.meal = uniform(new T.Vector4(1, 0, 0, 0));
  // Where stars that are gone go to: the tongue, or the spout they came from.
  u.sink = uniform(new T.Vector4(0, 0, -3.9, 0));
  u.lap = uniform(new T.Vector4(0, 0, 9, 0));
  u.stream = uniform(0);
  let act = acts[0],
    age = 0;
  const omen = omens(w, {
    rest: 44,
    first: 20,
    rise: 2.5,
    hold: 11,
    fall: 2.5,
    ready: () => act.name === 'room' || (act.name === 'lap' && age > 5),
  });
  backdrop(
    w,
    `${roomGLSL}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=night(ray);
      if(meal.z>0.)c=mix(c,kitchen(ray),meal.z);
      return c;
    }`,
  );
  galaxy(w);
  dish(w);
  const parts = yield* cat.steps();
  yield;
  const kind = Math.floor(3 * wrap(0.35 * v[3] + rng(), 1)),
    side = v[4] > 0 ? 1 : -1;
  const queen = new Cat(w, parts, 0, [0, 0, 0, scale], 0x4a66ff, eyes[kind]);
  // The young come from both sides: dusk and dawn.
  const young = [
    new Cat(w, parts, 0, [0, 0, 1.12, 2.25], 0xff5a8c, eyes[(kind + 1) % 3]),
    new Cat(w, parts, 0, [0, 0, -1.12, 2.1], 0x18c8a0, eyes[(kind + 2) % 3]),
  ];
  let milk = 1,
    seen = 0,
    near = 0,
    full = 0,
    pour = 0,
    since = 9,
    bed = 0,
    lapped = 9,
    blink = 0,
    wait = 2.6,
    flick = 9,
    laps = 0,
    glance = 0,
    from = shots.sky,
    view = shots.sky,
    round = 0;
  const last = { milk, seen, near, full, pour, lapped, age };
  const shotAt = (time) => {
    const k = round || act !== acts[0] ? ease(clamp(time / (act.ride * (still ? 1.6 : 1)))) : 1,
      to = shots[act.shot];
    return [0, 1, 2].map((i) =>
      i === 2 ? mix(from[2], to[2], k) : from[i].map((x, j) => mix(x, to[i][j], k)),
    );
  };
  const enter = (next) => {
    from = view;
    act = next;
    age = 0;
    if (next.name === 'sky') round++;
  };
  w.simulations.push((dt) => {
    Object.assign(last, { milk, seen, near, full, pour, lapped, age });
    const { response, drive } = w.meter,
      hit = 0.6 * response.punch[0] + 0.4 * response.punch[3],
      struck = hit - bed > 0.2 && since > 0.38;
    bed += (hit - bed) * -Math.expm1(-3 * dt);
    since = struck ? 0 : since + dt;
    const party = omen.value.x > 0 && omen.value.y < 12;
    if (!(party && act.name === 'room' && age > 6)) age += dt;
    if (age > act.most || (struck && age > act.least)) enter(acts[(acts.indexOf(act) + 1) % acts.length]);
    const { name } = act;
    const go = (x, goal, rate) => x + (goal - x) * -Math.expm1(-rate * dt);
    lapped += dt;
    blink += dt;
    flick += dt;
    if (struck) {
      flick = 0;
      glance = 0.5 * (rng() - 0.5);
    }
    const drinks = (name === 'lap' && age > 0.8) || (name === 'room' && milk > 0.02);
    if (drinks && (struck || lapped > 0.95) && lapped > 0.34) {
      lapped = 0;
      laps++;
      u.lap.value.set(0, -3.9, 0, 0.7 + 0.5 * hit);
      if (name === 'lap') milk = Math.max(0.42, milk - 0.055);
    }
    if (name === 'room') milk = Math.max(party ? 0.12 : 0, milk - dt * (party ? 0.03 : 0.075));
    if (name === 'sated') milk = Math.max(0, milk - dt * 0.3);
    pour = go(pour, name === 'pour' && age > 0.8 && age < 7 ? 1 : 0, 3);
    if (name === 'pour' && age > 2) milk = Math.min(1, milk + dt * 0.17);
    if (name === 'sky' || name === 'lean') milk = Math.min(1, milk + dt * 0.4);
    u.lap.value.z += dt;
    const filling = name === 'pour' || name === 'sky';
    u.sink.value.set(filling ? -1.6 : 0, 0, filling ? 1.2 : -3.9, filling ? 1 : 0);
    seen = Math.max(
      near,
      go(
        seen,
        name === 'sky' ? (round || age < 3 ? 0 : 0.16) : name === 'lean' ? 0.8 : 1,
        name === 'sky' ? 0.9 : 0.8,
      ),
    );
    near = clamp(
      near +
        dt * (name === 'sky' || name === 'lean' || name === 'lap' ? -0.45 : age > 0.7 || near > 0 ? 0.32 : 0),
    );
    full = go(
      full,
      name === 'sated' ? 1 : name === 'room' ? 0.35 * (1 - milk) : name === 'pour' ? 0.45 : 0,
      0.7,
    );
    // Eyes: shut in the sky, until two stars open.
    const awake = name === 'sky' ? (round ? age > 3 : age > 1.3) : true;
    if (blink > wait && awake) {
      blink = 0;
      wait = 2.4 + 2.6 * rng();
    }
    const wink = blink < 0.2 ? 0 : 1;
    const down = name === 'lap' || name === 'room',
      up = name === 'pour' && age > 0.8 && age < 5;
    const tongue = down
      ? Math.sin(Math.PI * clamp(lapped / 0.42))
      : name === 'sated' && age > 2.2 && age < 5
        ? 0.55 * Math.max(0, Math.sin((age - 2.2) * 6.7))
        : 0;
    const wish = {
      lids: awake ? wink * (down ? 0.8 : name === 'sated' && age > 5.5 ? 0.72 : 1) : 0,
      pupil: clamp(0.25 + (name === 'sky' || name === 'lean' ? 0.45 : 0.1) + 0.5 * response.mass[0]),
      tongue,
      turn: up ? -0.75 : name === 'sated' ? 0.32 * glance : down ? 0 : 0.3 * glance,
      tilt: name === 'sated' ? 0.5 * glance : down ? 0 : 0.6 * glance,
      nod: up ? 5 : down ? -1.1 * Math.sin(Math.PI * clamp(lapped / 0.34)) : 0.8 * Math.max(0, 0.5 - since),
      ears: 0.12 * Math.sin(0.7 * w.time) + (down ? 0.12 : 0),
      flick: flick < 0.24 ? 0.7 : 0,
      gazeX: up ? -0.2 : down ? 0 : -0.35 * glance,
      gazeY: up ? 0.12 : down ? -0.22 : name === 'sated' ? -0.02 : -0.12,
    };
    const lowers = name === 'lean' && age > 2.6;
    queen.step(dt, lowers ? 'drink' : act.pose, wish, lowers ? 1.5 : 1.8);
    const come = omen.value.x;
    young.forEach((one, i) => {
      if (come <= 0) return;
      const t = omen.value.y - 0.4 * i,
        lick = Math.sin(Math.PI * clamp(((lapped + 0.17 * i) % 0.5) / 0.3));
      const busy = t > 2.6 && t < 12;
      one.step(
        dt,
        busy ? 'drink' : 'watch',
        {
          ...wish,
          lids: wink,
          turn: busy ? 0 : 0.5 * Math.sin(1.4 * t + i),
          tilt: busy ? 0 : 0.5 * Math.sin(2.1 * t + 2 * i),
          tongue: busy ? lick : 0,
          nod: busy ? -lick : 1.2 * Math.abs(Math.sin(5 * t)),
          flick: i ? wish.flick : 0,
          gazeX: 0,
          gazeY: 0,
        },
        2.6,
      );
    });
  });
  w.updates.push((_, fraction) => {
    const at = (key, now) => mix(last[key], now, fraction),
      t = still ? 0.4 * w.time : w.time,
      breath = Math.sin(1.7 * t),
      room = smooth(0, 1, at('near', near)),
      shown = at('seen', seen),
      left = at('milk', milk);
    u.meal.value.set(left, shown, room, at('full', full));
    u.stream.value = at('pour', pour);
    queen.own.meal.value.copy(u.meal.value);
    queen.draw(fraction, t, breath);
    const come = u.omen.value.x;
    young.forEach((one, i) => {
      one.group.visible = come > 0;
      if (come <= 0) return;
      // They hop in to the edge of the dish, and out again.
      const far = 1 - come,
        s = i ? -1 : 1,
        [, , turn, size] = one.home;
      const reach = 1.5 + 30 * far;
      one.own.stand.value.set(
        Math.sin(turn) * reach * -1,
        Math.cos(turn) * reach * -1 + 1.6,
        turn * -1,
        size,
      );
      one.own.meal.value.set(left, 1, room, 0.25 * smooth(6, 12, u.omen.value.y));
      one.draw(fraction, t + 3 * s, breath);
      one.own.skull.value.y += 0.5 * far * Math.abs(Math.sin(18 * far));
    });
    view = shotAt(Math.max(0, age - (1 - fraction) / 30));
    const { pose } = w.movement,
      calm = still ? 0.3 : 1,
      drift = calm * (0.1 * Math.sin(0.23 * t) + 0.05 * pose[4]);
    const [[x, y, z], aim, fov] = view,
      px = side * x,
      c = Math.cos(drift),
      s = Math.sin(drift);
    w.view(
      [px * c + z * s, y * (1 + 0.05 * calm * Math.sin(0.19 * t) + 0.04 * pose[5]), z * c - px * s],
      [side * aim[0], aim[1], aim[2]],
      fov + 1.2 * pose[6],
      1.5,
    );
  });
  w.hero = () =>
    near > 0.2 ? null : { at: [0, 0, 0], radius: 1.3, normal: [0, 1, 0], turn: 0.054 * w.time };
  // The bones are textures, which nobody else gives back.
  const { dispose } = w;
  w.dispose = () => {
    for (const { texture } of [queen, ...young]) texture.dispose();
    dispose?.call(w);
  };
  return w;
});

function dish(w) {
  const line = [
    [0, -1.38],
    [3.5, -1.34],
    [5.6, -1.05],
    [6.9, -0.35],
    [7.5, 0.38],
    [7.62, 0.56],
    [7.76, 0.63],
    [7.88, 0.55],
    [7.86, 0.36],
    [7.45, -0.45],
    [6.5, -1.15],
    [5.4, -1.42],
    [5.3, -1.6],
  ].map(([x, y]) => new T.Vector2(x, y));
  const curve = new T.SplineCurve(line);
  const g = new T.LatheGeometry(curve.getPoints(60), 128);
  const m = shader(w.uniforms, dishVertex, dishFragment, {
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
  });
  const mesh = noCull(g, m, 1);
  // Among the stars there is no dish yet.
  w.updates.push(() => (mesh.visible = w.uniforms.meal.value.z > 0));
  w.scene.add(mesh);
}

function galaxy(w) {
  // Stable star IDs hold an arm as local fields drift. The built-up light
  // of faint stars reveals the spiral even in complete silence.
  const code = 'uniform vec4 meal,sink,lap;';
  const spiral = `
    float arms=floor(3.4+1.16*sin(salt));
    vec3 coin=vec3(hash21(vec2(id,salt)),hash21(vec2(id,42.)),hash21(vec2(salt,id)));
    float d=pow(coin.x,1.57);
    float b=beat(int(11.99*d));
    // Wind one arm tighter as its neighbour opens. A vertical
    // wriggle reaches the edge later. All three point layers agree.
    vec3 density=chordAt(d,mod(id,arms)/arms);
    float winding=3.23+.081*density.y+.77*movement.x+.038*strain().y;
    float theta=tau*mod(id,arms)/arms+winding*log(d+.133)+swift*.054;
    float haze=coin.y<.25?1.:.18;
    float width=(haze+.152)*(1.+.32*movement.y+.13*wash.y);
    theta+=width*(1.4*C.z+.73*B.z+.62*E.x)+2.68*haze*(coin.z-.5)+.19*A.x;
    float r=6.3*d*(1.-.057*density.x)+(.086+.39*d)*A.y+.16*D.w+.062*E.w+.063*b;
    float pinch=.71*bell(5.9*d)+.17+.4*haze;
    float h=pinch*(.63*A.z+.33*C.x+.12*F.z+.45*(coin.y-.48));
    h+=.12*density.z*sin(2.*theta+coin.y*3.);
    // The outer stars are drunk first. They leave along the surface.
    float order=.04+.96*mix(coin.z,d,.62);
    float edge=mix(.12,.4,sink.w),gone=sat((order-1.+(1.-meal.x)*(1.+edge))/edge);
    theta+=1.7*gone*sink.w;
    r=mix(min(r,7.15),r*.3,gone*sink.w);
    p=vec3(r*cos(theta),h*(1.-gone),r*sin(theta));
    p.xz=mix(p.xz,sink.xz,gone*gone);
    // Rings from the tongue.
    float reach=length(p.xz-lap.xy)-4.6*lap.z;
    float ring=lap.w*exp(-1.1*lap.z)*bell(1.15*reach);
    p.y+=.42*ring*cos(3.4*reach);
    float nursery=bell(2.5*D.y+sin(theta*3.2+swift*.17+.25*reverb.x));
    float gas=.45*E.z+.26*B.y+.61*d+.24*F.x;
    vec3 dust=mix(dye[1],dye[2],sat(.68+gas-.61*nursery+.24*wash.x));
    paint=mix(vec3(1.,.93,.72),mix(dye[0],dust,smoothstep(.06,.42,d)),smoothstep(.002,.097,d));
    paint=mix(paint,vec3(1.,.95,.84),.5*ring);
    float lane=bell((C.z+.39*B.z+.38*E.x-.34)*4.2);
    float wave=bell((d+.31-fract(swift*.13)*1.62)*10.);
    float power=(1.-smoothstep(.78,1.04,d))*(.68+.39*D.x+.21*E.w)
      *(1.-.87*lane)*(.23+.68*smoothstep(.04,.4,d))*(1.+wave*(.22+.63*lightLevel.w)+.32*nursery*lightLevel.x);
    power*=(1.+1.1*ring)*(1.-gone*gone);
  `;
  const clusters = scatter(
    w,
    91840,
    spiral +
      `
    size=.77*(.042+.042*coin.z+.015*A.w)*(.72+.34*d);
    alpha=(.12+.74*coin.y*coin.y)*power*shimmer(.79*b+.56*crest(d));
  `,
    {
      points: true,
      code,
      // Recover the bright center of a point after bilinear reconstruction.
      // Match integrated light and drop the near-transparent outer edge.
      fragment: `
        float r2=dot(st,st);
        float light=1.21*exp(-5.9*r2)+.103*exp(-1.72*r2);
        gl_FragColor=vec4(paint,alpha*light);
      `,
    },
  );
  const gas = scatter(
    w,
    2560,
    spiral +
      `
    size=.38+.27*coin.y+.12*B.z;
    alpha=power*.044*(.97+gas)*(.61+d);
  `,
    { points: true, code },
  );
  lightLayers(w, [
    ['clusterLayer', 0.5, clusters],
    ['gasLayer', 0.15625, gas],
  ]);
  // The two layers lie on the milk, so that the cat and the dish can hide them.
  sheet(w, 1, 1, 1, 'p=vec3((st.x-.5)*18.,.12,(st.y-.5)*18.);', {
    order: 5,
    material: additive,
    fragmentCode: 'uniform vec2 pixelStep;uniform sampler2D clusterLayer,gasLayer;',
    fragment: `
      vec2 uv=gl_FragCoord.xy*pixelStep;
      gl_FragColor=vec4((texture2D(clusterLayer,uv).rgb+texture2D(gasLayer,uv).rgb)*smoothstep(9.,7.4,length(at.xz)),1.);`,
  });
  scatter(
    w,
    2048,
    spiral +
      `
    size=.74*(.081+.27*pow(coin.y,5.))*(.91+.41*lightBand(int(11.99*d))+.27*B.x+.25*glintHit.z*coin.z);
    angle=.062*clock+.143*E.w;
    paint+=.41;
    alpha=power*(.65+coin.z*2.7)*shimmer(pluck[idx%12]);
  `,
    { fragment: glimmer, code, order: 6 },
  );
  // Fresh milk: a rope of stars from above that spreads where it lands.
  scatter(
    w,
    9000,
    `
    if(stream<.01){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      // They come in at the window and fall in an arc.
      float own=hash21(vec2(id,5.)),t=fract(own+clock*(.36+.04*own));
      vec3 from=vec3(-19.,17.5,${wallAt.toFixed(1)}),to=vec3(-1.6,.1,1.2);
      float a=tau*hash21(vec2(9.,id))+9.*t;
      float rope=mix(1.6,.32,smoothstep(0.,.9,t))*sqrt(hash21(vec2(id,2.)));
      p=mix(from,to,vec3(t,t*t,t))+vec3(0.,17.*t*(1.-t),0.);
      p+=vec3(cos(a),.8*sin(a),sin(a))*rope;
      p.x+=.7*sin(9.*t-2.*clock)*t*(1.-t)*2.;
      float splash=smoothstep(.95,1.,t),spark=pow(hash21(vec2(3.,id)),5.);
      p+=vec3(cos(a),0.,sin(a))*splash*1.6+vec3(0.,1.1*sin(pi*splash),0.);
      size=.09+.2*spark;
      paint=mix(vec3(1.,.9,.7),mix(dye[1],dye[2],hash21(vec2(id,8.))),.62*hash21(vec2(id,4.)));
      alpha=stream*(.07+.7*spark)*(1.-splash)*smoothstep(0.,.05,t);
    }
  `,
    { points: true, order: 7, code: 'uniform float stream;' },
  );
}
