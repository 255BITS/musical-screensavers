// The title of the scene, see ../README.md. Letters cut from the same wings as the
// panes of the nave: black chitin round a glowing skin with veins in it, whose colours
// slide as if it were turned in the light. They unfold out of a mirror line.
export const fractal = {
  face: 'nouveau',
  size: 1.5,
  tracking: 0.05,
  align: 0.5,
  rise: 1.3,
  hold: 1.5,
  fall: 1.3,
  press: 0.35,
  motes: 1100,
  pose: `void pose(inout Pose o) {
    // Like a wing that opens, from the middle of the line outwards.
    float off = abs(o.at - .5) * 2., q = ramp(.4 * off, .6 + .4 * off, uEnter), g = ramp(.4 * (1. - off), .6 + .4 * (1. - off), uExit);
    float show = q * (1. - g);
    o.size.x = mix(1., mix(.12, 1., show), uTake.w);
    o.size.y = 1. + .035 * crest(o.mark.x, .9);
    o.move.y = .016 * sin(uTime * .7 + o.i * .9);
    o.angle = .012 * sin(uTime * .5 + o.i * 1.7);
    o.alpha = smoothstep(0., .5, show);
  }`,
  lib: `
    // Veins: the edges of cells that are drawn out along the stroke.
    vec2 veins(vec2 p) {
      float a = 9., b = 9., who = 0.;
      for (int k = 0; k < 4; k++) {
        vec2 g = floor(p - .5) + vec2(k & 1, k >> 1);
        vec2 d = g + .5 + .5 * (vec2(hash(g), hash(g + 41.)) - .5) - p;
        float r = length(d);
        if (r < a) { b = a; a = r; who = hash(g + 7.); } else b = min(b, r);
      }
      return vec2(b - a, who);
    }
    vec3 slide(vec3 c, float a) {
      float s = sin(a), k = cos(a), g = (c.r + c.g + c.b) / 3.;
      return max(vec3(0.), g + (c - g) * k + s * .577 * vec3(c.b - c.g, c.r - c.b, c.g - c.r));
    }`,
  under: `vec4 under(Ink i) {
    float a = .8 * exp(-max(0., -i.d) / .1);
    vec3 glow = mix(uTone, uFlare, .4) * .2 * exp(-max(0., -i.d) / .16) * (.7 + .5 * uBass);
    return vec4(vec3(.006, .004, .012) * a + glow, a) * uTake.w;
  }`,
  body: `vec4 body(Ink i) {
    vec3 normal = relief(i, .9), l = lamp(i);
    vec2 v = veins(vec2(i.q.x * 6. + i.i * 5.3, i.q.y * 3.4 + i.n * .5));
    vec4 live = strand(i.i * 5. + floor(v.y * 3.), i.s * .3 + .04 * uTime, i.n);
    vec3 skin = mix(uTone, uFlare, smoothstep(.25, .75, fract(v.y + .5 * dot(vivid(live, 1.), vec3(.33)))));
    skin = max(slide(skin, 1.1 * sin(uTime * .35 + i.p.x * .8 + i.q.y * 2.) + 1.4 * (v.y - .5)), .1 * uFlare);
    skin *= skin * (.75 + .75 * smoothstep(-.3, .75, i.q.y)) * (1. + .3 * uBass);
    float line_ = smoothstep(.05, .16, v.x), rim = smoothstep(.018, .034, i.d);
    vec3 pane = (skin * 1.9 + vec3(.04, .035, .05)) * (.25 + .75 * line_);
    vec3 oil = vec3(.015, .012, .024) + slide(skin, 2.2) * .3 * pow(1. - abs(normal.z), 1.5);
    vec3 c = mix(oil, pane, rim);
    // A bright thread on the inside of the rim keeps the letter whole from afar.
    c += (vec3(1., .93, .82) * .22 + skin * 1.1) * exp(-squared((i.d - .03) / .009));
    c += (vec3(1., .96, .9) * .35 + skin) * shine(normal, l, 36.) * .5;
    c += skin * .8 * crest(i.p.x, .8);
    float a = solid(i, .008) * uTake.w;
    return vec4(c * a, a);
  }`,
  mote: `void mote(inout Mote m) {
    // Scales, as they come off a wing.
    float lag = .45 * abs(m.at - .5) * 2. + .15 * m.rnd.x;
    float inn = ramp(lag, lag + .4, uEnter), out_ = ramp(.45 * (1. - m.at) * .8, 1., uExit);
    float away = max(1. - inn, out_), t = uTime * .5 + m.id * 40.;
    vec2 far = vec2((m.at - .5) * 1.4 + .5 * sin(t), .5 * (m.rnd.y - .4) + .35 * cos(t * .8));
    m.p = m.home + far * away * away;
    vec4 live = strand(m.i * 5. + 2., m.s, m.n);
    m.color = vec4(mix(uTone, uFlare, m.rnd.x) * (.6 + .6 * vivid(live, 1.)), .55 * smoothstep(0., .2, away) * smoothstep(1., .6, away) * step(m.rnd.y, .6) * uTake.w);
    m.size = 3. + 5. * m.rnd.x;
    m.angle = t;
  }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
    float d = max(abs(uv.x) - .45 * sqrt(max(0., 1. - uv.y * .8)), abs(uv.y) - .85);
    return vec4(vec3(.7 + .5 * uv.y), smoothstep(.12, -.12, d));
  }`,
};
