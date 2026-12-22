// A scene that is slow to build is written as a generator. It yields where the
// show may go on for a frame. Called as a function it is built in one go.
export function gradual(build) {
  const whole = (...args) => finish(build(...args));
  whole.steps = build;
  return whole;
}
export function finish(work) {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}
// Work for about this many milliseconds. True once everything is done.
export function spend(work, budget) {
  const until = performance.now() + budget;
  do {
    if (work.next().done) return true;
  } while (performance.now() < until);
  return false;
}
