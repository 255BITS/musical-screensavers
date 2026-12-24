import { grains } from './pressure.js';
import { edition, prepareType, typeset } from './press.js';

import { precache } from './nibs.js';
const unit = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (x) => unit(x) ** 2 * (3 - 2 * unit(x));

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
export function cloud(line) {
  if (line.dots) return;
  const { em, offset } = line;
  let size = 0;
  for (const { mark } of line.spans) size += grains(em, mark);
  const dots = new Float32Array(size * 4);
  let n = 0;
  for (const { mark, left } of line.spans) {
    const { xy, dims, shaped } = mark;
    const [, x, y, w, h] = dims;
    const count = grains(em, mark);
    for (let i = 0; i < count; i++) {
      const j = shaped ? 2 * Math.floor((i * (xy.length / 2)) / count) : 2 * i;
      dots[4 * n] = em * (left - offset + x + w * xy[j]);
      dots[4 * n + 1] = em * (0.338 + y + h * xy[j + 1]);
      dots[4 * n + 2] = (n * 0.61803398875) % 1;
      dots[4 * n + 3] = (n * 0.41421356237) % 1;
      n++;
    }
  }
  line.dots = dots;
}

// Track the front of the music relative to its own recent level. The
// incoming cues and nine local gestures are already ParticleGAN outputs.
// A quiet section or a provider with no meter still has a finite wait.
// A pen for casts (cast/writing.js) lays out its own pages and can change how
// long a scene takes to write, hold and release them.
export function performanceForTitle(press) {
  let time = 0,
    due = 0,
    lines,
    index = 0,
    book,
    sheet,
    world,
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
    if (press && !lines) lines = press.lines(s.title);
    const end = !lines ? performance.now() + 2.9 : null;
    if (!press && !lines && book !== undefined && width > 0 && (!book || prepareType(s.title, true, 2.9))) {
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
    const vocal = sound.voice;
    const timing = script[36] + 0.36 * (vocal?.[0] ?? 0);
    const gate = 0.108 + 0.038 * timing - 0.028 * script[38];
    if (active) {
      const a = active;
      a.reduced = reduced;
      a.age = time - a.start;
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
        a.held = Math.max(0, time - a.start - a.rise);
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
    if (s.prompt || !lines?.length) return null;
    // A scene that has just taken over shows the name in its own hand.
    if (press?.scene && press.scene !== world) {
      if (world && played) due = Math.min(due, time + 2.4);
      world = press.scene;
    }
    // During the breath before a phrase precompute one mark at a time.
    // On long and mixed-script names, start the music gesture only after
    // the local pressure field is ready for the entire line.
    const deadline = end ?? performance.now() + 2.9;
    if (!(press ?? { ready: precache }).ready(lines[index], deadline, requested) || time < due) return null;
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
    // The constant centers it, or the third path is rarely the first.
    const bias = 0.06 + script[3] - 0.32 * script[7] + 0.17 * script[2];
    const band = Math.max(0.026, 0.19 * Math.abs(script[7]));
    const next = bias < -band ? 0 : bias > band ? 2 : 1;
    figure = next !== figure ? next : (figure + (timing > 0 ? 1 : 2)) % 3;
    const line = lines[index];
    if (!press) cloud(line);
    const pace = press?.timing(line) ?? { rise: 1, hold: 1, fall: 1 };
    const rise = reduced ? 0.24 : pace.rise * (requested ? 1.16 : 1.97 + 0.32 * timing - 0.18 * accent);
    const hold =
      pace.hold *
      (lines.length > 1 ? 2.95 : 4.18 + 0.59 * script[31] + 0.28 * script[5] + 0.56 * (vocal?.[1] ?? 0));
    active = {
      sheet,
      line,
      start: time,
      rise,
      release: time + rise + hold,
      fall: reduced ? 0.24 : pace.fall * (1.78 + 0.31 * script[52] + 0.24 * (vocal?.[2] ?? 0)),
      amount: 0,
      enter: 0,
      exit: 0,
      age: 0,
      held: 0,
      figure,
      reduced,
      next: 0,
      wave: 0,
      force: 0,
      asked: requested,
    };
    played = true;
    requested = false;
    return active;
  }
  return {
    step,
    reset() {
      lines = sheet = active = null;
      played = requested = false;
      index = bed = last = 0;
    },
    get book() {
      return book;
    },
  };
}
