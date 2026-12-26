import { clamp, mix, random, smooth } from '../../../random.js';
import { Carver, sphere } from '../reliquary-net.js';
import { figures, names } from '../reliquary-walk.js';

const { sin, cos, floor, min, max, PI } = Math;
const count = 5200,
  stay = 8,
  long = 5, // Seconds from one figure to the next
  shades = 28;

// Lit by a lamp, and by a cold edge from the other side.
const paints = [
  { lit: [236, 208, 164], dark: [22, 15, 17], edge: [64, 96, 214], beam: '#c98a4a' },
  { lit: [214, 120, 48], dark: [20, 7, 8], edge: [116, 50, 214], beam: '#b06a34' },
  { lit: [150, 172, 220], dark: [8, 9, 16], edge: [226, 34, 26], beam: '#5a74b4' },
];

function hangUp({ design, nets }) {
  const rng = random(1 + floor(1e4 * (1 + design[3])));
  const net = new Carver(nets['reliquary-stone'].bytes);
  const deck = names
    .map((name, i) => [name === 'deathhead' ? 0 : rng(), i])
    .filter(([, i]) => figures[names[i]]);
  deck.sort((a, b) => a[0] - b[0]);
  const paint = paints[floor(rng() * paints.length)];
  const tones = Array.from({ length: 2 * shades }, (_, i) => {
    const light = (i % shades) / (shades - 1);
    return `rgb(${paint.dark.map((v, k) => floor(mix(v, paint.lit[k], light) + (i < shades ? 0 : 0.42) * paint.edge[k])).map((v) => min(255, v))})`;
  });
  return { net, deck: deck.map(([, i]) => i), paint, tones, seat: sphere(count), made: new Map(), order: [] };
}

// The network thinks on the processor here, a few grains in every picture.
function think({ net, deck, made, seat }, now) {
  let budget = made.size ? 60 : 900;
  for (const n of [now, now + 1]) {
    let figure = made.get(n);
    if (!figure) {
      const k = deck[n % deck.length],
        [left, right, foot, top] = net.reach[k];
      const size = min(1.9 / (top - foot), 2.6 / (right - left));
      figure = { k, done: 0, data: new Float32Array(7 * count), foot, top, size, x: (left + right) / 2 };
      made.set(n, figure);
    }
    for (; budget && figure.done < count; budget--, figure.done++)
      net.carve(figure.k, seat.subarray(4 * figure.done, 4 * figure.done + 3), figure.data, 7 * figure.done);
  }
  for (const n of made.keys()) if (n < now || n > now + 1) made.delete(n);
}

// The same dust, drawn with a few thousand grains.
export function reliquary({ c, musicalTime: t, clock, w, h, m, meter, nets, design, punch, cache, rect, gradient, spot }) {
  const play = (cache.reliquary ??= hangUp({ design, nets }));
  const { paint, tones, made, order } = play;
  // Wait for a phrase and a completed second carving before the dust
  // leaves its seat. Once it does, finish settling even if the music ends.
  const dt = clamp(clock - (play.at ?? clock), 0, 0.15);
  play.at = clock;
  play.age ??= 0;
  play.index ??= 0;
  play.floor ??= 0;
  const attack = punch[0] - play.floor;
  play.floor += attack * -Math.expm1(-3 * dt);
  const struck = meter.activity > 0.48 && (attack > 0.16 || meter.drive > 0.52);
  if (play.age < stay) play.age = min(stay, play.age + dt);
  else if (play.age > stay || (struck && made.get(play.index + 1)?.done === count)) play.age += dt;
  if (play.age >= stay + long) {
    play.age = 0;
    play.index++;
  }
  const now = play.index,
    u = (play.age - stay) / long;
  think(play, now);
  rect(-1.4 * w, -1.4 * h, 2.8 * w, 2.8 * h, gradient(0, -h, 0, h, '#0b0a12', '#060409', '#020103'));
  // Lamplight through a high window.
  c.save();
  c.globalCompositeOperation = 'lighter';
  const lean = 0.42 + 0.06 * sin(0.09 * t);
  c.fillStyle = gradient(0, -h, 0, h, paint.beam + '0c', paint.beam + '05', paint.beam + '00');
  for (const [x, wide] of [
    [-380, 110],
    [-120, 170],
    [150, 110],
  ])
    for (let k = 1; k <= 7; k++) {
      const top = 0.07 * k * wide,
        low = 0.18 * k * wide,
        far = x + lean * 2 * h;
      c.beginPath();
      c.moveTo(x - top, -1.2 * h);
      c.lineTo(x + top, -1.2 * h);
      c.lineTo(far + low, 1.2 * h);
      c.lineTo(far - low, 1.2 * h);
      c.closePath();
      c.fill();
    }
  c.restore();
  spot(0, 0, 520, paint.beam + '1c');

  const pair = [made.get(now), made.get(now + 1)].map((figure) => {
    const turn = -0.35 - figures[names[figure.k]].yaw + 0.25 * sin(0.21 * t + figure.k);
    return { ...figure, cs: cos(turn), sn: sin(turn) };
  });
  const stand = ({ data, size, x, foot, top, cs, sn }, i) => {
    const o = 7 * i,
      px = (data[o] - x) * size,
      pz = data[o + 2] * size;
    return [
      px * cs - pz * sn,
      (data[o + 1] - (foot + top) / 2) * size,
      pz * cs + px * sn,
      data[o + 3] * cs - data[o + 5] * sn,
      data[o + 4],
      data[o + 5] * cs + data[o + 3] * sn,
    ];
  };
  const scale = 330 * (1 + 0.03 * punch[0]);
  order.length = 0;
  for (let i = 0; i < count; i++) {
    if (i >= pair[0].done) break;
    const height = ({ data, foot, top }) => clamp((data[7 * i + 1] - foot) / (top - foot));
    const rag = (i * 0.618) % 1;
    // The head goes first, and closes first.
    const leaves = 0.02 + 0.36 * (1 - height(pair[0])) + 0.1 * rag,
      lands = max(0.5 + 0.36 * (1 - height(pair[1])) + 0.12 * rag, leaves + 0.3);
    const e = i < pair[1].done ? smooth(leaves, lands, u) : 0;
    const p = stand(pair[e < 1 ? 0 : 1], i);
    const fly = sin(PI * e) * (e < 1);
    if (fly) {
      const b = stand(pair[1], i),
        a = 2 * PI * e,
        out = 1 + fly * (0.1 + 0.8 * ((i * 0.3247) % 1));
      for (let k = 0; k < 3; k++) p[k] = mix(p[k], b[k], e);
      const [x, , z] = p;
      p[0] = (x * cos(a) - z * sin(a)) * out;
      p[2] = (z * cos(a) + x * sin(a)) * out;
      p[1] += fly * (((i * 0.7548) % 1) - 0.5);
    }
    if (pair[e < 1 ? 0 : 1].data[7 * i + 6] > 0) order.push([...p, i, fly]);
  }
  order.sort((p, q) => p[2] - q[2]);
  for (const [px, py, pz, nx, ny, nz, i, fly] of order) {
    if (nz < -0.35 && !fly) continue;
    const near = 1 / (1 - 0.16 * pz),
      size = mix(8 + 3 * ((i * 0.618) % 1), 1.6, min(1, 4 * fly)) * near;
    const lit = clamp(0.4 * ny - 0.85 * nx + 0.25 * nz + 0.06 * m[i % 12]) ** 1.3 * (0.75 + 0.25 * pz);
    const edge = nx - 0.5 * ny > 0.8 ? shades : 0;
    c.fillStyle = tones[edge + floor(clamp(max(lit, fly)) * (shades - 1))];
    c.beginPath();
    c.ellipse(
      px * scale * near,
      10 - py * scale * near,
      size * (fly ? 1 : 0.45 + 0.55 * nz ** 2),
      size,
      Math.atan2(-ny, nx),
      0,
      2 * PI,
    );
    c.fill();
  }
  // Grains that have not found a place.
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 160; i++) {
    const far = 280 + 300 * ((i * 0.618) % 1),
      u = i * 2.4 + 0.05 * t * (1 + (i % 3));
    c.globalAlpha = 0.25 + 0.4 * m[i % 12];
    c.fillStyle = paint.beam;
    c.fillRect(far * cos(u), 0.62 * far * sin(u) - 20 * sin(0.3 * t + i), 2, 2);
  }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
}
