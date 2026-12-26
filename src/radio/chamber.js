import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix, smooth } from '../random.js';
import { voyage, jet } from './encounters.js';
import { studio, sheet } from './stage.js';
import { water } from './ocean.js';
import { omens } from './dream.js';
import { Voyage, ballast, coil, middle, radiusAt, tour } from './chamber-tale.js';
import { creature, furnished } from './chamber-shell.js';
import { rooms, last, lookout, paint } from './chamber-rooms.js';

// Rooms hang below the pole of the coil, a little under the full height.
const height = 5.75;
const local = new T.Vector3();
// A point of room n. r runs from -1 at its ceiling to 1 at its floor.
function spot(n, r = 0) {
  const a = middle(n + 0.1 - 0.2 * r * r),
    R = radiusAt(a) * (1 + r * coil.wide),
    angle = a + coil.mouth;
  return local.set(R * Math.cos(angle), R * Math.sin(angle), 0);
}
function picture(canvas, premultiplyAlpha = false) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.premultiplyAlpha = premultiplyAlpha;
  map.anisotropy = 4;
  return map;
}

// A nautilus with a tide pool in every chamber. See chamber-tale.js for the way in.
export const nautilus = gradual(function* (models, seed) {
  const w = studio(models, seed, 'nautilus', { bloom: 0.11, exposure: 0.98 });
  const u = w.uniforms;
  w.palette([0xcb4116, 0xe65199, 0x39f2ed], [0xb91c14, 0x3a91ff, 0x6afae2], [0xbc4517, 0x557edf, 0xffb26c]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const tale = new Voyage(still);
  // Its first round is a full visit. The brass submarine only surfaces later, to music.
  const omen = omens(w, {
    rest: 80, first: 42, rise: 1, hold: 60, fall: 1,
    ready: () => w.musicActivity > 0.5,
  });
  const window_ = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  Object.assign(u, {
    breath: { value: 0 },
    waterline: { value: 0 },
    nod: { value: 0 },
    house: { value: new T.Vector4(-1, 0, 0, 0) },
    pivot: { value: new T.Vector4(0, 0, 1, 0) },
    frame: { value: new T.Vector2(1, 1) },
    outside: { value: window_.texture },
  });
  water(w, true);
  const plankton = w.scene.children.at(-1);
  const path = voyage(w.design);
  const { facing, depth, lead, turn } = path;
  const animal = new T.Group();
  w.scene.add(animal);
  u.modelMatrix_ = { value: animal.matrixWorld };
  creature(w, { parent: animal });
  yield;
  // Every visit finds the lodgers in another order.
  const order = rooms.map((room) => [w.rng(), room]).sort((a, b) => a[0] - b[0]);
  const doors = [];
  for (const [n, room] of [...order.map(([, room]) => room), last].entries()) {
    const maps = [picture(paint(room, 'set', seed + n)), picture(paint(room, 'guest', seed + n, 768), true)];
    const pane = room === last ? [lookout.x / 1000, 1 - lookout.y / 1000, lookout.r / 1000, 1] : undefined;
    doors.push([furnished(w, { parent: animal }, maps, room, n, pane), maps]);
    yield;
  }
  // Ribbons of kelp at two depths frame the open water.
  sheet(
    w,
    76,
    26,
    4,
    /* glsl */ `
    float t=st.x,k=st.y*2.-1.;
    float side=idx%2==0?-1.:1.;
    float near=idx%4<2?1.:0.;
    float tip=.7+2.9*fract(id*.612)+.39*A.y;
    float sway=.093*swift+.62*id+.42*C.w;
    float length=tip*t;
    float width=(.08+.09*fract(id*.891))*sin(pi*pow(t,.7))*(.86+.14*sin(24.*t));
    float leaf=sin(9.*t+.69*swift+id+.72*B.z);
    p=vec3(side*(6.74+9.*house.z-2.56*near+1.51*C.x+.69*cos(3.72*t+sway)+.47*t*A.w)
         +.21*t*leaf+width*k,
         -5.13+1.41*near+length,
         -3.34+4.84*near+.86*E.z+.27*leaf);
    paint=vec3(t,near,D.z);
  `,
    {
      code: 'uniform vec4 house;',
      fragment: /* glsl */ `
    float vein=bell(31.*(st.y-.5));
    float value=.48+.29*sin(13.*st.x+swift+paint.z)+.27*vein+.17*punch.y;
    vec3 color=mix(vec3(.005,.041,.078),vec3(.002,.009,.026),paint.y);
    color+=dye[2]*.039*sq(paint.x)*value;
    gl_FragColor=vec4(color*(.73+.61*value),1.);
  `,
    },
  );

  const called = { count: 0 };
  w.simulations.push((dt, air) => {
    const { x, z } = omen.value;
    const now = x > 0 && z !== called.count;
    if (now) called.count = z;
    tale.step(dt, air.justBeat, now, w.musicActivity);
  });
  const sea = { at: new T.Vector3(), turn: new T.Euler(), size: 1 };
  const here = { at: new T.Vector3(), turn: new T.Euler(), size: 1 };
  const eye = new T.Vector3();
  const outdoors = new T.Vector4();
  let looking = false;
  function pose({ at, turn, size }) {
    animal.position.copy(at);
    animal.rotation.copy(turn);
    animal.scale.set(facing * size, size, size);
  }
  w.updates.push((_, fraction) => {
    const t = w.time,
      v = w.movement.pose,
      m = w.movement.response;
    const [lit, open, near, room, out, boat] = tale.read(fraction);
    const { glide, tilt, lift, breath } = jet(path, t, m.tideIn);
    const { waterline, heave } = ballast(t);
    u.waterline.value = waterline;
    u.breath.value = breath + 0.84 * w.stroke.at(0, 0.04);
    u.nod.value = 0.05 * Math.sin(0.7 * t) + 0.04 * v[6];
    u.house.value.set(lit, open, near, boat);
    outdoors.set(-1, 0, 0, boat);
    w.view(
      [0.81 * v[4], 0.36 * v[5], 8.81 + 0.36 * v[6]],
      [0.17 * v[4], 0.03 + 0.19 * v[5], 0.12],
      43 + 0.94 * v[7],
      1.29,
    );
    sea.at.set(
      facing * (-0.62 + 0.4 * Math.sin(0.26 * t) + 0.24 * v[8] + glide + lead * 0.6),
      0.3 + heave + 0.11 * m.mass[0] + lift - 0.2 * boat,
      0.54 * depth,
    );
    sea.turn.set(
      0.13 * v[5] + 0.12 * Math.cos(0.217 * t),
      facing * (-0.124 + 0.29 * Math.sin(0.234 * t) + 0.226 * v[7] + 0.46 * turn),
      facing * (0.05 + 0.118 * Math.sin(0.26 * t) + 0.072 * v[9] + tilt + 0.22 * turn),
    );
    // On the way in the room stays put and the shell turns round it, larger
    // by as much as the rooms get smaller.
    const { camera } = w;
    const high = 2 * camera.position.length() * Math.tan((camera.fov * Math.PI) / 360);
    const cover = 1.25 * Math.hypot(1, camera.aspect) * (high / 2);
    const seen = (lookout.r / 930) * height;
    const zoom = Math.exp(out * Math.log(cover / seen));
    // Out of the window, which is a little above the middle.
    const aim = clamp(out * 1.6);
    const n = near > 0 ? room : 0;
    const fit = (height / radiusAt(middle(n))) * zoom;
    here.size = Math.exp(mix(0, Math.log(fit), near));
    here.turn.set(
      mix(sea.turn.x, 0, near),
      mix(sea.turn.y, 0, near),
      mix(sea.turn.z, facing * (-Math.PI / 2 - (middle(n + 0.1) + coil.mouth)), near),
    );
    const point = spot(n, -0.15 * smooth(0, 1, aim)).clone();
    // Where that point is now, and where it ought to be.
    const from = point.clone();
    from.x *= facing;
    from
      .applyEuler(sea.turn)
      .add(sea.at)
      .multiplyScalar(1 - near);
    point.multiplyScalar(here.size);
    point.x *= facing;
    here.at.copy(from).sub(point.applyEuler(here.turn));
    plankton.visible = near < 0.5;
    doors.forEach(([mesh]) => (mesh.visible = open > 0));
    looking = near === 1 && room > tour - 3;
    pose(here);
    animal.updateMatrixWorld();
    if (looking) {
      // The view fills the glass and has reached full size when the glass
      // has reached the edges of the screen.
      eye.copy(spot(tour, -0.15)).applyMatrix4(animal.matrixWorld).project(camera);
      const size = Math.min(1, (2 * seen * zoom * 1.12) / high);
      const loose = 1 - smooth(0.55, 1, size);
      u.pivot.value.set(0.5 + 0.5 * eye.x * loose, 0.5 + 0.5 * eye.y * loose, size, smooth(0.1, 0.55, out));
    }
  });
  let ready = 0;
  w.prepass = (renderer, width, height_) => {
    // One room a frame, long before anybody comes in.
    if (ready < 2 * doors.length) renderer.initTexture(doors[ready >> 1][1][ready++ & 1]);
    if (!looking) return;
    u.frame.value.set(width, height_);
    window_.setSize(width, height_);
    const shown = doors.map(([mesh]) => mesh.visible);
    const inside = u.house.value;
    const plain = u.outside.value;
    // The sea as it was before anybody came.
    doors.forEach(([mesh]) => (mesh.visible = false));
    plankton.visible = true;
    u.house.value = outdoors;
    u.outside.value = null;
    pose(sea);
    renderer.setRenderTarget(window_);
    renderer.render(w.scene, w.camera);
    pose(here);
    animal.updateMatrixWorld();
    doors.forEach(([mesh], i) => (mesh.visible = shown[i]));
    plankton.visible = false;
    u.house.value = inside;
    u.outside.value = plain;
  };
  const { dispose } = w;
  w.dispose = () => {
    window_.dispose();
    doors.forEach(([, maps]) => maps.forEach((map) => map.dispose()));
    dispose?.call(w);
  };
  const middleOf = new T.Vector3();
  w.hero = () =>
    tale.act === 'dive' || tale.act === 'leave'
      ? null
      : {
          at: animal.localToWorld(middleOf.set(-0.15, -0.45, 0)).toArray(),
          radius: 2.12,
          turn: animal.rotation.z,
        };
  return w;
});
