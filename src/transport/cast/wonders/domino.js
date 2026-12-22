// The title of a scene of dominoes. Every letter is one domino, thick, and laid
// with small enamel tiles. The word stands up out of a row that has fallen, and
// at the end each letter knocks over the next one. A line runs through the
// tiles all the time and turns ivory into color and back.
const row = `
    // Radians a letter leans. It falls as things fall: slowly, then at once,
    // and it bounces when it lands.
    float leaning(float at) {
      float a = sat(uEnter * 1.75 - .75 * at), z = sat(uExit * 2. - .95 * at);
      float up = 1. - back(a);
      float down = 1.5 * z * z * z + .09 * sin(PI * sat((z - .8) * 5.));
      return -1.45 * up - min(down, 1.5);
    }`;

export const domino = {
  face: 'display',
  size: 1.5,
  tracking: 0.07,
  rise: 1.15,
  hold: 1.6,
  fall: 1.15,
  press: 0.35,
  motes: 500,
  pose: `${row}
    void pose(inout Pose o) {
      // Whoever is knocked by the beat almost falls, and then does not.
      float knock = crest(o.mark.x, .6);
      float wobble = .16 * knock * sin(uAge * 9. - o.i);
      float lean = leaning(o.at);
      // A domino turns about its lower edge on the side it falls to.
      o.pivot = vec2(.42 * o.mark.y * (lean < 0. ? 1. : -1.), 0.);
      o.angle = uTake.w < 1. && uEnter >= 1. && uExit <= 0. ? 0. : lean + wobble;
      o.move.y = .05 * knock;
      o.alpha = ramp(.02, .2, uEnter * 1.75 - .75 * o.at) * (1. - ramp(.8, 1., uExit * 1.02));
      o.alpha *= uEnter >= 1. && uExit <= 0. ? uTake.w : 1.;
    }`,
  lib: `
    vec4 around(vec2 o) {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      return field(clamp(vField + vec2(o.x, -o.y), box.xy + .02, box.xy + box.zw - .03));
    }
    float inside() {
      vec4 box = texelFetch(uMarks, ivec2(int(vLetter), 1), 0);
      vec2 rim = min(vField - box.xy, box.xy + box.zw - vField);
      return smoothstep(.02, .2, min(rim.x, rim.y));
    }`,
  under: `vec4 under(Ink i) {
      // The thickness of the domino, back and down to the right.
      const vec2 deep = vec2(.085, -.06);
      float hit = 0., near = 0.;
      for (int k = 0; k < 6; k++) {
        float t = (float(k) + 1.) / 6.;
        float s = sat((around(-deep * t).x + .012) / i.aa + .5);
        near = s > hit + .02 ? t : near;
        hit = max(hit, s);
      }
      vec3 side = mix(vec3(.5, .33, .15), vec3(.1, .055, .04), near) + uLight * .06;
      float shade = max(.72 * halo(i, .13), .8 * exp(-max(0., -around(-1.9 * deep).x) / .07)) * inside();
      return mix(vec4(uBed * .08 * shade, shade), vec4(side, 1.), hit);
    }`,
  body: `vec4 body(Ink i) {
      vec2 cell = vec2(.074, .1);
      vec2 g = i.p / cell;
      vec2 id = floor(g), f = fract(g) - .5;
      // Each tile turns when the line reaches it.
      float at = (id.x * cell.x + .35 * id.y * cell.y) / max(uLine.x, 1.);
      float turn = uTime * .16 - at * .55 + .012 * hash(id);
      float phase = fract(turn);
      float flip = ramp(0., .035, phase) - ramp(.5, .535, phase);
      float edge = max(sin(PI * ramp(0., .035, phase)), sin(PI * ramp(.5, .535, phase)));
      vec4 c = strand(i.i * 5. + 2., id.y * cell.y * .55 + i.i * .21, sin(id.x * 1.7));
      vec3 tint = vivid(c, 1.);
      tint = mix(tint, mix(uFlare, uTone, hash(id + 7.)) + .25, .3);
      tint = mix(tint, vec3(lum(tint)), -.25);
      vec3 ivory = vec3(1., .95, .85);
      vec3 col = mix(ivory, max(tint, 0.) + max(0., .46 - lum(tint)), flip * .92);
      col *= .95 + .1 * hash(id + 3.);
      // Joints, only as dark as they can be without breaking a letter up.
      vec2 rim = (.5 - abs(f)) * cell;
      float joint = 1. - smoothstep(.002, .002 + max(i.aa, .007), min(rim.x, rim.y));
      col *= 1. - .3 * joint;
      vec3 normal = relief(i, 0.), l = lamp(i);
      normal = normalize(normal + vec3(f.x * .16, f.y * .16 + .7 * edge, 0.));
      col *= .92 + .22 * normal.y - .1 * normal.x;
      col += (.35 + .4 * edge) * shine(normal, l, 40.) * vec3(1., .9, .72);
      col += crest(i.p.x, .4) * vec3(.3, .22, .1);
      // A gilded edge all the way round.
      col = mix(vec3(.98, .72, .3) * (.8 + .4 * normal.y), col, ramp(.006, .018, i.d));
      float a = solid(i, .012);
      return vec4(col * a, a);
    }`,
  mote: `${row}
    void mote(inout Mote m) {
      // Dust jumps up where a letter lands, and gold hangs in the lamp light.
      float z = sat((uExit * 2. - .95 * m.at - .85) * 1.6), a = sat(uEnter * 1.75 - .75 * m.at);
      float t = fract(m.rnd.x * 7. + uTime * .07 * (1. + m.rnd.y));
      float burst = uExit > 0. ? sin(PI * z) : 0.;
      vec2 v = (hash2(m.id * 877.) - vec2(.5, 0.)) * vec2(.9, .5);
      vec2 dust = vec2(m.home.x + .4, 0.) + v * (.3 + z);
      vec2 drift = m.home + vec2(.1 * sin(uTime * .6 + m.id * 90.), mix(-.25, .6, t));
      m.p = mix(drift, dust, step(.001, burst));
      m.color = vec4(1., .82, .52, max(.7 * burst, .4 * a * sin(PI * t) * (.4 + .7 * uAir) * (1. - ramp(0., .3, uExit))));
      m.size = 2.2 + 2. * burst;
    }`,
};
