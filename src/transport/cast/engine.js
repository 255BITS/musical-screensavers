// Draw a song title out of the scene it appears in. A cast (casts/*.js)
// names a typeface and two small shaders: what the strokes are made of, and
// what the loose particles do. The strokes take their colour and texture
// from that scene's own ParticleGAN (graft.js), painted live on the GPU.
import { face } from './archive.js';
import { compose, em as texels, grains, spell } from './field.js';
import { across, along, context, graft, strands, weave } from './graft.js';
import * as glsl from './glsl.js';
import { casts, defaults } from './casts.js';

const unit = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (x) => unit(x) ** 2 * (3 - 2 * unit(x));
const cells = 8,
  tall = 5;

export const castFor = (name) => ({ ...defaults, ...casts[name] });

function start(gl, vertex, fragment) {
  const id = gl.createProgram();
  const parts = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(id, shader);
    return shader;
  });
  gl.linkProgram(id);
  const places = new Map();
  return {
    id,
    at(name) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(id, name));
      return places.get(name);
    },
    error() {
      return [gl.getProgramInfoLog(id), ...parts.map((s) => gl.getShaderInfoLog(s))].filter(Boolean).join('\n');
    },
    destroy() {
      parts.forEach((s) => gl.deleteShader(s));
      gl.deleteProgram(id);
    },
  };
}

function texture(gl, filter) {
  const id = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, id);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return id;
}

// Rows of at most 22 letters, two rows to a page. Independent of the
// typeface, so a page keeps its words when the scene changes under it.
export function paginate(text, longest = 22) {
  const words = text.normalize().split(/\s+/).filter(Boolean);
  const rows = [];
  for (const word of words) {
    const last = rows.at(-1);
    if (last && [...last, ' ', ...word].length <= longest) rows[rows.length - 1] += ' ' + word;
    else rows.push(word);
  }
  // Balance a pair: no single short word under a long row.
  if (rows.length === 2) {
    let best = Infinity,
      cut = 1;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ').length,
        b = words.slice(i).join(' ').length;
      const cost = Math.max(a, b) + 0.2 * Math.abs(a - b);
      if (cost < best) {
        best = cost;
        cut = i;
      }
    }
    if (words.length > 1) return [[words.slice(0, cut).join(' '), words.slice(cut).join(' ')]];
  }
  const pages = [];
  for (let i = 0; i < rows.length; i += 2) pages.push(rows.slice(i, i + 2));
  return pages.length ? pages : [];
}

export function castPen(canvas) {
  if (!canvas || typeof WebGL2RenderingContext === 'undefined') return null;
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg && /swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))) return null;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const painter = start(gl, glsl.quad, glsl.sheet);
  const crisp = start(gl, glsl.quad, glsl.crispSheet);
  const plates = new Map(); // letters, by font and character
  const voices = new Map(); // scene -> programs and its living strands
  const pages = new Map(); // scene + words -> uploaded page
  const colours = new Float32Array(8);
  colours.set([0.4, 0.5, 0.6, -0.8, -0.8, -0.7]);
  const grid = gl.createVertexArray();
  gl.bindVertexArray(grid);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const corners = [];
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < cells; x++)
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ])
        corners.push((x + i) / cells, (y + j) / tall);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const frameBuffer = gl.createFramebuffer();
  const emblems = texture(gl, gl.NEAREST);
  const veil = texture(gl, gl.LINEAR);
  gl.disable(gl.DITHER);
  let stage,
    visible = false,
    failed = false;

  const linked = (program) => {
    if (program.ok !== undefined) return program.ok;
    if (parallel && !gl.getProgramParameter(program.id, parallel.COMPLETION_STATUS_KHR)) return undefined;
    program.ok = !!gl.getProgramParameter(program.id, gl.LINK_STATUS);
    if (!program.ok) console.warn('A title cast did not compile', program.name, program.error());
    return program.ok;
  };

  function voice(name) {
    let v = voices.get(name);
    if (v) return v;
    if (voices.size > 3) {
      const [old, gone] = voices.entries().next().value;
      gone.destroy();
      voices.delete(old);
    }
    const cast = castFor(name);
    const letters = start(gl, glsl.letterVertex(cast), glsl.letterFragment(cast));
    const motes = cast.motes ? start(gl, glsl.moteVertex(cast), glsl.moteFragment(cast)) : null;
    letters.name = name + ' letters';
    if (motes) motes.name = name + ' motes';
    const sheet = texture(gl, gl.LINEAR);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, strands * across, along);
    v = { name, cast, letters, motes, sheet };
    v.destroy = () => {
      letters.destroy();
      motes?.destroy();
      gl.deleteTexture(sheet);
      for (const id of [v.patterns, v.codes]) if (id) gl.deleteTexture(id);
    };
    voices.set(name, v);
    return v;
  }

  // Load the scene's graft and paint its first strands.
  function dress(v, light) {
    if (v.net) return;
    v.net = graft(v.name);
    if (!v.net || (v.net.fields && !crisp.ok)) {
      v.net = null;
      if (!v.bare) bare(v, light);
      return;
    }
    const { net } = v;
    v.weave = weave(net, v.name.length * 7919 + v.name.charCodeAt(0));
    v.patterns = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, v.patterns);
    // Crisp fields may be stored at half size: the sampler enlarges them.
    const filter = net.fields ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      gl.RGBA8_SNORM,
      net.columns ?? across,
      net.rows ?? along,
      net.fields ?? net.m + 1,
      0,
      gl.RGBA,
      gl.BYTE,
      net.tiles
    );
    v.codes = texture(gl, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, net.m / 4, strands);
    if (light) context(light.rgb, colours);
    weaveStrands(v, 0, true);
  }

  // Until the grafts arrive, a round stroke in the colours of the picture.
  function bare(v, light) {
    v.bare = true;
    if (light) context(light.rgb, colours);
    const wide = strands * across;
    const data = new Uint8Array(wide * along * 4).fill(255);
    for (let i = 0; i < wide * along; i++) {
      const n = (((i % wide) % across) + 0.5) / (across / 2) - 1;
      const lit = 0.25 + 0.75 * Math.sqrt(1 - n * n);
      for (let k = 0; k < 3; k++) data[4 * i + k] = 255 * unit(mix(0.5 + 0.5 * colours[3 + k], 0.55 + 0.5 * colours[k], lit));
    }
    gl.bindTexture(gl.TEXTURE_2D, v.sheet);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wide, along, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }

  function weaveStrands(v, dt, all) {
    const { net } = v;
    const brush = net.fields ? crisp : painter;
    v.weave.step(dt, colours, all);
    gl.useProgram(brush.id);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, v.patterns);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, v.codes);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, net.m / 4, strands, gl.RGBA, gl.FLOAT, v.weave.codes);
    gl.uniform1i(brush.at('uPatterns'), 0);
    gl.uniform1i(brush.at('uCodes'), 1);
    gl.uniform1fv(brush.at('uScale[0]'), net.scale);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, v.sheet, 0);
    gl.viewport(0, 0, strands * across, along);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  // The words of one page in the typeface of one scene.
  function layout(name, rows) {
    // Some display faces have no ellipsis of their own.
    rows = rows.map((row) => row.replaceAll('…', '...'));
    const key = name + '\n' + rows.join('\n');
    let page = pages.get(key);
    if (!page) {
      const cast = castFor(name);
      page = { cast, rows: cast.upper ? rows.map((r) => r.toUpperCase()) : rows, align: cast.align, key };
      pages.set(key, page);
      if (pages.size > 6) {
        const [old, gone] = pages.entries().next().value;
        for (const id of [gone.ink, gone.marksTexture]) if (id) gl.deleteTexture(id);
        if (gone.vao) {
          gl.deleteVertexArray(gone.vao);
          gl.deleteBuffer(gone.grains);
        }
        pages.delete(old);
      }
    }
    if (page.font === undefined) {
      const ready = face(page.cast.face, page.rows.join(''));
      if (ready === undefined) return null;
      if (!ready) page.rows = rows;
      page.font = ready
        ? `${texels}px "Midwinter ${page.cast.face}"`
        : `700 ${texels}px "Noto Serif Display",system-ui,sans-serif`;
      page.tracking = ready ? page.cast.tracking : 0;
      page.width = Math.max(...page.rows.map((r) => spell(r, page.font, page.tracking).width)) / texels;
    }
    return page;
  }

  // Everything needed to draw this page, ahead of time and in small steps.
  function prepare(name, rows, light, deadline) {
    if (failed || gl.isContextLost()) return null;
    const v = voice(name);
    const page = layout(name, rows);
    if (!page || linked(painter) === undefined || linked(crisp) === undefined) return null;
    if (!compose(page, plates, deadline)) return null;
    const states = [v.letters, v.motes].filter(Boolean).map(linked);
    if (states.includes(undefined)) return null;
    if (states.includes(false)) {
      // A driver that rejects one cast still gets a title.
      if (v.cast.plain) failed = true;
      v.destroy();
      casts[name] = { face: v.cast.face, plain: true };
      voices.delete(name);
      return null;
    }
    dress(v, light);
    const { w, h, table, plates: letters } = page.field;
    if (!page.ink) {
      page.ink = texture(gl, gl.LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
      page.sent = 0;
    }
    // One letter at a time: a long title must not hold up the controls.
    while (page.sent < letters.length) {
      const plate = letters[page.sent],
        { left, top } = page.marks[page.sent];
      gl.bindTexture(gl.TEXTURE_2D, page.ink);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, left, top, plate.w, plate.h, gl.RGBA, gl.FLOAT, plate.data);
      page.sent++;
      if (page.sent < letters.length && performance.now() >= deadline) return null;
    }
    if (!page.marksTexture) {
      page.marksTexture = texture(gl, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, page.marks.length, 3, 0, gl.RGBA, gl.FLOAT, table);
      if (v.cast.motes) {
        page.vao = gl.createVertexArray();
        page.grains = gl.createBuffer();
        gl.bindVertexArray(page.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, page.grains);
        gl.bufferData(gl.ARRAY_BUFFER, grains(page, v.cast.motes), gl.STATIC_DRAW);
        for (let i = 0; i < 2; i++) {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, 16 * i);
        }
        gl.bindVertexArray(null);
      }
    }
    return page;
  }

  function uniforms(program, v, page, spot, take, music, side) {
    gl.useProgram(program.id);
    const u = (name) => program.at(name);
    gl.uniform4f(u('uStage'), stage.width, stage.height, canvas.width / stage.width, spot.em);
    gl.uniform4f(u('uLine'), page.width, page.marks.length, page.field.total, page.rows.length);
    gl.uniform4f(u('uTake'), take.enter, take.exit, take.age, take.amount);
    gl.uniform4f(u('uSound'), music.bass, music.level, music.air, music.flash);
    gl.uniform4f(u('uWave'), take.wave, take.wave > 0 ? take.force : 0, spot.seed, take.held);
    gl.uniform1f(u('uTime'), music.clock);
    gl.uniform3fv(u('uTone'), v.tone);
    gl.uniform3fv(u('uFlare'), v.flare);
    gl.uniform3f(u('uLight'), ...[0, 1, 2].map((i) => 0.5 + 0.5 * colours[i]));
    gl.uniform3f(u('uBed'), ...[3, 4, 5].map((i) => 0.5 + 0.5 * colours[i]));
    gl.uniform2fv(u('uLamp'), spot.lamp);
    gl.uniform4fv(u('uVoice[0]'), music.voice);
    gl.uniform4fv(u('uPath[0]'), spot.path);
    gl.uniform4fv(u('uGate'), side);
    [
      ['uInk', page.ink],
      ['uMarks', page.marksTexture],
      ['uSheet', v.sheet],
      ['uEmblem', emblems],
      ['uVeil', veil],
    ].forEach(([name, id], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, id);
      gl.uniform1i(u(name), i);
    });
  }

  function show(name, page, spot, take, music, side) {
    const v = voices.get(name);
    if (!v || !page?.marksTexture) return;
    // Paused and reduced-motion titles keep the strands they came with.
    if (v.net && music.dt > 0 && !take.reduced) weaveStrands(v, music.dt);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    uniforms(v.letters, v, page, spot, take, music, side);
    gl.bindVertexArray(grid);
    for (const pass of [0, 1]) {
      gl.uniform1f(v.letters.at('uPass'), pass);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6 * cells * tall, page.marks.length);
    }
    if (v.motes && !take.reduced) {
      uniforms(v.motes, v, page, spot, take, music, side);
      gl.bindVertexArray(page.vao);
      gl.drawArrays(gl.POINTS, 0, v.cast.motes);
    }
    gl.bindVertexArray(null);
    visible = true;
  }

  return {
    prepare,
    castFor,
    resize(size) {
      stage = size;
      const w = Math.round(size.width * size.density),
        h = Math.round(size.height * size.density);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      gl.viewport(0, 0, w, h);
    },
    // tones: identity colours of a scene as [r, g, b] in 0..1.
    tint(name, tone, flare) {
      const v = voice(name);
      v.tone = tone;
      v.flare = flare;
    },
    begin(frame, dt) {
      this.clear();
      if (frame.light && frame.light !== this.light) {
        this.light = frame.light;
        this.goal = context(frame.light.rgb, this.goal ?? new Float32Array(8));
      }
      if (this.goal) for (let i = 0; i < 6; i++) colours[i] = mix(colours[i], this.goal[i], -Math.expm1(-dt * 1.7));
      const points = frame.mix < 0.5 ? (frame.before ?? frame.motif) : frame.motif;
      if (points && points !== this.points) {
        this.points = points;
        gl.bindTexture(gl.TEXTURE_2D, emblems);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8_SNORM, 768, 1, 0, gl.RG, gl.BYTE, points);
      }
      if (frame.veil) {
        gl.bindTexture(gl.TEXTURE_2D, veil);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 10, 0, gl.RED, gl.UNSIGNED_BYTE, frame.veil);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      }
    },
    show,
    clear() {
      if (visible && !gl.isContextLost()) gl.clear(gl.COLOR_BUFFER_BIT);
      visible = false;
    },
    get failed() {
      return failed || gl.isContextLost();
    },
    destroy() {
      voices.forEach((v) => v.destroy());
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

// The title lies on a straight, slightly arched line unless the scene offers
// a perch: 17 points of a real edge in the picture with their up vectors.
export function freePath(spot, width, out) {
  for (let i = 0; i <= 32; i++) {
    const u = i / 16 - 1,
      half = (width * spot.em) / 2;
    const turnBy = spot.tilt - spot.arc * u;
    const x = spot.cx + u * half * Math.cos(spot.tilt),
      y = spot.cy - u * half * Math.sin(spot.tilt) + 0.5 * spot.arc * half * u * u;
    out.set([x, y, spot.em * -Math.sin(turnBy), -spot.em * Math.cos(turnBy)], 4 * i);
  }
  return out;
}

// Lay `width` ems along the perch without distorting the letters. Lengths
// are counted in local letter heights, so perspective is respected.
export function perchPath(perch, width, size, stage, align, out) {
  const n = perch.length / 4;
  const at = [0];
  const point = (i) => [
    perch[4 * i] * stage.width,
    perch[4 * i + 1] * stage.height,
    perch[4 * i + 2] * stage.width,
    perch[4 * i + 3] * stage.height,
  ];
  for (let i = 1; i < n; i++) {
    const a = point(i - 1),
      b = point(i);
    const height = Math.max(1, (Math.hypot(a[2], a[3]) + Math.hypot(b[2], b[3])) / 2);
    at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]) / height);
  }
  const room = at[n - 1];
  const scale = Math.min(size, (0.96 * room) / width);
  const from = (room - width * scale) * align;
  for (let k = 0, i = 0; k <= 32; k++) {
    const t = from + (width * scale * k) / 32;
    while (i < n - 2 && at[i + 1] < t) i++;
    const q = unit((t - at[i]) / Math.max(1e-5, at[i + 1] - at[i]));
    const a = point(i),
      b = point(i + 1);
    for (let j = 0; j < 4; j++) out[4 * k + j] = mix(a[j], b[j], q) * (j > 1 ? scale : 1);
  }
  return scale;
}
export { smooth };
