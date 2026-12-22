// The title of the scene, see ../README.md. Skywriting that turned into weather:
// small clouds gather along the strokes, swell into letters with a lit and a
// shaded side, and the wind takes them away again from one end.
const billow = `
  // Round swellings side by side: height, and the way it slopes.
  vec3 swell(vec2 p) {
    vec2 i = floor(p - .5), best = vec2(0);
    float near = 9.;
    for (int k = 0; k < 4; k++) {
      vec2 g = i + vec2(k & 1, k >> 1);
      vec2 d = g + .5 + .42 * (vec2(hash(g), hash(g + 37.)) - .5) - p;
      float r = dot(d, d);
      if (r < near) { near = r; best = d; }
    }
    return vec3(1. - min(1., near * 1.6), best);
  }`;

export const cumulus = {
  face: 'round',
  size: 1.5,
  tracking: 0.055,
  align: 0.5,
  rise: 1.2,
  hold: 1.5,
  fall: 1.2,
  press: 0.3,
  motes: 1500,
  solidMotes: true,
  pose: `void pose(inout Pose o) {
    // They float, each on its own air, and swell when a crest goes by.
    float out_ = ramp(.45 * (1. - o.at), .55 + .45 * (1. - o.at), uExit) * uTake.w;
    o.move.y = .022 * sin(uTime * .9 + o.i * 1.3) + .05 * crest(o.mark.x, .8);
    o.move += vec2(.9, .16) * out_ * out_;
    o.angle = .018 * sin(uTime * .7 + o.i * 2.1) - .12 * out_;
    o.size = vec2(1. + .05 * crest(o.mark.x, .8) + .35 * out_, 1. + .07 * crest(o.mark.x, .8));
    o.alpha = mix(uTake.w, 1., step(.99, uTake.w));
  }`,
  lib: `${billow}
    // How far the cloud has grown over this place, in ems.
    float grown(Ink i) {
      float q = ramp(.5 * i.at, .5 + .5 * i.at, uEnter), out_ = ramp(.45 * (1. - i.at), .55 + .45 * (1. - i.at), uExit);
      float lump = noise(i.q * 5. + i.i * 7.);
      return i.d - .2 * (1. - q) * (.7 + .6 * lump) - .24 * out_ * (.5 + lump) - step(uEnter, 0.) - step(1., uExit);
    }`,
  under: `vec4 under(Ink i) {
    float here = ramp(.35 * i.at, .55 + .45 * i.at, uEnter) * (1. - ramp(.4 * (1. - i.at), .5 + .4 * (1. - i.at), uExit));
    // Deep blue air around them, and their shadow lower down.
    float a = max(.86 * halo(i, .085), .5 * exp(-max(0., -field(vField + vec2(-.03, -.09)).x) / .05)) * here;
    vec3 deep = mix(uBed * .25, vec3(.02, .11, .36), .85);
    return vec4(deep * a, a);
  }`,
  body: `vec4 body(Ink i) {
    vec2 drift = vec2(uTime * .02, 0.);
    vec3 big = swell(i.q * 7.5 + i.i * 3.7 + drift), fine = swell(i.q * 17. + i.i * 5.1 - drift);
    float d = grown(i) + .02 * (big.x - .45) + .009 * (fine.x - .5) + .026;
    vec3 normal = relief(i, 1.);
    normal = normalize(normal + vec3(-(big.yz * .75 + fine.yz * .4), 0.));
    vec3 toLamp = normalize(vec3(lamp(i).xy + vec2(0., .45), .55));
    float facing = sat(.5 + .62 * dot(normal, toLamp));
    vec4 live = strand(i.i * 5. + 2., i.s * .3, i.n);
    vec3 warm = mix(vec3(1., .985, .95), uLight / max(.2, max(uLight.r, max(uLight.g, uLight.b))), .3);
    vec3 shade = mix(vec3(.5, .62, .86), uTone, .22);
    vec3 c = mix(shade, warm * 1.06, ease(facing) * (.72 + .28 * big.x));
    c = mix(c, vivid(live, 1.) * lum(c) * 1.1, .16 * step(.04, lum(live.rgb)));
    // The silver edge on the side of the light.
    c += warm * .3 * exp(-squared((d - .012) / .014)) * sat(.4 + dot(normal.xy, toLamp.xy));
    c += uFlare * .3 * crest(i.p.x, .5) + warm * .1 * uFlash;
    float a = smoothstep(0., .016 + i.aa, d);
    return vec4(c * a, a);
  }`,
  mote: `void mote(inout Mote m) {
    // Little clouds blow in from the left and become the strokes. At the end they
    // go on to the right.
    float lag = .5 * m.at + .2 * m.rnd.x;
    float inn = ramp(lag, lag + .3, uEnter), out_ = ramp(.45 * (1. - m.at) + .1 * m.rnd.x, .7 + .3 * m.rnd.x, uExit);
    float away = max(1. - inn, out_);
    vec2 from = vec2(-1.1 - .9 * m.rnd.x, .35 * (m.rnd.y - .5) + .12 * sin(m.id * 60. + uTime));
    vec2 to = vec2(1.2 + 1.6 * m.rnd.x, .3 * m.rnd.y + .1 * sin(m.id * 80. + uTime));
    m.p = m.home + (out_ > 0. ? to * out_ : from * (1. - inn));
    vec4 live = strand(m.i * 5. + 4., m.s, m.n);
    vec3 c = mix(vec3(.97, .98, 1.), vivid(live, 1.), .15 * step(.04, lum(live.rgb)));
    float show = smoothstep(0., .14, away) * smoothstep(1., .7, away) * step(m.rnd.y, .75);
    m.color = vec4(c, .8 * show * uTake.w);
    m.size = 9. + 15. * m.rnd.y;
    m.angle = 6.3 * m.id * 9.;
  }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
    float a = atan(uv.y, uv.x), r = length(uv) * (1.12 + .1 * sin(a * 5.));
    return vec4(vec3(.84 + .16 * smoothstep(.7, -.3, r)), .85 * smoothstep(1., .45, r));
  }`,
};
