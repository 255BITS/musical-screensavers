// The title of the scene, see ../README.md. Every letter is another world of
// the endless zoom, and goes on falling inside its own outline. The words come
// up out of the vanishing point and leave past the eye.
export const powers = {
  face: 'display',
  size: 1.5,
  rise: 1.15,
  hold: 1.7,
  fall: 1.1,
  press: 0.6,
  twist: 0.35,
  motes: 1500,
  pose: `void pose(inout Pose o) {
    // The same exponential zoom as the picture: from a point, and on beyond it.
    float in_ = ramp(0., 1., uEnter * 1.5 - .5 * abs(2. * o.at - 1.));
    float out_ = sat(uExit * 1.45 - .45 * abs(2. * o.at - 1.));
    float zoom = -5.2 * (1. - in_) + 2.1 * out_ * out_;
    float k = exp(zoom), a = -.5 * zoom * exp(-.3 * abs(zoom)) * step(zoom, 0.);
    vec2 mid = vec2(uLine.x * .5, .3), home = vec2(o.mark.x, o.mark.z) + o.pivot;
    o.move = mid + turn(a) * (home - mid) * k - home;
    o.size = vec2(k * (1. + .07 * crest(o.mark.x, .6)));
    o.angle = a + .02 * sin(uTime * .8 + 1.9 * o.i);
    o.move.y += .02 * sin(uTime * .9 + 1.3 * o.i);
    o.alpha = sat(1. - 1.25 * out_) * ramp(0., .12, uEnter);
  }`,
  lib: `
  // Dots on a jittered grid: distance to the nearest, and its name.
  vec2 dots(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float h = hash(i + 3.7);
    return vec2(length(f - .5 - .22 * (vec2(h, fract(h * 17.)) - .5)), h);
  }
  // One world at one magnification.
  vec3 world(float kind, vec2 p, Ink i) {
    vec2 g = dots(p);
    float n = noise(p * 1.3);
    if (kind < 1.) {            // the star
      float fire = 1. - abs(2. * noise(p * 1.7 + n + uTime * .2) - 1.);
      return mix(vec3(.95, .3, .03), vec3(1., .86, .5), fire * fire) * (.75 + .4 * smoothstep(.6, .2, g.x));
    } else if (kind < 2.) {     // the town at night
      vec2 e = abs(fract(p) - .5);
      float road = smoothstep(.36, .46, max(e.x, e.y));
      float lit = step(.35, hash(floor(p * 3.) + 9.));
      return mix(mix(vec3(.16, .24, .58), vec3(1., .88, .62), .95 * lit * step(max(abs(fract(p.x * 3.) - .5), abs(fract(p.y * 3.) - .5)), .33)), vec3(1., .62, .2), road);
    } else if (kind < 3.) {     // the petal
      float vein = smoothstep(.82, 1., abs(sin(i.n * 7. + .6 * n)));
      return mix(vec3(1., .3, .5), vec3(1., .76, .55), sat(.5 + .5 * n - .4 * i.n)) * (1. - .22 * vein);
    } else if (kind < 4.) {     // the seeds
      vec3 c = mix(vec3(.62, .74, .14), vec3(1., .74, .16), step(.45, g.y));
      return mix(vec3(.24, .12, .03), c * (1.25 - 1.1 * g.x), smoothstep(.47, .4, g.x));
    } else if (kind < 5.) {     // the cell
      float thread = smoothstep(.14, .0, abs(noise(p * 1.4) - .5));
      return mix(vec3(.03, .42, .5) + vec3(.45, .85, .75) * thread, vec3(1., .42, .46), smoothstep(.34, .28, g.x) * step(.55, g.y));
    }                           // the galaxy
    return mix(vec3(.16, .2, .72), vec3(.6, .72, 1.), n * n * 1.5) + vec3(1., .9, .8) * smoothstep(.13, .03, g.x) * step(.4, g.y);
  }`,
  under: `vec4 under(Ink i) {
    float a = max(.86 * halo(i, .085), .5 * halo(i, .26));
    vec3 glow = mix(uTone, uFlare, .5 + .5 * sin(i.i * 1.9)) * .3 * halo(i, .1) * (.25 + uFlash + crest(i.p.x, .8));
    return vec4(uBed * .1 * a + glow, a) * uTake.w;
  }`,
  body: `vec4 body(Ink i) {
    float kind = mod(i.i + floor(uWave.z * 6.), 6.);
    // Two magnifications of the same world, an octave apart, never still.
    float fall = uTime * .16 + .37 * i.i, part = fract(fall);
    vec2 q = i.q - vec2(0., .3);
    vec3 c = vec3(0.);
    for (int j = 0; j < 2; j++) {
      float w = j == 0 ? 1. - part : part;
      c += w * world(kind, q * exp2(3.1 + float(j) - part) + 7. * (floor(fall) + float(j)), i);
    }
    vec4 own = strand(i.i * 5. + 1., i.s * .35 + uTime * .02, i.n);
    c = mix(c, c * (.35 + 1.1 * vivid(own, .8)), .35);
    vec3 normal = relief(i, .75), l = lamp(i);
    c *= .72 + .45 * max(0., dot(normal, l));
    // A clean bright rim holds the letter together over any picture.
    float rim = smoothstep(.034, .012, i.d);
    vec3 edge = mix(vec3(1., .97, .9), mix(uTone, uLight, .5), .22);
    c = mix(c * 1.06, edge, .9 * rim) + (.3 + .5 * uFlash) * shine(normal, l, 40.);
    c += .3 * crest(i.p.x, .5);
    float a = solid(i, .014) * uTake.w;
    return vec4(c * a, a);
  }`,
  mote: `void mote(inout Mote m) {
    // Stars stream out from behind the letters along the lines of the fall.
    vec2 mid = vec2(uLine.x * .5, .3);
    float t = fract(m.id * 61.8 + uTime * .11 + .25 * m.rnd.x);
    float in_ = ramp(.1, .8, uEnter), out_ = uExit;
    float k = exp(mix(-3.4, 0., in_) + 1.7 * t * t + 1.6 * out_ * out_);
    m.p = mid + (m.home - mid) * k;
    vec4 c = strand(m.i * 5. + 1., m.s * .35, m.n);
    m.color = vec4(mix(vivid(c, 1.), mix(uTone, uFlare, m.rnd.y), .5), .7 * sin(PI * t) * (1. - out_) * in_);
    m.size = 1.3 + 2.2 * m.rnd.y * m.rnd.y + 2. * t;
  }`,
};
