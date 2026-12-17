// The camera samples the display clock, which need not fall exactly on
// a physics tick. Integrate the cruise profile in closed form. At each
// audio tick only the extra pull from the music changes. Sample the
// intervening travel without ever advancing the simulation from a draw.
export function trainMotion(start, duration, pace = 0) {
  // A loaded mail train eases into its run. Integrate a signed, zero-net
  // variation so all consists clear the same stretch of bridge on time.
  const speed = 34.91 / duration;
  const sway = Math.max(-1, Math.min(1, pace)) * 0.034;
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
      const phase = ramp * Math.min(age, duration);
      const cruise =
        0.921 * age + (0.144 / ramp) * (1 - Math.cos(phase)) + (sway / (2 * ramp)) * Math.sin(phase) ** 2;
      return speed * (cruise + extra + coast(Math.max(0, t - anchor)));
    },
  };
}
