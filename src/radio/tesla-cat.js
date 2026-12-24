import { clamp, mix, smooth } from '../random.js';
import { CatGait } from './tesla-walk.js';

// A cat with bones. It is drawn from the side, in cat lengths, with a face that
// is turned to us. Every bone is a tapered tube for the shader; yaw turns the
// whole animal about its middle, so it goes round instead of flipping over.
const limbs = 4,
  tail = 9;
export const BONES = 3 + 4 * limbs + tail;
const keys = [
  'hipX',
  'hipY',
  'chestX',
  'chestY',
  'headX',
  'headY',
  'tilt',
  'tailA',
  'tailB',
  'sway',
  'hip',
  'ears',
  'open',
  'pupil',
  'pawAX',
  'pawAY',
  'pawBX',
  'pawBY',
  'pawCX',
  'pawCY',
  'pawDX',
  'pawDY',
  'arch',
];
const stand = {
  hipX: -0.38,
  hipY: 0.6,
  chestX: 0.3,
  chestY: 0.62,
  headX: 0.52,
  headY: 0.96,
  tilt: 0,
  tailA: 2.2,
  tailB: -0.13,
  sway: 0.14,
  hip: 0.175,
  ears: 0,
  open: 1,
  pupil: 0.35,
  pawAX: -0.4,
  pawAY: 0,
  pawBX: -0.4,
  pawBY: 0,
  pawCX: 0.32,
  pawCY: 0,
  pawDX: 0.32,
  pawDY: 0,
  arch: 0.02,
};
export const poses = {
  stand,
  walk: { ...stand, headX: 0.56, headY: 0.94, tailA: 1.95, tailB: -0.1 },
  crouch: {
    ...stand,
    hipX: -0.36,
    hipY: 0.42,
    chestX: 0.32,
    chestY: 0.29,
    headX: 0.6,
    headY: 0.42,
    tailA: 3.1,
    tailB: -0.05,
    sway: 0.3,
    ears: 0.3,
    pupil: 0.95,
    pawAX: -0.28,
    pawBX: -0.34,
    pawCX: 0.5,
    pawDX: 0.42,
    hip: 0.2,
    arch: 0.05,
  },
  leap: {
    ...stand,
    hipX: -0.36,
    hipY: 0.52,
    chestX: 0.32,
    chestY: 0.62,
    headX: 0.6,
    headY: 0.82,
    tailA: 3.0,
    tailB: 0.03,
    sway: 0.05,
    ears: 0.6,
    pupil: 1,
    pawAX: -0.86,
    pawAY: 0.26,
    pawBX: -0.8,
    pawBY: 0.36,
    pawCX: 0.86,
    pawCY: 0.48,
    pawDX: 0.8,
    pawDY: 0.62,
  },
  sit: {
    ...stand,
    hipX: -0.24,
    hipY: 0.25,
    chestX: 0.13,
    chestY: 0.6,
    headX: 0.22,
    headY: 1.01,
    tailA: 4.2,
    tailB: -0.26,
    sway: 0.1,
    hip: 0.25,
    pawAX: 0.06,
    pawBX: 0.02,
    pawCX: 0.24,
    pawDX: 0.17,
    arch: 0.06,
    pupil: 0.3,
  },
  bow: {
    ...stand,
    hipX: -0.34,
    hipY: 0.66,
    chestX: 0.24,
    chestY: 0.3,
    headX: 0.52,
    headY: 0.42,
    tailA: 1.5,
    tailB: -0.16,
    pawCX: 0.66,
    pawDX: 0.6,
    open: 0.15,
    arch: -0.08,
  },
};

const lerp = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
// Two bones from a to b. bend = +1 puts the joint in front of the line.
function joint(a, b, l1, l2, bend) {
  let dx = b[0] - a[0],
    dy = b[1] - a[1];
  const d = Math.max(0.05, Math.hypot(dx, dy)),
    reach = Math.min(d, (l1 + l2) * 0.995);
  dx /= d;
  dy /= d;
  const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach),
    off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * bend;
  return [a[0] + dx * along - dy * off, a[1] + dy * along + dx * off];
}

export class Cat {
  // gaits is w.gaits; without it (paper) the legs are drawn by rule.
  constructor(gaits) {
    this.net = gaits ? new CatGait(gaits) : null;
    this.was = 0;
    this.now = { ...stand };
    this.speed = Object.fromEntries(keys.map((k) => [k, 0]));
    this.goal = poses.sit;
    this.stiff = 9;
    this.yaw = 0;
    this.face = 1;
    this.pitch = 0;
    this.stride = 0;
    this.gait = 0;
    this.time = 0;
    this.blink = 0;
    this.paw = null;
    // a.xy b.xy, and the two radii and how far down the limb.
    this.bones = new Float32Array(4 * BONES);
    this.girth = new Float32Array(4 * BONES);
    this.steps = [];
    this.down = [1, 1, 1, 1];
    this.pose();
  }
  snap(pose) {
    this.goal = pose;
    Object.assign(this.now, pose);
  }
  // moved: how far it walked along the wire in this step.
  step(dt, moved, ground) {
    this.time += dt;
    const { now, speed, goal } = this;
    const k = this.stiff;
    for (const key of keys) {
      speed[key] += (k * k * (goal[key] - now[key]) - 2 * 0.82 * k * speed[key]) * dt;
      now[key] += speed[key] * dt;
    }
    const walking = Math.min(1, Math.abs(moved) / dt / 0.35);
    this.gait += (walking - this.gait) * -Math.expm1(-dt * 7);
    const want = this.face > 0 ? 0 : Math.PI;
    const turn = want - this.yaw;
    this.yaw += clamp(turn, -5.2 * dt, 5.2 * dt);
    // Turning on the spot, the paws still have to go round.
    const covered = Math.max(Math.abs(moved), 0.15 * Math.abs(this.yaw - this.was));
    this.was = this.yaw;
    this.stride += covered / 0.84;
    this.steps.length = 0;
    if (this.net) this.steps.push(...this.net.move(dt, covered));
    this.pose(ground);
  }
  pose(ground) {
    const { now: p, bones, girth, time: t, gait, net } = this;
    const walked = net?.pose ? net : null;
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch),
      sp = Math.sin(this.pitch);
    const flat = ([x, y], z = 0) => {
      const X = x * cp - (y - 0.55) * sp,
        Y = x * sp + (y - 0.55) * cp + 0.55;
      return [X * c + z * s, Y + 0.05 * z];
    };
    let n = 0;
    const tube = (a, b, r1, r2, part, za = 0, zb = za) => {
      const u = flat(a, za),
        v = flat(b, zb);
      bones.set([u[0], u[1], v[0], v[1]], 4 * n);
      girth.set([r1, r2, part, 0], 4 * n);
      n++;
    };
    const bob = 0.012 * Math.cos(4 * Math.PI * this.stride) * gait,
      breath = 0.006 * Math.sin(2.2 * t);
    const sink = walked ? walked.rear * gait : bob + 0.018 * Math.sin(2 * Math.PI * this.stride) * gait,
      lift = walked ? walked.front * gait : -bob;
    const hip = [p.hipX, p.hipY + sink],
      chest = [p.chestX, p.chestY + lift + breath];
    const mid = lerp(hip, chest, 0.52);
    mid[1] += p.arch;
    const head = [
      p.headX + 0.012 * Math.sin(4 * Math.PI * this.stride) * gait,
      p.headY + (walked ? walked.lag * gait : 0.6 * bob) + breath,
    ];
    tube(hip, mid, p.hip, 0.165 + breath, 0);
    tube(mid, chest, 0.165 + breath, 0.185, 0.3);
    tube([chest[0] + 0.02, chest[1] + 0.06], [head[0] - 0.03, head[1] - 0.05], 0.15, 0.12, 0.6);
    const near = c >= 0 ? 1 : -1;
    const paws = [
      [p.pawAX, p.pawAY],
      [p.pawBX, p.pawBY],
      [p.pawCX, p.pawCY],
      [p.pawDX, p.pawDY],
    ];
    // Left hind, left fore, right hind, right fore.
    const offset = [0, 0.5, 0.75, 0.25];
    for (let i = 0; i < limbs; i++) {
      const hind = i < 2,
        side = i % 2 ? -1 : 1,
        z = 0.085 * side;
      const phase = (this.stride + offset[i]) % 1,
        duty = 0.62;
      const swing = phase < duty ? 0 : (phase - duty) / (1 - duty);
      const go = phase < duty ? 0.5 - phase / duty : -0.5 + smooth(0, 1, swing);
      const stepped = walked?.leg(i);
      const foot = stepped
        ? [paws[i][0] + stepped.paw[0] * gait, paws[i][1] + stepped.paw[1] * gait]
        : [paws[i][0] + 0.52 * go * gait, paws[i][1] + 0.13 * Math.sin(Math.PI * swing) * gait];
      if (!net) {
        const down = swing > 0 && gait > 0.3 ? 0 : 1;
        if (down && !this.down[i] && gait > 0.3) this.steps.push(i);
        this.down[i] = down;
      }
      if (i === 3 - (near > 0 ? 1 : 0) && this.paw) {
        const [px, py, w] = this.paw;
        foot[0] = mix(foot[0], px, w);
        foot[1] = mix(foot[1], py, w);
      }
      // On the wire each paw stands where the wire is.
      if (ground) foot[1] += ground(foot[0] * c + z * s);
      const r = hind ? 0.125 : 0.1;
      const top = hind ? [hip[0] - 0.02, hip[1] - 0.06] : [chest[0] + 0.02, chest[1] - 0.07];
      const lift = clamp(foot[1] * 3);
      let wrist = hind
        ? [foot[0] - 0.1 - 0.05 * lift, foot[1] + 0.2]
        : [foot[0] - 0.02 - 0.05 * lift * (1 - gait), foot[1] + 0.13 - 0.04 * lift];
      if (stepped) wrist = lerp(wrist, [foot[0] + stepped.joint[0], foot[1] + stepped.joint[1]], gait);
      const knee = joint(top, wrist, 0.235, hind ? 0.215 : 0.21, hind ? 1 : -1);
      tube(top, knee, r, hind ? 0.075 : 0.062, 0, 0.6 * z, z);
      tube(knee, wrist, hind ? 0.07 : 0.06, 0.04, 0.34, z);
      tube(wrist, [foot[0], foot[1] + 0.045], 0.04, 0.041, 0.7, z);
      tube([foot[0], foot[1] + 0.043], [foot[0] + 0.055, foot[1] + 0.04], 0.045, 0.04, 0.95, z);
    }
    let a = p.tailA,
      x = hip[0] - 0.12,
      y = hip[1] + 0.05;
    for (let i = 0; i < tail; i++) {
      const q = i / tail;
      a = p.tailA + p.tailB * i * (0.4 + q) * 1.6 + p.sway * (0.3 + 1.7 * q) * Math.sin(2.1 * t - 2.6 * q);
      const u = x + 0.1 * Math.cos(a),
        v = y + 0.1 * Math.sin(a);
      tube([x, y], [u, v], 0.062 - 0.018 * q, 0.06 - 0.018 * q, q, 0.05 * q * Math.sin(1.4 * t));
      x = u;
      y = v;
    }
    const h = flat(head, 0.02);
    this.head = [h[0], h[1], p.tilt + 0.5 * this.pitch * c, 1];
    this.near = near;
    this.mood = [p.ears, clamp(p.open * (1 - this.blink)), p.pupil];
  }
}

export const catGLSL = /* glsl */ `
uniform vec4 bone[${BONES}],girth[${BONES}],catHead,catMood,catEyes;
float limb(vec2 p,vec4 b,vec2 r,out float h){
  vec2 a=p-b.xy,d=b.zw-b.xy;
  h=clamp(dot(a,d)/max(1e-5,dot(d,d)),0.,1.);
  return length(a-d*h)-mix(r.x,r.y,h);
}
// d: distance to the skin of one layer. lie.xy: place along and across the coat,
// lie.z: how far down the limb.
void coat(vec2 p,int from,int to,float soft,out float d,out vec3 lie){
  d=9.;lie=vec3(0.);
  float sum=0.,mixed=0.;
  for(int i=from;i<to;i++){
    float h;
    vec4 b=bone[i],g=girth[i];
    float e=limb(p,b,g.xy,h);
    vec2 t=b.zw-b.xy;float l=max(length(t),1e-4);t/=l;
    float w=exp(-22.*e);
    lie+=w*vec3(dot(p-b.xy,t)+float(i-from)*.17,t.x*(p.y-b.y)-t.y*(p.x-b.x),g.z+h*.33);
    sum+=w;
    mixed+=exp(-soft*e);
    d=min(d,e);
  }
  lie/=max(sum,1e-12);
  d=min(d,-log(max(mixed,1e-30))/soft);
}
float corner(vec2 p,vec2 a,vec2 b,vec2 c){
  vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c;
  vec2 q0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.,1.);
  vec2 q1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.,1.);
  vec2 q2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.,1.);
  float s=sign(e0.x*e2.y-e0.y*e2.x);
  vec2 d=min(min(vec2(dot(q0,q0),s*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(q1,q1),s*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(q2,q2),s*(v2.x*e2.y-v2.y*e2.x)));
  return -sqrt(d.x)*sign(d.y);
}
float skull(vec2 q){
  float d=length(q*vec2(.86,1.))-.185;
  vec2 m=vec2(abs(q.x),q.y);
  d=min(d,length(m-vec2(.075,-.075))-.115);
  float lay=catMood.x;
  vec2 tip=mix(vec2(.2,.335),vec2(.33,.17),lay);
  float ear=corner(m,vec2(.055,.15),tip,vec2(.205,.03))-.012;
  float k=.03,h=clamp(.5+.5*(d-ear)/k,0.,1.);
  return mix(d,ear,h)-k*h*(1.-h);
}
`;
