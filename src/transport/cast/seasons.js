// Title casts, see README.md.

// Midnight. When the shell of each letter breaks, and one comet of light.
const shells = `
  float shell(float i) { return .2 + .36 * hash(i * 7.3 + floor(uWave.z)); }`;

// Equinox. A letter is a pair of wings. The same clock moves the mesh, folds
// it along the body and shades the two halves.
const wings = `
  float landing(float i) { return .4 + .5 * hash(i * 3.7 + floor(uWave.z)); }
  float flying(float i) {
    float off = .4 * hash(i * 5.1 + 2.);
    return max(1. - ramp(landing(i) - .4, landing(i), uEnter), ramp(off, off + .6, uExit));
  }
  float fold(float i, float x) {
    float air = flying(i);
    float beat = .72 + .66 * sin(uAge * 21. + i * 2.4);
    float rest = .9 * pow(max(0., sin(uTime * .9 + i * 2.1)), 18.) + .95 * crest(x, .45);
    return mix(min(1.2, rest) + .06 + .06 * sin(uTime * 1.7 + i), beat, smoothstep(0., .2, air));
  }`;

// Mosaic. The hand of the setter: when a stone at this place is laid.
const setter = `
  float turnOf(float i, float s, float len) { return .08 + .74 * (i + s / max(len, .01)) / max(uLine.y, 1.); }`;

// Julia. Take a point of the line back through 'fold' steps of z -> z*z + c.
// Which of the two roots is meant on every step is told by the bits of dice.
// The angle is counted from the middle of the word, so no letter is ever torn.
const folding = `
  float folds() { return 4.6 * (uExit > 0. ? ease(uExit * 1.02) : 1. - ease(uEnter * 1.12)); }
  vec2 seat() { return hash(floor(uWave.z) + 3.) < .5 ? vec2(-.203, .79) : vec2(.278, .568); }
  vec2 onLine(vec2 z, float fold) {
    return vec2(uLine.x * .5, .3) + turn(.16 * fold) * z * (.33 * uLine.x + .5) * mix(1., .66, sat(fold * .25));
  }
  vec2 folded(vec2 p, float fold, float dice) {
    float whole = floor(fold);
    vec2 c0 = seat(), z = (p - vec2(uLine.x * .5, .3)) / (.33 * uLine.x + .5), mid = vec2(0), polar = vec2(0);
    for (int k = 0; k < 6; k++) {
      vec2 v = z - c0, m = mid - c0;
      float middle = atan(m.y, m.x), turned = atan(v.y, v.x) - middle, half_ = PI * mod(floor(dice / exp2(float(k))), 2.);
      turned -= TAU * floor(turned / TAU + .5);
      polar = vec2(sqrt(length(v)), .5 * (middle + turned) + half_);
      if (float(k) >= whole) break;
      z = polar.x * vec2(cos(polar.y), sin(polar.y));
      mid = sqrt(length(m)) * vec2(cos(.5 * middle + half_), sin(.5 * middle + half_));
    }
    // Between two steps the power glides from two down to one.
    float power = 2. - smoothstep(.06, .94, fold - whole);
    return onLine(pow(polar.x, power) * vec2(cos(power * polar.y), sin(power * polar.y)) + c0 * (power - 1.), fold);
  }`;

// Two rows of a large face can reach over the top of the picture. Let every
// title down just far enough to stay in it, or up if it would touch the buttons.
// lift raises a second row where there is room: on a perch it would hang down
// over the scene.
function hang(cast, lift = 0) {
  const roof = `
  float roof() {
    float half_ = .53 * (uLine.w - 1.), em = max(uStage.w, 1.);
    float room = (place(vec2(uLine.x * .5, half_ + 1.02)).y - 4.) / em;
    float low = (place(vec2(uLine.x * .5, -half_ - .26)).y - .75 * uStage.y) / em;
    return min(max(${lift.toFixed(2)} * (uLine.w - 1.), low), room);
  }`;
  const warp = cast.warp ?? 'vec2 warp(vec2 p, Pose o) { return p; }';
  return {
    ...cast,
    warp: `${roof}
    ${warp.replace('vec2 warp(', 'vec2 bend(')}
    vec2 warp(vec2 p, Pose o) { return bend(p, o) + vec2(0, roof()); }`,
    mote: `${roof}
    ${cast.mote.replace('void mote(', 'void fly(')}
    void mote(inout Mote m) { fly(m); m.p.y += roof(); }`,
  };
}

const casts = {
  // Every letter is a shell. It climbs, breaks, and the stars that fly out
  // of it settle into a sign of gold. At the end they fall as a willow.
  midnight: {
    face: 'deco',
    size: 1.4,
    perch: 0.94,
    tracking: 0.03,
    arc: 0.05,
    rise: 1.15,
    hold: 1.6,
    fall: 1.25,
    press: 0.6,
    motes: 3600,
    lib: `${shells}
    // Stars leave the middle of the letter along its rays.
    vec4 burst(Ink i) {
      vec2 v = i.q - vec2(0, .34);
      float a = atan(v.y, v.x) / TAU * 20.;
      return vec4(length(v), floor(a), fract(a) * 2. - 1., 0);
    }`,
    under: `vec4 under(Ink i) {
      float t = (uEnter - shell(i.i)) / .4;
      float gone = 1. - ramp(.05, .6, uExit);
      vec3 light = vivid(strand(i.i * 5., .3, 0.), .9);
      float lit = ramp(.35, .95, t) * gone;
      float shade = min(.92, .85 * halo(i, .11) + .3 * halo(i, .35)) * lit;
      float flash = step(0., t) * exp(-7. * max(t, 0.)) * exp(-3. * dot(i.q - vec2(0, .34), i.q - vec2(0, .34)));
      vec3 glow = light * lit * (.38 * halo(i, .05) + .2 * halo(i, .2)) * (.8 + .6 * uBass + crest(i.p.x, .6));
      return vec4(vec3(.09, .02, .13) * shade + glow + mix(light, vec3(1), .5) * flash, shade);
    }`,
    body: `vec4 body(Ink i) {
      float t = (uEnter - shell(i.i)) / .4;
      vec4 b = burst(i);
      float ray = hash(b.y + i.i * 31.), grain = noise(i.p * 26.);
      vec4 c = strand(i.i * 5. + mod(b.y, 3.), b.x * .8 + ray, b.z);
      vec3 gold = vivid(c, .85);
      // Comets run outwards on every ray, one behind the other.
      float run = fract(b.x * 1.5 - uTime * (.3 + .25 * ray) - ray * 7.);
      float comet = pow(run, 3.) * smoothstep(1., .93, run) * exp(-2.2 * b.z * b.z);
      gold = mix(gold, vivid(strand(i.i * 5., .3, 0.), .85), .45);
      vec3 col = gold * (.8 + .16 * (1. - b.z * b.z)) + vec3(1, .95, .8) * comet * (.5 + .7 * uAir);
      float rim = 1. - ramp(-.004, .02, i.d);
      col = mix(col, vec3(1, .97, .86), .85 * rim);
      col += vec3(1, .93, .75) * (.9 * crest(i.p.x, .5) + .25 * uFlash);
      float hot = 1. - ramp(.7, 1., t);
      col = mix(col, vec3(1.35, 1.25, 1.1), hot * .8);
      float kindled = smoothstep(0., .3, ramp(.3, .95, t) * 1.3 - .3 * grain - .001);
      float ash = smoothstep(0., .22, uExit * 1.45 - .45 * grain - .25 * hash(i.i * 3.1));
      col = mix(col, vec3(1, .32, .08), sat(3. * ash * (1. - ash)));
      float a = solid(i, .009) * kindled * (1. - ash);
      return vec4(col * a, a);
    }`,
    mote: `${shells}
    void mote(inout Mote m) {
      vec4 mark = letter(m.i);
      vec2 heart = vec2(mark.x, mark.z + .34);
      float t = (uEnter - shell(m.i)) / .4;
      vec3 gold = vivid(strand(m.i * 5. + mod(floor(m.id * 97.), 3.), m.rnd.y, 0.), .9);
      if (uExit > 0.) {
        // Willow: the stars let go and draw long falling lines.
        float x = max(0., uExit * 1.25 - .25 * m.rnd.x);
        vec2 v = (m.home - heart) * .9 + vec2(.5 * (m.rnd.y - .5), .35);
        m.p = m.home + v * x - vec2(0, 1.9 * x * x);
        v.y -= 3.8 * x;
        m.angle = atan(v.y, v.x);
        m.kind = step(.12, x);
        float strobe = .45 + .55 * step(.4, hash(floor(uAge * 16.) + m.id * 731.));
        m.color = vec4(mix(gold, vec3(1, .3, .06), x), (1. - ramp(.45, 1., x)) * strobe * min(1., x * 9.));
        m.size = mix(3., 13., m.kind) * (1. - .4 * x);
        return;
      }
      if (m.id < .09) {
        // The shell climbs to its place on a thread of sparks.
        float lag = m.rnd.x * .55, k = (t + .42) / .42 - lag;
        vec2 from = heart + vec2(1.1 * (hash(m.i + 5.) - .5), -3.6);
        float up = 1. - (1. - sat(k)) * (1. - sat(k));
        m.p = mix(from, heart, up) + vec2((m.rnd.y - .5) * .22 * lag, -.25 * lag * lag);
        m.angle = PI * .5;
        m.kind = 1.;
        m.size = 11. * (1. - lag);
        m.color = vec4(mix(vec3(1, .95, .8), gold, lag), step(0., k) * step(k, 1.) * (1. - 1.6 * lag));
        return;
      }
      float a = m.rnd.x * TAU, r = sqrt(1. - squared(m.rnd.y * .96));
      vec2 way = vec2(cos(a), sin(a)) * r;
      float settle = ramp(.36 + .12 * m.rnd.y, .98, t);
      vec2 star = heart + way * 1.15 * (1. - exp(-5. * max(t, 0.))) - vec2(0, .5 * t * t);
      float leap = crest(m.home.x, .5) * m.rnd.x;
      m.p = mix(star, m.home, settle) + (m.home - heart) * .7 * leap;
      float flight = 1. - settle;
      m.angle = a;
      m.kind = step(.35, flight);
      float glint = pow(max(0., .5 + .5 * sin(uTime * (2.5 + 4. * m.rnd.y) + m.id * 411.)), 14.);
      float burn = step(0., t) * mix(.9 * glint + leap, .95, flight);
      m.color = vec4(mix(gold, vec3(1, .96, .85), max(exp(-4. * max(t, 0.)), .5 * settle)), burn);
      m.size = mix(2.4 + 2.2 * glint, 12., m.kind * flight);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      if (kind < .5) {
        float star = exp(-3.4 * dot(uv, uv)) + .5 * exp(-30. * uv.x * uv.x) * exp(-3. * uv.y * uv.y)
          + .5 * exp(-30. * uv.y * uv.y) * exp(-3. * uv.x * uv.x);
        return vec4(1, 1, 1, star * step(dot(uv, uv), 1.));
      }
      // A head with a tapered tail behind it.
      float w = .05 + .13 * (uv.x * .5 + .5);
      return vec4(1, 1, 1, exp(-uv.y * uv.y / (w * w)) * smoothstep(-1., .75, uv.x) * smoothstep(1., .82, uv.x));
    }`,
  },

  // Birch logs that behave like the woodchuck: each one pops up out of the
  // snow, stands there under a white cap while crocuses open on it, then
  // sees its shadow and ducks back into the burrow.
  woodchuck: {
    face: 'stone',
    size: 1.5,
    perch: 0.9,
    tracking: 0.02,
    rise: 1.2,
    hold: 1.75,
    fall: 1.05,
    press: 0.25,
    motes: 900,
    solidMotes: true,
    lib: `
    float order(float i) { return .55 * i / max(uLine.y - 1., 1.) + .16 * hash(i * 4.1); }
    // How far a letter stands out of its hole, and how stretched it is.
    vec2 hop(float i) {
      float e = (uEnter - .1 - order(i)) / .3, x = (uExit - .7 * order(i)) / .42;
      float up = -1.2 * (1. - back(e));
      float down = .16 * sin(PI * sat(x * 2.4)) - 1.35 * ramp(.3, 1., x);
      float air = sin(PI * sat(e)) + sin(PI * sat(x));
      return vec2(up + down + .035 * crest(letter(i).x, .4), 1. + .16 * air);
    }
    vec4 seen(Ink i, vec2 q) {
      vec4 box = texelFetch(uMarks, ivec2(int(i.i), 1), 0), rim = texelFetch(uMarks, ivec2(int(i.i), 2), 0);
      vec2 g = (q - rim.xy) / box.zw;
      if (min(g.x, g.y) < .01 || max(g.x, g.y) > .99) return vec4(-1);
      return field(box.xy + vec2(g.x, 1. - g.y) * box.zw);
    }
    vec3 snow(Ink i, float light) {
      vec3 c = mix(strand(i.i + 9., i.p.x * .6, 0.).rgb, vec3(1, .985, .96), .62);
      float glitter = step(.985, hash(floor(i.p * 90.))) * (.4 + .6 * uAir);
      return c * mix(vec3(.5, .58, .86), vec3(1.05, 1.02, 1.), light) + glitter;
    }
    // The rim of the burrow: lumps of snow pushed up along the line. The far
    // row lies behind the letters and the near row in front of their feet.
    vec4 rim(Ink i, vec2 at, float size, float row) {
      vec4 c = vec4(0), mark = letter(i.i);
      float cell = floor(i.p.x / .17);
      for (float k = -1.; k < 2.; k++) {
        vec2 r = hash2((cell + k) * 7.1 + row * 31. + i.p.y - i.q.y);
        float x = (cell + k + .2 + .6 * r.x) * .17;
        if (abs(x - mark.x) > .5 * mark.y + .1) continue;
        float grow = back(ramp(.3 * r.y, .3 * r.y + .4, uEnter * 4.)) * (1. - ramp(.6 + .2 * r.y, .8 + .2 * r.y, uExit));
        float drift = .04 * sin(x * 2.3 + row) + .022 * sin(x * 5.9);
        vec2 v = (vec2(i.p.x - x, i.q.y) - vec2(0, at.x + at.y * r.y + drift)) / (max(.001, grow) * size * (.75 + .5 * r.x) * vec2(1.15, 1));
        float e = dot(v, v);
        if (e > 1.3 || grow < .02) continue;
        float up = v.y * .7 - v.x * .35 + .5 * sqrt(max(0., 1. - e));
        c = mix(c, vec4(snow(i, sat(.45 + .6 * up)), 1), smoothstep(1., 1. - 2.5 * i.aa / size, e));
      }
      return c;
    }`,
    under: `vec4 under(Ink i) {
      vec2 h = hop(i.i);
      // A cold dusk behind everything, so white bark reads on white snow.
      float dusk = (.72 * halo(i, .1) + .24 * halo(i, .26)) * ramp(-1., 0., h.x);
      vec4 c = vec4(vec3(.09, .06, .2) * dusk, dusk);
      vec4 back_ = rim(i, vec2(-.02, .06), .16, 1.);
      // The shadow it is so afraid of falls down and to the right.
      float shadow = .6 * smoothstep(-.06, .02, seen(i, vec2(i.q.x - .14, (i.q.y - h.x) * 1.5 + .24)).x);
      back_.rgb *= mix(vec3(1), vec3(.42, .48, .8), shadow);
      return c * (1. - back_.a) + back_;
    }`,
    body: `vec4 body(Ink i) {
      vec2 h = hop(i.i);
      vec2 q = vec2(i.q.x * sqrt(h.y), (i.q.y - h.x) / h.y);
      vec4 f = seen(i, q);
      f.x += .014;
      float e = .05;
      vec2 g = vec2(seen(i, q + vec2(e, 0)).x, seen(i, q + vec2(0, e)).x) + .014 - f.x;
      g /= max(.004, length(g));
      // Bark: pale, curled in rings, with short dark lenticels.
      vec4 c = strand(i.i * 3. + 1., f.z * .8, f.y);
      vec3 bark = mix(c.rgb, vec3(1, .965, .9), .6);
      bark *= .94 + .08 * noise(vec2(f.z * 40., f.y * 1.5 + i.i));
      float k = floor(f.z * 6.5);
      vec2 r = vec2(hash(k + i.i * 17.), hash(k * 1.7 + i.i * 5.));
      vec2 dash = vec2((fract(f.z * 6.5) - .3 - .4 * r.x) / .13, (f.y - 1.5 * (r.x - .5)) / (.25 + .5 * r.y));
      bark = mix(bark, vec3(.24, .15, .2), smoothstep(1.25, .6, dot(dash, dash)) * step(.25, r.y) * .85);
      vec3 normal = normalize(vec3(-g * min(1., abs(f.y)), 1.15 - min(1., abs(f.y))));
      float sun = dot(normal, normalize(vec3(-.5, .75, .5)));
      bark *= mix(vec3(.62, .56, .8), vec3(1.12, 1.07, .98), sat(.5 + .6 * sun));
      float edge = i.aa / h.y;
      float log_ = sat(f.x / edge + .5), line = sat((f.x + .022) / edge + .5);
      vec3 col = mix(vec3(.16, .08, .18), bark, log_);
      // Snow lies on whatever faces the sky, and melts while the song plays.
      float thaw = 1. - .6 * ramp(.6, 5., uWave.w);
      float cap = (.04 + .045 * noise(vec2(i.p.x * 7., i.i))) * thaw;
      float lie = smoothstep(.45, .95, -g.y);
      float white = sat((f.x + cap * lie) / edge + .5) * sat((.01 + .5 * cap - f.x) / edge + .5) * step(.35, lie);
      col = mix(col, snow(i, sat(.6 + 6. * (cap * .5 - f.x))), white);
      float a = max(line, white);
      // It stands in a hole: hidden below the snow until it has landed.
      float landed = ramp(.9, 1.15, (uEnter - .1 - order(i.i)) / .3) * (1. - step(.001, uExit));
      a *= max(smoothstep(-.012, .012, i.q.y + .02), landed);
      vec4 front = rim(i, vec2(-.1, .05), .1, 2.);
      // The tail of a g hangs out over the snow.
      front *= 1. - line * smoothstep(-.05, -.09, q.y);
      return vec4(col * a, a) * (1. - front.a) + front;
    }`,
    mote: `
    float order(float i) { return .55 * i / max(uLine.y - 1., 1.) + .16 * hash(i * 4.1); }
    float depth(vec2 q, vec4 box, vec4 rim) {
      vec2 g = clamp((q - rim.xy) / box.zw, 0., 1.);
      return textureLod(uInk, (box.xy + vec2(g.x, 1. - g.y) * box.zw) * 72. / vec2(textureSize(uInk, 0)), 0.).x;
    }
    void mote(inout Mote m) {
      vec4 mark = letter(m.i);
      float unit = uStage.w / max(.7, uStage.y / 720.);
      float n = floor(m.id * 900.);
      // A few for each letter: a short name must not vanish under its flowers.
      if (n < min(46., 2. + 2.4 * uLine.y)) {
        // A crocus: feel the way up to the top of the stroke and open there.
        vec4 box = texelFetch(uMarks, ivec2(int(m.i), 1), 0), rim = texelFetch(uMarks, ivec2(int(m.i), 2), 0);
        vec2 q = m.home - vec2(mark.x, mark.z);
        for (int k = 0; k < 7; k++) q.y += max(.012, depth(q, box, rim)) * step(0., depth(q, box, rim));
        float open = back(ramp(.15 + 1.9 * m.rnd.x, .7 + 1.9 * m.rnd.x, uWave.w)) * (1. - ramp(0., .25, uExit));
        float size = (.3 + .12 * m.rnd.y) * open;
        m.angle = .16 * sin(uTime * 1.3 + n) + .3 * (m.rnd.y - .5) + .25 * crest(m.home.x, .5);
        m.p = vec2(mark.x, mark.z) + q + vec2(-sin(m.angle), cos(m.angle)) * size * .46;
        m.size = size * unit;
        m.kind = mod(n, 3.) < .5 ? 2. : 1.;
        m.color = vec4(vec3(1), step(.3, q.y) * step(.02, open));
        return;
      }
      // Lumps of snow thrown up by the letter that comes or goes.
      vec2 r = hash2(n * 1.31 + m.i), z = hash2(n * 2.17 + 40.);
      float t = uExit > 0. ? (uExit - .7 * order(m.i) - .3) * 1.9 : (uEnter - .13 - order(m.i)) * 2.4;
      float s = t * (1. + .5 * r.y);
      vec2 v = vec2((r.x - .5) * 1.5, .7 + 1.4 * z.x);
      m.p = vec2(mark.x + (z.y - .5) * mark.y, mark.z + .02) + v * s - vec2(0, 2.6 * s * s);
      m.kind = 0.;
      m.size = (.025 + .06 * r.y * r.y) * unit;
      m.color = vec4(mix(strand(m.i, r.x, 0.).rgb, vec3(1), .6), step(0., t) * step(n, 520.) * smoothstep(.9, .6, s) * (1. - ramp(.78, .99, uExit)));
    }`,
    sprite: `
    float petal(vec2 p, float a, vec2 size) {
      float c = cos(a), s = sin(a);
      p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      p.y -= size.y;
      return length(p / (size * vec2(1. - .35 * p.y / size.y, 1.)));
    }
    vec4 sprite(vec2 uv, float kind) {
      if (kind < .5) return vec4(1, 1, 1, smoothstep(1., .7, length(uv)));
      vec4 c = vec4(0);
      float soft = .09;
      for (int k = 0; k < 2; k++) {
        float side = k == 0 ? 1. : -1.;
        float leaf = petal(uv - vec2(0, -1.), side * .5, vec2(.1, .48));
        c = mix(c, vec4(.13, .36, .2, 1), smoothstep(1. + soft, 1. - soft, leaf));
      }
      c = mix(c, vec4(.36, .56, .3, 1), smoothstep(.09, .05, abs(uv.x)) * step(uv.y, 0.) * step(-1., uv.y));
      vec3 dye = kind > 1.5 ? vec3(1., .6, .1) : vec3(.62, .36, .95);
      vec2 cup = uv - vec2(0, -.28);
      for (int k = 0; k < 3; k++) {
        float a = k == 0 ? .62 : k == 1 ? -.62 : 0.;
        float p = petal(cup, a, vec2(.3, .58));
        vec3 tint = mix(dye * (k == 2 ? 1.05 : .72), vec3(1), .3 * smoothstep(-.2, 1., uv.y));
        tint = mix(tint * .45, tint, smoothstep(1., .8, p));
        c = mix(c, vec4(tint, 1), smoothstep(1. + soft, 1. - soft, p));
      }
      return vec4(c.rgb / max(c.a, .001), c.a);
    }`,
  },

  // Two quills start at both ends of the bridge and write towards each other.
  // The words are plumage: white feathers lapped along every stroke. At the end
  // the letters moult, and the feathers rock down to the water.
  courtship: {
    face: 'swash',
    size: 1.5,
    perch: 1.25,
    arc: 0.05,
    rise: 1.35,
    hold: 1.7,
    fall: 1.3,
    press: 0.35,
    twist: 0.2,
    motes: 1300,
    solidMotes: true,
    lib: `
    // How much of a letter is written, 0..1. Two pens start at both ends.
    float hand(Ink i) { return (uEnter * 1.12 - .62 * (1. - abs(2. * i.at - 1.))) / .4; }
    // The left half is written forwards, the right half backwards.
    float quill(Ink i) { return hand(i) * (i.len + .15) - (i.at < .5 ? i.s : i.len - i.s); }`,
    under: `vec4 under(Ink i) {
      // The shade of a letter waits for the strokes that cast it.
      float q = smoothstep(.4, 1., hand(i)) * (1. - ramp(.1, .65, uExit + .2 * noise(i.p * 5.)));
      float shade = (.8 * halo(i, .07) + .34 * halo(i, .24)) * q;
      vec3 blush = vivid(strand(i.i * 3. + 2., i.s * .3, 0.), .6);
      return vec4(vec3(.13, .015, .12) * shade + blush * .16 * halo(i, .1) * q * (.5 + uBass + crest(i.p.x, .7)), min(.94, shade));
    }`,
    body: `vec4 body(Ink i) {
      float w = quill(i);
      // Feathers overlap along the stroke like tiles on a roof.
      float lap = i.s * 2.7 - .5 * abs(i.n);
      float k = floor(lap), u = fract(lap);
      vec3 tint = strand(i.i * 3. + mod(k, 5.), u * .7 + k * .37, i.n).rgb;
      tint /= max(.25, dot(tint, vec3(.33)));
      vec3 down = mix(vec3(1.02, .97, .98), tint * .92, .24);
      // The tip of each one casts a soft violet shade on the next.
      down = mix(down, down * vec3(.66, .5, .74), .85 * smoothstep(.42, 0., u));
      down *= .965 + .035 * sin((i.s * 1.2 - .12 * abs(i.n)) * 130.);
      down = mix(down, vec3(.93, .74, .66), .75 * smoothstep(.1, .03, abs(i.n)));
      vec3 normal = relief(i, .8);
      down *= .8 + .32 * max(0., dot(normal, normalize(vec3(-.3, .8, .6))));
      down += uTone * (.4 * crest(i.p.x, .5) + .1 * uAir);
      // The barbs part here and there, as on a real wing.
      float cell = i.s * 3.6 - .55 * abs(i.n) + .3 * i.i, v = abs(fract(cell) - .5);
      float gap = step(.45, hash(floor(cell) + 9. * step(0., i.n))) * smoothstep(.13, .0, v) * ramp(.25, 1., abs(i.n));
      float moult = smoothstep(.0, .3, uExit * 1.6 - .5 * hash(k + i.i * 7.) - .35 * (1. - abs(i.n)));
      float a = solid(i, .015 - .075 * gap) * smoothstep(0., .14, w - .1 * abs(i.n)) * (1. - moult);
      down = mix(down, vec3(1.3, 1.12, 1.05), exp(-max(0., w) * 9.) * (1. - step(1., uEnter)));
      return vec4(down * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      float unit = uStage.w / max(.7, uStage.y / 720.);
      float n = floor(m.id * 1300.);
      float side = mod(n, 2.) * 2. - 1., row = uLine.w > 1.5 ? .53 - 1.06 * mod(floor(n / 2.), 2.) : 0.;
      // Where a pen was at a moment of the entrance.
      float when = n < 4. ? uEnter : .1 + .82 * m.rnd.x;
      float along = sat((when * 1.12 - .2) / .62);
      vec2 pen = vec2(uLine.x * (.5 + .5 * side * (1. - along)), row + .34 + .3 * sin(when * 44. + side));
      if (n < 4.) {
        // Once they have met they let go of each other and float off.
        float off = ramp(.86, 1., uEnter);
        m.p = pen + vec2(side * .34 + .2 * side * off, .52 + 1.1 * off * off);
        m.angle = 1.5708 - side * (.55 + .25 * sin(when * 44.) + .5 * off);
        m.kind = 0.;
        m.size = .82 * unit;
        m.color = vec4(1, .97, .97, ramp(0., .1, uEnter) * (1. - ramp(.4, 1., off)) * step(n, 2. * uLine.w - .5) * step(uExit, 0.));
        return;
      }
      if (n < 260.) {
        // Petals come off the pens and take their time to fall.
        float age = (uEnter - when) * 2.7;
        m.p = pen + vec2(.5 * (m.rnd.y - .5) + .16 * sin(5. * age + n), .3 - .6 * age * age - .2 * m.rnd.y);
        m.angle = n + 3. * age;
        m.kind = 1.;
        m.size = (.05 + .05 * m.rnd.y) * unit;
        vec3 rose = vivid(strand(mod(n, 9.) + 6., m.rnd.x, 0.), .7);
        m.color = vec4(mix(rose, uTone, .4), step(0., age) * smoothstep(0., .08, age) * (1. - ramp(.5, 1.2, age)) * (1. - ramp(.9, 1., uEnter)));
        return;
      }
      // Feathers and down come loose and rock as they fall.
      float loose = uExit * 1.6 - .5 * m.rnd.x - .1;
      float age = uExit > 0. ? max(0., loose) : 0.;
      float swing = sin(age * 6. + n);
      m.p = m.home + vec2(.3 * swing * age + .5 * age * (m.rnd.y - .3), -.95 * age * (.5 + m.rnd.y) + .12 * swing * swing * age);
      m.angle = .9 * swing + m.rnd.x * 6.;
      m.kind = 0.;
      m.size = (.1 + .17 * m.rnd.y * m.rnd.y) * unit;
      m.color = vec4(mix(strand(mod(n, 13.), m.rnd.y, 0.).rgb, vec3(1, .95, .96), .7),
        step(.001, age) * step(n, 900.) * (1. - ramp(.45, 1., age)));
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      if (kind > .5) {
        float d = length(uv * vec2(1.25, .8 + .25 * uv.x));
        return vec4(vec3(1. - .3 * smoothstep(-.6, .6, -uv.y)), smoothstep(.85, .7, d));
      }
      // One bent feather: bare shaft below, soft barbs above.
      float y = uv.y - .16 * (1. - uv.x * uv.x), x = uv.x;
      float w = .27 * sqrt(sat((x + .72) * 1.4)) * sqrt(sat((1. - x) * 1.6));
      float cut = .035 * step(.9, sin(x * 23. - abs(y) * 9.));
      float a = smoothstep(w - cut, w - cut - .06, abs(y)) * step(-.72, x);
      float shaft = smoothstep(.045, .015, abs(y)) * step(abs(x), .97);
      vec3 c = mix(vec3(.93 + .07 * sin((x - abs(y)) * 60.)), vec3(.8, .66, .78), smoothstep(0., -.24, y) * .6);
      return vec4(mix(c, vec3(1, .84, .74), shaft), max(a, shaft));
    }`,
  },

  // Butterflies come up from the meadow, land in a row and open their wings,
  // and the pattern on the wings is a word.
  equinox: {
    face: 'display',
    size: 1.6,
    perch: 0.9,
    tracking: 0.03,
    arc: 0.07,
    rise: 1.5,
    hold: 1.65,
    fall: 1.5,
    press: 0.15,
    motes: 420,
    solidMotes: true,
    pose: `${wings}
    void pose(inout Pose o) {
      float i = o.i, k = flying(i);
      vec2 r = hash2(i * 13.1 + 4.) - .5;
      vec2 far = uExit > 0. ? vec2(6. * r.x + 1.5 * r.y, 3.4 + 1.6 * r.y) : vec2(7. * r.x, -3.1 + 1.4 * r.y);
      float w = sin(PI * sat(k));
      o.move = far * k * k + w * vec2(.7 * sin(k * 9. + i * 2.), .5 * cos(k * 11. + i * 3.));
      o.move.y += .03 * sin(uTime * 1.3 + i * .8);
      o.angle = .75 * w * sin(k * 8. + i * 1.7) + .025 * sin(uTime * .9 + i * 1.3);
      o.size = vec2(mix(1., .38, k));
      o.alpha = 1. - ramp(.72, .98, k);
    }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      // Fold the plane along the body: both halves rise towards the viewer.
      vec2 c = o.mark.xz + o.pivot + o.move;
      vec2 l = transpose(turn(o.angle)) * (p - c);
      float f = fold(o.i, o.mark.x);
      l.y += abs(l.x) * sin(f) * .5;
      l.x *= cos(f);
      return c + turn(o.angle) * l;
    }`,
    lib: wings,
    under: `vec4 under(Ink i) {
      float a = (.42 * halo(i, .035) + .3 * halo(i, .2)) * (1. - .7 * flying(i.i));
      return vec4(mix(vec3(.03, .06, .16), uBed, .15) * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float f = fold(i.i, letter(i.i).x);
      vec2 v = i.q - vec2(0, .16);
      float side = v.x < 0. ? -1. : 1.;
      float r = length(v), a = atan(v.y, abs(v.x));
      // Thin veins fan out from the body, and one arc joins them near the edge.
      float fan = a * 2.3 + .35 * sin(r * 4.) + .5;
      float cell = floor(fan), across = abs(fract(fan) - .5);
      float vein = (.5 - across) * max(r, .1) / 2.3 * 1.7;
      float arc = abs(r - .43 - .05 * cos(across * 6.283));
      float dark = max(smoothstep(.0125, .0045, vein), smoothstep(.012, .004, arc));
      // One species to a letter: its colour, lighter at the root, deep outside.
      vec3 hue = strand(i.i * 7., .5, 0.).rgb, near = strand(i.i * 7. + cell + 3. * side, r + cell * .3, across * 3. - 1.).rgb;
      hue = pow(hue / max(.05, max(hue.r, max(hue.g, hue.b))), vec3(2.6));
      hue = max(vec3(0), mix(vec3(lum(hue)), hue, 1.35));
      near = pow(near / max(.05, max(near.r, max(near.g, near.b))), vec3(1.4));
      vec3 wing = mix(mix(hue, near, .3), vec3(1, .97, .8), .42 * exp(-r * 4.6));
      wing *= 1.02 - .3 * smoothstep(.08, .035, i.d) + .1 * uBass;
      // Powder that shines as the wing turns in the light.
      wing += .25 * pow(max(0., .5 + .5 * sin(r * 9. - f * 6. - uTime * 1.6 + side)), 6.) * vec3(1, .97, .85);
      // In small letters so many lines would cost the word its shape.
      dark *= mix(.4, .85, ramp(.075, .115, uStage.w / uStage.y));
      vec3 col = mix(wing, vec3(.06, .025, .07), max(dark, smoothstep(.034, .022, i.d)));
      vec2 dot_ = vec2((fract(i.s * 8.) - .5) / 8., i.d - .013);
      col = mix(col, vec3(1, .97, .9), smoothstep(.0105, .006, length(dot_)));
      col *= .78 + .3 * cos(f) + .3 * side * sin(f) * .6;
      col += .35 * crest(i.p.x, .4);
      float ink = solid(i, .012);
      return vec4(col * ink, ink);
    }`,
    mote: `${wings}
    void mote(inout Mote m) {
      float unit = uStage.w / max(.7, uStage.y / 720.);
      float n = floor(m.id * 420.);
      if (n < 13.) {
        // Real ones circle the word, curious.
        float t = uAge * (.32 + .25 * m.rnd.x) + n * 2.4;
        float here = ramp(.25, .8, uEnter) * (1. - ramp(.1, .8, uExit));
        vec2 c = vec2(uLine.x * .5, .3 + .1 * n / 13.);
        vec2 path = vec2((uLine.x * .52 + .5) * sin(t), .95 * cos(t * 1.7 + n)) + .16 * vec2(sin(t * 6.1), cos(t * 7.3 + n));
        m.p = c + path * (1. + 1.3 * (1. - here));
        m.angle = .6 * cos(t * 2.3 + n);
        m.kind = 1. + abs(sin(uAge * (13. + 5. * m.rnd.y) + n));
        m.size = (.2 + .12 * m.rnd.y) * unit;
        vec3 c0 = vivid(strand(n * 5. + 3., .4, 0.), .95);
        m.color = vec4(max(vec3(0), mix(vec3(lum(c0)), c0, 1.6)), here);
        return;
      }
      // Pollen shaken off when a wing touches down, or leaves.
      float t = uExit > 0. ? (uExit - .4 * hash(m.i * 5.1 + 2.)) * 1.6 : (uEnter - landing(m.i) + .04) * 3.;
      m.p = m.home + (m.rnd - .5) * vec2(1., .7) * t - vec2(0, .5 * t * t);
      m.kind = 0.;
      m.size = (.02 + .025 * m.rnd.x) * unit;
      m.color = vec4(mix(vivid(strand(m.i * 7., .5, 0.), .8), vec3(1, .92, .5), .6), step(0., t) * smoothstep(1., .2, t));
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      if (kind < .5) return vec4(1, 1, 1, smoothstep(1., .5, length(uv)));
      float open = kind - 1.;
      vec2 p = vec2(abs(uv.x) / (.25 + .75 * open), uv.y - .25 * abs(uv.x) * (1. - open));
      float a = length((p - vec2(.5, .34)) * mat2(.86, .5, -.5, .86) * vec2(1.75, 2.6));
      float b = length((p - vec2(.36, -.36)) * vec2(2.7, 2.5));
      float r = min(a, b);
      float body = smoothstep(.09, .05, abs(uv.x)) * step(abs(uv.y + .02), .5);
      float edge = smoothstep(.62, .8, r);
      return vec4(mix(vec3(1), vec3(.05, .02, .06), max(edge, body)), max(smoothstep(1., .9, r), body));
    }`,
  },

  // Tesserae. The setter lays stone after stone along the strokes, on a dark
  // floor with a pale border. On a beat they turn over, at the end they fall.
  mosaic: {
    face: 'engraved',
    size: 1.72,
    tracking: 0.06,
    rise: 1.35,
    hold: 1.7,
    fall: 1.15,
    press: 0.3,
    motes: 900,
    solidMotes: true,
    lib: `${setter}
    // 1 while a stone lies in its bed. .y is the flash of the moment it lands.
    vec2 laid(float when, float dice) {
      float t = (uEnter - when - .05 * dice) / .1, x = (uExit * 1.4 - dice) / .3;
      return vec2(back(t) * (1. - ease(x)), exp(-3. * max(0., t)) * step(0., t) * (1. - step(1., uEnter)));
    }
    float stone(vec2 u, float size) {
      vec2 e = abs(u) / max(size, .01);
      return smoothstep(1., .82, max(max(e.x, e.y), (e.x + e.y) * .58)) * step(.02, size);
    }
    // Distance to the ink of one letter from any place on the line.
    float ink_(float j, vec2 p) {
      if (j < 0. || j > uLine.y - .5) return -1.;
      vec4 mark = letter(j), box = texelFetch(uMarks, ivec2(int(j), 1), 0), rim = texelFetch(uMarks, ivec2(int(j), 2), 0);
      vec2 g = (p - mark.xz - rim.xy) / box.zw;
      if (min(g.x, g.y) < .01 || max(g.x, g.y) > .99) return -1.;
      return field(box.xy + vec2(g.x, 1. - g.y) * box.zw).x;
    }`,
    under: `vec4 under(Ink i) {
      // The floor behind the letters lies on one square grid, so the stones of
      // neighbours fall together. A pale row runs around the whole word.
      const float grid = .083;
      vec2 at = i.p / grid, tile = floor(at), mid = (tile + .5) * grid;
      float d = max(ink_(i.i, mid), max(ink_(i.i - 1., mid), ink_(i.i + 1., mid)));
      if (d < -.232) return vec4(0);
      vec2 dice = vec2(hash(tile + 7.), hash(tile + 78.7));
      // Inside the word only a real gap gets one.
      float y = mid.y - i.p.y + i.q.y, inside = step(-.05, y) * step(y, .74) * step(0., mid.x) * step(mid.x, uLine.x);
      float border = step(d, mix(-.128, -.185, inside));
      vec2 l = laid(turnOf(i.i, .5 * i.len, i.len) - .04 + .05 * border, dice.x);
      float a = stone(fract(at) * 2. - 1., l.x * (1.02 - .08 * dice.y)), bed = .9 * l.x;
      vec4 c = strand(floor(dice.x * 32.), dice.y, 0.);
      vec3 deep = mix(uBed * .2, c.rgb * c.rgb * .42, .5 + .4 * dice.y);
      deep *= .5 / max(.5, 3. * lum(deep));
      // The colour the scene's lines are drawn in, and gold.
      vec3 line = strand(4., .5, 0.).rgb;
      line = pow(line / max(.05, max(line.r, max(line.g, line.b))), vec3(1.8));
      vec3 pale = mix(line, uTone, step(.5, mod(tile.x + tile.y, 2.))) * (.66 + .34 * dice.y);
      vec3 col = mix(deep, pale, border);
      col += vec3(1, .95, .85) * (.4 * l.y + .35 * border * crest(mid.x, .35)
        + .3 * pow(max(0., sin(dice.y * 40. + uTime * .8 + i.p.x)), 30.));
      col = mix(uBed * .06, col, a);
      float whole = max(bed, a);
      return vec4(col * whole, whole);
    }`,
    body: `vec4 body(Ink i) {
      float wide = max(0., i.d) / max(.12, 1. - abs(i.n));
      float two = step(.055, wide);
      float side = two * (i.n < 0. ? -1. : 1.);
      float cut = i.s / .098 + .5 * max(0., side);
      float k = floor(cut), dice = hash(vec2(k + 31. * i.i, side));
      vec2 u = vec2(fract(cut) * 2. - 1., mix(i.n, abs(i.n) * 2. - 1., two));
      vec2 l = laid(turnOf(i.i, (k + .5) * .098, i.len), hash(dice * 77.));
      // On a beat a wave turns the stones over and back.
      float turn_ = cos(PI * crest(i.p.x, .5) * step(.35, dice));
      float a = stone(u * vec2(1, 1. / max(.12, abs(turn_))), l.x * 1.04);
      vec4 c = strand(k * 3. + side * 7. + i.i * 5. + 11. * step(turn_, 0.), dice + k * .2, u.y * .8);
      vec3 col = mix(vivid(c, 1.), uTone * 1.08, .3 + .35 * hash(dice * 13.));
      col *= .88 + .26 * hash(dice * 31.);
      // Every stone is set at a slightly different angle to the light.
      vec3 normal = normalize(vec3((hash2(dice * 53.) - .5) * .8 + u * .12, 1));
      vec3 light = normalize(vec3(.42 * sin(uTime * .6 + i.p.x * .5), .36 * cos(uTime * .47 + i.p.x * .3), 1));
      col *= .72 + .4 * max(0., dot(normal, lamp(i)));
      col += vec3(1, .97, .9) * (.85 * pow(max(0., dot(normal, light)), 90.) + .8 * l.y);
      float ink = solid(i, .016) * a;
      return vec4(col * ink, ink);
    }`,
    mote: `${setter}
    void mote(inout Mote m) {
      float unit = uStage.w / max(.7, uStage.y / 720.);
      float len = letter(m.i).w, k = floor(m.s / .098);
      vec2 way = vec2(cos(m.rnd.x * TAU), sin(m.rnd.x * TAU));
      vec4 c = strand(k * 3. + m.i * 5., m.rnd.y, 0.);
      m.color = vec4(mix(vivid(c, 1.), uTone, .4) * (.7 + .4 * m.rnd.y), 0.);
      m.size = .085 * unit;
      if (uExit > 0.) {
        float t = uExit * 1.4 - m.rnd.y - .05;
        m.p = m.home + way * .5 * t - vec2(0, 2.4 * t * t);
        m.angle = m.rnd.x * 6. + 7. * t * (m.rnd.y - .5);
        m.color.a = step(0., t) * step(m.id, .6) * smoothstep(1., .55, t) * (1. - ramp(.78, .99, uExit));
      } else {
        // The next few stones, on their way to the place they were cut for.
        float t = (uEnter - turnOf(m.i, m.s, len)) / .16 + 1.;
        float left = 1. - ease(t);
        m.p = m.home + way * vec2(1.1, 1.5) * left * left;
        m.angle = m.rnd.x * 9. * left;
        m.color.a = step(0., t) * step(t, 1.) * step(m.id, .4) * ramp(0., .3, t);
      }
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float d = max(abs(uv.x), abs(uv.y));
      return vec4(vec3(1.05 - .35 * smoothstep(.45, .7, d) + .15 * uv.y), smoothstep(.74, .66, d));
    }`,
  },

  // Squaring folds a plane onto itself, so every point of the word has two
  // roots, each of those has two, and the roots of the roots gather on a Julia
  // set. The title starts as a speck on that set and is multiplied out: each
  // step doubles it, until the last one rolls it flat. It leaves the same way.
  julia: {
    face: 'ornate',
    size: 1.6,
    tracking: 0.03,
    rise: 1.6,
    hold: 1.7,
    fall: 1.45,
    press: 0.7,
    twist: 0.5,
    motes: 4000,
    pose: `${folding}
    void pose(inout Pose o) { o.alpha = ramp(.0, .12, uEnter) * (1. - ramp(.8, .98, uExit)); }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      return folded(p + .016 * vec2(sin(uTime * .9 + p.x * 1.3), cos(uTime * .7 + p.x * 1.7)), folds(), 0.);
    }`,
    under: `vec4 under(Ink i) {
      float e = max(0., -i.d);
      float moat = min(.93, .8 * halo(i, .09) + .3 * halo(i, .17));
      // Lines of equal escape time. They pour into the edge for ever.
      e *= 1. + smoothstep(0., .12, e) * (noise(i.p * 5. + uTime * .15) + .5 * noise(i.p * 13.) - .75);
      float v = log2(max(e, .002) / .02) * 1.35 + uTime * .3;
      float k = floor(v), line = smoothstep(.2, .0, abs(fract(v) - .5)) * smoothstep(.012, .035, e) * smoothstep(.27, .1, e);
      vec3 col = vivid(strand(k * 3. + 4., i.p.x * .3 + k * .3, 0.), 1.);
      return vec4(col * line * (.45 + .5 * uLevel + .9 * crest(i.p.x, .8)) + vec3(.012, .01, .05) * moat, moat);
    }`,
    body: `vec4 body(Ink i) {
      // The same map runs inside the letters: where an orbit passes close to an
      // axis it leaves a thread, as it does in the picture behind.
      vec2 z = turn(.08 * uTime + i.i) * (i.q - vec2(0, .34)) * 2.3, c0 = vec2(-.2, .77) + .03 * sin(uTime * vec2(.31, .23));
      float trap = 9.;
      for (int k = 0; k < 6; k++) {
        z = vec2(z.x * z.x - z.y * z.y, 2. * z.x * z.y) + c0;
        if (dot(z, z) > 40.) break;
        trap = min(trap, min(abs(z.x), abs(z.y)) + .02 * float(k));
      }
      float d = max(0., i.d);
      vec3 tint = vivid(strand(i.i * 3. + floor(d * 40.), i.p.x * .4 - uTime * .05, fract(d * 40.) * 2. - 1.), 1.);
      vec3 col = mix(vec3(1.02, .99, .97), tint, .16 + .6 * smoothstep(.05, .008, d));
      col = mix(col, tint * tint * vec3(.95, .45, .9), .85 * smoothstep(.085, .02, trap) * smoothstep(.0, .03, d));
      col += tint * (.2 * uBass + .7 * crest(i.p.x, .6));
      col = mix(col, vec3(1.05), smoothstep(.012, .002, d));
      float a = solid(i, .006);
      return vec4(col * a, a);
    }`,
    mote: `${folding}
    void mote(inout Mote m) {
      float n = floor(m.id * 4000.), fold = folds();
      float glint = pow(max(0., .5 + .5 * sin(uTime * (2. + 3. * m.rnd.x) + m.id * 300.)), 16.);
      float moving = ramp(.0, .5, fold), dice, k;
      vec4 c;
      if (hash(n * .31 + 2.) < .5) {
        // Folded for ever: together these draw the set the word lives on.
        dice = floor(hash(n * .77 + 9.) * 65536.);
        vec2 z = m.rnd - .5, c0 = seat();
        for (int j = 0; j < 16; j++) {
          vec2 v = z - c0;
          float a = .5 * atan(v.y, v.x) + PI * mod(floor(dice / exp2(float(j))), 2.);
          z = sqrt(length(v)) * vec2(cos(a), sin(a));
        }
        m.p = onLine(z, fold);
        c = strand(21. + 3. * floor(4. * m.rnd.x), .5 * length(z), 0.);
        k = .75;
      } else {
        // The other roots of the word, its echoes.
        dice = 1. + floor(hash(n * 1.37 + 5.) * 31.);
        m.p = folded(m.home, fold, dice);
        c = strand(m.i * 3. + mod(dice, 8.) * 4., m.s * .6, m.n);
        k = 1.;
      }
      vec3 hue = pow(c.rgb / max(.05, max(c.r, max(c.g, c.b))), vec3(3.2));
      m.color = vec4(mix(hue, vec3(1), .06 + .6 * glint), max(k * .8 * moving, step(.9, k) * .5 * glint * (1. - moving))
        * ramp(0., .1, uEnter) * (1. - ramp(.8, 1., uExit)));
      m.size = 2.2 + 1.4 * glint + 1.2 * moving;
    }`,
  },
};

export const seasons = Object.fromEntries(
  Object.entries(casts).map(([name, cast]) => [name, hang(cast, name === 'courtship' ? 0.5 : 0)])
);
