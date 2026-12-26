// Successive poses of a bounding hare on one continuous strip of film.
// Only the frame at the lamp is fully lit. Its neighbours echo the stride.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, wrap } from '../random.js';
import { noCull, shader, uniform } from '../world.js';
import { concourse } from './encounters.js';
import { spineTexture } from './hide.js';
import { scatter, sheet, studio } from './stage.js';
import { booth } from './redshift-booth.js';
import { bound, hare, lines, rig, stations } from './redshift-hare.js';
import { lights } from './redshift-worlds.js';
import { ground, inside, orders, pitch } from './redshift-plan.js';
import {
  bowed,
  coatFragment,
  coatVertex,
  pictureGLSL,
  skinFragment,
  skinVertex,
  stripGLSL,
} from './redshift-glsl.js';

const scale = 0.42;

class Hare {
  constructor(w, skin, coat) {
    const { put, texture } = spineTexture(stations, lines);
    Object.assign(this, { put, texture });
    const own = (this.own = {
      spine: uniform(texture),
      skull: uniform(new T.Vector3()),
      ahead: uniform(new T.Vector3()),
      over: uniform(new T.Vector3()),
      stand: uniform(new T.Vector4()),
      state: uniform(new T.Vector4()),
      glow: uniform(new T.Vector3(1, 0.8, 0.6)),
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
  draw(pose, [x, y, z], film, light) {
    const { own } = this,
      { skull, fwd, up } = rig(this.put, pose);
    this.texture.needsUpdate = true;
    own.skull.value.set(...skull);
    own.ahead.value.set(...fwd);
    own.over.value.set(...up);
    own.stand.value.set(x, y, z, scale);
    own.state.value.set(film, 1, 1, 0);
    own.glow.value.set(...light);
  }
}

export const redshift = gradual(function* (models, seed) {
  const w = studio(models, seed, 'redshift', { bloom: 0.13, exposure: 0.97 });
  w.palette([0xffb45e, 0xd8482c, 0x7fb4ff], [0xff9a4a, 0xb8305c, 0x8fd0ff], [0xffd08a, 0xc83a2a, 0x9a9cff]);
  const { design: v, uniforms: u } = w,
    { hall, side } = concourse(v);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const films = orders[hall];
  u.reel = uniform(new T.Vector4(0, 0, 0, 1));
  u.anchor = uniform(new T.Vector4(0, 0, 0, 1));
  u.order = uniform(films);
  u.lights = uniform(lights.map((c) => new T.Vector3(...c)));
  u.scope = uniform(new T.Vector2());
  booth(w);
  for (const [layer, order] of [[pictureGLSL, -3], [stripGLSL(false), -2]]) {
    sheet(w, 1, 90, 2, layer.vertex, { ...layer, order, material: { side: T.DoubleSide } });
  }
  yield;
  const parts = yield* hare.steps();
  yield;
  motes(w);
  // Recycle only offscreen poses. A frame retains its own actor and phase
  // while it crosses the gate, including the instant the next frame arrives.
  const frames = Array.from({ length: 5 }, () => new Hare(w, parts.skin, parts.thin));
  const now = { position: 0, strides: 0, lamp: 0.95 },
    last = { ...now };
  let speed = 0.18;
  w.simulations.push((dt) => {
    Object.assign(last, now);
    const active = w.musicActivity ?? 1,
      { drive, response } = w.meter,
      hit = active * clamp(response.punch[0] + 0.32 * response.punch[3]),
      pace = (still ? 0.4 : 1) * (0.16 + active * (0.63 + 0.34 * drive));
    speed += (pace - speed) * -Math.expm1(-1.8 * dt);
    now.position += speed * dt * 1.52;
    now.strides += speed * dt * (0.78 + 0.28 * drive);
    now.lamp += (0.96 + 0.24 * hit - now.lamp) * -Math.expm1(-6 * dt);
  });
  w.updates.push((_, fraction) => {
    const cam = mix(last.position, now.position, fraction),
      strides = mix(last.strides, now.strides, fraction),
      focus = Math.floor(cam / pitch + 0.5);
    // Synchronise the apparent ground speed to the length of a stride.
    u.reel.value.set(0, strides, strides * bound * scale, mix(last.lamp, now.lamp, fraction));
    u.anchor.value.x = cam;
    for (let i = 0; i < frames.length; i++) {
      const n = focus + wrap(i - focus + 2, 5) - 2,
        x = n * pitch,
        [y, z] = bowed(x, cam),
        film = films[wrap(n, 6)],
        phase = wrap(strides + n / 6, 1);
      frames[i].draw(
        { phase, turn: 0.06, ears: 0.6, flap: 0.28 * Math.sin(phase * Math.PI * 2) },
        [x, y + ground, z + inside],
        film,
        lights[film],
      );
    }
    w.view(
      [cam + side * (0.62 + 0.15 * w.movement.pose[4]), 0.45, 12.25],
      [cam, 0, -0.64],
      37,
      1.34,
    );
  });
  const { dispose } = w;
  w.dispose = () => {
    for (const { texture } of frames) texture.dispose();
    dispose?.call(w);
  };
  return w;
});

// Dust in the light between the film and us.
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
