import { aperture, localLight } from './light.js';
import { generator } from './nibs.js';
import { materials } from './materials.js';

export const unit = (x) => Math.min(1, Math.max(0, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (x) => unit(x) ** 2 * (3 - 2 * unit(x));

export function rgb(value) {
  return [value >> 16, (value >> 8) & 255, value & 255];
}
export function blend(a, b, q) {
  return [mix(a[0], b[0], q), mix(a[1], b[1], q), mix(a[2], b[2], q)];
}
export const ink = (v) => 'rgb(' + v.map((x) => Math.round(Math.min(255, Math.max(0, x)))).join(' ') + ')';

function portrait(name) {
  return materials[name][2];
}

// Protect the part of the frame that moves even when it is dark, such
// as the black centre of the accretion disc or the tree before it lights.
// The card and railway bands also leave room for *future* greetings.
function composition(zone, x, y, span, em, tall) {
  const d = Math.max(0, Math.abs(x - 0.5) - 0.42 * span);
  const dx = Math.min(1, d * 4.1);
  const off = Math.hypot(d * 3.72, (y - 0.46) * 3.25);
  if (zone === 'card') return tall ? (y < 0.31 ? 0.33 : -2) : y < 0.201 ? 0.61 - 1.75 * y : -2;
  if (zone === 'bridge' || zone === 'river') return y > 0.605 && y < 0.81 ? 0.43 + dx * 0.07 : -0.66;
  if (zone === 'lake') return 0.37 - 1.62 * Math.abs(y - 0.69) - 0.4 * unit(1 - off);
  if (zone === 'pond') return dx * 0.22 - 0.4 * Math.abs(y - 0.57) - 0.15 * unit(1 - off);
  if (zone === 'sky') return 0.24 - 1.28 * Math.abs(y - 0.23) + 0.07 * dx;
  if (zone === 'city') return dx * 0.31 - 0.74 * Math.abs(y - 0.32) - 0.37 * unit(1 - off);
  if (zone === 'fire') return dx * 0.26 - 0.5 * Math.abs(y - 0.29) - 0.65 * unit(1 - off);
  const rim = zone === 'disc' || zone === 'reef';
  return (
    (rim ? -1.51 : -0.52) * unit(1.03 - off) +
    dx * (rim ? 0.2 : 0.08) -
    0.7 * Math.abs(y - (tall ? 0.31 : 0.49)) -
    0.26 * unit((em * 1.9 - y) * 9)
  );
}

// Normalized in the same top-down frame as the light meter. Keep a
// little extra air above the flake and below any script descenders.
export function overlaps(box, x, y, span, em) {
  if (!box) return 0;
  const dx = Math.abs(x - box[0]) - (span * 0.5 + box[2] * 0.46);
  const dy = Math.abs(y - box[1]) - (em * 0.85 + box[3] * 0.48);
  return unit(0.7 - 24 * dx) * unit(0.8 - 32 * dy);
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// One row even on portrait screens. The music controls and the filmmaker
// use the same units so the leading seal never lands in the line of type.
export function deckSize(w, h) {
  const compact = (w < 710 && h > 350) || (w < 800 && h >= w);
  const scale = compact
    ? Math.min(1.12, w / 420, h / 550)
    : Math.min(w / 1030, h / 540, Math.max(0.81, w / 1280));
  return { compact, scale, inset: ((compact ? 156 : 164) * scale) / h };
}

export function stageSize(width, height, compact) {
  const scale = compact ? 1 : 1.13;
  return {
    width,
    height,
    scale,
    compact,
    length: Math.floor(Math.min((0.85 * width) / scale, compact ? 320 : 747)),
  };
}

// Pick one landing for the entire phrase. Only the light and the pen can
// drift after this. A scene crossing never reflows, restarts or moves it.
export function setting(frame, stage, take, script, previous) {
  const { width, height, compact } = stage;
  const scene = frame.mix < 0.5 ? frame.a : frame.b;
  const [start, finish, zone] = materials[scene.name];
  const tall = width / height < 1.21;
  const aspect = width / height;
  // A long holiday song can share the greeting's column. Limit the
  // reduction to one optical step and never change it during the line.
  const scale =
    zone === 'card' && !tall && frame.caption
      ? Math.max(0.81 * stage.scale, Math.min(stage.scale, (0.448 * width) / take.line.width))
      : stage.scale;
  const span = (take.line.width * scale) / width;
  const em = (take.line.em * scale) / height;
  const margin = Math.min(0.5, (compact ? 0.064 : 0.095) + span * 0.5);
  const card = zone === 'card';
  const tree = scene.name === 'illumination';
  const rising = scene.name === 'woodchuck';
  const top = card ? Math.max(0.086, em * 0.98) : Math.max(0.151, em * 1.22);
  const bottom = Math.min(0.745, 1 - (compact ? 173 : 168) / height - em * 0.55);
  const high = Math.max(top, bottom);
  // The same prior row judges every site so candidate ordering measures
  // the picture. A later musical phrase gets a new row.
  const seed =
    (Math.imul(1 + Math.round(take.start * 12), 997) +
      9781 * take.figure +
      71 * (frame.direction?.[9] ?? 0) +
      103 * (frame.script?.[19] ?? 0)) >>>
    0;
  const pen = generator('lightwell');
  const left = (frame.direction?.[1] ?? 0) / 127;
  const hand = take.figure === 0 ? -1 : take.figure === 1 ? 1 : Math.sign(left || 1);
  const prefer = 0.47 + 0.19 * script[1] + (take.figure === 2 ? -0.12 : 0.09);
  let best = -Infinity,
    spot;
  const cols = margin > 0.4 ? 3 : 7;
  const rows = 7;
  const v = new Float32Array(8);
  for (let j = 0; j <= rows; j++) {
    const y = mix(top, high, j / rows);
    for (let i = 0; i < cols; i++) {
      const x = mix(margin, 1 - margin, i / (cols - 1));
      const safety = Math.min(
        composition(portrait(frame.a.name), x, y, span, em, tall),
        composition(portrait(frame.b.name), x, y, span, em, tall)
      );
      const cell = frame.light ? aperture(frame.light, x, y, span, em, aspect) : null;
      if (cell) pen.run(cell.values, seed, v);
      const centre = 1 - Math.min(1, Math.hypot(2 * x - 1, 2 * y - 1));
      const near = previous ? smooth(1 - distance(previous, { x, y }) * 3.6) : 0;
      const edge = (i === 0 || i === cols - 1 ? 0.075 : 0) + (j === 0 || j === rows ? 0.168 : 0);
      const cover = overlaps(frame.caption, x, y, span, em);
      // The camera shifts the subject away from the greeting. Protect
      // both the star before it lights and the hat before it rises.
      const crown = 0.5 - 0.64 * ((frame.caption?.[0] ?? 0.5) - 0.5);
      const rim = Math.abs(x - crown) - span * 0.5;
      const star =
        tree || rising
          ? smooth((0.081 - rim) / 0.094) * (tall ? smooth((y + 0.6 * em - 0.113) / 0.096) : 1)
          : 0;
      const peak = cell ? smooth((cell.values[1] - 0.35) / 0.58) : 0;
      const score =
        v[0] +
        0.14 * v[6] +
        safety +
        0.41 * centre -
        0.47 * near -
        edge -
        5 * cover -
        1.95 * star -
        (tall && rising ? smooth((y - 0.08) * 9) : 0) -
        0.44 * peak +
        0.33 * (x - 0.5) * (hand + 0.51 * left) -
        0.37 * Math.abs(y - prefer) -
        0.12 * (frame.light ? cell.values[1] : 0);
      if (score <= best) continue;
      best = score;
      spot = { x, y, source: cell, features: v.slice() };
    }
  }
  const { x, y, source, features } = spot;
  const origin = source
    ? localLight(frame.light, source.mx, source.my)
    : { x: 0.5 + 0.15 * left, y: 0.45, rgb: rgb(scene.tone) };
  const end = features[4] < 0 ? -1 : 1;
  return {
    start,
    finish,
    zone,
    seed,
    origin,
    x,
    y,
    features,
    light: frame.light,
    span,
    ratio: em,
    aspect,
    source: { ...origin },
    shade: features[3],
    nextShade: features[3],
    hand: source && Math.abs(x - origin.x) > span * 0.37 ? Math.sign(x - origin.x) : end,
    sourcePower: source ? frame.light.lum[source.source] : 0.52,
    width: span * width,
    height: em * height,
    scale,
    cx: x * width,
    cy: y * height,
  };
}

export function followSource(spot, frame, dt) {
  const { origin } = spot;
  if (frame.light && spot.light !== frame.light) {
    spot.light = frame.light;
    spot.current = localLight(frame.light, origin.x, origin.y);
    const here = aperture(frame.light, spot.x, spot.y, spot.span, spot.ratio, spot.aspect);
    spot.nextShade = generator('lightwell').run(here.values, spot.seed, new Float32Array(8))[3];
  }
  const goal = spot.current ?? origin;
  const k = -Math.expm1(-dt * 2.42);
  spot.source.x = mix(spot.source.x, goal.x, k);
  spot.source.y = mix(spot.source.y, goal.y, k);
  spot.source.rgb = blend(spot.source.rgb, goal.rgb, k);
  spot.shade = mix(spot.shade, spot.nextShade, k);
}
