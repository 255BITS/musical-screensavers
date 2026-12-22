import * as T from 'three';

// Numerals of one bold stroke, in a box of 100 by 150.
export const strokes = [
  'M50 13C82 13 86 45 86 75C86 105 82 137 50 137C18 137 14 105 14 75C14 45 18 13 50 13Z',
  'M22 38L54 14L54 137M22 137L86 137',
  'M14 46C14 2 86 2 86 46C86 80 14 104 14 137L88 137',
  'M14 28C34 4 84 6 82 42C81 66 62 72 42 72C66 72 87 80 87 104C87 144 34 146 11 120',
  'M70 138L70 14L12 98L92 98',
  'M82 14L25 14L20 68C42 54 87 58 87 97C87 144 34 146 12 120',
  'M80 24C52 2 13 26 13 88C13 122 29 137 50 137C72 137 87 121 87 98C87 74 71 61 50 61C29 61 13 78 13 98',
  'M12 14L88 14C62 56 46 96 42 138',
  'M50 13C76 13 82 28 82 42C82 58 68 69 50 72C30 75 13 85 13 106C13 127 28 137 50 137C72 137 87 127 87 106C87 85 70 75 50 72C32 69 18 58 18 42C18 28 24 13 50 13Z',
  'M20 126C48 148 87 124 87 62C87 28 71 13 50 13C28 13 13 29 13 52C13 76 29 89 50 89C71 89 87 72 87 52',
];

// The windows of the whole town are one display. It hangs in a plane just in
// front of the houses, and every window looks up its own place on it.
export const sheet = { x: -14, y: 0.5, w: 28, h: 11.2 };

// Height, width and middles of one, two, three and four numerals. Each has a
// house of its own, so that no wall cuts through it.
const places = [
  [7.3, 3.3, -1.5],
  [6.4, 2.55, -5, -1.5],
  [4.4, 2.4, -5, -1.5, 2],
  [4, 2.3, -5, -1.5, 2, 5],
];

export function display() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 256;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.NoColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const k = canvas.width / sheet.w;
  let last = '';
  // The old picture stays in the red channel while the new one comes in.
  function write(words, color) {
    if (!words) return;
    const [tall, across, ...middles] = places[words.length - 1];
    c.strokeStyle = color;
    c.lineJoin = c.lineCap = 'round';
    for (const [i, digit] of [...words].entries()) {
      c.setTransform(
        (k * across) / 100,
        0,
        0,
        (k * tall) / 150,
        k * (middles[i] - across / 2 - sheet.x),
        canvas.height - k * (tall + 0.35),
      );
      c.lineWidth = 25;
      c.stroke(new Path2D(strokes[digit]));
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  return {
    map,
    show(words) {
      if (words === last) return false;
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#000';
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.globalCompositeOperation = 'lighter';
      write(last, '#f00');
      write(words, '#0f0');
      last = words;
      map.needsUpdate = true;
      return true;
    },
  };
}

// The year again, this time in loose windows over the water: the middle of
// every pane that the four numerals need.
export const yearSize = { tall: 5.4, across: 3.75, gap: 0.62, foot: 1.0, pitch: [0.225, 0.3] };
export function yearSlots(year) {
  const { tall, across, gap, foot, pitch } = yearSize;
  const c = document.createElement('canvas').getContext('2d');
  c.lineJoin = c.lineCap = 'round';
  c.lineWidth = 25;
  const words = String(year),
    width = words.length * across + (words.length - 1) * gap;
  const slots = [];
  for (const [i, digit] of [...words].entries()) {
    const path = new Path2D(strokes[digit]);
    const cols = Math.round(across / pitch[0]),
      rows = Math.round(tall / pitch[1]);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        if (c.isPointInStroke(path, ((x + 0.5) * 100) / cols, ((y + 0.5) * 150) / rows))
          slots.push([
            -width / 2 + i * (across + gap) + ((x + 0.5) * across) / cols,
            foot + tall - ((y + 0.5) * tall) / rows,
          ]);
  }
  return slots;
}
