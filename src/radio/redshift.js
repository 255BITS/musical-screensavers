// A film strip with a hare in every picture. The lamp goes on and they run; one of them
// stops, sees us, and jumps out of his film. He runs along another strip, then back
// through all the films there are, and in the end it was a matinee for hares.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth, wrap } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { omens } from './dream.js';
import { concourse } from './encounters.js';
import { Skin, spineTexture, unit } from './hide.js';
import { heavens } from './sky.js';
import { backdrop, batch, scatter, sheet, studio } from './stage.js';
import { hare, lines, rig, stations } from './redshift-hare.js';
import {
  bowed,
  coatFragment,
  coatVertex,
  ground,
  houseGLSL,
  pictureGLSL,
  pitch,
  road,
  skinFragment,
  skinVertex,
  stripGLSL,
  voidGLSL,
} from './redshift-glsl.js';

const { abs, cos, exp, floor, max, PI, sin } = Math;
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);
// A hare in a picture, and one that got out.
const small = 0.42,
  large = 0.56,
  lane = 4,
  inside = -0.72;
// Where the others run when they all get out: beside him and behind.
const places = [
  [-5.6, 2.5],
  [-5, 5.6],
  [-10.8, 4.2],
  [5.2, 2.4],
  [-15.6, 2.6],
];

class Hare {
  constructor(w, { skin, coat }) {
    const { put, texture } = spineTexture(stations, lines);
    Object.assign(this, { put, texture });
    const own = (this.own = {
      spine: uniform(texture),
      skull: uniform(new T.Vector3()),
      ahead: uniform(new T.Vector3()),
      over: uniform(new T.Vector3()),
      stand: uniform(new T.Vector4()),
      state: uniform(new T.Vector4()),
      roll: uniform(0),
    });
    const u = { ...w.uniforms, ...own },
      both = { side: T.DoubleSide, forceSinglePass: true };
    this.group = new T.Group();
    this.group.add(
      noCull(skin, shader(u, skinVertex, skinFragment, both), 0),
      noCull(coat, shader(u, coatVertex, coatFragment, both), 1),
    );
    w.scene.add(this.group);
  }
  draw(pose, [x, y, z], free, [film, held, lids, gaze], roll = 0) {
    const { own } = this,
      { skull, fwd, up } = rig(this.put, pose);
    this.texture.needsUpdate = true;
    own.skull.value.set(...skull);
    own.ahead.value.set(...fwd);
    own.over.value.set(...up);
    own.stand.value.set(x, y, z, mix(small, large, free));
    own.state.value.set(film, held, lids, gaze);
    own.roll.value = roll;
  }
}

export const redshift = gradual(function* (models, seed) {
  const w = studio(models, seed, 'redshift', { bloom: 0.12, exposure: 0.95 });
  w.palette([0xffb45e, 0xd8482c, 0x7fb4ff], [0xff9a4a, 0xb8305c, 0x8fd0ff], [0xffd08a, 0xc83a2a, 0x9a9cff]);
  const { design: v, rng, uniforms: u } = w,
    { hall, side } = concourse(v);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  u.reel = uniform(new T.Vector4());
  u.anchor = uniform(new T.Vector4(0, road, 0, 1));
  u.runner = uniform(new T.Vector3());
  // Who throws a shadow: 0 all, 1 only the hare that got out, -1 all but him.
  u.shade = uniform(new T.Vector2());
  const omen = omens(w, {
    rest: 42,
    first: 12,
    rise: 1.4,
    hold: 8,
    fall: 2,
    ready: () => act === 'road' && age < 2.5,
  });
  backdrop(w, voidGLSL(heavens));
  const screen = (o, n, order, material = {}) =>
    sheet(w, 1, n, n === 1 ? 1 : 2, o.vertex, { ...o, order, material: { side: T.DoubleSide, ...material } });
  screen(pictureGLSL, 90, -3);
  screen(stripGLSL(false), 90, -2);
  const way = screen(stripGLSL(true), 120, -1);
  const house = screen(houseGLSL, 1, 3, { transparent: true });
  const parts = yield* hare.steps();
  yield;
  const crowd = audience(w);
  motes(w);
  yield;
  const hero = new Hare(w, parts),
    others = places.map(() => new Hare(w, parts));

  // The picture he lives in. cx: where the camera looks; run: how far the films have run.
  let home = 0,
    film = [3, 1, 0][hall],
    splice = 1e6,
    act = 'pictures',
    age = 0,
    reel = 0,
    phase = 0,
    run = 0,
    beatAge = 9,
    bed = 0,
    from = -2.2 * pitch,
    goal = 0,
    speed = 0,
    hop = 9,
    lamp = 0.4,
    shut = 0,
    out = 0,
    sit = 0,
    turn = 0,
    alive = 0,
    blink = 9,
    wait = 3,
    level = road - 9;
  const at = { x: 0, y: ground, z: inside, roll: 0, cam: -2.2 * pitch };
  const now = () => ({ ...at, phase, run, lamp, shut, sit, turn, alive, level, reel });
  // The camera and what it looks at, both from at.cam.
  const shot = [1.2 * side, 0.35, 12.2, 0, -0.1, -0.4];
  let last = now(),
    lastShot = shot.slice();
  const aims = () => {
    const { pose } = w.movement,
      drift = (still ? 0.3 : 1) * (0.05 * sin(0.31 * w.time) + 0.03 * pose[4]),
      tall = 0.25 * pose[5];
    if (act === 'house' && age > 0.9 && age < 13.4) return [1.6 * side + 10 * drift, 1.7, 16.2, 0, -0.3, 0];
    if (act === 'leap') return [3.4, 1.4 + tall, 14.2, 0.2, -0.9, 1];
    if (act === 'road') {
      // Beside him, then ahead of him, then over his shoulder.
      const angle = mix(0.2, 0.95, smooth(0.3, 4, age)) - 1.3 * smooth(6, 10, age) + drift,
        far = mix(10, 8.4, smooth(0, 3, age)) + 0.7 + 2.6 * out,
        focus = [at.x - at.cam + 0.45, road + 2.05 + 0.7 * (at.y - road), lane];
      return [
        focus[0] + far * sin(angle),
        focus[1] + 1.7 + 1.2 * smooth(6, 9, age) + 0.7 * out + tall,
        focus[2] + far * cos(angle),
        ...focus,
      ];
    }
    return [1.2 * side + 9 * drift, 0.35 + tall, act === 'alive' && age > 3 ? 10.6 : 12.2, 0, -0.1, -0.4];
  };
  const filmAt = (x) => {
    const n = floor(x / pitch + 0.5) - splice;
    return wrap(film + (n < 0 ? 0 : 1 + floor(n * 0.5 + 0.01)), 4);
  };
  const go = (x, to, rate, dt) => x + (to - x) * -Math.expm1(-rate * dt);
  const enter = (next) => {
    act = next;
    age = 0;
  };
  // Which part of the bound picture n shows.
  const frameOf = (n) => wrap(0.1 + n / 12, 1);
  phase = frameOf(home);
  const pace = still ? 0.6 : 1;
  w.simulations.push((dt) => {
    last = now();
    lastShot = shot.slice();
    const { response, drive } = w.meter,
      hit = 0.6 * response.punch[0] + 0.4 * response.punch[3],
      struck = hit - bed > 0.2 && beatAge > 0.36;
    bed += (hit - bed) * -Math.expm1(-3 * dt);
    beatAge = struck ? 0 : beatAge + dt;
    age += dt;
    blink += dt;
    hop += dt;
    if (blink > wait) {
      blink = 0;
      wait = 2 + 2.6 * rng();
    }
    const tempo = (1.5 + 0.35 * drive) * (still ? 0.6 : 1);
    const cx = home * pitch;
    if (act === 'pictures') {
      // Pictures that stand still, one after the other.
      at.cam = mix(from, cx - 0.35, ease(clamp(age / 6.4)));
      if ((age > 3 && struck) || age > 4) {
        lamp = 1.35;
        enter('alive');
        from = at.cam;
      }
    } else if (act === 'alive') {
      at.cam = mix(from, cx - 0.35, ease(clamp(age / 3.4)));
      alive = go(alive, 1, 5, dt);
      // He stops, he has seen us.
      sit = go(sit, age > 3 ? 1 : 0, 6, dt);
      turn = go(turn, age > 3.4 ? 1.12 : 0, 7, dt);
      if ((age > 5.6 && struck) || age > 7) {
        enter('leap');
        phase = 0.86;
        from = at.x;
      }
    } else if (act === 'leap') {
      const k = clamp(age / 1.25);
      sit = go(sit, 0, 9, dt);
      turn = go(turn, 0.25, 6, dt);
      at.x = from + 5.2 * k * k * 1.2;
      at.z = mix(inside, lane, smooth(0, 0.85, k));
      at.y = mix(ground, road + 0.03, k * k) + 1.5 * sin(PI * k);
      at.roll = 0.28 * cos(PI * k);
      at.cam = go(at.cam, at.x, 3.5, dt);
      if (k === 1) {
        enter('road');
        speed = 9.5;
        hop = 9;
      }
    } else if (act === 'road') {
      speed = go(speed, 13 * pace, 1.5, dt);
      turn = go(turn, 0.18 + 0.5 * smooth(3.5, 4, age) * smooth(6.4, 5.9, age), 5, dt);
      // A strong beat sends him higher.
      if (struck && hop > 1.3 && age > 1) hop = 0;
      const k = clamp(hop / 0.85);
      at.y = road + 0.03 + (k < 1 ? 5.6 * k * (1 - k) : 0);
      at.roll = k < 1 ? 0.24 * cos(PI * k) : go(at.roll, 0, 12, dt);
      at.x += speed * dt;
      at.cam = go(at.cam, at.x, 9, dt);
      // Back into a picture, where the next one is right in front of him.
      const there = (at.x + 6.2) / pitch;
      if (age > 11 && hop > 0.85 && omen.value.y < 0 && there - floor(there) < 0.09) {
        enter('dive');
        from = at.x;
        goal = floor(there) * pitch;
        splice = floor(there) + 1;
      }
    } else if (act === 'dive') {
      const k = clamp(age / 1.1);
      at.x = mix(from, goal, k) + 2.4 * k * k * k;
      at.z = mix(lane, inside, smooth(0.25, 1, k));
      at.y = mix(road, ground, smooth(0, 0.7, k)) + 1.35 * sin(PI * k);
      at.roll = 0.3 * cos(PI * k);
      at.cam = go(at.cam, at.x, 5, dt);
      if (k === 1) {
        enter('films');
        speed = 7;
      }
    } else if (act === 'films') {
      speed = go(speed, 8.4 * pace, 2, dt);
      turn = go(turn, 0.12, 4, dt);
      at.roll = go(at.roll, 0, 9, dt);
      at.y = ground;
      at.x += speed * dt;
      at.cam = go(at.cam, at.x + 1.1, 6, dt);
      // Not under water: that would be the next film from end to end.
      const count = film === 1 ? 10.5 : 8.5;
      if (at.x > (splice + count) * pitch) {
        enter('house');
        from = at.x;
        home = floor(at.x / pitch) + 1;
      }
    } else if (act === 'house') {
      // The film holds him in its middle and runs under him instead.
      const k = clamp(age / 1.6);
      at.x = from + (home * pitch - from) * (1 - (1 - k) ** 2);
      at.cam = go(at.cam, home * pitch, 4, dt);
      const ending = age > 11;
      sit = go(sit, ending ? 1 : 0, 5, dt);
      turn = go(turn, ending ? 1.12 : 0.1, 5, dt);
      // Behind the curtain the next film is put in: the one he is in.
      if (age > 6 && splice < 1e6) {
        film = filmAt(home * pitch);
        splice = 1e6;
        alive = 0;
        reel = 0;
      }
      if (age > 14.2) enter('again');
    } else {
      // All the hares are back in their pictures.
      sit = go(sit, 0, 5, dt);
      turn = go(turn, 0.05, 5, dt);
      phase = go(phase, floor(phase) + frameOf(home), 5, dt);
      if (age > 2) {
        from = at.cam;
        home += 3;
        at.x = home * pitch;
        phase = frameOf(home);
        enter('pictures');
      }
    }
    const housed = act === 'house',
      running = act === 'pictures' || act === 'again' ? 0 : 1;
    reel += 1.5 * alive * dt * pace;
    shut = clamp(shut + dt * (housed && age > 0.9 && age < 13.4 ? 0.55 : -0.5));
    lamp = go(lamp, act === 'pictures' ? 0.62 : 1, 2.5, dt);
    level = go(level, act === 'leap' || act === 'road' ? road : road - 11, act === 'leap' ? 6 : 2.4, dt);
    const aloft = act === 'leap' || act === 'dive' || (act === 'road' && hop < 0.85);
    // In the air he hangs stretched for a moment.
    if (!aloft) phase = (phase + dt * tempo * running * (1 - sit) * (act === 'alive' ? alive : 1)) % 1;
    else {
      const k = act === 'road' ? hop / 0.85 : age / 1.2;
      phase = go(phase, 0.9 + 0.22 * k, 12, dt);
    }
    const flows = housed ? 7.4 * (1 - sit) : act === 'alive' ? 7.4 * alive : act === 'pictures' ? 0 : 1.2;
    run += flows * dt * pace;
    out = omen.value.x;
    const rate = act === 'road' ? 2.4 : act === 'house' ? 1.5 : 2.6;
    aims().forEach((x, i) => (shot[i] = go(shot[i], x, rate, dt)));
  });
  w.updates.push((_, fraction) => {
    const s = now();
    for (const key in s)
      s[key] =
        key === 'phase'
          ? wrap(last.phase + (wrap(s.phase - last.phase + 0.5, 1) - 0.5) * fraction, 1)
          : mix(last[key], s[key], fraction);
    const time = w.time,
      { pose } = w.movement,
      held = s.z < 0.4 ? 1 : 0,
      wind = sin(9 * time) * 0.6 + sin(5.3 * time) * 0.4;
    const lids = blink < 0.16 ? 0 : 1;
    u.reel.value.set(film, splice, s.run, s.lamp);
    u.anchor.value.set(s.cam, s.level, ease(s.shut), 1);
    u.runner.value.set(s.x, s.y, s.z);
    const film_ = act === 'films' || act === 'house' || act === 'again' || (act === 'dive' && held);
    u.shade.value.set(act === 'pictures' || act === 'alive' ? 0 : film_ ? 1 : -1, home);
    const speeds = act === 'road' || act === 'leap' || act === 'dive' ? 1 : 0.55 * s.alive;
    hero.draw(
      {
        phase: s.phase,
        sit: s.sit,
        turn: s.turn,
        ears: mix(0.12 + 0.95 * speeds, 0.03 + 0.05 * sin(1.7 * time), s.sit),
        flap: speeds * wind * (1 - s.sit) + 0.25 * sin(20 * beatAge) * exp(-5 * beatAge),
      },
      [s.x, s.y, s.z],
      smooth(inside, lane, s.z),
      [filmAt(s.x), held, lids, 0.4 * s.sit],
      s.roll,
    );
    // The hares of the pictures around us, each of them a little further on. Beyond
    // the picture that he left there are no others.
    const { y: herd } = omen.value,
      middle = floor(s.cam / pitch + 0.5),
      inFilm = act === 'pictures' || act === 'alive' || act === 'leap' || act === 'road',
      loaded = act === 'again' || (act === 'house' && age > 6);
    others.forEach((one, i) => {
      const [dx, z] = places[i],
        k = ease(clamp((herd - 0.25 * i - 0.1) / 1.1)),
        gone = ease(clamp((herd - 9.4 - 0.12 * i) / 1.6)),
        free = herd >= 0;
      if (!free || one.n === undefined) {
        one.n = middle + wrap(i - middle + 2, 5) - 2;
        if (free && (one.n === home || one.n > home + 2)) one.n -= 5;
      }
      const { n } = one,
        x = n * pitch;
      one.group.visible = (loaded || (inFilm && n <= home + 2)) && n !== home && gone < 1;
      if (!one.group.visible) return;
      const [y1, z1] = bowed(x, s.cam);
      one.draw(
        {
          phase: wrap(frameOf(n) + (k > 0 ? 1.75 * time : floor(12 * s.reel) / 12), 1),
          sit: 0,
          turn: 0.05 + 0.15 * k,
          ears: 0.12 + 0.95 * max(k, 0.55 * s.alive),
          flap: wind * max(k, 0.4 * s.alive),
        },
        [
          mix(x, s.x + dx, k),
          mix(ground + y1, road + 0.03, k) + 2.2 * sin(PI * k) - 14 * gone * gone + 3 * gone,
          mix(inside + z1, z, k) + 8 * gone,
        ],
        k,
        [filmAt(x), k > 0.4 ? 0 : 1, 1, 0],
      );
    });
    house.visible = crowd.visible = s.shut > 0;
    way.visible = s.level > road - 9;
    const [x, y, z, ...aim] = shot.map((to, i) => mix(lastShot[i], to, fraction)),
      shake = still ? 0 : 0.03 * w.meter.response.punch[0];
    w.view([s.cam + x, y + shake, z], [s.cam + aim[0], aim[1], aim[2]], 40 + 1.2 * pose[6], 1.4);
  });
  // The bones are textures, which nobody else gives back.
  const { dispose } = w;
  w.dispose = () => {
    for (const { texture } of [hero, ...others]) texture.dispose();
    dispose?.call(w);
  };
  return w;
});

// The house is full. They are hares, as far as one can see from behind.
function audience(w) {
  const s = new Skin();
  const joint = (k) => [k, 0, 0, 0];
  s.ball([0, 0, 0], 0.36, 16, 20, joint(0), [0, 0, 0, 0]);
  for (const x of [-1, 1])
    s.grid(12, 12, (u, v) => {
      const a = v * 2 * PI,
        r = 0.115 * Math.pow(sin(PI * (0.12 + 0.88 * Math.pow(u, 0.8))), 0.6) + 0.002;
      return {
        p: [x * (0.15 + 0.17 * u) + r * cos(a), 0.3 + 1.02 * u, 0.45 * r * sin(a)],
        n: unit([cos(a), 0.1, 2 * sin(a)]),
        joint: [x < 0 ? 1 : 2, u, 0, 0],
        paint: [0, 0, 0, 0],
      };
    });
  s.ball([0, -1, 0.05], 0.58, 12, 18, joint(0), [0, 0, 0, 0]);
  // The back of the seat.
  s.grid(14, 10, (u, v) => {
    const x = (u - 0.5) * 1.34,
      top = -0.3 - 0.35 * abs(u * 2 - 1) ** 4;
    return {
      p: [x, mix(-3, top, v), 0.68 + 0.1 * cos(x * 2)],
      n: unit([x * 0.4, v > 0.9 ? 1 : 0, 1]),
      joint: joint(3),
      paint: [0, 0, 0, 0],
    };
  });
  return batch(
    w,
    s.bake(),
    44,
    /* glsl */ `
    float row=floor(id/11.),seat=mod(id,11.)-5.+.5*mod(row,2.);
    float own=hash21(vec2(id,salt));
    part=joint.x;
    // An ear turns, a head leans over to a neighbor, all of them bob to the beat.
    float bob=.07*beat(idx)+.05*mass.x;
    float lean_=.13*sin(.5*clock+6.*own)+.1*B.x;
    if(part>.5&&part<2.5){
      float s=part>1.5?1.:-1.,k=joint.y*joint.y;
      p.z+=k*(.22*A.x+.5*max(0.,punch.w-.25)*step(.5,own));
      p.x+=s*k*(.12+.25*own-.2*C.x);
      p.y-=k*.5*step(.86,own)*step(1.5,part);
      p.x+=k*.35*step(.86,own)*step(1.5,part);
    }
    if(part<2.5){p.y+=bob;p.xy=turn(lean_)*p.xy;p*=.88+.24*own;}
    n=normal;
    float z=3.9+2.2*row;
    p+=vec3(anchor.x+seat*1.72+.12*(own-.5),-2.9+.42*row,z);
    paint=vec3(own,row,0.);
  `,
    {
      code: 'uniform vec4 anchor;attribute vec4 joint;varying vec3 n;varying float part;',
      fragmentCode: 'uniform vec4 anchor,reel;varying vec3 n;varying float part;',
      order: 2,
      material: { side: T.DoubleSide },
      fragment: /* glsl */ `
      vec3 N=normalize(n),v=normalize(cameraPosition-at);
      vec3 L=vec3(anchor.x,.2,0.)-at;
      float d=length(L);L/=d;
      vec3 lamp=(reel.x<.5?vec3(1.):mix(vec3(1.,.78,.55),dye[2],.25))*reel.w*(.9+.3*lightLevel.y);
      vec3 base=part>2.5?vec3(.16,.012,.02):mix(vec3(.13,.07,.035),vec3(.2,.17,.15),step(.6,paint.x));
      float comb=.6+.8*noise(vec2(atan(N.x,N.z)*26.,N.y*5.+paint.x*40.));
      float edge=pow(1.-abs(dot(N,v)),3.)*(part>.5?1.:comb);
      vec3 c=base*(.045+.9*sat(dot(N,L))*7./d*lamp);
      c+=edge*sat(.35+dot(N,L))*lamp*vec3(.83,.69,.58)*(part>2.5?.22:1.)*8.5/d;
      // The fur on top of a head.
      if(part<.5)c+=base*lamp*comb*pow(sat(N.y),2.)*9./d;
      // Light comes through their ears.
      if(part>.5&&part<2.5)c+=vec3(.62,.2,.12)*lamp*(1.-edge)*1.1/d;
      gl_FragColor=vec4(c,1.);`,
    },
  );
}
// Dust in the light between the strips and us.
function motes(w) {
  scatter(
    w,
    900,
    /* glsl */ `
    vec3 q=vec3(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)));
    p.x=anchor.x+mod(q.x*44.-anchor.x+.5*A.x+.3*clock*(q.y-.3),44.)-22.;
    p.y=(q.y-.45)*13.+.5*C.y+.3*sin(.4*clock+id);
    p.z=1.+13.*q.z+.4*E.x;
    size=.012+.03*q.y*q.y;
    // Blue comes, red goes.
    paint=mix(vec3(1.4,.45,.25),vec3(.5,.8,1.5),smoothstep(-9.,9.,p.x-anchor.x+3.*D.x));
    alpha=(.12+.5*q.x*q.x)*shimmer(pluck[idx%12])*smoothstep(1.,4.,distance(p,cameraPosition));
  `,
    { points: true, code: 'uniform vec4 anchor;', order: 6 },
  );
}
