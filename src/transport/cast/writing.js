// Where a title appears. A scene with a place for words builds them into its
// own set (src/radio/words.js); otherwise, or while that place is out of sight,
// they stand small beside the icon. Nothing is written over the picture.
// Timing comes from phrase.js.
import { hasFaces } from './archive.js';
import { castPen, freePath, paginate, smooth } from './engine.js';
import { localLight } from '../light.js';
import { ringType } from '../contour.js';
import { plate } from './plate.js';
import { handwrite, hashText } from './hand.js';
import { hands } from './hand-data.js';

const unit = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;
const quiet = new Float32Array(8);
const channels = (value) => [16, 8, 0].map((i) => ((value >> i) & 255) / 255);

// post(message) reaches the picture. Without it every title is written in the
// strip beside the icon.
export function castwriting(canvas, post) {
  const pen = castPen(canvas);
  if (!pen) return null;
  const sent = new Map(),
    serials = new Map();
  // Each song another hand.
  let last = { text: null, hand: -1 };
  function handFor(text) {
    if (text !== last.text) {
      let hand = hashText(text) % hands.length;
      if (hand === last.hand) hand = (hand + 1) % hands.length;
      last = { text, hand };
    }
    return last.hand;
  }
  let stage,
    now,
    clock = 0,
    waited = 0,
    serial = 0;

  const dominant = (frame) => (frame.mix < 0.5 ? frame.a : frame.b);
  // Beside the icon: one quiet row, or two smaller ones for a long name.
  const calm = (cast) => Math.min(1.3, Math.max(0.95, cast.size));
  function fit(cast, width, rows) {
    const { room } = stage;
    return Math.min((rows > 1 ? 0.24 : 0.3) * room.h * calm(cast), room.w / Math.max(0.1, width));
  }
  // A page for the strip: joined into one row while that stays readable.
  function strip(name, rows, light, deadline) {
    if (rows.length > 1) {
      const one = pen.layout(name, [rows.join(' ')]);
      if (!one) return null;
      if (fit(one.cast, one.width, 1) > 0.24 * stage.room.h) rows = [rows.join(' ')];
    }
    return pen.prepare(name, rows, light, deadline);
  }
  function paint(score) {
    pen.tint(score.name, channels(score.tone), channels(score.flare));
  }

  // Timing hooks for performanceForTitle().
  const press = {
    lines: (title) => paginate(title, 30).map((rows) => ({ rows })),
    ready(line, deadline, asked) {
      if (!now || !stage || (!hasFaces() && waited < 0.7)) return false;
      const { name } = dominant(now);
      paint(dominant(now));
      // Have both ready: a place in the set can go out of sight at any time.
      const room = now.mix < 0.5 ? now.wordsBefore : now.words;
      const page = room && post && carve(name, room, line.rows, deadline);
      if (room && post && !page) return false;
      if (!strip(name, line.rows, now.light, deadline)) return false;
      // The set answers for these very words once it holds them. Give it a
      // moment to turn a good side to us, but not to somebody who asked.
      if (page && !asked && now.mix > 0.985) {
        if (line.asking !== name) Object.assign(line, { asking: name, since: waited });
        const patience = waited - line.since;
        const answered = room.page === page.serial % 251;
        if (answered ? room.seen < 0.55 && patience < (room.soon ? 30 : 10) : patience < 0.6) return false;
      }
      line.asking = null;
      line.scene = name;
      line.inscribed = !!room;
      return true;
    },
    // A new scene introduces itself with the name of the song.
    get scene() {
      return now && now.mix > 0.985 ? now.b.name : undefined;
    },
    // Words that belong to the picture are in nobody's way and may stay.
    timing(line) {
      const { rise, hold, fall } = pen.castFor(line.scene);
      return line.inscribed ? { rise: 1.25 * rise, hold: 2.3 * hold, fall } : { rise: 0.7 * rise, hold: 1.3 * hold, fall: 0.7 * fall };
    },
  };

  // The shape of the words for the set of one scene, sent once per page.
  function carve(name, place, rows, deadline) {
    const text = rows.join(' ');
    // Break where the place wants it, as long as two rows are enough.
    const broken = place.rows > 1 ? paginate(text, place.longest) : [];
    const lines = place.rows < 2 ? [text] : broken.length === 1 ? broken[0] : rows;
    const page = pen.layout(name, lines, true);
    if (!page || !pen.compose(page, deadline)) return null;
    if (sent.get(name) !== page.key) {
      page.serial = ++serial;
      const message = plate(page, serial, name);
      // A scene which holds the pen gets the strokes too, if a hand can write them.
      // A scene may ask for one hand by its number.
      const written = place.strokes && handwrite(lines, place.strokes > 1 ? place.strokes - 2 : handFor(text));
      if (written) message.pen = written;
      post(message);
      sent.delete(name);
      sent.set(name, page.key);
      if (sent.size > 3) sent.delete(sent.keys().next().value);
      serials.set(name, serial);
    }
    return page;
  }
  // The strip between the icon and the buttons.
  function site(page) {
    const { room } = stage;
    const em = fit(page.cast, page.width, page.rows.length);
    return {
      em,
      path: new Float32Array(132),
      tilt: 0,
      arc: 0,
      cx: room.x + (page.width * em) / 2,
      cy: room.y + 0.32 * em,
    };
  }
  function follow(spot, page, frame, dt) {
    freePath(spot, page.width, spot.path);
    const x = unit(spot.cx / stage.width),
      y = unit(spot.cy / stage.height);
    const light = frame.light ? localLight(frame.light, x, y) : { x: 0.3, y: 0.2 };
    const goal = [
      ((light.x - x) * stage.width) / spot.em + 0.001,
      -((light.y - y) * stage.height) / spot.em + 1.4,
    ];
    // How bright the 32 x 18 picture is behind the words. Settle on one ink.
    if (frame.light) {
      let sum = 0,
        count = 0;
      const row = Math.min(17, Math.floor(18 * y)),
        last = Math.min(31, Math.floor((32 * (spot.cx + (page.width * spot.em) / 2)) / stage.width));
      for (let i = Math.max(0, Math.floor((32 * (spot.cx - (page.width * spot.em) / 2)) / stage.width)); i <= last; i++, count++)
        for (let k = 0; k < 3; k++) sum += frame.light.rgb[3 * (32 * row + i) + k] * [0.25, 0.59, 0.16][k];
      const bright = sum / Math.max(1, count) / 255;
      spot.dark = bright > (spot.dark ? 0.5 : 0.62);
      spot.paper = spot.paper === undefined ? +spot.dark : mix(spot.paper, +spot.dark, -Math.expm1(-dt * 3));
    }
    spot.lamp = spot.lamp ? spot.lamp.map((v, i) => mix(v, goal[i], -Math.expm1(-dt * 2.4))) : goal;
  }

  // Notes travel along the line: bass from one end, the middle voice from the
  // other, treble out from the centre. They lift the path the letters stand on,
  // so every cast answers in the same way.
  function ring(spot, strings, seed, dt) {
    const state = (spot.ringing ??= {
      input: new Float32Array(16),
      samples: new Float32Array(108),
      response: new Float32Array(8),
    });
    const { samples } = state;
    samples.fill(0);
    ringType(state, { hand: seed % 2 ? 1 : -1, seed }, strings, 0, 0.9, dt);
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
      if (take.seed === undefined) {
        take.seed = Math.imul(1 + Math.round(take.start * 12), 997) >>> 0;
        take.spots = {};
        const place = q < 0.5 ? frame.wordsBefore : frame.words;
        // Whoever presses a button wants an answer beside the button.
        take.inSet = !!post && !!place && !take.asked && place.seen > 0.5 && take.line.inscribed ? take.line.scene : null;
        take.there = take.inSet ? 1 : 0;
        take.lost = 0;
      }
      if (take.inSet) {
        const here = crossing && a.name === take.inSet ? frame.wordsBefore : b.name === take.inSet ? frame.words : null;
        // The set can turn away or a host can keep the words to itself.
        const good = here && (take.age < 0.7 || here.live) && here.seen > 0.35;
        take.lost = good ? 0 : take.lost + dt;
        // Once it has been read it only fades; it never turns up twice.
        if (take.lost > 0.6 && take.moved === undefined && !take.fades) {
          if (take.held < 3.5 && take.exit === 0) take.moved = take.age;
          else take.fades = true;
        }
        const leaves = crossing && a.name === take.inSet ? smooth(1.8 * q) : 0;
        if (take.moved !== undefined || take.fades) take.there = Math.max(0, take.there - dt / 0.5);
        const exit = Math.max(take.exit, leaves);
        const amount = take.there * smooth(take.enter * 4) * smooth((1 - exit) * 4);
        post({
          type: 'midwinter-words',
          name: take.inSet,
          serial: serials.get(take.inSet),
          take: take.reduced
            ? Float32Array.of(1, 0, take.there * smooth(take.enter) * smooth(1 - exit), take.held, 0, 0, (take.seed % 997) / 997, take.age)
            : Float32Array.of(take.enter, exit, amount, take.held, take.wave, take.wave > 0 ? take.force : 0, (take.seed % 997) / 997, take.age),
        });
        this.box = null;
        if (take.moved === undefined) return cast;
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
      const enter = take.moved === undefined ? take.enter : Math.min(take.enter, (take.age - take.moved) / 1.4);
      const view = { ...take, enter };
      if (take.reduced) Object.assign(view, { enter: 1, exit: 0, wave: 0, amount: smooth(enter) * smooth(1 - take.exit) });
      for (const [score, side] of crossing
        ? [
            [a, -1],
            [b, 1],
          ]
        : [[b, 0]]) {
        paint(score);
        const page = strip(score.name, rows, frame.light, performance.now() + 3);
        if (!page) continue;
        let spot = take.spots[score.name];
        if (!spot || spot.stage !== stage) {
          spot = take.spots[score.name] = Object.assign(site(page), { stage, seed: take.seed % 997 });
          spot.row = take.seed % 384;
        }
        follow(spot, page, frame, dt);
        if (!take.reduced) ring(spot, frame.strings, take.seed % 997, dt);
        const gate = side ? [side, smooth(q), frame.veil ? 0.82 : 0, 0] : [0, 1, 0, 0];
        pen.show(score.name, page, spot, view, music, gate);
        this.box = bounds(spot, page);
      }
      return cast;
    },
  };
}
