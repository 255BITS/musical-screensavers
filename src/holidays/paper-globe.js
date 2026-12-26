import { mix, smooth, TAU } from '../random.js';
import { scissors, star } from './cutouts.js';
import { deer } from './paper-sleigh.js';
import { company } from './winding.js';

const { sin, cos, abs, max } = Math;
const riders = 8;
export const round = 44;

// A house of the village has a window, and in it stands this very picture.
const pane = { x: -196, y: 57, width: 92, height: 62 },
  small = 0.045,
  still = { x: pane.x / (1 - small), y: pane.y / (1 - small) }, // where the two agree
  leave = 25;

// The music box in paper: the reindeer of the carousel leap from their poles
// and gallop over the village. The village lies in a snow globe, and they leave
// that as well, over the presents and candles on the table. Then the picture
// draws back through a window, into the same village, where a carousel waits.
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
      const leap = smooth(7.4 + 0.6 * i, 11.4 + 0.6 * i, now);
      const a = mix(pole, wheel + 0.31 * (now - 7.4) - 0.5 * i, leap);
      const u = leap;
      const out = smooth(14 + 0.4 * i, 17 + 0.4 * i, now);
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
    });
  // Out of the window and onto the poles of the carousel outside.
  const arrive = (seated, from, now, t) => {
    const v = smooth(from, from + 3.4, now);
    if (now < from) return null;
    if (v === 1) return seated;
    const x = mix(pane.x, seated.x, v);
    return {
      ...seated,
      u: 1,
      depth: v < 0.8 ? 1 : seated.depth,
      x,
      y: mix(pane.y, seated.y, v) - 120 * sin(Math.PI * v) * (1 - 0.3 * v),
      size: mix(0.12, seated.size, smooth(0, 0.7, v)),
      turn: mix(1, seated.turn, smooth(0.7, 1, v)),
      beat: 0.2 * seated.i + 1.7 * t,
    };
  };
  const away = (i) => leave + 2 + 0.42 * i;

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
    deer(pad, r.beat, false);
    c.restore();
  };
  // Presents and candles, to either side of the globe.
  const table = () => {
    for (const [x, y, w, h, ink, band] of [
      [-420, 300, 92, 62, '#2a78ad', '#ceaa69'],
      [-352, 318, 74, 48, '#683333', '#ceaa69'],
      [352, 300, 88, 66, '#683333', '#ceaa69'],
      [424, 318, 72, 46, '#284b43', '#ceaa69'],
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

  // `view` paints what stands behind the window.
  const picture = (herd, wheel, t, view) => {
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
      [-92, 130, 0.7],
      [150, 133, 0.84],
      [228, 150, 0.92],
    ])
      house(x, y, s);
    for (const [x, y, s] of [
      [-278, 176, 0.8],
      [-122, 158, 0.7],
      [192, 160, 0.8],
      [262, 178, 1.05],
    ])
      tree(x, y, s);

    oval(-214, 164, 118, 62, '#cfdcf6');
    path('#6a3a33', 'M-262 117V7H-130V117Z');
    path('#3c211f', 'M-268 115H-124V127H-268ZM-262 3H-130V11H-262Z');
    path('#7d4a3c', 'M-262 5L-196-63L-130 5Z');
    path('#e9f0ff', 'M-282 11L-196-79L-110 11L-122 19L-196-57L-270 19Z');
    oval(-196, -21, 11, 11, '#ffd072');
    c.save();
    c.beginPath();
    c.rect(pane.x - pane.width / 2, pane.y - pane.height / 2, pane.width, pane.height);
    c.clip();
    c.translate(pane.x, pane.y);
    c.scale(small, small);
    view();
    c.restore();
    path('#3c211f', 'M-242 25V89M-150 25V89M-242 26H-150', 4);
    path('#e9f0ff', 'M-246 88H-146V94H-246Z');

    const rod = (r) => {
      const a = wheel - (r * TAU) / riders;
      return [138 * sin(a), cos(a)];
    };
    const rods = (front) => {
      for (let k = 0; k < riders; k++) {
        const [x, z] = rod(k);
        if (z > 0 === front) line(x, -62 + 8 * z, x, 120 + 24 * z, '#ceaa69', 4);
      }
    };
    for (const r of herd) if (r.depth <= 0 && r.u > 0.5 && r.out < 0.5) ride(r, t);
    oval(0, 138, 186, 42, '#693129');
    oval(0, 126, 186, 42, '#ceaa69');
    oval(0, 122, 181, 39, '#a4552f');
    rods(false);
    for (const r of herd) if (r.depth <= 0 && r.u <= 0.5) ride(r, t);
    path('#284b43', 'M-44-64H44V124Q0 138-44 124Z');
    for (let k = -1; k <= 1; k++) path('#ceaa69', `M${k * 27 - 8}-50H${k * 27 + 8}V112H${k * 27 - 8}Z`);
    rods(true);
    for (const r of herd) if (r.depth > 0 && r.u <= 0.5) ride(r, t);
    for (let k = 0; k < 8; k++) {
      const a = -190 + 47.5 * k;
      path(k % 2 ? '#f6e2b8' : '#683333', `M0-184L${a}-76H${a + 47.5}Z`);
      path(k % 2 ? '#284b43' : '#683333', `M${a}-78H${a + 47.5}V-54Q${a + 23.7}-32 ${a}-54Z`);
      oval(a + 23.7, -60, 5, 5, '#ffe29a');
    }
    path('#ceaa69', 'M-192-78H192', 5);
    spot(0, -200, 52, '#ffc55aa0');
    star(pad, 0, -200, 22, '#ffe7a0', 0);
    for (const r of herd) if (r.depth > 0 && r.u > 0.5 && r.out < 0.5) ride(r, t);
    c.restore();

    c.fillStyle = shine;
    c.beginPath();
    c.arc(0, -25, 300, 0, TAU);
    c.fill();
    path('#ffffff70', 'M-232-122Q-196-206-118-246', 9);
    path('#6d3830', 'M-222 206H222L258 318H-258Z');
    path('#4c2527', 'M-250 296H250L258 330H-258Z');
    path('#ceaa69', 'M-224 206H224M-256 330H256M-247 292H247', 7);
    for (let k = -3; k <= 3; k++) star(pad, k * 64, 250, 16, '#ceaa69', 0);
    for (const r of herd) if (r.out >= 0.5 && r.depth > 0) ride(r, t);
    // The key turns as long as the music does.
    const bow = max(0.2, abs(cos(0.5 * wheel)));
    line(240, 262, 292, 262, '#ceaa69', 10);
    oval(310, 262 - 19 * bow, 17, 19 * bow, '#ceaa69');
    oval(310, 262 + 19 * bow, 17, 19 * bow, '#ceaa69');
  };
  const room = () => {
    c.fillStyle = '#234437';
    c.fillRect(-2000, -2000, 4000, 2204);
    c.fillStyle = '#6e3318';
    c.fillRect(-2000, 204, 4000, 2000);
  };
  const order = (herd) => herd.filter((r) => r && r.size > 0.001).sort((a, b) => a.depth - b.depth);

  return (t, stroke, lift, now, wheel) => {
    const guests = company(now, round);
    const u = smooth(leave, leave + 6.5, now);
    const outside = u > 0;
    const seated = gallop(t, 0, wheel, stroke, lift);
    const roaming = gallop(t, now, wheel, stroke, lift);
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.translate(0, -10);
    c.scale(1.08, 1.08);
    if (outside) {
      // The same picture, so much larger that only its window is to be seen.
      const zoom = small ** (u - 1);
      c.translate(still.x, still.y);
      c.scale(zoom, zoom);
      c.translate(-still.x, -still.y);
    }
    c.globalAlpha = 1;
    const herd = outside ? seated.map((r, i) => arrive(r, away(i), now, t)) : roaming;
    for (let i = 1; i < herd.length; i++) {
      if (herd[i]) herd[i].size *= smooth(0.07 * (i - 1), 0.51 + 0.07 * (i - 1), guests);
    }
    const window = () => {
      room();
      c.globalAlpha = 1;
      const left = outside ? roaming.filter((_, i) => now < away(i)) : [];
      picture(order(left), wheel, t, room);
    };
    // At first there is nothing but the window, and the room fades to its own.
    const fading = smooth(leave, leave + 0.8, now);
    if (outside && fading < 1) {
      c.translate(pane.x, pane.y);
      c.scale(small, small);
      c.globalAlpha = fading;
      window();
    } else picture(order(herd), wheel, t, window);
    c.restore();
  };
}
