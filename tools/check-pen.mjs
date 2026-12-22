// Follow each generated title particle through the shipped vertex shader.
// Read back clip coordinates before rasterisation, so different haloes,
// compositing, or colour response cannot disguise a disagreeing flight.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch } from './browser.mjs';

const browser = await launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'warning' || m.type() === 'error') console.log(m.text().slice(0, 160));
  });
  await page.route('**/*', async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!name)
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body>' });
    if (name === 'alphabets.bin')
      return route.fulfill({
        contentType: 'application/octet-stream',
        body: await readFile('models/letterpress/' + name),
      });
    if (!/^(cast\/)?[a-z]+\.js$/.test(name)) return route.abort();
    let body = await readFile('src/transport/' + name, 'utf8');
    if (name === 'nibs.js') {
      // The accelerated renderer normally draws extra prior rows. Replay
      // just the Canvas population so indices and seeds match exactly.
      assert.equal(body.split('2.82 * grains(').length, 2);
      body = body.replace('2.82 * grains(', 'grains(');
    }
    if (name === 'lightwriting.js') {
      // Record before splatting each point into the Canvas exposure.
      const landmark = 'const settled = smooth(';
      assert.equal(body.split(landmark).length, 2);
      body = body.replace(landmark, 'plate.observe(i, x, y, shadeScale); ' + landmark);
    }
    await route.fulfill({ contentType: 'text/javascript', body });
  });
  await page.goto('http://127.0.0.1/');
  const report = await page.evaluate(async (all) => {
    const { drawLine } = await import('./lightwriting.js');
    const { glassPen } = await import('./glass.js');
    const { readScene } = await import('./art.js');
    const { stageSize } = await import('./setting.js');
    const { Exposure } = await import('./exposure.js');
    const { installAlphabet, prepareType } = await import('./press.js');
    const { scoreLines, cloud } = await import('./phrase.js');
    const { gestures, releases } = await import('./materials.js');
    installAlphabet(new Uint8Array(await (await fetch('alphabets.bin')).arrayBuffer()));
    const canvas = () => document.createElement('canvas');
    const glass = canvas(),
      stage = canvas(),
      ctx = stage.getContext('2d');
    const gl = glass.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) throw Error('Need WebGL 2');
    // Add a feedback buffer to the existing program on this test canvas.
    const link = gl.linkProgram.bind(gl),
      draw = gl.drawArrays.bind(gl);
    let clip, reference, seen;
    gl.linkProgram = (program) => {
      if (gl.getAttachedShaders(program).some((s) => gl.getShaderSource(s).includes('in vec4 grain;')))
        gl.transformFeedbackVaryings(program, ['gl_Position', 'pigment'], gl.INTERLEAVED_ATTRIBS);
      link(program);
    };
    const buffer = gl.createBuffer();
    gl.drawArrays = (mode, start, count) => {
      if (mode !== gl.POINTS) return draw(mode, start, count);
      clip = new Float32Array(count * 8);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, buffer);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, clip.byteLength, gl.STREAM_READ);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffer);
      gl.beginTransformFeedback(mode);
      draw(mode, start, count);
      gl.endTransformFeedback();
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, clip);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
      const err = gl.getError();
      if (err) throw Error('Transform feedback error ' + err);
    };
    const pen = glassPen(glass);
    if (!pen) throw Error('Need the accelerated lettering renderer');
    const plate = new Exposure(canvas());
    plate.observe = (i, x, y, weight) => {
      reference[i] = x;
      reference[i + 1] = y;
      reference[i + 2] = weight;
      reference[i + 3] = 1;
      seen++;
    };
    const list = all
      ? Object.keys(gestures)
      : ['medusa', 'garden', 'orrery', 'vitrail', 'mirage', 'redshift'];
    const cases = [];
    for (const [index, name] of list.entries()) {
      const compact = index % 2 === 1;
      const width = (stage.width = compact ? 480 : 1024),
        height = (stage.height = compact ? 820 : 576);
      const size = { ...stageSize(width, height, compact), density: 1 };
      pen.resize(size);
      for (let i = 0; i < 90 && !pen.ready(); i++) await new Promise((r) => requestAnimationFrame(r));
      if (!pen.ready()) throw Error('Lettering did not link');
      const title = ['Night Bloom', 'Étude', '9 g'][index % 3];
      prepareType(title, true, Infinity);
      const [line] = scoreLines(title, size.length, size.compact);
      cloud(line);
      const take = { line, figure: index % 3, start: 1 + index * 0.4, wave: 0.61, force: 0.73, amount: 1 };
      const a = { ...take },
        b = { ...take };
      const transition = all && index % 2 === 1;
      const frame = readScene({
        type: 'midwinter-scene',
        from: name,
        to: transition ? list[(index + 1) % list.length] : name,
        phase: transition ? 0 : 1,
        shore: 0.37,
        light: Uint8Array.from({ length: 32 * 18 * 3 }, (_, i) => (i % 67 === 1 ? 214 : (i * 17) % 82)),
      });
      const script = Float32Array.from({ length: 72 }, (_, k) => 0.41 * Math.sin(k * 1.045 + index));
      const memory = Float32Array.from({ length: 16 }, (_, k) => 0.46 * Math.cos(k * 2.44 + index));
      let clock = 0;
      for (const [enter, exit] of [
        [0.34, 0],
        [0.78, 0],
        [1, 0],
        [1, 0.15],
        [1, 0.43],
        [1, 0.62],
        [1, 0.79],
        [1, 0.95],
      ]) {
        // Test the coupled player under all three registers. Once a
        // departure has begun, sweep a second scene across the word.
        frame.strings = Uint8Array.from({ length: 108 }, (_, k) =>
          Math.round(121 + 111 * Math.sin(0.37 * k + clock + index))
        );
        if (transition) {
          frame.mix = Math.max(0, (exit - 0.16) / 0.84);
          frame.reveal = Uint8Array.from({ length: 128 }, (_, k) =>
            Math.round(255 * Math.min(1, Math.max(0, 2 * frame.mix - k / 127)))
          );
        }
        const sound = {
          script,
          memory,
          voice: memory,
          level: 0.4,
          air: 0.48,
          bass: 0.59,
          flash: 0.4,
          clock: take.start + 0.103 * clock++,
          dt: 1 / 30,
          crossing: (x) => x,
        };
        reference = new Float32Array(line.dots.length);
        clip = null;
        seen = 0;
        drawLine(ctx, Object.assign(a, { enter, exit }), size, frame, sound, plate);
        drawLine(ctx, Object.assign(b, { enter, exit }), size, frame, sound, plate, null, pen);
        if (!clip || clip.length !== 2 * reference.length)
          throw Error(
            'Missing position buffer ' +
              JSON.stringify([
                name,
                enter,
                exit,
                a.spot?.gl,
                b.spot?.gl,
                line.dots.length,
                seen,
                clip?.length,
                gl.getError(),
              ])
          );
        let worst = 0,
          sum = 0,
          unaccounted = 0;
        for (let i = 0; i < reference.length; i += 4) {
          const j = i * 2;
          const x = (0.5 + 0.5 * clip[j]) * width,
            y = (0.5 - 0.5 * clip[j + 1]) * height;
          if (!reference[i + 3]) {
            if (clip[j] !== 2 || clip[j + 1] !== 2) unaccounted++;
            continue;
          }
          if (!Number.isFinite(x + y + clip[j + 7] + reference[i] + reference[i + 1]))
            throw Error(
              'Non-finite grain ' +
                JSON.stringify([
                  name,
                  enter,
                  exit,
                  i / 4,
                  [...reference.slice(i, i + 4)],
                  [...clip.slice(j, j + 8)],
                ])
            );
          if (reference[i + 2] === 0 && clip[j + 7] > 0.0001)
            throw Error('Released ink still visible on ' + name);
          const delta = Math.hypot(x - reference[i], y - reference[i + 1]);
          worst = Math.max(delta, worst);
          sum += delta;
        }
        cases.push({
          name,
          network: releases[gestures[name][2]],
          enter,
          exit,
          seen,
          worst,
          mean: seen ? sum / seen : 0,
          unaccounted,
        });
      }
    }
    gl.deleteBuffer(buffer);
    pen.destroy();
    return cases;
  }, process.argv.includes('--all'));
  assert.deepEqual(errors, []);
  const count = report.reduce((n, r) => n + r.seen, 0);
  const worst = report.slice().sort((a, b) => b.worst - a.worst);
  console.log('Measured', count, 'particle positions in', report.length, 'poses');
  for (const row of worst.slice(0, 4))
    console.log(row.name, row.network, row.enter, row.exit, row.worst, row.mean, row.unaccounted);
  assert.equal(new Set(report.map((r) => r.network)).size, 6);
  assert.ok(count > 100000);
  if (process.argv.includes('--all')) assert.equal(new Set(report.map((r) => r.name)).size, 53);
  for (const row of report) {
    assert.equal(row.unaccounted, 0, JSON.stringify(row));
    assert.ok(row.worst < 0.06 && row.mean < 0.005, JSON.stringify(row));
  }
} finally {
  await browser.close();
}
