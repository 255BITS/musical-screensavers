// Rhythm that several shaders of one cast share. Letters and loose particles
// are separate programs, so each of them gets its own copy.

// keys: a chord rolled from the left. 0 when the hammer meets letter i.
const chord = `
    float since(float i) {
      return (uEnter - .06 - .6 * (i + .7 * hash(i * 3.1)) / max(uLine.y, 1.)) / .32;
    }
    float gone(float at) { return sat(uExit * 1.35 - .35 * at); }`;

// pendulum: every letter hangs on threads of its own length. They are let go
// together, drift out of step into a wave, and swing towards the viewer.
const swing = `
    float sway(float i, float lag) {
      float t = max(0., uAge - .28 - lag);
      float pitch = 3.55 - .9 * i / max(uLine.y - 1., 1.);
      return (.19 + .05 * uBass + .95 * exp(-1.2 * t)) * cos(pitch * t);
    }
    float freed(float at) { return sat(uExit * 1.6 - .6 * at); }
    vec2 carried(vec2 q, float a, float e) {
      float s = sin(a), c = cos(a);
      q = vec2(0, .36) + (q - vec2(0, .36)) * (1. + .42 * s + .8 * e) * vec2(1, .84 + .16 * c);
      return q + 1.35 * vec2(-.36 * s, 1. - c - .24 * s) + vec2(-.9, .8) * e - vec2(0, 2.1 * e * e);
    }`;

// turntable: the words are cut by the needle at the right end of the line and
// ride round with the record. A hard beat scratches them.
const platter = `
    float spin() {
      float q = 1. - sat(uEnter * 1.04), e = uExit;
      float scratch = uWave.y * .34 * sin(uWave.x * TAU * 1.5) * (1. - uWave.x) * (1. - uWave.x);
      return (uLine.x + .5) * (q * q * (1.6 - .6 * q) - e * e * (1.5 - .5 * e)) + scratch;
    }`;

// metropolis: a starter that stutters, and one tired tube.
const mains = `
    float live(float i) {
      // However long the title is, every tube burns before it is held.
      float t = uAge - .25 - min(.11, 1.15 / uLine.y) * mod(i * 5., uLine.y);
      float strike = step(0., t) * (t > .55 ? 1. : step(.45, hash(floor(t * 23.) + i * 9.)));
      float lazy = step(.86, hash(i + floor(uWave.z)));
      float sag = lazy * step(.72, noise(vec2(uTime * 5., i * 3.))) * (1. - uFlash);
      float off = step(hash(i * 3.7) * .8 + .1, uExit);
      return strike * (1. - .5 * sag) * (1. - off);
    }`;

// pendulum: one clear colour a letter, as every bob has one. Strands are
// patterned, so take their middle and deepen it.
const enamel = `
    vec3 coat(float i) {
      float k = i * 3. + 1.;
      vec3 c = (strand(k, .2, 0.).rgb + strand(k, .5, .3).rgb + strand(k, .8, -.3).rgb) / 3.;
      c /= max(.08, max(c.r, max(c.g, c.b)));
      float lo = min(c.r, min(c.g, c.b));
      lo *= .6 * smoothstep(.08, .3, 1. - lo);
      return pow(max(vec3(0), (c - lo) / (1. - lo)), vec3(1.6)) * .96 + .02;
    }`;
const bell = `
    float bell(float x) { return exp(-x * x); }`;

// The field a little way off, y up, without reading into the next letter's
// plate or past the last one, where nothing was ever written.
// inside() is 1 on the plate and falls to 0 before its border.
const plate = `
    vec4 nearby(vec2 o) {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      return field(clamp(vField + vec2(o.x, -o.y), box.xy + .02, box.xy + box.zw - .03));
    }
    float inside() {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      vec2 rim = min(vField - box.xy, box.xy + box.zw - vField);
      return smoothstep(.02, .2, min(rim.x, rim.y));
    }
    // Which way the edge lies: the slope of the distance to it.
    vec2 slope(float e) {
      return vec2(nearby(vec2(e, 0)).x - nearby(vec2(-e, 0)).x, nearby(vec2(0, e)).x - nearby(vec2(0, -e)).x) / (2. * e);
    }`;

// marbles: every letter has one deep colour, and its marbles are pale with it.
const pearl = `
    vec3 dyed(float i) {
      vec3 c = strand(i * 5. + 3., .4, 0.).rgb;
      float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      vec3 v = (c - .75 * lo) / max(hi - .75 * lo, .05);
      return mix(uTone, v, smoothstep(.06, .24, (hi - lo) / max(hi, .1)));
    }`;

// metropolis: a tube burns in one pure colour. Take the grey out of a strand,
// and give a strand without a colour the second colour of the scene.
const gas = `
    vec3 gas(float i) {
      vec3 c = strand(i * 3., .4, 0.).rgb;
      float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      vec3 v = (c - .8 * lo) / max(hi - .8 * lo, .05);
      v = mix(uFlare, v, smoothstep(.06, .24, (hi - lo) / max(hi, .1)));
      return mix(v, vec3(1), .3 * (1. - lum(v)));
    }`;

export const kinetic = {
  // The inside of a piano. Each letter is a little brass frame strung with
  // wire. A felt hammer jumps up at it, and the ringing wires settle into the
  // letter. At the end the frame fades and only the strings ring on.
  keys: {
    face: 'deco',
    size: 1.58,
    tracking: 0.02,
    perch: 1.2,
    hold: 1.7,
    press: 0.3,
    motes: 1100,
    pose: `${chord}
    void pose(inout Pose o) {
      float a = since(o.i);
      o.move.y = step(0., a) * .13 * exp(-3.4 * a) * cos(7. * a) + .05 * crest(o.mark.x, .5);
    }`,
    lib: `${chord}
    float ringing(Ink i) {
      float a = since(i.i);
      return step(0., a) * exp(-2.2 * a) + .9 * crest(i.p.x, .5) + .1 * uBass + .9 * ramp(0., .6, gone(i.at));
    }
    float box(vec2 p, vec2 b, float r) { p = abs(p) - b + r; return min(max(p.x, p.y), 0.) + length(max(p, 0.)) - r; }`,
    under: `vec4 under(Ink i) {
      float a = since(i.i), e = gone(i.at);
      float form = ramp(0., .8, a) * (1. - ramp(.15, .7, e));
      vec3 tint = vivid(strand(i.i * 5. + 2., .3, 0.), 1.);
      float shade = .94 * halo(i, .15) * form;
      vec3 glow = tint * ringing(i) * .42 * halo(i, .13) * step(0., a) * (1. - ramp(.5, 1., e));
      vec4 c = vec4(uBed * .06 * shade + glow, shade);
      // The hammer: a felt head on its shank, thrown and caught again.
      float up = a < 0. ? pow(sat(1. + a / .5), 3.) : exp(-4.5 * a);
      up = max(up, .8 * crest(i.p.x, .4));
      float there = ramp(0., .12, uEnter) * (1. - ramp(.5, .9, uExit));
      vec2 q = i.q - vec2(0, -.34 + .235 * up);
      float head = sat(-box(q, vec2(.1, .078), .035) / i.aa + .5);
      float shank = sat((.016 - abs(q.x)) / i.aa + .5) * step(q.y, 0.) * step(-.2, q.y);
      vec3 felt = mix(vec3(.93, .87, .76), tint, .3 + .5 * up) * (.62 + 3.4 * (q.y + .06));
      felt = mix(felt, uTone * uTone * .55, step(q.y, -.028));
      c = mix(c, vec4(uTone * uTone * .4, 1.), shank * there);
      return mix(c, vec4(felt, 1.), head * there);
    }`,
    body: `vec4 body(Ink i) {
      float a = since(i.i), e = gone(i.at);
      if (a < 0.) return vec4(0);
      float r = ringing(i), loud = min(r, 1.);
      float form = ramp(.1, .85, a) * (1. - ramp(.05, .55, e));
      float wires = ramp(0., .06, a) * (1. - ramp(.5, 1., e));
      // Wires run up the letter like the strings below it and swing in the
      // middle. Too fine for the screen, they melt into an even shimmer.
      const float gap = .074;
      float swing = loud * .055 * sin(PI * (i.q.y * 1.2 + .1)) * sin(uTime * 39. + i.p.x * 11.);
      float f = fract((i.p.x + swing) / gap) - .5;
      float wire = mix(.62, exp(-f * f * mix(26., 14., loud)), sat(2. - 5. * i.aa / gap));
      wire *= .86 + .14 * sin(i.q.y * 210.) * sat(1.5 - i.aa * 110.);
      vec4 c = strand(i.i * 5. + 2., i.q.y * .8 + .1 * uTime, f * 1.4);
      vec3 tint = vivid(c, 1.);
      float light = 1.05 + .2 * sin(i.q.y * 2.6 - uTime * .8 + i.p.x * .5) + .35 * loud;
      vec3 steel = mix(vec3(1., .97, .9), tint, .2 + .4 * loud) * light * 1.2;
      vec3 bed = mix(tint, vec3(1., .95, .84), .4) * (.76 + .15 * loud);
      float ink = solid(i, 0.);
      vec4 col = vec4(bed, 1.) * ink * form;
      float w = wire * wires * solid(i, .05 * loud);
      col = mix(col, vec4(steel, 1.), w);
      // The brass frame.
      vec3 n = relief(i, 0.), l = lamp(i);
      vec3 brass = uTone * mix(vec3(1.), uTone, 1.2) * (.62 + .75 * max(0., dot(n, l))) + shine(n, l, 24.) * .8;
      float rim = (1. - ramp(.017, .032, i.d)) * ink * form;
      return mix(col, vec4(brass * (1. + .4 * loud), 1.), rim);
    }`,
    mote: `${chord}
    void mote(inout Mote m) {
      // Notes rise off the strings, straight up.
      float e = gone(m.at);
      float t = e > 0. ? e * 1.3 : since(m.i) * .62;
      t -= .22 * m.rnd.x;
      float life = t / (.5 + .7 * m.rnd.y);
      float on = step(0., life) * step(life, 1.);
      float lift = on > 0. ? life : 0.;
      float c = crest(m.home.x, .5) * step(m.id, .5);
      m.p = m.home + vec2(.05 * sin(m.id * 91. + 4. * lift), (.2 + 1.1 * m.rnd.y) * lift + .55 * c * m.rnd.x);
      vec3 tint = vivid(strand(m.i * 5. + 2., m.rnd.x, m.n), 1.);
      m.color = vec4(mix(tint, vec3(1), .25), max(on * (1. - life) * step(0., life), c * .9));
      m.size = 7. - 3. * lift;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) { return vec4(1, 1, 1, exp(-20. * uv.x * uv.x - 3. * uv.y * uv.y)); }`,
  },
  // Enamelled weights with a white band, like the bobs. They hang under the
  // beam on two threads each, drawn back and released as a pendulum wave.
  pendulum: {
    face: 'inline',
    size: 1.2,
    tracking: 0.07,
    perch: 0.95,
    hold: 1.75,
    press: 0.35,
    motes: 2600,
    pose: `${swing}
    void pose(inout Pose o) { o.alpha = ramp(0., .22, uAge - .02 * o.i) * (1. - ramp(.62, .98, freed(o.at))); }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      vec2 at = vec2(o.mark.x, o.mark.z);
      return at + carried(p - at, sway(o.i, 0.) + .3 * crest(o.mark.x, .7), freed(o.at));
    }`,
    lib: enamel,
    under: `vec4 under(Ink i) {
      vec3 hue = coat(i.i);
      float a = .74 * halo(i, .1);
      return vec4(uBed * .15 * a + hue * .3 * halo(i, .16) * (.6 + .7 * uBass), a);
    }`,
    body: `vec4 body(Ink i) {
      vec3 enamel = coat(i.i);
      // One curved glass over the whole letter, with a soft edge.
      vec3 edge = relief(i, 0.);
      vec3 n = normalize(vec3((i.q.x) * 1.3, (i.q.y - .36) * 1.7, 1.) + vec3(edge.xy * .7, 0.));
      vec3 l = lamp(i);
      vec3 col = enamel * (.42 + .72 * max(0., dot(n, normalize(l + vec3(-.2, .7, .3)))));
      // The two studio lights that every bob carries.
      vec2 r = n.xy - vec2(-.3, .42);
      float window = ramp(.2, .12, abs(r.x)) * ramp(.13, .06, abs(r.y - .35 * r.x));
      float strip = ramp(.05, .0, abs(n.x - .38)) * ramp(.42, .2, abs(n.y - .05));
      col += vec3(1, .97, .93) * (.62 * window + .3 * strip + .5 * shine(edge, l, 30.));
      col *= 1. + .35 * uFlash;
      // The white band runs through the groove and round the edge.
      float whole = solid(i, .021), ink = solid(i, 0.);
      vec3 band = mix(vec3(1), enamel, .16) * (.88 + .3 * crest(i.p.x, .6));
      return vec4(mix(band, col, ink), 1.) * whole;
    }`,
    mote: `${swing}${enamel}
    void mote(inout Mote m) {
      const float parts = 14.;
      float k = floor(m.id * 2600.), n = max(uLine.y, 1.);
      float unit = max(.7, uStage.y / 720.);
      if (k < 2. * n * parts) {
        // A chain of short strokes makes one thread.
        float j = mod(k, n), side = mod(floor(k / n), 2.) * 2. - 1., part = floor(k / (2. * n));
        vec4 mark = letter(j);
        float at = mark.x / max(uLine.x, .001), e = freed(at);
        vec2 home = vec2(mark.x, mark.z);
        vec2 low = home + carried(vec2(side * .2 * mark.y, .7), sway(j, 0.) + .3 * crest(mark.x, .7), 0.);
        vec2 high = vec2(mark.x + side * .04, max(1.72, mark.z + 1.02));
        low = mix(low, high, ramp(.02, .5, e));
        vec2 a = place(low), b = place(high), d = b - a;
        float u = (part + .5) / parts;
        m.p = mix(low, high, u);
        m.angle = atan(-d.x, -d.y);
        m.size = length(d) / parts / unit * 1.01;
        m.kind = 2.1 / max(m.size, .1);
        float on = ramp(0., .3, uAge) * (1. - ramp(.45, .9, e)) * (1. - ramp(.93, 1.03, u));
        vec3 hue = coat(j);
        m.color = vec4(mix(hue, vec3(1), .45), on * (mark.z < 0. && m.p.y > .5 ? .35 : 1.));
        return;
      }
      // Sparks fall behind on the arc the letter has just swung through.
      float lag = .04 + .42 * m.rnd.x;
      vec4 mark = letter(m.i);
      vec2 home = vec2(mark.x, mark.z);
      float now = sway(m.i, 0.), then = sway(m.i, lag), e = freed(m.at);
      m.p = home + carried(m.home - home, then, max(0., e - .3 * lag)) + .16 * lag * (hash2(m.id * 977.) - .5);
      float speed = sat(abs(now - then) * 1.6) + 1.2 * sin(PI * e);
      m.color = vec4(coat(m.i), .9 * speed * (1. - m.rnd.x) * ramp(.3, .6, uAge) * (1. - ramp(.75, 1., uExit)));
      m.size = 2.6;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      if (kind > 0.) return vec4(1, 1, 1, exp(-uv.x * uv.x / (kind * kind)) * step(abs(uv.y), 1.));
      return vec4(1, 1, 1, exp(-3.4 * dot(uv, uv)) * step(dot(uv, uv), 1.));
    }`,
  },
  // Cut into the record by the needle. The words ride round from under the
  // stylus, first letter first, stop in front of you, and are scratched by
  // the beat. The light of the room stays put while they turn beneath it.
  turntable: {
    face: 'groove',
    size: 1.3,
    perch: 0.95,
    hold: 1.8,
    press: 0.2,
    motes: 900,
    pose: `${platter}
    void pose(inout Pose o) { o.move.x = spin(); }`,
    lib: `${platter}
    // Every groove starts and ends in its own place, so the words are never
    // cut off along a line.
    float seen(vec2 p) {
      float rag = hash(floor(p.y * 19.) + 3.);
      return (1. - ramp(-.1, .1, p.x - uLine.x - .14 - .5 * rag * rag)) * ramp(-.12, .12, p.x + .14 + .6 * rag);
    }`,
    under: `vec4 under(Ink i) {
      float x = i.p.x + spin(), a = .82 * halo(i, .07) * seen(vec2(x, i.p.y));
      return vec4(uBed * .1 * a, a);
    }`,
    body: `vec4 body(Ink i) {
      float x = i.p.x + spin();
      // Grooves are concentric: they follow the height of the line. The music
      // is written in them as a waver.
      float wave = .03 * sin(x * 31. + uTime * 7.) * (.15 + uBass) + .015 * sin(x * 83.) * uAir;
      float g = (i.p.y + wave * .3) * 19.;
      float line = .5 + .5 * cos(g * TAU);
      line = mix(.6, line, .75 * sat(1.7 - i.aa * 30.));
      vec4 c = strand(i.i * 5. + 1., i.p.y * .7 + x * .15, sin(g * TAU * .5) * .5);
      vec3 foil = mix(vivid(c, 1.), uFlare, .28);
      // Pressed foil splits the studio light the way the vinyl does.
      float turned = i.p.y * .9 + .5 * sin(x * .5) - .1 * uTime;
      vec3 rainbow = .5 + .5 * cos(TAU * (turned + vec3(0, .33, .67)));
      float beam = pow(.5 + .5 * cos(x * 1.25 - .5 * sin(uTime * .35) - .35 * line), 5.);
      vec3 col = foil * (.62 + .42 * line);
      col = mix(col, rainbow * (.6 + .5 * line), .2 * (1. - beam));
      col += vec3(1., .95, .86) * (beam * (.16 + .4 * line) + crest(x, .5) * .5);
      float rim = 1. - ramp(.004, .02, i.d);
      col = mix(col, vec3(1., .97, .9) * (.82 + .4 * beam), rim * .8);
      // Hot from the stylus.
      float cut = exp(-2. * max(0., uLine.x + .1 - x)) * ramp(0., .06, uEnter) * (1. - ramp(.8, 1., uEnter));
      col = mix(col, uFlare * 1.15 + .1, .85 * cut);
      float a = solid(i, 0.) * seen(vec2(x, i.p.y));
      return vec4(col * a, a);
    }`,
    mote: `${platter}
    void mote(inout Mote m) {
      // Swarf curls up from the needle, and dust hangs over the last groove.
      float x = m.home.x + spin();
      float fresh = uLine.x + .12 - x;
      float cut = step(0., fresh) * step(fresh, 1.5) * step(uEnter, .999);
      float gone = step(0., uExit) * step(x, .1) * step(.001, uExit);
      float life = cut > 0. ? fresh / 1.5 : sat((.1 - x) / 1.6);
      m.p = vec2(x, m.home.y) + vec2(.3 * life * (m.rnd.x - .3), (.2 + 1.1 * m.rnd.y) * life * (1. - .4 * life));
      m.p += .05 * life * vec2(sin(m.id * 70. + 9. * life), cos(m.id * 50. + 9. * life));
      vec3 c = vivid(strand(m.i + 3., m.rnd.x, m.n), 1.);
      m.color = vec4(mix(c, uFlare, .4), max(cut, gone) * (1. - life) * step(life, 1.) * step(m.id, .8));
      m.size = 2.8 - 1.2 * life;
    }`,
  },
  // A sign over the city: bent glass in steel channels that recede into the
  // street, a starter that stutters, a dead letter that comes back on the
  // beat, and rain that catches the light.
  metropolis: {
    face: 'tube',
    size: 1.8,
    tracking: 0.03,
    hold: 1.7,
    press: 0.35,
    motes: 1500,
    lib: mains + plate + gas,
    under: `vec4 under(Ink i) {
      float on = live(i.i);
      vec3 hue = gas(i.i);
      float fade = ramp(0., .3, uAge) * (1. - ramp(.7, 1., uExit));
      // The channel runs back towards the end of the street.
      vec2 to = (vec2(.5, .43) - gl_FragCoord.xy / (uStage.xy * uStage.z)) * uStage.xy / uStage.w;
      vec2 deep = to * min(.045, .2 / max(length(to), .01));
      float side = 0., near = 1.;
      for (int k = 0; k < 4; k++) {
        float t = (float(k) + 1.) * .25;
        float d = nearby(-deep * t).x;
        float hit = sat((d + .046) / i.aa + .5);
        side = max(side, hit);
        near = min(near, mix(1., t, hit));
      }
      // The wall behind a sign is dark until the gas lights it.
      float shade = .9 * halo(i, .17) * inside();
      vec3 glow = hue * on * (.85 * halo(i, .05) + .38 * halo(i, .15)) * inside();
      glow *= .85 + .6 * uBass + .6 * crest(i.p.x, .7);
      vec3 steel = uBed * .08 + hue * on * .16 * (1. - near) + .01;
      vec4 c = vec4(uBed * .08 * shade, shade);
      c = mix(c, vec4(steel, 1.), .94 * side);
      return vec4(c.rgb * fade + glow, c.a * fade);
    }`,
    body: `vec4 body(Ink i) {
      float on = live(i.i);
      float fade = ramp(0., .3, uAge) * (1. - ramp(.7, 1., uExit));
      // Half the tube is .046 wide and gets a little more. It is measured from
      // its wall: i.n jumps where two strokes meet and would leave a crack.
      const float more = .013;
      float r = sat(1. - (i.d + more) / .059);
      vec3 hue = gas(i.i);
      // Gas wanders along the tube: the light moves, the glass does not.
      float drift = .9 + .2 * strand(i.i * 3. + 1., i.s * .4 - uTime * .12, 0.).a;
      float core = exp(-r * r * 2.6);
      vec3 lit = hue * (.62 + .75 * core) * drift + vec3(1, .98, .95) * core * core * core * .9;
      vec3 glass = hue * .16 + .06;
      vec3 col = mix(glass, lit * (1.05 + .5 * uFlash + .7 * crest(i.p.x, .6)), on);
      // Tube wall and a reflection of the street in it.
      col = mix(col, hue * mix(.14, .75, on), ramp(.72, 1., r));
      vec3 n = normalize(vec3(-slope(.02) * r / sqrt(max(.06, 1. - r * r)), 1.));
      col += .4 * shine(n, lamp(i), 60.) * (1. - .7 * on);
      float a = solid(i, more) * fade;
      return vec4(col * a, a);
    }`,
    mote: `${mains}${bell}${gas}
    void mote(inout Mote m) {
      vec3 hue = gas(m.i);
      if (m.id > .55) {
        // Rain falls through the light of the sign.
        float t = fract(m.rnd.x * 7. + uTime * (.9 + .5 * m.rnd.y));
        m.p = vec2(m.home.x + .5 * (m.rnd.y - .5) - .16 * t, 1.5 - 2.5 * t + letter(m.i).z);
        float near = bell((m.p.y - m.home.y) * 2.6);
        m.color = vec4(mix(hue, vec3(1), .35), (.05 + .26 * near) * live(m.i) * sin(PI * t));
        m.size = 15.;
        m.kind = 1.;
        m.angle = -.07;
        return;
      }
      // Sparks fall from a tube as it strikes.
      float t = uAge - .25 - min(.11, 1.15 / uLine.y) * mod(m.i * 5., uLine.y) - .3 * m.rnd.x;
      float life = t / (.5 + .5 * m.rnd.y);
      float go = step(0., life) * step(life, 1.);
      vec2 v = (hash2(m.id * 991.) - .5) * vec2(1.5, .9);
      m.p = m.home + v * max(t, 0.) - vec2(0, 1.7 * t * t);
      m.color = vec4(mix(vec3(1, .95, .8), uFlare, sat(life)), go * (1. - life));
      m.size = 2.6 - 1.4 * sat(life);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = kind > .5 ? uv.x * uv.x * 90. + uv.y * uv.y * 2.2 : dot(uv, uv) * 3.4;
      return vec4(1, 1, 1, exp(-r) * step(dot(uv, uv), 1.));
    }`,
  },
  // Glass marbles run through channels routed into the table. They drop in
  // where a pen would start, roll along the stroke, click against the end,
  // and pour out again.
  marbles: {
    face: 'groove',
    size: 1.72,
    tracking: 0.07,
    perch: 1.1,
    rise: 1.15,
    hold: 1.7,
    fall: 1.1,
    press: 0.3,
    motes: 800,
    solidMotes: true,
    lib: `${bell}${plate}${pearl}
    // Position of the first marble of letter i. Each run is a rigid train.
    float head(Ink i, float gap) {
      float t = sat((uEnter - .08 - .4 * i.at) / .52), e = sat(uExit * 1.4 - .4 * i.at);
      float roll = (1. - squared(1. - t)) - .05 * sin(PI * sat((t - .86) / .14));
      return mix(-gap, i.len, roll) + 1.06 * (i.len + gap) * e * e + .3 * gap * crest(i.p.x, .5) * sin(uTime * 17. + i.i);
    }`,
    under: `vec4 under(Ink i) {
      float cut = ramp(0., .3, uEnter * 1.5 - .5 * i.at) * (1. - ramp(.62, .98, uExit)) * inside();
      float a = .92 * halo(i, .15) * cut;
      vec3 col = uBed * .08 * a;
      // Struck bumpers send out a ring. So does the word, on a beat.
      float ring = bell((-i.d - .05 - .4 * uWave.x) * 16.) * uWave.y * squared(1. - uWave.x);
      col += dyed(i.i) * (.5 * halo(i, .075) * (.6 + .7 * uBass) + .22 * ring) * cut;
      return vec4(col, a);
    }`,
    body: `vec4 body(Ink i) {
      float cut = ramp(0., .3, uEnter * 1.5 - .5 * i.at) * (1. - ramp(.62, .98, uExit));
      const float wall = .03;
      float e = .034;
      vec4 r = nearby(vec2(e, 0)), l = nearby(vec2(-e, 0)), u = nearby(vec2(0, e)), b = nearby(vec2(0, -e));
      vec2 inwards = vec2(r.x - l.x, u.x - b.x), run = vec2(r.z - l.z, u.z - b.z);
      inwards /= max(length(inwards), 1e-4);
      run /= max(length(run), 1e-4);
      // The way the stroke runs is square to the way to its edge. On the middle
      // line there is an edge on both sides, and there the pen knows the way.
      vec2 square = vec2(-inwards.y, inwards.x) * (dot(vec2(-inwards.y, inwards.x), run) < 0. ? -1. : 1.);
      vec2 along = mix(run, square, smoothstep(.1, .4, abs(i.n)));
      along /= max(length(along), 1e-4);
      vec2 aside = vec2(-along.y, along.x);
      // The channel glows in the colour of the letter, so the word stays whole
      // between the marbles. Its lip is a line of inlaid brass.
      vec3 hue = dyed(i.i);
      vec3 col = hue * (.36 + .3 * uBass) * (.75 - .4 * inwards.y);
      float brass = 1. - ramp(.008, .016, abs(i.d + wall - .01));
      col = mix(col, vec3(1., .76, .36) * (.75 + .4 * dot(inwards, vec2(.5, -.8))), brass);
      // One marble in every gap of the train, rounded by the end of the run.
      float gap = i.len / max(1., floor(i.len / .152 + .5));
      gap = max(gap, .02);
      float h = head(i, gap), k = floor((h - i.s) / gap + .5);
      float a = (i.s - h + k * gap) / gap * 2.;
      float n = (.067 - i.d) / (.5 * gap) * (dot(inwards, aside) < 0. ? 1. : -1.);
      float rr = a * a + n * n;
      float count = i.len / gap;
      float ball = sat((1. - sqrt(rr)) * .5 * gap / i.aa + .5) * step(-.01, k) * step(k, count + .1) * solid(i, .02);
      vec3 N = normalize(vec3(along * a + aside * n, sqrt(max(.03, 1. - rr))));
      // Pale glass with one slow twist of colour, like the marbles on the table.
      float phi = 2. * h / gap + 6.28 * hash(k * 3.7 + i.i * 11.);
      vec3 q = vec3(a, n, N.z);
      q.xz = turn(phi) * q.xz;
      vec3 glass = mix(vec3(1., .98, .96), hue, .16 + .4 * bell((q.x + .3 * sin(3. * q.y + k)) * 2.2));
      // The light hangs close over the table: a marble in a bend, where the
      // stroke turns under it, still shades as a ball.
      float lit = max(0., dot(N, normalize(vec3(-.16, .28, 1.))));
      vec3 shown = glass * (.42 + .72 * lit * lit) * (1.05 + .5 * crest(i.p.x, .5));
      shown = mix(shown, hue * .55, .75 * smoothstep(.55, 1., rr));
      shown += .7 * smoothstep(.9, 1., dot(N, normalize(vec3(-.3, .36, 1.))));
      col *= 1. - .45 * exp(-3. * max(0., rr - .9)) * step(-.5, k) * step(k, count + .5);
      col = mix(col, shown, ball);
      float whole = solid(i, wall) * max(cut, ball);
      return vec4(col * whole, whole);
    }`,
    mote: `${pearl}
    void mote(inout Mote m) {
      // Whole marbles, on their way in at the start of a stroke and out at its end.
      float len = letter(m.i).w, unit = max(.7, uStage.y / 720.);
      m.size = .17 * uStage.w / unit;
      m.kind = 6.28 * m.rnd.x;
      m.color = vec4(mix(dyed(m.i), vec3(1), .62), 0.);
      if (abs(m.n) > .75) return;
      if (m.s < .16 && uExit <= 0.) {
        float due = .1 + .4 * m.at + .34 * m.rnd.y, t = (uEnter - due) / .16;
        vec2 from = vec2(-.7 - .6 * m.rnd.x, 1.5 + .5 * m.rnd.y);
        float q = sat(1. + t);
        m.p = m.home + from * (1. - q) + vec2(0, .28 * abs(sin(q * PI * 2.)) * (1. - q));
        m.color.a = step(-1., t) * step(t, 0.) * ramp(0., .2, q);
      } else if (m.s > len - .16 && uExit > 0.) {
        float t = sat(uExit * 1.4 - .4 * m.at) - .55 * m.rnd.y;
        float q = max(0., t) / .5;
        vec2 v = vec2(1.6 * (m.rnd.x - .35), .5);
        m.p = m.home + v * q - vec2(0, 1.9 * q * q);
        m.color.a = step(.001, t) * (1. - ramp(.6, 1., q)) * (1. - ramp(.88, 1., uExit));
      }
    }`,
    sprite: `${bell}
    vec4 sprite(vec2 uv, float kind) {
      float r = dot(uv, uv);
      vec3 n = vec3(uv, sqrt(max(0., 1. - r)));
      float eye = bell((dot(uv, vec2(cos(kind), sin(kind))) + .25 * sin(4. * uv.y)) * 2.6);
      float light = .5 + .55 * max(0., dot(n, normalize(vec3(-.35, .6, .75)))) + .2 * eye;
      light += smoothstep(.93, .985, dot(n, normalize(vec3(-.42, .5, .75))));
      return vec4(vec3(light) * (1. - .4 * smoothstep(.7, 1., r)), ramp(1., .82, r));
    }`,
  },
  // Gothic letters, cut to a ridge and gilded. The nave is an endless zoom:
  // they open out of its vanishing point as arches do, wear the same ribs of
  // light around them, and pass overhead when they leave.
  vault: {
    face: 'blackletter',
    size: 1.85,
    tracking: 0.05,
    rise: 1.1,
    hold: 1.6,
    press: 0.4,
    twist: 0.4,
    motes: 1200,
    pose: `void pose(inout Pose o) {
      o.alpha = ramp(0., .2, uEnter * 1.3 - .3 * abs(2. * o.at - 1.)) * (1. - ramp(.3, .86, uExit));
    }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      // A logarithmic spiral: what is further out has turned further.
      vec2 c = vec2(uLine.x * .5, .33), r = p - c;
      float far = length(vec2(o.mark.x, o.mark.z) - c);
      float t = sat(uEnter * 1.2 - .2 * min(1., far * 2. / max(uLine.x, 1.)));
      float k = 1. - pow(1. - t, 3.), e = uExit * uExit;
      float zoom = mix(.06, 1., k) * (1. + 1.9 * e) * (1. + .014 * uBass);
      float a = -1.3 * (1. - k) * (.6 + .12 * far) + .32 * e * (1. + .2 * far);
      return c + turn(a) * (r * zoom);
    }`,
    lib: bell + plate,
    under: `vec4 under(Ink i) {
      // The nave is all fine bright lines. The word stands in a deep, dark
      // niche of its own, under one clear moulding and the ghost of a second.
      float outside = -i.d, ground = inside() * (1. - ramp(.1, .5, uExit));
      float a = (.95 - .95 * ramp(.09, .34, outside)) * ground;
      vec3 col = uBed * .05 * a;
      for (int k = 0; k < 2; k++) {
        float n = float(k);
        float rib = outside - .098 - .085 * n - .02 * uBass * n;
        vec3 light = vivid(strand(n * 5. + 2., i.at * 2. + .1 * uTime, 0.), 1.);
        col += light * (bell(rib * 105.) + .16 * bell(rib * 30.)) * (.8 - .55 * n) * ground;
      }
      // A beat sends one more arch outwards.
      float wave = outside - .1 - .25 * uWave.x;
      col += uFlare * bell(wave * 70.) * uWave.y * (1. - uWave.x) * .8 * step(0., outside) * ground;
      return vec4(col, a);
    }`,
    body: `vec4 body(Ink i) {
      // Ribs unfold from the spine of each stroke to its edge.
      float open = .07 * (1. - ramp(.0, .5, uEnter * 1.2 - .2 * abs(2. * i.at - 1.))) - .008;
      float a = sat((i.d - open) / i.aa + .5);
      vec3 n = normalize(vec3(-slope(.014) * .8, 1.));
      // Light falls through the arches and wanders over the facets.
      float turning = 2.2 + .5 * sin(uTime * .5);
      vec3 l = normalize(vec3(cos(turning) * .9, sin(turning) * .9, .8));
      float lit = max(0., dot(n, l));
      vec3 paint = vivid(strand(i.i * 3., i.s * .5 + .04 * uTime, 0.), 1.);
      vec3 gold = mix(paint, vec3(1., .86, .5), .82);
      vec3 col = gold * (.56 + .62 * lit) + vec3(1., .97, .86) * pow(lit, 12.) * .35;
      float beam = bell((i.p.x - i.p.y * .55 - uLine.x * (1.5 * fract(uTime * .11) - .25)) * 1.6);
      col += (gold + .25) * beam * .35 + crest(i.p.x, .5) * gold * .6;
      col = mix(vec3(1., .97, .88), col, ramp(.0, .014, i.d - open));
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // Gold dust travels out along the spiral, and on past the viewer.
      vec2 c = vec2(uLine.x * .5, .33), r = m.home - c;
      float t = sat(uEnter * 1.3 - .3 * m.rnd.x), q = 1. - squared(1. - t);
      float e = sat(uExit * 1.2 - .2 * m.rnd.y);
      float a = -2.4 * (1. - q) + .8 * e * e;
      float zoom = mix(.1 + .5 * m.rnd.y, 1., q) * (1. + 2.6 * e * e);
      float rest = sat((uEnter - .8) * 5.) * (1. - e);
      vec2 float_ = rest * .22 * vec2(sin(m.id * 91. + uTime * .7), cos(m.id * 57. + uTime * .6));
      m.p = c + turn(a) * (r * zoom) + float_;
      float twinkle = pow(.5 + .5 * sin(uTime * 2.3 + m.id * 600.), 8.);
      float on = sin(PI * sat(t * 1.05)) * .9 + rest * twinkle * .9 * step(m.id, .3) + sin(PI * e) * .9;
      m.color = vec4(mix(uFlare, vec3(1., .88, .58), m.rnd.x), on);
      m.size = 2.2 + 1.5 * m.rnd.y;
    }`,
  },
};
