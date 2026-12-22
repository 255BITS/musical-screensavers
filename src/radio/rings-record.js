import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, TAU } from '../random.js';

export const perTurn = 128,
  turns = 4,
  pitch = 0.235;
const samples = perTurn * turns;
const outer = 5.2,
  inner = 3.05;
const wrapAngle = (a) => a - TAU * Math.round(a / TAU);
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// The rings are a record that is being cut. A small moon rides in them as the
// needle. What the music does at this instant is written into the ice beside it
// and carried away with the ring, so the last four turns can be read as grooves.
// Samples are kept by angle and not by time: the disc may change its speed.
export function recording(w, route, still) {
  const { rng } = w;
  const cells = new Uint8Array(samples * 4);
  // It was already playing before we came.
  const beat = 9 + Math.floor(rng() * 5);
  for (let i = 0; i < samples; i++) {
    const k = (i % beat) / beat,
      bar = Math.floor(i / beat) % 4;
    const hit = (bar ? 0.6 : 1) * Math.exp(-4 * k);
    cells.set(
      [hit, 0.25 + 0.5 * rng() * hit, 0.5 * rng() * (1 - k)].map((x) => 200 * x),
      4 * i,
    );
  }
  const texture = new T.DataTexture(cells, samples, 1);
  texture.wrapS = T.RepeatWrapping;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  w.uniforms.groove = uniform(texture);
  // angle, radius, height above the plane, turns of the disc so far
  const needle = (w.uniforms.needle = uniform(new T.Vector4()));
  const disc = (w.uniforms.disc = uniform(new T.Vector2(route.circulation, 0)));
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
  const way = route.circulation;
  let angle = way > 0 ? 0.35 : -0.35,
    radius = outer - 0.5 - 0.5 * rng(),
    turned = turns,
    spin = 0.4,
    lift = -1,
    at = 0,
    top = 0.3;
  const last = { angle, turned };
  w.simulations.push((dt) => {
    const { omen } = w.uniforms,
      { meter } = w;
    last.angle = angle;
    last.turned = turned;
    const show = omen.value.x;
    // In orbit it drifts slowly along. As the arm comes down it waits.
    const rest = 1.12;
    let step = -way * 0.045 * dt;
    step += wrapAngle(rest - angle) * -Math.expm1(-dt * 0.8 * show);
    spin +=
      ((still ? 0.16 : 0.4) + 0.16 * meter.drive + (still ? 0 : 0.5) * show - spin) * -Math.expm1(-dt * 1.2);
    angle += step;
    const relative = spin * dt - way * step;
    turned += Math.max(0, relative) / TAU;
    // At the label the needle rises, goes back to the edge and starts again.
    if (lift < 0) {
      radius -= (pitch * Math.max(0, relative)) / TAU;
      if (radius < inner && show === 0) lift = 0;
    } else {
      lift += dt / 6;
      radius = mix(inner, outer, ease(lift * 1.5 - 0.25));
      if (lift >= 1) lift = -1;
    }
    const level = Math.max(meter.low, 0.8 * meter.mid, 0.7 * meter.high);
    top = Math.max(0.12, level, top * Math.exp(-dt * 0.2));
    const row = [meter.low, meter.mid, meter.high].map(
      (x) => 255 * clamp((x / top) ** 1.6 * Math.min(1, top * 4)),
    );
    while (at < turned * perTurn) {
      at = Math.floor(at) + 1;
      cells.set(row, 4 * (at % samples));
      texture.needsUpdate = true;
    }
  });
  w.updates.push((_, fraction) => {
    needle.value.set(
      last.angle + (angle - last.angle) * fraction,
      radius,
      lift < 0 ? 0 : 0.5 * Math.sin(Math.PI * clamp(lift)) ** 2,
      mix(last.turned, turned, fraction),
    );
    disc.value.y = lift < 0 ? 1 : 1 - Math.sin(Math.PI * clamp(lift)) ** 2;
  });
}

// The great storm. It lingers when it has come round to us, and then the clouds
// part. It looks at whatever moves, blinks, and most of the time it looks at you.
export function watcher(w, route, moons, still) {
  const { rng, uniforms } = w;
  // openness, where it looks (2), size of the pupil
  const eye = (uniforms.gaze = uniform(new T.Vector4()));
  const face = -0.16 + 0.1 * route.longitude;
  let phase = 1.6 + 0.25 * rng(),
    age = 0,
    open = 0,
    blink = 9,
    since = 0,
    next = 3.5,
    aim = 1,
    hold = 0,
    x = 0,
    y = 0,
    pupil = 0.4,
    bed = 0;
  w.simulations.push((dt) => {
    const { punch } = w.meter.response;
    // Slow while it faces us, quick behind the planet.
    phase -= dt * (0.125 + 0.03 * w.meter.drive);
    const at = face + phase - 0.8 * Math.sin(phase);
    uniforms.cyclone.value.z = at;
    const away = Math.abs(wrapAngle(at));
    age += dt;
    // For the first few seconds it is only a storm.
    const wants = age < 5 ? 0 : clamp((0.86 - away) / 0.2) * clamp(1 - 1.4 * uniforms.omen.value.x);
    open += (wants - open) * -Math.expm1(-dt * (wants > open ? 1.5 : 2.6));
    const hit = 0.6 * punch[0] + 0.4 * punch[3];
    bed += (hit - bed) * -Math.expm1(-dt * 2);
    since += dt;
    blink += dt;
    if (since > (still ? 9 : next) || (since > 2.8 && !still && hit - bed > 0.3)) {
      blink = 0;
      since = 0;
      next = 3.5 + 3.5 * rng();
    }
    hold -= dt;
    if (hold < 0) {
      // The first look is at a moon. The second one finds the audience.
      aim = aim === 0 && rng() < 0.62 ? 1 + Math.floor(2 * rng()) : 0;
      hold = aim ? 1.5 + 1.3 * rng() : 2.4 + 2.2 * rng();
    }
    let gx = -1.05 * wrapAngle(at),
      gy = -0.1;
    if (aim) {
      const [mx, my, mz] = moons[aim - 1]();
      const far = Math.hypot(mx, my, mz + 5) || 1;
      gx = (1.5 * mx) / far - 0.4 * wrapAngle(at);
      gy = (1.2 * my) / far - 0.1;
    }
    const quick = -Math.expm1(-dt * (still ? 2.2 : 13));
    x += (clamp(gx, -0.85, 0.85) - x) * quick;
    y += (clamp(gy, -0.4, 0.3) - y) * quick;
    pupil += (0.35 + 0.16 * hit + (aim ? 0 : 0.06) - pupil) * -Math.expm1(-dt * 7);
    const lid = still ? 1 : 1 - Math.exp(-(((blink - 0.13) / 0.075) ** 2));
    eye.value.set(open * (0.05 + 0.95 * lid), x, y, pupil);
  });
}

export const recordGLSL = /* glsl */ `
uniform sampler2D groove;
uniform vec2 disc;
// The groove at a point of the ring: how far a ringlet is pushed aside there,
// how brightly the cut shines, and how long ago it was cut in turns of the disc.
vec3 cutAt(float r,float pol,float wide){
  float behind=mod(disc.x*(pol-needle.x),tau)/tau;
  float x=(r-needle.y)/${pitch.toFixed(4)}-behind;
  float turnOf=floor(x+.5),ago=turnOf+behind,across=x-turnOf;
  if(turnOf<0.||ago>${turns}.)return vec3(0.,0.,9.);
  vec4 v=texture2D(groove,vec2((needle.w-ago)*${(1 / turns).toFixed(4)}+${(0.5 / samples).toFixed(6)},.5));
  float place=(needle.w-ago)*tau;
  float wave=.25*v.x*sin(43.*place)+.15*v.y*sin(97.*place)+.07*v.z*sin(211.*place);
  float w=max(.04,.8*wide/${pitch.toFixed(4)});
  float d=(across-wave)/w;
  float fade=1.-smoothstep(${turns - 1.4},${turns}.,ago);
  float shine=exp(-d*d)*.04/w*(.5+1.2*max(v.x,.6*v.y));
  return vec3(wave*fade*(1.-4.*across*across),shine*fade*disc.y,ago);
}
`;
