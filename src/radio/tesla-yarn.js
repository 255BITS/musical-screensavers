import { clamp, mix } from '../random.js';
import { poses } from './tesla-cat.js';

const sign = (x) => (x < 0 ? -1 : 1);
// From the middle of the cat to the middle of the ball, along the wire: as near
// as the two ever come on their feet. The paw just meets the wool there.
const REACH = 1.68,
  HOME = 0.7;
// The hop over a rolling ball: from how near, how far beyond it, how high.
const TAKE = 2.45,
  SHORT = 2.0,
  BEYOND = 1.4,
  HIGH = 1.35,
  FLIGHT = 0.85;

// The cat and the ball of wool. It bats the ball away; the ball comes back, and
// either the cat hops over it, so that they change sides, or a paw stops it.
export function* yarn(play, seconds) {
  const { cat, wire } = play,
    { ball } = wire;
  let way = play.x > 0 ? -1 : 1;
  yield* play.walk(way * -1.3);
  cat.face = way;
  ball.x = play.x + way * 1.8;
  ball.r = 0.56;
  ball.y = 0;
  play.rate.wound = 0.7;
  play.goal.wound = 1;
  play.goal.close = 0.7;
  play.look = [way, -0.1];
  yield* play.wait(1.5);
  cat.goal = poses.sit;
  const wall = wire.span - 0.85,
    edge = wire.span - 0.5;
  const paw = [0, 0, 0],
    look = [0, -0.15];
  let v = 0,
    lift = 0,
    swat = 9,
    idle = 0,
    hop = null,
    // Whether the next time it comes back the cat lets it run under.
    under = true;
  // It rolls down into the sag of the wire and back.
  const roll = () => {
    const { dt } = play;
    v *= Math.exp(-0.55 * dt);
    v -= 1.2 * ball.x * dt;
    if (Math.abs(ball.x) > wall && v * ball.x > 0) v *= -0.7;
    ball.x += v * dt;
    ball.roll += (v * dt) / ball.r;
  };
  // Where it goes to reach the ball: it keeps to its own side of the sag, so
  // that a ball at its paw has room to roll behind it.
  const home = () => way * Math.max(-edge, Math.min((ball.x - way * REACH) * way, -HOME));
  const tap = (speed) => {
    v = way * speed;
    swat = idle = 0;
    play.spark(ball.x - way * ball.r, play.y + 0.6);
  };
  // Over when the time is up, once the ball has rolled clear of the coils.
  for (let t = 0; t < seconds || hop || (t < seconds + 3 && ball.x * way > 1.2); t += play.dt) {
    const { dt } = play;
    idle += dt;
    swat += dt;
    if (!hop) way = sign(ball.x - play.x);
    const gap = (ball.x - play.x) * way,
      coming = v * way < -0.55,
      beyond = ball.x + way * BEYOND;
    if (!hop && under && coming && gap < TAKE && gap > SHORT && Math.abs(beyond) <= edge) {
      hop = play.leap(beyond, HIGH, FLIGHT);
      cat.paw = null;
      under = false;
      lift = 0;
    }
    if (hop) {
      if (hop.next().done) {
        hop = null;
        way = sign(ball.x - play.x);
        cat.face = way;
        idle = 0;
        swat = 9;
      }
    } else if (gap > REACH + 0.12 && !(under && idle < 2.6) && (home() - play.x) * way > 0.05) {
      cat.goal = poses.walk;
      cat.stiff = 10;
      cat.face = way;
      // It turns round before it goes.
      if (Math.cos(cat.yaw) * way > 0.5) play.x += clamp(home() - play.x, -1.5 * dt, 1.5 * dt);
      lift *= 0.8;
    } else {
      cat.goal = poses.sit;
      cat.stiff = 11;
      cat.face = way;
      lift += (1 - lift) * 0.2;
      if (gap <= REACH + 0.03 && lift > 0.6 && idle > 0.45 && (play.beat || idle > 1.3)) {
        // Hard enough to come back off the far end.
        tap((under ? 2.7 : 2.1) + 0.9 * play.hit);
      }
    }
    roll();
    // The paw stops it: it never goes into the cat.
    if (!hop && (ball.x - play.x) * way < REACH) {
      ball.x = play.x + way * REACH;
      if (v * way < -0.3) {
        v *= -0.6;
        swat = idle = 0;
        under = true;
        wire.ring = 0.5;
        play.spark(ball.x - way * ball.r, play.y + 0.6);
      } else if (v * way < 0) v = 0;
    }
    if (!hop) {
      const s = Math.exp(-7 * swat);
      paw[0] = mix(0.44, 0.72, s);
      paw[1] = mix(0.52 + 0.08 * Math.sin(5 * t), 0.5, s);
      paw[2] = lift;
      cat.paw = paw;
    }
    look[0] = 0.9 * way;
    play.look = look;
    yield;
  }
  // Enough: one last tap, and as it rolls off, a crouch and right into the middle of it.
  way = sign(ball.x - play.x);
  cat.face = way;
  cat.goal = poses.sit;
  cat.paw = [0.72, 0.5, lift];
  tap(1.5);
  // No coming back now: it slows to rest short of the coil.
  const away = () => {
    const { dt } = play;
    const far = (ball.x - play.x) * way > 2.15 || ball.x * way > 1.55;
    v = far ? v * Math.exp(-4 * dt) : way * Math.max(1.3, v * way);
    ball.x += v * dt;
    ball.roll += (v * dt) / ball.r;
  };
  for (let t = 0; t < 1.2 && (ball.x - play.x) * way < 2; t += play.dt) {
    away();
    yield;
  }
  cat.paw = null;
  cat.goal = poses.crouch;
  for (let t = 0; t < 0.5; t += play.dt) {
    away();
    yield;
  }
  yield* play.leap(clamp(ball.x, -1.9, 1.9), 0.95, 0.6);
  play.explode();
  play.goal.close = 0;
  yield* play.wait(0.6);
  play.look = [0, 0];
}
