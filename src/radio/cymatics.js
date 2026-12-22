import * as T from 'three';
import { studio, backdrop, scatter, batch } from './stage.js';
import { modes } from './encounters.js';
import { omens } from './dream.js';
import { uniform } from '../world.js';
import { gradual } from '../gradual.js';
import { clamp, mix, shuffled, smooth } from '../random.js';
import {
  GRAINS,
  ROW,
  Sand,
  bridgeX,
  creatures,
  fHole,
  kinds,
  nutX,
  outline,
  stringAt,
} from './cymatics-figures.js';

// Ernst Chladni strewed sand on a plate and made it sound: the sand leaves the
// places that shake and draws the ones that do not. Violin makers do the same
// with the back of a violin. So this plate is one. All figures on it are alike on
// both sides, and so are animals from above; one grows out of the other.
const table = -0.3;
const key = new T.Vector3(-0.56, 0.62, -0.2).normalize();

export const cymatics = gradual(function* (models, seed) {
  const w = studio(models, seed, 'cymatics', { bloom: 0.1, exposure: 1.0 });
  const u = w.uniforms;
  w.palette(
    [0x123a6b, 0x39c6d6, 0xffb066],
    [0x4a1a5c, 0xe0559a, 0xffc76a],
    [0x0f4a44, 0x3fd8a0, 0xffd98a],
    [0x2c2470, 0x8f7bff, 0x8fe6ff],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const omen = omens(w, { rest: 44, first: 12, rise: 1.6, hold: 12, fall: 2 });
  const sand = new Sand();
  yield* sand.build(w.rng);

  const textures = [];
  const load = ({ name, at, lie }) => {
    const [a, b] = [at, lie].map((data) => {
      const t = new T.DataTexture(data, ROW, GRAINS / ROW, T.RGBAFormat, T.FloatType);
      t.needsUpdate = true;
      textures.push(t);
      return t;
    });
    return { kind: kinds[name], at: a, lie: b };
  };
  // Which notes the plate knows is up to the generators.
  const plan = modes(w.design),
    notes = [];
  for (let i = 0; i < 6; i++) {
    const v = w.sample(1),
      q = w.sample(0);
    const m = 2 + ((i * 2 + plan.petals) % 5),
      n = 2 + ((i + plan.petals) % 3);
    const field = yield* sand.notes([
      m,
      n,
      m + 1 + ((i + 1) % 3),
      Math.max(0, n - 2 + (i % 2)),
      0.75 + 0.25 * v[0],
      0.45 * q[1] + 0.2 * v[2],
    ]);
    yield;
    notes.push([field, load(yield* sand.deal(null, field))]);
  }
  const zoo = [];
  for (const [i, name] of shuffled(creatures, w.rng).entries())
    zoo.push(load(yield* sand.deal(name, notes[i][0])));
  const violin = load(yield* sand.violin());

  const show = new Show({ notes: notes.map((n) => n[1]), zoo, violin, omen, air: w.air, still });
  const plate = plateMap();
  yield;
  const four = () => uniform(new T.Vector4());
  Object.assign(u, {
    fromAt: uniform(null),
    fromLie: uniform(null),
    toAt: uniform(null),
    toLie: uniform(null),
    fromKind: uniform(0),
    toKind: uniform(0),
    fromPose: four(),
    fromAct: four(),
    toPose: four(),
    toAct: four(),
    go: four(),
    bow: four(),
    ring: four(),
    keyWay: uniform(key),
    keyEye: uniform(new T.Vector3()),
    plateMap: uniform(plate),
  });
  w.dispose = () => [...textures, plate].forEach((t) => t.dispose());

  ground(w);
  wood(w);
  bow(w);
  yield;
  grains(w);

  let last = 0;
  w.updates.push((t) => {
    const { punch, mass } = w.movement.response;
    show.step(clamp(t - last, 0, 0.05), punch, mass);
    last = t;
    const { from, to } = show;
    u.fromAt.value = from.sand.at;
    u.fromLie.value = from.sand.lie;
    u.toAt.value = to.sand.at;
    u.toLie.value = to.sand.lie;
    u.fromKind.value = from.sand.kind;
    u.toKind.value = to.sand.kind;
    u.fromPose.value.fromArray(from.pose);
    u.fromAct.value.fromArray(from.act);
    u.toPose.value.fromArray(to.pose);
    u.toAct.value.fromArray(to.act);
    u.go.value.set(show.go, show.high, show.shake, show.time);
    u.bow.value.set(show.stroke, show.lean, show.bowed, show.played);
    u.ring.value.set(plan.harmonic, plan.overtone, show.ring, show.played);
    look(t);
    u.keyEye.value.copy(key).transformDirection(w.camera.matrixWorldInverse);
  });
  function look(t) {
    const v = w.movement.pose,
      k = still ? 0.3 : 1,
      o = smooth(0, 1, show.wide),
      stands = smooth(0, 1, show.stands),
      c = smooth(0, 1, show.near) * (1 - stands);
    const turn =
      k * (0.26 * Math.sin(0.09 * t * plan.rotation + 2 * w.design[8]) + 0.1 * v[4]) * (1 - 0.5 * o) -
      0.12 * o;
    const sway = k * (0.1 * Math.sin(0.13 * t + 1) + 0.06 * v[5]);
    // A tree is looked at from where one stands, not from above.
    const tilt = mix(mix(0.98 + sway + 0.1 * c, 0.42 + 0.5 * sway, stands), 0.86, o);
    const far = mix(mix(4.3 + 0.25 * c + 0.2 * v[6], 5.0, stands), 5.7, o);
    const at = [mix(0.0, 1.12, o), mix(mix(0.05 + 0.22 * c, 0.98, stands), 0.1, o), mix(0.03, 0.12, o)];
    const r = Math.cos(tilt) * far;
    w.view(
      [at[0] + r * Math.sin(turn), at[1] + far * Math.sin(tilt), at[2] + r * Math.cos(turn)],
      at,
      40 + 1.5 * v[6],
      1.5,
    );
  }
  w.hero = () => ({
    at: [show.to.pose[0], 0.1 + show.to.pose[3], show.to.pose[1]],
    radius: 0.95,
    normal: [0, 1, 0],
    turn: show.to.pose[2],
  });
  return w;
});

// What is on the plate and for how long. Beats change it.
export class Show {
  constructor({ notes, zoo, violin, omen, air, still }) {
    Object.assign(this, { notes, zoo, violin, omen, air, still });
    const seat = (s) => ({ sand: s, pose: [0, 0, 0, 0], act: [0, 0, 0, 1], age: 0, beat: 0 });
    this.seat = seat;
    this.from = seat(notes[0]);
    this.to = seat(notes[1]);
    this.go = 1;
    this.high = 0.3;
    this.pace = 1.8;
    this.time = this.shake = this.ring = this.near = this.wide = this.stands = 0;
    this.stroke = this.lean = this.bowed = this.played = 0;
    this.beats = this.met = 0;
    this.nearly = this.widely = this.bowing = 0;
    this.note = 1;
    this.next = 0;
    this.script = this.acts();
  }
  // Throw all of it into the air. It comes down as something else.
  throw(s, high, seconds) {
    this.from = this.to;
    this.to = this.seat(s);
    this.go = 0;
    this.high = high;
    this.pace = 1 / seconds;
    this.ring = 1;
  }
  *wait(least, most = least) {
    for (let t = 0; t < most; t += this.dt) {
      yield;
      if (t > least && this.beat) return;
    }
  }
  *figures(n) {
    for (let i = 0; i < n; i++) {
      this.note = (this.note + 1) % this.notes.length;
      this.throw(this.notes[this.note], 0.34, 0.62);
      yield* this.wait(1.5, 2.3);
    }
  }
  *acts() {
    yield* this.wait(1.2, 2);
    for (;;) {
      yield* this.figures(2);
      this.throw(this.zoo[this.next++ % this.zoo.length], 0.55, 1.25);
      this.nearly = 1;
      yield* this.wait(9.5, 11);
      this.nearly = 0;
    }
  }
  *solo() {
    this.nearly = 0;
    this.widely = 1;
    this.throw(this.violin, 0.9, 1.9);
    yield* this.wait(1.6);
    this.bowing = 1;
    while (this.omen.value.y >= 0 && this.omen.value.y < 12.8) yield;
    this.bowing = 0;
    yield* this.wait(0.8);
    yield* this.figures(1);
    this.widely = 0;
    yield* this.acts();
  }
  step(dt, punch, mass) {
    this.dt = dt;
    this.time += dt;
    this.beat = this.air.beats !== this.beats;
    this.beats = this.air.beats;
    if (this.beat) this.shake = 0.5 + 0.5 * punch[0];
    this.shake *= Math.exp(-5.5 * dt);
    this.ring *= Math.exp(-2.4 * dt);
    if (this.omen.value.y >= 0 && this.omen.value.z > this.met && this.go >= 1) {
      this.met = this.omen.value.z;
      this.script = this.solo();
    }
    this.script.next();
    this.go = Math.min(1, this.go + dt * this.pace);
    const ease = (now, goal, rate) => now + (goal - now) * -Math.expm1(-rate * dt);
    this.near = ease(this.near, this.nearly, 0.9);
    this.wide = ease(this.wide, this.widely, 1.5);
    this.stands = ease(this.stands, this.to.sand.kind === kinds.tree ? 1 : 0, 1.1);
    this.bowed = clamp(this.bowed + (this.bowing ? dt / 1.1 : -dt / 0.8));
    // Down bow and up bow, one for each long note.
    const sway = Math.sin(1.55 * this.time + 0.5 * Math.sin(0.8 * this.time));
    this.played = ease(this.played, this.bowed > 0.9 ? 0.35 + 0.65 * mass[1] : 0, 5);
    this.stroke = 1.15 * sway;
    this.lean = 0.26 * Math.sin(0.55 * this.time);
    for (const s of [this.from, this.to]) this.live(s, dt, punch);
  }
  live(s, dt, punch) {
    const { pose, act, sand } = s,
      calm = this.still ? 0.5 : 1;
    s.age += dt;
    if (this.beat) s.beat = 1;
    s.beat *= Math.exp(-4 * dt);
    const t = s.age,
      up = smooth(0.9, 3.4, t);
    if (sand.kind === kinds.butterfly) {
      // act: angle of the wings, bend, bank, size.
      act[1] += dt * (3.6 + 5.5 * s.beat) * calm;
      act[0] = mix(0.12, 0.42 + 0.62 * Math.sin(act[1]), smooth(0.7, 2, t));
      pose[0] = up * 0.62 * Math.sin(0.62 * (t - 0.9));
      pose[1] = up * 0.3 * Math.sin(1.1 * (t - 0.9));
      pose[2] = up * 0.75 * Math.sin(0.5 * (t - 0.9) + 0.4);
      pose[3] = 0.06 + up * (0.5 + 0.07 * Math.sin(act[1] - 1.2) + 0.12 * Math.sin(0.7 * t));
      act[2] = -0.35 * up * Math.cos(0.62 * (t - 0.9));
      act[3] = 0.86 + 0.06 * up;
    } else if (sand.kind === kinds.turtle) {
      act[1] += dt * (1.7 + 2.2 * s.beat) * calm;
      act[0] = Math.sin(act[1]) * smooth(0.7, 2, t);
      const a = 0.42 * (t - 0.9) * up;
      pose[0] = 0.5 * Math.sin(a) * up;
      pose[1] = 0.32 * (Math.cos(a) - 1) * up + 0.16 * up;
      pose[2] = -0.55 * Math.sin(a) * up;
      pose[3] = 0.1 + up * (0.28 + 0.05 * Math.sin(act[1] + 0.6));
      act[2] = 0.2 * Math.cos(a) * up;
      act[3] = 0.84;
    } else if (sand.kind === kinds.gecko) {
      act[1] += dt * (3.0 + 5 * s.beat) * calm * smooth(0.8, 1.6, t);
      act[0] = smooth(0.7, 1.8, t);
      pose[0] = 0.24 * Math.sin(0.45 * t) * up;
      pose[2] = 0.16 * Math.sin(0.6 * t) * up;
      pose[3] = 0.015;
      act[3] = 0.94;
    } else if (sand.kind === kinds.tree) {
      act[0] = 0.4 + 0.5 * punch[0] + 0.8 * s.beat;
      act[1] = t;
      act[2] = smooth(0.5, 3, t);
      act[3] = 1;
    } else {
      act[0] = t;
      act[3] = 1;
    }
  }
}

// Red: the inlaid line along the edge. Green: the plate itself. Blue: its holes.
function plateMap() {
  const size = 2048,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, size, size);
  c.setTransform(size / 4.2, 0, 0, size / 4.2, size / 2, size / 2);
  c.beginPath();
  outline().forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
  c.closePath();
  c.fillStyle = '#0f0';
  c.fill();
  c.clip();
  for (const [wide, color] of [
    [0.142, '#ff0'],
    [0.116, '#7f0'],
    [0.1, '#ff0'],
    [0.075, '#0f0'],
  ]) {
    c.strokeStyle = color;
    c.lineWidth = wide;
    c.lineCap = 'round';
    c.stroke();
  }
  // The two holes in the shape of an f, in blue.
  c.strokeStyle = c.fillStyle = '#0ff';
  for (const side of [1, -1]) {
    const line = fHole(side);
    line.slice(1).forEach(([x, z], i) => {
      c.lineWidth = 0.026 + 0.028 * Math.sin((Math.PI * i) / (line.length - 2)) ** 2;
      c.beginPath();
      c.moveTo(...line[i]);
      c.lineTo(x, z);
      c.stroke();
    });
    for (const [[x, z], r] of [
      [line[0], 0.052],
      [line.at(-1), 0.042],
    ]) {
      c.beginPath();
      c.arc(x, z, r, 0, 7);
      c.fill();
    }
    c.lineWidth = 0.016;
    c.beginPath();
    c.moveTo(-0.13, side * 0.42);
    c.lineTo(-0.06, side * 0.51);
    c.stroke();
  }
  const t = new T.CanvasTexture(canvas);
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}

const varnish = /* glsl */ `
  uniform vec3 keyWay;
  uniform highp sampler2D plateMap;
  uniform vec4 ring,go,bow;
  vec3 room(vec3 r){
    // One tall soft lamp, a cold sky behind and nothing else.
    float lampAt=bell(3.2*length(r-keyWay));
    float strip=bell(5.*(r.z+.72))*smoothstep(-.1,.5,r.y);
    return vec3(1.,.8,.56)*1.35*lampAt+mix(vec3(.25,.4,.7),dye[1],.4)*.2*strip+vec3(.012,.012,.018)+dye[0]*.05*sat(r.y);
  }
`;

function ground(w) {
  backdrop(
    w,
    varnish +
      /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      // The workshop is dark behind the bench.
      vec3 dark=vec3(.009,.0055,.005)+dye[0]*.014;
      dark+=vec3(1.,.5,.2)*.02*bell(2.2*(xy.y-1.15))*bell(.9*(xy.x+.8));
      if(ray.y>-.02)return dark;
      vec3 p=cameraPosition+ray*((${table.toFixed(2)}-cameraPosition.y)/ray.y);
      // Old boards, worn by the work.
      vec4 own=fieldAt(neuralB,field3,8,p.xz*.7+salt);
      float board=p.z/.78+.37,row=floor(board),f=fract(board);
      vec2 q=vec2(p.x*.55+row*5.3,p.z*7.);
      float near=1.-smoothstep(.004,.03,fwidth(p.z));
      float rings=noise(vec2(q.x*1.3,q.y*.55+2.2*noise(q*vec2(.7,.25))));
      float line_=.5+.5*sin(46.*rings+9.*own.x);
      float pores=noise(vec2(p.x*9.+row*3.,p.z*120.));
      vec3 oak=mix(vec3(.062,.03,.0155),vec3(.15,.082,.043),.25+.5*rings+.25*hash21(vec2(row,3.)));
      oak*=1.-.3*line_*line_*(.4+.6*near)-.28*near*smoothstep(.55,.85,pores);
      float seam=min(f,1.-f)*.78;
      oak*=1.-.85*bell(seam/.007)-.25*bell(seam/.04);
      oak*=.8+.35*fbm(p.xz*1.7+own.xy*.3);
      float d2=dot(p.xz-vec2(-.5,-.1),p.xz-vec2(-.5,-.1));
      float pool=exp(-.075*d2);
      vec2 s=(p.xz+keyWay.xz*(${(-table).toFixed(2)}/keyWay.y))/4.2+.5;
      float shade=textureLod(plateMap,s,4.2).g*.55+textureLod(plateMap,s,5.8).g*.45;
      vec3 c=oak*(vec3(1.35,1.08,.8)*(.16+1.25*pool)+dye[0]*.35)*(1.-.88*shade);
      // The lamp in the old polish, and grains that have hopped off.
      vec3 back=reflect(ray,normalize(vec3(.05*(rings-.5),1.,.05*(pores-.5))));
      c+=vec3(1.,.72,.45)*.05*pow(sat(dot(back,keyWay)),6.)*(1.-.8*shade)*(.6+.6*rings);
      vec2 cell_=p.xz*70.;
      float dot_=hash21(floor(cell_));
      c+=vec3(.75,.6,.4)*step(1.-.022*exp(-.3*dot(p.xz,p.xz)),dot_)*bell(3.6*length(fract(cell_)-.5))*(.2+.6*pool)*(1.-.8*shade);
      c=mix(c,dark,smoothstep(3.5,11.,length(p.xz-vec2(cameraPosition.x,0.))));
      // Sound leaves the plate.
      float r=length(p.xz*vec2(.8,1.));
      c+=dye[1]*.02*ring.z*bell(3.*sin(4.*r-9.*clock))*exp(-.5*r)*(1.-shade);
      return c;
    }
  `,
  );
}

function wood(w) {
  const shape = new T.Shape(outline().map(([x, z]) => new T.Vector2(x, z)));
  const g = new T.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelOffset: -0.02,
    bevelSegments: 3,
    curveSegments: 4,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, -0.025, 0);
  batch(w, g, 1, 'p=position;facing=normal;', {
    code: 'varying vec3 facing;',
    fragmentCode: 'varying vec3 facing;' + varnish,
    fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec2 q=at.xz;
    vec4 own=fieldAt(neuralA,field1,16,q*vec2(1.5,3.)+salt);
    // Spruce: straight lines from end to end, and flecks across them.
    float year=q.y*210.+4.*noise(q*vec2(1.2,3.))+.5*own.x;
    float line_=pow(.5+.5*sin(year),2.2)*(1.-smoothstep(.3,1.2,fwidth(year)));
    float fleck=noise(q*vec2(34.,170.))*noise(q*vec2(9.,30.));
    vec3 base=mix(vec3(.16,.036,.0085),vec3(.3,.085,.02),.35+.4*noise(q*vec2(1.3,2.6)+3.)+.35*fleck);
    base*=1.-.42*line_;
    vec4 map=texture2D(plateMap,q/4.2+.5);
    base=mix(base,vec3(.012,.006,.004),smoothstep(.45,.95,map.r)*step(.5,n.y));
    float hole=smoothstep(.42,.58,map.b)*step(.5,n.y);
    if(n.y>.8){
      // The plate itself moves: the lamp swims in its varnish.
      vec2 k=ring.xy*2.4;
      vec2 slope=vec2(sin(k.x*q.x)*cos(k.y*q.y),cos(k.x*q.x)*sin(k.y*q.y));
      float hum=.028*go.z+.035*ring.z+.02*ring.w;
      n.xz+=slope*hum*sin(21.*clock)+.012*(vec2(noise(q*7.),noise(q*7.+9.))-.5);
      n=normalize(n);
    }
    float lam=sat(dot(n,keyWay));
    float pool=.35+.9*exp(-.35*dot(q-vec2(-.7,-.2),q-vec2(-.7,-.2)));
    vec3 c=base*(vec3(1.3,1.12,.9)*lam*pool+vec3(.05)+dye[0]*.12);
    vec3 r=reflect(-v,n);
    float fresnel=.05+.7*pow(1.-sat(dot(n,v)),5.);
    c+=room(r)*fresnel*(.6+.5*pool);
    // Through the hole one sees the edge of the wood, and then nothing.
    float lip=smoothstep(.42,.58,texture2D(plateMap,(q+vec2(-.012,.02))/4.2+.5).b);
    c=mix(c,vec3(.09,.024,.007)*(1.-lip),hole);
    if(at.y<-.08)c*=.4;
    gl_FragColor=vec4(c,1.);
  `,
  });
}

const alive = /* glsl */ `
  uniform highp sampler2D fromAt,fromLie,toAt,toLie;
  uniform int fromKind,toKind;
  uniform vec4 fromPose,fromAct,toPose,toAct,go,bow;
  uniform vec3 keyWay,keyEye;
  uniform highp sampler2D plateMap;
  void swing(inout vec2 p,inout vec2 n,vec2 pivot,float a){
    mat2 m=turn(a);p=pivot+m*(p-pivot);n=m*n;
  }
  // One grain in one picture, and what that picture is doing at the moment.
  vec3 seat(vec4 at,vec4 lie,int kind,vec4 pose,vec4 act,float dice,out vec3 n){
    vec3 p=vec3(at.x,at.z,at.y);
    n=normalize(vec3(lie.x,1.,lie.y));
    if(at.w<.5){
      if(kind==5){
        // The strings make the sand run away from the bridge in waves.
        float r=length((p.xz-vec2(${bridgeX.toFixed(2)},0.))*vec2(1.,1.25));
        float wave=sin(30.*r-11.*clock);
        p.y+=bow.w*(.012+.05*exp(-1.4*r))*(.5+.5*wave);
        n.x+=.5*bow.w*cos(30.*r-11.*clock);
      }
      return p;
    }
    float s=p.z<0.?-1.:1.,side=abs(p.z);
    if(kind==1){
      float body=smoothstep(.05,.1,side);
      float a=act.x-.24*sin(act.y-.9)*smoothstep(.0,-.5,p.x);
      a+=.22*side*cos(act.y);
      a*=body;
      float hinge=side-.05*body;
      p.y+=hinge*sin(a);p.z=s*(.05*body+hinge*cos(a));
      n.yz=vec2(cos(a),-s*sin(a));
      if(body<.5){p.y+=.03;p.y-=.12*sin(act.y)*max(0.,-p.x);}
    }else if(kind==2){
      bool out_=sq((p.x+.1)/.91)+sq(side/.665)>1.;
      if(out_&&p.x>-.15&&side>.3){
        // Flippers row.
        float f=smoothstep(.45,1.2,side);
        swing(p.xz,n.xz,vec2(.42,s*.42),s*(.42*act.x-.1));
        p.y+=-.3*f*cos(act.y)*abs(act.x+.4)+.05;
      }else if(out_&&p.x<-.4&&side>.12){
        swing(p.xz,n.xz,vec2(-.68,s*.24),-s*.34*act.x);
      }else if(p.x>.7){
        swing(p.xz,n.xz,vec2(.7,0.),.16*sin(.5*act.y));
      }
    }else if(kind==3){
      if(side>.2){
        // Two legs at a time, the ones across from each other.
        vec2 hip=p.x>.2?vec2(.52,s*.14):vec2(-.36,s*.14);
        float step_=sin(act.y+(p.x>.2?0.:pi)+(s>0.?0.:pi));
        swing(p.xz,n.xz,hip,s*.42*step_*act.x*smoothstep(.2,.36,side));
        p.y+=.07*max(0.,cos(act.y+(p.x>.2?0.:pi)+(s>0.?0.:pi)))*act.x*smoothstep(.27,.5,side);
      }
      float tail=smoothstep(.5,-1.8,p.x);
      float a=act.x*(.09*sin(act.y-p.x*2.2)*(.6+2.6*tail*tail)+.5*tail*tail*sin(.21*act.y));
      p.z+=a*(.4+tail);
      n.z+=a;
    }else if(kind==4){
      // It grows out of the wood, the limbs after the trunk, and then there is wind in it.
      float late=at.w-1.,leaf=step(-.9,lie.z);
      float up_=smoothstep(.55*late,.55*late+.45,act.z);
      float far=smoothstep(.3,2.3,p.y);
      p*=up_*vec3(.4+.6*up_,1.,.4+.6*up_);
      float gust=sin(1.1*act.y-1.4*p.y+.8*p.x)+.5*sin(2.3*act.y+3.*p.z);
      p.xz+=act.x*far*vec2(.045,.03)*gust*up_;
      p.y+=leaf*act.x*.02*sin(4.1*act.y+17.*p.x+11.*p.z);
      n.xz+=leaf*.6*sin(vec2(4.,5.)*act.y+p.zx*30.);
      // Now and then a leaf lets go. A grain is enough to show it.
      if(leaf>.5&&fract(dice*71.3)>.985&&act.z>=1.){
        float fall=fract(.11*act.y+dice*29.);
        p.y=mix(p.y,.01,smoothstep(.15,.9,fall));
        p.xz+=.5*fall*vec2(.7+.3*sin(5.*fall+dice*50.),.4*sin(9.*fall+dice*90.));
      }
      p.xz+=vec2(-.12,.1);
    }else if(kind==5&&at.w>1.5){
      float k=at.w-2.;
      float f=clamp((p.x-(${bridgeX.toFixed(2)}))/${(nutX - bridgeX).toFixed(2)},0.,1.);
      float on=bell(1.4*(k-1.5-bow.y*5.));
      float loud=bow.w*(.25+.75*on)*(.4+.8*beat(int(k)*3));
      p.z+=.05*loud*sin(pi*f)*sin((47.+9.*k)*clock);
      p.y+=.03*loud*sin(2.*pi*f)*cos((39.+7.*k)*clock);
      return p;
    }
    if(kind==1||kind==2){p.yz=turn(-act.z)*p.yz;n.yz=turn(-act.z)*n.yz;}
    p*=act.w;
    p.xz=turn(pose.z)*p.xz;n.xz=turn(pose.z)*n.xz;
    p+=vec3(pose.x,pose.w,pose.y);
    return p;
  }
  vec3 grain(out vec3 n,out vec4 lie,out float dice){
    ivec2 cell=ivec2(gl_VertexID&${ROW - 1},gl_VertexID/${ROW});
    dice=fract(float(gl_VertexID)*.754877666);
    float e=smoothstep(0.,1.,go.x*1.45-.45*dice);
    vec3 a=vec3(0.),b=vec3(0.),na=vec3(0.,1.,0.),nb=na;
    vec4 la=vec4(0.),lb=la;
    if(e<1.){la=texelFetch(fromLie,cell,0);a=seat(texelFetch(fromAt,cell,0),la,fromKind,fromPose,fromAct,dice,na);}
    if(e>0.){lb=texelFetch(toLie,cell,0);b=seat(texelFetch(toAt,cell,0),lb,toKind,toPose,toAct,dice,nb);}
    vec3 p=mix(a,b,e);
    lie=mix(la,lb,e);n=normalize(mix(na,nb,e));
    float fly=4.*e*(1.-e);
    p.y+=fly*go.y*(.25+fract(dice*7.31));
    vec4 gust=fieldAt(neuralA,field2,8,p.xz*2.+vec2(salt,.3*clock));
    p+=.14*fly*vec3(gust.x,.4*gust.z,gust.y);
    // What lies loose jumps on the beat.
    float hop=go.z*sq(fract(dice*13.7))*(1.-fly);
    p.y+=.085*hop*abs(sin(17.*clock+dice*31.))*(.4+gust.w*gust.w);
    return p;
  }
`;

function grains(w) {
  // Every grain has its own shadow, on the plate or on the bench under it.
  const shadow = scatter(
    w,
    GRAINS,
    /* glsl */ `
    vec3 n;vec4 lie;float dice;
    p=grain(n,lie,dice);
    vec2 on=p.xz-keyWay.xz*(p.y/keyWay.y);
    bool falls=texture(plateMap,on/4.2+.5).g<.5;
    float level=falls?${(table + 0.006).toFixed(3)}:.004;
    float high=p.y-level;
    p=vec3(p.x-keyWay.x*high/keyWay.y,level,p.z-keyWay.z*high/keyWay.y);
    size=.0095*(1.+2.6*min(1.,high));
    alpha=.62/(1.+7.*min(1.,high)*min(1.,high)+2.*high);
  `,
    {
      points: true,
      order: 1,
      glow: false,
      code: alive,
      fragment: 'gl_FragColor=vec4(0.,0.,0.,alpha*smoothstep(1.,.3,dot(st,st)));',
    },
  );
  shadow.material.polygonOffset = true;
  const cloud = scatter(
    w,
    GRAINS,
    /* glsl */ `
    vec3 n;vec4 lie;float dice;
    p=grain(n,lie,dice);
    size=.0066*(.8+.5*fract(dice*5.3));
    vec3 pale=mix(vec3(1.,.86,.62),dye[2],.3);
    vec3 tone=mix(pale,mix(dye[2],dye[1],smoothstep(.25,.7,lie.z)),smoothstep(.05,.45,lie.z)*.85);
    tone=mix(tone,dye[0]*1.3+vec3(.1,.05,.03),smoothstep(.72,1.,lie.z)*.8);
    tone=mix(tone,vec3(1.,.7,.36),.7*sat(-4.*lie.z));
    tone=mix(tone,vec3(.62,.2,.055),sat(-lie.z));
    tone*=.72+.5*fract(dice*91.7);
    float lam=dot(n,keyWay);
    paint=tone*lie.w*(vec3(1.25,1.1,.92)*(.2+.95*sat(lam*.9+.1)));
    // Quartz: here and there one flashes, more of them with the high notes.
    alpha=step(.985,fract(dice*37.+.13*floor(clock*5.+dice*9.)))*(.5+3.*beat(9+int(dice*3.)));
  `,
    {
      points: true,
      order: 2,
      glow: false,
      code: alive,
      fragment: /* glsl */ `
    float r2=dot(st,st);
    if(r2>1.)discard;
    vec3 n=vec3(st.x,-st.y,sqrt(1.-r2));
    float lit=max(0.,dot(n,keyEye));
    vec3 c=paint*(.3+.95*lit)+paint*.16*n.y+vec3(1.,.95,.85)*alpha*smoothstep(.55,.0,r2);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  cloud.material.fragmentShader = 'uniform vec3 keyEye;\n' + cloud.material.fragmentShader;
  cloud.material.transparent = false;
  cloud.material.depthWrite = true;
}

// A bow: a stick that bends towards the hair, the frog, the tip. Its hair runs
// along z at y = 0.
function bow(w) {
  const position = [],
    normal = [],
    uv = [],
    index = [];
  const long = 2.15;
  const tube = (part, points, round = 14) => {
    const from = position.length / 3;
    points.forEach(([x, y, z, rx, ry], j) => {
      for (let i = 0; i <= round; i++) {
        const a = (i / round) * Math.PI * 2;
        position.push(x + rx * Math.cos(a), y + ry * Math.sin(a), z);
        normal.push(Math.cos(a) / rx, Math.sin(a) / ry, 0);
        uv.push(j / points.length, part);
        if (j === points.length - 1 || i === round) continue;
        const k = from + j * (round + 1) + i;
        index.push(k, k + 1, k + round + 1, k + 1, k + round + 2, k + round + 1);
      }
    });
  };
  const box = (part, [x0, x1], [y0, y1], [z0, z1], taper = 1) => {
    const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0),
      from = position.length / 3;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + (y0 + y1) / 2;
      position.push(p.getX(i), y, p.getZ(i) * (y > (y0 + y1) / 2 ? taper : 1) + (z0 + z1) / 2);
      normal.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i));
      uv.push(0.5, part);
    }
    for (const i of g.index.array) index.push(from + i);
  };
  const stick = (z) => 0.205 - 0.125 * (1 - (z / long) ** 2);
  tube(
    0,
    Array.from({ length: 40 }, (_, i) => {
      const z = mix(-long, long + 0.32, i / 39);
      return [0, z > long - 0.1 ? 0.2 : stick(z), z, mix(0.018, 0.027, i / 39), mix(0.018, 0.027, i / 39)];
    }),
  );
  tube(
    1,
    [
      [0, 0, -long + 0.05, 0.042, 0.005],
      [0, 0, long - 0.05, 0.05, 0.005],
    ],
    10,
  );
  box(2, [-0.045, 0.045], [-0.012, 0.18], [long - 0.12, long + 0.2], 0.8);
  box(4, [-0.047, 0.047], [0.05, 0.11], [long + 0.02, long + 0.08]);
  box(3, [-0.048, 0.048], [-0.016, 0.02], [long - 0.15, long - 0.08]);
  tube(3, [
    [0, 0.2, long + 0.32, 0.028, 0.028],
    [0, 0.2, long + 0.44, 0.028, 0.028],
    [0, 0.2, long + 0.46, 0.004, 0.004],
  ]);
  tube(
    0,
    [
      [0, 0.2, -long + 0.02, 0.02, 0.022],
      [0, 0.12, -long - 0.03, 0.024, 0.09],
      [0, 0.07, -long - 0.09, 0.02, 0.09],
      [0, 0.03, -long - 0.14, 0.004, 0.05],
    ],
    12,
  );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const [top] = stringAt(1.5, 0.08);
  batch(
    w,
    g,
    1,
    /* glsl */ `
    // It comes from the right of the player and rests on the strings.
    float in_=smoothstep(0.,1.,bow.z);
    p=position;
    p.z+=bow.x+(1.-in_)*4.5;
    p.yz=turn(bow.y)*p.yz;
    facing=normalize(normal);facing.yz=turn(bow.y)*facing.yz;
    p+=vec3(.1,${(top + 0.012).toFixed(3)}+(1.-in_)*1.4,0.);
    if(bow.z<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: 'uniform vec4 bow;varying vec3 facing;',
      fragmentCode: 'varying vec3 facing;' + varnish,
      fragment: /* glsl */ `
    int part=int(st.y+.5);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 base=vec3(.24,.055,.018);float gloss=.09;
    if(part==1){base=vec3(.86,.8,.68)*(.75+.35*noise(vec2(at.x*900.,at.z*2.)));gloss=.02;}
    if(part==2){base=vec3(.018,.015,.016);gloss=.12;}
    if(part==3){base=vec3(.55,.56,.6);gloss=.7;}
    if(part==4){base=mix(vec3(.75,.85,.8),vec3(.9,.7,.85),noise(at.yz*30.));gloss=.25;}
    vec3 c=base*(vec3(1.25,1.1,.92)*sat(dot(n,keyWay)*.8+.2)+.08+dye[0]*.1);
    c+=room(reflect(-v,n))*(gloss+.5*pow(1.-sat(dot(n,v)),4.));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}
