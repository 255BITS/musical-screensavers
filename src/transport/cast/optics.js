// Title casts, see README.md.

// The silk that carries a title. Both the letters and the loose threads turn
// with it, so all shaders share this frame.
const cloth = `
    // Angle of the silk about its own length. It flies in twisted, opens from
    // the left, breathes, ripples on a beat, and is twisted shut to leave.
    float roll(float x) {
      float u = x / max(uLine.x, .1);
      float shut = 1. - ramp(0., .62, uEnter * 1.62 - u) + ramp(0., .62, uExit * 1.62 - u);
      return 6.8 * shut + (.34 + .2 * uBass) * sin(x * 1.05 - uTime * 1.1) + 1.05 * crest(x, .8);
    }
    float sway(float x) { return .055 * sin(x * .8 - uTime * .8) + .02 * sin(x * 2.3 + uTime * 1.3); }`;

// The light that a prism throws. Letters and rays agree on its direction.
const spectrum = `
    float aim() { return -.62 + .22 * sin(uTime * .37); }
    // Six wavelengths from red to violet. Their sum is white.
    vec3 wave(float k) {
      return k < 1. ? vec3(.5, .02, .0) : k < 2. ? vec3(.36, .2, .0) : k < 3. ? vec3(.12, .36, .02)
        : k < 4. ? vec3(.0, .3, .16) : k < 5. ? vec3(.0, .12, .44) : vec3(.12, .0, .42);
    }
    // When the beam reaches this letter, and how far the letter has turned.
    float struck(float at) { return ramp(0., .42, uEnter * 1.3 - .12 - .74 * at); }
    float spent(float at) { return ramp(0., .5, uExit * 1.4 - .72 * at); }`;

// A strand at full strength. Some palettes are pale once they are averaged.
// A scene has several palettes and its strands lean towards one of them, so
// turn them to the light on the screen. own is their usual colour.
// And a soft bump: a square by pow() is undefined for a negative number.
const rich = `
    float bump(float x) { return exp(-x * x); }
    vec3 rich(vec3 c) { return max(vec3(0), mix(vec3(lum(c)), c, 1.9)); }
    vec3 lit(vec3 c, vec3 own) {
      vec3 seen = uLight / max(.05, max(uLight.r, max(uLight.g, uLight.b))), k = seen / own;
      vec3 v = c * k * sqrt(k);
      float top = max(v.r, max(v.g, v.b));
      return v * min(1.25, max(c.r, max(c.g, c.b)) / max(.05, top));
    }
    // As bright as a colour can be, and paler if it is a dark one like violet.
    vec3 glow(vec3 c) {
      c /= max(.1, max(c.r, max(c.g, c.b)));
      return c + (1. - c) * sat(.62 - lum(c));
    }`;

// The two dyes of a scene, whatever its palette: the warmest and the coolest
// of five strands. They drift with x.
const dyes = (own) => `${rich}
    void dyes(float x, float n, out vec3 warm, out vec3 cool) {
      vec4 a = vec4(0), b = vec4(0);
      for (int k = 0; k < 5; k++) {
        vec3 c = lit(vivid(strand(float(k) * 6. + 2., x + float(k) * .37, n), .95), ${own});
        float w = exp(7. * (c.r - c.b)), v = 1. / w;
        a += vec4(c, 1) * w;
        b += vec4(c, 1) * v;
      }
      warm = rich(a.rgb / a.a);
      cool = rich(b.rgb / b.a);
    }`;

// Liquid metal reflects a small studio: a bright ceiling, a dark horizon, a
// warm floor, and the thin film on its skin. n faces the viewer along z.
const chrome = `${rich}
    vec3 polish(vec3 n, float high, vec3 cool, vec3 warm, float film) {
      float s = n.y * .95 + high, rim = pow(1. - sat(n.z), 1.6);
      s += .06 * sin(n.x * 5. + film);
      vec3 sheen = .5 + .5 * cos(3.4 * s + 2.6 * n.x + film + vec3(.1, 2.1, 4.1));
      vec3 sky = mix(vec3(1), mix(cool, sheen, .45), ramp(.0, .62, s));
      vec3 floor_ = mix(vec3(.05, .04, .1), mix(warm, sheen, .4), ramp(.02, .34, -s));
      vec3 c = mix(floor_, sky, ramp(-.05, .03, s));
      c += .9 * bump((s - .72) * 9.) + .5 * mix(warm, vec3(1), .4) * bump((s + .62) * 9.);
      return mix(c, sheen * 1.15, .55 * rim);
    }`;

export const optics = {
  // Woven into a length of silk: fine threads fly in, the cloth twists open
  // and the word is in it. It leaves the same way, pulled out thread by thread.
  silks: {
    face: 'wave',
    size: 1.65,
    hold: 1.7,
    press: 0.35,
    motes: 2000,
    warp: `${cloth}
    vec2 warp(vec2 p, Pose o) {
      float mid = o.mark.z + .28;
      p.y = mid + (p.y - mid) * cos(roll(p.x)) + sway(p.x);
      return p;
    }`,
    lib: `${cloth}
    ${dyes('vec3(.53, .95, 1.)')}
    // Threads leave one after another, each from its own end.
    float woven(Ink i) {
      float lane = floor((i.n * .5 + .5) * 5.);
      float slack = hash(lane * 7.1 + i.i);
      float gone = ramp(0., .12, uExit * 1.9 - .5 * i.at - .5 * slack - .1 * i.s / max(i.len, .1));
      return ramp(0., .1, uEnter * 1.7 - .8 * i.at) * (1. - gone);
    }`,
    under: `vec4 under(Ink i) {
      float a = .74 * halo(i, .1) * ramp(.1, .5, uEnter * 1.6 - .9 * i.at) * (1. - ramp(0., .6, uExit));
      return vec4(uBed * .12 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float a = roll(i.p.x), face = cos(a);
      // Dyed as one length, so the colour runs on from letter to letter. It
      // is shot silk: from the other side, and in a fold, it has the other dye.
      vec3 warm, cool;
      dyes(i.p.x * .06 - uTime * .02, i.n * .6, warm, cool);
      float shot = ramp(-.25, .95, sin(i.p.x * .62 + i.q.y * .9 - uTime * .4 + .6 * a));
      vec3 dye = glow(mix(cool, warm, face < 0. ? 1. - shot : shot));
      // Satin: the threads lie along the stroke and shine where they turn.
      float px = i.aa / .07;
      float twill = squared(.5 + .5 * cos(i.n * PI * 5.));
      twill = mix(twill, .4, sat(px * 1.6 - .5));
      float fold = pow(sat(.5 + .5 * cos(i.s * 4.2 + i.n * 1.3 - uTime * 1.5 + 2.4 * a)), 5.);
      vec3 col = dye * (.66 + .5 * twill) + mix(dye, vec3(1.), .62) * fold * (.3 + .5 * twill);
      float hem = 1. - ramp(.006, .026, i.d);
      col = mix(col, mix(dye, vec3(1.), .7) * 1.1, hem * .85);
      col *= (face < 0. ? .5 : 1.) * (.86 + .5 * uFlash);
      float q = solid(i, 0.) * woven(i);
      return vec4(col * q, q);
    }`,
    mote: `${cloth}
    ${rich}
    void mote(inout Mote m) {
      // 16 threads of 125 stitches run through the cloth, past both ends.
      float k = floor(m.id * 2000.), lane = mod(k, 16.), step_ = floor(k / 16.);
      float row = uLine.w > 1.5 ? mod(lane, 2.) : 0.;
      float v = (lane + .5) / 8. - 1., wide = uLine.x + 3.2, gap = wide / 125.;
      float x = -1.6 + (step_ + .5) * gap;
      float base = .28 + (uLine.w > 1.5 ? (.5 - row) * 1.06 : 0.);
      float far = 1. - ramp(0., 1.5, min(x + 1.6, uLine.x + 1.6 - x));
      // Threads spread where the cloth is loose and close up at its ends.
      float half_ = .6 * (1. - .75 * far);
      vec2 p, q;
      float a = roll(x) + 1.3 * far * sin(x), b = roll(x + .03) + 1.3 * far * sin(x + .03);
      float lift = .25 * far * sin(x * 1.3 - uTime);
      p = vec2(x, base + sway(x) + lift + v * half_ * cos(a) + .05 * sin(a));
      q = vec2(x + .03, base + sway(x + .03) + lift + v * half_ * cos(b) + .05 * sin(b));
      m.p = p;
      m.angle = atan(q.y - p.y, .03);
      float head = mix(-2., uLine.x + 2.4, ramp(0., .62, uEnter)) + .5 * hash(lane);
      float tail = mix(-2.6, uLine.x + 2.2, ramp(.3, 1., uExit)) + .5 * hash(lane + 40.);
      float on = ramp(0., .5, head - x) * ramp(0., .5, x - tail) * (1. - far);
      float gleam = pow(sat(.5 + .5 * cos(x * 1.7 + v * 1.2 - uTime * 2.1 + 2. * a)), 6.);
      vec4 c = strand(floor(lane * .5) + (cos(a) < 0. ? 9. : 0.), x * .22 - uTime * .05, v);
      c.rgb = lit(c.rgb, vec3(.53, .95, 1.));
      float hold = ramp(.7, 1., uEnter) * (1. - ramp(0., .2, uExit));
      m.color = vec4(mix(vivid(c, .95), vec3(1), .45 * gleam), on * mix(.62, mix(.5, .2, step(-.2, x) * step(x, uLine.x + .2)), hold) * (.55 + 1.1 * gleam + .6 * crest(x, .7)));
      m.size = 2. * gap * uStage.w / max(.7, uStage.y / 720.);
      m.kind = .8 / max(1., m.size * .5);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float y = uv.y / max(kind, .03);
      return vec4(1, 1, 1, exp(-y * y) * max(0., 1. - abs(uv.x)));
    }`,
  },
  // White crystal letters on the wheel of a rose window. A beam of light
  // strikes them one by one, they turn to face it and throw a spectrum.
  prism: {
    face: 'deco',
    size: 1.55,
    tracking: 0.03,
    hold: 1.7,
    press: 0.4,
    motes: 2000,
    pose: `${spectrum}
    void pose(inout Pose o) {
      float on = back(struck(o.at)), off = spent(o.at);
      // A crystal turns about its own upright.
      float face = .5 * PI * (1. - on + .7 * off * off) + .1 * sin(uTime * .7 + o.i * .8) + .35 * crest(o.mark.x, .5);
      o.size.x = max(.03, abs(cos(face)));
      o.alpha = step(.001, struck(o.at)) * (1. - ramp(.86, 1., uExit));
    }`,
    lib: `${spectrum}
    float reach(Ink i) {
      float on = struck(i.at), off = spent(i.at);
      // Further away the map of the next letter begins.
      return min(.4, .29 + .08 * (1. - on) + .14 * off + .1 * crest(i.p.x, .6) + .05 * uBass);
    }`,
    under: `vec4 under(Ink i) {
      float on = struck(i.at), off = spent(i.at), far = reach(i);
      vec2 way = far * vec2(cos(aim()), -sin(aim()));
      // One copy of the letter for each wavelength, further along the ray.
      // Where few of them overlap, the light has a colour.
      vec3 light = vec3(0);
      float cover = 0., many = 0.;
      for (int k = 0; k < 6; k++) {
        float d = field(vField - way * (float(k) + 1.) / 6.).x;
        float c = smoothstep(-.014, .014, d);
        light += wave(float(k)) * c;
        many += c;
        cover = max(cover, c);
      }
      light *= 2.6 / max(1.4, many * .75);
      // Lead holds the crystal, as it holds the panes of the window. When it
      // lets go, the white light in the letter falls apart into its colours.
      float lead = smoothstep(-.044, -.03, i.d) * (1. - ramp(0., .4, off));
      float q = ramp(0., .3, on) * (1. - ramp(.5, 1., off));
      float dark = max(max(.94 * cover, lead), .72 * halo(i, .06)) * q;
      return vec4(uBed * .08 * dark + light * (1. - lead) * q * (.82 + .6 * uFlash), dark);
    }`,
    body: `vec4 body(Ink i) {
      float on = struck(i.at), off = spent(i.at);
      // Cut like a prism: a ridge along the stroke and two sloping faces.
      vec2 g = relief(i, 1.).xy;
      g /= max(length(g), .001);
      vec3 l = lamp(i);
      float lit = dot(g, normalize(normalize(l.xy + 1e-4) * .4 + vec2(-.35, .6)));
      vec4 c = strand(i.i * 5. + (lit > 0. ? 0. : 3.), i.s * .4 + uTime * .03, i.n);
      vec3 glass = mix(vec3(1), vivid(c, .95), .06 + .36 * (1. - ramp(-.6, .3, lit)));
      vec3 col = glass * (.86 + .2 * lit);
      // Colour hides in the faces and slides along them with the light.
      float turnBy = atan(g.y, g.x) / TAU + i.p.x * .16 + i.p.y * .5 - uTime * .1;
      col = mix(col, .35 + .75 * hue(turnBy), (.12 + .3 * (1. - ramp(-.5, .2, lit))) + .2 * crest(i.p.x, .5));
      float ridge = 1. - ramp(.05, .2, abs(i.n));
      float bevel = 1. - ramp(.008, .024, i.d);
      col = mix(col, vec3(1.15), .6 * ridge);
      col = mix(col, vec3(1.1), .8 * bevel);
      float pass = (i.p.x - .5 * i.p.y - mix(-1., uLine.x + 1.5, fract(uTime * .13))) / .16;
      float sweep = exp(-pass * pass);
      col += .55 * sweep + .5 * uFlash * ridge;
      float q = solid(i, 0.) * ramp(0., .25, on) * (1. - ramp(.0, .55, off));
      return vec4(col * q, q);
    }`,
    mote: `${spectrum}
    void mote(inout Mote m) {
      float k = floor(m.id * 2000.), scale_ = max(.7, uStage.y / 720.);
      if (k < 200.) {
        // The white beam comes in from the edge of the picture.
        float from = -8., to = uLine.x + .3, x = mix(from, to, (k + .5) / 200.);
        float gap = (to - from) / 200.;
        float head = mix(from, to + 1., ramp(0., .8, uEnter * 1.2)), tail = mix(from, to + .5, ramp(.35, 1., uEnter));
        m.p = vec2(x, .34);
        m.color = vec4(1, .98, .94, 1.5 * step(x, head) * ramp(0., 1.6, x - tail) * step(uEnter, .999));
        m.size = 2. * gap * uStage.w / scale_;
        m.kind = 1.6 / max(1., m.size * .5);
        return;
      }
      // Every letter throws a fan of six rays, one for each wavelength.
      float j = k - 200., i = mod(j, uLine.y), band = mod(floor(j / uLine.y), 6.);
      float many = floor(1800. / (6. * uLine.y)), at = floor(j / (6. * uLine.y));
      if (at >= many) { m.color = vec4(0); return; }
      vec4 mark = letter(i);
      float shown = struck(mark.x / uLine.x), off = spent(mark.x / uLine.x);
      float angle = aim() + (band - 2.5) * -.11, u = (at + .5) / many, long_ = 3.2, gap = long_ / many;
      // The fan opens as the crystal turns into the beam, and as it turns away.
      float burst = max(4. * shown * (1. - shown), 3.4 * off * (1. - off)) + .16 * crest(mark.x, .6);
      m.p = vec2(mark.x, mark.z + .36) + vec2(cos(angle), sin(angle)) * (.12 + u * long_ * (.4 + .6 * sat(burst)));
      m.angle = angle;
      m.color = vec4(wave(band) * 2., .5 * burst * ramp(0., .12, u) * (1. - u) * (1. - u));
      m.size = 2. * gap * uStage.w / scale_;
      m.kind = (1.5 + 7. * u) / max(1., m.size * .5);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float y = uv.y / max(kind, .03);
      return vec4(1, 1, 1, exp(-y * y) * max(0., 1. - abs(uv.x)));
    }`,
  },
  // A pool of ferrofluid in the shape of the word. Beads run together into it,
  // and a magnet that follows the music pulls spikes out of its edge.
  ferro: {
    face: 'display',
    size: 1.65,
    tracking: 0.035,
    hold: 1.7,
    press: 0.6,
    motes: 520,
    solidMotes: true,
    pose: `void pose(inout Pose o) {
      o.move.y = .025 * sin(uTime * 1.3 + o.i * .9) + .05 * crest(o.mark.x, .6);
    }`,
    lib: `${chrome}
    float arrive(float at) { return ramp(0., .6, uEnter * 1.5 - .12 - .78 * at); }
    float leave(float at) { return ramp(0., .7, uExit * 1.5 - .7 * at); }
    // Height of the liquid, positive inside. It is thin and in drops at first.
    float pool(Ink i, float d, vec2 p) {
      float thin = 1. - arrive(i.at) * (1. - ramp(.25, 1., leave(i.at)));
      return d - thin * .2 + thin * .26 * (noise(p * 6.5 + i.i * 7.) - .35);
    }`,
    under: `vec4 under(Ink i) {
      float a = .95 * halo(i, .11) * arrive(i.at) * (1. - ramp(.3, .8, leave(i.at)));
      return vec4(uBed * .1 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      // The map of a letter has steps on a slanted edge. A wide ring of
      // samples is blind to them, so the metal is smooth.
      const float e = .03;
      vec2 g = vec2(0);
      for (int k = 0; k < 6; k++) {
        vec2 way = e * vec2(cos(float(k) * PI / 3. + .26), sin(float(k) * PI / 3. + .26));
        g += way * pool(i, field(vField + vec2(way.x, -way.y)).x, i.p + way);
      }
      g /= 3. * e * e;
      float h = pool(i, i.d, i.p);
      // A drop of liquid: steep at its edge, flat on top.
      float slope = pow(1. - ramp(0., .12, h), 1.3) * 1.9;
      float ripple = .2 * sin(i.p.x * 7. - uTime * 1.7 + 3. * i.q.y) * (.4 + uBass) + .3 * crest(i.p.x, .5) * sin(i.p.x * 13. - uTime * 3.);
      vec3 n = normalize(vec3(-g * slope + vec2(ripple * .5, ripple), 1.));
      vec3 cool = rich(vivid(strand(i.i * 3. + 1., i.s * .2 + uTime * .04, i.n * .5), .95));
      vec3 warm = rich(vivid(strand(i.i * 3. + 17., i.s * .2 - uTime * .03, i.n * .5), .95));
      vec3 col = polish(n, (i.q.y - .33) * 1.05, cool, warm, i.p.x * .9 - uTime * .6 + 2. * uFlash);
      // Black in a mirror looks like a gap in the letter. Keep it above the
      // darkness round the word, the more so the smaller the letters are.
      col += (1. - sat(1.7 * lum(col))) * (.14 + .3 * sat(i.aa * 60. - .3)) * mix(cool, vec3(1), .5);
      col += shine(n, lamp(i), 60.) * (.7 + uFlash);
      col = mix(col, vec3(1), .8 * (1. - ramp(.006, .022, h)));
      float a = sat(h / i.aa + .5) * step(.001, arrive(i.at)) * (1. - ramp(.8, 1., leave(i.at)));
      return vec4(col * a, a);
    }`,
    mote: `
    vec4 inkAt(vec2 p, float i) {
      vec4 box = texelFetch(uMarks, ivec2(int(i), 1), 0), rim = texelFetch(uMarks, ivec2(int(i), 2), 0);
      vec2 g = (p - rim.xy) / box.zw;
      return texture(uInk, (box.xy + vec2(g.x, 1. - g.y) * box.zw) * 72. / vec2(textureSize(uInk, 0)));
    }
    void mote(inout Mote m) {
      float k = floor(m.id * 520.), em = uStage.w / max(.7, uStage.y / 720.);
      float bob = .025 * sin(uTime * 1.3 + m.i * .9) + .05 * crest(letter(m.i).x, .6);
      if (mod(k, 3.) > .5) {
        // A spike. It stands on the nearest edge and points away from it.
        vec4 mark = letter(m.i);
        vec2 p = m.home - vec2(mark.x, mark.z);
        const float e = .025;
        vec2 out_ = -vec2(inkAt(p + vec2(e, 0), m.i).x - inkAt(p - vec2(e, 0), m.i).x, inkAt(p + vec2(0, e), m.i).x - inkAt(p - vec2(0, e), m.i).x);
        float steep = length(out_);
        out_ /= max(steep, .0001);
        // The magnet wanders along the word, and jumps on a beat.
        float magnet = uLine.x * (.5 + .5 * sin(uTime * .6 + 1.3 * sin(uTime * .37))), d = (m.home.x - magnet) / .9;
        float on = ramp(.7, 1., uEnter * 1.5 - .12 - .78 * m.at), off = uExit * 1.5 - .7 * m.at;
        float pull = .2 * exp(-d * d) * (.7 + uBass) + .2 * crest(m.home.x, .8) + .04 * uBass + .28 * ramp(-.05, .14, off);
        pull *= 1. - ramp(.16, .34, off);
        // The poles are above and below, so sideways it hardly moves. Nothing
        // grows across a counter into the next stroke.
        float edge = max(0., inkAt(p, m.i).x);
        float open = 1. - ramp(-.1, -.02, inkAt(p + out_ * (edge + .17), m.i).x);
        float high = pull * (.45 + .8 * m.rnd.x) * on * step(.6 * e, steep) * open * mix(.12, 1., ramp(.35, .9, abs(out_.y)));
        m.p = m.home + out_ * (edge - .035 + high * .5) + vec2(0, bob);
        m.angle = atan(out_.y, out_.x);
        m.size = (high + .07) * 1.12 * em;
        // Slim when tall: the base stays the same.
        m.kind = 1000. + m.i + .9 * sat(.11 / (high + .07));
        m.color = vec4(1, 1, 1, ramp(.03, .07, high));
        return;
      }
      // Beads of metal: they fly in along the field, and fall when it ends.
      float t = uEnter * 1.5 - .25 * m.rnd.y - .62 * m.at, on = ramp(0., .5, t);
      float off = uExit * 1.5 - .7 * m.at - .15 * m.rnd.y - .3;
      float side = m.rnd.x < .5 ? -1. : 1., fall = max(0., off) * 1.7;
      vec2 away = vec2((m.rnd.y - .5) * 3., side * (.8 + 1.3 * m.rnd.x));
      m.p = m.home + (1. - on) * (turn((1. - on) * 2.2 * side) * away);
      m.p += vec2((m.rnd.x - .5) * fall, (.4 + m.rnd.y) * fall - 1.9 * fall * fall);
      float flying = ramp(0., .06, t) * (1. - ramp(.9, 1., on)), falling = ramp(0., .1, off) * (1. - ramp(.82, 1., uExit));
      float big = .06 + .13 * m.rnd.y * m.rnd.y;
      // A few keep circling the word while it holds.
      float stay = step(k, 40.) * ramp(.85, 1., uEnter) * (1. - ramp(0., .15, uExit));
      if (stay > 0. && off <= 0.) {
        float a = uTime * (.3 + .2 * m.rnd.x) + k * 2.4;
        m.p = vec2(uLine.x * .5 + (uLine.x * .53 + .4) * cos(a), .3 + (.75 + .5 * (uLine.w - 1.)) * sin(a + .6 * m.rnd.y));
      } else stay = 0.;
      m.color = vec4(1, 1, 1, max(stay, max(flying, falling)));
      m.size = big * em * (1. - .35 * ramp(.5, 1., on) * (1. - stay));
      m.kind = m.i;
    }`,
    sprite: `${chrome}
    vec4 sprite(vec2 uv, float kind) {
      bool spike = kind > 999.;
      float i = floor(spike ? kind - 1000. : kind);
      vec3 cool = rich(vivid(strand(i * 3. + 1., .3, uv.x * .5), .95)), warm = rich(vivid(strand(i * 3. + 17., .6, uv.y * .5), .95));
      if (spike) {
        // A cone with hollow flanks. Turn its normal back to the picture.
        float t = (uv.x + .9) / 1.8, wide = fract(kind) * .95 * pow(max(0., 1. - t), 1.55);
        float y = uv.y / max(wide, .001), blur = fwidth(uv.y) * 1.2;
        float a = smoothstep(blur, -blur, abs(uv.y) - wide) * ramp(-.02, .1, t) * step(t, 1.);
        vec2 q = vec2(.25, clamp(y, -1., 1.) * .95);
        vec3 n = normalize(vec3(q.x * vSpin.x - q.y * vSpin.y, q.x * vSpin.y + q.y * vSpin.x, sqrt(max(.05, 1. - q.y * q.y))));
        vec3 c = polish(n, .1 * t, cool, warm, i + 2. * t);
        // Darker than the letters, which are what one reads.
        return vec4(mix(c, vec3(1), .35 * ramp(.7, 1., abs(y))) * .78, a);
      }
      float r = dot(uv, uv);
      vec3 n = vec3(uv, sqrt(max(.02, 1. - r)));
      vec3 c = polish(n, 0., cool, warm, i + 2. * uv.y);
      return vec4(c + .8 * pow(max(0., dot(n, normalize(vec3(-.4, .6, .8)))), 40.), smoothstep(1., .84, r));
    }`,
  },
  // Each stroke is a double helix of its own: two rails that wind about the
  // pen's path, with a rung for every pair of bases.
  helix: {
    face: 'round',
    size: 1.7,
    tracking: 0.05,
    hold: 1.7,
    press: 0.4,
    motes: 2600,
    pose: `void pose(inout Pose o) {
      // The letters travel down one large helix and settle on its axis.
      float on = ramp(0., .8, uEnter * 1.5 - .6 * o.at), off = ramp(0., .8, uExit * 1.5 - .6 * o.at);
      float away = 1. - on + off, a = away * 5.4 * (off > 0. ? -1. : 1.) + .5 * o.i * away;
      float deep = 1. - cos(a);
      // It lies a little above the line: below it there may be buttons. In a
      // short word the letters stay closer, or they overtake one another.
      o.move.y = (uLine.w > 1.5 ? .36 : .5) * ease(away) * (sin(a) + .45) + .025 * sin(uTime * 1.2 + o.i * .6);
      o.move.x = (off > 0. ? 1.2 : -1.2) * min(1., uLine.x * .18) * away * away;
      o.size = vec2(1. - .28 * deep * ease(away));
      o.alpha = ramp(0., .3, uEnter * 1.5 - .6 * o.at) * (1. - ramp(.5, 1., off));
    }`,
    lib: `${dyes('vec3(.83, 1., .88)')}
    // How far apart the two rails are. Unzipped they run side by side.
    float zip(Ink i) { return ramp(.25, 1., uEnter * 1.5 - .5 * i.at) * (1. - ramp(0., .6, uExit * 1.5 - .5 * i.at)); }
    // One turn every third of an em, so the rails trade places as it spins.
    float wind(Ink i, float s, float shut) { return s * TAU / .37 * mix(.35, 1., shut) - uTime * 1.5 - 2.4 * crest(i.p.x, .8); }`,
    under: `vec4 under(Ink i) {
      vec3 warm, cool;
      dyes(.3 + .04 * i.p.x, 0., warm, cool);
      // Each rail lights its own side, but further out the two are one light:
      // past the end of a stroke the sides meet in a hard line.
      float side = .5 + .5 * sin(wind(i, i.s, 1.)) * sign(i.n) * halo(i, .035);
      float a = .95 * min(1., 1.3 * halo(i, .15));
      vec3 glow = mix(warm, cool, side) * (.34 * halo(i, .04) + .1 * halo(i, .2)) * (.75 + .6 * uBass + .8 * crest(i.p.x, .7));
      return vec4(uBed * .1 * a + glow, a) * step(.001, uEnter);
    }`,
    body: `vec4 body(Ink i) {
      float shut = zip(i), turnBy = wind(i, i.s, shut);
      // Outside the ink the side of the stroke can flip from one texel to the
      // next. Stay on one side there, or a rail flashes in the seam.
      float w = i.d < 0. ? (i.n < 0. ? min(i.n, -1.) : max(i.n, 1.)) : i.n;
      w = mix(w, 1. - i.d / .065, ramp(2., 4., fwidth(i.n) * .06 / i.aa));
      float wide = mix(1.75, 1.22, shut), near = cos(turnBy);
      float a = wide * sin(turnBy), thick = .52;
      float ra = bump((w - a) / thick * 1.14), rb = bump((w + a) / thick * 1.14);
      vec3 one, two;
      dyes(.3 + .04 * i.p.x, w * .5, one, two);
      one = glow(one);
      two = glow(two);
      // A rung at every pair of bases, in two halves of a different colour.
      float cell = i.s / .0617, k = floor(cell), f = abs(fract(cell) - .5);
      float at = wide * abs(sin(wind(i, (k + .5) * .0617, shut)));
      float pluck = step(.62, hash(k + i.i * 17. + floor(uWave.z))) * uFlash;
      float rung = (1. - ramp(.14, .3, f)) * step(abs(w), at) * shut;
      vec3 base = mix(one, two, step(0., -w * sign(a + .0001)));
      vec3 col = uBed * .06 + mix(two, one, .5 + .5 * w) * .3 * ramp(-.03, .03, i.d);
      col += mix(base, vec3(1), .25) * rung * (.6 + 1.3 * pluck + 1.2 * crest(i.p.x, .5));
      vec3 pa = mix(one, vec3(1), .55 * pow(ra, 3.)) * (.95 + .4 * near), pb = mix(two, vec3(1), .55 * pow(rb, 3.)) * (.95 - .4 * near);
      // The rail in front hides the one behind.
      if (near > 0.) { col = mix(col, pb, sat(rb * 1.5)); col = mix(col, pa, sat(ra * 1.7)); }
      else { col = mix(col, pa, sat(ra * 1.5)); col = mix(col, pb, sat(rb * 1.7)); }
      // Past the end of a stroke the pen's path has no sides.
      float edge = smoothstep(-.05, -.03, i.d);
      float q = max(solid(i, 0.) * .94, sat(1.6 * max(ra, rb)) * edge);
      return vec4(col * (1. + .4 * uFlash) * q, q);
    }`,
    mote: `${dyes('vec3(.83, 1., .88)')}
    void mote(inout Mote m) {
      // The dust that clings to both rails.
      float on = ramp(0., .8, uEnter * 1.5 - .6 * m.at), off = ramp(0., .8, uExit * 1.5 - .6 * m.at);
      float away = 1. - on + off, side = m.rnd.x < .5 ? 1. : -1.;
      float a = away * 5.4 * (off > 0. ? -1. : 1.) + .5 * m.i * away + (side > 0. ? 0. : PI);
      vec2 loose = (hash2(m.id * 977.) - .5) * (.1 + .16 * pow(m.rnd.y, 3.)) * (1. + 2. * away);
      vec2 drift = .02 * vec2(sin(uTime * 1.7 + m.id * 400.), cos(uTime * 1.3 + m.id * 300.));
      m.p = m.home + loose + drift + vec2((off > 0. ? 1.6 : -1.6) * min(1., uLine.x * .18) * away * away, (uLine.w > 1.5 ? .36 : .5) * ease(away) * (sin(a) + .45));
      vec3 warm, cool;
      dyes(.3 + .04 * m.home.x, 0., warm, cool);
      float shown = ramp(0., .2, uEnter * 1.5 - .6 * m.at) * (1. - ramp(.6, 1., off));
      float beat = pow(sat(.5 + .5 * sin(m.s * 17. - uTime * 3. + m.rnd.y * 2.)), 4.);
      m.color = vec4(side > 0. ? warm : cool, shown * (.35 + .5 * beat + .7 * crest(m.home.x, .6)));
      m.size = (1.7 + 1.5 * m.rnd.y) * (1. - .3 * away * (1. - cos(a)) * .5);
    }`,
  },
  // The striped sun and the land below it: solid light at the top of a
  // letter, ruled into ridge lines at its foot. The word heaves up out of
  // the horizon like a range of hills.
  terrain: {
    face: 'orbit',
    upper: true,
    tracking: 0.04,
    size: 1.35,
    perch: 0.96,
    hold: 1.7,
    press: 0.3,
    motes: 2100,
    pose: `void pose(inout Pose o) {
      // A swell runs along the range and lifts it.
      float t = uEnter * 1.7 - .8 * o.at, u = uExit * 1.6 - .7 * o.at;
      float up = back(sat(t / .8)) * (1. - ease(u / .75));
      o.pivot = vec2(0);
      o.size.y = max(.0, up) * (1. + .1 * crest(o.mark.x, .7) + .035 * uBass * sin(o.i * 2.1 + uTime * 2.));
      o.move.y = .5 * (uLine.w - 1.);
      o.alpha = step(.001, up);
    }`,
    lib: `${rich}
    float grown(Ink i) { return ramp(.05, .75, uEnter * 1.7 - .8 * i.at) * (1. - ramp(.1, .8, uExit * 1.6 - .7 * i.at)); }`,
    under: `vec4 under(Ink i) {
      float a = .86 * halo(i, .05) * grown(i);
      return vec4(uBed * .12 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float y = i.q.y / .72, low = 1. - ramp(.05, .8, y);
      // Slices of light, like those of the sun. Near the foot they become
      // the lines of the land, and the music rolls through them.
      float hill = .05 * low * (noise(vec2(i.p.x * 3.1 - uTime * .9, 3.)) - .5) * (1. + 2.4 * uBass) + .11 * crest(i.p.x, .45);
      hill += .02 * low * ramp(0., .05, i.d);
      float lines = (i.q.y - hill) * 12.5, px = i.aa * 12.5;
      float f = abs(fract(lines) - .5) * 2., gap = mix(.66, .0, ramp(.0, .82, y - hill * 1.4));
      float ink = 1. - smoothstep(1. - gap - px, 1. - gap + px, f) * step(.02, gap);
      vec3 sky = rich(vivid(strand(i.i * 2. + 3., i.p.x * .25 + uTime * .03, i.n * .5), .95));
      vec3 land = rich(vivid(strand(11., i.p.x * .12 + y * .4 - uTime * .04, 0.), .95));
      // The gradient of the sun: pale above, the colour of the haze below.
      vec3 sun = mix(vec3(1., .95, .84), uLight, .35);
      vec3 light = mix(mix(land, sky, .4), sun, ramp(.12, .9, y));
      float post = 1. - ramp(.06, .16, abs(fract(i.p.x * 8.) - .5));
      vec3 night = uBed * .2 + land * .12;
      vec3 col = mix(night + land * post * .3 * low, light * (1. + .4 * uFlash), ink);
      col += mix(sun, vec3(1), .5) * crest(i.p.x, .4) * ink * .5;
      float rim = 1. - ramp(.006, .02, i.d);
      col = mix(col, mix(light, vec3(1), .25), rim);
      float a = solid(i, 0.) * ramp(0., .2, grown(i));
      return vec4(col * a, a);
    }`,
    mote: `${rich}
    void mote(inout Mote m) {
      // Seven ridge lines run through the feet of the word and past it.
      float k = floor(m.id * 2100.), lane = mod(k, 7.), at = floor(k / 7.), wide = uLine.x + 4., gap = wide / 300.;
      float x = -2. + (at + .5) * gap;
      float t = uEnter * 1.7, u = uExit * 1.6;
      float edge = ramp(0., 1.8, min(x + 2., uLine.x + 2. - x));
      float lift = 0., next = 0.;
      for (int j = 0; j < 2; j++) {
        float z = x + float(j) * gap;
        float h = .1 * noise(vec2(z * 1.4 + lane * .3, lane * .45 - uTime * .7)) * (1. + 1.6 * uBass);
        // The swell that raises the letters travels in these lines first.
        float d = (z / max(uLine.x, .1) - mix(-.25, 1.25, sat(t / 1.5))) * uLine.x / .55;
        h += .42 * exp(-d * d) * step(uEnter, .999) + .2 * crest(z, .5) * exp(-lane * .3);
        if (j == 0) lift = h; else next = h;
      }
      float y = -.03 - lane * (.035 + .012 * lane);
      m.p = vec2(x, y + lift * edge);
      m.angle = atan((next - lift) * edge, gap);
      vec4 c = strand(lane * 2. + 3., x * .2 + uTime * .04, 0.);
      float on = ramp(0., .35, uEnter) * (1. - ramp(.55, 1., uExit));
      m.color = vec4(rich(vivid(c, .95)), on * edge * (.62 - .07 * lane) * (.8 + .8 * crest(x, .6)));
      m.size = 2. * gap * uStage.w / max(.7, uStage.y / 720.);
      m.kind = .8 / max(1., m.size * .5);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float y = uv.y / max(kind, .03);
      return vec4(1, 1, 1, exp(-y * y) * max(0., 1. - abs(uv.x)));
    }`,
  },
  // Every letter is a pupil: black, with a pale ring round it, and the fibres
  // of an iris stand out from its edge. It opens from a point, widens on the
  // bass and closes to a point again.
  iris: {
    face: 'groove',
    size: 1.7,
    tracking: 0.12,
    hold: 1.7,
    press: 0.45,
    motes: 900,
    lib: `${dyes('vec3(.55, .87, 1.)')}
    float wake(Ink i) { return uEnter * 1.5 - .5 * i.at; }
    float sleep_(Ink i) { return uExit * 1.5 - .5 * i.at; }
    // Distance to the edge of the pupil. While it opens it is a round hole
    // that takes on the shape of the letter.
    float pupil(Ink i) {
      float wide = .016 + .006 * sin(uTime * 1.2 + i.i) + .014 * uBass + .026 * crest(i.p.x, .7);
      float hole = 1.25 * ramp(.0, .95, wake(i)) * (1. - ramp(.05, .85, sleep_(i))) - .06;
      return min(i.d + wide, hole - length((i.q - vec2(0, .34)) * vec2(1., .9)));
    }`,
    under: `vec4 under(Ink i) {
      float d = pupil(i), out_ = max(0., -d);
      vec2 g = relief(i, 0.).xy;
      if (d < i.d - .1) g = i.q - vec2(0, .34);
      // Fibres are counted along the edge, so they stand upright on it: by
      // length on a straight side, by angle round a corner.
      float angle = atan(g.y, abs(g.x) < 1e-4 ? 1e-4 : g.x);
      // Half way between two edges there is no direction, and no fibre either.
      float sure = ramp(.3, .8, length(g));
      g /= max(1e-4, length(g));
      float along = g.x * i.q.y - g.y * i.q.x, u = along * 88. + 9. * angle;
      float curl = 1.1 * sin(out_ * 17. - uTime * .9 + along * 7.) + .7 * sin(along * 19. + i.i);
      float petals = .5 + .5 * cos(along * 12.5 + 4. * angle + i.i * 2. + .4 * uTime);
      float reach = (.2 + .06 * petals) * (.9 + .2 * uBass) + .04 * crest(i.p.x, .7);
      float x = out_ / reach;
      float px = max(sat(i.aa * 46. - .3), 1. - sure);
      // Fibres of light. They lie close at the ring, where they are a bright
      // ground for the black letter, and end one by one further out.
      float fine = mix(pow(sat(.5 + .5 * cos(u + curl)), 2.6), .34, px);
      float long_ = .62 + .38 * mix(.5 + .5 * sin(floor((u + curl) / TAU + .5) * 2.4), .5, px);
      vec3 warm, cool;
      dyes(i.p.x * .15 + x * .2 + uTime * .03, x * 1.6 - .8, warm, cool);
      // One colour lies round the pupil, the other reaches in from outside.
      float sector = ramp(.1, .75, x + .28 * sin(along * 5.5 + 2. * angle + i.i * 1.7 + .35 * uTime));
      vec3 c = glow(mix(cool, warm, sector));
      float beat = bump((x - fract(uTime * .45) * 1.3) * 3.5);
      float taper = (1. - ramp(.35, 1., x / long_)) * step(d, .02);
      vec3 light = c * (mix(.6, .12, sat(x * 1.6)) + .2 * beat) + mix(c, vec3(1), .3) * mix(.35, .8, sat(x * 2.)) * fine;
      float on = ramp(0., .25, wake(i)) * (1. - ramp(.7, 1., sleep_(i)));
      float shade = max(.95 * taper, .8 * exp(-out_ / .12)) * on;
      return vec4(uBed * .08 * shade + light * taper * on * (.85 + .5 * uFlash), shade);
    }`,
    body: `vec4 body(Ink i) {
      float d = pupil(i);
      vec3 warm, cool;
      dyes(i.p.x * .15 + uTime * .03, 0., warm, cool);
      // Depth: nearly black, with a blue breath of light inside the ring.
      vec3 col = uBed * .07 + cool * .3 * exp(-max(0., d) / .028) * step(0., d);
      // A window is reflected in every pupil. All of them glance the same way.
      vec2 gaze = vec2(.32 * sin(uTime * .43 + 1.5 * sin(uTime * .19)), .3);
      float glint = bump((i.n + .1 + gaze.x) / .2) * pow(sat(.5 + .5 * sin(i.q.y * 8.5 + i.i * 2. - 1.)), 10.);
      col += vec3(.72, .88, 1.) * .55 * glint * ramp(.03, .06, d);
      float ring = ramp(-.012, .0, d) * (1. - ramp(.022, .034, d));
      vec3 pale = mix(glow(mix(warm, cool, .5 + .5 * sin(i.p.x * 1.7 - uTime * .6 + i.q.y * 2.))), vec3(1), .66);
      col = mix(col, pale * (1.08 + .3 * uFlash), ring);
      float q = sat((d + .008) / i.aa + .5) * ramp(0., .1, wake(i)) * (1. - ramp(.8, .95, sleep_(i)));
      return vec4(col * q, q);
    }`,
    mote: `${rich}
    void mote(inout Mote m) {
      // Loose fibres are drawn into the pupil, and scatter when it opens.
      float t = uEnter * 1.5 - .5 * m.at - .25 * m.rnd.x, u = uExit * 1.5 - .5 * m.at - .3 * m.rnd.x;
      vec4 mark = letter(m.i);
      vec2 eye = vec2(mark.x, mark.z + .35), ray = m.home - eye;
      float far = length(ray) + .001;
      ray /= far;
      float inn = sat(t / .6), out_ = sat(u / .7);
      m.p = out_ > 0. ? m.home + ray * out_ * out_ * 1.1 : m.home + ray * (1. - inn) * (1. - inn) * 1.2;
      m.angle = atan(ray.y, ray.x);
      vec4 c = strand(m.i * 3. + 5., m.s * .45, m.n);
      float seen = max(sin(PI * inn) * step(uExit, 0.), sin(PI * out_));
      m.color = vec4(glow(rich(lit(vivid(c, 1.), vec3(.55, .87, 1.)))), .8 * seen);
      m.size = 13. * (.6 + .8 * m.rnd.y);
      m.kind = .16;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float y = uv.y / kind;
      return vec4(1, 1, 1, exp(-y * y) * (1. - abs(uv.x)));
    }`,
  },
};
