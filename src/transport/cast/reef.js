// Title casts, see README.md.
import { berth } from './living.js';

// Push a colour away from grey without changing how bright it is.
const rich = `
vec3 rich(vec3 c, float k) { return max(vec3(0), mix(vec3(lum(c)), c, k)); }
// Of four strands the colour that comes closest to a taste. The palette stays
// the scene's own, but skin and cups, or hem and mantle, stay apart.
vec3 pick(float k, float s, float n, vec3 taste) {
  vec3 a = strand(k, s, n).rgb, b = strand(k + 7., s, n).rgb, c = strand(k + 13., s, n).rgb, d = strand(k + 22., s, n).rgb;
  vec4 w = exp(15. * vec4(dot(a, taste), dot(b, taste), dot(c, taste), dot(d, taste)));
  vec3 v = (a * w.x + b * w.y + c * w.z + d * w.w) / (w.x + w.y + w.z + w.w);
  return v / max(.12, max(v.r, max(v.g, v.b)));
}
// The dot of an i has its bone at the rim, so its pixels lie far across it.
// Measure those from the edge instead: a dot is a small dome.
Ink dome(Ink i) {
  if (i.d > 0. && (abs(i.n) > 1. || fwidth(i.s) < 1e-6)) i.n = 1. - sat(i.d / .085);
  return i;
}
// Bright colours lose no hue on the way to white.
vec3 tame(vec3 c) {
  float m = max(.001, max(c.r, max(c.g, c.b)));
  return mix(c * ((1. - exp(-1.5 * m)) / m), vec3(1), .5 * ramp(1.1, 3., m));
}`;

// How a ray flies: the whole line is one pair of wings. Shared by the letters
// and by the plankton that peels off the tips, so it is a plain string.
const flight = `${berth}
vec2 fly(vec2 p) {
  float w = max(uLine.x, 1.), u = p.x / w * 2. - 1., a = abs(u);
  float near = ease(uEnter * 1.08), gone = ease(uExit);
  float beat = uTime * 1.55 + 3.2 * near + 5. * gone;
  // Root first, tips last. The stroke is deep in flight and calm at rest.
  float deep = mix(.15, .05, near) * w * (1. + .8 * gone) + .05 * uBass;
  p.y += deep * (pow(a, 1.55) * sin(beat - 1.9 * a) - .28 * sin(beat));
  p.x = w * .5 + (p.x - w * .5) * (1. - .07 * squared(a) * (1. + sin(beat - 1.9 * a)));
  vec2 c = vec2(w * .5, .32);
  float k = mix(.2, 1., near) * mix(1., .34, gone);
  p = turn(.62 * (1. - near) - .5 * gone) * (p - c) * k + c;
  // Out of the deep, but not across the buttons.
  vec2 from = vec2(.34 * w + 1.2, 0.);
  from.y = -min(1.9, berth(vec2(w * .5 + from.x, -.8)));
  p += from * pow(1. - near, 1.3);
  return p + vec2(.5 * w + 1., 2.5) * gone * gone;
}`;

export const reef = {
  // The words are arms. They crawl in tip first, cups on the inner edge, blue
  // rings flash along the skin on a beat, and they leave the way an octopus
  // does: in a cloud of ink.
  octopus: {
    face: 'swash',
    size: 1.55,
    tracking: 0.02,
    arc: 0.04,
    rise: 1.15,
    hold: 1.6,
    fall: 1.35,
    press: 0.5,
    twist: 0.4,
    motes: 2600,
    solidMotes: true,
    warp: `vec2 warp(vec2 p, Pose o) {
      // One muscle runs through the whole line.
      p.y += .045 * sin(p.x * 1.5 - uTime * 1.2) + .09 * crest(p.x, .9);
      return p + .02 * vec2(sin(p.y * 4. + uTime * 1.4 + o.i), 0);
    }`,
    lib: `${rich}
    // How far the growing tip has passed this point of the arm, in ems.
    float tip(Ink i) {
      float n = max(uLine.y, 1.);
      return sat(uEnter * 1.55 - .55 * i.i / n) * (i.len + .5) - i.s;
    }
    float left(Ink i) { return 1. - ramp(0., .3, uExit * 2.4 - 1.1 * noise(i.p * 4.) - .5 * i.at); }
    // An arm is a thread at its tip and swells behind it.
    float girth(Ink i) { return -.1 * (1. - ramp(0., .42, tip(i))); }`,
    under: `vec4 under(Ink i) {
      float a = ramp(0., .4, tip(i)) * left(i);
      float shade = (.9 * halo(i, .1) + .25 * halo(i, .22)) * a;
      return vec4(uBed * .1 * shade, shade);
    }`,
    body: `vec4 body(Ink i) {
      i = dome(i);
      float grow = girth(i), a = left(i);
      float wide = max(i.d, .001) / max(.04, 1. - abs(i.n));
      float beat = crest(i.p.x, .8);
      // Two colours of this animal in slow bands that slide along the arm.
      vec3 warm = rich(pick(i.i * 5. + 3., i.s * .16 + uTime * .02, .3 * i.n, vec3(1., -.3, -.75)), 1.9) * vec3(1., .74, .74);
      vec3 cool = rich(pick(i.i * 5. + 5., i.s * .16 - uTime * .02, .3 * i.n, vec3(-.3, -.8, 1.)), 1.8);
      float x = i.s * 3.1 + .22 * sin(i.n * 2.6 + i.i) + .35 * noise(i.p * 4.) - uTime * .17;
      float band = cos(TAU * x) + .25;
      vec3 skin = mix(cool * .8, warm, smoothstep(-.28, .28, band));
      skin = mix(skin, vec3(1., .86, .8), .7 * exp(-band * band * 70.));
      // Pores.
      vec2 g = i.q * 21.;
      g.x += .5 * mod(floor(g.y), 2.);
      float cell = length(fract(g) - .5) + .2 * hash(floor(g));
      skin *= 1. - .3 * (1. - smoothstep(.14, .26, cell));
      // Blue rings come up when the music hits.
      vec2 r = vec2((fract(i.s / .31 + .35) - .5) * .31, i.n * wide);
      float ring = length(r) - .038 - .008 * beat;
      float lit = sat(.35 * uBass + 1.4 * beat) * step(.045, wide);
      skin *= 1. - .75 * lit * (1. - smoothstep(-.014, .01, ring));
      skin += vec3(.05, .85, 1.15) * exp(-ring * ring * 7000.) * lit * 1.3;
      vec3 normal = relief(i, 1.), l = lamp(i);
      float day = sat(.5 + .62 * dot(normal, normalize(vec3(-.35, .8, .35))));
      vec3 col = skin * (.34 + 1.02 * day * day);
      col += (.3 * shine(normal, l, 34.) + .34 * shine(normal, vec3(-.35, .85, .5), 60.)) * vec3(1., .97, .93);
      // The far edge of a wet arm picks up the blue of the water.
      col += vec3(.2, .62, .95) * pow(abs(i.n), 4.) * (1. - day) * .9 * step(0., i.d);
      float cover = solid(i, grow);
      // Cups on the inner edge, smaller towards the tip.
      float width = .13, ready = ramp(.1, .5, tip(i));
      vec2 u = vec2((fract(i.s / width) - .5) * width, i.d + .014) * step(0., i.n) + 9. * step(i.n, 0.);
      float size = .046 * ready, far = length(u);
      float cup = sat((size - far) / i.aa + .5) * step(.001, ready);
      float lip = exp(-squared((far - size * .66) / .0125));
      vec3 flesh = mix(warm, vec3(1., .72, .62), .55) * .8;
      vec3 cups = mix(flesh * .16, flesh * (.72 + 5. * u.y), lip) + vec3(.1, .8, 1.) * lip * beat;
      col = mix(col * (1. - .6 * step(0., i.n) * exp(-squared(max(0., far - size) / .014)) * ready), cups, cup);
      cover = max(cover, cup) * a;
      return vec4(tame(col * 1.75) * cover, cover);
    }`,
    mote: `void mote(inout Mote m) {
      if (uExit <= 0.) {
        // The skin sheds a warm dust into the water.
        float age = fract(uTime * .16 + m.id * 7.3);
        float a = m.rnd.x * TAU;
        m.p = m.home + vec2(cos(a), sin(a)) * (.05 + .34 * age) + vec2(.07 * sin(uTime + a), .12 * age);
        m.color = vec4(vivid(strand(m.i * 5. + 3., m.s * .5, m.n), 1.), .8 * step(m.id, .35) * sin(PI * age) * ramp(.5, 1., uEnter));
        m.size = 1.5 + m.rnd.y;
        m.kind = 1.;
        return;
      }
      // Ink: squirted along the line, then it curls up and thins out.
      float t = sat(uExit * 1.35 - .25 * m.at - .1 * m.rnd.x);
      vec2 q = m.home * 1.1;
      float a = TAU * (1.3 * noise(q * .9 + 4.) + .8 * noise(q * 2.3 + 1.2 * t));
      vec2 eddy = vec2(cos(a), sin(a)) * (.25 + .75 * m.rnd.y);
      m.p = m.home + pow(t, .7) * (vec2(.75, .28) + 1.05 * eddy) + .1 * (m.rnd - .5);
      float deep = m.rnd.x;
      vec3 edge = strand(m.i * 5. + 5., m.s * .5, m.n).rgb;
      m.kind = step(.94, fract(m.id * 17.));
      m.color = vec4(mix(vec3(.02, .004, .035), edge * vec3(.5, .22, .62), deep * deep), .3 * ramp(0., .08, t) * (1. - ramp(.45, 1., t)));
      m.size = mix(6., 34., pow(t, .6)) * (.45 + .9 * m.rnd.y);
      if (m.kind > .5) { m.color = vec4(vec3(.3, .9, 1.), ramp(0., .1, t) * (1. - ramp(.35, .95, t))); m.size = 2.2; }
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = dot(uv, uv);
      return vec4(1, 1, 1, exp(-3.2 * r) * smoothstep(1., .7, r));
    }`,
  },
  // A row of moon jellies. In each one the letter lies where the four rings
  // of the animal lie. They are struck one after another like a carillon: a
  // struck bell swings, lights up and sends out a ring of pearls.
  moonbell: {
    face: 'round',
    size: 1.38,
    tracking: 0.13,
    arc: 0.05,
    rise: 1.35,
    hold: 1.6,
    fall: 1.3,
    press: 0.35,
    motes: 2200,
    lib: `${rich}
    float since(float at) { return uAge - .75 - 1.35 * at; }
    // Seconds since the last beat reached this bell.
    float again(float at) { return uWave.y > 0. ? (uWave.x - .45 * at) * 1.15 : -1.; }
    float rung(float at) {
      float a = since(at), b = again(at);
      return step(0., a) * exp(-2.1 * a) + uWave.y * step(0., b) * exp(-3. * b) * (1. - ramp(.8, 1., uWave.x));
    }
    float here(Ink i) { return ramp(-.75, .1, since(i.at)) * (1. - ramp(.25, .95, uExit * 1.5 - .5 * i.at)); }`,
    pose: `${berth}
    float swing(float t) { return step(0., t) * exp(-1.9 * t) * sin(8. * t); }
    void pose(inout Pose o) {
      // Hung from the crown.
      o.pivot = vec2(0, .8);
      float side = mod(o.i, 2.) * 2. - 1.;
      float a = uAge - .75 - 1.35 * o.at, b = uWave.y > 0. ? (uWave.x - .45 * o.at) * 1.15 : -1.;
      float breath = sin(uTime * 1.7 + o.i * 1.3);
      o.angle = side * (.3 * swing(a) + .16 * uWave.y * swing(b)) + .03 * sin(uTime * .8 + o.i);
      float up = 1. - ramp(-.8, .15, a);
      // They leave as jellies do, in pushes.
      float go = sat(uExit * 1.5 - .5 * o.at);
      float push = go + .06 * sin(go * 19.);
      o.move = vec2(.25 * side * go, -min(1.1, berth(o.mark.xz)) * up * up + 1.7 * push * go + .035 * breath - overhead(1.08));
      // The bells reach below their letters. Two rows of them make room.
      o.move.y += .1 * step(1.5, uLine.w);
      float squeeze = .05 * breath + .12 * sin(go * 19.) * go - .12 * exp(-6. * max(a, 0.)) * step(0., a);
      o.size = vec2(1. + squeeze, 1. - squeeze) * (1. - .3 * up) * (1. - .25 * go);
    }`,
    under: `vec4 under(Ink i) {
      float show = here(i), hit = rung(i.at), t = uTime;
      float a = atan(i.q.y - .33, i.q.x);
      float breath = .5 + .5 * sin(t * 1.7 + i.i * 1.3);
      // The glass bell: a scalloped skin at some distance from the letter.
      float r = .165 + .012 * sin(8. * a + t * .9 + i.i) + .02 * breath + .05 * hit;
      float m = -i.d - r;
      float inside = 1. - smoothstep(-.01, .01, m);
      vec3 glass = rich(pick(i.i * 3. + 1., a * .32 + t * .02, -m / r * 2. - 1., vec3(-.8, .3, .6)), 1.25);
      float pearls = pow(.5 + .5 * sin(44. * a), 5.);
      float rim = exp(-m * m * 7000.) * (.5 + .8 * pearls) + .36 * exp(-abs(m) / .045) * inside + .12 * exp(-abs(m) / .05);
      // Canals run from the letter to the rim.
      float canal = pow(.5 + .5 * cos(16. * a + 9. * i.d + sin(5. * a + t)), 14.) * inside * .3;
      // Grains of light in the jelly.
      vec2 g = i.p * 17.;
      vec2 f = fract(g) - .5 - .5 * (vec2(hash(floor(g)), hash(floor(g) + 9.)) - .5);
      float grain = exp(-dot(f, f) * 60.) * inside * (.4 + .6 * sin(t * 2. + 40. * hash(floor(g) + 3.)));
      vec3 col = glass * (rim * (.6 + .5 * hit) + canal * (.5 + 1.1 * hit) + (.13 + .1 * hit) * inside + .4 * max(grain, 0.));
      // The stroke rings outwards through the water.
      float s = since(i.at), e = again(i.at);
      float w1 = -i.d - .17 - .42 * s, w2 = -i.d - .17 - .42 * e;
      col += .7 * glass * (exp(-w1 * w1 * 1500.) * step(0., s) * exp(-3. * s) + exp(-w2 * w2 * 1500.) * step(0., e) * exp(-3. * e) * uWave.y);
      float shade = (.46 * inside + .4 * halo(i, .05)) * show;
      return vec4(uBed * .3 * shade + col * show, shade);
    }`,
    body: `vec4 body(Ink i) {
      i = dome(i);
      float show = here(i), hit = rung(i.at);
      // All letters share the flesh of the four horseshoes.
      vec3 warm = vec3(1., -.5, -.5);
      vec3 a0 = pick(2., i.s * .3 - uTime * .04, i.n * .6, warm), a1 = pick(5., i.s * .3 - uTime * .04, i.n * .6, warm);
      vec3 col = mix(rich(dot(a0, warm) > dot(a1, warm) ? a0 : a1, 1.35), vec3(1., .5, .36), .45);
      // Finely pleated flesh, like the rings under the bell.
      float pleat = .5 + .5 * cos(i.s * TAU / .052 + 1.4 * i.n * i.n);
      float core = 1. - i.n * i.n;
      float light = .72 + .3 * pleat * core + .55 * exp(-i.n * i.n * 7.) + .3 * uBass;
      col = col * light + vec3(1., .95, .93) * (.42 * exp(-i.n * i.n * 7.) + .6 * hit * core + .15 * pow(abs(i.n), 4.));
      float a = solid(i, .004) * show;
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      vec4 mark = letter(m.i);
      vec2 heart = vec2(mark.x, mark.z + .32);
      float at = mark.x / max(uLine.x, .001);
      float s = uAge - .75 - 1.35 * at, e = uWave.y > 0. ? (uWave.x - .45 * at) * 1.15 : -1.;
      vec3 tint = vivid(strand(m.i * 3. + 1., m.s * .5, m.n), 1.);
      if (m.id < .62) {
        // Pearls ride on the ring.
        bool late = s > 1.4;
        float t = late ? e : s;
        float on = step(0., t) * (late ? uWave.y * (1. - ramp(.7, 1., uWave.x)) : 1.) * (1. - ramp(0., .2, uExit));
        float a = m.rnd.x * TAU, r = .5 + 1.5 * (1. - exp(-1.7 * t)) * (1. - .16 * m.rnd.y * m.rnd.y);
        m.p = heart + r * vec2(cos(a), sin(a)) * (1. + .03 * sin(8. * a + uTime));
        m.color = vec4(mix(tint, vec3(1), .3), on * exp(-2.4 * max(t, 0.)) * (.5 + .5 * m.rnd.y));
        m.size = 1.5 + 1.1 * m.rnd.y;
        return;
      }
      // Grains of light sit in the glass and leave with it.
      float show = ramp(-.4, .2, s) * (1. - ramp(.2, .8, uExit * 1.5 - .5 * at));
      float a = m.rnd.x * TAU;
      m.p = m.home + (.05 + .13 * m.rnd.y) * vec2(cos(a), sin(a)) + vec2(0, 1.7 * uExit * uExit + .03 * sin(uTime * 1.7 + m.i * 1.3));
      m.color = vec4(tint, show * (.3 + .5 * pow(.5 + .5 * sin(uTime * 2.3 + m.id * 900.), 3.)));
      m.size = 1.7;
    }`,
  },
  // Glass bodies with rows of beating combs. Each letter arrives turning on
  // its axis like the animals do, and the combs light up from the top down.
  comb: {
    face: 'script',
    size: 1.6,
    tracking: 0.03,
    rise: 1.2,
    hold: 1.6,
    fall: 1.2,
    press: 0.35,
    motes: 900,
    lib: `${rich}
    // Light split by a moving grating.
    vec3 split(float x) { return .5 + .5 * cos(TAU * (x + vec3(0., .67, .33))); }
    float lit(Ink i) {
      float on = ramp(0., .5, uEnter * 2.7 - 1.1 * i.at - .55 * (1. - i.q.y));
      return on * (1. - ramp(0., .3, uExit * 2.2 - .5 * i.at - .5 * (1. - i.q.y)));
    }
    float glass(Ink i) { return ramp(0., .3, uEnter * 1.7 - .7 * i.at) * (1. - ramp(.55, .95, uExit * 1.2 - .2 * i.at)); }`,
    pose: `${berth}
    void pose(inout Pose o) {
      float e = sat(uEnter * 1.5 - .5 * o.at), x = sat(uExit * 1.4 - .4 * o.at);
      float inn = 1. - pow(1. - e, 3.), out_ = x * x;
      float spin = 5.5 * (1. - inn) + 4.5 * out_ + .45 * crest(o.mark.x, .8);
      o.size = vec2(cos(spin), 1.) * mix(.55, 1., inn) * (1. - .3 * out_);
      o.move.y = -min(1.5, berth(o.mark.xz)) * squared(1. - e) + 2.1 * out_ + .035 * sin(uTime * .9 + o.i * .8);
      o.angle = .05 * sin(uTime * .6 + o.i * 1.1);
    }`,
    under: `vec4 under(Ink i) {
      float g = glass(i), on = lit(i);
      float wave = i.s * .55 - uTime * .22 + i.i * .13;
      vec3 light = mix(split(wave), rich(vivid(strand(i.i * 3., i.s * .4, 0.), 1.), 1.4), .35);
      float shade = (.7 * halo(i, .06) + .35 * halo(i, .16)) * g;
      vec3 glow = light * on * (.34 * halo(i, .04) + .17 * halo(i, .13)) * (.8 + .5 * uBass + .8 * crest(i.p.x, .6));
      return vec4(uBed * .15 * shade + glow, shade * (.45 + .55 * on));
    }`,
    body: `vec4 body(Ink i) {
      i = dome(i);
      float g = glass(i), on = lit(i);
      vec4 c = strand(i.i * 3. + floor(i.s), i.s * .4 - uTime * .06, i.n);
      vec3 own = rich(vivid(c, 1.), 1.5);
      // The body: clear, with a lit edge.
      vec3 jelly = rich(pick(i.i * 3. + 1., i.s * .3, i.n, vec3(.1, -.9, .9)), 1.2);
      vec3 col = jelly * (.2 + .5 * squared(abs(i.n))) + vec3(.7, .9, 1.) * .35 * shine(relief(i, 1.), lamp(i), 40.);
      // The combs: plates across the stroke that lean as the stroke passes.
      float beat = sin(TAU * (i.s * .8 - uTime * .62) + i.i);
      float g0 = (i.s + .02 * beat * i.n * i.n) / .056;
      float plate = .5 + .5 * cos(TAU * g0);
      plate = mix(.5, plate, sat(1.4 - 2.2 * fwidth(g0)));
      float across = exp(-pow(abs(i.n) * 1.42, 4.));
      float wave = i.s * .55 - uTime * .22 + i.i * .13;
      float run = exp(-squared(sin(PI * (i.s * .42 - uTime * .36 + i.i * .21)) * 1.7));
      vec3 light = mix(split(wave + .06 * i.n) * .86 + .14, own, .3);
      float hit = crest(i.p.x, .55);
      float power = (.62 + .5 * run + .25 * uBass + .45 * hit) * (.42 + .72 * plate);
      col += (light * power + vec3(.9, .95, 1.) * (.28 * run + .4 * hit) * plate) * across * on;
      float edge = 1. - ramp(.0, .022, i.d);
      col += mix(own, vec3(.8, .95, 1.), .4) * edge * .5;
      float a = solid(i, .004) * g;
      return vec4(mix(col, tame(col * 1.3), .5) * a, a * mix(.62, .95, on));
    }`,
    mote: `void mote(inout Mote m) {
      // Sparks thrown back by the beating plates.
      float age = fract(uTime * .3 + m.id * 11.);
      float on = ramp(.7, 1., uEnter) * (1. - ramp(0., .4, uExit));
      float side = sign(m.n + .001);
      m.p = m.home + vec2(.16 * side * age + .05 * sin(age * 9. + m.id * 60.), .1 - .5 * age * age);
      float x = m.s * .55 - uTime * .22 + m.i * .13;
      m.color = vec4(.5 + .5 * cos(TAU * (x + vec3(0., .67, .33))), on * sin(PI * age) * .8 * step(m.rnd.x, .6));
      m.size = 1.4 + m.rnd.y;
    }`,
  },
  // The whole line is a pair of wings. It flies in out of the deep, beats
  // slowly while it glides, and banks away with plankton peeling off the tips.
  manta: {
    face: 'italic',
    size: 1.65,
    rise: 1.35,
    hold: 1.6,
    fall: 1.35,
    press: 0.3,
    motes: 2600,
    warp: `${flight}
    vec2 warp(vec2 p, Pose o) { return fly(p); }`,
    lib: `${rich}
    float near() { return ramp(.0, .3, uEnter) * (1. - ramp(.45, .98, uExit)); }
    // How bright the water is behind the letters.
    float day() { return ramp(.15, .36, lum(uBed)); }`,
    under: `vec4 under(Ink i) {
      float a = near();
      vec3 light = rich(pick(1., i.at, 0., vec3(-.9, .8, .3)), 1.3);
      float shade = mix(.92 * halo(i, .09) + .3 * halo(i, .24), .95 * halo(i, .05) + .28 * halo(i, .17), day()) * a;
      return vec4(mix(uBed * .1, vec3(.0, .07, .2), day()) * shade + light * (1. - .8 * day()) * (.16 * halo(i, .05) + .09 * halo(i, .2)) * a * (1. + .8 * uBass), shade);
    }`,
    body: `vec4 body(Ink i) {
      i = dome(i);
      float a = near();
      float u = i.p.x / max(uLine.x, 1.) * 2. - 1., wing = abs(u);
      // Light pools near the shoulders and drains towards the tips. The two
      // halves of the line mirror each other, as wings do.
      float pool = .5 + .5 * sin(4.2 * wing - uTime * 1.1 + 2.2 * noise(vec2(wing * 5., i.p.y * 2.)));
      vec3 sea = rich(pick(1., wing * 1.3 - uTime * .03, i.n * .5, vec3(-1., .9, .2)), 1.9);
      // It takes on the glow of the nearest ray.
      sea = mix(sea, rich(uLight / max(.12, max(uLight.r, max(uLight.g, uLight.b))), 1.5), .5);
      vec3 deep = rich(pick(4., wing * 1.1 + uTime * .03, i.n * .5, vec3(-.6, 0., .7)), 1.7) * vec3(.7, .95, 1.);
      vec3 skin = mix(deep, sea, .42 + .58 * pool);
      float slope = sat((i.p.y - .5 * (uLine.w - 1.) + .1) / .9);
      vec3 col = skin * mix(.75, 1.2, slope) * (.78 + .42 * pool) + vec3(.5, .8, .9) * .16 * slope;
      // Rows of glowing dashes sweep back from the leading edge.
      vec2 g = vec2(i.p.x * 8.5 + sign(u) * i.p.y * 5., i.p.y * 15.);
      g.x += .5 * mod(floor(g.y), 2.);
      float seed = hash(floor(g) + 7.);
      // No two spots on a ray are alike.
      vec2 f = (fract(g) - .5 - .34 * (hash2(seed * 91.) - .5)) * vec2(1., 1.2);
      float broad = mix(.09, .33, fract(seed * 7.7));
      float dash = 1. - smoothstep(broad - .06, broad + .08, length(f));
      float run = exp(-9. * squared(fract(wing * .8 - uTime * .33 + .1 * seed) - .5));
      col += vec3(.75, 1., .97) * dash * step(.18, seed) * (.7 + 1.1 * run + 1.2 * crest(i.p.x, .8) + .4 * uAir) * step(.016, i.d);
      vec3 normal = relief(i, .7);
      col *= .72 + .5 * sat(.4 + normal.y);
      // The leading edge is always lit.
      col += mix(sea, vec3(1), .45) * (.95 * squared(sat(normal.y)) + .3 * pow(abs(i.n), 6.));
      col += .25 * shine(normal, lamp(i), 30.);
      col = tame(1.3 * col);
      // In bright water the letters turn their pale bellies.
      col = mix(col, mix(vec3(.93, .99, 1.) * (.72 + .36 * sat(.35 + normal.y)), vec3(.02, .16, .4), .85 * dash * step(.3, seed) * step(.02, i.d)), .85 * day());
      float cover = solid(i, .003) * a;
      return vec4(col * cover, cover);
    }`,
    mote: `${flight}
    void mote(inout Mote m) {
      float side = m.id < .5 ? -1. : 1.;
      m.rnd = hash2(m.id * 7919.);
      float age = fract(hash(m.id * 3571.) + uTime * .21);
      float w = max(uLine.x, 1.);
      vec2 tip = fly(vec2(side < 0. ? -.02 * w : 1.02 * w, .3 + .3 * (m.rnd.x - .5)));
      // It hangs in the water behind the animal: a curling ribbon.
      float curl = 6. * age - uTime * .9 + side;
      vec2 q = vec2(side * .35 * age + .3 * age * sin(curl), 1.9 * age + .12 * sin(curl * 1.7));
      q += (m.rnd - .5) * vec2(.12 + .62 * age, .3);
      vec2 back = vec2(.5 * w, -1.6) * (1. - ease(uEnter * 1.08)) - vec2(.5 * w, 2.) * uExit * (1. - uExit);
      m.p = tip + q * mix(1., .5, uExit) + back * age;
      float on = ramp(.06, .4, uEnter) * (1. - ramp(.6, 1., uExit));
      m.color = vec4(mix(vivid(strand(2. + 9. * m.rnd.x, age, 0.), 1.), vec3(.5, 1., .9), .55), on * sin(PI * min(1., age * 1.05)));
      m.size = 1.5 + 1.9 * m.rnd.y * m.rnd.y;
    }`,
  },
  // Fat bodies with one ruffled fin round every letter. Bands of colour pass
  // over the whole word as if it were one animal. It is simply there when the
  // pigment cells open, and it leaves by matching the water.
  cuttle: {
    face: 'display',
    size: 1.45,
    tracking: 0.05,
    arc: 0.03,
    rise: 1.1,
    hold: 1.6,
    fall: 1.2,
    press: 0.25,
    motes: 700,
    lib: `${rich}
    // How far the pigment cells of this spot have opened, 0..1.
    float open(Ink i) {
      float n = .35 * noise(i.p * 5. + 3.);
      float inn = ramp(0., .5, uEnter * 1.85 - .9 * i.at - n);
      return inn * (1. - ramp(0., .45, uExit * 1.75 - .8 * i.at - n));
    }
    // Some of these animals are blue and teal. The light around the title tells
    // which one is swimming, and the coat of the word follows it.
    float warm() { return ramp(-.17, -.02, uLight.r - uLight.b); }
    vec3 hem(float x) {
      vec3 teal = rich(pick(6., x, .5, vec3(-1., .9, .2)), 1.5) * vec3(.35, 1., .95);
      return mix(teal, rich(pick(6., x, .5, vec3(.7, .5, -1.)), 1.55), warm());
    }
    float fin(Ink i) { return sin(i.s * 21. - uTime * 5.2 + i.i) + .35 * sin(i.s * 9. + uTime * 2.3); }
    float cloud(Ink i) {
      float x = i.p.x * .42 + .09 * sin(i.p.y * 5. + uTime * .5) + .12 * noise(i.p * 3.);
      return .5 + .5 * cos(TAU * (x - uTime * .2) + 1.5 * crest(i.p.x, .9));
    }`,
    pose: `void pose(inout Pose o) {
      o.move.y = .03 * sin(uTime * 1.2 - o.at * 4.);
      o.angle = .025 * sin(uTime * 1.2 - o.at * 4. + 1.);
      float hit = crest(o.mark.x, .7);
      o.size = vec2(1. + .07 * hit, 1. - .04 * hit);
    }`,
    under: `vec4 under(Ink i) {
      float a = open(i);
      // The fin: thin, pleated, with a bright hem that never lies still.
      float reach = (.062 + .026 * fin(i) + .02 * uBass) * a;
      float k = -i.d / max(reach, .002);
      float skirt = (1. - smoothstep(.96, 1. + i.aa / max(reach, .01), k)) * step(.01, a);
      vec3 gold = hem(i.p.x * .13);
      float ray = .5 + .5 * sin(i.s * 80. + 3. * k);
      vec3 col = gold * (.26 + .3 * ray + .85 * exp(-squared((k - .86) * 6.))) * (.75 + .5 * cloud(i));
      float shade = (.8 * halo(i, .1) + .3 * halo(i, .22)) * a;
      float cover = skirt * (.55 + .35 * smoothstep(.4, .9, k));
      return vec4(mix(uBed * .12 * shade, col, cover), max(shade, cover));
    }`,
    body: `vec4 body(Ink i) {
      i = dome(i);
      float a = open(i), pass = cloud(i);
      float x = i.p.x * .11;
      // One coat for the whole word: hot bands and dark bands.
      vec3 bright = rich(pick(1., x + uTime * .02, i.n * .5, vec3(1., .1, -.9)), 1.6) * vec3(1.05, .74, .68);
      vec3 dark = rich(pick(3., x - uTime * .02, i.n * .5, vec3(.2, -1., .8)), 1.8) * vec3(.6, .32, .95);
      float heat = warm();
      bright = mix(rich(pick(1., x + uTime * .02, i.n * .5, vec3(-1., .8, .5)), 1.5) * vec3(.3, .95, 1.), bright, heat);
      dark = mix(rich(pick(3., x - uTime * .02, i.n * .5, vec3(-.6, -.5, 1.)), 1.6) * vec3(.3, .42, 1.), dark, heat);
      float band = smoothstep(.25, .7, pass);
      vec3 skin = mix(dark, bright, band);
      // Wavering lines and pores, as on the mantle.
      vec3 gold = hem(x);
      float line = sin(TAU * (i.p.x * 2.3 + .16 * sin(i.p.y * 7. + i.p.x * 2.)) - uTime * 1.1);
      skin = mix(skin, gold * 1.2, .85 * smoothstep(.95, .99, line));
      vec2 g = mat2(.87, .5, -.5, .87) * i.p / .043;
      g.x += .5 * mod(floor(g.y), 2.);
      float r = length(fract(g) - .5), seed = hash(floor(g));
      skin += gold * .4 * (1. - smoothstep(.1, .24, r)) * step(.62, seed);
      vec3 normal = relief(i, .85), l = lamp(i);
      vec3 col = skin * (.5 + .75 * sat(.25 + dot(normal, normalize(vec3(-.3, .8, .5)))));
      col += .3 * shine(normal, l, 26.) + .22 * shine(normal, vec3(-.3, .85, .5), 50.);
      col += vec3(.35, .4, .95) * .4 * pow(abs(i.n), 4.) * sat(-normal.y + .2);
      col = tame(col * (1. + .7 * crest(i.p.x, .5)));
      // Pigment cells: dots that open until they touch.
      float size = a * 1.02 * (.8 + .35 * seed * (1. - a));
      float cells = a >= 1. ? 1. : 1. - smoothstep(size - .12, size, r + .001);
      // What is left of a hidden animal is a bend in the light.
      float seen = ramp(0., .12, uEnter) * (1. - ramp(.72, 1., uExit));
      float ghost = seen * (.2 * exp(-i.d / .018) + .07 * squared(noise(i.p * 6. + uTime * .8)));
      float cover = solid(i, .002);
      vec3 water = mix(uLight, vec3(.7, .9, 1.), .5);
      float k = cells * step(.004, a);
      return vec4(mix(water * ghost, col, k), mix(ghost * .5, 1., k)) * cover;
    }`,
    mote: `void mote(inout Mote m) {
      // Orange grains drift off behind the animal while it shows itself.
      m.rnd = hash2(m.id * 7919.);
      float age = fract(uTime * .22 + hash(m.id * 3571.));
      float on = ramp(.7, 1., uEnter) * (1. - ramp(0., .5, uExit));
      m.p = m.home + vec2(-1.1 * age, .16 * sin(m.id * 50. + age * 5.)) * (.4 + .6 * m.rnd.x) + .1 * (m.rnd - .5);
      m.color = vec4(vivid(strand(6., m.at, .5), 1.) * mix(vec3(.35, 1., 1.1), vec3(1.15, .8, .4), ramp(-.17, -.02, uLight.r - uLight.b)), on * sin(PI * age) * .8 * step(m.rnd.y, .7));
      m.size = 1.4 + m.rnd.x;
    }`,
  },
  // Letters are chambers. The word comes rolled up in the spiral of a shell,
  // each letter smaller than the last, and uncoils along the line.
  nautilus: {
    face: 'ornate',
    size: 1.55,
    tracking: 0.02,
    rise: 1.5,
    hold: 1.6,
    fall: 1.45,
    press: 0.35,
    twist: 0.7,
    motes: 420,
    pose: `void pose(inout Pose o) {
      o.alpha = ramp(0., .12, uEnter) * (1. - ramp(.8, 1., uExit));
      o.move.y = .02 * sin(uTime * 1.1 + o.i * .9) + .07 * crest(o.mark.x, .7);
    }`,
    warp: `${berth}
    vec2 warp(vec2 p, Pose o) {
      float two = step(1.5, uLine.w);
      float foot = mix(-.06, -.66, two), rho = mix(1.05, 1.5, two);
      p.y += .42 * two;
      foot += .42 * two;
      float open = ramp(.1, 1., uEnter) * (1. - ramp(0., .86, uExit));
      float x = mix(-.45, uLine.x + .5, open), rest = p.x - x;
      // The coil hangs below the line. Lift the line where buttons are.
      float hang = 1.2 * rho * (1. - cos(min(PI, (uLine.x + .5 - x) / rho)));
      float lift = max(0., hang - max(0., berth(vec2(x, -.53 * two)) - .3));
      p.y += lift;
      foot += lift;
      if (rest <= 0.) return p;
      // Equal steps along the line are equal angles on the shell, so the
      // letters keep their shape and only their size falls away.
      float g = .19, tall = sqrt(1. + g * g);
      float phi = rest / (rho * tall), k = exp(-g * phi);
      vec2 d = k * vec2(cos(phi), -sin(phi)) - vec2(1, 0);
      mat2 lean = turn(atan(g));
      vec2 q = lean * (vec2(-d.y, d.x) * rho) + (p.y - foot) * k * vec2(sin(phi), cos(phi));
      // The coil itself turns and grows out of its own centre.
      vec2 eye = lean * vec2(0, -rho);
      float born = ramp(0., .3, uEnter) * (1. - .8 * ramp(.72, 1., uExit));
      q = eye + turn(2.4 * (1. - born)) * (q - eye) * born;
      return vec2(x, foot) + q + vec2(-.9, .35) * ramp(.6, 1., uExit);
    }`,
    lib: `${rich}`,
    under: `vec4 under(Ink i) {
      float shade = .8 * halo(i, .055) + .32 * halo(i, .18);
      return vec4(uBed * .1 * shade, shade);
    }`,
    body: `vec4 body(Ink i) {
      i = dome(i);
      vec4 c = strand(i.i * 3. + 1., i.s * .4, i.n * .8);
      vec4 e = strand(i.i * 3. + 2., i.p.y * .5, i.n);
      vec3 own = rich(vivid(c, 1.), 1.2);
      // Porcelain with flames of lacquer that lick in from the outer edge.
      float grain = fbm(i.p * vec2(7., 16.));
      float up = sat((i.p.y - (uLine.w - 1.) * .53 * sign(i.p.y - .2) + .12) / .95);
      vec3 chalk = mix(vec3(1., .94, .83), own, .16) * (.84 + .28 * grain);
      float x = i.p.x * 3.9 + .45 * sin(i.p.y * 3.1 + i.i) + .8 * noise(i.p * vec2(2.4, 4.)) + .12 * grain;
      float flame = sin(TAU * x) - .32 + 1. * up * up + .22 * (noise(i.p * vec2(22., 6.)) - .5);
      vec3 lacquer = rich(pick(i.i * 3. + 4., i.p.y * .3, i.n * .5, vec3(1., -.7, -.6)), 1.35) * vec3(.58, .2, .25);
      vec3 col = mix(chalk, lacquer, smoothstep(.1, .32, flame));
      vec3 normal = relief(i, .85), l = lamp(i);
      col *= .5 + .62 * sat(.2 + dot(normal, normalize(vec3(-.3, .75, .6))));
      // Mother of pearl where the light grazes.
      vec3 pearl = .5 + .5 * cos(TAU * (i.p.y * .7 + .25 * i.n - uTime * .08 + vec3(.1, .42, .7)));
      col += pearl * (.05 + .3 * pow(max(0., 1. - normal.z), 1.4)) + .5 * shine(normal, l, 36.) + .3 * shine(normal, vec3(-.3, .8, .55), 60.);
      // On a beat the chambers inside light up, wall by wall.
      float room = i.s / .13 + .35 * i.n * i.n, within = fract(room);
      float wall = 1. - smoothstep(.04, .12, min(within, 1. - within));
      float glow = crest(i.p.x, .75) + .18 * uBass;
      vec3 gem = .5 + .5 * cos(TAU * (floor(room) * .13 + i.i * .21 + vec3(.55, .3, .12)));
      vec3 lantern = gem * sin(PI * within) * 1.1 + vec3(1., .84, .55) * wall;
      col = mix(col, lantern + own * .15, sat(glow * 1.2) * ramp(.012, .04, i.d));
      col = mix(col, vec3(1., .96, .9) * (.8 + .35 * normal.y), (1. - ramp(.004, .02, i.d)) * .6);
      float a = solid(i, .003);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // Bubbles from the siphon while the shell opens and closes.
      float go = uExit > 0. ? uExit : uEnter;
      float t = go * 1.5 - .5 * m.rnd.x - .35 * m.at;
      float life = t / .55;
      float on = step(0., life) * step(life, 1.) * step(m.id, .55);
      m.p = m.home + vec2(.16 * sin(m.id * 70. + life * 6.), .15 + 1.5 * life * (.5 + .5 * m.rnd.y));
      m.color = vec4(vec3(.72, .95, 1.), on * .85 * sin(PI * sat(life)));
      m.size = 3. + 7. * m.rnd.y * m.rnd.y;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      float ring = exp(-squared((r - .78) * 9.)), dot_ = exp(-14. * dot(uv - vec2(-.3, .35), uv - vec2(-.3, .35)));
      return vec4(1, 1, 1, (ring + .9 * dot_ + .08) * step(r, 1.));
    }`,
  },
};
