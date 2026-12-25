import { ShapeUtils, Vector2 } from 'three';
import { Pen } from './umbra-pen.js';
import { dragon } from './umbra-dragon.js';

// The beast is too long for one picture, so the shards do not hang between two
// outlines then. They build the beast itself, small, on a bow over the drum:
// its front half lies across the one lamp and its rear half across the other, as
// on the walls. Every shard keeps its own spot of the body and rides along.
export const SMALL = 0.5; // its length beside that of the pictures
const BEND = 0.9;
const { sqrt, abs, min } = Math;

// Remembers the corners of what is drawn, always as many and in the same order.
class Trace extends Pen {
  constructor() {
    super(1);
    this.spots = [];
    this.faces = [];
    this.learning = true;
  }
  clear() {
    super.clear();
    this.count = 0;
    return this;
  }
  point(p) {
    const at = (this.spots[this.count] ??= [0, 0]);
    [at[0], at[1]] = this.place(p);
    return this.count++;
  }
  face(a, b, c) {
    if (this.learning) this.faces.push([a, b, c, this.stain]);
  }
  card(points) {
    if (!this.ink) return;
    const from = this.count;
    for (const p of points) this.point(p);
    if (!this.learning) return;
    const flat = points.map(([x, y]) => new Vector2(x, y));
    for (const [a, b, c] of ShapeUtils.triangulateShape(flat, [])) this.face(from + a, from + b, from + c);
  }
  triangle(a, b, c) {
    if (this.ink) this.face(this.point(a), this.point(b), this.point(c));
  }
}

export class Ride {
  constructor(shards) {
    const pen = (this.pen = new Trace());
    dragon(pen, { at: 2.2, roar: 1, fire: 1, whole: true });
    pen.learning = false;
    const { faces, spots } = pen,
      nose = 2.2;
    let sum = 0;
    const sums = faces.map(([a, b, c, stain]) => {
      const [p, q, r] = [spots[a], spots[b], spots[c]];
      const area = abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
      // The head is what everybody looks at, and has the finest edges.
      const fine = p[0] > nose - 0.75 ? 2.2 : 1;
      return (sum += stain ? 0.6 * area : area * fine + 0.00012);
    });
    // Evenly over the whole beast, large and small pieces mixed.
    const start = shards[0].rank;
    this.seats = shards.map((shard, i) => {
      const need = ((start + i * 0.6180339887) % 1) * sum;
      let a = 0,
        b = sums.length - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        if (sums[m] > need) b = m;
        else a = m + 1;
      }
      let u = shard.a,
        v = shard.b;
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const [p, q, r] = faces[a];
      return [p, q, r, 1 - u - v, u, v, faces[a][3]];
    });
  }
  // out as from hang(); track gets each shard's place on the long path round
  // the corner.
  sit(shards, pose, out, track) {
    const { pen } = this;
    pen.clear();
    dragon(pen, { ...pose, shift: 0, fire: Math.max(0.05, pose.fire), whole: true });
    const { spots } = pen;
    this.seats.forEach(([a, b, c, u, v, w, flame], i) => {
      const p = spots[a],
        q = spots[b],
        r = spots[c],
        o = 6 * i;
      const s = u * p[0] + v * q[0] + w * r[0],
        y = u * p[1] + v * q[1] + w * r[1],
        h = sqrt(s * s + BEND * BEND);
      const deep = 0.09 * (shards[i].rank - 0.5),
        size = SMALL * (flame ? 0.16 * min(1, 2 * pose.fire) : min(0.045 + 0.4 * shards[i].size, 0.115));
      track[4 * i] = s;
      track[4 * i + 1] = y;
      out[o] = 0.5 * SMALL * (h + s) - 0.32 + deep;
      out[o + 1] = SMALL * y - 0.2;
      out[o + 2] = 0.5 * SMALL * (h - s) - 0.72 + deep;
      out[o + 3] = out[o + 5] = size;
      out[o + 4] = size * shards[i].flat;
    });
    return out;
  }
}

// How far a step in the room leads along the path, at place s of it.
export const rideGLSL = /* glsl */ `
vec2 ridden(vec2 at,vec3 step_){
  float k=at.x/sqrt(at.x*at.x+${(BEND * BEND).toFixed(3)});
  return at+vec2(dot(step_.xz,vec2(1.+k,k-1.))/(1.+k*k),step_.y)/${SMALL.toFixed(3)};
}
`;
