// How the reef's animals move, read from where they really are: which way a
// cuttlefish points and how far it has swum, how far the crab has walked, and
// the tail beat of the shoal, painted by the network of filmed fishes.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix } from '../random.js';

const { PI, atan2, sin, cos, exp } = Math;
const around = (a) => atan2(sin(a), cos(a));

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

// Half the width of the crab's shell, in scene units, and one unit of its mesh.
const shell = 0.44,
  grain = 0.42;

// A point of the crab's mesh in the world, turned as its body is (onCrab).
function onCrab(x, y, z, crab, tilt, size, out) {
  let c = cos(tilt.x),
    s = sin(tilt.x);
  x *= size;
  [y, z] = [(c * y - s * z) * size, (s * y + c * z) * size];
  c = cos(tilt.y);
  s = sin(tilt.y);
  [x, y] = [c * x - s * y, s * x + c * y];
  c = cos(crab.w);
  s = sin(crab.w);
  out[0] = crab.x + c * x - s * z;
  out[1] = crab.y + y;
  out[2] = crab.z + s * x + c * z;
  return out;
}

// The crab's legs, painted by the network fitted to filmed crabs. Their phase
// runs on the ground covered, measured on what it stands on, so a ride moves no
// leg. A foot that is down stays where it was put; a lifted one goes where the
// network says. It turns its side to the way it goes, as crabs do.
export function crabwalk(gaits, high) {
  const reader = gaits.crab({ half: shell, speed: 1.2 });
  const legs = Array.from({ length: 8 }, () => ({ at: [0, 0, 0], off: [0, 0], down: false }));
  // when in the stride the near side's feet are half way through their stance
  let middle = 0;
  const settle = () => {
    let x = 0,
      y = 0;
    for (const { on, shift } of reader.legs.slice(0, 4)) {
      const a = (2 * PI * (on[0] + on[1] / 2)) / 32 - 2 * PI * shift;
      x += cos(a);
      y += sin(a);
    }
    middle = atan2(y, x) / (2 * PI);
  };
  settle();
  let last = null,
    yaw = 0,
    way = 1,
    lean = 0;
  const painted = [0, 0, 0],
    ground = [0, 0, 0];
  return (crab, gait, tilt, feet, knees, rock) => {
    const there = gait.w > 0,
      x = crab.x - rock.x,
      z = crab.z - rock.z;
    let moved = there && last ? Math.hypot(x - last[0], z - last[1]) : 0;
    // Put somewhere else out of sight: nothing is carried over.
    const fresh = !last || moved > 0.6;
    if (fresh) moved = 0;
    // It turns its side to the way it goes, over the ground it covers.
    const aim = tilt.z > 0.3 ? crab.w : yaw;
    yaw = fresh ? crab.w : yaw + around(aim - yaw) * Math.min(1, 4 * moved);
    crab.w = yaw;
    if (moved > 1e-4) {
      // + toward its own right, which is -x of the mesh
      const side = -((x - last[0]) * cos(yaw) + (z - last[1]) * sin(yaw)) / moved;
      if (side * way < -0.5) {
        way = -way;
        reader.go(way * 3 * shell);
        settle();
        for (const leg of legs) leg.repaint = true;
      }
      lean += (clamp(moved * 12, 0, 1) * -way - lean) * 0.12;
      if (gait.y < 0.01) reader.advance(moved);
    }
    last = there ? [x, z] : null;
    const size = grain * Math.min(1, gait.w),
      air = clamp(3 * gait.y);
    gait.x = reader.phase - middle + 0.25;
    for (const p of reader.pose()) {
      const k = 2 * (p.pair - 2) + (p.side === 'L' ? 1 : 0),
        sx = p.side === 'L' ? 1 : -1,
        leg = legs[k],
        { at, off } = leg;
      const lx = (sx * p.tip.out) / grain,
        lz = p.tip.ahead / grain + 0.3;
      onCrab(lx, 0, lz, crab, tilt, size, painted);
      const px = painted[0] - rock.x,
        pz = painted[2] - rock.z;
      const down = p.down && air === 0;
      if (fresh || air > 0) {
        off[0] = off[1] = 0;
        leg.down = false;
      } else if (leg.repaint && !leg.down) {
        off[0] = at[0] - px;
        off[1] = at[2] - pz;
      }
      leg.repaint = false;
      if (down) {
        // Set down where it came to, and left there.
        if (!leg.down) {
          at[0] = px + off[0];
          at[2] = pz + off[1];
        }
        off[0] = at[0] - px;
        off[1] = at[2] - pz;
      } else {
        const keep = exp(-moved / (0.12 * shell));
        off[0] *= keep;
        off[1] *= keep;
        at[0] = px + off[0];
        at[2] = pz + off[1];
      }
      leg.down = down;
      const wx = at[0] + rock.x,
        wz = at[2] + rock.z,
        under = crab.y - gait.y,
        // It reaches down or up to the back it walks on, so far as a leg can.
        stand = clamp(high(rock, wx, wz), under - 0.4, under + 0.35),
        wy = stand + 0.01 + p.tip.up * Math.min(1, gait.w);
      if (air > 0) {
        // Off the ground the legs are drawn in under it.
        onCrab(0.8 * lx, 0.2, 0.8 * lz, crab, tilt, size, ground);
        feet[k].set(mix(wx, ground[0], air), mix(wy, ground[1], air), mix(wz, ground[2], air), 0);
      } else feet[k].set(wx, there ? wy : -50, wz, 0);
      // The knee goes with its foot: how far the foot is off the painted place,
      // turned back into the body's own frame.
      const dx = wx - painted[0],
        dz = wz - painted[2],
        c = cos(yaw),
        s = sin(yaw),
        back = 0.45 / Math.max(size, 0.05);
      knees[k].set(
        (sx * p.knee.out) / grain + back * (c * dx + s * dz) * (1 - air),
        0.92 + 0.3 * (p.tip.up / grain) + 0.3 * air,
        p.knee.ahead / grain + 0.3 + back * (c * dz - s * dx) * (1 - air),
        0,
      );
    }
    // Into the way it is going.
    tilt.y -= 0.09 * lean;
  };
}

// Two individuals of the fin network, one for each side, as the table the skin
// reads, and the seconds a beat.
export function fins(w) {
  const two = [0, 1].map((i) => w.gaits.cuttle({ seed: w.gaits.seed + 29 * i }).table()),
    { width, height } = two[0],
    data = new Float32Array(2 * width * height);
  two.forEach((t, i) => data.set(t.data, i * width * height));
  const map = new T.DataTexture(data, width, 2 * height, T.RedFormat, T.FloatType);
  map.needsUpdate = true;
  const dispose = w.dispose;
  w.dispose = () => {
    dispose?.();
    map.dispose();
  };
  const beat = w.gaits.cuttle({ seed: w.gaits.seed }).seconds;
  return { finTable: uniform(map), finBeat: uniform(beat) };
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
