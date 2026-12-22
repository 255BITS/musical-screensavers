import * as T from 'three';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { fieldsGLSL } from '../neural.js';
import { accents } from '../shaders.js';
import { reindeer, troupe } from '../reindeer.js';
import { along, course } from './globe.js';

const { sin, cos } = Math;
export const riders = 8;
const pace = 0.66, // radians a second
  apart = 0.5,
  rise = 4.4, // seconds from the pole into the round
  settle = 4.2,
  grown = 2.35, // their size out in the room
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

// The reindeer of the carousel. On the beat they let go of their poles one
// after another, gallop over the village, and come back to their places.
export class Herd {
  constructor(w) {
    const rng = random(w.seed ^ 0x4e2d);
    this.codes = Array.from({ length: riders }, () => w.models.nets.carousel.sample(rng, 0.17));
    this.team = troupe(w, reindeer(), riders, {
      // Painted wood on the pole, warm fur in the air.
      finish:
        'outColor*=1.-.42*vCue.y;outColor+=albedo*vec3(.3,.25,.21)*vCue.x*(1.-.6*vCue.y)+vec3(1.,.62,.3)*fresnel*.5*vCue.x;',
    });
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
      [1.12, 0.98, 0.86],
      [2.1, 2.3, 2.7],
      [0.6, 0.42, 0.36],
    ];
    this.codes.forEach((c, i) => this.team.coat.array.set([...coats[i % 3], 1], 4 * i));
    this.wheel = TAU * rng();
    this.gait = 0;
    this.leaps = new Float32Array(riders).fill(-1);
    this.homes = new Float32Array(riders).fill(-1);
    this.angles = new Float32Array(riders);
    this.out = new Float32Array(riders);
    this.matrix = new T.Matrix4();
    this.turn = new T.Quaternion();
    this.tilt = new T.Euler(0, 0, 0, 'YZX');
    this.size = new T.Vector3();
    this.at = Array.from({ length: riders }, () => new T.Vector3());
    this.rest();
  }
  rest() {
    this.leaps.fill(-1);
    this.homes.fill(-1);
    this.out.fill(0);
    this.lead = null;
    this.apart = apart;
    this.wait = 0;
  }
  pole(i) {
    return this.wheel - (TAU * i) / riders;
  }
  // `call`: 1 to leap, -1 to come home. `outside`: beyond the glass.
  step(dt, air, d, call, outside) {
    this.wheel += dt * (0.263 + 0.091 * d[8] + 0.18 * air.level + 0.205 * air.accent.body);
    this.gait += dt * (1.964 + 0.613 * d[11] + 1.05 * air.level + 0.573 * air.pulse);
    this.sway.value += dt * 0.07;
    this.wait += dt;
    if (this.lead !== null) this.lead += dt * pace;
    // Out on the table they spread, until there is always somebody in front.
    if (outside) this.apart = Math.min(TAU / riders, this.apart + 0.035 * dt);
    const clocks = call > 0 ? this.leaps : this.homes;
    const next = clocks.indexOf(-1);
    const ready = call > 0 || (call < 0 && this.leaps[riders - 1] > rise);
    if (ready && next >= 0 && (next === 0 || (this.wait > 0.3 && air.justBeat) || this.wait > 0.62)) {
      clocks[next] = 0;
      this.wait = 0;
      if (call > 0 && next === 0) this.lead = this.pole(0);
      if (call < 0) {
        // His pole comes round to meet him. Choose the turn that lies ahead.
        const from = this.lead - next * this.apart + 1.6;
        this.angles[next] = Math.ceil((from - this.pole(next)) / TAU) * TAU;
      }
    }
    for (let i = 0; i < riders; i++) {
      if (this.leaps[i] >= 0) this.leaps[i] += dt;
      if (this.homes[i] >= 0) this.homes[i] += dt;
      const go = outside > i * 0.42 ? 1 : 0;
      this.out[i] += clamp(go - this.out[i], -dt / 2.6, dt / 2.6);
    }
    if (this.homes[riders - 1] > settle) this.rest();
  }
  locate(i, stroke, d, lift, ahead, out) {
    const c = this.codes[i],
      phi = -(TAU * i) / riders,
      leap = Math.max(0, this.leaps[i] + ahead),
      home = this.homes[i] >= 0 ? this.homes[i] + ahead : 0;
    const u = smooth(0, rise, leap) * (1 - smooth(0, settle, home));
    const flying = this.leaps[i] >= 0;
    const pole = this.pole(i) + ahead * 0.35;
    const lane = (this.lead ?? 0) + ahead * pace - i * this.apart;
    const a =
      home > 0
        ? mix(lane, pole + this.angles[i], smooth(0, settle, home))
        : flying
          ? mix(pole, lane, smooth(0, rise, leap))
          : pole;
    const through = smooth(0, 1, this.out[i]);
    const [r, y] = round(a, this.sway.value, through);
    const stand =
      1.56 +
      0.12 * stroke.part(0, 0.5 + 0.43 * cos(phi), phi / TAU) +
      (0.15 + 0.045 * c[0] + 0.03 * d[9]) * sin(this.gait + 2 * phi + 0.49 * c[3]) +
      0.05 * lift;
    // Out from under the roof first, then up.
    const radius = mix(2.14, r, smooth(0, 0.55, u));
    const height = mix(stand, y, smooth(0.2, 0.85, u)) + 0.35 * sin(Math.PI * smooth(0, 0.3, u)) * (1 - u);
    out.set(radius * sin(a), height, radius * cos(a));
    return u;
  }
  show(stroke, d, lift, distance) {
    const { team, matrix, turn, tilt, size } = this;
    this.far.value = distance;
    const next = new T.Vector3();
    for (let i = 0; i < riders; i++) {
      const at = this.at[i],
        c = this.codes[i];
      const u = this.locate(i, stroke, d, lift, 0, at);
      this.locate(i, stroke, d, lift, 0.06, next);
      next.sub(at);
      const flat = Math.hypot(next.x, next.z);
      const free = smooth(0, 0.12, u);
      const phi = -(TAU * i) / riders;
      const rock = 0.085 * cos(this.gait + 2 * phi + 0.49 * c[3]) + 0.05 * c[2];
      const climb = clamp(Math.atan2(next.y, flat), -0.75, 0.75);
      tilt.set(-0.2 * u, Math.atan2(-next.z, next.x), mix(rock, climb, free));
      turn.setFromEuler(tilt);
      const s = mix(mix(0.84, 1.18, u), grown, smooth(0, 1, this.out[i]));
      matrix.compose(at, turn, size.setScalar(s));
      team.setMatrixAt(i, matrix);
      const beat = 0.13 * c[3] + 0.3 * i + (this.leaps[i] > 0 ? 1.9 * this.leaps[i] : 0);
      team.pose.array.set([beat, mix(0.72, 1, free), 0, i === 0 ? 1 : 0], 4 * i);
      team.cue.array.set([u, smooth(0, 1, this.out[i]), 0, 0], 4 * i);
      this.places[i].set(
        (this.lead ?? 0) - i * this.apart,
        smooth(0.7, 1, u),
        smooth(0, 1, this.out[i]),
        Math.max(0, this.leaps[i])
      );
    }
    team.send();
    this.trail.visible = this.lead !== null;
  }
}
