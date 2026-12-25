import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { horizon } from './foresight.js';

export const perTurn = 128,
  turns = 4,
  pitch = 0.235;
const samples = perTurn * turns;
export const outer = 5.08,
  inner = 3.24;
// Where the arm stands, how long it is, and how far out it can swing.
export const pivot = [7, -2.6],
  reach = 6.4;
const away = Math.hypot(...pivot),
  home = Math.atan2(-pivot[1], -pivot[0]),
  parked = 1.05;
const swingAt = (r) => Math.acos((away * away + reach * reach - r * r) / (2 * away * reach));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// The scenes of the rare event, in seconds from its start.
export const acts = { rise: 2.5, hold: 18, fall: 4.5 };
const over = [3.1, 8.3],
  landing = 10.4;

// The rings are a record. What the music does at this instant is written into
// them under the needle and carried away with the disc, so the last four turns
// can be read as grooves. Samples are kept by angle and not by time: the disc
// may change its speed.
export function recording(w, still) {
  const { rng } = w;
  const cells = new Uint8Array(samples * 4);
  const texture = new T.DataTexture(cells, samples, 1);
  texture.wrapS = T.RepeatWrapping;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const u = Object.assign(w.uniforms, {
    groove: uniform(texture),
    // angle, radius, height above the disc, turns of the disc so far
    needle: uniform(new T.Vector4()),
    // which side is up, how far it is turned over, how much of the song
    // stands, and how far every groove sounds at once
    disc: uniform(new T.Vector4(0, 0, 1, 0)),
    // Rings of light that run out over the disc: x, z, age, strength.
    waves: uniform(Array.from({ length: 4 }, () => new T.Vector4(0, 0, 9, 0))),
    // Getting ready: how far the ice is drawn together, onto which radius,
    // how far the wave has run from there (below zero: none), how strong.
    cue: uniform(new T.Vector4(0, 3.9, -1, 0)),
    grip: uniform(0.7), // the part of the way that the ice goes when all of it is drawn
    echo: uniform(0), // a second wave follows
  });
  const { dispose } = w;
  w.dispose = () => {
    texture.dispose();
    dispose?.call(w);
  };
  // The minute opens as the needle comes down.
  const now = {
    radius: outer - 0.25 * rng(),
    swing: 0.1,
    lift: 1,
    turned: turns,
    flip: 0,
    crown: 0,
    song: 1,
  };
  let side = 0,
    spin = 0.5,
    at = turns * perTurn,
    top = 0.3,
    age = 0,
    back = -1,
    next = 0,
    since = 0,
    bed = 0,
    pressed = 0,
    rung = [0, 0, 0],
    down = false,
    turnedOver = false;
  const last = { ...now };
  const show = {};
  const strike = (strength) => {
    const { x, y } = show;
    u.waves.value[next].set(y * Math.cos(x), y * Math.sin(x), 0, strength);
    next = (next + 1) % 4;
    since = 0;
  };
  const place = (s) => {
    const angle = home - mix(swingAt(s.radius), parked, s.swing);
    const x = pivot[0] + reach * Math.cos(angle),
      z = pivot[1] + reach * Math.sin(angle);
    show.angle = angle;
    show.x = Math.atan2(z, x);
    show.y = Math.hypot(x, z);
    show.lift = s.lift;
    return show;
  };
  // Before a great moment the needle rises and the ice of the rings streams
  // together under it into one dense band; the label stays where it is. On the
  // stroke the needle falls, a wave of light runs out, and the ice drifts back
  // after it. How dense the band becomes belongs to the passage.
  const grips = [0.6, 0.66, 0.72];
  const loosen = 2.6; // seconds until every ring is back in its place
  let drawn = 0,
    held = 0,
    ran = -1,
    met = 0,
    blow = 0;
  const gather = (dt) => {
    const f = w.foresight,
      cue = u.cue.value;
    if (f.struck !== met) {
      met = f.struck;
      if (drawn > 0.3) {
        ran = 0;
        held = drawn;
      }
    }
    if (ran >= 0) {
      ran += dt;
      cue.z = 2.5 * ran * smooth(-0.1, 0.5, ran);
      // The light swells for most of a second: sooner, the whole band changes color at a blow.
      cue.w = blow * smooth(0, 1.05, ran) * smooth(2.4, 0.6, ran);
      // Let go, it springs: fast at first, then ever slower.
      const x = clamp(ran / loosen);
      drawn = held * (1 - ((1.07 * x * x) / (x + 0.07))) ** 2;
      if (ran > loosen) {
        ran = -1;
        drawn = 0;
        cue.z = -1;
        cue.w = 0;
      }
    } else {
      // Too late to draw it in calmly: then not at all.
      const soon = f.until < horizon && u.omen.value.y < 0 && (drawn > 0.01 || f.until > 1.8);
      const want = soon ? smooth(0, 0.93, 1 - f.until / horizon) ** 1.15 : 0;
      if (soon && drawn < 0.01) u.grip.value = grips[f.pick('rings', grips.length)];
      if (soon) {
        blow = f.force * (f.grand ? 1.3 : 1);
        u.echo.value = +(f.grand || f.times > 0);
      }
      drawn += (want - drawn) * -Math.expm1(-dt * (want > drawn ? 7 : 2.5));
    }
    cue.x = drawn;
    // The band lies under the needle, and goes with it if it has to move.
    const under = clamp(show.y ?? now.radius, inner, outer);
    if (drawn < 0.01) cue.y = under;
    else cue.y += clamp(under - cue.y, -0.5 * dt, 0.5 * dt);
  };
  w.simulations.push((dt) => {
    gather(dt);
    const { meter } = w,
      { punch } = meter.response;
    Object.assign(last, now);
    age += dt;
    const t = u.omen.value.y;
    let lift = 1 - ease((age - 0.5) / 1.9),
      swing = 0.1 * (1 - ease(age / 1.7)),
      flow = 1;
    if (t >= 0) {
      lift = Math.max(lift, smooth(0, 1, t) * (1 - ease((t - landing + 1.3) / 1.3)));
      swing = Math.max(swing, ease((t - 0.7) / 2.2) * (1 - ease((t - over[1] + 0.3) / 1.9)));
      flow = 1 - smooth(0.3, 2.6, t) * (1 - smooth(over[1], landing, t));
      now.flip = Math.PI * ease((t - over[0]) / (over[1] - over[0]));
      if (t >= over[1]) {
        if (!turnedOver) {
          side = 1 - side;
          turnedOver = true;
          now.radius = outer;
          cells.fill(0);
          pressed = 0;
          texture.needsUpdate = true;
        }
        now.flip = 0;
      }
      back = -1;
    } else turnedOver = false;
    now.crown = t < 0 ? 0 : smooth(landing + 0.4, landing + 3.4, t) * (1 - smooth(20.5, 24.5, t));
    // At the label the needle rises, goes back to the edge and starts again.
    if (t < 0) {
      if (back < 0 && now.radius < inner) back = 0;
      if (back >= 0) {
        back += dt / 7;
        lift = Math.max(lift, smooth(0, 0.15, back) * (1 - smooth(0.85, 1, back)));
        swing = Math.max(swing, 0.16 * Math.sin(Math.PI * clamp(back)) ** 2);
        now.radius = mix(inner, outer, ease(back * 1.6 - 0.3));
        if (back >= 1) back = -1;
      }
    }
    // The needle rises off the narrowing disc, and drops back on the stroke.
    lift = Math.max(lift, ran < 0 ? smooth(0.08, 0.6, drawn) : smooth(0.7, 0, ran));
    now.lift = lift;
    now.swing = swing;
    now.song += ((lift > 0.3 ? 0 : 1) - now.song) * -Math.expm1(-dt * (lift > 0.3 ? 1.4 : 3));
    spin += ((still ? 0.2 : 0.42) + 0.2 * meter.drive - spin) * -Math.expm1(-dt * 1.2);
    // In a silence the record stops.
    const step = spin * flow * dt * (1 - 0.97 * w.foresight.pause[1]);
    now.turned += step / TAU;
    const playing = lift < 0.06;
    if (playing) now.radius -= (pitch * step) / TAU;
    const level = Math.max(meter.low, 0.8 * meter.mid, 0.7 * meter.high);
    top = Math.max(0.12, level, top * Math.exp(-dt * 0.2));
    // The groove rings on for a moment under a needle that leaves it, and takes
    // one up as gently: the song on the disc has no cut edges. That is counted
    // in ice that has passed, for in a silence the disc stands still.
    const cut = (perTurn * step) / TAU;
    pressed += (+playing - pressed) * -Math.expm1(-cut * (playing ? 0.5 : 0.22));
    rung = [meter.low, meter.mid, meter.high].map((x, i) => {
      const heard = clamp((x / top) ** 1.6 * Math.min(1, top * 4));
      return rung[i] + (heard - rung[i]) * -Math.expm1(-cut * (heard > rung[i] ? 1 : 0.3));
    });
    const row = rung.map((x) => 255 * pressed * x);
    while (at < now.turned * perTurn) {
      at++;
      cells.set(row, 4 * (at % samples));
      texture.needsUpdate = true;
    }
    for (const wave of u.waves.value) wave.z += dt;
    since += dt;
    place(now);
    if (playing && !down) strike(1.6);
    const hit = 0.65 * punch[0] + 0.35 * punch[3];
    if (playing && since > (still ? 1.2 : 0.5) && hit - bed > 0.2) strike(clamp(0.35 + hit));
    bed += (hit - bed) * -Math.expm1(-dt * 2.5);
    down = playing;
  });
  w.updates.push((_, fraction) => {
    const s = {};
    for (const key in now) s[key] = mix(last[key], now[key], fraction);
    // The disc is either still turning over or lies there: nothing between.
    if (now.flip < last.flip) s.flip = 0;
    if (now.radius > last.radius) s.radius = now.radius;
    const { x, y } = place(s);
    u.needle.value.set(x, y, 0.62 * s.lift, s.turned);
    u.disc.value.set(side, s.flip, s.song, s.crown);
  });
  return show;
}

export const label = 2.96;
export const recordGLSL = /* glsl */ `
uniform sampler2D groove;
uniform vec4 needle,disc,waves[4],cue;
uniform float echo;
// Which side faces the audience, passing smoothly from one to the other as the disc goes over.
float faced(){return mix(disc.x,1.-disc.x,disc.y/3.14159265);}
// Where ice from one radius lies now, and which ice lies at a radius. The
// label, inside ${label}, never moves.
uniform float grip;
float drawnTo(float r){return cue.y+(r-cue.y)*(1.-grip*cue.x);}
float cameFrom(float r){return cue.y+(r-cue.y)/(1.-grip*cue.x);}
// The wave runs inwards to the label and outwards to the rim, which is on its
// way back itself. There it stays and sinks.
float crestAt(float r,float ran){
  float shore=mix(cue.y-${label + 0.08},drawnTo(5.36)-cue.y,smoothstep(-.12,.12,r-cue.y));
  float a=abs(r-cue.y)-min(ran,shore);
  return exp(-34.*a*a-1.5*max(0.,ran-shore));
}
float wavecrest(float r){
  if(cue.z<0.)return 0.;
  return cue.w*(crestAt(r,cue.z)+echo*.7*smoothstep(1.3,2.4,cue.z)*crestAt(r,max(0.,cue.z-1.3)));
}
// How loud the lows, middles and highs were when this part was played.
vec3 played(float ago){
  return texture2D(groove,vec2((needle.w-ago)*${(1 / turns).toFixed(4)}+${(0.5 / samples).toFixed(6)},.5)).xyz;
}
// The groove at a point of the disc: how far it is pushed aside there, how
// brightly the cut shines, and how long ago it was cut in turns of the disc.
vec3 cutAt(float r,float pol,float wide,float round_){
  float behind=fract((pol-needle.x)/tau);
  float x=(r-needle.y)/${pitch.toFixed(4)}-behind;
  float turnOf=floor(x+.5),ago=turnOf+behind,across=x-turnOf;
  if(turnOf<0.||ago>${turns}.||r>${(outer + 0.1).toFixed(2)})return vec3(0.,0.,9.);
  vec3 v=played(ago);
  float place=(needle.w-ago)*tau;
  // Waves shorter than two pixels are seen as nothing but their mean.
  vec3 clear=1.-smoothstep(.8,2.2,vec3(43.,97.,211.)*round_);
  float wave=dot(clear*vec3(.25,.15,.07)*v,sin(vec3(43.,97.,211.)*place));
  float w=max(.035,.8*wide/${pitch.toFixed(4)});
  float d=(across-wave)/w;
  float fade=1.-smoothstep(${turns - 1.4},${turns}.,ago);
  float shine=exp(-d*d)*.035/w*(.35+1.4*max(v.x,.6*v.y));
  return vec3(wave*fade,shine*fade*disc.z,ago);
}
`;
