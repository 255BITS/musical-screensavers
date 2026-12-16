// Vector titles drawn directly at the output resolution. Coordinates are
// in 1920 × 1080 space. These are part of the film alone.
import { GlobalFonts } from '@napi-rs/canvas';
import { clamp, smooth, TAU } from '../../src/random.js';

const gold = '#ffd687',
  cream = '#ffefd4';
const opacity = (t, a, b, d = 0.5) => smooth(a, a + d, t) * (1 - smooth(b - d, b, t));

export function checkFonts() {
  for (const family of ['Lato', 'Noto Serif Display', 'TeXGyreChorus']) {
    if (!GlobalFonts.families.some((x) => x.family === family))
      throw Error('Install the trailer typeface ' + family);
  }
}

function path(g, points, fill = false) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  if (fill) {
    g.closePath();
    g.fill();
  } else g.stroke();
}

function line(g, x, y, X, Y) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke();
}

function flare(g, x, y, r, power = 1) {
  g.save();
  g.translate(x, y);
  g.globalAlpha *= clamp(power);
  const light = g.createRadialGradient(0, 0, 0, 0, 0, 2.2 * r);
  light.addColorStop(0, '#fff8dc');
  light.addColorStop(0.09, '#ffdc85cf');
  light.addColorStop(0.31, '#ffaf453f');
  light.addColorStop(1, '#ffaa3700');
  g.fillStyle = light;
  g.fillRect(-2.21 * r, -2.21 * r, 4.42 * r, 4.42 * r);
  g.fillStyle = '#fff9de';
  path(
    g,
    [
      [0, -r],
      [0.067 * r, -0.094 * r],
      [1.45 * r, 0],
      [0.067 * r, 0.094 * r],
      [0, r],
      [-0.067 * r, 0.094 * r],
      [-1.45 * r, 0],
      [-0.067 * r, -0.094 * r],
    ],
    true
  );
  g.restore();
}

function flake(g, x, y, size, open, t) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.rotate(0.078 * Math.sin(t * 0.94));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = cream;
  g.fillStyle = gold;
  g.lineWidth = 2.57;
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    const r = open * 99;
    line(g, 0, 0, 0, -r);
    for (const sign of [-1, 1]) {
      for (const [distance, reach] of [
        [34, 22],
        [55, 23],
        [72, 15],
      ]) {
        const f = smooth(distance - 4, distance + 22, r);
        line(g, 0, -distance, sign * reach * f, -distance - 0.869 * reach * f);
      }
    }
    g.save();
    g.globalAlpha *= smooth(8, 54, r);
    path(g, [
      [0, -3],
      [11, -23],
      [0, -44],
      [-11, -23],
      [0, -3],
    ]);
    g.rotate(TAU / 12);
    line(g, 0, -19, 0, -48);
    path(
      g,
      [
        [0, -35],
        [5, -47],
        [0, -59],
        [-5, -47],
      ],
      true
    );
    g.restore();
    flare(g, 0, -r, 9 + 7 * Math.cos(i * 1.99 + t * 3.87) ** 4);
  }
  flare(g, 0, 0, 24 + 5 * Math.sin(t * 3.9));
  g.restore();
}

function rule(g, x, y, edge, gap, progress) {
  for (const direction of [-1, 1]) {
    const start = x + direction * gap,
      end = x + direction * (gap + (edge - gap) * progress);
    const band = g.createLinearGradient(start, y, end, y);
    band.addColorStop(0, '#fff1c1');
    band.addColorStop(1, '#ffb4561a');
    g.strokeStyle = band;
    g.lineWidth = 1.7;
    line(g, start, y, end, y);
    g.fillStyle = gold;
    path(
      g,
      [
        [start - 5, y],
        [start, y - 3.5],
        [start + 5, y],
        [start, y + 3.5],
      ],
      true
    );
    flare(g, end, y, 11, Math.sin(progress * Math.PI) * 0.77);
  }
}

function type(g, text, x, y, font, spacing, color = cream) {
  g.save();
  g.font = font;
  g.letterSpacing = spacing + 'px';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.shadowBlur = 13;
  g.shadowColor = '#020417c9';
  g.shadowOffsetY = 4;
  g.fillStyle = color;
  g.fillText(text, x + 0.5 * spacing, y);
  g.restore();
}

function intro(g, t) {
  const alpha = opacity(t, -0.16, 3.16, 0.59);
  g.save();
  g.globalAlpha *= alpha;
  const veil = g.createRadialGradient(960, 516, 86, 960, 516, 1086);
  veil.addColorStop(0, '#070f24fa');
  veil.addColorStop(0.36, '#0c1225e5');
  veil.addColorStop(1, '#0a0d21a1');
  g.fillStyle = veil;
  g.fillRect(0, 0, 1920, 1080);
  const open = smooth(0.046, 1.102, t);
  flake(g, 960, 394, 102, open, t);
  rule(g, 960, 394, 308, 124, open);
  g.globalAlpha *= smooth(0.214, 0.831, t);
  type(g, '255BITS', 960, 625, '700 102px Lato', 18 + t * 1.56);
  g.globalAlpha *= smooth(0.583, 1.263, t);
  type(g, 'PRESENTS', 960, 709, '600 32px Lato', 10 + t * 0.475, gold);
  g.restore();
}

// Drawn low, leaving the animal silhouettes and the fire unobstructed.
function phrase(g, t, start, end, words) {
  const a = opacity(t, start, end, 0.672);
  if (a === 0) return;
  g.save();
  g.globalAlpha *= a;
  const top = start > 30 ? 831 : 727;
  const base = g.createLinearGradient(0, top, 0, 1080);
  base.addColorStop(0, '#09081b00');
  base.addColorStop(0.58, '#070b1db7');
  base.addColorStop(1, '#090a1cec');
  g.fillStyle = base;
  g.fillRect(0, top, 1920, 1080 - top);
  const e = smooth(start, start + 0.886, t);
  const y = (start > 30 ? 1004 : 951) + 10 * (1 - e);
  const font = 'italic 500 64px "Noto Serif Display"';
  g.font = font;
  const w = g.measureText(words).width * 0.5;
  rule(g, 960, y - 19, w + 157, w + 43, e);
  type(g, words, 960, y, font, 0.24);
  g.restore();
}

function goldFoil(g, y, height) {
  const fill = g.createLinearGradient(0, y, 0, y + height);
  for (const [p, c] of [
    [0, '#ffdf9a'],
    [0.29, '#fff7d6'],
    [0.6, '#ffe7b3'],
    [0.97, '#e4a458'],
  ])
    fill.addColorStop(p, c);
  return fill;
}

function signature(g, t) {
  const intro = smooth(45.83, 46.94, t);
  if (!intro) return;
  g.save();
  g.globalAlpha *= intro;
  const bg = g.createLinearGradient(785, 0, 1820, 0);
  bg.addColorStop(0, '#050a1c00');
  bg.addColorStop(0.4, '#050a1c66');
  bg.addColorStop(1, '#080d22aa');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1920, 1080);
  const x = 1370;
  const e = smooth(46.034, 47.251, t);
  flake(g, x, 274, 53, e, t);
  rule(g, x, 274, 231, 77, e);
  g.translate(0, 21 * (1 - e));
  type(g, 'MIDWINTER', x, 459, '500 121px "Noto Serif Display"', 5.5 + e * 1.55, goldFoil(g, 361, 107));
  g.save();
  g.globalAlpha *= smooth(46.24, 47.19, t);
  type(g, 'Express', x - 9, 616, 'italic 224px TeXGyreChorus', 0, goldFoil(g, 501, 159));
  g.restore();
  const trail = smooth(46.51, 48.315, t);
  if (trail > 0) {
    g.save();
    g.lineWidth = 1.9;
    const fill = g.createLinearGradient(x - 360, 0, x + 360, 0);
    fill.addColorStop(0, '#fcc46d00');
    fill.addColorStop(0.42, '#ffecba');
    fill.addColorStop(0.69, '#ffcd80');
    fill.addColorStop(1, '#ffbe5217');
    g.strokeStyle = fill;
    const swash = (q) => [x - 373 + 746 * q, 715 - 17 * Math.pow(2 * q - 1, 2) - 4 * Math.sin(q * TAU)];
    path(
      g,
      Array.from({ length: 83 }, (_, i) => swash((i / 82) * trail))
    );
    flare(g, ...swash(trail), 35, Math.sin(Math.PI * trail) ** 0.64);
    g.restore();
  }
  g.globalAlpha *= smooth(46.96, 47.89, t);
  type(g, 'A MUSICAL SCREENSAVER FOR BAZZITE', x, 792, '600 27px Lato', 4.5);
  g.globalAlpha *= smooth(47.52, 48.291, t);
  type(g, 'Powered by ParticleGAN', x, 865, 'italic 34px "Noto Serif Display"', 1.04, gold);
  g.restore();
}

export function titles(g, t) {
  g.save();
  if (t < 3.2) intro(g, t);
  phrase(g, t, 6.285, 11.875, 'Your music moves the lights.');
  phrase(g, t, 32.07, 37.75, 'Even the fire keeps time.');
  signature(g, t);
  // The first beat emerges out of a deep blue. Let the final chord decay.
  const fade = 1 - smooth(-0.05, 0.388, t) + smooth(51.74, 52.766, t);
  if (fade > 0) {
    g.fillStyle = '#030612';
    g.globalAlpha = clamp(fade);
    g.fillRect(0, 0, 1920, 1080);
  }
  g.restore();
}
