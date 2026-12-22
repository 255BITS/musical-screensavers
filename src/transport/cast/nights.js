// Title casts, see README.md.

// pow() of a negative number has no value in GLSL.
const square = `float sq(float x) { return x * x; }
// The part of the line that belongs to letter i. What is drawn behind the
// letters is cut there, so two neighbours never paint the same place twice.
vec2 plot(float i) {
  vec4 me = letter(i), a = letter(max(0., i - 1.)), b = letter(min(uLine.y - 1., i + 1.));
  float from = i < .5 || abs(a.z - me.z) > .1 ? me.x - .5 * me.y - .5 : .5 * (a.x + .5 * a.y + me.x - .5 * me.y);
  float to = i > uLine.y - 1.5 || abs(b.z - me.z) > .1 ? me.x + .5 * me.y + .5 : .5 * (b.x - .5 * b.y + me.x + .5 * me.y);
  return vec2(from, to);
}`;

// Eclipse. Second contact runs along the limb from the left and lifts each
// letter out of the dark side. Both shaders need to know how far it is up.
const contact = `
float up(float at) { return back(ramp(0., .5, uEnter * 1.5 - at)); }
float gone(float at) { return ramp(0., .55, uExit * 1.72 - (1. - at)); }
`;

// Mirage. The words float on the water line, so the lower of two rows has its
// baseline on it. Everything is one height above the lake, mirrored below it.
const tide = `
float low() { return uLine.w > 1.5 ? .53 : 0.; }
float fit() { return uLine.w > 1.5 ? .74 : 1.; }
float sunk(float at) {
  float far = abs(at - .5);
  float up = ramp(0., .9, uEnter * 1.45 - far), down = ramp(0., 1., uExit * 1.45 - .9 * (.5 - far));
  float deep = 1.05 + low() * 2.;
  return deep * (1. - up) + (deep + .15) * down;
}
float height(float y, float i) { return (y + low()) * fit() - sunk(letter(i).x / uLine.x) * fit(); }
`;

// Polar. A curtain: a glowing hem first, then the folds climb out of it.
const curtain = `
float climb(float at) { return ramp(0., .55, uEnter * 1.55 - at); }
float lift(float i) { return ramp(0., .7, uExit * 1.7 - hash(i * 3.1 + 2.)); }
`;

// Tesla. When does the bolt reach letter i, in seconds.
const strike = `
float struck(float i) { return uEnter * 1.7 - 1.05 * fract(i * .618 + .13); }
float spent(float i) { return uExit * 1.6 - .6 * fract(i * .618 + .4); }
`;

// Cymatics. A standing wave: the nodes stay where they are.
const wave = `
float swing(float x) { return (.012 + .05 * uBass + .1 * crest(x, 1.2)) * sin(x * 3.1) * cos(uTime * 5.); }
`;

export const nights = {
  // The letters are mountains on the edge of the moon: pure black, and seen
  // only because the corona burns behind them.
  eclipse: {
    face: 'deco',
    size: 1.45,
    perch: 1,
    rise: 1.15,
    hold: 1.7,
    fall: 1.1,
    press: 0.35,
    motes: 1500,
    pose: `${contact}
    void pose(inout Pose o) {
      float two = step(1.5, uLine.w);
      o.move.y = -1.35 * (1. - up(o.at)) + .53 * two;
      o.alpha = step(.001, up(o.at));
    }
    `,
    warp: `vec2 warp(vec2 p, Pose o) {
      float k = uLine.w > 1.5 ? .84 : 1.;
      // A thread of light stays free between the limb and the feet.
      return vec2(uLine.x * .5, .09) + (p - vec2(uLine.x * .5, 0.)) * k;
    }`,
    lib: `${contact}
    // Unit vector to the nearest edge, from the outside.
    vec2 inward() {
      const float e = .022;
      vec2 g = vec2(field(vField + vec2(e, 0)).x - field(vField - vec2(e, 0)).x,
                    field(vField - vec2(0, e)).x - field(vField + vec2(0, e)).x);
      return g / max(length(g), 1e-4);
    }
    // Height over the limb of the moon.
    float own(Ink i) { return letter(i.i).x / uLine.x; }
    float over(Ink i) { return i.p.y + .12 + (uLine.w > 1.5 ? .53 : 0.) - 1.35 * (1. - up(own(i))); }
    // The last bead of sunlight wanders around every letter at the same time.
    float bead(vec2 n) {
      float t = uTime * .33 + uWave.z;
      return pow(sat(.5 + .5 * dot(n, vec2(cos(t), sin(t)))), 7.);
    }`,
    under: `vec4 under(Ink i) {
      vec2 g = inward();
      float off = max(0., -i.d);
      vec2 foot = i.q + g * off;
      // Streamers stand on the edge, so they are combed by the outline.
      float comb = noise(foot * 31. + vec2(i.i * 7., uTime * .35));
      float fine = noise(foot * 83. - vec2(uTime * .6, i.i));
      float ray = comb * comb * (.55 + .9 * fine);
      float day = 1. - gone(i.at);
      float swell = 1. + .45 * uBass + 1.3 * crest(i.p.x, .8);
      float hot = exp(-off / .016), near = exp(-off / (.05 + .03 * uBass)), far = exp(-off / (.1 + .13 * ray));
      vec3 fire = vivid(strand(i.i * 3. + 2., off * 2.4 - uTime * .07, 2. * comb - 1.), .9);
      vec3 light = mix(fire, vec3(1., .93, .84), .6) * hot * (.62 + .6 * bead(-g));
      light += fire * (.42 * near + .2 * exp(-off / .1) + 1.25 * far * ray) * swell;
      light += vec3(1., .9, .76) * near * bead(-g) * (.4 + .7 * uFlash);
      // Below the limb the moon is in the way. Tails that hang over it keep a
      // little light, or they would be black on black.
      light *= max(ramp(-.06, .03, over(i)), .5 * ramp(.9, 1., up(own(i))));
      return vec4(light * day * step(.01, up(own(i))), 0.);
    }`,
    body: `vec4 body(Ink i) {
      vec2 g = inward();
      float out_ = gone(i.at);
      // Third contact: daylight eats the letter from its edges.
      float bite = .16 * out_ * out_;
      // The fine strokes of this face need a little more shadow.
      float grow = .026 * (1. - out_) - bite;
      float a = solid(i, grow) * (1. - ramp(.82, 1., out_));
      // The night side hides what has not risen yet.
      a *= mix(ramp(-.09, .03, over(i)), 1., ramp(.93, 1., up(own(i))));
      float inner = max(0., i.d + grow);
      vec3 fire = vivid(strand(i.i * 3. + 2., i.s * .3, 0.), .9);
      vec3 col = uBed * .02 + vec3(.004, .003, .009);
      col += fire * (.2 * exp(-inner / .02) + .1 * exp(-inner / .05)) * ramp(-.05, .03, over(i));
      col += mix(fire, vec3(1., .95, .88), .7) * exp(-inner / .007) * (.4 + 1.2 * bead(-g) + 1.5 * out_) * mix(.3 * ramp(.9, 1., uEnter), 1., ramp(-.05, .03, over(i)));
      return vec4(col * a, a);
    }`,
    mote: `${contact}
    void mote(inout Mote m) {
      float two = uLine.w > 1.5 ? .53 : 0., k = uLine.w > 1.5 ? .84 : 1.;
      if (m.id < .003) {
        // The diamond ring: one burst of sunlight that runs along the limb.
        float q = uExit > 0. ? 1. - uExit * 1.3 : uEnter * 1.25;
        float n = floor(m.id * 1500.);
        float on = (uExit > 0. ? ramp(0., .06, uExit) * (1. - ramp(.8, .96, uExit)) : ramp(0., .08, uEnter) * (1. - ramp(.78, 1., uEnter)));
        m.p = vec2(q * uLine.x, .04);
        m.size = n < .5 ? 210. : n < 1.5 ? 92. : 46.;
        m.kind = n < .5 ? 1. : 2.;
        vec3 fire = vivid(strand(5., .4, 0.), .9);
        m.color = vec4(mix(fire, vec3(1., .96, .9), n < .5 ? .55 : .85), on * (n < 3. ? 1. : 0.));
        return;
      }
      // The solar wind blows off the outline.
      float life = fract(m.rnd.y * 7.3 + uTime * (.16 + .2 * m.rnd.x));
      float day = up(m.at) * (1. - gone(m.at));
      vec2 way = normalize(vec2((m.home.x - letter(m.i).x) * 1.4 + .5 * (m.rnd.x - .5), .34 + .5 * m.rnd.y));
      float far = life * (.35 + .75 * life);
      m.p = m.home + way * far + vec2(.05 * sin(life * 9. + m.id * 60.), two - 1.35 * (1. - up(m.at)));
      m.p = vec2(uLine.x * .5, .09) + (m.p - vec2(uLine.x * .5, 0.)) * k;
      vec4 c = strand(m.i * 3. + 2., life, m.rnd.x * 2. - 1.);
      m.color = vec4(mix(vivid(c, .95), vec3(1., .93, .84), .25), day * ramp(.3, .5, life) * (1. - life) * (.8 + uBass) * step(m.id, .72) * ramp(-.1, .1, m.p.y));
      m.size = 2.5 - 1.1 * life;
      m.angle = atan(way.y, way.x);
      m.kind = 3.;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      float edge = 1. - smoothstep(.7, 1., r);
      if (kind > 2.5) return vec4(1, 1, 1, exp(-9. * uv.y * uv.y - 2. * uv.x * uv.x) * edge);
      if (kind > 1.5) return vec4(1, 1, 1, exp(-9. * r * r) * edge);
      // Six thin rays and a halo.
      float a = atan(uv.y, uv.x);
      float spike = pow(abs(cos(a * 2. + .4)), 90.) + .5 * pow(abs(cos(a * 3. - .3)), 60.);
      return vec4(1, 1, 1, (.34 * exp(-5. * r) + .5 * exp(-26. * r) + .4 * spike * exp(-3.6 * r)) * edge);
    }`,
  },

  // Letters cut from pale gold panes, held by lead in a border of glass so
  // dark that the nave behind it cannot speak louder. Shards fly in from its
  // far end and light falls through.
  vitrail: {
    face: 'ornate',
    size: 1.65,
    tracking: 0.05,
    rise: 1.2,
    hold: 1.7,
    fall: 1.15,
    press: 0.3,
    motes: 900,
    solidMotes: true,
    lib: `${square}
    // Which pane a point lies in, and how far it is from the lead between two.
    // Glass is cut in straight lines, so every letter is crossed by two or three.
    vec2 pane(Ink i) {
      float cell = 0., near = 9.;
      for (int j = 0; j < 4; j++) {
        float k = float(j), slope = .8 * (hash(i.i * 3.7 + k * 5.1 + 2.) - .5);
        float y = -.24 + .36 * k + .12 * (hash(i.i * 7.1 + k * 3.3) - .5);
        float d = (i.q.y - y - slope * i.q.x) / sqrt(1. + slope * slope);
        cell += step(0., d);
        near = min(near, abs(d));
      }
      // Wide letters need an upright one too.
      if (letter(i.i).y > .72) {
        float d = i.q.x - .22 * (i.q.y - .3) - .05;
        cell += 8. * step(0., d);
        near = min(near, abs(d));
      }
      return vec2(cell + 37. * i.i, near);
    }
    // The light finds the panes in no particular order.
    float lit(float cell, float at) {
      float order = .62 * at + .38 * hash(cell * 1.7);
      return ramp(0., .2, uEnter * 1.24 - .3 - order * .72);
    }
    float dark(float cell, float at) {
      return ramp(0., .14, uExit * 1.45 - .82 * hash(cell * 2.3 + 1.));
    }
    // A shaft of sun walks along the nave and meets the panes in turn.
    float shaft(vec2 p) { return exp(-sq(sin(p.x * .62 + p.y * .8 - uTime * .55) * 2.1)); }
    // Glass keeps its hue and drops the grey.
    vec3 jewel(vec4 c, float deep) {
      vec3 v = vivid(c, 1.);
      return max(vec3(0.), mix(vec3(lum(v)), v, 1. + deep));
    }`,
    under: `vec4 under(Ink i) {
      float off = -i.d;
      // Every letter has a field of dark glass, leaded to the next one.
      vec2 own = plot(i.i);
      if (i.p.x < own.x || i.p.x > own.y) return vec4(0.);
      float side = min(i.p.x - own.x, own.y - i.p.x);
      if (i.i < .5) side = own.y - i.p.x;
      if (i.i > uLine.y - 1.5) side = min(side, i.p.x - own.x);
      const float wide = .17;
      // The lead of the letter runs on to the border.
      vec2 part = pane(i);
      float cut = part.y, cell = part.x + 19.;
      float q = ramp(0., .16, uEnter * 1.3 - .6 * i.at - .3 * hash(cell)) * (1. - ramp(0., .16, uExit * 1.4 - .38 - .5 * hash(cell * 1.3)));
      vec4 c = strand(cell * 5. + 9., off * 3. + hash(cell), sin(cell * 2.1 + 6. * i.q.x));
      // The border is cut from the same few sheets as the nave.
      c.rgb = mix(c.rgb, mix(uTone, uFlare, step(.5, hash(cell * 2.1))), .65);
      vec3 glass = jewel(c, .6) * (.05 + .07 * noise(i.p * 13. + cell) + .12 * shaft(i.p) + .05 * uBass);
      float came = max(max(1. - ramp(.03, .042, off), ramp(wide - .036, wide - .024, off)), 1. - ramp(.01, .02, min(cut, side)));
      vec3 col = mix(glass, vec3(.008, .006, .014), came);
      // The scene edges its lead with a thread of gold.
      float thread = exp(-sq((off - .046) / .009));
      col += vivid(strand(5., i.at, .4), .6) * vec3(1., .82, .55) * thread * (.35 + .5 * shaft(i.p) + .5 * crest(i.p.x, .7));
      float a = (1. - ramp(wide - .008, wide + .004, off)) * q;
      float shade = .7 * exp(-max(0., off - wide) / .05) * q;
      return vec4(col * a, max(a, shade));
    }`,
    body: `vec4 body(Ink i) {
      vec2 cell = pane(i);
      float on = lit(cell.x, i.at) * (1. - dark(cell.x, i.at));
      vec4 c = strand(cell.x * 7. + 3., i.s * .9 + hash(cell.x), i.n * .8);
      // Mouth-blown glass: bright, with seeds and a soft ripple.
      float ripple = noise(i.p * vec2(9., 14.) + cell.x) * .6 + noise(i.p * 31. + cell.x) * .3;
      vec3 stone = jewel(c, .7);
      // One pale sheet for the whole word, a trace of colour in every pane.
      stone = mix(stone, vec3(1., .91, .68), .66 + .14 * hash(cell.x * 3.1));
      float sun = .9 + .2 * ripple + .3 * shaft(i.p) + .3 * uFlash + .5 * crest(i.p.x, .6);
      vec3 col = stone * sun;
      // Light gathers in the middle of a pane and grime along its lead.
      col *= .74 + .26 * ramp(.0, .06, min(cell.y, i.d));
      float fresh = on * (1. - ramp(.3, 1., on)) * 1.6;
      col = mix(stone * .07, col + fresh * vec3(1., .92, .75), on);
      float came = max(1. - ramp(.005, .013, cell.y), 1. - ramp(-.004, .008, i.d));
      col = mix(col, vec3(.012, .009, .018), came);
      // A pane that has gone dark falls out of its lead.
      float here = ramp(0., .22, uEnter * 1.3 - .75 * i.at) * (1. - ramp(.12, .3, uExit * 1.45 - .82 * hash(cell.x * 2.3 + 1.)));
      float a = solid(i, .03) * here;
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      float t = uEnter * 1.24 - .3 - (.62 * m.at + .38 * m.rnd.x) * .72;
      float in_ = 1. - ramp(-.34, .1, t), out_ = ramp(0., .8, uExit * 1.45 - .5 * m.rnd.x);
      float away = max(in_, out_);
      float on = uExit > 0. ? step(.001, out_) * (1. - ramp(.75, 1., out_)) : step(-.34, t) * (1. - ramp(.08, .16, t));
      // Out of the far end of the nave on a spiral, and back down it.
      vec2 stage = vec2(-.5 + m.home.x, 0.) * .001;
      float a = m.id * 91. + away * 3.;
      m.far = away * away;
      stage += vec2(cos(a), sin(a)) * (.1 + .5 * (1. - away));
      m.p = mix(m.home, stage, m.far) + .7 * sin(PI * away) * vec2(cos(a), sin(a)) * (1. - m.far);
      vec4 c = strand(floor(m.s * 2.9) * 7. + 3. + 37. * m.i, m.s, m.n);
      m.color = vec4(mix(vivid(c, 1.), vec3(1., .95, .85), .25 + .4 * pow(sat(.5 + .5 * sin(away * 23. + m.id * 70.)), 4.)), on);
      m.size = mix(11., 3., m.far) * (.6 + .8 * m.rnd.y);
      m.angle = m.id * 40. + away * 9.;
      m.kind = floor(m.rnd.y * 3.);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      // Three kinds of splinter, each with its own dark edge.
      vec2 p = uv * vec2(1., kind < .5 ? 1.5 : 1.1);
      float d = max(max(-p.y - .55, dot(p, vec2(.86, .5)) - .42), dot(p, vec2(kind < 1.5 ? -.92 : -.64, .4)) - .4);
      float a = 1. - smoothstep(-.03, .05, d);
      return vec4(vec3(mix(1., .06, smoothstep(-.22, -.1, d))), a);
    }`,
  },

  // Fata Morgana: a word on the horizon of the lake with its image upside
  // down in the water, both cut into bands by the heat, like a setting sun.
  mirage: {
    face: 'wide',
    size: 1.25,
    perch: 1,
    rise: 1.25,
    hold: 1.7,
    fall: 1.15,
    press: 0.12,
    motes: 900,
    pose: `uniform float uPass;
    ${tide}
    void pose(inout Pose o) {}`,
    // The first pass draws the reflection: the same letters, turned over.
    warp: `vec2 warp(vec2 p, Pose o) {
      p = vec2(uLine.x * .5 + (p.x - uLine.x * .5) * fit(), height(p.y, o.i));
      if (uPass < .5) p.y = -.92 * p.y;
      return p;
    }`,
    lib: `${tide}
    // Air of different temperatures lies in layers and carries them sideways.
    float haze(float y, float under) {
      float restless = 1. - ramp(.35, 1., uEnter) + ramp(0., .6, uExit);
      float near = exp(-y * 4.5);
      float wave = noise(vec2(y * 11. - uTime * 1.1, uWave.z)) - .5 + .5 * (noise(vec2(y * 31. + uTime * 2.3, 7.)) - .5);
      return wave * (.007 + .036 * near + .11 * under * (.3 + y) + .5 * restless * restless + .03 * uFlash);
    }
    // The slits of a sun going down: thin above, wide near the water.
    float slit(float y, float aa) {
      float k = y * 7.6 - uTime * .2, w = .4 * exp(-y * 2.4) + .55 * ramp(.1, .9, uExit);
      float f = abs(fract(k) - .5) * 2.;
      return ramp(w - 7.6 * aa - .02, w + 7.6 * aa + .02, f);
    }
    vec3 evening(float y, float x, float s, float n) {
      vec3 sun = vivid(strand(4., .15 + y * .55, x * .8), .92), sea = vivid(strand(19., .8 - y * .4, n), .9);
      vec3 col = mix(sea, sun, ramp(.0, .42, y));
      return mix(col, vec3(1., .96, .88), .36 + .42 * ramp(.2, .8, y));
    }`,
    under: `vec4 under(Ink i) {
      float y = height(i.p.y, i.i);
      vec4 f = field(vField + vec2(haze(y, 1.), 0.));
      // Ripples break the image and let the water through.
      float ripple = noise(vec2(i.p.x * 1.7 + uTime * .3, y * 30. - uTime * 1.6)) + .35 * noise(vec2(i.p.x * 6., y * 64. + uTime * 2.));
      float hole = ramp(.36 + .3 * y, .52 + .3 * y, ripple);
      float a = sat((f.x + .012) / (i.aa * 2.5) + .5) * hole * step(0., y) * exp(-1.15 * y);
      vec3 col = evening(y, i.at, f.z, f.y) * (.74 + .2 * uBass);
      a *= .85;
      return vec4(col * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float y = height(i.p.y, i.i);
      vec4 f = field(vField + vec2(haze(y, 0.), 0.));
      float shore = ramp(-.004, .012, y);
      // Tails of letters hang below the line. They are seen through the water.
      float deep = exp(1.4 * min(0., y)) * ramp(.7, 1., uEnter) * (1. - ramp(0., .3, uExit));
      float through = .95 * deep * ramp(.2, .42, noise(vec2(i.p.x * 2. + uTime * .3, y * 26. - uTime * 1.4)) + .2);
      shore = max(shore, through);
      float ink = sat(f.x / i.aa + .5), cut = slit(y, i.aa);
      vec3 col = evening(y, i.at, f.z, f.y) * (.92 + .25 * uFlash + .5 * crest(i.p.x, .8));
      // A bright rim keeps the shape whole where the slits take most of it.
      float rim = (1. - ramp(.006, .024, f.x)) * ink;
      col = mix(col, vec3(1., .97, .92), rim * .75);
      float fill = ink * max(cut, rim * .85);
      // Dusk gathers behind the word.
      float shade = .66 * exp(-max(0., -f.x) / .085) * (1. - ramp(.85, 1., uExit)) * ramp(0., .5, uEnter);
      vec3 glow = vivid(strand(4., .3, 0.), .9) * .2 * exp(-max(0., -f.x) / .05) * (1. - ink);
      vec3 back_ = uBed * .12 + col * .1 * ink;
      float a = max(fill, shade);
      return vec4(mix(back_ * shade + glow, col, fill), a) * shore;
    }`,
    mote: `${tide}
    void mote(inout Mote m) {
      // Glitter where the word stands on the lake.
      float life = fract(m.rnd.y * 5. + uTime * (.5 + .5 * m.rnd.x));
      float here = 1. - ramp(.0, 1.2, sunk(m.at));
      float deep = m.rnd.x * m.rnd.x;
      m.p = vec2(uLine.x * .5 + (m.home.x - uLine.x * .5) * fit() + (.1 + .5 * deep) * (m.rnd.y - .5), -.02 - 1.1 * deep);
      vec4 c = strand(4., m.at * .8, 0.);
      m.color = vec4(mix(vivid(c, 1.), vec3(1., .96, .9), .5), here * pow(sat(sin(PI * life)), 6.) * (.5 + .7 * uAir) * (1. - .6 * deep));
      m.size = 5. + 7. * deep;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      return vec4(1, 1, 1, exp(-90. * uv.y * uv.y) * (1. - uv.x * uv.x) * step(abs(uv.x), 1.));
    }`,
  },

  // Each stroke is the bright hem of a curtain of aurora. Rays stand on it
  // and fold with the music, green below and violet where the air is thin.
  polar: {
    face: 'hairline',
    size: 1.75,
    tracking: 0.05,
    arc: 0.16,
    rise: 1.35,
    hold: 1.7,
    fall: 1.3,
    press: 0.15,
    motes: 900,
    pose: `uniform float uPass;
    ${curtain}
    // The first pass is taller than the letters: the rays need the room.
    void pose(inout Pose o) {
      float q = climb(o.at), e = lift(o.i);
      o.pivot = vec2(0.);
      o.size.y = max(.012, back(q)) * (1. + .5 * e) * (uPass < .5 ? 1.8 : 1.);
      o.move.y = .55 * e * e + .05 * crest(o.mark.x, .9);
      o.alpha = ramp(0., .08, uEnter) * (1. - ramp(.45, 1., e));
    }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      float loose = 1. + 2.4 * (1. - climb(o.at)) + 2. * lift(o.i);
      p.x += .035 * loose * sin(p.y * 2.6 - uTime * .8 + p.x * .5);
      p.y += .045 * loose * sin(p.x * 1.15 - uTime * .7) + .02 * loose * sin(p.x * 2.7 + uTime * .5);
      return p;
    }`,
    lib: `${curtain}${square}
    vec3 foot(float high, float i, float n) { return mix(vivid(strand(i * 3. + 6., .1 + high * .5, n), .95), uTone, .4); }
    vec3 top(float i, float n) { return mix(vivid(strand(i * 5. + 21., .85, n), .95), uFlare, .45); }`,
    under: `vec4 under(Ink i) {
      // Undo the stretch of this pass to know the real height.
      float y = vLocal.y * 1.8, e = lift(i.i);
      float reach = .95 + .35 * uBass + .5 * crest(i.p.x, .8) + .8 * e;
      float x = i.p.x + .05 * sin(y * 2.3 + uTime * .5);
      float comb = noise(vec2(x * 46. + uTime * .5, i.i + uTime * .15)), fine = noise(vec2(x * 118. - uTime * .7, 3.));
      float ray = .25 + 1.15 * comb * comb + .35 * fine;
      // Read the two colours once and only add up how much there is of each.
      vec2 light_ = vec2(0.);
      float dither = hash(gl_FragCoord.xy + fract(uTime));
      for (int j = 0; j < 9; j++) {
        float h = (float(j) + dither) / 9. * reach;
        float at = y - h;
        if (at < -.9 || at > 1.5) continue;
        float d = field(vField + vec2(0., vLocal.y - at)).x;
        float hem = exp(-sq(min(0., d) / .05));
        float part = hem * exp(-2.6 * h / reach) * (1. - h / reach), high = ramp(.1, 1.1, h / reach);
        light_ += part * vec2(1. - high, high);
      }
      float n = 2. * comb - 1.;
      vec3 light = foot(.25, i.i, n) * light_.x + top(i.i, n) * light_.y;
      light *= ray * (.34 + .12 * uBass) * (1. + .5 * uFlash);
      float d = field(vField + vec2(0., vLocal.y - clamp(y, -.9, 1.5))).x;
      float shade = .6 * exp(-max(0., -d) / .12) * climb(i.at) * (1. - ramp(0., .5, e));
      return vec4(light + uBed * .06 * shade, shade);
    }`,
    body: `vec4 body(Ink i) {
      float e = lift(i.i);
      float a = solid(i, .017);
      // Folds of light slide along the stroke.
      float fold = .5 + .5 * sin(i.s * 7. - uTime * 1.7 + 2. * noise(vec2(i.s * 2., uTime * .3)));
      float high = .45 * max(0., i.q.y);
      vec3 hem = mix(foot(high, i.i, i.n * .6), top(i.i, i.n * .6), ramp(.1, 1.1, high));
      vec3 col = mix(hem * 1.3, vec3(.93, 1., .97), .34 + .36 * fold) * (1.02 + .26 * fold + .4 * crest(i.p.x, .7));
      float off = max(0., -i.d - .017);
      vec3 glow = hem * (.6 * exp(-off / .022) + .3 * exp(-off / .07)) * (.75 + .5 * uBass);
      float young = 1. - climb(i.at);
      glow *= 1. + 1.5 * young;
      return vec4(mix(glow, col, a), a * .96) * (1. - .7 * e);
    }`,
    mote: `${curtain}
    void mote(inout Mote m) {
      // Sparks swept up by the fox's tail: they rise off the hem.
      float life = fract(m.rnd.y * 9. + uTime * (.1 + .14 * m.rnd.x));
      float q = climb(m.at), e = lift(m.i);
      float burst = sin(PI * sat(q)) + sin(PI * sat(e));
      m.p = m.home * vec2(1., max(.02, q)) + vec2(.1 * sin(life * 7. + m.id * 50.), life * (.6 + .6 * m.rnd.x) + .5 * e);
      vec4 c = strand(m.i * 3. + 6., life, 0.);
      m.color = vec4(mix(vivid(c, 1.), mix(uTone, uFlare, life), .6), sin(PI * life) * (.22 * q * (1. - e) + .9 * burst) * step(m.id, .35 + burst));
      m.size = 3. + 4. * m.rnd.x;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      return vec4(1, 1, 1, exp(-40. * uv.x * uv.x) * (1. - uv.y * uv.y) * step(abs(uv.y), 1.));
    }`,
  },

  // Letters wound from the copper of the coils. A bolt strikes each one, the
  // winding glows and cools, and arcs keep crawling over it.
  tesla: {
    face: 'machine',
    size: 1.7,
    tracking: 0.05,
    rise: 1,
    hold: 1.7,
    fall: 0.95,
    press: 0.6,
    motes: 2600,
    pose: `${strike}
    void pose(inout Pose o) {
      // The blow drives a letter down, and it springs back on its winding.
      float t = max(0., struck(o.i));
      o.move.y = -.14 * exp(-9. * t) * cos(34. * t) * step(.001, t) + .012 * uFlash * sin(o.i * 5. + uTime * 40.);
      o.alpha = step(.001, t);
    }`,
    lib: `${strike}${square}
    float crackle(float x, float t, float k) {
      float n = floor(t);
      float a = noise(vec2(x * 5. + 17. * hash(n + k), k)) - .5 + .6 * (noise(vec2(x * 14. + 9. * hash(n * 1.3 + k), k)) - .5);
      return a + .3 * (noise(vec2(x * 37. + n, k)) - .5);
    }
    vec3 plasma(float i, float s) { return mix(vivid(strand(i * 5. + 1., s * .3 - uTime * .4, 0.), 1.), uTone, .2); }`,
    under: `vec4 under(Ink i) {
      float t = struck(i.i), gone_ = spent(i.i);
      float on = step(.001, t) * (1. - ramp(.0, .8, gone_));
      float off = max(0., -i.d), heat = exp(-2.6 * max(0., t));
      // Discharge that hugs the outline and jumps to a new path 14 times a second.
      float ring = off - .045 - .07 * abs(crackle(i.s * 1.1 + i.i, uTime * 14. + i.i * 3., 2.));
      float bright = step(.42, hash(floor(uTime * 7.) + i.i * 13.)) * .8 + uFlash + 2. * heat + 1.6 * sin(PI * sat(gone_ * 1.2));
      // It lets go of the letter here and there.
      bright *= .22 + 1.1 * ramp(.34, .62, noise(vec2(i.s * 1.7 + 5. * hash(floor(uTime * 7.) + i.i), i.i + 3.)) + .5 * heat);
      vec3 gas = plasma(i.i, i.s);
      vec3 light = mix(gas, vec3(1.), .55) * exp(-abs(ring) / .008) * bright * .75;
      light += gas * exp(-abs(ring) / .04) * bright * .16;
      // One arc runs behind the whole word. Every letter draws its own part.
      vec2 own = plot(i.i);
      float mine = step(own.x, i.p.x) * step(i.p.x, own.y);
      float line = i.p.y - letter(i.i).z - .34 - .62 * crackle(i.p.x * .55, uTime * 9., 5.);
      float span = mine * (.35 + .65 * step(.35, hash(floor(uTime * 9.)))) * (.6 + .7 * uBass + uFlash);
      light += (mix(gas, vec3(1.), .6) * exp(-abs(line) / .009) * .9 + gas * exp(-abs(line) / .05) * .28) * span;
      // The coils behind are copper too: keep them away from the letters.
      float shade = .92 * min(1., 1.7 * exp(-off / .1));
      light += gas * exp(-off / .06) * (.12 + .5 * heat + .2 * uBass);
      return vec4(light + uBed * .08 * shade, shade) * on;
    }`,
    body: `vec4 body(Ink i) {
      float t = struck(i.i), gone_ = spent(i.i);
      // Burnt through in a ragged front that runs along the wire.
      float fuse = 1.25 * gone_ - .55 * noise(vec2(i.s * 5., i.i)) - .25;
      float left = 1. - ramp(0., .05, fuse);
      float a = solid(i, .012) * step(.001, t) * left;
      float cool = max(0., t) + .25;
      float heat = exp(-2.2 * cool) * 1.6 + .55 * uFlash + .9 * crest(i.p.x, .6) + 3. * exp(-sq((fuse + .03) / .05)) * step(.001, gone_);
      // Turns of wire, slightly askew, each with a lamp in it.
      float turn_ = i.s / .062 + .42 * i.n;
      float w = 2. * fract(turn_) - 1.;
      float round_ = sqrt(max(0., 1. - w * w)), side = sqrt(max(.04, 1. - i.n * i.n * .9));
      vec3 normal = normalize(vec3(i.n * .8, w * .9, round_ * side + .15));
      float top = sat(.35 + .65 * dot(normal, normalize(vec3(-.4, .62, .62))));
      // Polished, and warm from the current: brighter than any coil in the hall.
      vec3 wire = mix(vec3(1., .62, .26), vivid(strand(i.i * 5. + 9., i.s * .4, i.n), .7), .2);
      vec3 col = wire * (.34 + 1.05 * top * round_ * side);
      col += vec3(1., .86, .6) * pow(top, 7.) * round_;
      col = mix(col, vec3(1., .88, .66), .7 * (1. - ramp(.0, .022, i.d)));
      vec3 gas = plasma(i.i, i.s);
      // Current in the turns, and one thin arc crawling over them.
      float pulse = pow(sat(.5 + .5 * sin(i.s * 5. - uTime * 6. + i.i)), 12.);
      col += gas * pulse * round_ * (.4 + .6 * uBass);
      float arc = i.n - 1.5 * crackle(i.s * .8 + i.i * 2., uTime * 13. + i.i, 8.);
      col += mix(gas, vec3(1.), .7) * exp(-abs(arc) / .09) * (.4 + .9 * uFlash + .5 * uBass) * step(.3, hash(floor(uTime * 6.) + i.i * 7.));
      vec3 glow = mix(vec3(1., .42, .12), vec3(1., .95, .84), sat(heat));
      col = mix(col, glow * (.75 + .5 * round_), sat(heat * .8));
      return vec4(col * a, a);
    }`,
    mote: `${strike}
    // How far the bolt is off its straight way.
    vec2 zag(float u, float i, float n) {
      float jag = 0., k = 3., w = .5;
      for (int j = 0; j < 3; j++) {
        float x = u * k, seed = n * 7. + k;
        jag += (mix(hash(floor(x) + seed), hash(floor(x) + 1. + seed), fract(x)) - .5) * w;
        k *= 2.7;
        w *= .45;
      }
      return vec2(jag * 1.5 * sin(PI * min(1., u * 1.1)), 0.);
    }
    void mote(inout Mote m) {
      vec4 me = letter(m.i);
      float t = struck(m.i), gone_ = spent(m.i);
      float n = floor(uTime * 16.) + m.i * 3.;
      if (m.id < .55) {
        // The bolt itself, a bead chain that is redrawn while it burns.
        float life = t / .34, u = hash(m.id * 7919. + .3);
        float on = step(.001, t) * step(life, 1.) * (1. - life);
        vec2 top = vec2(me.x + 1.5 * (hash(m.i + 4.) - .5), me.z + 3.6), foot = vec2(me.x, me.z + .5);
        vec2 a = zag(u, m.i, n), b = zag(u + .02, m.i, n);
        m.p = mix(top, foot, u) + vec2(a.x, 0.);
        // Short strokes laid along the bolt, and a soft light around them.
        float halo = step(m.rnd.y, .22);
        vec2 way = (foot - top) * .02 + vec2(b.x - a.x, 0.);
        m.angle = atan(way.y, way.x);
        m.kind = 1. - halo;
        m.color = vec4(mix(vivid(strand(m.i * 5. + 1., u, 0.), 1.), vec3(1.), .25 + .6 * (1. - halo)), on * mix(1., .16, halo));
        m.size = mix(13., 30., halo);
        return;
      }
      // Sparks thrown off by the blow, and again as the wire burns away.
      float s = uExit > 0. ? gone_ - .5 * m.rnd.x : t;
      float life = s / (.35 + .5 * m.rnd.y);
      vec2 v = (vec2(hash(m.id * 991.), hash(m.id * 577.)) - vec2(.5, .3)) * vec2(3.2, 2.6);
      m.p = m.home + v * max(0., s) - vec2(0., 2.6 * s * s);
      float on = step(.001, life) * step(life, 1.);
      m.color = vec4(mix(vec3(1., .95, .8), vec3(1., .45, .12), life), on * (1. - life * life));
      m.size = 3. - 1.6 * life;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r2 = dot(uv, uv);
      float a = kind > .5 ? exp(-60. * uv.y * uv.y - 1.2 * uv.x * uv.x) : exp(-3.4 * r2);
      return vec4(1, 1, 1, a * (1. - smoothstep(.6, 1., r2)));
    }`,
  },

  // Beads thrown about on a sounding plate. They come to rest where it does
  // not move, and the resting lines spell the title.
  cymatics: {
    face: 'round',
    size: 1.75,
    tracking: 0.05,
    rise: 1.3,
    hold: 1.7,
    fall: 1.1,
    press: 0.35,
    motes: 3400,
    solidMotes: true,
    warp: `${wave}
    vec2 warp(vec2 p, Pose o) { return p + vec2(0., swing(p.x)); }`,
    lib: `${square}`,
    under: `vec4 under(Ink i) {
      float q = ramp(0., .5, uEnter) * (1. - ramp(.5, 1., uExit)), off = max(0., -i.d);
      // The plate is swept bare around the word, with a rim of fine sand.
      float bare = .9 * (1. - ramp(.1, .34, off)) * q;
      float rim = off - .16 - .05 * sin(uTime * 2.) - .12 * uWave.y * uWave.x;
      float dust = exp(-sq(rim / .018)) * noise(i.p * 95.) * noise(i.p * 40. + 3.);
      vec3 sand = vivid(strand(i.i * 3. + 11., i.s * .3, 0.), .8);
      return vec4(uBed * .1 * bare + sand * dust * .4 * q, bare);
    }`,
    // The groove the beads run into. The beads themselves are drawn on top.
    body: `vec4 body(Ink i) {
      float here = ramp(.4, .62, uEnter * 1.2 - .2 * i.at) * (1. - ramp(0., .3, uExit * 1.5 - .75 * abs(i.at - .5)));
      float round_ = sqrt(max(0., 1. - i.n * i.n)), a = solid(i, -.006) * here;
      vec3 paint = vivid(strand(i.i * 5. + 2., i.s * .22 + uTime * .03, .4 * i.n), 1.);
      return vec4(paint * (.16 + .42 * round_) * a, a);
    }`,
    mote: `${wave}
    vec4 ink(vec2 at, vec4 box, vec4 rim, vec4 me) {
      vec2 local = at - vec2(me.x, me.z);
      vec2 uv = vec2(box.x + local.x - rim.x, box.y + box.w - local.y + rim.y);
      return textureLod(uInk, uv * 72. / vec2(textureSize(uInk, 0)), 0.);
    }
    // Every grain belongs to one bead on the thread of a stroke. Find it: a
    // whole number of beads fits, so there is one in each round end.
    vec2 seat(inout Mote m, vec4 me, out float key) {
      vec4 box = texelFetch(uMarks, ivec2(int(m.i), 1), 0), rim = texelFetch(uMarks, ivec2(int(m.i), 2), 0);
      float pitch = max(.02, me.w / max(1., floor(me.w / .116 + .5)));
      float n = floor(m.s / pitch + .5);
      key = n + 131. * m.i;
      vec2 p = m.home;
      const float e = .014;
      for (int j = 0; j < 3; j++) {
        vec4 here = ink(p, box, rim, me);
        vec4 dx = ink(p + vec2(e, 0), box, rim, me) - ink(p - vec2(e, 0), box, rim, me);
        vec4 dy = ink(p + vec2(0, e), box, rim, me) - ink(p - vec2(0, e), box, rim, me);
        vec2 across = vec2(dx.y, dy.y), along = vec2(dx.z, dy.z);
        // Where the thread jumps to another stroke there is no slope to follow.
        float steep = length(along);
        p -= across / max(length(across), 1e-3) * here.y * .062;
        if (steep > e && steep < 4. * e) p -= along / steep * clamp(here.z - n * pitch, -.06, .06);
      }
      return p;
    }
    void mote(inout Mote m) {
      float x = m.rnd.x, key;
      float t = uEnter * 1.3 - .3 * m.at - .35 * x;
      vec4 me = letter(m.i);
      vec2 rest = seat(m, me, key);
      // First each letter is a figure of the plate, then the sound changes.
      vec2 rose = emblem(m.id * 7.3 + m.i * .13) * .56;
      vec2 start = vec2(me.x, me.z + .34) + rose;
      float go = ramp(.16, .48, t);
      float bounce = abs(sin(t * 17. + m.id * 40.)) * exp(-4.5 * max(0., t - .1)) * ramp(.1, .16, t);
      vec2 p = mix(start, rest, go);
      p.y += .9 * bounce * (.4 + m.rnd.y) * (1. - ramp(.7, 1., uEnter)) + .5 * sin(PI * go) * m.rnd.y;
      p.x += .5 * sin(PI * go) * (m.rnd.y - .5);
      float show = ramp(-.12, .02, t);
      // The width of the thread in the pixels of this stage.
      float bead = .137 * uStage.w / max(.7, uStage.y / 720.);
      m.size = mix(4.4, bead * (1. + .14 * crest(rest.x, .7)), go * go);
      // Then the plate is struck, from the middle outwards.
      float e = uExit * 1.5 - .75 * abs(m.at - .5) - .35 * x;
      if (e > 0. && uExit > 0.) {
        vec2 v = vec2(cos(m.id * 97.), sin(m.id * 97.)) * (.3 + 1.1 * m.rnd.y);
        p = rest + v * e * 1.3 + vec2(0., 2.2 * e - 3.4 * e * e);
        show = 1. - ramp(.35, .72, e);
        m.size *= 1. - .45 * ramp(0., .4, e);
      }
      // A few loose ones keep dancing on every beat.
      if (m.id < .025 && uExit <= 0.) {
        float hop = fract(uTime * (.7 + .5 * x) + m.rnd.y);
        p = m.home + vec2(.2 * (x - .5), .14 + (.16 + .5 * uBass) * 4. * hop * (1. - hop));
        show = ramp(.9, 1., uEnter) * ramp(0., .12, hop) * (1. - ramp(.85, 1., hop));
        m.size = .5 * bead;
      }
      m.p = p + vec2(0., swing(p.x) * go);
      float tone = hash(key);
      vec4 c = strand(m.i * 5. + 2., key * .025 + uTime * .03, tone * 1.6 - .8);
      vec3 paint = vivid(c, 1.);
      // A dark bead leaves a hole in its letter, so the deep colours are paler.
      float pale = max(.16 + .4 * pow(sat(.5 + .5 * sin(rest.x * 1.3 - uTime * 1.6)), 4.), .8 * ramp(.82, .42, lum(paint)));
      paint = mix(paint, vec3(1., .95, .84), pale);
      m.color = vec4(paint * (1. + .5 * crest(rest.x, .6) + .3 * uFlash), show);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r2 = dot(uv, uv);
      vec3 n = vec3(uv, sqrt(max(0., 1. - r2)));
      // The scene lights its beads from the upper left.
      float sun = sat(dot(n, vec3(-.43, .72, .54)));
      vec2 g = uv - vec2(-.3, .4);
      float glint = exp(-21. * dot(g, g));
      return vec4(vec3(.22 + 1.02 * sun + .2 * (1. - n.z) + .9 * glint), 1. - smoothstep(.8, 1., r2));
    }`,
  },
};
