import * as T from 'three';
import { smooth } from '../../random.js';
import { Contact, unseen } from '../contact.js';

// The blow of the great tower, and what becomes of the line afterwards. The
// tower springs off the wood about its foot, and one jolt travels out through
// the table: lying dominoes rock off what they lean on, the cup and the
// metronome tip from one edge to the other. Every time course of a bounce or
// rock is a recorded knock of a box (contact.js); what moves, how far and when
// the jolt gets there are staging. Nothing here lifts the fallen line: it is
// stood up only while the camera is off it.
export class Strike {
  constructor({ models, seed, run, still }) {
    this.run = run;
    this.at = new T.Vector3();
    this.touch = new Contact(models, seed);
    this.touch.calm = still;
    // Heavy things on wood: the recorded knock, quick.
    this.seat = this.touch.knock('jolt', {
      vn: 1.2,
      vt: 0,
      tilt: 0.05,
      spin: 0,
      size: 1,
      g: 9,
      slow: 0.5,
    });
    this.o = new Float64Array(6);
    // The first bounce of the recording: its height and how long it takes.
    this.peak = this.back = 0;
    for (let i = 1; i <= 48; i++) {
      const age = (i / 48) * this.seat.duration,
        y = this.seat.at(age, this.o)[2];
      if (y > this.peak) this.peak = y;
      else if (!this.back && this.peak > 0 && y < 0.25 * this.peak) this.back = age;
    }
    this.back ||= this.seat.duration;
    this.scale = still ? 1 / 3 : 1;
    this.tower = run.find((d) => d.tower);
  }
  // Height above rest, in sizes, from nothing.
  hop(e, age) {
    if (age <= 0 || age >= e.duration) return 0;
    e.at(age, this.o);
    return Math.max(0, this.o[2]) * smooth(0, 0.05, age);
  }
  // One bounce, 0 to 1 and back, so many seconds long.
  bounce(age, long) {
    const k = age / long;
    if (!(k > 0 && k < 1)) return 0;
    const y = this.seat.at(k * this.back, this.o)[2] / this.peak;
    return Math.max(0, y) * smooth(0, 0.2, k) * (1 - smooth(0.75, 1, k));
  }
  // How far a domino is off its rest, so many seconds after the blow.
  rattle(d, hit) {
    if (hit > 2 || d.angle < 0.1) return 0;
    if (d.tower) return this.scale * (0.062 * this.bounce(hit, 0.14) + 0.02 * this.bounce(hit - 0.15, 0.09));
    const far = Math.hypot(d.x - this.tower.x, d.z + 40),
      t = hit - far / 140,
      a = (0.55 * Math.exp(-far / 90)) / Math.sqrt(d.size);
    return this.scale * a * (this.bounce(t, 0.2) + 0.45 * this.bounce(t - 0.22, 0.16));
  }
  tip(t) {
    return this.bounce(t, 0.26) - 0.6 * this.bounce(t - 0.26, 0.24) + 0.3 * this.bounce(t - 0.5, 0.2);
  }
  // Cup, metronome, piano keys, and the age of the blow.
  shake(hit, out) {
    const a = this.scale;
    out.set(
      0.14 * a * this.tip(hit - 0.3),
      0.06 * a * this.tip(hit - 0.42),
      a * this.bounce(hit - 0.22, 0.2),
      hit,
    );
  }
  // Time for the camera to leave the fallen line: once the blow is over, or at
  // once if a great moment wants it standing.
  away(game) {
    return !!game.fallen && (game.slammed > 1.8 || !!game.wait);
  }
  // Whether every domino of the line, standing or lying, is out of the picture.
  hidden(camera) {
    for (const d of this.run)
      if (!unseen(camera, this.at.set(d.x, d.y + d.h / 4, d.z), d.h + 1)) return false;
    return true;
  }
}
