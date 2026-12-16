// An animation-frame timestamp can be earlier than performance.now() at
// setup. Give the first actual frame time zero. Bound a resume gap to
// five physics ticks so time spent asleep cannot skip an entire scene.
export function animationClock() {
  let previous;
  let elapsed = 0;
  return (now) => {
    if (previous === undefined) previous = now;
    const delta = Math.min(1000 / 6, Math.max(0, now - previous));
    previous = Math.max(now, previous);
    elapsed += delta;
    return elapsed / 1000;
  };
}
