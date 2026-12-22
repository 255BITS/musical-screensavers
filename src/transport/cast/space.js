// Title casts, see README.md.

// Read the letter somewhere else than under this pixel, without wandering
// into the plate of its neighbour. o is where the shape has moved to, in ems.
const moved = `
vec4 inkAt(vec2 o) {
  vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
  return field(clamp(vField - vec2(o.x, -o.y), box.xy + .012, box.xy + box.zw - .012));
}
`;
// The warmer or the cooler of two strands. Every scene paints its own reds and
// blues, this only decides which of them goes where.
const sorted = `
// Strands carry the light of a scene, which is often close to white. Take out
// the part that all channels share to get at its colour.
vec3 rich(vec4 c, float k) {
  float low = min(c.r, min(c.g, c.b)) * k, high = max(c.r, max(c.g, c.b));
  return (c.rgb - low) / max(.06, high - low);
}
float warmth(vec3 c) { return (c.r - c.b) / max(.1, max(c.r, max(c.g, c.b))); }
vec3 warmer(vec3 a, vec3 b, float warm) {
  return mix(a, b, ease(.5 + 2.6 * (warmth(b) - warmth(a)) * warm));
}
`;

// A brass letter on its post. The word comes along the limb like a train of
// planets, every plate still turning on its axis, and leaves the same way.
const gears = `
struct Gear { float go, yaw, swing, seen; };
Gear gear(float i) {
  float lag = .5 * (1. - i / max(uLine.y - 1., 1.));
  float a = sat(uEnter * 1.5 - lag), z = sat(uExit * 1.5 - lag);
  float far = uLine.x * .5 + 1.6, late = 1. - a;
  Gear g;
  g.go = far * (z * z * z - late * late * late);
  g.yaw = 5.6 * late * late + 5. * z * z + .3 * sin(uTime * .55 + i * .8);
  g.swing = .42 * late * sin(a * 15.) - .5 * z * z;
  g.seen = ramp(.02, .3, a) * (1. - ramp(.62, .98, z));
  return g;
}
`;

// Two rows on a ringlet share the height of one, unless the length of the line
// has already made them small.
const stack = `
vec2 stack(vec2 p) {
  float k = uLine.w > 1.5 ? mix(.7, .98, ramp(4.5, 7., uLine.x)) : 1.;
  return vec2((p.x - uLine.x * .5) * k + uLine.x * .5, p.y * k + 1. - k);
}
`;

// The far end of the tunnel, in ems on the line of the title.
const vanish = `
vec2 vanish() {
  vec2 v = uStage.xy * .5 - place(vec2(0));
  return vec2(v.x, -v.y) / uStage.w;
}
// Speed of letter i towards us: 1 while it arrives, -1 while it leaves.
vec2 flight(float i) {
  float lag = .42 * i / max(uLine.y - 1., 1.);
  return vec2(sat(uEnter * 1.42 - lag), sat(uExit * 1.42 - lag));
}
`;

export const space = {
  // Engraved brass, a scale cut into every stroke, standing on the graduated
  // limb behind the machine and lit from below by its lamp.
  orrery: {
    face: 'engraved',
    upper: true,
    tracking: 0.03,
    size: 1.12,
    perch: 1,
    arc: 0.1,
    rise: 1.35,
    hold: 1.7,
    fall: 1.2,
    press: 0.12,
    motes: 700,
    solidMotes: true,
    pose: `${gears}
    void pose(inout Pose o) {
      Gear g = gear(o.i);
      float kick = crest(o.mark.x, .5);
      o.move = vec2(g.go, .035 * kick);
      o.pivot = vec2(0, -.12);
      o.angle = g.swing + .012 * sin(uTime * .9 + o.i * 1.7);
      // A plate that turns about its post is only seen narrower.
      float c = cos(g.yaw + .75 * kick);
      o.size.x = sign(c) * max(.06, abs(c));
      o.alpha = g.seen;
    }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      // Two rows are as large as the sky over the limb allows, in ems of one.
      if (uLine.w > 1.5) {
        float sky = uPath[16].y / max(1., length(uPath[16].zw));
        float k = clamp((sky * .94 - .12) / 1.88, .66, .92);
        p = vec2((p.x - uLine.x * .5) * k + uLine.x * .5, (p.y + .53) * k - .05);
      }
      return p + vec2(0, .15);
    }`,
    lib: `${gears}${moved}${sorted}
    vec3 brass(Ink i) {
      vec4 a = strand(i.i * 5. + 1., i.p.y * .22 + uTime * .01, i.q.x * .5), b = strand(i.i * 5. + 9., i.p.y * .2, i.q.x * .5);
      return mix(warmer(rich(a, .3), rich(b, .3), 1.), uTone, .55);
    }`,
    under: `vec4 under(Ink i) {
      Gear g = gear(i.i);
      float shade = .74 * halo(i, .13);
      vec4 c = vec4(uBed * .12 * shade, shade);
      vec3 metal = brass(i);
      // The post, and the ball that runs on the limb.
      float w = i.aa;
      float post = sat((.017 - abs(i.q.x)) / w + .5) * step(-.17, i.q.y) * step(i.q.y, .32);
      float round_ = sqrt(max(0., 1. - squared(i.q.x / .017)));
      c = mix(c, vec4(metal * (.2 + .55 * round_), 1.), post);
      vec2 b = (i.q - vec2(0, -.15)) / .042;
      float ball = sat((1. - length(b)) * .042 / w + .5);
      c = mix(c, vec4(metal * (.3 + .7 * sat(.5 + .6 * b.y - .2 * b.x)) + pow(max(0., 1. - length(b - vec2(-.25, .4))), 3.), 1.), ball);
      // Thickness of the plate: its edge is copper and turned away.
      vec2 off = vec2(.012 * sign(cos(g.yaw)) * (1. + 2. * sin(g.yaw)), -.013);
      float d = -1., depth = 0.;
      for (int j = 1; j < 5; j++) {
        float e = inkAt(off * float(j)).x;
        if (e > d) { d = e; depth = float(j); }
      }
      float edge = sat(d / w + .5);
      vec3 side = metal * vec3(.62, .42, .34) * (.75 - .11 * depth) + uLight * .1 * sat(-lamp(i).y);
      return mix(c, vec4(side, 1.), edge);
    }`,
    body: `vec4 body(Ink i) {
      Gear g = gear(i.i);
      vec3 metal = brass(i);
      vec3 normal = relief(i, .12);
      // Turned on a lathe: fine circles round the middle of each letter.
      float r = length(i.q - vec2(0, .35));
      float cut = noise(vec2(r * 90., i.i * 7. + 3. * atan(i.q.y - .35, i.q.x)));
      normal = normalize(normal + vec3(sin(g.yaw + .75 * crest(i.p.x, .5)) * .7, .12 * (cut - .5), 0));
      vec3 l = lamp(i);
      float day = .5 + .62 * dot(normal, l);
      vec3 col = metal * (.36 + .72 * day) * (.86 + .28 * cut);
      col += (shine(normal, l, 22.) * .9 + shine(normal, vec3(-.35, .6, .75), 60.)) * mix(vec3(1, .93, .8), uLight, .3);
      // A gleam that goes round with the gears.
      float sweep = pow(sat(.5 + .5 * cos(i.p.x * .9 - i.p.y * .8 - uTime * .7)), 24.);
      col += vec3(1, .95, .82) * sweep * (.35 + .3 * cut);
      // The scale: a line inside the edge and divisions up to it.
      float line = 1. - smoothstep(.0, 1., abs(i.d - .026) / max(.005, i.aa));
      float n = i.s / .06, big = step(mod(floor(n), 5.), .5);
      float tick = 1. - smoothstep(0., 1., abs(fract(n) - .5) * .06 / max(.0055, i.aa) - .2);
      tick *= step(0., i.d) * (1. - ramp(.0, .006, i.d - mix(.022, .05, big)));
      col = mix(col, uBed * .3 + metal * .1, .62 * max(line * .8, tick));
      col += vec3(1, .97, .9) * (1. - ramp(.0, .012, i.d)) * (.25 + .4 * day);
      col *= 1. + .5 * uFlash * crest(i.p.x, .8) + .12 * uBass;
      float a = solid(i, 0.);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      float n = floor(m.id * 700.);
      float show = ramp(.1, .6, uEnter) * (1. - ramp(.35, .95, uExit));
      vec4 c = strand(floor(m.rnd.x * 32.), m.rnd.y, 0.);
      float wide = uLine.x + 1.4;
      if (n < 9.) {
        // Enamel planets run along the limb below the name, the small ones faster.
        float big = hash(n + 3.), speed = mix(.34, .12, big) * (mod(n, 2.) < 1. ? 1. : -1.);
        float x = mod(n * wide * .618 + speed * (uTime + 1.4 * uBass) + 9. * wide, wide);
        m.p = vec2(x - .7, 0.);
        m.color = vec4(vivid(c, 1.), show * ramp(0., .3, x) * ramp(0., .3, wide - x));
        m.size = mix(6., 12., big);
        m.kind = 1.;
        return;
      }
      // The dotted belt that every ring of the machine carries.
      float lane = m.rnd.y * 2. - 1.;
      float x = mod(m.id * wide * 37. + (.1 + .07 * lane) * uTime, wide);
      m.p = vec2(x - .7, .07 * lane * abs(lane) + .012 * sin(x * 9. + uTime));
      m.p.y += .5 * crest(x - .7, .5) * m.rnd.x * m.rnd.x;
      m.color = vec4(vivid(c, .9), .55 * show * ramp(0., .5, x) * ramp(0., .5, wide - x));
      m.size = 1.4 + 1.3 * m.rnd.x;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      if (kind < .5) return vec4(1, 1, 1, exp(-3.4 * r * r) * step(r, 1.));
      float day = .28 + .72 * sat(.45 - .75 * uv.y + .2 * uv.x);
      float spot = exp(-14. * dot(uv - vec2(-.2, .42), uv - vec2(-.2, .42)));
      return vec4(vec3(day) + .8 * spot, 1. - smoothstep(.86, 1., r));
    }`,
  },
  // Gas in orbit. The word arrives as a disc that turns too fast to read,
  // uncoils into a line, amber where it flees and blue where it comes at you,
  // bends around a small black hole on the beat, and ends inside one.
  pulsar: {
    face: 'marquee',
    size: 1.4,
    tracking: 0.02,
    arc: 0,
    rise: 1.5,
    hold: 1.7,
    fall: 1.35,
    press: 0.5,
    twist: 0.7,
    motes: 2200,
    solidMotes: true,
    // This face has a word space of .11 em, and sets a round letter after an o
    // nearly as far away. Open the first, close the second, and keep the row in
    // the middle.
    pose: `void pose(inout Pose o) {
      float before = 0., all = 0.;
      for (float j = 1.; j < uLine.y; j++) {
        vec4 a = letter(j - 1.), b = letter(j);
        if (abs(a.z - o.mark.z) + abs(b.z - o.mark.z) > .1) continue;
        float gap = b.x - a.x - .5 * (a.y + b.y);
        float more = gap > .12 ? .17 : gap > .08 ? -.055 : 0.;
        all += more;
        if (j <= o.i) before += more;
      }
      o.move.x = before - .5 * all;
    }`,
    warp: `vec2 warp(vec2 p, Pose o) {
      vec2 c = vec2(uLine.x * .5, .34);
      vec2 q = p - c;
      // A disc that opens: its curvature goes to zero and the line is straight.
      float k = 1. - ease(uEnter * 1.04);
      if (k > .0005) {
        float R0 = max(.75, uLine.x / 6.1), R = R0 / k;
        float a = q.x / R - 8.5 * k * k;
        vec2 ring = vec2(sin(a) * (R + q.y), cos(a) * (R + q.y) - R + R0 * k);
        ring.y *= mix(1., .3, ease(k * 1.4));
        q = ring;
      }
      // The lens that crosses on a beat pushes everything out to its ring.
      vec2 hole = vec2((mix(-.2, 1.2, uWave.x) - .5) * uLine.x, 0.);
      float E = .3 * step(.001, uWave.y) * sin(PI * sat(uWave.x)) * uTake.w;
      vec2 d = q - hole;
      float r = max(length(d), .001);
      q = hole + d / r * .5 * (r + sqrt(r * r + 4. * E * E));
      // Tides: the near end falls first, long and thin, round and round.
      if (uExit > 0.) {
        r = max(length(q), .001);
        float f = sat(uExit * 1.7 - .7 * r / max(1., uLine.x * .55));
        float a = atan(q.y, q.x) + 2.6 * f * f / (.25 + r * (1. - f));
        r *= pow(1. - f, 1.6);
        q = vec2(cos(a), sin(a) * mix(1., .55, ease(uExit * 2.))) * r;
      }
      return c + q;
    }`,
    lib: `${sorted}
    // Beaming: the side that comes towards you is hotter, brighter, bluer.
    float beam(float at) { return at * 2. - 1.; }
    vec3 gas(Ink i, float n) {
      float lane = floor(i.i * 3. + 2. * sign(i.n));
      float t = uTime * (1.1 + .5 * uBass);
      vec4 a = strand(lane, i.s * .22 - t * .5, n), b = strand(lane + 11., i.s * .22 - t * .43, n);
      vec3 c = warmer(rich(a, .7), rich(b, .7), -beam(i.at));
      // What flees from us keeps its grain and loses its blue.
      return mix(c, (.45 + .6 * lum(c)) * vec3(1.12, .46, .24), .85 * ease(1.1 - 1.7 * i.at));
    }`,
    under: `vec4 under(Ink i) {
      float shade = .9 * min(1., 1.5 * halo(i, .11));
      vec3 col = gas(i, 0.) * (.34 * halo(i, .05) + .16 * halo(i, .17)) * (.8 + .5 * uBass + .5 * i.at);
      return vec4(uBed * .08 * shade + col, shade);
    }`,
    body: `vec4 body(Ink i) {
      vec3 c = gas(i, i.n * .7);
      float t = uTime * 2.4;
      // Filaments: long grains of light overtaking each other.
      float lane = i.i * 5. + floor((i.n + 1.) * 1.5);
      float run = noise(vec2(i.s * 5. - t * 2., lane)) * .7 + .5 * noise(vec2(i.s * 14. - t * 3.1, lane + 9.));
      float hot = pow(run, 2.2) * (1. + .6 * uAir) + .9 * crest(i.p.x, .6);
      float core = exp(-i.n * i.n * 1.6);
      vec3 col = c * (.72 + .5 * core) + mix(vec3(1, .82, .6), vec3(.82, .93, 1), i.at) * hot * .62 * core;
      col *= mix(.95, 1.12, i.at) * (1. + .35 * uFlash);
      float a = solid(i, .004);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      vec2 c = vec2(uLine.x * .5, .34);
      float n = floor(m.id * 2200.);
      float show = ramp(0., .3, uEnter) * (1. - ramp(.8, 1., uExit));
      float k = 1. - ease(uEnter);
      float open = sin(PI * sat(uWave.x)) * step(.001, uWave.y);
      if (n < 1.) {
        // The hole itself. It also swallows the end of the word.
        float end = ramp(.1, .55, uExit) * (1. - ramp(.86, 1., uExit));
        float E = max(.3 * open * step(uExit, 0.), .42 * end);
        m.p = uExit > 0. ? c : c + vec2((mix(-.2, 1.2, uWave.x) - .5) * uLine.x, 0.);
        m.size = E * 3. * uStage.w / max(.7, uStage.y / 720.);
        // Small, it would look like a mark next to the word.
        m.color = vec4(1, 1, 1, ramp(.1, .2, E));
        m.kind = 1.;
        return;
      }
      vec4 g = strand(floor(m.rnd.x * 32.), m.rnd.y, 0.);
      // Embers keep to flat orbits round the word, and fall in with it.
      float R = uLine.x * .5 + .15 + 1.1 * m.rnd.x * m.rnd.x;
      float fall = ease(uExit * 1.5 - .5 * m.rnd.x);
      float a = TAU * m.rnd.y + uTime * 2.2 / R + 7. * fall * fall - 5. * k * k;
      R *= mix(1., .4, k) * pow(1. - fall, 1.4) + .02;
      m.p = c + vec2(cos(a), sin(a) * .2) * R + vec2(0, .05 * (hash(n) - .5));
      float near = .5 - .5 * sin(a);
      m.color = vec4(mix(vivid(g, .95), vec3(1), .25), show * (.12 + .75 * near * near) * step(m.id, .7));
      m.angle = atan(cos(a) * .2, -sin(a));
      m.size = 3.6 + 2.4 * near;
      m.kind = 2.;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r = length(uv);
      if (kind > 1.5) return vec4(1, 1, 1, exp(-3. * uv.x * uv.x - 26. * uv.y * uv.y) * step(r, 1.));
      // Shadow, photon ring, and the disc in front of it.
      float hole = 1. - smoothstep(.5, .56, r);
      float ring = exp(-squared((r - .58) * 26.)) + .3 * exp(-abs(r - .56) * 9.) * smoothstep(.48, .56, r);
      float disc = exp(-squared((uv.y + .06) * 15.)) * exp(-3.2 * uv.x * uv.x) * smoothstep(1., .8, r);
      vec3 col = mix(vec3(1, .66, .3), vec3(.62, .82, 1), sat(.5 + .8 * uv.x)) * 1.5;
      float light = min(1., (ring + .8 * disc) * smoothstep(1., .75, r));
      return vec4(col * light, max(hole, light));
    }`,
  },
  // Ringlets that stand up out of the ring and read as letters, bright ice in
  // the shadow they make for themselves. They come and go as ringlets do: the
  // inner ones always a little faster than the outer ones.
  rings: {
    face: 'wide',
    size: 1.3,
    perch: 1,
    rise: 1.4,
    hold: 1.8,
    fall: 1.3,
    press: 0.15,
    motes: 2600,
    warp: `${stack}
    vec2 warp(vec2 p, Pose o) {
      p = stack(p);
      // Shear along the orbit: one side of the ring overtakes the other.
      float k = 1. - ease(uEnter), z = uExit * uExit * uExit;
      float speed = 1. + 1.5 * (p.y - .3);
      p.x += (z - k * k) * speed * (1.4 + uLine.x * .45);
      p.x = mix(p.x, uLine.x * .5 + (p.x - uLine.x * .5) * 1.7, .6 * (k * k + z));
      // A density wave rolls through on the beat.
      p.y += .055 * crest(p.x, .9) * sin(9. * p.x - 4. * uTime);
      return p;
    }`,
    lib: `${moved}
    const float lanes = 21.;
    // Every ringlet is a little early or late until the word has formed.
    float slip(float lane) {
      float k = 1. - ramp(.35, 1., uEnter), z = ramp(0., .7, uExit);
      return (hash(lane + 40.) - .5) * .6 * (k + z);
    }
    float there(float lane, float at) {
      float h = hash(lane + 7.);
      return ramp(.12 + .3 * h, .42 + .4 * h, uEnter) * (1. - ramp(.34 + .36 * h, .56 + .4 * h, uExit));
    }`,
    under: `vec4 under(Ink i) {
      float open = ramp(.05, .5, uEnter) * (1. - ramp(.5, 1., uExit));
      // Dark enough to lift the word off the ice, and gone before anyone sees
      // where it ends.
      float shade = .93 * min(1., 1.6 * halo(i, .1)) * open;
      // A few ringlets run on behind the letters.
      float lane = floor(i.p.y * lanes), h = hash(lane + 61.);
      float across = fract(i.p.y * lanes) * 2. - 1.;
      vec3 ice = vivid(strand(floor(i.p.y * 2.6) + 4., i.p.x * .16 - uTime * .06, 0.), .8);
      float line = step(.35, h) * (.1 + .8 * h * h * h) * (1. - across * across);
      line *= halo(i, .15) * ramp(-.04, -.14, i.d) * open;
      return vec4(uBed * .1 * shade + ice * line, max(shade, .5 * line));
    }`,
    body: `vec4 body(Ink i) {
      float y = i.p.y * lanes, lane = floor(y), across = fract(y) * 2. - 1.;
      // While it moves, a ringlet draws the letter out into a dash of ice.
      float off = slip(lane), drawn = .65 * abs(off) + .001;
      float d = inkAt(vec2(off, 0)).x;
      d = max(d, max(inkAt(vec2(off + drawn, 0)).x, inkAt(vec2(off - drawn, 0)).x) - .004);
      float on = there(lane, i.at);
      // The strands are the ringlets of this very planet, laid along the orbit.
      float orbit = i.p.x * .16 - uTime * (.05 + .05 * i.p.y) + hash(lane) * 2.;
      vec4 c = strand(floor(i.p.y * 2.6) + 4., orbit, fract(i.p.y * 2.6) * 2. - 1.);
      // Fresh ice: much paler than the ring it stands on.
      vec3 ice = mix(vivid(c, .9), vec3(1, .97, .92), .4);
      float grain = .84 + .3 * hash(lane + 3.);
      float round_ = sqrt(max(0., 1. - .8 * across * across));
      vec3 col = ice * grain * (.62 + .46 * round_);
      // Sun from the upper left: one edge of the cut catches it.
      float lit = inkAt(vec2(off + .012, -.012)).x - inkAt(vec2(off - .012, .012)).x;
      col += vec3(1, .97, .9) * (.6 * sat(-lit * 34.) - .16 * sat(lit * 34.)) * (1. - ramp(.0, .05, d));
      // Glitter turns with the ice.
      vec2 g = vec2((i.p.x - uTime * .16) * 26., y * 1.6);
      float spark = step(.955, hash(floor(g))) * exp(-9. * dot(fract(g) - .5, fract(g) - .5));
      col += spark * (1. + 2. * uAir);
      float wave = pow(sat(.5 + .5 * cos(i.p.x * 1.3 - uTime * .9 + i.p.y)), 8.);
      col *= 1. + .22 * wave + .6 * crest(i.p.x, .7) + .2 * uFlash;
      float a = sat((d + .008) / i.aa + .5) * on;
      return vec4(col * a, a);
    }`,
    mote: `${stack}
    void mote(inout Mote m) {
      // Loose ice, streaming along its own orbit before, after and on a beat.
      float k = 1. - ease(uEnter * 1.1), z = ease(uExit * 1.1);
      float loose = max(k, z), speed = 1. + 1.5 * (m.home.y - .3);
      float drift = fract(m.rnd.x + uTime * (.05 + .05 * m.rnd.y) * speed);
      vec2 rest = m.home + vec2(1.5 * (drift - .5), .09 * (m.rnd.y - .5));
      m.p = rest + vec2((z - k) * speed * (2. + 5. * m.rnd.y), .22 * loose * (m.rnd.x - .5));
      m.p = stack(m.p);
      float hit = crest(m.p.x, .5);
      m.p.y += .3 * hit * (m.rnd.y - .3);
      vec4 c = strand(floor(m.home.y * 2.6) + 4., m.rnd.x * 2., m.rnd.y * 2. - 1.);
      float blink = pow(sat(.5 + .5 * sin(uTime * (1. + 2. * m.rnd.y) + m.id * 900.)), 4.);
      float seen = ramp(0., .16, uEnter) * (1. - ramp(.74, 1., uExit)) * sin(PI * drift);
      m.color = vec4(mix(vivid(c, 1.), vec3(1), .35), seen * mix(.3 * blink + .8 * hit, .8, loose) * step(m.id, .35 + loose));
      m.size = 1.5 + 2.2 * m.rnd.x * m.rnd.x;
    }`,
  },
  // Nothing but stars: they fall inwards along the arms of a small galaxy until
  // the arms are strokes, and the word winds up into a galaxy again.
  stardust: {
    face: 'italic',
    size: 1.5,
    tracking: 0.01,
    tilt: 0.05,
    rise: 1.7,
    hold: 1.7,
    fall: 1.5,
    press: 0.35,
    twist: -0.5,
    motes: 4000,
    lib: `${sorted}
    // Old gold stars in the middle of the word, young blue ones at its ends.
    vec3 gas(Ink i, float k) {
      float core = 1. - 2. * abs(i.at - .5);
      vec4 a = strand(i.i * 3. + 2., i.s * .3 + uTime * .03, i.n), b = strand(i.i * 3. + 17., i.s * .24 - uTime * .02, i.n);
      vec3 c = mix(warmer(rich(a, k), rich(b, k), core * 1.6 - .6), rich(a, k), .2);
      return mix(c, vec3(1, .8, .5) * (.4 + .7 * lum(c)), .5 * ease(core * 1.3 - .35));
    }
    // Stars in cells. One that is born in a letter is drawn whole, also where it
    // shines over the edge. Returns light and a random number of the star.
    vec2 stars(Ink i, float cells, float seed, float chance) {
      vec2 g = i.q * cells + vec2(i.i * 17., seed), id = floor(g);
      float h = hash(id + seed);
      vec2 at = .5 + .34 * vec2(sin(h * 40. + uTime * .5), cos(h * 71. + uTime * .4));
      vec2 off = (id + at - g) / cells;
      float home = field(vField + vec2(off.x, -off.y)).x;
      float inside = ramp(-.012, .02, home) * step(h, chance);
      float r = length(off) * cells;
      float big = .35 + .65 * pow(fract(h * 57.), 3.);
      float light = exp(-r * r * 26. / (big * big)) + .3 * exp(-r * 7. / big);
      float blink = .72 + .28 * sin(uTime * (1. + 3. * fract(h * 13.)) + h * 90.);
      return vec2(light * inside * big * blink, fract(h * 91.));
    }
    float born(Ink i) {
      float far = length((i.p - vec2(uLine.x * .5, .3)) / vec2(uLine.x * .5, 1.));
      return ramp(.52 + .22 * far, .8 + .2 * far, uEnter) * (1. - ramp(.34 - .3 * far, .62 - .3 * far, uExit));
    }`,
    under: `vec4 under(Ink i) {
      float b = born(i);
      vec3 c = gas(i, .5);
      float cloud = noise(i.p * 3.4 + uTime * .06);
      float shade = .8 * halo(i, .1) * b;
      vec3 glow = c * (.4 * halo(i, .045) + .2 * cloud * halo(i, .1)) * b * (.75 + .6 * uBass);
      return vec4(uBed * .06 * shade + glow, shade);
    }`,
    body: `vec4 body(Ink i) {
      // Arms: the gas turns from the core of the stroke to its rim.
      float cloud = noise(i.p * 5.5 + vec2(uTime * .08, 0)) * .6 + .4 * noise(i.p * 13. - uTime * .1);
      vec3 c = gas(i, .55);
      float core = exp(-i.n * i.n * 2.4);
      vec3 col = c * (.42 + .5 * cloud + .4 * core);
      vec2 s1 = stars(i, 11., 3., .9), s2 = stars(i, 23., 11., .8), s3 = stars(i, 42., 29., .6);
      vec3 warm = mix(vec3(1, .93, .8), vec3(.84, .91, 1), s1.y);
      vec3 light = warm * s1.x * 1.35 + mix(vec3(1), c, .5 * s2.y) * s2.x * .95 + mix(vec3(1), c, .65) * s3.x * .7;
      // A density wave: where it passes, stars are born.
      float wave = pow(sat(.5 + .5 * cos(i.p.x * 1.2 - uTime * .8)), 6.);
      light *= 1. + .7 * wave + 1.6 * crest(i.p.x, .7) + .5 * uFlash;
      // The rim is a dusting, not an outline.
      float edge = sat((i.d + .024 * (cloud - .35)) / max(.016, i.aa) + .5);
      float a = edge * (.86 + .14 * core);
      float b = born(i);
      return vec4((col * a + light) * b, sat(a + .3 * lum(light)) * b);
    }`,
    mote: `void mote(inout Mote m) {
      vec2 c = vec2(uLine.x * .5, .3);
      const float flat_ = .42;
      vec2 loose = hash2(m.id * 7919.3);
      float arm = floor(m.rnd.x * 3.);
      float d = pow(loose.x, .8) * .96 + .04;
      float wide = max(1.7, uLine.x * .42);
      // Where this star sits in the galaxy, and where in the word.
      vec2 to = (m.home - c) / vec2(1, flat_);
      float r1 = length(to), a1 = atan(to.y, to.x);
      float leaving = step(.0001, uExit);
      float spin = uTime * .5 + (leaving > .5 ? 5. * uExit : 0.);
      float r0 = wide * d * (1. + .5 * leaving * uExit);
      float a0 = arm * TAU / 3. - 2.9 * log(d + .14) - spin + (loose.y - .5) * (loose.y * 9. - floor(loose.y * 9.)) * (.75 + .3 / (d + .3));
      float q = leaving > .5 ? 1. - ramp(0., 1., uExit * 1.75 - .55 * m.rnd.y) : ramp(0., 1., uEnter * 1.62 - .62 * mix(loose.y, d, .75));
      // The short way round, plus a part of a turn.
      float turn_ = mod(a1 - a0 + PI, TAU) - PI;
      float a = a0 + turn_ * q, r = mix(r0, r1, q * q);
      a += 1.4 * sin(PI * q) * (leaving > .5 ? 1. : -1.);
      m.p = c + vec2(cos(a), sin(a) * flat_) * r;
      vec4 s = strand(m.i * 3. + 2. + floor(m.rnd.y * 3.), m.s * .4, m.n);
      float hot = exp(-3.4 * d);
      vec3 tint = mix(vivid(s, 1.), vec3(1, .86, .62), mix(hot, .3, q));
      float blink = .6 + .4 * sin(uTime * (1. + 4. * m.rnd.y) + m.id * 700.);
      float show = leaving > .5 ? 1. - ramp(.62, 1., uExit) : ramp(0., .22, uEnter);
      bool giant = m.id < .012;
      m.kind = giant ? 1. : 0.;
      m.size = giant ? 15. + 12. * m.rnd.y + 16. * crest(m.p.x, .5) : (1.7 + 2.6 * loose.y * loose.y) * mix(1.5, 1., q) + .8 * crest(m.p.x, .5);
      m.color = vec4(giant ? mix(tint, vec3(1), .5) : tint, show * blink * (giant ? .95 : mix(1., .5, q)));
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float r2 = dot(uv, uv);
      if (kind < .5) return vec4(1, 1, 1, exp(-3.4 * r2) * step(r2, 1.));
      float spikes = exp(-22. * min(abs(uv.x), abs(uv.y))) * exp(-3.4 * sqrt(r2));
      return vec4(1, 1, 1, (exp(-r2 * 46.) + .75 * spikes + .16 * exp(-r2 * 9.)) * smoothstep(1., .6, sqrt(r2)));
    }`,
  },
  // Light with a speed. Every letter leaves the far end of the tunnel by itself,
  // squeezed to blue while it comes, white when it stands, and is stretched to
  // red as it falls back. Dark lines in its spectrum move with it.
  redshift: {
    face: 'orbit',
    size: 1.3,
    tracking: 0.03,
    rise: 1.25,
    hold: 1.6,
    fall: 1.1,
    press: 0.4,
    motes: 1500,
    warp: `${vanish}
    vec2 warp(vec2 p, Pose o) {
      vec2 v = vanish(), f = flight(o.i);
      float far = 1. - f.x;
      float z = 1. + 46. * far * far * far - .5 * sin(PI * f.x) * f.x * f.x;
      z += 60. * f.y * f.y * f.y;
      // The bass pulls the whole line a little nearer.
      z -= .035 * uBass + .05 * crest(p.x, .7);
      return v + (p - v) / z;
    }`,
    lib: `${vanish}${moved}${sorted}
    float speed(float i) { vec2 f = flight(i); return 1. - f.x * f.x * f.x - ease(f.y * 2.6); }
    vec3 shifted(vec3 c, float v) {
      float l = max(lum(c), .3);
      vec3 blue = l * vec3(.2, .72, 1.9), red = l * vec3(2., .3, .2);
      return v > 0. ? mix(c, blue, .95 * v) : mix(c, red, -v);
    }
    // The tunnel is busy, so a word that stands is nearly white: one calm sweep
    // from the end that comes nearer to the one that falls back.
    vec3 spectrum(Ink i, float x, float v) {
      vec4 a = strand(1., x, i.n * .4), b = strand(13., x * .8 + .3, i.n * .4);
      float wave = crest(i.p.x - .35, .5) - crest(i.p.x + .35, .5), still = 1. - abs(v);
      vec3 c = mix(warmer(rich(a, .6), rich(b, .6), -v), vec3(1), .62 * still);
      return shifted(c, clamp(v + .24 * still * (1. - 2. * i.at) + .5 * wave, -1., 1.));
    }`,
    under: `vec4 under(Ink i) {
      vec2 f = flight(i.i);
      float seen = ramp(0., .3, f.x) * (1. - ramp(.6, .97, f.y)), v = speed(i.i);
      float shade = .9 * min(1., 1.5 * halo(i, .12));
      // The sides run back towards the end of the tunnel, as far as the light
      // of the letter has got.
      vec2 back = (vanish() - i.p) * (.012 + .012 * uBass + .03 * abs(v));
      float step_ = min(length(back), .085);
      back *= step_ / max(.001, length(back));
      // How far behind the face this point of the side lies, 0..1.
      float deep = 9.;
      for (int j = 1; j < 5; j++) {
        float d = inkAt(back * float(j)).x;
        if (d > -.5 * i.aa) deep = min(deep, float(j) - sat(d / step_));
      }
      float depth = sat(1. - deep * .235) * step(deep, 8.);
      vec2 w = i.p - vanish();
      float ray = atan(w.y, w.x);
      float grain = .55 + .6 * noise(vec2(ray * 90., .5)) + .4 * noise(vec2(ray * 260., 3.5));
      vec3 c = spectrum(i, i.p.x * .07, v);
      vec3 side = c * c * (.08 + .5 * depth * depth) * grain * step(deep, 8.);
      vec3 glow = c * (.2 * halo(i, .045) + .07 * halo(i, .16)) * (.8 + .7 * uBass);
      float a = max(shade, step(deep, 8.) * .94);
      return vec4(uBed * .1 * a + side + glow, a) * seen;
    }`,
    body: `vec4 body(Ink i) {
      vec2 f = flight(i.i);
      float seen = ramp(0., .3, f.x) * (1. - ramp(.6, .97, f.y)), v = speed(i.i);
      vec3 c = spectrum(i, i.p.x * .07 + uTime * .03, v);
      // Pulses run through the tunnel from the far end, and through the letters.
      vec2 w = i.p - vanish();
      float pulse = pow(sat(.5 + .5 * cos(length(w) * 1.9 - uTime * 3.)), 6.);
      vec3 col = mix(c, vec3(1), .16 * (1. - abs(v))) * (.92 + .16 * i.p.y) + c * .25 * pulse;
      // Absorption lines, displaced by the speed.
      float x = (i.p.x - .42 * v - .2 * crest(i.p.x, .8)) / .105, id = floor(x), h = hash(id + 5.);
      float line = (1. - smoothstep(.0, 1., abs(fract(x) - .5) * .105 / max(.007 + .008 * h, i.aa * .8))) * step(.74, h);
      col = mix(col, uBed * .25 + c * .16, line * (.5 + .3 * abs(v)) * ramp(.018, .03, i.d));
      // A lit rim, like the frames of the tunnel.
      float rim = 1. - ramp(.008, .022, i.d);
      col = mix(col, mix(c, vec3(1), .75) * 1.15, rim);
      col *= 1. + .4 * uFlash + .5 * crest(i.p.x, .6) + .8 * abs(v);
      float a = solid(i, 0.);
      return vec4(col * a, a) * seen;
    }`,
    mote: `${vanish}
    void mote(inout Mote m) {
      vec2 v = vanish(), f = flight(m.i), w = m.home - v;
      // Streaks on the lines of sight that pass through the letters.
      float t = fract(m.rnd.x + uTime * (.22 + .3 * m.rnd.y));
      float coming = 1. - ease(f.x), going = ease(f.y * 1.3);
      float s = mix(.72, 1.5, t * t);
      s = mix(s, .1 + .95 * t, max(coming, going));
      m.p = v + w * s;
      vec3 c = vivid(strand(m.i * 3. + 1. + 12. * step(.5, m.rnd.y), m.rnd.x, 0.), 1.);
      c = mix(c, vec3(.5, .8, 1.6), coming * .8);
      c = mix(c, vec3(1.7, .35, .2), going * .9);
      m.color = vec4(c, sin(PI * t) * (.12 + .22 * uAir + .75 * max(coming, going) + .6 * crest(m.p.x, .6)) * step(m.id, .55 + .45 * max(coming, going)));
      m.color.a *= ramp(0., .2, f.x) * (1. - ramp(.7, 1., f.y));
      m.angle = atan(w.y, w.x);
      m.size = 15. + 17. * m.rnd.y;
    }`,
    sprite: `vec4 sprite(vec2 uv, float kind) {
      float along = .5 + .5 * uv.x;
      return vec4(1, 1, 1, exp(-squared(uv.y * 15.)) * along * along * smoothstep(1., .9, uv.x));
    }`,
  },
  // Cast from the crust of the star: granules and filaments churn in the
  // strokes, field lines stand on them, and a hard beat cracks them open.
  magnetar: {
    face: 'display',
    size: 1.35,
    tracking: 0.02,
    arc: 0.06,
    rise: 1.3,
    hold: 1.7,
    fall: 1.25,
    press: 0.6,
    motes: 3000,
    pose: `void pose(inout Pose o) {
      // A quake runs along the word and shakes one letter after the other.
      float q = crest(o.mark.x, .45);
      o.move = .035 * q * vec2(sin(uTime * 61. + o.i), cos(uTime * 53. + o.i * 2.));
      o.angle = .05 * q * sin(uTime * 47. + o.i * 3.);
      o.size = vec2(1. + .06 * q);
    }`,
    lib: `${sorted}
    // How far the crust has set, outwards from the middle of the stroke.
    float set(Ink i) { return ramp(.34 + .3 * i.at, .7 + .3 * i.at, uEnter); }
    // Where the last fire has burnt through: 0 = still whole.
    float burnt(Ink i) {
      float grain = .62 * noise(i.p * 4.) + .38 * noise(i.p * 11.);
      return uExit * 1.5 - .34 * (1. - i.at) - grain;
    }
    vec3 sun() { return uLight.rgb / max(.08, max(uLight.r, max(uLight.g, uLight.b))); }
    vec3 fire(Ink i, float k, float x, float dull) {
      return rich(strand(i.i * 5. + k, x, i.n), dull);
    }`,
    under: `vec4 under(Ink i) {
      float on = set(i) * (1. - ramp(-.16, .06, burnt(i)));
      vec3 c = mix(fire(i, 3., i.s * .2 - uTime * .03, .7), sun(), .4);
      float shade = .92 * min(1., 1.6 * halo(i, .11)) * on;
      float quake = crest(i.p.x, .5);
      c *= c;
      vec3 col = c * (.7 * halo(i, .03) + .16 * halo(i, .1)) * on * (.75 + .5 * uBass + quake);
      return vec4(uBed * .1 * shade + col, shade);
    }`,
    body: `vec4 body(Ink i) {
      float on = set(i), out_ = burnt(i), t = uTime * .22;
      vec2 q = i.p * 3.1;
      float slow = fbm(q + vec2(t, -.6 * t));
      vec2 pull = vec2(slow, 1. - slow) * 1.9;
      float churn = fbm(q * 2.1 + pull + vec2(-t, t * .7));
      float cells = noise(q * 13. + pull * 5.);
      float heat = sat(1.75 * churn - .42 + .34 * (cells - .5) + .2 * uLevel);
      // The surface has the colour of the star, and dark lanes between hot cells.
      vec3 mid = mix(fire(i, 3., i.s * .3 + slow, .7), sun(), .6);
      vec3 col = mix(mid * mid * .5, mid, ramp(.06, .34, heat));
      col = mix(col, mix(mid, vec3(1), .82) * 1.05, ramp(.36, .72, heat + .3 * (cells - .5)));
      // Bright threads between the granules, and a limb that keeps the shape.
      col += mix(mid, vec3(1), .4) * exp(-squared((churn - .5 + .05 * cells) * 30.)) * .3;
      col = mix(col, mix(mid, vec3(1), .72) * 1.1, 1. - ramp(.012, .045, i.d));
      // Starquake: the crust opens along thin lines and shows what is below.
      float quake = crest(i.p.x, .5) + .25 * uFlash;
      float split = min(abs(noise(i.p * 5.3 + 7.) - .5), abs(noise(i.p * 8.7 + 31.) - .5));
      float crack = 1. - smoothstep(.0, .012 + .05 * quake, split);
      col = mix(col, vec3(1, .98, .94) * (.6 + 1.2 * quake), crack * sat(.12 + 1.2 * quake));
      // It sets from the inside, white hot at the front, and burns from holes.
      float grown = sat((on * 1.12 - abs(i.n)) * 9.);
      col += vec3(1, .95, .88) * (1. - on) * 1.3;
      float hole = smoothstep(.0, .035, out_);
      col = mix(col, vec3(1, .9, .74) * 1.5, exp(-squared(out_ * 15. + .2)) * step(.001, uExit));
      float a = solid(i, 0.) * grown * (1. - hole);
      return vec4(col * a, a);
    }`,
    mote: `void mote(inout Mote m) {
      // The star fills the side of the picture that the word leaves free.
      vec2 c = vec2(uLine.x * .5, .32), here = uPath[16].xy;
      vec2 there = uStage.xy * vec2(here.x > .5 * uStage.x ? .3 : .7, .72);
      vec2 star = c + (there - here) * vec2(1, -1) / uStage.w;
      vec4 g = strand(m.i * 5. + 3. + 11. * step(.6, m.rnd.y), m.s * .3, m.n);
      vec3 tint = mix(vivid(g, 1.), vec3(1), .3 * m.rnd.y);
      if (uExit > 0.) {
        // The wind of the star carries the ashes away from it.
        float z = sat(uExit * 1.7 - .5 * (1. - m.at) - .35 * m.rnd.x);
        vec2 wind = normalize(c - star + vec2(.001));
        m.p = m.home + wind * z * z * (2.6 + 2.6 * m.rnd.y) + .5 * z * vec2(sin(m.id * 700. + 6. * z), cos(m.id * 910. + 5. * z)) * (.3 + z);
        m.color = vec4(mix(tint, vec3(1, .9, .7), 1. - z), step(.001, z) * (1. - z) * (1. - z) * 1.1);
        m.size = 3. - 1.4 * z;
        return;
      }
      // A loop of plasma rises from the star, a sheaf of clear lines, and comes
      // down as letters.
      float t = ramp(0., 1., uEnter * 2.3 - .55 * m.at - .4 * m.rnd.x), strandOf = floor(m.rnd.y * 7.) / 7.;
      if (t < 1.) {
        vec2 mid = mix(star, m.home, .5) + vec2(0, .9 + 1.9 * strandOf);
        m.p = mix(mix(star, mid, t), mix(mid, m.home, t), t);
        m.color = vec4(mix(tint, vec3(1), .2), .95 * sat(1.6 * sin(PI * sat(.08 + .92 * t)) + .15 * t));
        m.size = 4.2 - 1.8 * t;
        return;
      }
      // While it stands, field lines stand on it: bundles of arches from stroke
      // to stroke. Each particle runs along its line, so the light is a current.
      const float bundles = 9.;
      float n = floor(m.id * 3000.), b = mod(n, bundles), line = mod(floor(n / bundles), 4.);
      vec4 foot = letter(floor((b + .5) / bundles * uLine.y));
      float h1 = hash(b * 3. + floor(uWave.z)), h2 = hash(b * 7. + 2.);
      float speed = .16 + .12 * h1, u = fract(m.rnd.x + uTime * speed * (mod(b, 2.) < 1. ? 1. : -1.));
      float swell = .55 + .45 * sin(uTime * .7 + b * 2.4), hit = crest(foot.x, .8);
      float wide = .24 + .2 * h1 + .045 * line, high = (.34 + .3 * h2 + .1 * line) * (.7 + .4 * swell + .35 * uBass + .5 * hit);
      float down = mod(b, 3.) < .5 ? -1. : 1.;
      m.p.x = foot.x + (h2 - .5) * .3 - wide * cos(PI * u) + .22 * (h1 - .5) * sin(PI * u);
      m.p.y = foot.z + (down > 0. ? .5 : .1) + down * high * sin(PI * u);
      float charge = pow(sat(.5 + .5 * cos(TAU * u * 1.5 - uTime * 2.2 + b)), 3.);
      m.color = vec4(tint, (.5 + .6 * charge + .7 * hit) * (.55 + .45 * swell) * ramp(0., .2, sin(PI * u)));
      m.size = 2.1 + 1.1 * charge + hit;
    }`,
  },
};
