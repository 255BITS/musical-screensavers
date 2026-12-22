// The title of the scene, see ../README.md. Somebody writes in the dusk with a
// lantern while the shutter stays open: one bright line, and fireflies that
// settle on it. They blink as they please until the words are whole, then all
// of them in step.
const blink = `
    float glow(float turn) {
      turn = fract(turn);
      return smoothstep(0., .08, turn) * exp(-4.6 * max(0., turn - .06)) * smoothstep(1., .8, turn);
    }`;

export const lampyris = {
  face: 'script',
  size: 1.5,
  tracking: 0.02,
  rise: 1.25,
  hold: 1.6,
  fall: 1.15,
  press: 0.12,
  motes: 2200,
  pose: `void pose(inout Pose o) {
      // Each letter hangs in the evening air.
      float out_ = ramp(.4 * o.at, .6 + .4 * o.at, uExit) * uTake.w;
      o.move = vec2(0., .012 * sin(uTime * .9 + o.i * 1.9) + .02 * crest(o.mark.x, .7) + .12 * out_);
      o.angle = .012 * sin(uTime * .7 + o.i * 2.3);
      o.alpha = uTake.w;
    }`,
  lib: `${blink}
    float ink(Ink i) {
      float there = written(i, ramp(0., .92, uEnter), .4);
      // It fades like an afterimage, thin places first.
      return there * (1. - ramp(0., .35, uExit * 1.5 - noise(i.p * 11.) - .15 * i.at));
    }`,
  under: `vec4 under(Ink i) {
      float here = ink(i);
      float a = .8 * halo(i, .1) * here;
      vec3 warm = mix(mix(uTone, uFlare, i.at), vec3(.8, .95, .25), .7);
      vec3 light = warm * (.42 * halo(i, .035) + .13 * halo(i, .12)) * here;
      return vec4(uBed * .1 * a + light * (.8 + .5 * uBass + .6 * crest(i.p.x, .8)), a);
    }`,
  body: `vec4 body(Ink i) {
      float here = ink(i);
      vec4 live = strand(i.i * 5. + 2., i.s * .45 - uAge * .04, i.n);
      // Lantern green and gold first, then the colors of the scene.
      vec3 warm = mix(vec3(.66, .95, .22), vec3(1., .78, .25), .5 + .5 * sin(i.s * 2.1 + i.i));
      vec3 own = mix(mix(warm, mix(uTone, uFlare, i.at), .2), vivid(live, 1.), .45 * step(.04, lum(live.rgb)));
      // The path of a hand-held light: a white core with frayed, colored edges.
      float shake = .16 * (noise(vec2(i.s * 9. + i.i * 5., uAge * 1.3)) - .5);
      float core = exp(-squared((i.n + shake) * 1.5));
      float hair = .5 + .5 * sin(i.n * 13. + 5. * noise(vec2(i.s * 5., i.i)));
      // Flashes run along the line, one after the other, as they do in the grass.
      float run = glow(i.s * .32 - uAge * .55 + i.i * .13);
      vec3 c = own * (.62 + .3 * hair) + (vec3(1., .97, .82) - own * .4) * core * (.6 + .5 * run);
      c += own * (.55 * run + .5 * crest(i.p.x, .5) + .2 * uFlash);
      float a = solid(i, .014) * here;
      return vec4(c * a, a);
    }`,
  mote: `${blink}
    void mote(inout Mote m) {
      float r = m.rnd.x, s = m.rnd.y;
      float land = ramp(.1 + .72 * m.at, .22 + .72 * m.at + .1 * r, uEnter), leave = ramp(.45 * r, .55 + .45 * r, uExit);
      // Some keep to the line, the others fly around it.
      bool still_ = m.id < .6;
      float a = uTime * (.5 + .5 * s) + r * TAU;
      vec2 seat = m.home + (still_ ? .012 : .05 + .16 * r * r) * vec2(cos(a) + .5 * sin(2.3 * a), sin(1.3 * a));
      vec2 grass = vec2(m.home.x + (r - .5) * 2.2, -1.1 - .7 * s);
      vec2 way = mix(grass, seat, land);
      way += land * (1. - land) * vec2(sin(9. * r + 3. * land), 1.3 * s) * 1.1;
      m.p = way + leave * vec2(.9 * (r - .5) + .2 * sin(a), .5 + 1.2 * s);
      float together = ramp(.75, 1., uEnter) * (1. - leave);
      float beat = uAge * .95 + mix(r * 7. + s * uAge * .3, -.45 * m.at, together);
      float b = glow(beat);
      vec3 c = mix(vec3(.7, 1., .25), vec3(1., .8, .3), s);
      m.color = vec4(mix(c, vec3(1., .97, .8), .6 * b), (.12 + .88 * b) * (still_ ? .55 : .9) * smoothstep(0., .1, land) * (1. - ramp(.6, 1., leave)) * uTake.w);
      m.size = (still_ ? 3. : 5.) + 6. * b * (.4 + s);
    }`,
  sprite: `vec4 sprite(vec2 uv, float kind) {
      float d = dot(uv, uv);
      return vec4(vec3(1.), (exp(-d * 14.) + .16 * exp(-d * 3.)) * smoothstep(1., .7, d));
    }`,
};
