import { TAU, clamp, mix, smooth } from '../random.js';

const { sin, cos, abs, sqrt, PI } = Math;
const pearl = '#ffe3cf',
  moonlit = '#f6f0df';

// The moonbell scene on paper: the bell of a jelly becomes the gown of a dancer,
// closes into a moon and opens again.
export function moonbell(s) {
  const { c, t, w, h, clock, rect, gradient, spot, oval, colors, m, a, b, punch, lightBands } = s;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0b4d6666', '#14194a88', '#0d0420aa'));
  spot(-0.4 * w, -h, 1.2 * h, '#0aa0b04a');
  const time = clock % 40;
  const gown = smooth(6, 9, time) * (1 - smooth(25, 27.5, time)),
    moon = smooth(26.5, 30, time) * (1 - smooth(36.5, 40, time));
  // Every six seconds she turns, and the gown flies.
  const flare = gown * smooth(0, 1, clamp(sin((TAU * (time - 9)) / 6) * 1.6));
  c.save();
  c.translate(40 * sin(0.28 * t), 16 * sin(0.7 * t) + 40 * moon);
  c.scale(1.15, 1.15);
  const swell = 1 + 0.06 * sin(1.7 * t) * (1 - moon) + 0.08 * punch[0] * (1 - moon);
  spot(0, 20, 420, colors[1] + '50');

  // From the crown (u = 0) to the hem (u = 1): half width and height.
  const outline = (u) => {
    const bell = [235 * swell * sin(0.5 * PI * u), -60 - 150 * cos(0.5 * PI * u)];
    const dress = [
      14 + mix(150, 270, flare) * (0.2 * smooth(0, 0.2, u) + 0.8 * u ** 1.3),
      -30 + mix(265, 120, flare) * u ** mix(1, 1.4, flare),
    ];
    const globe = [185 * sin(PI * u), -40 - 185 * cos(PI * u)];
    return [0, 1].map((i) => mix(mix(bell[i], dress[i], gown), globe[i], moon));
  };
  const [wide, low] = outline(1);
  const threads = 1 - moon;
  if (threads > 0.02) {
    c.globalAlpha = threads;
    for (let i = 0; i < 46; i++) {
      const q = (PI * (i + 0.5)) / 46,
        x = wide * cos(q),
        y = low + 16 * sin(q),
        length = mix(210 + 70 * a[i][0], 60, gown);
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 1; j <= 12; j++) {
        const k = j / 12;
        c.lineTo(
          x * (1 + 0.35 * flare * k) + k * 26 * (1 - 0.6 * gown) * sin(5 * k - 1.6 * t + i * 0.7 + b[i][0]),
          y + length * k * (1 - 0.5 * flare),
        );
      }
      c.strokeStyle = colors[i % 3] + '90';
      c.lineWidth = 1.2 + 2 * m[i % 12];
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  if (gown > 0.02) dancer(s, gown, flare);

  c.beginPath();
  for (let i = -40; i <= 40; i++) {
    const [x, y] = outline(abs(i) / 40);
    c.lineTo(i < 0 ? -x : x, y);
  }
  for (let i = 40; i >= -40 && moon < 0.98; i--)
    c.lineTo((wide * i) / 40, low + (1 - moon) * (18 * sqrt(1 - (i / 40) ** 2) + 7 * sin(1.3 * i + 2 * t)));
  c.closePath();
  c.fillStyle = gradient(0, -240, 0, 240, colors[0] + '60', colors[1] + '80', colors[1] + 'b0');
  c.fill();
  c.strokeStyle = colors[1];
  c.lineWidth = 3;
  c.stroke();
  c.globalAlpha = 1 - moon;
  for (let i = -7; i <= 7; i++) {
    c.beginPath();
    for (let j = 0; j <= 16; j++) {
      const [x, y] = outline(j / 16);
      c.lineTo(
        x * sin((i * PI) / 16) + 4 * gown * sin(0.6 * j + i + t),
        y + (j / 16) * 14 * cos((i * PI) / 16),
      );
    }
    c.strokeStyle = '#d8fbff' + (lightBands[(i + 7) % 12] > 0.45 ? 'b0' : '50');
    c.lineWidth = 1.5;
    c.stroke();
  }
  // The four rings of the jelly, which sit on the gown as embroidery.
  for (let i = 0; i < 4; i++) {
    const q = i * 0.5 * PI + 0.26 * t;
    const [x, y] = outline(mix(0.4, 0.62, gown));
    oval(0.55 * x * cos(q), y + 0.13 * x * sin(q), 38, mix(18, 24, gown), pearl + 'c0', 5);
  }
  c.globalAlpha = 1;
  if (moon > 0.02) globe(s, moon, smooth(28, 36, time));
  c.restore();
}

function dancer({ c, t, oval, colors }, gown, flare) {
  const limb = (points, width, color) => {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    c.quadraticCurveTo(...points.slice(2));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  c.save();
  c.lineCap = 'round';
  c.translate(0, -30);
  c.scale(gown, gown);
  // Legs, one drawn up in the turn.
  limb([-6, 0, -8, 130, 0, 262], 15, pearl);
  limb([6, 0, 10 + 80 * flare, 110 - 40 * flare, 6, 250 - 110 * flare], 15, pearl);
  // Arms between a crown over her head and a wide open pair.
  const up = (0.5 + 0.5 * sin(0.9 * t)) * (1 - flare);
  for (const side of [-1, 1])
    limb(
      [
        side * 24,
        -98,
        side * mix(mix(75, 84, up), 80, flare),
        mix(mix(-104, -170, up), -80, flare),
        side * mix(mix(122, 16, up), 8, flare),
        mix(mix(-112, -226, up), -84, flare),
      ],
      10,
      pearl,
    );
  c.beginPath();
  c.moveTo(-27, -104);
  c.quadraticCurveTo(-10, -112, 0, -92);
  c.quadraticCurveTo(10, -112, 27, -104);
  c.quadraticCurveTo(26, -50, 14, -20);
  c.lineTo(20, 8);
  c.lineTo(-20, 8);
  c.lineTo(-14, -20);
  c.quadraticCurveTo(-26, -50, -27, -104);
  c.fillStyle = colors[1];
  c.fill();
  limb([0, -104, 0, -120, 0, -134], 11, pearl);
  oval(0, -188, 11, 11, colors[2]);
  oval(0, -158, 19, 24, colors[2]);
  oval(0, -151, 15, 20, pearl);
  c.restore();
}

function globe({ c, oval }, shown, turned) {
  c.save();
  c.globalAlpha = shown;
  c.translate(0, -40);
  oval(0, 0, 185, 185, '#10203c');
  // The lit part lies between the edge and the line of the shadow.
  const line = 185 * cos(PI * turned);
  c.beginPath();
  c.arc(0, 0, 185, -PI / 2, PI / 2);
  c.ellipse(0, 0, abs(line), 185, 0, PI / 2, -PI / 2, line > 0);
  c.closePath();
  c.fillStyle = moonlit;
  c.fill();
  c.clip();
  for (let i = 0; i < 13; i++) {
    const r = 165 * sqrt((i + 0.5) / 13),
      size = i % 4 ? 12 + 3 * (i % 3) : 46;
    oval(r * cos(2.4 * i), r * sin(2.4 * i), size, size * 0.9, '#9fa9bd' + (i % 4 ? 'b0' : '70'));
  }
  c.restore();
}
