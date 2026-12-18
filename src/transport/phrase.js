import { edition, prepareType, typeset } from './press.js';

const { sin, cos, PI } = Math;
const unit = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (x) => unit(x) ** 2 * (3 - 2 * unit(x));
const tau = 2 * PI;

// One face and one em size per viewport. A scene never chooses the shape
// of a letter. Long names continue on the next line of the performance.
// Use spaces as breakpoints unless a single word is wider than the stage.
export function scoreLines(text, width, compact, book = true) {
  const em = compact ? 32 : 48;
  const { spans } = typeset(text, true, book);
  const lines = [];
  let begin = 0;
  while (begin < spans.length) {
    const offset = spans[begin].left;
    let end = begin,
      word = begin;
    while (end < spans.length) {
      const { left, mark } = spans[end];
      if (end > begin) {
        const prev = spans[end - 1];
        if (left - prev.left - prev.mark.dims[0] > 0.12) word = end;
        if ((left - offset + mark.dims[0]) * em > width) break;
      }
      end++;
    }
    if (end < spans.length && word > begin) end = word;
    const last = spans[end - 1];
    const span = last.left - offset + last.mark.dims[0];
    const size = Math.min(em, width / Math.max(0.01, span));
    lines.push({ em: size, width: size * span, offset, spans: spans.slice(begin, end) });
    begin = end;
  }
  return lines;
}

// Keep individual generator coordinates alive from gathering to release.
// No raster title or stationary layer behind them. For the shaped brush,
// take a stride through the entire run rather than the start of a word.
function cloud(line) {
  if (line.dots) return;
  const { em, offset } = line;
  const dots = [];
  for (const { mark, left } of line.spans) {
    const { xy, dims, shaped } = mark;
    const [advance, x, y, w, h] = dims;
    const count = Math.min(
      xy.length >> 1,
      Math.ceil(54 + em * em * (shaped ? 0.32 * advance : 0.42 * w * h))
    );
    for (let i = 0; i < count; i++) {
      const j = shaped ? 2 * Math.floor((i * (xy.length / 2)) / count) : 2 * i;
      const n = dots.length / 4;
      dots.push(
        em * (left - offset + x + w * xy[j]),
        em * (0.338 + y + h * xy[j + 1]),
        (n * 0.61803398875) % 1,
        (n * 0.41421356237) % 1
      );
    }
  }
  line.dots = new Float32Array(dots);
}

// Track the front of the music relative to its own recent level. The
// incoming cues and nine local gestures are already ParticleGAN outputs.
// A quiet section or a provider with no meter still has a finite wait.
export function performanceForTitle() {
  let time = 0,
    due = 0,
    lines,
    index = 0,
    book,
    sheet,
    active;
  let bed = 0,
    last = 0,
    requested = false,
    played = false,
    figure = -1;
  function step(dt, s, script, sound, width, compact, reduced) {
    time += dt;
    const hit = 0.46 * sound.flash + 0.27 * sound.bass + 0.17 * sound.air + 0.1 * sound.level;
    const accent = hit - bed + 0.45 * Math.max(0, hit - last);
    last = hit;
    bed = mix(bed, hit, -Math.expm1(-dt * 2.05));
    const changed = !sheet || sheet.name !== s.title || sheet.serial !== s.serial;
    const demand = !changed && (s.recall !== sheet.recall || s.playing !== sheet.playing);
    if (changed) {
      sheet = { name: s.title, serial: s.serial };
      lines = null;
      index = 0;
      played = requested = false;
      due = time + 0.13;
    }
    sheet.recall = s.recall;
    sheet.playing = s.playing;
    if (sheet.width !== width || compact !== sheet.compact) {
      sheet.width = width;
      sheet.compact = compact;
      lines = null;
    }
    // Pin the source at the first entrance. If the optional archive arrives
    // late, never re-typeset a title in view or switch faces on track skip.
    if (book === undefined && (edition() || time > 0.65)) book = !!edition();
    if (!lines && book !== undefined && width > 0 && (!book || prepareType(s.title, true, 2.9))) {
      lines = scoreLines(s.title, width, compact, book);
      if (index >= lines.length) index = 0;
      if (active && active.sheet === sheet && lines[index]) {
        active.line = lines[index];
        cloud(active.line);
      }
    }
    if (demand && !s.prompt) {
      if (active && active.sheet === sheet && active.drop == null && !active.cut) {
        active.release = Math.max(active.release, Math.min(active.start + 9, time + 3.15));
      } else {
        requested = true;
        due = time;
      }
    }
    const timing = script[36];
    const gate = 0.108 + 0.038 * timing - 0.028 * script[38];
    if (active) {
      const a = active;
      a.reduced = reduced;
      // Keep the original path, order and stage of formation on the
      // first frame of a skip. An unfinished name dissolves in place.
      if ((a.sheet !== sheet || s.prompt) && !a.cut) {
        a.cut = time;
        a.cutExit = a.exit;
      }
      if (a.cut) {
        a.exit = mix(a.cutExit, 1, smooth((time - a.cut) / 0.54));
      } else {
        a.enter = unit((time - a.start) / a.rise);
        if (
          a.drop == null &&
          time >= a.release &&
          (!s.playing || reduced || accent >= gate || time - a.release >= 0.84)
        )
          a.drop = time;
        if (a.drop != null) a.exit = unit((time - a.drop) / a.fall);
        // A distinct attack can lift one crest across the assembled line.
        // Finish it before accepting another, even on a rapid drum roll.
        if (s.playing && !reduced && a.enter > 0.62 && a.drop == null && accent >= gate && time >= a.next) {
          a.next = time + 1.02 + 0.23 * timing;
          a.duration = a.next - time;
          a.force = unit(0.3 + 1.92 * accent);
        }
      }
      a.wave = a.next > time ? 1 - (a.next - time) / a.duration : 0;
      a.amount = smooth(a.enter * 2.15) * smooth((1 - a.exit) * 2.4);
      if (a.exit < 1) return a;
      if (!a.cut && !requested && lines?.length) {
        index = (index + 1) % lines.length;
        // A phrase can contain multiple pages. Leave a long breath after
        // each pair, even for a broadcast with a very long program title.
        const rest = !index || index % 2 === 0;
        due = time + (rest ? Math.max(19, 27 + 8 * script[20] + 5 * script[47] + 4 * script[60]) : 0.13);
      }
      active = null;
    }
    if (s.prompt || !lines?.length || time < due) return null;
    const continuation = index > 0 && index % 2 === 1;
    const repeat = played && !requested && !continuation;
    if (repeat && !s.playing) return null;
    const window = repeat ? 9 : 0.5;
    if (
      !requested &&
      s.playing &&
      (repeat || hit > 0.04) &&
      time < due + window &&
      accent < gate * (1 - unit((time - due) / window) ** 2)
    )
      return null;

    // Spread and fringe are correlated. Use their difference, scaled to
    // the current gesture so the first quiet cue can use all three paths.
    const bias = script[3] - 0.32 * script[7] + 0.17 * script[2];
    const band = Math.max(0.026, 0.19 * Math.abs(script[7]));
    const next = bias < -band ? 0 : bias > band ? 2 : 1;
    figure = next !== figure ? next : (figure + (timing > 0 ? 1 : 2)) % 3;
    const line = lines[index];
    cloud(line);
    const rise = reduced ? 0.24 : requested ? 1.16 : 1.97 + 0.32 * timing - 0.18 * accent;
    const hold = lines.length > 1 ? 2.95 : 4.18 + 0.59 * script[31] + 0.28 * script[5];
    active = {
      sheet,
      line,
      start: time,
      rise,
      release: time + rise + hold,
      fall: reduced ? 0.24 : 1.78 + 0.31 * script[52],
      amount: 0,
      enter: 0,
      exit: 0,
      figure,
      reduced,
      next: 0,
      wave: 0,
      force: 0,
    };
    played = true;
    requested = false;
    return active;
  }
  return {
    step,
    get book() {
      return book;
    },
  };
}

// Each gesture interpolates the trained script at the actual position
// of a stroke. Light can race ahead of the heavier baseline on a beat.
export function sing(c, take, box, signals) {
  const { line, figure, enter, exit, reduced } = take;
  const { em, width, dots } = line;
  if (!dots.length || !enter || width <= 0) return;
  const { clock, script, bass, air, flash, first, second, origin, ribbon, crossing, phase } = signals;
  const { x, y } = box;
  const interrupted = take.cut && enter < 1;
  const outgoing = exit > 0 && !interrupted;
  const dissolve = interrupted ? 1 - smooth(exit) : 1;
  const wave = !reduced && take.wave > 0 ? take.force * sin(PI * take.wave) : 0;
  const frontWave = 1.38 * take.wave - 0.19;
  const t = reduced ? 0 : clock;
  const turn = outgoing ? (figure + 1) % 3 : figure;
  const travelling = phase > 0 && phase < 1;
  const energy = reduced ? 0 : bass;
  const attack = reduced ? 0 : flash;
  const bright = reduced ? 0 : air;
  const pen = c.createLinearGradient(x, y - em * 0.54, x, y + em * 0.6);
  pen.addColorStop(0, first);
  pen.addColorStop(0.44, '#fffdf1');
  pen.addColorStop(1, second);
  c.save();
  c.fillStyle = pen;
  const source = origin - x;
  const rail = (ribbon - y) / em;
  const step = 1 / Math.max(1, width);
  const density = em / 48;
  for (let i = 0; i < dots.length; i += 4) {
    const x0 = dots[i],
      y0 = dots[i + 1],
      seed = dots[i + 2],
      h = dots[i + 3];
    const u = unit(x0 * step);
    const pos = 8 * u;
    const a = Math.min(7, Math.floor(pos)),
      k = a * 8,
      weight = smooth(pos - a);
    const at = (j) => (reduced ? 0 : mix(script[k + j], script[k + 8 + j], weight));
    const reach = at(0),
      lift = at(1),
      curl = at(2),
      spread = at(3),
      delay = at(4),
      sway = at(5),
      light = at(6),
      tail = at(7);
    const front = turn === 1 ? 1 - u : turn === 2 ? Math.abs(2 * u - 1) : u;
    const offset = 0.565 * front + 0.18 * h + 0.073 * (0.5 + 0.5 * delay);
    const come = reduced ? 1 : smooth(enter * 1.83 - offset);
    const go = outgoing && !reduced ? smooth(exit * 1.83 - offset) : 0;
    if (come === 0 || go === 1) continue;
    const gather = come * (1 - go);
    const far = 1 - gather;
    // A second strand moves across the living strokes, lifting a few
    // grains off the surface. No point picks a new random orbit per draw.
    const spin = seed * tau + 1.02 * t + 1.46 * curl;
    const ripple = t * 2.12 - 6.52 * u + 1.42 * delay;
    const crest = sin(ripple);
    const distance = figure === 1 ? 1 - u : figure === 2 ? Math.abs(2 * u - 1) : u;
    const liftWave = wave ? smooth(1 - 4.2 * Math.abs(distance - frontWave)) * wave : 0;
    const sweep = travelling ? Math.sin(PI * crossing(u)) : 0;
    const glimmer = unit(0.5 + 0.5 * sin(t * 2.39 + seed * 17.1 + 4.23 * u + light));
    const fringe = reduced ? 0 : smooth((glimmer - 0.84) * 6.25) * smooth((h - 0.78) * 4.55);
    const thread = reduced
      ? 0
      : fringe * (0.76 + 0.25 * tail + 0.29 * bright + 0.32 * sweep + 0.58 * liftWave);
    const drift = em * (0.009 + 0.028 * thread);
    let px = x0,
      py = y0;
    if (!reduced) {
      px += em * (0.028 * cos(t * 1.33 + 4.17 * u) + 0.031 * reach) + drift * cos(spin);
      py +=
        em *
        (0.062 * sway -
          0.053 * lift +
          (0.043 + 0.046 * energy) * crest +
          0.024 * sin(1.33 * t + 3.76 * u) -
          thread * (0.115 + 0.22 * seed) -
          liftWave * (0.094 + 0.031 * lift));
      py += drift * sin(spin);
    }
    if (far > 0) {
      const arc = sin(PI * gather);
      const helix = spin + gather * 4.72;
      let fromX, fromY;
      if (turn === 0) {
        // A pair of arcing threads leaves the scene emblem.
        fromX = source + em * 0.34 * cos(spin);
        fromY = 0.28 * sin(spin);
        px = mix(fromX, px, gather) + arc * em * (0.52 * reach + 0.33 * sin(helix));
        py =
          mix(fromY * em, py, gather) -
          arc *
            em *
            (0.64 +
              0.54 * u +
              0.35 * lift +
              (0.26 + 0.14 * spread) * cos(helix) +
              0.28 * sin(7.2 * u + helix * 0.48));
      } else if (turn === 1) {
        // Lift the music ribbon into a line, then let it catch the ink.
        fromX = x0 + em * (1.24 + 0.69 * reach + 0.52 * cos(spin));
        fromY = rail + 0.12 * sin(x0 * 0.03 + t + seed);
        px = mix(fromX, px, gather) + em * arc * (0.54 + 0.18 * spread) * cos(helix);
        py = mix(fromY * em, py, gather) - em * arc * (0.59 + 0.46 * lift + 0.36 * sin(helix));
      } else {
        // Two passing eddies open outwards from the middle.
        const edge = u < 0.5 ? -1 : 1;
        fromX = x0 + em * edge * (0.59 + 1.34 * seed + 0.62 * reach);
        fromY = -1.69 - 1.32 * h - 0.49 * lift;
        px = mix(fromX, px, gather) + em * arc * edge * (0.77 + 0.37 * spread) * sin(helix);
        py = mix(fromY * em, py, gather) + em * arc * (0.47 * cos(helix) + 0.33 * curl);
      }
    }
    const lit = unit(
      0.41 + 0.31 * glimmer + 0.14 * light + 0.14 * crest + 0.19 * attack + 0.29 * sweep + 0.46 * liftWave
    );
    const alpha = reduced
      ? take.amount * 0.84
      : dissolve * smooth(gather * 4.3) * mix(0.135 + 0.34 * seed, 0.63 + 0.36 * lit, smooth(gather));
    const size = density * (1.08 + 0.85 * seed + 0.41 * lit - 0.46 * far + 0.18 * liftWave);
    const xx = x + px,
      yy = y + py;
    c.globalAlpha = alpha;
    c.fillRect(xx - 0.5 * size, yy - 0.5 * size, size, size);
    if (!reduced && i % 244 === 0 && lit > 0.46) {
      const tip = (lit - 0.46) * 1.85;
      const r = density * (2.3 + 2.3 * tip + 2 * far);
      c.globalAlpha = 0.87 * alpha * tip;
      c.fillRect(xx - r, yy - 0.39, 2 * r, 0.78);
      c.fillRect(xx - 0.39, yy - r, 0.78, 2 * r);
    }
  }
  c.restore();
}
