import * as T from 'three';
import { Parts, lit, metal, stone, surface } from '../craft.js';
import { clamp, mix, random, smooth, TAU } from '../random.js';
import { noiseGLSL } from '../shaders.js';
import { noCull, shader, uniform } from '../world.js';
import { instances } from './atmosphere.js';
import { skinOf } from './midnight-city.js';
import { burstsGLSL } from './midnight-shells.js';

// The engines under the island: where, and how wide.
const bells = [
  [-11.4, 0.5, 0.62],
  [-5.3, 0.9, 0.82],
  [0.7, 0.3, 1.05],
  [5.2, 0.9, 0.82],
  [11.2, 0.5, 0.62],
];
export const nozzles = bells.length;

// Everything below the quay stands in the light of its own engines.
export const underGLSL = /* glsl */ `
uniform mat4 ground,grounded;
uniform vec4 hoist,nozzle[${nozzles}];
vec3 engineLight(vec3 here,vec3 m){
  float sum=0.;
  for(int i=0;i<${nozzles};i++){
    vec3 d=nozzle[i].xyz-vec3(0.,.9,0.)-here;
    float r2=dot(d,d);
    sum+=nozzle[i].w*(.18+max(0.,dot(m,d)*inversesqrt(r2)))/(.6+.42*r2);
  }
  return vec3(1.,.52,.25)*sum*hoist.x*1.25;
}
`;

function lattice(seed) {
  const h = (x, y, z) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + seed) | 0;
    n = Math.imul(n ^ (n >>> 13), 1103515245);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (x, y, z) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    const u = smooth(0, 1, x - i),
      v = smooth(0, 1, y - j),
      w = smooth(0, 1, z - k);
    const row = (b, c) => mix(h(i, b, c), h(i + 1, b, c), u);
    return mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w);
  };
}

// What the harbor always hid: a mountain hanging upside down, with roots,
// cellars and drains, and the engines between its crags.
export function* rock(w, land) {
  const net = w.models.nets.skyline,
    rng = random(w.seed ^ 0x15e);
  const noise = lattice(w.seed);
  const crags = [
    [-12.6, 0.2, 2.4, 3.0],
    [-8.2, -0.3, 4.9, 3.4],
    [-2.6, 0.6, 7.2, 4.0],
    [3.1, -0.2, 5.6, 3.2],
    [7.9, 0.5, 5.0, 3.4],
    [12.8, 0.1, 2.2, 2.8],
  ].map(([x, z, h, r]) => {
    const v = net.sample(rng, 0.3);
    return [x + 0.5 * v[0], z + 0.4 * v[1], h * (1 + 0.14 * v[2]), r * (1 + 0.1 * v[3])];
  });
  const hang = (x, z) =>
    crags.reduce((d, [cx, cz, h, r]) => {
      const e = Math.hypot((x - cx) / r, (z - cz) / 3.1);
      return d + (h * clamp(1 - e) ** 1.15) ** 3;
    }, 0) **
    (1 / 3);
  // q runs from the rim to the middle of the underside, a goes round.
  function face(q, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const wall = smooth(0, 0.16, q),
      r = 1 - clamp((q - 0.12) / 0.88) ** 1.35;
    const belly = 1 + 0.16 * Math.sin(Math.PI * clamp(q / 0.5));
    let x = Math.sign(c) * Math.abs(c) ** 0.55 * 16 * r,
      z = 0.5 + Math.sign(s) * Math.abs(s) ** 0.78 * 2.95 * r * belly;
    let y = -0.3 - 0.9 * wall - Math.sqrt(1 - r * r) * (0.9 + hang(x, z));
    const rough = Math.min(1, 5 * q);
    const big = noise(x * 0.55, y * 0.4, z * 0.7) - 0.5,
      mid = Math.abs(noise(x * 1.3 + 9, y * 0.8, z * 1.4) - 0.5),
      fine = noise(x * 3.1, y * 2.2 + 5, z * 3.1) - 0.5;
    y -= rough * (1.5 * big + 1.7 * (0.25 - mid) + 0.4 * fine);
    // Ledges: the beds of the stone, one standing out over the next.
    const bed = y * 1.05 + 1.3 * big + 0.12 * x,
      ledge = (bed - Math.floor(bed)) ** 2;
    const out = rough * (1.1 * big + 0.42 * ledge + 0.35 * fine);
    x += c * out;
    z += Math.sign(s) * Math.abs(s) ** 0.5 * out;
    return [x, y, z];
  }
  const around = 230,
    down = 46;
  const rows = [],
    index = [];
  for (let j = 0; j <= down; j++) {
    if (j % 8 === 7) yield;
    for (let i = 0; i < around; i++) rows.push(...face((j / down) * 0.995, (TAU * i) / around));
  }
  for (let j = 0; j < down; j++)
    for (let i = 0; i < around; i++) {
      const a = j * around + i,
        b = j * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  yield;
  const geometry = surface(rows, index);
  yield;

  w.uniforms.hoist = uniform(new T.Vector4());
  const nozzle = bells.map(([x, z, r]) => {
    // A bell sits on the stone wherever the stone happens to be.
    let low = 0;
    for (let i = 0; i < rows.length; i += 3)
      if (Math.hypot(rows[i] - x, rows[i + 2] - z) < 0.8) low = Math.min(low, rows[i + 1]);
    return new T.Vector4(x, Math.max(low, -6) - 0.1 * r, z, r);
  });
  w.uniforms.nozzle = uniform(nozzle);

  const root = new T.Group();
  land.add(root);
  const stoneSkin = shader(
    w.uniforms,
    /* glsl */ `
    varying vec3 here,m,pos;
    void main(){
      here=position;m=normal;
      vec4 at=modelMatrix*vec4(position,1.);
      pos=at.xyz;
      gl_Position=projectionMatrix*viewMatrix*at;
    }`,
    /* glsl */ `
    ${noiseGLSL}
    ${burstsGLSL}
    ${underGLSL}
    uniform float clock;
    uniform vec4 strike;
    varying vec3 here,m,pos;
    float grain(vec2 p){return .56*noise(p)+.30*noise(p*2.9+7.)+.14*noise(p*8.3);}
    void main(){
      vec3 n=normalize(m);
      vec3 side=normalize(cross(vec3(0.,1.,0.),n)+vec3(.0001,0.,0.)),over=cross(n,side);
      // Along the wall and down it; under a ceiling the plan itself.
      vec2 p=mix(vec2(here.x+here.z*.8,here.y*1.9),here.xz*1.3,smoothstep(.62,.9,abs(n.y)))*2.1;
      float g=grain(p),e=.09;
      n=normalize(n-.62*(side*(grain(p+vec2(e,0.))-g)+over*(grain(p+vec2(0.,e))-g))/e*.32);
      float bed=here.y*2.1+1.2*noise(here.xz*.5)+.5*g;
      float dice=hash21(vec2(floor(bed),3.));
      vec3 base=mix(vec3(.100,.082,.100),vec3(.185,.155,.145),dice);
      base=mix(base,vec3(.095,.10,.15),step(.72,hash21(vec2(floor(bed),9.))));
      base*=.55+.9*g;
      base*=mix(.45,1.,smoothstep(0.,.16,fract(bed)));
      // Weed and earth close to where the water stood.
      float moss=smoothstep(-2.6,-.6,here.y+1.6*(g-.5));
      base=mix(base,vec3(.045,.085,.05)*(.5+g),.75*moss);
      vec3 world=normalize(mat3(ground)*n);
      vec3 v=normalize(cameraPosition-pos);
      vec3 light=vec3(.30,.26,.46)*(.55+.45*world.y)+vec3(.55,.42,.85)*pow(max(0.,dot(world,normalize(vec3(-.75,.35,.35)))),1.5);
      // The street lamps reach over the edge.
      light+=vec3(1.,.55,.24)*.55*exp(1.1*here.y)*(.4+.6*max(0.,1.-abs(n.y)));
      light+=engineLight(here,n)+burstLight(pos,world)*1.25;
      vec3 c=base*light;
      // Still wet from the harbor.
      float wet=pow(1.-max(0.,dot(world,v)),4.);
      c+=(vec3(.10,.09,.19)*wet+vec3(.30,.32,.5)*pow(max(0.,dot(reflect(-v,world),normalize(vec3(-.5,.7,.5)))),26.)*.5)*smoothstep(.35,.7,g);
      // Seams of crystal that answer the beat.
      vec2 k=floor(p*2.6);
      float gem=step(.978,hash21(k+5.))*exp(-22.*dot(fract(p*2.6)-.5,fract(p*2.6)-.5));
      c+=gem*mix(vec3(.25,.7,1.),vec3(1.,.55,.25),hash21(k))*(.35+.9*strike.x);
      gl_FragColor=vec4(c,1.);
    }`,
  );
  root.add(noCull(geometry, stoneSkin));

  yield;
  // Roots, three strands to a tuft, swinging a little.
  const from = [],
    way = [];
  for (let i = 0; i < 74; i++) {
    const q = 0.05 + 0.62 * rng() ** 1.4,
      a = TAU * rng(),
      p = face(q, a);
    const long = (1.1 + 3.1 * rng() ** 2) * (1 - 0.3 * q);
    for (let k = 0; k < 3; k++) {
      from.push(...p, long * (1 - 0.24 * k));
      const s = Math.sin(a);
      way.push(Math.cos(a) + 0.7 * (rng() - 0.5), Math.sign(s) * Math.abs(s) ** 0.5, rng(), 0.075 - 0.02 * k);
    }
  }
  const tube = new T.CylinderGeometry(1, 1, 1, 5, 12, true).translate(0, 0.5, 0);
  root.add(
    noCull(
      instances(tube, from.length / 4, { from: [from, 4], way: [way, 4] }),
      shader(
        w.uniforms,
        /* glsl */ `
        attribute vec4 from,way;
        uniform float clock;
        varying vec3 here,m,pos;
        varying float s;
        void main(){
          s=position.y;
          float l=from.w,q=6.283*way.z;
          vec3 c=from.xyz+vec3(way.x,0.,way.y)*l*(.34*s-.22*s*s)-vec3(0.,.12+l*s*(.55+.45*s),0.);
          c.xz+=l*s*vec2(.10*sin(5.*s+q)+.035*sin(clock*1.1+q),.10*cos(4.*s+q*2.)+.03*cos(clock*.9+q));
          m=vec3(position.x,0.,position.z);
          here=c+m*way.w*pow(1.-s,.7);
          vec4 at=modelMatrix*vec4(here,1.);
          pos=at.xyz;
          gl_Position=projectionMatrix*viewMatrix*at;
        }`,
        /* glsl */ `
        ${noiseGLSL}
        ${burstsGLSL}
        ${underGLSL}
        varying vec3 here,m,pos;
        varying float s;
        void main(){
          vec3 n=normalize(m),world=mat3(ground)*n;
          vec3 light=vec3(.34,.30,.5)*(.7+.3*world.x)+engineLight(here,n)*1.3+burstLight(pos,world);
          light+=vec3(1.,.55,.24)*.5*exp(1.1*here.y);
          gl_FragColor=vec4(mix(vec3(.17,.115,.08),vec3(.10,.12,.06),s)*(.7+.6*noise(vec2(here.y*9.,here.x*5.)))*light,1.);
        }`,
      ),
    ),
  );

  yield;
  // Cellars with somebody at home, drains, and the bells.
  const b = new Parts(skinOf(w, uniform(new T.Vector4(60, 0, 0, 0))), w.seed ^ 5);
  const frameStone = stone(0x6f6270),
    copper = metal(0x8c6a58, 0.6),
    iron = metal(0x2c3044, 0.5);
  const drains = [];
  for (const [side, z] of [
    [1, 0],
    [-1, Math.PI],
  ])
    for (let i = 0; i < 15; i++) {
      const x = -13.4 + 1.9 * i + 0.7 * (rng() - 0.5);
      const c = clamp(Math.abs(x) / 16) ** (1 / 0.55),
        a = side * Math.acos(Math.sign(x) * c);
      const p = face(0.1 + 0.06 * rng(), a);
      if (i % 4 === 2) {
        b.at(p[0], p[1] - 0.2, p[2], [0, z, 0], () => {
          b.cyl(copper, 0, 0, 0.1, 0.24, 1.0, [Math.PI / 2, 0, 0], 16);
          b.ring(copper, 0, 0, 0.6, 0.24, 0.045, null, 20);
          b.cyl(iron, 0, 0, 0.605, 0.2, 0.02, [Math.PI / 2, 0, 0], 16);
        });
        drains.push([p[0], p[1] - 0.3, p[2] + side * 0.6, side]);
      } else
        b.at(p[0], p[1] + 0.12, p[2] - side * 0.02, [0, z, 0], () => {
          const glow = lit(rng() < 0.7 ? 0xffa24a : 0xffc987, 0.8 + 0.5 * rng());
          b.box(frameStone, 0, 0, 0, 0.42, 0.46, 0.5);
          b.cyl(frameStone, 0, 0.23, 0, 0.21, 0.5, [Math.PI / 2, 0, 0], 18);
          b.box(glow, 0, 0, 0.255, 0.24, 0.34, 0.01);
          b.cyl(glow, 0, 0.17, 0.255, 0.12, 0.01, [Math.PI / 2, 0, 0], 16);
          b.box(iron, 0, 0.05, 0.263, 0.02, 0.5, 0.01);
        });
    }
  for (const { x, y, z, w: r } of nozzle) {
    b.lathe(
      copper,
      x,
      y,
      z,
      [
        [0.42, 1.7],
        [0.42, 1.05],
        [0.34, 0.98],
        [0.4, 0.8],
        [0.66, 0.45],
        [0.88, 0.1],
        [0.94, 0],
        [0.84, 0],
        [0.56, 0.42],
        [0.2, 0.8],
      ].map(([u, v]) => [u * r, v * r]),
      28,
    );
    b.cyl(iron, x, y + 2.1 * r, z, 0.4 * r, 1.2 * r, null, 16, 1.5);
    b.ring(metal(0xffbe61, 0.8), x, y + 0.45 * r, z, 0.67 * r, 0.04 * r, [Math.PI / 2, 0, 0], 28);
  }
  yield* b.baking(root);
  return { root, drains };
}
