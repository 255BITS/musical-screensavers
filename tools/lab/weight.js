import { Exposure } from '../../src/transport/exposure.js';
import { drawLine } from '../../src/transport/lightwriting.js';
import { passage } from '../../src/transport/flight.js';
import { rail, revealAt } from '../../src/transport/art.js';
import { engraving } from '../../src/transport/groove.js';
import { exchange } from '../../src/transport/links.js';
import { recoil } from '../../src/transport/wake.js';
import { move, movement, project, sceneAt, tension } from '../../src/transport/inertia.js';
import { gestures, materials } from '../../src/transport/materials.js';
import { unit } from '../../src/transport/setting.js';

const independent = () => {};
const cap = (name) => name[0].toUpperCase() + name.slice(1);

// Pre-roll the four seconds before the clip. A frame retains only
// numbers for the moving wire and its played notes. No image cache,
// and seeking has no effect on the next stroke's impulse or timing.
function instrument() {
  const string = tension(),
    listen = engraving();
  let previous, load;
  const notes = new Float32Array(72);
  return function play(data, progress, take, movement, compare) {
    const { frame, sound } = data;
    const { dt, memory, clock } = sound;
    for (let j = 0; j < notes.length; j++)
      notes[j] += (frame.notes[j] / 128 - notes[j]) * -Math.expm1(-dt * 10);
    let pluck;
    if (movement) {
      if (previous !== movement.out) load = undefined;
      previous = movement.out;
      const body = { ...movement, pose: movement.pose.slice(), load };
      if (!compare) exchange(body, take.spot.height);
      project(body, take.spot);
      const event = {};
      recoil(body, take.spot, event, sound, 1);
      pluck = event.pluck;
      load = body.load;
    }
    const wire = string(clock, dt, frame, memory, false, true, pluck);
    const sweep = (x) => revealAt(frame, (22 + x * 916) / 960, true);
    const cuts = listen(1, memory, wire, progress, true, dt, frame, sweep);
    if (!take) return;
    // Ink rows are immutable. The response to a later pluck is not.
    const marks = cuts.filter(Boolean).map((mark) => ({
      ...mark,
      response: mark.response.slice(),
      style: mark.style.slice(),
    }));
    const pulls = wire.slice(),
      voices = notes.slice();
    const tone = (key) =>
      'rgb(' +
      [16, 8, 0]
        .map((i) =>
          Math.round(((frame.a[key] >> i) & 255) * (1 - frame.mix) + ((frame.b[key] >> i) & 255) * frame.mix)
        )
        .join(' ') +
      ')';
    return (c) => {
      c.clearRect(0, 0, 960, 74);
      c.save();
      rail(
        c,
        frame,
        voices,
        22,
        938,
        41,
        clock,
        progress,
        frame.level,
        tone('tone'),
        tone('flare'),
        1,
        pulls,
        marks
      );
      c.restore();
    };
  };
}

// Run the microphone and lamp filters in order. Save their state on the
// way into each frame, so going back to an instant reproduces the gesture.
// Both films call the real renderer. Only one omits the exchange step.
export function weightStudy(stage, frames, data, mode) {
  const handoff = mode === 'both';
  let arrival, departure, gather, release;
  const strings = [instrument(), instrument()];
  const start = data.length - frames.length;
  const position = (t) => t / (data.length - 1);
  for (let i = 0; i < start; i++) for (const play of strings) play(data[i], position(i));
  // Advancing to a new sample runs all intervening steps. A title edit
  // at the start of the excerpt never pays to compute its final chord.
  const plan = [];
  function advance(i) {
    const frozen = frames[i];
    const entry = data[i + start];
    const { frame, sound } = entry;
    const { spot } = frozen;
    const time = i / (frames.length - 1);
    const enter = mode === 'out' ? 1 : unit(time / (handoff ? 0.435 : 1));
    const exit = mode === 'in' ? 0 : unit(handoff ? (time - 0.565) / 0.435 : time);
    const take = { ...frozen, enter, exit };
    if (!arrival) {
      const name = sceneAt(spot, frame);
      arrival = movement(spot, frame, sound, take, false, name);
      gather = passage(spot, stage, sound.memory, false, materials[name][0], arrival.source);
    }
    if (!departure && exit > 0) {
      const name = sceneAt(spot, frame);
      departure = movement(spot, frame, sound, take, true, name);
      release = passage(spot, stage, sound.memory, true, materials[name][1], departure.source);
    }
    const travel = departure ?? arrival;
    const state = { ...travel, source: { ...travel.source }, cue: travel.cue.slice() };
    const body = enter > 0 && move(spot, travel, sound, frame, take);
    const ring = strings.map((play, side) => play(entry, position(i + start), take, body, side));
    plan.push({ take, state, frame, sound, ring });
  }
  const firstExit = handoff ? Math.floor((frames.length - 1) * 0.565) + 1 : 1;
  const scene = (i) => gestures[sceneAt(frames[i].spot, data[i + start].frame)];
  const label = [mode === 'out' ? null : scene(0)[0], mode === 'in' ? null : scene(firstExit)[1]]
    .filter(Boolean)
    .map(cap)
    .join(' → ');
  const plate = new Exposure(document.createElement('canvas'));
  return {
    label,
    draw(i, c, wire, compare) {
      while (plan.length <= i) advance(plan.length);
      const { take, state, frame, sound, ring } = plan[i];
      ring[+compare](wire);
      const live = { ...state, source: { ...state.source }, cue: state.cue.slice() };
      const spot = {
        ...take.spot,
        source: { ...take.spot.source },
        gather,
        start: materials[arrival.name][0],
      };
      if (state.out) {
        spot.departure = live;
        spot.finish = materials[departure.name][1];
        spot.release = release;
        release.lamp = live.source;
      } else {
        spot.arrival = live;
        gather.lamp = live.source;
      }
      c.clearRect(0, 0, stage.width, stage.height);
      drawLine(
        c,
        { ...take, spot },
        stage,
        frame,
        sound,
        plate,
        undefined,
        undefined,
        compare ? independent : undefined
      );
    },
  };
}
