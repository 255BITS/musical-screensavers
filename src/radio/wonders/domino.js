import * as T from 'three';
import { studio, scatter } from '../stage.js';
import { omens } from '../dream.js';
import { uniform } from '../../world.js';
import { TAU, clamp, mix, shuffled, smooth } from '../../random.js';
import { Beats, WIDE, extra, fall, fallen, plan } from './domino-fall.js';
import { COLS, ROWS, painting, titles } from './domino-pictures.js';
import { dominoStage, solid, stone } from './domino-stage.js';
import { buildProps, layRun, props, runUp, slam, solveRun } from './domino-run.js';
import { dustUp } from './domino-dust.js';
import { Hunt } from './domino-tiger.js';
import { shots } from './domino-camera.js';
import { LETTERS, writing } from './domino-words.js';
import { Strike } from './domino-contact.js';
import { horizon } from '../foresight.js';
import { finish, gradual } from '../../gradual.js';

// Eight thousand dominoes on a rosewood table. Standing, they show the viewer
// nothing but their ivory tops. As a wave runs through them each lies down on
// the next one, only the upper half of its face stays in sight, and the halves
// make a picture. Then they get up again and fall the other way: another
// picture was on the other side.
const script = [
  { act: 'fall', plan: 'unroll', beats: 11, shot: 'carpet' },
  { act: 'hold', beats: 6, shot: 'above' },
  { act: 'rise', beats: 5, shot: 'low' },
  { act: 'fall', plan: 'home', beats: 9, shot: 'toward' },
  { act: 'hold', beats: 6, shot: 'above' },
  { act: 'rise', beats: 4, shot: 'edge' },
  { act: 'run', beats: slam, shot: 'chase' },
  { act: 'fall', plan: 'impact', beats: 9, shot: 'slam' },
  { act: 'hold', beats: 7, shot: 'above' },
  { act: 'rise', beats: 5, shot: 'low' },
  { act: 'fall', plan: 'fork', beats: 8.8, shot: 'high' },
  { act: 'hold', beats: 6, shot: 'above' },
  { act: 'rise', beats: 5, shot: 'edge' },
  { act: 'fall', plan: 'part', beats: 9, shot: 'toward' },
  { act: 'hold', beats: 6, shot: 'above' },
  { act: 'rise', beats: 5, shot: 'low' },
];

export const domino = gradual(function* (models, seed) {
  const w = studio(models, seed, 'domino', { bloom: 0.1, exposure: 1.02 });
  const u = w.uniforms;
  const dyes = w.palette(
    [0x2b4fd8, 0xe23d6d, 0xffb43c],
    [0x0f8f86, 0xf0612e, 0xffd166],
    [0x6a35c9, 0x1fa9c9, 0xff9a4d],
    [0xb3262f, 0x1c6fb8, 0xf2c14e],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const v = w.design;
  const hand = v[8] + 0.4 * v[6] < 0 ? -1 : 1;
  w.camera.near = 0.5;
  w.camera.far = 420;
  // The tiger waits while the tower does, and until its picture was seen.
  let game;
  const ready = () => !game?.wait && !game?.now?.burst && !game?.titled;
  const omen = omens(w, {
    rest: 46,
    first: 26,
    rise: 1.3,
    hold: 13,
    fall: 2.2,
    ready,
  });
  const trait = Array.from(w.sample(2)),
    brush = Array.from(w.sample(1));

  yield;
  const run = layRun(hand);
  const count = fall.field + run.length;
  const high = Math.ceil((count + LETTERS) / WIDE);
  const table = (type, format = T.RGBAFormat) => {
    const data = new (type === T.FloatType ? Float32Array : Uint8Array)(WIDE * high * 4);
    const t = new T.DataTexture(data, WIDE, high, format, type);
    t.needsUpdate = true;
    return t;
  };
  const seats = table(T.FloatType),
    kinds = table(T.FloatType),
    poses = table(T.FloatType),
    front = table(T.UnsignedByteType),
    rear = table(T.UnsignedByteType);
  for (let i = 0; i < fall.field; i++) {
    seats.image.data.set([(i % COLS) - (COLS - 1) / 2, 0, Math.floor(i / COLS) - (ROWS - 1) / 2, 0], 4 * i);
    kinds.image.data.set([1, 1, 1, 1], 4 * i);
  }
  run.forEach((d, i) => {
    const k = 4 * (fall.field + i);
    seats.image.data.set([d.x, d.y, d.z, d.turn], k);
    // The great tower is broad from the start: it is never out of the picture,
    // so it cannot change its width unseen.
    kinds.image.data.set([d.size, d.tall, d.deep, d.tower ? 1.8 : d.wide], k);
    poses.image.data[k + 3] = 1;
    // The colors of the visit run along the line, the two giants are ebony.
    const p = 5 * d.u + 0.4 * brush[3],
      j = Math.floor(p);
    const c = new T.Color(dyes[((j % 3) + 3) % 3]).lerp(
      new T.Color(dyes[(((j + 1) % 3) + 3) % 3]),
      smooth(0.3, 0.7, p - j),
    );
    if (d.tower || d.column) c.set(0x1a1218);
    const bytes = c.getRGB({ r: 0, g: 0, b: 0 }, T.SRGBColorSpace);
    for (const t of [front, rear]) t.image.data.set([255 * bytes.r, 255 * bytes.g, 255 * bytes.b, 128], k);
  });
  // The lamp stands far to the left and a little behind: long shadows.
  const keyTo = new T.Vector3(-0.72 * hand, 0.6 + 0.05 * v[5], -0.3).normalize();
  Object.assign(u, {
    seats: uniform(seats),
    kinds: uniform(kinds),
    poses: uniform(poses),
    paintFront: uniform(front),
    paintBack: uniform(rear),
    between: uniform(0),
    ripples: uniform(Array.from({ length: 4 }, () => new T.Vector4(0, 0, 9, 0))),
    keyTo: uniform(keyTo),
    ebony: uniform(w.rng() < 0.55 + 0.3 * v[9] ? 1 : 0),
    keys: uniform(new Float32Array(8)),
    swing: uniform(0),
    veil: uniform(0),
    pivot: uniform(new T.Vector4(hand * props.metronome[0], 5, 0, 0)),
    // How the things on the table answer the blow: cup, metronome, keys, age.
    jolt: uniform(new T.Vector4(0, 0, 0, 99)),
    feet: uniform(new T.Vector4(hand * props.cup[0], hand * props.metronome[0], 0, props.cup[1])),
  });
  const { dispose } = w;
  w.dispose = () => {
    for (const map of [seats, kinds, poses, front, rear]) map.dispose();
    strike.touch.dispose();
    dispose?.call(w);
  };
  const size = [fall.wide, fall.tall, fall.deep];
  yield;
  const goods = buildProps(hand, trait);
  yield;
  const {
    front: stage,
    shot,
    fields,
  } = dominoStage(w, {
    stones: { fine: solid(stone(size, 0.045)), plain: solid(stone(size, 0)) },
    instances: count,
    props: goods,
    table: 420,
  });

  // The pictures of this visit, in an order of its own.
  const order = shuffled(titles, w.rng);
  const album = new Map();
  const ink = u.dye.value.map((c) => {
    const s = c.getRGB({ r: 0, g: 0, b: 0 }, T.SRGBColorSpace);
    return [255 * s.r, 255 * s.g, 255 * s.b];
  });
  // The one that comes next is painted bit by bit while the last one is seen.
  let easel;
  const paint = (n) => {
    const name = order[n % order.length];
    if (easel?.name !== name) {
      const work = (function* () {
        if (!album.has(name)) album.set(name, yield* painting(name, seed + n, brush, ink));
      })();
      easel = { name, work };
    }
    return easel.work;
  };
  const picture = (n) => {
    const name = order[n % order.length];
    if (!album.has(name)) finish(paint(n));
    return album.get(name);
  };
  yield;
  const maps = { poses, kinds, front, rear };
  const strike = new Strike({ models, seed, run, still });
  game = new Game({
    w,
    run,
    hand,
    trait,
    paint,
    picture,
    ...maps,
    omen,
    still,
    seed,
    strike,
  });
  for (const [n, name] of ['unroll', 'home'].entries()) {
    yield* paint(n);
    game.dress(game.planned(name), picture(n));
    yield;
  }
  writing(w, { game, run, from: count, seats, kinds, poses, front, rear, fields });
  w.simulations.push((dt, air) => {
    game.titled = w.inscription.live || w.inscription.due;
    game.step(dt, air);
  });

  const cam = shots({ run, hand, still, trait, pose: () => w.movement.pose });
  w.simulations.push((dt) => cam.step(dt, game));
  w.updates.push((t, fraction) => {
    u.between.value = fraction;
    const beat = mix(game.beats.last, game.beats.now, fraction);
    u.swing.value = 0.36 * Math.sin(Math.PI * beat);
    const { eye, at, fov, focus, aperture, half, center } = cam.read(fraction);
    w.view(eye, at, fov, 1.5);
    w.focus = 0;
    u.lensInfo.value.set(focus, aperture, 0.021, 0);
    shot.at.set(...center);
    shot.half = half;
  });
  air(w, stage, hand);
  dustUp(
    w,
    stage,
    run.find((d) => d.tower),
  );
  // The blow shakes the lamp too, and every shadow on the table trembles.
  const lamp = keyTo.clone();
  w.updates.push(() => {
    const age = u.jolt.value.w;
    const shake = age < 1 && !still ? 0.014 * Math.exp(-5 * age) * Math.sin(34 * age) : 0;
    keyTo.set(lamp.x + 0.6 * shake, lamp.y, lamp.z + shake).normalize();
  });
  return w;
});

class Game {
  constructor(options) {
    Object.assign(this, options);
    this.beats = new Beats();
    this.index = -1;
    this.next = 0.6;
    this.from = 0;
    this.shown = 0;
    this.angle = new Float32Array(fall.field);
    this.struck = new Float32Array(fall.field);
    this.runBeat = -1;
    this.ripple = 0;
    this.slammed = 99;
    this.hit = 99; // Seconds since the tower really struck.
    this.hunt = null;
    this.plans = new Map();
    this.wait = null; // How the field gets ready for a great moment
    this.hits = this.w.foresight.struck;
    this.themes = new Map();
    this.bold = 1; // How far the tower rocks
    this.look = { act: 'hold', shot: 'carpet', u: 0, b: 0 };
  }
  planned(name) {
    if (!this.plans.has(name))
      this.plans.set(
        name,
        plan(name, {
          hand: this.hand,
          phase: 3 * this.trait[3],
          at: [7.5 * this.hand, -ROWS / 2],
        }),
      );
    return this.plans.get(name);
  }
  // Put a picture on the faces that this wave will turn up. Only done while
  // the field stands and those faces cannot be seen from above.
  dress({ side }, bytes) {
    for (let i = 0; i < fall.field; i++) {
      const to = (side[i] < 0 ? this.front : this.rear).image.data;
      for (let j = 0; j < 4; j++) to[4 * i + j] = bytes[4 * i + j];
    }
    this.front.needsUpdate = this.rear.needsUpdate = true;
  }
  step(dt, air) {
    const { beats, omen } = this;
    beats.step(dt, air);
    this.paint(this.shown + 1).next();
    const b = beats.now;
    this.slammed += dt;
    this.hit += dt;
    if (omen.value.x > 0 && !this.hunt) this.hunt = new Hunt(this, b);
    this.foresee(dt, b);
    if (this.hunt) {
      if (omen.value.x <= 0 && this.hunt.over()) {
        this.hunt = null;
        // Go on with a falling wave; everything stands.
        this.index = this.index < 6 ? 9 : 15;
        this.next = Math.ceil(b);
        this.dress(this.planned(script[(this.index + 1) % script.length].plan), this.picture(++this.shown));
      } else this.hunt.step(dt, b, omen.value.y);
    } else {
      // The picture stays while the title behind it is read, and the line waits to run.
      if (this.titled && (this.now?.act === 'hold' || this.coming?.act === 'run'))
        this.next = Math.max(this.next, Math.ceil(b + 1));
      if (b >= this.next && !this.wait) this.advance(b);
      if (this.wait) this.stand(dt);
      else this.wave(b);
    }
    // While the field waits, its rows are drawn softly: the camera sweeps
    // over them, and bright tops between black gaps would flicker.
    const { veil } = this.w.uniforms;
    veil.value += clamp((this.wait ? 1 : 0) - veil.value, -1.2 * dt, 2.5 * dt);
    this.pulse(dt, air);
    this.rest(dt, b);
    this.strike.shake(this.hit, this.w.uniforms.jolt.value);
    this.write();
  }
  advance() {
    const before = script[this.index];
    this.index = (this.index + 1) % script.length;
    const now = (this.now = script[this.index]);
    this.from = this.next;
    const length = this.still ? 1.6 : 1;
    this.next = Math.ceil(this.from + now.beats * length - 0.01);
    this.beatsOf = now.beats * length;
    if (now.act === 'fall') this.plan = this.planned(now.plan);
    // The blow lands when the line has reached the tower (rest). A line that is
    // still lying cannot strike.
    if (now.plan === 'impact') {
      this.slammed = 0;
      this.blow = !this.fallen;
    }
    // The field stands: choose what its hidden side will show next.
    const coming = script[(this.index + 1) % script.length];
    if (before?.act === 'fall') this.prepare = true;
    if (now.act === 'run') this.dress(this.planned('impact'), this.picture(++this.shown));
    this.coming = coming;
  }
  // A great moment is coming. The field gets up and waits for the tower to
  // fall on it. That takes a while, so what is seen too late is left alone.
  foresee(dt, b) {
    const { until, struck, theme } = this.w.foresight;
    const hit = struck !== this.hits;
    this.hits = struck;
    if (this.hunt) this.wait = null;
    else if (hit && this.wait) this.release(b);
    else if (!this.wait && !this.titled && until < horizon && until > 2.2) this.brace(until, theme);
    if (!this.wait) return;
    // A promise that is taken back runs the same way back.
    const { wait } = this;
    wait.left = clamp(until, wait.left - 3 * dt, wait.left + 4 * dt);
    if (wait.left < wait.start || until < horizon || !wait.ready) return;
    // Go on with a falling wave; everything stands.
    this.index = 12;
    this.next = b;
    this.wait = null;
  }
  brace(until, theme) {
    const { themes } = this;
    // The same passage shows the same picture.
    const n = themes.get(theme) ?? ++this.shown;
    if (theme) themes.set(theme, n);
    this.wait = { start: until, left: until, n, age: 0, from: this.runBeat };
  }
  release(b) {
    this.index = 6;
    this.next = b;
    this.wait = null;
    this.advance();
    this.now = { ...this.now, burst: true };
    this.beatsOf = this.still ? 9 : 6.4;
    this.next = b + this.beatsOf;
  }
  // Everybody up, from the tower outward.
  stand(dt) {
    const { angle, struck, wait } = this;
    wait.age += dt;
    let ready = true;
    for (let i = 0; i < fall.field; i++) {
      if (wait.age * 95 > Math.hypot((i % COLS) - 67, Math.floor(i / COLS))) angle[i] *= Math.exp(-dt * 11);
      if (Math.abs(angle[i]) < 0.02) angle[i] = 0;
      else ready = false;
      struck[i] *= 0.8;
    }
    if (ready && !wait.ready) this.dress(this.planned('impact'), this.picture(wait.n));
    wait.ready ||= ready;
  }
  wave(b) {
    const { now, plan, angle, struck } = this;
    if (!now || now.act === 'run' || !plan) {
      if (now) struck.fill(0);
      return;
    }
    const u = clamp((b - this.from) / this.beatsOf);
    let front;
    if (now.act === 'hold') front = plan.length;
    else {
      // The wave surges on every beat.
      const x = u * this.beatsOf;
      let run = clamp((x + 0.085 * Math.sin(TAU * x)) / this.beatsOf);
      if (now.burst) run = 1 - (1 - run) ** 2.6;
      front = plan.length * (now.act === 'fall' ? run : 1 - smooth(-0.15, 1, run));
    }
    if (now.act === 'rise' && u >= 1 && !now.done) front = -1;
    for (let i = 0; i < fall.field; i++) {
      const p = front - plan.touch[i],
        s = plan.side[i];
      const row = Math.floor(i / COLS);
      const fromEnd = s < 0 ? row : ROWS - 1 - row;
      angle[i] = p <= 0 ? 0 : s * (fallen(p) + extra(fromEnd, p));
      struck[i] = now.act !== 'hold' && p > 0 && p < 5 ? 0.2 * Math.exp(-0.9 * p) : 0;
    }
    // Late in the rise everything stands: turn the page.
    if (now.act === 'rise' && front < 0.5 && this.prepare) {
      this.prepare = false;
      if (this.coming.act === 'fall') this.dress(this.planned(this.coming.plan), this.picture(++this.shown));
    }
  }
  // A knock on the table. It runs out in a ring.
  knock(x, z, force) {
    this.w.uniforms.ripples.value[this.ripple++ % 4].set(x, z, 0, force);
  }
  pulse(dt, air) {
    const { value } = this.w.uniforms.ripples;
    for (const r of value) r.z += dt;
    if (air.justBeat && !this.still) {
      const k = this.beats.count++;
      const a = 2.4 * k + 3 * this.trait[1];
      this.knock(34 * Math.cos(a), 18 * Math.sin(a), 0.3 + 0.45 * this.w.meter.response.punch[0]);
    }
  }
  // The line behind the field.
  rest(dt, b) {
    const { run, bold } = this;
    const before = this.runBeat,
      { wait } = this;
    this.bold += clamp((wait ? 1.7 : 1) - bold, -1.2 * dt, 1.2 * dt);
    if (wait) this.blow = false;
    if (this.fallen) {
      // It lies where it fell. It is stood up again only while the camera is
      // on the picture and none of it is in sight (domino-camera.js, 'over').
      if (this.strike.away(this) && this.strike.hidden(this.w.camera)) {
        this.fallen = false;
        this.runBeat = -1;
        solveRun(run, -1);
        if (wait) wait.from = -1;
        else if (this.now?.act === 'run') this.from = b;
      }
    } else if (this.blow) {
      this.runBeat = this.chase(slam, dt);
      if (this.runBeat >= slam) this.fell();
    } else if (wait) this.runBeat = this.chase(runUp((wait.left * horizon) / wait.start, wait.from), dt);
    else if (this.now?.act === 'run' && !this.hunt) this.runBeat = b - this.from;
    // A run that was broken off goes back as it came.
    else if (this.runBeat > 0) this.runBeat = Math.max(-1, Math.min(slam, this.runBeat) - 0.24);
    if (!this.fallen && (before !== this.runBeat || bold !== this.bold))
      solveRun(run, this.runBeat, this.bold);
    const keys = this.w.uniforms.keys.value;
    keys.fill(0);
    const running = !this.fallen && (this.now?.act === 'run' || wait);
    for (const d of run) {
      const t = this.runBeat - d.when;
      d.struck = t > 0 && running ? Math.exp(-1.7 * t) / (d.size * d.tall) : 0;
      if (d.key && t > 0) keys[d.key - 1] = Math.max(keys[d.key - 1], Math.exp(-0.55 * t));
    }
  }
  // The fall travels down the line, however late it was set off: quickly while
  // it is far off, so that each can be seen going near the tower, whose own
  // last beats take their time.
  chase(goal, dt) {
    const t = this.runBeat;
    return Math.min(goal, t + dt * (t < 22 ? 30 : t < 32 ? 9 : 6));
  }
  fell() {
    this.blow = false;
    this.fallen = true;
    this.slammed = 0;
    this.hit = 0;
    this.knock(7.5 * this.hand, -ROWS / 2, 2.4);
    solveRun(this.run, slam, this.bold);
  }
  write() {
    const { data } = this.poses.image;
    for (let i = 0, k = 0; i < fall.field; i++, k += 4) {
      data[k] = data[k + 1];
      data[k + 1] = this.angle[i];
      data[k + 2] = this.struck[i];
    }
    this.run.forEach((d, i) => {
      const k = 4 * (fall.field + i);
      data[k] = data[k + 1];
      data[k + 1] = d.angle - this.strike.rattle(d, this.hit);
      data[k + 2] = d.struck;
    });
    this.poses.needsUpdate = true;
  }
  // Where the action is, for the camera.
  where() {
    const { run } = this;
    let from = run[0];
    for (const d of run) if (d.when <= this.runBeat && d.when >= from.when) from = d;
    const to = run[from.next] ?? from;
    const u = clamp((this.runBeat - from.when) / Math.max(0.01, to.when - from.when));
    return {
      x: mix(from.x, to.x, u),
      y: mix(from.y, to.y, u),
      z: mix(from.z, to.z, u),
    };
  }
}

// Steam over the cup and dust in the light of the lamp.
function air(w, stage, hand) {
  const [x, z] = props.cup;
  const steam = scatter(
    w,
    46,
    /* glsl */ `
    float age=fract(id*.618+.05*swift+.02*clock);
    float a=id*2.4+1.1*sin(.5*clock+id);
    p=vec3(${(x * hand).toFixed(2)},4.8+13.*age,${z}.)+vec3(cos(a),0.,sin(a))*(.8+2.6*age)*(.6+.4*A.x);
    p.x+=1.4*sin(.7*p.y-1.1*clock+A.y)*age;
    size=1.1+2.6*age;
    angle=a;
    paint=vec3(.95,.8,.7);
    alpha=.045*falloff(age)*(1.-age)*(1.+.8*tone.x);
  `,
    {
      glow: true,
      fragment: 'float r=dot(st,st);gl_FragColor=vec4(paint,exp(-r*3.4)*smoothstep(1.,.6,r)*alpha);',
    },
  );
  const dust = scatter(
    w,
    900,
    /* glsl */ `
    float age=fract(id*.618+.012*swift);
    p=vec3(120.*fract(id*.7548)-60.,1.+22.*age,110.*fract(id*.5698)-76.)+vec3(3.*sin(.21*clock+id),0.,3.*A.x);
    size=.05+.07*sq(.5+.5*B.x);
    paint=mix(vec3(1.,.76,.45),dye[1],.2+.2*E.x);
    alpha=falloff(age)*(.12+.3*sq(sin(id+.8*clock)))*(.7+glintHit.z);
  `,
    { points: true },
  );
  stage.add(steam, dust);
}
