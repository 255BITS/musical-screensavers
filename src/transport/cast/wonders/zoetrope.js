// The title rides on the drum. It comes round too fast to read, a smear, until
// the strobe catches it. After that every letter is one phase of the same hop,
// carved in ivory with an enamel inlay, and each pulse hands the phase on to
// the next letter. One letter is gilt, and the gilding goes round.
const strobe = `
    float pulse() { return floor(uTime * 13.); }
    // How far along the ring the line still has to go, seen once per pulse.
    float ride() {
      float q = 1. - sat(uEnter * 1.08), e = uExit;
      float t = (uLine.x * .5 + 2.2) * (q * q * (2. - q) - e * e * (2. - e));
      return mix(t, floor(t * 4.) * .25, .6 * step(abs(t), .8));
    }
    float haste() { return sat(1.15 - uEnter * 1.5) + ramp(.12, .8, uExit); }
    float seen() { return ramp(0., .22, uEnter) * (1. - ramp(.72, 1., uExit)); }
    float gilt(float i) { return 1. - step(.5, abs(mod(floor(pulse() / 3.), max(uLine.y, 5.)) - i)); }`;

export const zoetrope = {
  face: 'stone',
  size: 1.25,
  tracking: 0.05,
  rise: 1.1,
  hold: 1.6,
  press: 0.35,
  twist: 0.2,
  wake: 'chronos',
  motes: 700,
  pose: `${strobe}
  void pose(inout Pose o) {
    float hop = fract((pulse() - o.i * 3.) / 13.);
    float up = max(0., sin(hop * TAU));
    float calm = 1. - sat(haste());
    o.move = vec2(ride(), up * (.045 + .06 * uBass) * calm);
    float land = max(0., -sin(hop * TAU - .5));
    o.pivot = vec2(0);
    o.size = vec2(1. + .035 * land * calm, 1. + (.035 * up - .05 * land) * calm);
    o.angle = .05 * cos(hop * TAU) * calm;
  }`,
  lib: `${strobe}
  // Letters that pass faster than the eye leave their mean behind.
  float smear(Ink i, float grow) {
    float wide = .16 * sat(haste()), sum = 0.;
    for (int k = 0; k < 4; k++) {
      float x = (float(k) - 1.5) * .667;
      float d = field(vField + vec2(x * wide, 0)).x;
      sum += sat((d + grow) / (i.aa + .12 * wide) + .5);
    }
    return sum * .25;
  }`,
  under: `vec4 under(Ink i) {
    float a = (.66 * halo(i, .13) + .3 * halo(i, .035)) * seen() * (1. - .6 * sat(haste()));
    return vec4(uBed * .12 * a, min(a, .93));
  }`,
  body: `vec4 body(Ink i) {
    float fast = sat(haste());
    vec3 normal = relief(i, .45), light = lamp(i);
    float gold = gilt(i.i);
    vec4 c = strand(i.i * 5. + 2., i.s * .35 + .1 * i.i, i.n);
    vec3 enamel = mix(vivid(c, 1.), uFlare, .4);
    float grain = noise(vec2(i.p.x * 9., i.p.y * 70.));
    vec3 ivory = vec3(1., .95, .83) * (1. + .08 * grain);
    vec3 brass = mix(vec3(1., .66, .2), uLight, .2);
    // The inlay lies along the middle of each stroke.
    float inlay = (1. - ramp(.3, .42, abs(i.n))) * ramp(.028, .045, i.d);
    float seam = ramp(.26, .34, abs(i.n)) * (1. - ramp(.42, .52, abs(i.n))) * ramp(.028, .045, i.d);
    float lit = .7 + .42 * max(0., dot(normal, light));
    vec3 col = mix(ivory, brass * 1.05, gold);
    col = mix(col, mix(enamel * .82, vec3(.42, .19, .05), gold), inlay * .86);
    col = mix(col, brass * .8, .7 * seam * (1. - gold));
    // A gilded edge, bright on the side of the lamp.
    float rim = 1. - ramp(.006, .024, i.d);
    col = mix(col, brass * (.75 + .5 * max(0., dot(normal.xy, light.xy))), rim * .85);
    col = col * lit + shine(normal, light, 34.) * (.3 + .5 * gold) * vec3(1., .93, .8);
    col += crest(i.p.x, .5) * .3 * vec3(1., .85, .6);
    // Too fast to see, all of it has one color, in streaks.
    vec3 mean = mix(ivory, enamel, .35) * (.62 + .5 * noise(vec2(i.p.y * 46., 1.)));
    col = mix(col, mean, fast);
    float a = smear(i, 0.) * seen() * (1. - .35 * fast);
    return vec4(col * a, a);
  }`,
  mote: `${strobe}
  void mote(inout Mote m) {
    // Sparks of the strobe hang where a letter was, one set for each pulse.
    float life = fract(m.id * 7.3 + uTime * .45), fast = sat(haste());
    float side = m.rnd.x - .5;
    m.p = m.home + vec2(ride() + side * (.1 + 1.5 * fast * m.rnd.y), .05 + .55 * life * m.rnd.y);
    vec3 c = vivid(strand(m.i * 5. + 2., m.rnd.y, m.n), 1.);
    m.color = vec4(mix(vec3(1., .8, .45), c, .4), seen() * (1. - life) * (.12 + .6 * fast + .4 * uFlash) * step(.6, m.rnd.x + .4 * fast));
    m.size = 1.3 + 1.6 * m.rnd.y;
  }`,
};
