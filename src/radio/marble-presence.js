// How the ball of light comes and goes, and what a landing on the turntable
// does. From recordings (contact.js): the give of the wire and the rock of the
// table when it lands. Staging: the fall, the bounces on a nose and the give
// under them, the ride on the spring, the flight out of the picture, the hop of
// the lamps and how far each gives.
const fall = 20, // how fast the light falls, units a second each second
  high = 12, // above the nose it falls from: out of the picture
  away = 27, // and is flicked to, out even of the widest
  bounces = [1.7, 0.45]; // how high it comes up again, and again
export const hung = 1.8, // the leap off the table: highest, and how long
  flight = 1;
const size = 0.86 * 6.7, // of the wire, as it stands on the table
  gravity = (8 * hung) / (flight * flight);
const hops = bounces.map((h) => 2 * Math.sqrt((2 * h) / fall));

// The ball strikes what holds it: the wire and the table give and swing back,
// whoever has it ducks, and the light is pressed flat for an instant.
export function strike(show, strength) {
  const k = show.still ? 0.4 : 1;
  show.jarring -= 2.4 * strength * k;
  show.push[show.holder] -= 14 * strength * k;
  show.struck = 0;
  show.blow = strength * k;
}

// away: 0, falling: 1, on a nose or the spring: 2, flicked up: 3.
// sprung: the spring has just let go. perch: how much of a spring it is.
export function carry(show, dt, on, sprung, perch) {
  const { now, last } = show;
  // What it struck swings back, whether or not the ball is still there.
  show.jarring += (-196 * now.jar - 7 * show.jarring) * dt;
  now.jar += show.jarring * dt;
  show.struck += dt;
  const x = 18 * show.struck;
  now.squash = x < 12 ? 0.2 * show.blow * x * Math.exp(1 - x) : 0;
  if (show.state !== 3) now.perch = perch;
  if (show.state === 0) {
    if (!on) return;
    show.state = 1;
    show.fell = 0;
    show.top = high;
    now.shown = last.shown = 1;
    last.lift = high;
    last.perch = perch;
  }
  show.fell += dt;
  const t = show.fell;
  const flick = (reach) => {
    show.state = 3;
    show.fell = 0;
    show.liftFrom = now.lift;
    show.up = Math.sqrt(2 * fall * reach);
  };
  now.ball = 0;
  if (show.state === 1) {
    now.lift = show.top - 0.5 * fall * t * t;
    if (now.lift <= 0) {
      now.lift = 0;
      show.state = 2;
      show.fell = 0;
      show.hopped = 0;
      show.held = 0;
      strike(show, 1);
    }
  } else if (show.state === 2) {
    // Two bounces, each lower, and it lies still.
    let since = t,
      i = 0;
    while (i < hops.length && since >= hops[i]) since -= hops[i++];
    now.lift = i < hops.length ? 0.5 * fall * since * (hops[i] - since) * (show.still ? 0.4 : 1) : 0;
    if (i > show.hopped) {
      show.hopped = i;
      strike(show, 0.45 / i);
    }
    now.ball = i < hops.length ? 0 : 1;
    if (!now.ball) show.held = 0;
    // The spring lets go under it and throws it out of the top of the picture,
    // and it comes down again on whatever the wire has become. Before the table
    // turns or anyone walks, whoever has it tosses it out for good.
    if (sprung && now.perch > 0.3) {
      if (on) {
        show.state = 1;
        show.top = now.lift + high;
        show.fell = -Math.sqrt((2 * high) / fall);
      } else flick(away);
      strike(show, 0.6);
    } else if (!on && show.flight >= 1) {
      flick(away);
      strike(show, 0.5);
    }
  } else {
    now.lift = show.liftFrom + show.up * t - 0.5 * fall * t * t;
    if (t >= show.up / fall) {
      show.state = 0;
      now.shown = last.shown = 0;
    }
  }
}

export function landing(w, touch) {
  const g = gravity;
  const wire = touch.land('wire', { speed: Math.sqrt((2 * hung) / size), size, g });
  const table = touch.knock('table', { vn: 1.2, vt: 0, tilt: 0.02, spin: 0, size: 2, g });
  const body = new Float64Array(4),
    struck = new Float64Array(6);
  let hit = 0;
  const jolt = w.uniforms.jolt.value;
  // age: since the stroke; power: how high they were thrown.
  return (age, power) => {
    const since = age - flight;
    if (since < 0) hit = power / 1.3;
    const k = since >= 0 && since < 2.5 ? hit : 0;
    jolt.set(0, 0, 0, 0);
    if (!k) return;
    wire.stand(since, body, 0.2, 0.5);
    table.at(since, struck);
    // The wire goes down into itself, springs up past its height and settles.
    const spring = Math.exp(-4.2 * since) * Math.sin(15 * since);
    const deep = k * ((0.7 * body[0]) / (0.47 * size) - 0.26 * spring);
    // Never so deep that the animal is lost in a heap: firm wire gives so far and no further.
    const give = deep < 0 ? -0.17 * Math.tanh(-deep / 0.17) : deep;
    const rest = 1 - Math.min(1, Math.max(0, (since - 0.9) / 0.5));
    // The table sinks and rocks, the rocking recorded; the lamps jump twice.
    const up = since < 0.5 ? 4.4 * since * (0.5 - since) * 4 : since < 0.8 ? 3.6 * (since - 0.5) * (0.8 - since) * 4 : 0;
    jolt.set(give, k * (0.5 * body[0] - 0.55 * spring), k * rest * (0.16 * struck[3] + 0.11 * spring), 1.1 * k * up);
  };
}
