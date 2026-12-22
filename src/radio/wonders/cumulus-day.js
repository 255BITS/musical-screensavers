import { color } from '../../world.js';
import { mix, smooth } from '../../random.js';

// A day in four minutes. The sun is always behind the flock. Each hour: seconds, height of the sun, then the colors.
// Linear light, so a number above one is brighter than paper.
const hours = [
  // noon
  {
    at: 0,
    rise: 0.8,
    zenith: [0x0a55c4, 0.6],
    middle: [0x2f86e6, 0.8],
    low: [0xa9d8f6, 0.9],
    sun: [0xfff0d8, 0.98],
    sky: [0x6aa4f6, 0.45],
    ground: [0x6c86c4, 0.31],
    land: [0x6fa03a, 0.8],
    night: 0,
    silver: 1.5,
  },
  // late afternoon
  {
    at: 44,
    rise: 0.5,
    zenith: [0x145cba, 0.62],
    middle: [0x4a96dd, 0.85],
    low: [0xf6e2b4, 0.95],
    sun: [0xffe0b4, 1.02],
    sky: [0x74a2ee, 0.41],
    ground: [0x8088b6, 0.29],
    land: [0x86a136, 0.8],
    night: 0,
    silver: 1.7,
  },
  // golden hour
  {
    at: 78,
    rise: 0.1,
    zenith: [0x24509c, 0.6],
    middle: [0x89a4c0, 0.8],
    low: [0xffb672, 1.02],
    sun: [0xffb06a, 1.08],
    sky: [0x7a93e0, 0.33],
    ground: [0x9a78a0, 0.25],
    land: [0x8f9a30, 0.78],
    night: 0,
    silver: 2,
  },
  // the sun goes
  {
    at: 108,
    rise: -0.36,
    zenith: [0x2b3f92, 0.5],
    middle: [0x9a78b8, 0.72],
    low: [0xff8f5a, 1.05],
    sun: [0xff8052, 1.12],
    sky: [0x6272d2, 0.32],
    ground: [0x7a55a0, 0.22],
    land: [0x6c783a, 0.62],
    night: 0.12,
    silver: 1.5,
  },
  // pink dusk
  {
    at: 132,
    rise: -0.62,
    zenith: [0x1b2470, 0.45],
    middle: [0x7f5fb4, 0.6],
    low: [0xff8a96, 0.9],
    sun: [0xff7a7c, 0.92],
    sky: [0x4c5cc8, 0.32],
    ground: [0x4c459c, 0.2],
    land: [0x4a5c5c, 0.52],
    night: 0.6,
    silver: 1,
  },
  // blue hour with a moon
  {
    at: 164,
    rise: -0.8,
    zenith: [0x0a1450, 0.4],
    middle: [0x27409a, 0.45],
    low: [0x7f86cc, 0.5],
    sun: [0xb9cfff, 0.41],
    sky: [0x3b50a4, 0.24],
    ground: [0x343a78, 0.19],
    land: [0x24406a, 0.42],
    night: 1,
    silver: 1.6,
  },
  // first light
  {
    at: 204,
    rise: -0.3,
    zenith: [0x24489c, 0.5],
    middle: [0x86a0d8, 0.68],
    low: [0xffc3a0, 0.95],
    sun: [0xffb48c, 0.78],
    sky: [0x7d92d6, 0.32],
    ground: [0x8f7fa6, 0.25],
    land: [0x5f8250, 0.62],
    night: 0.15,
    silver: 1.3,
  },
];
const length = 236;
const tints = ['zenith', 'middle', 'low', 'sun', 'sky', 'ground', 'land'];
const wheel = hours.map((hour) => {
  const h = { ...hour };
  for (const key of tints) h[key] = color(...hour[key]);
  return h;
});

export function daylight() {
  const now = { rise: 0, night: 0, silver: 0 };
  for (const key of tints) now[key] = color(0);
  return (seconds) => {
    const t = ((seconds % length) + length) % length;
    let i = wheel.length - 1;
    while (wheel[i].at > t) i--;
    const a = wheel[i],
      b = wheel[(i + 1) % wheel.length];
    const k = smooth(0, 1, (t - a.at) / ((b.at || length) - a.at));
    for (const key of tints) now[key].copy(a[key]).lerp(b[key], k);
    for (const key of ['rise', 'night', 'silver']) now[key] = mix(a[key], b[key], k);
    return now;
  };
}
