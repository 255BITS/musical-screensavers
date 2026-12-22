import * as T from 'three';
import { sheet } from './stage.js';
import { TAU, clamp, mix, smooth } from '../random.js';

// The great cat is nothing but the band. It is wound like the peel of an apple:
// up from the tip of the tail, round the haunches and the chest, over the ears,
// and between its own turns all the way down again. So it is hollow, and the sun
// sits in it like the flame of a lantern.
const ground = -3.8;
export const heart = [0, -2.3, 0];
const facing = -0.42;
const headAt = [0, 0.1, 0.42],
  headSize = [1.34, 1.12, 1.16],
  neck = [0, -0.9, 0.12],
  tall = 2.9;
// Turns are counted in rows, two to a lap: tail, trunk, head.
const tailRows = 13,
  trunkRows = 6,
  rows = tailRows + trunkRows + 7;
const elevations = [-46, -18, 9, 38, 62, 90].map((x) => (x * TAU) / 360);

const bump = (x, wide) => Math.exp(-((x / wide) ** 2));
const table = (list, t) => {
  const x = clamp(t) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(x)),
    f = smooth(0, 1, x - i);
  return mix(list[i], list[i + 1], mix(x - i, f, 0.4));
};
// a: 0 is straight ahead, a quarter turn is its left side.
const around = (a) => ((((a / TAU) % 1) + 1.5) % 1) - 0.5;

function trunk(y, a) {
  const t = (y - ground) / tall;
  let wide = table([1.36, 1.5, 1.53, 1.46, 1.34, 1.18, 0.98, 0.8], t),
    deep = table([1.45, 1.62, 1.62, 1.5, 1.36, 1.2, 1.0, 0.82], t),
    z = table([-0.22, -0.22, -0.16, -0.05, 0.06, 0.16, 0.2, 0.2], t);
  const side = Math.abs(around(a)) * TAU;
  // Haunches, the chest, and two paws put down in front.
  let r = 1 + 0.1 * bump(side - 1.3, 0.5) * bump(t - 0.16, 0.2);
  r += 0.08 * bump(side, 0.6) * bump(t - 0.68, 0.2) - 0.07 * bump(side, 0.5) * bump(t - 0.3, 0.2);
  r += 0.3 * smooth(0.27, 0.1, t) * bump(side - 0.33, 0.2) ** 0.8;
  return [wide * r * Math.sin(a), y, z + deep * r * Math.cos(a)];
}
function head(e, a) {
  const x = Math.cos(e) * Math.sin(a),
    y = Math.sin(e),
    z = Math.cos(e) * Math.cos(a);
  const muzzle = 0.17 * Math.exp(-(x * x + (y + 0.27) ** 2) / 0.1) * smooth(0, 0.5, z);
  const p = [x * headSize[0], y * headSize[1], z * (headSize[2] + muzzle)];
  // Ears: here the band runs out to a point and back.
  for (const s of [-1, 1]) {
    const off = Math.hypot(1.0 * (around(a) - s * 0.215) * TAU, 1.25 * (e - 0.69));
    const k = Math.exp(-((off / 0.36) ** 1.5));
    p[0] += s * 0.56 * k;
    p[1] += 1.12 * k;
    p[2] += 0.1 * k;
  }
  return p.map((v, i) => v + headAt[i]);
}
// The tail lies on the floor, comes round to our side and lifts its tip.
const course = [
  [2.62, -1.5, 0.95],
  [2.86, -1.98, 0.9],
  [2.74, -2.62, 0.78],
  [2.42, -3.18, 0.55],
  [2.1, -3.5, 0.05],
  [1.72, -3.54, -0.62],
  [1.02, -3.52, -1.12],
  [0.3, -3.45, -1.2],
];
function tail(t, a) {
  const x = clamp(t) * (course.length - 1),
    i = Math.min(course.length - 2, Math.floor(x)),
    f = x - i;
  const [b, c, d, g] = [-1, 0, 1, 2].map((k) => course[clamp(i + k, 0, course.length - 1)]);
  const at = [],
    way = [];
  for (let k = 0; k < 3; k++) {
    const [p, q] = [(d[k] - b[k]) / 2, (g[k] - c[k]) / 2];
    const h = 3 * (d[k] - c[k]) - 2 * p - q,
      j = 2 * (c[k] - d[k]) + p + q;
    at.push(c[k] + f * (p + f * (h + f * j)));
    way.push(p + f * (2 * h + 3 * f * j));
  }
  const l = Math.hypot(...way);
  const [wx, wy, wz] = way.map((v) => v / l);
  // Two directions across it: one level, one square to both.
  const m = Math.hypot(wx, wz);
  const u = [wz / m, 0, -wx / m],
    v = [-wx * wy, wx * wx + wz * wz, -wz * wy].map((q) => q / m);
  const r = mix(0.2, 0.27, smooth(0, 1, t)) * Math.sqrt(clamp(t * 14));
  return at.map((p, k) => p + r * (Math.cos(a) * u[k] + Math.sin(a) * v[k]));
}
const lerp = (p, q, f) => p.map((v, i) => mix(v, q[i], f));
// A place on the skin: which row, and how far round.
function skin(row, a, own = row) {
  row = clamp(row, 0, rows);
  const onTail = () => tail(row / tailRows, a);
  const onTrunk = () => trunk(ground + 0.24 + 0.455 * (row - tailRows - 1), a);
  // The lowest lap stands upright on the floor, whatever comes before it.
  if (row < tailRows + 1 && own >= tailRows + 0.7) return onTrunk();
  if (row < tailRows) return onTail();
  if (row < tailRows + 1) return lerp(onTail(), onTrunk(), smooth(0, 1, row - tailRows));
  const top = tailRows + trunkRows + 1;
  if (row < top) return onTrunk();
  const x = clamp(row - top - 1, 0, 5),
    i = Math.min(4, Math.floor(x));
  const p = head(mix(elevations[i], elevations[i + 1], x - i), a);
  return row < top + 1 ? lerp(onTrunk(), p, smooth(0, 1, row - top)) : p;
}
// In front the rows lie level, so that a face fits on them. They climb behind.
function climb(lap, strand) {
  const level = smooth(tailRows + trunkRows - 2, tailRows + trunkRows + 0.5, 2 * lap);
  lap += strand / 2;
  const whole = Math.floor(lap),
    f = lap - whole;
  const eased = mix(f, smooth(0.22, 0.78, f), mix(0.25, 0.88, level));
  const plain = Math.max(smooth(1.5, 0.5, lap), smooth(rows / 2 - 1, rows / 2 - 0.6, lap - strand / 2));
  return Math.max(0, 2 * (whole + mix(eased, f, plain)) - strand);
}

const limits = [1.5, 2.6, 4, 5];
export class GreatCat {
  constructor(samples) {
    // One strand goes up, the other comes down between its rows.
    const fine = 3000,
      points = [];
    const add = (strand, lap) => {
      const a = TAU * lap + strand * Math.PI,
        row = climb(lap, strand);
      const above = skin(row + 0.5, a, row),
        below = skin(row - 0.5, a, row);
      const up = above.map((v, i) => v - below[i]);
      const onHead = smooth(tailRows + trunkRows - 0.6, tailRows + trunkRows + 1.4, row);
      const cover = mix(0.66, 0.94, onHead);
      const s = strand ? 1 : -1;
      const brow = 1 - 0.2 * bump(row - (rows - 3), 0.6) * smooth(0.6, 1, Math.cos(a));
      points.push({
        at: skin(row, a),
        across: up.map((v) => s * v),
        wide: 0.5 * cover * brow * Math.min(0.62, Math.hypot(...up)),
        head: smooth(tailRows + trunkRows - 1, tailRows + trunkRows + 1.2, row),
        tail: smooth(tailRows, 0, row) ** 1.4,
        ear: row > rows - 5 ? Math.max(0, skin(row, a)[1] - headAt[1] - 1.02) : 0,
      });
    };
    const last = rows / 2 - 0.02;
    for (let i = 0; i <= fine; i++) add(0, (last * i) / fine);
    for (let i = fine; i >= 0; i--) add(1, (last * i) / fine);
    // More steps where it bends more.
    const at = [0];
    for (let i = 1; i < points.length; i++) {
      const p = points[i],
        d = Math.hypot(...p.at.map((v, k) => v - points[i - 1].at[k]));
      at.push(at[i - 1] + d * (1 + 1.3 * (p.tail > 0 ? 1 : 0) + 1.5 * Math.min(1, 3 * p.ear)));
    }
    this.rest = [];
    for (let i = 0, k = 0; i < samples; i++) {
      const s = (i / samples) * at[at.length - 1];
      while (at[k + 1] < s) k++;
      this.rest.push(points[k]);
    }
    this.line = new Float32Array(samples * 3);
    this.across = new Float32Array(samples * 3);
    // How much of the band the tail takes, at each end.
    this.tail = this.rest.findIndex((p) => p.tail === 0) / samples;
    this.wide = Float32Array.from(this.rest, (p) => p.wide * (1 - 0.86 * clamp(1.25 * p.ear)));
    this.length = this.rest.reduce((sum, p, i) => {
      const q = this.rest[(i + 1) % samples].at;
      return sum + Math.hypot(...p.at.map((v, k) => v - q[k]));
    }, 0);
    this.headWay = new T.Matrix3();
    this.headAt = new T.Vector3();
    this.gaze = [0, 0];
    this.lids = 0;
  }
  // t: seconds since the first turn was laid. It opens its eyes when it is whole,
  // looks at us, then about, with a will of its own and a nod for the beat.
  step(t, punch, whole) {
    const look = smooth(limits[0], limits[1], whole);
    const glance = Math.sin(0.62 * whole) * smooth(limits[2], limits[3] + 2, whole);
    const yaw = 0.34 * look + 0.42 * glance,
      nod = 0.13 * (1 - smooth(0.2, 1.8, whole)) + 0.05 * punch - 0.05 * look,
      tilt = 0.13 * Math.sin(0.43 * whole + 0.4) * look;
    this.lids =
      smooth(0.6, 1.9, whole) * (1 - 0.94 * smooth(0.12, 0.05, Math.abs(((0.23 * whole) % 1) - 0.62)));
    this.gaze = [0.7 * glance, 0.1 - 0.3 * nod];
    const sway = 0.3 * Math.sin(1.25 * t),
      breath = 0.012 * Math.sin(1.5 * t);
    const R = turnTo(yaw, nod, tilt),
      { rest, line, across } = this;
    for (let i = 0; i < rest.length; i++) {
      const { at, across: e, head, tail } = rest[i];
      let p = at,
        q = e;
      if (head > 0) {
        const r = head === 1 ? R : turnTo(yaw * head, nod * head, tilt * head);
        p = spin(r, [p[0] - neck[0], p[1] - neck[1], p[2] - neck[2]]).map((v, k) => v + neck[k]);
        q = spin(r, q);
      }
      if (tail > 0) {
        const c = Math.cos(sway * tail),
          s = Math.sin(sway * tail),
          x = p[0] - 1.7,
          y = p[1] + 3.5;
        p = [1.7 + c * x - s * y, Math.max(-3.5 + s * x + c * y, ground + 0.26), p[2]];
        q = [c * q[0] - s * q[1], s * q[0] + c * q[1], q[2]];
      }
      const k = 1 + breath * (1 - tail);
      put(line, i, k * p[0], p[1], k * p[2]);
      put(across, i, ...q);
    }
    // Where the face is.
    const [x, y, z] = spin(R, [headAt[0] - neck[0], headAt[1] - neck[1], headAt[2] - neck[2]]);
    const c = Math.cos(facing),
      s = Math.sin(facing);
    const [hx, hy, hz] = [x + neck[0], y + neck[1], z + neck[2]];
    this.headAt.set(c * hx + s * hz, hy, -s * hx + c * hz);
    this.headWay
      .set(c, 0, s, 0, 1, 0, -s, 0, c)
      .multiply(new T.Matrix3().set(...R))
      .transpose();
  }
}
// A place on the face, in the head's own measures.
export function faceSpot(great, x, y) {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  const m = great.headWay.elements;
  const q = [x * headSize[0], y * headSize[1], z * headSize[2]];
  return great.headAt
    .toArray()
    .map((v, i) => v + m[3 * i] * q[0] + m[3 * i + 1] * q[1] + m[3 * i + 2] * q[2]);
}
const put = (to, i, x, y, z) => {
  to[3 * i] = Math.cos(facing) * x + Math.sin(facing) * z;
  to[3 * i + 1] = y;
  to[3 * i + 2] = -Math.sin(facing) * x + Math.cos(facing) * z;
};
const turnTo = (yaw, nod, tilt) => {
  const [a, b, c, d, e, f] = [yaw, nod, tilt].flatMap((v) => [Math.cos(v), Math.sin(v)]);
  return [
    a * e + b * d * f,
    -a * f + b * d * e,
    b * c,
    c * f,
    c * e,
    -d,
    -b * e + a * d * f,
    b * f + a * d * e,
    a * c,
  ];
};
const spin = (m, [x, y, z]) => [
  m[0] * x + m[1] * y + m[2] * z,
  m[3] * x + m[4] * y + m[5] * z,
  m[6] * x + m[7] * y + m[8] * z,
];

// The face, in enamel on the rows of the head.
export const faceGLSL = /* glsl */ `
  uniform mat3 headWay;
  uniform vec3 headAt,gaze;
  // Paint it over a color. shine: what is wet, wire: what is gold.
  void face_(vec3 p,inout vec3 c,out float shine,out float wire){
    shine=0.;wire=0.;
    if(omen.y<4.)return;
    // Toes.
    if(p.y<GROUND+.62){
      vec2 f=vec2(${Math.cos(facing).toFixed(4)}*p.x-(${Math.sin(facing).toFixed(4)})*p.z,${Math.sin(facing).toFixed(4)}*p.x+${Math.cos(facing).toFixed(4)}*p.z);
      float round_=abs(abs(atan(f.x,f.y))-.33),wide=fwidth(round_);
      c=mix(c,vec3(1.,.93,.80)*(.55+.45*dusk),smoothstep(1.,.93,length(vec2(round_/.29,(p.y-GROUND-.12)/.40)))*step(0.,f.y)*.94);
      wire=smoothstep(.012+wide,.008,abs(round_-.075))*step(0.,f.y)*smoothstep(.36,.32,p.y-GROUND);
      return;
    }
    vec3 h=headWay*(p-headAt)/vec3(${headSize.join(',')});
    float r=length(h);
    float on=smoothstep(.72,.8,r)*step(r,2.3);
    if(on<=0.)return;
    vec2 q=h.xy;
    float px=fwidth(q.x)+fwidth(q.y);
    float side=q.x<0.?-1.:1.,x=abs(q.x);
    if(r>1.24){
      // Inside of the ears.
      float pink=smoothstep(.34,.12,abs(x-.62-.42*(q.y-.9)))*smoothstep(.78,.95,q.y)*smoothstep(-.35,-.1,h.z);
      c=mix(c,vec3(1.,.50,.46),.75*pink*on);
    }
    if(h.z<.05)return;
    vec3 white=vec3(1.,.93,.80),dark=dye[1]*.5+vec3(.035,.012,.01);
    // Tabby marks: an M on the brow, two strokes on each cheek.
    float bars=0.;
    for(int i=0;i<3;i++){float k=float(i)-1.;bars=max(bars,smoothstep(px,-px,abs(q.x-k*(.13+.12*(q.y-.4)))-.034*smoothstep(1.02,.8,q.y)*smoothstep(.36,.5,q.y)));}
    for(int i=0;i<2;i++){float k=float(i);bars=max(bars,smoothstep(px,-px,abs(q.y+.02+.17*k-.34*(x-.7))-.036*smoothstep(.62,.8,x)));}
    bars=max(bars,smoothstep(px,-px,abs(x-.36-.3*(q.y-.46))-.04*smoothstep(.44,.54,q.y)*smoothstep(.96,.74,q.y)));
    c=mix(c,dark,bars*on*.92);
    float pad=min(length((vec2(x,q.y)-vec2(.15,-.29))*vec2(.92,1.1))-.19,length((q-vec2(0.,-.46))*vec2(.9,1.3))-.17);
    c=mix(c,white,smoothstep(.02+px,-px,pad)*on);
    // Nose, mouth, the roots of the whiskers.
    vec2 n=q-vec2(0.,-.145);
    float nose=max(abs(n.x)*.86+n.y*-.5-.052,n.y-.035);
    c=mix(c,vec3(.95,.36,.38),smoothstep(px,-px,nose)*on);
    float lip=min(length(vec2(q.x,max(0.,abs(q.y+.255)-.055))),abs(length(vec2(x-.095,q.y+.31))-.095)+step(-.31,q.y));
    wire=smoothstep(.014+px,.008,min(abs(nose)+.002,lip));
    vec2 dots=vec2(x-.24,q.y+.29);
    dots.x-=.055*round(clamp(dots.x/.055,-1.,1.));dots.y-=.06*round(clamp(dots.y/.06,-1.,1.));
    c=mix(c,dark,smoothstep(px,-px,length(dots)-.010)*on);
    // Eyes: almonds that stand a little aslant.
    vec2 e=vec2(x-.405,q.y-.155-.16*(x-.405));
    float lid=max(gaze.z,.02);
    float up=.20*lid,low=.165*lid,bow=1.-sq(e.x/.235);
    float eye=max(e.y-up*max(bow,0.),-e.y-low*max(bow,0.));
    if(bow<0.)eye=.1;
    vec2 to=vec2(e.x-side*.045*gaze.x+.01,e.y-.015-.05*gaze.y);
    float d=length(to);
    vec3 iris=mix(vec3(1.,.86,.22),vec3(.30,.74,.22),smoothstep(.05,.15,d+.02*sin(atan(to.y,to.x)*22.)));
    iris=mix(iris,vec3(.03,.08,.03),smoothstep(.13,.19,d));
    float pupil=max(abs(to.x)-.055*sqrt(max(0.,1.-sq(to.y/.15))),abs(to.y)-.15);
    iris=mix(iris,vec3(.006),smoothstep(px,-px,pupil));
    iris+=smoothstep(px,-px,length(to-vec2(-.05,.06))-.028)*1.4;
    float seen=smoothstep(px,-px,eye)*on;
    c=mix(c,iris*1.25,seen);
    wire=max(wire*(1.-seen),smoothstep(.020+px,.012,abs(eye))*step(-.1,bow))*on;
    shine=seen;
  }
`;

export function greatCat(w, hall, vary, twice) {
  // The sun, once it has come near.
  twice(
    sheet(
      w,
      1,
      48,
      32,
      /* glsl */ `
      vec3 n=vec3(cos(st.x*tau)*sin(st.y*pi),cos(st.y*pi),sin(st.x*tau)*sin(st.y*pi));
      p=orb.xyz+n*orb.w;face=n;lie=vec4(0.);open=vec2(1.);
      if(glass>.5)p.y=2.*GROUND-p.y;
    `,
      {
        code: hall + vary + 'uniform vec4 orb;',
        fragmentCode: hall + vary,
        fragment: /* glsl */ `
      vec3 pos=at,v=eyeFor(pos),n=normalize(face);
      float boil=fbm(n.xy*4.+n.z*3.+.25*clock);
      vec3 c=mix(sunHue*1.25,vec3(1.65,1.32,.72),smoothstep(-1.,.5,n.y+.5*(boil-.5)));
      gl_FragColor=vec4(c*(1.+.5*dusk*(.6+.6*punch.x)),1.);
    `,
      },
    ),
  );
  // Whiskers of gold wire.
  sheet(
    w,
    6,
    20,
    1,
    /* glsl */ `
    float s=id<2.5?1.:-1.,k=mod(id,3.)-1.,t=st.x;
    vec3 q=vec3(s*(.24+1.02*t),-.30-.075*k-(.16*k+.1)*t+.13*t*t,1.02-.75*t*t);
    q.y+=.02*sin(3.*clock+id)*t;
    vec3 a=transpose(headWay)*(q*vec3(${headSize.join(',')}))+headAt;
    vec3 across=transpose(headWay)*vec3(0.,1.,0.);
    p=a+across*(2.*st.y-1.)*.013*(1.-.85*t);
    alpha=smoothstep(5.8,6.8,omen.y)*smoothstep(0.,.05,winding-.96);
    if(alpha<=0.)p=vec3(0.,-99.,0.);
  `,
    {
      order: 8,
      code: hall + 'uniform mat3 headWay;uniform vec3 headAt;',
      material: { transparent: true, depthWrite: false },
      fragment: 'gl_FragColor=vec4(1.,.86,.56,alpha*(1.-.5*st.x));',
    },
  );
}
