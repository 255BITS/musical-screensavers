// A trick may linger where a large picture rushes past the lens. `linger` is a
// list of [q, how wide, how much slower]. The trick keeps its pace elsewhere and
// takes that much longer in all.
const steps = 400;
export function paced(trick) {
  if (!trick.linger) return trick;
  const slow = (q) => trick.linger.reduce((sum, [at, wide, much]) => sum + much * Math.exp(-(((q - at) / wide) ** 2)), 1);
  // The time that has passed at each q, and from it q at each time.
  const spent = [0];
  for (let i = 1; i <= steps; i++) spent.push(spent[i - 1] + slow((i - 0.5) / steps) / steps);
  const whole = spent[steps];
  const pace = (time) => {
    const t = Math.max(0, Math.min(1, time)) * whole;
    let low = 0,
      high = steps;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (spent[middle] <= t) low = middle;
      else high = middle;
    }
    return Math.min(1, (low + (t - spent[low]) / (spent[low + 1] - spent[low])) / steps);
  };
  return { ...trick, seconds: trick.seconds * whole, pace };
}
