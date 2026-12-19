// A close view of the very same eight sectors sampled by the arms
// in Octopus. The root, bend and tip read different parts of a note.
// No additional detector, oscillator or change of style while scrubbing.
import { Strokes } from '../../src/radio/stroke.js';

const tau = 2 * Math.PI;
const inks = ['#ffc79c', '#a2ebd3', '#adcafa'];

export function closeup(canvas, stroke) {
  const c = canvas.getContext('2d');
  c.resetTransform();
  c.clearRect(0, 0, 320, 320);
  c.translate(160, 160);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.globalAlpha = 1;
  const backing = c.createRadialGradient(0, 0, 24, 0, 0, 156);
  backing.addColorStop(0, '#131529f7');
  backing.addColorStop(1, '#07081ae0');
  c.fillStyle = backing;
  c.beginPath();
  c.arc(0, 0, 154, 0, tau);
  c.fill();
  c.strokeStyle = '#ecf6ff61';
  c.lineWidth = 1.5;
  c.stroke();
  for (let i = 0; i < 64; i++) {
    c.rotate(tau / 64);
    c.beginPath();
    c.moveTo(146, 0);
    c.lineTo(i % 8 ? 143 : 136, 0);
    c.stroke();
  }
  // A dot marks the first row on the strip below the picture.
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(142, 0, 4, 0, tau);
  c.fill();
  for (let arm = 0; arm < 8; arm++) {
    const seat = arm / 8;
    for (let lane = 0; lane < 3; lane++) {
      const hand = lane - 1;
      c.strokeStyle = c.fillStyle = inks[lane];
      c.beginPath();
      let x,
        y,
        peak = 0;
      for (let k = 0; k <= 48; k++) {
        const u = k / 48;
        const amplitude = stroke.part(lane, u, seat);
        const reach = stroke.at(lane, u, 1);
        const open = Math.sin(Math.PI * u);
        const a =
          seat * tau +
          0.53 * u -
          0.43 +
          (0.078 + 0.112 * open) * hand +
          (0.39 + 0.21 * hand) * amplitude +
          0.27 * reach * open;
        const r = 19 + 80 * u + 36 * amplitude * (0.3 + 0.7 * u);
        x = r * Math.cos(a);
        y = r * Math.sin(a);
        c.lineTo(x, y);
        peak = Math.max(peak, amplitude);
      }
      c.globalAlpha = Math.min(1, 0.43 + 0.69 * Math.sqrt(peak));
      c.lineWidth = 3.5 + 2.6 * peak;
      c.stroke();
      c.beginPath();
      c.arc(x, y, 4.5 + 1.8 * peak, 0, tau);
      c.fill();
    }
  }
}

// Unroll the dial clockwise from the right, one row per arm. A column
// is one displayed frame. The same four distances as the listening
// test cover the base, elbow and tip without favouring the last tap.
export function armScore(frames) {
  const stroke = new Strokes();
  const width = frames.length * 12,
    height = 8 * 16;
  const keys = [...document.querySelectorAll('#frets button')];
  const layers = inks.map((ink, lane) => {
    const image = document.createElement('canvas');
    image.width = width;
    image.height = height;
    const c = image.getContext('2d');
    c.fillStyle = ink;
    for (const [i, pixels] of frames.entries()) {
      stroke.pixels.set(pixels);
      for (let arm = 0; arm < 8; arm++) {
        let load = 0;
        for (let j = 0; j <= 3; j++) load += stroke.part(lane, j / 3, arm / 8);
        if (load <= 0) continue;
        c.globalAlpha = Math.min(1, (load * 0.62) ** 0.84);
        c.fillRect(i * 12, arm * 16 + lane * 4 + 2, 12, 4);
      }
    }
    return image;
  });
  return (ctx, at) => {
    const w = ctx.canvas.width;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#10121b';
    ctx.fillRect(0, 0, w, height);
    ctx.fillStyle = '#ffffff0f';
    for (let j = 1; j < 8; j++) ctx.fillRect(0, j * 16 - 1, w, 1);
    for (const [lane, layer] of layers.entries()) {
      if (keys[lane].getAttribute('aria-pressed') === 'true') ctx.drawImage(layer, 0, 0, w, height);
    }
    const x = ((at + 0.5) * w) / frames.length;
    ctx.fillStyle = '#ffffff15';
    ctx.fillRect(x - 5, 0, 10, height);
    ctx.fillStyle = '#ffffffe0';
    ctx.fillRect(Math.round(x) - 1, 0, 2, height);
  };
}
