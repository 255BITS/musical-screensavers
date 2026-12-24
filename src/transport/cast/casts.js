// The lettering of each scene: a typeface from models/faces, and its spacing. The
// scene builds these letters into its set (src/radio/words.js); beside the icon
// they are written small, in one quiet ink with the colours of the scene.
export const casts = {
  orrery: { face: 'engraved', upper: true, tracking: 0.03, size: 1.12 },
  pulsar: { face: 'round', tracking: 0.1, size: 1.55 },
  rings: { face: 'wide', size: 1.3 },
  stardust: { face: 'italic', tracking: 0.01, size: 1.5 },
  redshift: { face: 'orbit', tracking: 0.03, size: 1.3 },
  magnetar: { face: 'stone', tracking: 0.04, size: 1.35 },
  eclipse: { face: 'deco', size: 1.45 },
  vitrail: { face: 'ornate', tracking: 0.05, size: 1.65 },
  mirage: { face: 'stone', tracking: 0.03, size: 1.3 },
  polar: { face: 'hairline', tracking: 0.05, size: 1.75, set: 'script' },
  tesla: { face: 'machine', tracking: 0.05, size: 1.7 },
  cymatics: { face: 'round', set: 'stone', tracking: 0.07, size: 1.75 },
  medusa: { face: 'round', tracking: 0.06, size: 1.5, set: 'script' },
  mycelium: { face: 'wave', tracking: 0.05, size: 1.85 },
  garden: { face: 'round', upper: true, tracking: 0.1, size: 1.6 },
  murmuration: { face: 'display', size: 1.8, set: 'stone' },
  dunes: { face: 'stone', size: 1.6 },
  koi: { face: 'round', upper: true, tracking: 0.1, size: 1.6 },
  octopus: { face: 'swash', tracking: 0.02, size: 1.55 },
  moonbell: { face: 'round', tracking: 0.13, size: 1.38 },
  comb: { face: 'script', tracking: 0.04, size: 1.6, set: 'stone' },
  manta: { face: 'stone', set: 'round', upper: true, tracking: 0.08, size: 1.65 },
  cuttle: { face: 'display', tracking: 0.05, size: 1.45 },
  nautilus: { face: 'ornate', tracking: 0.02, size: 1.55 },
  keys: { face: 'deco', tracking: 0.02, size: 1.58 },
  pendulum: { face: 'inline', tracking: 0.07, size: 1.2 },
  turntable: { face: 'groove', size: 1.3 },
  metropolis: { face: 'tube', tracking: 0.03, size: 1.8 },
  marbles: { face: 'groove', tracking: 0.07, size: 1.72 },
  vault: { face: 'blackletter', tracking: 0.05, size: 1.85 },
  trefoil: { face: 'wave', size: 1.72 },
  harmonograph: { face: 'ribbon', size: 2.15 },
  bloom: { face: 'swash', tracking: 0.12, size: 1.75 },
  lava: { face: 'display', size: 1.6 },
  opal: { face: 'round', tracking: 0.1, size: 1.62 },
  agate: { face: 'stone', set: 'display', tracking: 0.09, size: 1.75 },
  silks: { face: 'wave', size: 1.65 },
  prism: { face: 'deco', set: 'round', tracking: 0.03, size: 1.55 },
  ferro: { face: 'display', set: 'stone', tracking: 0.06, size: 1.65 },
  helix: { face: 'round', tracking: 0.05, size: 1.7 },
  nave: { face: 'stone', set: 'stone', upper: true, tracking: 0.14, size: 1.6 },
  iris: { face: 'groove', tracking: 0.12, size: 1.7 },
  wishes: { face: 'storybook', tracking: 0.03, size: 1.95 },
  railway: { face: 'inline', upper: true, tracking: 0.07, size: 1.25 },
  hearth: { face: 'swash', size: 1.45 },
  illumination: { face: 'wave', size: 1.5 },
  musicbox: { face: 'western', tracking: 0.02, size: 1.4 },
  midnight: { face: 'deco', tracking: 0.03, size: 1.4 },
  woodchuck: { face: 'stone', tracking: 0.02, size: 1.5 },
  courtship: { face: 'swash', size: 1.5 },
  equinox: { face: 'display', tracking: 0.03, size: 1.6 },
  mosaic: { face: 'engraved', tracking: 0.06, size: 1.72 },
  julia: { face: 'ornate', tracking: 0.03, size: 1.6 },
  powers: { face: 'display', size: 1.5 },
  freighter: { face: 'machine', tracking: 0.07, size: 1.5 },
  fractal: { face: 'nouveau', tracking: 0.05, size: 1.5 },
  solstice: { face: 'nouveau', upper: true, tracking: 0.05, size: 1.55, set: 'round' },
  tessera: { face: 'engraved', tracking: 0.05, size: 1.5 },
  lampyris: { face: 'script', tracking: 0.02, size: 1.5, set: 'stone' },
  epicycle: { face: 'display', tracking: 0.04, size: 1.45 },
  zoetrope: { face: 'stone', tracking: 0.05, size: 1.25 },
  domino: { face: 'display', tracking: 0.07, size: 1.5 },
  umbra: { face: 'deco', tracking: 0.05, size: 1.32 },
  reliquary: { face: 'stone', tracking: 0.07, size: 1.42 },
  loom: { face: 'storybook', tracking: 0.035, size: 1.5 },
};

export const defaults = {
  face: 'groove',
  upper: false, // set the whole title in capitals
  tracking: 0, // ems added between letters
  size: 1, // how large its letters are for their em
  align: 0, // rows: 0 start, 0.5 centre, 1 end
  rise: 1, // pace of the entrance, the pause and the exit
  hold: 1.5,
  fall: 1,
  // Calm and small: a flat stroke of the scene's own strand, pale enough to read,
  // on a breath of shade. A pen writes it, and it fades as one.
  body: `vec4 body(Ink i) {
    vec4 c = strand(i.i * 5., i.s * .5 + i.i * .3, i.n * .7);
    vec3 pale = mix(vec3(.94, .93, .9), vivid(c, 1.), .3) * (.9 + .25 * crest(i.p.x, 1.2));
    // Dark ink where the picture behind it is as bright as paper.
    vec3 col = mix(pale, c.rgb * .16, uPaper);
    float a = solid(i, .004) * written(i, uEnter, 5.) * (1. - ramp(0., .9, uExit)) * .94;
    return vec4(col * a, a);
  }`,
  under: `vec4 under(Ink i) {
    float a = .5 * halo(i, .14) * written(i, uEnter, 5.) * (1. - ramp(0., .9, uExit));
    return vec4(mix(uBed * .08, vec3(.9), uPaper) * a * (1. - .4 * uPaper), a * (1. - .4 * uPaper));
  }`,
};
