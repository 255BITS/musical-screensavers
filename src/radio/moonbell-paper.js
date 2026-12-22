import { TAU, clamp, mix, smooth } from '../random.js';

const { sin, cos, abs, sqrt, PI } = Math;
const pearl = '#ffe3cf',
  light = '#a9e6f2',
  hair = '#e4fbff',
  moonlit = '#f8d6a0';

// The moonbell scene on paper: the bell of a jelly becomes the gown of a dancer,
// a golden jelly is her parasol, then the moon behind her, and all is a jelly again.
export function moonbell(s) {
  const { c, t, w, h, clock, rect, gradient, spot, oval, colors, m, a, b, punch, lightBands } = s;
  rect(-2 * w, -2 * h, 4 * w, 4 * h, gradient(0, -h, 0, h, '#0b4d6666', '#14194a88', '#0d0420aa'));
  spot(-0.4 * w, -h, 1.2 * h, '#0aa0b04a');
  const time = clock % 44;
  const gown = smooth(6, 9, time) * (1 - smooth(41, 43.5, time)),
    parasol = smooth(15, 18, time) * (1 - smooth(28, 31, time)),
    moon = smooth(28, 32, time) * (1 - smooth(40, 43.5, time));
  // Every six seconds she turns, and the gown flies.
  const flare = gown * smooth(0, 1, clamp(sin((TAU * (time - 9)) / 6) * 1.6));
  c.save();
  c.translate(40 * sin(0.28 * t), 16 * sin(0.7 * t) + 20);
  c.scale(1.25, 1.25);
  const swell = 1 + 0.06 * sin(1.7 * t) + 0.08 * punch[0];
  spot(0, 20, 420, colors[1] + '50');
  if (moon > 0.02) globe(s, moon);
  c.scale(1 - 0.3 * Math.max(moon, parasol), 1 - 0.3 * Math.max(moon, parasol));
  c.translate(0, 70 * Math.max(moon, parasol));

  // From the crown (u = 0) to the hem (u = 1): half width and height.
  const outline = (u) => {
    const bell = [235 * swell * sin(0.5 * PI * u), -60 - 150 * cos(0.5 * PI * u)];
    const dress = [
      14 + mix(150, 270, flare) * (0.2 * smooth(0, 0.2, u) + 0.8 * u ** 1.3),
      -30 + mix(265, 120, flare) * u ** mix(1, 1.4, flare),
    ];
    return [0, 1].map((i) => mix(bell[i], dress[i], gown));
  };
  const [wide, low] = outline(1);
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
  if (parasol > 0.02) brolly(s, parasol);
  if (gown > 0.02) dancer(s, gown, flare, parasol, moon);

  c.beginPath();
  for (let i = -40; i <= 40; i++) {
    const [x, y] = outline(abs(i) / 40);
    c.lineTo(i < 0 ? -x : x, y);
  }
  for (let i = 40; i >= -40; i--)
    c.lineTo((wide * i) / 40, low + 18 * sqrt(1 - (i / 40) ** 2) + 7 * sin(1.3 * i + 2 * t));
  c.closePath();
  c.fillStyle = gradient(0, -240, 0, 240, colors[0] + '60', colors[1] + '80', colors[1] + 'b0');
  c.fill();
  if (moon > 0) {
    c.fillStyle =
      '#1b2032' +
      Math.round(150 * moon)
        .toString(16)
        .padStart(2, '0');
    c.fill();
  }
  c.strokeStyle = colors[1];
  c.lineWidth = 3;
  c.stroke();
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
  c.restore();
}

function dancer({ c, t, oval, colors }, gown, flare, parasol, moon) {
  const skin = moon > 0.5 ? '#141a2c' : light,
    dress = moon > 0.5 ? '#1c2338' : colors[1];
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
  // Arms between a crown over her head and a wide open pair.
  const swing = (0.5 + 0.5 * sin(0.9 * t)) * (1 - flare);
  for (const side of [-1, 1]) {
    // One hand holds the parasol.
    const held = side > 0 ? parasol : 0,
      up = mix(swing, 1, held),
      spun = flare * (1 - held);
    limb(
      [
        side * 24,
        -98,
        side * mix(mix(75, 84, up), 80, spun),
        mix(mix(-104, -170, up), -80, spun),
        side * mix(mix(122, 16, up), 8, spun),
        mix(mix(-112, -226, up), -84, spun),
      ],
      10,
      skin,
    );
  }
  c.beginPath();
  c.moveTo(-27, -104);
  c.quadraticCurveTo(-10, -112, 0, -92);
  c.quadraticCurveTo(10, -112, 27, -104);
  c.quadraticCurveTo(26, -50, 14, -20);
  c.lineTo(20, 8);
  c.lineTo(-20, 8);
  c.lineTo(-14, -20);
  c.quadraticCurveTo(-26, -50, -27, -104);
  c.fillStyle = dress;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#d8fbff';
  c.stroke();
  limb([0, -104, 0, -120, 0, -134], 11, skin);
  oval(0, -166, 19, 20, moon > 0.5 ? skin : hair);
  oval(0, -188, 10, 10, moon > 0.5 ? skin : hair);
  oval(0, -153, 16, 21, skin);
  c.restore();
}

// The golden jelly over her head.
function brolly({ c, t }, shown) {
  c.save();
  c.globalAlpha = shown;
  c.translate(16, -262 - 160 * (1 - shown));
  c.strokeStyle = '#ffd68c';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(0, 6);
  c.lineTo(0, -80);
  c.stroke();
  c.lineWidth = 2;
  for (let i = 0; i <= 22; i++) {
    const x = -140 + (280 * i) / 22;
    c.beginPath();
    c.moveTo(x, -78);
    c.quadraticCurveTo(x + 9 * sin(t + i), -55, x + 5 * sin(1.3 * t + i), -34 - 9 * (i % 3));
    c.stroke();
  }
  c.beginPath();
  c.moveTo(-142, -80);
  c.bezierCurveTo(-130, -196, 130, -196, 142, -80);
  for (let i = 0; i < 7; i++) c.quadraticCurveTo(142 - 40.6 * (i + 0.5), -62, 142 - 40.6 * (i + 1), -80);
  c.closePath();
  c.fillStyle = '#ffb35ac0';
  c.fill();
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

function globe({ c, t, oval, spot }, shown) {
  c.save();
  c.globalAlpha = shown;
  c.translate(0, -30);
  c.scale(0.55 + 0.6 * shown, 0.55 + 0.6 * shown);
  spot(0, 0, 420, '#ff9d4a50');
  oval(0, 0, 250, 250, moonlit);
  c.beginPath();
  c.arc(0, 0, 250, 0, TAU);
  c.clip();
  // Its seas are the four rings of the jelly.
  for (let i = 0; i < 4; i++) {
    const q = (i + 0.5) * 0.5 * PI + 0.02 * t;
    oval(108 * cos(q), 108 * sin(q), 62, 56, '#c99a68a0', 34);
  }
  for (let i = 0; i < 13; i++) {
    const r = 225 * sqrt((i + 0.5) / 13);
    oval(r * cos(2.4 * i), r * sin(2.4 * i), 9 + 4 * (i % 3), 9 + 4 * (i % 3), '#d9ad78b0');
  }
  c.restore();
}
