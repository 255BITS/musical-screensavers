import test from 'node:test';
import assert from 'node:assert/strict';
import { musicMeter } from '../examples/meter.mjs';

function tone(hz, rate, size, amplitude = 0.02) {
  return Float32Array.from({ length: size }, (_, i) => amplitude * Math.sin((i * 2 * Math.PI * hz) / rate));
}

test('a local song separates the same twelve bands at common playback rates', () => {
  const notes = [46.875, 94, 156, 240, 400, 700, 1050, 1800, 2700, 4100, 5400, 9100];
  for (const rate of [24000, 44100, 48000, 96000]) {
    const meter = musicMeter(rate);
    for (const [index, hz] of notes.entries()) {
      const input = tone(hz, rate, meter.size);
      meter.reset();
      const values = meter.read(input);
      const dominant = index < 3 ? 0 : index < 8 ? 1 : 2;
      assert.ok(values[dominant] > 0.65, rate + ' Hz • ' + hz);
      const bands = values.slice(6);
      assert.ok(bands[index] > 0.71, rate + ' Hz • ' + hz);
      assert.equal(bands.indexOf(Math.max(...bands)), index);
      assert.ok(values.every((x) => x >= 0 && x <= 1));
    }
  }
});

test('inverted stereo preserves power and hard-panned audio stays audible', () => {
  const meter = musicMeter(48000);
  const input = tone(87, 48000, meter.size, 0.004);
  const silence = new Float32Array(meter.size);
  const mono = meter.read(input).slice();
  assert.ok(mono[0] > 0.6 && mono[3] > 0.9);
  meter.reset();
  const stereo = meter.read(
    input,
    input.map((x) => -x)
  );
  for (const [i, value] of mono.entries()) assert.ok(Math.abs(value - stereo[i]) < 1e-9);
  meter.reset();
  const channel = meter.read(silence, input);
  assert.ok(channel[0] > 0.4 && channel[4] > 0 && channel[4] < mono[4]);
  let tail;
  for (let j = 0; j < 100; j++) tail = meter.read(silence);
  assert.ok(tail.every((x) => x < 0.00001));
  meter.reset();
  assert.deepEqual(meter.read(silence), new Float64Array(18));
});

test('short tracks use zero padding and repeated notes follow the beat holdoff', () => {
  const meter = musicMeter();
  const kick = tone(56, 24000, meter.hop);
  const silent = new Float32Array(meter.hop);
  let beat = 0;
  for (let i = 0; i < 28; i++) {
    const hit = i % 2 === 0;
    const x = meter.read(hit ? kick : silent);
    if (i % 8 === 0) assert.ok(x[3] > 0.8);
    else assert.ok(x[3] < beat);
    beat = x[3];
  }
  assert.throws(() => musicMeter(NaN), RangeError);
});
