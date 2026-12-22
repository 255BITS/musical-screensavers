// The title of the scene, see ../README.md. It is woven in as a name is woven
// into a ribbon: pick by pick from the foot upwards, each in the way the
// shuttle flies, silk warp over the letters and dyed weft around them. At the
// end the picks are drawn out again, left and right by turns.
const picks = `
    const float dense = 26.;
    float lowest() { return uLine.w > 1.5 ? -.72 : -.2; }
    float highest() { return uLine.w > 1.5 ? 1.42 : .92; }
    // 0..1: how far row y is woven, and how far it has been drawn out.
    float woven(float y) {
      float at = (y - lowest()) / (highest() - lowest());
      return sat((uEnter * 1.18 - at) / .16);
    }
    float drawn(float y) {
      float at = (y - lowest()) / (highest() - lowest());
      return sat((uExit * 1.3 - (1. - at)) / .28);
    }
    // Is this place of the row there already?
    float present(vec2 p) {
      float row = floor(p.y * dense), way = mod(row, 2.) < .5 ? 1. : -1.;
      float x = p.x / max(uLine.x, .1);
      if (way < 0.) x = 1. - x;
      float in_ = woven((row + .5) / dense) * 1.3 - .15, out_ = drawn((row + .5) / dense) * 1.3 - .15;
      return smoothstep(-.03, .03, in_ - x) * (1. - smoothstep(-.03, .03, out_ - x));
    }`;

export const loom = {
  face: 'storybook',
  size: 1.5,
  tracking: 0.035,
  perch: 0.9,
  rise: 1.2,
  hold: 1.6,
  fall: 1.15,
  press: 0.25,
  motes: 1500,
  pose: `void pose(inout Pose o) {
      // The warp under the word swings when a note strikes it.
      float hit = crest(o.mark.x, .45);
      o.move.y = .045 * hit * sin(uTime * 17. + o.i) + .012 * sin(uTime * 1.1 + .7 * o.i);
      o.angle = .025 * hit * sin(uTime * 13. + 2. * o.i);
      o.alpha = uEnter >= 1. && uExit <= 0. ? uTake.w : 1.;
    }`,
  warp: `vec2 warp(vec2 p, Pose o) {
      // Cloth is never quite flat.
      float wave = sin(p.x * 1.3 - uTime * .9) * .02 * (1. + 1.5 * uBass);
      return p + vec2(0., wave * uTake.w);
    }`,
  lib: `${picks}
    vec3 dyed(Ink i) {
      vec4 c = strand(floor(i.p.y * dense) * .5 + 3., i.p.x * .22, sin(i.p.x * 1.7));
      vec3 own = mix(uTone, vivid(c, .8), step(.05, lum(c.rgb)) * .6);
      return own / max(.35, lum(own)) * .16;
    }
    // One crossing of the cloth: color, and light on the thread that is on top.
    vec4 cross_(Ink i, float over, vec3 silk, vec3 weft) {
      vec2 k = i.p * dense, id = floor(k), f = fract(k) * 2. - 1.;
      float near = 1. - smoothstep(.28, .62, i.aa * dense);
      float rank = mod(id.x * 3. + id.y, 8.);
      bool warp = rank < over * 8.;
      float across = warp ? f.x : f.y, along = warp ? f.y : f.x;
      float round_ = sqrt(max(0., 1. - across * across * .94));
      float twist = .5 + .5 * sin(6.283 * ((warp ? k.y : k.x) * 1.5 + across * .5));
      float lit = (.5 + .55 * round_) * (1. - .22 * along * along) * (.94 + .1 * twist);
      vec3 close = (warp ? silk : weft) * lit;
      return vec4(mix(mix(weft, silk, over) * .92, close, near), near);
    }`,
  under: `vec4 under(Ink i) {
      // The ribbon: dark weft around the letters, a gold thread at its edge.
      const float rim = .135;
      float here = present(i.p);
      float plate = sat((i.d + rim) / i.aa + .5) * here;
      float shade = .7 * exp(-max(0., -i.d - rim) / .07) * here;
      vec3 c = cross_(i, .12, uTone * .4 + .03, dyed(i)).rgb;
      c *= .75 + .25 * ramp(-rim, -rim + .07, i.d);
      float cord = exp(-squared((i.d + rim - .022) / .011));
      float strand_ = .6 + .4 * sin((i.p.x + i.p.y) * 90.);
      c = mix(c, vec3(1., .66, .22) * (.55 + .5 * strand_ + .8 * crest(i.p.x, .5)), cord);
      vec4 o = vec4(uBed * .1 * shade, shade);
      return mix(o, vec4(c, 1.), plate * .96) * uTake.w;
    }`,
  body: `vec4 body(Ink i) {
      vec4 own = strand(i.i * 5. + 2., i.s * .35 + uTime * .015, i.n);
      vec3 silk = mix(vec3(1., .95, .84), mix(uFlare, vivid(own, 1.), .5), .16);
      vec3 weft = mix(vec3(.98, .72, .36), vivid(own, 1.), .35);
      // Fuller in the middle of a stroke, bound more often at its edge.
      float over = mix(.62, .9, ramp(.0, .05, i.d));
      vec4 thread = cross_(i, over, silk, weft);
      vec3 normal = relief(i, .8), l = lamp(i);
      vec3 c = thread.rgb * (.8 + .36 * max(0., dot(normal, l)));
      // Silk shines in a line across all its threads, and the line wanders.
      float sheen = exp(-squared((i.q.y - .32 + .22 * sin(uTime * .5 + i.p.x * .8)) / .13));
      c += silk * sheen * (.1 + .22 * uFlash) + .16 * shine(normal, l, 26.);
      float edge = smoothstep(.02, .008, i.d);
      c = mix(c, vec3(1., .72, .3) * 1.02, .75 * edge);
      c += vec3(1., .8, .5) * (.4 * crest(i.p.x, .4));
      // The pick that is just being laid is still bright.
      float fresh = woven(i.p.y);
      c += uFlare * .7 * step(.001, fresh) * (1. - ramp(.75, 1., fresh));
      float a = solid(i, .013) * present(i.p) * uTake.w;
      return vec4(c * a, a);
    }`,
  mote: `${picks}
    void mote(inout Mote m) {
      // Lint in the light, and the ends of the picks as they come and go.
      float row = floor(m.home.y * dense), way = mod(row, 2.) < .5 ? 1. : -1.;
      float in_ = woven(m.home.y), out_ = drawn(m.home.y);
      float busy = 4. * max(in_ * (1. - in_), out_ * (1. - out_));
      if (m.id < .72) {
        float q = out_ > 0. ? out_ : in_;
        float x = (way > 0. ? q : 1. - q) * uLine.x;
        m.p = vec2(mix(x, m.home.x, .12 * m.rnd.x), (row + .5) / dense);
        m.p += vec2(-way * .5 * m.rnd.x, .05 * sin(m.id * 700. + uTime * 9.)) * busy;
        m.color = vec4(mix(vec3(1., .82, .5), uFlare, m.rnd.y), busy * .55 * uTake.w);
        m.size = 1.6 + 1.6 * m.rnd.y;
        return;
      }
      float t = fract(m.rnd.x * 7. + uAge * (.05 + .06 * m.rnd.y));
      m.p = m.home + vec2(.16 * sin(uTime * .6 + m.id * 80.), .1 + .7 * t);
      float seen = in_ * (1. - out_) * sin(PI * t);
      m.color = vec4(vec3(1., .87, .62), seen * (.16 + .4 * uAir) * uTake.w);
      m.size = 1.4 + 1.2 * m.rnd.y;
    }`,
};
