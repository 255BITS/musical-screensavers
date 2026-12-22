import * as T from 'three';
import { random, mix } from '../random.js';

// The city in the mirage: a palace among palms, painted once. Red is how much
// light falls on a place, green what it is made of (0 stone, 128 leaves, 255
// tiles), blue its lamps. The lake gives it the colors of the hour.
const wide = 44,
  high = 16.5;
const ink = (light, kind = 0, lamp = 0) =>
  `rgb(${Math.round(255 * light)},${Math.round(255 * kind)},${Math.round(255 * lamp)})`;

export function* city(seed, side) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 768;
  const c = canvas.getContext('2d'),
    rng = random(seed ^ 0x7a11);
  // Light comes from the side of the sun.
  c.setTransform((-side * 2048) / wide, 0, 0, -768 / high, 1024, 768);
  const across = (x, r, kind, low = 0.22, bright = 0.95) => {
    const g = c.createLinearGradient(x - r, 0, x + r, 0);
    g.addColorStop(0, ink(low, kind));
    g.addColorStop(0.62, ink(mix(low, bright, 0.6), kind));
    g.addColorStop(0.86, ink(bright, kind));
    g.addColorStop(1, ink(mix(low, bright, 0.75), kind));
    return g;
  };
  const box = (x, y, w, h) => c.fillRect(x - w / 2, y, w, h);
  function arch(x, y, w, h) {
    c.beginPath();
    c.moveTo(x - w / 2, y);
    c.lineTo(x - w / 2, y + h * 0.56);
    c.bezierCurveTo(x - w * 0.56, y + h * 0.8, x - w * 0.16, y + h * 0.88, x, y + h);
    c.bezierCurveTo(x + w * 0.16, y + h * 0.88, x + w * 0.56, y + h * 0.8, x + w / 2, y + h * 0.56);
    c.lineTo(x + w / 2, y);
    c.fill();
  }
  function lit(x, y, w, h, on = 1) {
    c.fillStyle = ink(0.12);
    arch(x, y - 0.03, w * 1.35, h * 1.13);
    c.fillStyle = ink(0.4, 0, on);
    arch(x, y, w, h);
    // A lattice in the larger ones.
    if (w < 0.34) return;
    c.fillStyle = ink(0.15, 0, 0.12);
    for (let k = -1; k < 2; k++) box(x + (k * w) / 4, y, w * 0.05, h * 0.72);
    box(x, y + h * 0.36, w, h * 0.03);
  }
  function finial(x, y, r) {
    c.fillStyle = c.strokeStyle = ink(1, 1, 0.25);
    box(x, y - 0.1 * r, 0.07 * r + 0.015, 0.75 * r);
    c.beginPath();
    c.arc(x, y + 0.14 * r, 0.085 * r + 0.02, 0, 7);
    c.fill();
    c.lineWidth = 0.05 * r + 0.02;
    c.beginPath();
    c.arc(x, y + 0.82 * r, 0.16 * r + 0.02, 2.5, 6.9);
    c.stroke();
  }
  function dome(x, y, r) {
    // A drum with small windows, and an onion on it.
    c.fillStyle = across(x, r * 0.8, 0);
    box(x, y - 0.02, r * 1.56, r * 0.46);
    c.fillStyle = ink(0.95);
    box(x, y + r * 0.4, r * 1.7, r * 0.07);
    for (let k = -2; k < 3; k++) lit(x + k * r * 0.29, y + r * 0.06, r * 0.13, r * 0.27, 0.9);
    y += r * 0.46;
    const line = (k) => {
      c.moveTo(x, y);
      c.lineTo(x + 0.76 * r * k, y);
      c.bezierCurveTo(
        x + 1.14 * r * k,
        y + 0.3 * r,
        x + 1.1 * r * k,
        y + 0.86 * r,
        x + 0.56 * r * k,
        y + 1.24 * r,
      );
      c.bezierCurveTo(x + 0.26 * r * k, y + 1.45 * r, x + 0.08 * r * k, y + 1.55 * r, x, y + 1.86 * r);
    };
    const g = c.createRadialGradient(
      x + 0.36 * r,
      y + 0.72 * r,
      0.05 * r,
      x + 0.1 * r,
      y + 0.6 * r,
      1.25 * r,
    );
    g.addColorStop(0, ink(1, 1));
    g.addColorStop(0.35, ink(0.72, 1));
    g.addColorStop(1, ink(0.16, 1));
    c.fillStyle = g;
    for (const k of [-1, 1]) {
      c.beginPath();
      line(k);
      c.fill();
    }
    // Ribs, closer together toward the edge.
    c.lineWidth = 0.022 * r + 0.008;
    c.strokeStyle = ink(0.24, 1);
    for (let i = -3; i < 4; i++) {
      c.beginPath();
      const k = Math.sin(i * 0.44);
      c.moveTo(x + 0.76 * r * k, y);
      c.bezierCurveTo(
        x + 1.14 * r * k,
        y + 0.3 * r,
        x + 1.1 * r * k,
        y + 0.86 * r,
        x + 0.56 * r * k,
        y + 1.24 * r,
      );
      c.bezierCurveTo(x + 0.26 * r * k, y + 1.45 * r, x + 0.08 * r * k, y + 1.55 * r, x, y + 1.86 * r);
      c.stroke();
    }
    c.fillStyle = ink(1, 1, 0.1);
    box(x, y - 0.03 * r, 1.58 * r, 0.07 * r);
    finial(x, y + 1.84 * r, r * 0.6 + 0.12);
  }
  function minaret(x, h, r) {
    const tier = (y0, y1, a, b) => {
      c.fillStyle = across(x, a, 0, 0.2, 1);
      c.beginPath();
      c.moveTo(x - a, y0);
      c.lineTo(x - b, y1);
      c.lineTo(x + b, y1);
      c.lineTo(x + a, y0);
      c.fill();
    };
    const balcony = (y, a) => {
      tier(y - a * 0.5, y, a * 0.95, a * 1.75);
      c.fillStyle = across(x, a * 1.8, 0, 0.4, 1);
      box(x, y, a * 3.6, a * 0.5);
      c.fillStyle = ink(0.3, 0, 1);
      for (let k = -2; k < 3; k++) box(x + k * a * 0.62, y + a * 0.55, a * 0.2, a * 0.22);
    };
    tier(0, h * 0.5, r * 1.15, r * 0.95);
    // A band of tiles winds round the shaft.
    c.strokeStyle = ink(0.75, 1);
    c.lineWidth = r * 0.2;
    for (let y = 0.8; y < h * 0.46; y += r * 1.5) {
      c.beginPath();
      c.moveTo(x - r, y);
      c.lineTo(x + r, y + r * 0.7);
      c.stroke();
    }
    tier(h * 0.5, h * 0.8, r * 0.85, r * 0.72);
    lit(x, h * 0.6, r * 0.42, r * 1.7);
    tier(h * 0.8, h * 0.93, r * 0.6, r * 0.55);
    lit(x, h * 0.83, r * 0.4, h * 0.075);
    balcony(h * 0.5, r);
    balcony(h * 0.8, r * 0.8);
    c.fillStyle = ink(0.85, 1);
    c.beginPath();
    c.moveTo(x - r * 0.72, h * 0.93);
    c.bezierCurveTo(x - r * 1.0, h * 0.96, x - r * 0.35, h * 0.985, x, h * 1.03);
    c.bezierCurveTo(x + r * 0.35, h * 0.985, x + r * 1.0, h * 0.96, x + r * 0.72, h * 0.93);
    c.fill();
    finial(x, h * 1.02, r * 1.3);
  }
  function wall(x, w, h) {
    c.fillStyle = across(x, w / 2, 0, 0.3, 0.86);
    box(x, 0, w, h);
    const n = Math.max(3, Math.round(w / 0.3));
    for (let i = 0; i < n; i++) box(x - w / 2 + ((i + 0.5) * w) / n, h, (w / n) * 0.55, 0.16);
    c.fillStyle = ink(0.98);
    box(x, h - 0.16, w, 0.07);
    c.fillStyle = ink(0.6, 1);
    box(x, h - 0.38, w, 0.15);
  }
  function house(x, w, h) {
    wall(x, w, h);
    const n = Math.max(1, Math.round(w / 0.55));
    for (let y = 0.35; y < h - 0.95; y += 1.02)
      for (let i = 0; i < n; i++)
        lit(x - w / 2 + ((i + 0.5) * w) / n, y, 0.2, 0.52, rng() < 0.72 ? 0.6 + 0.4 * rng() : 0.05);
  }
  function palm(x, h, lean) {
    c.strokeStyle = ink(0.34, 0.5);
    c.lineCap = 'round';
    const tx = x + lean,
      n = 11;
    for (let i = 0; i < 12; i++) {
      const at = (k) => [x + lean * k * k, h * k];
      c.lineWidth = 0.19 - 0.007 * i;
      c.strokeStyle = ink(i % 2 ? 0.3 : 0.46, 0.4);
      c.beginPath();
      c.moveTo(...at(i / 12));
      c.lineTo(...at((i + 1) / 12));
      c.stroke();
    }
    for (let i = 0; i < n; i++) {
      const a = -0.5 + (i / (n - 1)) * (Math.PI + 1),
        r = 1.35 + 0.35 * rng();
      const ex = tx + r * Math.cos(a) * 1.15,
        ey = h + r * Math.sin(a) * 0.62 - 0.55;
      const mx = tx + r * 0.62 * Math.cos(a),
        my = h + r * 0.75 * Math.sin(a) + 0.28;
      c.strokeStyle = ink(0.35 + 0.5 * Math.max(0, Math.cos(a - 0.9)), 0.5);
      c.lineWidth = 0.035;
      c.beginPath();
      for (let k = 0; k <= 1.001; k += 0.045) {
        const u = 1 - k,
          px = u * u * tx + 2 * u * k * mx + k * k * ex,
          py = u * u * h + 2 * u * k * my + k * k * ey;
        const long = 0.42 * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12));
        c.moveTo(px, py);
        c.lineTo(px + 0.24 * Math.cos(a), py - long);
        c.moveTo(px, py);
        c.lineTo(px + 0.36 * Math.cos(a), py + 0.12 * long);
      }
      c.stroke();
    }
    c.fillStyle = ink(0.5, 0.2, 0.5);
    for (const k of [-0.16, 0, 0.15]) {
      c.beginPath();
      c.arc(tx + k, h - 0.16, 0.1, 0, 7);
      c.fill();
    }
  }
  // Lanterns on a string from one roof to the next.
  function lanterns(x0, y0, x1, y1, sag) {
    const n = Math.round(Math.abs(x1 - x0) / 0.42);
    c.strokeStyle = ink(0.2);
    c.lineWidth = 0.025;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      c.lineTo(mix(x0, x1, k), mix(y0, y1, k) - 4 * sag * k * (1 - k));
    }
    c.stroke();
    for (let i = 1; i < n; i++) {
      const k = i / n,
        x = mix(x0, x1, k),
        y = mix(y0, y1, k) - 4 * sag * k * (1 - k);
      const g = c.createRadialGradient(x, y - 0.1, 0, x, y - 0.1, 0.13);
      g.addColorStop(0, ink(1, 0, 1));
      g.addColorStop(0.7, ink(0.8, 0, 0.9));
      g.addColorStop(1, ink(0.4, 0, 0.4));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, y - 0.1, 0.09, 0.12, 0, 0, 7);
      c.fill();
    }
  }

  yield;
  // The far quarters are pale. Lower toward the ends of the town.
  c.globalAlpha = 0.5;
  for (let i = -7; i < 8; i++) {
    const x = i * 2.45 + 0.7 * rng(),
      fall = 1 - Math.abs(i) / 9;
    house(x, 2, 1.6 + 3.6 * fall * (0.6 + 0.5 * rng()));
    if (rng() < 0.55) minaret(x + 1.1, 4 + 6.5 * fall * (0.75 + 0.35 * rng()), 0.17);
    else dome(x, 1.6 + 2.6 * fall, 0.5 + 0.5 * rng());
  }
  c.globalAlpha = 1;
  yield;
  for (const k of [-1, 1]) {
    let x = 7.6;
    for (let i = 0; i < 4; i++) {
      const w = 2.1 + 1.1 * rng(),
        h = 3.7 - 0.55 * i + 0.9 * rng();
      if (i === 1 || i === 3) minaret(k * (x + w + 0.1), 9.4 - 1.5 * i + rng(), 0.26);
      house(k * (x + w / 2), w, h);
      if (i !== 2 || rng() < 0.5) dome(k * (x + w / 2), h + 0.1, 0.62 + 0.3 * rng());
      x += w + 0.25;
    }
  }
  yield;
  // The palace: four towers, three domes, a gate as high as a house.
  for (const k of [-1, 1]) {
    minaret(k * 6.9, 13.4, 0.36);
    minaret(k * 3.9, 11, 0.27);
    wall(k * 4.6, 4.3, 4.4);
    for (let i = 0; i < 4; i++) {
      lit(k * (3.1 + i * 1.02), 0.25, 0.62, 1.75);
      lit(k * (3.1 + i * 1.02), 2.5, 0.4, 0.95, 0.85);
    }
    dome(k * 4.9, 4.55, 1.12);
  }
  wall(0, 5.4, 5.6);
  dome(0, 5.7, 2.35);
  c.fillStyle = ink(0.75, 1);
  arch(0, 0, 3.1, 5);
  c.fillStyle = ink(0.2);
  arch(0, 0, 2.6, 4.45);
  lit(0, 0, 1.7, 3.3);
  for (const k of [-1, 1]) for (let y = 0.4; y < 4.6; y += 1.35) lit(k * 2.05, y, 0.42, 0.9, 0.8);
  for (const k of [-1, 1]) {
    lanterns(k * 7, 6.4, k * 11.4, 4.7, 1);
    lanterns(k * 11.4, 4.7, k * 16, 3.8, 0.9);
    lanterns(k * 2.7, 5.4, k * 6.9, 6.4, 0.9);
  }
  yield;
  // Gardens at the water.
  for (let i = 0; i < 17; i++) {
    const x = -20 + 2.5 * i + 1.3 * (rng() - 0.5);
    if (Math.abs(x) < 2.2) continue;
    palm(x, 2.3 + 2.6 * rng() + (Math.abs(x) > 15 ? 1.4 : 0), (rng() - 0.5) * 1.3);
  }
  yield;
  for (let i = 0; i < 70; i++) {
    const x = -21 + 42 * rng(),
      r = 0.2 + 0.3 * rng();
    c.fillStyle = ink(0.25 + 0.3 * rng(), 0.5);
    c.beginPath();
    c.ellipse(x, 0.05, r * 1.3, r, 0, 0, 7);
    c.fill();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

export const cityGLSL = /* glsl */ `
uniform sampler2D town;
vec4 cityAt(vec2 q,float side){
  q.x-=3.5*side;
  vec2 uv=vec2(.5+q.x/${wide.toFixed(1)},q.y/${high.toFixed(1)});
  if(abs(uv.x-.5)>.5||uv.y>1.||uv.y<0.)return vec4(0.);
  vec4 t=texture2D(town,uv);
  vec3 lo=night()?vec3(.03,.045,.17):dusk()?vec3(.13,.018,.1):vec3(.2,.055,.1);
  vec3 hi=night()?vec3(.34,.46,.86):dusk()?vec3(1.2,.36,.17):vec3(1.,.56,.28);
  vec3 stone=mix(lo,hi,t.r);
  vec3 glaze=night()?mix(dye[0],dye[1],.35):dye[1]*1.15;
  vec3 tile=mix(glaze*.13,mix(glaze,dye[2],(night()?1.:.6)*smoothstep(.5,1.,t.r))*1.1,t.r);
  vec3 leaf=mix(lo*vec3(.25,.5,.35),(night()?vec3(.06,.26,.3):dusk()?vec3(.5,.34,.12):vec3(.25,.5,.2)),t.r);
  vec3 c=t.g<.5?mix(stone,leaf,t.g*2.):mix(leaf,tile,t.g*2.-1.);
  if(t.g>.72)c=tile;
  // Each quarter has a note, and its lamps burn with it.
  float level=beat(int(mod(floor(q.x*.5)+36.,12.)));
  c=mix(c,vec3(2.3,1.25,.42)*(.42+1.3*level),t.b*(night()?1.:dusk()?.95:.7));
  // Evening mist on the ground.
  c=mix(c,mistColor()*1.1,.15*exp(-.8*q.y));
  return vec4(c,t.a);
}
`;
