import { holidayInk, letteringDust } from '../holiday-ink.js';
import { paperClock } from '../clock.js';
import { cue, greeting } from '../greetings.js';
import { winterVerse } from '../verses.js';
import { programFor } from '../program.js';
import { random, clamp, smooth } from '../random.js';
import { Currents } from '../weather-code.js';
import { WinterMusic } from '../winter-music.js';
import { Take } from '../score.js';
import { everlight } from '../everlight.js';
import { samples, scissors } from './cutouts.js';
import { valley } from './valley.js';
import { fireside } from './fireside.js';

// Use the same lines, timing, lettering and flake network as the 3D cast.
// The strokes are exposed just behind the front of the particle wave.
function dedication(nets, seed, entry, row) {
  const verse = winterVerse(row.name, entry);
  const hand = greeting(verse.message, entry.name === 'musicbox' ? nets.carol.table() : null);
  const points = new Float32Array(576 * 3);
  const lace = samples(nets.lace, 576, seed ^ 897);
  const pen = holidayInk(row.name, seed);
  return (pad, v, width, height, ending, air) => {
    const t = row.elapsed;
    const state = verse.read(t, t - row.start, row.length, v);
    const { reveal, fade } = cue(state.q);
    if (!ending && fade > 0 && reveal > -0.28) {
      hand.update(t, points, seed ^ 549);
      const { c } = pad;
      const a = Math.min(row.name === 'wishes' ? 615 : 514, width * 0.876, height * 0.79);
      const b = a * 0.625;
      const direction = v[4] > 0.39 ? -1 : 1;
      const lake = row.name === 'wishes';
      const x = lake
        ? clamp(width * 0.231, 0, (width - a) * 0.493) * (width < 1080 ? 0 : v[5] > 0 ? 1 : -1)
        : 0;
      c.save();
      c.translate(x, -height * (x ? 0.166 : lake ? 0.293 : 0.269));
      c.scale(1, 0.82);
      c.globalAlpha = fade * smooth(-0.11, 0.27, reveal);
      pad.oval(0, 0, 0.61 * a, 0.61 * a, cloud(c, a));
      c.scale(1, 1 / 0.82);
      c.save();
      c.beginPath();
      c.rect(-direction * a * 0.5, -b * 0.5, direction * a * clamp(reveal - 0.04), b);
      c.clip();
      c.globalAlpha = fade;
      c.drawImage(hand.canvas, -0.5 * a, -0.5 * b, a, b);
      c.restore();
      letteringDust(c, pen, t, air, v, points, lace, a, b, reveal, fade, '#ffd987');
      c.restore();
    }
    return ending ? null : state;
  };
}

function cloud(c, width) {
  const shade = c.createRadialGradient(0, 0, 0, 0, 0, width * 0.591);
  shade.addColorStop(0, '#0a1327c2');
  shade.addColorStop(1, '#0a132700');
  return shade;
}

function drawing(canvas, models, seed, entry, row, still, stroke) {
  const air = new Currents(models, random(seed ^ 2145));
  air.stroke = stroke;
  const take = new Take(models, seed);
  const weather = new WinterMusic(models.nets, seed);
  const inside = row.name === 'hearth';
  const stage = inside ? fireside(models, seed, entry) : valley(models, seed, row.name);
  const pen = !inside && dedication(models.nets, seed, entry, row);
  const c = canvas.getContext('2d', { alpha: false });
  const advance = paperClock((dt, music, time) => {
    air.advance(dt, music);
    take.advance(time, air);
    weather.step(dt, air, time);
    stage.step(dt, air, time);
  });
  return {
    pose: take.shot,
    begin() {
      take.begin(row.start, row.sound, row.score);
      stage.begin(row, still);
    },
    draw(t, music, date, event, ending, now) {
      const fraction = advance(t, music, now);
      weather.read(fraction);
      const pad = scissors(c);
      const scale = Math.max(canvas.width / 2320, canvas.height / 960);
      const width = canvas.width / scale,
        height = canvas.height / scale;
      c.setTransform(scale, 0, 0, scale, canvas.width * 0.5, canvas.height * 0.5);
      stage.paint(pad, air, take, weather, t, width, height);
      const title = pen ? pen(pad, take.verse, width, height, ending, air) : null;
      if (MIDWINTER_QA)
        return {
          scene: row.name,
          edition: event.key,
          days: event.days,
          title,
          level: air.level,
          cat: stage.cat,
          pose: stage.pose,
          consist: stage.consist,
          wind: Array.from(weather.wind),
          comets: weather.events,
        };
    },
  };
}

// Each drawing has a scene-local clock. Draw both moving plates through
// the crossing, then pause the departing one until its next visit.
export function winterAlbum(canvas, models, seed, entry, paper, musicBox, mode) {
  const only = MIDWINTER_QA ? window.testScene : null;
  const program = programFor(entry, seed, only, models.nets);
  function prepare(row) {
    if (!row.sketch) {
      row.sketch =
        row.name === 'illumination'
          ? everlight(canvas, models, seed, mode, paper.stroke)
          : row.name === 'musicbox'
            ? musicBox()
            : drawing(canvas, models, seed, entry, row, program.still, paper.stroke);
    }
    row.sketch.begin?.();
  }
  prepare(program.current);
  return {
    get name() {
      return program.current.name;
    },
    get captionArea() {
      return program.current.sketch.captionArea;
    },
    get pose() {
      return program.current.sketch.pose;
    },
    draw(t, music, date, event, ending = false, now = t, bridging = false) {
      if (ending || bridging) {
        program.current.elapsed += t - program.time;
        program.time = t;
      } else if (program.advance(t, music)) {
        const { current, outgoing } = program;
        prepare(current);
        paper.fixed = null;
        paper.begin(outgoing.name, current.name, current.fade);
      }
      const render = (row) => {
        paper.c.save();
        paper.c.globalCompositeOperation = 'source-over';
        paper.c.globalAlpha = 1;
        const info = row.sketch.draw(row.elapsed, music, date, event, ending, now);
        paper.c.restore();
        return info;
      };
      if (program.outgoing && !bridging) {
        render(program.outgoing);
        paper.layer.drawImage(canvas, 0, 0);
      }
      return render(program.current);
    },
  };
}
