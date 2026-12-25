import { clamp, mix, smooth } from '../random.js';
import { CatGait } from './tesla-walk.js';

// The beast: a lean, feral thing of raw current, with bones. It is drawn from the
// side, in body lengths, its head turned some way towards us. Every bone is a
// tapered tube for the shader, and all tubes melt into one skin; yaw turns the
// whole animal about its middle, so it goes round instead of flipping over.
const limbs = 4,
  tail = 11,
  torso = 4;
// Where each part begins among the bones.
export const NECK = torso,
  LEGS = torso + 1,
  TAIL = LEGS + 4 * limbs,
  HEAD = TAIL + tail,
  EYES = HEAD + 5,
  FANGS = EYES + 2,
  BONES = FANGS + 4;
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
  'maw',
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
// A cat to its bones: a head held over the shoulders, tall ears, a tail that
// thinks for itself.
const stand = {
  hipX: -0.37,
  hipY: 0.61,
  chestX: 0.29,
  chestY: 0.61,
  headX: 0.55,
  headY: 0.88,
  tilt: -0.1,
  tailA: 2.5,
  tailB: -0.13,
  sway: 0.14,
  hip: 0.135,
  ears: 0.1,
  open: 1,
  maw: 0.1,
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
  // It stalks: the head drops to the line of the shoulders.
  walk: { ...stand, headX: 0.6, headY: 0.79, tailA: 2.75, tailB: -0.125, ears: 0.2 },
  crouch: {
    ...stand,
    hipX: -0.36,
    hipY: 0.46,
    chestX: 0.33,
    chestY: 0.31,
    headX: 0.63,
    headY: 0.42,
    tilt: -0.05,
    tailA: 3.0,
    tailB: -0.08,
    sway: 0.28,
    ears: 0.75,
    maw: 0.45,
    pawAX: -0.28,
    pawBX: -0.36,
    pawCX: 0.54,
    pawDX: 0.43,
    hip: 0.15,
    arch: 0.03,
  },
  // A leap is four shapes: up on its hind legs with the back bent like a bow,
  // thrown out long, drawn together, and reaching down.
  launch: {
    ...stand,
    hipX: -0.2,
    hipY: 0.47,
    chestX: 0.3,
    chestY: 0.82,
    headX: 0.52,
    headY: 1.08,
    tailA: 3.6,
    tailB: -0.12,
    sway: 0.05,
    ears: 0.7,
    maw: 0.6,
    pawAX: -0.36,
    pawAY: 0,
    pawBX: -0.46,
    pawBY: 0,
    pawCX: 0.66,
    pawCY: 0.72,
    pawDX: 0.52,
    pawDY: 0.56,
    arch: 0.1,
  },
  leap: {
    ...stand,
    hipX: -0.38,
    hipY: 0.5,
    chestX: 0.33,
    chestY: 0.66,
    headX: 0.6,
    headY: 0.86,
    tailA: 2.55,
    tailB: 0.09,
    sway: 0.05,
    ears: 0.8,
    maw: 0.8,
    pawAX: -0.86,
    pawAY: 0.12,
    pawBX: -0.68,
    pawBY: 0.02,
    pawCX: 0.89,
    pawCY: 0.62,
    pawDX: 0.8,
    pawDY: 0.4,
    arch: 0.05,
  },
  gather: {
    ...stand,
    hipX: -0.27,
    hipY: 0.52,
    chestX: 0.28,
    chestY: 0.6,
    headX: 0.55,
    headY: 0.74,
    tailA: 2.5,
    tailB: 0.09,
    sway: 0.05,
    ears: 0.8,
    maw: 1,
    pawAX: -0.02,
    pawAY: 0.1,
    pawBX: -0.2,
    pawBY: 0.14,
    pawCX: 0.68,
    pawCY: 0.34,
    pawDX: 0.52,
    pawDY: 0.2,
    arch: 0.13,
  },
  reach: {
    ...stand,
    hipX: -0.34,
    hipY: 0.68,
    chestX: 0.31,
    chestY: 0.5,
    headX: 0.58,
    headY: 0.58,
    tailA: 2.1,
    tailB: 0.06,
    sway: 0.05,
    ears: 0.8,
    maw: 0.8,
    pawAX: -0.62,
    pawAY: 0.28,
    pawBX: -0.48,
    pawBY: 0.34,
    pawCX: 0.66,
    pawCY: 0.02,
    pawDX: 0.52,
    pawDY: 0.08,
    arch: 0.05,
  },
  // Upright and still, as they sit on graves.
  sit: {
    ...stand,
    hipX: -0.24,
    hipY: 0.25,
    chestX: 0.12,
    chestY: 0.62,
    headX: 0.27,
    headY: 0.98,
    tilt: -0.16,
    tailA: 4.0,
    tailB: -0.2,
    sway: 0.09,
    hip: 0.205,
    ears: 0.05,
    pawAX: 0.08,
    pawBX: 0.03,
    pawCX: 0.23,
    pawDX: 0.11,
    arch: 0.07,
    maw: 0.06,
  },
  // The back goes up, every hair on it stands, and it spits.
  bow: {
    ...stand,
    hipX: -0.27,
    hipY: 0.66,
    chestX: 0.23,
    chestY: 0.6,
    headX: 0.5,
    headY: 0.62,
    tilt: 0.05,
    tailA: 1.75,
    tailB: 0.05,
    pawAX: -0.32,
    pawBX: -0.22,
    pawCX: 0.34,
    pawDX: 0.24,
    maw: 1,
    ears: 1,
    arch: 0.17,
  },
};

// How large its head is.
const SKULL = 1.42;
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
    // Where it looks, -1..1 across and up.
    this.look = [0, 0];
    this.paw = null;
    // a.xy b.xy, and the two radii, how far down the limb, and how far round it
    // the skin of the others melts into its own.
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
    const put = (u, v, r1, r2, part, melt) => {
      bones.set([u[0], u[1], v[0], v[1]], 4 * n);
      girth.set([r1, r2, part, melt], 4 * n);
      n++;
    };
    const tube = (a, b, r1, r2, part, za = 0, zb = za, melt = 0.45 * (r1 + r2)) =>
      put(flat(a, za), flat(b, zb), r1, r2, part, melt);
    const bob = 0.012 * Math.cos(4 * Math.PI * this.stride) * gait,
      breath = 0.006 * Math.sin(2.2 * t);
    const sink = walked ? walked.rear * gait : bob + 0.018 * Math.sin(2 * Math.PI * this.stride) * gait,
      lift = walked ? walked.front * gait : -bob;
    const hip = [p.hipX, p.hipY + sink],
      chest = [p.chestX, p.chestY + lift + breath];
    const mid = lerp(hip, chest, 0.5);
    mid[1] += 2 * p.arch;
    const head = [
      p.headX + 0.012 * Math.sin(4 * Math.PI * this.stride) * gait,
      p.headY + (walked ? walked.lag * gait : 0.6 * bob) + breath,
    ];
    // Haunch, a drawn-in waist, a deep chest. Sitting, the belly sinks between the legs.
    const sunk = Math.max(0, p.hip - 0.15),
      wide = [p.hip, 0.108 + 1.2 * sunk, 0.115 + breath + sunk, 0.14 + breath + 0.4 * sunk, 0.125];
    let from = hip;
    for (let i = 1; i <= torso; i++) {
      const q = i / torso,
        to = lerp(lerp(hip, mid, q), lerp(mid, chest, q), q);
      tube(from, to, wide[i - 1], wide[i], 0.1 * i, 0, 0, 0.05);
      from = to;
    }
    tube([chest[0] + 0.03, chest[1] + 0.03], [head[0] - 0.05, head[1] - 0.01], 0.105, 0.075, 0.6, 0, 0, 0.09);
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
      const r = hind ? 0.75 * p.hip : 0.078;
      const top = hind ? [hip[0] - 0.02, hip[1] - 0.06] : [chest[0] + 0.02, chest[1] - 0.07];
      const lift = clamp(foot[1] * 3);
      let wrist = hind
        ? [foot[0] - 0.1 - 0.05 * lift, foot[1] + 0.2]
        : [foot[0] - 0.02 - 0.05 * lift * (1 - gait), foot[1] + 0.13 - 0.04 * lift];
      if (stepped) wrist = lerp(wrist, [foot[0] + stepped.joint[0], foot[1] + stepped.joint[1]], gait);
      const knee = joint(top, wrist, 0.235, hind ? 0.215 : 0.21, hind ? 1 : -1);
      tube(top, knee, r, hind ? 0.05 : 0.042, 0, 0.6 * z, z, 0.06);
      tube(knee, wrist, hind ? 0.046 : 0.04, 0.026, 0.34, z);
      tube(wrist, [foot[0], foot[1] + 0.036], 0.027, 0.03, 0.7, z);
      tube([foot[0] - 0.01, foot[1] + 0.034], [foot[0] + 0.075, foot[1] + 0.026], 0.036, 0.024, 0.95, z);
    }
    let a = p.tailA,
      x = hip[0] - 0.08,
      y = hip[1] + 0.03;
    for (let i = 0; i < tail; i++) {
      const q = i / tail;
      a = p.tailA + p.tailB * i * (0.4 + q) * 1.35 + p.sway * (0.3 + 2.2 * q) * Math.sin(1.7 * t - 3.4 * q);
      const u = x + 0.1 * Math.cos(a),
        v = y + 0.1 * Math.sin(a);
      const r = (k) => 0.024 + 0.026 * (1 - k) ** 1.4;
      tube([x, y], [u, v], r(q), r(q + 1 / tail), q, 0.05 * q * Math.sin(1.4 * t), undefined, i ? 0.02 : 0.09);
      x = u;
      y = v;
    }
    // The head has its own frame: ahead, up, and to its left. It is always some
    // way towards us, and turns past us when the body goes round.
    const over = clamp(0.6 + (Math.PI - 1.2) * (this.yaw / Math.PI) - 0.55 * this.look[0], 0.42, Math.PI - 0.42),
      nod = p.tilt + 0.32 * this.look[1] + 0.7 * this.pitch;
    const ch = Math.cos(over),
      sh = Math.sin(over),
      cn = Math.cos(nod),
      sn = Math.sin(nod);
    const h = flat(head, 0.02);
    const skull = (X, Y, Z) => {
      const ahead = SKULL * (X * cn - Y * sn),
        up = SKULL * (X * sn + Y * cn);
      return [h[0] + ahead * ch - SKULL * Z * sh, h[1] + up];
    };
    const bone = (a, b, r1, r2, part, melt) =>
      put(skull(...a), skull(...b), SKULL * r1, SKULL * r2, part, SKULL * melt);
    const gape = clamp(p.maw, 0, 1.1);
    // A round skull, wide at the cheeks, a short muzzle over a thin jaw.
    bone([-0.02, 0.002, -0.03], [-0.02, 0.002, 0.03], 0.079, 0.079, 0.2, 0.08);
    bone([0.03, -0.016, 0], [0.1, -0.034, 0], 0.052, 0.034, 0.5, 0.035);
    bone([0.0, -0.045, 0], [0.09 - 0.04 * gape, -0.076 - 0.1 * gape, 0], 0.045, 0.024, 0.5, 0.02);
    const lay = clamp(p.ears, 0, 1);
    for (const s of [-1, 1])
      bone([-0.03, 0.05, 0.052 * s], [-0.045 - 0.12 * lay, 0.2 - 0.085 * lay, 0.088 * s], 0.05, 0.001, 0.9, 0.016);
    // Two slits: from the bridge of the nose, up and out.
    const open = clamp(p.open * (1 - this.blink));
    for (const s of [-1, 1]) {
      const seen = smooth(-0.12, 0.3, 0.75 * sh + 0.66 * s * ch);
      bone([0.066, 0.0, 0.018 * s], [0.03, 0.034, 0.07 * s], 0.0125 * open, 0.004 * open, seen * open, 0);
    }
    for (const s of [-1, 1]) {
      bone([0.106, -0.064, 0.023 * s], [0.1, -0.09 - 0.05 * gape, 0.02 * s], 0.006, 0.0005, 1, 0);
      const low = [0.082 - 0.04 * gape, -0.07 - 0.088 * gape];
      bone([...low, 0.018 * s], [low[0] + 0.008, low[1] + 0.01 + 0.032 * gape, 0.018 * s], 0.006, 0.001, 1, 0);
    }
    this.head = [h[0], h[1], nod, gape];
    this.near = near;
    this.mood = [p.ears, open, gape];
  }
  // The line of its back from the tip of the tail over the skull and down a fore
  // leg, for the wire that becomes it. Flat x, y pairs.
  line() {
    const { bones } = this,
      out = [],
      end = (i, far) => out.push(bones[4 * i + 2 * far], bones[4 * i + 2 * far + 1]);
    for (let i = TAIL + tail - 1; i >= TAIL; i -= 2) end(i, 1);
    for (let i = 0; i < torso; i++) end(i, 1);
    end(HEAD, 0);
    end(HEAD + 4, 1);
    end(HEAD + 4, 1);
    end(HEAD, 1);
    end(HEAD + 1, 1);
    end(HEAD + 1, 1);
    end(HEAD + 2, 0);
    end(NECK, 0);
    for (let i = 0; i < 4; i++) end(LEGS + 8 + i, 1);
    return out;
  }
}

export const catGLSL = /* glsl */ `
uniform vec4 bone[${BONES}],girth[${BONES}],catHead,catMood,catEyes;
float limb(vec2 p,vec4 b,vec2 r,out float h){
  vec2 a=p-b.xy,d=b.zw-b.xy;
  h=clamp(dot(a,d)/max(1e-5,dot(d,d)),0.,1.);
  return length(a-d*h)-mix(r.x,r.y,h);
}
// Adds bones to one skin. d: distance to it. lie.xy: place along and across the
// coat, lie.z: how far down the limb, all of them times lie.w.
void skin(vec2 p,int from,int to,inout float d,inout vec4 lie){
  for(int i=from;i<to;i++){
    float h;
    vec4 b=bone[i],g=girth[i];
    float e=limb(p,b,g.xy,h);
    // Too far off to shape the skin here.
    if(e>.16){d=min(d,e);continue;}
    vec2 t=b.zw-b.xy;float l=max(length(t),1e-4);t/=l;
    float w=exp(-26.*e);
    lie+=w*vec4(dot(p-b.xy,t)+float(i-from)*.17,t.x*(p.y-b.y)-t.y*(p.x-b.x),g.z,1.);
    float k=max(g.w,1e-4),m=max(k-abs(d-e),0.)/k;
    d=min(d,e)-m*m*k*.25;
  }
}
`;
