import { clamp, mix, smooth, TAU } from '../random.js';
import { additive, billboards, noCull, shader } from '../world.js';
import { falls } from './midnight-falls.js';
import { flameGLSL } from './midnight-fire.js';
import { nozzles, rock, underGLSL } from './midnight-rock.js';

export const touch = 4.1; // from the call home until the island is down

// A curve through [when, value] or [when, [values]] that never overshoots a stop.
function course(keys) {
  const size = [keys[0][1]].flat().length;
  const at = (i, k) => [keys[clamp(i, 0, keys.length - 1)][1]].flat()[k],
    when = (i) => keys[clamp(i, 0, keys.length - 1)][0];
  const slope = (i, k) => {
    if (i <= 0 || i >= keys.length - 1) return 0;
    const a = (at(i, k) - at(i - 1, k)) / (when(i) - when(i - 1)),
      b = (at(i + 1, k) - at(i, k)) / (when(i + 1) - when(i));
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return (t) => {
    let i = 0;
    while (i < keys.length - 2 && t > when(i + 1)) i++;
    const d = when(i + 1) - when(i),
      u = clamp((t - when(i)) / d),
      u2 = u * u,
      u3 = u2 * u;
    const out = Array.from(
      { length: size },
      (_, k) =>
        (2 * u3 - 3 * u2 + 1) * at(i, k) +
        (u3 - 2 * u2 + u) * d * slope(i, k) +
        (3 * u2 - 2 * u3) * at(i + 1, k) +
        (u3 - u2) * d * slope(i + 1, k),
    );
    return size === 1 ? out[0] : out;
  };
}

const height = course([
  [1.5, 0],
  [3.4, 1.7],
  [5.4, 5],
  [9.2, 12.4],
  [12.5, 9.2],
  [17, 9],
  [20, 11.6],
]);
const turn = course([
  [2.6, 0],
  [6, 0.34],
  [8.8, 0.72],
  [11, 1.7],
  [13.4, 2.92],
  [16, 3.3],
  [19.4, 4.5],
  [23, 6.2],
]);
// Eye, focus and lens, while it is away and on its way home.
export const away = course([
  [0, [0, 2.5, 37.5, 0, 5.1, 1, 27.6]],
  [2.6, [-5, 1.6, 31, -0.5, 5.2, 0, 34]],
  [4.8, [-10, 1.7, 23, -1, 5.2, 0, 40]],
  [7.4, [-9, 1.5, 21, 0.5, 7.8, 0, 47]],
  [9.6, [-3, 1.1, 21, 1.5, 9.6, 0, 52]],
  [12.6, [3, 2.6, 52, 0, 4.6, 0, 43]],
  [16.2, [1, 3, 55, 0, 2.2, 0, 43]],
  [19.4, [13, 27, 36, 0, 12, 0, 37]],
]);
export const homeward = course([
  [0, [13, 27, 36, 0, 12, 0, 37]],
  [2.8, [5, 7, 34, 0, 6, 0, 36]],
  [4, [1, 2.6, 33, 0, 5.2, 0, 35]],
  [5.6, [0, 3.1, 34, 0, 5.2, 0.5, 33]],
  [8.6, [0, 2.5, 37.5, 0, 5.1, 1, 27.6]],
]);

// Once in a long while no house leaves alone. The whole island goes, with its
// quay, its lamps and everybody on it, and the harbor runs off its roots.
export function* isle(w, land) {
  const { root, drains } = yield* rock(w, land);
  yield;
  const water = falls(w, drains);
  const fire = noCull(
    billboards(nozzles, {}),
    shader(
      w.uniforms,
      /* glsl */ `
      ${underGLSL}
      varying vec2 at;
      void main(){
        vec4 bell=nozzle[gl_InstanceID];
        // Along the jet wherever we look from, even from right below.
        vec4 eye=viewMatrix*ground*vec4(bell.xyz-vec3(0.,.04,0.),1.);
        vec3 down=mat3(viewMatrix)*mat3(ground)*vec3(0.,-1.,0.);
        vec2 flat_=normalize(down.xy+vec2(0.,-.0001));
        float long_=6.4;
        at=vec2(position.x*1.5,(1.-position.y)*.5*long_*1.12);
        eye.xyz+=down*at.y*bell.w*1.05;
        eye.xy+=vec2(-flat_.y,flat_.x)*position.x*1.5*bell.w;
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${flameGLSL}
      uniform vec4 hoist;
      varying vec2 at;
      void main(){
        gl_FragColor=vec4(flame(at*vec2(1.2,1.),6.4,min(1.,hoist.x*1.1))*.8*smoothstep(1.5,1.1,abs(at.x)),1.);
      }`,
      additive,
    ),
    18,
  );
  w.scene.add(fire);

  const { hoist, splash, ground, grounded } = w.uniforms;
  let calledAt = -1,
    called = 0;
  const homing = (back) => mix(called, called > 0.9 ? TAU : 0, smooth(-0.6, 3.3, back));
  // z: seconds since it left, back: since it was called home.
  return (z, back, calm, t) => {
    const lifted = z > 0;
    let yaw = lifted ? turn(z) : 0,
      rise = lifted ? height(z) : 0;
    if (back > 0) {
      if (calledAt < 0) [calledAt, called] = [rise, yaw];
      // Slowly down, and the last of the way the engines are off.
      const low = Math.min(calledAt, 2.7),
        drop = clamp((back - touch + 0.75) / 0.75);
      rise = mix(calledAt, low, smooth(0, 3.1, back)) * (1 - drop * drop);
      yaw = homing(back);
      if (back > touch) rise = -0.2 * Math.exp(-1.1 * (back - touch)) * Math.sin(4.2 * (back - touch));
    } else calledAt = -1;
    const free = smooth(2, 6, rise);
    land.position.y = rise + (calm ? 0 : 0.14 * free * Math.sin(0.9 * t));
    // It leans into its turn.
    land.rotation.set(
      calm ? 0 : 0.035 * free * Math.sin(0.61 * t),
      yaw,
      calm ? 0 : 0.05 * free * Math.sin(0.43 * t + 1),
      'YXZ',
    );
    land.updateMatrixWorld(true);
    ground.value.copy(land.matrixWorld);
    grounded.value.copy(land.matrixWorld).invert();
    const burn = !lifted
      ? 0
      : back > 0
        ? smooth(touch - 0.5, touch - 1, back) * 0.95
        : smooth(0.2, 1.7, z) * (1 - 0.3 * smooth(9, 12, z));
    const wet =
      smooth(0.05, 0.5, rise) *
      (1 - 0.62 * smooth(6, 14, z)) *
      (back > 0 ? smooth(touch, touch - 1, back) : 1);
    const spin = back > 0 ? homing(back) - homing(back - 0.5) : turn(z) - turn(z - 0.5);
    hoist.value.set(burn, wet, 2 * spin, 0);
    splash.value.set(back > touch - 0.05 ? back - touch + 0.05 : -99, 2.5 * smooth(0, 6, calledAt), 0, 0);
    root.visible = lifted;
    fire.visible = burn > 0.01;
    water(lifted && rise > 0.001);
    return { rise, burn, yaw };
  };
}
