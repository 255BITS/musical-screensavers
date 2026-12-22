// The title of the scene, see ../README.md. The words stand on the shore in
// white birch with snow on every stroke. In the water below them the same words
// are made of leaves. They rise out of that reflection and go back into it.
const shore = `
    // The line of the water: the foot of the lowest row.
    float shore() { return uLine.w > 1.5 ? -.53 : 0.; }
    // Two rows go up until the lower one stands on it, if the picture has room.
    float lift() {
      float top = place(vec2(uLine.x * .5, 1.9)).y;
      return uLine.w > 1.5 ? max(0., .53 - max(0., .012 * uStage.y - top) / uStage.w) : 0.;
    }`;

export const solstice = {
  face: 'nouveau',
  upper: true,
  size: 1.55,
  tracking: 0.05,
  perch: 0.95,
  rise: 1.2,
  hold: 1.6,
  fall: 1.15,
  press: 0.25,
  motes: 4000,
  solidMotes: true,
  pose: `${shore}
    void pose(inout Pose o) {
      // Grow up from the shore line, and sink through it at the end.
      float up = ramp(.12 + .4 * o.at, .55 + .4 * o.at, uEnter) * (1. - ramp(.3 * o.at, .55 + .4 * o.at, uExit));
      o.pivot = vec2(0, shore() - o.mark.z);
      if (uEnter < 1. || uExit > 0.) o.size = vec2(1, max(.001, up));
      o.move.y = lift() + .02 * crest(o.mark.x, .7);
      o.alpha = up > .01 ? 1. : 0.;
      if (uEnter >= 1. && uExit <= 0.) o.alpha = uTake.w;
    }`,
  lib: `
    float above(vec2 d) { return field(vField - vec2(d.x, d.y)).x; }`,
  under: `vec4 under(Ink i) {
      float a = .8 * halo(i, .1);
      vec3 breath = uFlare * .22 * exp(-max(0., -i.d) / .05) * (.4 + uBass) * (1. - sat(i.d / .02));
      return vec4(uBed * .12 * a + breath * a, a);
    }`,
  body: `vec4 body(Ink i) {
      const float grow = .012;
      vec3 normal = relief(i, 1.);
      vec4 live = strand(i.i * 5. + 2., i.s * .35, i.n);
      vec3 cold = mix(uFlare, vivid(live, 1.), .35 * step(.04, lum(live.rgb)));
      // Birch: pale bark that peels in rings, with short dark marks across it.
      float grain = noise(vec2(i.s * 5. + i.i * 7., i.n * 1.7));
      vec3 bark = mix(vec3(.72, .72, .7), vec3(1., .98, .93), grain) * mix(vec3(1), cold, .22);
      vec2 cell = vec2(i.s * 7.5 + i.i * 3.1, i.n * 1.3 + .5);
      float r = hash(floor(cell) + 5.);
      vec2 f = fract(cell) - vec2(.5, .3 + .4 * r);
      float mark = step(.45, r) * exp(-squared(f.x / (.05 + .05 * r))) * smoothstep(.55, .2, abs(f.y));
      bark = mix(bark, vec3(.1, .075, .08), .8 * mark);
      float side = sat(.78 + .42 * dot(normal, normalize(vec3(lamp(i).xy, .6))));
      vec3 c = bark * side;
      // Snow lies wherever a stroke has open sky above it.
      float open = 1. - smoothstep(-.012, .012, above(vec2(0, .052 + .018 * noise(vec2(i.p.x * 17., i.i)))));
      vec3 snow = mix(cold * .82, vec3(1.08, 1.1, 1.14), .55 + .45 * normal.y);
      snow += step(.965, hash(floor(i.p * 90.))) * (.25 + uAir);
      c = mix(c, snow, open);
      c += uLight * .25 * shine(normal, lamp(i), 30.) + cold * .25 * crest(i.p.x, .5);
      float a = solid(i, grow);
      return vec4(c * a, a);
    }`,
  mote: `${shore}
    void mote(inout Mote m) {
      float foot = shore();
      // The reflection: a leaf for each place in the letters, mirrored in the
      // shore line and moved by the same small waves as the lake.
      vec2 deep = vec2(m.home.x, foot - .07 - .66 * (m.home.y - foot));
      float down = foot - deep.y;
      deep.x += (.012 + .03 * down) * sin(deep.y * 23. + uTime * 3.) * (.6 + uBass + crest(m.home.x, .9));
      deep.y += .008 * sin(uTime * 2. + m.id * 60.);
      float here = ramp(.35 * m.rnd.x, .35 + .35 * m.rnd.x, uEnter) * (1. - ramp(.45 + .3 * m.rnd.x, .75 + .25 * m.rnd.y, uExit));
      vec2 far = deep + vec2(.7 * (m.rnd.x - .5), -.5 - .6 * m.rnd.y);
      m.p = mix(far, deep, here);
      vec4 live = strand(m.i * 3. + 9., m.s * .4, m.n);
      vec3 leaf = mix(uTone * vec3(.95, .5, .2), vec3(.1, .36, .05), step(.3, m.rnd.y));
      leaf = mix(leaf, vivid(live, 1.), .3 * step(.04, lum(live.rgb))) * (.6 + .8 * m.rnd.x);
      m.color = vec4(leaf, .95 * here * (1. - .3 * sat(down / .75)));
      m.size = 5.4 + 3. * m.rnd.y;
      m.angle = 6.3 * m.rnd.x + .5 * sin(uTime * 1.7 + m.id * 90.);
      m.kind = 1.;
      if (m.id > .94) {
        // Some rise through the surface and go on as snow.
        float t = fract(m.rnd.x + uAge * (.16 + .1 * m.rnd.y));
        float y = foot - .55 + 1.75 * t, white = step(foot, y);
        m.p = vec2(m.home.x + .12 * sin(t * 9. + m.id * 50.), y);
        m.kind = 1. - white;
        m.color = vec4(mix(leaf * 1.2, vec3(1.), white), here * smoothstep(0., .15, t) * smoothstep(1., .7, t));
        m.size = white > .5 ? 3. + 2. * m.rnd.y : 6.;
      }
      m.p.y += lift();
    }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
      float d = kind > .5 ? abs(uv.y) - .5 * (1. - uv.x * uv.x) : length(uv) - .8;
      float vein = kind > .5 ? .82 + .3 * smoothstep(.0, .12, uv.y) : 1.;
      return vec4(vec3(vein), smoothstep(.12, -.12, d));
    }`,
};
