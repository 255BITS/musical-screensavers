// The mechanics of a pop-up book. Every piece of paper is a stiff panel, and
// every panel is where the hinges under it put it. A page has one angle, all of
// the rest is trigonometry: nothing here can rise unless its page opens.
const { sin, cos, acos, atan2, hypot, max, min, sqrt, sign } = Math;
const rad = Math.PI / 180;

const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const blend = (a, x, b, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const k = 1 / (hypot(...a) || 1);
  return [a[0] * k, a[1] * k, a[2] * k];
};
const minus = (a) => [-a[0], -a[1], -a[2]];

// A hinge: point o, axis g, the direction u halfway between its two sides, s to
// the right of both, and half the angle it is open.
export const hinge = () => ({ o: [0, 0, 0], g: [0, 0, 1], u: [0, 1, 0], s: [1, 0, 0], half: Math.PI / 2 });

// Set the hinge of a spread from the angles of its two pages, 0 = lying right.
export function openPages(h, right, left, drop = 0) {
  const m = (left + right) / 2;
  h.half = (left - right) / 2;
  h.u = [cos(m), sin(m), 0];
  h.s = [sin(m), -cos(m), 0];
  // Pages on top of a block that opens with them meet above its spine.
  h.o = [h.u[0] * drop, h.u[1] * drop, 0];
}

const SIZE = 14;

export class Rig {
  constructor(act) {
    this.count = 0;
    this.pose = new Float64Array(0);
    this.squash = 1;
    this.act = act;
  }
  // Joints made after this belong to `group` and are solved together.
  group(name) {
    this.joints = (this.groups ??= {})[name] ??= [];
    return this;
  }
  panel() {
    const id = this.count++;
    if (this.pose.length < this.count * SIZE) {
      const more = new Float64Array(2 * this.count * SIZE + 256 * SIZE);
      more.set(this.pose);
      this.pose = more;
    }
    this.set(id, [1, 0, 0], [0, 1, 0], [0, 0, 0]);
    return id;
  }
  set(id, x, y, o, sx = 1, sy = 1, glow = 1, z = cross(x, y)) {
    const p = this.pose,
      k = id * SIZE;
    for (let i = 0; i < 3; i++) {
      p[k + i] = x[i] * sx;
      p[k + 3 + i] = y[i] * sy;
      p[k + 6 + i] = z[i];
      p[k + 9 + i] = o[i];
    }
    p[k + 12] = this.squash;
    p[k + 13] = glow;
  }
  frame(id) {
    const p = this.pose,
      k = id * SIZE,
      at = (i) => [p[k + i], p[k + i + 1], p[k + i + 2]];
    return { x: at(0), y: at(3), z: at(6), o: at(9) };
  }
  // Where a point drawn on a panel is now.
  point(id, x, y, lift = 0) {
    const f = this.frame(id);
    return add(add(add(f.o, f.x, x), f.y, y), f.z, lift * this.squash);
  }
  joint(solve) {
    this.joints.push(solve);
    solve();
  }
  solve(name) {
    for (const solve of this.groups[name]) solve();
  }
  // Rows of four texels for the vertex shader.
  write(out, from) {
    const p = this.pose;
    for (let i = 0; i < this.count; i++) {
      const k = i * SIZE,
        o = from + i * 16;
      for (let j = 0; j < 4; j++) for (let n = 0; n < 3; n++) out[o + 4 * j + n] = p[k + 3 * j + n];
      out[o + 3] = p[k + 12];
      out[o + 7] = p[k + 13];
    }
  }

  // The two pages. Drawn flat: x to the right of the gutter, y away from us.
  pages(h, lift = 0) {
    const sheet = { left: this.panel(), right: this.panel(), hinge: h, cot: null };
    this.joint(() => {
      const r = blend(h.u, cos(h.half), h.s, sin(h.half)),
        l = blend(h.u, cos(h.half), h.s, -sin(h.half));
      for (const [id, x] of [
        [sheet.right, r],
        [sheet.left, minus(l)],
      ]) {
        const y = minus(h.g);
        this.set(id, x, y, add(h.o, cross(x, y), lift));
      }
    });
    return sheet;
  }
  // A V-fold. It is glued along two lines that leave the hinge at the angle
  // `alpha`; the crease between its wings then has one possible direction. With
  // the hinge wide open that is `lean` from the axis. `lean` may be a function:
  // a pull tab that slides the glued edge.
  fold(on, { at = 0, alpha = 105, lean = 90, outer = false }) {
    const h = outer ? on.outer : (on.hinge ?? on),
      A = cos(alpha * rad),
      S = sin(alpha * rad),
      side = alpha <= 90 ? 1 : -1,
      flat = cos(h.half);
    const sheet = { left: this.panel(), right: this.panel(), hinge: hinge(), outer: hinge() };
    this.joint(() => {
      const open = (typeof lean === 'function' ? lean(this.act) : lean) * rad;
      const beta = A * cos(open) + S * flat * sin(open);
      const B = S * cos(h.half),
        gamma = atan2(B, A) + side * acos(max(-1, min(1, beta / hypot(A, B))));
      const c = blend(h.g, cos(gamma), h.u, sin(gamma)),
        p = blend(h.g, -sin(gamma), h.u, cos(gamma)),
        o = add(h.o, h.g, at);
      const wings = [1, -1].map((k) => {
        const page = blend(h.u, cos(h.half), h.s, k * sin(h.half)),
          glue = blend(h.g, A, page, S);
        return unit(add(glue, c, -dot(glue, c)));
      });
      this.set(sheet.right, wings[0], c, o);
      this.set(sheet.left, minus(wings[1]), c, o);
      const half = acos(max(-1, min(1, dot(wings[0], p))));
      Object.assign(sheet.hinge, { o, g: c, u: p, s: h.s, half });
      Object.assign(sheet.outer, { o, g: minus(c), u: minus(p), s: h.s, half: Math.PI - half });
      sheet.cot = beta / sqrt(max(1e-6, 1 - beta * beta));
    });
    return sheet;
  }
  // Four walls across the gutter, glued to both pages `half` from it. The front
  // and the back are creased in the middle and fold outward as the book shuts.
  box(on, { half, near, far, height, roof }) {
    const h = on.hinge ?? on;
    const ids = Object.fromEntries(
      ['frontL', 'frontR', 'wallL', 'wallR', 'backL', 'backR', 'roofL', 'roofR'].map((k) => [
        k,
        this.panel(),
      ]),
    );
    this.joint(() => {
      const { g, u, s } = h,
        c = half * cos(h.half),
        w = half * sin(h.half);
      const base = add(h.o, u, c);
      const right = blend(s, w / half, g, -c / half),
        left = blend(s, w / half, g, c / half);
      const front = add(base, g, near + c),
        back = add(base, g, far - c);
      this.set(ids.frontR, right, u, front);
      this.set(ids.frontL, left, u, front);
      this.set(ids.backR, minus(blend(s, w / half, g, c / half)), u, back);
      this.set(ids.backL, minus(blend(s, w / half, g, -c / half)), u, back);
      this.set(ids.wallR, minus(g), u, add(add(base, g, near), s, w));
      this.set(ids.wallL, g, u, add(add(base, g, far), s, -w));
      if (!roof) return;
      const rise = sqrt(max(0, roof * roof - w * w)),
        top = add(base, u, height);
      this.set(ids.roofR, minus(g), blend(s, -w / roof, u, rise / roof), add(add(top, g, near), s, w));
      this.set(ids.roofL, g, blend(s, w / roof, u, rise / roof), add(add(top, g, far), s, -w));
    });
    return { ...ids, front: { left: ids.frontL, right: ids.frontR, cot: 0 }, deep: near - far, half, height };
  }
  // A piece that stands on one page and is pulled up by a strap as that opens.
  flap(pages, { x, y, turn = 0, stand = 90, down = false }) {
    const id = this.panel(),
      h = pages.hinge;
    this.joint(() => {
      const page = this.frame(x < 0 ? pages.left : pages.right);
      const open = min(1, h.half / (Math.PI / 2)),
        up = (down ? 180 - (180 - stand) * open : stand * open) * rad;
      const a = turn * rad,
        along = blend(page.x, cos(a), page.y, sin(a)),
        away = blend(page.x, -sin(a), page.y, cos(a));
      this.set(id, along, blend(away, cos(up), page.z, sin(up)), add(add(page.o, page.x, x), page.y, y));
    });
    return id;
  }
  // A piece pinned to another by a brass fastener, or sliding in a slot.
  // move(act) gives any of { a, x, y, sx, sy, lift, glow }.
  pin(parent, x, y, lift, move) {
    const id = this.panel();
    const rest = {};
    this.joint(() => {
      const m = move?.(this.act) ?? rest,
        f = this.frame(parent),
        a = m.a ?? 0;
      const flat = (v) => unit(v);
      const px = flat(f.x),
        py = flat(f.y);
      const o = add(
        add(add(f.o, f.x, x + (m.x ?? 0)), f.y, y + (m.y ?? 0)),
        f.z,
        (lift + (m.lift ?? 0)) * this.squash,
      );
      const k = hypot(...f.x),
        q = hypot(...f.y);
      this.set(
        id,
        blend(px, cos(a), py, sin(a)),
        blend(px, -sin(a), py, cos(a)),
        o,
        k * (m.sx ?? 1),
        q * (m.sy ?? 1),
        m.glow ?? 1,
        f.z,
      );
    });
    return id;
  }
  // A piece that rides along a folded sheet, across its crease.
  ride(sheet, y, lift, move) {
    const id = this.panel();
    this.joint(() => {
      const m = move(this.act);
      const l = this.frame(sheet.left),
        r = this.frame(sheet.right);
      const k = max(0, min(1, 0.5 + m.x / 0.7)),
        f = m.x < 0 ? l : r;
      const x = unit(blend(l.x, 1 - k, r.x, k)),
        z = unit(blend(l.z, 1 - k, r.z, k));
      const o = add(add(add(f.o, f.x, m.x), f.y, y + (m.y ?? 0)), z, lift * this.squash);
      const side = cross(z, x),
        a = m.a ?? 0;
      this.set(
        id,
        blend(x, cos(a), side, sin(a)),
        blend(x, -sin(a), side, cos(a)),
        o,
        m.sx ?? 1,
        1,
        m.glow ?? 1,
        z,
      );
    });
    return id;
  }
  // Something no hinge holds: move(act) gives its place and its axes.
  loose(move) {
    const id = this.panel();
    this.joint(() => {
      const { x, y, o } = move(this.act);
      this.set(id, x, y, o);
    });
    return id;
  }
}
export { add, blend, unit, cross, sign };
