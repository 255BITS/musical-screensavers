// The title of a scene of impossible buildings, see ../README.md.
//
// Every letter is a block of the same stone, seen along the same diagonal, and
// a step in a flight that only goes up. On the way out gravity turns by 120
// degrees and the letters roll over.
const course = `
    // The time of letter i in the entrance or the exit, 0..1.
    float turnOf(float q, float at) { return sat(q * 1.6 - .6 * at); }`;

export const stairs = {
  face: 'stone',
  size: 1.75,
  tracking: 0.09,
  rise: 1.15,
  hold: 1.6,
  fall: 1.1,
  press: 0.35,
  motes: 700,
  pose: `${course}
    void pose(inout Pose o) {
      // Four steps up, and yet the next flight begins no higher.
      float up = .042 * (mod(o.i, 4.) - 1.5);
      float a = turnOf(uEnter, o.at), z = turnOf(uExit, o.at);
      float hop = crest(o.mark.x, .55);
      o.pivot = vec2(-.3 * o.mark.y, 0.);
      o.move.y = up + .11 * hop - 1.1 * squared(1. - ease(a)) - .5 * z * z * z;
      o.move.x = .5 * z * z * z;
      o.angle = 2.0944 * (squared(1. - ease(a)) - ease(z));
      o.size = vec2(1. - .35 * z * z);
      o.alpha = ramp(.02, .3, a) * (1. - ramp(.62, .95, z));
      o.alpha *= uEnter >= 1. && uExit <= 0. ? uTake.w : 1.;
    }`,
  lib: `
    vec4 around(vec2 o) {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      return field(clamp(vField + vec2(o.x, -o.y), box.xy + .02, box.xy + box.zw - .03));
    }
    float inside() {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      vec2 rim = min(vField - box.xy, box.xy + box.zw - vField);
      return smoothstep(.02, .2, min(rim.x, rim.y));
    }
    vec3 lampColor() { return mix(uTone, vec3(1., .72, .34), .6); }
    float lit(Ink i) { return sat(1.2 * crest(i.p.x, .5) + .5 * uFlash * step(.5, hash(i.i + uWave.z))); }`,
  under: `vec4 under(Ink i) {
      // The sides of the blocks run back along the diagonal.
      const vec2 deep = vec2(.15, -.087);
      float hit = 0., near = 0.;
      vec2 spot = vec2(0);
      for (int k = 0; k < 10; k++) {
        float t = (float(k) + 1.) * .1;
        float s = sat((around(-deep * t).x + .012) / i.aa + .5);
        if (s > hit + .02) { spot = -deep * t; near = t; }
        hit = max(hit, s);
      }
      vec2 e = vec2(.012, 0);
      vec2 n = vec2(around(spot + e.xy).x - around(spot - e.xy).x, around(spot + e.yx).x - around(spot - e.yx).x);
      // Upright faces take the last sun, the undersides are in shade.
      float side = smoothstep(-.35, .35, (-n.x + .5 * n.y) / max(length(n), .001));
      vec3 stone = vivid(strand(i.i * 5. + 1., i.p.y * .5 + .2, .4), .5);
      stone = mix(stone, uTone * .8 + vec3(.1, .05, .02), .55);
      vec3 wall = stone * mix(.2, .62, side);
      // Courses, and light from the windows low in the wall.
      float row = fract((i.p.y - i.p.x * .577) * 11.);
      wall *= 1. - .3 * smoothstep(.8, .95, row);
      wall += lampColor() * .3 * lit(i) * (1. - near);
      float shade = .55 * max(halo(i, .11), .8 * exp(-max(0., -around(-1.4 * deep).x) / .05)) * inside();
      vec4 c = vec4(uBed * .1 * shade, shade);
      return mix(c, vec4(wall, 1.), hit);
    }`,
  body: `vec4 body(Ink i) {
      vec4 c = strand(i.i * 5. + 1., i.p.y * .5 + i.i * .13, .5 * i.n);
      // Pale stone, and what the picture gives it.
      vec3 stone = mix(vec3(1., .96, .89), vivid(c, 1.), .16);
      stone *= .94 + .12 * noise(i.q * vec2(9., 23.) + i.i);
      vec3 normal = relief(i, 0.), l = lamp(i);
      vec3 col = stone * (.92 + .2 * normal.y - .12 * normal.x);
      // The edge is brass, and glows as the note passes.
      float on = lit(i);
      vec3 brass = mix(vec3(.78, .46, .16), lampColor() * 1.4, on);
      col = mix(brass, col, ramp(-.004, .008, i.d));
      col += lampColor() * on * .22;
      col += .25 * shine(normal, l, 30.) * vec3(1., .9, .7);
      float a = solid(i, .012);
      return vec4(col * a, a);
    }`,
  mote: `${course}
    void mote(inout Mote m) {
      float a = turnOf(uEnter, m.at), z = turnOf(uExit, m.at);
      float loose = max(1. - ease(a * 1.1), ease(z));
      // Lanterns climb past the word for ever, chips of gold fly as it lands.
      if (m.id < .3) {
        float t = fract(m.rnd.x * 9. + uTime * .13 * (1. + m.rnd.y));
        m.p = m.home + vec2(.12 * sin(uTime + m.id * 90.), mix(-.3, .9, t));
        m.color = vec4(1., .74, .36, .7 * sin(PI * t) * sat(min(a, 1. - z)) * (.5 + .6 * uAir));
        m.size = 3.4;
        return;
      }
      vec2 v = (hash2(m.id * 877.) - .5) * vec2(1.4, 1.6);
      m.p = m.home + v * loose + vec2(.5 * z, -.6 * z * z);
      m.color = vec4(mix(vec3(1., .78, .42), uFlare, m.rnd.y), sin(PI * sat(loose)) * .8);
      m.size = 2.4;
    }`,
};
