// A flower that opens for ever, until its petals turn out to be a face. It
// wakes, sings, and in its mouth the next flower is already in bud.
import { gradual } from '../gradual.js';
import * as T from 'three';
import { studio, backdrop, stageGLSL } from './stage.js';
import { omens } from './dream.js';
import { onGlass } from './subject.js';
import { rosette } from './encounters.js';
import { shader, uniform, noCull } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { eyeAt, eyeDepth, face, flower, inner, people, petals, relief, stride } from './vault-face.js';

// Two hues at a time: pale and deep of the skin, pale and deep of the mane.
const pairs = [
  [0xffc9a0, 0xe0583c, 0x7a5be0, 0x24104f],
  [0xffe2a4, 0xe08a22, 0xd23a5e, 0x4a0a24],
  [0xffc4d6, 0xd8447e, 0x2f8fb0, 0x062c48],
  [0xd9ccff, 0x8a63dc, 0xf08a3c, 0x5a1c08],
  [0xffe9c8, 0xd98a62, 0x2f9a78, 0x06332e],
];
const H = 6 * Math.tan((41 * TAU) / 720);
const ease = (k) => k * k * k * (k * (6 * k - 15) + 10);

export const vault = gradual(function* (models, seed) {
  const w = studio(models, seed, 'vault', { bloom: 0.09, exposure: 0.98 });
  const v = w.design,
    { rng } = w,
    u = w.uniforms;
  const first = Math.floor(
    clamp(0.5 + 0.33 * v[10] + 0.27 * v[5] + 0.29 * (rng() - 0.5), 0, 0.9999) * pairs.length,
  );
  const { sectors, hand } = rosette(v);
  w.palette([pairs[first][0], pairs[first][1], pairs[first][2]]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const omen = omens(w, { rest: 36, first: 14, rise: 1, hold: 8, fall: 1 });

  const petal = petalMesh(),
    ball = new T.SphereGeometry(1, 28, 20),
    mould = maskMesh();
  let count = 0;
  const head = () => {
    const own = {
      inks: uniform(pairs[0].map((c) => new T.Color(c))),
      place: uniform(new T.Matrix4()),
      gaze: uniform(new T.Vector4(0, 0, 1, 1)),
      dim: uniform(1),
      mould: uniform(new T.Vector2()),
    };
    const uniforms = { ...u, ...own };
    const g = new T.InstancedBufferGeometry();
    g.index = petal.index;
    g.setAttribute('position', petal.attributes.position);
    const rows = new T.InstancedInterleavedBuffer(new Float32Array(petals * stride), stride);
    rows.setUsage(T.DynamicDrawUsage);
    ['foot', 'way', 'face', 'form'].forEach((name, i) =>
      g.setAttribute(name, new T.InterleavedBufferAttribute(rows, 4, 4 * i)),
    );
    g.instanceCount = petals;
    const mesh = noCull(
      g,
      shader(uniforms, petalVertex, petalFragment, { side: T.DoubleSide, forceSinglePass: true }),
      2,
    );
    const beads = new T.InstancedBufferGeometry();
    beads.index = ball.index;
    beads.setAttribute('position', ball.attributes.position);
    const spots = new T.InstancedBufferAttribute(new Float32Array(16), 4).setUsage(T.DynamicDrawUsage);
    beads.setAttribute('foot', spots);
    beads.instanceCount = 3;
    const eyes = noCull(
      beads,
      shader(uniforms, beadVertex, beadFragment, { side: T.DoubleSide, forceSinglePass: true }),
      1,
    );
    // What shows between the petals of the skin is more of the same.
    const under = noCull(mould, shader(uniforms, underVertex, underFragment), 1);
    w.scene.add(mesh, eyes, under);
    return {
      own,
      rows,
      spots,
      mesh,
      eyes,
      under,
      plan: new Int16Array(petals),
      ranks: new Float32Array(petals),
    };
  };
  const heads = [head()];
  yield;
  heads.push(head());
  yield;
  const show = (one, on) => (one.mesh.visible = one.eyes.visible = one.under.visible = on);
  const reset = (one, age) => {
    const pair = pairs[(first + 2 * count) % pairs.length];
    one.who = people[(sectors + count) % people.length];
    count++;
    one.own.inks.value.forEach((c, i) => c.set(pair[i]));
    one.age = age;
    one.phase = 300 + 97 * rng();
    one.speed = 1;
    one.made = 0;
    one.before = 0;
    one.lid = one.mouth = 0;
    one.brow = one.smile = 0;
    one.open = 1;
    one.fixed = false;
    one.tall = 0;
    one.look = [0, 0];
    return one;
  };
  let now = reset(heads[0], 3.2),
    next = heads[1];
  show(next, false);
  yield;
  let dive = 0,
    dived = 0,
    burst = -1,
    blink = 9,
    breath = 0,
    beatAge = 9;
  // While a flower turns into a face every petal goes to the nearest free place.
  const scratch = new Float32Array(petals * stride),
    mask = new Float32Array(petals * stride);
  const assign = (one) => {
    flower(scratch, one.ranks, { phase: one.phase, open: 1, hand, flutter: 0 });
    const many = face(mask, one.who, { lid: 0, mouth: 0, brow: 0, smile: 0 });
    one.many = many;
    one.plan.fill(-1);
    const free = [];
    for (let i = 0; i < petals; i++) if (one.ranks[i] < inner) free.push(i);
    free.sort((a, b) => one.ranks[b] - one.ranks[a]);
    const slots = Array.from({ length: many }, (_, k) => k);
    const far = (k) => Math.hypot(mask[k * stride], mask[k * stride + 1]);
    slots.sort((a, b) => far(b) - far(a));
    for (const k of slots) {
      let best = -1,
        least = 99;
      const x = mask[k * stride],
        y = mask[k * stride + 1];
      for (const i of free) {
        const d = (scratch[i * stride] * 1.25 - x) ** 2 + (scratch[i * stride + 1] * 1.25 - y) ** 2;
        if (d < least) {
          least = d;
          best = i;
        }
      }
      one.plan[best] = k;
      free.splice(free.indexOf(best), 1);
    }
    // Those that are left over hide behind the face.
    for (const i of free) one.plan[i] = -2;
    one.fixed = true;
  };

  const loose = Array.from({ length: 36 }, () => ({ age: 99 }));
  let turn = 0;
  const live = still ? 0.45 : 1;
  w.simulations.push((dt, air) => {
    const { response, drive, mid } = w.meter;
    const beat = air.justBeat && beatAge > 0.26;
    beatAge = beat ? 0 : beatAge + dt;
    dived = dive;
    now.before = now.age;
    now.age += dt;
    blink += dt;
    if (blink > 3.1 + 2 * Math.sin(5 * now.age) && now.made > 0.98) blink = 0;
    // The flower opens, holds still, and is a face.
    const calm = now.age > 7 ? 0 : 1;
    now.speed += (calm - now.speed) * -Math.expm1(-3 * dt);
    now.phase += dt * live * now.speed * (3.4 + 3.4 * drive + 2.4 * response.punch[0]);
    if (now.age > 7.6 && !now.fixed) assign(now);
    if (now.fixed) now.made = Math.min(1, now.made + dt / 2.6);
    const up = now.age > 11.4;
    // It sings what it hears.
    const voice = clamp(1.25 * mid + 0.7 * response.punch[1] + 0.25 * response.punch[0] - 0.28);
    let lid = up ? 1 : 0,
      mouth = up ? 0.08 + 0.78 * voice : 0.02 + 0.05 * Math.sin(1.7 * now.age),
      brow = up ? 0.5 * voice + 0.25 * response.punch[2] : 0,
      smile = up ? 0.65 * (1 - voice) : 0.3;
    // The rare event is a sneeze.
    const { x: shown, y: since } = omen.value;
    if (!still && burst < 0 && shown > 0 && since < 0.3 && now.age > 13 && !dive) burst = 0;
    if (burst >= 0) {
      burst += dt;
      if (burst < 1.7) {
        const a = smooth(0, 1.6, burst);
        lid = 1 - 0.95 * a;
        now.squint = a;
        mouth = a * (0.55 + 0.45 * Math.sin(5.5 * burst) ** 2);
        brow = a;
        smile = 0;
      } else {
        now.squint *= Math.exp(-8 * dt);
        lid = 1;
        brow = 1;
        mouth = burst > 6 ? 0.45 : 0.1;
      }
      if (burst > 9.2) burst = -1;
    } else now.squint = 0;
    // On a strong note it opens wide, and there is the next one.
    const ready = now.age > (still ? 34 : 26);
    if (!dive && burst < 0 && ready && (response.punch[0] > 0.5 || beat || now.age > 33)) {
      dive = 1e-4;
      reset(next, 0);
      next.open = 0;
    }
    if (dive) {
      dive += dt / (still ? 9 : 6.4);
      lid = 1;
      mouth = 1.12;
      brow = 0.9;
      smile = 0;
      next.phase += dt * 3.4;
      next.open = smooth(0.4, 0.95, dive);
      if (dive >= 1) {
        [now, next] = [next, now];
        show(next, false);
        now.open = 1;
        now.age = now.before = 1.6;
        dive = dived = 0;
      }
    }
    now.lid += (lid - now.lid) * -Math.expm1(-(up ? 4 : 2.2) * dt);
    now.mouth += (mouth - now.mouth) * -Math.expm1(-(dive ? 3.2 : 13) * dt);
    now.brow += (brow - now.brow) * -Math.expm1(-7 * dt);
    now.smile += (smile - now.smile) * -Math.expm1(-3 * dt);
    breath += dt * (1 + drive);
    // Notes leave the mouth as petals.
    for (const one of loose) one.age += dt;
    if (beat && up && now.mouth > 0.2 && burst < 0 && !dive)
      for (let k = 0; k < 2; k++) {
        const one = loose[turn++ % loose.length];
        Object.assign(one, {
          age: 0,
          a: TAU * rng(),
          fast: 0.6 + 0.6 * rng(),
          spin: 2 + 3 * rng(),
          b: rng(),
        });
      }
  });

  const turnTo = new T.Matrix4(),
    grow = new T.Matrix4(),
    angles = new T.Euler();
  const lay = (one, t) => {
    const out = one.rows.array;
    flower(out, one.ranks, { phase: one.phase, open: one.open, hand, flutter: live });
    const wink = blink < 0.26 ? Math.sin((Math.PI * blink) / 0.26) : 0;
    const spray = one === now && burst > 1.7 ? smooth(1.7, 2.5, burst) * (1 - smooth(5.4, 8.6, burst)) : 0;
    if (one.fixed) {
      face(mask, one.who, {
        lid: one.lid * (1 - wink),
        squint: one.squint,
        mouth: one.mouth,
        brow: one.brow + 0.06 * Math.sin(t),
        smile: one.smile,
        puff: 0.35 * one.mouth * (1 - one.smile),
      });
      for (let i = 0; i < petals; i++) {
        const k = one.plan[i];
        if (k === -1) continue;
        const lag = 0.45 * ((i * 0.61803) % 1),
          q = ease(clamp((one.made * 1.45 - lag) / 1));
        const a = i * stride;
        if (k === -2) {
          out[a + 2] -= 0.35 * q;
          out[a + 3] *= 1 - q;
          continue;
        }
        const b = k * stride,
          hop = 0.55 * Math.sin(Math.PI * q);
        for (let j = 0; j < stride; j++) out[a + j] = mix(out[a + j], mask[b + j], q);
        out[a + 2] += hop * 0.5;
      }
    }
    if (spray > 0)
      for (let i = 0; i < petals; i++) {
        const a = i * stride,
          r1 = (i * 0.61803) % 1,
          r2 = (i * 0.75488) % 1;
        const go = ease(clamp(spray * 1.3 - 0.3 * r1)),
          x = out[a],
          y = out[a + 1],
          l = Math.hypot(x, y) + 0.05;
        const swirl = 2.2 * go * (r1 - 0.2);
        const far = go * (0.35 + 1.05 * r1);
        const nx = x + (far * x) / l,
          ny = y + (far * y) / l;
        out[a] = nx * Math.cos(swirl) - ny * Math.sin(swirl);
        out[a + 1] = nx * Math.sin(swirl) + ny * Math.cos(swirl) + 0.2 * go * Math.sin(1.3 * t + 9 * r2);
        out[a + 2] += go * (0.9 * r2 - 0.9);
        // Timed from the sneeze, so a long show does not make them spin faster.
        const roll = go * (4 * r2 + 0.8 * (burst - 1.7) * (0.4 + r1));
        for (const at of [a + 4, a + 8]) {
          const c = Math.cos(roll),
            s = Math.sin(roll),
            p = out[at],
            z = out[at + 2];
          out[at] = c * p + s * z;
          out[at + 2] = c * z - s * p;
        }
      }
    one.rows.needsUpdate = true;
    // Eyes, and the dark of the mouth.
    const there = one.fixed ? ease(clamp(one.made * 1.8 - 0.8)) : 0,
      { x, y, r } = eyeAt,
      big = r * one.who.eye * there;
    one.spots.array.set([-x, y, eyeDepth(), big, x, y, eyeDepth(), big]);
    one.spots.array.set(
      [0, -0.31 - 0.06 * one.mouth, 0.505, (0.012 + 0.1 * one.mouth) * there * (1 - spray)],
      8,
    );
    one.own.mould.value.set(there * (1 - smooth(0, 0.15, spray)), one.mouth);
    one.spots.needsUpdate = true;
    one.own.gaze.value.set(one.look[0], one.look[1], 1, one.mouth);
  };

  w.updates.push((_, fraction) => {
    const t = w.time,
      fit = Math.min(1, w.camera.aspect / 1.25);
    const { pose } = w.movement;
    const size = 1.13 * fit * H;
    const k = dive ? mix(Math.min(dived, dive), dive, fraction) : 0,
      q = k * k * (3 - 2 * k),
      small = 0.075;
    const zoom = Math.exp(-Math.log(small) * q);
    now.look[0] = 0.42 * Math.sin(0.37 * t) * Math.cos(0.13 * t + v[6]);
    now.look[1] = 0.2 * Math.sin(0.29 * t + v[7]);
    lay(now, t);
    // The mouth stays where it is on the way in, then comes to the middle.
    const my = -0.31 - 0.45 * 0.13 * now.mouth,
      mz = 0.52,
      gone = smooth(0, 0.5, k);
    const nod = live * (1 - gone);
    const awake = smooth(11, 12.5, now.age);
    angles.set(
      nod * (0.1 * Math.sin(0.43 * t) - 0.12 * now.mouth * awake + 0.06 * pose[5]),
      nod * (0.24 * Math.sin(0.31 * t + v[4]) + 0.08 * pose[4]) * mix(0.5, 1, awake),
      nod * (0.09 * Math.sin(0.53 * t) * awake + 0.03 * Math.sin(breath)),
    );
    const lean =
      1 + 0.03 * Math.sin(0.23 * t) * live + 0.05 * smooth(1.2, 1.7, burst) - 0.05 * smooth(0, 1.2, burst);
    turnTo.makeRotationFromEuler(angles);
    const s = size * zoom * lean;
    now.own.place.value
      .makeTranslation(0, mix(0.02 * H, 0, gone), -mz * s * gone)
      .multiply(grow.makeScale(s, s, s))
      .multiply(turnTo)
      .multiply(grow.makeTranslation(0, -my * gone, 0));
    now.own.dim.value = 1 - 0.75 * smooth(0.45, 0.95, k);
    show(now, true);
    if (dive) {
      show(next, true);
      next.look[0] = next.look[1] = 0;
      lay(next, t);
      const n = size * mix(small * zoom, 1, smooth(0.9, 1, k)) * mix(0.8, 1, smooth(0, 0.5, k));
      next.own.place.value.copy(now.own.place.value).multiply(grow.makeTranslation(0, my, mz + 0.02));
      const e = next.own.place.value.elements,
        [x, y, z] = [e[12], e[13], e[14]];
      next.own.place.value
        .makeTranslation(x * (1 - gone), mix(y, 0.02 * H * smooth(0.9, 1, k), gone), z)
        .multiply(grow.makeScale(n, n, n));
      next.own.dim.value = smooth(0.02, 0.3, k);
    }
    drifting(t, size);
    w.view([0, 0, 6], [0, 0, 0], 41, 0);
  });

  // The loose petals use the shape and the colors of the ones that stay.
  const own = {
    inks: heads[0].own.inks,
    place: uniform(new T.Matrix4()),
    gaze: heads[0].own.gaze,
    dim: uniform(1),
    mould: uniform(new T.Vector2()),
  };
  const g = new T.InstancedBufferGeometry();
  g.index = petal.index;
  g.setAttribute('position', petal.attributes.position);
  const flying = new T.InstancedInterleavedBuffer(new Float32Array(loose.length * stride), stride).setUsage(
    T.DynamicDrawUsage,
  );
  ['foot', 'way', 'face', 'form'].forEach((name, i) =>
    g.setAttribute(name, new T.InterleavedBufferAttribute(flying, 4, 4 * i)),
  );
  g.instanceCount = loose.length;
  const song = noCull(
    g,
    shader({ ...u, ...own }, petalVertex, petalFragment, { side: T.DoubleSide, forceSinglePass: true }),
    3,
  );
  w.scene.add(song);
  const drifting = (t, size) => {
    song.material.uniforms.inks.value = now.own.inks.value;
    own.place.value.copy(now.own.place.value);
    let any = false;
    loose.forEach((one, i) => {
      const on = one.age < 4.5 && !dive;
      any ||= on;
      const a = one.age * one.fast,
        long = on ? 0.11 * smooth(0, 0.3, one.age) * (1 - smooth(3, 4.5, one.age)) : 0;
      const roll = one.spin * one.age + 6 * one.b,
        c = Math.cos(roll),
        s = Math.sin(roll);
      const x = Math.cos(one.a) * 0.42 * a + 0.09 * Math.sin(2 * one.age + one.a),
        y = -0.33 + 0.3 * a * (0.3 + 0.7 * one.b) + 0.1 * a * Math.sin(one.a);
      flying.array.set(
        [
          on ? x : 0,
          on ? y : 0,
          0.5 + 0.55 * a,
          long,
          c,
          s * 0.8,
          0.6 * s,
          long * 0.5,
          -s,
          c * 0.8,
          0.6 * c,
          0.5,
          0.9,
          0,
          0.3,
          i & 1 ? 1.35 : 0.9,
        ],
        i * stride,
      );
    });
    song.visible = any;
    flying.needsUpdate = true;
  };

  backdrop(
    w,
    /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      vec4 slow=fieldAt(neuralA,field1,16,xy*1.7+.11*swift);
      float r=length(xy);
      vec3 c=mix(dye[1],dye[2],.5+.5*slow.x)*(.05+.05*bell(r*.9)*(1.+lightLevel.x));
      return c+vec3(.004,.003,.009);
    }
  `,
  );
  w.hero = () => (dive ? null : onGlass(w, 0, 0.02, 0.72 * 1.2 * Math.min(1, w.camera.aspect / 1.25), 0));
  return w;
});

// The relief as one thin sheet, with room for the mouth.
function maskMesh() {
  const rings = new T.RingGeometry(0.001, 1, 56, 22),
    at = rings.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = 0.58 * at.getX(i),
      y = 0.7 * at.getY(i) - 0.01;
    at.setXYZ(i, x, y, relief(x, y) - 0.085);
  }
  rings.computeVertexNormals();
  return rings;
}

function petalMesh() {
  const g = new T.PlaneGeometry(2, 1, 8, 22);
  g.translate(0, 0.5, 0);
  // More rows toward the tip, where the outline turns.
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, 1 - (1 - at.getY(i)) ** 2.4);
  return g;
}

const common = /* glsl */ `
${stageGLSL}
uniform mat4 place;
uniform vec3 inks[4];
uniform vec4 gaze;
uniform float dim;
uniform vec2 mould;
varying vec3 at,vN;
// Soft daylight from the upper left, the second color from below.
vec3 lit(vec3 n,vec3 v,vec3 base,float open,float thin){
  const vec3 key=normalize(vec3(-.52,.66,.6)),rim=normalize(vec3(.8,.25,-.35));
  float kd=dot(n,key);
  vec3 c=base*(vec3(1.34,1.2,1.02)*1.42*sat(kd*.92+.08)+mix(inks[2]*.5,vec3(.5,.56,.72),.5+.5*n.y)*.42)*mix(.24,1.,open);
  c+=base*sqrt(base+.003)*thin*.5*sat(.5-.6*kd)*open;
  float edge=pow(1.-sat(dot(n,v)),3.);
  c+=mix(base,vec3(1.),.45)*edge*(.18+.9*sat(dot(n,rim)))*open;
  vec3 h=normalize(key+v);
  c+=vec3(1.,.95,.9)*.09*pow(sat(dot(n,h)),14.)*open;
  return c;
}
`;
const petalVertex = /* glsl */ `
${common}
attribute vec4 foot,way,face,form;
varying vec2 leaf;
varying vec4 tint;
varying float hollow;
void main(){
  float id=float(gl_InstanceID);
  float s=position.x,k=position.y;
  vec3 d=normalize(way.xyz),n=normalize(face.xyz-d*dot(face.xyz,d)),b=cross(n,d);
  float a=form.x*k,tall=foot.w;
  // An arc of the given curl, a leaf-shaped width, a cup across it.
  vec2 arc=abs(form.x)<.01?vec2(k,0.):vec2(sin(a),1.-cos(a))/form.x;
  vec3 up=n*cos(a)-d*sin(a),on=d*cos(a)+n*sin(a);
  float e=mix(.3,.95,form.z),f=.62,top=f/(f+e);
  float wide=pow(max(k,1e-4),f)*pow(max(1.-k,0.),e)/(pow(top,f)*pow(1.-top,e));
  wide=max(wide,.012);
  vec4 A1=texelFetch(neuralA,fieldCell(field1,gl_InstanceID&2047),0);
  float frill=.035*sin(9.*k+6.*A1.x+2.*s)*abs(s)*s*form.z*2.;
  vec3 p=foot.xyz+tall*(d*arc.x+n*arc.y)+b*(s*wide*way.w+form.y*4.*k*(1.-k))+up*(face.w*s*s*wide*way.w+frill*way.w);
  vec3 N=normalize(up-b*2.*face.w*s*wide);
  // The head throws its shadow on the mane.
  hollow=mould.x*smoothstep(1.02,.6,length((p.xy-vec2(-.03,.05))*vec2(1.,.86)))*smoothstep(.3,.05,p.z);
  p=(place*vec4(p,1.)).xyz;
  vN=normalize(mat3(place)*N);
  at=p;
  leaf=vec2(s,k);
  tint=vec4(form.w,fract(id*.61803),A1.yz);
  if(tall<=0.)p=vec3(0.,0.,-1e4);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const petalFragment = /* glsl */ `
${common}
varying vec2 leaf;
varying vec4 tint;
varying float hollow;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dot(n,v)<0.)n=-n;
  float s=leaf.x,k=leaf.y;
  // Color: below 1 the skin, above it the second hue, dark at 2.
  float hue=tint.x;
  vec3 pale=inks[0],deep=inks[1];
  vec3 base=mix(deep,pale,sat(.18+.9*hue)*mix(.55,1.,smoothstep(.0,.8,k)));
  vec3 other=mix(inks[2],inks[3],sat((hue-1.25)*1.35));
  other=mix(other*.55,mix(other,vec3(1.,.93,.9),.16),smoothstep(.05,.95,k));
  base=mix(base,other,smoothstep(.97,1.05,hue));
  // Veins run from the foot to the rim. The learned field mottles them.
  float fan=s*(3.2+1.2*k),foot=fwidth(fan);
  float vein=pow(abs(cos(pi*fan)),12.)*sat(1.2-2.5*foot);
  vec4 grainy=fieldAt(neuralB,field2,8,vec2(3.*s+31.*tint.y,5.*k));
  vec4 sheen=fieldAt(neuralA,field3,8,vec2(at.xy*.8+.15*swift));
  base*=1.-.16*vein*(1.-k)+.05*grainy.x;
  base=mix(base,base*base*1.4,.24*smoothstep(.55,1.,abs(s))*(1.-k));
  // What lies deep between the others is dark.
  float open=smoothstep(-.12,.62,k)*(1.-.2*bell(s*4.)*(1.-k));
  vec3 c=lit(n,v,base,open,.9);
  float seat=atan(at.y,at.x)/tau;
  vec3 note=chordAt(min(1.,.24*length(at.xy)),seat);
  float song=sat(dot(max(note,0.),vec3(.6)));
  c+=base*(.3*song+.12*sheen.x*lightLevel.y)*smoothstep(.3,1.,k);
  c*=dim*(1.-.72*hollow)*mix(1.,.62,smoothstep(1.6,4.6,length(at.xy)));
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}
`;
const underVertex = /* glsl */ `
${common}
varying float deep;
void main(){
  vec3 p=position;
  float jaw=.13*mould.y;
  p.y-=jaw*smoothstep(-.26,-.36,p.y);
  // The mouth is a hollow, the eyes lie in one.
  float m=exp(-sq(p.x/.1)-sq((p.y+.31+.5*jaw)/(.03+.09*mould.y)));
  float e=exp(-sq((abs(p.x)-${eyeAt.x})/.09)-sq((p.y-${eyeAt.y})/.075));
  p.z-=.2*m+.16*e;
  deep=max(m,e);
  p.z=mix(-.6,p.z,mould.x);
  p=(place*vec4(p,1.)).xyz;
  at=p;
  vN=normalize(mat3(place)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const underFragment = /* glsl */ `
${common}
varying float deep;
void main(){
  if(mould.x<.05)discard;
  vec3 base=mix(inks[1],inks[0],.45);
  gl_FragColor=vec4(lit(normalize(vN),normalize(cameraPosition-at),base,.5*(1.-.7*deep),.4)*dim,1.);
}
`;
const beadVertex = /* glsl */ `
${common}
attribute vec4 foot;
varying vec3 local;
varying float dark;
void main(){
  local=position;
  dark=float(gl_InstanceID==2);
  vec3 p=foot.xyz+position*foot.w*(dark>.5?vec3(.115/max(foot.w,.03),1.,.1):vec3(1.));
  p=(place*vec4(p,1.)).xyz;
  vN=normalize(mat3(place)*position);
  at=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const beadFragment = /* glsl */ `
${common}
varying vec3 local;
varying float dark;
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN);
  if(dark>.5){gl_FragColor=vec4(inks[3]*.05*dim,1.);return;}
  // The iris is a small flower of the second color.
  vec3 g=normalize(vec3(gaze.xy,1.)),l=normalize(local);
  float r=acos(clamp(dot(l,g),-1.,1.));
  vec3 a=normalize(cross(vec3(0.,1.,0.),g)),b=cross(g,a);
  float t=atan(dot(l,b),dot(l,a));
  float ray=.5+.5*cos(t*14.+3.*sin(t*3.));
  float edge=.86+.02*ray;
  vec3 white=vec3(.95,.88,.8);
  vec3 iris=mix(inks[3]*1.5,mix(inks[2],vec3(1.,.9,.7),.25),ray*smoothstep(.84,.45,r));
  iris*=mix(.25,1.2,smoothstep(edge,edge-.24,r));
  float pupil=.46+.05*lightLevel.x;
  iris=mix(vec3(.008,.004,.012),iris,smoothstep(pupil,pupil+.035,r));
  vec3 c=mix(iris,white,smoothstep(edge-.02,edge+.03,r));
  c*=.42+.75*sat(dot(n,normalize(vec3(-.52,.66,.6)))*.7+.35);
  c*=smoothstep(1.05,.45,abs(local.y))*.55+.45;
  vec3 h=reflect(-v,n);
  c+=vec3(1.,.98,.94)*2.*smoothstep(.95,.975,dot(h,normalize(vec3(-.5,.62,.62))));
  c+=inks[0]*.35*smoothstep(.9,.96,dot(h,normalize(vec3(.5,-.4,.8))));
  gl_FragColor=vec4(c*dim,1.);
}
`;
