// The title of the pop-up book, see ../README.md.
//
// Every letter is cut from card and stands on a hinge along the baseline. A page
// opens somewhere below: one after another they swing up, overshoot and settle.
// At the end the book is shut and they lie down again.
const hinge = `
    // The angle of letter i in degrees of standing: 0 lies flat, 1 stands.
    float standing(float i, float at) {
      float a = sat(uEnter * 1.9 - .9 * at);
      float up = back(sat(a * 1.15));
      up += .05 * sin(a * 24.) * (1. - a) * step(.6, a);
      float z = sat(uExit * 1.8 - .8 * (1. - at));
      return up * (1. - z * z * (3. - 2. * z));
    }`;

export const popup = {
  face: 'storybook',
  size: 1.6,
  tracking: 0.05,
  perch: 0,
  hold: 1.6,
  press: 0.35,
  motes: 260,
  solidMotes: true,
  pose: `${hinge}
    void pose(inout Pose o) {
      float up = standing(o.i, o.at);
      float nod = .16 * crest(o.mark.x, .5);
      o.pivot = vec2(0., -.02);
      // Swinging towards us a letter is short, and wider where it is near.
      o.size = vec2(1. + .16 * (1. - sat(up)), max(0., up) * (1. - .7 * nod));
      o.angle = .035 * sin(uTime * .8 + o.i * 1.9) * sat(up);
      o.move.y = .05 * nod;
      o.alpha = smoothstep(.01, .06, up);
    }`,
  lib: `${hinge}
    vec4 around(vec2 o) {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      return field(clamp(vField + vec2(o.x, -o.y), box.xy + .02, box.xy + box.zw - .03));
    }
    float inside() {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      vec2 rim = min(vField - box.xy, box.xy + box.zw - vField);
      return smoothstep(.02, .2, min(rim.x, rim.y));
    }
    // The ink of a letter: one clear color. A strand without one takes a color
    // that belongs to the scene.
    vec3 dye(float i) {
      vec3 c = strand(i * 5. + 2., .4, 0.).rgb;
      float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      vec3 v = (c - .8 * lo) / max(hi - .8 * lo, .05);
      vec3 own = mix(uTone, uFlare, mod(i, 2.));
      // Printer's ink is deep, so take the white out of a pastel.
      hi = max(own.r, max(own.g, own.b)), lo = min(own.r, min(own.g, own.b));
      own = (own - .85 * lo) / max(hi - .85 * lo, .05);
      own = mix(own, own * own, .5) * .92;
      return mix(own, v, smoothstep(.12, .4, (hi - lo) / max(hi, .1)));
    }`,
  under: `vec4 under(Ink i) {
      float up = sat(standing(i.i, i.at));
      // The core of the card, white, on the side away from the lamp.
      float side = 0.;
      for (int k = 1; k < 5; k++) side = max(side, sat((around(vec2(-.011, .009) * float(k)).x + .02) / i.aa + .5));
      // A soft shadow behind, longer the farther a letter leans.
      vec2 fall = vec2(-.07, .06 + .1 * (1. - up));
      float shade = exp(-max(0., -around(fall).x) / .07);
      shade = .74 * max(shade, .95 * halo(i, .1)) * inside();
      vec3 core = mix(vec3(.62, .55, .5), vec3(.86, .79, .7), sat(i.p.y * 1.3));
      return mix(vec4(uBed * .08 * shade, shade), vec4(core, 1.), side) * (.3 + .7 * up);
    }`,
  body: `vec4 body(Ink i) {
      float up = standing(i.i, i.at);
      vec3 ink = dye(i.i);
      // Two inks, the second in dots that swell towards the foot.
      vec2 g = turn(.785) * i.q * 17.;
      float tone = sat(1.12 - 1.05 * i.q.y);
      float w = i.aa * 17.;
      float dots = sat((.72 * sqrt(tone) - length(fract(g) - .5)) / max(w, .02) + .5);
      dots = mix(dots, tone * tone, smoothstep(.35, .9, w));
      vec3 pale = mix(ink, vec3(1., .95, .82), .3);
      vec3 col = mix(pale, mix(ink, vec3(1.), .08), dots);
      // Fibers, and a color that sank in unevenly.
      float fiber = noise(turn(.5) * i.q * vec2(14., 120.)) + noise(turn(-.8) * i.q * vec2(12., 110.));
      col *= .9 + .1 * fiber + .1 * (fbm(i.q * 5. + i.i) - .5);
      // The crease: the upper half leans back a little and takes less light.
      float crease = i.q.y - .33;
      col *= mix(1.06, .9, smoothstep(-.012, .012, crease)) - .2 * exp(-abs(crease) * 90.);
      // A white margin was left along the cut.
      float margin = 1. - sat((i.d - .013) / i.aa + .5);
      col = mix(col, vec3(1., .965, .9), margin);
      // Lying flat a letter turns away from the lamp; a note lights it.
      col *= mix(.45, 1., sat(up)) * (1. + .22 * crest(i.p.x, .5) + .08 * uFlash);
      float a = solid(i, .008);
      return vec4(col * a, a);
    }`,
  mote: `${hinge}
    void mote(inout Mote m) {
      // What the scissors left: scraps fly up as a letter opens, then fall.
      float t = uAge - .35 - 1.3 * m.at - .3 * m.rnd.x;
      float z = sat(uExit * 1.8 - .8 * (1. - m.at));
      vec2 v = vec2((m.rnd.y - .5) * 1.5, .7 + .9 * m.rnd.x);
      float s = max(t, 0.);
      m.p = vec2(m.home.x, 0.) + v * (1. - exp(-1.7 * s)) / 1.7 - vec2(0., .2 * s * s);
      m.p.x += .07 * sin(4. * s + m.id * 60.);
      m.angle = s * (3. + 5. * m.rnd.y) + m.id * 90.;
      m.kind = floor(m.rnd.x * 2.99);
      m.size = 5. + 4. * m.rnd.y;
      vec3 tint = mix(uTone, uFlare, step(.5, m.rnd.y));
      m.color = vec4(mix(tint, vec3(1., .95, .85), .35), step(0., t) * (1. - ramp(1., 1.9, s)) * (1. - z));
    }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
      float d = kind < .5 ? max(abs(uv.x), abs(uv.y) * 1.6) - .7 : kind < 1.5 ? max(abs(uv.x) * .9 + uv.y * .5, -uv.y) - .5 : length(uv) - .6;
      return vec4(vec3(1.), sat(-d * 6.));
    }`,
};
