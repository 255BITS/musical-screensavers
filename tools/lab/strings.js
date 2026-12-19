import * as T from 'three';
import { Overtones, taps } from '../../src/radio/overtones.js';
import { Conduction, conductionGLSL } from '../../src/radio/conduction.js';
import { paperPainter } from '../../src/radio/sounding-paper.js';

// Four seconds of pre-roll, then one small score per displayed frame.
// Scrubbing and soloing a voice must preserve the attacks that led here.
export function score(sound, clip, start, rate) {
  const frames = [];
  for (let i = 0; i < clip.levels.length; i++) {
    const [bass, mid, high, beat, level, edge, ...bins] = clip.levels[i];
    sound.step(i / rate, { bass, mid, high, beat, level, edge, detail: bins.length === 12 ? bins : null });
    if (i >= start) frames.push(sound.pixels.slice());
  }
  const keys = [...document.querySelectorAll('#frets button')].map((button, lane) => {
    const c = button.querySelector('canvas').getContext('2d');
    const w = c.canvas.width,
      h = c.canvas.height;
    return (pixels) => {
      const enabled = button.getAttribute('aria-pressed') === 'true';
      const offset = lane * 4 * taps;
      let lit = false;
      c.clearRect(0, 0, w, h);
      c.strokeStyle = c.fillStyle = getComputedStyle(button).color;
      c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i < taps; i++) {
        const k = offset + 4 * i;
        const power = pixels[k] / 255;
        const displacement = (pixels[k + 1] - 128) / 127;
        const x = (i * w) / (taps - 1);
        c.globalAlpha = 0.18 + 0.45 * power;
        c.fillRect(x, h * (0.5 - 0.47 * power), 3, 1 + h * 0.94 * power);
        c.lineTo(x, h * (0.5 - 0.46 * displacement));
        if (!enabled) {
          sound.pixels[k] = 0;
          sound.pixels.fill(128, k + 1, k + 4);
        } else if (power || displacement || pixels[k + 2] !== 128 || pixels[k + 3] !== 128) lit = true;
      }
      c.globalAlpha = 0.93;
      c.stroke();
      return lit;
    };
  });
  return (i) => {
    sound.pixels.set(frames[i]);
    sound.active = keys.map((key) => key(frames[i])).some(Boolean);
    return sound.active;
  };
}

// Use the same travel-time volume on both plates. A pulse that starts
// before the wipe can still arrive on the incoming scene afterwards.
export function soundingPlates(nets, seed, clip, names, pictures, rate, start) {
  const sound = new Overtones(nets, seed);
  const play = score(sound, clip, start, rate);
  const paint = paperPainter(sound, seed);
  const plates = pictures.map((picture) => {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.canvas.width = picture.width;
    ctx.canvas.height = picture.height;
    return ctx;
  });
  return (i) =>
    play(i)
      ? plates.map((ctx, j) => {
          ctx.drawImage(pictures[j], 0, 0);
          paint(ctx, names[j]);
          return ctx.canvas;
        })
      : pictures;
}

// Render the real optical response on each still before the transition
// samples it. Still plates have no separate bloom or inscription texture.
export function soundingTextures(nets, seed, clip, names, slots, rate, start) {
  const duet = new Conduction(nets, seed);
  const play = score(duet.sound, clip, start, rate);
  const worlds = names.map((name) => {
    const world = {};
    duet.attach(world, name, seed);
    return world;
  });
  const uniforms = Object.fromEntries(
    ['plate', 'transit', 'timbre', 'voices', 'sounding'].map((name) => [name, { value: null }])
  );
  const mat = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 st;
      uniform sampler2D plate;
      const vec4 inscription=vec4(0.);
      ${conductionGLSL}
      void main(){
        vec3 c=texture2D(plate,st).rgb;
        gl_FragColor=vec4(conduct(c,vec3(0.)),1.);
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const targets = slots.map(
    ({ width, height }) => new T.WebGLRenderTarget(width, height, { depthBuffer: false })
  );
  return {
    draw(i, renderer, camera) {
      if (!play(i)) return slots;
      duet.strip.needsUpdate = true;
      worlds.forEach((world, j) => {
        duet.bind(world, uniforms);
        uniforms.plate.value = slots[j].texture;
        renderer.setRenderTarget(targets[j]);
        renderer.render(quad, camera);
      });
      return targets;
    },
    dispose() {
      for (const world of worlds) {
        world.board.time.dispose();
        world.board.tone.dispose();
      }
      for (const target of targets) target.dispose();
      mat.dispose();
      quad.geometry.dispose();
      duet.strip.dispose();
    },
  };
}
