import { TAU, clamp, random, smooth, wrap } from '../random.js';
import { tabbyPerformance, visitorFields } from '../tabby.js';
import { bauble, samples, sheet, star } from './cutouts.js';
import { aim, kitten } from './kitten.js';
import { dreamCue, longNap } from '../drowse.js';
import { paperDream } from './paper-dream.js';

const { sin, cos } = Math;
const berry = '#b5273e',
  snow = '#ffe8bd',
  dark = '#221329',
  floor = 127;
const lanterns = ['#ffd174', '#ff7a54', '#78e9c5', '#ffd07c', '#e6697d'];
const colors = [berry, '#336068', '#c05f37', '#235247', '#df9344'];

function pane(d) {
  const { rect, gradient, spot, oval, fir, line, box } = d;
  box(-892, -464, 394, 540, 24, dark);
  rect(-868, -440, 346, 486, gradient(0, -440, 0, 0, '#142353', '#524573', '#7496ad'));
  spot(-736, -312, 128, '#ffa66c28');
  oval(-736, -312, 59, 59, '#ffdea9');
  rect(-868, -27, 346, 66, '#797d9f');
  for (let i = 0; i < 7; i++) fir(-839 + i * 48, 24, 1.33 + 0.32 * sin(i * 4.61), '#1c3451', '#8ea3c1');
  for (let i = 0; i < 3; i++) {
    const y = -439 + 237 * i;
    line(-868, y, -522, y, '#573049', 19);
    line(-868, y - 9, -522, y - 9, '#a55c54', 3);
  }
  line(-700, -441, -700, 36, '#543243', 18);
  box(-915, 27, 436, 34, 6, '#713b43');
  rect(-909, 27, 426, 5, '#d88962');
}

function mantel(d, rng) {
  const { c, box, rect, line, oval, polygon, path, spot, gradient } = d;
  const bricks = ['#632d40', '#864043', '#743243', '#803b47', '#4e2539'];
  c.save();
  c.translate(-162, 0);
  rect(-297, -527, 594, 620, '#311a2a');
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < 7; j++) {
      const x = (i % 2 ? 0 : 42) + j * 84 - 295;
      const y = i * 36 - 522;
      if (x < 253) box(x, y, 81, 33, 4, bricks[Math.floor(rng() * 5)]);
    }
  }
  const color = gradient(0, -229, 0, 121, '#452036', '#301527', '#a6351d');
  box(-242, -245, 484, 370, 112, '#2d1524');
  box(-226, -237, 452, 352, 107, '#a7553a');
  box(-218, -226, 436, 357, 105, color);
  path('#f78c48', 'M-216 104V-114Q-216-225-109-225H108Q218-225 218-114V104', 4);
  box(-333, 93, 666, 71, 11, '#4d2637');
  box(-337, 85, 674, 25, 7, '#c06748');
  rect(-328, 86, 655, 5, '#efaa61');
  box(-348, -338, 696, 47, 7, '#3d1926');
  rect(-341, -331, 681, 14, '#ae543b');
  rect(-334, -326, 666, 3, '#ffb565');
  for (let i = -2; i <= 2; i++) {
    if (!i) continue;
    const x = i * 114;
    const y = -416 + rng() * 29;
    rect(x - 9, y, 18, -338 - y, snow);
    rect(x, y, 8, -338 - y, '#ce7a4b');
    spot(x, y - 15, 53, '#ffb546b5');
    oval(x, y - 14, 5, 11, '#ffed9f');
  }
  oval(0, -414, 87, 87, dark);
  oval(0, -414, 78, 78, '#cf7e34');
  oval(0, -414, 64, 64, '#f2b66c');
  for (let i = 0; i < 12; i++)
    oval(53 * cos((i * TAU) / 12), -414 + 53 * sin((i * TAU) / 12), 3, 3, '#712b33');
  line(0, -414, 0, -463, '#4f2c34', 5);
  line(0, -414, -30, -421, '#4f2c34', 7);
  oval(0, -414, 6, 6, berry);
  for (let i = 0; i <= 64; i++) {
    const x = i * 10 - 320;
    const y = -324 + 33 * sin((i * Math.PI) / 32) ** 2;
    oval(x, y, 15, 15, i % 2 ? '#135447' : '#183a3b');
    polygon('#40815a', x - 6, y + 6, x - 16, y + 19, x + 6, y + 9);
    if (i % 6 === 1) bauble(d, x, y + 9, 11, i % 4 === 1 ? berry : '#edbd58');
  }
  c.restore();
}

function stockings(d, stroke) {
  const { c, path, box } = d;
  for (const sign of [-1, 1]) {
    c.save();
    c.translate(sign * 256 - 162, -303);
    const swing = 0.14 * stroke.swing(sign > 0 ? 1 : 0);
    c.rotate(-sign * (0.223 + swing));
    path(sign === 1 ? berry : '#287267', 'M-25 0H28V88H53C96 88 89 142 48 141L-2 140Q-25 138-25 112Z');
    box(-32, -4, 68, 29, 7, snow);
    star(d, 0, 57, 18, snow);
    path(snow, 'M48 88C101 85 84 147 46 142Q32 115 48 88Z');
    c.restore();
  }
}

function evergreen(d, rng, lights, ornaments) {
  const { c, rect, box, path, spot, oval, gradient } = d;
  c.save();
  c.translate(486, -376);
  rect(-19, 397, 38, 145, '#723035');
  for (let i = 3; i >= 0; i--) {
    c.save();
    c.translate(0, i * 82);
    const s = 1 + i * 0.391;
    c.scale(s, s);
    path(
      gradient(0, 0, 0, 138, '#468763', '#1f5547', '#14303a'),
      'M0-17Q26 55 99 111Q55 104 57 102L65 117Q-2 134-65 117L-57 102Q-72 110-99 111Q-35 63 0-17'
    );
    path('#83a359', 'M-83 95Q0 142 81 96', 1.7);
    for (let j = 0; j < 7; j++) {
      const a = j * 0.296 + 0.69;
      const x = -83 * cos(a * 1.36 - 0.51);
      const y = 106 - 15 * (x / 83) ** 2;
      oval(x, y, 2.56, 2.56, lanterns[(j + i) % 5]);
      lights.push([486 + x * s, -376 + i * 82 + y * s, (j + i) % 5, rng() * TAU]);
    }
    for (let j = 0; j < 5; j++) {
      const x = -57 + j * 26 + 15 * rng();
      const y = 62 + 22 * rng();
      const r = 9 + rng() * 6;
      ornaments.push([486 + x * s, -376 + i * 82 + y * s - 1.66 * r, r, i, j]);
    }
    c.restore();
  }
  spot(0, 0, 99, '#ff9b3893');
  star(d, 0, -9, 45, '#ffc15c');
  star(d, 0, -9, 26, '#fff2aa');
  for (let i = 0; i < 7; i++) {
    const x = 66 * i - 148,
      y = 548 + 16 * cos(i);
    const h = 65 + 69 * rng(),
      w = 63 + 43 * rng();
    box(x - w / 2, y - h, w, h, 4, colors[i % 5]);
    rect(x - w / 2 - 3, y - h, w + 6, 15, colors[(i + 2) % 5]);
    rect(x - 7, y - h, 14, h, '#efb253');
    for (const sign of [-1, 1]) oval(x + sign * 13, y - h - 9, 16, 10, '#efb253', 5);
  }
  c.restore();
}

function room(seed, lights, ornaments) {
  const rng = random(seed ^ 512);
  return sheet(2600, 1130, (d) => {
    const { rect, line, oval, gradient, spot, box } = d;
    rect(-1300, -565, 2600, 1130, gradient(0, -500, 0, 156, '#171429', '#46203b', '#31192b'));
    for (let i = 0; i < 29; i++) {
      const x = i * 94 - 1300;
      rect(x, -563, 6, 701, '#2e172577');
      rect(x + 6, -551, 3, 666, '#b557421c');
    }
    rect(-1300, 86, 2600, 70, '#4e2436');
    rect(-1300, 91, 2600, 4, '#9c4c40');
    rect(-1300, floor, 2600, 533, gradient(0, floor, 0, 548, '#71343a', '#532739', '#251128'));
    for (let i = 0; i < 26; i++) line((i - 13) * 65, 130, (i - 13) * 149, 562, '#36172a99', 4);
    for (const y of [176, 252, 360, 518]) line(-1300, y, 1300, y, '#36172a55', 3);
    spot(-700, -217, 549, '#2b51736e');
    pane(d);
    mantel(d, rng);
    evergreen(d, rng, lights, ornaments);
    oval(-94, 402, 955, 223, '#441731');
    for (let i = 0; i < 5; i++) oval(-94, 402, 936 - 41 * i, 220 - 12 * i, i % 2 ? '#8a2d41' : '#b45540', 8);
    oval(-721, 108, 91, 34, '#342034');
    box(-765, -13, 91, 117, 11, '#361a2c');
    box(-755, -5, 70, 90, 6, '#d59147');
    rect(-723, -7, 6, 109, '#7f3e35');
    rect(-772, -24, 105, 20, '#703643');
    spot(-722, 40, 127, '#ff8f3b62');
  });
}

function chimney(nets, seed) {
  const heat = samples(nets.flame, 73, seed ^ 91);
  const sparks = samples(nets.kindle, 122, seed ^ 733);
  return (d, air, wind, t, burning) => {
    const { c, oval, spot, rect, line } = d;
    c.save();
    c.translate(-162, 41);
    c.globalAlpha = burning;
    spot(0, -61, 394, '#f7642466');
    spot(0, -41, 288 + 18 * air.swell, '#ff751a88');
    for (const f of heat) {
      const x = 162 * f[0];
      const p = wrap(0.74 * t + f[7] * 3 + f[3] * 0.55, 1);
      const y =
        14 - p * (177 + 31 * air.stroke.part(0, p, f[0]) + 53 * f[2] - Math.abs(x) * 0.31 + 28 * air.swell);
      const a =
        x +
        36 * p * air.stroke.part(1, p, f[0]) * f[2] +
        14 * p * sin(t * (2.8 + f[5]) + 3 * f[2]) +
        17 * p * wind[0];
      const h = (46 + 32 * f[3]) * (1 - p);
      c.globalAlpha = (0.81 - 0.53 * p) * burning;
      c.fillStyle = f[1] > 0.1 ? '#ffa637' : '#ff5e21';
      c.beginPath();
      c.moveTo(a - h * 0.73, y + 14);
      c.bezierCurveTo(a - h * 0.66, y - h, a - 12, y - h * 0.58, a + 24 * f[3], y - h * 1.73);
      c.bezierCurveTo(a - 6, y - h * 0.77, a + 1.33 * h, y - h * 0.17, a + h * 0.6, y + 15);
      c.fill();
    }
    c.globalAlpha = burning;
    for (let i = -3; i <= 3; i++) oval(i * 49, 6, 36, 51 + 13 * sin(t * 4.3 + i * 31), '#ffe271');
    c.globalAlpha = 1;
    for (let j = 0; j < 4; j++) {
      line(-177 + 69 * j, -20 + 18 * (j % 2), -39 + 69 * j, 22 - 26 * (j % 2), '#491936', 39);
      oval(-175 + 69 * j, -20 + 18 * (j % 2), 16, 20, '#9e4741');
      oval(-175 + 69 * j, -20 + 18 * (j % 2), 10, 13, '#692d35');
    }
    for (let i = -4; i <= 4; i++) line(i * 41, -21, i * 41, 41, dark, 9);
    rect(-202, -10, 404, 9, dark);
    c.globalCompositeOperation = 'lighter';
    for (const f of sparks) {
      const u = wrap(f[7] + air.fall * 0.39 + f[1] * 2, 1);
      const x = f[0] * 144 + sin(t * 2 + f[3] * 12) * 14 + u * 8 * wind[3];
      const y = -3 - u * (169 + 76 * air.stroke.part(2, u, f[0]) + 61 * f[6]);
      c.globalAlpha = clamp(1 - u + 0.16 * f[4]) * burning;
      rect(x, y, 2.4 + f[3], 5 + 2 * air.shine, '#ffd780');
    }
    c.restore();
  };
}

function visitor(nets, seed) {
  const guests = Object.values(visitorFields(nets, 384));
  const drift = samples(nets.frost, 384, seed ^ 143);
  return (d, p, t, wind) => {
    if (p.mote < 0.001) return;
    const { c, spot } = d;
    const [points] = guests[p.toy];
    c.save();
    c.translate(...aim(p));
    c.rotate(p.toy === 0 ? t * 0.936 : p.toy === 1 ? t * 0.517 : 0.27 * sin(0.32 * p.flap));
    const accent = p.toy === 1 ? '#ffcd57' : '#81eaff';
    c.globalAlpha = p.mote;
    spot(0, 0, 77, '#160e35b3');
    spot(0, 0, 50, accent + '51');
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 384; i++) {
      const f = drift[i],
        u = points[i * 2],
        v = points[i * 2 + 1];
      const size = 27 + p.toy * 6;
      const flap = p.toy === 2 ? cos(0.538 + 0.529 * sin(p.flap + 0.46 * v + 0.38 * wind[2])) : 1;
      const scatter = 2.2 + 47 * (1 - p.mote);
      c.globalAlpha = 0.548 * p.mote;
      c.fillStyle = p.toy === 2 && v < 0 ? '#ff772a' : accent;
      c.fillRect(u * size * flap + f[0] * scatter, -v * size + f[2] * scatter, 2.4, 2.4);
    }
    c.restore();
  };
}

export function fireside(models, seed) {
  const nets = models.nets;
  const cycle = tabbyPerformance(nets, seed);
  const bulbs = [];
  const ornaments = [];
  const background = room(seed, bulbs, ornaments);
  const flames = chimney(nets, seed);
  const guest = visitor(nets, seed);
  const snowflakes = samples(nets.frost, 116, seed ^ 302);
  const dream = paperDream();
  let cat, over, cue, music = 0;
  function begin(at, length, sound) {
    cycle.begin(...longNap(at, length), sound);
    dream.begin(at, at);
    cue = dreamCue(at, cycle.pose(at).start, dream.begin);
    over = at + length;
  }
  let alone;
  return {
    get cat() {
      return cat;
    },
    begin(row, only) {
      alone = only;
      begin(row.start, only ? 40 : row.length, row.sound);
    },
    step(dt, air, t) {
      if (alone && t > over) begin(over, 40);
      cycle.step(t, air);
      music += (smooth(0.035, 0.29, air.level) - music) * (1 - Math.exp(-0.64 * dt));
      cue(t, air);
    },
    paint(d, air, take, { wind }, t, width) {
      cat = cycle.pose(t);
      const { c, spot, rect } = d;
      c.save();
      const focus = cat.focus * (0.16 + 0.57 * music);
      const zoom = 1.034 + 0.031 * clamp(take.shot[6], -1, 1) + 0.15 * focus;
      c.scale(zoom, zoom);
      c.translate(51 * take.shot[4] + 19 * focus, 13 * take.shot[5] - 36 * focus);
      c.drawImage(background, -1300, -565);
      stockings(d, air.stroke);
      // A brush runs along the garland. Pivot each ornament on the
      // thread. The delayed sample pulls it back after the note passes.
      const sway = 0.16 * air.stroke.swing(2);
      for (const [x, y, r, i, j] of ornaments) {
        const seat = j / 5 + i * 0.13;
        const path = 0.06 + i * 0.14 + j * 0.058;
        const catchUp = air.stroke.part(2, path, seat) - 0.84 * air.stroke.part(2, path + 0.28, seat);
        c.save();
        c.translate(x, y);
        c.rotate(sway + 0.59 * catchUp);
        bauble(d, 0, 1.66 * r, r, colors[(i * 7 + j) % colors.length]);
        c.restore();
      }
      for (const [x, y, i, phase] of bulbs) {
        const level = cos(air.phase * 2.682 + phase + wind[1]);
        const accent = air.spectrum.detail?.[(i * 2) % 12] ?? air.shine;
        spot(x, y, 21 + 6 * level + 6 * accent, lanterns[i] + 'a9');
      }
      for (const f of snowflakes) {
        const x = -700 + 134 * f[0] + 14 * sin(0.58 * t + f[4] * TAU) + wind[1] * 21;
        const y = -416 + wrap(432 * f[1] + air.fall * (19 + 7 * f[2]), 430);
        if (x > -860 && x < -548 && Math.abs(x + 700) > 13 && Math.abs(y + 202) > 11)
          rect(x, y, 2 + f[5], 2 + f[5], '#dbf6ffa6');
      }
      const burning = dream.fire(t);
      flames(d, air, wind, t, burning);
      if (burning > 0.02) spot(-194, 45, (664 + 44 * air.swell) * burning, '#fc722441');
      c.translate(width < 800 ? 42 : 0, 0);
      kitten(d, cat, t, false, air.stroke);
      dream.paint(d, t);
      guest(d, cat, t, wind);
      c.restore();
    },
  };
}
