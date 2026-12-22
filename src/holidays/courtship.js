import * as T from 'three';
import { Parts, PI, RIGHT, gold, lit, metal, stone, wood, surface, vec } from '../craft.js';
import { mix, random, smooth, TAU } from '../random.js';
import { shader, noCull, uniform, color } from '../world.js';
import { lake } from '../weather.js';
import { atmosphere, flutter, particleInputs, constellation, instances } from './atmosphere.js';
import { stage, frame, titles, travel } from './stage.js';
import { scatter } from '../radio/stage.js';
import { dreamGLSL, figures } from '../radio/dream.js';
import { interlude, lane } from './midnight.js';

const { cos, sin } = Math;
const both = [-1, 1],
  black = 0x23172b,
  beak = 0xff7434,
  iron = metal(0x46203f, 0.531);

// Every primary and covert has an anchored root and its own live plumage
// sample. The wing opens about the shoulder and carries the shorter coverts.
function feathers(w, parent, side) {
  const data = [],
    shape = [];
  const rng = random(w.seed ^ (side < 0 ? 731 : 517));
  for (const s of both) {
    for (let row = 0; row < 5; row++) {
      const n = 17 - row;
      for (let j = 0; j < n; j++) {
        const u = j / (n - 1),
          p = w.models.nets.plumage.sample(rng, 0.146);
        data.push(u, row * 0.25, s, p[0]);
        shape.push(p[1], p[2], p[3], p[6]);
      }
    }
  }
  const g = instances(new T.SphereGeometry(1, 11, 8), data.length / 4, {
    root: [data, 4],
    detail: [shape, 4],
  });
  const fan = uniform(0);
  const mat = shader(
    { ...w.uniforms, fan, white: uniform(color(side < 0 ? 0xffe7e3 : 0xe4e9ff)) },
    /* glsl */ `
    ${particleInputs}
    uniform int plumageRow;
    uniform float fan;
    attribute vec4 root,detail;
    varying vec3 loc;
    varying float tint;
    void main(){
      int id=gl_InstanceID;
      ivec2 cell=fieldCell(plumageRow,id);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      float u=root.x,v=root.y,s=root.z;
      float l=.5-.5*position.x;
      float span=.577+.396*u-.235*v+.074*a.x+.071*root.w;
      vec3 p=vec3(.523-u*1.13,.127+v*.241+.087*sin(3.14*u),s*(.375+.143*sin(u*3.1416)-v*.135));
      float opening=fan*(.76+.251*a.y)+.255*partAt(2.,u,.23*s+.12*v);
      p.x-=l*span;
      p.y+=l*(.148+.36*u+.263*opening-.084*v+.059*detail.y)+.146*position.y*(1.03-.21*l);
      p.y+=l*l*(.123*detail.x+.099*b.w+.087*sound.y+.046*sin(4.45*tempo+u*8.+a.z));
      p.z+=s*(l*(.091-.267*u+.181*opening+.093*b.z) + l*l*.064*b.y);
      p.z+=position.z*.04;
      p.yz=rot(s*(-opening*.428-.119*lift))*(p.yz-vec2(.073,s*.231))+vec2(.073,s*.231);
      loc=position;tint=.79+.197*detail.w+.105*a.w+.167*v;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,
    /* glsl */ `
    uniform vec3 white;
    varying vec3 loc;
    varying float tint;
    void main(){
      float vein=sin(58.*(loc.x-abs(loc.y)*.319));
      float quill=exp(-abs(loc.y)*36.);
      float edge=abs(loc.z);
      vec3 c=mix(vec3(.413,.281,.539),white,smoothstep(-.848,.918,loc.y+.671*edge));
      c*=.74+.353*edge+.029*vein+.088*quill;
      gl_FragColor=vec4(c*tint,1.);
    }
  `,
    { side: T.DoubleSide }
  );
  parent.add(noCull(g, mat));
  return fan;
}

// A tapered tube following a cubic spline, with a continuous frame along
// the entire neck. Both the curve and bill are articulated, so the birds
// can drink, look at each other and trace a heart without a mesh swap.
function neck(b, paint) {
  const rings = 32,
    sides = 16,
    tri = [];
  const path = new T.CatmullRomCurve3(Array.from({ length: 8 }, () => vec()));
  for (let j = 0; j < rings; j++)
    for (let k = 0; k < sides; k++) {
      const i = j * sides + k,
        p = j * sides + ((k + 1) % sides);
      tri.push(i, p + sides, p, i, i + sides, p + sides);
    }
  const geo = surface(new Float32Array((rings + 1) * sides * 3), tri);
  const position = geo.attributes.position,
    normal = geo.attributes.normal;
  const point = vec(),
    tangent = vec();
  b.part(geo, paint, 0, 0, 0);
  return (bow, glance, reach) => {
    const p = path.points;
    p[0].set(0.412, -0.105, 0);
    p[1].set(0.787, 0.134, 0);
    p[2].set(0.768 + 0.071 * reach, 0.414, 0.061 * glance);
    p[3].set(0.481 + 0.434 * bow, 0.786 - 0.142 * bow, 0.121 * glance);
    p[4].set(0.272 + 0.842 * bow + 0.096 * reach, 1.152 - 0.633 * bow, 0.182 * glance);
    p[5].set(0.302 + 1.016 * bow + 0.118 * reach, 1.477 - 1.136 * bow, 0.281 * glance);
    p[6].set(0.551 + 0.982 * bow + 0.121 * reach, 1.669 - 1.464 * bow, 0.287 * glance);
    p[7].set(0.82 + 0.841 * bow + 0.127 * reach, 1.606 - 1.618 * bow, 0.29 * glance);
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      path.getPoint(t, point);
      path.getTangent(t, tangent);
      const r = 0.104 + 0.216 * (1 - smooth(0, 0.59, t)) + 0.013 * smooth(0.735, 1, t);
      const s = Math.hypot(tangent.x, tangent.y);
      const nx = tangent.y / s,
        ny = -tangent.x / s;
      for (let k = 0; k < sides; k++) {
        const a = (TAU * k) / sides,
          c = cos(a),
          z = sin(a);
        const x = c * nx - (z * tangent.z * tangent.x) / s;
        const y = c * ny - (z * tangent.z * tangent.y) / s;
        const i = j * sides + k;
        position.setXYZ(i, point.x + r * x, point.y + r * y, point.z + r * s * z);
        normal.setXYZ(i, x, y, s * z);
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    return p[7];
  };
}

function ripples(w, parent) {
  const mesh = noCull(
    new T.PlaneGeometry(4.34, 2.88),
    shader(
      w.uniforms,
      /* glsl */ `
    varying vec2 p;
    void main(){
      p=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `,
      /* glsl */ `
    ${particleInputs}
    uniform int plumageRow;
    varying vec2 p;
    void main(){
      vec4 g=fieldAt(neuralA,plumageRow,16,p*vec2(11.,12.)+.14*clock);
      float d=length(p*vec2(.782,1.217))+.039*g.y;
      float u=fract(d*5.11-.575*tempo);
      float peak=1.-smoothstep(.014,.143,abs(u-.5));
      float r=smoothstep(.551,.773,d)*(1.-smoothstep(.811,1.59,d));
      float a=.60*(1.-smoothstep(.452,1.047,d));
      vec3 col=mix(vec3(.024,.008,.059),vec3(.868,.458,.603),r*peak);
      gl_FragColor=vec4(col,a+.49*r*peak*(.656+.301*g.z));
    }
  `,
      { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }
    ),
    2
  );
  mesh.rotation.x = -RIGHT;
  mesh.layers.set(1);
  parent.add(mesh);
  return mesh;
}

function swan(w, side) {
  const root = new T.Group(),
    body = new T.Group(),
    face = new T.Group();
  w.scene.add(root);
  root.add(body);
  body.add(face);
  const paint = side < 0 ? 0xffefec : 0xefeafd;
  const b = new Parts(w);
  b.ball(paint, 0, 0.031, 0, 0.985, 0.494, 0.597, null, 38);
  b.ball(paint, -0.489, 0.166, 0, 0.779, 0.382, 0.496, [0, 0, -0.239], 29);
  b.ball(paint, 0.524, 0.023, 0, 0.543, 0.465, 0.474, [0, 0, 0.194], 29);
  for (let j = -3; j <= 3; j++)
    b.ball(paint, -1.054, 0.332, 0.078 * j, 0.538, 0.112, 0.091, [0, j * 0.047, -0.264 - 0.031 * cos(j)], 13);
  const trace = neck(b, paint);
  trace(0, 0, 0);
  const solids = b.bake(body);
  solids.traverse((o) => {
    if (o.isMesh) o.frustumCulled = false;
  });
  const fan = feathers(w, body, side);
  b.ball(paint, 0.047, 0.026, 0, 0.258, 0.182, 0.164, [0, 0, -0.237], 26);
  b.ball(black, 0.205, -0.028, 0, 0.106, 0.112, 0.147, [0, 0, -0.23], 20);
  b.ball(beak, 0.361, -0.11, 0, 0.19, 0.064, 0.104, [0, 0, -0.525], 23);
  b.ball(black, 0.512, -0.202, 0, 0.037, 0.042, 0.074, [0, 0, -0.514], 16);
  b.ball(black, 0.254, 0.023, 0, 0.058, 0.061, 0.069);
  for (const sign of both) {
    b.ball(black, 0.151, 0.038, 0.126 * sign, 0.079, 0.042, 0.025, [0, 0, -0.167]);
    b.ball(0x63402b, 0.122, 0.049, 0.149 * sign, 0.041, 0.037, 0.017);
    b.ball(0x130d1f, 0.121, 0.052, 0.161 * sign, 0.026, 0.027, 0.011);
    b.ball(lit(0xffefca, 1.388), 0.127, 0.062, 0.172 * sign, 0.009);
    b.ball(0x541c24, 0.353, -0.062, 0.084 * sign, 0.029, 0.008, 0.011, [0, 0, -0.469]);
  }
  b.bake(face);
  const rings = ripples(w, root);
  return (t, q, dive, drift, leader) => {
    const a = w.movement.pose,
      tempo = w.movement.tempo,
      free = 1 - q;
    const lead = Number(side === leader);
    const u = w.movement.phase,
      action = w.movement.action;
    // A little call and response. The second bird follows a fraction
    // of a phrase later, with both back at rest before an early cut.
    const v = u - (lead ? 0 : 0.192);
    const reply = smooth(0.076, 0.23, v) * (1 - smooth(0.358, 0.592, v));
    const answer = action === 'answer' ? reply : 0;
    const turn = action === 'glide' ? smooth(0.077, 0.343, u) * (1 - smooth(0.516, 0.863, u)) : 0;
    const display = action === 'display' ? reply : 0;
    const bow = dive * (lead ? 0.942 : 0.297) + answer * (0.482 + 0.114 * a[10]);
    const glance = (0.881 * drift + 0.13 * side - 0.526 * side * turn) * free;
    const listen = w.stroke.part(0, 0.152, 0.25 * side);
    const reach = (0.119 * listen + a[8] * 0.924 + 0.14 * sin(tempo + side)) * free;
    const sway = 0.414 * sin(tempo * 0.776 + side);
    const range = 1.992 + 0.27 * a[9] + 0.235 * side * sway + 0.306 * dive + 0.186 * turn;
    root.position.set(
      side * mix(range, 1.325, q),
      0,
      free * (0.498 * side * drift + 0.199 * cos(tempo * 0.64 + side) + turn * (lead ? 0.823 : -0.573)) +
        0.045 * sin(t)
    );
    root.rotation.y = (side > 0 ? PI : 0) + free * (0.204 * drift + 0.168 * side * sway + 0.52 * side * turn);
    body.position.y = 0.327 + 0.027 * sin(tempo * 1.374 + side * free) + 0.012 * w.air.pulse;
    body.rotation.z = 0.019 * sin(tempo * 1.461 + side * free);
    rings.position.y = 0.018;
    rings.scale.setScalar(1 + 0.117 * w.stroke.part(0, 0.74, 0.25 * side));
    const end = trace(bow, glance, reach);
    face.position.copy(end);
    face.rotation.set(
      0.109 * glance,
      -0.22 * glance,
      -0.534 * bow - 0.071 * q + 0.041 * free * cos(tempo * 1.77) + 0.273 * display
    );
    fan.value =
      0.162 +
      0.291 * w.stroke.part(1, 0.31, 0.25 * side) +
      display * (0.843 + 0.178 * cos(tempo * 8.04)) +
      0.289 * answer +
      0.427 * q +
      0.176 * lead * Math.max(q, dive) +
      0.154 * a[8] +
      0.179 * sway +
      0.38 * w.air.level +
      0.181 * w.movement.lift;
  };
}
// Paper lights have a solid body, recessed flame and dark banding.
// Some drift across the water. Others lift through the distant haze.
function flotilla(w, rng) {
  const count = w.special ? 284 : 192;
  const places = [];
  for (let i = 0; i < count; i++) {
    const g = w.models.nets.lantern.sample(rng, 0.22);
    const water = i % 4 === 0;
    const x = (i % 2 ? 1 : -1) * (0.5 + 14.19 * rng());
    const z = water ? -2.03 - 3.97 * rng() : -6.9 - 12 * rng();
    places.push(water ? 12.77 * g[1] : x, z, rng(), g[3]);
  }
  const profile = [
    [0.001, -0.4],
    [0.313, -0.41],
    [0.396, -0.508],
    [0.421, -0.36],
    [0.497, 0.213],
    [0.436, 0.411],
    [0.337, 0.492],
    [0.001, 0.5],
  ];
  const g = instances(
    new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      12
    ),
    count,
    { place: [places, 4] }
  );
  const mat = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    uniform int lanternRow;
    attribute vec4 place;
    varying vec3 st;
    varying vec3 ink;
    varying float wick;
    void main(){
      ivec2 uv=fieldCell(lanternRow,gl_InstanceID);
      vec4 v=texelFetch(neuralA,uv,0),b=texelFetch(neuralB,uv,0);
      bool water=(gl_InstanceID%4)==0;
      float q=fract(place.z+tempo*(.03+.011*place.w));
      float dim=water?1.:smoothstep(0.,.091,q)*(1.-smoothstep(.891,1.,q));
      float h=(water?.222:.318)*(.91+.391*place.w+.2*v.y)*dim;
      vec3 loc=vec3(place.x,water?h*.516:14.*q,place.y);
      float t=clock*.74+place.x*2.1;
      loc.x+=.682*v.x+.438*sin(t*.387+b.y)+windShift*.344;
      loc.z+=.291*b.z+.258*cos(t*.41);
      loc.y+=(water?.021:.431)*(v.z+.14*sin(t)+.312*lift);
      st=position;
      vec3 p=st*h;
      p.xy=rot(.138*v.w+.071*sin(t+b.z))*p.xy;
      gl_Position=projectionMatrix*viewMatrix*vec4(p+loc,1.);
      ink=mix(vec3(1.,.087,.116),vec3(1.,.59,.092),smoothstep(-.717,.664,b.w));
      wick=(1.616+.521*v.z+.224*b.x+.104*sin(t*7.))*shimmer(crest(.5+place.x*.037));
    }
  `,
    /* glsl */ `
    varying vec3 st;
    varying vec3 ink;
    varying float wick;
    void main(){
      float h=st.y+.49;
      float band=smoothstep(.019,.052,h)*(1.-smoothstep(.899,.938,h));
      float ridge=smoothstep(.06,.18,abs(fract(h*11.)-.5));
      float glow=exp(-3.81*abs(st.y+.241));
      vec3 c=mix(ink,vec3(1.,.765,.35),glow*.789)*wick;
      c*=.411+1.684*glow;
      gl_FragColor=vec4(mix(ink*.2,c*(.79+.21*ridge),band),1.);
    }
  `
  );
  w.scene.add(noCull(g, mat));
}

function bridge(b) {
  const patina = stone(0x74415a),
    trim = stone(0xffb57e);
  const n = 54;
  const z = -8.682;
  for (let i = 0; i < n; i++) {
    const theta = (PI * (i + 0.5)) / n,
      x = cos(theta),
      y = sin(theta);
    const r = 4.341;
    const low = 2.136 * y - 0.073,
      top = 2.461 + 1.232 * y;
    const length = r * 2 * sin(PI / (n * 2)) * y;
    b.box(i % 2 ? patina : stone(0x6b3550), x * r, (low + top) / 2, z, length + 0.029, top - low, 1.384);
    b.soft(trim, x * r, low + 0.081, z + 0.701, 0.289, 0.201, 0.17, [0, 0, Math.atan2(-2.136 * x, r * y)]);
    if (i % 3 === 1) {
      b.soft(iron, x * r, top - 0.345, z + 0.712, 0.173, 0.173, 0.064, [0, 0, PI / 4]);
      b.box(gold, x * r, top - 0.345, z + 0.761, 0.087, 0.087, 0.061, [0, 0, PI / 4]);
    }
  }
  b.soft(trim, 0, 2.333, z + 0.806, 0.491, 0.587, 0.179);
  b.ring(iron, 0, 2.341, z + 0.899, 0.171, 0.021);
  for (let s of both) b.box(patina, 10.34 * s, 1.176, z, 12.104, 2.639, 1.387);
  const edge = (q) => 2.42 + 1.298 * Math.sqrt(Math.max(0, 1 - (q / 4.338) ** 2));
  for (let i = -64; i < 64; i++) {
    const x = i * 0.223,
      y = edge(x);
    const nextX = x + 0.223,
      nextY = edge(nextX);
    const foot = z + 0.76;
    b.rod(iron, [x, y, foot], [x, y + 0.512, foot], 0.037);
    for (const d of [0, 0.485]) {
      b.rod(d ? gold : trim, [x, y + d, foot], [nextX, nextY + d, foot], d ? 0.041 : 0.105);
    }
    if (i % 2 === 0) b.lamp(x, y - 0.087, foot + 0.048, 0.034, 0xff9643, 2.61, 7.83, 1.106 + i);
    if ((i + 9) % 18 !== 0) continue;
    b.cyl(iron, x, y + 0.861, foot, 0.059, 1.71);
    b.cyl(iron, x, y + 1.479, foot, 0.191, 0.239, null, 8);
    b.cyl(lit(0xffac52, 2.463), x, y + 1.831, foot, 0.179, 0.451, null, 8, 1.198);
    b.cyl(iron, x, y + 2.204, foot, 0.279, 0.311, null, 8, 0.037);
    b.glow(x, y + 1.813, foot + 0.21, 1.394, 0xff9a41, 0.441, 1.34);
  }
}

// A title can follow the stone of the arch, over the heads of the birds. The
// face of the bridge is dark, and it ends before the greeting begins. While a
// heart or a rose is there, `aside` rises to 1 and the words go up into the sky.
function archway(w, aside) {
  const foot = vec(),
    head = vec();
  const sky = lane(w, { at: 0.165, tall: 0.14 });
  w.perch = (k) => {
    const x = 6.2 * (k - 0.5),
      rise = Math.sqrt(1 - (x / 4.341) ** 2);
    foot.set(x, 0.95 + 2.136 * rise, -7.86);
    head
      .set((0.492 * x) / (4.341 * rise), 1, 0)
      .setLength(1.24)
      .add(foot);
    const up = aside();
    if (up <= 0) return [foot, head];
    const free = sky(k);
    if (!free) return null;
    for (const [i, at] of [foot, head].entries())
      at.project(w.camera).lerp(free[i].project(w.camera), up).unproject(w.camera);
    return [foot, head];
  };
}

// Willow branches and lilies frame the open channel.
function banks(w, b, rng) {
  for (const s of both) {
    const x = 5.663 * s;
    b.rod(wood(0x541f38), [x, -0.1, -1.12], [x - 0.556 * s, 2.762, -1.37], 0.22, 11, 0.779);
    b.rod(wood(0x521a30), [x - 0.556 * s, 2.718, -1.37], [x - 0.921 * s, 5.687, -1.551], 0.177, 10, 0.486);
    b.rod(wood(0x5f2439), [x - 0.521 * s, 2.55, -1.328], [x + 0.551 * s, 4.837, -1.08], 0.134, 10, 0.311);
    b.ball(stone(0x38193f), x, -0.047, -1.124, 0.584, 0.343, 0.461);
    for (let i = 0; i < 7; i++)
      b.ball(stone(0x49233d), x + 0.645 * cos(i), 0.019, -1.122 + 0.479 * sin(i), 0.218, 0.172, 0.285);
    for (let j = 0; j < 9; j++) {
      const c = w.models.nets.petal.sample(rng, 0.317);
      const tip = [x - s * (1.596 + 1.343 * c[0]), 3.104 + 0.954 * c[3] + j * 0.131, -1.12 + 0.864 * c[2]];
      b.rod(wood(0x421d3b), [x - 0.415 * s, 1.641, -1.22], tip, 0.098, 10, 0.229);
      for (let i = 0; i < 9; i++) {
        const q = (i + 1) / 9,
          wet = w.models.nets.petal.sample(rng, 0.211);
        const u = mix(x - 0.525 * s, tip[0], q),
          v = mix(1.837, tip[1], q),
          z = mix(-1.23, tip[2], q);
        const l = 0.921 + 0.614 * wet[1];
        b.rod(0x573344, [u, v, z], [u + 0.183 * wet[3], v - l, z], 0.008, 5);
        for (let k = 0; k < 11; k++) {
          const t = k / 11;
          const dx = 0.062 * cos(k * PI) + 0.184 * wet[3] * t;
          b.ball(
            k % 3 ? (j % 2 ? 0xb72976 : 0x982b70) : 0xf89093,
            u + dx,
            v - t * l,
            z,
            0.048,
            0.108 * (1 - 0.531 * t),
            0.039,
            [0, k * 0.82, 0.461 * (k % 2 ? 1 : -1)],
            6
          );
        }
        if (i % 3 === 0) b.lamp(u + 0.182 * wet[3], v - l, z, 0.029, 0xffc489, 2.612, 5.324, 11.52 * wet[5]);
      }
    }
    for (let j = 0; j < 19; j++) {
      const p = w.models.nets.petal.sample(rng, 0.26);
      const q = (3.382 + rng() * 4.645) * s,
        z = 1.473 + 2.941 * p[3];
      b.at(
        q,
        0.027,
        z,
        [0, 5.771 * p[5], 0],
        () => {
          b.ball(0x174b52, 0, 0, 0, 0.324, 0.026, 0.314);
          if (j % 2 === 0) {
            for (let k = 0; k < 16; k++)
              b.at(0, 0.027, 0, [0, (TAU * k) / 8 + 0.477 * Math.floor(k / 8), 0], () => {
                b.ball(
                  k < 8 ? 0xf1458b : 0xffb5ac,
                  0,
                  0.073,
                  k < 8 ? 0.126 : 0.072,
                  0.064,
                  0.038,
                  0.132,
                  [k < 8 ? -0.444 : -1.023],
                  9
                );
              });
            b.lamp(0, 0.151, 0, 0.048, 0xffb351, 1.93, 5, 1.4 + j);
          }
        },
        0.772 + 0.36 * p[2]
      );
    }
  }
}

// Once in a while the petals that fall all evening turn back. They wind up
// between the two birds into a rose, the rose opens, its generator slides
// into the generator of a heart, the heart beats, and the wind takes it.
function rose(w, busy) {
  figures(w, ['rose', 'heart']);
  interlude(w, { first: 15, rest: 24, rise: 2.4, hold: 6.4, fall: 2.4 }, { busy, beside: true });
  scatter(
    w,
    5600,
    /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      float t=omen.y,go=t>8.8?1.-omen.x:0.;
      vec3 dice=fract((id+1.)*vec3(.61803,.75488,.56984));
      float turnover=smoothstep(4.7,6.4,t);
      vec2 q=dreamWalk(0,1,id,.5*clock,turnover);
      vec2 bloom=vec2(0.,.36),v=q-bloom;
      float leaf=smoothstep(-.17,-.23,q.y)*(1.-turnover);
      float away=length(v)/.62;
      // The bud unwinds as it opens.
      float open=mix(smoothstep(1.4,4.2,t-.5*away),1.,max(leaf,turnover));
      vec2 opened=bloom+turn(1.5*(1.-open))*v*mix(.42,1.,open);
      float beat=exp(-5.*max(0.,t-6.7))*step(6.7,t)+.7*exp(-5.*max(0.,t-7.05))*step(7.05,t)
        +exp(-5.*max(0.,t-8.))*step(8.,t)+.7*exp(-5.*max(0.,t-8.35))*step(8.35,t);
      // It hangs in the opening of the arch, between the two heads and below
      // the sky, where a song title may be.
      float s=mix(.98,.86,turnover)*(1.+.13*beat*turnover);
      vec3 rest=vec3(opened*s+vec2(.02*sin(1.7*clock),mix(1.98,2.06,turnover)),-1.1+.12*sin(id));
      // Petals come in on a slow whirl from the whole width of the river.
      float lag=.42*dice.x+.2*(1.-smoothstep(-.9,.9,q.y));
      float here=smoothstep(lag,lag+.38,t/2.9);
      float a=tau*dice.y+2.6*(1.-here)+.5*clock;
      vec3 far=vec3((2.+3.6*dice.z)*vec2(cos(a),.42*sin(a)),0.).xzy+vec3(0.,.6+4.4*dice.x,-1.6);
      p=mix(far,rest,here);
      p+=go*vec3(2.6*dice.x+.5*sin(6.*go+id),.5*dice.y-1.9*go*dice.z,1.2*dice.z);
      vec3 deep=vec3(.36,.004,.05),red=vec3(.86,.03,.13),pink=vec3(1.,.33,.42);
      // Shade runs in a spiral, as the petals do.
      float whorl=fract(atan(v.y,v.x)/tau*3.+2.6*away);
      vec3 petal=mix(deep,red,smoothstep(.0,.5,away+.3*dice.y));
      petal=mix(petal,pink,smoothstep(.5,1.25,away+.4*dice.z-.2));
      petal*=mix(1.15,.42,smoothstep(.55,1.,whorl)*(1.-turnover));
      petal=mix(petal,mix(red,vec3(1.,.3,.45),dice.y),turnover);
      paint=mix(petal,mix(vec3(.02,.13,.07),vec3(.12,.42,.16),dice.y),leaf*smoothstep(.8,1.,here));
      paint*=1.+1.1*beat*turnover+.35*strike.x;
      size=(.021+.014*dice.z)*(1.+.25*(1.-here));
      alpha=smoothstep(0.,.25,omen.x)*mix(.75,1.,here)*(1.-smoothstep(.55,1.,go));
    }
  `,
    {
      points: true,
      glow: false,
      order: 13,
      code: dreamGLSL,
      fragment: 'float r=length(st);gl_FragColor=vec4(paint*(1.05-.35*st.y),alpha*(1.-smoothstep(.7,1.,r)));',
    }
  );
}

export function courtship(models, seed, showTitle, edition) {
  const w = stage(models, seed, edition, {
    sky: 0x9e9dd7,
    fill: 0x604383,
    light: 0xffcfae,
    dir: [-0.663, 0.447, 0.867],
    fog: 0x523065,
    fade: [9.51, 14.693],
    fields: { village: 2, swell: 16 },
  });
  const b = new Parts(w, seed),
    rng = random(seed ^ 0x6872);
  atmosphere(w, {
    top: 0x130e49,
    mid: 0x5b397d,
    edge: 0xff7b86,
    disc: 0xffcf92,
    intensity: 1.391,
    radius: 0.041,
    stars: 0.813,
    clouds: 0.547,
    sun: [0.155, 0.198, -1],
  });
  bridge(b);
  banks(w, b, rng);
  for (let j = -16; j <= 16; j++) {
    const c = w.models.nets.lantern.sample(rng, 0.222);
    const x = j * 1.886,
      h = 1.414 + 0.724 * c[2] + 0.326 * sin(j * 1.218);
    b.box(0x352051, x, h / 2, -19, 1.912, h, 1.88);
    b.cyl(0x1e143e, x, h + 0.376, -19, 1.238, 0.948, [0, PI / 4, 0], 4, 0.073);
    for (let i = 0; i < 4; i++)
      b.box(
        lit(i % 3 ? 0xff9d59 : 0xff6d52, 1.63 + 0.47 * c[3], 0.197 + j),
        x - 0.52 + i * 0.34,
        h - 0.38,
        -18.044,
        0.167,
        0.271,
        0.041
      );
  }
  b.bake();
  flotilla(w, rng);
  const birds = both.map((s) => swan(w, s));
  const seal = w.special
    ? constellation(w, 'petal', { scale: 0.442, a: 0xff276e, b: 0xffb5a8, radius: 0.0245 })
    : null;
  rose(w, () => seal?.visible);
  archway(w, () => {
    const heart = seal?.visible ? seal.material.uniforms.visibility.value : 0;
    return smooth(0, 0.4, Math.max(heart, w.uniforms.omen.value.x));
  });
  lake(w, { level: 0, z: 1, depth: 35, waves: 1.035, tint: 0x34142e });
  w.clarity.value = 0.183;
  w.mirrorScale = 0.419;
  w.point(0, -2.591, 0.693, 1.138, 0xff6581, 0.524, 4.36);
  w.point(1, 1.22, 2.468, -0.491, 0xffca8a, 1.08, 3.473);
  flutter(w, 'petal', {
    kind: 'petal',
    count: w.special ? 619 : 354,
    extent: [15, 8, 12, 1.413],
    center: [0, 3.274, -1.72],
    size: 0.055,
    rate: 0.727,
    palette: [0xd20f4f, 0xff5a94, 0xffb6b6],
  });
  const write = titles(
    w,
    w.special
      ? [
          ['Yours', 'Always'],
          ['Two of', 'a Kind'],
          ['With', 'Love'],
          ['Save this', 'Dance'],
          ['My heart', 'is Yours'],
        ]
      : [
          ['Be my', 'Valentine'],
          ['Side by', 'Side'],
          ['Better', 'Together'],
          ['Under the', 'Same Moon'],
          ['Just us', 'Two'],
        ],
    { y: 0.674, width: 0.388 }
  );
  w.bloom = 0.142;
  w.exposure = 0.881;
  const actions = ['glide', 'answer', 'drink', 'display'];
  if (w.special) actions.push('meet');
  w.movement.perform(actions, w.special ? 'meet' : undefined);
  w.updates.push((t) => {
    const { pose: d, phase: u, action, tempo, cue } = w.movement;
    if (MIDWINTER_QA) w.performance = action;
    const bow = smooth(0.083, 0.243, u) * (1 - smooth(0.561, 0.801, u));
    const meet = action === 'meet';
    const join = meet ? bow : 0.31 * bow;
    const drink = action === 'drink' ? smooth(0.238, 0.381, u) * (1 - smooth(0.438, 0.619, u)) : 0;
    const leader = cue[9] < 0 ? -1 : 1;
    for (const bird of birds) bird(t, join, drink, 0.56 * d[9] + 0.425 * sin(0.59 * tempo), leader);
    if (seal) {
      // Two hearts at once would be one too many.
      const visibility = meet
        ? smooth(0.169, 0.317, u) * (1 - smooth(0.527, 0.726, u)) * (1 - w.uniforms.omen.value.x)
        : 0;
      seal.visible = visibility > 0.001;
      seal.position.set(0.073 * cos(tempo * 1.458), 2.626 + 0.093 * cos(tempo + 0.45), -0.217);
      seal.material.uniforms.visibility.value = visibility;
      seal.scale.setScalar(0.461 + 0.059 * w.air.accent.body);
    }
    const q = write(t);
    const view = travel(w, t);
    const yaw = (1 - 0.851 * join) * (0.214 * d[4] + 0.119 * sin(t * 0.213) + 0.42 * view.side);
    const range = 8.19 + 0.521 * d[6] + 0.771 * q - 0.392 * join - 1.32 * view.close;
    const offset = 0.088 * q;
    frame(
      w,
      [
        sin(yaw) * range,
        Math.max(0.791, 1.933 + 0.426 * d[5] + 0.168 * cos(t * 0.283) + 1.521 * view.rise),
        cos(yaw) * range,
      ],
      [0.105 * d[7], 1.183 + 0.108 * join, 0],
      35.743 + 0.653 * d[6],
      offset,
      1.622
    );
    w.focus = range;
    w.aperture = 2.417;
  });
  return w;
}
