import { clamp, mix, smooth } from '../random.js';

// azimuth (0 is in front, towards +z), elevation, distance, what it looks at,
// angle of the lens
const wide = [-0.34, 0.5, 15.6, 1.35, -0.1, 0.1, 34];
const above = [0.1, 1.1, 18.4, 1.7, 0, 0.1, 34];
const low = [-0.72, 0.17, 10.6, 0.5, 0.35, 0.2, 36];
const turning = [-0.2, 0.36, 18.6, 1.2, 0, 0, 34];
const crown = [-0.42, 0.3, 13.4, 0.8, 0.5, 0, 36];
const many = [-2.78, 0.42, 38, 4, 3.6, 7, 40];
const seen = [-0.25, 0.72, 17, 0.2, -0.3, 0, 36];
// Where the others are in that last view: across, up, and how deep.
export const company = [
  [0.62, -0.3, 66],
  [-0.74, 0.12, 74],
  [0.06, 0.16, 84],
  [0.76, 0.24, 98],
  [-0.38, 0.44, 118],
  [0.36, 0.52, 146],
  [-0.84, 0.6, 160],
  [0.0, 0.72, 196],
  [0.72, 0.72, 208],
];
export function farther(out, x, y, deep) {
  const [az, el, d, tx, ty, tz, fov] = many;
  const [s, c, up, flat] = [Math.sin(az), Math.cos(az), Math.sin(el), Math.cos(el)];
  const tall = Math.tan((fov * Math.PI) / 360) * deep,
    wide_ = (16 / 9) * tall,
    on = d - deep;
  return out.set(
    tx + s * flat * on + c * wide_ * x - s * up * tall * y,
    ty + up * on + flat * tall * y,
    tz + c * flat * on - s * wide_ * x - c * up * tall * y,
  );
}
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);

// Where to stand. The minute walks from one place to the next, and a loud beat
// can send it on early.
export function film(w, omen, arm, still) {
  const { design, rng } = w;
  const order = rng() < 0.5 ? ['wide', 'ride', 'above', 'low'] : ['wide', 'low', 'ride', 'above'];
  const lengths = { wide: 8.5, ride: 11, above: 10, low: 10 };
  let k = 0,
    from = 'wide',
    since = 0,
    bed = 0,
    back = 0,
    pull = 0;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response;
    const hit = 0.6 * punch[0] + 0.4 * punch[3];
    since += dt;
    // It steps back for a great moment, and comes near again in its own time.
    pull += (w.uniforms.cue.value.x - pull) * -Math.expm1(-dt * 2.6);
    back += (pull - back) * -Math.expm1(-dt * (pull > back ? 2.6 : 0.9));
    const stay = lengths[order[k]] * (still ? 1.6 : 1);
    if (omen.value.y < 0 && (since > stay + 3 || (since > stay && hit - bed > 0.12))) {
      from = order[k];
      k = (k + 1) % order.length;
      since = 0;
    }
    // After the look round the film goes on from the first place.
    if (omen.value.y > 15) {
      from = order[(k = 0)];
      since = 0;
    }
    bed += (hit - bed) * -Math.expm1(-dt * 1.5);
  });
  const ride = () => {
    // Beside the head, down at the height of the song.
    const { x, y } = w.uniforms.needle.value;
    const a = x + 0.12;
    return [
      Math.PI / 2 - x - 0.42 + 0.1 * Math.sin(0.11 * w.time),
      0.2,
      3.1,
      y * 0.95 * Math.cos(a),
      0.34,
      y * 0.95 * Math.sin(a),
      40,
    ];
  };
  const shots = { wide: () => wide, above: () => above, low: () => low, ride };
  const blend = (a, b, q) =>
    a.map((v, i) => (i === 2 ? Math.exp(mix(Math.log(v), Math.log(b[i]), q)) : mix(v, b[i], q)));
  return () => {
    const t = w.time;
    const go = ease(clamp(since / (still ? 7 : 6)));
    let s = blend(shots[from](), shots[order[k]](), go);
    const T = omen.value.y;
    if (T >= 0) {
      s = blend(s, turning, ease(clamp(T / 3)));
      s = blend(s, crown, ease(clamp((T - 9) / 3.2)));
      s = blend(s, many, ease(clamp((T - 14.4) / 4.6)));
      s = blend(s, shots[order[k]](), ease(clamp((T - 20.6) / 4.4)));
    }
    // To see the disc draw together it stands back and looks down on it.
    s = blend(s, seen, ease(clamp(back * 1.15)));
    const calm = still ? 0.3 : 1;
    const az = s[0] + calm * (0.09 * Math.sin(0.13 * t + design[4]) + 0.05 * design[5]);
    const el = s[1] + calm * 0.03 * Math.sin(0.17 * t + 2 * design[6]);
    const [, , d, x, y, z, fov] = s;
    const h = d * Math.cos(el);
    // The whole player hangs a little askew.
    const roll = (0.1 + 0.05 * design[7]) * smooth(5, 14, d) * Math.cos(el);
    w.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    w.view([x + h * Math.sin(az), y + d * Math.sin(el), z + h * Math.cos(az)], [x, y, z], fov, 1.62);
  };
}
