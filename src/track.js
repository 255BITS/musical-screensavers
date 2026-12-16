// The camera samples the display clock, which need not fall exactly on
// a physics tick. Integrate the cruise profile in closed form. At each
// audio tick only the extra pull from the music changes. Sample the
// intervening travel without ever advancing the simulation from a draw.
export function trainMotion(start, duration) {
  const speed = 34.91 / duration;
  const ramp = Math.PI / duration;
  const inertia = 0.29;
  let anchor = start,
    extra = 0,
    velocity = 0,
    pull = 0;

  function coast(dt) {
    return pull * dt + (velocity - pull) * inertia * -Math.expm1(-dt / inertia);
  }

  return {
    update(t, air) {
      const dt = Math.max(0, t - anchor);
      extra += coast(dt);
      velocity += (pull - velocity) * -Math.expm1(-dt / inertia);
      pull = 0.044 * air.level + 0.041 * air.pulse;
      anchor += dt;
    },
    at(t) {
      const age = Math.max(0, t - start);
      const cruise = 0.921 * age + (0.144 / ramp) * (1 - Math.cos(ramp * Math.min(age, duration)));
      return speed * (cruise + extra + coast(Math.max(0, t - anchor)));
    },
  };
}
