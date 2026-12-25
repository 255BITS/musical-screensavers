import * as T from 'three';
import { random } from '../random.js';
import { shader } from '../world.js';
import { lamp } from '../lighting.js';
import { noiseGLSL } from '../shaders.js';

// Heavy machinery, worn out and patched, as one mesh for each part that moves.
// Every face knows what it is made of, which piece it belongs to and whether it
// is an edge; the shader does the plates, the rust and the dirt from that.
export const of = { steel: 0, paint: 1, rust: 2, bare: 3, cable: 4, rock: 5, amber: 6, red: 7, hot: 8, pane: 9, pale: 10 };

const vec = (p) => new T.Vector3(...p);

export class Rig {
  constructor(seed) {
    this.rng = random(seed);
    this.at = [];
    this.normal = [];
    this.uv = [];
    this.trait = [];
    this.index = [];
    this.place = new T.Matrix4();
    this.halos = [];
  }
  // A warning lamp, with the haze about it that shows from far off.
  warn(at, size, halo = 5) {
    this.box(at, [size, size * 1.1, size], of.red, { edge: 0.25 * size });
    const p = new T.Vector3(...at).applyMatrix4(this.place);
    this.halos.push(p.x, p.y, p.z, 0.85, 0.035, 0.015, size * halo, 0, 0, lamp.steady);
  }
  // What fn builds stands at a place, turned.
  put(at, turn, fn) {
    const before = this.place;
    this.place = before
      .clone()
      .multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn, 'YXZ')).setPosition(...at));
    fn();
    this.place = before;
  }
  corner(p, n, uv, trait) {
    const q = p.clone().applyMatrix4(this.place),
      m = n.clone().transformDirection(this.place);
    this.at.push(q.x, q.y, q.z);
    this.normal.push(m.x, m.y, m.z);
    this.uv.push(...uv);
    this.trait.push(...trait);
    return this.at.length / 3 - 1;
  }
  // A plate with worn edges; `front` scales the end at -x in y and z.
  box([x, y, z], [sx, sy, sz], kind, { edge = 0.012, front = [1, 1], turn } = {}) {
    if (turn) return this.put([x, y, z], turn, () => this.box([0, 0, 0], [sx, sy, sz], kind, { edge, front }));
    const seed = this.rng(),
      half = [sx / 2, sy / 2, sz / 2],
      e = Math.min(edge, ...half.map((v) => 0.5 * v));
    const spot = (signs, flat) => {
      const p = signs.map((s, k) => s * (k === flat ? half[k] : half[k] - e));
      const [gy, gz] = signs[0] < 0 ? front : [1, 1];
      return new T.Vector3(x + p[0], y + p[1] * gy, z + p[2] * gz);
    };
    const middle = new T.Vector3(x, y, z);
    const quad = (list, worn, u, v) => {
      let points = list.map(([signs, flat]) => spot(signs, flat));
      const n = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
      if (n.dot(points[0].clone().add(points[2]).multiplyScalar(0.5).sub(middle)) < 0) {
        points.reverse();
        n.negate();
      }
      const ids = points.map((p) =>
        this.corner(p, n, [p.getComponent(u), p.getComponent(v)], [kind, seed, worn]),
      );
      this.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    };
    for (let k = 0; k < 3; k++) {
      const u = (k + 1) % 3,
        v = (k + 2) % 3;
      const signs = (s, a, b) => {
        const p = [0, 0, 0];
        p[k] = s;
        p[u] = a;
        p[v] = b;
        return p;
      };
      const [across, up] = k === 0 ? [2, 1] : k === 1 ? [0, 2] : [0, 1];
      const loop = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      for (const s of [-1, 1]) quad(loop.map(([a, b]) => [signs(s, a, b), k]), 0, across, up);
      if (e < 0.003) continue;
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          quad(
            [
              [signs(-1, a, b), u],
              [signs(1, a, b), u],
              [signs(1, a, b), v],
              [signs(-1, a, b), v],
            ],
            1,
            k,
            u,
          );
    }
  }
  // A tube or a cone.
  tube(from, to, r0, kind, { r1 = r0, sides = 6, caps = sides > 7 } = {}) {
    const a = vec(from),
      b = vec(to),
      way = b.clone().sub(a),
      long = way.length(),
      seed = this.rng();
    way.normalize();
    const u = new T.Vector3(0, 1, 0);
    if (Math.abs(way.y) > 0.9) u.set(1, 0, 0);
    u.cross(way).normalize();
    const v = way.clone().cross(u);
    const out = (k) => {
      const q = (2 * Math.PI * k) / sides;
      return u.clone().multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q));
    };
    let first = 0;
    for (let k = 0; k <= sides; k++) {
      const n = out(k),
        lean = n.clone().addScaledVector(way, (r0 - r1) / long).normalize(),
        round = (k / sides) * Math.PI * (r0 + r1);
      const i = this.corner(a.clone().addScaledVector(n, r0), lean, [0, round], [kind, seed, 0]);
      this.corner(b.clone().addScaledVector(n, r1), lean, [long, round], [kind, seed, 0]);
      if (!k) first = i;
    }
    for (let k = 0; k < sides; k++) {
      const i = first + 2 * k;
      this.index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    }
    if (!caps) return;
    for (const [c, r, s] of [
      [a, r0, -1],
      [b, r1, 1],
    ]) {
      if (r < 0.006) continue;
      const n = way.clone().multiplyScalar(s),
        ids = [];
      for (let k = 0; k < sides; k++) {
        const o = out(s * k);
        ids.push(
          this.corner(c.clone().addScaledVector(o, r), n, [r * o.dot(u), r * o.dot(v)], [kind, seed, 0.1]),
        );
      }
      for (let k = 2; k < sides; k++) this.index.push(ids[0], ids[k - 1], ids[k]);
    }
  }
  // Several stretches in a row, with a flange where they meet.
  pipe(points, r, kind = of.steel, flange = 1.5) {
    for (let i = 1; i < points.length; i++) this.tube(points[i - 1], points[i], r, kind);
    if (flange)
      for (let i = 1; i < points.length - 1; i++) {
        const [x, y, z] = points[i],
          s = 2 * r * flange;
        this.box([x, y, z], [s, s, s], kind, { edge: 0.3 * s });
      }
  }
  // A cable that hangs through.
  cable(from, to, r, sag = 0, kind = of.cable, n = sag ? 8 : 1) {
    const at = (t) =>
      from.map((v, k) => v + (to[k] - v) * t - (k === 1 ? 4 * sag * t * (1 - t) : 0));
    for (let i = 0; i < n; i++) this.tube(at(i / n), at((i + 1) / n), r, kind, { sides: 5 });
  }
  // A lattice girder along a line: four chords and braces that change sides.
  girder(path, size, bays, { chord = 0.016, brace = 0.009, kind = of.steel, web = kind } = {}) {
    const frames = [];
    for (let i = 0; i <= bays; i++) {
      const t = i / bays,
        p = path(t),
        q = path(Math.min(1, t + 0.01)),
        o = path(Math.max(0, t - 0.01));
      const way = q.clone().sub(o).normalize(),
        side = new T.Vector3(0, 1, 0).cross(way).normalize(),
        up = way.clone().cross(side),
        [w, h] = size(t);
      frames.push(
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, b]) => p.clone().addScaledVector(side, (a * w) / 2).addScaledVector(up, (b * h) / 2).toArray()),
      );
    }
    for (let i = 0; i < bays; i++)
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4,
          a = frames[i],
          b = frames[i + 1];
        this.tube(a[k], b[k], chord, kind);
        this.tube(a[k], a[j], brace, web, { sides: 5 });
        if (i % 2) this.tube(a[k], b[j], brace, web, { sides: 5 });
        else this.tube(a[j], b[k], brace, web, { sides: 5 });
      }
    return frames;
  }
  // Boxes nobody remembers the purpose of, on one side of a wall.
  clutter([x, y, z], [sx, sy, sz], axis, side, count, size = 0.07) {
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      const s = size * (0.35 + 1.2 * rng() ** 2);
      const dims = [s * (0.6 + 1.6 * rng()), s * (0.5 + rng()), s * (0.5 + rng())];
      dims[axis] = s * (0.25 + 0.6 * rng());
      const at = [x + sx * 0.88 * (rng() - 0.5), y + sy * 0.88 * (rng() - 0.5), z + sz * 0.88 * (rng() - 0.5)];
      at[axis] = [x, y, z][axis] + side * ([sx, sy, sz][axis] / 2 + dims[axis] / 2 - 0.003);
      const q = rng();
      this.box(at, dims, q < 0.5 ? of.steel : q < 0.7 ? of.paint : q < 0.88 ? of.rust : of.bare, { edge: 0.006 });
    }
  }
  // A small body from the belt, never round.
  boulder([x, y, z], r, flat = [1, 1, 1]) {
    const g = new T.SphereGeometry(1, 34, 24),
      p = g.attributes.position,
      n = new T.Vector3(),
      bumps = Array.from({ length: 22 }, () => [
        new T.Vector3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).normalize(),
        0.1 * (this.rng() - 0.62),
        3 + 22 * this.rng(),
      ]);
    const rise = (q) => {
      let k = 1;
      for (const [way, high, tight] of bumps) k += high * Math.exp(tight * (q.dot(way) - 1));
      return k;
    };
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i).normalize();
      const k = r * rise(n);
      p.setXYZ(i, n.x * k * flat[0], n.y * k * flat[1], n.z * k * flat[2]);
    }
    g.computeVertexNormals();
    const first = this.at.length / 3;
    for (let i = 0; i < p.count; i++)
      this.corner(
        new T.Vector3(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z),
        n.fromBufferAttribute(g.attributes.normal, i),
        [p.getX(i), p.getZ(i)],
        [of.rock, 0.5, 0],
      );
    for (const i of g.index.array) this.index.push(first + i);
    g.dispose();
  }
  mesh(material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('trait', new T.Float32BufferAttribute(this.trait, 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, material);
    mesh.renderOrder = 1;
    return mesh;
  }
}

export const worn = (w) =>
  shader(
    w.uniforms,
    /* glsl */ `
    attribute vec3 trait;
    varying vec3 at,loc,nor,own;
    varying vec2 st;
    flat varying int kind;
    flat varying float piece;
    varying float edge;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      at=world.xyz;loc=position;own=normal;st=uv;
      nor=mat3(modelMatrix)*normal;
      kind=int(trait.x+.5);piece=trait.y;edge=trait.z;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    /* glsl */ `
    ${noiseGLSL}
    varying vec3 at,loc,nor,own;
    varying vec2 st;
    flat varying int kind;
    flat varying float piece;
    varying float edge;
    uniform vec3 keyDir,side0[3],side1[3];
    uniform vec4 localPos[10],localTint[10],disc,cue;
    uniform float clock,swift;
    void main(){
      vec3 n=normalize(nor),v=normalize(cameraPosition-at),sun=normalize(keyDir),m=normalize(own);
      float px=length(fwidth(loc));
      // One dirt for the whole machine: it runs over the seams of its plates.
      vec3 along=abs(m);
      vec2 flat_=along.x>along.y&&along.x>along.z?loc.zy:along.y>along.z?loc.xz:loc.xy;
      float fine=1.-smoothstep(.012,.05,px);
      float dirt=fbm(flat_*6.+piece*3.),grit=mix(.5,noise(flat_*70.+7.*piece),fine);
      float runs=mix(.5,noise(vec2((flat_.x+flat_.y*.12)*38.,flat_.y*3.5+9.*piece)),fine);
      vec3 base=vec3(.085,.092,.1);
      float rough=.55,metal=.7;
      if(kind==1){base=mix(vec3(.2,.195,.175),vec3(.23,.135,.06),step(.8,piece));rough=.62;metal=.1;}
      else if(kind==2){base=vec3(.115,.062,.038);rough=.86;metal=.15;}
      else if(kind==3){base=vec3(.34,.33,.31);rough=.36;metal=.9;}
      else if(kind==4){base=vec3(.035,.034,.036);rough=.7;metal=.1;}
      else if(kind==5){base=vec3(.17,.145,.125)*(.5+dirt);rough=.95;metal=0.;}
      else if(kind==10){base=vec3(.52,.49,.41)*(.72+.5*dirt);rough=.68;metal=.05;}
      bool plate=kind<3||kind==10;
      if(kind<4||plate){
        // Plates of uneven tone, their seams, and a rivet here and there.
        vec2 tile=st/vec2(.115,.083)+piece*7.;
        vec2 cell=floor(tile),q=fract(tile);
        float seam=min(min(q.x,1.-q.x)*.115,min(q.y,1.-q.y)*.083);
        float shown=(1.-smoothstep(.004,.016,px))*float(plate);
        base*=mix(1.,.72+.5*hash21(cell+piece),float(plate));
        base*=1.-.7*shown*(1.-smoothstep(.0015,.0015+px+.001,seam));
        vec2 r=abs(q-.5)-vec2(.4,.36);
        base*=1.+.7*shown*(1.-smoothstep(.0,.05+px*8.,length(r)-.03));
        float rust=smoothstep(kind==10?.5:.56,.8,dirt+.22*(runs-.5)+.12*(grit-.5));
        base=mix(base,vec3(.12,.058,.03)*(.55+.9*grit),rust*(kind==3?.45:.85));
        rough=mix(rough,.92,rust);metal*=1.-.85*rust;
        // Paint goes first where things rub against it.
        float rubbed=edge*smoothstep(.3,.62,grit+.25*(1.-dirt));
        base=mix(base,vec3(.3,.285,.26),.7*rubbed);
        // Soot hangs under everything and runs down the walls.
        base*=mix(1.,.36,sat(.55*smoothstep(.35,.85,runs)*(1.-along.y)+.6*sat(-m.y)));
      }
      float day=sat(dot(n,sun));
      vec3 h=normalize(sun+v);
      float nh=sat(dot(n,h)),nv=sat(dot(n,v));
      float tight=mix(130.,5.,rough);
      float spec=pow(nh,tight)*(tight+8.)*.028*day;
      vec3 f0=mix(vec3(.04),base,metal);
      vec3 color=base*(1.-.6*metal)*day*vec3(1.55,1.38,1.16)+f0*spec*vec3(3.1,2.8,2.4);
      // What the lit planet and its rings send back, from the middle of the scene.
      vec3 cloud=mix(side0[1],side1[1],mix(disc.x,1.-disc.x,disc.y/3.14159265));
      vec3 home=normalize(vec3(0.,-.4,0.)-at);
      color+=base*mix(cloud,vec3(.7,.75,.9),.4)*(.05+.3*sat(.35+.65*dot(n,home)));
      color+=f0*cloud*pow(sat(dot(reflect(-v,n),home)),4.)*1.1;
      color+=(f0+.03)*pow(1.-nv,4.)*vec3(.42,.47,.72)*(.6+.6*day);
      for(int i=0;i<2;i++){
        vec3 d=localPos[i].xyz-at;
        float r2=dot(d,d),near=sq(max(0.,1.-r2*localPos[i].w))/(.12+r2);
        vec3 l=d*inversesqrt(r2+.0001);
        color+=localTint[i].rgb*near*(base*sat(.25+.75*dot(n,l))+f0*1.6*pow(sat(dot(n,normalize(l+v))),tight*.5))*(i==0?.6:.07);
      }
      if(kind==6)color=vec3(1.,.5,.16)*2.1;
      // A warning light swells and sinks, slowly; faster is only its hum.
      else if(kind==7)color=vec3(1.,.045,.02)*(1.3+1.7*smoothstep(-.2,1.,sin(1.7*clock+6.*piece))+.9*cue.x);
      else if(kind==8)color=vec3(1.,.55,.22)*(1.9+1.4*cue.x);
      else if(kind==9)color=mix(vec3(.02,.025,.03),vec3(1.,.56,.2)*1.35,step(.38,hash21(floor(st*vec2(34.,30.))+piece)));
      gl_FragColor=vec4(color,1.);
    }`,
  );
