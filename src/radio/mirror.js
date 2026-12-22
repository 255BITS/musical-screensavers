import * as T from 'three';
import { uniform } from '../world.js';

// Something shiny that lies level shows the scene once more, upside down and at
// half size. The floor itself is left out. Its shader reads mirrorImage at
// gl_FragCoord.xy * frame. before(renderer) may paint other pictures first.
export function mirror(w, floor, y = 0, before = null, share = 2) {
  const u = w.uniforms;
  const buffer = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  u.mirrorImage ??= uniform(null);
  u.frame ??= uniform(new T.Vector2());
  const { scene, camera } = w;
  const below = new T.Camera();
  below.matrixAutoUpdate = below.matrixWorldAutoUpdate = false;
  const flip = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * y, 0);
  w.prepass = (renderer, width, height) => {
    const saved = renderer.getRenderTarget();
    const seen = floor.map((o) => o.visible);
    try {
      before?.(renderer);
      buffer.setSize(Math.ceil(width / share), Math.ceil(height / share));
      u.frame.value.set(1 / width, 1 / height);
      below.projectionMatrix.copy(camera.projectionMatrix);
      below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      below.matrixWorld.multiplyMatrices(flip, camera.matrixWorld);
      below.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, flip);
      floor.forEach((o) => (o.visible = false));
      // A picture cannot be read while it is painted.
      u.mirrorImage.value = null;
      renderer.setRenderTarget(buffer);
      renderer.render(scene, below);
    } finally {
      floor.forEach((o, i) => (o.visible = seen[i]));
      u.mirrorImage.value = buffer.texture;
      renderer.setRenderTarget(saved);
    }
  };
  const { dispose } = w;
  w.dispose = () => {
    buffer.dispose();
    dispose?.call(w);
  };
}
