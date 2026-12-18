// Animation and the holiday calendar have separate clocks. Keep normal
// cadence exact. After a missed paint, repay at most a tenth of each
// frame instead of jumping across five simulation steps in one draw.
export function animationClock() {
  let previous;
  let elapsed = 0,
    pending = 0;
  return (now) => {
    if (previous === undefined) previous = now;
    const dt = Math.max(0, now - previous);
    previous = Math.max(now, previous);
    if (dt >= 250) {
      // A wake or a background tab starts from the last visible pose.
      pending = 0;
      elapsed += 1000 / 30;
    } else {
      const step = Math.min(50, dt + Math.min(pending, 0.1 * dt));
      pending = Math.min(100, Math.max(0, pending + dt - step));
      elapsed += step;
    }
    return elapsed / 1000;
  };
}

// A slow driver can accept seconds of queued work before blocking the
// browser. Allow a second draw while the first completes, then poll on
// the next display tick. The zero timeout never waits on the GPU.
export function frameQueue(gl) {
  const queue = [];
  return {
    ready() {
      if (queue.length < 2) return true;
      if (gl.clientWaitSync(queue[0], 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(queue.shift());
      return true;
    },
    submitted() {
      const ticket = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (ticket) queue.push(ticket);
      else while (queue.length) gl.deleteSync(queue.shift());
    },
  };
}

// Keep Canvas simulation on the same 30 Hz grid as the atlas. Calendar
// scenes pause their clocks between visits. During offline replay, sample
// each intervening note at its original place in the shared performance.
export function paperClock(step) {
  let tick = 0;
  return (
    elapsed,
    music,
    now = elapsed,
    replay = typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA && window.testMusic
  ) => {
    const end = Math.floor(elapsed * 30 + 0.0001);
    if (!replay && end > tick + 5) tick = end - 5;
    while (tick < end) {
      const time = ++tick / 30;
      step(1 / 30, replay ? replay(now - elapsed + time) : music, time);
    }
    return Math.max(0, elapsed * 30 - tick);
  };
}
