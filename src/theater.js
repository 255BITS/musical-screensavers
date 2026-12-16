import * as T from 'three';
import { Pipeline } from './post.js';
import { viewport } from './viewport.js';
import { illumination } from './illumination.js';
import { hearth } from './hearth.js';
import { railway } from './railway.js';
import { NeuralField } from './neural.js';
import { wishes } from './wishes.js';
import { Program } from './program.js';
import { silence } from './audio.js';

const menu = [
  ['wishes', 31, 51, 1.55],
  ['railway', 26, 37, 1.01],
  ['hearth', 26, 43, 0.95],
  ['illumination', 31, 44, 1.17],
];
const sets = { wishes, railway, hearth, illumination };
export function theater(canvas, gl, models, seed) {
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: false, antialias: false });
  const pipeline = new Pipeline(renderer);
  const only = MIDWINTER_QA ? window.testScene : null;
  const program = MIDWINTER_QA && window.testCut ? window.testCut() : new Program(seed, menu, only);
  function prepare(row) {
    if (!row.world) {
      const start = performance.now();
      row.world = sets[row.name](models, seed);
      if (MIDWINTER_METER)
        console.info('Midwinter built', row.name, Math.round(performance.now() - start), 'ms');
    }
    return row.world;
  }
  function enter(row) {
    const w = prepare(row);
    if (!program.still) w.begin?.(row.start, row.length);
    if (MIDWINTER_QA) w.audioOffset = program.time - row.elapsed;
    if (MIDWINTER_METER) console.info('Midwinter enters', row.name, Math.round(row.length));
    return w;
  }
  let scene = enter(program.current),
    transitionStart = 0,
    transitionFrames = 0;
  const resize = () => {
    const [w, h] = viewport(2560);
    renderer.setSize(w, h, false);
    pipeline.resize(w, h);
  };
  resize();
  renderer.info.autoReset = false;
  // Compile each other scene once, several seconds apart, in quiet gaps.
  // The number of worlds, shaders and render targets is fixed for the run.
  if (!MIDWINTER_QA) {
    program.entries
      .filter((e) => !e.world)
      .forEach((row, i) => {
        // If the express opens the show, do the heavy geometry assembly
        // before the frame clock starts. Only warm the shaders in transit.
        if (program.current.name === 'railway') prepare(row);
        setTimeout(
          () =>
            requestIdleCallback(
              () => {
                if (document.hidden || row.visits || gl.isContextLost()) return;
                const w = prepare(row);
                if (gl.getExtension('KHR_parallel_shader_compile')) {
                  renderer.compileAsync(w.scene, w.camera).catch(() => {});
                } else {
                  renderer.compile(w.scene, w.camera);
                }
                if (w.generate) {
                  w.generate(renderer);
                  renderer.setRenderTarget(null);
                }
              },
              { timeout: 1800 }
            ),
          3800 + i * 5100
        );
      });
  }
  return {
    resize,
    get frameRate() {
      return program.current.name === 'railway' && !program.outgoing ? 60 : 30;
    },
    ...(MIDWINTER_QA
      ? {
          compare(names) {
            return names.map((name) => {
              const field = new NeuralField(models.nets[name], seed, 64, 32);
              field.compute(renderer, scene);
              const delta = field.check(renderer);
              renderer.setRenderTarget(null);
              field.output.dispose();
              field.mesh.geometry.dispose();
              field.mesh.material.dispose();
              field.inputs.dispose();
              field.u.params.value.dispose();
              return { name, delta };
            });
          },
        }
      : {}),
    draw(t, music = silence) {
      if (MIDWINTER_QA && window.testMusic) music = window.testMusic(t);
      renderer.info.reset();
      const changed = program.advance(t, music, !scene.swarm?.isMoving);
      if (changed) {
        scene = enter(program.current);
        if (MIDWINTER_METER) {
          transitionStart = t;
          transitionFrames = 0;
        }
      }
      scene.music = music;
      if (program.outgoing) {
        if (MIDWINTER_METER) transitionFrames++;
        const b = program.outgoing;
        b.world.music = music;
        pipeline.draw(b.world, b.elapsed, 0, pipeline.last);
      } else if (MIDWINTER_METER && transitionFrames) {
        console.info('Midwinter dissolve fps', (transitionFrames / (t - transitionStart)).toFixed(2));
        transitionFrames = 0;
      }
      pipeline.draw(scene, program.current.elapsed, program.blend);
      if (MIDWINTER_QA)
        return {
          ...renderer.info.render,
          ...renderer.info.memory,
          scene: program.current.name,
          blend: program.blend,
          visits: program.visits,
          pose: scene.swarm?.target.name,
          move: scene.swarm?.mode,
          travel: scene.swarm?.progress,
          level: scene.air.level,
        };
    },
  };
}
