import { holidayInk, letteringDust } from '../holiday-ink.js';
import { meter } from '../transport/light.js';
import { paperClock } from '../clock.js';
import { clamp, random, smooth, TAU } from '../random.js';
import { viewport } from '../viewport.js';
import { silence } from '../audio.js';
import { Currents } from '../weather-code.js';
import { cue, framing, greeting, playerInset } from '../greetings.js';
import { winterAlbum } from './folio.js';
import { almanac, countdown, clockHands, greetingFor } from './calendar.js';
import { catalog } from './catalog.js';
import { celebration, dialMotion } from './canvas-day.js';
import { Movement } from './direction.js';
import { Paper } from '../transitions/paper.js';
import { Resolution } from '../radio/resolution.js';
import { paperMusic } from '../radio/sounding-paper.js';
import { visualCanvas } from '../radio/canvas.js';

const { sin, cos } = Math;
const palettes = {
  musicbox: ['#070f32', '#4e2042', '#162141', '#ffa323', '#fff3ae', '#67e8db'],
  january: ['#210e41', '#b0565d', '#1e1233', '#ff9456', '#fff3c4', '#75d9e4'],
  midnight: ['#030923', '#4a3d80', '#100e2e', '#fca744', '#fff4d2', '#54d5ff'],
  woodchuck: ['#101b45', '#d67761', '#45395b', '#ff7729', '#ffef98', '#ffa264'],
  courtship: ['#180e37', '#972750', '#24102c', '#ff4569', '#ffd9ca', '#ff9dd6'],
  equinox: ['#0a233c', '#11796e', '#0f3736', '#ffb542', '#fff4bf', '#9cffe1'],
  summer: ['#142054', '#514395', '#141642', '#e891ff', '#ffd780', '#fffeba'],
  autumn: ['#181232', '#964428', '#2b1424', '#ec503a', '#ffd362', '#ff903b'],
};
function disk(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

// Cache the distant scenery. The responsive foreground still runs the
// active holiday's director, three motion models and motif on the CPU.
function background(entry, colors, rng, fields) {
  const sheet = document.createElement('canvas');
  sheet.width = 2400;
  sheet.height = 1000;
  const ctx = sheet.getContext('2d');
  const v = ctx.createLinearGradient(0, 0, 0, 1000);
  v.addColorStop(0, colors[0]);
  v.addColorStop(0.66, colors[1]);
  v.addColorStop(1, colors[0]);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 2400, 1000);
  for (let i = 0; i < 1576; i++) {
    ctx.globalAlpha = 0.11 + 0.532 * rng();
    ctx.fillStyle = colors[4 + (i % 2)];
    disk(ctx, rng() * 2400, rng() * 742, 0.41 + 1.17 * rng());
  }
  ctx.globalAlpha = 1;
  if (entry.name === 'midnight') {
    for (let i = 0; i < 74; i++) {
      const a = fields[0][i],
        x = i * 33,
        y = 623 - 183 * a[1];
      ctx.fillStyle = colors[2];
      ctx.fillRect(x, y, 31, 780 - y);
      if (a[7] > 0.09) ctx.fillRect(x + 6, y - 23, 19, 27);
      for (let j = 0; j < 4; j++)
        for (let k = y + 7; k < 765; k += 13) {
          if (rng() < 0.46) continue;
          ctx.fillStyle = rng() < 0.4 ? colors[5] : colors[3];
          ctx.fillRect(x + 5 + 6 * j, k, 2, 5);
        }
    }
  } else {
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.61 + 0.19 * i;
      ctx.fillStyle = colors[2];
      ctx.beginPath();
      ctx.moveTo(0, 1000);
      for (let x = 0; x <= 2400; x += 10) {
        const a = fields[0][x / 10];
        const y = 635 + i * 76 + 47 * cos(x * 0.011 + 3 * i) + 57 * sin(x * 0.006 + i) + 22 * a[1];
        ctx.lineTo(x, y);
      }
      ctx.lineTo(2400, 1000);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (entry.name === 'musicbox' || entry.name === 'woodchuck') {
    for (let i = 0; i < 87; i++) {
      const x = i * 28,
        y = 761 + 53 * sin(x * 0.01),
        h = 123 + 95 * fields[0][i][3];
      for (let j = 0; j < 4; j++) {
        const l = y - h + j * h * 0.196,
          r = h * (0.091 + j * 0.047);
        ctx.fillStyle = colors[2];
        ctx.beginPath();
        ctx.moveTo(x - r, l + h * 0.44);
        ctx.lineTo(x, l);
        ctx.lineTo(x + r, l + h * 0.44);
        ctx.fill();
        ctx.fillStyle = '#f3ecff55';
        ctx.beginPath();
        ctx.moveTo(x - r * 0.85, l + h * 0.36);
        ctx.lineTo(x, l);
        ctx.lineTo(x + r * 0.71, l + h * 0.31);
        ctx.fill();
      }
    }
  }
  if (entry.name === 'equinox') {
    for (let i = 0; i < 2000; i++) {
      const x = rng() * 2400,
        y = 751 + 258 * rng(),
        a = fields[1][i % 640];
      ctx.fillStyle = colors[3 + (i % 3)];
      ctx.globalAlpha = 0.354 + 0.236 * a[0];
      disk(ctx, x, y, 1.09 + 2.71 * rng());
    }
  } else {
    ctx.fillStyle = colors[2];
    ctx.fillRect(0, 759, 2400, 241);
    for (let i = 0; i < 1908; i++) {
      ctx.globalAlpha = rng() * 0.251;
      ctx.fillStyle = colors[i % 2 ? 1 : 4];
      ctx.fillRect(2400 * rng(), 759 + 241 * rng(), 1 + 56 * rng(), 1.25);
    }
  }
  return sheet;
}

function canvasScene(canvas, models, seed, entry, mode, stroke) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const rng = random(seed);
  const net = catalog[entry.name];
  const air = new Currents(models, random(seed ^ 2145));
  const movement = new Movement(models.nets[entry.name], seed);
  const emblem = models.nets[net.motif].table();
  const fields = net.fields.map((n) => Array.from({ length: 640 }, () => models.nets[n].sample(rng, 0.197)));
  const dial = entry.name === 'midnight' ? dialMotion(emblem) : null;
  const colors =
    entry.phase === 'day' && dial ? palettes.january : palettes[entry.phase] || palettes[entry.name];
  const paint = celebration(entry, colors, fields, stroke);
  const sky = background(entry, colors, rng, fields);
  const motes = fields[2].map((a) => [rng(), rng(), rng(), ...a]);
  const seal = document.createElement('canvas');
  seal.width = seal.height = 766;
  const ink = seal.getContext('2d');
  let words = greetingFor(entry);
  const titles = greeting(() => words, emblem);
  const trails = new Float32Array(512 * 3);
  const pen = holidayInk(entry.name, seed);
  const day = entry.phase === 'day';
  const advance = paperClock((dt, music) => {
    air.advance(dt, music);
    movement.step(dt, air);
  });
  let captionArea;
  function draw(t, music, date, event, ending = false, now = t) {
    advance(t, music, now);
    const left = entry.name === 'equinox';
    const heart = entry.name === 'courtship';
    const seconds = entry.name === 'midnight' ? countdown(date) : null;
    words = greetingFor(event, seconds);
    const s = movement.pose;
    const aspect = canvas.width / canvas.height;
    const scale = Math.max(canvas.height / 1000, canvas.width / 2240);
    const width = canvas.width / scale,
      h = canvas.height / scale;
    const shot = framing(aspect, left ? -1 : 1, playerInset(mode));
    captionArea = words ? shot : null;
    const q = seconds !== null ? 0.43 : ((t + 2.85) % 27.6) / 17.181;
    const { balance, reveal, fade } = cue(q);
    const dx = words ? -shot.shiftX * width * balance : 0;
    const dy = words ? shot.shiftY * h * balance : 0;
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, -1200 + 38 * sin(0.108 * t), -500);
    const size = Math.min(width / 908, h / 1000) * (day ? 1.04 : 0.918) * (0.928 + 0.079 * s[6]);
    const x = dx + 43 * s[4],
      y = -61 - dy + 49 * s[5];
    ink.clearRect(0, 0, 766, 766);
    ink.globalCompositeOperation = 'lighter';
    const hands = dial ? clockHands(date) : null;
    const shape = dial ? dial(hands) : emblem;
    const turn = dial ? 0 : 0.082 * sin(movement.tempo * 0.427) + s[7] * 0.074;
    const wings = left ? 0.711 + 0.282 * cos(movement.tempo * 7.33) : 1;
    const spread = day ? 17.6 : 6.19;
    const wave = 0.5 + 0.5 * sin(movement.tempo * 1.176);
    for (let i = 0; i < 2048; i++) {
      const a = fields[0][i % 640],
        b = fields[1][i % 640];
      const u = shape[2 * i],
        v = shape[2 * i + 1];
      const gate = 0.5 + 0.5 * sin(2.745 * t + a[6] * 5.2);
      const lag = (1 - gate) * (spread + 21 * air.accent.body) * (0.69 + 0.31 * wave);
      // Only bend the clock's perimeter. Countdown hands must still
      // read the time. Follow a wing, a heart lobe or a carousel spoke.
      const seat = Math.atan2(v, u) / TAU;
      const path = left ? Math.abs(u) : Math.hypot(u, v);
      // Play the heart from its centre seam out toward both lobes.
      const kick = stroke.part(0, heart ? Math.abs(u) : path, seat),
        bow = stroke.part(1, path, seat);
      const flex = dial ? smooth(0.47, 0.83, path) : 1;
      const px =
        383 +
        flex * (u * (left ? 52 : 19) * kick - 21 * v * bow) +
        u * wings * 294 +
        lag * a[3] +
        s[8] * b[1] * 6;
      const py =
        383 -
        flex *
          (26 * u * bow +
            (left ? 27 * Math.abs(u) : 17 * v) * kick +
            13 * b[1] * stroke.part(2, path, seat)) -
        v * 294 +
        lag * b[2] +
        s[9] * a[0] * 6;
      const r = 1.76 + 1.48 * gate + 0.717 * b[5] + 0.39 * air.level;
      ink.fillStyle = colors[3 + (i % 3)];
      ink.globalAlpha = 0.127;
      ink.fillRect(px - r * 1.53, py - r * 1.53, r * 3.06, r * 3.06);
      ink.globalAlpha = 0.521 + gate * 0.383;
      ink.fillRect(px - r * 0.5, py - r * 0.5, r, r);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(size, size);
    ctx.globalCompositeOperation = 'lighter';
    paint(ctx, seal, movement, hands);
    if ((entry.name === 'courtship' && !day) || entry.name === 'midnight') {
      ctx.globalAlpha = 0.221;
      for (let k = 0; k < 140; k += 3)
        ctx.drawImage(
          seal,
          0,
          689 - 3 * k,
          766,
          5,
          -383 + 13 * sin(k * 0.783 + t * 2.416),
          328 + k,
          766,
          2.19
        );
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of motes) {
      const k = (a[1] + (air.fall + 0.3 * movement.tempo) * (0.033 + 0.023 * a[2])) % 1;
      const px =
        (a[0] - 0.5) * width +
        43 * stroke.part(1, k, a[0]) * a[4] +
        38 * sin(t * 0.87 + a[4] * 6.913) +
        32 * a[5] +
        22 * air.wind;
      const py = -28 * stroke.part(2, k, a[0]) + (entry.name === 'midnight' ? 1 - k : k) * h - h * 0.5;
      ctx.fillStyle = colors[a[8] > 0.26 ? 5 : a[8] < -0.14 ? 3 : 4];
      ctx.globalAlpha = clamp(0.391 + 0.217 * a[3] + 0.125 * air.sparkle);
      if (entry.name === 'courtship') {
        ctx.fillRect(px, py, 4 + 3 * a[2], 8 + 6 * a[2]);
      } else disk(ctx, px, py, clamp(1.21 + 1.467 * a[2] + 0.95 * a[5] + 0.553 * air.level, 0.31, 4.61));
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (!ending && words && q < 0.7) {
      titles.update(t, trails, seed ^ 829, seconds > 1 ? greetingFor(event, seconds - 1) : null);
      const a = shot.width * width,
        b = shot.height * h;
      const cx = (shot.x - 0.5) * width,
        cy = (0.5 - shot.y) * h;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowColor = colors[0];
      ctx.shadowBlur = 12;
      ctx.globalAlpha = fade * smooth(0.021, 0.479, reveal);
      ctx.drawImage(titles.canvas, -a * 0.5, -b * 0.5, a, b);
      ctx.shadowBlur = 0;
      letteringDust(ctx, pen, t, air, s, trails, fields[2], a, b, reveal, fade, colors[4]);
      ctx.restore();
    }
    if (MIDWINTER_QA)
      return {
        scene: entry.name,
        edition: event.key,
        days: event.days,
        countdown: seconds,
        title: words,
        level: air.level,
      };
  }
  return {
    draw,
    pose: movement.pose,
    get captionArea() {
      return captionArea;
    },
  };
}

export function calendarCanvas(canvas, models, seed, mode = {}) {
  const current = almanac(mode);
  const resonate = paperMusic(models.nets, seed);
  // Size both moving plates together. Use a separate budget for the
  // short two-scene interval so it cannot lower the following piece.
  const quality = new Resolution(1600, 960);
  let mixing = false;
  function fit() {
    const limit = mixing ? Math.max(736, Math.round((quality.limit * 0.54) / 32) * 32) : quality.limit;
    const [w, h] = viewport(limit);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    paper.c.resetTransform();
  }
  const paper = new Paper(canvas, models.nets, seed, () => {
    if (!mixing) quality.next();
    mixing = true;
    fit();
  });
  paper.stroke = resonate.stroke;
  fit();
  let entry,
    scene,
    origin,
    bridge,
    request = false;
  const name = () => scene.name ?? entry.name;
  function select(event, t, music, date, manual) {
    if (entry?.key === event.key) return;
    let previous,
      quick = false;
    if (scene) {
      previous = name();
      quick = entry.name === 'midnight' && event.name === 'midnight' && event.phase === 'day';
      if (manual) {
        bridge = { scene, entry, origin };
      } else {
        // Keep yesterday's date or a countdown off today's screen.
        scene.draw(t - origin, music, date, entry, true, t);
        if (paper.fixed) paper.paint();
        paper.freeze();
      }
    }
    entry = event;
    origin = t;
    scene =
      event.name === 'music'
        ? visualCanvas(canvas, models, seed, paper)
        : event.name === 'christmas' || event.name === 'musicbox'
          ? winterAlbum(
              canvas,
              models,
              seed,
              event,
              paper,
              () => canvasScene(canvas, models, seed, event, mode, paper.stroke),
              mode
            )
          : canvasScene(canvas, models, seed, event, mode, paper.stroke);
    if (previous) paper.begin(previous, name(), quick ? 0.748 : 1.74);
  }
  let small;
  function light() {
    if (!small) {
      const page = document.createElement('canvas');
      page.width = 128;
      page.height = 72;
      small = page.getContext('2d', { willReadFrequently: true });
    }
    small.drawImage(canvas, 0, 0, 128, 72);
    return meter(small.getImageData(0, 0, 128, 72).data);
  }
  select(current(), 0);
  return {
    resize() {
      fit();
      paper.resize();
    },
    ...(MIDWINTER_QA ? { plates: () => paper.plates } : {}),
    music() {
      request = true;
    },
    draw(t, music = silence, displayTime) {
      if (MIDWINTER_QA && window.testMusic) music = window.testMusic(t);
      resonate.play(displayTime ?? t, music);
      paper.motion.listen(t, music);
      const busy = paper.motion.sample();
      if (!busy) {
        if (mixing) {
          mixing = false;
          quality.clear();
          fit();
        } else if (
          Number.isFinite(displayTime) &&
          quality.sample(displayTime, Math.max(canvas.width, canvas.height))
        )
          fit();
        bridge = null;
        paper.fixed = null;
      }
      const manual = request && !busy;
      if (manual) {
        request = false;
        mode.musicOnly = true;
        scene.skip?.();
      }
      const date = new Date(),
        event = current(date);
      select(event, t, music, date, manual);
      if (bridge) {
        bridge.scene.draw(t - bridge.origin, music, date, bridge.entry, false, t, true);
        paper.layer.drawImage(canvas, 0, 0);
        paper.c.resetTransform();
      }
      const info = scene.draw(t - origin, music, date, event, false, t);
      const vibration = resonate.paint(paper, name());
      const pass = paper.paint();
      mode.cue?.(
        t,
        name(),
        pass,
        music,
        canvas.width / canvas.height,
        scene.pose,
        light,
        scene.captionArea,
        null,
        null,
        vibration
      );
      mode.lens?.paint(paper.c, scene.captionArea);
      if (MIDWINTER_QA && info)
        return {
          ...info,
          transition: pass?.kind,
          duration: pass?.duration,
          route: pass && Array.from(pass.controls),
          blend: pass ? 1 - smooth(0, pass.duration, t - pass.start) : 0,
        };
    },
  };
}
