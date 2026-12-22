// Animals with a hide. Under it a smooth skin, a mesh of tubes and of heads that
// are turned from a distance field; on it scales, spines or locks, laid one by one.
// Every vertex knows its bone, and the scene that owns the animal poses it.
import * as T from 'three';
import { clamp, mix, random, TAU } from '../random.js';
import { finish } from '../gradual.js';

const { cos, hypot, sin } = Math;
export const unit = ([x, y, z]) => {
  const l = hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
export const between = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

// Distance fields to carve a head from.
export const egg = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0],
    y = (p[1] - c[1]) / r[1],
    z = (p[2] - c[2]) / r[2],
    k = hypot(x, y, z);
  return ((k - 1) * k) / (hypot(x / r[0], y / r[1], z / r[2]) || 1e-6);
};
export const bone = (p, a, b, ra, rb) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]],
    k = clamp(dot(q, d) / dot(d, d));
  return hypot(q[0] - d[0] * k, q[1] - d[1] * k, q[2] - d[2] * k) - mix(ra, rb, k);
};
export const melt = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const slope = (field, p) => {
  const e = 0.01,
    d = (i) => {
      const a = p.slice(),
        b = p.slice();
      a[i] += e;
      b[i] -= e;
      return field(a) - field(b);
    };
  return unit([d(0), d(1), d(2)]);
};
// From the axis outwards: where the surface is in the direction a (0 is up).
export function reachOf(field, x, [y, z], a, far = 3) {
  const at = (r) => [x, y + r * cos(a), z + r * sin(a)];
  let r = far;
  for (let i = 0; i < 60; i++) {
    const d = field(at(r));
    if (d < 0.0015) break;
    r -= 0.8 * d;
    if (r <= 0) return at(0);
  }
  return at(r);
}
// A smooth line through points, u from 0 to 1.
export function curve(points, u) {
  const n = points.length - 1,
    x = clamp(u) * n,
    i = Math.min(n - 1, Math.floor(x)),
    f = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[clamp(i + k, 0, n)]);
  return b.map(
    (v, k) =>
      v +
      0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + f * (3 * (v - c[k]) + d[k] - a[k]))),
  );
}

export class Skin {
  constructor() {
    this.position = [];
    this.normal = [];
    this.joint = [];
    this.paint = [];
    this.index = [];
  }
  // point(u, v, i, j) returns { p, n, joint, paint }.
  grid(nx, ny, point) {
    const from = this.position.length / 3;
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= ny; j++) {
        const { p, n, joint, paint } = point(i / nx, j / ny, i, j);
        this.position.push(...p);
        this.normal.push(...n);
        this.joint.push(...joint);
        this.paint.push(...paint);
        if (i < nx && j < ny) {
          const a = from + i * (ny + 1) + j,
            b = a + ny + 1;
          this.index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
  }
  // Around an axis, out to the surface of a distance field.
  turned(...args) {
    finish(this.turning(...args));
  }
  *turning(field, x0, x1, axis, nx, ny, joint, paint) {
    const found = [];
    for (let i = 0; i <= nx; i++) {
      if (i % 4 === 3) yield;
      const x = mix(x0, x1, 0.5 - 0.5 * cos((Math.PI * i) / nx));
      for (let j = 0; j <= ny; j++) {
        const p = reachOf(field, x, axis(x), (j / ny) * TAU),
          n = slope(field, p);
        found.push({ p, n, joint, paint: typeof paint === 'function' ? paint(p, n) : paint });
      }
    }
    this.grid(nx, ny, (u, v, i, j) => found[i * (ny + 1) + j]);
  }
  // A tube through points. joint and paint may depend on how far along it is.
  tube(points, radius, nx, ny, joint, paint) {
    let side = null;
    const rows = Array.from({ length: nx + 1 }, (_, i) => {
      const u = i / nx,
        c = curve(points, u),
        t = unit(along(curve(points, Math.min(1, u + 0.01)), curve(points, Math.max(0, u - 0.01)), -1));
      const ref = side ?? (Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      side = unit(cross(cross(t, ref), t));
      return { c, a: side, b: cross(t, side) };
    });
    this.grid(nx, ny, (u, v, i) => {
      const { c, a, b } = rows[i],
        n = unit(a.map((x, k) => x * cos(v * TAU) + b[k] * sin(v * TAU)));
      return {
        p: along(c, n, radius(u)),
        n,
        joint: typeof joint === 'function' ? joint(u) : joint,
        paint: typeof paint === 'function' ? paint(u, v) : paint,
      };
    });
  }
  ball(c, r, nx, ny, joint, paint) {
    this.grid(nx, ny, (u, v) => {
      const a = u * Math.PI,
        n = [sin(a) * cos(v * TAU), cos(a), sin(a) * sin(v * TAU)];
      return { p: along(c, n, r), n, joint, paint: typeof paint === 'function' ? paint(n) : paint };
    });
  }
  bake() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('joint', new T.Float32BufferAttribute(this.joint, 4));
    g.setAttribute('paint', new T.Float32BufferAttribute(this.paint, 4));
    g.setIndex(this.index);
    return g;
  }
}

export const stride = 24;
export class Coat {
  constructor(seed) {
    this.rows = [];
    this.rng = random(seed);
  }
  // A piece grows from a point p along d, its outer side towards n.
  put(p, d, n, long, wide, { cup = -0.4, curl = 0, bend = 0, sharp = 0.3, gloss = 0.5, paint, joint }) {
    this.rows.push(
      ...p,
      long,
      ...unit(d),
      wide,
      ...unit(n),
      cup,
      curl,
      bend,
      sharp,
      gloss,
      ...paint,
      ...joint,
    );
  }
  // One that lies on the skin, its tip a little raised.
  lay(p, d, n, long, wide, { lift = 0.15, up = 0, ...form }) {
    const flat = unit(along(d, n, -dot(d, n)));
    this.put(along(p, n, up), along(flat, n, lift), n, long, wide, form);
  }
  bake(nx = 2, ny = 6) {
    const leaf = new T.PlaneGeometry(2, 1, nx, ny).translate(0, 0.5, 0),
      g = new T.InstancedBufferGeometry();
    g.index = leaf.index;
    g.setAttribute('position', leaf.attributes.position);
    const rows = new T.InstancedInterleavedBuffer(new Float32Array(this.rows), stride);
    ['foot', 'way', 'face', 'form', 'coat', 'hinge'].forEach((name, k) =>
      g.setAttribute(name, new T.InterleavedBufferAttribute(rows, 4, 4 * k)),
    );
    g.instanceCount = this.rows.length / stride;
    return g;
  }
}
// Keep a piece only where none is closer than its own room.
export class Room {
  constructor(cell = 0.5) {
    this.cell = cell;
    this.grid = new Map();
  }
  take([x, y, z], apart) {
    const at = [x, y, z].map((v) => Math.floor(v / this.cell)),
      key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const [px, py, pz, r] of this.grid.get(key(at[0] + a, at[1] + b, at[2] + c)) ?? [])
            if (hypot(px - x, py - y, pz - z) < 0.5 * (r + apart)) return false;
    const k = key(...at);
    if (!this.grid.has(k)) this.grid.set(k, []);
    this.grid.get(k).push([x, y, z, apart]);
    return true;
  }
}

// The shape of a piece in its own frame. Uses the attributes above; leaves p, N.
export const pieceGLSL = /* glsl */ `
attribute vec4 foot,way,face,form,coat,hinge;
void piece(vec3 d,vec3 n,out vec3 p,out vec3 N){
  float s=position.x,k=position.y;
  vec3 b=cross(n,d);
  float a=form.x*k;
  vec2 arc=abs(form.x)<.01?vec2(k,0.):vec2(sin(a),1.-cos(a))/form.x;
  vec3 up=n*cos(a)-d*sin(a);
  float f=.5,g=mix(.42,1.,form.z),top=f/(f+g);
  float wide=pow(max(k,1e-4),f)*pow(max(1.-k,0.),g)/(pow(top,f)*pow(1.-top,g));
  if(coat.w>1.5)wide=pow(1.-k,.8)*sqrt(smoothstep(0.,.12,k));
  wide=max(wide,.01)*way.w;
  p=foot.xyz+foot.w*(d*arc.x+n*arc.y)+b*(s*wide+form.y*k*k)+up*face.w*s*s*wide;
  N=normalize(up-b*2.*face.w*s);
}
`;

// Bent lines that carry an animal. For each of them the texture holds a row of points
// and a row of the directions of its back; line() finds a place and its frame, first
// along the line, then to the back, then to the side.
export const spineTexture = (stations, lines) => {
  const data = new Float32Array(stations * lines * 8),
    texture = new T.DataTexture(data, stations, lines * 2, T.RGBAFormat, T.FloatType);
  const put = (k, points, up) => {
    for (let i = 0; i < stations; i++) {
      const u = i / (stations - 1);
      data.set(curve(points, u), (2 * k * stations + i) * 4);
      data.set(typeof up === 'function' ? up(u) : up, ((2 * k + 1) * stations + i) * 4);
    }
  };
  return { texture, put };
};
export const lineGLSL = (stations) => /* glsl */ `
uniform highp sampler2D spine;
void line(int k,float u,out vec3 c,out mat3 m){
  float s=clamp(u,0.,1.)*${stations - 1}.;
  int i=min(int(s),${stations - 2});
  float f=s-float(i),g=1.-f;
  vec3 q[4];
  for(int j=0;j<4;j++)q[j]=texelFetch(spine,ivec2(clamp(i+j-1,0,${stations - 1}),2*k),0).xyz;
  c=(q[0]*g*g*g+q[1]*(3.*f*f*f-6.*f*f+4.)+q[2]*(3.*g*g*g-6.*g*g+4.)+q[3]*f*f*f)/6.;
  vec3 t=normalize(q[3]*f*f+q[2]*(4.*g-3.*g*g)-q[1]*(4.*f-3.*f*f)-q[0]*g*g);
  vec3 w=texelFetch(spine,ivec2(i,2*k+1),0).xyz;
  w=normalize(w-t*dot(w,t));
  m=mat3(t,w,cross(t,w));
}
`;
