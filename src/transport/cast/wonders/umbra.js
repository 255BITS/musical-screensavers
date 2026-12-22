// The title of the scene, see ../README.md. The letters are splinters hung on
// threads. Edge on they mean nothing, but their shadow already reads.
const cut = `
  // Which splinter of a letter this is, and how far its nearest edge lies.
  vec3 splinter(vec2 p, float i) {
    p += .035 * vec2(sin(p.y * 9. + i), sin(p.x * 7. + i * 2.));
    float a = dot(p, vec2(4.9, 1.7)) + i * .37, b = dot(p, vec2(-1.3, 2.9)) + i * .71;
    b += .5 * mod(floor(a), 2.);
    vec2 f = abs(fract(vec2(a, b)) - .5);
    return vec3(floor(a), floor(b), .5 - max(f.x, f.y * 1.1));
  }`;

export const umbra = {
  face: 'deco',
  size: 1.32,
  tracking: 0.05,
  rise: 1.15,
  hold: 1.4,
  motes: 1100,
  solidMotes: true,
  pose: `void pose(inout Pose o) {
    float r = hash(o.i + 3.), q = ramp(.24 * r, .5 + .3 * r, uEnter), out_ = ramp(.3 * r, .7 + .3 * r, uExit);
    float away = max(1. - q, out_) * uTake.w;
    // It turns on its thread, narrow and wide, and stops when it faces us.
    float spin = away * (3.4 + 2. * r);
    o.size = vec2(mix(1., cos(spin), min(1., away * 4.)), 1.);
    o.size.x = (o.size.x < 0. ? -1. : 1.) * max(abs(o.size.x), .05);
    o.angle = .5 * (r - .5) * away + .012 * sin(uTime * .8 + o.i * 1.7) + .03 * (r - .5) * uFlash;
    o.move = vec2((r - .5) * .5 * away, .35 * (hash(o.i + 9.) - .3) * away + .03 * crest(o.mark.x, .7));
    o.alpha = mix(1., 1. - smoothstep(.75, 1., away), 1.) * step(.001, uEnter);
  }`,
  lib: cut,
  under: `vec4 under(Ink i) {
    float here = ramp(0., .45, uEnter) * (1. - ramp(.55, 1., uExit));
    // A hard shadow, a soft one, and a pool of dark to read against.
    float hard = ease((field(vField + vec2(-.045, -.055)).x + .004) / .02 + .5);
    float soft = .62 * halo(i, .11);
    float a = max(soft, .9 * hard) * here;
    float rim = exp(-squared((i.d + .035) / .012)) * (.12 + .5 * crest(i.p.x, .9));
    return vec4(uBed * .16 * a + uFlare * rim * here, a);
  }`,
  body: `vec4 body(Ink i) {
    vec3 k = splinter(i.q, i.i);
    float id = hash(k.xy + i.i * 3.1), kind = hash(id * 91.7);
    // Every splinter hangs at its own angle and takes the light in its turn.
    float tilt = (id - .5) * 2.;
    vec4 c = strand(i.i * 5. + floor(kind * 6.), i.s * .5 + id, clamp(i.n + tilt * .3, -1., 1.));
    float grain = noise(vec2(dot(i.q, vec2(4., -11.)) + id * 40., dot(i.q, vec2(38., 14.))));
    vec3 gold = mix(vec3(1., .72, .3), vec3(1., .88, .6), grain);
    vec3 col = gold * mix(vec3(1.), vivid(c, 1.) + .25, .45);
    if (kind > .8) col = mix(vec3(1., .95, .84), col, .25);
    else if (kind > .66) col = mix(uFlare, vec3(1.), .3) * (.8 + .4 * grain);
    float facing = .5 + .5 * sin(tilt * 5. + uTime * .5 + dot(i.p, vec2(.7, .4)));
    col *= .74 + .34 * facing + .1 * grain;
    vec3 normal = normalize(relief(i, .25) + vec3(tilt * .3, .2 * sin(id * 40.), 0.));
    col += vec3(1., .93, .78) * shine(normal, lamp(i), 34.) * (.4 + .9 * uFlash);
    col += uLight * .7 * crest(i.p.x, .5);
    // A dark crack between two pieces, bright on the edge below it.
    float crack = smoothstep(.0, .045, k.z);
    col *= mix(.55, 1., crack);
    col += gold * .25 * exp(-squared((k.z - .075) / .02));
    float a = solid(i, .012);
    return vec4(col * a, a);
  }`,
  mote: `void mote(inout Mote m) {
    // Loose splinters: a cloud at first, then each finds its place.
    float r = m.rnd.x, inn = ramp(.1 + .35 * r, .5 + .4 * r, uEnter), out_ = ramp(.35 * r, .55 + .45 * r, uExit);
    float away = max(1. - inn, out_);
    float a = m.id * 377. + uTime * (.3 + r);
    vec2 cloud = m.home + vec2(cos(a), sin(a * 1.3)) * vec2(.9, .55) * (.3 + m.rnd.y) + vec2(0., .2 * out_);
    m.p = mix(m.home, cloud, ease(away));
    vec4 c = strand(m.i * 5. + floor(r * 6.), m.s, m.n);
    m.color = vec4(mix(vec3(1., .74, .34), vivid(c, 1.), .5) * (.35 + .75 * abs(sin(a * 2.3))), .95 * smoothstep(0., .16, away) * (1. - smoothstep(.86, 1., away)));
    m.size = 3.5 + 7. * m.rnd.y * m.rnd.y;
    m.angle = a * 1.7;
  }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
    float a = smoothstep(.0, .12, min(.26 - abs(uv.y + .15 * uv.x), .92 - abs(uv.x)));
    return vec4(vec3(1.), a);
  }`,
};
