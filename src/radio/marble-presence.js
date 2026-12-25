// How the iron ball comes and goes, and what a landing on the turntable does.
// From recordings (contact.js): the give of the wire and the rock of the table
// when it lands. Staging: the ball's fall into the wound wire, how that sinks
// under it, the throw out of the picture, the hop of the lamps and how far each
// gives.
const fall = 24, // how fast it falls, units a second each second
  high = 13; // above the middle of the wound wire: out of the picture
export const hung = 1.8, // the leap of the wire in place: how high it would be off the table, and how long
  flight = 1;
const size = 0.86 * 6.7, // of the wire, as it stands on the table
  gravity = (8 * hung) / (flight * flight);

// The ball strikes what holds it: wire and table give under solid iron, and come
// back without bouncing.
export function strike(show, strength) {
  show.jarring -= 2.6 * strength * (show.still ? 0.4 : 1);
}

// away: 0, falling: 1, held in the wound wire: 2, thrown up: 3.
// wound: how far the wire is wound up; calls: whether it is winding up to stay so.
export function carry(show, dt, wound, calls, sprung) {
  const { now } = show;
  // What it struck swings back, whether or not the ball is still there.
  show.jarring += (-150 * now.jar - 17 * show.jarring) * dt;
  now.jar += show.jarring * dt;
  const fling = (strength) => {
    show.state = 3;
    show.speed = Math.sqrt(2 * fall * (high + 5));
    strike(show, -strength);
  };
  if (show.state === 0) {
    if (!calls || wound < 0.7) return;
    show.state = 1;
    show.speed = 0;
    now.lift = show.last.lift = high;
    now.shown = show.last.shown = 1;
  }
  if (show.state === 2) {
    // It hangs in the wire and swings with it.
    now.lift = 0.9 * now.jar;
    if (sprung || wound < 0.8) fling(0.7);
    return;
  }
  show.speed -= fall * dt;
  now.lift += show.speed * dt;
  if (show.state === 1) {
    // What lets go of it before it is there strikes it back up.
    if (wound < 0.4 || sprung) fling(0.3);
    else if (now.lift <= 0) {
      now.lift = 0;
      show.state = 2;
      strike(show, 1.4);
    }
  } else if (now.lift > high && show.speed > 0) {
    show.state = 0;
    now.shown = show.last.shown = 0;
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
  // age: since the stroke; power: how hard. The wire throws out the ball and springs
  // up, and that kicks the table at once: the wire itself never leaves it.
  return (age, power) => {
    const since = age;
    if (since < 0.1) hit = power / 1.3;
    const k = since < 2.5 ? hit : 0;
    jolt.set(0, 0, 0, 0);
    if (!k) return;
    wire.stand(since, body, 0.2, 0.5);
    table.at(since, struck);
    // The wire goes down into itself, springs up past its height and settles.
    const spring = Math.exp(-4.2 * since) * Math.sin(15 * since);
    const deep = k * ((0.7 * body[0]) / (0.47 * size) - 0.26 * spring);
    // Never so deep that the drawing is lost in a heap: firm wire gives so far and no further.
    const give = deep < 0 ? -0.17 * Math.tanh(-deep / 0.17) : deep;
    const rest = 1 - Math.min(1, Math.max(0, (since - 0.9) / 0.5));
    // The table sinks and rocks, the rocking recorded; the lamps jump twice.
    const up = since < 0.5 ? 4.4 * since * (0.5 - since) * 4 : since < 0.8 ? 3.6 * (since - 0.5) * (0.8 - since) * 4 : 0;
    jolt.set(give, k * (0.5 * body[0] - 0.55 * spring), k * rest * (0.16 * struck[3] + 0.11 * spring), 0.45 * k * up);
  };
}
