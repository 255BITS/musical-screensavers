import * as T from 'three';
import { mix, random, smooth, TAU } from '../../random.js';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { screenVertex } from '../../shaders.js';
import { backdrop, scatter, stageGLSL } from '../stage.js';
import { near, far, halfWidth, valleyGLSL } from './lampyris-swarm.js';

// The lie of the land. Water stands at y = 0, the eye is over the origin and
// looks along -z over a pond to a meadow that climbs to the edge of the forest.
export function terrain(rng, hand) {
  const side = Math.floor(rng() * 1e6);
  const lattice = Array.from({ length: 4096 }, random(side));
  const noise = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = smooth(0, 1, x - i),
      v = smooth(0, 1, y - j);
    const at = (a, b) => lattice[((a & 63) << 6) | (b & 63)];
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  };
  const cx = 1.1 * hand;
  // Meters from the shore, negative over the water.
  const shore = (x, z) => {
    const p = (x - cx) / 6.9,
      q = (z + 11) / 4.9;
    return (Math.hypot(p, q) - 1 + 0.42 * (noise(x * 0.32 + 9, z * 0.42) - 0.5)) * 4.6;
  };
  const ground = (x, z) => {
    const d = -z,
      s = shore(x, z);
    const base =
      0.16 +
      0.34 * noise(x * 0.21, z * 0.21 + 30) +
      0.0021 * Math.max(0, d - 15) ** 1.95 +
      0.006 * Math.max(0, Math.abs(x) - 5) ** 1.7;
    return mix(-0.5, base, smooth(-0.7, 2.2, s));
  };
  return { shore, ground, noise };
}

export function* landMap({ ground, shore }) {
  const w = 128,
    h = 128,
    data = new Uint16Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    yield;
    for (let i = 0; i < w; i++) {
      const d = near * (far / near) ** ((j + 0.5) / h),
        x = (((i + 0.5) / w) * 2 - 1) * halfWidth(d);
      data[4 * (j * w + i)] = T.DataUtils.toHalfFloat(ground(x, -d));
      data[4 * (j * w + i) + 1] = T.DataUtils.toHalfFloat(shore(x, -d));
    }
  }
  const map = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const head = `
${stageGLSL}
${valleyGLSL}
uniform float mirror;
`;
const mesh = (w, geometry, vert, frag, extra, order = 0, seen = true) => {
  const m = noCull(geometry, shader(w.uniforms, vert, frag, extra), order);
  if (seen) m.layers.enable(1);
  w.scene.add(m);
  return m;
};
const geometry = (attributes, index) => {
  const g = new T.BufferGeometry();
  for (const [key, [data, size]] of Object.entries(attributes))
    g.setAttribute(key, new T.Float32BufferAttribute(data, size));
  if (index) g.setIndex(index);
  return g;
};

// The last light in the sky, thin cloud, and the hills behind everything.
export function heavens(w) {
  backdrop(
    w,
    /* glsl */ `
    ${valleyGLSL}
    uniform vec2 glade;
    vec3 sky(vec3 ray,vec2 xy){
      float h=ray.y,a=ray.x/max(.2,-ray.z);
      float dusk=exp(-sq((a-glade.x)/.75));
      vec3 c=mix(airs[2],airs[1],smoothstep(.0,.23,h-.05*dusk));
      c=mix(c,airs[0],smoothstep(.12,.52,h));
      c+=airs[4]*dusk*(exp(-11.*abs(h-.04))*.6+.1*exp(-4.*abs(h)));
      vec4 v=fieldAt(neuralB,field3,8,vec2(a*2.2,h*7.)+salt);
      vec2 p=vec2(a*2.1+.006*clock,h*11.)+salt+.35*v.xy;
      float bank=fbm(p+.7*noise(p*1.3));
      float cloud=smoothstep(.45,.78,bank+.09*dusk)*smoothstep(.0,.1,h)*smoothstep(.55,.2,h);
      c=mix(c,mix(airs[1]*.8,airs[2]*.9+airs[4]*.5,dusk*exp(-5.*max(0.,h))),.6*cloud);
      // Dust of the Milky Way and the small stars that do not listen.
      float band=exp(-sq((h-.36-.33*(a-glade.y))/.12));
      float night=smoothstep(.09,.36,h)*(1.-.7*cloud);
      c+=vec3(.05,.075,.15)*band*night*smoothstep(.3,.8,fbm(vec2(a,h)*9.+salt));
      vec2 g=vec2(a,h)*125.,q=floor(g);
      float r=hash21(q+salt);
      vec2 o=g-q-.25-.5*vec2(hash21(q+3.),hash21(q+8.));
      c+=vec3(.7,.85,1.2)*step(.9-.14*band,r)*exp(-dot(o,o)*60.)*night*(.12+.5*fract(r*57.));
      // Two ranges of wooded hills.
      float far1=.052+.032*noise(vec2(a*3.1+salt,2.))+.012*noise(vec2(a*13.,5.))+.004*noise(vec2(a*90.,1.));
      float far2=.03+.028*noise(vec2(a*4.3-salt,7.))+.01*noise(vec2(a*19.,3.))+.005*noise(vec2(a*140.,4.));
      float px=fwidth(h);
      c=mix(c,mix(airs[3]*.62,airs[2],.36),smoothstep(-px,px,far1-h));
      c=mix(c,mix(airs[3]*.42,airs[2],.14)*(.9+.2*noise(vec2(a*60.,h*200.))),smoothstep(-px,px,far2-h));
      return c;
    }
  `,
  ).layers.enable(1);
}

// The forest in the distance: three rows of trunks and crowns, painted once
// into one texture and hung up at their own depths.
const rows = [
  [54, 20],
  [47, 19],
  [40, 18],
];
const woods = /* glsl */ `
${stageGLSL}
uniform vec2 glade;
varying vec2 st;
float row(vec2 p,float k){
  p.x+=salt*3.+k*37.;
  float x0=p.x;
  float cover=0.;
  // Crowns: heaps of leaves with sky between them.
  float tall=(8.6-1.1*k)*(.72+.62*noise(vec2(x0*.17,k)))+1.6*noise(vec2(x0*.55,k+4.));
  float open=smoothstep(2.+1.5*k,17.,abs(x0-salt*3.-k*37.-glade.x*(38.+7.*k)));
  tall*=mix(.17,1.6,open);
  float low=tall*(.27+.2*noise(vec2(x0*.4,9.)));
  float leaf=.5*fbm(p*vec2(.75,.95))+.34*noise(p*3.1)+.2*noise(p*8.3);
  float edge=max(smoothstep(tall*.62,tall*1.06,p.y),smoothstep(low*1.5,low*.7,p.y));
  cover=smoothstep(.0,.045,leaf-mix(.27,.72,edge)-.6*smoothstep(tall*1.02,tall*1.25,p.y));
  for(int i=-1;i<=1;i++){
    float cell=floor(x0/2.3)+float(i),r=hash21(vec2(cell,k+2.)),s=hash21(vec2(cell,k+9.));
    float at=(cell+.2+.6*r)*2.3+(s-.5)*.16*p.y+.13*sin(p.y*.8+9.*r);
    float girth=(.1+.24*s*s)*(1.-.045*p.y)*(1.+.8*exp(-2.2*p.y));
    cover=max(cover,smoothstep(.05,-.05,abs(x0-at)-girth)*step(p.y,tall*.8));
    // A few bare boughs.
    float up=p.y-(2.4+3.*s)-abs(x0-at)*(.5+.6*r);
    cover=max(cover,smoothstep(.05,.0,abs(up+.1*sin(5.*x0)))*smoothstep(1.9,1.5,abs(x0-at))*step(p.y,tall*.8)*.9);
  }
  // Brambles and ferns at their feet.
  float bush=(.75+1.3*noise(vec2(x0*.45,k+20.))+.5*noise(vec2(x0*2.3,k)))*(.5+.5*open);
  return max(cover,smoothstep(.0,.05,bush+.35*(noise(p*5.)-.5)-p.y));
}
void main(){
  gl_FragColor=vec4(${rows
    .map(([d, tall], k) => `row(vec2((st.x*2.-1.)*${halfWidth(d).toFixed(2)},st.y*${tall}.),${k}.)`)
    .join(',')},1.);
}
`;
export function forest(w, { ground }) {
  const target = new T.WebGLRenderTarget(3072, 768, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    wrapS: T.MirroredRepeatWrapping,
  });
  const bake = noCull(
    new T.PlaneGeometry(2, 2),
    shader(w.uniforms, screenVertex, woods, { depthTest: false, depthWrite: false }),
  );
  w.uniforms.forestMap = uniform(target.texture);
  const at = [],
    uv = [],
    index = [];
  rows.forEach(([d, tall], k) => {
    const half = halfWidth(d),
      foot = Math.min(...[-0.6, -0.3, 0, 0.3, 0.6].map((x) => ground(x * half, -d))) - 0.3;
    // The woods go on in a mirror beyond the edges of a normal screen.
    for (const [x, y] of [
      [-1.5, 0],
      [1.5, 0],
      [-1.5, 1],
      [1.5, 1],
    ]) {
      at.push(x * half, foot + tall * y, -d);
      uv.push(0.5 + 0.5 * x, y, k);
    }
    const v = 4 * k;
    index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  });
  mesh(
    w,
    geometry({ position: [at, 3], spot: [uv, 3] }, index),
    `
    attribute vec3 spot;
    varying vec3 at,seat;
    void main(){at=position;seat=spot;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
  `,
    /* glsl */ `
    ${head}
    uniform sampler2D forestMap;
    varying vec3 at,seat;
    void main(){
      vec3 v=texture(forestMap,seat.xy).rgb;
      float a=seat.z<.5?v.r:seat.z<1.5?v.g:v.b;
      if(a<.02)discard;
      float h=seat.y*18.;
      float leaf=noise(at.xy*2.7+seat.z*5.);
      vec3 c=mix(vec3(.004,.011,.017),vec3(.012,.03,.034),leaf)+airs[0]*.05*smoothstep(3.,12.,h);
      c+=glowOver(vec2(seat.x,.84+.03*seat.z),1.4*h)*vec3(.16,.22,.08)*(.3+1.1*leaf);
      c=haze(c,at);
      gl_FragColor=vec4(c,a);
    }
  `,
    { transparent: true, depthWrite: false },
    -80,
  );
  const camera = new T.Camera();
  let fresh = true;
  return {
    paint(renderer) {
      if (!fresh) return;
      fresh = false;
      renderer.setRenderTarget(target);
      renderer.render(bake, camera);
    },
    dispose() {
      target.dispose();
      bake.geometry.dispose();
      bake.material.dispose();
    },
  };
}

export function* floor(w, { ground }) {
  const nu = 140,
    nv = 100,
    at = [],
    index = [];
  for (let j = 0; j <= nv; j++) {
    if (j % 10 === 0) yield;
    for (let i = 0; i <= nu; i++) {
      const d = 1.6 * (62 / 1.6) ** (j / nv),
        x = ((i / nu) * 2 - 1) * (1.3 * d + 2);
      at.push(x, ground(x, -d), -d);
      if (i < nu && j < nv) {
        const v = j * (nu + 1) + i;
        index.push(v, v + 1, v + nu + 1, v + 1, v + nu + 2, v + nu + 1);
      }
    }
  }
  yield;
  mesh(
    w,
    geometry({ position: [at, 3] }, index),
    `
    varying vec3 at;
    void main(){at=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
  `,
    /* glsl */ `
    ${head}
    varying vec3 at;
    void main(){
      if(mirror>.5&&at.y<.0)discard;
      float tuft=noise(at.xz*vec2(3.1,1.3)+salt),fine=noise(at.xz*vec2(19.,5.));
      vec4 v=fieldAt(neuralA,field1,16,at.xz*.3);
      vec3 c=mix(vec3(.006,.018,.016),vec3(.017,.046,.026),.6*tuft+.3*fine+.12*v.x);
      vec3 l,h=heraldAt(at,l);
      c+=vec3(.14,.3,.055)*(glowAt(at)*.9+h)*(.25+.9*tuft*fine);
      c=mix(vec3(.006,.009,.01),c,smoothstep(.0,.13,at.y));
      gl_FragColor=vec4(haze(c,at),1.);
    }
  `,
    { side: T.DoubleSide },
    1,
  );
}

// Blades, reeds at the water and seed heads. Every instance is one ribbon
// that bends away from the wind.
export function* grasses(w, rng, { ground, shore, noise }, count, lairs) {
  const seat = [],
    trait = [];
  // The blades on the far bank come first: they are all the pond needs to hold.
  const bank = Math.round(count * 0.3);
  let tries = 0;
  while (seat.length < 4 * count) {
    if (++tries % 1000 === 0) yield;
    const d = seat.length < 4 * bank ? 13 + 9 * rng() : 3.1 * (46 / 3.1) ** (rng() ** 1.12),
      x = (rng() * 2 - 1) * (0.74 * d + 0.8 + 2.8 * smooth(5, 8, d)),
      z = -d;
    const s = shore(x, z);
    if (s < -0.25) continue;
    const wet = smooth(1.1, 0.1, s) * smooth(5, 8, d);
    const clump = noise(x * 0.9 + 5, z * 0.7);
    if (rng() > 0.3 + clump || (wet > 0.3 && d < 10 && Math.abs(x) < 0.4 * d && rng() < 0.7)) continue;
    const reed = rng() < 0.16 * wet;
    const seed = !reed && d < 13 && rng() < 0.13;
    let tall = reed
      ? 0.75 + 0.75 * rng()
      : (0.32 + 0.5 * rng()) * (0.55 + 0.8 * clump) * (seed ? 1.4 : 1) * mix(1, 0.52, smooth(9, 15, d));
    // Keep the view over the pond open.
    if (d < 8) tall *= mix(0.42, 1.3, smooth(0.2, 0.8, Math.abs(x - 0.4) / (0.66 * d)));
    // Nothing hides the legs of an animal.
    for (const [a, b] of lairs) if (Math.hypot(x - a, 0.6 * (z - b - 0.7)) < 1.15) tall *= 0.45;
    seat.push(x, Math.max(-0.05, ground(x, z)) - 0.03, z, rng());
    trait.push(
      tall * (1 + 0.006 * d),
      TAU * rng(),
      (0.0042 + 0.00115 * d) * (reed ? 1.4 : 0.8 + 0.6 * rng()),
      reed ? 1 : seed ? 2 : 0,
    );
  }
  yield;
  const g = billboards(count, { seat: [seat, 4], trait: [trait, 4] });
  const strip = [],
    index = [];
  for (let k = 0; k <= 4; k++) for (const s of [-1, 1]) strip.push(s, k / 4, 0);
  for (let k = 0; k < 8; k += 2) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  g.setAttribute('position', new T.Float32BufferAttribute(strip, 3));
  g.setIndex(index);
  const blades = mesh(
    w,
    g,
    /* glsl */ `
    ${head}
    attribute vec4 seat,trait;
    varying vec3 paint;
    void main(){
      float u=position.y,tall=trait.x;
      vec3 root=seat.xyz;
      vec4 v=fieldAt(neuralA,field1,16,root.xz*vec2(.34,.5)+vec2(.35*swift,.1*clock));
      // Gusts cross the meadow, and the bass leans on it.
      float gust=noise(vec2(root.x*.22-.55*clock,root.z*.16))-.4;
      float lean=.24+.22*seat.w+.24*gust+.13*v.x+.16*strain().x*v.y;
      if(trait.w==1.)lean*=.42;
      vec2 way=vec2(cos(trait.y),sin(trait.y)*.6)*lean+vec2(.36*gust+.1*v.z,0.);
      vec3 p=root;
      p.xz+=way*tall*u*u;
      p.y+=tall*u*(1.-.34*dot(way,way)*u);
      float girth=trait.z*(1.-.92*u*u);
      if(trait.w==2.)girth=trait.z*(.35+1.5*smoothstep(.68,.8,u)*smoothstep(1.04,.86,u))*(1.-.35*smoothstep(8.,16.,-root.z));
      if(trait.w==1.&&seat.w>.55)girth=trait.z*(.5+.75*smoothstep(.7,.74,u)*step(u,.8));
      vec3 light=glowAt(root+vec3(0.,.3*tall,0.)),l;
      light+=heraldAt(p,l);
      float deep=.16+.84*u;
      vec3 c=mix(vec3(.009,.028,.022),vec3(.03,.075,.045),u*(.5+.5*seat.w));
      c+=airs[1]*.05*u*u;
      vec3 leaf=mix(vec3(.1,.3,.06),vec3(.24,.38,.1),.5+.5*v.w*seat.w);
      if(trait.w==2.)leaf=mix(leaf,vec3(.75,.5,.26),smoothstep(.6,.8,u));
      if(trait.w==1.&&seat.w>.55)leaf=mix(leaf,vec3(.32,.15,.05),smoothstep(.7,.74,u));
      paint=haze(c+leaf*light*deep*(.8+.45*smoothstep(4.,11.,-p.z)),p);
      vec4 e=viewMatrix*vec4(p,1.);
      e.x+=position.x*max(girth,-.00042*e.z);
      gl_Position=projectionMatrix*e;
    }
  `,
    'varying vec3 paint;void main(){gl_FragColor=vec4(paint,1.);}',
    { side: T.DoubleSide },
    -5,
  );
  yield;
  // Small white umbels float over the grass.
  const dots = [],
    n = 900;
  while (dots.length < 4 * n) {
    const d = 5.5 * (34 / 5.5) ** rng(),
      x = (rng() * 2 - 1) * (0.72 * d),
      s = shore(x, -d);
    if (s < 0.4 || noise(x * 0.7 + 40, d * 0.5) < 0.5) continue;
    dots.push(x, ground(x, -d) + (0.4 + 0.45 * rng()) * mix(1, 0.6, smooth(9, 15, d)), -d, rng());
  }
  mesh(
    w,
    billboards(n, { seat: [dots, 4] }),
    /* glsl */ `
    ${head}
    attribute vec4 seat;
    varying vec2 st;
    varying vec3 paint;
    varying float own;
    void main(){
      vec3 p=seat.xyz;
      p.x+=.06*sin(clock*.9+seat.w*40.+p.x);
      vec3 l,light=glowAt(p)+heraldAt(p,l);
      own=seat.w;
      paint=haze(vec3(.07,.1,.17)+mix(vec3(.95,.9,.8),vec3(.95,.55,.75),step(.7,seat.w))*light*1.15,p);
      vec4 e=viewMatrix*vec4(p,1.);
      st=position.xy;
      e.xy+=position.xy*vec2(1.,.42)*(.022+.02*seat.w)*(1.+.045*-p.z);
      gl_Position=projectionMatrix*e;
    }
  `,
    /* glsl */ `
    varying vec2 st;
    varying vec3 paint;
    varying float own;
    void main(){
      float r=length(st),a=atan(st.y,st.x);
      float ring=.5+.5*cos(r*17.),spoke=.5+.5*cos(a*9.+own*30.);
      if(r>.72+.28*spoke||(ring*spoke<.16&&r>.25))discard;
      gl_FragColor=vec4(paint*(.6+.5*ring),1.);
    }
  `,
    {},
    -4,
  );
  return (few) => (blades.geometry.instanceCount = few ? bank : count);
}

// Trees grow bough by bough into tubes, with a place for leaves at every twig.
function plant(rng, out, { x, z, foot, girth, tall, levels, boughs, leaf }) {
  const v3 = (a, b, k) => a.map((v, i) => v + b[i] * k);
  const tube = (points, r0, r1, sides, root) => {
    const first = out.position.length / 3;
    let run = rng() * 20;
    points.forEach((p, s) => {
      const a = points[Math.max(0, s - 1)],
        b = points[Math.min(points.length - 1, s + 1)];
      const w = b.map((v, i) => v - a[i]),
        l = Math.hypot(...w) || 1;
      const t = w.map((v) => v / l);
      const h = Math.hypot(t[0], t[1]) || 1;
      const n = Math.abs(t[1]) > 0.9 ? [1, -t[0] / t[1], 0] : [t[1] / h, -t[0] / h, 0];
      const k = 1 / Math.hypot(...n);
      const u = n.map((v) => v * k),
        m = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      if (s) run += Math.hypot(...p.map((v, i) => v - points[s - 1][i]));
      const q = s / (points.length - 1);
      for (let i = 0; i <= sides; i++) {
        const c = (TAU * i) / sides;
        const d = u.map((v, j) => Math.cos(c) * v + Math.sin(c) * m[j]);
        let r = mix(r0, r1, q ** 0.8);
        // A bough swells where it leaves the trunk.
        if (!root) r *= 1 + 0.55 * Math.exp(-7 * q);
        // Roots spread like toes.
        if (root) {
          const up = p[1] - foot;
          r *=
            1 +
            1.25 * Math.exp(-up / 0.42) * (0.55 + 0.45 * Math.cos(5 * c + x)) +
            0.07 * Math.cos(7 * c + up) +
            0.05 * Math.sin(3 * c - up * 1.7);
        }
        out.position.push(...v3(p, d, r));
        out.normal.push(...d);
        out.bark.push((i / sides) * Math.max(3, Math.round(r0 * 14)), run, r0);
      }
    });
    for (let s = 0; s < points.length - 1; s++)
      for (let i = 0; i < sides; i++) {
        const a = first + s * (sides + 1) + i,
          b = a + sides + 1;
        out.index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  };
  const bough = (from, way, long, r, level) => {
    const points = [from];
    let d = way.slice(),
      p = from;
    const n = level > 1 ? 5 : 8,
      step = long / n;
    for (let i = 1; i <= n; i++) {
      const loose = 0.3 + 0.12 * level;
      d = d.map(
        (v, k) => v + loose * (rng() - 0.5) + (k === 1 ? 0.05 - 0.17 * (i / n) * (level ? 1 : 0.6) : 0),
      );
      const l = Math.hypot(...d);
      d = d.map((v) => v / l);
      p = v3(p, d, step);
      points.push(p);
      if (level < levels && i >= (level ? 1 : 2)) {
        const turns = i % 2 ? 1 : -1;
        const side = [d[2] * turns, 0.25 + 0.5 * rng(), -d[0] * turns];
        bough(
          p,
          v3(
            d.map((v) => 0.75 * v),
            side,
            0.75 + 0.3 * rng(),
          ),
          long * (0.42 + 0.22 * rng()) * (1 - (0.4 * i) / n),
          r * (1 - (0.7 * i) / n) * 0.62,
          level + 1,
        );
      }
      if (level >= levels || i === n) {
        for (let k = 0; k < leaf.each; k++)
          out.leaves.push(
            ...p.map((v) => v + (rng() - 0.5) * leaf.size * leaf.spread),
            rng(),
            leaf.size * (0.7 + 0.6 * rng()),
            TAU * rng(),
          );
      }
    }
    tube(points, r, r * 0.22, level ? 5 : 8);
    return points;
  };
  const trunk = [];
  const lean = (rng() - 0.5) * 0.1;
  for (let i = 0; i <= 26; i++) {
    const u = i / 26,
      h = tall * u ** 1.5;
    trunk.push([
      x + lean * h + 0.16 * girth * Math.sin(h * 0.7 + x),
      foot - 0.12 + h,
      z + 0.12 * girth * Math.sin(h * 0.9),
    ]);
  }
  tube(trunk, girth, girth * 0.42, 26, true);
  const paths = boughs.map(([h, a, long, thick, up]) => {
    const i = trunk.findIndex((p) => p[1] - foot >= h);
    const from = trunk[i < 0 ? 26 : i];
    return bough(from, [Math.cos(a), up, Math.sin(a)], long, girth * thick, 0);
  });
  return paths;
}

export function* trees(w, rng, land, hand) {
  const out = { position: [], normal: [], bark: [], index: [], leaves: [] };
  const { ground } = land;
  const at = (x, z) => ({ x, z, foot: ground(x, z) - 0.05 });
  const inward = hand > 0 ? Math.PI : 0;
  // The old oak. Its lowest bough crosses the picture; the owl lives there.
  const oak = at(6.75 * hand, -13);
  const paths = plant(rng, out, {
    ...oak,
    girth: 0.82,
    tall: 15.5,
    levels: 2,
    leaf: { each: 8, size: 0.17, spread: 4.4 },
    boughs: [
      [4.7, inward + 0.12 * hand, 5.8, 0.33, 0.3],
      [5.8, inward + 0.9 * hand, 4.6, 0.3, 0.5],
      [5, inward + Math.PI + 0.3, 4.4, 0.3, 0.4],
      [7.6, inward - 0.1, 6, 0.26, 0.42],
      [7, inward + Math.PI, 4.4, 0.24, 0.4],
    ],
  });
  yield;
  // Across the pond stands another, half lost in the mist.
  const beech = at(-12.2 * hand, -19.5);
  plant(rng, out, {
    ...beech,
    girth: 0.78,
    tall: 13,
    levels: 2,
    leaf: { each: 6, size: 0.26, spread: 4.2 },
    boughs: [
      [5.2, inward + Math.PI + 0.4 * hand, 5.4, 0.3, 0.45],
      [6.4, inward + Math.PI - 0.4, 6.4, 0.3, 0.42],
      [8.2, inward + Math.PI, 7, 0.27, 0.35],
      [8.8, inward + 1.2, 4.4, 0.25, 0.6],
    ],
  });
  for (let i = 0; i < 7; i++) {
    yield;
    const d = 25 + 2.1 * i,
      s = i % 2 ? hand : -hand;
    const x = s * d * (0.44 + 0.06 * (i % 4) + 0.09 * rng());
    const boughs = [];
    for (let k = 0; k < 6; k++)
      boughs.push([3.6 + 1.2 * k + rng(), 2.4 * k + 6 * rng(), 5.4 - 0.35 * k, 0.3, 0.45]);
    plant(rng, out, {
      ...at(x, -d),
      girth: 0.4 + 0.3 * rng(),
      tall: 11 + 3 * rng(),
      levels: 1,
      leaf: { each: 9, size: 0.46, spread: 3.6 },
      boughs,
    });
  }
  mesh(
    w,
    geometry({ position: [out.position, 3], normal: [out.normal, 3], bark: [out.bark, 3] }, out.index),
    `
    attribute vec3 bark;
    varying vec3 at,n,skin;
    void main(){at=position;n=normal;skin=bark;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
  `,
    /* glsl */ `
    ${head}
    varying vec3 at,n,skin;
    void main(){
      if(mirror>.5&&at.y<0.)discard;
      // Furrows: ridges that run along the trunk, meet and part again.
      vec2 q=vec2(skin.x,skin.y*.55/(.25+skin.z));
      float warp=noise(q*vec2(.9,1.1));
      float ridge=abs(2.*noise(vec2(q.x*1.4+1.3*warp,q.y*.9))-1.);
      float fine=noise(vec2(q.x*5.+3.*warp,q.y*4.));
      float h=smoothstep(.0,.55,ridge)*.75+.25*fine;
      vec3 a=dFdx(at),b=dFdy(at),nn=normalize(n);
      vec3 r1=cross(b,nn),r2=cross(nn,a);
      float det=dot(a,r1);
      vec3 grad=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
      float big=smoothstep(.02,.12,skin.z);
      nn=normalize(abs(det)*nn-.11*big*grad);
      float moss=smoothstep(.35,.8,nn.y+.5*noise(at.xz*3.)+.6*exp(-1.1*max(0.,at.y))-.15)*big;
      vec3 base=mix(vec3(.16,.115,.085),vec3(.36,.29,.22),h);
      base=mix(base,vec3(.16,.27,.055),.75*moss);
      base*=.12+.95*h;
      vec3 v=normalize(cameraPosition-at);
      vec3 l=glowFrom(at),k,s=heraldAt(at,k);
      vec3 light=glowAt(at)*sat(.28+.8*dot(nn,l))*1.25+s*sat(.15+dot(nn,k));
      vec3 c=base*(airs[1]*.2*(.5+.5*nn.y+.3*h)+light);
      c+=airs[1]*.09*pow(1.-sat(dot(nn,v)),3.)*(.4+.6*h)*big;
      gl_FragColor=vec4(haze(c,at),1.);
    }
  `,
    { side: T.DoubleSide },
    -8,
  );
  yield;
  // Leave the owl a window.
  const [ox, oy, oz] = paths[0][2];
  const kept = [];
  for (let i = 0; i < out.leaves.length; i += 6) {
    if (i % 12000 === 0) yield;
    const [a, b, c] = out.leaves.slice(i, i + 3);
    if (c > oz - 1.5 && c < oz + 9 && Math.hypot(a - ox, b - oy - 0.75) < 1.25) continue;
    kept.push(...out.leaves.slice(i, i + 6));
  }
  out.leaves = kept;
  const n = out.leaves.length / 6,
    seat = new Float32Array(4 * n),
    trait = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    if (i % 4000 === 0) yield;
    seat.set(out.leaves.slice(6 * i, 6 * i + 4), 4 * i);
    trait.set(out.leaves.slice(6 * i + 4, 6 * i + 6), 2 * i);
  }
  mesh(
    w,
    billboards(n, { seat: [seat, 4], trait: [trait, 2] }),
    /* glsl */ `
    ${head}
    attribute vec4 seat;
    attribute vec2 trait;
    varying vec2 st;
    varying vec3 paint,lit;
    varying float own;
    void main(){
      vec3 p=seat.xyz;
      float stir=sin(1.1*clock+seat.w*30.+p.x)*.5+sin(2.3*clock+p.z*3.)*.3;
      p+=vec3(.035,.02,0.)*stir*(1.+1.4*strain().x);
      vec3 l,s=heraldAt(p,l);
      vec3 light=glowOver(toMap(p),.6*p.y)+s;
      own=seat.w;
      float clump=smoothstep(.25,.75,noise(p.xy*1.5+p.z*2.))*.7+.3*seat.w;
      vec3 deep=mix(vec3(.003,.011,.012),vec3(.014,.04,.03),clump);
      paint=haze(deep+airs[0]*.05*clump,p);
      lit=mix(vec3(.15,.33,.05),vec3(.34,.42,.08),seat.w)*light*(.35+1.3*clump*clump)*exp(-.012*-p.z);
      vec4 e=viewMatrix*vec4(p,1.);
      st=position.xy;
      e.xy+=turn(trait.y+.12*stir)*position.xy*trait.x;
      gl_Position=projectionMatrix*e;
    }
  `,
    /* glsl */ `
    varying vec2 st;
    varying vec3 paint,lit;
    varying float own;
    void main(){
      // A spray of lobed oak leaves.
      float a=atan(st.y,st.x),r=length(st);
      float k=6.+floor(own*3.),cell=floor(a*k/6.2831853+.5),off=a-cell*6.2831853/k;
      float long_=.72+.28*fract(sin(cell*12.9+own*78.)*437.5);
      vec2 q=r*vec2(cos(off),sin(off))/long_;
      float wide=.21*sin(3.14159*pow(clamp((q.x-.12)/.88,0.,1.),.75))*(1.+.2*cos(q.x*24.));
      if(abs(q.y)>wide)discard;
      float vein=exp(-abs(q.y)*40.);
      gl_FragColor=vec4(paint*(.75+.5*q.x)+lit*(.35+.75*q.x+.25*vein),1.);
    }
  `,
    {},
    -7,
  );
  return { perch: paths[0] };
}

// Foxgloves: a spire of bells, each a small lampshade. A lantern that sits
// inside one lights it from within.
export function foxgloves(w, rng, { ground }, places) {
  const at = [],
    normal = [],
    trait = [],
    index = [];
  const ring = 9;
  for (const [x, z, tall] of places) {
    const foot = ground(x, z) - 0.04,
      own = rng(),
      lean = 0.22 * (rng() - 0.5);
    const stem = (u) => [x + lean * tall * u * u, foot + tall * u, z];
    const base = at.length / 3;
    for (let k = 0; k <= 8; k++) {
      const p = stem(k / 8);
      for (let i = 0; i < 5; i++) {
        const a = (TAU * i) / 5,
          r = 0.011 * (1.1 - k / 8) + 0.002;
        at.push(p[0] + r * Math.cos(a), p[1], p[2] + r * Math.sin(a));
        normal.push(Math.cos(a), 0, Math.sin(a));
        trait.push(-1, k / 8, own, 0);
        if (k < 8) {
          const c = base + k * 5 + i,
            d = base + k * 5 + ((i + 1) % 5);
          index.push(c, d, c + 5, d, d + 5, c + 5);
        }
      }
    }
    const bells = 24 + Math.floor(8 * rng());
    for (let b = 0; b < bells; b++) {
      const u = 0.42 + (0.57 * b) / bells,
        size = (0.075 * (1.06 - (0.95 * b) / bells) + 0.012) * (0.75 + 0.25 * tall);
      const a = b * 2.4 + own * 9,
        // Most look at the light, as they do on a real spire.
        cx = 0.9 * Math.cos(a),
        cz = 0.45 + 0.75 * Math.sin(a),
        l = Math.hypot(cx, cz, 0.75),
        way = [cx / l, -0.75 / l, cz / l];
      const p = stem(u);
      const s = [way[2], 0, -way[0]],
        sl = Math.hypot(...s),
        e = s.map((v) => v / sl),
        f = [way[1] * e[2] - way[2] * e[1], way[2] * e[0] - way[0] * e[2], way[0] * e[1] - way[1] * e[0]];
      const first = at.length / 3;
      const profile = [
        [0, 0.12],
        [0.18, 0.3],
        [0.5, 0.36],
        [0.82, 0.42],
        [1, 0.6],
      ];
      profile.forEach(([t, r], k) => {
        for (let i = 0; i <= ring; i++) {
          const c = (TAU * i) / ring,
            lip = k === 4 ? 1 + 0.12 * Math.cos(5 * c) : 1;
          const d = e.map((v, j) => v * Math.cos(c) + f[j] * Math.sin(c));
          at.push(...p.map((v, j) => v + way[j] * size * (0.15 + t * 1.25) + d[j] * r * size * lip));
          normal.push(...d);
          trait.push(t, u, own, b);
          if (k < 4 && i < ring) {
            const g = first + k * (ring + 1) + i;
            index.push(g, g + 1, g + ring + 1, g + 1, g + ring + 2, g + ring + 1);
          }
        }
      });
    }
  }
  mesh(
    w,
    geometry({ position: [at, 3], normal: [normal, 3], trait: [trait, 4] }, index),
    /* glsl */ `
    ${head}
    attribute vec4 trait;
    varying vec3 at,n;
    varying vec4 part;
    varying float lamp;
    void main(){
      vec3 p=position;
      float sway=(noise(vec2(p.x*.4-.5*clock,trait.z*9.))-.45)*.16+.05*strain().x*sin(3.*clock+trait.z*20.);
      p.x+=sway*sq(trait.y);
      at=p;n=normal;part=trait;
      // Which lantern lives in this bell, if any.
      float r=hash21(vec2(trait.w,trait.z*97.));
      ivec2 cell=ivec2(int(r*89.)+3,int(trait.z*31.)+4);
      lamp=trait.x<0.||r<.62?0.:flash(texelFetch(swarm,cell,0).r);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,
    /* glsl */ `
    ${head}
    varying vec3 at,n;
    varying vec4 part;
    varying float lamp;
    void main(){
      vec3 nn=normalize(gl_FrontFacing?n:-n),l=glowFrom(at),k,s=heraldAt(at,k);
      vec3 light=glowAt(at)*(.35+.65*sat(.4+dot(nn,l)))+s;
      vec3 c;
      if(part.x<0.)c=vec3(.05,.11,.04)*(airs[1]*.5+light);
      else{
        vec3 petal=mix(vec3(.62,.12,.42),vec3(.5,.2,.72),part.z);
        petal=mix(petal,vec3(.92,.72,.86),step(.8,part.z)*.8);
        float inside=gl_FrontFacing?0.:1.;
        float spots=step(.72,noise(at.xy*170.));
        petal=mix(petal,mix(vec3(.95,.8,.9),vec3(.25,.02,.12),spots),inside*.8);
        c=petal*(airs[1]*.38*(.5+.5*nn.y)+airs[4]*.05+light*1.1);
        c+=petal*vec3(1.5,1.1,.5)*lamp*(.35+1.2*(1.-part.x))*1.6;
        c*=.6+.5*part.x;
      }
      gl_FragColor=vec4(haze(c,at),1.);
    }
  `,
    { side: T.DoubleSide },
    -6,
    false,
  );
}

// Still water. It holds the picture above it, bent a little by the ripples.
export function pond(w) {
  const drops = (w.uniforms.drops = uniform(Array.from({ length: 6 }, () => new T.Vector4(0, 0, 99, 0))));
  mesh(
    w,
    geometry(
      {
        position: [[-14, 0, -4.5, 14, 0, -4.5, -14, 0, -20, 14, 0, -20], 3],
      },
      [0, 1, 2, 1, 3, 2],
    ),
    `
    varying vec3 at;
    void main(){at=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
  `,
    /* glsl */ `
    ${head}
    uniform sampler2D mirrorMap;
    uniform mat4 mirrorView;
    uniform vec4 drops[6];
    varying vec3 at;
    void main(){
      vec2 p=at.xz;
      float edge=texture(land,toMap(at)).g;
      vec4 v=fieldAt(neuralA,field2,8,p*vec2(1.1,2.3)+vec2(.1*clock,.24*swift));
      vec4 q=fieldAt(neuralB,field2,8,p*vec2(3.3,7.)-vec2(.13*clock,.4*swift));
      vec2 push=.0065*v.xy+.0035*q.xy*(.5+tone.x);
      float ring=0.;
      for(int i=0;i<6;i++){
        vec4 d=drops[i];
        if(d.z>4.)continue;
        vec2 o=p-d.xy;
        float r=length(o),front=.72*d.z,x=r-front;
        float wave=sin(24.*x)*exp(-sq(x*2.6)-.8*d.z)*step(r,front+.8)*d.w;
        push+=o/max(r,.01)*wave*.035;
        ring+=wave;
      }
      vec4 h=mirrorView*vec4(at,1.);
      vec2 uv=h.xy/h.w*.5+.5;
      uv+=push*vec2(1.,1.9);
      vec3 seen=texture(mirrorMap,clamp(uv,.002,.998)).rgb;
      float d=length(at-cameraPosition),face=sat(cameraPosition.y/d);
      float fresnel=.34+.66*pow(1.-face,3.2);
      vec3 c=mix(vec3(.003,.013,.02),seen*vec3(.86,.95,1.02),fresnel);
      vec3 way;
      c+=(airs[2]*.12+.5*heraldAt(at+vec3(0.,.1,0.),way))*max(0.,ring);
      // Lily pads near the shore, one flower here and there.
      vec2 g=p*vec2(1.05,1.25)+salt,cell=floor(g);
      float r=hash21(cell+4.),s=hash21(cell+9.);
      vec2 o=g-cell-.5-.2*(vec2(r,s)-.5);
      float pad=length(o)-(.2+.17*s),a=atan(o.y,o.x);
      float here=step(.62,r)*smoothstep(-2.3,-1.,edge)*smoothstep(-.05,-.4,edge);
      float cut=smoothstep(.0,.1,abs(sin(.5*(a-9.*r)))-.09);
      float on=here*smoothstep(.012,-.012,pad)*cut;
      vec3 light=glowAt(at),l;
      light+=heraldAt(at,l);
      vec3 leaf=mix(vec3(.012,.04,.03),vec3(.02,.065,.04),.5+.5*cos(a*11.))+airs[1]*.035;
      leaf+=vec3(.16,.36,.08)*light*(.6+.4*cos(a*11.))+airs[1]*.16*smoothstep(-.05,-.01,pad);
      c=mix(c,leaf,on);
      // A thin line of foam-colored light where water meets land.
      c+=airs[1]*.10*bell(edge*7.+.6);
      gl_FragColor=vec4(haze(c,at),1.);
    }
  `,
    { side: T.DoubleSide },
    2,
    false,
  );
  return drops.value;
}

// Low mist in sheets, one behind the other. It has no light of its own to
// speak of, and carries every lantern near it.
export function mist(w) {
  const layers = [38, 30, 23, 17.5, 13, 9];
  const at = [],
    index = [];
  layers.forEach((d, k) => {
    for (const [x, y] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ])
      at.push(x, y, d);
    const v = 4 * k;
    index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  });
  mesh(
    w,
    geometry({ position: [at, 3] }, index),
    /* glsl */ `
    ${head}
    varying vec3 at;
    varying vec2 st;
    void main(){
      float d=position.z;
      st=position.xy;
      at=vec3(position.x*1.6*wide(d),0.,-d);
      at.y=-.1+max(0.,texture(land,toMap(vec3(0.,0.,-d))).r-.3)+position.y*(2.3+.075*d);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `,
    /* glsl */ `
    ${head}
    varying vec3 at;
    varying vec2 st;
    void main(){
      float d=-at.z;
      vec2 q=vec2(at.x*.17+.045*clock+d,at.y*.55-.02*clock);
      float wisp=.6*noise(q+.5*noise(q*2.1))+.4*noise(q*vec2(2.7,2.2)+4.);
      float a=smoothstep(0.,.12,st.y)*sq(1.-st.y)*smoothstep(.22,.85,wisp);
      a*=.35*(.75+.35*mass.x);
      vec2 m=toMap(at);
      vec3 l;
      vec3 light=texture(glowMap,m).rgb*exp(-.35*at.y)*.62+heraldAt(at,l)*.42;
      vec3 c=mix(airs[3],airs[2],.35)*.8+light;
      gl_FragColor=vec4(c,a);
    }
  `,
    { transparent: true, depthWrite: false },
    8,
    false,
  );
}

// Moths, and the dust that hangs in the light.
export function moths(w) {
  scatter(
    w,
    260,
    /* glsl */ `
    float r=hash21(vec2(id,2.)),s=hash21(vec2(id,7.));
    float d=3.5+17.*r;
    p=vec3((s*2.-1.)*.7*d+.6*sin(.3*clock+id),.6+2.6*fract(s*7.7)+.4*sin(.41*clock+2.*id),-d);
    p.x+=.12*D.x;
    vec3 light=glowAt(p);
    paint=mix(vec3(.4,.5,.65),vec3(1.,.9,.7),.5)*(light*.75+.02);
    size=.02+.02*s;
    alpha=.8;
  `,
    {
      order: 10,
      code: valleyGLSL,
      fragment: 'gl_FragColor=vec4(paint,exp(-dot(st,st)*7.)*alpha);',
    },
  );
}
