import { clamp, mix, random, shuffled, smooth } from '../../random.js';
import { haze, room, stage } from './studio.js';

// The old picture stands still, then the camera walks round it: it was painted
// on hundreds of splinters, balls and rods hanging at very different depths and
// only made a picture from that one spot. From the far end of the walk the same
// splinters line up into the new one.
//
// The walk is an arc about an upright axis. A plane through both ends of it cuts
// either frame in a straight line, so the frames are ruled into the same rows
// and any cell of a row in one can be the same splinter as any cell of that row
// in the other: two rays in a plane always meet. Each splinter is a wedge with
// corners L, M, R. LM fills its cell of the old frame, MR its cell of the new,
// and each end of the walk sees the other face only from behind.
const swing = 1.3,
  rows = 9,
  columns = 13,
  balls = 34,
  beads = 190;

// Uneven cuts along a row, some of them slanted, some meeting in a point.
function cuts(rng, half, n) {
  const widths = Array.from({ length: n }, () => 0.35 + rng() ** 1.6 * 1.5);
  const total = widths.reduce((a, b) => a + b);
  const list = [[-half, -half]];
  let x = -half;
  for (let i = 0; i < n - 1; i++) {
    x += (2 * half * widths[i]) / total;
    const next = (2 * half * widths[i + 1]) / total,
      slack = 0.46 * Math.min((2 * half * widths[i]) / total, next);
    const lean = (rng() < 0.5 ? -1 : 1) * slack * (0.35 + 0.65 * rng());
    list.push([x - lean, x + lean]);
  }
  list.push([half, half]);
  return list;
}

export class Splinters {
  // Lengths are in plane units at the pivot, which is the origin.
  constructor(ax, ay, salt, hand, tilt) {
    const rng = random(Math.floor(salt * 1e5));
    Object.assign(this, { rng, hand, tilt, position: [], normal: [], face: [] });
    this.focal = 2.5 * Math.max(ax, ay);
    const c = Math.cos(tilt),
      s = Math.sin(tilt);
    this.half = Math.abs(ax * c) + Math.abs(ay * s);
    this.pole = this.focal / Math.tan(swing / 2);
    this.steep = 0;
    for (const [x, y] of [
      [ax, ay],
      [ax, -ay],
      [-ax, ay],
      [-ax, -ay],
    ])
      this.steep = Math.max(this.steep, Math.abs(c * y - s * x) / (this.pole - (c * x + s * y)));
    this.eyes = [-1, 1].map((side) => this.eye(side * 0.5 * swing));
    this.cut();
    this.scatter();
  }
  eye(angle) {
    return [this.focal * Math.sin(angle) * this.hand, 0, this.focal * Math.cos(angle)];
  }
  // Where the ray through x in the old frame meets the ray through y in the
  // new one, in row m.
  meet(x, y, m) {
    const { focal, pole, hand } = this;
    const a = swing / 2,
      c = Math.cos(a),
      s = Math.sin(a);
    // Directions of the two rays on the floor, seen from above.
    const ux = x * c + focal * s,
      uz = x * s - focal * c,
      vx = y * c - focal * s,
      vz = -y * s - focal * c;
    const t = (2 * focal * s * vz) / (ux * vz - uz * vx);
    return [hand * (-focal * s + t * ux), t * m * (pole - x), focal * c + t * uz];
  }
  cut() {
    const { rng, half, pole, steep } = this;
    const across = half > 1.4 ? columns : Math.round(columns * 0.62),
      along = half > 1.4 ? rows : Math.round(rows * 1.5);
    const levels = Array.from({ length: along + 1 }, (_, i) => {
      const loose = i && i < along ? 0.55 * (rng() - 0.5) : 0;
      return steep * ((2 * (i + loose)) / along - 1);
    });
    // A cut is straight in the picture. Find it on a line between two rows.
    const at = ([low, high], a, b, m, side) => {
      const y0 = a * (pole - side * low),
        y1 = b * (pole - side * high);
      // y0+(y1-y0)k = m(pole-side(low+(high-low)k))
      const k = (m * (pole - side * low) - y0) / (y1 - y0 + m * side * (high - low));
      return low + (high - low) * k;
    };
    for (let i = 0; i < along; i++) {
      const a = levels[i],
        b = levels[i + 1],
        mid = mix(a, b, 0.35 + 0.3 * rng());
      const lists = [1, -1].map((side) => {
        const list = cuts(rng, half, across);
        const small = shuffled([...Array(across).keys()], rng).slice(0, Math.round(across * 0.45));
        const parts = [[], [], []];
        for (let j = 0; j < across; j++) {
          const [l, r] = [list[j], list[j + 1]];
          if (small.includes(j)) {
            const lm = at(l, a, b, mid, side),
              rm = at(r, a, b, mid, side);
            parts[1].push([l[0], lm, r[0], rm]);
            parts[2].push([lm, l[1], rm, r[1]]);
          } else parts[0].push([l[0], l[1], r[0], r[1]]);
        }
        return parts;
      });
      const bands = [
        [a, b],
        [a, mid],
        [mid, b],
      ];
      for (let k = 0; k < 3; k++) {
        const there = shuffled(lists[1][k], rng);
        lists[0][k].forEach((cell, j) => this.wedge(cell, there[j], bands[k]));
      }
    }
  }
  wedge(old, next, [a, b]) {
    // Closed like a leaf, or open like a tent that shows both pictures at once.
    const open = 0.25 + 0.75 * this.rng();
    const [l, m, r] = [[], [], []];
    [a, b].forEach((row, i) => {
      const x0 = old[i],
        x1 = old[i + 2],
        y0 = next[i],
        y1 = next[i + 2];
      l.push(this.meet(x0, mix(y1, y0, open), row));
      m.push(this.meet(x1, y0, row));
      r.push(this.meet(mix(x0, x1, open), y1, row));
    });
    const loose = this.rng();
    this.leaf(l, m, 0, loose);
    this.leaf(m, r, 1, loose);
  }
  leaf([a, b], [c, d], side, loose) {
    this.triangle(
      [a, c, d],
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      side,
      loose
    );
    this.triangle(
      [a, d, b],
      [
        [0, 0],
        [1, 1],
        [0, 1],
      ],
      side,
      loose
    );
  }
  triangle([a, b, c], corners, side, loose) {
    const u = b.map((v, i) => v - a[i]),
      v = c.map((v, i) => v - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n);
    if (size < 1e-9) return;
    const eye = this.eyes[side];
    const facing = n.reduce((sum, v, i) => sum + v * (eye[i] - a[i]), 0) < 0 ? -1 : 1;
    [a, b, c].forEach((p, i) => {
      this.position.push(...p);
      this.normal.push(...n.map((v) => (facing * v) / size));
      this.face.push(...corners[i], side, loose);
    });
  }
  // Balls and rods hang in front of the rest. Wherever they are, each end of
  // the walk sees its own picture on them, so they need no place in the ruling.
  scatter() {
    const { rng, half, steep } = this;
    this.ball = [];
    this.rod = [];
    for (let i = 0; i < balls + beads; i++) {
      const spread = () => (2 * rng() - 1) * half;
      const x = spread(),
        y = clamp(x + (0.2 + 0.8 * rng()) * spread(), -half, half);
      const at = this.meet(x, y, (2 * rng() - 1) * steep * 0.92);
      const thin = i < balls && i % 3 === 0;
      const size = i < balls ? 0.045 + 0.13 * rng() ** 2 : 0.005 + 0.013 * rng();
      this.ball.push(...at, thin ? 0.012 + 0.016 * rng() : size);
      const turn = 6.28 * rng(),
        up = 2 * rng() - 1,
        long = thin ? 0.35 + 0.8 * rng() : 0;
      const flat = Math.sqrt(1 - up * up);
      this.rod.push(flat * Math.cos(turn) * long, up * long, flat * Math.sin(turn) * long);
    }
  }
}

const common = `
uniform mat4 viewA,viewB,viewNow;
uniform vec3 eyeA,eyeB,eye;
uniform float focal,away;
uniform sampler2D haze;
varying vec3 seenA,seenB,at,norm;
varying vec4 face;
varying float depth;
`;
const place = `
void put(vec3 p){
  at=p;
  vec3 a=(viewA*vec4(p,1.)).xyz,b=(viewB*vec4(p,1.)).xyz,v=(viewNow*vec4(p,1.)).xyz;
  seenA=vec3(focal*a.xy,-a.z);seenB=vec3(focal*b.xy,-b.z);
  depth=-v.z;
  float near=.04*focal,far=14.*focal;
  gl_Position=vec4(focal*v.xy/aspect,(depth*(far+near)-2.*far*near)/(far-near),depth);
}`;
const look = `
// Outside its frame a picture goes on as its own mirror image.
vec2 mirrored(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
vec3 paintA(){return was(mirrored(frame(seenA.xy/seenA.z)));}
vec3 paintB(){return will(mirrored(frame(seenB.xy/seenB.z)));}
vec3 air(){return textureLod(haze,gl_FragCoord.xy/(2.*aspect)*2./height,0.).rgb;}
vec3 lit(vec3 c,vec3 n,float gloss){
  vec3 v=normalize(eye-at),l=normalize(vec3(-.35*hand,.75,.6));
  float shade=.5+.62*max(dot(n,l),0.)+.12*n.y;
  float rim=pow(1.-abs(dot(n,v)),3.);
  float glint=pow(max(dot(reflect(-l,n),v),0.),28.);
  vec3 lamp=air()*3.+.12;
  vec3 k=c*shade+lamp*(gloss*(.55*rim+glint*(.8+pulse.w))+.05);
  // The far side of the cloud sinks into the air between.
  float fog=1.-exp(-max(depth/focal-.85,0.)*.75);
  return mix(c,mix(k*1.12,air()*.55,fog*.85),away);
}`;

export const anamorph = {
  name: 'anamorph',
  proxy: 'folds',
  seconds: 6.2,
  // Best between busy pictures: a calm one leaves its splinters blank.
  suits: (a, b) => 0.6 + 0.14 * (a[5] + b[5]) + 0.1 * Math.abs(a[3] - b[3]),
  make(kit) {
    const { T, renderer } = kit;
    const mine = Object.fromEntries(
      ['viewA', 'viewB', 'viewNow'].map((key) => [key, { value: new T.Matrix4() }])
    );
    for (const key of ['eyeA', 'eyeB', 'eye']) mine[key] = { value: new T.Vector3() };
    mine.focal = { value: 1 };
    mine.away = { value: 0 };
    const air = haze(kit);
    mine.haze = air.map;
    // Until it has gone, the old picture behind them hides the seams.
    const back = room(kit, { haze: mine.haze, away: mine.away }, 1.7);
    const cloud = new T.BufferGeometry();
    const splinters = kit.mesh(
      cloud,
      `${common}
      attribute vec4 sides;
      ${place}
      void main(){
        face=sides;norm=normal;
        // The beat breathes through the cloud while it hangs free.
        float k=away*(pulse.x*.05+pulse.w*.05)*(sides.w-.3);
        put(position*(1.+k));
      }`,
      `${common}
      ${look}
      void main(){
        bool front=dot(norm,eye-at)>0.;
        vec3 c=(face.z<.5)==front?paintA():paintB();
        vec3 n=front?norm:-norm;
        c=lit(c,n,.5);
        // A bright ground edge, as on cut glass.
        vec2 e=min(face.xy,1.-face.xy)/max(fwidth(face.xy),1e-5);
        float edge=1.-smoothstep(.4,1.7,min(e.x,e.y));
        c+=edge*away*(.1+.5*c)*(.6+.8*pulse.z);
        gl_FragColor=vec4(land(c),1.);
      }`,
      mine,
      { depth: true }
    );
    const round = new T.InstancedBufferGeometry();
    const sphere = new T.SphereGeometry(1, 28, 17);
    round.index = sphere.index;
    round.setAttribute('position', sphere.attributes.position);
    const spots = new T.InstancedBufferAttribute(new Float32Array((balls + beads) * 4), 4),
      axes = new T.InstancedBufferAttribute(new Float32Array((balls + beads) * 3), 3);
    round.setAttribute('spot', spots);
    round.setAttribute('axis', axes);
    round.instanceCount = balls + beads;
    const bodies = kit.mesh(
      round,
      `${common}
      attribute vec4 spot;
      attribute vec3 axis;
      ${place}
      void main(){
        vec3 p=position,n=p;
        float reach=length(axis);
        if(reach>0.){
          vec3 y=axis/reach,x=normalize(cross(y,vec3(.3,.1,.95))),z=cross(x,y);
          n=mat3(x,y,z)*p;
        }
        norm=n;face=vec4(0.);
        put(spot.xyz+n*spot.w+axis*sign(position.y));
      }`,
      `${common}
      ${look}
      void main(){
        vec3 n=normalize(norm);
        // Half is painted for one end of the walk and half for the other. The
        // border between them runs round the ball as we pass.
        float side=dot(n,normalize(eyeB-at)-normalize(eyeA-at));
        float line=mix(2.2,-2.2,ramp(.05,.95,q));
        float w=max(fwidth(side),1e-4);
        vec3 c=mix(paintA(),paintB(),smoothstep(line-w,line+w,side));
        gl_FragColor=vec4(lit(c,n,1.),1.);
      }`,
      mine,
      { depth: true }
    );
    const deep = stage(kit);
    const at = new T.Vector3(),
      up = new T.Vector3(),
      zero = new T.Vector3();
    // Look at the pivot from a point on the arc, lifted and further back.
    const aim = (matrix, eye, set, angle, lift, back) => {
      eye.set(Math.sin(angle) * set.hand * Math.cos(lift), Math.sin(lift), Math.cos(angle) * Math.cos(lift));
      eye.multiplyScalar(set.focal * back);
      up.set(0, 1, 0);
      matrix.lookAt(eye, zero, up).setPosition(eye).invert();
      matrix.premultiply(new T.Matrix4().makeRotationZ(set.tilt));
    };
    let set;
    return ({ next, pass, target, first }) => {
      const solid = deep.open(next);
      if (first || !set) {
        const { x, y } = kit.u.aspect.value;
        set = new Splinters(x, y, pass.salt, pass.hand, clamp(0.12 * pass.turn, -0.2, 0.2));
        // Frees the splinters of the last time.
        cloud.dispose();
        cloud.setAttribute('position', new T.Float32BufferAttribute(set.position, 3));
        cloud.setAttribute('normal', new T.Float32BufferAttribute(set.normal, 3));
        cloud.setAttribute('sides', new T.Float32BufferAttribute(set.face, 4));
        spots.array.set(set.ball);
        axes.array.set(set.rod);
        spots.needsUpdate = axes.needsUpdate = true;
        mine.focal.value = set.focal;
        aim(mine.viewA.value, mine.eyeA.value, set, -swing / 2, 0, 1);
        aim(mine.viewB.value, mine.eyeB.value, set, swing / 2, 0, 1);
      }
      const t = smooth(0, 1, smooth(0, 1, pass.q) * 0.6 + pass.q * 0.4);
      const arch = Math.sin(Math.PI * t) ** 2;
      mine.away.value = smooth(0, 0.16, t) * smooth(1, 0.84, t);
      aim(mine.viewNow.value, mine.eye.value, set, (t - 0.5) * swing, 0.2 * arch, 1 + 0.32 * arch);
      air.draw();
      renderer.autoClear = true;
      back(solid);
      renderer.autoClear = false;
      splinters(solid);
      bodies(solid);
      deep.show(target);
    };
  },
};
