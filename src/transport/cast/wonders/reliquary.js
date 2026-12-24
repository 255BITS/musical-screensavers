// The title of the reliquary, see ../README.md. Dust turns in the dark, falls
// into letters cut as deep as a tomb's, glows there and cools to stone. At the
// end the stone heats, cracks and goes back to the dust.
const cooling = `
  // How far the stone has formed here, and how hot it still is.
  vec2 stoneAt(float grain, float at) {
    float set = ramp(.0, .3, uEnter * 1.25 - .42 * at - .2 * grain);
    float cool = ramp(.3, 1., uEnter * 1.35 - .3 * at + .12 * grain);
    float gone = ramp(.0, .3, uExit * 1.45 - .4 * at - .72 * grain);
    float warm = ramp(.0, .4, uExit * 1.5 - .35 * at);
    return vec2(set * (1. - gone), max(1. - cool, warm));
  }`;

export const reliquary = {
  face: 'blackletter',
  size: 1.42,
  tracking: 0.02,
  rise: 1.25,
  hold: 1.5,
  fall: 1.3,
  motes: 2600,
  pose: `void pose(inout Pose o) {
    float away = 1. - ease(uEnter);
    o.move.y = .05 * away * sin(o.i * 2.1) + .012 * crest(o.mark.x, .8);
    o.alpha = step(.001, uEnter) * (1. - step(1., uExit));
  }`,
  lib: cooling,
  under: `vec4 under(Ink i) {
    float grain = smoothstep(.2, .72, fbm(i.p * 8. + 3.));
    vec2 s = stoneAt(grain, i.at);
    float deep = halo(i, .09), far = halo(i, .3);
    vec3 glow = vec3(1., .26, .05) * s.y * s.x * (.5 * deep + .2 * far) + uTone * .06 * far * s.x;
    return vec4(uBed * .1 * deep + glow, (.72 * deep + .25 * far) * s.x);
  }`,
  body: `vec4 body(Ink i) {
    float grain = smoothstep(.2, .72, fbm(i.p * 8. + 3.));
    vec2 s = stoneAt(grain, i.at);
    // A ridge along the middle of every stroke, as a chisel leaves it.
    vec3 cut = relief(i, .0);
    vec3 ridge = normalize(vec3((relief(i, 1.).xy) * 1.15, 1.));
    float h = fbm(i.p * 9.), hx = fbm(i.p * 9. + vec2(.35, 0.)), hy = fbm(i.p * 9. + vec2(0., .35));
    vec3 n = normalize(ridge + cut * .4 + vec3(h - hx, h - hy, 0.) * .9);
    vec3 l = lamp(i);
    float lit = max(0., dot(n, normalize(l + vec3(-.35, .55, 0.))));
    vec4 c = strand(i.i * 5. + 2., i.s * .5, i.n * .7);
    vec3 stone = mix(vec3(.93, .87, .77), vivid(c, .8), .22);
    float vein = smoothstep(.05, .0, abs(fbm(i.p * 2.6 + 9.) + .35 * h - .62));
    stone *= mix(1., .55, vein) * (.78 + .3 * h);
    vec3 col = stone * (.3 + .78 * lit) + uTone * .3 * squared(max(0., dot(n, normalize(vec3(.7, -.6, .25)))));
    col += vec3(1., .92, .8) * shine(n, l, 40.) * (.35 + .5 * uFlash);
    // Songs run through the veins, and heat fills everything.
    float beat = crest(i.p.x, .55);
    col += vec3(1., .3, .07) * vein * (.1 + 1.1 * beat + .3 * uFlash);
    float hot = s.y * (1.25 - .55 * h);
    col = mix(col, vec3(1., .2, .02) * (.25 + hot) + vec3(.9, .6, .3) * smoothstep(.55, 1.2, hot), smoothstep(.02, .6, hot));
    float a = solid(i, .01) * smoothstep(.0, .5, s.x);
    return vec4(col * a, a);
  }`,
  mote: `void mote(inout Mote m) {
    float r = m.rnd.x;
    float in_ = ramp(.02 + .2 * r, .42 + .3 * r, uEnter * 1.2 - .28 * m.at);
    float out_ = ramp(.05 + .25 * r, 1., uExit * 1.15 - .1 * m.at);
    // Two arms of a galaxy, wound about the middle of the line.
    float far = sqrt(m.rnd.y), arm = floor(m.id * 2.);
    float turn_ = 3.14159 * arm + 4.2 * far + (r - .5) * 1.3 + .5 * sin(m.id * 917.) + uTime * .35;
    vec2 disc = vec2(uLine.x * .5, .3) + vec2(cos(turn_) * uLine.x * .62, sin(turn_) * 1.05) * (.12 + far);
    float away = max(1. - in_, out_);
    m.p = mix(m.home, disc, away) + vec2(0., .3 * sin(3.14159 * away) * (r - .3));
    float seen = smoothstep(0., .1, away) * (1. - smoothstep(.8, 1., out_)) * smoothstep(0., .16, uEnter);
    vec3 ember = mix(vec3(1., .34, .08), vec3(1., .78, .5), r);
    m.color = vec4(mix(ember, mix(uTone, vec3(1.), .3), smoothstep(.3, .9, away) * step(.45, m.rnd.y)), .8 * seen);
    // At rest a few still smoulder and rise.
    float up = fract(uTime * (.1 + .1 * r) + m.id * 13.);
    if (m.id > .93 && away < .01) {
      m.p = m.home + vec2(.05 * sin(up * 9. + m.id * 40.), .55 * up);
      m.color = vec4(ember, .55 * sin(3.14159 * up));
    }
    m.size = 1.5 + 2.4 * m.rnd.y * m.rnd.y;
  }`,
};
