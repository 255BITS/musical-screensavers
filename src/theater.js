import * as T from 'three';
import { Crossings } from './transitions/direction.js';
import { Conduction } from './radio/conduction.js';
import { Pipeline, stages } from './post.js';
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
import { finish, spend } from './gradual.js';
import { smooth } from './random.js';
import { almanac, calendar } from './holidays/calendar.js';
import { holidays } from './holidays/index.js';
import { shows } from './radio/index.js';
import { crisp } from './radio/catalog.js';
import { Suspense } from './radio/foresight.js';
import { tricks, trickNames } from './transitions/tricks/index.js';
import { heroOf } from './transitions/tricks/heroes.js';
import { Resolution, CrossingResolution, Sharpness } from './radio/resolution.js';

const sets = { wishes, railway, hearth, illumination, ...holidays, ...shows };

// Milliseconds of a frame that may go into the next scene while this one plays.
const spare = 6;

function schedule(entry, seed, only, nets, banned) {
  if (MIDWINTER_QA && window.testCut) return window.testCut();
  return programFor(entry, seed, only, nets, banned);
}

// Name the scene behind an exception, so that it alone can be skipped.
function blame(name, work) {
  try {
    return work();
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    error.scene ??= name;
    throw error;
  }
}

// Discard the old cast on an edition change, even if the viewer is
// never closed. Instanced meshes own additional buffers beyond geometry.
function retire(renderer, program, release) {
  const resources = new Set();
  for (const row of program.entries) {
    // A calendar rollover may interrupt the next scene's lookahead.
    // Three must keep its material records until shader polling ends.
    if (row.linking) {
      const later = () => retire(renderer, { entries: [{ world: row.world }] }, release);
      row.linking.then(later, later);
      continue;
    }
    const { world } = row;
    if (!world) continue;
    release?.(world);
    world.board?.dispose();
    world.atlas?.dispose();
    world.reflection?.dispose();
    world.touch?.dispose();
    world.dispose?.();
    const free = (o) => {
      if (o.isInstancedMesh) resources.add(o);
      if (o.geometry) resources.add(o.geometry);
      if (o.material) {
        resources.add(o.material);
        const ink = o.material.uniforms?.ink?.value;
        if (ink) resources.add(ink);
      }
    };
    for (const scene of stages(world)) scene.traverse(free);
  }
  for (const resource of resources) resource.dispose();
  renderer.renderLists.dispose();
  clearShapes();
}
export function theater(canvas, gl, models, seed, mode = {}, hooks = {}) {
  const { banned, failed = console.error } = hooks;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false, antialias: false });
  // Every shader here writes finished colors. With one color space for the
  // screen and the targets, a program that serves both is linked only once.
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  const pipeline = new Pipeline(renderer, mode.lens);
  const forget = (world) => pipeline.forget(world);
  const conductor = (pipeline.music = new Conduction(models.nets, seed));
  const crossings = new Crossings(models.nets, seed);
  let request = false,
    bridge;
  // Without this a browser cannot say whether a program is linked, and asking
  // for anything else waits for it. Leave the driver a moment instead.
  const settle = gl.getExtension('KHR_parallel_shader_compile') ? 0 : 0.8;
  const primed = new WeakSet();
  const rehearsed = new Set(),
    rehearsals = [];
  const heroes = (from, to) => {
    const aspect = canvas.width / canvas.height;
    return [heroOf(from, aspect), heroOf(to, aspect)];
  };
  // Returns the seconds it will take. Only a change of scene inside a program
  // can be a trick: it has two live pictures and can choose its own length.
  function beginCrossing(from, length, elapsed = 0, leaving = null) {
    const kind = MIDWINTER_QA ? (program.current.transition ?? window.testTransition) : undefined;
    const { name } = program.current;
    let trick = null;
    if (leaving && !kind) {
      if (MIDWINTER_QA) trick = program.current.trick ?? window.testTrick ?? null;
      else {
        // Set the first pose now, to know where its subject will stand.
        scene.animate(program.current.elapsed, canvas.width / canvas.height);
        trick = crossings.trick(from, name, (id) => rehearsed.has(id), heroes(leaving, scene));
      }
    }
    // A trick asked for with Y moves along a little faster.
    if (trick) length = tricks[trick].seconds * (length < 1.5 ? 0.76 : 1);
    crossings.begin(from, name, length, { kind, trick, elapsed, aspect: canvas.width / canvas.height });
    return length;
  }
  const only = MIDWINTER_QA ? window.testScene : null;
  const today = almanac(mode);
  let edition = today();
  let program = schedule(edition, seed, only, models.nets, banned);
  let january, januaryFailed;
  let closed = false;
  const timers = [],
    links = new Set();
  const suspense = new Suspense();
  let origin = 0,
    crossover = -Infinity,
    dissolve = 1.37;
  // With `gently` a slow scene is only taken a step further.
  function prepare(row, active = program, event = edition, gently = false) {
    try {
      return build(row, active, event, gently);
    } catch (error) {
      // What is half done cannot go on. The next attempt starts afresh.
      row.building = row.built = null;
      throw error;
    }
  }
  function build(row, active, event, gently) {
    if (!row.world) {
      const start = performance.now();
      // The gallery releases the outgoing buffers after each handoff.
      // Build the new set with independent attribute storage.
      if (event.name === 'music' && !row.building) clearShapes();
      // Keep the cue local to this visit. Copying the full model table
      // would force the lazy weights for other scenes to be decoded.
      const kit = row.arrival ? Object.assign(Object.create(models), { arrival: row.arrival }) : models;
      blame(row.name, () => {
        const make = sets[row.name],
          given = [kit, row.seed ?? seed, active.titles, event];
        if (gently && make.steps) {
          row.building ??= (function* () {
            row.built = yield* make.steps(...given);
          })();
          if (!spend(row.building, spare)) return;
          row.world = row.built;
        } else row.world = row.building ? (finish(row.building), row.built) : make(...given);
        row.building = row.built = null;
        row.world.viewer = mode;
        conductor.attach(row.world, row.name, row.seed ?? seed);
      });
      if (MIDWINTER_METER && row.world)
        console.info('Midwinter built', row.name, Math.round(performance.now() - start), 'ms');
    }
    return row.world;
  }
  function enter(row, active = program, event = edition) {
    const w = prepare(row, active, event);
    blame(row.name, () => {
      w.take.begin(row.start ?? 0, row.sound, row.score);
      if (!active.still) w.begin?.(row.start, row.length);
    });
    if (MIDWINTER_QA) w.audioOffset = origin + active.time - row.elapsed;
    if (MIDWINTER_METER) console.info('Midwinter enters', row.name, Math.round(row.length));
    return w;
  }
  const rendered = MIDWINTER_QA ? new Set() : null;
  let scene,
    transitionStart = 0,
    transitionFrames = 0;
  let resolution = new Resolution(),
    overlap = new CrossingResolution(),
    settled = null,
    displayStart;
  const sharpness = new Sharpness(crisp);
  function discard(held) {
    try {
      retire(renderer, held, forget);
    } catch (error) {
      console.error(error);
    }
  }
  // Release the GPU copies of everything this theater made. A renderer
  // that still has a shader poll pending has to outlive the poll.
  function close(release) {
    if (closed) return;
    closed = true;
    timers.forEach(clearTimeout);
    for (const held of [program, bridge?.program, january?.program]) if (held) discard(held);
    const { source, last, front, field, mips, pass, cut, filter, end, crossing } = pipeline;
    const owned = [source.depthTexture, source, last, front, field, ...mips.flat(), pass.geometry];
    pipeline.tricks.dispose();
    pipeline.melts.dispose();
    pipeline.none.dispose();
    owned.push(cut, filter, end, crossing.map, conductor.strip);
    crossing.scene.traverse((o) => owned.push(o.geometry, o.material));
    for (const resource of owned) resource?.dispose();
    // A context we will not use again can give back all of its memory.
    if (release && !gl.isContextLost()) renderer.forceContextLoss();
    if (links.size) {
      for (const linked of renderer.info.programs) linked.isReady = () => true;
      Promise.allSettled([...links]).then(() => renderer.dispose());
    } else renderer.dispose();
  }
  try {
    scene = enter(program.current);
  } catch (error) {
    close(false);
    throw error;
  }
  const fit = () => {
    // Two pictures share the frame during a change, so extra detail waits
    // until one scene has the screen to itself.
    const extra = resolution.limit === resolution.maximum && settled ? sharpness.limit(settled) : 0;
    const [w, h] = viewport((MIDWINTER_QA && window.testLimit) || Math.max(resolution.limit, extra));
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
    overlap = new CrossingResolution();
    fit();
  };
  fit();
  renderer.info.autoReset = false;
  // Compile against the same linear HDR destination used for drawing.
  // Compiling against the screen creates a second sRGB program per shader
  // and still leaves the real one to link at the start of the crossing.
  function prime(w, queued, name = queued?.name) {
    if (primed.has(w)) return;
    primed.add(w);
    const saved = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(pipeline.source);
      blame(name, () => {
        if (queued && !MIDWINTER_QA) {
          // Link against the HDR target. Three polls the driver's parallel
          // compilation extension while the current world keeps moving.
          const link = (queued.linking = Promise.all(
            stages(w).map((scene) => renderer.compileAsync(scene, w.camera))
          ));
          links.add(link);
          const finish = () => {
            links.delete(link);
            queued.linking = null;
          };
          queued.settled = program.time + settle;
          link.then(finish, finish);
        } else {
          renderer.compile(w.scene, w.camera);
          w.generate?.(renderer);
        }
      });
    } finally {
      renderer.setRenderTarget(saved);
    }
  }
  // Take one more slice of a scene that is not on screen: build it, link its
  // shaders, then draw it once out of sight. True when nothing is left to do.
  function advance(row, active = program, event = edition) {
    if (!row.world) prepare(row, active, event, true);
    else if (row.world.gaits?.pending) blame(row.name, () => row.world.gaits.paint(spare));
    else if (!primed.has(row.world)) prime(row.world, row);
    else if (!row.linking && !(program.time < row.settled)) {
      row.loading ??= pipeline.uploads(row.world, true);
      return blame(row.name, () => spend(row.loading, spare));
    }
    return false;
  }
  // Get each other scene ready once, several seconds apart, in small slices
  // between the frames. A new programme replaces what was still waiting.
  let waiting = [];
  function warmup(active) {
    if (MIDWINTER_QA) return;
    waiting = active.entries
      .filter((row) => row !== active.current)
      .map((row, i) => ({ row, active, at: 3.8 + i * 5.1 }));
  }
  function warm() {
    const job = waiting[0];
    if (!job || program.time < job.at) return;
    const { row, active } = job;
    if (closed || active !== program || document.hidden || gl.isContextLost()) return;
    // Two pictures are enough work for one frame.
    if (program.outgoing) return;
    // The show got there first, and has finished it in one go.
    if (row.visits || !active.entries.includes(row)) {
      waiting.shift();
      return;
    }
    try {
      if (advance(row)) waiting.shift();
    } catch (error) {
      waiting.shift();
      failed(error);
    }
  }
  // If the express opens the show, do the heavy geometry assembly before
  // the frame clock starts. Only the shaders and uploads are left in transit.
  if (!MIDWINTER_QA && program.current.name === 'railway')
    for (const row of program.entries) {
      try {
        prepare(row);
      } catch {
        // The slices above try again and report it.
      }
    }
  warmup(program);
  // Start compiling both passage programs during the first visit. The
  // live renderer will otherwise link them when it is drawing two worlds.
  if (MIDWINTER_QA) {
    if (!program.still) pipeline.prime();
  } else
    requestIdleCallback(
      () => {
        if (!closed && !gl.isContextLost()) pipeline.prime();
      },
      { timeout: 1400 }
    );
  // The tricks link one after another in quiet moments. Until one is ready
  // the ordinary crossings carry the show.
  if (!MIDWINTER_QA) {
    const queue = [...trickNames];
    const nextTrick = () => {
      const name = queue.shift();
      if (!name) return;
      timers.push(
        setTimeout(() => {
          if (closed || gl.isContextLost()) return;
          pipeline.tricks
            .prime(name)
            .then(() => rehearsals.push([name, pipeline.rehearse(name), program.time + settle]))
            .catch((error) => console.error('Trick ' + name, error))
            .finally(nextTrick);
        }, 2600)
      );
    };
    nextTrick();
  }

  // The last second is a poor time to build and upload a whole world.
  // In the final two minutes, use separate frames to assemble the January
  // scene and draw it offscreen at time zero. Only the calendar can put
  // it on screen. A wake or a skipped midnight can bypass either step.
  function prepareJanuary(date, entry, blend) {
    if (entry.name !== 'midnight' || entry.days !== 1 || date.getHours() !== 23 || date.getMinutes() < 58) {
      if (january) {
        retire(renderer, january.program, forget);
        january = null;
      }
      januaryFailed = false;
      return;
    }
    if (blend || program.time < 0.35 || january?.ready || januaryFailed) return;
    // The year can still turn without this head start.
    try {
      assembleJanuary(entry);
    } catch (error) {
      if (MIDWINTER_QA) throw error;
      console.error(error);
      januaryFailed = true;
    }
  }
  function assembleJanuary(entry) {
    if (!january) {
      const date = new Date(entry.year, 0, 1);
      const event = calendar(date);
      // The old cast releases its geometry buffers on the stroke of twelve.
      clearShapes();
      january = { program: programFor(event, seed, only, models.nets, banned), key: event.key, event, date };
    }
    const { program: active, event } = january;
    if (!january.world) {
      // A slice for each frame. A QA draw can advance a whole show in one turn.
      if (!MIDWINTER_QA && !advance(active.current, active, event)) return;
      january.world = enter(active.current, active, event);
      january.world.date = january.date;
    } else {
      pipeline.draw(january.world, 0, null, pipeline.last);
      january.ready = true;
    }
  }
  return {
    resize,
    music() {
      request = true;
    },
    dispose: () => close(true),
    // Drop a scene that threw and carry on with the rest of the programme.
    // False when this programme has nothing else to show.
    reject(name) {
      renderer.setRenderTarget(null);
      const was = program.current,
        departing = program.outgoing;
      const cast = [...program.entries];
      if (!program.reject(name)) return false;
      // The gallery cuts an outgoing scene short with its failed successor.
      // Nothing else will retire either of them.
      for (const row of cast) if (!program.entries.includes(row)) discard({ entries: [row] });
      let cut = departing && !program.outgoing;
      if (bridge?.program.current.name === name) {
        discard(bridge.program);
        bridge = null;
        cut = true;
      }
      if (program.current !== was || cut) {
        crossings.active = null;
        crossover = -Infinity;
      }
      if (program.current !== was) scene = enter(program.current);
      return true;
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
          // Isolate the main subject and overscan the actual camera so
          // a framing test can find the wing tips outside the viewport.
          silhouette() {
            const { mesh, instances, kind } = scene.subject;
            const { camera, scene: stage } = scene;
            const old = renderer.getRenderTarget(),
              bg = stage.background;
            const count = mesh.geometry.instanceCount;
            const layers = mesh.layers.mask;
            const view = camera.clone();
            view.zoom *= 0.625;
            view.layers.set(30);
            view.updateProjectionMatrix();
            try {
              mesh.layers.set(30);
              mesh.geometry.instanceCount = instances;
              stage.background = new T.Color(0);
              renderer.setRenderTarget(null);
              renderer.render(stage, view);
              const pressure = [0, 0, 0];
              const strip = scene.stroke.pixels;
              for (let k = 0; k < strip.length; k += 4) {
                const row = Math.floor((3 * k) / strip.length);
                pressure[row] = Math.max(pressure[row], strip[k]);
              }
              return { kind, scale: view.zoom / camera.zoom, pressure };
            } finally {
              renderer.setRenderTarget(old);
              stage.background = bg;
              mesh.geometry.instanceCount = count;
              mesh.layers.mask = layers;
            }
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
              // model. Clock, prior, spectrum and the integrated
              // tempo remain identical between the renders.
              const gestures = {};
              const response = scene.meter?.response;
              if (response) {
                for (const [name, x, y] of [
                  ['downbeat', 'punch', 'inflect'],
                  ['afterglow', 'wash', 'reverb'],
                  ['legato', 'mass', 'lean'],
                  ['undertow', 'tideIn', 'tideOut'],
                ]) {
                  const channels = [response, scene.movement.last.response].flatMap((r) => [r[x], r[y]]);
                  // Attack lighting and body displacement now have independent envelopes.
                  if (x === 'punch') channels.push(scene.meter.gesture);
                  const saved = channels.map((v) => v.slice());
                  try {
                    for (const v of channels) v.fill(0);
                    gestures[name] = { ...diff(), signal: saved.slice(0, 2).map((v) => Array.from(v)) };
                  } finally {
                    channels.forEach((v, i) => v.set(saved[i]));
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
          // Only the integration tests read back these two source images.
          plates() {
            return [pipeline.last, pipeline.front].map((target) => {
              const { width, height } = target;
              const bytes = new Uint8Array(width * height * 4);
              renderer.readRenderTargetPixels(target, 0, 0, width, height, bytes);
              return bytes;
            });
          },
          // Repaint just the crossing over the current pair of images.
          // A repeated world draw can advance a temporal filter even at dt=0.
          recompose(controls) {
            const pass = crossings.sample();
            if (!pass || pass.trick) throw Error('Expected a live spatial crossing');
            const { crossing, camera, last, front } = pipeline;
            crossing.paint(renderer, camera, last, front, controls ? { ...pass, controls } : pass, null, conductor.strip);
            return Array.from(pass.controls);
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
    draw(t, music = silence, displayTime = t) {
      if (MIDWINTER_QA && window.testMusic) music = window.testMusic(t);
      renderer.info.reset();
      // Keep percussion on the meter's clock if the animation repays
      // a late frame or the viewer just woke from sleep.
      conductor.play(displayTime, music);
      crossings.listen(t, music);
      const busy = crossings.sample();
      if (bridge && !busy) {
        retire(renderer, bridge.program, forget);
        bridge = null;
      }
      let manual = false;
      if (request && !busy) {
        request = false;
        mode.musicOnly = true;
        if (edition.name === 'music') program.skip();
        else manual = true;
      }
      const date = new Date();
      const next = today(date);
      if (next.key !== edition.key && !(MIDWINTER_QA && window.testCut)) {
        const previous = program.current.name;
        dissolve = scene.countdown && next.name === 'midnight' && next.phase === 'day' ? 0.748 : 1.74;
        if (manual) {
          // Keep the holiday moving when Y takes us into the gallery.
          bridge = { program, world: scene, elapsed: program.current.elapsed + (t - origin - program.time) };
        } else {
          // Never carry yesterday's number over the stroke of midnight.
          // A scene on its way out has nothing left to skip.
          try {
            if (busy && program.outgoing) {
              const prior = program.outgoing;
              prior.world.ending = true;
              pipeline.draw(prior.world, prior.elapsed, null, pipeline.last);
            }
            pipeline.hold(scene, program.current.elapsed, busy);
          } catch (error) {
            if (MIDWINTER_QA) throw error;
            console.error(error);
          }
          retire(renderer, program, forget);
        }
        if (MIDWINTER_QA) rendered.clear();
        origin = crossover = t;
        edition = next;
        if (january?.key === edition.key) {
          program = january.program;
          // The clock may strike before the last slice.
          scene = january.world ?? enter(program.current);
          if (MIDWINTER_QA) scene.audioOffset = origin;
          january = null;
        } else {
          if (january) {
            retire(renderer, january.program, forget);
            january = null;
          }
          program = schedule(edition, seed, only, models.nets, banned);
          scene = enter(program.current);
          // Y can also come from a holiday. Give the incoming gallery
          // shaders the first few invisible ticks to link in parallel.
          if (manual && !MIDWINTER_QA) prime(scene, program.current);
        }
        beginCrossing(previous, dissolve);
        warmup(program);
      }
      const departing = program.outgoing;
      // A QA draw can advance a whole show in one JavaScript turn.
      // It must not wait for asynchronous shader compilation.
      const future = program.upcoming;
      const ready =
        edition.name !== 'music'
          ? !scene.swarm?.isMoving
          : MIDWINTER_QA ||
            (!!future?.world &&
              primed.has(future.world) &&
              !future.linking &&
              // Nobody waits for an automatic change. Let it be complete.
              (future.uploaded || program.requested));
      // Nor does a scene leave between getting ready for a moment and its end.
      const awaited = suspense.holds(t, music.ahead);
      const holding = awaited || scene.uniforms?.omen?.value.x > 0;
      const changed = program.advance(t - origin, music, ready, holding);
      // One pass of a trick in a frame, and only while a single scene plays.
      if (rehearsals.length && !busy && !program.outgoing && !program.upcoming) {
        const [name, work, settled] = rehearsals[0];
        if (program.time >= settled && work.next().done) {
          rehearsed.add(name);
          rehearsals.shift();
        }
      }
      if (edition.name === 'music') {
        // A slow device must be able to lower its pixel budget even
        // while animation time is deliberately running behind.
        displayStart ??= displayTime;
        if (departing && departing !== program.outgoing) {
          retire(renderer, { entries: [departing] }, forget);
          if (MIDWINTER_QA) rendered.clear();
          else resolution.next();
        }
        // Spread construction, shader compilation and the first upload
        // across separate frames of the lookahead window.
        const queued = program.upcoming;
        if (queued && !queued.uploaded && queued.preparedAt !== t) {
          queued.preparedAt = t;
          if (!queued.world) {
            prepare(queued, program, edition, !program.requested);
            // A cold Y press starts the link now. Automatic selection
            // has several seconds to spread the work across more ticks.
            if (program.requested) prime(queued.world, queued);
          } else if (queued.world.gaits?.pending) {
            blame(queued.name, () => queued.world.gaits.paint(spare));
          } else if (!primed.has(queued.world)) prime(queued.world, queued);
          else if (!queued.linking && (program.requested || !(program.time < queued.settled))) {
            queued.loading ??= pipeline.uploads(queued.world);
            queued.uploaded = blame(queued.name, () => spend(queued.loading, spare));
          }
        }
        if (
          !MIDWINTER_QA &&
          !program.outgoing &&
          !program.upcoming &&
          displayTime - displayStart > 2.6
        ) {
          const pixels = Math.max(canvas.width, canvas.height);
          // The usual controller only ever sees the usual size.
          if (!sharpness.sample(program.current.name, displayTime, pixels) && pixels <= resolution.maximum)
            resolution.sample(displayTime, pixels);
        }
      }
      if (changed) {
        if (edition.name === 'music') crossover = -Infinity;
        scene = enter(program.current);
        if (program.outgoing) {
          program.current.fade = beginCrossing(
            program.outgoing.name,
            program.current.fade,
            program.current.age ?? program.current.elapsed,
            program.outgoing.world
          );
        }
        if (MIDWINTER_METER) {
          transitionStart = t;
          transitionFrames = 0;
        }
      }
      scene.music = music;
      scene.date = date;
      scene.holiday = next;
      const blend = Math.max(program.blend, 1 - smooth(0, dissolve, t - crossover));
      const crossing = blend > 0 ? crossings.sample() : null;
      const outgoing = program.outgoing || bridge;
      if (MIDWINTER_QA && window.testLimit) fit();
      if (!MIDWINTER_QA) {
        // Resize and repaint in the same frame: nothing blank is ever shown.
        settled = edition.name === 'music' && !outgoing && blend === 0 ? program.current.name : null;
        fit();
      }
      if (!MIDWINTER_QA && edition.name === 'music') {
        // Keep the screen, controls and final edge at display resolution.
        // A slow handoff can reduce just the two moving backgrounds.
        const w = canvas.width,
          h = canvas.height;
        const limit = overlap.sample(
          displayTime,
          program.outgoing && crossing ? crossing.serial : 0,
          Math.max(w, h)
        );
        const scale = limit / Math.max(w, h);
        const sw = Math.max(1, Math.round(w * scale)),
          sh = Math.max(1, Math.round(h * scale));
        if (pipeline.source.width !== sw || pipeline.source.height !== sh) pipeline.resize(sw, sh);
      }
      // Even the widest edge is off screen while the front is below
      // (.094 + .018 - .095) / 1.188. Both worlds still advance.
      const opening = outgoing && crossing && (crossing.trick ? crossing.q <= 0 : crossing.controls[0] < 0.014);
      if (crossing?.trick) crossing.heroes = heroes(outgoing?.world, scene);
      if (outgoing) {
        if (MIDWINTER_METER && !bridge) transitionFrames++;
        outgoing.world.music = music;
        outgoing.world.date = date;
        const elapsed = outgoing.elapsed + (bridge ? t - crossover : 0);
        // Use the empty first frames to spread out work on manual skips.
        const name = outgoing === bridge ? bridge.program.current.name : outgoing.name;
        blame(name, () => pipeline.draw(outgoing.world, elapsed, null, opening ? null : pipeline.last));
      } else if (MIDWINTER_METER && transitionFrames) {
        console.info('Midwinter transition fps', (transitionFrames / (t - transitionStart)).toFixed(2));
        transitionFrames = 0;
      }
      if (!(MIDWINTER_QA && window.testCut)) prepareJanuary(date, next, blend);
      if (!MIDWINTER_QA && !busy) warm();
      if (opening) {
        // On a cold skip, upload geometry while the edge is offscreen.
        // Visible coverage always takes the regular full-size path.
        if (
          edition.name === 'music' &&
          !program.current.uploaded &&
          !program.current.linking &&
          (primed.has(scene) || crossing.controls[0] > 0)
        ) {
          blame(program.current.name, () => pipeline.upload(scene, program.current.elapsed));
          program.current.uploaded = true;
        } else
          blame(program.current.name, () =>
            scene.animate(program.current.elapsed, canvas.width / canvas.height)
          );
      } else blame(program.current.name, () => pipeline.draw(scene, program.current.elapsed, crossing));
      mode.cue?.(
        t,
        program.current.name,
        crossing,
        music,
        canvas.width / canvas.height,
        scene.movement?.pose ?? scene.take.shot,
        () => pipeline.light(),
        scene.captionArea,
        scene.camera,
        outgoing?.world.camera,
        conductor.sound,
        scene,
        outgoing?.world
      );
      if (MIDWINTER_QA) {
        scene.scene.traverseVisible((o) => {
          if (o.geometry) rendered.add(o.geometry.id);
        });
        return {
          shown: rendered.size,
          transition: crossing?.kind,
          trick: crossing?.trick,
          heroes: crossing?.heroes?.map((h) => h && Array.from(h)),
          duration: crossing?.duration,
          route: crossing && Array.from(crossing.controls),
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
