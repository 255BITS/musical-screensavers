import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from './random.js';
import { gradual } from './gradual.js';
import { shader, uniform, additive } from './world.js';
import { reindeer, strideGLSL, troupe } from './reindeer.js';
import { fieldsGLSL } from './neural.js';
import { accents } from './shaders.js';

const { sin, cos, hypot, atan2, max, min } = Math;
const sq = (x) => x * x;
// How far one beat of the drawn gallop carries the deer, for a size of 1: what
// its hoofs sweep back while they are low.
const reach = 2.8;

// Points spread evenly over the skin of the reindeer, more where `weight`
// (limb, reach, height) asks for them.
export const skinned = gradual(function* (count, seed, weight = () => 1) {
  const shape = yield* reindeer.steps();
  const { position, normal, paint, rig } = shape.attributes;
  const index = shape.index.array;
  const rng = random(seed);
  const sums = new Float32Array(index.length / 3);
  const at = (a, i, k) => a.array[i * a.itemSize + k];
  let total = 0;
  for (let f = 0; f < sums.length; f++) {
    const [a, b, c] = [index[3 * f], index[3 * f + 1], index[3 * f + 2]];
    const u = [0, 1, 2].map((k) => at(position, b, k) - at(position, a, k)),
      v = [0, 1, 2].map((k) => at(position, c, k) - at(position, a, k));
    const area = hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    sums[f] = total += area * weight(at(rig, a, 0), at(rig, a, 1), at(position, a, 1));
  }
  const out = {};
  for (const [name, a] of Object.entries({ position, normal, paint, rig }))
    out[name] = { data: new Float32Array(count * a.itemSize), size: a.itemSize, from: a };
  let f = 0;
  for (let i = 0; i < count; i++) {
    if (i % 2048 === 2047) yield;
    const mark = ((i + rng()) / count) * total;
    while (f < sums.length - 1 && sums[f] < mark) f++;
    let p = rng(),
      q = rng();
    if (p + q > 1) [p, q] = [1 - p, 1 - q];
    for (const { data, size, from } of Object.values(out))
      for (let k = 0; k < size; k++) {
        const a = at(from, index[3 * f], k);
        data[i * size + k] =
          a + p * (at(from, index[3 * f + 1], k) - a) + q * (at(from, index[3 * f + 2], k) - a);
      }
    // A limb is a name, not a quantity.
    out.rig.data[2 * i] = at(rig, index[3 * f], 0);
  }
  return Object.fromEntries(Object.entries(out).map(([name, { data }]) => [name, data]));
});

// Radius and height of the garland, as in the shader of the tree.
export const lane = {
  radius: (h) => 3.213 - 2.952 * h,
  height: (h) => 0.974 + 6.747 * h,
  angle: (h, spin) => 0.548 * spin + TAU * (5.46 * h - 1.004 * h * h),
  // Turns for a unit of height.
  pitch: (h) => 5.46 - 2.008 * h,
};

const lights = /* glsl */ `
${strideGLSL}
${fieldsGLSL}
${accents}
uniform mat4 beast;
uniform vec4 gait; // strides, gallop, lift of the head, presence
uniform float clock,pixels;
uniform int filamentRow;
attribute vec3 paint;
attribute vec2 rig;
varying vec3 tint;
void main(){
  float id=float(gl_VertexID);
  vec4 whim=texelFetch(neuralA,fieldCell(filamentRow,gl_VertexID%8192),0);
  vec3 p=position,n=normal;
  stride(p,n,rig,gait.x,gait.y,gait.z);
  vec4 at=beast*vec4(p+n*(.012+.012*whim.x),1.);
  n=normalize(mat3(beast)*n);
  vec3 eyeward=normalize(cameraPosition-at.xyz);
  float face=dot(n,eyeward);
  float rim=pow(1.-abs(face),2.);
  float shine=pow(.5+.5*sin(id*2.4+clock*(2.4+1.7*whim.y)),8.);
  // Fur in gold, what is pale on the animal in white.
  float pale=smoothstep(.12,.75,paint.g);
  vec3 c=mix(vec3(1.,.36,.05),vec3(1.,.86,.56),pale);
  if(paint.r>.4&&paint.g<.1)c=vec3(1.,.04,.03);
  if(rig.x>6.5)c=vec3(1.,.09,.04)*3.;
  tint=c*(.1+.42*pale+.85*rim+1.3*shine)*smoothstep(-.12,.22,face)*gait.w*(1.+.5*strike.y);
  vec4 eye=viewMatrix*at;
  gl_Position=projectionMatrix*eye;
  float size=length(beast[0].xyz)*(.0125+.009*shine);
  float px=size*pixels*projectionMatrix[1].y/max(.3,-eye.z);
  gl_PointSize=clamp(px,1.5,40.);
  tint*=min(1.,px*px*.4)*step(-.05,at.y);
}
`;
const dot = /* glsl */ `
varying vec3 tint;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  gl_FragColor=vec4(tint*(1.6*exp(-r*7.)+.16*(1.-r)),1.);
}
`;

// The same animal for the paper version: lights in the plane of the picture,
// drawn by `light(x, y, size, pale)` around its hoofs.
export function paperDeer(seed, count = 640) {
  const skin = skinned(count, seed, (limb, reach, y) =>
    limb === 5 && y > 0.66 ? 4 : limb && limb < 5 ? 1.7 : 1
  );
  const hips = [1, 2, 3, 4].map((limb) => {
    const own = [];
    for (let i = 0; i < count; i++) if (skin.rig[2 * i] === limb) own.push(i);
    const top = own.reduce((a, b) => (skin.position[3 * a + 1] > skin.position[3 * b + 1] ? a : b));
    return [skin.position[3 * top], skin.position[3 * top + 1] - 0.08];
  });
  const phases = [0, 0.14, 0.5, 0.64];
  return (light, beat, go = 1) => {
    for (let i = 0; i < count; i++) {
      let x = skin.position[3 * i],
        y = skin.position[3 * i + 1];
      const limb = skin.rig[2 * i];
      if (limb >= 1 && limb <= 4) {
        const [hx, hy] = hips[limb - 1];
        const reach = clamp((hy - y) / 0.6);
        const turn = TAU * (beat + phases[limb - 1]);
        const a =
          go *
          (0.62 * sin(turn) * smooth(0, 0.25, reach) +
            (limb < 3 ? 0.7 : -0.7) * Math.max(0, cos(turn)) * reach * reach);
        const dx = x - hx,
          dy = y - hy;
        x = hx + dx * cos(a) - dy * sin(a);
        y = hy + dx * sin(a) + dy * cos(a);
      }
      light(x, y + 0.8, 0.7 + 0.6 * ((i * 0.618) % 1), limb === 7 ? 2 : skin.paint[3 * i + 1] > 0.35 ? 1 : 0);
    }
  };
}

const nimble = (limb, reach, y) => (limb === 5 && y > 0.66 ? 4.2 : limb && limb < 5 ? 1.8 : 1);

// A reindeer made of the lights of the tree. A dark body under the lights
// hides what is behind it, so that it reads as a solid animal from any side.
class Lightdeer {
  constructor(w, skin) {
    const g = new T.BufferGeometry();
    for (const [name, data] of Object.entries(skin))
      g.setAttribute(name, new T.BufferAttribute(data, (3 * data.length) / skin.position.length));
    this.matrix = new T.Matrix4();
    this.gait = uniform(new T.Vector4(0, 1, 0, 1));
    const pixels = uniform(1080);
    this.points = new T.Points(
      g,
      shader(
        {
          ...w.uniforms,
          beast: uniform(this.matrix),
          gait: this.gait,
          pixels,
        },
        lights,
        dot,
        additive
      )
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    const view = new T.Vector4();
    this.points.onBeforeRender = (renderer) => (pixels.value = renderer.getCurrentViewport(view).w);
    this.body = troupe(w, reindeer(), 1, {
      // The ice hides what is under it, in the mirror too. He comes and goes in grains.
      start: `if(pos.y<-.05||fract(sin(dot(floor(loc*90.),vec3(12.99,78.23,37.72)))*43758.5)>vCue.x)discard;`,
      finish: `
        float halo=1.-max(0.,dot(v,n));
        outColor=albedo*vec3(.2,.13,.1)+vec3(1.,.5,.14)*halo*halo*halo*.8;
        if(style.x>6.5)outColor=vec3(1.,.08,.04)*2.4;
        else if(albedo.r<.06)outColor=vec3(.012,.005,.003);`,
    });
    this.body.pose.array[3] = 1;
    this.body.renderOrder = 2;
    w.scene.add(this.body, this.points);
    this.beat = 0;
    this.at = new T.Vector3();
    this.stood = null; // where it was when last shown
  }
  // Head along `ahead`, hoofs on `at`.
  show(at, ahead, size, lean, go, presence, poise = 0) {
    const seen = presence > 0.004;
    this.points.visible = this.body.visible = seen;
    if (!seen) {
      this.stood = null;
      return;
    }
    // The legs go by the way gone, not by the clock.
    const gone = this.stood ? this.stood.distanceTo(at) : 0;
    if (gone < 2 * size) this.beat += gone / (reach * size);
    this.stood = (this.stood ?? new T.Vector3()).copy(at);
    const yaw = atan2(-ahead.z, ahead.x),
      pitch = atan2(ahead.y, hypot(ahead.x, ahead.z));
    const turn = new T.Quaternion().setFromEuler(new T.Euler(lean, yaw, pitch, 'YZX'));
    this.at
      .set(0, 0.8 * size, 0)
      .applyQuaternion(turn)
      .add(at);
    this.matrix.compose(this.at, turn, new T.Vector3().setScalar(size));
    this.gait.value.set(this.beat, go, poise, presence);
    this.body.setMatrixAt(0, this.matrix);
    this.body.pose.array.set([this.beat, go, poise, 1]);
    this.body.cue.array[0] = presence > 0.99 ? 2 : presence;
    this.body.send();
  }
}
export function* lightdeer(w) {
  return new Lightdeer(w, yield* skinned.steps(15000, w.seed ^ 0x11de, nimble));
}

// The gallop around the tree. Every pass winds the lights once: the first
// calls the tree into being, the later ones give it other colors. At the top
// the animal leaps into the star, and the star lets it out again.
export class Winding {
  constructor(deer) {
    this.deer = deer;
    this.front = new T.Vector4(-0.2, 0, 1, 0);
    this.moods = new T.Vector2();
    this.point = new T.Vector3();
    this.next = new T.Vector3();
    this.base = new T.Vector3(); // the foot of the tree
    this.grown = 1; // the tree against its full size
  }
  begin(mood) {
    this.h = 0.012;
    this.way = 1;
    this.stands = 0;
    this.phase = 'run';
    this.age = 0;
    this.star = 0;
    this.moods.set(mood, mood);
  }
  // Out of the star again and down, repainting on the way.
  descend(mood) {
    this.moods.set(this.moods.y, mood);
    this.phase = 'spring';
    this.age = 0;
    this.way = -1;
    this.h = 0.97;
  }
  ascend(mood) {
    this.moods.set(this.moods.y, mood);
    this.phase = 'run';
    this.age = 0;
    this.way = 1;
    this.h = 0;
  }
  get resting() {
    return this.phase === 'rest';
  }
  step(dt, air) {
    this.age += dt;
    if (this.phase === 'run') {
      const speed = (this.way > 0 ? 5.4 : 7) + 1.6 * air.level + 0.9 * air.pulse;
      const r = lane.radius(clamp(this.h)) + 0.5;
      this.h += (this.way * dt * speed) / (r * TAU * lane.pitch(clamp(this.h)) + 6.7);
      if (this.way > 0 && this.h >= 0.97) this.turnTo('leap');
      if (this.way < 0 && this.h <= 0) this.turnTo('off');
    } else if (this.phase === 'leap' && this.age > 1.15) {
      this.stands = 1;
      this.turnTo('rest');
    } else if (this.phase === 'spring' && this.age > 0.95) this.turnTo('run');
    else if (this.phase === 'off' && this.age > 1.4) this.turnTo('rest');
    const lit = this.stands && this.phase !== 'spring' ? 1 : this.stands * 0.82;
    this.star += (lit - this.star) * (1 - Math.exp(-dt * 5));
  }
  turnTo(phase) {
    this.phase = phase;
    this.age = 0;
  }
  onLane(h, spin, out) {
    const k = clamp(h),
      size = this.grown,
      r = lane.radius(k) * size + mix(1.05, 0.32, size),
      a = lane.angle(h, spin);
    // From the ice up on the first bough.
    return out.set(r * sin(a), mix(0.05, lane.height(k) * size + 0.12, smooth(0.02, 0.14, k)), r * cos(a));
  }
  // Between two steps of the simulation; `was` is how things stood at the
  // first. The tree gives its place, size and turn.
  show(fraction, was, tree) {
    const { h, age } = this;
    this.base.set(tree.x, 0, tree.z);
    this.grown = tree.grown;
    if (was.phase === this.phase) {
      this.h = mix(was.h, h, fraction);
      this.age = mix(was.age, age, fraction);
    }
    this.place((tree.turn + tree.yaw) / 0.548);
    this.front.y -= tree.turn + tree.yaw;
    Object.assign(this, { h, age });
  }
  // Where a leap or a spring has got to, u of the way from the lane to the star.
  leaping(spin, u, out) {
    const { point, next, way } = this;
    this.onLane(this.h, spin, point);
    this.onLane(this.h + way * 0.006, spin, next)
      .sub(point)
      .normalize();
    const over = way * 1.1 * sin(Math.PI * u);
    return out.set(
      point.x * (1 - u) + next.x * over,
      mix(point.y, 8.15 - 0.3, u) + 0.75 * sin(Math.PI * u),
      point.z * (1 - u) + next.z * over,
    );
  }
  place(spin) {
    const { deer, front, point, next, way } = this;
    let presence = 1,
      size = 1.42 - 0.62 * clamp(this.h),
      lean = 0.24;
    this.onLane(this.h, spin, point);
    this.onLane(this.h + way * 0.006, spin, next)
      .sub(point)
      .normalize();
    if (this.phase === 'leap' || this.phase === 'spring') {
      const leaping = this.phase === 'leap';
      const along = (age) => (leaping ? smooth(0, 1.1, age) : 1 - smooth(0, 0.95, age));
      const u = along(this.age);
      // Nose and chest follow the way it really goes, a moment before and after.
      const before = this.leaping(spin, along(max(0.02, this.age - 0.03)), new T.Vector3()),
        after = this.leaping(spin, along(min(leaping ? 1.08 : 0.93, this.age + 0.03)), new T.Vector3()),
        at = this.leaping(spin, u, new T.Vector3());
      after.sub(before).normalize();
      // It crouches before it leaps, and gives where it lands.
      const give = max(0, 1 - sq((this.age - (leaping ? 0.14 : 0.83)) / 0.14));
      at.y -= 0.16 * give * size;
      // At the ends of the leap the way it goes is the lane's.
      const air = smooth(0, 0.12, u) * smooth(1, 0.85, u);
      next.lerp(after, air).normalize();
      point.copy(at);
      size *= 1 - 0.72 * u * u;
      presence = 1 - smooth(0.82, 1, u);
    } else if (this.phase === 'off') {
      // Away over the ice, until the dark takes it.
      point.addScaledVector(next, 6.5 * this.age);
      point.y = mix(point.y, 0.02, smooth(0, 0.35, this.age));
      next.y *= 1 - smooth(0, 0.35, this.age);
      presence = 1 - smooth(0.5, 1.35, this.age);
      lean = 0;
    } else if (this.phase === 'rest') presence = 0;
    if (this.phase === 'run' && way > 0 && this.stands) presence = smooth(0, 0.35, this.age);
    deer.show(point.add(this.base), next, size, -lean * way, 1, presence);
    const done = this.phase === 'rest' || this.phase === 'off' || this.phase === 'leap';
    const h =
      this.phase === 'spring'
        ? 1.2
        : done
          ? way > 0
            ? this.h + 0.35 * this.age + (this.phase === 'rest' ? 0.4 : 0)
            : -0.3
          : this.h;
    front.set(h, lane.angle(this.h, spin), way, this.stands);
  }
}
