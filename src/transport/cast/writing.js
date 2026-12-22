// The title performance in the hands of the current scene. Timing still
// comes from phrase.js, and the free landing spots from setting.js.
import { hasFaces } from './archive.js';
import { castPen, freePath, paginate, perchPath, smooth } from './engine.js';
import { localLight } from '../light.js';
import { ringType } from '../contour.js';
import { setting } from '../setting.js';
import { displacement } from '../materials.js';
import { generator, hasGenerator } from '../nibs.js';
import { pressure } from '../wake.js';

const unit = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;
const quiet = new Float32Array(8);
const channels = (value) => [16, 8, 0].map((i) => ((value >> i) & 255) / 255);

export function castwriting(canvas) {
  const pen = castPen(canvas);
  if (!pen) return null;
  let stage,
    now,
    clock = 0,
    waited = 0,
    previous,
    punch = 0;

  const dominant = (frame) => (frame.mix < 0.5 ? frame.a : frame.b);
  // CSS pixels per em: as large as the cast likes, never wider than the stage.
  function size(cast, width, rows) {
    const base = (stage.compact ? 38 : 58) * stage.scale * Math.min(1.5, Math.max(0.8, stage.height / 720));
    const room = stage.width * (stage.compact ? 0.86 : 0.74);
    return Math.min(base * cast.size * (rows > 1 ? 0.86 : 1), room / Math.max(0.1, width));
  }
  function paint(score) {
    pen.tint(score.name, channels(score.tone), channels(score.flare));
  }

  // Timing hooks for performanceForTitle().
  const press = {
    lines: (title) => paginate(title).map((rows) => ({ rows })),
    ready(line, deadline) {
      if (!now || !stage || (!hasFaces() && waited < 0.7)) return false;
      const { name } = dominant(now);
      paint(dominant(now));
      const page = pen.prepare(name, line.rows, now.light, deadline);
      if (!page) return false;
      line.scene = name;
      line.em = size(page.cast, page.width, line.rows.length) / stage.scale;
      line.width = line.em * page.width;
      return true;
    },
    // A new scene introduces itself with the name of the song.
    get scene() {
      return now && now.mix > 0.985 ? now.b.name : undefined;
    },
    timing: (line) => pen.castFor(line.scene),
  };

  // Where one scene wants its title. A perch is a real edge in the picture.
  function site(take, frame, score, perch, page, shared) {
    const { cast } = page;
    const em = size(cast, page.width, page.rows.length);
    const spot = { em, seed: shared.seed, path: new Float32Array(132), tilt: cast.tilt, arc: cast.arc };
    spot.cx = shared.x * stage.width;
    spot.cy = shared.y * stage.height + 0.3 * em;
    // Two rows need more room: keep both above the buttons and on the screen.
    const spread = ((page.rows.length - 1) / 2) * 1.06;
    spot.cy = Math.min(spot.cy, (stage.compact ? 0.7 : 0.77) * stage.height - (spread + 0.3) * em);
    spot.cy = Math.max(spot.cy, 0.035 * stage.height + (spread + 0.8) * em);
    if (perch) spot.perch = Float32Array.from(perch, (v) => v / 8192);
    return spot;
  }
  function follow(spot, page, perch, frame, dt) {
    if (spot.perch) {
      if (perch) {
        const k = -Math.expm1(-dt * 16);
        for (let i = 0; i < spot.perch.length; i++) spot.perch[i] = mix(spot.perch[i], perch[i] / 8192, k);
      }
      const scale = perchPath(spot.perch, page.width, page.cast.perch, stage, page.cast.align, spot.path);
      const m = 4 * 16;
      spot.cx = spot.path[m];
      spot.cy = spot.path[m + 1];
      spot.em = Math.hypot(spot.path[m + 2], spot.path[m + 3]);
      spot.scale = scale;
    } else freePath(spot, page.width, spot.path);
    const x = unit(spot.cx / stage.width),
      y = unit(spot.cy / stage.height);
    const light = frame.light ? localLight(frame.light, x, y) : { x: 0.3, y: 0.2 };
    const goal = [
      ((light.x - x) * stage.width) / spot.em + 0.001,
      -((light.y - y) * stage.height) / spot.em + 1.4,
    ];
    spot.lamp = spot.lamp ? spot.lamp.map((v, i) => mix(v, goal[i], -Math.expm1(-dt * 2.4))) : goal;
  }

  // Notes travel along the line: bass from one end, the middle voice from the
  // other, treble out from the centre. They lift the path the letters stand on,
  // so every cast answers in the same way. A real edge gives way only a little.
  function ring(spot, strings, seed, dt) {
    const state = (spot.ringing ??= {
      input: new Float32Array(16),
      samples: new Float32Array(108),
      response: new Float32Array(8),
    });
    const { samples } = state;
    samples.fill(0);
    ringType(state, { hand: seed % 2 ? 1 : -1, seed }, strings, 0, spot.perch ? 0.9 : 1.8, dt);
    if (!state.vibration) return;
    for (let i = 0; i <= 32; i++) {
      const j = Math.min(7, i >> 2),
        k = smooth(i / 4 - j),
        lift = mix(samples[12 * j], samples[12 * j + 12], k),
        slide = 0.4 * mix(samples[12 * j + 1], samples[12 * j + 13], k);
      const x = spot.path[4 * i + 2],
        y = spot.path[4 * i + 3];
      spot.path[4 * i] += lift * x - slide * y;
      spot.path[4 * i + 1] += lift * y + slide * x;
    }
  }

  // The words push on the picture as they land, leave, and on hard beats.
  function contact(take, spot, page, sound) {
    const { cast } = page;
    punch = Math.max(punch * Math.exp(-sound.dt * 5), sound.flash);
    const landing = Math.sin(Math.PI * unit(take.enter * 1.25)) * (take.enter < 1),
      leaving = Math.sin(Math.PI * unit(take.exit)) * (take.exit > 0);
    const power = unit(cast.press * (0.55 * landing + 0.7 * leaving + 0.5 * punch * take.amount));
    if (power < 0.02) return;
    const x = unit(spot.cx / stage.width),
      y = unit(spot.cy / stage.height);
    const lens = new Uint8Array(16);
    const radius = ((0.6 + 0.5 * page.width) * spot.em) / stage.height;
    lens.set(pressure(x, y, Math.min(0.46, radius), power, 0.42, 0, cast.twist, 0.66), 8);
    take.lens = lens;
    if (!hasGenerator('resonance') || !hasGenerator(displacement[cast.wake])) return;
    const cue = (spot.cue ??= new Float32Array(16));
    cue.set([landing, 2 * punch - 1, 2 * take.enter - 1, 2 * take.exit - 1, sound.bass, sound.level, sound.air]);
    const signal = generator('resonance').run(cue, spot.row, (spot.signal ??= new Float32Array(8)));
    take.pluck = { row: spot.row, x, signal: signal.map((v) => v * power) };
  }

  // Screen rectangle of the words, for tools and tests.
  function bounds(spot, page) {
    const { path } = spot;
    const high = 0.55 + 0.55 * page.rows.length;
    let box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i <= 32; i++)
      for (const k of [-high + 0.3, high + 0.3]) {
        const x = path[4 * i] + k * path[4 * i + 2],
          y = path[4 * i + 1] + k * path[4 * i + 3];
        box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
      }
    return box;
  }

  return {
    press,
    get failed() {
      return pen.failed;
    },
    // Called before the timing step, with the frame it will be drawn on.
    watch(frame, dt) {
      now = frame;
      waited += dt;
    },
    resize(next) {
      stage = next;
      pen.resize(next);
    },
    destroy: () => pen.destroy(),
    draw(take, frame, sound) {
      if (!take || !frame) return pen.clear();
      const { dt } = sound;
      const { a, b, mix: q } = frame;
      clock += take.reduced ? 0 : (sound.clock - (this.at ?? sound.clock)) || 0;
      this.at = sound.clock;
      pen.begin(frame, dt);
      const { rows } = take.line;
      const crossing = a !== b;
      const cast = pen.castFor(dominant(frame).name);
      take.lens = take.pluck = null;
      if (!take.shared || take.shared.stage !== stage) {
        const spot = setting(frame, stage, take, sound.script, previous);
        previous = take.shared = {
          x: spot.x,
          y: Math.min(spot.y, 0.74),
          seed: spot.seed % 997,
          row: spot.seed % 384,
          stage,
        };
        take.spots = {};
      }
      const music = {
        dt,
        clock,
        bass: sound.bass,
        level: sound.level || 0,
        air: sound.air,
        flash: sound.flash,
        voice: sound.voice ?? quiet,
      };
      const view = { ...take, age: take.age, held: take.held };
      if (take.reduced) Object.assign(view, { enter: 1, exit: 0, wave: 0, amount: smooth(take.enter) * smooth(1 - take.exit) });
      for (const [score, perch, side] of crossing
        ? [
            [a, frame.perchBefore, -1],
            [b, frame.perch, 1],
          ]
        : [[b, frame.perch, 0]]) {
        paint(score);
        const page = pen.prepare(score.name, rows, frame.light, performance.now() + 3);
        if (!page) continue;
        let spot = take.spots[score.name];
        if (!spot) {
          // Changing worlds after the landing keeps the place on the screen.
          spot = take.spots[score.name] = site(take, frame, score, page.cast.perch ? perch : null, page, take.shared);
          spot.row = take.shared.row;
        }
        follow(spot, page, perch, frame, dt);
        if (!take.reduced) ring(spot, frame.strings, take.shared.seed, dt);
        const gate = side ? [side, smooth(q), frame.veil ? 0.82 : 0, 0] : [0, 1, 0, 0];
        pen.show(score.name, page, spot, view, music, gate);
        this.box = bounds(spot, page);
        if (score === dominant(frame)) contact(take, spot, page, { ...music, dt });
      }
      return cast;
    },
  };
}
