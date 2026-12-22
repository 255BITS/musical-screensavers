import { modes } from './encounters.js';
import { clamp, mix, random, shuffled, smooth } from '../random.js';
import { gradual, spend } from '../gradual.js';
import { GRAINS, Sand, creatures, fHole, kinds, outline } from './cymatics-figures.js';
import { Show } from './cymatics.js';

const { sin, cos, max, PI } = Math,
  every = 9,
  tall = 0.62,
  flat = 0.86;

const sands = gradual(function* (cache, design) {
  const rng = random(1 + Math.floor(1e4 * (1 + design[3])));
  const sand = new Sand(),
    plan = modes(design);
  yield* sand.build(rng);
  const notes = [];
  for (let i = 0; i < 4; i++) {
    const m = 2 + ((i * 2 + plan.petals) % 5),
      n = 2 + ((i + plan.petals) % 3);
    const field = yield* sand.notes([
      m,
      n,
      m + 1 + ((i + 1) % 3),
      max(0, n - 2 + (i % 2)),
      1,
      0.3 * sin(i + design[1]),
    ]);
    yield;
    notes.push([field, yield* sand.deal(null, field)]);
  }
  const zoo = [];
  for (const [i, name] of shuffled(creatures, rng).entries()) zoo.push(yield* sand.deal(name, notes[i][0]));
  const violin = yield* sand.violin();
  for (const s of [...notes.map((n) => n[1]), ...zoo, violin]) s.kind = kinds[s.name];
  cache.air = { beats: 0 };
  cache.omen = { value: { y: -1, z: 0 } };
  cache.show = new Show({ notes: notes.map((n) => n[1]), zoo, violin, omen: cache.omen, air: cache.air });
});

const p = [0, 0, 0];
// The same movements as in the shader, in short.
function seat({ sand, pose, act }, k, clock, played) {
  const { at, kind } = sand;
  let x = at[k],
    z = at[k + 1],
    y = at[k + 2];
  if (at[k + 3] > 0.5) {
    const s = z < 0 ? -1 : 1,
      side = Math.abs(z);
    const swing = (px, pz, a) => {
      const dx = x - px,
        dz = z - pz;
      x = px + cos(a) * dx + sin(a) * dz;
      z = pz - sin(a) * dx + cos(a) * dz;
    };
    if (kind === kinds.butterfly && side > 0.07) {
      const a = act[0] - 0.24 * sin(act[1] - 0.9) * smooth(0, -0.5, x);
      y += side * sin(a);
      z = s * side * cos(a);
    } else if (kind === kinds.turtle && ((x + 0.1) / 0.91) ** 2 + (side / 0.665) ** 2 > 1) {
      if (x > -0.15 && side > 0.3) swing(0.42, s * 0.42, s * (0.42 * act[0] - 0.1));
      else if (x < -0.4 && side > 0.12) swing(-0.68, s * 0.24, -s * 0.34 * act[0]);
    } else if (kind === kinds.gecko) {
      const fore = x > 0.2;
      if (side > 0.2)
        swing(
          fore ? 0.52 : -0.36,
          s * 0.14,
          s * 0.42 * smooth(0.2, 0.36, side) * act[0] * sin(act[1] + (fore ? 0 : PI) + (s > 0 ? 0 : PI)),
        );
      const tail = smooth(0.5, -1.8, x);
      z +=
        act[0] *
        (0.4 + tail) *
        (0.09 * sin(act[1] - x * 2.2) * (0.6 + 2.6 * tail * tail) + 0.5 * tail * tail * sin(0.21 * act[1]));
    } else if (kind === kinds.tree) {
      // It grows, and then there is wind in it.
      const late = at[k + 3] - 1,
        up = smooth(0.55 * late, 0.55 * late + 0.45, act[2]);
      const wind = 0.045 * act[0] * smooth(0.3, 2.3, y) * sin(1.1 * act[1] - 1.4 * y);
      x = x * up - 0.12 + wind;
      z = z * up + 0.1;
      y *= up;
    }
    if (kind === kinds.violin && at[k + 3] > 1.5)
      z += 0.03 * played * sin(PI * clamp((x + 0.18) / 3.22)) * sin(clock * 47 + at[k + 3]);
    const a = pose[2];
    p[0] = act[3] * (cos(a) * x + sin(a) * z) + pose[0];
    p[2] = act[3] * (cos(a) * z - sin(a) * x) + pose[1];
    p[1] = act[3] * y + pose[3];
  } else {
    p[0] = x;
    p[1] = y;
    p[2] = z;
  }
}

// The same plate, seen a little more from above, with fewer grains.
export function cymatics({ c, clock, w, h, m, design, colors, mass, punch, cache, rect, spot, gradient }) {
  cache.work ??= sands.steps(cache, design);
  if (!cache.show) spend(cache.work, 9);
  const { show, air, omen } = cache;
  const dt = clamp(clock - (cache.at ?? clock), 0, 0.05);
  cache.at = clock;
  if (show) {
    cache.low ??= punch[0];
    if (punch[0] - cache.low > 0.2) air.beats++;
    cache.low += (punch[0] - cache.low) * 4 * dt;
    cache.age = (cache.age ?? 0) + dt;
    const age = (cache.age % 70) - 30;
    omen.value.y = age >= 0 && age < 15 ? age : -1;
    omen.value.z = Math.floor((cache.age + 40) / 70);
    show.step(dt, punch, mass);
  }
  const wide = show ? smooth(0, 1, show.wide) : 0,
    stands = show ? smooth(0, 1, show.stands) : 0;
  const scale = mix(mix(330, 215, stands), 232, wide);
  // The bench: old boards under a lamp.
  rect(-1.6 * w, -1.6 * h, 3.2 * w, 3.2 * h, '#1c0e07');
  spot(-120, -60, 900, '#8a5228c0');
  c.lineWidth = 3;
  c.strokeStyle = '#120804';
  for (let y = -930; y < 1000; y += 124) {
    c.beginPath();
    c.moveTo(-1.6 * w, y);
    c.lineTo(1.6 * w, y - 70);
    c.stroke();
  }
  c.save();
  c.translate(-1.1 * wide * scale, 20 + 175 * stands);
  c.rotate(0.05 * sin(0.1 * clock) * (1 - wide));
  cache.edge ??= outline();
  const shape = (line, down) => {
    c.beginPath();
    for (const [x, z] of line) c.lineTo(x * scale, z * scale * flat + down);
  };
  const board = (down, fill) => {
    shape(cache.edge, down);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  c.translate(90, 0);
  board(150, '#000000a0');
  c.translate(-90, 0);
  board(16, '#2a0c05');
  board(0, gradient(-1.8 * scale, -scale, 1.8 * scale, scale, '#8a3312', '#6d2309', '#3f1306'));
  c.lineCap = c.lineJoin = 'round';
  c.save();
  c.scale(0.955, 0.945);
  shape(cache.edge, 0);
  c.closePath();
  c.restore();
  c.strokeStyle = '#1a0804';
  c.lineWidth = 3;
  c.stroke();
  for (const side of [1, -1]) {
    const line = fHole(side);
    shape(line, 0);
    c.strokeStyle = '#090302';
    c.lineWidth = 0.045 * scale;
    c.stroke();
    for (const [x, z] of [line[0], line.at(-1)]) {
      c.beginPath();
      c.arc(x * scale, z * scale * flat, 0.05 * scale, 0, 7);
      c.fillStyle = '#090302';
      c.fill();
    }
  }
  if (show) {
    grains(c, show, clock, scale, colors, m);
    if (show.bowed > 0) stick(c, show, scale);
  }
  c.restore();
}

function grains(c, show, clock, scale, colors, m) {
  const { from, to, go, high, shake, played } = show;
  // A standing tree is seen more from the side.
  const rise = mix(tall, 0.88, smooth(0, 1, show.stands));
  const piles = [[], [], [], [], []];
  const shade = [];
  for (let i = 0; i < GRAINS; i += every) {
    const k = 4 * i,
      dice = (i * 0.754877666) % 1,
      e = smooth(0, 1, go * 1.45 - 0.45 * dice);
    let x = 0,
      y = 0,
      z = 0;
    if (e < 1) {
      seat(from, k, clock, played);
      x = p[0] * (1 - e);
      y = p[1] * (1 - e);
      z = p[2] * (1 - e);
    }
    if (e > 0) {
      seat(to, k, clock, played);
      x += p[0] * e;
      y += p[1] * e;
      z += p[2] * e;
    }
    y += 4 * e * (1 - e) * high * (0.25 + ((dice * 7.31) % 1)) + 0.07 * shake * ((dice * 13.7) % 1) ** 2;
    shade.push(x + 0.9 * y, z + 0.32 * y);
    const tint = (e > 0.5 ? to : from).sand.lie[k + 2];
    piles[tint < -0.9 ? 3 : tint < -0.2 ? 4 : tint < 0.3 ? 0 : tint < 0.68 ? 1 : 2].push(
      x,
      z * flat - rise * y,
    );
  }
  const s = 0.021 * scale;
  c.fillStyle = '#00000070';
  for (let i = 0; i < shade.length; i += 2)
    c.fillRect(shade[i] * scale - s / 2, shade[i + 1] * scale * flat - s / 2, s, s);
  piles.forEach((pile, k) => {
    c.fillStyle = ['#f2dcae', colors[2], colors[1], '#a8561f', '#eab25e'][k];
    for (let i = 0; i < pile.length; i += 2)
      c.fillRect(pile[i] * scale - s / 2, pile[i + 1] * scale - s / 2, s, s);
  });
  // Some flash with the high notes.
  c.fillStyle = '#ffffff';
  const pile = piles[0];
  for (let i = 0; i < 40 * m[10]; i++) {
    const k = 2 * Math.floor((((i * 0.618 + Math.floor(clock * 6) * 0.37) % 1) * pile.length) / 2);
    c.fillRect(pile[k] * scale - s * 0.7, pile[k + 1] * scale - s * 0.7, s * 1.4, s * 1.4);
  }
}

function stick(c, show, scale) {
  const come = 1 - smooth(0, 1, show.bowed);
  c.save();
  c.translate(0.1 * scale, (show.stroke + 4.5 * come) * scale * flat - 0.38 * scale * tall);
  c.rotate(0.05 + 0.1 * show.lean);
  const long = 2.15 * scale * flat;
  const line = (x0, y0, x1, y1, color, wide) => {
    c.strokeStyle = color;
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  };
  line(0, -long + 8, 0, long - 8, '#eee3cb', 9);
  line(-11, -long - 8, -11, long + 40, '#8c2f12', 8);
  line(-11, -long - 8, 0, -long + 6, '#8c2f12', 8);
  line(-6, long - 16, -6, long + 30, '#15110f', 17);
  line(-11, long + 44, -11, long + 58, '#c9cbd2', 9);
  c.restore();
}
