import { TAU, clamp, mix, smooth } from '../../../random.js';
import { stage } from '../freighter-voyage.js';

const { cos, sin, PI } = Math;

// The freighter in ink: the same voyage past the giant, along the hull, into the nebula
// and over the moon, seen from the side all the way.
const crates = [
  [-92, -26, '#5a1f12'], [-54, -26, '#1d3a42'], [22, -26, '#4a3a1c'], [-92, 0, '#3c3a35'], [-54, 0, '#5a1f12'],
  [-16, 0, '#1d3a42'], [22, 0, '#24301c'], [60, 0, '#4a1410'], [-73, 26, '#24301c'], [-35, 26, '#4a3a1c'], [-35, 50, '#5a1f12'],
]; // prettier-ignore

function ship(c, { thrust, lamp, windows, fire, t, dim }) {
  const block = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
    // The light comes from behind: only the upper edge has it.
    c.fillStyle = `rgba(255,214,160,${0.5 * dim})`;
    c.fillRect(x, y, w, 1.6);
  };
  for (const [y, r, long] of [[4, 25, 1], [-30, 12, 0.6], [30, 8, 0.45]]) {
    const reach = (30 + 260 * thrust * long) * (0.96 + 0.04 * sin(23 * t + y));
    const glow = c.createLinearGradient(-196, 0, -196 - reach, 0);
    glow.addColorStop(0, '#fffaf0');
    glow.addColorStop(0.18, fire);
    glow.addColorStop(1, fire.slice(0, 7) + '00');
    c.fillStyle = glow;
    c.beginPath();
    c.moveTo(-190, y - 0.7 * r);
    c.quadraticCurveTo(-196 - 0.4 * reach, y - r, -196 - reach, y);
    c.quadraticCurveTo(-196 - 0.4 * reach, y + r, -190, y + 0.7 * r);
    c.fill();
    c.fillStyle = '#2b2724';
    c.beginPath();
    c.moveTo(-168, y - 0.5 * r);
    c.lineTo(-198, y - r);
    c.lineTo(-198, y + r);
    c.lineTo(-168, y + 0.5 * r);
    c.fill();
  }
  block(-110, -6, 210, 12, '#1a1716');
  for (let x = -104; x < 96; x += 14) block(x, -9, 3, 18, '#241f1d');
  block(-174, -30, 62, 62, '#3b3632');
  block(-166, -40, 40, 14, '#4a1d11');
  block(-150, 32, 34, 9, '#2a2523');
  block(-152, -98, 36, 66, '#1c1a1c');
  block(-168, -58, 22, 26, '#1c1a1c');
  for (const [x, y, color] of crates) {
    block(x - 18, y - 11, 35, 23, color);
    c.fillStyle = '#00000050';
    for (let k = 0; k < 6; k++) c.fillRect(x - 15 + 6 * k, y - 9, 2, 19);
  }
  block(82, -34, 30, 70, '#45403a');
  block(112, -12, 16, 24, '#3a1a10');
  c.fillStyle = '#38342f';
  c.beginPath();
  for (const [x, y] of [[126, -28], [172, -26], [194, -8], [196, 6], [170, 16], [126, 14]]) c.lineTo(x, y);
  c.fill();
  c.strokeStyle = '#6a3018';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(20, -38);
  c.lineTo(58, -68);
  c.lineTo(112, -52);
  c.stroke();
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(140, -28);
  c.lineTo(134, -70);
  c.moveTo(196, 0);
  c.lineTo(226, 0);
  c.stroke();
  c.fillStyle = `rgba(255,190,100,${windows})`;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 9; k++) if ((i * 5 + k * 7) % 4) c.fillRect(87 + 8 * i, -30 + 7 * k, 3, 3);
  for (let k = 0; k < 8; k++) if (k % 5) c.fillRect(134 + 5 * k, -14, 3, 2.4);
  for (const [x, y, color, k] of [[172, -32, '255,40,20', 0], [-134, -101, '255,240,220', 1], [124, 20, '40,255,90', 0], [-35, 64, '255,150,50', 2]]) {
    const g = c.createRadialGradient(x, y, 0, x, y, 16);
    g.addColorStop(0, `rgba(${color},${lamp(k)})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(x - 16, y - 16, 32, 32);
  }
} // prettier-ignore

export function freighter({ c, t, a, b, d, m, v, w, h, colors, spot, rect, oval, gradient }) {
  // The clock of the ink runs nearly twice as fast as that of the voyage.
  const at = stage(0.55 * t + 0.4 * v[0]);
  const { gas } = at,
    // The turn from the bow, to either side. Behind the ship there is no giant.
    turn = ((((at.turn + 180) % 360) + 360) % 360) - 180,
    dim = (1 - 0.9 * gas) * smooth(172, 135, Math.abs(turn));
  rect(-1.3 * w, -1.3 * h, 2.6 * w, 2.6 * h, '#020208');
  for (let i = 0; i < 120; i++) {
    const x = w * a[i % a.length][0] + 0.3 * w * d[i % d.length][1],
      r = 0.8 + 1.5 * Math.abs(b[i % b.length][0]) ** 4;
    oval(x, h * b[i % b.length][1], r, r, `rgba(255,240,220,${0.6 * dim})`);
  }
  // The nebula: clouds of its three colors that swell with the song.
  const cloud = (from, to, much = gas) => {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = from; i < to; i++) {
      const k = i % 40,
        deep = 0.4 + (i % 7) / 7;
      const x = ((((a[k][0] * 0.5 + 0.5 + 0.017 * i - 0.02 * t * deep) % 1) + 1) % 1) * 3 * w - 1.5 * w,
        y = h * (0.95 * b[k][1] + 0.12 * sin(0.11 * t + i));
      const alpha = Math.round(clamp(much * (0.16 + 0.25 * m[i % 12])) * 255)
        .toString(16)
        .padStart(2, '0');
      spot(x, y, h * (0.35 + 0.5 * Math.abs(d[k][0])), colors[i % 3].slice(0, 7) + alpha);
    }
    c.restore();
  };
  // Some of it is there from the start, behind everything else.
  cloud(56, 74, 0.45 * (1 - gas));
  // The giant slides past as the camera turns.
  const pan = clamp((turn - 80) / 90, -1, 1.4),
    x0 = (0.42 - 1.5 * pan) * w,
    R = 1.05 * h;
  const sun = x0 - 1.12 * R,
    sunY = -0.12 * h;
  const tilt = 0.13,
    open = 0.03 + 0.2 * smooth(-4, 30, at.ring) + 0.12 * smooth(-8, -60, at.ring);
  const ring = (front) => {
    c.save();
    c.translate(x0, 0);
    c.rotate(tilt);
    c.lineCap = 'butt';
    for (let k = 0; k < 26; k++) {
      const r = R * (1.42 + 0.044 * k);
      if (k === 12 || k === 21) continue;
      c.strokeStyle = colors[k % 3 ? 0 : 1] + (k % 4 ? '5c' : '90');
      c.lineWidth = R * 0.036;
      c.globalAlpha = dim * (0.35 + 0.4 * m[k % 12]);
      c.beginPath();
      c.ellipse(0, 0, r, r * open, 0, front ? 0 : PI, front ? PI : TAU);
      c.stroke();
    }
    c.restore();
  };
  if (dim > 0.05) {
    ring(false);
    c.save();
    c.globalAlpha = dim;
    c.beginPath();
    c.arc(x0, 0, R, 0, TAU);
    c.clip();
    c.fillStyle = '#0b0706';
    c.fillRect(x0 - R, -R, 2 * R, 2 * R);
    // Belts of cloud of all widths, with a wave in them.
    for (let k = 0; k < 30; k++) {
      const y = R * (-0.98 + 0.067 * k + 0.03 * a[k][2]),
        lean = 9 * sin(k * 2.1 + 0.05 * t);
      c.strokeStyle = colors[k % 2].slice(0, 7) + (k % 3 ? '12' : '20');
      c.lineWidth = R * (0.015 + 0.09 * a[k][1] ** 2);
      c.beginPath();
      c.moveTo(x0 - R, y);
      c.bezierCurveTo(x0 - 0.4 * R, y + lean, x0 + 0.3 * R, y - lean, x0 + R, y + 0.4 * lean);
      c.stroke();
    }
    c.fillStyle = gradient(x0 - R, 0, x0 - 0.6 * R, 0, colors[0] + 'd0', colors[0] + '30', '#00000000');
    c.fillRect(x0 - R, -R, 0.4 * R, 2 * R);
    c.restore();
    ring(true);
    c.globalAlpha = dim;
    spot(sun, sunY, 260, '#ffd9a070');
    spot(sun, sunY, 60, '#fff4dc');
    rect(sun - 0.6 * w, sunY - 0.8, 1.2 * w, 1.6, '#ffdca830');
    c.globalAlpha = 1;
  }
  const fire = '#ff9a4c';
  if (gas > 0.01) cloud(0, 44);
  const scale = clamp(34 / at.far, 0.35, 3.2) * (h / 540);
  if (at.ghost > 0.01) {
    // What it has made of the ship.
    c.save();
    c.globalAlpha = 0.34 * at.ghost;
    c.globalCompositeOperation = 'lighter';
    c.translate(-0.1 * w, -0.12 * h);
    c.scale(4.2 * (h / 540), 4.2 * (h / 540));
    ship(c, { thrust: 0.2, lamp: () => 0.6, windows: 1, fire, t, dim: 1.6 });
    c.restore();
  }
  // Ground of the moon.
  const land = mix(1.3, 0.34, smooth(120, 5, at.moon));
  if (land < 1.25) {
    c.fillStyle = gradient(0, land * h, 0, h, '#7a4a2c', '#1a0e0a');
    c.beginPath();
    c.moveTo(-1.3 * w, 1.3 * h);
    for (let i = 0; i <= 80; i++) {
      const x = -1.3 * w + (2.6 * w * i) / 80,
        q = x / w;
      c.lineTo(x, h * (land + 0.12 * q * q + 0.02 * sin(9 * q + 0.35 * t) + 0.012 * sin(23 * q + 0.8 * t)));
    }
    c.lineTo(1.3 * w, 1.3 * h);
    c.fill();
    spot(-0.4 * w, (land + 0.12) * h, 420 * at.thrust, fire + '66');
  }
  const stone = (i) => {
    const r = (4 + 34 * Math.abs(d[i % d.length][2]) ** 3) * (h / 540),
      speed = 0.03 + 0.05 * ((i * 7) % 5);
    const x = ((((a[i % a.length][1] * 0.5 + 0.5 - speed * t) % 1) + 1) % 1) * 2.4 * w - 1.2 * w,
      y = h * (0.9 * b[(i * 3) % b.length][0] * 0.7 + at.ring * 0.03);
    c.fillStyle = '#1a1512';
    c.beginPath();
    for (let k = 0; k < 9; k++) {
      const q = (k / 9) * TAU + 0.1 * t * (i % 2 ? 1 : -1),
        s = r * (0.8 + 0.3 * sin(i * 3 + k * 2.4));
      c.lineTo(x + s * cos(q), y + 0.8 * s * sin(q));
    }
    c.closePath();
    c.fill();
    c.strokeStyle = colors[0].slice(0, 7) + '90';
    c.lineWidth = 1.5;
    c.stroke();
  };
  if (at.stones > 0.05) for (let i = 0; i < 26 * at.stones; i++) stone(i);
  c.save();
  c.translate(at.left * h - 38 * at.along * scale, -at.up * h);
  c.rotate((-at.nose * PI) / 180);
  c.scale(scale, scale);
  ship(c, {
    thrust: clamp(at.thrust + 0.3 * m[1]),
    lamp: (k) => (k === 2 ? 0.9 : 0.25 + 0.75 * smooth(0.2, 0.8, sin(2.6 * t + 2 * k))),
    windows: 0.7 + 0.3 * m[8],
    fire,
    t,
    dim: 0.4 + 0.6 * dim,
  });
  c.restore();
  if (gas > 0.01) cloud(44, 56);
}
