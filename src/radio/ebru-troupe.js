import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { TAU, clamp, mix, smooth } from '../random.js';
import { stageGLSL } from './stage.js';
import { pond } from './ebru.js';
import { Skeleton, leap, rigs, skinGLSL } from './ebru-puppets.js';
import { pitch, rise, strides } from './ebru-stride.js';

const { sin, cos, abs, min, max, PI } = Math;

// Three prints hang on a line. The animals on them live: they step out of the
// paper, leave a bare place there, run along the line and jump into the tray.
export const line = { y: 1.72, z: 2.25, scale: 0.6, gap: 2.24, end: 3.52 };
export const spare = 1.12;
const f = (x) => x.toFixed(4);
const half = [pond.x * 0.985, pond.y * 0.985];
const seat = (slot) => (slot - 1) * line.gap;

export const lineGLSL = /* glsl */ `
uniform vec4 load;
const vec2 half_=vec2(${f(half[0])},${f(half[1])});
// How far the line hangs down at x under what walks on it, and how it hums.
float dip(float x){
  float e=1.-sq(x/${f(line.end)});
  return max(0.,e)*(load.y*exp(-.9*sq(x-load.x))+load.z*sin(2.68*x+load.w)+.05);
}
// Where a point of a print hangs. It was turned over, so its left is on the right.
vec3 hung(vec2 p,float x){
  vec3 at=vec3(x-p.x*${f(line.scale)},${f(line.y)}+.02*sin(2.*p.x+1.3*clock),
    ${f(line.z)}+(p.y-half_.y)*${f(line.scale)});
  at.z-=dip(at.x);
  at.y-=(half_.y-p.y)*(.03+.03*sin(1.7*clock+x)+.9*load.z);
  return at;
}
vec3 dried(vec3 ink,vec2 p){
  return mix(ink,ink*vec3(1.,.94,.82)*1.12,.35)*(1.02+.1*p.y);
}
vec3 bare(vec2 p){
  return vec3(.86,.79,.66)*(.9+.16*fbm(p*vec2(70.,60.)))*(1.02+.1*p.y);
}
`;

const vertex = (shadow) => /* glsl */ `
${stageGLSL}
${lineGLSL}
${skinGLSL}
uniform mat4 body;
uniform vec4 stand; // seat on the line, how free, which way it looks, wings
varying vec3 at;
varying vec2 st;
varying float bent;
void main(){
  vec2 p=position.xy*half_;
  st=.5+.5*p/vec2(${f(pond.x * spare)},${f(pond.y * spare)});
  vec2 c=skin(vec2(stand.z*p.x,p.y));
  bent=0.;
  float out_=0.;
  if(stand.w!=0.){
    // A butterfly folds at its body.
    float x=c.x;
    c.x=x*cos(stand.w);
    out_=abs(x)*sin(stand.w);
    bent=sign(x)*sin(stand.w);
  }
  vec3 paper=hung(vec2(stand.z*c.x,c.y),stand.x);
  paper.y-=.012+out_*${f(line.scale)}*.6;
  at=mix(paper,(body*vec4(c,out_,1.)).xyz,stand.y);
  ${shadow ? 'float far=3.-at.y;at=vec3(at.x+.42*far,2.985,at.z-.36*far);' : ''}
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}
`;

class Animal {
  constructor(w, slot) {
    this.slot = slot;
    this.state = 'hung';
    this.since = 0;
    this.phase = slot * 1.7;
    // Strides gone, how much the recorded stride has the legs, and the speed.
    this.cycles = slot * 0.3;
    this.legs = this.speed = 0;
    this.much = 0;
    this.skeleton = new Skeleton();
    this.body = new T.Matrix4();
    const u = (this.uniforms = {
      ...w.uniforms,
      print: uniform(null),
      bones: uniform(this.skeleton.rest),
      moves: uniform(this.skeleton.move),
      body: uniform(this.body),
      stand: uniform(new T.Vector4(seat(slot), 0, 1, 0)),
    });
    const plane = new T.PlaneGeometry(2, 2, 112, 64);
    this.mesh = noCull(
      plane,
      shader(
        u,
        vertex(false),
        /* glsl */ `
        ${stageGLSL}
        ${lineGLSL}
        uniform sampler2D print;
        uniform vec4 stand;
        varying vec3 at;
        varying vec2 st;
        varying float bent;
        void main(){
          vec4 k=texture2D(print,st);
          float a=smoothstep(.3,.62,k.a);
          // Under water it is only ink.
          a*=mix(1.,smoothstep(-.01,.03,at.z),stand.y);
          if(a<.02)discard;
          vec2 p=(st*2.-1.)*${f(spare / 0.985)}*half_;
          vec3 c=dried(k.rgb*k.rgb,p);
          c*=1.-.32*abs(bent)*(.6-.4*sign(bent));
          // Fresh ink: the window slides over it as it bends.
          float sheen=bell((p.y*1.6+.5*p.x+.5*sin(2.3*clock+3.*at.x)-.45)*2.6);
          c+=vec3(1.,.93,.8)*(.07*sheen*stand.y);
          c*=1.+.12*stand.y;
          gl_FragColor=vec4(c,a);
        }
      `,
        {
          side: T.DoubleSide,
          forceSinglePass: true,
          transparent: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -40,
        },
      ),
      6,
    );
    this.shade = noCull(
      plane,
      shader(
        u,
        vertex(true),
        /* glsl */ `
        uniform sampler2D print;
        uniform vec4 stand;
        varying vec3 at;
        varying vec2 st;
        void main(){
          float a=texture2D(print,st,3.5).a;
          gl_FragColor=vec4(.05,.02,.03,.5*smoothstep(.15,.85,a)*stand.y*smoothstep(-.1,.5,at.z));
        }
      `,
        { side: T.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false },
      ),
      1,
    );
    w.scene.add(this.shade, this.mesh);
  }
  take({ name, hand, set }) {
    Object.assign(this, { name, hand, set, rig: rigs[name] });
    this.skeleton.take(name);
    this.uniforms.stand.value.z = hand;
  }
  enter(state) {
    this.state = state;
    this.since = 0;
  }
  // Put it in the room: where, how big, which way, how far it stands up.
  place([x, y, z], scale, dir, { pitch = 0, yaw = 0, up = PI / 2 } = {}) {
    const a = dir * cos(yaw),
      b = dir * sin(yaw),
      c = cos(pitch),
      s = sin(pitch),
      v = cos(up),
      h = sin(up);
    this.body.set(
      ...[scale * a * c, -scale * a * s, 0, x],
      ...[scale * (b * c + v * s), scale * (v * c - b * s), -scale * h, y],
      ...[scale * h * s, scale * h * c, scale * v, z],
      ...[0, 0, 0, 1],
    );
    this.at = [x, y, z];
  }
}

export class Troupe {
  constructor(w, marbler) {
    this.w = w;
    this.marbler = marbler;
    this.trots = strides(w.gaits);
    this.line = [0, 1, 2].map((slot) => new Animal(w, slot));
    this.line.forEach((a, i) => a.take(marbler.past[i]));
    this.great = new Animal(w, 1);
    this.great.take({ name: 'horse', hand: 1, set: 4 });
    this.great.enter('none');
    this.queue = [{ who: this.line[marbler.start], at: 0.7 }];
    this.load = w.uniforms.load = uniform(new T.Vector4());
    this.time = 0;
    this.beat = 0;
    this.drops = [];
    this.wish = false;
    this.last = null;
    this.printed = 0;
  }
  get slot() {
    return this.marbler.grand ? 1 : this.marbler.hand < 0 ? 0 : 2;
  }
  get away() {
    const { marbler: m, great, line: all } = this;
    if (['rise', 'laps', 'home'].includes(great.state)) return true;
    if (all.some((a) => a.state === 'run' && !a.sunk)) return true;
    return this.queue.length > 0 || (m.stage === 'lift' && m.since > 0.1);
  }
  // Seconds until the tray is ready for a jump.
  get patience() {
    const { ground, combs, stage, last } = this.marbler;
    if (stage === 'lift') return 9;
    if (stage !== 'pour' && stage !== 'rake') return 0;
    const each = combs[0]?.kind === 'whirl' ? 0.5 : 1.3;
    return (ground.length + this.marbler.flights.length) * 0.13 + combs.length * each + (1 - last.t) * last.long;
  }
  dip(x) {
    const { x: at, y: deep, z: hum, w: way } = this.load.value;
    return (
      max(0, 1 - (x / line.end) ** 2) *
      (deep * Math.exp(-0.9 * (x - at) ** 2) + hum * sin(2.68 * x + way) + 0.05)
    );
  }
  step(dt, { rare, kick, beat, calm, far }) {
    const { marbler: m } = this;
    this.time += dt;
    this.kick = kick;
    this.calm = calm;
    this.beat = max(this.beat * Math.exp(-dt * 4), beat ? 0.6 + 0.6 * kick : 0);
    if (rare >= 0 && !this.called) this.wish = true;
    this.called = rare >= 0;
    const early = m.stage === 'pour' || m.stage === 'rake' || m.stage === 'wait';
    if (this.wish && early && !m.grand && !this.line.some((a) => a.state === 'run')) this.parade();
    for (const q of this.queue) q.at -= dt;
    while (this.queue.length && this.queue[0].at <= 0) this.run(this.queue.shift());
    // A place on the line is cleared while nobody looks, for the next sheet.
    if (m.stage === 'draw' && far < 0.02) this.line[this.slot].enter('none');
    if (m.stage === 'lift') {
      if (!this.lifting) this.taken();
      this.lifting = true;
    } else if (this.lifting) {
      this.lifting = false;
      this.pinned();
    }
    if (m.stage === 'rise' && this.great.state === 'none') this.rise();
    for (const a of [...this.line, this.great]) this.act(a, dt);
    const runner = [...this.line, this.great].find((a) => a.walks);
    const { value } = this.load;
    value.y += ((runner ? 0.13 * runner.walks : 0) - value.y) * -Math.expm1(-dt * 7);
    if (runner) value.x += (runner.at[0] - value.x) * -Math.expm1(-dt * 14);
    value.z = 0.022 * this.beat * sin(17 * this.time);
    value.w = 0.7 * this.time;
    this.drops = this.drops.filter((d) => (d.age += dt) < 1.5 && d.p[2] > -0.05);
    for (const d of this.drops) {
      d.v[2] -= 5.2 * dt;
      d.v.forEach((v, i) => (d.p[i] += v * dt));
    }
  }
  // Everybody off the paper.
  parade() {
    const all = this.line.filter((a) => a.state === 'hung');
    if (all.length < 2) return;
    this.wish = false;
    this.marbler.gather(all.length);
    // From the sides first. Each waits up there until the one before is in the water.
    all.sort((a, b) => abs(b.slot - 1) - abs(a.slot - 1) || a.slot - b.slot);
    this.queue = all.map((who, i) => ({ who, at: 0.5 + 0.35 * i, hold: 1.9, after: all[i - 1] }));
  }
  run({ who, hold = 0, after }) {
    if (who.state !== 'hung') return;
    who.sunk = who.landed = false;
    who.hold = hold;
    who.after = after;
    who.enter('run');
    who.speed = who.legs = 0;
    who.was = null;
    who.x = seat(who.slot);
    who.leaving = null;
  }
  pinned() {
    const { last } = this;
    if (!last) return;
    if (last.great) {
      // The sheet has a hole where the great one should be.
      this.line[1].enter('gone');
      this.great.enter('home');
      return;
    }
    this.line[last.slot].take(last);
    this.line[last.slot].enter('hung');
    this.queue = [{ who: this.line[last.slot], at: 0.9 }];
    this.last = null;
  }
  rise() {
    const { marbler: m, great } = this;
    great.take({ name: m.name, hand: m.hand, set: 4 });
    great.trod = 0;
    great.was = null;
    great.legs = 0;
    great.enter('rise');
  }
  // The sheet is taken off the water: remember who is on it.
  taken() {
    const { name, hand, set } = this.marbler;
    this.last = { name, hand, set, slot: this.slot, great: this.marbler.grand };
    this.printed = this.slot;
  }
  act(a, dt) {
    const m = this.marbler,
      { rig, uniforms } = a,
      { stand } = uniforms;
    a.since += dt;
    a.walks = 0;
    a.mesh.visible = a.shade.visible = a.state !== 'none' && a.state !== 'gone';
    if (!a.mesh.visible) return;
    const t = a.since,
      s = line.scale,
      foot = rig.foot * s,
      trot = this.trots[a.name];
    let much = 0.1 + 0.22 * this.beat,
      speed = 1.6 + 3 * this.beat,
      // How big it is now, whether it walks, and what it covers on the spot.
      big = 0,
      walking = false,
      marking = 0;
    const top = (x) => line.z - this.dip(x);
    if (a.state === 'hung') {
      stand.value.y = 0;
      stand.value.x = seat(a.slot);
    } else if (a.state === 'run') {
      const dir = -a.hand,
        [wx, wy] = m.well,
        fly = rig.flies ?? 0,
        go = this.calm ? 0.7 : 1;
      const from = seat(a.slot),
        off = clamp(wx - 0.72 * dir, -2.7, 2.7);
      much = smooth(0, 0.7, t);
      speed = (TAU * rig.pace * 1.5) / rig.long;
      const step = smooth(0.25, 0.95, t);
      // It grows a little with its freedom.
      big = s * mix(1, 1.16, step);
      stand.value.y = smooth(0.2, 0.6, t);
      if (a.leaving === null) {
        // Not so fast that the tray is not ready, and never waiting for long.
        const left = (off - a.x) * dir,
          wait = max(this.patience, a.hold - t);
        const turn = !a.after || a.after.landed;
        if (turn && t > 0.6 && t > a.hold - 0.9 * abs(left)) {
          const v = clamp(left / max(0.05, wait), 0.5, a.after ? 2.1 : rig.pace) * go * smooth(0.5, 1, t);
          // It gets going and pulls up; it does not start or stop at once.
          a.speed += clamp(min(v, 3 * left + 0.15) - a.speed, -5 * dt, 2.5 * dt);
          a.x += dir * min(max(0, left), a.speed * dt);
        }
        walking = !!trot && !fly;
        const hop = trot && !fly ? rise(trot, a.cycles) * big * step : abs(sin(a.phase * 0.5)) * rig.hop * s * much;
        const y = mix(line.y - 0.1, line.y, step),
          low = line.z - half[1] * s;
        a.place(
          [
            a.x,
            y,
            mix(low, top(a.x) + (rig.foot + fly) * big + hop, step) + 0.3 * sin(PI * clamp((t - 0.25) / 0.7)),
          ],
          big,
          dir,
          { pitch: trot && !fly ? pitch(trot, a.cycles) * a.legs : 0.05 * sin(a.phase - 0.6) * much },
        );
        a.walks = fly ? 0.25 * step : step * (0.6 + 0.4 * sin(a.phase));
        const free = m.stage === 'wait' || (m.stage === 'sink' && m.wells.length < m.count);
        if (turn && left < 0.02 && t > a.hold && t > 1.1 && free) {
          a.leaving = t;
          a.home = a.at;
        }
      } else {
        const q = ((t - a.leaving) / 1.05) * go,
          { at, climb } = leap(a.home, [wx, wy, -0.62], 0.55, min(q, 1.4));
        const lean = smooth(-0.6, 3.4, -climb);
        // Down to gather itself, and off.
        at[2] -= 0.12 * sin(PI * clamp(q / 0.22)) * (q < 0.22 ? 1 : 0);
        a.place(at, big * mix(1, 0.86, q), dir, { pitch: mix(0.32 * smooth(0, 0.2, q), -1.25, lean) });
        much = mix(1, 0.5, q);
        if (q > 0.76 && !a.landed) {
          a.landed = true;
          m.land(a.set);
          this.splash(a, [wx, wy]);
        }
        a.sunk = q > 0.86;
        if (q > 1.3) a.enter('gone');
      }
    } else if (a.state === 'rise') {
      // The great one stands up out of the water, runs there, and jumps to the line.
      const dir = a.hand,
        up = smooth(0.2, 1.5, t),
        y0 = m.well[1] - 0.55;
      stand.value.y = 1;
      much = smooth(0.7, 1.8, t);
      speed = 6.6;
      const over = clamp((t - 4.3) / 1.15);
      const flat = [0, mix(0, y0, up), 0.012 + rig.foot * sin((PI / 2) * up)];
      // It trots on the spot in the tray until it goes.
      walking = !!trot && !rig.flies && !over && up === 1;
      if (walking) marking = trot.pace * dt;
      big = 1;
      if (this.beat > 0.55 && t - (a.trod ?? 0) > 0.3 && up === 1 && !over) {
        a.trod = t;
        m.ripple(0.9 * dir * sin(5 * t), y0, 1.2);
      }
      if (!over) {
        flat[2] += trot && !rig.flies ? rise(trot, a.cycles) * a.legs : 0.09 * much * abs(sin(a.phase * 0.5));
        // It crouches before the leap.
        flat[2] -= 0.09 * sin(PI * clamp((t - 3.85) / 0.45) / 2) ** 2;
        a.place(flat, 1, dir, { up: (PI / 2) * up, pitch: 0.3 * sin(PI * clamp((t - 1.4) / 1.3)) });
        a.home = a.at;
      } else {
        const x = 1.5 * dir,
          { at, climb } = leap(
            a.home,
            [x, line.y, line.z + foot],
            0.45,
            smooth(0, 1, over) * 0.5 + over * 0.5,
          );
        a.place(at, mix(1, s, smooth(0.1, 0.9, over)), dir, { pitch: 0.16 * climb });
        a.x = x;
        a.way = 1;
        if (over === 1) a.enter('laps');
      }
      if (t > 5 && m.stage === 'rise') {
        this.taken();
        this.lifting = true;
        m.enter('lift');
      }
    } else {
      // To and fro on the line, until its own paper is there: then into it.
      const home = a.state === 'home',
        to = -a.hand;
      stand.value.y = 1;
      much = 1;
      speed = (TAU * rig.pace * 1.4) / rig.long;
      if (!a.dir) Object.assign(a, { dir: a.hand, turning: 0, landing: 0 });
      const goal = home && a.dir === to ? 0 : 2.6 * a.dir;
      if (a.turning) {
        a.turning = min(1, a.turning + dt / 0.5);
        if (a.turning === 1) Object.assign(a, { turning: 0, dir: -a.dir });
      } else if (!a.landing) {
        const left = (goal - a.x) * a.dir;
        a.speed += clamp(min(1.7, 2.5 * left + 0.15) - a.speed, -5 * dt, 2.5 * dt);
        a.x += a.dir * min(max(0, left), a.speed * dt);
        if (left < 0.02) {
          if (goal) a.turning = 1e-6;
          else a.landing = 1e-6;
        }
      }
      if (a.landing) a.landing = min(1, a.landing + dt / 0.8);
      const k = smooth(0, 1, a.landing),
        hop = (trot && !rig.flies ? rise(trot, a.cycles) * s : abs(sin(a.phase * 0.5)) * rig.hop * s) * (1 - k);
      big = s;
      walking = !!trot && !rig.flies && k < 0.5;
      // Turning round takes a few steps too.
      if (walking && a.turning) marking = 0.6 * trot.pace * dt;
      much = 1 - 0.9 * k;
      stand.value.x = 0;
      stand.value.y = 1 - smooth(0.5, 1, a.landing);
      a.place(
        [
          a.x,
          mix(line.y, line.y - 0.06, k),
          mix(top(a.x) + foot + hop, line.z - half[1] * s, k) + 0.2 * sin(PI * k),
        ],
        s,
        a.dir,
        { yaw: a.dir * PI * smooth(0, 1, a.turning) },
      );
      a.walks = 1 - k;
      if (a.landing === 1) {
        const mate = this.line[1];
        mate.take(a);
        mate.phase = a.phase;
        mate.enter('hung');
        a.dir = 0;
        a.enter('none');
        this.last = null;
        this.queue = [{ who: mate, at: 1.6 }];
      }
    }
    a.much += (much - a.much) * -Math.expm1(-dt * 9);
    // Feet go by the ground covered, from where it really is.
    let covered = 0;
    if (walking) {
      if (a.was) covered = Math.abs(a.at[0] - a.was) / big;
      if (covered > 4 * trot.pace * dt) covered = 0;
      covered = max(covered, marking);
    }
    a.was = walking ? a.at[0] : null;
    if (trot) a.cycles += covered / trot.long;
    // Standing still, it stands as it was drawn.
    const goes = walking && dt > 0 ? smooth(0, 0.3, covered / dt / trot.pace) : 0;
    a.legs += (goes - a.legs) * -Math.expm1(-dt * 8);
    if (walking) a.phase = TAU * a.cycles;
    else a.phase += dt * speed * (this.calm ? 0.7 : 1);
    a.skeleton.pose(a.phase, a.much, trot && {
      trot,
      cycles: a.cycles,
      legs: walking ? a.legs : 0,
      rise: rise(trot, a.cycles) * a.legs,
    });
    stand.value.w = rig.flap ? rig.flap(a.phase, a.much) : 0;
  }
  splash(a, [x, y]) {
    const { rng } = this.w;
    for (let i = 0; i < 26; i++) {
      const q = TAU * rng(),
        v = 0.5 + 1.1 * rng();
      this.drops.push({
        age: 0,
        set: a.set,
        tint: i % 5,
        size: 0.014 + 0.026 * rng() ** 2,
        p: [x + 0.12 * cos(q), y + 0.12 * sin(q), 0.02],
        v: [v * cos(q), 0.8 * v * sin(q), 1.3 + 1.5 * rng()],
      });
    }
    this.drops = this.drops.slice(-60);
  }
}
