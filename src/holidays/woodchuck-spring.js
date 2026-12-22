import * as T from 'three';
import { velvet } from '../craft.js';
import { billboards, color, noCull, shader, uniform } from '../world.js';
import { TAU, mix, smooth } from '../random.js';

const { sin, cos } = Math;
const count = 14;
const wings = [0xff8a1f, 0xffd23c, 0x4fb4ff, 0xff6f9d, 0xfff0d8];

// The petals of the shadow flower fly along the snow as shadows. Where the snow
// ends there is nothing to carry a shadow, and they go on as butterflies.
export function butterflies(w, rng, crest) {
  const fly = Array.from({ length: count }, () => new T.Vector4(0, 0, 0, 0)),
    edge = Array.from({ length: count }, () => new T.Vector4(0, 0, 0, 0)),
    tint = Array.from({ length: count }, (_, i) => color(wings[i % wings.length]));
  const own = Array.from({ length: count }, (_, i) => ({
    a: (TAU * i) / count,
    rate: 0.85 + 0.35 * rng(),
    rise: 0.2 + 1.5 * rng(),
    wide: 0.6 + 0.8 * rng(),
    beat: 11 + 5 * rng(),
    way: rng(),
    late: 0.09 * i + 0.15 * rng(),
  }));
  const m = shader(
    { ...w.uniforms, fly: uniform(fly), edge: uniform(edge), dyes: uniform(tint) },
    /* glsl */ `
    uniform vec4 fly[${count}],edge[${count}];
    uniform vec3 dyes[${count}];
    varying vec2 st;
    varying vec3 at,ink;
    varying vec4 rim;
    void main(){
      vec4 f=fly[gl_InstanceID];
      rim=edge[gl_InstanceID];
      ink=dyes[gl_InstanceID];
      st=position.xy;
      float open=.22+.78*abs(cos(f.w)),lean=rim.z;
      vec2 p=vec2(position.x*open,position.y)*.3*rim.w;
      p=vec2(cos(lean)*p.x-sin(lean)*p.y,sin(lean)*p.x+cos(lean)*p.y);
      at=f.xyz+vec3(p,.12*abs(position.x)*sin(f.w));
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }`,
    /* glsl */ `
    varying vec2 st;
    varying vec3 at,ink;
    varying vec4 rim;
    float egg(vec2 p,vec2 c,vec2 r,float a){
      p-=c;p=vec2(cos(a)*p.x+sin(a)*p.y,-sin(a)*p.x+cos(a)*p.y)/r;
      return length(p)-1.;
    }
    void main(){
      vec2 q=vec2(abs(st.x),st.y);
      float up=egg(q,vec2(.5,.34),vec2(.52,.34),.62),low=egg(q,vec2(.36,-.36),vec2(.36,.30),-.7);
      float wing=min(up,low),body=length(vec2(q.x*9.,st.y*1.9))-1.;
      float d=min(wing,body),soft=fwidth(d)*1.2;
      float a=smoothstep(soft,-soft,d);
      if(a<.01)discard;
      float vein=smoothstep(.10,.0,abs(fract(atan(q.y+.02,q.x)*2.6)-.5)*q.x);
      vec3 c=ink*(1.15-.35*vein)*(.75+.4*smoothstep(-.9,-.2,-wing));
      float border=smoothstep(-.30,-.16,wing);
      c=mix(c,ink*.12+vec3(.03,.015,.03),border);
      c=mix(c,vec3(.06,.04,.06),smoothstep(.1,-.1,body));
      // On the snow it is still a shadow.
      float over=rim.y>8.?0.:smoothstep(.02,-.02,at.y-rim.x-rim.y*at.x);
      gl_FragColor=mix(vec4(c,a),vec4(.075,.105,.33,a*.8),over);
    }`,
    { side: T.DoubleSide, transparent: true, depthWrite: false },
  );
  const mesh = noCull(billboards(count, {}), m, 4);
  mesh.visible = false;
  w.scene.add(mesh);
  // age: seconds since the first petal let go of the flower at [x, y].
  return (age, [x0, y0], eye) => {
    mesh.visible = age > 0 && age < 9.5;
    if (!mesh.visible) return;
    own.forEach((o, i) => {
      const t = Math.max(0, (age - o.late) * o.rate),
        out = smooth(0, 0.7, t);
      const x =
        x0 +
        0.72 * cos(o.a) * out +
        (0.35 + 0.75 * o.way) * t ** 1.25 * 0.8 +
        0.35 * sin(2.1 * t + o.a) * out;
      const y =
        y0 +
        0.72 * sin(o.a) * out +
        o.rise * (1 - Math.exp(-0.8 * t)) -
        0.035 * t * t * o.wide +
        0.2 * sin(3.1 * t + 2 * o.a) * out;
      // The line where the snow ends, as it is seen from here.
      const flat = -2.15,
        far = (eye.z + 3) / (eye.z - flat);
      const line = (u) => eye.y + (crest(eye.x + (u - eye.x) * far) + 0.05 - eye.y) / far;
      const here = line(x),
        slope = (line(x + 0.2) - line(x - 0.2)) / 0.4;
      const free = smooth(0.35, 2.2, y - here);
      fly[i].set(x, y, flat + 3.6 * free, o.beat * (0.35 + 0.65 * out) * age + o.a);
      edge[i].set(
        free > 0 ? -99 : here - slope * x,
        free > 0 ? 9 : slope,
        -0.5 * out + 0.35 * sin(1.7 * t + o.a),
        smooth(0, 0.12, age) * (0.75 + 0.35 * o.wide) * smooth(9.4, 7.6, age),
      );
    });
  };
}

// Crocuses in beds. One bed stands in the snow from the start, and the rest
// come up when spring is decided.
export function* crocuses(w, b, rng, catkin) {
  const beds = [];
  for (let k = 0; k < 7; k++) {
    const cx = k < 2 ? -4.4 + 1.1 * k : -0.5 + 1.25 * (k - 2),
      cz = k < 2 ? 0.9 + 0.4 * k : 1.25 + 0.45 * sin(2.3 * k);
    for (let i = 0; i < 10; i++) {
      const c = catkin(),
        a = 2.4 * i,
        r = 0.19 * Math.sqrt(i) + 0.05 * c[3];
      b.at(
        1.35 * r * cos(a),
        0,
        r * sin(a),
        [0.12 * c[0], 4.09 * c[4], 0.3 * c[1]],
        () => {
          for (const s of [-1, 1])
            b.ball(0x285a42, 0.06 * s, 0.13, 0, 0.022, 0.19, 0.016, [0, 0, -0.446 * s], 8);
          b.cyl(0x8fb48a, 0, 0.128, 0, 0.017, 0.257, null, 6);
          const hue = (i + k) % 4 ? (i % 3 ? 0x8a4ae8 : 0xb58cff) : 0xffb52e;
          for (let j = 0; j < 6; j++)
            b.at(0, 0.24, 0, [0, (j * TAU) / 6, 0], () =>
              b.ball(velvet(hue), 0, 0.06, 0.045, 0.046, 0.12, 0.014, [0.24 + 0.2 * (j % 2)], 9),
            );
          b.ball(0xffa01c, 0, 0.31, 0, 0.018, 0.06, 0.018, null, 7);
        },
        0.72 + 0.25 * c[2],
      );
    }
    const bed = yield* b.baking();
    bed.position.set(cx, 0, cz);
    beds.push(bed);
    yield;
  }
  // up: 0 to 1 and a little over, for each bed in turn.
  return (up) =>
    beds.forEach((bed, k) => {
      const q = k % 3 === 0 ? 1 : up(k);
      bed.visible = q > 0.01;
      bed.scale.set(0.55 + 0.45 * q, Math.max(0.01, q), 0.55 + 0.45 * q);
    });
}
