import * as T from 'three';
import { clamp, mix, TAU } from '../../random.js';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { stageGLSL } from '../stage.js';
import { yearGLSL } from './solstice-year.js';

// An old tree. Great limbs reach for a ring of clouds in the air, then the
// twigs grow by space colonisation: every free point of a cloud pulls the
// nearest twig toward itself until it is reached. The trunk stands at the
// origin and is about one unit tall with its crown. shape is a list of rows
// from the generator, one per cloud.
const pull = 0.2,
  reached = 0.03,
  stride = 0.0145;

export function grow(rng, shape) {
  const x = [],
    y = [],
    z = [],
    parent = [];
  const add = (p, a, b, c) => {
    x.push(a);
    y.push(b);
    z.push(c);
    parent.push(p);
    return x.length - 1;
  };
  const lean = 0.05 * shape[0][3];
  const walked = [0];
  let top = add(-1, 0, -0.02, 0);
  for (let i = 1; i <= 20; i++) {
    const u = i / 20;
    top = add(
      top,
      lean * Math.sin(2.4 * u) + 0.016 * Math.sin(6 * u + 3 * shape[1][2]) * u,
      0.27 * u,
      0.012 * Math.sin(5 * u),
    );
    walked.push(0.27 * u);
  }
  // The clouds in three tiers: broad low ones, the shoulders and the top.
  const tiers = [
    [7, 0.68, 0.43, 0.17],
    [5, 0.42, 0.64, 0.165],
    [4, 0.17, 0.8, 0.135],
  ];
  const clouds = [];
  for (const [n, out, up, r] of tiers)
    for (let i = 0; i < n; i++) {
      const v = shape[clouds.length];
      const a = (TAU * (i + 0.35 * v[0])) / n + 0.5 * shape[2][1] + clouds.length;
      const far = out * (1 + 0.16 * v[1]);
      clouds.push({
        x: far * Math.cos(a) * 1.1,
        y: up + 0.075 * v[2] - 0.03 * Math.cos(2 * a),
        z: 0.7 * far * Math.sin(a),
        r: r + 0.03 * v[4],
        v,
      });
    }
  // A limb leaves the wood where the way from the root is short and the
  // distance to go is short too. So limbs fork, and only a few meet the trunk.
  clouds.sort((p, q) => Math.hypot(p.x, p.y - 0.25, p.z) - Math.hypot(q.x, q.y - 0.25, q.z));
  for (const c of clouds) {
    const { v } = c;
    let at = top,
      best = Infinity;
    for (let i = 11; i < x.length; i++) {
      const far = Math.hypot(c.x - x[i], c.y - y[i], c.z - z[i]);
      const cost = far + 0.62 * walked[i] + 0.5 * Math.max(0, y[i] - c.y + 0.1);
      if (far > 0.07 && cost < best) {
        best = cost;
        at = i;
      }
    }
    const b = parent[at],
      from = [x[at], y[at], z[at]],
      far = Math.hypot(c.x - from[0], c.y - from[1], c.z - from[2]);
    const on = (0.3 * far) / stride;
    const mid = [
      from[0] + on * (x[at] - x[b]) * 0.6 + 0.16 * (c.x - from[0]) + 0.07 * v[5] * far,
      from[1] + on * (y[at] - y[b]) * 0.6 + 0.1 * (c.y - from[1]) + 0.1 * v[6] * far,
      from[2] + on * (z[at] - z[b]) * 0.6 + 0.16 * (c.z - from[2]) + 0.07 * v[7] * far,
    ];
    const n = Math.ceil((far * 1.1) / stride);
    for (let k = 1; k <= n; k++) {
      const u = k / n,
        q = 1 - u,
        w = 0.055 * far * Math.sin(Math.PI * u);
      const next = add(
        at,
        q * q * from[0] + 2 * u * q * mid[0] + u * u * c.x + w * Math.sin(9 * u + 5 * v[3]),
        q * q * from[1] + 2 * u * q * mid[1] + u * u * c.y + w * Math.sin(12 * u + 4 * v[1]),
        q * q * from[2] + 2 * u * q * mid[2] + u * u * c.z + w * Math.cos(10 * u + 6 * v[2]),
      );
      walked[next] = walked[at] + stride;
      at = next;
    }
  }
  // Free points in the clouds. Each remembers its nearest node.
  const free = [];
  const volume = clouds.reduce((s, c) => s + c.r ** 3, 0);
  for (const c of clouds) {
    const n = Math.round((2700 * c.r ** 3) / volume);
    for (let i = 0; i < n; i++) {
      const a = TAU * rng(),
        h = 2 * rng() - 1,
        r = c.r * Math.cbrt(rng()),
        k = Math.sqrt(1 - h * h);
      // Flat undersides, like cumulus.
      free.push({
        x: c.x + 1.25 * r * k * Math.cos(a),
        y: c.y + r * (h < 0 ? 0.72 : 0.95) * h,
        z: c.z + r * k * Math.sin(a),
        near: -1,
        d: pull * pull,
      });
    }
  }
  let fresh = 0;
  for (let round = 0; round < 60 && x.length < 9000; round++) {
    const from = fresh;
    fresh = x.length;
    const tug = new Map();
    for (let i = free.length - 1; i >= 0; i--) {
      const f = free[i];
      for (let j = from; j < fresh; j++) {
        const dx = f.x - x[j],
          dy = f.y - y[j],
          dz = f.z - z[j],
          d = dx * dx + dy * dy + dz * dz;
        if (d < f.d) {
          f.d = d;
          f.near = j;
        }
      }
      if (f.d < reached * reached) {
        free[i] = free[free.length - 1];
        free.pop();
      } else if (f.near >= 0) {
        const j = f.near,
          k = 1 / Math.sqrt(f.d);
        const t = tug.get(j) ?? [0, 0, 0];
        t[0] += (f.x - x[j]) * k;
        t[1] += (f.y - y[j]) * k;
        t[2] += (f.z - z[j]) * k;
        tug.set(j, t);
      }
    }
    if (!tug.size) break;
    for (const [j, t] of tug) {
      const b = parent[j];
      const k = 1 / (Math.hypot(...t) || 1);
      // Keep some of the old direction, so that a twig bends and never folds.
      const keep = 0.42 / stride;
      let dx = t[0] * k + keep * (x[j] - x[b]) + 0.34 * (rng() - 0.5),
        dy = t[1] * k + keep * (y[j] - y[b]) + 0.34 * (rng() - 0.5) + 0.05,
        dz = t[2] * k + keep * (z[j] - z[b]) + 0.34 * (rng() - 0.5);
      const l = stride / Math.hypot(dx, dy, dz);
      add(j, x[j] + dx * l, y[j] + dy * l, z[j] + dz * l);
    }
  }
  // Fill the picture whatever the clouds did.
  const size = Math.min(0.955 / Math.max(...y), 1.06 / Math.max(...x.map(Math.abs)));
  for (const list of [x, y, z]) for (let i = 0; i < list.length; i++) list[i] *= size;
  // Sprays of fine twigs on everything that ended up thin.
  const children = new Uint16Array(x.length * 3 + 8000);
  for (let i = 1; i < x.length; i++) children[parent[i]]++;
  const weight = () => {
    const load = new Float32Array(x.length);
    for (let i = x.length - 1; i > 0; i--) load[parent[i]] += load[i] = Math.max(load[i], 1);
    return load;
  };
  const load = weight();
  const count = x.length;
  for (let i = 21; i < count; i++) {
    const tip = children[i] === 0;
    if (!tip && (load[i] > 14 || rng() > 0.42)) continue;
    const b = parent[i];
    for (let s = 0; s < (tip ? 2 : 1); s++) {
      let dx = (x[i] - x[b]) / stride + 1.5 * (rng() - 0.5),
        dy = (y[i] - y[b]) / stride + 1.3 * (rng() - 0.42),
        dz = (z[i] - z[b]) / stride + 1.5 * (rng() - 0.5);
      let at = i;
      const l = (0.009 + 0.008 * rng()) / Math.hypot(dx, dy, dz);
      for (let k = 0; k < 3; k++) {
        at = add(at, x[at] + dx * l, y[at] + dy * l, z[at] + dz * l);
        dx += 0.5 * (rng() - 0.5);
        dy += 0.5 * (rng() - 0.4);
      }
    }
  }
  const heavy = weight();
  // Roots go out over the ground. They carry nothing, so their girth is given.
  for (let i = 0; i < 7; i++) {
    const a = (TAU * (i + 0.6 * rng())) / 7,
      reach = 0.09 + 0.08 * rng();
    let at = 3;
    const h = y[at];
    for (let k = 1; k <= 9; k++) {
      const u = k / 9,
        b = a + 0.7 * u * (i % 2 ? 1 : -1) * rng();
      at = add(at, x[3] + reach * u * Math.cos(b), h * (1 - u) ** 2.4 - 0.012 * u, reach * u * Math.sin(b));
    }
  }
  const all = new Float32Array(x.length);
  all.set(heavy);
  for (let i = heavy.length; i < all.length; i++) all[i] = 420 * (1 - ((i - heavy.length) % 9) / 9.5) ** 1.6;
  return { x, y, z, parent, load: all };
}

// Every chain of wood is one ribbon that turns to the viewer. A ribbon follows
// the heaviest child, the others start their own from inside the parent.
export function ribbons({ x, y, z, parent, load, born }) {
  const n = x.length;
  const heir = new Int32Array(n).fill(-1);
  for (let i = 1; i < n; i++) if (heir[parent[i]] < 0 || load[i] > load[heir[parent[i]]]) heir[parent[i]] = i;
  const wide = new Float32Array(n);
  const thickness = (i) => {
    const r = 0.00078 * Math.pow(load[i], 0.488);
    return r * (1 + 0.95 * Math.exp(-16 * Math.max(0, y[i])) * (load[i] > 1000));
  };
  // Where a limb leaves, the rest narrows over a short way, not in a step.
  for (let i = 0; i < n; i++) {
    const p = parent[i];
    wide[i] = Math.max(thickness(i), p >= 0 && heir[p] === i ? 0.95 * wide[p] : 0);
  }
  const radius = (i) => wide[i];
  const at = [],
    way = [],
    girth = [],
    index = [],
    when = [];
  const put = (i, from, to, r, along) => {
    const d = [x[to] - x[from], y[to] - y[from], z[to] - z[from]];
    const l = 1 / (Math.hypot(...d) || 1);
    for (const side of [-1, 1]) {
      at.push(x[i], y[i], z[i]);
      way.push(d[0] * l, d[1] * l, d[2] * l);
      girth.push(side, r, along);
      if (born) when.push(born[i]);
    }
  };
  for (let i = 0; i < n; i++) {
    const p = parent[i];
    if (p >= 0 && heir[p] === i) continue;
    let k = i,
      last = i,
      along = i * 0.37;
    const first = at.length / 3;
    if (p >= 0) {
      put(p, p, i, Math.min(radius(p), radius(i) * 1.25), along);
      last = p;
    }
    for (;;) {
      const next = heir[k];
      along += stride;
      put(k, last, next < 0 ? k : next, radius(k) * (next < 0 ? 0.4 : 1), along);
      if (next < 0) break;
      last = k;
      k = next;
    }
    for (let v = first; v < at.length / 3 - 2; v += 2) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('way', new T.Float32BufferAttribute(way, 3));
  g.setAttribute('girth', new T.Float32BufferAttribute(girth, 3));
  if (born) g.setAttribute('born', new T.Float32BufferAttribute(when, 1));
  g.setIndex(index);
  return g;
}

// Places for leaves, from the back of the crown to the front so that they can
// be blended. Light falls from above and is lost in the leaves on its way.
export function foliage(rng, { x, y, z, parent, load, born }, most, from = 21, thin = 9) {
  const seats = [];
  for (let i = from; i < x.length; i++) if (load[i] < thin) seats.push(i);
  const keep = most / seats.length;
  const leaves = [];
  const cells = 26,
    cell = (v, a, b) => clamp(Math.floor(((v - a) / (b - a)) * cells), 0, cells - 1);
  const thick = new Float32Array(cells ** 3);
  const spot = (l) => (cell(l.x, -1.1, 1.1) * cells + cell(l.z, -0.9, 0.9)) * cells + cell(l.y, 0.1, 1.1);
  for (const i of seats)
    for (let k = 0; k < keep; k++) {
      if (rng() > keep - k) continue;
      const b = parent[i];
      const l = {
        x: x[i] + 0.022 * (rng() - 0.5),
        y: y[i] + 0.022 * (rng() - 0.5),
        z: z[i] + 0.022 * (rng() - 0.5),
        turn: Math.atan2(y[i] - y[b], x[i] - x[b]) + 2.2 * (rng() - 0.5),
        load: load[i],
        born: born?.[i],
        a: rng(),
        b: rng(),
      };
      thick[spot(l)]++;
      leaves.push(l);
    }
  for (let i = 0; i < cells * cells; i++) {
    let shade = 0;
    for (let k = cells - 1; k >= 0; k--) {
      const here = thick[i * cells + k];
      thick[i * cells + k] = Math.exp(-0.035 * shade);
      shade = 0.93 * shade + here;
    }
  }
  leaves.sort((p, q) => p.z - q.z);
  const seat = new Float32Array(leaves.length * 4),
    trait = new Float32Array(leaves.length * 4);
  leaves.forEach((l, i) => {
    seat.set([l.x, l.y, l.z, l.turn], 4 * i);
    trait.set([l.a, l.b, thick[spot(l)], l.load], 4 * i);
  });
  return { seat, trait, born: born && Float32Array.from(leaves, (l) => l.born), count: leaves.length };
}

const frame = [-1.2, -0.02, 2.4, 1.07];
const place = /* glsl */ `
uniform vec4 yaw;
uniform int side;
varying float season,changing;
uniform vec4 frameBox;
#ifdef WRITTEN
attribute float born;
uniform vec2 written; // how far the writing has grown, and how far it has gone again
// It goes back the way it came: the last twig first, the bough last.
float there(){return smoothstep(born,born+.07,written.x)*(1.-smoothstep(1.-born,1.07-born,written.y));}
#endif
// Wind bends thin wood more than thick, and a beat runs up from the roots.
vec3 stand(vec3 v,float thin){
  float gust=noise(vec2(v.x*1.7-.55*swift,v.z*2.+.2*swift))-.5;
  vec4 local=fieldAt(neuralA,field2,8,v.xy*3.+.24*swift);
  float beatUp=partAt(0.,.15+.6*v.y,.3+.2*v.x);
  v.xy+=thin*v.y*(.03*gust+.008*local.xy+vec2(.012,.004)*beatUp*sign(v.x));
  v.xz=turn(yaw.x)*v.xz;
  float deep=1./(1.-.14*v.z);
  return vec3(v.xy*vec2(deep,mix(1.,deep,.6))+vec2(0.,.034),v.z);
}
vec4 inFrame(vec3 v){
  vec2 uv=(v.xy-frameBox.xy)/frameBox.zw;
  return vec4(uv*2.-1.,-.5*v.z,1.);
}
void when(vec2 q){
  float m=arrived(q+vec2(stage.x,0.),side);
  changing=m;
  season=m<.5?turning[side].x:turning[side].y;
}
`;
// Colors go into eight bits as a square root of half their value.
const store = `
vec4 store(vec3 c,float a){return vec4(sqrt(max(c,0.)*.5)*a,a);}
`;

const head = `
${stageGLSL}
${yearGLSL}
`;
const woodVertex = `
${head}${place}
attribute vec3 way,girth;
varying vec3 at,tilt;
varying vec2 bark;
void main(){
  float thin=1.-smoothstep(.0015,.02,girth.y);
  vec3 v=stand(position,thin);
  when(v.xy);
  vec3 t=way;
  t.xz=turn(yaw.x)*t.xz;
  vec2 across=normalize(vec2(-t.y,t.x)+vec2(.0001,0.));
  // Snow thickens the upper side of a branch, most on a level one.
  float cold=share(0,side,changing);
  float lies=cold*abs(across.y);
#ifdef WRITTEN
  // Less of it on the thin young wood, or the letters would close.
  lies*=girth.y<.012?.45:1.;
#endif
  float up=girth.x*sign(across.y);
  float r=max(girth.y,.00062);
  float reach=r+step(0.,up)*lies*min(.0052,.0011+.42*r);
#ifdef WRITTEN
  reach*=there();
#endif
  v.xy+=across*girth.x*reach;
  at=v;
  tilt=vec3(across,sign(across.y));
  bark=vec2(girth.x*reach/r,girth.z);
  gl_Position=inFrame(v);
}
`;
const woodFragment = `
${head}${store}
uniform int side;
varying float season,changing;
varying vec3 at,tilt;
varying vec2 bark;
void main(){
  // The wood ends in the ground, among the roots of the grass.
  if(at.y<.036-.012*at.z+.009*noise(at.xz*80.))discard;
  float n=bark.x;
  vec2 toLight=disc-vec2(stage.x,0.)-at.xy;
  float d=length(toLight);
  vec3 normal=vec3(tilt.xy*clamp(n,-1.,1.),sqrt(max(.04,1.-n*n)));
  vec3 light=normalize(vec3(toLight,.22));
  float lit=sat(dot(normal,light));
  float rough=noise(vec2(n*3.6+1.4*noise(vec2(bark.y*31.,n)),bark.y*38.))*.7+.45*noise(vec2(n*8.,bark.y*150.));
  rough=smoothstep(.2,.95,rough);
  float cold=share(0,side,changing);
  vec3 glow=of(DISC,side,changing),low=of(LOW,side,changing);
  vec3 wood=mix(vec3(.06,.042,.035),vec3(.022,.024,.045),cold)*(.35+1.3*rough);
  vec3 c=wood*(.55*low+.3*of(MID,side,changing));
  c+=wood*glow*lit*(1.2+1.4*exp(-2.*d))*2.2;
  c+=glow*pow(sat(1.-normal.z),2.)*lit*.2*exp(-1.4*d);
  // Snow on the upper side, blue in its own shade.
  float up=n*tilt.z;
#ifdef WRITTEN
  // Young wood out in the air takes rime all round, so upright twigs whiten too.
  float cap=cold*smoothstep(.18,.5,up+.4+1.1*(rough-.5));
#else
  float cap=cold*smoothstep(.18,.5,up+.5*(rough-.5)*step(up,.98))*smoothstep(.12,.5,abs(tilt.y));
#endif
  vec3 snow=mix(vec3(.17,.28,.62),vec3(.78,.88,1.08),sat(.25+.6*lit+.45*(up-.4)));
  snow+=glow*.35*exp(-3.*d)+.5*glintHit.z*step(.93,rough);
  c=mix(c,snow,cap);
#ifdef WRITTEN
  // Out in the open a dark sky's low light catches all of a young twig. Against
  // a bright one it stays a dark shape, as the crown does.
  float bright=smoothstep(.08,.3,dot(of(MID,side,changing),vec3(.3,.55,.15)));
  // So it does all summer.
  bright=max(bright,share(2,side,changing));
  c=mix(c+(1.-cold)*(glow*.2+low*.16)*(.4+rough)*(.45+.55*lit),c*.3,bright*(1.-cold));
#endif
  c*=.62+.38*smoothstep(-.5,.45,at.z);
  gl_FragColor=store(c,1.);
}
`;
const leafVertex = `
${head}${place}
attribute vec4 seat,trait;
varying vec2 st;
varying vec3 paint,back;
varying float kind,own;
void main(){
  // Most places are empty in winter. Fold those quads away at once.
  if(trait.x>.66&&turning[side].x==turning[side].y&&(turning[side].x==3.||turning[side].x==0.)||
     trait.x>.2&&turning[side].x==0.&&turning[side].y==0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec3 v=stand(seat.xyz,1.);
  when(v.xy);
  int s=int(season);
  float a=trait.x,b=trait.y,light=trait.z;
#ifdef WRITTEN
  // Nothing shades them. Under a summer sun they stand dark against it.
  light=s==2?.3:.93;
#endif
  st=position.xy;
  own=b;
  kind=season;
  vec2 toLight=disc-vec2(stage.x,0.)-v.xy;
  float d=length(toLight);
  // Neighbours share a shade that the network chooses.
  vec4 tint=fieldAt(neuralA,field1,16,seat.xy*vec2(9.,11.)+seat.z*5.);
  vec4 tone4=fieldAt(neuralB,field3,8,seat.xy*5.);
  float hue=sat(.5+.42*tint.x+.3*(a-.5));
  vec3 glow=of(DISC,side,changing);
  float size=0.;
  float flutter=.35*sin(3.1*swift*(.6+a)+37.*b)+.5*partAt(2.,.2+.6*a,b);
  float top=smoothstep(-.35,.5,seat.z)*.35+.65;
  if(s==0){
    // Clods of snow in the forks, frost on the tips.
    size=a<.045?.0065+.006*b:a<.2?.0028:0.;
    flutter=0.;
    v.y+=.3*size;
    paint=mix(vec3(.22,.36,.72),vec3(.82,.92,1.1),.25+.75*light)*top;
    paint+=vec3(.9,1.1,1.4)*step(.045,a)*step(a,.2)*(.2+2.*lightBand(int(b*12.)));
    back=glow*.3*exp(-3.*d);
  }else if(s==1){
    size=.0076+.0036*b;
    paint=mix(vec3(.2,.012,.24),vec3(1.05,.16,.78),sat(light*1.05-.12+.5*(hue-.5)))*(.5+.62*light)*top;
    if(a>.86){paint=vec3(.03,.3,.24)*(.5+.6*light);kind=2.;size*=.9;}
    back=glow*.22*exp(-2.4*d);
  }else if(s==2){
    size=.0098+.0045*b;
    vec3 green=mix(vec3(.01,.03,.035),vec3(.05,.09,.05),hue);
    paint=mix(green*.3,mix(green,vec3(1.,.24,.04),.16+.4*sat(light*light+.3*tint.y)),light)*(.35+1.2*light*light)*top;
    back=vec3(1.5,.4,.06)*(.8*exp(-5.*d)+.17*light*exp(-1.3*d))*(.3+.7*a);
  }else{
    size=a<.66?.0094+.0052*b:0.;
    vec3 fire=mix(vec3(.62,.03,.012),mix(vec3(1.05,.2,.015),vec3(1.25,.62,.05),smoothstep(.5,1.,hue)),smoothstep(.1,.6,hue));
    paint=fire*(.3+.85*light)*top;
    back=vec3(1.3,.4,.06)*(.62*exp(-3.4*d))*(.4+.6*b);
  }
  // Beats run through the crown as light.
  float run=partAt(1.,.1+.8*length(v.xy-vec2(0.,.3)),.5+.3*tone4.x);
  paint*=1.+.34*run;
  size*=1.-bell((changing-.5)*4.6)*step(.0001,changing*(1.-changing));
#ifdef WRITTEN
  // Small leaves and frost on the young wood, or they would close the letters.
  size*=.62*smoothstep(.6,1.,there());
#endif
  float w=seat.w+flutter;
  v.xy+=turn(w)*(position.xy*vec2(1.,s==2||kind==2.?.92:1.)*size);
  gl_Position=inFrame(v);
}
`;
const leafFragment = `
${head}${store}
varying vec2 st;
varying vec3 paint,back;
varying float kind,own,season,changing;
void main(){
  float r=length(st),a=0.;
  vec3 c=paint;
  if(kind<.5){
    a=1.-smoothstep(.55,.95,r+.16*sin(3.*atan(st.y,st.x)+20.*own));
    c*=.72+.4*st.y;
  }else if(kind<1.5){
    float t=atan(st.y,st.x)+6.*own,lobe=abs(cos(2.5*t));
    float edge=.5+.44*sqrt(lobe);
    a=1.-smoothstep(edge-.12,edge,r);
    c*=.7+.5*r*lobe;
    c=mix(c,vec3(.95,.62,.12)*dot(paint,vec3(.6)),1.-smoothstep(.12,.24,r));
  }else if(kind<2.5){
    // A sprig of three leaves.
    vec2 p=st;
    float s=0.;
    p.x+=.15;
    if(abs(p.y)>.55*max(0.,p.x+.5)&&p.x<.55){p=turn(-.95*sign(p.y))*(p+vec2(.45,0.));p.x-=.5;p*=1.25;s=.12;}
    float w=.36*(1.-sq(p.x/.85));
    a=smoothstep(0.,.1,w-abs(p.y))*step(abs(p.x),.85);
    c*=.86+.26*smoothstep(0.,.3,p.y*sign(own-.5))-s;
    c+=paint*.5*bell(p.y*26.);
  }else{
    // Pointed lobes, like a maple.
    float t=atan(st.y,st.x);
    float lobe=abs(fract(t*5./tau+.5)-.5)*2.;
    float edge=mix(.34,1.,pow(1.-lobe,.8))*(.72+.28*cos(t));
    a=1.-smoothstep(edge-.1,edge,r);
    c*=.76+.42*r;
    c+=paint*.45*bell(lobe*7.);
  }
  c+=back;
  gl_FragColor=store(c,a);
}
`;
// Grass on the island. st.x runs up a blade.
function blades(rng) {
  const n = 620,
    at = [],
    trait = [],
    index = [];
  for (let i = 0; i < n; i++) {
    const x = 0.62 * (rng() + rng() - 1) + 0.12 * (rng() - 0.5),
      tall = 0.018 + 0.05 * rng() ** 2.4 * (1 - Math.abs(x)),
      lean = 0.8 * (rng() - 0.5),
      v = at.length / 3;
    for (let k = 0; k <= 4; k++)
      for (const s of [-1, 1]) {
        at.push(x, k / 4, s);
        trait.push(tall, lean, rng(), i / n);
      }
    for (let k = 0; k < 8; k += 2) index.push(v + k, v + k + 1, v + k + 2, v + k + 1, v + k + 3, v + k + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('trait', new T.Float32BufferAttribute(trait, 4));
  g.setIndex(index);
  return g;
}
const grassVertex = `
${head}${place}
attribute vec4 trait;
varying vec3 paint;
void main(){
  float x=position.x,u=position.y;
  when(vec2(x,.03));
  float cold=share(0,side,changing),dry=share(3,side,changing),fresh=share(2,side,changing);
  float k=max(0.,1.-sq(x/.66));
  float base=.046*k*(.75+.25*k)-.006-.02*trait.w*k;
  float tall=trait.x*mix(1.,.72,cold)*(1.+.25*fresh);
  float bend=trait.y+.35*(noise(vec2(x*5.-.8*swift,1.))-.5)+.3*partAt(0.,.3+.4*x,.5);
  vec2 v=vec2(x+bend*tall*u*u,base+tall*u*(1.-.2*bend*bend*u));
  v.x+=position.z*.0021*(1.-u*u)*(1.+.4*fresh);
  vec3 c=mix(vec3(.01,.035,.03),vec3(.05,.14,.1),u);
  c=mix(c,mix(vec3(.05,.02,.01),vec3(.6,.18,.04),u*u),fresh);
  c=mix(c,mix(vec3(.12,.025,.012),vec3(.62,.2,.05),u),dry);
  c=mix(c,mix(vec3(.09,.11,.3),vec3(.4,.46,.9),u),cold);
  float d=abs(disc.x-stage.x-x);
  paint=c*(.55+.6*trait.w)+of(DISC,side,changing)*.16*u*u*exp(-2.5*d);
  gl_Position=inFrame(vec3(v,.5+.02*trait.w));
}
`;
const grassFragment = `
${head}${store}
varying vec3 paint;
void main(){gl_FragColor=store(paint,1.);}
`;

// The limb that will hold a swing: strong, level, clear of the trunk and high
// enough over the grass.
function hangSwing({ x, y, z, load }) {
  let best = -Infinity,
    seat = 0;
  for (let i = 21; i < x.length; i++) {
    if (load[i] < 55) continue;
    const vote =
      -Math.abs(Math.abs(x[i]) - 0.36) * 3 -
      Math.abs(y[i] - 0.36) * 4 +
      0.7 * z[i] +
      0.0002 * Math.min(load[i], 900);
    if (vote > best) {
      best = vote;
      seat = i;
    }
  }
  return { x: x[seat], y: y[seat], z: z[seat] };
}
// Nobody sits on the swing in the cold months, yet it moves: the child is in
// the reflection.
const swingVertex = `
${head}${place}
uniform vec4 swing;
varying vec2 st;
varying float rope;
void main(){
  vec3 v=stand(swing.xyz,0.);
  when(v.xy);
  rope=(v.y-.105)/.125;
  st=vec2(position.x*2.,(position.y-.5)*(rope+.55)+.02);
  v.xy+=turn(swing.w)*st*.125;
  gl_Position=inFrame(vec3(v.xy,.55));
}
`;
const swingFragment = `
${head}${store}
uniform vec4 swing;
varying vec2 st;
varying float rope,season,changing;
uniform int side;
void main(){
  // One unit is an eighth of the height of the tree, the seat is at the origin.
  vec2 p=st+vec2(0.,rope);
  float px=fwidth(p.x)*.8;
  float cold=share(0,side,changing);
  vec3 low=of(LOW,side,changing);
  vec3 c=mix(vec3(.05,.03,.02),vec3(.03,.035,.06),cold)+low*.05;
  float a=0.;
  float line=min(abs(p.x-.2),abs(p.x+.2));
  a=max(a,(1.-smoothstep(.012,.012+px,line))*step(0.,p.y)*step(p.y,rope));
  float board=max(abs(p.x)-.29,abs(p.y)-.028);
  a=max(a,1.-smoothstep(0.,px,board));
  float snow=max(abs(p.x)-.27,abs(p.y-.055-.02*cos(p.x*5.))-.03);
  float s=cold*(1.-smoothstep(0.,px,snow));
  c=mix(c,vec3(.75,.86,1.1),s);
  a=max(a,s);
  gl_FragColor=store(c,a);
}
`;
// The child has a plate of her own, so that she can leave the swing. p is as
// there: eighths of the tree, the seat at the origin.
const childVertex = `
${head}${place}
uniform vec4 kid; // x from the trunk, height, turn, mirrored
varying vec2 st;
void main(){
  when(kid.xy);
  st=vec2(position.x*1.7,position.y*2.4+.6);
  vec2 v=turn(kid.z)*(st*vec2(kid.w,1.))*.125+kid.xy;
  if(side==1)v.y=-v.y;
  gl_Position=inFrame(vec3(v,.56));
}
`;
const childFragment = `
${head}${store}
uniform vec4 swing;
uniform float diving; // 0 sitting, 1 stretched out head first
varying vec2 st;
varying float season,changing;
uniform int side;
float limb(vec2 p,vec2 a,vec2 b,float r,float s){
  vec2 d=b-a;
  float t=sat(dot(p-a,d)/dot(d,d));
  return length(p-a-d*t)-mix(r,s,t);
}
void main(){
  vec2 p=st;
  float px=fwidth(p.x)*.8;
  vec3 low=of(LOW,side,changing),glow=of(DISC,side,changing);
  vec3 c=vec3(0.);
  float a=0.;
  {
    float kick=.5+.5*sin(swing.w*5.);
    p.x*=.96;
    // In the air she is one long line: arms past her head, legs together behind.
    float skin=min(length((p-vec2(-.04,1.02))*vec2(1.06,1.))-.155,
      limb(p,mix(vec2(-.05,.72),vec2(-.09,.8),diving),mix(vec2(.19,.62),vec2(-.04,1.52),diving),.045,.035));
    skin=min(skin,mix(9.,limb(p,vec2(.05,.8),vec2(.01,1.5),.045,.035),step(.01,diving)));
    vec2 knee=mix(vec2(.36,.1+.1*kick),vec2(.01,-.12),diving);
    vec2 foot=knee+mix(mix(vec2(-.1,-.36),vec2(.36,-.06),kick),vec2(-.03,-.42),diving);
    skin=min(skin,min(limb(p,mix(vec2(.1,.09),vec2(0.,.3),diving),knee,.075,.055),limb(p,knee,foot,.052,.036)));
    float shoe=limb(p,foot,foot+vec2(.09,.03+.06*kick),.05,.035);
    float hair=min(length(p-vec2(-.08,1.07))-.165,limb(p,vec2(-.18,1.02),mix(vec2(-.42+.5*swing.w,.78+.1*kick),vec2(-.22,.56),diving),.085,.03));
    hair=max(hair,-(length(p-vec2(.06,.98))-.13));
    float dress=limb(p,vec2(-.03,.76),vec2(-.02,.42),.085,.13);
    dress=min(dress,max(limb(p,vec2(-.02,.3),mix(vec2(.14,.12),vec2(-.01,.1),diving),mix(.16,.11,diving),.15),-.02-p.y));
    float warm=share(2,side,changing)+share(3,side,changing);
    vec3 cloth=mix(vec3(.04,.12,.6),vec3(.85,.03,.03),warm);
    vec3 who=vec3(.5,.27,.17);
    float near=1.-smoothstep(0.,px,skin);
    float t=1.-smoothstep(0.,px,dress);who=mix(who,cloth*(.75+.35*p.y),t);near=max(near,t);
    t=1.-smoothstep(0.,px,hair);who=mix(who,vec3(.09,.035,.015),t);near=max(near,t);
    t=1.-smoothstep(0.,px,shoe);who=mix(who,vec3(.5,.04,.05),t);near=max(near,t);
    float rim=max(bell(60.*(dress+.02))*step(dress,0.),bell(70.*(skin+.012))*step(skin,0.));
    who+=glow*.17*rim;
    c=who*(.55+.25*low);
    a=near;
  }
  gl_FragColor=store(c,a);
}
`;

const blend = {
  transparent: true,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  depthWrite: false,
};

// Wood which is written beside the tree: the tree's own ribbons and leaves,
// with their snow, light and seasons, in two pictures with a frame of their own.
export function scrawl(w) {
  const u = w.uniforms;
  u.titleBox = uniform(new T.Vector4(0, 0, 0, 0));
  u.written = uniform(new T.Vector2());
  const camera = new T.Camera(),
    clear = new T.Color(),
    scenes = [0, 1].map(() => new T.Scene()),
    frameBox = uniform(new T.Vector4(0, 0, 1, 1)),
    targets = ['titleA', 'titleB'].map((name) => {
      const target = new T.WebGLRenderTarget(1, 1, { samples: 4, stencilBuffer: false });
      u[name] = uniform(target.texture);
      return target;
    });
  const meshes = scenes.flatMap((scene, i) => {
    const own = { ...u, side: uniform(i), yaw: uniform(new T.Vector4()), frameBox };
    const wood = noCull(
        new T.BufferGeometry(),
        shader(own, '#define WRITTEN\n' + woodVertex, '#define WRITTEN\n' + woodFragment, { side: T.DoubleSide }),
        0,
      ),
      leaves = noCull(
        new T.BufferGeometry(),
        shader(own, '#define WRITTEN\n' + leafVertex, leafFragment, { ...blend, side: T.DoubleSide }),
        2,
      );
    scene.add(wood, leaves);
    return [wood, leaves];
  });
  w.offstage.push(...scenes);
  const free = () => {
    meshes[0].geometry.dispose();
    meshes[1].geometry.dispose();
  };
  const { prepass, dispose } = w;
  w.prepass = (renderer, width, height) => {
    prepass(renderer, width, height);
    const { z: wide, w: high } = u.titleBox.value;
    if (!wide) return;
    // As many pixels to a unit as the tree has.
    const per = Math.min(960, Math.ceil(height * 0.5 * frame[3] * 1.2)) / frame[3];
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    targets.forEach((target, i) => {
      target.setSize(Math.ceil(wide * per), Math.ceil(high * per));
      renderer.setRenderTarget(target);
      renderer.render(scenes[i], camera);
    });
    renderer.setClearColor(clear, alpha);
  };
  w.dispose = () => {
    free();
    for (const target of targets) target.dispose();
    for (const mesh of meshes) mesh.material.dispose();
    dispose?.();
  };
  return {
    // wood: nodes as the tree's, each with the time it is born. box: where they are.
    set(wood, rng, box) {
      free();
      const g = ribbons(wood);
      const leaves = foliage(rng, wood, wood.x.length, 0, 90);
      const quads = billboards(leaves.count, {
        seat: [leaves.seat, 4],
        trait: [leaves.trait, 4],
        born: [leaves.born, 1],
      });
      meshes.forEach((mesh, i) => (mesh.geometry = i % 2 ? quads : g));
      frameBox.value.set(...box);
    },
    // grown, gone: 0..1. there: whether it is up at all.
    show(grown, gone, there) {
      u.written.value.set(1.12 * grown, 1.12 * gone);
      u.titleBox.value.copy(frameBox.value).multiplyScalar(there ? 1 : 0);
    },
  };
}

// Draw the tree twice into its own pictures, once for each season. Both use
// the same wood, so the reflection cannot differ by a single twig.
export function* portrait(w, rng, shape) {
  const u = w.uniforms;
  const tree = grow(rng, shape);
  yield;
  const leaves = foliage(rng, tree, 15000);
  yield;
  const wood = ribbons(tree);
  yield;
  u.yaw = uniform(new T.Vector4());
  u.frameBox = uniform(new T.Vector4(...frame));
  const scenes = [0, 1].map(() => new T.Scene()),
    camera = new T.Camera();
  const targets = ['treeA', 'treeB'].map((name) => {
    const target = new T.WebGLRenderTarget(1, 1, { samples: 4, stencilBuffer: false });
    u[name] = uniform(target.texture);
    return target;
  });
  const quads = billboards(leaves.count, { seat: [leaves.seat, 4], trait: [leaves.trait, 4] });
  yield;
  const grass = blades(rng);
  const seat = hangSwing(tree);
  u.swing = uniform(new T.Vector4(seat.x, seat.y, seat.z, 0));
  // Where the child is: across, height, turn, mirrored. solstice-life moves her.
  u.diving = uniform(0);
  u.kid = uniform(new T.Vector4(seat.x, 0.105, 0, 1));
  const plate = new T.PlaneGeometry(1, 1);
  scenes.forEach((scene, i) => {
    const own = { ...u, side: uniform(i) };
    scene.add(noCull(wood, shader(own, woodVertex, woodFragment, { side: T.DoubleSide }), 0));
    scene.add(noCull(quads, shader(own, leafVertex, leafFragment, { ...blend, side: T.DoubleSide }), 2));
    scene.add(noCull(grass, shader(own, grassVertex, grassFragment, { side: T.DoubleSide }), 1));
    scene.add(noCull(plate, shader(own, swingVertex, swingFragment, blend), 3));
    scene.add(noCull(plate, shader(own, childVertex, childFragment, { ...blend, side: T.DoubleSide }), 4));
  });
  w.offstage = scenes;
  const clear = new T.Color();
  w.prepass = (renderer, width, height) => {
    const rows = Math.min(960, Math.ceil(height * 0.5 * frame[3] * 1.2));
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0, 0);
    targets.forEach((target, i) => {
      target.setSize(Math.ceil((rows * frame[2]) / frame[3]), rows);
      renderer.setRenderTarget(target);
      renderer.render(scenes[i], camera);
    });
    renderer.setClearColor(clear, alpha);
  };
  w.dispose = () => {
    for (const target of targets) target.dispose();
    for (const mesh of scenes.flatMap((s) => s.children)) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  };
  return tree;
}
