// The page of tools/contact-stage.mjs: a QA stage, never part of a release.
import * as T from 'three';
import { Patterns } from '../src/patterns.js';
import { Contact, contactGLSL } from '../src/radio/contact.js';

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const nets = {};
for (const [kind, data] of Object.entries(CONTACT_MODELS)) nets['contact-' + kind] = new Patterns(bytes(data));
const g = 14; // world units a second squared
const up = new T.Vector3(0, 1, 0);

const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight, false);
document.body.append(renderer.domElement);
const camera = new T.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
const sun = [-0.45, 0.8, 0.4];

// Floor and water: their shape at a contact is all touched() of contactGLSL.
function surface(uniforms, color, water, shadows) {
  uniforms.now = { value: 0 };
  uniforms.shadows = { value: shadows };
  const geometry = new T.PlaneGeometry(40, 24, 640, 384).rotateX(-Math.PI / 2);
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `${contactGLSL}
      uniform float now;
      varying vec3 at;
      varying float glow;
      void main(){
        vec3 p=position;
        vec3 h=touched(p,now);
        p.y+=h.x+h.y;
        glow=h.z;
        at=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec4 shadows[8];
      varying vec3 at;
      varying float glow;
      void main(){
        vec3 n=normalize(cross(dFdx(at),dFdy(at)));
        vec3 sun=normalize(vec3(${sun}));
        float lit=.25+.75*max(0.,dot(n,sun));
        float grid=${water ? '1.' : '1.-.18*step(.96,max(fract(at.x),fract(at.z)))'};
        for(int i=0;i<8;i++){
          vec4 s=shadows[i];
          if(s.w<=0.) continue;
          float high=max(0.,s.y);
          lit*=1.-.65/(1.+high*high)*exp(-dot(at.xz-s.xz,at.xz-s.xz)/(s.w*s.w*(2.+.8*high)));
        }
        vec3 c=vec3(${color})*lit*grid+vec3(.5,.3,.12)*glow*.5;
        ${water ? 'vec3 e=normalize(cameraPosition-at); c+=.6*pow(max(0.,dot(reflect(-sun,n),e)),60.)+.25*pow(1.-max(0.,dot(n,e)),3.);' : ''}
        gl_FragColor=vec4(c,1.);
      }`,
  });
  return new T.Mesh(geometry, material);
}

function solid(scene, geometry, color) {
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.6 }));
  scene.add(mesh);
  return mesh;
}

function stage(water) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x151a26);
  scene.add(new T.HemisphereLight(0xaabbff, 0x332211, 1.1));
  const light = new T.DirectionalLight(0xffe6c8, 2.2);
  light.position.set(...sun);
  scene.add(light);
  const uniforms = {},
    touch = new Contact({ nets }, window.seed, uniforms),
    shadows = Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0));
  scene.add(surface(uniforms, water ? '.05,.2,.3' : '.34,.3,.28', water, shadows));
  return { scene, touch, uniforms, shadows };
}

const offsets = (e, age) => e.at(age, new Float64Array(6));
// How far the surface has moved at a place, so that what rests there rides it.
function ride(s, x, z, t) {
  const h = s.touch.touched(x, 0, z, t, [0, 0, 0]);
  return h[0] + h[1];
}
// A thing thrown or dropped from out of the picture, onto y = 0, and what the
// knock network says happens next.
function faller(s, { id, size, from, speed, at, start, turn }) {
  const half = size / 2,
    high = from - half,
    fall = Math.sqrt((2 * high) / g),
    hit = start + fall;
  const way = new T.Vector3(speed, 0, 0).normalize();
  if (!speed) way.set(1, 0, 0);
  const side = new T.Vector3().crossVectors(up, way);
  const vn = Math.sqrt((2 * high) / size),
    vt = Math.abs(speed) / Math.sqrt(g * size);
  const e = s.touch.knock(id, { vn, vt, tilt: 0.3, spin: 0.6, size, g });
  // Known before the contact, so that it arrives in the pose it lands in.
  const first = offsets(e, 0);
  const spun = new T.Quaternion(),
    pose = e.turn(first, way, new T.Quaternion()),
    spin = new T.Vector3(...turn).normalize();
  const mesh = solid(s.scene, new T.BoxGeometry(size, size, size), 0xd9a46a);
  let marked = false;
  const thing = (t) => {
    const age = t - hit;
    mesh.visible = t >= start;
    if (age < 0) {
      const k = Math.max(0, t - start) / fall;
      mesh.position.set(at[0] + speed * age, half + first[2] + high * (1 - k * k), at[1]);
      // It arrives turning as fast as the spin it was asked with, so that the
      // strike does not stop a top dead.
      spun.setFromAxisAngle(spin, age * 0.6 * Math.sqrt(g / size));
      mesh.quaternion.copy(spun).multiply(pose);
    } else {
      if (!marked) {
        marked = true;
        // The faster and larger the thing, the deeper the floor gives.
        s.touch.mark([at[0], 0, at[1]], 0.035 * vn * size, size, e, 5 * size, hit);
      }
      const o = offsets(e, age);
      mesh.position.set(at[0], half + o[2], at[1]).addScaledVector(way, o[0]).addScaledVector(side, o[1]);
      e.turn(o, way, mesh.quaternion);
      mesh.position.y += ride(s, mesh.position.x, mesh.position.z, t);
    }
    return [mesh.position.x, mesh.position.y - half, mesh.position.z, mesh.visible ? half : 0];
  };
  thing.hit = [id, hit, [at[0], half, at[1]]];
  return thing;
}

function drops() {
  const s = stage(false);
  const things = [
    faller(s, { id: 'small', size: 0.6, from: 7, speed: 0, at: [-3.2, 0.5], start: 0.1, turn: [1, 0, 0.4] }),
    faller(s, { id: 'large', size: 1.7, from: 9, speed: 0, at: [0, -0.5], start: 0.5, turn: [0.3, 0, 1] }),
    faller(s, { id: 'thrown', size: 0.9, from: 7.5, speed: -3, at: [4.2, 1.6], start: 0.9, turn: [0, 0.2, 1] }),
  ];
  const hits = things.map((thing) => thing.hit);
  return { s, things, hits, eye: [0, 3.6, 13], look: [0, 1, 0], name: 'falling solids', span: [0.6, 4.4] };
}

// Water: a ball goes in and sinks out of sight. No recording here is of water:
// the course of its rings is the knock network's, slowed down.
function water() {
  const s = stage(true);
  const ball = solid(s.scene, new T.SphereGeometry(0.55, 32, 16), 0xd96a5a);
  const hits = [
    { at: [-1.2, 0.3], from: 7, start: 0.1, size: 1.1 },
    { at: [2.2, -0.8], from: 6, start: 1.1, size: 0.7 },
  ];
  const things = hits.map((h, i) => {
    const mesh = i ? solid(s.scene, new T.SphereGeometry(0.35, 32, 16), 0x6ad9a0) : ball;
    const fall = Math.sqrt((2 * h.from) / g),
      vn = Math.sqrt((2 * h.from) / h.size);
    const e = s.touch.knock('water' + i, { vn, vt: 0, tilt: 0.2, spin: 0, size: h.size, g, slow: 1.5 });
    let marked = false;
    return (t) => {
      const age = t - h.start - fall;
      mesh.visible = t >= h.start;
      // In the water it goes on as fast as it struck, loses that speed, and
      // sinks on below the surface. Staging, not recorded.
      const into = (2 * h.from) / fall;
      const y =
        age < 0
          ? h.from * (1 - ((t - h.start) / fall) ** 2)
          : -1.6 * (1 - Math.exp((-age * into) / 1.6)) - 0.3 * age;
      mesh.position.set(h.at[0], y, h.at[1]);
      if (age >= 0 && !marked) {
        marked = true;
        s.touch.mark([h.at[0], 0, h.at[1]], 0.09 * vn * h.size, h.size, e, 3, h.start + fall);
      }
      return [h.at[0], Math.max(0, y), h.at[1], mesh.visible && y > 0 ? 0.5 : 0];
    };
  });
  const splashes = hits.map((h, i) => ['water' + i, h.start + Math.sqrt((2 * h.from) / g), [h.at[0], 0.3, h.at[1]]]);
  return { s, things, hits: splashes, eye: [0, 3.8, 10], look: [0, 0.4, 0], name: 'into water', span: [0.6, 3.8] };
}

// Two blocks meeting. clear() says when. Each leaves with its share of the
// closing speed, the lighter one with more (an equation on the masses, not a
// network), and the knock network gives the course of what follows: the slide
// away, the jolt off the floor and the rocking.
function meeting() {
  const s = stage(false);
  const sizes = [1.6, 0.9],
    speed = 4,
    begin = 7;
  // The answers are made before they meet, so that each arrives turned as it
  // will need to be.
  const bodies = sizes.map((size, i) => {
    const share = sizes[1 - i] ** 3 / (sizes[0] ** 3 + sizes[1] ** 3),
      v = (share * 2 * speed) / Math.sqrt(g * size),
      e = s.touch.knock('meet' + i, { vn: v, vt: v, tilt: 0.2, spin: 0.4, size, g }),
      side = i ? 1 : -1,
      away = new T.Vector3(side, 0, 0),
      mesh = solid(s.scene, new T.BoxGeometry(size, size, size), i ? 0x7fb0e0 : 0xd9a46a);
    const level = e.turn([0, 0, 0, 0, 0, 1], away, new T.Quaternion());
    return { at: new T.Vector3(), radius: size / 2, size, side, away, mesh, e, level, hit: null };
  });
  const things = [
    (t) => {
      for (const b of bodies) {
        b.at.set(b.hit ? b.hit.from : b.side * Math.max(b.radius * 0.8, begin - speed * t), b.radius, 0);
        b.mesh.quaternion.copy(b.level);
        if (b.hit) {
          const o = offsets(b.e, t - b.hit.t),
            first = b.hit.first;
          b.at.x += b.side * (o[0] - first[0]);
          b.at.z -= b.side * (o[1] - first[1]);
          // Both were level on the floor, so the pose and height of the first
          // step are eased in.
          const k = Math.min(1, (t - b.hit.t) / 0.15);
          b.at.y += k * o[2];
          b.mesh.quaternion.slerp(b.e.turn(o, b.away, new T.Quaternion()), k);
        }
        b.at.y += ride(s, b.at.x, b.at.z, t);
      }
      const meets = s.touch.clear(bodies);
      for (let n = 0; n < meets.count; n++) {
        const p = meets.pairs[n];
        if (!p.fresh || bodies[p.a].hit) continue;
        for (const b of bodies) {
          b.hit = { t, from: b.at.x, first: offsets(b.e, 0) };
          s.touch.mark([b.at.x - b.side * b.radius, 0, 0], 0.12 * b.size, b.size, b.e, 5 * b.size, t);
        }
      }
      for (const b of bodies) b.mesh.position.copy(b.at);
      return null;
    },
    ...bodies.map((b) => () => [b.at.x, b.at.y - b.radius, b.at.z, b.radius]),
  ];
  // When their faces first touch.
  const hits = [['meet', (2 * begin - (sizes[0] + sizes[1]) / 2) / (2 * speed), [0, 0.8, 0]]];
  return { s, things, hits, eye: [0, 2.6, 10], look: [0, 0.6, 0], name: 'two meet', span: [1.2, 3.6] };
}

// A creature as a capsule from pelvis to head, on two legs bent at the knee. It
// crouches and springs (launch), flies, comes down and settles (land). The
// networks give the heights of pelvis, head and toe; the rest is drawn here.
function creature() {
  const s = stage(false);
  // The highest hop the recordings cover.
  const size = 2.6,
    high = 0.28,
    start = 1.2,
    air = 2 * Math.sqrt((2 * high * size) / g),
    speed = Math.sqrt(2 * high);
  const go = s.touch.launch('hop', { height: high, size, g }),
    down = s.touch.land('hop', { speed, size, g });
  const body = solid(s.scene, new T.CylinderGeometry(0.34, 0.4, 1, 24), 0xc9c2e8),
    hip = solid(s.scene, new T.SphereGeometry(0.4, 24, 12), 0xc9c2e8),
    head = solid(s.scene, new T.SphereGeometry(0.38, 24, 12), 0xf0e4c8),
    feet = [-0.34, 0.34].map(() => solid(s.scene, new T.SphereGeometry(0.17, 16, 8), 0x8a7fb0)),
    limbs = Array.from({ length: 4 }, () =>
      solid(s.scene, new T.CylinderGeometry(0.11, 0.11, 1, 12), 0x8a7fb0)
    );
  const span = (mesh, a, b) => {
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    const d = b.clone().sub(a);
    mesh.scale.y = d.length();
    mesh.quaternion.setFromUnitVectors(up, d.normalize());
  };
  const bone = 0.23 * size;
  let marked = false;
  const things = [
    (t) => {
      const age = t - start - air;
      let o,
        lift = 0,
        x = -1.5;
      if (t < start) o = offsets(go, t - (start - go.duration));
      else if (age < 0) {
        // In the air the pose passes from the take-off into the touchdown.
        const k = (t - start) / air,
          a = offsets(go, go.duration),
          b = offsets(down, 0);
        o = [0, 1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * k * k * (3 - 2 * k));
        lift = 4 * high * size * k * (1 - k);
        x += 3 * k;
      } else {
        // As recorded, then the staged rise back to standing.
        o = down.stand(age, new Float64Array(4));
        x += 3;
        if (!marked) {
          marked = true;
          s.touch.mark([x, 0, 0], 0.3 * speed, 1.5, down, 8, start + air);
        }
      }
      const pelvis = lift + 0.47 * size + o[0],
        top = lift + 0.93 * size + o[1],
        toe = lift + Math.max(0, o[3]) + 0.17,
        sag = age < 0 ? 0 : ride(s, x, 0, t);
      hip.position.set(x, pelvis, 0);
      head.position.set(x, top, 0);
      body.position.set(x, (pelvis + top) / 2, 0);
      body.scale.y = Math.max(0.05, top - pelvis);
      feet.forEach((f, i) => {
        f.position.set(x, toe, i ? 0.34 : -0.34);
        const tall = Math.min(2 * bone, pelvis - toe),
          knee = new T.Vector3(x + Math.sqrt(bone * bone - (tall * tall) / 4), toe + tall / 2, f.position.z);
        span(limbs[2 * i], f.position, knee);
        span(limbs[2 * i + 1], knee, new T.Vector3(x, pelvis, f.position.z));
      });
      // The whole body goes down with the floor under it.
      for (const m of [hip, head, body, ...feet, ...limbs]) m.position.y += sag;
      return [x, lift + sag, 0, 0.6];
    },
  ];
  const hits = [
    ['take-off', start, [-1.5, 1.3, 0]],
    ['touchdown', start + air, [1.5, 1.3, 0]],
  ];
  return { s, things, hits, eye: [0, 2.6, 9], look: [0, 1.3, 0], name: 'creature lands', span: [0.3, 3.4] };
}

const acts = { drops, water, meeting, creature };
let act, tick;
window.begin = (name) => {
  act = acts[name]();
  tick = -1;
  camera.position.set(...act.eye);
  camera.lookAt(...act.look);
  return { span: act.span, title: act.name, hits: act.hits };
};
// Fixed steps of 1/30 s, as in a scene; t only moves forwards.
window.draw = (t) => {
  const { s, things } = act;
  for (const end = Math.round(t * 30); tick < end; ) {
    const now = ++tick / 30;
    s.touch.step(now);
    let n = 0;
    for (const thing of things) {
      const shadow = thing(now);
      if (shadow) s.shadows[n++].set(...shadow);
    }
    s.uniforms.now.value = now;
  }
  renderer.render(s.scene, camera);
};
// Where a point of the stage is in the picture, in pixels.
window.pixel = (at) => {
  camera.updateMatrixWorld();
  const p = new T.Vector3(...at).project(camera);
  return [((p.x + 1) / 2) * renderer.domElement.width, ((1 - p.y) / 2) * renderer.domElement.height];
};

// contactGLSL compiled here in WebGL2, asked at some points, against touched().
window.check = () => {
  const uniforms = { now: { value: 0 }, point: { value: null } },
    touch = new Contact({ nets }, window.seed, uniforms);
  const zero = () => Array.from({ length: 32 }, () => new T.Vector3());
  uniforms.point.value = zero();
  const points = uniforms.point.value;
  points.forEach((p, i) => p.set(((i % 8) - 3) * 1.3, 0, (Math.floor(i / 8) - 1) * 1.7));
  const target = new T.WebGLRenderTarget(32, 1, { type: T.FloatType, depthBuffer: false });
  const flat = new T.Scene(),
    quad = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `${contactGLSL}
          uniform float now;
          uniform vec3 point[32];
          void main(){gl_FragColor=vec4(touched(point[int(gl_FragCoord.x)],now),1.);}`,
      })
    );
  flat.add(quad);
  const e = touch.knock(1, { vn: 0.8, vt: 0.6, tilt: 0.2, spin: 0.5, size: 1.5 });
  touch.mark([0, 0, 0], 1, 1.5, e, 5, 0);
  touch.mark([3, 0, -1], 0.6, 0.8, e, 4, 0.2);
  const pixels = new Float32Array(128),
    mine = [0, 0, 0];
  let worst = 0,
    most = 0;
  for (let t = 0.05; t < 3; t += 0.11) {
    uniforms.now.value = t;
    renderer.setRenderTarget(target);
    renderer.render(flat, camera);
    renderer.readRenderTargetPixels(target, 0, 0, 32, 1, pixels);
    points.forEach((p, i) => {
      touch.touched(p.x, p.y, p.z, t, mine);
      for (let c = 0; c < 3; c++) {
        worst = Math.max(worst, Math.abs(pixels[4 * i + c] - mine[c]));
        most = Math.max(most, Math.abs(mine[c]));
      }
    });
  }
  renderer.setRenderTarget(null);
  return { webgl2: renderer.getContext() instanceof WebGL2RenderingContext, worst, most };
};
