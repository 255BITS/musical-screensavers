import * as T from 'three';
import { studio, backdrop, scatter, linePerch } from '../stage.js';
import { omens } from '../dream.js';
import { clamp, mix, shuffled, smooth } from '../../random.js';
import { color, uniform } from '../../world.js';
import { Cartoon, cartoonMap, COLS, WOVEN } from './loom-cartoon.js';
import { curveMap, DENSITY, HALF, onLoom, Record, weaveGLSL } from './loom-weave.js';
import { cloth, frame, harness, warp } from './loom-works.js';
import { away, country, flight, heavensGLSL, journey } from './loom-flight.js';
import { Troupe } from './loom-troupe.js';
import { gradual } from '../../gradual.js';

// silk, shade, pale, gold, line, two dyes, deep, leaf, lime / the ground from
// quiet to loud / the light in the window
const sets = [
  {
    silks: [
      '#fff1d6',
      '#aeb2d0',
      '#ffd0a0',
      '#ffbf3f',
      '#0d0a2c',
      '#e5482f',
      '#159c8c',
      '#182a74',
      '#1b7146',
      '#93b844',
    ],
    ground: ['#11163f', '#1b2768', '#284391', '#3f6fb0'],
    dawn: 0xffb066,
  },
  {
    silks: [
      '#fff0d4',
      '#c9aeb4',
      '#ffcf9d',
      '#ffc048',
      '#230611',
      '#1f7fae',
      '#e9843a',
      '#1d2b5e',
      '#2c6a4e',
      '#a3ac45',
    ],
    ground: ['#4c0a1c', '#6d1022', '#8f1f2a', '#b8433a'],
    dawn: 0xffc27a,
  },
  {
    silks: [
      '#fbf3dc',
      '#a9c0b8',
      '#ffc9b0',
      '#ffc247',
      '#04201d',
      '#ef5a3c',
      '#f0a7a0',
      '#0c4a52',
      '#2f8f5b',
      '#b4c95a',
    ],
    ground: ['#052a2c', '#083f40', '#0f5c56', '#2b8375'],
    dawn: 0xffd08a,
  },
  {
    silks: [
      '#fff0dc',
      '#c0abd6',
      '#ffc4a8',
      '#ffb94a',
      '#180726',
      '#ff6f4f',
      '#25a5a5',
      '#40186b',
      '#27705c',
      '#a8b74f',
    ],
    ground: ['#24093f', '#3a1259', '#5a2078', '#8a3d93'],
    dawn: 0xffa07a,
  },
];
const names = ['silk', 'shade', 'pale', 'gold', 'line', 'a', 'b', 'deep', 'leaf', 'lime'];
const bytes = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const { sin, cos, PI } = Math;
const pick = 2; // rows laid by one pass of the shuttle

export const loom = gradual(function* (models, seed) {
  const w = studio(models, seed, 'loom', { bloom: 0.12, exposure: 1.02 });
  const { rng, design, uniforms: u } = w;
  const hues = sets.map(({ silks }) => [silks[7], silks[6], silks[5]].map((c) => parseInt(c.slice(1), 16)));
  const set = sets[hues.indexOf(w.palette(...hues))];
  const inks = Object.fromEntries(names.map((name, i) => [name, set.silks[i]]));
  const order = shuffled(['meadow', 'sea', 'night'], rng);
  const troupe = new Troupe(order, design, rng);
  const cartoon = new Cartoon(w, inks, order),
    drawing = cartoonMap(cartoon.canvas);
  let laid = 318,
    head = laid;
  const record = new Record(seed, {
    ground: set.ground.map(bytes),
    strip: [set.ground[0], set.ground[2], inks.b, inks.a, inks.gold, inks.silk].map(bytes),
    gold: bytes(inks.gold),
  });
  yield;
  record.remember(laid + pick, [...w.sample(0), ...w.sample(1)]);

  const linear = (hex) => {
    const c = bytes(hex).map((v) => v / 255);
    return new T.Vector3(...c.map((v) => v * v * (0.32 + 0.68 * v)));
  };
  const sunX = 2.2 * clamp(design[2], -1, 1);
  const side = curveMap(),
    touch = Array.from({ length: 8 }, () => new T.Vector4(0, 99, 0, 0));
  Object.assign(u, {
    cartoon: uniform(drawing),
    dyes: uniform(record.map),
    side: uniform(side),
    loomAt: uniform(new T.Vector4(head, laid, laid - WOVEN, 0)),
    pass: uniform(new T.Vector4(HALF + 1, 1, 0, 2)),
    silk: uniform(linear(inks.silk)),
    goldInk: uniform(linear(inks.gold)),
    dawn: uniform(color(set.dawn)),
    lamp: uniform(new T.Vector3(-5, 7, 8)),
    undone: uniform(new T.Vector4()),
    window_: uniform(new T.Vector3(sunX, 6.3, -11)),
    touch: uniform(touch),
    sky_: uniform(0),
    trip: uniform(new T.Vector4()),
    carpet: uniform(new T.Vector3()),
    gone: uniform(0),
    coats: uniform(
      ['leaf', 'deep', 'lime', 'b', 'a', 'gold', 'deep', 'pale'].map((name) => linear(inks[name])),
    ),
    bobbin: uniform(new T.Vector3(1, 1, 1)),
  });
  const omen = omens(w, { rest: 44, first: 12, ...away });

  yield;
  room(w);
  cloth(w, flight);
  const works = frame(w);
  const workshop = [works.all, ...harness(w), ...warp(w)];
  const land = country(w);
  dust(w);

  // The weaver works on the beat: comb, new shed, shuttle.
  const quick = still?.matches ? 0.6 : 1;
  let beatAge = 9,
    way = 1,
    fresh = false,
    bed = 0,
    beats = 0,
    loose = false,
    sped = 0,
    turned = 0,
    rolled = 9,
    comb = 2,
    since = 0,
    drawn = -1,
    painted = false,
    shown = 0,
    lead = null,
    asked = 0,
    // Before a great moment the cloth is unpicked down to bare strings; on the
    // stroke it is whole again, with one great picture in it.
    undone = 0,
    undid = 0,
    tight = 0,
    tightened = 0,
    // The last two seconds: the strings are pulled to the edge of breaking.
    strain = 0,
    strained = 0,
    // How far the eye has turned to the face of the cloth.
    face = 0,
    faced = 0,
    held = null,
    after = Infinity,
    hits = w.foresight.struck;
  const creatures = ['meadow', 'night', 'sea'];
  const toward = (v, to, rate, dt) => v + (to - v) * -Math.expm1(-rate * dt);
  // See src/radio/foresight.js.
  const foresee = (dt, flying) => {
    const f = w.foresight,
      { until } = f,
      [ebb, still] = f.pause;
    const struck = f.struck !== hits;
    hits = f.struck;
    after += dt;
    if (struck && held && !flying) {
      held = null;
      after = 0;
    } else if (until < 5 && !flying && (held || until > 1.8)) {
      held ||= {};
      held.kind = creatures[f.pick('loom', 3)];
      held.grand = f.grand;
      held.more = Math.min(3, f.times);
    } else {
      // Withdrawn: its picture is taken back while it is still out of sight.
      if (held && cartoon.feast?.of === held) cartoon.feast = null;
      held = null;
    }
    undid = undone;
    // Whole again within the stroke; a withdrawn promise reweaves gently.
    if (after < 1) undone = Math.max(0, undone - 7 * dt);
    else undone = toward(undone, held ? smooth(0, 0.82, 1 - until / 5) : 0, held ? 6 : 2.5, dt);
    if (undone < 0.001) undone = 0;
    // Then the bare strings are drawn tight; a silence stops them where they are.
    tightened = tight;
    if (!(held && still > 0.5)) tight = toward(tight, held ? smooth(0.55, 1, 1 - until / 5) : 0, held ? 8 : 3, dt);
    strained = strain;
    if (!(held && still > 0.5)) {
      const push = held ? clamp((2 - until) / 1.95) ** 1.6 : 0;
      strain = toward(strain, push, push > strain ? 14 : 6, dt);
      if (strain < 0.001) strain = 0;
    }
    // The picture is changed while nobody can see the cloth.
    if (held && undone > 0.86 && cartoon.feast?.of !== held) {
      const { kind, grand, more } = held,
        top = Math.floor(head) + 2;
      cartoon.feast = { of: held, kind, grand, more, top, bottom: top - 322, cut: top };
    }
    const { feast } = cartoon;
    if (feast) {
      // Later the old picture is woven back over it, from the top down.
      if (!held && after < 9) feast.cut = feast.top - Math.round(324 * smooth(5.4, 7.4, after));
      if (flying || feast.cut <= feast.bottom) cartoon.feast = null;
    }
    faced = face;
    face = toward(face, held || after < 6 ? 1 : 0, 1.8, dt);
    if (face < 0.001) face = 0;
    return Math.max(ebb, still);
  };
  w.simulations.push((dt, air) => {
    const { punch, emphasis } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1],
      peak = hit - bed;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    beatAge += dt * quick;
    const flying = omen.value.y >= 0;
    if (flying && !loose) {
      // The warp lets go, and rings.
      for (let i = 0; i < 8; i++) troupe.touch(COLS * (0.1 + 0.115 * i), 0, 1.3);
      troupe.asked = false;
    }
    loose = flying;
    // The weaver holds still while the cloth is unpicked, and in a silence.
    const waits = foresee(dt, flying) > 0.5 || undone > 0.05;
    const late = beatAge > (air.level > 0.03 ? 0.78 : 1.3);
    if (!flying && !waits && ((air.justBeat && beatAge > 0.42) || late)) {
      beatAge = 0;
      fresh = true;
      beats++;
    }
    if (fresh && beatAge >= 0.09) {
      // The comb strikes: these rows are cloth now.
      fresh = false;
      for (let i = 1; i <= pick; i++)
        record.lay(
          laid + pick + i,
          w.meter.resonance,
          beats % 4 === 0 && i === 1,
          clamp(1.3 * w.meter.drive),
        );
      laid += pick;
      way = -way;
    }
    head += (laid - 0.4 - head) * -Math.expm1(-dt * 5);
    const energy = clamp(w.meter.drive * 1.2);
    since += flying ? 0 : dt;
    sped += dt * (7.5 + 6 * energy);
    // Now and then it rolls right over and shows the wrong side of the weave.
    rolled += dt;
    const { y: age } = omen.value;
    if (age > 7 && age < 11.5 && rolled > 5 && peak > 0.12 && !still?.matches) rolled = 0;
    turned = smooth(0, 2.6, rolled) * 2 * PI;
    if (since > 13 && (peak > 0.3 || emphasis > 0.9 || since > 19) && asked < 1 && w.foresight.until > 12) {
      // Nobody leaves the cloth of their own accord when it is about to be unpicked.
      troupe.ask();
      asked = 1;
    }
    lead = troupe.step(dt, head, energy, still?.matches);
    if (asked && lead.act === 'down') {
      asked = 0;
      since = 0;
    }
    cartoon.prepare();
  });

  const shots = {
    // Close to the comb, looking along the row that is being laid.
    thread: (t) => {
      const x = u.window_.value.x - 1.9 + 0.16 * t;
      return [onLoom(x - 0.3, -0.6, 1.4 + 0.05 * t), onLoom(x + 0.5, 0.3, 0.1), 44];
    },
    wide: (t) => [[1.5 * sin(0.11 * t + design[5]), 1.5 + 0.35 * cos(0.13 * t), 13.4], [0, 0.15, -0.6], 41],
    // Next to whoever is in the picture.
    close: (t) => {
      const [x, y, z] = place(lead);
      return [[x * 0.75 + 0.9 * sin(0.2 * t), y + 0.55, z + 4.6], [x * 0.85, y, z], 40];
    },
    harp: (t) => {
      const [x] = place(lead);
      return [[x * 0.7 + 1.5 * cos(0.12 * t + 2 * design[6]), 3.4, 4.7], [x * 0.8, 1.8, -0.9], 42];
    },
    // Along the cloth, where every thread shows its back to the light.
    along: (t) => [onLoom(-5.2 + 0.1 * t, -2.9, 1.15), onLoom(0.4, -1.9, 0), 42],
  };
  const place = ({ x, y }) =>
    onLoom((clamp(x, 100, COLS - 100) - COLS / 2) / DENSITY, clamp((y - head) / DENSITY, -5, 2.6));
  let shot = 'thread',
    before = 'thread',
    cut = -9,
    began = 0,
    turn = 0;
  const go = (name, t, long = 4.2) => {
    before = shot;
    shot = name;
    cut = t;
    began = long;
  };
  const program = ['wide', 'close', 'along', 'wide', 'close', 'thread'];
  let until = 5.2;
  // While the cloth hides everything the lamp is next to the eye.
  const shine = (...lamp) => {
    const near = u.trip.value.x * (1 - u.trip.value.y),
      { x, y, z } = w.camera.position;
    const eye = [x - 2, y + 2.4, z + 0.5];
    u.lamp.value.set(...lamp.map((c, i) => mix(c, eye[i], near)));
  };
  w.updates.push((t, fraction) => {
    const v = w.movement.pose;
    // Shuttle and comb between two ticks.
    const age = beatAge + fraction / 30;
    const strike = age < 0.09 ? smooth(0, 0.09, age) : 1 - smooth(0.11, 0.34, age);
    comb = mix(2.05, 0.06, strike);
    const run = clamp((age - 0.15) / 0.3);
    const far = HALF + 1.05;
    // way points where the shuttle goes. Before the strike it still lies there.
    const x =
      fresh || age < 0.09 ? way * far : mix(-way * far, way * far, run + 0.08 * sin(2 * PI * run) * -1);
    u.pass.value.set(x, way, fresh ? smooth(0, 0.09, age) : 0, comb);
    u.loomAt.value.set(head, laid, shown, 0);
    const pull = mix(strained, strain, fraction),
      hum = w.foresight.calm ? 0 : 1.7 * pull * pull * sin(47 * w.time);
    u.undone.value.set(mix(undid, undone, fraction), mix(tightened, tight, fraction), pull, hum);
    const reed = onLoom(0, comb, 0.1);
    works.reed.position.set(...reed);
    works.reed.rotation.x = 0.7 - 0.3 * (1 - strike);
    const at = onLoom(x, 0.52, 0.06);
    works.shuttle.position.set(...at);
    works.shuttle.rotation.set(0.75, 0, 0);
    const dye = 4 * (COLS * ((laid + pick) % 512) + COLS / 2 + 40),
      d = record.data;
    u.bobbin.value.set(...[0, 1, 2].map((i) => (d[dye + i] / 255) ** 2 * 1.4 + 0.02));
    touch.forEach((o, i) => {
      const from = troupe.touches[i];
      if (from) o.set((from[0] - COLS / 2) / DENSITY, from[1], from[2], 0);
    });

    // Painting takes one frame and the upload the next, so that neither is late.
    if (painted) {
      painted = false;
      drawing.needsUpdate = true;
      shown = cartoon.base;
    } else if (t - drawn > 1 / 17 || t < drawn) {
      const first = drawn < 0;
      drawn = t;
      const live = [...troupe.beasts.values()].filter((o) => o.kind !== 'sea' || o.spine);
      cartoon.draw(head, t, 0.9 * t + 0.5 * w.movement.travel, live);
      if (first) {
        drawing.needsUpdate = true;
        shown = cartoon.base;
      } else {
        cartoon.settle();
        painted = true;
      }
    }
    u.loomAt.value.z = shown;

    const { gone, lift, soar } = journey(omen.value.y);
    u.sky_.value = +gone;
    land.geometry.setDrawRange(0, gone ? Infinity : 0);
    for (const mesh of workshop) mesh.visible = !gone && lift < 0.85;
    u.trip.value.set(lift, soar, t, omen.value.z % 2 ? turned : -turned);
    u.gone.value = sped;
    u.carpet.value.set(2.2 * sin(0.5 * t), 1.9 + 0.5 * sin(0.83 * t), 0);
    if (lift > 0 && shot !== 'wide') {
      go('wide', t, 1.8);
      until = t + 26;
    }

    // The whole cloth has to be seen while it is unpicked and afterwards.
    if ((held || after < 6) && !gone) {
      if (shot !== 'wide') go('wide', t, 2.2);
      until = Math.max(until, t + 3);
    } else if (lead?.act === 'leap' && shot !== 'harp') go('harp', t, 1.5);
    else if (shot === 'harp' && (lead?.act === 'home' || (lead?.act === 'down' && lead.age > 0.3))) {
      go('close', t, 2.2);
      until = t + 7;
    } else if (shot !== 'harp' && t > until) {
      go(program[turn++ % program.length], t, turn === 1 ? 5.5 : 4.4);
      until = t + 9 + 2 * v[3];
    }
    const k = smooth(0, 1, clamp((t - cut) / began));
    const a = shots[before](t),
      b = shots[shot](t);
    const blend = (i) => a[i].map((v, j) => mix(v, b[i][j], k));
    if (gone) {
      const c = u.carpet.value,
        q = 0.32 * t + design[8];
      w.view([c.x + 5 * sin(q), 7 + 1.4 * cos(0.7 * q), 15.2], [c.x * 0.8, 3.1, -5], 42, 1.5);
      w.aperture = 0;
      u.window_.value.set(-14 + 5 * design[2], 11.5, -75);
      shine(-9, 16, 9);
      return;
    }
    u.window_.value.set(sunX, 6.3, -11);
    const eye = blend(0);
    eye[0] += 0.12 * v[4];
    eye[1] += 0.08 * v[5];
    const aim = blend(1),
      down = mix(faced, face, fraction);
    eye[1] -= 0.5 * down;
    aim[1] -= 1.15 * down;
    w.view(eye, aim, mix(a[2], b[2], k), 1.45);
    // Close to the comb the lens is wide open.
    const near = (shot === 'thread' ? k : 0) + (before === 'thread' ? 1 - k : 0);
    w.aperture = 3.4 * near;
    w.focus = mix(w.focus, Math.hypot(...onLoom(eye[0], 0, 0).map((c, i) => c - eye[i])) * 1.06, near);
    shine(-4.5 + 3 * sin(0.17 * t + design[7]), 6.5 + 0.8 * v[6], 8.5);
  });
  const { dispose } = w;
  w.dispose = () => {
    for (const map of [drawing, record.map, side]) map.dispose();
    dispose?.call(w);
  };
  w.hero = () => {
    const [x, y, z] = lead ? place(lead) : [0, 0, 0];
    return { at: [x, y, z], radius: 2, turn: 0 };
  };
  w.perch = linePerch(onLoom(-4.6, -0.3, 0.06), onLoom(4.6, -0.3, 0.06), [0, 1, 0]);
  return w;
});

// The workshop: one great window, and silk on shelves in the dark.
function room(w) {
  backdrop(
    w,
    /* glsl */ `
    ${weaveGLSL}
    uniform vec3 coats[8];
    ${heavensGLSL}
    float pane(vec2 p){
      vec2 q=vec2(abs(p.x),p.y);
      return q.y>-.6?length(q-vec2(0.,-.6))-4.4:max(q.x-4.4,-6.8-q.y);
    }
    vec3 sky(vec3 ray,vec2 xy){
      if(sky_>.5)return heavens(ray,xy);
      float t=(window_.z-cameraPosition.z)/min(ray.z,-.02);
      vec3 p=cameraPosition+ray*t;
      vec2 q=p.xy-window_.xy;
      float d=pane(q);
      vec4 grain=fieldAt(neuralA,field1,16,q*.35+salt);
      // Outside it is morning. The panes are old glass, stained by the scene.
      vec2 side_=vec2(abs(q.x)-1.45,mod(q.y+4.8,2.)-1.);
      float tint=hash21(floor(vec2(q.x/2.9+.5,(q.y+5.8)/2.))*3.+floor(salt));
      vec3 c=mix(dawn*vec3(1.1,.62,.36),dawn*vec3(.5,.62,1.05),smoothstep(-3.,5.,q.y+.6*grain.x));
      c*=.62*mix(vec3(1.),.12+1.9*ramp(tint+.2*grain.z),.8);
      float sun=length(q-vec2(-.6,-1.2));
      c+=dawn*(3.2*smoothstep(.95,.6,sun)+1.1*exp(-1.1*sun));
      float bars=min(abs(side_.x),abs(side_.y)*1.2);
      c*=mix(.1,1.,smoothstep(.02,.2,bars));
      vec3 wall=vec3(.018,.012,.016)+dawn*.13*exp(-max(d,0.)*.62);
      // Cones of dyed silk along the wall.
      vec2 cell=vec2(q.x*1.35,q.y*1.05),id=floor(cell),f=fract(cell)-.5;
      float h=hash21(id+floor(salt));
      vec3 dye_=ramp(h*1.3-.1);
      float cone=smoothstep(.36,.16,length(f*vec2(1.+.4*f.y,.86)));
      wall+=dye_*cone*(.04+.22*exp(-max(d,0.)*.5))*(.7+.8*lightBand(int(h*12.)));
      wall*=mix(1.,.3,smoothstep(.42,.5,abs(f.y+.02)));
      c=mix(c,wall,smoothstep(-.18,.2,d));
      // Rays through the dust.
      vec2 e=q-vec2(-.6,-1.2);
      float a=atan(e.y,e.x);
      float shafts=.5+.5*sin(a*9.+2.*noise(vec2(a*3.,.1*swift))+.3*swift);
      c+=dawn*.12*shafts*exp(-.17*length(e))*(.8+.5*lightLevel.x);
      return c*.78;
    }
  `,
  );
}

// Lint and gold dust in the light.
function dust(w) {
  scatter(
    w,
    420,
    /* glsl */ `
    float k=fract(id*.61803+.013*swift*(1.+.5*B.x));
    p=vec3((fract(id*.7548)-.5)*17.+.6*A.x*sin(.3*swift+id),mix(-4.,7.,k)+.4*A.y,mix(-6.,5.5,fract(id*.5698)));
    size=.012+.02*sq(fract(id*.317));
    paint=mix(vec3(1.,.72,.42),dye[2],.3*E.x+.2);
    alpha=(.16+.5*glintHit.z)*sin(pi*k)*(.6+.4*sin(id+swift));
  `,
    { points: true, order: 9 },
  );
}
