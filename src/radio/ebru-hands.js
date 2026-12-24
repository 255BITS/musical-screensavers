import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { color } from '../world.js';
import { flight, pond, wind } from './ebru.js';
import { grounds, sets } from './ebru-inks.js';

// What the unseen marbler holds, shown: nothing is switched on over the tray.
// The awl lies on the rim and is picked up and laid back. Each comb is carried
// in from outside the picture, drawn through, and carried on out of it. Ink is
// flicked in beads from the brushes behind the tray, each from the brush whose
// jar is nearest its colour, and every ring opens where one lands, with a few
// drops thrown up that fall back.
const crown = 5,
  most = 16,
  all = most * (1 + crown);
const rest = new T.Vector3(pond.x + 0.07, -0.62, 0.17);
// The way the awl leans in the hand (ebru-room.js).
const lean = new T.Vector3(0.42, -0.3, 0.86).normalize();

export function hands(w, marbler, { needle, comb, board, pins, brushes }) {
  const flat = new T.Quaternion().setFromUnitVectors(lean, new T.Vector3(0, 1, 0)),
    upright = new T.Quaternion();
  // The second comb, a copy of the first.
  const other = comb.clone(true);
  w.scene.add(other);
  const teeth = [pins, other.children.find((o) => o.isInstancedMesh)],
    boards = [board, other.children.find((o) => !o.isInstancedMesh)];
  const carried = [comb, other],
    laid = [null, null];
  comb.visible = other.visible = false;

  const geometry = new T.SphereGeometry(1, 12, 8);
  const beads = new T.InstancedMesh(geometry, w.material, all);
  // Plain paint: no bright rim round them.
  const finish = new Float32Array(3 * all).map((_, i) => +(i % 3 === 1));
  geometry.setAttribute('finish', new T.InstancedBufferAttribute(finish, 3));
  beads.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3 * all).fill(0.8), 3);
  beads.frustumCulled = false;
  beads.count = 0;
  w.scene.add(beads);

  const ground = grounds.map((g) => g.inks.map((c) => color(c))),
    dyes = sets.map((s) => color(s[1]));
  const from = new T.Vector3(),
    at = new T.Vector3(),
    way = new T.Vector3(),
    size = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    turned = new T.Quaternion(),
    bright = new T.Color(),
    white = new T.Color(1, 1, 1),
    m = new T.Matrix4();
  // Drops in the crowns: where one fell, when, and which way they went.
  const fell = Array.from({ length: most }, () => ({ at: -9, x: 0, y: 0, ink: null }));
  const waiting = [];
  let next = 0,
    n = 0;
  const put = (p, q, x, y, z, ink) => {
    beads.setMatrixAt(n, m.compose(p, q, size.set(x, y, z)));
    beads.setColorAt(n, ink);
    n++;
  };
  const brush = (ink) => {
    let best,
      near = Infinity;
    for (const b of brushes) {
      const d = (b.ink.r - ink.r) ** 2 + (b.ink.g - ink.g) ** 2 + (b.ink.b - ink.b) ** 2;
      if (d < near) {
        near = d;
        best = b;
      }
    }
    return best;
  };
  // Back, over toward the tray, and back again.
  const swing = (age) => 0.9 * smooth(0, wind, age) * (1 - smooth(wind, flight - 0.04, age));

  // The comb's place along its stroke, lifted where it is over the rim.
  const stroke = (h, t, out) => {
    const { angle } = h.op,
      c = Math.cos(angle),
      s = Math.sin(angle),
      along = mix(-2.2, 2.5, t),
      edge = Math.abs(c) > 0.5 ? 1.7 : 0.94,
      x = clamp(along, -edge - 0.3, edge + 0.3);
    return out.set(x * c, x * s, 0.34 * smooth(0, 0.16, Math.abs(along) - edge));
  };
  // Out of the picture, on the side the stroke starts (-1) or ends (1).
  const away = (h, side, out) => {
    const x = side * Math.cos(h.op.angle),
      y = side * Math.sin(h.op.angle);
    if (Math.abs(x) > 0.7) return out.set(6.8 * x, 6.8 * y, 1.3);
    // Low from the near side, or out to the side: never up across the prints.
    return y < 0 ? out.set(6.8 * x, -6, 1.2) : out.set(x < 0 ? -6.8 : 6.8, 0.2, 1.3);
  };

  return (fraction, shade) => {
    const late = (1 - fraction) / 30;
    // The awl.
    const { tool } = marbler,
      held = smooth(0, 1, tool.held),
      arc = 0.55 * Math.sin(Math.PI * held);
    needle.position.set(tool.x, tool.y, tool.high).sub(rest).multiplyScalar(held).add(rest);
    needle.position.z += arc;
    needle.quaternion.slerpQuaternions(flat, upright, held);
    shade.set(tool.x, tool.y, needle.position.z, held > 0.6 ? 1 : 0);

    for (let i = 0; i < 2; i++) {
      const h = marbler.hands[i],
        mesh = carried[i];
      mesh.visible = !!h.op;
      if (!h.op) continue;
      const { op } = h;
      // Its teeth are set while it is still out of sight. Drawn back, it stays
      // as it is.
      if (laid[i] !== op && !h.back) {
        mesh.rotation.z = op.angle;
        laid[i] = op;
        const pitch = TAU / op.freq,
          phase = op.phase / op.freq;
        const long = Math.abs(Math.sin(op.angle)) * 3.72 + Math.abs(Math.cos(op.angle)) * 2.16;
        boards[i].scale.y = long;
        for (let j = 0; j < 40; j++) {
          // A tooth stands where the ink is pulled furthest: across = -phase.
          const y = pitch * (j - 20) + phase;
          teeth[i].setMatrixAt(j, m.makeTranslation(0, Math.abs(y) < long / 2 - 0.05 ? y : 99, 0.13));
        }
        teeth[i].instanceMatrix.needsUpdate = true;
      }
      if (op.t >= 1) {
        const k = smooth(0, 1, h.went);
        stroke(h, 1, mesh.position).lerp(away(h, 1, from), k);
      } else if (op.t > 0) stroke(h, op.t, mesh.position);
      else {
        const k = smooth(0, 1, h.came);
        away(h, -1, mesh.position).lerp(stroke(h, 0, from), k);
      }
    }

    // Beads in the air.
    n = 0;
    for (const b of brushes) b.group.rotation.x = 0;
    for (const { op, age } of marbler.flights) {
      const t = Math.max(0, age - late),
        eye = op.style > 7,
        ink = eye ? dyes[op.set] : ground[marbler.ink][op.style],
        r = eye ? 0.026 : 0.042,
        { group, tip } = brush(ink);
      group.rotation.x = Math.max(group.rotation.x, swing(t));
      // It leaves the brush at the end of the stroke forward.
      const k = clamp((t - wind) / (flight - wind)),
        lean_ = t < wind ? swing(t) : swing(wind),
        c = Math.cos(lean_),
        s = Math.sin(lean_),
        z = tip.z + 0.05;
      from.set(tip.x, tip.y * c - z * s, tip.y * s + z * c).add(group.position);
      at.set(mix(from.x, op.x, k), mix(from.y, op.y, k), mix(from.z, 0.02, k) + 1.6 * k * (1 - k));
      way.set(op.x - from.x, op.y - from.y, 0.02 - from.z + 1.6 * (1 - 2 * k));
      // Drawn out along its way, the faster the longer.
      const long = k > 0 ? 1 + 0.9 * way.length() : 1,
        grown = r * smooth(0, 0.6 * wind, t);
      // In the air the light goes through it a little: a dark ink is not a stone.
      bright.copy(ink).lerp(white, 0.16);
      put(at, turned.setFromUnitVectors(up, way.normalize()), grown, grown * long, grown, bright);
    }
    // Which of them have landed since the last picture.
    for (const f of waiting)
      if (!marbler.flights.includes(f)) {
        const c = fell[next++ % most];
        c.at = marbler.time - late;
        c.x = f.op.x;
        c.y = f.op.y;
        c.ink = f.op.style > 7 ? dyes[f.op.set] : ground[marbler.ink][f.op.style];
      }
    waiting.length = marbler.flights.length;
    for (let i = 0; i < waiting.length; i++) waiting[i] = marbler.flights[i];
    for (let i = 0; i < most; i++) {
      const c = fell[i],
        age = marbler.time - late - c.at;
      if (age < 0 || age > 0.4) continue;
      for (let j = 0; j < crown; j++) {
        const h = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 437.6) % 1,
          a = (TAU * (j + 0.6 * h)) / crown,
          out = 0.05 + (0.25 + 0.3 * h) * age,
          high = (0.7 + 0.9 * h) * age - 3.6 * age * age,
          r = 0.016 + 0.016 * h;
        if (high < -0.01) continue;
        at.set(c.x + out * Math.cos(a), c.y + out * Math.sin(a), 0.01 + high);
        put(at, turned.identity(), r, r, r, c.ink);
      }
    }
    beads.count = n;
    beads.instanceMatrix.needsUpdate = beads.instanceColor.needsUpdate = true;
  };
}
