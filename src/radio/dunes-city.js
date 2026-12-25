import * as T from 'three';
import { random, mix } from '../random.js';

// The city in the mirage, painted once: towers of black basalt with slits of
// fire, ribs of something that lay down between them, and a citadel split from
// top to bottom. Red is how much light falls on a place, green what it is made
// of (0 stone, 255 bone), blue the fire inside. The lake gives it the colors of
// the hour, and its own dead sun behind.
const wide = 44,
  high = 16.5;
const ink = (light, kind = 0, lamp = 0) =>
  `rgb(${Math.round(255 * light)},${Math.round(255 * kind)},${Math.round(255 * lamp)})`;

export function* city(seed, side) {
  const canvas = document.createElement('canvas');
  canvas.width = 2560;
  canvas.height = 960;
  const c = canvas.getContext('2d'),
    rng = random(seed ^ 0x7a11);
  // Light comes from the side of the sun.
  c.setTransform((-side * canvas.width) / wide, 0, 0, -canvas.height / high, canvas.width / 2, canvas.height);
  c.lineCap = 'butt';
  const shape = (points) => {
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    c.closePath();
  };
  // Across a shaft: a black face, a gray one, and an edge that catches light.
  const across = (x, r, low, bright) => {
    const g = c.createLinearGradient(x - r, 0, x + r, 0);
    g.addColorStop(0, ink(mix(low, bright, 0.22)));
    g.addColorStop(0.06, ink(low));
    g.addColorStop(0.55, ink(mix(low, bright, 0.1)));
    g.addColorStop(0.57, ink(mix(low, bright, 0.32)));
    g.addColorStop(0.93, ink(mix(low, bright, 0.45)));
    g.addColorStop(1, ink(bright));
    return g;
  };
  // A slit of fire: hot in the middle, and a breath of it on the stone.
  function slit(x, y, w, h, on = 1) {
    const g = c.createLinearGradient(x - w * 3.2, 0, x + w * 3.2, 0);
    g.addColorStop(0, `rgba(60,0,60,0)`);
    g.addColorStop(0.5, `rgba(90,0,${Math.round(110 * on)},.6)`);
    g.addColorStop(1, `rgba(60,0,60,0)`);
    c.fillStyle = g;
    c.fillRect(x - w * 3.2, y, w * 6.4, h);
    c.fillStyle = ink(0.02);
    c.fillRect(x - w * 0.95, y - w * 0.6, w * 1.9, h + w * 1.6);
    const f = c.createLinearGradient(0, y, 0, y + h);
    f.addColorStop(0, ink(0.3, 0, on));
    f.addColorStop(1, ink(0.2, 0, 0.45 * on));
    c.fillStyle = f;
    shape([
      [x - w * 0.5, y],
      [x + w * 0.5, y],
      [x + w * 0.42, y + h * 0.9],
      [x, y + h],
      [x - w * 0.42, y + h * 0.9],
    ]);
    c.fill();
  }
  // One stage of a tower, from half width a to half width b, with its courses
  // and the deep flutes between its ribs.
  function stage(x, y0, y1, a, b, low, bright) {
    shape([
      [x - a, y0],
      [x - b, y1],
      [x + b, y1],
      [x + a, y0],
    ]);
    c.fillStyle = across(x, a, low, bright);
    c.fill();
    c.save();
    c.clip();
    const n = Math.max(2, Math.round(a / 0.16));
    for (let i = 1; i < n; i++) {
      const u = -1 + (2 * i) / n;
      c.strokeStyle = ink(low * 0.35);
      c.lineWidth = 0.05;
      c.beginPath();
      c.moveTo(x + a * u, y0);
      c.lineTo(x + b * u, y1);
      c.stroke();
      c.strokeStyle = ink(mix(low, bright, 0.3 + 0.3 * Math.max(0, u)));
      c.lineWidth = 0.016;
      c.beginPath();
      c.moveTo(x + a * u - 0.035, y0);
      c.lineTo(x + b * u - 0.035, y1);
      c.stroke();
    }
    for (let y = y0 + 0.2 * rng(); y < y1; y += 0.16 + 0.22 * rng()) {
      c.strokeStyle = `rgba(0,0,0,${0.25 + 0.4 * rng()})`;
      c.lineWidth = 0.022;
      const u = -1 + 1.6 * rng();
      c.beginPath();
      c.moveTo(x + a * u, y);
      c.lineTo(x + a * (u + 0.3 + 0.9 * rng()), y);
      c.stroke();
    }
    c.restore();
    // The ledge above it, lit, over a line of shade.
    c.fillStyle = ink(low * 0.3);
    c.fillRect(x - b * 1.03, y1 - 0.12, b * 2.06, 0.08);
    c.fillStyle = across(x, b * 1.12, low, bright * 1.05);
    c.fillRect(x - b * 1.12, y1 - 0.05, b * 2.24, 0.1);
  }
  const thorn = (x, y, w, h, lean, low, bright) => {
    c.fillStyle = across(x, w, low, bright);
    c.beginPath();
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x - w * 0.5 + lean * 0.2, y + h * 0.45, x + lean, y + h);
    c.quadraticCurveTo(x + w * 0.9 + lean * 0.2, y + h * 0.4, x + w, y);
    c.fill();
  };
  // A tower: each stage narrower than the one below, thorns at every shoulder.
  function tower(x, h, r, { low = 0.05, bright = 0.62, stages = 3, fire = 1 } = {}) {
    let y = 0,
      a = r;
    for (let i = 0; i < stages; i++) {
      const y1 = y + (h * [0.46, 0.27, 0.17, 0.1][i]) / [1, 0.73, 0.9, 1][stages - 1],
        b = a * 0.86;
      for (const k of [-1, 1]) if (i) thorn(x + k * a * 1.16, y, a * 0.2, (y1 - y) * 0.42, k * 0.04, low, bright);
      stage(x, y, y1, a, b, low, bright);
      if (fire) {
        const tall = (y1 - y) * (0.5 + 0.2 * rng());
        slit(x + a * 0.08, y + (y1 - y) * 0.2, 0.045 + a * 0.05, tall, fire * (0.75 + 0.25 * rng()));
        if (a > 0.55)
          for (const k of [-1, 1])
            if (rng() < 0.7) slit(x + k * a * 0.52, y + (y1 - y) * 0.32, 0.04 + a * 0.02, tall * 0.55, 0.7 * fire);
      }
      y = y1;
      a = b * 0.72;
    }
    // The crown is broken off at a slant, or runs out in a needle.
    const last = Math.max(0.3, h - y);
    if (rng() < 0.6) thorn(x, y, a, last + 0.4, 0, low, bright);
    for (const k of [-1, 1]) thorn(x + k * a * 0.95, y, a * 0.34, last * (0.7 + 0.5 * rng()), k * 0.12, low, bright);
  }
  // A wall of buttresses with a torn top.
  function rampart(x0, x1, h, low, bright) {
    const n = Math.round(Math.abs(x1 - x0) / 0.62),
      w = Math.abs(x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = Math.min(x0, x1) + (i + 0.5) * w,
        t = h * (0.78 + 0.35 * rng());
      stage(x, 0, t, w * 0.56, w * 0.5, low, bright);
      if (i % 3 === 1) slit(x, 0.35 * t, 0.06, 0.36 * t, 0.65 + 0.3 * rng());
      if (rng() < 0.5) thorn(x + w * 0.3, t, 0.07, 0.5 + 0.5 * rng(), 0, low, bright);
    }
  }
  // A flying span between two towers, thin over nothing, with what hangs from it.
  function span(x0, x1, y, sag, low, bright) {
    c.strokeStyle = ink(mix(low, bright, 0.35));
    c.lineWidth = 0.11;
    c.beginPath();
    c.moveTo(x0, y);
    c.quadraticCurveTo((x0 + x1) / 2, y - sag, x1, y);
    c.stroke();
    c.strokeStyle = ink(bright);
    c.lineWidth = 0.025;
    c.beginPath();
    c.moveTo(x0, y + 0.06);
    c.quadraticCurveTo((x0 + x1) / 2, y - sag + 0.06, x1, y + 0.06);
    c.stroke();
    c.strokeStyle = ink(mix(low, bright, 0.25));
    for (let k = 0.12; k < 0.95; k += 0.09 + 0.07 * rng()) {
      const x = mix(x0, x1, k),
        t = y - 2 * sag * k * (1 - k),
        long = 0.3 + 1.1 * rng();
      c.lineWidth = 0.022;
      c.beginPath();
      c.moveTo(x, t);
      c.lineTo(x, t - long);
      c.stroke();
      if (rng() < 0.4) {
        c.fillStyle = ink(0.1);
        c.fillRect(x - 0.07, t - long - 0.24, 0.14, 0.26);
        c.fillStyle = ink(0.2, 0, 0.9);
        c.fillRect(x - 0.025, t - long - 0.2, 0.05, 0.16);
      }
    }
  }
  // A rib as long as a tower is high, rooted in the sand, bent over the city.
  function rib(x, h, reach, w) {
    const line = (d) => {
      c.moveTo(x + d, 0);
      c.bezierCurveTo(x - reach * 0.42 + d * 0.9, h * 0.42, x - reach * 0.25 + d * 0.7, h * 0.92, x + reach, h);
    };
    for (const [d, m, l] of [
      [0, 1.35, 0.1],
      [0, 1, 0.42],
      [w * 0.2, 0.55, 0.78],
      [w * 0.36, 0.13, 1],
    ]) {
      c.strokeStyle = ink(l, 1);
      // Thinner toward its end: drawn in ten lengths.
      for (const [dash, t] of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [0.36 + 0.066 * i, 1 - 0.094 * i])) {
        c.lineWidth = w * m * t;
        c.setLineDash([h * 1.35 * dash, 99]);
        c.beginPath();
        line(d * t);
        c.stroke();
      }
    }
    c.setLineDash([]);
    // Cracks across it.
    c.fillStyle = ink(0.12, 1);
    for (let k = 0; k < 5; k++) c.fillRect(x - reach * 0.12 - w * 0.6, h * (0.06 + 0.07 * k + 0.04 * rng()), w * rng(), 0.03);
  }

  yield;
  // Three depths. What is far off is paler, and has no edges.
  for (let i = -10; i < 11; i++) {
    const x = i * 1.75 + 0.8 * rng(),
      fall = 1 - Math.abs(i) / 13;
    tower(x, 2 + 8.5 * fall * (0.55 + 0.5 * rng()), 0.36 + 0.3 * rng(), { low: 0.24, bright: 0.34, fire: 0.42 });
  }
  yield;
  for (const k of [-1, 1]) {
    rib(k * 12.6, 9.8, -k * 4.2, 0.62);
    rib(k * 16.6, 7.4, -k * 3.4, 0.54);
    let x = 5.6;
    for (let i = 0; i < 6; i++) {
      const r = 0.62 + 0.34 * rng(),
        h = (11.6 - 1.55 * i) * (0.72 + 0.4 * rng());
      const last = x;
      x += r + 0.5;
      tower(k * x, h, r, { low: 0.07, bright: 0.5 });
      if (i && i < 5) span(k * (last - 0.4), k * (x - r * 0.4), h * 0.5, 0.55, 0.07, 0.5);
      x += r + 0.35 + 0.7 * rng();
    }
  }
  yield;
  // The citadel: two horns of rock leaning together, and the fire between.
  for (const k of [-1, 1]) {
    tower(k * 4.6, 10.6 + 1.2 * rng(), 0.8, { bright: 0.7 });
    span(k * 2.1, k * 4.3, 6.9, 0.7, 0.05, 0.7);
    span(k * 5.2, k * 7.4, 5.2, 0.7, 0.05, 0.6);
  }
  const glow = c.createLinearGradient(0, 0, 0, 13);
  glow.addColorStop(0, ink(0.4, 0, 1));
  glow.addColorStop(0.75, ink(0.3, 0, 0.8));
  glow.addColorStop(1, ink(0.1, 0, 0.1));
  c.fillStyle = glow;
  shape([
    [-0.6, 0],
    [0.6, 0],
    [0.3, 5],
    [0.05, 12.6],
    [-0.05, 12.6],
    [-0.3, 5],
  ]);
  c.fill();
  for (const k of [-1, 1]) {
    const horn = [
      [k * 2.75, 0],
      [k * 2.45, 3.4],
      [k * 2.05, 3.5],
      [k * 1.85, 7.2],
      [k * 1.5, 7.35],
      [k * 1.2, 10.8],
      [k * 0.72, 15.4],
      [k * 0.42, 11.6],
      [k * 0.24, 9.6],
      [k * 0.07, 8.7],
      [k * 0.15, 6.9],
      [k * 0.05, 6.1],
      [k * 0.2, 4.4],
      [k * 0.1, 3.3],
      [k * 0.31, 1.9],
      [k * 0.24, 0],
    ];
    shape(horn);
    const g = c.createLinearGradient(k * 0.2, 0, k * 2.7, 0);
    g.addColorStop(0, ink(0.34, 0, 0.34));
    g.addColorStop(0.1, ink(0.06));
    g.addColorStop(0.72, ink(k < 0 ? 0.05 : 0.2));
    g.addColorStop(1, ink(k < 0 ? 0.2 : 0.85));
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    // Columns of basalt: broken lengths, each a little out of line.
    for (let x = 0.3; x < 2.8; x += 0.17) {
      let y = 0;
      while (y < 15) {
        const long = 0.7 + 2.2 * rng(),
          sway = -0.075 * y * (x / 2.7);
        c.fillStyle = `rgba(0,0,0,${0.15 + 0.5 * rng()})`;
        c.fillRect(k * (x + sway), y, 0.06 + 0.06 * rng(), long);
        c.fillStyle = `rgba(255,0,0,${(k < 0 ? 0.12 : 0.26) * rng()})`;
        c.fillRect(k * (x + sway) + 0.1, y, 0.02, long * 0.9);
        y += long + 0.05;
      }
    }
    c.restore();
    for (const [x, y, h] of [
      [0.95, 1.1, 2.2],
      [1.65, 1.5, 1.4],
      [2.15, 0.9, 1.7],
      [0.85, 4.6, 1.9],
      [1.45, 4.9, 1.5],
      [0.75, 8.1, 1.6],
    ])
      slit(k * x, y, 0.075, h, 0.7 + 0.3 * rng());
    for (const [x, y, h] of [
      [2.5, 3.4, 1.6],
      [1.95, 7.2, 1.9],
      [1.3, 10.6, 1.5],
    ])
      thorn(k * x, y, 0.15, h, k * 0.12, 0.05, 0.75);
  }
  yield;
  for (const k of [-1, 1]) {
    rampart(k * 2.9, k * 10.5, 2.1, 0.04, 0.42);
    rampart(k * 10.6, k * 17, 1.35, 0.04, 0.34);
    rib(k * 8.7, 8.4, -k * 3.0, 0.66);
  }
  yield;
  // Rubble where it stands in the sand.
  for (let i = 0; i < 190; i++) {
    const x = -21 + 42 * rng(),
      r = (0.08 + 0.3 * rng()) * (1 - Math.abs(x) / 30);
    if (Math.abs(x) < 0.5) continue;
    c.fillStyle = ink(0.03 + 0.2 * rng() * rng());
    shape([
      [x - r * 1.3, 0],
      [x - r * 0.8, r * (0.5 + 0.5 * rng())],
      [x + r * 0.3, r * (0.8 + 0.7 * rng())],
      [x + r * 1.4, 0],
    ]);
    c.fill();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

// q is a place in the mirror, up from the far shore; `risen` how much of the
// city there is. Its own sky comes with it.
export const cityGLSL = /* glsl */ `
uniform sampler2D town;
vec3 cityAt(vec2 q,float side,float risen,vec3 behind){
  q.x-=3.5*side;
  // Hot air: slow long waves, quicker and closer near the ground.
  float low=exp(-.3*q.y);
  q.x+=.07*sin(q.y*1.3-1.7*clock)+.05*low*sin(q.y*2.3-2.9*clock+q.x*.6);
  q.y+=.05*sin(q.x*.9+1.1*clock);
  // A light with no source stands behind the towers, and in it a sun that is
  // out: a black disc in a thin burning ring.
  vec3 pale=night()?vec3(.05,.105,.13):dusk()?vec3(.62,.07,.02):vec3(.5,.2,.055);
  vec2 far1=q-vec2(0.,7.9);
  float r=length(far1);
  vec3 c=mix(behind,pale,risen*(.2+.8*exp(-.14*max(0.,q.y)))*exp(-.0035*q.x*q.x));
  float px=max(fwidth(r),.01);
  float tongue=noise(vec2(3.2*atan(far1.x,far1.y+.001),.25*clock)*vec2(2.,1.))*(.5+.5*far1.y/max(r,.1));
  vec3 fire=mix(vec3(1.5,.26,.04),vec3(1.7,.8,.3),.25+.75*punch.x);
  float ring=smoothstep(4.5-px,4.5+px,r);
  float corona=ring*(exp(-3.2*(r-4.5))+.35*tongue*exp(-.9*(r-4.5)));
  c=mix(c*mix(1.,.07,risen),c,ring)+fire*corona*risen*(.6+.5*punch.x);
  vec2 uv=vec2(.5+q.x/${wide.toFixed(1)},(q.y+(1.-risen)*16.7)/${high.toFixed(1)});
  if(abs(uv.x-.5)<.5&&uv.y<1.&&uv.y>0.){
    vec4 t=texture2D(town,uv);
    vec3 lo=night()?vec3(.0035,.0055,.009):dusk()?vec3(.014,.003,.005):vec3(.012,.006,.005);
    vec3 hi=night()?vec3(.1,.17,.21):dusk()?vec3(.55,.09,.03):vec3(.42,.19,.07);
    vec3 bone=night()?vec3(.3,.31,.25):dusk()?vec3(.8,.3,.13):vec3(.62,.4,.2);
    vec3 s=mix(mix(lo,hi,t.r*t.r),bone*(.02+.75*t.r*t.r*t.r)*(.55+.6*smoothstep(0.,9.,q.y)),t.g);
    // Each quarter has a note, and its fires burn with it.
    float level=beat(int(mod(floor(q.x*.5)+36.,12.)));
    s+=vec3(2.1,.52,.08)*t.b*t.b*(.45+1.1*level);
    // Its foot is lost in the glare.
    s=mix(s,pale,.42*exp(-1.1*max(0.,q.y)));
    c=mix(c,s,t.a*smoothstep(0.,.3,risen));
  }
  return c;
}
`;
