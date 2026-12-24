import * as T from 'three';
import { clamp } from './random.js';

// How a scene passes from one shot of its own to the next. There are no hard
// cuts: the picture before the cut is held, drifts apart like ink in water and
// lets the new one through, its lights last. A scene asks for it on the frame
// that shows the new shot,
//
//   w.melt(1.1)      seconds, 0.8 to 1.5
//
// and any sudden leap of its camera gets one even if it forgot to ask. The
// final pass of the pipeline does the mixing, so only while it lasts is there
// one more texture to read, and one more picture in memory.
export const meltTime = 1.1;

export const meltGLSL = /* glsl */ `
uniform sampler2D held;
uniform vec4 melt;      // How far, 0 to 1, 0 = none. A number of its own. Calm. Width by height.
vec2 meltFlow(vec2 uv){
  vec2 p=uv*vec2(melt.w,1.);
  float s=melt.y;
  vec2 a=vec2(sin(3.1*p.y+1.7*sin(2.3*p.x+s)+s),cos(2.7*p.x+1.9*sin(2.9*p.y-s)+2.*s));
  vec2 b=vec2(sin(8.3*p.y+2.1*a.x+3.*s),cos(7.9*p.x-2.3*a.y+s));
  return (a+.45*b)*(1.-melt.z)/vec2(melt.w,1.);
}
// Where the new picture is read: it settles into place.
vec2 meltInto(vec2 uv){
  if(melt.x<=0.)return uv;
  float left=1.-melt.x;
  vec2 fade=smoothstep(vec2(0.),vec2(.1),uv)*smoothstep(vec2(0.),vec2(.1),1.-uv);
  return uv+meltFlow(uv)*fade*.03*left*left*smoothstep(0.,.3,melt.x);
}
vec3 meltFrom(vec3 c,vec2 uv){
  if(melt.x<=0.)return c;
  vec2 flow=meltFlow(uv);
  float k=melt.x;
  // The held picture keeps a slow push of its own, so that it never freezes.
  vec2 at=(uv-.5)*(1.-.035*k)+.5-flow*.075*k*k;
  vec3 old=texture2D(held,clamp(at,.001,.999)).rgb;
  float light=dot(old,vec3(.26,.6,.14));
  float order=clamp(.36+.17*(flow.x+flow.y)*melt.w+.3*(light-.4),0.,1.);
  order=mix(order,.5,melt.z);
  return mix(old,c,smoothstep(0.,1.,(k*1.75-.75*order)));
}
`;

const eye = new T.Vector3(),
  turn = new T.Quaternion(),
  size = new T.Vector3();

// Notices when the camera of a world is suddenly somewhere else. A fast move
// has a run-up: the step before was already large.
export class Leap {
  constructor() {
    this.at = new T.Vector3();
    this.turn = new T.Quaternion();
    this.step = null;
  }
  see(camera, distance, dt) {
    camera.updateMatrixWorld();
    camera.matrixWorld.decompose(eye, turn, size);
    const first = this.step === null;
    // Radians a thirtieth of a second, as the picture moves.
    const step =
      (turn.angleTo(this.turn) + eye.distanceTo(this.at) / Math.max(1, distance)) / clamp(30 * dt, 1, 4) +
      Math.abs(Math.log((this.fov ?? camera.fov) / camera.fov));
    const leapt = !first && dt > 0 && step > 0.14 && step > 4 * this.step + 0.05;
    this.at.copy(eye);
    this.turn.copy(turn);
    this.fov = camera.fov;
    this.step = first ? 0 : step;
    return leapt;
  }
}

// Which of the pipeline's targets still holds the last picture of which world,
// and the pictures that are melting away.
export class Melts {
  constructor() {
    this.worlds = new WeakMap();
    this.spare = [];
    this.live = new Set();
  }
  of(world) {
    let state = this.worlds.get(world);
    if (!state) this.worlds.set(world, (state = { leap: new Leap(), from: null, age: 0, length: 1, count: 0 }));
    return state;
  }
  take(width, height, make) {
    const target = this.spare.pop() ?? make();
    target.setSize(width, height);
    this.live.add(target);
    return target;
  }
  give(target) {
    if (!target) return;
    this.live.delete(target);
    // One is kept: the next cut then allocates nothing.
    if (this.spare.length) target.dispose();
    else this.spare.push(target);
  }
  // The scene has left. Its last melt does not outlive it.
  forget(world) {
    const state = this.worlds.get(world);
    if (!state) return;
    this.give(state.from);
    this.worlds.delete(world);
  }
  dispose() {
    for (const target of [...this.spare, ...this.live]) target.dispose();
    this.spare.length = 0;
    this.live.clear();
  }
}

// 0 at the cut, 1 when it is over. It starts at once, since the beat has
// fallen, and ends softly.
export const progress = (age, length) => {
  const p = clamp(age / length);
  return p * p * (3 - 2 * p);
};
