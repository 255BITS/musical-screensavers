import { random, clamp, smooth, TAU, wrap } from '../random.js';
import { trainMotion, finishes, arrangement, suspension } from '../track.js';
import { samples, sheet, star } from './cutouts.js';

const dark = '#171729',
  coal = '#2e2941',
  brass = '#ffbd65',
  gold = '#ffe5a0',
  stone = '#575371',
  snow = '#d9edf0';
const { cos, sin } = Math;
const span = 246;
function viaduct(d) {
  const { c, rect, line, oval, gradient } = d;
  c.fillStyle = gradient(0, -51, 0, 63, '#986b64', stone, '#373454');
  c.beginPath();
  c.moveTo(-124, 66);
  c.lineTo(-124, -56);
  c.lineTo(124, -56);
  c.lineTo(124, 66);
  c.lineTo(88, 66);
  c.arc(0, 58, 88, 0, Math.PI, true);
  c.lineTo(-88, 66);
  c.fill();
  oval(0, 58, 92, 92, coal, 8, Math.PI, TAU);
  for (let i = 0; i < 19; i++) {
    const angle = (i * Math.PI) / 18;
    line(-96 * cos(angle), 58 - 96 * sin(angle), -105 * cos(angle), 58 - 105 * sin(angle), '#c79a87', 8);
  }
  for (let i = -120; i < 120; i += 16) rect(i, -68, 5, 21, dark);
  rect(-124, -58, 248, 8, coal);
  rect(-124, -51, 248, 4, brass);
  rect(-124, -68, 248, 6, snow);
  for (let i = 0; i < 21; i++) {
    const x = i * 12 - 120,
      y = -52 + 18 * sin((i * Math.PI) / 20) ** 2;
    oval(x, y, 8, 5, '#145155');
    oval(x, y - 2, 3, 3, i % 5 ? '#feb054' : '#ff4059');
  }
}
function wheel(d, x, r, travel) {
  const { c, line, oval } = d;
  c.save();
  c.translate(x, -r);
  c.rotate(travel / r);
  oval(0, 0, r, r, dark);
  oval(0, 0, r * 0.881, r * 0.881, '#96889a', r * 0.104);
  oval(0, 0, r * 0.69, r * 0.69, brass, 1.6);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 6,
      u = cos(a) * r * 0.65,
      v = sin(a) * r * 0.65;
    line(-u, -v, u, v, '#9d4150', r * 0.124);
  }
  oval(0, 0, r * 0.287, r * 0.287, '#cd4652');
  oval(0, 0, r * 0.155, r * 0.155, gold);
  c.restore();
}

function pane(d, x, y, w, h, light) {
  d.box(x - 3, y - 3, w + 6, h + 6, 5, dark);
  d.box(x, y, w, h, 4, light);
  d.line(x, y + h * 0.29, x + w, y + h * 0.29, '#ad5d43', 1.5);
}

function locomotive(d, colors) {
  const { box, rect, oval, path, line, polygon, gradient } = d;
  const [paint, cab] = colors;
  const window = gradient(0, -152, 0, -123, gold, '#ffa840');
  rect(-181, -58, 258, 32, dark);
  polygon('#b32138', 67, -40, 97, -40, 125, -5, 67, -5);
  for (let i = 0; i < 4; i++) line(70 + i * 8, -37, 82 + i * 12, -6, brass, 3);
  rect(60, -8, 68, 5, dark);
  rect(-184, -155, 99, 103, cab);
  box(-196, -171, 124, 20, 8, dark);
  box(-194, -175, 118, 10, 5, snow);
  rect(-192, -156, 112, 4, brass);
  for (let i = 0; i < 2; i++) pane(d, -168 + i * 39, -139, 30, 41, window);
  for (let i = 0; i < 3; i++) line(-178 + 40 * i, -146, -178 + 40 * i, -71, brass, 2);
  box(-71, -136, 30, 33, 11, paint);
  box(-73, -130, 34, 5, 2, brass);
  path(brass, 'M-12-114Q-8-128-8-137Q0-148 8-137Q8-128 12-114Z');
  rect(-13, -118, 26, 4, gold);
  oval(0, -141, 3, 4, gold);
  polygon(coal, 33, -111, 56, -111, 56, -145, 72, -169, 17, -169, 33, -145);
  box(13, -173, 63, 10, 2, dark);
  rect(15, -172, 59, 3, gold);
  rect(29, -147, 31, 6, brass);
  box(-93, -119, 167, 68, 22, paint);
  box(40, -121, 39, 70, 14, coal);
  rect(66, -110, 15, 53, dark);
  for (let i = 0; i < 4; i++) {
    rect(-82 + i * 41, -119, 6, 66, brass);
    rect(-82 + i * 41, -113, 2, 15, gold);
  }
  box(-85, -111, 130, 9, 5, '#fff3cc40');
  rect(-182, -65, 256, 5, brass);
  rect(-191, -54, 288, 9, paint);
  rect(-188, -46, 286, 3, gold);
  box(66, -97, 22, 24, 6, brass);
  oval(89, -85, 6, 10, '#fff8cb');
  for (let i = 0; i < 22; i++) oval(-174 + i * 12, -58, 1.44, 1.44, gold);
  star(d, -137, -78, 13, brass);
  star(d, -21, -86, 18, '#fff2bf');
}

function coach(d, id, colors, plan) {
  const { box, rect, oval, line, fir, gradient } = d;
  const tender = id === 0;
  const open = tender || id === 3;
  const w = tender ? 68 : 101;
  const paint = colors[id % 4];
  rect(-w - 14, -45, 2 * w + 30, 9, dark);
  rect(-w, -82, 2 * w, 39, paint);
  rect(-w, -85, 2 * w, 6, brass);
  rect(-w, -49, 2 * w, 3, brass);
  if (open) {
    if (tender) {
      for (let i = 0; i < 32; i++)
        oval(-58 + i * 3.73, -86 - 9 * cos(i * 0.125 - 2) - 3 * sin(i * 8), 8, 8, coal);
    } else {
      for (let i = 0; i < 5; i++) {
        const x = i * 36 - 71;
        if (plan.trees) fir(x, -83, 0.716 + 0.167 * sin(i * 3.86), '#0b3c32', '#68b599');
        else {
          const h = 43 + 9 * cos(i * 4);
          box(x - 17, -84 - h, 34, h, 2, colors[(i + 1) % 4]);
          rect(x - 4, -85 - h, 8, h, gold);
          rect(x - 17, -70 - h, 34, 5, gold);
          for (const side of [-1, 1]) oval(x + side * 5, -86 - h, 5, 4, brass, 2);
        }
      }
    }
    for (let x = -w; x <= w; x += 23) line(x, -79, x, -51, brass, 2);
    for (let i = 0; i < 2; i++) {
      oval(0, -65, 19 + i * 4, 19 + i * 4, i ? '#1b5047' : '#43865a', 6);
    }
    star(d, 0, -65, 15, gold);
    return;
  }
  rect(-w, -137, 2 * w, 52, paint);
  if (plan.panorama === id) {
    box(-62, -161, 124, 28, 16, coal);
    for (let i = -2; i < 3; i++) box(-9 + 22 * i, -154, 18, 12, 3, brass);
  }
  box(-106, -142, 212, 11, 5, coal);
  box(-103, -146, 206, 6, 4, snow);
  const light = gradient(0, -129, 0, -91, '#fff2b5', '#ff9f39');
  for (let i = 0; i < 6; i++) {
    pane(d, -90 + i * 32, -124, 20, 32, light);
    line(-97 + 32 * i, -124, -97 + 32 * i, -61, brass, 1.2);
    star(d, -80 + i * 32, -66, 6.1, brass);
  }
}

// The motion integral is shared with WebGL. The bridge, axles, connecting
// rods and smoke all use the same distance even on a missed display tick.
export function express(nets, seed) {
  const route = random(seed ^ 0x5de41);
  const bridge = sheet(span, 136, viaduct);
  const smoke = samples(nets.draft, 49, seed ^ 617);
  const sparks = samples(nets.kindle, 59, seed ^ 459);
  let start, length, shift, entering, kept, motion, sign, plan, consist, cars, engine, last;
  return {
    get consist() {
      return consist;
    },
    // A later pass comes in from the edge, round the same loop.
    begin(row, pan = null) {
      start = row.start;
      length = row.length;
      entering = pan !== null;
      kept = pan;
      shift = 0;
      const f = nets.express.sample(route, 0.27);
      motion = trainMotion(row.start, row.length, f[4]);
      if (!entering) sign = f[7] < 0 ? 1 : -1;
      plan = arrangement(f, last);
      last = plan.style;
      const [finish, ...colors] = finishes[last].map((n, i) =>
        i ? '#' + n.toString(16).padStart(6, '0') : n
      );
      consist = {
        finish,
        order: plan.order,
        load: plan.trees ? 'firs' : 'parcels',
        sign,
        panorama: plan.panorama,
        slot: plan.slot,
      };
      engine = sheet(400, 376, (d) => locomotive(d, colors));
      cars = [0, ...plan.order].map((id) => sheet(246, 376, (d) => coach(d, id, colors, plan)));
    },
    update(t, air) {
      motion.update(t, air);
    },
    position(t, width) {
      const distance = motion.at(t) * 101;
      const progress = distance / 3526;
      const late = Math.max(0, t - start - length),
        early = entering ? 1 - smooth(-3, 10, t - start) : 0;
      const nose =
        Math.min(221, width * 0.14) * (progress - 1) +
        Math.min(783, width * 0.45 + 48) * progress +
        14 * late * late -
        early * width * 0.62;
      const pan = sign * (distance - nose - 1440);
      if (kept !== null) {
        shift = kept - pan;
        kept = null;
      }
      return { nose, distance, sign, pan: pan + shift, over: nose > width / 2 + 1150 };
    },
    draw(d, air, { nose, distance, pan }, t) {
      const { c, rect, line, spot, oval, polygon, gradient } = d;
      c.save();
      c.translate(0, 35);
      for (let i = -5; i <= 6; i++) {
        const x = i * span - wrap(pan, span);
        c.drawImage(bridge, x - span / 2, -2);
      }
      rect(-1250, -1, 2500, 5, dark);
      c.scale(sign, 1);
      c.translate(nose, 0);
      const { swell, shine } = air;
      for (let i = 0; i < smoke.length; i++) {
        const f = smoke[i];
        const u = wrap(distance / 512 + i / smoke.length, 1);
        const x = 43 - 517 * u + u * f[1] * 72 + 19 * air.stroke.part(1, u, f[4]) * sin(7 * u);
        const y =
          -175 -
          (189 + 42 * air.stroke.at(0, u) + 21 * air.stroke.part(2, u, f[3])) * Math.sqrt(u) +
          u * (36 * f[3] + 24 * sin(t + 2.1 * f[0]));
        const r = 13 + u * (48 + 17 * f[7]);
        c.globalAlpha = (1 - u) * 0.286;
        oval(x, y, r * 1.2, r, '#cbd5e2');
      }
      c.globalAlpha = 1;
      for (let i = 0; i < cars.length; i++) {
        c.save();
        c.translate(i ? -245 - i * 222 : -276, 0);
        rect(-121, -41, 255, 6, coal);
        c.save();
        const { dip, pitch, roll } = suspension(air.stroke, i, i ? plan.order[i - 1] : 0);
        c.translate(0, 64 * dip);
        c.rotate(-pitch);
        c.transform(1, 0, roll, 1, 0, 0);
        c.drawImage(cars[i], -123, -188);
        if (i && plan.order[i - 1] !== 3) {
          for (let k = 0; k < 6; k++) {
            const a = 0.5 + 0.5 * sin(t * 1.811 + k * 0.91 + i);
            c.globalAlpha = clamp(0.416 + 0.465 * swell + 0.19 * a);
            spot(-80 + k * 32, -108, 21 + 10 * a + 12 * shine, '#ffe788bc');
          }
        }
        c.restore();
        for (const side of [-1, 1]) wheel(d, side * (i ? 66 : 42), 19, distance);
        c.restore();
      }
      c.drawImage(engine, -200, -188);
      for (const x of [-145, -88, -31]) wheel(d, x, 27, distance);
      for (const x of [22, 63]) wheel(d, x, 18, distance);
      const a = distance / 27;
      const slide = 13 * cos(a),
        rise = -27 + 13 * sin(a);
      line(-145 + slide, rise, -31 + slide, rise, '#cdbbb5', 6);
      line(-31 + slide, rise, 31 + slide, -28, brass, 5);
      for (const x of [-145, -88, -31]) oval(x + slide, rise, 4, 4, gold);
      polygon(gradient(89, 0, 527, 0, '#fff4bd92', '#fff4bd00'), 89, -81, 527, 9, 527, -179, 89, -89);
      spot(89, -85, 67 + 13 * swell, '#ffe295cf');
      for (let i = 0; i < sparks.length; i++) {
        const f = sparks[i];
        const u = wrap(0.35 * air.fall + 0.786 * i, 1);
        c.globalAlpha = (1 - u) * 0.78;
        rect(
          41 - 454 * u + 51 * f[0] * u + 64 * u * air.stroke.part(2, u, f[2]),
          -175 - u * (203 + 87 * f[4]) + 26 * sin(10 * u + f[6]) * u,
          3,
          3,
          gold
        );
      }
      c.restore();
    },
  };
}
