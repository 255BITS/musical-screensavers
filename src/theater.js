import * as T from 'three';
import { Pipeline } from './post.js';
import { viewport } from './viewport.js';
import { illumination } from './illumination.js';
import { hearth } from './hearth.js';
import { railway } from './railway.js';
import { NeuralAtlas } from './neural.js';
import { wishes } from './wishes.js';
import { programFor } from './program.js';
import { lamp } from './lighting.js';
import { silence } from './audio.js';

import { clearShapes } from './craft.js';
import { smooth } from './random.js';
import { almanac, calendar } from './holidays/calendar.js';
import { holidays } from './holidays/index.js';
import { shows } from './radio/index.js';
import { Resolution } from './radio/resolution.js';

const sets = { wishes, railway, hearth, illumination, ...holidays, ...shows };

function schedule(entry, seed, only, nets) {
  if (MIDWINTER_QA && window.testCut) return window.testCut();
  return programFor(entry, seed, only, nets);
}

// Discard the old cast on an edition change, even if the viewer is
// never closed. Instanced meshes own additional buffers beyond geometry.
function retire(renderer, program) {
  const resources = new Set();
  for (const { world } of program.entries) {
    if (!world) continue;
    world.atlas?.dispose();
    world.reflection?.dispose();
    world.dispose?.();
    world.scene.traverse((o) => {
      if (o.isInstancedMesh) resources.add(o);
      if (o.geometry) resources.add(o.geometry);
      if (o.material) {
        resources.add(o.material);
        const ink = o.material.uniforms?.ink?.value;
        if (ink) resources.add(ink);
      }
    });
  }
  for (const resource of resources) resource.dispose();
  renderer.renderLists.dispose();
  clearShapes();
}
export function theater(canvas, gl, models, seed, mode = {}) {
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false, antialias: false });
  const pipeline = new Pipeline(renderer);
  const only = MIDWINTER_QA ? window.testScene : null;
  const today = almanac(mode);
  let edition = today();
  let program = schedule(edition, seed, only, models.nets);
  let origin = 0,
    crossover = -Infinity,
    dissolve = 1.37;
  function prepare(row, active = program, event = edition) {
    if (!row.world) {
      const start = performance.now();
      // The gallery releases the outgoing buffers after every dissolve.
      // Build the new set with independent attribute storage.
      if (event.name === 'music') clearShapes();
      row.world = sets[row.name](models, row.seed ?? seed, active.titles, event);
      if (MIDWINTER_METER)
        console.info('Midwinter built', row.name, Math.round(performance.now() - start), 'ms');
    }
    return row.world;
  }
  function enter(row, active = program, event = edition) {
    const w = prepare(row, active, event);
    w.take.begin(row.start ?? 0, row.sound, row.score);
    if (!active.still) w.begin?.(row.start, row.length);
    if (MIDWINTER_QA) w.audioOffset = origin + active.time - row.elapsed;
    if (MIDWINTER_METER) console.info('Midwinter enters', row.name, Math.round(row.length));
    return w;
  }
  const rendered = MIDWINTER_QA ? new Set() : null;
  let scene = enter(program.current),
    transitionStart = 0,
    transitionFrames = 0;
  let resolution = new Resolution();
  const fit = () => {
    const [w, h] = viewport(resolution.limit);
    if (
      canvas.width === w &&
      canvas.height === h &&
      pipeline.source.width === w &&
      pipeline.source.height === h
    )
      return;
    renderer.setSize(w, h, false);
    pipeline.resize(w, h);
  };
  const resize = () => {
    resolution = new Resolution();
    fit();
  };
  fit();
  renderer.info.autoReset = false;
  // Compile against the same linear HDR destination used for drawing.
  // Compiling against the screen creates a second sRGB program per shader
  // and still leaves the real one to link at the start of the dissolve.
  function prime(w) {
    const saved = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(pipeline.source);
      renderer.compile(w.scene, w.camera);
      w.generate?.(renderer);
    } finally {
      renderer.setRenderTarget(saved);
    }
  }
  // Compile each other scene once, several seconds apart, in quiet gaps.
  // Never build a stale world after a wall-clock change.
  function warmup(active) {
    if (MIDWINTER_QA) return;
    active.entries
      .filter((e) => !e.world)
      .forEach((row, i) => {
        // If the express opens the show, do the heavy geometry assembly
        // before the frame clock starts. Only warm the shaders in transit.
        if (program.current.name === 'railway') prepare(row);
        setTimeout(
          () =>
            requestIdleCallback(
              () => {
                if (active !== program || document.hidden || row.visits || gl.isContextLost()) return;
                prime(prepare(row));
              },
              { timeout: 1800 }
            ),
          3800 + i * 5100
        );
      });
  }
  warmup(program);

  // The last second is a poor time to build and upload a whole world.
  // In the final two minutes, use separate frames to assemble the January
  // scene and draw it offscreen at time zero. Only the calendar can put
  // it on screen. A wake or a skipped midnight can bypass either step.
  let january;
  function prepareJanuary(date, entry, blend) {
    if (entry.name !== 'midnight' || entry.days !== 1 || date.getHours() !== 23 || date.getMinutes() < 58) {
      if (january) {
        retire(renderer, january.program);
        january = null;
      }
      return;
    }
    if (blend || program.time < 0.35 || january?.ready) return;
    if (!january) {
      const midnight = new Date(entry.year, 0, 1);
      const event = calendar(midnight);
      const active = programFor(event, seed, only, models.nets);
      // The old cast releases its geometry buffers on the stroke of twelve.
      clearShapes();
      const world = enter(active.current, active, event);
      world.date = midnight;
      january = { program: active, key: event.key, world };
    } else {
      pipeline.draw(january.world, 0, 0, pipeline.last);
      january.ready = true;
    }
  }
  return {
    resize,
    music() {
      mode.musicOnly = true;
      if (edition.name === 'music') program.skip();
    },
    get frameRate() {
      return program.current.name === 'railway' && !program.outgoing ? 60 : 30;
    },
    ...(MIDWINTER_QA
      ? {
          // A paw, tongue or crystal can first become visible well after
          // the first tour. Track actual resource identities including
          // initially hidden geometry, separately from lazy GPU uploads.
          inventory() {
            const all = new Set();
            for (const row of program.entries) {
              row.world?.scene.traverse((o) => {
                if (o.geometry) all.add(o.geometry.id);
              });
            }
            return [...all].sort((a, b) => a - b);
          },
          // Render at a frozen simulation time, muting only one neural
          // output block per draw. This checks that its consumers affect
          // the final pixels, even if GPU inference itself passes.
          effects(t, checkLamps = false) {
            const frame = () => {
              this.draw(t);
              const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
              gl.readPixels(
                0,
                0,
                gl.drawingBufferWidth,
                gl.drawingBufferHeight,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                pixels
              );
              return pixels;
            };
            const reference = frame();
            const mask = scene.atlas.u.omitBlock;
            const diff = () => {
              const pixels = frame();
              let changed = 0,
                error = 0;
              for (let i = 0; i < reference.length; i += 4) {
                const d =
                  Math.abs(reference[i] - pixels[i]) +
                  Math.abs(reference[i + 1] - pixels[i + 1]) +
                  Math.abs(reference[i + 2] - pixels[i + 2]);
                if (d >= 3) changed++;
                error += d;
              }
              return { changed, error };
            };
            try {
              const control = diff();
              // Keep the music and every particle in place. Measure just
              // the visual contribution of the new attack generator.
              const accent = scene.air.accent;
              const { body, glint, strength } = accent;
              let transient;
              try {
                accent.body = accent.glint = accent.strength = 0;
                transient = diff();
              } finally {
                Object.assign(accent, { body, glint, strength });
              }
              // Ablate only the direct gesture outputs of each conditioned
              // model. Clock, prior, spectrum, atlas and the integrated
              // tempo remain identical between the renders.
              const gestures = {};
              const response = scene.meter?.response;
              if (response) {
                for (const [name, x, y] of [
                  ['downbeat', 'punch', 'inflect'],
                  ['afterglow', 'wash', 'reverb'],
                ]) {
                  const a = response[x].slice(),
                    b = response[y].slice();
                  try {
                    response[x].fill(0);
                    response[y].fill(0);
                    gestures[name] = diff();
                  } finally {
                    response[x].set(a);
                    response[y].set(b);
                  }
                }
              }
              // Keep each lamp's own generated flicker, mute only its
              // musical cue. Glass and the halo share the same role.
              const lamps = {};
              if (checkLamps) {
                for (const [name, id] of Object.entries(lamp)) {
                  scene.uniforms.muteLamp.value = id;
                  lamps[name] = diff();
                }
                scene.uniforms.muteLamp.value = 0;
              }
              return {
                control,
                transient,
                lamps,
                gestures,
                layers: scene.atlas.blocks.map(({ name, latents }, index) => {
                  mask.value = index * 26;
                  return { name, count: latents.count, ...diff() };
                }),
              };
            } finally {
              scene.uniforms.muteLamp.value = 0;
              mask.value = -1;
              this.draw(t);
            }
          },
          compare(names) {
            const atlas = new NeuralAtlas(
              models.nets,
              Object.fromEntries(names.map((name) => [name, 2])),
              seed
            );
            try {
              atlas.compute(renderer, scene);
              return atlas.check(renderer);
            } finally {
              renderer.setRenderTarget(null);
              atlas.dispose();
            }
          },
        }
      : {}),
    draw(t, music = silence) {
      if (MIDWINTER_QA && window.testMusic) music = window.testMusic(t);
      renderer.info.reset();
      const date = new Date();
      const next = today(date);
      if (next.key !== edition.key && !(MIDWINTER_QA && window.testCut)) {
        // The old scene is rendered one last time, then only its image
        // is needed during the dissolve. Keep the audio and GL context.
        // Never carry yesterday's number over the stroke of midnight.
        // Only the scenery dissolves. Ring in January on a quicker beat.
        // Restore full resolution before capturing the final image.
        // Resizing in the middle of a dissolve would clear that image.
        if (edition.name === 'music') resize();
        scene.ending = true;
        dissolve = scene.countdown && next.name === 'midnight' && next.phase === 'day' ? 0.748 : 1.37;
        pipeline.draw(scene, program.current.elapsed, 0, pipeline.last);
        retire(renderer, program);
        if (MIDWINTER_QA) rendered.clear();
        origin = crossover = t;
        edition = next;
        if (january?.key === edition.key) {
          program = january.program;
          scene = january.world;
          if (MIDWINTER_QA) scene.audioOffset = origin;
          january = null;
        } else {
          if (january) {
            retire(renderer, january.program);
            january = null;
          }
          program = schedule(edition, seed, only, models.nets);
          scene = enter(program.current);
        }
        warmup(program);
      }
      const departing = program.outgoing;
      const changed = program.advance(t - origin, music, !scene.swarm?.isMoving);
      if (edition.name === 'music') {
        if (departing && departing !== program.outgoing) {
          retire(renderer, { entries: [departing] });
          if (MIDWINTER_QA) rendered.clear();
          else if (resolution.next()) fit();
        }
        if (program.upcoming && !program.upcoming.world) {
          prime(prepare(program.upcoming));
        }
        if (
          !MIDWINTER_QA &&
          !program.outgoing &&
          !program.upcoming &&
          program.current.elapsed > 2.6 &&
          resolution.sample(t, Math.max(canvas.width, canvas.height))
        )
          fit();
      }
      if (changed) {
        if (edition.name === 'music') crossover = -Infinity;
        scene = enter(program.current);
        if (MIDWINTER_METER) {
          transitionStart = t;
          transitionFrames = 0;
        }
      }
      scene.music = music;
      scene.date = date;
      scene.holiday = next;
      if (program.outgoing) {
        if (MIDWINTER_METER) transitionFrames++;
        const b = program.outgoing;
        b.world.music = music;
        pipeline.draw(b.world, b.elapsed, 0, pipeline.last);
      } else if (MIDWINTER_METER && transitionFrames) {
        console.info('Midwinter dissolve fps', (transitionFrames / (t - transitionStart)).toFixed(2));
        transitionFrames = 0;
      }
      const blend = Math.max(program.blend, 1 - smooth(0, dissolve, t - crossover));
      if (!(MIDWINTER_QA && window.testCut)) prepareJanuary(date, next, blend);
      pipeline.draw(scene, program.current.elapsed, blend);
      if (MIDWINTER_QA) {
        scene.scene.traverseVisible((o) => {
          if (o.geometry) rendered.add(o.geometry.id);
        });
        return {
          shown: rendered.size,
          layers: program.entries.length,
          upcoming: program.upcoming?.name,
          remaining: program.current.length - program.current.elapsed,
          spectrum: scene.meter && Array.from(scene.meter.values),
          ...renderer.info.render,
          ...renderer.info.memory,
          scene: program.current.name,
          blend,
          edition: next.key,
          days: next.days,
          countdown: scene.countdown,
          staged: january?.ready ?? false,
          performance: scene.performance,
          programs: renderer.info.programs.length,
          movement: scene.movement?.index,
          direction: scene.movement && Array.from(scene.movement.pose),
          visits: program.visits,
          pose: scene.swarm?.target.name,
          passage: scene.passage,
          move: scene.swarm?.mode,
          travel: scene.swarm?.progress,
          level: scene.air.level,
          train: scene.consist,
          cat: scene.catState,
          title: scene.titleState,
          eye: scene.camera.position.toArray(),
          site: Array.from(scene.layout),
          shot: Array.from(scene.take.shot),
          score: Array.from(scene.take.score),
          accents: scene.air.accent.count,
          impact: scene.air.accent.body,
        };
      }
    },
  };
}
