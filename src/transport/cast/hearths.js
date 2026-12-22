// Title casts, see README.md.

// Railway: how far wagon i still is from its place on the line, in ems. The
// vertex shader moves the letter by it and the fragment shader turns its wheels.
const rolling = `
float rolling(float i, float q, float leaving) {
  float far = uStage.x / uStage.w;
  float k = i / max(uLine.y - 1., 1.);
  // Brakes: the first wagon stops, the others run up against it in turn.
  float t = sat(q * 1.12 - .1 * k);
  float x = far * pow(1. - t, 2.6);
  float late = max(0., q * 1.12 - .1 * k - .93);
  x -= .07 * sin(late * 42.) * exp(-late * 26.);
  // Departure: the slack is taken up one coupling at a time.
  float go = max(0., leaving * 1.3 - .3 * k);
  return x - (far + 1.) * go * go * (.35 + .65 * go);
}`;

// Musicbox: a letter's seat on the turning carousel. 0 is its place on the
// sign, +-1 the edge where the round board turns out of sight.
// The board is this many ems across to each side, however short the name.
const seat = `
float drum() { return max(2.7, .535 * uLine.x); }
// How high the board curves up at a place, 0 = the middle. The line of the
// words follows it as far as they go, and runs on straight from there.
float brim(float x) { return .17 * drum() * (1. - sqrt(max(0., 1. - squared(x / drum())))); }
float beyond(float x) {
  float end = .5 * uLine.x, k = min(.97, end / drum());
  return abs(x) < end ? 0. : brim(x) - brim(end) - .17 * k / sqrt(1. - k * k) * (abs(x) - end);
}
float seat(float at) {
  float come = 1. - ease(sat(uEnter * 1.45 - .45 * at));
  float go = sat(uExit * 1.45 - .45 * at);
  return come - go * go;
}`;

// Wishes: how far the curtain of light has come down at this place, 0..1.
const curtain = `
float curtain(float at, float q) { return ease(q * 1.6 - .6 * (at + .1 * sin(at * 9.))); }`;

// Wishes: two rows move up a little, away from the controls.
const shore = `
float shore() { return .36 * (uLine.w - 1.); }`;

// Illumination: the sky beside the star is low, with the greeting under it. Two
// rows draw together and stand as high as the top of the frame allows.
const fit = `
float room() { return uLine.w < 1.5 ? 1. : .84; }
vec2 fit(vec2 p) {
  // One row moves up a little, so the tail of a g stays off the greeting.
  if (uLine.w < 1.5) return p + vec2(0., clamp((uPath[16].y - .03 * uStage.y) / uStage.w - .92, 0., .32));
  vec2 c = vec2(uLine.x * .5, 0.);
  p = c + room() * (p - c);
  p.y += min(.2, (uPath[16].y - .03 * uStage.y) / uStage.w - 1.38 * room());
  return p;
}`;

export const hearths = {
  // A piece of the northern lights has come down to stand on the lake. Its rays
  // stream up from the letters, and the water holds their reflection.
  wishes: {
    face: 'storybook',
    size: 1.95,
    perch: 1.95,
    tracking: 0.03,
    rise: 1.45,
    hold: 1.7,
    fall: 1.35,
    press: 0.18,
    motes: 620,
    pose: `${curtain}${shore}
    void pose(inout Pose o) {
      float down = curtain(o.at, uEnter), up = curtain(o.at, uExit);
      // It falls as a tall ray and settles; it leaves the way it came, but not
      // as far: the greeting hangs over the lake.
      float tall = (1. - down) * (1. - down) + .4 * up * up;
      // A row with another one above it has no room to stretch.
      if (uLine.w > 1.5 && o.mark.z < 0.) tall *= .16;
      o.pivot = vec2(0.);
      o.size = vec2(1. - .25 * tall, 1. + 2.6 * tall);
      o.move.y = .34 * tall + shore();
      o.alpha = ramp(0., .4, down) * (1. - ramp(.25, .85, up));
    }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      float high = max(0., p.y - o.mark.z);
      p.x += high * high * (.05 * sin(uTime * 1.1 + p.x * 1.7) + .05 * crest(o.mark.x, .8));
      return p;
    }`,
    lib: `
    // Of three strands the one most like a winter sky.
    vec3 cold(float k, float y) {
      vec3 sum = vec3(0.); float all = 0.;
      for (int j = 0; j < 3; j++) {
        vec3 c = vivid(strand(k + float(j) * 7., .2 + .5 * y + uTime * .03, 0.), 1.);
        float w = exp(9. * (.7 * c.b + c.g - 1.4 * c.r));
        sum += c * w; all += w;
      }
      return sum / all;
    }
    // Upright rays that wander along the curtain.
    float rays(float x) {
      float a = noise(vec2(x * 7. + .35 * uTime, 3.)), b = noise(vec2(x * 19. - .5 * uTime, 8.));
      return .25 + 1.1 * a * a + .45 * b;
    }
    vec3 night(float x, float y) {
      float k = x * .55 + .25 * sin(uTime * .3), f = floor(k);
      vec3 c = mix(cold(f * 5., y), cold(f * 5. + 5., y), ease(k - f));
      // Squared, the pale strands of snow become the colours of the sky.
      c /= max(.35, max(c.r, max(c.g, c.b)));
      return c * c * vec3(.9, 1., 1.1);
    }`,
    under: `vec4 under(Ink i) {
      vec4 me = letter(i.i);
      float ray = rays(i.p.x);
      vec3 col = night(i.p.x, i.q.y);
      float shade = .74 * halo(i, .11);
      // The curtain above each edge: light of the ink below, thinning out.
      float up = 0.;
      for (int k = 1; k < 4; k++) {
        float h = .1 * float(k);
        up += ramp(-.03, .02, field(vField + vec2(.02 * sin(i.p.x * 5. + uTime) * float(k), h)).x) * (.85 - .2 * float(k));
      }
      up *= step(i.d, 0.) * ray * ray * (.8 + .7 * uBass + 1.6 * crest(i.p.x, .7));
      // Fainter than the ink, or an n would grow into an h.
      vec3 light = col * (.27 * up + .3 * halo(i, .07) * ray);
      // The lake. Only the row that stands on the water is mirrored in it.
      float deep = -i.q.y - .015;
      if (deep > 0. && (uLine.w < 1.5 || me.z < 0.)) {
        float wide = .012 + .07 * deep;
        float wave = sin(deep * (74. - 60. * deep) - uTime * 2.6 + 2.5 * sin(i.p.x * 2.1 + uTime * .4));
        float d = field(vField + vec2(wide * wave, -2. * deep - .02 * wave)).x;
        float there = ramp(-.02, .02, d) * ramp(.42, .02, deep) * step(i.d, 0.);
        float glint = .55 + .45 * wave;
        light = light * ramp(.12, 0., deep) + night(i.p.x, deep) * there * glint * (.5 + .4 * ray);
        shade = max(shade * ramp(.2, 0., deep), .45 * there);
      }
      return vec4(uBed * .1 * shade + light, shade);
    }`,
    body: `vec4 body(Ink i) {
      float ray = rays(i.p.x);
      float y = sat(i.q.y / .8);
      vec3 col = night(i.p.x, i.q.y);
      // Brightest along its lower hem, as the real thing is.
      vec3 c = col * (.6 + .5 * ray * (1. - .35 * y));
      c = mix(c, vec3(.9, 1., .97), .42 * exp(-i.q.y * i.q.y * 30.) + .12 * ray * (1. - y) + .05);
      c += (.35 * uBass + .5 * uFlash) * col * ray;
      c = mix(c, vec3(1.), .55 * crest(i.p.x, .45));
      // A bright thread along the edge keeps every letter crisp.
      c = mix(c, vec3(.94, 1., 1.), (1. - ramp(-.014, .008, i.d)) * .5);
      // The face is thin for its height, and light on water needs weight.
      float a = solid(i, .02);
      return vec4(c * a, a);
    }`,
    mote: `${curtain}${shore}
    void mote(inout Mote m) {
      // Ice in the air lights up as it is carried up along the rays.
      float life = fract(m.id * 9.7 + uAge * (.13 + .1 * m.rnd.x));
      float blink = .4 + .6 * pow(max(.001, .5 + .5 * sin(uTime * (1. + 2. * m.rnd.y) + m.id * 60.)), 5.);
      m.p = m.home + vec2(.1 * sin(life * 5. + m.id * 40.), .9 * life * (.4 + m.rnd.x) + shore());
      float on = curtain(m.at, uEnter) * (1. - curtain(m.at, uExit));
      m.p.y += 1.2 * curtain(m.at, uExit) * m.rnd.y;
      m.color = vec4(mix(vec3(.8, .95, 1.), vivid(strand(m.id * 31., m.rnd.y, 0.), 1.), .3), on * blink * sin(3.1416 * life) * step(m.id, .3 + .5 * uAir));
      m.size = 5. + 9. * m.rnd.y * m.rnd.y;
      m.angle = m.rnd.x * 3.;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv), a = atan(uv.y, uv.x);
      float arm = abs(sin(a * 3.)) * r;
      float star = exp(-arm * 16.) * ramp(1., .1, r) + exp(-r * r * 40.);
      return vec4(1, 1, 1, star);
    }`,
  },

  // The title is a train. Every letter is an enamelled wagon with snow on its
  // roof; they roll in, bump together, and steam off when the song says so.
  railway: {
    face: 'inline',
    upper: true,
    tracking: 0.07,
    size: 1.25,
    rise: 1.45,
    hold: 1.6,
    fall: 1.25,
    press: 0.2,
    motes: 1100,
    solidMotes: true,
    pose: `${rolling}
    void pose(inout Pose o) {
      float x = rolling(o.i, uEnter, uExit);
      o.move.x = x;
      float rail = fract(x * .9 + o.at * 3.);
      o.move.y = .02 * exp(-rail * 9.) * step(.01, abs(x)) + .07 * crest(o.mark.x, .5);
      o.angle = .05 * crest(o.mark.x - .3, .5) - .05 * crest(o.mark.x + .3, .5);
      o.pivot = vec2(0, -.16);
    }`,
    lib: `${rolling}
    const float R = .088;
    // Two axles, or one under a narrow letter.
    float axle(float wide) { return wide < .36 ? 0. : .5 * wide - .13; }
    // The red, the blue and the green of the coaches take turns along the
    // train. The strand lies on them as the light of the evening.
    vec3 livery(float i) {
      float k = mod(i, 3.);
      vec3 coat = k < .5 ? vec3(.78, .07, .09) : k < 1.5 ? vec3(.1, .2, .62) : vec3(.05, .42, .25);
      vec4 light = strand(i * 5., .35 + .02 * uTime, 0.);
      return coat * (.62 + .7 * light.rgb) + .05 * light.rgb;
    }`,
    under: `vec4 under(Ink i) {
      float x = rolling(i.i, uEnter, uExit);
      vec4 me = letter(i.i);
      vec2 q = i.q;
      float px = i.aa;
      vec4 c = vec4(0.);
      // Shadow, and the glow of the lamps on the steam.
      float shade = .62 * halo(i, .09);
      c = vec4(uBed * .1 * shade, shade);
      // The rail and its sleepers stay where they are while the wagon passes.
      float reach = ramp(.33, .2, max(0., abs(q.x) - .5 * me.y));
      float ground = i.p.x + x;
      float sleeper = ramp(.052, .044, abs(fract(ground / .17) - .5) * .17) * ramp(px, -px, abs(q.y + .222) - .016);
      float rail = ramp(px, -px, abs(q.y + .19) - .012);
      c = mix(c, vec4(.12, .07, .06, 1.), sleeper * reach * .9);
      c = mix(c, vec4(mix(vec3(.6, .5, .5), uLight, .4) * (.7 + .5 * ramp(-.012, .012, q.y + .19)), 1.), rail * reach);
      // Frame, couplings, wheels with twelve spokes and the rod between them.
      float frame = ramp(px, -px, max(abs(q.x) - .5 * me.y - .1, abs(q.y + .055) - .02));
      c = mix(c, vec4(.1, .06, .07, 1.), frame);
      vec3 gold = vivid(strand(4., .35, 0.), .7) * .3 + vec3(1., .72, .33) * .75;
      vec3 red = livery(i.i);
      float at = axle(me.y), a = -x / R;
      vec2 w = vec2(at == 0. ? q.x : abs(q.x) - at, q.y + .102);
      vec2 hub = vec2(at == 0. ? 0. : sign(q.x) * at, -.102);
      w = q - hub;
      float r = length(w);
      vec2 s = turn(-a) * w;
      float spoke = ramp(.35, .2, abs(fract(atan(s.y, s.x) / TAU * 8.) - .5) * r / R);
      vec3 wheel = mix(vec3(.09, .05, .07), red * .8, spoke * step(r, R * .8));
      wheel = mix(wheel, gold * (1. + .5 * w.y / R), ramp(R * .74, R * .8, r) * (1. - ramp(R * .9, R * .96, r)) + ramp(.026, .02, r));
      c = mix(c, vec4(wheel, 1.), ramp(R + px, R - px, r));
      if (at > 0.) {
        vec2 pin = q + vec2(0., .102) - .045 * vec2(cos(a), sin(a));
        float rod = ramp(px, -px, max(abs(pin.x) - at - .02, abs(pin.y) - .011));
        c = mix(c, vec4(vec3(.85, .82, .86) * (.8 + 14. * pin.y), 1.), rod);
      }
      // A gold line all round the panel, and through the middle of it.
      float line = solid(i, .034);
      c = mix(c, vec4(gold * (.75 + .9 * i.q.y + .8 * crest(i.p.x, .5)), 1.), line);
      return c * (1. - ramp(.93, 1., uExit)) * ramp(0., .06, uEnter);
    }`,
    body: `vec4 body(Ink i) {
      vec3 normal = relief(i, 0.);
      // Coach paint, one clean colour to a wagon. Squaring a colour keeps its
      // hue and takes the chalk out.
      vec3 paint = livery(i.i);
      paint *= .8 + .55 * i.q.y + .5 * normal.y * ramp(.03, 0., i.d);
      // Lined out in gold, as every proud railway does it.
      vec3 gold = mix(vec3(1., .74, .36), uLight, .2);
      paint = mix(paint, gold * (.75 + .6 * i.q.y), ramp(.011, .004, abs(i.d - .038)) * .95);
      // Lacquer: the lamps of the village slide along the side of the train.
      float x = rolling(i.i, uEnter, uExit);
      paint += vec3(1., .86, .62) * .34 * exp(-squared((fract((i.p.x + x) * .22 - .3 * i.q.y - uTime * .05) - .5) * 9.));
      paint += shine(normal, lamp(i), 60.) * vec3(1., .9, .75) * (.2 + .6 * uFlash);
      // Snow lies wherever nothing is above it.
      float over = field(vField - vec2(0., .055 + .02 * noise(vec2(i.p.x * 9., i.i)))).x;
      float snow = ramp(.012, -.012, over) * step(.3, i.q.y);
      paint = mix(paint, vec3(.86, .9, 1.) * (.8 + .3 * i.q.y) + .1 * hash(floor(i.p * 80.)), snow);
      float a = solid(i, 0.) * (1. - ramp(.93, 1., uExit)) * ramp(0., .06, uEnter);
      return vec4(paint * a, a);
    }`,
    mote: `${rolling}
    void mote(inout Mote m) {
      // Steam. Each puff hangs where it left the train, then thins out.
      float life = fract(m.id * 7.13 + uAge * (.34 + .12 * m.rnd.x));
      float now = uEnter < 1. ? uEnter : 1. + uWave.w * .3;
      float born = now - life * .8, left = uExit - life * .55;
      float up = step(m.id, .55);
      vec4 lead = letter(floor(m.rnd.y * min(2., uLine.y)) * up + m.i * (1. - up));
      float x = rolling(m.i, min(1., born), max(0., left));
      float work = max(ramp(1., .8, born), step(.001, left)) + .22 + .5 * uWave.y * step(life, .4);
      // Two in three come from the chimney, the others from the cylinders.
      vec2 from = up > .5 ? vec2(lead.x - .05, lead.z + .78) : vec2(m.p.x, letter(m.i).z - .1);
      vec2 roll = vec2(sin(m.id * 91. + life * 5.), cos(m.id * 57. + life * 4.));
      m.p = from + vec2(x, 0.) + up * vec2(.9 * life, 1.25 * life - .45 * life * life) + roll * (.05 + .3 * life) * mix(vec2(1., .25), vec2(1.), up);
      m.size = mix(12., 62., life) * mix(.7, 1.1, up);
      float puff = .5 + .5 * sin((born + left) * 34. + m.id * .3);
      m.color = vec4(mix(vec3(.72, .74, .9), uLight, .35) * (.75 + .3 * m.rnd.x), .2 * sat(work) * puff * ramp(0., .08, life) * pow(1. - life, 1.4) * step(0., born) * (1. - ramp(.8, 1., uExit)));
      m.angle = m.id * 40. + life;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = dot(uv, uv);
      float f = max(0., 1. - r) * (.55 + .6 * noise(uv * 2.4 + 7.));
      return vec4(vec3(.82 + .25 * uv.y), f * f);
    }`,
  },

  // Live coals on the mantelpiece. Sparks from the fire land and catch; the
  // bass is the bellows; in the end they fall to ash and go up the chimney.
  hearth: {
    face: 'swash',
    size: 1.45,
    perch: 1,
    rise: 1.2,
    hold: 1.7,
    fall: 1.25,
    press: 0.3,
    motes: 1500,
    lib: `
    // 0 = not lit yet, 1 = burning, 2 = gone.
    float burn(Ink i) {
      float n = .55 * noise(i.p * 7. + uWave.z) + .3 * noise(i.p * 19.) + .15 * i.at;
      float lit = ramp(0., .22, uEnter * 1.3 - .18 - .85 * n);
      return lit + ramp(0., .3, uExit * 1.5 - .1 - .9 * n - .25 * (1. - i.q.y));
    }
    float heat(Ink i) {
      float slow = noise(i.p * 2.3 + vec2(.13, -.5) * uTime);
      float fast = noise(i.p * 6.1 + vec2(-.4, -1.3) * uTime);
      return .5 + .55 * slow + .25 * fast + .42 * uBass + .5 * uFlash + .9 * crest(i.p.x, .7);
    }`,
    under: `vec4 under(Ink i) {
      float b = burn(i), on = sat(b) * sat(2. - b);
      float h = heat(i);
      vec3 ember = vivid(strand(i.i * 5. + 2., .4 + .1 * uTime, 0.), .9);
      ember = mix(ember, vec3(1., .36, .05), .6);
      float shade = .86 * halo(i, .12) * on;
      vec3 glow = ember * h * on * (.4 * halo(i, .045) + .16 * halo(i, .17));
      // Flames stand where there is coal below: feel for the way down.
      float w = (noise(vec2(i.p.x * 8., i.p.y * 4. - uTime * 3.6)) - .5) * .16 * sat(-i.d * 9.);
      float here = field(vField + vec2(w, 0.)).x, below = field(vField + vec2(w, .035)).x;
      float rise = sat((below - here) * 34.) * step(here, .0);
      float torn = noise(vec2(i.p.x * 13. + 9., i.p.y * 5. - uTime * 4.6)) * .6 + .4 * noise(vec2(i.p.x * 27., i.p.y * 11. - uTime * 8.));
      // Low between two rows, or the upper one stands in the fire of the lower.
      float tall = (.05 + .2 * h) * (.35 + 1.1 * torn) * (uLine.w > 1.5 && letter(i.i).z < 0. ? .45 : 1.);
      float lick = rise * ramp(tall, 0., -here) * on;
      glow += mix(ember * .9, vec3(1., .7, .25), lick * lick) * lick * 1.2;
      return vec4(uBed * .1 * shade + glow, shade);
    }`,
    body: `vec4 body(Ink i) {
      float b = burn(i), h = heat(i);
      vec3 normal = relief(i, 1.);
      // Charred wood breaks into blocks. The fire shows in the cracks.
      float g1 = abs(noise(i.p * 8.5 + 3.) - .5), g2 = abs(noise(i.p * 17. + 11.) - .5);
      float crack = max(ramp(.13, .0, g1), .7 * ramp(.12, .0, g2));
      vec4 c = strand(i.i * 5. + 2., i.s * .5 + uTime * .05, i.n);
      vec3 ember = mix(vivid(c, .85), vec3(1., .36, .05), .6);
      float core = sat(h * (.62 + .5 * crack) - .1 - .15 * abs(i.n));
      vec3 col = ember * (.45 + .95 * core);
      col += vec3(1., .74, .32) * pow(core, 3.) * .75;
      // A crust of cooler coal gives the glow something to shine through.
      float crust = (1. - crack) * ramp(.3, .8, noise(i.p * 5. - 7.)) * (1. - .7 * sat(h - .6));
      col = mix(col, vec3(.16, .045, .03) + ember * .16, .6 * crust);
      // The rim burns hottest: air reaches it from outside.
      col += mix(ember, vec3(1., .75, .35), .5) * (1. - ramp(.004, .026, i.d)) * (.55 + .4 * h);
      col += vec3(1., .6, .3) * .12 * max(0., normal.y);
      // Just before it goes a coal is white, then grey.
      float ash = sat(b - 1.);
      col = mix(col, vec3(.5, .46, .45) * (.6 + .5 * noise(i.p * 30.)), ramp(.35, .8, ash));
      float edge = sat(1. - abs(b - 1.93) * 9.) + sat(1. - abs(b - .3) * 3.) * step(b, .99);
      col += vec3(1., .62, .2) * edge * 1.3;
      float a = solid(i, 0.) * ramp(.02, .3, b) * ramp(1.98, 1.9, b);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      float side = fract(m.id * 7.31);
      float t = uEnter * 1.35 - .1 - .5 * m.rnd.x;
      float e = uExit * 1.4 - .15 - .5 * m.rnd.y;
      vec2 sway = vec2(sin(uTime * 2.1 + m.id * 60.), cos(uTime * 1.7 + m.id * 41.));
      if (uExit > 0. && e > 0.) {
        // Up the flue: faster and closer together as they rise.
        float r = e * (1.2 + .8 * m.rnd.x);
        m.p = m.home + vec2(sway.x * .2 * r + (uLine.x * .5 - m.home.x) * .3 * r * r, 3.6 * r * r + .4 * r);
        m.color.a = sat(e * 12.) * (1. - ramp(.45, 1., e)) * .95;
      } else if (t < 1. && uEnter < 1.) {
        // From the fire below the shelf, on a crooked way up.
        float r = 1. - ease(t);
        vec2 fire = vec2(mix(uLine.x * .5, m.home.x, .35) + (m.rnd.y - .5) * 1.6, -2.9 - side);
        m.p = mix(m.home, fire, r) + sway * .3 * r * (1.2 - r);
        m.color.a = ramp(0., .12, t);
      } else {
        // At rest a few still jump off the coals on a loud note.
        float life = fract(side * 9. + uAge * (.5 + .4 * m.rnd.x));
        m.p = m.home + vec2(sway.x * .12 * life, .75 * life);
        m.color.a = step(side, .07 + .2 * uFlash + .3 * crest(m.home.x, .5)) * (1. - life) * ramp(0., .1, life) * (1. - step(.001, uExit));
      }
      vec3 ember = mix(vivid(strand(m.i * 5. + 2., m.s, m.n), 1.), vec3(1., .5, .1), .5);
      m.color.rgb = mix(ember, vec3(1., .85, .5), .5 * m.rnd.x) * (.7 + .5 * sin(uTime * 9. + m.id * 70.) * m.rnd.y);
      m.size = 2.4 + 3. * m.rnd.y * m.rnd.y;
    }`,
  },

  // Written in the air with a sparkler. Two garlands of light, a warm and a cold
  // one, wind round each other along the pen's path, as they do round the tree.
  // At the end they unwind and swirl up into a star.
  illumination: {
    face: 'wave',
    size: 1.5,
    perch: 1.3,
    rise: 1.5,
    hold: 1.7,
    fall: 1.35,
    press: 0.25,
    motes: 1500,
    pose: `${fit}
    void pose(inout Pose o) {
      vec2 at = vec2(o.mark.x, o.mark.z);
      o.pivot = vec2(0.);
      o.size = vec2(room());
      o.move = fit(at) - at;
    }`,
    lib: `
    // Ems of trail behind the sparkler at this pixel, < 0 where it has not been.
    float passed(Ink i) {
      float n = max(uLine.y, 1.);
      return (uEnter * 1.36 - i.i / n) / .36 * (i.len + .08) - i.s;
    }
    float stays(Ink i) { return 1. - ramp(0., .3, uExit * 1.5 - .1 - .75 * i.at - .25 * noise(i.p * 9.)); }
    // Of four strands the warmest (+1) or the coldest (-1).
    vec3 pick(float k, float y, float warm) {
      vec3 sum = vec3(0.); float all = 0.;
      for (int j = 0; j < 4; j++) {
        vec3 c = vivid(strand(k + float(j) * 7., y, 0.), 1.);
        c /= max(.4, max(c.r, max(c.g, c.b)));
        float w = exp(8. * (warm > 0. ? min(c.r, 1.3 * c.g) - c.b : c.b + .3 * c.g - c.r));
        sum += c * w; all += w;
      }
      return sum / all;
    }`,
    under: `vec4 under(Ink i) {
      // The pen's path jumps between strokes, so the glow follows each letter.
      float n = max(uLine.y, 1.);
      float t = (uEnter * 1.36 - i.i / n) / .36 - .3 * sat(i.q.x / max(.1, letter(i.i).y) + .5);
      float here = ramp(.1, .8, t) * (1. - ramp(0., .3, uExit * 1.5 - .75 * i.at));
      float shade = .66 * halo(i, .1) * here;
      vec3 warm = pick(i.i * 3., .4, 1.);
      float light = .4 * halo(i, .045) + .2 * halo(i, .16);
      light *= .75 + .5 * uBass + .9 * crest(i.p.x, .6) + .5 * exp(-max(t, 0.) * 3.) * step(uEnter, .999);
      return vec4(uBed * .1 * shade + warm * light * here, shade);
    }`,
    body: `vec4 body(Ink i) {
      float t = passed(i), here = ramp(-.015, .02, t) * stays(i);
      vec3 warm = pick(i.i * 3., .3 + .1 * i.s, 1.), ice = pick(i.i * 3. + 2., .6 + .1 * i.s, -1.);
      // One garland passes in front while the other passes behind.
      float turnBy = i.s * 11. - uTime * 1.6 + i.i * 1.3;
      float side = sin(turnBy), front = cos(turnBy);
      float a = (i.n - .55 * side) * 2.5, b = (i.n + .55 * side) * 2.5;
      float one = exp(-a * a) * (.8 + .35 * front), two = exp(-b * b) * (.8 - .35 * front);
      // Both are made of grains, each with its own twinkle.
      vec2 cell = floor(i.p * 58.);
      float h = hash(cell), grain = .62 + .5 * h + 1.5 * step(.86, h) * (.5 + .5 * sin(uTime * (2. + 5. * fract(h * 91.)) + h * 300.));
      vec3 col = warm * (.58 + 1.1 * one * grain) + ice * 1.05 * two * grain;
      col += vec3(1., .93, .8) * (.35 * one * two + .6 * crest(i.p.x, .45) + .25 * uFlash * one);
      // The sparkler itself burns white, and its trail cools behind it.
      col = mix(col, vec3(1.25, 1.15, .95), exp(-max(t, 0.) * 9.) * step(uEnter, .999) * (1. - .6 * abs(i.n)));
      float s = solid(i, .012) * here;
      return vec4(col * s, s * .94);
    }`,
    mote: `${fit}
    void mote(inout Mote m) {
      float n = max(uLine.y, 1.), len = letter(m.i).w;
      float t = (uEnter * 1.36 - m.i / n) / .36 * (len + .08) - m.s;
      vec2 fly = m.rnd - .5;
      float gone = sat(uExit * 1.5 - .1 - .75 * m.at);
      // Above the words, and always inside the frame.
      vec2 star = vec2(uLine.x * .5, uLine.w < 1.5 ? min(1.12, (uPath[16].y - .1 * uStage.y) / uStage.w) : .8);
      float hot = fract(m.id * 61.7);
      m.color.rgb = mix(vivid(strand(m.i * 3. + 7. * floor(m.rnd.x * 4.), m.rnd.y, 0.), 1.), vec3(1., .94, .82), .45);
      if (m.id < .002) {
        // The star the lights run into.
        m.p = star;
        m.size = 170. * ramp(.45, .85, uExit) * (1. - ramp(.86, 1., uExit));
        m.color = vec4(1., .86, .56, uExit > .4 ? 1. : 0.);
        m.kind = 1.;
      } else if (gone > 0.) {
        float e = gone * gone * (3. - 2. * gone);
        float wide = (1. - e) * abs(m.home.x - star.x), spin = m.home.x > star.x ? 0. : 3.1416;
        spin += 7.5 * e;
        vec2 round_ = star + vec2(cos(spin) * (wide + .5 * sin(3.1416 * e)), .28 * sin(spin) * sin(3.1416 * e) + (m.home.y - star.y) * (1. - e));
        m.p = round_ + fly * .3 * sin(3.1416 * e);
        m.color.a = sat(gone * 12.) * (1. - ramp(.9, 1., gone));
        m.size = 4.5 + 5. * hot * hot;
      } else if (t > 0. && t < 1.2 && uEnter < 1.) {
        // Sparks fly off its tip and fall.
        m.p = m.home + fly * vec2(1.5, 1.3) * sqrt(t + .001) - vec2(0., .6 * t * t);
        m.color.a = (1. - t / 1.2) * step(hot, .75);
        m.size = 6.5 - 3. * t;
      } else {
        float blink = pow(max(.001, sin(uTime * (1. + m.rnd.x) + m.id * 80.)), 18.);
        m.p = m.home + fly * .16;
        m.color.a = step(0., t) * blink * step(hot, .3 + .5 * uAir);
        m.size = 10. + 14. * m.rnd.y * m.rnd.y;
      }
      m.p = fit(m.p);
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float d = dot(uv, uv);
      float ray = exp(-min(abs(uv.x), abs(uv.y)) * mix(22., 34., kind)) * exp(-d * mix(5., 3.4, kind));
      return vec4(1, 1, 1, (exp(-d * mix(30., 60., kind)) + .3 * kind * exp(-d * 9.) + .7 * ray) * step(d, 1.));
    }`,
  },

  // The gilded name on the rounding board of the carousel. The letters come
  // round with it, ride up and down like the deer, and a comb plucks them.
  musicbox: {
    face: 'western',
    size: 1.4,
    perch: 1,
    tracking: 0.02,
    rise: 1.3,
    hold: 1.7,
    fall: 1.2,
    press: 0.2,
    motes: 700,
    solidMotes: true,
    pose: `${seat}
    void pose(inout Pose o) {
      float a = seat(o.at) * 1.5708;
      // Round the far side of a drum: slower towards its edge, and narrower.
      float from = o.mark.x - .5 * uLine.x;
      o.move.x = sin(a) * (drum() - sign(a) * from);
      o.size.x = max(.02, cos(a));
      o.alpha = ramp(.02, .25, cos(a));
      float ride = sin(uTime * 1.9 + o.i * 2.2);
      o.move.y = beyond(from + o.move.x) + .045 * ride * (.6 + .8 * uBass) + .12 * crest(o.mark.x, .45);
      o.angle = .035 * cos(uTime * 1.9 + o.i * 2.2);
    }`,
    under: `vec4 under(Ink i) {
      // Dark lacquer sets the gold off from the gold of the board.
      float shade = max(.88 * halo(i, .1), .94 * solid(i, .06));
      // A carved edge, one step behind the face.
      float thick = max(field(vField + vec2(-.018, -.022)).x, field(vField + vec2(-.034, -.042)).x);
      float side = sat(thick / i.aa + .5);
      vec3 wood = vivid(strand(i.i * 3. + 1., i.q.y, .3), .6) * .32;
      vec4 c = vec4(uBed * .1 * shade, shade);
      c = mix(c, vec4(wood, 1.), side);
      float rim = solid(i, .026);
      vec3 gold = mix(vec3(.86, .5, .14), vec3(1., .9, .55), sat(.5 + 1.1 * (i.q.y - .3) + .4 * sin(i.p.x * 5. - uTime * 1.3)));
      c = mix(c, vec4(gold * (1. + .8 * crest(i.p.x, .4)), 1.), rim);
      return c;
    }`,
    body: `vec4 body(Ink i) {
      vec3 normal = relief(i, .5);
      // The twist of a carousel pole runs through every letter.
      float turnBy = (i.q.y * 1.1 + i.q.x * .62) * 5.2 - uTime * .55 + i.i * .4;
      float t = abs(fract(turnBy) - .5) * 2.;
      float w = fwidth(turnBy) * 2. + .02;
      vec3 a0 = vivid(strand(i.i * 3. + 1., i.q.y * .7 + .2, i.n), 1.);
      a0 *= mix(a0, vec3(1.), .3);
      vec3 cream = mix(vec3(1., .93, .78), a0, .06);
      vec3 col = mix(a0, cream, ramp(.42 - w, .42 + w, t));
      // A gold cord lies in each seam.
      col = mix(col, vec3(1., .78, .35), ramp(.1 + w, .06, abs(t - .42)) * .8);
      col *= .66 + .5 * max(0., dot(normal, normalize(vec3(-.3, .8, .7))));
      col += shine(normal, lamp(i), 46.) * vec3(1., .95, .8) * (.5 + .7 * uFlash);
      col += vec3(1., .8, .45) * crest(i.p.x, .4) * .45;
      float a = solid(i, 0.);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // A plucked letter lets go of a note. The rest is confetti.
      float life = fract(m.id * 5.7 + uAge * (.22 + .1 * m.rnd.x));
      bool note = m.id < .03;
      vec2 sway = vec2(sin(life * 9. + m.id * 70.), 0.) * .14;
      if (note) {
        m.p = vec2(m.home.x, letter(m.i).z + .85 + .9 * life) + sway;
        m.color = vec4(vec3(1., .84, .45), ramp(0., .1, life) * (1. - ramp(.5, 1., life)) * step(m.rnd.y, .35 + .4 * uBass) * ramp(.9, 1., uEnter) * (1. - ramp(0., .5, uExit)));
        m.size = 22.;
        m.kind = 1. + step(.5, m.rnd.x);
        m.angle = .3 * sin(life * 6. + m.id * 30.);
      } else {
        float burst = max(uEnter < 1. ? uEnter * 1.3 - .3 - m.at * .7 : 0., uExit * 1.5 - .5 * m.at);
        float on = sat(burst * 10.) * (1. - ramp(.25, .8, burst));
        m.p = m.home + (m.rnd - vec2(.5, .3)) * vec2(1.6, 1.9) * burst - vec2(0., 1.1 * burst * burst) + sway * burst;
        m.color = vec4(vivid(strand(floor(m.id * 31.), m.rnd.y, 0.), .95), on * .95);
        m.size = 6. + 3. * m.rnd.x;
        m.angle = m.id * 90. + burst * 9.;
      }
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      if (kind < .5) return vec4(vec3(1.), step(abs(uv.x), .8) * step(abs(uv.y), .36));
      // A quaver, or two of them under one beam.
      float two = step(1.5, kind);
      vec2 a = uv - vec2(mix(-.18, -.5, two), -.55), b = uv - vec2(.38, -.45);
      a = turn(.4) * a; b = turn(.4) * b;
      float head = min(length(a * vec2(1., 1.45)), mix(9., length(b * vec2(1., 1.45)), two)) - .24;
      float stem = max(abs(uv.x - mix(.03, -.29, two)) - .055, abs(uv.y - .1) - .6);
      stem = min(stem, mix(9., max(abs(uv.x - .59) - .055, abs(uv.y - .2) - .6), two));
      float flag = max(abs(uv.y - .68 + mix(.9, -.12, two) * (uv.x - mix(.03, .15, two))) - .1, abs(uv.x - mix(.25, .15, two)) - mix(.25, .48, two));
      float d = min(head, min(stem, flag));
      vec3 dark = vec3(.3, .1, .06);
      return vec4(mix(vec3(1.), dark, ramp(-.02, .03, d)), ramp(.13, .08, d));
    }`,
  },
};
