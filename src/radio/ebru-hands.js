import * as T from 'three';
import { TAU, clamp, mix, smooth } from '../random.js';
import { color } from '../world.js';
import { flight, wind } from './ebru.js';
import { grounds, sets } from './ebru-inks.js';
import { arms, size as big } from './ebru-arms.js';
import { slings } from './ebru-cords.js';
import { beads as thrown } from './ebru-splash.js';

// What the unseen marbler holds, shown: nothing is switched on over the tray.
// Two awls are held by the arms of a clockwork (ebru-arms.js) and go where
// ebru-awls.js wants them. Each comb hangs from the loft on two cords, is carried in from outside the
// picture, drawn through, and carried on out of it. Ink is flicked in beads from the brushes
// behind the tray, each from the brush whose jar is nearest its colour, and every
// ring opens where one lands, with a few drops thrown up that fall back.
const crown = 5,
  most = 16,
  all = most * (1 + crown);
// The way the awl leans in the hand (ebru-room.js).
const lean = new T.Vector3(0.42, -0.3, 0.86).normalize();

export function hands(w, marbler, { needle, comb, board, pins, brushes }) {
  // The second awl is a copy of the first, for the left arm.
  const left = needle.clone(true);
  w.scene.add(left);
  const awls = [needle, left];
  for (const mesh of awls) mesh.scale.setScalar(big);
  const hold = arms(w),
    way_ = new T.Vector3();
  // While a title is written, the nearer awl goes after the pen that writes it, no
  // faster than a hand.
  const pen = { who: -1, at: new T.Vector3(), t: 0 };
  const point = [0, 0, 0];
  // The second comb, a copy of the first.
  const other = comb.clone(true);
  w.scene.add(other);
  const teeth = [pins, other.children.find((o) => o.isInstancedMesh)],
    boards = [board, other.children.find((o) => !o.isInstancedMesh)];
  const carried = [comb, other],
    laid = [null, null],
    sling = slings(w, carried);
  comb.visible = other.visible = false;

  const beads = thrown(w, all);

  const ground = grounds.map((g) => g.inks.map((c) => color(c))),
    dyes = sets.map((s) => color(s[1]));
  const from = new T.Vector3(),
    at = new T.Vector3(),
    way = new T.Vector3(),
    size = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    turned = new T.Quaternion(),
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
    // Over the arms, that wait beside the tray.
    return out.set(x * c, x * s, 0.8 * smooth(0, 0.3, Math.abs(along) - edge));
  };
  // Out of the picture, on the side the stroke starts (-1) or ends (1).
  const away = (h, side, out) => {
    const x = side * Math.cos(h.op.angle),
      y = side * Math.sin(h.op.angle);
    if (Math.abs(x) > 0.7) return out.set(6.8 * x, 6.8 * y, 1.3);
    // Low from the near side, or out to the side: never up across the prints.
    return y < 0 ? out.set(6.8 * x, -6, 1.2) : out.set(x < 0 ? -6.8 : 6.8, 0.2, 1.3);
  };

  return (fraction, shades, leans, stylus) => {
    const late = (1 - fraction) / 30,
      gone = clamp(w.time - pen.t, 0, 0.1);
    pen.t = w.time;
    const writes = !!stylus?.visible;
    if (writes) stylus.visible = false;
    awls.forEach((mesh, i) => {
      let held = marbler.awls.place(marbler.awls.both[i], late * (marbler.calm ? 0.6 : 1), point);
      mesh.position.set(...point);
      const near = stylus && stylus.position.x > 0 ? 0 : 1,
        busy = marbler.awls.both[near].state === 'work';
      if (writes && pen.who < 0 && (i === near ? !busy : busy && marbler.awls.both[i].state !== 'work')) {
        pen.who = i;
        pen.at.copy(mesh.position);
      }
      if (pen.who === i) {
        const goal = writes ? stylus.position : mesh.position,
          flat = Math.hypot(goal.x - pen.at.x, goal.y - pen.at.y),
          // Over the rim, and from letter to letter, it is lifted.
          high = goal.z + 0.32 * smooth(0.02, 0.5, flat);
        from.set(goal.x, goal.y, high).sub(pen.at);
        const step = from.length(),
          most_ = 7 * gone;
        pen.at.addScaledVector(from, step > most_ ? most_ / step : 1);
        if (!writes && step < 0.01) pen.who = -1;
        else mesh.position.copy(pen.at);
        held = smooth(1.1, 0.95, Math.abs(pen.at.y));
      }
      hold(i, mesh.position, way_);
      mesh.quaternion.setFromUnitVectors(lean, way_);
      leans[i].set(way_.x + 0.49 * way_.z, way_.y - 0.35 * way_.z).normalize();
      // How dark its shadow is on the ink.
      shades[i].set(mesh.position.x, mesh.position.y, Math.max(0, mesh.position.z), smooth(0.35, 0.8, held));
    });

    // No new stroke is begun while one of them is away writing.
    marbler.signing = pen.who >= 0;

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
        sling(i, long);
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
        r = eye ? 0.014 : 0.018,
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
      const long = k > 0 ? 1 + 0.75 * way.length() : 1,
        grown = r * smooth(0, 0.6 * wind, t);
            put(at, turned.setFromUnitVectors(up, way.normalize()), grown, grown * long, grown, ink);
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
          r = 0.008 + 0.01 * h;
        if (high < -0.01) continue;
        at.set(c.x + out * Math.cos(a), c.y + out * Math.sin(a), 0.01 + high);
        put(at, turned.identity(), r, r, r, c.ink);
      }
    }
    beads.count = n;
    beads.instanceMatrix.needsUpdate = beads.instanceColor.needsUpdate = true;
  };
}
