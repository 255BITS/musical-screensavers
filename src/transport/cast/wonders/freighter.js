// The title of a deep-space freighter, see ../README.md.
//
// Letters cut from hull plate and welded on: scraped paint, rows of rivets, soot
// that ran aft. They drift in out of the dark with their lamps on and dock one
// after the other. A work light goes along the line on the beat. On the way out
// the clamps open and they fall astern.
const berth = `
    float turnOf(float q, float at) { return sat(q * 1.55 - .55 * at); }`;

export const freighter = {
  face: 'machine',
  size: 1.5,
  tracking: 0.07,
  rise: 1.25,
  hold: 1.6,
  fall: 1.15,
  press: 0.2,
  motes: 700,
  pose: `${berth}
    void pose(inout Pose o) {
      float a = turnOf(uEnter, o.at), z = turnOf(uExit, o.at);
      float far = squared(1. - ease(a));
      float gone = z * z;
      // It weighs a few tons: it comes in slowly and settles.
      o.move = vec2(1.6 * far, (hash(o.i + 3.) - .5) * 1.1 * far) + vec2(-1.9 * gone, (hash(o.i + 9.) - .5) * .8 * gone);
      o.angle = (hash(o.i * 3.1) - .5) * (.9 * far + 1.1 * gone);
      o.size = vec2(1. - .45 * far - .3 * gone);
      o.move.y += .012 * sin(uTime * .7 + o.i);
      o.alpha = ramp(.02, .35, a) * (1. - ramp(.55, .95, z));
      o.alpha *= uEnter >= 1. && uExit <= 0. ? uTake.w : 1.;
    }`,
  lib: `
    vec3 work() { return mix(uTone, vec3(1., .8, .55), .65); }
    // The light that is carried along the line.
    float beam(Ink i) { return exp(-squared((i.at - fract(uTime * .07) * 1.5 + .25) * 5.)) * .8 + 1.1 * crest(i.at, .35); }
    float around(vec2 o) { return field(vField + vec2(o.x, -o.y)).x; }`,
  under: `vec4 under(Ink i) {
      // The thickness of the plate, away from the light, and its shadow on the picture.
      float deep = 0.;
      for (int k = 1; k < 5; k++) deep = max(deep, sat((around(vec2(-.011, .013) * float(k)) + .004) / i.aa + .5));
      float shade = .72 * halo(i, .13);
      vec3 side = vec3(.045, .036, .032) + uTone * .05 * beam(i);
      return mix(vec4(uBed * .05 * shade, shade), vec4(side, 1.), deep);
    }`,
  body: `vec4 body(Ink i) {
      vec4 c = strand(i.i * 5. + 1., i.p.y * .5 + i.i * .13, .5 * i.n);
      float blot = noise(i.q * 5. + i.i * 7.) * .6 + noise(i.q * 17.) * .4;
      // Aft is left. Whatever leaks runs that way.
      float streak = noise(vec2(i.p.x * 1.3, i.p.y * 34.)) * noise(vec2(i.p.x * 3., i.p.y * 9. + 3.));
      vec3 paint = mix(vec3(.72, .67, .6), vivid(c, .75), .22);
      vec3 plate = paint * (.72 + .35 * blot);
      plate = mix(plate, vec3(.36, .13, .05), .75 * ramp(.58, .74, blot));
      plate *= 1. - .5 * ramp(.22, .5, streak);
      // A seam across every letter, and rivets along its edge.
      float seam = abs(fract(i.p.y * 3.1 + .23 * i.i) - .5);
      plate *= 1. - .5 * (1. - ramp(.012, .03, seam));
      vec2 r = vec2(fract(i.s * 9.) - .5, (i.d - .034) * 9.);
      float rivet = 1. - ramp(.1, .17, length(r));
      vec3 normal = relief(i, .2), l = lamp(i);
      float on = beam(i);
      vec3 light = vec3(.5) + .38 * max(0., dot(normal, l)) + work() * on * .62;
      vec3 col = plate * light + rivet * .16 * light;
      // Edges are worn to the metal and catch what light there is.
      float worn = 1. - ramp(.0, .018, i.d);
      col += worn * (vec3(.42, .38, .33) + work() * on) * (.5 + .6 * normal.y);
      col += shine(normal, l, 24.) * (.16 + .5 * on) * work();
      col += uFlare * uFlash * .1;
      float a = solid(i, .012);
      return vec4(col * a, a);
    }`,
  mote: `${berth}
    void mote(inout Mote m) {
      float a = turnOf(uEnter, m.at), z = turnOf(uExit, m.at);
      if (m.id < .12) {
        // Running lights, red and green, slow.
        float on = ramp(.3, .8, .5 + .5 * sin(uTime * 2.2 + 40. * m.rnd.x));
        m.p = m.home;
        m.color = vec4(m.rnd.y < .5 ? vec3(1., .16, .06) : m.rnd.y < .8 ? vec3(1., .66, .3) : vec3(.2, 1., .45), on * sat(4. * a - 3.) * (1. - sat(3. * z)) * .9);
        m.size = 3.6;
        return;
      }
      // Flakes of paint and frost that come off as it docks and lets go.
      float loose = sin(PI * sat(a * 1.2 - .2)) + 1.4 * sin(PI * sat(z * 1.1));
      vec2 v = (hash2(m.id * 877.) - .5) * vec2(1.2, 1.1);
      m.p = m.home + v * (.25 + .8 * a) + vec2(-1.2 * z * (.4 + m.rnd.x), 0.);
      m.color = vec4(mix(vec3(1., .78, .55), uTone, m.rnd.y), sat(loose) * .6);
      m.size = 1.7;
    }`,
};
