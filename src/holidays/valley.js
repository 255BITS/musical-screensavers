import { clamp, random, smooth, wrap } from '../random.js';
import { silk } from './glaze.js';
import { paperSleigh } from './paper-sleigh.js';
import { express } from './miniature.js';
import { giantKitten, overhead, paperSteam } from './paper-steam.js';
import { flurries, samples, scissors, sheet, star } from './cutouts.js';

const { sin, cos } = Math;
const waterline = 162;

function mountains(d, rng) {
  const { polygon, rect, gradient, fir } = d;
  for (let k = 0; k < 2; k++) {
    const face = k ? '#28416b' : '#425688';
    const snow = k ? '#7893bf' : '#90b1d1';
    const night = k ? '#192d51' : '#344772';
    for (let i = -8; i <= 8; i++) {
      const x = i * 224 + rng() * 130;
      const y = (k ? -31 : -137) + rng() * 91 + 57 * cos(x * 0.008);
      const w = 184 + rng() * 108;
      const b = y + 86;
      const a = x + w * 0.31;
      polygon(face, x - w, 192, x - w * 0.61, b + 39, x, y, x + w, 192);
      polygon(night, x, y, a, b - 19, x + w, 192, x + 21, 192, x - 13, b + 13, x + 17, b - 15);
      polygon(
        snow,
        x - w * 0.69,
        b + 68,
        x - w * 0.61,
        b + 39,
        x,
        y,
        x + 17,
        b - 15,
        x - 13,
        b + 13,
        x - 4,
        b - 34,
        x - 36,
        b - 27,
        x - 34,
        b - 51,
      );
      polygon('#c1e1ea72', x, y, a, b - 19, a + 33, b + 30, x + 36, b - 23, x + 25, b - 31);
    }
    rect(-1680, 18, 3360, 162, gradient(0, 18, 0, 171, '#658daf00', k ? '#618bbb' : '#899ed0'));
  }
  for (let i = -1700; i < 1700; i += 6 + rng() * 9) {
    const y = 128 - 31 * cos(i * 0.0061) - 14 * sin(i * 0.019);
    fir(i, y, 0.309 + 0.461 * rng(), '#193457', '#6787ae');
    rect(i - 16, y - 12, 32, 193 - y, '#193457');
  }
  polygon('#667fa0', -1700, 174, -1700, 131, -740, 112, 21, 125, 978, 97, 1700, 137, 1700, 174);
}

function cottage(d, x, y, s, hue, tower) {
  const { c, rect, polygon, line, box, spot, oval } = d;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  rect(-32, -53, 81, 54, hue);
  rect(10, -53, 39, 54, '#172548');
  polygon(hue, -32, -49, -10, -81, 14, -49);
  rect(23, -86, 9, 31, '#683542');
  rect(20, -89, 15, 6, '#b8cfec');
  polygon('#12253d', -42, -47, -9, -86, 26, -86, 58, -47, 8, -47, -10, -73, -27, -46);
  polygon('#d2e6ec', -44, -50, -10, -89, 26, -89, 59, -50, 19, -50, -10, -82, -36, -49);
  polygon('#97bce1', -8, -85, 24, -85, 53, -55, 20, -55);
  rect(-18, -23, 13, 24, '#101d36');
  for (const [a, b] of [
    [-27, -16],
    [-15, -51],
    [19, -32],
    [33, -32],
    [0, -20],
  ]) {
    spot(a + 4, b + 6, 25, '#ff842f9c');
    box(a, b, 7, 12, 1.4, '#ffcf7d');
    line(a + 3, b, a + 3, b + 12, '#753143', 1);
    line(a, b + 5, a + 7, b + 5, '#753143', 1);
  }
  if (tower) {
    rect(12, -125, 31, 126, '#572f43');
    rect(34, -125, 9, 126, '#251f39');
    polygon('#13223c', 4, -124, 28, -184, 51, -124);
    polygon('#b4d8ee', 4, -124, 28, -184, 26, -154, 16, -129);
    star(d, 28, -183, 8, '#fff2b8');
    oval(26, -101, 12, 12, '#ffdc8c');
    line(26, -101, 26, -110, '#73362a', 2);
    line(26, -101, 21, -97, '#73362a', 2);
    for (let j = 0; j < 3; j++) rect(18 + 6 * j, -76, 3, 14, '#fcbe59');
  }
  oval(9, 0, 52, 4, '#bfd9eb');
  c.restore();
}

function hillside(nets, seed) {
  const rng = random(seed ^ 17361);
  const houses = samples(nets.village, 29, seed ^ 121);
  const lights = [];
  const picture = sheet(3136, 1000, (d) => {
    mountains(d, rng);
    for (let i = 0; i < 29; i++) {
      const f = houses[i];
      const x = (i - 14) * 105 + 27 * f[0],
        y = 121 + 17 * f[1];
      const s = 0.75 + 0.28 * f[5];
      if (f[6] > -0.58) {
        cottage(d, x, y, s, f[3] > 0 ? '#5e353e' : '#833f3f', i === 10 || i === 20);
        lights.push([x, y - 23 * s, 19 * f[2]]);
      }
      d.fir(x - 48, y + 2, s * 1.16, '#162e4a', '#a5c4db');
      d.fir(x + 42, y + 6, s * 0.681, '#0b233d', '#91aeca');
    }
    d.oval(0, 145, 2420, 14, '#adcde0');
    for (let i = 0; i < 91; i++) {
      const x = rng() * 3058 - 1529;
      d.fir(x, 153, 0.32 + rng() * 0.47, '#09203c', '#7b9ec0');
    }
    d.rect(-1568, 151, 3136, 14, '#122237');
    d.rect(-1568, 149, 3136, 4, '#89accb');
  });
  return ({ c, spot, rect }, x, air) => {
    c.save();
    c.translate(x, 0);
    c.drawImage(picture, 0, 284, 3136, 382, -1568, -216, 3136, 382);
    c.globalCompositeOperation = 'lighter';
    for (const [a, b, phase] of lights) {
      const p = 0.5 + 0.42 * sin(air.phase * 2.1 + phase);
      c.globalAlpha = 0.52 + p * 0.26;
      spot(a, b, 21 + 16 * p + air.swell * 14, '#ff8e2953');
      rect(a - 1, b - 2, 3, 4, '#ffce65');
    }
    c.restore();
  };
}

function night(nets, seed) {
  const rng = random(seed ^ 767);
  const f = nets.veil.sample(rng);
  const x = (f[2] > 0.16 ? -1 : 1) * (356 + 92 * f[6]),
    y = -279 + 69 * f[1];
  return sheet(2600, 1100, ({ rect, spot, gradient, oval }) => {
    rect(-1300, -550, 2600, 1100, gradient(0, -543, 0, 165, '#060e2e', '#162c5a', '#476d92', '#fa9779'));
    for (let i = 0; i < 1980; i++) {
      const a = rng() * 2600 - 1300,
        b = rng() * 640 - 515;
      const r = 0.4 + 1.6 * rng();
      rect(a, b, r, r, i % 2 ? '#b0daf68d' : '#ffe4bd82');
      if (i % 65 === 0) spot(a, b, 8, '#57abff87');
    }
    spot(x, y, 202, '#8ebac555');
    spot(x, y, 93, '#fcedce77');
    oval(x, y, 53, 53, gradient(x, y - 56, x, y + 60, '#fffaea', '#ffe8ad'));
    for (let i = 0; i < 18; i++) {
      const a = 123 * i,
        r = rng() * 44;
      oval(x + r * cos(a), y + r * sin(a), 2 + rng() * 7, 1 + rng() * 6, '#e6b68829');
    }
  });
}

// Three translucent ribbons of light. Veil samples set their individual
// creases and Undertow bends the whole curtain with the previous phrase.
function curtains(nets, seed) {
  const folds = samples(nets.veil, 288, seed ^ 341);
  const beams = silk(288, -550, 10, [
    [0, 0],
    [1 / 3, 0.141],
    [2 / 3, 0.549],
    [1, 0],
  ]);
  const colors = [
    [80, 238, 255],
    [138, 255, 218],
    [152, 116, 255],
  ];
  return ({ c, spot, line }, air, { wind, course, light }) => {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const t = air.phase;
    beams.clear();
    for (let j = 0; j < 3; j++) {
      const [r, g, b] = colors[j];
      const x0 = -1286;
      let drift = 0;
      for (let i = 0; i < 288; i++) {
        const x = x0 + 9 * i;
        const f = folds[(i + 84 * j) % 288];
        drift = 0.837 * drift + 0.163 * f[0];
        const a = x * 0.0041 + 0.632 * t + 0.56 * j + 0.587 * wind[1];
        const y =
          -309 +
          66 * sin(a + 0.289 * cos(2 * a)) +
          25 * sin(x * 0.011 - t * 0.78) +
          14 * drift +
          23 * j +
          21 * wind[2];
        const h =
          203 +
          31 * air.stroke.part(1, i / 288, x / 1400) +
          34 * f[3] +
          51 * sin(x * 0.0129 + t) +
          22 * air.swell +
          16 * wind[0];
        const alpha = clamp(0.149 + 0.112 * f[1] + 0.096 * sin(2 * a + f[4]) + 0.037 * air.shine);
        beams.veil(i, y - 0.65 * h, h, 1.634 * alpha, r, g, b);
      }
    }
    beams.show(c, -1286, 2592);
    if (light[1] > 0) {
      for (let i = 0; i <= 24; i++) {
        const u = light[0] - 0.008 * i;
        const x = (course[0] + u * course[1]) * 2100,
          y = (u * course[3] - course[2]) * 1020 + 29 * sin(u * 2.54);
        c.globalAlpha = clamp((1 - i / 24) * light[1] * light[2]);
        line(x, y, x - course[1] * 18, y - course[3] * 8.3, '#ffeca7', 2.81 - i * 0.1);
        if (i === 0) spot(x, y, 19, '#f8eedd');
      }
    }
    c.restore();
  };
}

function ripples(nets, seed) {
  const bands = samples(nets.swell, 500, seed ^ 5397);
  // Reflect a single low-resolution copy. Never read pixels back to JS.
  const pool = document.createElement('canvas');
  pool.width = 880;
  pool.height = 364;
  const mirror = pool.getContext('2d', { alpha: false });
  const wet = scissors(mirror);
  return ({ c, rect, gradient }, air, weather, width, height, guest) => {
    const s = c.canvas.height / height;
    const base = height * 0.5 + waterline;
    if (base >= height) return;
    mirror.drawImage(c.canvas, 0, 0, c.canvas.width, s * base, 0, 0, 880, 364);
    if (guest) {
      // Somebody whom only the water has seen so far.
      mirror.save();
      mirror.setTransform(880 / width, 0, 0, 364 / base, 440, (182 * height) / base);
      guest(wet);
      mirror.restore();
    }
    c.save();
    c.translate(0, waterline);
    rect(-width * 0.5, 0, width, height, gradient(0, 0, 0, 320, '#1c3453', '#06132b'));
    const t = air.phase;
    const depth = height - base;
    for (let i = 0; i < 108; i++) {
      const y = (depth * i) / 108;
      const f = bands[i];
      const d = y / depth;
      const dy = depth / 108;
      const src = (1 - (y * 1.134 + 0.66 * sin(y * 0.23 + t) + dy * 1.32) / base) * 364;
      const bend = air.stroke;
      const x =
        14 * bend.at(0, d) * sin(0.21 * i) +
        9 * bend.part(2, d, 0.071 * i) +
        (1 + 5 * d) * (sin(i * 0.68 + t * 1.36 + weather.wind[2]) + f[0] * 1.4 * cos(t * 1.77 + i));
      c.globalAlpha = 0.411 - 0.292 * d;
      c.drawImage(
        pool,
        0,
        Math.max(0, src),
        880,
        Math.min(364, Math.ceil(((dy * 364) / base) * 1.348)),
        x - width * 0.5 - 14,
        y,
        width + 28,
        dy + 0.91,
      );
    }
    for (let i = 0; i < bands.length; i++) {
      const f = bands[i];
      const u = wrap(173 * i + f[0] * 450 + 16 * sin(t + 5 * f[1]), 2380) - 1190;
      const y = wrap(93 * i + 54 * f[2] + 2 * sin(i * 0.25 + t * 1.41), 348);
      c.globalAlpha = clamp(0.21 + 0.142 * f[3] + 0.09 * cos(t + f[4] * 3.7));
      rect(u, y, (1 + y * 0.004) * (6 + 4 * f[6]), 0.66 + 0.006 * y, i % 8 ? '#73bcec' : '#ffdead');
    }
    c.globalAlpha = 0.72;
    rect(-width * 0.5, 0, width, 2, '#849ec9');
    c.restore();
  };
}

export function valley(models, seed, name) {
  const { nets } = models;
  const train = name === 'railway' ? express(nets, seed) : null;
  const steam = train && paperSteam(seed);
  const sleigh = train ? null : paperSleigh();
  let start = 0,
    road = null;
  const sky = night(nets, seed);
  const veil = curtains(nets, seed);
  const village = hillside(nets, seed);
  const lake = ripples(nets, seed);
  const snow = flurries(nets.frost, seed);
  return {
    begin(row) {
      start = row.start;
      road = null;
      train?.begin(row);
      steam?.begin(row.start + 0.9);
      sleigh?.begin(row.start);
    },
    step(dt, air, t) {
      if (road?.over) {
        start = t;
        train.begin({ start, length: 30 }, road.pan);
        steam.begin(t + 3);
        road = null;
      }
      train?.update(t, air);
      steam?.step(t, air);
      if (train && t - start > 12.5 && t - start < 14) steam.strike(t, 0.1, 0.05);
      if (road?.nose > 1500) steam.leave(t);
    },
    paint(d, air, take, weather, t, width, height) {
      const { c } = d;
      road = train ? train.position(t, width) : null;
      const dx = road ? -0.109 * road.pan : 65 * take.shot[4];
      c.save();
      const zoom = 1.051 + 0.049 * clamp(take.shot[6], -1, 1);
      c.scale(zoom, zoom);
      c.drawImage(sky, 0, 0, 2600, 724, -1300 + dx * 0.127, -550, 2600, 724);
      veil(d, air, weather);
      // Once in a visit the kitten finds the valley under his tree.
      const age = t - start;
      const up = train ? smooth(8, 10.6, age) * smooth(18, 15.6, age) : 0;
      // Leave the middle of the sky to the greeting.
      const run =
        Math.min(330, width * 0.17) +
        40 * sin(0.21 * t) +
        Math.min(330, width * 0.13) * smooth(15, 18.5, age);
      const hit = smooth(12, 12.5, age) * smooth(13.9, 13.1, age);
      if (up > 0) giantKitten(d, t, up, road.sign, air.stroke, hit);
      village(d, dx, air);
      steam?.draw(
        d,
        t,
        [road?.funnel, -143],
        road && road.sign * (run - 0.62 * run * up),
        -238 - 40 * up,
        118,
        road?.sign,
      );
      if (train) train.draw(d, air, road, t);
      else {
        sleigh.wake(d, t, air);
        sleigh.team(d, t, air, false);
      }
      c.restore();
      lake(d, air, weather, width, height, sleigh && ((pad) => sleigh.team(pad, t, air, true)));
      snow(d, air, weather.wind, road?.pan);
      overhead(d, up, width, height);
    },
    get consist() {
      return train?.consist;
    },
  };
}
