import { clamp, random, smooth, TAU } from './random.js';
import { listen, quiet } from './score.js';
import { sleepCycle } from './drowse.js';

export const gestures = ['yawn', 'wash', 'knead', 'watch', 'bat'];

// Drowse provides the tabby's breathing and wake window. Mischief provides
// the intent and coordinated pose controls. Keep the small expressive
// movements on the same clock as the paws and the point he is watching.
export function tabbyPerformance(nets, seed) {
  const rng = random(seed ^ 0x39298);
  const cycle = sleepCycle(nets.drowse, seed);
  const recent = [];
  let code, action, start, pace, nextEar, twitch, direction, delay, toy;
  function begin(t = 0, length = 36, sound = quiet) {
    cycle.begin(t, length);
    const wake = cycle.pose(t);
    start = wake.start;
    pace = wake.pace;
    const options = gestures.filter((name) => !recent.includes(name));
    // Keep a wider neighborhood than the lighting so a gentle song can
    // still draw playful behavior and a loud one can get a sleepy yawn.
    code = listen(nets.mischief, rng, sound, code, 0.85);
    const intent = 0.54 * code[4] + 0.211 * code[7] - 0.16 * code[9];
    const index = Math.floor(clamp(0.5 + intent, 0, 0.999) * options.length);
    action = options[index];
    // The same Mischief sample casts a visitor. Keep gesture selection,
    // wake time and the next visit's latent draws independent of the prop.
    const guest = 0.71 * code[8] - 0.52 * code[7] - 0.23 * code[11];
    toy = guest < -0.18 ? 0 : guest < 0.19 ? 1 : 2;
    recent.unshift(action);
    recent.length = Math.min(2, recent.length);
    nextEar = t + 1.22;
    twitch = -100;
    delay = 0;
    direction = Math.sign(code[5]);
  }

  function step(t, air) {
    if (!code) begin();
    if (!air.accent.fresh) return;
    // A nearby musical accent can wake him a little early. An isolated
    // note during the rest of a nap gets just one ear or a tail response.
    const until = start - t;
    if (until > 0 && until < 0.89 && !delay) delay = until * 0.85;
    if (t > nextEar && (until > 1.1 || until < -8)) {
      twitch = t;
      direction = Math.sign(air.accent.code[10]);
      nextEar = t + 4.17 + 1.79 * air.accent.code[6];
    }
  }
  function pose(t) {
    if (!code) begin();
    const u = (t + delay - start) / pace;
    const arc = (a, b, c, d) => smooth(a, b, u) * (1 - smooth(c, d, u));
    const p = cycle.pose(t + delay);
    if (delay) p.focus = cycle.pose(t).focus;
    const awake = arc(0.47, 1.67, 5.36, 6.83);
    const active = arc(1.31, 1.99, 4.92, 5.64);
    const speed = 1 + 0.21 * code[10];
    const tilt = code[8];
    const ears = Math.max(0, t - twitch);
    const startle = Math.sin(11.58 * ears) * Math.exp(-4.96 * ears);
    const wave = Math.sin((u - 1.78) * (1.65 + 0.42 * code[9]) + 0.42 * code[5]);
    p.action = action;
    p.wake = start - delay;
    p.toy = toy;
    p.flap = u * (6.87 + 1.61 * code[7]) + 0.673 * code[11];
    p.tail = 0.12 * startle + awake * (0.043 + 0.046 * code[11]) * Math.sin(u * speed * 5.32);
    p.ear += 0.87 * direction * startle;
    p.knead = p.rub = p.reach = p.pitch = p.mote = p.follow = 0;
    p.breath = 0.927 + 0.147 * code[11];
    if (action === 'yawn') return p;

    p.jaw = p.spread = p.lick = p.height = 0;
    p.up = awake * (0.91 + 0.188 * code[6]);
    p.roll = awake * (0.28 * code[8] + 0.55 * wave);
    p.turn = awake * (0.69 * code[5] + 0.41 * wave);
    p.eyes = awake * (1 - arc(1.64, 1.77, 1.81, 1.94) - arc(4.51, 4.644, 4.68, 4.89));
    p.ear += 0.28 * active * Math.sin(u * (5.84 + code[9]));
    p.paw = active * (0.631 + code[7] * 0.21);
    const rhythm = (u - 1.74) * TAU * speed;
    if (action === 'knead') {
      p.knead = Math.sin(rhythm) * active * (0.88 + 0.12 * code[7]);
      p.up *= 0.671;
      p.eyes *= 1 - 0.94 * active;
      p.pitch = 0.13 * active;
      p.nod += 0.651 * active * Math.cos(rhythm * 2);
      p.roll += 0.823 * p.knead;
    } else if (action === 'wash') {
      const lick = Math.max(0, Math.sin(rhythm * 1.215));
      p.rub = active * (0.925 + 0.075 * Math.cos(rhythm * 1.215));
      p.pitch = active * (0.193 + 0.16 * lick);
      p.turn = -0.39 * awake;
      p.eyes *= 1 - 0.937 * active;
      p.lick = active * lick;
      p.nod += lick * active;
      p.roll = active * (-0.79 + 0.31 * wave);
    } else {
      // A small light passes his nose. When batted, it rises
      // from the moving paw at contact and spins out of reach.
      const bat = action === 'bat';
      const strike = 2.86 + 0.614 * code[9];
      const tap = bat ? arc(strike - 0.43, strike, strike + 0.061, strike + 0.616) : 0;
      const bounce = bat ? arc(strike, strike + 0.615, strike + 1.06, 5.62) : 0;
      const track = wave * (0.79 + 0.18 * tilt);
      p.mote = arc(0.482, 1.73, 4.91, 6.117);
      p.reach = tap * (0.932 + 0.086 * code[7]);
      p.follow = active * track;
      p.turn = active * (1.49 * track - 0.65 * tap);
      p.roll = active * (1.63 * tilt - 1.42 * wave);
      p.pitch = (-0.21 * bounce + 0.16 * tap - 0.125 * wave) * awake;
      p.eyes = awake * (1 - 0.31 * tap);
      p.up += 0.095 * bounce;
      p.moteX = -0.548 + 0.53 * track * (1 - tap) - 0.411 * tap;
      p.moteY = 0.768 + 0.13 * wave * (1 - tap) - 0.368 * tap + 0.51 * bounce;
      p.moteZ = 0.869 - 0.25 * tap + 0.129 * Math.cos(u * speed * 2.27) * (1 - tap);
    }
    return p;
  }
  return { begin, pose, step };
}

// Reuse three trained outlines in the hearth close-up. Evaluate a fixed
// subset once, outside the gesture. The snow and fire networks keep
// moving the individual lights as the tabby watches them.
export function visitorFields(nets, count) {
  const fields = {};
  for (const key of ['crystal', 'star', 'butterfly']) {
    const net = nets[key],
      dots = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const k = (i * 673) % net.count;
      net.run(net.prior, k * net.latent, dots, 2 * i);
    }
    fields[key] = [dots, 2];
  }
  return fields;
}
