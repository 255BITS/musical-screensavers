// Coverage and controls must agree on which scene owns a given pixel.
// The two renderers store their rows in opposite directions.
import assert from 'node:assert/strict';
import { grid, trace } from '../src/transitions/paper.js';
import { fragment, sectionGLSL } from '../src/transitions/gl.js';

export const data = fragment.split('vec2 shift=')[0];
assert.ok(data.includes('float f=smoothstep') && !data.includes('texture2D('));
const body = 'precision highp float;\n' + data + 'gl_FragColor=vec4(f,f,f,1.); }';
const vertex =
  'attribute vec2 vertex; varying vec2 st;void main(){gl_Position=vec4(vertex,0.,1.);st=.5+.5*vertex;}';

export function paperMasks(pass, sections = false) {
  const { ratio, controls } = pass;
  const w = 80,
    h = 45;
  const pixels = () => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const mask = pixels(),
    rim = pixels();
  const field = grid(pass, w, h, ratio);
  const gesture = { ...pass, sound: [0, 0, 0, 0] };
  const masks = controls.map((row) => {
    gesture.controls = row;
    trace(gesture, field, mask, rim, ratio);
    const bytes = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) bytes[i] = sections ? mask.data[4 * i] : 255 - mask.data[4 * i + 3];
    return bytes;
  });
  return masks;
}

export async function setupMasks(page, census, sections = false) {
  // Read the circular address used by the flight vertex shader without
  // the frame's textures or transport controls.
  const probe =
    'precision highp float;\n' +
    data.split('void main()')[0] +
    sectionGLSL +
    'void main(){vec4 aux;gate(st,aux);gl_FragColor=vec4(fract(sectionAt(aux)));}';
  await page.addScriptTag({ content: 'window.census=' + census.toString() });
  await page.evaluate(
    ({ vertex, body }) => {
      const cv = document.createElement('canvas');
      const w = 80,
        h = 45,
        columns = 9,
        rows = 24;
      cv.width = w * columns;
      cv.height = h * rows;
      const gl = cv.getContext('webgl2', { antialias: false });
      const program = gl.createProgram();
      function add(type, code) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      add(gl.VERTEX_SHADER, vertex);
      add(gl.FRAGMENT_SHADER, body);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const loc = (name) => gl.getUniformLocation(program, name);
      const a = gl.getAttribLocation(program, 'vertex');
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(a);
      gl.disable(gl.DITHER);
      // Draw a sheet of contact prints to keep the GPU busy between readbacks.
      const pixels = new Uint8Array(cv.width * cv.height * 4);
      window.measure = (passes) => {
        const results = [];
        for (let at = 0; at < passes.length; at += rows) {
          const batch = passes.slice(at, at + rows);
          batch.forEach(({ choice, turn, hand, salt, motif, ratio, controls }, row) => {
            gl.uniform1i(loc('style'), choice);
            gl.uniform1f(loc('turn'), turn);
            gl.uniform1f(loc('hand'), hand);
            gl.uniform1f(loc('salt'), salt);
            gl.uniform4fv(loc('motif'), motif);
            gl.uniform2f(loc('aspect'), Math.max(1, ratio), Math.max(1, 1 / ratio));
            const before = loc('pathA'),
              after = loc('pathB');
            controls.forEach((c, col) => {
              gl.viewport(col * w, row * h, w, h);
              gl.uniform4fv(before, c.slice(0, 4));
              gl.uniform4fv(after, c.slice(4));
              gl.drawArrays(gl.TRIANGLES, 0, 3);
            });
          });
          gl.readPixels(0, 0, cv.width, h * batch.length, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (gl.getError() || gl.isContextLost()) throw Error('Failed to measure the coverage field');
          for (let row = 0; row < batch.length; row++) {
            const masks = [];
            for (let col = 0; col < columns; col++) {
              const mask = new Uint8Array(w * h);
              for (let y = 0; y < h; y++) {
                const p = 4 * ((row * h + y) * cv.width + col * w);
                for (let x = 0; x < w; x++) mask[y * w + x] = pixels[p + 4 * x];
              }
              masks.push(mask);
            }
            results.push(window.census(masks, batch[row].weights));
          }
        }
        return results;
      };
    },
    { vertex, body: sections ? probe : body }
  );
}
