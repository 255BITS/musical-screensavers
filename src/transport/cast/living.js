// Vertex shaders see only glsl.js, so what several hands need is kept here.
// `ink` reads the map of a letter at p (ems on the line) and `pen` tells
// which way the pen was going, so a particle can follow the stroke itself.
const nib = `
vec4 ink(float i, vec2 p) {
  vec4 mark = letter(i);
  vec4 box = texelFetch(uMarks, ivec2(int(i), 1), 0), rim = texelFetch(uMarks, ivec2(int(i), 2), 0);
  vec2 at = vec2(p.x - mark.x - rim.x, box.w - (p.y - mark.z - rim.y));
  at = box.xy + clamp(at, vec2(.03), box.zw - .03);
  return textureLod(uInk, at * 72. / vec2(textureSize(uInk, 0)), 0.);
}
vec2 pen(float i, vec2 p) {
  const vec2 e = vec2(.035, 0);
  vec2 g = vec2(ink(i, p + e.xy).z - ink(i, p - e.xy).z, ink(i, p + e.yx).z - ink(i, p - e.yx).z);
  return g / max(length(g), .001);
}
vec2 outwards(float i, vec2 p) {
  const vec2 e = vec2(.03, 0);
  vec2 g = vec2(ink(i, p - e.xy).x - ink(i, p + e.xy).x, ink(i, p - e.yx).x - ink(i, p + e.yx).x);
  return g / max(length(g), .001);
}`;
// Letters that travel must not cross the buttons of the player or leave by
// the top of the picture. Both answers are in ems.
export const berth = `
float berth(vec2 p) {
  vec2 css = place(p);
  return max(0., .765 * uStage.y - css.y) / uStage.w + 9. * (1. - ramp(.58, .66, css.x / uStage.x));
}
float overhead(float tall) {
  float top = place(vec2(uLine.x * .5, tall + .53 * step(1.5, uLine.w))).y;
  return max(0., .012 * uStage.y - top) / uStage.w;
}`;
// A power of a negative number has no value in GLSL, and some screens show it.
const square = 'float sq(float x) { return x * x; }';
// Reduced motion holds the finished word still and only fades it.
const still = 'o.alpha *= uEnter >= 1. && uExit <= 0. ? uTake.w : 1.;';

// Water and leaves are in the strands too, and a seed can dye the flower or
// the jellyfish. Take the strand closest in hue to the brightest thing near
// the title, and prefer a warm one when that is hard to tell.
const blush = `
vec3 hueOf(vec3 c) {
  c = c / max(.05, max(c.r, max(c.g, c.b)));
  return c - (c.r + c.g + c.b) / 3.;
}
vec4 kindred(float k, float s, float n) {
  vec3 want = hueOf(uLight) + vec3(.1, -.1, .0);
  vec4 sum = vec4(0);
  for (int j = 0; j < 4; j++) {
    vec4 c = strand(k + 7. * float(j), s, n);
    vec3 h = hueOf(c.rgb);
    sum += vec4(c.rgb, 1.) * exp(12. * dot(h, want) / max(.12, length(h) * length(want)));
  }
  return sum / sum.a;
}
// The same hue at full depth.
vec3 rosy(vec4 c) { return pow(c.rgb / max(.05, max(c.r, max(c.g, c.b))), vec3(2.1)); }
vec3 glassy(vec4 c) { return pow(c.rgb / max(.05, max(c.r, max(c.g, c.b))), vec3(1.55)); }`;

// One swimming stroke of a jellyfish, shared by a letter and its tentacles.
const jelly = `${berth}
void jelly(float i, vec4 mark, out vec2 move, out vec2 size, out float angle, out float here, out float squeeze) {
  float at = mark.x / max(uLine.x, .001);
  float t = uTime * 2.1 + i * .83;
  float f = .5 + .5 * sin(t + .35 * sin(t * .74));
  squeeze = f * f * (.75 + .6 * uBass);
  float come = sat(uEnter * 1.75 - .5 * at - .25 * hash(i + 3.));
  float go = sat(uExit * 1.75 - .5 * at - .25 * hash(i + 9.));
  // It rises in strokes, never on a rail.
  float q = 1. - come;
  float low = q * q * (3.1 + 1.6 * hash(i + 5.)) + .34 * q * sin(come * 13.);
  low = min(low, berth(mark.xz));
  float up = go * go * (3.2 + 1.4 * hash(i + 7.)) - .2 * go * sin(go * 12.) - overhead(1.18);
  move = vec2((hash(i) - .5) * 2.4 * q * q + (hash(i + 2.) - .5) * 1.6 * go * go, up - low + .05 * cos(t) + .11 * crest(mark.x, .9) + (uLine.w > 1. ? .14 : 0.));
  size = vec2(1. - .1 * squeeze, 1. + .08 * squeeze) * mix(.35, 1., ease(come)) * mix(1., .55, go * go);
  angle = .045 * sin(t * .5 + i) + .5 * (hash(i + 4.) - .5) * (q + go * go);
  here = ramp(0., .4, come) * (1. - ramp(.4, 1., go));
}`;

export const living = {
  // Every letter glows inside a bell of its own: a clear hood with ribs, a
  // bright scalloped hem, and threads that hang from it and lag behind.
  medusa: {
    face: 'round',
    size: 1.5,
    tracking: 0.2,
    rise: 1.45,
    hold: 1.7,
    fall: 1.35,
    press: 0.55,
    motes: 3800,
    pose: `${jelly}
    void pose(inout Pose o) {
      float here, squeeze;
      jelly(o.i, o.mark, o.move, o.size, o.angle, here, squeeze);
      o.alpha = here;
      ${still}
    }`,
    lib: blush + square,
    under: `vec4 under(Ink i) {
      vec3 hue = glassy(kindred(mod(i.i, 3.) * 3. + 1., .3 + .25 * i.q.y - uTime * .03, i.q.x));
      vec3 coral = mix(hue, vec3(1., .82, .68), .7);
      vec4 mark = letter(i.i);
      // A dome wide enough for the letter, flared a little at the hem. It is
      // lower over a small letter, whose plate ends sooner.
      float plate = texelFetch(uMarks, ivec2(int(i.i), 1), 0).w + texelFetch(uMarks, ivec2(int(i.i), 2), 0).y;
      float W = mark.y * .5 + .14, H = min(1., plate - .19), y = max(0., i.q.y + .06);
      float round_ = pow(max(0., 1. - pow(min(1., y / H), 2.7)), .37) * (1. + .07 * exp(-y * 9.));
      float u = i.q.x / (W * max(round_, .02)), lon = asin(clamp(u, -1., 1.));
      float f = pow(pow(abs(i.q.x) / (W * (1. + .07 * exp(-y * 9.))), 2.7) + pow(y / H, 2.7), .37);
      // The near side of the hem hangs lower, and is scalloped.
      float hem = -.1 - .05 * cos(lon) + .028 * abs(cos(lon * 4.5)) + .008 * sin(uTime * 2.4 + lon * 5. + i.i);
      float in_ = min((1. - f) * .4, i.q.y - hem);
      float inside = smoothstep(-.005, .008, in_), up = i.q.y - hem;
      float edge = exp(-sq((1. - f) * .4 / .018)) * step(hem, i.q.y);
      float frill = exp(-sq(up / .017)) * smoothstep(1.03, .99, f);
      frill += .5 * exp(-sq((up - .06) / .01)) * inside;
      float ribs = pow(.5 + .5 * cos(lon * 16.), 12.) * inside * ramp(.02, .3, up);
      vec2 g = vec2(lon * 8., i.q.y * 12.);
      g.x += .5 * floor(g.y);
      float spots = (1. - ramp(.12, .3, length((fract(g) - .5) * vec2(max(.3, cos(lon)), 1.)))) * inside * ramp(.55, .05, up);
      float live = .84 + .4 * uBass + .4 * crest(i.p.x, .8);
      // Light runs down the bell with every stroke of it.
      float run = exp(-sq((i.q.y - mix(1., -.2, fract(uTime * .33 + i.i * .37))) / .1)) * inside;
      float body_ = inside * mix(.7, .34, cos(lon)) * mix(1., .8, ramp(0., .9, up));
      vec3 col = hue * (body_ + .26 * ribs + .4 * spots + .22 * run + .3 * edge) + coral * (.24 * edge + .95 * frill + .3 * spots * exp(-up * 6.));
      // It stays dim right behind the letter.
      col *= mix(.45, 1., ramp(.0, .1, -i.d));
      col = col * live + hue * .16 * exp(-sq(max(0., f - 1.) / .16)) * (1. - inside) * smoothstep(-.3, .1, up) * ramp(.4, .3, -i.d);
      float shade = max(.8 * inside, .7 * halo(i, .05) * inside);
      return vec4(uBed * .24 * shade + col, shade);
    }`,
    body: `vec4 body(Ink i) {
      const float grow = .018;
      float d = i.d + grow;
      vec3 hue = glassy(kindred(mod(i.i, 3.) * 3. + 1., i.s * .45 - uTime * .04, i.n * .8));
      vec3 pearl = mix(hue, vec3(1., .95, .9), .86);
      float skin = solid(i, grow);
      float lip = exp(-sq((d - .014) / .014));
      float glow = .5 + .5 * sin(i.s * 5. - uTime * 2.4 + i.i);
      vec3 col = mix(hue, pearl, .68 + .3 * glow + .2 * crest(i.p.x, .6));
      col = mix(col * (.86 + .14 * (1. - i.n * i.n)), pearl, .75 * lip) * (.94 + .16 * uBass);
      return vec4(col * skin, skin * .96);
    }`,
    mote: `${square}
    ${jelly}${blush}
    void mote(inout Mote m) {
      // Beads strung on threads: up to six for a letter, two of them veils.
      // Long titles have fewer, so that a thread stays a line.
      float idx = floor(m.id * 3800.), own = clamp(floor(3800. / (46. * uLine.y)), 3., 6.);
      float strings = uLine.y * own, string = mod(idx, strings), beads = floor(3800. / strings);
      float age = (floor(idx / strings) + .5) / beads;
      if (age > 1.) { m.color = vec4(0); return; }
      float i = mod(string, uLine.y), j = floor(string / uLine.y);
      vec4 mark = letter(i);
      vec2 move, size; float angle, here, squeeze;
      jelly(i, mark, move, size, angle, here, squeeze);
      float r = hash(string * 1.37 + 5.);
      bool veil = j < 1. || j == 5.;
      float u = veil ? (j < 1. ? -.18 : .24) : j == 1. ? -.88 : j == 2. ? .9 : j == 3. ? -.46 : .56;
      u += .1 * (r - .5);
      vec2 base = vec2(u * (mark.y * .5 + .16), -.09 - .05 * cos(u * 1.4)) - vec2(0, .32);
      base = vec2(0, .32) + turn(angle) * (base * size) + move + mark.xz;
      float lag = uTime * 2.1 + i * .83 - age * 5.2;
      float reach = (veil ? .85 + .3 * r : 1. + .75 * r) * (1. + .2 * squeeze) * size.y * (uLine.w > 1. ? .5 : 1.);
      // Threads trail behind a letter that travels.
      reach *= 1. + 1.6 * sin(PI * uEnter) * (1. - uEnter) + .5 * uExit;
      reach = min(reach, berth(base) + .12);
      float sway = .15 * sin(lag + r * 6.) + .06 * sin(2.3 * lag + r * 20. + uVoice[0].x);
      m.p = base + vec2(sway * age * (1.1 + age) - move.x * .1 * age * step(.001, uExit), -age * reach);
      float hot = exp(-sq((age - fract(uTime * .5 + r * 7.)) / .08));
      if (veil) m.p.x += (.03 + .05 * age) * sin(age * 22. + lag * 1.4) * (1. - .4 * age);
      vec3 hue = glassy(kindred(mod(i, 3.) * 3. + 1., .3 + age * .6 + r, .3));
      vec3 tint = veil ? hue : mix(hue, vec3(1., .8, .68), .5 + .4 * hot);
      float fade = pow(1. - age, .7) * smoothstep(0., .05, age + .02);
      m.color = vec4(tint, here * fade * ((veil ? .5 : .62) + .45 * hot + .3 * uBass));
      m.size = (veil ? 8. - 4. * age : 2.8 - .9 * age) + 1.2 * hot;
    }`,
  },
  // A school that writes. The fish pour in as one stream and close up nose
  // to tail until each stroke is a shining ball of them, still swimming along
  // it. Then something larger comes through.
  shoal: {
    face: 'wave',
    size: 1.85,
    tracking: 0.05,
    rise: 1.35,
    hold: 1.7,
    fall: 1.2,
    press: 0.6,
    twist: 0.2,
    motes: 4000,
    solidMotes: true,
    pose: `void pose(inout Pose o) {
      o.move.y = .045 * sin(uTime * .9 + o.mark.x * .8) + .06 * crest(o.mark.x, 1.);
      ${still}
    }`,
    lib: `
    // The hunter passes at the same moment for the water and for the fish.
    float dense(Ink i) {
      float here = ramp(.85, 1.25, uEnter * 1.8 - .5 * i.at);
      return here * (1. - ramp(-.02, .1, uExit * 1.3 - (i.p.x + 1.) / (uLine.x + 4.)));
    }
    // Two or three lanes of fish in a stroke. x: 0 at the tail, 1 at the nose.
    // Returns how deep inside a fish this pixel is, who it is, and its place in it.
    vec4 fish(Ink i) {
      float lanes = 1.25 * i.n + 1.5, lane = floor(lanes), y = fract(lanes) - .5;
      float swim = i.s / .2 - uTime * (.5 + .12 * lane) + .41 * lane + .3 * i.i;
      float x = fract(swim), who = hash(mod(floor(swim), 97.) + 7. * lane + 31. * i.i);
      y += .07 * sin(6. * x - uTime * 9. + who * 40.) * (1. - x);
      float body = .47 * pow(max(0., sin(PI * sat((x - .13) / .87))), .62) * (1.12 - .3 * x);
      float tail = .44 * sat((.23 - x) / .2);
      return vec4(max(body, tail) - abs(y), who, x, y);
    }`,
    under: `vec4 under(Ink i) {
      float a = max(.94 * halo(i, .075), .5 * halo(i, .2)) * dense(i);
      return vec4(uBed * .16 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      vec4 f = fish(i);
      vec3 own = vivid(strand(2. + 5. * mod(i.i, 4.), i.s * .4 - uTime * .1, i.n * .8), 1.);
      // Silver flanks, a darker back, and now and then a gold one.
      vec3 coat = mix(own, vec3(.93, 1., 1.), .62);
      if (f.y > .87) coat = mix(uFlare, vec3(1., .9, .62), .35);
      float on = smoothstep(-.05, .07, f.x);
      vec3 col = mix(own * .5 + vec3(.0, .05, .08), coat * mix(1.06, .82, smoothstep(-.25, .4, f.w)), on);
      col *= 1. - .75 * smoothstep(.1, .05, length((f.zw - vec2(.86, .06)) * vec2(1., .55))) * on;
      // They roll together, so one light runs through the whole word.
      float roll = pow(.5 + .5 * sin(i.p.x * 2.1 + i.p.y * 1.3 - uTime * 2.3), 8.);
      col += vec3(.75, 1., 1.) * (.3 * roll + .55 * crest(i.p.x, .5)) * (.35 + .65 * on);
      // The outside of the ball is the brightest.
      col = mix(col, mix(coat, vec3(.95, 1., 1.), .6), .7 * (1. - ramp(.0, .026, i.d)));
      float a = solid(i, .008 + .022 * sat(f.x * 3.)) * dense(i);
      return vec4(col * a, a);
    }`,
    mote: `${nib}
    void mote(inout Mote m) {
      float idx = floor(m.id * 4000.);
      float unit = uStage.w / max(.7, uStage.y / 720.);
      float side = hash(uWave.z + 2.) < .5 ? -1. : 1.;
      float hunter = uExit * 1.3;
      if (idx > 3998.5) {
        // One long shadow with a pale belly crosses the word.
        m.p = vec2(hunter * (uLine.x + 4.) - 1.4, .3 + .16 * sin(uExit * 5.));
        m.color = vec4(vec3(1), step(.0001, uExit) * ramp(1., .9, uExit) * ramp(0., .06, uExit));
        m.size = 2.5 * unit;
        m.kind = 5.;
        m.angle = .1 * cos(uExit * 5.);
        return;
      }
      // Swim with the pen, a third of an em at a time.
      float u = fract(uTime * (.3 + .26 * m.rnd.y) + m.id * 731.7);
      vec2 dir = pen(m.i, m.home);
      vec2 half_ = pen(m.i, m.home + dir * (u - .5) * .16);
      if (dot(half_, dir) < .2) half_ = dir;
      vec2 p = m.home + (dir + half_) * .5 * (u - .5) * .3;
      // A short title needs fewer fish, or they would hide one another.
      float called = step(hash(idx), uLine.y * 260. / 4000.);
      float show = smoothstep(-.03, .02, ink(m.i, p).x) * pow(max(0., sin(PI * u)), .4) * called;
      // They close up into the stroke, see fish(). The hunter opens it again.
      show *= 1. - ramp(.9, 1.3, uEnter * 1.8 - .5 * m.at);
      vec2 head = half_;
      // The whole school comes round in one long turn.
      float come = sat(uEnter * 1.7 - .45 * m.at - .22 * m.rnd.x);
      float q = ease(come);
      vec2 from = vec2(uLine.x * .5 + side * (uLine.x * .5 + 3.5 + 6. * m.rnd.x), .3 + 1.7 * side + 2.6 * (m.rnd.y - .5));
      vec2 bend = vec2(mix(from.x, p.x, .45), p.y - 1.9 * side + 1.4 * (m.rnd.x - .5));
      vec2 path = mix(mix(from, bend, q), mix(bend, p, q), q);
      vec2 way = mix(bend - from, p - bend, q);
      if (come < 1.) {
        head = normalize(mix(normalize(way + vec2(.001, 0)), head, ramp(.82, 1., q)));
        p = path;
        show = mix(called, show, ramp(.7, 1., q)) * ramp(0., .14, come);
      }
      // Scatter: away from the jaws, fast at first.
      float e = sat((hunter - (m.home.x + 1.2 + .5 * m.rnd.x) / (uLine.x + 4.)) * 3.4);
      if (e > 0.) {
        vec2 away = normalize(vec2(.35 + 1.1 * m.rnd.x, (m.home.y - .3) * 3.2 + 2.2 * (m.rnd.y - .5)));
        float dash = 1. - pow(1. - e, 3.);
        p += away * dash * (1.3 + 2.3 * m.rnd.y);
        head = normalize(mix(head, away, ramp(0., .15, e)));
        show = max(show, ramp(0., .06, e) * called) * (1. - ramp(.45, 1., e));
      }
      m.p = p;
      vec4 c = strand(m.i * 5. + 2. + floor(m.rnd.x * 5.), m.rnd.y * 1.7 + uTime * .02, .5);
      vec3 col = mix(vivid(c, 1.), vec3(.93, 1., 1.), .45);
      if (m.rnd.x > .87) col = mix(uFlare, vec3(1., .9, .62), .35);
      // Bodies roll together and the light runs through the school.
      float roll = pow(.5 + .5 * sin(m.p.x * 2.1 + m.p.y * 1.3 - uTime * 2.3), 10.);
      col = mix(col, vec3(.86, 1., 1.), .4 * roll + .5 * crest(m.p.x, .5));
      m.color = vec4(col * (.9 + .5 * uFlash), show);
      m.size = unit * (.17 + .07 * m.rnd.y) * (.55 + .45 * show);
      m.angle = atan(head.y, head.x);
      m.kind = (head.x < 0. ? -1. : 1.) * (1. + m.rnd.y);
    }`,
    sprite: `${square}
    vec4 sprite(vec2 uv, float kind) {
      if (kind > 4.) {
        // A barracuda: long, dark, forked tail, light below.
        uv.y += .04 * sin(uv.x * 4. + uTime * 9.) * (1. - uv.x);
        float h = .155 * pow(max(0., (1. - uv.x) * (uv.x + .74)), .55) * (uv.x > .55 ? 1. - .5 * (uv.x - .55) : 1.);
        float t = sat((-.62 - uv.x) / .34);
        h = max(h, t > 0. && uv.x > -.96 + .2 * (1. - abs(uv.y) / .26) ? .02 + .25 * t : 0.);
        h = max(h, (uv.y > 0. ? .14 : .11) * exp(-sq((uv.x + .28) / .09)));
        float a = smoothstep(.012, -.012, abs(uv.y) - h);
        vec3 c = mix(vec3(.62, .8, .85), vec3(.015, .05, .09), smoothstep(-.07, .02, uv.y));
        c *= 1. - .9 * smoothstep(.024, .012, length(uv - vec2(.74, .025)));
        return vec4(c, .94 * a);
      }
      uv.y *= sign(kind);
      float k = fract(abs(kind)) * TAU;
      uv.y += .16 * sin(uv.x * 2.6 + uTime * 13. + k) * (.75 - uv.x) * .7;
      float h = .37 * pow(max(0., (1. - uv.x) * (uv.x + .62)), .6);
      float t = sat((-.42 - uv.x) / .5);
      h = max(h, t > 0. && uv.x > -.98 + .3 * (1. - abs(uv.y) / .5) ? .04 + .44 * t : 0.);
      float a = smoothstep(.09, .02, abs(uv.y) - h);
      float light = mix(1.35, .5, smoothstep(-.24, .26, uv.y));
      light += .55 * exp(-sq((uv.y - .02) / .07)) * step(-.5, uv.x);
      light *= 1. - .85 * smoothstep(.15, .07, length(uv - vec2(.6, .07)));
      // A dark outline keeps one fish apart from the next.
      light *= .3 + .7 * smoothstep(-.02, .06, h - abs(uv.y));
      return vec4(vec3(light), a);
    }`,
  },
  // A stem writes the word, then petals of the lotus open along it. Whole
  // flowers open at the turns and a dragonfly comes to sit on it.
  garden: {
    face: 'script',
    size: 2.05,
    rise: 1.55,
    hold: 1.7,
    fall: 1.4,
    press: 0.35,
    motes: 1200,
    solidMotes: true,
    pose: `void pose(inout Pose o) {
      o.move.y = .02 * sin(uTime * .8 + o.i * .9) + .06 * crest(o.mark.x, .8);
      o.angle = .018 * sin(uTime * .6 + o.i * 1.7);
      ${still}
    }`,
    lib: `${blush}${square}
    // Ems of stem that have grown past this point.
    float grown(Ink i) {
      float t = (uEnter * 1.12 * 4.2 - i.i / max(uLine.y, 1.)) / 3.2;
      return t * (i.len + .06) - i.s;
    }
    float loose(Ink i) { return ramp(-.12, .1, uExit * 1.45 - .4 * i.at - .8 * hash(floor(i.s / .13) + i.i * 9.) * .8); }`,
    under: `vec4 under(Ink i) {
      float a = .84 * halo(i, .12) * ramp(-.1, .5, grown(i)) * (1. - loose(i));
      return vec4(uBed * .2 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float past = grown(i), side = step(0., i.n);
      // Petals overlap along the stem and alternate left and right.
      float t = i.s / .23 - .62 * abs(i.n) + .5 * side;
      float f = fract(t), cell = floor(t) + side * 13. + i.i * 5.;
      // The last buds open together.
      float open = max(ramp(.02, .7, past - .16 * hash(cell)), ramp(.72, .92, uEnter - .12 * hash(cell + 3.) + .04));
      // Each one bulges over the edge of the stroke, so the outline is petals.
      float bulge = sin(PI * min(1., .12 + .88 * f));
      float wide = solid(i, .018 + .02 * bulge + .006 * sin(uTime * 1.3 + cell));
      float petal = wide * smoothstep(.12, -.04, abs(i.n) - mix(.1, 1.4, open));
      vec3 deep = rosy(kindred(cell, f * .7 + .1, i.n * .8));
      vec3 pale = mix(deep, vec3(1., .99, .97), .72);
      vec3 col = mix(mix(deep, pale, .25), pale, ramp(.0, .45, f + .1 * abs(i.n)));
      // The tip of one petal shades the root of the next.
      col *= .76 + .24 * ramp(0., .2, f);
      col += .16 * exp(-sq((f - .93) / .05)) + .35 * crest(i.p.x, .5) * pale;
      col = mix(col, deep * .8, .3 * exp(-sq(i.n / .06)));
      // The stem: jade, with a light along its back.
      float stem = smoothstep(.46, .3, abs(i.n)) * solid(i, 0.) * step(0., past);
      vec3 jade = mix(vec3(.08, .42, .16), vec3(.62, .96, .45), exp(-sq((i.n + .05) / .14)));
      jade += vec3(.6, .7, .3) * exp(-past * past * 60.);
      col = mix(jade, col, petal * ramp(.1, .5, open));
      float a = max(petal, stem) * (1. - loose(i));
      return vec4(col * a, a);
    }`,
    mote: `${nib}${blush}
    void mote(inout Mote m) {
      const float N = 1200.;
      float idx = floor(m.id * N), flowers = min(12., .5 * uLine.y + 1.);
      float unit = uStage.w / max(.7, uStage.y / 720.);
      // The pen of body(): when does the stem reach this place?
      vec4 mark = letter(m.i);
      float t = (uEnter * 1.12 * 4.2 - m.i / max(uLine.y, 1.)) / 3.2;
      float past = t * (mark.w + .06) - m.s;
      if (idx > N - 2.5) {
        // Two dragonflies. Each finds the top of a letter and settles there.
        float k = N - 1. - idx, seat = floor(uLine.y * (k < .5 ? .22 : .78));
        vec4 at = letter(seat);
        vec2 top = vec2(at.x, at.z + 1.05);
        for (int j = 0; j < 8; j++) top.y -= max(.01, -ink(seat, top).x);
        float come = ramp(.35 + .2 * k, 1., uEnter), go = ramp(.1 + .15 * k, .8, uExit);
        float air = max(1. - come, go), s = k < .5 ? -1. : 1.;
        vec2 far = vec2(s * (4.5 + 2. * sin(uTime * .9)), 2.6 + .7 * cos(uTime * 1.7 + k));
        m.p = top + vec2(s * .04, .27) + far * air * air + .05 * vec2(sin(uTime * 2.3 + k), cos(uTime * 3.1)) * (.3 + air);
        m.angle = PI * .5 + s * (.42 - 1.2 * air) + .07 * sin(uTime * 1.3 + k);
        m.size = .84 * unit;
        m.color = vec4(vec3(1), ramp(0., .3, come) * (1. - ramp(.6, 1., go)));
        m.kind = 2.;
      } else if (idx > N - 3. - flowers) {
        // A lotus opens where the stem has passed.
        vec2 out_ = outwards(m.i, m.home);
        // It leans out of the word: never over a stroke, never in a loop,
        // never between two letters.
        float wide = .22 + .13 * m.rnd.x;
        m.p = m.home + out_ * (ink(m.i, m.home).x + .36 * wide);
        float open = back(sat((past - .35) * 1.1)) * (1. - ramp(.0, .55, uExit * 1.4 - .5 * m.at));
        open *= step(ink(m.i, m.home + out_ * (ink(m.i, m.home).x + .75 * wide)).x, -.5 * wide);
        if (m.i > .5) open *= step(ink(m.i - 1., m.p).x, -.55 * wide);
        if (m.i < uLine.y - 1.5) open *= step(ink(m.i + 1., m.p).x, -.55 * wide);
        m.size = unit * wide * open * (1. + .1 * uBass + .14 * crest(m.p.x, .5));
        m.angle = m.rnd.y * TAU + uTime * .07;
        m.color = vec4(vec3(1), step(.02, open));
        m.kind = 3. + floor(m.rnd.x * 31.) / 32.;
      } else if (idx < 520.) {
        // On the way out the petals come off and float away.
        float e = sat((uExit * 1.45 - .4 * m.at - .64 * m.rnd.x + .05) / .55);
        m.p = m.home + vec2(e * (1.3 + m.rnd.y), .25 * sin(e * 5. + m.rnd.x * 9.) + e * (m.rnd.y - .35) * 1.3);
        m.size = unit * (.15 + .09 * m.rnd.y);
        m.angle = m.rnd.x * TAU + e * 3.;
        vec4 c = kindred(floor(m.rnd.x * 32.), m.rnd.y, 0.);
        m.color = vec4(mix(rosy(c), vec3(1, .98, .96), .55), ramp(0., .1, e) * (1. - ramp(.5, 1., e)));
        m.kind = 4.;
      } else {
        // Pollen lifts from the open petals.
        float life = fract(uTime * (.12 + .1 * m.rnd.y) + m.rnd.x);
        m.p = m.home + vec2(.16 * sin(life * 6. + m.id * 90.), .1 + .75 * life);
        float on = ramp(.3, .8, past) * (1. - ramp(0., .4, uExit)) * sin(PI * life);
        m.size = 2.2 + 1.6 * uAir;
        m.color = vec4(1., .8, .3, .9 * on * step(m.rnd.y, .55));
        m.kind = 1.;
      }
    }`,
    sprite: `${blush}
    vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      if (kind < 1.5) return vec4(1, 1, 1, exp(-4. * r * r) * step(r, 1.));
      if (kind < 2.5) {
        // Dragonfly from above, head to the right.
        float a = smoothstep(.055, .03, length(vec2(max(0., abs(uv.x + .25) - .6), uv.y)));
        a = max(a, smoothstep(.12, .09, length((uv - vec2(.3, 0)) * vec2(.6, 1.))));
        a = max(a, smoothstep(.1, .07, length(uv - vec2(.52, 0))));
        vec3 col = mix(vec3(.03, .22, .34), vec3(.2, .95, .95), .5 + .5 * sin(uv.x * 26.));
        col = mix(col, vec3(.45, 1., .85), smoothstep(.12, .05, length(vec2(uv.x - .55, abs(uv.y) - .06))));
        float beat = .1 * sin(uTime * 40.) * (1. - ramp(.9, 1., uEnter) * (1. - ramp(0., .1, uExit)));
        float wing = 0.;
        for (int k = 0; k < 2; k++) {
          vec2 q = turn(k == 0 ? -1.35 + beat : -1.95 - beat) * vec2(uv.x - .27 + .14 * float(k), abs(uv.y));
          q.x -= .46;
          float e = length(q / vec2(.46, .115));
          wing = max(wing, smoothstep(1., .9, e) * (.42 + .45 * smoothstep(.72, 1., e)));
        }
        return vec4(mix(vec3(.72, .98, .96), col, a), max(a, wing));
      }
      if (kind < 3.99) {
        // Three whorls of pointed petals around a gold heart.
        float hue = fract(kind) * 32., turnBy = atan(uv.y, uv.x);
        vec3 deep = rosy(kindred(hue, .35, 0.));
        vec4 o = vec4(0);
        for (int k = 0; k < 3; k++) {
          float R = .98 - .27 * float(k);
          float w = abs(fract(turnBy * 8. / TAU + .5 * float(k)) - .5) * 2.;
          float tip = R * (1. - .62 * pow(w, 1.7));
          float a = smoothstep(.04, -.03, r - tip);
          vec3 col = mix(deep * .8, mix(deep, vec3(1, .98, .96), .7), smoothstep(.1, .9, r / R));
          col *= .72 + .28 * smoothstep(0., .16, abs(tip - r) + .05) * (1. - .35 * w);
          o = mix(o, vec4(col, 1.), a);
        }
        float heart = smoothstep(.2, .13, r);
        o.rgb = mix(o.rgb, vec3(1., .74, .18) * (.75 + .45 * noise(uv * 22.)), heart);
        return o;
      }
      // One loose petal with a crease.
      float w = .42 * pow(max(0., 1. - uv.x * uv.x), .7) * (1. - .3 * uv.x);
      return vec4(vec3(.9 + .16 * uv.x + .12 * smoothstep(.1, 0., abs(uv.y))), smoothstep(.06, -.05, abs(uv.y) - w));
    }`,
  },
  // Starlings against the last light. The mist behind them is the sky of
  // the scene, the letters are only birds, and both keep moving.
  murmuration: {
    face: 'display',
    size: 1.8,
    rise: 1.4,
    hold: 1.75,
    fall: 1.4,
    press: 0.3,
    twist: -0.25,
    motes: 4000,
    solidMotes: true,
    pose: `void pose(inout Pose o) { ${still} }`,
    lib: `
    float flown(Ink i) { return ramp(1., 1.35, uEnter * 1.75 - .4 * i.at) * (1. - ramp(-.05, .28, uExit * 1.3 - .45 * i.at)); }`,
    under: `vec4 under(Ink i) {
      // A low bank of lit mist, so the birds are always a silhouette. It
      // comes and goes with them: alone it would be a smear in the sky.
      float near = ramp(.85, 1.3, uEnter * 1.75 - .42 * i.at) * (1. - ramp(-.05, .28, uExit * 1.3 - .45 * i.at));
      float puff = fbm(i.p * vec2(1.5, 2.6) + vec2(uTime * .09, i.i));
      float far = max(0., -i.d) * (1.35 - .8 * puff);
      float m = exp(-pow(far / .15, 1.7)) * ramp(.4, .28, -i.d);
      vec4 c = strand(i.i * 3. + 4., i.p.x * .2 + uTime * .02, sin(i.p.y * 2.));
      vec3 sky = mix(vivid(c, 1.), uLight, .3);
      sky *= .98 + .12 * uBass + .2 * crest(i.p.x, 1.4);
      float a = .88 * m * near;
      return vec4(sky * a, a);
    }`,
    body: `vec4 body(Ink i) {
      // Inside the flock the sky still shows between the wings.
      float grain = noise(i.p * 30. + vec2(uTime * 2.2, -uTime * 1.6));
      float wave = .5 + .5 * sin(i.p.x * 2.4 + i.p.y * 1.7 - uTime * 2.1);
      float a = sat((i.d - .004 - .03 * grain) / (i.aa * 2.) + .5);
      a *= (.93 - .3 * wave * grain - .4 * crest(i.p.x, .5) * grain) * flown(i);
      return vec4(uBed * .2 * a, a);
    }`,
    mote: `${nib}
    void mote(inout Mote m) {
      float unit = uStage.w / max(.7, uStage.y / 720.);
      float side = hash(uWave.z + 5.) < .5 ? -1. : 1.;
      // Each bird circles its own small place in the letter.
      float t = uTime * (1.4 + m.rnd.x) + m.id * 400.;
      vec2 p = m.home + .022 * vec2(cos(t), sin(t * 1.3));
      // Some are always late: they wheel round the letter on their own.
      float stray = step(.92, hash(m.id * 913.));
      p += stray * (.2 + .34 * m.rnd.y) * vec2(cos(t * .55), .75 * sin(t * .55));
      p += (p - vec2(m.home.x, .3)) * .1 * crest(m.home.x, .7);
      // They pour in as one ribbon that winds up into the word.
      float q = 1. - sat(uEnter * 1.62 - .4 * m.at - .2 * m.rnd.x);
      float w = pow(q, 1.35);
      vec2 far = vec2(side * (5.5 + 5. * m.rnd.y), 1.9 + .8 * (m.rnd.x - .5)) + .5 * vec2(sin(m.id * 50.), cos(m.id * 77.));
      p += turn(side * (2.9 * w + .5 * sin(w * 4.))) * far * w;
      // And leave the same way, thinning into the evening.
      float e = sat(uExit * 1.55 - .35 * m.at - .18 * m.rnd.y), g = pow(e, 1.5);
      p += vec2(-side * (6. + 3.5 * m.rnd.x) * g, (2.3 + .9 * m.rnd.y) * g + .75 * sin(m.home.x * .9 + 5.5 * g) * g) + .5 * g * vec2(sin(m.id * 50.), cos(m.id * 77.));
      m.p = p;
      float show = ramp(1., .8, q) * (1. - ramp(.55, 1., e));
      m.color = vec4(uBed * .14, .95 * show);
      // A short title needs fewer birds, or it would be a blot.
      m.color.a *= step(hash(m.id * 611.), uLine.y * 300. / 4000.);
      m.size = unit * (.08 + .04 * m.rnd.y + .035 * stray) * (1. + .25 * sin(PI * max(q, e)));
      m.angle = .5 * sin(t * .5) - side * .5 * (w - g);
      m.kind = m.rnd.x;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      // Two bent wings and a body.
      float x = abs(uv.x), flap = sin(uTime * 12. + kind * 40.);
      float y = uv.y - (.75 * flap * x * (1.25 - .7 * x) + .3 * x * (1. - x)) + .12 * flap;
      float a = smoothstep(.1, -.06, abs(y) - .3 * (1. - x) * (1.05 - .6 * x));
      a = max(a, smoothstep(.1, -.05, length(vec2(uv.x * 1.6, y * .8)) - .3));
      return vec4(1, 1, 1, a * step(x, .97));
    }`,
  },
  // Each stroke is a small dune: a knife edge, one side in the sun and one
  // in the shade, ripples, and sand smoking off the crest.
  dunes: {
    face: 'stone',
    size: 1.6,
    perch: 1.2,
    rise: 1.4,
    hold: 1.75,
    fall: 1.45,
    press: 0.3,
    motes: 3000,
    solidMotes: true,
    pose: `void pose(inout Pose o) {
      // Two rows share the slope.
      if (uLine.w > 1.) o.move.y = .5;
      ${still}
    }`,
    lib: `
    // The sky and the balloons are in the strands too. All letters take the
    // sand that is closest to the dark side of the dunes, by day or by moon.
    vec4 sand(float s, float n) {
      vec4 sum = vec4(0);
      vec3 bed = normalize(uBed + .02);
      for (int k = 0; k < 6; k++) {
        vec4 c = strand(2. + 5. * float(k), s, n);
        sum += vec4(c.rgb, 1.) * exp(60. * dot(normalize(c.rgb + .02), bed));
      }
      return sum / sum.a;
    }
    // How far the wind has laid this place bare, 0..1.
    float bare(Ink i) {
      float n = .6 * fbm(i.p * vec2(2.6, 6.)) + .4 * noise(i.p * 23.);
      return ramp(0., .32, uEnter * 1.75 - .8 * i.at - .6 * n) * (1. - ramp(0., .32, uExit * 1.75 - .8 * i.at - .6 * n));
    }
    vec2 sun() { vec2 l = uLamp; l.y = abs(l.y) + .6; return normalize(l); }`,
    under: `vec4 under(Ink i) {
      // The long shadow of a low sun lies on the slope.
      vec2 l = sun();
      float near = max(i.d, field(vField + vec2(l.x, -l.y) * .07).x);
      float a = max(.84 * exp(-max(0., -near) / .05), .5 * halo(i, .13)) * bare(i);
      return vec4(uBed * .2 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      // A wide step makes a heaped ridge of it, not a cut edge.
      const float e = .042;
      vec2 g = vec2(field(vField + vec2(e, 0)).x - field(vField - vec2(e, 0)).x,
                    field(vField - vec2(0, e)).x - field(vField + vec2(0, e)).x) / (2. * e);
      float slope = dot(-g, sun()) + .1 * sin(i.s * 7. + i.i);
      // Shade alone must not cut a leg off its letter.
      float day = smoothstep(-.66, .28, slope);
      // Ripples lie across the wind and bend where the slope does.
      float rip = sin(i.p.x * 58. + i.p.y * 34. + 3.4 * noise(i.p * 5.) + 2. * slope - uTime * .5);
      vec3 gold = vivid(sand(i.p.x * .3 + i.p.y * .2, slope * .5), .85);
      vec3 lit = mix(mix(gold, uLight, .4), vec3(1., .97, .9), .4) * 1.26, dim = mix(gold * gold * .4, uBed, .5) * .85;
      vec3 col = mix(dim, lit, day) * (1. + .13 * rip * (.35 + .65 * day));
      // Loose grains, and a few that flash with the snare.
      float grain = hash(floor(i.p * 110.));
      col *= .92 + .2 * grain;
      col += lit * (.35 * crest(i.p.x, .5) * day + (.25 + uFlash) * step(.975, grain) * day);
      float up = bare(i), a = smoothstep(-.012, .012, i.d + .024 + .02 * (noise(i.p * 26.) - .5)) * up;
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // Smoke of sand: a thin stream always, a sheet of it at both ends.
      float t = sat(uEnter * 1.75 - .8 * m.at - .3 * m.rnd.x), e = sat(uExit * 1.75 - .8 * m.at - .3 * m.rnd.x);
      float storm = max(sin(PI * sat(t)), sin(PI * sat(e)));
      float life = fract(uTime * (.34 + .3 * m.rnd.y) + m.id * 317.);
      float wind = hash(floor(uWave.z)) < .5 ? -1. : 1.;
      float gust = 1. + .8 * uBass + 1.6 * storm + 1.2 * crest(m.home.x, .8);
      m.p = m.home + vec2(wind * life * (.55 + .7 * m.rnd.x) * gust, (uLine.w > 1. ? .5 : 0.) + .16 * life + .07 * sin(life * 9. + m.home.x * 4.) * (1. + storm));
      vec4 c = strand(m.i * 3. + 1., m.rnd.y, 0.), d = strand(m.i * 3. + 18., m.rnd.y, 0.);
      if (dot(normalize(d.rgb + .02), normalize(uBed + .02)) > dot(normalize(c.rgb + .02), normalize(uBed + .02))) c = d;
      float on = max(storm, .4 * step(abs(m.n), .5) * step(.55, uEnter) * (1. - step(.4, uExit)) * step(m.rnd.y, .5));
      m.color = vec4(mix(vivid(c, 1.), vec3(1., .95, .82), .35), on * (1. - life) * ramp(0., .1, life) * .85);
      m.size = 1.5 + 1.1 * m.rnd.y;
    }`,
  },
  // Letters are koi: painted skin, scales, a wet back. A gold carp dissolves
  // into the word and the strokes swim. Each letter is one of the four breeds
  // in the pond.
  koi: {
    face: 'brush',
    size: 1.95,
    arc: 0.05,
    rise: 1.25,
    hold: 1.7,
    motes: 2200,
    pose: `void pose(inout Pose o) {
      o.move.y = .035 * sin(uTime * 1.1 + o.i * .7) + .1 * crest(o.mark.x, .8);
      o.angle = .035 * sin(uTime * .9 + o.i * .9);
      ${still}
    }`,
    // One slow stroke of a tail runs through the whole word.
    warp: `vec2 warp(vec2 p, Pose o) {
      return p + vec2(.012 * cos(p.y * 5. - uTime * 2.2), .022 * sin(p.x * 3.1 - uTime * 2.6) * (1. + 2. * uFlash));
    }`,
    lib: `${square}
    // The stroke swims in along its own path, and out by the far end.
    float swum(Ink i) { return written(i, uEnter * 1.15, 3.) * (1. - written(i, uExit * 1.15, 3.)); }`,
    under: `vec4 under(Ink i) {
      float q = swum(i);
      // The shadow of a fish lies on the bottom of the pond.
      float low = field(vField + vec2(-.05, -.07)).x;
      float a = max(.78 * halo(i, .09), .5 * exp(-max(0., -low) / .05)) * q;
      vec3 ring = vec3(.5, .9, .95) * .3 * exp(-sq((i.d + .16 + .1 * uWave.x) / .02)) * crest(i.p.x, 1.2);
      return vec4(uBed * .2 * a + ring * q, a);
    }`,
    body: `vec4 body(Ink i) {
      const float grow = .02;
      float s = i.s + .05 * sin(i.s * 7. - uTime * 3.), breed = mod(i.i * 3. + floor(uWave.z), 4.);
      vec4 c = strand(i.i * 7. + 2., s * .4 + uTime * .03, i.n);
      vec3 live = vivid(c, 1.);
      // Broad patches lie across the body, as they do on the fish.
      vec2 on = i.q + .05 * sin(i.q.yx * 7. - uTime * 1.5);
      float blot = fbm(on * vec2(2.6, 3.1) + vec2(i.i * 5.3 + uWave.z, i.i));
      float mark = smoothstep(.47, .5, blot);
      float ink_ = smoothstep(.65, .675, fbm(on * 3.4 + vec2(40. - i.i * 3.1, i.i)));
      vec3 skin = mix(vec3(1., .96, .88), vec3(1., .2, .06), mark);
      if (breed == 1.) skin = mix(vec3(1., .72, .16), vec3(1., .88, .42), mark);
      if (breed == 2.) skin = mix(skin, vec3(.05, .04, .07), ink_);
      if (breed == 3.) skin = mix(mix(vec3(.42, .6, .82), vec3(.9, .96, 1.), abs(i.n)), vec3(1., .42, .25), ramp(.55, .6, blot));
      skin = mix(skin, skin * (live + .35), .4);
      // Overlapping scales in the coordinates of the stroke.
      vec2 g = vec2(i.s * 15., i.n * 3.2);
      g.x += .5 * mod(floor(g.y), 2.);
      vec2 f = fract(g) - vec2(.5);
      skin *= 1. - .14 * smoothstep(.4, .5, length(f * vec2(1., .9) + vec2(.12, 0)));
      vec3 normal = relief(i, 1.), l = lamp(i);
      float round_ = 1. - .34 * pow(min(1., abs(i.n)), 3.);
      float wet = shine(normal, l, 60.) + .35 * exp(-sq((i.n + .3) / .13)) * (.5 + .5 * sin(i.s * 9. - uTime * 2.));
      vec3 col = skin * round_ + wet * vec3(1, .98, .92) * (.3 + .8 * uFlash);
      float a = solid(i, grow) * swum(i);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // The carp on the emblem dissolves into the word, and gathers again.
      float inn = ramp(0., 1., uEnter * 1.7 - .7 * m.at), out_ = ramp(0., 1., uExit * 1.5 - .5 * m.at);
      vec2 fish = emblem(m.id) * vec2(1.5, .95) + vec2(uLine.x * .5 + mix(-.32 * uLine.x, .4 * uLine.x, uExit > 0. ? uExit : uEnter), .3);
      fish.y += .1 * sin(fish.x * 2.4 - uTime * 4.);
      vec2 swim = .3 * vec2(sin(m.id * 40. + uTime), cos(m.id * 31. + uTime * 1.3));
      float away = max(1. - inn, out_);
      m.p = mix(m.home, fish, ease(away)) + swim * sin(away * PI);
      vec4 c = strand(m.i * 7. + 2., m.s * .45, m.n);
      m.color = vec4(mix(vivid(c, 1.), vec3(1., .72, .24), .5), .95 * sin(PI * sat(away * .92 + .04)));
      m.size = 2.6;
    }`,
  },
};
