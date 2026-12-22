// The title of the scene, see ../README.md. A small drawing machine stands on
// every letter: three wheels, each on the rim of the last. Its pen of light
// writes the outline, enamel runs into it, and the wheels are packed away.
const wheels = 4;

export const epicycle = {
  face: 'display',
  size: 1.45,
  tracking: 0.04,
  rise: 1.35,
  hold: 1.5,
  press: 0.35,
  twist: 0.25,
  motes: 1300,
  solidMotes: true,
  pose: `void pose(inout Pose o) {
    // Each letter rides on a circle of its own, larger when the bass is up.
    float a = uTime * (.7 + .5 * hash(o.i)) + o.i * 2.4;
    float calm = ramp(.6, 1., uEnter) * (1. - uExit);
    o.move = vec2(cos(a), sin(a)) * (.012 + .02 * uBass) * calm + vec2(0., .05 * crest(o.mark.x, .5));
    // They leave one after the other, wound off along a wheel.
    float g = ramp(.35 * o.at, .6 + .4 * o.at, uExit) * uTake.w;
    o.angle = -1.9 * g;
    o.size = vec2(1. - .55 * g);
    o.move += vec2(sin(1.9 * g) * .7, (1. - cos(1.9 * g)) * .55);
    o.alpha = (1. - ramp(.5, .95, g)) * step(.001, uEnter);
  }`,
  lib: `
  float drawn(Ink i) { return written(i, sat(uEnter * 1.35) * 1.02, 2.4); }
  float poured(Ink i) { return ramp(.35 + .25 * i.at, .62 + .3 * i.at, uEnter); }`,
  under: `vec4 under(Ink i) {
    float here = mix(1., ramp(.05, .5, uEnter), uTake.w);
    float a = max(.9 * halo(i, .075), .55 * halo(i, .24)) * here;
    vec3 glow = mix(uLight, vec3(1., .7, .35), .5) * .3 * halo(i, .09) * (.3 + .8 * uFlash + crest(i.p.x, .7));
    return vec4(uBed * .1 * a + glow * here, a) * uTake.w;
  }`,
  body: `vec4 body(Ink i) {
    float line_ = mix(1., drawn(i), uTake.w), fill_ = mix(1., poured(i), uTake.w);
    vec3 normal = relief(i, .8), l = lamp(i);
    // Engine turning under the enamel: waves on rays from the foot of the letter.
    vec2 o = i.q - vec2(0., -.25);
    float r = length(o), a = atan(o.x, o.y);
    float wave = sin(r * 60. + 1.6 * sin(a * 26.));
    vec4 c = strand(i.i * 5. + 1., i.s * .35 + uTime * .02, i.n);
    vec3 own = mix(uTone, uFlare, .5 + .5 * sin(i.at * 5. + uTime * .3));
    vec3 tone = mix(vivid(c, 1.), own / max(.2, max(own.r, max(own.g, own.b))), .4);
    tone = mix(tone, vec3(.42, .78, 1.), .35);
    float fan = .5 + .5 * cos(3. * a - uTime * .7 + .4 * wave + i.i);
    vec3 enamel = mix(tone, vec3(1., .98, .93), .3 + .3 * fan) * (.95 + .05 * wave) * (.82 + .33 * max(0., dot(normal, l)));
    // Gold leaf runs in where the beat passes.
    float crumple = noise(i.q * 24. + i.i * 7.);
    vec3 gold = mix(vec3(.93, .56, .15), vec3(1., .88, .52), sat(.25 + .7 * crumple + .5 * dot(normal.xy, l.xy)));
    vec3 face = mix(enamel, gold * 1.05, smoothstep(.25, .6, crest(i.p.x, .45)));
    face += vec3(1., .96, .88) * shine(normal, l, 50.) * (.45 + .6 * uFlash);
    // The wire: wet light first, then a round rim of gold.
    float rim = 1. - ramp(.022, .034, i.d);
    vec3 wire = vec3(1., .74, .3) * (.7 + .8 * squared(.5 + .5 * sin(normal.x * 4. + normal.y * 5. + uTime)));
    wire = mix(vec3(1., .93, .78) * 1.3, wire, fill_);
    wire += vec3(1., .85, .55) * 1.2 * crest(i.p.x, .5);
    vec3 col = mix(face, wire, rim);
    float a_ = solid(i, .014) * line_ * mix(rim, 1., fill_) * uTake.w;
    return vec4(col * a_, a_);
  }`,
  mote: `void mote(inout Mote m) {
    float k = floor(m.id * 1300.), who = floor(k / ${wheels}.), n = mod(k, ${wheels}.);
    float unit = uStage.w / max(.7, uStage.y / 720.);
    if (who < uLine.y) {
      // One wheel on the rim of another, over the letter they draw.
      vec4 at = letter(who);
      float q = uEnter * 1.25 - .25 * at.x / max(uLine.x, .1);
      float show = ramp(.0, .12, q) * (1. - ramp(.72, .95, q)) * uTake.w;
      vec2 p = vec2(at.x, at.z + .34);
      float r = .3, a = 0.;
      for (int j = 0; j < ${wheels}; j++) {
        float f = float(j);
        a = (5. + 6. * f) * (mod(f, 2.) < .5 ? 1. : -1.) * q + who * 1.7 + f * 2.;
        if (f >= n) break;
        p += vec2(cos(a), sin(a)) * r;
        r *= .56;
      }
      m.p = p;
      m.angle = a;
      m.kind = 1.;
      m.size = r * 2.5 * unit * (1. + .15 * uFlash);
      m.color = vec4(mix(vec3(1., .72, .32), mod(n, 2.) < .5 ? vec3(1.) : uTone + .35, .25), show);
      return;
    }
    // Sparks where the pen is writing, and gold dust as the letters leave.
    float len = letter(m.i).w, count = max(uLine.y, 1.);
    float t = (sat(uEnter * 1.35) * 1.02 * 3.4 - m.i / count) / 2.4 * (len + .06) - m.s;
    float wet = exp(-squared((t - .05) / .1)) * step(uEnter, .99);
    float g = ramp(.35 * m.at, .6 + .4 * m.at, uExit), dust = 4. * g * (1. - g) * step(.45, m.rnd.x);
    float a = m.id * 377. + uTime;
    m.p = m.home + vec2(cos(a), sin(a)) * (.05 * wet * m.rnd.y + .5 * g * m.rnd.y) + vec2(.5 * g, .3 * g * g);
    m.kind = 0.;
    m.color = vec4(mix(vec3(1., .84, .5), vivid(strand(m.i * 5. + 1., m.s, m.n), 1.), .3) * 1.2, max(wet, dust) * uTake.w);
    m.size = 2. + 3. * m.rnd.y;
  }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
    float r = length(uv), a = atan(uv.y, uv.x);
    if (kind < .5) return vec4(vec3(1.), smoothstep(1., .1, r));
    // A toothed wheel with one arm and a jewel.
    float e = max(fwidth(uv.x) * 1.4, .01);
    float tooth = .035 * clamp(cos(a * 26.) * 2., -1., 1.);
    float ring = smoothstep(e, -e, abs(r - .8) - .075 - tooth * step(.8, r));
    float arm = smoothstep(e, -e, max(abs(uv.y) - .05, abs(uv.x - .4) - .4));
    float boss = smoothstep(e, -e, r - .13);
    float light = .62 + .5 * squared(cos(a - 2.2)) + .25 * smoothstep(.05, .0, abs(r - .8));
    return vec4(vec3(light), max(max(ring, arm), boss));
  }`,
};
