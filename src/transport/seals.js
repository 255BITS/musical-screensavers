const { sin, cos, PI } = Math;
const tau = 2 * PI;

export function stroke(c, ink, thickness = 1.5, alpha = 1) {
  c.strokeStyle = ink;
  c.lineWidth = thickness;
  c.globalAlpha = alpha;
  c.stroke();
}

export function dot(c, x, y, size, ink, alpha = 1) {
  c.fillStyle = ink;
  c.globalAlpha = alpha;
  c.beginPath();
  c.arc(x, y, size, 0, tau);
  c.fill();
}

export function glint(c, x, y, r, ink, alpha = 1) {
  c.fillStyle = ink;
  c.globalAlpha = alpha;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r * 0.8, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r * 0.8, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fill();
}

// The small instrument beside the title plays the same music as the scene.
// Each drawing is centered on the origin, in a disc of radius 32.
export function seal(c, score, t, bass, high, a, b, points, script, weight = 1) {
  const { name, shape, n } = score;
  const breath = 1 + 0.054 * sin(1.9 * t) + bass * 0.12;
  c.save();
  c.rotate(sin(t * 0.37) * 0.06);
  if (points) {
    c.scale(breath, breath);
    const light = c.createLinearGradient(0, -24, 0, 26);
    light.addColorStop(0, a);
    light.addColorStop(1, b);
    c.fillStyle = light;
    c.globalAlpha = 0.91;
    const step = 1.63 + 0.24 * bass;
    // Bend the little point cloud along the same nine Calligraphy
    // anchors as the title. Through a crossing, loosen the edges first.
    const reach = 1 - weight;
    for (let i = 0; i < points.length; i += 2) {
      let x = points[i] * 0.272,
        y = -points[i + 1] * 0.272;
      if (script) {
        const p = Math.min(7.999, Math.max(0, 4 + x * 0.117));
        const j = Math.floor(p),
          f = p - j,
          at = 8 * j;
        const curl = (1 - f) * script[at + 3] + f * script[at + 11];
        const lift = (1 - f) * script[at + 1] + f * script[at + 9];
        const loose = reach * (0.26 + 0.0014 * (x * x + y * y));
        x += curl * (0.046 * y + loose * 9) + loose * x * 0.17;
        y += lift * (2.08 + loose * 12) + loose * y * 0.14;
      }
      c.fillRect(x - step / 2, y - step / 2, step, step);
      if (i % 86 === 0) {
        const s = sin(i + t * 1.3);
        if (s > 0.46) {
          glint(c, x, y, 2.8 + 1.5 * high, 'white', s * 0.8);
          c.fillStyle = light;
          c.globalAlpha = 0.91;
        }
      }
    }
  } else if (stamps[name]) {
    stamps[name](c, t, breath, high, a, b);
  } else if (shape === 'wheel') {
    c.translate(0, -1);
    c.beginPath();
    c.moveTo(-30, 25);
    c.lineTo(30, 25);
    stroke(c, a, 2);
    for (const side of [-1, 1]) {
      const x = side * 15;
      c.beginPath();
      c.arc(x, 11, 12, 0, tau);
      stroke(c, a, 2);
      for (let j = 0; j < 8; j++) {
        const angle = (j * PI) / 4 + t * 1.7;
        c.beginPath();
        c.moveTo(x, 11);
        c.lineTo(x + 11 * cos(angle), 11 + 11 * sin(angle));
        stroke(c, a, 1, 0.8);
      }
    }
    const x = 6 * cos(1.7 * t),
      y = 11 + 6 * sin(1.7 * t);
    c.beginPath();
    c.moveTo(-15 + x, y);
    c.lineTo(15 + x, y);
    stroke(c, b, 3);
    for (const side of [-1, 1]) dot(c, x + side * 15, y, 3, '#fff');
    c.beginPath();
    for (const [x, y] of [
      [-28, -4],
      [26, -4],
      [26, -15],
      [21, -15],
      [22, -23],
      [15, -23],
      [16, -15],
      [-6, -15],
      [-6, -24],
      [-25, -24],
      [-25, -4],
    ])
      c.lineTo(x, y);
    stroke(c, a, 2);
    c.beginPath();
    c.rect(-20, -19, 8, 9);
    stroke(c, b, 1.5);
    glint(c, 28, -11, 3 + bass * 2, 'white');
  } else if (shape === 'cat') {
    c.scale(1, breath);
    const ear = 2.1 * sin(1.8 * t) + bass * 2;
    c.beginPath();
    c.moveTo(-23, -1);
    c.lineTo(-21, -22 + ear);
    c.lineTo(-9, -12);
    c.quadraticCurveTo(0, -15, 9, -12);
    c.lineTo(21, -22);
    c.lineTo(23, -1);
    c.bezierCurveTo(30, 29, -30, 29, -23, -1);
    stroke(c, a, 2.2);
    dot(c, 0, 7, 2.3, b);
    for (const d of [-1, 1]) {
      c.save();
      c.scale(d, 1);
      c.beginPath();
      c.moveTo(5, 0);
      c.quadraticCurveTo(10, 5 + high * 3, 15, 0);
      stroke(c, a, 2.4);
      c.beginPath();
      c.moveTo(0, 8);
      c.quadraticCurveTo(3, 13, 6, 9);
      stroke(c, b, 1.6);
      c.beginPath();
      c.moveTo(13, 7);
      c.lineTo(30, 5);
      c.moveTo(13, 10);
      c.lineTo(29, 14);
      stroke(c, b, 1.55);
      c.restore();
    }
    glint(c, 3, -23, 4 + high, a);
  } else if (shape === 'octopus') {
    c.translate(0, sin(t * 1.4) * 2);
    for (let i = 0; i < 8; i++) {
      const v = (i - 3.5) / 3.5;
      const reach = v * 27;
      const m = cos(i + 2 * t) * 5;
      const y = 21 - 11 * v * v + m;
      c.beginPath();
      c.moveTo(12 * v, 0);
      c.bezierCurveTo(16 * v + m, 10, reach - m, 26, reach, y);
      c.quadraticCurveTo(reach + v * 4, y - 9, reach - v * 2, y - 5);
      stroke(c, i % 2 ? a : b, 2.2);
    }
    c.beginPath();
    c.ellipse(0, -9, 16 * breath, 15, 0, 0, tau);
    stroke(c, a, 2.2);
    c.fillStyle = a;
    c.globalAlpha = 0.26;
    c.fill();
    for (const x of [-7, 7]) {
      dot(c, x, -7, 3.4, b);
      dot(c, x + 0.7, -7, 1.7, '#121631');
    }
  } else if (shape === 'manta') {
    const wing = -13 + 10 * sin(t * 1.4);
    c.beginPath();
    c.moveTo(0, 3);
    c.quadraticCurveTo(3, 18, 9 * sin(t), 27);
    stroke(c, b, 1.8);
    for (const d of [-1, 1]) {
      c.save();
      c.scale(d, 1);
      c.beginPath();
      c.moveTo(0, -10);
      c.bezierCurveTo(11, -14, 19, wing - 4, 29, wing);
      c.bezierCurveTo(17, 0, 11, 11, 0, 11);
      stroke(c, a, 2.3);
      dot(c, 6, -5, 1.9, b);
      c.restore();
    }
  } else if (shape === 'fish') {
    for (let j = -1; j <= 1; j++) {
      c.save();
      c.translate((j === 0 ? 8 : -8) + 3 * sin(t + j), j * 16);
      c.beginPath();
      c.moveTo(18, 0);
      c.quadraticCurveTo(7, -14, -11, 0);
      c.quadraticCurveTo(7, 14, 18, 0);
      c.moveTo(-10, 0);
      c.lineTo(-17, -5);
      c.lineTo(-17, 5);
      c.closePath();
      stroke(c, j === 0 ? b : a, 1.9);
      dot(c, 10, -1, 1.6, 'white');
      c.restore();
    }
  } else if (shape === 'bell') {
    c.translate(0, -3 + 2.1 * sin(t * 1.6));
    for (let j = 0; j < n; j++) {
      const p = j / (n - 1);
      const x = (p * 2 - 1) * 17;
      const d = (5 + 5 * bass) * sin(t * 2.2 + j * 0.9);
      const end = 21 + 5 * cos(3 + j * 3) + d * 0.35;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + d, 6, x - d * 1.4, 12, x * 0.92 + d, end);
      stroke(c, j % 2 ? a : b, 1.45, 0.95 - 0.22 * cos(j));
      dot(c, x * 0.92 + d, end, 1.35 + (j % 2) * 0.45, b, 0.95);
    }
    c.scale(breath, 2 - breath);
    c.beginPath();
    c.moveTo(-22, 0);
    c.bezierCurveTo(-21, -30, 21, -30, 22, 0);
    c.bezierCurveTo(12, 6, -12, 6, -22, 0);
    stroke(c, a, 2);
    c.fillStyle = a;
    c.globalAlpha = 0.22;
    c.fill();
    for (const scale of [0.36, 0.7, 1]) {
      c.beginPath();
      c.ellipse(0, 0, 21 * scale, 21, 0, PI, tau);
      stroke(c, a, 1.25, 0.7);
    }
    c.beginPath();
    c.ellipse(0, 0, 22, 4, 0, 0, tau);
    stroke(c, b, 1.6);
    dot(c, 22, -18, 1.7 + high, a);
    dot(c, 26, -10, 1, b);
  } else if (shape === 'orbit') {
    c.rotate(-0.38);
    for (let i = 0; i < n; i++) {
      const angle = (i - (n - 1) / 2) * 0.35;
      const q = t * (0.51 + 0.22 * i) + i * 2.5;
      const r = 31 - i * 1.4;
      c.save();
      c.rotate(angle);
      c.beginPath();
      c.ellipse(0, 0, r, 9 + 2 * i, 0, 0, tau);
      stroke(c, i % 2 ? b : a, 1.25, 0.78);
      dot(c, r * cos(q), (9 + 2 * i) * sin(q), 2.6 + high, i % 2 ? a : b);
      c.restore();
    }
    const r = 13 * breath;
    const g = c.createLinearGradient(-9, -11, 9, 11);
    g.addColorStop(0, a);
    g.addColorStop(0.55, b);
    g.addColorStop(1, '#2c3662');
    dot(c, 0, 0, r, g);
    c.beginPath();
    c.ellipse(0, 0, 31, 8, 0, 0.38, PI - 0.38);
    stroke(c, '#fff', 1.5);
    glint(c, -14, -24, 4 + high, b);
    glint(c, 20, 22, 3, a);
  } else if (shape === 'wave' || shape === 'keys') {
    if (shape === 'wave') {
      for (let i = 0; i < n; i++) {
        c.beginPath();
        for (let j = -29; j <= 29; j++) {
          const k = j / 29,
            y = sin(k * PI + t * 1.6 + i * 0.68) * (1 - k * k) * 13 * breath;
          c.lineTo(j, y + (i - (n - 1) * 0.5) * 4.2);
        }
        stroke(c, i % 2 ? a : b, 1.8, 0.92);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1),
          x = (2 * k - 1) * 23;
        const h =
          3 +
          sin(k * PI) * 8 +
          Math.pow(0.5 + 0.5 * cos(4 * t + 1.67 * i), 2) * (7 + 9 * high) +
          bass * (12 - 7 * k);
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x, -h);
        stroke(c, i % 3 ? a : b, 24 / n);
        dot(c, x, -h - 6, 1.5, b);
      }
    }
  } else if (shape === 'record') {
    c.rotate(t * 0.66);
    for (let i = 1; i <= n; i++) {
      const r = 9 + (18 * i) / n;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      stroke(c, i % 2 ? a : b, i === n ? 2 : 1.3, 0.8);
      c.beginPath();
      c.arc(0, 0, r, i * 0.09, i * 0.09 + 0.61);
      stroke(c, 'white', 2, 0.9);
    }
    dot(c, 0, 0, 8 * breath, b);
    dot(c, 0, 0, 3, '#1b1a31');
    dot(c, 0, 27, 3 + high, a);
  } else {
    c.rotate(t * 0.13);
    for (let j = 0; j < n; j++) {
      c.rotate(tau / n);
      c.beginPath();
      if (shape === 'flower') {
        c.ellipse(0, -14 * breath, 33 / n + 2, 13 * breath, 0.22 * sin(t), 0, tau);
        c.fillStyle = j % 2 ? b : a;
        c.globalAlpha = 0.18;
        c.fill();
      } else if (shape === 'star') {
        c.moveTo(0, 0);
        c.lineTo(0, -25 * breath);
        for (const side of [-1, 1]) {
          c.moveTo(0, -14);
          c.lineTo(7 * side, -20);
          c.moveTo(0, -7);
          c.lineTo(5 * side, -11);
        }
      } else {
        c.moveTo(0, -6);
        c.lineTo(0, -28 * breath);
        c.lineTo(16 * sin(tau / n), -16 * cos(tau / n));
        c.closePath();
      }
      stroke(c, j % 2 ? a : b, 1.6);
      dot(c, 0, -27 * breath, 1.7 + high, b);
    }
    dot(c, 0, 0, 4.6, a);
  }
  c.restore();
}

// The stamps share a 64-unit drawing area. Ring, jellyfish, octopus,
// manta, mycelium, record, dahlia, keys and silks use their family drawing
// above. These scenes have a signature silhouette of their own.
function ellipse(c, x, y, w, h, ink, r = 1.7, alpha = 1, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, turn, 0, tau);
  stroke(c, ink, r, alpha);
}
function line(c, x, y, u, v, ink, r = 1.8, alpha = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  stroke(c, ink, r, alpha);
}

const stamps = {
  orrery(c, t, p, h, a, b) {
    c.rotate(-0.35);
    for (let i = 0; i < 3; i++) {
      const r = 12 + 8 * i,
        v = t * (1.33 - 0.35 * i) + i * 2.39;
      ellipse(c, 0, 0, r, r * 0.83, a, 1.3, 0.72);
      dot(c, r * cos(v), r * 0.83 * sin(v), 2.5 + 0.5 * i + h, i === 1 ? a : b);
    }
    dot(c, 0, 0, 6.3 * p, a);
    glint(c, 0, 0, 4 + h, 'white');
  },
  pulsar(c, t, p, h, a, b) {
    c.rotate(-0.23);
    for (let i = 0; i < 6; i++) {
      const q = 0.6 * sin(t * 0.64 + i * 0.5);
      c.beginPath();
      c.ellipse(0, 0, 16 + i * 1.4, 14 + i * 1.6, 0, PI + q, 2 * PI + q);
      stroke(c, i % 2 ? b : a, 1.5, 1 - i * 0.12);
    }
    dot(c, 0, 0, 12 * p, '#03051a');
    ellipse(c, 0, 0, 12 * p, 12 * p, a, 2.2);
    for (let i = 0; i < 2; i++) {
      ellipse(c, 0, 0, 31 - i * 3, 3 + i * 3, i ? a : b, 1.5);
    }
    glint(c, 22 * cos(t), 3 * sin(t), 3.5 + 2 * h, 'white');
  },
  stardust(c, t, p, h, a, b) {
    c.rotate(-0.41);
    c.scale(1, 0.8);
    c.rotate(-t * 0.36);
    for (let i = 0; i < 3; i++) {
      c.rotate(tau / 3);
      c.beginPath();
      for (let j = 0; j <= 45; j++) {
        const u = j / 45,
          angle = u * 4.23 + 0.45 * sin(p);
        c.lineTo((5 + 24 * u) * cos(angle), (5 + 24 * u) * sin(angle));
      }
      stroke(c, i === 1 ? b : a, 1.8, 0.84);
      for (let j = 0; j < 25; j++) {
        const u = j / 25,
          r = 6 + 24 * u,
          q = u * 4.23 + 0.44 + 0.24 * sin(35 * u + t * 0.34);
        dot(c, r * cos(q), r * sin(q), 0.8 + 0.75 * cos(j * 2.1) ** 2, j % 2 ? a : b, 0.93);
      }
      glint(c, 19, -16, 2.6 + h, 'white');
    }
    dot(c, 0, 0, 5 * p, b, 0.6);
    glint(c, 0, 0, 7, 'white');
  },
  redshift(c, t, p, h, a, b) {
    for (let j = 0; j < 6; j++) {
      const age = (t * 0.23 + j / 6) % 1,
        r = 3 + 29 * age ** 1.7;
      const twist = t * 0.26 + 0.72 * age;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const q = (tau * i) / 8 + twist;
        c.lineTo(r * cos(q), r * sin(q));
      }
      c.closePath();
      stroke(c, j % 2 ? a : b, 1 + age, Math.min(1, (1 - age) * 5, age * 8));
    }
    dot(c, 0, 0, 1.5 * p, 'white');
  },
  eclipse(c, t, p, h, a, b) {
    c.rotate(t * 0.12);
    for (let j = 0; j < 28; j++) {
      const r = (24 + 2.7 * cos(2.1 * t + j * 4) + h * 2) * p;
      c.rotate(tau / 28);
      line(c, 0, 20, 0, r, j % 2 ? a : b, 1.5);
    }
    dot(c, 0, 0, 18, a);
    dot(c, 1.9 * cos(t), 1.9 * sin(t), 16.7, '#091025');
    glint(c, -17 * cos(t), -17 * sin(t), 5 + 2 * h, 'white');
  },
  comb(c, t, p, h, a, b) {
    c.rotate(-0.33);
    for (let i = 0; i < 2; i++) ellipse(c, 0, 0, (9 + i * 9) * p, 26 / p, i ? a : b, 1.8);
    for (let j = -5; j <= 5; j++) {
      const d = j * 3.9,
        w = 14 * p * Math.sqrt(1 - ((d * p) / 26) ** 2);
      for (const side of [-1, 1]) {
        const amp = 0.6 + 0.4 * cos(j * 0.8 + 3 * t);
        line(
          c,
          side * w,
          d,
          side * (w + 4),
          d + 2 * sin(t + j * 0.24),
          side === 1 ? a : b,
          2,
          0.5 + 0.5 * amp
        );
      }
    }
    glint(c, 1, -4, 4 + h, a);
  },
  mirage(c, t, p, h, a, b) {
    dot(c, -6, -11, 12 * p, a);
    dot(c, 12, -18, 5.4, b);
    glint(c, 21, -8, 3 + h, 'white');
    for (let i = 0; i < 6; i++) {
      const y = 2 + 4 * i,
        offset = sin(t * 2 + i * 1.8) * 3;
      const w = i ? 18 - 2 * i : 29;
      line(c, offset - w, y, offset + w, y, i % 2 ? b : a, 1.9, 1 - i * 0.077);
    }
  },
  murmuration(c, t, p, h, a, b) {
    for (let i = 0; i < 5; i++) {
      const y = (i - 2) * 10,
        x = 10 - 9.6 * Math.abs(i - 2) + 2 * sin(t + i);
      const s = 12 - 2 * Math.abs(i - 2),
        f = 5.5 + 2.8 * sin(t * 3 - i);
      c.beginPath();
      c.moveTo(x - s, y - f);
      c.quadraticCurveTo(x - 1, y - f, x, y);
      c.quadraticCurveTo(x + 2, y - f, x + s, y - f);
      stroke(c, i % 2 ? b : a, i === 2 ? 2.6 : 1.8);
    }
    glint(c, -19, -3, 3 + h, a);
  },
  dunes(c, t, p, h, a, b) {
    c.translate(2 * sin(t), -7 - 2 * cos(t));
    for (let i = 0; i < 2; i++) {
      const w = 16 - i * 9;
      c.beginPath();
      c.moveTo(-4, 15);
      c.bezierCurveTo(-w - 6, 3, -w, -16, 0, -16);
      c.bezierCurveTo(w, -16, w + 6, 3, 4, 15);
      c.closePath();
      stroke(c, i ? b : a, 1.85);
    }
    c.beginPath();
    c.rect(-3, 18, 6, 4);
    stroke(c, b, 1.7);
    c.translate(-2 * sin(t), 7 + 2 * cos(t));
    c.beginPath();
    c.moveTo(-29, 22);
    c.quadraticCurveTo(-12, 16, 0, 21);
    c.quadraticCurveTo(11, 25, 28, 17);
    stroke(c, a, 1.9);
    glint(c, 24, -14, 3 + h, a);
  },
  garden(c, t, p, h, a, b) {
    c.rotate(0.58);
    c.scale(1, 1 + 0.12 * sin(2 * t));
    line(c, 0, -13, 0, 28, b, 2.4);
    dot(c, 0, -17, 3.7, a);
    for (const side of [-1, 1]) {
      const wing = 0.37 + 0.18 * cos(t * 3);
      ellipse(c, 14 * side, -12, 14, 5 * p, a, 1.8, 1, -side * wing);
      ellipse(c, 12 * side, 3, 12, 5 * p, b, 1.6, 1, side * wing);
    }
  },
  cuttle(c, t, p, h, a, b) {
    c.rotate(-0.32);
    c.translate(0, 1.5 * cos(t));
    for (let j = -2; j <= 2; j++) {
      c.beginPath();
      c.moveTo(-10, j * 3);
      c.bezierCurveTo(-20, j * 4 - 7, -27, j * 7 + 5, -30 + Math.abs(j), j * 7 + 3 * sin(t * 2 + j));
      stroke(c, j % 2 ? a : b, 1.5);
    }
    ellipse(c, 10, 0, 19, 13 * p, a, 2);
    for (let j = 0; j < 4; j++) {
      const x = 6 + j * 5,
        y = 9 - j * 0.65;
      c.beginPath();
      c.moveTo(x, -y);
      c.quadraticCurveTo(x + 6 * cos(t + j * 0.4), 0, x, y);
      stroke(c, b, 1.6);
    }
    dot(c, -9, 0, 10, a);
    dot(c, -11, -2, 5, '#081829');
    glint(c, -12, -3, 2.8 + h, 'white');
  },
  moonbell(c, t, p, h, a, b) {
    c.rotate(t * 0.23);
    ellipse(c, 0, 0, 24 * p, 24 * p, a, 2);
    for (let i = 0; i < 4; i++) {
      c.rotate(PI / 2);
      c.beginPath();
      c.arc(0, -11, 6 * p, -0.2 * PI, 1.2 * PI);
      stroke(c, b, 2.3);
    }
    for (let i = 0; i < 24; i++) {
      c.rotate(tau / 24);
      line(c, 0, 24 * p, 1.6 * sin(t + i), 28 * p + 1.5 * cos(i + t), a, 1.35, 0.9);
    }
    glint(c, 0, 0, 3 + h, 'white');
  },

  pendulum(c, t, p, h, a, b) {
    line(c, -27, -21, 27, -21, a, 2.1);
    for (let i = -2; i <= 2; i++) {
      const anchor = 9 * i;
      const turn = Math.max(0, (sin(t * 2.4) * i) / 2) * (Math.abs(i) === 2 ? 0.31 : 0.014);
      const x = anchor + Math.sign(i) * 37 * sin(turn);
      const y = -21 + 37 * cos(turn);
      line(c, anchor, -21, x, y, b, 1.4);
      dot(c, x, y, 4.1, i % 2 ? b : a);
      dot(c, x - 1, y - 1, 1.23, 'white');
    }
  },
  metropolis(c, t, p, h, a, b) {
    c.beginPath();
    c.moveTo(-27, 17);
    for (let i = 0; i < 6; i++) {
      const x = -27 + i * 9,
        y = [-4, -16, -23, -8, -14, 0][i];
      c.lineTo(x, y);
      c.lineTo(x + 9, y);
      for (let j = 0; y + j * 5 < 10; j++) {
        c.save();
        c.globalAlpha = 0.62 + 0.38 * cos(2 * t + i * 8 + j * 1.7);
        c.fillStyle = i % 2 ? b : a;
        c.fillRect(x + 3, y + 4 + j * 5, 3, 2.4);
        c.restore();
      }
    }
    c.lineTo(27, 17);
    c.closePath();
    stroke(c, a, 1.75);
    line(c, -4.5, -24, -4.5, -29, b, 1.65);
    for (let j = 0; j < 3; j++) {
      const x = 41 * ((t * 0.26 + j / 3) % 1) - 20;
      line(c, x - 4, 22, x + 4, 22, j % 2 ? a : b, 1.8);
    }
  },
  marbles(c, t, p, h, a, b) {
    for (let i = 0; i < 2; i++) {
      const k = i * 2 - 1;
      c.beginPath();
      c.moveTo(k * 25, -23 + 28 * i);
      c.quadraticCurveTo(k * 3, -9 + 28 * i, -k * 22, -10 + 28 * i);
      stroke(c, i ? a : b, 2);
      const f = 0.5 + 0.43 * sin(t * 1.75 + i);
      const x = k * (25 - 47 * f),
        y = -30 + f * (28 - 15 * f) + 28 * i;
      dot(c, x, y, 6.4, i ? b : a);
      dot(c, x - 1.6, y - 1.6, 2, 'white');
    }
    dot(c, 18, -16, 4.5 * p, b);
    dot(c, 17, -17, 1.5, 'white');
  },
  trefoil(c, t, p, h, a, b) {
    c.rotate(t * 0.3);
    for (let j = 0; j < 3; j++) {
      c.rotate(tau / 3);
      c.beginPath();
      for (let i = 0; i <= 56; i++) {
        const q = (tau * i) / (3 * 56);
        c.lineTo(9 * (sin(q) + 2 * sin(2 * q)), 9 * (cos(q) - 2 * cos(2 * q)));
      }
      stroke(c, '#091227', 5.3);
      stroke(c, j % 2 ? b : a, 2.3);
    }
  },
  harmonograph(c, t, p, h, a, b) {
    c.rotate(-0.5);
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      for (let i = 0; i <= 144; i++) {
        const q = (i * tau) / 144;
        c.lineTo(21 * cos(3 * q + j * 0.38 + t * 0.52), 22 * sin(4 * q + j * 0.38));
      }
      stroke(c, j ? a : b, 1.5, 0.86);
    }
  },
  lava(c, t, p, h, a, b) {
    c.beginPath();
    c.moveTo(-8, -26);
    c.lineTo(8, -26);
    c.lineTo(17, 13);
    c.lineTo(10, 23);
    c.lineTo(-10, 23);
    c.lineTo(-17, 13);
    c.closePath();
    stroke(c, a, 2);
    line(c, -9, -20, 9, -20, a);
    line(c, -10, 26, 10, 26, a, 2.3);
    for (let j = 0; j < 3; j++) {
      const f = (j / 3 + t * 0.132) % 1,
        x = 4.5 * sin(t + j * 6);
      const r = (4.8 + 1.5 * cos(6 * f)) * Math.min(1, (1 - f) * 7, f * 7) * p;
      dot(c, x, 18 - f * 33, r, j % 2 ? a : b, 0.94);
    }
  },
  prism(c, t, p, h, a, b) {
    c.rotate(0.05 * sin(t));
    for (let j = -2; j <= 2; j++) {
      line(c, 9, -2, 31, 6 + j * (4 + h), ['#ffaca3', a, '#ffe9a3', '#b0fbc6', b][j + 2], 1.9);
    }
    line(c, -31, 9, -12, 1, 'white', 2);
    line(c, -12, 1, 9, -2, 'white', 1.35);
    c.beginPath();
    c.moveTo(-23, 19);
    c.lineTo(-1, -23);
    c.lineTo(20, 19);
    c.closePath();
    stroke(c, a, 2.25);
    glint(c, 9, -2, 3 + 2 * h, 'white');
  },
  helix(c, t, p, h, a, b) {
    c.rotate(-0.89);
    for (let i = -6; i <= 6; i++) {
      const y = i * 5,
        x = 13 * cos(y * 0.11 + t);
      line(c, -x, y, x, y, b, 1.3, 0.73);
    }
    for (const side of [-1, 1]) {
      c.beginPath();
      for (let y = -30; y <= 30; y++) c.lineTo(side * 13 * cos(y * 0.11 + t), y);
      stroke(c, side === 1 ? a : b, 2.1);
      for (let j = -3; j <= 3; j++) dot(c, side * 13 * cos(1.1 * j + t), j * 10, 1.85, a);
    }
  },
  nave(c, t, p, h, a, b) {
    c.rotate(t * 0.12);
    for (let i = 0; i < 8; i++) {
      c.rotate(tau / 8);
      c.beginPath();
      c.moveTo(-5.5, 11);
      c.quadraticCurveTo(-5.5, 20, 0, 25 + h);
      c.quadraticCurveTo(5.5, 20, 5.5, 11);
      c.closePath();
      stroke(c, i % 2 ? b : a, 1.6);
    }
    ellipse(c, 0, 0, 27.5, 27.5, b);
    dot(c, 0, 0, 5 * p, a);
  },
  agate(c, t, p, h, a, b) {
    c.rotate(t * 0.2);
    for (let j = 0; j < 5; j++) {
      c.beginPath();
      for (let i = 0; i <= 65; i++) {
        const q = (tau * i) / 65;
        const r = 6 + j * 4.73 + (1 + 0.65 * j) * sin(3 * q + t * 0.63 + j * 0.34) + 1.27 * cos(5 * q + t);
        c.lineTo(r * cos(q), r * sin(q));
      }
      stroke(c, j % 2 ? a : b, j === 3 ? 3 : 1.5);
    }
    dot(c, 0, 0, 2.1 * p, a);
  },
  iris(c, t, p, h, a, b) {
    c.rotate(t * 0.15);
    for (let j = 0; j < 18; j++) {
      c.rotate(tau / 18);
      c.beginPath();
      c.moveTo(8 * p, 0);
      c.quadraticCurveTo(16, 4 * cos(t), 25, 0);
      stroke(c, j % 2 ? a : b, 2.1);
    }
    dot(c, 0, 0, 10 * p, '#05081b');
    ellipse(c, 0, 0, 10 * p, 10 * p, b, 1.8);
    dot(c, -4, -4, 2.5 + h, 'white');
    ellipse(c, 0, 0, 27, 27, a);
  },
  mosaic(c, t, p, h, a, b) {
    c.rotate(-0.1 * t);
    const size = 8.8 * p;
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4);
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(size, -19);
      c.lineTo(0, -29);
      c.lineTo(-size, -19);
      c.closePath();
      stroke(c, i % 2 ? b : a, 1.65);
    }
    glint(c, 0, 0, 6 + h, a);
  },
  julia(c, t, p, h, a, b) {
    for (let j = 0; j < 2; j++) {
      c.rotate(PI);
      for (let k = 0; k < 3; k++) {
        c.save();
        c.translate(-14 + 11 * k, -2 + 8 * k);
        c.rotate(0.32 * t + k * 2);
        c.beginPath();
        for (let i = 0; i <= 52; i++) {
          const r = 11 * (1 - i / 52) + 0.5,
            q = i * 0.18;
          c.lineTo(r * cos(q), r * sin(q));
        }
        stroke(c, k % 2 ? a : b, 1.7);
        c.restore();
      }
    }
  },
};
