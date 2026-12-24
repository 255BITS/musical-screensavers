import { BeatShape, wingbeats } from '../radio/fliers.js';
import * as T from 'three';
import { velvet } from '../craft.js';
import { color, noCull, shader, uniform } from '../world.js';
import { TAU, mix, smooth } from '../random.js';
import { instances } from './atmosphere.js';

const { sin, cos, exp, PI, hypot } = Math;
const count = 15;
const dyes = [0xff7a12, 0xffc21f, 0x3f9dff, 0xff5c8f, 0xfff1d6];
// Beds of flowers. Each melts the snow it stands in.
export const beds = 11;

// Two wings that fold along the body, the body, and a pair of feelers.
function insect() {
  const at = [],
    tri = [],
    n = 7;
  const add = (x, y, z, part) => at.push(x, y, z, part);
  for (const s of [-1, 1]) {
    const first = at.length / 4;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) add((s * i) / n, (2 * j) / n - 1, 0, 0);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = first + j * (n + 1) + i;
        tri.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
      }
  }
  const first = at.length / 4,
    girth = [0, 0.022, 0.04, 0.046, 0.034, 0.052, 0.058, 0.04, 0.05, 0.044, 0];
  girth.forEach((r, j) => {
    for (let i = 0; i < 8; i++)
      add(r * cos((TAU * i) / 8), -0.5 + 0.092 * j, r * sin((TAU * i) / 8), 1 + j / 20);
  });
  for (let j = 0; j < girth.length - 1; j++)
    for (let i = 0; i < 8; i++) {
      const a = first + 8 * j + i,
        b = first + 8 * j + ((i + 1) % 8);
      tri.push(a, b, a + 8, b, b + 8, a + 8);
    }
  for (const s of [-1, 1]) {
    const k = at.length / 4;
    for (let j = 0; j <= 6; j++) {
      const u = j / 6,
        wide = u > 0.9 ? 0.026 : 0.009;
      const x = s * (0.02 + 0.24 * u ** 1.4),
        y = 0.4 + 0.34 * u;
      add(x - wide, y, 0.05 * u, 1);
      add(x + wide, y, 0.05 * u, 1);
      if (j < 6)
        tri.push(k + 2 * j, k + 2 * j + 1, k + 2 * j + 2, k + 2 * j + 1, k + 2 * j + 3, k + 2 * j + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  g.setAttribute('point', new T.Float32BufferAttribute(at, 4));
  g.setIndex(tri);
  return g;
}

// The petals of the shadow flower fly along the snow as shadows. Where the snow
// ends there is nothing to carry a shadow, and they go on as butterflies.
export function butterflies(w, rng, crest) {
  // the stroke of a recorded butterfly, and the lift it gives
  const shape = new BeatShape(wingbeats(w), 'butterfly', 3);
  const four = () => Array.from({ length: count }, () => new T.Vector4());
  const spot = four(),
    turn = four(),
    edge = four();
  const own = Array.from({ length: count }, (_, i) => ({
    a: (TAU * i) / count,
    rise: 0.75 + 0.55 * rng(),
    wide: 0.85 + 0.35 * rng(),
    beat: 8 + 4 * rng(),
    side: (((i * 0.618) % 1) - 0.42) * 1.5,
    late: 0.07 * i + 0.12 * rng(),
    spin: 0.55 + 0.35 * rng(),
    far: 1.5 + 2.6 * ((i * 0.381) % 1),
    high: ((i * 0.727) % 1) * 2.6 - 0.9,
    yaw: 1.5 * (rng() - 0.5),
    free: -1,
    x: 0,
    y: 0,
  }));
  const m = shader(
    {
      ...w.uniforms,
      spot: uniform(spot),
      turn: uniform(turn),
      edge: uniform(edge),
      dyes: uniform(Array.from({ length: count }, (_, i) => color(dyes[(i + 2) % dyes.length]))),
    },
    /* glsl */ `
    attribute vec4 point;
    uniform vec4 spot[${count}],turn[${count}],edge[${count}];
    uniform vec3 dyes[${count}];
    varying vec3 st,at,ink;
    varying vec3 rim;
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      vec4 f=spot[gl_InstanceID],r=turn[gl_InstanceID];
      rim=edge[gl_InstanceID].xyz;
      ink=dyes[gl_InstanceID];
      st=vec3(point.xy,point.w);
      vec3 p=point.xyz;
      if(point.w<.5){
        // A wing is a sail: it bellies against the stroke.
        float out_=abs(p.x),fold=r.w-.35*out_*sin(r.w);
        p=vec3(p.x*cos(fold),p.y,out_*sin(fold));
      }
      p.z*=mix(.04,1.,rim.z);
      p.xy=rot(r.z)*p.xy;
      p.yz=rot(r.y)*p.yz;
      p.zx=rot(r.x)*p.zx;
      at=f.xyz+p*f.w;
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
    /* glsl */ `
    uniform vec3 keyDir;
    varying vec3 st,at,ink;
    varying vec3 rim;
    // How far the edge of a wing is from its root, in every direction. The
    // veins run out from the root, and all markings follow that measure.
    float lobe(float a,float to,float wide,float p){
      return pow(max(0.,1.-pow(abs(a-to)/wide,p)),.55);
    }
    void main(){
      float a=1.;
      vec3 c=vec3(.035,.022,.03);
      if(st.z<.5){
        vec2 q=vec2(abs(st.x),st.y-.06);
        float angle=atan(q.y,q.x),r=length(q);
        float fore=1.12*lobe(angle,.72,.80,2.4),hind=.86*lobe(angle,-.62,.86,2.2);
        fore*=1.+.02*cos(angle*26.);
        hind*=1.+.045*cos(angle*17.+.6);
        bool front=fore>hind;
        float reach=max(fore,hind),u=r/max(reach,.001);
        a=smoothstep(0.,1.5*fwidth(u)+.001,1.-u);
        float cell=angle*(front?8.2:6.6)+(front?.35:.1),vein=abs(fract(cell)-.5);
        float line=smoothstep(.011,.004,(.5-vein)*r/(front?8.2:6.6));
        vec3 wing=mix(ink*1.35,ink*vec3(1.1,.60,.50),smoothstep(.15,.85,u));
        wing=mix(wing,vec3(1.,.93,.78),.20*smoothstep(.34,.0,abs(u-.62))*(.4+.6*smoothstep(.5,.1,vein)));
        // A dark margin that dips between the veins, with a row of pale spots.
        float hem=smoothstep(.70,.80,u+.09*smoothstep(.2,.5,vein));
        if(front)hem=max(hem,smoothstep(.55,.72,u)*smoothstep(1.02,1.30,angle));
        float dots=smoothstep(.12,.06,length(vec2((vein)*.42,(u-.885)*1.2)));
        c=mix(wing,vec3(.045,.028,.05),max(hem,.8*line));
        c=mix(c,vec3(1.,.95,.86),dots*step(.3,hem));
        c=mix(c,c*.35,smoothstep(.16,.02,abs(st.x))*.8);
      }
      if(a<.02)discard;
      vec3 N=normalize(cross(dFdx(at),dFdy(at))),V=normalize(cameraPosition-at);
      if(dot(N,V)<0.)N=-N;
      vec3 L=normalize(keyDir+vec3(0.,.25,.15));
      float d=dot(N,L);
      // The sun shines on a wing, or through it.
      vec3 lit=c*(vec3(.42,.42,.66)+vec3(1.5,1.12,.80)*max(0.,d)+vec3(.85,.52,.30)*max(0.,-d));
      lit+=c*.5*pow(1.-abs(dot(N,V)),3.);
      // On the snow it is still a shadow.
      float over=rim.z>.5?0.:smoothstep(.025,-.025,at.y-rim.x-rim.y*at.x);
      gl_FragColor=mix(vec4(lit,a),vec4(.075,.105,.36,a*.88),over);
    }`,
    { side: T.DoubleSide, transparent: true },
  );
  const mesh = noCull(instances(insect(), count), m, 4);
  mesh.visible = false;
  w.scene.add(mesh);
  // age: seconds since the first petal let go of the flower at [x, y]. One of
  // them comes down on `nose` and stays there from `rest` to `off`.
  return (age, [x0, y0], eye, nose, [rest, off]) => {
    mesh.visible = age > 0 && age < off + 3;
    if (age <= 0) for (const o of own) o.free = -1;
    if (!mesh.visible) return;
    own.forEach((o, i) => {
      const t = Math.max(0, age - o.late),
        out = smooth(0, 0.7, t);
      let x = x0 + 0.62 * cos(o.a) * out + o.side * t ** 1.1 * 0.62 + 0.16 * sin(2.3 * t + o.a) * out,
        y = y0 + 0.62 * sin(o.a) * out + o.rise * t ** 1.25 * 0.62 + 0.09 * sin(4.1 * t + 2 * o.a) * out,
        z = -2.5;
      // The line where the snow ends, as it is seen from here.
      const far = (eye.z + 3) / (eye.z - z);
      const rim = (u) => eye.y + (crest(eye.x + (u - eye.x) * far) + 0.05 - eye.y) / far;
      const here = rim(x),
        slope = (rim(x + 0.2) - rim(x - 0.2)) / 0.4;
      if (o.free < 0 && y > here + 0.42) o.free = age;
      const u = o.free < 0 ? 0 : age - o.free,
        round = smooth(0, 1, smooth(0, 2.8, u));
      const q = o.a + o.spin * u;
      // Out over the hollow, round in the sun, and away over the hill.
      const leave = smooth(off - 2.6 + 0.12 * i, off + 1.4 + 0.12 * i, age);
      x =
        mix(x, 1.9 + 0.5 * x0 + o.far * 1.35 * cos(q) + 0.5 * o.side, round) +
        5 * leave * (o.side > 0 ? 1 : -0.4);
      y = mix(y, 3.35 + o.high + 0.35 * sin(1.7 * u + o.a), round) + 7 * leave;
      z = mix(z, 0.4 + 0.62 * o.far * sin(q), round);
      const phase = (o.beat * age + o.a) / TAU,
        stroke = shape.middle + shape.half * shape.stroke(phase);
      let yaw = round * (o.yaw + 0.5 * sin(0.9 * u + o.a)),
        pitch = round * (-0.62 + 0.25 * sin(1.3 * u + o.a)),
        roll = -0.6 * cos(o.a) * out * (1 - round) + 0.35 * sin(1.7 * t + o.a),
        fold = mix(0.32, stroke, 0.5 + 0.5 * out),
        size = 0.36 * o.wide * smooth(0, 0.25, age - 0.3 * o.late);
      if (i === 0) {
        const down = smooth(rest - 3, rest, age) * (1 - smooth(off, off + 1.4, age)),
          sit = smooth(rest - 0.5, rest + 0.1, age) * (1 - smooth(off, off + 0.3, age));
        x = mix(x, nose.x, down) + 0.5 * sin(PI * down);
        y = mix(y, nose.y, down) + 0.25 * sin(PI * down);
        z = mix(z, nose.z, down) + 0.4 * sin(PI * down);
        yaw = mix(yaw, 0.35, down);
        pitch = mix(pitch, -1.05, down);
        size = mix(size, 0.23, down);
        roll *= 1 - down;
        fold = mix(fold, 0.62 + 0.5 * sin(2.1 * age), sit);
      }
      spot[i].set(x, y + 0.2 * shape.rise(phase) * size * out, z, size);
      turn[i].set(yaw, pitch, roll, fold);
      edge[i].set(here - slope * x, slope, round > 0.02 ? Math.min(1, 0.51 + round * 2) : 0);
    });
  };
}

// Crocuses in beds. Two stand in the snow from the start, and the rest come up
// when spring is decided.
export function* crocuses(w, b, rng, catkin) {
  // x, z, how many flowers.
  const plan = [
    [-4.7, 1.1, 9],
    [3.3, 1.5, 6],
    [0.5, 0.55, 7],
    [1.6, 2.7, 13],
    [-0.7, 2.6, 9],
    [4.9, 0.2, 10],
    [5.6, 2.6, 12],
    [-3.4, 3.5, 10],
    [2.7, -0.4, 5],
    [7.3, 0.9, 10],
    [-6.2, 2.5, 9],
  ];
  const own = [];
  for (const [k, [cx, cz, many]] of plan.entries()) {
    const wide = 0.2 * Math.sqrt(many);
    const place = () => {
      const a = TAU * rng(),
        r = wide * Math.sqrt(-0.42 * Math.log(1 - 0.92 * rng()));
      return [1.4 * r * cos(a), r * sin(a)];
    };
    for (let i = 0; i < many * 9; i++) {
      const [x, z] = place(),
        h = 0.07 + 0.13 * rng(),
        lean = 0.09 * (rng() - 0.5);
      b.rod(i % 3 ? 0x3f7a35 : 0x7d9a3c, [x, -0.02, z], [x + lean, h, z + 0.04 * rng()], 0.011, 4, 0.1);
    }
    const hue = [0x8a45ea, 0xb891ff, 0xffb223, 0xf4ecff];
    for (let i = 0; i < many; i++) {
      const c = catkin(),
        [x, z] = place();
      const tone = hue[rng() < 0.62 ? k % 2 : Math.floor(4 * rng())];
      const open = 0.16 + 0.34 * rng();
      b.at(
        x,
        0,
        z,
        [0.22 * c[0], 4.09 * c[4], 0.3 * c[1]],
        () => {
          for (const s of [-1, 0.6, 1.3])
            b.ball(0x2c6a41, 0.055 * s, 0.13, 0.03 * s, 0.014, 0.18, 0.012, [0.1 * s, 0, -0.42 * s], 7);
          b.cyl(0xb9c9a0, 0, 0.128, 0, 0.015, 0.257, null, 6);
          for (let j = 0; j < 6; j++)
            b.at(0, 0.24, 0, [0, (j * TAU) / 6, 0], () =>
              b.ball(
                velvet(tone),
                0,
                0.075,
                0.03 + 0.05 * open,
                0.045,
                0.115,
                0.013,
                [open + 0.12 * (j % 2), 0, 0],
                9,
              ),
            );
          b.ball(0xff8f12, 0, 0.31, 0, 0.016, 0.055, 0.016, null, 7);
        },
        0.62 + 0.5 * rng(),
      );
    }
    const bed = yield* b.baking();
    bed.position.set(cx, 0, cz);
    own.push({
      bed,
      wide: 1.05 * wide + 0.2,
      x: cx,
      z: cz,
      open: k < 2,
      late: 0.2 * hypot(cx - 0.6, cz - 1),
    });
    yield;
  }
  // grown: seconds of spring so far. It spreads from under the flower.
  return (grown, holes) =>
    own.forEach(({ bed, wide, x, z, open, late }, k) => {
      const q = Math.max(0, grown - late);
      const up = open ? 1 : 1 - exp(-3.4 * q) * cos(6.5 * q);
      bed.visible = up > 0.01;
      // They push up through the ground.
      bed.position.y = 0.46 * (up - 1);
      holes[k].set(x, z, wide, open ? 0.8 : smooth(0, 1.6, q));
    });
}
