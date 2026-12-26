import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { fieldsGLSL } from '../neural.js';
import { accents } from '../shaders.js';
import { reindeer, troupe } from '../reindeer.js';
import { along, course } from './globe.js';
import { atPane, inward, outward, shrink } from './doorway.js';

const { sin, cos } = Math;
export const riders = 8;
// Out of the window they come to the ring road round the carousel at `gate`, and
// follow it until their own pole comes by.
const gate = -1.5,
  ring = 3.85,
  spring = 1.12, // seconds from the table to the pane
  street = 1.7;
const pace = 0.66, // radians a second
  apart = 0.5,
  rise = 4, // seconds from the pole into the round
  grown = 3, // their size out in the room
  seated = 0.84,
  foot = 0.83 * grown;

// The round over the roofs: radius and height at an angle. `out` carries it
// through the glass and down to the table.
const round = (a, sway, out) => {
  const [r, y] = along(a);
  return [
    mix(5.95 + 0.28 * sin(2 * a + sway), r, out),
    mix(5.15 + 0.95 * sin(a + 0.7 * sway) + 0.3 * sin(3 * a - sway), y + foot, out),
  ];
};

const trail = /* glsl */ `
${fieldsGLSL}
${accents}
uniform vec4 herd[${riders}]; // angle, share of the flight, out, seconds since the leap
uniform vec2 course[128];
uniform float sway,clock,far;
uniform int carouselRow;
varying vec2 st;
varying vec3 ink;
void main(){
  int id=gl_InstanceID;
  vec4 h=herd[id%${riders}];
  vec4 a=texelFetch(neuralA,fieldCell(carouselRow,id),0),b=texelFetch(neuralB,fieldCell(carouselRow,id),0);
  // Struck off a hoof some time ago, and drifting ever since.
  float life=3.2,age=life*fract(float(id)*.618034+clock/life*(.9+.2*fract(float(id)*.37)));
  float u=h.x-age*${pace.toFixed(2)};
  float k=fract(u/6.2831853)*128.;
  vec2 ground=mix(course[int(k)&127],course[(int(k)+1)&127],fract(k));
  float r=mix(5.95+.28*sin(2.*u+sway),ground.x,h.z);
  float y=mix(5.15+.95*sin(u+.7*sway)+.3*sin(3.*u-sway)-.62,ground.y+.2,h.z);
  vec3 p=vec3(r*sin(u),y,r*cos(u));
  p+=vec3(a.y,.6*b.y,a.w)*(.12+.2*age)*(1.+h.z)-vec3(0.,.075*age*age,0.);
  float shine=h.y*step(age,h.w-2.6)*smoothstep(life,life*.35,age)*smoothstep(0.,.25,age);
  shine*=.4+.6*pow(.5+.5*sin(clock*(4.+2.*b.x)+float(id)),2.)+.7*strike.y;
  st=position.xy;
  ink=mix(vec3(1.,.5,.12),vec3(.75,.93,1.),smoothstep(.1,.9,a.z))*shine*1.5/(1.+.045*max(0.,far-11.));
  vec4 eye=viewMatrix*vec4(p,1.);
  eye.xy+=st*(.034+.022*b.w+.0016*far)*step(.001,shine);
  gl_Position=projectionMatrix*eye;
}
`;
const spark = /* glsl */ `
varying vec2 st;
varying vec3 ink;
void main(){
  float d=dot(st,st);
  gl_FragColor=vec4(ink*(exp(-9.*d)+.12*exp(-4.*d)*(1.-d)),1.);
}
`;

const jump = [0, 0.7, spring, 1.65, street + 0.5]; // when they pass each point of the leap

// The reindeer of the carousel. On the beat they let go of their poles one
// after another and gallop over the village. Out in the room they go round the
// table, and leave through its window for the carousel that stands outside.
export class Herd {
  constructor(w) {
    const rng = random(w.seed ^ 0x4e2d);
    this.codes = Array.from({ length: riders }, () => w.models.nets.carousel.sample(rng, 0.17));
    this.team = troupe(w, reindeer(), riders, {
      // Worn brass under the canopy gives way to the natural coat as
      // the stag leaves its pole. Keep the patina fixed on the casting.
      place: `float wear=.5+.26*sin(14.*position.x+9.*position.y)+.21*sin(21.*position.z-7.*position.x);
      vec3 brass=mix(vec3(.31,.126,.044),vec3(.84,.49,.17),wear);
      float metal=(1.-smoothstep(.1,.82,cue.x))*smoothstep(.015,.12,length(albedo));
      albedo=mix(albedo,brass*(.64+.36*min(1.,length(albedo))),metal);
      style=mix(style,vec3(1.,.69+.19*wear,0.),metal);`,
      // Moonlight in the village. In the room the fire is on their left and a
      // lamp over the table.
      finish: `outColor+=albedo*vec3(.2,.17,.15)*vCue.x*(1.-vCue.y);
      vec3 cozy=albedo*(vec3(.34,.24,.17)+vec3(1.15,.62,.3)*max(0.,dot(n,normalize(vec3(-.75,.35,.25))))+vec3(.5,.36,.24)*max(0.,n.y));
      outColor=mix(outColor,cozy+vec3(1.,.5,.2)*edge*.16+emissive,vCue.y);`,
    });
    this.team.matrixAutoUpdate = false;
    this.sway = uniform(TAU * rng());
    this.far = uniform(11);
    this.places = Array.from({ length: riders }, () => new T.Vector4());
    this.trail = noCull(
      billboards(2400, {}),
      shader(
        {
          ...w.uniforms,
          herd: uniform(this.places),
          sway: this.sway,
          far: this.far,
          course: uniform(course),
        },
        trail,
        spark,
        additive
      ),
      7
    );
    w.scene.add(this.team, this.trail);
    const coats = [
      [1.05, 0.95, 0.86],
      [1.75, 1.8, 1.95],
      [0.66, 0.5, 0.44],
    ];
    this.codes.forEach((c, i) => this.team.coat.array.set([...coats[i % 3], 1], 4 * i));
    this.wheel = -0.84 + 0.24 * rng();
    this.gait = 0;
    this.leaps = new Float32Array(riders).fill(-1);
    this.exits = new Float32Array(riders).fill(-1);
    this.spans = new Float32Array(riders); // how long the way home takes
    this.turns = new Float32Array(riders);
    this.out = new Float32Array(riders);
    this.matrix = new T.Matrix4();
    this.turn = new T.Quaternion();
    this.tilt = new T.Euler(0, 0, 0, 'YZX');
    this.size = new T.Vector3();
    this.at = Array.from({ length: riders }, () => new T.Vector3());
    this.points = jump.map(() => new T.Vector3());
    this.slopes = jump.map(() => new T.Vector3());
    this.rest();
  }
  rest() {
    this.leaps.fill(-1);
    this.exits.fill(-1);
    this.out.fill(0);
    this.lead = null;
    this.apart = apart;
    this.wait = 0;
  }
  pole(i) {
    return this.wheel - (TAU * i) / riders;
  }
  landed(i) {
    return this.exits[i] > this.spans[i];
  }
  // `call`: 1 to leap, 2 to go home by the window. `outside`: beyond the glass.
  // Returns who came home during this step.
  step(dt, air, d, call, outside) {
    const turn = dt * (0.074 + 0.017 * d[8] + 0.38 * air.level + 0.17 * air.accent.body);
    this.wheel += turn;
    this.gait += turn * (7.5 + 0.5 * d[11]);
    this.sway.value += dt * 0.07;
    this.wait += dt;
    if (this.lead !== null) this.lead += dt * pace;
    // Out on the table they spread, until there is always somebody in front.
    if (outside) this.apart = Math.min(TAU / riders, this.apart + 0.05 * dt);
    const clocks = call === 2 ? this.exits : this.leaps;
    const next = call ? clocks.indexOf(-1) : -1;
    const [soon, late] = call === 2 ? [0.42, 0.6] : [0.27, 0.46];
    if (next >= 0 && (next === 0 || (this.wait > soon && air.justBeat) || this.wait > late)) {
      clocks[next] = 0;
      this.wait = 0;
      if (call === 1 && next === 0) this.lead = this.pole(0);
      if (call === 2) {
        // Count how far round the pole will be by then.
        const meet = this.pole(next) + 1.5;
        const way = ((((meet - gate - 0.9) % TAU) + TAU) % TAU) + 0.9;
        this.spans[next] = street + 0.7 + way / 1.9;
        this.turns[next] = gate + way - meet;
      }
    }
    let home = -1;
    for (let i = 0; i < riders; i++) {
      if (this.leaps[i] >= 0) this.leaps[i] += dt;
      if (this.exits[i] >= 0) {
        const before = this.landed(i);
        this.exits[i] += dt;
        if (!before && this.landed(i)) home = i;
      }
      const go = this.leaps[i] >= 0 && outside > i * 0.36 ? 1 : 0;
      this.out[i] += clamp(go - this.out[i], -dt / 2.4, dt / 2.4);
    }
    if (this.exits.every((_, i) => this.landed(i))) this.rest();
    return home;
  }
  seat(i, stroke, d, lift) {
    const c = this.codes[i],
      phi = -(TAU * i) / riders;
    return (
      1.56 +
      0.12 * stroke.part(0, 0.5 + 0.43 * cos(phi), phi / TAU) +
      (0.15 + 0.045 * c[0] + 0.03 * d[9]) * sin(this.gait + 2 * phi + 0.49 * c[3]) +
      0.05 * lift
    );
  }
  locate(i, stroke, d, lift, ahead, out) {
    const leap = Math.max(0, this.leaps[i] + ahead);
    const flying = this.leaps[i] >= 0;
    const u = flying ? smooth(0, rise, leap) : 0;
    const pole = this.pole(i) + ahead * 0.35;
    const lane = (this.lead ?? 0) + ahead * pace - i * this.apart;
    const a = flying ? mix(pole, lane, u) : pole;
    const through = smooth(0, 1, this.out[i]);
    const [r, y] = round(a, this.sway.value, through);
    const stand = this.seat(i, stroke, d, lift);
    // Out from under the roof first, then up.
    const radius = mix(2.14, r, smooth(0, 0.55, u));
    const height = mix(stand, y, smooth(0.2, 0.85, u)) + 0.35 * sin(Math.PI * smooth(0, 0.3, u)) * (1 - u);
    out.set(radius * sin(a), height, radius * cos(a));
    return u;
  }
  // Round the carousel to the pole, in the yard.
  street(i, x, seat, out) {
    const v = clamp((x - street) / (this.spans[i] - street)),
      u = 1 - (1 - v) ** 1.7;
    const a = mix(gate, this.pole(i) + this.turns[i], x < street ? (0.5 * (x - street)) / this.spans[i] : u);
    const r = mix(ring, 2.14, smooth(0.62, 1, v));
    return out.set(r * sin(a), mix(1.75 + 0.45 * sin(3 * v + i), seat, smooth(0.45, 1, v)), r * cos(a));
  }
  // From the table through the pane and into the street.
  escape(i, stroke, d, lift, ahead, out) {
    const x = this.exits[i] + ahead,
      seat = this.seat(i, stroke, d, lift);
    const { points: p, slopes: m } = this;
    const last = jump.length - 1;
    if (x >= jump[last]) return this.street(i, x, seat, out);
    const c = this.codes[i];
    this.locate(i, stroke, d, lift, ahead, p[0]);
    p[0].applyMatrix4(outward);
    atPane(-0.12 + 0.12 * c[1], -0.34, -0.5, p[1]);
    atPane(-0.3 + 0.16 * c[1], -0.06 + 0.1 * c[2], 0, p[2]);
    atPane(-0.2 + 0.2 * c[1], 0.2 + 0.1 * c[2], 1.05, p[3]);
    this.street(i, jump[last], seat, p[last]);
    this.street(i, jump[last] + 0.05, seat, m[last])
      .sub(p[last])
      .multiplyScalar(20);
    m[0].set(0, 0.5, 0);
    for (let k = 1; k < last; k++)
      m[k]
        .copy(p[k + 1])
        .sub(p[k - 1])
        .divideScalar(jump[k + 1] - jump[k - 1]);
    let k = 0;
    while (x > jump[k + 1]) k++;
    const h = jump[k + 1] - jump[k],
      s = clamp((x - jump[k]) / h),
      s2 = s * s,
      s3 = s2 * s;
    return out
      .copy(p[k])
      .multiplyScalar(2 * s3 - 3 * s2 + 1)
      .addScaledVector(m[k], h * (s3 - 2 * s2 + s))
      .addScaledVector(p[k + 1], 3 * s2 - 2 * s3)
      .addScaledVector(m[k + 1], h * (s3 - s2));
  }
  // `yard`: the matrices are for the world outside the window.
  show(stroke, d, lift, distance, yard, company) {
    const { team, matrix, turn, tilt, size } = this;
    this.far.value = distance;
    team.count = company > 0 ? riders : 1;
    const next = new T.Vector3();
    for (let i = 0; i < riders; i++) {
      const at = this.at[i],
        c = this.codes[i];
      const leaving = this.exits[i] >= 0 && !this.landed(i),
        settled = this.exits[i] >= 0 && !leaving;
      let u, s, room;
      if (leaving) {
        const x = this.exits[i];
        this.escape(i, stroke, d, lift, 0, at);
        this.escape(i, stroke, d, lift, 0.05, next);
        const v = clamp((x - street) / (this.spans[i] - street));
        u = 1 - smooth(0.6, 1, v);
        // They grow all the way, or they would be mice out there.
        s = Math.exp(mix(Math.log(grown * shrink), Math.log(seated * 1.15), smooth(0, 1.7, x)));
        s = mix(s, seated, 1 - u);
        room = 1 - smooth(0.75, 1.5, x);
      } else if (settled) {
        const a = this.pole(i);
        at.set(2.14 * sin(a), this.seat(i, stroke, d, lift), 2.14 * cos(a));
        next.set(2.14 * sin(a + 0.02), at.y, 2.14 * cos(a + 0.02));
        u = room = 0;
        s = seated;
      } else {
        u = this.locate(i, stroke, d, lift, 0, at);
        this.locate(i, stroke, d, lift, 0.06, next);
        room = smooth(0, 1, this.out[i]);
        s = mix(mix(seated, 1.18, u), grown, room);
      }
      next.sub(at);
      const flat = Math.hypot(next.x, next.z);
      const free = smooth(0, 0.12, u);
      const phi = -(TAU * i) / riders;
      const rock = 0.085 * cos(this.gait + 2 * phi + 0.49 * c[3]) + 0.05 * c[2];
      const most = leaving ? 0.42 : 0.75;
      const climb = clamp(Math.atan2(next.y, flat), -most, most);
      tilt.set(-0.2 * u * (1 - 0.5 * room), Math.atan2(-next.z, next.x), mix(rock, climb, free));
      turn.setFromEuler(tilt);
      const reveal = i ? smooth(0.07 * (i - 1), 0.51 + 0.07 * (i - 1), company) : 1;
      matrix.compose(at, turn, size.setScalar(s * Math.max(0.001, reveal)));
      const abroad = leaving || settled;
      if (yard && !abroad && this.leaps[i] >= 0) matrix.premultiply(outward);
      if (!yard && abroad) matrix.premultiply(inward);
      team.setMatrixAt(i, matrix);
      const beat = 0.13 * c[3] + 0.3 * i + (this.leaps[i] > 0 ? 1.75 * this.leaps[i] : 0);
      team.pose.array.set([beat, mix(0.72, 1, free), 0, 0], 4 * i);
      team.cue.array.set([u, room, 0, 0], 4 * i);
      this.places[i].set(
        (this.lead ?? 0) - i * this.apart,
        abroad ? 0 : smooth(0.7, 1, u),
        smooth(0, 1, this.out[i]),
        Math.max(0, this.leaps[i])
      );
    }
    team.send();
    this.trail.visible = this.lead !== null;
  }
}
