import { mix, smooth, TAU } from '../random.js';
import { scissors, star } from './cutouts.js';
import { deer } from './paper-sleigh.js';

const { sin, cos, abs, max } = Math;
const riders = 8,
  act = 44;

// The music box in paper: the reindeer of the carousel leap from their poles
// and gallop over the village. The village lies in a snow globe, and they leave
// that as well, over the presents and candles on the table.
export function paperGlobe(c) {
  const pad = scissors(c);
  const { path, line, oval, spot } = pad;
  const night = c.createLinearGradient(0, -320, 0, 200);
  night.addColorStop(0, '#0b1a44');
  night.addColorStop(1, '#3f7f93');
  const shine = c.createRadialGradient(0, -25, 225, 0, -25, 300);
  shine.addColorStop(0, '#a8d4ff00');
  shine.addColorStop(0.86, '#a8d4ff1c');
  shine.addColorStop(1, '#d6ecffb0');

  const house = (x, y, s) => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path('#5a2f2b', 'M-30 0V-38H30V0Z');
    path('#e9f0ff', 'M-39-34L0-76L39-34Z');
    for (const k of [-16, 0, 16]) path('#ffd072', `M${k - 5}-10V-25H${k + 5}V-10Z`);
    c.restore();
  };
  const tree = (x, y, s) => {
    for (let k = 0; k < 3; k++) {
      const w = (15 + 7 * k) * s,
        top = y - (78 - 21 * k) * s;
      path('#14503f', `M${x - w} ${top + 34 * s}L${x} ${top}L${x + w} ${top + 34 * s}Z`);
      path('#e9f0ffcc', `M${x - 0.5 * w} ${top + 17 * s}L${x} ${top}L${x + 0.5 * w} ${top + 17 * s}Z`);
    }
  };

  const gallop = (t, now, wheel, stroke, lift) =>
    Array.from({ length: riders }, (_, i) => {
      const pole = wheel - (i * TAU) / riders;
      const leap = smooth(7.4 + 0.6 * i, 11.4 + 0.6 * i, now),
        home = smooth(33.5 + 0.5 * i, 37.4 + 0.5 * i, now);
      const lane = wheel + 0.31 * (now - 7.4) - 0.5 * i;
      const a = home > 0 ? mix(lane, pole + TAU, home) : mix(pole, lane, leap);
      const u = leap * (1 - home);
      const out = smooth(14 + 0.4 * i, 17 + 0.4 * i, now) * (1 - smooth(29, 32, now));
      const depth = cos(a);
      const seat = 78 + 26 * depth + 9 * sin(1.9 * t + 2.1 * i) - 12 * stroke.at(0, i / riders) - 6 * lift;
      return {
        i,
        u,
        depth,
        out,
        x: mix(mix(138, 236, smooth(0, 0.6, u)), 400, out) * sin(a),
        y: mix(
          mix(seat, -132 + 52 * depth + 20 * sin(a + 0.4 * t), smooth(0.25, 1, u)),
          // On the table, and in a leap over whatever stands at either side.
          262 + 62 * depth - 165 * max(0, abs(sin(a)) - 0.45),
          out
        ),
        size: mix(mix(0.82, 1.02, u), 1.4, out) * (1 + 0.18 * depth),
        turn: (depth < 0 ? -1 : 1) * max(0.34, abs(depth) ** 0.6),
        beat: 0.2 * i + (u > 0 ? 1.7 * t : 0),
      };
    }).sort((a, b) => a.depth - b.depth);

  const ride = (r, t) => {
    if (r.u > 0.2) {
      for (let k = 1; k < 8; k++) {
        c.globalAlpha = 0.6 * r.u * (1 - k / 8);
        const back = r.x - k * 13 * r.turn * r.size;
        spot(back, r.y - 14 + 4 * sin(5 * t + 3 * k + r.i), 9 - 0.8 * k, '#ffd682ff');
      }
      c.globalAlpha = 1;
    }
    c.save();
    c.translate(r.x, r.y);
    c.scale(r.turn * r.size, r.size);
    c.rotate(-0.12 * r.u * cos(1.3 * t + r.i));
    deer(pad, r.beat, r.i === 0);
    c.restore();
  };
  // Presents and candles, to either side of the globe.
  const table = () => {
    for (const [x, y, w, h, ink, band] of [
      [-420, 300, 92, 62, '#2a78ad', '#f3bf57'],
      [-352, 318, 74, 48, '#b3172b', '#f3bf57'],
      [352, 300, 88, 66, '#b3172b', '#f3bf57'],
      [424, 318, 72, 46, '#126055', '#f3bf57'],
    ]) {
      c.fillStyle = ink;
      c.fillRect(x - w / 2, y - h, w, h);
      c.fillStyle = band;
      c.fillRect(x - 6, y - h, 12, h);
      c.fillRect(x - w / 2, y - 0.62 * h, w, 9);
      oval(x - 10, y - h - 6, 11, 7, band);
      oval(x + 10, y - h - 6, 11, 7, band);
    }
    for (const [x, y, h] of [
      [-492, 322, 74],
      [492, 322, 60],
    ]) {
      oval(x, y, 30, 8, '#c98a35');
      c.fillStyle = '#f4e4c8';
      c.fillRect(x - 13, y - h, 26, h);
      spot(x, y - h - 16, 54, '#ffb45ab0');
      oval(x, y - h - 15, 7, 15, '#fff0b8');
    }
  };

  return (t, stroke, lift) => {
    const now = t % act;
    const wheel = 0.35 * t;
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.translate(0, -10);
    c.scale(1.08, 1.08);
    c.globalAlpha = 1;
    const herd = gallop(t, now, wheel, stroke, lift);
    for (const r of herd) if (r.out >= 0.5 && r.depth <= 0) ride(r, t);
    table();
    // What stands under the glass.
    c.save();
    c.beginPath();
    c.arc(0, -25, 300, 0, TAU);
    c.clip();
    c.fillStyle = night;
    c.fillRect(-300, -325, 600, 600);
    oval(0, 262, 330, 150, '#dbe5fa');
    for (const [x, y, s] of [
      [-222, 148, 0.9],
      [-142, 132, 0.8],
      [150, 133, 0.84],
      [228, 150, 0.92],
    ])
      house(x, y, s);
    for (const [x, y, s] of [
      [-265, 175, 1],
      [-186, 160, 0.8],
      [192, 160, 0.8],
      [262, 178, 1.05],
    ])
      tree(x, y, s);

    const rod = (r) => {
      const a = wheel - (r * TAU) / riders;
      return [138 * sin(a), cos(a)];
    };
    const rods = (front) => {
      for (let k = 0; k < riders; k++) {
        const [x, z] = rod(k);
        if (z > 0 === front) line(x, -62 + 8 * z, x, 120 + 24 * z, '#f3bf57', 4);
      }
    };
    for (const r of herd) if (r.depth <= 0 && r.u > 0.5 && r.out < 0.5) ride(r, t);
    oval(0, 138, 186, 42, '#8d1226');
    oval(0, 126, 186, 42, '#f3bf57');
    oval(0, 122, 181, 39, '#a4552f');
    rods(false);
    for (const r of herd) if (r.depth <= 0 && r.u <= 0.5) ride(r, t);
    path('#126055', 'M-44-64H44V124Q0 138-44 124Z');
    for (let k = -1; k <= 1; k++) path('#f3bf57', `M${k * 27 - 8}-50H${k * 27 + 8}V112H${k * 27 - 8}Z`);
    rods(true);
    for (const r of herd) if (r.depth > 0 && r.u <= 0.5) ride(r, t);
    for (let k = 0; k < 8; k++) {
      const a = -190 + 47.5 * k;
      path(k % 2 ? '#f6e2b8' : '#b3172b', `M0-184L${a}-76H${a + 47.5}Z`);
      path(k % 2 ? '#126055' : '#b3172b', `M${a}-78H${a + 47.5}V-54Q${a + 23.7}-32 ${a}-54Z`);
      oval(a + 23.7, -60, 5, 5, '#ffe29a');
    }
    path('#f3bf57', 'M-192-78H192', 5);
    spot(0, -200, 52, '#ffc55aa0');
    star(pad, 0, -200, 22, '#ffe7a0', 0);
    for (const r of herd) if (r.depth > 0 && r.u > 0.5 && r.out < 0.5) ride(r, t);
    c.restore();

    c.fillStyle = shine;
    c.beginPath();
    c.arc(0, -25, 300, 0, TAU);
    c.fill();
    path('#ffffff70', 'M-232-122Q-196-206-118-246', 9);
    path('#a3142a', 'M-222 206H222L258 318H-258Z');
    path('#7c0d20', 'M-250 296H250L258 330H-258Z');
    path('#f3bf57', 'M-224 206H224M-256 330H256M-247 292H247', 7);
    for (let k = -3; k <= 3; k++) star(pad, k * 64, 250, 16, '#f3bf57', 0);
    for (const r of herd) if (r.out >= 0.5 && r.depth > 0) ride(r, t);
    // The key turns as long as the music does.
    const bow = max(0.2, abs(cos(0.6 * t)));
    line(240, 262, 292, 262, '#f3bf57', 10);
    oval(310, 262 - 19 * bow, 17, 19 * bow, '#f3bf57');
    oval(310, 262 + 19 * bow, 17, 19 * bow, '#f3bf57');
    c.restore();
  };
}
