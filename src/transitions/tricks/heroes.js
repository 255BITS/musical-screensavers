import * as T from 'three';

// Where the subject of a scene is on the screen right now. A scene offers it
// with w.hero = () => ({ at: [x, y, z], radius, turn, normal }) in world space.
// `turn` is the rotation of the subject in radians. A ball has no `normal`. A
// flat disc, like a record, gives the axis it lies around.
// The answer is [x, y, r, turn, xx, yy, xy]: a centre and a mean radius in the
// units of the transition shaders, where the short side of the picture runs
// from -1 to 1, and the symmetric matrix that squashes a circle of that radius
// into the ellipse the camera sees.
const sides = 24;
const centre = new T.Vector3(),
  axis = new T.Vector3(),
  across = new T.Vector3(),
  up = new T.Vector3(),
  point = new T.Vector3();
const rim = new Float64Array(2 * sides);

export function heroOf(world, aspect, out = new Float32Array(7)) {
  const hero = world?.hero?.();
  if (!hero) return null;
  const { camera } = world;
  centre.fromArray(hero.at).applyMatrix4(camera.matrixWorldInverse);
  if (centre.z > -0.05) return null;
  let { radius } = hero;
  if (hero.normal) axis.fromArray(hero.normal).transformDirection(camera.matrixWorldInverse);
  else {
    // The outline of a ball is a smaller circle, a little closer to the eye.
    const near = Math.min(0.9, radius ** 2 / centre.lengthSq());
    axis.copy(centre).normalize();
    centre.multiplyScalar(1 - near);
    radius *= Math.sqrt(1 - near);
  }
  across.set(0, 1, 0);
  if (Math.abs(axis.y) > 0.9) across.set(1, 0, 0);
  across.cross(axis).normalize();
  up.crossVectors(axis, across);
  // The frame spans -aspect..aspect on a wide screen and -1..1 upwards.
  const ax = Math.max(1, aspect),
    ay = Math.max(1, 1 / aspect);
  for (let i = 0; i < sides; i++) {
    const a = (2 * Math.PI * i) / sides;
    point
      .copy(centre)
      .addScaledVector(across, radius * Math.cos(a))
      .addScaledVector(up, radius * Math.sin(a));
    if (point.z > -0.05) return null;
    point.applyMatrix4(camera.projectionMatrix);
    rim[2 * i] = point.x * ax;
    rim[2 * i + 1] = point.y * ay;
  }
  // The centre and the axes of an ellipse follow from the moments of its area.
  let area = 0,
    x = 0,
    y = 0;
  const each = (visit) => {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      visit(rim[2 * i], rim[2 * i + 1], rim[2 * j], rim[2 * j + 1]);
    }
  };
  each((px, py, qx, qy) => {
    const cross = px * qy - qx * py;
    area += cross;
    x += cross * (px + qx);
    y += cross * (py + qy);
  });
  if (Math.abs(area) < 1e-9) return null;
  x /= 3 * area;
  y /= 3 * area;
  let xx = 0,
    yy = 0,
    xy = 0;
  each((px, py, qx, qy) => {
    px -= x;
    py -= y;
    qx -= x;
    qy -= y;
    const cross = (px * qy - qx * py) / (3 * area);
    xx += cross * (px * px + px * qx + qx * qx) * 2;
    yy += cross * (py * py + py * qy + qy * qy) * 2;
    xy += cross * (2 * px * py + px * qy + qx * py + 2 * qx * qy);
  });
  // The root of that matrix, with its size taken out as the radius.
  const root = Math.sqrt(Math.max(1e-12, xx * yy - xy * xy)),
    r = Math.sqrt(root),
    scale = 1 / (r * Math.sqrt(xx + yy + 2 * root));
  out[0] = x;
  out[1] = y;
  out[2] = r;
  out[3] = hero.turn ?? 0;
  out[4] = (xx + root) * scale;
  out[5] = (yy + root) * scale;
  out[6] = xy * scale;
  const inside = Math.abs(x) < ax * 1.05 && Math.abs(y) < ay * 1.05;
  return inside && r > 0.03 && r < 2.4 ? out : null;
}
