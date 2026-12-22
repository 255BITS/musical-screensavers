import * as T from 'three';
import { mix } from '../random.js';

// Each of these sets keeps one side of the picture for its greeting. The name
// of a song stands in what is left: beside the greeting, or above it. `at` is
// the line under the letters and `tall` their height, as shares of the picture
// from its top.
export function lane(w, { at, tall, side = -1, above = false }) {
  const foot = new T.Vector3(),
    head = new T.Vector3();
  const on = (v, x, y) => v.set(2 * x - 1, 1 - 2 * y, 0.5).unproject(w.camera);
  return (k) => {
    const card = w.captionArea;
    // An upright screen has its greeting under the picture and a free sky.
    if (!card || w.camera.aspect < 1.21) return null;
    const edge = 0.034;
    const inner = above ? 0.55 : side < 0 ? card.x - card.width / 2 : 1 - card.x - card.width / 2;
    const x = side < 0 ? mix(edge, inner, k) : mix(1 - inner, 1 - edge, k);
    return [on(foot, x, at), on(head, x, at - tall)];
  };
}
