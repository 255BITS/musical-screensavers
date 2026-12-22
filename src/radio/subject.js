// Where the round subject of a scene is, for the crossings that match it to
// the next one (w.hero, see transitions/tricks/heroes.js). Most subjects live
// in a shader, so these helpers bring their numbers back to the world.
import * as T from 'three';

const point = new T.Vector3();

// Painted on the sky by a backdrop, where uv = ray.xy / -ray.z.
export function onSky({ camera }, x, y, r, turn = 0) {
  point.set(x, y, -1).multiplyScalar(60).add(camera.position);
  return { at: point.toArray(), radius: 60 * r, turn };
}
// Painted on the glass, where xy runs from -1 to 1 up the frame.
export function onGlass({ camera }, x, y, r, turn = 0) {
  const k = 60 / camera.projectionMatrix.elements[5];
  point.set(x * k, y * k, -60).applyMatrix4(camera.matrixWorld);
  return { at: point.toArray(), radius: r * k, turn };
}
// The vectors A to F that decode(i) reads in a shader, as one list of 24.
export function rowsOf(w, i) {
  const { blocks, u, chord } = w.atlas;
  const now = chord.toArray();
  return [i & 2047, (i * 137) & 1023, (i * 43) & 1023].flatMap((row, k) => [
    ...blocks[k].latents.reference(row, u.clock.value, now),
  ]);
}
