// Letters are tiles. A front runs along the word and figure and ground change
// places behind it: pale letters in a dark plate become dark letters in a pale
// one. Between the two lies a band of diamonds, as on the wall.
export const tessera = {
  face: 'engraved',
  size: 1.5,
  tracking: 0.05,
  rise: 1.05,
  hold: 1.6,
  press: 0.3,
  motes: 1300,
  solidMotes: true,
  pose: `void pose(inout Pose o) {
    // Each comes in from above, large, and snaps into its place.
    float n = max(uLine.y, 1.), q = sat(uEnter * 1.9 - .9 * o.i / n), g = sat(uExit * 1.9 - .9 * o.i / n);
    float way = mod(o.i, 2.) < .5 ? 1. : -1., up = 1. - back(q);
    o.move += vec2(.3 * way, .75) * up * uTake.w;
    o.angle += .5 * way * up * uTake.w;
    o.size *= 1. + .5 * max(0., up) * uTake.w;
    // It leaves as it flew: half of them left and up, the others right and down.
    float s = g * g;
    o.move += vec2(-way * 1.7, way * .8) * s * uTake.w;
    o.angle += way * .7 * s * uTake.w;
    o.size.x *= mix(1., cos(5. * s), .8 * uTake.w);
    o.move.y += .035 * crest(o.mark.x, .5);
    o.alpha = ramp(0., .35, q) * (1. - ramp(.55, 1., g));
  }`,
  lib: `
    // 0 in front of the front, 1 behind it. The border is made of diamonds.
    float turned(vec2 p) {
      float x = p.x / max(uLine.x, .1), run = mod(uAge * .23 + uWave.x * .04, 2.);
      float at = run < 1. ? run : run - 1.;
      vec2 k = vec2(p.x * 1. - p.y * 1.25, p.x * 1. + p.y * 1.25) * 3.4;
      float check = mod(floor(k.x) + floor(k.y), 2.);
      vec2 mid = floor(k) + .5;
      float cell = (mid.x + mid.y) / 6.8 / max(uLine.x, .1);
      float swept = smoothstep(-.02, .02, mix(-.25, 1.25, ease(at * 1.6)) - cell + .11 * (check - .5));
      return run < 1. ? swept : 1. - swept;
    }
    vec3 pale(Ink i) {
      vec4 c = strand(i.i * 5. + 1., i.s * .35 + uTime * .02, i.n);
      return mix(vec3(.99, .93, .79), vivid(c, 1.), .2);
    }
    vec3 dark(Ink i) {
      vec4 c = strand(i.i * 5. + 3., i.s * .35 - uTime * .02, i.n);
      return mix(uTone * vec3(.05, .09, .22) + vec3(.01, .02, .06), vivid(c, 1.) * vec3(.08, .12, .2), .45);
    }
    vec3 wire(vec3 normal, vec3 l) {
      float s = .5 + .5 * sin(normal.x * 4. + normal.y * 5. + uTime * .6);
      return vec3(1., .69, .25) * (.4 + .9 * s * s) + vec3(1., .92, .75) * shine(normal, l, 30.) * .8;
    }`,
  under: `vec4 under(Ink i) {
    const float rim = .15;
    vec2 g = vec2(field(vField + vec2(.02, 0)).x - field(vField - vec2(.02, 0)).x, field(vField - vec2(0, .02)).x - field(vField + vec2(0, .02)).x);
    float plate = sat((i.d + rim) / i.aa + .5);
    float shade = .75 * exp(-max(0., -i.d - rim) / .06);
    float flip = turned(i.p);
    vec3 c = mix(dark(i), pale(i) * .92, flip);
    // The plate falls away towards its edge.
    float slope = ramp(-rim, -rim + .06, i.d);
    c *= .55 + .45 * slope;
    c += mix(vec3(1., .69, .25), vec3(.2, .12, .05), flip) * .35 * exp(-squared((i.d + .085) / .008));
    vec4 o = vec4(uBed * .1 * shade, shade);
    return mix(o, vec4(c, 1.), plate) * uTake.w;
  }`,
  body: `vec4 body(Ink i) {
    float flip = turned(i.p);
    vec3 normal = relief(i, .75), l = lamp(i);
    vec3 c = mix(pale(i), dark(i), flip);
    float lit = .62 + .5 * max(0., dot(normal, l));
    c *= lit;
    // Feathers on the pale ones, scales on the dark.
    float barb = smoothstep(.0, .5, sin(i.s * 62. + abs(i.n) * 7.)) * ramp(.1, .5, abs(i.n));
    vec2 k = vec2(i.s * 13., i.n * 2.6);
    k.x += .5 * mod(floor(k.y), 2.);
    float arc = exp(-squared((length(fract(k) - vec2(.2, .5)) - .5) / .09));
    c = mix(c, mix(vec3(.3, .13, .06), vec3(1., .72, .3), flip), mix(barb * .2, arc * .3, flip));
    c += vec3(1., .96, .88) * shine(normal, l, 70.) * (.35 + .8 * uFlash);
    float line_ = 1. - smoothstep(.007, .007 + i.aa * 1.4, abs(i.d - .002));
    float run = crest(i.p.x, .7);
    c = mix(c, wire(normal, l) * (1. + 1.4 * run), line_);
    c += vec3(1., .75, .35) * .22 * run;
    // The snap: gold runs through the joint as the letter lands.
    float q = uEnter * 1.9 - .9 * i.i / max(uLine.y, 1.);
    c += vec3(1., .74, .3) * .9 * exp(-squared((q - 1.02) / .1)) * (1. - ramp(.94, 1., uEnter));
    float a = solid(i, .012) * uTake.w;
    return vec4(c * a, a);
  }`,
  mote: `void mote(inout Mote m) {
    // A flock and a school bring the letters and take them away again.
    float inn = sat(uEnter * 1.7 - .7 * m.at), out_ = sat(uExit * 1.5 - .5 * m.at);
    float away = max(1. - inn, out_), fish = step(.5, m.rnd.x), way = fish > .5 ? 1. : -1.;
    float t = uTime * .8 + m.id * TAU * 7.;
    vec2 far = vec2(-way * (1.2 + 2.6 * m.rnd.y), way * -.75 + .5 * sin(m.id * 91.)) * (uExit > 0. ? -1. : 1.);
    float e = away * away;
    m.p = m.home + far * e + .12 * vec2(sin(t), cos(t * 1.3)) * away;
    m.kind = fish;
    m.angle = way * .25 * sin(t);
    m.size = 7. + 5. * m.rnd.y;
    float show = step(m.rnd.y, .55) * smoothstep(0., .12, away) * (1. - smoothstep(.8, 1., away));
    vec3 c = fish > .5 ? mix(uTone * .5, vec3(.1, .45, .55), .5) : vec3(.98, .92, .8);
    m.color = vec4(c, show * uTake.w);
  }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
    float d;
    if (kind > .5) {
      vec2 p = uv * vec2(1., 1.) - vec2(.18, 0);
      d = max(length(p * vec2(1., 1.75)) - .68, -9.);
      d = min(d, max(abs(uv.y) - (-uv.x - .38) * .85, -uv.x - .95));
      d = max(d, .1 - length(uv - vec2(.55, .1)));
    } else {
      float wing = abs(uv.y);
      d = max(abs(uv.x - .1 - .35 * wing) - .3 * (1. - wing) - .04, wing - .95);
      d = min(d, max(abs(uv.y) - .13, abs(uv.x) - .9));
    }
    return vec4(1, 1, 1, smoothstep(.06, -.06, d));
  }`,
};
