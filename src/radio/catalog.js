// The order within a family gives a direction to the setlist model's
// last pair of controls. The three fields run concurrently in the atlas.
export const pieces = {
  orrery: ['sky', 'orbit', 'machined', 'drift'],
  pulsar: ['sky', 'drift', 'orbit', 'caustic'],
  rings: ['sky', 'orbit', 'strata', 'drift'],
  stardust: ['sky', 'drift', 'braid', 'caustic'],
  redshift: ['sky', 'circuit', 'drift', 'orbit'],
  eclipse: ['sky', 'corona', 'drift', 'tide'],
  vitrail: ['sky', 'facet', 'circuit', 'orbit'],
  comb: ['sky', 'cilia', 'tide', 'overtone'],
  mirage: ['sky', 'strata', 'corona', 'caustic'],
  polar: ['sky', 'interference', 'quartz', 'tide'],
  magnetar: ['sky', 'plasma', 'corona', 'viscous'],
  powers: ['sky', 'drift', 'orbit', 'facet'],
  freighter: ['sky', 'machined', 'quartz', 'orbit'],
  fractal: ['sky', 'tide', 'strata', 'drift'],

  medusa: ['living', 'tide', 'braid', 'caustic'],
  mycelium: ['living', 'tendril', 'strata', 'braid'],
  garden: ['living', 'calyx', 'pinion', 'tide'],
  murmuration: ['living', 'pinion', 'strata', 'braid'],
  dunes: ['living', 'strata', 'tide', 'caustic'],
  octopus: ['living', 'tendril', 'chromatophore', 'tide'],
  moonbell: ['living', 'cilia', 'tendril', 'caustic'],
  manta: ['living', 'pinion', 'tide', 'chromatophore'],
  cuttle: ['living', 'chromatophore', 'cilia', 'braid'],
  koi: ['living', 'fins', 'chromatophore', 'caustic'],
  nautilus: ['living', 'fins', 'tendril', 'interference'],
  solstice: ['living', 'calyx', 'tide', 'drift'],
  tessera: ['living', 'facet', 'pinion', 'interference'],
  lampyris: ['living', 'cilia', 'caustic', 'calyx'],

  keys: ['kinetic', 'impact', 'machined', 'overtone'],
  pendulum: ['kinetic', 'overtone', 'impact', 'orbit'],
  turntable: ['kinetic', 'machined', 'overtone', 'circuit'],
  metropolis: ['kinetic', 'circuit', 'machined', 'tide'],
  marbles: ['kinetic', 'impact', 'orbit', 'circuit'],
  trefoil: ['kinetic', 'braid', 'orbit', 'facet'],
  harmonograph: ['kinetic', 'overtone', 'braid', 'drift'],
  bloom: ['kinetic', 'calyx', 'facet', 'machined'],
  lava: ['kinetic', 'viscous', 'tide', 'impact'],
  tesla: ['kinetic', 'plasma', 'machined', 'circuit'],
  cymatics: ['kinetic', 'quartz', 'overtone', 'impact'],
  epicycle: ['kinetic', 'orbit', 'overtone', 'machined'],
  zoetrope: ['kinetic', 'machined', 'pinion', 'impact'],
  domino: ['kinetic', 'impact', 'circuit', 'strata'],

  silks: ['light', 'braid', 'tide', 'drift'],
  prism: ['light', 'caustic', 'calyx', 'overtone'],
  ferro: ['light', 'caustic', 'impact', 'tide'],
  helix: ['light', 'braid', 'overtone', 'pinion'],
  nave: ['light', 'facet', 'plasma', 'strata'],
  agate: ['light', 'viscous', 'caustic', 'strata'],
  iris: ['light', 'corona', 'calyx', 'overtone'],
  mosaic: ['light', 'facet', 'caustic', 'pinion'],
  julia: ['light', 'viscous', 'drift', 'braid'],
  opal: ['light', 'interference', 'viscous', 'caustic'],
  vault: ['light', 'quartz', 'facet', 'interference'],
  umbra: ['light', 'corona', 'facet', 'drift'],
  reliquary: ['light', 'strata', 'calyx', 'circuit'],
  loom: ['light', 'braid', 'overtone', 'strata'],
};
export const families = [...new Set(Object.values(pieces).map(([group]) => group))];
export const names = Object.keys(pieces);
// Scenes that rest. Their code, models and tests stay, and ?scene= still plays
// them, but the playlist never chooses one. Take a name off the list to bring
// its scene back.
export const shelved = [
  ...['redshift', 'silks', 'keys', 'mosaic', 'trefoil', 'nautilus', 'vault', 'helix', 'loom', 'opal', 'pendulum'],
  // The most childish of the old ones: a cat with a bowl, two carousels and a cartoon cat.
  ...['stardust', 'zoetrope', 'tessera', 'turntable'],
];
// Under the sea: well liked, but there are many of them. They come half as
// often as the others, with at least three other visits in between.
export const undersea = ['comb', 'medusa', 'octopus', 'moonbell', 'manta', 'cuttle', 'koi', 'julia'];
// The newest scenes come a little more often. A name without a scene waits
// here for it and does nothing.
export const newest = ['nave', 'freighter', 'reliquary', 'fractal', 'mycelium'];
export const rotation = names.filter((name) => !shelved.includes(name));
// Scenes drawn at 3840 pixels when they play alone. Each held 30 frames a second
// at that size on the TV with power to spare for music, and its light changes by
// less than 1% between 2560 and 3840 (tools/check-sharpness.mjs). The others keep
// one size, so nothing blinks. Too heavy at 3840: fractal, octopus, lava,
// reliquary, freighter, marbles, mycelium. Not measured: cuttle, koi, manta.
export const crisp = [
  ...['murmuration', 'nave', 'moonbell', 'vitrail', 'solstice', 'orrery', 'ferro', 'mirage', 'iris'],
  ...['epicycle', 'comb', 'umbra', 'metropolis', 'medusa', 'harmonograph'],
];
// How many turns a scene gets in one pass through the gallery.
export const share = (name) => (undersea.includes(name) ? 0.5 : newest.includes(name) ? 1.4 : 1);
export const fields = [...new Set(Object.values(pieces).flatMap(([, ...local]) => local))];
// Scenes built on an illusion (src/radio/wonders).
export const wonders = ['powers', 'freighter', 'fractal', 'solstice', 'tessera', 'lampyris', 'epicycle', 'zoetrope', 'domino', 'umbra', 'reliquary', 'loom'];
// A separate point generator for each Afterimages title emblem.
export const emblems = {
  polar: 'summit',
  magnetar: 'sunburst',
  koi: 'carp',
  nautilus: 'whorl',
  tesla: 'bolt',
  cymatics: 'nodal',
  opal: 'bubbles',
  vault: 'arch',
};
export const responseModels = ['downbeat', 'afterglow', 'legato', 'undertow'];
export const radioModels = ['setlist', ...names, ...fields];
// Networks that paint pictures, with a format of their own.
export const painters = ['nave-glass', 'growth-mycelium', 'growth-tesla', 'growth-solstice', 'comb-beat', 'reliquary-pour', 'growth-agate', 'growth-nave', 'growth-manta', 'growth-koi', 'glint-garden'];
