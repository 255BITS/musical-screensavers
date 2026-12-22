// Title casts, see README.md.

// Someone who asked for less motion gets a finished title that only fades.
const calm = `
float calm() { return uEnter < 1. || uExit > 0. ? 1. : uTake.w; }`;

// Enamel, wax and light are purer than the average of a picture. rich() takes
// the grey out of a strand and keeps its hue. kin() also leans that hue
// towards the brightest (0) or the darkest (1) part of the picture behind, so
// a title never brings in a colour the scene does not have.
const rich = `
vec3 rich(vec4 c, float light) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  vec3 v = c.rgb / max(hi, .1);
  float grey = lo / max(hi, .1) * smoothstep(.04, .3, (hi - lo) / max(hi, .1)) * .7;
  return (v - grey) / max(1. - grey, .1) * light;
}
vec3 kin(vec4 c, float dark, float lean) {
  vec3 near_ = rich(vec4(mix(uLight, uBed, dark), 1.), 1.);
  return mix(rich(c, 1.), near_, lean);
}`;

// The field a little way off, without reading into the next letter's plate.
const nearby = `
vec4 nearby(vec2 o) {
  vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
  return field(clamp(vField + vec2(o.x, -o.y), box.xy + .02, box.xy + box.zw - .03));
}`;

// 1 on the letter's plate, falling to 0 before its border: a wide glow must
// not end in a straight line.
const inside = `
float inside() {
  vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
  vec2 rim = min(vField - box.xy, box.xy + box.zw - vField);
  return sat(min(rim.x, rim.y) * 12. - .3);
}`;

// For a particle that has to know the stroke it sits on: the way across the
// stroke (towards n = +1) and half the width of the stroke there.
const onStroke = `
vec4 inkAt(vec2 p, float i) {
  vec4 k = letter(i), box = texelFetch(uMarks, ivec2(int(i), 1), 0), rim = texelFetch(uMarks, ivec2(int(i), 2), 0);
  vec2 g = (p - vec2(k.x, k.z) - rim.xy) / box.zw;
  return texture(uInk, (box.xy + vec2(g.x, 1. - g.y) * box.zw) * 72. / vec2(textureSize(uInk, 0)));
}
vec3 across(vec2 p, float i) {
  const float e = .024;
  vec2 g = vec2(inkAt(p + vec2(e, 0), i).y - inkAt(p - vec2(e, 0), i).y,
                inkAt(p + vec2(0, e), i).y - inkAt(p - vec2(0, e), i).y) / (2. * e);
  float l = max(length(g), 2.);
  return vec3(g / l, 1. / l);
}`;

// Tall letters in two rows can reach the top of the screen. The distance, in
// ems, to move down so that they keep a margin there.
const clear = `
float clear(float tall) {
  vec2 top = place(vec2(.5 * uLine.x, (uLine.w > 1.5 ? .53 : 0.) + tall));
  return max(0., 24. - top.y) / uStage.w;
}`;

// The rope is slack while it is pulled through the word and when it is let go.
const slack = `
vec2 slack(vec2 p) {
  float loose = max(1. - ramp(.25, .96, uEnter), ramp(0., .75, uExit)) * (uLine.w > 1.5 ? .5 : 1.);
  float wave = p.x * 1.7 - 2.6 * uEnter + 3. * uExit;
  p.y += loose * (.3 * sin(wave) + .11 * sin(2.3 * wave + 1.)) + .06 * crest(p.x, .7);
  p.x += loose * .2 * cos(wave * 1.3 + p.y * 2.);
  p.y -= clear(.98);
  return p;
}
// The rope is busy in about four letters at a time, however long the word is:
// the rest is either finished or not there yet. busy() is that part of the line.
float busy() { return clamp(4. / max(uLine.y, 1.), .16, .7); }
// How much of letter i has rope in it.
float pulled(float s, float i, float len) {
  float n = max(uLine.y, 1.), w = busy();
  float a = (uEnter * (1.25 + w) - i / n) / w, b = (uExit * (1.3 + w) - i / n) / w;
  return smoothstep(0., .05, a * (len + .08) - s) * step(.001, a) * (1. - smoothstep(0., .05, b * (len + .08) - s) * step(.001, b));
}`;

export const sculpture = {
  // The knot ties one more knot: a single enameled rope is pulled
  // through the whole word and drawn tight, with a second color winding round it.
  trefoil: {
    face: 'wave',
    size: 1.72,
    hold: 1.6,
    press: 0.4,
    twist: 0.5,
    motes: 700,
    pose: clear + slack + 'void pose(inout Pose o) {}',
    warp: 'vec2 warp(vec2 p, Pose o) { return slack(p); }',
    lib: calm + rich + clear + slack + inside,
    under: `vec4 under(Ink i) {
      // The word lies over the knot, which has the same colours: the space
      // round it is darkened well past the rope.
      float q = pulled(i.s, i.i, i.len) * calm();
      float a = (.93 - .93 * ramp(.07, .3, -i.d)) * q * inside();
      return vec4(uBed * .07 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float swell = .034 + .026 * crest(i.p.x, .5);
      float n = clamp(i.n * .84, -1., 1.), up = sqrt(1. - n * n);
      float b = asin(n) / PI; // round the rope, -.5 to .5 on the side we see
      float run = i.s - .07 * uTime;
      // Pale enamel, with one broad ribbon of the second colour climbing round.
      float climb = cos(TAU * (run * 1.05 + b * .8 + i.i * .37));
      vec3 one = kin(strand(3., run * .16 + i.i * .13, .3), 0., .92), two = kin(strand(20., run * .16 - i.i * .11, -.3), 1., .93);
      one = mix(rich(vec4(one, 1.), 1.), vec3(1., .95, .88), .34);
      two = mix(two, vec3(1), .16 * (1. - lum(two)));
      vec3 col = mix(one, two, smoothstep(.42, .56, climb));
      vec3 normal = relief(i, 1.);
      float side = .5 + .5 * dot(normal, normalize(vec3(-.45, .8, .4)));
      float gloss = shine(normal, vec3(-.35, .85, .5), 40.);
      col *= .5 + .66 * side;
      // The wire: one turn for every turn of the ribbon, along its edge.
      float turn_ = fract(run * 1.05 + b * .8 + i.i * .37 + .5) - .5;
      float wire = abs(abs(turn_) - .5) / 1.05;
      float metal = 1. - smoothstep(.017, .017 + 1.5 * i.aa, wire);
      col *= 1. - .4 * exp(-wire * wire * 900.);
      col = mix(col, vec3(1., .74, .38) * (.4 + .8 * side) + .4 * gloss, metal);
      col += vec3(1., .97, .92) * gloss * (.42 + .6 * uFlash) + crest(i.p.x, .5) * one * .35;
      // Dark at the very edge, so a strand reads as lying over the next one.
      col *= mix(.25, 1., smoothstep(0., .02, i.d + swell));
      float a = solid(i, swell) * pulled(i.s, i.i, i.len) * calm();
      return vec4(col * a, a);
    }`,
    mote:
      onStroke +
      clear +
      slack +
      `
    void mote(inout Mote m) {
      // Gold dust shaken off the wire as the rope runs in, and as it runs out.
      vec3 a = across(m.home, m.i);
      float n = max(uLine.y, 1.), w = busy(), len = letter(m.i).w + .08;
      float t = (uExit > 0. ? uExit * (1.3 + w) : uEnter * (1.25 + w)) - m.i / n - w * m.s / len;
      float q = sat(t / .24), way = m.rnd.x < .5 ? -1. : 1.;
      m.p = slack(m.home) + a.xy * way * (.05 + .8 * q * m.rnd.y) + vec2(.12 * sin(9. * q + 40. * m.id), -.4 * q * q);
      m.color = vec4(mix(vec3(1., .8, .48), vec3(1., .96, .9), m.rnd.y), step(0., t) * (1. - q) * step(m.id, uExit > 0. ? .8 : .45));
      m.size = 2.6 + 2.4 * m.rnd.y;
    }`,
  },

  // Five pens on swinging arms write the same word at once. They start in a
  // wide figure and the swing dies away until all five agree.
  harmonograph: {
    face: 'ribbon',
    size: 2.15,
    hold: 1.6,
    press: 0.25,
    motes: 4000,
    lib:
      calm +
      rich +
      nearby +
      inside +
      `
    // Where pen v (-2..2) is, away from the line it should follow.
    vec2 sway(float v, float x) {
      float early = 1. - uEnter;
      float wide = .34 * early * early + .34 * uExit * uExit + .052 + .02 * uBass + .1 * crest(x, 1.1);
      float t = .55 * uTime + 5. * early - 5. * uExit + .22 * x;
      return wide * .5 * v * vec2(sin(2. * t + v * .5), cos(3. * t + v * .4));
    }
    // How far the nib of pen v has got past this point, in ems.
    float pen(float s, float v, Ink i, float q) {
      float n = max(uLine.y, 1.);
      return (q * 1.62 - .12 * (.25 * v + .5) - i.i / n) / .46 * (i.len + .1) - s;
    }
    vec3 neon(vec4 c) { return rich(vec4(rich(c, 1.), 1.), 1.); }`,
    under: `vec4 under(Ink i) {
      float on = smoothstep(0., .3, pen(i.s, 0., i, uEnter)) * (1. - ramp(.2, .9, uExit)) * calm();
      float a = .92 * min(1., 1.25 * halo(i, .14)) * on;
      vec3 glow = kin(strand(5. + 11. * i.at, i.s * .1, 0.), 0., .5) * halo(i, .1) * (.16 + .16 * uBass) * on;
      return vec4(uBed * .1 * a + glow, a) * inside();
    }`,
    body: `vec4 body(Ink i) {
      vec3 light = vec3(0);
      float solidly = 0.;
      for (int k = 0; k < 5; k++) {
        // The middle pen goes last and lies on top.
        float v = k == 4 ? 0. : k < 2 ? float(k) - 2. : float(k) - 1.;
        vec4 f = nearby(sway(v, i.p.x));
        float ahead = pen(f.z, v, i, uEnter), behind = pen(f.z, v, i, uExit);
        float on = smoothstep(0., .04, ahead) * (1. - smoothstep(0., .04, behind));
        bool main_ = k == 4;
        // A nib, not a brush: only the middle of a thick stroke is lit.
        float off = max(0., (main_ ? .008 : .012) - f.x);
        float line = exp(-off * off * (main_ ? 9000. : 12000.)), glow = (main_ ? .1 : .05) * exp(-off * 22.);
        vec3 c = neon(strand(5. * v + 12., f.z * .2 - .12 * uTime, 0.));
        c = mix(c, neon(vec4(mix(uLight, uBed, .25 * v + .5), 1.)), .3);
        // Ink still wet behind the nib, and slow lights that follow it.
        float wet = exp(-max(0., ahead) * 5.) * step(uEnter, .999) + exp(-max(0., -behind) * 9.) * step(.001, uExit) * (1. - uExit);
        float pulse = pow(.5 + .5 * cos(TAU * (.42 * (i.p.x + .3 * f.z) - .5 * uTime + .09 * v)), 18.);
        c = mix(c, vec3(1), sat((main_ ? .62 : 0.) + .3 * pulse + .5 * wet));
        float a = sat(line * (main_ ? 1. : .82)) * on;
        light = light * (1. - a) + c * a * (main_ ? .96 : .74 + .5 * pulse) + c * on * (glow * (.7 + uFlash) + .4 * wet * line);
        solidly = max(solidly, a);
      }
      return vec4(light, solidly) * calm() * (1. - ramp(.72, .97, uExit));
    }`,
    mote: `void mote(inout Mote m) {
      // The figure the pendulums were drawing before they were given a word.
      float in_ = ramp(0., 1., uEnter * 1.8 - .8 * m.at), out_ = ramp(0., 1., uExit * 1.7 - .7 * m.at);
      float away = max(1. - in_, out_);
      float a = m.id * TAU * 5.;
      float t = 1.1 * uEnter + .9 * uExit + .1 * uTime, damp = exp(-.75 * m.id);
      vec2 r = vec2(uLine.x * .52, .5 + .3 * uLine.w) * damp;
      vec2 fig = vec2(uLine.x * .5, .3) + r * vec2(sin(2. * a + t), sin(3.006 * a - .7 * t + .5));
      fig += .1 * damp * vec2(sin(5. * a + 2. * t), cos(5. * a));
      float laid = uExit > 0. ? 1. - ramp(.62, 1., uExit + .16 * m.id) : ramp(0., .05, uEnter * 3.4 - m.id);
      m.p = mix(m.home, fig, smoothstep(.0, .8, away));
      vec3 c = vivid(strand(mod(floor(m.id * 5.), 5.) * 5. + 2., m.id * 6., 0.), 1.);
      float nib = exp(-60. * abs(uEnter * 3.4 - m.id - .02)) * step(uExit, 0.);
      m.color = vec4(mix(c, vec3(1), .15 + .85 * nib), laid * smoothstep(0., .25, away) * (.55 + .45 * damp));
      m.size = 3.4 + 7. * nib;
    }`,
  },

  // Every letter is a flower: a pale silken heart with a fringe of petals cut
  // from the scene's own. They blow in along the spiral of the big bloom,
  // unfold round the letter, flutter on a beat and fall one by one.
  bloom: {
    face: 'swash',
    size: 1.75,
    tracking: 0.12,
    hold: 1.6,
    press: 0.45,
    twist: -0.4,
    motes: 2600,
    solidMotes: true,
    pose: clear + 'void pose(inout Pose o) { o.move.y = -clear(1.1); }',
    lib:
      calm +
      rich +
      `
    // The heart opens out of a thin line and closes into it again.
    float heart(Ink i) {
      return mix(-.16, .026, back(sat(uEnter * 2.1 - i.at - .1))) - .22 * ramp(.35, .95, uExit * 1.2 - .2 * i.at);
    }`,
    under: `vec4 under(Ink i) {
      float a = .92 * exp(-max(0., -i.d - .12) / .08) * ramp(.3, 1., uEnter * 1.6 - .6 * i.at) * (1. - ramp(.3, .8, uExit)) * calm();
      return vec4(uBed * .08 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      // Silk: fine ribs run along the stroke, the way they do in a petal.
      vec4 s = strand(9., i.s * .3 + i.i * .3, i.n * .8);
      vec3 col = mix(kin(s, 0., .4), vec3(1., .985, .95), .84) * 1.2;
      float beat = crest(i.p.x + .2 * i.p.y, .5);
      col *= .9 + .035 * cos(i.n * 9. + .6 * sin(i.s * 5.)) + .1 * (1. - i.n * i.n);
      vec3 normal = relief(i, .55);
      col *= .84 + .2 * normal.y + .1 * uBass;
      col += .3 * shine(normal, vec3(-.3, .8, .7), 24.) + .3 * beat;
      float a = solid(i, heart(i)) * calm();
      return vec4(col * a, a);
    }`,
    // kind: which strand it is cut from, and how far it has unfolded.
    sprite:
      rich +
      `
    vec4 sprite(vec2 uv, float kind) {
      float row = floor(kind), t = uv.y * .5 + .5;
      float w = .62 * pow(max(0., sin(PI * pow(t, .72))), .74) * fract(kind);
      float x = uv.x / max(w, .01), edge = w - abs(uv.x);
      float vein = exp(-uv.x * uv.x * 420.);
      vec4 c = strand(row, .1 + t * .8, x * .8);
      float dark = mod(row, 2.);
      // The picture behind averages to brown. The petals take the pink and the
      // shadow of the scene and vary a little with the strand.
      vec3 dye = mix(rich(vec4(mix(uFlare, uBed, dark), 1.), 1.), rich(c, 1.), .22);
      dye = rich(vec4(dye, 1.), 1.);
      vec3 col = dye * mix(1.05, .85, dark) * (.24 + .86 * t) * (.92 + .1 * cos(20. * x));
      // The bright rim and vein that every petal of the flower has.
      vec3 rim = mix(rich(strand(24., .4 + .1 * row, .3), 1.), vec3(1., .93, .84), .35);
      col = mix(col, rim * (.55 + .55 * t), max(.9 * ramp(.12, .05, edge), .6 * vein * t));
      return vec4(col, smoothstep(0., .05, edge));
    }`,
    mote:
      onStroke +
      clear +
      `
    void mote(inout Mote m) {
      vec3 a = across(m.home, m.i);
      float side = m.n < 0. ? -1. : 1.;
      vec2 out_ = a.xy * side, along = vec2(-a.y, a.x);
      vec2 rim = m.home + out_ * (1. - abs(m.n)) * a.z;
      float beat = crest(m.home.x, .5);
      float lean = (m.rnd.x - .5) * 1.1 + .12 * sin(1.3 * uTime + 30. * m.id) + .35 * beat * side;
      vec2 dir = normalize(out_ + along * lean);
      float size = .066 + .036 * m.rnd.y;
      // Petals need air: none grow where the next stroke is in the way.
      float air = step(inkAt(rim + dir * size * 2., m.i).x, -size * 1.35) * step(.2, abs(m.n));
      vec2 seat = rim + dir * size * (.96 + .16 * beat);

      float t = sat((uEnter * 1.95 - m.at - .28 * m.rnd.x) / .62), in_ = ease(t);
      float fall = max(0., uExit * 1.3 - .3 * m.at - .55 * m.rnd.y);
      float w = floor(m.id * 233.) * 2.39996 + 3.6 * in_, r = (1. - in_) * (.7 + 2. * m.rnd.y);
      m.p = seat + r * vec2(cos(w), .62 * sin(w)) + vec2(0, .3 * sin(PI * in_) * (1. - in_));
      m.p += vec2(.5 * fall + .3 * sin(8. * fall + 40. * m.id) * min(1., 3. * fall), -1.7 * fall * fall + .16 * sin(6. * fall) - clear(1.1));
      float seen = air * ramp(0., .18, t) * (1. - ramp(.3, .62, fall)) * (uEnter < 1. || uExit > 0. ? 1. : uTake.w);
      m.color = vec4(vec3(.85 + .3 * m.rnd.x + .5 * beat), seen);
      m.angle = atan(dir.y, dir.x) - PI * .5 + (1. - in_) * (5. * m.rnd.x - 2.5) + 5. * fall * (m.rnd.x - .5);
      float open = mix(.3 + .5 * abs(cos(9. * t + 30. * m.id)), .96, in_) * (1. - .7 * min(1., 4. * fall) * abs(sin(7. * fall + 30. * m.id)));
      m.kind = floor(m.rnd.y * 7.) * 3. + 1. + open;
      m.size = 2. * size * uStage.w / max(.7, uStage.y / 720.);
    }`,
  },

  // Balls of warm wax rise, stretch into letters, and never quite set: they
  // let go of a drop now and then and melt back into balls.
  lava: {
    face: 'display',
    size: 1.6,
    hold: 1.7,
    press: 0.6,
    motes: 260,
    pose: `void pose(inout Pose o) {
      float q = sat((uEnter * 1.5 - .5 * hash(o.i + 3.)) / 1.);
      float e = sat((uExit * 1.4 - .4 * hash(o.i + 8.)) / 1.);
      float drift = 1. - ramp(0., .85, q);
      o.move.y = -1.5 * drift * drift + 1.7 * e * e + .025 * sin(uTime * 1.1 + o.i * 1.9);
      o.move.x = .16 * sin(4. * drift + o.i * 2.) * drift;
      // A rising ball is tall, a landing one is wide.
      float squash = sin(PI * sat((q - .55) / .45) * 2.) * .14 * (1. - q);
      o.size = vec2(1. + squash, 1. - squash) * (1. + .05 * crest(o.mark.x, .6)) * (1. - ramp(.55, 1., e)) * ramp(0., .12, q);
      o.pivot = vec2(0, .3);
    }`,
    lib:
      calm +
      rich +
      nearby +
      inside +
      `
    float blend(float a, float b, float k) {
      float h = max(k - abs(a - b), 0.) / k;
      return max(a, b) + h * h * k * .25;
    }
    // How deep a point is in the wax, + inside. o moves away from the pixel.
    float wax(vec2 o) {
      float i = vLetter;
      vec2 q = vLocal + o;
      float ink = nearby(o).x;
      float in_ = sat((uEnter * 1.5 - .5 * hash(i + 3.)) / 1.), out_ = sat((uExit * 1.4 - .4 * hash(i + 8.)) / 1.);
      float set = ramp(.5, .98, in_) * (1. - ramp(.0, .55, out_));
      vec2 c = q - vec2(0, .3);
      float ball = .34 - length(c * vec2(1.04 + .06 * sin(2. * uTime + i), .96 - .06 * sin(2. * uTime + i)));
      float d = mix(ball, ink + .012 + .012 * uBass, set) + .05 * set * (1. - set);
      // One drop at a time leaves the letter: from some it falls, from others
      // it rises, with a neck that thins until it lets go.
      float turn_ = uTime * .16 + hash(i + 1.) * 3., life = fract(turn_), way = hash(i + floor(turn_) * 7.);
      vec2 at = vec2((hash(i * 3. + floor(turn_)) - .5) * .5 * letter(i).y, way < .5 ? mix(.25, -.42, life) : mix(.4, 1.12, life));
      float r = .062 * sin(PI * pow(life, 1.4)) * set;
      return blend(d, r * 1.25 - length(q - at) - .02 * (1. - set), .13 * set + .001);
    }`,
    under: `vec4 under(Ink i) {
      float d = wax(vec2(0));
      float a = .86 * exp(-max(0., -d - .03) / .1) * calm();
      vec3 warm = mix(rich(strand(2., i.p.x * .2, .3), 1.), vec3(.5, .3, 1.), .8) * exp(-max(0., -d) / .16) * (.13 + .22 * uBass);
      return vec4(uBed * .2 * a + warm * calm(), a) * inside();
    }`,
    body: `vec4 body(Ink i) {
      const float e = .028;
      float d = wax(vec2(0));
      vec2 g = vec2(wax(vec2(e, 0)) - wax(vec2(-e, 0)), wax(vec2(0, e)) - wax(vec2(0, -e))) / (2. * e);
      float x = 1. - sat(d / .13);
      vec3 n = normalize(vec3(-g * x / sqrt(max(.06, 1. - x * x)), 1.));
      // The marbling of the big blobs: bands that follow the curve of the
      // surface and creep upwards.
      vec2 p = i.p + vec2(.6 * i.i, 0);
      float fold = .42 * n.y + .2 * n.x + .75 * noise(p * vec2(1.3, 1.9) - vec2(0, .24 * uTime)) + .16 * noise(p * 4.2 + .13 * uTime);
      float turn_ = 2.7 * fold - .09 * uTime + .2 * uBass, band = .5 + .5 * cos(TAU * turn_);
      vec3 one = kin(strand(2., .1 * i.p.x + .03 * uTime, .2), 0., .5), two = kin(strand(17., .1 * i.p.x - .03 * uTime, -.2), 1., .5);
      // Lit from below, like the lamp: the wax of the word glows by itself.
      one = mix(one, vec3(1., .95, .8), .86);
      // Orange wax would sink into the orange lamp. This is the liquid's own violet.
      two = mix(two, vec3(.56, .34, 1.), .9) * 1.1;
      vec3 col = mix(two * .85, one, smoothstep(.12, .42, band));
      // Every band has a pale lip where one colour runs under the other.
      float seam = exp(-squared((band - .27) * 9.));
      col = mix(col, mix(one, vec3(1), .55), .6 * seam);
      col *= .62 + .5 * sat(.55 + .55 * n.y - .25 * n.x) + .3 * uBass * (1. - x);
      // Glass-smooth: a pale rim, a long lamp and one hard spot.
      col = mix(col, mix(two, vec3(.9, .93, 1.), .62), .75 * pow(x, 3.));
      col += vec3(.9, .94, 1.) * .5 * exp(-squared((n.y - .6) * 7.)) * sat(1. - 2. * abs(n.x + .1));
      col += shine(n, vec3(.36, .55, .7), 110.) * (1. + uFlash);
      float a = sat(d / i.aa + .5) * calm();
      return vec4(col * a, a);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      return vec4(1, 1, 1, .8 * exp(-90. * (r - .7) * (r - .7)) + .4 * exp(-4. * r * r) * step(r, 1.));
    }`,
    mote: `void mote(inout Mote m) {
      // The oil round the letters is full of small bubbles on their way up.
      float life = fract(uTime * (.1 + .08 * m.rnd.x) + m.id * 7.);
      float on = ramp(.3, 1., uEnter) * (1. - ramp(.2, .8, uExit));
      m.p = m.home + vec2(.12 * sin(5. * life + 40. * m.id), mix(-.35, 1., life));
      m.color = vec4(vivid(strand(6. + 11. * step(.5, m.rnd.y), life, .2), 1.), .8 * on * sin(PI * life));
      m.size = 3. + 6. * m.rnd.y * m.rnd.y;
    }`,
  },

  // Letters blown from soap film. Each is a loose bubble that draws tight,
  // wobbles, drains, and pops from one point.
  opal: {
    face: 'round',
    size: 1.62,
    tracking: 0.1,
    hold: 1.6,
    press: 0.5,
    motes: 1500,
    pose: `void pose(inout Pose o) {
      float q = sat((uEnter * 1.7 - .7 * hash(o.i * 1.3 + 2.)) / 1.);
      float up = 1. - ease(q);
      o.move = vec2(.22 * sin(5. * up + o.i) * up, -.75 * up * up);
      o.move += .022 * vec2(sin(.8 * uTime + o.i * 2.1), 1.5 * cos(.66 * uTime + o.i * 1.3));
      // Surface tension: it overshoots in one direction, then the other.
      float ring = .16 * sin(22. * q) * exp(-3.2 * q) + .035 * crest(o.mark.x, .5) * sin(20. * uTime);
      o.size = vec2(1. + ring, 1. - ring) * mix(.3, 1., back(q));
      o.alpha = ramp(0., .1, q);
      o.pivot = vec2(0, .33);
    }`,
    lib:
      calm +
      nearby +
      inside +
      `
    vec3 filmTint(float t) {
      vec3 v = .5 + .5 * cos(TAU * (vec3(1., 1.197, 1.422) * t + vec3(0., .16, .27)));
      return v * v;
    }
    // The hole that opens in a letter: distance to its lip, + where film is left.
    float lip(Ink i) {
      float t = uExit * 1.25 - .06 - hash(i.i * 2.7 + 5.) * .92;
      vec2 at = (hash2(i.i + 11.) - vec2(.5, .1)) * vec2(.6 * letter(i.i).y, .7);
      return length(i.q - at) - max(0., t) * 9. * (1. + .2 * sin(9. * atan(i.q.y - at.y, i.q.x - at.x))) + step(t, 0.);
    }
    float loose(Ink i) {
      float q = sat((uEnter * 1.7 - .7 * hash(i.i * 1.3 + 2.)) / 1.);
      return mix(.27, .058, back(ramp(.25, .95, q)));
    }`,
    under: `vec4 under(Ink i) {
      // The word floats in front of bubbles as bright as itself.
      float a = .9 * exp(-max(0., -i.d - loose(i) - .02) / .1) * step(0., lip(i)) * calm() * inside();
      return vec4(uBed * .08 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float fat = loose(i), d = i.d + fat;
      float left = lip(i);
      // A round bubble in cross-section, whatever the letter.
      float x = 1. - sat(d / (.08 + .5 * fat));
      const float e = .02;
      vec2 g = vec2(nearby(vec2(e, 0)).x - nearby(vec2(-e, 0)).x, nearby(vec2(0, e)).x - nearby(vec2(0, -e)).x) / (2. * e);
      vec3 n = normalize(vec3(-g * x / sqrt(max(.05, 1. - x * x)), 1.));
      // Film runs down: thin and dark at the top, thick bands at the foot.
      vec2 swirl = vec2(noise(i.p * 2.6 + .3 * uTime), noise(i.p * 2.4 - .26 * uTime + 7.)) - .5;
      float thick = 1.5 - .75 * i.p.y + 1.3 * swirl.x + .8 * noise(i.p * 5. + 3. * swirl) + .5 * x + .1 * uTime + .5 * crest(i.p.x, .5);
      vec4 s = strand(mod(i.i * 3. + 2., 32.), .45 * thick, 1.6 * swirl.y);
      vec3 rainbow = filmTint(thick);
      vec3 col = mix(vivid(s, .7) * (.35 + .75 * lum(rainbow)), rainbow, .5);
      // Milk in the film: the colours swim on it, and the word stays one shape.
      col = mix(col, vec3(.86, .95, 1.), .34);
      float edge = exp(-squared((d - .014) / .014));
      float skin = .84 + .16 * x;
      col = col * (.8 + .7 * x);
      col += (.35 + .65 * rainbow) * edge * 1.15;
      // Two windows and a lamp reflected in it.
      float strip = exp(-squared((n.y - .66) * 7.)) * smoothstep(-.75, -.4, n.x) * (1. - smoothstep(.1, .5, n.x));
      float low = exp(-squared((n.y + .72) * 9.)) * .4;
      float spark = shine(n, vec3(.5, .6, .5), 70.);
      col += vec3(1., .99, .97) * (.85 * strip + low + spark);
      float a = sat(d / i.aa + .5);
      // The lip of the hole gathers the film into a bright bead.
      float bead = exp(-abs(left) * 30.) * step(.001, uExit);
      col += bead * vec3(1.2);
      a *= smoothstep(-.02, .0, left) * calm();
      float cover = sat(skin + edge + .7 * strip + low + spark + bead);
      return vec4(col * cover * a, cover * a);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      // kind 0 is a small bubble, 1 a drop of burst film.
      float ring = exp(-120. * (r - .78) * (r - .78)) + .8 * exp(-40. * dot(uv - vec2(-.28, .34), uv - vec2(-.28, .34))) + .12 * step(r, .8);
      return vec4(1, 1, 1, mix(ring, exp(-5. * r * r), kind) * step(r, 1.));
    }`,
    mote: `void mote(inout Mote m) {
      float t = uExit * 1.25 - .06 - hash(m.i * 2.7 + 5.) * .92;
      vec2 from = vec2(letter(m.i).x, letter(m.i).z) + (hash2(m.i + 11.) - vec2(.5, .1)) * vec2(.6 * letter(m.i).y, .7);
      float gone = max(0., t - length(m.home - from) / 9.);
      if (m.id < .12) {
        // Foam that clings to the letters and slips upwards.
        float life = fract(uTime * (.07 + .06 * m.rnd.x) + m.id * 31.);
        m.p = m.home + vec2(.1 * sin(7. * life + 50. * m.id), mix(-.1, .75, life));
        float on = ramp(.4, 1., uEnter) * (1. - ramp(0., .5, uExit));
        m.color = vec4(.35 + .65 * vivid(strand(m.i * 3., life, .2), 1.), on * sin(PI * life));
        m.size = 5. + 11. * m.rnd.y * m.rnd.y;
      } else {
        // Drops thrown off as a letter bursts.
        vec2 v = normalize(m.home - from + .001) * (.7 + 2.2 * m.rnd.x) + (m.rnd - .5);
        float air = 1. - exp(-7. * gone);
        m.p = m.home + .3 * v * air - vec2(0, 2.2 * gone * gone);
        m.kind = 1.;
        m.color = vec4(.4 + .6 * vivid(strand(m.i * 3. + 2., m.s, m.n), 1.), step(.0001, gone) * (1. - ramp(.1, .36, gone)));
        m.size = 2.2 + 3. * m.rnd.y * m.rnd.y;
      }
    }`,
  },

  // The word is the hollow a stone grew round. Bands close in on it from the
  // outside, a gold line seals it, and a comb drags it all away.
  agate: {
    face: 'stone',
    size: 1.75,
    tracking: 0.09,
    hold: 1.7,
    press: 0.3,
    twist: 0.3,
    motes: 700,
    lib:
      calm +
      rich +
      nearby +
      `
    // The marbler's comb: neighbouring teeth pull opposite ways.
    vec2 comb(vec2 p) {
      float q = ramp(0., 1., uExit * 1.35 - .35 * p.x / max(uLine.x, .1));
      float tooth = cos(p.x * 21.), cut = sin(p.x * 21.);
      return vec2(.05 * q * cut * cos(p.y * 9.), .27 * q * tooth / (1. + .7 * cut * cut));
    }
    // Letter j as seen from anywhere on the line.
    float from(vec2 p, float j) {
      if (j < 0. || j >= uLine.y) return -.6;
      vec4 k = letter(j), box = texelFetch(uMarks, ivec2(int(j), 1), 0), rim = texelFetch(uMarks, ivec2(int(j), 2), 0);
      vec2 g = (p - vec2(k.x, k.z) - rim.xy) / box.zw;
      // Right at its border a plate is blended with the next one on the sheet.
      vec2 hem = .03 / box.zw;
      if (min(g.x - hem.x, g.y - hem.y) < 0. || max(g.x + hem.x, g.y + hem.y) > 1.) return -.6;
      return field(box.xy + vec2(g.x, 1. - g.y) * box.zw).x;
    }
    float meld(float a, float b) {
      float h = max(.16 - abs(a - b), 0.);
      return max(a, b) + h * h * 1.56;
    }`,
    under: `vec4 under(Ink i) {
      // Growth rings run round the word, not round each letter: a pixel asks
      // the neighbours too, so every plate paints the same stone.
      vec2 p = i.p + comb(i.p);
      float raw = meld(from(p, vLetter), meld(from(p, vLetter - 1.), from(p, vLetter + 1.)));
      float far = sat(-raw * 3.6);
      // The rings are followed faithfully near the word and wander off with
      // the current further out.
      vec2 drift = vec2(noise(i.p * 1.5 + .06 * uTime), noise(i.p * 1.6 - .05 * uTime + 5.)) - .5;
      float d = raw + (.26 * drift.x + .1 * (noise(i.p * 4.6 + 2. * drift) - .5)) * far;
      float front = mix(-.4, .14, ramp(0., .8, uEnter * 1.25 - .25 * i.at)); // growth runs inwards
      float grown = smoothstep(.0, .015, front - raw);
      float reach = .3 * (1. - ramp(.1, .82, uExit));
      float a = ramp(reach + .02, reach - .09, -d) * grown;
      // Rings are wide in one place and crowd in another.
      float ring = -d * 23. + 1.6 * drift.y - .2 * uTime + .5 * uBass;
      float band = floor(ring), f = fract(ring), key = hash(band * 1.37 + 4.);
      vec4 s = strand(mod(band * 7., 32.), i.p.x * .16 + band * .37, 1.6 * f - .8);
      // The average of a marbled sheet is olive. Take the grey out twice and
      // each ring shows one of the inks the sheet was made with.
      float pot = floor(4. * hash(band + 9.));
      vec3 ink = rich(vec4(pot < 2. ? s.rgb : pot < 3. ? uLight : uBed, 1.), 1.);
      ink = rich(vec4(ink, 1.), 1.);
      vec3 col = mix(vivid(s, .8), ink * mix(.75, 1.15, s.a), .75) * mix(.14, .95, key);
      col *= .55 + .45 * smoothstep(0., .4, f) + .3 * pow(.5 + .5 * cos(TAU * 4. * f), 6.);
      // Now and then a line of gold, brighter as a beat goes by.
      float gold = step(.58, hash(band * 1.3)) * (1. - smoothstep(.05, .05 + 34. * i.aa, abs(f - .5)));
      col = mix(col, vec3(1., .72, .33) * (.8 + .9 * crest(i.p.x, .7)), gold);
      // Darkest right against the letter, so the word stands clear.
      float moat = exp(-squared(max(0., -raw) / .06)) * (1. - ramp(0., .5, uExit));
      col = mix(col, uBed * .06, .94 * moat);
      a *= calm();
      return vec4(col * a, a);
    }`,
    body: `vec4 body(Ink i) {
      vec2 o = comb(i.p);
      float d = nearby(o).x;
      float front = mix(-.42, .12, ramp(0., .8, uEnter * 1.25 - .25 * i.at));
      float thin = .1 * ramp(.2, 1., uExit * 1.2 - .2 * i.at);
      // Milk quartz, banded as finely as the stone round it.
      float ring = d * 46. + .5 * noise(i.p * 5.) - .3 * uTime * .5;
      float line = .5 + .5 * cos(TAU * ring);
      vec4 s = strand(mod(floor(ring) * 5. + 3., 32.), i.p.x * .3 + .03 * uTime, 2. * fract(ring) - 1.);
      vec3 col = mix(vec3(1., .95, .86), vivid(s, 1.), .2 + .22 * line);
      float sugar = noise(i.p * 60.);
      vec3 normal = relief(i, .55);
      float polish = pow(.5 + .5 * cos(1.3 * i.p.x - .8 * i.p.y - .8 * uTime), 18.);
      col *= .92 + .16 * normal.y + .1 * sugar;
      col += .35 * polish + .5 * crest(i.p.x, .5);
      float rim = 1. - smoothstep(.012, .012 + 2. * i.aa, d);
      col = mix(col, vec3(1., .74, .34) * (.75 + .5 * normal.y + polish), rim);
      float a = sat((d - thin) / i.aa + .5) * smoothstep(0., .02, front - d) * calm();
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // Gold leaf shaken over the bath, dragged off by the comb.
      float in_ = uEnter * 1.3 - .3 * m.rnd.x, e = uExit * 1.3 - .3 * m.at;
      vec2 v = m.rnd - .5;
      float up = floor(m.home.x * 21. / PI + .5);
      m.p = m.home + v * vec2(.5, .8) + vec2(0, .5 * e * e * (mod(up, 2.) < .5 ? 1. : -1.)) * step(0., e);
      float on = ramp(0., .3, in_) * (1. - ramp(.4, 1., e));
      float glint = pow(.5 + .5 * sin(uTime * (1. + 2. * m.rnd.y) + 60. * m.id), 10.);
      m.color = vec4(1., .78, .4, on * (.12 + .88 * glint) * step(m.id, .5));
      m.size = 1.6 + 2. * glint;
    }`,
  },
};
