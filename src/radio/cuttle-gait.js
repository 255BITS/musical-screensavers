// How the reef's animals move, read from where they really are: which way a
// cuttlefish points and how far it has swum, how far the crab has walked, and
// the tail beat of the shoal, painted by the network of filmed fishes.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp } from '../random.js';

const { PI, atan2, sin, cos } = Math;
const around = (a) => atan2(sin(a), cos(a));
export const stride = 0.7;

// A big swimmer faces the way it goes, turns round at its own pace and leans
// into it. `ahead` is the way it is about to set off, before it has moved.
export function helm(gaits, size) {
  const trail = gaits.travel({ size, turn: 12, ease: 0.12, limit: 25 });
  const at = [0, 0, 0];
  let last, yaw, speed, rate;
  const out = { yaw: 0, rate: 0, speed: 0, gain: 0, swum: 0 };
  return (x, y, z, rest, ahead, clock) => {
    const dt = clock - last;
    last = clock;
    at[0] = x;
    at[1] = y;
    at[2] = z;
    trail.move(at, dt);
    if (yaw === undefined) {
      yaw = rest;
      speed = rate = 0;
    }
    if (dt > 0) {
      const to = trail.speed > 0.8 ? trail.heading : (ahead ?? rest);
      let off = around(to - yaw);
      // Right about, it goes by the far side, clear of the other.
      if (Math.abs(off) > 2.5 && sin(yaw + off / 2) < 0) off -= Math.sign(off) * 2 * PI;
      rate += (clamp(off * 4, -4, 4) - rate) * Math.min(1, 8 * dt);
      yaw += rate * dt;
      const was = speed;
      speed += (trail.speed - speed) * Math.min(1, 6 * dt);
      out.gain += ((speed - was) / dt - out.gain) * Math.min(1, 6 * dt);
      out.swum += trail.distance;
    }
    out.yaw = yaw;
    out.rate = rate;
    out.speed = speed;
    return out;
  };
}

// The crab's legs go round by the ground covered, and sweep along the way it
// goes. The way is measured from what it stands on, so a ride moves no leg.
export function scuttle() {
  let lx,
    lz,
    walked = 0,
    dx = 1,
    dz = 0,
    lean = 0;
  return (crab, gait, tilt, sweep, rock) => {
    const x = crab.x - rock.x,
      z = crab.z - rock.z,
      vx = x - lx,
      vz = z - lz,
      moved = Math.hypot(vx, vz);
    if (gait.w && moved > 1e-5 && moved < 0.6) {
      walked += moved;
      // Its own left and right, turned as the body is turned.
      const k = Math.min(1, moved * 8);
      dx += ((vx * cos(crab.w) + vz * sin(crab.w)) / moved - dx) * k;
      dz += ((vz * cos(crab.w) - vx * sin(crab.w)) / moved - dz) * k;
      lean += (clamp(moved * 12, 0, 1) * Math.sign(dx) - lean) * 0.12;
    }
    lx = x;
    lz = z;
    gait.x = walked / stride;
    const long = Math.hypot(dx, dz) || 1;
    sweep.set(dx / long, dz / long, 0, 0);
    // Into the way it is going.
    tilt.y -= 0.09 * lean;
  };
}

// One tail beat of four fishes, as a table the shoal reads on the card.
export function beats(w, mode, speed) {
  const rows = 16,
    columns = 26,
    data = new Float32Array(columns * rows * 4);
  let length = 0;
  for (let i = 0; i < 4; i++) {
    const beat = w.gaits.beat(mode, speed, w.gaits.seed + 17 * i);
    data.set(beat.block, i * rows * columns);
    length += beat.length / 4;
  }
  const map = new T.DataTexture(data, columns, rows * 4, T.RedFormat, T.FloatType);
  map.needsUpdate = true;
  const dispose = w.dispose;
  w.dispose = () => {
    dispose?.();
    map.dispose();
  };
  return { map: uniform(map), length };
}

export const beatGLSL = /* glsl */ `
  uniform sampler2D beats;
  // Sideways place of the midline in body lengths, s from the nose to the tail.
  float midline(int who,float s,float phase){
    float t=fract(phase)*16.,p=sat(s)*24.;
    int k=int(t)%16,i=int(min(p,23.)),a=who*16+k,b=who*16+(k+1)%16;
    float g=p-float(i);
    return mix(mix(texelFetch(beats,ivec2(i,a),0).r,texelFetch(beats,ivec2(i+1,a),0).r,g),
               mix(texelFetch(beats,ivec2(i,b),0).r,texelFetch(beats,ivec2(i+1,b),0).r,g),fract(t));
  }
`;
